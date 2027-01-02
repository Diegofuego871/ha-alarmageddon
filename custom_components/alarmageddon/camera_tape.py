"""
Mitschnitt (2.59.0, Entscheid des Nutzers 2027-01-02: "ein vollwertiges Video", "bau das alles so in einem grossen Schritt"): der Videostrom einer Kamera,
unverändert mitgeschnitten.

Warum: Um einzelne Bilder aus einem Videostrom zu greifen, muss jedes Videobild dekodiert werden (camera_fetch.async_film). Gemessen an einer nachgebauten
2K-Kamera mit H.265 und 20 Bildern pro Sekunde: rund 20 % eines Server-Kerns je Kamera. Ein kleiner Rechner (der Nutzer: Raspberry Pi, zwei Kameras) schafft
das nicht; die Bilder kommen dann Sekunden zu spät und mit Löchern. Den Strom nur zu kopieren kostet fast nichts und verliert nichts.

So geht es:
- ffmpeg kopiert das Video der Kamera als MPEG-TS auf seine Standardausgabe (`tape_command`, ohne Ton, ohne Dekodieren).
- `Splitter` teilt den Strom in Bilder (`Unit`) und erkennt die Vollbilder. Eine Bildgruppe von Vollbild zu Vollbild (`Gop`) ist für sich abspielbar; aus
  ihnen besteht der Ring im Arbeitsspeicher (past_vision.py).
- Bilder für Kacheln, Prüfung und Meldungen: aus jedem Vollbild macht ein kurzes ffmpeg ein JPEG (`async_key_image`). Ein dauernder Dekoder gäbe ein
  Vollbild erst heraus, wenn das nächste kommt (gemessen: eine ganze Bildgruppe später).
- Ein Film ist eine MP4-Datei, zusammengesetzt ohne Dekodieren (`async_mp4`, `async_concat`): H.265 mit der Marke `hvc1`, sonst spielt Safari sie nicht.
- Kann ein Gerät das Video nicht abspielen, rechnet `async_frames` daraus Bilder im eingestellten Takt (`FilmJobs`), nur auf Anfrage: das dekodiert.
- Für das offene Live-Bild dekodiert `Viewer` denselben Mitschnitt (keine zweite Verbindung zur Kamera). Kommt der Rechner nicht nach, lässt er ganze
  Stücke bis zum nächsten Vollbild aus: das Live-Bild stockt dann, der Mitschnitt nie.

Der Teiler arbeitet nie Paket für Paket in Python (ein Strom von 4 Mbit/s hat 2700 Pakete pro Sekunde, und er läuft in der Ereignisschleife von Home
Assistant): er sucht mit Bytefolgen nur die Pakete, mit denen etwas beginnt.

Sicherheit: wie beim Film (camera_fetch.py). Die Adresse des Stroms geht nur als eigenes Argument an ffmpeg, Dateien nur mit Pfaden aus geprüften Teilen
(camera_store.py), und keine Ausgabe von ffmpeg steht im Log.
"""

from __future__ import annotations

import asyncio
from collections import deque
from collections.abc import AsyncGenerator, AsyncIterable, Callable, Iterable
from contextlib import aclosing
from dataclasses import dataclass
from datetime import datetime
import logging
from pathlib import Path
import tempfile
from typing import Any, NamedTuple

from homeassistant.core import HomeAssistant, callback

from .camera_fetch import CameraError, Shot, _Reader, _stop, ffmpeg_binary, film_timed, own_clock, select_filter, source_head, stream_of
from .camera_store import CameraImages, Clip, image_ext, record_key
from .const import (
    CAMERA_CLIP_TIMEOUT,
    CAMERA_FILM_QUALITY,
    CAMERA_FILM_STALL,
    CAMERA_FILM_START,
    CAMERA_FILM_WIDTH,
    CAMERA_IMAGE_MAX,
    CAMERA_TAPE_SEGMENT,
    CAMERA_TIMEOUT,
    DATA_CAMERA_JOBS,
)

_LOGGER = logging.getLogger(__name__)

PACKET = 188  # Bytes eines Pakets im MPEG-TS
_SYNC = b"G"
_STARTS = bytes(1 if value & 0x40 else 0 for value in range(256))  # Pakete, mit denen etwas beginnt (payload_unit_start_indicator)
_TURN = 2**33  # die Zeit im MPEG-TS sind 33 Bit zu 1/90000 Sekunde: sie läuft nach 26,5 Stunden über
TURN = _TURN / 90000
CODECS = {0x1B: "avc", 0x24: "hevc"}  # nur diese beiden spielt ein Browser aus einer MP4-Datei
# Ob ein Gerät den Film abspielt, fragt das Panel den Browser mit dieser Angabe; die genaue Stufe der Kamera steht in der Datei
MIME = {"avc": 'video/mp4; codecs="avc1.640028"', "hevc": 'video/mp4; codecs="hvc1.1.6.L120.90"'}
_READ = 256 * 1024
_UNIT_MAX = CAMERA_IMAGE_MAX  # grösser ist kein Videobild einer Kamera
_PSI_WAIT = 4000  # Pakete: so früh nennt ffmpeg, was im Strom steckt
_JOIN = 1.5  # Sekunden: so weit dürfen zwei Stücke auseinanderliegen und gelten doch als ein Film
VIEW_LAG = 1.5  # Sekunden, die der Dekoder des Live-Bilds zurückliegen darf, bevor er bis zum nächsten Vollbild aussetzt
VIEW_DROPS = 3  # so oft in VIEW_WITHIN Sekunden ausgesetzt: der Rechner kommt nicht nach
VIEW_WITHIN = 60.0


class Unit(NamedTuple):
    """Ein Bild des Videos mit allen seinen Paketen. `at`: seine Zeit im Strom in Sekunden, fortlaufend auch über den Überlauf; `key`: ein Vollbild."""

    at: float
    key: bool
    data: bytes


class Gop(NamedTuple):
    """Eine Bildgruppe, für sich abspielbar (sie beginnt mit der Beschreibung des Stroms und einem Vollbild). `when`: Aufnahme des Vollbilds."""

    when: datetime
    at: float
    seconds: float
    data: bytes


class Splitter:
    """Teilt den Strom von ffmpeg in Bilder. Wirft CameraError: `failed` bei einem kaputten Strom, `no_tape`, wenn dieses Video kein Browser abspielt."""

    def __init__(self) -> None:
        self.psi = b""  # Beschreibung des Stroms (PAT und PMT): mit ihr beginnt jedes Stück, das für sich lesbar sein soll
        self.codec: str | None = None
        self.last = 0.0  # Zeit des Bilds, das gerade läuft
        self._rest = b""
        self._pat: bytes | None = None
        self._pmt_pid: int | None = None
        self._video: int | None = None
        self._parts: list[bytes] | None = None  # das laufende Bild; None: es hat noch keines begonnen
        self._size = 0
        self._key = False
        self._raw: int | None = None
        self._turns = 0
        self._seen = 0

    def feed(self, chunk: bytes) -> list[Unit]:
        """Die Bilder, die mit diesen Bytes fertig wurden. Fertig ist ein Bild erst, wenn das nächste beginnt: seine Länge steht nicht im Strom."""
        data = self._rest + chunk if self._rest else chunk
        count = len(data) // PACKET
        end = count * PACKET
        self._rest = data[end:]
        if not count:
            return []
        if data[0:end:PACKET].count(_SYNC) != count:
            raise CameraError("failed")
        out: list[Unit] = []
        marks = data[1:end:PACKET].translate(_STARTS)
        begin = 0
        number = marks.find(1)
        while number >= 0:
            start = number * PACKET
            pid = (data[start + 1] & 0x1F) << 8 | data[start + 2]
            if pid == self._video:
                self._take(data[begin:start])
                if (unit := self.flush()) is not None:
                    out.append(unit)
                self._open(data[start:start + PACKET])
                begin = start
            elif self._video is None:
                self._describe(pid, data[start:start + PACKET])
            number = marks.find(1, number + 1)
        self._take(data[begin:end])
        self._seen += count
        if self._video is None and self._seen > _PSI_WAIT:
            raise CameraError("no_tape", "codec")
        return out

    def flush(self) -> Unit | None:
        """Das laufende Bild, so weit es da ist (am Ende einer Datei ist es ganz)."""
        if not self._parts:
            return None
        unit = Unit(self.last, self._key, b"".join(self._parts))
        self._parts, self._size = [], 0
        return unit

    def _take(self, data: bytes) -> None:
        if self._parts is None or not data:
            return
        self._size += len(data)
        if self._size > _UNIT_MAX:
            raise CameraError("failed")
        self._parts.append(data)

    def _open(self, packet: bytes) -> None:
        """Ein Bild beginnt: ist es ein Vollbild (random_access_indicator), und welche Zeit trägt es?"""
        self._parts = []
        offset, self._key = 4, False
        if packet[3] & 0x20:
            self._key = packet[4] > 0 and bool(packet[5] & 0x40)
            offset = 5 + packet[4]
        if not packet[3] & 0x10 or offset + 14 > PACKET or packet[offset:offset + 3] != b"\x00\x00\x01" or not packet[offset + 7] & 0x80:
            return  # ohne Zeit: es zählt die des letzten Bilds
        b = packet[offset + 9:offset + 14]
        raw = ((b[0] >> 1) & 7) << 30 | b[1] << 22 | (b[2] >> 1) << 15 | b[3] << 7 | b[4] >> 1
        if self._raw is not None and raw < self._raw - _TURN // 2:
            self._turns += 1
        elif self._raw is not None and raw > self._raw + _TURN // 2:
            self._turns -= 1  # ein Bild von vor dem Überlauf, das nach einem späteren kommt
        self._raw = raw
        self.last = (self._turns * _TURN + raw) / 90000

    def _describe(self, pid: int, packet: bytes) -> None:
        """Die Beschreibung des Stroms lesen: wo das Video steht und in welchem Format."""
        offset = 5 + packet[4] if packet[3] & 0x20 else 4
        if not packet[3] & 0x10 or offset >= PACKET - 1:
            return
        section = packet[offset + 1 + packet[offset]:]
        if len(section) < 12:
            return
        end = 3 + ((section[1] & 0x0F) << 8 | section[2]) - 4  # ohne die Prüfsumme
        if pid == 0 and section[0] == 0x00:
            for at in range(8, min(end, len(section) - 3), 4):
                if section[at] << 8 | section[at + 1]:  # Programm 0 ist die Netzliste
                    self._pat, self._pmt_pid = packet, (section[at + 2] & 0x1F) << 8 | section[at + 3]
                    return
        elif pid == self._pmt_pid and section[0] == 0x02:
            if end > len(section):
                raise CameraError("no_tape", "codec")  # eine Beschreibung über mehrere Pakete schreibt ffmpeg für ein einzelnes Video nie
            at = 12 + ((section[10] & 0x0F) << 8 | section[11])
            while at + 5 <= end:
                if section[at] in CODECS:
                    self.codec, self._video = CODECS[section[at]], (section[at + 1] & 0x1F) << 8 | section[at + 2]
                    self.psi = self._pat + packet
                    return
                at += 5 + ((section[at + 3] & 0x0F) << 8 | section[at + 4])
            raise CameraError("no_tape", "codec")  # etwa MJPEG: das kann keine MP4-Datei für den Browser werden


class Scan(NamedTuple):
    """Was in einem Stück des Mitschnitts steht: Format, Zeit des ersten und des letzten Bilds, Zahl der Bilder."""

    codec: str | None
    first: float
    last: float
    units: int

    @property
    def seconds(self) -> float:
        """Dauer, das letzte Bild mitgezählt."""
        return (self.last - self.first) * self.units / (self.units - 1) if self.units > 1 else 0.0


def scan(data: bytes) -> Scan | None:
    """Ein Stück untersuchen; None: kein lesbares Video."""
    splitter = Splitter()
    try:
        units = splitter.feed(data)
    except CameraError:
        return None
    if (last := splitter.flush()) is not None:
        units.append(last)
    return Scan(splitter.codec, units[0].at, units[-1].at, len(units)) if units else None


def near(at: float, ref: float) -> float:
    """Dieselbe Zeit im Strom, in dem Umlauf, der `ref` am nächsten liegt (ein zweites ffmpeg zählt den Überlauf nach 26,5 Stunden nicht mit)."""
    return at + round((ref - at) / TURN) * TURN


def runs(parts: list[tuple[float, float]]) -> list[list[int]]:
    """
    Welche Stücke gehören lückenlos zusammen? `parts`: je Stück seine Uhrzeit und seine Zeit im Strom, in Sekunden. Nach einem Abriss beginnt die Zeit im Strom
    neu: zusammen in einer Datei liefe der Film dort falsch. Zurück kommen die Nummern der Stücke je Film.
    """
    out: list[list[int]] = []
    for number, (when, at) in enumerate(parts):
        if out and abs((at - parts[number - 1][1]) - (when - parts[number - 1][0])) < _JOIN:
            out[-1].append(number)
        else:
            out.append([number])
    return out


# ----- ffmpeg -----


def tape_command(binary: str, source: str, transport: Any, *, wallclock: bool = False) -> list[str]:
    """
    Der Aufruf von ffmpeg: das erste Video des Stroms unverändert als MPEG-TS, jedes Bild sofort ausgegeben. Ohne `nobuffer`: sonst verwürfe ffmpeg, was es
    beim Untersuchen des Stroms gelesen hat, und der Mitschnitt begänne erst mit dem übernächsten Vollbild.
    """
    clock = ["-use_wallclock_as_timestamps", "1"] if wallclock else []
    return [binary, "-nostdin", "-hide_banner", "-loglevel", "quiet", *source_head(source, transport), "-analyzeduration", "1000000", "-probesize", "1000000",
            *clock, "-i", source, "-map", "0:v:0", "-an", "-sn", "-dn", "-c", "copy", "-f", "mpegts", "-flush_packets", "1", "-"]


def _picture(quality: int) -> list[str]:
    return ["-an", "-sn", "-dn", "-frames:v", "1", "-vf", f"scale=w='min({CAMERA_FILM_WIDTH},iw)':h=-2,format=yuvj420p", "-c:v", "mjpeg", "-q:v", str(quality),
            "-threads", "1", "-f", "mjpeg", "-"]


def key_command(binary: str, quality: int = CAMERA_FILM_QUALITY[0]) -> list[str]:
    """Ein Vollbild von der Standardeingabe zu einem JPEG."""
    return [binary, "-nostdin", "-hide_banner", "-loglevel", "quiet", "-f", "mpegts", "-i", "pipe:0", *_picture(quality)]


def mp4_command(binary: str, codec: str | None, target: str) -> list[str]:
    """Mitschnitt von der Standardeingabe zu einer MP4-Datei, ohne Dekodieren. `faststart`: der Film beginnt, bevor er ganz geladen ist."""
    return [binary, "-nostdin", "-hide_banner", "-loglevel", "quiet", "-y", "-f", "mpegts", "-i", "pipe:0", "-an", "-sn", "-dn", "-c", "copy", *_tag(codec),
            "-movflags", "+faststart", "-f", "mp4", target]


def concat_command(binary: str, codec: str | None, listing: str, target: str) -> list[str]:
    """Mehrere MP4-Dateien derselben Kamera zu einer, ohne Dekodieren (`listing`: die Liste der Dateien für ffmpeg)."""
    return [binary, "-nostdin", "-hide_banner", "-loglevel", "quiet", "-y", "-f", "concat", "-safe", "0", "-i", listing, "-an", "-sn", "-dn", "-c", "copy",
            *_tag(codec), "-movflags", "+faststart", "-f", "mp4", target]


def _tag(codec: str | None) -> list[str]:
    return ["-tag:v", "hvc1"] if codec == "hevc" else []


def frames_command(binary: str, source: str, every: float, quality: int = CAMERA_FILM_QUALITY[0]) -> list[str]:
    """Aus einer MP4-Datei Bilder im Takt `every`, jedes mit seiner Zeit im Film. Das dekodiert jedes Videobild: nur auf Anfrage, mit zwei Kernen."""
    return [binary, "-nostdin", "-hide_banner", "-loglevel", "quiet", "-f", "mp4", "-i", source, "-an", "-sn", "-dn", "-vf", select_filter(every),
            "-fps_mode", "passthrough", "-c:v", "mjpeg", "-q:v", str(quality), "-threads", "2", "-f", "smjpeg", "-"]


def viewer_command(binary: str, every: float, quality: int = CAMERA_FILM_QUALITY[0]) -> list[str]:
    """
    Der Mitschnitt von der Standardeingabe zu Bildern im Takt `every`, jedes mit seiner Zeit im Strom (`-copyts`: dieselbe Zeit, die der Teiler liest).
    Ohne `nobuffer`: sonst fehlte die erste Bildgruppe.
    """
    return [binary, "-nostdin", "-hide_banner", "-loglevel", "quiet", "-analyzeduration", "500000", "-probesize", "500000", "-copyts", "-f", "mpegts",
            "-i", "pipe:0", "-an", "-sn", "-dn", "-vf", select_filter(every), "-fps_mode", "passthrough", "-c:v", "mjpeg", "-q:v", str(quality),
            "-threads", "1", "-flush_packets", "1", "-f", "smjpeg", "-"]


async def async_tape(hass: HomeAssistant, entity_id: str, wallclock: bool = False) -> AsyncGenerator[bytes]:
    """Der Mitschnitt in Stücken, wie ffmpeg sie liefert, bis der Strom endet oder stockt (CameraError) oder niemand mehr liest: dann endet auch ffmpeg."""
    source, options, binary = await stream_of(hass, entity_id)
    command = tape_command(binary, source, options.get("rtsp_transport"), wallclock=own_clock(source, options, wallclock))
    try:
        process = await asyncio.create_subprocess_exec(
            *command, stdin=asyncio.subprocess.DEVNULL, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL, limit=_READ
        )
    except OSError as err:
        raise CameraError("no_film", "ffmpeg") from err  # ffmpeg fehlt
    try:
        wait = CAMERA_FILM_START
        while True:
            try:
                async with asyncio.timeout(wait):
                    chunk = await process.stdout.read(_READ)
            except TimeoutError as err:
                raise CameraError("timeout") from err
            if not chunk:
                raise CameraError("failed")
            yield chunk
            wait = CAMERA_FILM_STALL
    finally:
        await _stop(process)


async def async_key_image(binary: str, data: bytes, quality: int = CAMERA_FILM_QUALITY[0]) -> bytes:
    """Das JPEG zu einem Vollbild (`data`: Beschreibung des Stroms und das Bild). CameraError: ffmpeg fehlt, braucht zu lange oder liefert kein Bild."""
    try:
        process = await asyncio.create_subprocess_exec(
            *key_command(binary, quality), stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL
        )
    except OSError as err:
        raise CameraError("no_film") from err
    try:
        async with asyncio.timeout(CAMERA_TIMEOUT):
            out, _err = await process.communicate(data)
    except TimeoutError as err:
        raise CameraError("timeout") from err
    finally:
        await _stop(process)
    if image_ext(out) != "jpg":
        raise CameraError("failed")
    return out


async def _run(command: list[str], chunks: AsyncIterable[bytes] | None = None) -> bool:
    """Ein ffmpeg, das eine Datei schreibt, bis zu seinem Ende; `chunks`: seine Standardeingabe. False: es fehlt, scheitert oder braucht zu lange."""
    process = None
    try:
        process = await asyncio.create_subprocess_exec(
            *command, stdin=asyncio.subprocess.PIPE if chunks is not None else asyncio.subprocess.DEVNULL, stdout=asyncio.subprocess.DEVNULL,
            stderr=asyncio.subprocess.DEVNULL,
        )
        async with asyncio.timeout(CAMERA_CLIP_TIMEOUT):
            if chunks is not None:
                async for chunk in chunks:
                    process.stdin.write(chunk)
                    await process.stdin.drain()
                process.stdin.close()
            return await process.wait() == 0
    except (OSError, TimeoutError):
        return False
    finally:
        if process is not None:
            await _stop(process)


async def _each(chunks: Iterable[bytes]) -> AsyncGenerator[bytes]:
    for chunk in chunks:
        yield chunk


async def async_mp4(binary: str, codec: str | None, chunks: AsyncIterable[bytes] | Iterable[bytes], target: Path) -> bool:
    """Bildgruppen zu einer MP4-Datei. `target` entsteht nur aus geprüften Teilen (camera_store.py) oder in einem eigenen temporären Ordner."""
    return await _run(mp4_command(binary, codec, str(target)), chunks if isinstance(chunks, AsyncIterable) else _each(chunks))


def _write_list(files: list[Path]) -> str:
    """Die Liste für ffmpeg. Ein Hochkomma im Pfad der Konfiguration beendete sonst den Namen."""
    with tempfile.NamedTemporaryFile("w", prefix="alarmageddon-", suffix=".txt", delete=False, encoding="utf-8") as listing:
        listing.writelines("file '{}'\n".format(str(file).replace("'", "'\\''")) for file in files)
        return listing.name


async def async_concat(hass: HomeAssistant, binary: str, codec: str | None, files: list[Path], target: Path) -> bool:
    """Mehrere Filme derselben Kamera zu einem."""
    listing = await hass.async_add_executor_job(_write_list, files)
    try:
        return await _run(concat_command(binary, codec, listing, str(target)))
    finally:
        await hass.async_add_executor_job(lambda: Path(listing).unlink(missing_ok=True))


async def async_frames(hass: HomeAssistant, binary: str, source: Path, every: float) -> AsyncGenerator[Shot]:
    """Die Bilder eines Films im Takt `every`; `Shot.at`: Sekunden seit seinem Anfang. CameraError: ffmpeg kann es nicht oder scheitert mittendrin."""
    if not await film_timed(hass, binary):
        raise CameraError("no_film")
    try:
        process = await asyncio.create_subprocess_exec(
            *frames_command(binary, str(source), every), stdin=asyncio.subprocess.DEVNULL, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL,
            limit=CAMERA_IMAGE_MAX,
        )
    except OSError as err:
        raise CameraError("no_film") from err
    try:
        reader = _Reader(process.stdout, True)
        while True:
            try:
                async with asyncio.timeout(CAMERA_CLIP_TIMEOUT):
                    shot = await reader.shot()
            except asyncio.IncompleteReadError as err:
                # Das Format endet mit der Marke "DONE"; alles andere heisst, dass ffmpeg mittendrin aufgehört hat
                if err.partial not in (b"", b"DONE") or not reader.begun:
                    raise CameraError("failed") from err
                return  # der Film ist zu Ende
            except (TimeoutError, asyncio.LimitOverrunError) as err:
                raise CameraError("failed") from err
            if image_ext(shot.data) != "jpg":
                raise CameraError("failed")
            yield shot
    finally:
        await _stop(process)


# ----- Live-Bild aus dem Mitschnitt -----


class Viewer:
    """
    Dekodiert den Mitschnitt, solange jemand das Live-Bild ansieht: Bilder im Takt `every` an `on_shot`. Er bekommt ganze Bilder in ihrer Reihenfolge und
    beginnt immer mit einem Vollbild. Kommt er nicht nach (`VIEW_LAG`), fällt alles bis zum nächsten Vollbild weg: ein halbes Bild oder ein Bild ohne seine
    Vorgänger gäbe Klötzchen. `behind`: das passiert dauernd, der Rechner ist für ein flüssiges Live-Bild zu langsam.
    """

    def __init__(self, hass: HomeAssistant, binary: str, every: float, on_shot: Callable[[Shot], None]) -> None:
        self.hass = hass
        self.binary = binary
        self.every = every
        self.on_shot = on_shot
        self.ended = False  # ffmpeg ist weg (oder kam nie)
        self.shot_at = 0.0  # wann zuletzt ein Bild kam (Uhr der Ereignisschleife)
        self._queue: deque[Unit] = deque()
        self._more = asyncio.Event()
        self._skip = True  # bis zum nächsten Vollbild nichts annehmen
        self._drops: deque[float] = deque(maxlen=VIEW_DROPS)
        self._task: asyncio.Task | None = None

    @property
    def behind(self) -> bool:
        now = asyncio.get_running_loop().time()
        return len(self._drops) == VIEW_DROPS and now - self._drops[0] <= VIEW_WITHIN and now - self._drops[-1] <= VIEW_WITHIN / 2

    @callback
    def start(self, psi: bytes, units: Iterable[Unit] = ()) -> None:
        """Beginnen; `units`: die laufende Bildgruppe ab ihrem Vollbild, damit das erste Bild nicht bis zum nächsten wartet."""
        self._queue.append(Unit(0.0, True, psi))
        for unit in units:
            self.feed(unit)
        self._task = self.hass.async_create_background_task(self._work(), "alarmageddon camera viewer")

    @callback
    def feed(self, unit: Unit) -> None:
        if self._skip and not unit.key:
            return
        self._skip = False
        self._queue.append(unit)
        self._more.set()
        # Das vorderste Stück ist gerade unterwegs zu ffmpeg; alles dahinter hat es noch nicht gesehen
        if len(self._queue) > 2 and unit.at - self._queue[1].at > VIEW_LAG:
            while len(self._queue) > 1:
                self._queue.pop()
            self._skip = True
            self._drops.append(asyncio.get_running_loop().time())

    async def stop(self) -> None:
        if self._task is not None:
            self._task.cancel()
            await asyncio.gather(self._task, return_exceptions=True)
        self.ended = True

    async def _work(self) -> None:
        process = None
        reading = None
        try:
            if not await film_timed(self.hass, self.binary):
                return  # ohne Zeit je Bild liesse sich keines einordnen
            process = await asyncio.create_subprocess_exec(
                *viewer_command(self.binary, self.every), stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL,
                limit=CAMERA_IMAGE_MAX,
            )
            reading = self.hass.async_create_background_task(self._read(process), "alarmageddon camera viewer images")
            while not reading.done():
                if not self._queue:
                    self._more.clear()
                    waiting = asyncio.ensure_future(self._more.wait())
                    try:
                        await asyncio.wait({waiting, reading}, return_when=asyncio.FIRST_COMPLETED)
                    finally:
                        waiting.cancel()  # auch wenn der Dekoder gerade beendet wird: nichts bleibt hängen
                    continue
                process.stdin.write(self._queue[0].data)
                await process.stdin.drain()
                if self._queue:
                    self._queue.popleft()  # erst jetzt: solange es vorn steht, gilt es als unterwegs
        except (CameraError, OSError):
            pass  # ffmpeg fehlt oder ist weg: die Vollbilder kommen weiter
        finally:
            self.ended = True
            if reading is not None:
                reading.cancel()
            if process is not None:
                await _stop(process)

    async def _read(self, process: asyncio.subprocess.Process) -> None:
        reader = _Reader(process.stdout, True)
        try:
            while True:
                shot = await reader.shot()
                if image_ext(shot.data) != "jpg":
                    return
                self.shot_at = asyncio.get_running_loop().time()
                self.on_shot(shot)
        except (CameraError, asyncio.IncompleteReadError, asyncio.LimitOverrunError):
            return


# ----- Film eines Alarms fertig machen -----


async def async_finish(hass: HomeAssistant, images: CameraImages, entry_id: str, record_id: str, camera: str | None = None, *, final: bool = True) -> None:
    """
    Aus den Bildgruppen eines Alarms (`.ts`, je eine Datei) wird der Film (`.mp4`). Während der Aufnahme in Stücken von CAMERA_TAPE_SEGMENT Sekunden: so ist
    schon Sekunden nach dem Auslösen zu sehen, was davor war. Am Ende (`final`) alles, und was lückenlos zusammengehört, wird eine einzige Datei. Einer nach dem
    anderen: daneben läuft eine Alarmanlage.
    """
    key = record_key(record_id)
    if key is None:
        return
    binary = ffmpeg_binary(hass)
    async with images.finishing:
        for name in [camera.removeprefix("camera.")] if camera else list(images.clips.get(entry_id, {}).get(key, {})):
            try:
                await _finish(hass, images, binary, entry_id, key, name, final)
            except Exception:  # noqa: BLE001 - der Film ist Zusatz; die Bildgruppen bleiben liegen und kommen beim nächsten Mal an die Reihe
                _LOGGER.exception("The film of an alarm could not be completed")


async def _finish(hass: HomeAssistant, images: CameraImages, binary: str, entry_id: str, key: str, name: str, final: bool) -> None:
    folder = images.folder(entry_id, key, name)
    parts = [c for c in images.clip_list(entry_id, key, name) if c.ext == "ts" and c.data is None]
    scans: list[Scan] = []
    for part in list(parts):
        found = scan(await images.async_clip_bytes(entry_id, key, name, part) or b"")
        if found is None or found.codec is None:
            parts.remove(part)
            await images.async_swap(entry_id, key, name, [part], None, None)  # unlesbar: weg damit, sonst bliebe es für immer liegen
        else:
            scans.append(found)
    groups = runs([(part.ms / 1000, found.first) for part, found in zip(parts, scans)])
    for number, group in enumerate(groups):
        first, last = parts[group[0]], parts[group[-1]]
        if not final and number == len(groups) - 1 and last.ms - first.ms < CAMERA_TAPE_SEGMENT * 1000:
            break  # hier kommt noch mehr dazu
        codec = scans[group[0]].codec
        length = round((scans[group[-1]].first + scans[group[-1]].seconds - scans[group[0]].first) * 1000)
        target = folder / "tmp.mp4"

        async def chunks(group: list[int] = group) -> AsyncGenerator[bytes]:
            for index in group:
                if (data := await images.async_clip_bytes(entry_id, key, name, parts[index])) is not None:
                    yield data

        done = await async_mp4(binary, codec, chunks(), target) and length > 0
        await images.async_swap(entry_id, key, name, [parts[i] for i in group] if done or final else [], Clip(first.ms, "mp4", 0, None, length, codec) if done else None, target)
    if not final:
        return
    films = [c for c in images.clip_list(entry_id, key, name) if c.ext == "mp4"]
    joined: list[list[Clip]] = []
    for film in films:
        if joined and joined[-1][-1].codec == film.codec and abs(film.ms - joined[-1][-1].ms - joined[-1][-1].length) < _JOIN * 1000:
            joined[-1].append(film)
        else:
            joined.append([film])
    for group in joined:
        if len(group) > 1:
            target = folder / "tmp.mp4"
            whole = Clip(group[0].ms, "mp4", 0, None, group[-1].ms + group[-1].length - group[0].ms, group[0].codec)
            if await async_concat(hass, binary, group[0].codec, [folder / c.name for c in group], target):
                await images.async_swap(entry_id, key, name, group, whole, target)
            else:
                await images.async_swap(entry_id, key, name, [], None, target)


# ----- Bilder aus dem Film, wenn ein Gerät ihn nicht abspielt -----


@dataclass
class FilmJob:
    """Eine laufende Umwandlung: wie weit sie ist und wie sie endete."""

    total: int = 0  # Millisekunden Film
    done: int = 0
    state: str = "running"  # running, done oder failed
    task: asyncio.Task | None = None

    def public(self) -> dict[str, Any]:
        return {"state": self.state, "percent": min(100, round(100 * self.done / self.total)) if self.total else 0}


class FilmJobs:
    """Die Umwandlungen aller Anlagen, eine nach der anderen. Wer zweimal fragt, bekommt dieselbe."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self.jobs: dict[tuple[Any, ...], FilmJob] = {}
        self._one = asyncio.Lock()

    @callback
    def start(self, key: tuple[Any, ...], films: list[tuple[Path, int, int]], every: float, keep: Callable[[int, bytes], Any]) -> FilmJob:
        """`films`: Datei, Beginn und Länge in Millisekunden; `keep`: nimmt ein Bild mit seiner Zeit, False heisst aufhören (kein Platz, Film gelöscht)."""
        job = self.jobs.get(key)
        if job is None or job.state == "failed":
            job = self.jobs[key] = FilmJob(sum(length for _file, _ms, length in films))
            job.task = self.hass.async_create_background_task(self._work(job, films, every, keep), "alarmageddon camera film images")
            while len(self.jobs) > 50:
                old = next(iter(self.jobs))
                if self.jobs[old].state == "running":
                    break
                del self.jobs[old]
        return job

    @callback
    def forget(self, prefix: tuple[Any, ...]) -> None:
        """Alles zu einem Film, den es nicht mehr gibt."""
        for key in [k for k in self.jobs if k[:len(prefix)] == prefix]:
            if (task := self.jobs.pop(key).task) is not None:
                task.cancel()

    async def _work(self, job: FilmJob, films: list[tuple[Path, int, int]], every: float, keep: Callable[[int, bytes], Any]) -> None:
        binary = ffmpeg_binary(self.hass)
        before = 0
        try:
            async with self._one:
                for file, start, length in films:
                    frames = async_frames(self.hass, binary, file, every)
                    async with aclosing(frames):
                        async for shot in frames:
                            kept = keep(start + round(shot.at * 1000), shot.data)
                            if asyncio.iscoroutine(kept):
                                kept = await kept
                            if kept is False:
                                job.state = "failed"
                                return
                            job.done = before + min(length, round(shot.at * 1000))
                    before += length
            job.done, job.state = job.total, "done"
        except CameraError:
            job.state = "failed"
        except Exception:  # noqa: BLE001 - Zusatz: der Film bleibt, nur die Bilder fehlen
            _LOGGER.exception("The images of a film could not be created")
            job.state = "failed"
        finally:
            if job.state == "running":
                job.state = "failed"  # abgebrochen


def get_jobs(hass: HomeAssistant) -> FilmJobs:
    """Die eine Instanz für alle Anlagen."""
    if (jobs := hass.data.get(DATA_CAMERA_JOBS)) is None:
        jobs = hass.data[DATA_CAMERA_JOBS] = FilmJobs(hass)
    return jobs
