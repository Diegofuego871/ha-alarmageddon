"""Sensoransicht mit echtem Recorder: der Befehl des Panels liefert Ereignisse, Stundenwerte, Zustand der Anlage, Batterie und Empfang."""

from __future__ import annotations

from datetime import timedelta

from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.util import dt as dt_util
import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry
from pytest_homeassistant_custom_component.components.recorder.common import async_wait_recording_done

from custom_components.alarmageddon import sensor_history

from .conftest import MOTION, WINDOW, setup_alarm
from .test_alarm import call
from .test_maintenance import BAT_WINDOW, _device

SIGNAL_WINDOW = "sensor.fenster_kueche_rssi"


# Überschreiben die gleichnamigen Fixtures aus conftest: zuerst die Datenbank, dann hass (sonst lehnt der Recorder ab)
@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(recorder_db_url, enable_custom_integrations):
    yield


@pytest.fixture(autouse=True)
def skip_frontend(recorder_db_url, hass):
    hass.config.components.add("frontend")
    yield


async def _ask(client, mid: int, **msg) -> dict:
    await client.send_json({"id": mid, "type": "alarmageddon/sensor_history", **msg})
    return await client.receive_json()


async def test_state_history_from_recorder_event_log_and_recordings(recorder_mock, hass: HomeAssistant, hass_ws_client, freezer, monkeypatch) -> None:
    """
    Verlauf eines Fensters über einen Tag: zwei Öffnungen (eine bei scharfer Anlage, sie löst den Alarm aus) und ein Ausfall.
    Die Antwort nennt je Ereignis Dauer, Zustand der Anlage und den Alarm, dazu Stundenwerte und Kennzahlen.
    """
    client = await hass_ws_client(hass)  # vor dem Verstellen der Uhr anmelden: sonst gilt das Token noch nicht oder nicht mehr
    start = dt_util.utcnow().replace(minute=0, second=0, microsecond=0) - timedelta(hours=6)
    freezer.move_to(start)
    hass.states.async_set(WINDOW, "off")
    entry = await setup_alarm(hass)
    await async_wait_recording_done(hass)

    async def step(minutes: float, value: str | None = None, service: str | None = None) -> None:
        freezer.move_to(start + timedelta(minutes=minutes))
        if value is not None:
            hass.states.async_set(WINDOW, value)
        if service is not None:
            await call(hass, service)
        await hass.async_block_till_done()
        await async_wait_recording_done(hass)

    await step(10, "on")  # 2 Minuten offen bei deaktivierter Anlage
    await step(12, "off")
    await step(60, service="alarm_arm_home")
    await step(90, "on")  # bei scharfer Anlage: Alarm
    await step(95, service="alarm_disarm")
    await step(100, "off")
    await step(150, "unavailable")  # 20 Minuten nicht erreichbar
    await step(170, "off")
    freezer.move_to(start + timedelta(hours=6))
    result = (await _ask(client, 1, entity_id=WINDOW, hours=24))["result"]
    events = result["events"]
    assert [(e["kind"], e["seconds"], e["mode"], bool(e["alarm"])) for e in events] == [
        ("gone", 1200, None, False), ("on", 600, "home", True), ("on", 120, None, False)]
    assert events[1]["alarm"] == entry.runtime_data.recorder.recordings[0]["id"]
    assert [(a["mode"], a["to"] is not None) for a in result["armed"]] == [("home", True)]
    summary = result["summary"]
    assert (summary["count"], summary["seconds"], summary["longest"], summary["alarms"]) == (2, 720, 600, 1)
    assert (summary["gone_count"], summary["gone_seconds"]) == (1, 1200) and 98 < summary["available"] < 99
    assert sum(b[1] for b in result["buckets"]) == 2 and sum(b[2] for b in result["buckets"]) == 720
    assert result["entry_id"] == entry.entry_id and result["truncated"] is False and result["events_total"] == len(events) == 3
    # Je Wechsel eine Zeile (1.170.0): zwei Öffnungen mit ihrem Schliessen und der Ausfall
    assert result["rows_total"] == 5
    # Kürzerer Zeitraum: nur was darin liegt (3 Stunden: der Ausfall bei 150 Minuten liegt davor)
    short = (await _ask(client, 2, entity_id=WINDOW, hours=3))["result"]
    assert short["events"] == [] and short["summary"]["count"] == 0 and short["events_total"] == 0
    # Mehr Ereignisse als die Liste zeigt: die Zahl bleibt die des Zeitraums (Vorgabe des Nutzers 2026-11-19), die Liste die neuesten
    monkeypatch.setattr(sensor_history, "EVENTS_MAX", 2)
    capped = (await _ask(client, 3, entity_id=WINDOW, hours=24))["result"]
    assert (len(capped["events"]), capped["events_total"], capped["truncated"]) == (2, 3, True)
    assert capped["rows_total"] == 5  # die Zahl der Zeilen gilt für den ganzen Zeitraum, nicht für die gekürzte Liste
    assert [e["kind"] for e in capped["events"]] == ["gone", "on"]


async def test_since_skips_a_restart_and_follows_the_live_state(recorder_mock, hass: HomeAssistant, hass_ws_client, freezer, monkeypatch) -> None:
    """
    Seit wann (1.66.2, Wunsch des Nutzers 2026-11-19): Bewegung bis Minute 12, Neustart in Minute 30 ("nicht verfügbar", dann wieder "zu"):
    die Antwort nennt Minute 12, nicht den Neustart. Ein Wechsel, den der Recorder noch nicht geschrieben hat, gilt mit der Zeit von Home Assistant.
    """
    client = await hass_ws_client(hass)
    start = dt_util.utcnow().replace(minute=0, second=0, microsecond=0) - timedelta(hours=6)
    freezer.move_to(start)
    hass.states.async_set(MOTION, "off")
    await setup_alarm(hass)
    await async_wait_recording_done(hass)

    async def step(minutes: float, value: str) -> None:
        freezer.move_to(start + timedelta(minutes=minutes))
        hass.states.async_set(MOTION, value)
        await hass.async_block_till_done()
        await async_wait_recording_done(hass)

    await step(10, "on")
    await step(12, "off")
    await step(30, "unavailable")
    await step(30.5, "unknown")
    await step(31, "off")
    freezer.move_to(start + timedelta(hours=4))
    since = (await _ask(client, 1, entity_id=MOTION, hours=24))["result"]["since"]
    assert hass.states.get(MOTION).last_changed == start + timedelta(minutes=31)  # Home Assistant nennt den Neustart
    assert (since["state"], dt_util.parse_datetime(since["t"])) == ("off", start + timedelta(minutes=12))
    # Zeitraum ohne den Wechsel (3 Stunden, Minute 60 bis 240): die gemerkte letzte echte Änderung (der Zustandsautomat schrieb sie mit)
    short = (await _ask(client, 2, entity_id=MOTION, hours=3))["result"]["since"]
    assert (short["state"], dt_util.parse_datetime(short["t"])) == ("off", start + timedelta(minutes=12))
    # Nicht erreichbar seit Minute 250, über einen weiteren Neustart hinweg
    await step(250, "unavailable")
    await step(255, "unknown")
    gone = (await _ask(client, 3, entity_id=MOTION, hours=24))["result"]["since"]
    assert (gone["state"], dt_util.parse_datetime(gone["t"]), gone["real"], dt_util.parse_datetime(gone["real_t"])) == (
        "gone", start + timedelta(minutes=250), "off", start + timedelta(minutes=12))
    # Der Recorder hinkt nach: der jetzige Zustand von Home Assistant kommt dazu
    await step(260, "off")
    freezer.move_to(start + timedelta(minutes=270))
    hass.states.async_set(MOTION, "on")
    await hass.async_block_till_done()
    real_states = sensor_history.async_states

    async def lagging(hass_, entity_id, begin):
        return [item for item in await real_states(hass_, entity_id, begin) if item[0] < start + timedelta(minutes=270)]

    monkeypatch.setattr(sensor_history, "async_states", lagging)
    live = (await _ask(client, 4, entity_id=MOTION, hours=24))["result"]["since"]
    assert (live["state"], dt_util.parse_datetime(live["t"])) == ("on", start + timedelta(minutes=270))


async def test_only_monitored_sensors_and_fitting_periods(recorder_mock, hass: HomeAssistant, hass_ws_client) -> None:
    """Der Befehl gibt nur den Verlauf überwachter Sensoren heraus und nur Zeiträume, die zur Art passen."""
    hass.states.async_set("binary_sensor.fremd", "off")
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    assert (await _ask(client, 1, entity_id="binary_sensor.fremd"))["error"]["code"] == "not_found"
    assert (await _ask(client, 2, entity_id="sensor.temperatur"))["error"]["code"] == "invalid_format"
    assert (await _ask(client, 3, entity_id=WINDOW, hours=5))["error"]["code"] == "invalid_format"
    assert (await _ask(client, 4, entity_id=WINDOW, kind="state", hours=8760))["error"]["code"] == "invalid_format"
    assert (await _ask(client, 5, entity_id=WINDOW, kind="battery", hours=24))["error"]["code"] == "invalid_format"
    assert (await _ask(client, 6, entity_id=MOTION, kind="battery", hours=720))["error"]["code"] == "not_found"  # kein Batteriesensor am Gerät
    assert (await _ask(client, 7, entity_id=WINDOW, hours=720))["success"]


async def test_battery_and_signal_history(recorder_mock, hass: HomeAssistant, hass_ws_client, freezer) -> None:
    """Batterie: Verlauf mit erkanntem Wechsel, Verbrauch je Tag und Schwelle. Empfang: Verlauf mit Mittel und schwächstem Wert."""
    _device(hass, WINDOW, BAT_WINDOW)
    device_id = er.async_get(hass).async_get(WINDOW).device_id
    er.async_get(hass).async_get_or_create("sensor", "test", "fenster_rssi", device_id=device_id, original_device_class="signal_strength", suggested_object_id="fenster_kueche_rssi")
    assert dr.async_get(hass).async_get(device_id) is not None
    start = dt_util.utcnow() - timedelta(days=20)
    for day in range(21):
        freezer.move_to(start + timedelta(days=day))
        level = 30 - day if day < 5 else 100 - (day - 5) * 2  # nach 5 Tagen gewechselt, danach 2 Prozentpunkte je Tag
        hass.states.async_set(BAT_WINDOW, str(level), {"unit_of_measurement": "%"})
        hass.states.async_set(SIGNAL_WINDOW, str(-60 - (day % 4) * 5), {"unit_of_measurement": "dBm"})
        await async_wait_recording_done(hass)
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    battery = (await _ask(client, 1, entity_id=WINDOW, kind="battery", hours=720))["result"]
    assert battery["entity_id"] == BAT_WINDOW and battery["unit"] == "%" and battery["threshold"] == 20
    assert len(battery["points"]) == 21 and battery["points"][-1][1] == 70
    assert len(battery["changes"]) == 1 and battery["summary"]["last_change"] == battery["changes"][0]
    assert battery["summary"]["current"] == 70 and battery["summary"]["per_day"] == -2.0
    assert 24 <= battery["summary"]["days_left"] <= 26  # von 70 auf 20 bei 2 Prozentpunkten je Tag
    signal = (await _ask(client, 2, entity_id=WINDOW, kind="signal", hours=720))["result"]
    assert signal["entity_id"] == SIGNAL_WINDOW and signal["unit"] == "dBm"
    assert signal["summary"]["min"] == -75 and signal["summary"]["max"] == -60 and signal["summary"]["current"] == -60
    assert "threshold" not in signal


async def test_statistics_are_preferred_and_thinned_out(recorder_mock, hass: HomeAssistant, hass_ws_client, monkeypatch) -> None:
    """Gibt es eine Langzeitstatistik, kommt die Linie von dort; lange Reihen werden auf eine feste Zahl Punkte gemittelt."""
    from custom_components.alarmageddon import sensor_history

    _device(hass, WINDOW, BAT_WINDOW)
    hass.states.async_set(BAT_WINDOW, "64", {"unit_of_measurement": "%"})
    now = dt_util.utcnow()
    asked: list[str] = []

    async def statistics(_hass, entity_id, start, period):
        asked.append(period)
        return [(start + timedelta(days=i / 2), 100 - i * 0.05) for i in range(720)]

    monkeypatch.setattr(sensor_history, "_statistics", statistics)
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    year = (await _ask(client, 1, entity_id=WINDOW, kind="battery", hours=8760))["result"]
    assert asked == ["day"] and len(year["points"]) <= sensor_history.POINTS_MAX
    assert year["points"][0][1] > year["points"][-1][1] and year["summary"]["current"] == 64
    assert dt_util.parse_datetime(year["start"]) <= now - timedelta(days=364)
    MockConfigEntry  # noqa: B018 - Import wird von den Hilfen oben gebraucht


async def test_signal_line_runs_to_now_with_the_current_value(recorder_mock, hass: HomeAssistant, hass_ws_client, freezer) -> None:
    """Ein Wert, der sich im Zeitraum nicht ändert, ergab nur einen Punkt (den Stand am Anfang): statt der Grafik stand dort
    "noch keine Werte". Die Linie läuft jetzt bis jetzt, mit dem aktuellen Wert als letztem Punkt (1.17.11)."""
    _device(hass, WINDOW, BAT_WINDOW)
    device_id = er.async_get(hass).async_get(WINDOW).device_id
    er.async_get(hass).async_get_or_create("sensor", "test", "fenster_rssi", device_id=device_id, original_device_class="signal_strength", suggested_object_id="fenster_kueche_rssi")
    now = dt_util.utcnow()
    freezer.move_to(now - timedelta(hours=30))
    hass.states.async_set(SIGNAL_WINDOW, "-56", {"unit_of_measurement": "dBm"})
    await async_wait_recording_done(hass)
    freezer.move_to(now)
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    steady = (await _ask(client, 1, entity_id=WINDOW, kind="signal", hours=12))["result"]
    assert [value for _when, value in steady["points"]] == [-56, -56], steady["points"]
    assert dt_util.parse_datetime(steady["points"][0][0]) == now - timedelta(hours=12)
    assert dt_util.parse_datetime(steady["points"][-1][0]) == now
    assert steady["summary"] == {"current": -56, "mean": -56, "min": -56, "max": -56}


async def test_signal_line_uses_the_live_value_when_the_history_lags(recorder_mock, hass: HomeAssistant, hass_ws_client, monkeypatch) -> None:
    """Kennt der Verlauf nur den Stand am Anfang, der Sensor zeigt aber schon einen anderen Wert: die Linie endet beim aktuellen Wert.
    Liefert die Statistik weniger als zwei Punkte, wird zusätzlich der Verlauf gefragt und die längere Reihe genommen."""
    from custom_components.alarmageddon import sensor_history

    _device(hass, WINDOW, BAT_WINDOW)
    device_id = er.async_get(hass).async_get(WINDOW).device_id
    er.async_get(hass).async_get_or_create("sensor", "test", "fenster_rssi", device_id=device_id, original_device_class="signal_strength", suggested_object_id="fenster_kueche_rssi")
    hass.states.async_set(SIGNAL_WINDOW, "-52", {"unit_of_measurement": "dBm"})
    asked: list[str] = []

    async def statistics(_hass, _entity_id, start, _period):
        asked.append("statistics")
        return [(start + timedelta(minutes=5), -57.0)]

    async def states(_hass, _entity_id, start):
        asked.append("history")
        return [(start, "-56"), (start + timedelta(hours=1), "-60")]

    monkeypatch.setattr(sensor_history, "_statistics", statistics)
    monkeypatch.setattr(sensor_history, "async_states", states)
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    signal = (await _ask(client, 1, entity_id=WINDOW, kind="signal", hours=12))["result"]
    assert asked == ["statistics", "history"]
    assert [value for _when, value in signal["points"]] == [-56, -60, -52], signal["points"]
    assert signal["points"][-1][0] == signal["now"] and signal["summary"]["current"] == -52
    assert signal["summary"]["min"] == -60 and signal["summary"]["max"] == -52
