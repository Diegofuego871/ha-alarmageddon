"""1.102.0: Empfangsprüfung über WebSocket, Backup, Zurücksetzen und Aufräumen."""

from __future__ import annotations

import time
from typing import Any

from homeassistant.core import HomeAssistant

from custom_components.alarmageddon import backup
from custom_components.alarmageddon.const import DATA_DELIVERY, DOMAIN
from custom_components.alarmageddon.settings import async_get_settings

from .test_delivery import GROUP, PHONE, build, finish
from .test_reset_system import _reset
from .test_reset_system import _ws as ws

CFG = {"enabled": True, "rhythm": "weekly", "weekday": 2, "time": "08:30", "stages": [1, 3], "fail_after": {"value": 2, "unit": "hours"}, "repeat": {"enabled": True, "count": 5}, "every": {"value": 1, "unit": "days"}, "expert": False, "wait_after": {}, "again": {"enabled": False, "every": {"value": 1, "unit": "days"}}, "again2": {"enabled": False, "every": {"value": 1, "unit": "days"}}}


async def test_save_test_stop_and_history_over_the_websocket(hass: HomeAssistant, hass_ws_client) -> None:
    check, phone = await build(hass, enabled=False)
    client = await hass_ws_client(hass)
    saved = await ws(client, type=f"{DOMAIN}/save_delivery", service=GROUP, config=CFG)
    assert saved["success"], saved
    assert saved["result"]["config"] == CFG and check.config(GROUP) == CFG
    assert saved["result"]["status"]["next_run"]
    # Test nur bei eingeschalteter Prüfung und nur für bekannte Geräte
    assert (await ws(client, type=f"{DOMAIN}/test_delivery", service=GROUP, member="notify.mobile_app_nobody"))["error"]["code"] == "unknown_member"
    started = await ws(client, type=f"{DOMAIN}/test_delivery", service=GROUP, member=PHONE)
    assert started["success"], started
    assert (await ws(client, type=f"{DOMAIN}/test_delivery", service=GROUP))["error"]["code"] == "running"  # das Handy antwortet nicht: die Prüfung läuft noch
    assert (await ws(client, type=f"{DOMAIN}/stop_delivery", service=GROUP))["success"]
    await finish(hass, check)
    phone.answer["location"] = True
    assert (await ws(client, type=f"{DOMAIN}/test_delivery", service=GROUP, member=PHONE))["success"]
    await finish(hass, check)
    history = await ws(client, type=f"{DOMAIN}/delivery_history", service=GROUP, hours=24)
    assert history["success"] and history["result"]["calls_total"] == 1 and history["result"]["summary"]["ok"] == 1  # abgebrochene Prüfungen zählen nicht
    assert (await ws(client, type=f"{DOMAIN}/stop_delivery", service=GROUP))["success"]
    off = await ws(client, type=f"{DOMAIN}/save_delivery", service=GROUP, config={**CFG, "enabled": False})
    assert off["success"]
    assert (await ws(client, type=f"{DOMAIN}/test_delivery", service=GROUP))["error"]["code"] == "off"


async def test_unknown_groups_and_wrong_numbers_are_refused(hass: HomeAssistant, hass_ws_client) -> None:
    check, phone = await build(hass)
    client = await hass_ws_client(hass)
    assert (await ws(client, type=f"{DOMAIN}/save_delivery", service="notify.unbekannt", config=CFG))["error"]["code"] == "unknown_group"
    for bad in (
        {**CFG, "fail_after": {"value": 525601, "unit": "minutes"}},  # über 365 Tage und über dem Schema (seit 1.189.0)
        {**CFG, "fail_after": {"value": 0, "unit": "minutes"}},
        {**CFG, "fail_after": {"value": 366, "unit": "days"}},  # passt in das Schema, liegt aber über 365 Tagen
        {**CFG, "repeat": {"enabled": True, "count": 501}},
        {**CFG, "repeat": {"enabled": True, "count": 0}},
        {**CFG, "repeat": {"enabled": "yes", "count": 3}},
        {k: v for k, v in CFG.items() if k != "repeat"},  # fehlt
        {**CFG, "retry": None},  # die alte Form nimmt der Befehl nicht mehr an
        {**CFG, "stages": []},
        {**CFG, "rhythm": "daily"},
        {**CFG, "rhythm": "interval", "every": {"value": 30, "unit": "minutes"}, "bogus": 1},  # unbekannter Schlüssel
        {**CFG, "rhythm": "interval", "every": {"value": 0, "unit": "minutes"}},  # unter 1 Minute
        {**CFG, "rhythm": "interval", "every": {"value": 366, "unit": "days"}},  # über 365 Tage
        {**CFG, "rhythm": "interval", "every": {"value": 600000, "unit": "days"}},  # über dem Schema
        {**CFG, "rhythm": "interval", "every": {"value": 5, "unit": "seconds"}},
        {**CFG, "expert": "yes"},  # Expertenmodus (1.108.0)
        {**CFG, "expert": True, "wait_after": {"4": {"value": 5, "unit": "minutes"}}},  # nur Stufe 1 bis 3
        {**CFG, "expert": True, "wait_after": {"1": {"value": 0, "unit": "minutes"}}},
        {**CFG, "expert": True, "wait_after": {"1": {"value": 525601, "unit": "minutes"}}},  # über dem Schema
        {**CFG, "expert": True, "wait_after": {"1": {"value": 5, "unit": "seconds"}}},
        {**CFG, "expert": True, "wait_after": {"1": {"value": 14, "unit": "days"}, "2": {"value": 366, "unit": "days"}}},  # über 365 Tage
        {**CFG, "stages": [1, 3], "expert": True, "wait_after": {"3": {"value": 366, "unit": "days"}}},  # über 365 Tage, nur diese Zeit ist falsch (der Server nimmt sie nie still als Automatik)
        {**CFG, "stages": [1, 3], "expert": True, "wait_after": {"1": {"value": 3, "unit": "hours"}}},  # Stufe 3 begänne nach der Frist (2 Stunden)
        {**CFG, "stages": [1, 3], "expert": True, "wait_after": {"1": {"value": 30, "unit": "minutes"}, "3": {"value": 1, "unit": "hours"}}},  # 5 Wiederholungen à 90 Minuten reichen nicht
        # Stufe 1 erneut senden (2.14.0): Abstand unter 1 Stunde, über 365 Tage, so lang wie die Wartezeit, unbekannter Schlüssel
        {**CFG, "expert": True, "wait_after": {"1": {"value": 1, "unit": "hours"}}, "again": {"enabled": True, "every": {"value": 30, "unit": "minutes"}}},
        {**CFG, "expert": True, "fail_after": {"value": 365, "unit": "days"}, "wait_after": {"1": {"value": 14, "unit": "days"}}, "again": {"enabled": True, "every": {"value": 366, "unit": "days"}}},
        {**CFG, "expert": True, "wait_after": {"1": {"value": 1, "unit": "hours"}}, "again": {"enabled": True, "every": {"value": 1, "unit": "hours"}}},
        {**CFG, "expert": True, "again": {"enabled": True, "every": {"value": 1, "unit": "hours"}, "count": 3}},
        {**CFG, "stages": [1, 2], "expert": True, "again2": {"enabled": True, "every": {"value": 30, "unit": "minutes"}}},  # 2.15.0: Stufe 2 unter 1 Stunde
        {**CFG, "stages": [1, 2], "expert": True, "fail_after": {"value": 2, "unit": "hours"}, "wait_after": {"1": {"value": 1, "unit": "hours"}}, "repeat": {"enabled": False, "count": 3}, "again2": {"enabled": True, "every": {"value": 1, "unit": "hours"}}},  # Fenster 1 h
    ):
        result = await ws(client, type=f"{DOMAIN}/save_delivery", service=GROUP, config=bad)
        assert result["success"] is False, bad
    assert check.config(GROUP)["enabled"] is True and check.config(GROUP)["rhythm"] == "monthly"  # nichts davon wurde übernommen
    # Eigener Abstand: einmal in der Minute ist erlaubt und wird gespeichert (1.104.0)
    every = {**CFG, "rhythm": "interval", "every": {"value": 1, "unit": "minutes"}}
    saved = await ws(client, type=f"{DOMAIN}/save_delivery", service=GROUP, config=every)
    assert saved["success"] and saved["result"]["config"]["every"] == {"value": 1, "unit": "minutes"} and check.config(GROUP)["rhythm"] == "interval"
    assert (await ws(client, type=f"{DOMAIN}/save_delivery", service=GROUP, config=CFG))["success"]  # zurück auf den Rhythmus der übrigen Tests
    # Expertenmodus: eigene Wartezeiten werden gespeichert (1.108.0)
    expert = {**CFG, "expert": True, "wait_after": {"1": {"value": 10, "unit": "minutes"}, "3": {"value": 5, "unit": "minutes"}}}
    saved = await ws(client, type=f"{DOMAIN}/save_delivery", service=GROUP, config=expert)
    assert saved["success"] and saved["result"]["config"]["expert"] is True and saved["result"]["config"]["wait_after"] == expert["wait_after"]
    assert (await ws(client, type=f"{DOMAIN}/save_delivery", service=GROUP, config=CFG))["success"]
    # 0 = nie wiederholen ist erlaubt
    assert (await ws(client, type=f"{DOMAIN}/save_delivery", service=GROUP, config={**CFG, "repeat": {"enabled": False, "count": 1}}))["success"]


async def test_the_groups_list_carries_the_delivery_state_and_a_removed_group_takes_it_along(hass: HomeAssistant, hass_ws_client) -> None:
    check, phone = await build(hass)
    client = await hass_ws_client(hass)
    listing = await ws(client, type=f"{DOMAIN}/data")
    assert listing["success"], listing
    own = next(g for g in listing["result"]["recipient_groups"]["own"] if g["service"] == GROUP)
    assert own["delivery"]["config"]["enabled"] is True
    check.log.record(GROUP, PHONE, "ok", 1, "test", time.time(), 3.0, [1])
    removed = await ws(client, type=f"{DOMAIN}/remove_group", group_id="g_familie")
    assert removed["success"], removed
    assert GROUP not in check.settings.delivery and not check.log.entries


async def test_backup_carries_the_delivery_settings_and_restores_them(hass: HomeAssistant) -> None:
    check, phone = await build(hass)
    await check.async_set_config(GROUP, CFG)
    saved = await backup.async_create_backup(hass, None, "mit Prüfung")
    assert saved is not None
    settings = await async_get_settings(hass)
    await settings.async_set_delivery({})
    assert check.config(GROUP)["enabled"] is False
    full = backup.validate(await backup.async_get_backup(hass, saved["id"]), hass)
    assert full["delivery"][GROUP] == CFG
    await backup.async_restore(hass, full)
    assert check.config(GROUP) == CFG


async def test_a_broken_delivery_map_in_a_backup_falls_back_and_never_fails(hass: HomeAssistant) -> None:
    from custom_components.alarmageddon.delivery_schedule import valid_delivery_map

    assert valid_delivery_map("x") == {}
    cleaned = valid_delivery_map({"notify.a": 3, 5: {}, "kein_dienst": {}})
    assert list(cleaned) == ["notify.a"] and cleaned["notify.a"]["enabled"] is False  # Unbrauchbares wird zum Standard (aus), nie ein Fehler


async def test_reset_of_shared_data_removes_the_delivery_check(hass: HomeAssistant, hass_ws_client) -> None:
    check, phone = await build(hass)
    entry = hass.config_entries.async_entries(DOMAIN)[0]
    phone.answer["location"] = True
    check.async_run(GROUP)
    await finish(hass, check)
    assert check.log.entries
    client = await hass_ws_client(hass)
    assert (await _reset(client, entry, clear_shared=True))["success"]
    await hass.async_block_till_done()
    settings = await async_get_settings(hass)
    assert settings.delivery == {}
    assert hass.data.get(DATA_DELIVERY) is None or not hass.data[DATA_DELIVERY].log.entries


async def test_all_commands_need_an_admin(hass: HomeAssistant, hass_ws_client, hass_admin_user: Any) -> None:
    from homeassistant.auth.models import User

    check, phone = await build(hass)
    hass_admin_user.groups = []  # kein Administrator mehr
    client = await hass_ws_client(hass)
    for msg in (
        {"type": f"{DOMAIN}/save_delivery", "service": GROUP, "config": CFG},
        {"type": f"{DOMAIN}/test_delivery", "service": GROUP},
        {"type": f"{DOMAIN}/stop_delivery", "service": GROUP},
        {"type": f"{DOMAIN}/delivery_history", "service": GROUP, "hours": 24},
    ):
        result = await ws(client, **msg)
        assert result["success"] is False and result["error"]["code"] == "unauthorized", msg
    assert isinstance(hass_admin_user, User)


async def test_the_history_marks_notable_checks_and_a_test_counts_like_any_other_check(hass: HomeAssistant, hass_ws_client) -> None:
    """1.104.0 (Wunsch des Nutzers 2026-11-29): keine Reiter "Ereignisse"/"Alle Prüfungen" mehr; ein Test ist nie auffällig, nur weil er ein Test ist."""
    check, phone = await build(hass)
    now = time.time()
    check.log.record(GROUP, PHONE, "ok", 1, "test", now - 50, 1.0, [1])  # Test, Stufe 1: nicht auffällig
    check.log.record(GROUP, PHONE, "ok", 1, "cycle", now - 40, 1.0, [1])
    check.log.record(GROUP, PHONE, "ok", 2, "test", now - 30, 90.0, [1, 2])  # erst mit Stufe 2: auffällig
    check.log.record(GROUP, PHONE, "failed", 0, "cycle", now - 20, None, [1, 2, 3])  # ausgefallen: auffällig
    check.log.record(GROUP, PHONE, "na", 0, "cycle", now - 10, None, [])  # nicht prüfbar: nie auffällig
    client = await hass_ws_client(hass)
    result = (await ws(client, type=f"{DOMAIN}/delivery_history", service=GROUP, hours=24))["result"]
    assert result["calls_total"] == 5 and result["notable_total"] == 2
    assert "events" not in result and "events_total" not in result
