"""
Vorfälle der Überwachung (1.130.0, Wunsch und Entscheide des Nutzers vom 2026-12-03).

Löst eine Regel der Überwachung aus, hält die Anlage das als Vorfall fest: Beginn, Ende, Sensor, Grenze, erster, höchster und tiefster Wert, dazu
die Werte während des Vorfalls für eine kleine Grafik. Ein Vorfall ist **kein Alarm**: er steht im Protokoll in einem eigenen Reiter, hat ein
eigenes "gelesen/ungelesen" und einen orangen Kreis im Kopf, nie den roten des Alarms, und er löst nie etwas aus.

Die Vorfälle sind Zusatz zur Überwachung: jede Methode, die die Überwachung aufruft (`begin`, `update`, `sample`, `end`), fängt alles ab. Ein Fehler hier hält
nie eine Regel, einen Schritt oder eine Meldung auf.
"""

from __future__ import annotations

import asyncio
from datetime import timedelta
import logging
from typing import Any

from homeassistant.const import EVENT_HOMEASSISTANT_FINAL_WRITE
from homeassistant.core import CALLBACK_TYPE, Event, HassJob, HomeAssistant, callback
from homeassistant.helpers.event import async_call_later
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import INCIDENT_LIMITS_MAX, INCIDENT_SAMPLES_MAX, INCIDENTS_KEEP, INCIDENTS_OPEN_STORE_KEY, INCIDENTS_STORE_KEY, KEEP_DAYS, LOG_BACKUP_TEXT_MAX

_LOGGER = logging.getLogger(__name__)

SAVE_DELAY = 2  # Sekunden: so spät steht eine Änderung höchstens auf der Platte
END_REASONS = ("ok", "removed", "lost")
KINDS = ("value", "state")


def _store(hass: HomeAssistant, entry_id: str) -> Store:
    # Serialisiert im Executor, wie die Ablage der laufenden: beide bekommen eine eigene Kopie (_snapshot)
    return Store(hass, 1, f"{INCIDENTS_STORE_KEY}.{entry_id}", serialize_in_event_loop=False)


def _open_store(hass: HomeAssistant, entry_id: str) -> Store:
    """Die laufenden Vorfälle allein (siehe INCIDENTS_OPEN_STORE_KEY)."""
    return Store(hass, 1, f"{INCIDENTS_OPEN_STORE_KEY}.{entry_id}", serialize_in_event_loop=False)


async def async_remove_incidents(hass: HomeAssistant, entry_id: str) -> None:
    await _store(hass, entry_id).async_remove()
    await _open_store(hass, entry_id).async_remove()


def _iso(value: Any) -> bool:
    return isinstance(value, str) and len(value) <= 40 and dt_util.parse_datetime(value) is not None


def _text(value: Any, limit: int = LOG_BACKUP_TEXT_MAX) -> str:
    return value[:limit] if isinstance(value, str) else ""


def _number(value: Any) -> float | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    number = float(value)
    return number if number == number and number not in (float("inf"), float("-inf")) else None


OPS = ("above", "below", "outside")


def _margin(value: Any) -> float | None:
    """Rückkehr-Spanne der Regel beim Auslösen: eine Zahl ab 0, sonst None (ältere Vorfälle kennen sie nicht; dann fehlt die Linie "In Ordnung")."""
    number = _number(value)
    return number if number is not None and 0 <= number <= 1e9 else None


def _limit_entry(item: Any) -> list[Any] | None:
    """Ein Eintrag im Verlauf der Grenze: [Zeit, Grenze als Text, Art der Grenze, Rückkehr-Spanne], jedes Feld geprüft wie am Vorfall selbst."""
    if not isinstance(item, list) or len(item) != 4 or not _iso(item[0]) or not isinstance(item[1], str) or len(item[1]) > 64:
        return None
    return [item[0], item[1], item[2] if item[2] in OPS else "", _margin(item[3])]


def _trim_limits(limits: list[list[Any]]) -> list[list[Any]]:
    """Höchstens INCIDENT_LIMITS_MAX Einträge: der Anfang bleibt (sonst fehlte der Grafik die Grenze am Beginn), die ältesten mittleren fallen weg."""
    return limits if len(limits) <= INCIDENT_LIMITS_MAX else [limits[0], *limits[-(INCIDENT_LIMITS_MAX - 1):]]


def valid_incident(raw: Any) -> dict[str, Any] | None:
    """
    Ein Vorfall aus Ablage oder Backup: jedes Feld einzeln geprüft, Unbekanntes fällt weg; None, wenn Kennung oder Beginn fehlen. Die Datei eines
    Backups kann von irgendwoher kommen; das Panel zeigt Texte nur als Text und rechnet nur mit Zahlen.
    """
    if not isinstance(raw, dict) or not _iso(raw.get("start")) or not isinstance(raw.get("id"), str) or not 0 < len(raw["id"]) <= 64:
        return None
    samples: list[list[Any]] = []
    for item in raw.get("samples") if isinstance(raw.get("samples"), list) else []:
        if len(samples) >= INCIDENT_SAMPLES_MAX:
            break
        if isinstance(item, list) and len(item) == 2 and _iso(item[0]) and _number(item[1]) is not None:
            samples.append([item[0], _number(item[1])])
    end = raw.get("end") if _iso(raw.get("end")) else None
    limits = [entry for entry in (_limit_entry(item) for item in (raw.get("limits") if isinstance(raw.get("limits"), list) else [])[:INCIDENT_LIMITS_MAX * 4]) if entry is not None]
    incident = {
        "id": raw["id"],
        "rule_id": _text(raw.get("rule_id"), 64),
        "rule": _text(raw.get("rule")),
        "entity_id": _text(raw.get("entity_id"), 255),
        "sensor": _text(raw.get("sensor")),
        "kind": raw.get("kind") if raw.get("kind") in KINDS else "state",
        "unit": _text(raw.get("unit"), 32),
        "limit": _text(raw.get("limit"), 64),
        "op": raw.get("op") if raw.get("op") in OPS else "",
        "margin": _margin(raw.get("margin")),
        "start": raw["start"],
        "end": end,
        "reason": raw.get("reason") if raw.get("reason") in END_REASONS and end else None,
        "value": _text(raw.get("value"), 64),
        "value_end": _text(raw.get("value_end"), 64),
        "high": _number(raw.get("high")),
        "low": _number(raw.get("low")),
        "samples": samples,
        "seen": raw.get("seen") is not False,
    }
    if limits:
        # Nur, wenn die Grenze während des Vorfalls geändert wurde (1.156.0); ein älterer Vorfall bleibt ohne das Feld, wie er war
        incident["limits"] = _trim_limits(limits)
    return incident


def valid_backup_incidents(raw: Any) -> list[dict[str, Any]]:
    """Vorfälle aus einem Backup: nur beendete, ungültige fallen weg (das Backup bleibt gültig), höchstens INCIDENTS_KEEP."""
    out: list[dict[str, Any]] = []
    # Höchstens doppelt so viele ansehen, wie ein Backup trägt (Review 2026-12-14, WS-8, wie die Ereignisse)
    for item in raw[: 2 * INCIDENTS_KEEP] if isinstance(raw, list) else []:
        if len(out) >= INCIDENTS_KEEP:
            break
        incident = valid_incident(item)
        if incident is not None and incident["end"] is not None:
            out.append(incident)
    return out


def _merge_open(incidents: list[dict[str, Any]], running: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """
    Die laufenden Vorfälle aus ihrer eigenen Ablage zu den übrigen legen (wie recording._merge_open). Steht derselbe Vorfall dort schon beendet, gilt
    der beendete: die Hauptablage geht beim Beenden zuerst auf die Platte. Ein offener Stand in der Hauptablage (Versionen bis 2.39.1 schrieben den
    laufenden dorthin) ist älter als der aus der eigenen Ablage. Je Regel läuft höchstens ein Vorfall.
    """
    out = list(incidents)
    for incident in running:
        same = next((index for index, i in enumerate(out) if i["id"] == incident["id"]), None)
        if same is not None:
            if out[same]["end"] is None:
                out[same] = incident
        elif not any(i["end"] is None and i["rule_id"] == incident["rule_id"] for i in out):
            out.append(incident)
    return sorted(out, key=lambda i: _neg(i["start"]))


class MonitorIncidents:
    """Die Vorfälle der Überwachung einer Anlage, neueste zuerst."""

    def __init__(self, hass: HomeAssistant, entry_id: str) -> None:
        self.hass = hass
        self._store = _store(hass, entry_id)
        self._open_store = _open_store(hass, entry_id)
        self.incidents: list[dict[str, Any]] = []
        self.rev = 0  # Zähler der Änderungen: spart dem Panel die ganze Antwort, solange nichts dazukam
        # Schreiben wie bei den Alarmen (recording._schedule): ein Termin SAVE_DELAY nach der ersten ungeschriebenen Änderung. `_dirty_all`: auch die
        # beendeten Vorfälle (Hauptablage), sonst nur die laufenden
        self._dirty_all = False
        self._unsub_save: CALLBACK_TYPE | None = None
        self._unsub_final: CALLBACK_TYPE | None = None
        self._write_lock = asyncio.Lock()  # nie ein älterer Stand nach einem neueren

    async def async_load(self) -> None:
        data = await self._store.async_load()
        incidents = [item for item in (valid_incident(raw) for raw in data) if item is not None] if isinstance(data, list) else []
        try:
            stored = await self._open_store.async_load()
        except Exception:  # noqa: BLE001 - eine beschädigte Ablage der laufenden Vorfälle lässt die übrigen, wie sie sind
            _LOGGER.warning("The stored running monitoring incidents could not be read and are ignored")
            stored = None
        if stored is not None:
            running = [item for item in (valid_incident(raw) for raw in (stored if isinstance(stored, list) else [])) if item is not None and item["end"] is None]
            incidents = _merge_open(incidents, running)
            if not running or any(all(i is not own for i in incidents) for own in running):
                self._schedule()  # sie nennt einen beendeten oder ungültigen Vorfall: beim nächsten Schreiben stimmt sie wieder
        self.incidents = incidents
        self._prune()

    def _prune(self) -> None:
        """Vorfälle, die vor mehr als einem Jahr begannen, verwerfen; ein laufender bleibt immer."""
        limit = (dt_util.utcnow() - timedelta(days=KEEP_DAYS)).isoformat()
        self.incidents[:] = [i for i in self.incidents if i["end"] is None or i["start"] >= limit][:INCIDENTS_KEEP]

    def _changed(self, running_only: bool = False) -> None:
        """`running_only`: nur ein laufender Vorfall hat sich geändert (Review PERF-02); geschrieben wird nur er, nie alle Vorfälle der Anlage."""
        self.rev += 1
        self._dirty_all = self._dirty_all or not running_only
        self._schedule()

    @callback
    def _schedule(self) -> None:
        # Nur einen Termin planen (1.141.0, wie recording._schedule): verschöbe ihn jede Änderung, schöbe ein Sensor, der jede Sekunde einen neuen Wert
        # liefert, das Schreiben eines laufenden Vorfalls bis zu seinem Ende hinaus (Strom weg: verloren)
        if self._unsub_save is None:
            self._unsub_save = async_call_later(self.hass, SAVE_DELAY, HassJob(self._write_due, "alarmageddon monitoring incidents", cancel_on_shutdown=True))
        if self._unsub_final is None:
            self._unsub_final = self.hass.bus.async_listen_once(EVENT_HOMEASSISTANT_FINAL_WRITE, self._final_write)

    @callback
    def _write_due(self, _now: Any = None) -> None:
        self._unsub_save = None
        self.hass.async_create_task(self._async_write(*self._snapshot()), "alarmageddon monitoring incidents")

    def _snapshot(self) -> tuple[list[dict[str, Any]] | None, list[dict[str, Any]]]:
        """
        Eigene Kopien für die Ablagen: (die beendeten oder None: unverändert, die laufenden). Ein beendeter Vorfall ändert nur noch Schlüssel der
        obersten Ebene; beim laufenden kommen Werte dazu, seine Liste wird mitkopiert.
        """
        everything, self._dirty_all = self._dirty_all, False
        done = [dict(i) for i in self.incidents if i["end"] is not None] if everything else None
        return done, [{**i, "samples": list(i["samples"])} for i in self.incidents if i["end"] is None]

    async def _async_write(self, done: list[dict[str, Any]] | None, running: list[dict[str, Any]]) -> None:
        async with self._write_lock:
            # Zuerst die beendeten: endet ein Vorfall, steht er dort, bevor er aus der Ablage der laufenden verschwindet
            if done is not None:
                await self._store.async_save(done)
            if running:
                await self._open_store.async_save(running)
            else:
                await self._open_store.async_remove()

    async def _final_write(self, _event: Event) -> None:
        """Home Assistant wird beendet: schreiben, was noch nicht auf der Platte steht."""
        self._unsub_final = None  # hat schon gefeuert: nie mehr abmelden
        if self._unsub_save is not None:
            self._unsub_save()
            self._unsub_save = None
            await self._async_write(*self._snapshot())

    async def async_flush(self) -> None:
        """Beim Entladen der Anlage sofort alles schreiben; ein geplanter Termin und das Schreiben beim Beenden entfallen damit."""
        for unsub in (self._unsub_save, self._unsub_final):
            if unsub is not None:
                unsub()
        self._unsub_save = self._unsub_final = None
        self._dirty_all = True
        await self._async_write(*self._snapshot())

    # ----- Abfragen -----

    def public(self) -> list[dict[str, Any]]:
        return self.incidents

    def get(self, incident_id: str) -> dict[str, Any] | None:
        """Ein Vorfall nach seiner Kennung (für den Verlauf zum Vergleich, 1.146.0), sonst None."""
        return next((i for i in self.incidents if i.get("id") == incident_id), None)

    def open_for(self, rule_id: str) -> dict[str, Any] | None:
        return next((i for i in self.incidents if i["end"] is None and i["rule_id"] == rule_id), None)

    @property
    def unseen(self) -> dict[str, Any] | None:
        """Der neueste Vorfall, den noch niemand gesehen hat (für die ganze Anlage; Panel: oranger Kreis im Kopf), sonst None."""
        return next((i for i in self.incidents if i["seen"] is False), None)

    # ----- Aufrufe der Überwachung: fangen alles ab -----

    @callback
    def begin(self, rule: dict[str, Any], values: dict[str, Any], now: str) -> None:
        try:
            rule_id = str(rule.get("id") or "")
            if self.open_for(rule_id) is not None:
                return  # die Regel lief schon (Neuladen der Anlage): derselbe Vorfall geht weiter
            taken = {i["id"] for i in self.incidents}
            incident_id = now
            count = 1
            while incident_id in taken:
                count += 1
                incident_id = f"{now}-{count}"
            first = _number(values.get("number"))
            self.incidents.insert(0, {
                "id": incident_id, "rule_id": rule_id[:64], "rule": _text(rule.get("name")), "entity_id": _text(values.get("entity"), 255),
                "sensor": _text(values.get("sensor")), "kind": "value" if values.get("kind") == "value" else "state", "unit": _text(values.get("unit"), 32),
                "limit": _text(values.get("limit"), 64), "op": values.get("op") if values.get("op") in OPS else "", "margin": _margin(values.get("margin")), "start": now, "end": None, "reason": None, "value": _text(values.get("value"), 64), "value_end": "",
                "high": first, "low": first, "samples": [[now, first]] if first is not None else [], "seen": False,
            })
            count = len(self.incidents)
            self._prune()
            self._changed(running_only=len(self.incidents) == count)  # fiel ein alter Vorfall weg, auch die Hauptablage
        except Exception:  # noqa: BLE001 - Zusatz: die Regel läuft immer weiter
            _LOGGER.exception("Recording a monitoring incident failed")

    @callback
    def update(self, rule_id: str, values: dict[str, Any], now: str) -> None:
        """
        Die Regel eines offenen Vorfalls wurde geändert (1.156.0, Entscheid des Nutzers 2026-12-05, Variante B "mit Verlauf"): die Überwachung rechnet
        nach dem Neuladen mit der neuen Grenze, Art der Grenze oder Rückkehr-Spanne, also muss der Vorfall sie auch kennen, sonst zeichnet die Grafik
        falsche Linien. Oben steht immer die geltende Grenze, `limits` hält den Anfang und jede Änderung mit ihrem Zeitpunkt fest.
        """
        try:
            incident = self.open_for(rule_id)
            if incident is None:
                return
            entity = _text(values.get("entity"), 255)
            if incident["entity_id"] and entity != incident["entity_id"]:
                return  # ein anderer Sensor: seine Grenze gehört nicht in die Grafik dieses Vorfalls
            if ("value" if values.get("kind") == "value" else "state") != incident["kind"]:
                return
            limit = _text(values.get("limit"), 64)
            op = values.get("op") if values.get("op") in OPS else ""
            margin = _margin(values.get("margin"))
            # Vorfälle vor 1.148.0 kennen Art und Spanne nicht: fehlende Angaben sind keine Änderung, nur die Grenze selbst zählt dort
            changed = limit != incident["limit"] or (incident["op"] != "" and op != incident["op"]) or (incident["margin"] is not None and margin != incident["margin"])
            if not changed:
                return
            limits = incident.get("limits") if isinstance(incident.get("limits"), list) and incident.get("limits") else [[incident["start"], incident["limit"], incident["op"], incident["margin"]]]
            incident["limits"] = _trim_limits([*limits, [now, limit, op, margin]])
            incident["limit"], incident["op"], incident["margin"] = limit, op, margin
            self._changed(running_only=True)
        except Exception:  # noqa: BLE001 - Zusatz: die Regel läuft mit der neuen Grenze weiter
            _LOGGER.exception("Updating the limit of a monitoring incident failed")

    @callback
    def sample(self, rule_id: str, value: float | None, now: str) -> None:
        """Ein neuer Wert des auslösenden Sensors während des Vorfalls: höchster und tiefster Wert, dazu ein Punkt der Grafik."""
        try:
            incident = self.open_for(rule_id)
            number = _number(value)
            if incident is None or number is None:
                return
            samples = incident["samples"]
            if len(samples) >= 2 and samples[-1][1] == number:
                # Derselbe Wert wie zuletzt (1.141.0): die Stufenlinie der Grafik läuft ohnehin waagrecht bis jetzt oder bis zum Ende, ein weiterer Punkt
                # zeichnet nichts anderes; höchster und tiefster Wert bleiben. Mit nur einem Punkt kommt er dazu: erst ab zwei Punkten gibt es die Grafik
                return
            incident["high"] = number if incident["high"] is None else max(incident["high"], number)
            incident["low"] = number if incident["low"] is None else min(incident["low"], number)
            samples.append([now, number])
            if len(samples) > INCIDENT_SAMPLES_MAX:
                # Jeden zweiten Punkt behalten (Anfang und Ende immer): ein langer Vorfall wächst nie ohne Grenze
                incident["samples"] = [*samples[:-1:2], samples[-1]]
            self._changed(running_only=True)
        except Exception:  # noqa: BLE001
            _LOGGER.exception("Recording a value of a monitoring incident failed")

    @callback
    def end(self, rule_id: str, values: dict[str, Any] | None, now: str, reason: str = "ok") -> None:
        try:
            incident = self.open_for(rule_id)
            if incident is None:
                return
            last = _number((values or {}).get("number"))
            if last is not None:
                incident["samples"].append([now, last])
            incident["end"] = now
            incident["reason"] = reason if reason in END_REASONS else "ok"
            incident["value_end"] = _text((values or {}).get("value"), 64)
            self._changed()
        except Exception:  # noqa: BLE001
            _LOGGER.exception("Closing a monitoring incident failed")

    @callback
    def close_except(self, running: set[str], now: str, reason: str) -> None:
        """Offene Vorfälle, deren Regel nicht mehr läuft (gelöscht, ausgeschaltet, Stand verloren), beenden."""
        for incident in [i for i in self.incidents if i["end"] is None and i["rule_id"] not in running]:
            self.end(incident["rule_id"], None, now, reason)

    # ----- Gelesen, Löschen, Backup -----

    @callback
    def async_mark_seen(self, incident_id: str, seen: bool = True) -> str:
        """
        Wie bei den Alarmen: "gelesen" gilt für den Vorfall und alle älteren, "ungelesen" nur für ihn. Ergebnis "ok" oder "not_found".
        """
        own = next((i for i in self.incidents if i["id"] == incident_id), None)
        if own is None:
            return "not_found"
        changed = False
        for incident in self.incidents:
            if seen and incident["start"] <= own["start"] and incident["seen"] is not True:
                incident["seen"] = True
                changed = True
            elif not seen and incident is own and incident["seen"] is not False:
                incident["seen"] = False
                changed = True
        if changed:
            self._changed()
        return "ok"

    @callback
    def async_delete(self, incident_id: str) -> str:
        """Einen beendeten Vorfall löschen. Ergebnis "ok", "not_found" oder "running" (ein laufender Vorfall bleibt)."""
        incident = next((i for i in self.incidents if i["id"] == incident_id), None)
        if incident is None:
            return "not_found"
        if incident["end"] is None:
            return "running"
        self.incidents.remove(incident)
        self._changed()
        return "ok"

    def export(self) -> list[dict[str, Any]]:
        """Für das Backup: nur beendete Vorfälle (ein laufender wird noch geschrieben), als Kopie."""
        return [{**i, "samples": [list(s) for s in i["samples"]], **({"limits": [list(x) for x in i["limits"]]} if i.get("limits") else {})} for i in self.incidents if i["end"] is not None]

    @callback
    def async_import(self, incidents: list[dict[str, Any]]) -> int:
        """Aus einem Backup dazunehmen, was fehlt: nie ersetzen, nie löschen; zurückgeholte Vorfälle gelten als gesehen. Ergebnis: Anzahl neuer."""
        known = {i["id"] for i in self.incidents}
        added = [{**i, "seen": True} for i in incidents if i["id"] not in known]
        if not added:
            return 0
        self.incidents = sorted([*self.incidents, *added], key=lambda i: (i["end"] is not None, _neg(i["start"])))
        self._prune()
        self._changed()
        return len(added)


def _neg(start: str) -> float:
    when = dt_util.parse_datetime(start)
    return -(when.timestamp() if when is not None else 0.0)
