"""
Anzeigenamen der Sensoren (1.126.0, Wunsch und Entscheide des Nutzers vom 2026-12-03).

Ein Sensor hat höchstens einen Anzeigenamen, für das ganze Panel und den Plan; Sensor-Einstellungen und Plan-Editor schreiben denselben. Er ist nur
Anzeige; Meldungen nennen ihn seit 1.138.0 (mit "Anzeigenamen verwenden"), Fehlertexte und Entitäten weiter den Namen des Sensors. Der Schalter der Ansicht gilt für das Panel, der Plan zeigt den Anzeigenamen immer.
"""

from __future__ import annotations

import json

import pytest
from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import async_mock_service

from custom_components.alarmageddon import backup, display_names
from custom_components.alarmageddon.const import DATA_PLANS, MAX_DISPLAY_NAME, MAX_DISPLAY_NAMES, PLANS_STORE_KEY
from custom_components.alarmageddon.settings import async_get_settings, valid_display_names

from .conftest import setup_alarm
from .test_actions import _notify_settings
from .test_alarm import call
from .test_sensor_options import open_sensor
from .test_plans import SENSOR, _floors, _mine, _remember_hass, _rev, _save, floor

# Die Fixture aus test_plans gilt hier automatisch (pytest liest die Namen des Moduls): _save braucht sie für die Anlage
_USES_FIXTURE = _remember_hass

OTHER = "binary_sensor.tuer_eingang"


async def _data(client) -> dict:
    await client.send_json_auto_id({"type": "alarmageddon/data"})
    return (await client.receive_json())["result"]


async def _set(client, entity: str, name: str) -> dict:
    await client.send_json_auto_id({"type": "alarmageddon/set_display_name", "entity_id": entity, "name": name})
    return await client.receive_json()


async def _system(hass: HomeAssistant, **kw):
    hass.states.async_set(SENSOR, "off", {"friendly_name": "Fenster Küche", "device_class": "window"})
    return await setup_alarm(hass, zone_home=[SENSOR], zone_away=[SENSOR], entry_sensors=[], sensors=[SENSOR], **kw)


async def test_a_display_name_replaces_the_name_in_the_panel_and_the_switch_turns_it_off(hass: HomeAssistant, hass_ws_client, hass_storage) -> None:
    await _system(hass)
    ws = await hass_ws_client(hass)
    before = (await _data(ws))["sensors"][SENSOR]
    assert before["name"] == before["sensor_name"] == "Fenster Küche" and before["alias"] is None
    reply = await _set(ws, SENSOR, "  Küche   links ")
    assert reply["success"] and reply["result"]["name"] == "Küche links"
    data = await _data(ws)
    assert data["sensors"][SENSOR]["name"] == "Küche links"
    assert data["sensors"][SENSOR]["sensor_name"] == "Fenster Küche" and data["sensors"][SENSOR]["alias"] == "Küche links"
    assert hass_storage["alarmageddon.settings"]["data"]["display_names"] == {SENSOR: "Küche links"}
    # Schalter der Ansicht aus: das Panel nennt wieder den Sensor, der Anzeigename bleibt gespeichert (der Plan zeigt ihn weiter)
    await ws.send_json_auto_id({"type": "alarmageddon/save_display", "use_display_names": False})
    assert (await ws.receive_json())["result"] == {"display": {"names_with_device": True, "use_display_names": False, "language": "auto", "camera_tab": True}}
    data = await _data(ws)
    assert data["sensors"][SENSOR]["name"] == "Fenster Küche" and data["sensors"][SENSOR]["alias"] == "Küche links"
    assert hass_storage["alarmageddon.settings"]["data"]["use_display_names"] is False


@pytest.mark.parametrize("command", ["monitor_entities", "routine_entities"])
async def test_the_pick_lists_of_monitoring_and_routines_follow_the_switch(hass: HomeAssistant, hass_ws_client, command: str) -> None:
    """Die Auswahllisten nennen den Anzeigenamen, solange "Anzeigenamen verwenden" an ist, sonst den Sensor, wie die Meldungen (Review ALT-20)."""
    await _system(hass)
    ws = await hass_ws_client(hass)
    assert (await _set(ws, SENSOR, "Küche links"))["success"]

    async def name() -> str:
        await ws.send_json_auto_id({"type": f"alarmageddon/{command}"})
        return next(e["name"] for e in (await ws.receive_json())["result"]["entities"] if e["entity_id"] == SENSOR)

    assert await name() == "Küche links"
    await ws.send_json_auto_id({"type": "alarmageddon/save_display", "use_display_names": False})
    assert (await ws.receive_json())["success"]
    assert await name() == "Fenster Küche"


async def test_an_empty_name_removes_the_display_name(hass: HomeAssistant, hass_ws_client) -> None:
    await _system(hass)
    ws = await hass_ws_client(hass)
    assert (await _set(ws, SENSOR, "Küche"))["success"]
    reply = await _set(ws, SENSOR, "   ")
    assert reply["success"] and reply["result"]["name"] is None
    info = (await _data(ws))["sensors"][SENSOR]
    assert info["name"] == "Fenster Küche" and info["alias"] is None
    assert (await async_get_settings(hass)).display_names == {}


@pytest.mark.parametrize(("entity", "name", "code"), [
    (SENSOR, "x" * (MAX_DISPLAY_NAME + 1), "name_invalid"),
    ("light.kueche", "Küche", "invalid_entity"),
    ("binary_sensor.Fenster", "Küche", "invalid_entity"),
    ("binary_sensor.a b", "Küche", "invalid_entity"),
    ("alarm_control_panel.haus", "Küche", "invalid_entity"),
], ids=["too_long", "light", "upper", "space", "panel"])
async def test_set_display_name_rejects_invalid_input_and_changes_nothing(hass: HomeAssistant, hass_ws_client, entity: str, name: str, code: str) -> None:
    await _system(hass)
    ws = await hass_ws_client(hass)
    reply = await _set(ws, entity, name)
    assert not reply["success"] and reply["error"]["code"] == code
    assert (await async_get_settings(hass)).display_names == {}


def test_stored_display_names_drop_everything_invalid_and_are_limited() -> None:
    raw = {SENSOR: " Küche ", "light.x": "Licht", OTHER: "", "sensor.temp": "x" * (MAX_DISPLAY_NAME + 1), "binary_sensor.ok": 5, 7: "Zahl", "sensor.luft": "Luft"}
    assert valid_display_names(raw) == {SENSOR: "Küche", "sensor.luft": "Luft"}
    assert valid_display_names(None) == {} and valid_display_names(["a"]) == {}
    many = {f"binary_sensor.s{i}": "Name" for i in range(MAX_DISPLAY_NAMES + 50)}
    assert len(valid_display_names(many)) == MAX_DISPLAY_NAMES


async def test_messages_name_the_display_name_and_entities_keep_the_sensor_name(hass: HomeAssistant, hass_ws_client) -> None:
    """Seit 1.138.0 (Entscheid des Nutzers 2026-12-04, ersetzt den von 1.126.0): Push-Meldungen nennen den Anzeigenamen."""
    pushes = async_mock_service(hass, "notify", "handy")
    await _system(hass)
    await _notify_settings(hass, hass_ws_client)
    ws = await hass_ws_client(hass)
    assert (await _set(ws, SENSOR, "Geheimer Name"))["success"]
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, SENSOR)
    await hass.async_block_till_done()
    assert pushes and any("Geheimer Name" in json.dumps(p.data, ensure_ascii=False) for p in pushes)
    assert all("Fenster Küche" not in json.dumps(p.data, ensure_ascii=False) for p in pushes)


async def test_the_name_set_in_the_sensor_settings_appears_on_the_mark_of_the_plan(hass: HomeAssistant, hass_ws_client) -> None:
    await _system(hass)
    ws = await hass_ws_client(hass)
    registry = hass.data[DATA_PLANS]
    assert (await _save(ws, [floor(marks=[{"e": SENSOR, "x": 10, "y": 20}])], _rev(registry)))["success"]
    rev = _rev(registry)
    reply = await _set(ws, SENSOR, "Küche")
    assert _mine(reply["result"]["plans"])["floors"][0]["marks"][0]["name"] == "Küche"
    # Die Revision zählt weiter: ein offener Entwurf des Editors schreibt den alten Namen nie zurück
    assert _rev(registry) == rev + 1
    stale = await _save(ws, [floor(marks=[{"e": SENSOR, "x": 10, "y": 20}])], rev)
    assert not stale["success"] and stale["error"]["code"] == "rev_conflict"
    assert (await _set(ws, SENSOR, ""))["success"] and "name" not in _floors(registry)[0]["marks"][0]


async def test_the_name_of_a_mark_becomes_the_display_name_and_removing_it_there_removes_it(hass: HomeAssistant, hass_ws_client) -> None:
    await _system(hass)
    ws = await hass_ws_client(hass)
    registry = hass.data[DATA_PLANS]
    settings = await async_get_settings(hass)
    assert (await _set(ws, OTHER, "Eingang"))["success"]
    assert (await _save(ws, [floor(marks=[{"e": SENSOR, "x": 10, "y": 20, "name": "Küche"}])], _rev(registry)))["success"]
    # Ein Sensor, der nicht auf dem Plan steht, behält seinen Anzeigenamen
    assert settings.display_names == {OTHER: "Eingang", SENSOR: "Küche"}
    assert (await _data(ws))["sensors"][SENSOR]["name"] == "Küche"
    assert (await _save(ws, [floor(marks=[{"e": SENSOR, "x": 10, "y": 20}])], _rev(registry)))["success"]
    assert settings.display_names == {OTHER: "Eingang"}
    # Vom Plan genommen: der Anzeigename bleibt
    assert (await _save(ws, [floor(marks=[{"e": SENSOR, "x": 10, "y": 20, "name": "Küche"}])], _rev(registry)))["success"]
    assert (await _save(ws, [floor()], _rev(registry)))["success"]
    assert settings.display_names == {OTHER: "Eingang", SENSOR: "Küche"}


async def test_a_plan_from_before_hands_its_names_to_the_settings_once(hass: HomeAssistant, hass_ws_client, hass_storage) -> None:
    """Pläne bis 1.125.0 trugen den Namen nur an der Marke: beim Start gilt er für den Sensor überall."""
    from custom_components.alarmageddon.plans import PLAN_LAYOUT

    hass_storage[PLANS_STORE_KEY] = {"version": 1, "key": PLANS_STORE_KEY, "data": {"rev": 3, "layout": PLAN_LAYOUT, "images": {},
        "floors": [floor(marks=[{"e": SENSOR, "x": 10, "y": 20, "name": "Küche"}, {"e": OTHER, "x": 30, "y": 20}])]}}
    hass_storage["alarmageddon.settings"] = {"version": 1, "key": "alarmageddon.settings", "data": {"display_names": {OTHER: "Eingang"}}}
    await _system(hass)
    settings = await async_get_settings(hass)
    assert settings.display_names == {OTHER: "Eingang", SENSOR: "Küche"}
    # Seit 1.137.0 ein Plan je Anlage: OTHER gehört zu keiner Anlage und fällt bei der Umstellung vom Plan, sein Name bleibt in den Einstellungen
    marks = {m["e"]: m.get("name") for m in _floors(hass.data[DATA_PLANS])[0]["marks"]}
    assert marks == {SENSOR: "Küche"}


async def test_display_names_are_part_of_the_backup_and_come_back(hass: HomeAssistant, hass_ws_client) -> None:
    await _system(hass)
    ws = await hass_ws_client(hass)
    settings = await async_get_settings(hass)
    assert (await _set(ws, SENSOR, "Küche"))["success"]
    await settings.async_set_use_display_names(False)
    data = json.loads(json.dumps(await backup.async_export(hass, "1.126.0")))
    assert data["settings"]["display_names"] == {SENSOR: "Küche"} and data["settings"]["use_display_names"] is False
    assert (await _set(ws, SENSOR, "Anders"))["success"] and (await _set(ws, OTHER, "Neu"))["success"]
    await settings.async_set_use_display_names(True)
    await backup.async_restore(hass, backup.validate(json.loads(json.dumps(data)), hass))
    assert settings.display_names == {SENSOR: "Küche"} and settings.use_display_names is False
    # Ohne "Gemeinsame Einstellungen wiederherstellen" bleibt alles, wie es ist
    assert (await _set(ws, SENSOR, "Anders"))["success"]
    await backup.async_restore(hass, backup.validate(json.loads(json.dumps(data)), hass), restore_settings=False)
    assert settings.display_names == {SENSOR: "Anders"}


async def test_a_backup_with_invalid_display_names_stays_valid_and_drops_them(hass: HomeAssistant) -> None:
    await _system(hass)
    data = json.loads(json.dumps(await backup.async_export(hass, "1.126.0")))
    data["settings"]["display_names"] = {SENSOR: "Küche", "light.x": "<b>", OTHER: "x" * 99}
    assert backup.validate(data, hass)["display_names"] == {SENSOR: "Küche"}
    del data["settings"]["display_names"]
    assert backup.validate(data, hass)["display_names"] is None


async def test_an_older_backup_keeps_the_display_names_and_adds_those_of_its_plan(hass: HomeAssistant, hass_ws_client) -> None:
    await _system(hass)
    ws = await hass_ws_client(hass)
    registry = hass.data[DATA_PLANS]
    settings = await async_get_settings(hass)
    assert (await _save(ws, [floor(marks=[{"e": SENSOR, "x": 10, "y": 20, "name": "Küche"}])], _rev(registry)))["success"]
    data = json.loads(json.dumps(await backup.async_export(hass, "1.125.0")))
    del data["settings"]["display_names"], data["settings"]["use_display_names"]
    assert (await _save(ws, [floor()], _rev(registry)))["success"]
    assert (await _set(ws, SENSOR, ""))["success"] and (await _set(ws, OTHER, "Eingang"))["success"]
    await backup.async_restore(hass, backup.validate(json.loads(json.dumps(data)), hass))
    assert settings.display_names == {OTHER: "Eingang", SENSOR: "Küche"}


async def test_resetting_the_shared_data_removes_the_display_names(hass: HomeAssistant, hass_ws_client) -> None:
    await _system(hass)
    ws = await hass_ws_client(hass)
    settings = await async_get_settings(hass)
    assert (await _set(ws, SENSOR, "Küche"))["success"]
    await settings.async_set_use_display_names(False)
    await settings.async_reset_shared()
    assert settings.display_names == {} and settings.use_display_names is True


async def test_a_failing_takeover_of_the_names_never_fails_saving_the_plan(hass: HomeAssistant, hass_ws_client, monkeypatch) -> None:
    await _system(hass)
    ws = await hass_ws_client(hass)
    registry = hass.data[DATA_PLANS]

    async def boom(_hass):
        raise RuntimeError("kaputt")

    monkeypatch.setattr(display_names, "async_from_plan", boom)
    reply = await _save(ws, [floor(marks=[{"e": SENSOR, "x": 10, "y": 20, "name": "Küche"}])], _rev(registry))
    assert reply["success"] and _floors(registry)[0]["marks"][0]["name"] == "Küche"


async def test_a_display_name_may_be_longer_than_a_name_of_the_plan(hass: HomeAssistant, hass_ws_client) -> None:
    """1.127.0 (Wunsch des Nutzers): bis MAX_DISPLAY_NAME Zeichen, im Sensor-Blatt und an der Marke des Plans; ein Zeichen mehr wird abgelehnt."""
    await _system(hass)
    ws = await hass_ws_client(hass)
    registry = hass.data[DATA_PLANS]
    long = "Küche " + "x" * (MAX_DISPLAY_NAME - 6)
    assert len(long) == MAX_DISPLAY_NAME == 80
    assert (await _save(ws, [floor(marks=[{"e": SENSOR, "x": 10, "y": 20}])], _rev(registry)))["success"]
    assert (await _set(ws, SENSOR, long))["success"] and _floors(registry)[0]["marks"][0]["name"] == long
    assert (await _save(ws, [floor(marks=[{"e": SENSOR, "x": 10, "y": 20, "name": long[:-1]}])], _rev(registry)))["success"]
    assert (await async_get_settings(hass)).display_names == {SENSOR: long[:-1]}
    too_long = await _save(ws, [floor(marks=[{"e": SENSOR, "x": 10, "y": 20, "name": long + "x"}])], _rev(registry))
    assert not too_long["success"] and too_long["error"]["code"] == "name_invalid"


async def test_with_several_systems_only_the_saved_plan_decides_the_display_name(hass: HomeAssistant, hass_ws_client) -> None:
    """Seit 1.137.0 ein Plan je Anlage: der zuletzt gespeicherte Plan zählt, der unveränderte Plan der anderen Anlage nicht."""
    house = await _system(hass)
    garage = await setup_alarm(hass, "Garage", zone_home=[SENSOR], zone_away=[SENSOR], zone_night=[], entry_sensors=[], sensors=[SENSOR])
    ws = await hass_ws_client(hass)
    registry = hass.data[DATA_PLANS]
    settings = await async_get_settings(hass)
    named = [floor(marks=[{"e": SENSOR, "x": 10, "y": 20, "name": "Küche"}])]
    assert (await _save(ws, named, 0, house.entry_id))["success"] and (await _save(ws, named, 0, garage.entry_id))["success"]
    assert settings.display_names == {SENSOR: "Küche"}
    # In der Garage ohne Namen gespeichert: der Anzeigename geht, auch auf dem Plan des Hauses
    assert (await _save(ws, [floor(marks=[{"e": SENSOR, "x": 10, "y": 20}])], registry.rev_of(garage.entry_id), garage.entry_id))["success"]
    assert settings.display_names == {} and "name" not in registry.floors_of(house.entry_id)[0]["marks"][0]


# ----- Anzeigename in Meldungen (1.138.0, Wunsch des Nutzers 2026-12-04) -----


@pytest.mark.parametrize("use", [True, False], ids=["Anzeigenamen verwenden", "ausgeschaltet"])
async def test_the_alarm_push_names_the_display_name(hass: HomeAssistant, hass_ws_client, use: bool) -> None:
    """Der Nutzer hat den Namen bewusst gewählt: die Alarmmeldung nennt ihn; mit ausgeschaltetem "Anzeigenamen verwenden" der Name von Home Assistant."""
    from pytest_homeassistant_custom_component.common import async_mock_service

    from .test_actions import _notify_settings
    from .test_alarm import call
    from .test_sensor_options import open_sensor

    pushes = async_mock_service(hass, "notify", "handy")
    await _system(hass, workflows={"home": [{"type": "notify"}]})
    ws = await hass_ws_client(hass)
    assert (await _set(ws, SENSOR, "Küchenfenster"))["success"]
    await (await async_get_settings(hass)).async_set_use_display_names(use)
    await _notify_settings(hass, hass_ws_client)
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, SENSOR)
    await hass.async_block_till_done()
    message = pushes[-1].data["message"]
    assert ("Küchenfenster" in message) is use and ("Fenster Küche" in message) is not use, message


async def test_the_name_for_messages_is_the_display_name_and_otherwise_the_sensor_name(hass: HomeAssistant, hass_ws_client) -> None:
    from custom_components.alarmageddon.devices import notify_name

    await _system(hass)
    ws = await hass_ws_client(hass)
    assert notify_name(hass, SENSOR) == "Fenster Küche"
    assert (await _set(ws, SENSOR, "Küchenfenster"))["success"]
    assert notify_name(hass, SENSOR) == "Küchenfenster" and notify_name(hass, OTHER) == OTHER


async def test_a_broken_setting_never_leaves_a_message_without_a_name(hass: HomeAssistant, monkeypatch) -> None:
    from custom_components.alarmageddon.const import DATA_SETTINGS
    from custom_components.alarmageddon.devices import notify_name

    await _system(hass)
    monkeypatch.setitem(hass.data, DATA_SETTINGS, object())  # ohne die erwarteten Felder
    assert notify_name(hass, SENSOR) == "Fenster Küche"
