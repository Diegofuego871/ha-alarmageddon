"""
Code-Review 1.142.0, Teil S (Start der Alarmaktionen nach Neustart und Neuladen): jeder Fehler zuerst gegen den alten Code rot gesehen.

Seit 1.141.1 endet eine wiederhergestellte Verzögerung, bevor die Aktionen starten, und ihr Zeitgeber läuft, während der Start einen gespeicherten Lauf
aufräumt. Ein Alarm oder das Scharfschalten kann darum mitten im Start der Aktionen beginnen. Zusagen, die hier gesichert sind:
- W1: Steht der Alarm schon beim Start, beginnen seine Aktionen sofort, nicht erst, wenn die Geräte eines gespeicherten Laufs (Test, früherer Alarm)
  zurückgestellt sind (mit hängenden Lautsprechern bis Geräte mal Aufrufe mal SERVICE_TIMEOUT).
- W2: Beginnt ein Alarm oder das Scharfschalten, während der Start die Ablage liest, bleibt dieser Lauf der laufende: der gespeicherte Lauf ersetzt ihn
  nie, die Sirene läuft genau einmal an, die Aktionen beim Scharfschalten laufen zu Ende, und der alte Lauf bleibt nicht in der Ablage stehen.
- W3: Ein Alarm, der beginnt, während der Start einen Lauf neben dem Alarm aufräumt, übernimmt dessen Gegendienste mit ihrer Zeit.
- W4: Beginnt ein Alarm, während der Start die Geräte eines gespeicherten Laufs zurückstellt, schaltet das Zurückstellen seine Sirene nie aus, und ein
  Gerät, das gerade zurückgestellt wird, schaltet der Alarm erst danach ein. Deaktivieren stellt auf den Stand vor dem gespeicherten Lauf zurück.
- W5: Ein gespeicherter Alarmlauf wird nur fortgesetzt, wenn er zum laufenden Alarm gehört; der eines früheren Alarms wird zurückgestellt, und die
  Aktionen des laufenden Alarms beginnen von vorn.
- Pflichtfälle des Automaten (CLAUDE.md): Deaktivieren während der Verzögerung, Neustart während des Alarms, Sensor fällt im scharfen Zustand aus,
  jeweils während der Start einen gespeicherten Lauf zurückstellt.
"""

from __future__ import annotations

import asyncio
from datetime import timedelta
from typing import Any

from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import async_fire_time_changed, async_mock_service

from custom_components.alarmageddon import workflow as wf

from .conftest import ALARM, FRONT_DOOR, WINDOW
from .test_alarm import advance, settle, state
from .test_review_1_58 import ENTRY_ID, SIREN, SIREN_ON, WORKFLOW_KEY, _boot, _restore_cache
from .test_review_1_141_1_c import ARMED_STEP, BLINDS, PLAYERS, RUNNING, _alarm_run, _finish, _in, _now_state, _slow_boot, _until
from .test_review_1_141_1_c import _Hang as _HangC

LIGHT = "light.flur"
LIGHT_ON = {"type": "action", "action": "light.turn_on", "target": [LIGHT]}
PLAYER_BEFORE = {"state": "idle", "attributes": {"volume_level": 0.2}}


class _Hang(_HangC):
    """Wie in Teil C, zählt dazu die Aufrufe an die Lautsprecher."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.calls: list[ServiceCall] = []
        super().__init__(hass)

    async def _call(self, call: ServiceCall) -> None:
        self.calls.append(call)
        await super()._call(call)


def _stored_run(hass_storage: dict[str, Any], *, test: bool = True, siren: str | None = None, players: bool = True, **more: Any) -> dict[str, Any]:
    """
    Beim Neustart lag ein Lauf in der Ablage (ein Test oder der Alarmlauf eines früheren Alarms). `siren`: die Sirene steht in seinem Schnappschuss
    ("last": nach den Lautsprechern, "first": davor), sie war vor dem Lauf aus.
    """
    snapshot: dict[str, Any] = {}
    if siren == "first":
        snapshot[SIREN] = {"state": "off", "attributes": {}}
    if players:
        snapshot.update({p: PLAYER_BEFORE for p in PLAYERS})
    if siren == "last":
        snapshot[SIREN] = {"state": "off", "attributes": {}}
    run = {"trigger": "home", "index": 0, "test": test, "steps": None, "sonos": [], "snapshot": snapshot, **({} if test else {"prepared": True}), **more}
    hass_storage[WORKFLOW_KEY] = {"version": 1, "key": WORKFLOW_KEY, "data": run}
    return run


def _players(hass: HomeAssistant) -> dict[str, list[ServiceCall]]:
    return {name: async_mock_service(hass, "media_player", name) for name in ("media_stop", "volume_set")}


def _slow_load(monkeypatch) -> tuple[asyncio.Event, asyncio.Event]:
    """
    Die Ablage der Aktionen liest langsam (Festplatte): der Inhalt ist gelesen, die Antwort kommt erst, wenn der Test das Tor öffnet. Solange steht
    der Start der Aktionen vor dem ersten Blick in die Ablage, ihr Zuhörer hört aber schon zu.
    """
    reached, gate = asyncio.Event(), asyncio.Event()
    original = wf._store

    def slow_store(hass: HomeAssistant, entry_id: str) -> Store:
        created = original(hass, entry_id)
        load = created.async_load

        async def slow_load() -> Any:
            data = await load()
            reached.set()
            await gate.wait()
            return data

        created.async_load = slow_load
        return created

    monkeypatch.setattr(wf, "_store", slow_store)
    return reached, gate


async def _boot_while_loading(hass: HomeAssistant, reached: asyncio.Event, **overrides: Any) -> tuple[asyncio.Task, Any]:
    boot = asyncio.create_task(_boot(hass, **overrides))
    await asyncio.wait_for(reached.wait(), 5)
    return boot, hass.config_entries.async_get_entry(ENTRY_ID)


async def _open_gate(hass: HomeAssistant, gate: asyncio.Event, boot: asyncio.Task) -> None:
    gate.set()
    await asyncio.wait_for(boot, 30)
    await settle(hass)


def _stored(hass_storage: dict[str, Any]) -> Any:
    return (hass_storage.get(WORKFLOW_KEY) or {}).get("data")


# ----- W1: der Alarm wartet nie auf das Zurückstellen eines gespeicherten Laufs -----


async def test_alarm_standing_at_the_start_runs_its_actions_before_a_stored_test_is_restored(hass: HomeAssistant, hass_storage) -> None:
    siren = async_mock_service(hass, "switch", "turn_on")
    hang = _Hang(hass)
    _stored_run(hass_storage)
    _restore_cache(hass, "triggered", mode="home", triggered_by=WINDOW)
    boot, entry = await _slow_boot(hass, hang, workflows={"home": SIREN_ON})
    try:
        await _until(lambda: siren)
        assert not hang.release.is_set() and not boot.done(), "die Sirene läuft, während die Lautsprecher des Tests noch zurückgestellt werden"
    finally:
        await _finish(hass, hang, boot)
    assert len(siren) == 1 and _alarm_run(entry)


async def test_expired_entry_delay_starts_the_siren_before_a_stored_test_is_restored(hass: HomeAssistant, hass_storage) -> None:
    siren = async_mock_service(hass, "switch", "turn_on")
    off = async_mock_service(hass, "switch", "turn_off")
    hang = _Hang(hass)
    _stored_run(hass_storage, siren="first")
    _restore_cache(hass, "pending", mode="home", triggered_by=FRONT_DOOR, deadline=_in(-5))
    boot, entry = await _slow_boot(hass, hang, workflows={"home": SIREN_ON})
    try:
        await _until(lambda: siren)
        assert not boot.done()
    finally:
        await _finish(hass, hang, boot)
    assert [c.data["entity_id"] for c in siren] == [[SIREN]]
    assert not off, "die Sirene des Alarms geht an den Alarm über, das Zurückstellen des Tests schaltet sie nicht aus"
    assert _alarm_run(entry)


# ----- W2: ein Lauf, der während des Lesens der Ablage beginnt, bleibt -----


async def test_alarm_beginning_while_the_start_reads_the_store_runs_its_actions_once(hass: HomeAssistant, hass_storage, monkeypatch) -> None:
    siren = async_mock_service(hass, "switch", "turn_on")
    _players(hass)
    reached, gate = _slow_load(monkeypatch)
    _stored_run(hass_storage)
    _restore_cache(hass, "pending", mode="home", triggered_by=FRONT_DOOR, deadline=_in(1))
    boot, entry = await _boot_while_loading(hass, reached, workflows={"home": SIREN_ON})
    try:
        await _until(lambda: siren)
        assert _now_state(hass) == AlarmControlPanelState.TRIGGERED
    finally:
        await _open_gate(hass, gate, boot)
    assert len(siren) == 1, "die Sirene läuft genau einmal an, der gespeicherte Test startet den Alarm nicht ein zweites Mal"
    assert _alarm_run(entry)
    assert not (_stored(hass_storage) or {}).get("test"), "der Test steht nicht mehr in der Ablage"


async def test_stored_alarm_run_never_replaces_an_alarm_that_began_while_the_start_reads_the_store(hass: HomeAssistant, hass_storage, monkeypatch) -> None:
    """Ein Alarmlauf eines früheren Alarms (älterer Stand ohne Angabe des Alarms) in der Ablage: der Alarm, der gerade begann, bleibt der laufende."""
    siren = async_mock_service(hass, "switch", "turn_on")
    _players(hass)
    reached, gate = _slow_load(monkeypatch)
    _stored_run(hass_storage, test=False)
    _restore_cache(hass, "pending", mode="home", triggered_by=FRONT_DOOR, deadline=_in(1))
    boot, entry = await _boot_while_loading(hass, reached, workflows={"home": SIREN_ON})
    try:
        await _until(lambda: siren)
        running = entry.runtime_data.workflow.running
    finally:
        await _open_gate(hass, gate, boot)
    assert len(siren) == 1
    assert entry.runtime_data.workflow.running is running and _alarm_run(entry)


async def test_arming_while_the_start_reads_the_store_lets_the_actions_on_arming_finish(hass: HomeAssistant, hass_storage, monkeypatch) -> None:
    armed = async_mock_service(hass, "switch", "turn_on")
    _players(hass)
    reached, gate = _slow_load(monkeypatch)
    _stored_run(hass_storage)
    _restore_cache(hass, "arming", mode="away", deadline=_in(1))
    boot, entry = await _boot_while_loading(hass, reached, workflows_armed={"away": [{"type": "wait", "seconds": 3}, *ARMED_STEP]})
    try:
        await _until(lambda: _now_state(hass) == AlarmControlPanelState.ARMED_AWAY and entry.runtime_data.workflow.running is not None)
    finally:
        await _open_gate(hass, gate, boot)
    run = entry.runtime_data.workflow.running
    assert run is not None and run.get("phase") == "armed", "die Aktionen beim Scharfschalten laufen weiter"
    assert not (_stored(hass_storage) or {}).get("test"), "der Test steht nicht mehr in der Ablage (er würde beim nächsten Start noch einmal zurückgestellt)"
    await _until(lambda: armed)
    assert [c.data["entity_id"] for c in armed] == [[BLINDS]], "genau einmal"


# ----- W3: ein Alarm, der während des Aufräumens beginnt, übernimmt die Gegendienste -----


async def test_alarm_from_the_entry_delay_while_the_start_cleans_up_takes_over_the_counter_service(hass: HomeAssistant, hass_storage, freezer, monkeypatch) -> None:
    on = async_mock_service(hass, "switch", "turn_on")
    off = async_mock_service(hass, "switch", "turn_off")
    light = async_mock_service(hass, "light", "turn_on")
    reached, gate = asyncio.Event(), asyncio.Event()
    original = wf._store

    def slow_store(hass: HomeAssistant, entry_id: str) -> Store:
        created = original(hass, entry_id)
        remove = created.async_remove

        async def slow_remove() -> None:
            if not gate.is_set():
                reached.set()
                await gate.wait()
            await remove()

        created.async_remove = slow_remove
        return created

    monkeypatch.setattr(wf, "_store", slow_store)
    plug = {"type": "action", "action": "switch.turn_on", "target": [SIREN], "undo_after": 300}
    pending = {"domain": "switch", "service": "turn_off", "target": [SIREN], "at": (dt_util.utcnow() + timedelta(seconds=300)).isoformat()}
    run = {"trigger": "home", "index": 0, "test": False, "after": True, "phase": "pending", "snapshot": {}, "sonos": [], "steps": [plug], "undo": [pending]}
    hass_storage[WORKFLOW_KEY] = {"version": 1, "key": WORKFLOW_KEY, "data": run}
    _restore_cache(hass, "pending", mode="home", triggered_by=FRONT_DOOR, deadline=_in(3))
    boot = asyncio.create_task(_boot(hass, workflows={"home": [LIGHT_ON, {"type": "wait", "seconds": 3600}]}))
    await asyncio.wait_for(reached.wait(), 5)
    freezer.tick(timedelta(seconds=5))
    async_fire_time_changed(hass, dt_util.utcnow())
    for _ in range(20):
        await asyncio.sleep(0)
    assert _now_state(hass) == AlarmControlPanelState.TRIGGERED, "der Alarm beginnt, während der Start die Ablage aufräumt"
    gate.set()
    await asyncio.wait_for(boot, 5)
    await settle(hass)
    entry = hass.config_entries.async_get_entry(ENTRY_ID)
    run = entry.runtime_data.workflow.running
    assert run is not None and _alarm_run(entry) and not run.get("held") and run.get("undo"), "der Alarm bleibt der laufende Lauf und trägt den Gegendienst"
    assert len(light) == 1 and not on, "die Alarmaktionen laufen genau einmal, die Schritte des alten Laufs nicht noch einmal"
    await advance(hass, freezer, 293)
    assert not off, "nicht vor der Zeit"
    await advance(hass, freezer, 3)
    assert [c.data["entity_id"] for c in off] == [[SIREN]]


async def test_stored_test_with_a_counter_service_switches_back_at_the_start(hass: HomeAssistant, hass_storage) -> None:
    """Ein Test endet mit dem Neustart: sein vorgemerkter Gegendienst läuft sofort, nicht erst zur Zeit (wie bei jedem Ende eines Tests)."""
    off = async_mock_service(hass, "switch", "turn_off")
    pending = {"domain": "switch", "service": "turn_off", "target": [SIREN], "at": (dt_util.utcnow() + timedelta(seconds=300)).isoformat()}
    _stored_run(hass_storage, players=False, undo=[pending])
    entry = await _boot(hass)
    assert [c.data["entity_id"] for c in off] == [[SIREN]]
    assert entry.runtime_data.workflow.running is None and _stored(hass_storage) is None


# ----- W4: das Zurückstellen eines gespeicherten Laufs schaltet nie die Sirene eines Alarms aus, der währenddessen beginnt -----


async def test_alarm_beginning_while_a_stored_test_is_restored_keeps_its_siren_on(hass: HomeAssistant, hass_storage) -> None:
    on = async_mock_service(hass, "switch", "turn_on")
    off = async_mock_service(hass, "switch", "turn_off")
    hang = _Hang(hass)
    _stored_run(hass_storage, siren="last")
    _restore_cache(hass, "pending", mode="home", triggered_by=FRONT_DOOR, deadline=_in(RUNNING))
    boot, entry = await _slow_boot(hass, hang, workflows={"home": SIREN_ON})
    try:
        await _until(lambda: _now_state(hass) == AlarmControlPanelState.TRIGGERED and on)
        assert not boot.done(), "mitten im Zurückstellen"
    finally:
        await _finish(hass, hang, boot)
    assert [c.data["entity_id"] for c in on] == [[SIREN]]
    assert not off, "die Sirene des Alarms bleibt an"
    assert _alarm_run(entry)
    await entry.runtime_data.controller.async_disarm(None)
    await settle(hass)
    assert [c.data["entity_id"] for c in off] == [SIREN], "Deaktivieren stellt auf den Stand vor dem Test zurück: die Sirene war aus"


async def test_alarm_switches_a_device_on_only_after_its_restore_is_done(hass: HomeAssistant, hass_storage) -> None:
    """Die Sirene wird gerade zurückgestellt (ausgeschaltet), als der Alarm beginnt: er schaltet sie erst danach ein, nie davor."""
    order: list[str] = []
    started, release = asyncio.Event(), asyncio.Event()

    async def turn_off(_call: ServiceCall) -> None:
        started.set()
        await release.wait()
        order.append("off")

    async def turn_on(_call: ServiceCall) -> None:
        order.append("on")

    hass.services.async_register("switch", "turn_off", turn_off)
    hass.services.async_register("switch", "turn_on", turn_on)
    _players(hass)
    _stored_run(hass_storage, siren="first")
    _restore_cache(hass, "pending", mode="home", triggered_by=FRONT_DOOR, deadline=_in(1))
    boot = asyncio.create_task(_boot(hass, workflows={"home": SIREN_ON}))
    try:
        await asyncio.wait_for(started.wait(), 5)
        await _until(lambda: _now_state(hass) == AlarmControlPanelState.TRIGGERED)
        await asyncio.sleep(0.3)
        assert order == [], "der Alarm wartet, bis das Zurückstellen der Sirene fertig ist"
    finally:
        release.set()
        await asyncio.wait_for(boot, 30)
        await settle(hass)
    assert order == ["off", "on"]


async def test_alarm_disarmed_during_a_slow_restore_never_switches_the_siren_on(hass: HomeAssistant, hass_storage) -> None:
    """
    Die Sirene des gespeicherten Laufs ist noch an, als der Alarm beginnt, und das Ausschalten antwortet erst nach dem Deaktivieren. Als Zustand von
    vorher gilt "aus" (vor dem gespeicherten Lauf), nicht "an": das Ende des Alarms schaltet sie sonst wieder ein.
    """
    switched_on: list[str] = []
    started, release = asyncio.Event(), asyncio.Event()

    async def turn_off(_call: ServiceCall) -> None:
        started.set()
        await release.wait()
        hass.states.async_set(SIREN, "off")

    async def turn_on(_call: ServiceCall) -> None:
        switched_on.append(str(_now_state(hass)))
        hass.states.async_set(SIREN, "on")

    hass.states.async_set(SIREN, "on")
    hass.services.async_register("switch", "turn_off", turn_off)
    hass.services.async_register("switch", "turn_on", turn_on)
    _players(hass)
    _stored_run(hass_storage, siren="first")
    _restore_cache(hass, "pending", mode="home", triggered_by=FRONT_DOOR, deadline=_in(1))
    boot = asyncio.create_task(_boot(hass, workflows={"home": [{**step, "restore": True} for step in SIREN_ON]}))
    try:
        await asyncio.wait_for(started.wait(), 5)
        await _until(lambda: _now_state(hass) == AlarmControlPanelState.TRIGGERED)
        await asyncio.sleep(0.3)
        await hass.services.async_call("alarm_control_panel", "alarm_disarm", {"entity_id": ALARM}, blocking=True)
        await asyncio.sleep(0.3)
    finally:
        release.set()
        await asyncio.wait_for(boot, 30)
        await settle(hass)
    assert AlarmControlPanelState.DISARMED not in switched_on
    assert hass.states.get(SIREN).state == "off"


# ----- W5: nur der Alarmlauf des laufenden Alarms geht weiter -----


def _since(seconds_ago: float) -> str:
    return (dt_util.utcnow() - timedelta(seconds=seconds_ago)).isoformat()


async def test_stored_run_of_an_earlier_alarm_is_restored_and_the_alarm_starts_anew(hass: HomeAssistant, hass_storage) -> None:
    siren = async_mock_service(hass, "switch", "turn_on")
    light = async_mock_service(hass, "light", "turn_on")
    hang = _Hang(hass)
    _stored_run(hass_storage, test=False, index=1, alarm_since=_since(7200))
    _restore_cache(hass, "triggered", mode="home", triggered_by=WINDOW, state_since=_since(60))
    boot, entry = await _slow_boot(hass, hang, workflows={"home": [*SIREN_ON, LIGHT_ON]})
    try:
        await _until(lambda: siren and light)
        assert not boot.done(), "die Aktionen warten nicht auf das Zurückstellen des alten Laufs"
    finally:
        await _finish(hass, hang, boot)
    assert len(siren) == 1 and len(light) == 1, "der laufende Alarm beginnt mit dem ersten Schritt, genau einmal"
    assert len(hang.calls) >= len(PLAYERS), "die Geräte des früheren Alarms werden zurückgestellt"
    assert _alarm_run(entry)


async def test_stored_run_of_the_running_alarm_resumes_at_its_step(hass: HomeAssistant, hass_storage) -> None:
    siren = async_mock_service(hass, "switch", "turn_on")
    light = async_mock_service(hass, "light", "turn_on")
    since = _since(60)
    _stored_run(hass_storage, test=False, players=False, index=1, alarm_since=since)
    _restore_cache(hass, "triggered", mode="home", triggered_by=WINDOW, state_since=since)
    entry = await _boot(hass, workflows={"home": [*SIREN_ON, LIGHT_ON]})
    assert not siren, "der erste Schritt lief schon vor dem Neustart"
    assert len(light) == 1 and _alarm_run(entry)


async def test_stored_run_with_an_unreadable_alarm_starts_the_alarm_anew(hass: HomeAssistant, hass_storage) -> None:
    """Beschädigte Angabe: im Zweifel alarmieren, die Aktionen beginnen von vorn."""
    siren = async_mock_service(hass, "switch", "turn_on")
    async_mock_service(hass, "light", "turn_on")
    _stored_run(hass_storage, test=False, players=False, index=1, alarm_since="kaputt")
    _restore_cache(hass, "triggered", mode="home", triggered_by=WINDOW, state_since=_since(60))
    await _boot(hass, workflows={"home": [*SIREN_ON, LIGHT_ON]})
    assert len(siren) == 1


async def test_the_alarm_run_remembers_which_alarm_it_belongs_to(hass: HomeAssistant, hass_storage) -> None:
    async_mock_service(hass, "switch", "turn_on")
    entry = await _boot(hass, exit_delay_home=0, workflows={"home": [*SIREN_ON, {"type": "wait", "seconds": 3600}]})
    ctl = entry.runtime_data.controller
    await ctl.async_arm("home", None)
    hass.states.async_set(WINDOW, "on")
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    since = ctl.state_since.isoformat()
    assert entry.runtime_data.workflow.running["alarm_since"] == since
    assert _stored(hass_storage)["alarm_since"] == since, "der Stand für den Neustart nennt den Alarm"
    # Startet der Wächter die Schritte selbst (ohne Vorbereitung), gilt dasselbe
    runner = entry.runtime_data.workflow
    runner._run, runner._begun = None, None
    runner._check_started("home")
    assert runner.running["alarm_since"] == since


# ----- Pflichtfälle des Automaten, während der Start einen gespeicherten Lauf zurückstellt -----


async def test_disarm_during_the_restored_entry_delay_while_a_stored_test_is_restored(hass: HomeAssistant, hass_storage) -> None:
    siren = async_mock_service(hass, "switch", "turn_on")
    off = async_mock_service(hass, "switch", "turn_off")
    hang = _Hang(hass)
    _stored_run(hass_storage, siren="last")
    _restore_cache(hass, "pending", mode="home", triggered_by=FRONT_DOOR, deadline=_in(RUNNING))
    boot, entry = await _slow_boot(hass, hang, workflows={"home": SIREN_ON})
    try:
        await entry.runtime_data.controller.async_disarm(None)
        assert _now_state(hass) == AlarmControlPanelState.DISARMED
        await asyncio.sleep(RUNNING + 0.5)
        assert _now_state(hass) == AlarmControlPanelState.DISARMED
    finally:
        await _finish(hass, hang, boot)
    assert not siren
    assert [c.data["entity_id"] for c in off] == [SIREN], "ohne Alarm stellt der Start alles auf den Stand vor dem Test zurück"
    assert entry.runtime_data.workflow.running is None and _stored(hass_storage) is None


async def test_sensor_failing_in_the_armed_state_while_a_stored_test_is_restored_keeps_the_siren_on(hass: HomeAssistant, hass_storage) -> None:
    on = async_mock_service(hass, "switch", "turn_on")
    off = async_mock_service(hass, "switch", "turn_off")
    hang = _Hang(hass)
    _stored_run(hass_storage, siren="last")
    _restore_cache(hass, "armed_away", mode="away")
    boot, entry = await _slow_boot(hass, hang, workflows={"away": SIREN_ON}, sensor_options={WINDOW: {"offline_alarm": True}})
    try:
        hass.states.async_set(WINDOW, "unavailable")
        await _until(lambda: _now_state(hass) == AlarmControlPanelState.TRIGGERED and on)
        assert hass.states.get(ALARM).attributes["triggered_by"] == WINDOW
    finally:
        await _finish(hass, hang, boot)
    assert [c.data["entity_id"] for c in on] == [[SIREN]] and not off, "die Sirene bleibt an"
    assert _alarm_run(entry)


async def test_restart_during_the_alarm_with_a_stored_test_runs_the_alarm_once(hass: HomeAssistant, hass_storage) -> None:
    """Neustart während des Alarms, in der Ablage lag noch ein Test: die Aktionen laufen genau einmal, der Test wird zurückgestellt."""
    siren = async_mock_service(hass, "switch", "turn_on")
    players = _players(hass)
    _stored_run(hass_storage)
    _restore_cache(hass, "triggered", mode="home", triggered_by=WINDOW)
    entry = await _boot(hass, workflows={"home": SIREN_ON})
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert len(siren) == 1 and _alarm_run(entry)
    assert len(players["volume_set"]) == len(PLAYERS)
    assert _stored(hass_storage).get("test") is False


# ----- Ein Fehler beim Aufräumen des gespeicherten Laufs hält nichts auf -----


async def test_failing_restore_of_a_stored_test_never_stops_the_alarm(hass: HomeAssistant, hass_storage, monkeypatch) -> None:
    siren = async_mock_service(hass, "switch", "turn_on")

    async def broken(self, run: dict[str, Any], owner: dict[str, Any] | None = None) -> None:
        raise RuntimeError("Zurückstellen gescheitert")

    monkeypatch.setattr(wf.WorkflowRunner, "_restore", broken)
    _stored_run(hass_storage, siren="last")
    _restore_cache(hass, "triggered", mode="home", triggered_by=WINDOW)
    entry = await _boot(hass, workflows={"home": SIREN_ON})
    assert len(siren) == 1 and _alarm_run(entry)


async def test_failing_cleanup_of_the_store_keeps_the_counter_service_of_a_run_beside_the_alarm(hass: HomeAssistant, hass_storage, freezer, monkeypatch) -> None:
    """Die Ablage lässt sich nicht löschen (Festplatte): der Gegendienst des Laufs beim Scharfschalten geht trotzdem mit seiner Zeit weiter."""
    off = async_mock_service(hass, "switch", "turn_off")
    original = wf._store
    failed: list[bool] = []

    def broken_store(hass: HomeAssistant, entry_id: str) -> Store:
        created = original(hass, entry_id)
        remove = created.async_remove

        async def broken_remove() -> None:
            if not failed:
                failed.append(True)
                raise OSError("Festplatte")
            await remove()

        created.async_remove = broken_remove
        return created

    monkeypatch.setattr(wf, "_store", broken_store)
    plug = {"type": "action", "action": "switch.turn_on", "target": [SIREN], "undo_after": 300}
    pending = {"domain": "switch", "service": "turn_off", "target": [SIREN], "at": (dt_util.utcnow() + timedelta(seconds=300)).isoformat()}
    run = {"trigger": "home", "index": 0, "test": False, "after": True, "phase": "armed", "snapshot": {}, "sonos": [], "steps": [plug], "undo": [pending]}
    hass_storage[WORKFLOW_KEY] = {"version": 1, "key": WORKFLOW_KEY, "data": run}
    _restore_cache(hass, "armed_home", mode="home")
    entry = await _boot(hass, workflows_armed={"home": [plug]})
    assert failed, "das Löschen der Ablage ist gescheitert"
    assert not off, "nicht vor der Zeit"
    assert entry.runtime_data.workflow.running is not None
    await advance(hass, freezer, 301)
    assert [c.data["entity_id"] for c in off] == [[SIREN]]
