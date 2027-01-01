"""Schalter "Eingangsverzögerung" je Modus (2.47.1, Issue 5): bis 2.47.0 galt er trotz "Einstellungen pro Modus" immer für alle Modi."""

from __future__ import annotations

import pytest
from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.core import HomeAssistant

from .conftest import FRONT_DOOR, MOTION, WINDOW, setup_alarm
from .test_alarm import call, open_sensor, state
from .test_config_flow import _sections

PENDING, TRIGGERED = AlarmControlPanelState.PENDING, AlarmControlPanelState.TRIGGERED


async def settle_off(hass: HomeAssistant) -> None:
    hass.states.async_set(FRONT_DOOR, "off")
    await hass.async_block_till_done()


async def _ws(client, **msg):
    await client.send_json_auto_id(msg)
    return await client.receive_json()


@pytest.mark.parametrize(("common", "modes", "home", "away"), [
    ([FRONT_DOOR], {"home": {FRONT_DOOR: {"entry": False}}}, TRIGGERED, PENDING),
    ([], {"away": {FRONT_DOOR: {"entry": True}}}, TRIGGERED, PENDING),
    ([FRONT_DOOR], {"home": {FRONT_DOOR: {"open_ok": True}}}, PENDING, PENDING),
])
async def test_switch_per_mode(hass: HomeAssistant, common, modes, home, away) -> None:
    """Der eigene Wert gilt nur in seinem Modus, in beide Richtungen; ohne eigenen Wert gilt der für alle Modi."""
    await setup_alarm(hass, exit_delay_away=0, entry_sensors=common, per_mode_sensors=True, sensor_modes=modes)
    for service, expected in (("alarm_arm_home", home), ("alarm_arm_away", away)):
        await call(hass, service)
        await open_sensor(hass, FRONT_DOOR)
        assert state(hass) == expected, service
        await call(hass, "alarm_disarm")
        await settle_off(hass)


async def test_switch_per_mode_is_ignored_when_off(hass: HomeAssistant) -> None:
    await setup_alarm(hass, exit_delay_away=0, entry_sensors=[FRONT_DOOR], sensor_modes={"away": {FRONT_DOOR: {"entry": False}}})
    await call(hass, "alarm_arm_away")
    await open_sensor(hass, FRONT_DOOR)
    assert state(hass) == PENDING


@pytest.mark.parametrize("own", [{"entry": "false"}, {"entry": 1}, {"entry": None}, "kaputt"])
async def test_invalid_switch_counts_as_not_set(hass: HomeAssistant, own) -> None:
    """Beschädigte Ablage: im Zweifel der Wert für alle Modi (hier keine Verzögerung, also sofort Alarm)."""
    await setup_alarm(hass, exit_delay_away=0, entry_sensors=[], per_mode_sensors=True, sensor_modes={"away": {FRONT_DOOR: own}})
    await call(hass, "alarm_arm_away")
    await open_sensor(hass, FRONT_DOOR)
    assert state(hass) == TRIGGERED


async def test_longest_entry_delay_follows_the_switch(hass: HomeAssistant, hass_ws_client) -> None:
    """Das Panel zeigt den Punkt "Eingangsverzögerung läuft" nur in einem Modus, in dem eine laufen kann."""
    await setup_alarm(hass, entry_delay=30, entry_sensors=[FRONT_DOOR], per_mode_sensors=True, sensor_modes={"home": {FRONT_DOOR: {"entry": False}}, "away": {WINDOW: {"entry": True, "entry_delay": 50}}})
    system = (await _ws(await hass_ws_client(hass), type="alarmageddon/data"))["result"]["systems"][0]
    assert system["entry_delay_max"] == {"home": 0, "away": 50}


async def test_saved_loaded_and_in_the_backup(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await setup_alarm(hass)
    client = await hass_ws_client(hass)
    modes = {"home": {FRONT_DOOR: {"entry": False}}, "away": {WINDOW: {"entry": True}}}
    save = {"type": "alarmageddon/save_zones", "entry_id": entry.entry_id, "zones": {"home": [FRONT_DOOR, WINDOW], "away": [FRONT_DOOR, WINDOW]}, "entry_sensors": [FRONT_DOOR], "per_mode_sensors": True}
    assert (await _ws(client, **save, sensor_modes=modes))["success"]
    await hass.async_block_till_done()
    assert entry.options["sensor_modes"] == modes
    assert (await _ws(client, type="alarmageddon/data"))["result"]["systems"][0]["sensor_modes"] == modes
    exported = (await _ws(client, type="alarmageddon/export"))["result"]
    hass.config_entries.async_update_entry(entry, options={**entry.options, "sensor_modes": {}})
    await hass.async_block_till_done()
    assert (await _ws(client, type="alarmageddon/import", data=exported))["success"]
    await hass.async_block_till_done()
    assert entry.options["sensor_modes"] == modes
    # Nur ja oder nein, und nur je Modus: für alle Modi ist der Wert die Liste der Eingangssensoren
    assert not (await _ws(client, **save, sensor_modes={"home": {FRONT_DOOR: {"entry": "nein"}}}))["success"]
    assert not (await _ws(client, **save, sensor_options={FRONT_DOOR: {"entry": True}}))["success"]


async def test_applying_presets_keeps_the_switch(hass: HomeAssistant, hass_ws_client) -> None:
    """ "Auf Sensoren anwenden" löscht nur Werte der Voreinstellungen; die Eingangsverzögerung ist keine."""
    hass.states.async_set(MOTION, "off", {"device_class": "motion"})
    entry = await setup_alarm(hass, per_mode_sensors=True, sensor_modes={"away": {MOTION: {"entry": True, "confirm": True}}})
    client = await hass_ws_client(hass)
    assert (await _ws(client, type="alarmageddon/save_presets", presets={"motion": []}, reset_sensors=["motion"]))["success"]
    await hass.async_block_till_done()
    assert entry.options["sensor_modes"] == {"away": {MOTION: {"entry": True}}}


async def test_options_dialog_applies_a_change_to_all_modes(hass: HomeAssistant) -> None:
    """Der Dialog von Home Assistant kennt nur einen Wert für alle Modi: wer dort dazukommt oder wegfällt, verliert den eigenen Wert je Modus."""
    modes = {"home": {FRONT_DOOR: {"entry": False}}, "away": {WINDOW: {"entry": False, "confirm": True}}}
    entry = await setup_alarm(hass, entry_sensors=[FRONT_DOOR], per_mode_sensors=True, sensor_modes=modes)
    for chosen, expected in (([FRONT_DOOR], modes), ([WINDOW], {"away": {WINDOW: {"confirm": True}}})):
        result = await hass.config_entries.options.async_init(entry.entry_id)
        result = await hass.config_entries.options.async_configure(result["flow_id"], _sections(delays={"entry_sensors": chosen}))
        assert result["type"] == "create_entry"
        assert entry.options["sensor_modes"] == expected
