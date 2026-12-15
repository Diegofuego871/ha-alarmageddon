"""
1.121.0 (Wunsch und Entscheide des Nutzers vom 2026-12-03): Alarm auf dem Plan abspielen. Je Alarm ein Abbild des Plans und der Vorlauf vor dem Auslöser;
beides ist Zusatz (hält den Alarm nie auf), kommt nur auf Abruf zum Panel und gehört mit Protokoll und Alarmen ins Backup (höchstens ein Jahr).
"""

from __future__ import annotations

import asyncio
import copy
from datetime import timedelta
import json
from typing import Any

from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.core import HomeAssistant, State
from homeassistant.util import dt as dt_util
import pytest

from custom_components.alarmageddon import backup, recording
from custom_components.alarmageddon.const import DATA_PLANS, DOMAIN, EVENTS_KEEP, RECORDING_PRE_MAX, RECORDINGS_KEEP
from custom_components.alarmageddon.events import valid_backup_events
from custom_components.alarmageddon.recording import pre_entries, valid_backup_recordings

from .conftest import ALARM, MOTION, WINDOW, setup_alarm
from .test_alarm import call
from .test_sensor_options import open_sensor

_ids = iter(range(1, 10000))

FLOORS = [{
    "id": "fl_000000000001", "name": "Erdgeschoss", "short": "EG", "image": None, "h": 700,
    "marks": [{"e": WINDOW, "x": 100, "y": 100}, {"e": MOTION, "x": 400, "y": 300, "name": "Flur", "label": "on"}],
    "rooms": [{"id": "rm_000000000001", "name": "Küche", "pts": [[40, 40], [480, 40], [480, 300], [40, 300]], "sensors": [WINDOW]}],
}]


async def _ws(client, **msg: Any) -> dict[str, Any]:
    await client.send_json({"id": next(_ids), **msg})
    return await client.receive_json()


async def _alarm(hass: HomeAssistant) -> None:
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    assert hass.states.get(ALARM).state == AlarmControlPanelState.TRIGGERED


async def _end(hass: HomeAssistant) -> None:
    await call(hass, "alarm_disarm")
    hass.states.async_set(WINDOW, "off")
    await hass.async_block_till_done()


@pytest.fixture(autouse=True)
def _no_wait(monkeypatch) -> None:
    """Der Vorlauf wartet im Betrieb, bis der Recorder geschrieben hat; im Test nicht (ohne Recorder liest er ohnehin nichts)."""
    monkeypatch.setattr(recording, "RECORDING_PRE_DELAY", 0)


# ----- Abbild des Plans -----


async def test_an_alarm_stores_the_plan_as_it_was(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await setup_alarm(hass)
    plans = hass.data[DATA_PLANS]
    plans.systems[entry.entry_id] = {"rev": 0, "floors": copy.deepcopy(FLOORS)}
    await _alarm(hass)
    record = entry.runtime_data.recorder.recordings[0]
    assert record["plan"] == {"floors": FLOORS}
    # Der Plan ändert sich später: das Abbild des Alarms bleibt
    plans.floors_of(entry.entry_id)[0]["marks"].clear()
    plans.floors_of(entry.entry_id)[0]["name"] = "Neu"
    assert record["plan"] == {"floors": FLOORS}
    await _end(hass)
    client = await hass_ws_client(hass)
    shown = (await _ws(client, type=f"{DOMAIN}/log"))["result"]["systems"][0]["recordings"][0]
    assert "plan" not in shown and "pre" not in shown, "nie in der Antwort, die laufend geholt wird"
    assert shown["replay"] == {"plan": True, "pre": False}
    result = await _ws(client, type=f"{DOMAIN}/recording_replay", entry_id=entry.entry_id, recording=record["id"])
    assert result["result"] == {"plan": {"floors": FLOORS}, "pre": None}
    missing = await _ws(client, type=f"{DOMAIN}/recording_replay", entry_id=entry.entry_id, recording="2020-01-01T00:00:00+00:00")
    assert not missing["success"] and missing["error"]["code"] == "not_found"


async def test_manual_label_an_old_recorded_plan_is_replayed_with_manual_names(hass: HomeAssistant, hass_ws_client) -> None:
    """Ein Abbild bis 1.141.x mit der Lage "left" des Raumnamens (1.141.0): die Wiedergabe bekommt "manual" mit Punkt, die Ablage bleibt."""
    entry = await setup_alarm(hass)
    old = copy.deepcopy(FLOORS)
    old[0]["rooms"][0]["label"] = "left"
    hass.data[DATA_PLANS].systems[entry.entry_id] = {"rev": 0, "floors": old}
    await _alarm(hass)
    await _end(hass)
    record = entry.runtime_data.recorder.recordings[0]
    client = await hass_ws_client(hass)
    shown = (await _ws(client, type=f"{DOMAIN}/recording_replay", entry_id=entry.entry_id, recording=record["id"]))["result"]["plan"]
    room = shown["floors"][0]["rooms"][0]
    assert room["label"] == "manual" and isinstance(room["lx"], int) and isinstance(room["ly"], int)
    assert record["plan"]["floors"][0]["rooms"][0]["label"] == "left", "die Aufzeichnung selbst bleibt unverändert"


async def test_an_alarm_stores_the_plan_of_its_own_system_only(hass: HomeAssistant) -> None:
    """Seit 1.137.0 hat jede Anlage ihren Plan: der Plan einer anderen Anlage steht nie im Abbild."""
    entry = await setup_alarm(hass)
    hass.data[DATA_PLANS].systems["andere_anlage"] = {"rev": 0, "floors": copy.deepcopy(FLOORS)}
    await _alarm(hass)
    assert "plan" not in entry.runtime_data.recorder.recordings[0]


async def test_without_a_plan_the_alarm_has_no_snapshot(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await setup_alarm(hass)
    await _alarm(hass)
    assert "plan" not in entry.runtime_data.recorder.recordings[0]
    client = await hass_ws_client(hass)
    assert (await _ws(client, type=f"{DOMAIN}/log"))["result"]["systems"][0]["recordings"][0]["replay"] == {"plan": False, "pre": False}


async def test_a_plan_that_is_too_large_is_not_stored(hass: HomeAssistant, monkeypatch) -> None:
    entry = await setup_alarm(hass)
    hass.data[DATA_PLANS].systems[entry.entry_id] = {"rev": 0, "floors": copy.deepcopy(FLOORS)}
    monkeypatch.setattr(recording, "RECORDING_PLAN_MAX", 50)
    await _alarm(hass)
    assert "plan" not in entry.runtime_data.recorder.recordings[0]


@pytest.mark.parametrize("part", ["_plan_snapshot", "_stop_pre"])
async def test_a_failing_snapshot_or_lead_in_never_stops_the_alarm_or_its_recording(hass: HomeAssistant, monkeypatch, caplog, part: str) -> None:
    """Scheitert: Abbild oder Start des Vorlaufs werfen. Der Alarm löst aus, die Aufzeichnung läuft und endet wie immer."""
    entry = await setup_alarm(hass)
    hass.data[DATA_PLANS].systems[entry.entry_id] = {"rev": 0, "floors": copy.deepcopy(FLOORS)}

    def boom(*_args: Any) -> None:
        raise RuntimeError("kaputt")

    monkeypatch.setattr(recording.AlarmRecorder, part, boom)
    await _alarm(hass)
    record = entry.runtime_data.recorder.recordings[0]
    assert record["end"] is None and [e["kind"] for e in record["entries"]][:2] == ["sensor", "state"]
    # Der Fehler bleibt an seiner Stelle (eine Zeile im Log), er erreicht nie den Aufrufer
    assert ("The plan could not be stored" if part == "_plan_snapshot" else "The lead-in of the alarm recording could not be started") in caplog.text
    if part == "_plan_snapshot":
        assert entry.runtime_data.recorder._pre_task is not None, "der Vorlauf startet trotzdem"
    hass.states.async_set(MOTION, "on")
    await hass.async_block_till_done()
    assert record["entries"][-1]["sensor"] == MOTION, "die Sensoren werden weiter aufgezeichnet"
    monkeypatch.undo()
    await _end(hass)
    assert record["end"] is not None


async def test_a_hanging_lead_in_never_delays_the_alarm_and_ends_with_the_system(hass: HomeAssistant, monkeypatch) -> None:
    """Hängt: der Verlauf antwortet nie. Alarm, Aufzeichnung und Deaktivieren laufen; das Entladen beendet die Aufgabe."""
    started = asyncio.Event()

    async def hang(self, record, start) -> None:
        started.set()
        await asyncio.Event().wait()

    monkeypatch.setattr(recording.AlarmRecorder, "_async_pre", hang)
    entry = await setup_alarm(hass)
    await _alarm(hass)
    await asyncio.wait_for(started.wait(), 1)
    recorder = entry.runtime_data.recorder
    record = recorder.recordings[0]
    task = recorder._pre_task
    assert task is not None and not task.done()
    await _end(hass)
    assert record["end"] is not None and "pre" not in record
    assert await hass.config_entries.async_unload(entry.entry_id)
    await asyncio.sleep(0)
    assert task.cancelled() or task.done()


# ----- Vorlauf -----


def _states(begin, *items: tuple[float, str]) -> list[State]:
    return [State(WINDOW, state, last_changed=begin + timedelta(seconds=sec), last_updated=begin + timedelta(seconds=sec)) for sec, state in items]


def test_the_lead_in_lists_what_was_open_at_the_start_and_every_change() -> None:
    start = dt_util.utcnow()
    begin = start - timedelta(seconds=60)
    states = {
        WINDOW: _states(begin, (-500, "on"), (10, "off"), (20, "on"), (20.5, "on"), (30, "unavailable")),
        MOTION: [State(MOTION, "off", last_changed=begin - timedelta(seconds=5))],
        "binary_sensor.tuer": [State("binary_sensor.tuer", "on", last_changed=begin - timedelta(hours=3))],
    }
    out = pre_entries(states, begin, start, [])
    assert [e for e in out if e.get("init")] == [
        {"t": begin.isoformat(), "sensor": WINDOW, "to": "on", "init": True},
        {"t": begin.isoformat(), "sensor": "binary_sensor.tuer", "to": "on", "init": True},
    ], "nur, was zu Beginn nicht zu war; ein Sensor ohne Wechsel bleibt mit seinem Stand"
    assert [(e["to"], e["t"]) for e in out if not e.get("init")] == [
        ("off", (begin + timedelta(seconds=10)).isoformat()), ("on", (begin + timedelta(seconds=20)).isoformat()), ("gone", (begin + timedelta(seconds=30)).isoformat())]


def test_the_lead_in_does_not_repeat_the_trigger_and_is_limited() -> None:
    start = dt_util.utcnow()
    begin = start - timedelta(seconds=60)
    trigger = begin + timedelta(seconds=59.4)
    states = {WINDOW: _states(begin, (-5, "off"), (59.4004, "on"))}
    recorded = [{"t": trigger.isoformat(), "kind": "sensor", "sensor": WINDOW, "to": "on"}]
    assert pre_entries(states, begin, start, recorded) == [], "der Auslöser steht schon in der Aufzeichnung (der Recorder rundet die Zeit anders)"
    assert len(pre_entries(states, begin, start, [])) == 1
    flutter = {WINDOW: _states(begin, (-5, "off"), *((0.1 * i + 1, "on" if i % 2 else "off") for i in range(1, 500)))}
    out = pre_entries(flutter, begin, start, [])
    assert len(out) == RECORDING_PRE_MAX and out[-1]["t"] == (begin + timedelta(seconds=0.1 * 499 + 1)).isoformat(), "die letzten Wechsel vor dem Alarm bleiben"


# ----- Backup: Protokoll und Alarme -----


async def test_a_backup_carries_log_and_finished_alarms_also_an_automatic_one(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await setup_alarm(hass)
    hass.data[DATA_PLANS].systems[entry.entry_id] = {"rev": 0, "floors": copy.deepcopy(FLOORS)}
    await _alarm(hass)
    await _end(hass)
    await _alarm(hass)  # läuft noch: gehört nicht ins Backup
    client = await hass_ws_client(hass)
    data = (await _ws(client, type=f"{DOMAIN}/export"))["result"]
    log = data["systems"][0]["log"]
    recorder = entry.runtime_data.recorder
    assert [r["id"] for r in log["recordings"]] == [recorder.recordings[1]["id"]] and log["recordings"][0]["plan"] == {"floors": FLOORS}
    assert log["events"] == entry.runtime_data.events.events
    # Kopien: das Backup ändert sich nicht mehr, wenn das Protokoll weiterläuft
    exported = await backup.async_export(hass, "1")
    count = len(exported["systems"][0]["log"]["events"])
    await _end(hass)
    assert len(exported["systems"][0]["log"]["events"]) == count
    # Automatische Backups tragen dasselbe (1.122.0). Ändert sich nur das Protokoll, entsteht kein zweites Backup: das neueste bekommt den Stand von jetzt
    assert await backup.async_create_backup(hass, "1", "", auto=True) is not None
    async def automatic() -> list[dict]:
        # Je Backup eine eigene Datei: aus dem Verzeichnis die automatischen, jedes aus seiner Datei gelesen
        return [await backup._read(hass, b["id"]) for b in await backup.async_list_backups(hass) if b["auto"]]

    first = await automatic()
    assert len(first) == 1 and len(first[0]["data"]["systems"][0]["log"]["recordings"]) == 2
    assert await backup.async_create_backup(hass, "1", "", auto=True) is None, "nichts geändert: kein zweites automatisches Backup"
    await _alarm(hass)
    await _end(hass)
    assert await backup.async_create_backup(hass, "1", "", auto=True) is None, "nur das Protokoll ist neu: kein zweites Backup"
    again = await automatic()
    assert len(again) == 1 and again[0]["id"] == first[0]["id"] and len(again[0]["data"]["systems"][0]["log"]["recordings"]) == 3, "das neueste trägt das Protokoll von jetzt"
    assert again[0]["created"] > first[0]["created"]
    # Geänderte Einstellungen: ein neues Backup wie bisher
    hass.config_entries.async_update_entry(entry, options={**entry.options, "entry_delay": 44})
    await hass.async_block_till_done()
    assert await backup.async_create_backup(hass, "1", "", auto=True) is not None
    assert len(await automatic()) == 2
    manual = await backup.async_create_backup(hass, "1", "von Hand")
    full = await backup.async_get_backup(hass, manual["id"])
    assert len(full["systems"][0]["log"]["recordings"]) == 3


async def test_restoring_adds_what_is_missing_and_never_replaces_or_doubles(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await setup_alarm(hass)
    await _alarm(hass)
    await _end(hass)
    client = await hass_ws_client(hass)
    data = (await _ws(client, type=f"{DOMAIN}/export"))["result"]
    runtime = entry.runtime_data
    old_id = runtime.recorder.recordings[0]["id"]
    preview = (await _ws(client, type=f"{DOMAIN}/import", data=data, dry_run=True))["result"]
    assert preview["log"] == {"events": len(runtime.events.events), "alarms": 1}
    # Das Protokoll ist weg (zum Beispiel zurückgesetzt), ein neuer Alarm kam dazu
    kept = len(runtime.events.events)
    runtime.events.events.clear()
    runtime.recorder.recordings.clear()
    await _alarm(hass)
    await _end(hass)
    new_id = runtime.recorder.recordings[0]["id"]
    new_events = len(runtime.events.events)
    off = await _ws(client, type=f"{DOMAIN}/import", data=data, restore_log=False)
    assert off["success"] and [r["id"] for r in runtime.recorder.recordings] == [new_id], "ohne den Schalter bleibt das Protokoll, wie es ist"
    assert (await _ws(client, type=f"{DOMAIN}/import", data=data))["success"]
    runtime = entry.runtime_data
    assert [r["id"] for r in runtime.recorder.recordings] == [new_id, old_id], "neueste zuerst, nichts ersetzt"
    assert runtime.recorder.recordings[1]["seen"] is True, "ein zurückgeholter Alarm zeigt keinen roten Kreis"
    assert len(runtime.events.events) == kept + new_events
    times = [e["t"] for e in runtime.events.events]
    assert times == sorted(times, reverse=True)
    # Noch einmal: nichts doppelt
    assert (await _ws(client, type=f"{DOMAIN}/import", data=data))["success"]
    await hass.async_block_till_done()
    runtime = entry.runtime_data
    assert len(runtime.recorder.recordings) == 2 and len(runtime.events.events) == kept + new_events


async def test_a_running_alarm_stays_first_when_older_alarms_come_back(hass: HomeAssistant) -> None:
    entry = await setup_alarm(hass)
    await _alarm(hass)
    await _end(hass)
    recorder = entry.runtime_data.recorder
    old = copy.deepcopy(recorder.recordings)
    recorder.recordings.clear()
    await _alarm(hass)
    assert recorder.async_import(old) == 1
    assert recorder.current is recorder.recordings[0] and recorder.recordings[0]["end"] is None
    await _end(hass)
    assert recorder.recordings[0]["end"] is not None and len(recorder.recordings) == 2


def _record(**kw: Any) -> dict[str, Any]:
    return {"id": "2026-11-30T12:22:20+00:00", "start": "2026-11-30T12:22:20+00:00", "end": "2026-11-30T12:22:43+00:00", "ended_by": "Leo", "mode": "home", "sensor": WINDOW,
            "entries": [{"t": "2026-11-30T12:22:20+00:00", "kind": "sensor", "sensor": WINDOW, "to": "on"}], "seen": False, **kw}


def test_alarms_from_a_backup_are_checked_value_by_value() -> None:
    good = _record(plan={"floors": FLOORS}, pre={"from": "2026-11-30T12:21:20+00:00", "entries": [{"t": "2026-11-30T12:22:00+00:00", "sensor": MOTION, "to": "on"}, {"t": "x", "sensor": MOTION, "to": "on"}, {"t": "2026-11-30T12:22:01+00:00", "sensor": MOTION, "to": "<b>"}]})
    out = valid_backup_recordings([good, "x", _record(id="kein Datum"), _record(id="2026-11-29T00:00:00+00:00", end=None), good])
    assert len(out) == 1, "ungültige, laufende und doppelte Alarme fallen weg"
    assert out[0]["seen"] is True and out[0]["plan"] == {"floors": FLOORS}
    assert out[0]["pre"]["entries"] == [{"t": "2026-11-30T12:22:00+00:00", "sensor": MOTION, "to": "on"}]
    # Ein Abbild mit einem freien Wert (käme als CSS-Klasse ins Panel) wird verworfen, der Alarm bleibt
    bad_plan = copy.deepcopy(FLOORS)
    bad_plan[0]["rooms"][0]["size"] = 'xl" onclick="x'
    assert "plan" not in valid_backup_recordings([_record(plan={"floors": bad_plan})])[0]
    # Einträge: nur JSON-Werte in Grenzen; ein zu langer Text oder eine tiefe Verschachtelung nimmt nur den Eintrag mit
    deep: Any = "x"
    for _ in range(8):
        deep = [deep]
    entries = [{"t": "2026-11-30T12:22:21+00:00", "kind": "step", "action": "a" * 5000}, {"t": "2026-11-30T12:22:22+00:00", "kind": "step", "x": deep},
               {"t": "2026-11-30T12:22:23+00:00", "kind": "state", "state": "disarmed"}, {"kind": "state"}, 5]
    assert valid_backup_recordings([_record(entries=entries)])[0]["entries"] == [entries[2]]
    assert len(valid_backup_recordings([_record(id=f"2026-11-{d:02d}T00:00:{s:02d}+00:00") for d in range(1, 29) for s in range(10)])) == RECORDINGS_KEEP
    assert valid_backup_recordings(None) == [] and valid_backup_recordings({"a": 1}) == []


def test_a_backup_log_is_read_only_up_to_twice_what_a_backup_carries() -> None:
    """
    Die Prüfung läuft im Event-Loop (Review 2026-12-14, WS-8): Millionen ungültiger Einträge hielten Home Assistant Sekunden an. Angesehen wird
    höchstens das Doppelte dessen, was ein Backup trägt; ein echtes Backup hat nie mehr als die Grenze, für es ändert sich nichts.
    """
    good = {"t": "2026-11-30T12:22:20+00:00", "state": "triggered"}
    assert valid_backup_events([{}] * (2 * EVENTS_KEEP - 1) + [good]) == [good]
    assert valid_backup_events([{}] * (2 * EVENTS_KEEP) + [good]) == []
    assert len(valid_backup_recordings(["x"] * (2 * RECORDINGS_KEEP - 1) + [_record()])) == 1
    assert valid_backup_recordings(["x"] * (2 * RECORDINGS_KEEP) + [_record()]) == []


def test_events_from_a_backup_are_checked_value_by_value() -> None:
    good = {"t": "2026-11-30T12:22:20+00:00", "state": "triggered", "mode": "home", "by": None, "sensor": WINDOW}
    assert valid_backup_events([good, {"state": "x"}, {"t": "nie"}, "x", {"t": good["t"], "by": "a" * 1000}, {"t": good["t"], "x": object()}]) == [good]
    assert len(valid_backup_events([good] * (EVENTS_KEEP + 50))) == EVENTS_KEEP
    assert valid_backup_events("x") == []


async def test_a_backup_with_a_broken_log_is_still_a_valid_backup(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await setup_alarm(hass)
    client = await hass_ws_client(hass)
    data = (await _ws(client, type=f"{DOMAIN}/export"))["result"]
    data["systems"][0]["log"] = {"events": "kaputt", "recordings": [{"id": 5}]}
    assert (await _ws(client, type=f"{DOMAIN}/import", data=data))["success"]
    data["systems"][0]["log"] = "kaputt"
    assert (await _ws(client, type=f"{DOMAIN}/import", data=data))["success"]
    await hass.async_block_till_done()
    assert entry.runtime_data.recorder.recordings == []


async def test_the_log_in_a_backup_never_carries_a_code(hass: HomeAssistant, hass_ws_client) -> None:
    from custom_components.alarmageddon.code import hash_code

    # Acht Ziffern: vier kämen im Export zufällig vor (Zeitstempel mit Mikrosekunden), der Test schlüge dann ohne Leck an
    code_hash, salt = hash_code("47115823")
    await setup_alarm(hass, codes=[{"id": "a", "name": "Anna", "user_id": None, "hash": code_hash, "salt": salt}])
    await _alarm(hass)
    await call(hass, "alarm_disarm", code="47115823")
    await hass.async_block_till_done()
    client = await hass_ws_client(hass)
    text = json.dumps((await _ws(client, type=f"{DOMAIN}/export"))["result"])
    assert code_hash not in text and salt not in text and "47115823" not in text


def test_a_plan_snapshot_bigger_than_any_recording_is_never_checked(monkeypatch) -> None:
    """Review 2026-12-14: ein Abbild über RECORDING_PLAN_MAX gibt es in keinem echten Backup; es wird verworfen, ohne es zu prüfen (Stillstand)."""
    from custom_components.alarmageddon import recording
    from custom_components.alarmageddon.const import RECORDING_PLAN_MAX

    calls: list[Any] = []
    real = recording.valid_snapshot
    monkeypatch.setattr(recording, "valid_snapshot", lambda raw: calls.append(raw) or real(raw))
    big = copy.deepcopy(FLOORS)
    big[0]["name"] = big[0].get("name", "")  # gültig, nur zu gross
    big.extend([copy.deepcopy(FLOORS[0]) for _ in range(RECORDING_PLAN_MAX // max(1, len(str(FLOORS[0]))) + 2)])
    out = recording.valid_backup_recordings([_record(plan={"floors": big})])
    assert len(out) == 1 and "plan" not in out[0], "der Alarm bleibt, nur ohne Abbild"
    assert calls == [], "das zu grosse Abbild wird nie geprüft"
    out = recording.valid_backup_recordings([_record(plan={"floors": FLOORS})])
    assert out[0]["plan"] == {"floors": FLOORS} and len(calls) == 1
