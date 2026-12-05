"""
Verlauf im Backup (Entscheid des Nutzers 2026-12-05, "Variante A"): Statistik der Sensoren, Empfangsverlauf und Protokoll der HealthCheck-Dienste
gehören ins Alarmageddon-Backup, in eigene, heruntergeladene und automatische gleich. Wiederherstellen ergänzt nur, was fehlt; jeder Wert aus einer
Datei wird einzeln geprüft; der Verlauf ist Zusatz und hält nie das Backup oder das Wiederherstellen der Einstellungen auf.
"""

from __future__ import annotations

import copy
from datetime import datetime, timedelta, timezone
import json
import logging
import threading
import time
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
import pytest
from pytest_homeassistant_custom_component.test_util.aiohttp import AiohttpClientMocker

from custom_components.alarmageddon import backup, backup_history, healthcheck_log, reception, sensor_history
from custom_components.alarmageddon.const import BACKUP_HISTORY_MAX_BYTES, DATA_HEALTHCHECK, DATA_RECEPTION, DOMAIN
from custom_components.alarmageddon.sensor_history import DATA_STATS

from .conftest import FRONT_DOOR, WINDOW, setup_alarm
from .test_healthcheck import HC, add, ws

# Eine halbe Stunde, die sicher vorbei ist (nie eine feste Zeit: das Anmelde-Token der Tests gilt nur um die echte Zeit herum)
NOW = (datetime.now(timezone.utc) - timedelta(hours=1)).replace(minute=30, second=0, microsecond=0)
TODAY = NOW.date().isoformat()
DEVICE = "0123456789abcdef0123456789abcdef"


def hour(hours_ago: int) -> str:
    return (NOW - timedelta(hours=hours_ago)).replace(minute=0, second=0, microsecond=0).isoformat()


def stamp(hours_ago: float, step: int) -> int:
    value = int((NOW - timedelta(hours=hours_ago)).timestamp())
    return value - value % step


async def _filled(hass: HomeAssistant, freezer, hass_ws_client, aioclient_mock: AiohttpClientMocker) -> tuple[Any, str]:
    """Eine Anlage mit allen drei Verläufen: Statistik zweier Sensoren, Empfang eines Geräts, ein Dienst mit Aufrufen und einem Ausfall."""
    aioclient_mock.get(HC, status=200)
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    hid = (await add(client))["result"]["id"]
    stats = hass.data[DATA_STATS]
    stats.data[WINDOW] = {hour(30): [2, 120], hour(5): [1, 60]}
    stats.data[FRONT_DOOR] = {hour(3): [4, 900]}
    log = hass.data[DATA_RECEPTION]
    log._kind[DEVICE] = "dbm"
    log._blocks[DEVICE] = [[stamp(2, 300), -61.0, -70.0, -55.0], [stamp(1, 300), -60.0, -66.0, -54.0]]
    log._hours[DEVICE] = [[stamp(50, 3600), -63.0, -75.0, -52.0], [stamp(49, 3600), -62.0, -71.0, -53.0]]
    health = hass.data[DATA_HEALTHCHECK].log
    for minutes, result in ((-300, "ok"), (-240, "timeout"), (-180, "timeout"), (-120, "ok")):
        health.record(hid, at=NOW + timedelta(minutes=minutes), sent="ok", result=result, code=200 if result == "ok" else None, ms=120 if result == "ok" else None, by="tick", interval=3600)
    health.calls[hid].sort(key=lambda call: call[0])  # der Aufruf vom Anlegen des Dienstes (jetzt) steht sonst vor den früheren
    return client, hid


def _state(hass: HomeAssistant, hid: str) -> dict[str, Any]:
    """Alles, was der Verlauf hier gerade trägt (zum Vergleichen vor und nach dem Wiederherstellen)."""
    health = hass.data[DATA_HEALTHCHECK].log
    log = hass.data[DATA_RECEPTION]
    return copy.deepcopy({
        "stats": hass.data[DATA_STATS].data, "blocks": log._blocks, "hours": log._hours, "kind": log._kind,
        "calls": health.calls.get(hid), "health_hours": health.hours.get(hid), "days": health.days.get(hid), "events": health.events.get(hid),
        "health_state": health.state.get(hid), "since": health.since.get(hid), "last": health.last.get(hid),
    })


# ----- Inhalt -----


async def test_the_history_is_in_every_kind_of_backup_alike(hass: HomeAssistant, freezer, hass_ws_client, hass_storage, aioclient_mock) -> None:
    """Eigene, heruntergeladene und automatische Backups enthalten dasselbe (Vorgabe des Nutzers): alle drei Verläufe, ohne Zustand von jetzt."""
    client, hid = await _filled(hass, freezer, hass_ws_client, aioclient_mock)
    downloaded = (await ws(client, type=f"{DOMAIN}/export"))["result"]["history"]
    assert downloaded["stats"] == {WINDOW: {hour(30): [2, 120], hour(5): [1, 60]}, FRONT_DOOR: {hour(3): [4, 900]}}
    assert downloaded["reception"] == {"kind": {DEVICE: "dbm"}, "blocks": {DEVICE: hass.data[DATA_RECEPTION]._blocks[DEVICE]}, "hours": {DEVICE: hass.data[DATA_RECEPTION]._hours[DEVICE]}}
    service = downloaded["healthlog"][hid]
    assert len(service["calls"]) == 5 and len(service["hours"]) >= 4 and service["days"] and [e["k"] for e in service["events"]] == ["fail", "back"]
    assert set(service) == {"calls", "hours", "days", "events", "since", "last"}, "der Zustand 'seit wann' beschreibt jetzt und gehört nicht dazu"
    own = await backup.async_create_backup(hass, "1", "von Hand")
    assert await backup.async_create_backup(hass, "1", "", auto=True) is not None
    automatic = next(b for b in await backup.async_list_backups(hass) if b["auto"])
    for stored in (own, automatic):
        full = (await ws(client, type=f"{DOMAIN}/backup_get", backup_id=stored["id"]))["result"]
        assert full["history"] == downloaded
        assert hass_storage[f"alarmageddon.backup.{stored['id']}"]["data"]["data"]["history"] == downloaded
    # Nicht dabei: Befunde des Selbsttests, Zustand der Dienste, Wartungsstand, Empfangsprüfung
    assert set(downloaded) == {"stats", "reception", "healthlog"}


async def test_the_history_never_carries_the_address_of_a_service(hass: HomeAssistant, freezer, hass_ws_client, aioclient_mock) -> None:
    """Die Ping-URL ist ein Geheimnis des Dienstes: sie steht in den Einstellungen des Backups (Entscheid des Nutzers), nie im Verlauf."""
    client, hid = await _filled(hass, freezer, hass_ws_client, aioclient_mock)
    aioclient_mock.clear_requests()
    aioclient_mock.get(HC, exc=TimeoutError(f"no answer from {HC}"))
    await ws(client, type=f"{DOMAIN}/healthcheck_ping", check_id=hid, kind="ok")
    exported = (await ws(client, type=f"{DOMAIN}/export"))["result"]
    assert HC in json.dumps(exported["settings"]), "die Einstellungen tragen die Adresse"
    text = json.dumps(exported["history"])
    assert "hc-ping" not in text and "://" not in text and "no answer" not in text
    # Auch eine Datei von irgendwoher bringt keinen freien Text hinein: unbekannte Felder und Wörter fallen weg
    raw = copy.deepcopy(exported["history"])
    raw["healthlog"][hid]["events"].append({"k": "fail", "t": int(NOW.timestamp()) - 50, "url": HC, "result": HC, "by": "<b>x</b>"})
    raw["healthlog"][hid]["calls"].append(f"{int(NOW.timestamp()) - 40},ok,ok,200,10,tick,{HC}")
    checked = backup_history.valid_history(raw, NOW)
    assert "hc-ping" not in json.dumps(checked, default=str) and "<b>" not in json.dumps(checked, default=str)


async def test_only_the_history_changing_never_adds_an_automatic_backup(hass: HomeAssistant, freezer, hass_ws_client, aioclient_mock) -> None:
    """Der Verlauf ändert sich laufend: wie das Protokoll zählt er nicht als geänderte Einstellung. Das neueste automatische Backup bekommt den Stand von jetzt."""
    _client, _hid = await _filled(hass, freezer, hass_ws_client, aioclient_mock)
    assert await backup.async_create_backup(hass, "1", "", auto=True) is not None
    (first,) = [b for b in await backup.async_list_backups(hass) if b["auto"]]
    freezer.tick(timedelta(minutes=2))
    hass.data[DATA_STATS].data[WINDOW][hour(1)] = [7, 70]
    assert await backup.async_create_backup(hass, "1", "", auto=True) is None, "nur der Verlauf ist neu: kein zweites Backup"
    (again,) = [b for b in await backup.async_list_backups(hass) if b["auto"]]
    assert again["id"] == first["id"] and again["created"] > first["created"]
    assert (await backup.async_get_backup(hass, again["id"]))["history"]["stats"][WINDOW][hour(1)] == [7, 70]
    assert backup._same({"history": {"stats": {}}, "settings": {"a": 1}}, {"history": {"stats": {"x": 1}}, "settings": {"a": 1}})
    assert not backup._same({"history": {}, "settings": {"a": 1}}, {"history": {}, "settings": {"a": 2}})


# ----- Wiederherstellen ergänzt nur -----


async def test_restoring_adds_what_is_missing_and_never_replaces_or_deletes(hass: HomeAssistant, freezer, hass_ws_client, aioclient_mock) -> None:
    client, hid = await _filled(hass, freezer, hass_ws_client, aioclient_mock)
    exported = (await ws(client, type=f"{DOMAIN}/export"))["result"]
    stats, log, health = hass.data[DATA_STATS], hass.data[DATA_RECEPTION], hass.data[DATA_HEALTHCHECK].log
    # Seit dem Backup: ein Wert hat sich geändert, einer fehlt, einer ist neu dazugekommen (je Art)
    health.record(hid, at=dt_util.utcnow() + timedelta(minutes=1), sent="ok", result="ok", code=200, ms=99, by="tick", interval=3600)
    stats.data[WINDOW][hour(5)] = [9, 99]
    del stats.data[WINDOW][hour(30)]
    stats.data[WINDOW][hour(1)] = [3, 30]
    del stats.data[FRONT_DOOR]
    log._blocks[DEVICE][1] = [stamp(1, 300), -40.0, -41.0, -39.0]
    del log._blocks[DEVICE][0]
    log._blocks[DEVICE].append([stamp(0.5, 300), -58.0, -59.0, -57.0])
    log._hours[DEVICE][0] = [stamp(50, 3600), -90.0, -91.0, -89.0]
    del log._hours[DEVICE][1]
    kept_call = health.calls[hid][-1]
    gone_calls = health.calls[hid][:2]
    del health.calls[hid][:2]
    first_hour = min(health.hours[hid])
    changed_hour = sorted(health.hours[hid])[1]
    del health.hours[hid][first_hour]
    health.hours[hid][changed_hour] = [50, 0, 0, 0, 0, 0, 0, 0]
    day = next(iter(health.days[hid]))
    health.days[hid][day] = [77, 0, 0, 0, 0, 0, 0, 0, 0]
    gone_event = health.events[hid].pop(0)
    health.events[hid][0]["ms"] = 4242
    state_before = list(health.state[hid])
    answer = await ws(client, type=f"{DOMAIN}/import", data=exported)
    assert answer["success"]
    await hass.async_block_till_done()
    # Statistik: geändert bleibt, fehlend kommt, neu bleibt, ein ganzer Sensor kommt zurück
    assert stats.data[WINDOW] == {hour(5): [9, 99], hour(30): [2, 120], hour(1): [3, 30]} and stats.data[FRONT_DOOR] == {hour(3): [4, 900]}
    # Empfang: dasselbe für Blöcke und Stunden, zeitlich sortiert
    assert log._blocks[DEVICE] == [[stamp(2, 300), -61.0, -70.0, -55.0], [stamp(1, 300), -40.0, -41.0, -39.0], [stamp(0.5, 300), -58.0, -59.0, -57.0]]
    assert log._hours[DEVICE] == [[stamp(50, 3600), -90.0, -91.0, -89.0], [stamp(49, 3600), -62.0, -71.0, -53.0]]
    # Protokoll der Dienste: Aufrufe, Stunden, Tage, Ereignisse
    assert health.calls[hid][:2] == gone_calls and kept_call in health.calls[hid] and len(health.calls[hid]) == 6
    assert [c[0] for c in health.calls[hid]] == sorted(c[0] for c in health.calls[hid])
    assert first_hour in health.hours[hid] and health.hours[hid][changed_hour] == [50, 0, 0, 0, 0, 0, 0, 0]
    assert health.days[hid][day] == [77, 0, 0, 0, 0, 0, 0, 0, 0]
    assert health.events[hid][0] == {k: v for k, v in gone_event.items() if k != "open"} and health.events[hid][1]["ms"] == 4242
    assert health.state[hid] == state_before, "der Zustand von jetzt bleibt unberührt"
    # Zweimal wiederherstellen ändert nichts mehr (nichts kommt doppelt)
    before = _state(hass, hid)
    assert (await ws(client, type=f"{DOMAIN}/import", data=exported))["success"]
    await hass.async_block_till_done()
    assert _state(hass, hid) == before


async def test_the_switch_for_the_log_also_decides_about_the_history(hass: HomeAssistant, freezer, hass_ws_client, aioclient_mock) -> None:
    client, hid = await _filled(hass, freezer, hass_ws_client, aioclient_mock)
    exported = (await ws(client, type=f"{DOMAIN}/export"))["result"]
    del hass.data[DATA_STATS].data[WINDOW][hour(30)]
    before = _state(hass, hid)
    assert (await ws(client, type=f"{DOMAIN}/import", data=exported, restore_log=False))["success"]
    await hass.async_block_till_done()
    assert _state(hass, hid) == before
    # Ein Backup ohne Verlauf (bis 1.149.0) ändert nichts und ist gültig
    assert (await ws(client, type=f"{DOMAIN}/import", data={k: v for k, v in exported.items() if k != "history"}))["success"]
    assert _state(hass, hid) == before
    assert (await ws(client, type=f"{DOMAIN}/import", data=exported))["success"]
    assert hass.data[DATA_STATS].data[WINDOW][hour(30)] == [2, 120]


async def test_the_log_of_a_service_only_comes_back_for_services_that_exist(hass: HomeAssistant, freezer, hass_ws_client, aioclient_mock) -> None:
    client, hid = await _filled(hass, freezer, hass_ws_client, aioclient_mock)
    exported = (await ws(client, type=f"{DOMAIN}/export"))["result"]
    assert (await ws(client, type=f"{DOMAIN}/healthcheck_delete", check_id=hid))["success"]
    health = hass.data[DATA_HEALTHCHECK].log
    assert hid not in health.calls
    # Ohne die gemeinsamen Einstellungen gibt es den Dienst nicht: sein Protokoll bleibt weg
    assert (await ws(client, type=f"{DOMAIN}/import", data=exported, restore_settings=False))["success"]
    assert not health.calls.get(hid) and not health.hours.get(hid) and not health.events.get(hid)
    # Mit den Einstellungen kommt der Dienst zurück und danach sein Protokoll
    assert (await ws(client, type=f"{DOMAIN}/import", data=exported))["success"]
    await hass.async_block_till_done()
    assert len([c for c in health.calls[hid] if c[5] == "tick"]) == 4 and health.events[hid]


async def test_after_restoring_the_usual_retention_applies(hass: HomeAssistant, freezer, hass_ws_client, aioclient_mock) -> None:
    """Was älter ist als die Frist der Ablage, räumt das gewohnte Aufräumen weg (gewollt); Zeitpunkte aus der Zukunft fallen schon beim Prüfen weg."""
    client, hid = await _filled(hass, freezer, hass_ws_client, aioclient_mock)
    exported = (await ws(client, type=f"{DOMAIN}/export"))["result"]
    history = exported["history"]
    history["stats"][WINDOW][hour(24 * 40)] = [1, 1]
    history["stats"][WINDOW][hour(-24 * 3)] = [1, 1]
    history["stats"][WINDOW][hour(24 * 3)] = [5, 5]
    history["reception"]["hours"][DEVICE] += [[stamp(24 * 40, 3600), -60, -61, -59], [stamp(-24 * 3, 3600), -60, -61, -59], [stamp(24 * 3, 3600), -64, -65, -63]]
    old_call = int((NOW - timedelta(days=3)).timestamp())
    history["healthlog"][hid]["calls"] += [f"{old_call},ok,ok,200,10,tick,ok", f"{int((NOW + timedelta(days=3)).timestamp())},ok,ok,200,10,tick,ok"]
    assert (await ws(client, type=f"{DOMAIN}/import", data=exported))["success"]
    await hass.async_block_till_done()
    stats, log, health = hass.data[DATA_STATS], hass.data[DATA_RECEPTION], hass.data[DATA_HEALTHCHECK].log
    assert hour(24 * 3) in stats.data[WINDOW] and hour(24 * 40) not in stats.data[WINDOW] and hour(-24 * 3) not in stats.data[WINDOW]
    starts = [row[0] for row in log._hours[DEVICE]]
    assert stamp(24 * 3, 3600) in starts and stamp(24 * 40, 3600) not in starts and stamp(-24 * 3, 3600) not in starts
    times = [c[0] for c in health.calls[hid]]
    assert old_call not in times and max(times) <= int(dt_util.utcnow().timestamp()) + 5, "einzelne Aufrufe gibt es nur für 24 Stunden"


async def test_reception_of_another_kind_and_running_blocks_stay(hass: HomeAssistant) -> None:
    now = NOW.timestamp()
    log = reception.ReceptionLog(hass)
    log._kind["dev1"] = "lqi"
    log._blocks["dev1"] = [[stamp(1, 300), 200.0, 190.0, 210.0]]
    log._open["dev2"] = [float(stamp(0, 300)), [-60.0]]
    data = reception.valid_backup_reception({
        "kind": {"dev1": "dbm", "dev2": "dbm"},
        "blocks": {"dev1": [[stamp(2, 300), -60, -61, -59]], "dev2": [[stamp(0, 300), -90, -91, -89], [stamp(1, 300), -70, -71, -69]]},
    }, now)
    assert log.merge(data, now) == 1
    assert log._blocks["dev1"] == [[stamp(1, 300), 200.0, 190.0, 210.0]] and log._kind["dev1"] == "lqi", "neu angelernt: der Verlauf hier gilt"
    assert log._blocks["dev2"] == [[stamp(1, 300), -70, -71, -69]] and log._open["dev2"] == [float(stamp(0, 300)), [-60.0]], "der laufende Block wird hier noch geschrieben"
    log.async_discard()


# ----- Prüfung jedes Werts -----


def _good() -> dict[str, Any]:
    ts = int(NOW.timestamp())
    return {
        "stats": {WINDOW: {hour(2): [1, 60]}},
        "reception": {"kind": {DEVICE: "dbm"}, "blocks": {DEVICE: [[stamp(1, 300), -60.5, -70, -55]]}, "hours": {DEVICE: [[stamp(5, 3600), -61, -72, -50]]}},
        "healthlog": {"abc123": {"calls": [f"{ts - 600},ok,ok,200,120,tick,ok"], "hours": [f"{stamp(1, 3600)},1,0,0,0,120,1,120,0"], "days": [f"{TODAY},1,0,0,0,120,1,120,0,0"],
                                 "events": [{"k": "start", "t": ts - 600, "by": "start", "result": "ok"}], "since": ts - 600, "last": ts - 600}},
    }


def _checked_good() -> dict[str, Any]:
    return backup_history.valid_history(_good(), NOW)


def test_a_valid_history_passes_unchanged() -> None:
    checked = _checked_good()
    good = _good()
    assert checked["stats"] == good["stats"] and checked["reception"] == good["reception"]
    service = checked["healthlog"]["abc123"]
    ts = int(NOW.timestamp())
    assert service["calls"] == [(ts - 600, "ok", "ok", 200, 120, "tick", "ok")] and service["hours"] == {stamp(1, 3600): [1, 0, 0, 0, 120, 1, 120, 0]}
    assert service["days"] == {TODAY: [1, 0, 0, 0, 120, 1, 120, 0, 0]} and service["events"] == [{"k": "start", "t": ts - 600, "by": "start", "result": "ok"}]
    assert service["since"] == ts - 600 and service["last"] == ts - 600


BAD_STATS = [
    ("light.kueche", {hour(2): [1, 60]}),
    ("binary_sensor.Fenster Küche", {hour(2): [1, 60]}),
    ("binary_sensor.x'); background:url(//evil", {hour(2): [1, 60]}),
    ("binary_sensor." + "a" * 300, {hour(2): [1, 60]}),
    (5, {hour(2): [1, 60]}),
    ("binary_sensor.a", [[hour(2), 1, 60]]),
    ("binary_sensor.a", {"gestern": [1, 60]}),
    ("binary_sensor.a", {"2026-12-05T10:30:00+00:00": [1, 60]}),
    ("binary_sensor.a", {"2026-12-05T10:00:00": [1, 60]}),
    ("binary_sensor.a", {"2026-12-05T11:00:00+01:00": [1, 60]}),
    ("binary_sensor.a", {hour(-72): [1, 60]}),
    ("binary_sensor.a", {hour(2): [1]}),
    ("binary_sensor.a", {hour(2): [1, 60, 3]}),
    ("binary_sensor.a", {hour(2): ["1", 60]}),
    ("binary_sensor.a", {hour(2): [True, 60]}),
    ("binary_sensor.a", {hour(2): [1.5, 60]}),
    ("binary_sensor.a", {hour(2): [-1, 60]}),
    ("binary_sensor.a", {hour(2): [1, 99999]}),
    ("binary_sensor.a", {hour(2): [10**9, 60]}),
    ("binary_sensor.a", {hour(2): {"n": 1}}),
]


@pytest.mark.parametrize(("entity_id", "hours"), BAD_STATS)
def test_a_damaged_value_of_the_statistics_is_dropped_alone(entity_id: Any, hours: Any) -> None:
    raw = _good()
    raw["stats"][entity_id] = hours
    assert backup_history.valid_history(raw, NOW)["stats"] == _good()["stats"]


BAD_ROWS = [
    "kaputt", [1, 2, 3], [stamp(1, 300) + 7, -60, -61, -59], [-300, -60, -61, -59], [stamp(-72, 300), -60, -61, -59], [stamp(1, 300), "x", -61, -59],
    [stamp(1, 300), True, -61, -59], [stamp(1, 300), float("nan"), -61, -59], [stamp(1, 300), float("inf"), -61, -59], [stamp(1, 300), 500, -61, -59],
    [stamp(1, 300), -60, -9999, -59], [stamp(1, 300), -60, -61, 9999], [stamp(1, 300), -60, -61, -59, 1], None, {"start": 1},
]


@pytest.mark.parametrize("row", BAD_ROWS)
@pytest.mark.parametrize("table", ["blocks", "hours"])
def test_a_damaged_row_of_the_reception_is_dropped_alone(row: Any, table: str) -> None:
    raw = _good()
    if isinstance(row, list) and row and isinstance(row[0], int) and table == "hours":
        row = [row[0] - row[0] % 3600 + (7 if row[0] % 300 else 0), *row[1:]]
    raw["reception"][table][DEVICE].append(row)
    assert backup_history.valid_history(raw, NOW)["reception"] == _good()["reception"]


@pytest.mark.parametrize(("device", "kind"), [("../../etc", "dbm"), ("a b", "dbm"), ("x" * 65, "dbm"), ("<img>", "dbm"), ("dev9", "watt"), ("dev9", 5), ("dev9", ["dbm"]), (7, "dbm")])
def test_a_damaged_device_of_the_reception_is_dropped_alone(device: Any, kind: Any) -> None:
    raw = _good()
    raw["reception"]["kind"][device] = kind
    raw["reception"]["blocks"][device] = [[stamp(1, 300), -60, -61, -59]]
    assert backup_history.valid_history(raw, NOW)["reception"] == _good()["reception"]
    # Ein Gerät ohne Art oder ohne gültige Zeilen kommt nie hinein
    raw = _good()
    raw["reception"]["blocks"]["dev7"] = [[stamp(1, 300), -60, -61, -59]]
    raw["reception"]["kind"]["dev8"] = "dbm"
    assert backup_history.valid_history(raw, NOW)["reception"] == _good()["reception"]


TS = int(NOW.timestamp())
BAD_HEALTH = [
    ("calls", f"{TS - 60},ok,ok,200,120,tick"), ("calls", f"{TS - 60},ok,ok,200,120,tick,https://x"), ("calls", f"{TS - 60},boom,ok,200,120,tick,ok"),
    ("calls", f"{TS - 60},ok,ok,200,-5,tick,ok"), ("calls", f"{TS + 86400 * 5},ok,ok,200,120,tick,ok"), ("calls", "x,ok,ok,200,120,tick,ok"),
    ("calls", f"{TS - 60},ok,ok,200,{10**12},tick,ok"), ("calls", f"{TS - 60},ok,ok,{10**12},120,tick,ok"), ("calls", 5), ("calls", ["a"]), ("calls", f"{TS - 60},ok,ok,200,120,<script>,ok"),
    ("hours", f"{stamp(2, 3600) + 5},1,0,0,0,120,1,120,0"), ("hours", f"{stamp(2, 3600)},1,0,0,0,120,1,120"), ("hours", f"{stamp(2, 3600)},-1,0,0,0,120,1,120,0"),
    ("hours", f"{stamp(-72, 3600)},1,0,0,0,120,1,120,0"), ("hours", f"{stamp(2, 3600)},{10**12},0,0,0,120,1,120,0"), ("hours", "a,b"), ("hours", None),
    ("days", "2026-12-04,1,0,0,0,120,1,120,0"), ("days", "2026-13-40,1,0,0,0,120,1,120,0,0"), ("days", "2026-12-04,1,0,0,0,120,1,120,0,999999"),
    ("days", f"{(NOW + timedelta(days=40)).date().isoformat()},1,0,0,0,120,1,120,0,0"), ("days", f"2026-12-04,{10**12},0,0,0,120,1,120,0,0"), ("days", "20261204,1,0,0,0,120,1,120,0,0"), ("days", {"d": 1}),
    ("events", {"k": "boom", "t": TS - 60}), ("events", {"k": "fail", "t": "jetzt"}), ("events", {"k": "fail", "t": TS + 86400 * 5}), ("events", {"k": "fail", "t": -4}),
    ("events", {"k": "fail", "t": TS - 60, "end": TS + 86400 * 5}), ("events", {"k": "fail", "t": TS - 60, "n": 10**12}), ("events", "fail"), ("events", ["fail", TS]),
]


@pytest.mark.parametrize(("table", "row"), BAD_HEALTH, ids=[f"{table}{index}" for index, (table, _row) in enumerate(BAD_HEALTH)])
def test_a_damaged_row_of_a_service_log_is_dropped_alone(table: str, row: Any) -> None:
    raw = _good()
    raw["healthlog"]["abc123"][table].append(row)
    assert backup_history.valid_history(raw, NOW)["healthlog"] == _checked_good()["healthlog"]


@pytest.mark.parametrize("hid", ["ABC", "a b", "../x", "x" * 17, "<i>", 4, ""])
def test_a_damaged_service_is_dropped_alone(hid: Any) -> None:
    raw = _good()
    raw["healthlog"][hid] = copy.deepcopy(raw["healthlog"]["abc123"])
    raw["healthlog"]["leer"] = {"calls": [], "since": 5}
    raw["healthlog"]["liste"] = ["x"]
    assert backup_history.valid_history(raw, NOW)["healthlog"] == _checked_good()["healthlog"]


def test_since_and_last_of_a_service_are_checked_and_an_open_streak_never_continues() -> None:
    raw = _good()
    service = raw["healthlog"]["abc123"]
    service["since"], service["last"] = "früher", TS + 86400 * 9
    service["events"].append({"k": "fail", "t": TS - 300, "n": 3, "end": TS - 100, "open": True, "result": "timeout", "by": "tick", "geheim": "x"})
    checked = backup_history.valid_history(raw, NOW)["healthlog"]["abc123"]
    assert "since" not in checked and "last" not in checked
    assert checked["events"][-1] == {"k": "fail", "t": TS - 300, "n": 3, "end": TS - 100, "result": "timeout", "by": "tick"}


@pytest.mark.parametrize("raw", [None, 5, "text", [], {"stats": [], "reception": "x", "healthlog": 5}, {"reception": {"kind": [], "blocks": 1}}, {"stats": {WINDOW: None}}])
def test_a_history_that_is_no_history_is_empty_and_never_an_error(raw: Any) -> None:
    assert backup_history.valid_history(raw, NOW) == {"stats": {}, "reception": {"kind": {}, "blocks": {}, "hours": {}}, "healthlog": {}}


def test_fixed_limits_for_sensors_devices_services_and_rows(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(sensor_history, "BACKUP_HISTORY_MAX_SENSORS", 3)
    monkeypatch.setattr(sensor_history, "STATS_BACKUP_HOURS", 4)
    monkeypatch.setattr(reception, "BACKUP_HISTORY_MAX_DEVICES", 2)
    monkeypatch.setattr(reception, "BACKUP_BLOCKS_MAX", 5)
    monkeypatch.setattr(reception, "BACKUP_HOURS_MAX", 6)
    monkeypatch.setattr(healthcheck_log, "BACKUP_SERVICES_MAX", 2)
    monkeypatch.setattr(healthcheck_log, "BACKUP_HISTORY_MAX_CALLS", 7)
    monkeypatch.setattr(healthcheck_log, "BACKUP_HOURS_MAX", 8)
    monkeypatch.setattr(healthcheck_log, "BACKUP_DAYS_MAX", 3)
    monkeypatch.setattr(healthcheck_log, "HEALTHLOG_EVENT_MAX", 4)
    raw = {
        "stats": {f"binary_sensor.s{i}": {hour(h): [1, 1] for h in range(1, 30)} for i in range(10)},
        "reception": {"kind": {f"dev{i}": "dbm" for i in range(10)}, "blocks": {f"dev{i}": [[stamp(h / 12, 300), -60, -61, -59] for h in range(1, 40)] for i in range(10)},
                      "hours": {f"dev{i}": [[stamp(h, 3600), -60, -61, -59] for h in range(1, 40)] for i in range(10)}},
        "healthlog": {f"svc{i}": {"calls": [f"{TS - 60 * n},ok,ok,200,1,tick,ok" for n in range(1, 40)], "hours": [f"{stamp(n, 3600)},1,0,0,0,1,1,1,0" for n in range(1, 40)],
                                  "days": [f"2026-11-{d:02d},1,0,0,0,1,1,1,0,0" for d in range(1, 30)], "events": [{"k": "test", "t": TS - 60 * n} for n in range(1, 40)]} for i in range(10)},
    }
    checked = backup_history.valid_history(raw, NOW)
    assert len(checked["stats"]) == 3 and all(len(hours) == 4 for hours in checked["stats"].values())
    assert len(checked["reception"]["kind"]) == 2 and all(len(rows) == 5 for rows in checked["reception"]["blocks"].values()) and all(len(rows) == 6 for rows in checked["reception"]["hours"].values())
    assert len(checked["healthlog"]) == 2
    for service in checked["healthlog"].values():
        assert (len(service["calls"]), len(service["hours"]), len(service["days"]), len(service["events"])) == (7, 8, 3, 4)


async def test_the_values_of_a_file_are_checked_in_the_executor_and_before_anything_is_added(hass: HomeAssistant, freezer, hass_ws_client, aioclient_mock, monkeypatch) -> None:
    client, hid = await _filled(hass, freezer, hass_ws_client, aioclient_mock)
    exported = (await ws(client, type=f"{DOMAIN}/export"))["result"]
    exported["history"]["stats"]["light.kueche"] = {hour(2): [1, 60]}
    exported["history"]["stats"][WINDOW]["gestern"] = [1, 60]
    exported["history"]["reception"]["kind"]["../../x"] = "dbm"
    exported["history"]["reception"]["blocks"]["../../x"] = [[stamp(1, 300), -60, -61, -59]]
    exported["history"]["healthlog"][hid]["events"].append({"k": "<b>", "t": TS})
    loop_thread, threads = threading.get_ident(), []
    real = backup_history.valid_history

    def checking(*args):
        threads.append(threading.get_ident())
        return real(*args)

    monkeypatch.setattr(backup_history, "valid_history", checking)
    assert (await ws(client, type=f"{DOMAIN}/import", data=exported))["success"], "ungültige Einträge fallen weg, das Backup bleibt gültig"
    await hass.async_block_till_done()
    assert threads and loop_thread not in threads
    assert "light.kueche" not in hass.data[DATA_STATS].data and "gestern" not in hass.data[DATA_STATS].data[WINDOW]
    assert "../../x" not in hass.data[DATA_RECEPTION]._kind and all(e["k"] != "<b>" for e in hass.data[DATA_HEALTHCHECK].log.events[hid])


# ----- Obergrenze der Grösse -----


def _big(sensors: int = 40, hours: int = 200) -> dict[str, Any]:
    return {
        "stats": {f"binary_sensor.s{i}": {hour(h): [1, 60] for h in range(hours)} for i in range(sensors)},
        "reception": {"kind": {"dev1": "dbm"}, "blocks": {"dev1": [[stamp(h / 12, 300), -60.0, -61.0, -59.0] for h in range(200)]},
                      "hours": {"dev1": [[stamp(h, 3600), -60.0, -61.0, -59.0] for h in range(hours)]}},
        "healthlog": {"abc123": {"calls": [f"{TS - 60 * n},ok,ok,200,1,tick,ok" for n in range(600)], "hours": [f"{stamp(n, 3600)},1,0,0,0,1,1,1,0" for n in range(hours)],
                                 "days": [f"2026-11-{d:02d},1,0,0,0,1,1,1,0,0" for d in range(1, 30)], "events": [{"k": "test", "t": TS - 3600 * n} for n in range(hours)], "since": 5, "last": 6}},
    }


def test_a_history_over_the_limit_loses_its_oldest_entries_first() -> None:
    big = _big()
    size = len(json.dumps(big))
    assert backup_history.trim(big, size * 2) is big, "unter der Grenze bleibt alles"
    limit = size // 3
    cut = backup_history.trim(copy.deepcopy(big), limit)
    assert 0 < len(json.dumps(cut, separators=(",", ":"))) <= limit
    kept = sorted(datetime.fromisoformat(h) for hours in cut["stats"].values() for h in hours)
    assert kept and kept[-1] == datetime.fromisoformat(hour(0)), "das Neueste bleibt"
    oldest = kept[0].timestamp()
    # Über alle Teile hinweg nach dem Zeitpunkt: nichts Älteres als das Älteste der Statistik ist irgendwo geblieben
    assert all(row[0] >= oldest - 3600 for table in ("blocks", "hours") for row in cut["reception"][table].get("dev1", []))
    service = cut["healthlog"]["abc123"]
    assert all(int(row.split(",")[0]) >= oldest - 3600 for row in (*service["calls"], *service["hours"])) and all(e["t"] >= oldest - 3600 for e in service["events"])
    assert service["since"] == 5 and service["last"] == 6
    assert len(kept) < sum(len(h) for h in big["stats"].values())


@pytest.mark.parametrize("limit", [0, 1, 50])
def test_a_limit_nothing_fits_into_leaves_an_empty_history_and_never_an_error(limit: int) -> None:
    assert len(json.dumps(backup_history.trim(_big(5, 20), limit), separators=(",", ":"))) <= max(limit, 60)
    assert backup_history.trim({"stats": {"binary_sensor.a": {"kaputt": [1, 1], hour(1): [1, 1]}}, "reception": {"blocks": {"d": [["x"], []]}}, "healthlog": {"a": {"calls": [5, "x"], "days": ["nie"], "events": ["x"]}}}, 10) in ({}, {"stats": {}, "reception": {"kind": {}, "blocks": {}, "hours": {}}, "healthlog": {}})


async def test_the_limit_applies_to_every_backup_and_is_a_fixed_constant(hass: HomeAssistant, freezer, hass_ws_client, aioclient_mock, monkeypatch) -> None:
    assert BACKUP_HISTORY_MAX_BYTES == 20 * 1024 * 1024
    client, _hid = await _filled(hass, freezer, hass_ws_client, aioclient_mock)
    stats = hass.data[DATA_STATS]
    for i in range(30):
        stats.data[f"binary_sensor.s{i}"] = {hour(h): [1, 60] for h in range(100)}
    full = (await ws(client, type=f"{DOMAIN}/export"))["result"]["history"]
    monkeypatch.setattr(backup_history, "BACKUP_HISTORY_MAX_BYTES", 30_000)
    cut = (await ws(client, type=f"{DOMAIN}/export"))["result"]["history"]
    assert len(json.dumps(cut, separators=(",", ":"))) <= 30_000 < len(json.dumps(full, separators=(",", ":")))
    assert hour(0) in cut["stats"]["binary_sensor.s0"] and hour(99) not in cut["stats"].get("binary_sensor.s0", {})
    stored = await backup.async_create_backup(hass, "1", "klein")
    assert len(json.dumps((await backup.async_get_backup(hass, stored["id"]))["history"], separators=(",", ":"))) <= 30_000


# ----- Zusatz: ein Fehler hält nichts auf -----


@pytest.mark.parametrize("part", ["stats", "reception", "healthlog", "trim"])
async def test_a_failure_while_collecting_never_stops_the_backup(hass: HomeAssistant, freezer, hass_ws_client, aioclient_mock, monkeypatch, caplog, part: str) -> None:
    client, hid = await _filled(hass, freezer, hass_ws_client, aioclient_mock)

    def boom(*_args, **_kwargs):
        raise RuntimeError(f"kaputt {WINDOW}")

    if part == "stats":
        monkeypatch.setattr(hass.data[DATA_STATS], "async_export", boom)
    elif part == "reception":
        monkeypatch.setattr(hass.data[DATA_RECEPTION], "export", boom)
    elif part == "healthlog":
        monkeypatch.setattr(hass.data[DATA_HEALTHCHECK].log, "export", boom)
    else:
        monkeypatch.setattr(backup_history, "trim", boom)
    caplog.set_level(logging.WARNING)
    created = await backup.async_create_backup(hass, "1", "trotzdem")
    assert created is not None
    full = await backup.async_get_backup(hass, created["id"])
    assert full["systems"][0]["title"] == "Haus"
    assert set(full["history"]) == ({"stats", "reception", "healthlog"} - {part} if part != "trim" else set())
    lines = [r.getMessage() for r in caplog.records if r.name.startswith("custom_components.alarmageddon")]
    assert lines and all(WINDOW not in line and "kaputt" not in line for line in lines), "im Log steht nie ein Inhalt"


@pytest.mark.parametrize("part", ["check", "stats", "reception", "healthlog"])
async def test_a_failure_while_restoring_the_history_never_stops_the_settings(hass: HomeAssistant, freezer, hass_ws_client, aioclient_mock, monkeypatch, part: str) -> None:
    client, hid = await _filled(hass, freezer, hass_ws_client, aioclient_mock)
    exported = (await ws(client, type=f"{DOMAIN}/export"))["result"]
    exported["systems"][0]["options"]["entry_delay"] = 44
    stats, log, health = hass.data[DATA_STATS], hass.data[DATA_RECEPTION], hass.data[DATA_HEALTHCHECK].log
    del stats.data[FRONT_DOOR]
    del log._hours[DEVICE][0]
    gone_hour = min(health.hours[hid])
    del health.hours[hid][gone_hour]

    def boom(*_args, **_kwargs):
        raise RuntimeError("kaputt")

    if part == "check":
        monkeypatch.setattr(backup_history, "valid_history", boom)
    elif part == "stats":
        monkeypatch.setattr(stats, "async_merge", boom)
    elif part == "reception":
        monkeypatch.setattr(log, "merge", boom)
    else:
        monkeypatch.setattr(health, "merge", boom)
    assert (await ws(client, type=f"{DOMAIN}/import", data=exported))["success"]
    await hass.async_block_till_done()
    entry = hass.config_entries.async_entries(DOMAIN)[0]
    assert entry.options["entry_delay"] == 44, "die Einstellungen sind wiederhergestellt"
    # Jeder Teil für sich: die anderen kommen trotzdem
    # Die Anlage hat inzwischen neu geladen (geänderte Optionen): die Verläufe von jetzt ansehen
    stats, log, health = hass.data[DATA_STATS], hass.data[DATA_RECEPTION], hass.data[DATA_HEALTHCHECK].log
    assert (FRONT_DOOR in stats.data) == (part not in ("check", "stats"))
    assert (len(log._hours[DEVICE]) == 2) == (part not in ("check", "reception"))
    assert (gone_hour in health.hours[hid]) == (part not in ("check", "healthlog"))


async def test_collecting_many_sensors_gives_the_event_loop_room(hass: HomeAssistant, monkeypatch) -> None:
    """Die Kopie der Statistik läuft in Portionen, das Messen und Kürzen im Executor: der Event-Loop kommt zwischendurch an die Reihe."""
    await setup_alarm(hass)
    stats = hass.data[DATA_STATS]
    for i in range(sensor_history.STATS_YIELD * 4):
        stats.data[f"binary_sensor.s{i}"] = {hour(1): [1, 60]}
    turns: list[int] = []

    async def other() -> None:
        while len(turns) < 50:
            turns.append(len(turns))
            await asyncio_sleep()

    import asyncio

    asyncio_sleep = lambda: asyncio.sleep(0)  # noqa: E731
    task = hass.async_create_task(other())
    copied = await stats.async_export()
    seen = len(turns)
    task.cancel()
    assert len(copied) >= sensor_history.STATS_YIELD * 4 and seen >= 3, "andere Aufgaben liefen während der Kopie"
    copied["binary_sensor.s0"][hour(1)][0] = 99
    assert stats.data["binary_sensor.s0"][hour(1)] == [1, 60], "eigene Kopie: die Statistik zählt an Ort und Stelle weiter"
    loop_thread, threads = threading.get_ident(), []
    real = backup_history.trim

    def trimming(*args):
        threads.append(threading.get_ident())
        return real(*args)

    monkeypatch.setattr(backup_history, "trim", trimming)
    await backup_history.async_collect(hass)
    assert threads and loop_thread not in threads


async def test_size_of_a_typical_history(hass: HomeAssistant) -> None:
    """Grössenordnung (für den Bericht): 150 Sensoren mit einer vollen Statistik, 60 Geräte mit vollem Empfangsverlauf, 5 Dienste mit einem Jahr."""
    history = {
        "stats": {f"binary_sensor.sensor_{i}": {hour(h): [3, 240] for h in range(720)} for i in range(150)},
        "reception": {"kind": {f"{i:032x}": "dbm" for i in range(60)}, "blocks": {f"{i:032x}": [[stamp(h / 12, 300), -60.5, -70.0, -55.0] for h in range(300)] for i in range(60)},
                      "hours": {f"{i:032x}": [[stamp(h, 3600), -60.5, -70.0, -55.0] for h in range(744)] for i in range(60)}},
        "healthlog": {f"svc{i}": {"calls": [f"{TS - 300 * n},ok,ok,200,120,tick,ok" for n in range(288)], "hours": [f"{stamp(n, 3600)},12,0,0,0,1440,12,180,0" for n in range(720)],
                                  "days": [(NOW - timedelta(days=d)).date().isoformat() + ",288,0,0,0,34560,288,400,0,0" for d in range(366)],
                                  "events": [{"k": "test", "t": TS - 3600 * n, "by": "test", "result": "ok", "ms": 120, "code": 200, "sent": "ok"} for n in range(1000)]} for i in range(5)},
    }
    start = time.perf_counter()
    size = len(json.dumps(await hass.async_add_executor_job(backup_history.trim, history, BACKUP_HISTORY_MAX_BYTES), separators=(",", ":")))
    checked = backup_history.valid_history(history, NOW)
    print(f"Verlauf: {size / 1024 / 1024:.1f} MB, messen und prüfen {time.perf_counter() - start:.2f} s")
    assert size < BACKUP_HISTORY_MAX_BYTES and len(checked["stats"]) == 150 and len(checked["reception"]["kind"]) == 60 and len(checked["healthlog"]) == 5
