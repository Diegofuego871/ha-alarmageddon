"""Sprache im Panel wählen (2.42.0, Wunsch des Nutzers 2026-12-24): speichern, Meldungen, Attribut für die Karten, Backup, Zurücksetzen."""

from __future__ import annotations

import re
from pathlib import Path

import pytest
from homeassistant.core import HomeAssistant

from custom_components.alarmageddon.const import LANGUAGE_AUTO, LANGUAGES
from custom_components.alarmageddon.notify import TEXTS, language, text
from custom_components.alarmageddon.settings import async_get_settings, valid_language

from .conftest import setup_alarm
from .test_alarm import ALARM

PANEL = Path(__file__).parent.parent / "custom_components" / "alarmageddon" / "panel"


async def _save(hass: HomeAssistant, hass_ws_client, value: object) -> dict:
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "alarmageddon/save_display", "language": value})
    return await client.receive_json()


def test_the_same_languages_everywhere() -> None:
    """Auswahl im Panel, Meldungen und Prüfung des Servers kennen dieselben Sprachen."""
    names = re.search(r"LANG_NAMES = \{(.*?)\}", (PANEL / "strings.js").read_text(encoding="utf-8"))
    assert names
    assert set(re.findall(r"(\w+): \"", names[1])) == set(TEXTS) == set(LANGUAGES) - {LANGUAGE_AUTO}


@pytest.mark.parametrize("value", [None, "", "xx", "DE", "fr-FR", 1, ["de"], {"de": 1}, "de;color:red"])
def test_unknown_languages_are_automatic(value: object) -> None:
    assert valid_language(value) == LANGUAGE_AUTO


async def test_automatic_by_default(hass: HomeAssistant, hass_ws_client) -> None:
    hass.config.language = "fr-BE"
    await setup_alarm(hass)
    assert (await async_get_settings(hass)).language == LANGUAGE_AUTO
    assert language(hass) == "fr"
    assert "language" not in hass.states.get(ALARM).attributes


async def test_choice_applies_to_messages_and_cards_at_once(hass: HomeAssistant, hass_ws_client, hass_storage) -> None:
    """Die Wahl gilt sofort für die Meldungen und steht für die Karten an der Alarmanlage; die Anlage lädt dafür nicht neu."""
    hass.config.language = "de"
    entry = await setup_alarm(hass)
    controller = entry.runtime_data.controller
    answer = await _save(hass, hass_ws_client, "it")
    await hass.async_block_till_done()
    assert answer["result"]["display"]["language"] == "it"
    assert language(hass) == "it" and text(hass, "triggered_title", name="Haus") == TEXTS["it"]["triggered_title"].format(name="Haus")
    assert hass.states.get(ALARM).attributes["language"] == "it"
    assert entry.runtime_data.controller is controller
    assert hass_storage["alarmageddon.settings"]["data"]["language"] == "it"
    # Zurück auf "Automatisch": wieder wie Home Assistant, das Attribut fällt weg
    await _save(hass, hass_ws_client, LANGUAGE_AUTO)
    await hass.async_block_till_done()
    assert language(hass) == "de" and "language" not in hass.states.get(ALARM).attributes


async def test_unknown_choice_is_rejected(hass: HomeAssistant, hass_ws_client) -> None:
    await setup_alarm(hass)
    for value in ("xx", "", None, 5):
        assert (await _save(hass, hass_ws_client, value))["error"]["code"] == "invalid_format"
    assert (await async_get_settings(hass)).language == LANGUAGE_AUTO


async def test_a_broken_store_is_automatic(hass: HomeAssistant, hass_storage) -> None:
    hass_storage["alarmageddon.settings"] = {"version": 1, "minor_version": 1, "key": "alarmageddon.settings", "data": {"language": ["fr"]}}
    await setup_alarm(hass)
    assert (await async_get_settings(hass)).language == LANGUAGE_AUTO


async def test_language_is_part_of_the_backup(hass: HomeAssistant, hass_ws_client) -> None:
    """Teil des Backups; ein älteres ohne Sprache oder eines mit einer unbekannten lässt die Einstellung, wie sie ist."""
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    settings = await async_get_settings(hass)
    await settings.async_set_language("es")
    await client.send_json_auto_id({"type": "alarmageddon/export"})
    backup = (await client.receive_json())["result"]
    assert backup["settings"]["language"] == "es"
    await settings.async_set_language("ru")
    await client.send_json_auto_id({"type": "alarmageddon/import", "data": backup})
    assert (await client.receive_json())["success"]
    await hass.async_block_till_done()
    assert settings.language == "es"
    for foreign in ({}, {"language": "xx"}, {"language": ["ru"]}, {"language": None}):
        older = {**backup, "settings": {**{k: v for k, v in backup["settings"].items() if k != "language"}, **foreign}}
        await client.send_json_auto_id({"type": "alarmageddon/import", "data": older})
        assert (await client.receive_json())["success"], foreign
        await hass.async_block_till_done()
        assert settings.language == "es"


async def test_reset_of_shared_data_is_automatic_again(hass: HomeAssistant) -> None:
    await setup_alarm(hass)
    settings = await async_get_settings(hass)
    await settings.async_set_language("ru")
    await settings.async_reset_shared()
    await hass.async_block_till_done()
    assert settings.language == LANGUAGE_AUTO and "language" not in hass.states.get(ALARM).attributes
