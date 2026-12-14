"""
Diagnose einer Anlage (1.87.0, Quality Scale "diagnostics"): Einstellungen und Zustand zum Herunterladen unter Einstellungen › Geräte und Dienste.

Geheimnisse nie: Code, Hash, Salz und persönliche Codes fallen weg (wie im Backup). Die Ping-URLs der HealthCheck-Dienste stehen in den globalen
Einstellungen, nicht in der Anlage, und kommen nicht hinein.
"""

from __future__ import annotations

from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

from .const import CONF_CODE_HASH, CONF_CODE_SALT, CONF_CODES, DATA_PLANS
from .plans import counts as plan_counts

TO_REDACT = {CONF_CODE_HASH, CONF_CODE_SALT, CONF_CODES, "hash", "salt", "code"}
# Review 2026-12-14: Daten, die der Nutzer selbst in Aktionen einträgt (Dienstaufrufe mit Adressen, Passwörtern, Tokens; Klickziele
# mit Abfrage), stehen in den Optionen; eine Diagnose landet oft öffentlich in einem Issue
TO_REDACT |= {"password", "token", "access_token", "api_key", "apikey", "secret", "url", "username", "webhook_id", "click_path"}


def _redact(value: Any) -> Any:
    """Wie async_redact_data der Diagnose von HA, ohne die Integration "diagnostics" zu importieren (das Manifest bleibt ohne sie)."""
    if isinstance(value, dict):
        return {k: ("**REDACTED**" if k in TO_REDACT else _redact(v)) for k, v in value.items()}
    if isinstance(value, list):
        return [_redact(v) for v in value]
    return value


async def async_get_config_entry_diagnostics(hass: HomeAssistant, entry: ConfigEntry) -> dict[str, Any]:
    runtime = getattr(entry, "runtime_data", None)
    controller = getattr(runtime, "controller", None)
    workflow = getattr(runtime, "workflow", None)
    state: dict[str, Any] = {}
    if controller is not None:
        state = {
            "state": str(controller.state),
            "mode": controller.mode,
            "modes": list(controller.modes),
            "deadline": controller.deadline.isoformat() if controller.deadline else None,
            "triggered_by": controller.triggered_by,
            "bypassed": sorted(controller.bypassed),
            "alarm_plan": controller.alarm_plan() if str(controller.state) == "triggered" else [],
            "has_code": controller.has_code,
            "personal_codes": len(controller.codes),
        }
    running = workflow.running if workflow is not None else None
    registry = hass.data.get(DATA_PLANS)
    return {
        "version": getattr(runtime, "version", None),
        "options": _redact(dict(entry.options)),
        "controller": state,
        # Plan der Übersicht (1.112.0): nur Zahlen, nie Namen der Stockwerke und Räume oder die Bilder
        "plans": plan_counts(registry.floors_of(entry.entry_id)) if registry is not None else None,
        "workflow": {"running": running is not None, "trigger": (running or {}).get("trigger"), "index": (running or {}).get("index"),
                     "test": bool((running or {}).get("test")), "phase": (running or {}).get("phase")},
    }
