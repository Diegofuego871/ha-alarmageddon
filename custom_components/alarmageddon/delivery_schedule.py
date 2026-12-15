"""
Zeitplan der Empfangsprüfung (seit 1.102.0): reine Rechnung ohne Home Assistant, damit sie sich über die Zeitumstellung hinweg prüfen lässt.

Eine Gruppe wird nach Zyklus geprüft: wöchentlich am gewählten Wochentag, sonst am ersten gewählten Wochentag des Monats, in den Monaten Januar, April, Juli,
Oktober (alle 3 Monate), Januar und Juli (alle 6 Monate) oder nur im Januar (jährlich). Die Uhrzeit gilt in der Ortszeit von Home Assistant. Nie eine Prüfung beim
Scharfschalten und nie eine nachgeholte Prüfung nach langem Ausfall: eine Stelle, die `DELIVERY_MAX_LATE` Sekunden zurückliegt, wird übersprungen.
Wiederholt wird nicht nach Zeitplan, sondern innerhalb der Frist ("Ausfall gilt nach"): `retry_interval` (immer automatisch), höchstens `repeat_count` Mal.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone, tzinfo
from typing import Any

from .const import (
    DELIVERY_AGAIN_MIN,
    DELIVERY_DEFAULT,
    DELIVERY_EVERY_MAX,
    DELIVERY_EVERY_MIN,
    DELIVERY_FAIL_MAX,
    DELIVERY_FAIL_MIN,
    DELIVERY_FAIL_UNITS,
    DELIVERY_MAX_GROUPS,
    DELIVERY_MAX_LATE,
    DELIVERY_MONTH_STEP,
    DELIVERY_REPEAT_LEGACY,
    DELIVERY_REPEAT_MAX,
    DELIVERY_RETRY_MIN,
    DELIVERY_STAGE_SHARE,
    DELIVERY_WAIT_MIN,
    DELIVERY_RHYTHMS,
    DELIVERY_STAGES,
)


AGAIN_KEYS = {1: "again", 2: "again2"}  # Stufe -> Einstellung "bis dahin wiederholen" (2.14.0, 2.15.0); nie Stufe 3


def default_delivery_config() -> dict[str, Any]:
    """Eine frische Kopie des Standards (die Liste der Stufen und die Frist nie gemeinsam benutzen)."""
    return {**DELIVERY_DEFAULT, "stages": list(DELIVERY_DEFAULT["stages"]), "fail_after": dict(DELIVERY_DEFAULT["fail_after"]), "repeat": dict(DELIVERY_DEFAULT["repeat"]), "every": dict(DELIVERY_DEFAULT["every"]), "wait_after": {}, "again": {"enabled": False, "every": dict(DELIVERY_DEFAULT["again"]["every"])}, "again2": {"enabled": False, "every": dict(DELIVERY_DEFAULT["again2"]["every"])}}


def valid_delivery_config(value: Any) -> dict[str, Any]:
    """Einstellungen einer Gruppe prüfen (Laden, Backup, Speichern): Unbrauchbares fällt auf den Standard, nie ein Fehler; Standard ist aus."""
    cfg = default_delivery_config()
    if not isinstance(value, dict):
        return cfg
    if value.get("enabled") is True:
        cfg["enabled"] = True
    if value.get("rhythm") in DELIVERY_RHYTHMS:
        cfg["rhythm"] = value["rhythm"]
    elif value.get("rhythm") in ("halfyear", "yearly"):
        cfg["rhythm"] = "quarterly"  # bis 1.103.0 gab es "alle 6 Monate" und "jährlich": im Zweifel öfter prüfen, nie seltener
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
    every = value.get("every")
    if isinstance(every, dict) and every.get("unit") in DELIVERY_FAIL_UNITS:
        number = every.get("value")
        if isinstance(number, int) and not isinstance(number, bool) and DELIVERY_EVERY_MIN <= number * DELIVERY_FAIL_UNITS[every["unit"]] <= DELIVERY_EVERY_MAX:
            cfg["every"] = {"value": number, "unit": every["unit"]}
    if value.get("expert") is True:
        cfg["expert"] = True
    waits = value.get("wait_after")
    if isinstance(waits, dict):
        # Expertenmodus (1.108.0): Wartezeit nach Stufe 1, 2 und 3 (bis zur nächsten Stufe, nach der letzten bis zum Neustart); Unbrauchbares wird weggelassen und durch den automatischen Wert ersetzt
        for key in ("1", "2", "3"):
            entry = waits.get(key)
            if isinstance(entry, dict) and entry.get("unit") in DELIVERY_FAIL_UNITS:
                number = entry.get("value")
                if isinstance(number, int) and not isinstance(number, bool) and DELIVERY_WAIT_MIN <= number * DELIVERY_FAIL_UNITS[entry["unit"]] <= DELIVERY_FAIL_MAX:
                    cfg["wait_after"][key] = {"value": number, "unit": entry["unit"]}
    for key in AGAIN_KEYS.values():
        # Expertenmodus (2.14.0 Stufe 1, 2.15.0 Stufe 2): eine Stufe während ihrer Wartezeit in festem Abstand erneut senden; ein unbrauchbarer Abstand fällt auf den
        # Standard (1 Tag), nie ein Fehler
        again = value.get(key)
        if not isinstance(again, dict):
            continue
        if isinstance(again.get("enabled"), bool):
            cfg[key]["enabled"] = again["enabled"]
        every = again.get("every")
        if isinstance(every, dict) and every.get("unit") in DELIVERY_FAIL_UNITS:
            number = every.get("value")
            if isinstance(number, int) and not isinstance(number, bool) and DELIVERY_AGAIN_MIN <= number * DELIVERY_FAIL_UNITS[every["unit"]] <= DELIVERY_FAIL_MAX:
                cfg[key]["every"] = {"value": number, "unit": every["unit"]}
    repeat = value.get("repeat")
    if isinstance(repeat, dict):
        count = repeat.get("count")
        if isinstance(repeat.get("enabled"), bool):
            cfg["repeat"]["enabled"] = repeat["enabled"]
        if isinstance(count, int) and not isinstance(count, bool) and 1 <= count <= DELIVERY_REPEAT_MAX:
            cfg["repeat"]["count"] = count
    elif "retry" in value:
        # Form bis 1.103.0 (freier Abstand): 0 = nie wiederholen, sonst wurde ohne Obergrenze wiederholt; der Abstand ist jetzt immer automatisch
        retry = value["retry"]
        never = isinstance(retry, dict) and retry.get("value") == 0 and not isinstance(retry.get("value"), bool)
        cfg["repeat"] = {"enabled": not never, "count": DELIVERY_REPEAT_LEGACY}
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


def _interval_slots(cfg: dict[str, Any], start: datetime, end: datetime, tz: tzinfo, limit: int | None) -> list[datetime]:
    """
    Eigener Abstand (Wunsch des Nutzers 2026-11-29): Minuten und Stunden fallen auf die Vielfachen des Abstands (ab 1970, nie vom Neustart abhängig);
    Tage ("alle N Tage") auf die gewählte Uhrzeit der Tage, deren laufende Nummer durch N teilbar ist.
    """
    every = cfg["every"]
    seconds = every["value"] * DELIVERY_FAIL_UNITS[every["unit"]]
    found: list[datetime] = []
    if every["unit"] == "days":
        hour, minute = _parse_time(cfg["time"]) or _parse_time(DELIVERY_DEFAULT["time"])  # type: ignore[misc]
        day = (start.astimezone(tz) - timedelta(days=1)).date()
        last = (end.astimezone(tz) + timedelta(days=1)).date()
        while day <= last and (limit is None or len(found) < limit):
            if day.toordinal() % every["value"] == 0:
                slot = _slot(datetime(day.year, day.month, day.day), hour, minute, tz)
                if start < slot <= end:
                    found.append(slot)
            day += timedelta(days=1)
        return found
    t = (int(start.timestamp()) // seconds + 1) * seconds
    while t <= end.timestamp() and (limit is None or len(found) < limit):
        found.append(datetime.fromtimestamp(t, tz))
        t += seconds
    return found


def slots(cfg: dict[str, Any], start: datetime, end: datetime, tz: tzinfo, limit: int | None = None) -> list[datetime]:
    """Alle Prüfzeiten im Zeitraum (start, end], aufsteigend (höchstens `limit`). start und end sind Zeitpunkte mit Zeitzone."""
    if cfg.get("rhythm") == "interval":
        return _interval_slots(cfg, start, end, tz, limit)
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


def _auto_round(cfg: dict[str, Any]) -> float:
    """Die automatische Rundenlänge: Frist geteilt durch Anzahl + 1 (nie unter 30 Sekunden), ohne Wiederholung die ganze Frist."""
    if not cfg.get("repeat", {}).get("enabled"):
        return float(fail_after_seconds(cfg))
    return float(max(DELIVERY_RETRY_MIN, fail_after_seconds(cfg) / (repeat_count(cfg) + 1)))


def wait_after_seconds(cfg: dict[str, Any], stage: int) -> float:
    """
    Wie lange nach Stufe `stage` gewartet wird: im Expertenmodus der eingestellte Wert (bis zur nächsten Stufe, nach der letzten bis zum Neustart), fehlt er oder ist der Modus aus, der
    automatische Anteil einer Runde (`DELIVERY_STAGE_SHARE`).
    """
    entry = cfg.get("wait_after", {}).get(str(stage)) if cfg.get("expert") else None
    if isinstance(entry, dict) and entry.get("unit") in DELIVERY_FAIL_UNITS:
        return float(int(entry["value"]) * DELIVERY_FAIL_UNITS[entry["unit"]])
    return _auto_round(cfg) * DELIVERY_STAGE_SHARE[stage - 1]


def stage_again(cfg: dict[str, Any], stage: int) -> int | None:
    """
    Abstand in Sekunden, in dem eine leise Stufe (1 oder 2) während ihrer Wartezeit erneut gesendet wird; None = einmal wie bisher. 2.14.0 (Wunsch des Nutzers
    2026-12-13: eine stille Anfrage, die nicht sofort ankommt, kommt auf iOS meist gar nicht mehr) für Stufe 1, 2.15.0 (Wunsch des Nutzers 2026-12-14) auch für
    Stufe 2. Nur im Expertenmodus; die Push-Aktion mit Ton (Stufe 3) wird nie wiederholt. Bis wann, sagt `again_window`.
    """
    key = AGAIN_KEYS.get(stage)
    again = (cfg.get(key) or {}) if key else {}
    if key is None or not cfg.get("expert") or again.get("enabled") is not True or stage not in (cfg.get("stages") or []):
        return None
    every = again.get("every") or {}
    if every.get("unit") not in DELIVERY_FAIL_UNITS or not isinstance(every.get("value"), int):
        return None
    return int(every["value"]) * DELIVERY_FAIL_UNITS[every["unit"]]


def again_window(cfg: dict[str, Any], stage: int) -> float:
    """
    Wie lange nach dem Senden einer Stufe sie erneut gesendet wird (2.15.0): bis zur nächsten Stufe (ihre Wartezeit); ist sie die letzte, bis zum Neubeginn der Runde
    ("Bei fehlender Antwort erneut versuchen") oder ohne Neubeginn bis zum Ausfall.
    """
    stages = sorted(cfg.get("stages") or [])
    if stage != stages[-1] or retry_interval(cfg) is not None:
        return wait_after_seconds(cfg, stage)
    return float(fail_after_seconds(cfg) - sum(wait_after_seconds(cfg, n) for n in stages if n < stage))


def retry_interval(cfg: dict[str, Any]) -> int | None:
    """
    Abstand der Wiederholungen der leisen Stufen in Sekunden; None = keine Wiederholung (Schalter aus). Automatisch verteilen sich die Wiederholungen gleichmässig über die Frist (Frist geteilt
    durch Anzahl + 1, Entscheid des Nutzers 2026-11-30), nie unter 30 Sekunden. Im Expertenmodus (1.108.0) ist es die Länge eines Durchlaufs: die Wartezeiten nach allen gewählten Stufen zusammen,
    die letzte ist die Zeit bis zum Neustart.
    """
    if not cfg.get("repeat", {}).get("enabled"):
        return None
    if cfg.get("expert"):
        return int(max(DELIVERY_RETRY_MIN, sum(wait_after_seconds(cfg, n) for n in cfg["stages"])))
    return int(_auto_round(cfg))


def expert_problem(cfg: dict[str, Any]) -> str | None:
    """
    Passen die eigenen Wartezeiten in die Frist? Nichts wird still gekürzt (Wunsch des Nutzers 2026-11-30: "Wir editieren nicht selbst"): `waits_exceed_limit`, wenn die letzte gewählte Stufe
    erst nach dem Ende der Frist begänne, `again_exceeds_wait`, wenn eine wiederholte Stufe nie ein zweites Mal käme (2.14.0), `repeats_exceed_limit`, wenn die letzte Wiederholung nach der Frist läge. Ausserhalb des Expertenmodus immer None (die Automatik passt immer).
    """
    if not cfg.get("expert"):
        return None
    fail = fail_after_seconds(cfg)
    stages = sorted(cfg["stages"])
    if sum(wait_after_seconds(cfg, n) for n in stages[:-1]) >= fail:
        return "waits_exceed_limit"
    for stage in AGAIN_KEYS:
        again = stage_again(cfg, stage)
        if again is not None and again >= again_window(cfg, stage):
            return "again_exceeds_wait"  # der Abstand ist so lang wie die Zeit bis zur nächsten Stufe oder länger: die Stufe käme nie ein zweites Mal
    interval = retry_interval(cfg)
    if interval is not None and any(n < 3 for n in stages) and repeat_count(cfg) * interval >= fail:
        return "repeats_exceed_limit"
    return None


def round_seconds(cfg: dict[str, Any]) -> float:
    """
    Länge einer automatischen Runde (Abstand der Wiederholungen, ohne Wiederholung die ganze Frist); die automatischen Wartezeiten der Stufen sind
    Anteile davon. Nur Tests rufen sie auf (gleiche Rechnung wie `groups.js`); der Ablauf nutzt `_auto_round` direkt.
    """
    return _auto_round(cfg)


def stage_waits(cfg: dict[str, Any]) -> tuple[float, ...]:
    """Wie lange Stufe 1, 2 und 3 auf eine Antwort warten (`wait_after_seconds`): automatisch Anteile einer Runde, im Expertenmodus die eingestellten Zeiten."""
    return tuple(wait_after_seconds(cfg, n) for n in (1, 2, 3))


def repeat_count(cfg: dict[str, Any]) -> int:
    """
    Wie oft die leisen Stufen höchstens wiederholt werden (nach dem ersten Durchlauf). Die Anzahl wählt nur der Expertenmodus; sonst gelten immer `DELIVERY_REPEAT_LEGACY` (20) Wiederholungen,
    gleichmässig über die Frist verteilt (Wunsch des Nutzers 2026-11-30).
    """
    if not cfg.get("expert"):
        return DELIVERY_REPEAT_LEGACY
    return int(cfg.get("repeat", {}).get("count", DELIVERY_DEFAULT["repeat"]["count"]))


def next_run(cfg: dict[str, Any], now: datetime, tz: tzinfo) -> datetime | None:
    """Wann die nächste Prüfung stattfindet (Anzeige im Panel), None bei ausgeschalteter Prüfung."""
    if not cfg.get("enabled"):
        return None
    # In UTC vergleichen (Review 2026-12-14, SVC-8): Python vergleicht Zeitpunkte mit demselben Zeitzonen-Objekt ohne Verschiebung; in der
    # doppelten Herbststunde galt 02:30 Sommerzeit (schon vorbei) sonst als "später" als 02:20 Winterzeit
    now = now.astimezone(timezone.utc)
    found = slots(cfg, now, now + timedelta(days=400), tz, limit=1)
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
