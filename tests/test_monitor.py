"""Überwachung (1.48.0): Regeln für Messwerte und Ja/Nein-Sensoren, unabhängig vom Alarm."""

from __future__ import annotations

import asyncio
from datetime import timedelta

import pytest
import voluptuous as vol
from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed, async_mock_service

from custom_components.alarmageddon import monitor as monitor_module
from custom_components.alarmageddon.const import DATA_MONITOR, DATA_SETTINGS, DOMAIN, MONITOR_STORE_KEY
from custom_components.alarmageddon.monitor import check_monitors, value_met
from custom_components.alarmageddon.schemas import MONITORS

from .conftest import FRONT_DOOR, MOTION, WINDOW, options, setup_alarm
from .test_alarm import call, state

TEMP = "sensor.kuehlschrank_temperatur"
HUM = "sensor.keller_luftfeuchtigkeit"
DOOR = "binary_sensor.kuehlschrank_tuer"
SWITCH = "switch.steckdose"
PUSH = {"type": "notify"}
_id = iter(range(1, 1000))


def _value(entity: str = TEMP, op: str = "above", limit: float = 8, upper: float | None = None) -> dict:
    leaf = {"kind": "value", "entity_id": entity, "op": op, "limit": limit}
    if upper is not None:
        leaf["upper"] = upper
    return leaf


def _is(entity: str, value: str) -> dict:
    return {"kind": "state", "entity_id": entity, "state": value}


def _rule(*items: dict, op: str = "and", name: str = "Kühlschrank", rid: str = "m1", hold: int = 1800, margin: float = 0, remind: int = 0,
          out: list | None = None, ok: list | None = None, enabled: bool = True) -> dict:
    return {"id": rid, "name": name, "enabled": enabled, "tree": {"op": op, "items": list(items)}, "hold": hold, "margin": margin, "remind": remind,
            "steps_out": [PUSH] if out is None else out, "steps_ok": [PUSH] if ok is None else ok}


async def settle(hass: HomeAssistant) -> None:
    """Abläufe der Überwachung laufen als Hintergrundaufgaben: abwarten, ohne auf hängende Aufrufe zu warten."""
    await hass.async_block_till_done()
    for _ in range(40):
        await asyncio.sleep(0)


async def tick(hass: HomeAssistant, freezer, seconds: float) -> None:
    freezer.tick(timedelta(seconds=seconds))
    async_fire_time_changed(hass)
    await settle(hass)


async def set_temp(hass: HomeAssistant, value: str) -> None:
    hass.states.async_set(TEMP, value, {"friendly_name": "Kühlschrank Temperatur", "unit_of_measurement": "°C", "device_class": "temperature"})
    await settle(hass)


async def _setup(hass: HomeAssistant, monitors: list[dict], *, enabled: bool = True, start: str = "5", **options):
    pushes = async_mock_service(hass, "notify", "tablet")
    await set_temp(hass, start)
    entry = await setup_alarm(hass, monitors=monitors, monitor_enabled=enabled, **options)
    settings = hass.data[DATA_SETTINGS]
    # Der Selbsttest (1.65.0) meldet sich an dieselben Empfänger (zum Beispiel fehlt switch.steckdose im Test); hier zählen nur die Meldungen
    # der Regeln. Der Selbsttest hat eigene Tests (tests/test_selftest.py).
    types = {**settings.notify["types"], "selftest": {**settings.notify["types"]["selftest"], "enabled": False}}
    await settings.async_set_notify({**settings.notify, "maintenance_targets": ["notify.tablet"], "types": types})
    await settle(hass)
    return entry, pushes


# ----- Auswertung -----


@pytest.mark.parametrize(("leaf", "value", "active", "margin", "expected"), [
    (_value(op="above", limit=8), 8.5, False, 0, True),
    (_value(op="above", limit=8), 8.0, False, 0, False),
    (_value(op="above", limit=8), 7.5, True, 1, True),  # ausgelöst: gilt weiter, bis 1 Grad unter der Grenze
    (_value(op="above", limit=8), 6.9, True, 1, False),
    (_value(op="above", limit=8), 7.5, False, 1, False),  # noch nicht ausgelöst: die Spanne gilt nicht
    (_value(op="below", limit=2), 1.5, False, 0, True),
    (_value(op="below", limit=2), 2.5, True, 1, True),
    (_value(op="below", limit=2), 3.1, True, 1, False),
    (_value(op="outside", limit=2, upper=8), 9, False, 0, True),
    (_value(op="outside", limit=2, upper=8), 1, False, 0, True),
    (_value(op="outside", limit=2, upper=8), 5, False, 0, False),
    (_value(op="outside", limit=2, upper=8), 7.5, True, 1, True),
    (_value(op="outside", limit=2, upper=8), 2.5, True, 1, True),
    (_value(op="outside", limit=2, upper=8), 5, True, 1, False),
    # Spanne grösser als die halbe Breite (Review LOG-09): dann gilt ein Viertel der Breite, sonst wäre die Regel bei jedem Wert erfüllt und endete nie
    (_value(op="outside", limit=18, upper=24), 21, True, 5, False),
    (_value(op="outside", limit=18, upper=24), 19.5, True, 5, False),
    (_value(op="outside", limit=18, upper=24), 22.5, True, 5, False),
    (_value(op="outside", limit=18, upper=24), 19.4, True, 5, True),
    (_value(op="outside", limit=18, upper=24), 22.6, True, 5, True),
    (_value(op="outside", limit=18, upper=24), 21, True, 3, False),  # genau die halbe Breite ist erlaubt: in Ordnung ist nur die Mitte
    (_value(op="outside", limit=18, upper=24), 20.9, True, 3, True),
    (_value(op="outside", limit=0.1, upper=0.4), 0.25, True, 0.15, False),
    (_value(op="outside", limit=-30, upper=-29.8), -29.9, True, 0.1, False),  # die Mitte trotz Rundung der Kommazahlen
    (_value(op="outside", limit=18, upper=24), 19, False, 5, False),  # nicht ausgelöst: die Spanne gilt nicht
])
def test_value_met(leaf, value, active, margin, expected) -> None:
    assert value_met(leaf, value, active, margin) is expected


# ----- Auslösen, Dauer, Rückkehr -----


async def test_fires_after_hold_and_recovers(hass: HomeAssistant, freezer) -> None:
    """Über 8 Grad seit 30 Minuten: eine Meldung. Danach wieder in Ordnung: eine zweite. Dazwischen nichts."""
    _entry, pushes = await _setup(hass, [_rule(_value())])
    await set_temp(hass, "9.5")
    await tick(hass, freezer, 1700)
    assert pushes == []
    await tick(hass, freezer, 120)
    assert len(pushes) == 1
    assert pushes[0].data["title"] == "⚠️ Kühlschrank"
    assert pushes[0].data["message"].startswith("Kühlschrank Temperatur: 9.5 °C (limit 8 °C) since ")
    await set_temp(hass, "9.9")
    await tick(hass, freezer, 3600)
    assert len(pushes) == 1  # keine Wiederholung ohne Erinnerung
    await set_temp(hass, "6")
    assert len(pushes) == 2
    assert pushes[1].data["title"] == "✅ Kühlschrank"
    assert "Back to normal" in pushes[1].data["message"]
    # Dieselbe Kennung: auf dem Handy ersetzt die zweite die erste
    assert pushes[0].data["data"]["tag"] == pushes[1].data["data"]["tag"]


async def test_dip_back_before_hold_never_fires(hass: HomeAssistant, freezer) -> None:
    _entry, pushes = await _setup(hass, [_rule(_value())])
    await set_temp(hass, "9")
    await tick(hass, freezer, 1000)
    await set_temp(hass, "7")
    await tick(hass, freezer, 2000)
    assert pushes == []
    await set_temp(hass, "9")
    await tick(hass, freezer, 1000)  # die Zeit beginnt von vorn
    assert pushes == []
    await tick(hass, freezer, 900)
    assert len(pushes) == 1


async def test_without_hold_fires_at_once(hass: HomeAssistant) -> None:
    _entry, pushes = await _setup(hass, [_rule(_value(), hold=0)])
    await set_temp(hass, "9")
    assert len(pushes) == 1


async def test_return_margin_prevents_flapping(hass: HomeAssistant) -> None:
    """Flattert der Wert um die Grenze, kommt weder eine zweite Meldung noch "in Ordnung": erst 1 Grad darunter gilt es als erledigt."""
    _entry, pushes = await _setup(hass, [_rule(_value(), hold=0, margin=1)])
    for value in ("9", "7.8", "8.2", "7.5", "8.1"):
        await set_temp(hass, value)
    assert len(pushes) == 1
    await set_temp(hass, "6.9")
    assert len(pushes) == 2 and pushes[1].data["title"].startswith("✅")


async def test_door_open_for_five_minutes(hass: HomeAssistant, freezer) -> None:
    hass.states.async_set(DOOR, "off", {"friendly_name": "Kühlschranktür"})
    _entry, pushes = await _setup(hass, [_rule(_is(DOOR, "on"), name="Tür offen", hold=300)])
    hass.states.async_set(DOOR, "on", {"friendly_name": "Kühlschranktür"})
    await settle(hass)
    await tick(hass, freezer, 200)
    assert pushes == []
    await tick(hass, freezer, 120)
    assert len(pushes) == 1 and pushes[0].data["message"].startswith("Kühlschranktür: on since ")
    assert "limit" not in pushes[0].data["message"]  # Ja/Nein-Sensor: keine Grenze
    hass.states.async_set(DOOR, "off", {"friendly_name": "Kühlschranktür"})
    await settle(hass)
    assert len(pushes) == 2


async def test_condition_already_true_at_start_is_noticed(hass: HomeAssistant, freezer) -> None:
    """Nach einem Neustart zählt auch eine Bedingung, die schon gilt (der Kühlschrank ist ja warm geblieben)."""
    _entry, pushes = await _setup(hass, [_rule(_value())], start="11")
    await tick(hass, freezer, 1900)
    assert len(pushes) == 1


# ----- Nicht erreichbar -----


async def test_unreachable_sensor_never_counts(hass: HomeAssistant, freezer) -> None:
    """Ein Funkabriss löst nichts aus (kein Wert) und meldet nie "wieder in Ordnung"; erst ein echter Wert entscheidet."""
    _entry, pushes = await _setup(hass, [_rule(_value(), hold=600)])
    await set_temp(hass, "unavailable")
    await tick(hass, freezer, 2000)
    assert pushes == []
    await set_temp(hass, "9")
    await tick(hass, freezer, 500)
    await set_temp(hass, "unknown")  # mitten in der Dauer: kein Beleg, die Zeit beginnt neu
    await tick(hass, freezer, 500)
    await set_temp(hass, "9")
    await tick(hass, freezer, 500)
    assert pushes == []
    await tick(hass, freezer, 200)
    assert len(pushes) == 1
    await set_temp(hass, "unavailable")
    await tick(hass, freezer, 7200)
    assert len(pushes) == 1  # Abriss ist kein "in Ordnung"
    await set_temp(hass, "abc")  # keine Zahl
    assert len(pushes) == 1
    await set_temp(hass, "5")
    assert len(pushes) == 2


async def test_unreachable_sensor_restarts_the_hold(hass: HomeAssistant, freezer) -> None:
    """Fällt der Sensor mitten in der Dauer aus, gilt die bisherige Zeit nicht: nach der Rückkehr beginnt sie von vorn."""
    _entry, pushes = await _setup(hass, [_rule(_value(), hold=600)])
    await set_temp(hass, "9")
    await tick(hass, freezer, 300)
    await set_temp(hass, "unavailable")
    await tick(hass, freezer, 100)
    await set_temp(hass, "9")
    await tick(hass, freezer, 250)  # 650 Sekunden nach dem ersten Mal, aber nur 250 seit der Rückkehr
    assert pushes == []
    await tick(hass, freezer, 400)
    assert len(pushes) == 1


async def test_or_group_with_unreachable_sensor_still_fires_on_the_other(hass: HomeAssistant) -> None:
    hass.states.async_set(HUM, "unavailable")
    _entry, pushes = await _setup(hass, [_rule(_value(), _value(HUM, limit=70), op="or", hold=0)])
    await set_temp(hass, "9")
    assert len(pushes) == 1


# ----- Ende einer "oder"-Regel mit nicht erreichbarem Sensor (1.159.0, Entscheid des Nutzers 2026-12-06, "A") -----


async def _hum(hass: HomeAssistant, value: str) -> None:
    hass.states.async_set(HUM, value, {"unit_of_measurement": "%"})
    await settle(hass)


async def test_or_rule_ends_although_another_sensor_is_unreachable(hass: HomeAssistant) -> None:
    """Ein dauerhaft ausgefallener Sensor, der nie ausgelöst hat, hält eine "oder"-Regel nicht mehr für immer offen."""
    hass.states.async_set(HUM, "unavailable")
    _entry, pushes = await _setup(hass, [_rule(_value(), _value(HUM, limit=70), op="or", hold=0)])
    await set_temp(hass, "9")
    assert len(pushes) == 1
    await set_temp(hass, "5")
    assert len(pushes) == 2  # wieder in Ordnung, obwohl HUM nichts liefert


async def test_or_rule_never_ends_when_the_triggering_sensor_drops_out(hass: HomeAssistant) -> None:
    """Fällt der Sensor aus, der ausgelöst hat, meldet die Regel weiter nie "wieder in Ordnung", auch wenn alle anderen tief liegen."""
    await _hum(hass, "50")
    _entry, pushes = await _setup(hass, [_rule(_value(), _value(HUM, limit=70), op="or", hold=0)])
    await set_temp(hass, "9")
    assert len(pushes) == 1
    await set_temp(hass, "unavailable")
    await _hum(hass, "40")
    assert len(pushes) == 1
    await set_temp(hass, "5")
    assert len(pushes) == 2


async def test_and_rule_still_waits_for_an_unreachable_sensor(hass: HomeAssistant) -> None:
    """Bei "und" bleibt alles wie bisher: jeder Sensor ist Teil der Auslösung, ein Ausfall ist nie "wieder in Ordnung"."""
    await _hum(hass, "80")
    _entry, pushes = await _setup(hass, [_rule(_value(), _value(HUM, limit=70), op="and", hold=0)])
    await set_temp(hass, "9")
    assert len(pushes) == 1
    await _hum(hass, "unavailable")
    assert len(pushes) == 1


async def test_or_rule_never_lenient_inside_a_group(hass: HomeAssistant) -> None:
    """Die Nachsicht gilt nur für Sensoren der obersten Ebene: ein ausgefallener Sensor in einer Gruppe hält das Ende weiter auf."""
    hass.states.async_set(HUM, "unavailable")
    _entry, pushes = await _setup(hass, [_rule(_value(), {"op": "or", "items": [_value(HUM, limit=70)]}, op="or", hold=0)])
    await set_temp(hass, "9")
    assert len(pushes) == 1
    await set_temp(hass, "5")
    assert len(pushes) == 1


async def test_or_rule_without_a_known_trigger_never_ends_on_an_outage(hass: HomeAssistant, hass_storage) -> None:
    """
    Ein Lauf aus einer älteren Ablage kennt den auslösenden Sensor nicht: dann gibt es keine Nachsicht, auch nicht für den Sensor, der wirklich
    ausgelöst hat. Sonst meldete ein Funkabriss "wieder in Ordnung".
    """
    pushes = async_mock_service(hass, "notify", "tablet")
    hass.states.async_set(HUM, "unavailable")
    await set_temp(hass, "9")
    key = f"{MONITOR_STORE_KEY}.mon"  # Lauf einer älteren Version: ohne "entity"
    hass_storage[key] = {"version": 1, "minor_version": 1, "key": key,
                         "data": {"m1": {"since": "2026-12-01T10:00:00+00:00", "last": "2026-12-01T10:00:00+00:00"}}}
    for sensor in (FRONT_DOOR, WINDOW, MOTION):
        hass.states.async_set(sensor, "off")
    rule = _rule(_value(), _value(HUM, limit=70), op="or", hold=0, out=[], ok=[{"type": "notify", "targets": ["notify.tablet"]}])
    entry = MockConfigEntry(domain=DOMAIN, entry_id="mon", title="Haus", data={"name": "Haus"}, options=options(monitors=[rule], monitor_enabled=True))
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await settle(hass)
    await set_temp(hass, "unavailable")
    assert pushes == []


# ----- Anlage, Modus, Bedingungen -----


async def test_runs_with_disarmed_system_and_never_triggers_alarm(hass: HomeAssistant) -> None:
    _entry, pushes = await _setup(hass, [_rule(_value(), hold=0)])
    assert state(hass) == AlarmControlPanelState.DISARMED
    await set_temp(hass, "12")
    assert len(pushes) == 1
    assert state(hass) == AlarmControlPanelState.DISARMED


async def test_off_by_default_and_when_switched_off(hass: HomeAssistant) -> None:
    """Standard ist aus: nichts läuft, auch wenn Regeln gespeichert sind; die Regeln bleiben erhalten."""
    entry, pushes = await _setup(hass, [_rule(_value(), hold=0)], enabled=False)
    await set_temp(hass, "12")
    assert pushes == []
    assert entry.options["monitors"][0]["name"] == "Kühlschrank"
    assert entry.runtime_data.controller.monitor_enabled is False


async def test_default_of_option_is_off(hass: HomeAssistant) -> None:
    entry = await setup_alarm(hass)
    assert "monitor_enabled" not in entry.options or entry.options["monitor_enabled"] is False
    assert entry.runtime_data.controller.monitor_enabled is False


async def test_disabled_rule_does_not_run(hass: HomeAssistant) -> None:
    _entry, pushes = await _setup(hass, [_rule(_value(), hold=0, enabled=False)])
    await set_temp(hass, "12")
    assert pushes == []


async def test_condition_with_armed_mode(hass: HomeAssistant) -> None:
    """"Nur wenn die Anlage abwesend scharf ist": im Modus Zuhause gilt die Regel nicht, beim Scharfschalten abwesend sofort."""
    _entry, pushes = await _setup(hass, [_rule(_value(), {"kind": "armed", "modes": ["away"]}, hold=0)], exit_delay_away=0)
    await set_temp(hass, "12")
    assert pushes == []
    await call(hass, "alarm_arm_away")
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.ARMED_AWAY
    assert len(pushes) == 1
    await call(hass, "alarm_disarm")
    await settle(hass)
    assert len(pushes) == 2  # Bedingung gilt nicht mehr: "wieder in Ordnung"


# ----- Schritte -----


async def test_custom_text_placeholders(hass: HomeAssistant) -> None:
    step = {"type": "notify", "title": "{rule} / {name}", "message": "{sensor}: {value} {unit}, Grenze {limit}, seit {since}. {unknown}"}
    _entry, pushes = await _setup(hass, [_rule(_value(op="outside", limit=2, upper=8), hold=0, out=[step])])
    await set_temp(hass, "9.25")
    assert pushes[0].data["title"] == "Kühlschrank / Haus"
    message = pushes[0].data["message"]
    assert message.startswith("Kühlschrank Temperatur: 9.25 °C, Grenze 2–8, seit ")
    assert message.endswith("{unknown}")


async def test_own_recipients_and_urgency(hass: HomeAssistant) -> None:
    other = async_mock_service(hass, "notify", "anna")
    step = {"type": "notify", "critical": True, "volume": 0.5, "targets": ["notify.anna"]}
    _entry, pushes = await _setup(hass, [_rule(_value(), hold=0, out=[step])])
    await set_temp(hass, "12")
    assert pushes == [] and len(other) == 1
    data = other[0].data["data"]
    assert data["push"]["interruption-level"] == "critical" and data["push"]["sound"]["volume"] == 0.5
    assert data["group"] == "alarmageddon_monitor"


async def test_device_step_and_wait(hass: HomeAssistant, freezer) -> None:
    switch = async_mock_service(hass, "switch", "turn_on")
    out = [{"type": "action", "action": "switch.turn_on", "target": [SWITCH]}, {"type": "wait", "seconds": 60}, PUSH]
    _entry, pushes = await _setup(hass, [_rule(_value(), hold=0, out=out)])
    await set_temp(hass, "12")
    assert len(switch) == 1 and switch[0].data["entity_id"] == [SWITCH]
    assert pushes == []
    await tick(hass, freezer, 61)
    assert len(pushes) == 1


async def test_recovery_cancels_the_rest_of_the_out_flow(hass: HomeAssistant, freezer) -> None:
    """Ist der Wert zurück, bevor das Warten im ersten Ablauf um ist, kommt dessen Meldung nicht mehr: nur "wieder in Ordnung"."""
    out = [{"type": "wait", "seconds": 600}, {"type": "notify", "message": "zu warm"}]
    _entry, pushes = await _setup(hass, [_rule(_value(), hold=0, out=out)])
    await set_temp(hass, "12")
    await tick(hass, freezer, 100)
    await set_temp(hass, "5")
    await tick(hass, freezer, 1000)
    assert [p.data["title"] for p in pushes] == ["✅ Kühlschrank"]


async def test_failing_step_does_not_stop_the_others(hass: HomeAssistant) -> None:
    async def broken(_call: ServiceCall) -> None:
        raise RuntimeError("kaputt")

    hass.services.async_register("broken", "now", broken)
    out = [{"type": "action", "action": "broken.now", "target": []}, PUSH]
    _entry, pushes = await _setup(hass, [_rule(_value(), hold=0, out=out)])
    await set_temp(hass, "12")
    assert len(pushes) == 1


async def test_hanging_device_does_not_hold_back_the_next_step(hass: HomeAssistant, monkeypatch) -> None:
    """Sicherheitsregel (tests/test_action_hang.py): ein Gerät, das nicht antwortet, hält nach SERVICE_TIMEOUT nichts mehr auf."""
    monkeypatch.setattr(monitor_module, "SERVICE_TIMEOUT", 0.2)

    async def hang(_call: ServiceCall) -> None:
        await asyncio.Event().wait()

    hass.services.async_register("hang", "now", hang)
    out = [{"type": "action", "action": "hang.now", "target": ["switch.haengt"]}, PUSH]
    _entry, pushes = await _setup(hass, [_rule(_value(), hold=0, out=out)])
    await set_temp(hass, "12")
    assert pushes == []
    await asyncio.sleep(0.4)
    await settle(hass)
    assert len(pushes) == 1


async def test_hanging_device_in_one_rule_does_not_hold_back_another(hass: HomeAssistant, monkeypatch) -> None:
    monkeypatch.setattr(monitor_module, "SERVICE_TIMEOUT", 5)

    async def hang(_call: ServiceCall) -> None:
        await asyncio.Event().wait()

    hass.services.async_register("hang", "now", hang)
    hang_rule = _rule(_value(), hold=0, out=[{"type": "action", "action": "hang.now", "target": []}], name="Hängt", rid="a")
    _entry, pushes = await _setup(hass, [hang_rule, _rule(_value(), hold=0, name="Zweite", rid="b")])
    await set_temp(hass, "12")
    assert [p.data["title"] for p in pushes] == ["⚠️ Zweite"]


# ----- Erinnerung -----


async def test_reminder_repeats_only_push_steps(hass: HomeAssistant, freezer) -> None:
    switch = async_mock_service(hass, "switch", "turn_on")
    out = [{"type": "action", "action": "switch.turn_on", "target": [SWITCH]}, PUSH]
    _entry, pushes = await _setup(hass, [_rule(_value(), hold=0, remind=2, out=out)])
    await set_temp(hass, "12")
    assert len(pushes) == 1
    await tick(hass, freezer, 2 * 3600 + 5)
    assert len(pushes) == 2 and pushes[1].data["message"].startswith("Still the case: ")
    await tick(hass, freezer, 2 * 3600)
    assert len(pushes) == 3
    assert len(switch) == 1  # das Gerät wird nicht erneut geschaltet
    await set_temp(hass, "5")
    await tick(hass, freezer, 10 * 3600)
    assert len(pushes) == 4  # nur noch "wieder in Ordnung", keine Erinnerung mehr


async def test_reminder_interval_is_in_minutes(hass: HomeAssistant, freezer) -> None:
    """Seit 2.7.0 steht der Abstand in Minuten ("remind_min"); er gilt auch unter einer Stunde und über Tage."""
    _entry, pushes = await _setup(hass, [{**_rule(_value(), hold=0), "remind_min": 15}])
    await set_temp(hass, "12")
    assert len(pushes) == 1
    await tick(hass, freezer, 14 * 60)
    assert len(pushes) == 1  # noch nicht
    await tick(hass, freezer, 2 * 60)
    assert len(pushes) == 2 and pushes[1].data["message"].startswith("Still the case: ")
    await tick(hass, freezer, 15 * 60)
    assert len(pushes) == 3


async def test_reminder_in_hours_from_older_rules_still_works(hass: HomeAssistant) -> None:
    from custom_components.alarmageddon.monitor import remind_minutes

    assert remind_minutes({"remind": 2}) == 120
    assert remind_minutes({"remind_min": 45, "remind": 2}) == 45  # die Angabe in Minuten hat Vorrang
    assert remind_minutes({"remind": 0}) == 0 and remind_minutes({}) == 0
    assert remind_minutes({"remind_min": "x"}) == 0 and remind_minutes({"remind_min": None, "remind": None}) == 0  # beschädigt: keine Erinnerung
    assert remind_minutes({"remind_min": 10**9}) == 7 * 24 * 60


async def test_saving_folds_the_old_hours_into_minutes(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await setup_alarm(hass)
    hass.states.async_set(TEMP, "5", {"unit_of_measurement": "°C"})
    client = await hass_ws_client(hass)
    reply = await _ws(client, **_save(entry, [_rule(_value(), remind=3), {**_rule(_value(), name="Zwei", rid="m2", remind=5), "remind_min": 90}]))
    assert reply["success"], reply
    await hass.async_block_till_done()
    first, second = entry.options["monitors"]
    assert first["remind_min"] == 180 and "remind" not in first
    assert second["remind_min"] == 90 and "remind" not in second  # Minuten haben Vorrang


# ----- Neustart und Neuladen -----


async def test_reload_does_not_report_a_running_rule_again(hass: HomeAssistant) -> None:
    entry, pushes = await _setup(hass, [_rule(_value(), hold=0)])
    await set_temp(hass, "12")
    assert len(pushes) == 1
    await hass.config_entries.async_reload(entry.entry_id)
    await settle(hass)
    assert len(pushes) == 1
    await set_temp(hass, "5")
    assert len(pushes) == 2  # und die Rückkehr kommt trotzdem


async def test_restart_keeps_state_in_the_store(hass: HomeAssistant, hass_storage, freezer) -> None:
    entry, pushes = await _setup(hass, [_rule(_value(), hold=0)])
    await set_temp(hass, "12")
    await tick(hass, freezer, 5)  # die Ablage schreibt verzögert
    saved = hass_storage[f"{MONITOR_STORE_KEY}.{entry.entry_id}"]["data"]
    assert set(saved) == {"m1"} and saved["m1"]["entity"] == TEMP
    # Neustart von Home Assistant: der Arbeitsspeicher ist leer, die Ablage bleibt
    hass.data[DATA_MONITOR].pop(entry.entry_id)
    await hass.config_entries.async_reload(entry.entry_id)
    await settle(hass)
    assert len(pushes) == 1
    # Zwischenzeitlich wieder in Ordnung (während HA aus war): "wieder in Ordnung" kommt nach dem Start. HA ist dabei wirklich aus: die
    # Anlage ist entladen, niemand hört dem Sensor zu (mit laufender Anlage käme die Meldung sofort, und die Ablage wäre noch die alte)
    assert await hass.config_entries.async_unload(entry.entry_id)
    await settle(hass)
    hass.data[DATA_MONITOR].pop(entry.entry_id, None)
    hass.states.async_set(TEMP, "5", {"friendly_name": "Kühlschrank Temperatur", "unit_of_measurement": "°C"})
    assert len(pushes) == 1
    assert await hass.config_entries.async_setup(entry.entry_id)
    await settle(hass)
    assert len(pushes) == 2 and pushes[1].data["title"].startswith("✅")


async def test_reload_right_after_the_recovery_reports_it_once(hass: HomeAssistant, freezer) -> None:
    """
    Neuladen innert einer Sekunde nach "wieder in Ordnung" (jedes Speichern im Panel): die Ablage nennt die Regel noch als laufend, gelesen wird
    sie aber nur nach einem Neustart (Review 2026-12-14, SIDE-3; bis 2.17.x kam die Rückkehr ein zweites Mal).
    """
    entry, pushes = await _setup(hass, [_rule(_value(), hold=0)])
    await set_temp(hass, "12")
    await tick(hass, freezer, 5)  # laufend, Ablage geschrieben
    await set_temp(hass, "5")
    assert len(pushes) == 2
    await hass.config_entries.async_reload(entry.entry_id)
    await settle(hass)
    assert len(pushes) == 2


async def test_a_failed_first_start_still_reads_the_store_later(hass: HomeAssistant, hass_storage, monkeypatch) -> None:
    """Scheitert das Lesen der Ablage, liest ein späteres Neuladen sie noch: der Vermerk "gelesen" steht erst nach gelungenem Lesen."""
    entry, pushes = await _setup(hass, [_rule(_value(), hold=0)])
    key = f"{MONITOR_STORE_KEY}.{entry.entry_id}"
    since = dt_util.utcnow().isoformat()
    assert await hass.config_entries.async_unload(entry.entry_id)
    hass.data[DATA_MONITOR].pop(entry.entry_id, None)  # wie ein Neustart
    hass_storage[key] = {"version": 1, "key": key, "data": {"m1": {"since": since, "last": since, "entity": TEMP}}}
    real = monitor_module._store

    class Broken:
        async def async_load(self) -> None:
            raise OSError("kaputt")

    monkeypatch.setattr(monitor_module, "_store", lambda *_a: Broken())
    assert await hass.config_entries.async_setup(entry.entry_id)
    await settle(hass)
    assert entry.entry_id not in hass.data[DATA_MONITOR]
    monkeypatch.setattr(monitor_module, "_store", real)
    await hass.config_entries.async_reload(entry.entry_id)
    await settle(hass)
    # Die Ablage ist gelesen: die Regel lief vor dem Neustart, der Wert ist wieder in Ordnung
    assert len(pushes) == 1 and pushes[0].data["title"].startswith("✅")


async def test_a_damaged_rule_never_runs_on_its_other_conditions(hass: HomeAssistant) -> None:
    """
    Review 2026-12-14, SIDE-5: ein ungültiges Zeitfenster (am Schema vorbei) macht die Regel "beschädigt, läuft nicht" (Selbsttest). Bis 2.17.x war
    der Zuhörer des Sensors davor schon angemeldet und meldete trotzdem.
    """
    entry, pushes = await _setup(hass, [_rule(_value(), {"kind": "time", "from": "25:00", "to": "26:00", "days": []}, op="or", hold=0)])
    assert entry.runtime_data.monitor.damaged == ["m1"]
    await set_temp(hass, "12")
    assert not pushes


async def test_deleted_rule_is_forgotten(hass: HomeAssistant) -> None:
    entry, pushes = await _setup(hass, [_rule(_value(), hold=0)])
    await set_temp(hass, "12")
    hass.config_entries.async_update_entry(entry, options={**entry.options, "monitors": []})
    await hass.async_block_till_done()
    await settle(hass)
    assert hass.data[DATA_MONITOR][entry.entry_id] == {}
    await set_temp(hass, "5")
    assert len(pushes) == 1


# ----- Befehle -----


async def _ws(client, **msg):
    await client.send_json({"id": next(_id), **msg})
    return await client.receive_json()


def _save(entry, monitors):
    return {"type": "alarmageddon/save_monitors", "entry_id": entry.entry_id, "monitors": monitors}


async def test_save_monitors_roundtrip_and_data(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await setup_alarm(hass)
    hass.states.async_set(TEMP, "5", {"unit_of_measurement": "°C"})
    client = await hass_ws_client(hass)
    reply = await _ws(client, **_save(entry, [_rule(_value())]))
    assert reply["success"] and reply["result"]["ok"]
    await hass.async_block_till_done()
    system = (await _ws(client, type="alarmageddon/data"))["result"]["systems"][0]
    assert system["monitors"][0]["name"] == "Kühlschrank" and system["monitor_enabled"] is False
    # Standardwerte kommen vom Server (das Panel vergleicht damit)
    assert system["monitors"][0]["steps_ok"] == [{"type": "notify", "critical": False, "targets": []}]
    reply = await _ws(client, type="alarmageddon/save_system", entry_id=entry.entry_id, monitor_enabled=True)
    assert reply["success"]
    await hass.async_block_till_done()
    assert entry.runtime_data.controller.monitor_enabled is True


BAD_RULES = {
    "outside without upper": _rule(_value(op="outside", limit=2)),
    "outside upper below lower": _rule(_value(op="outside", limit=8, upper=2)),
    "upper with above": _rule(_value(upper=9)),
    "binary sensor as measured value": _rule(_value(DOOR)),
    "unsupported device state": _rule(_is("light.lampe", "kaputt")),
    "no device condition": _rule({"kind": "time", "from": "08:00", "to": "20:00"}),
    "same time twice": _rule(_value(), {"kind": "time", "from": "08:00", "to": "08:00"}),
    "own entity": _rule(_value("sensor.alarmageddon_haus")),
    "siren step is not allowed": _rule(_value(), out=[{"type": "sound", "players": ["media_player.a"], "sound": "alarm_siren"}]),
    "acknowledge step is not allowed": _rule(_value(), out=[{"type": "acknowledge"}]),
    "too many steps": _rule(_value(), out=[PUSH] * 11),
    "name too long": _rule(_value(), name="x" * 46),
    "negative hold": _rule(_value(), hold=-1),
    "not a number": _rule({"kind": "value", "entity_id": TEMP, "op": "above", "limit": "nan"}),
    "colour not offered": {**_rule(_value()), "color": "#123456"},
    "reminder too long": _rule(_value(), remind=100),
    "reminder minutes too long": {**_rule(_value()), "remind_min": 7 * 24 * 60 + 1},
    "reminder minutes negative": {**_rule(_value()), "remind_min": -1},
    "notify target not a service": _rule(_value(), out=[{"type": "notify", "targets": ["light.lampe"]}]),
    # Review 2026-12-14 (PVIEW-8): eine Regel schaltet nie eine Sirene, auch nicht als Gerät und nicht über homeassistant.turn_on
    "siren device step": _rule(_value(), out=[{"type": "action", "action": "siren.turn_on", "target": ["siren.flur"]}]),
    "siren as target of a generic service": _rule(_value(), ok=[{"type": "action", "action": "homeassistant.turn_on", "target": ["siren.flur"]}]),
    "siren in the data of a step": _rule(_value(), out=[{"type": "action", "action": "homeassistant.turn_on", "data": {"entity_id": "siren.flur"}}]),
}


@pytest.mark.parametrize("name", sorted(BAD_RULES))
async def test_save_monitors_rejects_invalid(hass: HomeAssistant, hass_ws_client, name: str) -> None:
    from homeassistant.helpers import entity_registry as er

    entry = await setup_alarm(hass)
    hass.states.async_set(TEMP, "5")
    # Eine Entität von Alarmageddon selbst, die als Sensor erscheint
    er.async_get(hass).async_get_or_create("sensor", "alarmageddon", "eigene", suggested_object_id="alarmageddon_haus")
    hass.states.async_set("sensor.alarmageddon_haus", "5")
    client = await hass_ws_client(hass)
    reply = await _ws(client, **_save(entry, [BAD_RULES[name]]))
    assert reply["success"] is False, reply
    assert "monitors" not in entry.options


@pytest.mark.parametrize("name", ["outside without upper", "outside upper below lower"])
async def test_the_limits_of_outside_are_checked_without_the_margin(hass: HomeAssistant, name: str) -> None:
    """`check_margin` lehnt solche Grenzen beim Speichern auch ab, ein Backup prüft aber nur `check_monitors`."""
    hass.states.async_set(TEMP, "5")
    with pytest.raises(vol.Invalid, match="a lower and a higher limit"):
        check_monitors(hass, MONITORS([BAD_RULES[name]]))


async def test_rule_colour_is_saved_and_part_of_the_backup(hass: HomeAssistant, hass_ws_client) -> None:
    from custom_components.alarmageddon import backup
    from custom_components.alarmageddon.const import MONITOR_COLORS

    assert len(MONITOR_COLORS) == 10
    entry = await setup_alarm(hass)
    client = await hass_ws_client(hass)
    reply = await _ws(client, **_save(entry, [{**_rule(_value()), "color": MONITOR_COLORS[3]}, _rule(_value(), name="Ohne", rid="m2")]))
    assert reply["success"]
    await hass.async_block_till_done()
    assert entry.options["monitors"][0]["color"] == MONITOR_COLORS[3] and "color" not in entry.options["monitors"][1]
    data = await backup.async_export(hass, "1.50.0")
    assert backup.validate(data, hass)["systems"][0]["options"]["monitors"][0]["color"] == MONITOR_COLORS[3]


async def test_save_monitors_rejects_duplicates_and_too_many(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await setup_alarm(hass)
    client = await hass_ws_client(hass)
    assert (await _ws(client, **_save(entry, [_rule(_value()), _rule(_value(), rid="m2")])))["success"] is False  # gleicher Name
    assert (await _ws(client, **_save(entry, [_rule(_value()), _rule(_value(), name="Anders")])))["success"] is False  # gleiche Kennung
    many = [_rule(_value(), name=f"R{i}", rid=f"m{i}") for i in range(21)]
    assert (await _ws(client, **_save(entry, many)))["success"] is False


async def test_monitor_entities_lists_values_and_devices(hass: HomeAssistant, hass_ws_client) -> None:
    await setup_alarm(hass)
    hass.states.async_set(TEMP, "5", {"unit_of_measurement": "°C", "device_class": "temperature", "friendly_name": "Kühlschrank"})
    hass.states.async_set("sensor.text", "hallo")  # Text: kein Messwert
    hass.states.async_set(DOOR, "off", {"device_class": "door"})
    client = await hass_ws_client(hass)
    rows = {e["entity_id"]: e for e in (await _ws(client, type="alarmageddon/monitor_entities"))["result"]["entities"]}
    assert rows[TEMP]["kind"] == "value" and rows[TEMP]["unit"] == "°C" and rows[TEMP]["device_class"] == "temperature"
    assert rows[DOOR]["kind"] == "state" and rows[DOOR]["states"] == ["on", "off"]
    assert "sensor.text" not in rows


# ----- Messwert-Sensoren in der Liste -----


async def test_monitor_sensors_are_listed_but_never_seen_by_the_alarm(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await setup_alarm(hass)
    hass.states.async_set(TEMP, "5", {"unit_of_measurement": "°C", "device_class": "temperature"})
    client = await hass_ws_client(hass)
    zones = {"type": "alarmageddon/save_zones", "entry_id": entry.entry_id, "zones": {"home": [], "away": [], "night": []}, "entry_sensors": []}
    reply = await _ws(client, **zones, monitor_sensors=[TEMP])
    assert reply["success"]
    await hass.async_block_till_done()
    data = (await _ws(client, type="alarmageddon/data"))["result"]
    assert data["systems"][0]["monitor_sensors"] == [TEMP]
    assert data["sensors"][TEMP]["kind"] == "value" and data["sensors"][TEMP]["unit"] == "°C"
    ctl = entry.runtime_data.controller
    assert TEMP not in ctl.all_sensors() and TEMP not in ctl.always_sensors()
    # Nur mit eingeschalteter Überwachung zählt der Sensor für die Wartung
    assert ctl.monitor_sensors() == set()
    await _ws(client, type="alarmageddon/save_system", entry_id=entry.entry_id, monitor_enabled=True)
    await hass.async_block_till_done()
    assert entry.runtime_data.controller.monitor_sensors() == {TEMP}


@pytest.mark.parametrize("bad", [DOOR, "light.lampe", "switch.x"])
async def test_monitor_sensors_reject_other_domains(hass: HomeAssistant, hass_ws_client, bad: str) -> None:
    entry = await setup_alarm(hass)
    client = await hass_ws_client(hass)
    zones = {"type": "alarmageddon/save_zones", "entry_id": entry.entry_id, "zones": {"home": [], "away": [], "night": []}, "entry_sensors": []}
    assert (await _ws(client, **zones, monitor_sensors=[bad]))["success"] is False


async def test_binary_only_lists_stay_binary(hass: HomeAssistant, hass_ws_client) -> None:
    """Die Zonen und die Liste "sensors" nehmen weiterhin nur binary_sensor: ein Messwert gehört nie in den Alarm."""
    entry = await setup_alarm(hass)
    client = await hass_ws_client(hass)
    base = {"type": "alarmageddon/save_zones", "entry_id": entry.entry_id, "entry_sensors": []}
    assert (await _ws(client, **base, zones={"home": [TEMP], "away": [], "night": []}))["success"] is False
    assert (await _ws(client, **base, zones={"home": [], "away": [], "night": []}, sensors=[TEMP]))["success"] is False


# ----- Sicherung -----


async def test_backup_carries_monitors_and_validates_them(hass: HomeAssistant, hass_ws_client) -> None:
    from custom_components.alarmageddon import backup

    entry, _pushes = await _setup(hass, [_rule(_value(), remind=3)], monitor_sensors=[TEMP])
    data = await backup.async_export(hass, "1.48.0")
    options = data["systems"][0]["options"]
    assert options["monitors"][0]["remind"] == 3 and options["monitor_enabled"] is True and options["monitor_sensors"] == [TEMP]
    assert backup.validate(data, hass)["systems"][0]["options"]["monitors"][0]["name"] == "Kühlschrank"
    broken = {**data, "systems": [{"title": "Haus", "options": {**options, "monitors": [BAD_RULES["siren step is not allowed"]]}}]}
    with pytest.raises(vol.Invalid):
        backup.validate(broken, hass)
    # Der Aufbau stimmt, nur Home Assistant kann sagen, dass ein Ja/Nein-Sensor kein Messwert ist: auch das prüft die Sicherung
    broken = {**data, "systems": [{"title": "Haus", "options": {**options, "monitors": [BAD_RULES["binary sensor as measured value"]]}}]}
    with pytest.raises(vol.Invalid):
        backup.validate(broken, hass)
    broken = {**data, "systems": [{"title": "Haus", "options": {**options, "monitor_sensors": [DOOR]}}]}
    with pytest.raises(vol.Invalid):
        backup.validate(broken, hass)


async def test_older_rule_with_a_siren_step_never_switches_the_siren(hass: HomeAssistant, freezer) -> None:
    """
    PVIEW-8: eine Regel aus der Zeit vor der Sperre (oder aus einem Backup) mit einem Schritt, der eine Sirene schaltet: der Schritt läuft nie,
    die übrigen Schritte laufen weiter. Das Backup bleibt gültig.
    """
    from custom_components.alarmageddon import backup

    sirens = async_mock_service(hass, "siren", "turn_on")
    generic = async_mock_service(hass, "homeassistant", "turn_on")
    steps = [{"type": "action", "action": "siren.turn_on", "target": ["siren.flur"]},
             {"type": "action", "action": "homeassistant.turn_on", "target": ["siren.flur"]}, PUSH]
    entry, pushes = await _setup(hass, [_rule(_value(), hold=0, out=steps)])
    await set_temp(hass, "12")
    await settle(hass)
    assert sirens == [] and generic == [] and len(pushes) == 1
    data = await backup.async_export(hass, "2.17.4")
    assert backup.validate(data, hass)["systems"][0]["options"]["monitors"][0]["steps_out"][0]["action"] == "siren.turn_on"


async def test_saved_rule_with_a_siren_step_can_be_saved_again_but_no_new_siren_step(hass: HomeAssistant, hass_ws_client) -> None:
    """PVIEW-8: eine gespeicherte Regel mit Sirene lässt sich unverändert wieder speichern; ein neuer oder geänderter Schritt mit Sirene nicht."""
    siren = {"type": "action", "action": "siren.turn_on", "target": ["siren.flur"], "data": {}}
    entry, _pushes = await _setup(hass, [_rule(_value(), out=[siren, PUSH])])
    client = await hass_ws_client(hass)
    assert (await _ws(client, **_save(entry, [_rule(_value(), out=[siren, PUSH])])))["success"] is True
    changed = {**siren, "target": ["siren.keller"]}
    assert (await _ws(client, **_save(entry, [_rule(_value(), out=[changed, PUSH])])))["success"] is False
    other = _rule(_value(), rid="m2", name="Keller", out=[siren])
    assert (await _ws(client, **_save(entry, [_rule(_value(), out=[siren, PUSH]), other])))["success"] is False
    assert (await _ws(client, **_save(entry, [_rule(_value(), out=[siren, PUSH], ok=[siren])])))["success"] is False


async def test_an_older_rule_with_too_wide_a_margin_ends_when_the_value_jumps_over_the_middle(hass: HomeAssistant) -> None:
    """2.40.0 (Review LOG-09): 18 bis 24 Grad mit Rückkehr-Spanne 5: bis 2.39.x blieb die Regel nach dem ersten Auslösen für immer aktiv."""
    _entry, pushes = await _setup(hass, [_rule(_value(op="outside", limit=18, upper=24), hold=0, margin=5)], start="21")
    await set_temp(hass, "25")
    assert len(pushes) == 1
    await set_temp(hass, "23")  # im erlaubten Bereich, aber noch nah an der Grenze: die Regel flattert nicht
    assert len(pushes) == 1
    await set_temp(hass, "21.06")  # die Mitte selbst (21) kommt nie vor
    assert len(pushes) == 2 and pushes[1].data["title"].startswith("✅")


async def test_a_new_margin_wider_than_half_the_range_is_rejected_but_an_older_rule_stays_savable(hass: HomeAssistant, hass_ws_client) -> None:
    """2.40.0 (Review LOG-09): wie beim Schritt mit Sirene: Neues und Geändertes abgelehnt, die unveränderte ältere Regel hält die Seite nie auf."""
    from custom_components.alarmageddon import backup

    def rule(limit: float = 18, upper: float = 24, margin: float = 5, **more) -> dict:
        return _rule(_value(op="outside", limit=limit, upper=upper), margin=margin, **more)

    entry, _pushes = await _setup(hass, [rule()], start="21")
    client = await hass_ws_client(hass)

    async def saves(*monitors: dict) -> bool:
        reply = await _ws(client, **_save(entry, list(monitors)))
        assert reply["success"] or (reply["error"]["code"] == "invalid_monitors" and "margin" in reply["error"]["message"]), reply
        return reply["success"]

    fine = rule(margin=3, rid="m2", name="Keller")  # genau die halbe Breite geht noch
    assert await saves(rule(), fine)
    assert await saves(rule(name="Anderer Name", enabled=False, hold=60), fine)  # nur die Spanne zählt: umbenennen und ausschalten geht
    assert not await saves(rule(margin=4), fine)  # geändert, aber immer noch zu gross
    assert not await saves(rule(limit=19), fine)
    assert not await saves(rule(), rule(margin=3.01, rid="m2", name="Keller"))
    assert not await saves(rule(), fine, rule(rid="m3", name="Bad"))
    inner = _rule(_value(limit=30), {"op": "or", "items": [_value(op="outside", limit=1, upper=2)]}, margin=1, rid="m3", name="Bad")
    assert not await saves(rule(), fine, inner)  # auch in einer Gruppe
    assert await saves(rule(limit=0.1, upper=0.7, margin=0.3))  # halbe Breite trotz Rundung der Kommazahlen
    # Ein Backup mit einer älteren Regel bleibt gültig
    data = await backup.async_export(hass, "2.39.0")
    data["systems"][0]["options"]["monitors"] = [rule()]
    assert backup.validate(data, hass)["systems"][0]["options"]["monitors"][0]["margin"] == 5


# ----- Test eines Schritts (1.57.0: Knopf "Test" an jedem Schritt einer Regel) -----


async def _test_step(hass: HomeAssistant, hass_ws_client, entry, step: dict, kind: str = "out", **extra) -> dict:
    client = await hass_ws_client(hass)
    await client.send_json({"id": 1, "type": "alarmageddon/test_monitor_step", "entry_id": entry.entry_id, "kind": kind, "step": step, **extra})
    return await client.receive_json()


async def test_step_test_sends_marked_push_with_live_values(hass: HomeAssistant, hass_ws_client) -> None:
    entry, pushes = await _setup(hass, [_rule(_value(), hold=0, out=[])], start="12")
    reply = await _test_step(hass, hass_ws_client, entry, {"type": "notify", "message": "{sensor}: {value} {unit}"}, rule_id="m1")
    assert reply["success"] is True
    assert len(pushes) == 1
    assert pushes[0].data["title"].startswith("🧪 Test: ")
    assert pushes[0].data["message"] == "Kühlschrank Temperatur: 12 °C"


async def test_step_test_of_unsaved_rule_uses_its_name(hass: HomeAssistant, hass_ws_client) -> None:
    entry, pushes = await _setup(hass, [])
    reply = await _test_step(hass, hass_ws_client, entry, {"type": "notify", "message": "{rule}"}, kind="ok", rule_name="Neue Regel")
    assert reply["success"] is True and pushes[0].data["message"] == "Neue Regel"


async def test_step_test_switches_the_device(hass: HomeAssistant, hass_ws_client) -> None:
    switch = async_mock_service(hass, "switch", "turn_on")
    entry, _pushes = await _setup(hass, [])
    reply = await _test_step(hass, hass_ws_client, entry, {"type": "action", "action": "switch.turn_on", "target": [SWITCH]})
    assert reply["success"] is True and len(switch) == 1 and switch[0].data["entity_id"] == [SWITCH]


@pytest.mark.parametrize("step", [
    {"type": "action", "action": "siren.turn_on", "target": ["siren.flur"]},
    {"type": "action", "action": "homeassistant.turn_on", "target": ["siren.flur"]},
])
async def test_step_test_never_switches_a_siren(hass: HomeAssistant, hass_ws_client, step: dict) -> None:
    """PVIEW-8: auch der Test-Knopf eines Schritts schaltet nie eine Sirene."""
    sirens = async_mock_service(hass, "siren", "turn_on")
    generic = async_mock_service(hass, "homeassistant", "turn_on")
    entry, _pushes = await _setup(hass, [])
    reply = await _test_step(hass, hass_ws_client, entry, step)
    assert reply["success"] is False and sirens == [] and generic == []


async def test_step_test_never_triggers_the_alarm(hass: HomeAssistant, hass_ws_client) -> None:
    entry, _pushes = await _setup(hass, [])
    await _test_step(hass, hass_ws_client, entry, {"type": "notify"})
    assert state(hass) == AlarmControlPanelState.DISARMED


async def test_step_test_of_wait_has_nothing_to_test(hass: HomeAssistant, hass_ws_client) -> None:
    entry, pushes = await _setup(hass, [])
    reply = await _test_step(hass, hass_ws_client, entry, {"type": "wait", "seconds": 60})
    assert reply["success"] is False and reply["error"]["code"] == "nothing_to_test" and pushes == []


async def test_step_test_reports_a_failing_device(hass: HomeAssistant, hass_ws_client) -> None:
    async def broken(_call: ServiceCall) -> None:
        raise RuntimeError("kaputt")

    hass.services.async_register("broken", "now", broken)
    entry, _pushes = await _setup(hass, [])
    reply = await _test_step(hass, hass_ws_client, entry, {"type": "action", "action": "broken.now", "target": []})
    # Nie der Text der Ausnahme (Review 2026-12-14, WS-10): er kann eine URL des Nutzers enthalten; nur die Art
    assert reply["success"] is False and reply["error"]["code"] == "failed" and reply["error"]["message"] == "RuntimeError"


async def test_step_test_of_a_hanging_device_answers_after_the_timeout(hass: HomeAssistant, hass_ws_client, monkeypatch) -> None:
    """Sicherheitsregel (tests/test_action_hang.py): ein Gerät, das nicht antwortet, hält den Test nur SERVICE_TIMEOUT lang auf."""
    monkeypatch.setattr(monitor_module, "SERVICE_TIMEOUT", 0.2)

    async def hang(_call: ServiceCall) -> None:
        await asyncio.Event().wait()

    hass.services.async_register("hang", "now", hang)
    entry, _pushes = await _setup(hass, [])
    reply = await asyncio.wait_for(_test_step(hass, hass_ws_client, entry, {"type": "action", "action": "hang.now", "target": ["switch.haengt"]}), 5)
    assert reply["success"] is False and reply["error"]["code"] == "failed"


# ----- Beschädigte Regeln (Review 2026-12-14, SIDE-2) -----


async def test_a_damaged_rule_never_stops_the_other_rules_from_starting(hass: HomeAssistant) -> None:
    """
    Eine beschädigte Regel (Optionen am Schema vorbei: Sensor fehlt) läuft nicht und steht im Selbsttest; die übrigen Regeln laufen beim Start an.
    Bis 2.17.2 brach ihr Fehler beim ersten Bewerten den ganzen Start ab: eine Regel, deren Bedingung schon galt, löste erst beim nächsten Wechsel aus.
    """
    damaged = _rule({"kind": "value", "op": "above", "limit": 1}, rid="m0", name="Kaputt", hold=0)
    entry, _pushes = await _setup(hass, [damaged, _rule(_value(), hold=0)], start="9")
    engine = entry.runtime_data.monitor
    assert engine.damaged == ["m0"]
    assert "m1" in engine._active  # die Bedingung galt schon beim Start: ausgelöst ohne neuen Wechsel


async def test_a_rule_that_fails_when_evaluated_never_stops_the_others(hass: HomeAssistant) -> None:
    """Eine Regel, die erst beim Bewerten scheitert (Grenze fehlt), gilt als beschädigt; der Wechsel der Anlage bewertet die übrigen weiter."""
    damaged = _rule({"kind": "armed", "modes": ["away"]}, {"kind": "value", "entity_id": TEMP, "op": "above"}, rid="m0", name="Kaputt", hold=0)
    entry, pushes = await _setup(hass, [damaged, _rule(_value(), {"kind": "armed", "modes": ["away"]}, hold=0)], exit_delay_away=0, start="12")
    engine = entry.runtime_data.monitor
    assert engine.damaged == ["m0"] and pushes == []
    await call(hass, "alarm_arm_away")
    await settle(hass)
    assert state(hass) == AlarmControlPanelState.ARMED_AWAY
    assert "m1" in engine._active and len(pushes) == 1
