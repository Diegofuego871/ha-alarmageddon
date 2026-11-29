"""
Protokoll der Empfangsprüfung (seit 1.102.0): je Prüfung eines Geräts ein Eintrag mit Zeit, Gruppe, Gerät, Ergebnis, Stufe, Dauer und Auslöser.

Nie ein Code, nie die Adresse des Bildes, nie die Kennung einer Push-Aktion und nie der Text einer Ausnahme (Test in `test_security.py`). Laufzeit, nicht im Backup;
ein entfernter Gerät-Eintrag oder eine entfernte Gruppe nimmt sein Protokoll mit. Aufbewahrt werden höchstens `DELIVERY_LOG_KEEP_DAYS` Tage und
`DELIVERY_LOG_MAX` Einträge. Geschrieben wird verzögert und bei `EVENT_HOMEASSISTANT_FINAL_WRITE`; ein Fehler beim Schreiben hält nie eine Prüfung auf.
"""

from __future__ import annotations

import logging
from typing import Any

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.storage import Store

from .const import DELIVERY_LOG_STORE_KEY

_LOGGER = logging.getLogger(__name__)

DELIVERY_LOG_KEEP_DAYS = 800
DELIVERY_LOG_MAX = 3000
EVENTS_MAX = 300  # Zeilen der Liste einer Antwort (neueste), die Zahl davor ist die des Zeitraums
RESULTS = ("ok", "failed", "na")  # bestätigt, ausgefallen, nicht prüfbar
BY = ("cycle", "test")


def _clean(entry: Any) -> dict[str, Any] | None:
    """Einen gespeicherten Eintrag prüfen: ein beschädigter fällt weg, nie ein Fehler."""
    if not isinstance(entry, dict):
        return None
    t, group, member, result, stage, by = (entry.get(k) for k in ("t", "g", "m", "r", "s", "b"))
    if not isinstance(t, (int, float)) or isinstance(t, bool) or t <= 0:
        return None
    if not (isinstance(group, str) and isinstance(member, str) and group and member and result in RESULTS and by in BY):
        return None
    if not isinstance(stage, int) or isinstance(stage, bool) or not 0 <= stage <= 3:
        return None
    clean: dict[str, Any] = {"t": float(t), "g": group, "m": member, "r": result, "s": stage, "b": by}
    secs = entry.get("d")
    if isinstance(secs, (int, float)) and not isinstance(secs, bool) and secs >= 0:
        clean["d"] = int(secs)
    tried = entry.get("tr")
    if isinstance(tried, list):
        clean["tr"] = [x for x in tried if isinstance(x, int) and not isinstance(x, bool) and 1 <= x <= 3][:3]
    return clean


class DeliveryLog:
    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store = Store(hass, 1, DELIVERY_LOG_STORE_KEY)
        self.entries: list[dict[str, Any]] = []

    async def async_load(self) -> None:
        stored = await self._store.async_load()
        items = stored.get("entries") if isinstance(stored, dict) else None
        self.entries = [c for c in (_clean(e) for e in (items if isinstance(items, list) else [])) if c is not None][-DELIVERY_LOG_MAX:]

    @callback
    def record(self, group: str, member: str, result: str, stage: int, by: str, now: float, secs: float | None = None, tried: list[int] | None = None) -> None:
        """Eine Prüfung festhalten. Ein Fehler hier bleibt hier."""
        try:
            entry = _clean({"t": now, "g": group, "m": member, "r": result, "s": stage, "b": by, "d": secs, "tr": tried})
            if entry is None:
                return
            self.entries.append(entry)
            cutoff = now - DELIVERY_LOG_KEEP_DAYS * 86400
            self.entries = [e for e in self.entries if e["t"] >= cutoff][-DELIVERY_LOG_MAX:]
            self._store.async_delay_save(self._data, 5)
        except Exception:  # noqa: BLE001 - das Protokoll hält nie eine Prüfung auf
            _LOGGER.exception("The delivery check could not write its log")

    def _data(self) -> dict[str, Any]:
        return {"entries": self.entries}

    @callback
    def forget(self, group: str | None = None, member: str | None = None) -> None:
        """Einträge einer Gruppe (oder eines Geräts) löschen, wenn sie entfernt wurde."""
        self.entries = [e for e in self.entries if not ((group is None or e["g"] == group) and (member is None or e["m"] == member))]
        self._store.async_delay_save(self._data, 5)

    async def async_clear(self) -> None:
        """Alles löschen (Gemeinsame Daten zurücksetzen)."""
        self.entries = []
        await self._store.async_remove()

    def history(self, group: str, member: str | None, hours: int, now: float) -> dict[str, Any]:
        """
        Prüfungen einer Gruppe (oder eines Geräts) im Zeitraum, neueste zuerst. Die Zahlen folgen genau dem Zeitraum, die Listen höchstens `EVENTS_MAX` Zeilen.
        `calls`: alle Prüfungen; `notable_total`: die auffälligen darunter (ausgefallen oder erst mit Stufe 2 oder 3 bestätigt). Ein Test zählt wie jede Prüfung (Wunsch des Nutzers 2026-11-29).
        """
        since = now - hours * 3600
        rows = [e for e in self.entries if e["g"] == group and (member is None or e["m"] == member) and e["t"] >= since]
        rows.sort(key=lambda e: e["t"], reverse=True)
        notable = [e for e in rows if e["r"] == "failed" or (e["r"] == "ok" and e["s"] >= 2)]
        known = [e for e in rows if e["r"] != "na"]
        ok = [e for e in known if e["r"] == "ok"]
        durations = [e["d"] for e in ok if e["s"] == 1 and "d" in e]
        return {
            "points": [[e["t"], e["m"], e["r"], e["s"], e["b"]] for e in reversed(rows)][-DELIVERY_LOG_MAX:],
            "notable_total": len(notable),
            "calls": rows[:EVENTS_MAX],
            "calls_total": len(rows),
            "summary": {
                "total": len(known),
                "ok": len(ok),
                "failed": len([e for e in known if e["r"] == "failed"]),
                "later": len([e for e in ok if e["s"] >= 2]),
                "stage1_mean": round(sum(durations) / len(durations)) if durations else None,
            },
        }
