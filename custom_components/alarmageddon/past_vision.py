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

Sauberer Takt (2.56.0, Meldung des Nutzers 2027-01-02: "Irgendwie werden nicht sauber alle 0,5 Sekunden Bilder erfasst"; die Messung steht in camera_fetch.py):
- Die Zeit eines Bilds ist die seiner Aufnahme (`Frame.when`), nicht mehr die seiner Ankunft: der Film gibt jedem Bild die Zeit im Videostrom mit, und die
  Uhr der Verbindung (camera_clock.py) macht daraus die Zeit der Aufnahme. Ein Bild, das älter ist als das letzte, kommt nie dahinter ins Rad.
- Eine Verbindung wird nahtlos gewechselt (`_film`): braucht der Film eine andere Kompression, einen schnelleren Takt oder die andere Uhr, verbindet sich
  zuerst die neue, und erst mit ihrem ersten Bild endet die alte. Bis 2.55.0 begann der Film neu und liess jedes Mal ein Loch von Sekunden.
- Einzelne Bilder sind auf einem festen Raster fällig (`_still`), nicht "einen Takt nach dem letzten": keine Verspätung summiert sich.
- Halten einzelne Bilder den Takt nicht sauber (`_ragged`), übernimmt der Film, auch wenn keines zweimal hintereinander zu langsam war. Bis er sein erstes
  Bild bringt, kommen weiter einzelne (`_bridge`).

Mitschnitt (2.59.0, Entscheid des Nutzers 2027-01-02, camera_tape.py): ein dritter Weg, und der erste, sobald jemand Video verlangt (`Want.video`: PastVision
und die Aufnahme eines Alarms, wenn die Einstellung "Video" an ist). Das Rad kopiert dann den Videostrom, ohne ihn zu dekodieren, und hält ihn als Ring aus
Bildgruppen (`gops`): daraus wird der Film. Bilder gibt es weiter, eines je Vollbild der Kamera (für Kacheln, Prüfung, Meldungen und als Vorschau im Film);
nur während jemand das Live-Bild ansieht, dekodiert ein zweites ffmpeg denselben Mitschnitt dichter (`Viewer`). Geht der Mitschnitt für eine Kamera nicht
(kein Videostrom, ein Format, das kein Browser abspielt, keine oder zu seltene Vollbilder), bleibt es beim bisherigen Weg.
"""

from __future__ import annotations

import asyncio
from collections import deque
from collections.abc import Callable, Hashable, Iterator
from contextlib import aclosing, contextmanager
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from itertools import pairwise
import logging
import math
import statistics
from typing import NamedTuple

from homeassistant.core import CoreState, HomeAssistant, callback
from homeassistant.util import dt as dt_util

from .camera_clock import StreamClock
from .camera_fetch import CameraError, Shot, async_film, async_still, ffmpeg_binary, is_off, ready, stills_from_stream
from .camera_store import CameraImages, ring_total
from .camera_tape import Gop, Splitter, Unit, Viewer, async_key_image, async_tape, near
from .const import (
    CAMERA_FILM_BETTER,
    CAMERA_FILM_HEALTHY,
    CAMERA_FILM_QUALITY,
    CAMERA_FILM_RETRY,
    CAMERA_LINGER,
    CAMERA_OFF_RETRY,
    CAMERA_RETRY_MAX,
    CAMERA_RING_MAX,
    CAMERA_SWAP_RETRY,
    CAMERA_TAPE_GOP,
    CAMERA_TAPE_GOP_BYTES,
    CAMERA_TAPE_KEY_EVERY,
    CAMERA_TAPE_KEY_FAILS,
    CAMERA_TAPE_KEY_HURRY,
    CAMERA_TAPE_KEY_IDLE,
    CAMERA_TAPE_RETRY,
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
STILL_FRAMES = 8  # an so vielen Abständen zeigt sich, ob einzelne Bilder den Takt sauber halten
STILL_OFF = 3  # so viele davon dürfen nicht danebenliegen
STILL_SLACK = 0.15  # Sekunden, die ein Abstand immer abweichen darf (darunter sieht es niemand)
STILL_LATE = 0.05  # Sekunden, die der mittlere Abstand immer über dem Takt liegen darf
STILL_RAGGED_FOR = 30.0  # Sekunden, die einzelne Bilder am Stück unregelmässig sein müssen, bevor der Film übernimmt (er kostet Rechenzeit)
TAPE_RATE = 20.0  # Sekunden echter Zeit, über die das Rad misst, wie viel eine Kamera sendet
TAPE_LOOK = 1.0  # Sekunden: so oft sieht der Mitschnitt nach, ob ihn noch jemand braucht (nicht bei jedem der vielen Stücke von ffmpeg)
TAPE_MIN = 2  # so viele Bildgruppen bleiben immer: wer den Film eines Alarms schreibt, holt sie erst nach dem nächsten Vollbild ab
VIEW_AGAIN = 30.0  # Sekunden, bis ein beendeter Dekoder des Live-Bilds wieder beginnt
VIEW_REST = 300.0  # ... und so lange, wenn der Rechner für ihn zu langsam ist
OLDER_MAX = timedelta(seconds=5)  # ein Bild des Films, das bis so viel älter ist als das letzte, fällt weg; mehr heisst: die Uhr des Rechners wurde zurückgestellt


class Frame(NamedTuple):
    """Ein Bild des Rads."""

    when: datetime
    data: bytes


class Want(NamedTuple):
    """
    Wer Bilder braucht: im Takt `every`, `keep` Sekunden zurück, `urgent` im Alarm (auch nach einem Fehler im Takt weiter). `video`: ein Film daraus soll ein
    echtes Video sein, dafür genügt der Mitschnitt und ein Bild je Vollbild.
    """

    every: float
    keep: float
    urgent: bool
    video: bool = False


@dataclass(eq=False)
class _Feed:
    """Eine Verbindung zum Videostrom, mit ihrer eigenen Uhr."""

    every: float
    quality: int
    wallclock: bool
    clock: StreamClock = field(default_factory=StreamClock)
    task: asyncio.Task | None = None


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
    filmed: bool = False  # der Film hat dieser Kamera schon Bilder gebracht: nach einem Abriss wieder er
    due: float | None = None  # wann das nächste einzelne Bild fällig ist (festes Raster)
    due_every: float = 0.0
    stills: deque[float] = field(default_factory=lambda: deque(maxlen=STILL_FRAMES + 1))  # Ankunft der letzten einzelnen Bilder
    ragged_since: float | None = None  # seit wann einzelne Bilder den Takt nicht sauber halten
    ragged: bool = False  # ... und zwar lange genug: der Film übernimmt
    behind: bool = False  # der Rechner kommt mit dem Film dieser Kamera nicht nach (camera_clock.StreamClock.behind)
    watched_until: float = 0.0
    idle_until: float = 0.0  # ohne Anmeldung dreht es noch bis dahin
    quality: int = CAMERA_FILM_QUALITY[0]  # Kompression des Films
    tuned: float = -math.inf  # wann sie sich zuletzt geändert hat
    # Mitschnitt (2.59.0)
    gops: deque[Gop] = field(default_factory=deque)  # abgeschlossene Bildgruppen, die älteste zuerst
    gops_size: int = 0
    parts: list[Unit] = field(default_factory=list)  # die laufende Bildgruppe ab ihrem Vollbild
    parts_size: int = 0
    opened: datetime | None = None  # Aufnahme dieses Vollbilds
    psi: bytes = b""  # Beschreibung des Stroms der laufenden Verbindung
    codec: str | None = None
    taping: bool = False  # der Mitschnitt liefert
    tape_fails: int = 0
    tape_off: float = 0.0  # so lange blieb er zuletzt ausgesetzt
    no_tape_until: float = 0.0
    key_fails: int = 0  # Vollbilder hintereinander, aus denen kein JPEG wurde
    asked: float = -math.inf  # wann zuletzt jemand auf ein Bild gewartet hat (Prüfung, Testbild, Kachel)
    tape_why: str = ""  # warum der Mitschnitt für diese Kamera nicht läuft (leer: er läuft, oder es ist noch offen)
    rate: float = 0.0  # Bytes je Sekunde Video, gemessen nach der Uhr (TAPE_RATE); 0: noch nicht gemessen
    closed: asyncio.Event = field(default_factory=asyncio.Event)  # eine Bildgruppe ist fertig (danach gilt ein neues Ereignis)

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

    @property
    def video(self) -> bool:
        return any(w.video for w in self.wants.values())

    @property
    def memory(self) -> int:
        """Was dieses Rad im Arbeitsspeicher hält: Bilder und Mitschnitt."""
        return self.size + self.gops_size + self.parts_size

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
        self.wallclock: set[str] = set()  # Kameras, deren eigene Uhr nichts taugt: bei ihnen zählt die Ankunft bei ffmpeg
        self.solo: dict[str, float] = {}  # Kameras, die keine zweite Verbindung annahmen, und bis wann das gilt

    # ----- Anmelden -----

    @callback
    def want(self, key: Hashable, entity_id: str, every: float, keep: float = 0.0, urgent: bool = False, video: bool = False) -> None:
        wheel = self.wheels.get(entity_id)
        if wheel is None:
            wheel = self.wheels[entity_id] = _Wheel(entity_id)
        want = Want(every, keep, urgent, video)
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
    def wanted(self, entity_id: str, every: float, keep: float = 0.0, video: bool = False) -> Iterator[None]:
        """Für die Dauer einer Aufgabe im Alarm anmelden."""
        key = object()
        self.want(key, entity_id, every, keep, True, video)
        try:
            yield
        finally:
            self.release(key, entity_id)

    # ----- Bilder nehmen -----

    def turning(self, entity_id: str) -> bool:
        """Liefert das Rad dieser Kamera gerade Bilder?"""
        wheel = self.wheels.get(entity_id)
        return wheel is not None and wheel.ok and bool(wheel.wants)

    def behind(self, entity_id: str) -> bool:
        """Kommt der Rechner mit dem Videostrom dieser Kamera nicht nach? Dann sind die Bilder Sekunden alt und haben Lücken; das Panel sagt es."""
        wheel = self.wheels.get(entity_id)
        return wheel is not None and wheel.ok and wheel.behind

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
        """
        Der echte Takt: so viele Sekunden lagen zuletzt zwischen zwei Bildern. Er kann schlechter sein als eingestellt, wenn die Kamera nicht mehr liefert.
        Mit dem Mitschnitt sagt er nichts: der Film ist ein Video, die Bilder sind nur seine Vollbilder.
        """
        if self.taping(entity_id):
            return None
        frames = list(self.wheels[entity_id].frames)[-GAP_FRAMES - 1:] if entity_id in self.wheels else []
        return statistics.median((b.when - a.when).total_seconds() for a, b in zip(frames, frames[1:])) if len(frames) > 3 else None

    # ----- Mitschnitt nehmen -----

    def taping(self, entity_id: str) -> bool:
        """Schneidet das Rad dieser Kamera gerade ihr Video mit?"""
        wheel = self.wheels.get(entity_id)
        return wheel is not None and wheel.taping and bool(wheel.wants)

    def video_off(self, entity_id: str) -> str:
        """
        Warum das Video dieser Kamera nicht mitgeschnitten wird, obwohl jemand es verlangt: source (kein Videostrom), ffmpeg (fehlt), codec (weder H.264 noch
        H.265), keyframes (keine oder zu seltene Vollbilder), image (aus Vollbildern wird kein Bild), timeout oder failed (die Verbindung). Leer: es läuft.
        Das Panel sagt es; ohne das fiele die Kamera still auf einzelne Bilder zurück, und niemand wüsste, warum der Film kein Video ist.
        """
        wheel = self.wheels.get(entity_id)
        return wheel.tape_why if wheel is not None and wheel.video and not wheel.taping else ""

    def video_rate(self) -> float:
        """Bytes je Sekunde Video, im Mittel über die Kameras, die gerade mitschneiden (0: keine)."""
        rates = [w.rate for w in self.wheels.values() if w.taping and w.rate > 0]
        return sum(rates) / len(rates) if rates else 0.0

    def tape(self, entity_id: str, after: datetime, *, with_open: bool = False, reaching: bool = False) -> list[Gop]:
        """
        Die Bildgruppen, die nach diesem Zeitpunkt begannen, die älteste zuerst. `reaching`: auch jene, die davor begann und in ihn hineinreicht (ein Film
        beginnt immer mit einem Vollbild, also etwas früher). `with_open`: auch die laufende, so weit sie da ist.
        """
        wheel = self.wheels.get(entity_id)
        if wheel is None:
            return []
        out = [g for g in wheel.gops if (g.when + timedelta(seconds=g.seconds) if reaching else g.when) > after]
        if with_open and (running := self._open_gop(wheel)) is not None and (reaching or running.when > after):
            out.append(running)
        return out

    def tape_kept(self, entity_id: str, now: datetime) -> list[Gop]:
        """Der Mitschnitt der Zeit, die PastVision bereithält, bis jetzt."""
        wheel = self.wheels.get(entity_id)
        return self.tape(entity_id, now - timedelta(seconds=wheel.keep), with_open=True, reaching=True) if wheel is not None and wheel.keep else []

    @staticmethod
    def _open_gop(wheel: _Wheel) -> Gop | None:
        """Die laufende Bildgruppe als Stück für sich: sie beginnt mit einem Vollbild, also spielt sie auch unfertig."""
        if not wheel.parts or wheel.opened is None:
            return None
        first, last = wheel.parts[0], wheel.parts[-1]
        return Gop(wheel.opened, first.at, max(0.0, last.at - first.at), wheel.psi + b"".join(unit.data for unit in wheel.parts))

    async def async_next(self, entity_id: str, after: datetime, seconds: float) -> Frame | None:
        """Das neueste Bild nach diesem Zeitpunkt; gibt es noch keines, darauf warten (höchstens `seconds`)."""
        end = asyncio.get_running_loop().time() + seconds
        while (wheel := self.wheels.get(entity_id)) is not None:
            if wheel.frames and wheel.frames[-1].when > after:
                return wheel.frames[-1]
            wheel.asked = asyncio.get_running_loop().time()  # der Mitschnitt macht jetzt aus jedem Vollbild ein Bild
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
        """Ein Bild, oder ein Mitschnitt oder Film, bis er endet. Wirft nie: ein Fehler heisst nur, dass der nächste Versuch später kommt."""
        loop = asyncio.get_running_loop()
        begun = loop.time()
        try:
            if self._tapes(wheel, begun) and await self._tape(wheel, begun):
                await asyncio.sleep(0)  # nie ohne Atempause gleich wieder: auch alles andere in Home Assistant kommt an die Reihe
                return
            wheel.taping = False  # ab hier der bisherige Weg: niemand verlangt Video, oder der Mitschnitt geht für diese Kamera nicht
            if self._films(wheel, begun):
                await self._film(wheel)
                return
            wheel.still_next = False
            pause = await self._still(wheel, begun)
        except CameraError as err:
            pause = self._failed(wheel, err.code, begun)
        except Exception:  # noqa: BLE001 - fremde Kamera: nie das Rad anhalten
            _LOGGER.exception("PastVision: %s failed", wheel.entity_id)
            pause = self._failed(wheel, "failed", begun)
        if wheel.wants:  # hat sich inzwischen der Letzte abgemeldet, gilt nur noch seine Nachlaufzeit (`_needed`)
            await wheel.sleep(pause)

    async def _still(self, wheel: _Wheel, begun: float) -> float:
        """
        Ein einzelnes Bild; zurück kommt die Pause bis zum nächsten. Fällig ist es auf einem festen Raster, nicht "einen Takt nach diesem": so summiert sich
        keine Verspätung. Bis zu einem halben Takt zu spät holt das Rad auf, sonst lässt es Rasterfelder aus.
        """
        loop = asyncio.get_running_loop()
        every = wheel.every
        if wheel.due is None or wheel.due_every != every or abs(begun - wheel.due) > every:
            wheel.due, wheel.due_every = begun, every  # neues Raster: am Anfang, nach einer Pause, nach einem Film oder mit einem anderen Takt
            wheel.stills.clear()
        last = self.images.last(wheel.entity_id)
        data = await async_still(self.hass, self.images.fetching, wheel.entity_id, last[0] if last else None)
        now = loop.time()
        wheel.slow = wheel.slow + 1 if now - begun > every else 0
        wheel.behind = False
        self._add(wheel, data)
        if wheel.every != every or wheel.due is None:
            # Während das Bild unterwegs war, kam jemand mit einem anderen Takt dazu (das Live-Bild, ein Alarm, eine zweite Anlage): ab jetzt gilt der neue.
            # Sein Anmelden hat das Rad nicht geweckt, weil es nicht schlief; ohne diesen Blick schliefe es jetzt die Pause des alten Takts aus (2.56.0).
            # Ebenso, wenn der Film inzwischen sein erstes Bild brachte und das Raster verworfen hat: nach jedem Warten gilt nur, was danach gelesen wird
            every = wheel.every
            wheel.due, wheel.due_every = now, every
            wheel.stills.clear()
        wheel.stills.append(now)
        # Nur am Stück und nie während des Starts von Home Assistant (`is_running` gilt schon im Start): dort ruckelt alles kurz, und der Film bliebe
        # danach für jede Kamera
        if not (self.hass.state is CoreState.running and self._ragged(wheel.stills, every)):
            wheel.ragged_since = None
        elif wheel.ragged_since is None:
            wheel.ragged_since = now
        wheel.ragged = wheel.ragged_since is not None and now - wheel.ragged_since >= STILL_RAGGED_FOR
        wheel.due += every
        while wheel.due < now - every / 2:
            wheel.due += every
        return wheel.due - now

    @staticmethod
    def _ragged(stills: deque[float], every: float) -> bool:
        """
        Halten einzelne Bilder den Takt nicht sauber? Dann ist der mittlere Abstand zu lang, oder mehrere Abstände liegen deutlich daneben (eine Kamera, die
        ihr Standbild einmal in 0,1 und einmal in 0,5 Sekunden liefert). Nur eine dauernde Verbindung gibt dann gleichmässige Bilder.
        """
        if len(stills) <= STILL_FRAMES:
            return False
        gaps = [b - a for a, b in pairwise(stills)]
        return (statistics.median(gaps) - every > max(0.15 * every, STILL_LATE)
                or sum(abs(gap - every) > max(0.25 * every, STILL_SLACK) for gap in gaps) >= STILL_OFF)

    def _tapes(self, wheel: _Wheel, now: float) -> bool:
        """Der Mitschnitt? Sobald jemand Video verlangt und er für diese Kamera nicht gerade ausgesetzt ist."""
        return wheel.video and now >= wheel.no_tape_until

    async def _tape(self, wheel: _Wheel, begun: float) -> bool:
        """
        Der Mitschnitt, bis er abreisst (CameraError) oder niemand ihn mehr braucht. Jede Bildgruppe kommt in den Ring, aus jedem Vollbild wird ein Bild.
        False: für diese Kamera geht er nicht oder gerade nicht; dann ist gleich der bisherige Weg an der Reihe.
        """
        loop = asyncio.get_running_loop()
        if is_off(self.hass, wheel.entity_id):
            raise CameraError("off")  # ausgeschaltet (Privatsphäre): gar nicht erst verbinden
        binary = ffmpeg_binary(self.hass)
        splitter, clock = Splitter(), StreamClock()
        wallclock = wheel.entity_id in self.wallclock
        wheel.still_next = False
        viewer: Viewer | None = None
        decoding: asyncio.Task | None = None
        bridge = None
        if wheel.ok and not wheel.taping and not stills_from_stream(self.hass, wheel.entity_id):
            bridge = self.hass.async_create_background_task(self._bridge(wheel), f"alarmageddon PastVision bridge {wheel.entity_id}")
        first: float | None = None
        delivered = False
        # Was die Kamera sendet, misst sich an der echten Zeit, nie an der Zeit im Strom: eine nach einem Abriss angefangene Bildgruppe dauert dort wenige
        # Hundertstelsekunden, und ihr Vollbild ergab 25 MB je Sekunde (2.59.0, Meldung des Nutzers 2027-01-02: "Rund 21 GB Video je Kamera und Alarm")
        metered: float | None = None
        received = 0
        decoded = looked = -math.inf
        view_after = 0.0

        def shot(image: Shot) -> None:
            # Ein Bild des Dekoders für das Live-Bild: seine Zeit im Strom ist die des Mitschnitts, die Uhr dieser Verbindung macht daraus die Aufnahme
            if clock.base is not None and image.at is not None:
                taken = clock.base + near(image.at, splitter.last)
                self._add(wheel, image.data, dt_util.utcnow() - timedelta(seconds=max(0.0, loop.time() - taken)))

        try:
            source = async_tape(self.hass, wheel.entity_id, wallclock)
            async with aclosing(source):
                async for chunk in source:
                    arrived = loop.time()
                    if metered is None:
                        metered = arrived
                    received += len(chunk)
                    if arrived - metered >= TAPE_RATE:
                        measured = received / (arrived - metered)
                        wheel.rate = 0.7 * wheel.rate + 0.3 * measured if wheel.rate else measured
                        metered, received = arrived, 0
                    for unit in splitter.feed(chunk):
                        first = arrived if first is None else first
                        taken = clock.taken(unit.at, arrived)
                        if unit.key:
                            self._close(wheel, unit.at)
                            wheel.psi, wheel.codec = splitter.psi, splitter.codec
                            wheel.opened = dt_util.utcnow() - timedelta(seconds=max(0.0, loop.time() - taken))
                            wheel.parts, wheel.parts_size = [unit], len(unit.data)
                            wheel.taping, wheel.tape_fails, wheel.tape_off, delivered = True, 0, 0.0, True
                            wheel.tape_why = ""
                            wheel.due = None
                            if bridge is not None:
                                bridge.cancel()
                            # Ein Bild aus dem Vollbild; nicht, solange das letzte noch entsteht, und nicht, wenn der Dekoder des Live-Bilds ohnehin liefert.
                            # Solange nur PastVision bereitsteht, selten: niemand sieht die Bilder, und jedes kostet Rechenzeit
                            viewing = viewer is not None and arrived - viewer.shot_at < 3 * CAMERA_VIEW_EVERY
                            eager = wheel.urgent or "view" in wheel.wants or arrived - wheel.asked < CAMERA_TAPE_KEY_HURRY
                            if (decoding is None or decoding.done()) and arrived - decoded >= (CAMERA_TAPE_KEY_EVERY if eager else CAMERA_TAPE_KEY_IDLE) and not viewing:
                                decoded = arrived
                                decoding = self.hass.async_create_background_task(
                                    self._key_image(wheel, binary, splitter.psi + unit.data, wheel.opened), f"alarmageddon PastVision image {wheel.entity_id}"
                                )
                            self._forget(wheel, dt_util.utcnow())
                        elif wheel.parts:
                            wheel.parts.append(unit)
                            wheel.parts_size += len(unit.data)
                            if unit.at - wheel.parts[0].at > CAMERA_TAPE_GOP or wheel.parts_size > CAMERA_TAPE_GOP_BYTES:
                                raise CameraError("no_tape", "keyframes")  # Vollbilder zu selten: Kacheln, Prüfung und Meldung bekämen kaum ein Bild
                        elif arrived - first > CAMERA_TAPE_GOP:
                            raise CameraError("no_tape", "keyframes")  # diese Kamera schickt gar keine Vollbilder
                        if viewer is not None:
                            viewer.feed(unit)
                    if arrived - looked < TAPE_LOOK:
                        continue
                    looked = arrived
                    if wheel.key_fails >= CAMERA_TAPE_KEY_FAILS:
                        raise CameraError("no_tape", "image")
                    if (not self._in_use(wheel) and arrived >= wheel.idle_until) or not wheel.video:
                        return True  # niemand braucht ihn mehr, oder nur noch Bilder: dafür ist der bisherige Weg da
                    if is_off(self.hass, wheel.entity_id):
                        raise CameraError("off")
                    if clock.bad and not wallclock:
                        self.wallclock.add(wheel.entity_id)
                        return True  # die Uhr der Kamera taugt nichts: gleich neu, mit der Zeit der Ankunft
                    # Das Live-Bild: nur solange jemand zusieht. Kommt der Rechner damit nicht nach, bleibt es eine Weile bei den Vollbildern
                    watching = "view" in wheel.wants
                    if viewer is not None and (not watching or viewer.ended or viewer.behind):
                        view_after = arrived + (VIEW_REST if viewer.behind else VIEW_AGAIN)
                        wheel.behind = viewer.behind
                        await viewer.stop()
                        viewer = None
                    elif viewer is None and watching and wheel.parts and arrived >= view_after:
                        wheel.behind = False
                        viewer = Viewer(self.hass, binary, CAMERA_VIEW_EVERY, shot)
                        viewer.start(wheel.psi, wheel.parts)
                    elif not watching:
                        wheel.behind = False
            raise CameraError("failed")
        except CameraError as err:
            if err.code in ("no_film", "no_tape"):
                wheel.taping, wheel.tape_fails = False, 0
                wheel.no_tape_until = begun + CAMERA_TAPE_RETRY
                self._untaped(wheel, err.why or err.code)
                return False
            if err.code != "off" and not delivered:
                wheel.tape_fails += 1
                if wheel.tape_fails >= FILM_TRIES:
                    # Mehrmals ohne ein einziges Vollbild: der bisherige Weg übernimmt, und der Mitschnitt kommt immer seltener wieder an die Reihe
                    wheel.taping, wheel.tape_fails = False, 0
                    wheel.tape_off = min(CAMERA_TAPE_RETRY, max(CAMERA_FILM_RETRY, 2 * wheel.tape_off))
                    wheel.no_tape_until = begun + wheel.tape_off
                    self._untaped(wheel, "timeout" if err.code == "timeout" else "failed")
                    return False
            raise
        finally:
            self._close(wheel, None)  # was von der laufenden Bildgruppe da ist, spielt für sich
            ended = [task for task in (bridge, decoding) if task is not None]
            for task in ended:
                task.cancel()
            if viewer is not None:
                await viewer.stop()
            await asyncio.gather(*ended, return_exceptions=True)

    @staticmethod
    def _untaped(wheel: _Wheel, why: str) -> None:
        """
        Der Mitschnitt geht für diese Kamera nicht: den Grund merken und einmal ins Log schreiben (nur die Kamera und ein festes Wort, nie die Adresse
        des Stroms oder eine Ausgabe von ffmpeg). Kein Videostrom ist der Normalfall vieler Kameras und keine Warnung wert.
        """
        if wheel.tape_why != why and why != "source":
            _LOGGER.warning("The video of %s cannot be recorded (%s); single images are taken instead", wheel.entity_id, why)
        wheel.tape_why = why

    async def _key_image(self, wheel: _Wheel, binary: str, data: bytes, when: datetime) -> None:
        """Aus einem Vollbild des Mitschnitts wird ein Bild des Rads, mit der Zeit seiner Aufnahme."""
        try:
            image = await async_key_image(binary, data)
        except CameraError:
            wheel.key_fails += 1
            return
        except Exception:  # noqa: BLE001 - fremdes Video: nie das Rad anhalten
            _LOGGER.exception("PastVision: an image of %s could not be made", wheel.entity_id)
            wheel.key_fails += 1
            return
        wheel.key_fails = 0
        self._add(wheel, image, when)

    @callback
    def _close(self, wheel: _Wheel, until: float | None) -> None:
        """Die laufende Bildgruppe ist fertig (`until`: die Zeit im Strom, mit der die nächste beginnt) und kommt in den Ring."""
        if (gop := self._open_gop(wheel)) is None:
            return
        seconds = until - gop.at if until is not None else gop.seconds
        if not 0 < seconds <= 2 * CAMERA_TAPE_GOP:
            seconds = gop.seconds  # die Zeit im Strom ist gesprungen
        wheel.gops.append(gop._replace(seconds=seconds))
        wheel.gops_size += len(gop.data)
        wheel.parts, wheel.parts_size = [], 0
        wheel.closed.set()
        wheel.closed = asyncio.Event()

    def _films(self, wheel: _Wheel, now: float) -> bool:
        """Film oder einzelnes Bild? Der Film, wenn das Standbild ohnehin aus dem Videostrom kommt, zu langsam oder unregelmässig ist oder ausbleibt."""
        if wheel.still_next or now < wheel.no_film_until:
            return False
        return wheel.filmed or wheel.ragged or wheel.slow >= SLOW_STILLS or wheel.fails >= SLOW_STILLS or stills_from_stream(self.hass, wheel.entity_id)

    async def _film(self, wheel: _Wheel) -> None:
        """
        Der Film, bis er abreisst (CameraError) oder niemand ihn mehr braucht. Jede Verbindung (`_Feed`) liest in einer eigenen Aufgabe und legt ihre Bilder
        in denselben Eingang. Braucht der Film andere Angaben (`_outdated`), verbindet sich eine zweite, und erst mit ihrem ersten Bild endet die erste: so
        entsteht kein Loch. Nimmt die Kamera keine zweite Verbindung an, bleibt die erste, und der Film beginnt neu wie bis 2.55.0.
        """
        loop = asyncio.get_running_loop()
        inbox: asyncio.Queue[tuple[_Feed, Shot | CameraError, float]] = asyncio.Queue()
        live: _Feed | None = self._connect(wheel, inbox)
        spare: _Feed | None = None
        ended: list[asyncio.Task] = []
        sizes: deque[int] = deque(maxlen=TUNE_MAX)
        # Kamen bisher einzelne Bilder, kommen sie weiter, bis der Film steht (nicht, wenn auch sie aus dem Videostrom kämen)
        bridge = None
        if wheel.ok and not stills_from_stream(self.hass, wheel.entity_id):
            bridge = self.hass.async_create_background_task(self._bridge(wheel), f"alarmageddon PastVision bridge {wheel.entity_id}")
        wheel.still_next = True  # bringt der Film kein Bild, kommt als Nächstes ein einzelnes an die Reihe
        wheel.ragged, wheel.ragged_since = False, None
        try:
            while True:
                feed, shot, arrived = await inbox.get()
                if isinstance(shot, CameraError):
                    if feed is spare:
                        spare = None
                        self.solo[wheel.entity_id] = loop.time() + CAMERA_SWAP_RETRY
                        if live is None:
                            raise shot
                    elif feed is live:
                        if spare is None:
                            raise shot
                        live = None  # die neue Verbindung steht schon fast: auf sie warten
                    continue
                if feed is spare:
                    if live is not None:
                        live.task.cancel()
                        ended.append(live.task)
                    live, spare = spare, None
                    sizes.clear()
                elif feed is not live:
                    continue  # ein Nachzügler der beendeten Verbindung
                if bridge is not None:
                    bridge.cancel()
                    ended.append(bridge)
                    bridge = None
                wheel.still_next = False
                wheel.film_fails = 0
                wheel.filmed = True
                wheel.due = None
                self._take(wheel, feed, shot, arrived)
                if not self._in_use(wheel) and loop.time() >= wheel.idle_until:
                    return  # niemand braucht ihn mehr
                if is_off(self.hass, wheel.entity_id):
                    raise CameraError("off")
                if self._tapes(wheel, loop.time()):
                    return  # jemand verlangt jetzt Video (oder der Mitschnitt ist wieder an der Reihe)
                sizes.append(len(shot.data))
                if spare is None and self._outdated(wheel, feed, sizes):
                    if self.solo.get(wheel.entity_id, 0.0) > loop.time():
                        return  # diese Kamera nimmt nur eine Verbindung an: gleich weiter, mit den neuen Angaben
                    spare = self._connect(wheel, inbox)
        finally:
            ended += [x.task for x in (live, spare) if x is not None] + ([bridge] if bridge is not None else [])
            for task in ended:
                task.cancel()
            await asyncio.gather(*ended, return_exceptions=True)

    def _connect(self, wheel: _Wheel, inbox: asyncio.Queue) -> _Feed:
        feed = _Feed(wheel.every, wheel.quality, wheel.entity_id in self.wallclock)
        feed.task = self.hass.async_create_background_task(self._pump(wheel.entity_id, feed, inbox), f"alarmageddon PastVision film {wheel.entity_id}")
        return feed

    async def _pump(self, entity_id: str, feed: _Feed, inbox: asyncio.Queue) -> None:
        """Liest eine Verbindung, bis sie endet; ihr Ende steht als CameraError im Eingang. Wird sie abgebrochen, endet ffmpeg (camera_fetch.async_film)."""
        loop = asyncio.get_running_loop()
        error = CameraError("failed")
        try:
            film = async_film(self.hass, entity_id, feed.every, feed.quality, feed.wallclock)
            async with aclosing(film):
                async for shot in film:
                    inbox.put_nowait((feed, shot, loop.time()))
        except CameraError as err:
            error = err
        except Exception:  # noqa: BLE001 - fremde Kamera: für das Rad ist es ein abgerissener Film
            _LOGGER.exception("PastVision: the film of %s failed", entity_id)
        inbox.put_nowait((feed, error, loop.time()))

    async def _bridge(self, wheel: _Wheel) -> None:
        """Einzelne Bilder im Takt, bis der Film sein erstes bringt (dann bricht er diese Aufgabe ab). Liefert die Kamera keines, endet sie still."""
        loop = asyncio.get_running_loop()
        try:
            while True:
                await asyncio.sleep(max(0.0, (wheel.due or 0.0) - loop.time()))  # das nächste ist auf dem Raster fällig, nicht sofort
                await self._still(wheel, loop.time())
        except CameraError:
            return
        except Exception:  # noqa: BLE001 - fremde Kamera
            _LOGGER.exception("PastVision: %s failed", wheel.entity_id)

    def _take(self, wheel: _Wheel, feed: _Feed, shot: Shot, arrived: float) -> None:
        """Ein Bild des Films ins Rad, mit der Zeit seiner Aufnahme: aus der Zeit im Strom und der Uhr der Verbindung; ohne sie zählt die Ankunft."""
        taken = arrived if shot.at is None else feed.clock.taken(shot.at, arrived)
        wheel.behind = feed.clock.behind
        self._add(wheel, shot.data, dt_util.utcnow() - timedelta(seconds=max(0.0, asyncio.get_running_loop().time() - taken)))

    def _outdated(self, wheel: _Wheel, feed: _Feed, sizes: deque[int]) -> bool:
        """Braucht der Film eine neue Verbindung? Ein schnellerer Takt (langsamer nie), eine andere Kompression, oder die Uhr der Kamera taugt nichts."""
        if feed.clock.bad and not feed.wallclock:
            self.wallclock.add(wheel.entity_id)
        self._tune(wheel, sizes)
        return wheel.every < feed.every or wheel.quality != feed.quality or (wheel.entity_id in self.wallclock) != feed.wallclock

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
            wheel.filmed = False
            wheel.no_film_until = begun + CAMERA_FILM_RETRY
            return 0
        if wheel.still_next:
            wheel.film_fails += 1
            if wheel.film_fails >= FILM_TRIES:
                wheel.film_fails = 0
                wheel.filmed = False
                wheel.no_film_until = begun + CAMERA_FILM_RETRY
        wheel.fails += 1
        if (wheel.filmed or wheel.taping) and not wheel.still_next and asyncio.get_running_loop().time() - begun >= CAMERA_FILM_HEALTHY:
            return 0  # ein Film oder Mitschnitt, der lange lief und abriss: sofort neu verbinden, jede Sekunde ohne Bild zählt
        return max(wheel.every, 0.01) if wheel.urgent else min(CAMERA_RETRY_MAX, 2.0 ** min(wheel.fails, 10))

    @callback
    def _add(self, wheel: _Wheel, data: bytes, taken: datetime | None = None) -> None:
        """Ein Bild ins Rad. `taken`: wann es aufgenommen wurde (Film); ohne Angabe jetzt (ein einzelnes Bild). Die Zeit im Rad läuft nie zurück."""
        now = dt_util.utcnow()
        wheel.ok = True
        wheel.fails = 0
        if taken is not None and taken < now:
            now = taken
        if wheel.frames and now <= (last := wheel.frames[-1].when):
            if taken is not None and last - now < OLDER_MAX:
                return  # älter als das letzte Bild (am Übergang zweier Verbindungen oder nach einzelnen Bildern): nie dahinter einreihen
            now = last + timedelta(milliseconds=1)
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
        # Mitschnitt: was vor der Zeit von PastVision endete, fällt weg. Wird der Speicher knapp, fällt hier die Zeit weg, nie ein Stück aus der Mitte
        limit = now - timedelta(seconds=wheel.keep + CAMERA_TAPE_GOP)
        while len(wheel.gops) > TAPE_MIN and wheel.gops[0].when + timedelta(seconds=wheel.gops[0].seconds) < limit:
            wheel.gops_size -= len(wheel.gops.popleft().data)
        while len(wheel.gops) > TAPE_MIN and wheel.gops_size > CAMERA_RING_MAX:
            wheel.gops_size -= len(wheel.gops.popleft().data)
        while sum(w.memory for w in self.wheels.values()) > ring_total():
            taped = max(self.wheels.values(), key=lambda w: w.gops_size if len(w.gops) > TAPE_MIN else 0)
            if len(taped.gops) > TAPE_MIN:
                taped.gops_size -= len(taped.gops.popleft().data)
                continue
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
