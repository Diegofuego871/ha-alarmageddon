"""
Töne am Stück (1.17.0): eine Datei für die ganze Dauer statt Neustart der kurzen Datei alle paar Sekunden.

Rückmeldung des Nutzers (2026-11-11): Die Töne klangen beim Wiederholen abgehackt, als wäre die Datei zu kurz. Ursache war der
Neustart auf dem Lautsprecher bei jeder Wiederholung. Geprüft wird hier die Form der Datei (Länge, Blenden, Nahtstellen) und die
Adresse, über die Lautsprecher sie holen. Wie es klingt, kann kein Test beurteilen.
"""

from __future__ import annotations

from array import array
import asyncio
import hashlib
import io
import logging
from pathlib import Path
import re
import socket
import sys
import tracemalloc
import wave

from aiohttp import web
import pytest
from homeassistant.core import HomeAssistant

from custom_components.alarmageddon import sound_loop
from custom_components.alarmageddon.const import ALL_SOUNDS, SOUNDS

from .conftest import setup_alarm
from .test_custom_sounds import make_wav, upload

RATE = 22050
CONTINUOUS = ("siren", "hilo", "yelp")  # Töne ohne Pause: sie müssen nahtlos an ihren Anfang anschliessen


def render(name: str, milliseconds: int, custom: Path | None = None) -> bytes:
    """Die ganze Datei, wie sie ein Lautsprecher bekommt."""
    loop = sound_loop.prepare(name, milliseconds, custom)
    data = b"".join(loop.blocks())
    assert len(data) == loop.size
    return data


def _samples(data: bytes) -> tuple[int, array]:
    with wave.open(io.BytesIO(data)) as w:
        assert (w.getnchannels(), w.getsampwidth()) == (1, 2)
        values = array("h")
        values.frombytes(w.readframes(w.getnframes()))
        return w.getframerate(), values


@pytest.mark.parametrize("name", sorted(ALL_SOUNDS))
def test_every_sound_renders_in_the_wanted_length_and_starts_and_ends_in_silence(name: str) -> None:
    """Jeder Ton, auch die neuen: genau so lang wie verlangt, beginnt bei null und endet bei null (kein Knacken, kein Abschneiden)."""
    rate, values = _samples(render(name, 7300))
    assert rate == RATE and len(values) == RATE * 7300 // 1000
    assert values[0] == 0 and abs(values[-1]) <= 1
    edge = RATE * 5 // 1000  # die ersten und letzten 5 ms sind leise (ein- und ausgeblendet)
    loud = max(abs(v) for v in values)
    assert loud > 5000
    assert max(abs(v) for v in values[:edge]) < loud * 0.25 and max(abs(v) for v in values[-edge:]) < loud * 0.15


@pytest.mark.parametrize("name", CONTINUOUS)
def test_continuous_sounds_join_without_a_jump_or_a_dip(name: str) -> None:
    """
    Sirene, Zweiton und Jaulton laufen durch: an der Nahtstelle zweier Wiederholungen gibt es keinen Sprung (Knacken) und keinen
    Einbruch der Lautstärke (bis 1.16.0 war jede Wiederholung am Rand ausgeblendet).
    """
    unit = round(ALL_SOUNDS[name] * RATE)
    _rate, values = _samples(render(name, round(ALL_SOUNDS[name] * 3000)))
    inside = max(abs(values[i + 1] - values[i]) for i in range(unit // 2, unit // 2 + 4000))  # grösster Schritt mitten im Ton
    for seam in (unit, 2 * unit):
        assert abs(values[seam] - values[seam - 1]) <= inside * 1.5, name  # kein Sprung
        window = values[seam - 220 : seam + 220]  # 20 ms um die Naht
        assert max(abs(v) for v in window) > 0.9 * max(abs(v) for v in values[unit // 2 : unit // 2 + 4000]), name  # kein Einbruch


def test_sounds_with_pauses_repeat_in_their_own_rhythm() -> None:
    """Ein Piepsen je Sekunde bleibt ein Piepsen je Sekunde: die Wiederholungen stehen lückenlos hintereinander."""
    _rate, values = _samples(render("pre_beep", 5000))
    block = RATE // 100  # 10 ms
    loud = [max(abs(v) for v in values[i : i + block]) > 2000 for i in range(0, len(values), block)]
    starts = [k for k, on in enumerate(loud) if on and (k == 0 or not loud[k - 1])]
    assert len(starts) == 5 and all(99 <= b - a <= 101 for a, b in zip(starts, starts[1:])), starts


@pytest.mark.parametrize("call", [("gibt_es_nicht", 1000), ("siren", 0), ("siren", sound_loop.LOOP_MAX_SECONDS * 1000 + 1), ("../const", 1000)])
def test_only_known_sounds_and_a_limited_length(call: tuple[str, int]) -> None:
    with pytest.raises(ValueError):
        render(*call)


async def test_speakers_fetch_the_file_without_login(hass: HomeAssistant, hass_client_no_auth) -> None:
    """Lautsprecher melden sich nicht an (wie bei den Tondateien und der Sprachausgabe): die Adresse liefert eine WAV, sonst nichts."""
    await setup_alarm(hass)
    client = await hass_client_no_auth()
    response = await client.get(f"{sound_loop.LOOP_URL_PATH}/2500/tone_rise.wav")
    assert response.status == 200 and response.headers["Content-Type"] == "audio/wav"
    data = await response.read()
    assert int(response.headers["Content-Length"]) == len(data)
    rate, values = _samples(data)
    assert rate == RATE and len(values) == RATE * 2500 // 1000
    assert _print(await (await client.get(f"{sound_loop.LOOP_URL_PATH}/2500/tone_rise.wav")).read()) == _print(data)  # zweiter Lautsprecher: dieselbe Datei
    for path in ("/1000/gibt_es_nicht.wav", "/0/siren.wav", f"/{sound_loop.LOOP_MAX_SECONDS * 1000 + 1}/siren.wav", "/abc/siren.wav", "/-5/siren.wav", "/%C2%B2/siren.wav", "/1%C2%B2/siren.wav"):
        assert (await client.get(f"{sound_loop.LOOP_URL_PATH}{path}")).status == 404, path


async def test_a_very_long_number_is_not_found_and_never_a_server_error(hass: HomeAssistant, hass_client_no_auth, caplog) -> None:
    """Review SEC-08: Python wandelt über 4300 Ziffern nicht um; die Adresse ohne Anmeldung antwortete mit 500 und einem Traceback im Log."""
    await setup_alarm(hass)
    client = await hass_client_no_auth()
    for digits in ("9" * 5000, "0" * 5000 + "1"):
        assert (await client.get(f"{sound_loop.LOOP_URL_PATH}/{digits}/siren.wav")).status == 404
    assert "Error handling request" not in caplog.text
    assert (await client.get(f"{sound_loop.LOOP_URL_PATH}/{sound_loop.LOOP_MAX_SECONDS * 1000}/siren.wav")).status == 200


def test_the_longest_piece_stays_small() -> None:
    """Drei Minuten am Stück sind rund 8 MB: so viel lädt ein Lautsprecher höchstens auf einmal."""
    assert sound_loop.LOOP_MAX_SECONDS * RATE * 2 < 9_000_000 and all(seconds <= 4 for seconds in SOUNDS.values())


# ----- In Blöcken senden (Review SEC-05) -----


def _render_until_2_39_1(unit: bytes, rate: int, milliseconds: int) -> bytes:
    """So entstand die Datei bis 2.39.1, als Ganzes im Speicher (Wortlaut der früheren Funktion): was gesendet wird, muss Byte für Byte gleich sein."""
    wanted = max(1, rate * milliseconds // 1000)
    samples = array("h")
    samples.frombytes((unit * (-(-wanted * 2 // len(unit))))[: wanted * 2])
    if sys.byteorder == "big":
        samples.byteswap()
    fade_in = min(len(samples) // 2, rate * sound_loop.FADE_IN_MS // 1000)
    fade_out = min(len(samples) // 2, rate * sound_loop.FADE_OUT_MS // 1000)
    for i in range(fade_in):
        samples[i] = samples[i] * i // fade_in
    for i in range(fade_out):
        samples[-1 - i] = samples[-1 - i] * i // fade_out
    if sys.byteorder == "big":
        samples.byteswap()
    out = io.BytesIO()
    with wave.open(out, "wb") as target:
        target.setnchannels(1)
        target.setsampwidth(2)
        target.setframerate(rate)
        target.writeframes(samples.tobytes())
    return out.getvalue()


def _lengths(unit: bytes, rate: int) -> list[int]:
    """Längen rund um jede Grenze: kürzer als die Blenden, eine Wiederholung, Blenden über die Naht, ein Block, das längste Stück."""
    once = len(unit) * 500 // rate
    block = sound_loop.BLOCK_BYTES * 500 // rate
    around = [value + step for value in (30, 60, 90, 120, once, 2 * once, 3 * once, once + 30, once + 60, block, block + 90) for step in (-1, 0, 1)]
    return sorted({value for value in (1, 2, 7, 45, 7300, 60_000, 180_000, *around) if 0 < value <= sound_loop.LOOP_MAX_SECONDS * 1000})


@pytest.mark.parametrize("name", sorted(ALL_SOUNDS))
def test_every_byte_is_the_same_as_when_the_file_was_built_whole(name: str) -> None:
    rate, unit = sound_loop._unit(name)
    for milliseconds in _lengths(unit, rate):
        assert _print(render(name, milliseconds)) == _print(_render_until_2_39_1(unit, rate, milliseconds)), milliseconds


@pytest.mark.parametrize("size", [2, 3, 10, 1001, sound_loop.BLOCK_BYTES - 1, sound_loop.BLOCK_BYTES, sound_loop.BLOCK_BYTES + 3, 70_000])
@pytest.mark.parametrize("rate", [8000, 22050, 48000])
def test_an_own_sound_of_any_length_gives_the_same_bytes_as_before(tmp_path: Path, size: int, rate: int) -> None:
    """Auch sehr kurze und Dateien mit einem halben Wert am Ende; sehr kurze gehen trotzdem nicht in winzigen Blöcken hinaus."""
    unit = bytes((i * 37 + i // 251) % 256 for i in range(size))
    path = tmp_path / "ton.wav"
    with wave.open(str(path), "wb") as target:
        target.setnchannels(1)
        target.setsampwidth(2)
        target.setframerate(rate)
        target.writeframesraw(unit)
    with wave.open(str(path)) as source:
        unit = source.readframes(source.getnframes())
    for milliseconds in _lengths(unit, rate)[:-2]:
        assert _print(render("custom_aaaaaaaaaaaa", milliseconds, path)) == _print(_render_until_2_39_1(unit, rate, milliseconds)), milliseconds
    blocks = list(sound_loop.prepare("custom_aaaaaaaaaaaa", 60_000, path).blocks())
    assert len(blocks) <= 2 * 60 * rate * 2 // sound_loop.BLOCK_BYTES + 3 and max(map(len, blocks)) <= max(sound_loop.BLOCK_BYTES, 44 + rate * 2 * 30 // 1000)


def _print(body: bytes) -> tuple[int, str]:
    """
    Länge und Prüfsumme statt des Tons: scheitert ein Vergleich ganzer Töne, rechnet pytest in der CI (Variable `CI`, dort ungekürzt) minutenlang an der
    Darstellung des Unterschieds; die Mutationsprobe blieb so bis zur Zeitgrenze stehen (2.40.0).
    """
    return len(body), hashlib.sha256(body).hexdigest()


async def _raw(port: int, request: str) -> tuple[list[bytes], bytes]:
    """
    Eine Antwort, wie sie über die Leitung kommt: Statuszeile, Kopfzeilen (ohne die Uhrzeit, sortiert: ihre Reihenfolge hat in HTTP keine Bedeutung,
    die Länge steht jetzt weiter vorne) und Körper bis zum Ende der Verbindung.
    """
    reader, writer = await asyncio.open_connection("127.0.0.1", port)
    writer.write(request.encode())
    answer = await asyncio.wait_for(reader.read(), 20)
    writer.close()
    head, _, body = answer.partition(b"\r\n\r\n")
    status, *lines = head.split(b"\r\n")
    return [status, *sorted(line for line in lines if not re.match(rb"date:", line, re.I))], body


@pytest.mark.parametrize("own", [False, True], ids=["mitgeliefert", "eigener Ton"])
async def test_the_answer_on_the_wire_is_the_same_as_before(hass: HomeAssistant, hass_client, hass_client_no_auth, monkeypatch, own: bool) -> None:
    """Kopfzeilen (Länge, Art, Speichern, nie "chunked"), Range, HEAD, gzip und HTTP/1.0 wie mit der ganzen Datei als Körper (bis 2.39.1)."""
    await setup_alarm(hass)
    if own:
        client = await hass_client()
        sound = (await (await upload(client, "Haus", make_wav(0.4))).json())["sound"]["id"]
        path = sound_loop.loop_url(hass, "", sound, 3)
    else:
        client = await hass_client_no_auth()
        path = f"{sound_loop.LOOP_URL_PATH}/3000/siren.wav"
    port = client.server.port
    whole = await (await client.get(path)).read()

    asked: list[str] = []

    async def before(_hass: HomeAssistant, name: str, *_args) -> web.Response:
        asked.append(name)
        return web.Response(body=whole, content_type="audio/wav", headers={"Cache-Control": "no-store"})

    # Der Vergleich geht durch dieselbe Anwendung (Middlewares und Kopfzeilen von Home Assistant): nur das Senden ist das frühere
    requests = [
        f"{method} {path} HTTP/{version}\r\nHost: x\r\nConnection: close\r\n{extra}\r\n"
        for method, version, extra in (
            ("GET", "1.1", ""), ("GET", "1.0", ""), ("GET", "1.1", "Range: bytes=0-1\r\n"), ("GET", "1.1", "Range: bytes=5000-\r\n"),
            ("GET", "1.1", "Accept-Encoding: gzip, deflate\r\n"), ("HEAD", "1.1", ""), ("HEAD", "1.0", ""),
        )
    ]
    now = [await _raw(port, request) for request in requests]
    monkeypatch.setattr(sound_loop, "_serve", before)
    then = [await _raw(port, request) for request in requests]
    assert len(asked) == 5, "die fünf GET kamen beim früheren Senden an (HEAD beantwortet Home Assistant selbst)"
    assert [head for head, _body in now] == [head for head, _body in then]
    assert [_print(body) for _head, body in now] == [_print(body) for _head, body in then]
    assert {head[0] for head, _body in then[-2:]} == {b"HTTP/1.1 405 Method Not Allowed", b"HTTP/1.0 405 Method Not Allowed"}
    head, body = now[0]
    assert head[0] == b"HTTP/1.1 200 OK" and _print(body) == _print(whole) and f"content-length: {len(whole)}".encode() in [line.lower() for line in head]
    assert not any(b"transfer-encoding" in line.lower() for line in head)


async def test_a_connection_is_usable_again_after_the_sound(hass: HomeAssistant, hass_client_no_auth) -> None:
    """Zwei Töne nacheinander über dieselbe Verbindung (Keep-Alive): die Länge stimmt, der zweite beginnt sauber."""
    await setup_alarm(hass)
    client = await hass_client_no_auth()
    reader, writer = await asyncio.open_connection("127.0.0.1", client.server.port)
    for milliseconds in (1500, 900):
        writer.write(f"GET {sound_loop.LOOP_URL_PATH}/{milliseconds}/siren.wav HTTP/1.1\r\nHost: x\r\n\r\n".encode())
        head = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), 10)
        length = int(re.search(rb"content-length: (\d+)", head, re.I)[1])
        assert _print(await asyncio.wait_for(reader.readexactly(length), 10)) == _print(render("siren", milliseconds))
    writer.close()


async def test_many_slow_speakers_never_hold_a_whole_file_each(hass: HomeAssistant, hass_client_no_auth, caplog) -> None:
    """
    Bis 2.39.1 lag je Verbindung die ganze Datei im Speicher (bis 8 MB), und die Adresse braucht keine Anmeldung. Jede Verbindung bekommt weiter ihren
    Ton (keine Obergrenze: sie wiese im Alarm einen Lautsprecher ab), auch wer erst spät liest, und ein Abbruch steht nie als Fehler im Log.
    """
    await setup_alarm(hass)
    client = await hass_client_no_auth()
    await (await client.get(f"{sound_loop.LOOP_URL_PATH}/1000/siren.wav")).read()
    loop = asyncio.get_running_loop()
    count, socks = 20, []
    caplog.clear()
    tracemalloc.start()
    try:
        for index in range(count):
            sock = socket.socket()
            socks.append(sock)
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 4096)
            sock.setblocking(False)
            await loop.sock_connect(sock, ("127.0.0.1", client.server.port))
            await loop.sock_sendall(sock, f"GET {sound_loop.LOOP_URL_PATH}/{170_000 + index}/siren.wav HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n".encode())
            received = await asyncio.wait_for(loop.sock_recv(sock, 1), 20)
        used, peak = tracemalloc.get_traced_memory()
        tracemalloc.stop()
        assert peak < count * 200_000, f"{used / count:.0f} Bytes je Verbindung, höchstens {peak / count:.0f}"
        # Der letzte liest jetzt erst: er bekommt seinen ganzen Ton
        parts = [received]
        while part := await asyncio.wait_for(loop.sock_recv(sock, 1 << 20), 20):
            parts.append(part)
        assert _print(b"".join(parts).partition(b"\r\n\r\n")[2]) == _print(render("siren", 170_000 + count - 1))
    finally:
        tracemalloc.stop()
        for sock in socks:
            sock.close()  # die übrigen brechen mitten im Ton ab
    await asyncio.sleep(0.1)
    assert [r.getMessage() for r in caplog.records if r.levelno >= logging.WARNING] == []
