"""
Ereignisprotokoll einer Anlage: Zustandswechsel mit Auslöser und Person.

Der Server speichert nur Daten (Zustand, Modus, Sensor, Person), keine
Texte: das Panel formuliert sie in der Sprache von HA.
"""

from __future__ import annotations

import json
from datetime import timedelta

from typing import Any

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import EVENTS_KEEP, EVENTS_STORE_KEY, KEEP_DAYS, LOG_BACKUP_TEXT_MAX
from .controller import AlarmController


def _store(hass: HomeAssistant, entry_id: str) -> Store:
    return Store(hass, 1, f"{EVENTS_STORE_KEY}.{entry_id}")


def plain(value: Any, depth: int = 0) -> Any:
    """
    Ein Wert eines Protokolleintrags aus einem Backup: nur JSON-Werte, Texte, Listen und Tiefe begrenzt. Wirft ValueError bei allem anderen. Die Datei
    kann von irgendwoher kommen; das Panel zeigt diese Werte nur als Text.
    """
    if value is None or isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        if value != value or value in (float("inf"), float("-inf")):
            raise ValueError
        return value
    if isinstance(value, str):
        if len(value) > LOG_BACKUP_TEXT_MAX:
            raise ValueError
        return value
    if depth >= 4:
        raise ValueError
    if isinstance(value, list):
        if len(value) > 100:
            raise ValueError
        return [plain(item, depth + 1) for item in value]
    if isinstance(value, dict):
        if len(value) > 40 or not all(isinstance(key, str) and 0 < len(key) <= 40 for key in value):
            raise ValueError
        return {key: plain(item, depth + 1) for key, item in value.items()}
    raise ValueError


def iso_time(value: Any) -> bool:
    return isinstance(value, str) and len(value) <= 40 and dt_util.parse_datetime(value) is not None


def valid_backup_events(raw: Any) -> list[dict[str, Any]]:
    """Ereignisse aus einem Backup (1.121.0): ungültige Einträge fallen weg (das Protokoll ist Zusatz, ein Backup scheitert nie daran), höchstens EVENTS_KEEP."""
    out: list[dict[str, Any]] = []
    # Höchstens doppelt so viele Einträge ansehen, wie ein Backup trägt (Review 2026-12-14, WS-8): die Prüfung läuft im Event-Loop, Millionen
    # leerer Einträge hielten Home Assistant Sekunden an; ein echtes Backup hat nie mehr als EVENTS_KEEP
    for item in raw[: 2 * EVENTS_KEEP] if isinstance(raw, list) else []:
        if len(out) >= EVENTS_KEEP:
            break
        if not isinstance(item, dict) or not iso_time(item.get("t")):
            continue
        try:
            out.append(plain(item))
        except (ValueError, RecursionError):
            continue
    return out


class EventLog:
    def __init__(self, hass: HomeAssistant, entry_id: str, controller: AlarmController) -> None:
        self.hass = hass
        self._ctl = controller
        self._store = _store(hass, entry_id)
        self.events: list[dict[str, Any]] = []
        # Zähler der Änderungen: das Panel fragt alle 5 s und bekommt nur bei einem neuen Stand wieder alles (websocket "log")
        self.rev = 0
        self._last_state: str | None = None
        self._unsub = None
        self._unsub_events = None

    async def async_load(self) -> None:
        data = await self._store.async_load()
        if isinstance(data, list):
            self.events = [e for e in data if isinstance(e, dict)]
            self._prune()

    def _prune(self) -> None:
        """Ereignisse, die älter als ein Jahr sind, verwerfen (neueste zuerst; die Zeiten sind ISO in UTC und lassen sich so vergleichen)."""
        limit = (dt_util.utcnow() - timedelta(days=KEEP_DAYS)).isoformat()
        self.events[:] = [e for e in self.events if str(e.get("t") or limit) >= limit][:EVENTS_KEEP]

    @callback
    def async_start(self) -> None:
        # Erst nach der Wiederherstellung: der wiederhergestellte Zustand ist kein neues Ereignis
        self._last_state = str(self._ctl.state)
        self._unsub = self._ctl.add_listener(self._on_change)
        self._unsub_events = self._ctl.add_event_listener(self._on_event)

    @callback
    def _on_change(self) -> None:
        state = str(self._ctl.state)
        if state == self._last_state:
            return
        self._last_state = state
        event = {"t": dt_util.utcnow().isoformat(), "state": state, "mode": self._ctl.mode, "by": self._ctl.changed_by}
        if state in ("pending", "triggered") and self._ctl.triggered_by:
            event["sensor"] = self._ctl.triggered_by
        self._add(event)

    @callback
    def _on_event(self, kind: str, data: dict[str, Any]) -> None:
        """Ereignisse ohne Zustandswechsel, zum Beispiel ein Sensor fällt im scharfen Zustand aus."""
        self._add({"t": dt_util.utcnow().isoformat(), "kind": kind, "state": str(self._ctl.state), "mode": self._ctl.mode, **data})

    @callback
    def _add(self, event: dict[str, Any]) -> None:
        self.events.insert(0, event)
        self._prune()
        self.rev += 1
        # Selten (nur bei Zustandswechseln): verzögertes Speichern genügt, es wird nie dauernd verschoben
        self._store.async_delay_save(lambda: self.events, 1)

    @callback
    def async_import(self, events: list[dict[str, Any]]) -> int:
        """
        Ereignisse aus einem Backup dazunehmen (1.121.0): nur, was noch nicht da ist; nichts Vorhandenes fällt weg (ausser über die üblichen Grenzen:
        ein Jahr, EVENTS_KEEP). Ergebnis: Zahl der neuen Einträge.
        """
        known = {json.dumps(e, sort_keys=True, default=str) for e in self.events}
        new = [e for e in events if json.dumps(e, sort_keys=True, default=str) not in known]
        if not new:
            return 0
        self.events = sorted([*self.events, *new], key=lambda e: str(e.get("t") or ""), reverse=True)
        self._prune()
        self.rev += 1
        self._store.async_delay_save(lambda: self.events, 1)
        return len(new)

    async def async_stop(self) -> None:
        for unsub in (self._unsub, self._unsub_events):
            if unsub:
                unsub()
        self._unsub = None
        self._unsub_events = None
        # Sofort schreiben verwirft den geplanten Termin; sonst legte er die Datei nach dem Entfernen neu an (LEARNINGS)
        await self._store.async_save(self.events)


async def async_remove_events(hass: HomeAssistant, entry_id: str) -> None:
    await _store(hass, entry_id).async_remove()
