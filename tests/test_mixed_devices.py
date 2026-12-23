"""
"Gerät schalten" mit verschiedenen Gerätearten in einem Schritt (2.40.0, Review LOG-33).

Der Dienst homeassistant.turn_on überspringt Rollläden, Ventile und Schlösser still. Entscheid des Nutzers (2026-12-23): "Einschalten" öffnet Rollläden und
Ventile und verriegelt Schlösser, "Ausschalten" schliesst Rollläden und Ventile und lässt Schlösser, wie sie sind. Ein gemischter Schritt entriegelt nie ein
Schloss, auch nicht über "Rückgängig nach einer Zeit".
"""

from __future__ import annotations

import asyncio
from typing import Any

import pytest
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import async_mock_service

from custom_components.alarmageddon.schemas import split_mixed

from .conftest import WINDOW, setup_alarm
from .test_alarm import advance, call, open_sensor, settle

LIGHT, COVER, VALVE, LOCK, SWITCH = "light.flur", "cover.storen", "valve.wasser", "lock.haustuer", "switch.licht"
ALL = [LIGHT, COVER, VALVE, LOCK, SWITCH]
SERVICES = ("light.turn_on", "light.turn_off", "switch.turn_on", "switch.turn_off", "light.toggle", "cover.open_cover", "cover.close_cover", "cover.toggle",
            "valve.open_valve", "valve.close_valve", "lock.lock", "lock.unlock", "cover.set_cover_position")


async def _devices(hass: HomeAssistant) -> dict[str, list[ServiceCall]]:
    assert await async_setup_component(hass, "homeassistant", {})
    for entity, value in ((LIGHT, "off"), (COVER, "closed"), (VALVE, "closed"), (LOCK, "unlocked"), (SWITCH, "off")):
        hass.states.async_set(entity, value)
    return {name: async_mock_service(hass, *name.split(".")) for name in SERVICES}


def _done(calls: dict[str, list[ServiceCall]]) -> dict[str, list[str]]:
    return {name: sorted(e for c in items for e in ([c.data["entity_id"]] if isinstance(c.data["entity_id"], str) else c.data["entity_id"])) for name, items in calls.items() if items}


def _step(service: str, targets: list[str] | None = None, **more: Any) -> dict[str, Any]:
    return {"type": "action", "action": f"homeassistant.{service}", "target": list(targets or ALL), **more}


async def _alarm(hass: HomeAssistant, *steps: dict[str, Any], **more: Any):
    entry = await setup_alarm(hass, workflows={"home": list(steps)}, **more)
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await settle(hass)
    return entry


@pytest.mark.parametrize(("service", "expected"), [
    ("turn_on", {"light.turn_on": [LIGHT], "switch.turn_on": [SWITCH], "cover.open_cover": [COVER], "valve.open_valve": [VALVE], "lock.lock": [LOCK]}),
    ("turn_off", {"light.turn_off": [LIGHT], "switch.turn_off": [SWITCH], "cover.close_cover": [COVER], "valve.close_valve": [VALVE]}),
])
async def test_a_mixed_step_moves_every_kind_of_device(hass: HomeAssistant, service: str, expected: dict[str, list[str]]) -> None:
    calls = await _devices(hass)
    await _alarm(hass, _step(service))
    assert _done(calls) == expected


async def test_the_undo_of_a_mixed_step_never_unlocks(hass: HomeAssistant, freezer) -> None:
    calls = await _devices(hass)
    await _alarm(hass, _step("turn_on", undo_after=60))
    for items in calls.values():
        items.clear()
    await advance(hass, freezer, 61)
    assert _done(calls) == {"light.turn_off": [LIGHT], "switch.turn_off": [SWITCH], "cover.close_cover": [COVER], "valve.close_valve": [VALVE]}
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert not calls["lock.unlock"]


async def test_the_undo_when_disarming_moves_the_cover_back(hass: HomeAssistant) -> None:
    calls = await _devices(hass)
    await _alarm(hass, _step("turn_on", [LIGHT, COVER], restore=True))
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert _done(calls)["cover.close_cover"] == [COVER]


async def test_waiting_until_switched_back_covers_all_devices(hass: HomeAssistant, freezer) -> None:
    """ "Warten, bis zurückgeschaltet": alle Geräte schalten sofort, der nächste Schritt folgt nach der eingestellten Zeit."""
    calls = await _devices(hass)
    after = {"type": "action", "action": "cover.set_cover_position", "target": [COVER], "data": {"position": 50}}
    await _alarm(hass, _step("turn_on", [LIGHT, COVER], undo_after=30, wait=True, wait_undo=True), after)
    assert calls["light.turn_on"] and calls["cover.open_cover"], "keine Art wartet auf die andere"
    await advance(hass, freezer, 28)
    assert not calls["cover.set_cover_position"]
    await advance(hass, freezer, 3)
    await settle(hass)
    assert calls["light.turn_off"] and calls["cover.close_cover"] and len(calls["cover.set_cover_position"]) == 1


@pytest.mark.parametrize("problem", ["error", "hangs"])
async def test_a_failing_kind_never_stops_the_others(hass: HomeAssistant, problem: str) -> None:
    calls = await _devices(hass)

    async def bad(_call: ServiceCall) -> None:
        if problem == "error":
            raise RuntimeError("Licht antwortet nicht")
        await asyncio.Event().wait()

    hass.services.async_register("light", "turn_on", bad)
    entry = await _alarm(hass, _step("turn_on"))
    assert calls["cover.open_cover"] and calls["valve.open_valve"] and calls["lock.lock"]
    await entry.runtime_data.workflow.async_stop()


async def test_the_monitoring_moves_every_kind_of_device_too(hass: HomeAssistant) -> None:
    calls = await _devices(hass)
    entry = await setup_alarm(hass)
    await entry.runtime_data.monitor._step({"id": "r1", "name": "Regel"}, _step("turn_on"), "event", "", WINDOW)
    await settle(hass)
    assert _done(calls) == {"light.turn_on": [LIGHT], "switch.turn_on": [SWITCH], "cover.open_cover": [COVER], "valve.open_valve": [VALVE], "lock.lock": [LOCK]}


def test_only_mixed_steps_are_split() -> None:
    """Jeder andere Schritt bleibt genau, wie er ist; "Umschalten" kennen Rollläden und Ventile selbst."""
    for step in (_step("toggle"), _step("turn_on", [LIGHT, SWITCH]), {"type": "action", "action": "cover.open_cover", "target": [COVER]},
                 {"type": "action", "action": "lock.unlock", "target": [LOCK]}, {"type": "action", "action": "homeassistant.restart"}):
        assert split_mixed(step) == [step]
    assert split_mixed(_step("turn_off", [LOCK])) == []
