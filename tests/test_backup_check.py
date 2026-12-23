"""
Prüfen eines Backups vor Vorschau und Wiederherstellen (Review PERF-10): alles, was Home Assistant nicht braucht (Protokoll, Aufzeichnungen, Vorfälle,
Plan mit Bildern, Töne), läuft im Executor und je Durchgang genau einmal; was vom Stand von Home Assistant abhängt, prüft der Event-Loop danach, ohne
Unterbruch bis zum Wiederherstellen.
"""

from __future__ import annotations

import base64
import json
import threading
from typing import Any

import pytest
import voluptuous as vol
from homeassistant.core import HomeAssistant

from custom_components.alarmageddon import backup, plans as pl
from custom_components.alarmageddon.const import CONF_HOME_ENABLED, DATA_PLANS

from .conftest import WINDOW, setup_alarm
from .test_plans import _HASS, _with_plan, floor
from .test_replay import FLOORS

NOW = "2026-01-01T00:00:00+00:00"
HEAVY = ("valid_backup_events", "valid_backup_recordings", "valid_backup_incidents", "valid_backup_plans", "valid_backup_sounds")


@pytest.fixture(autouse=True)
def _remember_hass(hass: HomeAssistant):
    """Die Hilfen aus test_plans lesen den Plan der (ersten) Anlage."""
    _HASS[:] = [hass]
    yield
    _HASS.clear()


async def _full(hass: HomeAssistant) -> dict[str, Any]:
    """Ein Backup mit Protokoll, Alarm samt Abbild des Plans, Vorfall, Plan mit Bild und eigenem Ton."""
    data = json.loads(json.dumps(await backup.async_export(hass, "1")))
    system = data["systems"][0]
    system["log"] = {
        "events": [{"t": NOW, "kind": "armed", "mode": "home"}],
        "recordings": [{"id": NOW, "start": NOW, "end": "2026-01-01T00:01:00+00:00", "entries": [{"t": NOW, "kind": "state", "state": "triggered", "sensor": WINDOW}], "plan": {"floors": FLOORS}}],
        "incidents": [{"id": "v1", "start": NOW, "end": "2026-01-01T00:01:00+00:00", "samples": [[NOW, 1.0]]}],
    }
    data["settings"]["custom_sounds"] = [{"id": "custom_aaaaaaaaaaaa", "name": "Gong", "wav": base64.b64encode(b"RIFF").decode()}]
    return data


@pytest.fixture
def checks(monkeypatch) -> list[tuple[str, bool]]:
    """Welche der teuren Prüfungen liefen und ob im Event-Loop."""
    seen: list[tuple[str, bool]] = []
    loop_thread = threading.get_ident()

    def watch(module: Any, name: str) -> None:
        real = getattr(module, name)

        def checking(*args: Any, **kwargs: Any) -> Any:
            seen.append((name, threading.get_ident() == loop_thread))
            return real(*args, **kwargs)

        monkeypatch.setattr(module, name, checking)

    for name in HEAVY:
        watch(backup, name)
    watch(pl, "_decode_images")
    return seen


async def test_preview_and_restore_check_the_large_parts_once_and_outside_the_event_loop(hass: HomeAssistant, hass_client, hass_ws_client, checks) -> None:
    entry = await setup_alarm(hass)
    _client, ws, image = await _with_plan(hass, hass_client, hass_ws_client)
    registry = hass.data[DATA_PLANS]
    data = await _full(hass)
    await registry.async_reset(entry.entry_id)
    checks.clear()
    for dry_run in (True, False):
        await ws.send_json_auto_id({"type": "alarmageddon/import", "data": data, "dry_run": dry_run})
        answer = await ws.receive_json()
        assert answer["success"], answer
        assert sorted(checks) == sorted((name, False) for name in (*HEAVY, "valid_backup_plans", "_decode_images")), (
            "je Durchgang einmal (der Plan der Anlage und der gemeinsame älterer Backups), nie im Event-Loop"
        )
        checks.clear()
    assert registry.floors_of(entry.entry_id)[0]["image"] == image["id"] and (registry.dir / f"{image['id']}.png").exists()
    assert entry.runtime_data.recorder.recordings[0]["plan"]["floors"] and entry.runtime_data.incidents.incidents[0]["id"] == "v1"


async def test_both_ways_of_checking_give_the_same_result_and_the_same_errors(hass: HomeAssistant, hass_client, hass_ws_client) -> None:
    await setup_alarm(hass)
    await _with_plan(hass, hass_client, hass_ws_client)
    data = await _full(hass)
    checked = await backup.async_validate(hass, data)
    assert checked == backup.validate(data, hass)
    assert checked["systems"][0]["plan"]["floors"] and checked["systems"][0]["log"]["recordings"] and checked["custom_sounds"]

    def damaged(change) -> dict[str, Any]:
        copy = json.loads(json.dumps(data))
        change(copy)
        return copy

    wrong = {
        "not_a_backup": [[], {}, damaged(lambda d: d.update(format="x"))],
        "newer_version": [damaged(lambda d: d.update(version=99)), damaged(lambda d: d.update(version="1"))],
        "invalid_backup": [
            damaged(lambda d: d.update(systems=["x"])),
            damaged(lambda d: d["systems"][0].pop("title")),
            damaged(lambda d: d["systems"][0].update(options={"entry_delay": "x"})),
            damaged(lambda d: d["systems"][0].update(plan={"floors": [{"id": "x"}]})),
            damaged(lambda d: d["systems"][0]["plan"]["images"][0].update(data="x")),
            damaged(lambda d: d["settings"].update(plans="x")),
            damaged(lambda d: d["settings"].update(notify="x")),
        ],
    }
    for key, items in wrong.items():
        for item in items:
            with pytest.raises(vol.Invalid) as direct:
                backup.validate(item, hass)
            with pytest.raises(vol.Invalid) as split:
                await backup.async_validate(hass, item)
            assert str(direct.value.msg) == str(split.value.msg) == key


async def test_what_changes_while_the_backup_is_checked_still_counts(hass: HomeAssistant, hass_ws_client, monkeypatch) -> None:
    """Wird die Anlage scharf, während der Executor prüft, gilt das für das Wiederherstellen: ein Backup schaltet ihren Modus nie ab."""
    entry = await setup_alarm(hass)
    ws = await hass_ws_client(hass)
    data = json.loads(json.dumps(await backup.async_export(hass, "1")))
    data["systems"][0]["options"][CONF_HOME_ENABLED] = False
    real = backup.valid_backup_sounds
    reached, go_on = threading.Event(), threading.Event()

    def slow(raw: Any) -> Any:
        reached.set()
        assert go_on.wait(5)
        return real(raw)

    monkeypatch.setattr(backup, "valid_backup_sounds", slow)
    await ws.send_json_auto_id({"type": "alarmageddon/import", "data": data})
    await hass.loop.run_in_executor(None, reached.wait, 5)
    await hass.services.async_call("alarm_control_panel", "alarm_arm_home", {"entity_id": "alarm_control_panel.haus"}, blocking=True)
    assert str(entry.runtime_data.controller.state) in ("armed_home", "arming")
    go_on.set()
    answer = await ws.receive_json()
    assert not answer["success"] and answer["error"]["code"] == "mode_active"
    assert entry.options.get(CONF_HOME_ENABLED) is not False


async def test_a_plan_from_outside_is_never_taken_as_checked(hass: HomeAssistant) -> None:
    """Nur ein Ergebnis der Prüfung selbst gilt als geprüft; ein Plan, der so aussieht, wird beim Zurückholen geprüft."""
    entry = await setup_alarm(hass)
    registry = hass.data[DATA_PLANS]
    with pytest.raises(pl.PlanError):
        await registry.async_import(entry.entry_id, {"layout": pl.PLAN_LAYOUT, "floors": [{**floor(), "h": "kaputt"}], "images": [], "decoded": {}})
    assert registry.floors_of(entry.entry_id) == []
    # Das geprüfte Ergebnis bleibt eigenständig: der Plan der Anlage ändert sich weiter (Namen), ohne es zu verändern
    checked = pl.valid_backup_plans({"layout": pl.PLAN_LAYOUT, "floors": [floor(marks=[{"e": WINDOW, "x": 1, "y": 1}])], "images": []})
    await registry.async_import(entry.entry_id, checked)
    await registry.async_apply_names({WINDOW: "Küche"})
    assert registry.floors_of(entry.entry_id)[0]["marks"][0]["name"] == "Küche" and "name" not in checked["floors"][0]["marks"][0]
