"""
PastVision im Live-Fenster (2.50.0, Vorgabe des Nutzers, 2027-01-01: "jederzeit die eingestellte Zeit zurückdrehen, und erhalte dann einen Film"; in 2.49.0
steckte das hinter einem Knopf "Pause").

Der Knopf nimmt, was das Rad der Kamera gerade hat (`past_vision.py`): die eingestellte Zeit bis jetzt. Festgehalten sind dieselben Bilder im Arbeitsspeicher,
nichts kommt auf den Datenträger. Sie fallen weg, sobald das Panel sie nicht mehr braucht (`release`), zehn Minuten nach dem letzten Zugriff oder wenn zu viele
zugleich festgehalten sind.

Zum Herunterladen macht ffmpeg aus den Bildern einen Film (`async_clip`, H.264 in MP4: das spielt jedes Handy). Nur auf Knopfdruck, einer nach dem anderen und
mit zwei Kernen: daneben läuft eine Alarmanlage. ffmpeg bekommt die Bilder über die Standardeingabe, nie eine Adresse und nie einen Namen von aussen.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from dataclasses import dataclass
from datetime import timedelta
import logging
from pathlib import Path
import re
import secrets
import tempfile

from aiohttp import web

from homeassistant.components.http import HomeAssistantView
from homeassistant.components.http.auth import async_sign_path
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.event import async_call_later
from homeassistant.helpers.http import KEY_HASS

from .camera_store import HEADERS, MIME, image_ext, is_admin, ring_total
from .const import CAMERA_CLIP_TIMEOUT, CAMERA_HELD_KEEP, CAMERA_HELD_MAX, CAMERA_HELD_URL, CAMERA_URL_VALID, DATA_CAMERA_HOLDS
from .past_vision import Frame

_LOGGER = logging.getLogger(__name__)

_IMAGE = re.compile(r"\A[0-9]{1,5}\Z")
CLIP = "film.mp4"
CLIP_MAX = 1200  # Bilder des Films: 5 Minuten im Takt von 0.25 s


@dataclass
class Hold:
    """Ein festgehaltener Ausschnitt; unveränderlich, darum gilt die Nummer eines Bilds für immer."""

    hold_id: str
    camera: str
    frames: list[Frame]
    clip: asyncio.Task[bytes | None] | None = None
    unsub: Callable[[], None] | None = None

    @property
    def size(self) -> int:
        return sum(len(f.data) for f in self.frames)


class CameraHolds:
    """Die festgehaltenen Ausschnitte aller Anlagen."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self.holds: dict[str, Hold] = {}
        self._clips = asyncio.Lock()  # ein Film nach dem anderen

    @callback
    def hold(self, camera: str, frames: list[Frame]) -> Hold:
        """Festhalten. Werden es zu viele oder zu grosse, fällt der älteste Ausschnitt weg: der Speicher bleibt begrenzt."""
        hold = Hold(secrets.token_hex(16), camera, frames)
        while self.holds and (len(self.holds) >= CAMERA_HELD_MAX or sum(h.size for h in self.holds.values()) + hold.size > ring_total()):
            self.release(next(iter(self.holds)))
        self.holds[hold.hold_id] = hold
        self._touch(hold)
        return hold

    @callback
    def _touch(self, hold: Hold) -> None:
        if hold.unsub is not None:
            hold.unsub()
        hold.unsub = async_call_later(self.hass, CAMERA_HELD_KEEP, callback(lambda _now: self.release(hold.hold_id)))

    @callback
    def get(self, hold_id: str) -> Hold | None:
        """Wer zugreift, verlängert die Frist."""
        if (hold := self.holds.get(hold_id)) is not None:
            self._touch(hold)
        return hold

    @callback
    def release(self, hold_id: str | None = None) -> None:
        """Einen Ausschnitt freigeben, ohne Angabe alle (die letzte Anlage entlädt)."""
        for key in [hold_id] if hold_id is not None else list(self.holds):
            if (hold := self.holds.pop(key, None)) is None:
                continue
            if hold.unsub is not None:
                hold.unsub()
            if hold.clip is not None:
                hold.clip.cancel()

    @callback
    def listing(self, hold: Hold) -> list[dict[str, str | int]]:
        """Die Bilder für das Panel: Abstand zum letzten (Millisekunden, negativ) und eine signierte Adresse."""
        end = hold.frames[-1].when
        return [
            {"ms": round((f.when - end).total_seconds() * 1000), "url": async_sign_path(self.hass, f"{CAMERA_HELD_URL}/{hold.hold_id}/{i}", timedelta(seconds=CAMERA_URL_VALID))}
            for i, f in enumerate(hold.frames)
        ]

    async def async_clip(self, hold: Hold) -> bytes | None:
        """Der Film eines Ausschnitts. Wer zweimal tippt, wartet auf denselben; bricht der Browser ab, läuft er zu Ende."""
        if hold.clip is None or (hold.clip.done() and (hold.clip.cancelled() or hold.clip.result() is None)):
            hold.clip = self.hass.async_create_background_task(self._clip(hold), f"alarmageddon camera film {hold.camera}")
        try:
            return await asyncio.shield(hold.clip)
        except asyncio.CancelledError:
            if hold.clip.cancelled():
                return None  # inzwischen freigegeben
            raise

    async def _clip(self, hold: Hold) -> bytes | None:
        async with self._clips:
            binary = getattr(self.hass.data.get("ffmpeg"), "binary", None) or "ffmpeg"
            try:
                return await async_clip(self.hass, binary, hold.frames)
            except Exception:  # noqa: BLE001 - der Film ist Zusatz; die einzelnen Bilder bleiben
                _LOGGER.exception("The film of %s could not be created", hold.camera)
                return None


def steps(frames: list[Frame]) -> tuple[float, list[bytes]]:
    """
    Der Takt des Films und sein Bild je Schritt. Ein Film hat einen festen Takt, die Bilder nicht (Lücken, von früher oft weniger): jeder Schritt zeigt das Bild,
    das zu dieser Zeit das neueste war. So läuft der Film genau so lange wie die Wirklichkeit.
    """
    start, end = frames[0].when, frames[-1].when
    gaps = [(b.when - a.when).total_seconds() for a, b in zip(frames, frames[1:])]
    length = (end - start).total_seconds()
    # Der dichteste Teil gibt den Takt vor, nicht die Mitte: fehlen von früher Bilder, verlöre der Film sonst auch die der letzten Minute (Meldung des Nutzers 2027-01-01)
    dense = sorted(gaps)[len(gaps) // 10]
    step = max(0.1, min(2.0, dense), length / (CLIP_MAX - 1))
    out: list[bytes] = []
    at = 0
    for number in range(round(length / step) + 1):
        moment = start + timedelta(seconds=number * step + step / 2)
        while at + 1 < len(frames) and frames[at + 1].when <= moment:
            at += 1
        out.append(frames[at].data)
    return step, out


def clip_command(binary: str, step: float, target: str) -> list[str]:
    """Bilder von der Standardeingabe zu H.264: gerade Kanten und yuv420p verlangt das Format, `faststart` lässt den Film sofort beginnen."""
    return [binary, "-hide_banner", "-loglevel", "quiet", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", f"{1 / step:.4f}", "-i", "-", "-an",
            "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "24", "-threads", "2",
            "-movflags", "+faststart", "-f", "mp4", target]


async def async_clip(hass: HomeAssistant, binary: str, frames: list[Frame]) -> bytes | None:
    """Der Film, oder None: zu wenige Bilder, kein JPEG, ffmpeg fehlt oder scheitert."""
    frames = [f for f in frames if image_ext(f.data) == "jpg"]
    if len(frames) < 2:
        return None
    step, images = steps(frames)
    folder = await hass.async_add_executor_job(tempfile.mkdtemp, "", "alarmageddon-")
    target = Path(folder) / CLIP
    process = None
    try:
        process = await asyncio.create_subprocess_exec(
            *clip_command(binary, step, str(target)), stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.DEVNULL
        )
        async with asyncio.timeout(CAMERA_CLIP_TIMEOUT):
            for data in images:
                process.stdin.write(data)
                await process.stdin.drain()
            process.stdin.close()
            if await process.wait() != 0:
                return None
        return await hass.async_add_executor_job(target.read_bytes)
    except (OSError, TimeoutError):
        return None  # ffmpeg fehlt, bricht ab oder braucht zu lange
    finally:
        if process is not None and process.returncode is None:
            try:
                process.kill()
            except ProcessLookupError:
                pass
            await process.wait()
        await hass.async_add_executor_job(_remove, target)


def _remove(target: Path) -> None:
    target.unlink(missing_ok=True)
    target.parent.rmdir()


class CameraHeldView(HomeAssistantView):
    """Ein Bild oder der Film eines festgehaltenen Ausschnitts, nur für Administratoren. Die Kennung ist zufällig, ein Bild nennt nur seine Nummer."""

    url = CAMERA_HELD_URL + "/{hold_id}/{name}"
    name = "api:alarmageddon:camera_held"
    requires_auth = True

    async def get(self, request: web.Request, hold_id: str, name: str) -> web.Response:
        if not is_admin(request):
            return web.json_response({"error": "unauthorized"}, status=401)
        holds: CameraHolds | None = request.app[KEY_HASS].data.get(DATA_CAMERA_HOLDS)
        hold = holds.get(hold_id) if holds is not None else None
        if hold is None:
            return web.json_response({"error": "gone"}, status=404)
        if name == CLIP:
            data = await holds.async_clip(hold)
            if data is None:
                return web.json_response({"error": "no_film"}, status=503)
            return web.Response(body=data, content_type="video/mp4", headers={**HEADERS, "Cache-Control": "private, no-store"})
        if not _IMAGE.match(name) or int(name) >= len(hold.frames):
            return web.Response(status=404)
        data = hold.frames[int(name)].data
        return web.Response(body=data, content_type=MIME[image_ext(data) or "jpg"], headers={**HEADERS, "Cache-Control": f"private, max-age={CAMERA_URL_VALID}"})


def get_holds(hass: HomeAssistant) -> CameraHolds:
    """Die eine Instanz für alle Anlagen."""
    if (holds := hass.data.get(DATA_CAMERA_HOLDS)) is None:
        holds = hass.data[DATA_CAMERA_HOLDS] = CameraHolds(hass)
        hass.http.register_view(CameraHeldView())
    return holds
