"""Ablage der Kamerabilder (2.48.0): Verzeichnis, Grenzen, Adressen und wer sie öffnen darf."""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path
from types import SimpleNamespace

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from custom_components.alarmageddon import camera_store as cs
from custom_components.alarmageddon.const import CAMERA_IMAGE_URL, CAMERA_LAST_URL, DATA_CAMERA_IMAGES, DOMAIN

from .camera_helpers import ENTRANCE, HALL, JPEG, add_cameras, assign, run_for, setup_cameras
from .test_alarm import call, settle
from .test_security import ws

PNG = b"\x89PNG\r\n\x1a\n" + b"\0" * 40


def record_id(days: int = 0) -> str:
    return (dt_util.utcnow() - timedelta(days=days)).isoformat()


async def store_of(hass: HomeAssistant) -> cs.CameraImages:
    return hass.data[DATA_CAMERA_IMAGES]


@pytest.mark.parametrize(("data", "ext"), [
    (JPEG, "jpg"), (PNG, "png"), (b"RIFF1234WEBP" + b"\0" * 20, "webp"), (b"GIF89a" + b"\0" * 20, "gif"),
    (b"<svg onload=alert(1)>" + b" " * 40, None), (b"\xff\xd8\xff", None), (b"", None), (None, None), ("text" * 10, None),
])
def test_only_real_image_formats_count(data, ext) -> None:
    assert cs.image_ext(data) == ext


def test_a_huge_image_is_refused(monkeypatch) -> None:
    monkeypatch.setattr(cs, "CAMERA_IMAGE_MAX", 32)
    assert cs.image_ext(JPEG) is None


@pytest.mark.parametrize("bad", ["../../etc", "2026-12-01", "", None, 5, "2026", "2026-12-01T10:00:00+00:00/../x", "x" * 200])
def test_only_the_id_of_an_alarm_becomes_a_folder(bad) -> None:
    assert cs.record_key(bad) is None
    assert cs.record_key("2026-12-01T10:00:00.123456+00:00") == "202612011000001234560000"


async def test_restart_reads_the_folder_and_ignores_everything_else(hass: HomeAssistant, tmp_path: Path) -> None:
    await setup_cameras(hass, cameras=[])
    store = await store_of(hass)
    record = record_id()
    for ms in (3000, 0, 12000):
        assert await store.async_add("anlage1", record, HALL, ms, JPEG)
    folder = store.dir / "anlage1" / cs.record_key(record) / "flur"
    (folder / "notiz.txt").write_text("x")
    (folder / "5.jpg").write_bytes(b"")
    (folder / "6.jpg").symlink_to(folder / "0.jpg")
    (store.dir / "anlage1" / "fremd").mkdir()
    (store.dir / "..weg").mkdir()
    (store.dir / "anlage2").symlink_to(store.dir / "anlage1")
    again = cs.CameraImages(hass)
    await again.async_load()
    assert list(again.index) == ["anlage1"]
    assert [s.name for s in again.listing("anlage1", record)["flur"]] == ["0.jpg", "3000.jpg", "12000.jpg"]
    assert again.used("anlage1") == 3 * len(JPEG) and again.usage()["average"] == len(JPEG)
    assert await again.async_read("anlage1", cs.record_key(record), "flur", "3000.jpg") == (JPEG, "image/jpeg")
    # Was nicht im Verzeichnis steht, gibt es nicht, auch wenn die Datei da ist
    assert await again.async_read("anlage1", cs.record_key(record), "flur", "notiz.txt") is None
    assert await again.async_read("anlage1", "..", "flur", "0.jpg") is None
    (folder / "0.jpg").unlink()
    assert await again.async_read("anlage1", cs.record_key(record), "flur", "0.jpg") is None
    (folder / "notiz.txt").unlink()


@pytest.mark.parametrize(("entry", "record", "camera", "ms", "data"), [
    ("../x", None, HALL, 0, JPEG), ("anlage1", "kein-alarm", HALL, 0, JPEG), ("anlage1", None, "camera.../../x", 0, JPEG),
    ("anlage1", None, HALL, -(10**6), JPEG), ("anlage1", None, HALL, 10**9, JPEG), ("anlage1", None, HALL, 0, b"<html></html>" + b" " * 20),
])
async def test_nothing_else_is_written(hass: HomeAssistant, entry, record, camera, ms, data) -> None:
    await setup_cameras(hass, cameras=[])
    store = await store_of(hass)
    assert not await store.async_add(entry, record or record_id(), camera, ms, data)
    assert not list(store.dir.rglob("*.*")) and store.index == {}


async def test_the_limit_drops_the_oldest_alarm_never_the_running_one(hass: HomeAssistant, monkeypatch) -> None:
    await setup_cameras(hass, cameras=[])
    store = await store_of(hass)
    store.limits["anlage1"] = 3 * len(JPEG)
    old, middle, new = record_id(3), record_id(2), record_id(1)
    store.running.add(("anlage1", cs.record_key(old)))
    other = record_id(4)
    for entry, record in (("anlage2", other), ("anlage1", old), ("anlage1", middle), ("anlage1", new)):
        assert await store.async_add(entry, record, HALL, 0, JPEG)
    latest = record_id()
    assert await store.async_add("anlage1", latest, HALL, 0, JPEG)
    assert store.count("anlage1", middle) == 0  # der älteste, der nicht läuft
    assert store.count("anlage1", old) == store.count("anlage1", new) == 1
    assert store.count("anlage2", other) == 1  # jede Anlage hat ihre eigene Obergrenze (2.49.0)
    # Nur noch laufende: dann kommt kein Bild mehr dazu, statt dass eines verschwindet
    store.running |= {("anlage1", cs.record_key(r)) for r in (new, latest)}
    assert not await store.async_add("anlage1", latest, HALL, 1000, JPEG)
    assert store.count("anlage1", latest) == 1


async def test_films_of_an_entry_delay_give_way_before_those_of_alarms(hass: HomeAssistant) -> None:
    """
    Entscheid des Nutzers 2027-01-02: wird der Platz knapp, fallen zuerst die Filme der Eingangsverzögerungen weg, die nie auslösten (der älteste zuerst), auch
    wenn ein Alarm älter ist. Häufiges Heimkommen verdrängt so nie den Film eines echten Alarms, solange es noch einen anderen gibt.
    """
    await setup_cameras(hass, cameras=[])
    store = await store_of(hass)
    store.limits["anlage1"] = 3 * len(JPEG)
    old_alarm, home_early, home_late = record_id(5), record_id(2), record_id(1)
    for record in (old_alarm, home_early, home_late):
        assert await store.async_add("anlage1", record, HALL, 0, JPEG)
    store.entry_only |= {("anlage1", cs.record_key(record)) for record in (home_early, home_late)}
    assert await store.async_add("anlage1", record_id(), HALL, 0, JPEG)
    assert [store.count("anlage1", record) for record in (old_alarm, home_early, home_late)] == [1, 0, 1]
    assert store.entry_only == {("anlage1", cs.record_key(home_late))}  # was weg ist, steht auch nicht mehr in der Liste
    assert await store.async_add("anlage1", record_id(), HALL, 0, JPEG)
    assert [store.count("anlage1", record) for record in (old_alarm, home_late)] == [1, 0]
    # Erst wenn keine mehr da ist, macht der älteste Alarm Platz
    assert await store.async_add("anlage1", record_id(), HALL, 0, JPEG)
    assert store.count("anlage1", old_alarm) == 0


async def test_a_smaller_limit_counts_at_once(hass: HomeAssistant) -> None:
    """Der Nutzer stellt weniger Speicherplatz ein (2.49.0): beim Laden gehen die ältesten Alarme, nicht erst beim nächsten Alarm."""
    await setup_cameras(hass, cameras=[])
    store = await store_of(hass)
    records = [record_id(n) for n in (3, 2, 1)]
    for record in records:
        assert await store.async_add("anlage1", record, HALL, 0, JPEG)
    store.limits["anlage1"] = 2 * len(JPEG)
    store.async_prune("anlage1", set(records), 365, dt_util.utcnow())
    await hass.async_block_till_done()
    assert [store.count("anlage1", r) for r in records] == [0, 1, 1] and store.used("anlage1") == 2 * len(JPEG)


async def test_on_a_full_disk_the_oldest_alarms_give_way(hass: HomeAssistant, monkeypatch, caplog) -> None:
    """
    Fehlt freier Platz (2.49.0), zählt der Alarm von jetzt mehr als der älteste. Reicht auch alles Alte nicht, füllt etwas anderes den Datenträger: dann bleiben
    die alten Bilder, statt dass beide verloren gehen.
    """
    await setup_cameras(hass, cameras=[])
    store = await store_of(hass)
    old, middle, running, now = record_id(3), record_id(2), record_id(4), record_id()
    store.running.add(("anlage1", cs.record_key(running)))
    for record in (running, old, middle):
        assert await store.async_add("anlage1", record, HALL, 0, JPEG)
    size = len(JPEG)
    spare = 0  # so viel fehlt, ohne etwas zu löschen

    def usage(_path) -> SimpleNamespace:
        on_disk = len(list(store.dir.rglob("*.jpg"))) * size
        return SimpleNamespace(free=cs.CAMERA_FREE_MIN + 3 * size - on_disk - spare)

    monkeypatch.setattr(cs.shutil, "disk_usage", usage)
    spare = size
    assert await store.async_add("anlage1", now, HALL, 0, JPEG)
    assert [store.count("anlage1", r) for r in (running, old, middle, now)] == [1, 0, 1, 1]
    spare = 50 * size
    assert not await store.async_add("anlage1", now, HALL, 1000, JPEG)
    assert [store.count("anlage1", r) for r in (running, middle, now)] == [1, 1, 1] and "too little free space" in caplog.text


async def test_a_full_disk_keeps_its_reserve(hass: HomeAssistant, monkeypatch, caplog) -> None:
    await setup_cameras(hass, cameras=[])
    store = await store_of(hass)
    monkeypatch.setattr(cs, "CAMERA_FREE_MIN", 2**62)
    for _ in range(2):
        assert not await store.async_add("anlage1", record_id(), HALL, 0, JPEG)
    assert caplog.text.count("Camera images of an alarm could not be stored") == 1  # einmal, nicht je Bild


async def test_a_write_error_is_no_image(hass: HomeAssistant, monkeypatch) -> None:
    await setup_cameras(hass, cameras=[])
    store = await store_of(hass)
    monkeypatch.setattr(Path, "write_bytes", lambda *_a: (_ for _ in ()).throw(OSError("voll")))
    assert not await store.async_add("anlage1", record_id(), HALL, 0, JPEG)


async def test_memory_has_its_own_limit(hass: HomeAssistant, monkeypatch) -> None:
    await setup_cameras(hass, cameras=[])
    store = await store_of(hass)
    monkeypatch.setattr(cs, "CAMERA_MEMORY_MAX", len(JPEG))
    monkeypatch.setattr(cs, "ring_total", lambda: len(JPEG))  # was PastVision davor schon hat, findet immer Platz
    record = record_id()
    assert [await store.async_add("anlage1", record, HALL, ms, JPEG, memory=True) for ms in (0, 1, 2)] == [True, True, False]
    assert store.used("anlage1") == 0  # der Speicher zählt nicht als belegter Platz
    assert (await store.async_read("anlage1", cs.record_key(record), "flur", "1.jpg")) == (JPEG, "image/jpeg")


async def test_an_image_written_after_the_deletion_never_stays(hass: HomeAssistant) -> None:
    """Gelöscht, während ein Bild unterwegs war: es kommt nicht zurück, auch nicht aus der Eingangsverzögerung."""
    await setup_cameras(hass, cameras=[])
    store = await store_of(hass)
    record = record_id()
    await store.async_add("anlage1", record, HALL, 0, JPEG, memory=True)
    shots = store.listing("anlage1", record)["flur"]
    store.async_drop("anlage1", cs.record_key(record))
    store.index["anlage1"] = {cs.record_key(record): {"flur": shots}}  # so, wie es ein laufender Schreibvorgang noch in der Hand hält
    await store.async_flush("anlage1", record)
    store.index.clear()
    assert not await store.async_add("anlage1", record, HALL, 1, JPEG)
    assert store._write("anlage1", cs.record_key(record), "flur", "2.jpg", JPEG) == -1
    await run_for(0.05)
    assert not list(store.dir.rglob("*.jpg"))


async def test_images_of_removed_systems_are_cleaned_up(hass: HomeAssistant) -> None:
    """Das tägliche Aufräumen: Bilder einer Anlage, die es nicht mehr gibt, verschwinden, die der anderen bleiben."""
    from custom_components.alarmageddon import _async_cleanup_leftovers

    entry = await setup_cameras(hass, cameras=[])
    store = await store_of(hass)
    record = record_id()
    entry.runtime_data.recorder.recordings = [{"id": record, "start": record, "end": record, "entries": []}]
    for owner in (entry.entry_id, "weg"):
        assert await store.async_add(owner, record, HALL, 0, JPEG)
    await _async_cleanup_leftovers(hass)
    assert list(store.index) == [entry.entry_id]


# ----- Adressen -----


async def _alarm_with_images(hass: HomeAssistant):
    await add_cameras(hass)
    entry = await setup_cameras(hass, cameras=[assign(HALL)])
    await call(hass, "alarm_arm_away")
    hass.states.async_set("binary_sensor.fenster_kueche", "on")
    await settle(hass)
    await run_for()
    return entry, entry.runtime_data.recorder.current["id"]


async def test_images_of_an_alarm_over_websocket_and_http(hass: HomeAssistant, hass_ws_client, hass_client_no_auth) -> None:
    entry, record = await _alarm_with_images(hass)
    ask = {"type": f"{DOMAIN}/recording_images", "entry_id": entry.entry_id, "recording": record}
    remove = {**ask, "type": f"{DOMAIN}/delete_recording_images"}
    client = await hass_ws_client(hass)
    result = (await ws(client, **ask))["result"]["cameras"]
    assert [c["camera"] for c in result] == [HALL] and result[0]["name"] == "Flur"
    assert [i["ms"] for i in result[0]["images"]] == sorted(i["ms"] for i in result[0]["images"]) and len(result[0]["images"]) >= 3
    # Die signierte Adresse genügt dem <img>; ohne Unterschrift kommt nichts
    http = await hass_client_no_auth()
    url = result[0]["images"][0]["url"]
    found = await http.get(url)
    assert found.status == 200 and found.content_type == "image/jpeg" and (await found.read())[:3] == b"\xff\xd8\xff"
    assert found.headers["X-Content-Type-Options"] == "nosniff" and "private" in found.headers["Cache-Control"]
    assert (await http.get(url.partition("?")[0])).status == 401
    assert (await ws(client, **remove))["error"]["code"] == "alarm_running"
    await call(hass, "alarm_disarm")
    rev = entry.runtime_data.recorder.rev_done
    assert (await ws(client, **remove))["success"]
    assert entry.runtime_data.recorder.rev_done > rev and entry.runtime_data.recorder.public()[0]["images"] == 0
    assert (await http.get(url)).status == 404
    assert (await ws(client, **ask))["result"] == {"cameras": []}
    for command in (remove, {**ask, "recording": "../../x"}, {**ask, "recording": "2020-01-01T00:00:00+00:00"}):
        assert (await ws(client, **command))["error"]["code"] == "not_found"


async def test_images_are_for_administrators_only(hass: HomeAssistant, hass_client, hass_read_only_access_token, hass_client_no_auth) -> None:
    entry, record = await _alarm_with_images(hass)
    store = await store_of(hass)
    shot = store.listing(entry.entry_id, record)["flur"][0]
    path = f"{CAMERA_IMAGE_URL}/{entry.entry_id}/{cs.record_key(record)}/flur/{shot.name}"
    admin, viewer = await hass_client(), await hass_client(hass_read_only_access_token)
    assert (await admin.get(path)).status == 200 and (await viewer.get(path)).status == 401
    assert (await admin.get(f"{CAMERA_LAST_URL}/{HALL}")).status == 200 and (await viewer.get(f"{CAMERA_LAST_URL}/{HALL}")).status == 401
    assert (await admin.get(f"{CAMERA_LAST_URL}/camera.fremd")).status == 404
    assert (await admin.get(path.replace(shot.name, "9999999.jpg"))).status == 404
    await call(hass, "alarm_disarm")


async def test_the_image_of_a_message_needs_its_own_address(hass: HomeAssistant, hass_client_no_auth, monkeypatch) -> None:
    """Die Adresse in der Meldung gilt nur für dieses Bild und nur eine Zeit lang; mit ihrer Unterschrift kommt man an kein anderes Bild."""
    entry, record = await _alarm_with_images(hass)
    store = await store_of(hass)
    http = await hass_client_no_auth()
    url = store.push_url(PNG)
    found = await http.get(url)
    assert found.status == 200 and found.content_type == "image/png" and await found.read() == PNG
    path, _, query = url.partition("?")
    assert (await http.get(path)).status == 401
    shot = store.listing(entry.entry_id, record)["flur"][0]
    assert (await http.get(f"{CAMERA_IMAGE_URL}/{entry.entry_id}/{cs.record_key(record)}/flur/{shot.name}?{query}")).status == 401
    assert store.push_url(b"kein Bild" * 5) is None
    monkeypatch.setattr(cs, "CAMERA_PUSH_VALID", -1)
    assert (await http.get(store.push_url(PNG))).status in (401, 404)
    await call(hass, "alarm_disarm")


async def test_old_images_of_messages_leave_the_memory(hass: HomeAssistant, monkeypatch) -> None:
    await setup_cameras(hass, cameras=[])
    store = await store_of(hass)
    monkeypatch.setattr(cs, "CAMERA_PUSH_MAX", 3)
    first = store.push_url(PNG)
    for _ in range(3):
        store.push_url(PNG)
    assert len(store._push) == 3 and store.push_image(first.rpartition("/")[2].partition("?")[0]) is None
    monkeypatch.setattr(cs, "CAMERA_PUSH_VALID", -1)
    store.push_url(PNG)
    late = store.push_url(PNG)
    assert len(store._push) == 3 and store.push_image(late.rpartition("/")[2].partition("?")[0]) is None


async def test_the_last_image_stays_in_memory_for_used_cameras_only(hass: HomeAssistant, monkeypatch) -> None:
    await setup_cameras(hass, cameras=[])
    store = await store_of(hass)
    now = dt_util.utcnow()
    store.note_last(HALL, JPEG, now)
    store.note_last(ENTRANCE, JPEG, now)
    store.note_last(ENTRANCE, b"kein Bild" * 4, now)
    assert store.last(ENTRANCE) == (JPEG, "image/jpeg", now)
    monkeypatch.setattr(cs, "CAMERA_LAST_MAX", 10)
    store.note_last(HALL, PNG, now)
    assert store.last(HALL)[0] == JPEG
    store.forget_last({HALL})
    assert store.last(ENTRANCE) is None and store.last(HALL) is not None
