"""
Schritt deaktivieren und Auswahl vor dem Test (2.43.0, Wünsche des Nutzers 2026-12-29).

Deaktiviert: der Schritt bleibt gespeichert, läuft aber nie, bis er wieder aktiviert ist. Das ist gewollt und gefährlich, darum sichern diese Tests beide
Richtungen: ein deaktivierter Schritt läuft wirklich nirgends (auch nicht nach einem Neustart, in einer Gruppe, neben dem Alarm), und er nimmt keinem anderen
Schritt etwas weg (Reihenfolge, Stelle nach einem Neuladen, Alarmmeldung, Ablauf des Modus).

Test mit Auswahl: es laufen genau die Schritte, die das Panel schickt; gespeichert wird nichts, ein echter Alarm läuft immer ganz.
"""

from __future__ import annotations

from typing import Any

import pytest
import voluptuous as vol
from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import async_mock_service

from custom_components.alarmageddon.const import DOMAIN
from custom_components.alarmageddon.schemas import OFF_STEP, active_steps, valid_after_step, valid_armed_step, valid_disarmed_step, valid_entry_step, valid_step

from .conftest import FRONT_DOOR, WINDOW, setup_alarm
from .test_alarm import advance, call, open_sensor, settle, state


def _on(name: str, **more: Any) -> dict[str, Any]:
    return {"type": "action", "action": "switch.turn_on", "target": [f"switch.{name}"], "wait": False, **more}


def _group(*steps: dict[str, Any], **more: Any) -> dict[str, Any]:
    return {"type": "group", "mode": "count", "count": 1, "steps": list(steps), "wait": True, **more}


def _switched(calls: list) -> list[str]:
    return [c.data["entity_id"][0].removeprefix("switch.") for c in calls]


@pytest.fixture
def switched(hass: HomeAssistant) -> list:
    async_mock_service(hass, "switch", "turn_off")
    return async_mock_service(hass, "switch", "turn_on")


async def _alarm(hass: HomeAssistant, steps: list[dict[str, Any]], **more: Any):
    entry = await setup_alarm(hass, workflows={"home": steps}, **more)
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    return entry


@pytest.mark.parametrize("check", [valid_step, valid_after_step, valid_armed_step, valid_disarmed_step, valid_entry_step])
def test_every_list_keeps_the_mark_and_only_when_it_is_set(check) -> None:
    for step in (_on("a"), _group(_on("a")), {"type": "wait", "seconds": 1}):
        assert check({**step, "off": True})["off"] is True
        assert "off" not in check({**step, "off": False}) and "off" not in check(step)
        with pytest.raises(vol.Invalid):
            check({**step, "off": "ja"})
    assert check(_group(_on("a", off=True), _on("b")))["steps"][0]["off"] is True


def test_active_steps_keep_their_place() -> None:
    assert active_steps([_on("a", off=True), _on("b")]) == [OFF_STEP, _on("b")]
    assert active_steps([_group(_on("a", off=True), _on("b")), _group(_on("c", off=True))]) == [_group(_on("b")), OFF_STEP]
    for nothing in ([], None, "x", [_on("a", off=True)], [_group(_on("a"), off=True)], [_group(_on("a", off=True))]):
        assert active_steps(nothing) == []


async def test_a_deactivated_step_never_runs_and_the_others_do(hass: HomeAssistant, switched) -> None:
    entry = await _alarm(hass, [_on("a", off=True), _on("b"), _group(_on("c", off=True), _on("d")), _group(_on("e"), off=True), _on("f")])
    assert _switched(switched) == ["b", "d", "f"]
    record = entry.runtime_data.recorder.current
    assert [e["step"] for e in record["entries"] if e["kind"] == "step"] == ["action", "group", "action", "action"], "auf der Zeitachse steht nur, was lief"
    await call(hass, "alarm_disarm")


async def test_deactivated_steps_beside_the_alarm_never_run(hass: HomeAssistant, switched) -> None:
    await setup_alarm(hass, workflows_armed={"home": [_on("a", off=True), _on("b")]}, workflows_disarmed={"home": [_on("c", off=True), _on("d")]},
                      workflows_after={"home": [_on("e", off=True), _on("f")]}, workflows_entry={"home": [_on("g", off=True), _on("h")]},
                      workflows_report={"home": [_on("i", off=True)]}, workflows={"home": [_on("j")]}, entry_delay_home=20)
    await call(hass, "alarm_arm_home")
    await settle(hass)
    await open_sensor(hass, FRONT_DOOR)
    await open_sensor(hass, WINDOW)
    await settle(hass)
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert not set(_switched(switched)) & set("acegi")
    assert {"b", "d", "f", "j"} <= set(_switched(switched))


async def test_a_deactivated_step_stays_out_after_a_reload_in_the_alarm(hass: HomeAssistant, freezer, switched) -> None:
    """Deaktivieren mitten im Alarm verschiebt nichts: der Ablauf macht am selben Schritt weiter, keiner läuft doppelt oder fällt aus."""
    steps = [_on("a"), _on("b"), {"type": "wait", "seconds": 30}, _on("c"), _on("d")]
    entry = await _alarm(hass, steps)
    assert _switched(switched) == ["a", "b"]
    changed = [{**steps[0], "off": True}, steps[1], steps[2], {**steps[3], "off": True}, steps[4]]
    hass.config_entries.async_update_entry(entry, options={**entry.options, "workflows": {"home": changed}})
    await settle(hass)
    await advance(hass, freezer, 31)
    await settle(hass)
    assert _switched(switched) == ["a", "b", "d"]


async def test_the_standard_message_goes_out_when_the_message_step_is_deactivated(hass: HomeAssistant, hass_ws_client, switched) -> None:
    """Ein deaktivierter Push-Schritt zählt nicht als Alarmmeldung: sonst bliebe der Alarm still."""
    pushes = async_mock_service(hass, "notify", "handy")
    entry = await setup_alarm(hass, workflows={"home": [{"type": "notify", "title": "Eigene", "off": True}, _on("a")]})
    client = await hass_ws_client(hass)
    await client.send_json({"id": 1, "type": "alarmageddon/save_notify", "notify": {"alarm_targets": ["notify.handy"]}})
    assert (await client.receive_json())["success"]
    await settle(hass)
    assert not entry.runtime_data.workflow.has_notify("home")
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await settle(hass)
    assert [c for c in pushes if "Eigene" not in str(c.data)], "die Standardmeldung geht hinaus"
    assert not [c for c in pushes if "Eigene" in str(c.data)]


async def test_the_buttons_of_a_deactivated_message_do_not_count(hass: HomeAssistant, switched) -> None:
    """Ein Knopf wirkt nur, wenn die Alarmmeldung ihn anbietet: der deaktivierte Schritt bietet nichts an, es gelten die Knöpfe der Standardmeldung."""
    entry = await _alarm(hass, [{"type": "notify", "buttons": {"disarm": True}, "off": True}, _on("a")])
    notifier = entry.runtime_data.notifier
    notifier.cfg["disarm_action"] = False
    assert not notifier._button_allowed("disarm")
    await hass.config_entries.async_unload(entry.entry_id)


async def test_an_always_flow_without_active_steps_leaves_the_flow_of_the_mode(hass: HomeAssistant, switched) -> None:
    """"Immer aktiv" hat nur deaktivierte Schritte: wie ohne eigenen Ablauf läuft bei scharfer Anlage der des Modus (im Zweifel alarmieren)."""
    entry = await setup_alarm(hass, workflows={"home": [_on("a")], "always": [_on("b", off=True)]})
    ctl = entry.runtime_data.controller
    await call(hass, "alarm_arm_home")
    ctl.alarm_flows = ["always"]
    assert ctl.alarm_plan() == ["home"]


async def test_a_backup_keeps_deactivated_and_blinking_steps(hass: HomeAssistant, hass_ws_client, switched) -> None:
    """Ginge "off" beim Wiederherstellen verloren, liefe ein nur vorbereiteter Schritt im nächsten Alarm."""
    steps = [valid_step(step) for step in (
        _on("a", off=True), _group(_on("b", off=True), _on("c")),
        {"type": "action", "action": "light.turn_on", "target": ["light.flur"], "data": {"rgb_color": [255, 0, 0]}, "blink": {"every": 2, "seconds": 0}, "off": True})]
    entry = await setup_alarm(hass, workflows={"home": steps}, workflows_armed={"home": [valid_armed_step(_on("d", off=True))]})
    client = await hass_ws_client(hass)
    await client.send_json({"id": 1, "type": "alarmageddon/export"})
    data = (await client.receive_json())["result"]
    before = {key: entry.options[key] for key in ("workflows", "workflows_armed")}
    hass.config_entries.async_update_entry(entry, options={**entry.options, "workflows": {}, "workflows_armed": {}})
    await hass.async_block_till_done()
    await client.send_json({"id": 2, "type": "alarmageddon/import", "data": data})
    assert (await client.receive_json())["success"]
    await hass.async_block_till_done()
    assert {key: entry.options[key] for key in before} == before
    assert before["workflows"]["home"][0]["off"] is True and before["workflows"]["home"][2]["blink"] == {"every": 2, "seconds": 0}


async def test_the_selftest_ignores_deactivated_steps(hass: HomeAssistant, switched) -> None:
    from custom_components.alarmageddon.selftest import _workflow_steps

    options = {"workflows": {"home": [_on("a", off=True), _on("b"), _group(_on("c", off=True), _on("d")), _group(_on("e"), off=True)]}}
    assert [(p["step"], p.get("sub")) for _s, p in _workflow_steps(options, {"home"})] == [(2, None), (3, 2)]


# ----- Test mit Auswahl -----


async def _test(client, entry, number: int, **more: Any) -> dict[str, Any]:
    await client.send_json({"id": number, "type": f"{DOMAIN}/test_workflow", "entry_id": entry.entry_id, "trigger": "home", **more})
    return await client.receive_json()


async def test_only_the_selected_steps_run_and_nothing_is_saved(hass: HomeAssistant, hass_ws_client, switched) -> None:
    steps = [_on("a"), _on("b"), _group(_on("c"), _on("d"))]
    entry = await setup_alarm(hass, workflows={"home": steps})
    client = await hass_ws_client(hass)
    before = dict(entry.options)
    assert (await _test(client, entry, 1, steps=[steps[1], _group(_on("d"))]))["success"]
    await settle(hass)
    assert _switched(switched) == ["b", "d"]
    assert dict(entry.options) == before
    await entry.runtime_data.workflow.async_stop()
    switched.clear()
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await settle(hass)
    assert _switched(switched) == ["a", "b", "c", "d"], "ein echter Alarm läuft immer ganz"


async def test_a_real_alarm_during_a_selected_test_runs_every_step(hass: HomeAssistant, hass_ws_client, switched) -> None:
    steps = [_on("a"), _on("b")]
    entry = await setup_alarm(hass, workflows={"home": steps})
    client = await hass_ws_client(hass)
    await call(hass, "alarm_arm_home")
    assert (await _test(client, entry, 1, steps=[steps[1]]))["success"]
    await settle(hass)
    switched.clear()
    await open_sensor(hass, WINDOW)
    await settle(hass)
    assert _switched(switched) == ["a", "b"] and not entry.runtime_data.workflow.running["test"]


async def test_what_the_test_accepts(hass: HomeAssistant, hass_ws_client, switched) -> None:
    entry = await setup_alarm(hass, workflows={"home": [_on("a", off=True), _on("b")]})
    client = await hass_ws_client(hass)
    assert (await _test(client, entry, 1, steps=[]))["error"]["code"] == "invalid_format"
    assert (await _test(client, entry, 2, steps=[_on("a")], step=_on("b")))["error"]["code"] == "invalid_format"
    assert (await _test(client, entry, 3, steps=[{"type": "explode"}]))["error"]["code"] == "invalid_format"
    assert (await _test(client, entry, 4, steps=[_on("a", off=True)]))["error"]["code"] == "empty"
    assert not switched
    # Ein deaktivierter Schritt lässt sich einzeln testen (er wird ja vorbereitet), in einer Liste und im ganzen Ablauf läuft er nicht mit
    assert (await _test(client, entry, 5, step=_on("a", off=True)))["success"]
    await settle(hass)
    assert _switched(switched) == ["a"]
    switched.clear()
    assert (await _test(client, entry, 6))["success"]
    await settle(hass)
    assert _switched(switched) == ["b"]
