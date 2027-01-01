"""
PastVision (2.48.0, Wunsch und Name des Nutzers, 2027-01-01): die letzten Sekunden jeder Kamera liegen bereit, wie bei einer Bodycam.

Ein Rad je Kamera holt laufend Bilder und wirft die alten weg. Spricht etwas an, steht die Verbindung schon, und der Alarm zeigt auch, was kurz davor war.
Die Bilder liegen nur im Arbeitsspeicher, nie auf dem Datenträger; erst ein Alarm legt sie ab (cameras.py).

Es gibt genau ein Rad je Kamera, für alle Anlagen: wer Bilder braucht (PastVision, ein Alarm, die Meldung, das offene Live-Bild), meldet sich an (`want`) und
nimmt sie von hier. So bekommt eine Kamera nie zwei Anfragen zugleich. Ohne Anmeldung steht das Rad still; es wartet nur kurz (CAMERA_LINGER), damit das
Neuladen einer Anlage die Verbindung nicht abbricht.

Zwei Wege zum Bild (camera_fetch.py): einzelne Bilder über Home Assistant, oder ein laufender Film über ffmpeg, wenn das Standbild aus dem Videostrom kommt
oder die einzelnen Bilder zu lange brauchen. Liefert ein Weg nichts, kommt der andere an die Reihe. Eine Kamera ohne Bild bekommt immer seltener eine
Anfrage, im Alarm aber weiter im Takt.

Bis zu 5 Minuten zurück (2.49.0, Wunsch des Nutzers): wird der Speicher knapp, fällt nie die Zeit weg. Auch der eingestellte Takt bleibt (2.50.0, Meldung des
Nutzers: 0.5 s eingestellt, im Film alle 3 s ein Bild): der Film komprimiert seine Bilder dann stärker (`_tune`). Erst wenn auch das nicht reicht, oder bei einer
Kamera, die nur fertige Standbilder liefert, gibt es von früher weniger Bilder (`_thin`).

Ob eine Kamera ausgefallen ist, sagt nur die Prüfung (cameras.py): das Rad meldet Bilder, nie Ausfälle.
"""

from __future__ import annotations

import asyncio
from collections import deque
from collections.abc import Callable, Hashable, Iterator
from contextlib import aclosing, contextmanager
from dataclasses import dataclass, field
from datetime import datetime, timedelta
import logging
import math
import statistics
from typing import NamedTuple

from homeassistant.core import HomeAssistant, callback
from homeassistant.util import dt as dt_util

from .camera_fetch import CameraError, async_film, async_still, is_off, ready, stills_from_stream
from .camera_store import CameraImages, ring_total
from .const import (
    CAMERA_FILM_BETTER,
    CAMERA_FILM_QUALITY,
    CAMERA_FILM_RETRY,
    CAMERA_LINGER,
    CAMERA_OFF_RETRY,
    CAMERA_RETRY_MAX,
    CAMERA_RING_MAX,
    CAMERA_TIMEOUT,
    CAMERA_VIEW_EVERY,
    CAMERA_VIEW_KEEP,
    DATA_PAST_VISION,
)

_LOGGER = logging.getLogger(__name__)

FILM_TRIES = 3  # so oft darf der Film ohne ein einziges Bild scheitern, dann bleibt es eine Weile bei einzelnen Bildern
SLOW_STILLS = 2  # so oft hintereinander darf ein einzelnes Bild länger brauchen als der Takt
TUNE_MIN, TUNE_MAX = 10, 60  # an so vielen Bildern misst der Film, ob sie in den Speicher passen
GAP_FRAMES = 10  # an so vielen Abständen zeigt sich der echte Takt einer Kamera


class Frame(NamedTuple):
    """Ein Bild des Rads."""

    when: datetime
    data: bytes


class Want(NamedTuple):
    """Wer Bilder braucht: im Takt `every`, `keep` Sekunden zurück, `urgent` im Alarm (auch nach einem Fehler im Takt weiter)."""

    every: float
    keep: float
    urgent: bool


@dataclass
class _Wheel:
    """Das Rad einer Kamera."""

    entity_id: str
    wants: dict[Hashable, Want] = field(default_factory=dict)
    frames: deque[Frame] = field(default_factory=deque)
    size: int = 0
    task: asyncio.Task | None = None
    changed: asyncio.Event = field(default_factory=asyncio.Event)  # jemand hat sich angemeldet
    fresh: asyncio.Event = field(default_factory=asyncio.Event)  # ein neues Bild ist da (danach gilt ein neues Ereignis)
    ok: bool = False  # der letzte Versuch brachte ein Bild
    fails: int = 0
    slow: int = 0
    film_fails: int = 0
    still_next: bool = False
    no_film_until: float = 0.0
    watched_until: float = 0.0
    idle_until: float = 0.0  # ohne Anmeldung dreht es noch bis dahin
    quality: int = CAMERA_FILM_QUALITY[0]  # Kompression des Films
    tuned: float = -math.inf  # wann sie sich zuletzt geändert hat

    @property
    def every(self) -> float:
        return min((w.every for w in self.wants.values()), default=CAMERA_VIEW_EVERY)

    @property
    def keep(self) -> float:
        return max((w.keep for w in self.wants.values()), default=0.0)

    @property
    def count(self) -> int:
        """So viele Bilder soll es behalten."""
        return math.ceil(self.keep / self.every) + 1

    @property
    def urgent(self) -> bool:
        return any(w.urgent for w in self.wants.values())

    async def sleep(self, seconds: float) -> None:
        """Warten; meldet sich inzwischen jemand an, geht es sofort weiter."""
        self.changed.clear()
        try:
            async with asyncio.timeout(max(0.0, seconds)):
                await self.changed.wait()
        except TimeoutError:
            pass


class PastVision:
    """Die Räder aller Kameras aller Anlagen."""

    def __init__(self, hass: HomeAssistant, images: CameraImages) -> None:
        self.hass = hass
        self.images = images
        self.wheels: dict[str, _Wheel] = {}
        # Je Anlage: eine Kamera hat ein Bild geliefert (für die Prüfung in cameras.py)
        self.listeners: dict[str, Callable[[str, datetime], None]] = {}

    # ----- Anmelden -----

    @callback
    def want(self, key: Hashable, entity_id: str, every: float, keep: float = 0.0, urgent: bool = False) -> None:
        wheel = self.wheels.get(entity_id)
        if wheel is None:
            wheel = self.wheels[entity_id] = _Wheel(entity_id)
        want = Want(every, keep, urgent)
        if wheel.wants.get(key) != want:
            wheel.wants[key] = want
            wheel.changed.set()
        if wheel.task is None:
            # Nicht sofort anlaufen (eager_start): wer anmeldet, kann der Zuhörer des Automaten sein, dort läuft nie Code einer fremden Kamera
            wheel.task = self.hass.async_create_background_task(self._run(wheel), f"alarmageddon PastVision {entity_id}", eager_start=False)

    @callback
    def release(self, key: Hashable, entity_id: str | None = None) -> None:
        """Abmelden, für eine Kamera oder für alle."""
        for wheel in [self.wheels[entity_id]] if entity_id in self.wheels else [] if entity_id else list(self.wheels.values()):
            self._drop(wheel, key)

    @callback
    def _drop(self, wheel: _Wheel, key: Hashable) -> None:
        if wheel.wants.pop(key, None) is not None and not wheel.wants:
            wheel.idle_until = asyncio.get_running_loop().time() + CAMERA_LINGER

    @contextmanager
    def wanted(self, entity_id: str, every: float, keep: float = 0.0) -> Iterator[None]:
        """Für die Dauer einer Aufgabe im Alarm anmelden."""
        key = object()
        self.want(key, entity_id, every, keep, True)
        try:
            yield
        finally:
            self.release(key, entity_id)

    # ----- Bilder nehmen -----

    def turning(self, entity_id: str) -> bool:
        """Liefert das Rad dieser Kamera gerade Bilder?"""
        wheel = self.wheels.get(entity_id)
        return wheel is not None and wheel.ok and bool(wheel.wants)

    def since(self, entity_id: str, after: datetime) -> list[Frame]:
        """Die Bilder nach diesem Zeitpunkt, das älteste zuerst."""
        wheel = self.wheels.get(entity_id)
        return [f for f in wheel.frames if f.when > after] if wheel is not None else []

    def kept(self, entity_id: str, now: datetime) -> list[Frame]:
        """
        Was PastVision von dieser Kamera bereithält: nur solange ihr Rad zurückschaut (nicht bloss fürs Live-Bild), und nie das eine alte Bild, das von einer
        längst ausgefallenen Kamera übrig ist.
        """
        wheel = self.wheels.get(entity_id)
        return self.since(entity_id, now - timedelta(seconds=wheel.keep + 2 * wheel.every)) if wheel is not None and wheel.keep else []

    def gap(self, entity_id: str) -> float | None:
        """Der echte Takt: so viele Sekunden lagen zuletzt zwischen zwei Bildern. Er kann schlechter sein als eingestellt, wenn die Kamera nicht mehr liefert."""
        frames = list(self.wheels[entity_id].frames)[-GAP_FRAMES - 1:] if entity_id in self.wheels else []
        return statistics.median((b.when - a.when).total_seconds() for a, b in zip(frames, frames[1:])) if len(frames) > 3 else None

    async def async_next(self, entity_id: str, after: datetime, seconds: float) -> Frame | None:
        """Das neueste Bild nach diesem Zeitpunkt; gibt es noch keines, darauf warten (höchstens `seconds`)."""
        end = asyncio.get_running_loop().time() + seconds
        while (wheel := self.wheels.get(entity_id)) is not None:
            if wheel.frames and wheel.frames[-1].when > after:
                return wheel.frames[-1]
            try:
                async with asyncio.timeout_at(end):
                    await wheel.fresh.wait()
            except TimeoutError:
                return None
        return None

    async def async_watch(self, entity_id: str, after: datetime) -> Frame | None:
        """Ein Bild für das offene Live-Bild im Panel. Das Rad dreht, solange jemand zusieht (bis kurz nach der letzten Anfrage)."""
        ready(self.hass, entity_id)
        self.want("view", entity_id, CAMERA_VIEW_EVERY)
        self.wheels[entity_id].watched_until = asyncio.get_running_loop().time() + CAMERA_VIEW_KEEP
        return await self.async_next(entity_id, after, CAMERA_TIMEOUT)

    # ----- Das Rad -----

    async def _run(self, wheel: _Wheel) -> None:
        try:
            while await self._needed(wheel):
                await self._turn(wheel)
        finally:
            # Ab hier wartet nichts mehr: wer sich jetzt anmeldet, bekommt ein neues Rad
            if self.wheels.get(wheel.entity_id) is wheel:
                del self.wheels[wheel.entity_id]
            wheel.fresh.set()

    def _in_use(self, wheel: _Wheel) -> bool:
        if "view" in wheel.wants and asyncio.get_running_loop().time() > wheel.watched_until:
            self._drop(wheel, "view")
        return bool(wheel.wants)

    async def _needed(self, wheel: _Wheel) -> bool:
        if not self._in_use(wheel):
            await wheel.sleep(wheel.idle_until - asyncio.get_running_loop().time())
        return bool(wheel.wants)

    async def _turn(self, wheel: _Wheel) -> None:
        """Ein Bild, oder ein Film, bis er endet. Wirft nie: ein Fehler heisst nur, dass der nächste Versuch später kommt."""
        loop = asyncio.get_running_loop()
        begun = loop.time()
        try:
            if self._films(wheel, begun):
                await self._film(wheel)
                return
            wheel.still_next = False
            last = self.images.last(wheel.entity_id)
            data = await async_still(self.hass, self.images.fetching, wheel.entity_id, last[0] if last else None)
            wheel.slow = wheel.slow + 1 if loop.time() - begun > wheel.every else 0
            self._add(wheel, data)
            pause = wheel.every - (loop.time() - begun)
        except CameraError as err:
            pause = self._failed(wheel, err.code, begun)
        except Exception:  # noqa: BLE001 - fremde Kamera: nie das Rad anhalten
            _LOGGER.exception("PastVision: %s failed", wheel.entity_id)
            pause = self._failed(wheel, "failed", begun)
        if wheel.wants:  # hat sich inzwischen der Letzte abgemeldet, gilt nur noch seine Nachlaufzeit (`_needed`)
            await wheel.sleep(pause)

    def _films(self, wheel: _Wheel, now: float) -> bool:
        """Film oder einzelnes Bild? Der Film, wenn das Standbild ohnehin aus dem Videostrom kommt, zu langsam ist oder ausbleibt."""
        if wheel.still_next or now < wheel.no_film_until:
            return False
        return wheel.slow >= SLOW_STILLS or wheel.fails >= SLOW_STILLS or stills_from_stream(self.hass, wheel.entity_id)

    async def _film(self, wheel: _Wheel) -> None:
        every = wheel.every
        sizes: deque[int] = deque(maxlen=TUNE_MAX)
        film = async_film(self.hass, wheel.entity_id, every, wheel.quality)
        wheel.still_next = True  # bringt der Film kein Bild, kommt als Nächstes ein einzelnes an die Reihe
        async with aclosing(film):
            async for data in film:
                wheel.still_next = False
                wheel.film_fails = 0
                self._add(wheel, data)
                if wheel.every < every or (not self._in_use(wheel) and asyncio.get_running_loop().time() >= wheel.idle_until):
                    return  # jemand braucht ihn schneller, oder niemand mehr
                sizes.append(len(data))
                if self._tune(wheel, sizes):
                    return  # gleich weiter, mit anderer Kompression
                if is_off(self.hass, wheel.entity_id):
                    raise CameraError("off")

    def _budget(self, wheel: _Wheel) -> float:
        """So gross darf ein Bild im Mittel sein, damit alle Kameras ihren Takt über die ganze Zeit halten."""
        return min(CAMERA_RING_MAX / wheel.count, ring_total() / sum(w.count for w in self.wheels.values()))

    def _tune(self, wheel: _Wheel, sizes: deque[int]) -> bool:
        """
        Passen die Bilder nicht in den Speicher, komprimiert der Film sie stärker; sind sie viel kleiner als nötig (am Tag), wieder weniger. Ein Wechsel heisst
        neu verbinden und kostet einen Moment: darum nie im Alarm, und für bessere Bilder höchstens alle paar Minuten.
        """
        if len(sizes) < TUNE_MIN or wheel.urgent:
            return False
        now = asyncio.get_running_loop().time()
        share = sum(sizes) / len(sizes) / self._budget(wheel)
        best, worst = CAMERA_FILM_QUALITY
        quality = wheel.quality
        if share > 1:
            quality = min(worst, max(quality + 1, math.ceil(quality * share**0.7)))
        elif share < 0.4 and now - wheel.tuned > CAMERA_FILM_BETTER:
            quality = max(best, quality - 2)
        if quality == wheel.quality:
            return False
        wheel.quality, wheel.tuned = quality, now
        return True

    def _failed(self, wheel: _Wheel, code: str, begun: float) -> float:
        """Wie lange bis zum nächsten Versuch?"""
        wheel.ok = False
        self._forget(wheel, dt_util.utcnow())
        if code == "off":
            wheel.fails = 0
            wheel.still_next = False
            return CAMERA_OFF_RETRY
        if code == "no_film":
            wheel.no_film_until = begun + CAMERA_FILM_RETRY
            return 0
        if wheel.still_next:
            wheel.film_fails += 1
            if wheel.film_fails >= FILM_TRIES:
                wheel.film_fails = 0
                wheel.no_film_until = begun + CAMERA_FILM_RETRY
        wheel.fails += 1
        return max(wheel.every, 0.01) if wheel.urgent else min(CAMERA_RETRY_MAX, 2.0 ** min(wheel.fails, 10))

    @callback
    def _add(self, wheel: _Wheel, data: bytes) -> None:
        now = dt_util.utcnow()
        if wheel.frames and now <= wheel.frames[-1].when:
            now = wheel.frames[-1].when + timedelta(milliseconds=1)
        wheel.ok = True
        wheel.fails = 0
        wheel.frames.append(Frame(now, data))
        wheel.size += len(data)
        self._forget(wheel, now)
        self.images.note_last(wheel.entity_id, data, now)
        for listener in list(self.listeners.values()):
            try:
                listener(wheel.entity_id, now)
            except Exception:  # noqa: BLE001 - die Prüfung ist Zusatz
                _LOGGER.exception("PastVision: an image of %s could not be reported", wheel.entity_id)
        wheel.fresh.set()
        wheel.fresh = asyncio.Event()

    def _forget(self, wheel: _Wheel, now: datetime) -> None:
        """Alte Bilder wegwerfen; das neueste bleibt immer. Dazu die Grenzen: je Kamera und für alle zusammen (das grösste Rad gibt zuerst her)."""
        limit = now - timedelta(seconds=wheel.keep + wheel.every)
        while len(wheel.frames) > 1 and wheel.frames[0].when < limit:
            wheel.size -= len(wheel.frames.popleft().data)
        while len(wheel.frames) > 1 and wheel.size > CAMERA_RING_MAX:
            self._thin(wheel)
        while sum(w.size for w in self.wheels.values()) > ring_total():
            biggest = max(self.wheels.values(), key=lambda w: w.size if len(w.frames) > 1 else 0)
            if len(biggest.frames) <= 1:
                return
            self._thin(biggest)

    @staticmethod
    def _thin(wheel: _Wheel) -> None:
        """
        Ein Bild weniger: jenes, das am wenigsten fehlt, nämlich mit der kleinsten Lücke gemessen an seinem Alter. So bleibt die ganze Zeit sichtbar, die letzten
        Sekunden dicht und von früher weniger. Das erste und das neueste Bild bleiben.
        """
        frames = list(wheel.frames)
        now = frames[-1].when
        gone = 0 if len(frames) < 3 else min(
            range(1, len(frames) - 1), key=lambda i: (frames[i + 1].when - frames[i - 1].when) / max(timedelta(seconds=1), now - frames[i].when)
        )
        wheel.size -= len(frames[gone].data)
        del wheel.frames[gone]


def get_past_vision(hass: HomeAssistant, images: CameraImages) -> PastVision:
    """Die eine Instanz für alle Anlagen."""
    vision = hass.data.get(DATA_PAST_VISION)
    if vision is None or vision.images is not images:
        vision = hass.data[DATA_PAST_VISION] = PastVision(hass, images)
    return vision
