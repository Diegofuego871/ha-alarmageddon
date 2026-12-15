"""
1.100.0: Empfängergruppen (Wunsch des Nutzers 2026-11-29): eigene Dienste notify.<name>, die an mehrere Benachrichtigungsdienste weitergeben.

Zusagen: ein Mitglied, das fehlt, scheitert oder hängt, hält die übrigen nie auf; Titel, Nachricht und `data` gehen unverändert weiter; nie eine
Schleife; nie ein fremder Dienst überschrieben; die Gruppen überstehen Neuladen und stehen im Backup.
"""

from __future__ import annotations

import asyncio
import itertools
from typing import Any
from unittest.mock import patch

import pytest
import voluptuous as vol
from homeassistant.core import HomeAssistant, ServiceCall

from custom_components.alarmageddon import recipient_groups as rg
from custom_components.alarmageddon.backup import validate
from custom_components.alarmageddon.const import DATA_RECIPIENT_GROUPS, DOMAIN

from .conftest import setup_alarm

_ids = itertools.count(1)


async def ws(client, **msg: Any) -> dict[str, Any]:
    await client.send_json({"id": next(_ids), **msg})
    return await client.receive_json()


def _phones(hass: HomeAssistant, *names: str) -> dict[str, list[ServiceCall]]:
    """Benachrichtigungsdienste (wie die Companion App), die jeden Aufruf aufzeichnen."""
    calls: dict[str, list[ServiceCall]] = {n: [] for n in names}
    for name in names:
        async def handler(call: ServiceCall, _n: str = name) -> None:
            calls[_n].append(call)

        hass.services.async_register("notify", name, handler)
    return calls


async def _setup(hass: HomeAssistant, hass_ws_client, *phones: str):
    entry = await setup_alarm(hass)
    calls = _phones(hass, *phones)
    return entry, await hass_ws_client(hass), calls


async def _add(client, name: str, members: list[str]) -> dict[str, Any]:
    return await ws(client, type=f"{DOMAIN}/add_group", name=name, members=members)


async def test_group_forwards_message_title_and_data_unchanged(hass: HomeAssistant, hass_ws_client) -> None:
    entry, client, calls = await _setup(hass, hass_ws_client, "mobile_app_anna", "mobile_app_bert")
    result = await _add(client, "Familie", ["notify.mobile_app_anna", "notify.mobile_app_bert"])
    assert result["success"], result
    assert result["result"]["service"] == "notify.familie" and hass.services.has_service("notify", "familie")
    data = {"push": {"sound": {"critical": 1, "volume": 0.8}}, "actions": [{"action": "ACK", "title": "Quittieren"}]}
    await hass.services.async_call("notify", "familie", {"message": "Alarm", "title": "Haus", "data": data}, blocking=True)
    for name in ("mobile_app_anna", "mobile_app_bert"):
        assert len(calls[name]) == 1
        assert dict(calls[name][0].data) == {"message": "Alarm", "title": "Haus", "data": data}


async def test_a_failing_hanging_or_missing_member_never_stops_the_others(hass: HomeAssistant, hass_ws_client) -> None:
    entry, client, calls = await _setup(hass, hass_ws_client, "mobile_app_anna", "mobile_app_weg")

    async def broken(call: ServiceCall) -> None:
        raise RuntimeError("kaputt")

    async def hang(call: ServiceCall) -> None:
        await asyncio.sleep(3600)

    hass.services.async_register("notify", "mobile_app_kaputt", broken)
    hass.services.async_register("notify", "mobile_app_haengt", hang)
    result = await _add(client, "Alle", ["notify.mobile_app_kaputt", "notify.mobile_app_haengt", "notify.mobile_app_weg", "notify.mobile_app_anna"])
    assert result["success"], result
    hass.services.async_remove("notify", "mobile_app_weg")  # das Handy ist jetzt nicht mehr da
    with patch.object(rg, "GROUP_SEND_TIMEOUT", 0.2):
        await asyncio.wait_for(hass.services.async_call("notify", "alle", {"message": "Alarm"}, blocking=True), 5)
    assert len(calls["mobile_app_anna"]) == 1


async def test_name_collisions_are_rejected_and_nothing_foreign_is_overwritten(hass: HomeAssistant, hass_ws_client) -> None:
    entry, client, calls = await _setup(hass, hass_ws_client, "mobile_app_anna")
    # Ein Dienst, den es schon gibt (auch der einer anderen Integration), und die Dienste, die kein Empfänger sind
    for name in ("mobile_app_anna", "Mobile App Anna", "notify", "send_message", "persistent_notification"):
        result = await _add(client, name, [])
        assert result["success"] is False and result["error"]["code"] == "name_taken", name
    # Gleicher Dienstname in anderer Schreibweise: die zweite Gruppe wird abgelehnt
    assert (await _add(client, "Familie", []))["success"]
    for name in ("familie", "FAMILIE", "  Familie "):
        result = await _add(client, name, [])
        assert result["success"] is False and result["error"]["code"] == "name_taken", name
    assert (await ws(client, type=f"{DOMAIN}/add_group", name="   ", members=[]))["error"]["code"] == "name_required"
    assert (await ws(client, type=f"{DOMAIN}/add_group", name="!!!", members=[]))["error"]["code"] == "name_required"
    assert len(calls["mobile_app_anna"]) == 0


async def test_members_must_exist_and_cannot_be_groups(hass: HomeAssistant, hass_ws_client) -> None:
    entry, client, calls = await _setup(hass, hass_ws_client, "mobile_app_anna")
    assert (await _add(client, "Eltern", ["notify.mobile_app_anna"]))["success"]
    cases = (
        (["notify.gibt_es_nicht"], "unknown_member"),
        (["mobile_app_anna"], "invalid_member"),
        (["light.kueche"], "invalid_member"),
        (["notify."], "invalid_member"),
        (["notify.send_message"], "invalid_member"),
        (["notify.eltern"], "group_member"),  # eine Gruppe von Alarmageddon in einer Gruppe: nie
    )
    for members, error in cases:
        result = await _add(client, "Neu", members)
        assert result["success"] is False and result["error"]["code"] == error, members
    # Ein Name, der ein vorhandener Dienst ist, kann auch kein Mitglied-Dienstname sein; Doppelte werden zusammengefasst
    ok = await _add(client, "Zwei", ["notify.mobile_app_anna", "notify.mobile_app_anna"])
    assert ok["success"]
    data = (await ws(client, type=f"{DOMAIN}/data"))["result"]["recipient_groups"]
    assert [g["members"] for g in data["own"] if g["name"] == "Zwei"] == [["notify.mobile_app_anna"]]


async def test_update_and_remove(hass: HomeAssistant, hass_ws_client) -> None:
    entry, client, calls = await _setup(hass, hass_ws_client, "mobile_app_anna", "mobile_app_bert")
    created = await _add(client, "Familie", ["notify.mobile_app_anna"])
    gid = created["result"]["id"]
    # Mitglieder ändern; der Name und damit der Dienst bleiben
    result = await ws(client, type=f"{DOMAIN}/update_group", group_id=gid, members=["notify.mobile_app_bert"])
    assert result["success"], result
    await hass.services.async_call("notify", "familie", {"message": "x"}, blocking=True)
    assert len(calls["mobile_app_anna"]) == 0 and len(calls["mobile_app_bert"]) == 1
    # Ein Handy, das gerade fehlt, bleibt Mitglied (ein Speichern darf es nicht still entfernen); ein neues, das es nicht gibt, nicht
    hass.services.async_remove("notify", "mobile_app_bert")
    assert (await ws(client, type=f"{DOMAIN}/update_group", group_id=gid, members=["notify.mobile_app_bert"]))["success"]
    assert (await ws(client, type=f"{DOMAIN}/update_group", group_id=gid, members=["notify.mobile_app_bert", "notify.nie"]))["error"]["code"] == "unknown_member"
    assert (await ws(client, type=f"{DOMAIN}/update_group", group_id="nein", members=[]))["error"]["code"] == "not_found"
    # Entfernen: der Dienst verschwindet
    assert (await ws(client, type=f"{DOMAIN}/remove_group", group_id="nein"))["error"]["code"] == "not_found"
    assert (await ws(client, type=f"{DOMAIN}/remove_group", group_id=gid))["success"]
    assert not hass.services.has_service("notify", "familie")
    assert (await ws(client, type=f"{DOMAIN}/data"))["result"]["recipient_groups"]["own"] == []


async def test_a_call_that_comes_back_to_the_group_is_stopped(hass: HomeAssistant, hass_ws_client) -> None:
    entry, client, calls = await _setup(hass, hass_ws_client, "mobile_app_anna")
    seen = []

    async def echo(call: ServiceCall) -> None:
        # Ein fremder Dienst (zum Beispiel eine YAML-Gruppe), der wieder die Gruppe aufruft
        seen.append(1)
        if len(seen) < 20:
            await hass.services.async_call("notify", "familie", {"message": "nochmal"}, blocking=True)

    hass.services.async_register("notify", "schleife", echo)
    assert (await _add(client, "Familie", ["notify.schleife", "notify.mobile_app_anna"]))["success"]
    await asyncio.wait_for(hass.services.async_call("notify", "familie", {"message": "x"}, blocking=True), 5)
    assert len(seen) == 1 and len(calls["mobile_app_anna"]) == 1


async def test_groups_survive_a_reload_and_a_taken_name_is_skipped(hass: HomeAssistant, hass_ws_client) -> None:
    entry, client, calls = await _setup(hass, hass_ws_client, "mobile_app_anna")
    assert (await _add(client, "Familie", ["notify.mobile_app_anna"]))["success"]
    assert (await _add(client, "Gaeste", ["notify.mobile_app_anna"]))["success"]
    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()
    assert not hass.services.has_service("notify", "familie") and not hass.services.has_service("notify", "gaeste")
    # Zwischen Entladen und Laden hat jemand anderes einen Dienst mit dem Namen einer Gruppe angemeldet: er bleibt, die Gruppe wartet
    async def foreign(call: ServiceCall) -> None:
        calls.setdefault("fremd", []).append(call)

    hass.services.async_register("notify", "gaeste", foreign)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert hass.services.has_service("notify", "familie")
    await hass.services.async_call("notify", "gaeste", {"message": "x"}, blocking=True)
    assert len(calls["fremd"]) == 1 and len(calls["mobile_app_anna"]) == 0
    data = (await ws(await hass_ws_client(hass), type=f"{DOMAIN}/data"))["result"]["recipient_groups"]["own"]
    assert {g["name"]: g["registered"] for g in data} == {"Familie": True, "Gaeste": False}


async def test_groups_are_in_the_backup_and_come_back(hass: HomeAssistant, hass_ws_client) -> None:
    entry, client, calls = await _setup(hass, hass_ws_client, "mobile_app_anna")
    assert (await _add(client, "Familie", ["notify.mobile_app_anna"]))["success"]
    exported = (await ws(client, type=f"{DOMAIN}/export"))["result"]
    assert [g["name"] for g in exported["settings"]["recipient_groups"]] == ["Familie"]
    # Gruppen entfernen, Backup zurückspielen: sie sind wieder da, der Dienst auch
    gid = exported["settings"]["recipient_groups"][0]["id"]
    assert (await ws(client, type=f"{DOMAIN}/remove_group", group_id=gid))["success"]
    assert not hass.services.has_service("notify", "familie")
    result = await ws(client, type=f"{DOMAIN}/import", data=exported)
    assert result["success"], result
    await hass.async_block_till_done()
    assert hass.services.has_service("notify", "familie")
    assert [g["name"] for g in hass.data[DATA_RECIPIENT_GROUPS].groups] == ["Familie"]
    # Ein beschädigter Eintrag lehnt das Backup ab (seit 2.17.4, Review WS-2: bis 2.17.3 fiel er still weg, und die vorhandenen Gruppen wurden
    # durch den Rest ersetzt); ungültige Mitglieder einer gültigen Gruppe fallen weiter weg. Ältere Backups ohne Gruppen lassen die vorhandenen stehen
    bad = {**exported, "settings": {**exported["settings"], "recipient_groups": [{"id": 5}, "x", {"id": "a", "name": "", "members": []}, {"id": "b", "name": "Gut", "members": ["notify.mobile_app_anna", "kaputt", 7]}]}}
    with pytest.raises(vol.Invalid, match="invalid_backup"):
        validate(bad, hass)
    good = {**exported, "settings": {**exported["settings"], "recipient_groups": [{"id": "b", "name": "Gut", "members": ["notify.mobile_app_anna", "kaputt", 7]}]}}
    assert validate(good, hass)["recipient_groups"] == [{"id": "b", "name": "Gut", "members": ["notify.mobile_app_anna"]}]
    old = {**exported, "settings": {k: v for k, v in exported["settings"].items() if k != "recipient_groups"}}
    assert validate(old, hass)["recipient_groups"] is None
    assert (await ws(client, type=f"{DOMAIN}/import", data=old))["success"]
    await hass.async_block_till_done()
    assert [g["name"] for g in hass.data[DATA_RECIPIENT_GROUPS].groups] == ["Familie"]


def test_valid_recipient_groups_drops_garbage() -> None:
    assert rg.valid_recipient_groups("x") == [] and rg.valid_recipient_groups(None) == []
    items = [
        {"id": "a", "name": "  Familie   Nord ", "members": ["notify.mobile_app_a", "notify.mobile_app_a", "notify.familie_nord", "notify.send_message", 3, "light.x"]},
        {"id": "a", "name": "Doppelte Kennung", "members": []},
        {"id": "b", "name": "familie nord", "members": []},  # gleicher Dienstname
        {"id": "c", "name": "x" * 200, "members": ["notify.m%d" % i for i in range(50)]},
        {"id": "d", "name": "notify", "members": []},  # reservierter Dienstname
        {"name": "ohne Kennung"},
        "kein Wörterbuch",
    ]
    out = rg.valid_recipient_groups(items)
    assert [g["id"] for g in out] == ["a", "c"]
    assert out[0] == {"id": "a", "name": "Familie Nord", "members": ["notify.mobile_app_a"]}
    assert len(out[1]["name"]) == 40 and len(out[1]["members"]) == 20
    assert len(rg.valid_recipient_groups([{"id": str(i), "name": f"G{i}", "members": []} for i in range(100)])) == 20


async def test_groups_of_home_assistant_are_listed_read_only_and_failures_never_break_the_data(hass: HomeAssistant, hass_ws_client) -> None:
    entry, client, calls = await _setup(hass, hass_ws_client, "mobile_app_anna")
    from homeassistant.components.notify import legacy

    class Fake:
        _service_name = "alle_handys"
        entities = [{"action": "mobile_app_anna"}, {"action": "mobile_app_bert", "data": {"a": 1}}, "kaputt"]

    hass.data.setdefault(legacy.NOTIFY_SERVICES, {})["group"] = [Fake()]
    data = (await ws(client, type=f"{DOMAIN}/data"))["result"]["recipient_groups"]
    assert [{k: g[k] for k in ("name", "service", "members", "used")} for g in data["ha"]] == [
        {"name": "alle_handys", "service": "notify.alle_handys", "members": ["notify.mobile_app_anna", "notify.mobile_app_bert"], "used": False}
    ]
    assert data["ha"][0]["delivery"]["config"]["enabled"] is False  # die Prüfung ist standardmässig aus (1.102.0)
    # Eine Änderung der internen Schnittstelle: die Liste bleibt leer, die Übersicht läuft weiter
    hass.data[legacy.NOTIFY_SERVICES]["group"] = 5
    result = await ws(client, type=f"{DOMAIN}/data")
    assert result["success"] and result["result"]["recipient_groups"]["ha"] == []


async def test_reset_of_shared_data_removes_the_groups(hass: HomeAssistant, hass_ws_client) -> None:
    entry, client, calls = await _setup(hass, hass_ws_client, "mobile_app_anna")
    assert (await _add(client, "Familie", ["notify.mobile_app_anna"]))["success"]
    settings = hass.data[DATA_RECIPIENT_GROUPS].settings
    await settings.async_reset_shared()
    assert settings.recipient_groups == []


async def test_the_group_service_needs_a_message(hass: HomeAssistant, hass_ws_client) -> None:
    entry, client, calls = await _setup(hass, hass_ws_client, "mobile_app_anna")
    assert (await _add(client, "Familie", ["notify.mobile_app_anna"]))["success"]
    with pytest.raises(vol.Invalid):
        await hass.services.async_call("notify", "familie", {"title": "ohne Nachricht"}, blocking=True)
    assert calls["mobile_app_anna"] == []


async def test_preview_shows_the_service_or_why_not(hass: HomeAssistant, hass_ws_client) -> None:
    entry, client, calls = await _setup(hass, hass_ws_client, "mobile_app_anna")
    assert (await _add(client, "Familie", []))["success"]

    async def preview(name: str) -> dict[str, Any]:
        return (await ws(client, type=f"{DOMAIN}/preview_group", name=name))["result"]

    assert await preview("Gäste Nord") == {"service": "notify.gaste_nord"}
    assert await preview("") == {"error": "name_required"} and await preview("!!!") == {"error": "name_required"}
    assert await preview("familie") == {"service": "notify.familie", "error": "name_taken"}
    assert await preview("mobile app anna") == {"service": "notify.mobile_app_anna", "error": "name_taken"}
    assert await preview("notify") == {"service": "notify.notify", "error": "name_taken"}
    # Ändert nichts
    assert [g["name"] for g in hass.data[DATA_RECIPIENT_GROUPS].groups] == ["Familie"]


async def test_stored_garbage_is_dropped_when_the_settings_load(hass: HomeAssistant, hass_storage) -> None:
    """Beschädigte Einträge in der Ablage (von Hand geändert, älterer Stand) fallen beim Laden weg, nie ein Fehler; gültige bleiben."""
    from custom_components.alarmageddon.const import SETTINGS_STORE_KEY

    hass_storage[SETTINGS_STORE_KEY] = {
        "version": 1, "minor_version": 1, "key": SETTINGS_STORE_KEY,
        "data": {"recipient_groups": [{"id": 5}, "x", {"id": "a", "name": "", "members": []}, {"id": "b", "name": "Gut", "members": ["notify.mobile_app_anna", "kaputt", 7]}]},
    }
    await setup_alarm(hass)
    settings = hass.data[DATA_RECIPIENT_GROUPS].settings
    assert settings.recipient_groups == [{"id": "b", "name": "Gut", "members": ["notify.mobile_app_anna"]}]
