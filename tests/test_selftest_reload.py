"""
2.40.0 (Review LOG-21): der Selbsttest, während eine Anlage neu lädt.

Das Panel prüft sofort nach dem Speichern, die Anlage lädt dabei neu. Bis 2.39.x galten ihre Befunde dann als behoben: der HealthCheck bekam "in
Ordnung", die Reparatur verschwand, und kurz danach kam dieselbe Meldung noch einmal. Zusagen:
- Die Befunde einer Anlage im Übergang bleiben, bis sie wieder prüfbar ist.
- Das Panel bekommt nach dem Speichern das Ergebnis mit den neuen Einstellungen: ein behobener Befund ist sofort weg.
- Eine deaktivierte oder nicht ladbare Anlage behält keine alten Befunde.
"""

from __future__ import annotations

import asyncio
from typing import Any

import pytest
from homeassistant.config_entries import ConfigEntry, ConfigEntryDisabler
from homeassistant.core import HomeAssistant
from homeassistant.helpers import issue_registry as ir
from pytest_homeassistant_custom_component.common import async_mock_service

from custom_components.alarmageddon import selftest as st
from custom_components.alarmageddon.const import DATA_HEALTHCHECK, DOMAIN

from .conftest import setup_alarm
from .test_selftest import SIREN, STEP_SIREN, codes, notify_settings, selftest, ws
from .test_shared_services import SlowStart

MISSING = ("entity_missing", SIREN)


async def _with_a_finding(hass: HomeAssistant) -> tuple[ConfigEntry, list[Any]]:
    """Zwei Anlagen; die Aktionen der zweiten nennen eine Sirene, die es nicht gibt. Der Befund ist gemeldet."""
    pushes = async_mock_service(hass, "notify", "tablet")
    async_mock_service(hass, "switch", "turn_on")
    await setup_alarm(hass, "Anbau")
    entry = await setup_alarm(hass, "Garage", workflows={"home": [STEP_SIREN]})
    await notify_settings(hass, maintenance_targets=["notify.tablet"])
    selftest(hass).async_run()
    await hass.async_block_till_done()
    assert MISSING in codes(hass) and len(pushes) == 1
    return entry, pushes


async def _reloading(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch, entry: ConfigEntry) -> tuple[SlowStart, asyncio.Task]:
    slow = SlowStart(monkeypatch, entry.entry_id)
    task = hass.async_create_task(hass.config_entries.async_reload(entry.entry_id))
    await slow.waiting.wait()
    return slow, task


async def test_a_finding_survives_a_check_during_the_reload_and_is_never_reported_twice(hass: HomeAssistant, monkeypatch) -> None:
    entry, pushes = await _with_a_finding(hass)
    listed = [i for i in selftest(hass).checked if i["id"] == SIREN]
    slow, reload = await _reloading(hass, monkeypatch, entry)
    selftest(hass).async_run()
    assert MISSING in codes(hass)
    assert hass.data[DATA_HEALTHCHECK].failing()  # nie "in Ordnung" an die HealthCheck-Dienste
    assert ir.async_get(hass).async_get_issue(DOMAIN, f"selftest_{entry.entry_id}") is not None
    assert [i for i in selftest(hass).checked if i["id"] == SIREN] == listed != []  # auch die Liste "Geprüft" nennt sie weiter, als Problem
    slow.go_on.set()
    assert await reload
    selftest(hass).async_run()
    await hass.async_block_till_done()
    assert MISSING in codes(hass) and len(pushes) == 1


async def test_a_finding_for_all_systems_survives_too(hass: HomeAssistant, monkeypatch) -> None:
    """"Anlage lädt nicht" gehört zu keiner Anlage; lädt sie neu, ist noch offen, ob es behoben ist."""
    entry, pushes = await _with_a_finding(hass)

    def broken(*_args: Any) -> None:
        raise RuntimeError("kaputt")

    with monkeypatch.context() as patched:
        patched.setattr("custom_components.alarmageddon.RoutineEngine.async_start", broken)
        assert not await hass.config_entries.async_reload(entry.entry_id)
    selftest(hass).async_run()
    await hass.async_block_till_done()
    failed = ("system_not_loaded", entry.entry_id)
    assert failed in codes(hass) and MISSING not in codes(hass) and len(pushes) == 2  # sie läuft nicht: ihre alten Befunde gelten nicht mehr
    slow, reload = await _reloading(hass, monkeypatch, entry)
    selftest(hass).async_run()
    assert failed in codes(hass)
    slow.go_on.set()
    assert await reload
    selftest(hass).async_run()
    assert failed not in codes(hass)


async def test_a_disabled_system_keeps_no_findings(hass: HomeAssistant) -> None:
    entry, _pushes = await _with_a_finding(hass)
    await hass.config_entries.async_set_disabled_by(entry.entry_id, ConfigEntryDisabler.USER)
    selftest(hass).async_run()
    assert MISSING not in codes(hass)
    assert ir.async_get(hass).async_get_issue(DOMAIN, f"selftest_{entry.entry_id}") is None


@pytest.mark.parametrize("single", [True, False])
async def test_the_check_after_saving_answers_with_the_new_settings(hass: HomeAssistant, hass_ws_client, monkeypatch, single: bool) -> None:
    """Der Nutzer behebt den Befund und speichert: die Antwort an das Panel wartet auf die Anlage, statt die alte Marke stehen zu lassen."""
    async_mock_service(hass, "switch", "turn_on")
    if not single:
        await setup_alarm(hass, "Anbau")
    entry = await setup_alarm(hass, "Garage", workflows={"home": [STEP_SIREN]})
    selftest(hass).async_run()
    assert MISSING in codes(hass)
    client = await hass_ws_client(hass)
    slow = SlowStart(monkeypatch, entry.entry_id)
    hass.config_entries.async_update_entry(entry, options={**entry.options, "workflows": {}})
    answer = hass.async_create_task(ws(client, type=f"{DOMAIN}/selftest_run"))
    await slow.waiting.wait()
    await asyncio.sleep(0.3)
    assert not answer.done()
    slow.go_on.set()
    result = await answer
    assert result["success"] and [p for p in result["result"]["selftest"]["problems"] if p["code"] == "entity_missing"] == []


async def test_the_check_after_saving_never_waits_forever(hass: HomeAssistant, hass_ws_client, monkeypatch) -> None:
    entry, _pushes = await _with_a_finding(hass)
    monkeypatch.setattr(st, "SETTLE_TIMEOUT", 0.2)
    client = await hass_ws_client(hass)
    slow, reload = await _reloading(hass, monkeypatch, entry)
    result = await asyncio.wait_for(ws(client, type=f"{DOMAIN}/selftest_run"), 5)
    assert [p["code"] for p in result["result"]["selftest"]["problems"]] == ["entity_missing"]  # noch nicht prüfbar: der Befund bleibt
    slow.go_on.set()
    assert await reload
