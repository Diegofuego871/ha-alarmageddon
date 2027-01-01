"""PastVision im Live-Fenster (2.50.0): festhalten, abrufen, freigeben, als Film herunterladen."""

from __future__ import annotations

import asyncio
from datetime import timedelta
import shutil
import subprocess
from types import SimpleNamespace

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import async_fire_time_changed

from custom_components.alarmageddon import camera_hold as ch, past_vision as pv
from custom_components.alarmageddon.const import CAMERA_HELD_KEEP, CAMERA_HELD_URL, CAMERA_LIVE_URL, DATA_CAMERA_HOLDS, DOMAIN
from custom_components.alarmageddon.past_vision import Frame

from .camera_helpers import ENTRANCE, HALL, JPEG, add_cameras, assign, run_for, setup_cameras
from .test_security import ws

START = dt_util.utc_from_timestamp(1_800_000_000)


def frames(*seconds: float, size: int = 4) -> list[Frame]:
    return [Frame(START + timedelta(seconds=s), JPEG + bytes([i % 256]) * size) for i, s in enumerate(seconds)]


@pytest.fixture
async def paused(hass: HomeAssistant, hass_ws_client, hass_client, monkeypatch):
    """Eine Kamera, von der PastVision schon Bilder hat: (Anlage, Verbindung des Panels, Browser)."""
    monkeypatch.setattr(pv, "CAMERA_LINGER", 0.05)
    monkeypatch.setattr(pv, "CAMERA_VIEW_EVERY", 0.02)
    monkeypatch.setattr(pv, "CAMERA_VIEW_KEEP", 0.1)
    await add_cameras(hass)
    entry = await setup_cameras(hass, cameras=[assign(HALL)], settings={"past_seconds": 30})
    engine = entry.runtime_data.cameras
    engine.vision.release(entry.entry_id)
    engine._past()  # im schnellen Takt neu anmelden
    client, browser = await hass_ws_client(hass), await hass_client()
    for _ in range(5):
        assert (await browser.get(f"{CAMERA_LIVE_URL}/{HALL}")).status == 200
        await run_for(0.03)
    yield entry, client, browser
    engine.vision.release(entry.entry_id)
    hass.data[DATA_CAMERA_HOLDS].release()
    await run_for(0.3)


async def test_the_button_takes_what_pastvision_has_right_now(hass: HomeAssistant, paused, hass_client, hass_read_only_access_token, hass_client_no_auth) -> None:
    entry, client, browser = paused
    held = (await ws(client, type=f"{DOMAIN}/hold_camera", camera=HALL))["result"]
    assert held["camera"] == HALL and held["name"] == "Flur" and len(held["images"]) >= 3
    assert held["images"][-1]["ms"] == 0 and [i["ms"] for i in held["images"]] == sorted(i["ms"] for i in held["images"]) and held["images"][0]["ms"] < 0
    vision = entry.runtime_data.cameras.vision
    taken = vision.since(HALL, START - timedelta(days=9999))[-1].when
    await run_for(0.1)
    assert vision.since(HALL, taken)  # es nimmt weiter auf, der Ausschnitt bleibt, wie er war
    vision.release(entry.entry_id)
    await run_for(0.5)
    assert vision.wheels == {}  # und er bleibt, auch wenn das Rad steht
    first = await browser.get(held["images"][0]["url"])
    assert first.status == 200 and (await first.read()).startswith(JPEG) and first.content_type == "image/jpeg"
    # Nur für Administratoren, und nur Nummern, die es gibt
    path = f"{CAMERA_HELD_URL}/{held['hold']}/0"
    viewer, stranger = await hass_client(hass_read_only_access_token), await hass_client_no_auth()
    assert (await viewer.get(path)).status == 401 and (await stranger.get(path)).status == 401 and (await browser.get(path)).status == 200
    for name in ("99999", "-1", "x", "0.jpg", "film.avi"):
        assert (await browser.get(f"{CAMERA_HELD_URL}/{held['hold']}/{name}")).status == 404
    assert (await ws(client, type=f"{DOMAIN}/release_camera", hold=held["hold"]))["success"]
    assert (await browser.get(path)).status == 404 and (await browser.get(held["images"][0]["url"])).status == 404
    assert (await ws(client, type=f"{DOMAIN}/release_camera", hold=held["hold"]))["success"]  # schon weg: kein Fehler


async def test_only_cameras_of_an_alarm_system_with_images(hass: HomeAssistant, paused) -> None:
    entry, client, _browser = paused
    entry.runtime_data.cameras.vision.release(entry.entry_id)
    await run_for(0.5)
    assert (await ws(client, type=f"{DOMAIN}/hold_camera", camera=ENTRANCE))["error"]["code"] == "not_found"
    assert (await ws(client, type=f"{DOMAIN}/hold_camera", camera=HALL))["error"]["code"] == "camera_empty"  # PastVision läuft nicht, es gibt keine


async def test_the_memory_stays_limited(hass: HomeAssistant, paused, monkeypatch) -> None:
    holds = ch.get_holds(hass)
    kept = [holds.hold(HALL, frames(0, 1)) for _ in range(4)]
    assert list(holds.holds) == [h.hold_id for h in kept[1:]]  # höchstens drei, der älteste geht
    size = kept[0].size
    monkeypatch.setattr(ch, "ring_total", lambda: 2 * size)
    last = holds.hold(HALL, frames(0, 1))
    assert list(holds.holds) == [kept[3].hold_id, last.hold_id]
    assert list(holds.holds) != [] and holds.hold(HALL, frames(0, 1, 2, 3, 4)) and len(holds.holds) == 1


async def test_nobody_looks_any_more(hass: HomeAssistant, paused) -> None:
    """Zehn Minuten nach dem letzten Zugriff sind die Bilder weg, auch wenn das Panel sie nie freigab (Handy gesperrt, App geschlossen)."""
    holds = ch.get_holds(hass)
    hold = holds.hold(HALL, frames(0, 1))
    now = dt_util.utcnow()
    async_fire_time_changed(hass, now + timedelta(seconds=CAMERA_HELD_KEEP - 60))
    await hass.async_block_till_done()
    assert holds.holds.get(hold.hold_id) is hold
    async_fire_time_changed(hass, now + timedelta(seconds=CAMERA_HELD_KEEP + 5))
    await hass.async_block_till_done()
    assert holds.holds == {} and holds.get(hold.hold_id) is None


async def test_the_last_alarm_system_takes_the_images_with_it(hass: HomeAssistant, paused) -> None:
    entry, _client, _browser = paused
    holds = ch.get_holds(hass)
    holds.hold(HALL, frames(0, 1))
    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()
    assert holds.holds == {}


# ----- Film -----


def test_the_film_lasts_as_long_as_reality() -> None:
    """Fester Takt, je Schritt das Bild, das da das neueste war: eine Lücke zeigt das Bild davor länger, statt die Zeit zu stauchen."""
    step, images = ch.steps(frames(0, 1, 2, 3, 8, 9, 10))
    assert step == 1 and [i[-1] for i in images] == [0, 1, 2, 3, 3, 3, 3, 3, 4, 5, 6]
    step, images = ch.steps(frames(0, 0.5, 1))
    assert step == 0.5 and [i[-1] for i in images] == [0, 1, 2]
    # Von früher fehlen Bilder (der Speicher war knapp): der Film behält den Takt der dichten letzten Minute, statt überall ruckelig zu sein
    step, images = ch.steps(frames(*range(0, 240, 3), *(240 + n / 2 for n in range(120))))
    assert step == 0.5 and images[-1] != images[-2] != images[-3] and len(images) == 600
    step, images = ch.steps(frames(*(n / 10 for n in range(6000))))  # zehn Minuten, zehn Bilder je Sekunde
    assert len(images) == ch.CLIP_MAX and images[-1] == frames(*(n / 10 for n in range(6000)))[-1].data


@pytest.fixture
def ffmpeg(hass: HomeAssistant, tmp_path):
    """Ein nachgebautes ffmpeg: legt die Zahl der Bytes von der Standardeingabe in die Datei am Ende seiner Argumente."""
    def make(code: int = 0) -> None:
        script = tmp_path / "ffmpeg"
        script.write_text(f'#!/bin/sh\necho "$@" >> {tmp_path}/args\nfor last; do :; done\nwc -c > "$last"\nexit {code}\n')
        script.chmod(0o755)
        hass.data["ffmpeg"] = SimpleNamespace(binary=str(script))
    make()
    return SimpleNamespace(make=make, args=tmp_path / "args")


async def test_the_film_over_the_address(hass: HomeAssistant, paused, ffmpeg) -> None:
    _entry, _client, browser = paused
    hold = ch.get_holds(hass).hold(HALL, frames(0, 1, 2))
    url = f"{CAMERA_HELD_URL}/{hold.hold_id}/{ch.CLIP}"
    # Zwei Tipps zugleich: ein Lauf
    one, two = await asyncio.gather(browser.get(url), browser.get(url))
    assert one.status == two.status == 200 and one.content_type == "video/mp4"
    assert int(await one.read()) == sum(len(f.data) for f in hold.frames) and len(ffmpeg.args.read_text().splitlines()) == 1
    assert not __import__("pathlib").Path(ffmpeg.args.read_text().split()[-1]).parent.exists()  # kein Rest auf dem Datenträger


async def test_a_film_that_fails_is_tried_again(hass: HomeAssistant, paused, ffmpeg) -> None:
    _entry, _client, browser = paused
    hold = ch.get_holds(hass).hold(HALL, frames(0, 1, 2))
    url = f"{CAMERA_HELD_URL}/{hold.hold_id}/{ch.CLIP}"
    ffmpeg.make(code=1)
    failed = await browser.get(url)
    assert failed.status == 503 and await failed.json() == {"error": "no_film"}
    hass.data["ffmpeg"] = SimpleNamespace(binary="/gibt/es/nicht")
    assert (await browser.get(url)).status == 503
    ffmpeg.make()
    assert (await browser.get(url)).status == 200
    single = ch.get_holds(hass).hold(HALL, frames(0))
    assert (await browser.get(f"{CAMERA_HELD_URL}/{single.hold_id}/{ch.CLIP}")).status == 503  # ein Bild ist kein Film


async def test_a_film_never_runs_longer_than_allowed(hass: HomeAssistant, tmp_path, monkeypatch) -> None:
    script = tmp_path / "ffmpeg"
    script.write_text("#!/bin/sh\nexec sleep 30\n")
    script.chmod(0o755)
    monkeypatch.setattr(ch, "CAMERA_CLIP_TIMEOUT", 0.2)
    assert await asyncio.wait_for(ch.async_clip(hass, str(script), frames(0, 1)), 5) is None


@pytest.mark.skipif(shutil.which("ffmpeg") is None or shutil.which("ffprobe") is None, reason="ffmpeg fehlt")
async def test_the_real_ffmpeg_makes_a_film_every_phone_plays(hass: HomeAssistant, tmp_path) -> None:
    images = []
    for number in range(4):
        # Ungerade Kanten und eine andere Grösse mitten im Film: beides kommt vor (Standbild und Videostrom derselben Kamera)
        size = "321x181" if number < 2 else "640x360"
        data = subprocess.run(["ffmpeg", "-loglevel", "quiet", "-f", "lavfi", "-i", f"testsrc=size={size}:rate=1", "-frames:v", "1", "-f", "mjpeg", "-"], capture_output=True, check=True).stdout
        images.append(Frame(START + timedelta(seconds=number), data))
    film = await ch.async_clip(hass, "ffmpeg", images)
    assert film
    target = tmp_path / "film.mp4"
    target.write_bytes(film)
    probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-count_frames", "-show_entries", "stream=codec_name,pix_fmt,width,height,nb_read_frames:format=duration", "-of", "default=nw=1", str(target)],
                           capture_output=True, text=True, check=True).stdout.split()
    assert {"codec_name=h264", "pix_fmt=yuv420p", "width=320", "height=180", "nb_read_frames=4", "duration=4.000000"} <= set(probe)
