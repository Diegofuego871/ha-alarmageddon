"""
Code-Review 1.141.0, Teil C (Entscheide des Nutzers 2026-12-04): Absender der Push-Knöpfe, Empfangsprüfung, Dienste der Empfängergruppen.

- M2a: ein Dienstname `notify.mobile_app_<gerät>`, den Geräte verschiedener Benutzer tragen, gilt für niemanden; derselbe Benutzer mit zwei Geräten bleibt gültig.
- M2b: eine Empfängergruppe von Alarmageddon als Empfänger: der Knopf eines Mitglieds wirkt, der eines Nicht-Mitglieds nie.
- N4: alle Handys einer Gruppe werden zugleich geprüft, nur das Senden ist auf `MAX_PARALLEL` begrenzt.
- N5: die Prüfung eines Geräts hört nur auf die Zustände seiner Entitäten, nie auf jede Änderung im Haus.
- N10: eine Gruppe meldet nie einen Dienst ab, den inzwischen eine andere Integration gleichen Namens angemeldet hat.
"""

from __future__ import annotations

import asyncio
import logging
from typing import Any

import pytest
from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.core import Context, HomeAssistant, ServiceCall, ServiceRegistry
from homeassistant.helpers import entity_registry as er
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_mock_service

from custom_components.alarmageddon import delivery as dv
from custom_components.alarmageddon.const import DATA_DELIVERY, DATA_RECIPIENT_GROUPS, DATA_SETTINGS

from .conftest import WINDOW, setup_alarm
from .test_actions import PHONE, _notify_settings, _phone, _setup_workflow
from .test_alarm import call, state
from .test_arm_buttons import _fail, _press, _settings
from .test_selftest_groups import _group
from .test_sensor_options import open_sensor


async def _stranger_with_same_name(hass: HomeAssistant, device: str = "Handy", user: str = "Fremder") -> Context:
    """Ein anderer Benutzer registriert ein Companion-Gerät mit demselben Namen (jeder angemeldete Benutzer kann das)."""
    owner = await hass.auth.async_create_user(user)
    MockConfigEntry(domain="mobile_app", title=device, data={"device_name": device, "user_id": owner.id}).add_to_hass(hass)
    return Context(user_id=owner.id)


async def _second_device_of(hass: HomeAssistant, ctx: Context, device: str = "Handy") -> None:
    MockConfigEntry(domain="mobile_app", title=device, data={"device_name": device, "user_id": ctx.user_id}).add_to_hass(hass)


async def _alarm_with_ack(hass: HomeAssistant, hass_ws_client, targets: list[str], group: list[str] | None = None):
    """Alarm läuft, die Meldung trägt den Knopf "Quittieren", Empfänger `targets`; mit `group` gibt es die Empfängergruppe "Familie"."""
    entry, _ = await _setup_workflow(hass, [])
    if group is not None:
        await _group(hass, "Familie", group)
    await _notify_settings(hass, hass_ws_client, alarm_targets=targets, acknowledge_action=True)
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await hass.async_block_till_done()
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    return entry


async def _ack(hass: HomeAssistant, entry, ctx: Context) -> None:
    hass.bus.async_fire("mobile_app_notification_action", {"action": f"ALARMAGEDDON_ACK_{entry.entry_id}"}, context=ctx)
    await hass.async_block_till_done()
    await hass.async_block_till_done()


# ----- M2a: mehrdeutiger Dienstname -----


async def test_an_ambiguous_service_name_counts_for_nobody_acknowledge(hass: HomeAssistant, hass_ws_client, caplog: pytest.LogCaptureFixture) -> None:
    async_mock_service(hass, "notify", "handy")
    ctx = await _phone(hass)
    stranger = await _stranger_with_same_name(hass)
    entry = await _alarm_with_ack(hass, hass_ws_client, [PHONE])
    caplog.set_level(logging.WARNING)
    await _ack(hass, entry, stranger)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    # Auch der rechtmässige Besitzer nicht: wem der Dienst gehört, ist nicht mehr sicher
    await _ack(hass, entry, ctx)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert "notify.mobile_app_handy belongs to devices of more than one user" in caplog.text
    assert stranger.user_id not in caplog.text and ctx.user_id not in caplog.text  # nur der Dienstname, nie Benutzer


async def test_an_ambiguous_service_name_counts_for_nobody_arm_anyway(hass: HomeAssistant, hass_ws_client, caplog: pytest.LogCaptureFixture) -> None:
    ctx = await _phone(hass)
    stranger = await _stranger_with_same_name(hass)
    entry = await setup_alarm(hass)
    await _settings(hass, hass_ws_client)
    hass.states.async_set(WINDOW, "on")
    await _fail(hass)
    caplog.set_level(logging.WARNING)
    await _press(hass, entry, "FORCE", stranger)
    await _press(hass, entry, "FORCE", ctx)
    assert state(hass) == AlarmControlPanelState.DISARMED
    assert "notify.mobile_app_handy belongs to devices of more than one user" in caplog.text


async def test_two_devices_of_the_same_user_with_the_same_name_still_work(hass: HomeAssistant, hass_ws_client) -> None:
    async_mock_service(hass, "notify", "handy")
    ctx = await _phone(hass)
    await _second_device_of(hass, ctx)
    entry = await _alarm_with_ack(hass, hass_ws_client, [PHONE])
    await _ack(hass, entry, ctx)
    assert state(hass) == AlarmControlPanelState.ARMED_HOME


async def test_two_devices_of_the_same_user_arm_anyway_works(hass: HomeAssistant, hass_ws_client) -> None:
    ctx = await _phone(hass)
    await _second_device_of(hass, ctx)
    entry = await setup_alarm(hass)
    await _settings(hass, hass_ws_client)
    hass.states.async_set(WINDOW, "on")
    await _fail(hass)
    await _press(hass, entry, "FORCE", ctx)
    assert state(hass) == AlarmControlPanelState.ARMED_HOME


# ----- M2b: Empfängergruppe von Alarmageddon -----


async def test_a_member_of_an_own_recipient_group_can_press_the_button(hass: HomeAssistant, hass_ws_client) -> None:
    async_mock_service(hass, "notify", "handy")
    ctx = await _phone(hass)
    outsider = await _phone(hass, device="Fremd", user="Fremder")
    entry = await _alarm_with_ack(hass, hass_ws_client, ["notify.familie"], [PHONE])
    await _ack(hass, entry, outsider)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    await _ack(hass, entry, ctx)
    assert state(hass) == AlarmControlPanelState.ARMED_HOME


async def test_an_own_group_that_lost_its_name_to_a_foreign_service_does_not_count(hass: HomeAssistant, hass_ws_client) -> None:
    """Hinter `notify.familie` steht nicht mehr die Gruppe: ihre Mitglieder gelten dann nicht als Empfänger."""
    async_mock_service(hass, "notify", "handy")
    ctx = await _phone(hass)
    entry = await _alarm_with_ack(hass, hass_ws_client, ["notify.familie"], [PHONE])

    async def foreign(call: ServiceCall) -> None:
        return None

    hass.services.async_register("notify", "familie", foreign)
    await _ack(hass, entry, ctx)
    assert state(hass) == AlarmControlPanelState.TRIGGERED


# ----- N4 und N5: Empfangsprüfung -----

GROUP = "notify.familie"
NAMES = [f"handy{i}" for i in range(8)]


@pytest.fixture
def fast(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(dv, "WAITS", (0.05, 0.05, 0.05))
    monkeypatch.setattr(dv, "fail_after_seconds", lambda cfg: 0.6)
    monkeypatch.setattr(dv, "retry_interval", lambda cfg: None)
    monkeypatch.setattr(dv, "SEND_TIMEOUT", 0.5)
    monkeypatch.setattr(dv, "CLEAR_AGAIN", ())


class Phones:
    """Acht Handys, die jede Sendung kurz festhalten: zählt, wie viele zugleich senden und wann jedes zuerst etwas bekam."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.active = 0
        self.most = 0
        self.first: dict[str, float] = {}
        loop = asyncio.get_running_loop()
        for name in NAMES:
            async def handler(call: ServiceCall, _n: str = name) -> None:
                self.first.setdefault(_n, loop.time())
                self.active += 1
                self.most = max(self.most, self.active)
                try:
                    await asyncio.sleep(0.05)
                finally:
                    self.active -= 1

            hass.services.async_register("notify", f"mobile_app_{name}", handler)


async def _delivery(hass: HomeAssistant, stages: list[int], trackers: bool) -> tuple[dv.DeliveryCheck, Phones]:
    await setup_alarm(hass)
    hass.config.external_url = "https://alarm.example.test"
    registry = er.async_get(hass)
    for name in NAMES:
        entry = MockConfigEntry(domain="mobile_app", data={"device_name": name})
        entry.add_to_hass(hass)
        if trackers:
            registry.async_get_or_create("device_tracker", "mobile_app", name, config_entry=entry, suggested_object_id=name)
    phones = Phones(hass)
    await _group(hass, "Familie", [f"notify.mobile_app_{n}" for n in NAMES])
    check: dv.DeliveryCheck = hass.data[DATA_DELIVERY]
    await check.async_set_config(GROUP, {"enabled": True, "rhythm": "monthly", "weekday": 6, "time": "10:00", "stages": stages,
                                         "fail_after": {"value": 3, "unit": "hours"}, "repeat": {"enabled": False, "count": 3}})
    return check, phones


async def _finish(hass: HomeAssistant, check: dv.DeliveryCheck) -> None:
    for _ in range(200):
        if GROUP not in check._runs:
            break
        await asyncio.sleep(0.05)
    assert GROUP not in check._runs
    await hass.async_block_till_done()


async def test_all_phones_of_a_group_are_checked_at_the_same_time_and_only_sending_is_limited(hass: HomeAssistant, fast: None) -> None:
    check, phones = await _delivery(hass, [2], trackers=False)
    assert len(NAMES) > dv.MAX_PARALLEL
    check.async_run(GROUP)
    await _finish(hass, check)
    assert set(phones.first) == set(NAMES)
    # Vorher begannen die Handys über MAX_PARALLEL erst nach der Frist (0,6 s); jetzt warten sie höchstens auf einen freien Platz zum Senden
    assert max(phones.first.values()) - min(phones.first.values()) < 0.3
    assert phones.most <= dv.MAX_PARALLEL
    assert all(state["state"] == "failed" for state in check.groups[GROUP]["members"].values())  # keines hat geantwortet: alle bis zur Frist geprüft


async def test_the_check_listens_only_to_the_entities_of_its_devices(hass: HomeAssistant, fast: None) -> None:
    check, phones = await _delivery(hass, [1], trackers=True)
    before = hass.bus.async_listeners().get("state_changed", 0)
    check.async_run(GROUP)
    for _ in range(40):
        if len(phones.first) == len(NAMES):
            break
        await asyncio.sleep(0.02)
    during = hass.bus.async_listeners().get("state_changed", 0)
    assert during - before <= 1  # ein gemeinsamer Zuhörer von Home Assistant, nie einer je Gerät
    # Die Änderung eines fremden Sensors bestätigt nichts, die des eigenen Standorts schon
    hass.states.async_set("sensor.irgendwas", "1")
    hass.states.async_set("device_tracker.handy0", "away")
    await _finish(hass, check)
    members = check.groups[GROUP]["members"]
    assert members["notify.mobile_app_handy0"]["state"] == "ok" and members["notify.mobile_app_handy1"]["state"] == "failed"
    assert hass.bus.async_listeners().get("state_changed", 0) <= before  # abgemeldet


async def test_a_device_without_entities_gets_no_state_listener(hass: HomeAssistant, fast: None, monkeypatch: pytest.MonkeyPatch) -> None:
    tracked: list[Any] = []
    real = dv.async_track_state_change_event
    monkeypatch.setattr(dv, "async_track_state_change_event", lambda hass, ids, action: tracked.append(ids) or real(hass, ids, action))
    check, _ = await _delivery(hass, [1, 2], trackers=False)
    check.async_run(GROUP)
    await _finish(hass, check)
    assert tracked == []


# ----- N10: fremder Dienst gleichen Namens -----


async def _foreign_takes_over(hass: HomeAssistant) -> list[ServiceCall]:
    await setup_alarm(hass)
    async_mock_service(hass, "notify", "mobile_app_handy")
    await _group(hass, "Familie", ["notify.mobile_app_handy"])
    assert hass.services.has_service("notify", "familie")
    # Eine andere Integration meldet danach einen Dienst gleichen Namens an (Home Assistant überschreibt ohne Rückfrage)
    return async_mock_service(hass, "notify", "familie")


async def test_removing_a_group_never_removes_a_foreign_service_of_the_same_name(hass: HomeAssistant, caplog: pytest.LogCaptureFixture) -> None:
    calls = await _foreign_takes_over(hass)
    settings = hass.data[DATA_SETTINGS]
    await settings.async_set_recipient_groups([])
    hass.data[DATA_RECIPIENT_GROUPS].async_sync()
    assert hass.services.has_service("notify", "familie")
    await hass.services.async_call("notify", "familie", {"message": "x"}, blocking=True)
    assert len(calls) == 1
    assert "belongs to another integration" in caplog.text


async def test_stopping_the_groups_never_removes_a_foreign_service_of_the_same_name(hass: HomeAssistant) -> None:
    await _foreign_takes_over(hass)
    hass.data[DATA_RECIPIENT_GROUPS].async_stop()
    assert hass.services.has_service("notify", "familie")


async def test_removing_a_group_still_removes_its_own_service(hass: HomeAssistant) -> None:
    await setup_alarm(hass)
    await _group(hass, "Familie", ["notify.mobile_app_handy"])
    await hass.data[DATA_SETTINGS].async_set_recipient_groups([])
    hass.data[DATA_RECIPIENT_GROUPS].async_sync()
    assert not hass.services.has_service("notify", "familie")


async def test_when_the_service_cannot_be_read_nothing_is_removed(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch) -> None:
    await setup_alarm(hass)
    await _group(hass, "Familie", ["notify.mobile_app_handy"])

    def broken(self: Any, domain: str) -> Any:
        raise RuntimeError("internal change")

    monkeypatch.setattr(ServiceRegistry, "async_services_for_domain", broken)
    hass.data[DATA_RECIPIENT_GROUPS].async_stop()
    monkeypatch.undo()
    assert hass.services.has_service("notify", "familie")
