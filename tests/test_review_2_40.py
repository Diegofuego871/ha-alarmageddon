"""
Code-Review 2026-12-23, umgesetzt in 2.40.0: der Alarmkern. Jeder Fall zuerst gegen den alten Stand rot gesehen.

Zusagen, die hier gesichert sind:
- LOG-79: Beginnt ein Alarm, während "Rückgängig nach einer Zeit" dasselbe Gerät gerade ausschaltet, bleibt es im Alarm an und geht beim Deaktivieren aus.
- LOG-75: Beginnt ein Alarm (oder endet die Ausgangsverzögerung), während ein Ton nach seinem Ende den Lautsprecher zurückstellt, steht dieser danach wie vor dem Ton.
- LOG-76: Ein Gerät mit übernommenem "Rückgängig" ist nach dem Deaktivieren aus, nicht wieder an.
- LOG-74: Ein Alarm ohne eigene Aktionen lässt weder das Gerät eines Tests noch ein vorgemerktes "Rückgängig" liegen.
- LOG-81, LOG-77: Übernimmt der Alarm einen langsamen Lautsprecher mitten im Zurückstellen, richtet das alte Ende keinen weiteren Aufruf an ihn; ein Neuladen
  wartet kurz auf ein Ende, das noch läuft.
- LOG-06: Eine Lampe in einer Farbe leuchtet nach dem Alarm wieder in dieser Farbe.
- LOG-07: Fällt ein Sensor während des Alarms aus, meldet ihn die Anlage nach dem Quittieren wie einen Ausfall im scharfen Zustand; kommt er offen zurück, ist
  das ein Öffnen.
"""

from __future__ import annotations

import asyncio
import json
from typing import Any

import pytest
from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.components.light import LIGHT_TURN_ON_SCHEMA
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import config_validation as cv
from pytest_homeassistant_custom_component.common import async_mock_service

from custom_components.alarmageddon import workflow as workflow_module

from .conftest import ALARM, MOTION, WINDOW, setup_alarm
from .test_alarm import advance, state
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


async def test_a_reload_waits_for_an_undo_that_is_just_switching_off(hass: HomeAssistant) -> None:
    """Dasselbe für ein "Rückgängig nach einer Zeit" am Ende der Ausgangsverzögerung (LOG-79): das alte Ausschalten trifft die Sirene des Alarms nicht."""
    switch = _real_switch(hass, delay_off=5 * ANSWER)
    entry = await setup_alarm(hass, exit_delay_away=60, workflows_arming={"away": [UNDO]}, workflows={"away": [STEP]})
    await _arm(hass)
    await asyncio.sleep(ANSWER)
    entry.runtime_data.controller._go_armed()
    await asyncio.sleep(ANSWER)
    assert len(switch["turn_off"]) == 1, "das Ausschalten läuft"
    await hass.config_entries.async_reload(entry.entry_id)
    hass.states.async_set(WINDOW, "on")
    await asyncio.sleep(8 * ANSWER)
    assert state(hass) == AlarmControlPanelState.TRIGGERED and hass.states.get(SIREN).state == "on"
    await _disarm(hass)
    assert hass.states.get(SIREN).state == "off"
    _idle(entry)


@pytest.mark.parametrize("step", [0.2, 1.2, 2.2, 3.2])
async def test_a_reload_waits_for_a_finished_tone_that_puts_the_speaker_back(hass: HomeAssistant, step: float) -> None:
    """Dasselbe, wenn der Ton von selbst zu Ende ging: sein Lauf endet nicht, nur der Ton stellt noch zurück."""
    entry, _player = await _tone_is_over(hass, exit_delay_away=0, workflows_armed={"away": [SHORT, {"type": "wait", "seconds": 60}]})
    await asyncio.sleep(step * ANSWER)
    await hass.config_entries.async_reload(entry.entry_id)
    hass.states.async_set(WINDOW, "on")
    await asyncio.sleep(15 * ANSWER)
    assert state(hass) == AlarmControlPanelState.TRIGGERED and _speaker(hass) == ("playing", 0.9)
    await _disarm(hass)
    assert _speaker(hass) == ("off", 0.3)
    _idle(entry)


def _slow_stop(hass: HomeAssistant, wait: Any) -> None:
    """Nur der Stopp des Lautsprechers braucht länger: `wait` läuft vor dem Stopp des Nachbaus."""
    stop = hass.services.async_services_for_domain("media_player")["media_stop"].job.target

    async def media_stop(call: ServiceCall) -> None:
        await wait()
        await stop(call)

    hass.services.async_register("media_player", "media_stop", media_stop)


async def test_the_alarm_tone_waits_for_a_stop_that_is_still_on_its_way(hass: HomeAssistant) -> None:
    """Der Lautsprecher stoppt langsamer, als er Töne annimmt: der alte Stopp käme sonst nach dem Start des Alarmtons an."""
    entry, _player = await _tone_ends(hass, "exit")
    await asyncio.sleep(10 * ANSWER)
    await _disarm(hass)
    _slow_stop(hass, lambda: asyncio.sleep(6 * ANSWER))
    await _arm(hass)
    await asyncio.sleep(5 * ANSWER)
    entry.runtime_data.controller._go_armed()
    await asyncio.sleep(0.2 * ANSWER)
    hass.states.async_set(WINDOW, "on")
    await asyncio.sleep(20 * ANSWER)
    assert state(hass) == AlarmControlPanelState.TRIGGERED and _speaker(hass) == ("playing", 0.9)
    await _disarm(hass, 25 * ANSWER)
    assert _speaker(hass)[1] == 0.3
    _idle(entry)


async def test_a_failed_restore_still_hands_over_the_state_before_the_tone(hass: HomeAssistant) -> None:
    """Das Zurückstellen nach dem Ton scheiterte, der Alarm beginnt beim letzten Stopp: nach dem Deaktivieren gilt die Lautstärke vor dem Ton."""
    entry, player = await _tone_ends(hass, "exit")
    level = hass.services.async_services_for_domain("media_player")["volume_set"].job.target
    failed: list[ServiceCall] = []

    async def volume_set(call: ServiceCall) -> None:
        if not failed:
            failed.append(call)
            raise HomeAssistantError("not reachable")
        await level(call)

    hass.services.async_register("media_player", "volume_set", volume_set)
    for _ in range(400):
        await asyncio.sleep(ANSWER / 20)
        if len(player["media_stop"]) == 3:
            break
    assert failed and failed[0].data["volume_level"] == 0.3 and len(player["media_stop"]) == 3, "der letzte Stopp läuft"
    hass.states.async_set(WINDOW, "on")
    await asyncio.sleep(10 * ANSWER)
    assert state(hass) == AlarmControlPanelState.TRIGGERED and _speaker(hass) == ("playing", 0.9)
    await _disarm(hass)
    assert _speaker(hass)[1] == 0.3
    _idle(entry)


async def test_a_finished_tone_on_a_hanging_speaker_delays_the_alarm_tone_only_once(hass: HomeAssistant, monkeypatch) -> None:
    """
    Der Ton ist zu Ende, sein Stopp hängt: der Alarm wartet einmal darauf, nicht beim Start und beim Alarmton noch einmal. Nach dem Deaktivieren gilt die
    Lautstärke vor dem Ton, auch wenn der Stopp bis dahin nie zurückkam.
    """
    monkeypatch.setattr(workflow_module, "SNAPSHOT_TIMEOUT", 5 * ANSWER)
    monkeypatch.setattr(workflow_module, "HANDOVER_TIMEOUT", 5 * ANSWER)
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    hass.states.async_set(PLAYER, "idle", {"volume_level": 0.3})
    player, back, asked = _real_player(hass, 0), asyncio.Event(), []

    async def hangs(call: ServiceCall) -> None:
        asked.append(call)
        await back.wait()

    hass.services.async_register("media_player", "media_stop", hangs)
    entry = await setup_alarm(hass, exit_delay_away=0, workflows_armed={"away": [SHORT, {"type": "wait", "seconds": 60}]}, workflows={"away": [ALARM_TONE]})
    await _arm(hass)
    for _ in range(400):
        await asyncio.sleep(ANSWER / 20)
        if asked:
            break
    assert asked and _speaker(hass) == ("playing", 0.2), "der Ton ist zu Ende, sein Stopp hängt"
    hass.states.async_set(WINDOW, "on")
    await asyncio.sleep(9 * ANSWER)
    assert state(hass) == AlarmControlPanelState.TRIGGERED and len(player["play_media"]) == 2 and _speaker(hass)[1] == 0.9
    monkeypatch.setattr(workflow_module, "SERVICE_TIMEOUT", ANSWER)
    await _disarm(hass)
    assert _speaker(hass)[1] == 0.3
    back.set()
    await asyncio.sleep(3 * ANSWER)
    _idle(entry)


async def test_a_device_taken_over_in_the_middle_of_its_restore_is_never_left_on(hass: HomeAssistant) -> None:
    """Der Test stellt die Sirene gerade zurück, da beginnt ein Alarm, der sie ohne "Rückgängig" schaltet: den Stand vor dem Test hat jetzt der Alarm."""
    switch = _real_switch(hass, delay_off=5 * ANSWER)
    entry = await setup_alarm(hass, exit_delay_away=0, workflows={"home": [STEP], "away": [{**STEP, "restore": False}]})
    await _arm(hass)
    runner = entry.runtime_data.workflow
    assert await runner.async_run("home", test=True)
    await asyncio.sleep(ANSWER)
    assert hass.states.get(SIREN).state == "on"
    stop = hass.async_create_task(runner.async_stop())
    await asyncio.sleep(ANSWER)
    assert len(switch["turn_off"]) == 1, "das Zurückstellen läuft"
    hass.states.async_set(WINDOW, "on")
    await asyncio.sleep(12 * ANSWER)
    await stop
    assert state(hass) == AlarmControlPanelState.TRIGGERED and hass.states.get(SIREN).state == "on"
    await _disarm(hass)
    assert hass.states.get(SIREN).state == "off"
    _idle(entry)


# ----- LOG-06: eine Lampe in einer Farbe -----

COLOURS = {
    "hs": {"hs_color": (240.0, 80.0)}, "xy": {"xy_color": (0.2, 0.3)}, "rgb": {"rgb_color": (10, 20, 200)}, "rgbw": {"rgbw_color": (10, 20, 200, 5)},
    "rgbww": {"rgbww_color": (10, 20, 200, 5, 6)}, "color_temp": {"color_temp_kelvin": 3000}, "white": {"white": 120}, "brightness": {}, "onoff": {},
}


@pytest.mark.parametrize("mode", list(COLOURS))
async def test_a_light_returns_to_its_colour(hass: HomeAssistant, hass_storage, mode: str) -> None:
    """Wie Home Assistant den Zustand führt: im Farbmodus steht color_temp_kelvin auf None, und alle drei Umrechnungen der Farbe stehen dabei."""
    lamp, on = "light.stube", async_mock_service(hass, "light", "turn_on")
    given = {"hs_color": (1.0, 1.0), "xy_color": (0.1, 0.1), "rgb_color": (1, 1, 1), **COLOURS[mode]} if mode in ("hs", "xy", "rgb", "rgbw", "rgbww") else COLOURS[mode]
    given = {k: v for k, v in given.items() if k != "white"}
    bright = {} if mode == "onoff" else {"brightness": 120}
    hass.states.async_set(lamp, "on", {"color_mode": mode, "color_temp_kelvin": None, **bright, **given})
    red = {"type": "action", "action": "light.turn_on", "target": [lamp], "data": {"rgb_color": [255, 0, 0]}, "restore": True}
    entry = await setup_alarm(hass, exit_delay_away=0, workflows={"away": [red]})
    await _arm(hass)
    hass.states.async_set(WINDOW, "on")
    await hass.async_block_till_done()
    # Der gespeicherte Stand übersteht die Ablage (Listen statt Tupel)
    entry.runtime_data.workflow._run["snapshot"] = json.loads(json.dumps(entry.runtime_data.workflow._run["snapshot"]))
    on.clear()
    await _disarm(hass, 0)
    await hass.async_block_till_done()
    assert len(on) == 1
    data = {k: v for k, v in on[0].data.items() if k != "entity_id"}
    wanted = COLOURS[mode] if mode == "white" else {**bright, **COLOURS[mode]}
    assert {k: tuple(v) if isinstance(v, (list, tuple)) else v for k, v in data.items()} == wanted
    cv.make_entity_service_schema(LIGHT_TURN_ON_SCHEMA)(dict(on[0].data))  # Home Assistant nimmt den Aufruf an


async def test_the_remembered_state_never_holds_a_missing_value(hass: HomeAssistant) -> None:
    hass.states.async_set("light.stube", "on", {"color_mode": "brightness", "brightness": 120, "color_temp_kelvin": None})
    entry = await setup_alarm(hass)
    assert entry.runtime_data.workflow._snapshot(["light.stube"]) == {"light.stube": {"state": "on", "attributes": {"brightness": 120}}}


async def test_a_state_saved_by_an_older_version_is_still_restored(hass: HomeAssistant) -> None:
    """Ein Stand von vor 2.40.0 trägt None: der Wert entfällt, der Rest gilt."""
    on = async_mock_service(hass, "light", "turn_on")
    level = async_mock_service(hass, "media_player", "volume_set")
    async_mock_service(hass, "media_player", "media_stop")
    entry = await setup_alarm(hass)
    await entry.runtime_data.workflow._restore({"snapshot": {
        "light.stube": {"state": "on", "attributes": {"brightness": 120, "color_temp_kelvin": None}},
        PLAYER: {"state": "idle", "attributes": {"volume_level": None}}}})
    assert dict(on[0].data) == {"entity_id": "light.stube", "brightness": 120} and not level


# ----- LOG-07: ein Sensor fällt während des Alarms aus -----


async def _alarm_then_offline(hass: HomeAssistant, **options: Any) -> tuple[Any, list[tuple[str, dict[str, Any]]]]:
    """Alarm durch die Bewegung im Modus Abwesend; das geschlossene Fenster fällt währenddessen aus."""
    entry = await setup_alarm(hass, exit_delay_away=0, **options)
    events: list[tuple[str, dict[str, Any]]] = []
    entry.runtime_data.controller.add_event_listener(lambda kind, data: events.append((kind, data)))
    await _arm(hass)
    hass.states.async_set(MOTION, "on")
    await hass.async_block_till_done()
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    hass.states.async_set(WINDOW, "unavailable")
    await hass.async_block_till_done()
    return entry, events


async def _acknowledge(hass: HomeAssistant) -> None:
    await hass.services.async_call("alarmageddon", "acknowledge", {"entity_id": ALARM}, blocking=True)
    await hass.async_block_till_done()


def _offline(events: list[tuple[str, dict[str, Any]]]) -> list[str]:
    return [data["sensor"] for kind, data in events if kind == "sensor_offline"]


@pytest.mark.parametrize("reload", [False, True], ids=["ohne", "Neuladen dazwischen"])
async def test_a_sensor_that_failed_during_the_alarm_is_reported_after_acknowledging(hass: HomeAssistant, freezer, reload: bool) -> None:
    entry, events = await _alarm_then_offline(hass)
    assert _offline(events) == [], "während des Alarms keine weitere Meldung"
    if reload:
        assert await hass.config_entries.async_reload(entry.entry_id)
        await hass.async_block_till_done()
        entry.runtime_data.controller.add_event_listener(lambda kind, data: events.append((kind, data)))
    await _acknowledge(hass)
    assert state(hass) == AlarmControlPanelState.ARMED_AWAY and _offline(events) == [WINDOW]
    hass.states.async_set(WINDOW, "on")
    await hass.async_block_till_done()
    await advance(hass, freezer, 30)
    assert state(hass) == AlarmControlPanelState.TRIGGERED, "zu, ausgefallen, offen zurück ist ein Öffnen"


async def test_with_the_offline_option_acknowledging_alarms_again(hass: HomeAssistant) -> None:
    entry, events = await _alarm_then_offline(hass, sensor_options={WINDOW: {"offline_alarm": True}})
    await _acknowledge(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED and entry.runtime_data.controller.triggered_by == WINDOW
    await _acknowledge(hass)
    assert state(hass) == AlarmControlPanelState.ARMED_AWAY and _offline(events) == [WINDOW], "derselbe Ausfall löst nur einmal aus"


async def test_a_sensor_that_is_back_before_acknowledging_is_not_reported(hass: HomeAssistant, freezer) -> None:
    _entry, events = await _alarm_then_offline(hass, sensor_options={WINDOW: {"offline_alarm": True}})
    hass.states.async_set(WINDOW, "off")
    await hass.async_block_till_done()
    await _acknowledge(hass)
    await advance(hass, freezer, 30)
    assert state(hass) == AlarmControlPanelState.ARMED_AWAY and _offline(events) == []


async def test_a_failure_during_the_alarm_is_forgotten_after_disarming(hass: HomeAssistant) -> None:
    _entry, events = await _alarm_then_offline(hass, sensor_options={WINDOW: {"offline_alarm": True}})
    await _disarm(hass, 0)
    hass.states.async_set(MOTION, "off")
    await _arm(hass)
    await hass.async_block_till_done()
    assert state(hass) == AlarmControlPanelState.ARMED_AWAY and _offline(events) == []
