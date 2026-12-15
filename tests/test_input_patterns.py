"""
Prüfungen von Eingaben mit regulären Ausdrücken (Review 2026-12-14, WS-10): `$` passt auch vor einem abschliessenden Zeilenumbruch, mit
`re.match` und `vol.Match` nahm so jede Prüfung "gültig\\n" an. Jedes Muster endet mit `\\Z`; hier je Muster ein gültiger Wert, der mit
angehängtem Zeilenumbruch abgelehnt wird.
"""

from __future__ import annotations

import re

import pytest
import voluptuous as vol

from custom_components.alarmageddon import healthcheck_log, panel, reception, schemas, selftest, sensor_history, settings, websocket_api
from custom_components.alarmageddon import custom_sounds, controller
from custom_components.alarmageddon.const import LOCK_RE

COMPILED = [
    (re.compile(LOCK_RE), "lock.haustuer"),
    (controller._LOCK, "lock.haustuer"),
    (custom_sounds.ID_RE, "custom_0123456789ab"),
    (healthcheck_log.BACKUP_SERVICE, "abc"),
    (panel._PANEL_FILE, "entry.js"),
    (reception.BACKUP_DEVICE, "dev_1"),
    (selftest.ENTITY_ID, "switch.sirene"),
    (sensor_history.STATS_ENTITY, "binary_sensor.tuer"),
    (settings.EXCLUDE_ENTITY_RE, "binary_sensor.tuer"),
    (settings.HEALTHCHECK_ID, "abc"),
    (settings.DISPLAY_ENTITY_RE, "sensor.temperatur"),
    (websocket_api.INCIDENT_ENTITY_RE, "sensor.temperatur"),
    (websocket_api.LOCK_ID, "lock.haustuer"),
]


@pytest.mark.parametrize(("pattern", "good"), COMPILED, ids=[p.pattern for p, _ in COMPILED])
def test_a_trailing_newline_never_passes_a_compiled_pattern(pattern: re.Pattern, good: str) -> None:
    assert pattern.match(good)
    assert not pattern.match(f"{good}\n")


SCHEMAS = [
    (schemas.NOTIFY_TARGETS, ["notify.handy"], ["notify.handy\n"]),
    (vol.Schema(schemas.PLAYER_VOLUMES), {"media_player.kueche": 0.5}, {"media_player.kueche\n": 0.5}),
    (schemas.CLOCK, "07:30", "07:30\n"),
    (schemas.STEP_SCHEMAS["healthcheck"], {"type": "healthcheck", "check_id": "abc", "suffix": "/fail"},
     {"type": "healthcheck", "check_id": "abc", "suffix": "/fail\n"}),
    (schemas.STEP_SCHEMAS["healthcheck"], {"type": "healthcheck", "check_id": "abc", "suffix": "/fail"},
     {"type": "healthcheck", "check_id": "abc\n", "suffix": "/fail"}),
]


@pytest.mark.parametrize(("schema", "good", "bad"), SCHEMAS)
def test_a_trailing_newline_never_passes_a_schema(schema, good, bad) -> None:
    schema(good)
    with pytest.raises(vol.Invalid):
        schema(bad)


def test_the_click_path_of_a_message_takes_no_trailing_newline() -> None:
    step = {"type": "notify", "click": "custom", "click_path": "/lovelace/0"}
    schemas.STEP_SCHEMAS["notify"](step)
    with pytest.raises(vol.Invalid):
        schemas.STEP_SCHEMAS["notify"]({**step, "click_path": "/lovelace/0\n"})


def test_no_input_pattern_of_the_integration_ends_with_a_dollar() -> None:
    """
    Am Quelltext aller Module: kein `vol.Match`, kein `re.compile` und keine Konstante eines Musters endet mit `$` (ein neues Muster nimmt `\\Z`).
    Ausnahmen: Dateinamen der Ablagen (`_PER_ENTRY_STORE`, nie eine Eingabe), die Muster des Plans (PLAN_*, Bereich des Plans) und CODE_PATTERN
    (nur mit `re.fullmatch` benutzt, dort passt `$` nie vor einem Zeilenumbruch).
    """
    from pathlib import Path

    found = []
    for path in sorted(Path(websocket_api.__file__).parent.glob("*.py")):
        for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            if not re.search(r'\$"\)|\$"$|\$"\s*#', line) or "_PER_ENTRY_STORE" in line or re.match(r"(PLAN_[A-Z_]+_RE|CODE_PATTERN): Final", line):
                continue
            found.append(f"{path.name}:{number}")
    assert found == []


async def test_an_error_while_arming_never_reaches_the_panel_as_text(hass, hass_ws_client, monkeypatch) -> None:
    """WS-10: der Text einer Ausnahme (hier mit einer Adresse) geht nie an das Panel, nur ein Schlüssel."""
    from homeassistant.exceptions import HomeAssistantError

    from custom_components.alarmageddon.controller import AlarmController

    from .conftest import setup_alarm

    async def broken(*_args, **_kwargs) -> None:
        raise HomeAssistantError("https://geheim.example.test/token")

    entry = await setup_alarm(hass)
    monkeypatch.setattr(AlarmController, "async_arm", broken)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "alarmageddon/arm", "entry_id": entry.entry_id, "mode": "away"})
    reply = await client.receive_json()
    assert reply["success"] is False and reply["error"]["code"] == "failed"
    assert "geheim" not in str(reply) and reply["error"]["message"] == "HomeAssistantError"


def test_the_error_key_names_only_the_kind() -> None:
    from homeassistant.exceptions import HomeAssistantError, ServiceNotFound

    assert websocket_api.error_key(TimeoutError("https://x")) == "timeout"
    assert websocket_api.error_key(ServiceNotFound("notify", "geheim")) == "service_not_found"
    assert websocket_api.error_key(HomeAssistantError("https://x")) == "HomeAssistantError"
    assert websocket_api.error_key(RuntimeError("https://x")) == "RuntimeError"
