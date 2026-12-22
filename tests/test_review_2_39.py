"""
Code-Review 2026-12-22 (Stand 2.39.0): Rennen zwischen zwei Läufen und zwischen Neuladen und Alarm, jeder Fall zuerst gegen den alten Stand rot gesehen.

Zusagen, die hier gesichert sind:
- LOG-02: Eine eigene Empfängergruppe bekommt die Alarmmeldung auch, wenn der Alarm beim Neuladen der einzigen Anlage oder beim Start beginnt.
"""

from __future__ import annotations

import asyncio
from datetime import timedelta
from typing import Any

import pytest
from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.core import HomeAssistant, ServiceCall, State
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import async_mock_service, mock_restore_cache_with_extra_data

import custom_components.alarmageddon as integration
from custom_components.alarmageddon.settings import async_get_settings

from .conftest import ALARM, FRONT_DOOR, MOTION, WINDOW, setup_alarm
from .test_alarm import call, settle, state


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
