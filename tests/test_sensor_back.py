"""
"Wieder erreichbar" im Protokoll (2.17.0, Wunsch des Nutzers 2026-12-14: ein Sensor war im scharfen Zustand nicht erreichbar, im Protokoll stand nur der
Ausfall, nicht sein Ende).

Zusagen:
- Kommt ein Sensor zurück, dessen Ausfall im scharfen Zustand gemeldet wurde ("sensor_offline"), steht "sensor_back" im Protokoll, mit der Dauer des
  Ausfalls in Sekunden und dem Zustand bei der Rückkehr; auch, wenn die Anlage inzwischen deaktiviert ist.
- Ohne gemeldeten Ausfall (Anlage deaktiviert, Sensor ausserhalb der Zone) kein Eintrag; je gemeldetem Ausfall genau einer.
- In der Ausgangsverzögerung zählt der Ausfall ab seinem Beginn, nicht erst ab der Meldung beim Scharfwerden.
- Nur Anzeige: keine Meldung, kein Alarm; ein Fehler beim Merken hält weder Meldung noch Alarm auf.
- Ein Neuladen der Anlage (jedes Speichern im Panel) vergisst den Ausfall nicht.
"""

from __future__ import annotations

from typing import Any

from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import async_mock_service

from .conftest import MOTION, WINDOW, setup_alarm
from .test_actions import _notify_settings
from .test_alarm import advance, call, settle, state


async def _set(hass: HomeAssistant, entity: str, value: str) -> None:
    old = hass.states.get(entity)
    hass.states.async_set(entity, value, old.attributes if old else {})
    await settle(hass)


def _events(entry, kind: str) -> list[dict[str, Any]]:
    return [e for e in entry.runtime_data.events.events if e.get("kind") == kind]


async def test_return_after_a_reported_outage_is_logged_with_its_duration(hass: HomeAssistant, freezer) -> None:
    entry = await setup_alarm(hass)
    await call(hass, "alarm_arm_home")
    assert state(hass) == AlarmControlPanelState.ARMED_HOME
    await _set(hass, WINDOW, "unavailable")
    assert [e["sensor"] for e in _events(entry, "sensor_offline")] == [WINDOW]
    await advance(hass, freezer, 298)
    await _set(hass, WINDOW, "off")
    back = _events(entry, "sensor_back")
    assert len(back) == 1
    assert back[0]["sensor"] == WINDOW and back[0]["to"] == "off" and back[0]["seconds"] == 298
    assert state(hass) == AlarmControlPanelState.ARMED_HOME
    # Je gemeldetem Ausfall genau ein Eintrag: ein neuer Ausfall bekommt seinen eigenen
    await _set(hass, WINDOW, "unknown")
    await _set(hass, WINDOW, "off")
    assert len(_events(entry, "sensor_offline")) == 2 and len(_events(entry, "sensor_back")) == 2


async def test_it_is_logged_after_disarming_too(hass: HomeAssistant, freezer) -> None:
    entry = await setup_alarm(hass)
    await call(hass, "alarm_arm_home")
    await _set(hass, WINDOW, "unavailable")
    await call(hass, "alarm_disarm")
    await advance(hass, freezer, 60)
    await _set(hass, WINDOW, "on")
    back = _events(entry, "sensor_back")
    assert len(back) == 1 and back[0]["to"] == "on" and back[0]["seconds"] == 60
    assert state(hass) == AlarmControlPanelState.DISARMED


async def test_no_entry_without_a_reported_outage(hass: HomeAssistant) -> None:
    entry = await setup_alarm(hass)
    # Deaktiviert: kein Ausfall gemeldet
    await _set(hass, WINDOW, "unavailable")
    await _set(hass, WINDOW, "off")
    # Scharf, aber der Sensor gehört nicht zur Zone des Modus
    await call(hass, "alarm_arm_home")
    assert MOTION not in entry.runtime_data.controller.zone("home")
    await _set(hass, MOTION, "unavailable")
    await _set(hass, MOTION, "off")
    assert not _events(entry, "sensor_back")
    assert not _events(entry, "sensor_offline")


async def test_in_the_exit_delay_the_outage_counts_from_its_start(hass: HomeAssistant, freezer) -> None:
    entry = await setup_alarm(hass, exit_delay_home=30)
    await call(hass, "alarm_arm_home")
    await _set(hass, WINDOW, "unavailable")
    await advance(hass, freezer, 31)
    assert state(hass) == AlarmControlPanelState.ARMED_HOME
    assert _events(entry, "sensor_offline")
    await advance(hass, freezer, 10)
    await _set(hass, WINDOW, "off")
    assert [e["seconds"] for e in _events(entry, "sensor_back")] == [41]


async def test_the_return_sends_no_notification(hass: HomeAssistant, hass_ws_client) -> None:
    pushes = async_mock_service(hass, "notify", "handy")
    entry = await setup_alarm(hass)
    await _notify_settings(hass, hass_ws_client)
    await call(hass, "alarm_arm_home")
    await _set(hass, WINDOW, "unavailable")
    before = len(pushes)
    await _set(hass, WINDOW, "off")
    assert _events(entry, "sensor_back")
    assert len(pushes) == before, "nur Protokoll, nie eine Meldung"


async def test_a_failure_while_remembering_never_stops_the_alarm(hass: HomeAssistant) -> None:
    entry = await setup_alarm(hass, sensor_options={WINDOW: {"offline_alarm": True}})
    ctl = entry.runtime_data.controller

    class Broken(dict):
        def setdefault(self, *args: Any) -> Any:
            raise RuntimeError("kaputt")

    ctl._offline_since = Broken()
    await call(hass, "alarm_arm_home")
    await _set(hass, WINDOW, "unavailable")
    assert state(hass) == AlarmControlPanelState.TRIGGERED
    assert _events(entry, "sensor_offline")


async def test_a_failure_while_noting_the_return_never_stops_the_alarm(hass: HomeAssistant, freezer) -> None:
    """
    Zu, ausgefallen, offen zurück zählt nach RETURN_CONFIRM als Öffnen (H1). Ein Fehler im Eintrag "Wieder erreichbar" (nur Anzeige) hält das nie
    auf (Review 2026-12-14, T3-3): bis 2.17.2 brach er das Merken vor der Bestätigung ab, die Anlage blieb scharf.
    """
    entry = await setup_alarm(hass)
    ctl = entry.runtime_data.controller
    await call(hass, "alarm_arm_home")
    await _set(hass, WINDOW, "unavailable")
    ctl._offline_since[WINDOW] = "kaputt"  # beschädigter Wert: die Rechnung der Dauer wirft
    await _set(hass, WINDOW, "on")
    await advance(hass, freezer, 3)
    assert state(hass) == AlarmControlPanelState.TRIGGERED


async def test_a_reload_keeps_the_outage(hass: HomeAssistant, freezer) -> None:
    entry = await setup_alarm(hass)
    await call(hass, "alarm_arm_home")
    await _set(hass, WINDOW, "unavailable")
    await advance(hass, freezer, 20)
    assert await hass.config_entries.async_reload(entry.entry_id)
    await settle(hass)
    await advance(hass, freezer, 10)
    await _set(hass, WINDOW, "off")
    assert [e["seconds"] for e in _events(entry, "sensor_back")] == [30]
