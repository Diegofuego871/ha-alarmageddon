"""
1.102.0 (Entscheide des Nutzers 2026-11-29): Empfangsprüfung. Stufen, Frist, Wiederholung, Selbsttest-Befund, Sicherheit und Haltung.

Die Zeiten sind gekürzt (`WAITS`, Frist und Abstand der Wiederholung gepatcht); die Prüfung läuft sonst unverändert in der Ereignisschleife.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import timedelta
from typing import Any

import pytest
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.alarmageddon import delivery as dv
from custom_components.alarmageddon.const import DATA_DELIVERY, DATA_HEALTHCHECK, DATA_RECIPIENT_GROUPS, ICON_URL_PATH

from .conftest import setup_alarm
from .test_selftest_groups import _group
from .test_selftest import codes, selftest

GROUP = "notify.familie"
PHONE = "notify.mobile_app_anna"
TRACKER = "device_tracker.anna"


class Phone:
    """Ein Handy im Test: nimmt die Meldungen an und antwortet je nach Einstellung."""

    def __init__(self, hass: HomeAssistant, name: str = "anna") -> None:
        self.hass = hass
        self.calls: list[dict[str, Any]] = []
        self.answer: dict[str, Any] = {}  # "request_location_update" -> True / "image" -> True / "action" -> True
        self.fail = False
        self.hang = False
        hass.services.async_register("notify", f"mobile_app_{name}", self._handle)

    async def _handle(self, call: ServiceCall) -> None:
        self.calls.append(dict(call.data))
        if self.hang:
            await asyncio.sleep(3600)
        if self.fail:
            raise RuntimeError("secret-detail-of-the-device")
        data = call.data
        if data.get("message") == "request_location_update" and self.answer.get("location"):
            self.hass.states.async_set(TRACKER, f"home{len(self.calls)}")
        if (data.get("data") or {}).get("image") and self.answer.get("image"):
            url = data["data"]["image"]
            token = url.rsplit("/", 1)[1].removesuffix(".png")
            self.hass.data[DATA_DELIVERY].hit(token)
        if (data.get("data") or {}).get("actions") and self.answer.get("action"):
            action = data["data"]["actions"][0]["action"]
            self.hass.bus.async_fire("ios.notification_action_fired", {"actionName": action})

    def messages(self, text: str) -> list[dict[str, Any]]:
        return [c for c in self.calls if c.get("message") == text]

    def stages(self) -> list[int]:
        out = []
        for call in self.calls:
            data = call.get("data") or {}
            if call.get("message") == "request_location_update":
                out.append(1)
            elif data.get("image"):
                out.append(2)
            elif data.get("actions"):
                out.append(3)
        return out


@pytest.fixture(autouse=True)
def fast(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(dv, "WAITS", (0.05, 0.05, 0.05))
    monkeypatch.setattr(dv, "fail_after_seconds", lambda cfg: 0.6)
    monkeypatch.setattr(dv, "retry_interval", lambda cfg: 0.2 if cfg["repeat"]["enabled"] else None)
    monkeypatch.setattr(dv, "SEND_TIMEOUT", 0.2)
    monkeypatch.setattr(dv, "CLEAR_AGAIN", (0.05, 0.1))


async def build(hass: HomeAssistant, members: list[str] | None = None, tracker: bool = True, **config: Any) -> tuple[dv.DeliveryCheck, Phone]:
    await setup_alarm(hass)
    hass.config.external_url = "https://alarm.example.test"
    entry = MockConfigEntry(domain="mobile_app", data={"device_name": "Anna"})
    entry.add_to_hass(hass)
    if tracker:
        er.async_get(hass).async_get_or_create("device_tracker", "mobile_app", "anna", config_entry=entry, suggested_object_id="anna")
        hass.states.async_set(TRACKER, "home")
    phone = Phone(hass)
    await _group(hass, "Familie", members or [PHONE])
    check: dv.DeliveryCheck = hass.data[DATA_DELIVERY]
    await check.async_set_config(GROUP, {"enabled": True, "rhythm": "monthly", "weekday": 6, "time": "10:00", "stages": [1, 2, 3], "fail_after": {"value": 3, "unit": "hours"}, "repeat": {"enabled": True, "count": 3}, **config})
    return check, phone


async def finish(hass: HomeAssistant, check: dv.DeliveryCheck) -> None:
    for _ in range(200):
        if GROUP not in check._runs:
            break
        await asyncio.sleep(0.05)
    assert GROUP not in check._runs
    await hass.async_block_till_done()


def state_of(check: dv.DeliveryCheck, member: str = PHONE) -> dict[str, Any]:
    return check.groups[GROUP]["members"][member]


# ----- Stufen -----


async def test_stage_one_confirms_a_phone_that_answers_the_silent_command(hass: HomeAssistant) -> None:
    check, phone = await build(hass)
    phone.answer["location"] = True
    assert check.async_run(GROUP) is None
    await finish(hass, check)
    assert state_of(check)["state"] == "ok" and state_of(check)["stage"] == 1
    assert phone.stages() == [1]  # nichts Sichtbares gesendet
    assert check.log.entries[-1]["r"] == "ok" and check.log.entries[-1]["s"] == 1 and check.log.entries[-1]["b"] == "test"


async def test_stage_two_confirms_when_the_phone_loads_the_image(hass: HomeAssistant) -> None:
    check, phone = await build(hass)
    phone.answer["image"] = True
    check.async_run(GROUP)
    await finish(hass, check)
    assert state_of(check)["state"] == "ok" and state_of(check)["stage"] == 2
    assert phone.stages() == [1, 2]
    image = next(c for c in phone.calls if (c.get("data") or {}).get("image"))["data"]
    assert image["image"].startswith("https://alarm.example.test/api/alarmageddon/probe/") and image["image"].endswith(".png")
    assert image["push"] == {"interruption-level": "passive"}  # leise: kein Banner, kein Ton (Entscheid des Nutzers 2026-11-29)
    assert {c["data"]["tag"].rsplit("-", 1)[1] for c in phone.messages("clear_notification")} == {"image"}  # und nach der Bestätigung sofort wieder abgeräumt


async def test_stage_three_confirms_with_the_push_action_and_clears_the_messages(hass: HomeAssistant) -> None:
    check, phone = await build(hass)
    phone.answer["action"] = True
    check.async_run(GROUP)
    await finish(hass, check)
    assert state_of(check)["state"] == "ok" and state_of(check)["stage"] == 3
    assert phone.stages() == [1, 2, 3]
    clears = phone.messages("clear_notification")
    assert {c["data"]["tag"].rsplit("-", 1)[1] for c in clears} == {"image", "action"}  # beide Meldungen werden abgeräumt


async def test_the_messages_name_the_sender_not_the_group_and_say_why_they_come(hass: HomeAssistant) -> None:
    """1.104.0 (Meldung des Nutzers 2026-11-29): der Gruppenname stand doppelt in Titel und Untertitel und sagt dem Empfänger nichts."""
    check, phone = await build(hass)
    phone.answer["action"] = True
    check.async_run(GROUP)
    await finish(hass, check)
    sent = [c for c in phone.calls if (c.get("data") or {}).get("image") or (c.get("data") or {}).get("actions")]
    assert len(sent) >= 2
    for call in sent:
        assert call["data"]["subtitle"] == dv.SUBTITLE == "Alarmageddon"
        assert call["data"]["icon_url"] == ICON_URL_PATH  # wie jede Meldung der Integration: das Symbol von Alarmageddon links (Meldung des Nutzers 2026-11-30)
        assert GROUP not in call["title"] and GROUP not in call["message"] and "·" not in call["title"]
    action = next(c for c in sent if c["data"].get("actions"))
    assert "regelmässigen Abständen" in action["message"] or "regular intervals" in action["message"]


async def test_the_android_action_event_confirms_too(hass: HomeAssistant) -> None:
    check, phone = await build(hass, stages=[3])

    async def handler(call: ServiceCall) -> None:
        phone.calls.append(dict(call.data))
        if (call.data.get("data") or {}).get("actions"):
            hass.bus.async_fire("mobile_app_notification_action", {"action": call.data["data"]["actions"][0]["action"]})

    hass.services.async_register("notify", "mobile_app_anna", handler)
    check.async_run(GROUP)
    await finish(hass, check)
    assert state_of(check)["state"] == "ok" and state_of(check)["stage"] == 3


async def test_a_foreign_action_name_does_not_confirm(hass: HomeAssistant) -> None:
    check, phone = await build(hass, stages=[3])

    async def handler(call: ServiceCall) -> None:
        phone.calls.append(dict(call.data))
        hass.bus.async_fire("ios.notification_action_fired", {"actionName": "SOMETHING_ELSE"})

    hass.services.async_register("notify", "mobile_app_anna", handler)
    check.async_run(GROUP)
    await finish(hass, check)
    assert state_of(check)["state"] == "failed"


async def test_only_the_chosen_stages_are_used(hass: HomeAssistant) -> None:
    check, phone = await build(hass, stages=[2])
    check.async_run(GROUP)
    await finish(hass, check)
    assert set(phone.stages()) == {2}


async def test_a_device_without_a_location_entity_skips_stage_one(hass: HomeAssistant) -> None:
    check, phone = await build(hass, tracker=False)
    phone.answer["image"] = True
    check.async_run(GROUP)
    await finish(hass, check)
    assert phone.stages() == [2] and state_of(check)["stage"] == 2


async def test_without_an_external_address_stage_two_is_skipped(hass: HomeAssistant) -> None:
    check, phone = await build(hass)
    hass.config.external_url = None
    hass.config.internal_url = None
    phone.answer["action"] = True
    check.async_run(GROUP)
    await finish(hass, check)
    assert 2 not in phone.stages() and state_of(check)["stage"] == 3


# ----- Ausfall, Frist, Wiederholung -----


async def test_no_answer_is_a_failure_with_a_finding_and_the_healthcheck_reports_it(hass: HomeAssistant) -> None:
    check, phone = await build(hass)
    check.async_run(GROUP)
    await finish(hass, check)
    assert state_of(check)["state"] == "failed"
    assert check.log.entries[-1]["r"] == "failed"
    selftest(hass).async_run()
    assert ("delivery_failed", PHONE) in codes(hass)
    healthcheck = hass.data.get(DATA_HEALTHCHECK)
    if healthcheck is not None:
        assert healthcheck.failing() is True  # wie jeder negative Befund


async def test_the_finding_goes_away_when_the_phone_answers_again(hass: HomeAssistant) -> None:
    check, phone = await build(hass)
    check.async_run(GROUP)
    await finish(hass, check)
    selftest(hass).async_run()
    assert ("delivery_failed", PHONE) in codes(hass)
    phone.answer["location"] = True
    check.async_run(GROUP)
    await finish(hass, check)
    selftest(hass).async_run()
    assert ("delivery_failed", PHONE) not in codes(hass)


async def test_the_quiet_stages_repeat_inside_the_limit_but_never_the_push_action(hass: HomeAssistant) -> None:
    check, phone = await build(hass)
    check.async_run(GROUP)
    await finish(hass, check)
    stages = phone.stages()
    assert stages.count(3) == 1
    assert stages.count(1) >= 2 and stages.count(2) >= 2


async def test_the_whole_check_ends_with_the_limit(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch) -> None:
    check, phone = await build(hass)
    monkeypatch.setattr(dv, "WAITS", (30, 30, 30))  # die Wartezeiten sind viel länger als die Frist (0,6 s): sie werden gekürzt
    loop = asyncio.get_running_loop()
    began = loop.time()
    check.async_run(GROUP)
    await finish(hass, check)
    assert loop.time() - began < 3
    assert state_of(check)["state"] == "failed"


async def test_the_switch_off_means_no_repeat(hass: HomeAssistant) -> None:
    check, phone = await build(hass, repeat={"enabled": False, "count": 3})
    check.async_run(GROUP)
    await finish(hass, check)
    assert phone.stages() == [1, 2, 3] and state_of(check)["state"] == "failed"


async def test_the_quiet_stages_repeat_at_most_the_chosen_number_of_times(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch) -> None:
    """Die Frist ist 1,5 s, der Abstand 0,2 s: ohne Obergrenze gäbe es etwa fünf Wiederholungen; mit 1 nur eine."""
    monkeypatch.setattr(dv, "fail_after_seconds", lambda cfg: 1.5)
    check, phone = await build(hass, expert=True, repeat={"enabled": True, "count": 1})
    check.async_run(GROUP)
    await finish(hass, check)
    stages = phone.stages()
    assert stages.count(1) == 2 and stages.count(2) == 2 and stages.count(3) == 1  # erster Durchlauf plus genau eine Wiederholung


async def test_the_rounds_start_at_fixed_distances_and_never_drift_by_the_waits(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch) -> None:
    """Die Wiederholungen verteilen sich über die Frist (Entscheid 2026-11-30): Runde k beginnt k Abstände nach dem Start, nicht nach dem Ende der vorigen Runde."""
    monkeypatch.setattr(dv, "fail_after_seconds", lambda cfg: 1.3)
    monkeypatch.setattr(dv, "retry_interval", lambda cfg: 0.4)
    check, phone = await build(hass, expert=True, repeat={"enabled": True, "count": 2})
    loop = asyncio.get_running_loop()
    times: list[float] = []
    original = check._notify

    async def spy(member: str, payload: dict[str, Any], *rest: Any) -> bool:
        if payload.get("message") == "request_location_update":
            times.append(loop.time())
        return await original(member, payload, *rest)

    monkeypatch.setattr(check, "_notify", spy)
    check.async_run(GROUP)
    await finish(hass, check)
    assert len(times) == 3
    gaps = [b - a for a, b in zip(times, times[1:])]
    assert all(0.35 < g < 0.5 for g in gaps), gaps  # je 0,4 s, nicht 0,4 s plus die Wartezeiten der Stufen (0,15 s)


async def test_a_phone_that_answers_late_inside_the_limit_is_confirmed(hass: HomeAssistant) -> None:
    check, phone = await build(hass)
    check.async_run(GROUP)
    await asyncio.sleep(0.35)
    phone.answer["location"] = True  # beim nächsten Versuch meldet es sich
    await finish(hass, check)
    assert state_of(check)["state"] == "ok"


async def test_a_second_run_of_the_same_group_is_refused_and_stop_ends_the_run(hass: HomeAssistant) -> None:
    check, phone = await build(hass)
    assert check.async_run(GROUP) is None
    assert check.async_run(GROUP) == "running"
    check.async_stop_run(GROUP)
    await finish(hass, check)
    assert check.async_run("notify.unbekannt") == "unknown"
    await check.async_set_config(GROUP, {"enabled": False})
    assert check.async_run(GROUP) == "off"


# ----- Haltung: nichts hält etwas auf -----


async def test_a_failing_service_never_breaks_the_check_or_leaks_its_error(hass: HomeAssistant, caplog: pytest.LogCaptureFixture) -> None:
    check, phone = await build(hass)
    phone.fail = True
    caplog.set_level(logging.DEBUG)
    check.async_run(GROUP)
    await finish(hass, check)
    assert state_of(check)["state"] == "failed"
    assert "secret-detail-of-the-device" not in caplog.text


async def test_a_hanging_service_does_not_hold_the_check_longer_than_its_limit(hass: HomeAssistant) -> None:
    check, phone = await build(hass)
    phone.hang = True
    loop = asyncio.get_running_loop()
    began = loop.time()
    check.async_run(GROUP)
    await finish(hass, check)
    assert loop.time() - began < 5
    assert state_of(check)["state"] == "failed"


async def test_a_missing_service_is_a_failure_not_an_exception(hass: HomeAssistant) -> None:
    check, phone = await build(hass)
    hass.services.async_remove("notify", "mobile_app_anna")
    check.async_run(GROUP)
    await finish(hass, check)
    assert state_of(check)["state"] == "failed"


async def test_members_without_proof_of_delivery_are_not_checkable_never_failed(hass: HomeAssistant) -> None:
    check, phone = await build(hass, members=[PHONE, "notify.telegram_bot"])
    hass.services.async_register("notify", "telegram_bot", lambda call: None)
    phone.answer["location"] = True
    check.async_run(GROUP)
    await finish(hass, check)
    assert state_of(check, "notify.telegram_bot")["state"] == "na"
    assert check.log.entries[-1]["r"] in ("na", "ok")
    selftest(hass).async_run()
    assert not any(code == "delivery_failed" for code, _ in codes(hass))


async def test_one_failing_device_does_not_stop_the_others(hass: HomeAssistant) -> None:
    check, phone = await build(hass, members=[PHONE, "notify.mobile_app_bert"])
    bert = Phone(hass, "bert")
    bert.fail = True
    phone.answer["location"] = True
    check.async_run(GROUP)
    await finish(hass, check)
    assert state_of(check)["state"] == "ok" and state_of(check, "notify.mobile_app_bert")["state"] == "failed"


async def test_a_crash_inside_one_device_check_is_contained(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch) -> None:
    check, phone = await build(hass, members=[PHONE, "notify.mobile_app_bert"])
    Phone(hass, "bert")
    original = check._check_member

    async def broken(service: str, member: str, cfg: dict[str, Any], by: str) -> None:
        if member == "notify.mobile_app_bert":
            raise ValueError("boom-secret")
        await original(service, member, cfg, by)

    monkeypatch.setattr(check, "_check_member", broken)
    phone.answer["location"] = True
    check.async_run(GROUP)
    await finish(hass, check)
    assert state_of(check)["state"] == "ok"


# ----- Bild: Adresse, Code, Sicherheit -----


async def test_the_image_is_always_a_real_png_and_an_unknown_code_changes_nothing(hass: HomeAssistant, hass_client_no_auth: Any) -> None:
    check, phone = await build(hass)
    client = await hass_client_no_auth()
    response = await client.get("/api/alarmageddon/probe/does-not-exist.png")
    assert response.status == 200 and response.headers["Content-Type"] == "image/png"
    body = await response.read()
    assert body[:8] == b"\x89PNG\r\n\x1a\n" and response.headers["Cache-Control"] == "no-store"
    assert not check.log.entries


async def test_the_code_is_valid_only_during_the_check_and_only_after_stage_two_was_sent(hass: HomeAssistant, hass_client_no_auth: Any) -> None:
    check, phone = await build(hass, stages=[2, 3])
    seen: dict[str, str] = {}

    async def handler(call: ServiceCall) -> None:
        phone.calls.append(dict(call.data))
        if (call.data.get("data") or {}).get("image"):
            seen["token"] = call.data["data"]["image"].rsplit("/", 1)[1].removesuffix(".png")

    hass.services.async_register("notify", "mobile_app_anna", handler)
    check.async_run(GROUP)
    await asyncio.sleep(0.1)
    assert check.hit("nope") is False
    client = await hass_client_no_auth()
    await client.get(f"/api/alarmageddon/probe/{seen['token']}.png")
    await finish(hass, check)
    assert state_of(check)["state"] == "ok" and state_of(check)["stage"] == 2
    assert check.hit(seen["token"]) is False  # nach der Prüfung gilt der Code nicht mehr
    assert check._tokens == {}


async def test_nothing_secret_is_logged_or_stored(hass: HomeAssistant, caplog: pytest.LogCaptureFixture) -> None:
    check, phone = await build(hass)
    caplog.set_level(logging.DEBUG)
    phone.fail = True
    check.async_run(GROUP)
    await finish(hass, check)
    sent = [c for c in phone.calls if (c.get("data") or {}).get("image") or (c.get("data") or {}).get("actions")]
    text = str(check._data()) + str(check.log.entries) + str(check.status(GROUP)) + str(check.problems()) + caplog.text
    for call in sent:
        data = call["data"]
        if data.get("image"):
            assert data["image"] not in text and data["image"].rsplit("/", 1)[1] not in text
        for item in data.get("actions") or []:
            assert item["action"] not in text


# ----- Zeitplan, Einstellungen, Aufräumen -----


async def test_a_due_slot_starts_one_run_and_is_never_run_twice(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch) -> None:
    check, phone = await build(hass)
    started: list[tuple[str, str]] = []
    monkeypatch.setattr(check, "_start", lambda service, by, only: started.append((service, by)))
    monkeypatch.setattr(dv, "due_slot", lambda cfg, group, now, tz: __import__("datetime").datetime(2026, 1, 4, 9, tzinfo=__import__("datetime").timezone.utc))
    check._tick()
    assert started == [(GROUP, "cycle")] and check.groups[GROUP]["done_slot"]
    monkeypatch.setattr(dv, "due_slot", lambda cfg, group, now, tz: None)
    check._tick()
    assert len(started) == 1


async def test_switching_on_starts_the_schedule_now_and_a_removed_group_takes_everything_with_it(hass: HomeAssistant) -> None:
    check, phone = await build(hass)
    assert check.groups[GROUP]["armed_from"]
    phone.answer["location"] = True
    check.async_run(GROUP)
    await finish(hass, check)
    assert check.log.entries
    await check.async_forget(GROUP)
    assert GROUP not in check.groups and not check.log.entries and GROUP not in check.settings.delivery


async def test_the_state_survives_a_restart_and_a_broken_stored_value_is_ignored(hass: HomeAssistant) -> None:
    check, phone = await build(hass)
    phone.answer["location"] = True
    check.async_run(GROUP)
    await finish(hass, check)
    stored = check._data()
    stored["groups"]["notify.kaputt"] = {"members": "no", "armed_from": 5}
    stored["groups"][3] = {}
    fresh = dv.DeliveryCheck(hass, check.settings)
    fresh._store.async_load = lambda: asyncio.sleep(0, result=stored)  # type: ignore[method-assign]
    await fresh.async_load()
    assert fresh.groups[GROUP]["members"][PHONE]["state"] == "ok"
    assert fresh.groups["notify.kaputt"]["members"] == {}


async def test_overdue_is_reported_only_for_a_slot_that_was_never_handled(hass: HomeAssistant) -> None:
    from datetime import timedelta

    from homeassistant.util import dt as dt_util

    check, phone = await build(hass)
    assert check.overdue() == []
    check.groups[GROUP]["armed_from"] = (dt_util.utcnow() - timedelta(days=90)).isoformat()
    check.groups[GROUP]["done_slot"] = None
    assert [g["group"] for g in check.overdue()] == [GROUP]
    check.groups[GROUP]["done_slot"] = dt_util.utcnow().isoformat()
    assert check.overdue() == []


async def test_the_image_does_not_confirm_before_stage_two_was_sent(hass: HomeAssistant) -> None:
    check, phone = await build(hass, stages=[3])
    hits: list[bool] = []

    async def handler(call: ServiceCall) -> None:
        phone.calls.append(dict(call.data))
        # Ergebnis nur merken: ein `assert` hier finge die Empfangsprüfung ab (jeder Fehler eines Geräts bleibt bei ihm)
        hits.append(check.hit(next(iter(check._tokens))))

    hass.services.async_register("notify", "mobile_app_anna", handler)
    check.async_run(GROUP)
    await finish(hass, check)
    assert hits and not any(hits), hits  # Stufe 2 wurde nie gesendet: ein Code allein bestätigt nichts
    assert state_of(check)["state"] == "failed"


# ----- Meldungsart "Empfangsprüfung" (1.102.0): eigene Karte unter den Wartungsmeldungen -----


async def _fail_once(hass: HomeAssistant, **types: Any) -> tuple[dv.DeliveryCheck, list[Any]]:
    from pytest_homeassistant_custom_component.common import async_mock_service

    from .test_selftest import notify_settings

    check, phone = await build(hass)
    sent = async_mock_service(hass, "notify", "wartung")
    await notify_settings(hass, maintenance_targets=["notify.wartung"], types=types)
    check.async_run(GROUP)
    await finish(hass, check)
    selftest(hass).async_run()
    await hass.async_block_till_done()
    return check, sent


async def test_a_failed_device_goes_out_as_its_own_message_type_to_the_maintenance_recipients(hass: HomeAssistant) -> None:
    _, sent = await _fail_once(hass)
    assert len(sent) == 1
    assert "📡" in sent[0].data["title"] and "anna" in sent[0].data["message"]
    assert "Self-test" not in sent[0].data["title"] and "Selbsttest" not in sent[0].data["title"]


async def test_the_reception_message_has_its_own_switch_independent_of_the_self_test(hass: HomeAssistant) -> None:
    _, sent = await _fail_once(hass, delivery={"enabled": False})
    assert sent == []  # aus: keine Meldung; der Befund steht trotzdem im Selbsttest
    assert ("delivery_failed", PHONE) in codes(hass)


async def test_the_reception_message_goes_out_even_when_the_self_test_message_is_off(hass: HomeAssistant) -> None:
    _, sent = await _fail_once(hass, selftest={"enabled": False})
    assert len(sent) == 1 and "📡" in sent[0].data["title"]


async def test_the_reception_finding_is_reported_only_once_until_it_was_fixed(hass: HomeAssistant) -> None:
    check, sent = await _fail_once(hass)
    selftest(hass).async_run()
    await hass.async_block_till_done()
    assert len(sent) == 1
    check.async_run(GROUP)
    await finish(hass, check)
    selftest(hass).async_run()
    await hass.async_block_till_done()
    assert len(sent) == 1  # nichts Neues: dasselbe Gerät bleibt ausgefallen, kein zweites Mal


# ----- Eigener Abstand (1.104.0, Wunsch des Nutzers 2026-11-29: "einmal in der Minute prüfen") -----


async def test_an_interval_of_one_minute_starts_a_check_every_minute_but_never_two_at_once(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch) -> None:
    import datetime as dt

    check, phone = await build(hass, rhythm="interval", every={"value": 1, "unit": "minutes"})
    started: list[tuple[str, str]] = []
    monkeypatch.setattr(check, "_start", lambda service, by, only: started.append((service, by)))
    moment = {"now": dt.datetime(2026, 11, 29, 10, 0, 30, tzinfo=dt.timezone.utc)}
    monkeypatch.setattr(dv.dt_util, "utcnow", lambda: moment["now"])
    check.groups[GROUP]["armed_from"] = (moment["now"] - dt.timedelta(minutes=10)).isoformat()
    check._tick()
    assert started == [(GROUP, "cycle")]
    check._tick()
    assert len(started) == 1  # dieselbe Minute: nie zweimal
    moment["now"] += dt.timedelta(minutes=1)
    check._tick()
    assert len(started) == 2  # die nächste Minute: die nächste Prüfung
    check._runs[GROUP] = object()  # eine Prüfung läuft noch: keine zweite daneben
    moment["now"] += dt.timedelta(minutes=1)
    check._tick()
    assert len(started) == 2


async def test_an_interval_check_never_reports_itself_as_overdue(hass: HomeAssistant) -> None:
    import datetime as dt

    check, phone = await build(hass, rhythm="interval", every={"value": 1, "unit": "minutes"})
    check.groups[GROUP]["armed_from"] = (dt_util_now() - dt.timedelta(days=3)).isoformat()
    assert check.overdue() == []  # ein eigener Abstand holt nichts nach


def dt_util_now():
    from homeassistant.util import dt as dt_util

    return dt_util.utcnow()


async def test_after_a_long_check_the_slots_that_passed_are_treated_as_done(hass: HomeAssistant) -> None:
    check, phone = await build(hass, rhythm="interval", every={"value": 1, "unit": "minutes"})
    phone.answer["location"] = True
    check.async_run(GROUP)
    await finish(hass, check)
    assert check.groups[GROUP]["done_slot"] == check.groups[GROUP]["last_run"]


async def test_after_a_long_check_with_a_calendar_rhythm_the_skipped_slots_are_never_overdue(hass: HomeAssistant) -> None:
    """
    Seit 1.189.0 (Frist bis 365 Tage): dauert eine Prüfung länger als der Abstand der Prüfzeiten, fallen die Zeiten dazwischen aus. Danach gelten sie als bearbeitet,
    auch bei wöchentlich, monatlich und alle 3 Monate (bis 1.188.2 nur beim eigenen Abstand): sonst meldete der Selbsttest sie als überfällig.
    """
    import datetime as dt

    check, phone = await build(hass, rhythm="weekly")
    phone.answer["location"] = True
    check.groups[GROUP]["armed_from"] = (dt_util_now() - dt.timedelta(days=90)).isoformat()
    check.groups[GROUP]["done_slot"] = (dt_util_now() - dt.timedelta(days=60)).isoformat()  # die letzte Prüfzeit, mit der die lange Prüfung begann
    check.async_run(GROUP)
    await finish(hass, check)
    assert check.groups[GROUP]["done_slot"] == check.groups[GROUP]["last_run"]
    assert check.overdue() == []


async def test_the_messages_are_replaced_first_by_a_quiet_one_so_at_most_one_stays_when_ios_ignores_the_clearing(hass: HomeAssistant) -> None:
    """
    Wunsch des Nutzers 2026-11-30: iOS führt "clear_notification" oft nicht aus (die Meldung blieb stehen). Darum geht vor dem Abräumen eine leise Meldung unter demselben Tag hinaus, die
    die erste ersetzt: ohne Bild und ohne Knopf, mit dem Hinweis, dass man sie löschen kann. So bleibt höchstens eine Meldung je Gerät stehen.
    """
    check, phone = await build(hass)
    phone.answer["action"] = True
    check.async_run(GROUP)
    await finish(hass, check)
    done = [c for c in phone.calls if "delivery" not in str(c.get("message")) and c.get("title") and not (c.get("data") or {}).get("image") and not (c.get("data") or {}).get("actions")]
    tags = sorted(c["data"]["tag"].rsplit("-", 1)[1] for c in done)
    assert tags == ["action", "image"], phone.calls  # je eine Ersatzmeldung für die Meldung mit Bild und für die Push-Aktion
    for call in done:
        assert call["data"]["push"] == {"interruption-level": "passive"} and "image" not in call["data"] and "actions" not in call["data"]
        assert "löschen" in call["message"] or "delete" in call["message"]
    # Reihenfolge: erst ersetzen, dann abräumen (klappt das Abräumen nicht, bleibt die Ersatzmeldung)
    order = [("clear" if c.get("message") == "clear_notification" else "send") for c in phone.calls if c.get("message") == "clear_notification" or c in done]
    assert order[:2] == ["send", "send"] and order[2] == "clear"


async def test_the_tag_of_the_messages_is_the_same_in_every_check_so_the_next_check_replaces_the_note(hass: HomeAssistant) -> None:
    """
    Meldung des Nutzers 2026-11-30: war der Tag je Prüfung zufällig, ersetzte die nächste Prüfung den Hinweis am Ende nicht, die Hinweise hätten sich gesammelt. Der Tag ist je Gruppe und
    Gerät fest (ein Hash, nie ein Name) und gleich für die Meldung mit Bild, den Hinweis und die Meldung der nächsten Prüfung.
    """
    check, phone = await build(hass)
    phone.answer["image"] = True
    check.async_run(GROUP)
    await finish(hass, check)
    first = {c["data"]["tag"] for c in phone.calls if (c.get("data") or {}).get("tag")}
    phone.calls.clear()
    check.async_run(GROUP)
    await finish(hass, check)
    second = {c["data"]["tag"] for c in phone.calls if (c.get("data") or {}).get("tag")}
    assert first == second and len(first) == 1, (first, second)  # Bild, Hinweis und Abräumen: ein Tag, in jeder Prüfung derselbe
    tag = next(iter(first))
    assert tag.endswith("-image") and "Familie" not in tag and "anna" not in tag.lower() and "familie" not in tag  # nie der Name der Gruppe oder des Geräts


async def test_two_groups_with_the_same_phone_use_different_tags(hass: HomeAssistant) -> None:
    check, phone = await build(hass)
    await _group(hass, "Zweite", [PHONE])
    other = "notify.zweite"
    phone.answer["image"] = True
    check.async_run(GROUP)
    await finish(hass, check)
    one = {c["data"]["tag"] for c in phone.calls if (c.get("data") or {}).get("tag") and c.get("message") != "clear_notification"}
    phone.calls.clear()
    await check.async_set_config(other, {"enabled": True, "rhythm": "monthly", "weekday": 6, "time": "10:00", "stages": [1, 2, 3], "fail_after": {"value": 3, "unit": "hours"}, "repeat": {"enabled": True, "count": 3}})
    assert check.async_run(other) is None
    for _ in range(200):
        if other not in check._runs:
            break
        await asyncio.sleep(0.05)
    two = {c["data"]["tag"] for c in phone.calls if (c.get("data") or {}).get("tag") and c.get("message") != "clear_notification"}  # ohne das späte Abräumen der ersten Gruppe
    assert one and two and one.isdisjoint(two)


async def test_a_new_check_ends_the_late_clearing_of_the_previous_one(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch) -> None:
    """Das späte Abräumen (30 s, 5 min) nutzt denselben Tag: es würde sonst die Meldungen der neuen Prüfung entfernen."""
    monkeypatch.setattr(dv, "CLEAR_AGAIN", (30.0, 300.0))
    check, phone = await build(hass)
    phone.answer["image"] = True
    check.async_run(GROUP)
    await finish(hass, check)
    previous = list(check._later)
    assert len(previous) == 1
    check.async_run(GROUP)
    await asyncio.sleep(0.01)
    assert GROUP in check._runs and (previous[0].cancelled() or previous[0].done())  # schon beim Beginn der neuen Prüfung, nicht erst an ihrem Ende
    await finish(hass, check)
    await asyncio.sleep(0)
    assert len([t for t in check._later if not t.done()]) == 1 and len(check._later_for) == 1  # nur das späte Abräumen der neuen Prüfung läuft


async def test_a_check_without_stage_two_or_three_sends_no_replacement(hass: HomeAssistant) -> None:
    check, phone = await build(hass, stages=[1])
    phone.answer["location"] = True
    check.async_run(GROUP)
    await finish(hass, check)
    assert phone.messages("clear_notification") == [] and not any(c.get("title") for c in phone.calls)


async def test_a_failed_check_also_replaces_the_messages(hass: HomeAssistant) -> None:
    check, phone = await build(hass)
    check.async_run(GROUP)
    await finish(hass, check)
    replaced = sorted(c["data"]["tag"].rsplit("-", 1)[1] for c in phone.calls if c.get("title") and (c.get("data") or {}).get("push") and not (c["data"].get("image") or c["data"].get("actions")))
    assert state_of(check)["state"] == "failed" and replaced == ["action", "image"]


async def test_the_messages_are_cleared_again_later_in_case_the_first_attempt_came_too_early(hass: HomeAssistant) -> None:
    """Meldung des Nutzers 2026-11-30: die Meldung mit Bild blieb stehen. Die erste Anweisung zum Abräumen kommt sofort nach der Bestätigung; sie wird noch zweimal wiederholt."""
    check, phone = await build(hass)
    phone.answer["action"] = True
    check.async_run(GROUP)
    await finish(hass, check)
    await asyncio.sleep(0.4)
    clears = [c["data"]["tag"].rsplit("-", 1)[1] for c in phone.messages("clear_notification")]
    assert clears.count("image") == 3 and clears.count("action") == 3  # sofort und zweimal später


async def test_a_failed_check_clears_both_messages_again_later_too(hass: HomeAssistant) -> None:
    check, phone = await build(hass)
    check.async_run(GROUP)
    await finish(hass, check)
    await asyncio.sleep(0.4)
    clears = [c["data"]["tag"].rsplit("-", 1)[1] for c in phone.messages("clear_notification")]
    assert state_of(check)["state"] == "failed" and clears.count("image") == 3 and clears.count("action") == 3


async def test_the_later_clearing_never_holds_the_check_and_stops_with_it(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(dv, "CLEAR_AGAIN", (30.0, 300.0))  # lange Wartezeit: das Ende der Prüfung wartet nie darauf
    check, phone = await build(hass)
    phone.answer["action"] = True
    loop = asyncio.get_running_loop()
    began = loop.time()
    check.async_run(GROUP)
    await finish(hass, check)
    assert loop.time() - began < 3 and check._later  # die Prüfung ist fertig, das spätere Abräumen wartet noch
    pending = list(check._later)
    await check.async_stop()
    await asyncio.sleep(0)
    assert all(task.cancelled() or task.done() for task in pending)
    assert len(phone.messages("clear_notification")) == 2  # nur das sofortige Abräumen (Bild und Aktion), nichts nach dem Beenden


# ----- Stufe 1 während ihrer Wartezeit erneut senden (2.14.0, Wunsch des Nutzers 2026-12-13) -----


def _again(monkeypatch: pytest.MonkeyPatch, every: float | None) -> None:
    monkeypatch.setattr(dv, "WAITS", (0.5, 0.05, 0.05))
    monkeypatch.setattr(dv, "fail_after_seconds", lambda cfg: 1.0)
    monkeypatch.setattr(dv, "stage_again", lambda cfg, stage: every if stage == 1 else None)


async def test_stage_one_is_sent_again_at_fixed_distances_until_its_wait_ends_then_stage_two(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch) -> None:
    """Wartezeit 0,5 s, Abstand 0,12 s: Stufe 1 bei 0; 0,12; 0,24; 0,36; 0,48, erst danach Stufe 2, nie mehr Stufe 1 nach der Wartezeit."""
    _again(monkeypatch, 0.12)
    check, phone = await build(hass, stages=[1, 2], repeat={"enabled": False, "count": 3})
    loop = asyncio.get_running_loop()
    times: list[tuple[int, float]] = []
    original = check._notify

    async def spy(member: str, payload: dict[str, Any], *rest: Any) -> bool:
        times.append((1 if payload.get("message") == "request_location_update" else 2, loop.time()))
        return await original(member, payload, *rest)

    monkeypatch.setattr(check, "_notify", spy)
    check.async_run(GROUP)
    await finish(hass, check)
    ones = [at for n, at in times if n == 1]
    assert [n for n, _ in times][:6] == [1, 1, 1, 1, 1, 2] and phone.stages().count(1) == 5, times  # danach nur noch Ersatz und Abräumen der Meldung
    gaps = [b - a for a, b in zip(ones, ones[1:])]
    assert all(0.08 < g < 0.2 for g in gaps), gaps  # fester Abstand ab der ersten Anfrage, nie verschoben
    assert times[5][1] - ones[0] >= 0.48  # Stufe 2 erst nach der ganzen Wartezeit
    assert state_of(check)["state"] == "failed"


async def test_an_answer_ends_the_repeating_of_stage_one(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch) -> None:
    _again(monkeypatch, 0.12)
    check, phone = await build(hass, stages=[1, 2], repeat={"enabled": False, "count": 3})
    check.async_run(GROUP)
    await asyncio.sleep(0.3)  # zwei oder drei Anfragen sind draussen, jetzt meldet sich das Handy
    hass.states.async_set(TRACKER, "elsewhere")
    await finish(hass, check)
    sent = phone.stages().count(1)
    assert 2 <= sent <= 3 and 2 not in phone.stages()
    assert state_of(check)["state"] == "ok" and state_of(check)["stage"] == 1


async def test_without_the_switch_stage_one_goes_out_once(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch) -> None:
    _again(monkeypatch, None)
    check, phone = await build(hass, stages=[1, 2], repeat={"enabled": False, "count": 3})
    check.async_run(GROUP)
    await finish(hass, check)
    assert phone.stages() == [1, 2]


async def test_a_hanging_phone_never_lets_stage_one_pile_up_or_hold_the_check(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch) -> None:
    """Jede Anfrage wartet höchstens `SEND_TIMEOUT` (0,2 s); die Anfragen bleiben an ihren Zeiten, die Prüfung endet mit der Frist."""
    _again(monkeypatch, 0.12)
    check, phone = await build(hass, stages=[1, 2], repeat={"enabled": False, "count": 3})
    phone.hang = True
    loop = asyncio.get_running_loop()
    began = loop.time()
    check.async_run(GROUP)
    await finish(hass, check)
    assert loop.time() - began < 3
    assert phone.stages().count(1) <= 5 and state_of(check)["state"] == "failed"


async def test_the_real_setting_reaches_the_check(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch) -> None:
    """Ohne Ersatz von `stage_again`: die gespeicherte Einstellung wirkt (Expertenmodus, Stufe 1 und 2)."""
    monkeypatch.setattr(dv, "WAITS", (0.5, 0.05, 0.05))
    monkeypatch.setattr(dv, "fail_after_seconds", lambda cfg: 1.0)
    seen: list[Any] = []
    real = dv.stage_again
    monkeypatch.setattr(dv, "stage_again", lambda cfg, stage: seen.append((stage, real(cfg, stage))) or None)
    check, phone = await build(hass, stages=[1, 2], expert=True, repeat={"enabled": False, "count": 3}, wait_after={"1": {"value": 2, "unit": "days"}}, again={"enabled": True, "every": {"value": 1, "unit": "days"}}, again2={"enabled": True, "every": {"value": 2, "unit": "hours"}})
    check.async_run(GROUP)
    await finish(hass, check)
    assert seen == [(1, 86400), (2, 7200)]


async def test_stage_two_is_sent_again_until_the_limit_when_it_is_the_last_stage(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch) -> None:
    """2.15.0: Stufe 2 als letzte Stufe ohne Neubeginn: erneut bis zum Ausfall (Frist 1 s, Stufe 1 wartet 0,3 s, Abstand 0,15 s: Stufe 2 bei 0,3; 0,45; 0,6; 0,75; 0,9)."""
    monkeypatch.setattr(dv, "WAITS", (0.3, 0.05, 0.05))
    monkeypatch.setattr(dv, "fail_after_seconds", lambda cfg: 1.0)
    monkeypatch.setattr(dv, "stage_again", lambda cfg, stage: 0.15 if stage == 2 else None)
    check, phone = await build(hass, stages=[1, 2], repeat={"enabled": False, "count": 3})
    check.async_run(GROUP)
    await finish(hass, check)
    stages = [s for s in phone.stages()]
    assert stages[0] == 1 and stages.count(1) == 1
    assert 4 <= stages.count(2) <= 6, stages  # nicht nur einmal, und nie über die Frist hinaus
    assert state_of(check)["state"] == "failed"


async def test_stage_two_repeats_replace_each_other_on_the_phone(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch) -> None:
    """Jede erneute Meldung trägt denselben Tag: es bleibt immer nur eine im Mitteilungszentrum."""
    monkeypatch.setattr(dv, "WAITS", (0.05, 0.4, 0.05))
    monkeypatch.setattr(dv, "fail_after_seconds", lambda cfg: 1.0)
    monkeypatch.setattr(dv, "stage_again", lambda cfg, stage: 0.12 if stage == 2 else None)
    check, phone = await build(hass, stages=[1, 2, 3], repeat={"enabled": False, "count": 3})
    check.async_run(GROUP)
    await finish(hass, check)
    images = [c for c in phone.calls if (c.get("data") or {}).get("image")]
    assert len(images) >= 3 and len({c["data"]["tag"] for c in images}) == 1
    assert phone.stages().count(3) == 1  # die Push-Aktion trotzdem nur einmal, nach dem Fenster von Stufe 2


async def test_an_answer_to_stage_two_ends_its_repeating(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(dv, "WAITS", (0.05, 0.6, 0.05))
    monkeypatch.setattr(dv, "fail_after_seconds", lambda cfg: 1.2)
    monkeypatch.setattr(dv, "stage_again", lambda cfg, stage: 0.12 if stage == 2 else None)
    check, phone = await build(hass, stages=[1, 2], repeat={"enabled": False, "count": 3})
    phone.answer["image"] = True
    check.async_run(GROUP)
    await finish(hass, check)
    assert phone.stages().count(2) == 1 and state_of(check)["state"] == "ok" and state_of(check)["stage"] == 2


MONTHLY = {"enabled": True, "rhythm": "monthly", "weekday": 6, "time": "10:00", "stages": [1, 2, 3], "fail_after": {"value": 3, "unit": "hours"},
           "repeat": {"enabled": True, "count": 3}}


async def _zurich(hass: HomeAssistant, freezer, when: str) -> None:
    await hass.config.async_set_time_zone("Europe/Zurich")
    from homeassistant.util import dt as dt_util

    freezer.move_to(dt_util.as_utc(dt_util.parse_datetime(when)))


async def test_a_changed_schedule_starts_now_and_is_never_overdue_at_once(hass: HomeAssistant, freezer) -> None:
    """
    Review 2026-12-14, SVC-5: monatlich, zuletzt gelaufen am So 6.12., am Mo 14.12. auf wöchentlich umgestellt. Bis 2.17.x rechnete die Prüfung die
    neuen Zeiten ab dem letzten Lauf: So 13.12. galt sofort als überfällig (Befund, Wartungsmeldung, Fehler an die HealthCheck-Dienste).
    """
    await _zurich(hass, freezer, "2026-12-14T12:00:00+01:00")
    check, _phone = await build(hass)
    check.groups[GROUP]["armed_from"] = "2026-11-01T00:00:00+00:00"
    check.groups[GROUP]["done_slot"] = "2026-12-06T09:00:00+00:00"
    assert check.overdue() == []
    await check.async_set_config(GROUP, {**MONTHLY, "rhythm": "weekly"})
    assert check.overdue() == []


async def test_an_earlier_time_on_the_same_day_starts_no_check_at_once(hass: HomeAssistant, freezer) -> None:
    """Verwandt (SVC-5): um 09:30 die Uhrzeit von 10:00 auf 09:00 vorverlegt; bis 2.17.x begann innert 30 Sekunden eine Prüfung."""
    from homeassistant.util import dt as dt_util

    await _zurich(hass, freezer, "2026-12-13T09:30:00+01:00")
    check, _phone = await build(hass, rhythm="weekly")
    check.groups[GROUP]["armed_from"] = "2026-11-01T00:00:00+00:00"
    check.groups[GROUP]["done_slot"] = "2026-12-06T09:00:00+00:00"
    await check.async_set_config(GROUP, {**MONTHLY, "rhythm": "weekly", "time": "09:00"})
    assert dv.due_slot(check.config(GROUP), check.groups[GROUP], dt_util.utcnow(), dt_util.get_default_time_zone()) is None


async def test_changing_only_the_stages_or_the_deadline_keeps_the_schedule(hass: HomeAssistant) -> None:
    check, _phone = await build(hass)
    check.groups[GROUP]["armed_from"] = "2026-11-01T00:00:00+00:00"
    await check.async_set_config(GROUP, {**MONTHLY, "stages": [1, 3], "fail_after": {"value": 5, "unit": "hours"}, "repeat": {"enabled": False, "count": 3}})
    assert check.groups[GROUP]["armed_from"] == "2026-11-01T00:00:00+00:00"


async def test_testing_one_phone_never_counts_as_the_scheduled_check_of_the_group(hass: HomeAssistant) -> None:
    """
    2.18.2 (Entscheid des Nutzers 2026-12-15, Review SVC-6): läuft der Test nur eines Handys über eine Prüfzeit, startete die Prüfung der Gruppe nicht
    (es lief schon etwas), und das Ende des Tests galt als bearbeitete Prüfzeit: die übrigen Handys blieben einen ganzen Rhythmus ungeprüft. Jetzt holt der
    Zeitplan die Prüfung der ganzen Gruppe nach dem Test nach.
    """
    other = "notify.mobile_app_bert"
    check, phone = await build(hass, members=[PHONE, other], rhythm="interval", every={"value": 1, "unit": "minutes"})
    bert = Phone(hass, "bert")
    group = check.groups[GROUP]
    past = (dt_util.utcnow() - timedelta(minutes=3)).isoformat()
    group["armed_from"] = group["done_slot"] = past  # eine Prüfzeit ist fällig
    assert check.async_run(GROUP, PHONE) is None  # Test nur für Anna
    check._tick()  # während des Tests: keine zweite Prüfung derselben Gruppe
    assert bert.calls == []
    await finish(hass, check)
    check._tick()  # danach: die Prüfung der ganzen Gruppe läuft
    assert GROUP in check._runs
    await finish(hass, check)
    assert bert.calls, "Bert wurde nie geprüft"


async def test_a_test_of_the_whole_group_still_counts_as_its_check(hass: HomeAssistant) -> None:
    """Gegenprobe: ein Test der ganzen Gruppe prüft alle Handys; danach folgt nicht gleich noch eine Prüfung."""
    other = "notify.mobile_app_bert"
    check, _phone = await build(hass, members=[PHONE, other], rhythm="interval", every={"value": 1, "unit": "minutes"})
    Phone(hass, "bert")
    group = check.groups[GROUP]
    past = (dt_util.utcnow() - timedelta(minutes=3)).isoformat()
    group["armed_from"] = group["done_slot"] = past
    assert check.async_run(GROUP) is None
    await finish(hass, check)
    check._tick()
    assert GROUP not in check._runs


async def test_a_check_switched_on_by_a_restored_backup_runs_from_now_on(hass: HomeAssistant, freezer, monkeypatch: pytest.MonkeyPatch) -> None:
    """
    2.40.0 (Review LOG-20): ein Backup bringt nur die Einstellung zurück, nicht den Beginn des Zeitplans. Bis 2.39.x stand die Prüfung danach auf "ein" und
    lief nie, auch nicht "überfällig". Der Zeitplan beginnt jetzt beim nächsten Blick darauf: nie eine Prüfung für eine Zeit davor, ab da nach Plan.
    """
    await _zurich(hass, freezer, "2026-12-06T10:05:00+01:00")  # Sonntag, fünf Minuten nach der Prüfzeit
    check, _phone = await build(hass)
    started: list[tuple[str, str]] = []
    monkeypatch.setattr(check, "_start", lambda service, by, only: started.append((service, by)))
    check.groups.clear()  # so liegt die Ablage nach dem Wiederherstellen auf einem neuen Home Assistant
    check._tick()
    assert started == [] and check.overdue() == []
    assert check._data()["groups"][GROUP]["armed_from"] == dt_util.utcnow().isoformat()
    freezer.move_to("2026-12-20T09:00:00+00:00")
    check._tick()
    assert started == []  # monatlich: am dritten Sonntag ist nichts fällig
    assert check.groups[GROUP]["armed_from"] == "2026-12-06T09:05:00+00:00"  # der Beginn wandert nicht mit
    freezer.move_to("2027-01-03T09:00:10+00:00")
    check._tick()
    assert started == [(GROUP, "cycle")]
    freezer.move_to("2027-02-09T09:00:00+00:00")
    assert [g["group"] for g in check.overdue()] == [GROUP]  # eine verpasste Prüfzeit fällt wieder auf


async def test_a_check_that_is_off_gets_no_schedule(hass: HomeAssistant) -> None:
    check, _phone = await build(hass, enabled=False)
    check.groups.clear()
    check._tick()
    assert check.groups[GROUP]["armed_from"] is None


# ----- Entferntes Gerät (2.40.0, Review ALT-01): sein Stand und sein Protokoll gehen mit -----

BERT = "notify.mobile_app_bert"


async def _two_failed(hass: HomeAssistant) -> dv.DeliveryCheck:
    """Eine Gruppe mit zwei Handys, die beide nicht bestätigt haben."""
    check, _phone = await build(hass, members=[PHONE, BERT])
    Phone(hass, "bert")
    check.async_run(GROUP)
    await finish(hass, check)
    assert {p["member"] for p in check.problems()} == {PHONE, BERT}
    return check


async def test_a_phone_taken_out_of_the_group_no_longer_counts_and_takes_its_log_along(hass: HomeAssistant, hass_ws_client) -> None:
    from .test_reset_system import _ws as ws

    check = await _two_failed(hass)
    client = await hass_ws_client(hass)
    gid = hass.data[DATA_RECIPIENT_GROUPS].groups[0]["id"]
    assert (await ws(client, type="alarmageddon/update_group", group_id=gid, members=[PHONE]))["success"]
    assert [p["member"] for p in check.problems()] == [PHONE]
    status = check.status(GROUP)
    assert set(status["members"]) == {PHONE} and status["counts"]["failed"] == 1
    assert set(check._data()["groups"][GROUP]["members"]) == {PHONE}
    assert {e["m"] for e in check.log.entries} == {PHONE}  # nur sein Protokoll, nicht das der übrigen
    selftest(hass).async_run()
    assert ("delivery_failed", PHONE) in codes(hass) and ("delivery_failed", BERT) not in codes(hass)


def _ha_group(hass: HomeAssistant, name: str, *members: str) -> None:
    """Eine Gruppe aus der Konfiguration von Home Assistant (`notify: platform: group`), wie `ha_groups` sie liest."""
    from types import SimpleNamespace

    from homeassistant.components.notify import legacy

    hass.data.setdefault(legacy.NOTIFY_SERVICES, {})["group"] = [SimpleNamespace(_service_name=name, entities=[{"action": m.partition(".")[2]} for m in members])]


async def test_a_phone_taken_out_of_a_group_of_home_assistant_no_longer_counts_either(hass: HomeAssistant) -> None:
    check, _phone = await build(hass)
    Phone(hass, "bert")
    _ha_group(hass, "alle", PHONE, BERT)
    await check.async_set_config("notify.alle", {**MONTHLY})
    check.async_run("notify.alle")
    for _ in range(200):
        if "notify.alle" not in check._runs:
            break
        await asyncio.sleep(0.05)
    assert {p["member"] for p in check.problems()} == {PHONE, BERT}
    _ha_group(hass, "alle", PHONE)  # in der YAML entfernt, Gruppe neu geladen
    assert [p["member"] for p in check.problems()] == [PHONE] and set(check.status("notify.alle")["members"]) == {PHONE}  # sofort
    check._tick()
    assert {e["m"] for e in check.log.entries if e["g"] == "notify.alle"} == {PHONE}
    assert set(check.groups["notify.alle"]["members"]) == {PHONE}


async def test_a_group_that_is_not_readable_right_now_loses_nothing(hass: HomeAssistant) -> None:
    """Beim Start und beim Neuladen kennt Home Assistant eine Gruppe kurz nicht: nie deswegen Stand oder Protokoll löschen, auch nicht verschachtelt."""
    from homeassistant.components.notify import legacy

    check, _phone = await build(hass, members=["notify.alle"])
    Phone(hass, "bert")
    _ha_group(hass, "alle", PHONE, BERT)
    hass.services.async_register("notify", "alle", lambda _call: None)
    await check.async_set_config("notify.alle", {**MONTHLY})
    for service in (GROUP, "notify.alle"):
        check.groups[service]["members"] = {PHONE: {"state": "failed"}, BERT: {"state": "failed"}}
        for member in (PHONE, BERT):
            check.log.record(service, member, "failed", 0, "cycle", 1_790_000_000.0)
    hass.data[legacy.NOTIFY_SERVICES].pop("group")
    hass.services.async_remove("notify", "alle")
    check._tick()
    check.async_members_changed(GROUP)
    assert all(set(check.groups[s]["members"]) == {PHONE, BERT} for s in (GROUP, "notify.alle")) and len(check.log.entries) == 4


async def test_a_phone_taken_out_while_it_is_checked_leaves_nothing_behind(hass: HomeAssistant, hass_ws_client) -> None:
    from .test_reset_system import _ws as ws

    check, phone = await build(hass, members=[PHONE, BERT])
    Phone(hass, "bert")
    client = await hass_ws_client(hass)
    gid = hass.data[DATA_RECIPIENT_GROUPS].groups[0]["id"]
    check.async_run(GROUP)
    await asyncio.sleep(0)
    assert (await ws(client, type="alarmageddon/update_group", group_id=gid, members=[PHONE]))["success"]
    assert GROUP in check._runs and set(check.status(GROUP)["members"]) == {PHONE}  # auch "läuft" zählt nur noch für die heutigen Geräte
    await finish(hass, check)
    assert set(check.groups[GROUP]["members"]) == {PHONE} and {e["m"] for e in check.log.entries} == {PHONE}
