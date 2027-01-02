"""Kameras im Alarm (2.48.0): Bilder fürs Protokoll, Bild aufs Handy, und nie hält eine Kamera einen Alarm auf."""

from __future__ import annotations

import asyncio
from datetime import timedelta
import time

import pytest
from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.config_entries import ConfigEntryDisabler
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_mock_service

from custom_components.alarmageddon.camera_fetch import camera_entity
from custom_components.alarmageddon import camera_store, cameras as cam
from custom_components.alarmageddon.const import DATA_CAMERA_IMAGES, DEFAULT_CAMERA_SETTINGS, DOMAIN

from .camera_helpers import ENTRANCE, HALL, JPEG, add_cameras, assign, fast, run_for, send_images, setup_cameras
from .conftest import FRONT_DOOR, MOTION, WINDOW, setup_alarm
from .test_alarm import call, settle, state

PHONE = "notify.mobile_app_handy"


@pytest.fixture
async def phone(hass: HomeAssistant) -> list:
    """Ein Handy als Empfänger der Alarmmeldung."""
    calls = async_mock_service(hass, "notify", "mobile_app_handy")
    from custom_components.alarmageddon.settings import async_get_settings

    settings = await async_get_settings(hass)
    settings.notify["alarm_targets"] = [PHONE]
    return calls


def images(hass: HomeAssistant) -> camera_store.CameraImages:
    return hass.data[DATA_CAMERA_IMAGES]


def shots(hass: HomeAssistant, entry, record_id: str) -> dict[str, int]:
    return {k: len(v) for k, v in images(hass).listing(entry.entry_id, record_id).items()}


def files(hass: HomeAssistant) -> list[str]:
    root = images(hass).dir
    return sorted(str(p.relative_to(root)) for p in root.rglob("*") if p.is_file())


def pictures(calls: list) -> list:
    return [c for c in calls if "image" in c.data["data"]]


async def alarm(hass: HomeAssistant, sensor: str = WINDOW) -> None:
    await call(hass, "alarm_arm_away")
    hass.states.async_set(sensor, "on")
    await settle(hass)


async def test_an_alarm_takes_images_with_the_cameras_of_its_sensors(hass: HomeAssistant, phone) -> None:
    """Fenster offen: nur die Kamera für alle Sensoren; öffnet danach die Haustür, macht auch ihre Kamera mit. Nach dem Deaktivieren keine mehr."""
    fakes = await add_cameras(hass)
    entry = await setup_cameras(hass, push={})
    await alarm(hass)
    await run_for()
    record = entry.runtime_data.recorder.current["id"]
    assert shots(hass, entry, record)["flur"] >= 3 and "eingang" not in shots(hass, entry, record)
    assert fakes[ENTRANCE].calls == 0
    hass.states.async_set(FRONT_DOOR, "on")
    await settle(hass)
    await run_for()
    assert shots(hass, entry, record)["eingang"] >= 3
    await call(hass, "alarm_disarm")
    await run_for(0.05)
    before = shots(hass, entry, record)
    calls = fakes[HALL].calls
    await run_for()
    assert shots(hass, entry, record) == before and fakes[HALL].calls == calls
    # Auf dem Datenträger, je Kamera ein Ordner, und die Aufzeichnung kennt ihre Zahl
    stored = files(hass)
    assert len(stored) == sum(before.values()) and all(f.startswith(f"{entry.entry_id}/{camera_store.record_key(record)}/") for f in stored)
    assert entry.runtime_data.recorder.public()[0]["images"] == sum(before.values())


async def test_the_alarm_message_goes_first_and_the_image_is_silent(hass: HomeAssistant, phone) -> None:
    """Die Alarmmeldung bleibt, wie sie ist (kritisch, sofort); das Bild ist eine eigene Meldung ohne Ton, aber sichtbar, die sich selbst ersetzt."""
    await add_cameras(hass)
    entry = await setup_cameras(hass, push={})
    await alarm(hass)
    assert "image" not in phone[0].data["data"] and phone[0].data["data"]["push"]["sound"]["critical"] == 1
    await run_for(0.3)
    sent = pictures(phone)
    assert len(sent) == 3 and {c.data["data"]["tag"] for c in sent} == {f"alarmageddon_{entry.entry_id}_{HALL}"}
    data = sent[0].data["data"]
    assert sent[0].data["title"] == "Camera Flur" and data["tag"] != phone[0].data["data"]["tag"]
    assert data["push"] == {"sound": "none", "interruption-level": "time-sensitive"} and "ttl" not in data and data["entity_id"] == HALL
    assert data["url"] == data["clickAction"] == "/alarmageddon?view=log" and data["image"].startswith("/api/alarmageddon/camera_push/")
    # Ein Eintrag je Meldung, nie die Adresse
    notes = [e for e in entry.runtime_data.recorder.current["entries"] if e["kind"] == "camera"]
    assert [(e["camera"], e["name"], e["images"]) for e in notes] == [(HALL, "Flur", 3)]
    assert "authSig" not in str(entry.runtime_data.recorder.current)
    await call(hass, "alarm_disarm")


async def test_one_image_when_chosen_and_none_when_off(hass: HomeAssistant, phone) -> None:
    await add_cameras(hass)
    await setup_cameras(hass, settings={"past": False}, push={"images": 1})
    await alarm(hass)
    await run_for()
    assert len(pictures(phone)) == 1 and files(hass) == []  # ohne Speichern nichts auf dem Datenträger
    await call(hass, "alarm_disarm")


async def test_without_the_action_only_the_log_gets_images(hass: HomeAssistant, phone) -> None:
    await add_cameras(hass)
    await setup_cameras(hass)
    await alarm(hass)
    await run_for()
    assert not pictures(phone) and files(hass)
    await call(hass, "alarm_disarm")


async def test_the_image_goes_to_the_recipients_of_the_push_step(hass: HomeAssistant, phone) -> None:
    """Hat der Ablauf einen eigenen Push-Schritt mit eigenen Empfängern, bekommen genau sie das Bild."""
    other = async_mock_service(hass, "notify", "mobile_app_zweites")
    await add_cameras(hass)
    step = {"type": "notify", "title": "", "message": "", "targets": ["notify.mobile_app_zweites"]}
    await setup_cameras(hass, workflows={"away": [step, send_images(images=1)]})
    await alarm(hass)
    await run_for()
    assert len(pictures(other)) == 1 and not phone
    await call(hass, "alarm_disarm")


async def test_a_manual_alarm_uses_only_cameras_for_all_sensors(hass: HomeAssistant) -> None:
    fakes = await add_cameras(hass)
    await setup_cameras(hass)
    await call(hass, "alarm_trigger")
    await run_for()
    assert fakes[HALL].calls and not fakes[ENTRANCE].calls
    await call(hass, "alarm_disarm")


# ----- Eingangsverzögerung -----


async def test_images_of_the_entry_delay_disappear_when_disarmed_in_time(hass: HomeAssistant, phone) -> None:
    """Wer heimkommt und rechtzeitig deaktiviert, hinterlässt nichts: kein Bild auf dem Datenträger, keines im Speicher, keine Meldung."""
    await add_cameras(hass)
    entry = await setup_cameras(hass, push={}, entry_delay_away=30, entry_sensors=[FRONT_DOOR])
    await alarm(hass, FRONT_DOOR)
    assert state(hass) == AlarmControlPanelState.PENDING
    await run_for()
    record = entry.runtime_data.recorder.current["id"]
    assert shots(hass, entry, record)["eingang"] >= 3
    assert files(hass) == []  # nur im Speicher, auch ein Absturz hinterlässt nichts
    assert not pictures(phone)
    await call(hass, "alarm_disarm")
    await run_for(0.05)
    assert shots(hass, entry, record) == {} and files(hass) == []
    assert entry.runtime_data.recorder.public()[0]["images"] == 0


async def disarmed_in_time(hass: HomeAssistant, entry) -> tuple[str, tuple[str, str]]:
    """Die Haustür löst die Eingangsverzögerung aus, danach wird rechtzeitig deaktiviert. Zurück: der Alarm und sein Schlüssel in der Ablage."""
    await alarm(hass, FRONT_DOOR)
    assert state(hass) == AlarmControlPanelState.PENDING
    await run_for()
    record = entry.runtime_data.recorder.current["id"]
    key = (entry.entry_id, camera_store.record_key(record))
    assert shots(hass, entry, record)["eingang"] >= 3 and files(hass) == []  # bis hierher nur im Speicher
    await call(hass, "alarm_disarm")
    await run_for(0.05, lambda: key not in images(hass).running)
    return record, key


async def test_disarmed_in_time_keeps_the_film_when_asked(hass: HomeAssistant, phone) -> None:
    """
    Wunsch des Nutzers 2027-01-02: "bereits bei einem Voralarm … dort möchte ich das PastVision auch schon haben". Mit dem Schalter bleibt der Film einer
    Eingangsverzögerung, auch wenn rechtzeitig deaktiviert wird: auf dem Datenträger, im Protokoll gezählt, und danach kommt kein Bild mehr dazu.
    """
    fakes = await add_cameras(hass)
    entry = await setup_cameras(hass, push={}, settings={"keep_entry": True}, entry_delay_away=30, entry_sensors=[FRONT_DOOR])
    record, key = await disarmed_in_time(hass, entry)
    kept = images(hass).listing(entry.entry_id, record)
    assert kept["eingang"] and all(s.data is None for found in kept.values() for s in found)
    assert len(files(hass)) == sum(len(found) for found in kept.values()) >= 3
    assert entry.runtime_data.recorder.public()[0]["images"] == len(files(hass))
    assert key in images(hass).entry_only and not pictures(phone)
    await run_for(0.05)
    count, calls = len(files(hass)), fakes[ENTRANCE].calls
    await run_for()
    assert len(files(hass)) == count and fakes[ENTRANCE].calls == calls


async def test_without_images_from_the_entry_delay_there_is_nothing_to_keep(hass: HomeAssistant) -> None:
    """Der Schalter gilt "genau wie eingestellt": ohne "Schon ab der Eingangsverzögerung" nimmt dort keine Kamera auf, also bleibt auch nichts."""
    fakes = await add_cameras(hass)
    await setup_cameras(hass, settings={"from_entry": False, "keep_entry": True}, entry_delay_away=30, entry_sensors=[FRONT_DOOR])
    await alarm(hass, FRONT_DOOR)
    await run_for()
    await call(hass, "alarm_disarm")
    await run_for()
    assert files(hass) == [] and images(hass).index == {} and not fakes[ENTRANCE].calls and not images(hass).entry_only


async def test_the_kept_film_is_not_cleared_away_while_it_is_written(hass: HomeAssistant) -> None:
    """
    Die Obergrenze räumt zuerst die Filme der Eingangsverzögerungen weg. Der Film, der gerade auf den Datenträger kommt, gilt so lange als laufend: was Platz
    hat, bleibt, statt dass er sich selbst wegräumt.
    """
    await add_cameras(hass)
    entry = await setup_cameras(hass, settings={"keep_entry": True}, entry_delay_away=30, entry_sensors=[FRONT_DOOR])
    size = len(JPEG) + 4  # ein Bild der nachgebauten Kamera
    images(hass).limits[entry.entry_id] = 3 * size
    _record, key = await disarmed_in_time(hass, entry)
    assert len(files(hass)) == 3 and key in images(hass).entry_only and key not in images(hass).running


async def test_after_a_restart_the_log_tells_which_films_never_triggered(hass: HomeAssistant) -> None:
    """Die Ablage kennt nur Ordner und Bilder. Welcher Film zu einer Eingangsverzögerung ohne Alarm gehört (und zuerst Platz macht), steht im Protokoll."""
    await add_cameras(hass)
    entry = await setup_cameras(hass, settings={"keep_entry": True}, entry_delay_away=30, entry_sensors=[FRONT_DOOR])
    _record, key = await disarmed_in_time(hass, entry)
    hass.states.async_set(FRONT_DOOR, "off")
    await settle(hass)
    await alarm(hass, WINDOW)  # danach ein echter Alarm
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    await run_for()
    real = (entry.entry_id, camera_store.record_key(entry.runtime_data.recorder.current["id"]))
    await call(hass, "alarm_disarm")
    await run_for(0.05)
    assert images(hass).entry_only == {key} and real[1] in images(hass).index[entry.entry_id]
    images(hass).entry_only.clear()
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert images(hass).entry_only == {key}


async def test_images_of_the_entry_delay_stay_when_the_alarm_goes_off(hass: HomeAssistant, phone) -> None:
    """Löst der Alarm aus, kommen die Bilder der Eingangsverzögerung auf den Datenträger und das Bild geht hinaus."""
    await add_cameras(hass)
    entry = await setup_cameras(hass, push={}, entry_delay_away=30, entry_sensors=[FRONT_DOOR])
    await alarm(hass, FRONT_DOOR)
    await run_for()
    record = entry.runtime_data.recorder.current["id"]
    early = {s.ms for s in images(hass).listing(entry.entry_id, record)["eingang"]}
    hass.states.async_set(WINDOW, "on")  # ohne Verzögerung: löst sofort aus
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    await run_for()
    kept = images(hass).listing(entry.entry_id, record)["eingang"]
    assert early <= {s.ms for s in kept} and len(kept) > len(early)
    # Jedes Bild des Verzeichnisses liegt auf dem Datenträger. Dort darf je Kamera eines mehr liegen: der Takt läuft weiter, und ein Bild ist zuerst
    # geschrieben und dann verzeichnet. Seit 2.56.0 kommen die Bilder genau im Raster, und die Prüfung traf diesen Moment in jedem zehnten Lauf
    on_disk = {"/".join(path.split("/")[-2:]) for path in files(hass)}
    listed = {f"{camera}/{s.ms}.{s.ext}" for camera, found in images(hass).listing(entry.entry_id, record).items() for s in found}
    assert all(s.data is None for s in kept) and listed and listed <= on_disk and len(on_disk - listed) <= 2
    assert {c.data["data"]["entity_id"] for c in pictures(phone)} == {ENTRANCE, HALL}
    await call(hass, "alarm_disarm")


async def test_without_the_switch_the_entry_delay_takes_no_images(hass: HomeAssistant) -> None:
    fakes = await add_cameras(hass)
    entry = await setup_cameras(hass, settings={"from_entry": False}, entry_delay_away=30, entry_sensors=[FRONT_DOOR])
    await alarm(hass, FRONT_DOOR)
    await run_for()
    assert not fakes[ENTRANCE].calls and not fakes[HALL].calls
    hass.states.async_set(WINDOW, "on")
    await settle(hass)
    await run_for()
    # Auch die Kamera der Haustür: sie hat diesen Alarm begonnen
    assert set(shots(hass, entry, entry.runtime_data.recorder.current["id"])) == {"eingang", "flur"}
    await call(hass, "alarm_disarm")


async def test_a_reload_during_the_entry_delay_keeps_its_images(hass: HomeAssistant) -> None:
    """Speichern im Panel lädt die Anlage neu: die Bilder der laufenden Eingangsverzögerung bleiben, und sie gehen danach wie gewohnt."""
    await add_cameras(hass)
    entry = await setup_cameras(hass, entry_delay_away=30, entry_sensors=[FRONT_DOOR])
    await alarm(hass, FRONT_DOOR)
    await run_for()
    record = entry.runtime_data.recorder.current["id"]
    before = shots(hass, entry, record)["eingang"]
    assert await hass.config_entries.async_reload(entry.entry_id)
    fast(entry)
    await run_for()
    assert state(hass) == AlarmControlPanelState.PENDING
    assert shots(hass, entry, record)["eingang"] > before and files(hass) == []
    await call(hass, "alarm_disarm")
    await run_for(0.05)
    assert shots(hass, entry, record) == {}


async def test_entry_delay_images_without_their_alarm_are_dropped_on_start(hass: HomeAssistant) -> None:
    """Endete die Eingangsverzögerung, während die Anlage neu lud, räumt der Start ihre Bilder aus dem Speicher."""
    await add_cameras(hass)
    entry = await setup_cameras(hass)
    record = "2026-12-01T10:00:00+00:00"
    assert await images(hass).async_add(entry.entry_id, record, HALL, 0, JPEG, memory=True)
    entry.runtime_data.cameras.async_start()
    assert shots(hass, entry, record) == {}


# ----- Nie aufhalten -----


async def test_a_hanging_camera_never_holds_up_the_alarm(hass: HomeAssistant, phone, monkeypatch) -> None:
    """
    Sicherheitsregel: ein Alarm wartet nie auf eine Kamera. Sie antwortet nie und ignoriert jeden Abbruch; Meldung und Aktionen gehen trotzdem sofort
    hinaus, Deaktivieren, Neuladen und Entladen gehen sofort, und der nächste Alarm läuft normal.
    """
    monkeypatch.setattr(cam, "CAMERA_TIMEOUT", 0.05)
    switch = async_mock_service(hass, "switch", "turn_on")
    fakes = await add_cameras(hass)
    fakes[HALL].mode = "hang"
    step = {"type": "action", "action": "switch.turn_on", "target": ["switch.sirene"]}
    entry = await setup_cameras(hass, workflows={"away": [send_images(), step]})  # die Bilder zuerst: der Schritt danach wartet nicht auf sie
    await alarm(hass)
    assert len(switch) == 1 and len(phone) == 1
    await run_for(0.05)
    assert fakes[HALL].calls == 1
    begun = time.monotonic()
    assert await hass.config_entries.async_reload(entry.entry_id)
    assert time.monotonic() - begun < 2
    fast(entry)
    await run_for(0.05)
    assert fakes[HALL].calls == 1  # solange sie hängt, bekommt sie keine zweite Anfrage
    begun = time.monotonic()
    await call(hass, "alarm_disarm")
    assert state(hass) == AlarmControlPanelState.DISARMED and time.monotonic() - begun < 1
    assert await hass.config_entries.async_unload(entry.entry_id)
    fakes[HALL].mode = "ok"
    fakes[HALL].release.set()
    await run_for(0.05)
    assert files(hass) == []


async def test_no_code_of_a_camera_runs_in_the_listener(hass: HomeAssistant, phone, monkeypatch) -> None:
    """Der Zuhörer des Automaten legt nur Aufgaben an: nichts davon läuft, bevor der Automat mit allen anderen Zuhörern fertig ist."""
    inside, ran = [False], []
    change, guard, send = cam.CameraEngine._on_change, cam.CameraEngine._guard, cam.CameraEngine._send

    def listener(self) -> None:
        inside[0] = True
        change(self)
        inside[0] = False

    async def watched(self, job, what) -> None:
        ran.append(inside[0])
        await guard(self, job, what)

    async def sending(self, *args) -> dict:
        ran.append(inside[0])
        return await send(self, *args)

    monkeypatch.setattr(cam.CameraEngine, "_on_change", listener)
    monkeypatch.setattr(cam.CameraEngine, "_guard", watched)
    monkeypatch.setattr(cam.CameraEngine, "_send", sending)
    await add_cameras(hass)
    await setup_cameras(hass, push={})
    await alarm(hass)
    await run_for(0.05)
    assert ran and not any(ran)
    await call(hass, "alarm_disarm")


async def test_a_late_image_after_the_end_is_thrown_away(hass: HomeAssistant, phone, caplog) -> None:
    """Das Bild kommt erst nach dem Deaktivieren: weder ins Protokoll noch aufs Handy. Keine Aufgabe wartet noch darauf."""
    fakes = await add_cameras(hass)
    fakes[HALL].mode = "hang"
    entry = await setup_cameras(hass, push={})
    await alarm(hass)
    await run_for(0.05)
    assert entry.runtime_data.cameras._tasks
    await call(hass, "alarm_disarm")
    await run_for(0.02)
    assert not entry.runtime_data.cameras._tasks and "failed" not in caplog.text
    fakes[HALL].mode = "ok"
    fakes[HALL].release.set()
    await run_for(0.1)
    assert files(hass) == [] and not pictures(phone)


@pytest.mark.parametrize("mode", ["none", "error", "text"])
async def test_a_camera_without_an_image_only_misses_its_own(hass: HomeAssistant, phone, mode: str) -> None:
    fakes = await add_cameras(hass)
    fakes[HALL].mode = mode
    entry = await setup_cameras(hass, cameras=[assign(HALL), assign(ENTRANCE)], push={})
    await alarm(hass)
    await run_for()
    assert set(shots(hass, entry, entry.runtime_data.recorder.current["id"])) == {"eingang"}
    assert {c.data["data"]["entity_id"] for c in pictures(phone)} == {ENTRANCE}
    await call(hass, "alarm_disarm")


async def test_a_failing_start_of_the_cameras_leaves_the_alarm_alone(hass: HomeAssistant, phone, monkeypatch) -> None:
    """Scheitert der Start der Kameras, läuft die Anlage ohne sie; der Selbsttest nennt das Teil."""
    monkeypatch.setattr(cam.CameraEngine, "async_load", lambda _self: (_ for _ in ()).throw(OSError("kaputt")))
    await add_cameras(hass)
    entry = await setup_alarm(hass, cameras=[assign(HALL)], camera_settings={}, workflows={"away": [send_images()]}, exit_delay_away=0, entry_sensors=[])
    assert entry.runtime_data.cameras is None
    await alarm(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED and len(phone) == 1
    assert any(p["code"] == "start_failed" and p["subject"] == "cameras" for p in hass.data[f"{DOMAIN}_selftest"].problems())


async def test_a_failing_listener_never_stops_the_alarm(hass: HomeAssistant, phone, monkeypatch) -> None:
    await add_cameras(hass)
    await setup_cameras(hass, push={})
    monkeypatch.setattr(cam.CameraEngine, "_begin", lambda _self: 1 / 0)
    await alarm(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED and len(phone) == 1


# ----- Neuladen und Neustart -----


async def test_a_reload_during_the_alarm_goes_on_without_a_second_message(hass: HomeAssistant, phone) -> None:
    await add_cameras(hass)
    entry = await setup_cameras(hass, push={"images": 1})
    await alarm(hass)
    await run_for()
    record = entry.runtime_data.recorder.current["id"]
    before = shots(hass, entry, record)["flur"]
    assert len(pictures(phone)) == 1
    assert await hass.config_entries.async_reload(entry.entry_id)
    fast(entry)
    assert entry.runtime_data.cameras._run.triggered == entry.runtime_data.controller.state_since  # die Höchstzeit beginnt nicht neu
    await run_for()
    assert shots(hass, entry, record)["flur"] > before and len(pictures(phone)) == 1
    await call(hass, "alarm_disarm")


async def test_the_time_limit_counts_from_the_alarm(hass: HomeAssistant) -> None:
    """Nach der eingestellten Dauer hört die Kamera auf; auch eine Kamera, deren Sensor später anspricht, bekommt nicht mehr Zeit."""
    fakes = await add_cameras(hass)
    entry = await setup_cameras(hass, settings={"seconds": 30})
    await alarm(hass)
    await run_for(0.06)
    # Nicht mit eingefrorener Zeit: die Pausen der Kameras laufen auf der Uhr der Ereignisschleife
    run = entry.runtime_data.cameras._run
    run.triggered = run.cameras[HALL].since = dt_util.utcnow() - timedelta(seconds=31)
    await run_for(0.06)
    calls = fakes[HALL].calls
    hass.states.async_set(FRONT_DOOR, "on")
    await run_for()
    assert fakes[HALL].calls == calls and fakes[ENTRANCE].calls == 0
    assert entry.runtime_data.recorder.current is not None
    await call(hass, "alarm_disarm")


# ----- Löschen und Aufbewahren -----


async def test_deleting_an_alarm_deletes_its_images(hass: HomeAssistant) -> None:
    await add_cameras(hass)
    entry = await setup_cameras(hass)
    await alarm(hass)
    await run_for()
    record = entry.runtime_data.recorder.current["id"]
    await call(hass, "alarm_disarm")
    assert files(hass)
    assert entry.runtime_data.recorder.async_delete(record) == "ok"
    await run_for(0.05)
    assert files(hass) == [] and not (images(hass).dir / entry.entry_id).exists()


async def test_removing_the_system_deletes_images_and_state(hass: HomeAssistant, hass_storage) -> None:
    await add_cameras(hass)
    entry = await setup_cameras(hass)
    await alarm(hass)
    await run_for()
    await call(hass, "alarm_disarm")
    await entry.runtime_data.cameras.async_check([HALL])
    assert files(hass)
    key = f"{DOMAIN}.cameras.{entry.entry_id}"
    assert await hass.config_entries.async_remove(entry.entry_id)
    await run_for(0.05)
    assert files(hass) == [] and key not in hass_storage


async def test_removing_a_system_that_was_never_loaded_deletes_its_images(hass: HomeAssistant) -> None:
    """Eine deaktivierte Anlage: seit dem Start hat niemand die Bilder gelesen, und ohne Anlage räumte sie später auch niemand auf."""
    entry = MockConfigEntry(domain=DOMAIN, title="Haus", disabled_by=ConfigEntryDisabler.USER)
    entry.add_to_hass(hass)
    root = camera_store.CameraImages(hass).dir
    shot = root / entry.entry_id / "20261231T120000" / "flur" / "0.jpg"
    shot.parent.mkdir(parents=True)
    shot.write_bytes(JPEG)
    assert DATA_CAMERA_IMAGES not in hass.data
    assert await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done()
    assert not root.exists()


async def test_retention_keeps_running_and_recent_alarms(hass: HomeAssistant) -> None:
    await add_cameras(hass)
    entry = await setup_cameras(hass, settings={"keep_days": 7})
    store, now = images(hass), dt_util.utcnow()
    ids = {name: (now - timedelta(days=days)).isoformat() for name, days in (("neu", 1), ("alt", 8), ("laeuft", 9), ("fremd", 2))}
    for record in ids.values():
        assert await store.async_add(entry.entry_id, record, HALL, 0, JPEG)
    store.running.add((entry.entry_id, camera_store.record_key(ids["laeuft"])))
    entry.runtime_data.recorder.recordings = [{"id": ids[n], "entries": []} for n in ("neu", "alt", "laeuft")]
    entry.runtime_data.cameras.prune()
    await run_for(0.05)
    left = {n for n, record in ids.items() if store.count(entry.entry_id, record)}
    assert left == {"neu", "laeuft"}


async def test_an_unreadable_log_never_deletes_images(hass: HomeAssistant) -> None:
    """Liess sich das Protokoll nicht lesen, kennt es keinen Alarm: das Aufräumen hält dann nicht alle Bilder für verwaist."""
    await add_cameras(hass)
    entry = await setup_cameras(hass)
    record = dt_util.utcnow().isoformat()
    assert await images(hass).async_add(entry.entry_id, record, HALL, 0, JPEG)
    entry.runtime_data.recorder.loaded = False
    entry.runtime_data.cameras.prune()
    assert images(hass).count(entry.entry_id, record) == 1


# ----- Einstellungen -----


def test_damaged_options_fall_back_one_by_one() -> None:
    assert cam.cameras_of(None) == [] == cam.cameras_of({"cameras": "x"})
    found = cam.cameras_of({"cameras": ["x", {"entity_id": "light.x"}, {"entity_id": HALL, "all": False, "sensors": [WINDOW, 5]}, {"entity_id": HALL}, {"entity_id": ENTRANCE, "sensors": "x"}]})
    assert found == [assign(HALL, [WINDOW]), assign(ENTRANCE)]
    assert cam.settings_of({}) == DEFAULT_CAMERA_SETTINGS
    assert cam.settings_of({"camera_settings": {"every": 3, "past_seconds": 30.0, "seconds": 300, "push": 1, "from_entry": False, "fails": True}}) == {**DEFAULT_CAMERA_SETTINGS, "seconds": 300, "from_entry": False}


async def test_without_cameras_nothing_runs(hass: HomeAssistant) -> None:
    """Ohne Kamera in Home Assistant und ohne Zuordnung: kein Zuhörer, kein Takt, keine Ablage."""
    entry = await setup_alarm(hass, exit_delay_away=0)
    engine = entry.runtime_data.cameras
    assert engine.cameras == [] and engine._unsubs == [] and not engine.vision.wheels
    assert camera_entity(hass, HALL) is None and cam.is_off(hass, HALL) is False
    with pytest.raises(cam.CameraError) as err:
        await engine.async_fetch(HALL)
    assert err.value.code == "missing"


async def test_sensors_are_matched_by_the_choice(hass: HomeAssistant, phone) -> None:
    """Ein Sensor kann mehrere Kameras haben, eine Kamera mehrere Sensoren."""
    fakes = await add_cameras(hass)
    await setup_cameras(hass, cameras=[assign(ENTRANCE, [FRONT_DOOR, MOTION]), assign(HALL, [MOTION])], push={})
    await alarm(hass, MOTION)
    await run_for(0.3)
    assert fakes[ENTRANCE].calls and fakes[HALL].calls
    assert {c.data["data"]["entity_id"] for c in pictures(phone)} == {ENTRANCE, HALL}
    await call(hass, "alarm_disarm")
    await asyncio.sleep(0)
