"""
Bilder einer Kamera holen (2.48.0): ein einzelnes Bild über Home Assistant (`async_still`) oder ein laufender Film über ffmpeg (`async_film`).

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
from typing import Any

from homeassistant.const import STATE_UNAVAILABLE
from homeassistant.core import HomeAssistant

from .const import CAMERA_FILM_QUALITY, CAMERA_FILM_START, CAMERA_FILM_WIDTH, CAMERA_IMAGE_MAX, CAMERA_TIMEOUT
from .camera_store import image_ext

_SOURCE = re.compile(r"\A(rtsps?|rtmps?|https?)://\S+\Z", re.IGNORECASE)
_LENGTH = re.compile(rb"content-length:\s*([0-9]{1,9})", re.IGNORECASE)
_TRANSPORTS = ("tcp", "udp", "udp_multicast", "http")


class CameraError(Exception):
    """Kein Bild; `code`: off (ausgeschaltet), missing (gibt es nicht), timeout, failed oder no_film (diese Kamera hat keinen Videostrom für ffmpeg)."""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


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


def film_command(binary: str, source: str, transport: Any, every: float, quality: int = CAMERA_FILM_QUALITY[0]) -> list[str]:
    """
    Der Aufruf von ffmpeg: ein Bild je `every` Sekunden, sofort ausgegeben (`select` statt `fps`, das immer einen Takt zurückhält), höchstens so breit wie
    CAMERA_FILM_WIDTH. Gezählt wird die Zeit der Ankunft: manche Kamera schickt unbrauchbare Zeitstempel.
    """
    rtsp = ["-rtsp_transport", transport if transport in _TRANSPORTS else "tcp"] if source.lower().startswith("rtsp") else []
    select = f"select='isnan(prev_selected_t)+gte(t-prev_selected_t,{every * 0.95:.3f})',scale=w='min({CAMERA_FILM_WIDTH},iw)':h=-2,format=yuvj420p"
    return [binary, "-nostdin", "-hide_banner", "-loglevel", "quiet", *rtsp, "-fflags", "nobuffer", "-analyzeduration", "1000000", "-probesize", "1000000",
            "-use_wallclock_as_timestamps", "1", "-i", source, "-an", "-sn", "-dn", "-vf", select, "-fps_mode", "passthrough", "-c:v", "mjpeg", "-q:v", str(quality),
            "-threads", "1", "-f", "mpjpeg", "-"]


async def async_film(hass: HomeAssistant, entity_id: str, every: float, quality: int = CAMERA_FILM_QUALITY[0]) -> AsyncGenerator[bytes]:
    """
    Die Bilder des Videostroms, eines je `every` Sekunden, bis der Strom endet oder stockt (CameraError) oder niemand mehr liest: dann endet auch ffmpeg.
    """
    entity = ready(hass, entity_id)
    try:
        async with asyncio.timeout(CAMERA_TIMEOUT):
            source = await entity.stream_source()
    except Exception as err:  # noqa: BLE001 - fremde Kamera
        raise CameraError("failed") from err
    if not isinstance(source, str) or not _SOURCE.match(source):
        raise CameraError("no_film")
    options = getattr(entity, "stream_options", None)
    binary = getattr(hass.data.get("ffmpeg"), "binary", None) or "ffmpeg"
    command = film_command(binary, source, options.get("rtsp_transport") if isinstance(options, dict) else None, every, quality)
    try:
        process = await asyncio.create_subprocess_exec(
            *command, stdin=asyncio.subprocess.DEVNULL, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL, limit=CAMERA_IMAGE_MAX
        )
    except OSError as err:
        raise CameraError("no_film") from err  # ffmpeg fehlt
    try:
        wait = CAMERA_FILM_START
        while True:
            try:
                async with asyncio.timeout(wait):
                    head = _LENGTH.search(await process.stdout.readuntil(b"\r\n\r\n"))
                    size = int(head[1]) if head else 0
                    if not 0 < size <= CAMERA_IMAGE_MAX:
                        raise CameraError("failed")
                    data = await process.stdout.readexactly(size)
            except TimeoutError as err:
                raise CameraError("timeout") from err
            except (asyncio.IncompleteReadError, asyncio.LimitOverrunError) as err:
                raise CameraError("failed") from err
            if image_ext(data) is None:
                raise CameraError("failed")
            yield data
            wait = max(CAMERA_TIMEOUT, 5 * every)
    finally:
        if process.returncode is None:
            try:
                process.kill()
            except ProcessLookupError:
                pass
        await process.wait()
