"""
Kamerabilder der Alarme (2.48.0): Ablage für alle Anlagen und die Adressen, über die das Panel und das Handy sie holen.

Ablage: `alarmageddon_cameras/<Anlage>/<Alarm>/<Kamera>/<Millisekunden seit Beginn, davor mit Minus>.jpg` in der Konfiguration von Home Assistant, nie unter `/local`.
Ein eigenes Verzeichnis der Bilder gibt es nicht: beim Start wird der Ordner gelesen, so passen Liste und Dateien immer zusammen. Der Ordner liegt wie
Pläne und Töne in der Konfiguration, er ist also im Backup von Home Assistant; das Backup im Panel trägt nie Bilder (Entscheid des Nutzers).

Video (2.59.0, camera_tape.py): neben den Bildern liegt der Film als Video (`Clip`). Solange die Aufnahme läuft, je Bildgruppe eine Datei
`<Millisekunden>.ts`; daraus wird `<Millisekunden>_<Länge>.<Format>.mp4`. Beginn, Länge und Format stehen im Namen: so braucht es auch dafür kein Verzeichnis.
Für Platz, Aufbewahrung und Löschen zählt das Video wie die Bilder.

Eingangsverzögerung: diese Bilder bleiben nur im Speicher und kommen erst auf den Datenträger, wenn der Alarm auslöst (`async_flush`). Wer rechtzeitig
deaktiviert, hinterlässt so nichts, auch nicht nach einem Absturz.

Sicherheit: Dateiname und Ordner entstehen nur aus geprüften Teilen (Kennung des Alarms als Ziffern, Kamera aus der Entität, Zahl); die Adressen suchen im
Verzeichnis im Speicher und bauen nie einen Pfad aus dem, was der Browser schickt. Die Art eines Bilds sagen seine ersten Bytes, der Server dekodiert nie
ein Bild. Die Bilder der Alarme sehen nur Administratoren; die Adresse für das Handy ist signiert, gilt nur für dieses eine Bild und nur kurz.
"""

from __future__ import annotations

import asyncio
from collections import OrderedDict
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from functools import lru_cache
import logging
import os
from pathlib import Path
import re
import secrets
import shutil
import threading
import time
from typing import Any, NamedTuple

from aiohttp import web

from homeassistant.components.http import HomeAssistantView
from homeassistant.components.http.auth import async_sign_path
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.http import KEY_HASS

from .const import (
    CAMERA_FILM_URL,
    CAMERA_FREE_MIN,
    CAMERA_IMAGE_MAX,
    CAMERA_IMAGE_URL,
    CAMERA_IMAGES_DIR,
    CAMERA_LAST_MAX,
    CAMERA_LAST_URL,
    CAMERA_LIVE_URL,
    CAMERA_MEMORY_MAX,
    CAMERA_PUSH_MAX,
    CAMERA_PUSH_URL,
    CAMERA_PUSH_VALID,
    CAMERA_RING_MAX,
    CAMERA_RING_TOTAL,
    CAMERA_TAPE_GOP_BYTES,
    CAMERA_URL_VALID,
    DATA_CAMERA_IMAGES,
    DEFAULT_CAMERA_SETTINGS,
)
from .events import iso_time

_LOGGER = logging.getLogger(__name__)

MIME = {"jpg": "image/jpeg", "png": "image/png", "webp": "image/webp", "gif": "image/gif"}
_ENTRY = re.compile(r"\A[A-Za-z0-9]{1,64}\Z")
_RECORD = re.compile(r"\A[0-9]{12,30}\Z")
_CAMERA = re.compile(r"\A[a-z0-9_]{1,200}\Z")
_FILE = re.compile(r"\A(-?[0-9]{1,9})\.(jpg|png|webp|gif)\Z")  # mit Minus: vor dem Alarm (PastVision)
_CLIP = re.compile(r"\A(-?[0-9]{1,9})(?:_([0-9]{1,9})\.(avc|hevc)\.mp4|\.ts)\Z")  # ein Stück Video: Bildgruppe oder fertiger Film
_TIME = re.compile(r"\A[0-9]{1,13}\Z")  # Millisekunden
FILM_TELLS = 5000  # Millisekunden: so lang muss ein Film sein, damit seine Grösse etwas über den Platzbedarf sagt
# Nie ausführbar, nie geraten (auch wenn jemand die Adresse direkt öffnet), wie die Planbilder
HEADERS = {"X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox"}


class Shot(NamedTuple):
    """Ein Bild: Millisekunden seit Beginn des Alarms (negativ: davor), Endung, Grösse; `data` nur, solange es nicht auf dem Datenträger steht."""

    ms: int
    ext: str
    size: int
    data: bytes | None = None

    @property
    def name(self) -> str:
        return f"{self.ms}.{self.ext}"


class Clip(NamedTuple):
    """
    Ein Stück Video: Beginn in Millisekunden seit Beginn des Alarms (negativ: davor), `ext` "ts" (eine Bildgruppe, solange die Aufnahme läuft) oder "mp4" (der
    fertige Film mit `length` Millisekunden und dem Format `codec`), Grösse; `data` nur, solange es nicht auf dem Datenträger steht.
    """

    ms: int
    ext: str
    size: int
    data: bytes | None = None
    length: int = 0
    codec: str = ""

    @property
    def name(self) -> str:
        return f"{self.ms}_{self.length}.{self.codec}.mp4" if self.ext == "mp4" else f"{self.ms}.ts"


def image_ext(data: Any) -> str | None:
    """Die Art eines Bilds aus seinen ersten Bytes (nie aus dem, was die Kamera angibt); None: kein Bild, das Browser und Handy anzeigen."""
    if not isinstance(data, (bytes, bytearray)) or not 16 <= len(data) <= CAMERA_IMAGE_MAX:
        return None
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return "gif"
    return None


def record_key(record_id: Any) -> str | None:
    """Ordner eines Alarms: die Ziffern seiner Kennung (Beginn als ISO-Zeit); None bei allem, was keine solche Kennung ist."""
    if not iso_time(record_id):
        return None
    key = re.sub(r"[^0-9]", "", record_id)
    return key if _RECORD.match(key) else None


def _key_time(key: str) -> datetime | None:
    try:
        return datetime.strptime(key[:14], "%Y%m%d%H%M%S").replace(tzinfo=UTC)
    except ValueError:
        return None


@lru_cache(maxsize=1)
def ring_total() -> int:
    """
    So viel Arbeitsspeicher nimmt PastVision für alle Kameras zusammen höchstens (2.49.0, bis zu 5 Minuten zurück): CAMERA_RING_TOTAL, auf einem kleinen Rechner
    ein Achtel. Home Assistant darf nie am Speicher scheitern, sonst gibt es gar keinen Alarm.
    """
    try:
        size, pages = os.sysconf("SC_PAGE_SIZE"), os.sysconf("SC_PHYS_PAGES")
    except (AttributeError, OSError, ValueError):
        size = pages = -1
    return min(CAMERA_RING_TOTAL, size * pages // 8) if size > 0 and pages > 0 else CAMERA_RING_TOTAL // 2


class CameraImages:
    """Die Bilder aller Anlagen: Verzeichnis im Speicher (nur im Event-Loop geändert), Dateien im Executor."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self.dir = Path(hass.config.path(CAMERA_IMAGES_DIR))
        # Anlage -> Alarm (Ziffern) -> Kamera (ohne "camera.") -> Bilder, aufsteigend
        self.index: dict[str, dict[str, dict[str, list[Shot]]]] = {}
        self.clips: dict[str, dict[str, dict[str, list[Clip]]]] = {}  # dasselbe für das Video (2.59.0)
        self.finishing = asyncio.Lock()  # ein Film nach dem anderen wird fertig gemacht (camera_tape.async_finish)
        # Wer wissen will, dass sich die Zahl der Bilder einer Anlage ausserhalb eines laufenden Alarms geändert hat (Protokoll im Panel)
        self.on_change: dict[str, Callable[[], None]] = {}
        self.limits: dict[str, int] = {}  # Obergrenze je Anlage in Bytes (Einstellung "max_mb"); ohne Eintrag der Standard
        self.running: set[tuple[str, str]] = set()  # laufende Alarme: sie räumt die Obergrenze nie weg
        # Filme einer Eingangsverzögerung, die nie auslöste (2.57.0): wird der Platz knapp, fallen sie vor denen der Alarme weg (cameras.py führt die Liste)
        self.entry_only: set[tuple[str, str]] = set()
        self.fetching: dict[str, asyncio.Task] = {}  # laufende Anfrage je Kamera, für alle Anlagen gemeinsam (cameras.py)
        self._mutex = threading.Lock()  # eine Dateiaktion nach der anderen: nie ein Bild nach dem Löschen seines Alarms
        self._dropped: set[tuple[str, str]] = set()
        self._push: OrderedDict[str, tuple[bytes, str, float]] = OrderedDict()
        self._last: dict[str, tuple[bytes, str, datetime]] = {}
        self._warned = False
        self._ready = asyncio.Event()  # der Ordner ist gelesen (oder war nicht lesbar)

    # ----- Verzeichnis -----

    async def async_load(self) -> None:
        try:
            self.index, self.clips = await self.hass.async_add_executor_job(self._scan)
        finally:
            self._ready.set()

    async def async_ready(self) -> None:
        await self._ready.wait()

    def _scan(self) -> tuple[dict[str, dict[str, dict[str, list[Shot]]]], dict[str, dict[str, dict[str, list[Clip]]]]]:
        """Nur was genau in die Form der Ablage passt; alles andere im Ordner bleibt unberührt und unsichtbar (auch Verknüpfungen)."""
        out: dict[str, dict[str, dict[str, list[Shot]]]] = {}
        films: dict[str, dict[str, dict[str, list[Clip]]]] = {}

        def folders(path: Path, form: re.Pattern[str]) -> list[Path]:
            try:
                return sorted(p for p in path.iterdir() if form.match(p.name) and p.is_dir() and not p.is_symlink())
            except OSError:
                return []

        for entry in folders(self.dir, _ENTRY):
            for record in folders(entry, _RECORD):
                for camera in folders(record, _CAMERA):
                    shots, clips = [], []
                    try:
                        for file in camera.iterdir():
                            match, clip = _FILE.match(file.name), _CLIP.match(file.name)
                            if not (match or clip) or not file.is_file() or file.is_symlink() or not (size := file.stat().st_size):
                                continue
                            if match:
                                shots.append(Shot(int(match[1]), match[2], size))
                            elif clip[3]:
                                clips.append(Clip(int(clip[1]), "mp4", size, None, int(clip[2]), clip[3]))
                            else:
                                clips.append(Clip(int(clip[1]), "ts", size))
                    except OSError:
                        continue
                    if shots:
                        out.setdefault(entry.name, {}).setdefault(record.name, {})[camera.name] = sorted(shots)
                    if clips:
                        films.setdefault(entry.name, {}).setdefault(record.name, {})[camera.name] = sorted(clips, key=lambda c: c.ms)
        return out, films

    def _shots(self) -> list[Shot]:
        return [s for records in self.index.values() for cameras in records.values() for shots in cameras.values() for s in shots]

    def _clips(self, entry_id: str | None = None) -> list[Clip]:
        """Alle Stücke Video, oder die einer Anlage."""
        return [c for entry, records in self.clips.items() if entry_id in (None, entry) for cameras in records.values() for clips in cameras.values() for c in clips]

    def _records(self, entry_id: str) -> list[str]:
        """Die Alarme einer Anlage, von denen etwas abgelegt ist (Bilder oder Video)."""
        return sorted({*self.index.get(entry_id, {}), *self.clips.get(entry_id, {})})

    def _size(self, entry_id: str, key: str) -> int:
        """Was ein Alarm auf dem Datenträger belegt."""
        return (sum(s.size for shots in self.index.get(entry_id, {}).get(key, {}).values() for s in shots if s.data is None)
                + sum(c.size for clips in self.clips.get(entry_id, {}).get(key, {}).values() for c in clips if c.data is None))

    def usage(self) -> dict[str, int]:
        """Für die Schätzung im Panel: die mittlere Grösse eines Bilds und der Arbeitsspeicher, den PastVision höchstens nimmt (für alle Kameras, je Kamera)."""
        sizes = [s.size for s in self._shots() if s.data is None]
        films = [c for c in self._clips() if c.ext == "mp4" and c.length >= FILM_TELLS]  # ein Bruchstück sagt nichts: sein Vollbild zählte wie eine ganze Sekunde
        # `video`: Bytes je Sekunde der Filme, die es schon gibt (0: noch keiner); daraus schätzt das Panel den Platz für einen Alarm
        return {"average": round(sum(sizes) / len(sizes)) if sizes else 0, "memory": ring_total(), "ring": CAMERA_RING_MAX,
                "video": round(sum(c.size for c in films) * 1000 / sum(c.length for c in films)) if films else 0}

    def used(self, entry_id: str) -> int:
        """Belegter Platz einer Anlage auf dem Datenträger."""
        return sum(self._size(entry_id, key) for key in self._records(entry_id))

    def count(self, entry_id: str, record_id: Any) -> int:
        key = record_key(record_id)
        return sum(len(shots) for shots in self.index.get(entry_id, {}).get(key or "", {}).values())

    def listing(self, entry_id: str, record_id: Any) -> dict[str, list[Shot]]:
        return self.index.get(entry_id, {}).get(record_key(record_id) or "", {})

    def clip_listing(self, entry_id: str, record_id: Any) -> dict[str, list[Clip]]:
        """Das Video eines Alarms je Kamera."""
        return self.clips.get(entry_id, {}).get(record_key(record_id) or "", {})

    def clip_list(self, entry_id: str, key: str, name: str) -> list[Clip]:
        return list(self.clips.get(entry_id, {}).get(key, {}).get(name, []))

    def film_mark(self, entry_id: str, record_id: Any) -> int:
        """Eine Zahl, die sich ändert, sobald sich am Video eines Alarms etwas ändert: daran sieht das Panel, dass es neu fragen muss."""
        clips = [c for listed in self.clip_listing(entry_id, record_id).values() for c in listed]
        return sum(c.length for c in clips) + len(clips)

    @callback
    def _changed(self, entry_id: str) -> None:
        if (listener := self.on_change.get(entry_id)) is not None:
            try:
                listener()
            except Exception:  # noqa: BLE001 - nur die Anzeige im Protokoll
                _LOGGER.exception("The log could not be told about the camera images")

    # ----- Schreiben -----

    async def async_add(self, entry_id: str, record_id: str, camera: str, ms: int, data: bytes, memory: bool = False) -> bool:
        """Ein Bild zum Alarm legen; `memory`: nur im Speicher (Eingangsverzögerung). False: kein Platz, kein Bild oder der Alarm ist gelöscht."""
        key, ext, name = record_key(record_id), image_ext(data), camera.removeprefix("camera.")
        if key is None or ext is None or not _ENTRY.match(entry_id) or not _CAMERA.match(name) or not -(10**6) < ms < 10**9:
            return False
        if (entry_id, key) in self._dropped:
            return False
        if memory:
            if self._in_memory() + len(data) > ring_total() + CAMERA_MEMORY_MAX:
                return False
            self._insert(entry_id, key, name, Shot(ms, ext, len(data), bytes(data)))
            return True
        if not await self._store(entry_id, key, name, f"{ms}.{ext}", data) or (entry_id, key) in self._dropped:
            return False
        self._insert(entry_id, key, name, Shot(ms, ext, len(data)))
        return True

    def _in_memory(self) -> int:
        """Was von Eingangsverzögerungen im Arbeitsspeicher liegt, Bilder und Video."""
        return sum(s.size for s in self._shots() if s.data is not None) + sum(c.size for c in self._clips() if c.data is not None)

    async def async_add_clip(self, entry_id: str, record_id: str, camera: str, ms: int, data: bytes, memory: bool = False) -> bool:
        """Eine Bildgruppe zum Alarm legen, wie ein Bild (`async_add`). Was darin steht, prüft erst, wer den Film daraus macht (camera_tape.py)."""
        key, name = record_key(record_id), camera.removeprefix("camera.")
        if key is None or not _ENTRY.match(entry_id) or not _CAMERA.match(name) or not -(10**6) < ms < 10**9 or not 188 <= len(data) <= CAMERA_TAPE_GOP_BYTES:
            return False
        if (entry_id, key) in self._dropped:
            return False
        if memory:
            if self._in_memory() + len(data) > ring_total() + CAMERA_MEMORY_MAX:
                return False
            self._insert_clip(entry_id, key, name, Clip(ms, "ts", len(data), bytes(data)))
            return True
        if not await self._store(entry_id, key, name, f"{ms}.ts", data) or (entry_id, key) in self._dropped:
            return False
        self._insert_clip(entry_id, key, name, Clip(ms, "ts", len(data)))
        return True

    @callback
    def _insert_clip(self, entry_id: str, key: str, name: str, clip: Clip) -> None:
        clips = self.clips.setdefault(entry_id, {}).setdefault(key, {}).setdefault(name, [])
        clips[:] = sorted([*(c for c in clips if c.name != clip.name), clip], key=lambda c: (c.ms, c.ext))

    @callback
    def _insert(self, entry_id: str, key: str, name: str, shot: Shot) -> None:
        shots = self.index.setdefault(entry_id, {}).setdefault(key, {}).setdefault(name, [])
        # Dasselbe Bild noch einmal (Alarm nach einem Neuladen in derselben Millisekunde): eines bleibt
        shots[:] = sorted([*(s for s in shots if s.ms != shot.ms), shot], key=lambda s: s.ms)

    async def _store(self, entry_id: str, key: str, name: str, file: str, data: bytes) -> bool:
        """
        Ein Bild auf den Datenträger. Fehlt dort der freie Platz, geben zuerst die ältesten Alarme der Anlage ihre Bilder her (2.49.0): das Bild von jetzt ist
        wichtiger. Reicht auch das nicht (etwas anderes füllt den Datenträger), bleiben sie, und dieses Bild fällt weg.
        """
        if not self._make_room(entry_id, len(data)):
            return False
        missing = await self.hass.async_add_executor_job(self._write, entry_id, key, name, file, data)
        if missing > 0:
            old = self._old(entry_id)
            if missing > sum(size for _key, size in old):
                self._warn("there is too little free space")
                return False
            for gone, size in old:
                if missing > 0:
                    await self.async_drop(entry_id, gone)
                    missing -= size
            missing = await self.hass.async_add_executor_job(self._write, entry_id, key, name, file, data)
            if missing > 0:
                self._warn("there is too little free space")
        return missing == 0

    def _old(self, entry_id: str) -> list[tuple[str, int]]:
        """
        Die Alarme einer Anlage mit ihrer Grösse, in der Reihenfolge, in der sie Platz machen: zuerst die Eingangsverzögerungen, die nie auslösten (2.57.0,
        Entscheid des Nutzers: häufiges Heimkommen verdrängt nie den Film eines echten Alarms), dann die Alarme; je der älteste zuerst, nie ein laufender.
        """
        keys = sorted(self._records(entry_id), key=lambda key: ((entry_id, key) not in self.entry_only, key))
        return [(key, self._size(entry_id, key)) for key in keys if (entry_id, key) not in self.running]

    def _write(self, entry_id: str, key: str, name: str, file: str, data: bytes) -> int:
        """0: geschrieben, -1: nicht (gelöscht oder ein Fehler), sonst so viele Bytes fehlen auf dem Datenträger."""
        with self._mutex:
            if (entry_id, key) in self._dropped:
                return -1
            folder = self.dir / entry_id / key / name
            try:
                folder.mkdir(parents=True, exist_ok=True)
                if (missing := CAMERA_FREE_MIN - shutil.disk_usage(folder).free) > 0:
                    return missing
                (folder / file).write_bytes(data)
            except OSError as err:
                self._warn(type(err).__name__)
                return -1
            return 0

    def _warn(self, reason: str) -> None:
        if not self._warned:
            self._warned = True
            _LOGGER.warning("Camera images of an alarm could not be stored: %s", reason)

    @callback
    def _make_room(self, entry_id: str, size: int = 0) -> bool:
        """Obergrenze der Anlage (seit 2.49.0 wählbar, `limits`): die ältesten Alarme geben ihre Bilder her, nie ein laufender."""
        limit = self.limits.get(entry_id, DEFAULT_CAMERA_SETTINGS["max_mb"] * 1024 * 1024)
        used = self.used(entry_id)
        for key, freed in self._old(entry_id):
            if used + size <= limit:
                break
            used -= freed
            self.async_drop(entry_id, key)
        return used + size <= limit

    async def async_flush(self, entry_id: str, record_id: str) -> None:
        """Der Alarm hat ausgelöst: die Bilder der Eingangsverzögerung auf den Datenträger. Was nicht hinpasst, fällt weg."""
        key = record_key(record_id)
        for name, shots in list(self.index.get(entry_id, {}).get(key or "", {}).items()):
            for shot in [s for s in shots if s.data is not None]:
                stored = await self._store(entry_id, key, name, shot.name, shot.data)
                if (entry_id, key) in self._dropped:
                    return
                shots[:] = [s._replace(data=None) if s is shot else s for s in shots if s is not shot or stored]
        for name, clips in list(self.clips.get(entry_id, {}).get(key or "", {}).items()):
            for clip in [c for c in clips if c.data is not None]:
                stored = await self._store(entry_id, key, name, clip.name, clip.data)
                if (entry_id, key) in self._dropped:
                    return
                clips[:] = [c._replace(data=None) if c is clip else c for c in clips if c is not clip or stored]

    # ----- Löschen -----

    @callback
    def async_drop(self, entry_id: str, key: str) -> asyncio.Future[None]:
        """Alle Bilder eines Alarms löschen (`key`: record_key). Sofort aus dem Verzeichnis, die Dateien gleich danach im Executor (darauf wartet, wer will)."""
        if not _ENTRY.match(entry_id) or not _RECORD.match(key):
            (done := self.hass.loop.create_future()).set_result(None)
            return done
        self._dropped.add((entry_id, key))
        self.entry_only.discard((entry_id, key))
        cameras = self.index.get(entry_id, {}).pop(key, None)
        if not self.index.get(entry_id):
            self.index.pop(entry_id, None)
        cameras = self.clips.get(entry_id, {}).pop(key, None) or cameras
        if not self.clips.get(entry_id):
            self.clips.pop(entry_id, None)
        # Auch ohne Eintrag im Verzeichnis: ein Bild, das gerade geschrieben wird, steht noch nicht darin
        removed = self.hass.async_add_executor_job(self._remove, self.dir / entry_id / key)
        if cameras:
            self._changed(entry_id)
        return removed

    def _remove(self, folder: Path) -> None:
        with self._mutex:
            shutil.rmtree(folder, ignore_errors=True)
            try:
                folder.parent.rmdir()  # der Ordner der Anlage, nur wenn er leer ist
            except OSError:
                pass

    @callback
    def async_drop_recording(self, entry_id: str, record_id: Any) -> bool:
        """Die Bilder eines Alarms löschen; False, wenn es keine gab."""
        key = record_key(record_id)
        if key is None or key not in self._records(entry_id):
            return False
        self.async_drop(entry_id, key)
        return True

    @callback
    def async_drop_memory(self, entry_id: str, keep: str | None) -> None:
        """Bilder einer Eingangsverzögerung, die es nicht mehr gibt (die Anlage lud neu und lief nicht weiter); `keep`: der laufende Alarm."""
        self.running = {(e, k) for e, k in self.running if e != entry_id or k == keep}
        for key in self._records(entry_id):
            held = [*self.index.get(entry_id, {}).get(key, {}).values(), *self.clips.get(entry_id, {}).get(key, {}).values()]
            if key != keep and any(item.data is not None for items in held for item in items):
                self.async_drop(entry_id, key)

    @callback
    def async_prune(self, entry_id: str, known: set[str], keep_days: int, now: datetime) -> None:
        """Aufbewahrung: Bilder von Alarmen, die es im Protokoll nicht mehr gibt (`known`: ihre Kennungen), und von zu alten. Nie ein laufender."""
        keys = {record_key(r) for r in known}
        limit = now - timedelta(days=keep_days)
        for key in self._records(entry_id):
            if (entry_id, key) in self.running:
                continue
            when = _key_time(key)
            if key not in keys or when is None or when < limit:
                self.async_drop(entry_id, key)
        self._make_room(entry_id)  # eine kleinere Obergrenze gilt gleich, nicht erst beim nächsten Alarm

    async def async_remove_entry(self, entry_id: str) -> None:
        """Alle Bilder einer Anlage löschen (Anlage gelöscht oder ihr Protokoll zurückgesetzt)."""
        if not _ENTRY.match(entry_id):
            return
        for key in self._records(entry_id):
            self.async_drop(entry_id, key)
        self.limits.pop(entry_id, None)
        await self.hass.async_add_executor_job(self._remove, self.dir / entry_id)

    async def async_cleanup(self, known: set[str]) -> None:
        """Bilder von Anlagen, die es nicht mehr gibt (Aufräumen der Reste, einmal am Tag)."""
        for entry_id in [e for e in {*self.index, *self.clips} if e not in known]:
            await self.async_remove_entry(entry_id)

    # ----- Video: aus Bildgruppen wird der Film (camera_tape.async_finish) -----

    def folder(self, entry_id: str, key: str, name: str) -> Path:
        """Ordner einer Kamera in einem Alarm. Nur mit Teilen aus dem Verzeichnis aufrufen: sie sind dort schon geprüft."""
        return self.dir / entry_id / key / name

    async def async_clip_bytes(self, entry_id: str, key: str, name: str, clip: Clip) -> bytes | None:
        """Eine Bildgruppe, wie sie auf dem Datenträger steht."""
        if clip not in self.clips.get(entry_id, {}).get(key, {}).get(name, []) or clip.ext != "ts":
            return None
        if clip.data is not None:
            return clip.data
        try:
            return await self.hass.async_add_executor_job((self.folder(entry_id, key, name) / clip.name).read_bytes)
        except OSError:
            return None

    async def async_swap(self, entry_id: str, key: str, name: str, gone: list[Clip], new: Clip | None, tmp: Path | None) -> bool:
        """
        Der Film ist geschrieben (`tmp`): er bekommt seinen Namen, und die Stücke, aus denen er entstand (`gone`), verschwinden. Ohne `new` nur das. Ist der
        Alarm inzwischen gelöscht, bleibt nichts zurück.
        """
        size = await self.hass.async_add_executor_job(self._swap, entry_id, key, name, [c.name for c in gone], new.name if new else None, tmp)
        clips = self.clips.get(entry_id, {}).get(key, {}).get(name)
        if clips is None:
            return False  # der Alarm ist inzwischen gelöscht: sein Eintrag ist weg, und die Datei hat `_swap` gar nicht erst umbenannt
        names = {c.name for c in gone}
        clips[:] = [c for c in clips if c.name not in names]
        if new is not None and size > 0:
            self._insert_clip(entry_id, key, name, new._replace(size=size, data=None))
        elif not clips:
            self.clips[entry_id][key].pop(name, None)
        self._changed(entry_id)
        return new is None or size > 0

    def _swap(self, entry_id: str, key: str, name: str, gone: list[str], new: str | None, tmp: Path | None) -> int:
        """Grösse des neuen Films; 0: es gibt keinen (nicht verlangt, Alarm gelöscht oder ein Fehler)."""
        with self._mutex:
            folder = self.dir / entry_id / key / name
            size = 0
            try:
                if (entry_id, key) not in self._dropped and new is not None and tmp is not None:
                    size = tmp.stat().st_size
                    tmp.replace(folder / new)
                for file in gone if size or new is None else []:
                    (folder / file).unlink(missing_ok=True)
            except OSError as err:
                self._warn(type(err).__name__)
                size = 0
            if tmp is not None:
                try:
                    tmp.unlink(missing_ok=True)
                except OSError:
                    pass
            return size

    def clip_file(self, entry_id: str, key: str, camera: str, name: str) -> Path | None:
        """Die Datei eines fertigen Films. Gesucht wird im Verzeichnis: was dort nicht steht, gibt es nicht."""
        clip = next((c for c in self.clips.get(entry_id, {}).get(key, {}).get(camera, []) if c.name == name and c.ext == "mp4" and c.data is None), None)
        return self.dir / entry_id / key / camera / clip.name if clip is not None else None

    @callback
    def signed_clip(self, entry_id: str, record_id: str, camera: str, clip: Clip) -> str:
        """Adresse eines Films für das Panel, signiert wie die eines Bilds."""
        return async_sign_path(self.hass, f"{CAMERA_FILM_URL}/{entry_id}/{record_key(record_id)}/{camera}/{clip.name}", timedelta(seconds=CAMERA_URL_VALID))

    # ----- Lesen -----

    async def async_read(self, entry_id: str, key: str, camera: str, name: str) -> tuple[bytes, str] | None:
        """Ein Bild eines Alarms. Gesucht wird im Verzeichnis: was dort nicht steht, gibt es nicht."""
        shot = next((s for s in self.index.get(entry_id, {}).get(key, {}).get(camera, []) if s.name == name), None)
        if shot is None:
            return None
        if shot.data is not None:
            return shot.data, MIME[shot.ext]
        try:
            return await self.hass.async_add_executor_job((self.dir / entry_id / key / camera / shot.name).read_bytes), MIME[shot.ext]
        except OSError:
            return None

    @callback
    def signed(self, entry_id: str, record_id: str, camera: str, shot: Shot) -> str:
        """Adresse eines Bilds für das Panel, signiert mit der Anmeldung der Verbindung, die danach fragt (ein Administrator)."""
        return async_sign_path(self.hass, f"{CAMERA_IMAGE_URL}/{entry_id}/{record_key(record_id)}/{camera}/{shot.name}", timedelta(seconds=CAMERA_URL_VALID))

    # ----- Letztes Bild je Kamera (nur im Speicher) -----

    @callback
    def note_last(self, camera: str, data: bytes, now: datetime) -> None:
        ext = image_ext(data)
        if ext is not None and len(data) <= CAMERA_LAST_MAX:
            self._last[camera] = (bytes(data), MIME[ext], now)

    def last(self, camera: str) -> tuple[bytes, str, datetime] | None:
        return self._last.get(camera)

    @callback
    def forget_last(self, used: set[str]) -> None:
        """Bilder von Kameras, die keine Anlage mehr nutzt."""
        for camera in [c for c in self._last if c not in used]:
            del self._last[camera]

    # ----- Bild einer Meldung -----

    @callback
    def push_url(self, data: bytes) -> str | None:
        """
        Signierte Adresse eines Bilds für das Handy. Das Bild bleibt im Speicher (auch wenn die Anlage keine Bilder speichert), die Kennung ist zufällig. Die
        Adresse ist ein Zugang zu genau diesem Bild: sie steht nie im Log, in einer Aufzeichnung oder in einem Befund.
        """
        ext = image_ext(data)
        if ext is None:
            return None
        now = time.monotonic()
        for token in [t for t, (_d, _m, until) in self._push.items() if until <= now]:
            del self._push[token]
        while len(self._push) >= CAMERA_PUSH_MAX:
            self._push.popitem(last=False)
        token = secrets.token_hex(16)
        self._push[token] = (bytes(data), MIME[ext], now + CAMERA_PUSH_VALID)
        return async_sign_path(self.hass, f"{CAMERA_PUSH_URL}/{token}.{ext}", timedelta(seconds=CAMERA_PUSH_VALID), use_content_user=True)

    def push_image(self, name: str) -> tuple[bytes, str] | None:
        item = self._push.get(name.partition(".")[0])
        return (item[0], item[1]) if item is not None and item[2] > time.monotonic() else None


def _images(request: web.Request) -> CameraImages | None:
    hass: HomeAssistant = request.app[KEY_HASS]
    return hass.data.get(DATA_CAMERA_IMAGES)


def is_admin(request: web.Request) -> bool:
    user = request.get("hass_user")
    return user is not None and user.is_admin


class CameraImageView(HomeAssistantView):
    """Ein Bild eines Alarms, nur für Administratoren (auch mit signierter Adresse: sie trägt die Anmeldung dessen, der sie bekam)."""

    url = CAMERA_IMAGE_URL + "/{entry_id}/{recording}/{camera}/{name}"
    name = "api:alarmageddon:camera_image"
    requires_auth = True

    async def get(self, request: web.Request, entry_id: str, recording: str, camera: str, name: str) -> web.Response:
        if not is_admin(request):
            return web.json_response({"error": "unauthorized"}, status=401)
        images = _images(request)
        found = await images.async_read(entry_id, recording, camera, name) if images is not None else None
        if found is None:
            return web.Response(status=404)
        # Ein Bild ändert sich nie: beim Abspielen holt der Browser es nur einmal
        return web.Response(body=found[0], content_type=found[1], headers={**HEADERS, "Cache-Control": f"private, max-age={CAMERA_URL_VALID}"})


class CameraFilmView(HomeAssistantView):
    """
    Der Film eines Alarms als Videodatei, nur für Administratoren. `FileResponse` liefert auch Teile (Range): ohne sie spielt Safari kein Video, und niemand
    könnte darin springen. Der Pfad entsteht aus dem Verzeichnis, nie aus der Adresse.
    """

    url = CAMERA_FILM_URL + "/{entry_id}/{recording}/{camera}/{name}"
    name = "api:alarmageddon:camera_film"
    requires_auth = True

    async def get(self, request: web.Request, entry_id: str, recording: str, camera: str, name: str) -> web.StreamResponse:
        if not is_admin(request):
            return web.json_response({"error": "unauthorized"}, status=401)
        images = _images(request)
        file = images.clip_file(entry_id, recording, camera, name) if images is not None else None
        if file is None or not await request.app[KEY_HASS].async_add_executor_job(file.is_file):
            return web.Response(status=404)
        return web.FileResponse(file, headers={**HEADERS, "Content-Type": "video/mp4", "Cache-Control": f"private, max-age={CAMERA_URL_VALID}"})


class CameraLastView(HomeAssistantView):
    """Das letzte Bild einer Kamera der Anlagen, nur für Administratoren (abgedunkelt hinter "Kein Bild")."""

    url = CAMERA_LAST_URL + "/{camera}"
    name = "api:alarmageddon:camera_last"
    requires_auth = True

    async def get(self, request: web.Request, camera: str) -> web.Response:
        if not is_admin(request):
            return web.json_response({"error": "unauthorized"}, status=401)
        images = _images(request)
        found = images.last(camera) if images is not None else None
        if found is None:
            return web.Response(status=404)
        return web.Response(body=found[0], content_type=found[1], headers={**HEADERS, "Cache-Control": "private, no-store"})


class CameraLiveView(HomeAssistantView):
    """
    Das nächste Bild einer Kamera der Anlagen für das Live-Bild im Panel, nur für Administratoren. `after`: der Zeitpunkt des letzten Bilds, das der Browser
    hat (Millisekunden); die Antwort kommt, sobald es ein neueres gibt. Mit `once` nur ein Bild, ohne dass das Rad der Kamera danach weiterdreht.
    """

    url = CAMERA_LIVE_URL + "/{camera}"
    name = "api:alarmageddon:camera_live"
    requires_auth = True

    async def get(self, request: web.Request, camera: str) -> web.Response:
        if not is_admin(request):
            return web.json_response({"error": "unauthorized"}, status=401)
        from .cameras import async_live  # noqa: PLC0415 - cameras.py baut auf dieser Datei auf

        after = request.query.get("after", "0")
        if not _TIME.match(after):
            return web.Response(status=400)
        code, found = await async_live(request.app[KEY_HASS], camera, datetime.fromtimestamp(int(after) / 1000, UTC), "once" in request.query)
        if found is None:
            return web.json_response({"error": code}, status=404 if code == "missing" else 503)
        when, data = found
        headers = {**HEADERS, "Cache-Control": "private, no-store", "X-Image-Time": str(round(when.timestamp() * 1000))}
        return web.Response(body=data, content_type=MIME[image_ext(data) or "jpg"], headers=headers)


class CameraPushView(HomeAssistantView):
    """Das Bild einer Meldung: die Adresse ist signiert und nennt eine zufällige Kennung, darum ohne Administratorrecht (das Handy holt es selbst)."""

    url = CAMERA_PUSH_URL + "/{name}"
    name = "api:alarmageddon:camera_push"
    requires_auth = True

    async def get(self, request: web.Request, name: str) -> web.Response:
        images = _images(request)
        found = images.push_image(name) if images is not None else None
        if found is None:
            return web.Response(status=404)
        return web.Response(body=found[0], content_type=found[1], headers={**HEADERS, "Cache-Control": "private, no-store"})


async def async_get_images(hass: HomeAssistant) -> CameraImages:
    """Die eine Instanz. Zuerst eingetragen, dann gelesen: laden mehrere Anlagen zugleich, entsteht nie eine zweite, und jede wartet, bis gelesen ist."""
    if (images := hass.data.get(DATA_CAMERA_IMAGES)) is None:
        images = hass.data[DATA_CAMERA_IMAGES] = CameraImages(hass)
        for view in (CameraImageView, CameraFilmView, CameraLastView, CameraLiveView, CameraPushView):
            hass.http.register_view(view())
        await images.async_load()
    await images.async_ready()
    return images
