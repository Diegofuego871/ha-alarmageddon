"""Vorlauf einer Alarm-Aufzeichnung mit echtem Recorder (1.121.0): was die Sensoren der Anlage kurz vor dem Alarm taten, kommt aus dem Verlauf."""

from __future__ import annotations

from datetime import timedelta

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
import pytest
from pytest_homeassistant_custom_component.components.recorder.common import async_wait_recording_done

from custom_components.alarmageddon import recording

from .conftest import MOTION, WINDOW, setup_alarm
from .test_alarm import call


# Überschreiben die gleichnamigen Fixtures aus conftest: zuerst die Datenbank, dann hass (sonst lehnt der Recorder ab)
@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(recorder_db_url, enable_custom_integrations):
    yield


@pytest.fixture(autouse=True)
def skip_frontend(recorder_db_url, hass):
    hass.config.components.add("frontend")
    yield


async def test_the_lead_in_comes_from_the_history(recorder_mock, hass: HomeAssistant, freezer, monkeypatch) -> None:
    monkeypatch.setattr(recording, "RECORDING_PRE_DELAY", 0)
    start = dt_util.utcnow().replace(microsecond=0) - timedelta(hours=1)
    freezer.move_to(start)
    hass.states.async_set(MOTION, "off")
    hass.states.async_set(WINDOW, "off")
    entry = await setup_alarm(hass, sensor_options={MOTION: {"report": True}})
    await async_wait_recording_done(hass)

    async def step(seconds: float, entity: str | None = None, value: str = "", service: str = "") -> None:
        freezer.move_to(start + timedelta(seconds=seconds))
        if service:
            await call(hass, service)
        else:
            hass.states.async_set(entity, value)
        await hass.async_block_till_done()
        await async_wait_recording_done(hass)

    await step(600, MOTION, "on")  # lange vorher: zählt nicht
    await step(620, MOTION, "off")
    await step(900, service="alarm_arm_away")
    await step(1000, service="alarm_disarm")
    await step(1100, MOTION, "on")  # 40 s vor dem Alarm
    await step(1110, MOTION, "off")
    await step(1120, MOTION, "unavailable")
    await step(1125, MOTION, "off")
    await step(1130, service="alarm_arm_home")
    await step(1140, WINDOW, "on")  # Alarm
    recorder = entry.runtime_data.recorder
    record = recorder.recordings[0]
    if recorder._pre_task is not None:
        await recorder._pre_task
    # Der Auslöser steht in der Aufzeichnung, der Vorlauf nennt ihn nicht noch einmal
    assert record["entries"][0]["sensor"] == WINDOW
    pre = record["pre"]
    begin = start + timedelta(seconds=1140 - recording.RECORDING_PRE_SECONDS)
    assert pre["from"] == begin.isoformat()
    assert [(e["sensor"], e["to"], round((dt_util.parse_datetime(e["t"]) - start).total_seconds())) for e in pre["entries"]] == [
        (MOTION, "on", 1100), (MOTION, "off", 1110), (MOTION, "gone", 1120), (MOTION, "off", 1125)]


async def test_a_history_that_fails_leaves_the_alarm_without_a_lead_in(recorder_mock, hass: HomeAssistant, monkeypatch) -> None:
    monkeypatch.setattr(recording, "RECORDING_PRE_DELAY", 0)

    def boom(*_args, **_kw):
        raise RuntimeError("Datenbank weg")

    monkeypatch.setattr(recording, "pre_entries", boom)
    entry = await setup_alarm(hass)
    await call(hass, "alarm_arm_home")
    hass.states.async_set(WINDOW, "on")
    await hass.async_block_till_done()
    recorder = entry.runtime_data.recorder
    if recorder._pre_task is not None:
        await recorder._pre_task
    record = recorder.recordings[0]
    assert "pre" not in record and record["end"] is None
    await call(hass, "alarm_disarm")
    await hass.async_block_till_done()
    assert record["end"] is not None
