"""
Neustart mitten im Alarm (2.40.0, Review LOG-01, LOG-03, LOG-15).

Zusagen, die hier gesichert sind:
- LOG-01: Fehlt ein Gerät (oder sein Dienst) beim Start von Home Assistant noch, holt der Alarm den Schritt nach, sobald es da ist: genau einmal, ohne die
  nächsten Schritte aufzuhalten, "Rückgängig nach einer Zeit" zählt ab dem gelungenen Aufruf, ein Ton spielt nur seinen Rest. Ein späterer Schritt für dasselbe
  Gerät ersetzt den vorgemerkten. Deaktivieren während des Nachholens: nichts schaltet mehr. Im laufenden Betrieb ändert sich nichts.
- LOG-03: Ein durchgelaufener Ablauf wiederholt nach Neuladen oder Neustart seinen letzten Schritt nicht; was nebenher noch läuft, geht mit dem Rest weiter.
- LOG-15: Eine Alarmmeldung, deren Dienst beim Start noch fehlt, geht hinaus, sobald es ihn gibt, solange der Alarm läuft.
"""

from __future__ import annotations

from datetime import timedelta
from typing import Any
from unittest.mock import patch

import pytest
from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.const import EVENT_HOMEASSISTANT_STARTED
from homeassistant.core import CoreState, HomeAssistant, ServiceCall, State
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_mock_service, mock_restore_cache_with_extra_data

from custom_components.alarmageddon.const import DOMAIN, WORKFLOW_STORE_KEY
from custom_components.alarmageddon.controller import AlarmController
from custom_components.alarmageddon.settings import async_get_settings

from .conftest import ALARM, FRONT_DOOR, MOTION, WINDOW, options, setup_alarm
from .test_alarm import advance, call, open_sensor, settle, state
from .test_review_1_87 import _ids

SIREN, LIGHT = "switch.sirene", "switch.licht"
PLAYER, OTHER = "media_player.wohnzimmer", "media_player.kueche"
KEY = f"{WORKFLOW_STORE_KEY}.neustart"


def act(service: str = "turn_on", target: str = SIREN, **more: Any) -> dict[str, Any]:
    return {"type": "action", "action": f"switch.{service}", "target": [target], **more}


def tone(duration: int, *players: str, **more: Any) -> dict[str, Any]:
    return {"type": "sound", "players": list(players or [PLAYER]), "sound": "siren", "duration": duration, "volume": 0.9, "restore": True, **more}


def wait(seconds: int) -> dict[str, Any]:
    return {"type": "wait", "seconds": seconds}


def switches(hass: HomeAssistant) -> dict[str, list[str]]:
    """Die Schalter-Integration ist geladen: Dienste, die wirklich schalten. Ein Gerät, das fehlt, überspringt Home Assistant ohne Fehler."""
    calls: dict[str, list[str]] = {"turn_on": [], "turn_off": [], "toggle": []}

    def make(name: str):
        async def handler(service_call: ServiceCall) -> None:
            for entity in _ids(service_call):
                now = hass.states.get(entity)
                if now is None or now.state == "unavailable":
                    continue
                calls[name].append(entity)
                to = {"turn_on": "on", "turn_off": "off"}.get(name) or ("off" if now.state == "on" else "on")
                hass.states.async_set(entity, to)

        return handler

    for name in calls:
        hass.services.async_register("switch", name, make(name))
    return calls


async def start(hass: HomeAssistant, hass_storage, run: dict[str, Any] | None = None, *, running: bool = False, **opts: Any) -> MockConfigEntry:
    """Home Assistant startet, während der Alarm (Modus Anwesend) läuft; `run`: der gespeicherte Ablauf, None = beim Auslösen fiel es aus."""
    if not running:
        hass.set_state(CoreState.starting)
    if run is not None:
        data = {"trigger": "home", "index": 0, "test": False, "snapshot": {}, "sonos": [], "steps": None, **run}
        hass_storage[KEY] = {"version": 1, "minor_version": 1, "key": KEY, "data": data}
    data = {"mode": "home", "deadline": None, "bypassed": [], "triggered_by": WINDOW, "changed_by": None}
    mock_restore_cache_with_extra_data(hass, [(State(ALARM, "triggered"), data)])
    if not running:
        hass.set_state(CoreState.starting)  # das Füllen der Ablage setzt den Zustand zurück
    for entity in (FRONT_DOOR, WINDOW, MOTION):
        hass.states.async_set(entity, "off")
    entry = MockConfigEntry(domain=DOMAIN, entry_id="neustart", title="Haus", data={"name": "Haus"}, options=options(**opts))
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    return entry


async def started(hass: HomeAssistant) -> None:
    hass.set_state(CoreState.running)
    hass.bus.async_fire(EVENT_HOMEASSISTANT_STARTED)
    await settle(hass)


# ----- LOG-01: nachholen, was beim Start noch fehlt -----


@pytest.mark.parametrize("missing", ["service", "entity", "unavailable"])
@pytest.mark.parametrize("saved", [None, {}], ids=["beim Neustart abgelaufen", "Alarm lief schon"])
async def test_the_siren_is_switched_once_it_is_there(hass: HomeAssistant, hass_storage, freezer, missing: str, saved: dict | None) -> None:
    """Die Sirene ist beim Start noch nicht da: sie schaltet, sobald sie da ist, genau einmal, und beim Deaktivieren wieder aus."""
    if missing != "service":
        calls = switches(hass)
    if missing == "unavailable":
        hass.states.async_set(SIREN, "unavailable", {"restored": True})
    entry = await start(hass, hass_storage, saved, workflows={"home": [act(restore=True), act(target=LIGHT)]})
    await advance(hass, freezer, 5)
    if missing == "service":
        calls = switches(hass)
    assert calls["turn_on"] == []
    await started(hass)
    await advance(hass, freezer, 10)
    hass.states.async_set(SIREN, "off")
    await advance(hass, freezer, 2)
    assert calls["turn_on"] == [SIREN] and hass.states.get(SIREN).state == "on"
    await advance(hass, freezer, 300)
    assert calls["turn_on"] == [SIREN] and calls["turn_off"] == []
    assert entry.runtime_data.workflow.running is not None
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert hass.states.get(SIREN).state == "off"


async def test_a_missing_siren_never_holds_up_the_next_steps(hass: HomeAssistant, hass_storage, freezer) -> None:
    """Der Schritt wartet auf sein Gerät ("Warten, bis zurückgeschaltet"): das Licht danach geht trotzdem sofort an."""
    calls = switches(hass)
    hass.states.async_set(LIGHT, "off")
    await start(hass, hass_storage, workflows={"home": [act(wait=True, undo_after=60), act(target=LIGHT)]})
    assert calls["turn_on"] == [LIGHT]


async def test_the_undo_counts_from_the_call_that_worked(hass: HomeAssistant, hass_storage, freezer) -> None:
    calls = switches(hass)
    await start(hass, hass_storage, workflows={"home": [act(undo_after=60)]})
    await started(hass)
    await advance(hass, freezer, 40)
    hass.states.async_set(SIREN, "off")
    await advance(hass, freezer, 2)
    assert calls["turn_on"] == [SIREN]
    await advance(hass, freezer, 57)
    assert calls["turn_off"] == [], "nicht vor der eingestellten Zeit"
    await advance(hass, freezer, 4)
    assert calls["turn_off"] == [SIREN]
    await advance(hass, freezer, 300)
    assert calls["turn_on"] == [SIREN] and calls["turn_off"] == [SIREN], "kein zweiter Gegendienst"


@pytest.mark.parametrize("service", ["alarm_disarm", "acknowledge"])
async def test_ending_the_alarm_ends_the_catching_up(hass: HomeAssistant, hass_storage, freezer, service: str) -> None:
    calls = switches(hass)
    await start(hass, hass_storage, workflows={"home": [act(undo_after=60), act("toggle", LIGHT)]})
    await started(hass)
    domain = "alarm_control_panel" if service == "alarm_disarm" else DOMAIN
    await hass.services.async_call(domain, service, {"entity_id": ALARM}, blocking=True)
    await settle(hass)
    for entity in (SIREN, LIGHT):
        hass.states.async_set(entity, "off")
    await advance(hass, freezer, 5)
    await advance(hass, freezer, 300)
    assert calls == {"turn_on": [], "turn_off": [], "toggle": []}


async def test_a_later_step_for_the_same_device_replaces_the_missed_one(hass: HomeAssistant, hass_storage, freezer) -> None:
    """Sirene ein, 30 s warten, Sirene aus: kommt sie erst nach 60 s, geht sie nicht mehr an."""
    calls = switches(hass)
    await start(hass, hass_storage, workflows={"home": [act(), wait(30), act("turn_off")]})
    await started(hass)
    await advance(hass, freezer, 31)
    await advance(hass, freezer, 29)
    hass.states.async_set(SIREN, "off")
    await advance(hass, freezer, 2)
    await advance(hass, freezer, 60)
    assert calls["turn_on"] == [] and calls["turn_off"] == [SIREN]


async def test_only_the_missing_device_of_a_step_is_caught_up(hass: HomeAssistant, hass_storage, freezer) -> None:
    calls = switches(hass)
    hass.states.async_set(LIGHT, "off")
    await start(hass, hass_storage, workflows={"home": [{**act("toggle"), "target": [SIREN, LIGHT]}]})
    assert calls["toggle"] == [LIGHT], "was da ist, schaltet sofort"
    await started(hass)
    hass.states.async_set(SIREN, "off")
    await advance(hass, freezer, 2)
    await advance(hass, freezer, 200)
    assert calls["toggle"] == [LIGHT, SIREN], "jedes Gerät genau einmal"


async def test_after_the_time_limit_the_step_fails_as_usual(hass: HomeAssistant, hass_storage, freezer, monkeypatch) -> None:
    """Der Dienst kommt nie: nach der Frist ein letzter Versuch, der Schritt gilt als gescheitert (Zeitachse, Selbsttest), danach nichts mehr."""
    failed: list[str] = []
    record = AlarmController.record
    monkeypatch.setattr(AlarmController, "record", lambda self, kind, **data: (failed.append(data["action"]) if kind == "step_failed" else None, record(self, kind, **data)))
    await start(hass, hass_storage, workflows={"home": [act()]})
    await advance(hass, freezer, 600)
    assert not failed, "der Start dauert noch"
    await started(hass)
    await advance(hass, freezer, 60)
    assert not failed
    await advance(hass, freezer, 62)
    await advance(hass, freezer, 2)
    assert failed == ["switch.turn_on"]
    calls = switches(hass)
    hass.states.async_set(SIREN, "off")
    await advance(hass, freezer, 60)
    assert calls["turn_on"] == []


async def test_a_broken_store_never_stops_the_catching_up(hass: HomeAssistant, hass_storage, freezer) -> None:
    """Merken und Mitschreiben sind Zusatz: scheitern sie, schaltet die Sirene trotzdem."""
    calls = switches(hass)
    entry = await start(hass, hass_storage, workflows={"home": [act(restore=True)]})
    with patch.object(entry.runtime_data.workflow._store, "async_delay_save", side_effect=RuntimeError("store broken")):
        hass.states.async_set(SIREN, "off")
        await advance(hass, freezer, 2)
    assert calls["turn_on"] == [SIREN]


async def test_in_normal_operation_a_missing_device_is_never_caught_up(hass: HomeAssistant, freezer) -> None:
    calls = switches(hass)
    hass.states.async_set(SIREN, "unavailable")
    await setup_alarm(hass, workflows={"home": [act()]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    hass.states.async_set(SIREN, "off")
    await advance(hass, freezer, 10)
    assert calls["turn_on"] == []


async def test_a_second_restart_keeps_the_missed_step(hass: HomeAssistant, hass_storage, freezer) -> None:
    """Neuladen (Speichern im Panel), während die Sirene noch fehlt: der Schritt ist nicht vergessen und kommt genau einmal."""
    calls = switches(hass)
    hass.states.async_set(LIGHT, "off")
    entry = await start(hass, hass_storage, workflows={"home": [act(), act(target=LIGHT), wait(1)]})
    await started(hass)
    await advance(hass, freezer, 3)
    assert await hass.config_entries.async_reload(entry.entry_id)
    await settle(hass)
    await advance(hass, freezer, 10)
    hass.states.async_set(SIREN, "off")
    await advance(hass, freezer, 2)
    await advance(hass, freezer, 60)
    assert calls["turn_on"] == [LIGHT, SIREN]


async def test_an_undo_that_is_due_waits_for_its_device(hass: HomeAssistant, hass_storage, freezer) -> None:
    """Die Zeit lief während des Neustarts ab, die Sirene ist noch nicht da: sie geht aus, sobald sie da ist (nie länger an als nötig)."""
    calls = switches(hass)
    due = {"domain": "switch", "service": "turn_off", "target": [SIREN], "at": (dt_util.utcnow() - timedelta(seconds=5)).isoformat()}
    await start(hass, hass_storage, {"index": 1, "undo": [due]}, workflows={"home": [act(undo_after=60), wait(900)]})
    assert calls["turn_off"] == []
    await started(hass)
    hass.states.async_set(SIREN, "on")
    await advance(hass, freezer, 2)
    assert calls["turn_off"] == [SIREN] and calls["turn_on"] == []


@pytest.mark.parametrize("more", [{}, {"wait": True}], ids=["nebenher", "abgewartet"])
async def test_a_tone_plays_its_rest_once_the_speaker_is_there(hass: HomeAssistant, hass_storage, freezer, more: dict[str, Any]) -> None:
    """60 s Alarmton, der Lautsprecher kommt nach 20 s: er spielt rund 40 s und stoppt; beim Deaktivieren hat er seine Lautstärke wieder."""
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    hass.states.async_set(OTHER, "idle", {"volume_level": 0.2})
    calls = {name: async_mock_service(hass, "media_player", name) for name in ("play_media", "media_stop", "volume_set")}
    on = switches(hass)
    hass.states.async_set(LIGHT, "off")
    await start(hass, hass_storage, workflows={"home": [tone(60, PLAYER, OTHER, **more), act(target=LIGHT)]})
    assert [c.data["entity_id"] for c in calls["play_media"]] == [[OTHER]]
    await started(hass)
    await advance(hass, freezer, 20)
    hass.states.async_set(PLAYER, "idle", {"volume_level": 0.3})
    await advance(hass, freezer, 1)
    assert [c.data["entity_id"] for c in calls["play_media"]] == [[OTHER], [PLAYER]]
    await advance(hass, freezer, 37)
    assert not calls["media_stop"]
    await advance(hass, freezer, 3)
    await advance(hass, freezer, 1)
    assert sorted(e for c in calls["media_stop"] for e in c.data["entity_id"]) == [OTHER, PLAYER], "beide enden zur eingestellten Zeit"
    assert on["turn_on"] == [LIGHT]
    calls["volume_set"].clear()
    await call(hass, "alarm_disarm")
    await settle(hass)
    levels = {e: c.data["volume_level"] for c in calls["volume_set"] for e in _ids(c)}
    assert levels == {PLAYER: 0.3, OTHER: 0.2}


@pytest.mark.parametrize("later", [30, 40], ids=["genau um", "lange um"])
async def test_a_tone_whose_time_is_up_is_never_caught_up(hass: HomeAssistant, hass_storage, freezer, later: int) -> None:
    """Auch genau am Ende nicht: eine Dauer von 0 hiesse "bis deaktiviert"."""
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    played = async_mock_service(hass, "media_player", "play_media")
    level = async_mock_service(hass, "media_player", "volume_set")
    async_mock_service(hass, "media_player", "media_stop")
    await start(hass, hass_storage, workflows={"home": [tone(30)]})
    await started(hass)
    await advance(hass, freezer, later)
    hass.states.async_set(PLAYER, "idle", {"volume_level": 0.3})
    await advance(hass, freezer, 2)
    await advance(hass, freezer, 200)
    assert not played and not level


# ----- LOG-03: ein durchgelaufener Ablauf -----


async def test_a_finished_flow_never_repeats_its_last_step_after_saving(hass: HomeAssistant, freezer) -> None:
    calls = switches(hass)
    hass.states.async_set(SIREN, "off")
    entry = await setup_alarm(hass, workflows={"home": [act(undo_after=60)]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await advance(hass, freezer, 61)
    assert calls["turn_on"] == [SIREN] and calls["turn_off"] == [SIREN]
    for _ in range(2):
        assert await hass.config_entries.async_reload(entry.entry_id)
        await settle(hass)
        await advance(hass, freezer, 5)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert calls["turn_on"] == [SIREN], "die Sirene ging beim Speichern noch einmal an"


async def test_a_message_as_the_last_step_goes_out_once(hass: HomeAssistant, freezer) -> None:
    sent = async_mock_service(hass, "notify", "mobile_app_test")
    entry = await setup_alarm(hass, workflows={"home": [{"type": "notify", "targets": ["notify.mobile_app_test"], "message": "Alarm"}]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    before = len(sent)
    assert before
    assert await hass.config_entries.async_reload(entry.entry_id)
    await settle(hass)
    assert len(sent) == before


async def test_the_undo_of_a_finished_flow_goes_on_after_saving(hass: HomeAssistant, freezer) -> None:
    calls = switches(hass)
    hass.states.async_set(SIREN, "off")
    entry = await setup_alarm(hass, workflows={"home": [act(undo_after=60)]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await advance(hass, freezer, 30)
    assert await hass.config_entries.async_reload(entry.entry_id)
    await settle(hass)
    await advance(hass, freezer, 28)
    assert calls["turn_off"] == []
    await advance(hass, freezer, 4)
    assert calls["turn_on"] == [SIREN] and calls["turn_off"] == [SIREN]


@pytest.mark.parametrize("done", [False, True], ids=["Absturz im letzten Schritt", "fertig"])
async def test_only_a_finished_last_step_is_not_repeated(hass: HomeAssistant, hass_storage, freezer, done: bool) -> None:
    """Fiel Home Assistant mitten im letzten Schritt aus, läuft er noch einmal (im Zweifel alarmieren), auch mit einem Stand von früher ohne Vermerk."""
    calls = switches(hass)
    hass.states.async_set(SIREN, "off")
    await start(hass, hass_storage, {"index": 1, **({"done": True} if done else {})}, running=True, workflows={"home": [act(target=LIGHT), act()]})
    assert calls["turn_on"] == ([] if done else [SIREN])


async def test_each_of_two_flows_is_finished_for_itself(hass: HomeAssistant, hass_storage, freezer) -> None:
    calls = switches(hass)
    for entity in (SIREN, LIGHT):
        hass.states.async_set(entity, "off")
    run = {"index": 0, "done": True, "also": {"trigger": "always", "index": 0}}
    await start(hass, hass_storage, run, running=True, workflows={"home": [act()], "always": [act(target=LIGHT)]})
    assert calls["turn_on"] == [LIGHT]


async def test_a_tone_and_a_group_of_a_finished_flow_go_on(hass: HomeAssistant, hass_storage, freezer) -> None:
    """Der Ablauf ist durch, ein Ton nebenher hat noch 30 s und eine Gruppe läuft "bis deaktiviert": beide gehen weiter."""
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    hass.states.async_set(PLAYER, "idle", {"volume_level": 0.3})
    hass.states.async_set(LIGHT, "off")
    played = async_mock_service(hass, "media_player", "play_media")
    stopped = async_mock_service(hass, "media_player", "media_stop")
    async_mock_service(hass, "media_player", "volume_set")
    calls = switches(hass)
    group = {"type": "group", "mode": "until_disarmed", "steps": [act("toggle", LIGHT, wait=True), wait(5)]}
    run = {"index": 1, "done": True, "endless": [0], "tones": [{"index": 1, "until": (dt_util.utcnow() + timedelta(seconds=30)).isoformat()}]}
    await start(hass, hass_storage, run, running=True, workflows={"home": [group, tone(60)]})
    assert len(played) == 1 and calls["toggle"] == [LIGHT]
    await advance(hass, freezer, 6)
    assert len(calls["toggle"]) == 2
    await advance(hass, freezer, 26)
    assert len(stopped) == 1


# ----- LOG-15: die Alarmmeldung, deren Dienst beim Start fehlt -----


@pytest.mark.parametrize("own", [False, True], ids=["Standardmeldung", "Push-Schritt"])
async def test_the_alarm_message_is_sent_once_its_service_is_there(hass: HomeAssistant, hass_storage, freezer, own: bool) -> None:
    """Nur ein Alarm, der während des Neustarts beginnt, meldet beim Start: die Eingangsverzögerung lief ab."""
    await _expired(hass, hass_storage, own)
    await started(hass)
    await advance(hass, freezer, 5)
    sent = async_mock_service(hass, "notify", "mobile_app_test")
    await advance(hass, freezer, 2)
    await advance(hass, freezer, 60)
    assert len(sent) == 1


async def test_no_late_alarm_message_after_disarming(hass: HomeAssistant, hass_storage, freezer) -> None:
    await _expired(hass, hass_storage, False)
    await started(hass)
    await call(hass, "alarm_disarm")
    await settle(hass)
    sent = async_mock_service(hass, "notify", "mobile_app_test")
    await advance(hass, freezer, 5)
    assert not sent


async def _expired(hass: HomeAssistant, hass_storage, own: bool, target: str = "notify.mobile_app_test") -> None:
    """Neustart in der Eingangsverzögerung, die dabei abgelaufen ist: der Alarm beginnt, während Home Assistant noch startet."""
    steps = [{"type": "notify", "targets": ["notify.mobile_app_test"], "message": "Alarm"}] if own else []
    data = {"mode": "home", "deadline": (dt_util.utcnow() - timedelta(seconds=5)).isoformat(), "bypassed": [], "triggered_by": FRONT_DOOR, "changed_by": None}
    mock_restore_cache_with_extra_data(hass, [(State(ALARM, "pending"), data)])
    hass.set_state(CoreState.starting)
    for entity in (FRONT_DOOR, WINDOW, MOTION):
        hass.states.async_set(entity, "off")
    entry = MockConfigEntry(domain=DOMAIN, entry_id="neustart", title="Haus", data={"name": "Haus"}, options=options(workflows={"home": steps}))
    entry.add_to_hass(hass)
    settings = await async_get_settings(hass)
    await settings.async_set_notify({**settings.notify, "alarm_targets": [target]})
    assert await hass.config_entries.async_setup(entry.entry_id)
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED


async def test_a_missing_member_of_a_recipient_group_gets_the_message_later(hass: HomeAssistant, hass_storage, freezer) -> None:
    """Die Gruppe selbst gibt es schon, eines ihrer Handys noch nicht: es bekommt die Meldung, sobald sein Dienst da ist, das andere genau einmal."""
    first = async_mock_service(hass, "notify", "mobile_app_eins")
    settings = await async_get_settings(hass)
    await settings.async_set_recipient_groups([{"id": "g1", "name": "familie", "members": ["notify.mobile_app_eins", "notify.mobile_app_zwei"]}])
    await _expired(hass, hass_storage, False, "notify.familie")
    assert len(first) == 1
    await started(hass)
    second = async_mock_service(hass, "notify", "mobile_app_zwei")
    await advance(hass, freezer, 2)
    await advance(hass, freezer, 60)
    assert len(first) == 1 and len(second) == 1


async def test_waiting_until_switched_back_finds_the_undo_of_the_devices_that_were_ready(hass: HomeAssistant) -> None:
    """Fehlte beim Start ein Gerät des Schritts, nennt der vorgemerkte Gegendienst nur die übrigen; nach einem Neuladen wartet der Schritt trotzdem auf ihn."""
    entry = await setup_alarm(hass)
    workflow = entry.runtime_data.workflow
    other = {"domain": "switch", "service": "turn_off", "target": ["switch.c"], "at": 0}
    partly = {"domain": "switch", "service": "turn_off", "target": ["switch.a"], "at": 0}
    workflow._run = {"undo": [other, partly]}
    assert workflow._find_undo("switch", "turn_on", {"entity_id": ["switch.a", "switch.b"]}) is partly
    assert workflow._find_undo("switch", "turn_on", {"entity_id": ["switch.b"]}) is None
    assert workflow._find_undo("switch", "turn_off", {"entity_id": ["switch.a", "switch.b"]}) is None
    workflow._run = None
