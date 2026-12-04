"""
Code-Review 1.141.0, Teil E: WebSocket und Panel schneller, ohne dass sich für den Nutzer etwas ändert.

- Protokoll (`alarmageddon/log`): nur die Teile je Anlage, die sich geändert haben (M10)
- Pläne in `alarmageddon/data`: Stockwerke nur bei geänderter Revision (N17)
- Batterie und Empfang je Gerät ohne Lauf über die ganze Registry (N13)
- Statusentität rechnet je Schreiben einmal (N14)
- Liste der Zonensensoren wird nicht aufgezeichnet (N15)
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from homeassistant.components.recorder.db_schema import StateAttributes
from homeassistant.core import Event, HomeAssistant
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.alarmageddon import sensor as sensor_module
from custom_components.alarmageddon.const import DATA_PLANS, DOMAIN
from custom_components.alarmageddon.devices import battery_of, device_sensors

from .conftest import FRONT_DOOR, MOTION, WINDOW, setup_alarm
from .test_alarm import call, open_sensor

PARTS = ("events", "recordings", "incidents")


@pytest.fixture(autouse=True)
def _config_dir(hass: HomeAssistant, tmp_path: Path) -> None:
    """Bilder des Plans liegen in einer eigenen Ablage dieses Tests."""
    hass.config.config_dir = str(tmp_path)


async def _send(client, **msg):
    await client.send_json_auto_id(msg)
    reply = await client.receive_json()
    assert reply["success"], reply
    return reply["result"]


# ----- M10: Protokoll in Teilen -----


async def test_log_without_parts_delivers_everything_like_before(hass: HomeAssistant, hass_ws_client) -> None:
    """Ein Panel von vorher (ohne `parts`) bekommt jeden Teil jeder Anlage, wie bis 1.140.x."""
    await setup_alarm(hass, "Haus")
    await setup_alarm(hass, "Garage")
    client = await hass_ws_client(hass)
    first = await _send(client, type=f"{DOMAIN}/log")
    assert len(first["systems"]) == 2
    for system in first["systems"]:
        assert all(part in system for part in PARTS) and set(system["parts"]) == set(PARTS)
    await call(hass, "alarm_arm_away")
    again = await _send(client, type=f"{DOMAIN}/log", rev=first["rev"])
    assert all(all(part in system for part in PARTS) for system in again["systems"])


async def test_log_sends_only_the_parts_that_changed(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await setup_alarm(hass, "Haus", exit_delay_away=0, entry_delay_away=0)
    other = await setup_alarm(hass, "Garage")
    client = await hass_ws_client(hass)
    first = await _send(client, type=f"{DOMAIN}/log")
    parts = {s["entry_id"]: s["parts"] for s in first["systems"]}
    # Nichts geändert: wie bisher "unverändert"
    assert await _send(client, type=f"{DOMAIN}/log", rev=first["rev"], parts=parts) == {"unchanged": True, "rev": first["rev"]}
    # Scharfschalten: nur die Ereignisse dieser Anlage gehen mit, Aufzeichnungen, Vorfälle und die andere Anlage nicht
    await call(hass, "alarm_arm_away")
    second = await _send(client, type=f"{DOMAIN}/log", rev=first["rev"], parts=parts)
    mine = next(s for s in second["systems"] if s["entry_id"] == entry.entry_id)
    theirs = next(s for s in second["systems"] if s["entry_id"] == other.entry_id)
    assert mine["events"][0]["state"] == "armed_away" and "recordings" not in mine and "incidents" not in mine
    assert not any(part in theirs for part in PARTS) and theirs["parts"] == parts[other.entry_id]
    assert mine["title"] == "Haus" and mine["recording"] is False
    # Ein Alarm: die Aufzeichnung kommt mit, mit neuem Stand
    parts = {s["entry_id"]: s["parts"] for s in second["systems"]}
    await open_sensor(hass, WINDOW)
    third = await _send(client, type=f"{DOMAIN}/log", rev=second["rev"], parts=parts)
    mine = next(s for s in third["systems"] if s["entry_id"] == entry.entry_id)
    assert mine["recording"] is True and mine["recordings"][0]["sensor"] == WINDOW and mine["parts"]["recordings"] != parts[entry.entry_id]["recordings"]
    assert "incidents" not in mine
    # Zusammengesetzt ist es genau das, was ein Abruf ohne `parts` liefert
    full = await _send(client, type=f"{DOMAIN}/log")
    merged = []
    for system in third["systems"]:
        old = next(s for s in second["systems"] if s["entry_id"] == system["entry_id"])
        older = next(s for s in first["systems"] if s["entry_id"] == system["entry_id"])
        merged.append({**{p: (old[p] if p in old else older[p]) for p in PARTS}, **system})
    assert merged == full["systems"]


async def test_log_after_a_reload_sends_everything_again(hass: HomeAssistant, hass_ws_client) -> None:
    """Nach dem Neuladen zählen die Teile von vorne: die Kennung des Laufs im Stand verhindert, dass ein alter Stand gleich aussieht."""
    entry = await setup_alarm(hass, "Haus")
    client = await hass_ws_client(hass)
    first = await _send(client, type=f"{DOMAIN}/log")
    parts = {s["entry_id"]: s["parts"] for s in first["systems"]}
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    again = await _send(client, type=f"{DOMAIN}/log", rev="alt", parts=parts)
    system = again["systems"][0]
    assert all(part in system for part in PARTS) and system["parts"] != parts[entry.entry_id]


async def test_log_refuses_unknown_parts(hass: HomeAssistant, hass_ws_client) -> None:
    await setup_alarm(hass, "Haus")
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": f"{DOMAIN}/log", "parts": {"x": {"codes": "1"}}})
    assert (await client.receive_json())["error"]["code"] == "invalid_format"


# ----- N17: Pläne nur bei geänderter Revision -----


def _floor(name: str = "Erdgeschoss") -> dict:
    return {"id": "fl_000000000001", "name": name, "short": "EG", "image": None, "h": 700, "marks": [{"e": WINDOW, "x": 100, "y": 200}], "rooms": []}


async def test_data_leaves_out_floors_the_panel_already_has(hass: HomeAssistant, hass_ws_client) -> None:
    haus = await setup_alarm(hass, "Haus")
    garage = await setup_alarm(hass, "Garage")
    client = await hass_ws_client(hass)
    saved = await _send(client, type=f"{DOMAIN}/save_plans", entry_id=haus.entry_id, floors=[_floor()], base_rev=0)
    tag = saved["plans"]["tag"]
    assert tag and saved["plans"]["systems"][haus.entry_id]["floors"][0]["name"] == "Erdgeschoss"
    # Ohne Revisionen (Panel von vorher): alles
    full = (await _send(client, type=f"{DOMAIN}/data"))["plans"]
    assert full["systems"][haus.entry_id]["floors"] == saved["plans"]["systems"][haus.entry_id]["floors"]
    # Mit derselben Revision und Kennung: nur die Revision, Bereiche, Bilder und Grenzen bleiben
    same = (await _send(client, type=f"{DOMAIN}/data", plan_revs={haus.entry_id: 1}, plan_tag=tag))["plans"]
    assert same["systems"][haus.entry_id] == {"rev": 1}
    assert {k: v for k, v in same.items() if k != "systems"} == {k: v for k, v in full.items() if k != "systems"}
    # Andere Kennung (Neustart) oder andere Revision: die Stockwerke gehen mit
    for revs, sent_tag in (({haus.entry_id: 1}, "anders"), ({haus.entry_id: 0}, tag), ({haus.entry_id: 1}, None)):
        msg = {"type": f"{DOMAIN}/data", "plan_revs": revs, **({"plan_tag": sent_tag} if sent_tag else {})}
        plans = (await _send(client, **msg))["plans"]
        assert plans["systems"][haus.entry_id]["floors"] == full["systems"][haus.entry_id]["floors"], (revs, sent_tag)
    # Eine Änderung von einem anderen Gerät: die neue Revision und die neuen Stockwerke kommen, obwohl das Panel die alte nennt
    await _send(client, type=f"{DOMAIN}/save_plans", entry_id=haus.entry_id, floors=[_floor("Keller")], base_rev=1)
    plans = (await _send(client, type=f"{DOMAIN}/data", plan_revs={haus.entry_id: 1}, plan_tag=tag))["plans"]
    assert plans["systems"][haus.entry_id]["rev"] == 2 and plans["systems"][haus.entry_id]["floors"][0]["name"] == "Keller"
    # Eine Anlage, deren Revision das Panel nicht nennt, bekommt ihren Plan immer
    assert garage.entry_id not in plans["systems"] or "floors" in plans["systems"][garage.entry_id]


async def test_every_run_has_its_own_plan_tag(hass: HomeAssistant) -> None:
    """Eine Revision gilt nur im selben Lauf: ein neuer Lauf (Neustart) hat eine andere Kennung."""
    await setup_alarm(hass, "Haus")
    from custom_components.alarmageddon import plans as plans_module

    assert hass.data[DATA_PLANS].tag != plans_module.Plans(hass).tag


async def test_plan_revisions_must_be_numbers(hass: HomeAssistant, hass_ws_client) -> None:
    await setup_alarm(hass, "Haus")
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": f"{DOMAIN}/data", "plan_revs": {"x": "1"}})
    assert (await client.receive_json())["error"]["code"] == "invalid_format"


# ----- N13: Batterie und Empfang je Gerät -----


def _full_scan(hass: HomeAssistant) -> tuple[dict[str, str], dict[str, str]]:
    """Die Suche bis 1.140.x über die ganze Registry, als Massstab."""
    batteries: dict[str, str] = {}
    signals: dict[str, str] = {}
    for entry in er.async_get(hass).entities.values():
        if entry.domain != "sensor" or not entry.device_id or entry.disabled_by:
            continue
        device_class = entry.device_class or entry.original_device_class
        if device_class == "battery":
            batteries.setdefault(entry.device_id, entry.entity_id)
        elif device_class == "signal_strength" or any(k in entry.entity_id for k in ("_lqi", "linkquality", "_rssi")):
            signals.setdefault(entry.device_id, entry.entity_id)
    return batteries, signals


async def test_device_sensors_per_device_match_the_full_scan(hass: HomeAssistant) -> None:
    source = MockConfigEntry(domain="test")
    source.add_to_hass(hass)
    dev_reg = dr.async_get(hass)
    ent_reg = er.async_get(hass)
    devices = [dev_reg.async_get_or_create(config_entry_id=source.entry_id, identifiers={("test", f"d{i}")}) for i in range(4)]
    # Gerät 0: zwei Batterien und Empfang als LQI und RSSI (Zigbee); Gerät 1: Signalstärke und eine abgeschaltete Batterie; Gerät 2: nichts davon
    ent_reg.async_get_or_create("sensor", "test", "b0a", device_id=devices[0].id, original_device_class="battery", suggested_object_id="d0_batterie")
    ent_reg.async_get_or_create("sensor", "test", "b0b", device_id=devices[0].id, original_device_class="battery", suggested_object_id="d0_batterie_2")
    ent_reg.async_get_or_create("sensor", "test", "l0", device_id=devices[0].id, suggested_object_id="d0_lqi")
    ent_reg.async_get_or_create("sensor", "test", "r0", device_id=devices[0].id, suggested_object_id="d0_rssi")
    ent_reg.async_get_or_create("binary_sensor", "test", "x0", device_id=devices[0].id, original_device_class="battery", suggested_object_id="d0_leer")
    ent_reg.async_get_or_create("sensor", "test", "s1", device_id=devices[1].id, original_device_class="signal_strength", suggested_object_id="d1_signal")
    ent_reg.async_get_or_create("sensor", "test", "b1", device_id=devices[1].id, original_device_class="battery", suggested_object_id="d1_batterie",
                                disabled_by=er.RegistryEntryDisabler.USER)
    ent_reg.async_get_or_create("sensor", "test", "t2", device_id=devices[2].id, original_device_class="temperature", suggested_object_id="d2_temperatur")
    # Gerät 3: zuerst eine eigene Geräteklasse "signal_strength", danach eine Batterie mit eigener Klasse (device_class vor original_device_class)
    ent_reg.async_get_or_create("sensor", "test", "b3", device_id=devices[3].id, suggested_object_id="d3_wert")
    ent_reg.async_update_entity("sensor.d3_wert", device_class="battery")
    ids = [d.id for d in devices] + ["gibt_es_nicht"]
    assert device_sensors(hass, ids) == _full_scan(hass)
    # Eine geänderte Entität rückt im Index des Geräts ans Ende, in der Registry nicht: gewählt wird weiter der erste in der Registry
    ent_reg.async_update_entity("sensor.d0_batterie", name="Batterie neu")
    ent_reg.async_update_entity("sensor.d0_lqi", name="LQI neu")
    await hass.async_block_till_done()
    assert device_sensors(hass, ids) == _full_scan(hass)
    batteries, signals = device_sensors(hass, ids)
    assert batteries[devices[0].id] == "sensor.d0_batterie" and signals[devices[0].id] == "sensor.d0_lqi"
    # Neu, entfernt, umbenannt: die gemerkte Reihenfolge folgt der Registry
    ent_reg.async_remove("sensor.d0_batterie")
    ent_reg.async_update_entity("sensor.d0_lqi", new_entity_id="sensor.d0_lqi_neu")
    ent_reg.async_get_or_create("sensor", "test", "b2", device_id=devices[2].id, original_device_class="battery", suggested_object_id="d2_batterie")
    await hass.async_block_till_done()
    assert device_sensors(hass, ids) == _full_scan(hass)
    # Nur die genannten Geräte
    assert device_sensors(hass, [devices[1].id]) == ({}, {devices[1].id: "sensor.d1_signal"})
    assert device_sensors(hass, []) == ({}, {})


async def test_device_sensors_read_only_the_named_devices(hass: HomeAssistant, monkeypatch) -> None:
    """Der Lauf über die ganze Registry ist weg: gelesen wird nur der Index der genannten Geräte."""
    source = MockConfigEntry(domain="test")
    source.add_to_hass(hass)
    device = dr.async_get(hass).async_get_or_create(config_entry_id=source.entry_id, identifiers={("test", "d")})
    er.async_get(hass).async_get_or_create("sensor", "test", "b", device_id=device.id, original_device_class="battery", suggested_object_id="d_batterie")
    entities = er.async_get(hass).entities

    def forbidden(*_args, **_kwargs):
        raise AssertionError("ganze Registry gelesen")

    with monkeypatch.context() as patch:
        patch.setattr(type(entities), "values", forbidden)
        patch.setattr(type(entities), "__iter__", forbidden)
        assert device_sensors(hass, [device.id]) == ({device.id: "sensor.d_batterie"}, {})


async def test_battery_of_is_unchanged(hass: HomeAssistant) -> None:
    source = MockConfigEntry(domain="test")
    source.add_to_hass(hass)
    device = dr.async_get(hass).async_get_or_create(config_entry_id=source.entry_id, identifiers={("test", "fenster")})
    ent_reg = er.async_get(hass)
    ent_reg.async_get_or_create("binary_sensor", "test", "f", device_id=device.id, original_device_class="window", suggested_object_id="fenster_bad")
    ent_reg.async_get_or_create("sensor", "test", "fb", device_id=device.id, original_device_class="battery", suggested_object_id="fenster_bad_batterie")
    assert battery_of(hass, {"binary_sensor.fenster_bad", "binary_sensor.ohne_geraet"}) == {"binary_sensor.fenster_bad": "sensor.fenster_bad_batterie"}


# ----- N14: Statusentität rechnet einmal je Schreiben -----


async def test_status_sensor_computes_once_per_write_with_the_same_values(hass: HomeAssistant, monkeypatch) -> None:
    await setup_alarm(hass, "Haus")
    calls = {"problems": 0, "selftest": 0}
    problems, selftest = sensor_module.StatusSensor._problems, sensor_module.StatusSensor._selftest

    def counted_problems(self):
        calls["problems"] += 1
        return problems(self)

    def counted_selftest(self):
        calls["selftest"] += 1
        return selftest(self)

    monkeypatch.setattr(sensor_module.StatusSensor, "_problems", counted_problems)
    monkeypatch.setattr(sensor_module.StatusSensor, "_selftest", counted_selftest)
    hass.states.async_set(MOTION, "unavailable")
    await hass.async_block_till_done()
    state = hass.states.get("sensor.haus_status")
    assert calls == {"problems": 1, "selftest": 1}
    assert int(state.state) == 1 and state.attributes["offline"] == [MOTION] and state.attributes["alarm"] is False
    # Dieselben Werte wie frisch gerechnet
    entity = hass.data["entity_components"]["sensor"].get_entity("sensor.haus_status")
    assert entity._now is None
    assert str(entity.native_value) == state.state
    assert {k: v for k, v in entity.extra_state_attributes.items()} == {k: v for k, v in state.attributes.items() if k in entity.extra_state_attributes}
    # Ohne Änderung: einmal gerechnet für den Vergleich, nicht geschrieben
    calls.update(problems=0, selftest=0)
    before = hass.states.get("sensor.haus_status").last_reported
    hass.states.async_set(MOTION, "unavailable", {"neu": 1})
    await hass.async_block_till_done()
    assert calls == {"problems": 1, "selftest": 1} and hass.states.get("sensor.haus_status").last_reported == before
    calls.update(problems=0, selftest=0)
    hass.states.async_set(FRONT_DOOR, "unavailable")
    await hass.async_block_till_done()
    assert calls == {"problems": 1, "selftest": 1} and hass.states.get("sensor.haus_status").state == "2"


# ----- N15: Liste der Zonensensoren nicht aufgezeichnet -----


async def test_zone_sensor_list_is_not_recorded_but_open_sensors_are(hass: HomeAssistant) -> None:
    await setup_alarm(hass, "Haus")
    await open_sensor(hass, WINDOW)
    state = hass.states.get("binary_sensor.haus_zone_away")
    assert state.attributes["sensors"] == [FRONT_DOOR, WINDOW, MOTION] and state.attributes["open_sensors"] == [WINDOW]
    event = Event("state_changed", {"entity_id": state.entity_id, "old_state": None, "new_state": state})
    recorded = json.loads(StateAttributes.shared_attrs_bytes_from_event(event, None))
    assert "sensors" not in recorded and recorded["open_sensors"] == [WINDOW]
