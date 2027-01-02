"""PastVision (2.48.0): das Rad je Kamera, der Film über ffmpeg, die Sekunden vor dem Alarm und das Live-Bild."""

from __future__ import annotations

import asyncio
from datetime import timedelta
from itertools import accumulate, pairwise
import time
from types import SimpleNamespace

import pytest
from homeassistant.core import CoreState, HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.alarmageddon import camera_clock as cc, camera_fetch as cf, camera_store as store, past_vision as pv
from custom_components.alarmageddon.const import CAMERA_LIVE_URL, DATA_CAMERA_FFMPEG, DATA_CAMERA_IMAGES, DATA_PAST_VISION, DOMAIN
from custom_components.alarmageddon.past_vision import PastVision

from .camera_helpers import ENTRANCE, HALL, JPEG, add_cameras, assign, run_for, setup_cameras
from .conftest import FRONT_DOOR
from .test_alarm import call, settle
from .test_security import ws

EPOCH = dt_util.utc_from_timestamp(0)


@pytest.fixture(autouse=True)
def quick(monkeypatch) -> None:
    """Die Pausen des Rads in Zehntelsekunden statt Sekunden."""
    monkeypatch.setattr(pv, "CAMERA_LINGER", 0.05)
    monkeypatch.setattr(pv, "CAMERA_OFF_RETRY", 0.02)


async def vision_of(hass: HomeAssistant) -> tuple[PastVision, dict]:
    fakes = await add_cameras(hass)
    await setup_cameras(hass, cameras=[])
    return PastVision(hass, hass.data[DATA_CAMERA_IMAGES]), fakes


def past(entry) -> None:
    """Nach `fast`: PastVision im schnellen Takt neu anmelden."""
    engine = entry.runtime_data.cameras
    engine.vision.release(entry.entry_id)
    engine._past()


# ----- Das Rad -----


async def test_the_wheel_keeps_only_the_last_seconds(hass: HomeAssistant) -> None:
    vision, fakes = await vision_of(hass)
    vision.want("a", HALL, 0.02, keep=0.1)
    await run_for(0.4)
    frames = vision.since(HALL, EPOCH)
    assert fakes[HALL].calls > len(frames) >= 3 and vision.turning(HALL)
    assert frames == sorted(frames) and frames[-1].when - frames[0].when <= timedelta(seconds=0.16)
    assert vision.wheels[HALL].size == sum(len(f.data) for f in frames)
    vision.release("a")
    await run_for(0.15)
    calls = fakes[HALL].calls
    await run_for(0.1)
    assert vision.wheels == {} and fakes[HALL].calls == calls and vision.since(HALL, EPOCH) == []


async def test_the_wheel_stops_soon_when_released_during_an_image(hass: HomeAssistant) -> None:
    """Meldet sich der Letzte ab, während ein Bild unterwegs ist, gilt die Nachlaufzeit, nicht der Takt des Live-Bilds."""
    vision, fakes = await vision_of(hass)
    fakes[HALL].mode = "hang"
    vision.want("a", HALL, 0.02)
    await run_for(0.02)
    vision.release("a")
    fakes[HALL].release.set()
    await run_for(0.3)
    assert vision.wheels == {} and fakes[HALL].calls == 1


async def test_a_dead_camera_leaves_no_old_images_behind(hass: HomeAssistant) -> None:
    vision, fakes = await vision_of(hass)
    vision.want("a", HALL, 0.02, keep=0.05, urgent=True)
    await run_for(0.1)
    fakes[HALL].mode = "none"
    await run_for(0.3)
    assert len(vision.since(HALL, EPOCH)) == 1 and not vision.turning(HALL)  # nur das letzte, als "Kein Bild seit"


async def test_one_wheel_for_everyone(hass: HomeAssistant) -> None:
    """Mehrere Anmeldungen: der schnellste Takt und die längste Zeit gelten, und nie zwei Anfragen zugleich."""
    vision, fakes = await vision_of(hass)
    vision.want("a", HALL, 10, keep=5)
    vision.want("b", HALL, 0.02, keep=1)
    await run_for(0.1)
    wheel = vision.wheels[HALL]
    assert (wheel.every, wheel.keep) == (0.02, 5) and fakes[HALL].calls > 2
    vision.release("b", HALL)
    await run_for(0.05)
    calls = fakes[HALL].calls
    await run_for(0.1)
    assert fakes[HALL].calls == calls and vision.turning(HALL)
    # Wer im Alarm dazukommt, wartet nicht auf den langsamen Takt
    with vision.wanted(HALL, 5):
        await run_for(0.05)
    assert fakes[HALL].calls == calls + 1


async def test_little_memory_means_fewer_old_images_never_less_time(hass: HomeAssistant, monkeypatch) -> None:
    """
    Fünf Minuten zurück (2.49.0): reicht der Speicher nicht für alle Bilder, bleibt die ganze Zeit da, die letzten Sekunden dicht, von früher weniger. Gerechnet
    mit gestellten Zeitpunkten, ohne laufendes Rad.
    """
    vision, _fakes = await vision_of(hass)
    wheel = vision.wheels[HALL] = pv._Wheel(HALL, wants={"a": pv.Want(0.5, 300, False)})
    now = dt_util.utcnow()
    monkeypatch.setattr(pv, "CAMERA_RING_MAX", 200 * 100)
    for number in range(900):  # siebeneinhalb Minuten, ein Bild je halbe Sekunde
        frame = pv.Frame(now + timedelta(seconds=number / 2), b"x" * 100)
        wheel.frames.append(frame)
        wheel.size += 100
        vision._forget(wheel, frame.when)
    times = [f.when for f in wheel.frames]
    assert len(times) == 200 and wheel.size == 200 * 100 and times == sorted(times)
    assert timedelta(seconds=290) <= times[-1] - times[0] <= timedelta(seconds=301)
    gaps = [(b - a).total_seconds() for a, b in zip(times, times[1:])]
    assert max(gaps[-10:]) <= 1 and max(gaps) <= 12
    vision.wheels.clear()


# ----- Der eingestellte Takt geht vor der Bildqualität (2.50.0) -----

def tuned(vision: PastVision, size: int, **want) -> tuple[pv._Wheel, bool]:
    wheel = vision.wheels[HALL] = pv._Wheel(HALL, wants={"a": pv.Want(0.5, 300, False)._replace(**want)})
    return wheel, vision._tune(wheel, pv.deque([size] * pv.TUNE_MIN))


async def test_big_images_are_compressed_until_the_pace_fits(hass: HomeAssistant, monkeypatch) -> None:
    """Nachts rauscht das Bild und wird mehrfach so gross: der Film komprimiert stärker, statt Bilder wegzuwerfen."""
    vision, _fakes = await vision_of(hass)
    monkeypatch.setattr(pv, "ring_total", lambda: 601 * 200_000)  # fünf Minuten zu 0.5 s: 601 Bilder, je 200 KB
    wheel, changed = tuned(vision, 190_000)
    assert not changed and wheel.quality == 5  # passt
    wheel, changed = tuned(vision, 210_000)
    assert changed and wheel.quality == 6  # knapp zu viel: ein kleiner Schritt
    wheel, changed = tuned(vision, 340_000)
    assert changed and wheel.quality == 8
    wheel, changed = tuned(vision, 5_000_000)
    assert changed and wheel.quality == pv.CAMERA_FILM_QUALITY[1]  # nie stärker, ab hier fehlen von früher Bilder
    assert not vision._tune(wheel, pv.deque([5_000_000] * pv.TUNE_MIN))
    # Erst messen, und nie neu verbinden, solange ein Alarm läuft
    wheel.quality = 5
    assert not vision._tune(wheel, pv.deque([5_000_000] * (pv.TUNE_MIN - 1)))
    assert not tuned(vision, 5_000_000, urgent=True)[1]
    # Zwei Kameras teilen sich den Speicher
    vision.wheels[ENTRANCE] = pv._Wheel(ENTRANCE, wants={"a": pv.Want(0.5, 300, False)})
    assert tuned(vision, 190_000)[1]
    vision.wheels.clear()


async def test_better_images_come_back_slowly(hass: HomeAssistant, monkeypatch) -> None:
    vision, _fakes = await vision_of(hass)
    monkeypatch.setattr(pv, "ring_total", lambda: 601 * 200_000)
    wheel, _changed = tuned(vision, 340_000)
    small = pv.deque([50_000] * pv.TUNE_MIN)
    assert not vision._tune(wheel, small) and wheel.quality == 8  # nicht gleich wieder neu verbinden
    wheel.tuned -= pv.CAMERA_FILM_BETTER + 1
    assert vision._tune(wheel, small) and wheel.quality == 6
    wheel.tuned -= pv.CAMERA_FILM_BETTER + 1
    assert vision._tune(wheel, small) and wheel.quality == 5
    wheel.tuned -= pv.CAMERA_FILM_BETTER + 1
    assert not vision._tune(wheel, small)
    vision.wheels.clear()


async def test_the_film_starts_again_with_smaller_images(hass: HomeAssistant, monkeypatch) -> None:
    vision, _fakes = await vision_of(hass)
    monkeypatch.setattr(pv, "stills_from_stream", lambda *_args: True)
    monkeypatch.setattr(pv, "TUNE_MIN", 3)
    monkeypatch.setattr(pv, "ring_total", lambda: 1000 * len(JPEG) // 2)
    asked: list[int] = []

    async def film(_hass, _entity_id, _every, quality, _wallclock=False):
        asked.append(quality)
        while True:
            yield cf.Shot(JPEG if quality == 5 else JPEG[:20], None)
            await asyncio.sleep(0.005)

    monkeypatch.setattr(pv, "async_film", film)
    vision.want("a", HALL, 0.01, keep=9.99)
    await run_for(0.3)
    assert len(asked) == 2 and asked[0] == 5 < asked[1] and vision.turning(HALL) and len(vision.since(HALL, EPOCH)) > 10
    assert max(gaps_of(vision)) < 0.1  # ohne Loch: die neue Verbindung übernimmt erst mit ihrem ersten Bild (seit 2.56.0)
    vision.release("a")
    await run_for(0.2)


async def test_the_real_pace_of_a_camera(hass: HomeAssistant) -> None:
    """Liefert die Kamera langsamer als eingestellt, sagt es das Panel: daran kann Alarmageddon nichts ändern."""
    vision, _fakes = await vision_of(hass)
    assert vision.gap(HALL) is None
    wheel = vision.wheels[HALL] = pv._Wheel(HALL, wants={"a": pv.Want(0.5, 300, False)})
    now = dt_util.utcnow()
    for second in (0, 0.5, 1):
        wheel.frames.append(pv.Frame(now + timedelta(seconds=second), b"x"))
    assert vision.gap(HALL) is None  # noch zu wenige
    for number in range(20):
        wheel.frames.append(pv.Frame(now + timedelta(seconds=4 + 3 * number), b"x"))
    assert vision.gap(HALL) == 3
    vision.wheels.clear()


@pytest.fixture
def fresh_total():
    """Der Wert gilt für den ganzen Lauf: vor und nach diesem Test neu berechnen."""
    store.ring_total.cache_clear()
    yield store.ring_total
    store.ring_total.cache_clear()


def test_the_memory_for_all_cameras_follows_the_machine(monkeypatch, fresh_total) -> None:
    for pages, wanted in ((2**18, 128), (2**20, 256), (2**24, 256)):  # 1, 4 und 64 GB
        store.ring_total.cache_clear()
        monkeypatch.setattr(store.os, "sysconf", lambda name, n=pages: 4096 if name == "SC_PAGE_SIZE" else n)
        assert store.ring_total() == wanted * 1024 * 1024
    store.ring_total.cache_clear()
    monkeypatch.setattr(store.os, "sysconf", lambda _name: -1)  # unbekannt
    assert fresh_total() == 128 * 1024 * 1024


async def test_the_limits_drop_the_oldest_images_first(hass: HomeAssistant, monkeypatch) -> None:
    vision, _fakes = await vision_of(hass)
    size = len(JPEG) + 4
    monkeypatch.setattr(pv, "CAMERA_RING_MAX", 3 * size)
    vision.want("a", HALL, 0.01, keep=60)
    await run_for(0.15)
    assert len(vision.since(HALL, EPOCH)) == 3
    monkeypatch.setattr(pv, "ring_total", lambda: 4 * size)
    vision.want("a", ENTRANCE, 0.01, keep=60)
    await run_for(0.15)
    assert sum(w.size for w in vision.wheels.values()) <= 4 * size
    monkeypatch.setattr(pv, "ring_total", lambda: size)
    await run_for(0.05)
    assert [len(w.frames) for w in vision.wheels.values()] == [1, 1]  # das neueste bleibt immer


async def test_a_camera_without_image_is_asked_less_and_less_but_not_in_an_alarm(hass: HomeAssistant, monkeypatch) -> None:
    vision, fakes = await vision_of(hass)
    fakes[HALL].mode = "none"
    vision.want("a", HALL, 0.02)
    await run_for(0.2)
    assert fakes[HALL].calls == 1 and not vision.turning(HALL)
    wheel = vision.wheels[HALL]
    assert [vision._failed(wheel, "failed", 0) for _ in range(7)] == [4, 8, 16, 32, 60, 60, 60]
    with vision.wanted(HALL, 0.02):
        await run_for(0.2)
        assert fakes[HALL].calls > 4


async def test_a_switched_off_camera_is_not_asked_and_returns(hass: HomeAssistant) -> None:
    vision, fakes = await vision_of(hass)
    fakes[HALL]._attr_is_on = False
    vision.want("a", HALL, 0.02)
    await run_for(0.1)
    assert fakes[HALL].calls == 0 and vision.wheels[HALL].fails == 0
    fakes[HALL]._attr_is_on = True
    await run_for(0.1)
    assert vision.turning(HALL)


async def test_a_broken_listener_or_camera_never_stops_the_wheel(hass: HomeAssistant, monkeypatch, caplog) -> None:
    vision, _fakes = await vision_of(hass)
    vision.listeners["x"] = lambda *_args: 1 / 0
    vision.want("a", HALL, 0.02)
    await run_for(0.1)
    assert vision.turning(HALL) and "could not be reported" in caplog.text
    vision.listeners.clear()
    monkeypatch.setattr(pv, "async_still", lambda *_args: 1 / 0)
    vision.want("b", HALL, 0.02, urgent=True)
    await run_for(0.1)
    assert not vision.turning(HALL) and "PastVision: camera.flur failed" in caplog.text


async def test_waiting_for_an_image_ends(hass: HomeAssistant) -> None:
    vision, fakes = await vision_of(hass)
    assert await vision.async_next(HALL, EPOCH, 0.05) is None
    fakes[HALL].mode = "none"
    vision.want("a", HALL, 0.02)
    assert await vision.async_next(HALL, EPOCH, 0.05) is None
    vision.release("a")
    assert await vision.async_next(HALL, EPOCH, 5) is None  # das Rad hört auf, niemand wartet weiter


# ----- Einzelne Bilder aus dem Videostrom -----


async def test_an_old_image_of_the_last_connection_does_not_count(hass: HomeAssistant, monkeypatch) -> None:
    """Gleich nach dem Verbinden gibt Home Assistant keines oder das alte Bild: weiter fragen, bis ein neues da ist."""
    fakes = await add_cameras(hass)
    answers = [None, JPEG + b"alt", JPEG + b"alt", JPEG + b"neu"]

    async def get_image(*_args):
        if (data := answers.pop(0)) is None:
            raise HomeAssistantError("Unable to get image")
        return SimpleNamespace(content=data)

    monkeypatch.setattr(type(fakes[HALL]), "use_stream_for_stills", True)
    monkeypatch.setattr("homeassistant.components.camera.async_get_image", get_image)
    monkeypatch.setattr(cf.asyncio, "sleep", lambda _s, real=asyncio.sleep: real(0))
    assert await cf.async_still(hass, {}, HALL, JPEG + b"alt") == JPEG + b"neu"
    monkeypatch.setattr(cf, "CAMERA_TIMEOUT", 0)
    answers[:] = [JPEG + b"alt"]
    assert await cf.async_still(hass, {}, HALL, JPEG + b"alt") == JPEG + b"alt"  # sonst keines: besser das alte als ein Fehler


async def test_an_ordinary_camera_is_asked_once(hass: HomeAssistant) -> None:
    fakes = await add_cameras(hass)
    fakes[HALL].mode = "none"
    with pytest.raises(cf.CameraError) as err:
        await cf.async_still(hass, {}, HALL)
    assert err.value.code == "failed" and fakes[HALL].calls == 1


# ----- Film über ffmpeg -----


def part(data: bytes) -> bytes:
    """Ein Bild im Format mpjpeg: ohne Zeit (ein ffmpeg, das smjpeg nicht kann)."""
    return b"--ffmpeg\r\nContent-type: image/jpeg\r\nContent-length: %d\r\n\r\n%s\r\n" % (len(data), data)


def smj(*shots: tuple[int, bytes]) -> bytes:
    """Die Ausgabe von ffmpeg im Format smjpeg: der Kopf, dann je Bild seine Zeit im Videostrom in Millisekunden (32 Bit)."""
    head = b"\x00\nSMJPEG" + bytes(8) + b"_TXT" + (7).to_bytes(4, "big") + b"a = b c" + b"_VID" + (12).to_bytes(4, "big") + bytes(8) + b"JFIF" + b"HEND"
    return head + b"".join(b"vidD" + (ms % 2**32).to_bytes(4, "big") + len(data).to_bytes(4, "big") + data for ms, data in shots)


HEAD = smj()


@pytest.fixture
def ffmpeg(hass: HomeAssistant, tmp_path):
    """
    Ein nachgebautes ffmpeg: schreibt die vorbereitete Ausgabe und wartet danach (`hold`) oder endet; merkt sich seine Argumente. Auf die Frage nach seinen
    Formaten (`-muxers`) nennt es smjpeg (`timed`) oder nicht.
    """
    out, args, script = tmp_path / "out", tmp_path / "args", tmp_path / "ffmpeg"

    def prepare(data: bytes, hold: bool = True, timed: bool = True) -> SimpleNamespace:
        out.write_bytes(data)
        known = "  E smjpeg          Loki SDL MJPEG" if timed else "  E mpjpeg          MIME multipart JPEG"
        script.write_text(f'#!/bin/sh\ncase " $* " in *" -muxers "*) echo asked >> {tmp_path}/probes; echo "{known}"; exit 0;; esac\n'
                          f'printf "%s\\n" "$@" > {args}\necho $$ > {tmp_path}/pid\ncat {out}\n{"exec sleep 30" if hold else "exit 0"}\n')
        script.chmod(0o755)
        hass.data["ffmpeg"] = SimpleNamespace(binary=str(script))
        hass.data.pop(DATA_CAMERA_FFMPEG, None)
        return SimpleNamespace(args=args, pid=tmp_path / "pid", probes=tmp_path / "probes")

    return prepare


def streams(fake, monkeypatch, source="rtsp://user:geheim@10.0.0.5/live") -> None:
    async def stream_source():
        return source

    monkeypatch.setattr(fake, "stream_source", stream_source, raising=False)


async def test_the_film_delivers_images_with_their_time_until_nobody_reads(hass: HomeAssistant, ffmpeg, monkeypatch, caplog) -> None:
    fakes = await add_cameras(hass)
    streams(fakes[HALL], monkeypatch)
    run = ffmpeg(smj((1500, JPEG + b"1"), (2000, JPEG + b"2")))
    film = cf.async_film(hass, HALL, 1)
    assert [await anext(film), await anext(film)] == [cf.Shot(JPEG + b"1", 1.5), cf.Shot(JPEG + b"2", 2.0)]
    pid = int(run.pid.read_text())
    begun = time.monotonic()
    await film.aclose()
    assert time.monotonic() - begun < 5
    with pytest.raises(ProcessLookupError):
        import os

        os.kill(pid, 0)
    args = run.args.read_text().splitlines()
    assert args[args.index("-i") + 1] == "rtsp://user:geheim@10.0.0.5/live" and args[args.index("-rtsp_transport") + 1] == "tcp"
    assert args[args.index("-allowed_media_types") + 1] == "video" and args[args.index("-f") + 1] == "smjpeg" and "-use_wallclock_as_timestamps" not in args
    assert "geheim" not in caplog.text


async def test_an_ffmpeg_that_cannot_give_the_time_still_delivers(hass: HomeAssistant, ffmpeg, monkeypatch) -> None:
    """Ein ffmpeg ohne das Format smjpeg: die Bilder kommen wie bis 2.55.0 ohne Zeit, und es zählt ihre Ankunft. Gefragt wird es nur einmal."""
    fakes = await add_cameras(hass)
    streams(fakes[HALL], monkeypatch)
    run = ffmpeg(part(JPEG + b"1") + part(JPEG + b"2"), timed=False)
    film = cf.async_film(hass, HALL, 1)
    assert [await anext(film), await anext(film)] == [cf.Shot(JPEG + b"1", None), cf.Shot(JPEG + b"2", None)]
    await film.aclose()
    args = run.args.read_text().splitlines()
    assert args[args.index("-f") + 1] == "mpjpeg"
    film = cf.async_film(hass, HALL, 1)
    await anext(film)
    await film.aclose()
    assert run.probes.read_text().split() == ["asked"]


@pytest.mark.parametrize(("source", "options", "asked", "wall"), [
    ("rtsp://10.0.0.5/live", {}, False, False), ("rtsps://10.0.0.5/live", {"rtsp_transport": "udp"}, False, False), ("rtmp://10.0.0.5/live", {}, False, False),
    ("rtsp://10.0.0.5/live", {}, True, True), ("rtsp://10.0.0.5/live", {"use_wallclock_as_timestamps": True}, False, True), ("http://10.0.0.5/video.mjpeg", {}, False, True),
], ids=["rtsp", "rtsps", "rtmp", "vom-rad-verlangt", "in-home-assistant-eingestellt", "http"])
async def test_the_clock_of_the_camera_counts_unless_it_is_no_good(hass: HomeAssistant, ffmpeg, monkeypatch, source, options, asked, wall) -> None:
    """Der Takt liegt auf der Uhr der Kamera. Die Ankunft zählt nur, wenn ihre Uhr nichts taugt, Home Assistant es so eingestellt hat oder ffmpeg die Zeit nur schätzt (HTTP)."""
    fakes = await add_cameras(hass)
    streams(fakes[HALL], monkeypatch, source)
    monkeypatch.setattr(fakes[HALL], "stream_options", options)
    run = ffmpeg(smj((0, JPEG)))
    film = cf.async_film(hass, HALL, 1, wallclock=asked)
    await anext(film)
    await film.aclose()
    args = run.args.read_text().splitlines()
    assert ("-use_wallclock_as_timestamps" in args) is wall and ("-allowed_media_types" in args) is source.startswith("rtsp")


@pytest.mark.parametrize("source", [None, "", "file:///config/secrets.yaml", "concat:/etc/passwd", "-f lavfi", "ffmpeg:rtsp://x", "rtsp://x -y /tmp/x", "webrtc:x", "rtsp://x\n"])
async def test_only_addresses_in_the_network_reach_ffmpeg(hass: HomeAssistant, ffmpeg, monkeypatch, source) -> None:
    fakes = await add_cameras(hass)
    streams(fakes[HALL], monkeypatch, source)
    run = ffmpeg(smj((0, JPEG)))
    with pytest.raises(cf.CameraError) as err:
        await anext(cf.async_film(hass, HALL, 1))
    assert err.value.code == "no_film" and not run.args.exists() and not run.probes.exists()


@pytest.mark.parametrize(("data", "hold", "timed", "code"), [
    (b"", False, False, "failed"), (part(b"<html></html>" + b" " * 20), True, False, "failed"), (b"--ffmpeg\r\nContent-type: image/jpeg\r\n\r\n", True, False, "failed"),
    (b"Content-length: 999999999\r\n\r\n", True, False, "failed"), (b"x" * 100, True, False, "timeout"), (part(JPEG)[:-20], False, False, "failed"),
    (b"", False, True, "failed"), (b"x" * 100, True, True, "failed"), (HEAD, True, True, "timeout"), (HEAD[:30], False, True, "failed"),
    (HEAD.replace(b"_TXT", b"_XXX"), True, True, "failed"), (HEAD + b"oops" + bytes(8) + b"x" * 20, True, True, "failed"),
    (HEAD + b"vidD" + bytes(4) + (999999999).to_bytes(4, "big") + b"x" * 20, True, True, "failed"), (HEAD + b"vidD" + bytes(8) + b"x" * 20, True, True, "failed"),
    (smj((0, b"<html></html>" + b" " * 20)), True, True, "failed"), (smj((0, JPEG))[:-20], False, True, "failed"),
], ids=["nichts", "text", "ohne-laenge", "zu-gross", "stockt", "abgebrochen", "zeit-nichts", "zeit-kein-kopf", "zeit-stockt", "zeit-kopf-abgebrochen", "zeit-fremder-kopf",
        "zeit-fremdes-stueck", "zeit-zu-gross", "zeit-leer", "zeit-text", "zeit-abgebrochen"])
async def test_a_film_that_ends_stalls_or_is_no_image(hass: HomeAssistant, ffmpeg, monkeypatch, data, hold, timed, code) -> None:
    fakes = await add_cameras(hass)
    streams(fakes[HALL], monkeypatch)
    ffmpeg(data, hold, timed)
    monkeypatch.setattr(cf, "CAMERA_FILM_START", 1)
    with pytest.raises(cf.CameraError) as err:
        await anext(cf.async_film(hass, HALL, 1))
    assert err.value.code == code


async def test_a_running_film_that_stalls_ends_soon(hass: HomeAssistant, ffmpeg, monkeypatch) -> None:
    """Nach dem ersten Bild wartet der Film nicht mehr so lange wie auf die Verbindung: ein abgerissener Strom fällt nach Sekunden auf."""
    fakes = await add_cameras(hass)
    streams(fakes[HALL], monkeypatch)
    ffmpeg(smj((0, JPEG)))
    monkeypatch.setattr(cf, "CAMERA_FILM_STALL", 0.2)
    film = cf.async_film(hass, HALL, 0.05)
    await anext(film)
    begun = time.monotonic()
    with pytest.raises(cf.CameraError) as err:
        await anext(film)
    assert err.value.code == "timeout" and time.monotonic() - begun < 2
    # Bei einem langsamen Takt sind es drei Takte: sonst gälte jede Pause zwischen zwei Bildern als Abriss
    monkeypatch.setattr(cf, "CAMERA_FILM_STALL", 0.01)
    film = cf.async_film(hass, HALL, 0.2)
    await anext(film)
    begun = time.monotonic()
    with pytest.raises(cf.CameraError):
        await anext(film)
    assert time.monotonic() - begun >= 0.55


async def test_the_time_in_the_film_runs_on_after_49_days() -> None:
    """Die Zeit im Format smjpeg sind 32 Bit Millisekunden. PastVision läuft länger: nach dem Überlauf zählt sie weiter."""
    out = asyncio.StreamReader()
    turn = 2**32
    out.feed_data(smj((turn - 500, JPEG), (turn, JPEG), (turn + 500, JPEG), (turn + 400, JPEG)))
    reader = cf._Reader(out, True)
    # Ein kleiner Schritt zurück (das letzte Bild) ist kein Überlauf
    assert [(await reader.shot()).at for _ in range(4)] == [(turn - 500) / 1000, turn / 1000, (turn + 500) / 1000, (turn + 400) / 1000]


async def test_without_ffmpeg_or_address_there_is_no_film(hass: HomeAssistant, monkeypatch) -> None:
    fakes = await add_cameras(hass)
    streams(fakes[HALL], monkeypatch)
    hass.data["ffmpeg"] = SimpleNamespace(binary="/gibt/es/nicht")
    with pytest.raises(cf.CameraError) as err:
        await anext(cf.async_film(hass, HALL, 1))
    assert err.value.code == "no_film"

    async def broken():
        raise ValueError("kaputt")

    monkeypatch.setattr(fakes[HALL], "stream_source", broken, raising=False)
    with pytest.raises(cf.CameraError) as err:
        await anext(cf.async_film(hass, HALL, 1))
    assert err.value.code == "failed"


def option(command: list[str], name: str) -> str:
    return command[command.index(name) + 1]


def test_the_command_takes_only_known_transports() -> None:
    assert option(cf.film_command("ffmpeg", "rtsp://x", "udp", 1), "-rtsp_transport") == "udp"
    unknown = cf.film_command("ffmpeg", "rtsp://x", "-y", 1)
    assert option(unknown, "-rtsp_transport") == "tcp" and "-y" not in unknown
    assert option(unknown, "-allowed_media_types") == "video"  # nur das Bild: ohne Ton springt die Zeit im Strom nicht beim Abgleich mit ihm
    http = cf.film_command("ffmpeg", "http://x", None, 1)
    assert "-rtsp_transport" not in http and "-allowed_media_types" not in http  # andere Ströme kennen diese Angaben nicht, ffmpeg bräche ab
    assert [option(cf.film_command("ffmpeg", "http://x", None, 1, q), "-q:v") for q in (5, 9)] == ["5", "9"]


def test_the_command_picks_on_a_fixed_grid_of_the_camera_clock() -> None:
    """
    Je Rasterfeld das erste Bild, auf der Zeit im Strom: kein Fehler summiert sich (bis 2.55.0: "95 % des Takts nach dem letzten", eine Kamera mit 15 Bildern
    pro Sekunde ergab 0,533 statt 0,5 s). Läuft die Zeit im Strom zurück, geht es sofort weiter.
    """
    command = cf.film_command("ffmpeg", "rtsp://x", "tcp", 0.5)
    assert option(command, "-vf").startswith("select='isnan(prev_selected_t)+gt(floor(t/0.500),floor(prev_selected_t/0.500))+lt(t,prev_selected_t)',scale=")
    assert option(cf.film_command("ffmpeg", "rtsp://x", "tcp", 10), "-vf").startswith("select='isnan(prev_selected_t)+gt(floor(t/10.000),floor(prev_selected_t/10.000))+")
    assert "-use_wallclock_as_timestamps" not in command and option(command, "-f") == "smjpeg" and option(command, "-fps_mode") == "passthrough"
    wall = cf.film_command("ffmpeg", "rtsp://x", "tcp", 0.5, wallclock=True)
    assert wall.index("-use_wallclock_as_timestamps") < wall.index("-i") and option(wall, "-use_wallclock_as_timestamps") == "1"
    assert option(cf.film_command("ffmpeg", "rtsp://x", "tcp", 0.5, timed=False), "-f") == "mpjpeg"


async def film_of(vision: PastVision, monkeypatch, *answers) -> list:
    """Den Film nachbauen: je Verbindung eine Liste von Bildern (Bytes oder `Shot`), danach der Fehler; "stay": er liefert weiter."""
    calls: list = []
    left = list(answers)

    async def film(_hass, entity_id, every, _quality, _wallclock=False):
        calls.append((entity_id, every))
        frames, error = left.pop(0) if left else ([], "failed")
        for data in frames:
            yield data if isinstance(data, cf.Shot) else cf.Shot(data, None)
            await asyncio.sleep(0.01)
        if error == "stay":
            while True:
                await asyncio.sleep(0.01)
                yield cf.Shot(JPEG, None)
        raise cf.CameraError(error)

    monkeypatch.setattr(pv, "async_film", film)
    return calls


def gaps_of(vision: PastVision, entity_id: str = HALL) -> list[float]:
    return [(b.when - a.when).total_seconds() for a, b in pairwise(vision.since(entity_id, EPOCH))]


async def test_slow_single_images_become_a_film(hass: HomeAssistant, monkeypatch) -> None:
    vision, fakes = await vision_of(hass)
    calls = await film_of(vision, monkeypatch, ([], "stay"))
    still = pv.async_still

    async def slow(*args):
        await asyncio.sleep(0.02)
        return await still(*args)

    monkeypatch.setattr(pv, "async_still", slow)
    vision.want("a", HALL, 0.01, keep=5)
    await run_for(0.3)
    # Zwei langsame, dann der Film; bis er sein erstes Bild bringt, war höchstens noch ein einzelnes unterwegs
    assert calls == [(HALL, 0.01)] and fakes[HALL].calls in (2, 3) and len(vision.since(HALL, EPOCH)) > 5
    # Braucht jemand den Film schneller, verbindet er sich neu; langsamer nie (die Verbindung bleibt)
    vision.want("b", HALL, 5)
    await run_for(0.05)
    assert len(calls) == 1
    vision.want("b", HALL, 0.005)
    await run_for(0.05)
    assert calls[1] == (HALL, 0.005)


async def test_a_camera_from_the_stream_starts_with_the_film(hass: HomeAssistant, monkeypatch) -> None:
    vision, fakes = await vision_of(hass)
    monkeypatch.setattr(type(fakes[HALL]), "use_stream_for_stills", True)
    calls = await film_of(vision, monkeypatch, ([JPEG], "stay"))
    vision.want("a", HALL, 0.02, keep=5)
    await run_for(0.1)
    assert len(calls) == 1 and fakes[HALL].calls == 0 and vision.turning(HALL)
    vision.release("a")
    await run_for(0.2)
    assert vision.wheels == {}  # niemand braucht ihn mehr: der Film endet


async def test_a_failing_film_alternates_with_single_images_and_pauses(hass: HomeAssistant, monkeypatch) -> None:
    vision, fakes = await vision_of(hass)
    monkeypatch.setattr(pv, "stills_from_stream", lambda *_args: True)
    calls = await film_of(vision, monkeypatch)
    vision.want("a", HALL, 0.01, urgent=True)
    await run_for(0.3)
    assert len(calls) == pv.FILM_TRIES and fakes[HALL].calls > 5 and vision.turning(HALL)
    calls = await film_of(vision, monkeypatch, ([], "no_film"))
    vision.wheels[HALL].no_film_until = 0
    await run_for(0.1)
    assert len(calls) == 1 and vision.turning(HALL)  # diese Kamera hat keinen: gleich weiter mit einzelnen


async def test_a_film_of_a_camera_switched_off_ends(hass: HomeAssistant, monkeypatch) -> None:
    vision, fakes = await vision_of(hass)
    monkeypatch.setattr(pv, "stills_from_stream", lambda *_args: True)
    calls = await film_of(vision, monkeypatch, ([], "stay"), ([], "stay"))
    vision.want("a", HALL, 0.01)
    await run_for(0.05)
    fakes[HALL]._attr_is_on = False
    monkeypatch.setattr(pv, "CAMERA_OFF_RETRY", 5)
    await run_for(0.1)
    assert not vision.turning(HALL) and len(calls) == 1


# ----- Sauberer Takt (2.56.0, Meldung des Nutzers 2027-01-02: "Irgendwie werden nicht sauber alle 0,5 Sekunden Bilder erfasst") -----


async def test_the_time_of_an_image_is_when_it_was_taken_not_when_it_arrived(hass: HomeAssistant, monkeypatch) -> None:
    """
    Eine Kamera im WLAN liefert in Schüben: drei Bilder, im Abstand von 0,15 s aufgenommen, kommen zusammen an. Im Rad liegen sie 0,15 s auseinander, und keines
    trägt die Zeit seiner Ankunft (bis 2.55.0 lägen sie eine Millisekunde auseinander, 0,45 s nach dem ersten).
    """
    vision, _fakes = await vision_of(hass)
    monkeypatch.setattr(pv, "stills_from_stream", lambda *_args: True)
    arrived: list = []

    async def film(*_args):
        yield cf.Shot(JPEG + b"0", 100.0)  # kommt sofort an: an ihm zeigt sich die kürzeste Laufzeit
        await asyncio.sleep(0.45)
        arrived.append(dt_util.utcnow())
        for number in (1, 2, 3):
            yield cf.Shot(JPEG + bytes([number]), 100.0 + 0.15 * number)
        await asyncio.sleep(5)

    monkeypatch.setattr(pv, "async_film", film)
    vision.want("a", HALL, 0.15, keep=5)
    await run_for(0.5, lambda: len(vision.since(HALL, EPOCH)) == 4)
    frames = vision.since(HALL, EPOCH)
    assert [f.data[-1:] for f in frames] == [b"0", b"\x01", b"\x02", b"\x03"]
    assert gaps_of(vision) == pytest.approx([0.15, 0.15, 0.15], abs=0.03)
    assert (arrived[0] - frames[1].when).total_seconds() == pytest.approx(0.3, abs=0.05) and frames[-1].when <= dt_util.utcnow()
    vision.release("a")
    await run_for(0.2)


async def test_an_older_image_never_follows_a_newer_one(hass: HomeAssistant) -> None:
    """Am Übergang zweier Verbindungen bringt die neue noch ein Bild von früher: es kommt nie hinter das neuere ins Rad, und keines liegt in der Zukunft."""
    vision, _fakes = await vision_of(hass)
    wheel = vision.wheels[HALL] = pv._Wheel(HALL, wants={"a": pv.Want(0.5, 3600, False)})
    now = dt_util.utcnow()
    vision._add(wheel, JPEG + b"1", now - timedelta(seconds=1))
    vision._add(wheel, JPEG + b"2", now - timedelta(seconds=2))
    vision._add(wheel, JPEG + b"3", now - timedelta(seconds=0.5))
    assert [f.data[-1:] for f in wheel.frames] == [b"1", b"3"] and wheel.ok
    assert [f.when for f in wheel.frames] == [now - timedelta(seconds=1), now - timedelta(seconds=0.5)]
    vision._add(wheel, JPEG + b"4", now + timedelta(seconds=30))
    assert wheel.frames[-1].data[-1:] == b"4" and wheel.frames[-1].when <= dt_util.utcnow()
    # Ein einzelnes Bild (ohne Zeit) ist immer von jetzt
    vision._add(wheel, JPEG + b"5")
    assert wheel.frames[-1].data[-1:] == b"5"
    # Die Uhr des Rechners wurde zurückgestellt: das Rad bleibt nicht stehen, die Zeit in ihm läuft trotzdem nie zurück
    vision._add(wheel, JPEG + b"6", now - timedelta(minutes=10))
    times = [f.when for f in wheel.frames]
    assert wheel.frames[-1].data[-1:] == b"6" and times == sorted(set(times))
    vision.wheels.clear()


async def test_a_new_connection_takes_over_without_a_gap(hass: HomeAssistant, monkeypatch) -> None:
    """
    Der Film braucht eine neue Verbindung (hier: jemand braucht ihn schneller; ebenso bei anderer Kompression): die alte liefert weiter, bis die neue ihr erstes
    Bild bringt. Bis 2.55.0 endete die alte zuerst, und es fehlten die Sekunden, die eine Kamera zum Verbinden braucht.
    """
    vision, _fakes = await vision_of(hass)
    monkeypatch.setattr(pv, "stills_from_stream", lambda *_args: True)
    log: list = []

    async def film(_hass, _entity_id, every, _quality, _wallclock=False):
        me = sum(1 for entry in log if entry[0] == "open")
        log.append(("open", me, every))
        try:
            if me:
                await asyncio.sleep(0.2)  # so lange braucht die zweite Verbindung bis zu ihrem ersten Bild
            while True:
                log.append(("shot", me))
                yield cf.Shot(JPEG + bytes([me]), None)
                await asyncio.sleep(0.01)
        finally:
            log.append(("closed", me))

    monkeypatch.setattr(pv, "async_film", film)
    vision.want("a", HALL, 0.05, keep=5)
    await run_for(0.1)
    vision.want("b", HALL, 0.02)
    await run_for(0.45, lambda: ("closed", 0) in log)
    assert [entry[2] for entry in log if entry[0] == "open"] == [0.05, 0.02]
    assert log.index(("closed", 0)) > log.index(("shot", 1))  # erst mit dem ersten Bild der neuen endet die alte
    assert max(gaps_of(vision)) < 0.1 and vision.since(HALL, EPOCH)[-1].data[-1] == 1 and HALL not in vision.solo
    vision.release("a")
    vision.release("b")
    await run_for(0.2)
    assert ("closed", 1) in log  # niemand braucht ihn mehr: auch die neue endet


async def test_a_camera_that_takes_only_one_connection_starts_again(hass: HomeAssistant, monkeypatch) -> None:
    """Manche Kamera nimmt keine zweite Verbindung an: die erste bleibt, und der Film beginnt neu wie bis 2.55.0. Eine Weile versucht er es dann gar nicht mehr."""
    vision, _fakes = await vision_of(hass)
    monkeypatch.setattr(pv, "stills_from_stream", lambda *_args: True)
    calls = await film_of(vision, monkeypatch, ([], "stay"), ([], "failed"), ([], "stay"), ([], "stay"))
    vision.want("a", HALL, 0.05, keep=5)
    await run_for(0.1)
    vision.want("b", HALL, 0.02)
    await run_for(0.2, lambda: len(calls) == 3)
    assert [every for _entity_id, every in calls] == [0.05, 0.02, 0.02] and HALL in vision.solo and vision.turning(HALL)
    vision.want("c", HALL, 0.01)
    await run_for(0.2, lambda: len(calls) == 4)
    assert [every for _entity_id, every in calls][3:] == [0.01] and vision.turning(HALL)
    vision.release("a")
    vision.release("b")
    vision.release("c")
    await run_for(0.2)


async def test_a_camera_whose_clock_is_off_counts_the_arrival(hass: HomeAssistant, monkeypatch) -> None:
    """Die Uhr dieser Kamera läuft zwanzigmal zu schnell: nach kurzer Messung verbindet sich der Film neu, und es zählt die Ankunft bei ffmpeg."""
    vision, _fakes = await vision_of(hass)
    monkeypatch.setattr(pv, "stills_from_stream", lambda *_args: True)
    asked: list[bool] = []

    async def film(_hass, _entity_id, _every, _quality, wallclock=False):
        asked.append(wallclock)
        at = 0.0
        while True:
            yield cf.Shot(JPEG, at)
            at += 0.005 if wallclock else 0.1
            await asyncio.sleep(0.005)

    monkeypatch.setattr(pv, "async_film", film)
    vision.want("a", HALL, 0.01, keep=1)
    await run_for(1.0, lambda: len(asked) > 1)
    await run_for(0.3)
    assert asked == [False, True] and vision.wallclock == {HALL} and vision.turning(HALL)
    vision.release("a")
    await run_for(0.2)


async def test_the_wheel_says_when_the_machine_cannot_keep_up(hass: HomeAssistant, monkeypatch) -> None:
    """Kommen die Bilder des Films immer später (der Rechner dekodiert zu langsam), sagt das Rad es; mit einzelnen Bildern gilt es nie."""
    vision, _fakes = await vision_of(hass)
    monkeypatch.setattr(pv, "stills_from_stream", lambda *_args: True)
    monkeypatch.setattr(cc, "BEHIND", 0.1)
    slow = [True]

    async def film(*_args):
        at = 0.0
        while True:
            yield cf.Shot(JPEG, at)
            at += 0.002 if slow[0] else 0.2  # die Zeit im Strom rückt langsamer vor als die echte, danach holt sie auf
            await asyncio.sleep(0.01)

    monkeypatch.setattr(pv, "async_film", film)
    assert not vision.behind(HALL)
    vision.want("a", HALL, 0.01, keep=5)
    await run_for(0.4, lambda: vision.behind(HALL))
    assert vision.behind(HALL) and HALL not in vision.wallclock
    slow[0] = False
    await run_for(0.4, lambda: not vision.behind(HALL))
    assert not vision.behind(HALL)
    vision.release("a")
    await run_for(0.2)
    assert not vision.behind(HALL)


async def test_single_images_are_due_on_a_fixed_grid(hass: HomeAssistant, monkeypatch) -> None:
    """
    Ein Bild, das länger braucht als der Takt, verschiebt die folgenden nicht: das nächste kommt sofort, danach gilt wieder das Raster (bis 2.55.0 war jedes
    "einen Takt nach dem letzten" fällig, und jede Verspätung blieb). Braucht eines mehrere Takte, lässt das Rad Rasterfelder aus, statt alle nachzuholen.
    """
    vision, _fakes = await vision_of(hass)
    monkeypatch.setattr(pv, "SLOW_STILLS", 99)
    every = 0.2
    took = [1.3 * every, 0, 0, 2.6 * every]
    begun: list[float] = []

    async def still(*_args):
        begun.append(time.monotonic())
        await asyncio.sleep(took.pop(0) if took else 0)
        return JPEG + bytes([len(begun)])

    monkeypatch.setattr(pv, "async_still", still)
    vision.want("a", HALL, every, keep=60)
    await run_for(7.3 * every, lambda: len(begun) >= 6)
    assert [(at - begun[0]) / every for at in begun[:6]] == pytest.approx([0, 1.3, 2, 3, 6, 7], abs=0.3)
    vision.release("a")
    await run_for(0.1)


async def test_a_faster_pace_applies_even_when_asked_during_an_image(hass: HomeAssistant, monkeypatch) -> None:
    """
    Jemand braucht die Bilder schneller (das Live-Bild öffnet sich, eine zweite Anlage kommt dazu), während gerade ein Bild unterwegs ist: sein Takt gilt gleich
    danach. In 2.56.0 schlief das Rad zuerst die Pause des alten, langsamen Takts aus (in der CI fiel es auf: ein Bild statt vieler).
    """
    vision, _fakes = await vision_of(hass)
    gate = asyncio.Event()
    still = pv.async_still
    begun: list[float] = []

    async def held(*args):
        begun.append(time.monotonic())
        if len(begun) == 1:
            await gate.wait()
        return await still(*args)

    monkeypatch.setattr(pv, "async_still", held)
    vision.want("a", HALL, 5, keep=30)
    await run_for(0.05, lambda: len(begun) == 1)
    vision.want("b", HALL, 0.02)
    gate.set()
    await run_for(0.5)
    assert len(begun) > 5
    vision.release("a")
    vision.release("b")
    await run_for(0.1)


def test_when_single_images_count_as_uneven() -> None:
    def ragged(every: float, *gaps: float) -> bool:
        return PastVision._ragged(pv.deque(accumulate([0.0, *gaps])), every)

    assert not ragged(0.5, *[0.5] * 8)
    assert not ragged(0.5, 0.45, 0.55, 0.6, 0.4, 0.5, 0.5, 0.52, 0.48)  # kleine Schwankungen sieht niemand
    assert ragged(0.5, 0.2, 0.8, 0.2, 0.8, 0.5, 0.5, 0.5, 0.5)  # einmal schnell, einmal langsam: keines zweimal hintereinander zu langsam, aber kein sauberer Takt
    assert not ragged(0.5, 0.2, 0.8, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5)  # ein Ausreisser macht noch keinen Film
    assert ragged(0.5, *[0.6] * 8) and not ragged(0.5, *[0.54] * 8)  # im Mittel zu langsam
    assert not ragged(0.5, *[0.9] * 7)  # erst messen
    assert ragged(10, 10, 14, 10, 14, 6, 14, 10, 10) and not ragged(10, 10.1, 9.9, 11, 9, 10, 10, 10, 10)


async def test_uneven_single_images_become_a_film(hass: HomeAssistant, monkeypatch) -> None:
    """Keines ist zweimal hintereinander zu langsam (`SLOW_STILLS`), aber die Abstände schwanken: nur eine dauernde Verbindung gibt einen sauberen Takt."""
    vision, _fakes = await vision_of(hass)
    calls = await film_of(vision, monkeypatch, ([], "stay"))
    monkeypatch.setattr(pv, "STILL_SLACK", 0.0)
    monkeypatch.setattr(pv, "STILL_RAGGED_FOR", 0.3)
    still = pv.async_still
    count, even = 0, False

    async def uneven(*args):
        nonlocal count
        count += 1
        if count % 2 and not even:
            await asyncio.sleep(0.03)
        return await still(*args)

    monkeypatch.setattr(pv, "async_still", uneven)
    vision.want("a", HALL, 0.04, keep=5)
    await run_for(0.2)
    assert not calls and vision.wheels[HALL].ragged_since is None  # noch zu wenig gemessen
    # Ein kurzes Ruckeln reicht nicht (der Film kostet Rechenzeit): danach wieder gleichmässig, und es bleibt bei einzelnen Bildern
    await run_for(0.25, lambda: vision.wheels[HALL].ragged_since is not None)
    assert not calls and vision.wheels[HALL].ragged_since is not None
    even = True
    await run_for(0.5)
    assert not calls and vision.wheels[HALL].ragged_since is None
    # Am Stück unregelmässig: der Film übernimmt
    even = False
    await run_for(0.6, lambda: bool(calls))
    assert calls == [(HALL, 0.04)]
    vision.release("a")
    await run_for(0.2)


async def test_while_home_assistant_starts_nothing_counts_as_uneven(hass: HomeAssistant, monkeypatch) -> None:
    """Beim Start ruckelt alles: würde das zählen, liefe danach für jede Kamera dauernd ein Film."""
    vision, _fakes = await vision_of(hass)
    calls = await film_of(vision, monkeypatch, ([], "stay"))
    monkeypatch.setattr(pv, "STILL_SLACK", 0.0)
    monkeypatch.setattr(pv, "STILL_RAGGED_FOR", 0.0)
    monkeypatch.setattr(hass, "state", CoreState.starting)
    still = pv.async_still
    count = 0

    async def uneven(*args):
        nonlocal count
        count += 1
        if count % 2:
            await asyncio.sleep(0.03)
        return await still(*args)

    monkeypatch.setattr(pv, "async_still", uneven)
    vision.want("a", HALL, 0.04, keep=5)
    await run_for(0.6)
    assert not calls and count > 10
    monkeypatch.setattr(hass, "state", CoreState.running)
    await run_for(0.3, lambda: bool(calls))
    assert calls == [(HALL, 0.04)]
    vision.release("a")
    await run_for(0.2)


async def test_single_images_continue_until_the_film_delivers(hass: HomeAssistant, monkeypatch) -> None:
    """Der Film braucht Sekunden, bis er verbunden ist. Kamen bisher einzelne Bilder, kommen sie so lange weiter: kein Loch beim Wechsel."""
    vision, fakes = await vision_of(hass)

    async def film(*_args):
        await asyncio.sleep(0.25)
        while True:
            yield cf.Shot(JPEG + b"F", None)
            await asyncio.sleep(0.02)

    monkeypatch.setattr(pv, "async_film", film)
    vision.want("a", HALL, 0.02, keep=5)
    await run_for(0.08)
    before = fakes[HALL].calls
    vision.wheels[HALL].filmed = True  # der Film ist an der Reihe
    await run_for(0.2)
    assert fakes[HALL].calls - before >= 5 and not vision.since(HALL, EPOCH)[-1].data.endswith(b"F")
    await run_for(0.15, lambda: vision.since(HALL, EPOCH)[-1].data.endswith(b"F"))
    after = fakes[HALL].calls
    await run_for(0.15)
    assert fakes[HALL].calls - after <= 1 and vision.since(HALL, EPOCH)[-1].data.endswith(b"F")  # danach nur noch der Film
    assert max(gaps_of(vision)) < 0.1
    vision.release("a")
    await run_for(0.2)


@pytest.mark.parametrize(("healthy", "connections"), [(0.05, 3), (60, 1)], ids=["lief-lange", "riss-gleich-ab"])
async def test_a_film_that_ran_well_reconnects_at_once(hass: HomeAssistant, monkeypatch, healthy, connections) -> None:
    """Reisst ein Film ab, der lange lief, verbindet er sich sofort neu: jede Sekunde ohne Bild zählt. Riss er gleich wieder ab, wartet das Rad wie bisher."""
    vision, _fakes = await vision_of(hass)
    monkeypatch.setattr(pv, "stills_from_stream", lambda *_args: True)
    monkeypatch.setattr(pv, "CAMERA_FILM_HEALTHY", healthy)
    opened: list[float] = []

    async def film(*_args):
        opened.append(time.monotonic())
        for _ in range(8):
            yield cf.Shot(JPEG, None)
            await asyncio.sleep(0.01)
        raise cf.CameraError("failed")

    monkeypatch.setattr(pv, "async_film", film)
    vision.want("a", HALL, 0.01, keep=5)
    await run_for(0.45)
    assert (len(opened) >= connections) if connections > 1 else (len(opened) == 1)
    vision.release("a")
    await run_for(0.1)


# ----- Im Alarm -----


def times(hass: HomeAssistant, entry, camera: str = "flur") -> list[int]:
    record = entry.runtime_data.recorder.recordings[0]["id"]
    return [s.ms for s in hass.data[DATA_CAMERA_IMAGES].listing(entry.entry_id, record).get(camera, [])]


async def test_an_alarm_begins_with_the_seconds_before_it(hass: HomeAssistant) -> None:
    fakes = await add_cameras(hass)
    entry = await setup_cameras(hass, settings={"past_seconds": 30})
    past(entry)
    await run_for(0.3)
    assert fakes[HALL].calls > 3 and hass.data[DATA_CAMERA_IMAGES].index == {}  # ohne Alarm liegt nichts in der Ablage
    await call(hass, "alarm_arm_away")
    hass.states.async_set(FRONT_DOOR, "on")
    await settle(hass)
    await run_for(0.3)
    for camera in ("flur", "eingang"):
        found = times(hass, entry, camera)
        assert found[0] < -200 and found[-1] > 50 and found == sorted(found) and len([ms for ms in found if ms < 0]) > 3
    # Auf dem Datenträger, und nach einem Neustart noch da
    images = hass.data[DATA_CAMERA_IMAGES]
    again = type(images)(hass)
    await again.async_load()
    assert again.index[entry.entry_id].keys() == images.index[entry.entry_id].keys()
    assert min(s.ms for s in next(iter(again.index[entry.entry_id].values()))["flur"]) == times(hass, entry)[0]


async def test_only_the_chosen_seconds_and_cameras(hass: HomeAssistant) -> None:
    await add_cameras(hass)
    entry = await setup_cameras(hass, cameras=[assign(HALL), assign(ENTRANCE, past=False)], settings={"past_seconds": 30})
    entry.runtime_data.cameras.settings["past_seconds"] = 0.1
    past(entry)
    await run_for(0.4)
    assert ENTRANCE not in entry.runtime_data.cameras.vision.wheels
    await call(hass, "alarm_arm_away")
    hass.states.async_set(FRONT_DOOR, "on")
    await settle(hass)
    await run_for(0.2)
    assert -200 < times(hass, entry)[0] < 0 <= times(hass, entry, "eingang")[0]


async def test_without_the_time_before_images_begin_with_the_alarm(hass: HomeAssistant) -> None:
    """PastVision mit "Vor dem Alarm: nichts" (2.50.0): die Kamera sendet nicht laufend, der Alarm ist trotzdem gespeichert."""
    fakes = await add_cameras(hass)
    entry = await setup_cameras(hass, settings={"past_seconds": 0})
    past(entry)
    await run_for(0.1)
    assert entry.runtime_data.cameras.vision.wheels == {} and fakes[HALL].calls == 0
    await call(hass, "alarm_arm_away")
    hass.states.async_set(FRONT_DOOR, "on")
    await settle(hass)
    await run_for(0.2)
    found = times(hass, entry)
    assert len(found) > 2 and found[0] >= 0


async def test_disarmed_in_time_leaves_nothing_of_the_seconds_before(hass: HomeAssistant) -> None:
    await add_cameras(hass)
    entry = await setup_cameras(hass, settings={"past_seconds": 30}, entry_delay_away=30, entry_sensors=[FRONT_DOOR])
    past(entry)
    await run_for(0.2)
    await call(hass, "alarm_arm_away")
    hass.states.async_set(FRONT_DOOR, "on")
    await settle(hass)
    await run_for(0.1)
    images = hass.data[DATA_CAMERA_IMAGES]
    assert images.count(entry.entry_id, entry.runtime_data.recorder.current["id"]) > 3 and not images.dir.exists()
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert images.index == {} and not images.dir.exists()
    assert entry.runtime_data.cameras.vision.turning(HALL)  # PastVision dreht weiter


async def test_disarmed_in_time_keeps_the_seconds_before_when_asked(hass: HomeAssistant) -> None:
    """Mit "Film behalten, wenn rechtzeitig deaktiviert wird" (2.57.0, Wunsch des Nutzers 2027-01-02) bleibt auch die Zeit davor, genau wie eingestellt."""
    await add_cameras(hass)
    entry = await setup_cameras(hass, settings={"past_seconds": 30, "keep_entry": True}, entry_delay_away=30, entry_sensors=[FRONT_DOOR])
    past(entry)
    await run_for(0.2)
    await call(hass, "alarm_arm_away")
    hass.states.async_set(FRONT_DOOR, "on")
    await settle(hass)
    await run_for(0.1)
    images = hass.data[DATA_CAMERA_IMAGES]
    record = entry.runtime_data.recorder.current["id"]
    assert images.count(entry.entry_id, record) > 3 and not images.dir.exists()
    await call(hass, "alarm_disarm")
    await settle(hass)
    await run_for(0.05, lambda: not images.running)
    found = times(hass, entry)
    assert found[0] < -100 and found == sorted(found) and len([ms for ms in found if ms < 0]) > 3 and len([ms for ms in found if ms >= 0]) > 1
    assert all(s.data is None for s in images.listing(entry.entry_id, record)["flur"]) and images.dir.exists()
    assert entry.runtime_data.cameras.vision.turning(HALL)  # PastVision dreht weiter


async def test_only_while_armed(hass: HomeAssistant) -> None:
    fakes = await add_cameras(hass)
    entry = await setup_cameras(hass, settings={"past_seconds": 30, "past_always": False})
    vision = entry.runtime_data.cameras.vision
    await run_for(0.1)
    assert vision.wheels == {} and fakes[HALL].calls == 0
    await call(hass, "alarm_arm_away")
    await run_for(0.1)
    assert vision.turning(HALL) and entry.runtime_data.cameras.public()[HALL]["past"]
    await call(hass, "alarm_disarm")
    await run_for(0.2)
    assert vision.wheels == {} and not entry.runtime_data.cameras.public()[HALL]["past"]


async def test_the_first_image_of_the_message_is_ready(hass: HomeAssistant) -> None:
    """Die Verbindung steht schon: das Bild geht hinaus, auch wenn die Kamera genau jetzt nicht antwortet."""
    fakes = await add_cameras(hass)
    entry = await setup_cameras(hass, settings={"past_seconds": 30}, push={})
    past(entry)
    await run_for(0.1)
    fakes[HALL].mode = fakes[ENTRANCE].mode = "hang"
    await run_for(0.05)
    engine = entry.runtime_data.cameras
    taken: list = []
    engine._notifier = SimpleNamespace(camera_targets=lambda *_args: ["handy"], send_camera=lambda camera, data, when, *_args, **_more: taken.append((camera, when)) or ["handy"])
    await call(hass, "alarm_arm_away")
    hass.states.async_set(FRONT_DOOR, "on")
    await settle(hass)
    await run_for(0.1)
    assert {camera for camera, _when in taken} == {HALL, ENTRANCE}
    for fake in fakes.values():
        fake.release.set()


async def test_a_reload_keeps_the_wheel_turning(hass: HomeAssistant, monkeypatch) -> None:
    monkeypatch.setattr(pv, "CAMERA_LINGER", 5)
    await add_cameras(hass)
    entry = await setup_cameras(hass, settings={"past_seconds": 30})
    past(entry)
    await run_for(0.1)
    vision = hass.data[DATA_PAST_VISION]
    wheel, oldest = vision.wheels[HALL], vision.since(HALL, EPOCH)[0]
    assert await hass.config_entries.async_reload(entry.entry_id)
    assert hass.data[DATA_PAST_VISION] is vision and vision.wheels[HALL] is wheel and vision.since(HALL, EPOCH)[0] == oldest
    await hass.config_entries.async_unload(entry.entry_id)
    assert not wheel.wants and vision.listeners == {}


async def test_the_panel_learns_when_the_machine_cannot_keep_up(hass: HomeAssistant, monkeypatch) -> None:
    """Der Stand je Kamera nennt den Rückstand: das Live-Fenster sagt dann, warum die Bilder spät und mit Lücken kommen."""
    await add_cameras(hass)
    entry = await setup_cameras(hass)
    engine = entry.runtime_data.cameras
    assert [camera["behind"] for camera in engine.public().values()] == [False, False]
    monkeypatch.setattr(engine.vision, "behind", lambda entity_id: entity_id == HALL)
    assert {entity_id: camera["behind"] for entity_id, camera in engine.public().items()} == {ENTRANCE: False, HALL: True}


def test_four_images_a_second_can_be_chosen() -> None:
    """Wunsch des Nutzers 2027-01-02: "Bau bitte den 4 Bilder pro Sekunde Takt ebenfalls schon ein"."""
    from custom_components.alarmageddon import cameras as cam, schemas
    from custom_components.alarmageddon.const import CAMERA_CHOICES, DEFAULT_CAMERA_SETTINGS

    assert CAMERA_CHOICES["every"][0] == 0.25 and schemas.camera_choice("every", 0.25) == 0.25 and schemas.camera_choice("every", 0.2) is None
    assert cam.settings_of({"camera_settings": {"every": 0.25}})["every"] == 0.25
    assert schemas.valid_camera_settings({**DEFAULT_CAMERA_SETTINGS, "every": 0.25})["every"] == 0.25
    command = cf.film_command("ffmpeg", "rtsp://x", "tcp", 0.25)
    assert "floor(t/0.250)" in command[command.index("-vf") + 1]


async def test_images_of_the_wheel_count_for_the_check(hass: HomeAssistant) -> None:
    """Jedes Bild des Rads sagt "die Kamera liefert"; ein Ausfall kommt nur von der Prüfung, nie vom Rad."""
    fakes = await add_cameras(hass)
    entry = await setup_cameras(hass, settings={"past_seconds": 30})
    past(entry)
    await run_for(0.1)
    engine = entry.runtime_data.cameras
    assert engine.status[HALL]["ok"] and engine.status[HALL]["fails"] == 0
    calls = fakes[HALL].calls
    await engine.async_fetch(HALL)
    assert fakes[HALL].calls <= calls + 1
    fakes[HALL].mode = "none"
    await run_for(0.2)
    assert engine.status[HALL]["fails"] == 0 and engine.problems() == []


# ----- Batterie -----


async def test_a_camera_with_a_battery_starts_without_checks_and_pastvision(hass: HomeAssistant, hass_ws_client) -> None:
    await add_cameras(hass)
    owner = MockConfigEntry(domain="test")
    owner.add_to_hass(hass)
    device = dr.async_get(hass).async_get_or_create(config_entry_id=owner.entry_id, identifiers={("test", "akku")})
    registry = er.async_get(hass)
    camera = registry.async_get_or_create("camera", "test", "akku", suggested_object_id="akku", device_id=device.id).entity_id
    registry.async_get_or_create("sensor", "test", "akku_b", suggested_object_id="akku_batterie", device_id=device.id, original_device_class="battery")
    hass.states.async_set(camera, "idle")
    entry = await setup_cameras(hass, cameras=[])
    client = await hass_ws_client(hass)
    chosen = [{"entity_id": c, "all": True, "sensors": []} for c in (camera, HALL)]
    assert (await ws(client, type=f"{DOMAIN}/save_cameras", entry_id=entry.entry_id, cameras=chosen))["success"]
    assert [(c["check"], c["past"]) for c in entry.options["cameras"]] == [(False, False), (True, True)]
    chosen[0].update(past=True)
    assert (await ws(client, type=f"{DOMAIN}/save_cameras", entry_id=entry.entry_id, cameras=chosen))["success"]
    assert entry.options["cameras"][0]["past"] is True  # die eigene Wahl gilt
    await hass.async_block_till_done()


# ----- Live-Bild -----


async def test_the_live_image(hass: HomeAssistant, hass_client, hass_read_only_access_token, hass_client_no_auth, monkeypatch) -> None:
    fakes = await add_cameras(hass)
    entry = await setup_cameras(hass, cameras=[assign(HALL)])
    vision = entry.runtime_data.cameras.vision
    monkeypatch.setattr(pv, "CAMERA_VIEW_EVERY", 0.02)
    monkeypatch.setattr(pv, "CAMERA_VIEW_KEEP", 0.2)
    admin, viewer, stranger = await hass_client(), await hass_client(hass_read_only_access_token), await hass_client_no_auth()
    url = f"{CAMERA_LIVE_URL}/{HALL}"
    assert (await viewer.get(url)).status == 401 and (await stranger.get(url)).status == 401 and fakes[HALL].calls == 0
    first = await admin.get(url)
    assert first.status == 200 and (await first.read()).startswith(JPEG) and first.headers["Cache-Control"] == "private, no-store"
    when = int(first.headers["X-Image-Time"])
    second = await admin.get(f"{url}?after={when + 1}")
    assert int(second.headers["X-Image-Time"]) > when and vision.turning(HALL)
    await run_for(0.5)
    assert vision.wheels == {}  # niemand sieht mehr zu
    # Eine Kachel der Übersicht: das letzte Bild, ohne dass das Rad dreht
    calls = fakes[HALL].calls
    assert (await admin.get(f"{url}?once=1")).status == 200
    assert vision.wheels == {} and fakes[HALL].calls == calls
    assert (await admin.get(f"{url}?after=x")).status == 400 and (await admin.get(f"{url}?after=nan")).status == 400
    assert (await admin.get(f"{CAMERA_LIVE_URL}/{ENTRANCE}")).status == 404  # gehört zu keiner Anlage
    fakes[HALL]._attr_is_on = False
    off = await admin.get(url)
    assert off.status == 503 and await off.json() == {"error": "off"}
    assert await (await admin.get(f"{url}?once=1")).json() == {"error": "off"}


async def test_a_broken_camera_of_another_integration_never_breaks_the_wheel(hass: HomeAssistant, monkeypatch) -> None:
    """Wirft schon die Abfrage der Entität, gilt die Kamera weder als ausgeschaltet noch als Videostrom: das Bild holt dann Home Assistant."""
    class Broken:
        available = True

        @property
        def is_on(self) -> bool:
            raise RuntimeError("fremder Fehler")

        @property
        def use_stream_for_stills(self) -> bool:
            raise RuntimeError("fremder Fehler")

    monkeypatch.setattr(cf, "camera_entity", lambda hass, entity_id: Broken())
    assert cf.is_off(hass, ENTRANCE) is False
    assert cf.stills_from_stream(hass, ENTRANCE) is False
