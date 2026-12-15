"""
Wiederherstellen eines Backups (2.17.4, Review 2026-12-14): WS-1 (eine inzwischen scharfe Anlage verliert nie ihren Modus) und WS-2 (ein
beschädigter Abschnitt der gemeinsamen Einstellungen leert nie Empfänger, Gruppen oder Dienste, er lehnt das Backup ab).
"""

from __future__ import annotations

import itertools
import json
from typing import Any

import pytest

from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import async_mock_service

from custom_components.alarmageddon.const import DATA_SETTINGS, DOMAIN
from custom_components.alarmageddon.settings import Settings

from .conftest import ALARM, setup_alarm
from .test_alarm import settle, state

_ids = itertools.count(5000)


async def ws(client, **msg: Any) -> dict[str, Any]:
    await client.send_json({"id": next(_ids), **msg})
    return await client.receive_json()


async def test_a_system_armed_while_restoring_keeps_its_mode(hass: HomeAssistant, hass_ws_client, monkeypatch) -> None:
    """Die Anlage wird "Nacht" scharf, während das Backup (Nacht aus) noch die Einstellungen schreibt: Nacht bleibt an, die Anlage scharf."""
    entry = await setup_alarm(hass, night_enabled=True)
    client = await hass_ws_client(hass)
    backup = (await ws(client, type=f"{DOMAIN}/export"))["result"]
    backup["systems"] = [{"title": "Haus", "options": {"night_enabled": False}}]
    original = Settings.async_set_notify

    async def arm_meanwhile(self, value):
        await hass.services.async_call("alarm_control_panel", "alarm_arm_night", {"entity_id": ALARM}, blocking=True)
        await original(self, value)

    monkeypatch.setattr(Settings, "async_set_notify", arm_meanwhile)
    result = await ws(client, type=f"{DOMAIN}/import", data=backup)
    await settle(hass)
    await hass.async_block_till_done()
    assert result["success"], result
    assert state(hass) == AlarmControlPanelState.ARMED_NIGHT
    assert entry.options.get("night_enabled") is True
    assert entry.runtime_data.controller.mode == "night"


async def test_a_disarmed_system_still_gets_the_modes_of_the_backup(hass: HomeAssistant, hass_ws_client) -> None:
    """Gegenprobe: ohne Scharfschalten dazwischen gilt das Backup wie bisher."""
    entry = await setup_alarm(hass, night_enabled=True)
    client = await hass_ws_client(hass)
    backup = (await ws(client, type=f"{DOMAIN}/export"))["result"]
    backup["systems"] = [{"title": "Haus", "options": {"night_enabled": False}}]
    result = await ws(client, type=f"{DOMAIN}/import", data=backup)
    await settle(hass)
    assert result["success"], result
    assert entry.options.get("night_enabled") is False


DAMAGED = [
    {"notify": "x"},
    {"notify": {"types": "x"}},
    {"notify": {"types": {"triggered": "x"}}},
    {"notify": {"types": {"triggered": {"targets": "x"}}}},
    {"notify": {"alarm_targets": "x"}},
    {"notify": {"maintenance_targets": 5}},
    {"recipient_groups": "x"},
    {"recipient_groups": [1]},
    {"healthchecks": "x"},
    {"healthchecks": ["x"]},
    {"presets": "x"},
    {"presets": {"door": "x"}},
    {"delivery": "x"},
    {"delivery": {"kaputt": {}}},
]


@pytest.mark.parametrize("damaged", DAMAGED, ids=lambda d: json.dumps(d)[:50])
async def test_damaged_shared_settings_reject_the_backup_and_keep_everything(hass: HomeAssistant, hass_ws_client, aioclient_mock, damaged: dict[str, Any]) -> None:
    """Bis 2.17.3 fielen beschädigte Abschnitte still auf die Grundeinstellung und leerten etwa die Empfänger der Alarmmeldung, auch in der Vorschau."""
    async_mock_service(hass, "notify", "handy")
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    assert (await ws(client, type=f"{DOMAIN}/save_notify", notify={"alarm_targets": ["notify.handy"], "maintenance_targets": ["notify.handy"]}))["success"]
    assert (await ws(client, type=f"{DOMAIN}/add_group", name="Familie", members=["notify.handy"]))["success"]
    aioclient_mock.get("https://hc.example/abc", status=200)
    assert (await ws(client, type=f"{DOMAIN}/healthcheck_save", name="Test", url="https://hc.example/abc", fail_suffix="/fail", interval=300))["success"]
    settings = hass.data[DATA_SETTINGS]
    backup = {"format": "alarmageddon", "version": 1, "systems": [], "settings": damaged}
    for dry_run in (True, False):
        result = await ws(client, type=f"{DOMAIN}/import", data=backup, dry_run=dry_run)
        await hass.async_block_till_done()
        assert not result["success"] and result["error"]["code"] == "invalid_backup", (dry_run, result)
    assert settings.notify["alarm_targets"] == ["notify.handy"]
    assert settings.notify["maintenance_targets"] == ["notify.handy"]
    assert [g["name"] for g in settings.recipient_groups] == ["Familie"]
    assert len(settings.healthchecks) == 1


async def test_older_forms_of_the_shared_settings_still_come_back(hass: HomeAssistant, hass_ws_client) -> None:
    """Gegenprobe: ältere Formen, die nur die Prüfung umstellt (Meldungen bis 0.8.0, Abstände in Stunden, HealthCheck ohne Namen), bleiben gültig."""
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    shared = {
        "notify": {"events": {"triggered": True}, "critical": True, "volume": 0.5, "selftest_hours": 6, "alarm_targets": ["notify.handy"]},
        "healthchecks": [{"id": "abc123", "url": "https://hc.example/abc", "interval": 300, "alarm_suffix": "/alarm"}],
        "recipient_groups": [{"id": "g1", "name": "Familie", "members": ["notify.handy", "kaputt"]}],
        "presets": {"door": ["bypass"]},
        "delivery": {},
    }
    backup = {"format": "alarmageddon", "version": 1, "systems": [], "settings": shared}
    result = await ws(client, type=f"{DOMAIN}/import", data=backup)
    await hass.async_block_till_done()
    assert result["success"], result
    settings = hass.data[DATA_SETTINGS]
    assert settings.notify["alarm_targets"] == ["notify.handy"]
    assert settings.notify["selftest_minutes"] == 360
    assert [h["name"] for h in settings.healthchecks] == ["hc.example"]
