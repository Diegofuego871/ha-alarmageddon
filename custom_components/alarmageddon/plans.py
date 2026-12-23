"""
Plan der Übersicht (1.112.0): Stockwerke mit Bild (Grundriss), darauf die Sensoren als Symbole und gezeichnete Räume, die sich nach dem Zustand der
Sensoren einfärben. Seit 1.137.0 ein Plan je Anlage (Wunsch des Nutzers 2026-12-04; bis 1.136.0 einer für alle), die Bilder sind gemeinsam.

Der Plan zeigt nur an: nie Auslösung, Quittieren oder Meldung hängen an ihm, und ein Fehler hier berührt die Alarmanlage nicht.

Aufbau der Ablage: die Daten (Stockwerke, Symbole, Räume, Revision) in einer `Store`, die Bilder als Dateien im Verzeichnis `alarmageddon_plans` der
Konfiguration. Koordinaten sind ganze Zahlen im Verhältnis zum Bild: die Breite ist immer `PLAN_WIDTH` Einheiten, die Höhe folgt dem Seitenverhältnis.

Alles, was hochgeladen wird, ist Eingabe von aussen: Grösse, Pixelzahl und Anzahl sind begrenzt, das Format kommt aus den ersten Bytes (nie aus der
Endung), und der Server dekodiert nie ein Bild: er liest nur den Kopf (mit begrenzten Schleifen). Der Browser wandelt Bilder vor dem Hochladen in
PNG, JPEG oder WebP um; SVG und PDF nimmt der Server nie an.
"""

from __future__ import annotations

import asyncio
import base64
import binascii
import copy
import json
import logging
import math
from pathlib import Path
import re
import time
from typing import Any
import uuid

from aiohttp import web
from homeassistant.components.http import KEY_HASS, HomeAssistantView
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers import area_registry as ar
from homeassistant.helpers.storage import Store

from .const import (
    CONF_ENTRY_SENSORS,
    CONF_LOCKS,
    CONF_MONITOR_SENSORS,
    CONF_PLAN_CARD,
    CONF_SENSOR_MODES,
    CONF_SENSOR_OPTIONS,
    CONF_SENSORS,
    CONF_ZONE_PREFIX,
    DATA_PLANS,
    DOMAIN,
    MODES,
    MAX_PLAN_FLOORS,
    RECORDING_PLAN_MAX,
    MAX_PLAN_IMAGE_BYTES,
    MAX_PLAN_MARKS,
    MAX_DISPLAY_NAME,
    MAX_PLAN_NAME,
    MAX_PLAN_PENDING,
    MAX_PLAN_PIXELS,
    MAX_PLAN_POINTS,
    MAX_PLAN_ROOM_SENSORS,
    MAX_PLAN_ROOMS,
    MAX_PLAN_SHORT,
    MAX_PLAN_MODEL_FIXES,
    MAX_PLAN_SIDE,
    MAX_PLAN_TOTAL_BYTES,
    MIN_PLAN_SIDE,
    PLAN_DEFAULT_HEIGHT,
    PLAN_FLOOR_ID_RE,
    PLAN_IMAGE_GRACE,
    PLAN_IMAGE_ID_RE,
    PLAN_IMAGES_URL,
    PLAN_ROOM_ID_RE,
    PLAN_AREA_RE,
    PLAN_BINARY_RE,
    PLAN_SENSOR_RE,
    PLAN_WIDTH,
    PLANS_STORE_KEY,
)

_LOGGER = logging.getLogger(__name__)
IMAGE_ID = re.compile(PLAN_IMAGE_ID_RE)
# Dieselbe Kennung irgendwo in einem Text (Bilder, die ein unlesbarer Plan nennt)
IMAGE_ID_ANYWHERE = re.compile(PLAN_IMAGE_ID_RE.strip("^$"))
FLOOR_ID = re.compile(PLAN_FLOOR_ID_RE)
ROOM_ID = re.compile(PLAN_ROOM_ID_RE)
SENSOR = re.compile(PLAN_SENSOR_RE)
PLAN_SENSOR_RE_C = re.compile(PLAN_BINARY_RE)  # für den Vorlauf einer Alarm-Aufzeichnung: dort nur Ja/Nein-Sensoren
AREA = re.compile(PLAN_AREA_RE)
# Raumname: aus oder Lage im Raum. "manual" (seit 1.141.0, Wunsch des Nutzers 2026-12-04) steht an einem frei gewählten Punkt (`lx`, `ly` in
# Planeinheiten, der Name steht mittig darauf); "left" und "right" gibt es nicht mehr ("der Nutzen ist klein"): sie kommen nur noch aus Ablagen,
# Backups und Aufzeichnungen bis 1.141.x und werden beim Einlesen zu "manual" an der Stelle, an der der Name stand (`_legacy_label`)
ROOM_LABELS = ("off", "center", "top", "bottom", "manual")
# Wie eine Form zuletzt gezeichnet wurde (seit 1.166.0): bestimmt nur, wie der Editor sie zuerst bearbeiten lässt (am Rahmen oder an den Ecken)
ROOM_SHAPES = ("rect", "free")
LEGACY_ROOM_LABELS = ("left", "right")
# Symbol eines Stockwerks in der Leiste der Stockwerke (seit 1.119.0, Wunsch des Nutzers 2026-12-03): nur diese Schlüssel, nie ein freier Wert
# (er käme als Symbol ins Panel); dieselbe Liste wie `FLOOR_ICONS` in panel/plan.js
FLOOR_ICONS = ("home", "roof", "stairs", "arrowUp", "arrowDown", "garage", "car", "archive", "door", "window", "bed", "silverware", "laptop", "moon", "bulb", "water", "tree", "flower", "dumbbell", "palette", "wrench", "person", "peopleGroup", "key")
ROOM_SIZES = ("s", "m", "l", "xl")  # Schriftgrösse des Raumnamens (seit 1.116.0); "m" ist der Standard
# Name eines Sensors auf dem Plan (seit 1.120.0, Wunsch des Nutzers 2026-12-03): "on" zeigt ihn immer, "off" nie; ohne Angabe gilt die
# Einstellung "Namen an den Sensoren" der Ansicht. Dazu ein freiwilliger Anzeigename (`name`), nur für den Plan
MARK_LABELS = ("on", "off")
EXTENSIONS = {"png": "image/png", "jpg": "image/jpeg", "webp": "image/webp"}
# JPEG: Kennzeichen des Rahmens mit den Massen (alle Verfahren ausser der Tabelle DHT, dem Zähler und der Erweiterung)
_JPEG_SOF = frozenset(range(0xC0, 0xD0)) - {0xC4, 0xC8, 0xCC}
_JPEG_MAX_SEGMENTS = 256
_PNG_END = b"\x00\x00\x00\x00IEND\xaeB`\x82"


class PlanError(Exception):
    """Fehler beim Prüfen oder Speichern; `code` ist der Schlüssel für das Panel, `path` die Stelle (zum Beispiel "floors[1].rooms[0].pts")."""

    def __init__(self, code: str, path: str = "") -> None:
        super().__init__(code)
        self.code = code
        self.path = path


# ----- Bilder: Format und Masse aus dem Kopf -----


def _le(raw: bytes, start: int, size: int) -> int:
    return int.from_bytes(raw[start:start + size], "little")


def _png_size(raw: bytes) -> tuple[int, int] | None:
    if raw[:8] != b"\x89PNG\r\n\x1a\n" or raw[8:16] != b"\x00\x00\x00\rIHDR" or len(raw) < 33:
        return None
    if not raw.endswith(_PNG_END):
        return None  # abgeschnitten: der Browser könnte das Bild nicht zeigen
    return int.from_bytes(raw[16:20], "big"), int.from_bytes(raw[20:24], "big")


def _jpeg_size(raw: bytes) -> tuple[int, int] | None:
    if raw[:3] != b"\xff\xd8\xff" or not raw.rstrip(b"\x00").endswith(b"\xff\xd9"):
        return None
    pos, end = 2, len(raw)
    for _ in range(_JPEG_MAX_SEGMENTS):
        while pos < end and raw[pos] != 0xFF:
            pos += 1
        while pos < end and raw[pos] == 0xFF:
            pos += 1
        if pos >= end:
            return None
        marker = raw[pos]
        pos += 1
        if marker in (0x01, 0xD8) or 0xD0 <= marker <= 0xD7:
            continue  # Marken ohne Länge
        if marker in (0xD9, 0xDA) or pos + 2 > end:
            return None  # Ende oder Bilddaten vor dem Rahmen mit den Massen
        length = int.from_bytes(raw[pos:pos + 2], "big")
        if length < 2:
            return None
        if marker in _JPEG_SOF:
            if pos + 7 > end:
                return None
            return int.from_bytes(raw[pos + 5:pos + 7], "big"), int.from_bytes(raw[pos + 3:pos + 5], "big")
        pos += length
    return None


def _webp_size(raw: bytes) -> tuple[int, int] | None:
    if raw[:4] != b"RIFF" or raw[8:12] != b"WEBP" or len(raw) < 30:
        return None
    if abs(len(raw) - (_le(raw, 4, 4) + 8)) > 1:
        return None  # abgeschnitten oder mit Anhang
    kind = raw[12:16]
    if kind == b"VP8 " and raw[23:26] == b"\x9d\x01\x2a":
        return _le(raw, 26, 2) & 0x3FFF, _le(raw, 28, 2) & 0x3FFF
    if kind == b"VP8L" and raw[20] == 0x2F:
        bits = _le(raw, 21, 4)
        return (bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1
    if kind == b"VP8X":
        return _le(raw, 24, 3) + 1, _le(raw, 27, 3) + 1
    return None


def what_is_it(raw: bytes) -> str | None:
    """Was eine Datei ist, die kein erlaubtes Bild ist, für eine verständliche Fehlermeldung: "is_document" (PDF), "is_svg" oder None."""
    head = raw[:1024].lstrip()
    if raw[:5] == b"%PDF-":
        return "is_document"
    if head[:5].lower() == b"<?xml" or head[:4].lower() == b"<svg" or b"<svg" in head.lower():
        return "is_svg"
    return None


def sniff_image(raw: bytes) -> tuple[str, int, int]:
    """
    Format und Masse eines Bildes: ("png" | "jpg" | "webp", Breite, Höhe). Aus den ersten Bytes, nie aus der Endung. Wirft PlanError:
    "invalid_image" (kein erlaubtes oder beschädigtes Bild), "is_document", "is_svg", "too_big", "too_small", "too_large_pixels".
    """
    if not raw or len(raw) > MAX_PLAN_IMAGE_BYTES:
        raise PlanError("too_big")
    kind = size = None
    if raw[:8] == b"\x89PNG\r\n\x1a\n":
        kind, size = "png", _png_size(raw)
    elif raw[:3] == b"\xff\xd8\xff":
        kind, size = "jpg", _jpeg_size(raw)
    elif raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        kind, size = "webp", _webp_size(raw)
    if kind is None or size is None:
        raise PlanError(what_is_it(raw) or "invalid_image")
    width, height = size
    if min(width, height) < MIN_PLAN_SIDE:
        raise PlanError("too_small")
    if max(width, height) > MAX_PLAN_SIDE or width * height > MAX_PLAN_PIXELS:
        raise PlanError("too_large_pixels")
    return kind, width, height


# ----- Plan prüfen (streng: alles Unbekannte oder Ungültige lehnt ab) -----


def _int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def clean_name(value: Any, path: str, limit: int = MAX_PLAN_NAME) -> str:
    text = " ".join(str(value or "").split()) if isinstance(value, str) else ""
    if not text or len(text) > limit:
        raise PlanError("name_invalid", path)
    return text


def _short_of(value: Any, name: str, path: str) -> str:
    """Kurzname (höchstens 4 Zeichen); fehlt er, nimmt der Server die ersten Buchstaben des Namens."""
    if value is None or value == "":
        return name[:2].upper()
    return clean_name(value, path, MAX_PLAN_SHORT)


def _area(points: list[tuple[int, int]]) -> int:
    """Doppelte Fläche (Gauss), nur um ein Vieleck ohne Fläche (alle Punkte auf einer Linie) zu erkennen."""
    return abs(sum(points[i][0] * points[(i + 1) % len(points)][1] - points[(i + 1) % len(points)][0] * points[i][1] for i in range(len(points))))


# ----- Lage "left"/"right" des Raumnamens bis 1.141.x -> "manual" (seit 1.141.0) -----
#
# Nachbau von `labelPoint` und `labelSpot` aus panel/plan.js (gleiche Schritte, gleiche Reihenfolge, gleiche Gleitkommarechnung; Test gegen Werte
# des Panels in tests/test_plans.py -k manual_label). Bis 1.141.x stand der Name bei "left" ab dem Punkt nach rechts (Text beginnt dort), bei
# "right" endete er dort. Ein manueller Name steht mittig auf seinem Punkt: der Punkt rückt darum um die halbe Breite des Namens nach innen. Die
# Breite kennt nur der Browser (Schrift, Grösse der Anzeige); geschätzt wird sie für den Plan, wie ihn die Übersicht am Computer zeigt (rund 800
# Bildpunkte für 1000 Planeinheiten). Dort steht der Name danach auf wenige Bildpunkte gleich; auf einer anderen Breite (Handy, grosser Monitor)
# wächst der Name anders als der Plan, dann steht er um einen Teil seiner halben Breite anders als vorher (er bleibt in seiner Zeile im Raum).
_LABEL_FONT = {"s": 10, "m": 12, "l": 15, "xl": 19}  # Schriftgrösse des Raumnamens in Bildpunkten (styles.js, .ag-pl-rlab)
_LABEL_CHAR = 0.58  # mittlere Breite eines Zeichens im Verhältnis zur Schriftgrösse (gemessen im Panel)
_LABEL_PX = 0.8  # Bildpunkte je Planeinheit in der Übersicht am Computer
_LABEL_MAX = 300  # der Name ist höchstens 30 % des Plans breit (styles.js: max-width), danach "…"
_LABEL_PAD = 10  # Abstand zum Rand der Zeile (labelSpot)
_LABEL_STEP = 8


def _js_round(value: float) -> int:
    """Math.round aus JavaScript (halbe Werte immer aufwärts), damit Server und Panel dieselbe ganze Zahl bekommen."""
    return math.floor(value + 0.5)


def _in_poly(x: float, y: float, pts: list[tuple[int, int]] | list[list[int]]) -> bool:
    inside = False
    j = len(pts) - 1
    for i in range(len(pts)):
        xi, yi = pts[i]
        xj, yj = pts[j]
        if (yi > y) != (yj > y) and x < ((xj - xi) * (y - yi)) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def _edge_dist(x: float, y: float, a: Any, b: Any) -> float:
    dx, dy = b[0] - a[0], b[1] - a[1]
    length = dx * dx + dy * dy
    t = max(0.0, min(1.0, ((x - a[0]) * dx + (y - a[1]) * dy) / length)) if length else 0.0
    return math.hypot(x - (a[0] + t * dx), y - (a[1] + t * dy))


def label_point(pts: list[tuple[int, int]] | list[list[int]]) -> tuple[float, float]:
    """Punkt im Innern mit dem grössten Abstand zum Rand (wie `labelPoint` im Panel: Gitter 16 × 16, der erste beste Punkt gewinnt)."""
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    best = ((x0 + x1) / 2, (y0 + y1) / 2)
    dist = -1.0
    n = 16
    for i in range(n):
        for j in range(n):
            px, py = x0 + ((x1 - x0) * (i + 0.5)) / n, y0 + ((y1 - y0) * (j + 0.5)) / n
            if not _in_poly(px, py, pts):
                continue
            d = min(_edge_dist(px, py, q, pts[(k + 1) % len(pts)]) for k, q in enumerate(pts))
            if d > dist:
                dist = d
                best = (px, py)
    return best


def _legacy_label(pts: list[tuple[int, int]], pos: str, name: str, size: str, width: int) -> tuple[int, int]:
    """Punkt eines manuellen Namens, der aussieht wie die frühere Lage "left" oder "right" (siehe oben)."""
    cx, cy = label_point(pts)
    xs = [p[0] for p in pts]
    hits = [x for x in range(min(xs), max(xs) + 1, _LABEL_STEP) if _in_poly(x, cy, pts)]
    if not hits:  # wie im Panel: findet sich keine Zeile, stand der Name in der Mitte
        return _js_round(cx), _js_round(cy)
    half = min(_LABEL_MAX, len(name) * _LABEL_CHAR * _LABEL_FONT.get(size, 12) / _LABEL_PX) / 2
    x = hits[0] + _LABEL_PAD + half if pos == "left" else hits[-1] - _LABEL_PAD - half
    return min(width, max(0, _js_round(x))), _js_round(cy)


def has_legacy_labels(raw_floors: Any) -> bool:
    """Tragen gespeicherte Stockwerke noch eine Lage "left" oder "right"? (dann werden sie beim Laden umgerechnet und geschrieben)"""
    if not isinstance(raw_floors, list):
        return False
    return any(
        isinstance(room, dict) and room.get("label") in LEGACY_ROOM_LABELS
        for floor in raw_floors if isinstance(floor, dict) and isinstance(floor.get("rooms"), list)
        for room in floor["rooms"]
    )


def snapshot_labels(plan: Any) -> Any:
    """
    Abbild des Plans in einer gespeicherten Aufzeichnung (bis 1.141.x) für die Wiedergabe: "left" und "right" werden "manual" wie beim Laden eines
    Plans. Das Abbild in der Ablage bleibt, wie es ist (ein Backup rechnet beim Einlesen ohnehin um); jeder Fehler lässt das Abbild unverändert.
    """
    try:
        if not isinstance(plan, dict) or not has_legacy_labels(plan.get("floors")):
            return plan
        floors = []
        for floor in plan["floors"]:
            rooms = []
            for room in floor.get("rooms", []) if isinstance(floor, dict) else []:
                if isinstance(room, dict) and room.get("label") in LEGACY_ROOM_LABELS:
                    size = room.get("size", floor.get("size", "m"))
                    lx, ly = _legacy_label([tuple(p) for p in room["pts"]], room["label"], room["name"], size if size in ROOM_SIZES else "m", PLAN_WIDTH)
                    room = {**room, "label": "manual", "lx": lx, "ly": min(int(floor.get("h") or ly), max(0, ly))}
                rooms.append(room)
            floors.append({**floor, "rooms": rooms} if isinstance(floor, dict) else floor)
        return {**plan, "floors": floors}
    except Exception:  # noqa: BLE001 - die Wiedergabe zeigt nur an: ein Fehler lässt das Abbild, wie es war
        _LOGGER.debug("A recorded plan could not be converted to manual room names")
        return plan


def _room(raw: Any, path: str, width: int, height: int, seen_rooms: set[str], names: set[str], legacy: bool = False, floor_size: str = "m") -> dict[str, Any]:
    if not isinstance(raw, dict):
        raise PlanError("invalid_plan", path)
    room_id = raw.get("id")
    if not isinstance(room_id, str) or not ROOM_ID.match(room_id) or room_id in seen_rooms:
        raise PlanError("invalid_plan", f"{path}.id")
    seen_rooms.add(room_id)
    name = clean_name(raw.get("name"), f"{path}.name")
    # Bereich von Home Assistant (seit 1.119.0): nur die Kennung, nie ein freier Text. Ohne Angabe ist die Form eine Zone mit eigenem Namen.
    # Mehrere Formen dürfen denselben Bereich tragen (sie heissen dann gleich); nur Zonen brauchen untereinander verschiedene Namen.
    area = raw.get("area")
    if area is not None:
        if not isinstance(area, str) or not AREA.match(area):
            raise PlanError("invalid_room", f"{path}.area")
    else:
        if name.casefold() in names:
            raise PlanError("name_taken", f"{path}.name")
        names.add(name.casefold())
    pts_raw = raw.get("pts")
    if not isinstance(pts_raw, list) or len(pts_raw) > MAX_PLAN_POINTS + 1:
        raise PlanError("invalid_room", f"{path}.pts")
    points: list[tuple[int, int]] = []
    for point in pts_raw:
        if not isinstance(point, (list, tuple)) or len(point) != 2 or not _int(point[0]) or not _int(point[1]):
            raise PlanError("invalid_room", f"{path}.pts")
        x, y = point
        if not 0 <= x <= width or not 0 <= y <= height:
            raise PlanError("invalid_room", f"{path}.pts")
        if not points or points[-1] != (x, y):  # zwei gleiche Punkte hintereinander sind einer
            points.append((x, y))
    if len(points) > 1 and points[0] == points[-1]:
        points.pop()
    if not 3 <= len(points) <= MAX_PLAN_POINTS or _area(points) == 0:
        raise PlanError("invalid_room", f"{path}.pts")
    sensors_raw = raw.get("sensors", [])
    if not isinstance(sensors_raw, list) or len(sensors_raw) > MAX_PLAN_ROOM_SENSORS:
        raise PlanError("invalid_plan", f"{path}.sensors")
    sensors: list[str] = []
    for sensor in sensors_raw:
        if not isinstance(sensor, str) or not SENSOR.match(sensor) or sensor in sensors:
            raise PlanError("invalid_plan", f"{path}.sensors")
        sensors.append(sensor)
    # Ausgeschlossene Sensoren (seit 1.174.0, Frage und Entscheid des Nutzers 2026-12-08, Mockups "zone-ausschluss-v1"/"-v2"): Sensoren, die in der Form
    # liegen, aber von Hand abgewählt wurden; Verschieben, Vergrössern und Neu zeichnen nehmen sie nicht wieder auf. Nur Kennungen, nie einer, der
    # zur Form gehört; ohne Eintrag fehlt das Feld. Ob ein Sensor noch in der Form liegt, prüft validate_floors (dort sind die Symbole bekannt)
    out_raw = raw.get("out", [])
    if not isinstance(out_raw, list) or len(out_raw) > MAX_PLAN_ROOM_SENSORS:
        raise PlanError("invalid_plan", f"{path}.out")
    out: list[str] = []
    for sensor in out_raw:
        if not isinstance(sensor, str) or not SENSOR.match(sensor) or sensor in out:
            raise PlanError("invalid_plan", f"{path}.out")
        if sensor not in sensors:
            out.append(sensor)
    # Lage des Raumnamens auf dem Plan (1.114.0): nur diese Werte; "center" ist der Standard und wird nie gespeichert (ältere Pläne bleiben unverändert)
    label = raw.get("label", "center")
    spot: tuple[int, int] | None = None
    if legacy and label in LEGACY_ROOM_LABELS:
        size = raw.get("size", floor_size)
        spot = _legacy_label(points, label, name, size if size in ROOM_SIZES else "m", width)
        label = "manual"
    if label not in ROOM_LABELS:
        raise PlanError("invalid_room", f"{path}.label")
    if label == "manual" and spot is None:
        # Punkt des Namens: ganze Zahlen auf dem Plan wie jede Koordinate, nie ausserhalb (nie ein freier Wert vom Browser)
        lx, ly = raw.get("lx"), raw.get("ly")
        if not _int(lx) or not _int(ly) or not 0 <= lx <= width or not 0 <= ly <= height:
            raise PlanError("invalid_room", f"{path}.lx")
        spot = (lx, ly)
    room = {"id": room_id, "name": name, "pts": [[x, y] for x, y in points], "sensors": sensors}
    if area is not None:
        room["area"] = area
    if label != "center":
        room["label"] = label
    if spot is not None:  # nur bei "manual"; bei jeder anderen Lage fällt ein Punkt weg
        room["lx"], room["ly"] = min(width, max(0, spot[0])), min(height, max(0, spot[1]))
    # Schriftgrösse des Raumnamens: nur diese Werte (nie ein freier Wert vom Browser: er käme als CSS ins Panel). Seit 1.117.0 gilt ohne Angabe
    # die Schriftgrösse des Stockwerks; ein eigener Wert des Raums überschreibt sie und wird gespeichert, auch "m"
    size = raw.get("size")
    if size is not None:
        if not isinstance(size, str) or size not in ROOM_SIZES:
            raise PlanError("invalid_room", f"{path}.size")
        room["size"] = size
    # Nur diese Werte (nie ein freier Wert vom Browser); ohne Angabe (Pläne bis 1.165.x) erkennt der Editor ein gerades Viereck als Rechteck
    shape = raw.get("shape")
    if shape is not None:
        if not isinstance(shape, str) or shape not in ROOM_SHAPES:
            raise PlanError("invalid_room", f"{path}.shape")
        room["shape"] = shape
    if out:
        room["out"] = out
    return room


# Lage des Planbilds (seit 1.115.0): Verschiebung in Planeinheiten, Massstab in Promille (1000 = Bild füllt den Plan), Drehung in Zehntelgrad.
# Nur Abweichungen vom Standard werden gespeichert (ältere Pläne bleiben unverändert).
IMAGE_TF_DEFAULT = {"x": 0, "y": 0, "s": 1000, "r": 0}
IMAGE_TF_RANGES = {"x": (-2000, 2000), "y": (-2000, 2000), "s": (200, 5000), "r": (-1800, 1800)}


def _image_tf(raw: Any, has_image: bool, path: str) -> dict[str, int] | None:
    """Lage des Bildes prüfen; None = Standard (wird nicht gespeichert). Unbekannte Schlüssel und Werte ausserhalb der Grenzen werden abgelehnt."""
    if raw is None:
        return None
    if not isinstance(raw, dict) or not has_image or set(raw) - set(IMAGE_TF_DEFAULT):
        raise PlanError("invalid_plan", path)
    tf = dict(IMAGE_TF_DEFAULT)
    for key, value in raw.items():
        low, high = IMAGE_TF_RANGES[key]
        if not _int(value) or not low <= value <= high:
            raise PlanError("invalid_plan", f"{path}.{key}")
        tf[key] = value
    return None if tf == IMAGE_TF_DEFAULT else tf


# Ansicht eines Stockwerks für alle Geräte (seit 1.119.0, Wunsch des Nutzers 2026-12-03): der Ausschnitt, den "Ansicht fixieren" im Editor
# festlegt. Zoom in Promille (1000 = ganzer Plan), linke obere Ecke der Fläche in Promille des Rahmens. Der Standard wird nie gespeichert.
FLOOR_VIEW_DEFAULT = {"z": 1000, "x": 0, "y": 0}
FLOOR_VIEW_RANGES = {"z": (500, 8000), "x": (-8000, 1000), "y": (-8000, 1000)}


def _floor_view(raw: Any, path: str) -> dict[str, int] | None:
    if raw is None:
        return None
    if not isinstance(raw, dict) or set(raw) != set(FLOOR_VIEW_RANGES):
        raise PlanError("invalid_plan", path)
    for key, (low, high) in FLOOR_VIEW_RANGES.items():
        if not _int(raw[key]) or not low <= raw[key] <= high:
            raise PlanError("invalid_plan", f"{path}.{key}")
    view = {key: raw[key] for key in FLOOR_VIEW_RANGES}
    return None if view == FLOOR_VIEW_DEFAULT else view


# 3D-Modell eines Stockwerks (2.2.0, Wunsch und Entscheide des Nutzers 2026-12-10, Mockup plan-3d-v1). Gerechnet wird es im Browser aus dem Planbild;
# gespeichert wird nur, was der Nutzer festlegt: ob es das Modell gibt (`on`), die Wandhöhe in Zentimetern (`h`), die Ansicht, mit der das Stockwerk
# startet (`std` "2d", sonst 3D, und der Blickwinkel `cam`: Drehung `a` in Grad, Neigung `t` in Grad, Zoom `z` in Promille), und die Korrekturen als
# Punkte auf dem Bild: ausgeblendete Wandstücke (`hide`) und Öffnungen mit anderer Art (`kinds`). Punkte statt Nummern, damit eine Korrektur eine neue
# Erkennung übersteht. Nur ganze Zahlen in Grenzen und Arten aus der Liste, nie ein freier Wert; der Standard wird nie gespeichert.
MODEL_KINDS = ("door", "window", "pass", "wall", "slide", "garage", "balcony", "windowfull", "none")  # seit 2.9.0 Schiebetür und Garagentor, seit 2.17.0 "none" (entfernte Öffnung)
MODEL_OP_KINDS = ("door", "window", "pass", "slide", "garage", "balcony", "windowfull", "stairup", "stairdown", "sofa", "sofal", "table", "bed", "dresser", "wardrobe", "sideboard", "desk", "kitchen", "toilet", "basin", "dining", "shower", "bathtub", "fridge", "chair", "tv", "plant", "shelf", "island", "tvset")  # von Hand gesetzte Öffnung (2.9.0): nie "wall"; Treppen seit 2.22.0, Möbel seit 2.23.0
MODEL_OP_MIN = 6  # kleinste Seite einer von Hand gesetzten Öffnung (Planeinheiten)
MODEL_SCALE_CM = (10, 10000)  # Länge der Massstab-Strecke in Wirklichkeit (cm)
MODEL_SCALE_PLAN_M = (2, 200)  # so breit darf der ganze Plan mit dem Massstab sein (Meter)
MODEL_SCALE_MIN = 20  # die Strecke ist auf dem Bild mindestens so lang (Planeinheiten)
MODEL_WALL_H = (200, 400)
MODEL_WALL_H_DEFAULT = 250
MODEL_CAM_DEFAULT = {"a": -30, "t": 50, "z": 1000}
MODEL_CAM_RANGES = {"a": (-180, 180), "t": (15, 89), "z": (500, 3000)}
MODEL_CAM_PAN = 1000  # Blickpunkt höchstens so weit neben der Mitte (Planeinheiten, seit 2.10.0)
MODEL_KEYS = {"on", "h", "std", "cam", "hide", "kinds", "heights", "walls", "links", "thin", "areas", "crop", "scale", "ops", "flips", "cuts", "blocks", "det"}
# Erkennung (2.36.0, Wunsch des Nutzers 2026-12-19: Wände als durchgehende Züge): 2 = die neue Zerlegung des Panels (plan3d.js detectModel). Ohne Angabe
# rechnet das Panel wie bisher: die Korrekturen eines gespeicherten Modells sind Punkte auf den Stücken der alten Zerlegung und träfen bei der neuen
# ganze Wände; umgestellt wird im Editor (plan3d.upgradeFix), nie von selbst. Nur 2 wird gespeichert, jeder andere Wert abgelehnt
MODEL_DET = 2
# 2.6.0 (Wunsch des Nutzers 2026-12-11): Zuschnitt des Modells, kleinste Seite in Planeinheiten (wie plan3d.js CROP_MIN)
MODEL_CROP_MIN = 60
# 2.3.0 (Entscheide des Nutzers 2026-12-10): eigene Höhe eines Wandstücks, Zugs oder einer gezeichneten Wand in cm, Dicke gezeichneter Wände in
# Planeinheiten (wie plan3d.js PIECE_H, WALL_T; Test vergleicht beide Seiten)
MODEL_PIECE_H = (30, 400)
# Möbel mit eigener Höhe (2.31.0, Wunsch des Nutzers 2026-12-17): ein sechster Wert in `ops`, Zentimeter in MODEL_PIECE_H; nur diese Arten
MODEL_FURN_H_KINDS = ("wardrobe", "dresser", "sideboard", "fridge", "shelf")
MODEL_FLIP_MAX = 23  # umgedreht (2.9.0, Bits 1 bis 4) und Türblatt (2.34.0: 0, 8, 16 dazu)
MODEL_STAIR_KINDS = ("stairup", "stairdown")
MODEL_RAIL_MAX = 63  # Geländer einer Treppe (2.32.0): Art in Bit 0 und 1 (0 keins, 1 Stäbe, 2 Glas, 3 Mauer), darüber vier Bits für die Seiten (links, rechts, Ende, Anfang)
# Dicke bis 200 (Wunsch des Nutzers 2026-12-15: Schränke mit einer gezeichneten Wand abdecken; bis dahin 40)
MODEL_WALL_T = (2, 200)
# Block (Entscheid des Nutzers 2026-12-15, "Eigene Höhe, Holzton"): Möbel, Schränke, Holz. Keine Wand: eigene Höhe (ohne Angabe MODEL_BLOCK_CM),
# keine von Hand gesetzte Öffnung schneidet ihn. Gezeichnete Wand: [x0, y0, x1, y1, Dicke, cm, "block"]; erkannte Stücke: Liste `blocks` wie `hide`
# ([x, y] ein Stück, [x, y, 1] sein Zug) oder ein Rechteck [x0, y0, x1, y1] (jedes Stück mit der Mitte darin; eine Markierung ist nie ein Punkt je Stück)
MODEL_BLOCK = "block"
MODEL_BLOCK_CM = 90


def _model_point(item: Any, height: int, path: str, with_kind: bool) -> list[Any]:
    size = 3 if with_kind else 2
    if not isinstance(item, list) or len(item) != size:
        raise PlanError("invalid_plan", path)
    x, y = item[0], item[1]
    if not _int(x) or not _int(y) or not 0 <= x <= PLAN_WIDTH or not 0 <= y <= height:
        raise PlanError("invalid_plan", path)
    if with_kind and (not isinstance(item[2], str) or item[2] not in MODEL_KINDS):
        raise PlanError("invalid_plan", path)
    return [x, y, item[2]] if with_kind else [x, y]


def _model_xy(x: Any, y: Any, height: int, path: str) -> None:
    """Ein Punkt auf dem Bild (ganze Zahlen im Plan)."""
    if not (_int(x) and _int(y) and 0 <= x <= PLAN_WIDTH and 0 <= y <= height):
        raise PlanError("invalid_plan", path)


def _model_hide(item: Any, height: int, path: str) -> list[int]:
    """[x, y] blendet ein Wandstück aus, [x, y, 1] seinen ganzen Zug (2.3.0)."""
    if not isinstance(item, list) or len(item) not in (2, 3) or (len(item) == 3 and (not _int(item[2]) or item[2] != 1)):
        raise PlanError("invalid_plan", path)
    _model_xy(item[0], item[1], height, path)
    return [item[0], item[1], 1] if len(item) == 3 else [item[0], item[1]]


def _model_height(item: Any, height: int, path: str) -> list[int]:
    """[x, y, cm] eigene Höhe eines Wandstücks, [x, y, cm, 1] seines ganzen Zugs (2.3.0)."""
    if not isinstance(item, list) or len(item) not in (3, 4) or (len(item) == 4 and (not _int(item[3]) or item[3] != 1)):
        raise PlanError("invalid_plan", path)
    _model_xy(item[0], item[1], height, path)
    if not _int(item[2]) or not MODEL_PIECE_H[0] <= item[2] <= MODEL_PIECE_H[1]:
        raise PlanError("invalid_plan", path)
    return list(item)


def _model_wall(item: Any, height: int, path: str) -> list[Any]:
    """Gezeichnete Wand [x0, y0, x1, y1, Dicke] oder mit eigener Höhe [..., cm] (2.3.0), als Block [..., cm, "block"] (2026-12-15); nie ohne Länge."""
    if not isinstance(item, list) or len(item) not in (5, 6, 7) or (len(item) == 7 and item[6] != MODEL_BLOCK):
        raise PlanError("invalid_plan", path)
    _model_xy(item[0], item[1], height, path)
    _model_xy(item[2], item[3], height, path)
    if item[0] == item[2] and item[1] == item[3]:
        raise PlanError("invalid_plan", path)
    if not _int(item[4]) or not MODEL_WALL_T[0] <= item[4] <= MODEL_WALL_T[1]:
        raise PlanError("invalid_plan", path)
    if len(item) >= 6 and (not _int(item[5]) or not MODEL_PIECE_H[0] <= item[5] <= MODEL_PIECE_H[1]):
        raise PlanError("invalid_plan", path)
    return list(item)


def _model_block(item: Any, height: int, path: str) -> list[int]:
    """Block auf erkannten Stücken (2026-12-15): [x, y] ein Stück, [x, y, 1] sein Zug, [x0, y0, x1, y1] jedes Stück mit der Mitte im Rechteck."""
    if isinstance(item, list) and len(item) == 4:
        for x, y in (item[:2], item[2:4]):
            _model_xy(x, y, height, path)
        if not (item[0] < item[2] and item[1] < item[3]):
            raise PlanError("invalid_plan", path)
        return list(item)
    return _model_hide(item, height, path)


def _model_area(item: Any, height: int, path: str) -> list[int]:
    """Bereich (2.5.0): [x0, y0, x1, y1] blendet die Stücke darin aus, [x0, y0, x1, y1, cm] gibt ihnen eine Höhe; nie ohne Fläche."""
    if not isinstance(item, list) or len(item) not in (4, 5):
        raise PlanError("invalid_plan", path)
    for corner in ((item[0], item[1]), (item[2], item[3])):
        _model_xy(*corner, height, path)
    if not (item[0] < item[2] and item[1] < item[3]):
        raise PlanError("invalid_plan", path)
    if len(item) == 5 and (not _int(item[4]) or not MODEL_PIECE_H[0] <= item[4] <= MODEL_PIECE_H[1]):
        raise PlanError("invalid_plan", path)
    return list(item)


def _model_cut(item: Any, height: int, path: str) -> list[int]:
    """
    Ausgeschnittenes Rechteck (2.17.0): [x0, y0, x1, y1] auf dem Bild, nimmt im Modell genau das weg, was darin liegt; nie ohne Fläche.
    [x0, y0, x1, y1, 1] schneidet auch ein Loch in den Boden (Schalter "Auch den Boden ausschneiden"); nie ein anderer Wert an fünfter Stelle.
    """
    if not isinstance(item, list) or len(item) not in (4, 5) or (len(item) == 5 and (not _int(item[4]) or item[4] != 1)):
        raise PlanError("invalid_plan", path)
    _model_area(item[:4], height, path)
    return list(item)


def _model_crop(raw: Any, height: int, path: str) -> list[int] | None:
    """Zuschnitt (2.6.0): [x0, y0, x1, y1] auf dem Bild; nie ohne Fläche, nie kleiner als MODEL_CROP_MIN; der ganze Plan wird nicht gespeichert."""
    if raw is None:
        return None
    if not isinstance(raw, list) or len(raw) != 4:
        raise PlanError("invalid_plan", path)
    _model_xy(raw[0], raw[1], height, path)
    _model_xy(raw[2], raw[3], height, path)
    if raw[2] - raw[0] < MODEL_CROP_MIN or raw[3] - raw[1] < MODEL_CROP_MIN:
        raise PlanError("invalid_plan", path)
    return None if raw == [0, 0, PLAN_WIDTH, height] else list(raw)


def _floor_crop(raw: Any, has_image: bool, height: int, path: str) -> list[int] | None:
    """Zuschnitt des Planbilds (2.13.0, Wunsch des Nutzers 2026-12-12): dieselben Regeln wie der Zuschnitt des 3D-Modells, nur mit Bild."""
    if raw is not None and not has_image:
        raise PlanError("invalid_plan", path)
    return _model_crop(raw, height, path)


def fit_model_crop(model_crop: list[int] | None, floor_crop: list[int] | None) -> list[int] | None:
    """
    Der Zuschnitt des Planbilds ist führend (2.13.0): das 3D-Modell liegt immer darin. Ein eigener Zuschnitt des Modells wird auf ihn begrenzt;
    gleich wie er, kleiner als MODEL_CROP_MIN oder ohne Überlappung fällt er weg (dann gilt der des Planbilds). Nie eine Ablehnung: ältere
    Ablagen und Backups sollen gültig bleiben.
    """
    if not model_crop or not floor_crop:
        return model_crop
    box = [max(model_crop[0], floor_crop[0]), max(model_crop[1], floor_crop[1]), min(model_crop[2], floor_crop[2]), min(model_crop[3], floor_crop[3])]
    if box[2] - box[0] < MODEL_CROP_MIN or box[3] - box[1] < MODEL_CROP_MIN or box == list(floor_crop):
        return None
    return box


def _model_scale(seg: Any, height: int, path: str) -> list[int] | None:
    """Massstab (2.9.0): [x0, y0, x1, y1, cm], eine Strecke auf dem Bild und ihre wirkliche Länge; nie eine zu kurze Strecke."""
    if seg is None:
        return None
    if not isinstance(seg, list) or len(seg) != 5:
        raise PlanError("invalid_plan", path)
    for end in ((seg[0], seg[1]), (seg[2], seg[3])):
        _model_xy(end[0], end[1], height, path)
    if (seg[2] - seg[0]) ** 2 + (seg[3] - seg[1]) ** 2 < MODEL_SCALE_MIN**2:
        raise PlanError("invalid_plan", path)
    if not _int(seg[4]) or not MODEL_SCALE_CM[0] <= seg[4] <= MODEL_SCALE_CM[1]:
        raise PlanError("invalid_plan", path)
    # Der ganze Plan wäre damit so viele Meter breit: ein Tippfehler darf nie ein Modell mit absurden Höhen ergeben
    plan_m = seg[4] / 100 / ((seg[2] - seg[0]) ** 2 + (seg[3] - seg[1]) ** 2) ** 0.5 * PLAN_WIDTH
    if not MODEL_SCALE_PLAN_M[0] <= plan_m <= MODEL_SCALE_PLAN_M[1]:
        raise PlanError("invalid_plan", path)
    return list(seg)


def _model_op(item: Any, height: int, path: str) -> list[Any]:
    """Von Hand gesetzte Öffnung (2.9.0): [x0, y0, x1, y1, Art], ein Rechteck in einer Wand; nie ohne Fläche, nie eine freie Art. Seit 2.31.0 bei
    Schrank, Kommode, Sideboard und Kühlschrank optional die eigene Höhe in cm an sechster Stelle (MODEL_FURN_H_KINDS, MODEL_PIECE_H)."""
    if not isinstance(item, list) or len(item) not in (5, 6):
        raise PlanError("invalid_plan", path)
    for corner in ((item[0], item[1]), (item[2], item[3])):
        _model_xy(corner[0], corner[1], height, path)
    if item[2] - item[0] < MODEL_OP_MIN or item[3] - item[1] < MODEL_OP_MIN:
        raise PlanError("invalid_plan", path)
    if not isinstance(item[4], str) or item[4] not in MODEL_OP_KINDS:
        raise PlanError("invalid_plan", path)
    if len(item) == 6:
        if item[4] in MODEL_STAIR_KINDS:
            if not _int(item[5]) or not 0 <= item[5] <= MODEL_RAIL_MAX:
                raise PlanError("invalid_plan", path)
        elif item[4] not in MODEL_FURN_H_KINDS or not _int(item[5]) or not MODEL_PIECE_H[0] <= item[5] <= MODEL_PIECE_H[1]:
            raise PlanError("invalid_plan", path)
    return list(item)


def _model_flip(item: Any, height: int, path: str) -> list[int]:
    """Umgedrehte Öffnung (2.9.0): [x, y, n]; n = 1 Anschlag am anderen Ende, 2 öffnet zur anderen Seite, 3 beides; seit 2.28.0 Bit 4: die Richtung
    steht quer zur längeren Seite (ein Möbel dreht sich beim Grösserziehen nicht mehr), also 1 bis 7; seit 2.34.0 Bit 8 und 16 das Türblatt einer Tür ohne
    Sensor (8 angelehnt, 16 offen, beide zugleich gibt es nicht), also 1 bis 23."""
    if not isinstance(item, list) or len(item) != 3 or not _int(item[2]) or not 1 <= item[2] <= MODEL_FLIP_MAX:
        raise PlanError("invalid_plan", path)
    _model_xy(item[0], item[1], height, path)
    return list(item)


def _model_link(item: Any, height: int, path: str) -> list[Any]:
    """Verknüpfung von Hand: [Sensor, x, y] mit der Öffnung an diesem Punkt, [Sensor] mit keiner (2.3.0)."""
    if not isinstance(item, list) or len(item) not in (1, 3) or not isinstance(item[0], str) or not SENSOR.match(item[0]):
        raise PlanError("invalid_plan", path)
    if len(item) == 3:
        _model_xy(item[1], item[2], height, path)
    return list(item)


def _floor_model(raw: Any, height: int, path: str) -> dict[str, Any] | None:
    """3D-Modell prüfen; None = nichts festgelegt (wird nicht gespeichert)."""
    if raw is None:
        return None
    if not isinstance(raw, dict) or set(raw) - MODEL_KEYS or not isinstance(raw.get("on"), bool):
        raise PlanError("invalid_plan", path)
    wall_h = raw.get("h", MODEL_WALL_H_DEFAULT)
    if not _int(wall_h) or not MODEL_WALL_H[0] <= wall_h <= MODEL_WALL_H[1]:
        raise PlanError("invalid_plan", f"{path}.h")
    std = raw.get("std", "3d")
    if std not in ("2d", "3d"):
        raise PlanError("invalid_plan", f"{path}.std")
    cam_raw = raw.get("cam", MODEL_CAM_DEFAULT)
    # Verschieben (2.10.0): px, py dürfen dazu stehen (Blickpunkt neben der Mitte), 0 wird nie gespeichert
    if not isinstance(cam_raw, dict) or not set(MODEL_CAM_RANGES) <= set(cam_raw) or set(cam_raw) - set(MODEL_CAM_RANGES) - {"px", "py"}:
        raise PlanError("invalid_plan", f"{path}.cam")
    for key, (low, high) in MODEL_CAM_RANGES.items():
        if not _int(cam_raw[key]) or not low <= cam_raw[key] <= high:
            raise PlanError("invalid_plan", f"{path}.cam.{key}")
    cam = {key: cam_raw[key] for key in MODEL_CAM_RANGES}
    for key in ("px", "py"):
        shift = cam_raw.get(key, 0)
        if not _int(shift) or not -MODEL_CAM_PAN <= shift <= MODEL_CAM_PAN:
            raise PlanError("invalid_plan", f"{path}.cam.{key}")
        if shift:
            cam[key] = shift
    fixes: dict[str, list[list[Any]]] = {}
    checks = {
        "hide": _model_hide,
        "kinds": lambda item, h, p: _model_point(item, h, p, True),
        "heights": _model_height,
        "walls": _model_wall,
        "links": _model_link,
        "areas": _model_area,
        "ops": _model_op,
        "flips": _model_flip,
        "cuts": _model_cut,
        "blocks": _model_block,
    }
    for key, check in checks.items():
        items = raw.get(key, [])
        if not isinstance(items, list):
            raise PlanError("invalid_plan", f"{path}.{key}")
        if len(items) > MAX_PLAN_MODEL_FIXES:
            raise PlanError("limit_reached", f"{path}.{key}")
        fixes[key] = [check(item, height, f"{path}.{key}[{i}]") for i, item in enumerate(items)]
    # Je Sensor höchstens eine Verknüpfung von Hand
    if len({item[0] for item in fixes["links"]}) != len(fixes["links"]):
        raise PlanError("invalid_plan", f"{path}.links")
    crop = _model_crop(raw.get("crop"), height, f"{path}.crop")
    scale = _model_scale(raw.get("scale"), height, f"{path}.scale")
    # "Auch dünne Linien" (2.3.0): nur True wird gespeichert, ohne Angabe gilt aus
    thin = raw.get("thin", False)
    if thin is not True and thin is not False:
        raise PlanError("invalid_plan", f"{path}.thin")
    # Nur die ganze Zahl MODEL_DET; auch null ist kein Wert (ohne Angabe gilt die alte Erkennung)
    has_det = "det" in raw
    if has_det and (not _int(raw["det"]) or raw["det"] != MODEL_DET):
        raise PlanError("invalid_plan", f"{path}.det")
    model: dict[str, Any] = {"on": raw["on"]}
    if wall_h != MODEL_WALL_H_DEFAULT:
        model["h"] = wall_h
    if std != "3d":
        model["std"] = std
    if cam != MODEL_CAM_DEFAULT:
        model["cam"] = cam
    for key, items in fixes.items():
        if items:
            model[key] = items
    if thin:
        model["thin"] = True
    if has_det:
        model["det"] = MODEL_DET
    if crop:
        model["crop"] = crop
    if scale:
        model["scale"] = scale
    return model if model != {"on": False} else None


# Höhen, die ein erlaubtes Planbild ergeben kann (Breite immer PLAN_WIDTH): vom flachsten bis zum schmalsten Bild. Sie gelten auch ohne Bild
SNAPSHOT_IMAGE_HEIGHT: tuple[int, int] = (round(PLAN_WIDTH * MIN_PLAN_SIDE / MAX_PLAN_SIDE), round(PLAN_WIDTH * MAX_PLAN_SIDE / MIN_PLAN_SIDE))


def validate_floors(raw: Any, images: dict[str, dict[str, Any]], legacy: bool = False) -> list[dict[str, Any]]:
    """
    Stockwerke prüfen und in die gespeicherte Form bringen (Reihenfolge der Schlüssel fest, Höhe aus dem Bild). `images`: die bekannten Bilder mit
    ihren Massen. Wirft PlanError mit Schlüssel und Stelle; es gibt keinen Teil-Erfolg.

    `legacy`: Daten, die eine frühere Version geschrieben hat (Ablage, Backup, Aufzeichnung). Nur dann werden die Lagen "left" und "right" des
    Raumnamens angenommen und zu "manual" umgerechnet; der Editor (`save_plans`) kann sie nicht mehr senden.
    """
    if not isinstance(raw, list):
        raise PlanError("invalid_plan", "floors")
    if len(raw) > MAX_PLAN_FLOORS:
        raise PlanError("limit_reached", "floors")
    floors: list[dict[str, Any]] = []
    seen_floors: set[str] = set()
    floor_names: set[str] = set()
    seen_rooms: set[str] = set()
    seen_marks: set[str] = set()
    for fi, item in enumerate(raw):
        path = f"floors[{fi}]"
        if not isinstance(item, dict):
            raise PlanError("invalid_plan", path)
        floor_id = item.get("id")
        if not isinstance(floor_id, str) or not FLOOR_ID.match(floor_id) or floor_id in seen_floors:
            raise PlanError("invalid_plan", f"{path}.id")
        seen_floors.add(floor_id)
        name = clean_name(item.get("name"), f"{path}.name")
        if name.casefold() in floor_names:
            raise PlanError("name_taken", f"{path}.name")
        floor_names.add(name.casefold())
        short = _short_of(item.get("short"), name, f"{path}.short")
        image = item.get("image")
        if image is not None:
            if not isinstance(image, str) or not IMAGE_ID.match(image):
                raise PlanError("invalid_plan", f"{path}.image")
            if image not in images:
                raise PlanError("image_missing", f"{path}.image")
            height = round(PLAN_WIDTH * images[image]["h"] / images[image]["w"])
        else:
            # Jede Höhe, die ein Bild ergeben kann (Review LOG-19): fehlt die Bilddatei oder nimmt der Editor das Bild weg, behält das Stockwerk seine
            # Höhe, damit Sensoren, Räume und 3D-Modell bleiben, wo sie sind
            height = item.get("h", PLAN_DEFAULT_HEIGHT)
            if not _int(height) or not SNAPSHOT_IMAGE_HEIGHT[0] <= height <= SNAPSHOT_IMAGE_HEIGHT[1]:
                raise PlanError("invalid_plan", f"{path}.h")
        tf = _image_tf(item.get("tf"), image is not None, f"{path}.tf")
        view = _floor_view(item.get("view"), f"{path}.view")
        model = _floor_model(item.get("model"), height, f"{path}.model")
        crop = _floor_crop(item.get("crop"), image is not None, height, f"{path}.crop")
        if model and crop:
            fitted = fit_model_crop(model.get("crop"), crop)
            if fitted:
                model["crop"] = fitted
            else:
                model.pop("crop", None)
                # Ein ausgeschaltetes Modell ohne Korrekturen wird nie gespeichert (wie in _floor_model; Review 2026-12-14, FILES-16)
                if model == {"on": False}:
                    model = None
        icon = item.get("icon")
        if icon is not None and (not isinstance(icon, str) or icon not in FLOOR_ICONS):
            raise PlanError("invalid_plan", f"{path}.icon")
        # Schriftgrösse der Raumnamen dieses Stockwerks (1.117.0): Standard für alle Räume ohne eigenen Wert; "m" wird nie gespeichert
        floor_size = item.get("size", "m")
        if not isinstance(floor_size, str) or floor_size not in ROOM_SIZES:
            raise PlanError("invalid_plan", f"{path}.size")
        marks_raw = item.get("marks", [])
        if not isinstance(marks_raw, list) or len(seen_marks) + len(marks_raw) > MAX_PLAN_MARKS:
            raise PlanError("limit_reached", f"{path}.marks")
        marks: list[dict[str, Any]] = []
        for mi, mark in enumerate(marks_raw):
            mpath = f"{path}.marks[{mi}]"
            if not isinstance(mark, dict) or not isinstance(mark.get("e"), str) or not SENSOR.match(mark["e"]) or mark["e"] in seen_marks:
                raise PlanError("invalid_plan", mpath)
            x, y = mark.get("x"), mark.get("y")
            if not _int(x) or not _int(y) or not 0 <= x <= PLAN_WIDTH or not 0 <= y <= height:
                raise PlanError("invalid_plan", mpath)
            seen_marks.add(mark["e"])
            placed: dict[str, Any] = {"e": mark["e"], "x": x, "y": y}
            if mark.get("name") is not None:
                placed["name"] = clean_name(mark["name"], f"{mpath}.name", MAX_DISPLAY_NAME)
            if mark.get("label") is not None:
                if not isinstance(mark["label"], str) or mark["label"] not in MARK_LABELS:
                    raise PlanError("invalid_plan", f"{mpath}.label")
                placed["label"] = mark["label"]
            marks.append(placed)
        rooms_raw = item.get("rooms", [])
        if not isinstance(rooms_raw, list) or len(rooms_raw) > MAX_PLAN_ROOMS:
            raise PlanError("limit_reached", f"{path}.rooms")
        room_names: set[str] = set()
        rooms = [_room(room, f"{path}.rooms[{ri}]", PLAN_WIDTH, height, seen_rooms, room_names, legacy, floor_size) for ri, room in enumerate(rooms_raw)]
        # Ein ausgeschlossener Sensor zählt nur, solange er auf diesem Stockwerk in der Form liegt (1.174.0): liegt er ausserhalb (Form verkleinert,
        # Sensor verschoben oder vom Plan entfernt), fällt er weg; kommt er später wieder hinein, nimmt die Form ihn wieder auf
        at = {m["e"]: (m["x"], m["y"]) for m in marks}
        for room in rooms:
            if "out" in room:
                room["out"] = [e for e in room["out"] if e in at and _in_poly(at[e][0], at[e][1], room["pts"])]
                if not room["out"]:
                    del room["out"]
        floor = {"id": floor_id, "name": name, "short": short, "image": image, "h": height, "marks": marks, "rooms": rooms}
        if tf:
            floor["tf"] = tf
        if floor_size != "m":
            floor["size"] = floor_size
        if view:
            floor["view"] = view
        if crop:
            floor["crop"] = crop
        if icon:
            floor["icon"] = icon
        if model:
            floor["model"] = model
        floors.append(floor)
    return floors


# Stand der Koordinaten (seit 1.117.1). Bis 1.116.0 galt `tf` nur für das Bild: Räume und Sensoren standen in Koordinaten der Fläche. Seit 1.117.0
# gilt `tf` für den ganzen Inhalt, die Koordinaten liegen auf dem Bild. 1.117.0 rechnete vorhandene Pläne nicht um: bei einem ausgerichteten Bild
# standen alle Räume und Sensoren verschoben da (Meldung des Nutzers 2026-12-02). Ablage und Backup tragen darum diesen Vermerk; fehlt er, werden
# die Koordinaten einmal umgerechnet, damit der Plan aussieht wie vor dem Update.
PLAN_LAYOUT = 2


def _to_image(tf: dict[str, int], height: int, x: int, y: int) -> tuple[int, int]:
    """Punkt der Fläche -> Punkt auf dem Bild (Umkehrung von `tf`, wie `PlanUi.tfMap(...).inv` im Panel), auf den Plan begrenzt."""
    k = tf["s"] / 1000
    angle = math.radians(tf["r"] / 10)
    cx, cy = PLAN_WIDTH / 2, height / 2
    dx, dy = x - cx - tf["x"], y - cy - tf["y"]
    cos, sin = math.cos(angle), math.sin(angle)
    px, py = cx + (dx * cos + dy * sin) / k, cy + (-dx * sin + dy * cos) / k
    return min(PLAN_WIDTH, max(0, round(px))), min(height, max(0, round(py)))


def content_onto_image(floors: list[dict[str, Any]], images: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
    """
    Geprüfte Stockwerke im Stand bis 1.116.0 in den Stand seit 1.117.0 bringen: Räume und Sensoren eines Stockwerks mit ausgerichtetem Bild bekommen
    die Umkehrung von `tf`, danach stehen sie auf der Fläche, wo sie vorher standen. Stockwerke ohne `tf` bleiben, wie sie sind. Ergibt die Umrechnung
    etwas Ungültiges (ein Raum fällt am Rand zu einer Linie zusammen), bleibt dieses Stockwerk unverändert: nie geht ein Plan dabei verloren.
    """
    out: list[dict[str, Any]] = []
    for floor in floors:
        tf = floor.get("tf")
        if not tf:
            out.append(floor)
            continue
        height = floor["h"]
        moved = {
            **floor,
            "marks": [{**mark, **dict(zip(("x", "y"), _to_image(tf, height, mark["x"], mark["y"])))} for mark in floor["marks"]],
            "rooms": [
                {
                    **room, "pts": [list(_to_image(tf, height, x, y)) for x, y in room["pts"]],
                    **(dict(zip(("lx", "ly"), _to_image(tf, height, room["lx"], room["ly"]))) if "lx" in room else {}),
                }
                for room in floor["rooms"]
            ],
        }
        try:
            out.append(validate_floors([moved], images)[0])
        except PlanError as err:
            _LOGGER.warning("A floor of the floor plan could not be converted to the new image position (%s at %s) and stays as it is", err.code, err.path or "-")
            out.append(floor)
    return out


def _free_name(name: str, taken: set[str]) -> str:
    """Ein Name, den noch keine Zone des Stockwerks trägt: der Name selbst oder mit einer Zahl dahinter, nie länger als erlaubt."""
    if name.casefold() not in taken:
        return name
    for number in range(2, MAX_PLAN_ROOMS + 3):
        tail = f" {number}"
        candidate = f"{name[: MAX_PLAN_NAME - len(tail)].rstrip()}{tail}"
        if candidate.casefold() not in taken:
            return candidate
    return name


def sync_areas(floors: list[dict[str, Any]], areas: dict[str, str]) -> list[dict[str, Any]]:
    """
    Formen mit einem Bereich von Home Assistant nachführen (seit 1.119.0, Wunsch des Nutzers 2026-12-03). `areas`: Kennung -> Name der Bereiche,
    die es gibt. Gibt es den Bereich, trägt die Form seinen Namen (er folgt jeder Umbenennung); gibt es ihn nicht mehr, wird die Form zur Zone:
    die Verknüpfung fällt weg, der zuletzt bekannte Name bleibt (mit einer Zahl dahinter, wenn eine Zone des Stockwerks schon so heisst: zwei
    gleich benannte Zonen liessen die Ablage beim nächsten Laden als ungültig gelten). Form, Sensoren und alles Übrige bleiben. Ändert die
    übergebenen Stockwerke nie; ohne Änderung kommt dieselbe Liste zurück.
    """
    out: list[dict[str, Any]] = []
    changed = False
    for floor in floors:
        taken = {room["name"].casefold() for room in floor["rooms"] if "area" not in room}
        rooms: list[dict[str, Any]] = []
        for room in floor["rooms"]:
            area = room.get("area")
            if area is None:
                rooms.append(room)
                continue
            known = areas.get(area)
            if known is not None:
                # Ein Name, der nicht in den Plan passt (leer, zu lang), wird gekürzt; bleibt nichts, gilt der bisherige
                name = " ".join(str(known).split())[:MAX_PLAN_NAME].rstrip() or room["name"]
                if name != room["name"]:
                    changed = True
                    room = {**room, "name": name}
            else:
                changed = True
                room = {key: value for key, value in room.items() if key != "area"}
                room["name"] = _free_name(room["name"], taken)
                taken.add(room["name"].casefold())
            rooms.append(room)
        out.append({**floor, "rooms": rooms})
    return out if changed else floors


def valid_snapshot(raw: Any) -> dict[str, Any] | None:
    """
    Abbild des Plans in einer Alarm-Aufzeichnung aus einem Backup (1.121.0): geprüft wie ein Plan (nie ein freier Wert, der als CSS ins Panel käme).
    Die Höhe eines Stockwerks mit Bild steht im Abbild selbst (das Bild von damals muss es nicht mehr geben). Ungültig: None, die Aufzeichnung bleibt
    ohne Abbild.
    """
    floors = raw.get("floors") if isinstance(raw, dict) else None
    if not isinstance(floors, list):
        return None
    # Die Höhe eines Stockwerks mit Bild folgt dem Bild: erlaubt ist, was ein erlaubtes Bild ergeben kann (Review 2026-12-14, FILES-12; sonst verlor
    # ein Alarm mit einem schmalen Planbild beim Zurückholen sein Abbild)
    images = {
        f["image"]: {"w": PLAN_WIDTH, "h": f["h"]}
        for f in floors
        if isinstance(f, dict) and isinstance(f.get("image"), str) and _int(f.get("h")) and SNAPSHOT_IMAGE_HEIGHT[0] <= f["h"] <= SNAPSHOT_IMAGE_HEIGHT[1]
    }
    try:
        return {"floors": validate_floors(floors, images, legacy=True)}
    except PlanError:
        return None


def counts(floors: list[dict[str, Any]]) -> dict[str, int]:
    """Nur Zahlen (Diagnose, Vorschau beim Wiederherstellen), nie Namen."""
    return {"floors": len(floors), "marks": sum(len(f["marks"]) for f in floors), "rooms": sum(len(f["rooms"]) for f in floors)}


# ----- Backup -----


def _decode_images(items: Any) -> dict[str, tuple[bytes, str, int, int]]:
    """Die Bilder eines Backups lesen und prüfen (Base64, Format, Masse): Kennung -> (Bytes, Endung, Breite, Höhe). Wirft PlanError."""
    if not isinstance(items, list) or len(items) > MAX_PLAN_FLOORS:
        raise PlanError("invalid_plan", "plans.images")
    decoded: dict[str, tuple[bytes, str, int, int]] = {}
    for item in items:
        if not isinstance(item, dict) or not isinstance(item.get("id"), str) or not IMAGE_ID.match(item["id"]) or item["id"] in decoded or not isinstance(item.get("data"), str):
            raise PlanError("invalid_plan", "plans.images")
        if len(item["data"]) > MAX_PLAN_IMAGE_BYTES * 4 // 3 + 16:
            raise PlanError("too_big", "plans.images")
        try:
            raw = base64.b64decode(item["data"], validate=True)
        except (binascii.Error, ValueError) as err:
            raise PlanError("invalid_image", "plans.images") from err
        ext, width, height = sniff_image(raw)
        decoded[item["id"]] = (raw, ext, width, height)
    if sum(len(raw) for raw, *_ in decoded.values()) > MAX_PLAN_TOTAL_BYTES:
        raise PlanError("no_space", "plans.images")
    return decoded


def without_image(floor: dict[str, Any]) -> dict[str, Any]:
    """Dasselbe Stockwerk ohne sein Bild: Lage und Zuschnitt gelten nur mit Bild und fallen mit weg, alles Übrige bleibt."""
    return {k: v for k, v in floor.items() if k not in ("tf", "crop")} | {"image": None}


class CheckedPlan(dict[str, Any]):
    """
    Der geprüfte Plan eines Backups samt seinen gelesenen Bildern (Kennung -> Bytes, Endung, Breite, Höhe): das Zurückholen prüft und dekodiert ihn
    nicht noch einmal (Review PERF-10). Eine eigene Klasse, kein Schlüssel: eine Datei kann nie von sich behaupten, geprüft zu sein.
    """

    decoded: dict[str, tuple[bytes, str, int, int]]


def valid_backup_plans(raw: Any) -> CheckedPlan | None:
    """
    Der Plan eines Backups, ganz geprüft (Bilder gelesen, Stockwerke wie beim Speichern). Fehlt der Schlüssel (ältere Backups, oder es gab keinen Plan),
    bleibt der vorhandene Plan, wie er ist (None). Ein beschädigter Plan lehnt das ganze Backup ab (PlanError), nie ein halber Plan.
    """
    if raw is None:
        return None
    if not isinstance(raw, dict):
        raise PlanError("invalid_plan", "plans")
    decoded = _decode_images(raw.get("images", []))
    sizes = {key: {"w": width, "h": height} for key, (_raw, _ext, width, height) in decoded.items()}
    floors = validate_floors(raw.get("floors", []), sizes, legacy=True)
    if raw.get("layout") != PLAN_LAYOUT:  # Backup bis 1.117.0: Koordinaten einmal umrechnen (siehe PLAN_LAYOUT)
        floors = content_onto_image(floors, sizes)
    checked = CheckedPlan({"layout": PLAN_LAYOUT, "floors": floors, "images": [{"id": item["id"], "data": item["data"]} for item in raw.get("images", [])]})
    checked.decoded = decoded
    return checked


# ----- Plan je Anlage (seit 1.137.0) -----


def options_sensors(options: Any) -> set[str]:
    """Alle Sensoren, die eine Anlage in ihren Optionen nennt (Zonen, Eingang, Stiller Alarm, Messwerte der Überwachung, Einstellungen je Sensor)."""
    sensors: set[str] = set()
    if not isinstance(options, dict) and not hasattr(options, "get"):
        return sensors
    for key in (CONF_ENTRY_SENSORS, CONF_SENSORS, CONF_MONITOR_SENSORS, CONF_LOCKS, *(f"{CONF_ZONE_PREFIX}{m}" for m in MODES)):
        value = options.get(key)
        if isinstance(value, list):
            sensors.update(v for v in value if isinstance(v, str))
    for key in (CONF_SENSOR_OPTIONS, CONF_SENSOR_MODES):
        value = options.get(key)
        if isinstance(value, dict):
            sensors.update(k for k in value if isinstance(k, str) and "." in k)
            for inner in value.values():
                if isinstance(inner, dict):
                    sensors.update(k for k in inner if isinstance(k, str) and "." in k)
    return sensors


def only_sensors(floors: list[dict[str, Any]], keep: set[str]) -> list[dict[str, Any]]:
    """
    Ein Plan mit nur diesen Sensoren (Umstellung auf einen Plan je Anlage, 1.137.0): Stockwerke, Bilder, Bereiche und Zonen bleiben ganz, Symbole und
    Zuordnungen anderer Sensoren fallen weg. Eine Kopie, der Plan selbst bleibt unberührt.
    """
    out = copy.deepcopy(floors)
    for floor in out:
        floor["marks"] = [m for m in floor["marks"] if m["e"] in keep]
        for room in floor["rooms"]:
            room["sensors"] = [e for e in room["sensors"] if e in keep]
            if "out" in room:
                room["out"] = [e for e in room["out"] if e in keep]
                if not room["out"]:
                    del room["out"]
    return out


# Vom 3D-Modell braucht die Dashboard-Karte (nur 2D) allein, was die Kennung einer gemerkten Ansicht bildet (panel/plan.js viewSig)
_CARD_MODEL = ("on", "std", "cam")


def _card_floor(floor: dict[str, Any]) -> dict[str, Any]:
    """Ein Stockwerk für die Dashboard-Karte (Review SEC-20): ohne Verknüpfungen, Korrekturen und Möbel des 3D-Modells. Der Plan bleibt unberührt."""
    model = floor.get("model")
    return {**floor, "model": {key: model[key] for key in _CARD_MODEL if key in model}} if model else floor


def _empty() -> dict[str, Any]:
    return {"rev": 0, "floors": []}


# ----- Die Ablage -----


class Plans:
    """
    Die Pläne: je Anlage einer (seit 1.137.0, Wunsch des Nutzers 2026-12-04), Daten in einer `Store`, Bilder gemeinsam im Verzeichnis
    `alarmageddon_plans` der Konfiguration (zwei Anlagen im selben Haus nennen dasselbe Bild, es liegt nur einmal da).
    """

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store = Store(hass, 1, PLANS_STORE_KEY)
        self.dir = Path(hass.config.path("alarmageddon_plans"))
        # Kennung der Anlage -> {"rev": Revision, "floors": Stockwerke}; eine Anlage ohne Eintrag hat keinen Plan
        self.systems: dict[str, dict[str, Any]] = {}
        # Alle bekannten Bilder (auch noch nicht gespeicherte): Kennung -> {ext, w, h, size, created}
        self.images: dict[str, dict[str, Any]] = {}
        # Anlagen, deren gespeicherter Plan sich nicht lesen lässt (Review LOG-19): Kennung -> (Eintrag der Ablage, Bilder, die er nennt). Der Plan gilt
        # als leer, aber die Ablage behält den Eintrag, wie er ist, und seine Bilder zählen als benutzt, bis ein neuer Plan ihn ersetzt
        self._unreadable: dict[str, tuple[Any, set[str]]] = {}
        self._lock = asyncio.Lock()
        # Abbild für die Aufzeichnung eines Alarms (1.141.0): Kennung der Anlage -> (Revision, Stockwerke, Länge als JSON, tiefe Kopie oder None).
        # Bereitgelegt beim Laden und Speichern, damit beim Auslösen weder `json.dumps` noch eine tiefe Kopie vor den Alarmaktionen läuft
        self._snapshots: dict[str, tuple[int, list[dict[str, Any]], int, list[dict[str, Any]] | None]] = {}
        # Kennung dieses Laufs (1.141.0): eine Revision gilt nur zusammen mit ihr. Nach einem Neustart könnte dieselbe Zahl sonst für einen
        # anderen Inhalt stehen (beim Laden bereinigte Stockwerke), und das Panel behielte den alten Plan
        self.tag = uuid.uuid4().hex[:12]

    def floors_of(self, entry_id: str) -> list[dict[str, Any]]:
        return self.systems.get(entry_id, _empty())["floors"]

    def snapshot_of(self, entry_id: str) -> tuple[int, list[dict[str, Any]] | None] | None:
        """
        Der Plan einer Anlage für die Aufzeichnung eines Alarms: (Länge als JSON, eigene tiefe Kopie); None ohne Plan. Die Kopie fehlt (None), wenn
        der Plan grösser ist als RECORDING_PLAN_MAX: er wird dann ohnehin nicht abgelegt. Gilt, solange Revision und Stockwerke dieselben sind; jede
        Änderung des Plans ersetzt die Stockwerke oder zählt die Revision weiter. Die Kopie teilen sich die Alarme: niemand ändert ein Abbild.
        """
        item = self.systems.get(entry_id)
        floors = item["floors"] if item is not None else None
        if not floors:
            return None
        cached = self._snapshots.get(entry_id)
        if cached is None or cached[0] != item["rev"] or cached[1] is not floors:
            size = len(json.dumps(floors))
            cached = (item["rev"], floors, size, copy.deepcopy(floors) if size <= RECORDING_PLAN_MAX else None)
            self._snapshots[entry_id] = cached
        return cached[2], cached[3]

    def _prepare_snapshots(self) -> None:
        """Abbilder bereitlegen (nach Laden und Speichern). Zusatz: ein Fehler lässt sie offen, die Aufzeichnung rechnet dann beim Alarm."""
        try:
            for entry_id in [e for e in self._snapshots if e not in self.systems]:
                del self._snapshots[entry_id]
            for entry_id in list(self.systems):
                self.snapshot_of(entry_id)
        except Exception:  # noqa: BLE001 - der Plan zeigt nur an
            _LOGGER.exception("Preparing the floor plan for alarm recordings failed")

    def rev_of(self, entry_id: str) -> int:
        return self.systems.get(entry_id, _empty())["rev"]

    def _entries(self) -> dict[str, Any]:
        """Die Anlagen dieser Integration (jeder Zustand, auch nicht geladen): Kennung -> Optionen."""
        return {e.entry_id: e.options for e in self.hass.config_entries.async_entries(DOMAIN)}

    # ----- Laden -----

    def _clean_floors(self, raw_floors: Any, where: str) -> list[dict[str, Any]]:
        if isinstance(raw_floors, list):
            # Ein Stockwerk, dessen Bilddatei fehlt, bleibt ohne Bild stehen (Raster), statt den ganzen Plan zu sperren. Lage und Zuschnitt gelten nur
            # mit Bild und fallen mit weg (Review LOG-19): sonst lehnte die Prüfung alle Stockwerke ab
            raw_floors = [
                {k: v for k, v in f.items() if k != "tf" and k != "crop"} | {"image": None} if isinstance(f, dict) and isinstance(f.get("image"), str) and IMAGE_ID.match(f["image"]) and f["image"] not in self.images else f
                for f in raw_floors
            ]
        try:
            return validate_floors(raw_floors, self.images, legacy=True)
        except PlanError as err:
            # Eine beschädigte Ablage lässt den Plan leer: der Alarm läuft immer weiter
            _LOGGER.warning("The stored floor plan%s is invalid (%s at %s) and is ignored", where, err.code, err.path or "-")
            return []

    def _keep_unreadable(self, entry_id: str, raw: Any) -> None:
        """Einen unlesbaren Plan festhalten. Die Bilder kommen aus dem Text des ganzen Eintrags: wo genau er beschädigt ist, spielt keine Rolle."""
        self._unreadable[entry_id] = (raw, set(IMAGE_ID_ANYWHERE.findall(json.dumps(raw))))

    async def async_load(self) -> None:
        data = await self._store.async_load()
        data = data if isinstance(data, dict) else {}
        raw_images = data.get("images") if isinstance(data.get("images"), dict) else {}
        valid = {
            key: item for key, item in raw_images.items()
            if isinstance(key, str) and IMAGE_ID.match(key) and isinstance(item, dict) and item.get("ext") in EXTENSIONS
            and _int(item.get("w")) and _int(item.get("h")) and item["w"] > 0 and item["h"] > 0 and _int(item.get("size"))
        }
        # Ob die Dateien da sind und welche ohne Eintrag herumliegen, im Executor (nie im Event-Loop)
        present, stray = await self.hass.async_add_executor_job(self._scan, valid)
        self.images = {key: {"ext": item["ext"], "w": item["w"], "h": item["h"], "size": item["size"], "created": float(item.get("created") or 0)} for key, item in valid.items() if key in present}
        entries = self._entries()
        self._unreadable = {}
        dirty = False
        if isinstance(data.get("systems"), dict):
            for entry_id, raw in data["systems"].items():
                if not isinstance(entry_id, str):
                    continue
                if entry_id not in entries:
                    dirty = True  # die Anlage gibt es nicht mehr (entfernt, während der Plan nicht geladen war): ihr Plan geht mit
                    continue
                if not isinstance(raw, dict):
                    self._keep_unreadable(entry_id, raw)
                    self.systems[entry_id] = _empty()
                    continue
                rev = raw["rev"] if _int(raw.get("rev")) and raw["rev"] >= 0 else 0
                floors = self._clean_floors(raw.get("floors", []), "")
                if raw.get("floors") and not floors:
                    self._keep_unreadable(entry_id, raw)
                if floors and has_legacy_labels(raw.get("floors")):
                    # Lage "left"/"right" bis 1.141.x: einmal zu "manual" umgerechnet und sofort geschrieben. Die Revision zählt weiter: ein
                    # offener Entwurf eines alten Panels läuft in den Konflikt, statt die alte Lage zurückzuschreiben
                    rev += 1
                    dirty = True
                self.systems[entry_id] = {"rev": rev, "floors": floors}
        elif data.get("floors") and entries:
            # Ablage bis 1.136.0: ein Plan für alle Anlagen. Jede Anlage bekommt eine Kopie mit Stockwerken, Bildern, Bereichen und Zonen, aber nur mit
            # ihren eigenen Sensoren (Entscheid des Nutzers 2026-12-04). Die Revision zählt weiter: ein offener Entwurf läuft in den Konflikt
            old_rev = data["rev"] if _int(data.get("rev")) and data["rev"] >= 0 else 0
            floors = self._clean_floors(data["floors"], "")
            if not floors:
                for entry_id in entries:
                    self._keep_unreadable(entry_id, {"floors": data["floors"], "rev": old_rev + 1})
            if data.get("layout") != PLAN_LAYOUT:  # Ablage bis 1.117.0: Koordinaten einmal umrechnen (siehe PLAN_LAYOUT)
                floors = content_onto_image(floors, self.images)
            for entry_id, options in entries.items():
                self.systems[entry_id] = {"rev": old_rev + 1, "floors": only_sensors(floors, options_sensors(options))}
            dirty = True
        elif data.get("floors"):
            # Alte Ablage ohne Anlage (kommt beim Start nicht vor: der Plan lädt mit der ersten Anlage): nichts ändern, nichts schreiben
            _LOGGER.debug("Floor plan of an older version without alarm systems left unchanged")
        # Bereiche von Home Assistant (1.119.0): beim Start nachführen, was sich inzwischen geändert hat (umbenannt, gelöscht)
        if self._sync_areas():
            dirty = True
        if dirty:
            await self._save()
        if stray and raw_images:
            # Ohne Verzeichnis der Bilder (Ablage beschädigt, Home Assistant hat sie beiseitegelegt) ist nicht bekannt, welche Dateien ein Plan braucht: sie
            # bleiben, bis wieder ein Bild abgelegt ist (Review LOG-19)
            await self.hass.async_add_executor_job(self._delete_files, stray)
        await self._gc_unused(set())
        self._prepare_snapshots()

    # ----- Bereiche von Home Assistant (seit 1.119.0) -----

    def area_names(self) -> dict[str, str]:
        """Kennung -> Name aller Bereiche von Home Assistant."""
        return {area.id: area.name for area in ar.async_get(self.hass).async_list_areas()}

    def _sync_areas(self) -> bool:
        """Namen und Verknüpfungen in jedem Plan nachführen; True, wenn sich etwas geändert hat. Ein Fehler darin lässt die Pläne, wie sie sind."""
        try:
            names = self.area_names()
            changed = False
            for item in self.systems.values():
                floors = sync_areas(item["floors"], names)
                if floors is not item["floors"]:
                    item["floors"] = floors
                    # Die Revision zählt weiter: ein offener Entwurf läuft in den Konflikt, statt die alte Verknüpfung zurückzuschreiben
                    item["rev"] += 1
                    changed = True
            return changed
        except Exception:  # noqa: BLE001 - der Plan zeigt nur an: nie ein Fehler nach aussen
            _LOGGER.exception("Updating the areas of the floor plan failed")
            return False

    @callback
    def async_on_areas(self, _event: Event | None = None) -> None:
        """Ein Bereich wurde angelegt, umbenannt oder gelöscht: die Pläne in einer eigenen Aufgabe nachführen."""
        self.hass.async_create_task(self._async_areas_changed())

    async def _async_areas_changed(self) -> None:
        try:
            async with self._lock:
                if self._sync_areas():
                    await self._save()
        except Exception:  # noqa: BLE001
            _LOGGER.exception("Saving the floor plan after a change of the areas failed")

    def _scan(self, valid: dict[str, Any]) -> tuple[set[str], list[Path]]:
        present = {key for key, item in valid.items() if self._file(key, item["ext"]).exists()}
        stray: list[Path] = []
        if self.dir.is_dir():
            now = time.time()
            known = {self._file(key, item["ext"]).name for key, item in valid.items()}
            for path in self.dir.iterdir():
                # Dateien ohne Eintrag (ein Hochladen brach zwischen Datei und Ablage ab); frische bleiben, ihr Eintrag kann noch folgen
                if path.is_file() and path.name not in known and now - path.stat().st_mtime > PLAN_IMAGE_GRACE:
                    stray.append(path)
        return present, stray

    @staticmethod
    def _delete_files(paths: list[Path]) -> None:
        for path in paths:
            path.unlink(missing_ok=True)

    def _file(self, image_id: str, ext: str) -> Path:
        if not IMAGE_ID.match(image_id) or ext not in EXTENSIONS:
            raise PlanError("not_found")
        return self.dir / f"{image_id}.{ext}"

    async def _save(self) -> None:
        # Ein unlesbarer Plan bleibt in der Ablage, wie er ist, statt leer geschrieben zu werden: sonst nannte nach dem nächsten Start niemand mehr seine Bilder
        systems = {**self.systems, **{entry_id: raw for entry_id, (raw, _images) in self._unreadable.items()}}
        await self._store.async_save({"layout": PLAN_LAYOUT, "systems": systems, "images": self.images})
        self._prepare_snapshots()

    # ----- Abfragen -----

    def referenced(self) -> set[str]:
        """Bilder, die irgendein Plan nennt (die Bilder sind gemeinsam), auch ein unlesbarer."""
        return {f["image"] for item in self.systems.values() for f in item["floors"] if f["image"]} | self._unreadable_images()

    def _unreadable_images(self, without: str | None = None) -> set[str]:
        """Bilder der unlesbaren Pläne, auf Wunsch ohne den einer Anlage."""
        return {image for entry_id, (_raw, images) in self._unreadable.items() if entry_id != without for image in images}

    def total_bytes(self) -> int:
        return sum(int(item.get("size") or 0) for item in self.images.values())

    def payload(self, known: dict[str, int] | None = None, tag: str | None = None) -> dict[str, Any]:
        """
        Für das Panel (in `data`): die Pläne je Anlage, Masse der Bilder und die Grenzen. Nie ein Dateiname oder Pfad.

        `known` und `tag` (1.141.0, Code-Review): die Revisionen je Anlage, die das Panel schon hat, und die Kennung des Laufs, von dem sie stammen.
        Stimmen beide, fehlen die Stockwerke dieser Anlage (nur `rev` steht da), das Panel behält seine. Bis 1.140.x gingen alle Pläne aller
        Anlagen bei jedem Abruf der Übersicht mit (alle 30 Sekunden). Ohne `known` (ein Panel von vorher) kommt alles.
        """
        used = self.referenced()
        same = known if known and tag == self.tag else {}
        return {
            "tag": self.tag,
            "systems": {
                entry_id: {"rev": item["rev"]} if same.get(entry_id) == item["rev"] else {"rev": item["rev"], "floors": item["floors"]}
                for entry_id, item in self.systems.items()
            },
            # Bereiche von Home Assistant zur Auswahl im Editor (Kennung und Name, nach Name sortiert)
            "areas": sorted(({"id": key, "name": name} for key, name in self._areas_safe().items()), key=lambda item: (item["name"].casefold(), item["id"])),
            "images": {key: {"w": item["w"], "h": item["h"], "size": item["size"], "url": f"{PLAN_IMAGES_URL}/{key}"} for key, item in self.images.items() if key in used},
            "limits": {
                "floors": MAX_PLAN_FLOORS, "rooms": MAX_PLAN_ROOMS, "points": MAX_PLAN_POINTS, "marks": MAX_PLAN_MARKS, "name": MAX_PLAN_NAME, "alias": MAX_DISPLAY_NAME, "short": MAX_PLAN_SHORT, "fixes": MAX_PLAN_MODEL_FIXES, "room_sensors": MAX_PLAN_ROOM_SENSORS,
                "image_bytes": MAX_PLAN_IMAGE_BYTES, "total_bytes": MAX_PLAN_TOTAL_BYTES, "side": MAX_PLAN_SIDE, "width": PLAN_WIDTH,
                "height": PLAN_DEFAULT_HEIGHT, "used_bytes": sum(item["size"] for key, item in self.images.items() if key in used),
            },
        }

    # ----- Dashboard-Karte "Plan" (1.151.0) -----

    def view(self, entry_id: str) -> dict[str, Any]:
        """
        Der Plan einer Anlage für die Dashboard-Karte: nur ihre Stockwerke und die Bilder, die sie nennen (Masse und Adresse). Nie die Pläne anderer
        Anlagen, nie Bereiche, Grenzen oder Dateinamen, vom 3D-Modell nur _CARD_MODEL. Ob der Aufrufer ihn sehen darf, entscheidet der Befehl (`ws_plan_view`).
        """
        item = self.systems.get(entry_id, _empty())
        used = {f["image"] for f in item["floors"] if f["image"]}
        return {
            "tag": self.tag,
            "rev": item["rev"],
            "floors": [_card_floor(floor) for floor in item["floors"]],
            "images": {key: {"w": image["w"], "h": image["h"], "url": f"{PLAN_IMAGES_URL}/{key}"} for key, image in self.images.items() if key in used},
        }

    def card_images(self) -> set[str]:
        """
        Bilder, die ein Benutzer ohne Administratorrechte laden darf: nur was der Plan einer geladenen Anlage nennt, deren Schalter "Plan auf dem
        Dashboard für alle Benutzer zeigen" an ist (nur `True`). Ein Bild, das auch der Plan einer anderen Anlage nennt, gehört dazu: es ist dasselbe.
        """
        shared = {e.entry_id for e in self.hass.config_entries.async_entries(DOMAIN) if e.state is ConfigEntryState.LOADED and e.options.get(CONF_PLAN_CARD) is True}
        return {f["image"] for entry_id, item in self.systems.items() if entry_id in shared for f in item["floors"] if f["image"]}

    def _areas_safe(self) -> dict[str, str]:
        try:
            return self.area_names()
        except Exception:  # noqa: BLE001 - die Übersicht darf daran nie scheitern
            return {}

    def read(self, image_id: str) -> tuple[bytes, str] | None:
        """Die Bytes und den Typ eines Bildes (im Executor aufrufen); None, wenn es das Bild nicht gibt."""
        item = self.images.get(image_id)
        if item is None:
            return None
        try:
            return self._file(image_id, item["ext"]).read_bytes(), EXTENSIONS[item["ext"]]
        except (OSError, PlanError):
            return None

    # ----- Bilder -----

    async def async_add_image(self, raw: bytes) -> dict[str, Any]:
        """Ein hochgeladenes Bild annehmen: prüfen und ablegen. Es gehört zu keinem Stockwerk, bis ein gespeicherter Plan es nennt."""
        async with self._lock:
            ext, width, height = sniff_image(raw)
            await self._gc_unused(self.referenced())
            pending = [key for key in self.images if key not in self.referenced()]
            if len(pending) >= MAX_PLAN_PENDING:
                raise PlanError("too_many")
            if self.total_bytes() + len(raw) > MAX_PLAN_TOTAL_BYTES:
                raise PlanError("no_space")
            key = f"plan_{uuid.uuid4().hex[:12]}"
            await self.hass.async_add_executor_job(self._write, key, ext, raw)
            self.images[key] = {"ext": ext, "w": width, "h": height, "size": len(raw), "created": time.time()}
            await self._save()
            return {"id": key, "w": width, "h": height, "size": len(raw), "url": f"{PLAN_IMAGES_URL}/{key}"}

    def _write(self, key: str, ext: str, raw: bytes) -> None:
        self.dir.mkdir(parents=True, exist_ok=True)
        self._file(key, ext).write_bytes(raw)

    async def _gc_unused(self, keep: set[str], forget: set[str] = frozenset()) -> None:
        """
        Bilder aufräumen: `forget` (vom gerade ersetzten Stand genannt, jetzt von keinem Plan mehr) gehen sofort, sonst nur Bilder, die kein Plan
        nennt und die älter sind als `PLAN_IMAGE_GRACE` (ein offener Entwurf auf einem anderen Gerät hat sie vielleicht gerade hochgeladen). Ein Bild,
        das ein gespeicherter Plan nennt, bleibt immer, auch wenn der Plan einer anderen Anlage es nicht mehr nennt.
        """
        keep = keep | self.referenced()
        now = time.time()
        gone = [key for key, item in self.images.items() if key not in keep and (key in forget or now - float(item.get("created") or 0) > PLAN_IMAGE_GRACE)]
        if not gone:
            return
        paths = [self._file(key, self.images[key]["ext"]) for key in gone]
        await self.hass.async_add_executor_job(self._delete_files, paths)
        for key in gone:
            del self.images[key]

    def _put(self, entry_id: str, floors: list[dict[str, Any]]) -> set[str]:
        """Den Plan einer Anlage ersetzen (Revision weiter); gibt die Bilder zurück, die nur der alte Stand nannte."""
        before = self.referenced()
        self._unreadable.pop(entry_id, None)
        item = self.systems.setdefault(entry_id, _empty())
        item["floors"] = floors
        item["rev"] += 1
        return before - self.referenced()

    # ----- Speichern -----

    async def async_save(self, entry_id: str, floors_raw: Any, base_rev: int) -> dict[str, Any]:
        """
        Den Plan einer Anlage ersetzen (Entwurf des Panels). `base_rev`: die Revision, auf der der Entwurf beruht; ein anderes Gerät war schneller:
        "rev_conflict". Die Pläne der anderen Anlagen bleiben, wie sie sind.
        """
        async with self._lock:
            if base_rev != self.rev_of(entry_id):
                raise PlanError("rev_conflict")
            # Der Name einer Form mit Bereich kommt immer von Home Assistant, nie vom Browser; ein unbekannter Bereich wird zur Zone
            floors = sync_areas(validate_floors(floors_raw, self.images), self.area_names())
            if floors == self.floors_of(entry_id):
                return self.payload()
            gone = self._put(entry_id, floors)
            await self._gc_unused(set(), gone)
            await self._save()
            return self.payload()

    # ----- Anzeigenamen (1.126.0) -----

    def mark_names(self, entry_id: str | None = None) -> dict[str, str | None]:
        """Je platziertem Sensor sein Anzeigename auf dem Plan (None = keiner): einer Anlage oder aller Anlagen."""
        items = [self.systems[entry_id]] if entry_id is not None and entry_id in self.systems else [] if entry_id is not None else list(self.systems.values())
        return {mark["e"]: mark.get("name") for item in items for floor in item["floors"] for mark in floor["marks"]}

    async def async_apply_names(self, names: dict[str, str]) -> bool:
        """
        Die Anzeigenamen der Einstellungen in die Marken jedes Plans schreiben: der Plan zeigt je Sensor denselben Namen wie das übrige Panel. Die
        Revision eines geänderten Plans zählt weiter: ein offener Entwurf läuft in den Konflikt, statt den alten Namen zurückzuschreiben.
        """
        async with self._lock:
            changed = False
            for item in self.systems.values():
                mine = False
                for floor in item["floors"]:
                    for mark in floor["marks"]:
                        wanted = names.get(mark["e"])
                        if mark.get("name") == wanted:
                            continue
                        mine = True  # Name der Marke folgt den Einstellungen
                        if wanted is None:
                            mark.pop("name", None)
                        else:
                            mark["name"] = wanted
                if mine:
                    item["rev"] += 1
                    changed = True
            if changed:
                await self._save()
            return changed

    # ----- Zurücksetzen, Entfernen -----

    async def async_reset(self, entry_id: str) -> None:
        """
        Den Plan einer Anlage löschen (Zurücksetzen der Anlage). Die Revision zählt weiter, ein offener Entwurf auf einem anderen Gerät läuft in den
        Konflikt; Bilder, die kein anderer Plan nennt, gehen mit.
        """
        async with self._lock:
            if not self.floors_of(entry_id) and entry_id not in self._unreadable:
                return
            gone = self._put(entry_id, [])
            await self._gc_unused(set(), gone)
            await self._save()

    async def async_forget(self, entry_id: str) -> None:
        """Die Anlage wurde entfernt: ihr Plan geht mit, Bilder, die kein anderer Plan nennt, ebenso."""
        async with self._lock:
            if entry_id not in self.systems:
                return
            before = self.referenced()
            del self.systems[entry_id]
            self._unreadable.pop(entry_id, None)
            await self._gc_unused(set(), before - self.referenced())
            await self._save()

    # ----- Backup -----

    async def async_export(self, entry_id: str) -> dict[str, Any] | None:
        """Der Plan einer Anlage mit seinen Bildern (Base64) für das Backup; None, wenn sie keinen hat (dann steht kein Schlüssel im Backup)."""
        floors = self.floors_of(entry_id)
        if not floors:
            return None
        # Kennung und Endung im Event-Loop festhalten: der Executor liest nie das lebende Verzeichnis der Bilder (Review 2026-12-14, FILES-9)
        wanted = [(key, self.images[key]["ext"]) for key in sorted({f["image"] for f in floors if f["image"]}) if key in self.images]
        missing: set[str] = set()

        def read() -> list[dict[str, str]]:
            out = []
            for key, ext in wanted:
                try:
                    data = self._file(key, ext).read_bytes()
                except OSError:
                    # Datei fehlt (von Hand gelöscht): das Backup entsteht trotzdem, nur ohne dieses Bild (Review 2026-12-14, FILES-3)
                    missing.add(key)
                    continue
                out.append({"id": key, "mime": EXTENSIONS[ext], "data": base64.b64encode(data).decode()})
            return out

        images = await self.hass.async_add_executor_job(read)
        floors = copy.deepcopy(floors)
        if missing:
            _LOGGER.warning("The file of floor plan image %s is missing; the backup has the floor without it", ", ".join(sorted(missing)))
            # Wie beim Laden einer Ablage ohne Bilddatei: das Stockwerk ohne Bild, Lage und Zuschnitt gehören zum Bild. Sonst lehnte das
            # Wiederherstellen das ganze Backup ab (image_missing).
            floors = [without_image(f) if f["image"] in missing else f for f in floors]
            try:
                floors = validate_floors(floors, self.images, legacy=True)
            except PlanError as err:
                _LOGGER.warning("The floor plan without the missing image is invalid (%s at %s); the backup has no floor plan", err.code, err.path or "-")
                return None
        return {"layout": PLAN_LAYOUT, "floors": floors, "images": images}

    async def async_import(self, entry_id: str, plan: dict[str, Any], keep: set[str] | None = None) -> None:
        """
        Den Plan einer Anlage aus einem Backup zurückholen: er ersetzt ihren Plan. Geschrieben wird nur ein ganz geprüfter Plan (`CheckedPlan`; jeder
        andere wird hier geprüft, jedes Bild gelesen, dann die Stockwerke): ein beschädigtes Backup ändert nichts. `keep`: nur diese Sensoren
        (gemeinsamer Plan eines Backups bis 1.136.0). Wirft PlanError.
        """
        checked = plan if isinstance(plan, CheckedPlan) else await self.hass.async_add_executor_job(valid_backup_plans, plan)
        decoded = checked.decoded
        # Eigene Kopie: der Plan der Anlage ändert sich weiter (Namen), das geprüfte Backup gehört dem Aufrufer
        floors = await self.hass.async_add_executor_job(copy.deepcopy, checked["floors"])
        if keep is not None:
            floors = only_sensors(floors, keep)
        # Ein Backup von einem anderen Home Assistant nennt Bereiche, die es hier nicht gibt: sie werden Zonen mit ihrem gespeicherten Namen
        floors = sync_areas(floors, self.area_names())
        async with self._lock:
            # Gesamtgrenze der Bilder (Review 2026-12-14, FILES-11), geprüft vor dem Schreiben: was die Pläne der anderen Anlagen nennen, plus die Bilder
            # des Backups. Bilder, die nur der ersetzte Plan nannte, gehen danach weg; gleiche Kennungen zählen einmal (sie werden ersetzt). Sonst wuchs
            # der Bestand mit mehreren Anlagen über die Grenze, und danach lehnte das Hochladen jedes neue Bild ab
            others = {f["image"] for key, item in self.systems.items() if key != entry_id for f in item["floors"] if f["image"]} | self._unreadable_images(entry_id)
            kept = sum(int(self.images[key].get("size") or 0) for key in others - set(decoded) if key in self.images)
            if kept + sum(len(raw) for raw, *_ in decoded.values()) > MAX_PLAN_TOTAL_BYTES:
                raise PlanError("no_space", "plans.images")
            await self.hass.async_add_executor_job(lambda: [self._write(key, ext, raw) for key, (raw, ext, _w, _h) in decoded.items()])
            for key, (raw, ext, width, height) in decoded.items():
                self.images[key] = {"ext": ext, "w": width, "h": height, "size": len(raw), "created": time.time()}
            gone = self._put(entry_id, floors)
            # Was der ersetzte Plan nannte und kein Plan mehr, geht sofort; Bilder anderer, noch offener Entwürfe bleiben ihre Frist
            await self._gc_unused(set(), gone)
            await self._save()


# ----- Adressen -----


def _admin(request: web.Request) -> bool:
    user = request.get("hass_user")
    return user is not None and user.is_admin


def _may_view(request: web.Request, registry: Plans | None, image_id: str) -> bool:
    """
    Darf dieser Aufrufer das Bild sehen? Administratoren jedes; ein anderer angemeldeter Benutzer nur ein Bild, das der Plan einer Anlage mit
    eingeschaltetem Schalter für die Dashboard-Karte nennt (1.151.0). Ohne Benutzer nie. Ein Fehler beim Nachsehen heisst "nein".
    """
    user = request.get("hass_user")
    if user is None:
        return False
    if user.is_admin:
        return True
    try:
        return registry is not None and image_id in registry.card_images()
    except Exception:  # noqa: BLE001 - im Zweifel kein Bild
        return False


class PlanImageView(HomeAssistantView):
    """
    Ein Bild des Plans: nur mit Anmeldung (anders als die Töne: ein Grundriss ist vertraulich). Administratoren sehen jedes Bild; Benutzer ohne
    Administratorrechte nur die Bilder eines Plans, den die Anlage für die Dashboard-Karte freigegeben hat (1.151.0), sonst dieselbe Antwort wie
    bisher (401), ob es das Bild gibt oder nicht.
    """

    url = PLAN_IMAGES_URL + "/{image_id}"
    name = "api:alarmageddon:plan_image"
    requires_auth = True

    async def get(self, request: web.Request, image_id: str) -> web.Response:
        hass: HomeAssistant = request.app[KEY_HASS]
        registry: Plans | None = hass.data.get(DATA_PLANS)
        if not _may_view(request, registry, image_id):
            return web.json_response({"error": "unauthorized"}, status=401)
        if registry is None or not IMAGE_ID.match(image_id):
            return web.Response(status=404)
        found = await hass.async_add_executor_job(registry.read, image_id)
        if found is None:
            return web.Response(status=404)
        body, mime = found
        # Feste Art, kein Raten des Browsers, nie ausführbar (auch wenn jemand die Adresse direkt öffnet), nie zwischengespeichert
        return web.Response(body=body, content_type=mime, headers={
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; sandbox",
            "Cache-Control": "private, no-store",
        })


class PlanUploadView(HomeAssistantView):
    """Hochladen (Administratoren): Formular mit "file". Antwort: das neue Bild (Kennung, Masse) oder ein Fehlerschlüssel."""

    url = PLAN_IMAGES_URL
    name = "api:alarmageddon:plan_images"
    requires_auth = True

    async def post(self, request: web.Request) -> web.Response:
        if not _admin(request):
            return web.json_response({"error": "unauthorized"}, status=401)
        hass: HomeAssistant = request.app[KEY_HASS]
        registry: Plans | None = hass.data.get(DATA_PLANS)
        if registry is None:
            return web.json_response({"error": "unavailable"}, status=503)
        if request.content_length and request.content_length > MAX_PLAN_IMAGE_BYTES + 64 * 1024:
            return web.json_response({"error": "too_big"}, status=413)
        raw = b""
        try:
            reader = await request.multipart()
            while (part := await reader.next()) is not None:
                if part.name == "file":
                    chunks: list[bytes] = []
                    size = 0
                    while chunk := await part.read_chunk(64 * 1024):
                        size += len(chunk)
                        if size > MAX_PLAN_IMAGE_BYTES:
                            return web.json_response({"error": "too_big"}, status=413)  # nie ganz gelesen
                        chunks.append(chunk)
                    raw = b"".join(chunks)
        except (web.HTTPException, ValueError, AssertionError):
            return web.json_response({"error": "invalid_image"}, status=400)
        try:
            image = await registry.async_add_image(raw)
        except PlanError as err:
            return web.json_response({"error": err.code}, status=400)
        except Exception:  # noqa: BLE001 - das Panel bekommt immer eine lesbare Antwort, die Einzelheiten stehen im Protokoll
            _LOGGER.exception("Saving an uploaded floor plan image failed")
            return web.json_response({"error": "server"}, status=500)
        return web.json_response({"image": image})


async def async_setup(hass: HomeAssistant) -> Plans:
    """Einmal je Home Assistant: Ablage laden und die Adressen anmelden."""
    registry = hass.data.get(DATA_PLANS)
    if registry is None:
        registry = Plans(hass)
        await registry.async_load()
        hass.data[DATA_PLANS] = registry
        hass.bus.async_listen(ar.EVENT_AREA_REGISTRY_UPDATED, registry.async_on_areas)
        hass.http.register_view(PlanUploadView())
        hass.http.register_view(PlanImageView())
    return registry
