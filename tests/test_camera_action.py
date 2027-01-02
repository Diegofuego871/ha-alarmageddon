"""
Aktion "Kamerabilder ans Handy" (2.51.0, Vorgabe des Nutzers 2027-01-01): ein Schritt in jeder Liste der Aktionen, mit wählbaren Kameras, Anzahl, Abstand und
Empfängern. Bis 2.50.0 war das eine Einstellung der Kameras; nach dem Update kommen dieselben Bilder wie vorher, und keine Liste verliert ihre Sirene.
"""

from __future__ import annotations

import asyncio
from copy import deepcopy
import json
import pathlib
import re
from typing import Any

import pytest
import voluptuous as vol
from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import async_mock_service

from custom_components.alarmageddon import backup, cameras as cam, const, selftest
from custom_components.alarmageddon.const import DEFAULT_CAMERA_SETTINGS, DOMAIN, MAX_STEPS, PUSH_TAG_MAX
from custom_components.alarmageddon.schemas import MONITOR_STEP, camera_push_to_steps, step_list, valid_after_step, valid_armed_step, valid_arming_step, valid_disarmed_step, valid_entry_step, valid_report_step, valid_step
from custom_components.alarmageddon.settings import async_get_settings
from custom_components.alarmageddon.testrun import valid_phases

from .camera_helpers import ENTRANCE, HALL, add_cameras, assign, camera_in, fast, run_for, send_images, setup_cameras
from .conftest import FRONT_DOOR, MOTION, WINDOW, setup_alarm
from .test_alarm import call, settle, state
from .test_camera_check import ws
from .test_cameras import alarm, pictures

SIREN = {"type": "action", "action": "switch.turn_on", "target": ["switch.sirene"]}
PUSH = {"type": "notify", "title": "", "message": ""}
BOTH = [assign(ENTRANCE, [FRONT_DOOR]), assign(HALL)]


@pytest.fixture
async def phone(hass: HomeAssistant) -> list:
    """Ein Handy als Empfänger der Alarmmeldung."""
    calls = async_mock_service(hass, "notify", "mobile_app_handy")
    (await async_get_settings(hass)).notify["alarm_targets"] = ["notify.mobile_app_handy"]
    return calls


def shown(calls: list) -> list[str]:
    return [camera_in(c.data) for c in pictures(calls)]


def _notes(entry) -> list[tuple[int | None, int]]:
    """Die Einträge "Bild verschickt" der Aufzeichnung: (Aktion, Zahl der Bilder)."""
    return [(e["order"], e["images"]) for e in entry.runtime_data.recorder.current["entries"] if e["kind"] == "camera"]


# ----- Der Schritt -----


def test_the_step_is_allowed_in_every_list_and_in_groups() -> None:
    wanted = send_images()
    for valid in (valid_step, valid_after_step, valid_armed_step, valid_arming_step, valid_disarmed_step, valid_entry_step, valid_report_step):
        assert step_list(valid)([{"type": "camera"}]) == [wanted]
        assert step_list(valid)([{"type": "group", "mode": "count", "count": 2, "steps": [{"type": "camera", "off": True}]}])[0]["steps"] == [{**wanted, "off": True}]
    full = send_images(cameras=[HALL, ENTRANCE], images=10, gap=30, keep=True, targets=["notify.mobile_app_handy"])
    assert valid_step(full) == full and valid_step({**full, "cameras": [HALL, HALL]})["cameras"] == [HALL]


@pytest.mark.parametrize("bad", [
    {"cameras": "camera.x"}, {"cameras": ["light.x"]}, {"cameras": ["camera.Gross"]}, {"cameras": [5]}, {"cameras": [f"camera.k{i}" for i in range(21)]}, {"cameras": None},
    {"images": 2}, {"images": True}, {"images": "3"}, {"images": 1000}, {"gap": 1}, {"gap": 3.5}, {"keep": 1}, {"targets": ["light.turn_on"]}, {"every": 1},
])
def test_bad_values_are_refused(bad: dict[str, Any]) -> None:
    with pytest.raises(vol.Invalid):
        valid_step({"type": "camera", **bad})


def test_a_damaged_record_still_gives_a_usable_order() -> None:
    assert cam.order_of({}) == cam.ORDER
    assert cam.order_of({"cameras": [HALL, 5], "images": 10**9, "gap": -4, "keep": 1, "targets": "x"}) == {"cameras": [HALL], "images": 10, "gap": 1, "keep": False, "targets": []}


# ----- Im Alarm -----


async def test_without_a_choice_the_cameras_of_the_sensor_send(hass: HomeAssistant, phone) -> None:
    """Fenster: nur die Kamera für alle Sensoren. Öffnet danach die Haustür, schickt auch ihre Kamera ihre Bilder, obwohl der Schritt längst durch ist."""
    await add_cameras(hass)
    await setup_cameras(hass, push={"images": 1})
    await alarm(hass)
    await run_for(until=lambda: len(pictures(phone)) >= 1)
    assert shown(phone) == [HALL]
    hass.states.async_set(FRONT_DOOR, "on")
    await settle(hass)
    await run_for(until=lambda: len(pictures(phone)) >= 2)
    assert shown(phone) == [HALL, ENTRANCE]
    await call(hass, "alarm_disarm")


async def test_chosen_cameras_send_whatever_the_sensor(hass: HomeAssistant, phone) -> None:
    """Die Auswahl gilt, auch für eine Kamera eines anderen Sensors; eine, die nicht (mehr) zur Anlage gehört, schickt nie etwas."""
    fakes = await add_cameras(hass, "Garten")
    await setup_cameras(hass, push={"images": 1, "cameras": [ENTRANCE, "camera.garten"]})
    await alarm(hass)
    await run_for(until=lambda: len(pictures(phone)) >= 1)
    assert shown(phone) == [ENTRANCE] and not fakes["camera.garten"].calls
    hass.states.async_set(FRONT_DOOR, "on")
    await settle(hass)
    await run_for()
    assert shown(phone) == [ENTRANCE]  # der spätere Sensor ändert nichts
    await call(hass, "alarm_disarm")


async def test_every_image_stays_when_wanted(hass: HomeAssistant, phone) -> None:
    """Jedes Bild hat eine eigene Kennung, ersetzt also kein früheres. Im Test ist der Abstand so kurz, dass dasselbe Bild zweimal kommen kann; im Alltag nie."""
    await add_cameras(hass)
    await setup_cameras(hass, push={"keep": True, "images": 10})
    await alarm(hass)
    tags = lambda: {c.data["data"]["tag"] for c in pictures(phone)}  # noqa: E731
    await run_for(0.1, until=lambda: len(tags()) >= 3)
    assert len(tags()) >= 3 and all(len(t.encode()) <= PUSH_TAG_MAX for t in tags())
    await call(hass, "alarm_disarm")


async def test_own_recipients_get_the_images_and_only_they(hass: HomeAssistant, phone) -> None:
    other = async_mock_service(hass, "notify", "mobile_app_zweites")
    await add_cameras(hass)
    entry = await setup_cameras(hass, workflows={"away": [PUSH, send_images(images=1, targets=["notify.mobile_app_zweites"])]})
    await alarm(hass)
    await run_for(until=lambda: len(pictures(other)) >= 1)
    assert shown(other) == [HALL] and len(phone) == 1 and not pictures(phone)
    assert entry.runtime_data.cameras.recipients() == ["notify.mobile_app_zweites"]
    await call(hass, "alarm_disarm")


async def test_two_lists_never_send_the_same_image_twice(hass: HomeAssistant, phone) -> None:
    """Ein immer aktiver Sensor startet neben "Immer aktiv" auch den Ablauf des Modus: beide mit Bildern schicken nicht alles doppelt. (Zwei gleiche Abläufe liefen nur einmal.)"""
    await add_cameras(hass)
    flows = {"away": [send_images(), {"type": "wait", "seconds": 1}], "always": [send_images()]}
    entry = await setup_cameras(hass, workflows=flows, sensor_options={MOTION: {"always": True, "always_off": False}})
    await alarm(hass, MOTION)
    assert entry.runtime_data.controller.alarm_plan() == ["away", "always"]
    await run_for(0.3, until=lambda: len(pictures(phone)) >= 3)
    assert shown(phone) == [HALL] * 3
    await call(hass, "alarm_disarm")


async def test_a_second_action_with_other_settings_sends_as_well(hass: HomeAssistant, phone) -> None:
    """Zwei Aktionen mit anderen Angaben sind zwei: die zweite geht hinaus, auch wenn die erste noch sendet."""
    await add_cameras(hass)
    entry = await setup_cameras(hass, cameras=[assign(HALL)], workflows={"away": [send_images(images=10, gap=30), send_images(images=3)]})
    await alarm(hass)
    await run_for(0.3, until=lambda: len(_notes(entry)) >= 2)
    assert sorted(_notes(entry)) == [(0, 10), (1, 3)]  # beide haben Bilder geschickt
    await call(hass, "alarm_disarm")


async def test_silencing_the_siren_keeps_the_images_coming(hass: HomeAssistant, phone) -> None:
    await add_cameras(hass)
    entry = await setup_cameras(hass, push={"images": 1})
    await alarm(hass)
    await run_for(until=lambda: len(pictures(phone)) >= 1)
    await entry.runtime_data.workflow.async_silence()
    hass.states.async_set(FRONT_DOOR, "on")
    await settle(hass)
    await run_for(until=lambda: len(pictures(phone)) >= 2)
    assert shown(phone) == [HALL, ENTRANCE]
    await call(hass, "alarm_disarm")


# ----- Neuladen mitten im Alarm -----


async def _reload(hass: HomeAssistant, entry) -> None:
    assert await hass.config_entries.async_reload(entry.entry_id)
    fast(entry)
    await settle(hass)


async def test_a_reload_remembers_the_action_for_a_later_sensor(hass: HomeAssistant, phone) -> None:
    await add_cameras(hass)
    entry = await setup_cameras(hass, push={"images": 1, "keep": True})
    await alarm(hass)
    await run_for(until=lambda: len(pictures(phone)) >= 1)
    await _reload(hass, entry)
    await run_for()
    assert shown(phone) == [HALL]  # kein zweites Bild, auch wenn der Ablauf den Schritt noch einmal ausführt
    hass.states.async_set(FRONT_DOOR, "on")
    await settle(hass)
    await run_for(until=lambda: len(pictures(phone)) >= 2)
    assert shown(phone) == [HALL, ENTRANCE] and entry.runtime_data.cameras._run.orders == [cam.order_of(send_images(images=1, keep=True))]  # mit den Angaben von damals
    await call(hass, "alarm_disarm")


@pytest.mark.parametrize("chosen", [[], [HALL]])
async def test_an_image_missed_by_a_reload_follows(hass: HomeAssistant, phone, chosen: list[str]) -> None:
    """Die Anlage lädt neu, bevor das erste Bild da war (Speichern im Panel, Neustart): es kommt danach, genau einmal."""
    fakes = await add_cameras(hass)
    entry = await setup_cameras(hass, push={"images": 1, "cameras": chosen})
    fakes[HALL].mode = "none"
    await alarm(hass)
    await run_for(0.05)
    assert not pictures(phone)
    fakes[HALL].mode = "ok"
    await _reload(hass, entry)
    await run_for(0.3, until=lambda: len(pictures(phone)) >= 1)
    assert shown(phone) == [HALL]
    await call(hass, "alarm_disarm")


async def test_a_second_action_counts_again_after_a_reload(hass: HomeAssistant, phone, monkeypatch) -> None:
    """Der gleiche Schritt noch einmal, nach einer Wartezeit: das ist gewollt und keine Wiederholung durch das Neuladen."""
    await add_cameras(hass)
    entry = await setup_cameras(hass, workflows={"away": [send_images(images=1), {"type": "wait", "seconds": 1}, send_images(images=1)]})
    await alarm(hass)
    await run_for(until=lambda: len(pictures(phone)) >= 1)
    assert shown(phone) == [HALL]
    monkeypatch.setattr(cam, "CAMERA_FILM_START", 0.3)
    await _reload(hass, entry)
    await run_for(1.3, until=lambda: len(pictures(phone)) >= 2)
    assert shown(phone) == [HALL, HALL]
    await call(hass, "alarm_disarm")


async def test_long_after_the_alarm_a_restart_sends_nothing_old(hass: HomeAssistant, phone, monkeypatch) -> None:
    from datetime import timedelta

    fakes = await add_cameras(hass)
    entry = await setup_cameras(hass, push={"images": 1}, workflows={"away": [send_images(images=1), send_images(images=3, cameras=[ENTRANCE]), SIREN]})
    async_mock_service(hass, "switch", "turn_on")
    fakes[HALL].mode = fakes[ENTRANCE].mode = "none"
    await alarm(hass)
    await run_for(0.05)
    fakes[HALL].mode = fakes[ENTRANCE].mode = "ok"
    monkeypatch.setattr(cam, "PUSH_LATE", timedelta(0))
    await _reload(hass, entry)
    await run_for(0.2)
    assert not pictures(phone)
    await call(hass, "alarm_disarm")


# ----- Neben dem Alarm -----


@pytest.mark.parametrize(("key", "url"), [("workflows_arming", "/alarmageddon"), ("workflows_armed", "/alarmageddon"), ("workflows_disarmed", "/alarmageddon")])
async def test_phases_without_a_sensor_use_every_camera(hass: HomeAssistant, phone, key: str, url: str) -> None:
    await add_cameras(hass)
    entry = await setup_cameras(hass, **{key: {"away": [send_images(images=1)]}}, **({"exit_delay_away": 30} if key == "workflows_arming" else {}))
    await call(hass, "alarm_arm_away")
    await settle(hass)
    if key == "workflows_disarmed":
        await run_for(0.1)
        assert not pictures(phone)
        await call(hass, "alarm_disarm")
        await settle(hass)
    await run_for(0.3, until=lambda: len(pictures(phone)) >= 2)
    assert sorted(shown(phone)) == [ENTRANCE, HALL]
    for message in pictures(phone):
        data = message.data["data"]
        assert message.data["message"].startswith("Camera image, ") and data["url"] == url
        assert data["push"] == {"sound": "none", "interruption-level": "time-sensitive"}  # nie kritisch, auch neben dem Alarm
        assert data["tag"] != f"alarmageddon_{entry.entry_id}_{camera_in(message.data)}"
    await call(hass, "alarm_disarm")


async def test_the_entry_delay_uses_the_cameras_of_its_sensor_and_stops_in_time(hass: HomeAssistant, phone) -> None:
    await add_cameras(hass, "Garten")
    entry = await setup_cameras(hass, cameras=[assign(ENTRANCE, [FRONT_DOOR]), assign(HALL, [WINDOW])], entry_delay_away=30, entry_sensors=[FRONT_DOOR],
                                workflows_entry={"away": [send_images(images=10)]})
    await alarm(hass, FRONT_DOOR)
    assert state(hass) == AlarmControlPanelState.PENDING
    await run_for(0.06, until=lambda: len(pictures(phone)) >= 1)
    assert set(shown(phone)) == {ENTRANCE} and len(pictures(phone)) < 9
    await call(hass, "alarm_disarm")
    await settle(hass)
    before = len(pictures(phone))
    await run_for(0.2)
    assert len(pictures(phone)) == before  # wer heimkommt und deaktiviert, bekommt keine weiteren
    assert entry.runtime_data.cameras._sending == set()


async def test_images_of_the_entry_delay_never_hide_those_of_the_alarm(hass: HomeAssistant, phone) -> None:
    """Löst der Alarm aus, während die Bilder der Eingangsverzögerung noch laufen: die des Alarms gehen trotzdem hinaus, mit ihren Angaben."""
    await add_cameras(hass)
    await setup_cameras(hass, cameras=[assign(HALL)], push={"images": 10}, entry_delay_away=30, entry_sensors=[FRONT_DOOR], workflows_entry={"away": [send_images(images=10)]})
    await alarm(hass, FRONT_DOOR)
    await run_for(0.06)
    hass.states.async_set(WINDOW, "on")
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    await run_for(0.2, until=lambda: any(c.data["message"].startswith("Image of the alarm") for c in pictures(phone)))
    assert any(c.data["message"].startswith("Image of the alarm") for c in pictures(phone))
    await call(hass, "alarm_disarm")


async def test_a_silent_alarm_uses_the_cameras_of_its_sensor(hass: HomeAssistant, phone) -> None:
    await add_cameras(hass)
    await setup_cameras(hass, cameras=[assign(ENTRANCE, [FRONT_DOOR]), assign(HALL, [MOTION])], sensor_options={MOTION: {"report_only": True}}, workflows_report={"away": [send_images(images=1)]})
    await alarm(hass, MOTION)
    await run_for(until=lambda: len(pictures(phone)) >= 1)
    assert state(hass) == AlarmControlPanelState.ARMED_AWAY and shown(phone) == [HALL]
    assert pictures(phone)[0].data["data"]["url"] == "/alarmageddon?view=log"
    await call(hass, "alarm_disarm")


async def test_after_the_alarm_images_come_to_their_end(hass: HomeAssistant, phone) -> None:
    """Nach dem Quittieren: die Aktion läuft bis zum letzten Bild, auch wenn die Anlage inzwischen deaktiviert ist."""
    await add_cameras(hass)
    entry = await setup_cameras(hass, cameras=[assign(HALL)], workflows={"away": [SIREN]}, workflows_after={"away": [send_images()]})
    async_mock_service(hass, "switch", "turn_on")
    await alarm(hass)
    assert not pictures(phone)
    entry.runtime_data.controller.acknowledge("Test")
    await settle(hass)
    await run_for(0.3, until=lambda: len(pictures(phone)) >= 3)
    assert shown(phone) == [HALL] * 3
    await call(hass, "alarm_disarm")


# ----- Nie aufhalten -----


async def test_a_broken_engine_never_stops_the_next_step(hass: HomeAssistant, phone, monkeypatch, caplog) -> None:
    siren = async_mock_service(hass, "switch", "turn_on")
    await add_cameras(hass)
    entry = await setup_cameras(hass, workflows={"away": [send_images(), SIREN]})
    monkeypatch.setattr(cam.CameraEngine, "async_send", lambda *_args, **_more: 1 / 0)
    await alarm(hass)
    assert len(siren) == 1 and "a camera step of the alarm actions failed" in caplog.text
    await call(hass, "alarm_disarm")
    monkeypatch.undo()
    hass.states.async_set(WINDOW, "off")
    entry.runtime_data.cameras._notifier = None  # ohne Meldungen (ihr Start ist gescheitert): nichts geht hinaus, nichts bricht
    await alarm(hass, FRONT_DOOR)
    await run_for(0.05)
    assert len(siren) == 2 and not pictures(phone)
    await call(hass, "alarm_disarm")


async def test_an_error_while_sending_stays_in_the_log(hass: HomeAssistant, phone, monkeypatch, caplog) -> None:
    await add_cameras(hass)
    entry = await setup_cameras(hass, push={})
    notifier = entry.runtime_data.cameras._notifier
    monkeypatch.setattr(notifier, "send_camera", lambda *_args, **_more: 1 / 0)
    await alarm(hass)
    await run_for(0.05)
    assert "sending the images of a camera failed" in caplog.text and entry.runtime_data.cameras._sending == set()
    monkeypatch.setattr(cam, "order_of", lambda _step: {})
    assert await entry.runtime_data.cameras.async_send({}, "armed") == {"result": "error"}
    await call(hass, "alarm_disarm")


# ----- Testlauf -----


async def _test(hass: HomeAssistant, entry, mode: str, step: dict[str, Any], phase: str = "alarm", seconds: float = 0.3) -> dict[str, Any]:
    run = await entry.runtime_data.workflow.async_test("away", mode, valid_phases([{"phase": phase, "steps": [deepcopy(step)], "refs": ["a"]}]), False)
    for _ in range(40):
        await run_for(0.05)
        if run.as_dict()["items"]["a"]["state"] not in ("wait", "run") or run.as_dict()["items"]["a"]["reason"]:
            break
    await run_for(seconds)
    result = run.as_dict()["items"]["a"]
    await run.async_stop()
    await settle(hass)
    return result


@pytest.mark.parametrize(("mode", "count"), [("step", 1), ("real", 3)])
async def test_a_test_run_sends_test_images(hass: HomeAssistant, phone, mode: str, count: int) -> None:
    """Schritt für Schritt ein Bild je Kamera, wie im Alarm so viele wie eingestellt; der Text sagt, dass es ein Test ist."""
    await add_cameras(hass)
    entry = await setup_cameras(hass)
    result = await _test(hass, entry, mode, send_images(), seconds=1.2)
    assert result == {"state": "ok", "reason": None, "entity": None}
    assert sorted(shown(phone)) == sorted([ENTRANCE, HALL] * count) and all(c.data["message"].startswith("Test image, ") for c in pictures(phone))


async def test_a_test_names_the_camera_without_an_image(hass: HomeAssistant, phone, monkeypatch) -> None:
    monkeypatch.setattr(cam, "TEST_WAIT", 0.1)
    fakes = await add_cameras(hass)
    fakes[ENTRANCE].mode = "none"
    entry = await setup_cameras(hass)
    assert await _test(hass, entry, "step", send_images()) == {"state": "bad", "reason": "camera", "entity": ENTRANCE}
    assert shown(phone) == [HALL]
    assert await _test(hass, entry, "step", send_images(cameras=["camera.garten"])) == {"state": "bad", "reason": "no_camera", "entity": None}


async def test_a_test_checks_the_recipients(hass: HomeAssistant) -> None:
    await add_cameras(hass)
    entry = await setup_cameras(hass)
    assert (await _test(hass, entry, "step", send_images()))["reason"] == "no_recipient"
    assert await _test(hass, entry, "step", send_images(targets=["notify.weg"])) == {"state": "bad", "reason": "recipient", "entity": "notify.weg"}


async def test_a_test_sends_where_the_alarm_would(hass: HomeAssistant, phone) -> None:
    """Ohne eigene Empfänger: im Alarm dieselben wie die Alarmmeldung dieses Modus, in jeder anderen Phase die Alarm-Empfänger der Konfiguration."""
    other = async_mock_service(hass, "notify", "mobile_app_zweites")
    await add_cameras(hass)
    entry = await setup_cameras(hass, cameras=[assign(HALL)], workflows={"away": [{**PUSH, "targets": ["notify.mobile_app_zweites"]}]})
    await _test(hass, entry, "step", send_images())
    assert (shown(other), shown(phone)) == ([HALL], [])
    await _test(hass, entry, "step", send_images(), phase="armed")
    assert (shown(other), shown(phone)) == ([HALL], [HALL])


async def test_an_alarm_ends_the_images_of_a_test(hass: HomeAssistant, phone) -> None:
    await add_cameras(hass)
    entry = await setup_cameras(hass, cameras=[assign(HALL)], push={"images": 1})
    engine = entry.runtime_data.cameras
    await entry.runtime_data.workflow.async_run("away", test=True, steps=[send_images(images=10, gap=30)])
    engine.settings["every"] = 0.02
    await run_for(0.05)
    await alarm(hass)
    await run_for(0.3, until=lambda: any(c.data["message"].startswith("Image of the alarm") for c in pictures(phone)))
    messages = [c.data["message"].split(",")[0] for c in pictures(phone)]
    assert messages[-1] == "Image of the alarm" and messages.count("Image of the alarm") == 1
    await call(hass, "alarm_disarm")


async def test_a_single_step_test_ends_after_its_images(hass: HomeAssistant, phone) -> None:
    await add_cameras(hass)
    entry = await setup_cameras(hass, cameras=[assign(HALL)])
    assert await entry.runtime_data.workflow.async_run("away", test=True, steps=[send_images()])
    await run_for(0.4, until=lambda: len(pictures(phone)) >= 3 and entry.runtime_data.workflow._run is None)
    await settle(hass)
    assert shown(phone) == [HALL] * 3 and entry.runtime_data.workflow._run is None


# ----- Selbsttest -----


def _codes(hass: HomeAssistant) -> list[tuple[str, str]]:
    return sorted((p["code"], p["subject"]) for p in hass.data[f"{DOMAIN}_selftest"].async_run()["problems"] if p["code"] != "no_recipients" or p["places"][0].get("area") == "workflow")


async def test_the_self_test_finds_a_camera_that_no_longer_belongs_here(hass: HomeAssistant, phone) -> None:
    await add_cameras(hass)
    entry = await setup_cameras(hass, workflows={"away": [send_images(cameras=[HALL])], "home": [send_images(cameras=["camera.garten"], off=True)]})
    await selftest.async_get_selftest(hass, await async_get_settings(hass))
    assert _codes(hass) == []
    hass.config_entries.async_update_entry(entry, options={**entry.options, "cameras": [assign(ENTRANCE)]})
    await hass.async_block_till_done()
    assert _codes(hass) == [("camera_gone", HALL)]
    hass.config_entries.async_update_entry(entry, options={**entry.options, "cameras": []})
    await hass.async_block_till_done()
    assert _codes(hass) == [("camera_gone", "")]


async def test_the_self_test_knows_who_gets_the_images(hass: HomeAssistant) -> None:
    """Ohne Alarm-Empfänger gehen die Bilder an die der Push-Schritte: kein Befund. Ausserhalb des Alarms gibt es die nicht."""
    async_mock_service(hass, "notify", "mobile_app_zweites")
    await add_cameras(hass)
    push = {**PUSH, "targets": ["notify.mobile_app_zweites"]}
    entry = await setup_cameras(hass, workflows={"home": [push], "away": [push, send_images()]})
    await selftest.async_get_selftest(hass, await async_get_settings(hass))
    assert _codes(hass) == []
    hass.config_entries.async_update_entry(entry, options={**entry.options, "workflows_armed": {"away": [send_images(), send_images(targets=["notify.weg"])]}})
    await hass.async_block_till_done()
    assert _codes(hass) == [("no_recipients", ""), ("recipient_missing", "notify.weg")]


# ----- Übernahme der früheren Einstellung -----


def _options(**more: Any) -> dict[str, Any]:
    return {"cameras": [assign(HALL)], "camera_settings": {**DEFAULT_CAMERA_SETTINGS, "push": True, "push_count": 1, "push_gap": 5}, **more}


def test_the_old_setting_becomes_a_step_behind_the_message() -> None:
    options = _options(workflows={"home": [PUSH, {**PUSH, "message": "x"}, SIREN], "away": [SIREN], "night": [SIREN]})
    before = deepcopy(options)
    out = camera_push_to_steps(options)
    step = send_images(images=1, gap=5)
    assert out["workflows"] == {"home": [PUSH, {**PUSH, "message": "x"}, step, SIREN], "away": [step, SIREN], "night": [step, SIREN]}  # Nacht ist aus, hat aber Aktionen
    assert out["camera_settings"] == DEFAULT_CAMERA_SETTINGS and options == before
    assert camera_push_to_steps(out) is None  # nur einmal
    assert all(step_list(valid_step)(steps) for steps in out["workflows"].values())


def test_a_mode_without_actions_gets_only_the_images() -> None:
    assert camera_push_to_steps(_options(home_enabled=False, night_enabled=True))["workflows"] == {"away": [send_images(images=1, gap=5)], "night": [send_images(images=1, gap=5)]}


@pytest.mark.parametrize("always", [None, [], [{**SIREN, "off": True}]])
def test_an_empty_always_list_stays_empty(always) -> None:
    """Leer heisst: es läuft der Ablauf des Modus. Mit nur den Bildern darin liefe dessen Sirene bei einem immer aktiven Sensor nicht mehr."""
    flows = {"away": [SIREN], **({} if always is None else {"always": always})}
    assert camera_push_to_steps(_options(workflows=flows))["workflows"].get("always") == always


def test_an_always_list_with_actions_gets_the_step() -> None:
    assert camera_push_to_steps(_options(workflows={"always": [SIREN]}))["workflows"]["always"] == [send_images(images=1, gap=5), SIREN]


def test_switched_off_stays_off_and_no_camera_needs_no_step() -> None:
    off = camera_push_to_steps({**_options(workflows={"away": [SIREN]}), "camera_settings": {"push": False, "every": 5}})
    assert off["workflows"] == {"away": [SIREN]} and off["camera_settings"] == {"every": 5}
    none = camera_push_to_steps({**_options(), "cameras": []})
    assert "workflows" not in none and none["camera_settings"] == DEFAULT_CAMERA_SETTINGS


def test_cameras_without_saved_settings_had_the_default() -> None:
    assert camera_push_to_steps({"cameras": [assign(HALL)]})["workflows"]["away"] == [send_images()]
    for untouched in ({}, {"cameras": []}, {"cameras": [assign(HALL)], "camera_settings": {}}, {"cameras": [assign(HALL)], "camera_settings": DEFAULT_CAMERA_SETTINGS}):
        assert camera_push_to_steps(untouched) is None


def test_a_full_list_stays_as_it_is() -> None:
    group = {"type": "group", "mode": "count", "count": 1, "steps": [SIREN] * 20}
    flows = {"home": [SIREN] * MAX_STEPS, "away": [group, *[SIREN] * (MAX_STEPS - 21)]}
    assert camera_push_to_steps(_options(workflows=flows))["workflows"] == flows


@pytest.mark.parametrize("damaged", [
    {"camera_settings": "x"}, {"camera_settings": {"push": 1}}, {"camera_settings": {"push": True, "push_count": 2}}, {"camera_settings": {"push_gap": "3"}}, {"cameras": "x"},
])
def test_damaged_values_are_left_for_the_check(damaged: dict[str, Any]) -> None:
    assert camera_push_to_steps({"cameras": [assign(HALL)], **damaged}) is None


def test_damaged_lists_never_stop_the_start() -> None:
    assert camera_push_to_steps(_options(workflows="x"))["workflows"] == "x"
    flows = camera_push_to_steps(_options(workflows={"home": "x", "away": ["x", {"type": "group", "steps": None}, 5]}))["workflows"]
    assert flows["home"] == "x" and flows["away"][0] == send_images(images=1, gap=5)


async def test_an_update_keeps_the_images_of_the_alarm(hass: HomeAssistant, phone) -> None:
    """Wie nach dem Update von 2.50.0: dieselben Bilder wie vorher, die Alarmmeldung bleibt, und die Sirene läuft."""
    siren = async_mock_service(hass, "switch", "turn_on")
    await add_cameras(hass)
    entry = await setup_alarm(hass, **_options(workflows={"away": [SIREN]}), exit_delay_away=0, entry_delay_away=0, entry_sensors=[])
    assert entry.options["workflows"]["away"] == [send_images(images=1, gap=5), SIREN] and entry.options["camera_settings"] == DEFAULT_CAMERA_SETTINGS
    fast(entry)
    await alarm(hass)
    await run_for(until=lambda: len(pictures(phone)) >= 1)
    assert len(siren) == 1 and shown(phone) == [HALL] and "image" not in phone[0].data["data"]
    await call(hass, "alarm_disarm")


async def test_new_cameras_add_no_action_by_themselves(hass: HomeAssistant, hass_ws_client) -> None:
    """Die erste Kamera über das Panel: die Anlage gilt nie als eine aus der Zeit davor, auch nicht nach einem Neuladen."""
    await add_cameras(hass)
    entry = await setup_alarm(hass)
    client = await hass_ws_client(hass)
    assert (await ws(client, type=f"{DOMAIN}/save_cameras", entry_id=entry.entry_id, cameras=[assign(HALL)]))["success"]
    await hass.async_block_till_done()
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.options["cameras"] == [assign(HALL)] and not any(s["type"] == "camera" for steps in (entry.options.get("workflows") or {}).values() for s in steps)


async def test_a_backup_from_before_brings_the_step(hass: HomeAssistant, phone) -> None:
    await add_cameras(hass)
    entry = await setup_cameras(hass, push={"images": 10, "gap": 30, "keep": True})
    data = json.loads(json.dumps(await backup.async_export(hass, "2.51.0")))
    assert data["systems"][0]["options"]["workflows"]["away"] == [send_images(images=10, gap=30, keep=True)]
    old = deepcopy(data)
    old["systems"][0]["options"].update(workflows={"away": [SIREN]}, camera_settings={**DEFAULT_CAMERA_SETTINGS, "push": True, "push_count": 3, "push_gap": 3})
    await backup.async_restore(hass, await backup.async_validate(hass, old))
    await hass.async_block_till_done()
    assert [s["type"] for s in entry.options["workflows"]["away"]] == ["camera", "action"] and entry.options["workflows"]["away"][0] == send_images()
    assert entry.options["camera_settings"] == DEFAULT_CAMERA_SETTINGS
    await backup.async_restore(hass, await backup.async_validate(hass, data))
    await hass.async_block_till_done()
    assert entry.options["workflows"]["away"] == [send_images(images=10, gap=30, keep=True)]
    old["systems"][0]["options"]["camera_settings"]["push_count"] = 2
    with pytest.raises(vol.Invalid):
        await backup.async_validate(hass, old)
    await asyncio.sleep(0)


# ----- Panel und Server nennen dasselbe -----


def test_the_panel_offers_what_the_server_accepts() -> None:
    """Stufen und Listen: was das Panel anbietet, nimmt der Server an, und umgekehrt fehlt im Panel nichts. Die Überwachung kennt die Aktion nicht."""
    with pytest.raises(vol.Invalid):
        MONITOR_STEP(send_images())
    panel = pathlib.Path(const.__file__).parent / "panel"
    actions, cameras = ((panel / name).read_text(encoding="utf-8") for name in ("actions.js", "cameras.js"))

    def numbers(name: str) -> tuple[float, ...]:
        return tuple(json.loads(re.search(rf"{name} = (\[[\d, ]+\])", actions).group(1)))

    assert numbers("CAM_IMAGES") == const.CAMERA_STEP_IMAGES and numbers("CAM_GAPS") == const.CAMERA_STEP_GAPS
    block = re.search(r"CAM_CHOICES = \{(.*?)\n\};", cameras, re.S).group(1)
    assert {key: tuple(json.loads(value)) for key, value in re.findall(r"(\w+): (\[[\d., ]+\])", block)} == const.CAMERA_CHOICES
    server = {"AFTER": const.AFTER_STEP_TYPES, "ARMED": const.ARMED_STEP_TYPES, "ARMING": const.ARMING_STEP_TYPES, "ENTRY": const.ENTRY_STEP_TYPES, "DISARMED": const.DISARMED_STEP_TYPES}
    for name, types in server.items():
        kinds = json.loads(re.search(rf"const {name}_KINDS = (\[.*?\]);", actions).group(1))
        assert {"action" if kind in ("device", "scene", "custom") else kind for kind in kinds} == set(types), name
