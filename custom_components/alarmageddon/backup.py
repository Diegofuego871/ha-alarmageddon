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
import uuid
from typing import Any

import voluptuous as vol

from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.config_entries import ConfigEntry, ConfigEntryState
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.event import async_call_later, async_track_time_change
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import AUTO_BACKUP_DAYS, AUTO_BACKUP_START_DELAY, BACKUPS_STORE_KEY, DATA_AUTO_BACKUP, DATA_HEALTHCHECK, DATA_SETTINGS, DEFAULT_PRESETS, CONF_CODE_ACK_REQUIRED, CONF_CODES, CONF_MONITORS, CONF_ROUTINES, CONF_CODE_ARM_REQUIRED, DATA_CUSTOM_SOUNDS, DATA_PLANS, DATA_RECIPIENT_GROUPS, DOMAIN, MAX_BACKUPS, MODE_ENABLED_DEFAULT, MODE_ENABLED_KEY
from .custom_sounds import valid_backup_sounds
from .events import valid_backup_events
from .recording import valid_backup_recordings
from .plans import PlanError, counts as plan_counts, valid_backup_plans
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
    """
    runtime = getattr(entry, "runtime_data", None)
    events = getattr(runtime, "events", None)
    recorder = getattr(runtime, "recorder", None)
    incidents = getattr(runtime, "incidents", None)
    if events is None and recorder is None:
        return None
    return {
        "events": copy.deepcopy(events.events) if events is not None else [],
        "recordings": copy.deepcopy([r for r in recorder.recordings if r.get("end") is not None]) if recorder is not None else [],
        # Vorfälle der Überwachung (1.130.0): nur beendete, wie bei den Alarmen
        "incidents": incidents.export() if incidents is not None else [],
    }


async def async_export(hass: HomeAssistant, integration_version: str | None, include_log: bool = True) -> dict[str, Any]:
    settings = await async_get_settings(hass)
    systems = []
    for entry in sorted(loaded_entries(hass), key=lambda e: e.title.lower()):
        # Nur bekannte Schlüssel: so kommt nie ein Code-Hash in die Datei. Geprüft wird beim Einlesen.
        options = {k: v for k, v in entry.options.items() if k in ALLOWED}
        item: dict[str, Any] = {"title": entry.title, "options": options}
        if include_log and (log := _log_of(entry)) is not None:
            item["log"] = log
        systems.append(item)
    shared = {"presets": settings.presets, "presets_reachable": True, "notify": settings.notify, "names_with_device": settings.names_with_device, "display_names": settings.display_names, "use_display_names": settings.use_display_names, "healthchecks": settings.healthchecks, "recipient_groups": settings.recipient_groups, "delivery": settings.delivery,
              "custom_sounds": await registry.async_export() if (registry := hass.data.get(DATA_CUSTOM_SOUNDS)) is not None else []}
    # Plan der Übersicht (1.112.0): mit seinen Bildern (Base64). Ohne Plan steht kein Schlüssel da: ein Wiederherstellen lässt dann einen vorhandenen Plan, wie er ist
    if (floor_plans := hass.data.get(DATA_PLANS)) is not None and (exported := await floor_plans.async_export()) is not None:
        shared["plans"] = exported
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
        # Plan der Übersicht (1.112.0); ältere Backups und Backups ohne Plan kennen ihn nicht, dann bleibt der vorhandene Plan, wie er ist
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
            "plans": plan_counts(backup["plans"]["floors"]) if backup.get("plans") else None}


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
    # Der Plan der Übersicht (1.112.0) vor allem anderen: er prüft alles, bevor er etwas schreibt, ein beschädigtes Backup ändert dann nichts. Er ersetzt den
    # vorhandenen Plan (ein Plan ist ein Ganzes), wie die übrigen gemeinsamen Einstellungen, und folgt demselben Schalter
    if restore_settings and backup.get("plans") is not None and (floor_plans := hass.data.get(DATA_PLANS)) is not None:
        try:
            await floor_plans.async_import(backup["plans"])
        except PlanError as err:
            raise RestoreError("invalid_backup") from err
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
    if restore_settings:
        # Anzeigenamen (1.126.0): die des Backups ersetzen die vorhandenen; danach tragen Plan und Einstellungen dieselben Namen. Zusatz: ein Fehler
        # darin hält das Wiederherstellen nie auf
        try:
            if backup.get("display_names") is not None:
                await settings.async_set_display_names(backup["display_names"])
            await display_names.async_reconcile(hass)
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
    return {**result, "created": created}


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
    return Store(hass, 1, BACKUPS_STORE_KEY)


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


def _plan_images_of(data: dict[str, Any]) -> list[dict[str, Any]]:
    settings = data.get("settings")
    plans = settings.get("plans") if isinstance(settings, dict) else None
    images = plans.get("images") if isinstance(plans, dict) else None
    return [i for i in images if isinstance(i, dict)] if isinstance(images, list) else []


def _blobs_of(data: dict[str, Any]) -> list[tuple[dict[str, Any], str]]:
    """Alles in einem Backup, das als grosse Datei einmal in der Ablage steht (nach Prüfsumme): eigene Töne (`wav`) und Bilder des Plans (`data`)."""
    return [*((s, "wav") for s in _sounds_of(data)), *((i, "data") for i in _plan_images_of(data))]


async def _save_store(hass: HomeAssistant, items: list[dict[str, Any]], blobs: dict[str, str]) -> None:
    # Töne, die keine Sicherung mehr nennt, fallen aus der Ablage: jede Datei steht nur einmal da, auch in zehn Sicherungen
    used = {item.get("sha256") for b in items for item, _field in _blobs_of(b["data"])}
    await _store(hass).async_save({"backups": items, "blobs": {k: v for k, v in blobs.items() if k in used}})


async def async_list_backups(hass: HomeAssistant) -> list[dict[str, Any]]:
    """Ohne den Inhalt: Kennung, Zeitpunkt und die Namen der gesicherten Anlagen."""
    return [
        {"id": b["id"], "name": b.get("name") or "", "created": b.get("created"), "auto": bool(b.get("auto")), "systems": [s.get("title") for s in b["data"].get("systems", []) if isinstance(s, dict)]}
        for b in await _load(hass)
    ]


async def async_create_backup(hass: HomeAssistant, integration_version: str | None, name: str = "", auto: bool = False) -> dict[str, Any] | None:
    async with _lock(hass):
        return await _create_backup(hass, integration_version, name, auto)


async def _create_backup(hass: HomeAssistant, integration_version: str | None, name: str, auto: bool) -> dict[str, Any] | None:
    # Auch automatische Backups tragen Protokoll und Alarme (1.122.0, Wunsch des Nutzers 2026-12-03: beide Arten sollen dasselbe enthalten)
    data = await async_export(hass, integration_version)
    items, blobs = await _load_store(hass)
    name = " ".join(name.split())[:60]
    # Die Töne stehen einmal in der Ablage (nach ihrer Prüfsumme), die Sicherung nennt nur die Prüfsumme
    stored = copy.deepcopy(data)
    for item, field in _blobs_of(stored):
        digest = hashlib.sha256(item[field].encode()).hexdigest()
        blobs[digest] = item.pop(field)
        item["sha256"] = digest
    if auto and (newest := next((b for b in items if b.get("auto")), None)) is not None and _same(newest["data"], stored):
        # Die Einstellungen haben sich nicht geändert: keine zweite gleiche Sicherung (die fünf sollen verschiedene Stände zeigen). Das Protokoll
        # läuft aber weiter: das neueste automatische Backup bekommt den heutigen Stand von Protokoll und Alarmen und den Zeitpunkt von jetzt.
        if newest["data"] != stored:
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
        newest = next((b for b in await _load(hass) if b.get("auto")), None)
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
    data = copy.deepcopy(data)
    settings = data.get("settings")
    if isinstance(settings, dict) and isinstance(settings.get("custom_sounds"), list):
        restored = []
        for sound in _sounds_of(data):
            wav = sound.get("wav") or blobs.get(str(sound.get("sha256")))
            if wav:
                restored.append({"id": sound.get("id"), "name": sound.get("name"), "wav": wav})
        settings["custom_sounds"] = restored
    plans = settings.get("plans") if isinstance(settings, dict) else None
    if isinstance(plans, dict) and isinstance(plans.get("images"), list):
        # Bilder des Plans aus der Ablage zurückholen; fehlt eines, fehlt es im Backup (das Zurückholen meldet es als ungültig)
        plans["images"] = [{"id": i.get("id"), "mime": i.get("mime"), "data": blob} for i in _plan_images_of(data) if (blob := i.get("data") or blobs.get(str(i.get("sha256"))))]
    return data


async def async_delete_backup(hass: HomeAssistant, backup_id: str) -> bool:
    async with _lock(hass):
        items, blobs = await _load_store(hass)
        rest = [b for b in items if b["id"] != backup_id]
        if len(rest) == len(items):
            return False
        await _save_store(hass, rest, blobs)
        return True
