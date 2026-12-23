"""
2.40.0 (Review SEC-01): "Scharfschalten nicht möglich" höchstens einmal je Minute für dasselbe.

Jeder Benutzer von Home Assistant darf scharf schalten; mit einem offenen Fenster und einer Schleife füllte das bis 2.39.x das Handy mit Meldungen und das
Ereignisprotokoll mit Einträgen, bis die alten hinausfielen. Zusagen:
- Gleicher Modus und gleiche Sensoren: eine Meldung und ein Eintrag in 60 Sekunden, auch wenn sich Modi oder Listen abwechseln.
- Eine Liste, die in dieser Zeit noch nicht gemeldet wurde, kommt sofort.
- Der Aufrufer bekommt den Fehler bei jedem Versuch; ein Tipp auf den Knopf der Meldung bekommt trotzdem eine neue Meldung, aber höchstens ARM_FAILED_EXTRA in zehn Minuten.
- Die Knöpfe gelten ab dem letzten Versuch und schalten nie einen anderen Modus scharf als den der neuesten Meldung.
- Der Zähler wächst nicht.
"""

from __future__ import annotations

from typing import Any

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from pytest_homeassistant_custom_component.common import async_mock_service

from custom_components.alarmageddon.const import ARM_FAILED_EXTRA, DATA_ARM_FAILED

from .conftest import FRONT_DOOR, WINDOW, setup_alarm
from .test_actions import _phone
from .test_alarm import call
from .test_arm_buttons import _press, _settings


async def _blocked(hass: HomeAssistant, hass_ws_client, **notify: Any):
    phone = await _phone(hass)
    pushes = async_mock_service(hass, "notify", "mobile_app_handy")
    entry = await setup_alarm(hass, sensor_options={FRONT_DOOR: {"reachable": True}})
    await _settings(hass, hass_ws_client, **notify)
    hass.states.async_set(WINDOW, "on")

    async def attempt(mode: str = "home") -> tuple[int, int]:
        """Ein gescheiterter Versuch; Zahl der Meldungen und der Einträge im Protokoll danach."""
        with pytest.raises(HomeAssistantError):
            await call(hass, f"alarm_arm_{mode}")
        await hass.async_block_till_done()
        return len(pushes), len([e for e in entry.runtime_data.events.events if e.get("kind") == "arm_failed"])

    return entry, attempt, phone


async def test_the_same_failure_counts_once_a_minute_but_always_raises(hass: HomeAssistant, hass_ws_client, freezer) -> None:
    _entry, attempt, _ = await _blocked(hass, hass_ws_client)
    for _ in range(20):
        assert await attempt() == (1, 1)
        freezer.tick(2)
    freezer.tick(19)  # 59 Sekunden nach der Meldung
    assert await attempt() == (1, 1)
    freezer.tick(2)
    assert await attempt() == (2, 2)  # ab der Meldung gerechnet, nicht ab dem letzten Versuch: wer weiter scheitert, erfährt es jede Minute wieder


async def test_changing_between_modes_and_lists_never_gets_around_it(hass: HomeAssistant, hass_ws_client, freezer) -> None:
    _entry, attempt, _ = await _blocked(hass, hass_ws_client)
    assert await attempt("home") == (1, 1)
    assert await attempt("away") == (2, 2)  # ein anderer Modus ist etwas anderes
    for _ in range(5):
        assert await attempt("home") == (2, 2)
        assert await attempt("away") == (2, 2)
    hass.states.async_set(FRONT_DOOR, "on")
    assert await attempt("home") == (3, 3)  # noch ein offener Sensor: sofort
    hass.states.async_set(FRONT_DOOR, "off")
    for _ in range(5):
        assert await attempt("home") == (3, 3)  # zurück zur vorigen Liste: schon gemeldet
    hass.states.async_set(FRONT_DOOR, "unavailable")
    assert (await attempt("home"))[0] == 4  # offen und nicht erreichbar sind zweierlei


async def test_the_buttons_count_from_the_last_attempt_of_the_mode_they_show(hass: HomeAssistant, hass_ws_client, freezer) -> None:
    entry, attempt, _ = await _blocked(hass, hass_ws_client)
    await attempt("home")
    first = dict(hass.data[DATA_ARM_FAILED][entry.entry_id])
    freezer.tick(30)
    assert (await attempt("home"))[0] == 1
    last = dict(hass.data[DATA_ARM_FAILED][entry.entry_id])
    assert last["mode"] == "home" and (last["at"] - first["at"]).total_seconds() == 30
    assert (await attempt("away"))[0] == 2
    freezer.tick(10)
    assert (await attempt("home"))[0] == 2
    # Die neueste Meldung auf dem Handy nennt "Abwesend": ihre Knöpfe schalten nie einen anderen Modus scharf
    assert hass.data[DATA_ARM_FAILED][entry.entry_id]["mode"] == "away"


async def test_a_tap_on_the_button_gets_an_answer_at_once(hass: HomeAssistant, hass_ws_client) -> None:
    """Der Knopf in der Meldung hat keine andere Rückmeldung: ohne neue Meldung hielte man die Anlage für scharf."""
    entry, attempt, phone = await _blocked(hass, hass_ws_client)
    assert await attempt() == (1, 1)
    await _press(hass, entry, "RETRY", phone)
    assert await attempt() == (2, 2)  # die Meldung des Knopfs; der Versuch danach kommt wieder unter die Drossel
    await _press(hass, entry, "RETRY", phone)
    assert await attempt() == (3, 3)


async def test_after_arming_the_next_failure_is_reported_at_once(hass: HomeAssistant, hass_ws_client) -> None:
    """Nach dem Scharfschalten sind die Knöpfe der alten Meldung verbraucht, darum braucht der nächste Fehlschlag eine neue."""
    entry, attempt, _ = await _blocked(hass, hass_ws_client)
    failed = (await attempt())[1]
    hass.states.async_set(WINDOW, "off")
    await call(hass, "alarm_arm_home")
    await call(hass, "alarm_disarm")
    hass.states.async_set(WINDOW, "on")
    assert (await attempt())[1] == failed + 1
    assert hass.data[DATA_ARM_FAILED][entry.entry_id]["mode"] == "home"


async def test_a_switched_off_message_remembers_no_attempt(hass: HomeAssistant, hass_ws_client) -> None:
    entry, attempt, _ = await _blocked(hass, hass_ws_client, types={"arm_failed": {"enabled": False}})
    assert await attempt() == (0, 1)
    assert await attempt() == (0, 1)
    assert entry.entry_id not in hass.data.get(DATA_ARM_FAILED, {})


async def test_the_memory_never_grows_and_survives_a_clock_set_back(hass: HomeAssistant, hass_ws_client, freezer) -> None:
    entry, attempt, _ = await _blocked(hass, hass_ws_client)
    for index in range(30):
        hass.states.async_set(FRONT_DOOR, "on" if index % 2 else "off")
        await attempt("home" if index % 3 else "away")
        freezer.tick(61)
        assert len(entry.runtime_data.controller._arm_failed_at) == 1
    freezer.tick(-7200)  # die Uhr wird zurückgestellt: nie zwei Stunden lang still
    before = (await attempt())[0]
    freezer.tick(61)
    assert (await attempt())[0] == before + 1


async def test_a_loop_over_the_button_or_over_arming_is_bounded_too(hass: HomeAssistant, hass_ws_client, freezer) -> None:
    """Auch ein Empfänger der Meldung ist meist ein normaler Benutzer: Knopf und Scharf-Deaktiviert-Wechsel dürfen die Drossel nicht aushebeln."""
    entry, attempt, phone = await _blocked(hass, hass_ws_client)
    assert await attempt() == (1, 1)
    for _ in range(100):
        await _press(hass, entry, "RETRY", phone)
    pushes, logged = await attempt()
    assert pushes <= 1 + ARM_FAILED_EXTRA and logged <= 1 + ARM_FAILED_EXTRA
    for _ in range(20):
        hass.states.async_set(WINDOW, "off")
        await call(hass, "alarm_arm_home")
        await call(hass, "alarm_disarm")
        hass.states.async_set(WINDOW, "on")
        logged = (await attempt())[1]
    assert logged <= 1 + ARM_FAILED_EXTRA
    # Danach gilt die gewöhnliche Drossel: nach einer Minute kommt wieder eine Antwort, nie erst nach zehn
    freezer.tick(61)
    before = (await attempt())[1]
    assert before == logged + 1
    freezer.tick(600)
    await attempt()
    before = (await attempt())[1]
    await _press(hass, entry, "RETRY", phone)
    assert (await attempt())[1] == before + 1  # das Kontingent ist wieder da
