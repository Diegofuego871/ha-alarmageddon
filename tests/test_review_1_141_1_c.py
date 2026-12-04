"""
Code-Review 1.141.1, Teil C (Zustandsautomat nach Neustart und Neuladen): jeder Fehler zuerst gegen den alten Code rot gesehen.

Zusagen, die hier gesichert sind:
- Eine wiederhergestellte Ein- oder Ausgangsverzögerung endet zur eingestellten Zeit, auch wenn der Start der Alarmaktionen lange dauert (er stellt
  die Geräte eines gespeicherten Laufs zurück, Gerät für Gerät, je bis zur Zeitgrenze). Bis 1.141.0 lief sie erst nach diesem Start weiter: mit
  hängenden Lautsprechern kam der Alarm Minuten zu spät. Der Alarm hat trotzdem Eintrag, Aufzeichnung, Meldung und Alarmaktionen; die Aktionen
  starten genau einmal.
- Ist die Verzögerung schon während des Neustarts abgelaufen, endet sie, sobald Protokoll, Aufzeichnung und Meldungen zuhören, nicht erst nach dem
  Start der Aktionen. Die Aktionen beim Scharfschalten laufen danach trotzdem, genau einmal.
- Öffnet während des Neuladens ein Sensor ohne Verzögerung, nachdem die Eingangsverzögerung abgelaufen ist, bleibt die Haustür der Auslöser
  (Protokoll, Aufzeichnung, Meldung); das Fenster ist ein weiterer Sensor im Alarm. Bis 1.141.0 ersetzte es den Auslöser.
- Ein Ausfall in der Ausgangsverzögerung wird gemeldet, auch wenn die Verzögerung während des Neuladens abläuft.
- Pflichtfälle des Automaten (CLAUDE.md): Deaktivieren während der wiederhergestellten Verzögerung, Neustart während des Alarms, Sensor fällt im
  scharfen Zustand aus, jeweils während der Start der Aktionen noch hängt.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from datetime import timedelta
from typing import Any
from unittest.mock import patch

from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import async_mock_service

from custom_components.alarmageddon import events as events_mod

from .conftest import ALARM, FRONT_DOOR, WINDOW, setup_alarm
from .test_alarm import call, settle, state
from .test_review_1_58 import ENTRY_ID, SIREN, SIREN_ON, WORKFLOW_KEY, _alarm_recipient, _boot, _restore_cache
from .test_review_1_141_a import _events, _set, _states

# Restzeit einer noch laufenden Verzögerung beim Start: deutlich länger als die Einrichtung bis zu den Zuhörern (Bruchteile einer Sekunde), damit
# sie sicher endet, während die Aktionen noch zurückstellen
RUNNING = 3.0
PLAYERS = ["media_player.kueche", "media_player.bad", "media_player.buero"]
BLINDS = "switch.rolllaeden"
ARMED_STEP = [{"type": "action", "action": "switch.turn_on", "target": [BLINDS]}]
DELAY = 30


class _Hang:
    """Lautsprecher, die nicht antworten, bis der Test sie freigibt: das Zurückstellen beim Start der Aktionen hängt so lange."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.started, self.release = asyncio.Event(), asyncio.Event()
        for service in ("media_stop", "volume_set"):
            hass.services.async_register("media_player", service, self._call)

    async def _call(self, _call: ServiceCall) -> None:
        self.started.set()
        await self.release.wait()


def _stored_test_run(hass_storage: dict[str, Any]) -> None:
    """Beim Neustart lag ein Test der Alarmaktionen in der Ablage: der Start der Aktionen stellt seine drei Lautsprecher zurück."""
    run = {"trigger": "home", "index": 0, "test": True, "steps": None, "sonos": [],
           "snapshot": {p: {"state": "idle", "attributes": {"volume_level": 0.2}} for p in PLAYERS}}
    hass_storage[WORKFLOW_KEY] = {"version": 1, "key": WORKFLOW_KEY, "data": run}


def _in(seconds: float) -> str:
    return (dt_util.utcnow() + timedelta(seconds=seconds)).isoformat()


def _now_state(hass: HomeAssistant) -> str | None:
    current = hass.states.get(ALARM)
    return current.state if current else None


async def _until(check: Callable[[], Any], seconds: float = RUNNING + 4) -> None:
    loop = asyncio.get_running_loop()
    end = loop.time() + seconds
    while not check():
        assert loop.time() < end, "nicht rechtzeitig"
        await asyncio.sleep(0.02)


async def _slow_boot(hass: HomeAssistant, hang: _Hang, **overrides: Any) -> tuple[asyncio.Task, Any]:
    """Start wie nach einem Neustart; zurück, sobald der Start der Aktionen am Zurückstellen hängt."""
    boot = asyncio.create_task(_boot(hass, **overrides))
    await asyncio.wait_for(hang.started.wait(), 5)
    return boot, hass.config_entries.async_get_entry(ENTRY_ID)


async def _finish(hass: HomeAssistant, hang: _Hang, boot: asyncio.Task) -> None:
    hang.release.set()
    await asyncio.wait_for(boot, 30)
    await settle(hass)


def _alarm_run(entry) -> bool:
    run = entry.runtime_data.workflow.running
    return run is not None and not run.get("test") and not run.get("after")


# ----- Befund 3: die Verzögerung wartet nie auf den Start der Aktionen -----


async def test_entry_delay_ends_on_time_while_the_actions_restore_a_stored_run(hass: HomeAssistant, hass_storage) -> None:
    siren = async_mock_service(hass, "switch", "turn_on")
    pushes = async_mock_service(hass, "notify", "handy")
    _alarm_recipient(hass_storage)
    hang = _Hang(hass)
    _stored_test_run(hass_storage)
    _restore_cache(hass, "pending", mode="home", triggered_by=FRONT_DOOR, deadline=_in(RUNNING))
    boot, entry = await _slow_boot(hass, hang, workflows={"home": SIREN_ON})
    try:
        assert _now_state(hass) == AlarmControlPanelState.PENDING
        await _until(lambda: _now_state(hass) == AlarmControlPanelState.TRIGGERED)
        await _until(lambda: siren and pushes)
        assert not hang.release.is_set() and not boot.done(), "mitten im Start der Aktionen"
        assert [e["sensor"] for e in _states(entry, "triggered")] == [FRONT_DOOR]
        assert entry.runtime_data.recorder.current is not None
        assert "Alarm" in pushes[0].data["title"]
        assert siren[0].data["entity_id"] == [SIREN]
    finally:
        await _finish(hass, hang, boot)
    assert len(siren) == 1, "die Aktionen starten genau einmal"
    assert _alarm_run(entry)


async def test_expired_entry_delay_alarms_before_the_actions_have_started(hass: HomeAssistant, hass_storage) -> None:
    siren = async_mock_service(hass, "switch", "turn_on")
    pushes = async_mock_service(hass, "notify", "handy")
    _alarm_recipient(hass_storage)
    hang = _Hang(hass)
    _stored_test_run(hass_storage)
    _restore_cache(hass, "pending", mode="home", triggered_by=FRONT_DOOR, deadline=_in(-5))
    boot, entry = await _slow_boot(hass, hang, workflows={"home": SIREN_ON})
    try:
        assert _now_state(hass) == AlarmControlPanelState.TRIGGERED
        assert [e["sensor"] for e in _states(entry, "triggered")] == [FRONT_DOOR]
        assert entry.runtime_data.recorder.current is not None
        await _until(lambda: pushes)
        assert "Alarm" in pushes[0].data["title"]
    finally:
        await _finish(hass, hang, boot)
    assert len(siren) == 1, "die Aktionen holen den Alarm nach, genau einmal"
    assert _alarm_run(entry)


async def test_exit_delay_ends_on_time_while_the_actions_restore_a_stored_run(hass: HomeAssistant, hass_storage) -> None:
    armed = async_mock_service(hass, "switch", "turn_on")
    hang = _Hang(hass)
    _stored_test_run(hass_storage)
    _restore_cache(hass, "arming", mode="away", deadline=_in(RUNNING))
    boot, entry = await _slow_boot(hass, hang, workflows_armed={"away": ARMED_STEP})
    try:
        assert _now_state(hass) == AlarmControlPanelState.ARMING
        await _until(lambda: _now_state(hass) == AlarmControlPanelState.ARMED_AWAY)
        await _until(lambda: armed)
        assert not boot.done(), "mitten im Start der Aktionen"
        assert _states(entry, "armed_away"), "das Scharfwerden steht im Protokoll"
    finally:
        await _finish(hass, hang, boot)
    assert [c.data["entity_id"] for c in armed] == [[BLINDS]], "Aktionen beim Scharfschalten genau einmal"


async def test_expired_exit_delay_arms_before_the_actions_have_started_and_runs_them_after(hass: HomeAssistant, hass_storage) -> None:
    armed = async_mock_service(hass, "switch", "turn_on")
    hang = _Hang(hass)
    _stored_test_run(hass_storage)
    _restore_cache(hass, "arming", mode="away", deadline=_in(-5))
    boot, entry = await _slow_boot(hass, hang, workflows_armed={"away": ARMED_STEP})
    try:
        assert _now_state(hass) == AlarmControlPanelState.ARMED_AWAY, "die Zone ist überwacht, ohne auf die Aktionen zu warten"
        assert _states(entry, "armed_away")
    finally:
        await _finish(hass, hang, boot)
    assert [c.data["entity_id"] for c in armed] == [[BLINDS]], "die Aktionen beim Scharfschalten laufen nach ihrem Start, genau einmal"


async def test_expired_exit_delay_runs_the_actions_on_arming_once(hass: HomeAssistant) -> None:
    armed = async_mock_service(hass, "switch", "turn_on")
    _restore_cache(hass, "arming", mode="away", deadline=_in(-5))
    await _boot(hass, workflows_armed={"away": ARMED_STEP})
    assert state(hass) == AlarmControlPanelState.ARMED_AWAY
    assert [c.data["entity_id"] for c in armed] == [[BLINDS]]


async def test_armed_again_while_the_actions_start_runs_the_actions_on_arming_only_once(hass: HomeAssistant, hass_storage) -> None:
    """Deaktiviert und wieder scharf, während die Aktionen noch starten: das hat ihr Zuhörer gesehen, das Nachholen entfällt."""
    armed = async_mock_service(hass, "switch", "turn_on")
    hang = _Hang(hass)
    _stored_test_run(hass_storage)
    _restore_cache(hass, "arming", mode="away", deadline=_in(-5))
    boot, entry = await _slow_boot(hass, hang, workflows_armed={"away": ARMED_STEP}, exit_delay_away=0)
    try:
        ctl = entry.runtime_data.controller
        await ctl.async_disarm(None)
        await ctl.async_arm("away", None)
        assert _now_state(hass) == AlarmControlPanelState.ARMED_AWAY
        await _until(lambda: armed)
    finally:
        await _finish(hass, hang, boot)
    assert [c.data["entity_id"] for c in armed] == [[BLINDS]], "nicht noch einmal nachgeholt"


async def test_finishing_the_restore_alone_never_leaves_a_restored_delay_standing(hass: HomeAssistant) -> None:
    """Ohne async_listeners_ready (anderer Aufrufer, späterer Umbau) holt async_finish_restore es nach: die Verzögerung endet trotzdem."""
    entry = await setup_alarm(hass, exit_delay_home=0)
    ctl = entry.runtime_data.controller
    await call(hass, "alarm_arm_home")
    data = {**ctl.restore_data(), "triggered_by": FRONT_DOOR, "deadline": _in(-5)}
    ctl.async_restore("pending", data)
    assert state(hass) == AlarmControlPanelState.PENDING
    ctl.async_finish_restore()
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED


# ----- Befund 9: Reihenfolge nach dem Neuladen -----


def _during_reload(freezer, seconds: float, meanwhile: Callable[[], None] | None = None):
    """Während des Neuladens (vor dem Wiederherstellen) vergeht Zeit, und auf Wunsch ändert sich ein Sensor: niemand hört gerade zu."""
    original = events_mod.EventLog.async_load

    async def load(self) -> None:
        if meanwhile is not None:
            meanwhile()
        freezer.tick(timedelta(seconds=seconds))
        await original(self)

    return patch.object(events_mod.EventLog, "async_load", load)


async def test_window_opened_during_the_reload_does_not_replace_the_trigger_of_the_expired_entry_delay(hass: HomeAssistant, freezer) -> None:
    entry = await setup_alarm(hass, exit_delay_home=0)
    await call(hass, "alarm_arm_home")
    await _set(hass, FRONT_DOOR, "on")
    assert state(hass) == AlarmControlPanelState.PENDING
    with _during_reload(freezer, 25, lambda: hass.states.async_set(WINDOW, "on")):
        assert await hass.config_entries.async_reload(entry.entry_id)
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert hass.states.get(ALARM).attributes["triggered_by"] == FRONT_DOOR
    assert [e["sensor"] for e in _states(entry, "triggered")] == [FRONT_DOOR]
    assert entry.runtime_data.recorder.current["sensor"] == FRONT_DOOR
    assert [e["sensor"] for e in _events(entry, "sensor_again")] == [WINDOW], "das Fenster ist ein weiterer Sensor im Alarm"


async def test_window_opened_during_the_reload_triggers_at_once_in_a_running_entry_delay(hass: HomeAssistant, freezer) -> None:
    """Läuft die Eingangsverzögerung noch, gilt wie live: ein Sensor ohne Verzögerung löst sofort aus und ist der Auslöser."""
    entry = await setup_alarm(hass, exit_delay_home=0)
    await call(hass, "alarm_arm_home")
    await _set(hass, FRONT_DOOR, "on")
    with _during_reload(freezer, 5, lambda: hass.states.async_set(WINDOW, "on")):
        assert await hass.config_entries.async_reload(entry.entry_id)
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert hass.states.get(ALARM).attributes["triggered_by"] == WINDOW


async def test_failure_in_the_exit_delay_is_reported_when_the_delay_expires_during_the_reload(hass: HomeAssistant, freezer) -> None:
    entry = await setup_alarm(hass, exit_delay_home=DELAY)
    await call(hass, "alarm_arm_home")
    await _set(hass, WINDOW, "unavailable")
    with _during_reload(freezer, DELAY + 5):
        assert await hass.config_entries.async_reload(entry.entry_id)
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.ARMED_HOME
    assert [e["sensor"] for e in _events(entry, "sensor_offline")] == [WINDOW]


# ----- Pflichtfälle des Automaten, während der Start der Aktionen hängt -----


async def test_disarm_during_the_restored_entry_delay_while_the_actions_start_slowly(hass: HomeAssistant, hass_storage) -> None:
    siren = async_mock_service(hass, "switch", "turn_on")
    hang = _Hang(hass)
    _stored_test_run(hass_storage)
    _restore_cache(hass, "pending", mode="home", triggered_by=FRONT_DOOR, deadline=_in(RUNNING))
    boot, entry = await _slow_boot(hass, hang, workflows={"home": SIREN_ON})
    try:
        await entry.runtime_data.controller.async_disarm(None)
        assert _now_state(hass) == AlarmControlPanelState.DISARMED
        await asyncio.sleep(RUNNING + 0.5)
        assert _now_state(hass) == AlarmControlPanelState.DISARMED, "die Frist der Verzögerung löst nach dem Deaktivieren nichts mehr aus"
    finally:
        await _finish(hass, hang, boot)
    assert state(hass) == AlarmControlPanelState.DISARMED and not siren


async def test_sensor_failing_after_the_restored_exit_delay_alarms_while_the_actions_start_slowly(hass: HomeAssistant, hass_storage) -> None:
    siren = async_mock_service(hass, "switch", "turn_on")
    hang = _Hang(hass)
    _stored_test_run(hass_storage)
    _restore_cache(hass, "arming", mode="away", deadline=_in(-5))
    boot, entry = await _slow_boot(hass, hang, workflows={"away": SIREN_ON}, sensor_options={WINDOW: {"offline_alarm": True}})
    try:
        assert _now_state(hass) == AlarmControlPanelState.ARMED_AWAY
        hass.states.async_set(WINDOW, "unavailable")
        await _until(lambda: _now_state(hass) == AlarmControlPanelState.TRIGGERED)
        assert [e["sensor"] for e in _events(entry, "sensor_offline")] == [WINDOW]
        assert hass.states.get(ALARM).attributes["triggered_by"] == WINDOW
    finally:
        await _finish(hass, hang, boot)
    assert len(siren) == 1 and _alarm_run(entry)


async def test_restart_during_the_alarm_resumes_its_actions_at_the_saved_step(hass: HomeAssistant, hass_storage) -> None:
    siren = async_mock_service(hass, "switch", "turn_on")
    light = async_mock_service(hass, "light", "turn_on")
    steps = [*SIREN_ON, {"type": "action", "action": "light.turn_on", "target": ["light.flur"]}]
    run = {"trigger": "home", "index": 1, "test": False, "snapshot": {}, "sonos": [], "steps": None, "prepared": True}
    hass_storage[WORKFLOW_KEY] = {"version": 1, "key": WORKFLOW_KEY, "data": run}
    _restore_cache(hass, "triggered", mode="home", triggered_by=WINDOW)
    entry = await _boot(hass, workflows={"home": steps})
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert not siren, "der erste Schritt lief schon vor dem Neustart"
    assert len(light) == 1 and _alarm_run(entry)
