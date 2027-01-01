"""
Reihenfolge der Kameras (2.52.0, Wunsch des Nutzers 2027-01-01: "Ich möchte die Kameras sortieren können"). Gespeichert ist sie als Reihenfolge der Liste in
den Optionen. Nur umzusortieren lädt die Anlage nicht neu; alles andere weiterhin.
"""

from __future__ import annotations

import json
from types import MappingProxyType

from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import async_mock_service

from custom_components.alarmageddon import _async_reload, backup
from custom_components.alarmageddon.cameras import only_sorted
from custom_components.alarmageddon.const import DATA_SETTINGS, DOMAIN
from custom_components.alarmageddon.schemas import valid_cameras

from .camera_helpers import ENTRANCE, HALL, add_cameras, assign, run_for, send_images, setup_cameras
from .conftest import FRONT_DOOR, WINDOW
from .test_alarm import call, settle, state
from .test_cameras import pictures
from .test_security import ws

GARDEN = "camera.garten"
A, B, C = assign(ENTRANCE, [FRONT_DOOR]), assign(HALL), assign(GARDEN)


async def _save(hass: HomeAssistant, client, entry, cameras: list) -> dict:
    answer = (await ws(client, type=f"{DOMAIN}/save_cameras", entry_id=entry.entry_id, cameras=cameras))["result"]
    await hass.async_block_till_done()
    return answer


async def test_sorting_is_saved_without_reloading_the_alarm_system(hass: HomeAssistant, hass_ws_client) -> None:
    await add_cameras(hass, "Garten")
    entry = await setup_cameras(hass, cameras=[A, B, C], settings={"past_seconds": 30})
    client = await hass_ws_client(hass)
    runtime, wheels = entry.runtime_data, entry.runtime_data.cameras.vision.wheels
    await run_for(until=lambda: all(len(w.frames) for w in wheels.values()))
    before = {name: (wheel, wheel.frames[0].when) for name, wheel in wheels.items()}
    assert set(before) == {ENTRANCE, HALL, GARDEN}
    assert await _save(hass, client, entry, [C, A, B]) == {"ok": True, "reload": False}
    # Dieselbe laufende Anlage, und PastVision hat seine Bilder noch
    assert entry.runtime_data is runtime
    assert {name: (wheel, wheel.frames[0].when) for name, wheel in wheels.items()} == before
    # Gespeichert, im laufenden Betrieb und in den Daten für das Panel
    assert entry.options["cameras"] == [C, A, B] == runtime.cameras.cameras
    assert (await ws(client, type=f"{DOMAIN}/data"))["result"]["systems"][0]["cameras"] == [C, A, B]
    assert (await _save(hass, client, entry, [B, C, A]))["reload"] is False  # ein zweites Mal ebenso
    assert entry.runtime_data is runtime and runtime.cameras.cameras == [B, C, A]
    # Nach einem Neuladen gilt sie weiter
    assert await hass.config_entries.async_reload(entry.entry_id)
    assert entry.runtime_data is not runtime and [c["entity_id"] for c in entry.runtime_data.cameras.cameras] == [HALL, GARDEN, ENTRANCE]


async def test_anything_else_still_reloads(hass: HomeAssistant, hass_ws_client) -> None:
    await add_cameras(hass, "Garten")
    entry = await setup_cameras(hass, cameras=[A, B])
    client = await hass_ws_client(hass)
    for cameras in ([{**B, "check": False}, A], [A, {**B, "check": False}, C], [C, A]):
        runtime = entry.runtime_data
        assert (await _save(hass, client, entry, cameras))["reload"] is True
        assert entry.runtime_data is not runtime and entry.runtime_data.cameras.cameras == cameras
    # Nach dem Umsortieren lädt eine andere Änderung wie immer neu, auch der Name allein
    await _save(hass, client, entry, [A, C])
    runtime = entry.runtime_data
    hass.config_entries.async_update_entry(entry, title="Werkstatt")
    await hass.async_block_till_done()
    assert entry.runtime_data is not runtime
    runtime = entry.runtime_data
    hass.config_entries.async_update_entry(entry, options={**entry.options, "exit_delay_away": 5})
    await hass.async_block_till_done()
    assert entry.runtime_data is not runtime and entry.options["cameras"] == [A, C]


async def test_only_sorting_in_the_panel_skips_the_reload(hass: HomeAssistant, hass_ws_client) -> None:
    """Jeder andere Weg lädt neu, auch wenn sich nur die Reihenfolge unterscheidet: er verlässt sich vielleicht darauf."""
    await add_cameras(hass)
    entry = await setup_cameras(hass, cameras=[A, B])
    runtime = entry.runtime_data
    hass.config_entries.async_update_entry(entry, options={**entry.options, "cameras": [B, A]})
    await hass.async_block_till_done()
    assert entry.runtime_data is not runtime and entry.runtime_data.cameras.cameras == [B, A]
    # Lädt die Anlage gerade wegen einer anderen Änderung neu, sagt die Antwort es auch beim Umsortieren
    runtime = entry.runtime_data
    runtime.options = {**entry.options, "exit_delay_away": 99}
    assert (await _save(hass, await hass_ws_client(hass), entry, [A, B]))["reload"] is True
    assert entry.runtime_data is not runtime


async def test_a_backup_brings_back_the_order_and_its_presets(hass: HomeAssistant, hass_ws_client) -> None:
    """Das Backup unterscheidet sich nur in der Reihenfolge, zugleich sind seine Voreinstellungen andere: die laufende Anlage muss beides sehen."""
    await add_cameras(hass)
    entry = await setup_cameras(hass, cameras=[A, B])
    settings = hass.data[DATA_SETTINGS]
    data = json.loads(json.dumps(await backup.async_export(hass, "2.52.0")))
    assert [c["entity_id"] for c in data["systems"][0]["options"]["cameras"]] == [ENTRANCE, HALL]
    # Einmal zurückgespielt: danach unterscheiden sich die Optionen von denen des Backups wirklich nur noch in der Reihenfolge
    await backup.async_restore(hass, await backup.async_validate(hass, data))
    await hass.async_block_till_done()
    stored = dict(entry.options)
    assert (await _save(hass, await hass_ws_client(hass), entry, [B, A]))["reload"] is False
    assert only_sorted(stored, entry.options)
    data["settings"]["presets"]["door"] = [] if settings.presets["door"] else ["always"]
    runtime = entry.runtime_data
    await backup.async_restore(hass, await backup.async_validate(hass, data))
    await hass.async_block_till_done()
    assert entry.options["cameras"] == [A, B] == entry.runtime_data.cameras.cameras
    assert settings.presets["door"] == data["settings"]["presets"]["door"]
    assert entry.runtime_data is not runtime  # geladen mit den Voreinstellungen des Backups


async def test_a_change_in_the_middle_of_a_reload_is_not_lost(hass: HomeAssistant) -> None:
    """Zwischen Entladen und Laden gibt es keine Laufzeitdaten (Home Assistant löscht sie): die zweite Änderung lädt trotzdem neu."""
    await add_cameras(hass)
    entry = await setup_cameras(hass, cameras=[A, B])
    assert await hass.config_entries.async_unload(entry.entry_id)
    assert not hasattr(entry, "runtime_data")
    await _async_reload(hass, entry)
    assert entry.state is ConfigEntryState.LOADED
    assert [c["entity_id"] for c in entry.runtime_data.cameras.cameras] == [ENTRANCE, HALL]


async def test_sorting_during_an_alarm_changes_nothing_about_it(hass: HomeAssistant, hass_ws_client) -> None:
    phone = async_mock_service(hass, "notify", "mobile_app_handy")
    await add_cameras(hass)
    entry = await setup_cameras(hass, cameras=[A, B], workflows={"away": [send_images(images=10, cameras=[ENTRANCE, HALL], targets=["notify.mobile_app_handy"])]})
    client = await hass_ws_client(hass)
    await call(hass, "alarm_arm_away")
    hass.states.async_set(WINDOW, "on")
    await settle(hass)
    run = entry.runtime_data.cameras._run
    assert run is not None
    await run_for(0.02, until=lambda: len(pictures(phone)) >= 1)
    assert (await _save(hass, client, entry, [B, A]))["reload"] is False
    assert state(hass) == AlarmControlPanelState.TRIGGERED and entry.runtime_data.cameras._run is run
    await run_for(0.1, until=lambda: len(pictures(phone)) >= 4)
    assert len(pictures(phone)) >= 4  # die Bilder kommen weiter
    await call(hass, "alarm_disarm")


def test_only_the_order_counts_as_sorted() -> None:
    options = {"cameras": [A, B, C], "exit_delay_away": 30}
    assert only_sorted(options, {**options, "cameras": [B, C, A]}) and only_sorted(MappingProxyType(options), MappingProxyType({**options, "cameras": [C, B, A]}))
    for other in (options, {**options, "cameras": [A, B]}, {**options, "cameras": [B, A, {**C, "past": False}]}, {**options, "cameras": [B, A, C], "exit_delay_away": 20},
                  {**options, "cameras": [B, A, C], "night": True}, {**options, "cameras": [A, A, B]}, {**options, "cameras": None}, {"exit_delay_away": 30}):
        assert not only_sorted(options, other)
    assert not only_sorted({"exit_delay_away": 30}, options) and not only_sorted({}, {})


def test_the_check_keeps_the_order() -> None:
    """Dieselbe Prüfung gilt für das Panel und für ein Backup: sie ordnet nie um."""
    assert [c["entity_id"] for c in valid_cameras([C, A, B])] == [GARDEN, ENTRANCE, HALL]
