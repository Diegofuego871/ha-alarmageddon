"""
Deaktivieren oder Quittieren im ersten Moment eines Alarms (2.17.4, Review 2026-12-14, CORE-1).

Läuft beim Auslösen noch ein Lauf neben dem Alarm (Voralarm der Eingangsverzögerung, Test), wartet der Start der Alarmaktionen, bis er aufgehört
hat. Bis 2.17.3 fand ein Deaktivieren in dieser Zeit nichts zum Stoppen, und die Alarmaktionen starteten danach trotzdem: Sirene bei deaktivierter
Anlage, ein Ton "bis zum Deaktivieren" ohne Ende, und der verwaiste Lauf hielt die Aktionen des nächsten echten Alarms auf. Zweite Sicherung: ein
liegengebliebener Lauf eines früheren Alarms hält einen neuen Alarm nie auf (`WorkflowRunner._foreign`).

Ohne `freezer`: die Zeitgrenzen von `asyncio.wait` liefen mit eingefrorener Zeit nie ab.
"""

from __future__ import annotations

import asyncio
from datetime import timedelta
from typing import Any

import pytest
from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import async_fire_time_changed, async_mock_service

from custom_components.alarmageddon import workflow as wf

from .conftest import FRONT_DOOR, setup_alarm
from .test_alarm import call, open_sensor, settle, state

PLAYER = "media_player.flur"
SPEAKER = "media_player.wohnzimmer"
WINDOW = "binary_sensor.fenster_kueche"
SIREN, LIGHT = "switch.sirene", "switch.licht"
ALARM = "alarm_control_panel.haus"


def act(target: str) -> dict[str, Any]:
    return {"type": "action", "action": "switch.turn_on", "target": [target], "wait": False}


def prealarm() -> dict[str, Any]:
    return {"type": "prealarm", "players": [PLAYER], "sound": "pre_beep", "duration": 5, "delay": True}


async def _spin(n: int = 20) -> None:
    for _ in range(n):
        await asyncio.sleep(0)


async def _setup(hass: HomeAssistant, stop: Any, **options: Any):
    """Anlage mit Voralarm auf PLAYER; `stop` beantwortet media_stop (so lange dauert das Ende des Voralarms)."""
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    hass.states.async_set(PLAYER, "idle", {"volume_level": 0.2})
    hass.states.async_set(SPEAKER, "idle", {"volume_level": 0.3})
    hass.services.async_register("media_player", "media_stop", stop)
    played = async_mock_service(hass, "media_player", "play_media")
    async_mock_service(hass, "media_player", "volume_set")
    on = async_mock_service(hass, "switch", "turn_on")
    async_mock_service(hass, "switch", "turn_off")
    options.setdefault("workflows_entry", {"home": [prealarm()]})
    entry = await setup_alarm(hass, **options)
    return entry, played, on


async def _to_alarm(hass: HomeAssistant) -> None:
    """Scharf (Zuhause), Tür öffnet (Eingangsverzögerung mit Voralarm), die Frist läuft ab: Alarm, der Voralarm wird gerade gestoppt."""
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, FRONT_DOOR)
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.PENDING
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=21))
    await _spin()
    assert state(hass) == AlarmControlPanelState.TRIGGERED


async def _end_now(hass: HomeAssistant, service: str) -> None:
    domain = "alarm_control_panel" if service == "alarm_disarm" else "alarmageddon"
    await hass.services.async_call(domain, service, {"entity_id": ALARM}, blocking=True)
    await _spin()


def _count(calls: list[ServiceCall], entity_id: str) -> int:
    return len([c for c in calls if entity_id in (c.data.get("entity_id") or [])])


async def _slow(_call: ServiceCall) -> None:
    await asyncio.sleep(0.2)


@pytest.mark.parametrize("service", ["alarm_disarm", "acknowledge"])
async def test_ending_the_alarm_while_the_prealarm_stops_never_starts_its_actions(hass: HomeAssistant, service: str) -> None:
    """Der Lautsprecher braucht 0,2 s für "Stopp"; die Person deaktiviert (quittiert) nach 50 ms: keine Sirene, kein liegengebliebener Lauf."""
    entry, _played, on = await _setup(hass, _slow, workflows={"home": [act(SIREN)]})
    runner = entry.runtime_data.workflow
    await _to_alarm(hass)
    await asyncio.sleep(0.05)
    await _end_now(hass, service)
    assert state(hass) == (AlarmControlPanelState.DISARMED if service == "alarm_disarm" else AlarmControlPanelState.ARMED_HOME)
    await asyncio.sleep(1)
    await settle(hass)
    assert _count(on, SIREN) == 0, "die Alarmaktionen starteten nach dem Ende des Alarms"
    assert runner.running is None, "ein Lauf blieb liegen"


async def test_an_endless_tone_never_starts_after_the_alarm_was_disarmed(hass: HomeAssistant) -> None:
    """Ton "bis zum Deaktivieren" im Alarm: bis 2.17.3 spielte er nach dem Deaktivieren im Fenster ohne Ende."""
    tone = {"type": "sound", "players": [SPEAKER], "sound": "siren", "duration": 0}
    entry, played, _on = await _setup(hass, _slow, workflows={"home": [tone]})
    await _to_alarm(hass)
    await asyncio.sleep(0.05)
    await _end_now(hass, "alarm_disarm")
    await asyncio.sleep(1)
    await settle(hass)
    assert not [c for c in played if c.data["entity_id"] == [SPEAKER]], "der Alarmton startete nach dem Deaktivieren"
    assert entry.runtime_data.workflow.running is None
    assert not [t for t in entry.runtime_data.workflow._side_tasks if not t.done()], "ein Ton läuft weiter"


async def test_the_next_real_alarm_starts_its_actions_after_the_window(hass: HomeAssistant) -> None:
    """Bis 2.17.3 blieb der Lauf liegen, und der nächste echte Alarm schaltete keine Sirene."""
    release = asyncio.Event()

    async def stop(_call: ServiceCall) -> None:
        await release.wait()

    entry, _played, on = await _setup(hass, stop, workflows={"home": [act(SIREN)]})
    await _to_alarm(hass)
    await _end_now(hass, "alarm_disarm")
    release.set()
    await settle(hass)
    await _spin(50)
    await settle(hass)
    assert _count(on, SIREN) == 0
    hass.states.async_set(FRONT_DOOR, "off")
    await settle(hass)
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await settle(hass)
    await _spin(50)
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert _count(on, SIREN) == 1, "der nächste Alarm blieb ohne Aktionen"


async def test_a_hanging_speaker_never_lets_the_actions_start_after_disarming(hass: HomeAssistant, monkeypatch) -> None:
    """Der Lautsprecher antwortet nie auf "Stopp" (Grenzen klein gesetzt): nach dem Deaktivieren keine Sirene, der nächste Alarm hat sie."""
    monkeypatch.setattr(wf, "SNAPSHOT_TIMEOUT", 0.3)
    monkeypatch.setattr(wf, "SERVICE_TIMEOUT", 0.3)
    monkeypatch.setattr(wf, "start_budget", lambda: 0.5)

    async def never(_call: ServiceCall) -> None:
        await asyncio.Event().wait()

    _entry, _played, on = await _setup(hass, never, workflows={"home": [act(SIREN)]})
    await _to_alarm(hass)
    await asyncio.sleep(0.05)
    await _end_now(hass, "alarm_disarm")
    await asyncio.sleep(2)
    await settle(hass)
    assert _count(on, SIREN) == 0, "Sirene nach dem Deaktivieren"
    hass.states.async_set(FRONT_DOOR, "off")
    await settle(hass)
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await asyncio.sleep(1.5)  # länger als der Startwächter
    await settle(hass)
    assert _count(on, SIREN) == 1, "der nächste Alarm blieb stumm"


async def test_the_actions_when_disarming_still_run_in_the_window(hass: HomeAssistant) -> None:
    """Das Deaktivieren startet seine eigenen Aktionen, während der Alarm noch auf den Voralarm wartet: sie laufen, nichts verwirft sie."""
    disarmed = [act(LIGHT), {"type": "wait", "seconds": 30}]
    entry, _played, on = await _setup(hass, _slow, workflows={"home": [act(SIREN)]}, workflows_disarmed={"home": disarmed})
    await _to_alarm(hass)
    await asyncio.sleep(0.05)
    await _end_now(hass, "alarm_disarm")
    await asyncio.sleep(1)
    await settle(hass)
    assert _count(on, SIREN) == 0
    assert _count(on, LIGHT) == 1, "die Aktion beim Deaktivieren fiel weg"
    run = entry.runtime_data.workflow.running
    # Er bleibt der laufende Lauf: nur so beendet ihn ein erneutes Scharfschalten
    assert run is not None and run.get("after"), "der Lauf beim Deaktivieren ging verloren"


async def test_the_replaced_run_is_put_back_when_the_alarm_ends_in_the_window(hass: HomeAssistant) -> None:
    """Der abgelöste Voralarm endet wie jedes Ende eines Laufs: seine vorgemerkten Gegendienste laufen sofort (nie bleibt ein Gerät an)."""
    pre = [prealarm(), {**act(LIGHT), "undo_after": 600}]
    entry, _played, on = await _setup(hass, _slow, workflows={"home": [act(SIREN)]}, workflows_entry={"home": pre})
    offs = async_mock_service(hass, "switch", "turn_off")
    await _to_alarm(hass)
    assert _count(on, LIGHT) == 1
    await asyncio.sleep(0.05)
    await _end_now(hass, "alarm_disarm")
    await asyncio.sleep(1)
    await settle(hass)
    assert _count(on, SIREN) == 0
    assert _count(offs, LIGHT) == 1, "das Licht des Voralarms blieb an"
    assert entry.runtime_data.workflow.running is None


# ----- zweite Sicherung: ein liegengebliebener Lauf eines früheren Alarms -----


def _orphan() -> dict[str, Any]:
    old = (dt_util.utcnow() - timedelta(hours=3)).isoformat()
    return {"trigger": "home", "index": 0, "test": False, "snapshot": {}, "sonos": [], "steps": None, "prepared": True, "alarm_since": old}


async def test_a_leftover_run_of_an_earlier_alarm_never_holds_up_a_new_alarm(hass: HomeAssistant) -> None:
    _entry, _played, on = await _setup(hass, _slow, workflows={"home": [act(SIREN)]})
    runner = _entry.runtime_data.workflow
    orphan = _orphan()
    runner._run = orphan
    runner._begun = orphan
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await settle(hass)
    await _spin(50)
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert _count(on, SIREN) == 1, "der liegengebliebene Lauf hielt den neuen Alarm auf"
    assert runner.running is not orphan


async def test_the_watchdog_replaces_a_leftover_run_of_an_earlier_alarm(hass: HomeAssistant, monkeypatch) -> None:
    """Scheitert der Start, beginnt der Wächter die Schritte auch dann, wenn ein liegengebliebener Lauf eines früheren Alarms dasteht."""
    _entry, _played, on = await _setup(hass, _slow, workflows={"home": [act(SIREN)]})
    runner = _entry.runtime_data.workflow
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await settle(hass)
    assert _count(on, SIREN) == 1
    orphan = _orphan()
    runner._run = orphan
    runner._begun = orphan
    runner._check_started("home")
    await settle(hass)
    assert runner.running is not orphan
    assert _count(on, SIREN) == 2


async def test_the_running_alarm_is_never_taken_for_a_leftover(hass: HomeAssistant) -> None:
    """Der Lauf des laufenden Alarms gilt nie als fremd: ein weiterer Auslöser startet nichts doppelt, der Wächter auch nicht."""
    _entry, _played, on = await _setup(hass, _slow, workflows={"home": [act(SIREN)]})
    runner = _entry.runtime_data.workflow
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await settle(hass)
    run = runner.running
    assert run is not None and run.get("alarm_since")
    assert not runner._foreign(run)
    runner._check_started("home")
    assert not await runner.async_run("home")
    await settle(hass)
    assert runner.running is run
    assert _count(on, SIREN) == 1


async def test_a_failing_check_of_a_leftover_run_never_stops_the_alarm(hass: HomeAssistant, monkeypatch) -> None:
    """Die zweite Sicherung ist Zusatz: wirft sie, gilt das Verhalten von bisher, nichts scheitert."""
    _entry, _played, on = await _setup(hass, _slow, workflows={"home": [act(SIREN)]})
    runner = _entry.runtime_data.workflow

    def broken(_value: Any) -> Any:
        raise RuntimeError("kaputt")

    monkeypatch.setattr(wf, "_as_time", broken)
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await settle(hass)
    assert _count(on, SIREN) == 1
    assert runner._foreign(runner.running) is False
