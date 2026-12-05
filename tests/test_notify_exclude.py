"""
Ausnahmen der Wartungsmeldungen (1.146.0, Ansatz und Entscheide des Nutzers 2026-12-05, Mockup wartung-ausschluss-v1, Variante B).

Je Meldung ("Batterie schwach", "Sensor nicht erreichbar") eine Liste von Sensoren, für die sie nicht hinausgeht. Zusagen:

- die Meldung geht für einen ausgeschlossenen Sensor nicht hinaus, für alle anderen weiter; die Listen der zwei Meldungen sind getrennt,
- ein ausgeschlossener Sensor zählt dafür nicht als Problem (Statusentität), sofort nach dem Speichern,
- Alarm und die Störungsmeldung im scharfen Zustand bleiben unberührt,
- nur Kennungen in fester Form werden gespeichert (nie ein freier Text), je Liste begrenzt; im Backup und beim Zurücksetzen dabei.
"""

from __future__ import annotations

from typing import Any

import pytest
from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import async_mock_service

from custom_components.alarmageddon.const import DATA_MAINTENANCE, DATA_SETTINGS, DOMAIN, MAX_NOTIFY_EXCLUDE
from custom_components.alarmageddon.settings import excluded_sensors, valid_exclude, valid_notify

from .conftest import FRONT_DOOR, MOTION, WINDOW, setup_alarm
from .test_alarm import advance, call
from .test_maintenance import BAT_MOTION, BAT_WINDOW, _device

STATUS = "sensor.haus_status"


async def _setup(hass: HomeAssistant, **exclude: list[str]):
    _device(hass, WINDOW, BAT_WINDOW)
    _device(hass, MOTION, BAT_MOTION)
    hass.states.async_set(BAT_WINDOW, "80")
    hass.states.async_set(BAT_MOTION, "75")
    pushes = async_mock_service(hass, "notify", "tablet")
    entry = await setup_alarm(hass)
    settings = hass.data[DATA_SETTINGS]
    await settings.async_set_notify({**settings.notify, "maintenance_targets": ["notify.tablet"], "battery_checks": 1, "offline_minutes": 5, "exclude": exclude})
    await hass.async_block_till_done()
    return pushes, hass.data[DATA_MAINTENANCE], entry


# ----- Die Meldung geht nicht hinaus -----


async def test_a_weak_battery_of_an_excluded_sensor_is_not_reported(hass: HomeAssistant) -> None:
    pushes, maint, _entry = await _setup(hass, battery_low=[WINDOW])
    hass.states.async_set(BAT_WINDOW, "8")
    hass.states.async_set(BAT_MOTION, "9")
    found = maint.async_check()
    await hass.async_block_till_done()
    assert found == [("battery", MOTION, 9)], "nur der Sensor ohne Ausnahme wird gemeldet"
    assert len(pushes) == 1 and "8 %" not in pushes[0].data["message"]


async def test_an_unreachable_excluded_sensor_is_not_reported(hass: HomeAssistant, freezer) -> None:
    pushes, maint, _entry = await _setup(hass, sensor_unavailable=[WINDOW])
    hass.states.async_set(WINDOW, "unavailable")
    hass.states.async_set(MOTION, "unavailable")
    await advance(hass, freezer, 6 * 60)
    found = maint.async_check()
    await hass.async_block_till_done()
    assert [(kind, sensor) for kind, sensor, _since in found] in ([("offline", MOTION)], []), found
    assert len(pushes) == 1, "genau eine Meldung, für den Sensor ohne Ausnahme"
    assert "bewegung" in pushes[0].data["message"].lower() and "fenster" not in pushes[0].data["message"].lower()


async def test_the_two_lists_are_separate(hass: HomeAssistant, freezer) -> None:
    """Von "Batterie schwach" ausgeschlossen heisst nicht von "nicht erreichbar" ausgeschlossen, und umgekehrt."""
    pushes, maint, _entry = await _setup(hass, battery_low=[WINDOW], sensor_unavailable=[MOTION])
    hass.states.async_set(BAT_WINDOW, "8")
    hass.states.async_set(BAT_MOTION, "9")
    hass.states.async_set(WINDOW, "unavailable")
    hass.states.async_set(MOTION, "unavailable")
    await advance(hass, freezer, 6 * 60)
    maint.async_check()
    await hass.async_block_till_done()
    reported = {kind: set(sensors) for kind, sensors in maint.reported.items()}
    assert reported == {"battery": {MOTION}, "offline": {WINDOW}}


async def test_removing_the_exclusion_reports_again(hass: HomeAssistant) -> None:
    pushes, maint, _entry = await _setup(hass, battery_low=[WINDOW])
    hass.states.async_set(BAT_WINDOW, "8")
    assert maint.async_check() == []
    settings = hass.data[DATA_SETTINGS]
    await settings.async_set_notify({**settings.notify, "exclude": {"battery_low": []}})
    assert maint.async_check() == [("battery", WINDOW, 8)]
    await hass.async_block_till_done()
    assert len(pushes) == 1


# ----- Zählt nicht als Problem -----


async def test_an_excluded_sensor_does_not_count_as_a_problem(hass: HomeAssistant) -> None:
    """Statusentität (und damit die Karten): ohne Ausnahme zwei Probleme, mit Ausnahme keines; sofort nach dem Speichern, ohne neuen Zustand."""
    _pushes, _maint, _entry = await _setup(hass)
    hass.states.async_set(BAT_WINDOW, "8")
    hass.states.async_set(MOTION, "unavailable")
    await hass.async_block_till_done()
    state = hass.states.get(STATUS)
    assert state.state == "2" and state.attributes["offline"] == [MOTION] and [x["entity_id"] for x in state.attributes["low_battery"]] == [WINDOW]
    settings = hass.data[DATA_SETTINGS]
    await settings.async_set_notify({**settings.notify, "exclude": {"battery_low": [WINDOW], "sensor_unavailable": [MOTION]}})
    await hass.async_block_till_done()
    state = hass.states.get(STATUS)
    assert state.state == "0" and state.attributes["offline"] == [] and state.attributes["low_battery"] == []
    # Die Ausnahme gilt je Meldung: von "nicht erreichbar" ausgeschlossen zählt die schwache Batterie desselben Sensors weiter
    await settings.async_set_notify({**settings.notify, "exclude": {"sensor_unavailable": [WINDOW, MOTION]}})
    await hass.async_block_till_done()
    state = hass.states.get(STATUS)
    assert state.state == "1" and [x["entity_id"] for x in state.attributes["low_battery"]] == [WINDOW]


# ----- Alarm und Störungsmeldung bleiben -----


async def test_an_excluded_sensor_still_triggers_the_alarm_and_the_fault_notification(hass: HomeAssistant) -> None:
    """Die Ausnahme betrifft nur die Wartungsmeldung: scharf geschaltet meldet der Ausfall weiter (Störung), und der Sensor löst weiter aus."""
    pushes = async_mock_service(hass, "notify", "handy")
    await setup_alarm(hass)
    settings = hass.data[DATA_SETTINGS]
    await settings.async_set_notify({**settings.notify, "alarm_targets": ["notify.handy"], "exclude": {"battery_low": [WINDOW], "sensor_unavailable": [WINDOW]}})
    await call(hass, "alarm_arm_home")
    hass.states.async_set(WINDOW, "unavailable")
    await hass.async_block_till_done()
    assert any("fenster" in p.data["message"].lower() for p in pushes), f"die Störungsmeldung geht hinaus: {[p.data['message'] for p in pushes]}"
    hass.states.async_set(WINDOW, "off")
    await hass.async_block_till_done()
    hass.states.async_set(WINDOW, "on")
    await hass.async_block_till_done()
    assert hass.states.get("alarm_control_panel.haus").state == "triggered"


# ----- Prüfung der Werte -----


def test_only_entity_ids_in_a_fixed_form_are_kept() -> None:
    bad = ["x", "switch.licht", "binary_sensor.Fenster", "sensor.a b", "sensor.x; color: red", "", None, 5, {"a": 1}, "binary_sensor." + "a" * 201]
    assert valid_exclude([WINDOW, *bad, "sensor.keller_temperatur", WINDOW]) == [WINDOW, "sensor.keller_temperatur"]
    assert valid_exclude("binary_sensor.fenster") == [] and valid_exclude(None) == [] and valid_exclude({"a": 1}) == []
    many = [f"binary_sensor.s{i}" for i in range(MAX_NOTIFY_EXCLUDE + 50)]
    assert len(valid_exclude(many)) == MAX_NOTIFY_EXCLUDE


def test_notify_settings_keep_only_the_two_lists() -> None:
    assert valid_notify({})["exclude"] == {"battery_low": [], "sensor_unavailable": []}
    out = valid_notify({"exclude": {"battery_low": [WINDOW, "kaputt"], "sensor_unavailable": "nein", "triggered": [MOTION], "x": 1}})
    assert out["exclude"] == {"battery_low": [WINDOW], "sensor_unavailable": []}
    assert valid_notify({"exclude": [WINDOW]})["exclude"] == {"battery_low": [], "sensor_unavailable": []}


def test_a_broken_stored_list_never_raises() -> None:
    """Listen aus einer beschädigten Ablage (Einträge, die sich nicht als Schlüssel eignen): nie ein Fehler beim Laden der Einstellungen."""
    out = valid_notify({"alarm_targets": ["notify.handy", {"a": 1}, ["x"]], "types": {"triggered": {"targets": [{"a": 1}, "notify.tablet"]}}, "exclude": {"battery_low": [{"a": 1}, [WINDOW], WINDOW]}})
    assert out["alarm_targets"] == ["notify.handy"] and out["types"]["triggered"]["targets"] == ["notify.tablet"] and out["exclude"]["battery_low"] == [WINDOW]


@pytest.mark.parametrize("notify", [None, {}, {"exclude": None}, {"exclude": "x"}, {"exclude": {"battery_low": "x"}}, {"exclude": {"battery_low": [5, None]}}, "kaputt", 7])
def test_a_broken_value_means_no_exclusion(notify: Any) -> None:
    """Im Zweifel melden: ein beschädigter Wert schliesst nie einen Sensor aus und wirft nie."""
    assert excluded_sensors(notify, "battery_low") == frozenset()


# ----- Speichern, Backup, Zurücksetzen -----


async def test_saving_checks_the_lists_and_keeps_the_other_one(hass: HomeAssistant, hass_ws_client) -> None:
    await setup_alarm(hass)
    client = await hass_ws_client(hass)

    async def save(notify: dict[str, Any]) -> dict[str, Any]:
        await client.send_json_auto_id({"type": f"{DOMAIN}/save_notify", "notify": notify})
        return await client.receive_json()

    for bad in ({"battery_low": ["switch.licht"]}, {"battery_low": ["binary_sensor.x; color: red"]}, {"battery_low": "binary_sensor.fenster"}, {"triggered": [WINDOW]},
                {"battery_low": [f"binary_sensor.s{i}" for i in range(MAX_NOTIFY_EXCLUDE + 1)]}, {"battery_low": [5]}):
        assert (await save({"exclude": bad}))["success"] is False, bad
    answer = await save({"exclude": {"battery_low": [WINDOW]}})
    assert answer["success"] and answer["result"]["notify"]["exclude"] == {"battery_low": [WINDOW], "sensor_unavailable": []}
    answer = await save({"exclude": {"sensor_unavailable": [MOTION, FRONT_DOOR]}})
    assert answer["result"]["notify"]["exclude"] == {"battery_low": [WINDOW], "sensor_unavailable": [MOTION, FRONT_DOOR]}, "die andere Liste bleibt"
    answer = await save({"battery_threshold": 30})
    assert answer["result"]["notify"]["exclude"] == {"battery_low": [WINDOW], "sensor_unavailable": [MOTION, FRONT_DOOR]}, "andere Einstellungen lassen die Listen"
    answer = await save({"exclude": {"battery_low": []}})
    assert answer["result"]["notify"]["exclude"]["battery_low"] == []


async def test_the_lists_are_in_the_backup_and_come_back(hass: HomeAssistant, hass_ws_client) -> None:
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    settings = hass.data[DATA_SETTINGS]
    await settings.async_set_notify({**settings.notify, "exclude": {"battery_low": [WINDOW], "sensor_unavailable": [MOTION]}})
    await client.send_json_auto_id({"type": f"{DOMAIN}/export"})
    exported = (await client.receive_json())["result"]
    assert exported["settings"]["notify"]["exclude"] == {"battery_low": [WINDOW], "sensor_unavailable": [MOTION]}
    await settings.async_set_notify({**settings.notify, "exclude": {}})
    assert settings.notify["exclude"] == {"battery_low": [], "sensor_unavailable": []}
    # Ein beschädigter Eintrag im Backup fällt weg, das Backup bleibt gültig
    exported["settings"]["notify"]["exclude"]["battery_low"].append("x; color: red")
    await client.send_json_auto_id({"type": f"{DOMAIN}/import", "data": exported})
    answer = await client.receive_json()
    assert answer["success"], answer
    await hass.async_block_till_done()
    assert hass.data[DATA_SETTINGS].notify["exclude"] == {"battery_low": [WINDOW], "sensor_unavailable": [MOTION]}
