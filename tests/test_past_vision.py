"""PastVision (2.48.0): das Rad je Kamera, der Film über ffmpeg, die Sekunden vor dem Alarm und das Live-Bild."""

from __future__ import annotations

import asyncio
from datetime import timedelta
import time
from types import SimpleNamespace

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.alarmageddon import camera_fetch as cf, camera_store as store, past_vision as pv
from custom_components.alarmageddon.const import CAMERA_LIVE_URL, DATA_CAMERA_IMAGES, DATA_PAST_VISION, DOMAIN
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

    async def film(_hass, _entity_id, _every, quality):
        asked.append(quality)
        while True:
            yield JPEG if quality == 5 else JPEG[:20]
            await asyncio.sleep(0.005)

    monkeypatch.setattr(pv, "async_film", film)
    vision.want("a", HALL, 0.01, keep=9.99)
    await run_for(0.3)
    assert len(asked) == 2 and asked[0] == 5 < asked[1] and vision.turning(HALL) and len(vision.since(HALL, EPOCH)) > 10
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
    return b"--ffmpeg\r\nContent-type: image/jpeg\r\nContent-length: %d\r\n\r\n%s\r\n" % (len(data), data)


@pytest.fixture
def ffmpeg(hass: HomeAssistant, tmp_path):
    """Ein nachgebautes ffmpeg: schreibt die vorbereitete Ausgabe und wartet danach (`hold`) oder endet; merkt sich seine Argumente."""
    out, args, script = tmp_path / "out", tmp_path / "args", tmp_path / "ffmpeg"

    def prepare(data: bytes, hold: bool = True) -> SimpleNamespace:
        out.write_bytes(data)
        script.write_text(f'#!/bin/sh\nprintf "%s\\n" "$@" > {args}\necho $$ > {tmp_path}/pid\ncat {out}\n{"exec sleep 30" if hold else "exit 0"}\n')
        script.chmod(0o755)
        hass.data["ffmpeg"] = SimpleNamespace(binary=str(script))
        return SimpleNamespace(args=args, pid=tmp_path / "pid")

    return prepare


def streams(fake, monkeypatch, source="rtsp://user:geheim@10.0.0.5/live") -> None:
    async def stream_source():
        return source

    monkeypatch.setattr(fake, "stream_source", stream_source, raising=False)


async def test_the_film_delivers_images_until_nobody_reads(hass: HomeAssistant, ffmpeg, monkeypatch, caplog) -> None:
    fakes = await add_cameras(hass)
    streams(fakes[HALL], monkeypatch)
    run = ffmpeg(part(JPEG + b"1") + part(JPEG + b"2"))
    film = cf.async_film(hass, HALL, 1)
    assert [await anext(film), await anext(film)] == [JPEG + b"1", JPEG + b"2"]
    pid = int(run.pid.read_text())
    begun = time.monotonic()
    await film.aclose()
    assert time.monotonic() - begun < 5
    with pytest.raises(ProcessLookupError):
        import os

        os.kill(pid, 0)
    args = run.args.read_text().splitlines()
    assert args[args.index("-i") + 1] == "rtsp://user:geheim@10.0.0.5/live" and args[args.index("-rtsp_transport") + 1] == "tcp"
    assert "geheim" not in caplog.text


@pytest.mark.parametrize("source", [None, "", "file:///config/secrets.yaml", "concat:/etc/passwd", "-f lavfi", "ffmpeg:rtsp://x", "rtsp://x -y /tmp/x", "webrtc:x", "rtsp://x\n"])
async def test_only_addresses_in_the_network_reach_ffmpeg(hass: HomeAssistant, ffmpeg, monkeypatch, source) -> None:
    fakes = await add_cameras(hass)
    streams(fakes[HALL], monkeypatch, source)
    run = ffmpeg(part(JPEG))
    with pytest.raises(cf.CameraError) as err:
        await anext(cf.async_film(hass, HALL, 1))
    assert err.value.code == "no_film" and not run.args.exists()


@pytest.mark.parametrize(("data", "hold", "code"), [
    (b"", False, "failed"), (part(b"<html></html>" + b" " * 20), True, "failed"), (b"--ffmpeg\r\nContent-type: image/jpeg\r\n\r\n", True, "failed"),
    (b"Content-length: 999999999\r\n\r\n", True, "failed"), (b"x" * 100, True, "timeout"), (part(JPEG)[:-20], False, "failed"),
], ids=["nichts", "text", "ohne-laenge", "zu-gross", "stockt", "abgebrochen"])
async def test_a_film_that_ends_stalls_or_is_no_image(hass: HomeAssistant, ffmpeg, monkeypatch, data, hold, code) -> None:
    fakes = await add_cameras(hass)
    streams(fakes[HALL], monkeypatch)
    ffmpeg(data, hold)
    monkeypatch.setattr(cf, "CAMERA_FILM_START", 1)
    with pytest.raises(cf.CameraError) as err:
        await anext(cf.async_film(hass, HALL, 1))
    assert err.value.code == code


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


def test_the_command_takes_only_known_transports() -> None:
    assert cf.film_command("ffmpeg", "rtsp://x", "udp", 1)[5:7] == ["-rtsp_transport", "udp"]
    assert cf.film_command("ffmpeg", "rtsp://x", "-y", 1)[5:7] == ["-rtsp_transport", "tcp"]
    assert "-rtsp_transport" not in cf.film_command("ffmpeg", "http://x", None, 1)
    assert [cf.film_command("ffmpeg", "http://x", None, 1, q)[-6] for q in (5, 9)] == ["5", "9"]


async def film_of(vision: PastVision, monkeypatch, *answers) -> list:
    """Den Film nachbauen: je Aufruf eine Liste von Bildern, danach der Fehler."""
    calls: list = []
    left = list(answers)

    async def film(_hass, entity_id, every, _quality):
        calls.append((entity_id, every))
        frames, error = left.pop(0) if left else ([], "failed")
        for data in frames:
            yield data
            await asyncio.sleep(0.01)
        if error == "stay":
            while True:
                await asyncio.sleep(0.01)
                yield JPEG
        raise cf.CameraError(error)

    monkeypatch.setattr(pv, "async_film", film)
    return calls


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
    assert calls == [(HALL, 0.01)] and fakes[HALL].calls == 2 and len(vision.since(HALL, EPOCH)) > 5
    # Braucht jemand den Film schneller, beginnt er neu; langsamer nie (die Verbindung bleibt)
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
