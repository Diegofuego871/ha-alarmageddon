"""
Eigene Töne (1.39.0): Der Nutzer lädt eine Tondatei hoch und gibt ihr einen Namen; der Ton steht danach überall zur Verfügung, wo es einen Ton
gibt (Alarmton, Voralarm, Aktivierungs- und Deaktivierungston), in jeder Alarmanlage. Ein Schritt verweist nur auf die Kennung, die Datei liegt
einmal in der Ablage von Home Assistant (Kopieren eines Schritts dupliziert nichts).

Beim Hochladen wird jede Datei in dasselbe Format gebracht wie die mitgelieferten Töne (Mono, 16 Bit, WAV): daraus baut sound_loop.py die Datei in der
gewählten Länge (Wiederholung der Bytes). WAV liest Alarmageddon selbst; MP3, OGG, FLAC und M4A wandelt PyAV (`av`, bringt Home Assistant für die
Integration "stream" ohnehin mit, mit eingebauten FFmpeg-Bibliotheken), sonst das Programm ffmpeg (seit 1.43.0). Alles, was hochgeladen wird, ist
Eingabe von aussen: Grösse, Länge, Abtastrate und Anzahl sind begrenzt, der Wandler bekommt nur ein festes Format und eine Zeitgrenze und läuft immer
in einem eigenen Prozess: eine kaputte Datei darf höchstens diesen Prozess abstürzen lassen, nie Home Assistant.
"""

from __future__ import annotations

import asyncio
import base64
import importlib.util
import inspect
import io
import logging
import math
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time
from array import array
import uuid
import wave
from typing import Any

from aiohttp import web
from homeassistant.components.http import KEY_HASS, HomeAssistantView
from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

from .const import (
    CUSTOM_SOUNDS_STORE_KEY,
    CUSTOM_SOUND_ID_RE,
    CUSTOM_URL_PATH,
    DATA_CUSTOM_SOUNDS,
    MAX_CUSTOM_NAME,
    MAX_CUSTOM_RATE,
    MAX_CUSTOM_SECONDS,
    MAX_CUSTOM_SOUNDS,
    MAX_CUSTOM_TOTAL_BYTES,
    MAX_UPLOAD_BYTES,
)

_LOGGER = logging.getLogger(__name__)
ID_RE = re.compile(CUSTOM_SOUND_ID_RE)
FFMPEG_TIMEOUT = 30
# Höchstens so viele Bytes liest das Hochladen vom Teil "name" (Review 2026-12-14, FILES-7): reicht für 200 Zeichen in jeder Schrift
NAME_BYTES_MAX = 4096
MIN_SECONDS = 0.05
MIN_RATE = 8000


class SoundError(Exception):
    """Fehler beim Hochladen oder Verwalten; `code` ist der Schlüssel für das Panel."""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


# Markenkennungen von HEIC/AVIF-Fotos: sie tragen wie MP4/M4A die Kennung "ftyp", sind aber Bilder (iPhone-Fotomediathek)
IMAGE_BRANDS = (b"heic", b"heix", b"hevc", b"hevx", b"mif1", b"msf1", b"avif", b"avis")


def what_is_it(raw: bytes) -> str | None:
    """Was eine Datei ist, die kein Ton ist, für eine verständliche Fehlermeldung: "is_image", "is_document", "is_text" oder None."""
    head = raw[:16]
    if head[:3] == b"\xff\xd8\xff" or head[:8] == b"\x89PNG\r\n\x1a\n" or head[:4] == b"GIF8" or head[:2] == b"BM" or (head[:4] == b"RIFF" and raw[8:12] == b"WEBP"):
        return "is_image"
    if raw[4:8] == b"ftyp" and raw[8:12] in IMAGE_BRANDS:
        return "is_image"
    if head[:4] == b"%PDF":
        return "is_document"
    # Text: die ersten Bytes sind lesbare Zeichen (Umlaute und andere UTF-8-Folgen liegen über 127)
    return "is_text" if raw and all(b >= 32 or b in (9, 10, 13) for b in raw[:512]) else None


def sniff(raw: bytes) -> str | None:
    """Das Format an den ersten Bytes erkennen, nie an der Endung: "wav", "mp3", "ogg", "flac" oder "mov" (M4A/AAC)."""
    if raw[:4] == b"RIFF" and raw[8:12] == b"WAVE":
        return "wav"
    if raw[:3] == b"ID3" or (len(raw) > 2 and raw[0] == 0xFF and raw[1] & 0xE0 == 0xE0):
        return "mp3"
    if raw[:4] == b"OggS":
        return "ogg"
    if raw[:4] == b"fLaC":
        return "flac"
    if raw[4:8] == b"ftyp" and raw[8:12] not in IMAGE_BRANDS:
        return "mov"
    return None


def _to_mono16(frames: bytes, width: int, channels: int) -> array:
    """Die Rohdaten einer WAV-Datei als Mono mit 16 Bit (Zahlen mit Vorzeichen)."""
    if width == 1:
        data = array("h", [(b - 128) << 8 for b in frames])
    elif width == 2:
        data = array("h")
        data.frombytes(frames[: len(frames) - len(frames) % 2])
        if sys.byteorder == "big":
            data.byteswap()
    elif width == 3:
        data = array("h", [int.from_bytes(frames[i + 1 : i + 3], "little", signed=True) for i in range(0, len(frames) - len(frames) % 3, 3)])
    else:
        data = array("h", [int.from_bytes(frames[i + 2 : i + 4], "little", signed=True) for i in range(0, len(frames) - len(frames) % 4, 4)])
    if channels == 2:
        data = array("h", [(data[i] + data[i + 1]) // 2 for i in range(0, len(data) - len(data) % 2, 2)])
    return data


def normalize_wav(raw: bytes) -> tuple[bytes, float]:
    """
    Eine WAV-Datei (PCM, 8 bis 32 Bit, Mono oder Stereo) als Mono mit 16 Bit; gibt die Datei und die Länge in Sekunden zurück. Blockierend.
    Wirft SoundError: "invalid_sound" (keine lesbare PCM-WAV), "too_long", "too_short", "rate" (Abtastrate ausserhalb 8000 bis 48000 Hz).
    """
    try:
        with wave.open(io.BytesIO(raw)) as source:
            channels, width, rate, count = source.getnchannels(), source.getsampwidth(), source.getframerate(), source.getnframes()
            if channels not in (1, 2) or width not in (1, 2, 3, 4) or source.getcomptype() != "NONE":
                raise SoundError("invalid_sound")
            if not MIN_RATE <= rate <= MAX_CUSTOM_RATE:
                raise SoundError("rate")
            seconds = count / rate if rate else 0
            if seconds > MAX_CUSTOM_SECONDS:
                raise SoundError("too_long")
            if seconds < MIN_SECONDS:
                raise SoundError("too_short")
            frames = source.readframes(count)
    except (wave.Error, EOFError, ValueError) as err:
        raise SoundError("invalid_sound") from err
    samples = _to_mono16(frames, width, channels)
    if len(samples) / rate < MIN_SECONDS:
        raise SoundError("too_short")
    if sys.byteorder == "big":
        samples.byteswap()
    out = io.BytesIO()
    with wave.open(out, "wb") as target:
        target.setnchannels(1)
        target.setsampwidth(2)
        target.setframerate(rate)
        target.writeframes(samples.tobytes())
    return out.getvalue(), len(samples) / rate


def ffmpeg_binary(hass: HomeAssistant | None = None) -> str | None:
    """
    Das Programm ffmpeg: das von Home Assistant (Integration ffmpeg, nur ein Wert der Einstellung), sonst das beim Start im Suchpfad gefundene
    (`CustomSounds.async_probe`). None, wenn keines da ist. Sucht nie selbst im Dateisystem: das läuft im Event-Loop (2.16.0, Prüfung bei HACS).
    """
    reg: CustomSounds | None = hass.data.get(DATA_CUSTOM_SOUNDS) if hass is not None else None
    found = reg.found_ffmpeg if reg is not None else None
    if hass is not None:
        try:
            from homeassistant.components.ffmpeg import get_ffmpeg_manager

            return get_ffmpeg_manager(hass).binary or found
        except Exception:  # noqa: BLE001 - die Integration ist nicht geladen: das beim Start gefundene Programm
            pass
    return found


def _probe() -> tuple[bool, str | None]:
    """Blockierend (im Executor): ist PyAV installiert, und wo liegt das Programm ffmpeg im Suchpfad?"""
    return av_available(), shutil.which("ffmpeg")


# Das Skript, das PyAV im eigenen Prozess ausführt (Argumente: Eingabe, Ausgabe, Format, Höchstlänge in Sekunden). Fester Text, nie aus der Datei
# gebildet. Endet mit 3, wenn die Datei keine Tonspur hat, und mit 4, wenn `av` nicht benutzbar ist (dann gilt das Programm ffmpeg).
AV_EXIT_NO_AUDIO = 3
AV_EXIT_UNUSABLE = 4
AV_SCRIPT = """
import sys, wave
src, dst, fmt, limit = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4])
try:
    import av
    container = av.open(src, mode="r", format=fmt)
except ImportError:
    sys.exit(4)
except Exception:
    sys.exit(5)
try:
    stream = next((s for s in container.streams if s.type == "audio"), None)
    if stream is None:
        sys.exit(3)
    rate = 44100
    resampler = av.AudioResampler(format="s16", layout="mono", rate=rate)
    total = 0
    with wave.open(dst, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(rate)
        for packet in container.demux(stream):
            for frame in packet.decode():
                for piece in resampler.resample(frame):
                    out.writeframes(bytes(piece.planes[0])[: piece.samples * 2])
                    total += piece.samples
                if total >= limit * rate:
                    break
            if total >= limit * rate:
                break
except SystemExit:
    raise
except Exception:
    sys.exit(5)
"""


def av_available() -> bool:
    """Ist PyAV in diesem Python installiert? (Ob es sich benutzen lässt, zeigt erst der Lauf: das Skript meldet es mit AV_EXIT_UNUSABLE.)"""
    return importlib.util.find_spec("av") is not None


def converter_available(hass: HomeAssistant | None = None) -> bool:
    """Gibt es einen Wandler für MP3, OGG, FLAC und M4A: PyAV oder das Programm ffmpeg? Nur der beim Start ermittelte Stand, nie ein Dateizugriff."""
    reg: CustomSounds | None = hass.data.get(DATA_CUSTOM_SOUNDS) if hass is not None else None
    return bool(reg is not None and reg.has_av) or ffmpeg_binary(hass) is not None


def _convert_with_av(raw: bytes, kind: str) -> bytes | None:
    """Datei mit PyAV im eigenen Prozess in WAV wandeln. None: PyAV lässt sich nicht benutzen (dann ffmpeg). Sonst die WAV-Bytes oder SoundError."""
    with tempfile.TemporaryDirectory(prefix="alarmageddon_") as tmp:
        source, target = Path(tmp) / "in.bin", Path(tmp) / "out.wav"
        source.write_bytes(raw)
        command = [sys.executable, "-I", "-c", AV_SCRIPT, str(source), str(target), kind, str(MAX_CUSTOM_SECONDS + 1)]
        try:
            done = subprocess.run(command, capture_output=True, timeout=FFMPEG_TIMEOUT, check=False, cwd=tmp)  # noqa: S603 - Programm und Skript sind fest
        except (subprocess.TimeoutExpired, OSError) as err:
            raise SoundError("invalid_sound") from err
        if done.returncode == AV_EXIT_UNUSABLE:
            return None
        if done.returncode == AV_EXIT_NO_AUDIO:
            raise SoundError("no_audio")
        if done.returncode != 0 or not target.exists():
            raise SoundError("invalid_sound")
        return target.read_bytes()


def _convert_with_ffmpeg(raw: bytes, kind: str, ffmpeg: str) -> bytes:
    """Datei mit dem Programm ffmpeg in WAV wandeln, mit festem Eingangsformat (kein Verfolgen von Listen oder Adressen) und Zeitgrenze."""
    with tempfile.TemporaryDirectory(prefix="alarmageddon_") as tmp:
        source, target = Path(tmp) / "in.bin", Path(tmp) / "out.wav"
        source.write_bytes(raw)
        command = [ffmpeg, "-nostdin", "-v", "error", "-f", kind, "-i", str(source), "-t", str(MAX_CUSTOM_SECONDS + 1), "-vn", "-ac", "1",
                   "-ar", "44100", "-c:a", "pcm_s16le", "-f", "wav", str(target)]
        try:
            done = subprocess.run(command, capture_output=True, timeout=FFMPEG_TIMEOUT, check=False)  # noqa: S603 - Programm und Argumente sind fest
        except (subprocess.TimeoutExpired, OSError) as err:
            raise SoundError("invalid_sound") from err
        if done.returncode != 0 or not target.exists():
            # Ein Video ohne Tonspur: ffmpeg findet nichts, das es ausgeben könnte
            raise SoundError("no_audio" if b"does not contain any stream" in (done.stderr or b"") else "invalid_sound")
        return target.read_bytes()


def convert(raw: bytes, ffmpeg: str | None) -> tuple[bytes, float]:
    """
    Hochgeladene Datei in das Format der Töne bringen. Blockierend. WAV liest Alarmageddon selbst; die anderen Formate wandelt zuerst PyAV, wo es
    sich benutzen lässt, sonst das Programm ffmpeg (beide in einem eigenen Prozess, mit festem Eingangsformat, höchstens 31 Sekunden und einer
    Zeitgrenze). Ohne beides: "ffmpeg_missing".
    """
    kind = sniff(raw)
    if kind is None:
        raise SoundError(what_is_it(raw) or "invalid_sound")
    if kind == "wav":
        return normalize_wav(raw)
    if av_available() and (wav := _convert_with_av(raw, kind)) is not None:
        return normalize_wav(wav)
    if not ffmpeg:
        raise SoundError("ffmpeg_missing")
    return normalize_wav(_convert_with_ffmpeg(raw, kind, ffmpeg))


def clean_name(name: Any) -> str:
    text = " ".join(str(name or "").split())
    if not text or len(text) > MAX_CUSTOM_NAME:
        raise SoundError("name_invalid")
    return text


def _stored_number(value: Any) -> float:
    """Zahl aus der Ablage; ein beschädigter Wert gilt wie ein fehlender (0): der Ton bleibt stehen, es spielt der Standardton (Review LOG-24)."""
    try:
        number = float(value or 0)
    except (TypeError, ValueError, OverflowError):
        return 0.0
    return number if math.isfinite(number) else 0.0


class CustomSounds:
    """Die eigenen Töne: Verzeichnis `alarmageddon_sounds` in der Konfiguration, dazu ein Verzeichnis der Namen in der Ablage von HA."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store = Store(hass, 1, CUSTOM_SOUNDS_STORE_KEY)
        self.dir = Path(hass.config.path("alarmageddon_sounds"))
        self.items: dict[str, dict[str, Any]] = {}
        # Töne, deren Datei seit dem Start fehlt (2.17.4, Review FILES-2): nur der Selbsttest liest es (file_ok), geprüft im Executor
        self._gone: set[str] = set()
        # Ein Hochladen nach dem anderen (1.63.0): die Prüfungen (Anzahl, Name, Platz) stehen vor dem Umwandeln, das dauern kann. Zwei
        # gleichzeitige Uploads hätten sonst beide dieselbe Lage gesehen (doppelter Name, eine Grenze überschritten)
        self._add_lock = asyncio.Lock()
        # Wandler (2.16.0): einmal beim Start im Executor ermittelt, die Übersicht fragt alle 30 Sekunden danach
        self.has_av = False
        self.found_ffmpeg: str | None = None

    async def async_probe(self) -> None:
        """PyAV und das Programm ffmpeg einmal im Executor suchen (find_spec und which lesen das Dateisystem, nie im Event-Loop)."""
        try:
            self.has_av, self.found_ffmpeg = await self.hass.async_add_executor_job(_probe)
        except Exception:  # noqa: BLE001 - ohne Wandler bleibt WAV; der Start der Integration geht weiter
            _LOGGER.exception("Looking for a converter for custom sounds failed")

    async def async_load(self) -> None:
        data = await self._store.async_load()
        raw = data.get("sounds") if isinstance(data, dict) else None
        valid = {key: item for key, item in (raw if isinstance(raw, dict) else {}).items()
                 if isinstance(key, str) and ID_RE.match(key) and isinstance(item, dict) and isinstance(item.get("name"), str)}
        # Ob die Dateien da sind, im Executor (1.63.0): bis dahin prüfte der Start das Dateisystem im Event-Loop
        present = await self.hass.async_add_executor_job(lambda: {key for key in valid if (self.dir / f"{key}.wav").exists()})
        self.items = {key: {"name": item["name"], "seconds": _stored_number(item.get("seconds")), "size": int(_stored_number(item.get("size"))), "created": item.get("created")}
                      for key, item in valid.items() if key in present}

    async def _save(self) -> None:
        await self._store.async_save({"sounds": self.items})

    def path(self, sound_id: str) -> Path:
        if not ID_RE.match(str(sound_id)):
            raise SoundError("not_found")
        return self.dir / f"{sound_id}.wav"

    def has(self, sound_id: Any) -> bool:
        return isinstance(sound_id, str) and sound_id in self.items

    def file_ok(self, sound_id: Any) -> bool:
        """Ist der Ton bekannt und seine Datei bei der letzten Prüfung (async_check_files) da gewesen? Liest nie das Dateisystem."""
        return self.has(sound_id) and sound_id not in self._gone

    async def async_check_files(self) -> bool:
        """
        Fehlt die Datei eines bekannten Tons (2.17.4, Review FILES-2)? Beim Start prüft async_load es; danach kann sie verschwinden (Eingriff ins
        Verzeichnis bei laufendem Home Assistant), und der Selbsttest blieb grün, während der Lautsprecher nichts bekam. Im Executor; True, wenn
        sich das Ergebnis geändert hat.
        """
        ids = list(self.items)
        gone = await self.hass.async_add_executor_job(lambda: {key for key in ids if not (self.dir / f"{key}.wav").exists()})
        changed = gone != self._gone
        self._gone = gone
        return changed

    def length(self, sound_id: Any) -> float | None:
        return float(self.items[sound_id]["seconds"]) if self.has(sound_id) else None

    def total_bytes(self) -> int:
        return sum(int(item.get("size") or 0) for item in self.items.values())

    def listing(self) -> list[dict[str, Any]]:
        return [{"id": key, "name": item["name"], "seconds": round(float(item["seconds"]), 2), "size": item["size"], "url": f"{CUSTOM_URL_PATH}/{key}.wav"}
                for key, item in sorted(self.items.items(), key=lambda kv: kv[1]["name"].casefold())]

    def _check_name(self, name: str, ignore: str | None = None) -> None:
        if any(key != ignore and item["name"].casefold() == name.casefold() for key, item in self.items.items()):
            raise SoundError("name_taken")

    async def async_add(self, name: Any, raw: bytes, ffmpeg: str | None = None, sound_id: str | None = None) -> dict[str, Any]:
        """Hochgeladene Datei annehmen: prüfen, umwandeln, ablegen. Wirft SoundError mit dem Fehlerschlüssel."""
        async with self._add_lock:
            return await self._add(name, raw, ffmpeg, sound_id)

    async def _add(self, name: Any, raw: bytes, ffmpeg: str | None, sound_id: str | None) -> dict[str, Any]:
        title = clean_name(name)
        if not raw or len(raw) > MAX_UPLOAD_BYTES:
            raise SoundError("too_big")
        if len(self.items) >= MAX_CUSTOM_SOUNDS:
            raise SoundError("too_many")
        self._check_name(title)
        try:
            wav, seconds = await self.hass.async_add_executor_job(convert, raw, ffmpeg)
        except SoundError:
            raise
        except Exception as err:  # noqa: BLE001 - eine unlesbare Datei darf nie als Serverfehler enden
            _LOGGER.warning("An uploaded sound could not be read (%s)", type(err).__name__, exc_info=True)
            raise SoundError("invalid_sound") from err
        if self.total_bytes() + len(wav) > MAX_CUSTOM_TOTAL_BYTES:
            raise SoundError("no_space")
        key = sound_id or f"custom_{uuid.uuid4().hex[:12]}"
        await self.hass.async_add_executor_job(self._write, key, wav)
        self.items[key] = {"name": title, "seconds": seconds, "size": len(wav), "created": time.time()}
        await self._save()
        return self.listing_item(key)

    def listing_item(self, key: str) -> dict[str, Any]:
        return next(item for item in self.listing() if item["id"] == key)

    def _write(self, key: str, wav: bytes) -> None:
        self.dir.mkdir(parents=True, exist_ok=True)
        (self.dir / f"{key}.wav").write_bytes(wav)

    async def async_rename(self, sound_id: str, name: Any) -> None:
        if not self.has(sound_id):
            raise SoundError("not_found")
        title = clean_name(name)
        self._check_name(title, ignore=sound_id)
        self.items[sound_id]["name"] = title
        await self._save()

    async def async_delete(self, sound_id: str) -> None:
        if not self.has(sound_id):
            raise SoundError("not_found")
        del self.items[sound_id]
        await self.hass.async_add_executor_job(lambda: self.path(sound_id).unlink(missing_ok=True))
        await self._save()
        # Der Speicher der gebauten Dateien (sound_loop) vergisst den Ton
        from . import sound_loop

        sound_loop.forget(self.hass, sound_id)

    # ----- Sicherung -----

    async def async_export(self) -> list[dict[str, Any]]:
        """Alle eigenen Töne mit ihren Daten (Base64) für die Sicherung."""
        # Eine Kopie im Event-Loop: der Executor liest nie das lebende Wörterbuch, das Hochladen oder Löschen gleichzeitig ändern kann
        # (Review 2026-12-14, FILES-9)
        items = [(key, dict(item)) for key, item in self.items.items()]

        def read() -> list[dict[str, Any]]:
            out = []
            for key, item in items:
                try:
                    data = self.path(key).read_bytes()
                except OSError:
                    # Datei fehlt (von Hand gelöscht): das Backup entsteht trotzdem, nur ohne diesen Ton; ein Schritt mit ihm spielt nach dem
                    # Zurückholen den Standardton (Review 2026-12-14, FILES-3)
                    _LOGGER.warning("The file of custom sound %s is missing; the backup has no copy of it", key)
                    continue
                out.append({"id": key, "name": item["name"], "seconds": round(float(item["seconds"]), 3), "wav": base64.b64encode(data).decode()})
            return out

        return await self.hass.async_add_executor_job(read)

    def _free_name(self, name: str, key: str) -> str:
        """
        Ein freier Name für einen zurückgeholten Ton: ist der Name vergeben, mit dem Ende der Kennung in Klammern, der Name davor gekürzt. Bis 2.17.x
        wurde ein Name mit 40 Zeichen hinten abgeschnitten und war wieder derselbe: der Ton fehlte still (Review 2026-12-14, FILES-10).
        """
        taken = {other["name"].casefold() for other in self.items.values()}
        if name.casefold() not in taken:
            return name
        for n in range(1, 100):
            mark = f" ({key[-4:]})" if n == 1 else f" ({key[-4:]}-{n})"
            candidate = " ".join(f"{name[: MAX_CUSTOM_NAME - len(mark)].rstrip()}{mark}".split())
            if candidate.casefold() not in taken:
                return candidate
        return name  # nach 99 Versuchen: das Hinzufügen lehnt ab, steht im Log

    async def async_import(self, sounds: list[dict[str, Any]]) -> list[str]:
        """Töne aus einer Sicherung zurückholen: nur, was es noch nicht gibt (gleiche Kennung bleibt unverändert). Gibt die neuen Kennungen zurück."""
        added: list[str] = []
        for item in sounds:
            key = item["id"]
            if self.has(key):
                continue
            try:
                raw = base64.b64decode(item["wav"], validate=True)
                await self.async_add(self._free_name(item["name"], key), raw, None, sound_id=key)
                added.append(key)
            except (SoundError, ValueError):
                _LOGGER.warning("a custom sound of the backup could not be restored")
        return added


def valid_backup_sounds(items: Any) -> list[dict[str, Any]]:
    """Eigene Töne einer Sicherung prüfen: Form, Kennung, Name, Base64 und Grösse; ob die Datei ein Ton ist, prüft das Zurückholen."""
    out: list[dict[str, Any]] = []
    for item in items if isinstance(items, list) else []:
        if not isinstance(item, dict) or not isinstance(item.get("id"), str) or not ID_RE.match(item["id"]) or not isinstance(item.get("name"), str) or not isinstance(item.get("wav"), str):
            continue
        if len(item["wav"]) > MAX_UPLOAD_BYTES * 4 // 3 + 16:
            continue
        # Ein leerer Name wird zu "Sound": hier gibt es keine Sprache von Home Assistant, Englisch ist die Grundsprache (Review 2026-12-14, FILES-15)
        out.append({"id": item["id"], "name": " ".join(item["name"].split())[:MAX_CUSTOM_NAME] or "Sound", "wav": item["wav"]})
    return out[:MAX_CUSTOM_SOUNDS]


# ----- Adressen -----


class CustomSoundView(HomeAssistantView):
    """
    Ein eigener Ton, wie er abgelegt ist (Vorhören im Panel). Nur mit Anmeldung (seit 2.16.0, Prüfung der Einreichung bei HACS: es sind die
    Dateien des Nutzers); das Panel holt ihn mit seiner Anmeldung (hass.fetchWithAuth). Lautsprecher spielen eigene Töne über
    sound_loop.CustomSoundLoopView mit signierter Adresse.
    """

    url = CUSTOM_URL_PATH + "/{name}.wav"
    name = "api:alarmageddon:custom_sound"
    requires_auth = True

    async def get(self, request: web.Request, name: str) -> web.Response:
        hass: HomeAssistant = request.app[KEY_HASS]
        reg: CustomSounds | None = hass.data.get(DATA_CUSTOM_SOUNDS)
        if reg is None or not reg.has(name):
            return web.Response(status=404)
        data = await hass.async_add_executor_job(reg.path(name).read_bytes)
        return web.Response(body=data, content_type="audio/wav", headers={"Cache-Control": "no-store"})


class SoundUploadView(HomeAssistantView):
    """Hochladen (Administratoren): Formular mit "name" und "file". Antwort: der neue Ton oder ein Fehlerschlüssel."""

    url = "/api/alarmageddon/sounds"
    name = "api:alarmageddon:sounds"
    requires_auth = True

    async def post(self, request: web.Request) -> web.Response:
        hass: HomeAssistant = request.app[KEY_HASS]
        user = request.get("hass_user")
        if user is None or not user.is_admin:
            return web.json_response({"error": "unauthorized"}, status=401)
        reg: CustomSounds | None = hass.data.get(DATA_CUSTOM_SOUNDS)
        if reg is None:
            return web.json_response({"error": "unavailable"}, status=503)
        if request.content_length and request.content_length > MAX_UPLOAD_BYTES + 64 * 1024:
            return web.json_response({"error": "too_big"}, status=413)
        name, raw = "", b""
        try:
            reader = await request.multipart()
            while (part := await reader.next()) is not None:
                if part.name == "name":
                    # Nur bis zu einer kleinen Grenze lesen (Review 2026-12-14, FILES-7): ohne Content-Length las `part.text()` den ganzen Teil
                    # in den Speicher. Ein echter Name hat höchstens MAX_CUSTOM_NAME Zeichen; darüber ist er ohnehin ungültig.
                    data = bytearray()
                    while chunk := await part.read_chunk(1024):
                        data += chunk
                        if len(data) > NAME_BYTES_MAX:
                            return web.json_response({"error": "name_invalid"}, status=400)
                    decoded = part.decode(bytes(data))  # wie part.text(): Übertragungskodierung (je nach aiohttp eine Koroutine)
                    if inspect.isawaitable(decoded):
                        decoded = await decoded
                    name = bytes(decoded).decode(part.get_charset(default="utf-8"))[:200]
                elif part.name == "file":
                    chunks: list[bytes] = []
                    size = 0
                    while chunk := await part.read_chunk(64 * 1024):
                        size += len(chunk)
                        if size > MAX_UPLOAD_BYTES:
                            return web.json_response({"error": "too_big"}, status=413)
                        chunks.append(chunk)
                    raw = b"".join(chunks)
        except (web.HTTPException, ValueError, AssertionError):
            return web.json_response({"error": "invalid_sound"}, status=400)
        try:
            item = await reg.async_add(name, raw, ffmpeg_binary(hass))
        except SoundError as err:
            return web.json_response({"error": err.code}, status=400)
        except Exception:  # noqa: BLE001 - das Panel bekommt immer eine lesbare Antwort, die Einzelheiten stehen im Protokoll
            _LOGGER.exception("Saving an uploaded sound failed")
            return web.json_response({"error": "server"}, status=500)
        return web.json_response({"sound": item})


async def async_setup(hass: HomeAssistant) -> CustomSounds:
    """Einmal je Home Assistant: Verzeichnis laden und die Adressen anmelden."""
    reg = hass.data.get(DATA_CUSTOM_SOUNDS)
    if reg is None:
        reg = CustomSounds(hass)
        await reg.async_load()
        await reg.async_probe()
        hass.data[DATA_CUSTOM_SOUNDS] = reg
        hass.http.register_view(CustomSoundView())
        hass.http.register_view(SoundUploadView())
    return reg
