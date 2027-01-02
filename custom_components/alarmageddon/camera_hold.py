"""
PastVision im Live-Fenster (2.50.0, Vorgabe des Nutzers, 2027-01-01: "jederzeit die eingestellte Zeit zurückdrehen, und erhalte dann einen Film"; in 2.49.0
steckte das hinter einem Knopf "Pause").

Der Knopf nimmt, was die Räder aller Kameras gerade haben (`past_vision.py`, alle zugleich seit 2.53.0): die eingestellte Zeit bis jetzt. Ein Ausschnitt (`Hold`) hat
darum je Kamera einen Film (`Film`) und einen gemeinsamen Moment, bis zu dem alle zählen: so laufen sie im Panel nebeneinander. Festgehalten sind dieselben Bilder im
Arbeitsspeicher, nichts kommt auf den Datenträger. Sie fallen weg, sobald das Panel sie nicht mehr braucht (`release`), zehn Minuten nach dem letzten Zugriff oder wenn
zu viele zugleich festgehalten sind.

Zum Herunterladen macht ffmpeg aus den Bildern einer Kamera einen Film (`async_clip`, H.264 in MP4: das spielt jedes Handy). Nur auf Knopfdruck, einer nach dem anderen und
mit zwei Kernen: daneben läuft eine Alarmanlage. ffmpeg bekommt die Bilder über die Standardeingabe, nie eine Adresse und nie einen Namen von aussen.

Video (2.59.0, camera_tape.py): schneidet das Rad einer Kamera ihr Video mit, gehört zum Ausschnitt auch dieser Mitschnitt. Gleich beim Festhalten wird daraus
eine Videodatei in einem eigenen temporären Ordner (ohne Dekodieren, in Sekundenbruchteilen); danach ist der Arbeitsspeicher wieder frei. Das Panel spielt sie
ab, und zum Herunterladen gibt es genau sie: das Video der Kamera in voller Bildrate. Kann ein Gerät sie nicht abspielen, rechnet der Server auf Anfrage
Bilder daraus (`async_dense`).
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import datetime, timedelta
import logging
from pathlib import Path
import re
import secrets
import shutil
import tempfile
from typing import Any

from aiohttp import web

from homeassistant.components.http import HomeAssistantView
from homeassistant.components.http.auth import async_sign_path
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.event import async_call_later
from homeassistant.helpers.http import KEY_HASS

from .camera_fetch import ffmpeg_binary
from .camera_store import HEADERS, MIME, image_ext, is_admin, ring_total
from .camera_tape import MIME as VIDEO_MIME, Gop, async_mp4, get_jobs, runs, scan
from .const import CAMERA_CLIP_TIMEOUT, CAMERA_HELD_KEEP, CAMERA_HELD_MAX, CAMERA_HELD_URL, CAMERA_URL_VALID, DATA_CAMERA_HOLDS
from .past_vision import Frame

_LOGGER = logging.getLogger(__name__)

_NUMBER = re.compile(r"\A[0-9]{1,5}\Z")
_VIDEO = re.compile(r"\Av([0-9]{1,3})\.mp4\Z")  # ein Stück Video einer Kamera
_DENSE = re.compile(r"\Ad([0-9]{1,5})\Z")  # ein Bild, das aus dem Video gerechnet wurde
CLIP = "film.mp4"
CLIP_MAX = 1200  # Bilder des Films: 5 Minuten im Takt von 0.25 s
VIDEO_WAIT = 8  # Sekunden, die das Festhalten höchstens auf die Videodateien wartet; was dann fehlt, zeigt das Panel als Bilder


@dataclass
class Video:
    """Ein Stück Video eines Ausschnitts: Datei, Beginn gegenüber dem gemeinsamen Ende (Millisekunden, negativ), Länge und Format."""

    file: Path
    ms: int
    length: int
    codec: str


@dataclass
class Film:
    """Die Bilder einer Kamera in einem Ausschnitt, ihr Video und die Videodatei zum Herunterladen."""

    camera: str
    frames: list[Frame]
    clip: asyncio.Task[bytes | None] | None = None
    gops: list[Gop] = field(default_factory=list)  # der Mitschnitt, bis die Videodateien daraus geschrieben sind
    videos: list[Video] = field(default_factory=list)
    making: asyncio.Task[None] | None = None
    dense: list[Frame] = field(default_factory=list)  # Bilder aus dem Video, für Geräte, die es nicht abspielen


@dataclass
class Hold:
    """Ein festgehaltener Ausschnitt aller Kameras; unveränderlich, darum gelten die Nummern von Kamera und Bild für immer."""

    hold_id: str
    films: list[Film]
    end: datetime  # das Neueste überhaupt: von hier zählen alle Kameras zurück, sonst liefen sie nicht nebeneinander
    unsub: Callable[[], None] | None = None
    folder: Path | None = None  # hier liegen die Videodateien

    @property
    def size(self) -> int:
        return sum(len(f.data) for film in self.films for f in (*film.frames, *film.dense)) + sum(len(g.data) for film in self.films for g in film.gops)


class CameraHolds:
    """Die festgehaltenen Ausschnitte aller Anlagen."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self.holds: dict[str, Hold] = {}
        self._clips = asyncio.Lock()  # ein Film nach dem anderen

    @callback
    def hold(self, cameras: dict[str, list[Frame]], tapes: dict[str, list[Gop]] | None = None) -> Hold:
        """
        Festhalten: Kamera und ihre Bilder, dazu ihr Mitschnitt (`tapes`), wo es einen gibt. Werden es zu viele oder zu grosse, fällt der älteste Ausschnitt
        weg: der Speicher bleibt begrenzt.
        """
        films = [Film(camera, frames, gops=list((tapes or {}).get(camera, []))) for camera, frames in cameras.items()]
        end = max([film.frames[-1].when for film in films] + [g.when + timedelta(seconds=g.seconds) for film in films for g in film.gops[-1:]])
        hold = Hold(secrets.token_hex(16), films, end)
        while self.holds and (len(self.holds) >= CAMERA_HELD_MAX or sum(h.size for h in self.holds.values()) + hold.size > ring_total()):
            self.release(next(iter(self.holds)))
        self.holds[hold.hold_id] = hold
        self._touch(hold)
        for number, film in enumerate(films):
            if film.gops:
                film.making = self.hass.async_create_background_task(self._videos(hold, number), f"alarmageddon camera video {film.camera}")
        return hold

    async def _videos(self, hold: Hold, number: int) -> None:
        """Aus dem Mitschnitt einer Kamera werden Videodateien: eine, solange nichts abriss. Danach hält der Ausschnitt den Mitschnitt nicht mehr fest."""
        film = hold.films[number]
        try:
            async with self._clips:
                if hold.folder is None:
                    hold.folder = Path(await self.hass.async_add_executor_job(tempfile.mkdtemp, "", "alarmageddon-"))
                gops = film.gops
                for part, group in enumerate(runs([(g.when.timestamp(), g.at) for g in gops])):
                    first, last = gops[group[0]], gops[group[-1]]
                    found = scan(first.data)
                    length = round((last.at + last.seconds - first.at) * 1000)
                    file = hold.folder / f"{number}-{part}.mp4"
                    if found is None or found.codec is None or length <= 0:
                        continue
                    if await async_mp4(ffmpeg_binary(self.hass), found.codec, [gops[i].data for i in group], file):
                        film.videos.append(Video(file, round((first.when - hold.end).total_seconds() * 1000), length, found.codec))
        except Exception:  # noqa: BLE001 - das Video ist Zusatz; die einzelnen Bilder bleiben
            _LOGGER.exception("The video of %s could not be created", film.camera)
        finally:
            film.gops = []

    async def async_videos(self, hold: Hold) -> None:
        """Kurz auf die Videodateien warten. Was dann noch nicht da ist (ein langer Ausschnitt auf einem langsamen Datenträger), fehlt in der Antwort."""
        making = [film.making for film in hold.films if film.making is not None]
        if making:
            await asyncio.wait(making, timeout=VIDEO_WAIT)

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
            for film in hold.films:
                for task in (film.clip, film.making):
                    if task is not None:
                        task.cancel()
                film.gops = []
            get_jobs(self.hass).forget(("hold", key))
            if hold.folder is not None:
                self.hass.async_add_executor_job(shutil.rmtree, hold.folder, True)

    @callback
    def listing(self, hold: Hold, number: int) -> list[dict[str, str | int]]:
        """Die Bilder einer Kamera für das Panel: Abstand zum gemeinsamen Ende (Millisekunden, negativ) und eine signierte Adresse."""
        end = hold.end
        base = f"{CAMERA_HELD_URL}/{hold.hold_id}/{number}"
        return [
            {"ms": round((f.when - end).total_seconds() * 1000), "url": async_sign_path(self.hass, f"{base}/{i}", timedelta(seconds=CAMERA_URL_VALID))}
            for i, f in enumerate(hold.films[number].frames)
        ]

    @callback
    def videos(self, hold: Hold, number: int) -> list[dict[str, str | int]]:
        """Das Video einer Kamera für das Panel: je Stück Beginn und Länge in Millisekunden, das Format für die Frage an den Browser und eine signierte Adresse."""
        base = f"{CAMERA_HELD_URL}/{hold.hold_id}/{number}"
        return [
            {"ms": video.ms, "len": video.length, "mime": VIDEO_MIME[video.codec], "url": async_sign_path(self.hass, f"{base}/v{part}.mp4", timedelta(seconds=CAMERA_URL_VALID))}
            for part, video in enumerate(hold.films[number].videos)
        ]

    @callback
    def async_dense(self, hold: Hold, number: int, every: float) -> dict[str, Any]:
        """
        Ein Gerät kann das Video nicht abspielen: Bilder im Takt `every` daraus, im Arbeitsspeicher wie die übrigen. Zurück kommt der Stand, und sobald sie
        fertig sind, die Bilder selbst.
        """
        film = hold.films[number]
        if not film.videos:
            return {"state": "none", "percent": 0}
        end = hold.end

        def keep(ms: int, data: bytes) -> bool:
            if self.holds.get(hold.hold_id) is not hold or hold.size + len(data) > ring_total():
                return False
            film.dense.append(Frame(end + timedelta(milliseconds=ms), data))
            return True

        jobs, key = get_jobs(self.hass), ("hold", hold.hold_id, number)
        if key in jobs.jobs and jobs.jobs[key].state == "failed":
            film.dense = []  # ein neuer Versuch beginnt von vorn
        job = jobs.start(key, [(v.file, v.ms, v.length) for v in film.videos], every, keep)
        out = job.public()
        if job.state == "done":
            base = f"{CAMERA_HELD_URL}/{hold.hold_id}/{number}"
            out["images"] = [
                {"ms": round((f.when - end).total_seconds() * 1000), "url": async_sign_path(self.hass, f"{base}/d{i}", timedelta(seconds=CAMERA_URL_VALID))}
                for i, f in enumerate(film.dense)
            ]
        return out

    async def async_clip(self, film: Film) -> bytes | None:
        """Die Videodatei einer Kamera. Wer zweimal tippt, wartet auf dieselbe; bricht der Browser ab, läuft sie zu Ende."""
        if film.clip is None or (film.clip.done() and (film.clip.cancelled() or film.clip.result() is None)):
            film.clip = self.hass.async_create_background_task(self._clip(film), f"alarmageddon camera film {film.camera}")
        try:
            return await asyncio.shield(film.clip)
        except asyncio.CancelledError:
            if film.clip.cancelled():
                return None  # inzwischen freigegeben
            raise

    async def _clip(self, film: Film) -> bytes | None:
        async with self._clips:
            binary = getattr(self.hass.data.get("ffmpeg"), "binary", None) or "ffmpeg"
            try:
                return await async_clip(self.hass, binary, film.frames)
            except Exception:  # noqa: BLE001 - der Film ist Zusatz; die einzelnen Bilder bleiben
                _LOGGER.exception("The film of %s could not be created", film.camera)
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
    """Ein Bild oder der Film einer Kamera eines festgehaltenen Ausschnitts, nur für Administratoren. Die Kennung ist zufällig, Kamera und Bild sind nur Nummern."""

    url = CAMERA_HELD_URL + "/{hold_id}/{camera}/{name}"
    name = "api:alarmageddon:camera_held"
    requires_auth = True

    async def get(self, request: web.Request, hold_id: str, camera: str, name: str) -> web.StreamResponse:
        if not is_admin(request):
            return web.json_response({"error": "unauthorized"}, status=401)
        holds: CameraHolds | None = request.app[KEY_HASS].data.get(DATA_CAMERA_HOLDS)
        hold = holds.get(hold_id) if holds is not None else None
        if hold is None:
            return web.json_response({"error": "gone"}, status=404)
        if not _NUMBER.match(camera) or int(camera) >= len(hold.films):
            return web.Response(status=404)
        film = hold.films[int(camera)]
        hass = request.app[KEY_HASS]
        if (part := _VIDEO.match(name)) is not None or (name == CLIP and (film.videos or film.making is not None)):
            # Das Video der Kamera selbst: zum Abspielen ein Stück, zum Herunterladen das längste. `FileResponse` liefert auch Teile (Range); ohne sie
            # spielt Safari kein Video
            if film.making is not None and not film.making.done():
                await asyncio.wait({film.making}, timeout=CAMERA_CLIP_TIMEOUT)
            video = (film.videos[int(part[1])] if int(part[1]) < len(film.videos) else None) if part else max(film.videos, key=lambda v: v.length, default=None)
            if video is not None and await hass.async_add_executor_job(video.file.is_file):
                return web.FileResponse(video.file, headers={**HEADERS, "Content-Type": "video/mp4", "Cache-Control": "private, no-store"})
            if part is not None:
                return web.Response(status=404)
        if (image := _DENSE.match(name)) is not None:
            if int(image[1]) >= len(film.dense):
                return web.Response(status=404)
            data = film.dense[int(image[1])].data
            return web.Response(body=data, content_type="image/jpeg", headers={**HEADERS, "Cache-Control": f"private, max-age={CAMERA_URL_VALID}"})
        if name == CLIP:
            data = await holds.async_clip(film)
            if data is None:
                return web.json_response({"error": "no_film"}, status=503)
            return web.Response(body=data, content_type="video/mp4", headers={**HEADERS, "Cache-Control": "private, no-store"})
        if not _NUMBER.match(name) or int(name) >= len(film.frames):
            return web.Response(status=404)
        data = film.frames[int(name)].data
        return web.Response(body=data, content_type=MIME[image_ext(data) or "jpg"], headers={**HEADERS, "Cache-Control": f"private, max-age={CAMERA_URL_VALID}"})


def get_holds(hass: HomeAssistant) -> CameraHolds:
    """Die eine Instanz für alle Anlagen."""
    if (holds := hass.data.get(DATA_CAMERA_HOLDS)) is None:
        holds = hass.data[DATA_CAMERA_HOLDS] = CameraHolds(hass)
        hass.http.register_view(CameraHeldView())
    return holds
