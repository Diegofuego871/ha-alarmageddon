"""
Testlauf über alle Phasen (2.44.0, Wunsch des Nutzers 2026-12-29, testrun.py).

Er schaltet echte Geräte und dauert Minuten. Darum sichern diese Tests zuerst, was er nie darf: einen Alarm, das Scharfschalten oder ihre Aktionen aufhalten,
ein Gerät verstellt zurücklassen, den Zustand der Anlage ändern oder etwas speichern. Dann, was er verspricht: jeder gewählte Schritt kommt an die Reihe, und
sein Ergebnis stimmt.
"""

from __future__ import annotations

import asyncio
from copy import deepcopy
import json
from pathlib import Path
from typing import Any

import pytest
import voluptuous as vol
from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.core import HomeAssistant

from custom_components.alarmageddon.const import DATA_HEALTHCHECK, DATA_SETTINGS, DOMAIN, RESTORABLE_DOMAINS
from custom_components.alarmageddon.testrun import PHASES, TEST_HOLD, TEST_STEP_MAX, valid_phases

from .conftest import FRONT_DOOR, WINDOW, setup_alarm
from .test_alarm import advance, call, open_sensor, settle, state


def _on(name: str, **more: Any) -> dict[str, Any]:
    return {"type": "action", "action": "switch.turn_on", "target": [f"switch.{name}"], "wait": False, **more}


def _group(*steps: dict[str, Any], **more: Any) -> dict[str, Any]:
    return {"type": "group", "mode": "count", "count": 3, "steps": list(steps), "wait": True, **more}


def _phase(name: str, *steps: dict[str, Any], notice: bool = False) -> dict[str, Any]:
    n = sum(len(s["steps"]) if s["type"] == "group" else 1 for s in steps)
    return {"phase": name, "steps": list(steps), "refs": [f"{name}:{i}" for i in range(n)], **({"notice": f"{name}:n"} if notice else {})}


class House:
    """Nachgebaute Geräte: Schalter mit echtem Zustand, Lautsprecher und ein Handy. `log`: was der Reihe nach geschah."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self.log: list[str] = []
        self.fail: set[str] = set()
        self.hang: set[str] = set()
        for name in "abcdef":
            hass.states.async_set(f"switch.{name}", "off")
        hass.states.async_set("media_player.flur", "off", {"volume_level": 0.2})
        hass.services.async_register("switch", "turn_on", self._switch)
        hass.services.async_register("switch", "turn_off", self._switch)
        for service in ("play_media", "media_stop", "volume_set", "volume_mute", "turn_on", "turn_off"):
            hass.services.async_register("media_player", service, self._player)
        hass.services.async_register("notify", "handy", self._push)

    async def _switch(self, c) -> None:
        for entity in c.data["entity_id"] if isinstance(c.data["entity_id"], list) else [c.data["entity_id"]]:
            name = entity.removeprefix("switch.")
            on = c.service == "turn_on"
            self.log.append(("+" if on else "-") + name)
            if name in self.hang:
                await asyncio.Event().wait()
            if name in self.fail:
                raise ValueError("kaputt")
            self.hass.states.async_set(entity, "on" if on else "off")

    async def _player(self, c) -> None:
        self.log.append(c.service)

    async def _push(self, c) -> None:
        self.log.append(f"push {c.data['title']}")

    def on(self) -> str:
        return "".join(n for n in "abcdef" if self.hass.states.get(f"switch.{n}").state == "on")


@pytest.fixture
def house(hass: HomeAssistant) -> House:
    return House(hass)


async def _setup(hass: HomeAssistant, **more: Any):
    entry = await setup_alarm(hass, **more)
    settings = hass.data[DATA_SETTINGS]
    await settings.async_set_notify({**settings.notify, "alarm_targets": ["notify.handy"]})
    return entry, entry.runtime_data.workflow


async def _start(hass: HomeAssistant, runner, mode: str, *phases: dict[str, Any], trigger: str = "home", again: bool = False):
    run = await runner.async_test(trigger, mode, valid_phases(deepcopy(list(phases))), again)
    await _rest(hass)
    return run


async def _rest(hass: HomeAssistant) -> None:
    for _ in range(4):
        await settle(hass)


async def _tick(hass: HomeAssistant, freezer, seconds: float) -> None:
    await advance(hass, freezer, seconds)
    await _rest(hass)


async def _finish(hass: HomeAssistant, freezer, run, limit: int = 400) -> int:
    """Bis zum Ende laufen lassen; gibt die Sekunden zurück."""
    for second in range(limit):
        if not run.active:
            return second
        await _tick(hass, freezer, 1)
    raise AssertionError("the test run never ends")


def _states(run) -> dict[str, str]:
    return {ref: item["state"] + (f" {item['reason']}" if item["reason"] else "") for ref, item in run.as_dict()["items"].items()}


# ----- Prüfung der Eingabe -----


def test_phases_are_checked_and_sorted() -> None:
    out = valid_phases([_phase("disarmed", notice=True), _phase("alarm", _on("a"), _group(_on("b"), _on("c")))])
    assert [p["phase"] for p in out] == ["alarm", "disarmed"]
    assert out[0]["refs"] == ["alarm:0", "alarm:1", "alarm:2"]


@pytest.mark.parametrize("bad", [
    [], "x", [{"phase": "nie", "notice": "a"}], [{"phase": ["armed"]}], [{"phase": "armed"}], [7],
    [{"phase": "alarm", "notice": "alarm:n"}],  # die Alarmmeldung ist ein Schritt, keine feste Meldung
    [_phase("armed", notice=True), _phase("armed", notice=True)],
    [{"phase": "alarm", "steps": [_on("a")], "refs": []}], [{"phase": "alarm", "steps": [_on("a"), _on("b")], "refs": ["a"]}], [{"phase": "alarm", "steps": [_on("a"), _on("b")], "refs": ["a", "a"]}],
    [{"phase": "alarm", "steps": [_on("a")], "refs": ["<b>"]}], [{"phase": "alarm", "steps": [{**_on("a"), "test_ref": "x"}], "refs": ["a"]}],
    [{"phase": "alarm", "steps": [_on("a")] * 41, "refs": [f"a{i}" for i in range(41)]}],
])
def test_bad_phases_are_refused(bad: Any) -> None:
    with pytest.raises(vol.Invalid):
        valid_phases(bad)


# ----- Schritt für Schritt -----


async def test_step_by_step_runs_every_step_of_every_phase_alone_and_puts_it_back(hass: HomeAssistant, house: House, freezer) -> None:
    """Auch der Schritt nach einer langen Wartezeit kommt an die Reihe; nie zwei Geräte zugleich; am Ende steht alles wie vorher."""
    _entry, runner = await _setup(hass)
    hass.states.async_set("switch.b", "on")
    run = await _start(hass, runner, "step", _phase("armed", _on("a"), notice=True),
                       _phase("alarm", {"type": "notify"}, {"type": "wait", "seconds": 600}, _group(_on("b", action="switch.turn_off"), _on("c")), _on("d", undo_after=120)),
                       _phase("end", _on("e"), notice=True), _phase("disarmed", _on("f"), notice=True))
    seen: set[str] = set()
    while run.active:
        seen.add(house.on())
        await _tick(hass, freezer, 1)
    assert _states(run) == {"armed:n": "ok", "armed:0": "ok", "alarm:0": "ok", "alarm:1": "skip wait", "alarm:2": "ok", "alarm:3": "ok", "alarm:4": "ok",
                            "end:n": "ok", "end:0": "ok", "disarmed:n": "ok", "disarmed:0": "ok"}
    assert run.state == "done"
    assert seen == {"b", "ab", "", "bc", "bd", "be", "bf"}  # jedes für sich, "b" war vorher an
    assert house.on() == "b"
    assert [x for x in house.log if x[0] == "+"] == ["+a", "+b", "+c", "+d", "+e", "+f"]  # die Gruppe (3 Runden) nur einmal, "+b" ist das Zurückstellen
    pushes = [x for x in house.log if x.startswith("push")]
    assert len(pushes) == 4 and all("Test" in x for x in pushes)
    assert state(hass) == AlarmControlPanelState.DISARMED and runner.running is None


async def test_a_switched_device_stays_visible_for_a_moment(hass: HomeAssistant, house: House, freezer) -> None:
    _entry, runner = await _setup(hass)
    await _start(hass, runner, "step", _phase("alarm", _on("a")))
    await _tick(hass, freezer, TEST_HOLD - 1)
    assert house.on() == "a"
    await _tick(hass, freezer, 1)
    assert house.on() == ""


async def test_a_long_tone_ends_after_the_limit(hass: HomeAssistant, house: House, freezer) -> None:
    _entry, runner = await _setup(hass)
    tone = {"type": "sound", "sound": "siren", "players": ["media_player.flur"], "volume": 0.8, "duration": 120, "wait": True}
    run = await _start(hass, runner, "step", _phase("alarm", tone, _on("a")))
    await _tick(hass, freezer, TEST_STEP_MAX - 2)
    assert "play_media" in house.log and "+a" not in house.log
    await _finish(hass, freezer, run, 20)
    assert _states(run) == {"alarm:0": "ok", "alarm:1": "ok"} and "media_stop" in house.log


async def test_every_failure_has_its_reason(hass: HomeAssistant, house: House, freezer) -> None:
    """Nicht erreichbar, gescheitert, ohne Antwort, ohne Empfänger: der Testlauf geht weiter und nennt die Ursache und das Gerät."""
    _entry, runner = await _setup(hass)
    hass.states.async_set("switch.a", "unavailable")
    house.fail.add("b")
    house.hang.add("c")
    run = await _start(hass, runner, "step", _phase("alarm", _on("a"), _on("b"), _on("c"), _on("d"), _on("weg"), {"type": "notify", "targets": ["notify.fehlt"]}))
    await _finish(hass, freezer, run)
    items = run.as_dict()["items"]
    assert _states(run) == {"alarm:0": "bad unavailable", "alarm:1": "bad error", "alarm:2": "bad timeout", "alarm:3": "ok", "alarm:4": "bad unavailable", "alarm:5": "bad recipient"}
    assert [items[f"alarm:{i}"]["entity"] for i in (0, 1, 4, 5)] == ["switch.a", "switch.b", "switch.weg", "notify.fehlt"]


async def test_a_device_that_answers_later_than_the_limit_counts_as_failed(hass: HomeAssistant, house: House, freezer, monkeypatch) -> None:
    monkeypatch.setattr("custom_components.alarmageddon.workflow.SERVICE_TIMEOUT", TEST_STEP_MAX * 3)
    _entry, runner = await _setup(hass)
    house.hang.add("a")
    run = await _start(hass, runner, "step", _phase("alarm", _on("a")))
    await _tick(hass, freezer, TEST_STEP_MAX)
    assert _states(run) == {"alarm:0": "bad timeout"}


async def test_a_message_without_recipients_is_reported(hass: HomeAssistant, house: House, freezer) -> None:
    _entry, runner = await _setup(hass)
    settings = hass.data[DATA_SETTINGS]
    await settings.async_set_notify({**settings.notify, "alarm_targets": []})
    run = await _start(hass, runner, "step", _phase("armed", notice=True), _phase("alarm", {"type": "notify"}), _phase("end", notice=True))
    await _finish(hass, freezer, run)
    assert set(_states(run).values()) == {"bad no_recipient"}


@pytest.mark.parametrize(("result", "expected"), [("ok", "ok"), ("http", "bad healthcheck")])
async def test_the_answer_of_a_health_check_counts(hass: HomeAssistant, house: House, freezer, result: str, expected: str) -> None:
    class Service:
        def async_report(self, _hid, _suffix, test=False):
            assert test is True
            async def send():
                return {"result": result}
            return hass.async_create_background_task(send(), "x")

        def async_sync_holds(self, **_more) -> None: ...

    _entry, runner = await _setup(hass)
    real = hass.data.get(DATA_HEALTHCHECK)
    hass.data[DATA_HEALTHCHECK] = Service()
    try:
        run = await _start(hass, runner, "step", _phase("alarm", {"type": "healthcheck", "check_id": "abc", "suffix": "/fail"}))
        await _finish(hass, freezer, run)
    finally:
        hass.data[DATA_HEALTHCHECK] = real
    assert _states(run) == {"alarm:0": expected}


async def test_acknowledging_is_never_tested(hass: HomeAssistant, house: House, freezer) -> None:
    _entry, runner = await _setup(hass)
    for mode in ("step", "real"):
        run = await _start(hass, runner, mode, _phase("alarm", {"type": "acknowledge"}, _on("a")))
        await _finish(hass, freezer, run)
        assert _states(run) == {"alarm:0": "skip acknowledge", "alarm:1": "ok"}


@pytest.mark.parametrize("mode", ["step", "real"])
async def test_a_deactivated_step_never_runs(hass: HomeAssistant, house: House, freezer, mode: str) -> None:
    """Wie im Alarm: weder der Schritt selbst noch einer in einer Gruppe, noch eine deaktivierte Gruppe."""
    _entry, runner = await _setup(hass)
    run = await _start(hass, runner, mode, _phase("alarm", _on("a", off=True), _group(_on("b", off=True), _on("c")), _group(_on("d"), _on("e"), off=True), _on("f")))
    await _finish(hass, freezer, run)
    assert _states(run) == {"alarm:0": "skip off", "alarm:1": "skip off", "alarm:2": "ok", "alarm:3": "skip off", "alarm:4": "skip off", "alarm:5": "ok"}
    assert {x[1] for x in house.log if x[0] == "+"} == {"c", "f"}


async def test_skip_goes_to_the_next_step(hass: HomeAssistant, house: House, freezer) -> None:
    _entry, runner = await _setup(hass)
    tone = {"type": "sound", "sound": "siren", "players": ["media_player.flur"], "volume": 0.8, "duration": 0, "wait": False}
    run = await _start(hass, runner, "step", _phase("alarm", tone, _on("a"), _on("b")))
    run.skip()
    await _rest(hass)
    assert house.on() == "a" and _states(run) == {"alarm:0": "skip", "alarm:1": "run", "alarm:2": "wait"}
    run.skip()  # das Gerät hat schon geschaltet: der Schritt ist gelungen, nur das Zeigen endet früher
    await _rest(hass)
    assert house.on() == "b" and _states(run) == {"alarm:0": "skip", "alarm:1": "ok", "alarm:2": "run"}
    await _finish(hass, freezer, run)


async def test_again_keeps_the_other_results(hass: HomeAssistant, house: House, freezer) -> None:
    _entry, runner = await _setup(hass)
    house.fail.add("b")
    run = await _start(hass, runner, "step", _phase("alarm", _on("a"), _on("b")))
    await _finish(hass, freezer, run)
    assert _states(run) == {"alarm:0": "ok", "alarm:1": "bad error"}
    house.fail.clear()
    second = await _start(hass, runner, "step", {"phase": "alarm", "steps": [_on("b")], "refs": ["alarm:1"]}, again=True)
    await _finish(hass, freezer, second)
    assert _states(second) == {"alarm:0": "ok", "alarm:1": "ok"} and second.id != run.id
    third = await _start(hass, runner, "step", {"phase": "alarm", "steps": [_on("b")], "refs": ["alarm:1"]})
    await _finish(hass, freezer, third)
    assert _states(third) == {"alarm:1": "ok"}


# ----- Wie im Alarm -----


async def test_like_an_alarm_keeps_waits_and_rounds(hass: HomeAssistant, house: House, freezer) -> None:
    _entry, runner = await _setup(hass)
    run = await _start(hass, runner, "real", _phase("alarm", _on("a"), {"type": "wait", "seconds": 20}, _group(_on("b", wait=True), _on("b", action="switch.turn_off", wait=True)), _on("c")),
                       _phase("disarmed", _on("d")))
    await _tick(hass, freezer, 15)
    assert house.on() == "a" and _states(run)["alarm:1"] == "run" and _states(run)["alarm:2"] == "wait"
    await _finish(hass, freezer, run)
    assert house.log.count("+b") == 3
    assert set(_states(run).values()) == {"ok"} and house.on() == ""
    assert house.log.index("+d") > max(i for i, x in enumerate(house.log) if x == "-c")  # die nächste Phase erst, wenn die vorige zurückgestellt ist


async def test_like_an_alarm_a_phase_ends_after_a_minute_or_with_skip(hass: HomeAssistant, house: House, freezer) -> None:
    _entry, runner = await _setup(hass)
    endless = {"type": "group", "mode": "until_disarmed", "steps": [_on("a"), {"type": "wait", "seconds": 5}]}
    phases = (_phase("alarm", endless, {"type": "wait", "seconds": 100}, _on("b")), _phase("end", _on("c")))
    run = await _start(hass, runner, "real", *phases)
    for _ in range(58):
        await _tick(hass, freezer, 1)
    assert house.on() == "a"
    await _finish(hass, freezer, run, 20)
    assert _states(run) == {"alarm:0": "ok", "alarm:1": "ok", "alarm:2": "ok", "alarm:3": "skip time", "end:0": "ok"}
    run = await _start(hass, runner, "real", *phases)
    run.skip()
    await _rest(hass)
    assert house.on() == "c" and _states(run)["alarm:3"] == "skip"
    await _finish(hass, freezer, run)


async def test_like_an_alarm_a_delay_is_never_longer_than_configured(hass: HomeAssistant, house: House, freezer) -> None:
    _entry, runner = await _setup(hass, exit_delay_away=12)
    blink = _on("a", blink={"every": 2, "seconds": 0})
    run = await _start(hass, runner, "real", _phase("arming", blink), trigger="away")
    assert 11 <= await _finish(hass, freezer, run) <= 14
    assert house.on() == ""


# ----- Vorrang des Echten -----


@pytest.mark.parametrize("mode", ["step", "real"])
async def test_a_real_alarm_ends_the_test_and_owns_the_devices(hass: HomeAssistant, house: House, freezer, mode: str) -> None:
    """Der Alarm beginnt mitten im Testlauf: seine Aktionen laufen sofort, kein Schritt des Tests mehr, und nichts schaltet dem Alarm ein Gerät aus."""
    _entry, runner = await _setup(hass, workflows={"home": [_on("a", restore=True), _on("b", restore=True)]})
    await call(hass, "alarm_arm_home")
    run = await _start(hass, runner, mode, _phase("alarm", _on("a"), {"type": "wait", "seconds": 5}, _on("c")), _phase("disarmed", _on("d")))
    assert house.on() == "a"
    await open_sensor(hass, WINDOW)
    await _rest(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED and run.state == "aborted" and runner.testing is None
    assert house.on() == "ab" and runner.running and not runner.running["test"]
    for _ in range(20):
        await _tick(hass, freezer, 1)
    assert house.on() == "ab" and "+c" not in house.log and "+d" not in house.log
    await call(hass, "alarm_disarm")
    await _rest(hass)
    assert house.on() == ""  # der Stand von vor dem Test, nicht der mitten darin


@pytest.mark.parametrize("slow", [False, True])
async def test_the_alarm_puts_back_only_what_it_is_set_to(hass: HomeAssistant, house: House, freezer, slow: bool) -> None:
    """
    Der Testlauf merkt sich jedes Gerät, das er schaltet. Übernimmt der Alarm eines davon, gilt dessen Einstellung: ohne "Rückgängig" bleibt es nach dem
    Deaktivieren an. `slow`: der Alarm beginnt, während das Zurückstellen des Testlaufs schon läuft.
    """
    _entry, runner = await _setup(hass, workflows={"home": [_on("a"), _on("b", restore=True)]})
    await call(hass, "alarm_arm_home")
    run = await _start(hass, runner, "real", _phase("alarm", _on("a"), _on("b"), _on("c")))
    assert house.on() == "abc"
    if slow:
        house.hang.add("a")  # das erste Gerät, das der Testlauf zurückstellt, antwortet nicht
        hass.async_create_background_task(run.async_stop(), "stop")
        await _rest(hass)
        house.hang.clear()
    await open_sensor(hass, WINDOW)
    for _ in range(15):
        await _tick(hass, freezer, 1)
    assert state(hass) == AlarmControlPanelState.TRIGGERED and house.on().startswith("ab")
    await call(hass, "alarm_disarm")
    await _rest(hass)
    assert house.on() == "a"


async def test_a_broken_test_run_still_puts_the_devices_back(hass: HomeAssistant, house: House, freezer, monkeypatch) -> None:
    """Scheitert der Testlauf selbst, beendet der Zeitgeber seinen Test: kein Gerät bleibt an."""
    _entry, runner = await _setup(hass)
    monkeypatch.setattr("custom_components.alarmageddon.testrun.TestRun._settle", None)
    run = await _start(hass, runner, "step", _phase("alarm", _on("a")))
    await _tick(hass, freezer, TEST_HOLD)
    assert not run.active and house.on() == "a"
    for _ in range(TEST_STEP_MAX):
        await _tick(hass, freezer, 1)
    assert house.on() == ""


async def test_an_alarm_between_two_steps_or_without_actions_ends_the_test_too(hass: HomeAssistant, house: House, freezer) -> None:
    _entry, runner = await _setup(hass)
    await call(hass, "alarm_arm_home")
    run = await _start(hass, runner, "step", _phase("armed", _on("a"), notice=True), _phase("alarm", _on("b")))
    assert _states(run)["armed:n"] == "run" and runner.running is None and runner.testing == "home"
    await open_sensor(hass, WINDOW)
    for _ in range(20):
        await _tick(hass, freezer, 1)
    assert run.state == "aborted" and house.on() == "" and not [x for x in house.log if x[0] == "+"]
    assert await runner.async_test("home", "step", valid_phases([_phase("alarm", _on("b"))])) is None  # während eines Alarms nie


async def test_arming_ends_the_test_and_its_actions_run(hass: HomeAssistant, house: House, freezer) -> None:
    """Bis zu Minuten dauert ein Testlauf: das Scharfschalten und seine Aktionen warten nie auf ihn (ein einzelner Test liess sie bisher aus)."""
    _entry, runner = await _setup(hass, workflows_armed={"home": [_on("e")]})
    run = await _start(hass, runner, "step", _phase("alarm", _on("a"), _on("b")))
    await call(hass, "alarm_arm_home")
    await _rest(hass)
    assert run.state == "aborted" and house.on() == "e"


async def test_the_entry_delay_and_disarming_end_the_test(hass: HomeAssistant, house: House, freezer) -> None:
    _entry, runner = await _setup(hass, workflows_entry={"home": [_on("e")]}, workflows_disarmed={"home": [_on("f")]}, entry_sensors=[FRONT_DOOR], zone_home=[FRONT_DOOR, WINDOW],
                                  entry_delay_home=30)
    await call(hass, "alarm_arm_home")
    run = await _start(hass, runner, "step", _phase("alarm", _on("a"), _on("b")))
    await open_sensor(hass, FRONT_DOOR)
    await _rest(hass)
    assert state(hass) == AlarmControlPanelState.PENDING and run.state == "aborted" and house.on() == "e"
    await call(hass, "alarm_disarm")
    await _rest(hass)
    assert "f" in house.on()


async def test_a_silent_alarm_ends_the_test_and_its_actions_run(hass: HomeAssistant, house: House, freezer) -> None:
    """Ein stiller Alarm ändert den Zustand der Anlage nicht: auch er hat Vorrang."""
    _entry, runner = await _setup(hass, sensor_options={WINDOW: {"report_only": True}}, workflows_report={"home": [_on("e")]})
    await call(hass, "alarm_arm_home")
    run = await _start(hass, runner, "step", _phase("alarm", _on("a"), _on("b")))
    await open_sensor(hass, WINDOW)
    await _rest(hass)
    assert run.state == "aborted" and house.on() == "e" and "+b" not in house.log


async def test_two_starts_at_once_give_one_test_run(hass: HomeAssistant, house: House, freezer) -> None:
    _entry, runner = await _setup(hass)
    await _start(hass, runner, "step", _phase("alarm", _on("a")))
    phases = valid_phases([_phase("alarm", _on("b"))])
    runs = await asyncio.gather(*(runner.async_test("home", "step", deepcopy(phases)) for _ in range(2)))
    assert [r.state for r in runs] == ["stopped", "run"] and runner.testrun is runs[1]
    await _finish(hass, freezer, runs[1])
    assert _states(runs[1]) == {"alarm:0": "ok"} and house.on() == ""


async def test_a_hanging_device_never_holds_up_the_actions_of_arming(hass: HomeAssistant, house: House, monkeypatch) -> None:
    # Ohne eingefrorene Uhr: sie hielte auch die Zeitgrenze von asyncio an
    monkeypatch.setattr("custom_components.alarmageddon.workflow.HANDOVER_TIMEOUT", 0.05)
    _entry, runner = await _setup(hass, workflows_armed={"home": [_on("e")]})
    await _start(hass, runner, "step", _phase("alarm", _on("a")))
    house.hang.add("a")  # das Zurückstellen bleibt hängen
    begin = hass.loop.time()
    await call(hass, "alarm_arm_home")
    await asyncio.sleep(0.2)
    await _rest(hass)
    assert house.on() == "ae" and hass.loop.time() - begin < 3


# ----- Beenden, Neuladen, Befehle -----


async def test_stop_puts_everything_back_and_nothing_starts_afterwards(hass: HomeAssistant, house: House, freezer) -> None:
    _entry, runner = await _setup(hass)
    for mode in ("step", "real"):
        house.log.clear()
        run = await _start(hass, runner, mode, _phase("alarm", _on("a"), _on("b")), _phase("end", _on("c")))
        await run.async_stop()
        await _tick(hass, freezer, 30)
        assert run.state == "stopped" and house.on() == "" and "+c" not in house.log and runner.testing is None


async def test_a_reload_ends_the_test_and_puts_the_devices_back(hass: HomeAssistant, house: House, freezer) -> None:
    entry, runner = await _setup(hass)
    run = await _start(hass, runner, "step", _phase("alarm", _on("a"), _on("b")))
    assert house.on() == "a"
    assert await hass.config_entries.async_reload(entry.entry_id)
    await _tick(hass, freezer, 30)
    assert not run.active and house.on() == "" and "+b" not in house.log and entry.runtime_data.workflow.testrun is None


async def test_nothing_is_saved(hass: HomeAssistant, house: House, freezer) -> None:
    entry, runner = await _setup(hass, workflows={"home": [_on("a")]})
    before = deepcopy(dict(entry.options))
    run = await _start(hass, runner, "step", _phase("alarm", _on("b")))
    await _finish(hass, freezer, run)
    assert dict(entry.options) == before


async def test_the_commands(hass: HomeAssistant, house: House, freezer, hass_ws_client) -> None:
    entry, runner = await _setup(hass)
    client = await hass_ws_client(hass)

    async def ws(command: str, **msg: Any) -> dict[str, Any]:
        await client.send_json_auto_id({"type": f"{DOMAIN}/{command}", "entry_id": entry.entry_id, **msg})
        return await client.receive_json()

    async def system() -> dict[str, Any]:
        await client.send_json_auto_id({"type": f"{DOMAIN}/data"})
        return (await client.receive_json())["result"]["systems"][0]

    assert (await ws("test_run_status"))["result"] is None
    phases = [_phase("armed", _on("a"), notice=True), _phase("alarm", _on("b"))]
    started = (await ws("test_run", trigger="home", mode="step", phases=phases))["result"]
    assert started["state"] == "run" and set(started["items"]) == {"armed:n", "armed:0", "alarm:0"}
    now = await system()  # die Meldung läuft, noch kein Schritt: auch dann gilt der Test als laufend
    assert now["workflow_running"] == "home" and now["workflow_test"] is True
    await ws("test_run_skip")
    await _rest(hass)
    status = (await ws("test_run_status"))["result"]
    assert status["id"] == started["id"] and status["items"]["armed:0"]["state"] == "run"
    # Der Test eines einzelnen Schritts löst den Testlauf ab
    assert (await ws("test_workflow", trigger="home", step=_on("c", restore=True)))["success"]
    await _rest(hass)
    assert house.on() == "c" and (await ws("test_run_status"))["result"]["state"] == "stopped"
    # Und umgekehrt; "Test beenden" beendet ihn
    assert (await ws("test_run", trigger="home", mode="real", phases=phases))["success"]
    await _tick(hass, freezer, 1)
    assert (await ws("stop_workflow"))["success"]
    await _rest(hass)
    assert house.on() == "" and (await system())["workflow_running"] is None
    wrong = await ws("test_run", trigger="always", mode="step", phases=[_phase("armed", notice=True)])
    assert wrong["error"]["code"] == "invalid_format"
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    assert (await ws("test_run", trigger="home", mode="step", phases=phases))["error"]["code"] in ("busy",)


def test_the_phases_follow_a_real_alarm() -> None:
    assert list(PHASES) == ["arming", "armed", "report", "entry", "alarm", "end", "disarmed"]


async def test_the_messages_of_the_panel(hass: HomeAssistant, house: House, freezer, hass_ws_client) -> None:
    """Genau die Nachrichten, die das Panel sendet (die Suite testrun-e2e vergleicht sie mit derselben Datei): erst Schritt für Schritt, dann "Nochmal", dann wie im Alarm."""
    payloads = json.loads((Path(__file__).parent / "panel" / "testrun-payloads.json").read_text(encoding="utf-8"))
    for name in ("flur", "wohnzimmer"):
        hass.states.async_set(f"light.{name}", "off")

    async def light(c) -> None:
        ids = c.data["entity_id"]
        for entity in [ids] if isinstance(ids, str) else ids:
            hass.states.async_set(entity, "on" if c.service == "turn_on" else "off")

    for service in ("turn_on", "turn_off"):
        hass.services.async_register("light", service, light)
    entry, runner = await _setup(hass)
    client = await hass_ws_client(hass)

    async def ask(command: str, **data: Any) -> Any:
        await client.send_json_auto_id({"type": f"{DOMAIN}/{command}", "entry_id": entry.entry_id, **data})
        answer = await client.receive_json()
        assert answer["success"], answer
        return answer["result"]

    refs = {ref for phase in payloads["step"]["phases"] for ref in [*phase["refs"], *([phase["notice"]] if "notice" in phase else [])]}
    first = await ask("test_run", **payloads["step"])
    assert set(first["items"]) == refs and first["state"] == "run"
    await _finish(hass, freezer, runner.testrun)
    done = await ask("test_run_status")
    assert done["id"] == first["id"] and done["state"] == "done", done  # der Stand bleibt nach dem Ende abrufbar
    assert {ref: item["state"] for ref, item in done["items"].items()} == {**dict.fromkeys(refs, "ok"), "alarm:1": "skip"}, done
    # "Nochmal": die übrigen Ergebnisse bleiben
    again = await ask("test_run", **payloads["again"])
    assert again["id"] != first["id"] and set(again["items"]) == refs and again["items"]["alarm:0"]["state"] == "ok"
    assert again["items"]["alarm:2:1"]["state"] in ("wait", "run")
    await ask("stop_workflow")
    stopped = await ask("test_run_status")
    assert stopped["id"] == again["id"] and stopped["state"] == "stopped" and stopped["items"]["alarm:2:1"]["state"] == "skip", stopped
    # Wie im Alarm; "Nächste Phase" beendet die laufende
    assert (await ask("test_run", **payloads["real"]))["mode"] == "real"
    for _ in range(40):
        if runner.testrun.as_dict()["items"]["alarm:1"]["state"] == "run":
            break
        await _tick(hass, freezer, 1)
    await ask("test_run_skip")
    await _finish(hass, freezer, runner.testrun)
    real = await ask("test_run_status")
    assert real["state"] == "done" and real["items"]["alarm:2:1"] == {"state": "skip", "reason": None, "entity": None}, real
    assert real["items"]["end:0"]["state"] == "ok" and hass.states.get("light.flur").state == "off"


async def test_a_missing_recipient_is_named_like_its_action(hass: HomeAssistant, house: House, freezer) -> None:
    """Das Panel zeigt den Namen ohne "notify.": die Angabe trägt immer die ganze Aktion."""
    _entry, runner = await _setup(hass)
    hass.services.async_remove("notify", "handy")
    run = await _start(hass, runner, "step", _phase("alarm", {"type": "notify"}))
    await _finish(hass, freezer, run)
    assert run.as_dict()["items"]["alarm:0"] == {"state": "bad", "reason": "recipient", "entity": "notify.handy"}


def test_the_window_names_what_is_not_put_back() -> None:
    """Der Text "ausser Schlösser, Ventile, …" im Fenster hängt an dieser Liste: ändert sie sich, gehören `trHintAll` und `trBack` in allen Sprachen angepasst."""
    assert set(RESTORABLE_DOMAINS) == {"switch", "light", "input_boolean", "fan", "siren", "cover", "media_player"}
