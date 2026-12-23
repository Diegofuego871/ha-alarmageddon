"""
Töne in der gewünschten Länge, als eine einzige Datei (1.17.0).

Bis 1.16.0 startete der Ablauf die kurze Tondatei (1 bis 4 Sekunden) auf den Lautsprechern immer wieder neu. Jeder Neustart
braucht auf einem Medienplayer einen Moment und schneidet den laufenden Ton ab: es klang abgehackt, als wäre die Datei zu kurz
(Rückmeldung des Nutzers, 2026-11-11). Jetzt bekommt der Lautsprecher für die ganze Dauer eine Datei: die Wiederholungen
nahtlos aneinandergereiht, am Anfang kurz ein- und am Ende ausgeblendet. Er wird nur einmal gestartet.

Die Datei entsteht beim Senden aus der mitgelieferten Wiederholung (Bytes wiederholen, kein Rechnen von Klang), in Blöcken und nie
als Ganzes im Speicher, und kommt über eine eigene Adresse. Mitgelieferte Töne ohne Anmeldung wie die Tondateien selbst: Lautsprecher melden sich nicht an.
Eigene Töne (seit 2.16.0, Prüfung der Einreichung bei HACS) nur mit Anmeldung: der Lautsprecher bekommt eine signierte Adresse
(`async_sign_path` mit dem Inhaltsbenutzer von Home Assistant), die kurz nach dem Ende des Stücks abläuft, wie Home Assistant
es für Medien selbst macht. Angenommen werden nur bekannte Töne und eine begrenzte Länge.
"""

from __future__ import annotations

from array import array
from collections.abc import AsyncIterator, Iterator
from datetime import timedelta
from functools import lru_cache
import io
import logging
from pathlib import Path
import sys
import wave

from aiohttp import web
from homeassistant.components.http import KEY_HASS, HomeAssistantView
from homeassistant.components.http.auth import async_sign_path
from homeassistant.core import HomeAssistant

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
BLOCK_BYTES = 16 * 1024  # so viel bekommt eine Verbindung am Stück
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
    # Ein sehr kurzer Ton mehrfach: sonst ginge er in winzigen Blöcken hinaus (Loop.blocks)
    return rate, data * -(-BLOCK_BYTES // len(data))


class Loop:
    """
    Ein Ton in einer Länge, als WAV in Blöcken (Review SEC-05). Eigene Daten sind nur der Kopf und die geblendeten Ränder (wenige KB); die Mitte sind
    Ausschnitte aus der einen Wiederholung, die sich alle Abfragen teilen. Eine ganze Datei (bis 8 MB) entsteht nie.
    """

    def __init__(self, unit: bytes, start: bytes, middle: range, end: bytes) -> None:
        self._unit = unit
        self._start = start  # Kopf der Datei und Einblenden
        self._middle = middle  # Bytes der ungeblendeten Mitte, gezählt ab dem ersten Wert des Tons
        self._end = end  # Ausblenden
        self.size = len(start) + len(middle) + len(end)

    def blocks(self) -> Iterator[bytes | memoryview]:
        yield self._start
        unit, position = memoryview(self._unit), self._middle.start
        while position < self._middle.stop:
            offset = position % len(unit)
            block = unit[offset : offset + min(BLOCK_BYTES, self._middle.stop - position)]
            yield block
            position += len(block)
        yield self._end


def _cut(unit: bytes, start: int, size: int) -> bytes:
    """Ein Stück des endlos wiederholten Tons (Bytes)."""
    offset = start % len(unit)
    return (unit * -(-(offset + size) // len(unit)))[offset : offset + size]


def prepare(name: str, milliseconds: int, custom: Path | None = None) -> Loop:
    """Der Ton in dieser Länge: Wiederholungen nahtlos aneinander, Anfang und Ende geblendet. Blockierend (Datei lesen); wirft bei einer kaputten Datei."""
    if (custom is None and name not in ALL_SOUNDS) or not 0 < milliseconds <= LOOP_MAX_SECONDS * 1000:
        raise ValueError("unknown sound or length")
    rate, unit = _unit(name) if custom is None else _custom_unit(str(custom), custom.stat().st_mtime)
    wanted = max(1, rate * milliseconds // 1000)
    fade_in = min(wanted // 2, rate * FADE_IN_MS // 1000)
    fade_out = min(wanted // 2, rate * FADE_OUT_MS // 1000)
    # Nur die beiden Ränder, aneinandergehängt: sie überlappen nie (jeder ist höchstens die Hälfte des Tons)
    samples = array("h")
    samples.frombytes(_cut(unit, 0, fade_in * 2) + _cut(unit, (wanted - fade_out) * 2, fade_out * 2))
    if sys.byteorder == "big":
        samples.byteswap()
    for i in range(fade_in):
        samples[i] = samples[i] * i // fade_in
    for i in range(fade_out):
        samples[-1 - i] = samples[-1 - i] * i // fade_out
    if sys.byteorder == "big":
        samples.byteswap()
    edges = samples.tobytes()
    out = io.BytesIO()
    with wave.open(out, "wb") as target:
        target.setnchannels(1)
        target.setsampwidth(2)
        target.setframerate(rate)
        target.setnframes(wanted)
        target.writeframesraw(b"")
        header = out.getvalue()  # vor dem Schliessen: dabei trüge wave die Länge der hier geschriebenen Werte (keine) ein
    return Loop(unit, header + edges[: fade_in * 2], range(fade_in * 2, (wanted - fade_out) * 2), edges[fade_in * 2 :])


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
    """Den Ton in dieser Länge senden. Eine kaputte Datei wirft hier, bevor die Antwort beginnt (Rückfall in CustomSoundLoopView)."""
    # Erst die Länge (Review SEC-08): bei mehr als 4300 Ziffern wirft int(), die Adresse ohne Anmeldung antwortete mit 500 und einem Traceback im Log
    if len(milliseconds) > 20:
        return web.Response(status=404)
    # Nur ASCII-Ziffern (Review 2026-12-14): isdigit() lässt auch "²" durch, int() wirft dann, die Adresse ohne Anmeldung antwortete mit 500
    if not (milliseconds.isascii() and milliseconds.isdigit()) or not 0 < int(milliseconds) <= LOOP_MAX_SECONDS * 1000:
        return web.Response(status=404)
    loop = await hass.async_add_executor_job(prepare, name, int(milliseconds), custom)
    # In Blöcken (Review SEC-05): der nächste entsteht erst, wenn die Verbindung den vorigen abgenommen hat. Bis 2.39.1 hielt jede Verbindung ihre
    # ganze Datei (bis 8 MB) im Speicher, und die Adresse der mitgelieferten Töne braucht keine Anmeldung. Die Länge steht wie bisher im Kopf der
    # Antwort (nie "chunked"): manche Lautsprecher brauchen sie. Bewusst ohne Obergrenze für Verbindungen: sie wiese im Alarm einen Lautsprecher ab.
    return web.Response(body=_body(loop), content_type="audio/wav", headers={"Cache-Control": "no-store", "Content-Length": str(loop.size)})


async def _body(loop: Loop) -> AsyncIterator[bytes | memoryview]:
    for block in loop.blocks():
        yield block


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
    """Ein gelöschter eigener Ton verschwindet auch aus dem Speicher: ein neuer Ton mit anderem Inhalt bekäme sonst alte Daten."""
    _custom_unit.cache_clear()


def async_register(hass: HomeAssistant) -> None:
    if not hass.data.get(DATA_LOOP_VIEW):
        hass.http.register_view(SoundLoopView())
        hass.http.register_view(CustomSoundLoopView())
        hass.data[DATA_LOOP_VIEW] = True
