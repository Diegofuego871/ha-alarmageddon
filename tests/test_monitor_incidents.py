"""
Vorfälle der Überwachung (1.130.0, Wunsch und Entscheide des Nutzers vom 2026-12-03).

Eine ausgelöste Regel der Überwachung wird als Vorfall festgehalten (Beginn, Ende, Werte, Grafikpunkte), mit eigenem "gelesen/ungelesen". Ein
Vorfall ist nie ein Alarm, und das Festhalten hält nie eine Regel auf.
"""

from __future__ import annotations

import copy
from datetime import timedelta
import json

import pytest
from homeassistant.const import EVENT_HOMEASSISTANT_FINAL_WRITE
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import async_fire_time_changed

import custom_components.alarmageddon as integration
from custom_components.alarmageddon import backup
from custom_components.alarmageddon.const import INCIDENT_LIMITS_MAX, INCIDENT_SAMPLES_MAX, INCIDENTS_KEEP, INCIDENTS_OPEN_STORE_KEY, INCIDENTS_STORE_KEY
from custom_components.alarmageddon import monitor_incidents
from custom_components.alarmageddon.monitor_incidents import SAVE_DELAY, MonitorIncidents, valid_backup_incidents, valid_incident

from .test_alarm import state
from .test_monitor import DOOR, TEMP, _is, _rule, _setup, _value, set_temp, settle


def _incidents(entry) -> MonitorIncidents:
    return entry.runtime_data.incidents


async def test_a_triggered_rule_becomes_an_incident_with_values_and_ends_when_it_recovers(hass: HomeAssistant) -> None:
    entry, pushes = await _setup(hass, [_rule(_value(), hold=0)])
    assert _incidents(entry).incidents == [] and _incidents(entry).unseen is None
    await set_temp(hass, "9.5")
    (incident,) = _incidents(entry).incidents
    assert incident["rule"] == "Kühlschrank" and incident["rule_id"] == "m1" and incident["entity_id"] == TEMP
    assert incident["kind"] == "value" and incident["unit"] == "°C" and incident["limit"] == "8" and incident["value"] == "9.5"
    assert incident["end"] is None and incident["seen"] is False and incident["high"] == incident["low"] == 9.5
    assert _incidents(entry).unseen is incident
    await set_temp(hass, "12")
    await set_temp(hass, "8.4")
    assert incident["high"] == 12 and incident["low"] == 8.4 and [v for _t, v in incident["samples"]] == [9.5, 12, 8.4]
    await set_temp(hass, "6")
    assert incident["end"] is not None and incident["reason"] == "ok" and incident["value_end"] == "6" and incident["samples"][-1][1] == 6
    # Nie ein Alarm: die Anlage bleibt, wie sie ist, und die Aufzeichnung der Alarme kennt den Vorfall nicht
    assert state(hass) == "disarmed" and entry.runtime_data.recorder.recordings == []
    assert len(pushes) == 2  # die Schritte der Regel liefen wie immer


async def test_a_rule_with_the_switch_off_records_no_incident(hass: HomeAssistant) -> None:
    entry, pushes = await _setup(hass, [{**_rule(_value(), hold=0), "incident": False}])
    await set_temp(hass, "9.5")
    assert _incidents(entry).incidents == [] and len(pushes) == 1


async def test_a_yes_no_rule_becomes_an_incident_without_numbers(hass: HomeAssistant) -> None:
    hass.states.async_set(DOOR, "off", {"friendly_name": "Kühlschrank Tür"})
    entry, _pushes = await _setup(hass, [_rule(_is(DOOR, "on"), hold=0)])
    hass.states.async_set(DOOR, "on", {"friendly_name": "Kühlschrank Tür"})
    await settle(hass)
    (incident,) = _incidents(entry).incidents
    assert incident["kind"] == "state" and incident["samples"] == [] and incident["high"] is None and incident["value"] == "on"


async def test_recording_an_incident_that_fails_never_stops_the_rule(hass: HomeAssistant, monkeypatch, caplog) -> None:
    """Zusatz: scheitert das Festhalten, laufen Schritte, Ereignis und Rückkehr der Regel wie immer."""
    entry, pushes = await _setup(hass, [_rule(_value(), hold=0)])

    def boom(*_args, **_kw):
        raise RuntimeError("kaputt")

    monkeypatch.setattr(_incidents(entry), "incidents", _Boom())
    await set_temp(hass, "9.5")
    await set_temp(hass, "11")
    await set_temp(hass, "6")
    assert len(pushes) == 2 and entry.runtime_data.monitor._active == {}
    monkeypatch.setattr(_incidents(entry), "sample", boom)
    monkeypatch.setattr(_incidents(entry), "incidents", [])
    await set_temp(hass, "9.5")
    await set_temp(hass, "11")
    assert len(pushes) == 3


class _Boom(list):
    def insert(self, *_a):
        raise RuntimeError("kaputt")

    def __iter__(self):
        raise RuntimeError("kaputt")


async def test_an_incident_survives_a_reload_and_a_removed_rule_closes_it(hass: HomeAssistant) -> None:
    entry, _pushes = await _setup(hass, [_rule(_value(), hold=0)])
    await set_temp(hass, "9.5")
    first = _incidents(entry).incidents[0]["id"]
    await hass.config_entries.async_reload(entry.entry_id)
    await settle(hass)
    (incident,) = _incidents(entry).incidents
    assert incident["id"] == first and incident["end"] is None  # derselbe Vorfall, kein zweiter
    hass.config_entries.async_update_entry(entry, options={**entry.options, "monitors": []})
    await settle(hass)
    (incident,) = _incidents(entry).incidents
    assert incident["end"] is not None and incident["reason"] == "removed"


def test_the_points_of_a_long_incident_are_limited(hass: HomeAssistant) -> None:
    incidents = MonitorIncidents(hass, "x")
    incidents.begin({"id": "m1", "name": "R"}, {"kind": "value", "number": 1.0, "entity": TEMP}, "2026-12-03T10:00:00+00:00")
    for i in range(INCIDENT_SAMPLES_MAX * 3):
        incidents.sample("m1", float(i), f"2026-12-03T10:{i // 60:02d}:{i % 60:02d}+00:00")
    incident = incidents.incidents[0]
    assert len(incident["samples"]) <= INCIDENT_SAMPLES_MAX and incident["samples"][0][1] == 1.0 and incident["samples"][-1][1] == INCIDENT_SAMPLES_MAX * 3 - 1
    assert incident["high"] == INCIDENT_SAMPLES_MAX * 3 - 1 and incident["low"] == 0


def test_seen_applies_to_the_incident_and_older_ones_and_unseen_to_one(hass: HomeAssistant, freezer) -> None:
    freezer.move_to("2026-12-03T12:00:00+00:00")  # sonst räumt die Aufbewahrung (KEEP_DAYS) die Vorfälle ab Dezember 2027 weg
    incidents = MonitorIncidents(hass, "x")
    for i in (1, 2, 3):
        incidents.begin({"id": f"m{i}", "name": "R"}, {}, f"2026-12-0{i}T10:00:00+00:00")
        incidents.end(f"m{i}", None, f"2026-12-0{i}T11:00:00+00:00")
    ids = [i["id"] for i in incidents.incidents]
    assert ids == ["2026-12-03T10:00:00+00:00", "2026-12-02T10:00:00+00:00", "2026-12-01T10:00:00+00:00"]
    assert incidents.async_mark_seen(ids[1]) == "ok" and [i["seen"] for i in incidents.incidents] == [False, True, True]
    assert incidents.unseen["id"] == ids[0]
    assert incidents.async_mark_seen(ids[2], False) == "ok" and [i["seen"] for i in incidents.incidents] == [False, True, False]
    assert incidents.async_mark_seen("nichts") == "not_found"


def test_a_running_incident_cannot_be_deleted_and_the_number_is_limited(hass: HomeAssistant, freezer) -> None:
    freezer.move_to("2026-12-03T12:00:00+00:00")  # sonst räumt die Aufbewahrung (KEEP_DAYS) die Vorfälle ab Dezember 2027 weg
    incidents = MonitorIncidents(hass, "x")
    incidents.begin({"id": "m1", "name": "R"}, {}, "2026-12-03T10:00:00+00:00")
    running = incidents.incidents[0]["id"]
    assert incidents.async_delete(running) == "running" and incidents.async_delete("nichts") == "not_found"
    incidents.end("m1", None, "2026-12-03T11:00:00+00:00")
    assert incidents.async_delete(running) == "ok" and incidents.incidents == []
    for i in range(INCIDENTS_KEEP + 20):
        incidents.begin({"id": "m1", "name": "R"}, {}, f"2026-12-03T10:00:00.{i:06d}+00:00")
        incidents.end("m1", None, f"2026-12-03T10:00:01.{i:06d}+00:00")
    assert len(incidents.incidents) == INCIDENTS_KEEP


@pytest.mark.parametrize("raw", [None, 5, [], {}, {"id": "x"}, {"id": "", "start": "2026-12-03T10:00:00+00:00"}, {"id": "x", "start": "gestern"}, {"id": "x" * 65, "start": "2026-12-03T10:00:00+00:00"}], ids=str)
def test_a_damaged_incident_is_dropped(raw) -> None:
    assert valid_incident(raw) is None


def test_incidents_of_a_backup_are_read_only_up_to_twice_what_a_backup_carries() -> None:
    """Höchstens das Doppelte dessen, was ein Backup trägt, wird angesehen (Review 2026-12-14, WS-8, wie die Ereignisse)."""
    raw = {"id": "a", "start": "2026-12-03T10:00:00+00:00", "end": "2026-12-03T11:00:00+00:00"}
    assert len(valid_backup_incidents(["x"] * (2 * INCIDENTS_KEEP - 1) + [raw])) == 1
    assert valid_backup_incidents(["x"] * (2 * INCIDENTS_KEEP) + [raw]) == []


def test_an_incident_from_a_file_keeps_only_checked_values() -> None:
    raw = {"id": "a", "start": "2026-12-03T10:00:00+00:00", "end": "2026-12-03T11:00:00+00:00", "rule": "R" * 5000, "kind": "<b>", "unit": 5, "high": "9", "low": float("inf"),
           "samples": [["2026-12-03T10:00:00+00:00", 1], ["nie", 2], ["2026-12-03T10:01:00+00:00", "3"], "x", ["2026-12-03T10:02:00+00:00", True]], "seen": "nein", "reason": "<script>", "style": "color:red"}
    incident = valid_incident(raw)
    assert incident["kind"] == "state" and incident["unit"] == "" and incident["high"] is None and incident["low"] is None and incident["reason"] is None
    assert incident["samples"] == [["2026-12-03T10:00:00+00:00", 1.0]] and incident["seen"] is True and "style" not in incident and len(incident["rule"]) < 5000
    # Ein laufender Vorfall gehört nie ins Backup
    assert valid_backup_incidents([raw, {**raw, "id": "b", "end": None}, "x"]) == [incident]


async def test_incidents_are_stored_and_part_of_the_backup_and_come_back_as_seen(hass: HomeAssistant, hass_storage) -> None:
    entry, _pushes = await _setup(hass, [_rule(_value(), hold=0)])
    await set_temp(hass, "9.5")
    await set_temp(hass, "6")
    await _incidents(entry).async_flush()
    stored = hass_storage[f"{INCIDENTS_STORE_KEY}.{entry.entry_id}"]["data"]
    assert len(stored) == 1 and stored[0]["rule"] == "Kühlschrank"
    data = json.loads(json.dumps(await backup.async_export(hass, "1.130.0")))
    (exported,) = data["systems"][0]["log"]["incidents"]
    assert exported["rule"] == "Kühlschrank" and exported["end"] is not None
    assert _incidents(entry).async_delete(exported["id"]) == "ok"
    await backup.async_restore(hass, backup.validate(json.loads(json.dumps(data)), hass))
    await settle(hass)
    entry = hass.config_entries.async_get_entry(entry.entry_id)
    (back,) = _incidents(entry).incidents
    assert back["id"] == exported["id"] and back["seen"] is True
    # Ein zweites Mal nimmt nichts doppelt dazu
    assert _incidents(entry).async_import(backup.validate(json.loads(json.dumps(data)), hass)["systems"][0]["log"]["incidents"]) == 0


async def test_the_log_and_the_overview_carry_the_incidents_and_the_commands_work(hass: HomeAssistant, hass_ws_client) -> None:
    entry, _pushes = await _setup(hass, [_rule(_value(), hold=0)])
    ws = await hass_ws_client(hass)

    async def ask(kind: str, **kw) -> dict:
        await ws.send_json_auto_id({"type": f"alarmageddon/{kind}", **kw})
        return await ws.receive_json()

    log = (await ask("log"))["result"]
    assert log["systems"][0]["incidents"] == []
    await set_temp(hass, "9.5")
    again = (await ask("log", rev=log["rev"]))["result"]
    assert "unchanged" not in again and len(again["systems"][0]["incidents"]) == 1  # ein neuer Vorfall ändert den Stand des Protokolls
    incident = again["systems"][0]["incidents"][0]["id"]
    system = (await ask("data"))["result"]["systems"][0]
    assert system["incident_unseen"] == {"id": incident, "running": True}
    assert not (await ask("delete_incident", entry_id=entry.entry_id, incident=incident))["success"]
    assert (await ask("incident_seen", entry_id=entry.entry_id, incident=incident))["success"]
    assert (await ask("data"))["result"]["systems"][0]["incident_unseen"] is None
    assert (await ask("incident_seen", entry_id=entry.entry_id, incident=incident, seen=False))["success"]
    assert (await ask("data"))["result"]["systems"][0]["incident_unseen"]["id"] == incident
    assert (await ask("incident_seen", entry_id=entry.entry_id, incident="nichts"))["error"]["code"] == "not_found"
    await set_temp(hass, "6")
    assert (await ask("delete_incident", entry_id=entry.entry_id, incident=incident))["success"]
    assert (await ask("log"))["result"]["systems"][0]["incidents"] == []
    # Die Aufzeichnung der Alarme und der rote Kreis bleiben unberührt
    assert (await ask("data"))["result"]["systems"][0]["alarm_unseen"] is None


# ----- Art der Grenze und Rückkehr-Spanne (1.148.0, Mockup vorfall-rueckkehr-v1, Variante A): Linie "In Ordnung" in der Grafik -----


async def test_an_incident_keeps_the_kind_of_limit_and_the_return_margin_of_the_rule(hass: HomeAssistant) -> None:
    entry, _pushes = await _setup(hass, [_rule(_value(), hold=0, margin=1.5)])
    await set_temp(hass, "9.5")
    (incident,) = _incidents(entry).incidents
    assert incident["op"] == "above" and incident["margin"] == 1.5
    # Im Protokoll (Antwort an das Panel) stehen beide, damit die Grafik die Linie zeichnen kann
    assert _incidents(entry).public()[0]["op"] == "above" and _incidents(entry).public()[0]["margin"] == 1.5


async def test_a_yes_no_incident_has_no_kind_of_limit_and_no_margin(hass: HomeAssistant) -> None:
    hass.states.async_set(DOOR, "off", {"friendly_name": "Kühlschrank Tür"})
    entry, _pushes = await _setup(hass, [_rule(_is(DOOR, "on"), hold=0, margin=2)])
    hass.states.async_set(DOOR, "on", {"friendly_name": "Kühlschrank Tür"})
    await settle(hass)
    (incident,) = _incidents(entry).incidents
    assert incident["op"] == "" and incident["margin"] is None


@pytest.mark.parametrize(
    ("op", "margin", "want"),
    [
        ("above", 1, ("above", 1.0)),
        ("outside", 0, ("outside", 0.0)),
        # Nie ein freier Wert: er käme sonst als Text oder Zahl in die Grafik des Panels
        ("red;position:fixed", 1, ("", 1.0)),
        (7, 1, ("", 1.0)),
        ("below", -2, ("below", None)),
        ("below", "3", ("below", None)),
        ("below", float("inf"), ("below", None)),
        ("below", True, ("below", None)),
        ("below", 1e12, ("below", None)),
    ],
)
def test_kind_of_limit_and_margin_from_a_file_are_checked(op, margin, want) -> None:
    raw = {"id": "a", "start": "2026-12-05T08:00:00+00:00", "op": op, "margin": margin}
    incident = valid_incident(raw)
    assert (incident["op"], incident["margin"]) == want


def test_an_older_incident_without_margin_stays_valid() -> None:
    incident = valid_incident({"id": "a", "start": "2026-12-05T08:00:00+00:00", "limit": "8"})
    assert incident["op"] == "" and incident["margin"] is None and incident["limit"] == "8"


# ----- Grenze während des Vorfalls geändert (1.156.0, Entscheid des Nutzers 2026-12-05, Variante B "mit Verlauf") -----


async def _change_rule(hass: HomeAssistant, entry, rule: dict) -> None:
    """Speichern lädt die Anlage neu; die Überwachung rechnet danach mit der neuen Regel."""
    hass.config_entries.async_update_entry(entry, options={**entry.options, "monitors": [rule]})
    await settle(hass)


async def test_a_limit_changed_during_the_incident_is_kept_with_its_time(hass: HomeAssistant) -> None:
    entry, _pushes = await _setup(hass, [_rule(_value(limit=8), hold=0, margin=1)])
    await set_temp(hass, "12")
    start = _incidents(entry).incidents[0]["start"]
    await _change_rule(hass, entry, _rule(_value(limit=10), hold=0, margin=1))
    (incident,) = _incidents(entry).incidents
    assert incident["end"] is None  # 12 liegt auch über 10: derselbe Vorfall läuft weiter
    # Oben steht die geltende Grenze, im Verlauf der Anfang und die Änderung
    assert incident["limit"] == "10" and incident["op"] == "above" and incident["margin"] == 1
    assert [x[1:] for x in incident["limits"]] == [["8", "above", 1.0], ["10", "above", 1.0]]
    assert incident["limits"][0][0] == start and incident["limits"][1][0] > start
    # Eine weitere Änderung kommt dazu, der Anfang bleibt
    await _change_rule(hass, entry, _rule(_value(limit=10), hold=0, margin=2.5))
    (incident,) = _incidents(entry).incidents
    assert incident["margin"] == 2.5 and [x[1:] for x in incident["limits"]] == [["8", "above", 1.0], ["10", "above", 1.0], ["10", "above", 2.5]]
    # Das Panel bekommt den Verlauf mit dem Vorfall
    assert entry.runtime_data.incidents.public()[0]["limits"] == incident["limits"]


async def test_an_unchanged_rule_adds_no_limit_history(hass: HomeAssistant) -> None:
    entry, _pushes = await _setup(hass, [_rule(_value(limit=8), hold=0, margin=1)])
    await set_temp(hass, "12")
    await _change_rule(hass, entry, {**_rule(_value(limit=8), hold=0, margin=1), "name": "Neuer Name"})
    await hass.config_entries.async_reload(entry.entry_id)
    await settle(hass)
    (incident,) = _incidents(entry).incidents
    assert incident["end"] is None and "limits" not in incident and incident["limit"] == "8"


async def test_a_changed_kind_of_limit_is_kept(hass: HomeAssistant) -> None:
    entry, _pushes = await _setup(hass, [_rule(_value(limit=8), hold=0)])
    await set_temp(hass, "12")
    await _change_rule(hass, entry, _rule(_value(op="outside", limit=2, upper=10), hold=0))
    (incident,) = _incidents(entry).incidents
    assert incident["end"] is None and incident["limit"] == "2–10" and incident["op"] == "outside"
    assert [x[1:] for x in incident["limits"]] == [["8", "above", 0.0], ["2–10", "outside", 0.0]]


async def test_a_new_limit_that_is_no_longer_met_ends_the_incident(hass: HomeAssistant) -> None:
    entry, _pushes = await _setup(hass, [_rule(_value(limit=8), hold=0)])
    await set_temp(hass, "12")
    await _change_rule(hass, entry, _rule(_value(limit=20), hold=0))
    (incident,) = _incidents(entry).incidents
    assert incident["end"] is not None and incident["reason"] == "ok"
    # Der Wechsel steht im Verlauf, bevor die neue Grenze den Vorfall beendet (1.156.1): sonst zeigte die Grafik die alte Grenze ohne Marke
    assert incident["limit"] == "20" and [x[1:] for x in incident["limits"]] == [["8", "above", 0.0], ["20", "above", 0.0]]
    assert incident["limits"][1][0] <= incident["end"]


async def test_updating_the_limit_that_fails_never_stops_the_rule(hass: HomeAssistant, monkeypatch, caplog) -> None:
    entry, pushes = await _setup(hass, [_rule(_value(limit=8), hold=0)])
    await set_temp(hass, "12")

    def boom(*_args, **_kw):
        raise RuntimeError("kaputt")

    monkeypatch.setattr(MonitorIncidents, "update", boom)
    await _change_rule(hass, entry, _rule(_value(limit=10), hold=0))
    monitor = entry.runtime_data.monitor
    assert "m1" in monitor._active
    # Der Fehler bleibt beim Vorfall: der Start der Überwachung gilt nie als gescheitert
    assert "updating the limit of a monitoring incident failed" in caplog.text and "starting the monitoring" not in caplog.text
    await set_temp(hass, "6")
    assert monitor._active == {} and len(pushes) == 2
    # Auch ein Fehler im Vorfall selbst bleibt dort
    monkeypatch.undo()
    incidents = MonitorIncidents(hass, "x")
    incidents.begin({"id": "m1", "name": "R"}, {"kind": "value", "number": 9.0, "entity": TEMP, "limit": "8"}, "2026-12-05T08:00:00+00:00")
    monkeypatch.setattr(incidents, "_changed", boom)
    incidents.update("m1", {"kind": "value", "entity": TEMP, "limit": "10", "op": "above"}, "2026-12-05T09:00:00+00:00")
    assert "Updating the limit of a monitoring incident failed" in caplog.text  # gefangen und im Log, nie nach aussen


def test_update_ignores_another_sensor_and_closed_incidents(hass: HomeAssistant) -> None:
    incidents = MonitorIncidents(hass, "x")
    incidents.begin({"id": "m1", "name": "R"}, {"kind": "value", "number": 9.0, "entity": TEMP, "limit": "8", "op": "above", "margin": 0},
                    "2026-12-05T08:00:00+00:00")
    incidents.update("m1", {"kind": "value", "entity": "sensor.anderer", "limit": "10", "op": "above", "margin": 0}, "2026-12-05T09:00:00+00:00")
    assert incidents.incidents[0]["limit"] == "8" and "limits" not in incidents.incidents[0]
    incidents.end("m1", None, "2026-12-05T09:30:00+00:00")
    incidents.update("m1", {"kind": "value", "entity": TEMP, "limit": "10", "op": "above", "margin": 0}, "2026-12-05T10:00:00+00:00")
    assert incidents.incidents[0]["limit"] == "8" and "limits" not in incidents.incidents[0]


def test_an_incident_before_1_148_counts_only_a_changed_limit(hass: HomeAssistant) -> None:
    incidents = MonitorIncidents(hass, "x")
    incidents.incidents = [valid_incident({"id": "a", "rule_id": "m1", "start": "2026-12-05T08:00:00+00:00", "kind": "value", "entity_id": TEMP, "limit": "8"})]
    incidents.update("m1", {"kind": "value", "entity": TEMP, "limit": "8", "op": "above", "margin": 0.0}, "2026-12-05T09:00:00+00:00")
    assert "limits" not in incidents.incidents[0] and incidents.incidents[0]["op"] == ""


def test_the_limit_history_is_limited_and_keeps_the_beginning(hass: HomeAssistant) -> None:
    incidents = MonitorIncidents(hass, "x")
    incidents.begin({"id": "m1", "name": "R"}, {"kind": "value", "number": 99.0, "entity": TEMP, "limit": "0", "op": "above", "margin": 0},
                    "2026-12-05T08:00:00+00:00")
    for i in range(1, INCIDENT_LIMITS_MAX * 2):
        incidents.update("m1", {"kind": "value", "entity": TEMP, "limit": str(i), "op": "above", "margin": 0}, f"2026-12-05T09:{i:02d}:00+00:00")
    limits = incidents.incidents[0]["limits"]
    assert len(limits) == INCIDENT_LIMITS_MAX and limits[0][1] == "0" and limits[-1][1] == str(INCIDENT_LIMITS_MAX * 2 - 1)
    assert incidents.incidents[0]["limit"] == str(INCIDENT_LIMITS_MAX * 2 - 1)


def test_the_limit_history_from_a_file_is_checked() -> None:
    good = ["2026-12-05T08:00:00+00:00", "8", "above", 1]
    raw = {"id": "a", "start": "2026-12-05T08:00:00+00:00", "limits": [
        good,
        ["kein Datum", "9", "above", 1],
        ["2026-12-05T08:10:00+00:00", 9, "above", 1],
        ["2026-12-05T08:20:00+00:00", "x" * 65, "above", 1],
        ["2026-12-05T08:30:00+00:00", "9", "red;position:fixed", -1],
        ["2026-12-05T08:40:00+00:00", "9", "below"],
        "text",
        {"at": 1},
    ]}
    incident = valid_incident(raw)
    assert incident["limits"] == [["2026-12-05T08:00:00+00:00", "8", "above", 1.0], ["2026-12-05T08:30:00+00:00", "9", "", None]]
    # Zu viele Einträge: der Anfang bleibt, die ältesten mittleren fallen weg
    many = valid_incident({**raw, "limits": [[f"2026-12-05T{h:02d}:{m:02d}:00+00:00", str(h * 60 + m), "above", 0] for h in range(8, 10) for m in range(0, 60, 2)]})
    assert len(many["limits"]) == INCIDENT_LIMITS_MAX and many["limits"][0][1] == "480" and many["limits"][-1][1] == "598"
    # Kein gültiger Eintrag oder kein Feld: der Vorfall bleibt ohne Verlauf (wie vor 1.156.0)
    assert "limits" not in valid_incident({**raw, "limits": ["x"]}) and "limits" not in valid_incident({**raw, "limits": "8"})


async def test_the_limit_history_is_part_of_the_backup(hass: HomeAssistant) -> None:
    entry, _pushes = await _setup(hass, [_rule(_value(limit=8), hold=0)])
    await set_temp(hass, "12")
    await _change_rule(hass, entry, _rule(_value(limit=10), hold=0))
    entry = hass.config_entries.async_get_entry(entry.entry_id)
    await set_temp(hass, "6")
    data = json.loads(json.dumps(await backup.async_export(hass, "1.156.0")))
    (exported,) = data["systems"][0]["log"]["incidents"]
    assert [x[1] for x in exported["limits"]] == ["8", "10"]
    assert _incidents(entry).async_delete(exported["id"]) == "ok"
    await backup.async_restore(hass, backup.validate(json.loads(json.dumps(data)), hass))
    await settle(hass)
    entry = hass.config_entries.async_get_entry(entry.entry_id)
    (back,) = _incidents(entry).incidents
    assert back["limits"] == exported["limits"] and back["limit"] == "10"


# ----- Laufende Vorfälle in eigener Ablage (Review PERF-02) -----


def _keys(entry_id: str) -> tuple[str, str]:
    return f"{INCIDENTS_STORE_KEY}.{entry_id}", f"{INCIDENTS_OPEN_STORE_KEY}.{entry_id}"


def _stored(hass_storage, key: str, data) -> None:
    hass_storage[key] = {"version": 1, "minor_version": 1, "key": key, "data": copy.deepcopy(data)}


def _incident(minute: int, rule: str, end: bool = True, **extra) -> dict:
    return valid_incident({"id": f"i{minute}", "rule_id": rule, "start": f"2026-12-03T10:{minute:02d}:00+00:00", "end": "2026-12-03T11:00:00+00:00" if end else None, "seen": True, **extra})


async def _tick(hass: HomeAssistant, freezer, seconds: float = SAVE_DELAY + 1) -> None:
    freezer.tick(timedelta(seconds=seconds))
    async_fire_time_changed(hass, dt_util.utcnow())
    await hass.async_block_till_done()


async def test_a_value_of_a_running_incident_never_rewrites_the_finished_ones(hass: HomeAssistant, hass_storage, freezer) -> None:
    """Bis 2.39.1 schrieb jeder Messwert alle 200 Vorfälle der Anlage mit allen Werten, alle zwei Sekunden, solange ein Vorfall lief."""
    freezer.move_to("2026-12-03T12:00:00+00:00")
    main, running = _keys("inc240")
    _stored(hass_storage, main, [_incident(2, "alt"), _incident(1, "alt")])
    incidents = MonitorIncidents(hass, "inc240")
    await incidents.async_load()
    before = hass_storage.pop(main)
    incidents.begin({"id": "r1", "name": "Regel"}, {"number": 9, "kind": "value"}, dt_util.utcnow().isoformat())
    incidents.begin({"id": "r2", "name": "Zwei"}, {"number": 1, "kind": "value"}, dt_util.utcnow().isoformat())
    for value in (10, 11):
        await _tick(hass, freezer)
        incidents.sample("r1", value, dt_util.utcnow().isoformat())
    await _tick(hass, freezer)
    assert main not in hass_storage, "die beendeten haben sich nicht geändert"
    assert sorted(len(i["samples"]) for i in hass_storage[running]["data"]) == [1, 3]
    # Ende: der Vorfall kommt zu den beendeten, der andere läuft in der eigenen Ablage weiter; nach dem letzten verschwindet sie
    incidents.end("r1", {"number": 5, "value": "5"}, dt_util.utcnow().isoformat())
    await _tick(hass, freezer)
    assert [i["rule_id"] for i in hass_storage[main]["data"]] == ["r1", "alt", "alt"] and hass_storage[main]["data"][1:] == before["data"]
    assert [i["rule_id"] for i in hass_storage[running]["data"]] == ["r2"]
    incidents.end("r2", None, dt_util.utcnow().isoformat())
    await _tick(hass, freezer)
    assert running not in hass_storage and len(hass_storage[main]["data"]) == 4


async def test_running_incidents_continue_after_a_restart(hass: HomeAssistant, hass_storage, freezer) -> None:
    freezer.move_to("2026-12-03T12:00:00+00:00")
    main, running = _keys("inc240")
    _stored(hass_storage, main, [_incident(30, "alt"), _incident(10, "alt")])
    _stored(hass_storage, running, [_incident(20, "r1", end=False, samples=[["2026-12-03T10:20:00+00:00", 9]])])
    incidents = MonitorIncidents(hass, "inc240")
    await incidents.async_load()
    assert [i["id"] for i in incidents.incidents] == ["i30", "i20", "i10"], "neueste zuerst"
    incidents.begin({"id": "r1"}, {"number": 9}, "2026-12-03T12:00:00+00:00")
    assert len(incidents.incidents) == 3 and incidents.open_for("r1")["samples"] == [["2026-12-03T10:20:00+00:00", 9.0]], "derselbe Vorfall geht weiter"


@pytest.mark.parametrize("own", [None, "neuer", "beendet"])
async def test_a_running_incident_in_the_store_of_an_older_version_keeps_working(hass: HomeAssistant, hass_storage, freezer, own: str | None) -> None:
    """Bis 2.39.1 standen alle Vorfälle in einer Ablage. `own`: was die eigene Ablage zum selben Vorfall sagt; ein beendeter gilt immer."""
    freezer.move_to("2026-12-03T12:00:00+00:00")
    main, running = _keys("inc240")
    _stored(hass_storage, main, [_incident(20, "r1", end=own == "beendet"), _incident(10, "alt")])
    if own:
        _stored(hass_storage, running, [_incident(20, "r1", end=False, samples=[["2026-12-03T10:21:00+00:00", 7]])])
    incidents = MonitorIncidents(hass, "inc240")
    await incidents.async_load()
    assert [i["id"] for i in incidents.incidents] == ["i20", "i10"]
    assert (incidents.open_for("r1") is None) == (own == "beendet")
    if own == "beendet":
        await _tick(hass, freezer)
        assert running not in hass_storage, "die veraltete Kopie verschwindet"
        return
    assert len(incidents.open_for("r1")["samples"]) == (1 if own == "neuer" else 0)
    incidents.end("r1", None, "2026-12-03T12:00:00+00:00")
    await _tick(hass, freezer)
    assert [i["end"] is not None for i in hass_storage[main]["data"]] == [True, True] and running not in hass_storage


async def test_a_rule_never_has_two_running_incidents_after_loading(hass: HomeAssistant, hass_storage) -> None:
    main, running = _keys("inc240")
    _stored(hass_storage, main, [_incident(20, "r1", end=False)])
    _stored(hass_storage, running, [_incident(10, "r1", end=False), _incident(15, "r2", end=False)])
    incidents = MonitorIncidents(hass, "inc240")
    await incidents.async_load()
    assert [i["id"] for i in incidents.incidents] == ["i20", "i15"]
    await incidents.async_flush()


@pytest.mark.parametrize("damage", ["kein Verzeichnis", "Text", "ungültig"])
async def test_a_damaged_store_of_the_running_incidents_never_costs_the_others(hass: HomeAssistant, hass_storage, freezer, monkeypatch, damage: str) -> None:
    freezer.move_to("2026-12-03T12:00:00+00:00")
    main, running = _keys("inc240")
    _stored(hass_storage, main, [_incident(10, "alt")])
    _stored(hass_storage, running, "x" if damage == "Text" else [{"id": 5}, "x"])
    incidents = MonitorIncidents(hass, "inc240")
    if damage == "kein Verzeichnis":

        async def boom():
            raise OSError("Platte")

        monkeypatch.setattr(incidents._open_store, "async_load", boom)
    await incidents.async_load()
    assert [i["id"] for i in incidents.incidents] == ["i10"]
    await _tick(hass, freezer)
    assert (running in hass_storage) == (damage == "kein Verzeichnis") and len(hass_storage[main]["data"]) == 1


async def test_running_incidents_are_written_when_home_assistant_stops(hass: HomeAssistant, hass_storage) -> None:
    _main, running = _keys("inc240")
    incidents = MonitorIncidents(hass, "inc240")
    incidents.begin({"id": "r1"}, {"number": 9, "kind": "value"}, dt_util.utcnow().isoformat())
    assert running not in hass_storage
    hass.bus.async_fire(EVENT_HOMEASSISTANT_FINAL_WRITE)
    await hass.async_block_till_done()
    assert len(hass_storage[running]["data"]) == 1


async def test_what_the_stores_get_never_changes_while_it_is_written(hass: HomeAssistant) -> None:
    """Beide Ablagen serialisieren im Executor, während der Event-Loop weiter aufzeichnet."""
    incidents = MonitorIncidents(hass, "inc240")
    assert incidents._store._serialize_in_event_loop is False and incidents._open_store._serialize_in_event_loop is False
    incidents.incidents = [_incident(10, "alt")]
    incidents.begin({"id": "r1"}, {"number": 9, "kind": "value", "limit": "8"}, dt_util.utcnow().isoformat())
    incidents.update("r1", {"kind": "value", "limit": "7"}, dt_util.utcnow().isoformat())
    incidents._dirty_all = True
    handed = incidents._snapshot()
    text = json.dumps(handed)
    incidents.update("r1", {"kind": "value", "limit": "6"}, dt_util.utcnow().isoformat())
    incidents.sample("r1", 12, dt_util.utcnow().isoformat())
    incidents.end("r1", {"number": 5}, dt_util.utcnow().isoformat())
    incidents.async_mark_seen(incidents.incidents[0]["id"])
    assert json.dumps(handed) == text
    await incidents.async_flush()


async def test_the_running_incidents_go_with_the_system_and_with_leftovers(hass: HomeAssistant, hass_storage, monkeypatch) -> None:
    _main, running = _keys("gone240")
    _stored(hass_storage, running, [])
    await monitor_incidents.async_remove_incidents(hass, "gone240")
    assert running not in hass_storage
    await _setup(hass, [])
    _stored(hass_storage, running, [])
    monkeypatch.setattr(integration, "_storage_names", lambda _path: list(hass_storage))
    await integration._async_cleanup_leftovers(hass)
    assert running not in hass_storage
