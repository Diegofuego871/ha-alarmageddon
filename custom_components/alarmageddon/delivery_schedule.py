"""
Zeitplan der Empfangsprüfung (seit 1.102.0): reine Rechnung ohne Home Assistant, damit sie sich über die Zeitumstellung hinweg prüfen lässt.

Eine Gruppe wird nach Zyklus geprüft: wöchentlich am gewählten Wochentag, sonst am ersten gewählten Wochentag des Monats, in den Monaten Januar, April, Juli,
Oktober (alle 3 Monate), Januar und Juli (alle 6 Monate) oder nur im Januar (jährlich). Die Uhrzeit gilt in der Ortszeit von Home Assistant. Nie eine Prüfung beim
Scharfschalten und nie eine nachgeholte Prüfung nach langem Ausfall: eine Stelle, die `DELIVERY_MAX_LATE` Sekunden zurückliegt, wird übersprungen.
Wiederholt wird nicht nach Zeitplan, sondern innerhalb der Frist ("Ausfall gilt nach"): `retry_interval`.
"""

from __future__ import annotations

from datetime import datetime, timedelta, tzinfo
from typing import Any

from .const import (
    DELIVERY_DEFAULT,
    DELIVERY_FAIL_MAX,
    DELIVERY_FAIL_MIN,
    DELIVERY_FAIL_UNITS,
    DELIVERY_MAX_GROUPS,
    DELIVERY_MAX_LATE,
    DELIVERY_MONTH_STEP,
    DELIVERY_RETRY_CUSTOM_MIN,
    DELIVERY_RETRY_EVERY,
    DELIVERY_RETRY_MIN,
    DELIVERY_RHYTHMS,
    DELIVERY_STAGES,
)


def default_delivery_config() -> dict[str, Any]:
    """Eine frische Kopie des Standards (die Liste der Stufen und die Frist nie gemeinsam benutzen)."""
    return {**DELIVERY_DEFAULT, "stages": list(DELIVERY_DEFAULT["stages"]), "fail_after": dict(DELIVERY_DEFAULT["fail_after"]), "retry": None}


def valid_delivery_config(value: Any) -> dict[str, Any]:
    """Einstellungen einer Gruppe prüfen (Laden, Backup, Speichern): Unbrauchbares fällt auf den Standard, nie ein Fehler; Standard ist aus."""
    cfg = default_delivery_config()
    if not isinstance(value, dict):
        return cfg
    if value.get("enabled") is True:
        cfg["enabled"] = True
    if value.get("rhythm") in DELIVERY_RHYTHMS:
        cfg["rhythm"] = value["rhythm"]
    weekday = value.get("weekday")
    if isinstance(weekday, int) and not isinstance(weekday, bool) and 0 <= weekday <= 6:
        cfg["weekday"] = weekday
    text = value.get("time")
    if isinstance(text, str) and _parse_time(text) is not None:
        cfg["time"] = text
    stages = value.get("stages")
    if isinstance(stages, list) and stages and all(isinstance(x, int) and not isinstance(x, bool) and x in DELIVERY_STAGES for x in stages):
        cfg["stages"] = sorted(set(stages))  # nie eine leere Wahl: mindestens eine Stufe, sonst der Standard
    fail = value.get("fail_after")
    if isinstance(fail, dict) and fail.get("unit") in DELIVERY_FAIL_UNITS:
        number = fail.get("value")
        if isinstance(number, int) and not isinstance(number, bool) and DELIVERY_FAIL_MIN <= number * DELIVERY_FAIL_UNITS[fail["unit"]] <= DELIVERY_FAIL_MAX:
            cfg["fail_after"] = {"value": number, "unit": fail["unit"]}
    retry = value.get("retry")
    if isinstance(retry, dict) and retry.get("unit") in DELIVERY_FAIL_UNITS:
        number = retry.get("value")
        if isinstance(number, int) and not isinstance(number, bool) and number >= 0:
            seconds = number * DELIVERY_FAIL_UNITS[retry["unit"]]
            if number == 0 or DELIVERY_RETRY_CUSTOM_MIN <= seconds <= DELIVERY_FAIL_MAX:
                cfg["retry"] = {"value": number, "unit": retry["unit"]}  # 0 = nie; sonst von 1 Minute bis 14 Tage
    return cfg


def fail_after_seconds(cfg: dict[str, Any]) -> int:
    """Die Frist in Sekunden: so lange hat ein Gerät nach den gewählten Stufen noch Zeit, sich zu melden, bevor es als ausgefallen gilt."""
    fail = cfg["fail_after"]
    return int(fail["value"]) * DELIVERY_FAIL_UNITS[fail["unit"]]


def _parse_time(text: str) -> tuple[int, int] | None:
    parts = text.split(":")
    if len(parts) != 2 or not all(p.isdigit() and len(p) == 2 for p in parts):
        return None
    hour, minute = int(parts[0]), int(parts[1])
    return (hour, minute) if hour < 24 and minute < 60 else None


def _slot(day: datetime, hour: int, minute: int, tz: tzinfo) -> datetime:
    """Die Uhrzeit eines Kalendertags in Ortszeit; ein Tag ohne diese Uhrzeit (Frühling) nimmt die nächste gültige."""
    naive = datetime(day.year, day.month, day.day, hour, minute)
    local = naive.replace(tzinfo=tz)
    return local


def _first_weekday(year: int, month: int, weekday: int) -> int:
    first = datetime(year, month, 1).weekday()
    return 1 + (weekday - first) % 7


def slots(cfg: dict[str, Any], start: datetime, end: datetime, tz: tzinfo) -> list[datetime]:
    """Alle Prüfzeiten im Zeitraum (start, end], aufsteigend. start und end sind Zeitpunkte mit Zeitzone."""
    hour, minute = _parse_time(cfg["time"]) or _parse_time(DELIVERY_DEFAULT["time"])  # type: ignore[misc]
    weekday = cfg["weekday"]
    found: list[datetime] = []
    day = (start.astimezone(tz) - timedelta(days=1)).date()
    last = (end.astimezone(tz) + timedelta(days=1)).date()
    step = DELIVERY_MONTH_STEP.get(cfg["rhythm"])
    while day <= last:
        stamp = datetime(day.year, day.month, day.day)
        hit = False
        if step is None:
            hit = day.weekday() == weekday
        elif (day.month - 1) % step == 0 and day.day == _first_weekday(day.year, day.month, weekday):
            hit = True
        if hit:
            slot = _slot(stamp, hour, minute, tz)
            if start < slot <= end:
                found.append(slot)
        day += timedelta(days=1)
    return found


def due_slot(cfg: dict[str, Any], state: dict[str, Any], now: datetime, tz: tzinfo) -> datetime | None:
    """
    Die Prüfzeit, die jetzt dran ist, sonst None. `state`: `armed_from` (ISO, seit wann die Prüfung an ist: davor liegende Zeiten zählen nie) und
    `done_slot` (ISO, die zuletzt bearbeitete Zeit). Eine Zeit, die länger als `DELIVERY_MAX_LATE` zurückliegt, wird übersprungen.
    """
    if not cfg.get("enabled"):
        return None
    armed = _iso(state.get("armed_from"))
    if armed is None:
        return None
    done = _iso(state.get("done_slot"))
    lower = max(x for x in (armed, done, now - timedelta(seconds=DELIVERY_MAX_LATE)) if x is not None)
    due = slots(cfg, lower, now, tz)
    return due[-1] if due else None


def retry_interval(cfg: dict[str, Any]) -> int | None:
    """
    Abstand der Wiederholungen der leisen Stufen innerhalb der Frist, in Sekunden; None = keine Wiederholung. Eigene Einstellung des Nutzers (Zahl und Einheit, 0 = nie);
    ohne sie automatisch: alle 15 Minuten, bei einer kürzeren Frist die Hälfte der Frist (früher), nie unter 30 Sekunden.
    """
    retry = cfg.get("retry")
    if isinstance(retry, dict):
        seconds = int(retry["value"]) * DELIVERY_FAIL_UNITS[retry["unit"]]
        return seconds or None
    return int(max(DELIVERY_RETRY_MIN, min(DELIVERY_RETRY_EVERY, fail_after_seconds(cfg) / 2)))


def next_run(cfg: dict[str, Any], now: datetime, tz: tzinfo) -> datetime | None:
    """Wann die nächste Prüfung stattfindet (Anzeige im Panel), None bei ausgeschalteter Prüfung."""
    if not cfg.get("enabled"):
        return None
    found = slots(cfg, now, now + timedelta(days=400), tz)
    return found[0] if found else None


def _iso(value: Any) -> datetime | None:
    if not isinstance(value, str):
        return None
    try:
        stamp = datetime.fromisoformat(value)
    except ValueError:
        return None
    return stamp if stamp.tzinfo is not None else None


def valid_delivery_map(value: Any) -> dict[str, dict[str, Any]]:
    """Einstellungen aller Gruppen prüfen (Laden, Backup): Dienst der Gruppe -> Einstellungen; Unbrauchbares fällt weg, nie ein Fehler."""
    if not isinstance(value, dict):
        return {}
    return {k: valid_delivery_config(v) for k, v in list(value.items())[:DELIVERY_MAX_GROUPS] if isinstance(k, str) and k.startswith("notify.") and len(k) <= 80}
