"""
Sicherung und Wiederherstellung (0.5.0): alles, was der Nutzer eingestellt
hat, als JSON-Datei aus dem Panel.

Enthalten: pro Anlage Zonen, Verzögerungen, Verhalten, Optionen pro Sensor,
Abläufe; global Voreinstellungen und Benachrichtigungen. Nicht enthalten:
Codes. Ein Hash eines vier- bis achtstelligen Codes ist mit einer Datei in
der Hand schnell durchprobiert; eine Sicherung soll gefahrlos herumliegen
dürfen. Laufzeitdaten (Zustand, Ereignisse) gehören ebenfalls nicht dazu.

Wiederherstellen: Je Anlage der Sicherung wählt man das Ziel (1.33.0): eine
bestehende Anlage, eine neue oder keine. Die Einstellungen haben mit dem Namen
nichts zu tun. Ohne Wahl gilt wie bisher der gleiche Name. Die Codes der
Zielanlage bleiben unverändert.
"""

from __future__ import annotations

import asyncio
import copy
import hashlib
from datetime import timedelta
import logging
import os
import uuid
from typing import Any

import voluptuous as vol

from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.config_entries import ConfigEntry, ConfigEntryState
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.event import async_call_later, async_track_time_change
from homeassistant.helpers.storage import STORAGE_DIR, Store
from homeassistant.util import dt as dt_util

from .const import AUTO_BACKUP_DAYS, AUTO_BACKUP_START_DELAY, BACKUPS_STORE_KEY, DATA_AUTO_BACKUP, DATA_HEALTHCHECK, DATA_SETTINGS, DEFAULT_PRESETS, CONF_CODE_ACK_REQUIRED, CONF_CODES, CONF_MONITORS, CONF_ROUTINES, CONF_CODE_ARM_REQUIRED, DATA_CUSTOM_SOUNDS, DATA_PLANS, DATA_RECIPIENT_GROUPS, DOMAIN, MAX_BACKUPS, MODE_ENABLED_DEFAULT, MODE_ENABLED_KEY
from .custom_sounds import valid_backup_sounds
from .events import valid_backup_events
from .recording import valid_backup_recordings
from .plans import PlanError, counts as plan_counts, options_sensors, valid_backup_plans
from .monitor import check_monitors
from .routines import check_routines, migrate_options
from .schemas import SYSTEM_OPTIONS_SCHEMA
from .selftest import async_note, async_resolve
from .delivery_schedule import valid_delivery_map
from .recipient_groups import valid_recipient_groups
from . import display_names
from .monitor_incidents import valid_backup_incidents
from .settings import async_get_settings, valid_display_names, fold_bypass, sensor_type, stored_presets, valid_healthchecks, valid_notify, valid_presets, with_reachable
from .systems import async_create_system, new_system_name

_LOGGER = logging.getLogger(__name__)
FORMAT = "alarmageddon"
VERSION = 1
ALLOWED = {str(key.schema) for key in SYSTEM_OPTIONS_SCHEMA.schema}


def loaded_entries(hass: HomeAssistant) -> list[ConfigEntry]:
    return [e for e in hass.config_entries.async_entries(DOMAIN) if e.state is ConfigEntryState.LOADED]


def _log_of(entry: ConfigEntry) -> dict[str, Any] | None:
    """
    Protokoll und Alarme einer Anlage für das Backup (1.121.0, Wunsch des Nutzers 2026-12-03): was die Anlage aufbewahrt, also höchstens ein Jahr
    (KEEP_DAYS) und die Grenzen EVENTS_KEEP und RECORDINGS_KEEP; ein laufender Alarm fehlt (er wird noch geschrieben). Kopien: die Listen ändern sich weiter.
    Flach genügt (1.141.0, bis 1.140.x eine tiefe Kopie im Event-Loop, bei vielen Alarmen mit Abbild des Plans viele Megabyte): ein Ereignis ändert sich
    nach dem Anlegen nie, ein abgeschlossener Alarm nur auf der obersten Ebene (`seen`, `pre`), seine Einträge nie. Wer daraus ein Backup ablegt,
    kopiert tief im Executor (`_prepare`).
    """
    runtime = getattr(entry, "runtime_data", None)
    events = getattr(runtime, "events", None)
    recorder = getattr(runtime, "recorder", None)
    incidents = getattr(runtime, "incidents", None)
    if events is None and recorder is None:
        return None
    return {
        "events": [dict(e) for e in events.events] if events is not None else [],
        "recordings": [dict(r) for r in recorder.recordings if r.get("end") is not None] if recorder is not None else [],
        # Vorfälle der Überwachung (1.130.0): nur beendete, wie bei den Alarmen
        "incidents": incidents.export() if incidents is not None else [],
    }


async def async_export(hass: HomeAssistant, integration_version: str | None, include_log: bool = True) -> dict[str, Any]:
    settings = await async_get_settings(hass)
    systems = []
    for entry in sorted(loaded_entries(hass), key=lambda e: e.title.lower()):
        # Nur bekannte Schlüssel: so kommt nie ein Code-Hash in die Datei. Geprüft wird beim Einlesen.
        options = {k: v for k, v in entry.options.items() if k in ALLOWED}
        # Tiefe Kopie (klein, 1.141.0): ein Backup wird im Executor weiterverarbeitet, während der Event-Loop die Einstellungen ändern kann
        options = copy.deepcopy(options)
        item: dict[str, Any] = {"title": entry.title, "options": options}
        if include_log and (log := _log_of(entry)) is not None:
            item["log"] = log
        # Plan der Anlage (seit 1.137.0 je Anlage) mit seinen Bildern (Base64). Ohne Plan steht kein Schlüssel da: ein Wiederherstellen lässt dann den
        # Plan der Zielanlage, wie er ist
        if (floor_plans := hass.data.get(DATA_PLANS)) is not None and (exported := await floor_plans.async_export(entry.entry_id)) is not None:
            item["plan"] = exported
        systems.append(item)
    shared = copy.deepcopy({"presets": settings.presets, "presets_reachable": True, "notify": settings.notify, "names_with_device": settings.names_with_device, "display_names": settings.display_names, "use_display_names": settings.use_display_names, "healthchecks": settings.healthchecks, "recipient_groups": settings.recipient_groups, "delivery": settings.delivery})
    shared["custom_sounds"] = await registry.async_export() if (registry := hass.data.get(DATA_CUSTOM_SOUNDS)) is not None else []
    return {
        "format": FORMAT,
        "version": VERSION,
        "integration_version": integration_version,
        "created": dt_util.utcnow().isoformat(),
        # Eigene Töne (1.39.0): die Schritte verweisen nur auf die Kennung, die Datei steckt hier (Base64), damit ein Wiederherstellen nichts vermisst
        # HealthCheck (1.65.0): die Lebenszeichen mit ihren URLs gehören ins Backup (Entscheid des Nutzers 2026-11-18)
        "settings": shared,
        "systems": systems,
    }


def validate(data: Any, hass: HomeAssistant) -> dict[str, Any]:
    """Prüft eine Sicherung; wirft vol.Invalid mit einem Schlüssel als Meldung."""
    if not isinstance(data, dict) or data.get("format") != FORMAT:
        raise vol.Invalid("not_a_backup")
    if not isinstance(data.get("version"), int) or data["version"] > VERSION:
        raise vol.Invalid("newer_version")
    systems = []
    settings = data.get("settings") if isinstance(data.get("settings"), dict) else {}
    # Backups bis 1.91.x kennen "Umgehen": die Werte der Anlagen werden wie beim Update umgestellt (settings.fold_bypass), mit den Voreinstellungen
    # des Backups (ohne sie mit den heutigen, die "Umgehen" nicht mehr kennen)
    current = hass.data.get(DATA_SETTINGS)
    before = stored_presets(settings["presets"]) if "presets" in settings else {k: set(v) for k, v in (current.presets if current else DEFAULT_PRESETS).items()}
    for item in data.get("systems") or []:
        if not isinstance(item, dict) or not isinstance(item.get("title"), str):
            raise vol.Invalid("invalid_backup")
        try:
            options = SYSTEM_OPTIONS_SCHEMA(item.get("options") or {})
            # Sicherungen bis 1.43 enthalten Zeitpläne: sie kommen als Routinen zurück
            if (converted := migrate_options(dict(options), hass.config.language)) is not None:
                options = converted
            if (folded := fold_bypass(options, before, lambda e: sensor_type(hass, e))) is not None:
                options = folded
            options.pop("routines_disarm", None)
            options.pop("disarm_ends_alarm", None)  # 1.78.0: die Einstellung gibt es nicht mehr
            if CONF_ROUTINES in options:
                check_routines(hass, options[CONF_ROUTINES], options[CONF_ROUTINES])
            if CONF_MONITORS in options:
                check_monitors(hass, options[CONF_MONITORS])
        except vol.Invalid as err:
            raise vol.Invalid("invalid_backup") from err
        system: dict[str, Any] = {"title": item["title"], "options": options}
        # Protokoll und Alarme (1.121.0): Zusatz. Ungültige Einträge fallen weg, das Backup bleibt gültig; ältere Backups kennen sie nicht
        if isinstance(item.get("log"), dict):
            system["log"] = {"events": valid_backup_events(item["log"].get("events")), "recordings": valid_backup_recordings(item["log"].get("recordings")),
                             "incidents": valid_backup_incidents(item["log"].get("incidents"))}
        # Plan der Anlage (1.137.0): ganz geprüft wie beim Speichern; ein beschädigter Plan lehnt das ganze Backup ab, nie ein halber Plan
        if item.get("plan") is not None:
            system["plan"] = _valid_plans(item["plan"])
        systems.append(system)
    return {
        "systems": systems,
        # Backups vor 1.87.0 kennen "Muss erreichbar sein" nicht: wie beim Laden der Einstellungen ergänzt (settings.with_reachable)
        "presets": (valid_presets(settings["presets"]) if settings.get("presets_reachable") is True else with_reachable(valid_presets(settings["presets"])))
        if "presets" in settings else None,
        "notify": valid_notify(settings["notify"]) if "notify" in settings else None,
        # Anzeige der Namen (1.12.0); ältere Sicherungen kennen sie nicht, dann bleibt die Einstellung, wie sie ist
        "names_with_device": settings["names_with_device"] if isinstance(settings.get("names_with_device"), bool) else None,
        # Anzeigenamen der Sensoren (1.126.0); ältere Backups kennen sie nicht, dann bleiben sie, wie sie sind (Namen aus dem Plan des Backups kommen dazu)
        "display_names": valid_display_names(settings["display_names"]) if isinstance(settings.get("display_names"), dict) else None,
        "use_display_names": settings["use_display_names"] if isinstance(settings.get("use_display_names"), bool) else None,
        "custom_sounds": valid_backup_sounds(settings.get("custom_sounds")),
        # HealthCheck (1.65.0); ältere Backups kennen sie nicht, dann bleiben die Einträge, wie sie sind
        "healthchecks": valid_healthchecks(settings["healthchecks"]) if isinstance(settings.get("healthchecks"), list) else None,
        # Empfängergruppen (1.100.0); ältere Backups kennen sie nicht, dann bleiben die Gruppen, wie sie sind
        "recipient_groups": valid_recipient_groups(settings["recipient_groups"]) if isinstance(settings.get("recipient_groups"), list) else None,
        "delivery": valid_delivery_map(settings["delivery"]) if isinstance(settings.get("delivery"), dict) else None,
        # Gemeinsamer Plan der Backups von 1.112.0 bis 1.136.0: beim Wiederherstellen bekommt jede Anlage ihn mit ihren eigenen Sensoren
        "plans": _valid_plans(settings.get("plans")),
    }


def _valid_plans(raw: Any) -> dict[str, Any] | None:
    try:
        return valid_backup_plans(raw)
    except PlanError as err:
        raise vol.Invalid("invalid_backup") from err


class RestoreError(Exception):
    """Falsche Wahl beim Wiederherstellen; `code` ist der Fehlerschlüssel für das Panel."""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


def plan(hass: HomeAssistant, backup: dict[str, Any]) -> dict[str, Any]:
    """
    Was beim Wiederherstellen passiert und was man dabei wählen kann: `systems`/`missing` wie bisher (gleicher Name gefunden oder nicht),
    dazu `items` (die Anlagen der Sicherung mit dem Vorschlag, der gleiche Name) und `targets` (die bestehenden Anlagen).
    """
    entries = sorted(loaded_entries(hass), key=lambda e: e.title.lower())
    by_title = {e.title.casefold(): e for e in entries}
    found = [s["title"] for s in backup["systems"] if s["title"].casefold() in by_title]
    missing = [s["title"] for s in backup["systems"] if s["title"].casefold() not in by_title]
    items = [
        {"index": i, "title": s["title"], "default": by_title[s["title"].casefold()].entry_id if s["title"].casefold() in by_title else None}
        for i, s in enumerate(backup["systems"])
    ]
    targets = [{"entry_id": e.entry_id, "title": e.title} for e in entries]
    return {"systems": found, "missing": missing, "settings": any(backup.get(k) is not None for k in ("presets", "notify", "names_with_device", "display_names", "healthchecks", "recipient_groups", "delivery", "plans")), "items": items, "targets": targets, "sounds": len(backup.get("custom_sounds") or []),
            # Protokoll und Alarme im Backup (1.121.0): Zahlen für den Schalter im Fenster; None, wenn das Backup keine trägt
            "log": {"events": sum(len(s["log"]["events"]) for s in backup["systems"] if s.get("log")), "alarms": sum(len(s["log"]["recordings"]) for s in backup["systems"] if s.get("log"))}
            if any(s.get("log") for s in backup["systems"]) else None,
            "plans": _plan_counts(backup)}


def _plan_counts(backup: dict[str, Any]) -> dict[str, int] | None:
    """Zahlen der Pläne im Backup (Stockwerke, Sensoren, Formen; je Anlage zusammengezählt); None ohne Plan."""
    plans = [s["plan"]["floors"] for s in backup["systems"] if s.get("plan")] or ([backup["plans"]["floors"]] if backup.get("plans") else [])
    if not plans:
        return None
    counted = [plan_counts(floors) for floors in plans]
    return {key: sum(c[key] for c in counted) for key in counted[0]}


def _resolve(hass: HomeAssistant, backup: dict[str, Any], mapping: list[dict[str, Any]] | None) -> list[tuple[dict[str, Any], ConfigEntry | str]]:
    """
    Ziel je Anlage der Sicherung, vollständig geprüft, bevor irgendetwas geändert wird: eine geladene Anlage dieser Integration,
    "new" mit freiem Namen oder nichts. Jede Anlage der Sicherung und jedes Ziel höchstens einmal.
    """
    loaded = {e.entry_id: e for e in loaded_entries(hass)}
    if mapping is None:
        by_title = {e.title.casefold(): e for e in loaded.values()}
        return [(item, by_title[item["title"].casefold()]) for item in backup["systems"] if item["title"].casefold() in by_title]
    seen_index: set[int] = set()
    seen_target: set[str] = set()
    new_names: set[str] = set()
    out: list[tuple[dict[str, Any], ConfigEntry | str]] = []
    for choice in mapping:
        index, target = choice["index"], choice["target"]
        if not 0 <= index < len(backup["systems"]) or index in seen_index:
            raise RestoreError("invalid_mapping")
        seen_index.add(index)
        item = backup["systems"][index]
        if target == "skip":
            continue
        if target == "new":
            name, error = new_system_name(hass, choice.get("name", ""), new_names)
            if error:
                raise RestoreError(error)
            new_names.add(name.casefold())
            out.append((item, name))
            continue
        if target not in loaded or target in seen_target:
            raise RestoreError("invalid_mapping")
        seen_target.add(target)
        out.append((item, loaded[target]))
    return out


def _check_active_modes(targets: list[tuple[dict[str, Any], ConfigEntry | str]]) -> None:
    """
    Vor jeder Änderung: Eine Sicherung darf nie den Modus abschalten, in dem die Zielanlage gerade scharf ist oder wird (auch nicht in der
    Verzögerung oder im Alarm). Nach dem Neuladen fände der Zustand keinen Modus mehr und die Anlage wäre still deaktiviert (dieselbe
    Sperre wie beim Speichern der Anlage im Panel, Fehler "mode_active").
    """
    for item, target in targets:
        if isinstance(target, str):
            continue
        ctl = target.runtime_data.controller
        if not ctl.mode or ctl.state == AlarmControlPanelState.DISARMED:
            continue
        merged = {**target.options, **item["options"]}
        if not merged.get(MODE_ENABLED_KEY[ctl.mode], MODE_ENABLED_DEFAULT[ctl.mode]):
            raise RestoreError("mode_active")


async def async_restore(hass: HomeAssistant, backup: dict[str, Any], mapping: list[dict[str, Any]] | None = None, restore_settings: bool = True, restore_log: bool = True) -> dict[str, Any]:
    result = plan(hass, backup)
    targets = _resolve(hass, backup, mapping)
    _check_active_modes(targets)
    settings = await async_get_settings(hass)
    # Eigene Töne zuerst: die Schritte der Anlagen verweisen auf sie (nur was fehlt wird zurückgeholt, Vorhandenes bleibt)
    registry = hass.data.get(DATA_CUSTOM_SOUNDS)
    if registry is not None and backup.get("custom_sounds"):
        await registry.async_import(backup["custom_sounds"])
    if restore_settings and backup["notify"] is not None:
        await settings.async_set_notify(backup["notify"])
    if restore_settings and backup.get("names_with_device") is not None:
        await settings.async_set_names_with_device(backup["names_with_device"])
    if restore_settings and backup.get("use_display_names") is not None:
        await settings.async_set_use_display_names(backup["use_display_names"])
    if restore_settings and backup.get("display_names") is not None:
        # Anzeigenamen (1.126.0): die des Backups ersetzen die vorhandenen. Zusatz: ein Fehler darin hält das Wiederherstellen nie auf
        try:
            await settings.async_set_display_names(backup["display_names"])
        except Exception:  # noqa: BLE001
            _LOGGER.exception("Restoring the display names failed")
    if restore_settings and backup.get("healthchecks") is not None:
        await settings.async_set_healthchecks(backup["healthchecks"])
        if (healthcheck := hass.data.get(DATA_HEALTHCHECK)) is not None:
            healthcheck.async_reconfigure()
    if restore_settings and backup.get("recipient_groups") is not None:
        await settings.async_set_recipient_groups(backup["recipient_groups"])
        if (groups := hass.data.get(DATA_RECIPIENT_GROUPS)) is not None:
            groups.async_sync()
    if restore_settings and backup.get("delivery") is not None:
        await settings.async_set_delivery(backup["delivery"])
    # Voreinstellungen zuerst und ohne Benachrichtigung: die Anlagen, deren Optionen sich gleich ändern, laden darüber neu
    # und sehen schon die neuen Voreinstellungen; die übrigen werden am Ende benachrichtigt. Jede Anlage lädt genau einmal.
    presets_changed = restore_settings and backup["presets"] is not None and await settings.async_store_presets(backup["presets"])
    reloading: set[str] = set()
    created: list[str] = []
    for item, target in targets:
        if isinstance(target, str):
            # Neue Anlage: über die Einrichtung von Home Assistant, dann gelten die gesicherten Einstellungen wie bei jeder anderen
            entry = await async_create_system(hass, target)
            if entry is None:
                continue
            created.append(entry.title)
            # Sie bekommt die Einstellungen des Backups: der Einrichtungsassistent erscheint nicht von selbst (1.69.0)
            await settings.async_set_wizard(entry.entry_id, "done")
        else:
            entry = target
        if restore_log and item.get("log"):
            _restore_log(entry, item["log"])
        await _restore_plan(hass, entry, item, backup.get("plans") if restore_settings else None)
        options = {**entry.options, **item["options"]}
        # Code zum Scharfschalten nur, wenn die Zielanlage überhaupt einen Code hat. Aus den Optionen gelesen (1.63.0), nicht vom Automaten:
        # ist die Einrichtung einer neuen Anlage gescheitert (Eintrag angelegt, nicht geladen), gibt es keinen, und das Wiederherstellen brach
        # mitten in den Anlagen ab
        if options.get(CONF_CODE_ARM_REQUIRED) and not _has_code(entry):
            options[CONF_CODE_ARM_REQUIRED] = False
        if options.get(CONF_CODE_ACK_REQUIRED) and not _has_code(entry):
            options[CONF_CODE_ACK_REQUIRED] = False
        if hass.config_entries.async_update_entry(entry, options=options):
            reloading.add(entry.entry_id)
    if presets_changed:
        settings.async_notify_listeners(skip=reloading)
    # Nach den Plänen der Anlagen (1.137.0): Plan und Einstellungen tragen dieselben Namen, Namen aus Plänen älterer Backups kommen dazu. Zusatz
    try:
        await display_names.async_reconcile(hass)
    except Exception:  # noqa: BLE001
        _LOGGER.exception("Restoring the display names failed")
    return {**result, "created": created}


async def _restore_plan(hass: HomeAssistant, entry: ConfigEntry, item: dict[str, Any], shared: dict[str, Any] | None) -> None:
    """
    Den Plan der Anlage zurückholen (1.137.0): ihr Plan aus dem Backup ersetzt ihren Plan. Ein Backup von 1.112.0 bis 1.136.0 trägt einen gemeinsamen
    Plan: er gilt wie bisher nur mit "Gemeinsame Einstellungen auch wiederherstellen" und kommt mit den Sensoren dieser Anlage (wie beim Update).
    Trägt das Backup keinen Plan, bleibt der Plan der Anlage, wie er ist. Zusatz: das Backup ist schon ganz geprüft, ein Fehler beim Schreiben steht im
    Log und hält das Wiederherstellen der Einstellungen nie auf.
    """
    floor_plans = hass.data.get(DATA_PLANS)
    if floor_plans is None:
        return
    try:
        if item.get("plan") is not None:
            await floor_plans.async_import(entry.entry_id, item["plan"])
        elif shared is not None:
            await floor_plans.async_import(entry.entry_id, shared, options_sensors(item["options"]))
    except Exception:  # noqa: BLE001 - der Plan zeigt nur an
        _LOGGER.exception("The floor plan of the backup could not be restored")


def _restore_log(entry: ConfigEntry, log: dict[str, Any]) -> None:
    """
    Protokoll und Alarme des Backups zur Anlage nehmen (1.121.0): nur, was dort fehlt; nichts Vorhandenes wird ersetzt oder gelöscht. Zusatz: ein
    Fehler steht im Log und hält das Wiederherstellen der Einstellungen nie auf. Nur bei geladener Anlage (dort leben Protokoll und Aufzeichnung).
    """
    try:
        if entry.state is not ConfigEntryState.LOADED:
            return
        runtime = entry.runtime_data
        if runtime.events is not None:
            runtime.events.async_import(log["events"])
        if runtime.recorder is not None:
            runtime.recorder.async_import(log["recordings"])
        if getattr(runtime, "incidents", None) is not None:
            runtime.incidents.async_import(log.get("incidents") or [])
    except Exception:  # noqa: BLE001 - Zusatz, nie ein Fehler nach aussen
        _LOGGER.exception("The log of the backup could not be restored")


def _has_code(entry: ConfigEntry) -> bool:
    """
    Hat die Anlage einen Code? Wie AlarmController.has_code, aber aus den Optionen (auch für eine Anlage, die nicht geladen ist). Seit 1.90.0 nur
    vollständige Codes pro Person: einen Hauptcode gibt es nicht mehr (ein früherer ist beim Laden ein Code pro Person geworden,
    __init__._migrate_main_code), und Ziel eines Backups ist immer eine geladene oder eine neue Anlage.
    """
    return any(isinstance(c, dict) and c.get("hash") and c.get("salt") for c in entry.options.get(CONF_CODES) or [])


# ----- Sicherungen in der Integration (0.38.0): bis zu MAX_BACKUPS, neueste zuerst -----


def _lock(hass: HomeAssistant) -> asyncio.Lock:
    """
    Eine Änderung der Ablage nach der anderen (1.63.0): Erstellen und Löschen lesen, ändern und schreiben die ganze Ablage. Liefen die automatische
    Sicherung und "Backup erstellen" oder "Löschen" im Panel gleichzeitig, ging eine der beiden Änderungen verloren.
    """
    return hass.data.setdefault(f"{DOMAIN}_backup_lock", asyncio.Lock())


def _store(hass: HomeAssistant) -> Store:
    # Serialisiert im Executor (1.141.0): die Ablage wird jedes Mal frisch geladen und gebaut, niemand sonst hält sie
    return Store(hass, 1, BACKUPS_STORE_KEY, serialize_in_event_loop=False)


# Kleines Verzeichnis der Backups (1.141.0): die Liste im Panel und die Frage "ist ein automatisches Backup fällig?" brauchen nur Kennung, Name,
# Zeitpunkt und die Namen der Anlagen, die Ablage selbst trägt aber Protokoll, Alarme, Töne und Bilder (viele Megabyte, beim Laden hält das Lesen
# den Event-Loop an). Es gilt nur, solange die Ablage auf der Platte dieselbe ist wie beim Schreiben des Verzeichnisses (Grösse und Zeitstempel der
# Datei): nach einem Absturz zwischen beiden oder ohne Datei liest die Liste wie bisher die ganze Ablage.
INDEX_STORE_KEY = f"{BACKUPS_STORE_KEY}_index"


def _index_store(hass: HomeAssistant) -> Store:
    return Store(hass, 1, INDEX_STORE_KEY)


def _stat(path: str) -> list[int] | None:
    try:
        info = os.stat(path)
    except OSError:
        return None
    return [info.st_size, info.st_mtime_ns]


async def _signature(hass: HomeAssistant) -> list[int] | None:
    """Grösse und Zeitstempel der Datei der Ablage; None ohne Datei."""
    return await hass.async_add_executor_job(_stat, hass.config.path(STORAGE_DIR, BACKUPS_STORE_KEY))


def _rows(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Ohne den Inhalt: Kennung, Zeitpunkt und die Namen der gesicherten Anlagen."""
    return [
        {"id": b["id"], "name": b.get("name") or "", "created": b.get("created"), "auto": bool(b.get("auto")), "systems": [s.get("title") for s in b["data"].get("systems", []) if isinstance(s, dict)]}
        for b in items
    ]


async def _write_index(hass: HomeAssistant, rows: list[dict[str, Any]], read_at: list[int] | None = None) -> None:
    """
    Zusatz: ein Fehler lässt das Verzeichnis veraltet, die Liste liest dann die ganze Ablage (die Signatur passt nicht mehr).

    `read_at`: die Signatur der Ablage, bevor `rows` gelesen wurden. Ohne Sperre gelesen (die Liste) kann die Ablage sich inzwischen geändert haben
    (1.141.1, Code-Review: ein automatisches Backup beim Start, während das Panel die Liste holt); dann passen die Zeilen nicht zur Signatur von jetzt
    und das Verzeichnis bleibt, wie es ist: nie die neue Signatur mit Zeilen von vorher, sonst fehlte das neue Backup, bis sich die Ablage wieder änderte.
    """
    try:
        if (signature := await _signature(hass)) is not None and (read_at is None or signature == read_at):
            await _index_store(hass).async_save({"signature": signature, "backups": rows})
    except Exception:  # noqa: BLE001 - das Verzeichnis ist Zusatz
        _LOGGER.warning("The index of the backups could not be written")


async def _load_store(hass: HomeAssistant) -> tuple[list[dict[str, Any]], dict[str, str]]:
    data = await _store(hass).async_load()
    items = data.get("backups") if isinstance(data, dict) else None
    blobs = data.get("blobs") if isinstance(data, dict) and isinstance(data.get("blobs"), dict) else {}
    return [b for b in (items or []) if isinstance(b, dict) and isinstance(b.get("id"), str) and isinstance(b.get("data"), dict)], {k: v for k, v in blobs.items() if isinstance(v, str)}


async def _load(hass: HomeAssistant) -> list[dict[str, Any]]:
    return (await _load_store(hass))[0]


def _sounds_of(data: dict[str, Any]) -> list[dict[str, Any]]:
    settings = data.get("settings")
    sounds = settings.get("custom_sounds") if isinstance(settings, dict) else None
    return [s for s in sounds if isinstance(s, dict)] if isinstance(sounds, list) else []


def _plans_of(data: dict[str, Any]) -> list[dict[str, Any]]:
    """Die Pläne eines Backups: je Anlage (seit 1.137.0) und der gemeinsame der Backups von 1.112.0 bis 1.136.0."""
    settings = data.get("settings")
    out = [settings["plans"]] if isinstance(settings, dict) and isinstance(settings.get("plans"), dict) else []
    systems = data.get("systems")
    out += [s["plan"] for s in systems if isinstance(s, dict) and isinstance(s.get("plan"), dict)] if isinstance(systems, list) else []
    return out


def _images_in(plan: dict[str, Any]) -> list[dict[str, Any]]:
    images = plan.get("images")
    return [i for i in images if isinstance(i, dict)] if isinstance(images, list) else []


def _plan_images_of(data: dict[str, Any]) -> list[dict[str, Any]]:
    return [i for plan in _plans_of(data) for i in _images_in(plan)]


def _blobs_of(data: dict[str, Any]) -> list[tuple[dict[str, Any], str]]:
    """Alles in einem Backup, das als grosse Datei einmal in der Ablage steht (nach Prüfsumme): eigene Töne (`wav`) und Bilder des Plans (`data`)."""
    return [*((s, "wav") for s in _sounds_of(data)), *((i, "data") for i in _plan_images_of(data))]


async def _save_store(hass: HomeAssistant, items: list[dict[str, Any]], blobs: dict[str, str]) -> None:
    # Töne, die keine Sicherung mehr nennt, fallen aus der Ablage: jede Datei steht nur einmal da, auch in zehn Sicherungen
    used = {item.get("sha256") for b in items for item, _field in _blobs_of(b["data"])}
    await _store(hass).async_save({"backups": items, "blobs": {k: v for k, v in blobs.items() if k in used}})
    await _write_index(hass, _rows(items))


async def async_list_backups(hass: HomeAssistant) -> list[dict[str, Any]]:
    """Ohne den Inhalt: Kennung, Zeitpunkt und die Namen der gesicherten Anlagen. Aus dem Verzeichnis, solange es zur Ablage passt."""
    signature = await _signature(hass)
    if signature is not None:
        try:
            index = await _index_store(hass).async_load()
        except Exception:  # noqa: BLE001 - ein beschädigtes Verzeichnis heisst nur: die ganze Ablage lesen
            index = None
        if isinstance(index, dict) and index.get("signature") == signature and isinstance(index.get("backups"), list):
            return index["backups"]
    rows = _rows(await _load(hass))
    if signature is not None:
        await _write_index(hass, rows, signature)  # Ablage einer früheren Version oder nach einem Absturz: einmal nachführen
    return rows


async def async_create_backup(hass: HomeAssistant, integration_version: str | None, name: str = "", auto: bool = False) -> dict[str, Any] | None:
    async with _lock(hass):
        return await _create_backup(hass, integration_version, name, auto)


async def _create_backup(hass: HomeAssistant, integration_version: str | None, name: str, auto: bool) -> dict[str, Any] | None:
    # Auch automatische Backups tragen Protokoll und Alarme (1.122.0, Wunsch des Nutzers 2026-12-03: beide Arten sollen dasselbe enthalten)
    data = await async_export(hass, integration_version)
    items, blobs = await _load_store(hass)
    name = " ".join(name.split())[:60]
    newest = next((b for b in items if b.get("auto")), None) if auto else None
    # Kopieren, Prüfsummen und Vergleich grosser Daten im Executor (1.141.0): `data` gehört nur uns (async_export kopiert), `items` und `blobs` sind frisch geladen
    stored, same, changed = await hass.async_add_executor_job(_prepare, data, blobs, newest)
    if same:
        # Die Einstellungen haben sich nicht geändert: keine zweite gleiche Sicherung (die fünf sollen verschiedene Stände zeigen). Das Protokoll
        # läuft aber weiter: das neueste automatische Backup bekommt den heutigen Stand von Protokoll und Alarmen und den Zeitpunkt von jetzt.
        if changed:
            newest["data"] = stored
            newest["created"] = data["created"]
            await _save_store(hass, items, blobs)
        return None
    item = {"id": uuid.uuid4().hex[:12], "name": name, "created": data["created"], "auto": auto, "data": stored}
    items = [item, *items]
    # Eigene und automatische Sicherungen zählen getrennt: zehn eigene und dazu die letzten automatischen (Standard fünf, höchstens 50, die Wahl des Nutzers)
    manual = [b for b in items if not b.get("auto")][:MAX_BACKUPS]
    automatic = [b for b in items if b.get("auto")][:(await async_get_settings(hass)).auto_backup["keep"]]
    keep = {id(b) for b in (*manual, *automatic)}
    items = [b for b in items if id(b) in keep]
    await _save_store(hass, items, blobs)
    return {"id": item["id"], "name": name, "created": item["created"], "auto": auto, "systems": [s["title"] for s in data["systems"]]}


def _prepare(data: dict[str, Any], blobs: dict[str, str], newest: dict[str, Any] | None) -> tuple[dict[str, Any], bool, bool]:
    """
    Im Executor: das Backup als eigene Kopie, grosse Dateien nach Prüfsumme in `blobs` (die Töne und Bilder stehen einmal in der Ablage, die
    Sicherung nennt nur die Prüfsumme). Dazu, ob es dieselben Einstellungen trägt wie das neueste automatische (`newest`) und ob sich trotzdem etwas
    geändert hat (Protokoll und Alarme).
    """
    stored = copy.deepcopy(data)
    for item, field in _blobs_of(stored):
        digest = hashlib.sha256(item[field].encode()).hexdigest()
        blobs[digest] = item.pop(field)
        item["sha256"] = digest
    same = newest is not None and _same(newest["data"], stored)
    return stored, same, same and newest["data"] != stored


def _same(old: dict[str, Any], new: dict[str, Any]) -> bool:
    """Gleiche Einstellungen: ohne Zeitpunkt, Version der Integration und ohne Protokoll und Alarme der Anlagen (sie ändern sich laufend)."""
    skip = ("created", "integration_version")

    def settings_of(data: dict[str, Any]) -> dict[str, Any]:
        out = {k: v for k, v in data.items() if k not in skip}
        if isinstance(out.get("systems"), list):
            out["systems"] = [{k: v for k, v in s.items() if k != "log"} if isinstance(s, dict) else s for s in out["systems"]]
        return out

    return settings_of(old) == settings_of(new)


async def async_run_auto_backup(hass: HomeAssistant) -> None:
    """
    Legt eine automatische Sicherung ab, wenn sie fällig ist (Schalter an, die letzte automatische ist älter als der gewählte Abstand).
    Nie ein Fehler nach aussen: eine Sicherung ist Zusatz und darf die Anlagen nie stören.
    """
    try:
        cfg = (await async_get_settings(hass)).auto_backup
        entries = loaded_entries(hass)
        if not cfg["enabled"] or not entries:
            return
        newest = next((b for b in await async_list_backups(hass) if b.get("auto")), None)
        created = dt_util.parse_datetime(newest["created"]) if newest and isinstance(newest.get("created"), str) else None
        # Eine Stunde Spielraum: der Termin um 03:17 liegt nie knapp vor der Frist des Vortags
        if created is not None and dt_util.utcnow() - created < timedelta(days=AUTO_BACKUP_DAYS[cfg["every"]]) - timedelta(hours=1):
            return
        await async_create_backup(hass, entries[0].runtime_data.version, "", auto=True)
    except Exception:  # noqa: BLE001 - nie ein Fehler nach aussen
        _LOGGER.exception("The automatic backup failed")
        # Selbsttest (1.65.0): bleibt stehen, bis ein automatisches Backup wieder klappt oder der Nutzer ihn als erledigt markiert
        async_note(hass, None, "backup_failed", "auto")
        return
    async_resolve(hass, None, "backup_failed", "auto")


async def async_start_auto_backup(hass: HomeAssistant) -> None:
    """Eine Prüfung täglich um 03:17 und eine kurz nach dem Start (verpasste nachholen); eine Instanz für alle Anlagen."""
    if DATA_AUTO_BACKUP in hass.data:
        return

    @callback
    def tick(_now: Any) -> None:
        hass.async_create_task(async_run_auto_backup(hass))

    hass.data[DATA_AUTO_BACKUP] = [async_track_time_change(hass, tick, hour=3, minute=17, second=0), async_call_later(hass, AUTO_BACKUP_START_DELAY, tick)]


@callback
def async_stop_auto_backup(hass: HomeAssistant) -> None:
    for unsub in hass.data.pop(DATA_AUTO_BACKUP, []):
        unsub()


async def async_get_backup(hass: HomeAssistant, backup_id: str) -> dict[str, Any] | None:
    items, blobs = await _load_store(hass)
    data = next((b["data"] for b in items if b["id"] == backup_id), None)
    if data is None:
        return None
    data = await hass.async_add_executor_job(copy.deepcopy, data)
    settings = data.get("settings")
    if isinstance(settings, dict) and isinstance(settings.get("custom_sounds"), list):
        restored = []
        for sound in _sounds_of(data):
            wav = sound.get("wav") or blobs.get(str(sound.get("sha256")))
            if wav:
                restored.append({"id": sound.get("id"), "name": sound.get("name"), "wav": wav})
        settings["custom_sounds"] = restored
    for plans in _plans_of(data):
        if isinstance(plans.get("images"), list):
            # Bilder der Pläne aus der Ablage zurückholen; fehlt eines, fehlt es im Backup (das Zurückholen meldet es als ungültig)
            plans["images"] = [{"id": i.get("id"), "mime": i.get("mime"), "data": blob} for i in _images_in(plans) if (blob := i.get("data") or blobs.get(str(i.get("sha256"))))]
    return data


async def async_delete_backup(hass: HomeAssistant, backup_id: str) -> bool:
    async with _lock(hass):
        items, blobs = await _load_store(hass)
        rest = [b for b in items if b["id"] != backup_id]
        if len(rest) == len(items):
            return False
        await _save_store(hass, rest, blobs)
        return True
