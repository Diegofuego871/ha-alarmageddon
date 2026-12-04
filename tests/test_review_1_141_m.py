"""
Code-Review 1.141.0, Nachtrag M (1.141.1): Empfangsprüfung und Dienste der Empfängergruppen.

Zusagen, die hier gesichert sind:
- Empfangsprüfung: die Wartezeit auf einen freien Platz zum Senden (`MAX_PARALLEL`) zählt nie gegen ein Gerät. Hängt ein Dienst und warten viele Handys
  in der Schlange, hat jedes nach seiner ersten Meldung noch die ganze Frist; die Antwortzeit zählt ab dem Senden, nicht ab dem Anstehen.
- Empfängergruppen: beim Abmelden unterscheidet das Log, ob der Dienst einer anderen Integration gehört, ob es ihn nicht mehr gibt oder ob er nicht
  lesbar war; nur der erste Fall nennt eine andere Integration.
"""

from __future__ import annotations

import asyncio
import logging
from typing import Any

import pytest
from homeassistant.core import HomeAssistant, ServiceCall, ServiceRegistry
from pytest_homeassistant_custom_component.common import async_mock_service

from custom_components.alarmageddon import delivery as dv
from custom_components.alarmageddon.const import DATA_RECIPIENT_GROUPS, DATA_SETTINGS

from .conftest import setup_alarm
from .test_review_1_141_c import GROUP, NAMES, _delivery, _finish
from .test_selftest_groups import _group

# ----- Empfangsprüfung: Schlange vor dem Senden -----


class SlowPhones:
    """
    Acht Handys hinter einem Dienst, der jede Sendung `hold` Sekunden festhält (wie ein hängender Dienst, aber unter SEND_TIMEOUT). Das Handy `answers`
    lädt das Bild der Stufe 2 `after` Sekunden nach seiner Meldung (die Adresse steht in der Meldung).
    """

    def __init__(self, hass: HomeAssistant, check: dv.DeliveryCheck, hold: float, answers: str, after: float) -> None:
        self.sent: dict[str, float] = {}
        self.ends: dict[str, float] = {}
        loop = asyncio.get_running_loop()
        for name in NAMES:
            async def handler(call: ServiceCall, _n: str = name) -> None:
                image = (call.data.get("data") or {}).get("image")
                if image:
                    self.sent.setdefault(_n, loop.time())
                await asyncio.sleep(hold)
                if image and _n == answers:
                    token = image.rsplit("/", 1)[-1].removesuffix(".png")
                    loop.call_later(after, check.hit, token)

            hass.services.async_register("notify", f"mobile_app_{name}", handler)


@pytest.fixture
def queue(monkeypatch: pytest.MonkeyPatch) -> None:
    # Acht Handys, zwei Plätze, jede Sendung 0,4 s: das letzte Handy steht rund 1,2 s an, die Frist ist 1 s
    monkeypatch.setattr(dv, "MAX_PARALLEL", 2)
    monkeypatch.setattr(dv, "WAITS", (1.0, 1.0, 1.0))
    monkeypatch.setattr(dv, "fail_after_seconds", lambda cfg: 1.0)
    monkeypatch.setattr(dv, "retry_interval", lambda cfg: None)
    monkeypatch.setattr(dv, "SEND_TIMEOUT", 2.0)
    monkeypatch.setattr(dv, "CLEAR_AGAIN", ())


async def test_waiting_for_a_free_send_slot_never_counts_against_the_device(hass: HomeAssistant, queue: None) -> None:
    check, _ = await _delivery(hass, [2], trackers=False)
    last = NAMES[-1]
    phones = SlowPhones(hass, check, hold=0.4, answers=last, after=0.2)
    started = asyncio.get_running_loop().time()
    check.async_run(GROUP)
    await _finish(hass, check)
    # Das letzte Handy bekam seine Meldung erst nach der Frist (es stand in der Schlange) und antwortete eine halbe Sekunde danach
    assert phones.sent[last] - started > 1.0
    members = check.groups[GROUP]["members"]
    assert members[f"notify.mobile_app_{last}"]["state"] == "ok", "die Zeit in der Schlange zählt nie gegen das Gerät"
    assert all(members[f"notify.mobile_app_{n}"]["state"] == "failed" for n in NAMES[:-1])  # die übrigen haben nie geantwortet


async def test_the_response_time_counts_from_sending_not_from_queueing(hass: HomeAssistant, queue: None, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(dv, "fail_after_seconds", lambda cfg: 2.5)  # genug Zeit auch ohne Verschiebung der Frist: hier zählt nur die Antwortzeit
    check, _ = await _delivery(hass, [2], trackers=False)
    last = NAMES[-1]
    SlowPhones(hass, check, hold=0.4, answers=last, after=0.3)
    recorded: list[tuple[Any, ...]] = []
    real = check.log.record
    monkeypatch.setattr(check.log, "record", lambda *args, **kw: recorded.append(args) or real(*args, **kw))
    check.async_run(GROUP)
    await _finish(hass, check)
    ok = [args for args in recorded if args[1] == f"notify.mobile_app_{last}" and args[2] == "ok"]
    assert ok, recorded
    # record(service, member, "ok", stage, by, now, secs, tried): ab dem Senden rund 0,7 s (Aufruf 0,4 s, Antwort 0,3 s), nie mit der Zeit in der
    # Schlange (rund 1,2 s)
    assert ok[0][6] < 1.2, ok[0]


async def test_a_state_change_while_still_queued_confirms_nothing(hass: HomeAssistant, queue: None) -> None:
    check, _ = await _delivery(hass, [1], trackers=True)
    last = NAMES[-1]
    hold = asyncio.Event()

    async def held(call: ServiceCall) -> None:
        await hold.wait()

    # Die ersten Handys halten beide Plätze, das letzte wartet noch auf seinen; sein Standort meldet sich in dieser Zeit von selbst
    for name in NAMES:
        hass.services.async_register("notify", f"mobile_app_{name}", held)
    check.async_run(GROUP)
    await asyncio.sleep(0.1)
    hass.states.async_set(f"device_tracker.{last}", "away")
    await asyncio.sleep(0.05)
    hold.set()
    await _finish(hass, check)
    assert check.groups[GROUP]["members"][f"notify.mobile_app_{last}"]["state"] == "failed", "die Anfrage war noch nicht gesendet"


async def test_the_rounds_move_by_the_time_in_the_queue(hass: HomeAssistant, queue: None, monkeypatch: pytest.MonkeyPatch) -> None:
    """Die Wiederholungen bleiben gleichmässig verteilt: stand die erste Meldung an, beginnen die Runden entsprechend später, nie alle auf einmal danach."""
    monkeypatch.setattr(dv, "WAITS", (0.05, 0.05, 0.05))
    monkeypatch.setattr(dv, "fail_after_seconds", lambda cfg: 1.6)
    monkeypatch.setattr(dv, "retry_interval", lambda cfg: 0.4)
    monkeypatch.setattr(dv, "repeat_count", lambda cfg: 2)
    check, _ = await _delivery(hass, [1], trackers=True)
    loop = asyncio.get_running_loop()
    times: list[float] = []

    async def handler(call: ServiceCall) -> None:
        if call.data.get("message") == "request_location_update":
            times.append(loop.time())

    hass.services.async_register("notify", f"mobile_app_{NAMES[0]}", handler)
    # Der einzige Platz zum Senden ist 0,8 s belegt (andere Prüfungen, ein hängender Dienst): die erste Meldung steht so lange an
    check._send_slots = asyncio.Semaphore(1)
    await check._send_slots.acquire()
    started = loop.time()
    assert check.async_run(GROUP, f"notify.mobile_app_{NAMES[0]}") is None
    await asyncio.sleep(0.8)
    check._send_slots.release()
    await _finish(hass, check)
    assert len(times) == 3, times  # erster Durchlauf und zwei Wiederholungen
    assert times[0] - started > 0.75
    gaps = [b - a for a, b in zip(times, times[1:])]
    assert all(0.3 < g < 0.55 for g in gaps), gaps  # je 0,4 s ab der ersten Meldung, nicht alles gleich hinterher


# ----- Empfängergruppen: Abmelden -----


async def _familie(hass: HomeAssistant) -> None:
    await setup_alarm(hass)
    async_mock_service(hass, "notify", "mobile_app_handy")
    await _group(hass, "Familie", ["notify.mobile_app_handy"])
    assert hass.services.has_service("notify", "familie")


async def _remove_group(hass: HomeAssistant) -> None:
    await hass.data[DATA_SETTINGS].async_set_recipient_groups([])
    hass.data[DATA_RECIPIENT_GROUPS].async_sync()


async def test_a_foreign_service_is_named_as_belonging_to_another_integration(hass: HomeAssistant, caplog: pytest.LogCaptureFixture) -> None:
    await _familie(hass)
    async_mock_service(hass, "notify", "familie")
    with caplog.at_level(logging.DEBUG, logger="custom_components.alarmageddon.recipient_groups"):
        await _remove_group(hass)
    assert hass.services.has_service("notify", "familie")
    assert "belongs to another integration" in caplog.text
    assert "could not be read" not in caplog.text


async def test_a_service_that_is_already_gone_is_no_foreign_service(hass: HomeAssistant, caplog: pytest.LogCaptureFixture) -> None:
    await _familie(hass)
    hass.services.async_remove("notify", "familie")
    with caplog.at_level(logging.DEBUG, logger="custom_components.alarmageddon.recipient_groups"):
        await _remove_group(hass)
    assert not hass.services.has_service("notify", "familie")
    assert "belongs to another integration" not in caplog.text
    assert "could not be read" not in caplog.text
    # Nichts zu tun: kein Eintrag über DEBUG, aber ein Vermerk für die Fehlersuche
    assert not [r for r in caplog.records if r.name.endswith("recipient_groups") and r.levelno > logging.DEBUG]
    assert "already gone" in caplog.text


async def test_a_service_that_cannot_be_read_gets_its_own_warning(hass: HomeAssistant, caplog: pytest.LogCaptureFixture, monkeypatch: pytest.MonkeyPatch) -> None:
    await _familie(hass)

    def broken(self: Any, domain: str) -> Any:
        raise RuntimeError("internal change")

    monkeypatch.setattr(ServiceRegistry, "async_services_for_domain", broken)
    with caplog.at_level(logging.DEBUG, logger="custom_components.alarmageddon.recipient_groups"):
        await _remove_group(hass)
    monkeypatch.undo()
    assert hass.services.has_service("notify", "familie"), "im Zweifel nie abmelden"
    assert "belongs to another integration" not in caplog.text
    assert "could not be read" in caplog.text
