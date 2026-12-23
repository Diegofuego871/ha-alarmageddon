"""
Plan der Übersicht (1.112.0): Stockwerke mit Bild, Sensoren und Räumen, ein gemeinsamer Plan für alle Anlagen.

Ein hochgeladenes Bild ist Eingabe von aussen: das Format kommt aus den ersten Bytes (nie aus der Endung), Grösse, Pixelzahl und Anzahl sind begrenzt, der
Server dekodiert nie ein Bild, und nur Administratoren dürfen hochladen und abrufen (ein Grundriss verrät, wo Sensoren fehlen). Der Plan zeigt nur an:
ein Fehler darin berührt die Alarmanlage nie.
"""

from __future__ import annotations

import base64
import copy
import json
import os
from pathlib import Path
import re
import struct
import time
import zlib

import aiohttp
import pytest
import voluptuous as vol
from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

from custom_components.alarmageddon import backup, plans as pl
from custom_components.alarmageddon.const import (
    MAX_PLAN_MODEL_FIXES,
    BACKUPS_STORE_KEY,
    DATA_PLANS,
    DOMAIN,
    MAX_PLAN_FLOORS,
    MAX_PLAN_IMAGE_BYTES,
    MAX_PLAN_MARKS,
    MAX_PLAN_PENDING,
    MAX_PLAN_POINTS,
    MAX_PLAN_ROOM_SENSORS,
    MAX_PLAN_ROOMS,
    PLAN_IMAGE_GRACE,
    PLANS_STORE_KEY,
)
from custom_components.alarmageddon.diagnostics import async_get_config_entry_diagnostics

from .conftest import FRONT_DOOR, WINDOW, setup_alarm

_HASS: list[HomeAssistant] = []


@pytest.fixture(autouse=True)
def _remember_hass(hass: HomeAssistant):
    """Die Hilfen unten lesen den Plan der (ersten) Anlage: seit 1.137.0 hat jede Anlage ihren eigenen."""
    _HASS[:] = [hass]
    yield
    _HASS.clear()


def _eid() -> str:
    return _HASS[0].config_entries.async_entries(DOMAIN)[0].entry_id


def _floors(registry) -> list:
    return registry.floors_of(_eid())


def _rev(registry) -> int:
    return registry.rev_of(_eid())


def _mine(plans: dict) -> dict:
    """Aus der Antwort (`plans`) der Plan der ersten Anlage."""
    return plans["systems"].get(_eid(), {"rev": 0, "floors": []})


# ----- Bilder, nur so weit gebaut, wie der Server sie liest (Kopf und Ende) -----


def png(width: int = 1000, height: int = 700, pad: int = 0) -> bytes:
    def chunk(kind: bytes, body: bytes) -> bytes:
        return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body))

    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)) + chunk(b"IDAT", b"\x00" * pad) + chunk(b"IEND", b"")


def jpeg(width: int = 1000, height: int = 700) -> bytes:
    app0 = b"\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00"
    sof = b"\xff\xc0\x00\x11\x08" + struct.pack(">HH", height, width) + b"\x03\x01\x22\x00\x02\x11\x01\x03\x11\x01"
    return b"\xff\xd8" + app0 + sof + b"\xff\xda\x00\x08\x01\x01\x00\x00\x3f\x00\x00" + b"\xff\xd9"


def webp_x(width: int = 1000, height: int = 700) -> bytes:
    body = b"WEBP" + b"VP8X" + struct.pack("<I", 10) + b"\x00\x00\x00\x00" + (width - 1).to_bytes(3, "little") + (height - 1).to_bytes(3, "little")
    return b"RIFF" + struct.pack("<I", len(body)) + body


def webp_l(width: int = 1000, height: int = 700) -> bytes:
    bits = (width - 1) | ((height - 1) << 14)
    chunk = b"\x2f" + struct.pack("<I", bits) + b"\x00" * 12  # dahinter folgen im echten Bild die Daten
    body = b"WEBP" + b"VP8L" + struct.pack("<I", len(chunk)) + chunk
    return b"RIFF" + struct.pack("<I", len(body)) + body


def webp_lossy(width: int = 1000, height: int = 700) -> bytes:
    chunk = b"\x10\x02\x00" + b"\x9d\x01\x2a" + struct.pack("<HH", width, height) + b"\x00" * 4
    body = b"WEBP" + b"VP8 " + struct.pack("<I", len(chunk)) + chunk
    return b"RIFF" + struct.pack("<I", len(body)) + body


async def upload(client, data: bytes, filename: str = "plan.png", **extra):
    form = aiohttp.FormData()
    form.add_field("file", data, filename=filename, content_type="application/octet-stream")
    return await client.post("/api/alarmageddon/plan_images", data=form, **extra)


def floor(fid: str = "fl_000000000001", name: str = "Erdgeschoss", **kw) -> dict:
    return {"id": fid, "name": name, "short": kw.pop("short", "EG"), "image": kw.pop("image", None), "h": kw.pop("h", 700), "marks": kw.pop("marks", []), "rooms": kw.pop("rooms", []), **kw}


def room(rid: str = "rm_000000000001", name: str = "Wohnzimmer", pts=None, sensors=None) -> dict:
    return {"id": rid, "name": name, "pts": pts or [[40, 40], [480, 40], [480, 300], [40, 300]], "sensors": sensors or []}


SENSOR = "binary_sensor.fenster_kueche"


# ----- Format: aus dem Inhalt, nie aus der Endung -----


@pytest.mark.parametrize(
    ("data", "expected"),
    [
        (png(1000, 700), ("png", 1000, 700)),
        (png(64, 4096, pad=10), ("png", 64, 4096)),
        (jpeg(1200, 800), ("jpg", 1200, 800)),
        (webp_x(1000, 700), ("webp", 1000, 700)),
        (webp_l(640, 480), ("webp", 640, 480)),
        (webp_lossy(800, 600), ("webp", 800, 600)),
    ],
    ids=["PNG", "PNG schmal", "JPEG", "WebP VP8X", "WebP VP8L", "WebP VP8"],
)
def test_the_format_and_size_come_from_the_header(data: bytes, expected: tuple[str, int, int]) -> None:
    assert pl.sniff_image(data) == expected


@pytest.mark.parametrize(
    ("data", "code"),
    [
        (b"", "too_big"),
        (b"GIF89a" + b"\x00" * 40, "invalid_image"),
        (b"%PDF-1.7\n" + b"x" * 40, "is_document"),
        (b'<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>', "is_svg"),
        (b"<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>", "is_svg"),
        (b"<html><body>Hallo</body></html>", "invalid_image"),
        (b"PK\x03\x04" + b"\x00" * 40, "invalid_image"),
        (png()[:-12], "invalid_image"),  # abgeschnitten: ohne Ende
        (png()[:20], "invalid_image"),
        (jpeg()[:-2], "invalid_image"),  # ohne Ende
        (b"\xff\xd8\xff\xe0\x00\x10JFIF" + b"\x00" * 30 + b"\xff\xd9", "invalid_image"),  # ohne Rahmen mit den Massen
        (webp_x()[:-3], "invalid_image"),
        (png(63, 700), "too_small"),
        (png(700, 63), "too_small"),
        (png(4097, 700), "too_large_pixels"),
        (png(4096, 3000), "too_large_pixels"),  # über 12 Megapixel
        (png(0, 0), "too_small"),
        (b"\x89PNG\r\n\x1a\n" + b"\x00" * 100, "invalid_image"),
    ],
    ids=["leer", "GIF", "PDF", "SVG", "SVG mit Skript", "HTML", "ZIP", "PNG abgeschnitten", "PNG Kopf", "JPEG ohne Ende", "JPEG ohne Rahmen", "WebP abgeschnitten",
         "zu schmal", "zu niedrig", "zu breit", "zu viele Pixel", "null", "PNG ohne IHDR"],
)
def test_a_file_that_is_not_a_usable_image_is_refused_with_a_key(data: bytes, code: str) -> None:
    with pytest.raises(pl.PlanError) as err:
        pl.sniff_image(data)
    assert err.value.code == code


def test_a_file_over_the_limit_is_refused_before_anything_is_read() -> None:
    with pytest.raises(pl.PlanError) as err:
        pl.sniff_image(png(pad=MAX_PLAN_IMAGE_BYTES))
    assert err.value.code == "too_big"


def test_a_jpeg_with_endless_segments_ends_within_the_loop_limit() -> None:
    """Ein Kopf, der nie zum Rahmen mit den Massen kommt, hält den Server nicht auf: die Schleife ist begrenzt."""
    segment = b"\xff\xe1\x00\x04ab"
    start = time.monotonic()
    with pytest.raises(pl.PlanError):
        pl.sniff_image(b"\xff\xd8" + segment * 100_000 + b"\xff\xd9")
    assert time.monotonic() - start < 1


def test_a_jpeg_whose_frame_comes_after_too_many_segments_is_refused() -> None:
    """Die Schleife über die Segmente ist begrenzt (`_JPEG_MAX_SEGMENTS`): ein Kopf mit hunderten Segmenten vor dem Rahmen ist kein Plan."""
    sof = b"\xff\xc0\x00\x11\x08" + struct.pack(">HH", 700, 1000) + b"\x03\x01\x22\x00\x02\x11\x01\x03\x11\x01"
    segment = b"\xff\xe1\x00\x04ab"
    assert pl.sniff_image(b"\xff\xd8" + segment * 10 + sof + b"\xff\xd9") == ("jpg", 1000, 700)
    with pytest.raises(pl.PlanError) as err:
        pl.sniff_image(b"\xff\xd8" + segment * (pl._JPEG_MAX_SEGMENTS + 44) + sof + b"\xff\xd9")
    assert err.value.code == "invalid_image"


# ----- Plan prüfen -----


def test_a_valid_plan_is_kept_as_it_is_and_the_height_follows_the_image() -> None:
    images = {"plan_000000000001": {"w": 2000, "h": 1000}}
    given = [floor(image="plan_000000000001", h=1, marks=[{"e": SENSOR, "x": 10, "y": 500}], rooms=[room(sensors=[SENSOR])])]
    got = pl.validate_floors(given, images)
    assert got[0]["h"] == 500 and got[0]["marks"] == [{"e": SENSOR, "x": 10, "y": 500}] and got[0]["rooms"][0]["sensors"] == [SENSOR]
    assert pl.validate_floors(got, images) == got, "die gespeicherte Form ist stabil"


@pytest.mark.parametrize("label", ["off", "top", "bottom"])
def test_the_room_name_position_is_kept_and_the_default_is_never_stored(label: str) -> None:
    """Lage des Raumnamens (1.114.0): jeder erlaubte Wert bleibt stehen; "center" ist der Standard und fehlt in der gespeicherten Form."""
    got = pl.validate_floors([floor(rooms=[{**room(), "label": label}])], {})
    assert got[0]["rooms"][0]["label"] == label
    assert pl.validate_floors(got, {}) == got, "die gespeicherte Form ist stabil"
    centred = pl.validate_floors([floor(rooms=[{**room(), "label": "center"}])], {})
    assert "label" not in centred[0]["rooms"][0], "ältere Pläne bleiben unverändert"
    assert "label" not in pl.validate_floors([floor(rooms=[room()])], {})[0]["rooms"][0]


@pytest.mark.parametrize("size", ["s", "m", "l", "xl"])
def test_the_room_name_size_is_kept_and_a_room_without_one_follows_the_floor(size: str) -> None:
    """
    Schriftgrösse des Raumnamens: ein eigener Wert des Raums bleibt stehen, auch "m" (er überschreibt die Schriftgrösse des Stockwerks, 1.117.0);
    ohne Angabe fehlt das Feld (der Raum folgt dem Stockwerk, ältere Pläne bleiben unverändert).
    """
    got = pl.validate_floors([floor(rooms=[{**room(), "size": size}])], {})
    assert got[0]["rooms"][0]["size"] == size
    assert pl.validate_floors(got, {}) == got, "die gespeicherte Form ist stabil"
    assert "size" not in pl.validate_floors([floor(rooms=[room()])], {})[0]["rooms"][0]


@pytest.mark.parametrize("shape", ["rect", "free"])
def test_the_shape_a_room_was_drawn_with_is_kept_and_older_rooms_have_none(shape: str) -> None:
    """
    Wie eine Form gezeichnet wurde (1.166.0, Wunsch des Nutzers 2026-12-06): "rect" oder "free" bleibt stehen und bestimmt, wie der Editor sie zuerst
    bearbeiten lässt; ältere Formen tragen nichts (der Editor erkennt dann ein gerades Viereck als Rechteck), ihre Ablage ändert sich nicht.
    """
    got = pl.validate_floors([floor(rooms=[{**room(), "shape": shape}])], {})
    assert got[0]["rooms"][0]["shape"] == shape
    assert pl.validate_floors(got, {}) == got, "die gespeicherte Form ist stabil"
    assert "shape" not in pl.validate_floors([floor(rooms=[room()])], {})[0]["rooms"][0]


@pytest.mark.parametrize("shape", ["", "Rect", "polygon", "circle", 1, True, ["rect"], {"v": "rect"}, "rect;color:red"])
def test_an_unknown_room_shape_is_refused(shape) -> None:
    """Nur "rect" und "free": nie ein freier Wert vom Browser im Plan."""
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(rooms=[{**room(), "shape": shape}])], {})
    assert err.value.code == "invalid_room" and "shape" in err.value.path


# ----- Ausgeschlossene Sensoren einer Form (1.174.0, Frage und Entscheid des Nutzers 2026-12-08, Mockups "zone-ausschluss-v1"/"-v2") -----

INSIDE = "binary_sensor.terrassentuer"
OUTSIDE = "binary_sensor.fenster_bad"


def _out_floor(out, sensors=None, marks=None) -> dict:
    marks = marks if marks is not None else [{"e": INSIDE, "x": 400, "y": 200}, {"e": OUTSIDE, "x": 700, "y": 600}]
    return floor(marks=marks, rooms=[{**room(sensors=sensors), "out": out}])


def test_an_excluded_sensor_that_lies_inside_is_kept_and_a_shape_without_one_has_no_field() -> None:
    """Ein Sensor, der in der Form liegt und von Hand abgewählt wurde, bleibt gemerkt; ohne Eintrag fehlt das Feld (ältere Pläne bleiben unverändert)."""
    got = pl.validate_floors([_out_floor([INSIDE])], {})
    assert got[0]["rooms"][0]["out"] == [INSIDE]
    assert pl.validate_floors(got, {}) == got, "die gespeicherte Form ist stabil"
    assert "out" not in pl.validate_floors([_out_floor([])], {})[0]["rooms"][0]
    assert "out" not in pl.validate_floors([floor(rooms=[room()])], {})[0]["rooms"][0]


def test_an_excluded_sensor_outside_the_shape_not_placed_or_part_of_it_falls_away() -> None:
    """
    Gemerkt wird nur, was auf diesem Stockwerk in der Form liegt und nicht dazugehört: liegt der Sensor ausserhalb (Form verkleinert, Sensor
    verschoben), ist er nicht platziert oder gehört er zur Form, fällt er still weg; kommt er später wieder hinein, nimmt die Form ihn wieder auf.
    """
    assert "out" not in pl.validate_floors([_out_floor([OUTSIDE])], {})[0]["rooms"][0]
    assert "out" not in pl.validate_floors([_out_floor([INSIDE], marks=[])], {})[0]["rooms"][0]
    got = pl.validate_floors([_out_floor([INSIDE], sensors=[INSIDE])], {})[0]["rooms"][0]
    assert got["sensors"] == [INSIDE] and "out" not in got
    other = floor("fl_000000000002", "Obergeschoss", short="OG", marks=[{"e": INSIDE, "x": 400, "y": 200}])
    first = floor(marks=[], rooms=[{**room(), "out": [INSIDE]}])
    assert "out" not in pl.validate_floors([first, other], {})[0]["rooms"][0], "der Sensor steht auf einem anderen Stockwerk"


@pytest.mark.parametrize("out", ["binary_sensor.x", [1], [None], ["light.flur"], ["binary_sensor.x; color:red"], [INSIDE, INSIDE], {"e": INSIDE}])
def test_an_invalid_list_of_excluded_sensors_is_refused(out) -> None:
    """Nur eine Liste von Kennungen von Sensoren, jede einmal: nie ein freier Wert vom Browser im Plan."""
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([_out_floor(out)], {})
    assert err.value.code == "invalid_plan" and err.value.path.endswith(".out")


def test_the_list_of_excluded_sensors_is_limited() -> None:
    too_many = [f"binary_sensor.s{i}" for i in range(pl.MAX_PLAN_ROOM_SENSORS + 1)]
    with pytest.raises(pl.PlanError):
        pl.validate_floors([_out_floor(too_many)], {})


def test_only_sensors_also_drops_foreign_excluded_sensors() -> None:
    """Umstellung auf einen Plan je Anlage: ein ausgeschlossener Sensor einer anderen Anlage fällt weg wie seine Zuordnung."""
    shared = pl.validate_floors([_out_floor([INSIDE])], {})
    assert "out" not in pl.only_sensors(shared, {OUTSIDE})[0]["rooms"][0]
    assert pl.only_sensors(shared, {INSIDE})[0]["rooms"][0]["out"] == [INSIDE]
    assert shared[0]["rooms"][0]["out"] == [INSIDE], "das Original bleibt unberührt"


def test_an_excluded_sensor_stays_in_the_snapshot_of_a_recorded_plan() -> None:
    """Teil des Plans: im Abbild einer Alarm-Aufzeichnung (geprüft wie im Backup) bleibt die Liste stehen (die Wiedergabe braucht sie nicht, stört aber nicht)."""
    floors = pl.validate_floors([_out_floor([INSIDE])], {})
    assert pl.valid_snapshot({"floors": floors})["floors"][0]["rooms"][0]["out"] == [INSIDE]


@pytest.mark.parametrize("size", ["s", "l", "xl"])
def test_the_floor_name_size_is_kept_and_the_default_is_never_stored(size: str) -> None:
    """Schriftgrösse der Raumnamen je Stockwerk (1.117.0): jeder erlaubte Wert bleibt stehen; "m" ist der Standard und fehlt in der gespeicherten Form."""
    got = pl.validate_floors([floor(size=size, rooms=[room()])], {})
    assert got[0]["size"] == size and "size" not in got[0]["rooms"][0]
    assert pl.validate_floors(got, {}) == got, "die gespeicherte Form ist stabil"
    assert "size" not in pl.validate_floors([floor(size="m")], {})[0], "ältere Pläne bleiben unverändert"
    assert "size" not in pl.validate_floors([floor()], {})[0]


@pytest.mark.parametrize("size", ["", "xxl", "L", 14, None, True, ["l"], "20px", "l;color:red"])
def test_an_unknown_floor_name_size_is_refused(size) -> None:
    """Nur die vier Werte, auch je Stockwerk: nie eine freie Grösse vom Browser."""
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(size=size)], {})
    assert err.value.code == "invalid_plan" and "size" in err.value.path


@pytest.mark.parametrize("size", ["", "xxl", "L", 14, True, ["l"], "20px", "l;color:red", "m "])
def test_an_unknown_room_name_size_is_refused(size) -> None:
    """Nur die vier Werte: nie eine freie Grösse vom Browser (sie käme als CSS ins Panel)."""
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(rooms=[{**room(), "size": size}])], {})
    assert err.value.code == "invalid_room" and "size" in err.value.path


IMG = {"plan_000000000001": {"w": 2000, "h": 1000}}


def test_the_image_position_is_kept_and_the_default_is_never_stored() -> None:
    """Lage des Planbilds (1.115.0): verschoben, gezoomt und gedreht bleibt stehen; der Standard fehlt in der gespeicherten Form (ältere Pläne bleiben gleich)."""
    tf = {"x": -120, "y": 35, "s": 1250, "r": -47}
    got = pl.validate_floors([floor(image="plan_000000000001", tf=tf)], IMG)
    assert got[0]["tf"] == tf
    assert pl.validate_floors(got, IMG) == got, "die gespeicherte Form ist stabil"
    partial = pl.validate_floors([floor(image="plan_000000000001", tf={"r": 900})], IMG)
    assert partial[0]["tf"] == {"x": 0, "y": 0, "s": 1000, "r": 900}
    for default in ({}, {"x": 0, "y": 0, "s": 1000, "r": 0}, None):
        assert "tf" not in pl.validate_floors([floor(image="plan_000000000001", tf=default)], IMG)[0]
    assert "tf" not in pl.validate_floors([floor(image="plan_000000000001")], IMG)[0]


@pytest.mark.parametrize(
    "tf",
    [{"x": 2001}, {"x": -2001}, {"y": 2001}, {"s": 199}, {"s": 5001}, {"r": 1801}, {"r": -1801}, {"x": 1.5}, {"s": "1000"}, {"r": True}, {"x": None},
     {"z": 1}, [], "x", 5],
)
def test_an_invalid_image_position_is_refused(tf) -> None:
    """Grenzen und Form prüft der Server allein: nie ein Wert vom Browser, der das Bild aus der Fläche oder ins Nichts schiebt."""
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(image="plan_000000000001", tf=tf)], IMG)
    assert err.value.code == "invalid_plan" and "tf" in err.value.path


def test_an_image_position_without_an_image_is_refused() -> None:
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(tf={"x": 5})], {})
    assert err.value.code == "invalid_plan"


@pytest.mark.parametrize("label", ["", "middle", "TOP", 1, None, True, ["top"], "<b>x</b>", "center ", "left", "right", "Manual"])
def test_an_unknown_room_name_position_is_refused(label) -> None:
    """Nur die fünf Werte: nie ein freier Text vom Browser im Plan. "left" und "right" gibt es seit 1.141.0 nur noch beim Einlesen alter Daten."""
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(rooms=[{**room(), "label": label}])], {})
    assert err.value.code == "invalid_room" and "label" in err.value.path


def test_a_floor_without_image_keeps_its_height_and_gets_a_short_name() -> None:
    got = pl.validate_floors([floor(short="", name="Keller", h=750)], {})
    assert got[0]["h"] == 750 and got[0]["short"] == "KE" and got[0]["image"] is None


def test_names_are_cleaned_and_must_be_unique_without_regard_to_case() -> None:
    assert pl.validate_floors([floor(name="  Erdgeschoss   Nord ")], {})[0]["name"] == "Erdgeschoss Nord"
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(), floor("fl_000000000002", name="erdgeschoss")], {})
    assert (err.value.code, err.value.path) == ("name_taken", "floors[1].name")
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(rooms=[room(), room("rm_000000000002", name="WOHNZIMMER")])], {})
    assert (err.value.code, err.value.path) == ("name_taken", "floors[0].rooms[1].name")


def test_the_same_room_name_on_two_floors_is_fine() -> None:
    pl.validate_floors([floor(rooms=[room()]), floor("fl_000000000002", name="Obergeschoss", rooms=[room("rm_000000000002")])], {})


@pytest.mark.parametrize(
    ("change", "code", "path"),
    [
        (lambda f: f.update(id="x"), "invalid_plan", "floors[0].id"),
        (lambda f: f.update(id="FL_000000000001"), "invalid_plan", "floors[0].id"),
        (lambda f: f.update(id="fl_../../etc/pw"), "invalid_plan", "floors[0].id"),
        (lambda f: f.update(name=""), "name_invalid", "floors[0].name"),
        (lambda f: f.update(name="x" * 41), "name_invalid", "floors[0].name"),
        (lambda f: f.update(name=5), "name_invalid", "floors[0].name"),
        (lambda f: f.update(short="ABCDE"), "name_invalid", "floors[0].short"),
        (lambda f: f.update(image="plan_000000000009"), "image_missing", "floors[0].image"),
        (lambda f: f.update(image="../plan"), "invalid_plan", "floors[0].image"),
        (lambda f: f.update(image=5), "invalid_plan", "floors[0].image"),
        (lambda f: f.update(h=15), "invalid_plan", "floors[0].h"),
        (lambda f: f.update(h=64001), "invalid_plan", "floors[0].h"),
        (lambda f: f.update(h=700.5), "invalid_plan", "floors[0].h"),
        (lambda f: f.update(h=True), "invalid_plan", "floors[0].h"),
        (lambda f: f.update(marks="x"), "limit_reached", "floors[0].marks"),
        (lambda f: f.update(marks=[{"e": "binary_sensor.a", "x": 1001, "y": 5}]), "invalid_plan", "floors[0].marks[0]"),
        (lambda f: f.update(marks=[{"e": "binary_sensor.a", "x": -1, "y": 5}]), "invalid_plan", "floors[0].marks[0]"),
        (lambda f: f.update(marks=[{"e": "binary_sensor.a", "x": 5, "y": 701}]), "invalid_plan", "floors[0].marks[0]"),
        (lambda f: f.update(marks=[{"e": "binary_sensor.a", "x": 5.5, "y": 5}]), "invalid_plan", "floors[0].marks[0]"),
        (lambda f: f.update(marks=[{"e": "binary_sensor.a", "x": "5", "y": 5}]), "invalid_plan", "floors[0].marks[0]"),
        (lambda f: f.update(marks=[{"e": "switch.temperatur", "x": 5, "y": 5}]), "invalid_plan", "floors[0].marks[0]"),
        (lambda f: f.update(marks=[{"e": "binary_sensor.Gross", "x": 5, "y": 5}]), "invalid_plan", "floors[0].marks[0]"),
        (lambda f: f.update(marks=[{"e": "binary_sensor.a", "x": 5, "y": 5}, {"e": "binary_sensor.a", "x": 6, "y": 6}]), "invalid_plan", "floors[0].marks[1]"),
        (lambda f: f.update(rooms=[{**room(), "id": "x"}]), "invalid_plan", "floors[0].rooms[0].id"),
        (lambda f: f.update(rooms=[{**room(), "name": ""}]), "name_invalid", "floors[0].rooms[0].name"),
        (lambda f: f.update(rooms=[room(pts=[[0, 0], [10, 10]])]), "invalid_room", "floors[0].rooms[0].pts"),
        (lambda f: f.update(rooms=[room(pts=[[0, 0], [10, 10], [20, 20]])]), "invalid_room", "floors[0].rooms[0].pts"),  # keine Fläche
        (lambda f: f.update(rooms=[room(pts=[[0, 0], [10, 0], [10, 0], [0, 0]])]), "invalid_room", "floors[0].rooms[0].pts"),  # nur zwei verschiedene
        (lambda f: f.update(rooms=[room(pts=[[0, 0], [1001, 0], [10, 10]])]), "invalid_room", "floors[0].rooms[0].pts"),
        (lambda f: f.update(rooms=[room(pts=[[0, 0], [10, 0], [10, 701]])]), "invalid_room", "floors[0].rooms[0].pts"),
        (lambda f: f.update(rooms=[room(pts=[[0, 0], [10, 0], [10, 10.5]])]), "invalid_room", "floors[0].rooms[0].pts"),
        (lambda f: f.update(rooms=[room(pts=[[0, 0, 0], [10, 0], [10, 10]])]), "invalid_room", "floors[0].rooms[0].pts"),
        (lambda f: f.update(rooms=[room(pts="x")]), "invalid_room", "floors[0].rooms[0].pts"),
        (lambda f: f.update(rooms=[room(sensors=["switch.x"])]), "invalid_plan", "floors[0].rooms[0].sensors"),
        (lambda f: f.update(rooms=[room(sensors=[SENSOR, SENSOR])]), "invalid_plan", "floors[0].rooms[0].sensors"),
        (lambda f: f.update(rooms=[room(sensors="x")]), "invalid_plan", "floors[0].rooms[0].sensors"),
        (lambda f: f.update(rooms=[room(), room()]), "invalid_plan", "floors[0].rooms[1].id"),
    ],
)
def test_every_wrong_field_of_a_plan_is_refused_with_key_and_place(change, code: str, path: str) -> None:
    item = floor()
    change(item)
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([item], {})
    assert (err.value.code, err.value.path) == (code, path)


def test_the_shape_of_the_whole_plan_is_checked() -> None:
    for bad in ("x", {"id": "fl_000000000001"}, None, [1], [[]]):
        with pytest.raises(pl.PlanError):
            pl.validate_floors(bad, {})
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(f"fl_{i:012d}", name=f"E{i}") for i in range(MAX_PLAN_FLOORS + 1)], {})
    assert err.value.code == "limit_reached"
    pl.validate_floors([floor(f"fl_{i:012d}", name=f"E{i}") for i in range(MAX_PLAN_FLOORS)], {})
    with pytest.raises(pl.PlanError):
        pl.validate_floors([floor(f"fl_{i:012d}", name=f"E{i}") for i in range(2)] + [floor("fl_000000000000", name="E0")], {})


def test_the_numbers_of_rooms_points_and_marks_are_limited() -> None:
    rooms = [room(f"rm_{i:012d}", name=f"R{i}") for i in range(MAX_PLAN_ROOMS)]
    pl.validate_floors([floor(rooms=rooms)], {})
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(rooms=[*rooms, room("rm_999999999999", name="Zu viel")])], {})
    assert err.value.code == "limit_reached"
    ring = [[(i * 7) % 1000, (i * 13) % 700] for i in range(MAX_PLAN_POINTS)]
    pl.validate_floors([floor(rooms=[room(pts=ring)])], {})
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(rooms=[room(pts=[*ring, [1, 2], [3, 4]])])], {})
    assert err.value.code == "invalid_room"
    marks = [{"e": f"binary_sensor.s{i}", "x": 1, "y": 1} for i in range(MAX_PLAN_MARKS)]
    pl.validate_floors([floor(marks=marks)], {})
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(marks=[*marks, {"e": "binary_sensor.zu_viel", "x": 1, "y": 1}])], {})
    assert err.value.code == "limit_reached"


def test_the_sensors_of_a_room_are_limited() -> None:
    many = [f"binary_sensor.s{i}" for i in range(MAX_PLAN_ROOM_SENSORS)]
    pl.validate_floors([floor(rooms=[room(sensors=many)])], {})
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(rooms=[room(sensors=[*many, "binary_sensor.eins_zu_viel"])])], {})
    assert (err.value.code, err.value.path) == ("invalid_plan", "floors[0].rooms[0].sensors")


def test_a_sensor_stands_on_one_floor_only() -> None:
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(marks=[{"e": SENSOR, "x": 1, "y": 1}]), floor("fl_000000000002", name="OG", marks=[{"e": SENSOR, "x": 1, "y": 1}])], {})
    assert (err.value.code, err.value.path) == ("invalid_plan", "floors[1].marks[0]")


def test_a_room_that_closes_on_its_first_point_and_repeated_points_are_cleaned() -> None:
    got = pl.validate_floors([floor(rooms=[room(pts=[[0, 0], [0, 0], [100, 0], [100, 100], [0, 100], [0, 0]])])], {})
    assert got[0]["rooms"][0]["pts"] == [[0, 0], [100, 0], [100, 100], [0, 100]]


def test_the_counts_name_nothing() -> None:
    got = pl.validate_floors([floor(marks=[{"e": SENSOR, "x": 1, "y": 1}], rooms=[room()])], {})
    assert pl.counts(got) == {"floors": 1, "marks": 1, "rooms": 1}


# ----- Hochladen und Abrufen -----


async def test_an_administrator_uploads_and_fetches_the_image_with_safe_headers(hass: HomeAssistant, hass_client) -> None:
    await setup_alarm(hass)
    client = await hass_client()
    reply = await upload(client, png(1000, 700, pad=20), filename="grundriss.png")
    assert reply.status == 200
    image = (await reply.json())["image"]
    assert image["id"].startswith("plan_") and (image["w"], image["h"]) == (1000, 700)
    got = await client.get(image["url"])
    assert got.status == 200 and await got.read() == png(1000, 700, pad=20)
    assert got.headers["Content-Type"] == "image/png"
    assert got.headers["X-Content-Type-Options"] == "nosniff"
    assert got.headers["Content-Security-Policy"] == "default-src 'none'; sandbox"
    assert "no-store" in got.headers["Cache-Control"]
    assert (await client.get("/api/alarmageddon/plan_images/plan_ffffffffffff")).status == 404
    assert (await client.get("/api/alarmageddon/plan_images/..%2Fx")).status in (400, 404)


@pytest.mark.parametrize(
    ("name", "data", "status", "code"),
    [
        ("plan.png", b"", 400, "too_big"),
        ("plan.png", b'<svg xmlns="http://www.w3.org/2000/svg"/>', 400, "is_svg"),
        ("plan.png", b"%PDF-1.4 " + b"x" * 100, 400, "is_document"),
        ("plan.svg", png(), 200, None),  # die Endung zählt nie: das Bild ist ein PNG
        ("plan.png", b"<html>\n<script>alert(1)</script></html>", 400, "invalid_image"),
        ("plan.png", png(5000, 5000), 400, "too_large_pixels"),
        ("plan.png", png(pad=MAX_PLAN_IMAGE_BYTES), 413, "too_big"),
    ],
    ids=["leer", "SVG", "PDF", "falsche Endung", "HTML als PNG", "zu gross in Pixeln", "zu gross in Bytes"],
)
async def test_bad_uploads_are_refused_with_a_key(hass: HomeAssistant, hass_client, name: str, data: bytes, status: int, code: str | None) -> None:
    await setup_alarm(hass)
    reply = await upload(await hass_client(), data, name)
    assert reply.status == status
    if code:
        assert (await reply.json())["error"] == code


async def test_only_administrators_may_upload_or_fetch(hass: HomeAssistant, hass_client, hass_client_no_auth, hass_read_only_access_token) -> None:
    await setup_alarm(hass)
    image = (await (await upload(await hass_client(), png())).json())["image"]
    anonymous = await hass_client_no_auth()
    reader = {"Authorization": f"Bearer {hass_read_only_access_token}"}
    assert (await upload(anonymous, png())).status == 401
    assert (await upload(anonymous, png(), headers=reader)).status == 401
    assert (await anonymous.get(image["url"])).status == 401
    assert (await anonymous.get(image["url"], headers=reader)).status == 401
    registry = hass.data[DATA_PLANS]
    assert len(registry.images) == 1, "kein Bild des Nutzers ohne Rechte ist abgelegt worden"


async def test_the_number_of_waiting_images_is_limited(hass: HomeAssistant, hass_client) -> None:
    await setup_alarm(hass)
    client = await hass_client()
    for i in range(MAX_PLAN_PENDING):
        assert (await upload(client, png(pad=i))).status == 200
    reply = await upload(client, png(pad=999))
    assert reply.status == 400 and (await reply.json())["error"] == "too_many"


async def test_the_total_size_of_all_images_is_limited(hass: HomeAssistant, hass_client, monkeypatch: pytest.MonkeyPatch) -> None:
    await setup_alarm(hass)
    client = await hass_client()
    one = len(png(pad=1))
    monkeypatch.setattr(pl, "MAX_PLAN_TOTAL_BYTES", one * 2 + 5)
    assert (await upload(client, png(pad=1))).status == 200
    assert (await upload(client, png(pad=2))).status == 200
    reply = await upload(client, png(pad=3))
    assert reply.status == 400 and (await reply.json())["error"] == "no_space"
    assert len(hass.data[DATA_PLANS].images) == 2


async def test_a_failure_while_saving_an_image_answers_with_a_readable_key(hass: HomeAssistant, hass_client, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture) -> None:
    await setup_alarm(hass)

    async def broken(self, raw):
        raise RuntimeError("Platte voll")

    monkeypatch.setattr(pl.Plans, "async_add_image", broken)
    reply = await upload(await hass_client(), png())
    assert reply.status == 500 and (await reply.json())["error"] == "server"
    assert "Saving an uploaded floor plan image failed" in caplog.text


# ----- Speichern über den WebSocket -----


async def _save(client, floors, base_rev, entry_id=None):
    await client.send_json_auto_id({"type": f"{DOMAIN}/save_plans", "entry_id": entry_id or _eid(), "floors": floors, "base_rev": base_rev})
    return await client.receive_json()


async def test_saving_stores_the_plan_counts_the_revision_and_delivers_it_with_the_data(hass: HomeAssistant, hass_client, hass_ws_client) -> None:
    await setup_alarm(hass)
    client = await hass_client()
    ws = await hass_ws_client(hass)
    image = (await (await upload(client, png(2000, 1000))).json())["image"]
    floors = [floor(image=image["id"], marks=[{"e": SENSOR, "x": 100, "y": 200}], rooms=[room(sensors=[SENSOR])])]
    reply = await _save(ws, floors, 0)
    assert reply["success"], reply
    plans = reply["result"]["plans"]
    assert _mine(plans)["rev"] == 1 and _mine(plans)["floors"][0]["h"] == 500 and plans["images"][image["id"]]["w"] == 2000
    await ws.send_json_auto_id({"type": f"{DOMAIN}/data"})
    data = (await ws.receive_json())["result"]
    assert _mine(data["plans"])["floors"] == _mine(plans)["floors"] and data["plans"]["limits"]["floors"] == MAX_PLAN_FLOORS
    stored = await Store(hass, 1, PLANS_STORE_KEY).async_load()
    assert stored["systems"][_eid()]["rev"] == 1 and stored["systems"][_eid()]["floors"][0]["name"] == "Erdgeschoss"
    # Derselbe Plan nochmal: nichts ändert sich, die Revision bleibt
    again = await _save(ws, _mine(plans)["floors"], 1)
    assert again["success"] and _mine(again["result"]["plans"])["rev"] == 1


async def test_a_second_device_with_an_old_revision_gets_a_conflict_and_changes_nothing(hass: HomeAssistant, hass_ws_client) -> None:
    await setup_alarm(hass)
    ws = await hass_ws_client(hass)
    assert (await _save(ws, [floor()], 0))["success"]
    reply = await _save(ws, [floor(name="Überschrieben")], 0)
    assert not reply["success"] and reply["error"]["code"] == "rev_conflict"
    assert _floors(hass.data[DATA_PLANS])[0]["name"] == "Erdgeschoss"
    assert (await _save(ws, [floor(name="Neu")], 1))["success"]


@pytest.mark.parametrize(
    ("floors", "code", "place"),
    [
        ([floor(image="plan_000000000009")], "image_missing", "floors[0].image"),
        ([floor(name="")], "name_invalid", "floors[0].name"),
        ([floor(rooms=[room(pts=[[0, 0], [1, 1]])])], "invalid_room", "floors[0].rooms[0].pts"),
        ([floor(marks=[{"e": "light.kueche", "x": 1, "y": 1}])], "invalid_plan", "floors[0].marks[0]"),
        ("kein Plan", "invalid_plan", None),
    ],
)
async def test_an_invalid_plan_is_refused_as_a_whole_with_key_and_place(hass: HomeAssistant, hass_ws_client, floors, code: str, place: str | None) -> None:
    await setup_alarm(hass)
    ws = await hass_ws_client(hass)
    assert (await _save(ws, [floor(name="Vorher")], 0))["success"]
    reply = await _save(ws, floors, 1)
    if place is None:
        assert not reply["success"]  # schon das Schema des Befehls lehnt ab
    else:
        assert not reply["success"] and reply["error"]["code"] == code and reply["error"]["message"] == place
    assert _floors(hass.data[DATA_PLANS])[0]["name"] == "Vorher" and _rev(hass.data[DATA_PLANS]) == 1


# ----- Aufräumen der Bilder -----


async def test_an_image_that_no_floor_names_any_more_goes_but_one_that_is_named_never(hass: HomeAssistant, hass_client, hass_ws_client) -> None:
    await setup_alarm(hass)
    client, ws = await hass_client(), await hass_ws_client(hass)
    registry = hass.data[DATA_PLANS]
    one = (await (await upload(client, png(pad=1))).json())["image"]
    two = (await (await upload(client, png(pad=2))).json())["image"]
    assert (await _save(ws, [floor(image=one["id"]), floor("fl_000000000002", name="OG", image=two["id"])], 0))["success"]
    assert (registry.dir / f"{one['id']}.png").exists() and (registry.dir / f"{two['id']}.png").exists()
    # Das zweite Stockwerk fällt weg: sein Bild geht sofort, das genannte bleibt
    assert (await _save(ws, [floor(image=one["id"])], 1))["success"]
    assert (registry.dir / f"{one['id']}.png").exists() and not (registry.dir / f"{two['id']}.png").exists()
    assert set(registry.images) == {one["id"]}
    # Ein Speichern ohne Bild an diesem Stockwerk: auch dieses Bild geht
    assert (await _save(ws, [floor()], 2))["success"]
    assert registry.images == {} and not list(registry.dir.iterdir())


async def test_a_waiting_image_stays_for_the_grace_period_and_goes_after_it(hass: HomeAssistant, hass_client, hass_ws_client) -> None:
    await setup_alarm(hass)
    client, ws = await hass_client(), await hass_ws_client(hass)
    registry = hass.data[DATA_PLANS]
    waiting = (await (await upload(client, png(pad=3))).json())["image"]
    assert (await _save(ws, [floor()], 0))["success"]
    assert waiting["id"] in registry.images, "ein Entwurf auf einem anderen Gerät hat es vielleicht gerade hochgeladen"
    registry.images[waiting["id"]]["created"] = time.time() - PLAN_IMAGE_GRACE - 5
    assert (await _save(ws, [floor(name="Neu")], 1))["success"]
    assert waiting["id"] not in registry.images and not (registry.dir / f"{waiting['id']}.png").exists()


async def test_an_image_that_a_floor_names_stays_however_old_it_is(hass: HomeAssistant, hass_client, hass_ws_client) -> None:
    """Die Frist gilt nur für Bilder ohne Stockwerk: ein gespeichertes Bild geht nie, auch nicht nach Tagen und nicht beim Laden nach einem Neustart."""
    await setup_alarm(hass)
    client, ws = await hass_client(), await hass_ws_client(hass)
    registry = hass.data[DATA_PLANS]
    image = (await (await upload(client, png(pad=7))).json())["image"]
    assert (await _save(ws, [floor(image=image["id"])], 0))["success"]
    registry.images[image["id"]]["created"] = time.time() - 10 * PLAN_IMAGE_GRACE
    assert (await _save(ws, [floor(image=image["id"], name="Umbenannt")], 1))["success"]
    assert (registry.dir / f"{image['id']}.png").exists() and image["id"] in registry.images
    await registry.async_load()
    assert (registry.dir / f"{image['id']}.png").exists() and _floors(registry)[0]["image"] == image["id"]


async def test_loading_forgets_entries_whose_file_is_gone_and_removes_old_strays(hass: HomeAssistant, hass_client, hass_ws_client) -> None:
    await setup_alarm(hass)
    client, ws = await hass_client(), await hass_ws_client(hass)
    registry = hass.data[DATA_PLANS]
    image = (await (await upload(client, png())).json())["image"]
    assert (await _save(ws, [floor(image=image["id"], marks=[{"e": SENSOR, "x": 5, "y": 5}])], 0))["success"]
    stray_old, stray_new = registry.dir / "plan_aaaaaaaaaaaa.png", registry.dir / "plan_bbbbbbbbbbbb.png"
    stray_old.write_bytes(b"x")
    stray_new.write_bytes(b"x")

    old = time.time() - PLAN_IMAGE_GRACE - 60
    os.utime(stray_old, (old, old))
    (registry.dir / f"{image['id']}.png").unlink()
    await registry.async_load()
    assert registry.images == {} and not stray_old.exists() and stray_new.exists()
    assert _floors(registry)[0]["image"] is None and _floors(registry)[0]["marks"], "das Stockwerk bleibt, ohne Bild (Raster), mit seinen Symbolen"


async def test_a_damaged_store_leaves_the_plan_empty_and_the_alarm_runs(hass: HomeAssistant, hass_storage, caplog: pytest.LogCaptureFixture) -> None:
    hass_storage[PLANS_STORE_KEY] = {"version": 1, "key": PLANS_STORE_KEY, "data": {"rev": 4, "floors": [{"id": "kaputt"}], "images": "x"}}
    entry = await setup_alarm(hass)
    registry = hass.data[DATA_PLANS]
    # Eine Ablage bis 1.136.0 wird beim Laden zum Plan je Anlage (Revision zählt weiter): ihr kaputtes Stockwerk fällt weg
    assert _floors(registry) == [] and _rev(registry) == 5 and entry.state.name == "LOADED"
    assert "stored floor plan is invalid" in caplog.text


async def test_the_alarm_system_loads_even_when_the_plan_cannot(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture) -> None:
    async def boom(hass):
        raise RuntimeError("kaputt")

    monkeypatch.setattr(pl, "async_setup", boom)
    entry = await setup_alarm(hass)
    assert entry.state.name == "LOADED" and "floor plan could not be loaded" in caplog.text


# ----- Backup -----


async def _with_plan(hass: HomeAssistant, hass_client, hass_ws_client):
    client, ws = await hass_client(), await hass_ws_client(hass)
    image = (await (await upload(client, png(2000, 1000, pad=50))).json())["image"]
    floors = [floor(image=image["id"], marks=[{"e": SENSOR, "x": 100, "y": 200}], rooms=[room(sensors=[SENSOR])]), floor("fl_000000000002", name="Obergeschoss", short="OG")]
    assert (await _save(ws, floors, 0))["success"]
    return client, ws, image


async def test_a_backup_carries_the_plan_with_its_images_and_restores_it(hass: HomeAssistant, hass_client, hass_ws_client) -> None:
    entry = await setup_alarm(hass)
    client, ws, image = await _with_plan(hass, hass_client, hass_ws_client)
    registry = hass.data[DATA_PLANS]
    data = await backup.async_export(hass, "1.112.0")
    exported = data["systems"][0]["plan"]
    assert [f["name"] for f in exported["floors"]] == ["Erdgeschoss", "Obergeschoss"]
    assert [i["id"] for i in exported["images"]] == [image["id"]] and base64.b64decode(exported["images"][0]["data"]) == png(2000, 1000, pad=50)
    checked = backup.validate(json.loads(json.dumps(data)), hass)
    assert backup.plan(hass, checked)["plans"] == {"floors": 2, "marks": 1, "rooms": 1}
    assert backup.plan(hass, checked)["settings"] is True
    # Plan ändern, dann zurückholen: das Backup ersetzt den Plan
    assert (await _save(ws, [floor("fl_000000000009", name="Anderes")], _rev(registry)))["success"]
    await backup.async_restore(hass, checked)
    assert [f["name"] for f in _floors(registry)] == ["Erdgeschoss", "Obergeschoss"]
    assert (registry.dir / f"{image['id']}.png").read_bytes() == png(2000, 1000, pad=50)
    assert (await client.get(image["url"])).status == 200 and entry.title == "Haus"


@pytest.mark.parametrize(
    "extra",
    [{}, {"crop": [100, 100, 800, 600]}, {"tf": {"x": 10, "y": 0, "s": 1000, "r": 0}}, {"crop": [100, 100, 800, 600], "model": {"on": True, "crop": [200, 200, 600, 500]}}],
    ids=["ohne Zusatz", "Zuschnitt", "Lage", "Zuschnitt auch im 3D-Modell"],
)
async def test_a_missing_image_file_leaves_the_floor_and_the_other_images(hass: HomeAssistant, extra: dict) -> None:
    """Review LOG-19: fehlt die Datei eines zugeschnittenen Plans, verliert nur dieses Stockwerk Bild, Lage und Zuschnitt, nicht der ganze Plan."""
    entry = await setup_alarm(hass)
    registry = hass.data[DATA_PLANS]
    lost, kept = await registry.async_add_image(png(1000, 700)), await registry.async_add_image(png(900, 700))
    floors = [
        {"id": "fl_000000000001", "name": "EG", "image": lost["id"], "marks": [{"e": FRONT_DOOR, "x": 10, "y": 10}], "rooms": [], **extra},
        {"id": "fl_000000000002", "name": "OG", "image": kept["id"], "marks": [{"e": WINDOW, "x": 10, "y": 10}], "rooms": []},
    ]
    await registry.async_save(entry.entry_id, floors, registry.rev_of(entry.entry_id))
    for image in registry.images.values():
        image["created"] = 1.0  # längst hochgeladen: das Aufräumen dürfte unbenutzte Dateien löschen
    await registry._save()
    (registry.dir / f"{lost['id']}.png").unlink()
    loaded = pl.Plans(hass)
    await loaded.async_load()
    got = loaded.floors_of(entry.entry_id)
    assert [f["name"] for f in got] == ["EG", "OG"] and (registry.dir / f"{kept['id']}.png").exists()
    assert got[0]["image"] is None and "crop" not in got[0] and "tf" not in got[0] and got[1]["image"] == kept["id"]
    assert [f["marks"][0]["e"] for f in got] == [FRONT_DOOR, WINDOW]
    # Auch nach dem Speichern und dem nächsten Start gleich
    await loaded._save()
    again = pl.Plans(hass)
    await again.async_load()
    assert again.floors_of(entry.entry_id) == got


@pytest.mark.parametrize(("size", "height"), [((4096, 64), 16), ((1000, 90), 90), ((64, 4096), 64000), ((200, 1000), 5000)], ids=["flachstes", "flach", "schmalstes", "schmal"])
async def test_a_missing_file_of_a_very_flat_or_narrow_image_keeps_the_whole_plan(hass: HomeAssistant, size: tuple[int, int], height: int) -> None:
    """
    Review LOG-19: die Höhe eines Stockwerks folgt seinem Bild. Fehlt die Datei, bleibt sie, wie sie ist (die Koordinaten bleiben), auch wenn sie nur mit
    einem sehr flachen oder schmalen Bild vorkommt; bis 2.39.1 war danach der ganze Plan leer, und die Bilder der übrigen Stockwerke gingen verloren.
    """
    entry = await setup_alarm(hass)
    registry = hass.data[DATA_PLANS]
    lost, kept = await registry.async_add_image(png(*size)), await registry.async_add_image(png(900, 700))
    floors = [
        {"id": "fl_000000000001", "name": "EG", "image": lost["id"], "marks": [{"e": FRONT_DOOR, "x": 10, "y": height}], "rooms": []},
        {"id": "fl_000000000002", "name": "OG", "image": kept["id"], "marks": [{"e": WINDOW, "x": 10, "y": 10}], "rooms": []},
    ]
    await registry.async_save(entry.entry_id, floors, registry.rev_of(entry.entry_id))
    for image in registry.images.values():
        image["created"] = 1.0
    await registry._save()
    (registry.dir / f"{lost['id']}.png").unlink()
    loaded = pl.Plans(hass)
    await loaded.async_load()
    got = loaded.floors_of(entry.entry_id)
    assert [f["name"] for f in got] == ["EG", "OG"] and (registry.dir / f"{kept['id']}.png").exists()
    assert got[0]["image"] is None and got[0]["h"] == height and got[0]["marks"] == [{"e": FRONT_DOOR, "x": 10, "y": height}]
    # Speichern aus dem Panel und Backup nehmen dieselbe Höhe an
    await loaded.async_save(entry.entry_id, [{**got[0], "name": "Parterre"}, got[1]], loaded.rev_of(entry.entry_id))
    assert loaded.floors_of(entry.entry_id)[0]["h"] == height
    checked = pl.valid_backup_plans(json.loads(json.dumps(await loaded.async_export(entry.entry_id))))
    assert checked is not None and checked["floors"] == loaded.floors_of(entry.entry_id)
    assert pl.valid_snapshot({"floors": loaded.floors_of(entry.entry_id)}) is not None


@pytest.mark.parametrize("height", [15, 64001, 0, -5, True, "750", 750.5])
def test_a_floor_without_an_image_never_has_a_height_no_image_can_give(height) -> None:
    with pytest.raises(pl.PlanError):
        pl.validate_floors([floor(h=height)], {})


async def test_an_unreadable_stored_plan_keeps_its_images_until_it_is_replaced(hass: HomeAssistant, hass_ws_client) -> None:
    """
    Review LOG-19: ein einziges beschädigtes Stockwerk macht den gespeicherten Plan unlesbar. Er bleibt dann leer, aber nichts von ihm geht verloren:
    das Aufräumen löscht keines seiner Bilder, auch nicht nach weiterem Speichern und einem Neustart. Erst ein neuer Plan ersetzt ihn.
    """
    entry = await setup_alarm(hass)
    ws = await hass_ws_client(hass)
    registry = hass.data[DATA_PLANS]
    kept, unused = await registry.async_add_image(png(900, 700)), await registry.async_add_image(png(800, 700))
    floors = [floor(), floor("fl_000000000002", name="OG", short="OG", image=kept["id"], marks=[{"e": SENSOR, "x": 5, "y": 5}])]
    await registry.async_save(entry.entry_id, floors, 0)
    for image in registry.images.values():
        image["created"] = 1.0
    registry.systems[entry.entry_id]["floors"][0]["h"] = "kaputt"
    broken = copy.deepcopy(registry.floors_of(entry.entry_id))
    await registry._save()
    file, waste = registry.dir / f"{kept['id']}.png", registry.dir / f"{unused['id']}.png"
    for _start in range(2):
        registry = pl.Plans(hass)
        await registry.async_load()
        assert registry.floors_of(entry.entry_id) == [] and file.exists() and not waste.exists()
        # Weiteres Speichern (ein Bild wird hochgeladen, ein Bereich ändert sich) schreibt nie einen leeren Plan über den unlesbaren
        await registry.async_add_image(png(300, 300))
        assert file.exists() and (await registry._store.async_load())["systems"][entry.entry_id]["floors"] == broken
    # Seine Bilder zählen nicht als noch nicht gespeicherte Uploads
    assert [key for key in registry.images if key not in registry.referenced()] and kept["id"] in registry.referenced()
    # Ein neuer Plan ersetzt ihn, erst dann gehen seine Bilder
    hass.data[DATA_PLANS] = registry
    assert (await _save(ws, [floor("fl_000000000009", name="Neu")], _rev(registry)))["success"]
    assert not file.exists() and kept["id"] not in registry.images
    assert (await registry._store.async_load())["systems"][entry.entry_id]["floors"][0]["name"] == "Neu"


@pytest.mark.parametrize("how", ["reset", "forget"])
async def test_an_unreadable_stored_plan_goes_with_reset_and_removal(hass: HomeAssistant, how: str) -> None:
    entry = await setup_alarm(hass)
    registry = hass.data[DATA_PLANS]
    image = await registry.async_add_image(png(900, 700))
    await registry.async_save(entry.entry_id, [floor(image=image["id"])], 0)
    registry.systems[entry.entry_id]["floors"][0]["name"] = 5
    await registry._save()
    registry = pl.Plans(hass)
    await registry.async_load()
    assert registry.floors_of(entry.entry_id) == [] and image["id"] in registry.images
    await (registry.async_reset(entry.entry_id) if how == "reset" else registry.async_forget(entry.entry_id))
    assert image["id"] not in registry.images and not (registry.dir / f"{image['id']}.png").exists()
    stored = (await registry._store.async_load())["systems"]
    assert stored == ({entry.entry_id: {"rev": 2, "floors": []}} if how == "reset" else {})


@pytest.mark.parametrize("damage", ["Eintrag der Anlage", "ganze Ablage"])
async def test_a_store_damaged_beyond_the_floors_never_costs_an_image(hass: HomeAssistant, damage: str) -> None:
    entry = await setup_alarm(hass)
    registry = hass.data[DATA_PLANS]
    image = await registry.async_add_image(png(900, 700))
    registry.images[image["id"]]["created"] = 1.0
    file = registry.dir / f"{image['id']}.png"
    os.utime(file, (1.0, 1.0))
    # Eine Ablage, die sich gar nicht lesen lässt, legt Home Assistant beiseite und meldet, es gebe keine
    await registry._store.async_save(None if damage == "ganze Ablage" else {"layout": pl.PLAN_LAYOUT, "systems": {entry.entry_id: [floor(image=image["id"])]}, "images": registry.images})
    for _start in range(2):
        registry = pl.Plans(hass)
        await registry.async_load()
        assert registry.floors_of(entry.entry_id) == [] and file.exists()


async def test_an_unreadable_shared_plan_of_an_older_version_keeps_its_images(hass: HomeAssistant) -> None:
    """Dieselbe Zusage bei der Umstellung einer Ablage bis 1.136.0 (ein Plan für alle Anlagen)."""
    entry = await setup_alarm(hass)
    registry = hass.data[DATA_PLANS]
    image = await registry.async_add_image(png(900, 700))
    registry.images[image["id"]]["created"] = 1.0
    await registry._store.async_save({"rev": 4, "floors": [floor(image=image["id"]), {"id": "kaputt"}], "images": registry.images})
    for _start in range(2):
        registry = pl.Plans(hass)
        await registry.async_load()
        assert registry.floors_of(entry.entry_id) == [] and (registry.dir / f"{image['id']}.png").exists()


async def test_a_missing_image_file_never_stops_a_backup(hass: HomeAssistant, hass_client, hass_ws_client, caplog) -> None:
    """
    Fehlt die Datei eines Planbilds (von Hand gelöscht, Review 2026-12-14, FILES-3), entsteht das Backup trotzdem: das Stockwerk ohne Bild, ohne
    Lage und Zuschnitt des Bildes, wie beim Laden einer Ablage ohne Bilddatei. Das Backup bleibt gültig und lässt sich zurückholen.
    """
    await setup_alarm(hass)
    _client, ws, image = await _with_plan(hass, hass_client, hass_ws_client)
    registry = hass.data[DATA_PLANS]
    floors = [dict(f) for f in _floors(registry)]
    floors[0] = {**floors[0], "tf": {"x": 40, "y": -10, "s": 1100, "r": 25}, "crop": [100, 100, 900, 400]}
    assert (await _save(ws, floors, _rev(registry)))["success"]
    (registry.dir / f"{image['id']}.png").unlink()
    created = await backup.async_create_backup(hass, "1", "ohne Bild")
    assert created is not None
    data = json.loads(json.dumps(await backup.async_export(hass, "1")))
    exported = data["systems"][0]["plan"]
    assert exported["images"] == []
    first = exported["floors"][0]
    assert first["image"] is None and "tf" not in first and "crop" not in first
    assert first["marks"] == floors[0]["marks"] and [r["name"] for r in first["rooms"]] == ["Wohnzimmer"]
    assert image["id"] in caplog.text and "missing" in caplog.text
    backup.validate(data, hass)  # wirft nicht: das Backup lässt sich zurückholen


@pytest.mark.parametrize("where", ["systems", "settings"])
async def test_a_stored_backup_without_an_image_file_comes_back_without_that_image(hass: HomeAssistant, hass_client, hass_ws_client, hass_storage, caplog, where: str) -> None:
    """
    Review LOG-29: fehlt die gemeinsame Datei eines Planbilds, war bis 2.39.1 das ganze abgelegte Backup unerreichbar. Jetzt kommt alles zurück ausser
    dem Bild: das Stockwerk steht ohne Bild, Lage und Zuschnitt da (wie im Backup einer Anlage ohne Bilddatei), Sensoren und Räume bleiben.
    `settings`: der gemeinsame Plan der Backups von 1.112.0 bis 1.136.0.
    """
    entry = await setup_alarm(hass)
    client, ws, lost = await _with_plan(hass, hass_client, hass_ws_client)
    registry = hass.data[DATA_PLANS]
    kept = (await (await upload(client, png(900, 700, pad=30))).json())["image"]
    floors = [
        {**floor(image=lost["id"], marks=[{"e": SENSOR, "x": 100, "y": 200}], rooms=[room(sensors=[SENSOR])]), "tf": {"x": 40, "y": -10, "s": 1100, "r": 25}, "crop": [100, 100, 900, 400]},
        floor("fl_000000000002", name="Obergeschoss", short="OG", image=kept["id"]),
    ]
    assert (await _save(ws, floors, _rev(registry)))["success"]
    made = await backup.async_create_backup(hass, "1", "mit Bild")
    stored = hass_storage[f"alarmageddon.backup.{made['id']}"]["data"]["data"]
    if where == "settings":
        stored["settings"]["plans"] = stored["systems"][0].pop("plan")
    before = json.dumps(stored)
    plan = stored["settings"]["plans"] if where == "settings" else stored["systems"][0]["plan"]
    digest = next(i["sha256"] for i in plan["images"] if i["id"] == lost["id"])
    del hass_storage[f"alarmageddon.backup_blob.{digest}"]
    assert (await _save(ws, [floor("fl_000000000009", name="Anderes")], _rev(registry)))["success"]
    await ws.send_json_auto_id({"type": "alarmageddon/restore_backup", "backup_id": made["id"], "dry_run": True})
    preview = await ws.receive_json()
    assert preview["success"] and preview["result"]["plans"] == {"floors": 2, "marks": 1, "rooms": 1}
    await ws.send_json_auto_id({"type": "alarmageddon/restore_backup", "backup_id": made["id"], "mapping": [{"index": 0, "target": entry.entry_id}]})
    assert (await ws.receive_json())["success"]
    first, second = _floors(registry)
    assert first["image"] is None and "tf" not in first and "crop" not in first and first["h"] == 500
    assert [r["name"] for r in first["rooms"]] == ["Wohnzimmer"] and second["image"] == kept["id"] and (registry.dir / f"{kept['id']}.png").exists()
    if where == "systems":
        assert first["marks"] == [{"e": SENSOR, "x": 100, "y": 200}]
    assert "image" in caplog.text and lost["id"] in caplog.text and json.dumps(stored) == before, "das abgelegte Backup selbst bleibt, wie es ist"


@pytest.mark.parametrize("damage", ["Bild nirgends genannt", "Bild ohne Prüfsumme", "Bild beschädigt", "Stockwerk"])
async def test_a_stored_backup_with_a_plan_damaged_otherwise_stays_refused(hass: HomeAssistant, hass_client, hass_ws_client, hass_storage, damage: str) -> None:
    await setup_alarm(hass)
    _client, ws, _image = await _with_plan(hass, hass_client, hass_ws_client)
    made = await backup.async_create_backup(hass, "1", "mit Bild")
    plan = hass_storage[f"alarmageddon.backup.{made['id']}"]["data"]["data"]["systems"][0]["plan"]
    if damage == "Bild nirgends genannt":
        plan["images"] = []
    elif damage == "Bild ohne Prüfsumme":
        plan["images"][0]["sha256"] = "x"
    elif damage == "Bild beschädigt":
        hass_storage[f"alarmageddon.backup_blob.{plan['images'][0]['sha256']}"]["data"]["data"] = base64.b64encode(b"kein Bild").decode()
    else:
        plan["floors"][0]["name"] = 5
    await ws.send_json_auto_id({"type": "alarmageddon/restore_backup", "backup_id": made["id"], "dry_run": True})
    answer = await ws.receive_json()
    assert not answer["success"] and answer["error"]["code"] == "invalid_backup"


async def test_a_backup_carries_the_position_of_the_room_name(hass: HomeAssistant, hass_client, hass_ws_client) -> None:
    """Lage des Raumnamens (1.114.0): gehört zum Plan, also ins Backup und von dort zurück."""
    await setup_alarm(hass)
    client, ws, image = await _with_plan(hass, hass_client, hass_ws_client)
    registry = hass.data[DATA_PLANS]
    floors = [dict(f) for f in _floors(registry)]
    floors[0] = {**floors[0], "size": "l", "rooms": [{**floors[0]["rooms"][0], "label": "bottom", "size": "xl"}]}
    assert (await _save(ws, floors, _rev(registry)))["success"]
    data = json.loads(json.dumps(await backup.async_export(hass, "1.114.0")))
    assert data["systems"][0]["plan"]["floors"][0]["rooms"][0]["label"] == "bottom"
    checked = backup.validate(data, hass)
    assert (await _save(ws, [floor("fl_000000000009", name="Anderes")], _rev(registry)))["success"]
    await backup.async_restore(hass, checked)
    assert _floors(registry)[0]["rooms"][0]["label"] == "bottom"
    assert data["systems"][0]["plan"]["floors"][0]["rooms"][0]["size"] == "xl" and _floors(registry)[0]["rooms"][0]["size"] == "xl"
    assert data["systems"][0]["plan"]["floors"][0]["size"] == "l" and _floors(registry)[0]["size"] == "l"


async def test_a_backup_carries_the_image_position(hass: HomeAssistant, hass_client, hass_ws_client) -> None:
    """Lage des Planbilds (1.115.0): gehört zum Plan, also ins Backup und von dort zurück."""
    await setup_alarm(hass)
    client, ws, image = await _with_plan(hass, hass_client, hass_ws_client)
    registry = hass.data[DATA_PLANS]
    floors = [dict(f) for f in _floors(registry)]
    floors[0] = {**floors[0], "tf": {"x": 40, "y": -10, "s": 1100, "r": 25}}
    assert (await _save(ws, floors, _rev(registry)))["success"]
    data = json.loads(json.dumps(await backup.async_export(hass, "1.115.0")))
    assert data["systems"][0]["plan"]["floors"][0]["tf"] == {"x": 40, "y": -10, "s": 1100, "r": 25}
    checked = backup.validate(data, hass)
    assert (await _save(ws, [floor("fl_000000000009", name="Anderes")], _rev(registry)))["success"]
    await backup.async_restore(hass, checked)
    assert _floors(registry)[0]["tf"] == {"x": 40, "y": -10, "s": 1100, "r": 25}


async def test_a_backup_without_a_plan_has_no_key_and_leaves_a_plan_as_it_is(hass: HomeAssistant, hass_ws_client) -> None:
    await setup_alarm(hass)
    data = await backup.async_export(hass, "1.112.0")
    assert "plans" not in data["settings"]
    ws = await hass_ws_client(hass)
    assert (await _save(ws, [floor()], 0))["success"]
    checked = backup.validate(data, hass)
    assert checked["plans"] is None and backup.plan(hass, checked)["plans"] is None
    await backup.async_restore(hass, checked)
    assert _floors(hass.data[DATA_PLANS])[0]["name"] == "Erdgeschoss"


async def test_the_plan_of_a_system_comes_back_with_it_even_without_the_settings_switch(hass: HomeAssistant, hass_client, hass_ws_client) -> None:
    """Seit 1.137.0 gehört der Plan zur Anlage, nicht mehr zu den gemeinsamen Einstellungen."""
    await setup_alarm(hass)
    _client, ws, _image = await _with_plan(hass, hass_client, hass_ws_client)
    registry = hass.data[DATA_PLANS]
    checked = backup.validate(json.loads(json.dumps(await backup.async_export(hass, "1.137.0"))), hass)
    assert (await _save(ws, [floor("fl_000000000009", name="Anderes")], _rev(registry)))["success"]
    await backup.async_restore(hass, checked, restore_settings=False)
    assert [f["name"] for f in _floors(registry)] == ["Erdgeschoss", "Obergeschoss"]


@pytest.mark.parametrize(
    "damage",
    [
        lambda p: p["images"][0].update(data="***"),
        lambda p: p["images"][0].update(data=base64.b64encode(b"<svg xmlns='http://www.w3.org/2000/svg'/>").decode()),
        lambda p: p["images"][0].update(data=base64.b64encode(png(3, 3)).decode()),
        lambda p: p["images"][0].update(id="../x"),
        lambda p: p["images"].append(dict(p["images"][0])),  # doppelte Kennung
        lambda p: p["floors"][0].update(image="plan_000000000009"),
        lambda p: p["floors"][0].update(name=""),
        lambda p: p.update(images="x"),
        lambda p: p["floors"][1].update(id=p["floors"][0]["id"]),
        lambda p: p["floors"][0]["rooms"][0].update(label="middle"),  # Lage des Raumnamens (1.114.0)
        lambda p: p["floors"][0].update(tf={"s": 9999}),  # Lage des Planbilds (1.115.0)
    ],
    ids=["Base64", "SVG", "zu klein", "Pfad", "doppelt", "Bild fehlt", "Name", "Form", "Kennung doppelt", "Lage des Raumnamens", "Lage des Planbilds"],
)
async def test_a_damaged_plan_in_a_backup_refuses_the_whole_backup(hass: HomeAssistant, hass_client, hass_ws_client, damage) -> None:
    await setup_alarm(hass)
    await _with_plan(hass, hass_client, hass_ws_client)
    data = json.loads(json.dumps(await backup.async_export(hass, "1.112.0")))
    damage(data["systems"][0]["plan"])
    with pytest.raises(vol.Invalid) as err:
        backup.validate(data, hass)
    assert str(err.value) == "invalid_backup"


async def test_a_plan_with_an_unreadable_image_changes_nothing_when_restored(hass: HomeAssistant, hass_client, hass_ws_client) -> None:
    await setup_alarm(hass)
    _client, ws, _image = await _with_plan(hass, hass_client, hass_ws_client)
    registry = hass.data[DATA_PLANS]
    with pytest.raises(pl.PlanError):
        await registry.async_import(_eid(), {"floors": [floor(image="plan_000000000001")], "images": [{"id": "plan_000000000001", "data": base64.b64encode(b"nur Text").decode()}]})
    assert [f["name"] for f in _floors(registry)] == ["Erdgeschoss", "Obergeschoss"] and _rev(registry) == 1


async def test_the_backups_in_the_integration_keep_each_plan_image_once(hass: HomeAssistant, hass_client, hass_ws_client, hass_storage) -> None:
    await setup_alarm(hass)
    _client, _ws, image = await _with_plan(hass, hass_client, hass_ws_client)
    first = await backup.async_create_backup(hass, "1.112.0", "eins")
    second = await backup.async_create_backup(hass, "1.112.0", "zwei")
    files = [hass_storage[f"alarmageddon.backup.{b['id']}"]["data"] for b in (first, second)]
    assert len([k for k in hass_storage if k.startswith("alarmageddon.backup_blob.")]) == 1 and all("data" not in i for b in files for i in b["data"]["systems"][0]["plan"]["images"])
    assert BACKUPS_STORE_KEY not in hass_storage
    got = await backup.async_get_backup(hass, first["id"])
    assert [i["id"] for i in got["systems"][0]["plan"]["images"]] == [image["id"]] and got["systems"][0]["plan"]["images"][0]["data"]
    await backup.async_delete_backup(hass, first["id"])
    assert len([k for k in hass_storage if k.startswith("alarmageddon.backup_blob.")]) == 1
    await backup.async_delete_backup(hass, second["id"])
    assert [k for k in hass_storage if k.startswith("alarmageddon.backup_blob.")] == []
    restored = backup.validate(json.loads(json.dumps(got)), hass)
    assert restored["systems"][0]["plan"]["floors"][0]["image"] == image["id"]


async def test_sounds_and_plan_images_share_the_blob_store_without_mixing(hass: HomeAssistant, hass_client, hass_ws_client, hass_storage) -> None:
    from .test_custom_sounds import make_wav, upload as upload_sound

    await setup_alarm(hass)
    client, _ws, _image = await _with_plan(hass, hass_client, hass_ws_client)
    sound = (await (await upload_sound(client, "Haus", make_wav(1.0))).json())["sound"]
    item = await backup.async_create_backup(hass, "1.112.0", "beides")
    assert len([k for k in hass_storage if k.startswith("alarmageddon.backup_blob.")]) == 2
    got = await backup.async_get_backup(hass, item["id"])
    assert got["settings"]["custom_sounds"][0]["id"] == sound["id"] and got["settings"]["custom_sounds"][0]["wav"][:6] == base64.b64encode(make_wav(1.0)).decode()[:6]
    assert got["systems"][0]["plan"]["images"][0]["data"][:6] == base64.b64encode(png(2000, 1000, pad=50)).decode()[:6]


# ----- Zurücksetzen, Löschen, Diagnose -----


@pytest.mark.parametrize("shared", [False, True], ids=["nur die Anlage", "mit gemeinsamen Daten"])
async def test_resetting_a_system_deletes_its_plan_with_its_images(hass: HomeAssistant, hass_client, hass_ws_client, shared: bool) -> None:
    """Seit 1.137.0 gehört der Plan zur Anlage: Zurücksetzen nimmt ihn mit, mit oder ohne "Gemeinsame Daten zurücksetzen"."""
    entry = await setup_alarm(hass)
    _client, ws, _image = await _with_plan(hass, hass_client, hass_ws_client)
    registry = hass.data[DATA_PLANS]
    rev = _rev(registry)
    await ws.send_json_auto_id({"type": f"{DOMAIN}/reset_system", "entry_id": entry.entry_id, "clear_shared": shared})
    assert (await ws.receive_json())["success"]
    assert _floors(registry) == [] and registry.images == {} and not list(registry.dir.iterdir())
    assert _rev(registry) > rev, "ein offener Entwurf auf einem anderen Gerät läuft in den Konflikt"
    stored = await Store(hass, 1, PLANS_STORE_KEY).async_load()
    assert stored["systems"][entry.entry_id]["floors"] == [] and stored["images"] == {}


async def test_removing_a_system_removes_its_plan_and_the_images_only_it_used(hass: HomeAssistant, hass_client, hass_ws_client) -> None:
    entry = await setup_alarm(hass)
    _client, _ws, image = await _with_plan(hass, hass_client, hass_ws_client)
    registry = hass.data[DATA_PLANS]
    assert await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done()
    assert registry.systems == {} and registry.images == {} and not (registry.dir / f"{image['id']}.png").exists()
    assert (await Store(hass, 1, PLANS_STORE_KEY).async_load())["systems"] == {}


async def test_the_diagnostics_hold_only_numbers_of_the_plan(hass: HomeAssistant, hass_client, hass_ws_client) -> None:
    entry = await setup_alarm(hass)
    await _with_plan(hass, hass_client, hass_ws_client)
    result = await async_get_config_entry_diagnostics(hass, hass.config_entries.async_get_entry(entry.entry_id))
    assert result["plans"] == {"floors": 2, "marks": 1, "rooms": 1}
    text = json.dumps(result, default=str)
    for secret in ("Erdgeschoss", "Obergeschoss", "Wohnzimmer", "iVBOR", "alarmageddon_plans"):
        assert secret not in text
    # Keine Kennung eines Bildes ("plan_" + 12 Zeichen); die Option "plan_card" der Anlage (1.151.0, ja/nein) ist keine
    registry = hass.data[DATA_PLANS]
    assert registry.images and not any(image_id in text for image_id in registry.images) and not re.search(r"plan_[0-9a-f]{12}", text)
    assert SENSOR not in json.dumps(result["plans"]), "der Sensor steht legitim in den Zonen, nie im Plan der Diagnose"


def test_the_stored_form_of_a_floor_does_not_depend_on_the_order_of_the_keys() -> None:
    mixed = {"rooms": [], "marks": [], "h": 700, "image": None, "short": "EG", "name": "Erdgeschoss", "id": "fl_000000000001"}
    assert list(pl.validate_floors([mixed], {})[0]) == ["id", "name", "short", "image", "h", "marks", "rooms"]
    assert pl.validate_floors([copy.deepcopy(mixed)], {}) == pl.validate_floors([mixed], {})


# ----- Umrechnung der Pläne bis 1.117.0 (1.117.1) -----
# Bis 1.116.0 galt `tf` nur für das Bild, seit 1.117.0 für den ganzen Inhalt. 1.117.0 rechnete vorhandene Pläne nicht um: mit einem ausgerichteten
# Bild standen Räume und Sensoren nach dem Update verschoben da (Meldung des Nutzers 2026-12-02).


def _shown(tf: dict, height: int, x: float, y: float) -> tuple[float, float]:
    """Wo ein Punkt der Daten auf der Fläche steht (wie `PlanUi.tfMap(...).fwd` im Panel)."""
    import math

    k, a = tf["s"] / 1000, math.radians(tf["r"] / 10)
    dx, dy = (x - 500) * k, (y - height / 2) * k
    return 500 + dx * math.cos(a) - dy * math.sin(a) + tf["x"], height / 2 + dx * math.sin(a) + dy * math.cos(a) + tf["y"]


OLD_TF = {"x": 60, "y": -25, "s": 800, "r": 150}
OLD_PTS = [[380, 190], [600, 190], [600, 320], [380, 320]]
OLD_MARK = {"e": SENSOR, "x": 420, "y": 260}


def _old_floor(image: str = "plan_000000000001", **kw) -> dict:
    return floor(image=image, tf=OLD_TF, marks=[dict(OLD_MARK)], rooms=[room(pts=[list(p) for p in OLD_PTS])], **kw)


def test_converting_an_old_plan_keeps_every_room_and_sensor_where_it_was_shown() -> None:
    old = pl.validate_floors([_old_floor()], IMG)
    new = pl.content_onto_image(old, IMG)
    height = new[0]["h"]
    assert new[0]["tf"] == OLD_TF and new[0]["rooms"][0]["pts"] != OLD_PTS
    for (ox, oy), (nx, ny) in zip(OLD_PTS, new[0]["rooms"][0]["pts"]):
        sx, sy = _shown(OLD_TF, height, nx, ny)
        assert abs(sx - ox) <= 1 and abs(sy - oy) <= 1, "der Raum steht auf der Fläche, wo er vor dem Update stand (ganze Zahlen: höchstens 1 Einheit)"
    sx, sy = _shown(OLD_TF, height, new[0]["marks"][0]["x"], new[0]["marks"][0]["y"])
    assert abs(sx - OLD_MARK["x"]) <= 1 and abs(sy - OLD_MARK["y"]) <= 1
    assert pl.validate_floors(new, IMG) == new, "das Ergebnis ist ein gültiger Plan"


def test_converting_leaves_floors_without_an_image_position_untouched() -> None:
    plain = pl.validate_floors([floor(marks=[dict(OLD_MARK)], rooms=[room()]), floor("fl_000000000002", name="OG", short="OG", image="plan_000000000001")], IMG)
    assert pl.content_onto_image(plain, IMG) == plain


def test_a_floor_that_cannot_be_converted_stays_as_it_is_and_the_others_are_converted(caplog: pytest.LogCaptureFixture) -> None:
    """Ein Raum am Rand fiele bei der Umrechnung zu einer Linie zusammen: dieses Stockwerk bleibt, nie geht ein Plan verloren."""
    tf = {"x": 0, "y": 0, "s": 5000, "r": 0}  # Bild fünffach vergrössert: alles ausserhalb der Mitte läge weit ausserhalb des Bildes
    far = floor(image="plan_000000000001", tf={"x": 2000, "y": 0, "s": 1000, "r": 0}, rooms=[room(pts=[[10, 10], [200, 10], [200, 200], [10, 200]])])
    fine = floor("fl_000000000002", name="OG", short="OG", image="plan_000000000001", tf=tf, rooms=[room("rm_000000000002", pts=[[400, 200], [600, 200], [600, 300], [400, 300]])])
    old = pl.validate_floors([far, fine], IMG)
    new = pl.content_onto_image(old, IMG)
    assert new[0] == old[0] and "could not be converted" in caplog.text
    assert new[1]["rooms"][0]["pts"] == [[480, 240], [520, 240], [520, 260], [480, 260]]


async def test_loading_an_old_store_converts_once_writes_the_mark_and_counts_the_revision(hass: HomeAssistant, hass_client, hass_ws_client, hass_storage) -> None:
    await setup_alarm(hass)
    client, ws = await hass_client(), await hass_ws_client(hass)
    registry = hass.data[DATA_PLANS]
    image = (await (await upload(client, png(2000, 1000))).json())["image"]
    assert (await _save(ws, [floor(image=image["id"])], 0))["success"]
    await hass.async_block_till_done()
    stored = hass_storage[PLANS_STORE_KEY]["data"]
    assert stored["layout"] == pl.PLAN_LAYOUT, "jede neue Ablage trägt den Vermerk"
    # Ablage wie bis 1.117.0: ohne Vermerk, Koordinaten der Fläche
    old = pl.validate_floors([_old_floor(image["id"])], registry.images)
    hass_storage[PLANS_STORE_KEY]["data"] = {"rev": 7, "floors": old, "images": stored["images"]}  # Ablage bis 1.117.0 (noch ein Plan für alle)
    await registry.async_load()
    converted = _floors(registry)
    assert converted == pl.content_onto_image(old, registry.images) and converted != old
    assert _rev(registry) == 8, "ein offener Entwurf mit den alten Koordinaten läuft in den Konflikt"
    await hass.async_block_till_done()
    assert hass_storage[PLANS_STORE_KEY]["data"]["layout"] == pl.PLAN_LAYOUT and hass_storage[PLANS_STORE_KEY]["data"]["systems"][_eid()]["floors"] == converted
    await registry.async_load()
    assert _floors(registry) == converted and _rev(registry) == 8, "nie ein zweites Mal"


async def test_loading_an_old_store_without_an_image_position_changes_nothing_but_the_mark(hass: HomeAssistant, hass_ws_client, hass_storage) -> None:
    await setup_alarm(hass)
    registry = hass.data[DATA_PLANS]
    plain = pl.validate_floors([floor(marks=[dict(OLD_MARK)], rooms=[room()])], {})
    hass_storage[PLANS_STORE_KEY] = {"version": 1, "key": PLANS_STORE_KEY, "data": {"rev": 3, "floors": plain, "images": {}}}
    await registry.async_load()
    await hass.async_block_till_done()
    # Die Umstellung auf einen Plan je Anlage (1.137.0) zählt die Revision weiter, die Koordinaten bleiben
    assert _floors(registry) == plain and _rev(registry) == 4 and hass_storage[PLANS_STORE_KEY]["data"]["layout"] == pl.PLAN_LAYOUT


async def test_a_backup_from_before_the_change_is_converted_and_a_new_one_is_not(hass: HomeAssistant, hass_client, hass_ws_client) -> None:
    await setup_alarm(hass)
    client, ws, image = await _with_plan(hass, hass_client, hass_ws_client)
    registry = hass.data[DATA_PLANS]
    current = pl.validate_floors([_old_floor(image["id"])], registry.images)
    assert (await _save(ws, current, _rev(registry)))["success"]
    data = json.loads(json.dumps(await backup.async_export(hass, "1.117.1")))
    assert data["systems"][0]["plan"]["layout"] == pl.PLAN_LAYOUT
    # Neues Backup: die Koordinaten liegen schon auf dem Bild, nichts wird umgerechnet
    assert (await _save(ws, [floor("fl_000000000009", name="Anderes")], _rev(registry)))["success"]
    await backup.async_restore(hass, backup.validate(json.loads(json.dumps(data)), hass))
    assert _floors(registry) == current
    # Dasselbe Backup ohne Vermerk (bis 1.117.0): Koordinaten der Fläche, einmal umgerechnet, auch beim zweiten Prüfen nicht doppelt
    del data["systems"][0]["plan"]["layout"]
    checked = backup.validate(json.loads(json.dumps(data)), hass)
    await backup.async_restore(hass, checked)
    assert _floors(registry) == pl.content_onto_image(current, registry.images) and _floors(registry) != current


# ----- Bereiche von Home Assistant und Zonen (1.119.0, Wunsch des Nutzers 2026-12-03) -----


def area_room(rid: str = "rm_00000000000a", name: str = "Wohnen", area: str = "wohnzimmer", **kw) -> dict:
    return {**room(rid, name, **kw), "area": area}


def test_a_shape_with_an_area_keeps_it_and_a_zone_has_none() -> None:
    got = pl.validate_floors([floor(rooms=[area_room(), room()])], {})
    assert got[0]["rooms"][0]["area"] == "wohnzimmer" and "area" not in got[0]["rooms"][1]
    assert pl.validate_floors(got, {}) == got, "die gespeicherte Form ist stabil"


@pytest.mark.parametrize("area", ["", "Wohnzimmer", "wohn zimmer", "a;color:red", "a" * 101, 5, True, ["wohnzimmer"], {"id": "x"}], ids=str)
def test_an_area_that_is_not_an_identifier_is_refused(area) -> None:
    """Nur die Kennung eines Bereichs, nie ein freier Text vom Browser."""
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(rooms=[{**room(), "area": area}])], {})
    assert err.value.code == "invalid_room"


def test_several_shapes_may_carry_the_same_area_but_two_zones_never_the_same_name() -> None:
    same = [area_room("rm_00000000000a", "Wohnen"), area_room("rm_00000000000b", "Wohnen"), room("rm_00000000000c", "Wohnen")]
    assert len(pl.validate_floors([floor(rooms=same)], {})[0]["rooms"]) == 3
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(rooms=[room("rm_00000000000c", "Sofa"), room("rm_00000000000d", "sofa")])], {})
    assert err.value.code == "name_taken"


def test_the_name_of_a_linked_shape_follows_the_area() -> None:
    floors = pl.validate_floors([floor(rooms=[area_room(name="Alt"), room()])], {})
    before = copy.deepcopy(floors)
    got = pl.sync_areas(floors, {"wohnzimmer": "  Wohnzimmer   gross "})
    assert got[0]["rooms"][0] == {**floors[0]["rooms"][0], "name": "Wohnzimmer gross"} and got[0]["rooms"][1] == floors[0]["rooms"][1]
    assert floors == before, "die übergebenen Stockwerke bleiben unverändert"
    assert pl.sync_areas(got, {"wohnzimmer": "Wohnzimmer gross"}) is got, "ohne Änderung dieselbe Liste"
    assert pl.validate_floors(got, {}) == got


def test_an_area_name_that_does_not_fit_is_shortened_and_an_empty_one_keeps_the_old() -> None:
    floors = pl.validate_floors([floor(rooms=[area_room(name="Alt")])], {})
    long = pl.sync_areas(floors, {"wohnzimmer": "W" * 80})[0]["rooms"][0]["name"]
    assert long == "W" * 40 and pl.validate_floors(pl.sync_areas(floors, {"wohnzimmer": "W" * 80}), {})
    assert pl.sync_areas(floors, {"wohnzimmer": "   "})[0]["rooms"][0]["name"] == "Alt"


def test_a_deleted_area_becomes_a_zone_with_its_last_name() -> None:
    """Der Bereich ist weg: die Verknüpfung fällt, Name, Form, Sensoren und Lage des Namens bleiben."""
    linked = {**area_room(name="Wohnzimmer", sensors=[SENSOR]), "label": "top", "size": "l"}
    floors = pl.validate_floors([floor(marks=[{"e": SENSOR, "x": 100, "y": 100}], rooms=[linked])], {})
    got = pl.sync_areas(floors, {})
    assert got[0]["rooms"][0] == {key: value for key, value in floors[0]["rooms"][0].items() if key != "area"}
    assert pl.validate_floors(got, {}) == got


def test_a_deleted_area_never_leaves_two_zones_with_the_same_name() -> None:
    """Zwei gleich benannte Zonen gälten beim nächsten Laden als ungültige Ablage: der ganze Plan wäre weg."""
    rooms = [room("rm_000000000001", "Wohnen"), area_room("rm_00000000000a", "Wohnen", "a"), area_room("rm_00000000000b", "Wohnen", "a"), room("rm_000000000002", "Wohnen 2")]
    got = pl.sync_areas(pl.validate_floors([floor(rooms=rooms)], {}), {})
    assert [item["name"] for item in got[0]["rooms"]] == ["Wohnen", "Wohnen 3", "Wohnen 4", "Wohnen 2"]
    assert pl.validate_floors(got, {}) == got
    full = pl.sync_areas(pl.validate_floors([floor(rooms=[room("rm_000000000001", "W" * 40), area_room("rm_00000000000a", "W" * 40, "a")])], {}), {})
    assert full[0]["rooms"][1]["name"] == "W" * 38 + " 2" and pl.validate_floors(full, {}) == full


async def test_saving_takes_the_name_from_home_assistant_and_an_unknown_area_becomes_a_zone(hass: HomeAssistant, hass_ws_client) -> None:
    from homeassistant.helpers import area_registry as ar

    await setup_alarm(hass)
    ws = await hass_ws_client(hass)
    area = ar.async_get(hass).async_create("Wohnzimmer")
    await hass.async_block_till_done()
    registry = hass.data[DATA_PLANS]
    rooms = [area_room("rm_00000000000a", "Vom Browser", area.id), area_room("rm_00000000000b", "Gibt es nicht", "nirgends")]
    result = await _save(ws, [floor(rooms=rooms)], _rev(registry))
    assert result["success"]
    saved = _mine(result["result"]["plans"])["floors"][0]["rooms"]
    assert saved[0]["name"] == "Wohnzimmer" and saved[0]["area"] == area.id
    assert saved[1]["name"] == "Gibt es nicht" and "area" not in saved[1]
    assert {"id": area.id, "name": "Wohnzimmer"} in result["result"]["plans"]["areas"]


async def test_renaming_and_deleting_an_area_updates_the_plan(hass: HomeAssistant, hass_ws_client, hass_storage) -> None:
    from homeassistant.helpers import area_registry as ar

    await setup_alarm(hass)
    ws = await hass_ws_client(hass)
    areas = ar.async_get(hass)
    area = areas.async_create("Wohnzimmer")
    await hass.async_block_till_done()
    registry = hass.data[DATA_PLANS]
    assert (await _save(ws, [floor(rooms=[area_room("rm_00000000000a", "x", area.id, sensors=[SENSOR]), room()], marks=[{"e": SENSOR, "x": 100, "y": 100}])], _rev(registry)))["success"]
    rev = _rev(registry)
    # Ein anderer Bereich ändert nichts am Plan (keine neue Revision: ein offener Entwurf bliebe sonst grundlos hängen)
    areas.async_create("Keller")
    await hass.async_block_till_done()
    assert _rev(registry) == rev
    areas.async_update(area.id, name="Stube")
    await hass.async_block_till_done()
    assert _floors(registry)[0]["rooms"][0]["name"] == "Stube" and _floors(registry)[0]["rooms"][0]["area"] == area.id and _rev(registry) == rev + 1
    assert hass_storage[PLANS_STORE_KEY]["data"]["systems"][_eid()]["floors"] == _floors(registry)
    areas.async_delete(area.id)
    await hass.async_block_till_done()
    gone = _floors(registry)[0]["rooms"][0]
    assert gone["name"] == "Stube" and "area" not in gone and gone["sensors"] == [SENSOR] and _rev(registry) == rev + 2
    assert hass_storage[PLANS_STORE_KEY]["data"]["systems"][_eid()]["floors"] == _floors(registry)
    # Ein Entwurf von vorher läuft in den Konflikt, statt die alte Verknüpfung zurückzuschreiben
    assert (await _save(ws, [floor()], rev))["error"]["code"] == "rev_conflict"


async def test_loading_drops_an_area_that_was_deleted_while_home_assistant_was_off(hass: HomeAssistant, hass_ws_client, hass_storage) -> None:
    await setup_alarm(hass)
    registry = hass.data[DATA_PLANS]
    stored = pl.validate_floors([floor(rooms=[area_room(name="Stube"), room("rm_000000000001", "Stube")])], {})
    hass_storage[PLANS_STORE_KEY] = {"version": 1, "key": PLANS_STORE_KEY, "data": {"layout": pl.PLAN_LAYOUT, "systems": {_eid(): {"rev": 4, "floors": stored}}, "images": {}}}
    await registry.async_load()
    await hass.async_block_till_done()
    assert [(item["name"], "area" in item) for item in _floors(registry)[0]["rooms"]] == [("Stube 2", False), ("Stube", False)] and _rev(registry) == 5
    await registry.async_load()
    assert _rev(registry) == 5, "nie ein zweites Mal"


async def test_a_failing_area_registry_never_breaks_the_plan(hass: HomeAssistant, hass_ws_client, monkeypatch) -> None:
    """Der Plan zeigt nur an: wirft die Liste der Bereiche, bleibt der Plan, wie er ist, und die Übersicht kommt weiter."""
    await setup_alarm(hass)
    ws = await hass_ws_client(hass)
    registry = hass.data[DATA_PLANS]
    assert (await _save(ws, [floor(rooms=[room()])], _rev(registry)))["success"]
    before = copy.deepcopy(_floors(registry))

    def boom() -> dict:
        raise RuntimeError("kaputt")

    monkeypatch.setattr(registry, "area_names", boom)
    registry.async_on_areas()
    await hass.async_block_till_done()
    assert _floors(registry) == before and registry.payload()["areas"] == []
    await ws.send_json_auto_id({"type": f"{DOMAIN}/data"})
    assert (await ws.receive_json())["success"]


async def test_a_backup_with_an_area_from_another_home_assistant_restores_zones(hass: HomeAssistant, hass_ws_client) -> None:
    from homeassistant.helpers import area_registry as ar

    await setup_alarm(hass)
    ws = await hass_ws_client(hass)
    areas = ar.async_get(hass)
    area = areas.async_create("Wohnzimmer")
    await hass.async_block_till_done()
    registry = hass.data[DATA_PLANS]
    assert (await _save(ws, [floor(rooms=[area_room("rm_00000000000a", "x", area.id)])], _rev(registry)))["success"]
    data = json.loads(json.dumps(await backup.async_export(hass, "1.119.0")))
    assert data["systems"][0]["plan"]["floors"][0]["rooms"][0]["area"] == area.id, "die Verknüpfung steht im Backup"
    # Hier gibt es den Bereich: die Verknüpfung bleibt
    await backup.async_restore(hass, backup.validate(json.loads(json.dumps(data)), hass))
    assert _floors(registry)[0]["rooms"][0]["area"] == area.id
    # Auf einem Home Assistant ohne diesen Bereich: eine Zone mit dem gespeicherten Namen
    areas.async_delete(area.id)
    await hass.async_block_till_done()
    await backup.async_restore(hass, backup.validate(json.loads(json.dumps(data)), hass))
    assert _floors(registry)[0]["rooms"][0]["name"] == "Wohnzimmer" and "area" not in _floors(registry)[0]["rooms"][0]


async def test_the_sensors_of_the_data_name_the_identifier_of_their_area(hass: HomeAssistant, hass_ws_client) -> None:
    """Für "Sensoren dieses Bereichs übernehmen": die Kennung des Bereichs je Sensor, nicht nur sein Name."""
    from homeassistant.helpers import area_registry as ar, entity_registry as er

    await setup_alarm(hass)
    ws = await hass_ws_client(hass)
    await ws.send_json_auto_id({"type": f"{DOMAIN}/data"})
    sensors = (await ws.receive_json())["result"]["sensors"]
    assert sensors and all("area_id" in item for item in sensors.values())
    entity_id = next(iter(sensors))
    area = ar.async_get(hass).async_create("Wohnzimmer")
    registry = er.async_get(hass)
    # Der Sensor des Tests ist nur ein Zustand: für einen Bereich braucht er einen Eintrag im Entitäts-Register unter derselben Kennung
    value = hass.states.get(entity_id).state
    hass.states.async_remove(entity_id)
    await hass.async_block_till_done()
    assert registry.async_get_or_create("binary_sensor", "test", "plan_area", suggested_object_id=entity_id.split(".", 1)[1]).entity_id == entity_id
    registry.async_update_entity(entity_id, area_id=area.id)
    hass.states.async_set(entity_id, value)
    await hass.async_block_till_done()
    await ws.send_json_auto_id({"type": f"{DOMAIN}/data"})
    assert (await ws.receive_json())["result"]["sensors"][entity_id]["area_id"] == area.id


# ----- Ansicht eines Stockwerks für alle Geräte (1.119.0, Wunsch des Nutzers 2026-12-03) -----


def test_the_view_of_a_floor_is_kept_and_the_default_is_never_stored() -> None:
    view = {"z": 1323, "x": -160, "y": 46}
    got = pl.validate_floors([floor(view=view)], {})
    assert got[0]["view"] == view and pl.validate_floors(got, {}) == got, "die gespeicherte Form ist stabil"
    assert "view" not in pl.validate_floors([floor(view={"z": 1000, "x": 0, "y": 0})], {})[0]
    assert "view" not in pl.validate_floors([floor()], {})[0], "ältere Pläne bleiben unverändert"


@pytest.mark.parametrize(
    "view",
    [{"z": 499, "x": 0, "y": 0}, {"z": 8001, "x": 0, "y": 0}, {"z": 1000, "x": 1001, "y": 0}, {"z": 1000, "x": 0, "y": -8001}, {"z": 1.5, "x": 0, "y": 0}, {"z": "1000", "x": 0, "y": 0},
     {"z": True, "x": 0, "y": 0}, {"z": 1000, "x": 0}, {"z": 1000, "x": 0, "y": 0, "css": "red"}, [1000, 0, 0], "gross", 5],
    ids=str,
)
def test_a_view_outside_the_limits_or_with_other_fields_is_refused(view) -> None:
    """Nur drei ganze Zahlen in festen Grenzen, nie ein freier Wert: er käme als Stil ins Panel jedes Geräts."""
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(view=view)], {})
    assert err.value.code == "invalid_plan"


async def test_the_view_is_saved_with_the_plan_and_is_part_of_the_backup(hass: HomeAssistant, hass_ws_client) -> None:
    await setup_alarm(hass)
    ws = await hass_ws_client(hass)
    registry = hass.data[DATA_PLANS]
    view = {"z": 2000, "x": -500, "y": -250}
    result = await _save(ws, [floor(view=view)], _rev(registry))
    assert result["success"] and _mine(result["result"]["plans"])["floors"][0]["view"] == view
    data = json.loads(json.dumps(await backup.async_export(hass, "1.119.0")))
    assert data["systems"][0]["plan"]["floors"][0]["view"] == view
    assert (await _save(ws, [floor()], _rev(registry)))["success"] and "view" not in _floors(registry)[0]
    await backup.async_restore(hass, backup.validate(json.loads(json.dumps(data)), hass))
    assert _floors(registry)[0]["view"] == view


# ----- 3D-Modell eines Stockwerks (2.2.0, Wunsch und Entscheide des Nutzers 2026-12-10, Mockup plan-3d-v1) -----


def test_the_3d_model_of_a_floor_is_kept_and_defaults_are_never_stored() -> None:
    model = {"on": True, "h": 270, "std": "2d", "cam": {"a": 45, "t": 30, "z": 1500}, "hide": [[620, 220], [10, 699]], "kinds": [[300, 610, "window"], [0, 0, "wall"]]}
    got = pl.validate_floors([floor(model=model)], {})
    assert got[0]["model"] == model and pl.validate_floors(got, {}) == got, "die gespeicherte Form ist stabil"
    plain = {"on": True, "h": 250, "std": "3d", "cam": dict(pl.MODEL_CAM_DEFAULT), "hide": [], "kinds": []}
    assert pl.validate_floors([floor(model=plain)], {})[0]["model"] == {"on": True}, "Standardwerte werden nie gespeichert"
    assert "model" not in pl.validate_floors([floor(model={"on": False})], {})[0], "ohne Modell und ohne Korrekturen fehlt das Feld"
    assert "model" not in pl.validate_floors([floor()], {})[0], "ältere Pläne bleiben unverändert"
    kept = pl.validate_floors([floor(model={"on": False, "hide": [[1, 2]]})], {})[0]["model"]
    assert kept == {"on": False, "hide": [[1, 2]]}, "ausgeschaltet bleiben die Korrekturen für das nächste Einschalten"


def test_the_corrections_of_2_3_are_kept_in_their_stored_form() -> None:
    """2.3.0: Zug ausblenden, Höhe je Stück und Zug, gezeichnete Wände (auch schräg), Verknüpfungen von Hand, "Auch dünne Linien"."""
    model = {
        "on": True, "hide": [[620, 220], [100, 640, 1]], "heights": [[690, 400, 100, 1], [300, 300, 30], [10, 10, 400]],
        "walls": [[740, 300, 740, 460, 8], [100, 100, 300, 260, 12, 120]], "links": [[SENSOR, 300, 300], ["lock.haustuer"], ["binary_sensor.terrasse", 960, 380]],
        "thin": True,
    }
    got = pl.validate_floors([floor(model=model)], {})
    assert got[0]["model"] == model and pl.validate_floors(got, {}) == got, "die gespeicherte Form ist stabil"
    plain = {"on": True, "heights": [], "walls": [], "links": [], "thin": False}
    assert pl.validate_floors([floor(model=plain)], {})[0]["model"] == {"on": True}, "leere Listen und 'thin' aus werden nie gespeichert"


@pytest.mark.parametrize(
    "model",
    [
        {"on": True, "hide": [[5, 5, 2]]}, {"on": True, "hide": [[5, 5, True]]}, {"on": True, "hide": [[5, 5, 1, 1]]},
        {"on": True, "heights": [[5, 5]]}, {"on": True, "heights": [[5, 5, 29]]}, {"on": True, "heights": [[5, 5, 401]]}, {"on": True, "heights": [[5, 5, 1.5]]},
        {"on": True, "heights": [[5, 5, 100, 2]]}, {"on": True, "heights": [[5, 900, 100]]}, {"on": True, "heights": [[5, 5, "100"]]},
        {"on": True, "walls": [[1, 1, 1, 1, 8]]}, {"on": True, "walls": [[1, 1, 9, 9, 1]]}, {"on": True, "walls": [[1, 1, 9, 9, 201]]}, {"on": True, "walls": [[1, 1, 9, 9]]},
        {"on": True, "walls": [[1, 1, 1001, 9, 8]]}, {"on": True, "walls": [[1, 1, 9, 901, 8]]}, {"on": True, "walls": [[1, 1, 9, 9, 8, 20]]}, {"on": True, "walls": [[1, 1, 9, 9, 8, 100, 1]]},
        {"on": True, "walls": [[1.5, 1, 9, 9, 8]]}, {"on": True, "walls": "1,1,9,9,8"},
        {"on": True, "links": [["switch.licht"]]}, {"on": True, "links": [["binary_sensor.<b>"]]}, {"on": True, "links": [[SENSOR, 5]]}, {"on": True, "links": [[SENSOR, 5, 901]]},
        {"on": True, "links": [[SENSOR], [SENSOR, 5, 5]]}, {"on": True, "links": [[5, 5, 5]]}, {"on": True, "links": [SENSOR]},
        {"on": True, "thin": "yes"}, {"on": True, "thin": 1}, {"on": True, "thin": None},
    ],
    ids=str,
)
def test_an_invalid_correction_of_2_3_is_refused(model) -> None:
    """Nur ganze Zahlen in Grenzen, Kennungen von Sensoren, nie ein freier Wert; eine Wand hat immer eine Länge, je Sensor eine Verknüpfung."""
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(model=model)], {})
    assert err.value.code == "invalid_plan"


def test_the_areas_of_2_5_are_kept_in_their_stored_form() -> None:
    """2.5.0: ein Bereich blendet aus ([x0, y0, x1, y1]) oder gibt eine Höhe ([..., cm]); ein Eintrag statt eines Punkts je Stück."""
    model = {"on": True, "areas": [[100, 200, 300, 400], [0, 0, 1000, 700, 60]]}
    got = pl.validate_floors([floor(model=model)], {})
    assert got[0]["model"] == model and pl.validate_floors(got, {}) == got
    assert pl.validate_floors([floor(model={"on": True, "areas": []})], {})[0]["model"] == {"on": True}


def test_the_crop_of_2_6_is_kept_in_its_stored_form() -> None:
    """2.6.0: der Zuschnitt [x0, y0, x1, y1]; der ganze Plan und "keiner" werden nie gespeichert."""
    got = pl.validate_floors([floor(model={"on": True, "crop": [100, 50, 900, 650]})], {})
    assert got[0]["model"] == {"on": True, "crop": [100, 50, 900, 650]} and pl.validate_floors(got, {}) == got
    h = got[0]["h"]
    assert pl.validate_floors([floor(model={"on": True, "crop": [0, 0, 1000, h]})], {})[0]["model"] == {"on": True}, "der ganze Plan ist kein Zuschnitt"
    assert pl.validate_floors([floor(model={"on": True, "crop": None})], {})[0]["model"] == {"on": True}


def test_the_shifted_camera_of_2_10_is_kept_and_checked() -> None:
    """2.10.0: der Blickpunkt darf neben der Mitte liegen (px, py); 0 wird nie gespeichert, ältere Blickwinkel bleiben, wie sie sind."""
    cam = {"a": 20, "t": 40, "z": 1500, "px": -120, "py": 80}
    got = pl.validate_floors([floor(model={"on": True, "cam": cam})], {})
    assert got[0]["model"]["cam"] == cam and pl.validate_floors(got, {}) == got
    assert pl.validate_floors([floor(model={"on": True, "cam": {"a": 20, "t": 40, "z": 1500, "px": 0, "py": 0}})], {})[0]["model"]["cam"] == {"a": 20, "t": 40, "z": 1500}
    assert pl.validate_floors([floor(model={"on": True, "cam": {"a": -30, "t": 50, "z": 1000, "px": 0}})], {})[0]["model"] == {"on": True}
    for bad in ({"px": 1001}, {"py": -1001}, {"px": 1.5}, {"px": "5"}, {"pz": 1}, {"px": True}):
        with pytest.raises(pl.PlanError):
            pl.validate_floors([floor(model={"on": True, "cam": {"a": 20, "t": 40, "z": 1500, **bad}})], {})
    with pytest.raises(pl.PlanError):
        pl.validate_floors([floor(model={"on": True, "cam": {"a": 20, "t": 40, "px": 5}})], {})
    source = (Path(pl.__file__).parent / "panel" / "plan3d.js").read_text(encoding="utf-8")
    assert int(re.search(r"export const CAM_PAN = (\d+);", source).group(1)) == pl.MODEL_CAM_PAN


def test_scale_openings_and_flips_of_2_9_are_kept_in_their_stored_form() -> None:
    """2.9.0: Massstab [x0, y0, x1, y1, cm], von Hand gesetzte Öffnungen [x0, y0, x1, y1, Art], umgedreht [x, y, 1..3], Arten Schiebetür und Garagentor."""
    model = {"on": True, "kinds": [[10, 10, "slide"], [20, 20, "garage"]], "ops": [[100, 30, 190, 38, "door"], [300, 30, 420, 38, "garage"]],
             "flips": [[145, 34, 1], [360, 34, 3]], "scale": [100, 100, 400, 100, 600]}
    got = pl.validate_floors([floor(model=model)], {})
    assert got[0]["model"] == model and pl.validate_floors(got, {}) == got
    assert pl.validate_floors([floor(model={"on": True, "ops": [], "flips": [], "scale": None})], {})[0]["model"] == {"on": True}


@pytest.mark.parametrize(
    "model",
    [
        {"on": True, "scale": [0, 0, 10, 10, 500]}, {"on": True, "scale": [0, 0, 10, 0, 100]}, {"on": True, "scale": [0, 0, 1000, 0, 10001]}, {"on": True, "scale": [0, 0, 30, 0, 10000]}, {"on": True, "scale": [0, 0, 1000, 0, 100]}, {"on": True, "scale": [0, 0, 300, 0, 9]}, {"on": True, "scale": [0, 0, 300, 0, 10001]}, {"on": True, "scale": [0, 0, 300, 0]},
        {"on": True, "scale": [0, 0, 1001, 0, 500]}, {"on": True, "scale": [0, 0, 300, 701, 500]}, {"on": True, "scale": [0, 0, 300, 0, 5.5]}, {"on": True, "scale": "1:100"},
        {"on": True, "scale": [-1, 0, 300, 0, 500]}, {"on": True, "scale": [0, 0, 300, 0, "500"]},
        {"on": True, "ops": [[100, 30, 104, 38, "door"]]}, {"on": True, "ops": [[100, 30, 190, 33, "door"]]}, {"on": True, "ops": [[190, 30, 100, 38, "door"]]},
        {"on": True, "ops": [[100, 30, 190, 38, "wall"]]}, {"on": True, "ops": [[100, 30, 190, 38, "red"]]}, {"on": True, "ops": [[100, 30, 190, 38]]},
        {"on": True, "ops": [[100, 30, 1001, 38, "door"]]}, {"on": True, "ops": [[100, 30, 190, 701, "door"]]}, {"on": True, "ops": [[100.5, 30, 190, 38, "door"]]}, {"on": True, "ops": "door"},
        {"on": True, "flips": [[10, 10, 0]]}, {"on": True, "flips": [[10, 10, 24]]}, {"on": True, "flips": [[10, 10]]}, {"on": True, "flips": [[10, 701, 1]]},
        {"on": True, "flips": [[10, 10, True]]}, {"on": True, "flips": [[10, 10, "1"]]}, {"on": True, "kinds": [[10, 10, "gate"]]},
    ],
    ids=str,
)
def test_an_invalid_scale_opening_or_flip_of_2_9_is_refused(model) -> None:
    """Nur ganze Zahlen im Plan, Strecke und Öffnung nie zu klein, Länge in den Grenzen, Art nur aus der Liste (nie ein freier Wert)."""
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(model=model)], {})
    assert err.value.code == "invalid_plan"


@pytest.mark.parametrize("key, item", [("ops", [100, 30, 190, 38, "door"]), ("flips", [10, 10, 1])])
def test_the_lists_of_2_9_are_limited(key, item) -> None:
    items = [item] * (MAX_PLAN_MODEL_FIXES + 1)
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(model={"on": True, key: items})], {})
    assert err.value.code == "limit_reached"


def test_panel_and_server_agree_on_the_limits_of_2_9() -> None:
    source = (Path(pl.__file__).parent / "panel" / "plan3d.js").read_text(encoding="utf-8")
    listed = re.search(r"export const OP_KINDS = \[(.*?)\];", source).group(1)
    assert tuple(re.findall(r'"([a-z]+)"', listed)) == pl.MODEL_OP_KINDS
    assert int(re.search(r"export const OP_MIN = (\d+);", source).group(1)) == pl.MODEL_OP_MIN
    assert int(re.search(r"export const SCALE_MIN = (\d+);", source).group(1)) == pl.MODEL_SCALE_MIN
    assert tuple(int(v) for v in re.search(r"export const SCALE_CM = \[(\d+), (\d+)\];", source).groups()) == pl.MODEL_SCALE_CM
    assert tuple(int(v) for v in re.search(r"export const SCALE_PLAN_M = \[(\d+), (\d+)\];", source).groups()) == pl.MODEL_SCALE_PLAN_M


@pytest.mark.parametrize(
    "model",
    [
        {"on": True, "crop": [1, 1, 1, 9]}, {"on": True, "crop": [100, 100, 100, 500]}, {"on": True, "crop": [900, 100, 100, 500]}, {"on": True, "crop": [100, 500, 900, 100]},
        {"on": True, "crop": [100, 100, 150, 500]}, {"on": True, "crop": [100, 100, 500, 140]}, {"on": True, "crop": [-1, 0, 500, 500]}, {"on": True, "crop": [0, 0, 1001, 500]},
        {"on": True, "crop": [0, 0, 500, 701]}, {"on": True, "crop": [0.5, 0, 500, 500]}, {"on": True, "crop": [0, 0, 500]}, {"on": True, "crop": [0, 0, 500, 500, 1]},
        {"on": True, "crop": "0,0,500,500"}, {"on": True, "crop": {"x0": 0}}, {"on": True, "crop": ["0", 0, 500, 500]},
    ],
    ids=str,
)
def test_an_invalid_crop_of_2_6_is_refused(model) -> None:
    """Nur ganze Zahlen im Plan, immer mit Fläche, nie kleiner als die kleinste Seite; nie ein freier Wert."""
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(model=model)], {})
    assert err.value.code == "invalid_plan"


@pytest.mark.parametrize(
    "model",
    [
        {"on": True, "areas": [[1, 1, 1, 9]]}, {"on": True, "areas": [[1, 9, 9, 9]]}, {"on": True, "areas": [[9, 1, 1, 9]]}, {"on": True, "areas": [[1, 1, 9]]},
        {"on": True, "areas": [[1, 1, 1001, 9]]}, {"on": True, "areas": [[1, 1, 9, 701]]}, {"on": True, "areas": [[1.5, 1, 9, 9]]}, {"on": True, "areas": [[1, 1, 9, 9, 29]]},
        {"on": True, "areas": [[1, 1, 9, 9, 401]]}, {"on": True, "areas": [[1, 1, 9, 9, "60"]]}, {"on": True, "areas": [[1, 1, 9, 9, 60, 1]]}, {"on": True, "areas": "1,1,9,9"},
    ],
    ids=str,
)
def test_an_invalid_area_of_2_5_is_refused(model) -> None:
    """Nur ganze Zahlen im Plan, immer mit Fläche, Höhe in den Grenzen; nie ein freier Wert."""
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(model=model)], {})
    assert err.value.code == "invalid_plan"


@pytest.mark.parametrize("key, item", [("heights", [1, 1, 100]), ("walls", [1, 1, 9, 9, 8]), ("links", None), ("areas", [1, 1, 9, 9])])
def test_the_lists_of_2_3_are_limited(key, item) -> None:
    items = [[f"binary_sensor.s{i}"] for i in range(MAX_PLAN_MODEL_FIXES + 1)] if item is None else [item] * (MAX_PLAN_MODEL_FIXES + 1)
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(model={"on": True, key: items})], {})
    assert err.value.code == "limit_reached"
    assert len(pl.validate_floors([floor(model={"on": True, key: items[:-1]})], {})[0]["model"][key]) == MAX_PLAN_MODEL_FIXES


@pytest.mark.parametrize(
    "model",
    [
        {}, {"h": 250}, {"on": "yes"}, {"on": 1}, {"on": True, "css": "red"}, [True], "3d", 5,
        {"on": True, "h": 199}, {"on": True, "h": 401}, {"on": True, "h": 2.5}, {"on": True, "h": "250"}, {"on": True, "h": True},
        {"on": True, "std": "4d"}, {"on": True, "std": None}, {"on": True, "std": 3},
        {"on": True, "cam": {"a": 0, "t": 50}}, {"on": True, "cam": {"a": 181, "t": 50, "z": 1000}}, {"on": True, "cam": {"a": 0, "t": 14, "z": 1000}},
        {"on": True, "cam": {"a": 0, "t": 90, "z": 1000}}, {"on": True, "cam": {"a": 0, "t": 50, "z": 499}}, {"on": True, "cam": {"a": 0, "t": 50, "z": 3001}},
        {"on": True, "cam": {"a": 0, "t": 50, "z": 1000, "x": 1}}, {"on": True, "cam": [0, 50, 1000]},
        {"on": True, "hide": [[1001, 5]]}, {"on": True, "hide": [[5, 701]]}, {"on": True, "hide": [[-1, 5]]}, {"on": True, "hide": [[5.5, 5]]}, {"on": True, "hide": [[5]]},
        {"on": True, "hide": [[5, 5, "door"]]}, {"on": True, "hide": "5,5"}, {"on": True, "hide": [{"x": 5, "y": 5}]},
        {"on": True, "kinds": [[5, 5]]}, {"on": True, "kinds": [[5, 5, "gate"]]}, {"on": True, "kinds": [[5, 5, "Door"]]}, {"on": True, "kinds": [[5, 5, "<b>"]]},
        {"on": True, "kinds": [[5, 5, 1]]}, {"on": True, "kinds": [[5, 900, "door"]]},
    ],
    ids=str,
)
def test_an_invalid_3d_model_is_refused(model) -> None:
    """Nur ganze Zahlen in Grenzen und Arten aus der Liste, nie ein freier Wert: er käme in die Zeichnung jedes Geräts."""
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(model=model)], {})
    assert err.value.code == "invalid_plan"


def test_the_corrections_of_a_3d_model_are_limited() -> None:
    ok = {"on": True, "hide": [[i % 1000, 1] for i in range(MAX_PLAN_MODEL_FIXES)], "kinds": [[1, 1, "door"]] * MAX_PLAN_MODEL_FIXES}
    assert len(pl.validate_floors([floor(model=ok)], {})[0]["model"]["hide"]) == MAX_PLAN_MODEL_FIXES
    for key, item in (("hide", [1, 1]), ("kinds", [1, 1, "pass"])):
        with pytest.raises(pl.PlanError) as err:
            pl.validate_floors([floor(model={"on": True, key: [item] * (MAX_PLAN_MODEL_FIXES + 1)})], {})
        assert err.value.code == "limit_reached"


def test_the_kinds_of_openings_are_the_same_in_the_panel_and_on_the_server() -> None:
    source = (Path(pl.__file__).parent / "panel" / "plan3d.js").read_text(encoding="utf-8")
    listed = re.search(r"export const KINDS = \[(.*?)\];", source).group(1)
    none = re.search(r'export const NONE = "([a-z]+)";', source).group(1)
    assert (*re.findall(r'"([a-z]+)"', listed), none) == pl.MODEL_KINDS
    for name, value in (("WALL_H_MIN", pl.MODEL_WALL_H[0]), ("WALL_H_MAX", pl.MODEL_WALL_H[1]), ("WALL_H_DEFAULT", pl.MODEL_WALL_H_DEFAULT)):
        assert re.search(rf"export const {name} = {value};", source), name
    for key, (low, high) in pl.MODEL_CAM_RANGES.items():
        assert f"{key}: [{low}, {high}]" in source, key
    assert all(f"{key}: {value}" in source for key, value in pl.MODEL_CAM_DEFAULT.items())
    assert f"export const PIECE_H = [{pl.MODEL_PIECE_H[0]}, {pl.MODEL_PIECE_H[1]}];" in source
    assert f"export const WALL_T = [{pl.MODEL_WALL_T[0]}, {pl.MODEL_WALL_T[1]}];" in source


def test_an_opening_can_be_removed_from_the_3d_model_but_never_placed_as_removed() -> None:
    """2.17.0 (Entscheid des Nutzers 2026-12-14, "ganz leer"): eine erkannte Öffnung darf "none" tragen, eine von Hand gesetzte nie."""
    saved = pl.validate_floors([floor(model={"on": True, "kinds": [[200, 300, "none"]]})], {})[0]["model"]
    assert saved["kinds"] == [[200, 300, "none"]]
    with pytest.raises(pl.PlanError):
        pl.validate_floors([floor(model={"on": True, "ops": [[100, 100, 140, 110, "none"]]})], {})
    with pytest.raises(pl.PlanError):
        pl.validate_floors([floor(model={"on": True, "kinds": [[200, 300, "gone"]]})], {})


def test_a_cut_out_rectangle_is_saved_and_checked() -> None:
    """2.17.0 (Wunsch des Nutzers 2026-12-14): "Entfernen" mit Rechteck schneidet aus; gespeichert wird nur ein Rechteck mit Fläche im Bild, höchstens MAX_PLAN_MODEL_FIXES."""
    saved = pl.validate_floors([floor(model={"on": True, "cuts": [[100, 100, 200, 150]]})], {})[0]["model"]
    assert saved["cuts"] == [[100, 100, 200, 150]]
    # Mit 1 an fünfter Stelle auch ein Loch im Boden (Schalter "Auch den Boden ausschneiden"); nie ein anderer Wert
    assert pl.validate_floors([floor(model={"on": True, "cuts": [[100, 100, 200, 150, 1]]})], {})[0]["model"]["cuts"] == [[100, 100, 200, 150, 1]]
    for bad in ([100, 100, 100, 150], [100, 100, 200], [100, 100, 200, 150, 90], [100, 100, 200, 150, 0], [100, 100, 200, 150, True], [100, 100, 2000, 150], ["a", 1, 2, 3]):
        with pytest.raises(pl.PlanError):
            pl.validate_floors([floor(model={"on": True, "cuts": [bad]})], {})
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(model={"on": True, "cuts": [[1, 1, 5, 5]] * (MAX_PLAN_MODEL_FIXES + 1)})], {})
    assert err.value.code == "limit_reached"
    assert "cuts" not in pl.validate_floors([floor(model={"on": True, "cuts": []})], {})[0]["model"]


async def test_the_3d_model_is_saved_with_the_plan_and_is_part_of_the_backup(hass: HomeAssistant, hass_ws_client) -> None:
    await setup_alarm(hass)
    ws = await hass_ws_client(hass)
    registry = hass.data[DATA_PLANS]
    model = {
        "on": True, "h": 280, "cam": {"a": 10, "t": 40, "z": 1200}, "hide": [[100, 100], [50, 50, 1]], "kinds": [[200, 300, "door"]],
        "heights": [[690, 400, 100, 1]], "walls": [[740, 300, 740, 460, 8, 150]], "links": [[SENSOR, 200, 300]], "thin": True,
    }
    result = await _save(ws, [floor(model=model)], _rev(registry))
    assert result["success"] and _mine(result["result"]["plans"])["floors"][0]["model"] == model
    assert result["result"]["plans"]["limits"]["fixes"] == MAX_PLAN_MODEL_FIXES
    # Review 2026-12-14 (PPLAN-11): das Panel kennt die Grenze der Sensoren je Form vom Server, nie eine eigene Zahl
    assert result["result"]["plans"]["limits"]["room_sensors"] == MAX_PLAN_ROOM_SENSORS
    data = json.loads(json.dumps(await backup.async_export(hass, "2.2.0")))
    assert data["systems"][0]["plan"]["floors"][0]["model"] == model
    assert (await _save(ws, [floor()], _rev(registry)))["success"] and "model" not in _floors(registry)[0]
    await backup.async_restore(hass, backup.validate(json.loads(json.dumps(data)), hass))
    assert _floors(registry)[0]["model"] == model
    assert (await _save(ws, [floor(model={"on": True, "kinds": [[1, 1, "x"]]})], _rev(registry)))["success"] is False


# ----- Symbol eines Stockwerks (1.119.0, Wunsch des Nutzers 2026-12-03) -----


@pytest.mark.parametrize("icon", pl.FLOOR_ICONS)
def test_the_icon_of_a_floor_is_kept_and_a_floor_without_one_has_no_field(icon: str) -> None:
    got = pl.validate_floors([floor(icon=icon)], {})
    assert got[0]["icon"] == icon and pl.validate_floors(got, {}) == got
    assert "icon" not in pl.validate_floors([floor()], {})[0]


@pytest.mark.parametrize("icon", ["", "sofa", "HOME", "home;x", "<svg>", 5, True, ["home"]], ids=str)
def test_an_unknown_floor_icon_is_refused(icon) -> None:
    """Nur die Schlüssel der Liste, nie ein freier Wert vom Browser: er käme als Symbol ins Panel jedes Geräts."""
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(icon=icon)], {})
    assert err.value.code == "invalid_plan"


def test_the_floor_icons_are_the_same_in_the_panel_and_on_the_server() -> None:
    source = (Path(pl.__file__).parent / "panel" / "plan.js").read_text(encoding="utf-8")
    listed = re.search(r"export const FLOOR_ICONS = \[(.*?)\];", source).group(1)
    assert tuple(re.findall(r'"([A-Za-z]+)"', listed)) == pl.FLOOR_ICONS
    icons = (Path(pl.__file__).parent / "panel" / "common.js").read_text(encoding="utf-8")
    assert all(re.search(rf"^  {name}: \"M", icons, re.M) for name in pl.FLOOR_ICONS), "jedes Symbol gibt es im Panel"


# ----- Anzeigename und Name je Sensor auf dem Plan (1.120.0, Wunsch des Nutzers 2026-12-03) -----


def test_the_display_name_and_the_label_of_a_sensor_are_kept_and_a_plain_mark_has_neither() -> None:
    marks = [{"e": SENSOR, "x": 10, "y": 20, "name": "  Fenster   links ", "label": "on"}, {"e": "binary_sensor.haustuer", "x": 30, "y": 40, "label": "off"}, {"e": "binary_sensor.flur", "x": 50, "y": 60}]
    got = pl.validate_floors([floor(marks=marks)], {})
    assert got[0]["marks"] == [{"e": SENSOR, "x": 10, "y": 20, "name": "Fenster links", "label": "on"}, {"e": "binary_sensor.haustuer", "x": 30, "y": 40, "label": "off"}, {"e": "binary_sensor.flur", "x": 50, "y": 60}]
    assert pl.validate_floors(got, {}) == got, "die gespeicherte Form ist stabil"


@pytest.mark.parametrize("extra", [{"label": "auto"}, {"label": "ON"}, {"label": True}, {"label": ["on"]}, {"name": ""}, {"name": "   "}, {"name": "x" * 81}, {"name": 5}], ids=str)
def test_an_unknown_label_or_an_unusable_display_name_of_a_sensor_is_refused(extra) -> None:
    """Die Wahl nur aus der Liste, der Anzeigename wie jeder Name des Plans (nicht leer, höchstens 40 Zeichen)."""
    with pytest.raises(pl.PlanError):
        pl.validate_floors([floor(marks=[{"e": SENSOR, "x": 10, "y": 20, **extra}])], {})


async def test_the_display_name_of_a_sensor_is_saved_and_part_of_the_backup(hass: HomeAssistant, hass_ws_client) -> None:
    await setup_alarm(hass)
    ws = await hass_ws_client(hass)
    registry = hass.data[DATA_PLANS]
    mark = {"e": SENSOR, "x": 10, "y": 20, "name": "Küche", "label": "on"}
    assert (await _save(ws, [floor(marks=[mark])], _rev(registry)))["success"] and _floors(registry)[0]["marks"] == [mark]
    data = json.loads(json.dumps(await backup.async_export(hass, "1.120.0")))
    assert (await _save(ws, [floor()], _rev(registry)))["success"]
    await backup.async_restore(hass, backup.validate(json.loads(json.dumps(data)), hass))
    assert _floors(registry)[0]["marks"] == [mark]


def test_measurements_can_be_placed_and_belong_to_areas_and_zones_like_sensors() -> None:
    """1.128.0 (Wunsch des Nutzers): Messwerte (sensor.*) stehen auf dem Plan und in Formen wie Ja/Nein-Sensoren; alles andere bleibt abgelehnt."""
    measure = "sensor.wohnzimmer_temperatur"
    marks = [{"e": SENSOR, "x": 10, "y": 20}, {"e": measure, "x": 30, "y": 40, "name": "Stube", "label": "on"}]
    out = pl.validate_floors([floor(marks=marks, rooms=[room(sensors=[SENSOR, measure])])], {})
    assert out[0]["marks"] == marks and out[0]["rooms"][0]["sensors"] == [SENSOR, measure]
    for other in ("light.kueche", "switch.x", "alarm_control_panel.haus", "sensor.Gross", "sensor.a b"):
        with pytest.raises(pl.PlanError):
            pl.validate_floors([floor(marks=[{"e": other, "x": 1, "y": 1}])], {})
    # Der Vorlauf einer Alarm-Aufzeichnung kennt weiter nur Ja/Nein-Sensoren
    assert pl.PLAN_SENSOR_RE_C.match(SENSOR) and not pl.PLAN_SENSOR_RE_C.match(measure)


# ----- Ein Plan je Anlage (1.137.0, Wunsch des Nutzers 2026-12-04) -----

GARAGE = "binary_sensor.garagentor"


async def _two_systems(hass: HomeAssistant):
    house = await setup_alarm(hass)
    hass.states.async_set(GARAGE, "off")
    garage = await setup_alarm(hass, "Garage", zone_home=[GARAGE], zone_away=[GARAGE], zone_night=[], entry_sensors=[])
    return house, garage


def _shared_floors(image: str | None = None) -> list:
    """Der gemeinsame Plan bis 1.136.0: Sensoren beider Anlagen auf demselben Stockwerk, in denselben Formen."""
    return pl.validate_floors([floor(image=image, marks=[{"e": SENSOR, "x": 100, "y": 100, "name": "Küche"}, {"e": GARAGE, "x": 300, "y": 300}],
                                     rooms=[room(sensors=[SENSOR, GARAGE]), room("rm_000000000002", "Garage", sensors=[GARAGE])])], {image: {"w": 2000, "h": 1000}} if image else {})


async def test_an_old_shared_plan_becomes_one_plan_per_system_with_only_its_own_sensors(hass: HomeAssistant, hass_client, hass_storage) -> None:
    """Die Umstellung: jede Anlage bekommt Stockwerke, Bild, Formen und Namen des alten Plans, aber nur ihre eigenen Sensoren; einmal, nie zweimal."""
    house, garage = await _two_systems(hass)
    client = await hass_client()
    registry = hass.data[DATA_PLANS]
    image = (await (await upload(client, png(2000, 1000))).json())["image"]
    shared = _shared_floors(image["id"])
    hass_storage[PLANS_STORE_KEY] = {"version": 1, "key": PLANS_STORE_KEY, "data": {"rev": 6, "layout": pl.PLAN_LAYOUT, "floors": shared, "images": hass_storage[PLANS_STORE_KEY]["data"]["images"]}}
    await registry.async_load()
    await hass.async_block_till_done()
    mine, theirs = registry.floors_of(house.entry_id), registry.floors_of(garage.entry_id)
    assert [m["e"] for m in mine[0]["marks"]] == [SENSOR] and mine[0]["marks"][0]["name"] == "Küche"
    assert [r["sensors"] for r in mine[0]["rooms"]] == [[SENSOR], []]
    assert [m["e"] for m in theirs[0]["marks"]] == [GARAGE] and [r["sensors"] for r in theirs[0]["rooms"]] == [[GARAGE], [GARAGE]]
    # Alles andere sieht aus wie vorher: Stockwerk, Bild, Formen und ihre Namen
    for floors in (mine, theirs):
        assert {k: v for k, v in floors[0].items() if k not in ("marks", "rooms")} == {k: v for k, v in shared[0].items() if k not in ("marks", "rooms")}
        assert [(r["name"], r["pts"]) for r in floors[0]["rooms"]] == [(r["name"], r["pts"]) for r in shared[0]["rooms"]]
    assert registry.rev_of(house.entry_id) == registry.rev_of(garage.entry_id) == 7, "ein offener Entwurf des alten Plans läuft in den Konflikt"
    stored = hass_storage[PLANS_STORE_KEY]["data"]
    assert "floors" not in stored and set(stored["systems"]) == {house.entry_id, garage.entry_id} and image["id"] in stored["images"]
    await registry.async_load()
    assert registry.floors_of(house.entry_id) == mine and registry.rev_of(house.entry_id) == 7, "nie ein zweites Mal"
    assert (registry.dir / f"{image['id']}.png").exists(), "das gemeinsame Bild liegt einmal da"


async def test_saving_the_plan_of_one_system_leaves_the_other_alone(hass: HomeAssistant, hass_ws_client) -> None:
    house, garage = await _two_systems(hass)
    ws = await hass_ws_client(hass)
    registry = hass.data[DATA_PLANS]
    assert (await _save(ws, [floor(name="Haus EG")], 0, house.entry_id))["success"]
    reply = await _save(ws, [floor(name="Garage EG")], 0, garage.entry_id)
    assert reply["success"], "jede Anlage zählt ihre eigene Revision"
    systems = reply["result"]["plans"]["systems"]
    assert systems[house.entry_id]["floors"][0]["name"] == "Haus EG" and systems[garage.entry_id]["floors"][0]["name"] == "Garage EG"
    assert (await _save(ws, [floor(name="Alt")], 0, house.entry_id))["error"]["code"] == "rev_conflict"
    assert registry.floors_of(garage.entry_id)[0]["name"] == "Garage EG"


@pytest.mark.parametrize("entry_id", ["gibt_es_nicht", None])
async def test_a_plan_for_an_unknown_or_unloaded_system_is_refused(hass: HomeAssistant, hass_ws_client, entry_id: str | None) -> None:
    house, garage = await _two_systems(hass)
    if entry_id is None:
        await hass.config_entries.async_unload(garage.entry_id)
        entry_id = garage.entry_id
    ws = await hass_ws_client(hass)
    reply = await _save(ws, [floor()], 0, entry_id)
    assert not reply["success"] and reply["error"]["code"] == "not_found"
    assert entry_id not in hass.data[DATA_PLANS].systems


async def test_an_image_of_two_plans_stays_until_no_plan_names_it(hass: HomeAssistant, hass_client, hass_ws_client) -> None:
    house, garage = await _two_systems(hass)
    client, ws = await hass_client(), await hass_ws_client(hass)
    registry = hass.data[DATA_PLANS]
    image = (await (await upload(client, png())).json())["image"]
    assert (await _save(ws, [floor(image=image["id"])], 0, house.entry_id))["success"]
    assert (await _save(ws, [floor(image=image["id"])], 0, garage.entry_id))["success"]
    assert (await _save(ws, [floor()], 1, house.entry_id))["success"]
    assert (registry.dir / f"{image['id']}.png").exists(), "der Plan der Garage nennt es noch"
    assert await hass.config_entries.async_remove(garage.entry_id)
    await hass.async_block_till_done()
    assert not (registry.dir / f"{image['id']}.png").exists() and garage.entry_id not in registry.systems
    assert registry.floors_of(house.entry_id)[0]["name"] == "Erdgeschoss"


async def test_a_plan_of_a_removed_system_goes_when_the_plan_loads(hass: HomeAssistant, hass_storage) -> None:
    """Die Anlage verschwand, als der Plan nicht geladen war: beim nächsten Laden geht ihr Plan mit."""
    house = await setup_alarm(hass)
    registry = hass.data[DATA_PLANS]
    hass_storage[PLANS_STORE_KEY] = {"version": 1, "key": PLANS_STORE_KEY, "data": {"layout": pl.PLAN_LAYOUT, "images": {},
                                     "systems": {house.entry_id: {"rev": 2, "floors": [floor()]}, "weg": {"rev": 3, "floors": [floor()]}}}}
    await registry.async_load()
    await hass.async_block_till_done()
    assert set(registry.systems) == {house.entry_id} and set(hass_storage[PLANS_STORE_KEY]["data"]["systems"]) == {house.entry_id}


async def test_a_backup_carries_each_plan_with_its_system_and_restores_it_to_the_chosen_target(hass: HomeAssistant, hass_ws_client) -> None:
    house, garage = await _two_systems(hass)
    ws = await hass_ws_client(hass)
    registry = hass.data[DATA_PLANS]
    assert (await _save(ws, [floor(name="Haus EG", marks=[{"e": SENSOR, "x": 1, "y": 1}])], 0, house.entry_id))["success"]
    data = json.loads(json.dumps(await backup.async_export(hass, "1.137.0")))
    by_title = {s["title"]: s for s in data["systems"]}
    assert by_title["Haus"]["plan"]["floors"][0]["name"] == "Haus EG" and "plan" not in by_title["Garage"], "ohne Plan kein Schlüssel"
    assert "plans" not in data["settings"]
    checked = backup.validate(data, hass)
    assert backup.plan(hass, checked)["plans"] == {"floors": 1, "marks": 1, "rooms": 0}
    # Das Backup des Hauses kommt in die Garage: nur deren Plan ändert sich
    index = [s["title"] for s in checked["systems"]].index("Haus")
    await backup.async_restore(hass, checked, [{"index": index, "target": garage.entry_id}])
    assert registry.floors_of(garage.entry_id)[0]["name"] == "Haus EG" and registry.floors_of(house.entry_id)[0]["name"] == "Haus EG"
    assert registry.rev_of(garage.entry_id) == 1 and registry.rev_of(house.entry_id) == 1


@pytest.mark.parametrize("settings", [True, False], ids=["mit gemeinsamen Einstellungen", "ohne"])
async def test_an_old_backup_with_a_shared_plan_gives_each_system_its_own_sensors(hass: HomeAssistant, hass_ws_client, settings: bool) -> None:
    """Backups von 1.112.0 bis 1.136.0: der gemeinsame Plan folgt wie bisher dem Schalter und kommt mit den Sensoren jeder Anlage."""
    house, garage = await _two_systems(hass)
    ws = await hass_ws_client(hass)
    registry = hass.data[DATA_PLANS]
    data = json.loads(json.dumps(await backup.async_export(hass, "1.136.0")))
    data["settings"]["plans"] = {"layout": pl.PLAN_LAYOUT, "floors": _shared_floors(), "images": []}
    assert (await _save(ws, [floor(name="Vorher")], 0, garage.entry_id))["success"]
    checked = backup.validate(data, hass)
    assert backup.plan(hass, checked)["plans"] == {"floors": 1, "marks": 2, "rooms": 2}
    await backup.async_restore(hass, checked, restore_settings=settings)
    if not settings:
        assert registry.floors_of(house.entry_id) == [] and registry.floors_of(garage.entry_id)[0]["name"] == "Vorher"
        return
    assert [m["e"] for m in registry.floors_of(house.entry_id)[0]["marks"]] == [SENSOR]
    assert [m["e"] for m in registry.floors_of(garage.entry_id)[0]["marks"]] == [GARAGE]
    assert [r["sensors"] for r in registry.floors_of(house.entry_id)[0]["rooms"]] == [[SENSOR], []]


async def test_a_failing_plan_never_stops_the_restore_of_the_settings(hass: HomeAssistant, hass_ws_client, monkeypatch, caplog: pytest.LogCaptureFixture) -> None:
    house = await setup_alarm(hass)
    ws = await hass_ws_client(hass)
    assert (await _save(ws, [floor()], 0))["success"]
    data = json.loads(json.dumps(await backup.async_export(hass, "1.137.0")))
    data["systems"][0]["options"]["exit_delay_away"] = 45
    checked = backup.validate(data, hass)

    async def boom(*_args, **_kwargs):
        raise OSError("Platte voll")

    monkeypatch.setattr(hass.data[DATA_PLANS], "async_import", boom)
    await backup.async_restore(hass, checked)
    await hass.async_block_till_done()
    assert hass.config_entries.async_get_entry(house.entry_id).options["exit_delay_away"] == 45
    assert "floor plan of the backup could not be restored" in caplog.text


def test_only_sensors_keeps_shapes_and_drops_foreign_sensors_without_touching_the_original() -> None:
    shared = _shared_floors()
    before = copy.deepcopy(shared)
    got = pl.only_sensors(shared, {GARAGE})
    assert [m["e"] for m in got[0]["marks"]] == [GARAGE] and [r["sensors"] for r in got[0]["rooms"]] == [[GARAGE], [GARAGE]]
    assert shared == before and pl.validate_floors(got, {}) == got


# ----- Manueller Raumname (1.141.0, Wunsch des Nutzers 2026-12-04): "left"/"right" fallen weg, "manual" steht an einem frei gezogenen Punkt -----

FLUR = [[40, 40], [300, 40], [300, 360], [40, 360]]  # "Flur" im Nachbau (?plan=sample, Erdgeschoss); dieselben Zahlen in planlabel-e2e.mjs
# Werte des Panels (panel/plan.js labelSpot, mit node gerechnet): Vieleck -> [Punkt bei "left" (Text beginnt), Punkt bei "right" (Text endet)]
PANEL_SPOTS = [
    (FLUR, (50, 170.0), (286, 170.0), (161.875, 170.0)),
    ([[560, 40], [960, 40], [960, 460], [740, 460], [740, 300], [560, 300]], (570, 184.375), (942, 184.375), (822.5, 184.375)),
    ([[10, 10], [990, 10], [500, 700]], (196, 247.1875), (808, 247.1875), (469.375, 247.1875)),
    ([[0, 0], [333, 17], [401, 299], [123, 444], [7, 201]], (18, 180.375), (358, 180.375), (187.96875, 180.375)),
]


@pytest.mark.parametrize(("pts", "left", "right", "centre"), PANEL_SPOTS, ids=["rechteck", "l_form", "dreieck", "vieleck"])
def test_manual_label_conversion_starts_from_the_same_point_as_the_panel(pts, left, right, centre) -> None:
    """Der Server rechnet labelPoint und labelSpot wie das Panel: ohne Breite des Namens (leerer Name) kommt genau der Punkt des Panels heraus."""
    assert pl.label_point(pts) == centre
    assert pl._legacy_label([tuple(p) for p in pts], "left", "", "m", 1000) == (left[0], pl._js_round(left[1]))
    assert pl._legacy_label([tuple(p) for p in pts], "right", "", "m", 1000) == (right[0], pl._js_round(right[1]))


def test_manual_label_keeps_its_point_and_the_stored_form_is_stable() -> None:
    got = pl.validate_floors([floor(rooms=[{**room(), "label": "manual", "lx": 123, "ly": 456}])], {})
    assert got[0]["rooms"][0]["label"] == "manual" and (got[0]["rooms"][0]["lx"], got[0]["rooms"][0]["ly"]) == (123, 456)
    assert pl.validate_floors(got, {}) == got, "die gespeicherte Form ist stabil"
    # Eine andere Lage nimmt keinen Punkt mit (nie ein Wert, der nichts bedeutet)
    top = pl.validate_floors([floor(rooms=[{**room(), "label": "top", "lx": 1, "ly": 2}])], {})[0]["rooms"][0]
    assert "lx" not in top and "ly" not in top


@pytest.mark.parametrize(
    "point",
    [{}, {"lx": 10}, {"ly": 10}, {"lx": -1, "ly": 10}, {"lx": 1001, "ly": 10}, {"lx": 10, "ly": 701}, {"lx": 10.5, "ly": 10}, {"lx": "10", "ly": 10},
     {"lx": True, "ly": 10}, {"lx": None, "ly": 10}, {"lx": [10], "ly": 10}],
    ids=str,
)
def test_manual_label_without_a_valid_point_is_refused(point) -> None:
    """Der Punkt des Namens ist eine Koordinate wie jede: ganze Zahl, auf dem Plan (Breite 1000, Höhe des Stockwerks), nie ein freier Wert."""
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(h=700, rooms=[{**room(), "label": "manual", **point}])], {})
    assert err.value.code == "invalid_room"


@pytest.mark.parametrize("pos", ["left", "right"])
def test_manual_label_old_left_and_right_are_converted_only_when_reading_old_data(pos) -> None:
    old = [floor(rooms=[{**room("rm_000000000001", "Flur", pts=FLUR), "label": pos}])]
    with pytest.raises(pl.PlanError):
        pl.validate_floors(copy.deepcopy(old), {})  # der Editor kann die alten Lagen nicht mehr senden
    got = pl.validate_floors(copy.deepcopy(old), {}, legacy=True)[0]["rooms"][0]
    assert got["label"] == "manual" and pl.validate_floors(pl.validate_floors(old, {}, legacy=True), {}) == pl.validate_floors(old, {}, legacy=True)
    # Sieht aus wie vorher: der Name stand ab dem Rand der Zeile (links: Text beginnt bei x=50, rechts: Text endet bei x=286) und steht nun mittig
    # auf seinem Punkt, also um die halbe Breite des Namens nach innen (Schätzung: 4 Zeichen à 0,58 × 12 px bei 0,8 px je Planeinheit), gleiche Höhe
    half = 4 * 0.58 * 12 / 0.8 / 2
    assert got["ly"] == 170
    assert got["lx"] == (round(50 + half) if pos == "left" else round(286 - half))


def test_manual_label_conversion_follows_the_font_size_and_never_leaves_the_plan() -> None:
    long_name = "Wohnzimmer mit Essbereich"
    narrow = [[0, 100], [60, 100], [60, 200], [0, 200]]
    rooms = [
        {**room("rm_000000000001", long_name, pts=narrow), "label": "left", "size": "xl"},
        {**room("rm_000000000002", "Bad", pts=FLUR), "label": "right"},
    ]
    got = pl.validate_floors([floor(size="s", rooms=rooms)], {}, legacy=True)[0]["rooms"]
    # Grösse XL: die halbe Breite ist auf 150 Planeinheiten begrenzt (der Name ist höchstens 30 % des Plans breit), der Punkt bleibt auf dem Plan
    assert got[0]["lx"] == min(1000, round(0 + 10 + 150)) and 0 <= got[0]["lx"] <= 1000
    # Ohne eigene Grösse gilt die des Stockwerks ("s", 10 px)
    assert got[1]["lx"] == round(286 - 3 * 0.58 * 10 / 0.8 / 2)


def test_manual_label_moves_with_the_content_when_an_old_plan_is_put_onto_the_image() -> None:
    """Ein Plan bis 1.117.0 mit "left": erst wird der Name manuell (Fläche), dann geht sein Punkt mit Räumen und Sensoren aufs Bild."""
    images = {"plan_000000000001": {"w": 1000, "h": 700}}
    tf = {"x": 100, "y": -50, "s": 1500, "r": 300}
    old = [floor(image="plan_000000000001", tf=tf, rooms=[{**room(pts=[[200, 200], [700, 200], [700, 500], [200, 500]]), "label": "left"}])]
    flat = pl.validate_floors(old, images, legacy=True)
    moved = pl.content_onto_image(flat, images)[0]["rooms"][0]
    assert (moved["lx"], moved["ly"]) == pl._to_image(pl._image_tf(tf, True, "tf"), 700, flat[0]["rooms"][0]["lx"], flat[0]["rooms"][0]["ly"])


async def test_manual_label_saving_and_refusing_old_positions(hass: HomeAssistant, hass_ws_client) -> None:
    await setup_alarm(hass)
    ws = await hass_ws_client(hass)
    registry = hass.data[DATA_PLANS]
    manual = [floor(rooms=[{**room(), "label": "manual", "lx": 300, "ly": 222}])]
    assert (await _save(ws, manual, _rev(registry)))["success"]
    assert _floors(registry)[0]["rooms"][0] | {} == {**room(), "label": "manual", "lx": 300, "ly": 222}
    for pos in ("left", "right"):
        reply = await _save(ws, [floor(rooms=[{**room(), "label": pos}])], _rev(registry))
        assert not reply["success"] and reply["error"]["code"] == "invalid_room"
    assert _floors(registry)[0]["rooms"][0]["label"] == "manual"


async def test_manual_label_loading_an_old_store_converts_once_writes_and_counts_the_revision(hass: HomeAssistant, hass_ws_client, hass_storage) -> None:
    await setup_alarm(hass)
    registry = hass.data[DATA_PLANS]
    stored = [floor(rooms=[{**room("rm_000000000001", "Flur", pts=FLUR), "label": "left"}, {**room("rm_000000000002", "Bad"), "label": "top"}])]
    hass_storage[PLANS_STORE_KEY] = {"version": 1, "key": PLANS_STORE_KEY, "data": {"layout": pl.PLAN_LAYOUT, "systems": {_eid(): {"rev": 4, "floors": stored}}, "images": {}}}
    await registry.async_load()
    await hass.async_block_till_done()
    rooms = _floors(registry)[0]["rooms"]
    assert rooms[0]["label"] == "manual" and (rooms[0]["lx"], rooms[0]["ly"]) == pl._legacy_label([tuple(p) for p in FLUR], "left", "Flur", "m", 1000)
    assert rooms[1]["label"] == "top" and "lx" not in rooms[1]
    assert _rev(registry) == 5, "die Revision zählt weiter: ein alter Entwurf läuft in den Konflikt"
    written = hass_storage[PLANS_STORE_KEY]["data"]["systems"][_eid()]
    assert written["floors"] == _floors(registry) and written["rev"] == 5, "sofort geschrieben"
    await registry.async_load()
    assert _rev(registry) == 5, "nie ein zweites Mal"


async def test_manual_label_a_store_without_old_positions_is_not_written(hass: HomeAssistant, hass_storage) -> None:
    await setup_alarm(hass)
    registry = hass.data[DATA_PLANS]
    stored = pl.validate_floors([floor(rooms=[{**room(), "label": "manual", "lx": 5, "ly": 6}])], {})
    hass_storage[PLANS_STORE_KEY] = {"version": 1, "key": PLANS_STORE_KEY, "data": {"layout": pl.PLAN_LAYOUT, "systems": {_eid(): {"rev": 4, "floors": stored}}, "images": {}}}
    await registry.async_load()
    assert _rev(registry) == 4 and _floors(registry) == stored


async def test_manual_label_an_old_backup_is_converted(hass: HomeAssistant, hass_client, hass_ws_client) -> None:
    await setup_alarm(hass)
    client, ws, image = await _with_plan(hass, hass_client, hass_ws_client)
    registry = hass.data[DATA_PLANS]
    data = json.loads(json.dumps(await backup.async_export(hass, "1.141.0")))
    data["systems"][0]["plan"]["floors"][0]["rooms"][0]["label"] = "right"  # Backup bis 1.141.x
    await backup.async_restore(hass, backup.validate(json.loads(json.dumps(data)), hass))
    got = _floors(registry)[0]["rooms"][0]
    assert got["label"] == "manual" and isinstance(got["lx"], int) and isinstance(got["ly"], int)


def test_manual_label_old_alarm_snapshots_are_converted_for_the_replay() -> None:
    old = {"floors": [floor(size="l", rooms=[{**room("rm_000000000001", "Flur", pts=FLUR), "label": "left"}, room("rm_000000000002", "Bad")])]}
    keep = copy.deepcopy(old)
    shown = pl.snapshot_labels(old)
    assert old == keep, "das Abbild in der Ablage bleibt, wie es ist"
    assert shown["floors"][0]["rooms"][0] == {**old["floors"][0]["rooms"][0], "label": "manual", "lx": round(50 + 4 * 0.58 * 15 / 0.8 / 2), "ly": 170}
    assert shown["floors"][0]["rooms"][1] == old["floors"][0]["rooms"][1]
    # Aus einem Backup (valid_snapshot) kommt dasselbe heraus
    assert pl.valid_snapshot(copy.deepcopy(old))["floors"][0]["rooms"][0]["lx"] == shown["floors"][0]["rooms"][0]["lx"]
    assert pl.snapshot_labels({"floors": "kaputt"}) == {"floors": "kaputt"} and pl.snapshot_labels(None) is None


# ----- Zuschnitt des Planbilds (2.13.0, Wunsch und Entscheide des Nutzers 2026-12-12) -----

IMG_CROP = {"plan_000000000001": {"w": 1000, "h": 700}}


def test_the_crop_of_the_plan_image_is_kept_in_its_stored_form() -> None:
    """2.13.0: [x0, y0, x1, y1] auf dem Bild, nur mit Bild; der ganze Plan und "keiner" werden nie gespeichert."""
    got = pl.validate_floors([floor(image="plan_000000000001", crop=[100, 50, 900, 650])], IMG_CROP)
    assert got[0]["crop"] == [100, 50, 900, 650] and pl.validate_floors(got, IMG_CROP) == got
    assert "crop" not in pl.validate_floors([floor(image="plan_000000000001", crop=[0, 0, 1000, 700])], IMG_CROP)[0], "der ganze Plan ist kein Zuschnitt"
    assert "crop" not in pl.validate_floors([floor(image="plan_000000000001", crop=None)], IMG_CROP)[0]


@pytest.mark.parametrize(
    "crop",
    [[100, 100, 150, 500], [100, 100, 500, 140], [-1, 0, 500, 500], [0, 0, 1001, 500], [0, 0, 500, 701], [900, 100, 100, 500], [0.5, 0, 500, 500], [0, 0, 500], "0,0,500,500", ["0", 0, 500, 500]],
    ids=str,
)
def test_an_invalid_crop_of_the_plan_image_is_refused(crop) -> None:
    """Dieselben Regeln wie beim 3D-Modell: ganze Zahlen im Plan, nie kleiner als MODEL_CROP_MIN, nie ein freier Wert."""
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(image="plan_000000000001", crop=crop)], IMG_CROP)
    assert err.value.code == "invalid_plan"


def test_a_crop_needs_a_plan_image() -> None:
    """Ohne Planbild gibt es nichts zuzuschneiden."""
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(crop=[100, 50, 900, 650])], {})
    assert err.value.code == "invalid_plan" and err.value.path.endswith(".crop")


@pytest.mark.parametrize(
    ("model_crop", "expected"),
    [
        ([150, 100, 800, 600], [150, 100, 800, 600]),  # liegt darin: bleibt
        ([0, 0, 1000, 700], None),  # grösser: gleich wie der des Planbilds, fällt weg
        ([50, 20, 600, 500], [100, 50, 600, 500]),  # ragt hinaus: wird begrenzt
        ([100, 50, 900, 650], None),  # gleich: fällt weg
        ([850, 600, 1000, 700], None),  # Überlappung zu klein: fällt weg
    ],
    ids=str,
)
def test_the_crop_of_the_plan_image_leads_the_3d_model(model_crop, expected) -> None:
    """Der Zuschnitt des Planbilds ist führend: das Modell bleibt darin, nie eine Ablehnung (Bestand und Backups bleiben gültig)."""
    got = pl.validate_floors([floor(image="plan_000000000001", crop=[100, 50, 900, 650], model={"on": True, "crop": model_crop})], IMG_CROP)[0]
    assert got["model"].get("crop") == expected
    assert pl.validate_floors([got], IMG_CROP)[0] == got


def test_the_crop_of_the_plan_image_is_in_the_snapshot_of_an_alarm() -> None:
    """Das Abbild eines Alarms (auch aus einem Backup) behält den Zuschnitt des Planbilds; die Wiedergabe selbst schneidet nie zu."""
    floors = pl.validate_floors([floor(image="plan_000000000001", crop=[100, 50, 900, 650])], IMG_CROP)
    assert pl.valid_snapshot({"floors": floors})["floors"][0]["crop"] == [100, 50, 900, 650]


# ----- Review 2026-12-14 (FILES-12, FILES-16) -----


def test_a_switched_off_model_without_corrections_is_never_stored_review_2026_12_14() -> None:
    """FILES-16: fällt der Zuschnitt eines ausgeschalteten Modells weg, bleibt nie `{"on": False}` stehen (sonst ein Revisionssprung beim nächsten Prüfen)."""
    got = pl.validate_floors([floor(image="plan_000000000001", crop=[100, 50, 900, 650], model={"on": False, "crop": [100, 50, 900, 650]})], IMG_CROP)[0]
    assert "model" not in got and pl.validate_floors([got], IMG_CROP)[0] == got
    # Ein ausgeschaltetes Modell mit Korrekturen bleibt (Ein- und Ausschalten verliert nichts)
    kept = pl.validate_floors([floor(image="plan_000000000001", crop=[100, 50, 900, 650], model={"on": False, "crop": [100, 50, 900, 650], "hide": [[200, 200]]})], IMG_CROP)[0]
    assert kept["model"] == {"on": False, "hide": [[200, 200]]}


@pytest.mark.parametrize(("width", "height"), [(64, 4096), (4096, 64), (2400, 1806)], ids=str)
def test_the_snapshot_of_an_alarm_keeps_a_plan_image_of_any_allowed_shape_review_2026_12_14(width, height) -> None:
    """FILES-12: ein Planbild mit extremem Seitenverhältnis ergibt eine Höhe ausserhalb 100..4000; das Abbild eines Alarms bleibt trotzdem gültig."""
    images = {"plan_000000000001": {"w": width, "h": height}}
    floors = pl.validate_floors([floor(image="plan_000000000001")], images)
    snap = pl.valid_snapshot({"floors": floors})
    assert snap is not None and snap["floors"][0]["h"] == floors[0]["h"]


@pytest.mark.parametrize("h", [0, -5, 15, 64001, 1.5, "750"], ids=str)
def test_the_snapshot_refuses_a_height_no_plan_image_can_have_review_2026_12_14(h) -> None:
    """FILES-12: nur Höhen, die ein erlaubtes Planbild ergeben kann (aus MIN_PLAN_SIDE und MAX_PLAN_SIDE), nie ein freier Wert."""
    assert pl.valid_snapshot({"floors": [floor(image="plan_000000000001", h=h)]}) is None


def _other_plan(registry, size: int) -> None:
    """Der Plan einer zweiten Anlage mit einem Bild der Grösse `size` (nur in der Ablage, die Datei braucht es dafür nicht)."""
    registry.images["plan_0000000000aa"] = {"ext": "png", "w": 2000, "h": 1000, "size": size, "created": time.time()}
    registry.systems["other_entry"] = {"rev": 1, "floors": pl.validate_floors([floor(image="plan_0000000000aa")], registry.images)}


async def test_restoring_a_plan_keeps_the_total_limit_of_the_plan_images_review_2026_12_14(hass: HomeAssistant, hass_client, hass_ws_client, monkeypatch) -> None:
    """FILES-11: ein zurückgeholter Plan darf den Bestand nicht über MAX_PLAN_TOTAL_BYTES heben; geprüft vor dem Schreiben, nichts ändert sich."""
    await setup_alarm(hass)
    await _with_plan(hass, hass_client, hass_ws_client)
    registry = hass.data[DATA_PLANS]
    exported = (await backup.async_export(hass, "1.112.0"))["systems"][0]["plan"]
    size = len(png(2000, 1000, pad=50))
    _other_plan(registry, 1000)
    before, rev = copy.deepcopy(_floors(registry)), _rev(registry)
    # Das eigene Bild wird ersetzt und zählt darum nicht doppelt: genau an der Grenze geht es
    monkeypatch.setattr(pl, "MAX_PLAN_TOTAL_BYTES", size + 1000)
    await registry.async_import(_eid(), exported)
    assert _rev(registry) == rev + 1
    # Ein Byte weniger: abgelehnt, bevor etwas geschrieben wird
    monkeypatch.setattr(pl, "MAX_PLAN_TOTAL_BYTES", size + 999)
    rev = _rev(registry)
    with pytest.raises(pl.PlanError) as err:
        await registry.async_import(_eid(), exported)
    assert err.value.code == "no_space" and _rev(registry) == rev and _floors(registry) == before


async def test_restoring_a_plan_does_not_count_the_images_only_the_replaced_plan_names_review_2026_12_14(hass: HomeAssistant, hass_client, hass_ws_client, monkeypatch) -> None:
    """FILES-11: Bilder, die nur der ersetzte Plan nennt, gehen beim Zurückholen weg und zählen nicht zur Grenze."""
    await setup_alarm(hass)
    client, ws, _image = await _with_plan(hass, hass_client, hass_ws_client)
    registry = hass.data[DATA_PLANS]
    exported = (await backup.async_export(hass, "1.112.0"))["systems"][0]["plan"]
    # Anderes Bild im eigenen Plan: das Bild des Backups kommt dazu, das jetzige fällt weg
    other = (await (await upload(client, png(1000, 700, pad=400))).json())["image"]
    assert (await _save(ws, [floor(image=other["id"])], _rev(registry)))["success"]
    monkeypatch.setattr(pl, "MAX_PLAN_TOTAL_BYTES", len(png(2000, 1000, pad=50)))
    await registry.async_import(_eid(), exported)
    assert [f["name"] for f in _floors(registry)] == ["Erdgeschoss", "Obergeschoss"] and other["id"] not in registry.images


# ----- Dicke Wände und Blöcke im 3D-Modell (Wunsch und Entscheid des Nutzers 2026-12-15, "Eigene Höhe, Holzton") -----


def test_a_drawn_wall_may_be_up_to_200_thick_and_a_block_review_2026_12_14() -> None:
    """Eine gezeichnete Wand darf bis 200 Planeinheiten dick sein (bis dahin 40); als Block trägt sie Höhe und Art, ältere Wände bleiben gültig."""
    model = {"on": True, "walls": [[100, 100, 400, 100, 120], [100, 200, 400, 200, 60, 90, "block"], [100, 300, 400, 300, 8], [100, 400, 400, 400, 8, 150]]}
    saved = pl.validate_floors([floor(model=model)], {})[0]["model"]
    assert saved == model and pl.validate_floors([floor(model=saved)], {})[0]["model"] == model


@pytest.mark.parametrize(
    "wall",
    [[1, 1, 9, 9, 8, 90, "wall"], [1, 1, 9, 9, 8, 90, "Block"], [1, 1, 9, 9, 8, 29, "block"], [1, 1, 9, 9, 8, 401, "block"], [1, 1, 9, 9, 8, "90", "block"], [1, 1, 9, 9, 8, 90, "block", 1], [1, 1, 9, 9, 201]],
    ids=str,
)
def test_an_invalid_block_wall_is_refused_review_2026_12_14(wall) -> None:
    """Nur die Art "block" mit einer Höhe in MODEL_PIECE_H, nie ein freier Wert; nie dicker als 200."""
    with pytest.raises(pl.PlanError):
        pl.validate_floors([floor(model={"on": True, "walls": [wall]})], {})


def test_blocks_on_detected_pieces_are_points_or_one_rectangle_review_2026_12_14() -> None:
    """Erkannte Stücke als Block: Punkt, Punkt mit Zug oder ein Rechteck (eine Markierung ist nie ein Punkt je Stück)."""
    model = {"on": True, "blocks": [[200, 300], [210, 320, 1], [100, 100, 300, 250]]}
    assert pl.validate_floors([floor(model=model)], {})[0]["model"] == model


@pytest.mark.parametrize(
    "block",
    [[5, 5, 2], [5, 5, "1"], [5, 900], [300, 100, 100, 250], [100, 100, 100, 250], [100, 100, 300, 901], [1.5, 5], "5,5", [5, 5, 1, 1, 1]],
    ids=str,
)
def test_an_invalid_block_point_is_refused_review_2026_12_14(block) -> None:
    with pytest.raises(pl.PlanError):
        pl.validate_floors([floor(model={"on": True, "blocks": [block]})], {})


def test_blocks_are_limited_and_go_with_a_backup_review_2026_12_14() -> None:
    """Wie jede Liste der Korrekturen: höchstens MAX_PLAN_MODEL_FIXES; im Abbild eines Alarms (wie ein Plan) erhalten."""
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(model={"on": True, "blocks": [[5, 5]] * (MAX_PLAN_MODEL_FIXES + 1)})], {})
    assert err.value.code == "limit_reached"
    floors = pl.validate_floors([floor(image="plan_000000000001", model={"on": True, "blocks": [[200, 300]], "walls": [[1, 1, 9, 9, 150, 90, "block"]]})], IMG_CROP)
    assert pl.valid_snapshot({"floors": floors})["floors"][0]["model"] == floors[0]["model"]


def test_the_block_is_the_same_in_the_panel_and_on_the_server_review_2026_12_14() -> None:
    source = (Path(pl.__file__).parent / "panel" / "plan3d.js").read_text(encoding="utf-8")
    assert f'export const BLOCK = "{pl.MODEL_BLOCK}";' in source and f"export const BLOCK_CM = {pl.MODEL_BLOCK_CM};" in source
    assert pl.MODEL_PIECE_H[0] <= pl.MODEL_BLOCK_CM <= pl.MODEL_PIECE_H[1]


def test_2_36_the_detection_version_is_stored_only_as_2() -> None:
    """2.36.0 (Wunsch des Nutzers 2026-12-19: Wände als durchgehende Züge): `det` 2 heisst, das Panel rechnet mit der neuen Zerlegung. Ohne Angabe gilt
    die alte (die Korrekturen eines gespeicherten Modells sind Punkte auf ihren Stücken); nur 2 wird gespeichert."""
    model = {"on": True, "det": 2, "hide": [[620, 220]], "heights": [[690, 400, 100]]}
    got = pl.validate_floors([floor(model=model)], {})
    assert got[0]["model"] == model and pl.validate_floors(got, {}) == got, "die gespeicherte Form ist stabil"
    assert pl.validate_floors([floor(model={"on": True, "det": 2})], {})[0]["model"] == {"on": True, "det": 2}
    assert pl.validate_floors([floor(model={"on": False, "det": 2})], {})[0]["model"] == {"on": False, "det": 2}
    assert "det" not in pl.validate_floors([floor(model={"on": True, "hide": [[620, 220]]})], {})[0]["model"], "ohne Angabe bleibt es die alte Erkennung"
    assert pl.MODEL_DET == 2 and "det" in pl.MODEL_KEYS


@pytest.mark.parametrize("det", [1, 0, 3, -2, True, False, "2", 2.0, None, [2], {"v": 2}], ids=str)
def test_2_36_any_other_detection_version_is_refused(det) -> None:
    """Nur die ganze Zahl 2: kein Wahrheitswert, kein Text, keine Kommazahl, keine alte oder künftige Nummer."""
    with pytest.raises(pl.PlanError) as err:
        pl.validate_floors([floor(model={"on": True, "det": det})], {})
    assert err.value.code == "invalid_plan"


def test_redetect_drops_exactly_the_corrections_and_keeps_the_settings() -> None:
    """2.21.0 (Wunsch des Nutzers 2026-12-16): "Neu erkennen" löscht die Korrekturen (`FIX_KEYS`) und lässt die Einstellungen (`KEEP_KEYS`).
    Zusammen sind es genau die Felder des Servers: ein neues Feld muss sich für eine der beiden Listen entscheiden."""
    src = (Path(__file__).parent.parent / "custom_components/alarmageddon/panel/plan3d.js").read_text(encoding="utf-8")

    def keys(name: str) -> list[str]:
        m = re.search(rf"export const {name} = \[([^\]]*)\]", src)
        assert m, name
        return re.findall(r'"([a-z0-9]+)"', m.group(1))

    fix, keep = keys("FIX_KEYS"), keys("KEEP_KEYS")
    assert not set(fix) & set(keep)
    assert set(fix) | set(keep) == pl.MODEL_KEYS
    # "det" (2.36.0) ist eine Einstellung: "Neu erkennen" setzt sie im Editor ausdrücklich auf 2
    assert {"on", "h", "crop", "cam", "std", "det"} == set(keep)


def test_the_prompts_before_dropping_corrections_name_everything_that_is_lost() -> None:
    """Review ALT-42 (2.40.0): die Rückfragen vor "Korrekturen zurücksetzen" und "Neu erkennen" nennen alles, was wegfällt. Möbel und Treppen kamen
    später dazu und fehlten in beiden; wer eine Wohnung eingerichtet hatte, verlor sie ohne Hinweis."""
    src = (Path(__file__).parent.parent / "custom_components/alarmageddon/panel/strings.js").read_text(encoding="utf-8")
    lost = {
        0: ("furniture", "stairs", "openings set by hand", "kinds", "hidden and drawn walls", "heights", "marked areas", "hinges", "blocks", "cut-outs", "links to sensors", "scale set by hand"),
        1: ("Möbel", "Treppen", "von Hand gesetzte Öffnungen", "Arten", "ausgeblendete und gezeichnete Wände", "Höhen", "markierte Bereiche", "Anschlag", "Blöcke", "Ausschnitte", "Verknüpfungen mit Sensoren", "Massstab von Hand"),
    }
    for key in ("p3ResetText", "p3RedetectText"):
        texts = re.findall(rf'^    {key}: "((?:[^"\\]|\\.)*)"', src, re.M)
        assert len(texts) == 2, key  # Englisch, dann Deutsch
        for lang, words in lost.items():
            assert [word for word in words if word not in texts[lang]] == [], (key, lang)


def test_stairs_of_2_22_are_kept_but_only_as_manual_openings() -> None:
    """2.22.0 (Wunsch des Nutzers 2026-12-17): eine Treppe nach oben oder unten ist eine von Hand gesetzte Öffnung; nie als Art einer erkannten
    Öffnung (`kinds`) und nie unter einem anderen Namen."""
    model = {"on": True, "ops": [[100, 300, 300, 360, "stairup"], [500, 300, 700, 360, "stairdown"]], "flips": [[200, 330, 1]]}
    got = pl.validate_floors([floor(model=model)], {})
    assert got[0]["model"] == model and pl.validate_floors(got, {}) == got
    for bad in ({"on": True, "ops": [[100, 300, 300, 360, "stair"]]}, {"on": True, "ops": [[100, 300, 300, 360, "stairs"]]}, {"on": True, "kinds": [[10, 10, "stairup"]]}):
        with pytest.raises(pl.PlanError):
            pl.validate_floors([floor(model=bad)], {})


def test_furniture_of_2_23_is_kept_as_a_manual_opening_of_any_shape() -> None:
    """2.23.0 (Wunsch des Nutzers 2026-12-17): Sofa, Tisch, Bett, Kommode und Schrank sind von Hand gesetzte Einträge in `ops`, auch tiefer als lang;
    nie als Art einer erkannten Öffnung und nie unter einem anderen Namen."""
    ops = [[100, 100, 300, 160, "sofa"], [400, 100, 500, 400, "bed"], [100, 300, 200, 360, "table"], [600, 100, 700, 140, "dresser"], [600, 300, 640, 500, "wardrobe"]]
    model = {"on": True, "ops": ops}
    got = pl.validate_floors([floor(model=model)], {})
    assert got[0]["model"] == model and pl.validate_floors(got, {}) == got
    for bad in ({"on": True, "ops": [[100, 100, 300, 160, "couch"]]}, {"on": True, "kinds": [[10, 10, "sofa"]]}):
        with pytest.raises(pl.PlanError):
            pl.validate_floors([floor(model=bad)], {})


def test_floor_length_windows_balcony_doors_and_more_furniture_of_2_24_are_kept() -> None:
    """2.24.0 (Wünsche des Nutzers 2026-12-17): Fenster bodentief und Balkontür als Art einer erkannten Öffnung (`kinds`) und als von Hand gesetzte
    Öffnung; Sideboard, Pult, Küchenzeile, WC und Lavabo als Möbel in `ops`."""
    model = {"on": True, "kinds": [[10, 10, "windowfull"], [20, 20, "balcony"]],
             "ops": [[100, 30, 190, 38, "balcony"], [300, 30, 420, 38, "windowfull"], [100, 100, 280, 145, "sideboard"], [300, 100, 440, 170, "desk"],
                     [100, 300, 340, 360, "kitchen"], [500, 300, 540, 365, "toilet"], [600, 300, 660, 345, "basin"], [100, 500, 280, 680, "dining"], [400, 500, 460, 560, "shower"], [500, 500, 670, 575, "bathtub"], [700, 500, 740, 544, "fridge"], [760, 500, 790, 533, "chair"]]}
    got = pl.validate_floors([floor(model=model)], {})
    assert got[0]["model"] == model and pl.validate_floors(got, {}) == got
    for bad in ({"on": True, "kinds": [[10, 10, "sideboard"]]}, {"on": True, "kinds": [[10, 10, "french"]]}, {"on": True, "ops": [[100, 30, 190, 38, "wc"]]}):
        with pytest.raises(pl.PlanError):
            pl.validate_floors([floor(model=bad)], {})


def test_furniture_height_of_2_31_is_kept_only_for_the_tall_kinds() -> None:
    """2.31.0 (Wunsch des Nutzers 2026-12-17: "Bei Schrank, Kommode, Sideboard, Kühlschrank möchte ich die Höhe definieren können"): ein sechster Wert
    in `ops` ist die Höhe in cm (30 bis 400), nur bei diesen vier Arten, nur ganze Zahlen."""
    ops = [[100, 100, 300, 160, "wardrobe", 240], [400, 100, 500, 140, "dresser", 120], [100, 300, 280, 345, "sideboard", 30], [600, 100, 660, 165, "fridge", 400], [700, 100, 760, 165, "fridge"]]
    model = {"on": True, "ops": ops}
    got = pl.validate_floors([floor(model=model)], {})
    assert got[0]["model"] == model and pl.validate_floors(got, {}) == got
    for bad in ([100, 100, 300, 160, "sofa", 120], [100, 100, 300, 160, "wardrobe", 29], [100, 100, 300, 160, "wardrobe", 401], [100, 100, 300, 160, "wardrobe", 120.5],
                [100, 100, 300, 160, "wardrobe", "120"], [100, 100, 300, 160, "wardrobe", True], [100, 30, 190, 38, "door", 200], [100, 100, 300, 160, "wardrobe", 120, 1]):
        with pytest.raises(pl.PlanError):
            pl.validate_floors([floor(model={"on": True, "ops": [bad]})], {})


def test_panel_and_server_agree_on_the_furniture_heights_of_2_31() -> None:
    source = (Path(pl.__file__).parent / "panel" / "plan3d.js").read_text(encoding="utf-8")
    listed = re.search(r"export const FURN_H = \[(.*?)\];", source).group(1)
    assert tuple(re.findall(r'"([a-z]+)"', listed)) == pl.MODEL_FURN_H_KINDS
    assert tuple(int(v) for v in re.search(r"export const PIECE_H = \[(\d+), (\d+)\];", source).groups()) == pl.MODEL_PIECE_H


def test_stair_railing_of_2_32_is_a_code_from_0_to_63_only_on_stairs() -> None:
    """2.32.0 (Wunsch des Nutzers 2026-12-18: "kein Geländer, Glas, ein normales und Mauer", "auf welchen Seiten"): ein sechster Wert in `ops` ist bei
    einer Treppe das Geländer, Art in Bit 0 und 1, die Seiten darüber; nur ganze Zahlen von 0 bis 63, bei keiner anderen Art ausser den vier mit Höhe."""
    ops = [[100, 100, 160, 260, "stairdown", 0], [200, 100, 260, 260, "stairup", 63], [300, 100, 360, 260, "stairup", 1 + 4 * 3], [400, 100, 460, 260, "stairdown"]]
    model = {"on": True, "ops": ops}
    got = pl.validate_floors([floor(model=model)], {})
    assert got[0]["model"] == model and pl.validate_floors(got, {}) == got
    for bad in ([100, 100, 160, 260, "stairdown", -1], [100, 100, 160, 260, "stairdown", 64], [100, 100, 160, 260, "stairup", 1.5], [100, 100, 160, 260, "stairup", "3"],
                [100, 100, 160, 260, "stairup", True], [100, 100, 300, 160, "sofal", 3], [100, 100, 300, 160, "dining", 3], [100, 100, 160, 260, "stairup", 3, 1]):
        with pytest.raises(pl.PlanError):
            pl.validate_floors([floor(model={"on": True, "ops": [bad]})], {})


def test_the_l_shaped_sofa_of_2_32_is_a_free_piece_of_furniture() -> None:
    """2.32.0 (Wunsch des Nutzers 2026-12-18: "Sofa auch in L-Form anbieten"): `sofal` ist eine von Hand gesetzte Möbelart wie `sofa`, ohne eigene Höhe."""
    assert "sofal" in pl.MODEL_OP_KINDS and "sofa" in pl.MODEL_OP_KINDS
    model = {"on": True, "ops": [[100, 100, 360, 260, "sofal"]], "flips": [[230, 180, 1]]}
    assert pl.validate_floors([floor(model=model)], {})[0]["model"] == model
    with pytest.raises(pl.PlanError):
        pl.validate_floors([floor(model={"on": True, "ops": [[100, 100, 360, 260, "sofal", 90]]})], {})


def test_tv_and_plant_of_2_37_are_free_pieces_of_furniture() -> None:
    """2.37.0 (Wunsch des Nutzers 2026-12-20: "Füge noch eine Pflanze und einen TV hinzu"): `tv` und `plant` sind Möbel wie `sofa`, ohne eigene Höhe."""
    assert {"tv", "plant"} <= set(pl.MODEL_OP_KINDS)
    model = {"on": True, "ops": [[100, 100, 260, 145, "tv"], [300, 100, 350, 150, "plant"]], "flips": [[180, 120, 2]]}
    assert pl.validate_floors([floor(model=model)], {})[0]["model"] == model
    for bad in ([100, 100, 260, 145, "tv", 120], [300, 100, 350, 150, "plant", 150], [300, 100, 350, 150, "Plant"], [300, 100, 350, 150, "tree"]):
        with pytest.raises(pl.PlanError):
            pl.validate_floors([floor(model={"on": True, "ops": [bad]})], {})


def test_shelf_and_island_of_2_38_are_free_pieces_of_furniture() -> None:
    """2.38.0 (Wünsche des Nutzers 2026-12-21: "Kellergestell", "Insel ohne Spülbecken und Herd"): `shelf` und `island` sind Möbel; das Gestell
    trägt wie der Schrank eine eigene Höhe, die Insel nie."""
    assert {"shelf", "island"} <= set(pl.MODEL_OP_KINDS)
    assert "shelf" in pl.MODEL_FURN_H_KINDS and "island" not in pl.MODEL_FURN_H_KINDS
    model = {"on": True, "ops": [[100, 100, 210, 135, "shelf", 120], [300, 100, 420, 160, "island"], [500, 100, 610, 135, "shelf"]]}
    assert pl.validate_floors([floor(model=model)], {})[0]["model"] == model
    for bad in ([300, 100, 420, 160, "island", 90], [100, 100, 210, 135, "shelf", 20], [100, 100, 210, 135, "Shelf"], [100, 100, 210, 135, "rack"]):
        with pytest.raises(pl.PlanError):
            pl.validate_floors([floor(model={"on": True, "ops": [bad]})], {})


def test_tv_set_of_2_39_is_a_free_piece_of_furniture() -> None:
    """2.39.0 (Wunsch des Nutzers 2026-12-21: "ein TV, Wandmontage oder auf Möbel"): `tvset` ist ein Möbel ohne eigene Höhe; ob es hängt oder steht,
    ergibt sich im Panel aus seiner Lage, gespeichert wird nur das Rechteck."""
    assert pl.MODEL_OP_KINDS[-1] == "tvset" and "tvset" not in pl.MODEL_FURN_H_KINDS
    model = {"on": True, "ops": [[100, 100, 180, 117, "tvset"]]}
    assert pl.validate_floors([floor(model=model)], {})[0]["model"] == model
    for bad in ([100, 100, 180, 117, "tvset", 120], [100, 100, 180, 117, "TVset"], [100, 100, 180, 117, "tvwall"]):
        with pytest.raises(pl.PlanError):
            pl.validate_floors([floor(model={"on": True, "ops": [bad]})], {})


def test_panel_and_server_agree_on_the_stair_railing_of_2_32() -> None:
    source = (Path(pl.__file__).parent / "panel" / "plan3d.js").read_text(encoding="utf-8")
    assert int(re.search(r"export const RAIL_MAX = (\d+);", source).group(1)) == pl.MODEL_RAIL_MAX
    assert re.search(r'export const STAIRS = \["stairup", "stairdown"\];', source) and pl.MODEL_STAIR_KINDS == ("stairup", "stairdown")
    kinds = re.search(r"export const OP_KINDS = \[(.*?)\];", source).group(1)
    assert tuple(re.findall(r'"([a-z]+)"', kinds)) == pl.MODEL_OP_KINDS


def test_door_leaf_of_2_34_is_a_pair_of_bits_in_the_flips() -> None:
    """2.34.0 (Wunsch des Nutzers 2026-12-18: "geschlossenes Türblatt", "pro Tür wählbar"): in `flips` stehen die Bits 8 (angelehnt) und 16 (offen) neben den
    Bits 1 bis 4; beide zugleich und alles über 23 gibt es nicht."""
    model = {"on": True, "flips": [[145, 34, 8], [200, 34, 16], [250, 34, 23], [300, 34, 11]]}
    assert pl.validate_floors([floor(model=model)], {})[0]["model"] == model
    assert pl.MODEL_FLIP_MAX == 23
    for bad in (24, 25, 31, 32, 0, -8):
        with pytest.raises(pl.PlanError):
            pl.validate_floors([floor(model={"on": True, "flips": [[10, 10, bad]]})], {})


def test_panel_and_server_agree_on_the_flip_range_of_2_34() -> None:
    source = (Path(pl.__file__).parent / "panel" / "plan3d.js").read_text(encoding="utf-8")
    assert f"n <= {pl.MODEL_FLIP_MAX};" in re.search(r"export const validFlip = .*", source).group(0)
