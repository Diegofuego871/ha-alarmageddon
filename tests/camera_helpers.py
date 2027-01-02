"""Nachgebaute Kameras für die Tests (2.48.0): echte Kamera-Entitäten von Home Assistant, damit `async_get_image` wirklich durchläuft."""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from typing import Any

from homeassistant.components.camera import Camera
from homeassistant.components.camera.const import DATA_COMPONENT
from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component
from homeassistant.util import slugify

from .conftest import FRONT_DOOR, setup_alarm

JPEG = b"\xff\xd8\xff\xe0" + b"\0" * 60
ENTRANCE, HALL = "camera.eingang", "camera.flur"


def camera_in(message: dict[str, Any]) -> str:
    """Von welcher Kamera ist diese Bildmeldung? Das sagt ihr Titel: eine Entität nennt sie nie (sonst öffnet das iPhone den Stream statt des Bilds)."""
    assert "entity_id" not in message["data"]
    return {"Eingang": ENTRANCE, "Flur": HALL}[message["title"].split()[-1]]


class FakeCamera(Camera):
    """Eine Kamera mit wählbarem Verhalten: liefert ein Bild, keines, einen Fehler oder hängt (auch nach einem Abbruch)."""

    def __init__(self, name: str) -> None:
        super().__init__()
        self._attr_name = name
        self._attr_unique_id = name
        self.mode = "ok"
        self.calls = 0
        self.release = asyncio.Event()

    async def async_camera_image(self, width: int | None = None, height: int | None = None) -> bytes | None:
        self.calls += 1
        if self.mode == "hang":
            # Höchstens fünf Sekunden: scheitert ein Test, hinge sonst auch sein Ende (pytest wartet auf die Aufgabe)
            end = asyncio.get_running_loop().time() + 5
            while not self.release.is_set() and asyncio.get_running_loop().time() < end:
                try:
                    await asyncio.sleep(0.02)
                except asyncio.CancelledError:
                    continue
        if self.mode == "error":
            raise ValueError("kaputt")
        if self.mode == "text":
            return b"<html>keine Anmeldung, kein Bild, nur ein Text</html>"
        return None if self.mode == "none" else JPEG + self.calls.to_bytes(4, "big")


async def add_cameras(hass: HomeAssistant, *more: str) -> dict[str, FakeCamera]:
    assert await async_setup_component(hass, "camera", {})
    cameras = {ENTRANCE: FakeCamera("Eingang"), HALL: FakeCamera("Flur"), **{f"camera.{slugify(name)}": FakeCamera(name) for name in more}}
    await hass.data[DATA_COMPONENT].async_add_entities(list(cameras.values()))
    await hass.async_block_till_done()
    assert all(hass.states.get(c) is not None for c in cameras)
    return cameras


def assign(entity_id: str, sensors: list[str] | None = None, check: bool = True, past: bool = True) -> dict[str, Any]:
    return {"entity_id": entity_id, "all": sensors is None, "sensors": sensors or [], "check": check, "past": past}


def send_images(**values: Any) -> dict[str, Any]:
    """Schritt "Kamerabilder ans Handy", ohne Angaben wie im Panel vorgegeben."""
    return {"type": "camera", "cameras": [], "images": 3, "gap": 3, "keep": False, **values}


async def setup_cameras(hass: HomeAssistant, cameras: list[dict[str, Any]] | None = None, settings: dict[str, Any] | None = None, push: dict[str, Any] | None = None, **overrides: Any):
    """
    Anlage mit Kameras, schneller als echt: ein Bild alle 20 ms, 20 ms zwischen zwei Bildern der Meldung. PastVision beginnt erst mit dem Alarm, wenn
    ein Test nicht `past_seconds` wählt (sonst dreht das Rad in jedem Test; mit `freezer` ohne Ende). `push`: der Ablauf "Abwesend" besteht aus dem Schritt
    "Kamerabilder ans Handy" mit diesen Werten.
    """
    if push is not None:
        overrides = {"workflows": {"away": [send_images(**push)]}, **overrides}
    entry = await setup_alarm(hass, cameras=cameras if cameras is not None else [assign(ENTRANCE, [FRONT_DOOR]), assign(HALL)], camera_settings={"past_seconds": 0, **(settings or {})},
                              **{"exit_delay_away": 0, "entry_delay_away": 0, "entry_sensors": [], **overrides})
    fast(entry)
    return entry


def fast(entry) -> None:
    engine = entry.runtime_data.cameras
    engine.settings["every"] = 0.02
    deliver = engine._deliver
    engine._deliver = lambda order, *args: deliver({**order, "gap": 0.02}, *args)  # im Alltag mindestens 3 Sekunden


async def run_for(seconds: float = 0.15, until: Callable[[], Any] | None = None) -> None:
    """
    Echte Zeit vergehen lassen (die Aufgaben der Kameras laufen im Hintergrund). Was ankommen soll, steht in `until`: darauf wartet ein ausgelasteter Rechner
    länger (höchstens 5 Sekunden). Die Zeit davor vergeht immer, damit auch auffällt, was zu viel kommt.
    """
    await asyncio.sleep(seconds)
    for _ in range(0 if until is None else 250):
        if until():
            return
        await asyncio.sleep(0.02)
