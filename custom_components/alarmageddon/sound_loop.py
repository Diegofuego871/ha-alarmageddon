"""
Töne in der gewünschten Länge, als eine einzige Datei (1.17.0).

Bis 1.16.0 startete der Ablauf die kurze Tondatei (1 bis 4 Sekunden) auf den Lautsprechern immer wieder neu. Jeder Neustart
braucht auf einem Medienplayer einen Moment und schneidet den laufenden Ton ab: es klang abgehackt, als wäre die Datei zu kurz
(Rückmeldung des Nutzers, 2026-11-11). Jetzt bekommt der Lautsprecher für die ganze Dauer eine Datei: die Wiederholungen
nahtlos aneinandergereiht, am Anfang kurz ein- und am Ende ausgeblendet. Er wird nur einmal gestartet.

Die Datei entsteht bei der Abfrage aus der mitgelieferten Wiederholung (Bytes vervielfachen, kein Rechnen von Klang) und kommt
über eine eigene Adresse. Mitgelieferte Töne ohne Anmeldung wie die Tondateien selbst: Lautsprecher melden sich nicht an.
Eigene Töne (seit 2.16.0, Prüfung der Einreichung bei HACS) nur mit Anmeldung: der Lautsprecher bekommt eine signierte Adresse
(`async_sign_path` mit dem Inhaltsbenutzer von Home Assistant), die kurz nach dem Ende des Stücks abläuft, wie Home Assistant
es für Medien selbst macht. Angenommen werden nur bekannte Töne und eine begrenzte Länge.
"""

from __future__ import annotations

import asyncio
from array import array
from datetime import timedelta
from functools import lru_cache
import io
import logging
from pathlib import Path
import sys
from typing import Any
import wave

from aiohttp import web
from homeassistant.components.http import KEY_HASS, HomeAssistantView
from homeassistant.components.http.auth import async_sign_path
from homeassistant.core import HassJob, HomeAssistant, callback
from homeassistant.helpers.event import async_call_later

from .const import ALL_SOUNDS, DATA_CUSTOM_SOUNDS, DOMAIN

_LOGGER = logging.getLogger(__name__)

LOOP_URL_PATH = "/alarmageddon_loop"
# Eigene Töne (2.16.0): nur mit Anmeldung, der Lautsprecher bekommt eine signierte Adresse
CUSTOM_LOOP_URL_PATH = "/api/alarmageddon/sound_loop"
# Gültigkeit der signierten Adresse über das Stück hinaus: ein Lautsprecher holt die Datei oft erst einen Moment nach dem Aufruf und lädt
# während der Wiedergabe in Teilen nach (Range). Nach dem Stück (höchstens LOOP_MAX_SECONDS) und dieser Zeit ist die Adresse wertlos.
SIGNED_MARGIN_SECONDS = 300
# Längste Datei am Stück: 3 Minuten sind rund 8 MB. Längere Töne setzt der Ablauf aus solchen Stücken zusammen (jedes endet
# ausgeblendet, der Neustart fällt in die Stille).
LOOP_MAX_SECONDS = 180
FADE_IN_MS = 30
FADE_OUT_MS = 60
DATA_LOOP_VIEW = f"{DOMAIN}_loop_view"
DATA_LOOP_CACHE = f"{DOMAIN}_loop_cache"
DATA_LOOP_LOCK = f"{DOMAIN}_loop_lock"
DATA_LOOP_EXPIRE = f"{DOMAIN}_loop_expire"
CACHE_ENTRIES = 4
CACHE_SECONDS = 600  # nach dem letzten Abruf, länger als das längste Stück (LOOP_MAX_SECONDS)
SOUND_DIR = Path(__file__).parent / "sounds"


@lru_cache(maxsize=len(ALL_SOUNDS))
def _unit(name: str) -> tuple[int, bytes]:
    """Eine Wiederholung des Tons: Abtastrate und Rohdaten (16 Bit, mono)."""
    with wave.open(str(SOUND_DIR / f"{name}.wav")) as source:
        if source.getnchannels() != 1 or source.getsampwidth() != 2:
            raise ValueError(f"unexpected format of {name}.wav")
        return source.getframerate(), source.readframes(source.getnframes())


@lru_cache(maxsize=8)
def _custom_unit(path: str, modified: float) -> tuple[int, bytes]:
    """Eine Wiederholung eines eigenen Tons (beim Hochladen schon Mono mit 16 Bit); `modified` ersetzt die Einträge, wenn die Datei neu ist."""
    with wave.open(path) as source:
        if source.getnchannels() != 1 or source.getsampwidth() != 2:
            raise ValueError("unexpected format of a custom sound")
        rate, data = source.getframerate(), source.readframes(source.getnframes())
    if len(data) < 2:
        raise ValueError("a custom sound without any sample")  # abgeschnittene Datei: der Rückfall spielt (CustomSoundLoopView)
    return rate, data


def render(name: str, milliseconds: int, custom: Path | None = None) -> bytes:
    """WAV mit dem Ton in dieser Länge: Wiederholungen nahtlos aneinander, Anfang und Ende geblendet. Blockierend (Datei lesen)."""
    if (custom is None and name not in ALL_SOUNDS) or not 0 < milliseconds <= LOOP_MAX_SECONDS * 1000:
        raise ValueError("unknown sound or length")
    rate, unit = _unit(name) if custom is None else _custom_unit(str(custom), custom.stat().st_mtime)
    wanted = max(1, rate * milliseconds // 1000)
    samples = array("h")
    samples.frombytes((unit * (-(-wanted * 2 // len(unit))))[: wanted * 2])
    if sys.byteorder == "big":
        samples.byteswap()
    fade_in = min(len(samples) // 2, rate * FADE_IN_MS // 1000)
    fade_out = min(len(samples) // 2, rate * FADE_OUT_MS // 1000)
    for i in range(fade_in):
        samples[i] = samples[i] * i // fade_in
    for i in range(fade_out):
        samples[-1 - i] = samples[-1 - i] * i // fade_out
    if sys.byteorder == "big":
        samples.byteswap()
    out = io.BytesIO()
    with wave.open(out, "wb") as target:
        target.setnchannels(1)
        target.setsampwidth(2)
        target.setframerate(rate)
        target.writeframes(samples.tobytes())
    return out.getvalue()


def loop_url(hass: HomeAssistant, base: str, name: str, seconds: float, fallback: str | None = None) -> str:
    """
    Adresse des Tons in dieser Länge für einen Lautsprecher. Mitgelieferte Töne ohne Anmeldung; ein eigener Ton signiert und kurzlebig
    (Stück plus SIGNED_MARGIN_SECONDS), mit dem Inhaltsbenutzer von Home Assistant, nie mit dem Zugang der Person, die gerade testet.
    Wirft, wenn das Signieren scheitert: der Ablauf spielt dann den Standardton (workflow._loop), nie Stille. `fallback` (ein mitgelieferter
    Ton, der Standardton der Schrittart) spielt, wenn die Datei des eigenen Tons fehlt oder sich nicht lesen lässt (2.17.4, Review FILES-2);
    er gehört zur signierten Adresse und lässt sich nicht ändern.
    """
    milliseconds = max(1, round(seconds * 1000))
    if name in ALL_SOUNDS:
        return f"{base}{LOOP_URL_PATH}/{milliseconds}/{name}.wav"
    valid = timedelta(seconds=int(-(-milliseconds // 1000)) + SIGNED_MARGIN_SECONDS)
    query = f"?fallback={fallback}" if fallback in ALL_SOUNDS else ""
    return base + async_sign_path(hass, f"{CUSTOM_LOOP_URL_PATH}/{milliseconds}/{name}.wav{query}", valid, use_content_user=True)


async def _serve(hass: HomeAssistant, name: str, milliseconds: str, custom: Path | None) -> web.Response:
    """Die Datei bauen oder aus dem Speicher nehmen. Mehrere Lautsprecher holen dieselbe Datei: die letzten bleiben kurz im Speicher."""
    # Erst die Länge (Review SEC-08): bei mehr als 4300 Ziffern wirft int(), die Adresse ohne Anmeldung antwortete mit 500 und einem Traceback im Log
    if len(milliseconds) > 20:
        return web.Response(status=404)
    # Nur ASCII-Ziffern (Review 2026-12-14): isdigit() lässt auch "²" durch, int() wirft dann, die Adresse ohne Anmeldung antwortete mit 500
    if not (milliseconds.isascii() and milliseconds.isdigit()) or not 0 < int(milliseconds) <= LOOP_MAX_SECONDS * 1000:
        return web.Response(status=404)
    key = (name, int(milliseconds))
    cache: dict[tuple[str, int], bytes] = hass.data.setdefault(DATA_LOOP_CACHE, {})
    data = cache.get(key)
    if data is None:
        # Immer nur eine Datei zugleich bauen (1.58.0): mehrere Lautsprecher holen dieselbe Datei im selben Augenblick, sie entstand
        # dann je Lautsprecher neu. Und die Adresse der mitgelieferten Töne braucht keine Anmeldung: viele gleichzeitige Abfragen
        # verschiedener Längen (je bis 8 MB) dürfen den Arbeitsspeicher von Home Assistant nicht füllen.
        lock: asyncio.Lock = hass.data.setdefault(DATA_LOOP_LOCK, asyncio.Lock())
        async with lock:
            data = cache.get(key)
            if data is None:
                data = await hass.async_add_executor_job(render, name, int(milliseconds), custom)
                cache[key] = data
                while len(cache) > CACHE_ENTRIES:
                    cache.pop(next(iter(cache)))
    _forget_later(hass)
    return web.Response(body=data, content_type="audio/wav", headers={"Cache-Control": "no-store"})


@callback
def _forget_later(hass: HomeAssistant) -> None:
    """Die gebauten Dateien CACHE_SECONDS nach dem letzten Abruf loslassen (Review PERF-12: je bis 8 MB blieben bis zum Neustart im Speicher)."""
    if (cancel := hass.data.pop(DATA_LOOP_EXPIRE, None)) is not None:
        cancel()

    @callback
    def drop(_now: Any) -> None:
        hass.data.pop(DATA_LOOP_EXPIRE, None)
        hass.data.pop(DATA_LOOP_CACHE, None)

    hass.data[DATA_LOOP_EXPIRE] = async_call_later(hass, CACHE_SECONDS, HassJob(drop, "alarmageddon sound cache", cancel_on_shutdown=True))


class SoundLoopView(HomeAssistantView):
    """Ein mitgelieferter Ton in der verlangten Länge, ohne Anmeldung (Lautsprecher melden sich nicht an). Eigene Töne nie hier (2.16.0)."""

    url = LOOP_URL_PATH + "/{milliseconds}/{name}.wav"
    name = "alarmageddon:sound_loop"
    requires_auth = False

    async def get(self, request: web.Request, milliseconds: str, name: str) -> web.Response:
        if name not in ALL_SOUNDS:
            return web.Response(status=404)
        return await _serve(request.app[KEY_HASS], name, milliseconds, None)


class CustomSoundLoopView(HomeAssistantView):
    """Ein eigener Ton in der verlangten Länge, nur mit Anmeldung (2.16.0): Lautsprecher bekommen eine signierte Adresse (loop_url)."""

    url = CUSTOM_LOOP_URL_PATH + "/{milliseconds}/{name}.wav"
    name = "api:alarmageddon:custom_sound_loop"
    requires_auth = True

    async def get(self, request: web.Request, milliseconds: str, name: str) -> web.Response:
        hass: HomeAssistant = request.app[KEY_HASS]
        registry = hass.data.get(DATA_CUSTOM_SOUNDS)
        # Rückfall nur auf einen mitgelieferten Ton (feste Liste, nie ein freier Wert); er steht in der signierten Adresse
        fallback = request.query.get("fallback")
        fallback = fallback if fallback in ALL_SOUNDS else None
        if registry is None or not registry.has(name):
            return await _serve(hass, fallback, milliseconds, None) if fallback else web.Response(status=404)
        try:
            return await _serve(hass, name, milliseconds, registry.path(name))
        except (OSError, ValueError, EOFError, wave.Error):
            # Datei fehlt oder ist beschädigt (2.17.4, Review FILES-2): bis 2.17.3 bekam der Lautsprecher einen Fehler und blieb still
            if fallback is None:
                return web.Response(status=404)
            _LOGGER.warning("The file of the custom sound %s cannot be read; the default sound %s plays instead", name, fallback)
            return await _serve(hass, fallback, milliseconds, None)


def forget(hass: HomeAssistant, name: str) -> None:
    """Ein gelöschter eigener Ton verschwindet auch aus den Speichern: ein neuer Ton mit anderem Inhalt bekäme sonst alte Daten."""
    cache: dict[tuple[str, int], bytes] = hass.data.get(DATA_LOOP_CACHE) or {}
    for key in [k for k in cache if k[0] == name]:
        cache.pop(key, None)
    _custom_unit.cache_clear()


def async_register(hass: HomeAssistant) -> None:
    if not hass.data.get(DATA_LOOP_VIEW):
        hass.http.register_view(SoundLoopView())
        hass.http.register_view(CustomSoundLoopView())
        hass.data[DATA_LOOP_VIEW] = True
