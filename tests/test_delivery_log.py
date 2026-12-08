"""
Protokoll der Empfangsprüfung (`delivery_log.py`, seit 1.102.0): beschädigte Einträge fallen weg, ein Fehler beim Schreiben hält nie eine Prüfung auf,
"Gemeinsame Daten zurücksetzen" löscht alles. Seit 1.183.1 (Quality Scale "test-coverage") eigene Tests für diese Wege.
"""

from __future__ import annotations

from typing import Any
from unittest.mock import patch

import pytest
from homeassistant.core import HomeAssistant

from custom_components.alarmageddon.delivery_log import DeliveryLog, _clean

NOW = 1_800_000_000.0
GOOD: dict[str, Any] = {"t": NOW, "g": "family", "m": "notify.mobile_app_a", "r": "ok", "s": 1, "b": "cycle"}


@pytest.mark.parametrize(
    "entry",
    [
        None,
        "text",
        ["t", NOW],
        {**GOOD, "t": 0},
        {**GOOD, "t": -5},
        {**GOOD, "t": True},
        {**GOOD, "t": "1800000000"},
        {**GOOD, "g": ""},
        {**GOOD, "m": 5},
        {**GOOD, "r": "maybe"},
        {**GOOD, "b": "manual"},
        {**GOOD, "s": 4},
        {**GOOD, "s": -1},
        {**GOOD, "s": True},
        {**GOOD, "s": 1.5},
    ],
    ids=repr,
)
def test_a_damaged_entry_is_dropped(entry: Any) -> None:
    """Jeder beschädigte Eintrag fällt weg, nie ein Fehler."""
    assert _clean(entry) is None


def test_a_good_entry_keeps_only_valid_extras() -> None:
    """Dauer und Stufen bleiben nur, wenn sie gültig sind; die Stufen höchstens drei, nur 1 bis 3."""
    assert _clean({**GOOD, "d": 12.7, "tr": [1, 2, 9, True, "3", 3, 2]}) == {**GOOD, "d": 12, "tr": [1, 2, 3]}
    assert _clean({**GOOD, "d": -1, "tr": "1,2"}) == GOOD
    assert _clean({**GOOD, "d": True}) == GOOD


async def test_loading_drops_damaged_entries(hass: HomeAssistant) -> None:
    """Ein beschädigter Eintrag in der Ablage fällt beim Laden weg, die übrigen bleiben; eine beschädigte Ablage gibt ein leeres Protokoll."""
    log = DeliveryLog(hass)
    with patch.object(log._store, "async_load", return_value={"entries": [GOOD, {"t": "x"}, 5, {**GOOD, "t": NOW + 1}]}):
        await log.async_load()
    assert [e["t"] for e in log.entries] == [NOW, NOW + 1]
    for stored in (None, [], {"entries": "x"}):
        with patch.object(log._store, "async_load", return_value=stored):
            await log.async_load()
        assert log.entries == []


async def test_an_invalid_check_is_not_recorded(hass: HomeAssistant) -> None:
    """Ein Aufruf mit ungültigen Werten schreibt nichts und wirft nie."""
    log = DeliveryLog(hass)
    log.record("family", "notify.mobile_app_a", "maybe", 1, "cycle", NOW)
    log.record("family", "notify.mobile_app_a", "ok", 7, "cycle", NOW)
    assert log.entries == []
    log.record("family", "notify.mobile_app_a", "ok", 1, "cycle", NOW, secs=3, tried=[1])
    assert log.entries == [{**GOOD, "d": 3, "tr": [1]}]


async def test_a_failing_store_never_stops_the_check(hass: HomeAssistant, caplog: pytest.LogCaptureFixture) -> None:
    """Scheitert das Schreiben, steht es im Log; die Prüfung läuft weiter (kein Fehler nach aussen), der Eintrag bleibt im Speicher."""
    log = DeliveryLog(hass)
    with patch.object(log._store, "async_delay_save", side_effect=RuntimeError("disk full")):
        log.record("family", "notify.mobile_app_a", "failed", 3, "test", NOW)
    assert "could not write its log" in caplog.text
    assert [e["r"] for e in log.entries] == ["failed"]


async def test_clear_removes_everything(hass: HomeAssistant) -> None:
    """"Gemeinsame Daten zurücksetzen" leert das Protokoll und löscht die Ablage."""
    log = DeliveryLog(hass)
    log.record("family", "notify.mobile_app_a", "ok", 1, "cycle", NOW)
    with patch.object(log._store, "async_remove") as remove:
        await log.async_clear()
    assert log.entries == []
    remove.assert_awaited_once()
