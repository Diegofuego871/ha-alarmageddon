"""
HealthCheck (1.65.0, Wunsch und Entscheide des Nutzers 2026-11-18): Lebenszeichen an externe Dienste, generisch (URL, Fehler-Zusatz, Abstand; keine
Auswahl des Anbieters), bis zu fünf, für alle Anlagen, je mit eigenem Abstand (1 Minute bis 24 Stunden). "In Ordnung" oder, solange der Selbsttest
Probleme hat, "Fehler"; Testknöpfe "OK senden" und "Fehler senden". Die URL steht ganz im Panel und im Backup (Entscheid des Nutzers), nie im Log.
Ein Lebenszeichen hält nie etwas auf.
"""

from __future__ import annotations

import asyncio
from datetime import timedelta
import logging
import time
from typing import Any

import pytest
import voluptuous as vol
from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import async_fire_time_changed, async_mock_service
from pytest_homeassistant_custom_component.test_util.aiohttp import AiohttpClientMocker, AiohttpClientMockResponse

from custom_components.alarmageddon import backup
from custom_components.alarmageddon import selftest as st
from custom_components.alarmageddon.const import (
    DATA_HEALTHCHECK,
    DATA_SELFTEST,
    DATA_SETTINGS,
    DOMAIN,
    HEALTHCHECK_MIN_GAP,
    HEALTHCHECK_START_DELAY,
    HEALTHCHECK_STORE_KEY,
    HEALTHCHECK_TIMEOUT,
    MAX_HEALTHCHECKS,
)
from custom_components.alarmageddon.healthcheck import fail_url, host_of
from custom_components.alarmageddon.settings import valid_fail_suffix, valid_healthchecks

from .conftest import ALARM, WINDOW, setup_alarm
from .test_action_hang import settle
from .test_alarm import call, open_sensor

# Erfundene Kennungen (nie eine echte URL eines Nutzers in Tests)
HC = "https://hc-ping.com/00000000-1111-2222-3333-444444444444"
BS = "https://uptime.betterstack.com/api/v1/heartbeat/abcdefABCDEF123456"
CR = "https://cronitor.link/p/0123456789abcdef/alarmanlage"


async def ws(client, **msg: Any) -> dict[str, Any]:
    await client.send_json_auto_id(msg)
    return await client.receive_json()


async def advance(hass: HomeAssistant, freezer, seconds: float) -> None:
    """Zeit vorstellen; Lebenszeichen laufen als Hintergrundaufgaben (async_block_till_done wartet sonst nicht auf sie)."""
    freezer.tick(timedelta(seconds=seconds))
    async_fire_time_changed(hass)
    await hass.async_block_till_done(wait_background_tasks=True)


async def add(client, **values: Any) -> dict[str, Any]:
    return await ws(client, type=f"{DOMAIN}/healthcheck_save", **{"name": "Haus", "url": HC, "fail_suffix": "/fail", "interval": 300, **values})


def calls(aioclient_mock: AiohttpClientMocker) -> list[str]:
    return [str(url) for _method, url, _data, _headers in aioclient_mock.mock_calls]


# ----- Werte -----


def test_values_are_checked_one_by_one() -> None:
    """Höchstens fünf, nur http oder https, Abstand 1 Minute bis 24 Stunden; ein kaputter Eintrag fällt einzeln weg, ein kaputter Zusatz wird leer."""
    items = [{"id": f"a{i}", "url": HC, "fail_suffix": "/fail", "interval": 300} for i in range(7)]
    assert len(valid_healthchecks(items)) == MAX_HEALTHCHECKS
    out = valid_healthchecks([
        {"id": "ok", "url": f" {BS} ", "interval": 5, "fail_suffix": " /fail "},
        {"id": "ftp", "url": "ftp://hc-ping.com/x", "interval": 300},
        {"id": "js", "url": "javascript:alert(1)", "interval": 300},
        {"id": "leer", "url": "https://", "interval": 300},
        {"id": "ok", "url": HC, "interval": 300},  # doppelt
        {"id": "Gross!", "url": HC, "interval": 300},
        {"id": "lang", "url": "http://192.168.1.5:8000/ping/x", "interval": 999999, "fail_suffix": "fail"},
        "kein Wörterbuch",
    ])
    # Ohne Namen (Einträge aus 1.65.0) heisst ein Eintrag wie sein Rechner
    assert out == [
        {"id": "ok", "name": "uptime.betterstack.com", "url": BS, "fail_suffix": "/fail", "interval": 60},
        {"id": "lang", "name": "192.168.1.5", "url": "http://192.168.1.5:8000/ping/x", "fail_suffix": "", "interval": 86400},
    ]
    # Unbekannte Felder (etwa ein zweites Intervall) fallen weg
    named = valid_healthchecks([{"id": "a", "name": "  Haus \n  Büro ", "url": HC, "interval": 3600, "interval_armed": 30},
                                {"id": "b", "name": "x" * 61, "url": HC, "interval": 3600}])
    assert named == [{"id": "a", "name": "Haus Büro", "url": HC, "fail_suffix": "", "interval": 3600},
                     {"id": "b", "name": "hc-ping.com", "url": HC, "fail_suffix": "", "interval": 3600}]


@pytest.mark.parametrize(("url", "suffix", "expected"), [
    (HC, "/fail", f"{HC}/fail"),  # Healthchecks.io
    (f"{HC}/", "/fail", f"{HC}/fail"),
    ("https://hc.example.com/ping/abc?rid=1", "/fail", "https://hc.example.com/ping/abc/fail?rid=1"),  # selbst gehostet, mit Parameter
    (HC, "/1", f"{HC}/1"),  # Healthchecks.io: Exit-Code
    (BS, "/fail", f"{BS}/fail"),  # Better Stack
    (CR, "?state=fail", f"{CR}?state=fail"),  # Cronitor
    (f"{CR}?env=prod&state=complete", "?state=fail", f"{CR}?env=prod&state=fail"),  # gleichnamiger Parameter ersetzt
    (f"{CR}?env=prod", "&state=fail", f"{CR}?env=prod&state=fail"),
    ("https://kuma.example.net/api/push/abc?status=up&msg=OK&ping=", "?status=down", "https://kuma.example.net/api/push/abc?msg=OK&ping=&status=down"),
    (HC, "", None),
    (HC, "fail", None),
    (HC, "?", None),
])
def test_the_failure_address_from_url_and_suffix(url: str, suffix: str, expected: str | None) -> None:
    """Generisch (Entscheid des Nutzers): "/…" an den Pfad, "?…" setzt Parameter und ersetzt gleichnamige; ohne Zusatz kein Fehler."""
    assert fail_url({"url": url, "fail_suffix": suffix}) == expected


def test_only_a_valid_suffix_is_accepted() -> None:
    assert valid_fail_suffix(HC, "") == "" and valid_fail_suffix(HC, None) == ""
    assert valid_fail_suffix(HC, " /fail ") == "/fail"
    assert valid_fail_suffix(HC, "fail") is None
    assert valid_fail_suffix(HC, "/ f") is None
    assert valid_fail_suffix(HC, "/" + "x" * 300) is None


def test_only_the_host_is_named() -> None:
    assert host_of(HC) == "hc-ping.com" and host_of(BS) == "uptime.betterstack.com"


# ----- Senden -----


async def test_pings_after_the_start_and_in_its_interval(hass: HomeAssistant, freezer, hass_ws_client, aioclient_mock: AiohttpClientMocker) -> None:
    aioclient_mock.get(HC, status=200)
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    saved = await add(client, interval=120)
    assert saved["success"], saved
    await advance(hass, freezer, 2)
    assert calls(aioclient_mock) == [HC]  # gleich nach dem Speichern
    status = hass.data[DATA_HEALTHCHECK].status[saved["result"]["id"]]
    assert status["sent"] == "ok" and status["result"] == "ok" and status["code"] == 200
    await advance(hass, freezer, 121)
    assert calls(aioclient_mock) == [HC, HC]
    # Panel: Eintrag mit der ganzen URL (Entscheid des Nutzers) und dem letzten Ergebnis
    data = (await ws(client, type=f"{DOMAIN}/data"))["result"]
    assert data["healthcheck_max"] == MAX_HEALTHCHECKS
    assert data["healthchecks"][0]["url"] == HC and data["healthchecks"][0]["status"]["result"] == "ok"


async def test_problems_of_the_selftest_send_a_failure_at_once(hass: HomeAssistant, freezer, hass_ws_client, aioclient_mock: AiohttpClientMocker) -> None:
    """Lebenszeichen + Fehler (Entscheid des Nutzers): mit Problemen die Fehler-URL; ein Wechsel geht sofort hinaus, höchstens einmal je Minute."""
    aioclient_mock.get(HC, status=200)
    aioclient_mock.get(f"{HC}/fail", status=200)
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    await add(client, interval=3600)
    await advance(hass, freezer, 2)
    await advance(hass, freezer, HEALTHCHECK_MIN_GAP + 5)
    assert calls(aioclient_mock) == [HC]
    st.async_note(hass, None, "backup_failed", "auto")
    await advance(hass, freezer, 2)
    assert calls(aioclient_mock) == [HC, f"{HC}/fail"]
    st.async_resolve(hass, None, "backup_failed", "auto")
    await advance(hass, freezer, 2)
    assert calls(aioclient_mock) == [HC, f"{HC}/fail"], "nicht öfter als einmal je Minute"
    await advance(hass, freezer, HEALTHCHECK_MIN_GAP)
    assert calls(aioclient_mock) == [HC, f"{HC}/fail", HC], "danach das Lebenszeichen in Ordnung"


async def test_a_regular_life_sign_replaces_a_deferred_one(hass: HomeAssistant, freezer, hass_ws_client, aioclient_mock: AiohttpClientMocker) -> None:
    """Ein Wechsel des Selbsttests kurz nach einem Lebenszeichen wartet die Minute ab; geht vorher eines regulär hinaus, entfällt das aufgeschobene."""
    aioclient_mock.get(HC, status=200)
    aioclient_mock.get(f"{HC}/fail", status=200)
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    hid = (await add(client, interval=60))["result"]["id"]
    await advance(hass, freezer, 2)
    assert calls(aioclient_mock) == [HC]
    # Ein Befund, den in dieser Zeit nichts aufhebt (das automatische Backup nach dem Start hebt "backup_failed" auf)
    st.async_note(hass, None, "notify_failed", "notify.altes_handy", service="notify.altes_handy", reason="error")
    hass.data[DATA_SELFTEST]._flush()
    healthcheck = hass.data[DATA_HEALTHCHECK]
    assert hid in healthcheck._later, "aufgeschoben: das letzte Lebenszeichen ist keine Minute her"
    healthcheck.async_ping(hid)  # regulär, wie der Takt: zeigt den aktuellen Stand
    assert hid not in healthcheck._later
    await advance(hass, freezer, 2)
    assert calls(aioclient_mock) == [HC, f"{HC}/fail"]
    await advance(hass, freezer, 58)
    assert calls(aioclient_mock) == [HC, f"{HC}/fail", f"{HC}/fail"], "danach nur das fällige im Abstand"


async def test_arming_does_not_change_the_interval(hass: HomeAssistant, freezer, hass_ws_client, aioclient_mock: AiohttpClientMocker) -> None:
    """
    Entscheid des Nutzers 2026-11-19: kein eigenes Intervall bei scharfer Anlage (nur der Selbsttest prüft dann öfter; findet er etwas, geht der
    Fehler sofort hinaus). Ein zweites Intervall nimmt der Server nicht an.
    """
    aioclient_mock.get(HC, status=200)
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    assert (await add(client, interval=3600, interval_armed=60))["success"] is False
    saved = await add(client, interval=300)
    assert "interval_armed" not in saved["result"]["healthchecks"][0]
    await advance(hass, freezer, 2)
    assert calls(aioclient_mock) == [HC]
    await call(hass, "alarm_arm_home")
    assert hass.states.get(ALARM).state == "armed_home"
    await advance(hass, freezer, 280)
    assert calls(aioclient_mock) == [HC], "scharf: weiter alle 5 Minuten, nicht öfter"
    await advance(hass, freezer, 30)
    assert calls(aioclient_mock) == [HC, HC]


async def test_the_status_entity_sums_up_the_services_without_their_address(hass: HomeAssistant, freezer, hass_ws_client, aioclient_mock: AiohttpClientMocker) -> None:
    """Dashboard-Karte (1.72.0, Wunsch des Nutzers 2026-11-20, 14:01): die Statusentität fasst die Dienste zusammen wie die Statuskachel des Panels
    (Zahl, in Ordnung, melden Fehler, gescheitert), nur als Zahlen: nie URL, Name oder Rechner (Attribute stehen in jedem Dashboard und in der
    Aufzeichnung). Ein Lebenszeichen und das Entfernen eines Dienstes führen sie sofort nach."""
    aioclient_mock.get(HC, status=200)
    aioclient_mock.get(f"{HC}/fail", status=200)
    aioclient_mock.get(BS, status=500)
    await setup_alarm(hass)

    def summary() -> tuple[int, int, int, int]:
        a = hass.states.get("sensor.haus_status").attributes
        return a["healthcheck"], a["healthcheck_ok"], a["healthcheck_report"], a["healthcheck_fail"]

    assert summary() == (0, 0, 0, 0)
    client = await hass_ws_client(hass)
    first = await add(client, name="Erster Dienst", interval=3600)
    second = await add(client, name="Zweiter Dienst", url=BS, interval=3600)
    assert first["success"] and second["success"]
    await advance(hass, freezer, 2)
    assert summary() == (2, 1, 0, 1), "einer in Ordnung, einer gescheitert"
    await advance(hass, freezer, HEALTHCHECK_MIN_GAP + 5)
    # Probleme des Selbsttests: der erste meldet den Fehler, der zweite scheitert weiter (seine Fehler-URL antwortet nicht)
    st.async_note(hass, None, "backup_failed", "auto")
    await advance(hass, freezer, 2)
    assert summary() == (2, 0, 1, 1)
    text = str(dict(hass.states.get("sensor.haus_status").attributes))
    for secret in (HC, BS, "hc-ping.com", "betterstack", "00000000-1111", "Erster Dienst", "Zweiter Dienst", "/fail"):
        assert secret not in text, secret
    assert (await ws(client, type=f"{DOMAIN}/healthcheck_delete", check_id=second["result"]["id"]))["success"]
    await hass.async_block_till_done()
    assert summary() == (1, 0, 1, 0)


async def test_a_service_without_failure_address_only_sends_the_heartbeat(hass: HomeAssistant, freezer, hass_ws_client, aioclient_mock: AiohttpClientMocker) -> None:
    url = "https://x.example/ok"
    aioclient_mock.get(url, status=200)
    await setup_alarm(hass)
    st.async_note(hass, None, "backup_failed", "auto")
    client = await hass_ws_client(hass)
    saved = await add(client, url=url, fail_suffix="")
    await advance(hass, freezer, 2)
    assert calls(aioclient_mock) == [url]
    assert hass.data[DATA_HEALTHCHECK].status[saved["result"]["id"]]["sent"] == "ok"


@pytest.mark.parametrize(("kind", "result"), [("http", "http"), ("error", "error"), ("timeout", "timeout")])
async def test_a_failing_heartbeat_is_a_problem_until_one_works(hass: HomeAssistant, freezer, hass_ws_client, aioclient_mock: AiohttpClientMocker, caplog, kind: str, result: str) -> None:
    """Ein gescheitertes Lebenszeichen hält der Selbsttest fest (nur der Rechnername, nie die URL im Log); das nächste, das klappt, hebt es auf."""
    caplog.set_level(logging.DEBUG)
    if kind == "http":
        aioclient_mock.get(HC, status=500)
    elif kind == "error":
        aioclient_mock.get(HC, exc=OSError(f"keine Verbindung zu {HC}"))
    else:
        aioclient_mock.get(HC, exc=TimeoutError())
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    saved = await add(client)
    await advance(hass, freezer, 2)
    hid = saved["result"]["id"]
    problem = next(p for p in hass.data[DATA_SELFTEST].problems() if p["code"] == "ping_failed")
    assert problem["subject"] == hid and problem["service"] == "hc-ping.com" and problem["reason"] == result
    assert problem["places"] == [{"area": "healthcheck", "id": hid}]
    assert (problem["label"] == "500") == (kind == "http")
    own_log = "\n".join(r.getMessage() for r in caplog.records if r.name.startswith("custom_components.alarmageddon"))
    assert "hc-ping.com" in own_log and "00000000-1111" not in own_log
    # Ein gescheitertes Lebenszeichen zählt nicht als Problem für das nächste (es liesse sich so nicht melden)
    assert hass.data[DATA_HEALTHCHECK].failing() is False
    aioclient_mock.clear_requests()
    aioclient_mock.get(HC, status=200)
    result_ping = await ws(client, type=f"{DOMAIN}/healthcheck_ping", check_id=hid, kind="ok")
    assert result_ping["success"] and result_ping["result"]["status"] == {**result_ping["result"]["status"], "result": "ok", "sent": "ok", "test": True}
    assert [p for p in hass.data[DATA_SELFTEST].problems() if p["code"] == "ping_failed"] == []


async def test_a_hanging_service_never_holds_anything_up(hass: HomeAssistant, hass_ws_client, aioclient_mock: AiohttpClientMocker, monkeypatch) -> None:
    """Ein Dienst, der nie antwortet: das Lebenszeichen endet nach seiner Zeitgrenze als "keine Antwort", Speichern und Selbsttest warten nicht."""
    monkeypatch.setattr("custom_components.alarmageddon.healthcheck.HEALTHCHECK_TIMEOUT", 0.2)

    async def hang(*_args) -> AiohttpClientMockResponse:
        await asyncio.sleep(30)
        raise AssertionError("nie erreicht")

    aioclient_mock.get(HC, side_effect=hang)
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    saved = await asyncio.wait_for(add(client), 2)
    assert saved["success"]
    hass.data[DATA_SELFTEST].async_run()  # läuft, ohne zu warten
    result = await asyncio.wait_for(ws(client, type=f"{DOMAIN}/healthcheck_ping", check_id=saved["result"]["id"], kind="ok"), 2)
    assert result["result"]["status"]["result"] == "timeout"
    assert HEALTHCHECK_TIMEOUT == 10


# ----- Verwalten -----


async def test_save_edit_delete_and_limits(hass: HomeAssistant, freezer, hass_ws_client, aioclient_mock: AiohttpClientMocker) -> None:
    aioclient_mock.get(HC, status=200)
    aioclient_mock.get(BS, status=200)
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    bad = await add(client, url="hc-ping.com/ohne-schema")
    assert bad["success"] is False and bad["error"]["code"] == "invalid_url"
    bad = await add(client, url="https://x.example/ok", fail_suffix="fail")
    assert bad["error"]["code"] == "invalid_suffix"
    assert (await add(client, interval=59))["success"] is False
    assert (await add(client, interval=86401))["success"] is False
    ids = [(await add(client))["result"]["id"] for _ in range(MAX_HEALTHCHECKS)]
    too_many = await add(client)
    assert too_many["success"] is False and too_many["error"]["code"] == "too_many"
    edited = await add(client, check_id=ids[0], url=BS, fail_suffix="/fail", interval=86400)
    first = {k: v for k, v in edited["result"]["healthchecks"][0].items() if k not in ("status", "log", "last_ok")}
    assert edited["success"] and first == {"id": ids[0], "name": "Haus", "url": BS, "fail_suffix": "/fail", "interval": 86400}
    # Name ist Pflicht (Wunsch des Nutzers 2026-11-19)
    for bad_name in ("", "   ", "x" * 61):
        assert (await add(client, check_id=ids[0], name=bad_name))["error"]["code"] in ("invalid_name", "invalid_format")
    assert (await ws(client, type=f"{DOMAIN}/healthcheck_save", url=HC, fail_suffix="", interval=300))["success"] is False
    assert (await add(client, check_id="gibtsnicht"))["error"]["code"] == "not_found"
    await advance(hass, freezer, 2)
    deleted = await ws(client, type=f"{DOMAIN}/healthcheck_delete", check_id=ids[0])
    assert deleted["success"] and [i["id"] for i in deleted["result"]["healthchecks"]] == ids[1:]
    assert ids[0] not in hass.data[DATA_HEALTHCHECK].status
    assert (await ws(client, type=f"{DOMAIN}/healthcheck_delete", check_id=ids[0]))["error"]["code"] == "not_found"
    assert (await ws(client, type=f"{DOMAIN}/healthcheck_ping", check_id=ids[0], kind="ok"))["error"]["code"] == "not_found"
    # Gelöscht: sein Zeitgeber ruft nie mehr
    aioclient_mock.clear_requests()
    aioclient_mock.get(HC, status=200)
    await advance(hass, freezer, 86400)
    assert BS not in calls(aioclient_mock)
    assert hass.data[DATA_SETTINGS].healthchecks == [i for i in hass.data[DATA_SETTINGS].healthchecks if i["id"] != ids[0]]


async def test_removing_a_service_clears_its_failed_life_sign(hass: HomeAssistant, freezer, hass_ws_client, aioclient_mock: AiohttpClientMocker) -> None:
    """Ein entfernter Dienst lässt keinen Befund zurück, der sich nie mehr aufheben liesse (kein Lebenszeichen mehr, das klappen könnte)."""
    aioclient_mock.get(HC, status=404)
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    hid = (await add(client))["result"]["id"]
    await advance(hass, freezer, 2)
    assert [p["subject"] for p in hass.data[DATA_SELFTEST].problems() if p["code"] == "ping_failed"] == [hid]
    assert (await ws(client, type=f"{DOMAIN}/healthcheck_delete", check_id=hid))["success"]
    assert [p for p in hass.data[DATA_SELFTEST].problems() if p["code"] == "ping_failed"] == []


async def test_the_first_ping_after_a_restart_waits_a_little(hass: HomeAssistant, freezer, hass_storage, aioclient_mock: AiohttpClientMocker) -> None:
    """Gespeicherte Einträge senden nach dem Start (HEALTHCHECK_START_DELAY), das letzte Ergebnis kommt aus der Ablage."""
    aioclient_mock.get(HC, status=200)
    hass_storage["alarmageddon.settings"] = {"version": 1, "key": "alarmageddon.settings", "data": {"healthchecks": [{"id": "abc", "url": HC, "fail_suffix": "/fail", "interval": 600}]}}
    hass_storage[HEALTHCHECK_STORE_KEY] = {"version": 1, "key": HEALTHCHECK_STORE_KEY, "data": {"status": {
        "abc": {"at": "2026-11-18T10:00:00+00:00", "sent": "ok", "result": "http", "code": 503}, "kaputt": {"at": "nie"}}}}
    await setup_alarm(hass)
    healthcheck = hass.data[DATA_HEALTHCHECK]
    assert healthcheck.status == {"abc": {"at": "2026-11-18T10:00:00+00:00", "sent": "ok", "result": "http", "code": 503, "test": False}}
    await advance(hass, freezer, HEALTHCHECK_START_DELAY - 5)
    assert calls(aioclient_mock) == []
    await advance(hass, freezer, 10)
    assert calls(aioclient_mock) == [HC]


async def test_health_checks_are_part_of_the_backup(hass: HomeAssistant, hass_ws_client, aioclient_mock: AiohttpClientMocker) -> None:
    """Entscheid des Nutzers: die Einträge mit ihren URLs gehören ins Backup; ein älteres Backup ohne sie lässt sie, wie sie sind."""
    aioclient_mock.get(HC, status=200)
    aioclient_mock.get(BS, status=200)
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    await add(client)
    exported = await backup.async_export(hass, "1.65.0")
    assert exported["settings"]["healthchecks"][0]["url"] == HC
    restored = backup.validate({**exported, "settings": {**exported["settings"], "healthchecks": [{"id": "neu", "url": BS, "fail_suffix": "/fail", "interval": 60}]}}, hass)
    await backup.async_restore(hass, restored)
    await hass.async_block_till_done()
    assert [i["url"] for i in hass.data[DATA_SETTINGS].healthchecks] == [BS]
    old = backup.validate({**exported, "settings": {k: v for k, v in exported["settings"].items() if k != "healthchecks"}}, hass)
    assert old["healthchecks"] is None
    await backup.async_restore(hass, old)
    await hass.async_block_till_done()
    assert [i["url"] for i in hass.data[DATA_SETTINGS].healthchecks] == [BS]


async def test_removing_the_last_system_stops_and_removes_everything(hass: HomeAssistant, hass_storage, hass_ws_client, aioclient_mock: AiohttpClientMocker) -> None:
    aioclient_mock.get(HC, status=200)
    entry = await setup_alarm(hass)
    client = await hass_ws_client(hass)
    await add(client)
    assert await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done()
    assert DATA_HEALTHCHECK not in hass.data and HEALTHCHECK_STORE_KEY not in hass_storage


async def test_the_test_buttons_send_exactly_ok_or_failure(hass: HomeAssistant, freezer, hass_ws_client, aioclient_mock: AiohttpClientMocker) -> None:
    """Wunsch des Nutzers: je Eintrag "Fehler senden" (auch ohne Probleme) und "OK senden" (auch mit Problemen); ohne Zusatz kein Fehlertest."""
    aioclient_mock.get(HC, status=200)
    aioclient_mock.get(f"{HC}/fail", status=200)
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    hid = (await add(client))["result"]["id"]
    await advance(hass, freezer, 2)
    aioclient_mock.clear_requests()
    aioclient_mock.get(HC, status=200)
    aioclient_mock.get(f"{HC}/fail", status=200)
    fail = await ws(client, type=f"{DOMAIN}/healthcheck_ping", check_id=hid, kind="fail")
    assert fail["result"]["status"]["sent"] == "fail" and fail["result"]["status"]["test"] is True
    st.async_note(hass, None, "backup_failed", "auto")
    ok = await ws(client, type=f"{DOMAIN}/healthcheck_ping", check_id=hid, kind="ok")
    assert ok["result"]["status"]["sent"] == "ok"
    assert calls(aioclient_mock)[:2] == [f"{HC}/fail", HC]
    plain = (await add(client, url="https://x.example/ok", fail_suffix=""))["result"]["id"]
    refused = await ws(client, type=f"{DOMAIN}/healthcheck_ping", check_id=plain, kind="fail")
    assert refused["success"] is False and refused["error"]["code"] == "not_found"


# ----- Aktion "HealthCheck melden" (1.77.0, Wunsch des Nutzers 2026-11-22): ersetzt den Alarm-Zusatz im Dienst -----

STEP = {"type": "healthcheck", "check_id": "abc", "suffix": "/2"}


def stored_service(hass_storage, suffix: str = "/fail") -> None:
    hass_storage["alarmageddon.settings"] = {"version": 1, "key": "alarmageddon.settings", "data": {"healthchecks": [
        {"id": "abc", "name": "Haus", "url": HC, "fail_suffix": suffix, "interval": 3600}]}}


def test_the_service_has_no_alarm_suffix_any_more() -> None:
    """Ein "alarm_suffix" aus 1.73.0 bis 1.76.x (auch aus einem Backup) fällt beim Einlesen weg: den Alarm meldet die Aktion."""
    items = valid_healthchecks([{"id": "a", "name": "A", "url": CR, "fail_suffix": "?state=fail", "alarm_suffix": "?state=fail&message=Alarm", "interval": 300}])
    assert items == [{"id": "a", "name": "A", "url": CR, "fail_suffix": "?state=fail", "interval": 300}]


async def test_the_alarm_suffix_and_the_alarm_test_button_are_gone(hass: HomeAssistant, hass_ws_client, aioclient_mock: AiohttpClientMocker) -> None:
    aioclient_mock.get(HC, status=200)
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    refused = await add(client, alarm_suffix="/2")
    assert refused["success"] is False and refused["error"]["code"] == "invalid_format"
    hid = (await add(client))["result"]["id"]
    refused = await ws(client, type=f"{DOMAIN}/healthcheck_ping", check_id=hid, kind="alarm")
    assert refused["success"] is False and refused["error"]["code"] == "invalid_format"


async def test_an_alarm_no_longer_calls_a_service_by_itself(hass: HomeAssistant, freezer, hass_storage, aioclient_mock: AiohttpClientMocker) -> None:
    """Der Takt kennt keinen Alarm mehr: nur das Lebenszeichen im Abstand; was beim Alarm hinausgeht, bestimmt die Aktion."""
    aioclient_mock.get(HC, status=200)
    aioclient_mock.get(f"{HC}/2", status=200)
    stored_service(hass_storage)
    await setup_alarm(hass)
    await advance(hass, freezer, HEALTHCHECK_START_DELAY + 2)
    aioclient_mock.mock_calls.clear()
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    assert hass.states.get(ALARM).state == "triggered"
    await advance(hass, freezer, 30)
    assert calls(aioclient_mock) == []


async def test_the_step_calls_the_service_with_its_suffix_and_logs_it_as_an_action(hass: HomeAssistant, freezer, hass_storage, aioclient_mock: AiohttpClientMocker) -> None:
    """Der Schritt ruft die URL mit seinem Zusatz auf (nicht mit dem Fehler-Zusatz des Dienstes); im Protokoll Art "report", Auslöser "action"."""
    aioclient_mock.get(HC, status=200)
    aioclient_mock.get(f"{HC}/2", status=200)
    stored_service(hass_storage)
    await setup_alarm(hass, workflows={"home": [STEP]})
    await advance(hass, freezer, HEALTHCHECK_START_DELAY + 2)
    aioclient_mock.mock_calls.clear()
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await settle(hass)  # der laufende Alarm hält eine Hintergrundaufgabe bis zum Deaktivieren: nicht auf alle warten
    assert calls(aioclient_mock) == [f"{HC}/2"]
    status = hass.data[DATA_HEALTHCHECK].status["abc"]
    assert status["sent"] == "alarm" and status["result"] == "ok" and status["test"] is False
    kinds = [(e["kind"], e.get("sent"), e["by"]) for e in hass.data[DATA_HEALTHCHECK].log.history("abc", 24, 3600)["events"]]
    assert ("report", "alarm", "action") in kinds


async def test_the_step_never_changes_the_rhythm_of_the_life_signs(hass: HomeAssistant, freezer, hass_storage, aioclient_mock: AiohttpClientMocker) -> None:
    aioclient_mock.get(HC, status=200)
    aioclient_mock.get(f"{HC}/2", status=200)
    stored_service(hass_storage)
    await setup_alarm(hass)
    await advance(hass, freezer, HEALTHCHECK_START_DELAY + 2)
    healthcheck = hass.data[DATA_HEALTHCHECK]
    before = dict(healthcheck._last_auto)
    freezer.tick(timedelta(seconds=100))  # unter der eingefrorenen Zeit gäbe ein verschobener Takt denselben Zeitstempel: erst Zeit vergehen lassen
    assert healthcheck.async_report("abc", "/2") is not None
    await hass.async_block_till_done(wait_background_tasks=True)
    assert healthcheck._last_auto == before


async def test_the_step_in_a_test_run_is_logged_as_a_test(hass: HomeAssistant, freezer, hass_storage, aioclient_mock: AiohttpClientMocker) -> None:
    aioclient_mock.get(HC, status=200)
    aioclient_mock.get(f"{HC}/2", status=200)
    stored_service(hass_storage)
    await setup_alarm(hass)
    await advance(hass, freezer, HEALTHCHECK_START_DELAY + 2)
    healthcheck = hass.data[DATA_HEALTHCHECK]
    assert healthcheck.async_report("abc", "/2", test=True) is not None
    await hass.async_block_till_done(wait_background_tasks=True)
    assert healthcheck.status["abc"]["test"] is True
    assert ("test", "alarm", "test") in [(e["kind"], e.get("sent"), e["by"]) for e in healthcheck.log.history("abc", 24, 3600)["events"]]


@pytest.mark.parametrize("check_id,suffix", [("gibtsnicht", "/2"), ("abc", "?"), ("abc", "ohne-anfang"), ("abc", "")], ids=["Dienst fehlt", "Zusatz ohne Parameter", "Zusatz ohne Anfang", "Zusatz leer"])
async def test_a_step_without_service_or_with_an_unfit_suffix_sends_nothing(hass: HomeAssistant, freezer, hass_storage, aioclient_mock: AiohttpClientMocker, check_id: str, suffix: str) -> None:
    aioclient_mock.get(HC, status=200)
    stored_service(hass_storage)
    await setup_alarm(hass)
    await advance(hass, freezer, HEALTHCHECK_START_DELAY + 2)
    aioclient_mock.mock_calls.clear()
    assert hass.data[DATA_HEALTHCHECK].async_report(check_id, suffix) is None
    await hass.async_block_till_done(wait_background_tasks=True)
    assert calls(aioclient_mock) == []


async def test_a_hanging_service_never_holds_up_the_alarm(hass: HomeAssistant, freezer, hass_storage, aioclient_mock: AiohttpClientMocker, monkeypatch) -> None:
    """
    Sicherheitsregel: der Aufruf der Aktion ist eine eigene Hintergrundaufgabe mit Zeitgrenze; ein Dienst, der nicht antwortet, hält den Alarm nicht auf.
    Der Dienst "hängt" in einem Thread mit echter Zeit (unter der eingefrorenen Zeit endet `asyncio.sleep` und `wait_for` nie): ist der Aufruf keine
    Hintergrundaufgabe, wartet `async_block_till_done` auf ihn, und der Aufruf ist danach schon fertig (die Mutationsprobe sieht das).
    """
    monkeypatch.setattr("custom_components.alarmageddon.healthcheck.HEALTHCHECK_TIMEOUT", 60)
    aioclient_mock.get(HC, status=200)
    finished: list[bool] = []

    async def hang(*_args) -> AiohttpClientMockResponse:
        await hass.loop.run_in_executor(None, time.sleep, 1.0)  # echte Zeit, vom freezer unberührt
        finished.append(True)
        return AiohttpClientMockResponse("GET", f"{HC}/2", status=200)

    aioclient_mock.get(f"{HC}/2", side_effect=hang)
    switch = async_mock_service(hass, "switch", "turn_on")
    stored_service(hass_storage)
    await setup_alarm(hass, workflows={"home": [STEP, {"type": "action", "action": "switch.turn_on", "target": ["switch.sirene"]}]})
    await advance(hass, freezer, HEALTHCHECK_START_DELAY + 2)
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await settle(hass)  # nicht async_block_till_done: der laufende Alarm hält eine Aufgabe bis zum Deaktivieren
    assert f"{HC}/2" in calls(aioclient_mock), "der Aufruf der Aktion ist hinausgegangen"
    assert finished == [], "der Aufruf läuft noch: nichts hat auf ihn gewartet"
    assert len(switch) == 1, "die Sirene danach schaltet sofort, ohne auf den Dienst zu warten"
    assert hass.states.get(ALARM).state == "triggered"
    for _ in range(100):  # der hängende Aufruf endet nach einer Sekunde echter Zeit (unter der eingefrorenen Zeit endet asyncio.sleep nie)
        if finished:
            break
        await hass.loop.run_in_executor(None, time.sleep, 0.05)
    assert finished == [True]


@pytest.mark.parametrize("name", ["valid_step", "valid_after_step", "valid_armed_step", "valid_report_step", "valid_disarmed_step", "valid_arming_step", "valid_entry_step"])
def test_the_step_is_possible_in_every_list_of_the_actions_and_in_groups(name: str) -> None:
    """Überall, wo Aktionen laufen (Alarm, danach, scharf, Verzögerungen, deaktiviert, stiller Alarm), auch in einer Gruppe; nie in der Überwachung."""
    from custom_components.alarmageddon import schemas

    check = getattr(schemas, name)
    assert check(STEP) == STEP
    group = check({"type": "group", "mode": "count", "count": 2, "steps": [STEP]})
    assert group["steps"] == [STEP]
    with pytest.raises(vol.Invalid):
        schemas.MONITOR_STEP(STEP)


@pytest.mark.parametrize("bad", [{"suffix": ""}, {"suffix": "ohne-anfang"}, {"suffix": "/mit leerzeichen"}, {"suffix": "/" + "x" * 200}, {"check_id": "ABC"}, {"check_id": "x" * 17}, {"check_id": ""}, {"suffix": None}])
def test_the_step_checks_its_values(bad: dict[str, Any]) -> None:
    from custom_components.alarmageddon.schemas import valid_step

    with pytest.raises(vol.Invalid):
        valid_step({**STEP, **bad})
    assert valid_step({**STEP, "suffix": "?state=fail&message=Alarm+triggered"})["suffix"] == "?state=fail&message=Alarm+triggered"


async def test_the_step_is_part_of_the_backup_and_comes_back(hass: HomeAssistant, hass_storage, aioclient_mock: AiohttpClientMocker) -> None:
    aioclient_mock.get(HC, status=200)
    stored_service(hass_storage)
    entry = await setup_alarm(hass, workflows={"home": [STEP]}, workflows_after={"home": [STEP]})
    exported = await backup.async_export(hass, "1.77.0")
    system = exported["systems"][0]["options"]
    assert system["workflows"]["home"] == [STEP] and system["workflows_after"]["home"] == [STEP]
    restored = backup.validate(exported, hass)
    assert restored["systems"][0]["options"]["workflows"]["home"] == [STEP]
    broken = {**exported, "systems": [{**exported["systems"][0], "options": {**system, "workflows": {"home": [{**STEP, "suffix": "ohne-anfang"}]}}}]}
    with pytest.raises(vol.Invalid):
        backup.validate(broken, hass)
    assert entry.options["workflows"]["home"] == [STEP]


async def test_the_selftest_finds_a_step_without_service_or_with_an_unfit_suffix(hass: HomeAssistant, hass_storage) -> None:
    """Der Dienst wurde gelöscht (oder ein Backup kam ohne ihn), oder der Zusatz ergibt keine gültige Adresse: der Alarm meldet dann nichts."""
    stored_service(hass_storage)
    await setup_alarm(hass, workflows={"home": [STEP, {**STEP, "check_id": "gibtsnicht"}, {**STEP, "suffix": "?"}]})
    selftest = hass.data[DATA_SELFTEST]
    selftest.async_run()
    found = {(p["subject"], p["reason"]) for p in selftest.problems() if p["code"] == "healthcheck_missing"}
    assert found == {("gibtsnicht", "missing"), ("abc", "suffix")}
    assert all(p["places"][0]["list"] == "alarm" for p in selftest.problems() if p["code"] == "healthcheck_missing")
    assert not [p for p in selftest.problems() if p["code"] == "healthcheck_missing" and p["subject"] == "abc" and p["reason"] == "missing"]


# ----- Link zur Seite des Dienstes (1.76.0, Wunsch des Nutzers 2026-11-22): freiwillig, nur http oder https -----


def test_page_url_is_optional_and_only_http_or_https() -> None:
    """Der Link wird im Panel zum Link und zur Kopierzeile: nur http(s) mit Rechnername bleibt, alles andere (javascript:, ftp:, Leerzeichen) fällt weg; leer fehlt ganz."""
    items = valid_healthchecks([
        {"id": "a", "name": "A", "url": CR, "page_url": "https://cronitor.io/app", "interval": 300},
        {"id": "b", "name": "B", "url": CR, "page_url": "javascript:alert(1)", "interval": 300},
        {"id": "c", "name": "C", "url": CR, "page_url": "ftp://x.example/", "interval": 300},
        {"id": "d", "name": "D", "url": CR, "page_url": "https://x.example/ mit leerzeichen", "interval": 300},
        {"id": "e", "name": "E", "url": CR, "page_url": "", "interval": 300},
    ])
    assert [i.get("page_url") for i in items] == ["https://cronitor.io/app", None, None, None, None]
    # fehlt der Schlüssel oder ist er keine Zeichenfolge, bleibt der Eintrag ohne Link
    more = valid_healthchecks([{"id": "f", "name": "F", "url": CR, "interval": 300}, {"id": "g", "name": "G", "url": CR, "page_url": 5, "interval": 300}])
    assert [i.get("page_url") for i in more] == [None, None]


async def test_page_url_is_saved_changed_and_cleared(hass: HomeAssistant, freezer, hass_ws_client, aioclient_mock: AiohttpClientMocker) -> None:
    aioclient_mock.get(HC, status=200)
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    bad = await add(client, page_url="javascript:alert(1)")
    assert bad["success"] is False and bad["error"]["code"] == "invalid_page_url"
    assert (await add(client, page_url="cronitor.io/ohne-schema"))["error"]["code"] == "invalid_page_url"
    created = await add(client, page_url=" https://healthchecks.io/accounts/login/ ")
    assert created["success"] and created["result"]["healthchecks"][0]["page_url"] == "https://healthchecks.io/accounts/login/"
    hid = created["result"]["id"]
    # ohne Angabe beim Bearbeiten wird der Link entfernt (das Formular sendet immer alles)
    cleared = await add(client, check_id=hid)
    assert cleared["success"] and "page_url" not in cleared["result"]["healthchecks"][0]
    # ein Dienst ohne Link bleibt ohne Link
    assert "page_url" not in (await add(client))["result"]["healthchecks"][1]


# ----- Letzter erfolgreicher Aufruf (1.160.0, Wunsch des Nutzers 2026-12-06: die Liste nennt ihn statt der URL) -----

async def test_the_list_names_the_last_successful_call_and_keeps_it_when_one_fails(hass: HomeAssistant, freezer, hass_ws_client, aioclient_mock: AiohttpClientMocker) -> None:
    """Ein erfolgreicher Aufruf setzt `last_ok`; ein gescheiterter danach lässt ihn stehen; `data` liefert ihn je Dienst."""
    aioclient_mock.get(HC, status=200)
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    saved = await add(client)
    hid = saved["result"]["id"]
    await advance(hass, freezer, 2)
    healthcheck = hass.data[DATA_HEALTHCHECK]
    first = healthcheck.last_ok[hid]
    assert first == healthcheck.status[hid]["at"]
    aioclient_mock.clear_requests()
    aioclient_mock.get(HC, status=503)
    await advance(hass, freezer, 301)
    assert healthcheck.status[hid]["result"] == "http" and healthcheck.last_ok[hid] == first
    data = await ws(client, type=f"{DOMAIN}/data")
    item = next(i for i in data["result"]["healthchecks"] if i["id"] == hid)
    assert item["last_ok"] == first and item["status"]["result"] == "http"


async def test_the_last_successful_call_survives_a_restart_and_goes_with_the_service(hass: HomeAssistant, freezer, hass_storage, hass_ws_client, aioclient_mock: AiohttpClientMocker) -> None:
    """`last_ok` steht in der Ablage (ein beschädigter Wert fällt weg); bis 1.159.x zählt ein erfolgreicher letzter Aufruf; ein entfernter Dienst nimmt ihn mit."""
    aioclient_mock.get(HC, status=503)
    hass_storage["alarmageddon.settings"] = {"version": 1, "key": "alarmageddon.settings", "data": {"healthchecks": [
        {"id": "abc", "url": HC, "fail_suffix": "/fail", "interval": 600}, {"id": "def", "url": BS, "fail_suffix": "", "interval": 600}]}}
    hass_storage[HEALTHCHECK_STORE_KEY] = {"version": 1, "key": HEALTHCHECK_STORE_KEY, "data": {
        "status": {"abc": {"at": "2026-11-18T10:00:00+00:00", "sent": "ok", "result": "http", "code": 503},
                   "def": {"at": "2026-11-18T09:00:00+00:00", "sent": "ok", "result": "ok", "code": 200}},
        "last_ok": {"abc": "2026-11-18T08:00:00+00:00", "kaputt": "nie", "xyz": 5}}}
    await setup_alarm(hass)
    healthcheck = hass.data[DATA_HEALTHCHECK]
    assert healthcheck.last_ok == {"abc": "2026-11-18T08:00:00+00:00", "def": "2026-11-18T09:00:00+00:00"}
    client = await hass_ws_client(hass)
    assert (await ws(client, type=f"{DOMAIN}/healthcheck_delete", check_id="abc"))["success"]
    assert "abc" not in healthcheck.last_ok
    await healthcheck.async_stop()
    assert hass_storage[HEALTHCHECK_STORE_KEY]["data"]["last_ok"] == {"def": "2026-11-18T09:00:00+00:00"}


async def test_a_call_running_while_the_last_system_is_removed_writes_nothing_afterwards(hass: HomeAssistant, freezer, hass_storage, aioclient_mock: AiohttpClientMocker) -> None:
    """
    Review 2026-12-14, SVC-3: ein Lebenszeichen, dessen Antwort erst nach dem Entfernen der letzten Anlage kommt, schreibt mit der gestoppten
    Instanz nichts mehr; bis 2.17.x legte es Stand und Protokoll der HealthCheck-Dienste wieder an.
    """
    release = asyncio.Event()

    async def slow(*_args) -> AiohttpClientMockResponse:
        await release.wait()
        return AiohttpClientMockResponse("GET", HC, status=200)

    aioclient_mock.get(HC, side_effect=slow)
    hass_storage["alarmageddon.settings"] = {"version": 1, "key": "alarmageddon.settings", "data": {"healthchecks": [
        {"id": "abc", "name": "Haus", "url": HC, "fail_suffix": "/fail", "interval": 300}]}}
    entry = await setup_alarm(hass)
    freezer.tick(timedelta(seconds=HEALTHCHECK_START_DELAY + 2))
    async_fire_time_changed(hass)
    await settle(hass)
    assert calls(aioclient_mock) == [HC]  # läuft und wartet auf die Antwort
    await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done()
    assert f"{DOMAIN}.healthcheck" not in hass_storage and f"{DOMAIN}.healthcheck_log" not in hass_storage
    release.set()
    await advance(hass, freezer, 10)  # Stand: Store.async_delay_save(…, 5)
    await advance(hass, freezer, 700)  # Protokoll: HEALTHLOG_SAVE_DELAY
    assert f"{DOMAIN}.healthcheck" not in hass_storage and f"{DOMAIN}.healthcheck_log" not in hass_storage
