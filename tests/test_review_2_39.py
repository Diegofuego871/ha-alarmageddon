"""
Code-Review 2026-12-22 (Stand 2.39.0): Rennen zwischen zwei Läufen und zwischen Neuladen und Alarm, jeder Fall zuerst gegen den alten Stand rot gesehen.

Zusagen, die hier gesichert sind:
- LOG-02: Eine eigene Empfängergruppe bekommt die Alarmmeldung auch, wenn der Alarm beim Neuladen der einzigen Anlage oder beim Start beginnt.
- LOG-04: Beginnt ein Alarm, während ein Moduswechsel den Ton des vorigen Modus beendet, bleibt der Alarmlauf der laufende Lauf.
  Wechselt der Modus, während der Ausgangston endet, laufen die Aktionen des neuen Modus zu Ende.
- LOG-72: Ein endender Ton neben dem Alarm (Ausgangston, Aktivierungston beim Moduswechsel) schaltet den Alarmton auf demselben Lautsprecher nie aus
  und lässt ihm seine Lautstärke, auch wenn das Ende noch auf ein langsames oder hängendes Gerät wartet; ohne Alarm stellt er den Lautsprecher zurück wie bisher.
- LOG-80: Beginnt der Alarm, während ein endender Ton einen Sonos stoppt oder zurückstellt, ist dieser nach dem Deaktivieren still und hat seine Lautstärke wieder.
- LOG-05: Das Ende eines Tests schaltet die Sirene eines gleichzeitig beginnenden echten Alarms nie ab; steht die Anlage schon im Alarm
  ("Alarmton stumm"), stellt ein Test sein Gerät am Ende wie bisher zurück.
"""

from __future__ import annotations

import asyncio
from datetime import timedelta
from typing import Any
from unittest.mock import patch

import pytest
from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.core import HomeAssistant, ServiceCall, State
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import async_mock_service, mock_restore_cache_with_extra_data

import custom_components.alarmageddon as integration
from custom_components.alarmageddon import workflow as workflow_module
from custom_components.alarmageddon.delivery import DeliveryCheck
from custom_components.alarmageddon.settings import async_get_settings
from custom_components.alarmageddon.workflow import WorkflowRunner

from .conftest import ALARM, FRONT_DOOR, MOTION, WINDOW, setup_alarm
from .test_alarm import call, settle, state
from .test_review_1_87 import PLAYER, SIREN, _ids, _real_player, _real_switch

STEP = {"type": "action", "action": "switch.turn_on", "target": [SIREN], "restore": True, "wait": False}


# ----- LOG-02: Empfängergruppen beim Neuladen und beim Start -----


async def _alarm_goes_to_a_group(hass: HomeAssistant) -> list[ServiceCall]:
    """Alarmmeldung nur an die eigene Gruppe `notify.familie` mit einem Handy; gibt die Aufrufe an das Handy zurück."""
    push = async_mock_service(hass, "notify", "mobile_app_a")
    settings = await async_get_settings(hass)
    settings.recipient_groups.append({"id": "g", "name": "Familie", "members": ["notify.mobile_app_a"]})
    settings.notify["alarm_targets"] = ["notify.familie"]
    return push


@pytest.mark.parametrize(
    "part",
    ["async_stop_maintenance", "async_stop_healthcheck", "async_stop_delivery", "async_stop_selftest", "async_start_maintenance", "async_get_healthcheck"],
)
async def test_a_recipient_group_gets_the_alarm_while_the_only_system_reloads(hass: HomeAssistant, monkeypatch, part: str) -> None:
    """Der Sensor öffnet, während beim Neuladen gerade dieser Teil endet oder startet: die Meldung geht trotzdem an die Gruppe."""
    push = await _alarm_goes_to_a_group(hass)
    entry = await setup_alarm(hass)
    await call(hass, "alarm_arm_home")
    original = getattr(integration, part)

    async def opens_meanwhile(*args: Any) -> Any:
        hass.states.async_set(WINDOW, "on")
        await asyncio.sleep(0)
        return await original(*args)

    with monkeypatch.context() as patched:
        patched.setattr(integration, part, opens_meanwhile)
        await hass.config_entries.async_reload(entry.entry_id)
        await settle(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert len(push) == 1
    assert hass.services.has_service("notify", "familie")
    # Ohne geladene Anlage gibt es den Dienst wie bisher nicht
    assert await hass.config_entries.async_unload(entry.entry_id)
    await settle(hass)
    assert not hass.services.has_service("notify", "familie")


async def test_a_recipient_group_gets_the_alarm_of_an_entry_delay_that_ran_out_during_the_restart(hass: HomeAssistant) -> None:
    """Neustart mitten in der Eingangsverzögerung, Frist vorbei: der Alarm beginnt beim Start, die Gruppe bekommt seine Meldung."""
    push = await _alarm_goes_to_a_group(hass)
    for entity_id in (FRONT_DOOR, WINDOW, MOTION):
        hass.states.async_set(entity_id, "off")
    now = dt_util.utcnow()
    mock_restore_cache_with_extra_data(hass, [(State(ALARM, "pending"), {
        "mode": "home", "deadline": (now - timedelta(seconds=5)).isoformat(), "triggered_by": FRONT_DOOR, "alarm_flows": ["home"], "state_since": now.isoformat(),
    })])
    await setup_alarm(hass)
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert len(push) == 1


async def test_a_recipient_group_survives_another_system_that_is_removed_while_this_one_loads(hass: HomeAssistant, monkeypatch) -> None:
    """Zwei Anlagen: die eine wird entfernt, während die andere beim Neuladen noch auf Geräte wartet; ihr Alarm erreicht die Gruppe trotzdem, einmal."""
    push = await _alarm_goes_to_a_group(hass)
    first, second = await setup_alarm(hass, "Anbau"), await setup_alarm(hass, "Garage")
    start, waiting, go_on = WorkflowRunner.async_start, asyncio.Event(), asyncio.Event()

    async def no_selftest(*_args: Any) -> None:
        """Ohne Selbsttest: die entfernte Anlage beendet auch ihn, und sein alter Takt liefe nach dem Test weiter; hier geht es nur um die Gruppe."""

    async def slow(self) -> None:
        await start(self)
        waiting.set()
        await go_on.wait()  # ein gespeicherter Lauf wird zurückgestellt, die Geräte antworten langsam

    with monkeypatch.context() as patched:
        patched.setattr(WorkflowRunner, "async_start", slow)
        patched.setattr(integration, "async_get_selftest", no_selftest)
        reload = hass.async_create_task(hass.config_entries.async_reload(second.entry_id))
        await waiting.wait()
        await hass.config_entries.async_remove(first.entry_id)
        go_on.set()
        await reload
    await settle(hass)
    await call(hass, "alarm_arm_home", "alarm_control_panel.garage")
    hass.states.async_set(WINDOW, "on")
    await settle(hass)
    assert state(hass, "alarm_control_panel.garage") == AlarmControlPanelState.TRIGGERED
    assert hass.services.has_service("notify", "familie") and len(push) == 1


@pytest.mark.parametrize("part", ["async_stop_maintenance", "async_stop_healthcheck", "async_stop_delivery", "async_stop_selftest"])
async def test_a_recipient_group_survives_another_system_whose_unloading_outlasts_the_loading_of_this_one(hass: HomeAssistant, monkeypatch, part: str) -> None:
    """Umgekehrt: die andere Anlage wartet beim Entladen noch auf diesen Teil, da ist diese schon geladen; der Dienst der Gruppe bleibt trotzdem."""
    push = await _alarm_goes_to_a_group(hass)
    first, second = await setup_alarm(hass, "Anbau"), await setup_alarm(hass, "Garage")
    start, stop = WorkflowRunner.async_start, getattr(integration, part)
    loading, go_on, stopping, finish = (asyncio.Event() for _ in range(4))

    async def no_selftest(*_args: Any) -> None:
        """Wie oben: nur der Dienst der Gruppe zählt hier."""

    async def slow_start(self) -> None:
        await start(self)
        loading.set()
        await go_on.wait()

    async def slow_stop(*args: Any) -> None:
        await stop(*args)
        stopping.set()
        await finish.wait()  # die Ablage schreibt langsam

    with monkeypatch.context() as patched:
        patched.setattr(WorkflowRunner, "async_start", slow_start)
        patched.setattr(integration, part, slow_stop)
        patched.setattr(integration, "async_get_selftest", no_selftest)
        reload = hass.async_create_task(hass.config_entries.async_reload(second.entry_id))
        await loading.wait()
        unload = hass.async_create_task(hass.config_entries.async_unload(first.entry_id))
        await stopping.wait()
        go_on.set()
        assert await reload
        finish.set()
        assert await unload
    await settle(hass)
    await call(hass, "alarm_arm_home", "alarm_control_panel.garage")
    hass.states.async_set(WINDOW, "on")
    await settle(hass)
    assert state(hass, "alarm_control_panel.garage") == AlarmControlPanelState.TRIGGERED
    assert hass.services.has_service("notify", "familie") and len(push) == 1


async def test_a_recipient_group_survives_another_system_that_unloads_while_this_one_still_reads_the_delivery_check(hass: HomeAssistant, monkeypatch) -> None:
    """
    Dazwischen: die andere Anlage hat die Empfangsprüfung schon beendet, diese lädt sie neu und wartet auf die Ablage. Sie gilt noch nicht als
    geladen, der Dienst der Gruppe wird darum abgemeldet; sie meldet ihn danach wieder an, weil der letzte Abgleich nach allem Warten kommt.
    """
    push = await _alarm_goes_to_a_group(hass)
    first, second = await setup_alarm(hass, "Anbau"), await setup_alarm(hass, "Garage")
    start, load = WorkflowRunner.async_start, DeliveryCheck.async_load
    loading, go_on, stopping, finish, reading, read = (asyncio.Event() for _ in range(6))

    async def no_selftest(*_args: Any) -> None:
        """Wie oben: nur der Dienst der Gruppe zählt hier."""

    async def slow_start(self) -> None:
        await start(self)
        loading.set()
        await go_on.wait()

    async def slow_stop(*_args: Any) -> None:
        stopping.set()
        await finish.wait()

    async def slow_load(self) -> None:
        reading.set()
        await read.wait()  # die Ablage liest langsam
        await load(self)

    with monkeypatch.context() as patched:
        patched.setattr(WorkflowRunner, "async_start", slow_start)
        patched.setattr(DeliveryCheck, "async_load", slow_load)
        patched.setattr(integration, "async_stop_selftest", slow_stop)  # der letzte der vier Stopps, nach dem der Empfangsprüfung
        patched.setattr(integration, "async_get_selftest", no_selftest)
        reload = hass.async_create_task(hass.config_entries.async_reload(second.entry_id))
        await loading.wait()
        unload = hass.async_create_task(hass.config_entries.async_unload(first.entry_id))
        await stopping.wait()
        go_on.set()
        await reading.wait()
        finish.set()
        assert await unload
        read.set()
        assert await reload
    await settle(hass)
    await call(hass, "alarm_arm_home", "alarm_control_panel.garage")
    hass.states.async_set(WINDOW, "on")
    await settle(hass)
    assert state(hass, "alarm_control_panel.garage") == AlarmControlPanelState.TRIGGERED
    assert hass.services.has_service("notify", "familie") and len(push) == 1


# ----- LOG-04: Moduswechsel, während ein Ton endet -----


async def _armed_home_with_a_tone(hass: HomeAssistant):
    """Anwesend scharf, der Aktivierungston läuft noch; der Lautsprecher braucht für jeden Aufruf 0,3 Sekunden."""
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    _real_switch(hass)
    hass.states.async_set(PLAYER, "idle", {"volume_level": 0.3})
    player = _real_player(hass, 0.3)
    chime = {"type": "chime", "players": [PLAYER], "sound": "tone_pip", "duration": 30, "restore": False}
    entry = await setup_alarm(hass, exit_delay_away=0, exit_delay_home=0, workflows_armed={"home": [chime], "away": [chime]}, workflows={"away": [STEP]})
    await hass.services.async_call("alarm_control_panel", "alarm_arm_home", {"entity_id": ALARM}, blocking=True)
    await asyncio.sleep(0.5)
    return entry.runtime_data.workflow, player


async def test_a_mode_change_never_overwrites_an_alarm_that_starts_meanwhile(hass: HomeAssistant) -> None:
    """Der Moduswechsel wartet auf das Ende des alten Tons, währenddessen löst ein Sensor aus: der Alarmlauf bleibt, Deaktivieren stellt zurück."""
    runner, _player = await _armed_home_with_a_tone(hass)
    await hass.services.async_call("alarm_control_panel", "alarm_arm_away", {"entity_id": ALARM}, blocking=True)
    await asyncio.sleep(0.05)
    hass.states.async_set(WINDOW, "on")
    await asyncio.sleep(0.8)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert runner.running and not runner.running.get("after")
    await hass.services.async_call("alarm_control_panel", "alarm_disarm", {"entity_id": ALARM}, blocking=True)
    await asyncio.sleep(1)
    assert hass.states.get(SIREN).state == "off"


async def test_a_mode_change_still_plays_the_tone_of_the_new_mode(hass: HomeAssistant) -> None:
    """Ohne Alarm dazwischen ersetzt der Ton des neuen Modus den des alten wie bisher."""
    runner, player = await _armed_home_with_a_tone(hass)
    await hass.services.async_call("alarm_control_panel", "alarm_arm_away", {"entity_id": ALARM}, blocking=True)
    await asyncio.sleep(1)
    assert runner.running["phase"] == "armed" and runner.running["trigger"] == "away"
    assert len(player["play_media"]) == 2
    await runner.async_stop()


# ----- LOG-05: Ende eines Tests und ein echter Alarm -----


async def test_the_end_of_a_test_never_switches_off_the_siren_of_a_real_alarm(hass: HomeAssistant) -> None:
    """Der Test stellt eine träge Sirene gerade zurück, da beginnt ein echter Alarm: sie bleibt an und geht erst beim Deaktivieren aus."""
    _real_switch(hass, delay_off=0.4)
    entry = await setup_alarm(hass, workflows={"home": [STEP]})
    runner = entry.runtime_data.workflow
    await call(hass, "alarm_arm_home")
    assert await runner.async_run("home", test=True)
    await asyncio.sleep(0.1)
    ending = hass.async_create_task(runner.async_stop())
    await asyncio.sleep(0.05)
    hass.states.async_set(WINDOW, "on")
    await asyncio.sleep(1.2)
    await ending
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert hass.states.get(SIREN).state == "on"
    await call(hass, "alarm_disarm")
    await asyncio.sleep(1)
    assert hass.states.get(SIREN).state == "off"


async def test_a_test_after_silencing_the_alarm_puts_its_device_back(hass: HomeAssistant) -> None:
    """Alarmton stumm, Anlage noch im Alarm: ein Test stellt sein Gerät am Ende zurück wie bisher, statt es dem Alarm zu überlassen."""
    _real_switch(hass)
    entry = await setup_alarm(hass, workflows={"home": [STEP]})
    runner = entry.runtime_data.workflow
    await call(hass, "alarm_arm_home")
    hass.states.async_set(WINDOW, "on")
    await settle(hass)
    assert await runner.async_silence()
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert hass.states.get(SIREN).state == "off" and runner.running is None
    assert await runner.async_run("home", test=True)
    await asyncio.sleep(0.1)
    assert hass.states.get(SIREN).state == "on"
    await runner.async_stop()
    await settle(hass)
    assert hass.states.get(SIREN).state == "off"


# ----- LOG-04, zweiter Teil: Moduswechsel, während der Ausgangston endet -----


async def test_the_actions_of_the_new_mode_survive_a_mode_change_while_the_exit_tone_ends(hass: HomeAssistant) -> None:
    """Der Ton der Ausgangsverzögerung endet noch, da wechselt der Modus: der veraltete Start für den alten Modus bricht die Aktionen des neuen nie ab."""
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    calls = _real_switch(hass)
    hass.states.async_set(PLAYER, "idle", {"volume_level": 0.3})
    _real_player(hass, 0.2)
    tone = {"type": "chime", "players": [PLAYER], "sound": "tone_pip", "duration": 30, "restore": False}

    def actions(name: str) -> list[dict[str, Any]]:
        """Zwei Geräte mit einer Wartezeit dazwischen: das zweite schaltet nur, wenn der Lauf nicht abbricht."""
        first, second = ({"type": "action", "action": "switch.turn_on", "target": [f"switch.{name}_{n}"], "wait": False} for n in (1, 2))
        return [first, {"type": "wait", "seconds": 1}, second]

    entry = await setup_alarm(hass, exit_delay_away=60, exit_delay_home=0, workflows_arming={"away": [tone]}, workflows_armed={"home": actions("home"), "away": actions("away")})
    await hass.services.async_call("alarm_control_panel", "alarm_arm_away", {"entity_id": ALARM}, blocking=True)
    await asyncio.sleep(0.5)
    entry.runtime_data.controller._go_armed()  # die Ausgangsverzögerung ist um, der Ton endet
    await asyncio.sleep(0.05)
    await hass.services.async_call("alarm_control_panel", "alarm_arm_home", {"entity_id": ALARM}, blocking=True)
    await asyncio.sleep(2)
    assert [t for c in calls["turn_on"] for t in c.data["entity_id"]] == ["switch.home_1", "switch.home_2"]


# ----- LOG-72: ein endender Ton neben dem Alarm und der Alarmton auf demselben Lautsprecher -----

ANSWER = 0.1  # so lange braucht der Lautsprecher für jeden Aufruf; der alte Ton endet in vier Aufrufen (Stopp, Stopp, Lautstärke, Ausschalten)
TONE = {"type": "chime", "players": [PLAYER], "sound": "tone_pip", "duration": 30, "volume": 0.2}
ALARM_TONE = {"type": "sound", "players": [PLAYER], "sound": "siren", "duration": 0, "volume": 0.9}


async def _tone_ends(hass: HomeAssistant, how: str, before: str = "off", tone: dict[str, Any] | None = None):
    """Ein Ton neben dem Alarm läuft auf dem Lautsprecher (vorher `before`, Lautstärke 0,3) und beginnt gerade zu enden."""
    tone = tone or TONE
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    hass.states.async_set(PLAYER, before, {"volume_level": 0.3})
    player = _real_player(hass, ANSWER)
    if how == "exit":
        entry = await setup_alarm(hass, exit_delay_away=60, workflows_arming={"away": [tone]}, workflows={"away": [ALARM_TONE]})
        await hass.services.async_call("alarm_control_panel", "alarm_arm_away", {"entity_id": ALARM}, blocking=True)
        await asyncio.sleep(5 * ANSWER)
        entry.runtime_data.controller._go_armed()
    else:
        entry = await setup_alarm(hass, exit_delay_away=0, exit_delay_home=0, workflows_armed={"home": [tone], "away": [tone]}, workflows={"away": [ALARM_TONE]})
        await hass.services.async_call("alarm_control_panel", "alarm_arm_home", {"entity_id": ALARM}, blocking=True)
        await asyncio.sleep(5 * ANSWER)
        await hass.services.async_call("alarm_control_panel", "alarm_arm_away", {"entity_id": ALARM}, blocking=True)
    assert hass.states.get(PLAYER).attributes["volume_level"] == 0.2
    return entry, player


@pytest.mark.parametrize("wait", [False, True], ids=["nebenher", "abgewartet"])
@pytest.mark.parametrize("step", [0.2, 1.2, 2.2, 3.2, 4.2])
@pytest.mark.parametrize("how", ["exit", "mode"], ids=["Ausgangston", "Moduswechsel"])
async def test_an_ending_tone_never_silences_the_alarm_on_the_same_speaker(hass: HomeAssistant, monkeypatch, how: str, step: float, wait: bool) -> None:
    """
    Der Sensor öffnet zu jedem Zeitpunkt, während der alte Ton endet: der Alarmton spielt weiter, mit seiner Lautstärke, nie aus. Auch, wenn der
    Ablauf auf den alten Ton wartet ("Bis der Ton endet"): sein Ende läuft dann in einer eigenen Aufgabe (LOG-80).
    """
    monkeypatch.setitem(TONE, "wait", wait)
    entry, _player = await _tone_ends(hass, how)
    await asyncio.sleep(step * ANSWER)
    hass.states.async_set(WINDOW, "on")
    await asyncio.sleep(15 * ANSWER)
    speaker = hass.states.get(PLAYER)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert (speaker.state, speaker.attributes["volume_level"]) == ("playing", 0.9)
    await hass.services.async_call("alarm_control_panel", "alarm_disarm", {"entity_id": ALARM}, blocking=True)
    await asyncio.sleep(10 * ANSWER)
    after = hass.states.get(PLAYER)
    assert (after.state, after.attributes["volume_level"]) == ("off", 0.3), "nach dem Deaktivieren wie vor dem Ton, auch wenn der Alarm mitten im Zurückstellen begann"
    runner = entry.runtime_data.workflow
    assert runner.running is None and not runner._stopping and not runner._handover["snapshot"]


@pytest.mark.parametrize("wait", [False, True], ids=["nebenher", "abgewartet"])
async def test_a_slow_speaker_never_silences_the_alarm_that_stopped_waiting_for_it(hass: HomeAssistant, monkeypatch, wait: bool) -> None:
    """
    Antwortet der Lautsprecher langsamer, als der Alarm auf ihn wartet (HANDOVER_TIMEOUT), lässt der endende Ton ihn dem Alarm, statt ihn danach
    zurückzustellen. Hat das Zurückstellen schon begonnen, läuft es heute noch zu Ende (offen: LOG-81).
    """
    monkeypatch.setattr(workflow_module, "HANDOVER_TIMEOUT", 0.5 * ANSWER)
    entry, _player = await _tone_ends(hass, "exit", tone={**TONE, "wait": wait})
    await asyncio.sleep(0.2 * ANSWER)
    hass.states.async_set(WINDOW, "on")
    await asyncio.sleep(15 * ANSWER)
    speaker = hass.states.get(PLAYER)
    assert (state(hass), speaker.state, speaker.attributes["volume_level"]) == (AlarmControlPanelState.TRIGGERED, "playing", 0.9)
    await hass.services.async_call("alarm_control_panel", "alarm_disarm", {"entity_id": ALARM}, blocking=True)
    await asyncio.sleep(10 * ANSWER)
    after = hass.states.get(PLAYER)
    assert (after.state, after.attributes["volume_level"]) == ("off", 0.3)
    assert not entry.runtime_data.workflow._stopping


@pytest.mark.parametrize("group_wait", [False, True], ids=["Gruppe nebenher", "Gruppe abgewartet"])
@pytest.mark.parametrize("step", [1.2, 3.2])
async def test_an_ending_tone_in_a_group_never_silences_the_alarm_on_the_same_speaker(hass: HomeAssistant, step: float, group_wait: bool) -> None:
    """Dasselbe für einen abgewarteten Ton in einer Gruppe: der Lauf wartet auch auf den inneren Schritt, den erst die abgebrochene Gruppe freigibt (LOG-80)."""
    group = {"type": "group", "mode": "count", "count": 2, "steps": [{**TONE, "wait": True}], "wait": group_wait}
    entry, _player = await _tone_ends(hass, "exit", tone=group)
    await asyncio.sleep(step * ANSWER)
    hass.states.async_set(WINDOW, "on")
    await asyncio.sleep(15 * ANSWER)
    speaker = hass.states.get(PLAYER)
    assert (state(hass), speaker.state, speaker.attributes["volume_level"]) == (AlarmControlPanelState.TRIGGERED, "playing", 0.9)
    await hass.services.async_call("alarm_control_panel", "alarm_disarm", {"entity_id": ALARM}, blocking=True)
    await asyncio.sleep(10 * ANSWER)
    after = hass.states.get(PLAYER)
    assert (after.state, after.attributes["volume_level"]) == ("off", 0.3)
    assert not entry.runtime_data.workflow._stopping


@pytest.mark.parametrize("wait", [False, True], ids=["nebenher", "abgewartet"])
@pytest.mark.parametrize("before", ["off", "idle"])
async def test_an_ending_tone_without_an_alarm_puts_the_speaker_back_as_before(hass: HomeAssistant, monkeypatch, before: str, wait: bool) -> None:
    """Der Normalfall bleibt: ohne Alarm steht der Lautsprecher nach dem Ton wie vorher, auch wieder aus, mit seiner Lautstärke."""
    monkeypatch.setitem(TONE, "wait", wait)
    entry, player = await _tone_ends(hass, "exit", before)
    await asyncio.sleep(10 * ANSWER)
    speaker = hass.states.get(PLAYER)
    assert state(hass) == AlarmControlPanelState.ARMED_AWAY
    assert speaker.state != "playing" and speaker.attributes["volume_level"] == 0.3
    assert [c.data["volume_level"] for c in player["volume_set"]] == [0.2, 0.3] and len(player["play_media"]) == 1
    # Stopp des Tons, Stopp beim Zurückstellen und der letzte Stopp am Ende des Laufs, dazwischen nur aus, wenn er vorher aus war
    assert len(player["media_stop"]) == 3 and len(player.get("turn_off", [])) == (before == "off")
    assert entry.runtime_data.workflow.running is None and not entry.runtime_data.workflow._stopping


UNDO = {"type": "action", "action": "switch.turn_on", "target": [SIREN], "wait": False, "undo_after": 60}


async def _tone_and_undo_end(hass: HomeAssistant, monkeypatch, answers: bool, **options: Any):
    """
    Während der Ausgangsverzögerung laufen ein Ton und ein Gerät mit "Rückgängig nach einer Zeit"; sie ist gerade um, der Ton ist still, und das Gerät
    schaltet noch zurück: es antwortet erst nach acht Aufrufen des Lautsprechers oder (`answers` False) gar nicht (dann bis zur Zeitgrenze).
    """
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    monkeypatch.setattr(workflow_module, "SERVICE_TIMEOUT", 8 * ANSWER)
    hass.states.async_set(PLAYER, "off", {"volume_level": 0.3})
    player, switch = _real_player(hass, ANSWER), _real_switch(hass, delay_off=8 * ANSWER if answers else 60)
    entry = await setup_alarm(hass, exit_delay_away=60, workflows_arming={"away": [TONE, UNDO]}, workflows={"away": [ALARM_TONE]}, **options)
    await hass.services.async_call("alarm_control_panel", "alarm_arm_away", {"entity_id": ALARM}, blocking=True)
    await asyncio.sleep(5 * ANSWER)
    entry.runtime_data.controller._go_armed()
    await asyncio.sleep(6 * ANSWER)
    assert len(switch["turn_off"]) == 1 and len(player["media_stop"]) == 2, "der Ton ist zu Ende, das Gerät schaltet noch"
    return entry.runtime_data.workflow, player


@pytest.mark.parametrize("answers", [True, False], ids=["langsames Gerät", "hängendes Gerät"])
async def test_the_last_stop_of_an_ending_run_never_silences_an_alarm_that_began_meanwhile(hass: HomeAssistant, monkeypatch, answers: bool) -> None:
    """Der endende Lauf wartet noch auf ein Gerät, da beginnt der Alarm: der letzte Stopp der alten Lautsprecher trifft den Alarmton nicht."""
    runner, _player = await _tone_and_undo_end(hass, monkeypatch, answers)
    hass.states.async_set(WINDOW, "on")
    await asyncio.sleep(12 * ANSWER)
    speaker = hass.states.get(PLAYER)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert (speaker.state, speaker.attributes["volume_level"]) == ("playing", 0.9)
    await hass.services.async_call("alarm_control_panel", "alarm_disarm", {"entity_id": ALARM}, blocking=True)
    await asyncio.sleep(12 * ANSWER)
    assert hass.states.get(PLAYER).state != "playing" and runner.running is None and not runner._stopping


async def test_the_last_stop_never_silences_the_tone_on_disarming_that_began_meanwhile(hass: HomeAssistant, monkeypatch) -> None:
    """Ebenso, wenn währenddessen kein Alarm, sondern ein anderer Lauf beginnt: der Ton beim Deaktivieren spielt weiter."""
    goodbye = {"type": "dechime", "players": [PLAYER], "sound": "off_fall", "duration": 10, "volume": 0.4}
    runner, _player = await _tone_and_undo_end(hass, monkeypatch, True, workflows_disarmed={"away": [goodbye]})
    await hass.services.async_call("alarm_control_panel", "alarm_disarm", {"entity_id": ALARM}, blocking=True)
    await asyncio.sleep(10 * ANSWER)
    speaker = hass.states.get(PLAYER)
    assert runner.running["phase"] == "disarmed" and (speaker.state, speaker.attributes["volume_level"]) == ("playing", 0.4)
    await runner.async_stop()


@pytest.mark.parametrize("answers", [True, False], ids=["langsames Gerät", "hängendes Gerät"])
async def test_the_last_stop_without_an_alarm_stays_as_it_was(hass: HomeAssistant, monkeypatch, answers: bool) -> None:
    """Der Normalfall bleibt: ohne Alarm bekommt der Lautsprecher am Ende des Laufs denselben letzten Stopp, die Lautstärke ist die von vorher."""
    runner, player = await _tone_and_undo_end(hass, monkeypatch, answers)
    await asyncio.sleep(8 * ANSWER)
    assert state(hass) == AlarmControlPanelState.ARMED_AWAY
    assert [_ids(c) for c in player["media_stop"]] == [[PLAYER]] * 3
    assert [c.data["volume_level"] for c in player["volume_set"]] == [0.2, 0.3] and len(player["turn_off"]) == 1 and len(player["play_media"]) == 1
    assert hass.states.get(PLAYER).attributes["volume_level"] == 0.3
    assert runner.running is None and not runner._stopping and not runner._busy


async def _alarm_in_the_last_stop(hass: HomeAssistant, player) -> tuple[Any, Any]:
    """Aktivierungston, dann endet die Ausgangsverzögerung; der Alarm beginnt mitten im letzten Stopp und wird danach deaktiviert: Lautsprecher im Alarm, danach."""
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    entry = await setup_alarm(hass, exit_delay_away=60, workflows_arming={"away": [TONE]}, workflows={"away": [ALARM_TONE]})
    await hass.services.async_call("alarm_control_panel", "alarm_arm_away", {"entity_id": ALARM}, blocking=True)
    await asyncio.sleep(5 * ANSWER)
    entry.runtime_data.controller._go_armed()
    for _ in range(400):
        await asyncio.sleep(ANSWER / 20)
        if len(player.get("media_stop", [])) == 3:
            break
    assert len(player["media_stop"]) == 3, "der letzte Stopp läuft"
    await asyncio.sleep(ANSWER / 4)
    hass.states.async_set(WINDOW, "on")
    await asyncio.sleep(10 * ANSWER)
    during = hass.states.get(PLAYER)
    await hass.services.async_call("alarm_control_panel", "alarm_disarm", {"entity_id": ALARM}, blocking=True)
    await asyncio.sleep(8 * ANSWER)
    runner = entry.runtime_data.workflow
    assert runner.running is None and not runner._stopping and not runner._busy
    return during, hass.states.get(PLAYER)


def _sonos(hass: HomeAssistant) -> list[str]:
    """
    Ein Sonos (1 Schnappschuss je Lautsprecher, das Zurückstellen verbraucht ihn und scheitert ohne; wie homeassistant/components/sonos/speaker.py).
    Gibt die Reihenfolge der Aufrufe zurück.
    """
    er.async_get(hass).async_get_or_create("media_player", "sonos", "u1", suggested_object_id=PLAYER.split(".")[1])
    hass.states.async_set(PLAYER, "idle", {"volume_level": 0.3})
    saved: dict[str, State] = {}
    order: list[str] = []

    async def snapshot(call_: ServiceCall) -> None:
        order.append("snapshot")
        saved.update({e: hass.states.get(e) for e in _ids(call_)})

    async def restore(call_: ServiceCall) -> None:
        order.append("restore")
        await asyncio.sleep(ANSWER)
        for entity_id in _ids(call_):
            if (before := saved.pop(entity_id, None)) is None:
                raise HomeAssistantError("Restore failed, speakers are missing snapshots")
            hass.states.async_set(entity_id, before.state, before.attributes)

    hass.services.async_register("sonos", "snapshot", snapshot)
    hass.services.async_register("sonos", "restore", restore)
    return order


async def test_a_sonos_speaker_gets_its_volume_back_after_an_alarm_that_began_in_the_last_stop(hass: HomeAssistant) -> None:
    """
    Sonos verbraucht seinen Schnappschuss beim Zurückstellen (auch wenn es scheitert). Beginnt der Alarm im letzten Stopp, ist der des Tons schon
    verbraucht: der Alarm braucht einen eigenen, sonst bliebe der Lautsprecher nach dem Deaktivieren auf der Lautstärke des Alarms.
    """
    order = _sonos(hass)
    during, after = await _alarm_in_the_last_stop(hass, _real_player(hass, ANSWER))
    assert (during.state, during.attributes["volume_level"]) == ("playing", 0.9)
    assert (after.state, after.attributes["volume_level"]) == ("idle", 0.3)
    assert order == ["snapshot", "restore"] * 2


@pytest.mark.parametrize("wait", [False, True], ids=["nebenher", "abgewartet"])
@pytest.mark.parametrize("tone", ["chime", "sound"], ids=["Aktivierungston", "Ton"])
@pytest.mark.parametrize("begins", ["media_stop", "restore"], ids=["beim Stoppen", "beim Zurückstellen"])
async def test_a_sonos_speaker_is_quiet_and_back_at_its_volume_after_an_alarm_that_began_while_a_tone_ends(
    hass: HomeAssistant, begins: str, tone: str, wait: bool
) -> None:
    """
    Der Alarm beginnt, während der endende Ton den Sonos stoppt oder zurückstellt (LOG-80). Beim Stoppen darf er keinen neuen Schnappschuss mitten im
    Ton machen (der Sonos spielte ihn nach dem Deaktivieren weiter), beim Zurückstellen ist der Schnappschuss schon verbraucht (er bliebe laut).
    """
    order, player = _sonos(hass), _real_player(hass, ANSWER)
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    entry = await setup_alarm(hass, exit_delay_away=60, workflows_arming={"away": [{**TONE, "type": tone, "wait": wait}]}, workflows={"away": [ALARM_TONE]})
    await hass.services.async_call("alarm_control_panel", "alarm_arm_away", {"entity_id": ALARM}, blocking=True)
    await asyncio.sleep(5 * ANSWER)
    assert hass.states.get(PLAYER).state == "playing"
    entry.runtime_data.controller._go_armed()
    for _ in range(400):
        await asyncio.sleep(ANSWER / 20)
        if player.get("media_stop") if begins == "media_stop" else "restore" in order:
            break
    hass.states.async_set(WINDOW, "on")
    await asyncio.sleep(10 * ANSWER)
    during = hass.states.get(PLAYER)
    assert state(hass) == AlarmControlPanelState.TRIGGERED and (during.state, during.attributes["volume_level"]) == ("playing", 0.9)
    await hass.services.async_call("alarm_control_panel", "alarm_disarm", {"entity_id": ALARM}, blocking=True)
    await asyncio.sleep(8 * ANSWER)
    after, runner = hass.states.get(PLAYER), entry.runtime_data.workflow
    assert (after.state, after.attributes["volume_level"]) == ("idle", 0.3)
    assert order.count("snapshot") == 1, "nie ein Schnappschuss mitten im Ton"
    assert runner.running is None and not runner._stopping and not runner._busy


async def test_a_restored_sonos_speaker_gets_no_extra_volume_call(hass: HomeAssistant) -> None:
    """Der Normalfall bleibt: hat Sonos sich selbst zurückgestellt, setzt niemand zusätzlich die Lautstärke."""
    _sonos(hass)
    player = _real_player(hass, ANSWER)
    during, after = await _alarm_in_the_last_stop(hass, player)
    assert during.attributes["volume_level"] == 0.9 and after.attributes["volume_level"] == 0.3
    assert [c.data["volume_level"] for c in player["volume_set"]] == [0.2, 0.9]


async def test_a_late_sonos_restore_never_turns_down_the_alarm_on_that_speaker(hass: HomeAssistant) -> None:
    """Hängt das Zurückstellen und spielt inzwischen der Alarm auf diesem Sonos, bleibt seine Lautstärke die des Alarms."""
    _sonos(hass)
    player = _real_player(hass, 0)
    entry = await setup_alarm(hass, workflows={"away": [ALARM_TONE]})
    runner, saved = entry.runtime_data.workflow, {"state": "idle", "attributes": {"volume_level": 0.3}}
    hass.states.async_set(PLAYER, "playing", {"volume_level": 0.9})
    entry.runtime_data.controller.state = AlarmControlPanelState.TRIGGERED
    with patch.object(runner, "_alarm_entities", return_value={PLAYER}):
        await runner._restore_one(PLAYER, saved, True)
    assert not player.get("volume_set")
    with patch.object(runner, "_alarm_entities", return_value=set()):  # der Alarm benutzt einen anderen Lautsprecher: dieser geht zurück
        await runner._restore_one(PLAYER, saved, True)
    assert [c.data["volume_level"] for c in player["volume_set"]] == [0.3]


@pytest.mark.parametrize("fails", [False, True], ids=["zurückgestellt", "Zurückstellen gescheitert"])
async def test_another_speaker_gets_its_volume_back_after_an_alarm_that_began_in_the_last_stop(hass: HomeAssistant, fails: bool) -> None:
    """Andere Lautsprecher: der gemerkte Stand gilt weiter, auch wenn das Zurückstellen nach dem Ton scheiterte."""
    hass.states.async_set(PLAYER, "idle", {"volume_level": 0.3})
    player = _real_player(hass, ANSWER)
    works, tried = hass.services.async_services_for_domain("media_player")["volume_set"].job.target, []

    async def volume_set(call_: ServiceCall) -> None:
        tried.append(call_.data["volume_level"])
        if fails and len(tried) == 2:
            raise HomeAssistantError("unreachable")
        await works(call_)

    hass.services.async_register("media_player", "volume_set", volume_set)
    during, after = await _alarm_in_the_last_stop(hass, player)
    assert (during.state, during.attributes["volume_level"]) == ("playing", 0.9)
    assert after.state == "idle" and after.attributes["volume_level"] == 0.3 and tried == [0.2, 0.3, 0.9, 0.3]


async def test_an_aborted_last_stop_leaves_no_ending_run_behind(hass: HomeAssistant, monkeypatch) -> None:
    """Wird das Ende beim letzten Stopp abgebrochen, bleibt der Lauf nicht unter den endenden stehen: kein Alarm wartete je auf ihn."""
    entry = await setup_alarm(hass)
    runner = entry.runtime_data.workflow
    runner._run = {"trigger": "away", "index": 0, "test": False, "after": True, "phase": "armed", "snapshot": {}, "sonos": [], "steps": [TONE]}
    inside = asyncio.Event()

    async def hangs(call: ServiceCall) -> None:
        inside.set()
        await asyncio.sleep(60)

    hass.services.async_register("media_player", "media_stop", hangs)
    ending = asyncio.create_task(runner._stop_side_run())
    await inside.wait()
    assert len(runner._stopping) == 1, "solange der Stopp läuft, wartet ein Alarm auf diesen Lautsprecher"
    ending.cancel()
    with pytest.raises(asyncio.CancelledError):
        await ending
    assert not runner._stopping and not runner._busy
