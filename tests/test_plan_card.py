"""
Dashboard-Karte "Plan" (1.151.0, Wunsch und Entscheide des Nutzers vom 2026-12-05): der Plan einer Anlage als reine Ansicht auf dem Dashboard, auch
für Benutzer ohne Administratorrechte, aber nur, wenn die Anlage ihn freigegeben hat (Schalter je Anlage, Standard aus).

Der Befehl `plan_view` ist der einzige ohne `require_admin`. Darum prüft diese Datei jede Bedingung einzeln: ohne Schalter nichts, mit Schalter nur
diese Anlage, in jedem anderen Fall dieselbe Antwort "nicht gefunden"; die Antwort trägt nur, was die Karte zum Zeichnen braucht. Dasselbe gilt für
die Bilder des Plans. Die Karte selbst läuft im Browser (tests/panel/suites/plancard-e2e.mjs).
"""

from __future__ import annotations

import itertools
import json
from typing import Any

import pytest
from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.alarmageddon.code import hash_code
from custom_components.alarmageddon.config_flow import default_options
from custom_components.alarmageddon.const import ACCENTS, CONF_PLAN_CARD, DATA_PLANS, DOMAIN

from .conftest import ALARM, FRONT_DOOR, MOTION, WINDOW, options, setup_alarm
from .test_alarm import state
from .test_maintenance import BAT_WINDOW, _device
from .test_plans import floor, png, room, upload

GARAGE = "alarm_control_panel.garage"
GARAGE_DOOR = "binary_sensor.garagentor"
STRANGER = "binary_sensor.fremder_sensor"
# Was die Karte zum Zeichnen braucht, und nichts sonst
ANSWER_KEYS = {"name", "accent", "shared", "tag", "rev", "floors", "images", "sensors", "battery_threshold", "battery_levels"}
SENSOR_KEYS = {"name", "device_class", "unit", "battery"}
_ids = itertools.count(1)


async def _ws(client, **msg: Any) -> dict[str, Any]:
    await client.send_json({"id": next(_ids), **msg})
    return await client.receive_json()


async def _view(client, entity_id: str = ALARM) -> dict[str, Any]:
    return await _ws(client, type=f"{DOMAIN}/plan_view", entity_id=entity_id)


def _refused(reply: dict[str, Any]) -> bool:
    """Jede Ablehnung sieht gleich aus: sie verrät nie, ob es die Anlage gibt oder nur der Schalter aus ist."""
    return reply["success"] is False and reply["error"] == {"code": "not_found", "message": "Unknown alarm system"}


async def _plan(hass: HomeAssistant, entry, floors: list | None = None, image: bool = False) -> str | None:
    """Der Anlage einen Plan geben (wie das Panel über save_plans); mit `image` trägt das Stockwerk ein Bild, dessen Kennung zurückkommt."""
    registry = hass.data[DATA_PLANS]
    image_id = (await registry.async_add_image(png(1000, 700, pad=len(entry.entry_id))))["id"] if image else None
    floors = floors or [floor(image=image_id, marks=[{"e": WINDOW, "x": 100, "y": 200}, {"e": FRONT_DOOR, "x": 300, "y": 200, "name": "Eingang"}], rooms=[room(sensors=[WINDOW, MOTION])])]
    await registry.async_save(entry.entry_id, floors, registry.rev_of(entry.entry_id))
    return image_id


async def _garage(hass: HomeAssistant, **overrides: Any) -> MockConfigEntry:
    hass.states.async_set(GARAGE_DOOR, "off")
    entry = MockConfigEntry(domain=DOMAIN, title="Garage", data={"name": "Garage"}, options=options(zone_home=[GARAGE_DOOR], zone_away=[GARAGE_DOOR], zone_night=[], entry_sensors=[], **overrides))
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


# ----- Der Schalter: Standard aus, streng geprüft, gespeichert -----


async def test_the_switch_is_off_by_default_and_the_panel_is_told(hass: HomeAssistant, hass_ws_client) -> None:
    assert default_options()[CONF_PLAN_CARD] is False
    entry = await setup_alarm(hass)
    assert entry.options[CONF_PLAN_CARD] is False
    data = (await _ws(await hass_ws_client(hass), type=f"{DOMAIN}/data"))["result"]
    assert data["systems"][0]["plan_card"] is False


async def test_save_system_stores_the_switch_and_the_panel_reads_it_back(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await setup_alarm(hass)
    client = await hass_ws_client(hass)
    saved = await _ws(client, type=f"{DOMAIN}/save_system", entry_id=entry.entry_id, plan_card=True)
    assert saved["success"] and saved["result"]["reload"] is True
    await hass.async_block_till_done()
    assert entry.options[CONF_PLAN_CARD] is True
    assert (await _ws(client, type=f"{DOMAIN}/data"))["result"]["systems"][0]["plan_card"] is True
    # Andere Einstellungen speichern lässt den Schalter, wie er ist
    assert (await _ws(client, type=f"{DOMAIN}/save_system", entry_id=entry.entry_id, night_enabled=True))["success"]
    await hass.async_block_till_done()
    assert entry.options[CONF_PLAN_CARD] is True
    assert (await _ws(client, type=f"{DOMAIN}/save_system", entry_id=entry.entry_id, plan_card=False))["success"]
    await hass.async_block_till_done()
    assert entry.options[CONF_PLAN_CARD] is False and state(hass) == AlarmControlPanelState.DISARMED


@pytest.mark.parametrize("bad", ["yes", "true", 1, 0, None, [True], {"on": True}])
async def test_save_system_takes_only_yes_or_no(hass: HomeAssistant, hass_ws_client, bad: Any) -> None:
    """Nie ein anderer Wert: er stünde in den Optionen und könnte den Plan freigeben."""
    entry = await setup_alarm(hass)
    reply = await _ws(await hass_ws_client(hass), type=f"{DOMAIN}/save_system", entry_id=entry.entry_id, plan_card=bad)
    assert reply["success"] is False and reply["error"]["code"] == "invalid_format"
    assert entry.options[CONF_PLAN_CARD] is False


async def test_only_an_administrator_can_switch_it_on(hass: HomeAssistant, hass_ws_client, hass_read_only_access_token) -> None:
    entry = await setup_alarm(hass)
    reader = await hass_ws_client(hass, hass_read_only_access_token)
    reply = await _ws(reader, type=f"{DOMAIN}/save_system", entry_id=entry.entry_id, plan_card=True)
    assert reply["success"] is False and reply["error"]["code"] == "unauthorized"
    assert entry.options[CONF_PLAN_CARD] is False


# ----- plan_view: wer den Plan bekommt -----


async def test_an_administrator_always_gets_the_plan_and_only_what_the_card_draws(hass: HomeAssistant, hass_ws_client) -> None:
    _device(hass, WINDOW, BAT_WINDOW)
    hass.states.async_set(BAT_WINDOW, "80")
    hass.states.async_set(WINDOW, "off", {"device_class": "window", "friendly_name": "Fenster Küche"})
    code_hash, salt = hash_code("1234")
    entry = await setup_alarm(hass, codes=[{"id": "c1", "name": "Anna", "user_id": None, "hash": code_hash, "salt": salt}], accent="teal")
    image = await _plan(hass, entry, image=True)
    registry = hass.data[DATA_PLANS]
    reply = await _view(await hass_ws_client(hass))
    assert reply["success"], reply
    got = reply["result"]
    assert set(got) == ANSWER_KEYS
    assert (got["name"], got["accent"], got["shared"], got["battery_threshold"]) == ("Haus", "teal", False, 20)
    assert (got["rev"], got["tag"]) == (registry.rev_of(entry.entry_id), registry.tag) and got["floors"] == registry.floors_of(entry.entry_id)
    # Bilder: nur Masse und Adresse, nie Dateiname, Endung oder Grösse der Datei
    assert got["images"] == {image: {"w": 1000, "h": 700, "url": f"/api/alarmageddon/plan_images/{image}"}}
    # Sensoren: jeder, der auf dem Plan vorkommt (Symbol oder Form), mit genau diesen Angaben
    assert set(got["sensors"]) == {WINDOW, FRONT_DOOR, MOTION} and all(set(item) == SENSOR_KEYS for item in got["sensors"].values())
    assert got["sensors"][WINDOW] == {"name": "Fenster Küche", "device_class": "window", "unit": None, "battery": BAT_WINDOW}
    # Nie Optionen, Codes oder Kennungen der Anlage
    text = json.dumps(got)
    for secret in (code_hash, salt, "1234", entry.entry_id, "zone_home", "codes", "entry_sensors", "exit_delay"):
        assert secret not in text, secret


async def test_the_3d_model_reaches_the_card_only_as_far_as_it_needs_it(hass: HomeAssistant, hass_ws_client, hass_read_only_access_token) -> None:
    """
    Review SEC-20: die Karte zeichnet nur 2D; vom 3D-Modell braucht sie, was die Kennung einer gemerkten Ansicht bildet (plan.js viewSig). Verknüpfungen
    mit längst entfernten Sensoren, Korrekturen und Möbel gehen nie an einen Benutzer ohne Administratorrechte. Gespeichert bleibt alles.
    """
    entry = await setup_alarm(hass, **{CONF_PLAN_CARD: True})
    await _plan(hass, entry, image=True)
    registry = hass.data[DATA_PLANS]
    needed = {"on": True, "std": "2d", "cam": {"a": 10, "t": 40, "z": 1000}}
    floors = [dict(f) for f in registry.floors_of(entry.entry_id)]
    floors[0]["model"] = {**needed, "links": [[STRANGER, 100, 100]], "scale": [0, 0, 500, 0, 600], "ops": [[100, 100, 200, 200, "bed"]]}
    await registry.async_save(entry.entry_id, floors, registry.rev_of(entry.entry_id))
    stored = json.dumps(registry.systems)
    got = (await _view(await hass_ws_client(hass, hass_read_only_access_token)))["result"]["floors"][0]
    assert got["model"] == needed and STRANGER not in json.dumps(got)
    saved = registry.floors_of(entry.entry_id)[0]
    assert {k: v for k, v in got.items() if k != "model"} == {k: v for k, v in saved.items() if k != "model"}
    assert json.dumps(registry.systems) == stored and saved["model"]["links"] == [[STRANGER, 100, 100]]
    assert registry.payload()["systems"][entry.entry_id]["floors"][0]["model"]["links"], "das Panel bekommt das ganze Modell"


async def test_the_accent_is_only_ever_a_known_key(hass: HomeAssistant, hass_ws_client) -> None:
    """Ein Wert in den Optionen, den es nicht (mehr) gibt, käme sonst als Farbe in die Karte."""
    await setup_alarm(hass, accent="red; background: url(x)")
    got = (await _view(await hass_ws_client(hass)))["result"]
    assert got["accent"] == "ha" and got["accent"] in ACCENTS


async def test_without_the_switch_a_normal_user_gets_nothing(hass: HomeAssistant, hass_ws_client, hass_read_only_access_token) -> None:
    entry = await setup_alarm(hass)
    await _plan(hass, entry)
    reader = await hass_ws_client(hass, hass_read_only_access_token)
    refused = await _view(reader)
    assert _refused(refused)
    # Dieselbe Antwort wie für eine Entität, die es nicht gibt
    assert (await _view(reader, "alarm_control_panel.gibt_es_nicht"))["error"] == refused["error"]


@pytest.mark.parametrize("stored", ["yes", 1, "true", None, [True]])
async def test_only_a_real_yes_in_the_options_shares_the_plan(hass: HomeAssistant, hass_ws_client, hass_client_no_auth, hass_read_only_access_token, stored: Any) -> None:
    """Ein beschädigter oder von Hand geänderter Wert gibt nie frei: weder den Plan noch seine Bilder."""
    entry = await setup_alarm(hass, **{CONF_PLAN_CARD: stored})
    image = await _plan(hass, entry, image=True)
    assert _refused(await _view(await hass_ws_client(hass, hass_read_only_access_token)))
    reply = await (await hass_client_no_auth()).get(f"/api/alarmageddon/plan_images/{image}", headers={"Authorization": f"Bearer {hass_read_only_access_token}"})
    assert reply.status == 401


async def test_with_the_switch_a_normal_user_gets_this_plan_and_no_other(hass: HomeAssistant, hass_ws_client, hass_read_only_access_token) -> None:
    haus = await setup_alarm(hass, **{CONF_PLAN_CARD: True})
    garage = await _garage(hass)
    await _plan(hass, haus)
    await _plan(hass, garage, [floor("fl_00000000000a", name="Garagenboden", marks=[{"e": GARAGE_DOOR, "x": 10, "y": 10}])])
    reader = await hass_ws_client(hass, hass_read_only_access_token)
    reply = await _view(reader)
    assert reply["success"], reply
    got = reply["result"]
    assert set(got) == ANSWER_KEYS and got["shared"] is True and got["name"] == "Haus"
    assert [f["name"] for f in got["floors"]] == ["Erdgeschoss"] and set(got["sensors"]) == {WINDOW, FRONT_DOOR, MOTION}
    assert "Garage" not in json.dumps(got) and GARAGE_DOOR not in json.dumps(got) and garage.entry_id not in json.dumps(got)
    # Die Garage hat den Schalter nicht: ihr Plan bleibt dem Benutzer verborgen, der Administrator sieht ihn
    assert _refused(await _view(reader, GARAGE))
    admin = (await _view(await hass_ws_client(hass), GARAGE))["result"]
    assert [f["name"] for f in admin["floors"]] == ["Garagenboden"] and admin["shared"] is False


async def test_switching_off_takes_the_plan_away_again(hass: HomeAssistant, hass_ws_client, hass_read_only_access_token) -> None:
    entry = await setup_alarm(hass, **{CONF_PLAN_CARD: True})
    await _plan(hass, entry)
    reader = await hass_ws_client(hass, hass_read_only_access_token)
    assert (await _view(reader))["success"]
    assert (await _ws(await hass_ws_client(hass), type=f"{DOMAIN}/save_system", entry_id=entry.entry_id, plan_card=False))["success"]
    await hass.async_block_till_done()
    assert _refused(await _view(reader))


@pytest.mark.parametrize("admin", [True, False], ids=["Administrator", "Benutzer"])
async def test_foreign_unloaded_and_wrong_entities_are_refused(hass: HomeAssistant, hass_ws_client, hass_read_only_access_token, admin: bool) -> None:
    """Unbekannte Entität, Anlage einer anderen Integration, nicht geladene Anlage, eine andere Entität derselben Anlage: immer "nicht gefunden"."""
    await setup_alarm(hass, **{CONF_PLAN_CARD: True})
    other = MockConfigEntry(domain="andere_integration", title="Fremd", data={}, options={CONF_PLAN_CARD: True})
    other.add_to_hass(hass)
    other.mock_state(hass, ConfigEntryState.LOADED)
    foreign = er.async_get(hass).async_get_or_create("alarm_control_panel", "andere_integration", "fremd_1", config_entry=other, suggested_object_id="fremd").entity_id
    garage = await _garage(hass, **{CONF_PLAN_CARD: True})
    await _plan(hass, garage, [floor(marks=[{"e": GARAGE_DOOR, "x": 10, "y": 10}])])
    client = await (hass_ws_client(hass) if admin else hass_ws_client(hass, hass_read_only_access_token))
    assert (await _view(client, GARAGE))["success"]
    assert await hass.config_entries.async_unload(garage.entry_id)
    await hass.async_block_till_done()
    assert garage.state is ConfigEntryState.NOT_LOADED
    for entity_id in ("alarm_control_panel.gibt_es_nicht", "", "nix", foreign, GARAGE, "sensor.haus_status", WINDOW):
        assert _refused(await _view(client, entity_id)), entity_id
    assert (await _view(client))["success"], "die eigene, geladene Anlage bleibt erreichbar"


async def test_a_placed_sensor_the_system_no_longer_knows_is_not_described(hass: HomeAssistant, hass_ws_client, hass_read_only_access_token) -> None:
    """Der Plan nennt einen Sensor, der nicht (mehr) zur Anlage gehört: über ihn erfährt die Karte nichts (kein Name, keine Batterie)."""
    hass.states.async_set(STRANGER, "off", {"friendly_name": "Tresor im Arbeitszimmer", "device_class": "door"})
    entry = await setup_alarm(hass, **{CONF_PLAN_CARD: True})
    await _plan(hass, entry, [floor(marks=[{"e": WINDOW, "x": 1, "y": 1}, {"e": STRANGER, "x": 5, "y": 5}], rooms=[room(sensors=[STRANGER])])])
    got = (await _view(await hass_ws_client(hass, hass_read_only_access_token)))["result"]
    assert set(got["sensors"]) == {WINDOW} and "Tresor" not in json.dumps(got)


async def test_a_system_without_a_plan_answers_with_an_empty_one(hass: HomeAssistant, hass_ws_client, hass_read_only_access_token) -> None:
    await setup_alarm(hass, **{CONF_PLAN_CARD: True})
    got = (await _view(await hass_ws_client(hass, hass_read_only_access_token)))["result"]
    assert set(got) == ANSWER_KEYS and (got["floors"], got["images"], got["sensors"], got["rev"]) == ([], {}, {}, 0)


async def test_the_command_only_reads(hass: HomeAssistant, hass_ws_client, hass_read_only_access_token) -> None:
    """Der Plan zeigt nur an: der Abruf ändert weder Plan noch Revision noch Zustand oder Optionen der Anlage."""
    entry = await setup_alarm(hass, **{CONF_PLAN_CARD: True})
    await _plan(hass, entry)
    registry = hass.data[DATA_PLANS]
    before = (registry.rev_of(entry.entry_id), json.dumps(registry.floors_of(entry.entry_id)), dict(entry.options), state(hass))
    reader = await hass_ws_client(hass, hass_read_only_access_token)
    for _ in range(3):
        assert (await _view(reader))["success"]
    await hass.async_block_till_done()
    assert (registry.rev_of(entry.entry_id), json.dumps(registry.floors_of(entry.entry_id)), dict(entry.options), state(hass)) == before


# ----- Bilder des Plans -----


async def test_images_only_for_a_shared_plan_and_never_without_a_login(hass: HomeAssistant, hass_client, hass_client_no_auth, hass_read_only_access_token) -> None:
    haus = await setup_alarm(hass, **{CONF_PLAN_CARD: True})
    garage = await _garage(hass)
    shared = await _plan(hass, haus, image=True)
    hidden = (await hass.data[DATA_PLANS].async_add_image(png(800, 600)))["id"]
    await _plan(hass, garage, [floor("fl_00000000000a", image=hidden)])
    waiting = (await hass.data[DATA_PLANS].async_add_image(png(640, 480)))["id"]  # hochgeladen, von keinem Plan genannt
    anonymous = await hass_client_no_auth()
    reader = {"Authorization": f"Bearer {hass_read_only_access_token}"}
    url = "/api/alarmageddon/plan_images/"
    # Ohne Anmeldung nie, auch nicht das freigegebene
    for image in (shared, hidden, waiting):
        assert (await anonymous.get(url + image)).status == 401
    # Benutzer ohne Administratorrechte: nur das Bild des freigegebenen Plans, mit denselben Kopfzeilen wie für Administratoren
    got = await anonymous.get(url + shared, headers=reader)
    assert got.status == 200 and await got.read() == png(1000, 700, pad=len(haus.entry_id))
    assert got.headers["Content-Type"] == "image/png" and got.headers["X-Content-Type-Options"] == "nosniff"
    assert got.headers["Content-Security-Policy"] == "default-src 'none'; sandbox" and "no-store" in got.headers["Cache-Control"]
    # Alles andere wie bisher 401, ob es das Bild gibt oder nicht (die Antwort verrät es nicht)
    answers = set()
    for image in (hidden, waiting, "plan_ffffffffffff", "kein_bild"):
        reply = await anonymous.get(url + image, headers=reader)
        answers.add((reply.status, await reply.text()))
    assert len(answers) == 1 and next(iter(answers))[0] == 401
    # Hochladen bleibt Administratoren vorbehalten
    assert (await upload(anonymous, png(), headers=reader)).status == 401
    # Der Administrator sieht weiter jedes Bild
    admin = await hass_client()
    for image in (shared, hidden, waiting):
        assert (await admin.get(url + image)).status == 200


async def test_an_image_two_plans_share_is_shown_as_soon_as_one_of_them_is_shared(hass: HomeAssistant, hass_client_no_auth, hass_read_only_access_token) -> None:
    """Die Bilder sind gemeinsam: dasselbe Bild in einem freigegebenen und einem nicht freigegebenen Plan ist dasselbe Bild."""
    haus = await setup_alarm(hass)
    garage = await _garage(hass)
    image = await _plan(hass, haus, image=True)
    await _plan(hass, garage, [floor("fl_00000000000a", image=image)])
    client = await hass_client_no_auth()
    reader = {"Authorization": f"Bearer {hass_read_only_access_token}"}
    assert (await client.get(f"/api/alarmageddon/plan_images/{image}", headers=reader)).status == 401
    hass.config_entries.async_update_entry(garage, options={**garage.options, CONF_PLAN_CARD: True})
    await hass.async_block_till_done()
    assert (await client.get(f"/api/alarmageddon/plan_images/{image}", headers=reader)).status == 200


async def test_images_of_an_unloaded_system_and_after_switching_off_are_hidden_again(hass: HomeAssistant, hass_client_no_auth, hass_read_only_access_token) -> None:
    haus = await setup_alarm(hass, **{CONF_PLAN_CARD: True})
    garage = await _garage(hass, **{CONF_PLAN_CARD: True})
    first = await _plan(hass, haus, image=True)
    second = await _plan(hass, garage, image=True)
    client = await hass_client_no_auth()
    reader = {"Authorization": f"Bearer {hass_read_only_access_token}"}
    url = "/api/alarmageddon/plan_images/"
    assert [(await client.get(url + image, headers=reader)).status for image in (first, second)] == [200, 200]
    assert await hass.config_entries.async_unload(garage.entry_id)
    await hass.async_block_till_done()
    assert [(await client.get(url + image, headers=reader)).status for image in (first, second)] == [200, 401]
    hass.config_entries.async_update_entry(haus, options={**haus.options, CONF_PLAN_CARD: False})
    await hass.async_block_till_done()
    assert [(await client.get(url + image, headers=reader)).status for image in (first, second)] == [401, 401]


async def test_a_failure_while_looking_up_the_shared_images_means_no_image(hass: HomeAssistant, hass_client_no_auth, hass_read_only_access_token, monkeypatch: pytest.MonkeyPatch) -> None:
    entry = await setup_alarm(hass, **{CONF_PLAN_CARD: True})
    image = await _plan(hass, entry, image=True)

    def broken() -> set[str]:
        raise RuntimeError("kaputt")

    monkeypatch.setattr(hass.data[DATA_PLANS], "card_images", broken)
    reply = await (await hass_client_no_auth()).get(f"/api/alarmageddon/plan_images/{image}", headers={"Authorization": f"Bearer {hass_read_only_access_token}"})
    assert reply.status == 401


# ----- Backup, Wiederherstellen, Zurücksetzen -----


async def test_the_switch_is_in_the_backup_and_comes_back(hass: HomeAssistant, hass_ws_client) -> None:
    entry = await setup_alarm(hass, **{CONF_PLAN_CARD: True})
    client = await hass_ws_client(hass)
    exported = (await _ws(client, type=f"{DOMAIN}/export"))["result"]
    assert exported["systems"][0]["options"][CONF_PLAN_CARD] is True
    hass.config_entries.async_update_entry(entry, options={**entry.options, CONF_PLAN_CARD: False})
    await hass.async_block_till_done()
    result = await _ws(client, type=f"{DOMAIN}/import", data=exported)
    assert result["success"], result
    await hass.async_block_till_done()
    assert entry.options[CONF_PLAN_CARD] is True


@pytest.mark.parametrize("current", [True, False])
async def test_an_older_backup_without_the_switch_leaves_it_as_it_is(hass: HomeAssistant, hass_ws_client, hass_read_only_access_token, current: bool) -> None:
    """
    Ein Backup von vor 1.151.0 kennt den Schalter nicht: wie jede Option, die ein Backup nicht nennt, bleibt er, wie er ist. Es schaltet die Freigabe
    nie von selbst ein.
    """
    entry = await setup_alarm(hass, **{CONF_PLAN_CARD: current})
    client = await hass_ws_client(hass)
    exported = (await _ws(client, type=f"{DOMAIN}/export"))["result"]
    del exported["systems"][0]["options"][CONF_PLAN_CARD]
    result = await _ws(client, type=f"{DOMAIN}/import", data=exported)
    assert result["success"], result
    await hass.async_block_till_done()
    assert entry.options[CONF_PLAN_CARD] is current
    assert (await _view(await hass_ws_client(hass, hass_read_only_access_token)))["success"] is current


@pytest.mark.parametrize("bad", ["yes", 1, None, [True]])
async def test_a_backup_with_another_value_is_rejected(hass: HomeAssistant, hass_ws_client, bad: Any) -> None:
    entry = await setup_alarm(hass)
    client = await hass_ws_client(hass)
    exported = (await _ws(client, type=f"{DOMAIN}/export"))["result"]
    exported["systems"][0]["options"][CONF_PLAN_CARD] = bad
    reply = await _ws(client, type=f"{DOMAIN}/import", data=exported)
    assert reply["success"] is False and reply["error"]["code"] == "invalid_backup"
    assert entry.options[CONF_PLAN_CARD] is False


async def test_resetting_the_system_switches_it_off(hass: HomeAssistant, hass_ws_client, hass_read_only_access_token) -> None:
    entry = await setup_alarm(hass, **{CONF_PLAN_CARD: True})
    result = await _ws(await hass_ws_client(hass), type=f"{DOMAIN}/reset_system", entry_id=entry.entry_id)
    assert result["success"], result
    await hass.async_block_till_done()
    assert dict(entry.options) == default_options() and entry.options[CONF_PLAN_CARD] is False
    assert _refused(await _view(await hass_ws_client(hass, hass_read_only_access_token)))
