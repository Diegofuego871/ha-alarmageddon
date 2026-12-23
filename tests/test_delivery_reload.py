"""
2.40.0 (Review LOG-10): eine laufende Empfangsprüfung und das Neuladen der einzigen Anlage.

Bis 2.39.x brach jedes Speichern im Panel (die Anlage lädt neu) die Prüfung ab und zählte sie als erledigt: kein Ergebnis, kein Protokoll, kein
"überfällig". Zusagen:
- Beim Neuladen läuft sie weiter, mit derselben Frist und ohne eine Meldung ein zweites Mal.
- Endet sie doch vorzeitig (Anlage deaktiviert oder entladen, Home Assistant startet neu), zählt sie nie als erledigt: die Prüfzeit bleibt fällig.
- Der Stopp-Knopf zählt weiter als erledigt.
"""

from __future__ import annotations

import asyncio
from datetime import timedelta
from typing import Any

import pytest
from homeassistant.config_entries import ConfigEntryDisabler
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from custom_components.alarmageddon import delivery as dv
from custom_components.alarmageddon.const import DATA_DELIVERY, DOMAIN

from . import test_delivery
from .test_delivery import GROUP, PHONE, Phone, build, finish

fast = test_delivery.fast  # die kurzen Fristen (autouse) gelten auch hier


async def _due(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch) -> tuple[dv.DeliveryCheck, Phone, Any, str]:
    """Die wöchentliche Prüfzeit war vor fünf Minuten, der Zeitplan hat die Prüfung begonnen, das Handy hat noch nicht geantwortet."""
    monkeypatch.setattr(dv, "fail_after_seconds", lambda cfg: 5)
    monkeypatch.setattr(dv, "retry_interval", lambda cfg: None)
    slot = dt_util.now() - timedelta(minutes=5)
    check, phone = await build(hass, rhythm="weekly", weekday=slot.weekday(), time=slot.strftime("%H:%M"))
    before = (dt_util.utcnow() - timedelta(days=3)).isoformat()
    check.groups[GROUP].update(armed_from=(dt_util.utcnow() - timedelta(days=20)).isoformat(), done_slot=before)
    check._tick()
    assert GROUP in check._runs
    await asyncio.sleep(0.3)  # alle drei Stufen sind gesendet
    assert phone.stages() == [1, 2, 3]
    return check, phone, hass.config_entries.async_entries(DOMAIN)[0], before


def _answer(hass: HomeAssistant, phone: Phone) -> None:
    action = next(c for c in phone.calls if (c.get("data") or {}).get("actions"))["data"]["actions"][0]["action"]
    hass.bus.async_fire("ios.notification_action_fired", {"actionName": action})


async def test_a_running_check_goes_on_when_the_only_alarm_system_reloads(hass: HomeAssistant, monkeypatch) -> None:
    monkeypatch.setattr(dv, "RELOAD_GRACE", 0.2)
    check, phone, entry, before = await _due(hass, monkeypatch)
    for _ in range(3):  # mehrmals speichern
        assert await hass.config_entries.async_reload(entry.entry_id)
        await hass.async_block_till_done()
    assert hass.data[DATA_DELIVERY] is check and check.started and check.status(GROUP)["running"]
    assert phone.stages() == [1, 2, 3]  # nichts ein zweites Mal gesendet
    _answer(hass, phone)
    await finish(hass, check)
    assert check.groups[GROUP]["members"][PHONE]["state"] == "ok" and [e["r"] for e in check.log.entries] == ["ok"]
    assert check.groups[GROUP]["done_slot"] == check.groups[GROUP]["last_run"] != before
    await asyncio.sleep(0.3)
    assert hass.data[DATA_DELIVERY] is check and check.started  # die Schonfrist des Neuladens beendet sie nie mehr


async def test_a_check_ends_soon_when_the_alarm_system_stays_unloaded_and_is_not_done(hass: HomeAssistant, monkeypatch) -> None:
    check, phone, entry, before = await _due(hass, monkeypatch)
    monkeypatch.setattr(dv, "RELOAD_GRACE", 0.1)
    assert await hass.config_entries.async_unload(entry.entry_id)
    assert GROUP in check._runs
    await asyncio.sleep(0.2)
    await hass.async_block_till_done()
    assert DATA_DELIVERY not in hass.data and not check._runs
    group = check.groups[GROUP]
    assert group["done_slot"] == before and group["last_run"] is None and not check.log.entries
    # Die Anlage kommt zurück: die Prüfung wird nachgeholt
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    again = hass.data[DATA_DELIVERY]
    assert again is not check and again.groups[GROUP]["done_slot"] == before
    again._tick()
    assert GROUP in again._runs
    again.async_stop_run(GROUP)
    await asyncio.sleep(0)


async def test_disabling_the_alarm_system_ends_the_check_at_once(hass: HomeAssistant, monkeypatch) -> None:
    check, phone, entry, before = await _due(hass, monkeypatch)
    await hass.config_entries.async_set_disabled_by(entry.entry_id, ConfigEntryDisabler.USER)
    assert DATA_DELIVERY not in hass.data and not check._runs
    assert check.groups[GROUP]["done_slot"] == before


async def test_removing_the_only_alarm_system_during_a_check_leaves_no_file_behind(hass: HomeAssistant, monkeypatch, hass_storage) -> None:
    check, phone, entry, before = await _due(hass, monkeypatch)
    stores, seen = (check._store, check.log._store), []
    for store in stores:
        monkeypatch.setattr(store, "async_delay_save", lambda *_args, key=store.key: seen.append(("schreibt", key)))
        monkeypatch.setattr(store, "async_remove", lambda key=store.key: asyncio.sleep(0, seen.append(("gelöscht", key))))
    await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done()
    assert DATA_DELIVERY not in hass.data and not check._runs
    assert not [key for key in hass_storage if "delivery" in key]
    # Über die lebende Ablage gelöscht (das bricht ein geplantes Schreiben ab), und die abgebrochene Prüfung plant kein neues
    assert seen == [("gelöscht", store.key) for store in stores]


async def test_a_check_that_was_switched_off_meanwhile_does_not_go_on(hass: HomeAssistant, monkeypatch) -> None:
    """Ein wiederhergestelltes Backup ändert die Einstellung ohne den Weg über `async_set_config` und lädt danach neu."""
    check, phone, entry, before = await _due(hass, monkeypatch)
    await check.settings.async_set_delivery({})
    assert await hass.config_entries.async_reload(entry.entry_id)
    await finish(hass, check)
    assert not check.log.entries


async def test_a_restart_of_home_assistant_leaves_the_check_open(hass: HomeAssistant, monkeypatch, hass_storage) -> None:
    """Beim Beenden wartet Home Assistant nicht auf den Abbruch der Prüfung: die Ablage nennt die Prüfzeit darum schon während der Prüfung als offen."""
    check, _phone, _entry, before = await _due(hass, monkeypatch)
    await hass.async_stop(force=True)
    assert hass_storage["alarmageddon.delivery"]["data"]["groups"][GROUP]["done_slot"] == before


async def test_the_stop_button_still_counts_as_done(hass: HomeAssistant, monkeypatch) -> None:
    check, _phone, _entry, before = await _due(hass, monkeypatch)
    check.async_stop_run(GROUP)
    await finish(hass, check)
    group = check.groups[GROUP]
    assert group["last_run"] and group["done_slot"] == group["last_run"]
    check._tick()
    assert GROUP not in check._runs


async def test_a_test_by_button_that_is_cut_off_changes_nothing_in_the_schedule(hass: HomeAssistant, monkeypatch) -> None:
    check, _phone = await build(hass)
    monkeypatch.setattr(dv, "fail_after_seconds", lambda cfg: 5)
    check.groups[GROUP]["done_slot"] = before = (dt_util.utcnow() - timedelta(days=3)).isoformat()
    assert check.async_run(GROUP) is None
    await asyncio.sleep(0.05)
    await dv.async_stop_delivery(hass)
    assert check.groups[GROUP]["done_slot"] == before and check.groups[GROUP]["last_run"] is None


async def test_a_slow_reload_outlasts_the_grace_time(hass: HomeAssistant, monkeypatch) -> None:
    """Das Laden kann länger dauern als die Schonfrist (ein hängendes Gerät): solange eine Anlage lädt, endet die Prüfung nicht."""
    check, phone, entry, before = await _due(hass, monkeypatch)
    from .test_shared_services import SlowStart

    monkeypatch.setattr(dv, "RELOAD_GRACE", 0.1)
    slow = SlowStart(monkeypatch, entry.entry_id)
    reload = hass.async_create_task(hass.config_entries.async_reload(entry.entry_id))
    await slow.waiting.wait()
    await asyncio.sleep(0.3)
    slow.go_on.set()
    assert await reload
    assert hass.data[DATA_DELIVERY] is check and GROUP in check._runs
    _answer(hass, phone)
    await finish(hass, check)
    assert check.groups[GROUP]["members"][PHONE]["state"] == "ok"
