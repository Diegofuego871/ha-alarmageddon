"""
Messfehler im Batteriestand abfangen (seit 1.188.0, Wunsch des Nutzers 2026-12-09; Vorbild: battery_guard.py aus Device Panel 2.43.0).

Manche Sensoren melden zwischendurch einen unmöglichen Wert, zum Beispiel 76 % - 3 % - 74 % innerhalb weniger Minuten. Ein solcher Ausreisser
löste "Batterie schwach" aus und färbte den Sensor in Übersicht, Plan, Statusentität und Dashboard orange. Ein Sensor gilt erst als
"braucht Aufmerksamkeit", wenn er es wirklich tut. Darum entscheidet nicht der Wert, sondern die Geschwindigkeit des Abfalls:

- Verdächtig ist ein Abfall um mindestens JUMP_POINTS Punkte, der grösser ist, als eine Batterie seit der letzten glaubwürdigen Meldung
  verlieren kann (MAX_RATE Punkte je Minute plus MARGIN). Ein Akku, der einen Punkt je Minute verliert, und ein Sensor, der selten meldet,
  werden nie aufgehalten.
- Ein verdächtiger Stand wird gehalten: bis zur Bestätigung gilt überall der letzte glaubwürdige Stand. Bestätigt wird er durch eine weitere
  Meldung des Geräts mit passendem Wert (höchstens CONSISTENT Punkte Abstand), die mindestens CONFIRM_SECONDS nach der ersten kommt (auch dieselbe
  Zahl noch einmal: Home Assistant führt dafür `last_reported`), oder spätestens nach HOLD_SECONDS. Device Panel bestätigt schon nach 30 Minuten
  ohne neue Meldung; ein Sensor, der nur alle paar Stunden meldet, blieb so auf dem Ausreisser stehen.
- Kehrt der Stand vorher zurück (höchstens RECOVER Punkte unter dem glaubwürdigen), war es ein Messfehler: er fällt still weg.
- Ein Anstieg wird nie aufgehalten (Laden, Batteriewechsel).

Der Nutzer sieht davon nichts (Vorgabe des Nutzers): kein Protokoll, keine Meldung, nur eine Zeile im Debug-Log von Home Assistant. Der Stand
liegt in einer eigenen Ablage, damit ein Neustart mitten in einem gehaltenen Ausreisser ihn nicht als glaubwürdig übernimmt. Jeder Fehler hier
lässt den Wert, wie Home Assistant ihn meldet: eine Batterieanzeige darf nie etwas aufhalten.
"""

from __future__ import annotations

from datetime import datetime
import logging
import time
from typing import Any

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.storage import Store

from .const import DOMAIN

_LOGGER = logging.getLogger(__name__)

DATA_BATTERY_GUARD = f"{DOMAIN}_battery_guard"
BATTERY_GUARD_STORE_KEY = f"{DOMAIN}.battery_guard"

# Ein Abfall unter so vielen Punkten ist nie verdächtig (das Panel rechnet mit derselben Zahl: common.js BATTERY_JUMP)
JUMP_POINTS = 25.0
# Plausibler Höchstverbrauch in Punkten je Minute und fester Zuschlag
MAX_RATE = 2.0
MARGIN = 10.0
# Bestätigung eines gehaltenen Stands: eine weitere passende Meldung frühestens nach CONFIRM_SECONDS, sonst spätestens nach HOLD_SECONDS
CONFIRM_SECONDS = 600.0
HOLD_SECONDS = 6 * 3600.0
CONSISTENT = 10.0
# Ein Stand höchstens so viele Punkte unter dem glaubwürdigen gilt als zurückgekehrt (der gehaltene war ein Messfehler)
RECOVER = 15.0
# Ablage: höchstens so viele Batterien (ein Haus hat weit weniger), geschrieben gesammelt nach SAVE_DELAY Sekunden
MAX_ENTRIES = 2000
SAVE_DELAY = 60


def suspicious(previous: float, level: float, seconds: float) -> bool:
    """Ist der Abfall von previous auf level nach seconds Sekunden unglaubwürdig schnell?"""
    drop = previous - level
    if drop < JUMP_POINTS:
        return False
    return drop > MAX_RATE * max(seconds, 30.0) / 60.0 + MARGIN


def _percent(state: Any) -> float | None:
    try:
        value = float(state.state)
    except (AttributeError, TypeError, ValueError):
        return None
    return value if 0 <= value <= 100 else None


def _stamp(value: Any) -> float | None:
    return value.timestamp() if isinstance(value, datetime) else None


class _Entry:
    __slots__ = ("level", "at", "pending", "since", "seen", "last")

    def __init__(self, level: float, at: float) -> None:
        self.level = level  # letzter glaubwürdiger Stand
        self.at = at  # Zeitpunkt der Meldung dieses Stands
        self.pending: float | None = None  # gehaltener verdächtiger Stand
        self.since = 0.0  # Zeitpunkt seiner ersten Meldung
        self.seen = 0.0  # letzte verarbeitete Meldung (last_reported) und ihr Wert: jede Meldung zählt einmal
        self.last = level

    def dump(self) -> dict[str, Any]:
        out: dict[str, Any] = {"l": self.level, "a": self.at, "s": self.seen, "v": self.last}
        if self.pending is not None:
            out.update({"p": self.pending, "f": self.since})
        return out


class BatteryGuard:
    """Glaubwürdiger Batteriestand je Batteriesensor; alle Leser nutzen ihn gleich (Wartung, Statusentität, Panel, Plan, Verlauf)."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store = Store(hass, 1, BATTERY_GUARD_STORE_KEY)
        self._entries: dict[str, _Entry] = {}
        self._save_pending = False

    async def async_load(self) -> None:
        stored = await self._store.async_load()
        raw = stored.get("entries") if isinstance(stored, dict) else None
        if not isinstance(raw, dict):
            return
        for entity_id, item in list(raw.items())[:MAX_ENTRIES]:
            entry = _restore(entity_id, item)
            if entry is not None:
                self._entries[entity_id] = entry

    @callback
    def level(self, entity_id: str, state: Any, now: float | None = None) -> float | None:
        """Der glaubwürdige Stand zu einem Zustand in Prozent, None ohne Zahl von 0 bis 100. Wirft nie: im Zweifel gilt der Wert von Home Assistant."""
        value = _percent(state)
        if value is None:
            return None
        try:
            return self._level(entity_id, state, value, time.time() if now is None else now)
        except Exception:  # noqa: BLE001 - eine Anzeige darf nie etwas aufhalten
            _LOGGER.exception("Battery guard failed for %s", entity_id)
            return value

    def known(self, entity_id: str) -> float | None:
        """Der zuletzt glaubwürdige Stand, ohne einen Zustand zu lesen (nur Tests; das Panel bekommt `battery_levels` über `credible`)."""
        entry = self._entries.get(entity_id)
        return entry.level if entry else None

    def _level(self, entity_id: str, state: Any, value: float, now: float) -> float:
        changed = _stamp(getattr(state, "last_updated", None)) or now
        reported = max(_stamp(getattr(state, "last_reported", None)) or changed, changed)
        entry = self._entries.get(entity_id)
        if entry is None:
            if len(self._entries) < MAX_ENTRIES:
                entry = self._entries[entity_id] = _Entry(value, reported)
                entry.seen = reported
                self._save()
            return value
        if reported > entry.seen or (reported == entry.seen and value != entry.last):
            entry.seen, entry.last = reported, value
            self._process(entity_id, entry, value, changed, reported)
        if entry.pending is not None and now - entry.since >= HOLD_SECONDS:
            self._accept(entity_id, entry, entry.pending, now, "unchanged for hours")
        return entry.level

    def _process(self, entity_id: str, entry: _Entry, value: float, changed: float, reported: float) -> None:
        if entry.pending is None:
            if suspicious(entry.level, value, changed - entry.at):
                entry.pending, entry.since = value, changed
                _LOGGER.debug("Battery %s: %s %% after %s %% held until confirmed", entity_id, round(value), round(entry.level))
                self._confirm(entity_id, entry, value, reported)
                self._save()
                return
            entry.level, entry.at = value, reported
            self._save()
            return
        if value >= entry.level - RECOVER:
            _LOGGER.debug("Battery %s: %s %% discarded as a measuring error, back at %s %%", entity_id, round(entry.pending), round(value))
            entry.pending = None
            entry.level, entry.at = value, reported
        elif abs(value - entry.pending) <= CONSISTENT:
            entry.pending = value
            self._confirm(entity_id, entry, value, reported)
        else:
            # Ein anderer tiefer Wert: von vorn, ab dieser Meldung
            entry.pending, entry.since = value, changed
        self._save()

    def _confirm(self, entity_id: str, entry: _Entry, value: float, reported: float) -> None:
        if reported - entry.since >= CONFIRM_SECONDS:
            self._accept(entity_id, entry, value, reported, "another report")

    def _accept(self, entity_id: str, entry: _Entry, value: float, at: float, how: str) -> None:
        _LOGGER.debug("Battery %s: %s %% confirmed (%s), before %s %%", entity_id, round(value), how, round(entry.level))
        entry.level, entry.at, entry.pending = value, at, None
        self._save()

    def _save(self) -> None:
        # Ein offener Schreibauftrag genügt (Review 2026-12-14): async_delay_save verschiebt den Termin bei jedem Aufruf neu. Las das offene
        # Panel oder die Statusentität alle 30 s einen neuen Bericht, wurde erst beim Beenden geschrieben, nach einem Absturz nie
        if self._save_pending:
            return
        self._save_pending = True
        self._store.async_delay_save(self._data_for_save, SAVE_DELAY)

    def _data_for_save(self) -> dict[str, Any]:
        self._save_pending = False
        return {"entries": {k: e.dump() for k, e in self._entries.items()}}


def _restore(entity_id: Any, item: Any) -> _Entry | None:
    """Ein Eintrag der Ablage, jeder Wert einzeln geprüft; ein beschädigter fällt weg (dann gilt die nächste Meldung)."""
    if not isinstance(entity_id, str) or not entity_id.startswith("sensor.") or not isinstance(item, dict):
        return None
    numbers = {k: item.get(k) for k in ("l", "a", "s", "p", "f", "v")}
    if any(v is not None and (isinstance(v, bool) or not isinstance(v, (int, float))) for v in numbers.values()):
        return None
    if numbers["l"] is None or numbers["a"] is None or not 0 <= numbers["l"] <= 100:
        return None
    entry = _Entry(float(numbers["l"]), float(numbers["a"]))
    entry.seen = float(numbers["s"] or numbers["a"])
    entry.last = float(numbers["v"]) if numbers["v"] is not None and 0 <= numbers["v"] <= 100 else entry.level
    if numbers["p"] is not None and numbers["f"] is not None and 0 <= numbers["p"] <= 100:
        entry.pending, entry.since = float(numbers["p"]), float(numbers["f"])
    return entry


def get(hass: HomeAssistant) -> BatteryGuard:
    guard = hass.data.get(DATA_BATTERY_GUARD)
    if guard is None:
        guard = hass.data[DATA_BATTERY_GUARD] = BatteryGuard(hass)
    return guard


async def async_get(hass: HomeAssistant) -> BatteryGuard:
    """Den Wächter einmal mit seiner Ablage laden (beim Laden der ersten Anlage)."""
    guard = hass.data.get(DATA_BATTERY_GUARD)
    if guard is None:
        guard = BatteryGuard(hass)
        await guard.async_load()
        hass.data[DATA_BATTERY_GUARD] = guard
    return guard


@callback
def credible(hass: HomeAssistant, entity_id: str, state: Any) -> float | None:
    """Kurzform für die Leser: der glaubwürdige Stand eines Batteriesensors."""
    return get(hass).level(entity_id, state)


def despike(points: list[tuple[datetime, float]]) -> list[tuple[datetime, float]]:
    """
    Dieselbe Regel für einen Verlauf (Zeit, Wert): ein verdächtiger Abfall, auf den der Stand innerhalb einer Stunde zurückkehrt, ist ein
    Ausreisser und fällt weg; ein Abfall ohne Rückkehr bleibt. Für die Grafik "Batterie" der Sensoransicht und die Prognose (sonst zählte der
    Anstieg nach dem Ausreisser als Batteriewechsel).
    """
    out: list[tuple[datetime, float]] = []
    i, n = 0, len(points)
    while i < n:
        when, value = points[i]
        if out and suspicious(out[-1][1], value, (when - out[-1][0]).total_seconds()):
            base = out[-1][1]
            k = i
            while k < n and (points[k][0] - when).total_seconds() <= 3600 and points[k][1] < base - RECOVER:
                k += 1
            if k < n and (points[k][0] - when).total_seconds() <= 3600:
                i = k  # Rückkehr gefunden: die Zwischenwerte fallen weg
                continue
        out.append((when, value))
        i += 1
    return out
