"""Kameras überwachen, einrichten und sichern (2.48.0): Prüfung, Selbsttest, Wartungsmeldung, Befehle des Panels und Backup."""

from __future__ import annotations

import asyncio
from datetime import timedelta
import json
from typing import Any

import pytest
import voluptuous as vol
from homeassistant.core import CoreState, HomeAssistant
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import async_mock_service

from custom_components.alarmageddon import camera_fetch as cf, cameras as cam
from custom_components.alarmageddon.const import DATA_CAMERA_IMAGES, DEFAULT_CAMERA_SETTINGS, DOMAIN
from custom_components.alarmageddon.notify import camera_label
from custom_components.alarmageddon.schemas import valid_camera_settings, valid_cameras
from custom_components.alarmageddon.selftest import async_get_selftest
from custom_components.alarmageddon.settings import async_get_settings

from .camera_helpers import ENTRANCE, HALL, add_cameras, assign, run_for, setup_cameras
from .conftest import FRONT_DOOR, WINDOW, setup_alarm
from .test_alarm import call, settle
from .test_security import ws


async def selftest(hass: HomeAssistant) -> list[dict[str, Any]]:
    test = await async_get_selftest(hass, await async_get_settings(hass))
    test.async_run()
    return test.problems()


async def check(entry, *cameras: str, times: int = 1) -> None:
    for _ in range(times):
        await entry.runtime_data.cameras.async_check(list(cameras))


# ----- Prüfen -----


async def test_a_camera_without_image_is_a_finding_after_the_chosen_checks(hass: HomeAssistant) -> None:
    fakes = await add_cameras(hass)
    entry = await setup_cameras(hass, settings={"fails": 3})
    fakes[HALL].mode = "none"
    await check(entry, HALL, ENTRANCE, times=2)
    assert entry.runtime_data.cameras.problems() == [] and not [p for p in await selftest(hass) if p["code"] == "camera_failed"]
    first = entry.runtime_data.cameras.status[HALL]["since"]
    await check(entry, HALL, ENTRANCE)
    found = [p for p in await selftest(hass) if p["code"] == "camera_failed"]
    assert [(p["entity_id"], p["role"], p["since"], p["places"]) for p in found] == [(HALL, "camera", first, [{"area": "cameras"}])]
    assert entry.runtime_data.cameras.public()[HALL]["problem"] and not entry.runtime_data.cameras.public()[ENTRANCE]["problem"]
    fakes[HALL].mode = "ok"
    await check(entry, HALL)
    assert not [p for p in await selftest(hass) if p["code"] == "camera_failed"]


async def test_a_hanging_camera_is_no_image(hass: HomeAssistant, monkeypatch) -> None:
    """Sie antwortet nie und ignoriert jeden Abbruch: die Prüfung gibt sie nach der Zeitgrenze auf."""
    monkeypatch.setattr(cf, "CAMERA_TIMEOUT", 0.05)
    fakes = await add_cameras(hass)
    entry = await setup_cameras(hass)
    fakes[HALL].mode = "hang"
    await asyncio.wait_for(check(entry, HALL, ENTRANCE), 5)
    assert (entry.runtime_data.cameras.status[HALL]["fails"], entry.runtime_data.cameras.status[ENTRANCE]["fails"]) == (1, 0)
    fakes[HALL].release.set()


async def test_a_switched_off_camera_is_no_problem(hass: HomeAssistant) -> None:
    """Privatsphäre: ausgeschaltet ist kein Ausfall, und die Zählung beginnt danach neu."""
    fakes = await add_cameras(hass)
    entry = await setup_cameras(hass, settings={"fails": 2})
    fakes[HALL].mode = "none"
    await check(entry, HALL)
    fakes[HALL]._attr_is_on = False
    await check(entry, HALL, times=3)
    status = entry.runtime_data.cameras.public()[HALL]
    assert status["off"] and not status["problem"] and status["fails"] == 0 and status["since"] is None
    fakes[HALL]._attr_is_on = True
    await check(entry, HALL)
    assert entry.runtime_data.cameras.public()[HALL]["fails"] == 1


async def test_an_unavailable_camera_counts_since_it_left(hass: HomeAssistant) -> None:
    fakes = await add_cameras(hass)
    entry = await setup_cameras(hass, settings={"fails": 1})
    fakes[HALL]._attr_available = False
    fakes[HALL].async_write_ha_state()
    await check(entry, HALL)
    assert fakes[HALL].calls == 0  # nicht erst 10 Sekunden warten
    assert entry.runtime_data.cameras.problems() == [{"entity_id": HALL, "since": hass.states.get(HALL).last_changed.isoformat()}]


async def test_a_missing_camera_is_named_once(hass: HomeAssistant) -> None:
    await add_cameras(hass)
    entry = await setup_cameras(hass, cameras=[assign("camera.weg")], settings={"fails": 1})
    await check(entry, "camera.weg")
    found = [(p["code"], p.get("role")) for p in await selftest(hass) if p.get("entity_id") == "camera.weg"]
    assert found == [("entity_missing", "camera")]


async def test_checks_switched_off_for_one_or_for_all(hass: HomeAssistant) -> None:
    fakes = await add_cameras(hass)
    fakes[HALL].mode = fakes[ENTRANCE].mode = "none"
    entry = await setup_cameras(hass, cameras=[assign(HALL, check=False), assign(ENTRANCE)], settings={"fails": 1})
    hass.data[f"{cam.DATA_CAMERA_STATUS}_since"] = dt_util.utcnow() - timedelta(hours=1)
    entry.runtime_data.cameras._tick(dt_util.utcnow())
    await run_for(0.05)
    assert fakes[ENTRANCE].calls == 1 and fakes[HALL].calls == 0
    assert [p["entity_id"] for p in entry.runtime_data.cameras.problems()] == [ENTRANCE]
    hass.config_entries.async_update_entry(entry, options={**entry.options, "camera_settings": {"check": False, "fails": 1}})
    await hass.async_block_till_done()
    assert entry.runtime_data.cameras.problems() == [] and len(entry.runtime_data.cameras._unsubs) == 1


async def test_the_timer_asks_only_when_due_and_never_during_an_alarm(hass: HomeAssistant) -> None:
    fakes = await add_cameras(hass)
    entry = await setup_cameras(hass, cameras=[assign(HALL)], settings={"check_minutes": 60, "past": False})
    engine, now = entry.runtime_data.cameras, dt_util.utcnow()

    async def tick(when) -> int:
        before = fakes[HALL].calls
        engine._tick(when)
        await run_for(0.03)
        return fakes[HALL].calls - before

    assert await tick(now) == 0  # gleich nach dem Start verbinden sich die Kameras erst
    hass.data[f"{cam.DATA_CAMERA_STATUS}_since"] = now - timedelta(hours=1)
    assert await tick(now) == 1
    assert await tick(now + timedelta(minutes=30)) == 0
    assert await tick(now + timedelta(minutes=61)) == 1
    hass.set_state(CoreState.starting)
    assert await tick(now + timedelta(hours=5)) == 0
    hass.set_state(CoreState.running)
    await call(hass, "alarm_arm_away")
    hass.states.async_set(WINDOW, "on")
    await settle(hass)
    assert await tick(now + timedelta(hours=5)) == 0
    await check(entry, HALL)  # eine Prüfung, die schon lief, hört auf
    assert fakes[HALL].calls == 2
    await call(hass, "alarm_disarm")


async def test_the_state_of_the_check_survives_reload_and_restart(hass: HomeAssistant, hass_storage) -> None:
    fakes = await add_cameras(hass)
    entry = await setup_cameras(hass, settings={"fails": 2})
    fakes[HALL].mode = "error"
    await check(entry, HALL, times=2)
    since = entry.runtime_data.cameras.status[HALL]["since"]
    assert await hass.config_entries.async_reload(entry.entry_id)
    assert entry.runtime_data.cameras.problems() == [{"entity_id": HALL, "since": since}]
    assert await hass.config_entries.async_unload(entry.entry_id)
    hass.data.pop(cam.DATA_CAMERA_STATUS)
    hass_storage[f"{DOMAIN}.cameras.{entry.entry_id}"]["data"].update({"light.x": {}, ENTRANCE: {"fails": "viele", "since": "gestern"}})
    assert await hass.config_entries.async_setup(entry.entry_id)
    assert entry.runtime_data.cameras.status == {HALL: {"checked": entry.runtime_data.cameras.status[HALL]["checked"], "ok": None, "since": since, "fails": 2, "off": False},
                                                 ENTRANCE: {"checked": None, "ok": None, "since": None, "fails": 0, "off": False}}


async def test_an_image_of_an_alarm_clears_the_finding(hass: HomeAssistant) -> None:
    """Liefert die Kamera im Alarm oder im Test ein Bild, ist sie nicht ausgefallen."""
    fakes = await add_cameras(hass)
    entry = await setup_cameras(hass, settings={"fails": 1})
    fakes[HALL].mode = "none"
    await check(entry, HALL)
    assert entry.runtime_data.cameras.problems()
    fakes[HALL].mode = "ok"
    await entry.runtime_data.cameras.async_fetch(HALL)
    assert entry.runtime_data.cameras.problems() == []


async def test_the_maintenance_message_has_its_own_kind(hass: HomeAssistant) -> None:
    """Eine Kamera ohne Bild meldet sich als Wartungsmeldung "camera", einmal, und nicht noch einmal als Selbsttest."""
    calls = async_mock_service(hass, "notify", "mobile_app_handy")
    fakes = await add_cameras(hass)
    entry = await setup_cameras(hass, settings={"fails": 1})
    settings = await async_get_settings(hass)
    settings.notify["maintenance_targets"] = ["notify.mobile_app_handy"]
    test = await async_get_selftest(hass, settings)
    fakes[HALL].mode = "none"
    await check(entry, HALL)
    for _ in range(2):
        test.async_run()
        test._report()
        await hass.async_block_till_done()
    assert [(c.data["title"], c.data["data"]["tag"]) for c in calls] == [("📷 1 camera delivers no image", "alarmageddon_camera")]
    assert "Haus: Camera Flur has delivered no image since" in calls[0].data["message"] and "push" not in calls[0].data["data"]
    settings.notify["types"]["camera"]["enabled"] = False
    test.reported.clear()
    test._report()
    await hass.async_block_till_done()
    assert len(calls) == 1


async def test_the_name_never_says_camera_twice(hass: HomeAssistant) -> None:
    hass.states.async_set("camera.a", "idle", {"friendly_name": "Kamera Eingang"})
    hass.states.async_set("camera.b", "idle", {"friendly_name": "Eingang"})
    assert [camera_label(hass, e) for e in ("camera.a", "camera.b")] == ["Kamera Eingang", "Camera Eingang"]
    hass.config.language = "de"
    assert camera_label(hass, "camera.b") == "Kamera Eingang"


# ----- Befehle des Panels -----


async def test_cameras_over_websocket(hass: HomeAssistant, hass_ws_client) -> None:
    await add_cameras(hass)
    entry = await setup_alarm(hass)
    client = await hass_ws_client(hass)
    save = {"type": f"{DOMAIN}/save_cameras", "entry_id": entry.entry_id}
    wanted = [assign(HALL), assign(ENTRANCE, [FRONT_DOOR])]
    assert (await ws(client, **save, cameras=wanted))["result"] == {"ok": True, "reload": True}
    await hass.async_block_till_done()
    assert (await ws(client, **save, cameras=wanted))["result"] == {"ok": True, "reload": False}
    system = (await ws(client, type=f"{DOMAIN}/data"))["result"]["systems"][0]
    assert system["cameras"] == wanted and system["camera_settings"] == DEFAULT_CAMERA_SETTINGS
    assert set(system["camera_status"]) == {HALL, ENTRANCE}
    assert (await ws(client, **save, cameras=[assign("camera.erfunden")]))["error"]["code"] == "unknown_camera"
    for bad in ([assign("light.x")], [assign(HALL), assign(HALL)], [{**assign(HALL), "extra": 1}]):
        assert (await ws(client, **save, cameras=bad))["error"]["code"] == "invalid_format"
    # Eine gespeicherte Kamera, die gerade fehlt, hindert nicht am Ändern der anderen
    hass.states.async_remove(HALL)
    assert (await ws(client, **save, cameras=[assign(HALL)]))["success"]
    await hass.async_block_till_done()
    changed = {**DEFAULT_CAMERA_SETTINGS, "every": 10, "check": False, "max_mb": 2048}
    assert (await ws(client, type=f"{DOMAIN}/save_system", entry_id=entry.entry_id, camera_settings=changed))["result"]["reload"]
    await hass.async_block_till_done()
    data = (await ws(client, type=f"{DOMAIN}/data"))["result"]
    assert hass.data[DATA_CAMERA_IMAGES].limits == {entry.entry_id: 2048 * 1024 * 1024}
    assert data["systems"][0]["camera_settings"] == changed and data["systems"][0]["camera_used"] == 0
    assert data["camera_usage"]["average"] == 0 and data["camera_usage"]["ring"] == 192 * 1024 * 1024 and data["camera_usage"]["memory"] > 0


async def test_a_test_image_over_websocket(hass: HomeAssistant, hass_ws_client) -> None:
    fakes = await add_cameras(hass)
    entry = await setup_cameras(hass, cameras=[assign(HALL)])
    client = await hass_ws_client(hass)
    ask = {"type": f"{DOMAIN}/test_camera", "entry_id": entry.entry_id, "camera": HALL}
    assert (await ws(client, **ask))["error"]["code"] == "no_recipients"
    calls = async_mock_service(hass, "notify", "mobile_app_handy")
    (await async_get_settings(hass)).notify["alarm_targets"] = ["notify.mobile_app_handy"]
    assert (await ws(client, **ask))["result"] == {"ok": True, "targets": ["notify.mobile_app_handy"]}
    await hass.async_block_till_done()
    assert calls[0].data["title"] == "Camera Flur" and calls[0].data["message"].startswith("Test image, ")
    assert (await ws(client, **{**ask, "camera": ENTRANCE}))["error"]["code"] == "not_found"  # nicht in dieser Anlage
    fakes[HALL].mode = "none"
    assert (await ws(client, **ask))["error"]["code"] == "camera_failed"
    fakes[HALL]._attr_is_on = False
    assert (await ws(client, **ask))["error"]["code"] == "camera_off"
    # Die Adresse des letzten Bilds: für "Kein Bild" im Panel
    status = (await ws(client, type=f"{DOMAIN}/data"))["result"]["systems"][0]["camera_status"][HALL]
    assert "authSig=" in status["last_url"] and status["off"]


async def test_the_test_image_goes_where_the_image_of_an_alarm_goes(hass: HomeAssistant, hass_ws_client) -> None:
    """Bis 2.48.0 ging das Testbild immer an die Empfänger der Meldungsart, auch wenn jeder Ablauf eigene hat: dort wartete niemand darauf."""
    step = {"type": "notify", "title": "", "message": "", "targets": ["notify.mobile_app_eins"]}
    group = {"type": "group", "name": "", "steps": [{**step, "targets": ["notify.mobile_app_zwei"]}]}
    off = {**step, "targets": ["notify.mobile_app_aus"], "off": True}
    calls = {name: async_mock_service(hass, "notify", f"mobile_app_{name}") for name in ("eins", "zwei", "aus", "immer", "standard")}
    await add_cameras(hass)
    workflows = {"home": [step], "away": [step, off, group], "always": [{**step, "targets": ["notify.mobile_app_immer"]}]}
    entry = await setup_cameras(hass, cameras=[assign(HALL)], workflows=workflows)
    (await async_get_settings(hass)).notify["alarm_targets"] = ["notify.mobile_app_standard"]
    client = await hass_ws_client(hass)
    ask = {"type": f"{DOMAIN}/test_camera", "entry_id": entry.entry_id, "camera": HALL}
    want = ["notify.mobile_app_eins", "notify.mobile_app_zwei", "notify.mobile_app_immer"]
    assert (await ws(client, type=f"{DOMAIN}/data"))["result"]["systems"][0]["camera_targets"] == want  # das Panel zeigt, an wen es geht
    assert (await ws(client, **ask))["result"]["targets"] == want
    await hass.async_block_till_done()
    assert {name: len(c) for name, c in calls.items()} == {"eins": 1, "zwei": 1, "aus": 0, "immer": 1, "standard": 0}
    # Ein Modus ohne eigenen Push-Schritt meldet an die Empfänger der Art "Alarm": dann bekommen auch sie das Bild
    hass.config_entries.async_update_entry(entry, options={**entry.options, "workflows": {"home": [step]}})
    await hass.async_block_till_done()
    assert (await ws(client, **ask))["result"]["targets"] == ["notify.mobile_app_eins", "notify.mobile_app_standard"]
    await hass.async_block_till_done()
    assert {name: len(c) for name, c in calls.items()} == {"eins": 2, "zwei": 1, "aus": 0, "immer": 1, "standard": 1}
    # Im Panel gewählt: genau dorthin, auch wer sonst kein Bild bekommt; ein Dienst, den es nicht gibt, zählt nicht
    chosen = await ws(client, **ask, targets=["notify.mobile_app_aus", "notify.mobile_app_weg"])
    await hass.async_block_till_done()
    assert chosen["result"]["targets"] == ["notify.mobile_app_aus"] and len(calls["aus"]) == 1 and len(calls["eins"]) == 2
    assert (await ws(client, **ask, targets=["notify.mobile_app_weg"]))["error"]["code"] == "no_recipients"
    for bad in ([], ["light.turn_on"], "notify.mobile_app_aus"):
        assert (await ws(client, **ask, targets=bad))["error"]["code"] == "invalid_format"


async def test_a_broken_state_never_stops_the_panel(hass: HomeAssistant, hass_ws_client, monkeypatch) -> None:
    await setup_cameras(hass, cameras=[])
    monkeypatch.setattr(cam.CameraEngine, "public", lambda _self: 1 / 0)
    answer = await ws(await hass_ws_client(hass), type=f"{DOMAIN}/data")
    assert answer["success"] and answer["result"]["systems"][0]["camera_status"] == {}


# ----- Prüfung der Werte und Backup -----


@pytest.mark.parametrize("bad", [
    "x", [5], [{"entity_id": HALL}], [{**assign(HALL), "all": 1}], [{**assign(HALL), "check": None}], [{**assign(HALL), "past": 0}], [{**assign(HALL), "sensors": "x"}],
    [assign("camera.Gross")], [assign("camera.x\n")], [assign(HALL, [])], [assign(HALL, ["light.x"])], [assign(f"camera.k{i}") for i in range(21)],
])
def test_invalid_cameras_are_refused(bad) -> None:
    with pytest.raises(vol.Invalid):
        valid_cameras(bad)


def test_valid_cameras_are_cleaned() -> None:
    assert valid_cameras([{**assign(HALL), "sensors": [WINDOW]}, assign(ENTRANCE, [WINDOW, WINDOW])]) == [assign(HALL), assign(ENTRANCE, [WINDOW])]


@pytest.mark.parametrize("bad", ["x", {"unbekannt": 1}, {"push": True}, {"push_count": 3}, {"every": 3}, {"every": True}, {"every": "1"}, {"every": 1.5}, {"past": 1}, {"save": 1}, {"past_seconds": 31}, {"seconds": 10**9}])
def test_invalid_camera_settings_are_refused(bad) -> None:
    with pytest.raises(vol.Invalid):
        valid_camera_settings(bad)


def test_settings_saved_by_2_48_stay_valid_without_the_storage_limit() -> None:
    """Der Speicherplatz kam mit 2.49.0: eine gespeicherte Anlage und ein Backup von 2.48 kennen ihn nicht und nehmen den Standard, alles andere bleibt."""
    old = {**{k: v for k, v in DEFAULT_CAMERA_SETTINGS.items() if k != "max_mb"}, "seconds": 300, "past_seconds": 60}
    wanted = {**DEFAULT_CAMERA_SETTINGS, "seconds": 300, "past_seconds": 60}
    assert DEFAULT_CAMERA_SETTINGS["max_mb"] == 500
    assert cam.settings_of({"camera_settings": old}) == wanted == valid_camera_settings(old)


@pytest.mark.parametrize(("old", "new"), [
    ({"save": True, "past": True}, {"past": True, "past_seconds": 60}),
    ({"save": True, "past": False}, {"past": True, "past_seconds": 0}),  # Bilder ab dem Alarm, wie bisher, die Kamera sendet nicht laufend
    ({"save": False, "past": True}, {"past": False, "past_seconds": 60}),  # wer keine Bilder gespeichert haben wollte, bekommt auch jetzt keine
    ({"save": False, "past": False}, {"past": False, "past_seconds": 60}),
])
def test_saving_became_part_of_pastvision(old, new) -> None:
    """Der eigene Schalter zum Speichern entfiel mit 2.50.0: gespeicherte Anlagen und Backups von 2.48 und 2.49 behalten ihr Verhalten."""
    stored = {**DEFAULT_CAMERA_SETTINGS, "every": 0.5, "past_seconds": 60, **old}
    wanted = {**DEFAULT_CAMERA_SETTINGS, "every": 0.5, **new}
    assert cam.settings_of({"camera_settings": stored}) == wanted == valid_camera_settings(stored)
    assert "save" not in wanted and stored["save"] is old["save"]  # das Original bleibt unberührt


def test_missing_camera_settings_take_the_default() -> None:
    assert valid_camera_settings({}) == DEFAULT_CAMERA_SETTINGS
    assert valid_camera_settings({"every": 0.5})["every"] == 0.5
    assert type(valid_camera_settings({"every": 2.0})["every"]) is int  # gespeichert ist immer die Stufe selbst


async def test_backup_carries_the_choice_never_the_images(hass: HomeAssistant) -> None:
    """Zuordnung und Einstellungen stehen im Backup und kommen zurück; Bilder nie. Ein ungültiger Wert lehnt das Ganze ab."""
    from custom_components.alarmageddon import backup

    await add_cameras(hass)
    wanted = [assign(HALL), assign(ENTRANCE, [FRONT_DOOR])]
    entry = await setup_cameras(hass, cameras=wanted, settings={"every": 10})
    record = dt_util.utcnow().isoformat()
    await hass.data[DATA_CAMERA_IMAGES].async_add(entry.entry_id, record, HALL, 0, b"\xff\xd8\xff" + b"GEHEIMESBILD" * 5)
    data = json.loads(json.dumps(await backup.async_export(hass, "2.48.0")))
    options = data["systems"][0]["options"]
    assert options["cameras"] == wanted and options["camera_settings"]["every"] == 10
    assert "GEHEIMESBILD" not in str(data) and "alarmageddon_cameras" not in str(data)
    hass.config_entries.async_update_entry(entry, options={k: v for k, v in entry.options.items() if k not in ("cameras", "camera_settings")})
    await hass.async_block_till_done()
    assert entry.runtime_data.cameras.cameras == []
    await backup.async_restore(hass, await backup.async_validate(hass, data))
    await hass.async_block_till_done()
    assert cam.cameras_of(entry.options) == wanted and cam.settings_of(entry.options)["every"] == 10
    for key, value in (("cameras", [{**assign(HALL), "fremd": 1}]), ("camera_settings", {"every": 3})):
        broken = {**data, "systems": [{**data["systems"][0], "options": {**options, key: value}}]}
        with pytest.raises(vol.Invalid):
            await backup.async_validate(hass, broken)


# Ein Wert je Einstellung, der nicht der Standard ist: eine neue Einstellung fehlt hier und lässt den Test scheitern
OTHER_SETTINGS = {"every": 5, "seconds": 300, "keep_days": 90, "max_mb": 2048, "from_entry": False, "keep_entry": True, "check": False, "check_minutes": 180, "fails": 5,
                  "past": False, "past_always": False, "past_seconds": 120, "video": False}


async def test_everything_set_up_for_cameras_is_part_of_the_backup(hass: HomeAssistant) -> None:
    """
    Wunsch des Nutzers 2027-01-02: "dass die Kamera-Config Teil des Backups ist, einfach die Videos nicht". Alles zusammen: Zuordnung, Reihenfolge, die
    Schalter je Kamera, jede Einstellung, die Aktion "Kamerabilder ans Handy", Anzeigename und der Tab der Übersicht. Zurückgeholt in eine leere Anlage.
    """
    from custom_components.alarmageddon import backup, display_names

    assert set(OTHER_SETTINGS) == set(DEFAULT_CAMERA_SETTINGS) and not any(OTHER_SETTINGS[k] == v for k, v in DEFAULT_CAMERA_SETTINGS.items())
    await add_cameras(hass)
    wanted = [{**assign(HALL), "check": False, "past": True}, {**assign(ENTRANCE, [FRONT_DOOR]), "check": True, "past": False}]
    step = {"type": "camera", "cameras": [HALL], "images": 5, "gap": 10, "keep": True}
    entry = await setup_cameras(hass, cameras=wanted, settings=OTHER_SETTINGS)
    hass.config_entries.async_update_entry(entry, options={**entry.options, "workflows": {"away": [step]}})
    await hass.async_block_till_done()
    settings = await async_get_settings(hass)
    await display_names.async_set(hass, HALL, "Treppe oben")
    await settings.async_set_camera_tab(False)
    await hass.data[DATA_CAMERA_IMAGES].async_add(entry.entry_id, dt_util.utcnow().isoformat(), HALL, 0, b"\xff\xd8\xff" + b"GEHEIMESBILD" * 5)
    data = json.loads(json.dumps(await backup.async_export(hass, "2.54.0")))
    assert "GEHEIMESBILD" not in str(data) and "alarmageddon_cameras" not in str(data)

    hass.config_entries.async_update_entry(entry, options={k: v for k, v in entry.options.items() if k not in ("cameras", "camera_settings", "workflows")})
    await hass.async_block_till_done()
    await display_names.async_set(hass, HALL, None)
    await settings.async_set_camera_tab(True)
    await backup.async_restore(hass, await backup.async_validate(hass, data))
    await hass.async_block_till_done()
    assert cam.cameras_of(entry.options) == wanted and cam.settings_of(entry.options) == OTHER_SETTINGS
    assert [s for s in entry.options["workflows"]["away"] if s["type"] == "camera"] == [step]
    assert camera_label(hass, HALL) == "Camera Treppe oben" and settings.camera_tab is False


async def test_the_camera_tab_is_on_until_someone_hides_it(hass: HomeAssistant, hass_ws_client, hass_storage) -> None:
    """
    Wunsch des Nutzers 2027-01-02: "Kamera-Tab anzeigen, Default ein, und man soll ihn ausschalten können, obwohl man Kameras hat". Ein Wert für alle
    Anlagen; ein Backup von früher kennt ihn nicht und lässt ihn, wie er ist; Zurücksetzen der gemeinsamen Daten zeigt ihn wieder.
    """
    from custom_components.alarmageddon import backup

    await add_cameras(hass)
    entry = await setup_cameras(hass, cameras=[assign(HALL)])
    runtime = entry.runtime_data
    client = await hass_ws_client(hass)

    async def shown() -> bool:
        return (await ws(client, type=f"{DOMAIN}/data"))["result"]["display"]["camera_tab"]

    assert await shown() is True
    assert (await ws(client, type=f"{DOMAIN}/save_display", camera_tab=False))["result"]["display"]["camera_tab"] is False
    assert await shown() is False and hass_storage["alarmageddon.settings"]["data"]["camera_tab"] is False
    assert entry.runtime_data is runtime  # nicht neu geladen: PastVision behält seine Bilder
    for bad in ("nein", 0, None):
        assert not (await ws(client, type=f"{DOMAIN}/save_display", camera_tab=bad))["success"]
    old = json.loads(json.dumps(await backup.async_export(hass, "2.53.0")))
    del old["settings"]["camera_tab"]
    settings = await async_get_settings(hass)
    for foreign in ({}, {"camera_tab": None}, {"camera_tab": "ja"}):  # von früher oder beschädigt: der Tab bleibt, wie er ist
        await backup.async_restore(hass, await backup.async_validate(hass, {**old, "settings": {**old["settings"], **foreign}}))
        await hass.async_block_till_done()
        assert settings.camera_tab is False, foreign
    await settings.async_reset_shared()
    assert settings.camera_tab is True


async def test_a_display_name_of_a_camera_counts_everywhere(hass: HomeAssistant, hass_ws_client) -> None:
    """
    Wunsch des Nutzers 2027-01-01 (2.49.0): "einen Anzeigenamen festlegen … gleiches Prinzip wie bei den Sensoren, gilt überall in Alarmageddon". Panel,
    Meldung, Protokoll und Wartungszeile nennen ihn; mit ausgeschaltetem "Anzeigenamen verwenden" gilt wieder der Name von Home Assistant.
    """
    await add_cameras(hass)
    entry = await setup_cameras(hass, cameras=[assign(HALL)])
    client = await hass_ws_client(hass)
    calls = async_mock_service(hass, "notify", "mobile_app_handy")
    (await async_get_settings(hass)).notify["alarm_targets"] = ["notify.mobile_app_handy"]

    async def names() -> dict:
        return (await ws(client, type=f"{DOMAIN}/data"))["result"]["camera_names"]

    assert await names() == {HALL: {"name": "Flur", "real": "Flur", "alias": None}}
    for entity_id, name in ((HALL, " Treppe   oben "), (ENTRANCE, "Haustür")):
        assert (await ws(client, type=f"{DOMAIN}/set_display_name", entity_id=entity_id, name=name))["success"]
    # Auch eine Kamera, die noch zu keiner Anlage gehört, steht unter ihrem Anzeigenamen in der Auswahl
    assert await names() == {HALL: {"name": "Treppe oben", "real": "Flur", "alias": "Treppe oben"}, ENTRANCE: {"name": "Haustür", "real": "Eingang", "alias": "Haustür"}}
    assert camera_label(hass, HALL) == "Camera Treppe oben" and entry.runtime_data.cameras.name(HALL) == "Treppe oben"
    await ws(client, type=f"{DOMAIN}/test_camera", entry_id=entry.entry_id, camera=HALL)
    await hass.async_block_till_done()
    assert calls[-1].data["title"] == "Camera Treppe oben"
    await ws(client, type=f"{DOMAIN}/save_display", use_display_names=False)
    assert (await names())[HALL] == {"name": "Flur", "real": "Flur", "alias": "Treppe oben"} and camera_label(hass, HALL) == "Camera Flur"
    await ws(client, type=f"{DOMAIN}/save_display", use_display_names=True)
    assert (await ws(client, type=f"{DOMAIN}/set_display_name", entity_id=HALL, name=""))["success"]
    assert (await names())[HALL] == {"name": "Flur", "real": "Flur", "alias": None}


async def test_the_display_name_of_a_camera_is_part_of_the_backup(hass: HomeAssistant) -> None:
    from custom_components.alarmageddon import backup, display_names

    await add_cameras(hass)
    await setup_cameras(hass, cameras=[assign(HALL)])
    await display_names.async_set(hass, HALL, "Treppe oben")
    data = json.loads(json.dumps(await backup.async_export(hass, "2.49.0")))
    await display_names.async_set(hass, HALL, None)
    assert camera_label(hass, HALL) == "Camera Flur"
    await backup.async_restore(hass, await backup.async_validate(hass, data))
    await hass.async_block_till_done()
    assert camera_label(hass, HALL) == "Camera Treppe oben"
