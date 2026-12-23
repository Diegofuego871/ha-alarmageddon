"""
Code-Review 1.141.0, Teil D: Ablagen und grosse Daten, ohne dass sich für den Nutzer etwas sichtbar ändert.

Zusagen, die hier gesichert sind:
- Im Alarm wird alle paar Sekunden nur der laufende Alarm geschrieben (eigene Ablage), nie alle Alarme der Anlage; er steht trotzdem spätestens
  nach RECORDING_SAVE_DELAY auf der Platte, auch beim Beenden von Home Assistant, und ein Neustart setzt ihn fort.
- Was eine Ablage im Executor serialisiert, ist eine eigene Kopie: der Event-Loop ändert danach nichts mehr daran.
- Der laufende Alarm geht mit der Anlage (Entfernen, Zurücksetzen, Aufräumen der Reste).
- Das Abbild des Plans liegt beim Auslösen bereit (kein `json.dumps`, keine tiefe Kopie vor den Alarmaktionen) und folgt jeder Änderung des Plans.
- Die Liste der Backups kommt aus einem kleinen Verzeichnis, aber nur, solange es zur Ablage passt.
- Ein laufender Vorfall der Überwachung steht spätestens nach SAVE_DELAY auf der Platte, auch wenn jede Sekunde ein neuer Wert kommt.
- Der Empfangsverlauf kürzt nur vorne und kommt zum selben Ergebnis wie bisher.
- Der Verlauf von Home Assistant wird im Executor ausgewertet, mit demselben Ergebnis.
"""

from __future__ import annotations

import asyncio
import copy
import json
import threading
from datetime import timedelta
from typing import Any

from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.const import EVENT_HOMEASSISTANT_FINAL_WRITE
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import async_fire_time_changed

from custom_components import alarmageddon as integration
from custom_components.alarmageddon import backup, last_change, plans as plans_module, reception, recording, sensor_history
from custom_components.alarmageddon.const import (
    DATA_PLANS,
    INCIDENTS_OPEN_STORE_KEY,
    RECORDING_OPEN_STORE_KEY,
    RECORDING_SAVE_DELAY,
    RECORDINGS_STORE_KEY,
)
from custom_components.alarmageddon.monitor_incidents import SAVE_DELAY, MonitorIncidents

from .conftest import MOTION, WINDOW, setup_alarm
from .test_alarm import advance, call, open_sensor, settle, state
from .test_monitor import _rule, _setup, _value, set_temp
from .test_replay import FLOORS



def _keys(entry_id: str) -> tuple[str, str]:
    return f"{RECORDINGS_STORE_KEY}.{entry_id}", f"{RECORDING_OPEN_STORE_KEY}.{entry_id}"


async def _tick(hass: HomeAssistant, freezer, seconds: float = 1) -> None:
    freezer.tick(timedelta(seconds=seconds))
    async_fire_time_changed(hass, dt_util.utcnow())
    await settle(hass)


async def _trigger(hass: HomeAssistant, freezer) -> None:
    await call(hass, "alarm_arm_away")
    await advance(hass, freezer, 31)
    await open_sensor(hass, WINDOW)
    assert state(hass) == AlarmControlPanelState.TRIGGERED


# ----- M8: der laufende Alarm in eigener Ablage -----


async def test_during_an_alarm_only_the_running_alarm_is_written_and_both_are_right_afterwards(hass: HomeAssistant, hass_storage, freezer) -> None:
    entry = await setup_alarm(hass)
    main, running = _keys(entry.entry_id)
    recorder = entry.runtime_data.recorder
    old = {"id": "2026-01-01T00:00:00+00:00", "start": "2026-01-01T00:00:00+00:00", "end": "2026-01-01T00:01:00+00:00", "ended_by": None, "mode": "home",
           "sensor": WINDOW, "entries": [], "seen": True}
    recorder.recordings.append(old)
    await _trigger(hass, freezer)
    hass_storage.pop(main, None)
    for index in range(10):
        hass.states.async_set(MOTION, "on" if index % 2 == 0 else "off")
        await _tick(hass, freezer)
    assert main not in hass_storage, "im Alarm werden die abgeschlossenen Alarme nie neu geschrieben"
    stored = hass_storage[running]["data"]
    assert stored["end"] is None and sum(e.get("sensor") == MOTION for e in stored["entries"]) >= 8
    await call(hass, "alarm_disarm")
    await _tick(hass, freezer, RECORDING_SAVE_DELAY + 1)
    assert running not in hass_storage, "nach dem Alarm ist die eigene Ablage weg"
    done = hass_storage[main]["data"]
    assert [r["id"] for r in done] == [recorder.recordings[0]["id"], old["id"]] and done[0]["end"] is not None
    assert done[0]["entries"] == recorder.recordings[0]["entries"]


async def test_the_data_handed_to_the_store_never_changes_afterwards(hass: HomeAssistant, freezer, monkeypatch) -> None:
    """Der Store serialisiert im Executor: was er bekommt, muss bleiben, wie es war, auch wenn der Alarm weiterläuft und endet."""
    entry = await setup_alarm(hass)
    recorder = entry.runtime_data.recorder
    handed: list[tuple[Any, str]] = []

    def capture(store):
        real = store.async_save

        async def save(data):
            handed.append((data, json.dumps(data, sort_keys=True)))
            await real(data)

        return save

    monkeypatch.setattr(recorder._store, "async_save", capture(recorder._store))
    monkeypatch.setattr(recorder._open_store, "async_save", capture(recorder._open_store))
    await _trigger(hass, freezer)
    for index in range(4):
        hass.states.async_set(MOTION, "on" if index % 2 == 0 else "off")
        await _tick(hass, freezer, RECORDING_SAVE_DELAY + 1)
    await call(hass, "alarm_disarm")
    await _tick(hass, freezer, RECORDING_SAVE_DELAY + 1)
    # Gelesen ändert einen abgeschlossenen Alarm an Ort und Stelle: was schon übergeben ist, bleibt
    recorder.async_mark_seen(recorder.recordings[0]["id"])
    await _tick(hass, freezer, RECORDING_SAVE_DELAY + 1)
    hass.states.async_set(MOTION, "on")
    await settle(hass)
    assert len(handed) >= 4
    for data, text in handed:
        assert json.dumps(data, sort_keys=True) == text, "nach der Übergabe verändert"


async def test_a_restart_continues_the_running_alarm_from_its_own_store(hass: HomeAssistant, hass_storage) -> None:
    now = dt_util.utcnow().isoformat()
    main, running = _keys("rec1141")
    finished = {"id": "2026-01-01T00:00:00+00:00", "start": "2026-01-01T00:00:00+00:00", "end": "2026-01-01T00:01:00+00:00", "entries": [], "seen": True}
    hass_storage[main] = {"version": 1, "minor_version": 1, "key": main, "data": [finished]}
    open_record = {"id": now, "start": now, "end": None, "ended_by": None, "mode": "home", "sensor": WINDOW, "seen": False,
                   "entries": [{"t": now, "kind": "state", "state": "triggered", "sensor": WINDOW}]}
    hass_storage[running] = {"version": 1, "minor_version": 1, "key": running, "data": open_record}
    recorder = recording.AlarmRecorder(hass, "rec1141", None)  # type: ignore[arg-type]
    await recorder.async_load()
    assert recorder.current == open_record and [r["id"] for r in recorder.recordings] == [now, finished["id"]]


async def test_a_finished_alarm_wins_over_a_stale_running_copy(hass: HomeAssistant, hass_storage, freezer) -> None:
    """Absturz zwischen dem Schreiben der abgeschlossenen Alarme und dem Löschen der eigenen Ablage: der abgeschlossene gilt, die Kopie geht."""
    now = dt_util.utcnow().isoformat()
    main, running = _keys("rec1141")
    stale = {"id": now, "start": now, "end": None, "entries": [{"t": now, "kind": "state", "state": "triggered"}], "seen": False}
    done = {**stale, "end": now, "entries": [*stale["entries"], {"t": now, "kind": "state", "state": "disarmed"}]}
    hass_storage[main] = {"version": 1, "minor_version": 1, "key": main, "data": [done]}
    hass_storage[running] = {"version": 1, "minor_version": 1, "key": running, "data": stale}
    recorder = recording.AlarmRecorder(hass, "rec1141", None)  # type: ignore[arg-type]
    await recorder.async_load()
    assert recorder.current is None and recorder.recordings == [done]
    await _tick(hass, freezer, RECORDING_SAVE_DELAY + 1)
    assert running not in hass_storage


async def test_an_old_store_with_the_running_alarm_inside_keeps_working(hass: HomeAssistant, hass_storage, freezer) -> None:
    """Ablage bis 1.140.x: der laufende Alarm steht in der Hauptablage. Er läuft weiter und zieht beim nächsten Schreiben in seine eigene."""
    now = dt_util.utcnow().isoformat()
    main, running = _keys("rec1141")
    old_open = {"id": now, "start": now, "end": None, "entries": [{"t": now, "kind": "state", "state": "triggered"}], "seen": False}
    hass_storage[main] = {"version": 1, "minor_version": 1, "key": main, "data": [old_open]}
    recorder = recording.AlarmRecorder(hass, "rec1141", None)  # type: ignore[arg-type]
    await recorder.async_load()
    assert recorder.current == old_open
    recorder._save()
    await _tick(hass, freezer, RECORDING_SAVE_DELAY + 1)
    assert hass_storage[running]["data"]["id"] == now and hass_storage[main]["data"] == []


async def test_the_running_alarm_is_written_when_home_assistant_stops(hass: HomeAssistant, hass_storage, freezer) -> None:
    entry = await setup_alarm(hass)
    _main, running = _keys(entry.entry_id)
    await _trigger(hass, freezer)
    hass_storage.pop(running, None)
    hass.states.async_set(MOTION, "on")
    await settle(hass)
    assert running not in hass_storage
    hass.bus.async_fire(EVENT_HOMEASSISTANT_FINAL_WRITE)
    await hass.async_block_till_done()
    assert any(e.get("sensor") == MOTION for e in hass_storage[running]["data"]["entries"])


async def test_the_running_alarm_goes_with_the_system_and_with_leftovers(hass: HomeAssistant, hass_storage, monkeypatch) -> None:
    _main, running = _keys("gone1141")
    hass_storage[running] = {"version": 1, "minor_version": 1, "key": running, "data": {}}
    await recording.async_remove_recordings(hass, "gone1141")
    assert running not in hass_storage
    # Reste einer Anlage, die es nicht mehr gibt
    await setup_alarm(hass)
    hass_storage[running] = {"version": 1, "minor_version": 1, "key": running, "data": {}}
    monkeypatch.setattr(integration, "_storage_names", lambda _path: list(hass_storage))
    await integration._async_cleanup_leftovers(hass)
    assert running not in hass_storage


# ----- N16: Abbild des Plans liegt bereit -----


async def test_the_plan_snapshot_is_ready_before_the_alarm_and_follows_every_change(hass: HomeAssistant, freezer, monkeypatch) -> None:
    entry = await setup_alarm(hass)
    plans = hass.data[DATA_PLANS]
    plans.systems[entry.entry_id] = {"rev": 3, "floors": copy.deepcopy(FLOORS)}
    plans._prepare_snapshots()
    calls: list[str] = []
    real_dumps, real_deepcopy = plans_module.json.dumps, plans_module.copy.deepcopy
    monkeypatch.setattr(plans_module.json, "dumps", lambda *a, **k: calls.append("dumps") or real_dumps(*a, **k))
    monkeypatch.setattr(plans_module.copy, "deepcopy", lambda *a, **k: calls.append("deepcopy") or real_deepcopy(*a, **k))
    await _trigger(hass, freezer)
    assert calls == [], "beim Auslösen nichts mehr rechnen"
    record = entry.runtime_data.recorder.recordings[0]
    assert record["plan"] == {"floors": FLOORS}
    await call(hass, "alarm_disarm")
    monkeypatch.undo()
    # Der Plan ändert sich an Ort und Stelle (wie bei einem Anzeigenamen) und zählt die Revision weiter: das nächste Abbild zeigt den neuen Stand
    plans.systems[entry.entry_id]["floors"][0]["marks"][0]["name"] = "Küche"
    plans.systems[entry.entry_id]["rev"] += 1
    size, floors = plans.snapshot_of(entry.entry_id)
    assert floors[0]["marks"][0]["name"] == "Küche" and size == len(json.dumps(plans.floors_of(entry.entry_id)))
    assert record["plan"] == {"floors": FLOORS}, "das Abbild des früheren Alarms bleibt"


async def test_saving_a_plan_prepares_the_snapshot(hass: HomeAssistant) -> None:
    entry = await setup_alarm(hass)
    plans = hass.data[DATA_PLANS]
    await plans.async_save(entry.entry_id, copy.deepcopy(FLOORS), plans.rev_of(entry.entry_id))
    cached = plans._snapshots[entry.entry_id]
    assert cached[0] == plans.rev_of(entry.entry_id) and cached[1] is plans.floors_of(entry.entry_id) and cached[3] == plans.floors_of(entry.entry_id)
    assert cached[3] is not plans.floors_of(entry.entry_id)


# ----- M9: Backups -----


# Seit der eigenen Datei je Backup (Entscheid des Nutzers 2026-12-05) gibt es die eine grosse Ablage nicht mehr; das Verzeichnis gilt, solange es zu
# den Dateien passt (weitere Prüfungen in tests/test_backup_files.py)


async def test_the_backup_list_comes_from_the_index_only_while_it_fits(hass: HomeAssistant, hass_storage, monkeypatch) -> None:
    await setup_alarm(hass)
    await backup.async_create_backup(hass, None, "eins")
    two = await backup.async_create_backup(hass, None, "zwei")
    expected = await backup.async_list_backups(hass)
    assert [b["name"] for b in expected] == ["zwei", "eins"]
    real = backup._read

    async def refuse(_hass, _backup_id):
        raise AssertionError("den Inhalt eines Backups gelesen")

    monkeypatch.setattr(backup, "_read", refuse)
    assert await backup.async_list_backups(hass) == expected
    # Absturz zwischen Datei und Verzeichnis (oder fremde Änderung): das Verzeichnis passt nicht mehr und wird aus den Dateien nachgeführt
    monkeypatch.setattr(backup, "_read", real)
    hass_storage.pop(f"alarmageddon.backup.{two['id']}")
    assert [b["name"] for b in await backup.async_list_backups(hass)] == ["eins"]
    monkeypatch.setattr(backup, "_read", refuse)
    assert [b["name"] for b in await backup.async_list_backups(hass)] == ["eins"], "danach wieder aus dem nachgeführten Verzeichnis"


async def test_without_an_index_the_list_reads_the_files(hass: HomeAssistant, hass_storage) -> None:
    await setup_alarm(hass)
    await backup.async_create_backup(hass, None, "eins")
    hass_storage.pop(backup.INDEX_STORE_KEY)
    assert [b["name"] for b in await backup.async_list_backups(hass)] == ["eins"]
    assert backup.INDEX_STORE_KEY in hass_storage, "nachgeführt"


async def test_a_backup_created_while_the_list_is_read_is_never_missing_afterwards(hass: HomeAssistant, hass_storage, monkeypatch) -> None:
    """
    1.141.1 (Code-Review): entsteht ein Backup, während die Liste gelesen wird (automatisches Backup beim Start), darf es danach nie fehlen. Seit
    der eigenen Datei je Backup führt die Liste das Verzeichnis unter derselben Sperre nach wie das Erstellen: sie wartet und sieht das neue Backup.
    """
    await setup_alarm(hass)
    await backup.async_create_backup(hass, None, "eins")
    hass_storage.pop(backup.INDEX_STORE_KEY)  # ohne Verzeichnis: die Liste liest die Dateien und baut es neu
    real = backup._load_index
    started: list[asyncio.Task] = []
    busy: list[bool] = []

    async def index_then_create(h):
        result = await real(h)
        if not busy:
            # Zuerst merken: neuere Versionen von Home Assistant starten die Aufgabe sofort, sie kommt selbst wieder hier vorbei
            busy.append(True)
            started.append(hass.async_create_task(backup.async_create_backup(hass, None, "zwei")))  # zwischen dem Lesen und dem Nachführen
            await asyncio.sleep(0)
        return result

    monkeypatch.setattr(backup, "_load_index", index_then_create)
    await backup.async_list_backups(hass)
    await started[0]
    monkeypatch.setattr(backup, "_load_index", real)
    assert [b["name"] for b in await backup.async_list_backups(hass)] == ["zwei", "eins"]


async def test_hashing_and_copying_a_backup_run_in_the_executor(hass: HomeAssistant, monkeypatch) -> None:
    await setup_alarm(hass)
    loop_thread = threading.get_ident()
    threads: list[int] = []
    real = backup._prepare

    def prepare(*args):
        threads.append(threading.get_ident())
        return real(*args)

    monkeypatch.setattr(backup, "_prepare", prepare)
    await backup.async_create_backup(hass, None, "eins")
    assert threads and loop_thread not in threads


# ----- M11: Vorfälle der Überwachung -----


async def test_a_running_incident_reaches_the_disk_while_values_keep_coming(hass: HomeAssistant, hass_storage, freezer) -> None:
    """Seit 2.40.0 in der eigenen Ablage der laufenden Vorfälle; die Zusage bleibt: spätestens SAVE_DELAY nach der ersten Änderung auf der Platte."""
    entry, _pushes = await _setup(hass, [_rule(_value(), hold=0)])
    key = f"{INCIDENTS_OPEN_STORE_KEY}.{entry.entry_id}"
    await set_temp(hass, "9.5")
    hass_storage.pop(key, None)
    for index in range(3 * SAVE_DELAY + 1):
        freezer.tick(timedelta(seconds=1))
        async_fire_time_changed(hass, dt_util.utcnow())
        await set_temp(hass, "10" if index % 2 == 0 else "11")
    assert key in hass_storage, "geschrieben, obwohl jede Sekunde ein Wert kam"
    (stored,) = hass_storage[key]["data"]
    assert stored["end"] is None and len(stored["samples"]) >= 3


async def test_an_unchanged_value_adds_no_point_once_the_chart_exists(hass: HomeAssistant) -> None:
    incidents = MonitorIncidents(hass, "inc1141")
    incidents.begin({"id": "r1", "name": "Regel"}, {"number": 5, "kind": "value"}, "2026-12-04T10:00:00+00:00")
    incidents.sample("r1", 5, "2026-12-04T10:00:01+00:00")  # zweiter Punkt: erst damit gibt es eine Grafik
    rev = incidents.rev
    incidents.sample("r1", 5, "2026-12-04T10:00:02+00:00")
    incidents.sample("r1", 5.0, "2026-12-04T10:00:03+00:00")
    (incident,) = incidents.incidents
    assert [v for _t, v in incident["samples"]] == [5, 5] and incidents.rev == rev
    incidents.sample("r1", 7, "2026-12-04T10:00:04+00:00")
    incidents.end("r1", {"number": 7, "value": "7"}, "2026-12-04T10:00:05+00:00")
    assert [v for _t, v in incident["samples"]] == [5, 5, 7, 7] and incident["high"] == 7 and incident["low"] == 5


# ----- N12: Empfangsverlauf -----


def _old_prune(rows: dict[str, list[list[float]]], now: float, keep: float) -> dict[str, list[list[float]]]:
    """So kürzte die Aufzeichnung bis 1.140.x."""
    out = {}
    for dev, items in rows.items():
        kept = [b for b in items if b[0] >= now - keep]
        if kept:
            out[dev] = kept
    return out


def test_pruning_the_reception_log_gives_the_same_result_as_before(hass: HomeAssistant) -> None:
    log = reception.ReceptionLog(hass)
    now = 10_000_000.0
    blocks = {
        "a": [[now - 90_000 + i * 300, -70, -75, -65] for i in range(400)],
        "b": [[now - 200_000 + i * 300, -70, -75, -65] for i in range(10)],  # ganz abgelaufen
        "c": [[now - 100, -70, -75, -65]],
    }
    hours = {"a": [[now - 40 * 86400 + i * 3600, -70, -75, -65] for i in range(40 * 24)]}
    log.load({"kind": {"a": "dbm", "b": "dbm", "c": "dbm"}, "blocks": copy.deepcopy(blocks), "hours": copy.deepcopy(hours)}, now)
    assert log._blocks == _old_prune(blocks, now, reception.KEEP_BLOCKS)
    assert log._hours == _old_prune(hours, now, reception.KEEP_HOURS)
    assert "b" not in log._kind


def test_a_clock_going_back_keeps_the_reception_log_in_order(hass: HomeAssistant) -> None:
    log = reception.ReceptionLog(hass)
    log.record("d", "dbm", -70, 1_000_000.0)
    log.record("d", "dbm", -71, 1_000_400.0)  # schliesst den ersten Block
    log.record("d", "dbm", -72, 999_000.0)  # Uhr geht zurück: schliesst den zweiten, der dritte beginnt früher
    log.record("d", "dbm", -73, 1_000_900.0)
    starts = [b[0] for b in log._blocks["d"]]
    assert starts == sorted(starts) and len(starts) == 3


def test_the_reception_snapshot_never_changes_afterwards(hass: HomeAssistant) -> None:
    log = reception.ReceptionLog(hass)
    log.record("d", "dbm", -70, 1_000_000.0)
    snapshot = log._snapshot()
    text = json.dumps(snapshot, sort_keys=True)
    log.record("d", "dbm", -71, 1_000_010.0)
    log.record("d", "dbm", -72, 1_000_400.0)
    log.prune(1_000_400.0 + 4000)
    assert json.dumps(snapshot, sort_keys=True) == text


# ----- N11: Verlauf im Executor ausgewertet -----


class _Recorder:
    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass

    async def async_add_executor_job(self, target, *args):
        return await self.hass.async_add_executor_job(target, *args)


async def test_the_history_is_evaluated_in_the_executor_with_the_same_result(hass: HomeAssistant, monkeypatch) -> None:
    from homeassistant.components import recorder as recorder_component
    from homeassistant.components.recorder import history

    start = dt_util.utcnow() - timedelta(hours=2)
    rows = [
        {"state": "off", "last_changed": (start + timedelta(minutes=30)).isoformat()},
        {"state": "on", "last_changed": (start + timedelta(minutes=10)).isoformat()},
        {"state": "unavailable", "last_changed": (start + timedelta(minutes=40)).isoformat()},
        {"state": "on", "last_changed": (start + timedelta(minutes=50)).isoformat()},
    ]
    monkeypatch.setattr(history, "get_significant_states", lambda *_a, **_k: {WINDOW: rows})
    monkeypatch.setattr(recorder_component, "get_instance", lambda _hass: _Recorder(_hass))
    hass.config.components.add("recorder")
    loop_thread = threading.get_ident()
    threads: list[int] = []
    real = last_change._item

    def item(raw):
        threads.append(threading.get_ident())
        return real(raw)

    monkeypatch.setattr(last_change, "_item", item)
    monkeypatch.setattr(sensor_history, "_item", item)
    changes = await last_change.async_history_changes(hass, [WINDOW])
    states = await sensor_history.async_states(hass, WINDOW, start)
    expected = sorted(p for raw in rows if (p := real(raw)))
    assert states == expected
    assert changes == {WINDOW: last_change.last_real_change(expected).isoformat()} == {WINDOW: (start + timedelta(minutes=50)).isoformat()}
    assert threads and loop_thread not in threads
