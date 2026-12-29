"""
Blinken bei "Gerät schalten" (2.43.0, Wunsch des Nutzers 2026-12-29): Lampen, Steckdosen und Schalter gehen im eingestellten Takt an und aus.

Das Blinken greift in den Ablauf der Alarmaktionen ein. Diese Tests sichern die Zusagen:

- Takt und Dauer kommen allein vom Nutzer; ohne Dauer nur, wo etwas das Blinken beendet (Alarm, laufende Verzögerung).
- Danach steht das Gerät wieder wie vorher: nach der Zeit wie vor dem Blinken, nach dem Alarm wie vor dem Alarm, nie zufällig an oder aus.
- Ein Gerät, das hängt oder scheitert, hält weder den Alarm noch das Deaktivieren auf.
- Neuladen, Neustart, ein Alarm während eines Laufs daneben: nie doppelt, nie länger, das Gerät kehrt zurück.
"""

from __future__ import annotations

import asyncio
from datetime import timedelta
from typing import Any

import pytest
import voluptuous as vol
from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.core import HomeAssistant, ServiceCall, State
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_mock_service, mock_restore_cache_with_extra_data

from custom_components.alarmageddon import workflow as wf
from custom_components.alarmageddon.const import DOMAIN, WORKFLOW_STORE_KEY
from custom_components.alarmageddon.schemas import valid_after_step, valid_armed_step, valid_arming_step, valid_disarmed_step, valid_entry_step, valid_report_step, valid_step

from .conftest import ALARM, FRONT_DOOR, MOTION, WINDOW, options, setup_alarm
from .test_alarm import advance, call, open_sensor, settle, state

LAMP = "light.flur"
PLUG = "switch.steckdose"
SIREN = "switch.sirene"
SIREN_ON = {"type": "action", "action": "switch.turn_on", "target": [SIREN]}


def _blink(every: int = 1, seconds: int = 0, targets: list[str] | None = None, action: str = "light.turn_on", **more: Any) -> dict[str, Any]:
    return {"wait": False, "type": "action", "action": action, "target": targets or [LAMP], "blink": {"every": every, "seconds": seconds}, **more}


def _wait(seconds: int) -> dict[str, Any]:
    return {"type": "wait", "seconds": seconds}


class Devices:
    """Lampen und Schalter, die ihren Zustand wirklich ändern; `log` nennt jeden Aufruf in seiner Reihenfolge."""

    def __init__(self, hass: HomeAssistant, **states: str) -> None:
        self.hass = hass
        self.log: list[tuple[str, str]] = []
        self.data: list[dict[str, Any]] = []
        for entity, value in {LAMP: "off", PLUG: "off", SIREN: "off", **{k.replace("__", "."): v for k, v in states.items()}}.items():
            hass.states.async_set(entity, value, {"brightness": 40, "color_mode": "brightness"} if entity == LAMP and value == "on" else {})
        for domain in ("light", "switch", "homeassistant"):
            for service in ("turn_on", "turn_off"):
                hass.services.async_register(domain, service, self._handle)

    async def _handle(self, call_: ServiceCall) -> None:
        ids = call_.data["entity_id"]
        for entity in [ids] if isinstance(ids, str) else ids:
            self.log.append((entity, call_.service[5:]))
            self.data.append(dict(call_.data))
            extra = {"brightness": call_.data["brightness"]} if "brightness" in call_.data else {}
            self.hass.states.async_set(entity, call_.service[5:], extra)

    def of(self, entity: str = LAMP) -> list[str]:
        return [value for name, value in self.log if name == entity]


async def _alarm(hass: HomeAssistant, steps: list[dict[str, Any]], **more: Any) -> MockConfigEntry:
    entry = await setup_alarm(hass, workflows={"home": steps}, **more)
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    return entry


async def _tick(hass: HomeAssistant, freezer, seconds: int) -> None:
    await settle(hass)
    for _ in range(seconds):
        await advance(hass, freezer, 1)
        await settle(hass)


# ----- Prüfung -----


def test_only_lights_plugs_and_switches_can_blink() -> None:
    assert valid_step(_blink())["blink"] == {"every": 1, "seconds": 0}
    for given, kept in ((0.5, 0.5), (1.5, 1.5), (2.0, 2), (60, 60)):
        saved = valid_step(_blink(every=given))["blink"]["every"]
        assert saved == kept and type(saved) is type(kept)
    assert valid_step(_blink(action="switch.turn_on", targets=[PLUG]))
    assert valid_step(_blink(action="homeassistant.turn_on", targets=[PLUG, LAMP, "input_boolean.test"]))
    for bad in (_blink(action="light.turn_off"), _blink(action="siren.turn_on", targets=["siren.haus"]), _blink(action="homeassistant.turn_on", targets=[LAMP, "cover.rollladen"]),
                _blink(action="light.toggle"), {**_blink(), "target": []}, _blink(every=0), _blink(every=61), _blink(every=0.4), _blink(every=0.7), _blink(every=60.5), _blink(every=float("nan")), _blink(every="x"), _blink(seconds=-1), _blink(seconds=3601), {**_blink(), "blink": True},
                {**_blink(), "blink": {"every": 1}}, _blink(action="script.turn_on", targets=["script.x"])):
        with pytest.raises(vol.Invalid):
            valid_step(bad)


def test_blinking_replaces_undo_after_a_time_and_never_waits_without_an_end() -> None:
    step = valid_step(_blink(seconds=0, wait=True, undo_after=60, wait_undo=True))
    assert "undo_after" not in step and "wait_undo" not in step and step["wait"] is False
    assert valid_step(_blink(seconds=10, wait=True))["wait"] is True


@pytest.mark.parametrize("check", [valid_after_step, valid_armed_step, valid_disarmed_step, valid_report_step])
def test_blinking_needs_an_end_where_nobody_disarms(check) -> None:
    assert check(_blink(seconds=10))["blink"]["seconds"] == 10
    for bad in (_blink(seconds=0), {"type": "group", "mode": "count", "count": 1, "steps": [_blink(seconds=0)]}):
        with pytest.raises(vol.Invalid):
            check(bad)


@pytest.mark.parametrize("check", [valid_arming_step, valid_entry_step])
def test_blinking_may_follow_a_delay_but_not_inside_a_group(check) -> None:
    assert check(_blink(seconds=0))["blink"]["seconds"] == 0
    with pytest.raises(vol.Invalid):
        check({"type": "group", "mode": "count", "count": 1, "steps": [_blink(seconds=0)]})


def test_the_budget_covers_the_set_time_and_every_lamp() -> None:
    lamps = [f"light.l{i}" for i in range(5)]
    assert wf.step_budget(_blink(every=3, seconds=600, targets=lamps)) >= 600 + 5 * wf.SERVICE_TIMEOUT
    assert wf.step_budget(_blink(seconds=0)) < 2 * 3600
    assert wf.never_ends(_blink(seconds=0)) and not wf.never_ends(_blink(seconds=5))
    assert not wf.step_waits(_blink(seconds=0, wait=True)) and wf.step_waits(_blink(seconds=5, wait=True))
    # Ein beschädigter Stand blinkt kurz, nie ohne Ende
    assert wf.blink_group({**_blink(), "blink": {"every": "x", "seconds": None}})["mode"] == "duration"


# ----- Im Alarm -----


@pytest.mark.parametrize("every", [1, 3])
async def test_a_lamp_blinks_in_the_set_rhythm_until_disarmed(hass: HomeAssistant, freezer, every: int) -> None:
    dev = Devices(hass)
    await _alarm(hass, [_blink(every=every, data={"rgb_color": [255, 0, 0]}), SIREN_ON])
    await settle(hass)
    assert dev.of() == ["on"] and dev.of(SIREN) == ["on"], "die Sirene wartet nicht auf das Blinken"
    assert dev.data[0]["rgb_color"] == [255, 0, 0]
    await _tick(hass, freezer, every)
    assert dev.of() == ["on", "off"]
    await _tick(hass, freezer, every)
    assert dev.of() == ["on", "off", "on"]
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert hass.states.get(LAMP).state == "off"
    count = len(dev.log)
    await _tick(hass, freezer, 10)
    assert len(dev.log) == count, "nach dem Deaktivieren blinkt nichts mehr"


@pytest.mark.parametrize("ticks", [0, 1, 2, 3])
async def test_disarming_returns_the_lamp_to_the_state_before_the_alarm(hass: HomeAssistant, freezer, ticks: int) -> None:
    """Gleich, ob das Deaktivieren den Takt bei "an" oder "aus" trifft, und ohne dass "Rückgängig" eingeschaltet ist."""
    dev = Devices(hass, light__flur="on")
    await _alarm(hass, [_blink()])
    await _tick(hass, freezer, ticks)
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert hass.states.get(LAMP).state == "on" and hass.states.get(LAMP).attributes["brightness"] == 40
    assert dev.of()[-1] == "on"


async def test_after_the_set_time_the_lamp_is_as_before_the_blinking(hass: HomeAssistant, freezer) -> None:
    """Ein früherer Schritt hat das Licht eingeschaltet: nach dem Blinken ist es wieder an, nach dem Alarm wie vor dem Alarm aus."""
    dev = Devices(hass)
    on = {"type": "action", "action": "light.turn_on", "target": [LAMP], "restore": True, "wait": True}
    entry = await _alarm(hass, [on, _blink(seconds=6, wait=True), SIREN_ON])
    await settle(hass)
    await _tick(hass, freezer, 5)
    assert not dev.of(SIREN), "mit 'Warten' folgt der nächste Schritt erst nach dem Blinken"
    await _tick(hass, freezer, 2)
    assert dev.of(SIREN) == ["on"]
    assert hass.states.get(LAMP).state == "on"
    count = len(dev.of())
    await _tick(hass, freezer, 10)
    assert len(dev.of()) == count, "nie länger als eingestellt"
    assert not entry.runtime_data.workflow.running.get("blinks")
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert hass.states.get(LAMP).state == "off"


async def test_half_a_second_is_a_real_pause(hass: HomeAssistant) -> None:
    """In echter Zeit: die Zeitgeber der Testumgebung runden selbst auf halbe Sekunden und fänden einen Takt ohne Pause nicht."""
    dev = Devices(hass)
    times: list[float] = []
    hass.bus.async_listen("state_changed", lambda event: times.append(hass.loop.time()) if event.data["entity_id"] == LAMP else None)
    await _alarm(hass, [_blink(every=0.5)])
    for _ in range(60):
        if len(times) >= 5:
            break
        await asyncio.sleep(0.05)
    assert dev.of()[:5] == ["on", "off", "on", "off", "on"]
    gaps = [b - a for a, b in zip(times, times[1:])]
    assert all(0.45 <= gap <= 0.9 for gap in gaps[:4]), gaps
    await call(hass, "alarm_disarm")


async def test_a_colour_is_saved_sent_with_every_round_and_the_old_one_returns(hass: HomeAssistant, freezer) -> None:
    """Farbe beim Einschalten (2.43.0): einmal eingeschaltet und beim Blinken in jeder Runde; nach dem Alarm wieder die Farbe von vorher."""
    red = {"rgb_color": [255, 0, 0]}
    steps = [valid_step(_blink(data=red)), valid_step({"type": "action", "action": "light.turn_on", "target": ["light.treppe"], "data": red, "restore": True, "wait": False})]
    assert [step["data"] for step in steps] == [red, red]
    dev = Devices(hass)
    for lamp in (LAMP, "light.treppe"):
        hass.states.async_set(lamp, "on", {"brightness": 40, "color_mode": "rgb", "rgb_color": (0, 0, 255), "supported_color_modes": ["rgb"]})
    await _alarm(hass, steps)
    await _tick(hass, freezer, 5)
    sent = [(name, data) for (name, value), data in zip(dev.log, dev.data, strict=True) if value == "on"]
    assert sum(name == LAMP for name, _ in sent) >= 2 and sum(name == "light.treppe" for name, _ in sent) == 1
    assert all(data["rgb_color"] == [255, 0, 0] for _, data in sent)
    start = len(dev.log)
    await call(hass, "alarm_disarm")
    await settle(hass)
    back = {name: data for (name, value), data in zip(dev.log[start:], dev.data[start:], strict=True) if value == "on"}
    assert {name: list(data["rgb_color"]) for name, data in back.items()} == {LAMP: [0, 0, 255], "light.treppe": [0, 0, 255]}


async def test_the_timeline_names_blinking_once(hass: HomeAssistant, freezer) -> None:
    Devices(hass)
    entry = await _alarm(hass, [_blink()])
    await _tick(hass, freezer, 6)
    steps = [e for e in entry.runtime_data.recorder.current["entries"] if e["kind"] == "step"]
    assert len(steps) == 1 and steps[0]["blink"] is True and steps[0]["targets"] == [LAMP]


async def test_blinking_inside_a_group_returns_after_each_time(hass: HomeAssistant, freezer) -> None:
    dev = Devices(hass, light__flur="on")
    await _alarm(hass, [{"type": "group", "mode": "count", "count": 2, "steps": [_blink(seconds=2, wait=True), _wait(5)]}])
    await _tick(hass, freezer, 4)
    assert hass.states.get(LAMP).state == "on"
    first = dev.of().count("off")
    await _tick(hass, freezer, 8)
    assert dev.of().count("off") == 2 * first and hass.states.get(LAMP).state == "on"


async def test_silence_and_acknowledge_end_the_blinking(hass: HomeAssistant, freezer) -> None:
    for end in ("async_silence", "acknowledge"):
        dev = Devices(hass)
        entry = await _alarm(hass, [_blink()])
        await _tick(hass, freezer, 2)
        if end == "acknowledge":
            entry.runtime_data.controller.acknowledge("Test")
        else:
            await entry.runtime_data.workflow.async_silence()
        await settle(hass)
        count = len(dev.log)
        await _tick(hass, freezer, 5)
        assert len(dev.log) == count and hass.states.get(LAMP).state == "off", end
        await call(hass, "alarm_disarm")
        await settle(hass)
        hass.states.async_set(WINDOW, "off")
        await hass.config_entries.async_remove(entry.entry_id)
        await settle(hass)


# ----- Hängt oder scheitert -----


@pytest.mark.parametrize("failure", ["hang", "error"])
async def test_a_lamp_that_hangs_or_fails_never_holds_up_the_alarm_or_disarming(hass: HomeAssistant, monkeypatch, failure: str) -> None:
    for name in ("SERVICE_TIMEOUT", "SNAPSHOT_TIMEOUT", "WATCHDOG_GRACE", "HANDOVER_TIMEOUT"):
        monkeypatch.setattr(wf, name, 0.1)
    hass.states.async_set(LAMP, "off")

    async def bad(_call: ServiceCall) -> None:
        if failure == "error":
            raise RuntimeError("Lampe defekt")
        await asyncio.Event().wait()

    for service in ("turn_on", "turn_off"):
        hass.services.async_register("light", service, bad)
    siren = async_mock_service(hass, "switch", "turn_on")
    entry = await _alarm(hass, [_blink(), SIREN_ON])
    await settle(hass)
    assert len(siren) == 1
    await asyncio.wait_for(call(hass, "alarm_disarm"), 3)
    await asyncio.sleep(0.6)
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.DISARMED and entry.runtime_data.workflow.running is None


# ----- Neuladen und Neustart -----


async def _restart(hass: HomeAssistant, hass_storage, steps: list[dict[str, Any]], run: dict[str, Any], alarm: str = "triggered") -> MockConfigEntry:
    key = f"{WORKFLOW_STORE_KEY}.blinken"
    hass_storage[key] = {"version": 1, "minor_version": 1, "key": key, "data": {"trigger": "home", "test": False, "snapshot": {}, "sonos": [], "steps": None, **run}}
    data = {"mode": "home" if alarm != "disarmed" else None, "deadline": None, "bypassed": [], "triggered_by": WINDOW, "changed_by": None}
    mock_restore_cache_with_extra_data(hass, [(State(ALARM, alarm), data)])
    for entity in (FRONT_DOOR, WINDOW, MOTION):
        hass.states.async_set(entity, "off")
    entry = MockConfigEntry(domain=DOMAIN, entry_id="blinken", title="Haus", data={"name": "Haus"}, options=options(workflows={"home": steps}))
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await settle(hass)
    return entry


def _in(seconds: int) -> str:
    return (dt_util.utcnow() + timedelta(seconds=seconds)).isoformat()


BEFORE_ON = {LAMP: {"state": "on", "attributes": {"brightness": 40}}}


async def test_blinking_goes_on_after_a_restart_in_the_alarm(hass: HomeAssistant, hass_storage, freezer) -> None:
    dev = Devices(hass, light__flur="on")
    run = {"index": 1, "endless": [0], "until": {"index": 1, "at": _in(600)}, "blinks": [{"index": 0, "before": {LAMP: {"state": "off", "attributes": {}}}}],
           "snapshot": {LAMP: {"state": "off", "attributes": {}}}}
    await _restart(hass, hass_storage, [_blink(), _wait(600)], run)
    await _tick(hass, freezer, 4)
    assert dev.of() == ["on", "off", "on", "off", "on"], "genau ein Takt, nie zwei nebeneinander"
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert hass.states.get(LAMP).state == "off"


@pytest.mark.parametrize(("left", "blinks"), [(4, True), (-20, False)])
async def test_only_the_rest_blinks_after_a_restart_and_then_the_lamp_returns(hass: HomeAssistant, hass_storage, freezer, left: int, blinks: bool) -> None:
    """War die Zeit während des Neustarts schon um, blinkt nichts mehr; die Lampe blieb aber mitten im Takt stehen und kehrt noch zurück."""
    dev = Devices(hass)
    run = {"index": 1, "groups": [{"index": 0, "until": _in(left)}], "until": {"index": 1, "at": _in(600)}, "blinks": [{"index": 0, "before": BEFORE_ON}]}
    entry = await _restart(hass, hass_storage, [_blink(seconds=30), _wait(600)], run)
    await _tick(hass, freezer, 6)
    assert hass.states.get(LAMP).state == "on" and hass.states.get(LAMP).attributes["brightness"] == 40
    assert ("off" in dev.of()) is blinks
    count = len(dev.log)
    await _tick(hass, freezer, 30)
    assert len(dev.log) == count and not entry.runtime_data.workflow.running.get("blinks")


async def test_finished_blinking_never_starts_again_after_a_restart(hass: HomeAssistant, hass_storage, freezer) -> None:
    dev = Devices(hass)
    run = {"index": 1, "groups": [{"index": 0, "until": _in(-5)}], "until": {"index": 1, "at": _in(600)}}
    await _restart(hass, hass_storage, [_blink(seconds=30), _wait(600)], run)
    await _tick(hass, freezer, 5)
    assert not dev.of()


@pytest.mark.parametrize("wait", [True, False])
async def test_finished_blinking_at_the_step_the_flow_stands_at_leaves_the_lamp_alone(hass: HomeAssistant, hass_storage, freezer, wait: bool) -> None:
    """Das Blinken war fertig und zurückgestellt (kein Vermerk mehr), Home Assistant fiel vor dem nächsten Schritt aus: kein Befehl mehr an die Lampe."""
    dev = Devices(hass)
    noted = {"until": {"index": 0, "at": _in(-3)}} if wait else {"groups": [{"index": 0, "until": _in(-3)}]}
    await _restart(hass, hass_storage, [_blink(seconds=30, wait=wait), _wait(600)], {"index": 0, **noted})
    await _tick(hass, freezer, 5)
    assert not dev.log


@pytest.mark.parametrize("wait", [True, False])
async def test_the_step_the_flow_stands_at_only_blinks_its_rest(hass: HomeAssistant, hass_storage, freezer, wait: bool) -> None:
    """Der gespeicherte Schritt ist das Blinken selbst: nach dem Neustart nur der Rest, abgewartet und nebenher."""
    dev = Devices(hass)
    noted = {"until": {"index": 0, "at": _in(3)}} if wait else {"groups": [{"index": 0, "until": _in(3)}]}
    await _restart(hass, hass_storage, [_blink(seconds=30, wait=wait), _wait(600)], {"index": 0, **noted, "blinks": [{"index": 0, "before": BEFORE_ON}]})
    await _tick(hass, freezer, 5)
    assert hass.states.get(LAMP).state == "on" and hass.states.get(LAMP).attributes["brightness"] == 40
    count = len(dev.log)
    await _tick(hass, freezer, 30)
    assert len(dev.log) == count


async def test_a_reload_in_the_alarm_keeps_one_rhythm_and_the_state_before(hass: HomeAssistant, freezer) -> None:
    dev = Devices(hass, light__flur="on")
    entry = await _alarm(hass, [_blink(seconds=10), _wait(600)])
    await _tick(hass, freezer, 3)
    assert await hass.config_entries.async_reload(entry.entry_id)
    await settle(hass)
    await _tick(hass, freezer, 9)
    assert hass.states.get(LAMP).state == "on" and hass.states.get(LAMP).attributes["brightness"] == 40
    count = len(dev.log)
    await _tick(hass, freezer, 10)
    assert len(dev.log) == count


async def test_a_run_beside_the_alarm_returns_the_lamp_after_a_crash(hass: HomeAssistant, hass_storage, freezer) -> None:
    dev = Devices(hass)
    run = {"index": 0, "after": True, "phase": "armed", "steps": [_blink(seconds=30)], "blinks": [{"index": 0, "before": BEFORE_ON}]}
    await _restart(hass, hass_storage, [], run, alarm="armed_home")
    await _tick(hass, freezer, 3)
    assert dev.of() == ["on"] and hass.states.get(LAMP).attributes["brightness"] == 40


# ----- Neben dem Alarm -----


async def test_blinking_when_armed_ends_by_itself_and_the_lamp_returns(hass: HomeAssistant, freezer) -> None:
    dev = Devices(hass, light__flur="on")
    entry = await setup_alarm(hass, workflows_armed={"home": [_blink(seconds=4)]})
    await call(hass, "alarm_arm_home")
    await settle(hass)
    assert dev.of() == ["on"]
    await _tick(hass, freezer, 6)
    assert "off" in dev.of() and hass.states.get(LAMP).state == "on" and hass.states.get(LAMP).attributes["brightness"] == 40
    assert entry.runtime_data.workflow.running is None


@pytest.mark.parametrize("ticks", [0, 1])
async def test_disarming_ends_blinking_beside_the_alarm_and_returns_the_lamp(hass: HomeAssistant, freezer, ticks: int) -> None:
    dev = Devices(hass, light__flur="on" if ticks else "off")
    before = hass.states.get(LAMP).state
    await setup_alarm(hass, workflows_armed={"home": [_blink(seconds=60)]})
    await call(hass, "alarm_arm_home")
    await _tick(hass, freezer, ticks)
    assert hass.states.get(LAMP).state != before
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert hass.states.get(LAMP).state == before
    count = len(dev.log)
    await _tick(hass, freezer, 5)
    assert len(dev.log) == count


async def test_blinking_follows_the_entry_delay_and_ends_with_it(hass: HomeAssistant, freezer) -> None:
    dev = Devices(hass)
    await setup_alarm(hass, workflows_entry={"away": [_blink(seconds=0)]}, exit_delay_away=0)
    await call(hass, "alarm_arm_away")
    await open_sensor(hass, FRONT_DOOR)
    assert state(hass) == AlarmControlPanelState.PENDING
    await _tick(hass, freezer, 10)
    assert len(dev.of()) >= 9
    await _tick(hass, freezer, 12)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    count = len(dev.log)
    assert hass.states.get(LAMP).state == "off"
    await _tick(hass, freezer, 5)
    assert len(dev.log) == count


async def test_blinking_follows_the_delay_again_after_a_reload(hass: HomeAssistant, freezer) -> None:
    dev = Devices(hass, light__flur="on")
    entry = await setup_alarm(hass, workflows_entry={"away": [_blink(seconds=0), SIREN_ON]}, exit_delay_away=0)
    await call(hass, "alarm_arm_away")
    await open_sensor(hass, FRONT_DOOR)
    await _tick(hass, freezer, 3)
    assert await hass.config_entries.async_reload(entry.entry_id)
    await settle(hass)
    count = len(dev.of())
    await _tick(hass, freezer, 4)
    assert len(dev.of()) > count and dev.of(SIREN) == ["on"], "das Licht blinkt weiter, kein Gerät schaltet ein zweites Mal"
    await _tick(hass, freezer, 20)
    assert hass.states.get(LAMP).state == "on" and hass.states.get(LAMP).attributes["brightness"] == 40


async def test_an_alarm_takes_over_a_blinking_lamp_and_returns_it_to_before(hass: HomeAssistant, freezer) -> None:
    """Die Lampe blinkt in der Eingangsverzögerung, der Alarm schaltet sie fest ein: das Ende des Blinkens schaltet sie nie wieder aus."""
    dev = Devices(hass)
    on = {"type": "action", "action": "light.turn_on", "target": [LAMP], "restore": True}
    await setup_alarm(hass, workflows_entry={"away": [_blink(seconds=0)]}, workflows={"away": [on]}, exit_delay_away=0)
    await call(hass, "alarm_arm_away")
    await open_sensor(hass, FRONT_DOOR)
    await _tick(hass, freezer, 4)
    await open_sensor(hass, MOTION)
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    await _tick(hass, freezer, 3)
    assert hass.states.get(LAMP).state == "on" and dev.of()[-1] == "on"
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert hass.states.get(LAMP).state == "off", "der Stand vor dem Blinken, nicht der mitten darin"


async def test_a_hanging_lamp_beside_the_alarm_never_delays_the_alarm(hass: HomeAssistant) -> None:
    dev = Devices(hass)
    hang = asyncio.Event()
    await setup_alarm(hass, workflows_entry={"away": [_blink(seconds=0)]}, workflows={"away": [SIREN_ON]}, exit_delay_away=0)
    await call(hass, "alarm_arm_away")
    await open_sensor(hass, FRONT_DOOR)
    await settle(hass)
    assert dev.of() == ["on"]

    async def stuck(_call: ServiceCall) -> None:
        await hang.wait()

    for service in ("turn_on", "turn_off"):
        hass.services.async_register("light", service, stuck)
    await asyncio.sleep(1.2)  # das nächste Ausschalten hängt schon
    loop = asyncio.get_running_loop()
    started = loop.time()
    hass.states.async_set(MOTION, "on")
    while not dev.of(SIREN) and loop.time() - started < 5:
        await asyncio.sleep(0.01)
    assert dev.of(SIREN) and loop.time() - started < 1, "das Zurückstellen der Lampe hält die Sirene nicht auf"
    hang.set()
    await settle(hass)


async def test_a_real_alarm_during_the_test_of_a_blinking_step(hass: HomeAssistant, freezer) -> None:
    dev = Devices(hass, light__flur="on")
    entry = await setup_alarm(hass, workflows={"home": [SIREN_ON]})
    await call(hass, "alarm_arm_home")
    assert await entry.runtime_data.workflow.async_run("home", test=True, steps=[_blink()])
    await _tick(hass, freezer, 1)
    assert hass.states.get(LAMP).state == "off"
    await open_sensor(hass, WINDOW)
    await settle(hass)
    assert dev.of(SIREN) == ["on"]
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert hass.states.get(LAMP).state == "on"


async def test_the_test_of_a_blinking_step_ends_and_returns_the_lamp(hass: HomeAssistant, freezer) -> None:
    dev = Devices(hass, light__flur="on")
    entry = await setup_alarm(hass, workflows={"home": [SIREN_ON]})
    assert await entry.runtime_data.workflow.async_run("home", test=True, steps=[_blink()])
    await _tick(hass, freezer, 62)
    assert entry.runtime_data.workflow.running is None
    assert hass.states.get(LAMP).state == "on" and dev.of().count("off") > 20
