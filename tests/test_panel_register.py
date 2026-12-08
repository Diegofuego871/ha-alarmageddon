"""
Anmelden des Panels (`panel.py`): Anzeigenamen und Dashboard-Karten sind Zusatz, ein Fehler darin hält weder die Anlage noch das Panel auf; die Karten
werden nur einmal angemeldet. Seit 1.183.1 (Quality Scale "test-coverage"); in der aktuellen Testumgebung klappt das Anmelden der Karten, in der älteren
nicht, darum hier beide Wege ausdrücklich.
"""

from __future__ import annotations

from unittest.mock import patch

import pytest
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant

from custom_components.alarmageddon import panel
from custom_components.alarmageddon.const import DATA_CARDS, DATA_PANEL

from .conftest import setup_alarm


async def test_failing_display_names_never_stop_the_panel(hass: HomeAssistant, caplog: pytest.LogCaptureFixture) -> None:
    with patch.object(panel.display_names, "async_reconcile", side_effect=RuntimeError("broken")):
        entry = await setup_alarm(hass)
    assert entry.state is ConfigEntryState.LOADED
    assert hass.data.get(DATA_PANEL) is True
    assert "display names could not be aligned" in caplog.text


async def test_cards_are_registered_once_and_a_failure_stays_in_the_log(hass: HomeAssistant, caplog: pytest.LogCaptureFixture) -> None:
    await setup_alarm(hass)
    hass.data[DATA_CARDS] = True
    with patch.object(panel.frontend, "add_extra_js_url") as add:
        panel._register_cards(hass)
    add.assert_not_called()  # schon angemeldet: nie zweimal
    hass.data.pop(DATA_CARDS)
    with patch.object(panel.frontend, "add_extra_js_url", side_effect=RuntimeError("broken")):
        panel._register_cards(hass)
    assert "dashboard cards could not be registered" in caplog.text
    assert DATA_CARDS not in hass.data
    with patch.object(panel.frontend, "add_extra_js_url") as add:
        panel._register_cards(hass)
    add.assert_called_once_with(hass, panel.CARD_URL)
    assert hass.data[DATA_CARDS] is True
