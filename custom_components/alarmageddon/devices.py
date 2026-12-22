"""Zusatzsensoren eines Geräts (Batterie, Empfang), unabhängig von der Integration und der Funktechnik."""

from __future__ import annotations

from collections.abc import Iterable
from typing import Any

from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers import area_registry as ar
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er

from .const import DATA_SETTINGS, DOMAIN


# Stelle jeder Entität in der Registry (Reihenfolge von `entities`), nur für Geräte mit mehreren Batterie- oder Empfangssensoren (siehe device_sensors)
_ORDER = f"{DOMAIN}_entity_order"


def _registry_order(hass: HomeAssistant, registry: er.EntityRegistry) -> dict[str, int]:
    """
    Kennung -> Stelle in der Registry, gemerkt bis zur nächsten Änderung der Registry. Der Index je Gerät von Home Assistant hat eine eigene
    Reihenfolge (eine geänderte Entität rückt dort ans Ende, in der Registry bleibt sie an ihrer Stelle): wer je Gerät liest und denselben
    Sensor wählen will wie die Suche über die ganze Registry, braucht diese Stelle.
    """
    cache = hass.data.get(_ORDER)
    if cache is None:
        cache = hass.data[_ORDER] = {"order": None}

        @callback
        def _forget(_event: Event) -> None:
            cache["order"] = None

        hass.bus.async_listen(er.EVENT_ENTITY_REGISTRY_UPDATED, _forget)
    if cache["order"] is None:
        cache["order"] = {entity_id: index for index, entity_id in enumerate(registry.entities)}
    return cache["order"]


def device_sensors(hass: HomeAssistant, device_ids: Iterable[str]) -> tuple[dict[str, str], dict[str, str]]:
    """
    (Batterie je Gerät, Empfang je Gerät) als device_id -> entity_id, für die genannten Geräte. Empfang
    ist Signalstärke (dBm) oder Verbindungsqualität (LQI), je nach
    Integration; nur wenn vorhanden.

    Seit 1.141.0 (Code-Review) nur die Entitäten dieser Geräte (Index der Registry) statt der ganzen Registry bei jedem Abruf der Übersicht.
    Das Ergebnis ist dasselbe: hat ein Gerät mehrere passende Sensoren (Zigbee: `_rssi` und `_lqi`), gilt wie bisher der erste in der Registry.
    """
    registry = er.async_get(hass)
    batteries: dict[str, str] = {}
    signals: dict[str, str] = {}
    order: dict[str, int] | None = None
    for device_id in dict.fromkeys(d for d in device_ids if d):
        found: dict[str, list[str]] = {"battery": [], "signal": []}
        # Ohne abgeschaltete Entitäten (wie bisher `disabled_by`)
        for entry in er.async_entries_for_device(registry, device_id):
            if entry.domain != "sensor":
                continue
            device_class = entry.device_class or entry.original_device_class
            if device_class == "battery":
                found["battery"].append(entry.entity_id)
            elif device_class == "signal_strength" or any(k in entry.entity_id for k in ("_lqi", "linkquality", "_rssi")):
                found["signal"].append(entry.entity_id)
        for kind, target in (("battery", batteries), ("signal", signals)):
            candidates = found[kind]
            if len(candidates) > 1:
                order = order if order is not None else _registry_order(hass, registry)
                candidates = sorted(candidates, key=lambda entity_id: order.get(entity_id, len(order)))
            if candidates:
                target[device_id] = candidates[0]
    return batteries, signals


def battery_of(hass: HomeAssistant, entity_ids: set[str]) -> dict[str, str]:
    """Sensor -> Batteriesensor desselben Geräts, nur wo es einen gibt."""
    registry = er.async_get(hass)
    devices: dict[str, str] = {}
    for entity_id in entity_ids:
        reg = registry.async_get(entity_id)
        if reg and reg.device_id:
            devices[entity_id] = reg.device_id
    batteries, _ = device_sensors(hass, devices.values())
    return {entity_id: batteries[device_id] for entity_id, device_id in devices.items() if device_id in batteries}


# -- Geräte-Registry verträglich lesen ------------------------------------------------------------------------------------------------
#
# Home Assistant hat die Geräte-Registry umgebaut (gemessen an 2026.10.4 und 2026.11.1; 2026.2.3 kennt es noch nicht): ein Gerät gehört
# zu genau einem Konfigurationseintrag (`config_entry_id`), und es gibt untergeordnete Geräte ohne eigene Hardware-Angaben. Die alten
# Zugriffe gibt es weiter, aber als veraltete Brücke: **jeder** Zugriff sucht den Aufrufer im Aufrufstapel und in allen geladenen
# Modulen (`frame.report_usage`, mehrere Millisekunden, im Event-Loop) und fällt 2027 weg. Die Übersicht las `config_entries` bis
# 1.59.0 je Sensor zweimal: an einer echten Anlage mit 151 Sensoren stand ganz Home Assistant bei jedem Abruf rund 1,4 Sekunden still
# (Aufzeichnung des Nutzers, 2026-11-17), bei offenem Panel alle 30 Sekunden. Darum laufen diese Zugriffe nur noch über die Funktionen
# hier; `tests/conftest.py` lässt jeden Test scheitern, bei dem Home Assistant eine veraltete Nutzung durch die Integration meldet.


def entry_ids(device: Any) -> set[str]:
    """Die Konfigurationseinträge eines Geräts: der eine neuerer Versionen, sonst die Menge älterer; alle bei einem zusammengesetzten Gerät."""
    if getattr(device, "is_composite_device", False):
        return set(device.config_entries)  # alte Geräte-ID, aus mehreren Einträgen zusammengesetzt: hier meldet der Zugriff nichts
    single = getattr(device, "config_entry_id", None)
    if single:
        return {single}
    return set(getattr(device, "config_entries", None) or ())


def main_device(hass: HomeAssistant, device: Any) -> Any:
    """
    Das Gerät mit der Hardware (Hersteller, Modell, Funkadresse): für ein untergeordnetes Gerät das übergeordnete, sonst es selbst.
    Fehlt das übergeordnete (beschädigte Registry), bleibt es beim Gerät selbst.
    """
    registry = None
    for _ in range(5):
        parent_id = getattr(device, "parent_device_id", None)
        if not parent_id:
            break
        registry = registry or dr.async_get(hass)
        parent = registry.async_get(parent_id)
        if parent is None:
            break
        device = parent
    return device


def device_field(device: Any, name: str) -> Any:
    """Hardware-Angabe eines Geräts; None, wo es sie nicht gibt (kein Gerät, oder ein untergeordnetes Gerät: dort wäre schon der Zugriff veraltet)."""
    if device is None or getattr(device, "parent_device_id", None):
        return None
    return getattr(device, name, None)


def system_device(hass: HomeAssistant, entry_id: str) -> Any:
    """Das Gerät einer Anlage in der Registry (Kennung: die ID ihres Eintrags), None ohne."""
    registry = dr.async_get(hass)
    lookup = getattr(registry, "async_get_device_by_identifier", None)
    if lookup is not None:
        return lookup((DOMAIN, entry_id), entry_id)
    return registry.async_get_device(identifiers={(DOMAIN, entry_id)})  # ältere Versionen: Kennungen sind dort eindeutig


def free_entity_id(registry: er.EntityRegistry, domain: str, object_id: str, current_entity_id: str | None = None) -> str:
    """Die nächste freie Entitäts-ID ("_2" bei belegter); `async_generate_entity_id` ist in neueren Versionen veraltet."""
    find = getattr(registry, "async_get_available_entity_id", None) or registry.async_generate_entity_id
    return find(domain, object_id, current_entity_id=current_entity_id)


NAME_SEPARATOR = " - "


def notify_name(hass: HomeAssistant, entity_id: str) -> str:
    """
    Name eines Sensors in Meldungen (Push, Wartung, Überwachung, Selbsttest; seit 1.138.0, Wunsch des Nutzers 2026-12-04): der Anzeigename,
    den der Nutzer bewusst gewählt hat, solange "Anzeigenamen verwenden" an ist; sonst `display_name`. Ebenso nennen ihn auch die Auswahllisten der
    Überwachung und der Routinen im Panel (websocket_api). Fehlertexte der Anlage und Entitäten nennen weiter `display_name`. Ein Fehler beim Lesen
    der Einstellungen ergibt nie eine Meldung ohne Namen.
    """
    try:
        settings = hass.data.get(DATA_SETTINGS)
        if settings is not None and settings.use_display_names and (alias := settings.display_names.get(entity_id)):
            return str(alias)
    except Exception:  # noqa: BLE001 - nur Anzeige: dann gilt der Name von Home Assistant
        pass
    return display_name(hass, entity_id)


def display_name(hass: HomeAssistant, entity_id: str) -> str:
    """
    Name eines Sensors, überall gleich (Panel, Protokoll, Meldungen, Fehlertexte).

    Der Nutzer wählt in der Ansicht (1.12.0, Einstellung `names_with_device`, für alle Geräte und auch für die Meldungen):
    - **an (Standard):** "Gerät - Sensor", der Name des Geräts und der eigene Name der Entität, mit Bindestrich getrennt. So ist
      jeder Sensor eindeutig, auch wenn mehrere von sich aus gleich heissen ("Bewegung").
    - **aus:** nur der eigene Name der Entität.

    Der eigene Name ist der, den der Nutzer der Entität gegeben hat, sonst der Name der Integration. Steht der Name des Geräts
    schon im eigenen Namen, wird er nicht noch einmal davorgesetzt. Die Hauptentität eines Geräts (ohne eigenen Namen) heisst wie
    das Gerät. Ohne Eintrag in der Registry und bei Entitäten, die ihren vollen Namen selbst tragen (has_entity_name aus, ältere
    Integrationen), gilt in beiden Fällen der Anzeigename von Home Assistant: dort gibt es nichts zusammenzusetzen.
    """
    state = hass.states.get(entity_id)
    fallback = state.name if state else entity_id
    reg = er.async_get(hass).async_get(entity_id)
    if reg is None or not getattr(reg, "has_entity_name", False):
        return fallback
    device = dr.async_get(hass).async_get(reg.device_id) if reg.device_id else None
    device_name = str(device.name_by_user or device.name or "") if device else ""
    own = str(reg.name or reg.original_name or "")
    if not own:
        return device_name or fallback
    settings = hass.data.get(DATA_SETTINGS)
    with_device = settings.names_with_device if settings is not None else True
    if not with_device or not device_name or device_name.casefold() in own.casefold():
        return own
    return f"{device_name}{NAME_SEPARATOR}{own}"


def sensor_info(hass: HomeAssistant, entity_id: str | None) -> tuple[str, str]:
    """
    (Geräteklasse, Bereich) eines Sensors für die Platzhalter {type} und {area} der Meldungen; leer, wo unbekannt.

    Geräteklasse: erst der Zustand (`device_class`, wie ihn die Integration meldet), sonst die Registry. Bereich: der der
    Entität, sonst der des Geräts (wie im Panel).
    """
    if not entity_id:
        return "", ""
    state = hass.states.get(entity_id)
    reg = er.async_get(hass).async_get(entity_id)
    device_class = str((state.attributes.get("device_class") if state else None) or (reg.device_class or reg.original_device_class if reg else "") or "")
    area_id = reg.area_id if reg else None
    if reg and not area_id and reg.device_id:
        device = dr.async_get(hass).async_get(reg.device_id)
        area_id = device.area_id if device else None
    area = ar.async_get(hass).async_get_area(area_id) if area_id else None
    return device_class, area.name if area else ""
