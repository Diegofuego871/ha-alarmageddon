"""Anlagen anlegen (aus dem Panel und beim Wiederherstellen): Name prüfen und die Einrichtung von Home Assistant durchlaufen; eigene Entitäten erkennen."""

from __future__ import annotations

from typing import Any

from homeassistant.config_entries import SOURCE_USER, ConfigEntry
from homeassistant.const import CONF_NAME
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import entity_registry as er

from .const import CONF_ENTRY_SENSORS, CONF_SENSOR_MODES, CONF_SENSOR_OPTIONS, CONF_SENSORS, CONF_ZONE_PREFIX, DOMAIN, MODES


def own_sensors(hass: HomeAssistant) -> set[str]:
    """
    Alle Ja/Nein-Sensoren, die Alarmageddon selbst anlegt (jede Anlage). In einer Zone hängen sie von sich selbst ab: "Bereit zum Scharfschalten" in
    seiner Zone schaltete sich endlos um (Review LOG-08). Routinen und Überwachung lehnen eigene Entitäten schon immer ab.
    """
    return {e.entity_id for e in er.async_get(hass).entities.values() if e.platform == DOMAIN and e.domain == "binary_sensor"}


def without_own(hass: HomeAssistant, options: Any) -> dict[str, Any]:
    """Die Optionen einer Anlage ohne eigene Entitäten in Zonen und Sensoren; alles übrige bleibt, wie es ist (auch Beschädigtes)."""
    own = own_sensors(hass)
    out = dict(options)
    for key in (*(f"{CONF_ZONE_PREFIX}{m}" for m in MODES), CONF_ENTRY_SENSORS, CONF_SENSORS):
        if isinstance(value := out.get(key), list):
            # Nur Text prüfen: ein beschädigter Eintrag (Liste, Objekt) hielte sonst das Laden der Anlage auf
            out[key] = [e for e in value if not (isinstance(e, str) and e in own)]
    if isinstance(value := out.get(CONF_SENSOR_OPTIONS), dict):
        out[CONF_SENSOR_OPTIONS] = {e: o for e, o in value.items() if e not in own}
    if isinstance(value := out.get(CONF_SENSOR_MODES), dict):
        out[CONF_SENSOR_MODES] = {m: {e: o for e, o in per.items() if e not in own} if isinstance(per, dict) else per for m, per in value.items()}
        # Ein Modus ohne eigene Werte steht nie in den Optionen (save_zones): einen, der nur die eigene Entität nannte, ganz weglassen
        out[CONF_SENSOR_MODES] = {m: per for m, per in out[CONF_SENSOR_MODES].items() if per or not value[m]}
    return out


def new_system_name(hass: HomeAssistant, raw: str, also_taken: set[str] | None = None) -> tuple[str, str | None]:
    """
    Name einer neuen Anlage ohne doppelte Leerzeichen und der Fehler dazu: leer ("name_required") oder schon vergeben ("name_taken";
    Gross-/Kleinschreibung zählt nicht). `also_taken` sind Namen (klein geschrieben), die in derselben Runde schon vergeben wurden.
    """
    name = " ".join(raw.split())
    if not name:
        return name, "name_required"
    if name.casefold() in (also_taken or set()) or any(e.title.casefold() == name.casefold() for e in hass.config_entries.async_entries(DOMAIN)):
        return name, "name_taken"
    return name, None


async def async_create_system(hass: HomeAssistant, name: str) -> ConfigEntry | None:
    """Legt eine Anlage über dieselbe Einrichtung wie in Home Assistant an (Standardwerte: kein Code, Nacht aus, noch keine Sensoren)."""
    flow = hass.config_entries.flow
    result = await flow.async_init(DOMAIN, context={"source": SOURCE_USER})
    if result["type"] is FlowResultType.FORM:
        result = await flow.async_configure(result["flow_id"], {CONF_NAME: name})
    if result["type"] is not FlowResultType.CREATE_ENTRY:
        return None
    # Kein hass.async_block_till_done() (bis 1.57.0): es wartet auf jede laufende Aufgabe von Home Assistant, also auch auf eine Automation
    # mit langer Wartezeit, und das Anlegen käme nie zurück. Die Einrichtung der Anlage ist hier schon abgewartet (async_configure).
    return result["result"]
