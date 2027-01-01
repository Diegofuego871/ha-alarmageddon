"""
Zustandsautomat einer Alarmanlage.

Getrennt von der Entität, damit Panel, Aktionen (workflow.py), Überwachung,
Routinen und Meldungen denselben Zustand lesen und steuern. Die Entität zeigt
nur an, was der Automat sagt.

Grundsatz: Eine Alarmanlage muss im Zweifel alarmieren, nicht schweigen.
Darum wird nach einem Neustart eine abgelaufene Eingangsverzögerung zum
Alarm und nicht zu "scharf".
"""

from __future__ import annotations

import asyncio
import time
from uuid import uuid4

from collections.abc import Callable
from datetime import datetime, timedelta
from functools import partial
import logging
import re
from typing import Any

from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import STATE_OFF, STATE_ON, STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import CALLBACK_TYPE, Event, EventStateChangedData, HomeAssistant, callback
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers.event import async_call_later, async_track_point_in_utc_time, async_track_state_change_event
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .code import match_code
from .devices import display_name
from .last_change import is_real_change, lock_state
from .const import (
    ALARM_AGAIN_THROTTLE,
    ARM_FAILED_EXTRA,
    ARM_FAILED_EXTRA_WINDOW,
    ARM_FAILED_THROTTLE,
    ARM_ON_CLOSE_SETTLE,
    CODE_LOCKOUT_STEPS,
    DATA_SENSOR_HANDOVER,
    OPT_REACHABLE,
    RETURN_CONFIRM,
    SENSOR_HANDOVER_MAX_AGE,
    CONF_WORKFLOWS,
    WORKFLOW_ALWAYS,
    CONF_CONFIRM_WINDOW,
    DEFAULT_CONFIRM_WINDOW,
    OPT_CONFIRM,
    CONF_PER_MODE_SENSORS,
    SCOPE_ALWAYS,
    CONF_SENSOR_MODES,
    CONF_SENSOR_OPTIONS,
    CONF_SENSORS,
    DEFAULT_PRESETS,
    MAX_DELAY,
    OPT_ALWAYS,
    OPT_ALWAYS_OFF,
    OPT_ENTRY,
    OPT_ENTRY_DELAY,
    OPT_ARM_ON_CLOSE,
    OPT_OFFLINE_ALARM,
    OPT_REPORT_ONLY,
    REPORT_THROTTLE,
    OPT_OPEN_OK,
    CODE_MAX_ATTEMPTS,
    CONF_CODE_ACK_REQUIRED,
    CONF_CODE_MODE_REQUIRED,
    CONF_CODE_ARM_REQUIRED,
    CONF_CODES,
    CONF_ENTRY_DELAY,
    CONF_ENTRY_SENSORS,
    CONF_EXIT_DELAY_PREFIX,
    MODE_ENABLED_DEFAULT,
    MODE_ENABLED_KEY,
    CONF_ALWAYS_ENABLED,
    CONF_MONITOR_ENABLED,
    CONF_LOCKS,
    CONF_MONITOR_SENSORS,
    LOCK_RE,
    MAX_LOCKS,
    CONF_NIGHT_ENABLED,
    CONF_ZONE_PREFIX,
    DEFAULT_ENTRY_DELAY,
    DEFAULT_EXIT_DELAY,
    DATA_STATE_STORES,
    DOMAIN,
    STATE_STORE_KEY,
    MODE_AWAY,
    MODE_HOME,
    MODE_NIGHT,
    MODES,
)
from .schemas import active_steps

_LOGGER = logging.getLogger(__name__)
_LOCK = re.compile(LOCK_RE)

ARMED_STATE = {
    MODE_HOME: AlarmControlPanelState.ARMED_HOME,
    MODE_AWAY: AlarmControlPanelState.ARMED_AWAY,
    MODE_NIGHT: AlarmControlPanelState.ARMED_NIGHT,
}
STATE_MODE = {state: mode for mode, state in ARMED_STATE.items()}

# Zustände, in denen Sensoren überwacht werden
WATCHING = {*ARMED_STATE.values(), AlarmControlPanelState.PENDING}
GONE = {STATE_UNAVAILABLE, STATE_UNKNOWN}


def _as_time(value: Any) -> datetime | None:
    """
    Gespeicherte Zeit lesen, ohne je zu scheitern: kein Text, kein Datum oder ein Datum ohne Zeitzone (dann UTC) darf die Wiederherstellung
    nicht abbrechen. Eine Anlage, deren gespeicherter Stand beschädigt ist, muss trotzdem laden (Sicherheitsregel: im Zweifel alarmieren).
    """
    if isinstance(value, datetime):
        parsed: datetime | None = value
    elif isinstance(value, str) and value:
        try:
            parsed = dt_util.parse_datetime(value)
        except (ValueError, TypeError):
            parsed = None
    else:
        parsed = None
    if parsed is not None and parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=dt_util.UTC)
    return parsed


def _as_text(value: Any) -> str | None:
    return value if isinstance(value, str) and value else None


def state_store(hass: HomeAssistant, entry_id: str) -> Store[dict[str, Any]]:
    """
    Eine Ablage des Zustands je Anlage für die ganze Laufzeit von Home Assistant (1.87.0). Beim Neuladen (jedes Speichern im Panel) liest
    die neue Instanz so aus derselben Ablage, die einen eben noch ausstehenden Schreibvorgang der alten kennt (Store liefert dann diesen
    Stand). Mit je einer eigenen Ablage las die neue Instanz die Datei, bevor die alte geschrieben hatte: eine eben ausgelöste Sperre nach
    falschen Codes war nach dem Neuladen vergessen.
    """
    stores: dict[str, Store[dict[str, Any]]] = hass.data.setdefault(DATA_STATE_STORES, {})
    if (store := stores.get(entry_id)) is None:
        # Mit fsync (1.87.0, Code-Review N3): genau diese Ablage soll einen Stromausfall überstehen; selten geschrieben (nur bei Wechseln)
        store = stores[entry_id] = Store(hass, 1, f"{STATE_STORE_KEY}.{entry_id}", atomic_writes=True)
    return store


def _error(key: str, **placeholders: str) -> ServiceValidationError:
    return ServiceValidationError(
        translation_domain=DOMAIN, translation_key=key, translation_placeholders=placeholders or None
    )


class AlarmController:
    """Zustand, Zeitgeber und Sensorüberwachung einer Anlage."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry, settings: Any = None) -> None:
        self.hass = hass
        self.entry = entry
        # Kennung dieses Laufs: ändert sich beim Neuladen der Anlage; das Panel erkennt daran, dass das Neuladen fertig ist
        self.instance = uuid4().hex
        # Globale Einstellungen (Voreinstellungen je Sensorart); ohne sie gelten die Grundeinstellungen
        self.settings = settings
        # Stundenwerte je Sensor für die Sensoransicht (sensor_history.SensorStats), von __init__ gesetzt
        self.stats: Any = None
        self.state: AlarmControlPanelState = AlarmControlPanelState.DISARMED
        # Modus, der scharf ist oder scharf wird. Bleibt bei Verzögerung und Alarm erhalten,
        # damit die Anlage nach dem Alarm in denselben Modus zurückkehrt.
        self.mode: str | None = None
        self.deadline: datetime | None = None
        self.bypassed: set[str] = set()
        self.triggered_by: str | None = None
        # Seit wann und von wem die Anlage scharf ist (1.11.0): die Kachel zeigt es während eines Alarms neben "Alarm seit …",
        # sonst sähe es aus, als hätte derjenige den Alarm ausgelöst, der scharf geschaltet hat
        self.armed_at: datetime | None = None
        # Seit wann die Anlage in ihrem Zustand ist; steht im gespeicherten Stand, weil `last_changed` von HA bei jedem Neustart zurückspringt
        self.state_since: datetime | None = None
        self.armed_by: str | None = None
        self._restoring = False
        # Diese Instanz ist entladen (1.141.0, Code-Review H1): die Anlage lädt neu, eine neue Instanz übernimmt Zustand und gemeinsame Ablage
        # (state_store). Ein Befehl, der noch auf die Code-Prüfung wartete, darf hier nichts mehr ändern und nichts schreiben: er überschriebe
        # sonst den Stand der neuen Instanz, und nach dem nächsten Neustart gälte der alte.
        self._stopped = False
        # Zeitgeber, den das Wiederherstellen vormerkt (1.141.0, Code-Review H2): erst async_listeners_ready stellt ihn, wenn Protokoll,
        # Aufzeichnung und Meldungen zuhören (Frist, Ziel)
        self._resume_timer: tuple[datetime, Callable[[Any], None]] | None = None
        # Scharf geworden, bevor die Aktionen zuhörten (1.141.1, Code-Review C): eine während des Neustarts abgelaufene Ausgangsverzögerung endet in
        # async_listeners_ready, vor dem Start der Aktionen. Ihr Start holt nur einen Alarm nach, die Aktionen beim Scharfschalten holt __init__ nach
        # (take_armed_before_actions). Jeder spätere Wechsel des Zustands löscht die Marke: dann hat der Zuhörer der Aktionen ihn selbst gesehen.
        self._armed_before_actions: str | None = None
        # Zustände der Sensoren beim Entladen der vorigen Instanz (_take_handover), ausgewertet in async_finish_restore (_replay_handover)
        self._handover_states: dict[str, Any] = {}
        # Welche Abläufe der Alarmaktionen der laufende Alarm startet (siehe _flows_for und alarm_plan): der Modus, "always"
        # ("Immer aktiv") oder beide. Leer ohne Alarm.
        self.alarm_flows: list[str] = []
        self.changed_by: str | None = None
        self._listeners: list[Callable[[], None]] = []
        # Ereignisse ohne Zustandswechsel (Sensor ausgefallen) für Protokoll und später Meldungen
        self._event_listeners: list[Callable[[str, dict[str, Any]], None]] = []
        # Nur für die Alarm-Aufzeichnung (Aktionsschritte, gesendete Meldungen): nicht ins Ereignisprotokoll
        self._record_listeners: list[Callable[[str, dict[str, Any]], None]] = []
        # Ursprüngliches Ende der Ausgangsverzögerung, falls "scharf, sobald geschlossen" sie verkürzt hat
        self._arming_deadline: datetime | None = None
        self._unsub_timer: CALLBACK_TYPE | None = None
        self._unsub_sensors: CALLBACK_TYPE | None = None
        self._unsub_locks: CALLBACK_TYPE | None = None
        self._failed_codes = 0
        self._locked_until: datetime | None = None
        # Eine Code-Prüfung nach der anderen (1.58.0): die Prüfung rechnet im Hintergrund. Liefen mehrere zugleich, sähe jede den Zähler
        # der Fehlversuche von vor ihrem Start, und gleichzeitig abgeschickte Versuche umgingen die Sperre nach CODE_MAX_ATTEMPTS.
        self._code_lock = asyncio.Lock()
        # Eigene Ablage des Zustands (1.58.0, siehe _save_state): Home Assistant schreibt den Zustand von Entitäten nur alle 15 Minuten
        # und beim sauberen Beenden; nach einem Absturz oder Stromausfall käme sonst ein bis zu 15 Minuten alter Zustand zurück.
        # Eine Ablage je Anlage über das Neuladen hinweg (state_store)
        self._state_store: Store[dict[str, Any]] = state_store(hass, entry.entry_id)
        # Sensoren mit "braucht Bestätigung", die angesprochen haben, und wann (Zwei-Sensor-Bestätigung)
        self._unconfirmed: dict[str, datetime] = {}
        # Wann ein Sensor mit "Stiller Alarm" zuletzt gemeldet hat (höchstens eine Meldung pro Minute)
        self._last_report: dict[str, datetime] = {}
        # Eigene Werte der Sensoren, gemerkt je Stand der Optionen (siehe sensor_overrides)
        self._overrides: dict[str, dict[str, bool]] = {}
        self._overrides_for: Any = None
        # Gedächtnis je Sensor (1.87.0, Code-Review H1): letzter gültiger Zustand (on/off) und Sensoren, die zu waren und ausfielen, während die
        # Anlage sie überwachte ("zone": scharf in ihrem Modus, "always": immer aktiv). Kommt ein solcher offen zurück, zählt das als Öffnen.
        self._last_valid: dict[str, str] = {}
        self._gone: dict[str, str] = {}
        self._return_checks: dict[str, CALLBACK_TYPE] = {}
        # Sensoren der Zone, die während der Ausgangsverzögerung ausfielen (1.89.0, Entscheid des Nutzers 2026-11-25): sie zählen, als wäre die
        # Anlage schon scharf gewesen, und werden gemeldet, sobald sie scharf ist (_offline_after_arming); ebenso Ausfälle während eines Alarms (LOG-07)
        self._arming_gone: set[str] = set()
        # Sensoren, deren Ausfall im scharfen Zustand gemeldet wurde ("sensor_offline"), mit dem Beginn des Ausfalls (2.17.0, Wunsch des Nutzers
        # 2026-12-14): kommt einer zurück, steht "wieder erreichbar" mit der Dauer im Protokoll (_note_back). Nur Anzeige, nie ein Alarm.
        self._offline_since: dict[str, datetime] = {}
        # Der laufende Alarm begann in der Ausgangsverzögerung (1.141.0, Code-Review N2): endet er (Quittieren, Ende der Alarmzeit), wird die
        # Anlage zum ersten Mal scharf; was die Ausgangsverzögerung hinterliess (ausgefallen, offen), wird dann gemeldet wie am Ende der Verzögerung
        self._alarm_in_arming = False
        # Weiterer Sensor im Zustand "Alarm" (1.87.0, Code-Review H2): wann je Sensor zuletzt gemeldet
        self._last_again: dict[str, datetime] = {}
        # "Scharfschalten nicht möglich": wann zuletzt gemeldet, je Modus, offenen und nicht erreichbaren Sensoren (_arm_failed)
        self._arm_failed_at: dict[tuple[str, frozenset[str], frozenset[str]], datetime] = {}
        # Wann trotz Drossel gemeldet (höchstens ARM_FAILED_EXTRA), und ob seit der letzten Meldung scharf geschaltet wurde
        self._arm_failed_extra: list[datetime] = []
        self._armed_since_failed = False
        # Sperren nach falschen Codes seit dem letzten richtigen (1.87.0, Code-Review M2): bestimmt die Dauer der nächsten Sperre
        self._lockouts = 0

    # ----- Einstellungen (immer frisch aus den Optionen) -----

    @property
    def options(self) -> dict[str, Any]:
        return self.entry.options

    @property
    def always_enabled(self) -> bool:
        """"Immer aktiv" insgesamt an (Standard). Aus: kein Sensor ist immer aktiv, die Werte und Aktionen dazu bleiben gespeichert."""
        return bool(self.options.get(CONF_ALWAYS_ENABLED, True))

    @property
    def monitor_enabled(self) -> bool:
        """"Überwachung" insgesamt an (Standard aus). Aus: keine Regel läuft, die Regeln bleiben gespeichert."""
        return bool(self.options.get(CONF_MONITOR_ENABLED, False))

    def monitor_sensors(self) -> set[str]:
        """Messwert-Sensoren der Überwachung (nur bei eingeschalteter Überwachung): für die Wartung, nie für den Alarm."""
        if not self.monitor_enabled:
            return set()
        return {e for e in self.options.get(CONF_MONITOR_SENSORS) or [] if isinstance(e, str)}

    def locks(self) -> set[str]:
        """
        Schlösser dieser Anlage (1.149.0): reine Anzeige (Übersicht, Plan, Wartung). Nie in einer Zone und nie in all_sensors(): der Automat hört
        nie auf sie. Jede Kennung wird hier noch einmal geprüft: was kein Schloss ist, zählt nie, auch wenn es in den Optionen stünde.
        """
        value = self.options.get(CONF_LOCKS)
        if not isinstance(value, (list, tuple)):
            return set()
        return {e for e in value if isinstance(e, str) and _LOCK.match(e)}

    @property
    def night_enabled(self) -> bool:
        return bool(self.options.get(CONF_NIGHT_ENABLED, False))

    def mode_enabled(self, mode: str) -> bool:
        return bool(self.options.get(MODE_ENABLED_KEY[mode], MODE_ENABLED_DEFAULT[mode]))

    @property
    def modes(self) -> tuple[str, ...]:
        modes = tuple(m for m in MODES if self.mode_enabled(m))
        # Das Panel verlangt mindestens einen Modus; falls doch keiner gesetzt ist, bleibt "Abwesend"
        return modes or (MODE_AWAY,)

    def zone(self, mode: str) -> list[str]:
        if mode not in self.modes:
            return []
        return list(self.options.get(f"{CONF_ZONE_PREFIX}{mode}", []))

    def exit_delay(self, mode: str) -> int:
        return int(self.options.get(f"{CONF_EXIT_DELAY_PREFIX}{mode}", DEFAULT_EXIT_DELAY[mode]))

    def mode_value(self, field: str, scope: str | None, default: Any) -> Any:
        """Wert einer Einstellung für einen Modus ("always" ohne Modus): eigener Wert, sonst der alte gemeinsame, sonst Grundeinstellung."""
        if scope is not None and (own := self.options.get(f"{field}_{scope}")) is not None:
            return own
        return self.options.get(field, default)

    def entry_delay_for(self, mode: str | None) -> int:
        return int(self.mode_value(CONF_ENTRY_DELAY, mode, DEFAULT_ENTRY_DELAY))

    def confirm_window_for(self, mode: str | None) -> int:
        return int(self.mode_value(CONF_CONFIRM_WINDOW, mode, DEFAULT_CONFIRM_WINDOW))

    @property
    def entry_delay(self) -> int:
        """Eingangsverzögerung des Modus, in dem die Anlage gerade scharf ist (oder wird)."""
        return self.entry_delay_for(self.mode)

    def longest_entry_delay(self, mode: str) -> int:
        """
        Längste Eingangsverzögerung, die in diesem Modus laufen kann: die der Eingangssensoren seiner Zone (eigener Wert des
        Sensors oder der des Modus). 0: in diesem Modus läuft nie eine Eingangsverzögerung, die Aktionen dazu kämen nie zum Zug.
        """
        return max((self.sensor_entry_delay(entity, mode) for entity in self.zone(mode) if self.is_entry_sensor(entity, mode)), default=0)

    def delay_left(self) -> float | None:
        """Restzeit der Verzögerung, die gerade läuft (Ausgang oder Eingang), in Sekunden; sonst None."""
        if self.state not in (AlarmControlPanelState.ARMING, AlarmControlPanelState.PENDING) or self.deadline is None:
            return None
        return max(0.0, (self.deadline - dt_util.utcnow()).total_seconds())

    def sensor_entry_delay(self, entity_id: str, mode: str | None) -> int:
        """
        Eingangsverzögerung eines Sensors in Sekunden: bei Einstellungen je Modus der eigene Wert für diesen Modus, dann der eigene
        Wert des Sensors, sonst der Wert der Anlage für den Modus. Ungültige Werte (beschädigte Ablage) gelten als nicht gesetzt.
        """
        candidates = []
        if self.options.get(CONF_PER_MODE_SENSORS) and mode is not None:
            per_scope = (self.options.get(CONF_SENSOR_MODES) or {}).get(mode)
            own = per_scope.get(entity_id) if isinstance(per_scope, dict) else None
            candidates.append(own.get(OPT_ENTRY_DELAY) if isinstance(own, dict) else None)
        candidates.append(self.sensor_overrides.get(entity_id, {}).get(OPT_ENTRY_DELAY))
        for value in candidates:
            if isinstance(value, int) and not isinstance(value, bool) and 0 <= value <= MAX_DELAY:
                return value
        return self.entry_delay_for(mode)

    @property
    def entry_sensors(self) -> set[str]:
        return set(self.options.get(CONF_ENTRY_SENSORS, []))

    def is_entry_sensor(self, entity_id: str, mode: str | None) -> bool:
        """
        Löst der Sensor in diesem Modus erst nach der Eingangsverzögerung aus? Bei Einstellungen je Modus zählt zuerst der eigene Wert für diesen
        Modus (2.47.1), sonst der Wert für alle Modi. Ein ungültiger Wert (beschädigte Ablage) gilt als nicht gesetzt.
        """
        if self.options.get(CONF_PER_MODE_SENSORS) and mode is not None:
            per_scope = (self.options.get(CONF_SENSOR_MODES) or {}).get(mode)
            own = per_scope.get(entity_id) if isinstance(per_scope, dict) else None
            value = own.get(OPT_ENTRY) if isinstance(own, dict) else None
            if isinstance(value, bool):
                return value
        return entity_id in self.entry_sensors

    @property
    def confirm_window(self) -> int:
        return self.confirm_window_for(self.mode)

    @property
    def codes(self) -> list[dict[str, Any]]:
        # Nur vollständige Einträge (Hash und Salz): ein beschädigter Eintrag darf die Code-Prüfung nicht stören
        return [c for c in self.options.get(CONF_CODES, []) or [] if isinstance(c, dict) and c.get("hash") and c.get("salt")]

    @property
    def has_code(self) -> bool:
        # Seit 1.90.0 gibt es nur noch Codes pro Person: ein Hauptcode früherer Versionen (bis 1.89.x) ist beim Laden einer geworden (__init__._migrate_main_code)
        return bool(self.codes)

    async def async_code_name(self, code: dict[str, Any]) -> str | None:
        """
        Name der Person eines Codes (1.100.0, Wunsch des Nutzers 2026-11-29): ist der Code mit einem Benutzer von Home Assistant verknüpft, gilt immer
        dessen aktueller Name, auch nach einer Umbenennung dort ("geändert von", Protokoll, Meldungen). Der gespeicherte Name ist nur der Rückfall
        (Code ohne Benutzer, Benutzer in Home Assistant gelöscht oder ohne Namen). Nie ein Fehler: ein Name darf nichts aufhalten.
        """
        stored = code.get("name")
        if not (user_id := code.get("user_id")):
            return stored
        try:
            user = await self.hass.auth.async_get_user(user_id)
        except Exception:  # noqa: BLE001 - der Name ist nur Anzeige
            return stored
        return (user.name if user and user.name else None) or stored

    def _candidates(self) -> list[tuple[tuple[str, str], dict[str, Any]]]:
        return [((c["hash"], c["salt"]), c) for c in self.codes]

    @property
    def code_arm_required(self) -> bool:
        return self.has_code and bool(self.options.get(CONF_CODE_ARM_REQUIRED, False))

    @property
    def code_ack_required(self) -> bool:
        """Quittieren verlangt den Code (1.34.0): nur mit einem Code, vom Administrator eingeschaltet."""
        return self.has_code and bool(self.options.get(CONF_CODE_ACK_REQUIRED, False))

    @property
    def code_mode_required(self) -> bool:
        """
        Moduswechsel einer scharfen (oder scharf werdenden) Anlage verlangt den Code (1.87.0, einstellbar seit 1.88.0). Standard an; nur der
        gespeicherte Wert False schaltet es ab (ein fehlender oder beschädigter Wert lässt den Schutz an). Nur mit einem Code.
        """
        return self.has_code and self.options.get(CONF_CODE_MODE_REQUIRED, True) is not False

    # ----- Optionen pro Sensor -----

    @property
    def sensor_overrides(self) -> dict[str, dict[str, bool]]:
        # Nur Wörterbücher: ein beschädigter Eintrag darf die Anlage nicht am Laden hindern.
        # Gemerkt je Stand der Optionen (Home Assistant ersetzt das Objekt bei jeder Änderung): option() fragt bei jedem
        # Sensorereignis für jeden Sensor, ohne Merker entstünde das Wörterbuch jedes Mal neu
        options = self.options
        if self._overrides_for is not options:
            self._overrides = {e: o for e, o in (options.get(CONF_SENSOR_OPTIONS) or {}).items() if isinstance(o, dict)}
            self._overrides_for = options
        return self._overrides

    def preset(self, entity_id: str) -> list[str]:
        from .settings import sensor_type  # noqa: PLC0415 - vermeidet Kreisimport beim Laden

        presets = self.settings.presets if self.settings else DEFAULT_PRESETS
        return presets.get(sensor_type(self.hass, entity_id), [])

    def own_option(self, entity_id: str, key: str, mode: str | None = None) -> bool | None:
        """
        Eigener Wert einer Sensor-Option oder None: bei eingeschalteten Einstellungen je Modus der eigene Wert für diesen Modus,
        dann der eigene Wert des Sensors (für alle Modi). Ohne Modus (deaktiviert) gelten die Werte für alle Modi.
        """
        if self.options.get(CONF_PER_MODE_SENSORS):
            # Der Reiter "Immer aktiv" (Bereich SCOPE_ALWAYS) gilt, wenn die Anlage deaktiviert ist, und immer für die Option "Immer aktiv"
            # selbst: sie hängt nie an einem Modus (ein Rauchmelder lässt sich nicht in einem Modus abschalten)
            scope = SCOPE_ALWAYS if (mode is None or key == OPT_ALWAYS) else mode
            per_scope = (self.options.get(CONF_SENSOR_MODES) or {}).get(scope)
            own = per_scope.get(entity_id) if isinstance(per_scope, dict) else None
            own_mode = own.get(key) if isinstance(own, dict) else None
            if own_mode is not None:
                return bool(own_mode)
        own = self.sensor_overrides.get(entity_id, {}).get(key)
        return None if own is None else bool(own)

    def option(self, entity_id: str, key: str, mode: str | None = None) -> bool:
        """Wirksamer Wert einer Sensor-Option: der eigene Wert (siehe own_option), sonst die Voreinstellung der Sensorart."""
        own = self.own_option(entity_id, key, mode)
        return own if own is not None else key in self.preset(entity_id)

    def only_mode(self, entity_id: str, mode: str | None) -> bool:
        """
        Schalter "Scharf: nur der Modus zählt" (OPT_ALWAYS_OFF) für einen Sensor, der "Immer aktiv" ist und zugleich in der Zone
        des Modus steht. An (Standard seit 1.7.0): ist die Anlage in diesem Modus scharf, gelten für den Sensor nur die
        Einstellungen und Aktionen des Modus. Aus: "Immer aktiv" gilt zusätzlich (löst sofort aus, beide Abläufe laufen).
        In Modi, deren Zone den Sensor nicht enthält, hat der Schalter keine Wirkung: dort gilt "Immer aktiv".
        """
        if mode is None or entity_id not in self.zone(mode):
            return False
        own = self.own_option(entity_id, OPT_ALWAYS_OFF, mode)
        return True if own is None else own

    def always_ignored(self, entity_id: str) -> bool:
        """
        "Immer aktiv" gilt für diesen Sensor gerade nicht: die Anlage ist in einem Modus scharf, der ihn enthält, und nur der Modus zählt.
        Nie in der Ausgangsverzögerung (1.141.0, Code-Review H3): dort ist `mode` schon gesetzt, die Zone aber noch nicht überwacht. Bis 1.140.x
        löste ein Rauchmelder mit "Immer aktiv" in der Zone während der Ausgangsverzögerung darum gar nicht aus.
        """
        if self.state == AlarmControlPanelState.ARMING:
            return False
        return self.only_mode(entity_id, self.mode)

    def _flows_for(self, entity_id: str | None, by_always: bool) -> list[str]:
        """
        Abläufe der Alarmaktionen für einen Alarm durch diesen Sensor (für jeden Nutzer nachvollziehbar, so steht es im Blatt):
        - Anlage deaktiviert: "Immer aktiv".
        - Scharf, ausgelöst über die Regel des Modus: der Modus.
        - Scharf, ausgelöst über "Immer aktiv": steht der Sensor nicht in der Zone des Modus, "Immer aktiv"; steht er darin
          (dann ist "nur der Modus zählt" ausgeschaltet), beide: der Modus und "Immer aktiv".
        """
        mode = self.mode
        if mode is None:
            return [WORKFLOW_ALWAYS]
        # Ausgangsverzögerung (1.141.0, Entscheid des Nutzers): die Anlage ist noch nicht scharf, es laufen wie bei deaktivierter Anlage nur die
        # Aktionen von "Immer aktiv", nie die des kommenden Modus
        if by_always and self.state == AlarmControlPanelState.ARMING:
            return [WORKFLOW_ALWAYS]
        if not by_always:
            return [mode]
        return [mode, WORKFLOW_ALWAYS] if entity_id is not None and entity_id in self.zone(mode) else [WORKFLOW_ALWAYS]

    def alarm_plan(self) -> list[str]:
        """
        Die Abläufe, die für den laufenden Alarm wirklich laufen (erster = Hauptablauf, er bestimmt auch die Alarmmeldung):
        die gewünschten aus alarm_flows, ohne leere und ohne doppelte (ohne "Einstellungen pro Modus" ist es derselbe Ablauf).
        Hat "Immer aktiv" keinen eigenen Ablauf, läuft bei scharfer Anlage der Ablauf des Modus (im Zweifel alarmieren).
        """
        flows = {trigger: active_steps(steps) for trigger, steps in (self.options.get(CONF_WORKFLOWS) or {}).items()}  # deaktivierte Schritte zählen nicht
        wanted = [f for f in self.alarm_flows if isinstance(f, str)] or [self.mode or WORKFLOW_ALWAYS]
        plan: list[str] = []
        for flow in wanted:
            steps = flows.get(flow) or []
            if steps and all(steps != (flows.get(other) or []) for other in plan):
                plan.append(flow)
        if not plan and self.mode and flows.get(self.mode):
            plan = [self.mode]
        return plan or wanted[:1]

    def always_sensors(self) -> set[str]:
        """
        Immer aktiv sind alle Sensoren der Anlage, bei denen die Option wirkt: die einer Zone, die in der Liste der Konfiguration
        stehen und alle mit eigenen Werten. Der Wert kommt wie überall aus dem eigenen Wert oder der Voreinstellung der Sensorart,
        auch ein Rauchmelder ohne eigene Einstellung und ohne Zone ist also immer aktiv (bis 1.4.0 fehlte er dann). Die Option hängt
        an keinem Modus: mit Einstellungen je Modus steht ihr Wert immer im Bereich "Immer aktiv" (SCOPE_ALWAYS).
        """
        if not self.always_enabled:
            return set()
        known = {e for m in self.modes for e in self.zone(m)} | set(self.options.get(CONF_SENSORS) or []) | set(self.sensor_overrides)
        if self.options.get(CONF_PER_MODE_SENSORS):
            known |= {e for per in (self.options.get(CONF_SENSOR_MODES) or {}).values() if isinstance(per, dict) for e in per}
        return {e for e in known if isinstance(e, str) and self.option(e, OPT_ALWAYS)}

    def is_always(self, entity_id: str) -> bool:
        """
        Ist dieser Sensor immer aktiv? Dasselbe wie `entity_id in always_sensors()` für jeden Sensor, auf den die Anlage hört (Zonen, Liste,
        eigene Werte), aber ohne bei jedem Sensorereignis die Optionen aller Sensoren zu lesen.
        """
        return self.always_enabled and self.option(entity_id, OPT_ALWAYS, None)

    def all_sensors(self) -> set[str]:
        """Alle Sensoren, auf die gehört wird: die der Zonen und alle, die in irgendeinem Modus immer aktiv sein können."""
        return {entity for mode in self.modes for entity in self.zone(mode)} | self.always_sensors()

    def open_sensors(self, mode: str) -> list[str]:
        return [entity for entity in self.zone(mode) if (s := self.hass.states.get(entity)) and s.state == STATE_ON]

    def bypassable_sensors(self, mode: str) -> list[str]:
        """Offene Sensoren, die nicht offen sein dürfen ("darf offen sein" zählt nicht)."""
        return [e for e in self.open_sensors(mode) if not self.option(e, OPT_OPEN_OK, mode)]

    def blocking_sensors(self, mode: str) -> list[str]:
        """
        Offene Sensoren, die das Scharfschalten verhindern: alle, die nicht offen sein dürfen. Bis 1.91.x half dabei die Option "Umgehen"; sie ist
        seit 1.92.0 gestrichen (settings.fold_bypass), übergangen wird ein offener Sensor nur noch mit "Trotzdem scharf schalten" (force).
        """
        return self.bypassable_sensors(mode)

    def unreachable_sensors(self, mode: str) -> list[str]:
        """Sensoren der Zone, die nicht erreichbar sind (nicht verfügbar, unbekannt) oder fehlen (1.87.0)."""
        return [e for e in self.zone(mode) if (s := self.hass.states.get(e)) is None or s.state in GONE]

    def blocking_unreachable(self, mode: str) -> list[str]:
        """
        Nicht erreichbare Sensoren, die das Scharfschalten verhindern (1.87.0, Entscheid des Nutzers, Code-Review M4): "Muss beim Scharfschalten
        erreichbar sein". Das allein entscheidet (seit 1.89.0, Entscheid des Nutzers 2026-11-25): bis 1.88.0 liess auch "Umgehen" einen nicht
        erreichbaren Sensor durch, dasselbe wie "Muss erreichbar sein" aus, also doppelt und verwirrend; seit 1.92.0 gibt es "Umgehen" nicht mehr.
        Wer nicht erreichbar scharf geschaltet wurde, wird überwacht, sobald er sich meldet.
        """
        return [e for e in self.unreachable_sensors(mode) if self.option(e, OPT_REACHABLE, mode)]

    def ready(self, mode: str) -> bool:
        return not self.blocking_sensors(mode) and not self.blocking_unreachable(mode)

    @callback
    def add_event_listener(self, listener: Callable[[str, dict[str, Any]], None]) -> CALLBACK_TYPE:
        self._event_listeners.append(listener)
        return partial(self._event_listeners.remove, listener)

    @callback
    def add_record_listener(self, listener: Callable[[str, dict[str, Any]], None]) -> CALLBACK_TYPE:
        self._record_listeners.append(listener)
        return partial(self._record_listeners.remove, listener)

    @callback
    def _call_each(self, listeners: list[Callable[..., None]], *args: Any) -> None:
        """
        Jeden Zuhörer einzeln aufrufen. Scheitert einer (Protokoll, Aufzeichnung, Meldung, Entität), laufen die übrigen
        trotzdem: Die Alarmaktionen hängen als letzter Zuhörer an derselben Liste, und ein Fehler beim Mitschreiben darf nie
        verhindern, dass die Sirene schaltet (Sicherheitsregel: im Zweifel alarmieren).
        """
        for listener in list(listeners):
            try:
                listener(*args)
            except Exception:  # noqa: BLE001 - ein Zuhörer hält die anderen nie auf
                _LOGGER.exception("%s: a listener failed, the others still run", self.entry.title)

    @callback
    def record(self, kind: str, **data: Any) -> None:
        """Hinweis für die Zeitachse eines laufenden Alarms."""
        self._call_each(self._record_listeners, kind, data)

    @callback
    def emit(self, kind: str, **data: Any) -> None:
        """Ereignis ohne Zustandswechsel, auch von aussen (Zeitplan übersprungen)."""
        self._emit(kind, **data)

    @callback
    def _emit(self, kind: str, **data: Any) -> None:
        self._call_each(self._event_listeners, kind, data)

    # ----- Lebenszyklus -----

    @callback
    def async_start(self) -> None:
        sensors = sorted(self.all_sensors())
        for entity in sensors:
            if (state := self.hass.states.get(entity)) is not None and state.state in (STATE_ON, STATE_OFF):
                self._last_valid[entity] = state.state
        if sensors:
            self._unsub_sensors = async_track_state_change_event(self.hass, sensors, self._on_sensor)
        # Schlösser (1.149.0): nur mitschreiben für die Anzeige (Stundenwerte, "seit"), mit eigenem Zuhörer, der die Alarmlogik nie erreicht
        if locks := sorted(self.locks())[:MAX_LOCKS]:
            self._unsub_locks = async_track_state_change_event(self.hass, locks, self._on_lock)

    @callback
    def async_stop(self) -> None:
        self._stopped = True
        self._resume_timer = None
        if self._unsub_sensors:
            self._unsub_sensors()
            self._unsub_sensors = None
        if self._unsub_locks:
            self._unsub_locks()
            self._unsub_locks = None
        self._cancel_timer()
        for unsub in self._return_checks.values():
            unsub()
        self._return_checks.clear()
        self._hand_over_sensors()

    @callback
    def _hand_over_sensors(self) -> None:
        """
        Zustand der Sensoren für die nächste Instanz ablegen (1.87.0, Code-Review M1): beim Neuladen (jedes Speichern im Panel) hört kurz niemand
        zu; was sich in dieser Zeit ändert, übernimmt die neue Instanz in async_listeners_ready und wertet es in async_finish_restore aus. Nie ein
        Fehler.
        """
        try:
            states = {e: s.state for e in self.all_sensors() if (s := self.hass.states.get(e)) is not None}
            self.hass.data.setdefault(DATA_SENSOR_HANDOVER, {})[self.entry.entry_id] = {
                "at": time.monotonic(), "states": states, "last_valid": dict(self._last_valid), "gone": dict(self._gone),
                "arming_gone": sorted(self._arming_gone), "offline_since": {e: t.isoformat() for e, t in self._offline_since.items()}}
        except Exception:  # noqa: BLE001 - Zusatz: ohne Übergabe gilt das Verhalten bis 1.86.x
            _LOGGER.exception("%s: handing over the sensor states failed", self.entry.title)

    @callback
    def add_listener(self, listener: Callable[[], None]) -> CALLBACK_TYPE:
        self._listeners.append(listener)
        return partial(self._listeners.remove, listener)

    @callback
    def _notify(self) -> None:
        self._save_state()
        self._call_each(self._listeners)

    # ----- Eigene Ablage des Zustands (1.58.0) -----

    @callback
    def _save_state(self) -> None:
        """
        Zustand sofort in die eigene Ablage schreiben (bei jedem Wechsel und jeder Änderung einer Frist). Home Assistant sichert den Zustand
        von Entitäten nur alle 15 Minuten und beim sauberen Beenden: nach einem Absturz oder Stromausfall wäre eine eben scharf geschaltete
        Anlage sonst deaktiviert und ein laufender Alarm vergessen. Zusatz wie jedes Mitschreiben: ein Fehler hier hält nichts auf.
        """
        if self._restoring or self._stopped:
            return  # entladen (H1): die Ablage gehört jetzt der neuen Instanz
        try:
            self._state_store.async_delay_save(self._state_for_save, 0)
        except Exception:  # noqa: BLE001 - Sicherheitsregel: das Mitschreiben hält den Zustandswechsel nie auf
            _LOGGER.exception("%s: saving the state of the alarm system failed", self.entry.title)

    def _state_for_save(self) -> dict[str, Any]:
        return {"state": str(self.state), "data": self.restore_data(), "saved": dt_util.utcnow().isoformat()}

    async def async_load_state(self) -> tuple[str, dict[str, Any]] | None:
        """Der zuletzt selbst gespeicherte Zustand (Zustand, Daten) oder None. Nie ein Fehler: ohne lesbare Ablage gilt der Stand von Home Assistant."""
        try:
            stored = await self._state_store.async_load()
        except Exception:  # noqa: BLE001 - beschädigte Ablage: der Stand von Home Assistant gilt
            _LOGGER.exception("%s: the saved state of the alarm system cannot be read; using the state Home Assistant restored", self.entry.title)
            return None
        if not isinstance(stored, dict) or not isinstance(stored.get("state"), str) or not isinstance(stored.get("data"), dict):
            return None
        return stored["state"], stored["data"]

    @staticmethod
    def newer_state(own: tuple[str, dict[str, Any]] | None, last_state: str | None, data: dict[str, Any] | None) -> tuple[str | None, dict[str, Any] | None]:
        """
        Welcher Stand gilt beim Wiederherstellen: der eigene (sofort geschrieben) oder der von Home Assistant (alle 15 Minuten und beim Beenden)?
        Der eigene, ausser der von Home Assistant ist nachweislich neuer (spätere Zeit des Zustands): dann konnte die eigene Ablage zuletzt
        nicht schreiben.
        """
        if own is None:
            return last_state, data
        mine, theirs = _as_time(own[1].get("state_since")), _as_time((data or {}).get("state_since"))
        if last_state is not None and theirs is not None and (mine is None or theirs > mine):
            return last_state, data
        return own

    # ----- Zeitgeber -----

    @callback
    def _cancel_timer(self) -> None:
        # Ein vorgemerkter Zeitgeber des Wiederherstellens (H2) gilt wie ein laufender: Deaktivieren und jeder neue Zeitgeber heben ihn auf
        self._resume_timer = None
        if self._unsub_timer:
            self._unsub_timer()
            self._unsub_timer = None

    @callback
    def _schedule(self, when: datetime, action: Callable[[Any], None]) -> None:
        # Ziel ist eine @callback-Methode, keine lambda: sonst liefe sie als Executor-Job im Thread (LEARNINGS).
        self._cancel_timer()
        if self._stopped:
            return  # entladen (H1): kein Zeitgeber, der nach dem Neuladen noch den Zustand der alten Instanz ändert
        self.deadline = when
        self._unsub_timer = async_track_point_in_utc_time(self.hass, action, when)

    # ----- Übergänge -----

    @callback
    def _set(self, state: AlarmControlPanelState) -> None:
        if state != self.state:
            _LOGGER.debug("%s: %s -> %s", self.entry.title, self.state, state)
            self._armed_before_actions = None
            # Beim Wiederherstellen gilt die gespeicherte Zeit (siehe async_restore)
            if not self._restoring:
                self.state_since = dt_util.utcnow()
        self.state = state
        self._notify()

    @callback
    def _timer_spent(self, fired_at: Any) -> None:
        """
        Der Zeitgeber, der den Übergang auslöst, ist erledigt. Ruft ihn der Zeitgeber selbst (er übergibt die Zeit), ist er
        verbraucht; ruft ihn ein anderer Anlass direkt (Sensor, Panik, "Immer aktiv" mitten in der Verzögerung), läuft der Zeitgeber der
        Verzögerung noch und muss abgebrochen werden: sonst schlüge er später noch einmal zu (nach dem Deaktivieren wieder Alarm,
        am Ende der Ausgangsverzögerung "scharf" mitten im Alarm).
        """
        if fired_at is None:
            self._cancel_timer()
        else:
            self._unsub_timer = None

    @callback
    def _go_armed(self, _now: Any = None) -> None:
        # Erstes Scharfwerden nach der Ausgangsverzögerung: an ihrem Ende oder nach einem Alarm, der in ihr begann (N2)
        from_arming = self.state == AlarmControlPanelState.ARMING or (self.state == AlarmControlPanelState.TRIGGERED and self._alarm_in_arming)
        self._alarm_in_arming = False
        self._timer_spent(_now)
        self.deadline = None
        self._arming_deadline = None
        self.triggered_by = None
        if self.mode is None:
            # Alarm von Hand aus "deaktiviert" ausgelöst: danach wieder deaktiviert
            self._set(AlarmControlPanelState.DISARMED)
            return
        # Nach einem quittierten Alarm und beim Wiederherstellen nach einem Neustart bleibt die Angabe: die Anlage war durchgehend scharf.
        # Fehlt sie (Alarm mitten in der Ausgangsverzögerung, die Anlage war noch nie scharf), gilt jetzt.
        if (self.state != AlarmControlPanelState.TRIGGERED or self.armed_at is None) and not self._restoring:
            self.armed_at = dt_util.utcnow()
            self.armed_by = self.changed_by
        from_alarm = self.state == AlarmControlPanelState.TRIGGERED
        self._set(ARMED_STATE[self.mode])
        if from_arming:
            self._open_after_arming()
        if from_arming or from_alarm:
            self._offline_after_arming()

    @callback
    def _open_after_arming(self) -> None:
        """
        Ende der Ausgangsverzögerung (1.141.0, Code-Review M4, Entscheid des Nutzers "nur melden, kein Alarm"): ein Sensor der Zone, der beim
        Scharfwerden offen ist und das Scharfschalten verhindert hätte, wurde in der Ausgangsverzögerung geöffnet (sonst hätte das Scharfschalten
        abgelehnt oder ihn mit "Trotzdem scharf schalten" übergangen). Bis 1.140.x wurde die Anlage still scharf, mit einem blinden Fleck. Kein
        Alarm: der Sensor bleibt überwacht und löst aus, sobald er zu und wieder offen ist. Je Sensor ein Ereignis (Protokoll, Meldung).
        """
        if self.mode is None:
            return
        for entity in self.blocking_sensors(self.mode):
            if entity not in self.bypassed:
                self._emit("sensor_open_armed", sensor=entity)

    @callback
    def _offline_after_arming(self) -> None:
        """
        Ende der Ausgangsverzögerung (1.89.0, Entscheid des Nutzers 2026-11-25): ein Sensor der Zone, der während der Verzögerung ausfiel und noch
        nicht zurück ist, gilt wie ein Ausfall im scharfen Zustand: Meldung "Sensor im scharfen Zustand nicht erreichbar" und mit "Bei Ausfall
        Alarm" ein Alarm. Bis 1.88.0 wurde die Anlage still scharf, ohne Meldung und ohne Eintrag. Alle Sensoren werden gemeldet, ausgelöst wird
        einmal, mit dem ersten. Ebenso nach dem Quittieren eines Alarms für einen Sensor, der während des Alarms ausfiel (2.40.0, Review LOG-07).
        """
        gone, self._arming_gone = self._arming_gone, set()
        if self.mode is None:
            return
        zone = self.zone(self.mode)
        still = sorted(e for e in gone if e in zone and e not in self.bypassed and ((s := self.hass.states.get(e)) is None or s.state in GONE))
        alarm = None
        for entity in still:
            self._note_offline(entity)
            self._emit("sensor_offline", sensor=entity)
            if alarm is None and self.option(entity, OPT_OFFLINE_ALARM, self.mode):
                alarm = entity
        if alarm is not None:
            self.triggered_by = alarm
            self.alarm_flows = self._flows_for(alarm, by_always=False)
            self._go_triggered()

    @callback
    def _go_triggered(self, _now: Any = None) -> None:
        if self.state == AlarmControlPanelState.ARMING:
            self._alarm_in_arming = True
        self._timer_spent(_now)
        self.deadline = None
        self._set(AlarmControlPanelState.TRIGGERED)

    @callback
    def _go_pending(self, remaining: float) -> None:
        self._schedule(dt_util.utcnow() + timedelta(seconds=remaining), self._go_triggered)
        self._set(AlarmControlPanelState.PENDING)

    @callback
    def _on_sensor(self, event: Event[EventStateChangedData]) -> None:
        old, new = event.data["old_state"], event.data["new_state"]
        if old is None or new is None:
            return
        entity = event.data["entity_id"]
        # Mitschreiben für die Anzeige. Es steht vor der Alarmlogik, darum nie ohne Schutz: ein Fehler dort darf den Alarm nicht verhindern
        # (Sicherheitsregel: im Zweifel alarmieren)
        try:
            # Stundenwerte der Sensoransicht (Anzahl Auslösungen, Zeit offen): jeder Wechsel eines überwachten Sensors
            if self.stats is not None:
                self.stats.note(entity, old.state, new.state, new.last_changed)
            # "Letzte Änderung" der Liste: nur ein Wechsel offen <-> zu, nicht der Neustart von Home Assistant
            if self.settings is not None and is_real_change(old.state, new.state):
                self.settings.note_change(entity, new.last_changed.isoformat())
        except Exception:  # noqa: BLE001 - die Anzeige hält den Alarm nie auf
            _LOGGER.exception("%s: recording the sensor change of %s failed, the alarm logic still runs", self.entry.title, entity)
        self._observe(entity, old.state, new.state)

    @callback
    def _on_lock(self, event: Event[EventStateChangedData]) -> None:
        """
        Zustandswechsel eines Schlosses: nur Mitschreiben für die Anzeige (verriegelt zählt wie "zu", alles andere wie "offen"). Nie `_observe`:
        ein Schloss löst nie einen Alarm aus, hält nie ein Scharfschalten auf und zählt nie als Sensor der Anlage.
        """
        old, new = event.data["old_state"], event.data["new_state"]
        if old is None or new is None:
            return
        entity = event.data["entity_id"]
        try:
            before, after = lock_state(old.state), lock_state(new.state)
            if self.stats is not None:
                self.stats.note(entity, before, after, new.last_changed)
            if self.settings is not None and is_real_change(before, after):
                self.settings.note_change(entity, new.last_changed.isoformat())
        except Exception:  # noqa: BLE001 - reine Anzeige, hält nie etwas auf
            _LOGGER.exception("%s: recording the change of lock %s failed", self.entry.title, entity)

    @callback
    def _observe(self, entity: str, old_state: str | None, new_state: str | None) -> None:
        """Ein Wechsel eines Sensors, live (`_on_sensor`) oder nach dem Neuladen nachgereicht (`_replay_handover`)."""
        # Nur ein echter Wechsel von "zu" auf "offen" zählt. "nicht verfügbar" -> "offen" kommt nach jedem
        # Neustart und jeder Neuverbindung vor und wäre ein Fehlalarm. Ausnahme (1.87.0): ein Sensor, der zu war und ausfiel, während die
        # Anlage ihn überwachte, und offen zurückkommt (Funkstörung, Sabotage) zählt nach RETURN_CONFIRM als Öffnen (_return_confirmed).
        went_on = old_state == STATE_OFF and new_state == STATE_ON
        went_off = old_state == STATE_ON and new_state == STATE_OFF
        went_away = old_state in (STATE_ON, STATE_OFF) and new_state in GONE
        try:
            self._remember(entity, old_state, new_state, went_away)
        except Exception:  # noqa: BLE001 - das Gedächtnis ist Zusatz: die Auswertung läuft in jedem Fall
            _LOGGER.exception("%s: remembering the state of %s failed", self.entry.title, entity)
        self._evaluate(entity, went_on, went_off, went_away)

    @callback
    def _evaluate(self, entity: str, went_on: bool, went_off: bool, went_away: bool) -> None:
        """Auswertung eines Wechsels für Alarm, Verzögerung, Meldung."""
        if went_on and self.state == AlarmControlPanelState.TRIGGERED:
            self._again(entity)
            return

        # Immer aktiv (Rauch, Wasser): löst sofort aus, bei deaktivierter Anlage und in jedem Modus, dessen Zone den Sensor nicht
        # enthält. Seine Optionen stehen im Bereich "Immer aktiv" (Modus None). Steht er in der Zone des scharfen Modus, zählt
        # standardmässig nur der Modus (only_mode): Regel und Aktionen des Modus. Ist das ausgeschaltet, gilt "Immer aktiv"
        # zusätzlich: sofort Alarm, beide Abläufe (_flows_for). Mit "Stiller Alarm" nur eine Meldung, danach die Regel des Modus.
        if went_on and self.state != AlarmControlPanelState.TRIGGERED and self.is_always(entity) and not self.always_ignored(entity):
            if not self.option(entity, OPT_REPORT_ONLY, None):
                self.triggered_by = entity
                self.alarm_flows = self._flows_for(entity, by_always=True)
                self._go_triggered()
                return
            self._report(entity, WORKFLOW_ALWAYS)

        if self.state == AlarmControlPanelState.ARMING and self.mode and entity in self.zone(self.mode):
            if went_away and entity not in self.bypassed:
                self._arming_gone.add(entity)
            self._on_arming_change(entity, went_on, went_off)
            return

        if went_away and self.state == AlarmControlPanelState.TRIGGERED and self.mode and entity in self.zone(self.mode) and entity not in self.bypassed:
            # Ausfall während des Alarms (2.40.0, Review LOG-07): jetzt geht der Alarm vor. Wird er quittiert, bleibt die Anlage scharf, und der Ausfall zählt
            # dann wie einer aus der Ausgangsverzögerung (_offline_after_arming); bis 2.39.x blieb er ohne Spur, ein blinder Fleck
            self._arming_gone.add(entity)
            return

        if self.state not in WATCHING or self.mode is None:
            return
        if entity not in self.zone(self.mode) or entity in self.bypassed:
            return

        if went_away:
            self._note_offline(entity)
            self._emit("sensor_offline", sensor=entity)
            if self.option(entity, OPT_OFFLINE_ALARM, self.mode):
                self.triggered_by = entity
                self.alarm_flows = self._flows_for(entity, by_always=False)
                self._go_triggered()
            return
        if not went_on:
            return
        # "Stiller Alarm": der Sensor löst nie aus (auch nicht mit Bestätigung), er meldet nur
        if self.option(entity, OPT_REPORT_ONLY, self.mode):
            self._report(entity, self.mode)
            return
        if self.state != AlarmControlPanelState.PENDING and not self._confirmed(entity):
            return

        delay = self.sensor_entry_delay(entity, self.mode) if self.is_entry_sensor(entity, self.mode) else 0
        delayed = delay > 0
        if self.state == AlarmControlPanelState.PENDING:
            if delayed:
                return  # Verzögerung läuft schon, ein weiterer Eingangssensor verlängert sie nicht
            self.triggered_by = entity
            self.alarm_flows = self._flows_for(entity, by_always=False)
            self._go_triggered()
            return
        self.triggered_by = entity
        self.alarm_flows = self._flows_for(entity, by_always=False)
        if delayed:
            self._go_pending(delay)
        else:
            self._go_triggered()

    @callback
    def _report(self, entity: str, scope: str) -> None:
        """
        Stiller Alarm: höchstens einmal je Sensor in REPORT_THROTTLE Sekunden. `scope` sagt, wessen Meldung und Aktionen gelten (1.62.0):
        der Modus, in dem die Anlage scharf ist, oder "always" für einen immer aktiven Sensor.
        """
        now = dt_util.utcnow()
        last = self._last_report.get(entity)
        if last and (now - last).total_seconds() < REPORT_THROTTLE:
            return
        self._last_report[entity] = now
        self._emit("sensor_report", sensor=entity, scope=scope)

    @callback
    def _again(self, entity: str) -> None:
        """
        Weiterer Sensor im Zustand "Alarm" (1.87.0, Code-Review H2): bis 1.86.x blieb das ohne Spur. Er zählt wie ein Auslöser (Sensor der Zone des
        Modus, nicht umgangen, kein "Stiller Alarm", oder immer aktiv) und meldet höchstens einmal je Sensor in ALARM_AGAIN_THROTTLE. Was daraus
        folgt (Meldung, Nachalarm), entscheiden die Zuhörer. Nie ein neuer Zustandswechsel: die Anlage ist schon im Alarm.
        """
        mode = self.mode
        zone = mode is not None and entity in self.zone(mode) and entity not in self.bypassed and not self.option(entity, OPT_REPORT_ONLY, mode)
        always = self.is_always(entity) and not self.always_ignored(entity) and not self.option(entity, OPT_REPORT_ONLY, None)
        if not zone and not always:
            return
        now = dt_util.utcnow()
        last = self._last_again.get(entity)
        if last and (now - last).total_seconds() < ALARM_AGAIN_THROTTLE:
            return
        self._last_again[entity] = now
        self._emit("sensor_again", sensor=entity)

    def _watch_reason(self, entity: str) -> str | None:
        """Überwacht die Anlage diesen Sensor gerade? "always" (immer aktiv), "zone" (scharf im Modus, dessen Zone ihn enthält) oder None."""
        if self.is_always(entity) and not self.always_ignored(entity):
            return "always"
        if self.state in WATCHING and self.mode and entity in self.zone(self.mode) and entity not in self.bypassed:
            return "zone"
        return None

    def _arming_watch(self, entity: str) -> str | None:
        """
        Während der Ausgangsverzögerung (1.89.0): ein Sensor der Zone des kommenden Modus zählt beim Ausfall, als wäre die Anlage schon scharf.
        Kommt er offen zurück, nachdem sie scharf ist, ist das nach RETURN_CONFIRM ein Öffnen (bis 1.88.0 nur ein Eintrag im Protokoll). Ebenso während
        eines Alarms (2.40.0, Review LOG-07): nach dem Quittieren bleibt die Anlage scharf.
        """
        if self.state in (AlarmControlPanelState.ARMING, AlarmControlPanelState.TRIGGERED) and self.mode and entity in self.zone(self.mode) and entity not in self.bypassed:
            return "zone"
        return None

    @callback
    def _note_offline(self, entity: str) -> None:
        """
        Beginn eines gemeldeten Ausfalls merken (2.17.0): die Zeit, seit der Home Assistant den Sensor als nicht erreichbar führt (in der
        Ausgangsverzögerung begann er vor der Meldung), sonst jetzt. Zusatz für das Protokoll: ein Fehler hält nie die Meldung oder den Alarm auf.
        """
        try:
            state = self.hass.states.get(entity)
            since = state.last_changed if state is not None and state.state in GONE else dt_util.utcnow()
            self._offline_since.setdefault(entity, since)
        except Exception:  # noqa: BLE001 - nur Anzeige
            _LOGGER.exception("%s: remembering the outage of %s failed", self.entry.title, entity)

    @callback
    def _note_back(self, entity: str, new_state: str) -> None:
        """
        Ein Sensor, dessen Ausfall gemeldet wurde, ist wieder erreichbar (2.17.0, Wunsch des Nutzers 2026-12-14): Eintrag "sensor_back" mit der
        Dauer des Ausfalls in Sekunden und dem Zustand bei der Rückkehr. Auch wenn die Anlage inzwischen deaktiviert ist (der Ausfall steht ja im
        Protokoll). Nur Anzeige: keine Meldung, kein Alarm, keine Aufzeichnung.
        """
        # Eigenes try (Review 2026-12-14, T3-3): `_remember` ruft das vor der Rückkehrprüfung (H1) auf; ein Fehler hier darf sie nie überspringen
        try:
            since = self._offline_since.pop(entity, None)
            if since is None:
                return
            seconds = max(0, round((dt_util.utcnow() - since).total_seconds()))
            self._emit("sensor_back", sensor=entity, seconds=seconds, to=new_state)
        except Exception:  # noqa: BLE001 - nur Anzeige
            _LOGGER.exception("%s: noting the return of %s failed", self.entry.title, entity)

    @callback
    def _remember(self, entity: str, old_state: str | None, new_state: str | None, went_away: bool) -> None:
        if went_away:
            if old_state == STATE_OFF and (reason := self._watch_reason(entity) or self._arming_watch(entity)):
                self._gone[entity] = reason
            return
        if new_state not in (STATE_ON, STATE_OFF):
            return
        if old_state in GONE or old_state is None:
            self._note_back(entity, new_state)
        reason = self._gone.pop(entity, None) if old_state in GONE or old_state is None else None
        # Zurück während der Ausgangsverzögerung (1.89.0): offen ist dann gewöhnlich (wer geht, öffnet die Tür), kein Öffnen nach RETURN_CONFIRM
        if reason == "zone" and self._watch_reason(entity) != "zone":
            reason = None
        if reason and new_state == STATE_ON:
            # Zu, ausgefallen, offen zurück: nach kurzer Bestätigung wie ein Öffnen (Entscheid des Nutzers 2026-11-24)
            if (unsub := self._return_checks.pop(entity, None)) is not None:
                unsub()
            self._return_checks[entity] = async_call_later(self.hass, RETURN_CONFIRM, partial(self._return_confirmed, entity, reason))
        elif new_state == STATE_ON and old_state in GONE and self._watch_reason(entity) == "zone":
            # Der Ausfall begann, bevor die Anlage ihn überwachte (zum Beispiel mit "Trotzdem scharf schalten"): kein Alarm, aber ein Eintrag im
            # Protokoll, denn ein offener Sensor ist im scharfen Zustand ein blinder Fleck
            self._emit("sensor_back_open", sensor=entity, alarm=False)
        self._last_valid[entity] = new_state

    @callback
    def _return_confirmed(self, entity: str, reason: str, _now: Any = None) -> None:
        self._return_checks.pop(entity, None)
        state = self.hass.states.get(entity)
        if state is None or state.state != STATE_ON:
            return  # wieder zu oder erneut ausgefallen: kein Öffnen
        if reason == "zone" and self._watch_reason(entity) != "zone":
            return  # inzwischen deaktiviert oder umgangen
        self._emit("sensor_back_open", sensor=entity, alarm=True)
        self._evaluate(entity, True, False, False)

    @callback
    def _take_handover(self) -> None:
        """
        Nach dem Neuladen (1.87.0, Code-Review M1): das Gedächtnis der vorigen Instanz übernehmen (ausgefallen unter Überwachung, letzter gültiger
        Zustand, Ausfälle in der Ausgangsverzögerung). Vor dem Ende einer abgelaufenen Verzögerung (1.141.1): sonst fehlte beim Scharfwerden ein
        Ausfall aus der Ausgangsverzögerung. Die Wechsel selbst wertet erst _replay_handover aus, wenn auch die Aktionen zuhören. Nach einem
        Neustart von Home Assistant gibt es keine Übergabe: dann gilt das Verhalten wie bisher.
        """
        item = self.hass.data.get(DATA_SENSOR_HANDOVER, {}).pop(self.entry.entry_id, None)
        if not isinstance(item, dict) or time.monotonic() - float(item.get("at", 0)) > SENSOR_HANDOVER_MAX_AGE:
            return
        watched = self.all_sensors()
        self._gone.update({e: r for e, r in (item.get("gone") or {}).items() if e in watched})
        for entity, value in (item.get("offline_since") or {}).items():
            if entity in watched and isinstance(value, str) and (at := dt_util.parse_datetime(value)) is not None:
                self._offline_since.setdefault(entity, at)
        if self.state in (AlarmControlPanelState.ARMING, AlarmControlPanelState.TRIGGERED):
            self._arming_gone |= {e for e in item.get("arming_gone") or [] if e in watched}
        for entity, value in (item.get("last_valid") or {}).items():
            if entity in watched and entity not in self._last_valid:
                self._last_valid[entity] = value
        states = item.get("states")
        self._handover_states = dict(states) if isinstance(states, dict) else {}

    @callback
    def _replay_handover(self) -> None:
        """
        Wechsel der Sensoren, die zwischen Entladen und Laden geschahen, wie live auswerten (1.87.0, Code-Review M1): bis 1.86.x ging ein Öffnen in
        dieser Zeit verloren. Erst nach dem Ende einer schon abgelaufenen Verzögerung (1.141.1, Code-Review C, wie bis 1.140.x): sonst ersetzte ein
        Fenster ohne Verzögerung, das während des Neuladens öffnete, die Haustür als Auslöser (Protokoll, Aufzeichnung und Meldung nannten das
        Fenster); so ist es ein weiterer Sensor im Alarm.
        """
        before, self._handover_states = self._handover_states, {}
        if not before:
            return
        watched = self.all_sensors()
        for entity in sorted(watched):
            state = self.hass.states.get(entity)
            if entity not in before or state is None or state.state == before[entity]:
                continue
            self._observe(entity, before[entity], state.state)

    @callback
    def _confirmed(self, entity: str) -> bool:
        """
        Zwei-Sensor-Bestätigung: Ein Sensor mit dieser Option löst nur aus,
        wenn ein anderer Sensor mit derselben Option innerhalb des Zeitfensters
        angesprochen hat. Sensoren ohne die Option lösen wie immer allein aus.
        Während der Eingangsverzögerung gilt sie nicht (die Tür war der erste Sensor).
        """
        if not self.option(entity, OPT_CONFIRM, self.mode):
            return True
        now = dt_util.utcnow()
        window = timedelta(seconds=self.confirm_window)
        self._unconfirmed = {e: t for e, t in self._unconfirmed.items() if now - t <= window}
        if any(e != entity for e in self._unconfirmed):
            self._unconfirmed.clear()
            return True
        self._unconfirmed[entity] = now
        self._emit("unconfirmed", sensor=entity)
        return False

    @callback
    def _on_arming_change(self, entity: str, went_on: bool, went_off: bool) -> None:
        """
        "Scharf, sobald geschlossen": Wer die Tür hinter sich zuzieht, muss
        nicht die ganze Ausgangsverzögerung abwarten. Kurze Wartezeit gegen
        Prellen; geht die Tür wieder auf, gilt die ursprüngliche Verzögerung.
        """
        if not self.option(entity, OPT_ARM_ON_CLOSE, self.mode):
            return
        if went_off:
            if self._arming_deadline is None:
                self._arming_deadline = self.deadline
            settle = dt_util.utcnow() + timedelta(seconds=ARM_ON_CLOSE_SETTLE)
            if self._arming_deadline and settle < self._arming_deadline:
                self._schedule(settle, self._go_armed)
                self._notify()
        elif went_on and self._arming_deadline:
            self._schedule(self._arming_deadline, self._go_armed)
            self._arming_deadline = None
            self._notify()

    # ----- Code -----

    async def _async_check_code(self, code: str | None) -> str | None:
        """
        Prüft den Code; gibt den Namen der Person zurück, wenn es ein persönlicher Code ist. Immer nur eine Prüfung zugleich: so sieht jeder
        Versuch die Fehlversuche und die Sperre aller vorigen, auch wenn viele gleichzeitig eintreffen (sonst liesse sich die Sperre mit
        parallelen Aufrufen umgehen).
        """
        async with self._code_lock:
            return await self._async_check_code_now(code)

    async def _async_check_code_now(self, code: str | None) -> str | None:
        now = dt_util.utcnow()
        if self._locked_until and now < self._locked_until:
            raise _error("code_locked", seconds=str(int((self._locked_until - now).total_seconds()) + 1))
        candidates = self._candidates()
        index = await self.hass.async_add_executor_job(match_code, str(code), [c for c, _ in candidates]) if code else None
        if index is None:
            # Fehlversuche sind sichtbar (1.87.0, Code-Review M2): im Protokoll, im Log, bei einer Sperre als Meldung. Nie der eingegebene Code.
            self._failed_codes += 1
            self._emit("code_failed", attempts=self._failed_codes)
            if self._failed_codes >= CODE_MAX_ATTEMPTS:
                seconds = CODE_LOCKOUT_STEPS[min(self._lockouts, len(CODE_LOCKOUT_STEPS) - 1)]
                self._lockouts += 1
                self._failed_codes = 0
                self._locked_until = now + timedelta(seconds=seconds)
                _LOGGER.warning("%s: %d wrong codes in a row; codes are locked for %d seconds", self.entry.title, CODE_MAX_ATTEMPTS, seconds)
                self._emit("code_locked", seconds=seconds)
            self._save_state()  # Zähler und Sperre überstehen Neuladen und Neustart
            raise _error("invalid_code")
        if self._failed_codes or self._lockouts or self._locked_until:
            self._failed_codes = 0
            self._lockouts = 0
            self._locked_until = None
            self._save_state()
        return await self.async_code_name(candidates[index][1])

    # ----- Befehle -----

    def _check_running(self) -> None:
        """
        Befehl auf einer entladenen Instanz (1.141.0, Code-Review H1): die Anlage lädt gerade neu, zum Beispiel weil die Code-Prüfung länger
        dauerte als das Speichern im Panel. Ablehnen statt auf der alten Instanz weitermachen: deren Zustand sieht niemand mehr, die neue Instanz
        bliebe unverändert, und die Person hielte die Anlage für deaktiviert oder scharf.
        """
        if self._stopped:
            raise _error("system_reloading")

    @callback
    def _arm_failed(self, mode: str, sensors: list[str], unreachable: list[str], by_button: bool = False) -> None:
        """
        Gescheitertes Scharfschalten melden (Review SEC-01): jeder Benutzer darf scharf schalten, eine Schleife füllte sonst Handy und Protokoll. Jede
        gemeldete Zusammenstellung hat ihre eigene Zeit, damit Hin- und Herwechseln nichts umgeht; abgelaufene fallen weg, die Liste wächst nicht.
        Eine Wiederholung geht nur an die Zuhörer der Zeitachse: die Knöpfe der Meldung gelten ab dem letzten Versuch (notify.py).
        Trotz Drossel gemeldet werden ein Tipp auf einen Knopf der Meldung (by_button: er hat keine andere Antwort, man hielte die Anlage für scharf) und
        der erste Fehlschlag nach einem Scharfschalten (die alten Knöpfe sind verbraucht, notify.py). Beides nur mit Kontingent: auch ein Empfänger ist
        meist ein normaler Benutzer und könnte den Knopf in einer Schleife auslösen. Ist es aufgebraucht, gilt die gewöhnliche Drossel.
        """
        now = dt_util.utcnow()
        # Eine Zeit in der Zukunft (zurückgestellte Uhr) zählt als abgelaufen, sonst bliebe die Meldung stundenlang aus
        self._arm_failed_at = {key: at for key, at in self._arm_failed_at.items() if 0 <= (now - at).total_seconds() < ARM_FAILED_THROTTLE}
        key = (mode, frozenset(sensors), frozenset(unreachable))
        if key in self._arm_failed_at:
            self._arm_failed_extra = [at for at in self._arm_failed_extra if 0 <= (now - at).total_seconds() < ARM_FAILED_EXTRA_WINDOW]
            if not (by_button or self._armed_since_failed) or len(self._arm_failed_extra) >= ARM_FAILED_EXTRA:
                self.record("arm_failed", mode=mode)
                return
            self._arm_failed_extra.append(now)
        self._armed_since_failed = False
        self._arm_failed_at[key] = now
        self._emit("arm_failed", mode=mode, sensors=list(sensors), unreachable=list(unreachable))

    async def async_arm(self, mode: str, code: str | None, changed_by: str | None = None, skip_code: bool = False, force: bool = False,
                        by_button: bool = False) -> None:
        # skip_code nur für den Zeitplan, den ein Administrator eingerichtet hat, und für die Knöpfe der Meldung "Scharfschalten
        # nicht möglich". force (nur dieser Knopf, 1.18.0): offene Sensoren verhindern das Scharfschalten nicht, sie werden bis
        # zum Deaktivieren übergangen (bis 1.91.x auch mit der Option "Umgehen", die es seit 1.92.0 nicht mehr gibt).
        # by_button: ein Knopf dieser Meldung, sein Fehlschlag wird trotz Drossel gemeldet (_arm_failed).
        self._check_running()
        if mode not in self.modes:
            raise _error("mode_not_enabled", mode=mode)
        # Schon in genau diesem Modus scharf oder auf dem Weg dorthin (1.141.0, Code-Review M3, Entscheid des Nutzers "ignorieren"): nichts tun.
        # Bis 1.140.x begann die Ausgangsverzögerung von vorn (die Zone war dann wieder unbewacht), und Aktionen und Meldung liefen ein zweites Mal.
        # Kein Fehler: HomeKit und die Karte schicken denselben Modus nach einem Wiederverbinden oft noch einmal.
        if self.mode == mode and (self.state == AlarmControlPanelState.ARMING or self.state == ARMED_STATE[mode]):
            return
        if self.state in (AlarmControlPanelState.PENDING, AlarmControlPanelState.TRIGGERED):
            raise _error("disarm_first")
        # Wechsel des Modus einer scharfen (oder scharf werdenden) Anlage verlangt den Code (1.87.0, Entscheid des Nutzers, Code-Review M3): er kann
        # den Schutz schwächen (Bewegungsmelder aus der Überwachung) und startet eine Ausgangsverzögerung, in der die Zone nicht überwacht wird
        # Abschaltbar seit 1.88.0 ("Moduswechsel verlangt den Code", Standard an): aus gilt wie bis 1.86.x nur "Code zum Scharfschalten"
        armed = self.state == AlarmControlPanelState.ARMING or self.state in STATE_MODE
        mode_code = armed and self.code_mode_required
        if mode_code and not skip_code and not code:
            raise _error("code_mode_change")
        if (self.code_arm_required or mode_code) and not skip_code:
            changed_by = await self._async_check_code(code) or changed_by
            self._check_running()
            # Während der Code-Prüfung (Executor) war ein gleicher Befehl schneller (Doppeltipp, Review LOG-13): ignorieren wie oben, die Ausgangsverzögerung beginnt nie neu
            if self.mode == mode and self.state in (AlarmControlPanelState.ARMING, ARMED_STATE[mode]):
                return
            # Die Code-Prüfung läuft im Executor: löst währenddessen ein Sensor aus, darf das Scharfschalten die laufende
            # Eingangsverzögerung oder den Alarm nicht still beenden (Sicherheitsregel: im Zweifel alarmieren)
            if self.state in (AlarmControlPanelState.PENDING, AlarmControlPanelState.TRIGGERED):
                raise _error("disarm_first")
        # Offen und nicht erlaubt: verhindert das Scharfschalten (mit "Trotzdem scharf schalten" bis zum Deaktivieren übergangen). Nicht erreichbar
        # mit "Muss erreichbar sein" (1.87.0): verhindert ebenso
        open_now = [] if force else self.blocking_sensors(mode)
        offline_now = [] if force else self.blocking_unreachable(mode)
        if open_now or offline_now:
            self._arm_failed(mode, open_now, offline_now, by_button=by_button)
            if offline_now:
                raise _error("sensors_not_ready", unreachable=", ".join(self._name(e) for e in offline_now),
                             open=", ".join(self._name(e) for e in open_now) or "-")
            raise _error("open_sensors", sensors=", ".join(self._name(e) for e in open_now))
        bypassed = {e for e in self.bypassable_sensors(mode)}
        self._armed_since_failed = True
        self._cancel_timer()
        self.mode = mode
        self._arming_deadline = None
        self._unconfirmed.clear()
        # Was vor diesem Versuch ausfiel, hat die Prüfung oben gesehen (oder "Trotzdem scharf schalten" hat es übergangen)
        self._arming_gone.clear()
        self._alarm_in_arming = False
        self.bypassed = bypassed
        self.triggered_by = None
        self.alarm_flows = []
        self.changed_by = changed_by
        delay = self.exit_delay(mode)
        if delay > 0:
            self._schedule(dt_util.utcnow() + timedelta(seconds=delay), self._go_armed)
            self._set(AlarmControlPanelState.ARMING)
        else:
            self._go_armed()

    async def async_disarm(self, code: str | None, changed_by: str | None = None, skip_code: bool = False) -> None:
        # skip_code nur für die Push-Aktion "Deaktivieren", die der Nutzer ausdrücklich eingeschaltet hat
        self._check_running()
        if self.has_code and not skip_code:
            changed_by = await self._async_check_code(code) or changed_by
            self._check_running()
        self._cancel_timer()
        self._alarm_in_arming = False
        self.mode = None
        self.armed_at = None
        self.armed_by = None
        self.deadline = None
        self._arming_deadline = None
        self._unconfirmed.clear()
        self.bypassed = set()
        self.triggered_by = None
        self.alarm_flows = []
        self.changed_by = changed_by
        # Was in der Zone ausgefallen war, gilt nach dem Deaktivieren nicht mehr als "zu, ausgefallen" (die Bewohner öffnen jetzt Fenster)
        self._gone = {e: r for e, r in self._gone.items() if r == "always"}
        for entity in [e for e in self._return_checks if e not in self._gone]:
            self._return_checks.pop(entity)()
        self._set(AlarmControlPanelState.DISARMED)

    async def async_acknowledge(self, code: str | None, changed_by: str | None = None) -> None:
        """
        Alarm quittieren für jeden Nutzer (Dienst alarmageddon.acknowledge, Dashboard-Karte). Nur im Alarm; verlangt der Administrator
        den Code, wird er geprüft wie beim Deaktivieren (falscher Code, Sperre nach fünf Fehlversuchen).
        """
        self._check_running()
        if self.state != AlarmControlPanelState.TRIGGERED:
            raise _error("not_triggered")
        if self.code_ack_required:
            changed_by = await self._async_check_code(code) or changed_by
            self._check_running()
            # Die Prüfung läuft im Hintergrund: währenddessen kann der Alarm vorbei sein
            if self.state != AlarmControlPanelState.TRIGGERED:
                raise _error("not_triggered")
        self.acknowledge(changed_by)

    @callback
    def acknowledge(self, changed_by: str | None = None) -> bool:
        """
        Alarm quittieren (1.1.0): der Alarm endet, die Anlage bleibt scharf (im selben Modus). Der Ablauf stoppt und die
        Gegenaktionen laufen wie beim Deaktivieren. Ohne laufenden Alarm geschieht nichts. Kein Code nötig: Quittieren schaltet
        nichts ab, ein neuer Auslöser alarmiert wieder. Aus "deaktiviert" (Alarm von Hand) endet der Alarm im Zustand "deaktiviert".
        """
        if self.state != AlarmControlPanelState.TRIGGERED:
            return False
        self._cancel_timer()
        self.changed_by = changed_by
        # Zuerst das Ereignis (Aufzeichnung merkt sich, von wem), dann der Zustandswechsel
        self.emit("acknowledged", by=changed_by)
        self._go_armed()
        return True

    @callback
    def async_trigger(self, changed_by: str | None = None) -> None:
        """Alarm von Hand (Dienst alarm_trigger, Panik). Geht auch aus "deaktiviert"."""
        self.triggered_by = None
        self.alarm_flows = self._flows_for(None, by_always=False)
        self.changed_by = changed_by
        self._go_triggered()

    def _name(self, entity_id: str) -> str:
        return display_name(self.hass, entity_id)

    # ----- Neustart -----

    def restore_data(self) -> dict[str, Any]:
        return {
            "mode": self.mode,
            "deadline": self.deadline.isoformat() if self.deadline else None,
            "bypassed": sorted(self.bypassed),
            "triggered_by": self.triggered_by,
            "changed_by": self.changed_by,
            "armed_at": self.armed_at.isoformat() if self.armed_at else None,
            "armed_by": self.armed_by,
            "state_since": self.state_since.isoformat() if self.state_since else None,
            "alarm_flows": list(self.alarm_flows),
            # Alarm aus der Ausgangsverzögerung (N2): nach einem Neustart wird beim Quittieren wie am Ende der Verzögerung gemeldet
            "alarm_in_arming": self._alarm_in_arming,
            # Code-Sperre (1.87.0, Code-Review M2): bis 1.86.x begann sie nach jedem Neuladen von vorn
            "code_failed": self._failed_codes,
            "code_lockouts": self._lockouts,
            "code_locked_until": self._locked_until.isoformat() if self._locked_until else None,
        }

    @callback
    def async_restore(self, last_state: str | None, data: dict[str, Any] | None) -> None:
        """
        Zustand nach Neustart oder Neuladen wiederherstellen. Zeitgeber laufen
        mit der Restzeit weiter; eine während des Neustarts abgelaufene
        Eingangsverzögerung wird zum Alarm.
        """
        data = data if isinstance(data, dict) else {}
        self._restoring = True
        try:
            self._restore(last_state, data)
        except Exception:  # noqa: BLE001 - Sicherheitsregel: ein beschädigter Stand darf die Anlage nie am Laden hindern oder still deaktivieren
            _LOGGER.exception("%s: the saved state is damaged; restoring from the last state alone", self.entry.title)
            self._restore(last_state, {})
        finally:
            self._restoring = False
        # Ältere Stände kennen die Zeit nicht: dann bleibt sie leer und die Oberfläche nimmt `last_changed`. Hat sich der Zustand während
        # des Neustarts geändert (Eingangsverzögerung abgelaufen), gilt jetzt.
        stored = _as_time(data.get("state_since"))
        self.state_since = stored if stored and str(self.state) == str(last_state) else (dt_util.utcnow() if stored else None)
        # Der wiederhergestellte Stand gilt ab jetzt auch in der eigenen Ablage (nach einem Update von einer Version ohne sie)
        self._save_state()

    @callback
    def async_listeners_ready(self) -> None:
        """
        Protokoll, Aufzeichnung und Meldungen hören zu (1.141.1, Code-Review C): eine wiederhergestellte Verzögerung läuft ab hier bis zu ihrer Frist
        weiter, eine während des Neustarts abgelaufene endet jetzt (Alarm oder scharf). Beim Wiederherstellen in der Entität hört noch niemand zu:
        der Alarm stünde sonst ohne Meldung, Eintrag und Aufzeichnung da (bis 1.57.0, und bis 1.140.x bei kurzer Restzeit).

        Vor dem Start der Aktionen rufen, nie erst danach: ihr Start wartet, bis die Geräte eines gespeicherten Laufs zurückgestellt sind, Gerät für
        Gerät bis zur Zeitgrenze. In 1.141.0 lief die Verzögerung erst danach weiter, mit hängenden Lautsprechern kam der Alarm Minuten zu spät.
        Die Aktionen versäumen dabei keinen Wechsel: ihr Zuhörer steht, bevor ihr Start zum ersten Mal wartet, und einen Alarm, der vor ihrem
        Start begann, holt der Start nach (workflow.async_start). Die Aktionen beim Scharfschalten holt der Start nicht nach: dafür die Marke
        (take_armed_before_actions).
        """
        # Das Gedächtnis der Sensoren zuerst: ein Ausfall in der Ausgangsverzögerung vor dem Neuladen wird beim Scharfwerden gemeldet
        try:
            self._take_handover()
        except Exception:  # noqa: BLE001 - Zusatz: die Anlage läuft in jedem Fall
            _LOGGER.exception("%s: taking over the sensor states of the reload failed", self.entry.title)
        resume, self._resume_timer = self._resume_timer, None
        # Nur, wenn die Anlage noch in der Verzögerung steht: Deaktivieren, ein Alarm und neues Scharfschalten heben den vorgemerkten Zeitgeber auf
        # (_cancel_timer)
        if resume is None or self._stopped or self.state not in (AlarmControlPanelState.ARMING, AlarmControlPanelState.PENDING):
            return
        when, action = resume
        if when > dt_util.utcnow():
            self._schedule(when, action)
            return
        action()  # im Zweifel alarmieren: die Frist ist um
        if self.state in STATE_MODE:
            self._armed_before_actions = self.mode

    @callback
    def take_armed_before_actions(self) -> str | None:
        """
        Der Modus, wenn async_listeners_ready die Anlage scharf geschaltet hat, bevor die Aktionen zuhörten, und der Zustand seither gleich ist
        (_set löscht die Marke bei jedem Wechsel); einmal abgeholt, danach None. __init__ startet damit die Aktionen beim Scharfschalten, die der
        Start der Aktionen nicht nachholt (bis 1.140.x fehlten sie nach einer während des Neustarts abgelaufenen Ausgangsverzögerung).
        """
        mode, self._armed_before_actions = self._armed_before_actions, None
        return mode

    @callback
    def async_finish_restore(self) -> None:
        """
        Nach dem Start aller Teile, auch der Aktionen, rufen: die Wechsel der Sensoren während des Neuladens auswerten wie live (ein Öffnen löst aus).
        Erst hier, nach dem Ende einer schon abgelaufenen Verzögerung in async_listeners_ready (1.141.1, Code-Review C; 1.141.0 wertete sie davor
        aus). Ohne vorherigen Aufruf von async_listeners_ready holt es diesen nach: eine vorgemerkte Verzögerung bleibt nie stehen.
        """
        self.async_listeners_ready()
        try:
            self._replay_handover()
        except Exception:  # noqa: BLE001 - Zusatz: die Anlage läuft in jedem Fall
            _LOGGER.exception("%s: applying the sensor changes during the reload failed", self.entry.title)

    def _guess_mode(self, data: dict[str, Any]) -> str:
        """
        Modus einer Eingangsverzögerung, deren gespeicherter Modus fehlt oder unlesbar ist (CORE-2): ein Modus aus den Abläufen des Alarms, sonst
        der einzige Modus, in dessen Zone der auslösende Sensor steht, sonst der erste eingeschaltete. Es gibt immer einen (self.modes ist nie leer).
        """
        flows = data.get("alarm_flows")
        for flow in flows if isinstance(flows, list) else []:
            if isinstance(flow, str) and flow in self.modes:
                return flow
        sensor = _as_text(data.get("triggered_by"))
        holding = [m for m in self.modes if sensor and sensor in self.zone(m)]
        if len(holding) == 1:
            return holding[0]
        return self.modes[0]

    def _restore(self, last_state: str | None, data: dict[str, Any] | None) -> None:
        data = data or {}
        now = dt_util.utcnow()
        mode = _as_text(data.get("mode"))
        if mode not in self.modes:
            mode = STATE_MODE.get(last_state) if last_state in STATE_MODE else None
            mode = mode if mode in self.modes else None
        if mode is None and last_state == AlarmControlPanelState.PENDING:
            # Eingangsverzögerung mit unlesbarem oder fehlendem Modus (Review 2026-12-14, CORE-2): im Zweifel alarmieren. Bis 2.17.x kam die
            # Anlage still deaktiviert zurück. Ein Modus wird gebraucht, sonst liefe der Alarm ohne die Aktionen eines Modus (alarm_plan)
            mode = self._guess_mode(data)
        elif mode is None and last_state == AlarmControlPanelState.ARMING and len(self.modes) == 1:
            # Ausgangsverzögerung: nur, wenn eindeutig ist, was scharf werden sollte; sonst deaktiviert (nie in einen nicht gewählten Modus)
            mode = self.modes[0]
        deadline = _as_time(data.get("deadline"))
        remaining = (deadline - now).total_seconds() if deadline else None
        raw_bypassed = data.get("bypassed")
        self.bypassed = {e for e in raw_bypassed if isinstance(e, str)} & self.all_sensors() if isinstance(raw_bypassed, (list, tuple, set)) else set()
        self.triggered_by = _as_text(data.get("triggered_by"))
        self.changed_by = _as_text(data.get("changed_by"))
        self.mode = mode
        # Ältere Stände kennen die Angabe nicht: dann fehlt sie bis zum nächsten Scharfschalten
        self.armed_at = _as_time(data.get("armed_at")) if mode else None
        self.armed_by = _as_text(data.get("armed_by")) if mode else None
        # Abläufe des laufenden Alarms; ältere Stände kennen sie nicht (dann gilt der Modus bzw. "Immer aktiv", siehe alarm_plan)
        flows = data.get("alarm_flows")
        valid = {*self.modes, WORKFLOW_ALWAYS}
        self.alarm_flows = [f for f in flows if isinstance(f, str) and f in valid] if isinstance(flows, list) else []
        self._resume_timer = None
        self._alarm_in_arming = data.get("alarm_in_arming") is True and last_state == AlarmControlPanelState.TRIGGERED
        failed, lockouts = data.get("code_failed"), data.get("code_lockouts")
        self._failed_codes = failed if isinstance(failed, int) and not isinstance(failed, bool) and 0 <= failed < CODE_MAX_ATTEMPTS else 0
        self._lockouts = lockouts if isinstance(lockouts, int) and not isinstance(lockouts, bool) and 0 <= lockouts <= 100 else 0
        locked = _as_time(data.get("code_locked_until"))
        # Nie länger als die längste Sperre (eine falsche Uhr beim Start verlängert sie nicht beliebig)
        self._locked_until = min(locked, now + timedelta(seconds=CODE_LOCKOUT_STEPS[-1])) if locked and locked > now else None
        # Restzeit einer Verzögerung nie länger als eingestellt (1.87.0, Code-Review M5): ging die Uhr beim Start nach (Rechner ohne Echtzeituhr,
        # Zeitabgleich noch nicht erfolgt), wäre die Verzögerung sonst um die Abweichung länger
        if remaining is not None and mode:
            if last_state == AlarmControlPanelState.PENDING:
                cap = max(self.sensor_entry_delay(self.triggered_by, mode) if self.triggered_by else 0, self.longest_entry_delay(mode), self.entry_delay_for(mode))
                remaining = min(remaining, float(cap))
            elif last_state == AlarmControlPanelState.ARMING:
                remaining = min(remaining, float(self.exit_delay(mode)))
            deadline = now + timedelta(seconds=max(0.0, remaining))

        if last_state in STATE_MODE and mode:
            self._go_armed()
        elif last_state in (AlarmControlPanelState.ARMING, AlarmControlPanelState.PENDING) and mode:
            # Verzögerungen laufen erst ab async_listeners_ready weiter (1.141.0, Code-Review H2; seit 1.141.1 vor dem Start der Aktionen): bis
            # dahin hören Protokoll, Aufzeichnung und Meldungen nicht zu. Bis 1.140.x stellte das Wiederherstellen den Zeitgeber sofort; lief die
            # Restzeit vor dem Start der übrigen Teile ab, begann der Alarm ohne Meldung, Eintrag und Aufzeichnung. Abgelaufen (oder ohne Frist):
            # sofort in async_listeners_ready, im Zweifel alarmieren. Bis dahin steht die Anlage in der Verzögerung.
            when = deadline if deadline is not None and remaining is not None and remaining > 0 else now
            arming = last_state == AlarmControlPanelState.ARMING
            self._set(AlarmControlPanelState.ARMING if arming else AlarmControlPanelState.PENDING)
            self.deadline = when
            self._resume_timer = (when, self._go_armed if arming else self._go_triggered)
        elif last_state == AlarmControlPanelState.TRIGGERED:
            # Alarm bis zum Deaktivieren, auch mit einer Frist im Stand (Review 2026-12-14, CORE-4): die Alarmdauer gibt es seit 0.25.0 nicht
            # mehr, eine Frist kommt nur aus sehr alten oder beschädigten Ständen. Bis 2.17.x beendete sie den Alarm nach dem Neustart still.
            self.deadline = None
            self._set(AlarmControlPanelState.TRIGGERED)
        else:
            self.mode = None
            self.bypassed = set()
            self._set(AlarmControlPanelState.DISARMED)
