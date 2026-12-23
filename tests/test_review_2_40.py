"""
Code-Review 2026-12-23, umgesetzt in 2.40.0: der Alarmkern. Jeder Fall zuerst gegen den alten Stand rot gesehen.

Zusagen, die hier gesichert sind:
- LOG-79: Beginnt ein Alarm, während "Rückgängig nach einer Zeit" dasselbe Gerät gerade ausschaltet, bleibt es im Alarm an und geht beim Deaktivieren aus.
- LOG-75: Beginnt ein Alarm (oder endet die Ausgangsverzögerung), während ein Ton nach seinem Ende den Lautsprecher zurückstellt, steht dieser danach wie vor dem Ton.
- LOG-76: Ein Gerät mit übernommenem "Rückgängig" ist nach dem Deaktivieren aus, nicht wieder an.
- LOG-74: Ein Alarm ohne eigene Aktionen lässt weder das Gerät eines Tests noch ein vorgemerktes "Rückgängig" liegen.
- LOG-81, LOG-77: Übernimmt der Alarm einen langsamen Lautsprecher mitten im Zurückstellen, richtet das alte Ende keinen weiteren Aufruf an ihn; ein Neuladen
  wartet kurz auf ein Ende, das noch läuft.
"""

from __future__ import annotations

import asyncio
from typing import Any

import pytest
from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.core import HomeAssistant, ServiceCall

from custom_components.alarmageddon import workflow as workflow_module

from .conftest import ALARM, WINDOW, setup_alarm
from .test_alarm import state
from .test_review_1_87 import PLAYER, SIREN, _real_player, _real_switch
from .test_review_2_39 import ALARM_TONE, ANSWER, STEP, TONE, UNDO, _tone_ends


async def _arm(hass: HomeAssistant, mode: str = "away") -> None:
    await hass.services.async_call("alarm_control_panel", f"alarm_arm_{mode}", {"entity_id": ALARM}, blocking=True)


async def _disarm(hass: HomeAssistant, seconds: float = 10 * ANSWER) -> None:
    await hass.services.async_call("alarm_control_panel", "alarm_disarm", {"entity_id": ALARM}, blocking=True)
    await asyncio.sleep(seconds)


def _stays_off(hass: HomeAssistant) -> None:
    """Der Nachbau aus test_review_1_87 weckt einen ausgeschalteten Lautsprecher mit einem Stopp; ein echter bleibt aus."""
    stop = hass.services.async_services_for_domain("media_player")["media_stop"].job.target

    async def media_stop(call: ServiceCall) -> None:
        off = hass.states.get(PLAYER).state == "off"
        await stop(call)
        if off:
            hass.states.async_set(PLAYER, "off", hass.states.get(PLAYER).attributes)

    hass.services.async_register("media_player", "media_stop", media_stop)


def _idle(entry: Any) -> None:
    """Nach dem Deaktivieren bleibt nichts liegen: kein Lauf, kein endender Lauf, keine Übergabe, kein Gerät "gerade geschaltet"."""
    runner = entry.runtime_data.workflow
    assert runner.running is None and not runner._stopping and not runner._busy and not runner._handover["snapshot"]


def _speaker(hass: HomeAssistant) -> tuple[str, float]:
    player = hass.states.get(PLAYER)
    return player.state, player.attributes["volume_level"]


# ----- LOG-79: das Gerät schaltet gerade zurück, da beginnt der Alarm -----


@pytest.mark.parametrize("how", ["delay_ends", "time_is_up"], ids=["Ausgangsverzögerung endet", "Zeit ist um"])
async def test_an_alarm_keeps_the_siren_that_an_undo_is_just_switching_off(hass: HomeAssistant, how: str) -> None:
    switch = _real_switch(hass, delay_off=4 * ANSWER)
    undo = UNDO if how == "delay_ends" else {**UNDO, "undo_after": 1}
    lists = {"workflows_arming" if how == "delay_ends" else "workflows_armed": {"away": [undo]}}
    entry = await setup_alarm(hass, exit_delay_away=60 if how == "delay_ends" else 0, workflows={"away": [STEP]}, **lists)
    await _arm(hass)
    await asyncio.sleep(ANSWER)
    assert hass.states.get(SIREN).state == "on"
    if how == "delay_ends":
        entry.runtime_data.controller._go_armed()
    for _ in range(100):
        await asyncio.sleep(ANSWER / 5)
        if switch["turn_off"]:
            break
    assert len(switch["turn_off"]) == 1, "das Ausschalten läuft"
    hass.states.async_set(WINDOW, "on")
    await asyncio.sleep(8 * ANSWER)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert hass.states.get(SIREN).state == "on"
    await _disarm(hass)
    assert hass.states.get(SIREN).state == "off"
    _idle(entry)


# ----- LOG-75: der Ton ist von selbst zu Ende und stellt den Lautsprecher gerade zurück -----


async def _tone_is_over(hass: HomeAssistant, **options: Any):
    """Ein Aktivierungston von einer Sekunde hat eben geendet: der Lautsprecher (vorher aus, Lautstärke 0,3) wird in vier Aufrufen zurückgestellt."""
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    hass.states.async_set(PLAYER, "off", {"volume_level": 0.3})
    player = _real_player(hass, ANSWER)
    _stays_off(hass)
    entry = await setup_alarm(hass, workflows={"away": [ALARM_TONE]}, **options)
    await _arm(hass)
    for _ in range(400):
        await asyncio.sleep(ANSWER / 20)
        if player.get("media_stop"):
            break
    assert len(player["media_stop"]) == 1, "der Ton endet gerade von selbst"
    return entry, player


SHORT = {**TONE, "duration": 1}


@pytest.mark.parametrize("wait", [False, True], ids=["nebenher", "abgewartet"])
@pytest.mark.parametrize("step", [0.2, 1.2, 2.2, 3.2, 4.2])
async def test_an_alarm_while_a_finished_tone_puts_the_speaker_back(hass: HomeAssistant, step: float, wait: bool) -> None:
    entry, _player = await _tone_is_over(hass, exit_delay_away=0, workflows_armed={"away": [{**SHORT, "wait": wait}]})
    await asyncio.sleep(step * ANSWER)
    hass.states.async_set(WINDOW, "on")
    await asyncio.sleep(15 * ANSWER)
    assert state(hass) == AlarmControlPanelState.TRIGGERED and _speaker(hass) == ("playing", 0.9)
    await _disarm(hass)
    assert _speaker(hass) == ("off", 0.3), "nach dem Deaktivieren wie vor dem Ton"
    _idle(entry)


@pytest.mark.parametrize("wait", [False, True], ids=["nebenher", "abgewartet"])
@pytest.mark.parametrize("step", [0.2, 1.2, 2.2, 3.2, 4.2])
async def test_the_end_of_the_exit_delay_while_a_finished_tone_puts_the_speaker_back(hass: HomeAssistant, step: float, wait: bool) -> None:
    """Dasselbe ohne Alarm: die Ausgangsverzögerung endet mitten im Zurückstellen, danach spielt der nächste Ton auf demselben Lautsprecher."""
    tone = {**SHORT, "wait": wait}
    entry, player = await _tone_is_over(hass, exit_delay_away=60, workflows_arming={"away": [tone]}, workflows_armed={"away": [tone]})
    await asyncio.sleep(step * ANSWER)
    entry.runtime_data.controller._go_armed()
    await asyncio.sleep(30 * ANSWER)
    assert state(hass) == AlarmControlPanelState.ARMED_AWAY
    assert len(player["play_media"]) == 2 and _speaker(hass) == ("off", 0.3)
    _idle(entry)


async def test_a_change_after_a_finished_tone_counts_as_the_state_before_the_alarm(hass: HomeAssistant) -> None:
    """Der gemerkte Stand gilt nur, solange der Ton zurückstellt: stellt der Nutzer danach lauter, gilt für den Alarm diese Lautstärke."""
    other = {"type": "wait", "seconds": 60}  # der Lauf des Tons geht weiter, der Ton selbst ist fertig
    entry, _player = await _tone_is_over(hass, exit_delay_away=0, workflows_armed={"away": [SHORT, other]})
    await asyncio.sleep(6 * ANSWER)
    assert _speaker(hass) == ("off", 0.3)
    hass.states.async_set(PLAYER, "idle", {"volume_level": 0.5})
    hass.states.async_set(WINDOW, "on")
    await asyncio.sleep(6 * ANSWER)
    assert _speaker(hass) == ("playing", 0.9)
    await _disarm(hass)
    assert _speaker(hass) == ("idle", 0.5)
    _idle(entry)


# ----- LOG-76: der Alarm übernimmt ein vorgemerktes "Rückgängig" -----


@pytest.mark.parametrize("before", ["off", "on"])
async def test_a_device_with_a_pending_undo_is_off_after_disarming(hass: HomeAssistant, before: str) -> None:
    """Beim Scharfschalten ein, nach 60 s aus; dazwischen Alarm mit demselben Gerät: nach dem Deaktivieren steht es wie nach dem "Rückgängig"."""
    _real_switch(hass)
    hass.states.async_set(SIREN, before)
    entry = await setup_alarm(hass, exit_delay_away=0, workflows_armed={"away": [UNDO]}, workflows={"away": [STEP]})
    await _arm(hass)
    await asyncio.sleep(ANSWER)
    hass.states.async_set(WINDOW, "on")
    await asyncio.sleep(2 * ANSWER)
    assert state(hass) == AlarmControlPanelState.TRIGGERED and hass.states.get(SIREN).state == "on"
    await _disarm(hass, 3 * ANSWER)
    assert hass.states.get(SIREN).state == "off"
    _idle(entry)


async def test_a_device_without_a_pending_undo_goes_back_to_its_state_before_the_alarm(hass: HomeAssistant) -> None:
    """Der Normalfall bleibt: war das Gerät vor dem Alarm an und nichts vorgemerkt, ist es nach dem Deaktivieren wieder an."""
    _real_switch(hass)
    hass.states.async_set(SIREN, "on")
    await setup_alarm(hass, exit_delay_away=0, workflows={"away": [{**STEP, "action": "switch.turn_off"}]})
    await _arm(hass)
    hass.states.async_set(WINDOW, "on")
    await asyncio.sleep(2 * ANSWER)
    assert hass.states.get(SIREN).state == "off"
    await _disarm(hass, 3 * ANSWER)
    assert hass.states.get(SIREN).state == "on"


# ----- LOG-74: Alarm in einem Modus ohne Aktionen -----


@pytest.mark.parametrize("how", ["test", "undo"], ids=["Test läuft", "Rückgängig vorgemerkt"])
async def test_an_alarm_without_actions_leaves_no_device_switched_on(hass: HomeAssistant, how: str) -> None:
    _real_switch(hass)
    entry = await setup_alarm(hass, exit_delay_away=0, workflows_armed={"away": [UNDO] if how == "undo" else []}, workflows={"home": [STEP], "away": []})
    await _arm(hass)
    if how == "test":
        assert await entry.runtime_data.workflow.async_run("home", test=True)
    await asyncio.sleep(2 * ANSWER)
    assert hass.states.get(SIREN).state == "on"
    hass.states.async_set(WINDOW, "on")
    await asyncio.sleep(3 * ANSWER)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    await _disarm(hass, 3 * ANSWER)
    assert hass.states.get(SIREN).state == "off"
    _idle(entry)


# ----- LOG-81 und LOG-77: langsamer Lautsprecher, Neuladen mitten im Ende -----


@pytest.mark.parametrize("wait", [False, True], ids=["nebenher", "abgewartet"])
@pytest.mark.parametrize("step", [0.2, 1.2, 2.2, 3.2, 4.2])
async def test_an_alarm_takes_over_a_slow_speaker_in_the_middle_of_its_restore(hass: HomeAssistant, monkeypatch, step: float, wait: bool) -> None:
    """Der Alarm wartet nicht mehr auf den Lautsprecher (Grenze erreicht): das alte Ende richtet danach keinen weiteren Aufruf an ihn."""
    monkeypatch.setattr(workflow_module, "HANDOVER_TIMEOUT", 0.5 * ANSWER)
    entry, _player = await _tone_ends(hass, "exit", tone={**TONE, "wait": wait})
    await asyncio.sleep(step * ANSWER)
    hass.states.async_set(WINDOW, "on")
    await asyncio.sleep(15 * ANSWER)
    assert state(hass) == AlarmControlPanelState.TRIGGERED and _speaker(hass) == ("playing", 0.9)
    await _disarm(hass)
    assert _speaker(hass) == ("off", 0.3)
    _idle(entry)


@pytest.mark.parametrize("step", [0.2, 1.2, 2.2, 3.2])
async def test_a_reload_waits_for_a_tone_that_is_just_ending(hass: HomeAssistant, step: float) -> None:
    """Speichern im Panel, während ein Ton endet, danach sofort Alarm: die alte Instanz schaltet den Lautsprecher des Alarms nicht mehr."""
    entry, _player = await _tone_ends(hass, "exit")
    _stays_off(hass)
    await asyncio.sleep(step * ANSWER)
    await hass.config_entries.async_reload(entry.entry_id)
    hass.states.async_set(WINDOW, "on")
    await asyncio.sleep(15 * ANSWER)
    assert state(hass) == AlarmControlPanelState.TRIGGERED and _speaker(hass) == ("playing", 0.9)
    await _disarm(hass)
    assert _speaker(hass) == ("off", 0.3)
    _idle(entry)


async def test_a_hanging_speaker_delays_the_alarm_tone_only_once(hass: HomeAssistant, monkeypatch) -> None:
    """Hängt der Lautsprecher beim Stoppen des Voralarms, wartet der Alarm einmal auf ihn, nicht beim Start und beim Ton noch einmal."""
    monkeypatch.setattr(workflow_module, "SNAPSHOT_TIMEOUT", 5 * ANSWER)
    monkeypatch.setattr(workflow_module, "HANDOVER_TIMEOUT", 30 * ANSWER)
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    hass.states.async_set(PLAYER, "off", {"volume_level": 0.3})
    player = _real_player(hass, 0)

    async def hangs(_call: ServiceCall) -> None:
        await asyncio.sleep(60)

    hass.services.async_register("media_player", "media_stop", hangs)
    entry = await setup_alarm(hass, exit_delay_away=0, workflows_armed={"away": [TONE]}, workflows={"away": [ALARM_TONE]})
    await _arm(hass)
    await asyncio.sleep(ANSWER)
    hass.states.async_set(WINDOW, "on")
    await asyncio.sleep(9 * ANSWER)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert [c.data["volume_level"] for c in player["volume_set"]] == [0.2, 0.9] and len(player["play_media"]) == 2
    monkeypatch.setattr(workflow_module, "SERVICE_TIMEOUT", ANSWER)
    await entry.runtime_data.workflow.async_stop()
