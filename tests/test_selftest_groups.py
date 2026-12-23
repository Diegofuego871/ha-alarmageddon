"""
1.101.0 (Wunsch des Nutzers 2026-11-29): der Selbsttest prüft die Mitglieder der Empfängergruppen, die irgendwo als Empfänger verwendet werden.
Fehlt ein Mitglied, ein Befund je fehlendem Dienst; fehlen alle (oder gibt es keine), ist die Gruppe leer. Gruppen von Home Assistant ebenso.
Nur lesen: der Selbsttest ruft nie einen Dienst auf.
"""

from __future__ import annotations

import asyncio
from typing import Any

from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import async_mock_service

from custom_components.alarmageddon import recipient_groups as rg
from custom_components.alarmageddon import selftest as st
from custom_components.alarmageddon.const import DATA_RECIPIENT_GROUPS, DATA_SETTINGS
from custom_components.alarmageddon.notify import async_send

from .conftest import setup_alarm
from .test_selftest import codes, find, notify_settings, selftest


async def _group(hass: HomeAssistant, name: str, members: list[str], gid: str | None = None) -> str:
    settings = hass.data[DATA_SETTINGS]
    gid = gid or f"g_{name.lower()}"
    await settings.async_set_recipient_groups([*settings.recipient_groups, {"id": gid, "name": name, "members": members}])
    hass.data[DATA_RECIPIENT_GROUPS].async_sync()
    return gid


async def _used_by_alarm(hass: HomeAssistant, *services: str) -> None:
    await notify_settings(hass, alarm_targets=list(services))


async def test_a_missing_member_of_a_used_group_is_found_and_goes_away_when_fixed(hass: HomeAssistant) -> None:
    await setup_alarm(hass)
    async_mock_service(hass, "notify", "mobile_app_anna")
    gid = await _group(hass, "Familie", ["notify.mobile_app_anna", "notify.mobile_app_bert"])
    await _used_by_alarm(hass, "notify.familie")
    selftest(hass).async_run()
    assert codes(hass) == {("group_member_missing", "notify.mobile_app_bert")}
    item = find(hass, "group_member_missing")
    assert item["kind"] == "config" and item["service"] == "notify.mobile_app_bert" and item["role"] == "own" and item["entry_id"] is None
    assert item["places"] == [{"area": "recipient_group", "id": gid, "name": "Familie"}]
    # Behoben: das Handy ist wieder da
    async_mock_service(hass, "notify", "mobile_app_bert")
    selftest(hass).async_run()
    assert codes(hass) == set()


async def test_one_missing_service_names_every_group_that_uses_it(hass: HomeAssistant) -> None:
    await setup_alarm(hass)
    async_mock_service(hass, "notify", "mobile_app_anna")
    await _group(hass, "Familie", ["notify.mobile_app_anna", "notify.mobile_app_bert"])
    await _group(hass, "Gaeste", ["notify.mobile_app_anna", "notify.mobile_app_bert"])
    await _used_by_alarm(hass, "notify.familie", "notify.gaeste")
    selftest(hass).async_run()
    assert codes(hass) == {("group_member_missing", "notify.mobile_app_bert")}
    assert {p["name"] for p in find(hass, "group_member_missing")["places"]} == {"Familie", "Gaeste"}


async def test_a_group_without_any_existing_member_is_empty(hass: HomeAssistant) -> None:
    await setup_alarm(hass)
    first = await _group(hass, "Weg", ["notify.mobile_app_a", "notify.mobile_app_b"])
    second = await _group(hass, "Leer", [])
    await _used_by_alarm(hass, "notify.weg", "notify.leer")
    selftest(hass).async_run()
    # Je Gruppe ein Befund "leer"; die fehlenden Dienste der leeren Gruppe stehen nicht noch einmal einzeln da
    assert codes(hass) == {("group_empty", first), ("group_empty", second)}
    assert find(hass, "group_empty", first)["reason"] == "all_missing" and find(hass, "group_empty", second)["reason"] == "no_members"
    assert find(hass, "group_empty", first)["service"] == "notify.weg" and find(hass, "group_empty", first)["name"] == "Weg"


async def test_a_group_nobody_uses_is_not_checked(hass: HomeAssistant) -> None:
    await setup_alarm(hass)
    await _group(hass, "Ungenutzt", ["notify.mobile_app_weg"])
    selftest(hass).async_run()
    assert codes(hass) == set()


async def test_the_use_is_found_in_every_place_a_recipient_can_stand(hass: HomeAssistant) -> None:
    """Standard-Empfänger, Empfänger einer Meldungsart, ein Schritt der Aktionen, die Meldung "Alarm endet", eine feste Meldung, eine Regel der Überwachung."""
    from custom_components.alarmageddon.selftest import used_recipients

    await setup_alarm(
        hass,
        workflows={"home": [{"type": "notify", "targets": ["notify.a"]}]},
        workflow_end={"home": {"notify": {"enabled": True, "targets": ["notify.b"]}}},
        event_notify={"home": {"armed": {"enabled": True, "targets": ["notify.c"]}}},
        monitors=[{"id": "r1", "name": "R", "enabled": True, "steps_out": [{"type": "notify", "targets": ["notify.d"]}], "steps_ok": []}],
    )
    await notify_settings(hass, alarm_targets=["notify.e"], maintenance_targets=["notify.f"], types={"battery_low": {"targets": ["notify.g"]}})
    assert {"notify.a", "notify.b", "notify.c", "notify.d", "notify.e", "notify.f", "notify.g"} <= used_recipients(hass, hass.data[DATA_SETTINGS].notify)


async def test_groups_of_home_assistant_are_checked_too_when_used(hass: HomeAssistant) -> None:
    from homeassistant.components.notify import legacy

    await setup_alarm(hass)
    async_mock_service(hass, "notify", "mobile_app_anna")
    async_mock_service(hass, "notify", "alle_handys")  # den Dienst der Gruppe selbst gibt es

    class Fake:
        _service_name = "alle_handys"
        entities = [{"action": "mobile_app_anna"}, {"action": "mobile_app_weg"}]

    hass.data.setdefault(legacy.NOTIFY_SERVICES, {})["group"] = [Fake()]
    selftest(hass).async_run()
    assert codes(hass) == set()  # nicht verwendet
    await _used_by_alarm(hass, "notify.alle_handys")
    selftest(hass).async_run()
    assert codes(hass) == {("group_member_missing", "notify.mobile_app_weg")}
    item = find(hass, "group_member_missing")
    assert item["role"] == "ha" and item["places"] == [{"area": "recipient_group", "id": "", "name": "alle_handys"}]


async def test_the_members_are_in_the_list_of_checked_entries_and_marked(hass: HomeAssistant) -> None:
    await setup_alarm(hass)
    async_mock_service(hass, "notify", "mobile_app_anna")
    await _group(hass, "Familie", ["notify.mobile_app_anna", "notify.mobile_app_bert"])
    await _used_by_alarm(hass, "notify.familie")
    selftest(hass).async_run()
    recipients = {item["id"]: item["ok"] for item in selftest(hass).checked if item["type"] == "recipient"}
    assert recipients["notify.mobile_app_anna"] is True and recipients["notify.mobile_app_bert"] is False


async def test_the_group_check_only_reads_and_never_stops_the_rest(hass: HomeAssistant, monkeypatch) -> None:
    await setup_alarm(hass)
    calls = async_mock_service(hass, "notify", "mobile_app_anna")
    await _group(hass, "Familie", ["notify.mobile_app_anna", "notify.mobile_app_bert"])
    await _used_by_alarm(hass, "notify.familie", "notify.weg")
    selftest(hass).async_run()
    assert calls == []  # nie ein Dienst aufgerufen
    assert ("recipient_missing", "notify.weg") in codes(hass)

    def broken(*args: Any, **kwargs: Any) -> list[dict[str, Any]]:
        raise RuntimeError("kaputt")

    monkeypatch.setattr(st, "check_groups", broken)
    selftest(hass).async_run()  # ein Fehler bei den Gruppen hält die übrige Prüfung nie auf
    assert ("recipient_missing", "notify.weg") in codes(hass)


async def test_the_texts_for_the_two_codes_exist_in_both_languages(hass: HomeAssistant) -> None:
    from custom_components.alarmageddon.notify import TEXTS

    for language in ("en", "de"):
        for code in ("group_member_missing", "group_empty"):
            assert f"st_{code}" in TEXTS[language]


async def test_a_group_inside_a_used_group_is_checked_too_and_loops_end(hass: HomeAssistant) -> None:
    from homeassistant.components.notify import legacy

    await setup_alarm(hass)
    async_mock_service(hass, "notify", "mobile_app_anna")
    async_mock_service(hass, "notify", "aussen")
    async_mock_service(hass, "notify", "innen")

    class Outer:
        _service_name = "aussen"
        entities = [{"action": "innen"}, {"action": "mobile_app_anna"}]

    class Inner:
        _service_name = "innen"
        entities = [{"action": "mobile_app_weg"}, {"action": "aussen"}]  # nennt die äussere zurück: eine Schleife

    hass.data.setdefault(legacy.NOTIFY_SERVICES, {})["group"] = [Outer(), Inner()]
    await _used_by_alarm(hass, "notify.aussen")
    selftest(hass).async_run()  # endet trotz Schleife
    assert codes(hass) == {("group_member_missing", "notify.mobile_app_weg")}  # die innere Gruppe wurde mitgeprüft
    item = find(hass, "group_member_missing")
    assert item["places"] == [{"area": "recipient_group", "id": "", "name": "innen"}]


async def test_a_member_that_does_not_get_the_message_is_found_until_the_same_service_works_again(hass: HomeAssistant, monkeypatch, caplog) -> None:
    """
    2.40.0 (Review LOG-11): der Dienst einer Gruppe endet ohne Fehler, auch wenn kein Mitglied die Meldung bekam. Bis 2.39.x blieb der Selbsttest
    darum grün. Jedes Mitglied zählt jetzt wie ein einzelner Empfänger: gescheitert oder ohne Antwort ein Befund, behoben, sobald derselbe Dienst klappt.
    """
    await setup_alarm(hass)
    good = async_mock_service(hass, "notify", "mobile_app_anna")
    broken = {"on": True}

    async def fails(_call: Any) -> None:
        if broken["on"]:
            raise RuntimeError("secret-detail-of-the-device")

    async def hangs(_call: Any) -> None:
        if broken["on"]:
            await asyncio.sleep(3600)

    hass.services.async_register("notify", "mobile_app_bert", fails)
    hass.services.async_register("notify", "mobile_app_cleo", hangs)
    monkeypatch.setattr(rg, "GROUP_SEND_TIMEOUT", 0.05)
    await _group(hass, "Familie", ["notify.mobile_app_anna", "notify.mobile_app_bert", "notify.mobile_app_cleo"])
    async_send(hass, ["notify.familie"], {"message": "Alarm"})
    await hass.async_block_till_done()
    assert len(good) == 1  # die übrigen bekommen sie wie bisher
    assert {(c, s) for c, s in codes(hass) if c == "notify_failed"} == {("notify_failed", "notify.mobile_app_bert"), ("notify_failed", "notify.mobile_app_cleo")}
    assert find(hass, "notify_failed", "notify.mobile_app_bert")["reason"] == "error" and find(hass, "notify_failed", "notify.mobile_app_cleo")["reason"] == "timeout"
    assert "secret-detail" not in caplog.text and "secret-detail" not in str(selftest(hass)._data())
    broken["on"] = False
    async_send(hass, ["notify.familie"], {"message": "Alarm"})
    await hass.async_block_till_done()
    assert not [c for c, _s in codes(hass) if c == "notify_failed"]


async def test_a_failing_self_test_never_stops_the_message_to_a_group(hass: HomeAssistant, monkeypatch) -> None:
    await setup_alarm(hass)
    good = async_mock_service(hass, "notify", "mobile_app_anna")

    async def fails(_call: Any) -> None:
        raise RuntimeError

    hass.services.async_register("notify", "mobile_app_bert", fails)
    await _group(hass, "Familie", ["notify.mobile_app_bert", "notify.mobile_app_anna"])

    def broken(*_args: Any, **_kwargs: Any) -> None:
        raise RuntimeError

    monkeypatch.setattr(selftest(hass), "note", broken)
    monkeypatch.setattr(selftest(hass), "resolve", broken)
    selftest(hass).incidents["x"] = {"code": "notify_failed", "last": ""}
    await hass.services.async_call("notify", "familie", {"message": "Alarm"}, blocking=True)
    assert len(good) == 1
    selftest(hass).incidents.clear()
