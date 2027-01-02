"""
WebSocket-Befehle des Panels. Nur für Administratoren (das Panel selbst
ist es auch). Jede Anlage wird über ihre Config-Entry-ID angesprochen;
fremde IDs lehnt jeder Befehl ab (LEARNINGS).

Einzige Ausnahme (1.151.0): `plan_view` für die Dashboard-Karte "Plan" liest den
Plan einer Anlage auch für Benutzer ohne Administratorrechte, aber nur, wenn die
Anlage ihn freigegeben hat (siehe dort und tests/test_security.py, VIEWER_COMMANDS).

Texte liefert der Server keine: Fehler kommen als Schlüssel
(translation_key), das Panel formuliert sie in der Sprache von HA.
"""

from __future__ import annotations

import asyncio
from datetime import timedelta
import logging
import re
import secrets
import time
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.components.http.auth import async_sign_path
from homeassistant.config_entries import ConfigEntry, ConfigEntryState
from homeassistant.const import CONF_NAME
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers import area_registry as ar
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.loader import async_get_integrations
from homeassistant.util import slugify

_LOGGER = logging.getLogger(__name__)

from . import backup, backup_upload, custom_sounds, display_names, last_change, plans, reception
from .code import hash_code, match_code
from .systems import async_create_system, new_system_name, own_sensors, without_own
from .const import (
    CAMERA_LAST_URL,
    CAMERA_RE,
    CAMERA_URL_VALID,
    CONF_CAMERA_SETTINGS,
    CONF_CAMERAS,
    DATA_CAMERA_IMAGES,
    DATA_PAST_VISION,
    BACKUP_UPLOAD_CHUNK_MAX,
    CONF_REALARM_COUNT,
    CONF_REALARM_ENABLED,
    CONF_REALARM_PER_MODE,
    CONF_REALARM_SCOPES,
    REALARM_COUNT_RANGE,
    realarm_count,
    realarm_scope,
    BATTERY_CHECKS_RANGE,
    BATTERY_THRESHOLD_RANGE,
    AUTO_BACKUP_DAYS,
    AUTO_BACKUP_KEEP_MAX,
    MAX_BACKUPS,
    MAX_CAMERAS,
    OFFLINE_MINUTES_RANGE,
    SELFTEST_HOURS_KEYS,
    SELFTEST_MINUTES_RANGE,
    CODE_PATTERN,
    CONF_CODE_ACK_REQUIRED,
    CONF_CODE_MODE_REQUIRED,
    CONF_CODE_ARM_REQUIRED,
    CONF_CODES,
    DATA_RECIPIENT_GROUPS,
    RECIPIENT_GROUP_NAME_MAX,
    MAX_GROUP_MEMBERS,
    MAX_RECIPIENT_GROUPS,
    MAX_CODES,
    CONF_CONFIRM_WINDOW,
    CONF_ENTRY_DELAY,
    MAX_CONFIRM_WINDOW,
    CONF_ENTRY_SENSORS,
    CONF_SENSORS,
    CONF_EXIT_DELAY_PREFIX,
    CONF_ALWAYS_ENABLED,
    CONF_NIGHT_ENABLED,
    CONF_MONITOR_ENABLED,
    CONF_ACCENT,
    LANGUAGES,
    ACCENTS,
    CONF_LOCKS,
    CONF_PLAN_CARD,
    LOCK_RE,
    CONF_MONITOR_SENSORS,
    MAX_LOCKS,
    CONF_MONITORS,
    CONF_ROUTINES,
    MODE_ENABLED_DEFAULT,
    MODE_ENABLED_KEY,
    CONF_PER_MODE_SENSORS,
    CONF_PER_MODE_SETTINGS,
    CONF_SENSOR_MODES,
    CONF_SENSOR_OPTIONS,
    CONF_WORKFLOW_END,
    CONF_WORKFLOWS_AFTER,
    CHIMES,
    DATA_CUSTOM_SOUNDS,
    DATA_PLANS,
    DATA_SETTINGS,
    DATA_RECEPTION,
    DECHIMES,
    MAX_CUSTOM_SECONDS,
    MAX_CUSTOM_SOUNDS,
    MAX_CUSTOM_TOTAL_BYTES,
    MAX_UPLOAD_BYTES,
    CONF_WORKFLOWS_ARMED,
    CONF_WORKFLOWS_DISARMED,
    CONF_WORKFLOWS_REPORT,
    CONF_EVENT_NOTIFY,
    EVENT_NOTIFY_ALWAYS,
    EVENT_NOTIFY_KINDS,
    CONF_WORKFLOWS_ARMING,
    CONF_WORKFLOWS_ENTRY,
    CONF_WORKFLOWS,
    CONF_ZONE_PREFIX,
    MAX_NOTIFY_EXCLUDE,
    NOTIFY_EXCLUDE_KINDS,
    NOTIFY_MODE_KINDS,
    NOTIFY_TYPES,
    PREALARMS,
    SOUNDS,
    SOUNDS_URL_PATH,
    WORKFLOW_TRIGGERS,
    DATA_MONITOR,
    DATA_HEALTHCHECK,
    DATA_SELFTEST,
    DOMAIN,
    HEALTHCHECK_INTERVAL_RANGE,
    DATA_DELIVERY,
    DELIVERY_FAIL_MAX,
    DELIVERY_FAIL_MIN,
    DELIVERY_EVERY_MAX,
    DELIVERY_EVERY_MIN,
    DELIVERY_AGAIN_MIN,
    DELIVERY_WAIT_MIN,
    DELIVERY_FAIL_UNITS,
    DELIVERY_REPEAT_MAX,
    DELIVERY_RHYTHMS,
    HEALTHLOG_RANGES,
    HEALTHCHECK_NOTIFY_FAILS_RANGE,
    HEALTHCHECK_NAME_MAX,
    HEALTHCHECK_SUFFIX_MAX,
    HEALTHCHECK_URL_MAX,
    MAX_HEALTHCHECKS,
    MEASURE_CLASSES,
    MONITOR_NUMERIC_DOMAINS,
    MODES,
    OPEN_SENSOR_MODES,
    SENSOR_CLASSES,
    OPT_ALWAYS,
    OPT_ALWAYS_OFF,
    OPT_ENTRY,
    OPT_ENTRY_DELAY,
    SENSOR_OPTIONS,
    SENSOR_TYPES,
    WIZARD_ACTIONS,
    WIZARD_STEPS,
)
from . import battery_guard
from .camera_hold import get_holds
from .camera_tape import MIME as VIDEO_MIME
from .cameras import FILM_IMAGES_EVERY, CameraError, camera_names, cameras_of, engine_of, only_sorted, past_films, past_tapes, settings_of as camera_settings_of
from .devices import battery_of, device_field, device_sensors, display_name, free_entity_id, main_device, notify_name, system_device
from .monitor import check_margin, check_monitors, check_no_siren, no_siren_step, number
from .routines import LEAF_STATES, check_routines
from .delivery_schedule import expert_problem, valid_delivery_config
from .testrun import phases_fit, valid_phases
from .schemas import active_steps, step_list, REALARM_SCOPES, END_NOTIFY_SCHEMA, EVENT_NOTICE_SCHEMA, valid_event_notify, valid_report_step, NOTIFY_TARGETS, MONITOR_STEP, MONITORS, ROUTINES, SENSOR_MODE_VALUES, SENSOR_VALUES, SECONDS as _SECONDS, valid_after_step, valid_armed_step, valid_arming_step, valid_camera_settings, valid_cameras, valid_disarmed_step, valid_end, valid_entry_step, valid_step
from .sensor_history import BATTERY_HOURS, INCIDENT_HOURS, STATE_HOURS, async_battery_forecasts, async_get_stats, async_incident_history, async_measure_history, async_numeric_history, async_state_history
from .recipient_groups import RESERVED as RECIPIENT_RESERVED, ha_groups, service_of as recipient_service, _member as recipient_member
from .healthcheck import async_get_healthcheck
from .selftest import async_get_selftest, async_settled
from .settings import DISPLAY_ENTITY_RE, EXCLUDE_ENTITY_RE, async_get_settings, clean_display_name, sensor_type, valid_fail_suffix, valid_healthcheck_name, valid_healthcheck_url

# So lange wartet die Antwort von "data" höchstens auf den Verlauf für "Letzte Änderung" (Sekunden)
LAST_CHANGE_WAIT = 1.5

LOCK_ID = re.compile(LOCK_RE)

ALARM_SERVICES = {
    "off": "alarm_disarm",
    "home": "alarm_arm_home",
    "away": "alarm_arm_away",
    "night": "alarm_arm_night",
}


@callback
def async_register(hass: HomeAssistant) -> None:
    websocket_api.async_register_command(hass, ws_data)
    websocket_api.async_register_command(hass, ws_save_zones)
    websocket_api.async_register_command(hass, ws_arm)
    websocket_api.async_register_command(hass, ws_rename)
    websocket_api.async_register_command(hass, ws_create_system)
    websocket_api.async_register_command(hass, ws_preview_system)
    websocket_api.async_register_command(hass, ws_delete_system)
    websocket_api.async_register_command(hass, ws_reset_system)
    websocket_api.async_register_command(hass, ws_save_presets)
    websocket_api.async_register_command(hass, ws_save_system)
    websocket_api.async_register_command(hass, ws_save_notify)
    websocket_api.async_register_command(hass, ws_save_display)
    websocket_api.async_register_command(hass, ws_set_display_name)
    websocket_api.async_register_command(hass, ws_save_auto_backup)
    websocket_api.async_register_command(hass, ws_test_notify)
    websocket_api.async_register_command(hass, ws_test_end_notify)
    websocket_api.async_register_command(hass, ws_save_workflows)
    websocket_api.async_register_command(hass, ws_test_workflow)
    websocket_api.async_register_command(hass, ws_test_run)
    websocket_api.async_register_command(hass, ws_test_run_status)
    websocket_api.async_register_command(hass, ws_test_run_skip)
    websocket_api.async_register_command(hass, ws_stop_workflow)
    websocket_api.async_register_command(hass, ws_acknowledge)
    websocket_api.async_register_command(hass, ws_delete_recording)
    websocket_api.async_register_command(hass, ws_recording_replay)
    websocket_api.async_register_command(hass, ws_recording_images)
    websocket_api.async_register_command(hass, ws_film_images)
    websocket_api.async_register_command(hass, ws_delete_recording_images)
    websocket_api.async_register_command(hass, ws_save_cameras)
    websocket_api.async_register_command(hass, ws_test_camera)
    websocket_api.async_register_command(hass, ws_hold_cameras)
    websocket_api.async_register_command(hass, ws_release_camera)
    websocket_api.async_register_command(hass, ws_alarm_seen)
    websocket_api.async_register_command(hass, ws_incident_seen)
    websocket_api.async_register_command(hass, ws_delete_incident)
    websocket_api.async_register_command(hass, ws_incident_history)
    websocket_api.async_register_command(hass, ws_routine_entities)
    websocket_api.async_register_command(hass, ws_monitor_entities)
    websocket_api.async_register_command(hass, ws_sensor_candidates)
    websocket_api.async_register_command(hass, ws_test_event_notify)
    websocket_api.async_register_command(hass, ws_save_monitors)
    websocket_api.async_register_command(hass, ws_test_monitor_step)
    websocket_api.async_register_command(hass, ws_battery_forecast)
    websocket_api.async_register_command(hass, ws_sensor_history)
    websocket_api.async_register_command(hass, ws_log)
    websocket_api.async_register_command(hass, ws_export)
    websocket_api.async_register_command(hass, ws_import)
    websocket_api.async_register_command(hass, ws_restore_backup)
    websocket_api.async_register_command(hass, ws_backup_upload_start)
    websocket_api.async_register_command(hass, ws_backup_upload_chunk)
    websocket_api.async_register_command(hass, ws_backup_upload_finish)
    websocket_api.async_register_command(hass, ws_backup_upload_cancel)
    websocket_api.async_register_command(hass, ws_backups)
    websocket_api.async_register_command(hass, ws_backup_create)
    websocket_api.async_register_command(hass, ws_backup_get)
    websocket_api.async_register_command(hass, ws_backup_delete)
    websocket_api.async_register_command(hass, ws_add_code)
    websocket_api.async_register_command(hass, ws_update_code)
    websocket_api.async_register_command(hass, ws_remove_code)
    websocket_api.async_register_command(hass, ws_rename_sound)
    websocket_api.async_register_command(hass, ws_delete_sound)
    websocket_api.async_register_command(hass, ws_save_plans)
    websocket_api.async_register_command(hass, ws_plan_view)
    websocket_api.async_register_command(hass, ws_selftest_run)
    websocket_api.async_register_command(hass, ws_selftest_dismiss)
    websocket_api.async_register_command(hass, ws_selftest_checked)
    websocket_api.async_register_command(hass, ws_healthcheck_save)
    websocket_api.async_register_command(hass, ws_healthcheck_delete)
    websocket_api.async_register_command(hass, ws_healthcheck_ping)
    websocket_api.async_register_command(hass, ws_healthcheck_history)
    websocket_api.async_register_command(hass, ws_wizard)
    websocket_api.async_register_command(hass, ws_preview_group)
    websocket_api.async_register_command(hass, ws_add_group)
    websocket_api.async_register_command(hass, ws_update_group)
    websocket_api.async_register_command(hass, ws_remove_group)
    websocket_api.async_register_command(hass, ws_save_delivery)
    websocket_api.async_register_command(hass, ws_test_delivery)
    websocket_api.async_register_command(hass, ws_stop_delivery)
    websocket_api.async_register_command(hass, ws_delivery_history)


def error_key(err: BaseException) -> str:
    """
    Was das Panel von einer Ausnahme eines Geräts oder Dienstes erfährt (Review 2026-12-14, WS-10): "timeout", der Übersetzungsschlüssel von Home
    Assistant oder der Name der Art, nie der Text (er kann eine URL, einen Token oder Daten des Geräts enthalten).
    """
    if isinstance(err, TimeoutError):
        return "timeout"
    key = getattr(err, "translation_key", None)
    return key if isinstance(key, str) and key else type(err).__name__


def _entry(hass: HomeAssistant, connection, msg: dict[str, Any]) -> ConfigEntry | None:
    entry = hass.config_entries.async_get_entry(msg["entry_id"])
    if entry is None or entry.domain != DOMAIN or entry.state is not ConfigEntryState.LOADED:
        connection.send_error(msg["id"], "not_found", "Unknown alarm system")
        return None
    return entry


DATA_CODES_LOCKS = f"{DOMAIN}_code_locks"


def _codes_lock(hass: HomeAssistant, entry_id: str) -> asyncio.Lock:
    """Sperre je Anlage für Hinzufügen, Bearbeiten und Entfernen persönlicher Codes (1.63.0, Code-Review)."""
    locks: dict[str, asyncio.Lock] = hass.data.setdefault(DATA_CODES_LOCKS, {})
    return locks.setdefault(entry_id, asyncio.Lock())


@callback
def forget_codes_lock(hass: HomeAssistant, entry_id: str) -> None:
    """Die Sperre einer entfernten Anlage geht mit ihr (Review 2026-12-14, WS-10): sonst blieb je je angelegter Anlage eine liegen."""
    hass.data.get(DATA_CODES_LOCKS, {}).pop(entry_id, None)


def _stored_codes(entry: ConfigEntry) -> list[dict[str, Any]]:
    """
    Persönliche Codes aus den gespeicherten Optionen, nur vollständige Einträge, wie AlarmController.codes. Ohne den Umweg über den
    Automaten: nach dem Warten auf die Sperre lädt die Anlage vielleicht gerade neu.
    """
    return [c for c in entry.options.get(CONF_CODES) or [] if isinstance(c, dict) and c.get("hash") and c.get("salt")]


def _alarm_entity(hass: HomeAssistant, entry: ConfigEntry) -> str | None:
    return er.async_get(hass).async_get_entity_id("alarm_control_panel", DOMAIN, f"{entry.entry_id}_alarm")


def _alarm_run(entry: ConfigEntry) -> dict[str, Any]:
    """Der laufende Alarm oder Test einer Anlage; die Aktionen nach dem Quittieren gelten nicht als laufender Ablauf."""
    run = (entry.runtime_data.workflow.running or {}) if entry.runtime_data.workflow else {}
    return {} if run.get("after") else run


async def _sensor_info(hass: HomeAssistant, extra: set[str], measures: bool = True, candidates: bool = True) -> dict[str, dict[str, Any]]:
    """
    Kandidaten für Zonen: binary_sensor mit passender Geräteklasse, dazu alle
    schon gewählten (auch wenn ihre Klasse nicht passt). Batterie über den
    Batteriesensor desselben Geräts, damit jede Integration funktioniert.

    `candidates`: ohne (1.60.0) nur die gewählten Sensoren (`extra`). Die Übersicht braucht nur sie; die Kandidaten des ganzen Hauses
    (jeder Tür-, Fenster- und Bewegungssensor, mit eingeschalteter Überwachung jede Temperatur und Luftfeuchtigkeit) holt das Panel
    erst für "Sensoren hinzufügen" (ws_sensor_candidates). Bis 1.59.0 gingen sie bei jedem Öffnen der Übersicht und danach alle 30
    Sekunden über die Leitung: in einem Haus mit 400 Geräten rund 475 kB statt rund 15 kB.

    `measures`: Messwerte (Temperatur, Luftfeuchtigkeit ...) als Kandidaten der Überwachung. Ohne eingeschaltete Überwachung bietet das
    Panel sie nirgends an; dann kommen nur die schon gewählten mit (1.58.0: ein Haus hat oft Hunderte davon, und die Antwort geht bei
    jedem Öffnen der Übersicht und danach alle 30 Sekunden über die Leitung).
    """
    ent_reg = er.async_get(hass)
    dev_reg = dr.async_get(hass)
    area_reg = ar.async_get(hass)

    out: dict[str, dict[str, Any]] = {}
    # Empfang und Hardware je Gerät nur einmal: ein Gerät hat oft mehrere Sensoren (Temperatur, Luftfeuchtigkeit, Batterie ...)
    live: dict[str, dict[str, Any] | None] = {}
    hardware: dict[str, Any] = {}
    if candidates:
        # Schlösser (1.149.0): immer Kandidaten, unabhängig von der Überwachung; reine Anzeige
        states = [*hass.states.async_all("binary_sensor"), *hass.states.async_all("sensor"), *hass.states.async_all("lock")]
    else:
        states = [state for state in (hass.states.get(entity_id) for entity_id in sorted(extra)) if state is not None and state.domain in ("binary_sensor", "sensor", "lock")]
    settings = hass.data.get(DATA_SETTINGS)
    # Batterie und Empfang nur für die Geräte dieser Sensoren (1.141.0): bis 1.140.x lief dafür bei jedem Abruf die ganze Entitäts-Registry durch
    batteries, signals = device_sensors(hass, (reg.device_id for state in states if (reg := ent_reg.async_get(state.entity_id)) is not None and reg.device_id))
    for state in states:
        # Messwerte (Temperatur, Luftfeuchtigkeit, CO2 ...) für die Überwachung (1.48.0): nur Sensoren mit Zahl und Einheit. Zuerst die
        # billige Prüfung am Zustand: ein Haus hat oft Tausende "sensor"-Entitäten, die Liste wird bei jeder Abfrage des Panels gebaut.
        measure = state.entity_id.startswith("sensor.")
        if measure and not (measures and state.attributes.get("device_class") in MEASURE_CLASSES and state.attributes.get("unit_of_measurement") or state.entity_id in extra):
            continue
        reg = ent_reg.async_get(state.entity_id)
        if reg and reg.platform == DOMAIN:
            continue
        device_class = (reg.device_class or reg.original_device_class) if reg else None
        device_class = device_class or state.attributes.get("device_class")
        lock = state.domain == "lock"
        if not measure and not lock and device_class not in SENSOR_CLASSES and state.entity_id not in extra:
            continue
        device = dev_reg.async_get(reg.device_id) if reg and reg.device_id else None
        if device is not None and device.id not in live:
            live[device.id] = reception.live_signal(hass, device)
            hardware[device.id] = main_device(hass, device)
        made = hardware.get(device.id) if device is not None else None
        area_id = (reg.area_id if reg else None) or (device.area_id if device else None)
        area = area_reg.async_get_area(area_id) if area_id else None
        out[state.entity_id] = {
            "name": display_name(hass, state.entity_id),
            "device_name": (device.name_by_user or device.name) if device else None,
            "device_class": device_class,
            "type": "measure" if measure else "lock" if lock else sensor_type(hass, state.entity_id),
            "kind": "value" if measure else "state",
            "unit": state.attributes.get("unit_of_measurement") if measure else None,
            "area": area.name if area else None,
            "area_id": area.id if area else None,  # für "Sensoren dieses Bereichs übernehmen" im Plan (1.119.0)
            "platform": reg.platform if reg else None,
            "battery": batteries.get(reg.device_id) if reg and reg.device_id else None,
            "signal": signals.get(reg.device_id) if reg and reg.device_id else None,
            # ZHA und Bluetooth (seit 1.41.0): der Wert kommt direkt aus der Integration, ohne Entität; sonst None
            "signal_live": live.get(device.id) if device is not None else None,
            "manufacturer": device_field(made, "manufacturer"),
            "model": device_field(made, "model"),
            "sw_version": device_field(made, "sw_version"),
            "device_id": device.id if device else None,
        }
    # Gewählte Sensoren, die es (gerade) nicht gibt, trotzdem zeigen: der Nutzer soll sie entfernen können
    for entity_id in extra - out.keys():
        out[entity_id] = {"name": entity_id, "device_class": None, "type": "measure" if entity_id.startswith("sensor.") else "lock" if entity_id.startswith("lock.") else "other",
                          "kind": "value" if entity_id.startswith("sensor.") else "state", "unit": None, "area": None, "platform": None, "battery": None,
                          "signal": None, "signal_live": None, "manufacturer": None, "model": None, "sw_version": None, "device_id": None, "missing": True}
    # Anzeigenamen (1.126.0): `name` ist, was das Panel zeigt (mit eingeschaltetem Schalter der Anzeigename), `sensor_name` immer der Name des
    # Sensors, `alias` der Anzeigename unabhängig vom Schalter (der Plan zeigt ihn immer). Meldungen nehmen devices.notify_name
    aliases = settings.display_names if settings is not None else {}
    use = settings.use_display_names if settings is not None else True
    for entity_id, info in out.items():
        info["sensor_name"] = info["name"]
        info["alias"] = aliases.get(entity_id)
        if use and info["alias"]:
            info["name"] = info["alias"]
    return out


async def _with_integration(hass: HomeAssistant, sensors: dict[str, dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """Den Anzeigenamen der Integration je Sensor ergänzen."""
    platforms = {s["platform"] for s in sensors.values() if s["platform"]}
    integrations = await async_get_integrations(hass, platforms)
    names = {p: (i.name if not isinstance(i, Exception) else p) for p, i in integrations.items()}
    for info in sensors.values():
        info["integration"] = names.get(info["platform"], info["platform"])
    return sensors


def _chosen_sensors(hass: HomeAssistant) -> tuple[set[str], bool]:
    """Die Sensoren aller geladenen Anlagen (Zonen, Liste, eigene Werte, Überwachung) und ob eine Anlage die Überwachung eingeschaltet hat."""
    chosen: set[str] = set()
    monitoring = False
    for entry in hass.config_entries.async_entries(DOMAIN):
        if entry.state is not ConfigEntryState.LOADED:
            continue
        ctl = entry.runtime_data.controller
        chosen |= {e for mode in ctl.modes for e in ctl.zone(mode)} | set(ctl.sensor_overrides) | set(entry.options.get(CONF_SENSORS) or []) | set(entry.options.get(CONF_MONITOR_SENSORS) or []) | ctl.locks()
        monitoring = monitoring or ctl.monitor_enabled
    return chosen, monitoring


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/sensor_candidates", vol.Optional("measures", default=False): bool})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_sensor_candidates(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Alle Sensoren, die sich einer Anlage hinzufügen lassen (Fenster "Sensoren hinzufügen"), samt den schon gewählten; Messwerte nur,
    wenn eine Anlage die Überwachung eingeschaltet hat oder `measures` sie verlangt (Einrichtungsassistent, 1.69.0: der Schritt
    "Überwachung" erscheint nur, wenn es passende Messwerte gibt). Auf Abruf, nicht mit jeder Abfrage der Übersicht (1.60.0).
    """
    chosen, monitoring = _chosen_sensors(hass)
    connection.send_result(msg["id"], {"sensors": await _with_integration(hass, await _sensor_info(hass, chosen, measures=monitoring or msg["measures"]))})


async def _last_changes(hass: HomeAssistant, settings, entities: list[str]) -> dict[str, str]:
    """Letzte echte Änderung (offen <-> zu) je Sensor: gemerkt, sonst einmal aus dem Verlauf geholt (nicht bei jedem Abruf)."""
    tried: set[str] = hass.data.setdefault(f"{DOMAIN}_changes_tried", set())
    # Nur Binärsensoren: ein Messwert (Temperatur ...) wechselt nie zwischen "offen" und "zu", sein Verlauf über 90 Tage ist aber der grösste
    # (bis 1.57.0 wurde er nach jedem Neustart von Home Assistant einmal ganz gelesen, und die Übersicht wartete darauf)
    missing = [e for e in entities if e.startswith(("binary_sensor.", "lock.")) and e not in settings.last_changes and e not in tried]
    if missing:
        tried.update(missing)

        async def seed() -> None:
            settings.seed_changes(await last_change.async_history_changes(hass, missing))

        # Die Übersicht wartet höchstens LAST_CHANGE_WAIT auf den Verlauf: dauert er länger (grosse Datenbank), kommt die Antwort ohne ihn,
        # und die Zeitpunkte stehen beim nächsten Abruf da (das Lesen läuft im Hintergrund zu Ende)
        task = hass.async_create_background_task(seed(), f"{DOMAIN} last changes")
        task.add_done_callback(lambda t: t.cancelled() or t.exception())
        await asyncio.wait({task}, timeout=LAST_CHANGE_WAIT)
    return {e: settings.last_changes[e] for e in entities if e in settings.last_changes}


def _battery_levels(hass: HomeAssistant, sensors: dict[str, Any]) -> dict[str, int]:
    """
    Glaubwürdiger Stand je Batteriesensor der genannten Sensoren (1.188.0, battery_guard.py). Das Panel und die Karte fürs Dashboard lesen den
    Batteriestand aus hass.states; einen Abfall um mindestens BATTERY_JUMP Punkte unter diesen Stand zeigen sie nicht. Ein Fehler lässt nur
    den einen Wert weg (dann zeigt das Panel den Wert von Home Assistant).
    """
    out: dict[str, int] = {}
    for battery in sorted({item.get("battery") for item in sensors.values() if isinstance(item, dict) and item.get("battery")}):
        try:
            if (state := hass.states.get(battery)) is not None and (level := battery_guard.credible(hass, battery, state)) is not None:
                out[battery] = round(level)
        except Exception:  # noqa: BLE001
            _LOGGER.exception("Battery level of %s could not be read", battery)
    return out


def _camera_targets(entry: ConfigEntry) -> list[str]:
    """Wer im Alarm das Bild bekommt (2.49.0, Rückmeldung des Nutzers: "nicht klar, wo die hingeht"). Nie ein Fehler."""
    try:
        return entry.runtime_data.cameras.recipients() if entry.runtime_data.cameras is not None else []
    except Exception:  # noqa: BLE001 - nur eine Anzeige
        _LOGGER.exception("%s: the recipients of the camera images could not be read", entry.title)
        return []


def _camera_status(hass: HomeAssistant, entry: ConfigEntry) -> dict[str, Any]:
    """Stand der Kameras einer Anlage; das letzte Bild als signierte Adresse (für "Kein Bild": es steht abgedunkelt dahinter). Nie ein Fehler."""
    try:
        status = entry.runtime_data.cameras.public() if entry.runtime_data.cameras is not None else {}
        for camera, item in status.items():
            item["last_url"] = async_sign_path(hass, f"{CAMERA_LAST_URL}/{camera}", timedelta(seconds=CAMERA_URL_VALID)) if item["last"] else None
        return status
    except Exception:  # noqa: BLE001 - die Kameras sind Zusatz, das Panel lädt auch ohne sie
        _LOGGER.exception("%s: the state of the cameras could not be read", entry.title)
        return {}


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/data",
    # Pläne, die das Panel schon hat (1.141.0): Revision je Anlage und Kennung des Laufs; dieselben Stockwerke gehen dann nicht noch einmal mit
    vol.Optional("plan_revs"): {str: vol.All(int, vol.Range(min=0))},
    vol.Optional("plan_tag"): str,
})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_data(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Alle Anlagen mit Zonen und Ereignissen, dazu die Sensoren. Live-Zustände liest das Panel aus hass.states."""
    settings = await async_get_settings(hass)
    systems = []
    chosen: set[str] = set()
    # Namen der Benutzer von Home Assistant: ein mit einem Benutzer verknüpfter Code trägt dessen aktuellen Namen (1.100.0, Wunsch des Nutzers)
    users = await hass.auth.async_get_users()  # einmal je Abruf (Review 2026-12-14, WS-10): für die Codes und die Liste der Benutzer
    user_names = {u.id: u.name for u in users if u.name}
    for entry in hass.config_entries.async_entries(DOMAIN):
        if entry.state is not ConfigEntryState.LOADED:
            continue
        ctl = entry.runtime_data.controller
        zones = {mode: ctl.zone(mode) for mode in ctl.modes}
        chosen |= {e for members in zones.values() for e in members} | set(ctl.sensor_overrides) | set(entry.options.get(CONF_SENSORS) or []) | set(entry.options.get(CONF_MONITOR_SENSORS) or []) | ctl.locks()
        testing = entry.runtime_data.workflow.testing if entry.runtime_data.workflow else None  # Testlauf, auch zwischen zwei Schritten
        systems.append(
            {
                "entry_id": entry.entry_id,
                "title": entry.title,
                "entity_id": _alarm_entity(hass, entry),
                "instance": ctl.instance,
                "modes": list(ctl.modes),
                "zones": zones,
                # Zonen abgeschalteter Modi (Review LOG-31), nur damit das Panel sie unverändert mitspeichert: ohne sie sendete es diese Modi leer,
                # und ein wieder eingeschalteter Modus überwachte nichts mehr. Nie in "zones": sie überwachen gerade nichts.
                "zones_off": {mode: list(entry.options.get(f"{CONF_ZONE_PREFIX}{mode}") or []) for mode in MODES if mode not in ctl.modes},
                "entry_sensors": sorted(ctl.entry_sensors),
                "sensors": list(entry.options.get(CONF_SENSORS) or []),
                # Messwert-Sensoren der Überwachung (1.48.0): eigene Liste, der Alarm sieht sie nie
                "monitor_sensors": list(entry.options.get(CONF_MONITOR_SENSORS) or []),
                # Schlösser (1.149.0): eigene Liste, reine Anzeige; der Alarm sieht sie nie
                "locks": sorted(ctl.locks()),
                # Einstellungen je Modus (0.10.0), für alle Modi, auch die abgeschalteten (1.17.12): sie behalten ihre Werte, und das
                # Panel speichert sie mit. Fehlten sie hier, hielte das Panel den gespeicherten Stand für geändert ("1 Änderung").
                "mode_settings": {
                    **{mode: {"exit_delay": ctl.exit_delay(mode), "entry_delay": ctl.entry_delay_for(mode),
                              "confirm_window": ctl.confirm_window_for(mode)} for mode in MODES},
                },
                # Längste Eingangsverzögerung je Modus (Sensoren mit eigenem Wert eingerechnet): 0 = dort läuft nie eine, das Panel
                # zeigt den Punkt "Eingangsverzögerung läuft" dann nicht (1.18.0)
                "entry_delay_max": {mode: ctl.longest_entry_delay(mode) for mode in ctl.modes},
                "night_enabled": ctl.night_enabled,
                "always_enabled": ctl.always_enabled,
                "routines": entry.options.get(CONF_ROUTINES) or [],
                "monitor_enabled": ctl.monitor_enabled,
                "realarm_enabled": bool(entry.options.get(CONF_REALARM_ENABLED, False)),
                "realarm_count": realarm_count(entry.options),
                # Nachalarm pro Modus (1.89.0): Schalter und je Auslöser der wirksame Wert (fehlt ein eigener, der gemeinsame; sonst hielte das Panel den
                # gespeicherten Stand für geändert)
                "realarm_per_mode": entry.options.get(CONF_REALARM_PER_MODE) is True,
                "realarm_scopes": {scope: dict(zip(("enabled", "count"), realarm_scope(entry.options, scope))) for scope in WORKFLOW_TRIGGERS},
                "accent": entry.options.get(CONF_ACCENT, "ha"),
                # Plan auf dem Dashboard für alle Benutzer (1.151.0): nur `True` gibt ihn frei
                "plan_card": entry.options.get(CONF_PLAN_CARD) is True,
                # Kameras (2.48.0): Zuordnung, Einstellungen (immer alle Werte) und der Stand der Prüfung
                "cameras": cameras_of(entry.options),
                "camera_settings": camera_settings_of(entry.options),
                "camera_status": _camera_status(hass, entry),
                "camera_targets": _camera_targets(entry),
                "camera_used": images.used(entry.entry_id) if (images := hass.data.get(DATA_CAMERA_IMAGES)) is not None else 0,
                "monitors": entry.options.get(CONF_MONITORS) or [],
                # Regeln, die gerade ausserhalb ihrer Grenzen sind: id -> seit wann und welcher Sensor
                # Vorfälle der Überwachung (1.130.0): der neueste ungelesene, für den orangen Kreis im Kopf
                "incident_unseen": ({"id": inc["id"], "running": inc["end"] is None} if (inc := entry.runtime_data.incidents.unseen if entry.runtime_data.incidents else None) else None),
                "monitor_active": {rid: {"since": a.get("since"), "entity_id": a.get("entity")} for rid, a in hass.data.get(DATA_MONITOR, {}).get(entry.entry_id, {}).items()},
                "sensor_options": ctl.sensor_overrides,
                "per_mode_sensors": bool(entry.options.get(CONF_PER_MODE_SENSORS)),
                # Schalter "Einstellungen pro Modus" der Anlage; ohne gespeicherten Wert null (das Panel schaltet ein, wenn sich die Modi unterscheiden)
                "per_mode_settings": entry.options.get(CONF_PER_MODE_SETTINGS),
                "sensor_modes": entry.options.get(CONF_SENSOR_MODES) or {},
                "workflows": entry.options.get(CONF_WORKFLOWS) or {},
                "workflow_end": entry.options.get(CONF_WORKFLOW_END) or {},
                "workflows_after": entry.options.get(CONF_WORKFLOWS_AFTER) or {},
                "workflows_armed": entry.options.get(CONF_WORKFLOWS_ARMED) or {},
                "workflows_arming": entry.options.get(CONF_WORKFLOWS_ARMING) or {},
                "workflows_entry": entry.options.get(CONF_WORKFLOWS_ENTRY) or {},
                "workflows_disarmed": entry.options.get(CONF_WORKFLOWS_DISARMED) or {},
                # Aktionen bei einem stillen Alarm und die festen Meldungen des Reiters Aktionen (1.62.0). Die Meldungen immer als wirksamer
                # Stand je Auslöser: was die Anlage gespeichert hat, sonst die bisherige gemeinsame Einstellung (notify.event_notice)
                "workflows_report": entry.options.get(CONF_WORKFLOWS_REPORT) or {},
                "event_notify": {
                    trigger: {kind: entry.runtime_data.notifier.notice(kind, trigger) for kind in (EVENT_NOTIFY_KINDS if trigger in MODES else EVENT_NOTIFY_ALWAYS)}
                    for trigger in WORKFLOW_TRIGGERS
                } if entry.runtime_data.notifier else {},
                # Läuft gerade ein Alarm oder ein Test (die Aktionen nach dem Quittieren zählen nicht dazu)
                "workflow_running": _alarm_run(entry).get("trigger") or testing,
                "workflow_test": bool(testing or (entry.runtime_data.workflow and (entry.runtime_data.workflow.running or {}).get("test"))),
                "has_code": ctl.has_code,
                # Der neueste Alarm, den noch niemand gesehen hat (roter Kreis im Kopf des Panels, 1.82.0): nur Kennung und ob er noch läuft
                "alarm_unseen": ({"id": unseen["id"], "running": unseen.get("end") is None} if (unseen := entry.runtime_data.recorder.unseen if entry.runtime_data.recorder else None) else None),
                # Codes nie zum Panel: nur Name und verknüpfter Benutzer
                "codes": [{"id": c.get("id", ""), "name": user_names.get(c.get("user_id")) or c.get("name", ""), "user_id": c.get("user_id")} for c in ctl.codes],
                "code_arm_required": ctl.code_arm_required,
                "code_ack_required": ctl.code_ack_required,
                # Gespeicherter Wert (Standard an), unabhängig davon, ob schon ein Code gesetzt ist; wirksam ist er nur mit Code
                "code_mode_required": entry.options.get(CONF_CODE_MODE_REQUIRED, True) is not False,
                "events": entry.runtime_data.events.events[:20],
                # Einrichtungsassistent (1.69.0): Zustand, Schritt und ob er jetzt erscheint
                "wizard": settings.wizard_payload(entry.entry_id),
            }
        )
    systems.sort(key=lambda s: s["title"].lower())
    # Nur die gewählten Sensoren (1.60.0); die Kandidaten für "Sensoren hinzufügen" liefert ws_sensor_candidates
    sensors = await _with_integration(hass, await _sensor_info(hass, chosen, candidates=False))
    notify_services = sorted(f"notify.{name}" for name in hass.services.async_services().get("notify", {}) if name not in ("notify", "send_message", "persistent_notification"))
    loaded = [e for e in hass.config_entries.async_entries(DOMAIN) if e.state is ConfigEntryState.LOADED]
    connection.send_result(msg["id"], {
        # Version der installierten Integration (Easter Egg im Panel, 1.20.0); kein Geheimnis
        "version": loaded[0].runtime_data.version if loaded else None,
        "systems": systems,
        "sensors": sensors,
        "presets": settings.presets,
        "last_changes": await _last_changes(hass, settings, sorted(chosen)),
        # Glaubwürdiger Batteriestand je Batteriesensor (1.188.0): das Panel zeigt einen unmöglich schnellen Abfall erst nach Bestätigung
        "battery_levels": _battery_levels(hass, sensors),
        "notify": settings.notify,
        # Anzeige der Namen (für alle Geräte und die Meldungen): "Gerät - Sensor" oder nur der Name des Sensors
        "display": _display(settings),
        # Automatische Sicherung (1.47.0): an/aus und Abstand
        "auto_backup": settings.auto_backup,
        # Selbsttest (1.65.0): letzte und nächste Prüfung, Befunde (nur Kennungen und Namen, nie Geheimnisse; die Texte formuliert das Panel)
        "selftest": (await async_get_selftest(hass, settings)).payload() if loaded else None,
        # HealthCheck (1.65.0): Lebenszeichen an externe Dienste mit ihrer URL (Entscheid des Nutzers: ganz im Panel) und dem letzten Ergebnis
        "healthchecks": (await async_get_healthcheck(hass, settings)).listing() if loaded else [],
        "healthcheck_max": MAX_HEALTHCHECKS,
        "notify_services": notify_services,
        # Empfängergruppen (1.100.0): die eigenen (mit Dienst und ob er angemeldet ist) und die, die Home Assistant mitbringt (nur zum Anzeigen)
        "recipient_groups": _recipient_groups_payload(hass, settings),
        "users": sorted(
            ({"id": u.id, "name": u.name} for u in users if not u.system_generated and u.is_active and u.name),
            key=lambda u: u["name"].lower(),
        ),
        "sounds": [{"id": key, "seconds": seconds, "url": f"{SOUNDS_URL_PATH}/{key}.wav"} for key, seconds in SOUNDS.items()],
        # Eigene Töne für "Aktivierungston" und "Voralarm" (1.15.0)
        "chimes": [{"id": key, "seconds": seconds, "url": f"{SOUNDS_URL_PATH}/{key}.wav"} for key, seconds in CHIMES.items()],
        "dechimes": [{"id": key, "seconds": seconds, "url": f"{SOUNDS_URL_PATH}/{key}.wav"} for key, seconds in DECHIMES.items()],
        "prealarms": [{"id": key, "seconds": seconds, "url": f"{SOUNDS_URL_PATH}/{key}.wav"} for key, seconds in PREALARMS.items()],
        # Eigene Töne des Nutzers (1.39.0): für alle Anlagen und alle Arten von Tönen wählbar
        "custom_sounds": _custom_listing(hass),
        # Namen der Kameras (2.49.0), mit ihrem Anzeigenamen
        "camera_names": camera_names(hass, {c["entity_id"] for s in systems for c in s["cameras"]}, settings.display_names),
        # Kamerabilder (2.48.0): mittlere Grösse eines Bilds und der Arbeitsspeicher von PastVision
        "camera_usage": _camera_usage(hass),
        # Plan der Übersicht (1.112.0): Stockwerke, Symbole, Räume und Grenzen; ohne Plan leer
        "plans": _plans_payload(hass, msg.get("plan_revs"), msg.get("plan_tag")),
        "custom_sound_limits": {"max": MAX_CUSTOM_SOUNDS, "seconds": MAX_CUSTOM_SECONDS, "bytes": MAX_UPLOAD_BYTES, "total": MAX_CUSTOM_TOTAL_BYTES, "ffmpeg": custom_sounds.converter_available(hass)},
    })


def _entity_ids_ok(ids: set[str]) -> bool:
    """Jede Kennung besteht die Prüfung, die das Backup anwendet (cv.entity_id)."""
    try:
        for entity_id in ids:
            cv.entity_id(entity_id)
    except vol.Invalid:
        return False
    return True


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/save_zones",
        vol.Required("entry_id"): str,
        vol.Required("zones"): {vol.In(MODES): [str]},
        vol.Required("entry_sensors"): [str],
        # Sensoren, die in der Liste der Konfiguration stehen sollen (Auswahl über "+")
        vol.Optional("sensors"): [str],
        vol.Optional("monitor_sensors"): [str],
        vol.Optional("locks"): [str],
        # Eigene Werte der Optionen pro Sensor; fehlt ein Sensor, gilt die Voreinstellung seiner Art
        vol.Optional("sensor_options"): {str: SENSOR_VALUES},
        # Einstellungen je Modus: Schalter und eigene Werte je Modus (nur Abweichungen von den Werten für alle Modi)
        vol.Optional("per_mode_sensors"): bool,
        vol.Optional("sensor_modes"): {vol.In([*MODES, "always"]): {str: SENSOR_MODE_VALUES}},
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save_zones(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Zonen und Eingangssensoren speichern. Dieselben Schlüssel wie der Optionsdialog."""
    if (entry := _entry(hass, connection, msg)) is None:
        return
    # Ein Modus, der in der Anfrage fehlt, behält seine Zone (1.63.0, wie die Abläufe in save_workflows); bis 1.62.0 wurde sie geleert.
    # Das Panel sendet immer alle Modi, die abgeschalteten mit dem Stand aus "zones_off" (Review LOG-31).
    zones = {mode: list(dict.fromkeys(msg["zones"][mode] if mode in msg["zones"] else entry.options.get(f"{CONF_ZONE_PREFIX}{mode}") or [])) for mode in MODES}
    every = {e for members in zones.values() for e in members} | set(msg["entry_sensors"])
    if any(not e.startswith("binary_sensor.") for e in every):
        connection.send_error(msg["id"], "invalid_entity", "Only binary sensors can be in a zone")
        return
    # Dieselbe Prüfung der Kennungen wie im Backup (Review 2026-12-14, WS-6): eine Kennung, die keine Entität sein kann, liess sonst jedes
    # Backup scheitern (invalid_backup) und den Optionsdialog werfen. Das Panel sendet nur Kennungen aus Home Assistant.
    named = every | set(msg.get("sensors") or []) | set(msg.get("monitor_sensors") or []) | set(msg.get("sensor_options") or {})
    named |= {e for per in (msg.get("sensor_modes") or {}).values() for e in per}
    if not _entity_ids_ok(named):
        connection.send_error(msg["id"], "invalid_entity", "Not an entity ID")
        return
    # Eigene Entitäten hängen von der Zone ab, in der sie stünden (Review LOG-08). Ein älterer Eintrag, den das Panel nicht zeigt, hält das Speichern
    # nicht auf: er fällt unten still weg
    if (named & own_sensors(hass)) - plans.options_sensors(entry.options):
        connection.send_error(msg["id"], "invalid_entity", "An entity of Alarmageddon itself cannot be in a zone")
        return
    # Auch die Zone eines abgeschalteten Modus zählt (Review LOG-31): er behält seine Sensoren samt Eingangsverzögerung. Bis 2.39.0 liess sich nach dem
    # Abschalten nichts mehr speichern, solange ein Eingangssensor nur in diesem Modus stand.
    if set(msg["entry_sensors"]) - {e for members in zones.values() for e in members}:
        connection.send_error(msg["id"], "entry_not_in_zone", "Every entry sensor must be in a zone")
        return
    options = dict(entry.options)
    for mode in MODES:
        options[f"{CONF_ZONE_PREFIX}{mode}"] = zones[mode]
    options[CONF_ENTRY_SENSORS] = sorted(set(msg["entry_sensors"]))
    if "sensors" in msg:
        if any(not e.startswith("binary_sensor.") for e in msg["sensors"]):
            connection.send_error(msg["id"], "invalid_entity", "Only binary sensors can be listed")
            return
        options[CONF_SENSORS] = sorted(set(msg["sensors"]))
    if "monitor_sensors" in msg:
        if any(e.split(".")[0] not in MONITOR_NUMERIC_DOMAINS for e in msg["monitor_sensors"]):
            connection.send_error(msg["id"], "invalid_entity", "Only measured values can be listed here")
            return
        options[CONF_MONITOR_SENSORS] = sorted(set(msg["monitor_sensors"]))
    if "locks" in msg:
        # Schlösser (1.149.0): nur die Domain lock, nie etwas anderes (ein Schalter oder eine Sirene stünde sonst als "Sensor" in Übersicht und Plan)
        if any(not LOCK_ID.match(e) for e in msg["locks"]):
            connection.send_error(msg["id"], "invalid_entity", "Only locks can be listed here")
            return
        if len(set(msg["locks"])) > MAX_LOCKS:
            connection.send_error(msg["id"], "too_many", "Too many locks")
            return
        options[CONF_LOCKS] = sorted(set(msg["locks"]))
    if "sensor_options" in msg:
        if any(not e.startswith("binary_sensor.") for e in msg["sensor_options"]):
            connection.send_error(msg["id"], "invalid_entity", "Only binary sensors can have sensor options")
            return
        options[CONF_SENSOR_OPTIONS] = {e: dict(o) for e, o in msg["sensor_options"].items() if o}
    if "per_mode_sensors" in msg:
        options[CONF_PER_MODE_SENSORS] = msg["per_mode_sensors"]
    if "sensor_modes" in msg:
        if any(not e.startswith("binary_sensor.") for per in msg["sensor_modes"].values() for e in per):
            connection.send_error(msg["id"], "invalid_entity", "Only binary sensors can have sensor options")
            return
        options[CONF_SENSOR_MODES] = {m: {e: dict(o) for e, o in per.items() if o} for m, per in msg["sensor_modes"].items() if any(per.values())}
    # Neuladen übernimmt der Update-Listener; der Zustand der Anlage übersteht es (RestoreEntity)
    changed = hass.config_entries.async_update_entry(entry, options=without_own(hass, options))
    # "reload": lädt die Anlage neu? Home Assistant lädt nur neu, wenn sich die Optionen wirklich geändert haben. Ohne diese Angabe
    # wartete das Panel mit der Ladeanzeige 25 Sekunden auf eine neue Kennung, die nie kam.
    connection.send_result(msg["id"], {"ok": True, "reload": bool(changed)})


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/arm",
        vol.Required("entry_id"): str,
        vol.Required("mode"): vol.In(list(ALARM_SERVICES)),
        vol.Optional("code"): str,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_arm(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Über den normalen Dienst, damit Code-Prüfung, Standardcode und "geändert von" gleich laufen wie überall."""
    if (entry := _entry(hass, connection, msg)) is None:
        return
    entity_id = _alarm_entity(hass, entry)
    if entity_id is None:
        connection.send_error(msg["id"], "not_found", "Alarm entity not found")
        return
    data: dict[str, Any] = {"entity_id": entity_id}
    if msg.get("code"):
        data["code"] = msg["code"]
    try:
        await hass.services.async_call(
            "alarm_control_panel", ALARM_SERVICES[msg["mode"]], data, blocking=True, context=connection.context(msg)
        )
    except ServiceValidationError as err:
        # Schlüssel wie invalid_code, open_sensors, code_locked, code_arm_required, service_not_supported
        connection.send_error(msg["id"], err.translation_key or "invalid", str(err))
        return
    except HomeAssistantError as err:
        # Nie der Text der Ausnahme (Review 2026-12-14, WS-10): er kann Adressen oder Daten eines Geräts enthalten; das Panel zeigt den Schlüssel
        connection.send_error(msg["id"], "failed", error_key(err))
        return
    connection.send_result(msg["id"], {"ok": True})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/preview_system", vol.Required("name"): vol.All(str, vol.Length(max=60))})
@websocket_api.require_admin
@callback
def ws_preview_system(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Vorschau für den Dialog "Anlage hinzufügen": der Name und die Entitäts-ID, die Home Assistant der neuen Anlage geben würde.
    Rechnet hier und nicht im Panel, damit Umlaute und belegte IDs ("_2") stimmen. Erzeugt nichts und meldet Fehler als Wert,
    damit das Panel beim Tippen nichts als Fehler anzeigen muss.
    """
    name, error = new_system_name(hass, msg["name"])
    alarm_id = None
    if error is None and (slug := slugify(name)):
        alarm_id = free_entity_id(er.async_get(hass), "alarm_control_panel", slug)
    connection.send_result(msg["id"], {"name": name, "error": error, "alarm_entity_id": alarm_id})


# Anlegen wartet höchstens CREATE_LOADED_TRIES x CREATE_LOADED_STEP Sekunden (10 s), bis die neue Anlage geladen ist
CREATE_LOADED_TRIES = 100
CREATE_LOADED_STEP = 0.1


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/create_system", vol.Required("name"): vol.All(str, vol.Length(max=60)), vol.Optional("accent"): vol.In(ACCENTS)})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_create_system(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Legt eine neue Anlage an, über dieselbe Einrichtung wie in Home Assistant (Standardwerte: kein Code, Nacht aus, noch keine
    Sensoren). Alles Weitere stellt man danach in der Konfiguration ein; der Code wird nie hier eingegeben.
    """
    name, error = new_system_name(hass, msg["name"])
    if error:
        connection.send_error(msg["id"], error, "Name is empty" if error == "name_required" else "Name already used")
        return
    entry = await async_create_system(hass, name)
    if entry is None:
        connection.send_error(msg["id"], "create_failed", "The alarm system could not be created")
        return
    if "accent" in msg and msg["accent"] != "ha":
        # Farbe im selben Schritt wählbar (1.75.0): als Option der neuen Anlage
        hass.config_entries.async_update_entry(entry, options={**entry.options, CONF_ACCENT: msg["accent"]})
    # Die Antwort kommt erst, wenn die Anlage geladen ist (1.99.1, Meldung des Nutzers 2026-11-29): `data` nennt nur geladene Anlagen, und die
    # Änderung der Optionen lädt die Anlage im Hintergrund neu. Ohne Warten fehlte die neue Anlage im Panel bis zum nächsten Öffnen.
    # Begrenzt, nie ein hängendes Anlegen; kein `async_block_till_done` (siehe systems.py).
    for _ in range(CREATE_LOADED_TRIES):
        if entry.state is ConfigEntryState.LOADED:
            break
        await asyncio.sleep(CREATE_LOADED_STEP)
    connection.send_result(msg["id"], {"entry_id": entry.entry_id})


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/wizard",
        vol.Required("entry_id"): str,
        vol.Required("action"): vol.In(WIZARD_ACTIONS),
        vol.Optional("step"): vol.In(WIZARD_STEPS),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_wizard(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Einrichtungsassistent (1.69.0): Zustand einer Anlage setzen. "start" und "step" merken, wo es weitergeht (auch über Tage, Wunsch des
    Nutzers 2026-11-19, 21:05), "later" bis morgen, "hide" nur noch von Hand, "done" abgeschlossen. Ändert nichts an der Anlage selbst:
    die Schritte speichern über die Befehle der Reiter.
    """
    if (entry := _entry(hass, connection, msg)) is None:
        return
    if msg["action"] == "step" and "step" not in msg:
        connection.send_error(msg["id"], "invalid_format", "step is required")
        return
    settings = await async_get_settings(hass)
    connection.send_result(msg["id"], {"wizard": await settings.async_set_wizard(entry.entry_id, msg["action"], msg.get("step"))})


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/delete_system",
        vol.Required("entry_id"): str,
        vol.Required("name"): vol.All(str, vol.Length(max=60)),
        vol.Optional("backup_name", default=""): vol.All(str, vol.Length(max=60)),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_delete_system(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Löscht eine Anlage samt Gerät, Entitäten, Protokoll und Aufzeichnungen (nicht rückgängig zu machen).

    Zwei Sperren, beide hier und nicht nur im Panel: Die Anlage muss deaktiviert sein (eine scharfe, eine in der Verzögerung und
    eine im Alarm verschwindet nie still), und der Name muss genau so mitkommen, wie der Nutzer ihn eingetippt hat. Mit `backup_name`
    legt der Server vor dem Löschen eine Sicherung an: sie erzeugt die Anlage nicht neu, bringt aber ihre Einstellungen zurück, wenn
    man eine Anlage gleichen Namens anlegt und die Sicherung wiederherstellt.
    """
    if (entry := _entry(hass, connection, msg)) is None:
        return
    if entry.runtime_data.controller.state != AlarmControlPanelState.DISARMED:
        connection.send_error(msg["id"], "not_disarmed", "Disarm the alarm system first")
        return
    if " ".join(msg["name"].split()) != " ".join(entry.title.split()):
        connection.send_error(msg["id"], "name_mismatch", "The name does not match")
        return
    if msg["backup_name"].strip():
        await backup.async_create_backup(hass, entry.runtime_data.version, " ".join(msg["backup_name"].split()))
        # Die Sicherung wartet auf die Ablage: wurde die Anlage inzwischen scharf geschaltet oder löste aus, bleibt sie bestehen
        if entry.runtime_data.controller.state != AlarmControlPanelState.DISARMED:
            connection.send_error(msg["id"], "not_disarmed", "Disarm the alarm system first")
            return
    # Das Entfernen wartet das Entladen der Anlage selbst ab. Kein hass.async_block_till_done() (bis 1.57.0): es wartet auf jede laufende
    # Aufgabe von Home Assistant (eine Automation mit langer Wartezeit), die Antwort käme dann nie und das Fenster im Panel bliebe stehen.
    await hass.config_entries.async_remove(entry.entry_id)
    connection.send_result(msg["id"], {"ok": True})


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/reset_system",
        vol.Required("entry_id"): str,
        vol.Optional("backup_name", default=""): vol.All(str, vol.Length(max=60)),
        vol.Optional("clear_log", default=False): bool,
        vol.Optional("clear_shared", default=False): bool,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_reset_system(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Setzt eine Anlage auf die Werkseinstellungen zurück (1.93.0, Wunsch des Nutzers 2026-11-26): alle Optionen wie bei einer neuen Anlage
    (Zonen, Sensorwerte, Codes, Aktionen, Routinen, Überwachung, Farbe), der Einrichtungsassistent beginnt wieder. Name, Gerät und Entitäten
    bleiben; Protokoll und Aufzeichnungen sowie die gemeinsamen Einstellungen (Voreinstellungen, Meldungen, HealthCheck, Töne, Backups) auch.

    Zwei Schalter, beide standardmässig aus (1.94.0, Wunsch des Nutzers 2026-11-28): `clear_log` löscht Protokoll, Aufzeichnungen und den Stand der
    Anlage; `clear_shared` setzt die gemeinsamen Einstellungen und Verläufe zurück und gilt nur, wenn es genau eine Anlage gibt (sonst träfe es
    die anderen mit; Server und Panel prüfen es beide). **Backups bleiben immer**, auch das eben angelegte "Vor Reset".

    Nur im deaktivierten Zustand (eine scharfe Anlage verliert nie still ihre Sensoren und Codes). Mit `backup_name` legt der Server
    vorher ein Backup an; es kommt nie ein Code hinein (Backups tragen keine Codes) und ist mit "Wiederherstellen" zurückzuholen.
    """
    if (entry := _entry(hass, connection, msg)) is None:
        return
    if entry.runtime_data.controller.state != AlarmControlPanelState.DISARMED:
        connection.send_error(msg["id"], "not_disarmed", "Disarm the alarm system first")
        return
    if msg["clear_shared"] and len(hass.config_entries.async_entries(DOMAIN)) != 1:
        connection.send_error(msg["id"], "shared_needs_single_system", "Shared data can only be reset when there is exactly one alarm system")
        return
    if msg["backup_name"].strip():
        await backup.async_create_backup(hass, entry.runtime_data.version, " ".join(msg["backup_name"].split()))
        # Das Backup wartet auf die Ablage: wurde die Anlage inzwischen scharf geschaltet oder löste aus, bleibt sie, wie sie ist
        if entry.runtime_data.controller.state != AlarmControlPanelState.DISARMED:
            connection.send_error(msg["id"], "not_disarmed", "Disarm the alarm system first")
            return
    settings = await async_get_settings(hass)
    # Unter der Sperre der Codes (Review 2026-12-14): ein laufendes Bearbeiten eines Codes liest die Liste vor dem Hashen und schreibt sie
    # danach; ohne Sperre brachte es nach dem Zurücksetzen die gelöschten Codes zurück
    async with _codes_lock(hass, entry.entry_id):
        await _reset_locked(hass, connection, msg, entry, settings)


async def _reset_locked(hass: HomeAssistant, connection, msg: dict[str, Any], entry: ConfigEntry, settings: Any) -> None:
    """Der Teil von reset_system unter der Sperre der Codes: zweite Prüfung, Werkseinstellungen, Assistent, Plan, Löschen."""
    from . import async_erase_entry_log, async_erase_shared_history, _entry_sensors
    from .config_flow import default_options

    # Zweite Prüfung ohne ein `await` bis zur ersten Änderung (Review 2026-12-14): eine Anlage, die während des Backups, des Ladens der
    # Einstellungen oder des Wartens auf die Sperre scharf wurde, verliert nie still Sensoren, Codes oder Modus. Bis dahin lagen Assistent und
    # Plan (beide mit `await`) zwischen der letzten Prüfung und den Optionen
    if entry.runtime_data.controller.state != AlarmControlPanelState.DISARMED:
        connection.send_error(msg["id"], "not_disarmed", "Disarm the alarm system first")
        return

    async def reset_wizard_and_plan() -> None:
        # Der Assistent ändert den Speicher vor dem Schreiben: die neu ladende Anlage und das Panel sehen ihn schon, auch wenn die Optionen
        # zuerst gesetzt werden
        await settings.async_set_wizard(entry.entry_id, "start")
        # Der Plan der Anlage (seit 1.137.0 je Anlage) gehört zu ihren Einstellungen und geht mit, Bilder, die kein anderer Plan nennt, ebenso.
        # Zusatz: ein Fehler darin hält das Zurücksetzen nie auf
        if (floor_plans := hass.data.get(DATA_PLANS)) is not None:
            try:
                await floor_plans.async_reset(entry.entry_id)
            except Exception:  # noqa: BLE001
                _LOGGER.exception("The floor plan of the alarm system could not be reset")

    if not (msg["clear_log"] or msg["clear_shared"]):
        hass.config_entries.async_update_entry(entry, options=default_options())
        await reset_wizard_and_plan()
        connection.send_result(msg["id"], {"ok": True})
        return
    # Mit Löschen von Daten: die Anlage zuerst entladen (sie schreibt beim Beenden ihren Stand), dann löschen, dann mit den Werkseinstellungen neu laden
    sensors = _entry_sensors(entry)
    if not await hass.config_entries.async_unload(entry.entry_id):
        connection.send_error(msg["id"], "unload_failed", "The alarm system could not be stopped")
        return
    try:
        await reset_wizard_and_plan()
        if msg["clear_log"]:
            await async_erase_entry_log(hass, entry)
            settings.forget_changes(sensors)
        if msg["clear_shared"]:
            await async_erase_shared_history(hass)
            await settings.async_reset_shared()
            # Die Empfängergruppen sind weg: ihre Dienste melden sich ab (1.100.0)
            if (groups := hass.data.get(DATA_RECIPIENT_GROUPS)) is not None:
                groups.async_sync()
            if (healthcheck := hass.data.get(DATA_HEALTHCHECK)) is not None:
                healthcheck.async_reconfigure()
            if (registry := hass.data.get(DATA_CUSTOM_SOUNDS)) is not None:
                for sound in registry.listing():
                    await registry.async_delete(sound["id"])
    finally:
        # Auch bei einem Fehler beim Löschen läuft die Anlage mit den Werkseinstellungen weiter, nie halb zurückgesetzt und ausgeschaltet
        hass.config_entries.async_update_entry(entry, options=default_options())
        await hass.config_entries.async_setup(entry.entry_id)
    connection.send_result(msg["id"], {"ok": True})


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/rename",
        vol.Required("entry_id"): str,
        vol.Required("name"): vol.All(str, vol.Length(max=60)),
        vol.Optional("regenerate_ids", default=False): bool,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_rename(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Benennt die Anlage um: Eintrag, Gerät und damit der Name der Entitäten. Auf Wunsch
    folgen auch die Entitäts-IDs (nur die, die noch dem alten Namen folgen).
    """
    if (entry := _entry(hass, connection, msg)) is None:
        return
    name = " ".join(msg["name"].split())
    if not name:
        connection.send_error(msg["id"], "name_required", "Name is empty")
        return
    if any(e.entry_id != entry.entry_id and e.title.casefold() == name.casefold() for e in hass.config_entries.async_entries(DOMAIN)):
        connection.send_error(msg["id"], "name_taken", "Name already used")
        return
    registry = er.async_get(hass)
    # Die IDs folgen dem Namen von damals, nicht unbedingt dem jetzigen Titel: beide Vorsilben gelten
    prefixes = {slugify(entry.title)}
    if alarm_id := _alarm_entity(hass, entry):
        prefixes.add(alarm_id.partition(".")[2])
    renamed = 0
    if msg["regenerate_ids"] and (new_slug := slugify(name)):
        for ent in er.async_entries_for_config_entry(registry, entry.entry_id):
            domain, _, obj = ent.entity_id.partition(".")
            # Längste passende Vorsilbe zuerst; selbst benannte IDs bleiben unberührt
            old = next((p for p in sorted(prefixes, key=len, reverse=True) if obj == p or obj.startswith(p + "_")), None)
            if old is None:
                continue
            new_id = free_entity_id(registry, domain, new_slug + obj[len(old):], current_entity_id=ent.entity_id)
            if new_id != ent.entity_id:
                registry.async_update_entity(ent.entity_id, new_entity_id=new_id)
                renamed += 1
    # Gerät sofort umbenennen (ein eigener Name am Gerät würde sonst den neuen Namen verdecken)
    if device := system_device(hass, entry.entry_id):
        dr.async_get(hass).async_update_device(device.id, name=name, name_by_user=None)
    # Löst das Neuladen aus; der Zustand übersteht es über die Wiederherstellung der Entität
    hass.config_entries.async_update_entry(entry, title=name, data={**entry.data, CONF_NAME: name})
    connection.send_result(msg["id"], {"ok": True, "renamed_ids": renamed})


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/save_presets",
        vol.Required("presets"): {vol.In(SENSOR_TYPES): [vol.In(SENSOR_OPTIONS)]},
        # Sensorarten, deren Sensoren die Voreinstellung übernehmen: eigene Werte je Sensor werden gelöscht (bis 1.90.0 der Schalter "Auf alle Sensoren
        # anwenden"; ein Panel aus dem Zwischenspeicher sendet es vielleicht noch)
        vol.Optional("reset_sensors"): [vol.In(SENSOR_TYPES)],
        # Seit 1.91.0 (Wunsch des Nutzers 2026-11-25, Mockup voreinstellungen-anwenden-v1): gezielt gewählte Sensoren je Anlage
        vol.Optional("reset_entities"): vol.All(
            {str: vol.All([vol.All(str, vol.Match(r"^binary_sensor\.[a-z0-9_]+\Z"))], vol.Length(max=1000))}, vol.Length(max=50)
        ),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save_presets(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Voreinstellungen je Sensorart, für alle Anlagen. Die Anlagen laden danach neu."""
    chosen = {entry_id: set(ids) for entry_id, ids in (msg.get("reset_entities") or {}).items()}
    # Gewählte Sensoren nur in geladenen Anlagen dieser Integration; geprüft, bevor sich irgendetwas ändert
    loaded = {e.entry_id for e in hass.config_entries.async_entries(DOMAIN) if e.state is ConfigEntryState.LOADED}
    if any(entry_id not in loaded for entry_id in chosen):
        connection.send_error(msg["id"], "not_found", "Unknown alarm system")
        return
    settings = await async_get_settings(hass)
    # Erst die Voreinstellungen (ohne Benachrichtigung), dann die Optionen: jede Anlage lädt genau einmal neu und sieht beides
    presets_changed = await settings.async_store_presets(msg["presets"])
    reset = 0
    reloading: set[str] = set()
    kinds = set(msg.get("reset_sensors") or [])
    if kinds or chosen:
        for entry in hass.config_entries.async_entries(DOMAIN):
            own = dict(entry.options.get(CONF_SENSOR_OPTIONS) or {})
            per_mode = {m: dict(v) for m, v in (entry.options.get(CONF_SENSOR_MODES) or {}).items() if isinstance(v, dict)}
            listed = chosen.get(entry.entry_id, set())
            # Ein gewählter Sensor ohne eigene Werte (inzwischen anderswo zurückgesetzt) zählt nicht: es gibt nichts zu löschen
            drop = [e for e in {*own, *(e for v in per_mode.values() for e in v)} if e in listed or (kinds and sensor_type(hass, e) in kinds)]
            if drop:
                reset += len(drop)
                # Auch die eigenen Werte je Modus fallen weg: der Sensor folgt danach wieder der Voreinstellung
                # Eigene Eingangsverzögerung (Schalter je Modus und Zeit), "Immer aktiv ignorieren" und ein eigenes "Immer aktiv" gehören nicht zu den Voreinstellungen und bleiben
                # stehen ("Immer aktiv" ist seit 1.93.0 ein Modus, gewählt beim Sensor; Review 2026-12-14, PVIEW-12: "Anwenden" schaltete ihn sonst ab)
                def keep(o: dict[str, Any]) -> dict[str, Any]:
                    return {k: v for k, v in o.items() if k in (OPT_ENTRY, OPT_ENTRY_DELAY, OPT_ALWAYS_OFF, OPT_ALWAYS)} if isinstance(o, dict) else {}

                new_modes = {m: {e: (keep(o) if e in drop else o) for e, o in v.items() if e not in drop or keep(o)} for m, v in per_mode.items()}
                kept_own = {e: (keep(o) if e in drop else o) for e, o in own.items() if e not in drop or keep(o)}
                # Die Optionsänderung lädt die Anlage neu (Update-Listener); nur dann gilt sie als "lädt schon"
                if hass.config_entries.async_update_entry(entry, options={
                    **entry.options,
                    CONF_SENSOR_OPTIONS: kept_own,
                    CONF_SENSOR_MODES: {m: v for m, v in new_modes.items() if v},
                }):
                    reloading.add(entry.entry_id)
    if presets_changed:
        settings.async_notify_listeners(skip=reloading)
    connection.send_result(msg["id"], {"presets": settings.presets, "reset": reset})


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/save_system",
        vol.Required("entry_id"): str,
        # Je Modus: fehlende Werte bleiben, wie sie sind. "trigger_time" (alte Alarmdauer) wird angenommen und ignoriert
        vol.Optional("mode_settings"): {vol.In([*MODES, "always"]): {
            vol.Optional("exit_delay"): _SECONDS,
            vol.Optional("entry_delay"): _SECONDS,
            vol.Optional("trigger_time"): _SECONDS,
            vol.Optional("open_sensors"): vol.In(OPEN_SENSOR_MODES),  # alt (bis 0.31.0), wird ignoriert
            vol.Optional("confirm_window"): vol.All(vol.Coerce(int), vol.Range(min=5, max=MAX_CONFIRM_WINDOW)),
        }},
        # Kurzform: gilt für alle Modi (und als gemeinsamer Wert für Modi, die es noch nicht gibt)
        vol.Optional("exit_delay"): {vol.In(MODES): _SECONDS},
        vol.Optional("entry_delay"): _SECONDS,
        vol.Optional("trigger_time"): _SECONDS,
        vol.Optional("per_mode_settings"): bool,
        vol.Optional("night_enabled"): bool,
        vol.Optional("always_enabled"): bool,
        vol.Optional("monitor_enabled"): bool,
        # Nachalarm (1.87.0, Entscheid des Nutzers 2026-11-24)
        vol.Optional("realarm_enabled"): bool,
        vol.Optional("realarm_count"): vol.All(vol.Coerce(int), vol.Range(min=REALARM_COUNT_RANGE[0], max=REALARM_COUNT_RANGE[1])),
        # Nachalarm pro Modus (1.89.0, Wunsch des Nutzers 2026-11-25): Schalter und je Auslöser (Modi, "Immer aktiv") an/aus und Höchstzahl
        vol.Optional("realarm_per_mode"): bool,
        vol.Optional("realarm_scopes"): REALARM_SCOPES,
        vol.Optional("accent"): vol.In(ACCENTS),
        vol.Optional("home_enabled"): bool,
        # Plan auf dem Dashboard für alle Benutzer zeigen (1.151.0): nur ja/nein (vol.Boolean nähme auch "yes" oder 1 an)
        vol.Optional("plan_card"): bool,
        vol.Optional("away_enabled"): bool,
        vol.Optional("routines"): ROUTINES,
        vol.Optional("open_sensors"): vol.In(OPEN_SENSOR_MODES),
        vol.Optional("confirm_window"): vol.All(vol.Coerce(int), vol.Range(min=5, max=MAX_CONFIRM_WINDOW)),
        # "Scharfschalten verlangt den Code" (seit 1.89.0 auch im Panel, Wunsch des Nutzers 2026-11-25: alles aus dem Optionsdialog im Panel)
        vol.Optional("code_arm_required"): bool,
        vol.Optional("code_ack_required"): bool,
        vol.Optional("code_mode_required"): bool,
        # Kameras (2.48.0): die Einstellungen; die Kameras selbst speichert save_cameras sofort
        vol.Optional("camera_settings"): valid_camera_settings,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save_system(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Verzögerungen und Verhalten einer Anlage (dieselben Schlüssel wie der Optionsdialog). Die Codes setzen eigene Befehle (add_code, update_code,
    remove_code), sofort und nie als Teil des Entwurfs; einen Hauptcode gibt es seit 1.90.0 nicht mehr.
    """
    if (entry := _entry(hass, connection, msg)) is None:
        return
    options = dict(entry.options)
    for mode, seconds in msg.get("exit_delay", {}).items():
        options[f"{CONF_EXIT_DELAY_PREFIX}{mode}"] = seconds
    if "routines" in msg:
        try:
            options[CONF_ROUTINES] = check_routines(hass, msg["routines"], entry.options.get(CONF_ROUTINES))
        except vol.Invalid as err:
            connection.send_error(msg["id"], "invalid_routines", str(err))
            return
    for key, conf in (("entry_delay", CONF_ENTRY_DELAY), ("confirm_window", CONF_CONFIRM_WINDOW)):
        if key in msg:
            # Kurzform: für alle Modi (der gemeinsame Wert bleibt der Rückfall)
            options[conf] = msg[key]
            for scope in MODES:
                options[f"{conf}_{scope}"] = msg[key]
    if "per_mode_settings" in msg:
        options[CONF_PER_MODE_SETTINGS] = msg["per_mode_settings"]
    if "always_enabled" in msg:
        options[CONF_ALWAYS_ENABLED] = msg["always_enabled"]
    if "monitor_enabled" in msg:
        options[CONF_MONITOR_ENABLED] = msg["monitor_enabled"]
    if "realarm_enabled" in msg:
        options[CONF_REALARM_ENABLED] = msg["realarm_enabled"]
    if "realarm_count" in msg:
        options[CONF_REALARM_COUNT] = msg["realarm_count"]
    if "realarm_per_mode" in msg:
        options[CONF_REALARM_PER_MODE] = msg["realarm_per_mode"]
    if "realarm_scopes" in msg:
        # Je Auslöser ersetzen, die übrigen bleiben (auch die eines abgeschalteten Modus)
        own = entry.options.get(CONF_REALARM_SCOPES)
        options[CONF_REALARM_SCOPES] = {**(dict(own) if isinstance(own, dict) else {}), **msg["realarm_scopes"]}
    if "accent" in msg:
        options[CONF_ACCENT] = msg["accent"]
    if "plan_card" in msg:
        options[CONF_PLAN_CARD] = msg["plan_card"]
    if "camera_settings" in msg:
        options[CONF_CAMERA_SETTINGS] = msg["camera_settings"]
    for key, conf in (("code_arm_required", CONF_CODE_ARM_REQUIRED), ("code_ack_required", CONF_CODE_ACK_REQUIRED)):
        if key in msg:
            # Ohne Code gibt es nichts zu verlangen (wie der Optionsdialog: "code_missing")
            if msg[key] and not entry.runtime_data.controller.has_code:
                connection.send_error(msg["id"], "code_missing", "Add a code first")
                return
            options[conf] = msg[key]
    if "code_mode_required" in msg:
        # Ohne Code ohne Wirkung; gespeichert wird er trotzdem, damit er gilt, sobald ein Code dazukommt (Standard an)
        options[CONF_CODE_MODE_REQUIRED] = msg["code_mode_required"]
    if "night_enabled" in msg:
        options[CONF_NIGHT_ENABLED] = msg["night_enabled"]
    for scope, values in msg.get("mode_settings", {}).items():
        for field, value in values.items():
            if field == "exit_delay":
                if scope in MODES:
                    options[f"{CONF_EXIT_DELAY_PREFIX}{scope}"] = value
            elif scope in MODES and field not in ("trigger_time", "open_sensors"):
                options[f"{field}_{scope}"] = value
    # Modi: mindestens einer, und nie den Modus abschalten, in dem die Anlage gerade scharf ist oder wird
    # (nach dem Neuladen fände der Zustand keinen Modus mehr und die Anlage wäre still deaktiviert)
    for mode, key in MODE_ENABLED_KEY.items():
        if f"{mode}_enabled" in msg:
            options[key] = msg[f"{mode}_enabled"]
    ctl = entry.runtime_data.controller
    enabled = [m for m, key in MODE_ENABLED_KEY.items() if options.get(key, MODE_ENABLED_DEFAULT[m])]
    if not enabled:
        connection.send_error(msg["id"], "no_mode", "At least one mode is needed")
        return
    if ctl.mode and ctl.mode not in enabled and ctl.state != AlarmControlPanelState.DISARMED:
        connection.send_error(msg["id"], "mode_active", "Disarm before switching off the active mode")
        return
    changed = hass.config_entries.async_update_entry(entry, options=options)
    # "reload": lädt die Anlage neu? Home Assistant lädt nur neu, wenn sich die Optionen wirklich geändert haben. Ohne diese Angabe
    # wartete das Panel mit der Ladeanzeige 25 Sekunden auf eine neue Kennung, die nie kam.
    connection.send_result(msg["id"], {"ok": True, "reload": bool(changed)})


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/save_notify",
        vol.Required("notify"): {
            vol.Optional("alarm_targets"): [str],
            vol.Optional("maintenance_targets"): [str],
            # Je Meldungsart: an/aus, kritisch, Lautstärke (iOS); fehlende Werte bleiben, wie sie sind
            vol.Optional("types"): {vol.In(list(NOTIFY_TYPES)): {
                vol.Optional("enabled"): bool,
                vol.Optional("critical"): bool,
                vol.Optional("persistent"): bool,
                vol.Optional("volume"): vol.All(vol.Coerce(float), vol.Range(min=0, max=1)),
                vol.Optional("targets"): NOTIFY_TARGETS,
            }},
            # Eigene Werte je Modus für Arten, die nur im scharfen Zustand vorkommen; ersetzt alle bisherigen eigenen Werte
            vol.Optional("per_mode"): bool,
            vol.Optional("modes"): {vol.In(MODES): {vol.In(NOTIFY_MODE_KINDS): {
                vol.Optional("enabled"): bool,
                vol.Optional("critical"): bool,
                vol.Optional("persistent"): bool,
                vol.Optional("volume"): vol.All(vol.Coerce(float), vol.Range(min=0, max=1)),
                vol.Optional("targets"): NOTIFY_TARGETS,
            }}},
            vol.Optional("disarm_action"): bool,
            vol.Optional("open_action"): bool,
            vol.Optional("silence_action"): bool,
            vol.Optional("acknowledge_action"): bool,
            vol.Optional("arm_retry_action"): bool,
            vol.Optional("arm_force_action"): bool,
            vol.Optional("battery_threshold"): vol.All(vol.Coerce(int), vol.Range(min=BATTERY_THRESHOLD_RANGE[0], max=BATTERY_THRESHOLD_RANGE[1])),
            vol.Optional("battery_checks"): vol.All(vol.Coerce(int), vol.Range(min=BATTERY_CHECKS_RANGE[0], max=BATTERY_CHECKS_RANGE[1])),
            vol.Optional("offline_minutes"): vol.All(vol.Coerce(int), vol.Range(min=OFFLINE_MINUTES_RANGE[0], max=OFFLINE_MINUTES_RANGE[1])),
            vol.Optional("selftest_minutes"): vol.All(vol.Coerce(int), vol.Range(min=SELFTEST_MINUTES_RANGE[0], max=SELFTEST_MINUTES_RANGE[1])),
            vol.Optional("selftest_minutes_armed"): vol.All(vol.Coerce(int), vol.Range(min=SELFTEST_MINUTES_RANGE[0], max=SELFTEST_MINUTES_RANGE[1])),
            # Bis 1.66.x in Stunden: ein Panel, das noch offen ist, sendet sie so (als Minuten übernommen)
            vol.Optional("selftest_hours"): vol.All(vol.Coerce(int), vol.Range(min=1, max=24)),
            vol.Optional("selftest_hours_armed"): vol.All(vol.Coerce(int), vol.Range(min=1, max=24)),
            # HealthCheck-Dienste (seit 1.69.0 die Wartungsmeldung "healthcheck" unter "types"): Zahl gescheiterter Aufrufe und "antwortet wieder"
            vol.Optional("healthcheck_fails"): vol.All(vol.Coerce(int), vol.Range(min=HEALTHCHECK_NOTIFY_FAILS_RANGE[0], max=HEALTHCHECK_NOTIFY_FAILS_RANGE[1])),
            vol.Optional("healthcheck_up"): bool,
            # Ausnahmen der Wartungsmeldungen (1.146.0): je Meldung die Sensoren, nur Kennungen in fester Form
            vol.Optional("exclude"): {vol.In(NOTIFY_EXCLUDE_KINDS): vol.All([vol.All(str, vol.Match(EXCLUDE_ENTITY_RE))], vol.Length(max=MAX_NOTIFY_EXCLUDE))},
        },
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save_notify(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Benachrichtigungen, für alle Anlagen gleich."""
    settings = await async_get_settings(hass)
    incoming = dict(msg["notify"])
    for old, new in SELFTEST_HOURS_KEYS:
        if (hours := incoming.pop(old, None)) is not None and new not in incoming:
            incoming[new] = hours * 60
    merged = {**settings.notify, **incoming}
    # Arten einzeln zusammenführen: eine Meldung mit nur einer Art lässt die anderen unberührt
    merged["types"] = {kind: {**current, **incoming.get("types", {}).get(kind, {})} for kind, current in settings.notify["types"].items()}
    # Ausnahmen je Meldung zusammenführen: wer nur eine Liste schickt (oder keine), lässt die andere unberührt
    merged["exclude"] = {**(settings.notify.get("exclude") or {}), **incoming.get("exclude", {})}
    await settings.async_set_notify(merged)
    # Selbsttest (1.65.0): Empfänger geändert, kurz danach neu prüfen
    if loaded_selftest(hass) is not None:
        loaded_selftest(hass).async_schedule()
    connection.send_result(msg["id"], {"notify": settings.notify})


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/test_notify", vol.Optional("kind"): vol.In(list(NOTIFY_TYPES)), vol.Optional("group"): vol.In(["alarm", "maintenance"]),
     vol.Optional("mode"): vol.In(MODES)}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_test_notify(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Testmeldung einer Art an ihre Empfänger, mit ihrem Kritisch und ihrer Lautstärke; oder (seit 1.71.0, `group`) an die Standard-Empfänger der
    Alarme oder der Wartung. Genau eins von beiden.
    """
    if ("kind" in msg) == ("group" in msg):
        connection.send_error(msg["id"], "invalid_format", "kind or group")
        return
    entries = [e for e in hass.config_entries.async_entries(DOMAIN) if e.state is ConfigEntryState.LOADED]
    if not entries:
        connection.send_error(msg["id"], "not_found", "No alarm system")
        return
    notifier = entries[0].runtime_data.notifier
    targets = notifier.send_group_test(msg["group"]) if "group" in msg else notifier.send_test(msg["kind"], msg.get("mode"))
    connection.send_result(msg["id"], {"targets": targets})


def _clean_end(value: dict[str, Any]) -> dict[str, Any]:
    """
    Nur speichern, was vom Standard abweicht: die eigene Meldung beim Alarmende und (seit 1.63.0) "ausgeschaltet". Die eigenen Werte
    bleiben auch ausgeschaltet stehen: wer wieder einschaltet, findet seinen Text.
    """
    out: dict[str, Any] = {}
    if (value.get("notify") or {}).get("enabled"):
        out["notify"] = value["notify"]
    if value.get("send") is False:
        out["send"] = False
    return out


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/test_end_notify",
        vol.Required("entry_id"): str,
        vol.Required("notify"): vol.All(dict, END_NOTIFY_SCHEMA),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_test_end_notify(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Testmeldung "Alarm beendet" mit den (auch ungespeicherten) Einstellungen aus dem Element "Alarm endet"."""
    if (entry := _entry(hass, connection, msg)) is None:
        return
    entry.runtime_data.notifier.send_alarm_end(None, test=True, own={**msg["notify"], "enabled": True})
    connection.send_result(msg["id"], {"ok": True})


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/test_event_notify",
        vol.Required("entry_id"): str,
        vol.Required("kind"): vol.In(EVENT_NOTIFY_KINDS),
        vol.Required("trigger"): vol.In(WORKFLOW_TRIGGERS),
        vol.Required("notice"): vol.All(dict, EVENT_NOTICE_SCHEMA),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_test_event_notify(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Testmeldung einer festen Meldung des Reiters Aktionen mit den (auch ungespeicherten) Werten aus dem Fenster; an ihre Empfänger."""
    if (entry := _entry(hass, connection, msg)) is None:
        return
    if msg["trigger"] not in MODES and msg["kind"] not in EVENT_NOTIFY_ALWAYS:
        connection.send_error(msg["id"], "invalid_format", "This message does not exist for this trigger")
        return
    targets = entry.runtime_data.notifier.send_event_test(msg["kind"], msg["trigger"], msg["notice"])
    if not targets:
        connection.send_error(msg["id"], "no_targets", "No recipients configured")
        return
    connection.send_result(msg["id"], {"ok": True, "targets": targets})


def loaded_selftest(hass: HomeAssistant) -> Any:
    """Der laufende Selbsttest (1.65.0), solange eine Anlage geladen ist; sonst None."""
    selftest = hass.data.get(DATA_SELFTEST)
    return selftest if selftest is not None and selftest.started else None


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/selftest_run"})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_selftest_run(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Knopf "Jetzt prüfen" und nach dem Speichern: alle Anlagen prüfen, sobald keine mehr neu lädt (nur lesen, schaltet nichts), und die Befunde zurückgeben."""
    await async_settled(hass)
    if (selftest := loaded_selftest(hass)) is None:
        connection.send_error(msg["id"], "not_found", "No alarm system")
        return
    connection.send_result(msg["id"], {"selftest": selftest.async_run()})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/selftest_checked"})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_selftest_checked(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Liste "Geprüft" der letzten Prüfung (Wunsch des Nutzers 2026-11-19): jede geprüfte Entität, Aktion und jeder Empfänger mit Namen und Ergebnis.
    Auf Abruf, nicht in `data` (das läuft alle 30 Sekunden; eine lange Liste gehört nicht hinein).
    """
    if (selftest := loaded_selftest(hass)) is None:
        connection.send_error(msg["id"], "not_found", "No alarm system")
        return
    connection.send_result(msg["id"], selftest.checked_payload())


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/selftest_dismiss", vol.Required("key"): vol.All(str, vol.Length(min=1, max=400))})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_selftest_dismiss(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    "Erledigt" im Fenster des Selbsttests: nur Befunde der Laufzeit (ein Aufruf scheiterte). Ein Befund der Konfiguration verschwindet erst,
    wenn er behoben ist; ihn als erledigt zu markieren, lehnt der Server ab.
    """
    if (selftest := loaded_selftest(hass)) is None:
        connection.send_error(msg["id"], "not_found", "No alarm system")
        return
    if not selftest.dismiss(msg["key"]):
        connection.send_error(msg["id"], "not_found", "No such runtime problem")
        return
    connection.send_result(msg["id"], {"selftest": selftest.payload()})


def loaded_healthcheck(hass: HomeAssistant) -> Any:
    """Die laufenden Lebenszeichen (1.65.0), solange eine Anlage geladen ist; sonst None."""
    healthcheck = hass.data.get(DATA_HEALTHCHECK)
    return healthcheck if healthcheck is not None and healthcheck.started else None


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/healthcheck_save",
        vol.Optional("check_id"): vol.All(str, vol.Length(min=1, max=16)),
        vol.Required("name"): vol.All(str, vol.Length(max=HEALTHCHECK_NAME_MAX * 2)),
        vol.Required("url"): vol.All(str, vol.Length(max=HEALTHCHECK_URL_MAX)),
        vol.Optional("fail_suffix", default=""): vol.All(str, vol.Length(max=HEALTHCHECK_SUFFIX_MAX)),
        vol.Optional("page_url", default=""): vol.All(str, vol.Length(max=HEALTHCHECK_URL_MAX)),
        vol.Required("interval"): vol.All(int, vol.Range(min=HEALTHCHECK_INTERVAL_RANGE[0], max=HEALTHCHECK_INTERVAL_RANGE[1])),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_healthcheck_save(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    HealthCheck anlegen (ohne `check_id`) oder ändern: Name (Pflichtfeld seit 1.66.0, Wunsch des Nutzers 2026-11-19), URL (http oder https), Fehler-Zusatz (leer, "/…", "?…" oder "&…"; generisch, kein Anbieter),
    Abstand in Sekunden (1 Minute bis 24 Stunden; kein eigener bei scharfer Anlage, Entscheid des Nutzers 2026-11-19). Höchstens MAX_HEALTHCHECKS. Danach geht von diesem Eintrag sofort ein Lebenszeichen hinaus.
    Keine Sperre nötig (anders als bei den Codes): zwischen dem Lesen der Liste und `async_set_healthchecks`, das die Liste vor dem ersten `await`
    ersetzt, wartet nichts; zwei Aufrufe zugleich sehen also immer den Stand des anderen.
    """
    if (healthcheck := loaded_healthcheck(hass)) is None:
        connection.send_error(msg["id"], "not_found", "No alarm system")
        return
    name = valid_healthcheck_name(msg["name"])
    if name is None:
        connection.send_error(msg["id"], "invalid_name", "A name is required")
        return
    url = valid_healthcheck_url(msg["url"])
    if url is None:
        connection.send_error(msg["id"], "invalid_url", "The address must start with http:// or https://")
        return
    suffix = valid_fail_suffix(url, msg["fail_suffix"])
    if suffix is None:
        connection.send_error(msg["id"], "invalid_suffix", "The failure suffix must start with /, ? or &")
        return
    # Link zur Seite des Dienstes (1.76.0, freiwillig): leer erlaubt, sonst http oder https (er wird im Panel zum Link, nie "javascript:")
    page_url = ""
    if msg["page_url"].strip():
        page_url = valid_healthcheck_url(msg["page_url"]) or ""
        if not page_url:
            connection.send_error(msg["id"], "invalid_page_url", "The link must start with http:// or https://")
            return
    settings = await async_get_settings(hass)
    items = [dict(i) for i in settings.healthchecks]
    entry = {"name": name, "url": url, "fail_suffix": suffix, "interval": msg["interval"]}
    if page_url:
        entry["page_url"] = page_url
    if "check_id" in msg:
        index = next((n for n, i in enumerate(items) if i["id"] == msg["check_id"]), None)
        if index is None:
            connection.send_error(msg["id"], "not_found", "No such health check")
            return
        items[index] = {"id": msg["check_id"], **entry}
        hid = msg["check_id"]
    else:
        if len(items) >= MAX_HEALTHCHECKS:
            connection.send_error(msg["id"], "too_many", f"At most {MAX_HEALTHCHECKS} health checks")
            return
        hid = secrets.token_hex(6)
        items.append({"id": hid, **entry})
    await settings.async_set_healthchecks(items)
    healthcheck.async_reconfigure()
    connection.send_result(msg["id"], {"id": hid, "healthchecks": healthcheck.listing()})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/healthcheck_delete", vol.Required("check_id"): vol.All(str, vol.Length(min=1, max=16))})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_healthcheck_delete(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    if (healthcheck := loaded_healthcheck(hass)) is None:
        connection.send_error(msg["id"], "not_found", "No alarm system")
        return
    settings = await async_get_settings(hass)
    items = [i for i in settings.healthchecks if i["id"] != msg["check_id"]]
    if len(items) == len(settings.healthchecks):
        connection.send_error(msg["id"], "not_found", "No such health check")
        return
    await settings.async_set_healthchecks(items)
    healthcheck.async_reconfigure()
    connection.send_result(msg["id"], {"healthchecks": healthcheck.listing()})


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/healthcheck_ping", vol.Required("check_id"): vol.All(str, vol.Length(min=1, max=16)), vol.Required("kind"): vol.In(("ok", "fail"))}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_healthcheck_ping(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Testknöpfe "Lebenszeichen senden" und "Fehler senden": genau das sofort an den Dienst, wartet auf die Antwort (höchstens HEALTHCHECK_TIMEOUT).
    "Fehler" ohne Fehler-Zusatz gibt es nicht. Den Alarm testet man seit 1.77.0 an der Aktion "HealthCheck melden" (Play-Knopf des Schritts).
    """
    if (healthcheck := loaded_healthcheck(hass)) is None or (task := healthcheck.async_ping(msg["check_id"], test=msg["kind"])) is None:
        connection.send_error(msg["id"], "not_found", "No such health check")
        return
    status = await task
    connection.send_result(msg["id"], {"status": status, "healthchecks": healthcheck.listing()})


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/healthcheck_history", vol.Required("check_id"): vol.All(str, vol.Length(min=1, max=16)), vol.Required("hours"): vol.In(HEALTHLOG_RANGES)}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_healthcheck_history(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Protokoll eines Dienstes im gewählten Zeitraum (1.68.0, Wunsch des Nutzers 2026-11-19): auf Abruf, nie in `data` (das alle 30 Sekunden
    läuft). Nur Administratoren, nur ein bestehender Dienst; die Antwort enthält nie die URL (die steht nur in der Liste der Dienste).
    """
    if (healthcheck := loaded_healthcheck(hass)) is None or (item := healthcheck.item(msg["check_id"])) is None:
        connection.send_error(msg["id"], "not_found", "No such health check")
        return
    connection.send_result(msg["id"], healthcheck.log.history(item["id"], msg["hours"], int(item["interval"])))


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/save_auto_backup", vol.Required("enabled"): bool, vol.Required("every"): vol.In(list(AUTO_BACKUP_DAYS)), vol.Optional("keep"): vol.All(int, vol.Range(min=1, max=AUTO_BACKUP_KEEP_MAX))})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save_auto_backup(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Automatische Sicherung: Schalter und Abstand (täglich, wöchentlich, monatlich); gilt für alle Anlagen."""
    settings = await async_get_settings(hass)
    await settings.async_set_auto_backup(msg["enabled"], msg["every"], msg.get("keep"))
    connection.send_result(msg["id"], {"auto_backup": settings.auto_backup})


def _display(settings) -> dict[str, Any]:
    return {"names_with_device": settings.names_with_device, "use_display_names": settings.use_display_names, "language": settings.language, "camera_tab": settings.camera_tab}


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/save_display", vol.Optional("names_with_device"): bool, vol.Optional("use_display_names"): bool,
                                  vol.Optional("language"): vol.In(LANGUAGES), vol.Optional("camera_tab"): bool})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save_display(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Namen der Sensoren. `names_with_device`: "Gerät - Sensor" (an) oder nur der Name des Sensors (aus), gilt für Panel, Protokoll und Meldungen.
    `use_display_names` (1.126.0): das Panel zeigt den Anzeigenamen eines Sensors statt seines Namens (der Plan zeigt ihn immer).
    Meldungen folgen dem Schalter ebenso (seit 1.138.0).
    `language` (2.42.0): Sprache von Panel, Karten und Meldungen für alle Anlagen; "auto" folgt Home Assistant.
    `camera_tab` (2.54.0): Tab "Kameras" der Übersicht, auch ohne Kamera.
    """
    settings = await async_get_settings(hass)
    if "names_with_device" in msg:
        await settings.async_set_names_with_device(msg["names_with_device"])
    if "use_display_names" in msg:
        await settings.async_set_use_display_names(msg["use_display_names"])
    if "language" in msg:
        await settings.async_set_language(msg["language"])
    if "camera_tab" in msg:
        await settings.async_set_camera_tab(msg["camera_tab"])
    connection.send_result(msg["id"], {"display": _display(settings)})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/set_display_name", vol.Required("entity_id"): str, vol.Required("name"): vol.All(str, vol.Length(max=200))})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_set_display_name(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Anzeigename eines Sensors (1.126.0) oder einer Kamera (2.49.0): ein Name für das ganze Panel und den Plan; ein leerer Name entfernt ihn. Nur Anzeige: Entitäten
    und Fehlertexte nennen weiter den Namen des Sensors, Meldungen seit 1.138.0 den Anzeigenamen. Der Name wird geprüft wie ein Name im Plan (Länge), die Kennung muss ein Sensor sein.
    """
    entity_id = msg["entity_id"]
    if not DISPLAY_ENTITY_RE.match(entity_id):
        connection.send_error(msg["id"], "invalid_entity", "Not a sensor or camera")
        return
    name = None
    if msg["name"].strip():
        name = clean_display_name(msg["name"])
        if name is None:
            connection.send_error(msg["id"], "name_invalid", "Invalid display name")
            return
    await display_names.async_set(hass, entity_id, name)
    settings = await async_get_settings(hass)
    connection.send_result(msg["id"], {"entity_id": entity_id, "name": settings.display_names.get(entity_id), "plans": _plans_payload(hass)})


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/save_workflows",
        vol.Required("entry_id"): str,
        vol.Required("workflows"): {vol.In(WORKFLOW_TRIGGERS): step_list(valid_step)},
        # Element "Alarm endet": was Deaktivieren mit den Geräten macht, je Auslöser (fehlt: Standard)
        vol.Optional("workflow_end"): {vol.In(WORKFLOW_TRIGGERS): valid_end},
        vol.Optional("workflows_after"): {vol.In(WORKFLOW_TRIGGERS): step_list(valid_after_step)},
        vol.Optional("workflows_armed"): {vol.In(MODES): step_list(valid_armed_step)},
        # Aktionen während der Ausgangs- und der Eingangsverzögerung (1.18.0), je Modus
        vol.Optional("workflows_arming"): {vol.In(MODES): step_list(valid_arming_step)},
        vol.Optional("workflows_entry"): {vol.In(MODES): step_list(valid_entry_step)},
        # Aktionen beim Deaktivieren (1.27.0), je Modus, der gerade scharf war
        vol.Optional("workflows_disarmed"): {vol.In(MODES): step_list(valid_disarmed_step)},
        # Aktionen bei einem stillen Alarm und die festen Meldungen (1.62.0), je Auslöser
        vol.Optional("workflows_report"): {vol.In(WORKFLOW_TRIGGERS): step_list(valid_report_step)},
        vol.Optional("event_notify"): valid_event_notify,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save_workflows(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Abläufe einer Anlage. Laden neu (wie alle Optionen); ein laufender Alarm geht weiter."""
    if (entry := _entry(hass, connection, msg)) is None:
        return
    options = dict(entry.options)
    # Auslöser, die in der Meldung fehlen (abgeschalteter Modus, abgeschaltetes "Immer aktiv"), behalten ihren gespeicherten Ablauf;
    # ein leerer Ablauf in der Meldung löscht ihn
    kept = {k: v for k, v in (options.get(CONF_WORKFLOWS) or {}).items() if k not in msg["workflows"]}
    options[CONF_WORKFLOWS] = {**kept, **{k: v for k, v in msg["workflows"].items() if v}}
    if "workflow_end" in msg:
        kept_end = {k: v for k, v in (options.get(CONF_WORKFLOW_END) or {}).items() if k not in msg["workflow_end"]}
        options[CONF_WORKFLOW_END] = {**kept_end, **{k: end for k, v in msg["workflow_end"].items() if (end := _clean_end(v))}}
    if "workflows_armed" in msg:
        kept_armed = {k: v for k, v in (options.get(CONF_WORKFLOWS_ARMED) or {}).items() if k not in msg["workflows_armed"]}
        options[CONF_WORKFLOWS_ARMED] = {**kept_armed, **{k: v for k, v in msg["workflows_armed"].items() if v}}
    if "event_notify" in msg:
        # Je Auslöser und Art ersetzen; was in der Meldung fehlt, bleibt, wie es ist (auch "noch nie gespeichert": dann gilt weiter die
        # bisherige gemeinsame Einstellung)
        notices = {trigger: dict(kinds) for trigger, kinds in (options.get(CONF_EVENT_NOTIFY) or {}).items() if isinstance(kinds, dict)}
        for trigger, kinds in msg["event_notify"].items():
            notices[trigger] = {**notices.get(trigger, {}), **kinds}
        options[CONF_EVENT_NOTIFY] = notices
    for key, conf in (("workflows_arming", CONF_WORKFLOWS_ARMING), ("workflows_entry", CONF_WORKFLOWS_ENTRY), ("workflows_disarmed", CONF_WORKFLOWS_DISARMED), ("workflows_report", CONF_WORKFLOWS_REPORT)):
        if key in msg:
            kept_delay = {k: v for k, v in (options.get(conf) or {}).items() if k not in msg[key]}
            options[conf] = {**kept_delay, **{k: v for k, v in msg[key].items() if v}}
    if "workflows_after" in msg:
        kept_after = {k: v for k, v in (options.get(CONF_WORKFLOWS_AFTER) or {}).items() if k not in msg["workflows_after"]}
        options[CONF_WORKFLOWS_AFTER] = {**kept_after, **{k: v for k, v in msg["workflows_after"].items() if v}}
    changed = hass.config_entries.async_update_entry(entry, options=options)
    # "reload": lädt die Anlage neu? Home Assistant lädt nur neu, wenn sich die Optionen wirklich geändert haben. Ohne diese Angabe
    # wartete das Panel mit der Ladeanzeige 25 Sekunden auf eine neue Kennung, die nie kam.
    connection.send_result(msg["id"], {"ok": True, "reload": bool(changed)})


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/test_workflow",
        vol.Required("entry_id"): str,
        vol.Required("trigger"): vol.In(WORKFLOW_TRIGGERS),
        # Nur diesen einen Schritt testen (auch ungespeichert); ohne: den gespeicherten Ablauf
        vol.Exclusive("step", "what"): vol.All(dict, valid_step),
        # Die Schritte, die im Fenster vor dem Test angewählt sind (2.43.0, Wunsch des Nutzers 2026-12-29): genau diese laufen. Die Liste kommt ganz mit,
        # nicht als Stellen im gespeicherten Ablauf (den kann inzwischen jemand geändert haben); gespeichert wird davon nie etwas
        vol.Exclusive("steps", "what"): vol.All(step_list(valid_step), vol.Length(min=1)),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_test_workflow(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Gespeicherten Ablauf testen, ohne Alarm. Endet von selbst nach TEST_SECONDS oder mit stop_workflow."""
    if (entry := _entry(hass, connection, msg)) is None:
        return
    runner = entry.runtime_data.workflow
    if runner.testing:
        await runner.testrun.async_stop()  # auch zwischen zwei Schritten eines Testlaufs
    if runner.running and runner.running.get("test"):
        # Ein neuer Test beendet den laufenden (die Geräte kehren zurück): es läuft immer nur einer, und ein Test, der längst fertig ist
        # und nur noch auf sein Zeitfenster wartet, sperrt keinen weiteren
        await runner.async_stop()
    if runner.running:
        connection.send_error(msg["id"], "busy", "Alarm actions are already running")
        return
    # Einen deaktivierten Schritt einzeln zu testen ist erlaubt (er wird ja gerade vorbereitet); in einer Liste läuft er wie im Alarm nicht mit
    steps = [{k: v for k, v in msg["step"].items() if k != "off"}] if "step" in msg else active_steps(msg["steps"]) if "steps" in msg else None
    if steps == [] or not await runner.async_run(msg["trigger"], test=True, steps=steps):
        connection.send_error(msg["id"], "empty", "No steps for this alarm")
        return
    connection.send_result(msg["id"], {"ok": True})


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/test_run",
        vol.Required("entry_id"): str,
        vol.Required("trigger"): vol.In(WORKFLOW_TRIGGERS),
        # "step": jeder Schritt für sich, ohne Wartezeiten; "real": wie im Alarm
        vol.Required("mode"): vol.In(("step", "real")),
        vol.Required("phases"): valid_phases,
        # Einzelne Schritte nach einem Testlauf nochmals: die übrigen Ergebnisse bleiben stehen
        vol.Optional("again", default=False): bool,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_test_run(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Testlauf über die gewählten Phasen und Schritte (2.44.0). Gespeichert wird nichts; den Stand liefert test_run_status."""
    if (entry := _entry(hass, connection, msg)) is None:
        return
    if not phases_fit(msg["trigger"], msg["phases"]):
        connection.send_error(msg["id"], "invalid_format", "This phase does not exist for this trigger")
        return
    run = await entry.runtime_data.workflow.async_test(msg["trigger"], msg["mode"], msg["phases"], msg["again"])
    if run is None:
        connection.send_error(msg["id"], "busy", "Alarm actions are already running")
        return
    connection.send_result(msg["id"], run.as_dict())


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/test_run_status", vol.Required("entry_id"): str})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_test_run_status(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Stand des laufenden oder letzten Testlaufs; None ohne einen (auch nach einem Neuladen der Anlage)."""
    if (entry := _entry(hass, connection, msg)) is None:
        return
    run = entry.runtime_data.workflow.testrun
    connection.send_result(msg["id"], run.as_dict() if run is not None else None)


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/test_run_skip", vol.Required("entry_id"): str})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_test_run_skip(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Im Testlauf zum nächsten Schritt (Schritt für Schritt) oder zur nächsten Phase (wie im Alarm)."""
    if (entry := _entry(hass, connection, msg)) is None:
        return
    if entry.runtime_data.workflow.testing:
        entry.runtime_data.workflow.testrun.skip()
    connection.send_result(msg["id"], {"ok": True})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/acknowledge", vol.Required("entry_id"): str})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_acknowledge(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Alarm quittieren (Knopf im Panel): nur bei laufendem Alarm; die Anlage bleibt scharf."""
    if (entry := _entry(hass, connection, msg)) is None:
        return
    if not entry.runtime_data.controller.acknowledge(connection.user.name if connection.user else None):
        connection.send_error(msg["id"], "not_triggered", "There is no running alarm")
        return
    connection.send_result(msg["id"], {"ok": True})


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/delete_recording", vol.Required("entry_id"): str, vol.Required("recording"): vol.All(str, vol.Length(min=1, max=64))}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_delete_recording(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Einen aufgezeichneten Alarm aus dem Protokoll löschen (nach Rückfrage im Panel). Ein laufender Alarm lässt sich nicht löschen."""
    if (entry := _entry(hass, connection, msg)) is None:
        return
    recorder = entry.runtime_data.recorder
    result = recorder.async_delete(msg["recording"]) if recorder else "not_found"
    if result == "running":
        connection.send_error(msg["id"], "alarm_running", "A running alarm cannot be deleted")
    elif result != "ok":
        connection.send_error(msg["id"], "not_found", "No such alarm")
    else:
        connection.send_result(msg["id"], {"ok": True})


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/recording_replay", vol.Required("entry_id"): str, vol.Required("recording"): vol.All(str, vol.Length(min=1, max=64))}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_recording_replay(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Wiedergabe eines Alarms auf dem Plan (1.121.0): das Abbild des Plans von damals und der Vorlauf vor dem Auslöser, nur auf Abruf (nie in der Antwort `log`, die bei offenem Protokoll alle 5 Sekunden geprüft wird).
    Fehlt eines (Alarm aus einer früheren Version, kein Plan, kein Verlauf), steht dort null: das Panel nimmt dann den heutigen Plan.
    """
    if (entry := _entry(hass, connection, msg)) is None:
        return
    recorder = entry.runtime_data.recorder
    result = recorder.replay_data(msg["recording"]) if recorder else None
    if result is None:
        connection.send_error(msg["id"], "not_found", "No such alarm")
        return
    connection.send_result(msg["id"], result)


def _camera_usage(hass: HomeAssistant) -> dict[str, int] | None:
    """
    Woraus das Panel den Platz schätzt. `video`: Bytes je Sekunde Video, aus den Filmen, die es schon gibt; sonst von den Kameras, die gerade mitschneiden
    (0: noch nichts bekannt).
    """
    if (images := hass.data.get(DATA_CAMERA_IMAGES)) is None:
        return None
    usage = images.usage()
    vision = hass.data.get(DATA_PAST_VISION)
    return {**usage, "video": usage["video"] or (round(vision.video_rate()) if vision is not None else 0)}


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/recording_images", vol.Required("entry_id"): str, vol.Required("recording"): vol.All(str, vol.Length(min=1, max=64))}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_recording_images(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Kamerabilder eines Alarms (2.48.0), nur auf Abruf: je Kamera die Zeitpunkte (Millisekunden seit Beginn) und eine signierte Adresse je Bild. Gefragt wird mit
    der Kennung eines Alarms, den das Protokoll kennt; einen Pfad nimmt der Befehl nie an.
    """
    if (entry := _entry(hass, connection, msg)) is None:
        return
    recorder, images = entry.runtime_data.recorder, hass.data.get(DATA_CAMERA_IMAGES)
    if recorder is None or images is None or not any(r.get("id") == msg["recording"] for r in recorder.recordings):
        connection.send_error(msg["id"], "not_found", "No such alarm")
        return
    listing = images.listing(entry.entry_id, msg["recording"])
    clips = images.clip_listing(entry.entry_id, msg["recording"])
    # Video (2.59.0): je Kamera die fertigen Stücke des Films, mit Beginn und Länge; `mime` ist die Frage an den Browser, ob er es abspielt
    connection.send_result(msg["id"], {"cameras": [
        {"camera": f"camera.{camera}", "name": notify_name(hass, f"camera.{camera}"),
         "images": [{"ms": shot.ms, "url": images.signed(entry.entry_id, msg["recording"], camera, shot)} for shot in shots],
         "videos": [{"ms": clip.ms, "len": clip.length, "mime": VIDEO_MIME[clip.codec], "url": images.signed_clip(entry.entry_id, msg["recording"], camera, clip)}
                    for clip in clips.get(camera, []) if clip.ext == "mp4" and clip.data is None and clip.codec in VIDEO_MIME]}
        for camera, shots in sorted(listing.items(), key=lambda kv: kv[1][0].ms)
    ]})


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/film_images",
        vol.Exclusive("recording", "film"): vol.All(str, vol.Length(min=1, max=64)),
        vol.Exclusive("hold", "film"): vol.All(str, vol.Length(max=64)),
        vol.Optional("entry_id"): str,
        vol.Required("camera"): vol.Any(vol.All(str, vol.Match(CAMERA_RE)), vol.All(int, vol.Range(min=0, max=MAX_CAMERAS))),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_film_images(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Ein Gerät kann das Video eines Films nicht abspielen (2.59.0): der Server rechnet Bilder daraus. Der Befehl stösst das an und nennt den Stand; das Panel
    fragt wieder, bis sie fertig sind. Für den Film eines Alarms (`recording`, Kamera als Entität) oder für PastVision im Live-Fenster (`hold`, Kamera als
    Nummer). Einen Pfad nimmt der Befehl nie an.
    """
    if "hold" in msg:
        holds = get_holds(hass)
        hold = holds.get(msg["hold"])
        if hold is None or not isinstance(msg["camera"], int) or msg["camera"] >= len(hold.films):
            connection.send_error(msg["id"], "not_found", "No such film")
            return
        engine = engine_of(hass, hold.films[msg["camera"]].camera)
        every = min(engine.settings["every"], FILM_IMAGES_EVERY) if engine is not None else FILM_IMAGES_EVERY
        connection.send_result(msg["id"], holds.async_dense(hold, msg["camera"], every))
        return
    if "recording" not in msg or "entry_id" not in msg or not isinstance(msg["camera"], str):
        connection.send_error(msg["id"], "not_found", "No such film")
        return
    if (entry := _entry(hass, connection, msg)) is None:
        return
    recorder, cameras = entry.runtime_data.recorder, entry.runtime_data.cameras
    if recorder is None or cameras is None or not any(r.get("id") == msg["recording"] for r in recorder.recordings):
        connection.send_error(msg["id"], "not_found", "No such alarm")
        return
    connection.send_result(msg["id"], cameras.async_film_images(msg["recording"], msg["camera"]))


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/delete_recording_images", vol.Required("entry_id"): str, vol.Required("recording"): vol.All(str, vol.Length(min=1, max=64))}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_delete_recording_images(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Die Kamerabilder eines Alarms löschen (nach Rückfrage im Panel); der Alarm bleibt im Protokoll. Nie die eines laufenden."""
    if (entry := _entry(hass, connection, msg)) is None:
        return
    recorder, images = entry.runtime_data.recorder, hass.data.get(DATA_CAMERA_IMAGES)
    record = next((r for r in recorder.recordings if r.get("id") == msg["recording"]), None) if recorder else None
    if record is not None and record.get("end") is None:
        connection.send_error(msg["id"], "alarm_running", "The images of a running alarm cannot be deleted")
    elif record is None or images is None or not images.async_drop_recording(entry.entry_id, msg["recording"]):
        connection.send_error(msg["id"], "not_found", "No such images")
    else:
        connection.send_result(msg["id"], {"ok": True})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/save_cameras", vol.Required("entry_id"): str, vol.Required("cameras"): valid_cameras})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save_cameras(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Kameras einer Anlage, ihre Reihenfolge und zu welchen Sensoren sie gehören (sofort gespeichert; lädt die Anlage neu, ausser es ist nur umsortiert)."""
    if (entry := _entry(hass, connection, msg)) is None:
        return
    # Nur Kameras, die es gibt; eine gespeicherte, die gerade fehlt, darf bleiben (sonst liesse sich keine andere mehr ändern)
    known = {c["entity_id"] for c in cameras_of(entry.options)}
    if any(hass.states.get(c["entity_id"]) is None and c["entity_id"] not in known for c in msg["cameras"]):
        connection.send_error(msg["id"], "unknown_camera", "No such camera")
        return
    # Ohne eigene Wahl (neu hinzugefügt): eine Kamera mit Batterie weckt jede Prüfung und PastVision leert sie, darum ist dort beides aus
    batteries = battery_of(hass, {c["entity_id"] for c in msg["cameras"]})
    cameras = [{"check": c["entity_id"] not in batteries, "past": c["entity_id"] not in batteries, **c} for c in msg["cameras"]]
    # Die Einstellungen immer mit: ohne sie gälte die Anlage beim nächsten Start als eine von 2.50.0 oder älter (schemas.camera_push_to_steps)
    options = {**entry.options, CONF_CAMERAS: cameras, CONF_CAMERA_SETTINGS: entry.options.get(CONF_CAMERA_SETTINGS) or {}}
    # Nur umsortiert: die Anlage muss nicht neu laden (__init__._async_reload), ausser sie lädt gerade wegen einer anderen Änderung
    runtime = getattr(entry, "runtime_data", None)
    stays = runtime is not None and runtime.cameras is not None and runtime.options == entry.options and only_sorted(entry.options, options)
    if stays:
        runtime.resorted = options
    changed = hass.config_entries.async_update_entry(entry, options=options)
    connection.send_result(msg["id"], {"ok": True, "reload": bool(changed) and not stays})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/test_camera", vol.Required("entry_id"): str, vol.Required("camera"): vol.All(str, vol.Length(max=210)),
                                   vol.Optional("targets"): vol.All(NOTIFY_TARGETS, vol.Length(min=1))})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_test_camera(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Testbild einer Kamera der Anlage: an die gewählten Empfänger, ohne Wahl an die, die im Alarm das Bild bekommen. Die Antwort nennt, an wen es ging."""
    if (entry := _entry(hass, connection, msg)) is None:
        return
    cameras = entry.runtime_data.cameras
    if cameras is None or not any(c["entity_id"] == msg["camera"] for c in cameras.cameras):
        connection.send_error(msg["id"], "not_found", "No such camera")
        return
    try:
        sent = await cameras.async_test(msg["camera"], msg.get("targets"))
    except CameraError as err:
        connection.send_error(msg["id"], f"camera_{err.code}", "The camera delivers no image")
        return
    if not sent:
        connection.send_error(msg["id"], "no_recipients", "No recipients")
        return
    connection.send_result(msg["id"], {"ok": True, "targets": sent})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/hold_cameras"})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_hold_cameras(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """PastVision im Live-Fenster (2.50.0): was es gerade hat, von allen Kameras zugleich (2.53.0), bleibt abrufbar, bis das Panel es freigibt."""
    if not (films := past_films(hass)):
        connection.send_error(msg["id"], "camera_empty", "No images yet")
        return
    holds = get_holds(hass)
    hold = holds.hold(films, past_tapes(hass))  # im selben Atemzug wie die Bilder: beide zeigen denselben Zeitraum
    await holds.async_videos(hold)
    cameras = []
    for index, film in enumerate(hold.films):
        cameras.append({"camera": film.camera, "name": notify_name(hass, film.camera), "images": holds.listing(hold, index), "videos": holds.videos(hold, index)})
        await asyncio.sleep(0)  # jede Adresse ist signiert, bei vielen Kameras Tausende: dazwischen kommt alles andere an die Reihe, auch ein Alarm
    connection.send_result(msg["id"], {"hold": hold.hold_id, "end": hold.end.isoformat(), "cameras": cameras})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/release_camera", vol.Required("hold"): vol.All(str, vol.Length(max=64))})
@websocket_api.require_admin
@callback
def ws_release_camera(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Geschlossen: die festgehaltenen Bilder gibt niemand mehr aus, ihr Speicher wird frei. Auch ohne sie (schon weg) kein Fehler."""
    get_holds(hass).release(msg["hold"])
    connection.send_result(msg["id"], {"ok": True})


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/alarm_seen", vol.Required("entry_id"): str, vol.Required("recording"): vol.All(str, vol.Length(min=1, max=64)), vol.Optional("seen", default=True): bool}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_alarm_seen(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Einen Alarm als gesehen oder ungelesen markieren (roter Kreis im Kopf des Panels, 1.82.0): gilt für die ganze Anlage, nicht für ein Gerät."""
    if (entry := _entry(hass, connection, msg)) is None:
        return
    recorder = entry.runtime_data.recorder
    if (recorder.async_mark_seen(msg["recording"], msg["seen"]) if recorder else "not_found") != "ok":
        connection.send_error(msg["id"], "not_found", "No such alarm")
        return
    connection.send_result(msg["id"], {"ok": True})


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/incident_seen", vol.Required("entry_id"): str, vol.Required("incident"): vol.All(str, vol.Length(min=1, max=64)), vol.Optional("seen", default=True): bool}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_incident_seen(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Einen Vorfall der Überwachung als gesehen oder ungelesen markieren (oranger Kreis im Kopf, 1.130.0): gilt für die ganze Anlage."""
    if (entry := _entry(hass, connection, msg)) is None:
        return
    incidents = entry.runtime_data.incidents
    if (incidents.async_mark_seen(msg["incident"], msg["seen"]) if incidents else "not_found") != "ok":
        connection.send_error(msg["id"], "not_found", "No such incident")
        return
    connection.send_result(msg["id"], {"ok": True})


# Sensor eines Vorfalls mit Werten: nur ein Messwert in fester Form
INCIDENT_ENTITY_RE = re.compile(r"^sensor\.[a-z0-9_]{1,200}\Z")


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/incident_history", vol.Required("entry_id"): str, vol.Required("incident"): vol.All(str, vol.Length(min=1, max=64)),
     vol.Required("hours"): vol.In(INCIDENT_HOURS)}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_incident_history(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Verlauf zum Vergleich in der Karte eines Vorfalls der Überwachung (1.146.0): die Werte des Sensors in den Stunden bis zum Ende des Vorfalls.

    Kein allgemeiner Zugang zum Verlauf von Home Assistant: der Sensor kommt aus dem gespeicherten Vorfall dieser Anlage (nie vom Panel), es
    muss ein Messwert sein (`sensor.*`, Vorfall mit Werten), und die Antwort nennt nur Zeiten und Zahlen. Nur lesen: der Befehl ändert nichts.
    """
    if (entry := _entry(hass, connection, msg)) is None:
        return
    incidents = entry.runtime_data.incidents
    incident = incidents.get(msg["incident"]) if incidents else None
    if incident is None or incident.get("kind") != "value" or not INCIDENT_ENTITY_RE.match(str(incident.get("entity_id") or "")):
        connection.send_error(msg["id"], "not_found", "No such incident with values")
        return
    connection.send_result(msg["id"], await async_incident_history(hass, incident, msg["hours"]))


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/delete_incident", vol.Required("entry_id"): str, vol.Required("incident"): vol.All(str, vol.Length(min=1, max=64))})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_delete_incident(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Einen beendeten Vorfall der Überwachung aus dem Protokoll löschen (nach Rückfrage im Panel). Ein laufender bleibt."""
    if (entry := _entry(hass, connection, msg)) is None:
        return
    incidents = entry.runtime_data.incidents
    result = incidents.async_delete(msg["incident"]) if incidents else "not_found"
    if result == "running":
        connection.send_error(msg["id"], "incident_running", "A running incident cannot be deleted")
    elif result != "ok":
        connection.send_error(msg["id"], "not_found", "No such incident")
    else:
        connection.send_result(msg["id"], {"ok": True})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/stop_workflow", vol.Required("entry_id"): str})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_stop_workflow(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Test beenden. Ein echter Alarm stoppt nur mit Deaktivieren."""
    if (entry := _entry(hass, connection, msg)) is None:
        return
    runner = entry.runtime_data.workflow
    if runner.running and not runner.running.get("test"):
        connection.send_error(msg["id"], "alarm_running", "Disarm to stop a real alarm")
        return
    if runner.testing:
        await runner.testrun.async_stop()
    else:
        await runner.async_stop()
    connection.send_result(msg["id"], {"ok": True})


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/add_code",
        vol.Required("entry_id"): str,
        vol.Required("name"): vol.All(str, vol.Strip, vol.Length(min=1, max=40)),
        vol.Required("code"): str,
        vol.Optional("user_id"): vol.Any(None, str),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_add_code(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Persönlicher Code. Der Code kommt nur hier herein und wird sofort als
    Hash gespeichert; nie geloggt, nie zurückgegeben. Gleiche Codes für zwei
    Personen sind verboten, sonst wäre "geändert von" nicht eindeutig.
    """
    if (entry := _entry(hass, connection, msg)) is None:
        return
    code = msg["code"].strip()
    if not re.fullmatch(CODE_PATTERN, code):
        connection.send_error(msg["id"], "invalid_code_format", "4 to 8 digits")
        return
    # Prüfen und Schreiben unter der Sperre der Anlage (1.63.0, Code-Review): zwischen Prüfen und Schreiben liegen match_code und hash_code
    # im Executor. Ein Doppelklick auf "Speichern" legte so denselben Code zweimal an, beide Aufrufe hatten die Liste ohne ihn geprüft.
    async with _codes_lock(hass, entry.entry_id):
        codes = _stored_codes(entry)
        if len(codes) >= MAX_CODES:
            connection.send_error(msg["id"], "too_many", "Too many codes")
            return
        user_id = msg.get("user_id") or None
        user = await hass.auth.async_get_user(user_id) if user_id else None
        if user_id and (user is None or any(c.get("user_id") == user_id for c in codes)):
            connection.send_error(msg["id"], "user_taken", "User unknown or already linked")
            return
        # Mit Benutzer gilt dessen Name (Wunsch des Nutzers 2026-11-29): der gespeicherte Name ist nur der Rückfall, nie ein eigener Name daneben
        linked_name = (user.name if user and user.name else None)
        if any(str(c.get("name", "")).casefold() == (linked_name or msg["name"]).casefold() for c in codes):
            connection.send_error(msg["id"], "name_taken", "Name already used")
            return
        existing = [(c["hash"], c["salt"]) for c in codes]
        if await hass.async_add_executor_job(match_code, code, existing) is not None:
            connection.send_error(msg["id"], "code_taken", "Code already used")
            return
        code_hash, salt = await hass.async_add_executor_job(hash_code, code)
        new = {"id": secrets.token_hex(6), "name": linked_name or msg["name"], "user_id": user_id, "hash": code_hash, "salt": salt}
        options = dict(entry.options)
        options[CONF_CODES] = [*(entry.options.get(CONF_CODES) or []), new]
        hass.config_entries.async_update_entry(entry, options=options)
    connection.send_result(msg["id"], {"id": new["id"]})



@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/update_code",
        vol.Required("entry_id"): str,
        vol.Required("code_id"): str,
        vol.Required("name"): vol.All(str, vol.Strip, vol.Length(min=1, max=40)),
        vol.Optional("code"): vol.Any(None, str),
        vol.Optional("user_id"): vol.Any(None, str),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_update_code(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Persönlichen Code bearbeiten (1.63.0): Name, verknüpfter Benutzer und, wenn angegeben, ein neuer Code. Ohne Code bleibt der
    bisherige; gespeichert ist nur sein Hash, das Panel kennt ihn nie. Ein neuer Code kommt nur hier herein und wird sofort als Hash
    gespeichert; nie geloggt, nie zurückgegeben. Es gelten dieselben Regeln wie beim Anlegen, der bearbeitete Eintrag zählt dabei nicht mit.
    """
    if (entry := _entry(hass, connection, msg)) is None:
        return
    # Unter der Sperre der Anlage (1.63.0, Code-Review): die Liste wird vor dem Hashen gelesen und danach geschrieben; ein gleichzeitiges
    # Hinzufügen oder Entfernen ginge sonst verloren
    async with _codes_lock(hass, entry.entry_id):
        codes = list(entry.options.get(CONF_CODES) or [])
        index = next((i for i, c in enumerate(codes) if isinstance(c, dict) and c.get("id") == msg["code_id"]), None)
        if index is None:
            connection.send_error(msg["id"], "not_found", "Unknown code")
            return
        current = codes[index]
        others = [c for i, c in enumerate(codes) if i != index and isinstance(c, dict)]
        code = (msg.get("code") or "").strip()
        if code and not re.fullmatch(CODE_PATTERN, code):
            connection.send_error(msg["id"], "invalid_code_format", "4 to 8 digits")
            return
        user_id = msg.get("user_id") or None
        user = await hass.auth.async_get_user(user_id) if user_id else None
        # Mit Benutzer gilt dessen Name (Wunsch des Nutzers 2026-11-29); der gespeicherte Name ist nur der Rückfall, auch wenn das Panel einen anderen schickt
        name = (user.name if user and user.name else None) or msg["name"]
        # Der bisher verknüpfte Benutzer darf bleiben, auch wenn es ihn in Home Assistant nicht mehr gibt; ein anderer muss existieren
        if user_id and (any(c.get("user_id") == user_id for c in others)
                        or (user_id != current.get("user_id") and user is None)):
            connection.send_error(msg["id"], "user_taken", "User unknown or already linked")
            return
        if any(str(c.get("name", "")).casefold() == name.casefold() for c in others):
            connection.send_error(msg["id"], "name_taken", "Name already used")
            return
        updated = {**current, "name": name, "user_id": user_id}
        if code:
            existing = [(c.get("hash"), c.get("salt")) for c in others if c.get("hash") and c.get("salt")]
            if await hass.async_add_executor_job(match_code, code, existing) is not None:
                connection.send_error(msg["id"], "code_taken", "Code already used")
                return
            updated["hash"], updated["salt"] = await hass.async_add_executor_job(hash_code, code)
        codes[index] = updated
        changed = hass.config_entries.async_update_entry(entry, options={**entry.options, CONF_CODES: codes})
    # Wie beim Entfernen: "reload" sagt dem Panel, ob Home Assistant die Anlage neu lädt (unverändert: kein Neuladen)
    connection.send_result(msg["id"], {"ok": True, "reload": bool(changed)})

# ----- Empfängergruppen (1.100.0, Wunsch des Nutzers 2026-11-29) -----


def _group_error(hass: HomeAssistant, groups: Any, members: list[str], current: tuple[str, ...] = ()) -> str | None:
    """Fehlercode, wenn ein Mitglied nicht gehen kann: kein "notify.<dienst>", eine Gruppe von Alarmageddon (Schleife) oder ein Dienst, den es nicht gibt."""
    for member in members:
        if recipient_member(member) is None:
            return "invalid_member"
        service = member[len("notify."):]
        if service in groups.own_services:
            return "group_member"
        # Ein Mitglied, das schon in der Gruppe stand, darf bleiben, auch wenn der Dienst gerade fehlt (zum Beispiel ein Handy, das nicht geladen ist)
        if member not in current and not hass.services.has_service("notify", service):
            return "unknown_member"
    return None


def _group_members(msg: dict[str, Any]) -> list[str]:
    seen: list[str] = []
    for member in msg["members"]:
        if member not in seen:
            seen.append(member)
    return seen


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/preview_group", vol.Required("name"): vol.All(str, vol.Length(max=RECIPIENT_GROUP_NAME_MAX * 3))})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_preview_group(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Vorschau beim Eintippen des Namens (wie preview_system): der Dienst, der daraus würde, oder warum es nicht geht. Ändert nichts."""
    groups = hass.data.get(DATA_RECIPIENT_GROUPS)
    name = " ".join(msg["name"].split())[:RECIPIENT_GROUP_NAME_MAX].strip()
    service = recipient_service(name)
    if groups is None or not name or not service:
        connection.send_result(msg["id"], {"error": "name_required"})
    elif service in RECIPIENT_RESERVED or service in groups.own_services or hass.services.has_service("notify", service):
        connection.send_result(msg["id"], {"service": f"notify.{service}", "error": "name_taken"})
    else:
        connection.send_result(msg["id"], {"service": f"notify.{service}"})


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/add_group",
        vol.Required("name"): vol.All(str, vol.Length(max=RECIPIENT_GROUP_NAME_MAX * 3)),
        vol.Required("members"): vol.All([vol.All(str, vol.Length(max=120))], vol.Length(max=MAX_GROUP_MEMBERS)),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_add_group(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Empfängergruppe anlegen: ein eigener Dienst `notify.<name>`, der an alle Mitglieder weitergibt. Der Name wird zum Dienstnamen und danach nicht mehr
    geändert (Automationen und Empfänger verweisen darauf). Abgelehnt: leerer Name, ein Name, den es als Dienst schon gibt (nie ein fremder Dienst wird
    überschrieben), zu viele Gruppen, ein Mitglied, das es nicht gibt oder selbst eine Gruppe von Alarmageddon ist.
    """
    if (groups := hass.data.get(DATA_RECIPIENT_GROUPS)) is None:
        connection.send_error(msg["id"], "not_found", "No alarm system")
        return
    name = " ".join(msg["name"].split())[:RECIPIENT_GROUP_NAME_MAX].strip()
    service = recipient_service(name)
    if not name or not service:
        connection.send_error(msg["id"], "name_required", "A name is required")
        return
    if service in RECIPIENT_RESERVED or service in groups.own_services or hass.services.has_service("notify", service):
        connection.send_error(msg["id"], "name_taken", "A service with this name already exists")
        return
    settings = await async_get_settings(hass)
    items = [dict(g) for g in settings.recipient_groups]
    if len(items) >= MAX_RECIPIENT_GROUPS:
        connection.send_error(msg["id"], "too_many", "Too many groups")
        return
    members = _group_members(msg)
    if (error := _group_error(hass, groups, members)) is not None:
        connection.send_error(msg["id"], error, "A member is not possible")
        return
    group = {"id": secrets.token_hex(6), "name": name, "members": members}
    await settings.async_set_recipient_groups([*items, group])
    groups.async_sync()
    connection.send_result(msg["id"], {"id": group["id"], "service": f"notify.{service}"})


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/update_group",
        vol.Required("group_id"): vol.All(str, vol.Length(min=1, max=32)),
        vol.Required("members"): vol.All([vol.All(str, vol.Length(max=120))], vol.Length(max=MAX_GROUP_MEMBERS)),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_update_group(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Mitglieder einer Gruppe ändern; der Name (und damit der Dienst) bleibt. Dieselben Regeln wie beim Anlegen."""
    if (groups := hass.data.get(DATA_RECIPIENT_GROUPS)) is None:
        connection.send_error(msg["id"], "not_found", "No alarm system")
        return
    settings = await async_get_settings(hass)
    items = [dict(g) for g in settings.recipient_groups]
    index = next((i for i, g in enumerate(items) if g["id"] == msg["group_id"]), None)
    if index is None:
        connection.send_error(msg["id"], "not_found", "Unknown group")
        return
    members = _group_members(msg)
    if (error := _group_error(hass, groups, members, tuple(items[index]["members"]))) is not None:
        connection.send_error(msg["id"], error, "A member is not possible")
        return
    items[index]["members"] = members
    await settings.async_set_recipient_groups(items)
    groups.async_sync()
    if (delivery := hass.data.get(DATA_DELIVERY)) is not None:
        delivery.async_members_changed(f"notify.{recipient_service(items[index]['name'])}")  # ein entferntes Gerät nimmt Stand und Protokoll mit
    connection.send_result(msg["id"], {"ok": True})


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/remove_group",
        vol.Required("group_id"): vol.All(str, vol.Length(min=1, max=32)),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_remove_group(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Eine Gruppe entfernen: ihr Dienst verschwindet. Empfänger und Automationen, die ihn nennen, behalten den Verweis (das Panel zeigt ihn als nicht mehr da)."""
    if (groups := hass.data.get(DATA_RECIPIENT_GROUPS)) is None:
        connection.send_error(msg["id"], "not_found", "No alarm system")
        return
    settings = await async_get_settings(hass)
    items = [dict(g) for g in settings.recipient_groups]
    rest = [g for g in items if g["id"] != msg["group_id"]]
    if len(rest) == len(items):
        connection.send_error(msg["id"], "not_found", "Unknown group")
        return
    removed = next(g for g in items if g["id"] == msg["group_id"])
    await settings.async_set_recipient_groups(rest)
    if (delivery := hass.data.get(DATA_DELIVERY)) is not None:
        await delivery.async_forget(f"notify.{recipient_service(removed['name'])}")  # die Prüfung der Gruppe geht mit ihr
    groups.async_sync()
    connection.send_result(msg["id"], {"ok": True})


def _recipient_groups_payload(hass: HomeAssistant, settings: Any) -> dict[str, Any]:
    from .selftest import used_recipients  # noqa: PLC0415

    groups = hass.data.get(DATA_RECIPIENT_GROUPS)
    delivery = hass.data.get(DATA_DELIVERY)
    used = used_recipients(hass, settings.notify)
    own = []
    if groups is not None:
        for g in groups.groups:
            service = f"notify.{recipient_service(g['name'])}"
            own.append({"id": g["id"], "name": g["name"], "service": service, "members": g["members"], "registered": groups.is_registered(g["id"]), "used": service in used,
                        "delivery": delivery.status(service) if delivery is not None else None})
    ha = [{**g, "used": g["service"] in used, "delivery": delivery.status(g["service"]) if delivery is not None else None} for g in ha_groups(hass)]
    return {"own": own, "ha": ha, "max": MAX_RECIPIENT_GROUPS, "max_members": MAX_GROUP_MEMBERS, "name_max": RECIPIENT_GROUP_NAME_MAX}


# Empfangsprüfung (1.102.0): Einstellungen je Gruppe speichern, eine Prüfung jetzt starten oder abbrechen, das Protokoll abrufen. Nur Administratoren.
DELIVERY_CONFIG = vol.Schema(
    {
        vol.Required("enabled"): bool,
        vol.Required("rhythm"): vol.In(DELIVERY_RHYTHMS),
        vol.Required("weekday"): vol.All(int, vol.Range(min=0, max=6)),
        vol.Required("time"): vol.All(str, vol.Match(r"^([01]\d|2[0-3]):[0-5]\d\Z")),
        vol.Required("stages"): vol.All([vol.In((1, 2, 3))], vol.Length(min=1, max=3)),
        vol.Required("fail_after"): {vol.Required("value"): vol.All(int, vol.Range(min=1, max=525600)), vol.Required("unit"): vol.In(tuple(DELIVERY_FAIL_UNITS))},
        vol.Optional("every"): {vol.Required("value"): vol.All(int, vol.Range(min=1, max=525600)), vol.Required("unit"): vol.In(tuple(DELIVERY_FAIL_UNITS))},
        # Erneut versuchen (Wunsch des Nutzers 2026-11-29): Schalter und Anzahl; der Abstand ist immer automatisch
        vol.Required("repeat"): {vol.Required("enabled"): bool, vol.Required("count"): vol.All(int, vol.Range(min=1, max=DELIVERY_REPEAT_MAX))},
        # Expertenmodus (1.108.0): eigene Wartezeiten nach Stufe 1, 2 und 3 (nach der letzten gewählten bis zum Neustart)
        vol.Optional("expert"): bool,
        vol.Optional("wait_after"): {
            vol.Optional(key): {vol.Required("value"): vol.All(int, vol.Range(min=1, max=525600)), vol.Required("unit"): vol.In(tuple(DELIVERY_FAIL_UNITS))} for key in ("1", "2", "3")
        },
        # Expertenmodus (2.14.0 Stufe 1, 2.15.0 Stufe 2): eine leise Stufe während ihrer Wartezeit erneut senden, im Abstand von 1 Stunde bis 365 Tagen
        **{
            vol.Optional(key): {
                vol.Required("enabled"): bool,
                vol.Required("every"): {vol.Required("value"): vol.All(int, vol.Range(min=1, max=525600)), vol.Required("unit"): vol.In(tuple(DELIVERY_FAIL_UNITS))},
            }
            for key in ("again", "again2")
        },
    },
    extra=vol.PREVENT_EXTRA,
)


def _delivery(hass: HomeAssistant, connection, msg: dict[str, Any]) -> Any:
    check = hass.data.get(DATA_DELIVERY)
    if check is None:
        connection.send_error(msg["id"], "not_found", "The delivery check is not running")
        return None
    if msg["service"] not in check.known_groups():
        connection.send_error(msg["id"], "unknown_group", "Unknown group")
        return None
    return check


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/save_delivery", vol.Required("service"): vol.All(str, vol.Length(min=8, max=80)), vol.Required("config"): DELIVERY_CONFIG})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save_delivery(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Die Einstellungen der Prüfung einer Gruppe speichern (auch einer Gruppe von Home Assistant). Beim Einschalten beginnt der Zeitplan jetzt."""
    if (check := _delivery(hass, connection, msg)) is None:
        return
    seconds = msg["config"]["fail_after"]["value"] * DELIVERY_FAIL_UNITS[msg["config"]["fail_after"]["unit"]]
    if not DELIVERY_FAIL_MIN <= seconds <= DELIVERY_FAIL_MAX:
        connection.send_error(msg["id"], "invalid_delivery", "The limit must be between 1 minute and 365 days")
        return
    every = msg["config"].get("every")
    if every is not None and not DELIVERY_EVERY_MIN <= every["value"] * DELIVERY_FAIL_UNITS[every["unit"]] <= DELIVERY_EVERY_MAX:
        connection.send_error(msg["id"], "invalid_delivery", "The interval must be between 1 minute and 365 days")
        return
    for wait in msg["config"].get("wait_after", {}).values():
        if not DELIVERY_WAIT_MIN <= wait["value"] * DELIVERY_FAIL_UNITS[wait["unit"]] <= DELIVERY_FAIL_MAX:
            connection.send_error(msg["id"], "invalid_delivery", "A wait must be between 1 minute and 365 days")
            return
    for key in ("again", "again2"):
        again = msg["config"].get(key)
        if again is not None and again["enabled"] and not DELIVERY_AGAIN_MIN <= again["every"]["value"] * DELIVERY_FAIL_UNITS[again["every"]["unit"]] <= DELIVERY_FAIL_MAX:
            connection.send_error(msg["id"], "invalid_delivery", "The repeat of a stage must be between 1 hour and 365 days")
            return
    if (problem := expert_problem(valid_delivery_config(msg["config"]))) is not None:
        connection.send_error(msg["id"], "invalid_delivery", f"The waits do not fit the limit ({problem})")
        return
    cfg = await check.async_set_config(msg["service"], msg["config"])
    connection.send_result(msg["id"], {"config": cfg, "status": check.status(msg["service"])})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/test_delivery", vol.Required("service"): vol.All(str, vol.Length(min=8, max=80)), vol.Optional("member"): vol.All(str, vol.Length(min=8, max=120))})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_test_delivery(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Eine Prüfung jetzt starten (Testknopf): für die ganze Gruppe oder ein Gerät. Nur bei eingeschalteter Prüfung; läuft im Hintergrund und hält nichts auf."""
    if (check := _delivery(hass, connection, msg)) is None:
        return
    if (member := msg.get("member")) is not None and member not in check.known_groups()[msg["service"]]["members"]:
        connection.send_error(msg["id"], "unknown_member", "Unknown device")
        return
    if (reason := check.async_run(msg["service"], member)) is not None:
        connection.send_error(msg["id"], reason, "The check cannot start")
        return
    connection.send_result(msg["id"], {"status": check.status(msg["service"])})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/stop_delivery", vol.Required("service"): vol.All(str, vol.Length(min=8, max=80))})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_stop_delivery(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Die laufende Prüfung einer Gruppe abbrechen (Stopp am Testknopf): keine weitere Stufe, der Stand der Geräte bleibt wie vorher."""
    if (check := _delivery(hass, connection, msg)) is None:
        return
    check.async_stop_run(msg["service"])
    connection.send_result(msg["id"], {"ok": True})


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/delivery_history",
        vol.Required("service"): vol.All(str, vol.Length(min=8, max=80)),
        vol.Optional("member"): vol.All(str, vol.Length(min=8, max=120)),
        vol.Required("hours"): vol.In(HEALTHLOG_RANGES),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_delivery_history(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Das Protokoll der Prüfungen einer Gruppe oder eines Geräts im Zeitraum (nur auf Anfrage, nie in `data`)."""
    if (check := _delivery(hass, connection, msg)) is None:
        return
    connection.send_result(msg["id"], {**check.log.history(msg["service"], msg.get("member"), msg["hours"], time.time()), "status": check.status(msg["service"]), "hours": msg["hours"]})


def _custom_listing(hass: HomeAssistant) -> list[dict[str, Any]]:
    registry = hass.data.get(DATA_CUSTOM_SOUNDS)
    return registry.listing() if registry is not None else []


def _plans_payload(hass: HomeAssistant, known: dict[str, int] | None = None, tag: str | None = None) -> dict[str, Any]:
    registry = hass.data.get(DATA_PLANS)
    return registry.payload(known, tag) if registry is not None else {"systems": {}, "areas": [], "images": {}, "limits": {}}


def _plan_view_entry(hass: HomeAssistant, connection, entity_id: str) -> ConfigEntry | None:
    """
    Die Anlage hinter der Entität einer Dashboard-Karte "Plan", wenn dieser Aufrufer ihren Plan sehen darf; sonst None. Administratoren immer, ein
    anderer angemeldeter Benutzer nur mit eingeschaltetem Schalter der Anlage (nur `True`). Die Karte kennt nur die Entität: ein Benutzer ohne
    Administratorrechte sieht die Kennungen der Anlagen nicht.
    """
    reg = er.async_get(hass).async_get(entity_id)
    if reg is None or reg.domain != "alarm_control_panel" or not reg.config_entry_id:
        return None
    entry = hass.config_entries.async_get_entry(reg.config_entry_id)
    if entry is None or entry.state is not ConfigEntryState.LOADED or entry.domain != DOMAIN:
        return None
    if not connection.user.is_admin and entry.options.get(CONF_PLAN_CARD) is not True:
        return None
    return entry


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/plan_view", vol.Required("entity_id"): vol.All(str, vol.Length(max=255))})
@websocket_api.async_response
async def ws_plan_view(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Der Plan einer Anlage für die Dashboard-Karte "Plan" (1.151.0, Wunsch und Entscheide des Nutzers 2026-12-05). **Der einzige Befehl ohne
    `require_admin`:** Administratoren bekommen den Plan immer, jeder andere angemeldete Benutzer nur, wenn die Anlage ihn freigegeben hat
    (`CONF_PLAN_CARD`, Standard aus). In jedem anderen Fall (Schalter aus, unbekannte oder fremde Entität, Anlage nicht geladen) dieselbe Antwort
    "not_found": sie verrät nie, ob es die Anlage gibt.

    Die Antwort trägt nur, was die Karte zum Zeichnen braucht: Name und Akzentfarbe der Anlage (nur der Schlüssel), die Stockwerke ihres Plans mit
    den Massen der Bilder, je Sensor auf dem Plan Name, Geräteklasse, Einheit und Batterie-Entität, dazu die Schwelle "Batterie schwach". Nie
    Optionen, Codes, Regeln der Überwachung, Empfänger oder andere Anlagen. Zustände liest die Karte aus `hass.states`. Der Befehl liest nur.
    """
    entry = _plan_view_entry(hass, connection, msg["entity_id"])
    if entry is None:
        connection.send_error(msg["id"], "not_found", "Unknown alarm system")
        return
    registry = hass.data.get(DATA_PLANS)
    view = registry.view(entry.entry_id) if registry is not None else {"tag": "", "rev": 0, "floors": [], "images": {}}
    ctl = entry.runtime_data.controller
    # Nur Sensoren, die zur Anlage gehören und auf ihrem Plan vorkommen; ein platzierter Sensor, den die Anlage nicht mehr kennt, steht wie im Panel
    # als "nicht mehr vorhanden" da (ohne Angaben)
    own = {e for mode in ctl.modes for e in ctl.zone(mode)} | set(ctl.sensor_overrides) | set(entry.options.get(CONF_SENSORS) or []) | set(entry.options.get(CONF_MONITOR_SENSORS) or []) | ctl.locks()
    placed = {mark["e"] for floor in view["floors"] for mark in floor["marks"]} | {e for floor in view["floors"] for room in floor["rooms"] for e in room["sensors"]}
    info = await _sensor_info(hass, own & placed, candidates=False) if own & placed else {}
    settings = await async_get_settings(hass)
    accent = entry.options.get(CONF_ACCENT, "ha")
    connection.send_result(msg["id"], {
        "name": entry.title,
        "accent": accent if accent in ACCENTS else "ha",
        # Für alle Benutzer freigegeben? (die Karte sagt es einem Administrator, wenn nicht)
        "shared": entry.options.get(CONF_PLAN_CARD) is True,
        **view,
        "sensors": {
            entity_id: {"name": item["name"], "device_class": item["device_class"], "unit": item["unit"], "battery": item["battery"], **({"missing": True} if item.get("missing") else {})}
            for entity_id, item in info.items() if entity_id in placed
        },
        "battery_threshold": settings.notify["battery_threshold"],
        "battery_levels": _battery_levels(hass, info),
    })


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/save_plans", vol.Required("entry_id"): str, vol.Required("floors"): list, vol.Required("base_rev"): vol.All(int, vol.Range(min=0))})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save_plans(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Den Plan einer Anlage speichern (1.112.0, seit 1.137.0 je Anlage): der ganze Entwurf auf einmal, vom Server vollständig geprüft. `base_rev` ist die Revision, auf der der
    Entwurf beruht; hat ein anderes Gerät inzwischen gespeichert, antwortet der Server mit "rev_conflict" und ändert nichts. Der Plan ist nur Anzeige:
    nie hängen Auslösung, Quittieren oder Meldungen an ihm.
    """
    if (entry := _entry(hass, connection, msg)) is None:
        return
    registry = hass.data.get(DATA_PLANS)
    if registry is None:
        connection.send_error(msg["id"], "unavailable", "The floor plan is not available")
        return
    try:
        result = await registry.async_save(entry.entry_id, msg["floors"], msg["base_rev"])
    except plans.PlanError as err:
        connection.send_error(msg["id"], err.code, err.path or "Invalid floor plan")
        return
    # Anzeigenamen (1.126.0): der Name einer Marke gilt für den Sensor im ganzen Panel. Zusatz: ein Fehler darin lässt den gespeicherten Plan stehen
    try:
        await display_names.async_from_plan(hass, entry.entry_id)
        result = registry.payload()
    except Exception:  # noqa: BLE001
        _LOGGER.exception("Taking over the display names of the floor plan failed")
    connection.send_result(msg["id"], {"plans": result})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/rename_sound", vol.Required("sound_id"): str, vol.Required("name"): vol.All(str, vol.Length(max=200))})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_rename_sound(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Einen eigenen Ton umbenennen. Die Schritte verweisen auf die Kennung: nichts muss angepasst werden."""
    registry = hass.data.get(DATA_CUSTOM_SOUNDS)
    if registry is None:
        connection.send_error(msg["id"], "not_found", "No custom sounds")
        return
    try:
        await registry.async_rename(msg["sound_id"], msg["name"])
    except custom_sounds.SoundError as err:
        connection.send_error(msg["id"], err.code, "Cannot rename the sound")
        return
    connection.send_result(msg["id"], {"sounds": registry.listing()})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/delete_sound", vol.Required("sound_id"): str})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_delete_sound(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Einen eigenen Ton löschen (das Panel fragt vorher und nennt die Schritte, die ihn nutzen). Ein Schritt, der ihn noch nennt, spielt danach den
    Standardton seiner Art: ein Alarm klingt weiter.
    """
    registry = hass.data.get(DATA_CUSTOM_SOUNDS)
    if registry is None:
        connection.send_error(msg["id"], "not_found", "No custom sounds")
        return
    try:
        await registry.async_delete(msg["sound_id"])
    except custom_sounds.SoundError as err:
        connection.send_error(msg["id"], err.code, "Unknown sound")
        return
    connection.send_result(msg["id"], {"sounds": registry.listing()})


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/remove_code", vol.Required("entry_id"): str, vol.Required("code_id"): str}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_remove_code(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Persönlichen Code entfernen. Ist danach kein Code mehr da, entfällt auch "Code zum Scharfschalten"."""
    if (entry := _entry(hass, connection, msg)) is None:
        return
    # Wartet auf ein laufendes Hinzufügen oder Bearbeiten (1.63.0): sonst schriebe dieses die Liste mit dem entfernten Code zurück
    async with _codes_lock(hass, entry.entry_id):
        codes = entry.options.get(CONF_CODES) or []
        # Ein beschädigter Eintrag (kein Wörterbuch) bleibt, wie er ist (Review 2026-12-14: bis dahin brach das Entfernen mit einem Fehler ab)
        rest = [c for c in codes if not (isinstance(c, dict) and c.get("id") == msg["code_id"])]
        if len(rest) == len(codes):
            connection.send_error(msg["id"], "not_found", "Unknown code")
            return
        options = dict(entry.options)
        options[CONF_CODES] = rest
        if not any(isinstance(c, dict) and c.get("hash") and c.get("salt") for c in rest):
            # Ohne Code kann "Code zum Scharfschalten" nicht gelten (seit 1.90.0 gibt es keinen Hauptcode mehr, der bliebe)
            options[CONF_CODE_ARM_REQUIRED] = False
            options[CONF_CODE_ACK_REQUIRED] = False
        changed = hass.config_entries.async_update_entry(entry, options=options)
    # "reload": lädt die Anlage neu? Home Assistant lädt nur neu, wenn sich die Optionen wirklich geändert haben. Ohne diese Angabe
    # wartete das Panel mit der Ladeanzeige 25 Sekunden auf eine neue Kennung, die nie kam.
    connection.send_result(msg["id"], {"ok": True, "reload": bool(changed)})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/save_monitors", vol.Required("entry_id"): str, vol.Required("monitors"): MONITORS})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save_monitors(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Regeln der Überwachung einer Anlage (laden die Anlage neu wie alle Optionen; eine laufende Regel meldet sich danach nicht noch einmal)."""
    if (entry := _entry(hass, connection, msg)) is None:
        return
    try:
        known = entry.options.get(CONF_MONITORS)
        monitors = check_margin(check_no_siren(check_monitors(hass, msg["monitors"]), known), known)
    except vol.Invalid as err:
        connection.send_error(msg["id"], "invalid_monitors", str(err))
        return
    changed = hass.config_entries.async_update_entry(entry, options={**entry.options, CONF_MONITORS: monitors})
    connection.send_result(msg["id"], {"ok": True, "reload": bool(changed)})


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/test_monitor_step",
        vol.Required("entry_id"): str,
        # "out": Regel ausgelöst, "ok": wieder in Ordnung (bestimmt den Standardtext der Meldung)
        vol.Required("kind"): vol.In(("out", "ok")),
        vol.Required("step"): vol.All(MONITOR_STEP, no_siren_step),
        vol.Optional("rule_id"): vol.All(str, vol.Length(max=64)),
        vol.Optional("rule_name"): vol.All(str, vol.Length(max=100)),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_test_monitor_step(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Einen Schritt einer Regel der Überwachung einmal ausführen (auch ungespeichert); nie Alarm, nie Sirene."""
    if (entry := _entry(hass, connection, msg)) is None:
        return
    engine = entry.runtime_data.monitor
    if engine is None:
        connection.send_error(msg["id"], "not_found", "Monitoring is not running")
        return
    try:
        done = await engine.async_test_step(msg["step"], msg["kind"], msg.get("rule_id", ""), msg.get("rule_name", ""))
    except Exception as err:  # noqa: BLE001 - ein Fehler des Geräts ist die Antwort des Tests, kein Fehler der Integration
        # Nur ein Schlüssel, nie der Text der Ausnahme (WS-10): eine Meldung eines Dienstes kann eine URL des Nutzers enthalten
        connection.send_error(msg["id"], "failed", error_key(err))
        return
    if not done:
        connection.send_error(msg["id"], "nothing_to_test", "This step has nothing to test")
        return
    connection.send_result(msg["id"], {"ok": True})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/monitor_entities"})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_monitor_entities(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Was eine Regel der Überwachung beobachten kann: Messwerte (Temperatur, Luftfeuchtigkeit, CO2 ...: Sensoren mit Zahl) und Geräte mit Zuständen
    (Tür, Schalter ...). Mit Name, Bereich, Geräteklasse, Einheit und aktuellem Wert; nie Entitäten von Alarmageddon selbst.
    """
    ent_reg = er.async_get(hass)
    dev_reg = dr.async_get(hass)
    area_reg = ar.async_get(hass)
    out: list[dict[str, Any]] = []
    for state in hass.states.async_all():
        domain = state.entity_id.split(".")[0]
        numeric = domain in MONITOR_NUMERIC_DOMAINS
        if not numeric and domain not in LEAF_STATES:
            continue
        unit = state.attributes.get("unit_of_measurement")
        if numeric and not unit and number(state) is None:
            continue  # Text, Zeitpunkt oder Ähnliches: kein Messwert
        reg = ent_reg.async_get(state.entity_id)
        if reg is not None and (reg.platform == DOMAIN or reg.disabled_by or reg.hidden_by):
            continue
        area_id = reg.area_id if reg else None
        if reg and not area_id and reg.device_id and (device := dev_reg.async_get(reg.device_id)):
            area_id = device.area_id
        area = area_reg.async_get_area(area_id) if area_id else None
        out.append({
            "entity_id": state.entity_id,
            "name": notify_name(hass, state.entity_id),
            "kind": "value" if numeric else "state",
            "area": area.name if area else "",
            "device_class": str(state.attributes.get("device_class") or ""),
            "unit": str(unit or ""),
            "states": [] if numeric else list(LEAF_STATES[domain]),
            "state": state.state,
        })
    out.sort(key=lambda e: (e["name"].lower(), e["entity_id"]))
    connection.send_result(msg["id"], {"entities": out})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/routine_entities"})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_routine_entities(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Geräte, die eine Routine auslösen können (Schloss, Schalter, Tür, Person ...), mit Name, Bereich und ihren Zuständen. Nie Entitäten von
    Alarmageddon selbst: eine Routine löst keine andere aus. Das Panel zeigt den Namen des Geräts; die Entitäts-ID dient nur der Suche.
    """
    ent_reg = er.async_get(hass)
    dev_reg = dr.async_get(hass)
    area_reg = ar.async_get(hass)
    out: list[dict[str, Any]] = []
    for state in hass.states.async_all():
        domain = state.entity_id.split(".")[0]
        if domain not in LEAF_STATES and domain != "event":
            continue
        reg = ent_reg.async_get(state.entity_id)
        if reg is not None and (reg.platform == DOMAIN or reg.disabled_by or reg.hidden_by):
            continue
        area_id = reg.area_id if reg else None
        if reg and not area_id and reg.device_id and (device := dev_reg.async_get(reg.device_id)):
            area_id = device.area_id
        area = area_reg.async_get_area(area_id) if area_id else None
        out.append({
            "entity_id": state.entity_id,
            "name": notify_name(hass, state.entity_id),
            "domain": domain,
            "area": area.name if area else "",
            "device_class": str(state.attributes.get("device_class") or ""),
            "states": [str(t) for t in (state.attributes.get("event_types") or [])] if domain == "event" else list(LEAF_STATES[domain]),
            "state": "" if domain == "event" else state.state,
        })
    out.sort(key=lambda e: (e["name"].lower(), e["entity_id"]))
    connection.send_result(msg["id"], {"entities": out})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/battery_forecast"})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_battery_forecast(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Tage bis "Batterie schwach" je Batteriesensor der gewählten Sensoren, seit 1.66.0 gleich gerechnet wie die Sensoransicht bei "1 Jahr"
    (Langzeitstatistik, `sensor_history.async_battery_forecasts`). Eigener Befehl, weil die Abfrage dauern kann: die Liste erscheint sofort,
    die Prognose kommt nach.
    """
    # Dieselben Sensoren wie die Liste (1.66.0): bis 1.65.0 nur die der Zonen und "immer aktiv", die Messwerte der Überwachung und Sensoren nur
    # in der Liste bekamen nie eine Prognose (Meldung des Nutzers 2026-11-19: "–" bei den Fühlern im Kühlschrank)
    sensors, _monitoring = _chosen_sensors(hass)
    batteries = sorted(set(battery_of(hass, sensors).values()))
    settings = await async_get_settings(hass)
    result = await async_battery_forecasts(hass, batteries, settings.notify["battery_threshold"])
    connection.send_result(msg["id"], {"forecast": result})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/export"})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_export(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Sicherung aller Einstellungen ohne Codes; das Panel speichert sie als Datei."""
    entries = backup.loaded_entries(hass)
    version = entries[0].runtime_data.version if entries else None
    connection.send_result(msg["id"], await backup.async_export(hass, version))


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/import",
        vol.Required("data"): dict,
        vol.Optional("dry_run", default=False): bool,
        # Ziel je Anlage der Sicherung (1.33.0): eine bestehende Anlage (ihre Kennung), "new" (neu anlegen, mit "name") oder "skip";
        # ohne Angabe gilt wie bisher der gleiche Name
        vol.Optional("mapping"): [{vol.Required("index"): int, vol.Required("target"): str, vol.Optional("name", default=""): vol.All(str, vol.Length(max=60))}],
        vol.Optional("restore_settings", default=True): bool,
        # Protokoll und Alarme des Backups dazunehmen (1.121.0), ebenso seinen Verlauf (Statistik, Empfang, Protokoll der HealthCheck-Dienste); ein Backup ohne sie ändert nichts
        vol.Optional("restore_log", default=True): bool,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_import(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Sicherung einlesen. Mit dry_run nur prüfen und zeigen, welche Anlagen gefunden werden."""
    await _restore_flow(hass, connection, msg, msg["data"])


async def _restore_flow(hass: HomeAssistant, connection, msg: dict[str, Any], raw: Any, on_done: Any = None) -> None:
    """Gemeinsamer Weg von "import", "restore_backup": prüfen, Vorschau oder wiederherstellen. `on_done` läuft nach dem Wiederherstellen."""
    try:
        # Ab hier bis zum ersten Schritt des Wiederherstellens ohne weiteres `await`: geprüft und ausgeführt wird derselbe Stand
        data = await backup.async_validate(hass, raw)
    except vol.Invalid as err:
        connection.send_error(msg["id"], str(err.msg), "Invalid backup")
        return
    if msg["dry_run"]:
        connection.send_result(msg["id"], backup.plan(hass, data))
        return
    try:
        result = await backup.async_restore(hass, data, msg.get("mapping"), msg["restore_settings"], msg["restore_log"])
    except backup.RestoreError as err:
        connection.send_error(msg["id"], err.code, "Invalid choice of alarm systems")
        return
    if on_done is not None:
        on_done()
    connection.send_result(msg["id"], result)


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/restore_backup",
        # Entweder ein Backup in der Integration (Kennung) oder eine hochgeladene Datei (Kennung des Uploads), nie beides
        vol.Exclusive("backup_id", "source"): str,
        vol.Exclusive("upload_id", "source"): str,
        vol.Optional("dry_run", default=False): bool,
        vol.Optional("mapping"): [{vol.Required("index"): int, vol.Required("target"): str, vol.Optional("name", default=""): vol.All(str, vol.Length(max=60))}],
        vol.Optional("restore_settings", default=True): bool,
        # Protokoll und Alarme des Backups dazunehmen (1.121.0), ebenso seinen Verlauf (Statistik, Empfang, Protokoll der HealthCheck-Dienste); ein Backup ohne sie ändert nichts
        vol.Optional("restore_log", default=True): bool,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_restore_backup(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Wiederherstellen ohne den Inhalt durch den Browser zu schicken (1.113.0): der Server nimmt ihn aus seiner eigenen Ablage
    oder aus einem fertigen Upload. Prüfung und Wiederherstellen sind dieselben wie bei "import".
    """
    if ("backup_id" in msg) == ("upload_id" in msg):
        connection.send_error(msg["id"], "invalid_format", "Give either backup_id or upload_id")
        return
    upload_id = msg.get("upload_id")
    if upload_id is not None:
        try:
            raw = backup_upload.get_data(hass, connection.user.id, upload_id)
        except backup_upload.UploadError as err:
            connection.send_error(msg["id"], err.code, "Upload not available")
            return
        await _restore_flow(hass, connection, msg, raw, lambda: backup_upload.discard(hass, upload_id))
        return
    raw = await backup.async_get_backup(hass, msg["backup_id"])
    if raw is None:
        connection.send_error(msg["id"], "not_found", "Unknown backup")
        return
    await _restore_flow(hass, connection, msg, raw)


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/backup_upload_start", vol.Required("size"): vol.All(int, vol.Range(min=1))})
@websocket_api.require_admin
@callback
def ws_backup_upload_start(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    try:
        upload_id = backup_upload.start(hass, connection.user.id, msg["size"])
    except backup_upload.UploadError as err:
        connection.send_error(msg["id"], err.code, "Upload refused")
        return
    connection.send_result(msg["id"], {"upload_id": upload_id, "chunk_max": BACKUP_UPLOAD_CHUNK_MAX})


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/backup_upload_chunk",
        vol.Required("upload_id"): str,
        vol.Required("index"): vol.All(int, vol.Range(min=0)),
        vol.Required("data"): str,
    }
)
@websocket_api.require_admin
@callback
def ws_backup_upload_chunk(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    try:
        received = backup_upload.add_chunk(hass, connection.user.id, msg["upload_id"], msg["index"], msg["data"])
    except backup_upload.UploadError as err:
        connection.send_error(msg["id"], err.code, "Upload refused")
        return
    connection.send_result(msg["id"], {"received": received})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/backup_upload_finish", vol.Required("upload_id"): str})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_backup_upload_finish(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    try:
        await backup_upload.async_finish(hass, connection.user.id, msg["upload_id"])
    except backup_upload.UploadError as err:
        connection.send_error(msg["id"], err.code, "Upload refused")
        return
    connection.send_result(msg["id"], {})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/backup_upload_cancel", vol.Required("upload_id"): str})
@websocket_api.require_admin
@callback
def ws_backup_upload_cancel(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    try:
        backup_upload.cancel(hass, connection.user.id, msg["upload_id"])
    except backup_upload.UploadError as err:
        connection.send_error(msg["id"], err.code, "Upload not available")
        return
    connection.send_result(msg["id"], {})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/backups"})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_backups(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Die in der Integration abgelegten Sicherungen (ohne Inhalt), neueste zuerst."""
    connection.send_result(msg["id"], {"backups": await backup.async_list_backups(hass), "max": MAX_BACKUPS, "max_auto": (await async_get_settings(hass)).auto_backup["keep"]})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/backup_create", vol.Optional("name", default=""): vol.All(str, vol.Length(max=60))})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_backup_create(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Legt die aktuelle Konfiguration (ohne Codes) in der Integration ab; es bleiben höchstens MAX_BACKUPS."""
    entries = backup.loaded_entries(hass)
    version = entries[0].runtime_data.version if entries else None
    created = await backup.async_create_backup(hass, version, msg["name"])
    connection.send_result(msg["id"], {"created": created, "backups": await backup.async_list_backups(hass), "max": MAX_BACKUPS, "max_auto": (await async_get_settings(hass)).auto_backup["keep"]})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/backup_get", vol.Required("backup_id"): str})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_backup_get(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Inhalt einer Sicherung: zum Herunterladen (wiederhergestellt wird über "restore_backup")."""
    data = await backup.async_get_backup(hass, msg["backup_id"])
    if data is None:
        connection.send_error(msg["id"], "not_found", "Unknown backup")
        return
    connection.send_result(msg["id"], data)


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/backup_delete", vol.Required("backup_id"): str})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_backup_delete(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    if not await backup.async_delete_backup(hass, msg["backup_id"]):
        connection.send_error(msg["id"], "not_found", "Unknown backup")
        return
    connection.send_result(msg["id"], {"backups": await backup.async_list_backups(hass), "max": MAX_BACKUPS, "max_auto": (await async_get_settings(hass)).auto_backup["keep"]})


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/sensor_history",
        vol.Required("entity_id"): vol.All(str, vol.Match(r"^(?:(?:binary_)?sensor|lock)\.[a-z0-9_]+\Z")),
        vol.Optional("kind", default="state"): vol.In(("state", "battery", "signal", "value")),
        vol.Optional("hours", default=24): vol.In((*STATE_HOURS, *BATTERY_HOURS)),
        vol.Optional("entry_id"): str,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_sensor_history(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Sensoransicht (1.9.0): Verlauf eines überwachten Sensors. `kind` "state" liefert Stundenwerte, Ereignisse und den Zustand
    der Anlage, "battery" und "signal" die Werte des Batterie- bzw. Empfangssensors desselben Geräts.

    Nur Sensoren, die eine geladene Anlage überwacht: der Befehl ist kein allgemeiner Zugang zum Verlauf von Home Assistant.
    """
    entity_id = msg["entity_id"]
    kind, hours = msg["kind"], msg["hours"]
    measure = entity_id.startswith("sensor.")
    # Ein Binärsensor hat Verlauf ("state"), Batterie und Empfang; ein Messwert (1.54.0) Werteverlauf ("value"), Batterie und Empfang. Messwerte
    # nur, wenn eine geladene Anlage sie in der Überwachung führt (bei eingeschalteter Überwachung); nie ein beliebiger Sensor.
    # Batterie und Empfang gibt es für beide (bis 1.59.0 lehnte die Prüfung sie für jeden Messwert ab: die Reiter "Batterie" und "Empfang"
    # eines Temperatursensors zeigten nur "Der Verlauf konnte nicht geladen werden")
    if (kind == "value" and not measure) or (kind == "state" and measure):
        connection.send_error(msg["id"], "invalid_format", "Kind does not fit the sensor")
        return
    entries = [e for e in hass.config_entries.async_entries(DOMAIN)
               if e.state is ConfigEntryState.LOADED
               and entity_id in (e.runtime_data.controller.monitor_sensors() if measure else e.runtime_data.controller.all_sensors())]
    if entity_id.startswith("lock."):
        # Ein Schloss (1.149.0): nur, wenn eine geladene Anlage es führt; nie der Verlauf eines beliebigen Schlosses
        entries = [e for e in hass.config_entries.async_entries(DOMAIN) if e.state is ConfigEntryState.LOADED and entity_id in e.runtime_data.controller.locks()]
    if not entries:
        connection.send_error(msg["id"], "not_found", "Sensor is not monitored")
        return
    if hours not in (BATTERY_HOURS if kind == "battery" else STATE_HOURS):
        connection.send_error(msg["id"], "invalid_format", "Period does not fit the kind")
        return
    if kind == "value":
        result = await async_measure_history(hass, entries, entity_id, hours)
    elif kind == "state":
        # Zustand der Anlage ("scharf in …") aus der gewählten Anlage, sonst aus der ersten, die den Sensor überwacht
        entry = next((e for e in entries if e.entry_id == msg.get("entry_id")), entries[0])
        rt = entry.runtime_data
        known = (await async_get_settings(hass)).last_changes.get(entity_id)
        result = await async_state_history(hass, await async_get_stats(hass), entity_id, hours, rt.events.events, list(rt.recorder.recordings) if rt.recorder else [],
                                           known)
        result["entry_id"] = entry.entry_id
    else:
        reg = er.async_get(hass).async_get(entity_id)
        batteries, signals = device_sensors(hass, [reg.device_id] if reg and reg.device_id else [])
        numeric = (batteries if kind == "battery" else signals).get(reg.device_id) if reg and reg.device_id else None
        result = None
        if kind == "signal" and reg and reg.device_id:
            # ZHA und Bluetooth: die eigene Aufzeichnung (der Recorder kennt den Wert nicht). Hat sie noch nichts, gilt der Sensor des Geräts.
            device = dr.async_get(hass).async_get(reg.device_id)
            log = hass.data.get(DATA_RECEPTION)
            if log is not None and reception.live_signal(hass, device) is not None:
                result = reception.history_response(hass, log, reg.device_id, hours, numeric)
                if not result["points"] and numeric is not None:
                    result = None
        if result is None:
            if numeric is None:
                connection.send_error(msg["id"], "not_found", "No such sensor on this device")
                return
            settings = await async_get_settings(hass)
            result = await async_numeric_history(hass, numeric, kind, hours, settings.notify["battery_threshold"])
    connection.send_result(msg["id"], result)


# Teile des Protokolls je Anlage, die das Panel einzeln nachlädt (1.141.0)
LOG_PARTS = ("events", "recordings", "incidents")


def _log_part_revs(entry: ConfigEntry) -> dict[str, str]:
    """
    Stand je Teil einer Anlage: Kennung des Laufs (die Zähler beginnen nach dem Neuladen wieder bei 0) und der Zähler des Teils. Ein laufender
    Alarm zählt nur "recordings" hoch, ein laufender Vorfall nur "incidents": die übrigen Teile bleiben beim Panel liegen.
    """
    rt = entry.runtime_data
    run = rt.controller.instance
    return {
        "events": f"{run}:{rt.events.rev}",
        "recordings": f"{run}:{rt.recorder.rev if rt.recorder else 0}",
        "incidents": f"{run}:{rt.incidents.rev if rt.incidents else 0}",
    }


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/log", vol.Optional("rev"): str, vol.Optional("parts"): {str: {vol.In(LOG_PARTS): str}}, vol.Optional("done"): {str: str}})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_log(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """
    Protokoll: alle Ereignisse und die aufgezeichneten Alarme (Zeitachse) je Anlage, getrennt von "data".

    Das Panel fragt bei offenem Reiter alle 5 Sekunden. Mit `rev` (der Stand aus der letzten Antwort) kommt nur
    `{"unchanged": true}` zurück, solange nichts dazukam: sonst gingen jedes Mal alle Ereignisse und Alarme eines Jahres
    je Anlage über die Leitung.

    `parts` (1.141.0, Code-Review): der Stand je Anlage und Teil, den das Panel schon hat. Ein Teil mit demselben Stand fehlt in der Antwort, das
    Panel behält seinen. Bis 1.140.x ging bei jeder Änderung alles aller Anlagen hinaus, während eines Alarms (jeder Eintrag zählt) und eines
    Vorfalls (jeder Messwert zählt) also alle 5 Sekunden bis zu 5000 Ereignisse je Anlage. Ohne `parts` (ein Panel von vorher, das noch offen ist)
    kommt wie bisher alles.

    `done` (2.40.0, Review PERF-09): der Stand der abgeschlossenen Aufzeichnungen je Anlage. Hat sich nur der laufende Alarm geändert, steht er allein in
    `running`, sonst wie bisher alle in `recordings`: vorher schickte jeder Eintrag eines Alarms alle Aufzeichnungen der Anlage noch einmal, bei
    offenem Protokoll jede Sekunde. Eigenes Feld und kein vierter Teil in `parts`: ein Panel von vorher schickt `parts` so zurück, wie es sie bekam, und
    bekäme sonst einen Teil, den es nicht kennt. Das Panel nennt `done` nur, wenn die letzte Antwort es genannt hat (Server von vorher lehnen es ab).
    """
    loaded = [e for e in hass.config_entries.async_entries(DOMAIN) if e.state is ConfigEntryState.LOADED]
    # Stand aller Anlagen: Kennung des Laufs (ändert sich beim Neuladen) und die Zähler von Ereignissen und Aufzeichnungen
    rev = "|".join(
        f"{e.entry_id}:{e.runtime_data.controller.instance}:{e.runtime_data.events.rev}:{e.runtime_data.recorder.rev if e.runtime_data.recorder else 0}:{e.runtime_data.incidents.rev if e.runtime_data.incidents else 0}:{e.title}"
        for e in sorted(loaded, key=lambda e: e.entry_id)
    )
    if msg.get("rev") == rev:
        connection.send_result(msg["id"], {"unchanged": True, "rev": rev})
        return
    known = msg.get("parts") or {}
    known_done = msg.get("done") or {}
    systems = []
    for entry in loaded:
        rt = entry.runtime_data
        revs = _log_part_revs(entry)
        done = f"{rt.controller.instance}:{rt.recorder.rev_done if rt.recorder else 0}"
        have = known.get(entry.entry_id) or {}
        item: dict[str, Any] = {
            "entry_id": entry.entry_id,
            "title": entry.title,
            "recording": bool(rt.recorder and rt.recorder.current),
            "parts": revs,
            "done": done,
        }
        # Nur was sich seit dem Stand des Panels geändert hat; eine Anlage, die das Panel noch nicht kennt, bekommt alles
        if have.get("events") != revs["events"]:
            item["events"] = rt.events.events
        if have.get("recordings") != revs["recordings"]:
            running = rt.recorder.public_running() if rt.recorder and known_done.get(entry.entry_id) == done else None
            if running is not None:
                item["running"] = running
            else:
                item["recordings"] = rt.recorder.public() if rt.recorder else []
        if have.get("incidents") != revs["incidents"]:
            item["incidents"] = rt.incidents.public() if rt.incidents else []
        systems.append(item)
    systems.sort(key=lambda s: s["title"].lower())
    connection.send_result(msg["id"], {"systems": systems, "rev": rev})

