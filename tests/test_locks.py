"""
Schlösser als reine Anzeige (1.149.0, Entscheid des Nutzers 2026-12-05): ein Schloss (Domain lock) gehört in eine eigene Liste der Anlage,
steht in Übersicht, Plan und Sensoransicht, zählt für die Wartung, ist aber nie ein Auslöser, nie in einer Zone, und Alarmageddon ruft nie
einen Dienst eines Schlosses auf.
"""

from __future__ import annotations

from datetime import timedelta
from typing import Any

import pytest
import voluptuous as vol
from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed, async_mock_service

from custom_components.alarmageddon import plans as pl
from custom_components.alarmageddon import sensor_history
from custom_components.alarmageddon.config_flow import default_options
from custom_components.alarmageddon.const import CONF_LOCKS, DATA_MAINTENANCE, DATA_SELFTEST, DATA_SETTINGS, DOMAIN, MAX_LOCKS
from custom_components.alarmageddon.last_change import binary_state, is_real_change, lock_state
from custom_components.alarmageddon.schemas import valid_locks
from custom_components.alarmageddon.settings import valid_display_names, valid_exclude

from .conftest import FRONT_DOOR, MOTION, WINDOW, setup_alarm
from .test_alarm import call, state

LOCK = "lock.haustuer"
CELLAR = "lock.keller"
BAT_LOCK = "sensor.haustuer_schloss_batterie"
_ids = iter(range(1, 100000))


async def _ws(client, **msg: Any) -> dict[str, Any]:
    await client.send_json({"id": next(_ids), **msg})
    return await client.receive_json()


def _zones(entry, **extra: Any) -> dict[str, Any]:
    return {"type": f"{DOMAIN}/save_zones", "entry_id": entry.entry_id, "zones": {"home": [FRONT_DOOR, WINDOW], "away": [FRONT_DOOR, WINDOW, MOTION], "night": [FRONT_DOOR, WINDOW]},
            "entry_sensors": [FRONT_DOOR], **extra}


def _lock(hass: HomeAssistant, entity_id: str = LOCK, value: str = "locked", name: str = "Haustür Schloss") -> None:
    hass.states.async_set(entity_id, value, {"friendly_name": name})


def _device(hass: HomeAssistant, entity_id: str, battery: str) -> None:
    """Schloss und Batteriesensor am selben Gerät, wie es jede Integration anlegt."""
    entry = MockConfigEntry(domain="test")
    entry.add_to_hass(hass)
    device = dr.async_get(hass).async_get_or_create(config_entry_id=entry.entry_id, identifiers={("test", entity_id)})
    reg = er.async_get(hass)
    domain, object_id = entity_id.split(".")
    reg.async_get_or_create(domain, "test", object_id, device_id=device.id, suggested_object_id=object_id)
    reg.async_get_or_create("sensor", "test", f"{object_id}_bat", device_id=device.id, original_device_class="battery", suggested_object_id=battery.split(".")[1])


def _forbid_lock_services(hass: HomeAssistant) -> list:
    """Jeder Dienst der Domain lock, den irgendwer aufruft, landet in dieser Liste: sie muss leer bleiben."""
    calls: list = []
    for service in ("lock", "unlock", "open"):
        calls_of = async_mock_service(hass, "lock", service)
        calls.append(calls_of)
    return calls


def _called(calls: list) -> list:
    return [c for group in calls for c in group]


# ----- Speichern: strenge Prüfung -----


async def test_locks_are_saved_listed_and_never_seen_by_the_alarm(hass: HomeAssistant, hass_ws_client) -> None:
    _lock(hass)
    _lock(hass, CELLAR, "unlocked", "Kellertür Schloss")
    entry = await setup_alarm(hass)
    client = await hass_ws_client(hass)
    reply = await _ws(client, **_zones(entry, locks=[LOCK, CELLAR, LOCK]))
    assert reply["success"], reply
    await hass.async_block_till_done()
    assert entry.options[CONF_LOCKS] == [LOCK, CELLAR]
    ctl = entry.runtime_data.controller
    assert ctl.locks() == {LOCK, CELLAR}
    # Nie ein Sensor der Anlage: keine Zone, nicht "immer aktiv", nicht in all_sensors()
    assert not {LOCK, CELLAR} & ctl.all_sensors() and not {LOCK, CELLAR} & ctl.always_sensors()
    assert all(LOCK not in ctl.zone(mode) for mode in ctl.modes)
    data = (await _ws(client, type=f"{DOMAIN}/data"))["result"]
    assert data["systems"][0]["locks"] == [LOCK, CELLAR]
    assert data["sensors"][LOCK]["type"] == "lock" and data["sensors"][LOCK]["kind"] == "state" and data["sensors"][LOCK]["name"] == "Haustür Schloss"
    # Unabhängig von der Überwachung (Standard aus)
    assert data["systems"][0]["monitor_enabled"] is False


@pytest.mark.parametrize("bad", [FRONT_DOOR, "switch.steckdose", "siren.flur", "sensor.temperatur", "lock.Gross", "lock.a b", "lock.", "alarm_control_panel.haus"])
async def test_only_the_lock_domain_is_accepted(hass: HomeAssistant, hass_ws_client, bad: str) -> None:
    entry = await setup_alarm(hass)
    client = await hass_ws_client(hass)
    reply = await _ws(client, **_zones(entry, locks=[LOCK, bad]))
    assert reply["success"] is False and reply["error"]["code"] == "invalid_entity"
    assert CONF_LOCKS not in entry.options


async def test_at_most_max_locks(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await setup_alarm(hass)
    client = await hass_ws_client(hass)
    many = [f"lock.tuer_{i}" for i in range(MAX_LOCKS + 1)]
    assert (await _ws(client, **_zones(entry, locks=many)))["success"] is False
    assert (await _ws(client, **_zones(entry, locks=many[:MAX_LOCKS])))["success"] is True


@pytest.mark.parametrize("key", ["zones", "entry_sensors", "sensors", "sensor_options"])
async def test_a_lock_never_gets_into_a_zone_or_the_sensor_lists(hass: HomeAssistant, hass_ws_client, key: str) -> None:
    """Zonen, Eingangssensoren, die Liste "sensors" und die Optionen des Alarms nehmen weiterhin nur binary_sensor."""
    _lock(hass)
    entry = await setup_alarm(hass)
    client = await hass_ws_client(hass)
    msg = _zones(entry)
    if key == "zones":
        msg["zones"]["away"] = [*msg["zones"]["away"], LOCK]
    elif key == "entry_sensors":
        msg["entry_sensors"] = [FRONT_DOOR, LOCK]
    elif key == "sensors":
        msg["sensors"] = [LOCK]
    else:
        msg["sensor_options"] = {LOCK: {"always": True}}
    assert (await _ws(client, **msg))["success"] is False


async def test_a_stored_value_that_is_no_lock_never_counts(hass: HomeAssistant) -> None:
    """Stünde in den Optionen etwas anderes als ein Schloss (von Hand geändert, beschädigt), zählt es nie und macht die Anlage nicht unbrauchbar."""
    entry = await setup_alarm(hass, locks=[LOCK, "switch.steckdose", FRONT_DOOR, 7, None, "lock.Gross"])
    assert entry.runtime_data.controller.locks() == {LOCK}
    broken = await setup_alarm(hass, "Garage", locks="lock.haustuer")
    assert broken.runtime_data.controller.locks() == set()
    assert state(hass) == AlarmControlPanelState.DISARMED


def test_backup_schema_checks_the_list() -> None:
    assert valid_locks([LOCK, CELLAR, LOCK]) == [LOCK, CELLAR]
    for bad in ([FRONT_DOOR], ["switch.x"], ["lock.Gross"], [7], "lock.haustuer", [f"lock.t{i}" for i in range(MAX_LOCKS + 1)]):
        with pytest.raises(vol.Invalid):
            valid_locks(bad)


# ----- Nie ein Auslöser, nie ein Dienst -----


async def test_a_lock_never_triggers_never_blocks_arming_and_no_lock_service_is_called(hass: HomeAssistant, hass_ws_client, freezer) -> None:
    _lock(hass, value="unlocked")
    calls = _forbid_lock_services(hass)
    entry = await setup_alarm(hass, locks=[LOCK], exit_delay_away=0)
    client = await hass_ws_client(hass)
    # Scharfschalten mit entriegeltem Schloss: nichts hält es auf
    await call(hass, "alarm_arm_away")
    await hass.async_block_till_done()
    assert state(hass) == AlarmControlPanelState.ARMED_AWAY
    # Jeder Zustand des Schlosses im scharfen Zustand: nie eine Eingangsverzögerung, nie ein Alarm
    for value in ("locked", "unlocking", "unlocked", "open", "opening", "locking", "jammed", "unavailable", "unknown", "locked", "unlocked"):
        _lock(hass, value=value)
        await hass.async_block_till_done()
        assert state(hass) == AlarmControlPanelState.ARMED_AWAY, value
    freezer.tick(timedelta(hours=2))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert state(hass) == AlarmControlPanelState.ARMED_AWAY
    # Selbsttest, Wartung, Abruf der Daten und des Verlaufs: nur lesen
    hass.data[DATA_SELFTEST].async_run()
    hass.data[DATA_MAINTENANCE].async_check()
    assert (await _ws(client, type=f"{DOMAIN}/data"))["success"]
    await _ws(client, type=f"{DOMAIN}/sensor_history", entity_id=LOCK, kind="state", hours=24)
    await call(hass, "alarm_disarm")
    await hass.async_block_till_done()
    assert _called(calls) == []
    assert entry.runtime_data.controller.locks() == {LOCK}


async def test_recording_a_lock_change_never_raises(hass: HomeAssistant, monkeypatch, caplog) -> None:
    """Das Mitschreiben für die Anzeige steht im try: ein Fehler darin berührt die Anlage nie."""
    _lock(hass)
    entry = await setup_alarm(hass, locks=[LOCK])
    ctl = entry.runtime_data.controller

    def boom(*_args: Any) -> None:
        raise RuntimeError("kaputt")

    monkeypatch.setattr(ctl.stats, "note", boom)
    _lock(hass, value="unlocked")
    await hass.async_block_till_done()
    assert state(hass) == AlarmControlPanelState.DISARMED
    # Der Zustand allein beweist nichts: ohne das eigene try finge Home Assistant den Fehler im Zuhörer ab, die Anlage bliebe ebenso deaktiviert
    assert "recording the change of lock" in caplog.text


# ----- Zustand wie ein Ja/Nein-Sensor: Verlauf und "seit" -----


def test_lock_states_read_like_a_binary_sensor() -> None:
    assert lock_state("locked") == "off"
    for value in ("unlocked", "open", "opening", "unlocking", "locking", "jammed"):
        assert lock_state(value) == "on", value
    assert lock_state("unavailable") == "unavailable" and lock_state("unknown") == "unknown" and lock_state(None) is None
    # Nur ein Schloss wird umgerechnet
    assert binary_state(LOCK, "locked") == "off" and binary_state(FRONT_DOOR, "locked") == "locked" and binary_state(FRONT_DOOR, "on") == "on"
    # Entriegeln über "wird entriegelt" ist ein Wechsel, die Rückkehr aus "nicht verfügbar" nie
    assert is_real_change(lock_state("locked"), lock_state("unlocking")) and not is_real_change(lock_state("unlocking"), lock_state("unlocked"))
    assert not is_real_change(lock_state("unavailable"), lock_state("locked"))


async def test_a_real_change_is_remembered_for_since_and_counted(hass: HomeAssistant, freezer) -> None:
    _lock(hass)
    entry = await setup_alarm(hass, locks=[LOCK])
    settings = hass.data[DATA_SETTINGS]
    assert LOCK not in settings.last_changes
    # Rückkehr aus "nicht verfügbar": kein Wechsel
    _lock(hass, value="unavailable")
    await hass.async_block_till_done()
    _lock(hass, value="locked")
    await hass.async_block_till_done()
    assert LOCK not in settings.last_changes
    freezer.tick(timedelta(minutes=5))
    _lock(hass, value="unlocked")
    await hass.async_block_till_done()
    opened = settings.last_changes[LOCK]
    assert opened == hass.states.get(LOCK).last_changed.isoformat()
    # Stundenwerte der Sensoransicht: eine Auslösung (verriegelt -> entriegelt)
    stats = entry.runtime_data.controller.stats
    assert sum(row[0] for row in stats.data.get(LOCK, {}).values()) == 1
    freezer.tick(timedelta(minutes=5))
    _lock(hass, value="locked")
    await hass.async_block_till_done()
    assert settings.last_changes[LOCK] > opened


def _fake_history(monkeypatch, rows: dict[str, list[tuple[Any, str]]]) -> None:
    from homeassistant.components.recorder import history

    def significant(_hass, _start, _end, entities, **_kwargs):
        return {e: [{"state": value, "last_changed": when} for when, value in rows.get(e, [])] for e in entities}

    monkeypatch.setattr(history, "get_significant_states", significant)

    async def states(hass, entity_id, start, end=None):
        return sensor_history._states(hass, entity_id, start, end)

    monkeypatch.setattr(sensor_history, "async_states", states)


async def test_sensor_view_history_of_a_lock(hass: HomeAssistant, hass_ws_client, monkeypatch) -> None:
    """Verlauf wie bei einem Ja/Nein-Sensor: entriegelt und offen zählen als "offen", "nicht verfügbar" als Ausfall."""
    now = dt_util.utcnow()
    _lock(hass)
    await setup_alarm(hass, locks=[LOCK])
    _fake_history(monkeypatch, {LOCK: [(now - timedelta(hours=5), "locked"), (now - timedelta(hours=4), "unlocking"), (now - timedelta(hours=4) + timedelta(seconds=3), "unlocked"),
                                       (now - timedelta(hours=4) + timedelta(seconds=20), "open"), (now - timedelta(hours=3), "locked"),
                                       (now - timedelta(hours=2), "unavailable"), (now - timedelta(hours=1), "locked")]})
    client = await hass_ws_client(hass)
    reply = await _ws(client, type=f"{DOMAIN}/sensor_history", entity_id=LOCK, kind="state", hours=24)
    assert reply["success"], reply
    result = reply["result"]
    kinds = [(e["kind"], e["seconds"]) for e in reversed(result["events"])]
    assert kinds == [("on", 3600), ("gone", 3600)]
    assert result["events_total"] == 2 and result["summary"]["gone_count"] == 1
    assert result["since"]["state"] == "off" and result["since"]["real"] == "off"
    # Ein Messwert-Verlauf passt nicht zu einem Schloss
    assert (await _ws(client, type=f"{DOMAIN}/sensor_history", entity_id=LOCK, kind="value", hours=24))["success"] is False


async def test_history_only_for_locks_of_a_system(hass: HomeAssistant, hass_ws_client, monkeypatch) -> None:
    """Der Befehl ist kein allgemeiner Zugang zum Verlauf: ein Schloss, das keine Anlage führt, wird abgelehnt."""
    _lock(hass)
    _lock(hass, CELLAR)
    await setup_alarm(hass, locks=[LOCK])
    _fake_history(monkeypatch, {})
    client = await hass_ws_client(hass)
    assert (await _ws(client, type=f"{DOMAIN}/sensor_history", entity_id=LOCK, kind="state", hours=24))["success"] is True
    reply = await _ws(client, type=f"{DOMAIN}/sensor_history", entity_id=CELLAR, kind="state", hours=24)
    assert reply["success"] is False and reply["error"]["code"] == "not_found"


# ----- Kandidaten -----


async def test_locks_are_candidates_without_monitoring(hass: HomeAssistant, hass_ws_client) -> None:
    _lock(hass)
    _lock(hass, CELLAR, "unlocked", "Kellertür Schloss")
    hass.states.async_set("switch.steckdose", "off")
    entry = await setup_alarm(hass)
    assert entry.runtime_data.controller.monitor_enabled is False
    client = await hass_ws_client(hass)
    found = (await _ws(client, type=f"{DOMAIN}/sensor_candidates"))["result"]["sensors"]
    assert found[LOCK]["type"] == "lock" and found[CELLAR]["type"] == "lock" and found[LOCK]["kind"] == "state" and found[LOCK]["unit"] is None
    assert "switch.steckdose" not in found
    # "data" nennt nur gewählte Schlösser
    assert LOCK not in (await _ws(client, type=f"{DOMAIN}/data"))["result"]["sensors"]


async def test_a_missing_lock_is_still_listed_so_it_can_be_removed(hass: HomeAssistant, hass_ws_client) -> None:
    await setup_alarm(hass, locks=[LOCK])
    client = await hass_ws_client(hass)
    info = (await _ws(client, type=f"{DOMAIN}/data"))["result"]["sensors"][LOCK]
    assert info["missing"] is True and info["type"] == "lock" and info["kind"] == "state"


# ----- Plan, Anzeigename, Ausnahmen -----


def test_a_lock_can_be_placed_on_the_plan_but_nothing_else_new() -> None:
    marks = [{"e": LOCK, "x": 10, "y": 20, "name": "Schloss vorne", "label": "on"}]
    floors = [{"id": "fl_000000000001", "name": "Erdgeschoss", "short": "EG", "image": None,
               "rooms": [{"id": "rm_000000000001", "name": "Flur", "pts": [[0, 0], [100, 0], [100, 100], [0, 100]], "sensors": [LOCK]}], "marks": marks}]
    out = pl.validate_floors(floors, {})
    assert out[0]["marks"] == marks and out[0]["rooms"][0]["sensors"] == [LOCK]
    for other in ("switch.x", "light.kueche", "siren.flur", "cover.tor", "lock.Gross", "alarm_control_panel.haus"):
        with pytest.raises(pl.PlanError):
            pl.validate_floors([{**floors[0], "rooms": [], "marks": [{"e": other, "x": 1, "y": 1}]}], {})
    # Der Vorlauf einer Alarm-Aufzeichnung kennt weiter nur Ja/Nein-Sensoren
    assert not pl.PLAN_SENSOR_RE_C.match(LOCK)
    # Der Plan einer Anlage behält die Marke ihres Schlosses (options_sensors nennt die Liste)
    assert LOCK in pl.options_sensors({CONF_LOCKS: [LOCK]})


async def test_display_name_of_a_lock(hass: HomeAssistant, hass_ws_client) -> None:
    _lock(hass)
    await setup_alarm(hass, locks=[LOCK])
    client = await hass_ws_client(hass)
    reply = await _ws(client, type=f"{DOMAIN}/set_display_name", entity_id=LOCK, name="  Schloss   vorne ")
    assert reply["success"] and reply["result"]["name"] == "Schloss vorne"
    info = (await _ws(client, type=f"{DOMAIN}/data"))["result"]["sensors"][LOCK]
    assert info["alias"] == "Schloss vorne" and info["name"] == "Schloss vorne" and info["sensor_name"] == "Haustür Schloss"
    assert (await _ws(client, type=f"{DOMAIN}/set_display_name", entity_id="switch.steckdose", name="x"))["success"] is False
    assert valid_display_names({LOCK: "Vorne", "switch.x": "Nein", "lock.Gross": "Nein"}) == {LOCK: "Vorne"}


def test_exclusions_accept_locks_and_nothing_else_new() -> None:
    assert valid_exclude([LOCK, "switch.x", "lock.Gross", FRONT_DOOR]) == [LOCK, FRONT_DOOR]


# ----- Wartung und Selbsttest -----


async def _maintenance(hass: HomeAssistant, **exclude: list[str]):
    _device(hass, LOCK, BAT_LOCK)
    _lock(hass)
    hass.states.async_set(BAT_LOCK, "80")
    pushes = async_mock_service(hass, "notify", "tablet")
    await setup_alarm(hass, locks=[LOCK])
    settings = hass.data[DATA_SETTINGS]
    await settings.async_set_notify({**settings.notify, "maintenance_targets": ["notify.tablet"], "battery_checks": 1, **({"exclude": exclude} if exclude else {})})
    return pushes, hass.data[DATA_MAINTENANCE]


async def test_maintenance_counts_a_lock(hass: HomeAssistant, freezer) -> None:
    pushes, maint = await _maintenance(hass)
    assert LOCK in maint.sensors()
    hass.states.async_set(BAT_LOCK, "9")
    assert maint.async_check() == [("battery", LOCK, 9)]
    await hass.async_block_till_done()
    assert len(pushes) == 1 and "Haustür Schloss" in pushes[0].data["message"]
    _lock(hass, value="unavailable")
    freezer.tick(timedelta(hours=3))
    found = maint.async_check()
    assert [(kind, sensor) for kind, sensor, _v in found] == [("offline", LOCK)]


async def test_an_excluded_lock_is_not_reported(hass: HomeAssistant, freezer) -> None:
    pushes, maint = await _maintenance(hass, battery_low=[LOCK], sensor_unavailable=[LOCK])
    hass.states.async_set(BAT_LOCK, "9")
    _lock(hass, value="unavailable")
    freezer.tick(timedelta(hours=3))
    assert maint.async_check() == []
    await hass.async_block_till_done()
    assert pushes == []


async def test_selftest_finds_a_missing_lock_but_not_an_unreachable_one(hass: HomeAssistant, freezer) -> None:
    """Wie ein Messwert-Sensor: "nicht erreichbar" meldet die Wartung, der Selbsttest nur, wenn das Schloss ganz fehlt."""
    _lock(hass)
    await setup_alarm(hass, locks=[LOCK])
    selftest = hass.data[DATA_SELFTEST]
    _lock(hass, value="unavailable")
    freezer.tick(timedelta(hours=2))
    selftest.async_run()
    assert not [p for p in selftest.problems() if p["subject"] == LOCK]
    hass.states.async_remove(LOCK)
    selftest.async_run()
    found = [p for p in selftest.problems() if p["subject"] == LOCK]
    assert [(p["code"], p["role"], p["places"]) for p in found] == [("entity_missing", "sensor", [{"area": "sensors"}])]


# ----- Backup und Zurücksetzen -----


async def test_locks_are_in_the_backup_and_come_back(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await setup_alarm(hass, locks=[LOCK, CELLAR])
    client = await hass_ws_client(hass)
    exported = (await _ws(client, type=f"{DOMAIN}/export"))["result"]
    assert exported["systems"][0]["options"][CONF_LOCKS] == [LOCK, CELLAR]
    hass.config_entries.async_update_entry(entry, options={**entry.options, CONF_LOCKS: []})
    await hass.async_block_till_done()
    assert entry.runtime_data.controller.locks() == set()
    result = await _ws(client, type=f"{DOMAIN}/import", data=exported)
    assert result["success"], result
    await hass.async_block_till_done()
    assert entry.options[CONF_LOCKS] == [LOCK, CELLAR] and entry.runtime_data.controller.locks() == {LOCK, CELLAR}


@pytest.mark.parametrize("bad", [[FRONT_DOOR], ["switch.steckdose"], ["lock.Gross"], "lock.haustuer"])
async def test_a_backup_with_something_else_in_the_list_is_rejected(hass: HomeAssistant, hass_ws_client, bad: Any) -> None:
    entry = await setup_alarm(hass, locks=[LOCK])
    client = await hass_ws_client(hass)
    exported = (await _ws(client, type=f"{DOMAIN}/export"))["result"]
    exported["systems"][0]["options"][CONF_LOCKS] = bad
    reply = await _ws(client, type=f"{DOMAIN}/import", data=exported)
    assert reply["success"] is False and reply["error"]["code"] == "invalid_backup"
    assert entry.options[CONF_LOCKS] == [LOCK]


async def test_reset_removes_the_locks(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await setup_alarm(hass, locks=[LOCK])
    client = await hass_ws_client(hass)
    result = await _ws(client, type=f"{DOMAIN}/reset_system", entry_id=entry.entry_id)
    assert result["success"], result
    await hass.async_block_till_done()
    assert dict(entry.options) == default_options() and CONF_LOCKS not in entry.options
    assert entry.runtime_data.controller.locks() == set()
