"""
Randfälle des Selbsttests (`selftest.py`): ein Teil, der scheitert, hält die übrigen nie auf; Empfänger je Modus und der Abschlussmeldung werden geprüft;
ein beschädigter Befund in der Ablage fällt weg. Seit 1.183.1 (Quality Scale "test-coverage") eigene Tests für diese Wege; das Verhalten ist unverändert.
"""

from __future__ import annotations

from datetime import datetime, timezone
from types import SimpleNamespace
from typing import Any
from unittest.mock import patch

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from pytest_homeassistant_custom_component.common import async_mock_service

from custom_components.alarmageddon import selftest as st
from custom_components.alarmageddon.const import DATA_DELIVERY, SIGNAL_SELFTEST

from .conftest import setup_alarm
from .test_selftest import STEP_SIREN, codes, find, notify_settings, selftest

NOW = datetime(2026, 12, 8, 10, 0, tzinfo=timezone.utc)


async def _system_with_findings(hass: HomeAssistant) -> None:
    """Eine Anlage mit einem Befund der Anlage (Sirene fehlt) und einem gemeinsamen (Empfänger fehlt)."""
    await setup_alarm(hass, workflows={"home": [STEP_SIREN]})
    await notify_settings(hass, maintenance_targets=["notify.weg"])


@pytest.mark.parametrize(
    ("part", "message", "left"),
    [
        ("check_entry", "could not check this alarm system", ("recipient_missing", "notify.weg")),
        ("check_global", "could not check the notification settings", ("entity_missing", "switch.sirene")),
        ("check_delivery", "could not read the delivery check", ("entity_missing", "switch.sirene")),
    ],
)
async def test_a_failing_part_never_stops_the_others(hass: HomeAssistant, caplog: pytest.LogCaptureFixture, part: str, message: str, left: tuple[str, str]) -> None:
    """Scheitert ein Teil der Prüfung, steht es im Log; die Befunde der übrigen Teile bleiben."""
    await _system_with_findings(hass)
    with patch.object(st, part, side_effect=RuntimeError("broken")):
        selftest(hass).async_run()
    assert message in caplog.text
    assert left in codes(hass)


async def test_failing_repairs_never_stop_the_result(hass: HomeAssistant, caplog: pytest.LogCaptureFixture) -> None:
    """Scheitern die Reparaturen von Home Assistant, stehen die Befunde trotzdem fest und Panel und Entitäten erfahren davon."""
    await _system_with_findings(hass)
    told: list[bool] = []
    async_dispatcher_connect(hass, SIGNAL_SELFTEST, lambda *a: told.append(True))
    with patch.object(st.SelfTest, "_update_issues", side_effect=RuntimeError("broken")):
        selftest(hass).async_run()
    assert "could not update the repair issues" in caplog.text
    assert ("entity_missing", "switch.sirene") in codes(hass)
    await hass.async_block_till_done()  # der Zuhörer ist kein @callback und läuft erst danach
    assert told


async def test_reading_the_state_never_fails(hass: HomeAssistant, caplog: pytest.LogCaptureFixture) -> None:
    """Lässt sich der Zustand der Anlagen nicht lesen, gilt "nicht scharf" (der längere Abstand), nie ein Fehler."""
    with patch.object(hass.config_entries, "async_entries", side_effect=RuntimeError("broken")):
        assert st.any_armed(hass) is False
    assert "could not read the state of the alarm systems" in caplog.text


async def test_missing_recipients_per_mode_are_found(hass: HomeAssistant) -> None:
    """Eigene Empfänger je Modus, die es nicht gibt, sind ein Befund mit dem Modus; ohne "pro Modus" zählen sie nicht."""
    async_mock_service(hass, "notify", "handy")
    await setup_alarm(hass)
    modes = {"away": {"armed": {"targets": ["notify.weg", "notify.handy"]}}}
    await notify_settings(hass, per_mode=False, modes=modes)
    selftest(hass).async_run()
    assert ("recipient_missing", "notify.weg") not in codes(hass)
    await notify_settings(hass, per_mode=True, modes=modes)
    selftest(hass).async_run()
    assert codes(hass) == {("recipient_missing", "notify.weg")}
    assert find(hass, "recipient_missing", "notify.weg")["places"] == [{"area": "notify", "type": "armed", "mode": "away"}]


async def test_missing_recipients_of_the_closing_message_are_found(hass: HomeAssistant) -> None:
    """Eigene Empfänger der Abschlussmeldung "Alarm endet" werden geprüft, nur wenn sie hinausgeht und der Modus aktiv ist."""
    await setup_alarm(hass, workflow_end={
        "home": {"notify": {"enabled": True, "targets": ["notify.weg"]}},
        "away": {"notify": {"enabled": True, "targets": ["notify.auch_weg"]}, "send": False},
        "night": {"notify": {"enabled": True, "targets": ["notify.nacht_weg"]}},
    })
    selftest(hass).async_run()
    assert codes(hass) == {("recipient_missing", "notify.weg")}
    assert find(hass, "recipient_missing", "notify.weg")["places"] == [{"area": "end", "trigger": "home"}]


async def test_delivery_check_findings_are_read_only(hass: HomeAssistant) -> None:
    """Ohne Empfangsprüfung keine Befunde; eine überfällige Prüfung ist ein Befund der Gruppe (gelesen wird nur der Stand)."""
    assert st.check_delivery(hass, NOW) == []
    hass.data[DATA_DELIVERY] = SimpleNamespace(
        problems=lambda: [],
        overdue=lambda now: [{"group": "notify.familie", "name": "Familie", "own": False}],
    )
    found = st.check_delivery(hass, NOW)
    assert [(p["code"], p["subject"]) for p in found] == [("delivery_overdue", "notify.familie")]
    assert found[0]["places"] == [{"area": "recipient_group", "id": "", "name": "Familie"}]


def _stored(**changes: Any) -> dict[str, Any]:
    value: dict[str, Any] = {"code": "step_failed", "entry_id": "e1", "subject": "switch.turn_on", "first": "2026-12-08T09:00:00+00:00"}
    value.update(changes)
    return value


def test_a_damaged_stored_problem_is_dropped() -> None:
    """Ein Laufzeitbefund ohne gültigen ersten Zeitpunkt fällt weg; von den Empfängern bleiben nur Texte."""
    key = st._key("e1", "step_failed", "switch.turn_on")
    assert st._clean_problem(key, _stored(first="gestern"), "runtime") is None
    assert st._clean_problem(key, _stored(first=None), "runtime") is None
    kept = st._clean_problem(key, _stored(targets=["notify.a", 5, None, "notify.b"]), "runtime")
    assert kept is not None and kept["targets"] == ["notify.a", "notify.b"]
