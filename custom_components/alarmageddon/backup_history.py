"""
Verlauf im Backup (Entscheid des Nutzers 2026-12-05, "Variante A"): was die drei gemeinsamen Ablagen aufbewahren, gehört ins Alarmageddon-Backup.

- `stats`: Statistik der Sensoren (`sensor_history.SensorStats`, Stundenwerte, 30 Tage),
- `reception`: Empfangsverlauf (`reception.ReceptionLog`, abgeschlossene Blöcke und Stunden, rund 31 Tage),
- `healthlog`: Protokoll der HealthCheck-Dienste (`healthcheck_log.HealthLog`, Aufrufe, Stunden, Tage, Ereignisse, bis ein Jahr).

Nicht dabei: Befunde des Selbsttests und der Zustand der Dienste (sie beschreiben jetzt), der Zustand der Anlagen, der Wartungsstand, Stand und
Protokoll der Empfangsprüfung.

Der Verlauf ist Zusatz, beim Erstellen wie beim Wiederherstellen: ein Fehler steht im Log (ohne Inhalt) und hält nie das Backup oder das
Wiederherstellen der Einstellungen auf. Wiederherstellen ergänzt nur, was fehlt; nichts Vorhandenes wird ersetzt oder gelöscht, danach gelten die
gewohnten Fristen der Ablagen. Jeder Wert aus einer Datei wird einzeln geprüft (`valid_history`), im Executor: ein Verlauf kann viele tausend
Zeilen haben.
"""

from __future__ import annotations

from datetime import date, datetime
import logging
import time
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.json import json_bytes
from homeassistant.util import dt as dt_util

from .const import BACKUP_HISTORY_MAX_BYTES, DATA_HEALTHCHECK, DATA_RECEPTION
from .healthcheck_log import valid_backup_healthlog
from .reception import valid_backup_reception
from .sensor_history import DATA_STATS, valid_backup_stats
from .settings import async_get_settings

_LOGGER = logging.getLogger(__name__)

TRIM_ROUNDS = 12  # so oft wird höchstens gekürzt; reicht es dann nicht, bleibt der Verlauf leer (nie ein Fehler)


async def async_collect(hass: HomeAssistant) -> dict[str, Any]:
    """
    Der Verlauf für ein Backup als eigene Kopie. Jeder Teil für sich: scheitert einer, fehlt nur er. Grosse Kopien geben den Event-Loop
    zwischendurch frei, das Messen und Kürzen läuft im Executor.
    """
    out: dict[str, Any] = {}
    try:
        if (stats := hass.data.get(DATA_STATS)) is not None:
            out["stats"] = await stats.async_export()
    except Exception as err:  # noqa: BLE001 - der Verlauf ist Zusatz
        _LOGGER.warning("The sensor statistics could not be added to the backup (%s)", type(err).__name__)
    try:
        if (reception := hass.data.get(DATA_RECEPTION)) is not None:
            out["reception"] = reception.export()
    except Exception as err:  # noqa: BLE001 - der Verlauf ist Zusatz
        _LOGGER.warning("The reception history could not be added to the backup (%s)", type(err).__name__)
    try:
        if (healthcheck := hass.data.get(DATA_HEALTHCHECK)) is not None:
            out["healthlog"] = healthcheck.log.export()
    except Exception as err:  # noqa: BLE001 - der Verlauf ist Zusatz
        _LOGGER.warning("The health check log could not be added to the backup (%s)", type(err).__name__)
    try:
        return await hass.async_add_executor_job(trim, out, BACKUP_HISTORY_MAX_BYTES)
    except Exception as err:  # noqa: BLE001 - der Verlauf ist Zusatz
        _LOGGER.warning("The history could not be added to the backup (%s)", type(err).__name__)
        return {}


def valid_history(raw: Any, now: datetime) -> dict[str, Any]:
    """Der Verlauf aus einem Backup, jeder Wert einzeln geprüft. Ohne Home Assistant: läuft im Executor."""
    if not isinstance(raw, dict):
        return {"stats": {}, "reception": valid_backup_reception(None, 0), "healthlog": {}}
    return {
        "stats": valid_backup_stats(raw.get("stats"), now),
        "reception": valid_backup_reception(raw.get("reception"), now.timestamp()),
        "healthlog": valid_backup_healthlog(raw.get("healthlog"), now),
    }


async def async_restore(hass: HomeAssistant, raw: Any) -> None:
    """
    Den Verlauf eines Backups dazunehmen: nur, was fehlt. Das Protokoll der HealthCheck-Dienste nur für Dienste, die es jetzt gibt (nach dem
    Wiederherstellen der Einstellungen). Nie ein Fehler nach aussen.
    """
    try:
        history = await hass.async_add_executor_job(valid_history, raw, dt_util.utcnow())
    except Exception as err:  # noqa: BLE001 - der Verlauf ist Zusatz
        _LOGGER.warning("The history of the backup could not be read (%s)", type(err).__name__)
        return
    try:
        if history["stats"] and (stats := hass.data.get(DATA_STATS)) is not None:
            await stats.async_merge(history["stats"])
    except Exception as err:  # noqa: BLE001 - der Verlauf ist Zusatz
        _LOGGER.warning("The sensor statistics of the backup could not be restored (%s)", type(err).__name__)
    try:
        if history["reception"]["kind"] and (reception := hass.data.get(DATA_RECEPTION)) is not None:
            reception.merge(history["reception"], time.time())
    except Exception as err:  # noqa: BLE001 - der Verlauf ist Zusatz
        _LOGGER.warning("The reception history of the backup could not be restored (%s)", type(err).__name__)
    try:
        if history["healthlog"] and (healthcheck := hass.data.get(DATA_HEALTHCHECK)) is not None:
            known = {item["id"] for item in (await async_get_settings(hass)).healthchecks}
            healthcheck.log.merge(history["healthlog"], known, dt_util.utcnow())
    except Exception as err:  # noqa: BLE001 - der Verlauf ist Zusatz
        _LOGGER.warning("The health check log of the backup could not be restored (%s)", type(err).__name__)


# ----- Obergrenze der Grösse: die ältesten Einträge fallen zuerst weg -----


def _hour_ts(hour: Any) -> float:
    try:
        return datetime.fromisoformat(hour).timestamp()
    except (TypeError, ValueError):
        return 0.0  # nicht lesbar: gilt als das Älteste


def _line_ts(row: Any) -> float:
    try:
        return float(str(row).split(",", 1)[0])
    except ValueError:
        return 0.0


def _day_ts(row: Any) -> float:
    try:
        return datetime.combine(date.fromisoformat(str(row).split(",", 1)[0]), datetime.min.time(), dt_util.UTC).timestamp()
    except ValueError:
        return 0.0


def _event_ts(event: Any) -> float:
    value = event.get("t") if isinstance(event, dict) else None
    return float(value) if isinstance(value, (int, float)) else 0.0


def _row_ts(row: Any) -> float:
    return float(row[0]) if isinstance(row, list) and row and isinstance(row[0], (int, float)) else 0.0


# Je Tabelle des Protokolls der Dienste, wie der Zeitpunkt einer Zeile gelesen wird
_HEALTH_TABLES = (("calls", _line_ts), ("hours", _line_ts), ("days", _day_ts), ("events", _event_ts))


def _stamps(history: dict[str, Any]) -> list[float]:
    """Die Zeitpunkte aller Einträge des Verlaufs."""
    out: list[float] = [_hour_ts(hour) for hours in history.get("stats", {}).values() for hour in hours]
    reception = history.get("reception", {})
    out += [_row_ts(row) for table in ("blocks", "hours") for rows in reception.get(table, {}).values() for row in rows]
    out += [stamp(row) for item in history.get("healthlog", {}).values() for table, stamp in _HEALTH_TABLES for row in item.get(table, [])]
    return out


def _after(history: dict[str, Any], cut: float) -> dict[str, Any]:
    """Der Verlauf ohne alles bis und mit `cut`; Sensoren, Geräte und Dienste ohne Einträge fallen ganz weg."""
    out: dict[str, Any] = {}
    if "stats" in history:
        stats = {entity_id: kept for entity_id, hours in history["stats"].items() if (kept := {h: v for h, v in hours.items() if _hour_ts(h) > cut})}
        out["stats"] = stats
    if "reception" in history:
        source = history["reception"]
        tables = {table: {dev: kept for dev, rows in source.get(table, {}).items() if (kept := [r for r in rows if _row_ts(r) > cut])} for table in ("blocks", "hours")}
        out["reception"] = {"kind": {dev: kind for dev, kind in source.get("kind", {}).items() if dev in tables["blocks"] or dev in tables["hours"]}, **tables}
    if "healthlog" in history:
        health: dict[str, Any] = {}
        for hid, item in history["healthlog"].items():
            kept_item = {**item, **{table: [row for row in item.get(table, []) if stamp(row) > cut] for table, stamp in _HEALTH_TABLES}}
            if any(kept_item[table] for table, _stamp in _HEALTH_TABLES):
                health[hid] = kept_item
        out["healthlog"] = health
    return out


def trim(history: dict[str, Any], limit: int) -> dict[str, Any]:
    """
    Im Executor: den Verlauf auf höchstens `limit` Bytes (als JSON) kürzen. Darüber fallen die ältesten Einträge zuerst weg, über alle drei Teile
    hinweg nach ihrem Zeitpunkt, bis es passt. Nie ein Fehler: reicht das Kürzen nicht, bleibt der Verlauf leer.
    """
    size = len(json_bytes(history))
    if size <= limit:
        return history
    stamps = sorted(_stamps(history))
    for _round in range(TRIM_ROUNDS):
        if not stamps:
            break
        # Der Anteil, der zu viel ist, und etwas dazu: so reichen wenige Runden
        drop = min(len(stamps), max(1, int(len(stamps) * min(1.0, 1 - limit / size + 0.05))))
        cut = stamps[drop - 1]
        history = _after(history, cut)
        stamps = [s for s in stamps[drop:] if s > cut]
        size = len(json_bytes(history))
        if size <= limit:
            return history
    return {}
