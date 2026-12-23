"""
2.40.0 (Review LOG-08): eigene Entitäten von Alarmageddon in einer Zone.

"Bereit zum Scharfschalten" in seiner eigenen Zone schaltete sich endlos selbst um (rund 12'000 Zustandswechsel je Sekunde). Zusagen:
- Im Optionsdialog sind eigene Entitäten nicht wählbar, das Speichern der Zonen lehnt sie ab.
- Eine Einrichtung oder ein Backup mit so einem Eintrag lädt weiter; der Eintrag fällt weg, alles übrige bleibt.
"""

from __future__ import annotations

import asyncio
from typing import Any

import pytest
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant, callback
from homeassistant.data_entry_flow import FlowResultType, InvalidData
from homeassistant.helpers.event import async_track_state_change_event

from custom_components.alarmageddon.const import DOMAIN
from custom_components.alarmageddon.systems import without_own

from .conftest import FRONT_DOOR, MOTION, WINDOW, options, setup_alarm
from .test_config_flow import _sections
from .test_selftest import ws

READY = "binary_sensor.haus_ready_to_arm_home"
WITH_OWN = {
    "zone_home": [FRONT_DOOR, READY], "zone_away": [FRONT_DOOR, READY, MOTION], "entry_sensors": [FRONT_DOOR, READY], "sensors": [WINDOW, READY],
    "sensor_options": {READY: {"always": True}, WINDOW: {"always": True}}, "sensor_modes": {"home": {READY: {"always": True}, WINDOW: {"always": True}}, "away": {READY: {"always": True}}},
}
CLEANED = {
    "zone_home": [FRONT_DOOR], "zone_away": [FRONT_DOOR, MOTION], "entry_sensors": [FRONT_DOOR], "sensors": [WINDOW],
    "sensor_options": {WINDOW: {"always": True}}, "sensor_modes": {"home": {WINDOW: {"always": True}}},
}


def _changes(hass: HomeAssistant) -> list[Any]:
    seen: list[Any] = []
    async_track_state_change_event(hass, [READY], callback(lambda event: seen.append(event.data["new_state"])))
    return seen


async def _turns(entry: Any) -> None:
    """Begrenzt warten: `async_block_till_done` käme bei einer Schleife nie zurück."""
    for _ in range(200):
        await asyncio.sleep(0)
    for _ in range(20):
        await asyncio.sleep(0.01)
    assert entry.state is ConfigEntryState.LOADED


async def test_a_stored_own_entity_is_dropped_without_a_loop(hass: HomeAssistant) -> None:
    entry = await setup_alarm(hass)
    assert hass.states.get(READY).state == "on"
    seen = _changes(hass)
    members: list[str] = []

    @callback
    def note(event: Any) -> None:
        if (new := event.data["new_state"]) is not None:
            members.extend(new.attributes.get("sensors", []))

    async_track_state_change_event(hass, ["binary_sensor.haus_zone_home"], note)
    hass.config_entries.async_update_entry(entry, options={**entry.options, **WITH_OWN})  # wie eine ältere Einrichtung oder ein Backup
    await _turns(entry)
    assert len(seen) < 10, len(seen)
    assert set(members) == {FRONT_DOOR}  # schon vor dem Laden der Entitäten weg: keine hängt je an sich selbst
    assert {key: entry.options[key] for key in CLEANED} == CLEANED
    assert hass.states.get(READY).state == "on" and hass.states.get("binary_sensor.haus_zone_home").attributes["sensors"] == [FRONT_DOOR]


async def test_an_own_entity_that_is_not_registered_yet_is_dropped_too(hass: HomeAssistant) -> None:
    """Ein Backup auf einem neuen Home Assistant: die Entität entsteht erst beim Laden der Anlage."""
    from pytest_homeassistant_custom_component.common import MockConfigEntry

    hass.states.async_set(FRONT_DOOR, "off")
    seen = _changes(hass)
    entry = MockConfigEntry(domain=DOMAIN, title="Haus", data={"name": "Haus"}, options=options(**WITH_OWN))
    entry.add_to_hass(hass)
    assert await asyncio.wait_for(hass.config_entries.async_setup(entry.entry_id), 10)
    before = len(seen)
    await _turns(entry)
    assert len(seen) - before < 10, len(seen)
    assert {key: entry.options[key] for key in CLEANED} == CLEANED
    hass.states.async_set(FRONT_DOOR, "on")
    await hass.async_block_till_done()
    assert hass.states.get(READY).attributes["blocking_sensors"] == [FRONT_DOOR]


async def test_nothing_changes_without_an_own_entity(hass: HomeAssistant) -> None:
    entry = await setup_alarm(hass)
    before = dict(entry.options)
    await hass.config_entries.async_reload(entry.entry_id)
    assert dict(entry.options) == before


async def test_a_damaged_list_stays_as_it_is(hass: HomeAssistant) -> None:
    await setup_alarm(hass)
    damaged = {"zone_home": [READY, {"entity": "x"}, ["y"], None], "zone_away": "x", "sensor_options": [READY], "sensor_modes": {"home": None, "away": {}}}
    assert without_own(hass, damaged) == {**damaged, "zone_home": [{"entity": "x"}, ["y"], None]}


async def test_the_options_dialog_never_takes_an_own_entity(hass: HomeAssistant) -> None:
    entry = await setup_alarm(hass)
    await setup_alarm(hass, "Garage")
    result = await hass.config_entries.options.async_init(entry.entry_id)
    for own in (READY, "binary_sensor.haus_zone_home", "binary_sensor.garage_ready_to_arm_home"):
        with pytest.raises(InvalidData):
            await hass.config_entries.options.async_configure(result["flow_id"], _sections(zones={"zone_home": [WINDOW, own]}))
        with pytest.raises(InvalidData):
            await hass.config_entries.options.async_configure(result["flow_id"], _sections(delays={"entry_sensors": [own]}))
    result = await hass.config_entries.options.async_configure(result["flow_id"], _sections())
    assert result["type"] is FlowResultType.CREATE_ENTRY


async def test_the_options_dialog_can_be_saved_with_an_older_own_entity(hass: HomeAssistant) -> None:
    """Der Eintrag einer zweiten Anlage, die beim Laden noch nicht da war: der Dialog schlägt ihn nicht mehr vor, sonst liesse er sich nie speichern."""
    entry = await setup_alarm(hass, zone_home=[WINDOW, "binary_sensor.garage_ready_to_arm_home"])
    await setup_alarm(hass, "Garage")
    assert "binary_sensor.garage_ready_to_arm_home" in entry.options["zone_home"]
    result = await hass.config_entries.options.async_init(entry.entry_id)
    zones = result["data_schema"].schema["zones"].schema
    assert next(key.default() for key in zones.schema if key == "zone_home") == [WINDOW]


async def test_saving_the_zones_rejects_a_new_own_entity_and_drops_an_older_one(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await setup_alarm(hass, zone_home=[WINDOW, "binary_sensor.garage_ready_to_arm_home"], entry_sensors=[])
    await setup_alarm(hass, "Garage")
    client = await hass_ws_client(hass)
    save = {"type": f"{DOMAIN}/save_zones", "entry_id": entry.entry_id, "zones": {"home": [WINDOW], "away": [WINDOW]}, "entry_sensors": []}
    before = dict(entry.options)
    for change in (
        {"zones": {"home": [WINDOW, READY]}},
        {"zones": {"home": [WINDOW, READY]}, "entry_sensors": [READY]},
        {"sensors": [READY]},
        {"sensor_options": {READY: {"always": True}}},
        {"sensor_modes": {"home": {READY: {"always": True}}}},
    ):
        answer = await ws(client, **{**save, **change})
        assert not answer["success"] and answer["error"]["code"] == "invalid_entity" and "Alarmageddon" in answer["error"]["message"], change
    assert dict(entry.options) == before
    # Der ältere Eintrag, den das Panel nicht zeigt, hält das Speichern nie auf: er fällt still weg, auch aus einem Modus, der in der Anfrage fehlt
    assert (await ws(client, **{**save, "zones": {"away": [WINDOW, "binary_sensor.garage_ready_to_arm_home"]}}))["success"]
    assert entry.options["zone_home"] == [WINDOW] and entry.options["zone_away"] == [WINDOW]
    await hass.async_block_till_done()


async def test_saving_unchanged_zones_drops_an_older_own_entity_too(hass: HomeAssistant, hass_ws_client) -> None:
    """Sonst ändert sich nichts, die Anlage lädt nicht neu, und das Aufräumen beim Laden käme erst nach dem nächsten Neustart."""
    garage = "binary_sensor.garage_ready_to_arm_home"
    entry = await setup_alarm(hass, zone_home=[WINDOW, garage], zone_away=[WINDOW], entry_sensors=[])
    await setup_alarm(hass, "Garage")
    client = await hass_ws_client(hass)
    answer = await ws(client, type=f"{DOMAIN}/save_zones", entry_id=entry.entry_id, zones={"home": [WINDOW, garage], "away": [WINDOW]}, entry_sensors=[])
    assert answer["success"] and answer["result"]["reload"] is True
    assert entry.options["zone_home"] == [WINDOW]
    await hass.async_block_till_done()
