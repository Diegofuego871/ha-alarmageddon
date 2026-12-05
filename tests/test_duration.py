"""
Wie lange Sirene und Alarmton laufen, bestimmt allein der Nutzer (0.40.0, Code-Review).

Das ist rechtlich wichtig: eine Sirene muss nach einer vom Betreiber gewählten Zeit abschalten. Im Code steht darum keine
feste Dauer. Der Nutzer legt sie im Ablauf fest: "Sirene ein, Warten N Sekunden, Sirene aus" oder ein Alarmton mit "Dauer"
(0 bis 3600 Sekunden je Schritt, mehrere Schritte lassen sich reihen). Diese Tests sichern:

- die eingestellte Zeit gilt genau, für jeden zulässigen Wert,
- der Wächter (Zeitgrenzen für hängende Geräte) verkürzt oder verlängert sie nie,
- sie zählt ab dem ersten Start des Schritts, auch über ein Neuladen oder einen Neustart von Home Assistant hinweg,
- das Ausschalten kommt auch dann zur eingestellten Zeit, wenn daneben ein Ton "bis zum Deaktivieren" läuft,
- ein Ton in einer Aktions-Gruppe läuft je Schritt höchstens einmal nebenher und spielt jedes Mal seine volle Dauer (1.141.0, Code-Review H4),
- die Grenze des Wächters lässt einem Ton mit mehreren Lautsprechern seine ganze Zeit (1.141.0, Code-Review N6),
- in einer Gruppe mit Anzahl läuft jeder Schritt genau so oft wie eingestellt, ein Ton mit Dauer jedes Mal ganz (1.141.1, Code-Review W6),
- in einer Gruppe mit Dauer oder "bis deaktiviert" startet ein Schritt nebenher, der beim Beginn der nächsten Runde noch läuft, direkt nach seinem
  Ende wieder: nie zwei nebeneinander, höchstens einer vorgemerkt, nie nach dem Ende der Gruppe (1.145.0),
- "Warten, bis zurückgeschaltet" bei "Gerät schalten" wartet genau die eingestellte Zeit von "Nach einer Zeit rückgängig machen", auch über einen
  Neustart, und Deaktivieren beendet das Warten sofort (1.141.1).
"""

from __future__ import annotations

import asyncio
from datetime import timedelta
from typing import Any

import pytest
from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.core import HomeAssistant, ServiceCall, State
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_mock_service, mock_restore_cache_with_extra_data

from custom_components.alarmageddon import workflow as wf
from custom_components.alarmageddon.const import DOMAIN, MAX_DELAY, WORKFLOW_STORE_KEY
from custom_components.alarmageddon.schemas import STEP_SCHEMAS

from .conftest import ALARM, FRONT_DOOR, MOTION, WINDOW, options, setup_alarm
from .test_alarm import advance, call, open_sensor, settle, state

SIREN = "switch.sirene"
PLAYER = "media_player.wohnzimmer"
PLAYERS = ["media_player.wohnzimmer", "media_player.kueche", "media_player.bad"]
ON = {"type": "action", "action": "switch.turn_on", "target": [SIREN]}
OFF = {"type": "action", "action": "switch.turn_off", "target": [SIREN]}


def _wait(seconds: int) -> dict[str, Any]:
    return {"type": "wait", "seconds": seconds}


def _services(hass: HomeAssistant) -> dict[str, list]:
    hass.states.async_set(SIREN, "off")
    hass.states.async_set(PLAYER, "idle")
    return {name: async_mock_service(hass, *name.split(".")) for name in (
        "switch.turn_on", "switch.turn_off", "media_player.play_media", "media_player.media_stop", "media_player.volume_set")}


def _watchdog(entry) -> list[dict]:
    record = entry.runtime_data.recorder.current
    return [e for e in (record or {}).get("entries", []) if e.get("kind") == "step_failed"]


def test_the_duration_is_free_and_not_fixed_in_the_code() -> None:
    """Jede Dauer von 0 bis 3600 Sekunden ist zulässig (Warten und Ton); es gibt keinen festen oder erzwungenen Wert."""
    for seconds in (0, 1, 30, 180, 600, MAX_DELAY):
        assert STEP_SCHEMAS["wait"]({"type": "wait", "seconds": seconds})["seconds"] == seconds
        assert STEP_SCHEMAS["sound"]({"type": "sound", "players": [PLAYER], "sound": "siren", "duration": seconds})["duration"] == seconds
    # Der Wächter lässt jeder eingestellten Zeit ihren vollen Raum
    for seconds in (1, 180, MAX_DELAY):
        assert wf.step_budget(_wait(seconds)) > seconds
        assert wf.step_budget({"type": "sound", "sound": "siren", "duration": seconds}) > seconds


@pytest.mark.parametrize("seconds", [2, 30, 180, 900, MAX_DELAY])
async def test_siren_runs_exactly_as_long_as_the_user_set(hass: HomeAssistant, freezer, seconds: int) -> None:
    """ "Sirene ein, Warten N, Sirene aus": die Sirene schaltet nach genau N Sekunden aus, nicht früher, nicht später. """
    s = _services(hass)
    entry = await setup_alarm(hass, workflows={"home": [ON, _wait(seconds), OFF]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    assert len(s["switch.turn_on"]) == 1 and not s["switch.turn_off"]
    await advance(hass, freezer, seconds - 1)
    assert not s["switch.turn_off"], "nicht vor der eingestellten Zeit"
    await advance(hass, freezer, 1)
    assert len(s["switch.turn_off"]) == 1, "zur eingestellten Zeit"
    # Der Alarm selbst bleibt bis zum Deaktivieren; der Wächter musste nicht eingreifen
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert not _watchdog(entry)
    await advance(hass, freezer, 3600)
    assert len(s["switch.turn_off"]) == 1 and len(s["switch.turn_on"]) == 1


@pytest.mark.parametrize("detach", [False, True], ids=["abwarten", "nebenher"])
@pytest.mark.parametrize("seconds", [10, 180])
async def test_sound_plays_exactly_as_long_as_the_user_set(hass: HomeAssistant, freezer, seconds: int, detach: bool) -> None:
    """Ein Alarmton mit Dauer spielt genau so lange und stoppt dann, ob abgewartet oder nebenher."""
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    s = _services(hass)
    sound = {"type": "sound", "players": [PLAYER], "sound": "siren", "duration": seconds, **({"detach": True} if detach else {})}
    entry = await setup_alarm(hass, workflows={"home": [sound, ON]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    assert s["media_player.play_media"] and not s["media_player.media_stop"]
    assert len(s["switch.turn_on"]) == (1 if detach else 0)  # nebenher: der nächste Schritt läuft sofort
    await advance(hass, freezer, seconds - 1)
    assert not s["media_player.media_stop"], "nicht vor der eingestellten Zeit"
    await advance(hass, freezer, 2)
    assert len(s["media_player.media_stop"]) == 1, "zur eingestellten Zeit"
    assert len(s["switch.turn_on"]) == 1
    played = len(s["media_player.play_media"])
    await advance(hass, freezer, 600)
    assert len(s["media_player.play_media"]) == played, "danach kein Ton mehr"
    assert not _watchdog(entry)


async def test_siren_switches_off_on_time_next_to_a_sound_until_disarmed(hass: HomeAssistant, freezer) -> None:
    """
    Läuft ein Ton "bis zum Deaktivieren" (auch als "abwarten" gespeichert, wie in älteren Abläufen), schaltet die Sirene
    dahinter trotzdem zur eingestellten Zeit aus; der Ton endet beim Deaktivieren.
    """
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    s = _services(hass)
    endless = {"type": "sound", "players": [PLAYER], "sound": "siren", "duration": 0}
    await setup_alarm(hass, workflows={"home": [endless, ON, _wait(180), OFF]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    assert len(s["switch.turn_on"]) == 1
    await advance(hass, freezer, 179)
    assert not s["switch.turn_off"]
    await advance(hass, freezer, 2)
    assert len(s["switch.turn_off"]) == 1
    assert not s["media_player.media_stop"]  # der Ton läuft weiter, so hat es der Nutzer gewählt
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert s["media_player.media_stop"]


async def test_the_set_duration_counts_from_the_first_start_across_a_reload(hass: HomeAssistant, freezer) -> None:
    """
    Werden mitten im Alarm Einstellungen gespeichert (die Anlage lädt neu), beginnt die Wartezeit nicht von vorn: die Sirene
    schaltet zur ursprünglich eingestellten Zeit aus (hier 180 s nach dem Einschalten, nicht 100 + 180).
    """
    s = _services(hass)
    entry = await setup_alarm(hass, workflows={"home": [ON, _wait(180), OFF]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await advance(hass, freezer, 100)
    hass.config_entries.async_update_entry(entry, options={**entry.options, "entry_delay": 25})
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    await advance(hass, freezer, 79)
    assert not s["switch.turn_off"]
    await advance(hass, freezer, 2)
    assert len(s["switch.turn_off"]) == 1
    assert len(s["switch.turn_on"]) == 1, "die Sirene wird nach dem Neuladen nicht ein zweites Mal eingeschaltet"


async def test_a_sound_duration_counts_from_the_first_start_across_a_reload(hass: HomeAssistant, freezer) -> None:
    """Dasselbe für einen abgewarteten Alarmton mit Dauer: nach dem Neuladen spielt nur der Rest."""
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    s = _services(hass)
    sound = {"type": "sound", "players": [PLAYER], "sound": "siren", "duration": 120}
    entry = await setup_alarm(hass, workflows={"home": [sound, OFF]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await advance(hass, freezer, 100)
    hass.config_entries.async_update_entry(entry, options={**entry.options, "entry_delay": 25})
    await settle(hass)
    stops = len(s["media_player.media_stop"])  # das Neuladen stoppt den Ton kurz
    await advance(hass, freezer, 19)
    assert not s["switch.turn_off"]
    await advance(hass, freezer, 3)
    assert len(s["switch.turn_off"]) == 1 and len(s["media_player.media_stop"]) == stops + 1


@pytest.mark.parametrize(("elapsed", "left"), [(60, 120), (179, 1), (400, 0)], ids=["nach 60 s", "kurz vor Ende", "Zeit schon um"])
async def test_the_set_duration_counts_across_a_restart_of_home_assistant(hass: HomeAssistant, hass_storage, freezer, elapsed: int, left: int) -> None:
    """
    Neustart von Home Assistant mitten in der Wartezeit: danach läuft nur der Rest. War die Zeit während des Neustarts schon
    um, schaltet die Sirene sofort aus (nie eine volle Wartezeit obendrauf).
    """
    s = _services(hass)
    started = dt_util.utcnow() - timedelta(seconds=elapsed)
    key = f"{WORKFLOW_STORE_KEY}.dauer"
    run = {"trigger": "home", "index": 1, "test": False, "snapshot": {}, "sonos": [], "steps": None,
           "until": {"index": 1, "at": (started + timedelta(seconds=180)).isoformat()}}
    hass_storage[key] = {"version": 1, "minor_version": 1, "key": key, "data": run}
    data = {"mode": "home", "deadline": None, "bypassed": [], "triggered_by": WINDOW, "changed_by": None}
    mock_restore_cache_with_extra_data(hass, [(State(ALARM, "triggered"), data)])
    for entity in (FRONT_DOOR, WINDOW, MOTION):
        hass.states.async_set(entity, "off")
    entry = MockConfigEntry(domain=DOMAIN, entry_id="dauer", title="Haus", data={"name": "Haus"}, options=options(workflows={"home": [ON, _wait(180), OFF]}))
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert not s["switch.turn_on"], "der Schritt vor der Wartezeit läuft nicht noch einmal"
    if left:
        await advance(hass, freezer, left - 1)
        assert not s["switch.turn_off"]
        await advance(hass, freezer, 2)
    else:
        await advance(hass, freezer, 1)  # keine neue Wartezeit: die Sirene ist innert einer Sekunde aus
    assert len(s["switch.turn_off"]) == 1


async def test_the_watchdog_never_cuts_a_set_wait_short(hass: HomeAssistant, monkeypatch) -> None:
    """
    In echter Zeit (ohne angehaltene Uhr): Der Wächter greift erst nach der eingestellten Wartezeit plus Zuschlag ein. Eine
    Wartezeit von 2 Sekunden dauert 2 Sekunden, auch wenn alle Zeitgrenzen für hängende Geräte viel kürzer sind.
    """
    for name in ("SERVICE_TIMEOUT", "SNAPSHOT_TIMEOUT", "WATCHDOG_GRACE"):
        monkeypatch.setattr(wf, name, 0.2)
    s = _services(hass)
    entry = await setup_alarm(hass, workflows={"home": [ON, _wait(2), OFF]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    assert len(s["switch.turn_on"]) == 1
    await asyncio.sleep(1.5)
    await settle(hass)
    assert not s["switch.turn_off"], "der Wächter hat die Wartezeit nicht verkürzt"
    await asyncio.sleep(1.0)
    await settle(hass)
    assert len(s["switch.turn_off"]) == 1
    assert not _watchdog(entry)


async def test_a_tone_follows_the_running_delay_and_ends_with_it(hass: HomeAssistant, freezer) -> None:
    """
    Ton "so lange wie die Verzögerung" (1.18.0): seine Dauer steht nicht im Schritt, sie ist die Restzeit der Verzögerung, die
    gerade läuft. Startet er 10 Sekunden nach dem Scharfschalten, spielt er die übrigen 20 Sekunden; er endet mit der Verzögerung.
    """
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    hass.states.async_set(PLAYER, "idle")
    calls = {name: async_mock_service(hass, "media_player", name) for name in ("play_media", "media_stop", "volume_set")}
    tone = {"type": "chime", "players": [PLAYER], "sound": "tone_pip", "duration": 3, "delay": True}
    await setup_alarm(hass, workflows_arming={"away": [_wait(10), tone]}, exit_delay_away=30)
    await call(hass, "alarm_arm_away")
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.ARMING and not calls["play_media"]
    await advance(hass, freezer, 10)
    await settle(hass)
    assert len(calls["play_media"]) == 1
    assert calls["play_media"][0].data["media_content_id"].endswith("/20000/tone_pip.wav")  # die Restzeit, nicht die 3 s des Schritts
    await advance(hass, freezer, 19)
    assert state(hass) == AlarmControlPanelState.ARMING and not calls["media_stop"]
    await advance(hass, freezer, 2)
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.ARMED_AWAY and len(calls["media_stop"]) >= 1 and len(calls["play_media"]) == 1


# ----- Töne in einer Aktions-Gruppe (1.141.0, Code-Review H4) -----
#
# Bis 1.140.x startete jede Runde einer Gruppe jeden Schritt ohne "wait" neu, auch wenn er aus der vorigen Runde noch lief: ein Ton "bis zum
# Deaktivieren" in einer Gruppe "bis deaktiviert" spielte jede Sekunde einmal mehr. Läuft die Kopie noch, lässt die Runde den Schritt aus.


def _group(mode: str, steps: list[dict[str, Any]], **more: Any) -> dict[str, Any]:
    return {"type": "group", "mode": mode, "steps": steps, **more}


async def _speaker(hass: HomeAssistant) -> dict[str, list]:
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    return _services(hass)


async def _tick(hass: HomeAssistant, freezer, seconds: int) -> None:
    for _ in range(seconds):
        await advance(hass, freezer, 1)


def _open(runner: wf.WorkflowRunner) -> int:
    return len([t for t in runner._side_tasks if not t.done()])


async def test_an_endless_tone_in_a_group_until_disarmed_plays_once_and_never_multiplies(hass: HomeAssistant, freezer) -> None:
    s = await _speaker(hass)
    tone = {"type": "sound", "players": [PLAYER], "sound": "siren", "duration": 0}
    entry = await setup_alarm(hass, workflows={"home": [_group("until_disarmed", [tone])]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    runner = entry.runtime_data.workflow
    await _tick(hass, freezer, 30)
    assert len(s["media_player.play_media"]) == 1, "ein Ton bis zum Deaktivieren startet genau einmal"
    assert _open(runner) == 2, "nur die Gruppe und ihr einer Ton laufen"
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.DISARMED and runner.running is None
    assert _open(runner) == 0 and s["media_player.media_stop"], "Deaktivieren beendet Gruppe und Ton"
    await _tick(hass, freezer, 10)
    assert len(s["media_player.play_media"]) == 1


async def test_a_tone_with_a_duration_in_a_group_repeats_without_overlapping(hass: HomeAssistant, freezer) -> None:
    s = await _speaker(hass)
    tone = {"type": "sound", "players": [PLAYER], "sound": "siren", "duration": 5, "wait": False}
    entry = await setup_alarm(hass, workflows={"home": [_group("until_disarmed", [tone])]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    runner = entry.runtime_data.workflow
    for _ in range(24):
        await _tick(hass, freezer, 1)
        assert _open(runner) <= 2, "nie zwei Töne desselben Schritts nebeneinander"
    assert 4 <= len(s["media_player.play_media"]) <= 5, "der Ton wiederholt sich nach seinem Ende (alle 5 bis 6 Sekunden)"
    assert all(c.data["media_content_id"].endswith("/5000/siren.wav") for c in s["media_player.play_media"]), "jedes Mal die volle Dauer, nie gekürzt"
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert _open(runner) == 0


async def test_a_short_step_in_a_group_with_a_count_still_runs_every_round(hass: HomeAssistant, freezer) -> None:
    s = await _speaker(hass)
    on = {"type": "action", "action": "switch.turn_on", "target": [SIREN]}
    await setup_alarm(hass, workflows={"home": [_group("count", [on], count=4)]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await _tick(hass, freezer, 10)
    assert len(s["switch.turn_on"]) == 4, "ein Schritt, der schon fertig ist, läuft in jeder Runde"


# ----- Grenze des Wächters für Töne je Lautsprecher (1.141.0, Code-Review N6) -----


@pytest.mark.parametrize("kind", ["sound", "chime", "dechime", "prealarm"])
@pytest.mark.parametrize("count", [1, 3, 8])
def test_the_budget_of_a_tone_covers_every_call_of_every_speaker(kind: str, count: int) -> None:
    step = {"type": kind, "players": [f"media_player.p{i}" for i in range(count)], "sound": "pre_beep", "duration": 5}
    # Warten auf das Ende eines alten Laufs, Merken, je Lautsprecher eine Lautstärke, letzter Start, Stopp, je Lautsprecher vier Aufrufe zum Zurückstellen
    worst = wf.HANDOVER_TIMEOUT + wf.SNAPSHOT_TIMEOUT + count * wf.SERVICE_TIMEOUT + 2 * wf.SERVICE_TIMEOUT + 4 * count * wf.SERVICE_TIMEOUT + 5
    assert wf.step_budget(step) > worst
    older = {"type": kind, "players": step["players"], "sound": "pre_beep", "repeat": 1}
    assert wf.step_budget(older) > worst - 5
    assert wf.step_budget({"type": kind, "players": "kaputt", "sound": "pre_beep", "duration": 5}) < float("inf")


async def test_three_hanging_speakers_never_count_as_a_hanging_step(hass: HomeAssistant, monkeypatch) -> None:
    for name, value in (("SERVICE_TIMEOUT", 0.2), ("SNAPSHOT_TIMEOUT", 0.05), ("WATCHDOG_GRACE", 0.05), ("HANDOVER_TIMEOUT", 0.05)):
        monkeypatch.setattr(wf, name, value)
    notes: list[str] = []
    original = wf.WorkflowRunner._note

    def spy(self, label: str) -> None:
        notes.append(label)
        original(self, label)

    monkeypatch.setattr(wf.WorkflowRunner, "_note", spy)
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    for player in PLAYERS:
        hass.states.async_set(player, "off", {"volume_level": 0.2, "is_volume_muted": False})
    release = asyncio.Event()

    async def hang(_call: ServiceCall) -> None:
        await release.wait()

    for service in ("play_media", "media_stop", "volume_set", "volume_mute", "turn_off"):
        hass.services.async_register("media_player", service, hang)
    on = async_mock_service(hass, "switch", "turn_on")
    tone = {"type": "prealarm", "players": PLAYERS, "sound": "pre_beep", "duration": 1, "volumes": {p: 0.3 + i / 10 for i, p in enumerate(PLAYERS)},
            "restore": True, "wait": True}
    try:
        await setup_alarm(hass, workflows={"home": [tone, ON]})
        await call(hass, "alarm_arm_home")
        hass.states.async_set(WINDOW, "on")
        for _ in range(120):
            await asyncio.sleep(0.1)
            if on:
                break
        assert on, "der Schritt danach läuft"
        assert "prealarm" not in notes, "der Wächter greift bei mehreren hängenden Lautsprechern nicht zu früh ein"
    finally:
        release.set()
        await hass.services.async_call("alarm_control_panel", "alarm_disarm", {"entity_id": ALARM}, blocking=False)
        for _ in range(30):
            await asyncio.sleep(0)


# ----- Gruppe mit Anzahl: jeder Schritt genau so oft wie eingestellt (1.141.1, Code-Review W6, Entscheid des Nutzers 2026-12-04) -----
#
# Bis 1.141.0 liess eine Runde einen Schritt nebenher aus, solange seine Kopie aus der vorigen Runde lief: "3 Runden: Ton 10 s nebenher, 5 s warten"
# spielte den Ton einmal. Mit Anzahl wartet die Runde jetzt auf das Ende der Kopie; bei Dauer und "bis deaktiviert" bleibt es beim Auslassen.


LIGHT = "switch.licht"
LIGHT_ON = {"type": "action", "action": "switch.turn_on", "target": [LIGHT]}


def _tone(seconds: int) -> dict[str, Any]:
    return {"type": "sound", "players": [PLAYER], "sound": "siren", "duration": seconds, "wait": False}


def _switched(s: dict[str, list], service: str, entity: str) -> int:
    return len([c for c in s[f"switch.{service}"] if c.data["entity_id"] == [entity]])


async def test_a_tone_in_a_group_with_a_count_plays_exactly_as_often_as_set(hass: HomeAssistant, freezer) -> None:
    s = await _speaker(hass)
    entry = await setup_alarm(hass, workflows={"home": [_group("count", [_tone(10), _wait(5)], count=3)]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    runner = entry.runtime_data.workflow
    for _ in range(40):
        await _tick(hass, freezer, 1)
        assert _open(runner) <= 2, "nie zwei Töne desselben Schritts nebeneinander"
    plays = s["media_player.play_media"]
    assert len(plays) == 3, "drei Runden, drei Töne"
    assert all(c.data["media_content_id"].endswith("/10000/siren.wav") for c in plays), "jeder Ton spielt seine volle Dauer"
    assert len(s["media_player.media_stop"]) == 3
    assert not _watchdog(entry), "das Warten auf die Kopie ist kein Hängen"
    assert _open(runner) == 0


async def test_a_round_waits_for_the_tone_of_the_round_before(hass: HomeAssistant, freezer) -> None:
    """Die zweite Runde beginnt den Ton erst, wenn der erste zu Ende ist (nach 10 s, nicht nach 5 s)."""
    s = await _speaker(hass)
    await setup_alarm(hass, workflows={"home": [_group("count", [_tone(10), _wait(5)], count=2)]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await _tick(hass, freezer, 9)
    assert len(s["media_player.play_media"]) == 1
    await _tick(hass, freezer, 2)
    assert len(s["media_player.play_media"]) == 2 and len(s["media_player.media_stop"]) == 1


async def test_an_endless_tone_in_a_group_with_a_count_plays_once(hass: HomeAssistant, freezer) -> None:
    """Ein Ton "bis zum Deaktivieren" endet nie von selbst: die Runden warten nicht auf ihn, er spielt einmal bis zum Deaktivieren."""
    s = await _speaker(hass)
    entry = await setup_alarm(hass, workflows={"home": [_group("count", [_tone(0), {**LIGHT_ON, "wait": True}, _wait(5)], count=3)]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await _tick(hass, freezer, 20)
    assert _switched(s, "turn_on", LIGHT) == 3, "alle drei Runden laufen, ohne auf den Ton zu warten"
    assert len(s["media_player.play_media"]) == 1 and not s["media_player.media_stop"]
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert s["media_player.media_stop"] and _open(entry.runtime_data.workflow) == 0


async def _plays_per_tick(hass: HomeAssistant, freezer, s: dict[str, list], runner: wf.WorkflowRunner, ticks: int) -> list[int]:
    """Sekunde für Sekunde vorrücken: in welcher Sekunde der Ton begann. Nie zwei Kopien desselben Schritts nebeneinander."""
    starts = [0] if s["media_player.play_media"] else []
    for second in range(1, ticks + 1):
        before = len(s["media_player.play_media"])
        await _tick(hass, freezer, 1)
        starts += [second] * (len(s["media_player.play_media"]) - before)
        assert _open(runner) <= 2, "nie zwei Töne desselben Schritts nebeneinander"
    return starts


@pytest.mark.parametrize("tone", [10, 11, 13], ids=["gleich lang wie die Runde", "etwas länger", "länger"])
async def test_a_tone_as_long_as_the_round_repeats_without_a_gap(hass: HomeAssistant, freezer, tone: int) -> None:
    """
    Gruppe "bis deaktiviert": Ton nebenher und "Warten 10 s" (1.145.0, Entscheid des Nutzers 2026-12-05). Läuft der Ton beim Beginn der nächsten
    Runde noch (er ist so lang wie die Runde oder länger, der Lautsprecher braucht einen Moment), startet er direkt nach seinem Ende wieder. Bis
    1.144.0 liess die Runde ihn aus: er spielte nur jede zweite Runde, dazwischen blieb es still.
    """
    s = await _speaker(hass)
    entry = await setup_alarm(hass, workflows={"home": [_group("until_disarmed", [_tone(tone), _wait(10)])]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    runner = entry.runtime_data.workflow
    starts = await _plays_per_tick(hass, freezer, s, runner, 60)
    gaps = [b - a for a, b in zip(starts, starts[1:])]
    assert starts[0] == 0 and len(starts) >= 60 // tone, f"der Ton wiederholt sich fortlaufend: {starts}"
    assert all(tone <= gap <= tone + 1 for gap in gaps), f"jeder Ton beginnt direkt nach dem Ende des vorigen, nie daneben und nie mit einer Lücke: {starts}"
    assert all(c.data["media_content_id"].endswith(f"/{tone * 1000}/siren.wav") for c in s["media_player.play_media"]), "jedes Mal die volle Dauer"
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert _open(runner) == 0
    count = len(s["media_player.play_media"])
    await _tick(hass, freezer, 30)
    assert len(s["media_player.play_media"]) == count, "nach dem Deaktivieren beginnt kein vorgemerkter Ton mehr"


async def test_only_one_repetition_is_ever_queued(hass: HomeAssistant, freezer) -> None:
    """Ton 30 s, Runde 5 s: sechs Runden merken ihn vor, aber er startet nach seinem Ende genau einmal (nie ein Stau, der sich später entlädt)."""
    s = await _speaker(hass)
    entry = await setup_alarm(hass, workflows={"home": [_group("until_disarmed", [_tone(30), _wait(5)])]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    starts = await _plays_per_tick(hass, freezer, s, entry.runtime_data.workflow, 70)
    assert len(starts) == 3 and all(30 <= b - a <= 31 for a, b in zip(starts, starts[1:])), starts
    await call(hass, "alarm_disarm")


async def test_a_tone_in_a_group_with_a_duration_repeats_right_after_its_end(hass: HomeAssistant, freezer) -> None:
    """Gruppe mit Dauer 20 s, Ton 10 s nebenher, 5 s warten: der Ton spielt zweimal hintereinander (bis 1.144.0 je nach Lauf nur einmal)."""
    s = await _speaker(hass)
    entry = await setup_alarm(hass, workflows={"home": [_group("duration", [_tone(10), _wait(5)], seconds=20)]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    starts = await _plays_per_tick(hass, freezer, s, entry.runtime_data.workflow, 40)
    assert starts in ([0, 10], [0, 11]), f"zweimal, direkt hintereinander, und nach dem Ende der Gruppe nie mehr: {starts}"


async def test_a_queued_tone_never_starts_after_the_group_has_ended(hass: HomeAssistant, freezer) -> None:
    """
    Gruppe mit Dauer 10 s, Ton 14 s nebenher: die zweite Runde merkt ihn vor, aber wenn er endet, ist die Zeit der Gruppe um. Er beginnt nicht noch
    einmal: nach dem Ende einer Gruppe startet nichts mehr (nie länger als eingestellt).
    """
    s = await _speaker(hass)
    entry = await setup_alarm(hass, workflows={"home": [_group("duration", [_tone(14), _wait(4)], seconds=10)]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    starts = await _plays_per_tick(hass, freezer, s, entry.runtime_data.workflow, 40)
    assert starts == [0], starts
    assert _open(entry.runtime_data.workflow) == 0


async def test_disarming_while_a_round_waits_for_the_tone_ends_everything(hass: HomeAssistant, freezer) -> None:
    s = await _speaker(hass)
    entry = await setup_alarm(hass, workflows={"home": [_group("count", [_tone(10), _wait(5)], count=3)]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    runner = entry.runtime_data.workflow
    await _tick(hass, freezer, 7)  # die zweite Runde wartet auf den ersten Ton
    assert len(s["media_player.play_media"]) == 1
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert runner.running is None and _open(runner) == 0 and s["media_player.media_stop"]
    await _tick(hass, freezer, 30)
    assert len(s["media_player.play_media"]) == 1, "nach dem Deaktivieren beginnt keine Runde mehr"


def test_the_budget_of_a_group_with_a_count_covers_waiting_for_its_tones() -> None:
    """Die Grenze einer abgewarteten Gruppe rechnet das Warten auf die Kopien ein (sonst griffe der Wächter fälschlich ein)."""
    group = _group("count", [_tone(60), _wait(5)], count=3, wait=True)
    assert wf.step_budget(group) > 3 * 60 + 5
    endless = _group("count", [_tone(0), _wait(5)], count=3, wait=True)
    assert wf.step_budget(endless) == wf.step_budget(_group("count", [_wait(5)], count=3, wait=True)), "auf einen endlosen Ton wird nie gewartet"


# ----- "Warten, bis zurückgeschaltet" bei "Gerät schalten" (wait_undo, 1.141.1, Wunsch des Nutzers 2026-12-04) -----


def _hold(seconds: int) -> dict[str, Any]:
    return {**ON, "undo_after": seconds, "wait": True, "wait_undo": True}


async def test_the_flow_waits_until_the_device_is_switched_back(hass: HomeAssistant, freezer) -> None:
    s = _services(hass)
    entry = await setup_alarm(hass, workflows={"home": [_hold(60), LIGHT_ON]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    assert _switched(s, "turn_on", SIREN) == 1 and not _switched(s, "turn_on", LIGHT)
    await advance(hass, freezer, 59)
    assert not s["switch.turn_off"] and not _switched(s, "turn_on", LIGHT), "der nächste Schritt wartet"
    await advance(hass, freezer, 2)
    assert _switched(s, "turn_off", SIREN) == 1, "zur eingestellten Zeit zurück"
    assert _switched(s, "turn_on", LIGHT) == 1, "danach der nächste Schritt"
    assert not _watchdog(entry)
    await advance(hass, freezer, 600)
    assert _switched(s, "turn_off", SIREN) == 1 and _switched(s, "turn_on", SIREN) == 1


@pytest.mark.parametrize("seconds", [1, 120])
def test_the_budget_of_waiting_until_switched_back_covers_the_set_time(seconds: int) -> None:
    step = _hold(seconds)
    assert wf.step_budget(step) >= seconds + 2 * wf.SERVICE_TIMEOUT
    assert wf.step_budget(step) <= seconds + 2 * wf.SERVICE_TIMEOUT + wf.HANDOVER_TIMEOUT + wf.WATCHDOG_GRACE
    plain = wf.step_budget(ON)
    for other in ({**step, "wait": False}, {k: v for k, v in step.items() if k != "undo_after"}, {**step, "wait_undo": False}, {**step, "wait_undo": "ja"}):
        assert wf.step_budget(other) == plain, "nur mit allen drei Angaben wartet der Schritt"


async def test_disarming_while_waiting_switches_back_at_once_and_ends(hass: HomeAssistant, freezer) -> None:
    s = _services(hass)
    entry = await setup_alarm(hass, workflows={"home": [_hold(600), LIGHT_ON]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await advance(hass, freezer, 30)
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert _switched(s, "turn_off", SIREN) == 1, "Deaktivieren schaltet sofort zurück"
    runner = entry.runtime_data.workflow
    assert runner.running is None and _open(runner) == 0
    await advance(hass, freezer, 900)
    assert _switched(s, "turn_off", SIREN) == 1 and not _switched(s, "turn_on", LIGHT), "das Warten ist zu Ende, nichts läuft weiter"


async def test_waiting_until_switched_back_counts_across_a_reload(hass: HomeAssistant, freezer) -> None:
    """Neuladen mitten im Warten (Einstellungen gespeichert): das Gerät wird nicht noch einmal geschaltet, zurück geht es zur ursprünglichen Zeit."""
    s = _services(hass)
    entry = await setup_alarm(hass, workflows={"home": [_hold(60), LIGHT_ON]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    await advance(hass, freezer, 20)
    hass.config_entries.async_update_entry(entry, options={**entry.options, "entry_delay": 25})
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert _switched(s, "turn_on", SIREN) == 1, "nach dem Neuladen nicht noch einmal eingeschaltet"
    await advance(hass, freezer, 38)
    assert not s["switch.turn_off"] and not _switched(s, "turn_on", LIGHT)
    await advance(hass, freezer, 3)
    assert _switched(s, "turn_off", SIREN) == 1 and _switched(s, "turn_on", LIGHT) == 1
    await advance(hass, freezer, 120)
    assert _switched(s, "turn_off", SIREN) == 1 and _switched(s, "turn_on", SIREN) == 1


@pytest.mark.parametrize(("elapsed", "left"), [(20, 40), (59, 1), (90, 0)], ids=["nach 20 s", "kurz vor Ende", "Zeit schon um"])
async def test_waiting_until_switched_back_counts_across_a_restart(hass: HomeAssistant, hass_storage, freezer, elapsed: int, left: int) -> None:
    """Neustart mitten im Warten: das Gerät wird nicht noch einmal geschaltet, der Ablauf wartet nur den Rest (nie länger als eingestellt)."""
    s = _services(hass)
    started = dt_util.utcnow() - timedelta(seconds=elapsed)
    at = (started + timedelta(seconds=60)).isoformat()
    key = f"{WORKFLOW_STORE_KEY}.halten"
    run = {"trigger": "home", "index": 0, "test": False, "snapshot": {}, "sonos": [], "steps": None, "until": {"index": 0, "at": at},
           "undo": [{"domain": "switch", "service": "turn_off", "target": [SIREN], "at": at}]}
    hass_storage[key] = {"version": 1, "minor_version": 1, "key": key, "data": run}
    data = {"mode": "home", "deadline": None, "bypassed": [], "triggered_by": WINDOW, "changed_by": None}
    mock_restore_cache_with_extra_data(hass, [(State(ALARM, "triggered"), data)])
    for entity in (FRONT_DOOR, WINDOW, MOTION):
        hass.states.async_set(entity, "off")
    entry = MockConfigEntry(domain=DOMAIN, entry_id="halten", title="Haus", data={"name": "Haus"}, options=options(workflows={"home": [_hold(60), LIGHT_ON]}))
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert not _switched(s, "turn_on", SIREN), "das Gerät wird nach dem Neustart nicht noch einmal eingeschaltet"
    if left:
        assert not _switched(s, "turn_on", LIGHT), "der Ablauf wartet weiter"
        if left > 1:
            await advance(hass, freezer, left - 1)
            assert not s["switch.turn_off"] and not _switched(s, "turn_on", LIGHT)
        await advance(hass, freezer, 2)
    else:
        await advance(hass, freezer, 1)
    assert _switched(s, "turn_off", SIREN) == 1
    assert _switched(s, "turn_on", LIGHT) == 1, "danach der nächste Schritt"


async def test_a_group_until_disarmed_holds_the_siren_for_the_set_time_and_pauses(hass: HomeAssistant, freezer) -> None:
    """
    Gruppe "bis deaktiviert": Ton 2 Minuten nebenher, Sirene ein mit "nach 120 s rückgängig" und "Warten, bis zurückgeschaltet", 30 s warten. Die Sirene
    ist 2 Minuten an und 30 Sekunden aus, immer wieder; der Ton beginnt jede Runde neu. Ohne das Warten ersetzte jede Runde den Gegendienst der
    vorigen, die Sirene ginge nie aus.
    """
    s = await _speaker(hass)
    group = _group("until_disarmed", [_tone(120), _hold(120), _wait(30)])
    entry = await setup_alarm(hass, workflows={"home": [group]})
    await call(hass, "alarm_arm_home")
    await open_sensor(hass, WINDOW)
    for round_ in range(1, 3):
        assert _switched(s, "turn_on", SIREN) == round_ and len(s["media_player.play_media"]) == round_
        await advance(hass, freezer, 119)
        assert _switched(s, "turn_off", SIREN) == round_ - 1, "zwei Minuten an"
        await advance(hass, freezer, 2)
        assert _switched(s, "turn_off", SIREN) == round_
        await advance(hass, freezer, 28)
        assert _switched(s, "turn_on", SIREN) == round_, "30 Sekunden aus"
        await advance(hass, freezer, 3)
    assert _switched(s, "turn_on", SIREN) == 3 and len(s["media_player.play_media"]) == 3
    assert all(c.data["media_content_id"].endswith("/120000/siren.wav") for c in s["media_player.play_media"])
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert _switched(s, "turn_off", SIREN) == 3, "Deaktivieren schaltet sofort zurück"
    assert _open(entry.runtime_data.workflow) == 0

