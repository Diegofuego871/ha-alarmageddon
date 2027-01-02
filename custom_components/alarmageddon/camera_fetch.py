"""
Bilder einer Kamera holen (2.48.0): ein einzelnes Bild über Home Assistant (`async_still`) oder ein laufender Film über ffmpeg (`async_film`).

Takt des Films (seit 2.56.0, Meldung des Nutzers 2027-01-02: "Irgendwie werden nicht sauber alle 0,5 Sekunden Bilder erfasst"). Gemessen an einer nachgebauten
Kamera, deren Bilder ihre Nummer tragen: bis 2.55.0 zählte die Zeit der Ankunft, und gewählt wurde "das erste Bild, das 95 % des Takts nach dem letzten kommt".
Eine Kamera im WLAN liefert in Schüben: von 106 Bildern kamen 80, mit Abständen von 0,33 bis 0,93 s; und eine Kamera mit 15 Bildern pro Sekunde ergab auch im
ruhigen Netz 0,533 statt 0,5 s. Darum jetzt:
- **Die Uhr der Kamera gibt den Takt an**, nicht das Netz: gewählt wird nach der Zeit im Videostrom. Ein Schub oder ein Stocken verschiebt nur die Ankunft.
- **Festes Raster statt Abstand:** je Rasterfeld von `every` Sekunden das erste Bild. Kein Fehler summiert sich, im Mittel stimmt der Takt genau.
- **Jedes Bild trägt seine Zeit im Strom** (`Shot.at`, Format smjpeg): daraus wird die Zeit der Aufnahme (camera_clock.py), nicht mehr die der Ankunft.
- Nur das Video wird angefordert (`-allowed_media_types video`): ohne Ton gibt es keine Sprünge der Zeit beim Abgleich von Bild und Ton.
Taugt die Uhr einer Kamera nichts (`wallclock`; auch bei Adressen über HTTP, deren Zeit ffmpeg nur schätzt), zählt die Ankunft bei ffmpeg, auf demselben Raster.

Warum ffmpeg: Kameras, deren Standbild aus ihrem Videostrom kommt, liefern über Home Assistant höchstens die Vollbilder des Videos (oft eines alle 1 bis 4
Sekunden), und der Strom schliesst 30 Sekunden nach dem Start, auch wenn weiter Bilder geholt werden; über go2rtc baut jedes einzelne Bild die Verbindung
neu auf (beides im Quelltext geprüft, `components/stream`, `components/go2rtc`). Eine dauernde Verbindung liefert dagegen ein Bild im gewünschten Takt.
ffmpeg gehört zu Home Assistant; fehlt es, bleibt es bei den einzelnen Bildern. Gemessen an 1080p mit 15 Bildern pro Sekunde: rund 5 Prozent eines Kerns.

Sicherheit: Die Adresse des Videostroms trägt oft ein Passwort. Sie geht nur als eigenes Argument an ffmpeg (nie über eine Shell), nur mit einem Schema aus
dem Netz (nie `file:`, `concat:` oder eine Option), und weder sie noch eine Ausgabe von ffmpeg steht je im Log.
"""

from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator
import re
from struct import unpack
from typing import Any, NamedTuple

from homeassistant.const import STATE_UNAVAILABLE
from homeassistant.core import HomeAssistant

from .const import CAMERA_FILM_QUALITY, CAMERA_FILM_STALL, CAMERA_FILM_START, CAMERA_FILM_WIDTH, CAMERA_IMAGE_MAX, CAMERA_TIMEOUT, DATA_CAMERA_FFMPEG
from .camera_store import image_ext

_SOURCE = re.compile(r"\A(rtsps?|rtmps?|https?)://\S+\Z", re.IGNORECASE)
_LENGTH = re.compile(rb"content-length:\s*([0-9]{1,9})", re.IGNORECASE)
_TRANSPORTS = ("tcp", "udp", "udp_multicast", "http")
_OWN_CLOCK = ("rtsp://", "rtsps://", "rtmp://", "rtmps://")  # nur diese Ströme tragen die Uhr der Kamera; über HTTP schätzt ffmpeg die Zeit
_SMJPEG = b"\x00\nSMJPEG"
_SMJPEG_MUXER = re.compile(rb"^\s*E\s+smjpeg\b", re.MULTILINE)
_SMJPEG_HEAD = (b"_TXT", b"_VID", b"_SND")
_TURN = 2**32  # die Zeit im Format smjpeg sind 32 Bit Millisekunden: sie läuft nach 49 Tagen über


class Shot(NamedTuple):
    """Ein Bild des Films. `at`: seine Zeit im Videostrom in Sekunden; None, wenn dieses ffmpeg sie nicht mitgeben kann (dann zählt die Ankunft)."""

    data: bytes
    at: float | None


class CameraError(Exception):
    """
    Kein Bild; `code`: off (ausgeschaltet), missing (gibt es nicht), timeout, failed oder no_film (diese Kamera hat keinen Videostrom für ffmpeg). `why`
    (2.59.0): woran es genau liegt, wo es der Nutzer wissen muss (source, ffmpeg, codec, keyframes, image); nie eine Adresse oder eine Ausgabe von ffmpeg.
    """

    def __init__(self, code: str, why: str = "") -> None:
        super().__init__(code)
        self.code = code
        self.why = why


def camera_entity(hass: HomeAssistant, entity_id: str) -> Any:
    """Die Entität der Kamera (None: es gibt sie nicht). `camera` wird erst hier geladen: ohne Kamera in Home Assistant nie."""
    if "camera" not in hass.config.components:
        return None
    from homeassistant.components.camera.const import DATA_COMPONENT  # noqa: PLC0415 - nur mit Kameras

    component = hass.data.get(DATA_COMPONENT)
    return component.get_entity(entity_id) if component is not None else None


def is_off(hass: HomeAssistant, entity_id: str) -> bool:
    """Ausgeschaltet (Privatsphäre)? Nur wenn die Entität es ausdrücklich sagt und erreichbar ist."""
    try:
        entity = camera_entity(hass, entity_id)
        return entity is not None and entity.available and entity.is_on is False
    except Exception:  # noqa: BLE001 - fremde Entität: im Zweifel nicht ausgeschaltet
        return False


def stills_from_stream(hass: HomeAssistant, entity_id: str) -> bool:
    """Kommt das Standbild dieser Kamera aus ihrem Videostrom?"""
    try:
        return bool(camera_entity(hass, entity_id).use_stream_for_stills)
    except Exception:  # noqa: BLE001 - fremde Entität (oder es gibt sie nicht)
        return False


def ready(hass: HomeAssistant, entity_id: str) -> Any:
    """Die Entität, wenn es sich lohnt zu fragen; sonst CameraError, ohne auf eine Zeitgrenze zu warten."""
    entity = camera_entity(hass, entity_id)
    state = hass.states.get(entity_id)
    if entity is None or state is None:
        raise CameraError("missing")
    if state.state == STATE_UNAVAILABLE:
        raise CameraError("failed")
    if is_off(hass, entity_id):
        raise CameraError("off")
    return entity


async def _get(hass: HomeAssistant, entity_id: str, last: bytes | None) -> bytes:
    """
    Ein Bild von Home Assistant. Kommt es aus dem Videostrom, gibt Home Assistant gleich nach dem Verbinden keines oder noch das der letzten Verbindung (es
    kann Stunden alt sein): dann so lange fragen, bis ein neues da ist.
    """
    from homeassistant.components.camera import async_get_image  # noqa: PLC0415 - nur mit Kameras

    loop = asyncio.get_running_loop()
    end = loop.time() + CAMERA_TIMEOUT
    while True:
        left = end - loop.time()
        try:
            data = (await async_get_image(hass, entity_id, max(1, round(left)))).content
        except Exception:
            if left <= 1 or not stills_from_stream(hass, entity_id):
                raise
        else:
            if data != last or left <= 1 or not stills_from_stream(hass, entity_id):
                return data
        await asyncio.sleep(0.5)


async def async_still(hass: HomeAssistant, fetching: dict[str, asyncio.Task], entity_id: str, last: bytes | None = None) -> bytes:
    """
    Ein Bild der Kamera, höchstens CAMERA_TIMEOUT Sekunden. Wartet nie auf eine Kamera, die hängt: die Aufgabe bleibt zurück (ein Abbruch kommt in Home
    Assistant nicht an), und solange sie hängt, bekommt die Kamera keine zweite Anfrage. Wer zur selben Zeit dieselbe Kamera fragt (auch eine andere
    Anlage), wartet auf dasselbe Bild.
    """
    ready(hass, entity_id)
    task = fetching.get(entity_id)
    if task is None or task.done():
        task = fetching[entity_id] = hass.async_create_background_task(_get(hass, entity_id, last), f"alarmageddon camera image {entity_id}")
        task.add_done_callback(lambda t: t.cancelled() or t.exception())  # ein aufgegebenes Bild hinterlässt keinen Eintrag im Log
    done, _pending = await asyncio.wait({task}, timeout=CAMERA_TIMEOUT + 1)
    if not done:
        raise CameraError("timeout")
    try:
        data = task.result()
    except (Exception, asyncio.CancelledError) as err:  # noqa: BLE001 - fremde Kamera: jeder Fehler (auch ihr eigener Abbruch) heisst "kein Bild"
        raise CameraError("failed") from err
    if image_ext(data) is None:
        raise CameraError("failed")
    return data


def film_command(binary: str, source: str, transport: Any, every: float, quality: int = CAMERA_FILM_QUALITY[0], *, wallclock: bool = False, timed: bool = True) -> list[str]:
    """
    Der Aufruf von ffmpeg: je Rasterfeld von `every` Sekunden das erste Bild, sofort ausgegeben (`select` statt `fps`, das immer einen Takt zurückhält),
    höchstens so breit wie CAMERA_FILM_WIDTH. Das Raster liegt auf der Zeit im Videostrom (`t`), also auf der Uhr der Kamera; mit `wallclock` auf der Zeit der
    Ankunft bei ffmpeg. Läuft `t` einmal zurück, geht es sofort weiter (sonst käme bis dahin kein Bild). `timed`: jedes Bild trägt seine Zeit (smjpeg).
    """
    clock = ["-use_wallclock_as_timestamps", "1"] if wallclock else []
    return [binary, "-nostdin", "-hide_banner", "-loglevel", "quiet", *source_head(source, transport), "-fflags", "nobuffer", "-analyzeduration", "1000000",
            "-probesize", "1000000", *clock, "-i", source, "-an", "-sn", "-dn", "-vf", select_filter(every), "-fps_mode", "passthrough", "-c:v", "mjpeg",
            "-q:v", str(quality), "-threads", "1", "-flush_packets", "1", "-f", "smjpeg" if timed else "mpjpeg", "-"]


def source_head(source: str, transport: Any) -> list[str]:
    """Die Angaben vor der Adresse: über RTSP nur das Video (ohne Ton gibt es keine Sprünge der Zeit) und der Transport, den Home Assistant für die Kamera kennt."""
    if not source.lower().startswith("rtsp"):
        return []
    return ["-rtsp_transport", transport if transport in _TRANSPORTS else "tcp", "-allowed_media_types", "video"]


def select_filter(every: float) -> str:
    """Je Rasterfeld von `every` Sekunden das erste Bild, höchstens CAMERA_FILM_WIDTH breit, als JPEG-taugliches Format."""
    cell = f"floor(t/{every:.3f})"
    return (f"select='isnan(prev_selected_t)+gt({cell},{cell.replace('(t/', '(prev_selected_t/')})+lt(t,prev_selected_t)',"
            f"scale=w='min({CAMERA_FILM_WIDTH},iw)':h=-2,format=yuvj420p")


async def _stop(process: asyncio.subprocess.Process) -> None:
    """ffmpeg beenden: niemand liest mehr, oder es hat geantwortet."""
    if process.returncode is None:
        try:
            process.kill()
        except ProcessLookupError:
            pass
    await process.wait()


async def film_timed(hass: HomeAssistant, binary: str) -> bool:
    """Kann dieses ffmpeg jedem Bild seine Zeit mitgeben (Format smjpeg)? Einmal gefragt, dann gemerkt. Fehlt ffmpeg: CameraError."""
    known: dict[str, bool] = hass.data.setdefault(DATA_CAMERA_FFMPEG, {})
    if binary not in known:
        try:
            process = await asyncio.create_subprocess_exec(
                binary, "-hide_banner", "-muxers", stdin=asyncio.subprocess.DEVNULL, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL
            )
        except OSError as err:
            raise CameraError("no_film") from err  # ffmpeg fehlt
        try:
            async with asyncio.timeout(CAMERA_TIMEOUT):
                out, _err = await process.communicate()
        except TimeoutError:
            return False  # nicht merken: beim nächsten Film noch einmal fragen
        finally:
            await _stop(process)
        known[binary] = bool(_SMJPEG_MUXER.search(out))
    return known[binary]


class _Reader:
    """Liest die Bilder aus der Ausgabe von ffmpeg: smjpeg (jedes Bild mit seiner Zeit) oder mpjpeg (ohne)."""

    def __init__(self, out: asyncio.StreamReader, timed: bool) -> None:
        self.out = out
        self.timed = timed
        self.begun = False
        self.last = 0
        self.turns = 0

    async def shot(self) -> Shot:
        if not self.timed:
            head = _LENGTH.search(await self.out.readuntil(b"\r\n\r\n"))
            size = int(head[1]) if head else 0
            if not 0 < size <= CAMERA_IMAGE_MAX:
                raise CameraError("failed")
            return Shot(await self.out.readexactly(size), None)
        if not self.begun:
            if (await self.out.readexactly(16))[:8] != _SMJPEG:
                raise CameraError("failed")
            while (tag := await self.out.readexactly(4)) != b"HEND":
                size = int.from_bytes(await self.out.readexactly(4), "big")
                if tag not in _SMJPEG_HEAD or size > 4096:
                    raise CameraError("failed")
                await self.out.readexactly(size)
            self.begun = True
        while True:
            tag, stamp, size = unpack(">4sII", await self.out.readexactly(12))
            if tag not in (b"vidD", b"sndD") or not 0 < size <= CAMERA_IMAGE_MAX:
                raise CameraError("failed")
            data = await self.out.readexactly(size)
            if tag == b"vidD":
                break
        if stamp < self.last - _TURN // 2:
            self.turns += 1
        self.last = stamp
        return Shot(data, (self.turns * _TURN + stamp) / 1000)


def ffmpeg_binary(hass: HomeAssistant) -> str:
    """Das ffmpeg von Home Assistant."""
    return getattr(hass.data.get("ffmpeg"), "binary", None) or "ffmpeg"


async def stream_of(hass: HomeAssistant, entity_id: str) -> tuple[str, dict[str, Any], str]:
    """Adresse des Videostroms, die Angaben von Home Assistant dazu und ffmpeg. CameraError: keine Kamera, keine Antwort oder kein Strom für ffmpeg (`no_film`)."""
    entity = ready(hass, entity_id)
    try:
        async with asyncio.timeout(CAMERA_TIMEOUT):
            source = await entity.stream_source()
    except Exception as err:  # noqa: BLE001 - fremde Kamera
        raise CameraError("failed") from err
    if not isinstance(source, str) or not _SOURCE.match(source):
        raise CameraError("no_film", "source")
    options = getattr(entity, "stream_options", None)
    return source, options if isinstance(options, dict) else {}, ffmpeg_binary(hass)


def own_clock(source: str, options: dict[str, Any], wallclock: bool) -> bool:
    """Zählt die Ankunft bei ffmpeg statt der Uhr der Kamera? Home Assistant kennt dieselbe Einstellung ("Zeitstempel der Wanduhr verwenden")."""
    return wallclock or bool(options.get("use_wallclock_as_timestamps")) or not source.lower().startswith(_OWN_CLOCK)


async def async_film(hass: HomeAssistant, entity_id: str, every: float, quality: int = CAMERA_FILM_QUALITY[0], wallclock: bool = False) -> AsyncGenerator[Shot]:
    """
    Die Bilder des Videostroms, eines je `every` Sekunden, bis der Strom endet oder stockt (CameraError) oder niemand mehr liest: dann endet auch ffmpeg.
    """
    source, options, binary = await stream_of(hass, entity_id)
    timed = await film_timed(hass, binary)
    command = film_command(binary, source, options.get("rtsp_transport"), every, quality, wallclock=own_clock(source, options, wallclock), timed=timed)
    try:
        process = await asyncio.create_subprocess_exec(
            *command, stdin=asyncio.subprocess.DEVNULL, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL, limit=CAMERA_IMAGE_MAX
        )
    except OSError as err:
        raise CameraError("no_film") from err  # ffmpeg fehlt
    try:
        reader = _Reader(process.stdout, timed)
        wait = CAMERA_FILM_START
        while True:
            try:
                async with asyncio.timeout(wait):
                    shot = await reader.shot()
            except TimeoutError as err:
                raise CameraError("timeout") from err
            except (asyncio.IncompleteReadError, asyncio.LimitOverrunError) as err:
                raise CameraError("failed") from err
            if image_ext(shot.data) is None:
                raise CameraError("failed")
            yield shot
            # Ein Strom über TCP holt ein kurzes Stocken von selbst auf, mit allen Bildern. Erst danach lohnt das Neuverbinden
            wait = max(CAMERA_FILM_STALL, 3 * every)
    finally:
        await _stop(process)
