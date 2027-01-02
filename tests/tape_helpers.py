"""Ein nachgebauter Videostrom für die Tests des Mitschnitts (2.59.0): echtes MPEG-TS, wie ffmpeg es schreibt, nur mit erfundenem Inhalt."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator, Callable
from typing import Any

from custom_components.alarmageddon import camera_fetch as cf

VIDEO_PID, PMT_PID = 0x100, 0x1000
HEVC, AVC, MJPEG = 0x24, 0x1B, 0x06


def packet(pid: int, payload: bytes, *, start: bool = False, key: bool = False, count: int = 0) -> bytes:
    """Ein Paket mit 188 Bytes; was fehlt, füllt das Anpassungsfeld, in dem auch steht, ob ein Vollbild beginnt."""
    head = bytes([0x47, (0x40 if start else 0) | pid >> 8, pid & 0xFF])
    if not key and len(payload) == 184:
        return head + bytes([0x10 | count & 15]) + payload
    fill = 183 - len(payload)
    assert fill >= (1 if key else 0)
    field = bytes([fill]) + (bytes([0x40 if key else 0]) + b"\xff" * (fill - 1) if fill else b"")
    return head + bytes([0x30 | count & 15]) + field + payload


PAT = packet(0, bytes([0, 0x00, 0xB0, 0x0D, 0x00, 0x01, 0xC1, 0x00, 0x00, 0x00, 0x01, 0xF0, 0x00]) + bytes(4), start=True)


def pmt(kind: int = HEVC) -> bytes:
    """Die Beschreibung: ein Programm mit einem Video dieses Formats."""
    return packet(PMT_PID, bytes([0, 0x02, 0xB0, 0x12, 0x00, 0x01, 0xC1, 0x00, 0x00, 0xE1, 0x00, 0xF0, 0x00, kind, 0xE1, 0x00, 0xF0, 0x00]) + bytes(4), start=True)


def stamp(ticks: int) -> bytes:
    return bytes([0x21 | ticks >> 29 & 0x0E, ticks >> 22 & 0xFF, 0x01 | ticks >> 14 & 0xFE, ticks >> 7 & 0xFF, 0x01 | ticks << 1 & 0xFE])


def video(at: float, key: bool = False, size: int = 300, fill: bytes = b"v") -> bytes:
    """Ein Bild des Videos mit der Zeit `at` (Sekunden) im Strom, verteilt auf so viele Pakete, wie es braucht."""
    data = bytes([0, 0, 1, 0xE0, 0, 0, 0x80, 0x80, 5]) + stamp(round(at * 90000) % 2**33) + fill * size
    room = 182 if key else 184
    out = [packet(VIDEO_PID, data[:room], start=True, key=key)]
    out += [packet(VIDEO_PID, data[start:start + 184]) for start in range(room, len(data), 184)]
    return b"".join(out)


def stream(*frames: tuple[float, bool], kind: int = HEVC) -> bytes:
    """Ein ganzer Strom: Beschreibung und Bilder als (Zeit, Vollbild)."""
    return PAT + pmt(kind) + b"".join(video(at, key) for at, key in frames)


def camera(fps: float = 50, gop: int = 5, kind: int = HEVC, start: float = 10.0, count: int | None = None, end: str = "failed",
           seen: list[Any] | None = None, keys: bool = True) -> Callable[..., AsyncGenerator[bytes]]:
    """
    Eine Kamera, deren Video ffmpeg kopiert: `fps` Bilder pro Sekunde, jedes `gop`-te ein Vollbild. Nach `count` Bildern reisst der Strom ab (`end`);
    `seen` sammelt die Aufrufe.
    """
    async def tape(hass, entity_id: str, wallclock: bool = False) -> AsyncGenerator[bytes]:
        if seen is not None:
            seen.append((entity_id, wallclock))
        yield PAT + pmt(kind)
        number = 0
        while count is None or number < count:
            yield video(start + number / fps, key=keys and number % gop == 0)
            number += 1
            await asyncio.sleep(1 / fps)
        raise cf.CameraError(end)

    return tape
