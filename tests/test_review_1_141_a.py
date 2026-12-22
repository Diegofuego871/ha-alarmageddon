"""
Code-Review 1.141.0, Teil A (Zustandsautomat): jeder Fehler zuerst gegen den alten Code rot gesehen.

Zusagen, die hier gesichert sind:
- H1: Ein Befehl, der während des Neuladens der Anlage noch auf die Code-Prüfung wartet, ändert nichts mehr: er scheitert mit "Die Anlage lädt
  gerade neu", die neue Instanz und die gemeinsame Ablage behalten ihren Zustand (auch nach dem nächsten Neuladen oder Neustart).
- H2: Eine wiederhergestellte Ein- oder Ausgangsverzögerung läuft erst weiter, wenn Protokoll, Aufzeichnung und Meldungen zuhören: auch eine
  Restzeit, die abläuft, bevor die Einrichtung fertig ist, hinterlässt Eintrag, Aufzeichnung und Meldung.
- H3: Ein Sensor mit "Immer aktiv" in der Zone des kommenden Modus löst in der Ausgangsverzögerung aus, mit den Aktionen von "Immer aktiv" allein
  (Entscheid des Nutzers: wie bei deaktivierter Anlage, nie die des Modus).
- M3: Erneutes Scharfschalten im Modus, in dem die Anlage schon scharf ist oder scharf wird, wird ignoriert: keine neue Ausgangsverzögerung, kein
  Eintrag, keine Aktionen, kein Code, kein Fehler (HomeKit).
- M4: Ein Sensor, der in der Ausgangsverzögerung geöffnet wurde und beim Scharfwerden noch offen ist, wird gemeldet (Protokoll und Meldung),
  aber nie zum Alarm (Entscheid des Nutzers); er bleibt überwacht.
- N2: Endet ein Alarm, der in der Ausgangsverzögerung begann (Quittieren), wird wie am Ende der Verzögerung gemeldet, was sie hinterliess
  (ausgefallene und offene Sensoren).
"""

from __future__ import annotations

import asyncio
from datetime import timedelta
from typing import Any
from unittest.mock import patch

import pytest
from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import async_mock_service

from custom_components.alarmageddon.alarm_control_panel import AlarmageddonAlarm
from custom_components.alarmageddon.code import hash_code
from custom_components.alarmageddon.const import STATE_STORE_KEY

from .conftest import FRONT_DOOR, WINDOW, setup_alarm
from .test_actions import _notify_settings
from .test_alarm import advance, call, open_sensor, settle, state
from .test_review_1_58 import SIREN, SIREN_ON, _alarm_recipient, _boot, _restore_cache
from .test_sensor_options import SMOKE, _classes

DELAY = 30
MODE_SIREN, ALWAYS_SIREN = "switch.sirene_modus", "switch.sirene_immer"
FLOWS = {"home": [{"type": "action", "action": "switch.turn_on", "target": [MODE_SIREN]}],
         "away": [{"type": "action", "action": "switch.turn_on", "target": [MODE_SIREN]}],
         "always": [{"type": "action", "action": "switch.turn_on", "target": [ALWAYS_SIREN]}]}


def _events(entry, kind: str) -> list[dict[str, Any]]:
    return [e for e in entry.runtime_data.events.events if e.get("kind") == kind]


def _states(entry, value: str) -> list[dict[str, Any]]:
    return [e for e in entry.runtime_data.events.events if "kind" not in e and e.get("state") == value]


async def _set(hass: HomeAssistant, entity: str, value: str) -> None:
    old = hass.states.get(entity)
    hass.states.async_set(entity, value, old.attributes if old else {})
    await settle(hass)


# ----- H1: Befehl während des Neuladens -----


async def _slow_code(hass: HomeAssistant, entry) -> asyncio.Event:
    """Die Code-Prüfung der jetzigen Instanz wartet, bis das Ereignis gesetzt ist (wie eine lange PBKDF2-Rechnung im Executor)."""
    ctl = entry.runtime_data.controller
    release = asyncio.Event()
    original = ctl._async_check_code

    async def slow(code: str | None) -> str | None:
        await release.wait()
        return await original(code)

    ctl._async_check_code = slow
    return release


@pytest.mark.parametrize("command", ["disarm", "arm_away"])
async def test_command_during_reload_fails_and_changes_nothing(hass: HomeAssistant, hass_storage, command: str) -> None:
    code_hash, salt = hash_code("1234")
    entry = await setup_alarm(hass, code_hash=code_hash, code_salt=salt, exit_delay_home=0, exit_delay_away=0)
    await call(hass, "alarm_arm_home", code="1234")
    assert state(hass) == AlarmControlPanelState.ARMED_HOME
    old = entry.runtime_data.controller
    release = await _slow_code(hass, entry)
    task = asyncio.create_task(old.async_disarm("1234") if command == "disarm" else old.async_arm("away", "1234"))
    await asyncio.sleep(0)
    assert await hass.config_entries.async_reload(entry.entry_id)
    await settle(hass)
    release.set()
    with pytest.raises(ServiceValidationError) as err:
        await task
    assert err.value.translation_key == "system_reloading"
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.ARMED_HOME
    assert entry.runtime_data.controller.state == AlarmControlPanelState.ARMED_HOME
    assert hass_storage[f"{STATE_STORE_KEY}.{entry.entry_id}"]["data"]["state"] == AlarmControlPanelState.ARMED_HOME
    # Nach dem nächsten Neuladen (der eigene Stand gilt wie nach einem Neustart) bleibt die Anlage scharf
    assert await hass.config_entries.async_reload(entry.entry_id)
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.ARMED_HOME


async def test_acknowledge_during_reload_fails(hass: HomeAssistant) -> None:
    code_hash, salt = hash_code("1234")
    entry = await setup_alarm(hass, code_hash=code_hash, code_salt=salt, exit_delay_home=0, code_ack_required=True)
    await call(hass, "alarm_arm_home", code="1234")
    await open_sensor(hass, WINDOW)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    old = entry.runtime_data.controller
    release = await _slow_code(hass, entry)
    task = asyncio.create_task(old.async_acknowledge("1234"))
    await asyncio.sleep(0)
    assert await hass.config_entries.async_reload(entry.entry_id)
    await settle(hass)
    release.set()
    with pytest.raises(ServiceValidationError) as err:
        await task
    assert err.value.translation_key == "system_reloading"
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED


async def test_a_stopped_instance_neither_writes_nor_schedules(hass: HomeAssistant, hass_storage) -> None:
    entry = await setup_alarm(hass, exit_delay_home=0)
    old = entry.runtime_data.controller
    assert await hass.config_entries.async_reload(entry.entry_id)
    await settle(hass)
    key = f"{STATE_STORE_KEY}.{entry.entry_id}"
    before = hass_storage[key]["data"]["state"]
    old.state = AlarmControlPanelState.ARMED_AWAY
    old._save_state()
    old._schedule(dt_util.utcnow() + timedelta(seconds=5), old._go_armed)
    await settle(hass)
    assert hass_storage[key]["data"]["state"] == before
    assert old._unsub_timer is None


async def test_a_command_on_a_stopped_instance_is_rejected(hass: HomeAssistant) -> None:
    entry = await setup_alarm(hass, exit_delay_home=0)
    old = entry.runtime_data.controller
    assert await hass.config_entries.async_reload(entry.entry_id)
    for command in (old.async_arm("home", None), old.async_disarm(None), old.async_acknowledge(None)):
        with pytest.raises(ServiceValidationError) as err:
            await command
        assert err.value.translation_key == "system_reloading"
    assert state(hass) == AlarmControlPanelState.DISARMED


# ----- H2: Verzögerung läuft ab, bevor die Einrichtung fertig ist -----


def _slow_entity(seconds: float, meanwhile: Any = None):
    """Die Entität stellt den Zustand wieder her und braucht danach noch etwas Zeit (langsamer Start): Protokoll und Meldungen hören noch nicht zu."""
    original = AlarmageddonAlarm.async_added_to_hass

    async def slow(self) -> None:
        await original(self)
        if meanwhile is not None:
            meanwhile()
        await asyncio.sleep(seconds)

    return patch.object(AlarmageddonAlarm, "async_added_to_hass", slow)


async def test_entry_delay_ending_during_a_slow_setup_keeps_log_recording_and_message(hass: HomeAssistant, hass_storage) -> None:
    siren = async_mock_service(hass, "switch", "turn_on")
    pushes = async_mock_service(hass, "notify", "handy")
    _alarm_recipient(hass_storage)
    _restore_cache(hass, "pending", mode="home", triggered_by=FRONT_DOOR, deadline=(dt_util.utcnow() + timedelta(seconds=0.1)).isoformat())
    with _slow_entity(0.4):
        entry = await _boot(hass, workflows={"home": SIREN_ON})
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert [e["sensor"] for e in _states(entry, "triggered")] == [FRONT_DOOR]
    assert entry.runtime_data.recorder.current is not None
    assert len(pushes) == 1 and "Alarm" in pushes[0].data["title"]
    assert len(siren) == 1 and siren[0].data["entity_id"] == [SIREN]


async def test_exit_delay_ending_during_a_slow_setup_is_logged_and_reports(hass: HomeAssistant, hass_storage) -> None:
    pushes = async_mock_service(hass, "notify", "handy")
    _alarm_recipient(hass_storage)
    _restore_cache(hass, "arming", mode="away", deadline=(dt_util.utcnow() + timedelta(seconds=0.1)).isoformat())
    # In der Ausgangsverzögerung geöffnet (M4), während die Einrichtung noch läuft
    with _slow_entity(0.4, lambda: hass.states.async_set(WINDOW, "on")):
        entry = await _boot(hass)
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.ARMED_AWAY
    assert _states(entry, "armed_away"), "das Scharfwerden steht im Protokoll"
    assert [e["sensor"] for e in _events(entry, "sensor_open_armed")] == [WINDOW]
    assert any("Open when armed" in p.data["title"] for p in pushes)


async def test_disarm_before_the_setup_is_done_cancels_the_restored_delay(hass: HomeAssistant) -> None:
    entry = await setup_alarm(hass)
    ctl = entry.runtime_data.controller
    await ctl.async_arm("away", None)
    data = {**ctl.restore_data(), "deadline": (dt_util.utcnow() + timedelta(seconds=10)).isoformat()}
    ctl._cancel_timer()  # wie eine frische Instanz nach dem Neustart
    ctl.async_restore("arming", data)
    assert ctl._unsub_timer is None, "der Zeitgeber wartet auf async_finish_restore"
    await ctl.async_disarm(None)
    ctl.async_finish_restore()
    assert ctl._unsub_timer is None and state(hass) == AlarmControlPanelState.DISARMED


async def test_a_new_exit_delay_before_the_setup_is_done_replaces_the_restored_one(hass: HomeAssistant) -> None:
    """Eine neue Ausgangsverzögerung (anderer Modus) hebt die vorgemerkte auf: die abgelaufene von vorher schaltet nicht sofort scharf."""
    entry = await setup_alarm(hass, exit_delay_home=DELAY)
    ctl = entry.runtime_data.controller
    await ctl.async_arm("away", None)
    data = {**ctl.restore_data(), "deadline": (dt_util.utcnow() - timedelta(seconds=5)).isoformat()}
    ctl._cancel_timer()  # wie eine frische Instanz nach dem Neustart
    ctl.async_restore("arming", data)
    await ctl.async_arm("home", None)
    ctl.async_finish_restore()
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.ARMING and ctl.mode == "home"


async def test_restored_exit_delay_still_runs_its_remaining_time(hass: HomeAssistant, freezer) -> None:
    _restore_cache(hass, "arming", mode="away", deadline=(dt_util.utcnow() + timedelta(seconds=20)).isoformat())
    await _boot(hass)
    assert state(hass) == AlarmControlPanelState.ARMING
    await advance(hass, freezer, 19)
    assert state(hass) == AlarmControlPanelState.ARMING
    await advance(hass, freezer, 2)
    assert state(hass) == AlarmControlPanelState.ARMED_AWAY


# ----- H3: "Immer aktiv" in der Ausgangsverzögerung -----


async def test_always_active_in_the_zone_triggers_during_the_exit_delay_with_the_always_actions(hass: HomeAssistant) -> None:
    _classes(hass)
    calls = async_mock_service(hass, "switch", "turn_on")
    async_mock_service(hass, "switch", "turn_off")
    entry = await setup_alarm(hass, exit_delay_away=DELAY, workflows=FLOWS, sensor_options={SMOKE: {"always": True}},
                              zone_away=[FRONT_DOOR, WINDOW, SMOKE])
    await call(hass, "alarm_arm_away")
    assert state(hass) == AlarmControlPanelState.ARMING
    await open_sensor(hass, SMOKE)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert entry.runtime_data.controller.alarm_flows == ["always"]
    assert sorted(t for c in calls for t in c.data["entity_id"]) == [ALWAYS_SIREN], "nur die Aktionen von \"Immer aktiv\""
    # Quittieren schaltet scharf (die Anlage wollte scharf werden), der Rauchmelder gilt dann nur im Modus
    assert entry.runtime_data.controller.acknowledge("Test") is True
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.ARMED_AWAY


async def test_after_arming_only_the_mode_counts_again(hass: HomeAssistant, freezer) -> None:
    """Nach der Ausgangsverzögerung gilt wieder "nur der Modus zählt" (Standard): der Ablauf des Modus."""
    _classes(hass)
    async_mock_service(hass, "switch", "turn_on")
    entry = await setup_alarm(hass, exit_delay_away=DELAY, workflows=FLOWS, sensor_options={SMOKE: {"always": True}},
                              zone_away=[FRONT_DOOR, WINDOW, SMOKE])
    await call(hass, "alarm_arm_away")
    await advance(hass, freezer, DELAY + 1)
    assert state(hass) == AlarmControlPanelState.ARMED_AWAY
    await open_sensor(hass, SMOKE)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert entry.runtime_data.controller.alarm_flows == ["away"]


# ----- M3: derselbe Modus noch einmal -----


async def test_arming_the_same_mode_during_the_exit_delay_is_ignored(hass: HomeAssistant, freezer) -> None:
    code_hash, salt = hash_code("1234")
    entry = await setup_alarm(hass, code_hash=code_hash, code_salt=salt, exit_delay_away=DELAY)
    ctl = entry.runtime_data.controller
    await call(hass, "alarm_arm_away", code="1234")
    deadline = ctl.deadline
    events = len(entry.runtime_data.events.events)
    await advance(hass, freezer, 10)
    await call(hass, "alarm_arm_away")  # ohne Code: kein Fehler, nichts geschieht
    assert ctl.deadline == deadline and len(entry.runtime_data.events.events) == events
    await advance(hass, freezer, DELAY - 10 + 1)
    assert state(hass) == AlarmControlPanelState.ARMED_AWAY


async def test_arming_the_same_mode_when_armed_is_ignored(hass: HomeAssistant) -> None:
    calls = async_mock_service(hass, "switch", "turn_on")
    entry = await setup_alarm(hass, exit_delay_home=0, workflows_armed={"home": SIREN_ON})
    await call(hass, "alarm_arm_home")
    await settle(hass)
    ctl = entry.runtime_data.controller
    since, events, done = ctl.state_since, len(entry.runtime_data.events.events), len(calls)
    await call(hass, "alarm_arm_home")
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.ARMED_HOME
    assert ctl.state_since == since and len(entry.runtime_data.events.events) == events and len(calls) == done


@pytest.mark.parametrize("delay", [DELAY, 0], ids=["Ausgangsverzögerung", "sofort scharf"])
async def test_arming_the_same_mode_twice_at_once_with_a_code_counts_once(hass: HomeAssistant, freezer, monkeypatch, delay: int) -> None:
    """Doppeltipp mit Code (Review LOG-13): beide Befehle warten auf die Code-Prüfung, der zweite beginnt die Ausgangsverzögerung nie neu."""
    code_hash, salt = hash_code("1357")
    entry = await setup_alarm(hass, codes=[{"id": "a", "name": "Anna", "user_id": None, "hash": code_hash, "salt": salt}], code_arm_required=True, exit_delay_away=delay)
    ctl = entry.runtime_data.controller
    changes: list[str] = []
    ctl.add_listener(lambda: changes.append(str(ctl.state)))
    check, gates = ctl._async_check_code_now, [asyncio.Event(), asyncio.Event()]
    waiting = iter(gates)

    async def slow(code: str | None) -> str | None:
        await next(waiting).wait()
        return await check(code)

    with monkeypatch.context() as patched:
        patched.setattr(ctl, "_async_check_code_now", slow)
        first, second = (asyncio.create_task(ctl.async_arm("away", "1357")) for _ in range(2))
        await asyncio.sleep(0)
        gates[0].set()
        await first
        deadline = ctl.deadline
        assert (deadline is not None) is (delay > 0)
        freezer.tick(5)
        gates[1].set()
        await second
    assert ctl.deadline == deadline and changes == [AlarmControlPanelState.ARMING if delay else AlarmControlPanelState.ARMED_AWAY]
    # Ein falscher Code wird weiter abgelehnt, ein anderer Modus weiter gewechselt
    with pytest.raises(ServiceValidationError):
        await ctl.async_arm("home", "0000")
    await ctl.async_arm("home", "1357")
    assert ctl.mode == "home"


async def test_another_mode_still_changes(hass: HomeAssistant) -> None:
    await setup_alarm(hass, exit_delay_home=0, exit_delay_away=0)
    await call(hass, "alarm_arm_home")
    await call(hass, "alarm_arm_away")
    assert state(hass) == AlarmControlPanelState.ARMED_AWAY


# ----- M4: offen beim Scharfwerden -----


async def test_sensor_opened_during_the_exit_delay_is_reported_not_alarmed(hass: HomeAssistant, hass_ws_client, freezer) -> None:
    pushes = async_mock_service(hass, "notify", "handy")
    entry = await setup_alarm(hass, exit_delay_home=DELAY)
    await _notify_settings(hass, hass_ws_client)
    await call(hass, "alarm_arm_home")
    await _set(hass, WINDOW, "on")
    assert not _events(entry, "sensor_open_armed"), "erst beim Scharfwerden"
    before = len(pushes)
    await advance(hass, freezer, DELAY + 1)
    assert state(hass) == AlarmControlPanelState.ARMED_HOME, "nie ein Alarm"
    assert [e["sensor"] for e in _events(entry, "sensor_open_armed")] == [WINDOW]
    assert len(pushes) == before + 1 and "Open when armed" in pushes[-1].data["title"]
    # Der Sensor bleibt überwacht: zu und wieder offen löst aus
    await _set(hass, WINDOW, "off")
    await _set(hass, WINDOW, "on")
    assert state(hass) == AlarmControlPanelState.TRIGGERED


async def test_closed_again_or_allowed_open_is_not_reported(hass: HomeAssistant, freezer) -> None:
    entry = await setup_alarm(hass, exit_delay_home=DELAY, sensor_options={WINDOW: {"open_ok": True}})
    await call(hass, "alarm_arm_home")
    await _set(hass, FRONT_DOOR, "on")
    await _set(hass, FRONT_DOOR, "off")
    await _set(hass, WINDOW, "on")
    await advance(hass, freezer, DELAY + 1)
    assert state(hass) == AlarmControlPanelState.ARMED_HOME and not _events(entry, "sensor_open_armed")


async def test_forced_open_sensor_is_not_reported_again(hass: HomeAssistant, freezer) -> None:
    entry = await setup_alarm(hass, exit_delay_home=DELAY)
    await _set(hass, WINDOW, "on")
    await entry.runtime_data.controller.async_arm("home", None, force=True)
    await advance(hass, freezer, DELAY + 1)
    assert state(hass) == AlarmControlPanelState.ARMED_HOME and not _events(entry, "sensor_open_armed")


def test_open_armed_texts_in_both_languages() -> None:
    from custom_components.alarmageddon.notify import TEXTS

    for lang in ("en", "de"):
        assert TEXTS[lang]["open_armed_title"].split(" ")[0] == "🚪" and "{sensor}" in TEXTS[lang]["open_armed"]


# ----- N2: Quittieren eines Alarms aus der Ausgangsverzögerung -----


async def test_acknowledging_an_alarm_from_the_exit_delay_reports_what_it_left(hass: HomeAssistant) -> None:
    _classes(hass)
    entry = await setup_alarm(hass, exit_delay_away=60, sensor_options={SMOKE: {"always": True}})
    await call(hass, "alarm_arm_away")
    await _set(hass, WINDOW, "unavailable")
    await _set(hass, FRONT_DOOR, "on")
    await open_sensor(hass, SMOKE)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert not _events(entry, "sensor_offline") and not _events(entry, "sensor_open_armed")
    assert entry.runtime_data.controller.acknowledge("Test") is True
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.ARMED_AWAY
    assert [e["sensor"] for e in _events(entry, "sensor_offline")] == [WINDOW]
    assert [e["sensor"] for e in _events(entry, "sensor_open_armed")] == [FRONT_DOOR]


async def test_acknowledging_an_ordinary_alarm_reports_nothing(hass: HomeAssistant) -> None:
    entry = await setup_alarm(hass, exit_delay_home=0)
    await call(hass, "alarm_arm_home")
    await _set(hass, WINDOW, "on")
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert entry.runtime_data.controller.acknowledge("Test") is True
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.ARMED_HOME and not _events(entry, "sensor_open_armed")


async def test_the_mark_survives_a_restart_in_the_alarm(hass: HomeAssistant) -> None:
    _classes(hass)
    entry = await setup_alarm(hass, exit_delay_away=60, sensor_options={SMOKE: {"always": True}})
    await call(hass, "alarm_arm_away")
    await _set(hass, FRONT_DOOR, "on")
    await open_sensor(hass, SMOKE)
    ctl = entry.runtime_data.controller
    data = ctl.restore_data()
    assert data["alarm_in_arming"] is True
    # Wie nach einem Neustart: die neue Instanz kennt die Marke nur aus der Ablage (sonst bestünde der Test auch ohne das Einlesen)
    ctl._alarm_in_arming = False
    ctl.async_restore("triggered", data)
    ctl.async_finish_restore()
    assert ctl.acknowledge("Test") is True
    await settle(hass)
    assert [e["sensor"] for e in _events(entry, "sensor_open_armed")] == [FRONT_DOOR]


@pytest.mark.parametrize("last", ["pending", "arming"])
async def test_the_mark_comes_back_only_with_the_alarm(hass: HomeAssistant, last: str) -> None:
    """
    Die Marke gilt nur für einen Alarm: ein anderer gespeicherter Zustand mit Marke (beschädigt oder alt) setzt sie nie. Sonst meldete ein
    späterer Alarm aus der Eingangsverzögerung beim Quittieren die Sensoren, als hätte er in der Ausgangsverzögerung begonnen.
    """
    entry = await setup_alarm(hass)
    ctl = entry.runtime_data.controller
    ctl.async_restore(last, {**ctl.restore_data(), "mode": "away", "alarm_in_arming": True})
    assert ctl._alarm_in_arming is False
