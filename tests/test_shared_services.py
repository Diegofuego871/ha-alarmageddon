"""
Dienste, die es für alle Anlagen einmal gibt (Selbsttest, HealthCheck, Empfangsprüfung, Wartung, automatisches Backup, Empfängergruppen), beim
Entladen, Neuladen und bei einem gescheiterten Laden. 2.40.0.

Zusagen, die hier gesichert sind:
- LOG-73: Sie enden nie mit einer Anlage, während eine andere lädt; scheitert deren Laden danach, laufen sie nicht ohne Anlage weiter.
"""

from __future__ import annotations

import asyncio
from typing import Any

import pytest
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant

from custom_components.alarmageddon import DATA_CLEANUP
from custom_components.alarmageddon.const import DATA_AUTO_BACKUP, DATA_DELIVERY, DATA_HEALTHCHECK, DATA_MAINTENANCE, DATA_RECIPIENT_GROUPS, DATA_SELFTEST
from custom_components.alarmageddon.workflow import WorkflowRunner

from .conftest import setup_alarm
from .test_alarm import settle

SHARED = (DATA_SELFTEST, DATA_HEALTHCHECK, DATA_DELIVERY, DATA_MAINTENANCE, DATA_AUTO_BACKUP, DATA_RECIPIENT_GROUPS, DATA_CLEANUP)


class SlowStart:
    """Die Anlage bleibt im Laden stehen (ein gespeicherter Lauf wird zurückgestellt, die Geräte antworten langsam), bis `go_on` kommt."""

    def __init__(self, monkeypatch: pytest.MonkeyPatch, entry_id: str) -> None:
        self.waiting, self.go_on = asyncio.Event(), asyncio.Event()
        start = WorkflowRunner.async_start

        async def slow(runner: WorkflowRunner) -> None:
            await start(runner)
            if runner.entry.entry_id == entry_id:
                self.waiting.set()
                await self.go_on.wait()

        monkeypatch.setattr(WorkflowRunner, "async_start", slow)


def _all_run(hass: HomeAssistant) -> None:
    assert [key for key in SHARED if key not in hass.data] == []
    assert hass.data[DATA_SELFTEST].started and hass.data[DATA_HEALTHCHECK].started and hass.data[DATA_DELIVERY].started


@pytest.mark.parametrize("how", ["async_remove", "async_reload"])
async def test_the_shared_services_survive_an_alarm_system_that_ends_while_another_one_loads(hass: HomeAssistant, monkeypatch, how: str) -> None:
    first, second = await setup_alarm(hass, "Anbau"), await setup_alarm(hass, "Garage")
    before = {key: hass.data[key] for key in SHARED}
    slow = SlowStart(monkeypatch, second.entry_id)
    reload = hass.async_create_task(hass.config_entries.async_reload(second.entry_id))
    await slow.waiting.wait()
    await getattr(hass.config_entries, how)(first.entry_id)
    slow.go_on.set()
    assert await reload
    await settle(hass)
    _all_run(hass)
    assert all(hass.data[key] is before[key] for key in SHARED)  # dieselben, nie eine zweite Instanz neben einer verwaisten


async def test_the_shared_services_end_when_the_alarm_system_they_stayed_for_does_not_load(hass: HomeAssistant, monkeypatch) -> None:
    first, second = await setup_alarm(hass, "Anbau"), await setup_alarm(hass, "Garage")
    selftest, delivery = hass.data[DATA_SELFTEST], hass.data[DATA_DELIVERY]
    slow = SlowStart(monkeypatch, second.entry_id)

    def broken(*_args: Any) -> None:
        raise RuntimeError("kaputt")

    monkeypatch.setattr("custom_components.alarmageddon.RoutineEngine.async_start", broken)
    reload = hass.async_create_task(hass.config_entries.async_reload(second.entry_id))
    await slow.waiting.wait()
    assert await hass.config_entries.async_unload(first.entry_id)
    slow.go_on.set()
    assert not await reload
    assert second.state is ConfigEntryState.SETUP_ERROR
    assert [key for key in SHARED if key in hass.data] == [] and not selftest.started and not delivery.started
    # Danach lädt alles wieder wie gewohnt
    monkeypatch.undo()
    assert await hass.config_entries.async_reload(second.entry_id)
    await settle(hass)
    _all_run(hass)


async def test_an_alarm_system_that_does_not_load_never_ends_the_services_of_another_one(hass: HomeAssistant, monkeypatch) -> None:
    await setup_alarm(hass, "Anbau")
    second = await setup_alarm(hass, "Garage")

    def broken(*_args: Any) -> None:
        raise RuntimeError("kaputt")

    monkeypatch.setattr("custom_components.alarmageddon.RoutineEngine.async_start", broken)
    assert not await hass.config_entries.async_reload(second.entry_id)
    _all_run(hass)
