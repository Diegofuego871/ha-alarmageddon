"""
Verlauf zum Vergleich in der Karte eines Vorfalls der Überwachung (1.146.0, Wunsch des Nutzers 2026-12-05, Mockup vorfall-grafik-v1, Variante A).

Der Befehl `incident_history` liefert die Werte des Sensors eines Vorfalls für 1, 3, 24 Stunden oder 7 Tage bis zum Ende des Vorfalls (läuft er
noch: bis jetzt). Zusagen:

- kein allgemeiner Zugang zum Verlauf: der Sensor kommt aus dem gespeicherten Vorfall, nie vom Panel; nur Vorfälle mit Werten (Messwert),
- das Fenster endet am Ende des Vorfalls und reicht genau so weit zurück wie gewählt; Werte danach und davor kommen nicht mit,
- nur Zeiten und Zahlen; ohne Recorder oder ohne Werte eine leere Liste, nie ein Fehler.
"""

from __future__ import annotations

from datetime import timedelta

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
import pytest
from pytest_homeassistant_custom_component.components.recorder.common import async_wait_recording_done

from custom_components.alarmageddon import sensor_history
from custom_components.alarmageddon.sensor_history import INCIDENT_HOURS, async_incident_history, async_window_values

from .test_monitor import DOOR, TEMP, _is, _rule, _setup, _value


# Überschreiben die gleichnamigen Fixtures aus conftest: zuerst die Datenbank, dann hass (sonst lehnt der Recorder ab)
@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(recorder_db_url, enable_custom_integrations):
    yield


@pytest.fixture(autouse=True)
def skip_frontend(recorder_db_url, hass):
    hass.config.components.add("frontend")
    yield


async def _ask(client, mid: int, **msg) -> dict:
    await client.send_json({"id": mid, "type": "alarmageddon/incident_history", **msg})
    return await client.receive_json()


async def _story(hass: HomeAssistant, freezer, values: list[tuple[float, str]], rules: list[dict] | None = None):
    """Werte des Kühlschranks zu festen Minuten ab dem Beginn (vor fünf Stunden), jeder im Recorder festgehalten."""
    start = dt_util.utcnow().replace(second=0, microsecond=0) - timedelta(hours=5)
    freezer.move_to(start)
    entry, _pushes = await _setup(hass, rules or [_rule(_value(), hold=0)])
    await async_wait_recording_done(hass)
    for minutes, value in values:
        freezer.move_to(start + timedelta(minutes=minutes))
        hass.states.async_set(TEMP, value, {"unit_of_measurement": "°C"})
        await hass.async_block_till_done()
        await async_wait_recording_done(hass)
    return entry, start


async def test_the_window_ends_with_the_incident_and_reaches_back_as_chosen(recorder_mock, hass: HomeAssistant, hass_ws_client, freezer) -> None:
    """
    5 °C, nach 60 Minuten 6 °C, nach 130 Minuten 9,5 °C (Vorfall beginnt), nach 150 Minuten 11 °C, nach 185 Minuten 6 °C (Vorfall endet), nach 240
    Minuten 7 °C. "1 Std." zeigt die Stunde bis zum Ende des Vorfalls: 6 °C am Anfang (der Wert, der dort galt), 9,5 und 11 darin, 6 genau am Ende;
    der Wert danach (7 °C) fehlt.
    """
    client = await hass_ws_client(hass)
    entry, start = await _story(hass, freezer, [(60, "6"), (130, "9.5"), (150, "11"), (185, "6"), (240, "7")])
    (incident,) = entry.runtime_data.incidents.incidents
    assert incident["end"] is not None
    answer = await _ask(client, 1, entry_id=entry.entry_id, incident=incident["id"], hours=1)
    assert answer["success"], answer
    result = answer["result"]
    end = start + timedelta(minutes=185)
    assert result["hours"] == 1 and dt_util.parse_datetime(result["end"]) == end and dt_util.parse_datetime(result["start"]) == end - timedelta(hours=1)
    values = [v for _t, v in result["points"]]
    assert values == [6, 9.5, 11, 6], result["points"]
    assert all(end - timedelta(hours=1) <= dt_util.parse_datetime(t) <= end for t, _v in result["points"]), "nichts ausserhalb des Fensters"
    assert set(result) == {"hours", "start", "end", "points"}, "nur Zeiten und Zahlen"
    # "3 Std.": dieselbe Geschichte mit mehr Vorlauf (5 °C vom Anfang)
    wide = (await _ask(client, 2, entry_id=entry.entry_id, incident=incident["id"], hours=3))["result"]
    assert [v for _t, v in wide["points"]] == [5, 6, 9.5, 11, 6]


async def test_a_running_incident_reaches_until_now_with_the_current_value(recorder_mock, hass: HomeAssistant, hass_ws_client, freezer) -> None:
    client = await hass_ws_client(hass)
    entry, start = await _story(hass, freezer, [(60, "6"), (120, "9.5")])
    (incident,) = entry.runtime_data.incidents.incidents
    assert incident["end"] is None
    freezer.move_to(start + timedelta(minutes=200))
    result = (await _ask(client, 1, entry_id=entry.entry_id, incident=incident["id"], hours=3))["result"]
    assert dt_util.parse_datetime(result["end"]) == start + timedelta(minutes=200), "bis jetzt"
    assert [v for _t, v in result["points"]][-1] == 9.5 and dt_util.parse_datetime(result["points"][-1][0]) == start + timedelta(minutes=200), "die Linie endet mit dem aktuellen Wert bei jetzt"


async def test_only_incidents_with_values_of_this_system_are_answered(recorder_mock, hass: HomeAssistant, hass_ws_client, freezer) -> None:
    """Unbekannte Kennung, ein Vorfall eines Ja/Nein-Sensors, ein unzulässiger Zeitraum, eine Kennung eines beliebigen Sensors: nie ein Verlauf."""
    client = await hass_ws_client(hass)
    entry, _start = await _story(hass, freezer, [(60, "6")], rules=[_rule(_is(DOOR, "on"), hold=0, rid="m2", name="Tür")])
    hass.states.async_set(DOOR, "on")
    await hass.async_block_till_done()
    (incident,) = entry.runtime_data.incidents.incidents
    assert incident["kind"] == "state"
    for mid, msg in enumerate(({"incident": "gibt-es-nicht", "hours": 24}, {"incident": incident["id"], "hours": 24}, {"incident": TEMP, "hours": 24}), start=1):
        answer = await _ask(client, mid, entry_id=entry.entry_id, **msg)
        assert answer["success"] is False and answer["error"]["code"] == "not_found", answer
    for mid, hours in enumerate((2, 0, 720, "24", None), start=10):
        answer = await _ask(client, mid, entry_id=entry.entry_id, incident=incident["id"], hours=hours)
        assert answer["success"] is False and answer["error"]["code"] == "invalid_format", answer
    assert INCIDENT_HOURS == (1, 3, 24, 168)


async def test_the_sensor_comes_from_the_stored_incident_never_from_a_free_text(recorder_mock, hass: HomeAssistant, hass_ws_client, freezer) -> None:
    """Ein Vorfall (zum Beispiel aus einem Backup), dessen Sensor kein Messwert in fester Form ist, bekommt keinen Verlauf."""
    client = await hass_ws_client(hass)
    entry, _start = await _story(hass, freezer, [(60, "6"), (120, "9.5")])
    (incident,) = entry.runtime_data.incidents.incidents
    for mid, entity in enumerate(("binary_sensor.fenster_kueche", "switch.steckdose", "sensor.x; drop", "", "sensor.Kuehlschrank"), start=1):
        incident["entity_id"] = entity
        answer = await _ask(client, mid, entry_id=entry.entry_id, incident=incident["id"], hours=24)
        assert answer["success"] is False and answer["error"]["code"] == "not_found", (entity, answer)
    # Und nur ein Vorfall mit Werten: derselbe Messwert in einem Vorfall ohne Werte bekommt keinen Verlauf
    incident["entity_id"], incident["kind"] = TEMP, "state"
    answer = await _ask(client, 20, entry_id=entry.entry_id, incident=incident["id"], hours=24)
    assert answer["success"] is False and answer["error"]["code"] == "not_found", answer
    incident["kind"] = "value"
    assert (await _ask(client, 21, entry_id=entry.entry_id, incident=incident["id"], hours=24))["success"] is True


async def test_without_values_the_answer_is_empty_and_never_an_error(recorder_mock, hass: HomeAssistant, monkeypatch) -> None:
    """Der Recorder kennt den Sensor nicht, oder das Lesen scheitert: eine leere Liste (die Karte zeigt dann die Werte des Vorfalls)."""
    now = dt_util.utcnow()
    incident = {"id": "x", "entity_id": "sensor.gibt_es_nicht", "kind": "value", "start": (now - timedelta(hours=2)).isoformat(), "end": (now - timedelta(hours=1)).isoformat()}
    result = await async_incident_history(hass, incident, 24)
    assert result["points"] == [] and result["hours"] == 24

    async def broken(*_args, **_kwargs):
        raise RuntimeError("Recorder kaputt")

    monkeypatch.setattr(sensor_history, "_statistics", broken)
    monkeypatch.setattr(sensor_history, "async_states", broken)
    assert await async_window_values(hass, TEMP, now - timedelta(hours=1), now, 1) == []


async def test_without_a_recorder_the_answer_is_empty(hass: HomeAssistant) -> None:
    now = dt_util.utcnow()
    assert await async_window_values(hass, TEMP, now - timedelta(hours=1), now, 1) == []
