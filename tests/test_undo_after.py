"""
Rückgängig nach einer Zeit (1.37.0): "Gerät schalten" ruft nach N Sekunden den Gegendienst auf (Steckdose mit Sirene: ein, nach 120 s aus).

Die Zeit bestimmt allein der Nutzer (CLAUDE.md, Sicherheitsregeln): sie gilt genau, zählt ab dem Aufruf, auch über Neuladen und Neustart, und
Deaktivieren, Quittieren und das Ende eines Tests schalten sofort zurück. Der Gegendienst ist Zusatz: er hängt nie etwas auf.
"""

from __future__ import annotations

import asyncio
from datetime import timedelta
from typing import Any

import pytest
import voluptuous as vol
from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.core import HomeAssistant, ServiceCall, State
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_mock_service, mock_restore_cache_with_extra_data

from custom_components.alarmageddon import workflow as wf
from custom_components.alarmageddon.const import DOMAIN, TEST_SECONDS, UNDO_SERVICES, WORKFLOW_STORE_KEY
from custom_components.alarmageddon.schemas import valid_step

from .conftest import ALARM, FRONT_DOOR, MOTION, WINDOW, options, setup_alarm
from .test_alarm import advance, call, open_sensor, settle, state

SIREN = "switch.steckdose_sirene"


def step(seconds: int | None, action: str = "switch.turn_on", target: str = SIREN, **more: Any) -> dict[str, Any]:
    out: dict[str, Any] = {"type": "action", "action": action, "target": [target], **more}
    if seconds is not None:
        out["undo_after"] = seconds
    return out


def mock(hass: HomeAssistant, *names: str) -> dict[str, list[ServiceCall]]:
    return {name: async_mock_service(hass, *name.split(".")) for name in names}


@pytest.mark.parametrize("seconds", [1, 30, 180])
async def test_the_counter_service_runs_after_exactly_the_set_time(hass: HomeAssistant, freezer, seconds: int) -> None:
    s = mock(hass, "switch.turn_on", "switch.turn_off")
    await setup_alarm(hass, workflows={"home": [step(seconds)]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    assert len(s["switch.turn_on"]) == 1 and not s["switch.turn_off"]
    if seconds > 1:
        await advance(hass, freezer, seconds - 1)
        assert not s["switch.turn_off"], "nicht vor der eingestellten Zeit"
    await advance(hass, freezer, 1)
    assert len(s["switch.turn_off"]) == 1 and s["switch.turn_off"][0].data["entity_id"] == [SIREN]
    await advance(hass, freezer, 3600)
    assert len(s["switch.turn_off"]) == 1 and len(s["switch.turn_on"]) == 1, "weder ein zweites Mal aus noch ein zweites Mal ein"
    assert state(hass) == AlarmControlPanelState.TRIGGERED


@pytest.mark.parametrize("pair", sorted(UNDO_SERVICES.items()), ids=lambda p: f"{p[0]}->{p[1]}")
async def test_every_service_has_its_counter_service(hass: HomeAssistant, freezer, pair: tuple[str, str]) -> None:
    service, inverse = pair
    domain = {"open_cover": "cover", "close_cover": "cover", "open_valve": "valve", "close_valve": "valve", "lock": "lock", "unlock": "lock"}.get(service, "switch")
    inverse_domain = domain
    s = mock(hass, f"{domain}.{service}", f"{inverse_domain}.{inverse}")
    entity = f"{domain}.gerät"
    await setup_alarm(hass, workflows={"home": [step(20, f"{domain}.{service}", entity)]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    assert len(s[f"{domain}.{service}"]) >= 1
    calls_before = len(s[f"{inverse_domain}.{inverse}"]) if inverse != service else 0
    await advance(hass, freezer, 21)
    got = s[f"{inverse_domain}.{inverse}"]
    assert len(got) == (1 if inverse != service else 2) and got[-1].data["entity_id"] == [entity], (calls_before, len(got))


@pytest.mark.parametrize("how", ["deactivate", "acknowledge"])
async def test_ending_the_alarm_switches_back_at_once(hass: HomeAssistant, freezer, how: str) -> None:
    """Eine Steckdose mit Sirene bleibt nie länger an als der Alarm: Deaktivieren und Quittieren schalten sofort zurück, nicht erst zur Zeit."""
    s = mock(hass, "switch.turn_on", "switch.turn_off")
    entry = await setup_alarm(hass, workflows={"home": [step(600)]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await advance(hass, freezer, 30)
    assert not s["switch.turn_off"]
    ctl = entry.runtime_data.controller
    if how == "deactivate":
        await ctl.async_disarm(None, skip_code=True)
    else:
        ctl.acknowledge("Test")
    await settle(hass)
    assert len(s["switch.turn_off"]) == 1
    await advance(hass, freezer, 700)
    assert len(s["switch.turn_off"]) == 1, "die vorgemerkte Zeit schaltet nicht ein zweites Mal"


async def test_the_set_time_counts_from_the_call_across_a_reload(hass: HomeAssistant, freezer) -> None:
    s = mock(hass, "switch.turn_on", "switch.turn_off")
    entry = await setup_alarm(hass, workflows={"home": [step(180), {"type": "wait", "seconds": 3600}]})  # der Schritt danach hält den Ablauf bei Schritt 2
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await advance(hass, freezer, 100)
    hass.config_entries.async_update_entry(entry, options={**entry.options, "entry_delay": 25})
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert not s["switch.turn_off"], "das Neuladen schaltet nicht vor der Zeit zurück"
    await advance(hass, freezer, 79)
    assert not s["switch.turn_off"]
    await advance(hass, freezer, 2)
    assert len(s["switch.turn_off"]) == 1 and len(s["switch.turn_on"]) == 1


@pytest.mark.parametrize(("elapsed", "left"), [(60, 120), (179, 1), (400, 0)], ids=["nach 60 s", "kurz vor Ende", "Zeit schon um"])
async def test_the_set_time_counts_across_a_restart_of_home_assistant(hass: HomeAssistant, hass_storage, freezer, elapsed: int, left: int) -> None:
    s = mock(hass, "switch.turn_on", "switch.turn_off")
    started = dt_util.utcnow() - timedelta(seconds=elapsed)
    key = f"{WORKFLOW_STORE_KEY}.undo"
    entry_data = {"domain": "switch", "service": "turn_off", "target": [SIREN], "at": (started + timedelta(seconds=180)).isoformat()}
    run = {"trigger": "home", "index": 1, "test": False, "snapshot": {}, "sonos": [], "steps": None, "undo": [entry_data]}
    hass_storage[key] = {"version": 1, "minor_version": 1, "key": key, "data": run}
    data = {"mode": "home", "deadline": None, "bypassed": [], "triggered_by": WINDOW, "changed_by": None}
    mock_restore_cache_with_extra_data(hass, [(State(ALARM, "triggered"), data)])
    for entity in (FRONT_DOOR, WINDOW, MOTION):
        hass.states.async_set(entity, "off")
    config = MockConfigEntry(domain=DOMAIN, entry_id="undo", title="Haus", data={"name": "Haus"}, options=options(workflows={"home": [step(180), {"type": "wait", "seconds": 3600}]}))
    config.add_to_hass(hass)
    assert await hass.config_entries.async_setup(config.entry_id)
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert not s["switch.turn_on"], "der Schritt läuft nach dem Neustart nicht ein zweites Mal"
    if left:
        await advance(hass, freezer, left - 1)
        assert not s["switch.turn_off"]
        await advance(hass, freezer, 2)
    else:
        await advance(hass, freezer, 1)
    assert len(s["switch.turn_off"]) == 1


async def test_a_counter_service_that_does_not_answer_never_holds_up_the_end(hass: HomeAssistant, monkeypatch) -> None:
    """Antwortet das Gerät beim Zurückschalten nicht, endet das Deaktivieren trotzdem innerhalb der Grenze für Aufrufe."""
    monkeypatch.setattr(wf, "SERVICE_TIMEOUT", 0.3)
    async_mock_service(hass, "switch", "turn_on")

    async def hang(_call: ServiceCall) -> None:
        await asyncio.sleep(3600)

    hass.services.async_register("switch", "turn_off", hang)
    entry = await setup_alarm(hass, workflows={"home": [step(600)]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await asyncio.wait_for(entry.runtime_data.controller.async_disarm(None, skip_code=True), 5)
    await asyncio.wait_for(entry.runtime_data.workflow.async_stop(), 5)
    assert entry.runtime_data.workflow.running is None
    # Der hängende Aufruf ist abgebrochen; der Abbruch braucht noch einen Durchlauf der Schleife, bis die Aufgabe wirklich zu Ende ist
    for _ in range(5):
        await asyncio.sleep(0)


async def test_a_test_switches_back_when_it_ends(hass: HomeAssistant, freezer) -> None:
    """Der Test-Knopf eines Schritts mit Rückgängig: nach der Zeit zurück, beim Stopp und am Ende des Zeitfensters sofort."""
    s = mock(hass, "switch.turn_on", "switch.turn_off")
    entry = await setup_alarm(hass)
    runner = entry.runtime_data.workflow
    assert await runner.async_run("home", test=True, steps=[step(20)])
    await settle(hass)
    assert len(s["switch.turn_on"]) == 1 and not s["switch.turn_off"]
    await advance(hass, freezer, 21)
    assert len(s["switch.turn_off"]) == 1
    # Stopp vor der Zeit
    await runner.async_stop()
    s["switch.turn_off"].clear()
    assert await runner.async_run("home", test=True, steps=[step(600)])
    await settle(hass)
    await runner.async_stop()
    assert len(s["switch.turn_off"]) == 1
    # Ende des Zeitfensters vor der Zeit
    s["switch.turn_off"].clear()
    assert await runner.async_run("home", test=True, steps=[step(3000)])
    await settle(hass)
    await advance(hass, freezer, TEST_SECONDS + 1)
    assert len(s["switch.turn_off"]) == 1 and runner.running is None


async def test_a_real_alarm_takes_over_the_pending_counter_service_of_a_test(hass: HomeAssistant, freezer) -> None:
    """Kommt mitten im Test ein echter Alarm, geht der vorgemerkte Gegendienst nicht verloren und kommt nicht früher als eingestellt."""
    s = mock(hass, "switch.turn_on", "switch.turn_off")
    entry = await setup_alarm(hass, workflows={"home": [{"type": "wait", "seconds": 3000}]})
    runner = entry.runtime_data.workflow
    assert await runner.async_run("home", test=True, steps=[step(120)])
    await settle(hass)
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    assert runner.running is not None and not runner.running.get("test")
    assert not s["switch.turn_off"]
    await advance(hass, freezer, 119)
    assert not s["switch.turn_off"]
    await advance(hass, freezer, 2)
    assert len(s["switch.turn_off"]) == 1


def test_the_step_schema_only_allows_a_time_where_there_is_a_counter_service() -> None:
    assert valid_step(step(30))["undo_after"] == 30
    assert valid_step(step(30, "cover.open_cover", "cover.rollladen"))["undo_after"] == 30
    for bad in (step(30, "scene.turn_on", "scene.abend"), step(30, "light.set_temperature_x"), {"type": "action", "action": "switch.turn_on", "target": [], "undo_after": 30}):
        with pytest.raises(vol.Invalid):
            valid_step(bad)
    for bad_time in (0, -5, 3601):
        with pytest.raises(vol.Invalid):
            valid_step(step(bad_time))
    assert "undo_after" not in valid_step(step(None))


def test_waiting_until_switched_back_is_kept_only_with_a_time_and_wait() -> None:
    """
    "Warten, bis zurückgeschaltet" (`wait_undo`, 1.141.1): in jeder Liste mit "Gerät schalten", auch in Gruppen, nur zusammen mit "undo_after" und
    "wait". Sonst bedeutet die Angabe nichts und entfällt (nie abgelehnt: ein Backup oder ein Entwurf mit einer überzähligen Angabe bleibt gültig).
    """
    from custom_components.alarmageddon import schemas

    hold = step(30, wait=True, wait_undo=True)
    for check in (schemas.valid_step, schemas.valid_after_step, schemas.valid_armed_step, schemas.valid_report_step, schemas.valid_arming_step,
                  schemas.valid_entry_step, schemas.valid_disarmed_step):
        assert check(hold)["wait_undo"] is True, check.__name__
        group = check({"type": "group", "mode": "count", "count": 2, "steps": [hold]})
        assert group["steps"][0]["wait_undo"] is True, check.__name__
    for meaningless in (step(None, wait=True, wait_undo=True), step(30, wait=False, wait_undo=True), step(30, wait_undo=True), step(30, wait=True, wait_undo=False)):
        assert "wait_undo" not in valid_step(meaningless)
    with pytest.raises(vol.Invalid):
        valid_step(step(30, wait=True, wait_undo="ja"))


async def test_waiting_until_switched_back_survives_a_backup(hass: HomeAssistant, hass_ws_client) -> None:
    """Die Angabe gehört zu den Aktionen: sie geht ins Backup und kommt unverändert zurück (dieselbe Prüfung wie beim Speichern)."""
    from .test_backup import _ws

    hold = step(30, wait=True, wait_undo=True)
    entry = await setup_alarm(hass, workflows={"home": [hold]}, workflows_armed={"home": [{"type": "group", "mode": "count", "count": 2, "steps": [hold]}]})
    client = await hass_ws_client(hass)
    exported = (await _ws(client, type="alarmageddon/export"))["result"]
    options = exported["systems"][0]["options"]
    assert options["workflows"]["home"][0]["wait_undo"] is True and options["workflows_armed"]["home"][0]["steps"][0]["wait_undo"] is True
    hass.config_entries.async_update_entry(entry, options={**entry.options, "workflows": {}, "workflows_armed": {}})
    await hass.async_block_till_done()
    assert (await _ws(client, type="alarmageddon/import", data=exported))["success"]
    await hass.async_block_till_done()
    assert entry.options["workflows"]["home"][0]["wait_undo"] is True
    assert entry.options["workflows_armed"]["home"][0]["steps"][0]["wait_undo"] is True


# ----- Code-Review 1.141.1, Befund 1: ein begonnener Gegendienst läuft zu Ende -----
#
# Bis 1.141.0 nahm der Gegendienst seinen Eintrag aus dem Lauf, bevor er das Gerät aufrief. Endete der Lauf mitten im Aufruf (Deaktivieren,
# Neuladen, ein Alarm oder ein fortgesetzter Lauf übernimmt), brach das den Aufruf ab: der Eintrag stand nirgends mehr, weder in der Liste, die
# sofort zurückschaltet, noch in der, die übergeben wird. Die Steckdose mit der Sirene blieb an.

PLAYER = "media_player.wohnzimmer"
LIGHT = "switch.licht"


def slow(hass: HomeAssistant, domain: str = "switch", service: str = "turn_off") -> tuple[list[ServiceCall], list[ServiceCall], asyncio.Event]:
    """Ein Gerät, das sich Zeit lässt: der Aufruf beginnt (`started`) und ist erst fertig (`done`), wenn das Tor offen ist."""
    started: list[ServiceCall] = []
    done: list[ServiceCall] = []
    gate = asyncio.Event()

    async def handler(service_call: ServiceCall) -> None:
        started.append(service_call)
        await gate.wait()
        done.append(service_call)

    hass.services.async_register(domain, service, handler)
    return started, done, gate


async def _speaker(hass: HomeAssistant) -> None:
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    hass.states.async_set(PLAYER, "idle")
    for name in ("play_media", "media_stop", "volume_set"):
        async_mock_service(hass, "media_player", name)


async def _let_run(hass: HomeAssistant) -> None:
    """Ein paar Durchläufe der Schleife, ohne auf alle Aufgaben zu warten (eine davon wartet auf das Tor)."""
    for _ in range(20):
        await asyncio.sleep(0)


async def test_an_overdue_counter_service_after_a_restart_in_the_exit_delay_is_never_lost(hass: HomeAssistant, hass_storage, freezer) -> None:
    """
    Ausgangsverzögerung mit Steckdose ("nach 20 s rückgängig") und einem Ton "so lange wie die Verzögerung", Home Assistant war 40 s aus. Nach dem
    Neustart beginnt der überfällige Gegendienst sofort; im selben Augenblick übernimmt der fortgesetzte Lauf der Verzögerung die Aufgaben. Der
    Aufruf läuft zu Ende, genau einmal.
    """
    await _speaker(hass)
    on = async_mock_service(hass, "switch", "turn_on")
    started, done, gate = slow(hass)
    steps = [step(20, wait=False), {"type": "chime", "players": [PLAYER], "sound": "tone_pip", "duration": 5, "delay": True}]
    key = f"{WORKFLOW_STORE_KEY}.undodelay"
    pending = {"domain": "switch", "service": "turn_off", "target": [SIREN], "at": (dt_util.utcnow() - timedelta(seconds=20)).isoformat()}
    run = {"trigger": "away", "index": 1, "test": False, "after": True, "phase": "arming", "snapshot": {}, "sonos": [], "steps": steps, "undo": [pending]}
    hass_storage[key] = {"version": 1, "minor_version": 1, "key": key, "data": run}
    data = {"mode": "away", "deadline": (dt_util.utcnow() + timedelta(seconds=50)).isoformat(), "bypassed": [], "triggered_by": None, "changed_by": None}
    mock_restore_cache_with_extra_data(hass, [(State(ALARM, "arming"), data)])
    for entity in (FRONT_DOOR, WINDOW, MOTION):
        hass.states.async_set(entity, "off")
    config = MockConfigEntry(domain=DOMAIN, entry_id="undodelay", title="Haus", data={"name": "Haus"}, options=options(exit_delay_away=90, workflows_arming={"away": steps}))
    config.add_to_hass(hass)
    assert await hass.config_entries.async_setup(config.entry_id)
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.ARMING
    assert not on, "die Steckdose wird nach dem Neustart nicht noch einmal eingeschaltet"
    assert len(started) == 1, "der überfällige Gegendienst beginnt sofort"
    gate.set()
    await settle(hass)
    assert len(done) == 1 and done[0].data["entity_id"] == [SIREN], "die Steckdose ist aus"
    await advance(hass, freezer, 60)
    assert state(hass) == AlarmControlPanelState.ARMED_AWAY
    assert len(started) == 1, "nie ein zweiter Aufruf (ein doppeltes Umschalten schaltete die Steckdose wieder ein)"


@pytest.mark.parametrize("how", ["deactivate", "reload"])
async def test_a_running_counter_service_always_finishes(hass: HomeAssistant, freezer, how: str) -> None:
    """Deaktivieren oder Neuladen, während das Gerät auf den Gegendienst noch nicht geantwortet hat: der Aufruf läuft zu Ende, genau einmal."""
    async_mock_service(hass, "switch", "turn_on")
    started, done, gate = slow(hass)
    entry = await setup_alarm(hass, workflows={"home": [step(20), {"type": "wait", "seconds": 3600}]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await advance(hass, freezer, 21)
    assert len(started) == 1 and not done, "der Gegendienst läuft, das Gerät antwortet noch nicht"
    stop = None
    if how == "deactivate":
        stop = hass.async_create_task(entry.runtime_data.controller.async_disarm(None, skip_code=True))
    else:
        hass.config_entries.async_update_entry(entry, options={**entry.options, "entry_delay": 25})
    await _let_run(hass)
    gate.set()
    if stop is not None:
        await asyncio.wait_for(stop, 5)
    await settle(hass)
    assert len(done) == 1 and done[0].data["entity_id"] == [SIREN], "die Steckdose ist aus"
    assert state(hass) == (AlarmControlPanelState.DISARMED if how == "deactivate" else AlarmControlPanelState.TRIGGERED)
    await advance(hass, freezer, 3600)
    assert len(started) == 1, "nie ein zweiter Aufruf"


async def test_an_alarm_never_cuts_off_a_running_counter_service_of_a_run_beside_it(hass: HomeAssistant, freezer) -> None:
    """Ein Alarm beendet den Lauf beim Scharfschalten, während dessen Gegendienst läuft: der Aufruf läuft zu Ende, der Alarm wiederholt ihn nicht."""
    on = async_mock_service(hass, "switch", "turn_on")
    started, done, gate = slow(hass)
    entry = await setup_alarm(hass, workflows={"home": [{"type": "wait", "seconds": 3600}]}, workflows_armed={"home": [step(20)]})
    await call(hass, "alarm_arm_home")
    await settle(hass)
    assert len(on) == 1
    await advance(hass, freezer, 21)
    assert len(started) == 1 and not done
    await open_sensor(hass, WINDOW)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    run = entry.runtime_data.workflow.running
    assert run is not None and not run.get("after"), "der Alarm hat den Lauf daneben abgelöst"
    gate.set()
    await settle(hass)
    assert len(done) == 1 and done[0].data["entity_id"] == [SIREN]
    await advance(hass, freezer, 3600)
    assert len(started) == 1, "der Alarm schaltet nicht ein zweites Mal zurück"


async def test_disarming_restores_only_after_a_running_counter_service(hass: HomeAssistant, freezer) -> None:
    """
    Ein Gerät mit "Rückgängig" beim Deaktivieren (vorher an) und "nach 20 s rückgängig": läuft beim Deaktivieren gerade das Ausschalten, stellt das
    Deaktivieren den Zustand von vorher erst danach her. Sonst käme das Ausschalten zuletzt an, und das Gerät bliebe aus.
    """
    order: list[str] = []
    gate = asyncio.Event()

    async def turn_on(_call: ServiceCall) -> None:
        order.append("on")

    async def turn_off(_call: ServiceCall) -> None:
        await gate.wait()
        order.append("off")

    hass.services.async_register("switch", "turn_on", turn_on)
    hass.services.async_register("switch", "turn_off", turn_off)
    hass.states.async_set(SIREN, "on")
    entry = await setup_alarm(hass, workflows={"home": [step(20, restore=True), {"type": "wait", "seconds": 3600}]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await advance(hass, freezer, 21)
    assert order == ["on"]
    stop = hass.async_create_task(entry.runtime_data.controller.async_disarm(None, skip_code=True))
    await _let_run(hass)
    gate.set()
    await asyncio.wait_for(stop, 5)
    await settle(hass)
    assert order == ["on", "off", "on"], "zuerst der laufende Gegendienst, danach der Zustand von vorher"


# ----- Code-Review 1.141.1, Befund 5: ein Lauf, der während des Aufräumens nach dem Neustart beginnt, bleibt -----


async def _restart_while_cleaning_up(hass: HomeAssistant, hass_storage, monkeypatch, meanwhile: Any, **more: Any) -> MockConfigEntry:
    """
    Neustart, gespeichert ist ein Lauf beim Scharfschalten mit einem Gegendienst in 300 s. Während Alarmageddon dessen Ablage löscht (dabei wartet
    der Start auf die Festplatte), geschieht `meanwhile` (Deaktivieren, ein Sensor). Bis 1.141.0 ersetzte das Weiterführen der Gegendienste danach den
    Lauf, der gerade begonnen hatte.
    """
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
    key = f"{WORKFLOW_STORE_KEY}.undorace"
    pending = {"domain": "switch", "service": "turn_off", "target": [SIREN], "at": (dt_util.utcnow() + timedelta(seconds=300)).isoformat()}
    run = {"trigger": "home", "index": 0, "test": False, "after": True, "phase": "armed", "snapshot": {}, "sonos": [], "steps": [step(600)], "undo": [pending]}
    hass_storage[key] = {"version": 1, "minor_version": 1, "key": key, "data": run}
    data = {"mode": "home", "deadline": None, "bypassed": [], "triggered_by": None, "changed_by": None}
    mock_restore_cache_with_extra_data(hass, [(State(ALARM, "armed_home"), data)])
    for entity in (FRONT_DOOR, WINDOW, MOTION):
        hass.states.async_set(entity, "off")
    config = MockConfigEntry(domain=DOMAIN, entry_id="undorace", title="Haus", data={"name": "Haus"}, options=options(workflows_armed={"home": [step(600)]}, **more))
    config.add_to_hass(hass)
    setup = hass.async_create_task(hass.config_entries.async_setup(config.entry_id))
    await asyncio.wait_for(reached.wait(), 5)
    meanwhile(config)
    await _let_run(hass)
    gate.set()
    assert await asyncio.wait_for(setup, 5)
    await settle(hass)
    return config


async def test_disarming_while_the_restart_cleans_up_keeps_its_actions_and_switches_back_at_once(hass: HomeAssistant, hass_storage, freezer, monkeypatch) -> None:
    """Deaktivieren: die Aktionen beim Deaktivieren (ein Ton) bleiben der laufende Lauf, der Gegendienst schaltet sofort zurück (wie ohne Neustart)."""
    await _speaker(hass)
    s = mock(hass, "switch.turn_on", "switch.turn_off")
    dechime = {"type": "dechime", "players": [PLAYER], "sound": "off_fall", "duration": 30}

    def disarm(config: MockConfigEntry) -> None:
        hass.async_create_task(config.runtime_data.controller.async_disarm(None, skip_code=True))

    entry = await _restart_while_cleaning_up(hass, hass_storage, monkeypatch, disarm, workflows_disarmed={"home": [dechime]})
    assert state(hass) == AlarmControlPanelState.DISARMED
    run = entry.runtime_data.workflow.running
    assert run is not None and run.get("phase") == "disarmed" and not run.get("held"), "die Aktionen beim Deaktivieren bleiben der laufende Lauf"
    assert len(s["switch.turn_off"]) == 1 and s["switch.turn_off"][0].data["entity_id"] == [SIREN], "Deaktivieren schaltet sofort zurück"
    await advance(hass, freezer, 400)
    assert len(s["switch.turn_off"]) == 1 and not s["switch.turn_on"]
    assert entry.runtime_data.workflow.running is None


async def test_an_alarm_that_begins_while_the_restart_cleans_up_takes_over_the_counter_service_with_its_time(hass: HomeAssistant, hass_storage, freezer, monkeypatch) -> None:
    """Der Alarm beginnt: seine Aktionen laufen genau einmal, und er übernimmt den Gegendienst mit seiner Zeit (wie ohne Neustart)."""
    s = mock(hass, "switch.turn_on", "switch.turn_off")
    alarm = [{"type": "action", "action": "switch.turn_on", "target": [LIGHT]}, {"type": "wait", "seconds": 3600}]
    entry = await _restart_while_cleaning_up(hass, hass_storage, monkeypatch, lambda _config: hass.states.async_set(WINDOW, "on"), workflows={"home": alarm})
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    run = entry.runtime_data.workflow.running
    assert run is not None and not run.get("after") and run.get("undo"), "der Alarm trägt den Gegendienst"
    assert [c.data["entity_id"] for c in s["switch.turn_on"]] == [[LIGHT]], "die Alarmaktionen laufen genau einmal"
    await advance(hass, freezer, 298)
    assert not s["switch.turn_off"], "nicht vor der Zeit"
    await advance(hass, freezer, 3)
    assert len(s["switch.turn_off"]) == 1 and s["switch.turn_off"][0].data["entity_id"] == [SIREN]


# ----- Der Aufruf antwortet zu spät oder meldet einen Fehler (1.144.0, Durchsicht des Ablaufs 2026-12-05) -----
#
# Bis 1.143.0 wurde der Gegendienst nur vorgemerkt, wenn der Aufruf rechtzeitig und ohne Fehler zurückkam. Ein langsames Gerät (Antwort nach der
# Grenze eines Aufrufs) schaltete trotzdem ein, aber nie mehr aus: "die Sirene endet nach der gewählten Zeit" galt dann nicht.


async def _loose(hass: HomeAssistant) -> None:
    """Ohne async_block_till_done (das wartete auf den hängenden Aufruf, um den es hier geht)."""
    for _ in range(30):
        await asyncio.sleep(0)


def _timeline(entry: MockConfigEntry) -> list[dict[str, Any]]:
    record = entry.runtime_data.recorder.current
    return [e for e in (record or {}).get("entries", []) if e.get("kind") == "step_failed"]


@pytest.mark.parametrize("failure", ["zu spät", "Fehler"])
@pytest.mark.parametrize("hold", [False, True], ids=["nebenher", "wartet bis zurückgeschaltet"])
async def test_a_device_that_answers_too_late_or_fails_is_still_switched_back_after_the_set_time(hass: HomeAssistant, monkeypatch, failure: str, hold: bool) -> None:
    """
    Das Gerät schaltet, aber der Aufruf kommt nicht rechtzeitig zurück (er läuft weiter) oder meldet einen Fehler (eines von mehreren Zielen). Der
    Gegendienst kommt trotzdem nach der eingestellten Zeit, genau einmal. Der Schritt gilt als gescheitert und hält den nächsten nie auf, auch nicht
    mit "Warten, bis zurückgeschaltet".
    """
    monkeypatch.setattr(wf, "SERVICE_TIMEOUT", 0.2)
    order: list[str] = []

    async def turn_on(c: ServiceCall) -> None:
        if c.data["entity_id"] != [SIREN]:
            order.append("licht")
            return
        if failure == "Fehler":
            order.append("ein")
            raise RuntimeError("eines der Ziele antwortet nicht")
        await asyncio.sleep(0.5)  # langsamer als die Grenze, aber das Gerät schaltet
        order.append("ein")

    async def turn_off(_c: ServiceCall) -> None:
        order.append("aus")

    hass.services.async_register("switch", "turn_on", turn_on)
    hass.services.async_register("switch", "turn_off", turn_off)
    light = {"type": "action", "action": "switch.turn_on", "target": ["switch.licht"], "wait": True}
    siren = step(1, **({"wait": True, "wait_undo": True} if hold else {"wait": True}))
    entry = await setup_alarm(hass, workflows={"home": [siren, light]})
    await call(hass, "alarm_arm_home")
    hass.states.async_set(WINDOW, "on")
    await _loose(hass)
    try:
        for _ in range(60):
            await asyncio.sleep(0.05)
            if "aus" in order:
                break
        await asyncio.sleep(0.3)
        await _loose(hass)
        assert order.count("aus") == 1, f"der Gegendienst kommt nach der eingestellten Zeit, genau einmal: {order}"
        assert order.count("ein") == 1 and order.count("licht") == 1
        assert order.index("licht") < order.index("aus"), f"der gescheiterte Schritt hält den nächsten nicht auf: {order}"
        failed = _timeline(entry)
        assert failed and failed[0]["action"] == "switch.turn_on" and failed[0]["reason"] == ("timeout" if failure == "zu spät" else "error")
    finally:
        await entry.runtime_data.controller.async_disarm(None, skip_code=True)
        await asyncio.wait_for(entry.runtime_data.workflow.async_stop(), 5)
        await _loose(hass)
    assert order.count("aus") == 1, "Deaktivieren schaltet nicht noch einmal zurück"


async def test_disarming_switches_a_late_device_back_at_once(hass: HomeAssistant, monkeypatch) -> None:
    """Der Aufruf kam nicht rechtzeitig zurück, die Zeit ist noch nicht um: Deaktivieren schaltet sofort zurück (wie bei jedem vorgemerkten Gegendienst)."""
    monkeypatch.setattr(wf, "SERVICE_TIMEOUT", 0.2)
    off = async_mock_service(hass, "switch", "turn_off")

    async def turn_on(_c: ServiceCall) -> None:
        await asyncio.sleep(0.5)

    hass.services.async_register("switch", "turn_on", turn_on)
    entry = await setup_alarm(hass, workflows={"home": [step(600)]})
    await call(hass, "alarm_arm_home")
    hass.states.async_set(WINDOW, "on")
    await _loose(hass)
    await asyncio.sleep(0.4)
    await _loose(hass)
    assert not off, "die eingestellte Zeit läuft noch"
    assert [e["target"] for e in entry.runtime_data.workflow.running["undo"]] == [[SIREN]], "der Gegendienst ist vorgemerkt, obwohl der Aufruf nicht rechtzeitig antwortete"
    await entry.runtime_data.controller.async_disarm(None, skip_code=True)
    await asyncio.wait_for(entry.runtime_data.workflow.async_stop(), 5)
    await _loose(hass)
    assert [c.data["entity_id"] for c in off] == [[SIREN]]


@pytest.mark.parametrize("failure", ["zu spät", "Fehler"])
async def test_a_toggle_that_failed_is_never_toggled_a_second_time(hass: HomeAssistant, monkeypatch, failure: str) -> None:
    """
    "Umschalten" ist die Ausnahme: ob das Gerät geschaltet hat, ist nach einem Fehler oder einer ausgebliebenen Antwort unbekannt. Ein zweites
    Umschalten könnte die Sirene erst einschalten (und sie bliebe an), darum wird hier nichts vorgemerkt.
    """
    monkeypatch.setattr(wf, "SERVICE_TIMEOUT", 0.2)
    calls: list[ServiceCall] = []

    async def toggle(c: ServiceCall) -> None:
        calls.append(c)
        if len(calls) > 1:
            return
        if failure == "Fehler":
            raise RuntimeError("Gerät antwortet nicht")
        await asyncio.sleep(3600)

    hass.services.async_register("switch", "toggle", toggle)
    entry = await setup_alarm(hass, workflows={"home": [step(1, action="switch.toggle")]})
    await call(hass, "alarm_arm_home")
    hass.states.async_set(WINDOW, "on")
    await _loose(hass)
    await asyncio.sleep(1.8)
    await _loose(hass)
    try:
        assert len(calls) == 1, "kein zweites Umschalten nach der Zeit"
        assert not (entry.runtime_data.workflow.running or {}).get("undo")
    finally:
        await entry.runtime_data.controller.async_disarm(None, skip_code=True)
        await asyncio.wait_for(entry.runtime_data.workflow.async_stop(), 5)
        await _loose(hass)
    assert len(calls) == 1
