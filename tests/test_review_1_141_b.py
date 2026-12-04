"""
Code-Review 1.141.0, Teil B (Aktionen, workflow.py). Jeder Test sichert eine Zusage, die bis 1.140.x nicht galt:

- H4: in einer Aktions-Gruppe läuft je Schritt höchstens eine Kopie nebenher; ein Ton "bis zum Deaktivieren" in einer Gruppe "bis deaktiviert"
  vervielfachte sich jede Sekunde.
- M6: Wiederholen und Pausieren eines HealthCheck enden mit dem Alarm, auch nach einem Nachalarm.
- M7: "Rückgängig nach einer Zeit" in einem Lauf neben dem Alarm gilt über Neuladen und Neustart (bis 1.140.x schaltete das Neuladen sofort zurück).
- N6: die Grenze des Wächters für Töne rechnet mit der Zahl der Lautsprecher (kein falscher Befund "hängt" bei mehreren hängenden).
- N7: ein hängender Dienstaufruf ist eine Hintergrundaufgabe: er hält das Warten von Home Assistant auf seine Aufgaben nicht auf.
"""

from __future__ import annotations

import asyncio
from datetime import timedelta
from typing import Any

import pytest
from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.core import HomeAssistant, ServiceCall, State
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_mock_service, mock_restore_cache_with_extra_data
from pytest_homeassistant_custom_component.test_util.aiohttp import AiohttpClientMocker

from custom_components.alarmageddon import workflow as wf
from custom_components.alarmageddon.const import DATA_HEALTHCHECK, DATA_HEALTHCHECK_HOLDS, DOMAIN, WORKFLOW_STORE_KEY

from .conftest import ALARM, FRONT_DOOR, MOTION, WINDOW, options, setup_alarm
from .test_alarm import advance, call, open_sensor, settle, state
from .test_healthcheck_hold import alarm as hc_alarm
from .test_healthcheck_hold import step as hc_step

PLAYER = "media_player.wohnzimmer"
PLAYERS = ["media_player.wohnzimmer", "media_player.kueche", "media_player.bad"]
LIGHT = "switch.licht"
PLUG = "switch.steckdose"


def _group(mode: str, steps: list[dict[str, Any]], **more: Any) -> dict[str, Any]:
    return {"type": "group", "mode": mode, "steps": steps, **more}


async def _speaker(hass: HomeAssistant) -> dict[str, list[ServiceCall]]:
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    hass.states.async_set(PLAYER, "idle")
    hass.states.async_set(LIGHT, "off")
    return {name: async_mock_service(hass, *name.split(".")) for name in (
        "media_player.play_media", "media_player.media_stop", "media_player.volume_set", "switch.turn_on", "switch.turn_off")}


async def _tick(hass: HomeAssistant, freezer, seconds: int) -> None:
    for _ in range(seconds):
        await advance(hass, freezer, 1)


def _open(runner: wf.WorkflowRunner) -> int:
    return len([t for t in runner._side_tasks if not t.done()])


# ----- H4: höchstens eine laufende Kopie je Schritt einer Gruppe -----


async def test_an_endless_tone_in_a_group_until_disarmed_plays_once_and_never_multiplies(hass: HomeAssistant, freezer) -> None:
    s = await _speaker(hass)
    tone = {"type": "sound", "players": [PLAYER], "sound": "siren", "duration": 0}
    entry = await setup_alarm(hass, workflows={"home": [_group("until_disarmed", [tone])]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    runner = entry.runtime_data.workflow
    await _tick(hass, freezer, 30)
    assert len(s["media_player.play_media"]) == 1, "ein Ton bis zum Deaktivieren startet genau einmal"
    assert _open(runner) == 2, "nur die Gruppe und ihr einer Ton laufen"
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.DISARMED and runner.running is None
    assert _open(runner) == 0 and s["media_player.media_stop"], "Deaktivieren beendet Gruppe und Ton"
    await _tick(hass, freezer, 10)
    assert len(s["media_player.play_media"]) == 1


async def test_a_tone_with_a_duration_in_a_group_repeats_without_overlapping(hass: HomeAssistant, freezer) -> None:
    s = await _speaker(hass)
    tone = {"type": "sound", "players": [PLAYER], "sound": "siren", "duration": 5, "wait": False}
    entry = await setup_alarm(hass, workflows={"home": [_group("until_disarmed", [tone])]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    runner = entry.runtime_data.workflow
    for _ in range(24):
        await _tick(hass, freezer, 1)
        assert _open(runner) <= 2, "nie zwei Töne desselben Schritts nebeneinander"
    assert 4 <= len(s["media_player.play_media"]) <= 5, "der Ton wiederholt sich nach seinem Ende (alle 5 bis 6 Sekunden)"
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert _open(runner) == 0


async def test_a_short_step_in_a_group_with_a_count_still_runs_every_round(hass: HomeAssistant, freezer) -> None:
    s = await _speaker(hass)
    on = {"type": "action", "action": "switch.turn_on", "target": [LIGHT]}
    await setup_alarm(hass, workflows={"home": [_group("count", [on], count=4)]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await _tick(hass, freezer, 10)
    assert len(s["switch.turn_on"]) == 4, "ein Schritt, der schon fertig ist, läuft in jeder Runde"


# ----- M6: HealthCheck-Halten endet mit dem Alarm, auch nach einem Nachalarm -----


async def test_repeat_and_pause_of_a_health_check_end_with_the_alarm_after_a_realarm(hass: HomeAssistant, freezer, hass_storage, aioclient_mock: AiohttpClientMocker) -> None:
    async_mock_service(hass, "switch", "turn_on")
    steps = [{"type": "wait", "seconds": 5}, hc_step(repeat=True, pause=True)]
    entry = await hc_alarm(hass, freezer, hass_storage, aioclient_mock, steps)
    hass.config_entries.async_update_entry(entry, options={**entry.options, "realarm_enabled": True, "realarm_count": 3})
    await settle(hass)
    entry = hass.config_entries.async_get_entry(entry.entry_id)
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    await _tick(hass, freezer, 7)
    assert hass.data.get(DATA_HEALTHCHECK_HOLDS), "der Schritt hält den Dienst an"
    await open_sensor(hass, FRONT_DOOR)  # weiterer Sensor: Nachalarm, der Lauf wird ersetzt
    runner = entry.runtime_data.workflow
    assert [e for e in entry.runtime_data.events.events if e.get("kind") == "realarm"], "der Nachalarm läuft"
    assert runner.running and runner.running.get("hc"), "der neue Lauf kennt das Halten des Alarms"
    await call(hass, "alarm_disarm")  # vor dem Schritt "HealthCheck melden" des Nachalarms
    await settle(hass)
    assert not hass.data.get(DATA_HEALTHCHECK_HOLDS), "Deaktivieren beendet Wiederholen und Pausieren"
    assert not hass.data[DATA_HEALTHCHECK]._paused and not hass.data[DATA_HEALTHCHECK]._repeats


async def test_ending_an_alarm_releases_holds_its_run_does_not_know(hass: HomeAssistant, freezer, hass_storage, aioclient_mock: AiohttpClientMocker) -> None:
    """Ein Halten, das der laufende Lauf nicht kennt (ersetzter Lauf), bleibt nie über das Ende des Alarms hinaus."""
    entry = await hc_alarm(hass, freezer, hass_storage, aioclient_mock, [{"type": "wait", "seconds": 60}])
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    runner = entry.runtime_data.workflow
    runner._hc_apply([{"hid": "abc", "suffix": "/2", "repeat": True, "pause": True}])
    assert hass.data.get(DATA_HEALTHCHECK_HOLDS) and not runner.running.get("hc")
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert not hass.data.get(DATA_HEALTHCHECK_HOLDS)
    assert not hass.data[DATA_HEALTHCHECK]._paused and not hass.data[DATA_HEALTHCHECK]._repeats


async def test_a_test_run_never_inherits_the_holds_of_an_alarm(hass: HomeAssistant) -> None:
    entry = await setup_alarm(hass, workflows={"home": [{"type": "wait", "seconds": 5}]})
    runner = entry.runtime_data.workflow
    run: dict[str, Any] = {"trigger": "home", "test": True, "snapshot": {}, "sonos": []}
    await runner._prepare(run, [], {"hc": [{"hid": "abc"}], "test": False})
    assert "hc" not in run
    run = {"trigger": "home", "test": False, "snapshot": {}, "sonos": []}
    await runner._prepare(run, [], {"hc": [{"hid": "abc"}], "test": False, "after": True})
    assert "hc" not in run, "nie aus einem Lauf neben dem Alarm"


# ----- M7: Rückgängig nach einer Zeit neben dem Alarm über Neuladen und Neustart -----


def _plug(seconds: int) -> dict[str, Any]:
    return {"type": "action", "action": "switch.turn_on", "target": [PLUG], "undo_after": seconds}


async def _armed_with_plug(hass: HomeAssistant, freezer) -> tuple[MockConfigEntry, dict[str, list[ServiceCall]]]:
    s = {name: async_mock_service(hass, *name.split(".")) for name in ("switch.turn_on", "switch.turn_off")}
    entry = await setup_alarm(hass, workflows={"home": [{"type": "action", "action": "switch.turn_on", "target": [LIGHT]}]}, workflows_armed={"home": [_plug(600)]})
    await call(hass, "alarm_arm_home")
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.ARMED_HOME and len(s["switch.turn_on"]) == 1
    await advance(hass, freezer, 60)
    hass.config_entries.async_update_entry(entry, options={**entry.options, "entry_delay": 25})  # Neuladen
    await settle(hass)
    return entry, s


async def test_undo_beside_the_alarm_keeps_its_time_across_a_reload(hass: HomeAssistant, freezer) -> None:
    entry, s = await _armed_with_plug(hass, freezer)
    assert not s["switch.turn_off"], "das Neuladen schaltet nicht vor der Zeit zurück"
    assert len(s["switch.turn_on"]) == 1, "die Schritte des Laufs laufen nicht noch einmal"
    await advance(hass, freezer, 538)
    assert not s["switch.turn_off"]
    await advance(hass, freezer, 3)
    assert len(s["switch.turn_off"]) == 1 and s["switch.turn_off"][0].data["entity_id"] == [PLUG]
    assert entry.runtime_data.workflow.running is None, "danach ist der Lauf zu Ende"
    await advance(hass, freezer, 900)
    assert len(s["switch.turn_off"]) == 1


async def test_disarming_after_the_reload_switches_back_at_once(hass: HomeAssistant, freezer) -> None:
    entry, s = await _armed_with_plug(hass, freezer)
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert len(s["switch.turn_off"]) == 1, "Deaktivieren schaltet sofort zurück"
    await advance(hass, freezer, 900)
    assert len(s["switch.turn_off"]) == 1 and entry.runtime_data.workflow.running is None


async def test_an_alarm_after_the_reload_takes_over_the_undo_with_its_time(hass: HomeAssistant, freezer) -> None:
    entry, s = await _armed_with_plug(hass, freezer)
    await open_sensor(hass, WINDOW)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert not s["switch.turn_off"], "der Alarm schaltet nicht vor der Zeit zurück"
    await advance(hass, freezer, 541)
    assert len(s["switch.turn_off"]) == 1, "nach der Restzeit zurück, auch im Alarm"


@pytest.mark.parametrize(("elapsed", "left"), [(60, 540), (599, 1), (900, 0)], ids=["nach 60 s", "kurz vor Ende", "Zeit schon um"])
async def test_undo_beside_the_alarm_keeps_its_time_across_a_restart(hass: HomeAssistant, hass_storage, freezer, elapsed: int, left: int) -> None:
    s = {name: async_mock_service(hass, *name.split(".")) for name in ("switch.turn_on", "switch.turn_off")}
    started = dt_util.utcnow() - timedelta(seconds=elapsed)
    key = f"{WORKFLOW_STORE_KEY}.undoside"
    pending = {"domain": "switch", "service": "turn_off", "target": [PLUG], "at": (started + timedelta(seconds=600)).isoformat()}
    run = {"trigger": "home", "index": 0, "test": False, "after": True, "phase": "armed", "snapshot": {}, "sonos": [], "steps": [_plug(600)], "undo": [pending]}
    hass_storage[key] = {"version": 1, "minor_version": 1, "key": key, "data": run}
    data = {"mode": "home", "deadline": None, "bypassed": [], "triggered_by": None, "changed_by": None}
    mock_restore_cache_with_extra_data(hass, [(State(ALARM, "armed_home"), data)])
    for entity in (FRONT_DOOR, WINDOW, MOTION):
        hass.states.async_set(entity, "off")
    config = MockConfigEntry(domain=DOMAIN, entry_id="undoside", title="Haus", data={"name": "Haus"}, options=options(workflows_armed={"home": [_plug(600)]}))
    config.add_to_hass(hass)
    assert await hass.config_entries.async_setup(config.entry_id)
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.ARMED_HOME
    assert not s["switch.turn_on"], "die Schritte des Laufs laufen nach dem Neustart nicht noch einmal"
    if left:
        assert not s["switch.turn_off"], "der Neustart schaltet nicht vor der Zeit zurück"
        if left > 1:
            await advance(hass, freezer, left - 1)
            assert not s["switch.turn_off"]
        await advance(hass, freezer, 2)
    else:
        await advance(hass, freezer, 1)
    assert len(s["switch.turn_off"]) == 1


async def test_undo_of_the_exit_delay_goes_on_after_a_reload_and_ends_with_it(hass: HomeAssistant, freezer) -> None:
    """Neuladen mitten in der Ausgangsverzögerung: der Ton der Verzögerung läuft weiter und übernimmt den Gegendienst; er endet mit der Verzögerung."""
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    hass.states.async_set(PLAYER, "idle")
    played = async_mock_service(hass, "media_player", "play_media")
    for name in ("media_player.media_stop", "media_player.volume_set"):
        async_mock_service(hass, *name.split("."))
    s = {name: async_mock_service(hass, *name.split(".")) for name in ("switch.turn_on", "switch.turn_off")}
    chime = {"type": "chime", "players": [PLAYER], "sound": "tone_pip", "duration": 5, "delay": True}
    entry = await setup_alarm(hass, workflows_arming={"away": [{**_plug(600), "wait": False}, chime]})
    await call(hass, "alarm_arm_away")
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.ARMING and len(s["switch.turn_on"]) == 1
    await advance(hass, freezer, 10)
    before = len(played)
    hass.config_entries.async_update_entry(entry, options={**entry.options, "entry_delay": 25})  # Neuladen
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.ARMING
    assert len(played) > before, "der Ton der Verzögerung läuft weiter"
    assert not s["switch.turn_off"], "das Neuladen schaltet nicht zurück"
    run = entry.runtime_data.workflow.running
    assert run and run.get("phase") == "arming" and run.get("undo"), "der fortgesetzte Lauf trägt den Gegendienst"
    await advance(hass, freezer, 15)
    assert not s["switch.turn_off"]
    await advance(hass, freezer, 10)
    assert state(hass) == AlarmControlPanelState.ARMED_AWAY
    assert len(s["switch.turn_off"]) == 1, "mit dem Ende der Verzögerung zurück, wie ohne Neuladen"


async def test_a_restart_in_the_alarm_keeps_the_undo_of_a_run_beside_it_and_starts_the_alarm_actions(hass: HomeAssistant, hass_storage, freezer) -> None:
    s = {name: async_mock_service(hass, *name.split(".")) for name in ("switch.turn_on", "switch.turn_off")}
    key = f"{WORKFLOW_STORE_KEY}.undotrig"
    pending = {"domain": "switch", "service": "turn_off", "target": [PLUG], "at": (dt_util.utcnow() + timedelta(seconds=300)).isoformat()}
    run = {"trigger": "home", "index": 0, "test": False, "after": True, "phase": "armed", "snapshot": {}, "sonos": [], "steps": [_plug(600)], "undo": [pending]}
    hass_storage[key] = {"version": 1, "minor_version": 1, "key": key, "data": run}
    data = {"mode": "home", "deadline": None, "bypassed": [], "triggered_by": WINDOW, "changed_by": None}
    mock_restore_cache_with_extra_data(hass, [(State(ALARM, "triggered"), data)])
    for entity in (FRONT_DOOR, WINDOW, MOTION):
        hass.states.async_set(entity, "off")
    siren = {"type": "action", "action": "switch.turn_on", "target": [LIGHT]}
    config = MockConfigEntry(domain=DOMAIN, entry_id="undotrig", title="Haus", data={"name": "Haus"},
                             options=options(workflows={"home": [siren, {"type": "wait", "seconds": 3600}]}, workflows_armed={"home": [_plug(600)]}))
    config.add_to_hass(hass)
    assert await hass.config_entries.async_setup(config.entry_id)
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert [c.data["entity_id"] for c in s["switch.turn_on"]] == [[LIGHT]], "die Alarmaktionen beginnen"
    assert not s["switch.turn_off"]
    await advance(hass, freezer, 301)
    assert len(s["switch.turn_off"]) == 1 and s["switch.turn_off"][0].data["entity_id"] == [PLUG]


async def test_a_test_run_still_switches_back_when_reloaded(hass: HomeAssistant) -> None:
    assert wf.WorkflowRunner._side_undos({"test": True, "after": True, "undo": [{"domain": "switch"}]}) == []
    assert wf.WorkflowRunner._side_undos({"test": False, "undo": [{"domain": "switch"}]}) == [], "ein Alarmlauf läuft selbst weiter"
    assert wf.WorkflowRunner._side_undos({"after": True, "undo": [{"domain": "switch"}, "kaputt"]}) == [{"domain": "switch"}]


# ----- N6: Grenze für Töne je Lautsprecher -----


@pytest.mark.parametrize("kind", ["sound", "chime", "dechime", "prealarm"])
@pytest.mark.parametrize("count", [1, 3, 8])
def test_the_budget_of_a_tone_covers_every_call_of_every_speaker(kind: str, count: int) -> None:
    step = {"type": kind, "players": [f"media_player.p{i}" for i in range(count)], "sound": "pre_beep", "duration": 5}
    # Warten auf das Ende eines alten Laufs, Merken, je Lautsprecher eine Lautstärke, letzter Start, Stopp, je Lautsprecher vier Aufrufe zum Zurückstellen
    worst = wf.HANDOVER_TIMEOUT + wf.SNAPSHOT_TIMEOUT + count * wf.SERVICE_TIMEOUT + 2 * wf.SERVICE_TIMEOUT + 4 * count * wf.SERVICE_TIMEOUT + 5
    assert wf.step_budget(step) > worst
    older = {"type": kind, "players": step["players"], "sound": "pre_beep", "repeat": 1}
    assert wf.step_budget(older) > worst - 5
    assert wf.step_budget({"type": kind, "players": "kaputt", "sound": "pre_beep", "duration": 5}) < float("inf")


async def test_three_hanging_speakers_never_count_as_a_hanging_step(hass: HomeAssistant, monkeypatch) -> None:
    for name, value in (("SERVICE_TIMEOUT", 0.2), ("SNAPSHOT_TIMEOUT", 0.05), ("WATCHDOG_GRACE", 0.05), ("HANDOVER_TIMEOUT", 0.05)):
        monkeypatch.setattr(wf, name, value)
    notes: list[str] = []
    original = wf.WorkflowRunner._note

    def spy(self, label: str) -> None:
        notes.append(label)
        original(self, label)

    monkeypatch.setattr(wf.WorkflowRunner, "_note", spy)
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    for player in PLAYERS:
        hass.states.async_set(player, "off", {"volume_level": 0.2, "is_volume_muted": False})
    release = asyncio.Event()

    async def hang(_call: ServiceCall) -> None:
        await release.wait()

    for service in ("play_media", "media_stop", "volume_set", "volume_mute", "turn_off"):
        hass.services.async_register("media_player", service, hang)
    on = async_mock_service(hass, "switch", "turn_on")
    tone = {"type": "prealarm", "players": PLAYERS, "sound": "pre_beep", "duration": 1, "volumes": {p: 0.3 + i / 10 for i, p in enumerate(PLAYERS)},
            "restore": True, "wait": True}
    try:
        await setup_alarm(hass, workflows={"home": [tone, {"type": "action", "action": "switch.turn_on", "target": [LIGHT]}]})
        await call(hass, "alarm_arm_home")
        hass.states.async_set(WINDOW, "on")
        for _ in range(120):
            await asyncio.sleep(0.1)
            if on:
                break
        assert on, "der Schritt danach läuft"
        assert "prealarm" not in notes, "der Wächter greift bei mehreren hängenden Lautsprechern nicht zu früh ein"
    finally:
        release.set()
        await hass.services.async_call("alarm_control_panel", "alarm_disarm", {"entity_id": ALARM}, blocking=False)
        for _ in range(30):
            await asyncio.sleep(0)


# ----- N7: hängender Aufruf als Hintergrundaufgabe -----


async def test_a_hanging_call_never_holds_up_home_assistant_waiting_for_its_tasks(hass: HomeAssistant, monkeypatch) -> None:
    monkeypatch.setattr(wf, "SERVICE_TIMEOUT", 0.1)
    started = asyncio.Event()
    cancelled = asyncio.Event()

    async def hang(_call: ServiceCall) -> None:
        started.set()
        try:
            await asyncio.Event().wait()
        except asyncio.CancelledError:
            cancelled.set()
            raise

    hass.services.async_register("switch", "turn_on", hang)
    entry = await setup_alarm(hass, workflows={"home": [{"type": "action", "action": "switch.turn_on", "target": [LIGHT]}]})
    await call(hass, "alarm_arm_home")
    hass.states.async_set(WINDOW, "on")
    await asyncio.wait_for(started.wait(), 2)
    await asyncio.sleep(0.3)  # die Grenze ist um, der Aufruf hängt weiter
    runner = entry.runtime_data.workflow
    assert runner._late, "der Aufruf läuft nach der Grenze weiter"
    await asyncio.wait_for(hass.async_block_till_done(), 2)  # bis 1.140.x wartete das ewig auf den hängenden Aufruf
    await hass.services.async_call("alarm_control_panel", "alarm_disarm", {"entity_id": ALARM}, blocking=False)
    await asyncio.wait_for(cancelled.wait(), 2)  # Deaktivieren beendet den hängenden Aufruf
    assert not runner._late
