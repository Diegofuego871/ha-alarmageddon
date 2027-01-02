"""
Sicherung und Wiederherstellung (0.5.0): alles, was der Nutzer eingestellt
hat, als JSON-Datei aus dem Panel.

Enthalten: pro Anlage Zonen, Verzögerungen, Verhalten, Optionen pro Sensor,
Abläufe; global Voreinstellungen und Benachrichtigungen. Nicht enthalten:
Codes. Ein Hash eines vier- bis achtstelligen Codes ist mit einer Datei in
der Hand schnell durchprobiert; eine Sicherung soll gefahrlos herumliegen
dürfen. Der Zustand der Anlagen gehört ebenfalls nicht dazu. Protokoll und
Alarme (seit 1.121.0) und der Verlauf (Statistik der Sensoren, Empfang,
Protokoll der HealthCheck-Dienste; backup_history.py) sind Zusatz: sie
kommen mit, halten aber nie etwas auf.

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
import operator
import os
import re
import uuid
from typing import Any

import voluptuous as vol

from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.config_entries import ConfigEntry, ConfigEntryState
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.event import async_call_later, async_track_time_change
from homeassistant.helpers.storage import STORAGE_DIR, Store
from homeassistant.util import dt as dt_util

from .const import AUTO_BACKUP_DAYS, AUTO_BACKUP_START_DELAY, BACKUPS_STORE_KEY, DATA_AUTO_BACKUP, DATA_HEALTHCHECK, DATA_SETTINGS, DEFAULT_PRESETS, DELIVERY_MAX_GROUPS, LANGUAGES, MAX_HEALTHCHECKS, MAX_RECIPIENT_GROUPS, CONF_CODE_ACK_REQUIRED, CONF_CODES, CONF_MONITORS, CONF_ROUTINES, CONF_CODE_ARM_REQUIRED, DATA_CUSTOM_SOUNDS, DATA_PLANS, DATA_RECIPIENT_GROUPS, DOMAIN, MAX_BACKUPS, MODE_ENABLED_DEFAULT, MODE_ENABLED_KEY
from .custom_sounds import valid_backup_sounds
from .events import valid_backup_events
from .recording import valid_backup_recordings
from .plans import PlanError, counts as plan_counts, options_sensors, valid_backup_plans, without_image
from .monitor import check_monitors
from .routines import check_routines, migrate_options
from .schemas import SYSTEM_OPTIONS_SCHEMA, camera_push_to_steps
from .selftest import async_note, async_resolve
from .delivery_schedule import valid_delivery_map
from .recipient_groups import valid_recipient_groups
from . import backup_history, display_names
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


async def async_export(hass: HomeAssistant, integration_version: str | None) -> dict[str, Any]:
    settings = await async_get_settings(hass)
    systems = []
    for entry in sorted(loaded_entries(hass), key=lambda e: e.title.lower()):
        # Nur bekannte Schlüssel: so kommt nie ein Code-Hash in die Datei. Geprüft wird beim Einlesen.
        options = {k: v for k, v in entry.options.items() if k in ALLOWED}
        # Tiefe Kopie (klein, 1.141.0): ein Backup wird im Executor weiterverarbeitet, während der Event-Loop die Einstellungen ändern kann
        options = copy.deepcopy(options)
        item: dict[str, Any] = {"title": entry.title, "options": options}
        if (log := _log_of(entry)) is not None:
            item["log"] = log
        # Plan der Anlage (seit 1.137.0 je Anlage) mit seinen Bildern (Base64). Ohne Plan steht kein Schlüssel da: ein Wiederherstellen lässt dann den
        # Plan der Zielanlage, wie er ist
        if (floor_plans := hass.data.get(DATA_PLANS)) is not None and (exported := await floor_plans.async_export(entry.entry_id)) is not None:
            item["plan"] = exported
        systems.append(item)
    shared = copy.deepcopy({"presets": settings.presets, "presets_reachable": True, "notify": settings.notify, "names_with_device": settings.names_with_device, "display_names": settings.display_names, "use_display_names": settings.use_display_names, "language": settings.language, "camera_tab": settings.camera_tab, "healthchecks": settings.healthchecks, "recipient_groups": settings.recipient_groups, "delivery": settings.delivery})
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
        # Verlauf (Statistik der Sensoren, Empfang, Protokoll der HealthCheck-Dienste), für alle Anlagen gemeinsam. Wie das Protokoll in jedem
        # Backup: eigene, heruntergeladene und automatische enthalten dasselbe (Vorgabe des Nutzers)
        "history": await backup_history.async_collect(hass),
    }


def validate(data: Any, hass: HomeAssistant) -> dict[str, Any]:
    """Prüft eine Sicherung; wirft vol.Invalid mit einem Schlüssel als Meldung. Alles im Event-Loop: für den Betrieb gilt `async_validate`."""
    _check_format(data)
    return _check_options(data, hass, _check_content(data))


async def async_validate(hass: HomeAssistant, data: Any) -> dict[str, Any]:
    """
    Wie `validate`, aber die grossen Teile im Executor (Review PERF-10): bei vielen Alarmen mit Abbild des Plans stand Home Assistant bis 2.39.1
    beim Prüfen still, auch ein Sensor löste in dieser Zeit nichts aus. Was vom Stand von Home Assistant abhängt, kommt danach: zwischen dieser
    Prüfung und dem, was der Aufrufer ohne weiteres `await` tut, ändert sich nichts.
    """
    _check_format(data)
    content = await hass.async_add_executor_job(_check_content, data)
    return _check_options(data, hass, content)


def _check_format(data: Any) -> None:
    if not isinstance(data, dict) or data.get("format") != FORMAT:
        raise vol.Invalid("not_a_backup")
    if not isinstance(data.get("version"), int) or data["version"] > VERSION:
        raise vol.Invalid("newer_version")


def _check_content(data: dict[str, Any]) -> dict[str, Any]:
    """Die grossen Teile eines Backups, ohne Home Assistant geprüft: Protokoll, Alarme, Vorfälle, Pläne mit Bildern, eigene Töne. Läuft im Executor."""
    systems: list[dict[str, Any]] = []
    for item in data.get("systems") or []:
        system: dict[str, Any] = {}
        systems.append(system)
        if not isinstance(item, dict):
            continue  # das ganze Backup wird abgelehnt (_check_options)
        # Protokoll und Alarme (1.121.0): Zusatz. Ungültige Einträge fallen weg, das Backup bleibt gültig; ältere Backups kennen sie nicht
        if isinstance(item.get("log"), dict):
            system["log"] = {"events": valid_backup_events(item["log"].get("events")), "recordings": valid_backup_recordings(item["log"].get("recordings")),
                             "incidents": valid_backup_incidents(item["log"].get("incidents"))}
        # Plan der Anlage (1.137.0): ganz geprüft wie beim Speichern; ein beschädigter Plan lehnt das ganze Backup ab, nie ein halber Plan
        if item.get("plan") is not None:
            system["plan"] = _valid_plans(item["plan"])
    settings = data.get("settings") if isinstance(data.get("settings"), dict) else {}
    # Gemeinsamer Plan der Backups von 1.112.0 bis 1.136.0: beim Wiederherstellen bekommt jede Anlage ihn mit ihren eigenen Sensoren
    return {"systems": systems, "plans": _valid_plans(settings.get("plans")), "custom_sounds": valid_backup_sounds(settings.get("custom_sounds"))}


def _check_options(data: dict[str, Any], hass: HomeAssistant, content: dict[str, Any]) -> dict[str, Any]:
    """Einstellungen und Optionen der Anlagen: sie hängen vom Stand von Home Assistant ab (Voreinstellungen, Entitäten). `content`: die geprüften grossen Teile."""
    systems = []
    settings = data.get("settings") if isinstance(data.get("settings"), dict) else {}
    _check_shared(settings)
    # Backups bis 1.91.x kennen "Umgehen": die Werte der Anlagen werden wie beim Update umgestellt (settings.fold_bypass), mit den Voreinstellungen
    # des Backups (ohne sie mit den heutigen, die "Umgehen" nicht mehr kennen)
    current = hass.data.get(DATA_SETTINGS)
    before = stored_presets(settings["presets"]) if "presets" in settings else {k: set(v) for k, v in (current.presets if current else DEFAULT_PRESETS).items()}
    for item, large in zip(data.get("systems") or [], content["systems"], strict=True):
        if not isinstance(item, dict) or not isinstance(item.get("title"), str):
            raise vol.Invalid("invalid_backup")
        try:
            raw = item.get("options") or {}
            # Backups von 2.48.0 bis 2.50.0: "Bild aufs Handy" stand in den Einstellungen der Kameras. Vor der Prüfung, sie kennt die Angaben nicht mehr
            options = SYSTEM_OPTIONS_SCHEMA((camera_push_to_steps(raw) if isinstance(raw, dict) else None) or raw)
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
        systems.append({"title": item["title"], "options": options, **large})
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
        # Sprache (2.42.0); ein älteres Backup kennt sie nicht (oder nennt eine unbekannte): dann bleibt sie, wie sie ist
        "language": settings["language"] if settings.get("language") in LANGUAGES else None,
        # Tab "Kameras" der Übersicht (2.54.0), ebenso
        "camera_tab": settings["camera_tab"] if isinstance(settings.get("camera_tab"), bool) else None,
        "custom_sounds": content["custom_sounds"],
        # HealthCheck (1.65.0); ältere Backups kennen sie nicht, dann bleiben die Einträge, wie sie sind
        "healthchecks": valid_healthchecks(settings["healthchecks"]) if isinstance(settings.get("healthchecks"), list) else None,
        # Empfängergruppen (1.100.0); ältere Backups kennen sie nicht, dann bleiben die Gruppen, wie sie sind
        "recipient_groups": valid_recipient_groups(settings["recipient_groups"]) if isinstance(settings.get("recipient_groups"), list) else None,
        "delivery": valid_delivery_map(settings["delivery"]) if isinstance(settings.get("delivery"), dict) else None,
        "plans": content["plans"],
        # Verlauf: Zusatz und noch ungeprüft. Er kann viele tausend Zeilen haben; geprüft wird jeder Wert einzeln erst beim Wiederherstellen und im
        # Executor (backup_history.async_restore). Niemand sonst darf diesen Schlüssel lesen
        "history_unchecked": data["history"] if isinstance(data.get("history"), dict) else None,
    }


def _check_shared(settings: dict[str, Any]) -> None:
    """
    Gemeinsame Einstellungen, die ein Backup trägt, aber beschädigt (2.17.4, Review 2026-12-14, WS-2): das ganze Backup wird abgelehnt
    ("invalid_backup"), wie bei beschädigten Optionen einer Anlage. Bis 2.17.3 fielen sie still auf die Grundeinstellung zurück und ersetzten die
    vorhandenen: ein beschädigtes Backup leerte etwa die Empfänger der Alarmmeldung, auch in der Vorschau ohne Warnung. Geprüft wird nur, was
    ein Backup von Alarmageddon nie anders schreibt (Art der Werte, Einträge, die beim Prüfen wegfallen); ältere Formen (Meldungen bis 0.8.0,
    Abstände in Stunden, HealthCheck aus 1.65.0 und 1.68.0, Alarm-Zusatz) lesen die Prüfungen weiter wie bisher.
    """
    def bad() -> vol.Invalid:
        return vol.Invalid("invalid_backup")

    if "notify" in settings:
        notify = settings["notify"]
        if not isinstance(notify, dict):
            raise bad()
        for key in ("alarm_targets", "maintenance_targets"):
            if key in notify and not isinstance(notify[key], list):
                raise bad()
        types = notify.get("types")
        if "types" in notify and not isinstance(types, dict):
            raise bad()
        for item in (types or {}).values():
            if not isinstance(item, dict) or ("targets" in item and not isinstance(item["targets"], list)):
                raise bad()
    if "presets" in settings:
        presets = settings["presets"]
        if not isinstance(presets, dict) or any(not isinstance(value, list) for value in presets.values()):
            raise bad()
    if "healthchecks" in settings:
        raw = settings["healthchecks"]
        if not isinstance(raw, list) or len(valid_healthchecks(raw)) < min(len(raw), MAX_HEALTHCHECKS):
            raise bad()
    if "recipient_groups" in settings:
        raw = settings["recipient_groups"]
        if not isinstance(raw, list) or len(valid_recipient_groups(raw)) < min(len(raw), MAX_RECIPIENT_GROUPS):
            raise bad()
    if "delivery" in settings:
        raw = settings["delivery"]
        if not isinstance(raw, dict) or len(valid_delivery_map(raw)) < min(len(raw), DELIVERY_MAX_GROUPS):
            raise bad()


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
    return {"systems": found, "missing": missing, "settings": any(backup.get(k) is not None for k in ("presets", "notify", "names_with_device", "display_names", "language", "healthchecks", "recipient_groups", "delivery", "plans")), "items": items, "targets": targets, "sounds": len(backup.get("custom_sounds") or []),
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


def _keep_active_mode(entry: ConfigEntry, options: dict[str, Any]) -> bool:
    """
    Unmittelbar vor dem Schreiben der Optionen (2.17.4, Review 2026-12-14, WS-1): ist die Anlage inzwischen in einem Modus scharf (oder in seiner
    Verzögerung, im Alarm), den das Backup abschaltet, bleibt dieser Modus eingeschaltet. _check_active_modes prüft nur am Anfang; danach liegen
    viele `await` (Töne, Einstellungen, Verlauf, neue Anlagen, Pläne). Bis 2.17.3 war eine Anlage, die in dieser Zeit scharf wurde, danach still
    deaktiviert und der Modus aus. True, wenn ein Modus eingeschaltet blieb. Nie ein Fehler: ohne lesbaren Automaten gilt das Backup.
    """
    try:
        ctl = entry.runtime_data.controller
        mode = ctl.mode
        if not mode or ctl.state == AlarmControlPanelState.DISARMED or mode not in MODE_ENABLED_KEY:
            return False
        key = MODE_ENABLED_KEY[mode]
        if options.get(key, MODE_ENABLED_DEFAULT[mode]):
            return False
        options[key] = True
        _LOGGER.warning("%s: the backup turns off the mode the alarm system is armed in; this mode stays on", entry.title)
        return True
    except Exception:  # noqa: BLE001 - neue oder nicht geladene Anlage: kein Automat, das Backup gilt
        return False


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
    if restore_settings and backup.get("language") is not None:
        await settings.async_set_language(backup["language"])
    if restore_settings and backup.get("camera_tab") is not None:
        await settings.async_set_camera_tab(backup["camera_tab"])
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
    # Verlauf: mit demselben Schalter wie Protokoll und Alarme. Nach den gemeinsamen Einstellungen (das Protokoll der Dienste nur für Dienste, die
    # es jetzt gibt) und vor den Anlagen: sobald sich deren Optionen ändern, laden sie neu, und mit der letzten Anlage ist für einen Augenblick
    # auch das Protokoll der Dienste nicht da. Nimmt nur dazu, was fehlt, und wirft nie
    if restore_log and backup.get("history_unchecked") is not None:
        await backup_history.async_restore(hass, backup["history_unchecked"])
    # Voreinstellungen zuerst und ohne Benachrichtigung: die Anlagen, deren Optionen sich gleich ändern, laden darüber neu
    # und sehen schon die neuen Voreinstellungen; die übrigen werden am Ende benachrichtigt. Jede Anlage lädt genau einmal.
    presets_changed = restore_settings and backup["presets"] is not None and await settings.async_store_presets(backup["presets"])
    reloading: set[str] = set()
    created: list[str] = []
    kept: list[str] = []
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
        # Ohne `await` bis zum Schreiben: was hier gilt, gilt auch beim Schreiben
        if _keep_active_mode(entry, options):
            kept.append(entry.title)
        if hass.config_entries.async_update_entry(entry, options=options):
            reloading.add(entry.entry_id)
    if presets_changed:
        settings.async_notify_listeners(skip=reloading)
    # Nach den Plänen der Anlagen (1.137.0): Plan und Einstellungen tragen dieselben Namen, Namen aus Plänen älterer Backups kommen dazu. Zusatz
    try:
        await display_names.async_reconcile(hass)
    except Exception:  # noqa: BLE001
        _LOGGER.exception("Restoring the display names failed")
    return {**result, "created": created, "kept_modes": kept}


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


# ----- Backups in der Integration (0.38.0): bis zu MAX_BACKUPS eigene und die letzten automatischen, neueste zuerst -----
#
# Je Backup eine eigene Datei (Entscheid des Nutzers 2026-12-05). Bis dahin lagen alle Backups samt Protokoll, Tönen und Planbildern in einer Ablage
# (BACKUPS_STORE_KEY), die bei jedem Erstellen, Löschen und Lesen ganz geladen und geschrieben wurde. Jetzt, alles im Verzeichnis `.storage` von
# Home Assistant (Ablagen wie alle anderen der Integration: sicher geschrieben, im Backup von Home Assistant enthalten):
#
# - `alarmageddon.backup.<Kennung>`: ein Backup `{"id", "name", "created", "auto", "data"}`. Erstellen schreibt nur diese Datei, Löschen entfernt
#   nur sie, Lesen, Herunterladen und Wiederherstellen lesen nur sie. Ein beschädigtes Backup fehlt in der Liste und reisst die anderen nie mit.
# - `alarmageddon.backup_blob.<Prüfsumme>`: eine grosse Datei (eigener Ton, Planbild) `{"data": Base64}`. Sie liegt nur einmal da, auch wenn
#   mehrere Backups sie nennen (das Backup nennt die Prüfsumme), und fällt weg, wenn kein Backup sie mehr nennt.
# - `alarmageddon.backups_index`: das Verzeichnis (Kennung, Name, Zeitpunkt, automatisch, Namen der Anlagen; dazu je Backup Grösse und Zeitstempel
#   seiner Datei und die Prüfsummen, die es nennt). Es trägt die Liste im Panel und die Frage "ist ein automatisches Backup fällig?", ohne einen
#   Inhalt zu lesen. Es gilt nur, solange es zu den Dateien passt; sonst wird es aus ihnen nachgeführt (nur die Dateien, die nicht passen).
#
# Der Bestand der früheren Form wird beim ersten Zugriff einmal umgestellt (`_migrate`).

BACKUP_FILE_PREFIX = f"{DOMAIN}.backup."
BLOB_FILE_PREFIX = f"{DOMAIN}.backup_blob."
INDEX_STORE_KEY = f"{BACKUPS_STORE_KEY}_index"
INDEX_LAYOUT = 2  # 1 (ohne Angabe): das Verzeichnis der einen Ablage bis 1.149.0
# Kennung und Prüfsumme stehen im Dateinamen: nur diese Formen, nie ein freier Text (er käme als Pfad ins Dateisystem). \Z statt $: ein
# Zeilenumbruch am Ende gehört nicht dazu
BACKUP_ID = re.compile(r"\A[0-9a-f]{12}\Z")
BLOB_DIGEST = re.compile(r"\A[0-9a-f]{64}\Z")
_BACKUP_FILE = re.compile(r"^" + re.escape(BACKUP_FILE_PREFIX) + r"([0-9a-f]{12})\Z")
_BLOB_FILE = re.compile(r"^" + re.escape(BLOB_FILE_PREFIX) + r"([0-9a-f]{64})\Z")


def _lock(hass: HomeAssistant) -> asyncio.Lock:
    """
    Eine Änderung der Backups nach der anderen (1.63.0): Erstellen und Löschen lesen das Verzeichnis, ändern Dateien und räumen gemeinsame Dateien
    auf. Liefen das automatische Backup und "Backup erstellen" oder "Löschen" im Panel gleichzeitig, entstünden zwei gleiche automatische Backups,
    oder das Aufräumen nähme einem Backup, das gerade entsteht, seine Töne und Bilder.
    """
    return hass.data.setdefault(f"{DOMAIN}_backup_lock", asyncio.Lock())


def _backup_store(hass: HomeAssistant, backup_id: str) -> Store:
    # Serialisiert im Executor (1.141.0): der Inhalt gehört nur uns (frisch geladen oder eigene Kopie), niemand sonst hält ihn
    return Store(hass, 1, f"{BACKUP_FILE_PREFIX}{backup_id}", serialize_in_event_loop=False)


def _blob_store(hass: HomeAssistant, digest: str) -> Store:
    return Store(hass, 1, f"{BLOB_FILE_PREFIX}{digest}", serialize_in_event_loop=False)


def _index_store(hass: HomeAssistant) -> Store:
    return Store(hass, 1, INDEX_STORE_KEY)


def _legacy_store(hass: HomeAssistant) -> Store:
    """Die eine Ablage aller Backups bis 1.149.0; es gibt sie nur noch bis zur Umstellung."""
    return Store(hass, 1, BACKUPS_STORE_KEY, serialize_in_event_loop=False)


def _names(directory: str) -> list[str]:
    try:
        return os.listdir(directory)
    except OSError:
        return []


def _stat(path: str) -> list[int] | None:
    try:
        info = os.stat(path)
    except OSError:
        return None
    return [info.st_size, info.st_mtime_ns]


def _scan(directory: str) -> tuple[dict[str, list[int]], set[str], bool]:
    """
    Im Executor: was an Backups auf der Platte liegt. Kennung -> Grösse und Zeitstempel der Datei, die Prüfsummen der gemeinsamen Dateien und ob es
    die Ablage der früheren Form noch gibt. Nur Namen in genau der erwarteten Form zählen (eine von Home Assistant als beschädigt umbenannte Datei
    nicht).
    """
    files: dict[str, list[int]] = {}
    blobs: set[str] = set()
    names = _names(directory)
    for name in names:
        if (match := _BACKUP_FILE.match(name)) is not None:
            if (signature := _stat(os.path.join(directory, name))) is not None:
                files[match[1]] = signature
        elif (match := _BLOB_FILE.match(name)) is not None:
            blobs.add(match[1])
    return files, blobs, BACKUPS_STORE_KEY in names


async def _async_scan(hass: HomeAssistant) -> tuple[dict[str, list[int]], set[str], bool]:
    return await hass.async_add_executor_job(_scan, hass.config.path(STORAGE_DIR))


async def _signature(hass: HomeAssistant, backup_id: str) -> list[int] | None:
    """Grösse und Zeitstempel der Datei eines Backups; None ohne Datei."""
    return await hass.async_add_executor_job(_stat, hass.config.path(STORAGE_DIR, f"{BACKUP_FILE_PREFIX}{backup_id}"))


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
    """Alles in einem Backup, das als grosse Datei einmal auf der Platte liegt (nach Prüfsumme): eigene Töne (`wav`) und Bilder des Plans (`data`)."""
    return [*((s, "wav") for s in _sounds_of(data)), *((i, "data") for i in _plan_images_of(data))]


def _digests_of(data: dict[str, Any]) -> list[str]:
    """Die Prüfsummen der gemeinsamen Dateien, die ein abgelegtes Backup nennt."""
    return sorted({digest for item, _field in _blobs_of(data) if isinstance(digest := item.get("sha256"), str) and BLOB_DIGEST.match(digest)})


def _row(item: dict[str, Any]) -> dict[str, Any]:
    """Die Zeile des Verzeichnisses zu einem Backup: ohne den Inhalt, mit den Prüfsummen, die es nennt (für das Aufräumen der gemeinsamen Dateien)."""
    systems = item["data"].get("systems")
    return {
        "id": item["id"], "name": item["name"] if isinstance(item.get("name"), str) else "", "created": item.get("created") if isinstance(item.get("created"), str) else None,
        "auto": bool(item.get("auto")), "systems": [s.get("title") for s in systems if isinstance(s, dict)] if isinstance(systems, list) else [],
        "blobs": _digests_of(item["data"]),
    }


def _sizes(directory: str, rows: list[dict[str, Any]]) -> list[int | None]:
    """
    Im Executor: Grösse jedes Backups auf der Platte (1.151.0, Wunsch des Nutzers 2026-12-05), seine Datei und die gemeinsamen Dateien, die es
    nennt (Töne, Planbilder; eine Datei, die mehrere Backups nennen, zählt bei jedem). None, wenn die Datei des Backups fehlt (noch in der Ablage
    der früheren Form): nie eine geschätzte Zahl.
    """
    blob_sizes: dict[str, int | None] = {}
    out: list[int | None] = []
    for row in rows:
        backup_id = row.get("id")
        own = _stat(os.path.join(directory, f"{BACKUP_FILE_PREFIX}{backup_id}")) if isinstance(backup_id, str) and BACKUP_ID.match(backup_id) else None
        if own is None:
            out.append(None)
            continue
        total = own[0]
        for digest in row.get("blobs") or []:
            if not isinstance(digest, str) or not BLOB_DIGEST.match(digest):
                continue
            if digest not in blob_sizes:
                found = _stat(os.path.join(directory, f"{BLOB_FILE_PREFIX}{digest}"))
                blob_sizes[digest] = found[0] if found is not None else None
            total += blob_sizes[digest] or 0
        out.append(total)
    return out


async def _with_sizes(hass: HomeAssistant, rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Die Zeilen fürs Panel mit der Grösse; ein Fehler beim Messen lässt nur die Grösse weg, nie die Liste."""
    public = _public(rows)
    try:
        sizes = await hass.async_add_executor_job(_sizes, hass.config.path(STORAGE_DIR), rows)
    except Exception as err:  # noqa: BLE001 - die Grösse ist nur Anzeige
        _LOGGER.debug("Grösse der Backups nicht lesbar (%s)", type(err).__name__)
        return public
    return [{**row, "size": size} for row, size in zip(public, sizes, strict=True)]


def _public(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Was das Panel bekommt: Kennung, Name, Zeitpunkt, automatisch und die Namen der Anlagen."""
    return [{key: row.get(key) for key in ("id", "name", "created", "auto", "systems")} for row in rows]


def _newest_first(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return sorted(rows, key=lambda row: str(row.get("created") or ""), reverse=True)


async def _read(hass: HomeAssistant, backup_id: str) -> dict[str, Any] | None:
    """
    Ein Backup aus seiner Datei. None, wenn sie fehlt oder nicht lesbar ist: nie ein Fehler, die übrigen Backups bleiben, wie sie sind. Im Log steht
    nur die Kennung, nie ein Inhalt.
    """
    try:
        stored = await _backup_store(hass, backup_id).async_load()
    except Exception as err:  # noqa: BLE001 - ein beschädigtes Backup reisst die anderen nie mit
        _LOGGER.warning("The backup %s could not be read (%s)", backup_id, type(err).__name__)
        return None
    if not isinstance(stored, dict) or not isinstance(stored.get("data"), dict):
        return None
    return {**stored, "id": backup_id}  # die Kennung ist die des Dateinamens


async def _read_blob(hass: HomeAssistant, digest: str) -> str | None:
    try:
        stored = await _blob_store(hass, digest).async_load()
    except Exception as err:  # noqa: BLE001 - fehlt eine Datei, fehlt nur sie
        _LOGGER.warning("A shared file of the backups could not be read (%s)", type(err).__name__)
        return None
    value = stored.get("data") if isinstance(stored, dict) else None
    return value if isinstance(value, str) else None


async def _load_index(hass: HomeAssistant) -> tuple[list[dict[str, Any]], dict[str, Any]] | None:
    """Das Verzeichnis: Zeilen und die Dateien, die sich nicht lesen liessen; None, wenn es fehlt, beschädigt ist oder von einer früheren Form stammt."""
    try:
        index = await _index_store(hass).async_load()
    except Exception:  # noqa: BLE001 - ein beschädigtes Verzeichnis heisst nur: aus den Dateien neu aufbauen
        return None
    if not isinstance(index, dict) or index.get("layout") != INDEX_LAYOUT or not isinstance(index.get("backups"), list):
        return None
    rows = [r for r in index["backups"] if isinstance(r, dict) and isinstance(r.get("id"), str) and BACKUP_ID.match(r["id"]) and isinstance(r.get("blobs"), list)]
    broken = index.get("broken")
    return rows, ({k: v for k, v in broken.items() if isinstance(k, str)} if isinstance(broken, dict) else {})


def _fits(rows: list[dict[str, Any]], broken: dict[str, Any], files: dict[str, list[int]]) -> bool:
    """Passt das Verzeichnis zu den Dateien? Genau dieselben Backups, jede Datei so gross und so alt wie beim Eintragen."""
    listed = {**broken, **{row["id"]: row.get("sig") for row in rows}}
    return len(listed) == len(rows) + len(broken) and listed == files


async def _save_index(hass: HomeAssistant, rows: list[dict[str, Any]], broken: dict[str, Any]) -> None:
    """Zusatz: scheitert das Schreiben, passt das Verzeichnis beim nächsten Mal nicht und wird aus den Dateien nachgeführt."""
    try:
        await _index_store(hass).async_save({"layout": INDEX_LAYOUT, "backups": rows, "broken": broken})
    except Exception as err:  # noqa: BLE001 - das Verzeichnis ist Zusatz
        _LOGGER.warning("The index of the backups could not be written (%s)", type(err).__name__)


async def _reconcile(hass: HomeAssistant) -> tuple[list[dict[str, Any]], dict[str, Any], set[str]]:
    """
    Unter der Sperre: das Verzeichnis, wie es zu den Dateien passt. Zeilen, deren Datei unverändert da ist, bleiben (in ihrer Reihenfolge); eine
    fehlende Datei nimmt ihre Zeile mit; eine neue oder geänderte Datei wird gelesen (nur sie), eine nicht lesbare gemerkt, damit sie nicht jedes
    Mal wieder gelesen wird. Geschrieben wird nur, wenn sich etwas geändert hat. Gibt Zeilen, nicht lesbare Dateien und die Prüfsummen der
    gemeinsamen Dateien auf der Platte zurück.
    """
    files, blobs, _legacy = await _async_scan(hass)
    loaded = await _load_index(hass)
    rows, broken = loaded if loaded is not None else ([], {})
    kept = [row for row in rows if row["id"] in files and files[row["id"]] == row.get("sig")]
    known = {row["id"] for row in kept}
    still_broken = {backup_id: signature for backup_id, signature in broken.items() if backup_id not in known and files.get(backup_id) == signature}
    fresh: list[dict[str, Any]] = []
    for backup_id, signature in files.items():
        if backup_id in known or backup_id in still_broken:
            continue
        if (item := await _read(hass, backup_id)) is None:
            still_broken[backup_id] = signature
            continue
        fresh.append({**_row(item), "sig": signature})
    if fresh:
        kept = _newest_first([*fresh, *kept])
    if loaded is None or fresh or len(kept) != len(rows) or still_broken != broken:
        await _save_index(hass, kept, still_broken)
    return kept, still_broken, blobs


# ----- Umstellung des Bestands: die eine Ablage bis 1.149.0 wird zu einer Datei je Backup -----


async def _load_legacy(hass: HomeAssistant) -> tuple[list[dict[str, Any]], dict[str, str]]:
    """
    Die Backups der früheren Ablage mit ihren Kennungen von heute und die gemeinsamen Dateien nach Prüfsumme. Einträge ohne Kennung oder Inhalt
    waren schon bisher keine Backups (sie standen in keiner Liste) und fallen weg.
    """
    data = await _legacy_store(hass).async_load()
    items = data.get("backups") if isinstance(data, dict) else None
    blobs = data.get("blobs") if isinstance(data, dict) and isinstance(data.get("blobs"), dict) else {}
    out: list[dict[str, Any]] = []
    used: set[str] = set()
    for item in items if isinstance(items, list) else []:
        if not isinstance(item, dict) or not isinstance(item.get("id"), str) or not isinstance(item.get("data"), dict):
            continue
        out.append({"id": _legacy_id(item["id"], used), "name": item["name"] if isinstance(item.get("name"), str) else "", "created": item.get("created"),
                    "auto": bool(item.get("auto")), "data": item["data"]})
    return out, {k: v for k, v in blobs.items() if isinstance(k, str) and isinstance(v, str)}


def _legacy_id(old: str, used: set[str]) -> str:
    """
    Die Kennung eines Backups der früheren Ablage. Sie bleibt, wenn sie die Form von heute hat (alle von der Integration vergebenen haben sie);
    sonst oder doppelt entsteht eine aus ihr selbst, bei jedem Versuch dieselbe: eine wiederholte Umstellung legt nie ein Backup zweimal an.
    """
    candidate, round_ = old, 0
    while not BACKUP_ID.match(candidate) or candidate in used:
        candidate = hashlib.sha256(f"{old}#{round_}".encode()).hexdigest()[:12]
        round_ += 1
    used.add(candidate)
    return candidate


async def _migrate(hass: HomeAssistant) -> bool:
    """
    Unter der Sperre: den Bestand der früheren Ablage einmal in die neue Form bringen. True, wenn es keine frühere Ablage (mehr) gibt.

    Nie ein Backup verlieren: die frühere Ablage wird erst entfernt, wenn jedes Backup und jede gemeinsame Datei geschrieben und wieder gelesen
    ist. Scheitert etwas, bleibt sie und gilt weiter (Liste, Herunterladen und Wiederherstellen nehmen dann auch aus ihr, `_pending_legacy`); der
    nächste Zugriff versucht es wieder. Wiederholbar: was schon in der neuen Form da ist (Abbruch mittendrin, Neustart), wird nicht noch einmal
    geschrieben und nie verdoppelt, die Kennungen sind bei jedem Versuch dieselben. Im Log steht nie ein Inhalt.
    """
    files, on_disk, legacy = await _async_scan(hass)
    if not legacy:
        return True
    try:
        items, blobs = await _load_legacy(hass)
        for digest in sorted({d for item in items for d in _digests_of(item["data"])}):
            # Eine Prüfsumme, deren Datei schon in der früheren Ablage fehlte, bleibt eine Lücke wie bisher (der Ton fehlt beim Herunterladen)
            if digest in blobs and digest not in on_disk:
                await _blob_store(hass, digest).async_save({"data": blobs[digest]})
            if digest in blobs and await _read_blob(hass, digest) != blobs[digest]:
                # Die Datei wieder weg: sonst gälte sie beim nächsten Versuch als "schon da" und würde nie neu geschrieben
                await _blob_store(hass, digest).async_remove()
                raise OSError("blob not readable")
        moved: list[dict[str, Any]] = []
        for item in items:
            # Schon da (Abbruch beim letzten Mal) und lesbar: so lassen. Ein Backup, das inzwischen neu geschrieben wurde, bleibt das neuere
            if item["id"] in files and await _read(hass, item["id"]) is not None:
                continue
            await _backup_store(hass, item["id"]).async_save(item)
            written = await _read(hass, item["id"])
            if written is None or not await hass.async_add_executor_job(operator.eq, written["data"], item["data"]):
                # Die Datei wieder weg: sonst gälte sie beim nächsten Versuch als "schon da"
                await _backup_store(hass, item["id"]).async_remove()
                raise OSError("backup not readable")
            moved.append(item)
        # Das Verzeichnis in der Reihenfolge der früheren Ablage (neueste zuerst); was schon vorher da war, führt die nächste Liste aus den Dateien nach
        signatures, _blobs, _legacy = await _async_scan(hass)
        await _save_index(hass, [{**_row(item), "sig": signatures.get(item["id"])} for item in moved], {})
        await _legacy_store(hass).async_remove()
    except Exception as err:  # noqa: BLE001 - die frühere Ablage bleibt und gilt weiter
        _LOGGER.error("The backups could not be moved to one file each; they stay in the previous store and the next access tries again (%s)", type(err).__name__)
        return False
    return True


async def _pending_legacy(hass: HomeAssistant, files: dict[str, list[int]]) -> tuple[list[dict[str, Any]], dict[str, str]]:
    """Nur nach einer gescheiterten Umstellung: die Backups der früheren Ablage, die es in der neuen Form noch nicht gibt, mit ihren gemeinsamen Dateien."""
    try:
        items, blobs = await _load_legacy(hass)
    except Exception as err:  # noqa: BLE001 - nicht lesbar: es gilt, was in der neuen Form da ist
        _LOGGER.warning("The previous store of the backups could not be read (%s)", type(err).__name__)
        return [], {}
    return [item for item in items if item["id"] not in files], blobs


# ----- Liste, Erstellen, Lesen, Löschen -----


async def async_list_backups(hass: HomeAssistant) -> list[dict[str, Any]]:
    """Ohne den Inhalt: Kennung, Zeitpunkt und die Namen der gesicherten Anlagen. Aus dem Verzeichnis, solange es zu den Dateien passt."""
    files, _blobs, legacy = await _async_scan(hass)
    if not legacy and (loaded := await _load_index(hass)) is not None and _fits(*loaded, files):
        return await _with_sizes(hass, loaded[0])
    async with _lock(hass):
        migrated = await _migrate(hass)
        rows, _broken, _blobs = await _reconcile(hass)
        if not migrated:
            pending, _old_blobs = await _pending_legacy(hass, {row["id"]: [] for row in rows})
            rows = _newest_first([*rows, *(_row(item) for item in pending)])
    return await _with_sizes(hass, rows)


async def async_create_backup(hass: HomeAssistant, integration_version: str | None, name: str = "", auto: bool = False) -> dict[str, Any] | None:
    async with _lock(hass):
        return await _create_backup(hass, integration_version, name, auto)


async def _create_backup(hass: HomeAssistant, integration_version: str | None, name: str, auto: bool) -> dict[str, Any] | None:
    # Auch automatische Backups tragen Protokoll, Alarme und Verlauf (1.122.0, Wunsch des Nutzers 2026-12-03: beide Arten sollen dasselbe enthalten)
    data = await async_export(hass, integration_version)
    migrated = await _migrate(hass)
    rows, broken, on_disk = await _reconcile(hass)
    name = " ".join(name.split())[:60]
    newest_row = next((r for r in rows if r.get("auto")), None) if auto else None
    # Nur das neueste automatische Backup wird gelesen (für den Vergleich), kein anderes
    newest = await _read(hass, newest_row["id"]) if newest_row is not None else None
    # Kopieren, Prüfsummen und Vergleich grosser Daten im Executor (1.141.0): `data` gehört nur uns (async_export kopiert), `newest` ist frisch geladen
    stored, blobs, same, changed = await hass.async_add_executor_job(_prepare, data, newest)
    if same and not changed:
        return None
    # Gemeinsame Dateien zuerst: ein Backup nennt nie eine Prüfsumme, deren Datei noch nicht da ist. Was schon da liegt, wird nicht noch einmal geschrieben
    for digest, content in blobs.items():
        if digest not in on_disk:
            await _blob_store(hass, digest).async_save({"data": content})
            on_disk.add(digest)
    if same:
        # Die Einstellungen haben sich nicht geändert: kein zweites gleiches Backup (die fünf sollen verschiedene Stände zeigen). Protokoll und
        # Verlauf laufen aber weiter: das neueste automatische Backup bekommt ihren Stand und den Zeitpunkt von jetzt.
        item = {"id": newest_row["id"], "name": newest_row.get("name") or "", "created": data["created"], "auto": True, "data": stored}
        await _backup_store(hass, item["id"]).async_save(item)
        rows = [{**_row(item), "sig": await _signature(hass, item["id"])} if r is newest_row else r for r in rows]
        await _drop_unused_blobs(hass, rows, broken, on_disk, migrated)
        await _save_index(hass, rows, broken)
        return None
    item = {"id": uuid.uuid4().hex[:12], "name": name, "created": data["created"], "auto": auto, "data": stored}
    await _backup_store(hass, item["id"]).async_save(item)
    rows = [{**_row(item), "sig": await _signature(hass, item["id"])}, *rows]
    # Eigene und automatische Backups zählen getrennt: zehn eigene und dazu die letzten automatischen (Standard fünf, höchstens 50, die Wahl des Nutzers)
    manual = [b for b in rows if not b.get("auto")][:MAX_BACKUPS]
    automatic = [b for b in rows if b.get("auto")][:(await async_get_settings(hass)).auto_backup["keep"]]
    keep = {b["id"] for b in (*manual, *automatic)}
    for row in rows:
        if row["id"] not in keep:
            await _backup_store(hass, row["id"]).async_remove()
    rows = [b for b in rows if b["id"] in keep]
    await _drop_unused_blobs(hass, rows, broken, on_disk, migrated)
    await _save_index(hass, rows, broken)
    return {"id": item["id"], "name": name, "created": item["created"], "auto": auto, "systems": [s["title"] for s in data["systems"]]}


async def _drop_unused_blobs(hass: HomeAssistant, rows: list[dict[str, Any]], broken: dict[str, Any], on_disk: set[str], migrated: bool) -> None:
    """
    Gemeinsame Dateien (Töne, Planbilder), die kein Backup mehr nennt, fallen weg: jede liegt nur einmal da, auch in zehn Backups. Nie raten:
    solange ein Backup nicht lesbar ist oder die frühere Ablage noch nicht umgestellt ist, ist nicht bekannt, was sie nennen, und alles bleibt.
    """
    if broken or not migrated:
        return
    used = {digest for row in rows for digest in row.get("blobs") or []}
    for digest in sorted(on_disk - used):
        await _blob_store(hass, digest).async_remove()


def _prepare(data: dict[str, Any], newest: dict[str, Any] | None) -> tuple[dict[str, Any], dict[str, str], bool, bool]:
    """
    Im Executor: das Backup als eigene Kopie und seine grossen Dateien nach Prüfsumme (die Töne und Bilder liegen einmal auf der Platte, das
    Backup nennt nur die Prüfsumme). Dazu, ob es dieselben Einstellungen trägt wie das neueste automatische (`newest`) und ob sich trotzdem etwas
    geändert hat (Protokoll, Alarme, Verlauf).
    """
    stored = copy.deepcopy(data)
    blobs: dict[str, str] = {}
    for item, field in _blobs_of(stored):
        digest = hashlib.sha256(item[field].encode()).hexdigest()
        blobs[digest] = item.pop(field)
        item["sha256"] = digest
    same = newest is not None and _same(newest["data"], stored)
    return stored, blobs, same, same and newest["data"] != stored


def _same(old: dict[str, Any], new: dict[str, Any]) -> bool:
    """
    Gleiche Einstellungen: ohne Zeitpunkt, Version der Integration und ohne Protokoll und Alarme der Anlagen und den Verlauf (sie ändern sich
    laufend; sonst gälte jedes automatische Backup als neu).
    """
    skip = ("created", "integration_version", "history")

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
    """Der ganze Inhalt eines Backups, mit Tönen und Bildern: gelesen wird nur seine Datei und die gemeinsamen Dateien, die es nennt."""
    if not BACKUP_ID.match(backup_id):
        return None  # nie ein Pfad aus einem freien Text
    item = await _read(hass, backup_id)
    blobs: dict[str, str] = {}
    if item is None:
        _files, _on_disk, legacy = await _async_scan(hass)
        if not legacy:
            return None
        # Nur nach einer gescheiterten Umstellung: das Backup liegt noch in der früheren Ablage
        pending, blobs = await _pending_legacy(hass, {})
        if (item := next((b for b in pending if b["id"] == backup_id), None)) is None:
            return None
    data = item["data"]
    for digest in _digests_of(data):
        if digest not in blobs and (content := await _read_blob(hass, digest)) is not None:
            blobs[digest] = content
    return _with_blobs(data, blobs)


def _with_blobs(data: dict[str, Any], blobs: dict[str, str]) -> dict[str, Any]:
    """
    Das Backup mit seinen Tönen und Bildern statt der Prüfsummen. Was sich dabei ändert, entsteht neu (Einstellungen, Pläne, Anlagen mit Plan);
    der geladene Inhalt selbst bleibt unberührt.
    """

    def plan_with_images(plans: dict[str, Any]) -> dict[str, Any]:
        if not isinstance(plans.get("images"), list):
            return plans
        # Bilder der Pläne zurückholen; fehlt die gemeinsame Datei eines Bilds, steht sein Stockwerk ohne Bild da und alles andere kommt zurück (Review
        # LOG-29, Entscheid des Nutzers). Jeder andere Schaden bleibt, wie er ist: das Zurückholen lehnt das Backup dann ab
        images = [{"id": i.get("id"), "mime": i.get("mime"), "data": blob} for i in _images_in(plans) if (blob := i.get("data") or blobs.get(str(i.get("sha256"))))]
        missing = {i["id"] for i in _images_in(plans) if isinstance(i.get("id"), str) and not i.get("data") and BLOB_DIGEST.match(str(i.get("sha256"))) and not blobs.get(i["sha256"])}
        out = {**plans, "images": images}
        if missing and isinstance(plans.get("floors"), list):
            _LOGGER.warning("The stored file of floor plan image %s is missing; the backup has the floor without it", ", ".join(sorted(missing)))
            out["floors"] = [without_image(f) if isinstance(f, dict) and isinstance(f.get("image"), str) and f["image"] in missing else f for f in plans["floors"]]
        return out

    out = dict(data)
    settings = data.get("settings")
    if isinstance(settings, dict):
        out["settings"] = settings = dict(settings)
        if isinstance(settings.get("custom_sounds"), list):
            restored = []
            for sound in _sounds_of(data):
                wav = sound.get("wav") or blobs.get(str(sound.get("sha256")))
                if wav:
                    restored.append({"id": sound.get("id"), "name": sound.get("name"), "wav": wav})
            settings["custom_sounds"] = restored
        if isinstance(settings.get("plans"), dict):
            settings["plans"] = plan_with_images(settings["plans"])
    if isinstance(data.get("systems"), list):
        out["systems"] = [{**s, "plan": plan_with_images(s["plan"])} if isinstance(s, dict) and isinstance(s.get("plan"), dict) else s for s in data["systems"]]
    return out


async def async_delete_backup(hass: HomeAssistant, backup_id: str) -> bool:
    """Entfernt nur die Datei dieses Backups (und gemeinsame Dateien, die danach kein Backup mehr nennt)."""
    if not BACKUP_ID.match(backup_id):
        return False  # nie ein Pfad aus einem freien Text
    async with _lock(hass):
        migrated = await _migrate(hass)
        rows, broken, on_disk = await _reconcile(hass)
        found = any(row["id"] == backup_id for row in rows)
        if found:
            await _backup_store(hass, backup_id).async_remove()
            rows = [row for row in rows if row["id"] != backup_id]
        if not migrated:
            # Nur nach einer gescheiterten Umstellung: auch aus der früheren Ablage, sonst brächte der nächste Versuch das Backup zurück
            found = await _drop_from_legacy(hass, backup_id) or found
        if not found:
            return False
        await _drop_unused_blobs(hass, rows, broken, on_disk, migrated)
        await _save_index(hass, rows, broken)
        return True


async def _drop_from_legacy(hass: HomeAssistant, backup_id: str) -> bool:
    """Ein Backup aus der früheren Ablage nehmen (sie wird wie bis 1.149.0 ganz geschrieben); ihre gemeinsamen Dateien bleiben bis zur Umstellung."""
    try:
        items, blobs = await _load_legacy(hass)
        rest = [item for item in items if item["id"] != backup_id]
        if len(rest) == len(items):
            return False
        await _legacy_store(hass).async_save({"backups": rest, "blobs": blobs})
        return True
    except Exception as err:  # noqa: BLE001 - die frühere Ablage bleibt, wie sie ist
        _LOGGER.warning("The previous store of the backups could not be changed (%s)", type(err).__name__)
        return False
