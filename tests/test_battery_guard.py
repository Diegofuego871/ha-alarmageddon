"""
Batterie-Wächter (1.188.0, Wunsch des Nutzers 2026-12-09): ein unmöglich schneller Abfall des Batteriestands (Messfehler, etwa 80 % - 3 % - 78 %)
löst weder "Batterie schwach" aus noch färbt er etwas orange (Statusentität, Panel, Dashboard), bis er bestätigt ist: durch eine weitere Meldung
des Geräts frühestens nach 10 Minuten oder spätestens nach 6 Stunden. Kehrt der Stand vorher zurück, fällt der Messfehler still weg. Ein Anstieg,
ein langsamer Abfall und ein grosser Abfall nach langer Zeit gelten sofort. Der Nutzer sieht vom Wächter nichts.
"""

from __future__ import annotations

from datetime import timedelta
import pathlib
import re
from types import SimpleNamespace

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from custom_components.alarmageddon import battery_guard
from custom_components.alarmageddon.battery_guard import (
    BATTERY_GUARD_STORE_KEY,
    CONFIRM_SECONDS,
    HOLD_SECONDS,
    JUMP_POINTS,
    BatteryGuard,
    despike,
    suspicious,
)
from custom_components.alarmageddon.const import DOMAIN

from .conftest import WINDOW
from .test_alarm import advance
from .test_maintenance import BAT_WINDOW, _setup

pytestmark = pytest.mark.battery_guard

STATUS = "sensor.haus_status"
PANEL = pathlib.Path(__file__).resolve().parents[1] / "custom_components" / "alarmageddon" / "panel"


def _low(hass: HomeAssistant) -> list[str]:
    return [x["entity_id"] for x in hass.states.get(STATUS).attributes["low_battery"]]


# ----- Die Regel -----


def test_only_an_impossibly_fast_drop_is_suspicious() -> None:
    assert suspicious(80, 3, 60)  # 77 Punkte in einer Minute
    assert not suspicious(80, 60, 5)  # unter JUMP_POINTS: nie verdächtig
    assert not suspicious(80, 3, 2 * 3600)  # nach zwei Stunden ohne Meldung erlaubt (2 Punkte je Minute plus 10)
    assert not suspicious(10, 100, 1)  # ein Anstieg nie
    assert suspicious(80, 40, 30)  # 40 Punkte in 30 Sekunden


def test_the_panel_uses_the_same_jump() -> None:
    """Panel und Karte fürs Dashboard zeigen einen Abfall um mindestens BATTERY_JUMP Punkte unter den glaubwürdigen Stand erst nach dem Server."""
    common = (PANEL / "common.js").read_text(encoding="utf-8")
    assert int(re.search(r"export const BATTERY_JUMP = (\d+);", common).group(1)) == JUMP_POINTS
    for name in ("alarmageddon-panel.js", "plancard.js", "sensorview.js"):
        assert "credibleBattery(" in (PANEL / name).read_text(encoding="utf-8"), name


def test_despike_drops_a_short_spike_but_keeps_a_real_drop() -> None:
    t0 = dt_util.utcnow()
    at = lambda m: t0 + timedelta(minutes=m)  # noqa: E731
    spike = [(at(0), 80.0), (at(5), 3.0), (at(10), 79.0), (at(60), 78.0)]
    assert [v for _t, v in despike(spike)] == [80.0, 79.0, 78.0]
    real = [(at(0), 80.0), (at(5), 3.0), (at(90), 3.0)]
    assert [v for _t, v in despike(real)] == [80.0, 3.0, 3.0]
    late = [(at(0), 80.0), (at(5), 3.0), (at(70), 79.0)]  # erst nach über einer Stunde zurück: bleibt
    assert [v for _t, v in despike(late)] == [80.0, 3.0, 79.0]


# ----- Mit Wartung, Statusentität und Panel -----


async def test_a_spike_never_reports_or_colours_and_disappears(hass: HomeAssistant) -> None:
    pushes, maint = await _setup(hass)
    assert maint.async_check() == []
    hass.states.async_set(BAT_WINDOW, "3")
    await hass.async_block_till_done()
    assert _low(hass) == [], "die Statuskarte bleibt ruhig"
    assert maint.async_check() == [] and maint.async_check() == []
    hass.states.async_set(BAT_WINDOW, "78")
    await hass.async_block_till_done()
    assert maint.async_check() == [] and _low(hass) == []
    await hass.async_block_till_done()
    assert pushes == []
    assert battery_guard.get(hass).known(BAT_WINDOW) == 78


async def test_the_panel_gets_the_credible_level(hass: HomeAssistant, hass_ws_client) -> None:
    await _setup(hass)
    hass.states.async_set(BAT_WINDOW, "3")
    await hass.async_block_till_done()
    client = await hass_ws_client(hass)
    await client.send_json({"id": 1, "type": f"{DOMAIN}/data"})
    msg = await client.receive_json()
    assert msg["success"] and msg["result"]["battery_levels"][BAT_WINDOW] == 80


async def test_another_report_confirms_after_ten_minutes(hass: HomeAssistant, freezer) -> None:
    pushes, maint = await _setup(hass)
    maint.async_check()
    hass.states.async_set(BAT_WINDOW, "3")
    assert maint.async_check() == []
    await advance(hass, freezer, CONFIRM_SECONDS / 2)
    hass.states.async_set(BAT_WINDOW, "3")  # dieselbe Zahl noch einmal gemeldet (last_reported), aber zu früh
    assert maint.async_check() == []
    await advance(hass, freezer, CONFIRM_SECONDS / 2 + 5)
    hass.states.async_set(BAT_WINDOW, "4")  # passt dazu (höchstens 10 Punkte Abstand), nach über 10 Minuten
    await hass.async_block_till_done()
    assert maint.async_check() == [("battery", WINDOW, 4)]
    assert _low(hass) == [WINDOW]
    await hass.async_block_till_done()
    assert len(pushes) == 1


async def test_without_another_report_it_counts_after_hours(hass: HomeAssistant, freezer) -> None:
    pushes, maint = await _setup(hass)
    maint.async_check()
    hass.states.async_set(BAT_WINDOW, "3")
    assert maint.async_check() == []
    # Die regelmässige Prüfung läuft beim Vorspulen mit; gezählt wird an den Meldungen
    await advance(hass, freezer, HOLD_SECONDS - 120)
    assert maint.async_check() == [] and WINDOW not in maint.reported["battery"] and pushes == [], "noch gehalten"
    await advance(hass, freezer, 180)
    maint.async_check()
    await hass.async_block_till_done()
    assert WINDOW in maint.reported["battery"] and len(pushes) == 1


async def test_rises_slow_drops_and_rare_reports_count_at_once(hass: HomeAssistant, freezer) -> None:
    _pushes, maint = await _setup(hass)
    guard = battery_guard.get(hass)
    maint.async_check()
    hass.states.async_set(BAT_WINDOW, "60")  # 20 Punkte: nie verdächtig
    maint.async_check()
    assert guard.known(BAT_WINDOW) == 60
    await advance(hass, freezer, 3 * 3600)
    hass.states.async_set(BAT_WINDOW, "8")  # nach drei Stunden ohne Meldung glaubwürdig
    assert maint.async_check() == [("battery", WINDOW, 8)]
    hass.states.async_set(BAT_WINDOW, "100")  # Batteriewechsel
    maint.async_check()
    assert guard.known(BAT_WINDOW) == 100


async def test_a_different_low_value_starts_the_wait_again(hass: HomeAssistant, freezer) -> None:
    _pushes, maint = await _setup(hass)
    maint.async_check()
    hass.states.async_set(BAT_WINDOW, "3")
    maint.async_check()
    await advance(hass, freezer, CONFIRM_SECONDS + 5)
    hass.states.async_set(BAT_WINDOW, "40")  # weder zurück noch passend: von vorn
    assert maint.async_check() == []
    assert battery_guard.get(hass).known(BAT_WINDOW) == 80


# ----- Ablage und Fehler -----


async def test_a_held_spike_survives_a_restart(hass: HomeAssistant, hass_storage) -> None:
    now = dt_util.utcnow().timestamp()
    hass_storage[BATTERY_GUARD_STORE_KEY] = {"version": 1, "key": BATTERY_GUARD_STORE_KEY, "data": {"entries": {
        BAT_WINDOW: {"l": 80, "a": now - 60, "s": now - 30, "p": 3, "f": now - 30},
        "sensor.broken": {"l": "x", "a": now},
        "light.not_a_sensor": {"l": 50, "a": now},
        "sensor.too_high": {"l": 150, "a": now},
    }}}
    guard = BatteryGuard(hass)
    await guard.async_load()
    assert guard.known("sensor.broken") is None and guard.known("light.not_a_sensor") is None and guard.known("sensor.too_high") is None
    hass.states.async_set(BAT_WINDOW, "3")
    assert guard.level(BAT_WINDOW, hass.states.get(BAT_WINDOW)) == 80, "gehalten wie vor dem Neustart"


async def test_the_guard_never_throws(hass: HomeAssistant, monkeypatch) -> None:
    guard = BatteryGuard(hass)

    def boom(*_a, **_k):
        raise RuntimeError("kaputt")

    monkeypatch.setattr(guard, "_level", boom)
    assert guard.level(BAT_WINDOW, SimpleNamespace(state="42")) == 42.0, "im Zweifel der Wert von Home Assistant"
    assert guard.level(BAT_WINDOW, SimpleNamespace(state="unavailable")) is None
    assert guard.level(BAT_WINDOW, SimpleNamespace(state="140")) is None
    # Ohne geladene Anlage legt der erste Leser einen leeren Wächter an (dann gilt die erste Meldung)
    hass.data.pop(battery_guard.DATA_BATTERY_GUARD, None)
    assert battery_guard.get(hass) is battery_guard.get(hass)


async def test_the_history_and_forecast_skip_the_spike(hass: HomeAssistant) -> None:
    """Grafik "Batterie" der Sensoransicht: der aktuelle Wert ist der glaubwürdige (ohne Recorder bleibt der Verlauf leer)."""
    from custom_components.alarmageddon.sensor_history import async_numeric_history  # noqa: PLC0415

    await _setup(hass)
    hass.states.async_set(BAT_WINDOW, "3")
    out = await async_numeric_history(hass, BAT_WINDOW, "battery", 720, 20)
    assert out["summary"]["current"] == 80


async def test_the_guard_is_written_even_while_reports_keep_coming(hass: HomeAssistant, hass_storage, freezer) -> None:
    """Review 2026-12-14: neue Berichte alle 30 s (offenes Panel, Statusentität) schoben das Schreiben bis zum Beenden hinaus."""
    from pytest_homeassistant_custom_component.common import async_fire_time_changed

    guard = BatteryGuard(hass)
    base = dt_util.utcnow()
    written_at = None
    for i in range(10):
        now = base + timedelta(seconds=30 * i)
        freezer.move_to(now)
        async_fire_time_changed(hass, now)
        await hass.async_block_till_done()
        if written_at is None and BATTERY_GUARD_STORE_KEY in hass_storage:
            written_at = i
        guard.level("sensor.bat_a", SimpleNamespace(state="80", last_updated=base, last_reported=now), now.timestamp())
    assert written_at is not None and written_at <= 3, written_at
