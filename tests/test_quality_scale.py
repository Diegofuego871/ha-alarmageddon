"""
Selbsteinschätzung nach der Integration Quality Scale (`quality_scale.yaml`, 1.183.1, Wunsch des Nutzers 2026-12-08).

hassfest prüft die Datei nur bei Integrationen im Kern. Hier: jede Regel steht drin (Liste wie in hassfest, Stand 2026-12-08), jeder Wert ist gültig, jede
Ausnahme und jede offene Regel hat eine Begründung, und einige Angaben "done" werden am Code geprüft, damit die Datei nicht still veraltet.
"""

from __future__ import annotations

import ast
import json
from pathlib import Path
from typing import Any

import pytest
import yaml
from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er

from .conftest import setup_alarm

INTEGRATION = Path(__file__).resolve().parents[1] / "custom_components" / "alarmageddon"
PLATFORMS = ("alarm_control_panel", "binary_sensor", "sensor")

# Wie ALL_RULES in script/hassfest/quality_scale.py (Stand 2026-12-08). Kommt dort eine Regel dazu, hier und in quality_scale.yaml ergänzen.
RULES = {
    "bronze": [
        "action-setup", "appropriate-polling", "brands", "common-modules", "config-flow", "config-flow-test-coverage", "dependency-transparency",
        "docs-actions", "docs-conditions", "docs-high-level-description", "docs-installation-instructions", "docs-removal-instructions", "docs-triggers",
        "entity-event-setup", "entity-unique-id", "has-entity-name", "runtime-data", "test-before-configure", "test-before-setup", "unique-config-entry",
    ],
    "silver": [
        "action-exceptions", "config-entry-unloading", "docs-configuration-parameters", "docs-installation-parameters", "entity-unavailable",
        "integration-owner", "log-when-unavailable", "parallel-updates", "reauthentication-flow", "test-coverage",
    ],
    "gold": [
        "devices", "diagnostics", "discovery", "discovery-update-info", "docs-data-update", "docs-examples", "docs-known-limitations",
        "docs-supported-devices", "docs-supported-functions", "docs-troubleshooting", "docs-use-cases", "dynamic-devices", "entity-category",
        "entity-device-class", "entity-disabled-by-default", "entity-translations", "exception-translations", "icon-translations",
        "reconfiguration-flow", "repair-issues", "stale-devices",
    ],
    "platinum": ["async-dependency", "inject-websession", "strict-typing"],
}


def _scale() -> dict[str, Any]:
    return yaml.safe_load((INTEGRATION / "quality_scale.yaml").read_text(encoding="utf-8"))["rules"]


def _status(value: Any) -> str:
    return value["status"] if isinstance(value, dict) else value


def _done(rule: str) -> bool:
    return _status(_scale()[rule]) == "done"


def _module(name: str) -> ast.Module:
    return ast.parse((INTEGRATION / f"{name}.py").read_text(encoding="utf-8"))


def test_every_rule_is_listed_once() -> None:
    assert sum(len(r) for r in RULES.values()) == 54
    assert set(_scale()) == {rule for rules in RULES.values() for rule in rules}


@pytest.mark.parametrize("rule", sorted(r for rules in RULES.values() for r in rules))
def test_every_rule_has_a_valid_status_and_a_reason_where_needed(rule: str) -> None:
    """Wie das Schema von hassfest; zusätzlich (eigene Regel) braucht auch eine offene Regel eine Begründung: was fehlt oder was zu entscheiden ist."""
    value = _scale()[rule]
    if isinstance(value, str):
        assert value == "done", f"{rule}: nur 'done' ohne Begründung"
        return
    assert set(value) == {"status", "comment"} and value["status"] in ("done", "todo", "exempt")
    assert isinstance(value["comment"], str) and len(value["comment"].strip()) > 10


def test_the_manifest_claims_no_tier() -> None:
    """Eine Stufe vergibt nur Home Assistant; die Datei ist eine Selbsteinschätzung."""
    assert "quality_scale" not in json.loads((INTEGRATION / "manifest.json").read_text(encoding="utf-8"))


# ----- Angaben "done", am Code geprüft -----


def test_icons_come_from_icon_translations() -> None:
    """icon-translations: keine Entität setzt ihr Symbol im Code; jedes Symbol in icons.json gehört zu einem Übersetzungsschlüssel."""
    assert _done("icon-translations")
    for name in PLATFORMS + ("entity",):
        for node in ast.walk(_module(name)):
            assert not (isinstance(node, ast.Name) and node.id == "_attr_icon"), name
            assert not (isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and node.name == "icon"), name
    icons = json.loads((INTEGRATION / "icons.json").read_text(encoding="utf-8"))["entity"]
    strings = json.loads((INTEGRATION / "strings.json").read_text(encoding="utf-8"))["entity"]
    for platform, keys in icons.items():
        assert set(keys) <= set(strings[platform]), platform
    # Dasselbe Symbol wie bis 1.183.0 (_attr_icon): für den Nutzer ändert sich nichts
    assert icons["sensor"]["status"] == {"default": "mdi:shield-check"}


def test_every_service_has_an_icon() -> None:
    """Jeder Dienst aus services.yaml hat ein Symbol in icons.json (hassfest verlangt das nur im Kern)."""
    services = set(yaml.safe_load((INTEGRATION / "services.yaml").read_text(encoding="utf-8")))
    icons = json.loads((INTEGRATION / "icons.json").read_text(encoding="utf-8")).get("services", {})
    assert services and services == set(icons)
    assert all(str(v.get("service", "")).startswith("mdi:") for v in icons.values())


@pytest.mark.parametrize("rule", ["docs-removal-instructions", "docs-installation-parameters", "docs-configuration-parameters", "docs-data-update",
                                  "docs-examples", "docs-troubleshooting"])
def test_documented_rules_point_to_both_manuals(rule: str) -> None:
    """Eine erfüllte Doku-Regel nennt ihren Abschnitt; er steht in beiden Handbüchern (gleicher Aufbau prüft test_translations)."""
    assert _done(rule)
    heading = {
        "docs-removal-instructions": ("### Removing Alarmageddon", "### Alarmageddon entfernen"),
        "docs-installation-parameters": ("### Adding an alarm system", "### Eine Anlage hinzufügen"),
        "docs-configuration-parameters": ("### Options dialog of Home Assistant", "### Optionsdialog von Home Assistant"),
        "docs-data-update": ("### How the values update", "### Wie sich die Werte aktualisieren"),
        "docs-examples": ("### Examples for automations", "### Beispiele für Automationen"),
        "docs-troubleshooting": ("## Troubleshooting", "## Fehlersuche"),
    }[rule]
    docs = INTEGRATION.parents[1] / "docs"
    assert heading[0] in (docs / "MANUAL.md").read_text(encoding="utf-8").splitlines()
    assert heading[1] in (docs / "MANUAL.de.md").read_text(encoding="utf-8").splitlines()


async def test_the_status_sensor_takes_its_icon_from_the_translation(hass: HomeAssistant) -> None:
    """Home Assistant findet das Symbol über den Übersetzungsschlüssel; ein eigenes Symbol am Zustand gibt es nicht mehr."""
    entry = await setup_alarm(hass)
    entity_id = er.async_get(hass).async_get_entity_id("sensor", "alarmageddon", f"{entry.entry_id}_status")
    assert entity_id is not None
    assert er.async_get(hass).async_get(entity_id).translation_key == "status"
    assert "icon" not in hass.states.get(entity_id).attributes


def test_parallel_updates_in_every_platform() -> None:
    assert _done("parallel-updates")
    for name in PLATFORMS:
        assigned = {t.id for node in _module(name).body if isinstance(node, ast.Assign) for t in node.targets if isinstance(t, ast.Name)}
        assert "PARALLEL_UPDATES" in assigned, name


def test_entity_names_and_ids() -> None:
    """has-entity-name und entity-unique-id: in der gemeinsamen Basis der Entitäten."""
    assert _done("has-entity-name") and _done("entity-unique-id")
    source = (INTEGRATION / "entity.py").read_text(encoding="utf-8")
    assert "_attr_has_entity_name = True" in source and "self._attr_unique_id = " in source


def test_manifest_rules() -> None:
    """config-flow, dependency-transparency, integration-owner: am Manifest."""
    manifest = json.loads((INTEGRATION / "manifest.json").read_text(encoding="utf-8"))
    assert _done("config-flow") and manifest["config_flow"] is True and (INTEGRATION / "config_flow.py").is_file()
    assert _done("dependency-transparency") and manifest["requirements"] == []
    assert _done("integration-owner") and manifest["codeowners"]


def test_brand_images_are_there() -> None:
    assert _done("brands")
    for name in ("icon.png", "icon@2x.png", "logo.png", "logo@2x.png"):
        assert (INTEGRATION / "brand" / name).is_file(), name


def test_runtime_data_instead_of_hass_data() -> None:
    """runtime-data: die Laufzeitdaten einer Anlage hängen am Eintrag, nie unter hass.data[DOMAIN]."""
    assert _done("runtime-data")
    for path in INTEGRATION.glob("*.py"):
        source = path.read_text(encoding="utf-8")
        assert "hass.data[DOMAIN]" not in source and "hass.data.get(DOMAIN)" not in source, path.name
