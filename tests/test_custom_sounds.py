"""
Eigene Töne (1.39.0): hochladen, benennen, löschen, überall wählen, in der Sicherung.

Eine hochgeladene Datei ist Eingabe von aussen: sie wird nie anhand der Endung beurteilt, Grösse, Länge, Abtastrate und Anzahl sind begrenzt, nur
Administratoren dürfen hochladen, und ein Alarm klingt auch dann, wenn die Datei eines eigenen Tons fehlt.
"""

from __future__ import annotations

import asyncio
import base64
import importlib.util
import io
import json
import os
from pathlib import Path
import shutil
import sys
import subprocess
import wave

import aiohttp
import pytest
import voluptuous as vol
from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import async_mock_service

from custom_components.alarmageddon import backup, custom_sounds as cs, sound_loop
from custom_components.alarmageddon import workflow as wf
from custom_components.alarmageddon.const import (
    BACKUPS_STORE_KEY,
    CUSTOM_SOUNDS_STORE_KEY,
    DATA_CUSTOM_SOUNDS,
    DATA_PANEL,
    DATA_PLANS,
    DOMAIN,
    MAX_CUSTOM_SECONDS,
    MAX_CUSTOM_SOUNDS,
    MAX_UPLOAD_BYTES,
)
from custom_components.alarmageddon.panel import async_register_panel
from custom_components.alarmageddon.schemas import STEP_SCHEMAS

from .conftest import setup_alarm
from .test_alarm import settle

PLAYER = "media_player.wohnzimmer"
HAS_FFMPEG = shutil.which("ffmpeg") is not None


def make_wav(seconds: float = 1.0, rate: int = 22050, channels: int = 1, width: int = 2) -> bytes:
    frames = int(seconds * rate)
    out = io.BytesIO()
    with wave.open(out, "wb") as target:
        target.setnchannels(channels)
        target.setsampwidth(width)
        target.setframerate(rate)
        value = {1: b"\xc0", 2: b"\x00\x20", 3: b"\x00\x00\x20", 4: b"\x00\x00\x00\x20"}[width]
        target.writeframes(value * channels * frames)
    return out.getvalue()


async def upload(client, name: str, data: bytes, filename: str = "ton.wav"):
    form = aiohttp.FormData()
    form.add_field("name", name)
    form.add_field("file", data, filename=filename, content_type="application/octet-stream")
    return await client.post("/api/alarmageddon/sounds", data=form)


# ----- Umwandeln: die Eingabe ist nie vertrauenswürdig -----


@pytest.mark.parametrize(("channels", "width"), [(1, 2), (2, 2), (1, 1), (2, 1), (1, 3), (2, 3), (1, 4), (2, 4)])
def test_every_pcm_wav_becomes_mono_with_16_bit(channels: int, width: int) -> None:
    wav, seconds = cs.normalize_wav(make_wav(1.5, 22050, channels, width))
    with wave.open(io.BytesIO(wav)) as result:
        assert (result.getnchannels(), result.getsampwidth(), result.getframerate()) == (1, 2, 22050)
        assert result.getnframes() == int(1.5 * 22050)
    assert abs(seconds - 1.5) < 0.01


@pytest.mark.parametrize(
    ("data", "code"),
    [
        (make_wav(MAX_CUSTOM_SECONDS + 1, 8000), "too_long"),
        (make_wav(0.01, 22050), "too_short"),
        (make_wav(1, 96000), "rate"),
        (make_wav(1, 4000), "rate"),
        (b"RIFF\x00\x00\x00\x00WAVEfmt ", "invalid_sound"),
        (b"das ist keine Tondatei", "is_text"),
        (b"", "invalid_sound"),
    ],
    ids=["zu lang", "zu kurz", "Rate zu hoch", "Rate zu tief", "abgeschnitten", "Text", "leer"],
)
def test_a_file_that_is_not_a_usable_sound_is_refused(data: bytes, code: str) -> None:
    with pytest.raises(cs.SoundError) as err:
        cs.convert(data, None)
    assert err.value.code == code


def test_the_format_comes_from_the_content_and_never_from_the_ending() -> None:
    assert cs.sniff(make_wav()) == "wav"
    assert cs.sniff(b"ID3\x03\x00") == "mp3" and cs.sniff(b"\xff\xfb\x90\x00") == "mp3"
    assert cs.sniff(b"OggS\x00") == "ogg" and cs.sniff(b"fLaC\x00") == "flac" and cs.sniff(b"\x00\x00\x00\x18ftypM4A ") == "mov"
    assert cs.sniff(b"MZ\x90\x00 programm.exe") is None and cs.sniff(b"#EXTM3U\nhttp://...") is None
    with pytest.raises(cs.SoundError) as err:
        cs.convert(b"#EXTM3U\nhttp://example.invalid/stream", "/usr/bin/ffmpeg")
    assert err.value.code == "is_text", "Listen und Adressen werden nie an ffmpeg gegeben"


def test_without_ffmpeg_only_wav_is_possible() -> None:
    with pytest.raises(cs.SoundError) as err:
        cs.convert(b"ID3\x03\x00" + b"\x00" * 200, None)
    assert err.value.code == "ffmpeg_missing"


@pytest.mark.skipif(not HAS_FFMPEG, reason="ffmpeg fehlt")
@pytest.mark.parametrize("fmt", ["mp3", "ogg", "flac", "m4a"])
def test_other_formats_are_converted_by_ffmpeg(fmt: str) -> None:
    codec = {"mp3": "libmp3lame", "ogg": "libvorbis", "flac": "flac", "m4a": "aac"}[fmt]
    made = subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "sine=frequency=800:duration=1.2", "-c:a", codec, "-f", {"m4a": "ipod"}.get(fmt, fmt), "pipe:1"], capture_output=True, check=False)
    if made.returncode != 0 or not made.stdout:
        pytest.skip(f"ffmpeg kann {fmt} nicht schreiben")
    wav, seconds = cs.convert(made.stdout, shutil.which("ffmpeg"))
    with wave.open(io.BytesIO(wav)) as result:
        assert (result.getnchannels(), result.getsampwidth()) == (1, 2)
    assert 1.0 < seconds < 1.5


@pytest.mark.skipif(not HAS_FFMPEG, reason="ffmpeg fehlt")
def test_a_broken_or_too_long_file_for_ffmpeg_is_refused() -> None:
    with pytest.raises(cs.SoundError) as err:
        cs.convert(b"ID3\x03\x00" + b"\x01" * 500, shutil.which("ffmpeg"))
    assert err.value.code == "invalid_sound"
    long = subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "sine=duration=40", "-c:a", "flac", "-f", "flac", "pipe:1"], capture_output=True, check=False).stdout
    with pytest.raises(cs.SoundError) as err2:
        cs.convert(long, shutil.which("ffmpeg"))
    assert err2.value.code == "too_long"


def _fake_ffmpeg(monkeypatch: pytest.MonkeyPatch) -> dict:
    """ffmpeg durch eine Attrappe ersetzen, die Befehl und Zeitgrenze festhält und eine gültige WAV-Datei schreibt."""
    seen: dict = {}

    def run(command, **kwargs):
        seen["command"], seen["kwargs"] = list(command), kwargs
        Path(command[-1]).write_bytes(make_wav())
        return subprocess.CompletedProcess(command, 0, b"", b"")

    monkeypatch.setattr(cs.subprocess, "run", run)
    return seen


@pytest.mark.parametrize(("raw", "kind"), [(b"ID3\x03\x00" + b"\x00" * 50, "mp3"), (b"OggS" + b"\x00" * 50, "ogg"), (b"fLaC" + b"\x00" * 50, "flac")])
def test_ffmpeg_gets_the_format_from_the_content_and_a_time_limit(monkeypatch: pytest.MonkeyPatch, raw: bytes, kind: str) -> None:
    seen = _fake_ffmpeg(monkeypatch)
    cs.convert(raw, "/usr/bin/ffmpeg")
    command = seen["command"]
    assert command[command.index("-i") - 2:command.index("-i")] == ["-f", kind], "das Eingangsformat ist fest vorgegeben, ffmpeg raet nicht"
    assert seen["kwargs"]["timeout"] == cs.FFMPEG_TIMEOUT, "ohne Zeitgrenze koennte eine Datei ffmpeg endlos beschaeftigen"


def test_an_ffmpeg_that_takes_too_long_is_refused(monkeypatch: pytest.MonkeyPatch) -> None:
    def run(command, **kwargs):
        raise subprocess.TimeoutExpired(command, kwargs["timeout"])

    monkeypatch.setattr(cs.subprocess, "run", run)
    with pytest.raises(cs.SoundError) as err:
        cs.convert(b"OggS" + b"\x00" * 50, "/usr/bin/ffmpeg")
    assert err.value.code == "invalid_sound"


@pytest.mark.parametrize(
    ("raw", "code"),
    [
        (b"\xff\xd8\xff\xe0" + b"\x00" * 40, "is_image"),
        (b"\x89PNG\r\n\x1a\n" + b"\x00" * 40, "is_image"),
        (b"\x00\x00\x00\x18ftypheic" + b"\x00" * 40, "is_image"),  # HEIC-Foto vom iPhone, nicht M4A/MP4
        (b"%PDF-1.7\n" + b"\x00" * 40, "is_document"),
        ("Hallo Welt, das ist kein Ton\nÜmläute".encode(), "is_text"),
        (b"\x01\x02\x03\x04\x05\x06" * 20, "invalid_sound"),
    ],
    ids=["JPEG", "PNG", "HEIC", "PDF", "Text", "Unbekannt"],
)
def test_a_file_that_is_not_a_sound_says_what_it_is(raw: bytes, code: str) -> None:
    with pytest.raises(cs.SoundError) as err:
        cs.convert(raw, "/usr/bin/ffmpeg")
    assert err.value.code == code


def test_a_video_without_a_sound_track_is_named_so(monkeypatch: pytest.MonkeyPatch) -> None:
    def run(command, **kwargs):
        return subprocess.CompletedProcess(command, 1, b"", b"Output file does not contain any stream")

    monkeypatch.setattr(cs.subprocess, "run", run)
    with pytest.raises(cs.SoundError) as err:
        cs.convert(b"\x00\x00\x00\x18ftypisom" + b"\x00" * 40, "/usr/bin/ffmpeg")
    assert err.value.code == "no_audio"


async def test_an_unexpected_error_while_reading_a_file_is_reported_as_unreadable_and_logged(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture) -> None:
    await setup_alarm(hass)
    reg = hass.data[DATA_CUSTOM_SOUNDS]

    def boom(raw, ffmpeg):
        raise RuntimeError("kaputt")

    monkeypatch.setattr(cs, "convert", boom)
    with pytest.raises(cs.SoundError) as err:
        await reg.async_add("Test", make_wav(), None)
    assert err.value.code == "invalid_sound"
    assert "could not be read" in caplog.text, "der Grund steht im Protokoll von Home Assistant"


async def test_a_failure_while_saving_answers_with_a_readable_key_and_logs_it(hass: HomeAssistant, hass_client, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture) -> None:
    await setup_alarm(hass)
    reg = hass.data[DATA_CUSTOM_SOUNDS]

    def boom(self, key, wav):
        raise OSError("Platte voll")

    monkeypatch.setattr(type(reg), "_write", boom)
    client = await hass_client()
    form = aiohttp.FormData()
    form.add_field("name", "Test")
    form.add_field("file", make_wav(), filename="t.wav", content_type="audio/wav")
    resp = await client.post("/api/alarmageddon/sounds", data=form)
    assert resp.status == 500 and (await resp.json())["error"] == "server"
    assert "Saving an uploaded sound failed" in caplog.text


# ----- PyAV im eigenen Prozess (1.43.0) -----

HAS_AV = importlib.util.find_spec("av") is not None


@pytest.fixture(autouse=True)
def no_pyav_unless_asked(monkeypatch: pytest.MonkeyPatch) -> None:
    """Die bisherigen Tests prüfen den Weg über das Programm ffmpeg: dort gilt PyAV als nicht da; die Tests dieses Abschnitts schalten es ein."""
    monkeypatch.setattr(cs, "av_available", lambda: False)


def _with_pyav(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(cs, "av_available", lambda: True)


def _encode(fmt: str, seconds: float) -> bytes:
    """Eine Sinuskurve in diesem Format, mit PyAV erzeugt (nur im Test)."""
    import av  # noqa: PLC0415
    import numpy as np  # noqa: PLC0415

    codec, container = {"mp3": ("libmp3lame", "mp3"), "ogg": ("libopus", "ogg"), "flac": ("flac", "flac"), "m4a": ("aac", "ipod")}[fmt]
    rate = 48000  # Opus kennt 44100 nicht; libvorbis fehlt im Paket von PyAV 19
    buffer = io.BytesIO()
    with av.open(buffer, "w", format=container) as out:
        stream = out.add_stream(codec, rate=rate)
        stream.layout = "mono"
        total = int(rate * seconds)
        samples = (np.sin(np.arange(total) * 2 * np.pi * 800 / rate) * 12000).astype("int16")
        for start in range(0, total, 1024):
            frame = av.AudioFrame.from_ndarray(samples[start:start + 1024].reshape(1, -1), format="s16", layout="mono")
            frame.sample_rate = rate
            frame.pts = start
            for packet in stream.encode(frame):
                out.mux(packet)
        for packet in stream.encode(None):
            out.mux(packet)
    return buffer.getvalue()


@pytest.mark.skipif(not os.environ.get("GITHUB_ACTIONS"), reason="nur in der CI Pflicht")
def test_the_ci_has_pyav() -> None:
    """Ohne PyAV überspringen die nächsten Tests still (Review ALT-53); in der CI kommt es aus requirements_test.txt und requirements_test_current.txt."""
    assert HAS_AV


@pytest.mark.skipif(not HAS_AV, reason="PyAV fehlt")
@pytest.mark.parametrize("fmt", ["mp3", "ogg", "flac", "m4a"])
def test_pyav_converts_the_formats_without_the_ffmpeg_program(monkeypatch: pytest.MonkeyPatch, fmt: str) -> None:
    _with_pyav(monkeypatch)
    wav, seconds = cs.convert(_encode(fmt, 1.2), None)  # kein ffmpeg-Programm
    with wave.open(io.BytesIO(wav)) as result:
        assert (result.getnchannels(), result.getsampwidth()) == (1, 2)
    assert 1.0 < seconds < 1.5


@pytest.mark.skipif(not HAS_AV, reason="PyAV fehlt")
def test_pyav_stops_at_the_length_limit_and_a_broken_file_is_refused(monkeypatch: pytest.MonkeyPatch) -> None:
    _with_pyav(monkeypatch)
    with pytest.raises(cs.SoundError) as long_error:
        cs.convert(_encode("flac", 40), None)
    assert long_error.value.code == "too_long"
    with pytest.raises(cs.SoundError) as bad:
        cs.convert(b"ID3\x03\x00" + b"\x01" * 500, None)
    assert bad.value.code == "invalid_sound"


def _recorder(monkeypatch: pytest.MonkeyPatch, outcomes: list):
    """subprocess.run ersetzen: hält jeden Aufruf fest; `outcomes` je Aufruf: Rückgabecode, oder eine Ausnahme."""
    calls: list = []

    def run(command, **kwargs):
        calls.append((list(command), kwargs))
        outcome = outcomes[min(len(calls) - 1, len(outcomes) - 1)]
        if isinstance(outcome, Exception):
            raise outcome
        if outcome == 0:
            Path(command[-1] if cs.AV_SCRIPT not in command else command[command.index(cs.AV_SCRIPT) + 2]).write_bytes(make_wav())
        return subprocess.CompletedProcess(command, outcome, b"", b"")

    monkeypatch.setattr(cs.subprocess, "run", run)
    return calls


@pytest.mark.parametrize(("raw", "kind"), [(b"ID3\x03\x00" + b"\x00" * 50, "mp3"), (b"OggS" + b"\x00" * 50, "ogg"), (b"fLaC" + b"\x00" * 50, "flac")])
def test_pyav_runs_in_its_own_process_with_a_fixed_format_and_a_time_limit(monkeypatch: pytest.MonkeyPatch, raw: bytes, kind: str) -> None:
    """Eine kaputte Datei darf höchstens diesen Prozess abstürzen lassen, nie Home Assistant; das Format ist fest vorgegeben."""
    _with_pyav(monkeypatch)
    calls = _recorder(monkeypatch, [0])
    cs.convert(raw, None)
    command, kwargs = calls[0]
    assert command[0] == sys.executable and "-I" in command and command[command.index("-c") + 1] == cs.AV_SCRIPT, "eigener, abgeschotteter Prozess mit festem Skript"
    assert kind in command[5:], "das Eingangsformat ist fest vorgegeben"
    assert kwargs["timeout"] == cs.FFMPEG_TIMEOUT, "ohne Zeitgrenze könnte eine Datei den Wandler endlos beschäftigen"
    assert str(cs.MAX_CUSTOM_SECONDS + 1) in command, "die Länge ist begrenzt"


def test_a_crashing_or_hanging_pyav_process_means_an_unreadable_file_not_an_error_in_home_assistant(monkeypatch: pytest.MonkeyPatch) -> None:
    _with_pyav(monkeypatch)
    for outcome in (-11, 1, subprocess.TimeoutExpired("x", 30), OSError("kein Speicher")):  # Absturz, Fehler, Zeitüberschreitung, Start nicht möglich
        _recorder(monkeypatch, [outcome])
        with pytest.raises(cs.SoundError) as err:
            cs.convert(b"OggS" + b"\x00" * 50, None)
        assert err.value.code == "invalid_sound"


def test_a_file_without_a_sound_track_is_named_so_by_pyav(monkeypatch: pytest.MonkeyPatch) -> None:
    _with_pyav(monkeypatch)
    _recorder(monkeypatch, [cs.AV_EXIT_NO_AUDIO])
    with pytest.raises(cs.SoundError) as err:
        cs.convert(b"\x00\x00\x00\x18ftypisom" + b"\x00" * 40, None)
    assert err.value.code == "no_audio"


def test_an_unusable_pyav_falls_back_to_the_ffmpeg_program(monkeypatch: pytest.MonkeyPatch) -> None:
    """Ist `av` da, lässt sich aber nicht laden (andere Bauart, kaputt), gilt das Programm ffmpeg; ohne beides bleibt nur WAV."""
    _with_pyav(monkeypatch)
    calls = _recorder(monkeypatch, [cs.AV_EXIT_UNUSABLE, 0])
    cs.convert(b"OggS" + b"\x00" * 50, "/usr/bin/ffmpeg")
    assert [c[0][0] for c in calls] == [sys.executable, "/usr/bin/ffmpeg"]
    _recorder(monkeypatch, [cs.AV_EXIT_UNUSABLE])
    with pytest.raises(cs.SoundError) as err:
        cs.convert(b"OggS" + b"\x00" * 50, None)
    assert err.value.code == "ffmpeg_missing"


async def test_a_converter_is_available_with_pyav_or_with_the_ffmpeg_program(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(cs.shutil, "which", lambda _name: None)
    reg = cs.CustomSounds(hass)
    hass.data[DATA_CUSTOM_SOUNDS] = reg
    await reg.async_probe()
    assert not cs.converter_available(hass) and cs.ffmpeg_binary(hass) is None
    _with_pyav(monkeypatch)
    await reg.async_probe()
    assert cs.converter_available(hass)
    monkeypatch.setattr(cs, "av_available", lambda: False)
    monkeypatch.setattr(cs.shutil, "which", lambda _name: "/usr/bin/ffmpeg")
    await reg.async_probe()
    assert cs.converter_available(hass) and cs.ffmpeg_binary(hass) == "/usr/bin/ffmpeg"


async def test_the_converter_is_looked_up_once_at_setup_and_never_in_the_event_loop(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch) -> None:
    """
    2.16.0 (Prüfung der Einreichung bei HACS): find_spec("av") und which("ffmpeg") lesen das Dateisystem. Sie laufen einmal beim Start im
    Executor; die Übersicht (alle 30 Sekunden) und das Hochladen lesen nur den gemerkten Stand.
    """
    calls: list[str] = []
    monkeypatch.setattr(cs.shutil, "which", lambda name: calls.append(name) or "/usr/bin/ffmpeg")
    await setup_alarm(hass)
    assert calls == ["ffmpeg"] and hass.data[DATA_CUSTOM_SOUNDS].found_ffmpeg == "/usr/bin/ffmpeg"

    def forbidden(*_args, **_kwargs):
        raise AssertionError("file system lookup in the event loop")

    monkeypatch.setattr(cs.shutil, "which", forbidden)
    monkeypatch.setattr(cs, "av_available", forbidden)
    assert cs.converter_available(hass) and cs.ffmpeg_binary(hass) == "/usr/bin/ffmpeg"


async def test_a_failing_lookup_of_the_converter_never_stops_the_setup(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch, caplog) -> None:
    def broken() -> tuple[bool, str | None]:
        raise OSError("kaputt")

    monkeypatch.setattr(cs, "_probe", broken)
    entry = await setup_alarm(hass)
    assert entry.state.value == "loaded" and not cs.converter_available(hass)
    assert "Looking for a converter for custom sounds failed" in caplog.text


# ----- Hochladen (HTTP) -----


async def test_an_administrator_uploads_names_and_finds_the_sound(hass: HomeAssistant, hass_client, hass_ws_client) -> None:
    await setup_alarm(hass)
    client = await hass_client()
    reply = await upload(client, "  Haustür   Sirene ", make_wav(2.0))
    body = await reply.json()
    assert reply.status == 200 and body["sound"]["name"] == "Haustür Sirene" and body["sound"]["id"].startswith("custom_") and abs(body["sound"]["seconds"] - 2.0) < 0.05
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "alarmageddon/data"})
    data = (await ws.receive_json())["result"]
    assert [s["id"] for s in data["custom_sounds"]] == [body["sound"]["id"]] and data["custom_sound_limits"]["max"] == MAX_CUSTOM_SOUNDS
    assert (Path(hass.config.config_dir) / "alarmageddon_sounds" / f"{body['sound']['id']}.wav").exists()
    played = await client.get(body["sound"]["url"])
    assert played.status == 200 and played.content_type == "audio/wav" and (await played.read())[:4] == b"RIFF"


@pytest.mark.parametrize(
    ("name", "data", "status", "code"),
    [
        ("", make_wav(), 400, "name_invalid"),
        ("x" * 41, make_wav(), 400, "name_invalid"),
        ("Ton", b"kein Ton", 400, "is_text"),
        ("Ton", make_wav(MAX_CUSTOM_SECONDS + 5, 8000), 400, "too_long"),
        ("Ton", b"x" * (MAX_UPLOAD_BYTES + 10), 413, "too_big"),
    ],
    ids=["ohne Namen", "Name zu lang", "kein Ton", "zu lang", "zu gross"],
)
async def test_bad_uploads_are_refused_with_a_key(hass: HomeAssistant, hass_client, name: str, data: bytes, status: int, code: str) -> None:
    await setup_alarm(hass)
    reply = await upload(await hass_client(), name, data)
    assert reply.status == status and (await reply.json())["error"] == code
    assert hass.data[DATA_CUSTOM_SOUNDS].items == {}


async def test_a_huge_name_is_never_read_whole(hass: HomeAssistant, hass_client, monkeypatch) -> None:
    """
    Der Teil "name" wird nur bis zu einer kleinen Grenze gelesen (Review 2026-12-14, FILES-7): ohne Content-Length (chunked) las der Server ihn
    ganz in den Speicher und kürzte erst danach. Ein echter Name ist höchstens 40 Zeichen lang; die Antwort bleibt "name_invalid".
    """
    await setup_alarm(hass)
    read = {"name": 0}
    original = aiohttp.BodyPartReader.read_chunk

    async def counting(self, size=aiohttp.BodyPartReader.chunk_size):
        chunk = await original(self, size)
        if self.name == "name":
            read["name"] += len(chunk)
        return chunk

    monkeypatch.setattr(aiohttp.BodyPartReader, "read_chunk", counting)
    reply = await upload(await hass_client(), "x" * 1_000_000, make_wav())
    assert reply.status == 400 and (await reply.json())["error"] == "name_invalid"
    assert read["name"] < 64 * 1024
    assert hass.data[DATA_CUSTOM_SOUNDS].items == {}
    # Ein gewöhnlicher Name geht wie bisher durch
    good = await upload(await hass_client(), "Türglocke ä", make_wav())
    assert good.status == 200 and (await good.json())["sound"]["name"] == "Türglocke ä"


async def test_only_administrators_may_upload(hass: HomeAssistant, hass_client_no_auth, hass_read_only_access_token) -> None:
    await setup_alarm(hass)
    anonymous = await hass_client_no_auth()
    reply = await upload(anonymous, "Ton", make_wav())
    assert reply.status == 401
    reader = await anonymous.post("/api/alarmageddon/sounds", headers={"Authorization": f"Bearer {hass_read_only_access_token}"}, data=aiohttp.FormData())
    assert reader.status == 401
    assert hass.data[DATA_CUSTOM_SOUNDS].items == {}


async def test_names_are_unique_and_the_number_and_size_are_limited(hass: HomeAssistant, hass_client, monkeypatch) -> None:
    await setup_alarm(hass)
    client = await hass_client()
    assert (await upload(client, "Eins", make_wav())).status == 200
    taken = await upload(client, "eins", make_wav())
    assert taken.status == 400 and (await taken.json())["error"] == "name_taken"
    monkeypatch.setattr(cs, "MAX_CUSTOM_SOUNDS", 2)
    assert (await upload(client, "Zwei", make_wav())).status == 200
    many = await upload(client, "Drei", make_wav())
    assert many.status == 400 and (await many.json())["error"] == "too_many"
    monkeypatch.setattr(cs, "MAX_CUSTOM_SOUNDS", 20)
    monkeypatch.setattr(cs, "MAX_CUSTOM_TOTAL_BYTES", 60000)
    full = await upload(client, "Gross", make_wav(2.0))
    assert full.status == 400 and (await full.json())["error"] == "no_space"


# ----- Umbenennen und Löschen (WebSocket) -----


async def test_rename_and_delete_over_the_websocket(hass: HomeAssistant, hass_client, hass_ws_client) -> None:
    await setup_alarm(hass)
    client = await hass_client()
    one = (await (await upload(client, "Eins", make_wav())).json())["sound"]
    two = (await (await upload(client, "Zwei", make_wav())).json())["sound"]
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "alarmageddon/rename_sound", "sound_id": one["id"], "name": "Zwei"})
    assert (await ws.receive_json())["error"]["code"] == "name_taken"
    await ws.send_json({"id": 2, "type": "alarmageddon/rename_sound", "sound_id": one["id"], "name": "Garage"})
    reply = await ws.receive_json()
    assert reply["success"] and {s["name"] for s in reply["result"]["sounds"]} == {"Garage", "Zwei"}
    await ws.send_json({"id": 3, "type": "alarmageddon/delete_sound", "sound_id": two["id"]})
    reply = await ws.receive_json()
    assert reply["success"] and [s["id"] for s in reply["result"]["sounds"]] == [one["id"]]
    assert not (Path(hass.config.config_dir) / "alarmageddon_sounds" / f"{two['id']}.wav").exists()
    assert (await client.get(two["url"])).status == 404
    await ws.send_json({"id": 4, "type": "alarmageddon/delete_sound", "sound_id": two["id"]})
    assert (await ws.receive_json())["error"]["code"] == "not_found"
    await ws.send_json({"id": 5, "type": "alarmageddon/delete_sound", "sound_id": "../../etc/passwd"})
    assert (await ws.receive_json())["error"]["code"] == "not_found"


# ----- Abspielen -----


async def test_a_custom_sound_plays_in_every_kind_of_step_and_falls_back_when_its_file_is_missing(hass: HomeAssistant, hass_client, freezer) -> None:
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    hass.states.async_set(PLAYER, "idle")
    played = async_mock_service(hass, "media_player", "play_media")
    async_mock_service(hass, "media_player", "media_stop")
    entry = await setup_alarm(hass, workflows={"home": [{"type": "sound", "players": [PLAYER], "sound": "custom_aaaaaaaaaaaa", "duration": 5}]})
    client = await hass_client()
    sound = (await (await upload(client, "Mein Ton", make_wav(1.0))).json())["sound"]
    reg = hass.data[DATA_CUSTOM_SOUNDS]
    reg.items["custom_aaaaaaaaaaaa"] = reg.items.pop(sound["id"])
    (reg.dir / f"{sound['id']}.wav").rename(reg.dir / "custom_aaaaaaaaaaaa.wav")
    runner = entry.runtime_data.workflow
    assert await runner.async_run("home", test=True)
    await settle(hass)
    # 2.16.0: ein eigener Ton nur über die Adresse mit Anmeldung, der Lautsprecher bekommt sie signiert
    url = played[-1].data["media_content_id"]
    assert url.startswith("http://192.168.1.2:8123/api/alarmageddon/sound_loop/5000/custom_aaaaaaaaaaaa.wav?fallback=siren&authSig=")
    reply = await client.get(url.removeprefix("http://192.168.1.2:8123"))
    assert reply.status == 200
    with wave.open(io.BytesIO(await reply.read())) as result:
        assert abs(result.getnframes() / result.getframerate() - 5.0) < 0.05
    await runner.async_stop()
    # Datei weg (gelöscht oder nie zurückgespielt): der Alarm klingt trotzdem, mit dem Standardton der Art
    await reg.async_delete("custom_aaaaaaaaaaaa")
    played.clear()
    assert await runner.async_run("home", test=True)
    await settle(hass)
    assert played and played[-1].data["media_content_id"] == "http://192.168.1.2:8123/alarmageddon_loop/5000/siren.wav"
    assert (await client.get("/api/alarmageddon/sound_loop/5000/custom_aaaaaaaaaaaa.wav")).status == 404
    await runner.async_stop()


async def test_custom_sounds_are_only_served_with_authentication(hass: HomeAssistant, hass_client, hass_client_no_auth) -> None:
    """
    2.16.0 (Prüfung der Einreichung bei HACS): eigene Töne sind Dateien des Nutzers. Vorhören und Schleife nur mit Anmeldung (Kopf oder
    signierte Adresse); die mitgelieferten Töne bleiben ohne Anmeldung, und ein eigener Ton kommt nie über deren Adresse.
    """
    await setup_alarm(hass)
    sound = (await (await upload(await hass_client(), "Mein Ton", make_wav(1.0))).json())["sound"]
    anonymous = await hass_client_no_auth()
    assert (await anonymous.get(sound["url"])).status == 401
    assert (await anonymous.get(f"/api/alarmageddon/sound_loop/5000/{sound['id']}.wav")).status == 401
    assert (await anonymous.get(f"/alarmageddon_loop/5000/{sound['id']}.wav")).status == 404
    assert (await anonymous.get("/alarmageddon_loop/5000/siren.wav")).status == 200
    signed = sound_loop.loop_url(hass, "", sound["id"], 5)
    assert (await anonymous.get(signed)).status == 200
    other = signed.replace("/5000/", "/6000/")
    assert (await anonymous.get(other)).status == 401  # die Signatur gilt nur für genau diese Adresse
    assert sound_loop.loop_url(hass, "", "siren", 5) == "/alarmageddon_loop/5000/siren.wav"


async def test_the_signed_address_is_short_lived_and_signed_for_the_content_user(hass: HomeAssistant) -> None:
    """Gültig für das Stück und SIGNED_MARGIN_SECONDS, nie länger; signiert mit dem Inhaltsbenutzer von Home Assistant, nie mit dem Zugang einer Person."""
    import jwt  # noqa: PLC0415
    from homeassistant.components.http.auth import STORAGE_KEY  # noqa: PLC0415

    await setup_alarm(hass)
    url = sound_loop.loop_url(hass, "http://ha:8123", "custom_aaaaaaaaaaaa", 180)
    token = url.split("authSig=")[1]
    claims = jwt.decode(token, options={"verify_signature": False})
    assert claims["exp"] - claims["iat"] == 180 + sound_loop.SIGNED_MARGIN_SECONDS
    assert claims["iss"] == hass.data[STORAGE_KEY] and claims["path"] == "/api/alarmageddon/sound_loop/180000/custom_aaaaaaaaaaaa.wav"
    # Auch während einer WebSocket-Verbindung (Testlauf aus dem Panel): nie der Zugang des Administrators, immer der Inhaltsbenutzer
    from types import SimpleNamespace  # noqa: PLC0415

    from homeassistant.components.websocket_api import current_connection  # noqa: PLC0415

    token = current_connection.set(SimpleNamespace(refresh_token_id="token_of_a_person"))
    try:
        url = sound_loop.loop_url(hass, "", "custom_aaaaaaaaaaaa", 5)
    finally:
        current_connection.reset(token)
    assert jwt.decode(url.split("authSig=")[1], options={"verify_signature": False})["iss"] == hass.data[STORAGE_KEY]


async def test_a_custom_sound_whose_address_cannot_be_signed_plays_the_default_sound(hass: HomeAssistant, hass_client, monkeypatch: pytest.MonkeyPatch, caplog) -> None:
    """Scheitert das Signieren, klingt der Standardton der Schrittart: ein Alarm bleibt nie stumm."""
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    hass.states.async_set(PLAYER, "idle")
    played = async_mock_service(hass, "media_player", "play_media")
    async_mock_service(hass, "media_player", "media_stop")
    entry = await setup_alarm(hass, workflows={"home": [{"type": "sound", "players": [PLAYER], "sound": "custom_aaaaaaaaaaaa", "duration": 5}]})
    sound = (await (await upload(await hass_client(), "Mein Ton", make_wav(1.0))).json())["sound"]
    reg = hass.data[DATA_CUSTOM_SOUNDS]
    reg.items["custom_aaaaaaaaaaaa"] = reg.items.pop(sound["id"])
    (reg.dir / f"{sound['id']}.wav").rename(reg.dir / "custom_aaaaaaaaaaaa.wav")

    def broken(*_args, **_kwargs):
        raise KeyError("no content user")

    monkeypatch.setattr(sound_loop, "async_sign_path", broken)
    runner = entry.runtime_data.workflow
    assert await runner.async_run("home", test=True)
    await settle(hass)
    assert played and played[-1].data["media_content_id"] == "http://192.168.1.2:8123/alarmageddon_loop/5000/siren.wav"
    assert "could not be signed; the default sound siren plays instead" in caplog.text
    await runner.async_stop()


@pytest.mark.parametrize(("kind", "fallback"), [("chime", "tone_pip"), ("dechime", "off_fall"), ("prealarm", "pre_beep"), ("sound", "siren")])
async def test_every_kind_has_its_own_fallback_sound(hass: HomeAssistant, kind: str, fallback: str) -> None:
    entry = await setup_alarm(hass)
    runner = entry.runtime_data.workflow
    assert runner._sound("custom_bbbbbbbbbbbb", {"prealarm": "pre_beep", "chime": "tone_pip", "dechime": "off_fall"}.get(kind, "siren"))[0] == fallback
    assert runner._sound("kein_ton", "siren") is None and runner._sound("siren", "tone_pip")[0] == "siren"


def test_the_schema_takes_custom_ids_only_in_the_known_form_and_the_watchdog_allows_for_their_length() -> None:
    for kind, extra in (("sound", {}), ("chime", {}), ("dechime", {}), ("prealarm", {})):
        step = {"type": kind, "players": [PLAYER], "sound": "custom_0123456789ab", **extra}
        assert STEP_SCHEMAS[kind](step)["sound"] == "custom_0123456789ab"
        for bad in ("custom_xyz", "custom_0123456789abc", "../siren", "CUSTOM_0123456789AB", "custom_"):
            with pytest.raises(vol.Invalid):
                STEP_SCHEMAS[kind]({**step, "sound": bad})
    assert wf.step_budget({"type": "sound", "sound": "custom_0123456789ab", "duration": 10}) >= 10 + MAX_CUSTOM_SECONDS


# ----- Sicherung -----


async def test_a_backup_carries_the_custom_sounds_and_restores_them(hass: HomeAssistant, hass_client) -> None:
    entry = await setup_alarm(hass, workflows={"home": [{"type": "sound", "players": [PLAYER], "sound": "siren", "duration": 5}]})
    client = await hass_client()
    sound = (await (await upload(client, "Haus", make_wav(1.0))).json())["sound"]
    data = await backup.async_export(hass, "1.39.0")
    items = data["settings"]["custom_sounds"]
    assert [i["id"] for i in items] == [sound["id"]] and base64.b64decode(items[0]["wav"])[:4] == b"RIFF"
    checked = backup.validate(data, hass)
    assert [i["id"] for i in checked["custom_sounds"]] == [sound["id"]]
    reg = hass.data[DATA_CUSTOM_SOUNDS]
    await reg.async_delete(sound["id"])
    result = await backup.async_restore(hass, checked)
    assert result["sounds"] == 1 and reg.has(sound["id"]) and reg.items[sound["id"]]["name"] == "Haus"
    assert (await client.get(sound["url"])).status == 200
    await backup.async_restore(hass, checked)  # nochmal: nichts doppelt, nichts überschrieben
    assert len(reg.items) == 1 and entry.title == "Haus"


async def test_a_restore_ignores_files_that_are_not_sounds(hass: HomeAssistant) -> None:
    await setup_alarm(hass)
    reg = hass.data[DATA_CUSTOM_SOUNDS]
    bad = [{"id": "custom_111111111111", "name": "Müll", "wav": base64.b64encode(b"nur Text").decode()},
           {"id": "custom_222222222222", "name": "Kein Base64", "wav": "***"},
           {"id": "../x", "name": "Pfad", "wav": base64.b64encode(make_wav()).decode()}]
    checked = cs.valid_backup_sounds(bad)
    assert [i["id"] for i in checked] == ["custom_111111111111", "custom_222222222222"]
    assert await reg.async_import(checked) == [] and reg.items == {}


async def test_a_restored_sound_with_a_long_name_that_is_taken_comes_back_under_a_free_name(hass: HomeAssistant, hass_client) -> None:
    """
    Review 2026-12-14, FILES-10: ein Ton mit 40 Zeichen langem Namen, den es schon gibt (andere Kennung). Bis 2.17.x schnitt das Anhängen der
    Kennung den Namen wieder auf denselben zurück, der Ton fehlte still. Auch der Name mit Kennung kann vergeben sein.
    """
    await setup_alarm(hass)
    client = await hass_client()
    long = "Sirene im Erdgeschoss, Flur und Treppen!"
    assert len(long) == 40
    await upload(client, long, make_wav(0.5))
    await upload(client, f"{long[:33].rstrip()} (aaaa)", make_wav(0.5))
    reg = hass.data[DATA_CUSTOM_SOUNDS]
    wav = base64.b64encode(make_wav(0.5)).decode()
    items = cs.valid_backup_sounds([{"id": "custom_00000000aaaa", "name": long, "wav": wav}, {"id": "custom_00000000bbbb", "name": "kurz", "wav": wav}])
    assert await reg.async_import(items) == ["custom_00000000aaaa", "custom_00000000bbbb"]
    name = reg.items["custom_00000000aaaa"]["name"]
    assert len(name) <= 40 and name.endswith("(aaaa-2)") and name.startswith("Sirene im Erdgeschoss")
    assert reg.items["custom_00000000bbbb"]["name"] == "kurz"


def test_a_backup_entry_that_is_too_big_is_dropped(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(cs, "MAX_UPLOAD_BYTES", 90)
    big = {"id": "custom_333333333333", "name": "Gross", "wav": "A" * 400}
    small = {"id": "custom_444444444444", "name": "Klein", "wav": "A" * 40}
    assert [i["id"] for i in cs.valid_backup_sounds([big, small])] == ["custom_444444444444"]


def test_a_backup_entry_without_a_name_gets_a_neutral_one() -> None:
    """Review 2026-12-14 FILES-15: kein deutsches Wort fest im Code; Englisch ist die Grundsprache."""
    item = {"id": "custom_555555555555", "name": "   ", "wav": "A" * 40}
    assert cs.valid_backup_sounds([item])[0]["name"] == "Sound"


async def test_the_backups_in_the_integration_keep_each_sound_once(hass: HomeAssistant, hass_client, hass_storage) -> None:
    await setup_alarm(hass)
    sound = (await (await upload(await hass_client(), "Haus", make_wav(1.0))).json())["sound"]
    first = await backup.async_create_backup(hass, "1.39.0", "eins")
    second = await backup.async_create_backup(hass, "1.39.0", "zwei")
    # Je Backup eine eigene Datei, der Ton liegt einmal daneben (nach Prüfsumme)
    files = [hass_storage[f"alarmageddon.backup.{b['id']}"]["data"] for b in (first, second)]
    assert len([k for k in hass_storage if k.startswith("alarmageddon.backup_blob.")]) == 1 and all("wav" not in s for b in files for s in b["data"]["settings"]["custom_sounds"])
    assert BACKUPS_STORE_KEY not in hass_storage
    got = await backup.async_get_backup(hass, first["id"])
    assert [s["id"] for s in got["settings"]["custom_sounds"]] == [sound["id"]] and got["settings"]["custom_sounds"][0]["wav"]
    await backup.async_delete_backup(hass, first["id"])
    assert len([k for k in hass_storage if k.startswith("alarmageddon.backup_blob.")]) == 1
    await backup.async_delete_backup(hass, second["id"])
    assert [k for k in hass_storage if k.startswith("alarmageddon.backup_blob.")] == []


async def test_loading_forgets_entries_whose_file_is_gone(hass: HomeAssistant, hass_client) -> None:
    await setup_alarm(hass)
    sound = (await (await upload(await hass_client(), "Haus", make_wav())).json())["sound"]
    reg = hass.data[DATA_CUSTOM_SOUNDS]
    (reg.dir / f"{sound['id']}.wav").unlink()
    await reg.async_load()
    assert reg.items == {}


@pytest.mark.parametrize(
    "damaged",
    [{"seconds": "abc", "size": 3}, {"seconds": 1.0, "size": [1]}, {"seconds": {}, "size": "x"}, {"seconds": "inf", "size": "inf"}],
    ids=["Text", "Liste", "Wörterbuch", "unendlich"],
)
async def test_a_damaged_entry_takes_neither_the_panel_nor_the_other_sounds_with_it(hass: HomeAssistant, hass_storage, damaged: dict) -> None:
    """Review LOG-24: eine unlesbare Zahl im Verzeichnis gilt wie eine fehlende; Panel, Plan und die übrigen Töne laden."""
    bad, good = "custom_0123456789ab", "custom_0123456789ac"
    hass_storage[CUSTOM_SOUNDS_STORE_KEY] = {"version": 1, "minor_version": 1, "key": CUSTOM_SOUNDS_STORE_KEY, "data": {"sounds": {
        bad: {"name": "Beschädigt", **damaged}, good: {"name": "Gut", "seconds": 2.5, "size": 7},
    }}}
    folder = Path(hass.config.path("alarmageddon_sounds"))
    folder.mkdir(exist_ok=True)
    for key in (bad, good):
        (folder / f"{key}.wav").write_bytes(b"x")
    await setup_alarm(hass)
    assert hass.data.get(DATA_PANEL) and hass.data.get(DATA_PLANS) is not None
    reg = hass.data[DATA_CUSTOM_SOUNDS]
    assert reg.length(good) == 2.5 and {item["name"] for item in reg.listing()} == {"Beschädigt", "Gut"}
    json.dumps(reg.listing(), allow_nan=False)  # nie "Infinity": der Browser könnte die Antwort nicht lesen


async def test_a_failing_directory_of_sounds_never_stops_the_panel(hass: HomeAssistant, hass_ws_client, monkeypatch: pytest.MonkeyPatch) -> None:
    """Review LOG-24: scheitert das Laden der eigenen Töne ganz, gibt es Panel, Übersicht, Backup und Selbsttest trotzdem."""
    async def boom(self) -> None:
        raise RuntimeError("kaputt")

    monkeypatch.setattr(cs.CustomSounds, "async_load", boom)
    await setup_alarm(hass)
    assert hass.data.get(DATA_PANEL) and hass.data.get(DATA_PLANS) is not None
    client = await hass_ws_client(hass)
    for command in ("data", "export", "selftest_run"):
        await client.send_json_auto_id({"type": f"{DOMAIN}/{command}"})
        assert (await client.receive_json())["success"], command


async def test_sounds_that_could_not_be_read_once_come_back_with_the_next_reload(hass: HomeAssistant, hass_client, monkeypatch: pytest.MonkeyPatch) -> None:
    """Review LOG-24: ein vorübergehender Lesefehler beim Start kostet die eigenen Töne nur bis zum nächsten Neuladen, nie bis zum Neustart."""
    load, tries, views = cs.CustomSounds.async_load, [], []

    async def fails_twice(self) -> None:
        tries.append(1)
        if len(tries) <= 2:
            raise OSError("kurz nicht lesbar")
        await load(self)

    monkeypatch.setattr(cs.CustomSounds, "async_load", fails_twice)
    entry = await setup_alarm(hass)
    assert hass.data.get(DATA_PANEL) and hass.data.get(DATA_CUSTOM_SOUNDS) is None
    assert await hass.config_entries.async_reload(entry.entry_id)  # die Datei ist noch nicht lesbar: kein Fehler, der nächste versucht es wieder
    await hass.async_block_till_done()
    assert hass.data.get(DATA_PANEL) and hass.data.get(DATA_CUSTOM_SOUNDS) is None and len(tries) == 2
    register = hass.http.register_view
    monkeypatch.setattr(hass.http, "register_view", lambda view: (views.append(type(view).__name__), register(view)))
    # Zwei Anlagen laden zugleich: die Adressen der Töne werden trotzdem nur einmal angemeldet
    await asyncio.gather(async_register_panel(hass), async_register_panel(hass))
    assert hass.data.get(DATA_CUSTOM_SOUNDS) is not None and len(tries) == 3
    assert sorted(views) == ["CustomSoundView", "SoundUploadView"]
    assert (await upload(await hass_client(), "Haus", make_wav())).status == 200
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert len(tries) == 3 and len(views) == 2, "geladen ist geladen: kein weiterer Versuch"


def test_forgetting_a_sound_clears_its_data(hass: HomeAssistant, tmp_path) -> None:
    """Dieselbe Datei mit anderem Inhalt und gleichem Zeitstempel: ohne das Vergessen käme der alte Ton."""
    path = tmp_path / "custom_aaaaaaaaaaaa.wav"
    path.write_bytes(make_wav(1.0))
    stamp = path.stat()
    first = b"".join(sound_loop.prepare("custom_aaaaaaaaaaaa", 1000, path).blocks())
    path.write_bytes(make_wav(1.0).replace(b"\x00\x20" * 100, b"\x00\x10" * 100))
    os.utime(path, ns=(stamp.st_atime_ns, stamp.st_mtime_ns))
    assert b"".join(sound_loop.prepare("custom_aaaaaaaaaaaa", 1000, path).blocks()) == first
    sound_loop.forget(hass, "custom_aaaaaaaaaaaa")
    assert b"".join(sound_loop.prepare("custom_aaaaaaaaaaaa", 1000, path).blocks()) != first


async def test_two_uploads_at_the_same_time_never_share_a_name_or_exceed_the_limit(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch) -> None:
    """
    Code-Review 1.63.0: Anzahl, Name und Platz werden vor dem Umwandeln geprüft, das dauern kann. Zwei gleichzeitige Uploads sahen bis 1.62.0 beide
    dieselbe Lage: zwei Töne mit demselben Namen, oder einer über der Höchstzahl. Jetzt kommt ein Upload nach dem anderen.
    """
    import asyncio
    import time

    await setup_alarm(hass)
    reg = hass.data[DATA_CUSTOM_SOUNDS]
    real = cs.convert

    def slow(raw, ffmpeg):
        time.sleep(0.2)  # im Executor: beide Umwandlungen liefen sonst nebeneinander
        return real(raw, ffmpeg)

    monkeypatch.setattr(cs, "convert", slow)
    results = await asyncio.gather(reg.async_add("Sirene", make_wav(), None), reg.async_add("sirene", make_wav(), None), return_exceptions=True)
    assert [type(r).__name__ for r in results].count("dict") == 1, results
    assert [r.code for r in results if isinstance(r, cs.SoundError)] == ["name_taken"]
    assert [item["name"] for item in reg.items.values()] in (["Sirene"], ["sirene"])
    monkeypatch.setattr(cs, "MAX_CUSTOM_SOUNDS", 2)
    results = await asyncio.gather(reg.async_add("Gong", make_wav(), None), reg.async_add("Glocke", make_wav(), None), return_exceptions=True)
    assert len(reg.items) == 2
    assert [r.code for r in results if isinstance(r, cs.SoundError)] == ["too_many"]


# ----- Datei fehlt zur Laufzeit (2.17.4, Review 2026-12-14, FILES-2) -----


async def _sound_with_lost_file(hass: HomeAssistant, hass_client) -> tuple[str, object]:
    """Ein eigener Ton, dessen Eintrag bleibt, dessen Datei aber bei laufendem Home Assistant verschwindet."""
    await setup_alarm(hass)
    client = await hass_client()
    sound = (await (await upload(client, "Mein Ton", make_wav(1.0))).json())["sound"]
    reg = hass.data[DATA_CUSTOM_SOUNDS]
    (reg.dir / f"{sound['id']}.wav").unlink()
    return sound["id"], client


async def test_a_lost_file_plays_the_default_sound_of_the_step(hass: HomeAssistant, hass_client_no_auth, hass_client) -> None:
    """Bis 2.17.3 bekam der Lautsprecher einen Fehler (HTTP 500) und blieb still; jetzt spielt der Standardton der Schrittart in der Länge."""
    sound_id, _client = await _sound_with_lost_file(hass, hass_client)
    anonymous = await hass_client_no_auth()
    signed = sound_loop.loop_url(hass, "", sound_id, 5, "pre_beep")
    reply = await anonymous.get(signed)
    assert reply.status == 200
    with wave.open(io.BytesIO(await reply.read())) as result:
        assert abs(result.getnframes() / result.getframerate() - 5.0) < 0.05
    # Ohne Rückfall in der Adresse: "nicht gefunden", nie ein Serverfehler
    assert (await anonymous.get(sound_loop.loop_url(hass, "", sound_id, 5))).status == 404


@pytest.mark.parametrize("size", [44, 45], ids=["nur der Kopf", "ein halber Wert"])
async def test_a_cut_off_file_plays_the_default_sound_of_the_step(hass: HomeAssistant, hass_client, size: int) -> None:
    """Review LOG-23: eine WAV-Datei ohne einen einzigen Wert ist beschädigt; der Lautsprecher bekommt den Standardton, nie einen Serverfehler."""
    await setup_alarm(hass)
    reg, client = hass.data[DATA_CUSTOM_SOUNDS], await hass_client()
    sound = (await (await upload(client, "Haus", make_wav())).json())["sound"]
    reg.path(sound["id"]).write_bytes(make_wav()[:size])
    sound_loop.forget(hass, sound["id"])
    reply = await client.get(f"{sound_loop.CUSTOM_LOOP_URL_PATH}/2000/{sound['id']}.wav?fallback=siren")
    assert reply.status == 200 and await reply.read() == b"".join(sound_loop.prepare("siren", 2000).blocks())
    assert (await client.get(f"{sound_loop.CUSTOM_LOOP_URL_PATH}/2000/{sound['id']}.wav")).status == 404


async def test_the_fallback_is_signed_and_only_a_built_in_sound(hass: HomeAssistant, hass_client_no_auth, hass_client) -> None:
    sound_id, _client = await _sound_with_lost_file(hass, hass_client)
    anonymous = await hass_client_no_auth()
    signed = sound_loop.loop_url(hass, "", sound_id, 5, "siren")
    # Der Rückfall gehört zur Signatur: geändert gilt die Adresse nicht mehr
    assert (await anonymous.get(signed.replace("fallback=siren", "fallback=pre_beep"))).status == 401
    # Nur ein mitgelieferter Ton, nie ein freier Wert
    assert "fallback" not in sound_loop.loop_url(hass, "", sound_id, 5, "../../etc/passwd")
    client = await hass_client()
    assert (await client.get(f"/api/alarmageddon/sound_loop/5000/{sound_id}.wav?fallback=gibt_es_nicht")).status == 404


async def test_the_self_test_finds_a_lost_file(hass: HomeAssistant, hass_client) -> None:
    """Bis 2.17.3 blieb der Selbsttest grün, weil er nur den Eintrag sah."""
    from custom_components.alarmageddon.const import DATA_SELFTEST

    await setup_alarm(hass)
    client = await hass_client()
    sound = (await (await upload(client, "Mein Ton", make_wav(1.0))).json())["sound"]
    hass.states.async_set(PLAYER, "idle")
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    entry = hass.config_entries.async_entries("alarmageddon")[0]
    hass.config_entries.async_update_entry(entry, options={**entry.options, "workflows": {"home": [{"type": "sound", "players": [PLAYER], "sound": sound["id"], "duration": 5}]}})
    await hass.async_block_till_done()
    selftest = hass.data[DATA_SELFTEST]
    reg = hass.data[DATA_CUSTOM_SOUNDS]

    def missing() -> bool:
        selftest.async_run()
        return any(item.get("code") == "sound_missing" for item in selftest.config.values())

    assert not missing()
    (reg.dir / f"{sound['id']}.wav").unlink()
    assert await reg.async_check_files() is True
    assert missing()
    assert await reg.async_check_files() is False


async def test_the_self_test_looks_at_the_files_on_its_own(hass: HomeAssistant, hass_client) -> None:
    """Der Takt des Selbsttests sieht im Executor nach; findet er eine fehlende Datei, prüft er gleich neu (ohne auf den Abstand zu warten)."""
    from datetime import timedelta

    from homeassistant.util import dt as dt_util
    from pytest_homeassistant_custom_component.common import async_fire_time_changed

    from custom_components.alarmageddon.const import DATA_SELFTEST, SELFTEST_TICK

    await setup_alarm(hass)
    client = await hass_client()
    sound = (await (await upload(client, "Mein Ton", make_wav(1.0))).json())["sound"]
    hass.states.async_set(PLAYER, "idle")
    await hass.config.async_update(internal_url="http://192.168.1.2:8123")
    entry = hass.config_entries.async_entries("alarmageddon")[0]
    hass.config_entries.async_update_entry(entry, options={**entry.options, "workflows": {"home": [{"type": "sound", "players": [PLAYER], "sound": sound["id"], "duration": 5}]}})
    await hass.async_block_till_done()
    selftest = hass.data[DATA_SELFTEST]
    selftest.async_run()
    assert not any(item.get("code") == "sound_missing" for item in selftest.config.values())
    (hass.data[DATA_CUSTOM_SOUNDS].dir / f"{sound['id']}.wav").unlink()
    assert selftest.started
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=SELFTEST_TICK + 1))
    await hass.async_block_till_done(wait_background_tasks=True)
    assert any(item.get("code") == "sound_missing" for item in selftest.config.values())
