"""
Randfälle im Ablauf der Alarmaktionen (`workflow.py`), die bis 1.183.0 in keinem Test liefen. Seit 1.183.1 (Quality Scale "test-coverage"); das Verhalten
selbst ist unverändert:

- Rollläden und Licht kehren nach dem Alarm in ihren Zustand von vorher zurück (Lage, Helligkeit, Farbtemperatur).
- Ein Fehler beim Mitschreiben (gespeicherter Stand für den Neustart) hält nie einen Schritt, eine Gruppe, einen Ton oder ein "Rückgängig" auf.
- Ein beschädigter Wert für "Rückgängig nach" lässt den Ablauf nie auf einen Gegendienst warten, der nie kommt.
- Ohne Lautsprecher oder ohne Adresse von Home Assistant spielt ein Ton nicht, und nichts scheitert.
"""

from __future__ import annotations

from typing import Any
from unittest.mock import patch

import pytest
from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.core import HomeAssistant
from homeassistant.helpers.network import NoURLAvailableError
from pytest_homeassistant_custom_component.common import async_mock_service

from custom_components.alarmageddon import workflow as wf

from .conftest import WINDOW, setup_alarm
from .test_alarm import advance, call, open_sensor, settle, state

SIREN = "switch.sirene"
LIGHT = "light.flur"
SHUTTER = "cover.rollladen"
GATE = "cover.tor"
PLAYER = "media_player.flur"


def _mock(hass: HomeAssistant, *services: str) -> dict[str, list[Any]]:
    return {s: async_mock_service(hass, *s.split(".")) for s in services}


def _ids(calls: list[Any]) -> list[str]:
    """Die Entitäten der Aufrufe, einzeln (ein Aufruf nennt eine oder mehrere)."""
    out: list[str] = []
    for c in calls:
        ids = c.data["entity_id"]
        out.extend([ids] if isinstance(ids, str) else ids)
    return out


async def test_covers_and_lights_return_to_their_state_before(hass: HomeAssistant) -> None:
    """Nach dem Alarm: der Rollladen auf seine Lage, das Tor (ohne Lage) offen wie vorher, das Licht mit Helligkeit und Farbtemperatur von vorher."""
    hass.states.async_set(SHUTTER, "open", {"current_position": 40})
    hass.states.async_set(GATE, "open")
    hass.states.async_set(LIGHT, "on", {"brightness": 120, "color_temp_kelvin": 3000, "friendly_name": "Flur"})
    s = _mock(hass, "cover.close_cover", "cover.set_cover_position", "cover.open_cover", "light.turn_on")
    await setup_alarm(hass, workflows={"home": [
        {"type": "action", "action": "cover.close_cover", "target": [SHUTTER, GATE], "restore": True, "wait": False},
        {"type": "action", "action": "light.turn_on", "target": [LIGHT], "data": {"brightness": 255}, "restore": True, "wait": False},
        {"type": "wait", "seconds": 300},
    ]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await hass.async_block_till_done()
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert sorted(_ids(s["cover.close_cover"])) == [SHUTTER, GATE]
    await call(hass, "alarm_disarm")
    await hass.async_block_till_done()
    assert [(c.data["entity_id"], c.data["position"]) for c in s["cover.set_cover_position"]] == [(SHUTTER, 40)]
    assert _ids(s["cover.open_cover"]) == [GATE]
    restored = s["light.turn_on"][-1].data
    assert restored["entity_id"] == LIGHT and restored["brightness"] == 120 and restored["color_temp_kelvin"] == 3000


async def test_failing_bookkeeping_never_stops_the_alarm(hass: HomeAssistant, freezer, caplog: pytest.LogCaptureFixture) -> None:
    """
    Scheitert das Mitschreiben des Stands bei jedem Schritt, laufen trotzdem alle Schritte: eine Gruppe, die wartet, eine nebenher, ein Ton mit Dauer, ein
    Schritt mit "Rückgängig nach" und ein "Warten". Jeder Fehler steht im Log.
    """
    hass.states.async_set(PLAYER, "idle")
    s = _mock(hass, "switch.turn_on", "switch.turn_off", "light.turn_on", "light.turn_off", "media_player.play_media", "media_player.volume_set",
              "media_player.media_stop")
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    await setup_alarm(hass, workflows={"home": [
        {"type": "group", "mode": "count", "count": 2, "wait": True, "steps": [{"type": "action", "action": "switch.turn_on", "target": [SIREN]}]},
        {"type": "group", "mode": "count", "count": 2, "wait": False, "steps": [{"type": "action", "action": "light.turn_on", "target": [LIGHT]}]},
        {"type": "sound", "players": [PLAYER], "sound": "siren", "duration": 5, "wait": False},
        {"type": "action", "action": "switch.turn_on", "target": ["switch.blitz"], "undo_after": 30, "wait": False},
        {"type": "wait", "seconds": 20},
        {"type": "action", "action": "switch.turn_on", "target": ["switch.zuletzt"], "wait": False},
    ]})
    entry = hass.config_entries.async_entries("alarmageddon")[0]
    await call(hass, "alarm_arm_home")
    # Nur die Ablage der Aktionen dieser Anlage: Protokoll, Zustand und Selbsttest haben eigene Ablagen und eigene Tests
    with patch.object(entry.runtime_data.workflow._store, "async_delay_save", side_effect=RuntimeError("store broken")):
        await open_sensor(hass, WINDOW)
        for _ in range(30):
            await advance(hass, freezer, 2)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    on = _ids(s["switch.turn_on"])
    assert on.count(SIREN) == 2 and "switch.blitz" in on and "switch.zuletzt" in on
    assert len(s["light.turn_on"]) == 2
    assert s["media_player.play_media"]
    for text in ("saving the round of a group failed", "saving the round of a group running alongside failed", "saving a running tone of the alarm failed",
                 "planning the undo of a step failed", "saving the end of a timed step failed"):
        assert text in caplog.text, text


@pytest.mark.parametrize("value", ["bald", [30], {"s": 30}])
def test_an_unreadable_undo_time_never_waits(value: Any) -> None:
    """Ein beschädigter Wert für "Rückgängig nach": der Ablauf wartet nie auf einen Gegendienst (er käme nie)."""
    step = {"type": "action", "action": "switch.turn_on", "target": [SIREN], "wait": True, "wait_undo": True, "undo_after": value}
    assert wf.waits_for_undo(step) is False
    assert wf.waits_for_undo({**step, "undo_after": 30}) is True


async def test_a_tone_without_speakers_or_address_plays_nothing(hass: HomeAssistant, caplog: pytest.LogCaptureFixture) -> None:
    """Ohne Lautsprecher spielt kein Ton; ohne Adresse von Home Assistant spielt der Aktivierungston nicht und das Log nennt den Grund."""
    hass.states.async_set(PLAYER, "idle")
    s = _mock(hass, "media_player.play_media", "media_player.volume_set", "media_player.media_stop")
    entry = await setup_alarm(hass)
    runner = entry.runtime_data.workflow
    await runner._play({"type": "sound", "players": [], "sound": "siren", "duration": 5})
    await runner._play_whole({"type": "chime", "players": [], "sound": "tone_pip", "duration": 3})
    with patch.object(wf, "get_url", side_effect=NoURLAvailableError):
        await runner._play_whole({"type": "chime", "players": [PLAYER], "sound": "tone_pip", "duration": 3})
    await settle(hass)
    assert not s["media_player.play_media"]
    assert "no Home Assistant URL for the arming tone" in caplog.text


async def _triggered(hass: HomeAssistant, steps: list[dict[str, Any]]):
    """Anlage im Alarm mit diesen Schritten; liefert den Ablauf und die Aufrufe von switch.turn_on."""
    on = async_mock_service(hass, "switch", "turn_on")
    entry = await setup_alarm(hass, workflows={"home": steps})
    await call(hass, "alarm_arm_home")
    return entry.runtime_data.workflow, on


@pytest.mark.parametrize("broken", [True, False], ids=["raises", "none"])
async def test_a_step_whose_duration_cannot_be_determined(hass: HomeAssistant, caplog: pytest.LogCaptureFixture, broken: bool) -> None:
    """
    Lässt sich die Restzeit eines Schritts nicht bestimmen, läuft er mit seiner eingestellten Dauer (Sicherheitsregel: im Zweifel alarmieren). Meldet die
    Rechnung "Zeit schon um" (None), entfällt nur dieser Schritt, die übrigen laufen.
    """
    first = {"type": "action", "action": "switch.turn_on", "target": [SIREN], "wait": False}
    last = {"type": "action", "action": "switch.turn_on", "target": ["switch.zuletzt"], "wait": False}
    runner, on = await _triggered(hass, [first, last])
    if broken:
        side = RuntimeError("broken")
    else:
        def side(step: dict[str, Any]) -> dict[str, Any] | None:
            return None if step.get("target") == [SIREN] else step
    with patch.object(runner, "_timed", side_effect=side):
        await open_sensor(hass, WINDOW)
        await hass.async_block_till_done()
    ids = _ids(on)
    assert "switch.zuletzt" in ids
    assert (SIREN in ids) is broken
    assert ("cannot be determined" in caplog.text) is broken


async def test_silencing_survives_a_failing_store(hass: HomeAssistant, caplog: pytest.LogCaptureFixture) -> None:
    """"Alarmton stumm" stoppt die Schritte auch dann, wenn das Merken für den Neustart scheitert; die Anlage bleibt im Alarm. Ohne Alarm tut es nichts."""
    _mock(hass, "media_player.play_media", "media_player.volume_set", "media_player.media_stop")
    hass.states.async_set(PLAYER, "idle")
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    runner, _on = await _triggered(hass, [{"type": "sound", "players": [PLAYER], "sound": "siren", "duration": 0, "wait": False}])
    assert await runner.async_silence() is False  # scharf, aber kein Alarm
    await open_sensor(hass, WINDOW)
    await hass.async_block_till_done()
    with patch.object(runner._store, "async_save", side_effect=RuntimeError("store broken")):
        assert await runner.async_silence() is True
    assert "remembering the silenced alarm failed" in caplog.text
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert runner._run is None


async def test_a_failing_realarm_stays_in_the_log(hass: HomeAssistant, caplog: pytest.LogCaptureFixture) -> None:
    """Der Nachalarm ist Zusatz: ohne Alarm geschieht nichts, ein Fehler darin steht nur im Log und der Alarm bleibt."""
    runner, _on = await _triggered(hass, [{"type": "action", "action": "switch.turn_on", "target": [SIREN], "wait": False}])
    await runner._realarm()  # scharf, kein Alarm
    assert runner._realarms == 0
    await open_sensor(hass, WINDOW)
    await hass.async_block_till_done()
    with patch.object(wf, "realarm_for", side_effect=RuntimeError("broken")):
        await runner._realarm()
    assert "could not be started again" in caplog.text
    assert state(hass) == AlarmControlPanelState.TRIGGERED


async def test_without_a_run_the_set_values_apply(hass: HomeAssistant) -> None:
    """Ohne laufenden Ablauf gelten die eingestellten Werte: volle Dauer, nicht begonnen, keine Verzögerung des Tests, der Ton unverändert."""
    entry = await setup_alarm(hass)
    runner = entry.runtime_data.workflow
    assert runner._run is None
    assert runner._remaining(30) == 30.0
    assert runner._begun_before() is False
    assert runner._test_delay({"type": "chime"}) == 0
    tone = {"type": "sound", "players": [PLAYER], "duration": 10}
    assert runner._note_tone("home", 0, tone, False) is tone
    # Restzeit einer Gruppe nebenher: ohne lesbaren Vermerk die eingestellte Zeit, nie länger als eingestellt
    assert wf.WorkflowRunner._noted_left(None, 60) == 60.0
    assert wf.WorkflowRunner._noted_left({"until": "kaputt"}, 60) == 60.0
    assert wf.WorkflowRunner._noted_left({"until": "2999-01-01T00:00:00+00:00"}, 60) == 60.0
