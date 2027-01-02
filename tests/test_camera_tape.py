"""
Mitschnitt (2.59.0): das Video einer Kamera unverändert, ohne Dekodieren. Der Teiler, der Ring aus Bildgruppen im Rad, ein Bild je Vollbild, der Rückfall auf
den bisherigen Weg, der Film eines Alarms, PastVision im Live-Fenster als Video und die Bilder für Geräte, die das Video nicht abspielen.
"""

from __future__ import annotations

import asyncio
from datetime import timedelta
import os
from pathlib import Path
import shutil
import subprocess
from types import SimpleNamespace

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from custom_components.alarmageddon import camera_fetch as cf, camera_hold as ch, camera_store as store, camera_tape as ct, cameras as cams, past_vision as pv
from custom_components.alarmageddon.const import CAMERA_FILM_URL, CAMERA_HELD_URL, DATA_CAMERA_FFMPEG, DATA_CAMERA_HOLDS, DATA_CAMERA_IMAGES, DOMAIN
from custom_components.alarmageddon.past_vision import PastVision

from .camera_helpers import ENTRANCE, HALL, JPEG, add_cameras, assign, run_for, setup_cameras
from .conftest import FRONT_DOOR
from .tape_helpers import AVC, MJPEG, PAT, camera, packet, pmt, stream, video
from .test_alarm import call, settle
from .test_past_vision import smj
from .test_security import ws

EPOCH = dt_util.utc_from_timestamp(0)


@pytest.fixture(autouse=True)
def quick(monkeypatch) -> None:
    """Die Pausen des Rads in Hundertstelsekunden statt Sekunden, und aus jedem Vollbild ein Bild."""
    monkeypatch.setattr(pv, "CAMERA_LINGER", 0.05)
    monkeypatch.setattr(pv, "CAMERA_OFF_RETRY", 0.02)
    monkeypatch.setattr(pv, "TAPE_LOOK", 0.02)
    monkeypatch.setattr(pv, "CAMERA_TAPE_KEY_EVERY", 0.0)
    monkeypatch.setattr(pv, "CAMERA_TAPE_KEY_IDLE", 0.0)
    monkeypatch.setattr(pv, "TAPE_RATE", 0.3)


@pytest.fixture
def taped(monkeypatch):
    """Kameras mit Videostrom: `taped(...)` wie tape_helpers.camera; jedes Vollbild wird ein Bild mit seiner Nummer. Gibt die Liste der Vollbilder zurück."""
    decoded: list[bytes] = []

    async def key_image(binary: str, data: bytes, quality: int = 5) -> bytes:
        decoded.append(data)
        return JPEG + len(decoded).to_bytes(4, "big")

    def start(**options):
        monkeypatch.setattr(pv, "async_tape", camera(**options))
        return decoded

    monkeypatch.setattr(pv, "async_key_image", key_image)
    return start


VISIONS: list[PastVision] = []


@pytest.fixture(autouse=True)
async def tidy():
    """Am Ende eines Tests dreht kein Rad mehr: sonst räumt erst Home Assistant sie ab, mitten in ihrem Aufräumen."""
    VISIONS.clear()
    yield
    tasks = [wheel.task for vision in VISIONS for wheel in vision.wheels.values() if wheel.task is not None]
    for task in tasks:
        task.cancel()
    await asyncio.gather(*tasks, return_exceptions=True)


async def vision_of(hass: HomeAssistant) -> tuple[PastVision, dict]:
    fakes = await add_cameras(hass)
    await setup_cameras(hass, cameras=[])
    VISIONS.append(PastVision(hass, hass.data[DATA_CAMERA_IMAGES]))
    return VISIONS[-1], fakes


# ----- Der Teiler -----


def test_the_splitter_finds_images_and_keyframes() -> None:
    """Aus dem Strom werden Bilder mit ihrer Zeit; fertig ist eines erst, wenn das nächste beginnt. Die Beschreibung des Stroms nennt das Format."""
    data = stream((10.0, True), (10.04, False), (10.08, False), (10.12, True), (10.16, False))
    splitter = ct.Splitter()
    units = splitter.feed(data)
    assert [(round(u.at, 2), u.key) for u in units] == [(10.0, True), (10.04, False), (10.08, False), (10.12, True)]
    assert splitter.codec == "hevc" and splitter.psi == PAT + pmt() and round(splitter.last, 2) == 10.16
    assert all(len(u.data) % 188 == 0 and u.data[0] == 0x47 for u in units) and b"".join(u.data for u in units) + splitter.flush().data == data[376:]
    assert splitter.flush() is None  # nichts bleibt liegen
    assert ct.Splitter().feed(stream((0, True), kind=AVC)) == [] and ct.scan(stream((0, True), kind=AVC)).codec == "avc"


@pytest.mark.parametrize("size", [1, 97, 188, 500, 4096])
def test_the_splitter_takes_the_stream_in_any_pieces(size: int) -> None:
    """ffmpeg liefert, wie es ihm passt: mitten im Paket, viele Pakete zugleich. Das Ergebnis ist dasselbe."""
    data = stream(*((n / 25, n % 5 == 0) for n in range(30)))
    whole, pieces = ct.Splitter(), ct.Splitter()
    expected = whole.feed(data)
    found = [unit for start in range(0, len(data), size) for unit in pieces.feed(data[start:start + size])]
    assert found == expected and len(found) == 29 and sum(u.key for u in found) == 6 and pieces.flush() == whole.flush()


def test_the_time_in_the_stream_runs_on_after_26_hours() -> None:
    """Die Zeit im MPEG-TS läuft nach 26,5 Stunden über. Für die Uhr der Verbindung läuft sie weiter, sonst spränge jedes Bild einen Tag zurück."""
    turn = 2**33 / 90000
    splitter = ct.Splitter()
    units = splitter.feed(stream((turn - 0.08, True), (turn - 0.04, False), (turn + 0.0, False), (turn + 0.04, False), (turn + 0.08, True)))
    assert [round(b.at - a.at, 2) for a, b in zip(units, units[1:])] == [0.04, 0.04, 0.04] and round(splitter.last - units[0].at, 2) == 0.16
    assert round(ct.near(0.04, turn + 12.0) - turn, 2) == 0.04 and ct.near(5.0, 6.0) == 5.0  # ein zweites ffmpeg zählt den Überlauf nicht mit


@pytest.mark.parametrize(("data", "code"), [
    (stream((0, True), kind=MJPEG), "no_tape"),  # ein Format, das kein Browser aus einer MP4-Datei abspielt
    (b"\x47" + bytes(187) + b"\x00" * 188, "failed"),  # kein MPEG-TS
    (packet(0x1FFF, bytes(184)) * 4100, "no_tape"),  # nie eine Beschreibung
    (PAT + pmt() + video(0, True, size=20_000), "failed"),  # ein Bild ohne Ende
])
def test_a_stream_that_cannot_be_taped(data: bytes, code: str, monkeypatch) -> None:
    monkeypatch.setattr(ct, "_UNIT_MAX", 16_000)  # im Alltag 8 MB
    with pytest.raises(cf.CameraError) as err:
        ct.Splitter().feed(data)
    assert err.value.code == code
    assert ct.scan(data) is None


def test_what_belongs_together_becomes_one_film() -> None:
    """Nach einem Abriss beginnt die Zeit im Strom neu: dort endet ein Film, und der nächste beginnt."""
    assert ct.runs([(100.0, 5.0), (103.0, 8.0), (106.0, 11.0)]) == [[0, 1, 2]]
    assert ct.runs([(100.0, 5.0), (103.0, 8.0), (109.0, 1.4), (112.0, 4.4)]) == [[0, 1], [2, 3]]
    assert ct.runs([(100.0, 5.0), (103.0, 8.0), (109.0, 11.0)]) == [[0, 1], [2]]  # drei Sekunden fehlen
    assert ct.runs([]) == [] and ct.runs([(1.0, 1.0)]) == [[0]]
    found = ct.scan(stream(*((10 + n / 20, n == 0) for n in range(60))))
    assert found.units == 60 and round(found.seconds, 2) == 3.0  # das letzte Bild zählt mit


# ----- ffmpeg -----


def option(command: list[str], name: str) -> str:
    return command[command.index(name) + 1]


def test_the_tape_copies_and_never_decodes() -> None:
    command = ct.tape_command("ffmpeg", "rtsp://user:geheim@10.0.0.5/live", "udp")
    assert option(command, "-c") == "copy" and option(command, "-f") == "mpegts" and command[-1] == "-" and "-vf" not in command and "-c:v" not in command
    assert option(command, "-i") == "rtsp://user:geheim@10.0.0.5/live" and command.count("rtsp://user:geheim@10.0.0.5/live") == 1
    assert option(command, "-rtsp_transport") == "udp" and option(command, "-allowed_media_types") == "video" and "-an" in command
    assert "nobuffer" not in " ".join(command)  # sonst verwirft ffmpeg, was es beim Untersuchen gelesen hat: der Mitschnitt begänne später
    assert option(ct.tape_command("ffmpeg", "rtsp://x", "-y"), "-rtsp_transport") == "tcp"  # eine unbekannte Angabe der Kamera wird nie zum Argument
    assert "-rtsp_transport" not in ct.tape_command("ffmpeg", "http://x", None)
    assert "-use_wallclock_as_timestamps" not in command and option(ct.tape_command("ffmpeg", "rtsp://x", None, wallclock=True), "-use_wallclock_as_timestamps") == "1"


def test_the_other_calls_of_ffmpeg() -> None:
    key = ct.key_command("ffmpeg", 7)
    assert option(key, "-i") == "pipe:0" and option(key, "-frames:v") == "1" and option(key, "-q:v") == "7" and "min(1920,iw)" in option(key, "-vf")
    film = ct.mp4_command("ffmpeg", "hevc", "/x/tmp.mp4")
    assert option(film, "-c") == "copy" and option(film, "-tag:v") == "hvc1" and "+faststart" in film and film[-1] == "/x/tmp.mp4" and "-vf" not in film
    assert "-tag:v" not in ct.mp4_command("ffmpeg", "avc", "/x/tmp.mp4")  # die Marke gilt nur für H.265: ohne sie spielt Safari es nicht
    joined = ct.concat_command("ffmpeg", "hevc", "/tmp/list.txt", "/x/tmp.mp4")
    assert option(joined, "-f") == "concat" and option(joined, "-i") == "/tmp/list.txt" and option(joined, "-c") == "copy" and option(joined, "-tag:v") == "hvc1"
    frames = ct.frames_command("ffmpeg", "/x/1_2.hevc.mp4", 0.25)
    assert option(frames, "-i") == "/x/1_2.hevc.mp4" and "floor(t/0.250)" in option(frames, "-vf") and frames[-2:] == ["smjpeg", "-"] and option(frames, "-threads") == "2"
    viewer = ct.viewer_command("ffmpeg", 1.0)
    assert "-copyts" in viewer and option(viewer, "-i") == "pipe:0" and "floor(t/1.000)" in option(viewer, "-vf") and "nobuffer" not in " ".join(viewer)


def test_a_quote_in_the_path_never_ends_the_name(tmp_path) -> None:
    """Die Liste der Dateien für ffmpeg: ein Hochkomma im Pfad der Konfiguration beendete sonst den Namen, und der Rest gälte als Anweisung."""
    listing = Path(ct._write_list([tmp_path / "o'brien" / "1_2.hevc.mp4", tmp_path / "b.mp4"]))
    try:
        assert listing.read_text().splitlines() == [f"file '{tmp_path}/o'\\''brien/1_2.hevc.mp4'", f"file '{tmp_path}/b.mp4'"]
    finally:
        listing.unlink()


@pytest.fixture
def ffmpeg(hass: HomeAssistant, tmp_path):
    """
    Ein nachgebautes ffmpeg: merkt sich seine Argumente. Schreibt es eine Datei (letztes Argument), legt es dort ab, wie viele Bytes es bekam; sonst gibt es
    die vorbereitete Ausgabe und wartet danach (`hold`) oder endet.
    """
    out, script = tmp_path / "out", tmp_path / "ffmpeg"

    def prepare(data: bytes = b"", hold: bool = False, code: int = 0, timed: bool = True) -> SimpleNamespace:
        out.write_bytes(data)
        known = "  E smjpeg          Loki SDL MJPEG" if timed else "  E mpjpeg          MIME multipart JPEG"
        script.write_text(f'#!/bin/sh\ncase " $* " in *" -muxers "*) echo "{known}"; exit 0;; esac\nprintf "%s\\n" "$*" >> {tmp_path}/args\necho $$ > {tmp_path}/pid\nfor last; do :; done\n'
                          f'case "$last" in -) cat {out}; {"exec sleep 30" if hold else f"exit {code}"};; *) wc -c > "$last"; exit {code};; esac\n')
        script.chmod(0o755)
        hass.data["ffmpeg"] = SimpleNamespace(binary=str(script))
        hass.data.pop(DATA_CAMERA_FFMPEG, None)
        return SimpleNamespace(args=tmp_path / "args", binary=str(script), pid=tmp_path / "pid")

    return prepare


def streams(fake, monkeypatch, source: str | None = "rtsp://user:geheim@10.0.0.5/live") -> None:
    async def stream_source():
        return source

    monkeypatch.setattr(fake, "stream_source", stream_source, raising=False)


async def test_the_tape_delivers_until_nobody_reads(hass: HomeAssistant, ffmpeg, monkeypatch, caplog) -> None:
    """Der Mitschnitt kommt in Stücken, bis niemand mehr liest: dann endet ffmpeg. Die Adresse mit dem Passwort steht nie im Log."""
    fakes = await add_cameras(hass)
    streams(fakes[HALL], monkeypatch)
    data = stream((0, True), (0.04, False))
    run = ffmpeg(data, hold=True)
    tape = ct.async_tape(hass, HALL)
    assert await anext(tape) == data
    assert "-c copy -f mpegts" in run.args.read_text() and "rtsp://user:geheim@10.0.0.5/live" in run.args.read_text()
    pid = int(run.pid.read_text())
    os.kill(pid, 0)  # läuft
    await tape.aclose()
    with pytest.raises(ProcessLookupError):
        os.kill(pid, 0)
    assert "geheim" not in caplog.text


@pytest.mark.parametrize(("source", "hold", "code"), [("rtsp://x", False, "failed"), (None, True, "no_film"), ("file:///config/secrets.yaml", True, "no_film"), ("-f lavfi", True, "no_film")])
async def test_a_tape_that_ends_or_has_no_address(hass: HomeAssistant, ffmpeg, monkeypatch, source, hold, code) -> None:
    fakes = await add_cameras(hass)
    streams(fakes[HALL], monkeypatch, source)
    run = ffmpeg(b"", hold=hold)
    with pytest.raises(cf.CameraError) as err:
        await anext(ct.async_tape(hass, HALL))
    assert err.value.code == code and (source == "rtsp://x" or not run.args.exists())  # nur eine Adresse im Netz erreicht ffmpeg


async def test_a_tape_that_stalls_ends_soon(hass: HomeAssistant, ffmpeg, monkeypatch) -> None:
    fakes = await add_cameras(hass)
    streams(fakes[HALL], monkeypatch)
    monkeypatch.setattr(ct, "CAMERA_FILM_START", 5)
    monkeypatch.setattr(ct, "CAMERA_FILM_STALL", 0.1)
    ffmpeg(stream((0, True)), hold=True)
    tape = ct.async_tape(hass, HALL)
    await anext(tape)
    began = asyncio.get_running_loop().time()
    with pytest.raises(cf.CameraError) as err:
        await anext(tape)
    assert err.value.code == "timeout" and asyncio.get_running_loop().time() - began < 2


async def test_without_ffmpeg_there_is_no_tape(hass: HomeAssistant, monkeypatch) -> None:
    fakes = await add_cameras(hass)
    streams(fakes[HALL], monkeypatch)
    hass.data["ffmpeg"] = SimpleNamespace(binary="/gibt/es/nicht")
    with pytest.raises(cf.CameraError) as err:
        await anext(ct.async_tape(hass, HALL))
    assert err.value.code == "no_film"
    with pytest.raises(cf.CameraError):
        await ct.async_key_image("/gibt/es/nicht", b"x")
    assert not await ct.async_mp4("/gibt/es/nicht", "hevc", [b"x"], Path("/gibt/es/nicht.mp4"))


async def test_a_keyframe_becomes_an_image(hass: HomeAssistant, ffmpeg, monkeypatch) -> None:
    run = ffmpeg(JPEG + b"1")
    assert await ct.async_key_image(run.binary, stream((0, True))) == JPEG + b"1" and "-frames:v 1" in run.args.read_text()
    ffmpeg(b"<html>kein Bild</html>" + b" " * 20)
    with pytest.raises(cf.CameraError) as err:
        await ct.async_key_image(run.binary, stream((0, True)))
    assert err.value.code == "failed"
    monkeypatch.setattr(ct, "CAMERA_TIMEOUT", 0.2)
    ffmpeg(b"", hold=True)
    with pytest.raises(cf.CameraError) as err:
        await ct.async_key_image(run.binary, stream((0, True)))
    assert err.value.code == "timeout"


async def test_a_film_is_written_without_decoding(hass: HomeAssistant, ffmpeg, tmp_path) -> None:
    run = ffmpeg()
    target = tmp_path / "film.mp4"
    assert await ct.async_mp4(run.binary, "hevc", [b"a" * 10, b"b" * 5], target) and int(target.read_text()) == 15
    assert "-c copy -tag:v hvc1" in run.args.read_text()
    assert await ct.async_concat(hass, run.binary, "avc", [tmp_path / "1.mp4", tmp_path / "2.mp4"], target) and "-f concat" in run.args.read_text()
    assert not list(Path("/tmp").glob("alarmageddon-*.txt")) or all(p.stat().st_mtime < target.stat().st_mtime - 60 for p in Path("/tmp").glob("alarmageddon-*.txt"))
    ffmpeg(code=1)
    assert not await ct.async_mp4(run.binary, "hevc", [b"a"], target)


async def test_images_from_a_film(hass: HomeAssistant, ffmpeg) -> None:
    """Bilder aus einem Film, jedes mit seiner Zeit. Endet ffmpeg mitten in einem Bild oder kann es die Zeit nicht mitgeben, ist es ein Fehler."""
    run = ffmpeg(smj((0, JPEG + b"1"), (500, JPEG + b"2"), (1000, JPEG + b"3")))
    assert [(s.at, s.data[-1:]) async for s in ct.async_frames(hass, run.binary, Path("/x/film.mp4"), 0.5)] == [(0.0, b"1"), (0.5, b"2"), (1.0, b"3")]
    assert "-i /x/film.mp4" in run.args.read_text() and "floor(t/0.500)" in run.args.read_text()
    for data, timed in ((smj((0, JPEG + b"1"))[:-10], True), (b"", True), (smj((0, JPEG)), False)):
        run = ffmpeg(data, timed=timed)
        with pytest.raises(cf.CameraError):
            _ = [s async for s in ct.async_frames(hass, run.binary, Path("/x/film.mp4"), 0.5)]


# ----- Das Rad mit Mitschnitt -----


async def test_the_wheel_tapes_the_video_and_keeps_the_last_seconds(hass: HomeAssistant, taped, monkeypatch) -> None:
    """Wer Video verlangt, bekommt den Mitschnitt: ein Ring aus Bildgruppen, ein Bild je Vollbild, und keine einzige Anfrage nach einem Standbild."""
    monkeypatch.setattr(pv, "CAMERA_TAPE_GOP", 0.3)
    vision, fakes = await vision_of(hass)
    decoded = taped()
    vision.want("a", HALL, 0.02, keep=0.5, video=True)
    await run_for(1.5)
    wheel = vision.wheels[HALL]
    now = dt_util.utcnow()
    assert vision.taping(HALL) and vision.turning(HALL) and wheel.codec == "hevc" and fakes[HALL].calls == 0
    gops = list(wheel.gops)
    # Jede Bildgruppe beginnt mit der Beschreibung und einem Vollbild, dauert 0,1 s, und sie schliessen lückenlos aneinander an
    assert all(g.data.startswith(PAT + pmt()) and ct.scan(g.data).units == 5 and round(g.seconds, 2) == 0.1 for g in gops)
    assert all(abs((b.when - a.when).total_seconds() - a.seconds) < 0.03 for a, b in zip(gops, gops[1:]))
    # Nur die letzten Sekunden bleiben (dazu höchstens die Reserve einer Bildgruppe), und der Speicher zählt mit
    assert 4 <= len(gops) and (now - gops[0].when).total_seconds() < 0.5 + 0.3 + 0.25
    assert wheel.gops_size == sum(len(g.data) for g in gops) and wheel.memory == wheel.size + wheel.gops_size + wheel.parts_size
    # Ein Bild je Vollbild, mit der Zeit seiner Aufnahme (nicht der des Dekodierens)
    frames = vision.since(HALL, EPOCH)
    assert len(frames) >= 4 and len(decoded) >= len(frames) and all(d.startswith(PAT + pmt()) and ct.scan(d).units == 1 for d in decoded)
    assert {f.when for f in frames} <= {g.when for g in gops} | {wheel.opened}
    assert vision.gap(HALL) is None  # der Takt der Bilder sagt nichts mehr: der Film ist ein Video
    assert 10_000 < wheel.rate < 40_000 and vision.video_rate() == wheel.rate  # so viel sendet die nachgebaute Kamera: 50 Bilder zu 376 Bytes je Sekunde


async def test_a_broken_piece_never_counts_as_what_the_camera_sends(hass: HomeAssistant, taped, monkeypatch) -> None:
    """
    Meldung des Nutzers 2027-01-02: "Rund 21 GB Video je Kamera und Alarm". Nach einem Abriss bleibt eine angefangene Bildgruppe: ein grosses Vollbild, im
    Strom wenige Hundertstelsekunden lang. Gemessen wird darum nach der Uhr, über eine ganze Weile, und vorher gar nicht.
    """
    monkeypatch.setattr(pv, "TAPE_RATE", 0.5)
    vision, _fakes = await vision_of(hass)
    big = 400_000

    async def tape(hass, entity_id: str, wallclock: bool = False):
        yield PAT + pmt() + video(10.0, key=True, size=big)
        await asyncio.sleep(0.01)
        yield video(10.017, size=300) + video(10.034, size=300)
        await asyncio.sleep(0.05)
        raise cf.CameraError("failed")

    monkeypatch.setattr(pv, "async_tape", tape)
    vision.want("a", HALL, 0.02, keep=5, video=True, urgent=True)
    await run_for(0.1, lambda: len(vision.wheels[HALL].gops) >= 1)
    wheel = vision.wheels[HALL]
    (first, *_rest) = wheel.gops
    assert len(first.data) / first.seconds > 20_000_000 and wheel.rate == 0 and vision.video_rate() == 0  # so viel ergäbe das Bruchstück für sich
    taped()
    await run_for(1.3, lambda: wheel.rate > 0)
    assert 0 < wheel.rate < 40_000


def test_only_real_films_tell_how_much_space_video_needs(hass: HomeAssistant) -> None:
    """Die Schätzung im Panel nimmt die Filme, die es gibt, aber nie ein Bruchstück von Sekundenbruchteilen."""
    found = store.CameraImages(hass)
    piece, film = store.Clip(0, "mp4", 400_000, None, 34, "hevc"), store.Clip(5000, "mp4", 3_000_000, None, 10_000, "hevc")
    found.clips = {"E": {KEY: {"flur": [piece]}}}
    assert found.usage()["video"] == 0
    found.clips["E"][KEY]["flur"].append(film)
    assert found.usage()["video"] == 300_000


async def test_while_only_pastvision_waits_few_images_are_made(hass: HomeAssistant, taped, monkeypatch) -> None:
    """
    Jedes Bild aus einem Vollbild kostet Rechenzeit. Solange nur PastVision bereitsteht, sieht sie niemand: dann entsteht selten eines. Wartet jemand auf ein
    Bild (Prüfung, Testbild, Kachel) oder läuft ein Alarm, aus jedem Vollbild. Der Mitschnitt selbst ist immer vollständig.
    """
    monkeypatch.setattr(pv, "CAMERA_TAPE_KEY_IDLE", 0.5)
    monkeypatch.setattr(pv, "CAMERA_TAPE_KEY_HURRY", 0.3)
    vision, _fakes = await vision_of(hass)
    decoded = taped()
    vision.want("a", HALL, 0.02, keep=30, video=True)
    await run_for(1.1)
    wheel = vision.wheels[HALL]
    assert 2 <= len(decoded) <= 4 and len(wheel.gops) >= 8  # ein Vollbild alle 0,1 s, aber nur alle 0,5 s ein Bild
    # Jemand wartet auf ein Bild von jetzt: es kommt mit dem nächsten Vollbild, und eine Weile danach aus jedem
    before = len(decoded)
    frame = await vision.async_next(HALL, dt_util.utcnow(), 1)
    assert frame is not None and (dt_util.utcnow() - frame.when).total_seconds() < 0.3
    await run_for(0.25)
    assert len(decoded) - before >= 3
    await run_for(0.5)  # niemand wartet mehr
    before = len(decoded)
    await run_for(0.4)
    assert len(decoded) - before <= 2
    # Im Alarm aus jedem Vollbild
    vision.want("b", HALL, 0.02, urgent=True, video=True)
    before = len(decoded)
    await run_for(0.4)
    assert len(decoded) - before >= 3
    assert all(abs((b.when - a.when).total_seconds() - a.seconds) < 0.03 for a, b in zip(wheel.gops, list(wheel.gops)[1:]))


async def test_what_the_tape_hands_out(hass: HomeAssistant, taped) -> None:
    """Nach einem Zeitpunkt, mit der Bildgruppe, die in ihn hineinreicht, und mit der laufenden: so beginnt ein Film mit einem Vollbild und reicht bis jetzt."""
    vision, _fakes = await vision_of(hass)
    taped()
    vision.want("a", HALL, 0.02, keep=30, video=True)
    await run_for(0.5)
    wheel = vision.wheels[HALL]
    gops = list(wheel.gops)
    middle = gops[2].when + timedelta(seconds=0.05)
    assert [g.when for g in vision.tape(HALL, middle)] == [g.when for g in gops[3:]]
    assert [g.when for g in vision.tape(HALL, middle, reaching=True)][0] == gops[2].when
    with_open = vision.tape(HALL, middle, with_open=True)
    assert len(with_open) == len(gops[3:]) + 1 and with_open[-1].when == wheel.opened and with_open[-1].data.startswith(PAT + pmt()) and ct.scan(with_open[-1].data).units == len(wheel.parts)
    kept = vision.tape_kept(HALL, dt_util.utcnow())
    assert [g.when for g in kept] == [g.when for g in gops] + [wheel.opened]
    assert vision.tape("camera.unbekannt", EPOCH) == [] and vision.tape_kept("camera.unbekannt", dt_util.utcnow()) == []
    # Ein Rad, das nicht zurückschaut (nur die Aufnahme eines Alarms), hält für PastVision nichts bereit
    vision.want("b", ENTRANCE, 0.02, video=True, urgent=True)
    await run_for(0.4, lambda: bool(vision.tape(ENTRANCE, EPOCH)))
    assert vision.tape(ENTRANCE, EPOCH) and vision.tape_kept(ENTRANCE, dt_util.utcnow()) == []


async def test_without_the_wish_for_video_nothing_is_taped(hass: HomeAssistant, taped) -> None:
    """Das Live-Bild allein oder eine Anlage ohne die Einstellung: der bisherige Weg, keine Verbindung für den Mitschnitt."""
    vision, fakes = await vision_of(hass)
    seen: list = []
    taped(seen=seen)
    vision.want("a", HALL, 0.02, keep=0.3)
    await run_for(0.3)
    assert seen == [] and fakes[HALL].calls >= 3 and not vision.taping(HALL) and not vision.wheels[HALL].gops and vision.gap(HALL) is not None


async def test_the_tape_ends_when_nobody_wants_video_any_more(hass: HomeAssistant, taped) -> None:
    vision, fakes = await vision_of(hass)
    seen: list = []
    taped(seen=seen)
    vision.want("a", HALL, 0.02, keep=0.3, video=True)
    vision.want("b", HALL, 0.02, keep=0.3)
    await run_for(0.3)
    assert vision.taping(HALL) and fakes[HALL].calls == 0 and vision.gap(HALL) is None
    vision.release("a", HALL)
    await run_for(0.3)
    assert fakes[HALL].calls >= 3 and len(seen) == 1  # wieder einzelne Bilder, und keine zweite Verbindung
    assert not vision.taping(HALL) and vision.gap(HALL) is not None  # und das Panel erfährt es: der Takt der Bilder zählt wieder
    vision.release("b", HALL)
    await run_for(0.3)
    assert HALL not in vision.wheels


@pytest.mark.parametrize(("options", "why"), [({"kind": MJPEG}, "codec"), ({"keys": False}, "keyframes"), ({"gop": 10_000}, "keyframes")])
async def test_a_camera_that_cannot_be_taped_goes_the_old_way(hass: HomeAssistant, taped, monkeypatch, caplog, options, why) -> None:
    """
    Ein Format, das kein Browser abspielt, keine Vollbilder oder zu seltene: sofort der bisherige Weg (Kacheln, Prüfung und Meldung leben von den Bildern),
    und der Mitschnitt kommt für Stunden nicht wieder an die Reihe.
    """
    monkeypatch.setattr(pv, "CAMERA_TAPE_GOP", 0.2)
    vision, fakes = await vision_of(hass)
    seen: list = []
    taped(seen=seen, **options)
    vision.want("a", HALL, 0.02, keep=0.3, video=True)
    await run_for(0.8, lambda: fakes[HALL].calls >= 3)
    wheel = vision.wheels[HALL]
    assert len(seen) == 1 and fakes[HALL].calls >= 3 and not vision.taping(HALL) and vision.turning(HALL)
    assert wheel.no_tape_until - asyncio.get_running_loop().time() > pv.CAMERA_TAPE_RETRY - 60
    # Das Rad sagt, woran es liegt (das Panel zeigt es), und das Log nennt es einmal
    assert vision.video_off(HALL) == why and caplog.text.count(f"The video of {HALL} cannot be recorded ({why})") == 1


async def test_a_camera_without_a_video_stream_is_no_warning(hass: HomeAssistant, monkeypatch, caplog) -> None:
    """
    Kein Videostrom ist der Normalfall vieler Kameras: einzelne Bilder wie immer, der Grund steht bereit, aber nichts im Log. Fehlt ffmpeg, steht es da.
    Die Adresse des Stroms mit ihrem Passwort steht nie im Log.
    """
    vision, fakes = await vision_of(hass)
    vision.want("a", HALL, 0.02, keep=0.3, video=True)
    await run_for(0.3, lambda: fakes[HALL].calls >= 3)
    assert vision.video_off(HALL) == "source" and fakes[HALL].calls >= 3 and "cannot be recorded" not in caplog.text
    streams(fakes[ENTRANCE], monkeypatch)
    hass.data["ffmpeg"] = SimpleNamespace(binary="/gibt/es/nicht")
    vision.want("a", ENTRANCE, 0.02, keep=0.3, video=True)
    await run_for(0.3, lambda: fakes[ENTRANCE].calls >= 3)
    assert vision.video_off(ENTRANCE) == "ffmpeg" and f"The video of {ENTRANCE} cannot be recorded (ffmpeg)" in caplog.text and "geheim" not in caplog.text
    assert vision.video_off("camera.unbekannt") == ""


async def test_a_tape_that_keeps_failing_steps_aside_for_a_while(hass: HomeAssistant, taped, monkeypatch) -> None:
    """Dreimal kein einziges Vollbild: der bisherige Weg übernimmt. Danach kommt der Mitschnitt wieder an die Reihe, jedes Mal nach längerer Zeit."""
    monkeypatch.setattr(pv, "CAMERA_FILM_RETRY", 0.4)
    vision, fakes = await vision_of(hass)
    seen: list = []
    taped(seen=seen, count=0)
    vision.want("a", HALL, 0.02, keep=0.3, video=True, urgent=True)
    await run_for(0.3, lambda: fakes[HALL].calls >= 3)
    assert len(seen) == pv.FILM_TRIES and fakes[HALL].calls >= 3 and not vision.taping(HALL)
    assert vision.wheels[HALL].tape_off == 0.4 and vision.video_off(HALL) == "failed"
    taped(seen=seen)  # die Kamera ist wieder da
    await run_for(0.5, lambda: vision.taping(HALL))
    assert vision.taping(HALL) and vision.wheels[HALL].tape_off == 0.0 and vision.video_off(HALL) == ""


async def test_a_tape_that_ran_reconnects(hass: HomeAssistant, taped) -> None:
    """Ein Mitschnitt, der lief und abriss: gleich wieder er, nicht der bisherige Weg. Was er schon hat, bleibt, auch die angefangene Bildgruppe."""
    vision, fakes = await vision_of(hass)
    seen: list = []
    taped(seen=seen, count=13)
    vision.want("a", HALL, 0.02, keep=30, video=True, urgent=True)
    await run_for(0.8, lambda: len(seen) >= 3)
    wheel = vision.wheels[HALL]
    assert len(seen) >= 3 and fakes[HALL].calls == 0
    # 13 Bilder je Verbindung: zwei ganze Bildgruppen und eine angefangene. Das allerletzte Bild fehlt: ob es ganz ankam, weiss niemand (seine Länge steht
    # nicht im Strom), und ein halbes Bild gehört in keinen Film
    sizes = [ct.scan(g.data).units for g in wheel.gops]
    assert sizes[:3] == [5, 5, 2] and sizes[3:6] == [5, 5, 2]
    # Endet der Mitschnitt ganz (hier: diese Kamera lässt sich nicht mehr mitschneiden), liegt auch die angefangene Bildgruppe im Ring, nichts hängt offen
    taped(count=13, end="no_tape")
    await run_for(0.5, lambda: not vision.taping(HALL))
    assert not vision.taping(HALL) and wheel.parts == [] and wheel.parts_size == 0 and ct.scan(wheel.gops[-1].data).units == 2


async def test_images_that_cannot_be_made_end_the_tape(hass: HomeAssistant, taped, monkeypatch) -> None:
    """Aus den Vollbildern wird kein Bild (ein Video, das dieses ffmpeg nicht lesen kann): der Mitschnitt taugt für diese Kamera nicht."""
    vision, fakes = await vision_of(hass)
    taped()

    async def broken(binary, data, quality=5):
        raise cf.CameraError("failed")

    monkeypatch.setattr(pv, "async_key_image", broken)
    vision.want("a", HALL, 0.02, keep=0.3, video=True)
    await run_for(1.0, lambda: fakes[HALL].calls >= 3)
    assert fakes[HALL].calls >= 3 and not vision.taping(HALL) and vision.video_off(HALL) == "image"


async def test_a_camera_that_is_switched_off_is_not_taped(hass: HomeAssistant, taped, monkeypatch) -> None:
    vision, _fakes = await vision_of(hass)
    seen: list = []
    taped(seen=seen)
    vision.want("a", HALL, 0.02, keep=0.3, video=True)
    await run_for(0.3)
    monkeypatch.setattr(pv, "is_off", lambda _hass, _entity_id: True)
    await run_for(0.3)
    count = len(seen)
    await run_for(0.3)
    assert not vision.turning(HALL) and len(seen) == count  # keine neue Verbindung, solange sie aus ist


async def test_memory_is_limited_and_time_goes_first(hass: HomeAssistant, taped, monkeypatch) -> None:
    """Wird der Arbeitsspeicher knapp, fällt vom Mitschnitt die älteste Zeit weg, nie ein Stück aus der Mitte; die letzten Bildgruppen bleiben immer."""
    vision, _fakes = await vision_of(hass)
    taped()
    monkeypatch.setattr(pv, "ring_total", lambda: 12_000)
    vision.want("a", HALL, 0.02, keep=30, video=True)
    await run_for(0.8)
    wheel = vision.wheels[HALL]
    gops = list(wheel.gops)
    assert pv.TAPE_MIN <= len(gops) <= 6 and wheel.memory <= 12_000 + 3000
    assert all(abs((b.when - a.when).total_seconds() - a.seconds) < 0.03 for a, b in zip(gops, gops[1:]))


async def test_a_running_film_makes_way_for_the_tape(hass: HomeAssistant, taped, monkeypatch) -> None:
    """Läuft für das Live-Bild schon der Film (er dekodiert), und jemand verlangt Video: der Mitschnitt übernimmt."""
    vision, fakes = await vision_of(hass)
    taped()

    async def film(*_args):
        while True:
            yield cf.Shot(JPEG + b"F", None)
            await asyncio.sleep(0.02)

    monkeypatch.setattr(pv, "async_film", film)
    monkeypatch.setattr(pv, "stills_from_stream", lambda _hass, _entity_id: True)
    vision.want("view", HALL, 0.02)
    vision.wheels[HALL].watched_until = asyncio.get_running_loop().time() + 30
    await run_for(0.2)
    assert vision.wheels[HALL].filmed and not vision.taping(HALL)
    vision.want("a", HALL, 0.02, keep=0.3, video=True)
    await run_for(0.3, lambda: vision.taping(HALL))
    assert vision.taping(HALL) and fakes[HALL].calls == 0


# ----- Live-Bild aus dem Mitschnitt -----


class FakeViewer:
    """Ein Dekoder, der jedes Bild des Mitschnitts sofort als Bild zurückgibt (mit seiner Zeit im Strom)."""

    made: list["FakeViewer"] = []

    def __init__(self, hass, binary, every, on_shot) -> None:
        self.on_shot, self.every, self.ended, self.behind, self.shot_at, self.fed, self.stopped = on_shot, every, False, False, 0.0, [], False
        FakeViewer.made.append(self)

    def start(self, psi, units=()) -> None:
        self.psi, self.primed = psi, list(units)

    def feed(self, unit) -> None:
        self.fed.append(unit)
        self.shot_at = asyncio.get_running_loop().time()
        self.on_shot(cf.Shot(JPEG + b"V", unit.at % ct.TURN))

    async def stop(self) -> None:
        self.stopped = True


async def test_the_live_image_is_decoded_from_the_tape_while_someone_watches(hass: HomeAssistant, taped, monkeypatch) -> None:
    """Sieht jemand zu, dekodiert ein zweites ffmpeg denselben Mitschnitt: dichte Bilder, keine zweite Verbindung zur Kamera. Danach endet es wieder."""
    vision, fakes = await vision_of(hass)
    seen: list = []
    decoded = taped(seen=seen)
    FakeViewer.made = []
    monkeypatch.setattr(pv, "Viewer", FakeViewer)
    vision.want("a", HALL, 0.02, keep=2, video=True)
    await run_for(0.3)
    assert FakeViewer.made == [] and len(vision.since(HALL, EPOCH)) <= 4  # ohne Zuschauer nur die Vollbilder
    vision.want("view", HALL, 0.02)
    vision.wheels[HALL].watched_until = asyncio.get_running_loop().time() + 0.4
    await run_for(0.3)
    (viewer,) = FakeViewer.made
    assert viewer.psi == PAT + pmt() and viewer.primed and viewer.primed[0].key and len(viewer.fed) >= 8
    frames = [f for f in vision.since(HALL, EPOCH) if f.data == JPEG + b"V"]
    # Die Bilder des Dekoders tragen die Zeit ihrer Aufnahme (Abstand 20 ms), und solange er liefert, wird aus den Vollbildern kein zweites Bild
    gaps = [(b.when - a.when).total_seconds() for a, b in zip(frames, frames[1:])]
    assert len(frames) >= 8 and all(0.015 < gap < 0.025 for gap in gaps), gaps
    before = len(decoded)
    await run_for(0.1)
    assert len(decoded) == before and len(seen) == 1 and fakes[HALL].calls == 0
    await run_for(0.5, lambda: viewer.stopped)
    assert viewer.stopped and len(FakeViewer.made) == 1  # niemand sieht mehr zu


async def test_a_machine_too_slow_for_the_live_image_says_so(hass: HomeAssistant, taped, monkeypatch) -> None:
    """Kommt der Dekoder des Live-Bilds nicht nach, endet er für eine Weile: das Rad meldet es, die Vollbilder kommen weiter, der Mitschnitt ist vollständig."""
    vision, _fakes = await vision_of(hass)
    decoded = taped()
    FakeViewer.made = []
    monkeypatch.setattr(pv, "Viewer", FakeViewer)
    vision.want("a", HALL, 0.02, keep=2, video=True)
    vision.want("view", HALL, 0.02)
    vision.wheels[HALL].watched_until = asyncio.get_running_loop().time() + 30
    await run_for(0.3, lambda: bool(FakeViewer.made))
    assert not vision.behind(HALL)
    FakeViewer.made[0].behind = True
    await run_for(0.2, lambda: vision.behind(HALL))
    before = len(decoded)
    await run_for(0.3)
    assert vision.behind(HALL) and FakeViewer.made[0].stopped and len(FakeViewer.made) == 1 and len(decoded) > before
    assert all(abs((b.when - a.when).total_seconds() - a.seconds) < 0.03 for a, b in zip(vision.wheels[HALL].gops, list(vision.wheels[HALL].gops)[1:]))


def units(*frames: tuple[float, bool]) -> list[ct.Unit]:
    return [ct.Unit(at, key, b"x") for at, key in frames]


async def test_the_viewer_never_gets_half_a_group(hass: HomeAssistant) -> None:
    """
    Der Dekoder des Live-Bilds beginnt mit einem Vollbild. Kommt er nicht nach, fällt alles bis zum nächsten Vollbild weg (ein Bild ohne seine Vorgänger
    gäbe Klötzchen), nie das Stück, das gerade unterwegs ist. Passiert das dauernd, ist der Rechner zu langsam.
    """
    viewer = ct.Viewer(hass, "ffmpeg", 1.0, lambda shot: None)
    for unit in units((0.0, False), (0.1, False)):
        viewer.feed(unit)
    assert not viewer._queue  # vor dem ersten Vollbild nichts
    for unit in units((1.0, True), (1.1, False), (1.2, False)):
        viewer.feed(unit)
    assert [u.at for u in viewer._queue] == [1.0, 1.1, 1.2] and not viewer.behind
    for unit in units((2.0, False), (2.7, False)):  # niemand holt ab: 1,5 Sekunden Rückstand
        viewer.feed(unit)
    assert [u.at for u in viewer._queue] == [1.0] and len(viewer._drops) == 1
    viewer.feed(ct.Unit(2.8, False, b"x"))
    assert [u.at for u in viewer._queue] == [1.0]  # bis zum nächsten Vollbild nichts
    viewer.feed(ct.Unit(3.0, True, b"x"))
    assert [u.at for u in viewer._queue] == [1.0, 3.0]
    for start in (4.0, 8.0):
        for unit in units((start, False), (start + 1.0, False), (start + 2.0, False), (start + 3.0, True)):
            viewer.feed(unit)
    assert viewer.behind


async def test_the_viewer_feeds_ffmpeg_and_reads_its_images(hass: HomeAssistant, ffmpeg) -> None:
    run = ffmpeg(smj((10_040, JPEG + b"1"), (11_000, JPEG + b"2")), hold=True)
    shots: list = []
    viewer = ct.Viewer(hass, run.binary, 1.0, shots.append)
    viewer.start(PAT + pmt(), units((10.0, True), (10.04, False)))
    await run_for(0.1, lambda: len(shots) == 2)
    assert [(s.at, s.data[-1:]) for s in shots] == [(10.04, b"1"), (11.0, b"2")] and viewer.shot_at > 0 and not viewer.ended
    assert "-copyts" in run.args.read_text()
    await viewer.stop()
    assert viewer.ended
    # Ein ffmpeg, das keine Zeit je Bild mitgeben kann, oder eines, das es nicht gibt: kein Dekoder, die Vollbilder kommen weiter
    for binary in (ffmpeg(timed=False).binary, "/gibt/es/nicht"):
        hass.data.pop(DATA_CAMERA_FFMPEG, None)
        viewer = ct.Viewer(hass, binary, 1.0, shots.append)
        viewer.start(PAT + pmt())
        await run_for(0.1, lambda: viewer.ended)
        assert viewer.ended
        await viewer.stop()


# ----- Ablage -----


def images(hass: HomeAssistant) -> store.CameraImages:
    return hass.data[DATA_CAMERA_IMAGES]


RECORD = "2027-01-02T10:00:00+00:00"
KEY = store.record_key(RECORD)


def gop(at: float, frames: int = 5, fps: float = 50) -> bytes:
    return stream(*((at + n / fps, n == 0) for n in range(frames)))


async def test_video_lies_next_to_the_images(hass: HomeAssistant) -> None:
    """Bildgruppen kommen wie Bilder in die Ablage: im Speicher (Eingangsverzögerung) oder auf dem Datenträger, und sie zählen für den Platz."""
    await add_cameras(hass)
    entry = await setup_cameras(hass)
    found = images(hass)
    assert await found.async_add_clip(entry.entry_id, RECORD, HALL, -2000, gop(1.0), memory=True)
    assert await found.async_add_clip(entry.entry_id, RECORD, HALL, 0, gop(3.0))
    assert not list(found.dir.rglob("-2000.ts")) and (found.dir / entry.entry_id / KEY / "flur" / "0.ts").read_bytes() == gop(3.0)
    assert [(c.ms, c.ext, c.data is None) for c in found.clip_list(entry.entry_id, KEY, "flur")] == [(-2000, "ts", False), (0, "ts", True)]
    assert found.used(entry.entry_id) == len(gop(3.0)) and found.count(entry.entry_id, RECORD) == 0
    await found.async_flush(entry.entry_id, RECORD)
    assert (found.dir / entry.entry_id / KEY / "flur" / "-2000.ts").is_file() and found.used(entry.entry_id) == 2 * len(gop(3.0))
    # Nach einem Neustart steht dasselbe da: gelesen wird der Ordner
    again = store.CameraImages(hass)
    await again.async_load()
    assert again.clips == found.clips and again.index == found.index
    # Unbrauchbares nimmt die Ablage nicht an
    for camera_id, ms, data in ((HALL, 10**9, gop(1.0)), ("camera.../x", 0, gop(1.0)), (HALL, 5, b"x"), (HALL, 5, b"x" * (store.CAMERA_TAPE_GOP_BYTES + 1))):
        assert not await found.async_add_clip(entry.entry_id, RECORD, camera_id, ms, data)
    assert not await found.async_add_clip(entry.entry_id, "kein Alarm", HALL, 0, gop(1.0))


async def test_video_in_memory_has_a_limit(hass: HomeAssistant, monkeypatch) -> None:
    """Das Video einer Eingangsverzögerung liegt im Arbeitsspeicher, zusammen mit ihren Bildern nie mehr als erlaubt: Home Assistant scheitert nie daran."""
    await add_cameras(hass)
    entry = await setup_cameras(hass)
    found = images(hass)
    monkeypatch.setattr(store, "ring_total", lambda: 1500)
    monkeypatch.setattr(store, "CAMERA_MEMORY_MAX", 1500)
    size = len(gop(1.0))
    assert size < 3000 < 2 * size
    assert await found.async_add_clip(entry.entry_id, RECORD, HALL, 0, gop(1.0), memory=True)
    assert not await found.async_add_clip(entry.entry_id, RECORD, HALL, 100, gop(1.1), memory=True)
    assert not await found.async_add(entry.entry_id, RECORD, HALL, 0, JPEG + bytes(800), memory=True)  # Bilder und Video teilen sich die Grenze
    assert await found.async_add_clip(entry.entry_id, RECORD, HALL, 100, gop(1.1))  # auf dem Datenträger gilt die Obergrenze der Anlage


async def test_video_counts_for_space_retention_and_deleting(hass: HomeAssistant) -> None:
    await add_cameras(hass)
    entry = await setup_cameras(hass)
    found = images(hass)
    old, new = "2027-01-01T10:00:00+00:00", "2027-01-02T10:00:00+00:00"
    for record in (old, new):
        assert await found.async_add_clip(entry.entry_id, record, HALL, 0, gop(1.0))
    size = len(gop(1.0))
    assert found._old(entry.entry_id) == [(store.record_key(old), size), (store.record_key(new), size)]
    # Die Obergrenze: der älteste Alarm gibt sein Video her, auch wenn er kein einziges Bild hat
    found.limits[entry.entry_id] = 2 * size
    assert await found.async_add_clip(entry.entry_id, new, HALL, 3000, gop(4.0))
    await run_for(0.02, lambda: not (found.dir / entry.entry_id / store.record_key(old)).exists())
    assert list(found.clips[entry.entry_id]) == [store.record_key(new)] and not (found.dir / entry.entry_id / store.record_key(old)).exists()
    # Aufbewahrung und Löschen
    found.async_prune(entry.entry_id, set(), 30, dt_util.utcnow())
    await run_for(0.02, lambda: not (found.dir / entry.entry_id).exists())
    assert entry.entry_id not in found.clips and not (found.dir / entry.entry_id).exists()
    third = "2027-01-03T10:00:00+00:00"
    assert await found.async_add_clip(entry.entry_id, third, HALL, 0, gop(1.0), memory=True)
    found.async_drop_memory(entry.entry_id, None)
    assert entry.entry_id not in found.clips and not found.async_drop_recording(entry.entry_id, third)
    assert not await found.async_add_clip(entry.entry_id, third, HALL, 0, gop(1.0))  # gelöscht bleibt gelöscht


@pytest.fixture
def writer(monkeypatch):
    """Statt ffmpeg: schreibt in die Datei, was es bekam (die Bildgruppen oder die Namen der Filme), und merkt sich die Aufrufe."""
    calls: list[tuple[str, str | None, int]] = []
    state = SimpleNamespace(calls=calls, ok=True)

    async def mp4(binary, codec, chunks, target: Path) -> bool:
        data = b"".join([chunk async for chunk in chunks] if hasattr(chunks, "__aiter__") else list(chunks))
        calls.append(("mp4", codec, len(data)))
        if state.ok:
            target.write_bytes(data)
        return state.ok

    async def concat(hass, binary, codec, files: list[Path], target: Path) -> bool:
        calls.append(("concat", codec, len(files)))
        if state.ok:
            target.write_bytes(b"".join(file.read_bytes() for file in files))
        return state.ok

    monkeypatch.setattr(ct, "async_mp4", mp4)
    monkeypatch.setattr(ct, "async_concat", concat)
    monkeypatch.setattr(ch, "async_mp4", mp4)
    return state


async def test_groups_become_a_film(hass: HomeAssistant, writer) -> None:
    """Aus den Bildgruppen eines Alarms wird eine MP4-Datei; Beginn, Länge und Format stehen im Namen. Die Bildgruppen verschwinden."""
    await add_cameras(hass)
    entry = await setup_cameras(hass)
    found = images(hass)
    for number in range(4):
        assert await found.async_add_clip(entry.entry_id, RECORD, HALL, -200 + number * 100, gop(5.0 + number * 0.1))
    await ct.async_finish(hass, found, entry.entry_id, RECORD)
    (clip,) = found.clip_list(entry.entry_id, KEY, "flur")
    assert (clip.ms, clip.ext, clip.length, clip.codec, clip.name) == (-200, "mp4", 400, "hevc", "-200_400.hevc.mp4") and clip.size == 4 * len(gop(5.0))
    folder = found.dir / entry.entry_id / KEY / "flur"
    assert [p.name for p in folder.iterdir()] == ["-200_400.hevc.mp4"] and writer.calls == [("mp4", "hevc", 4 * len(gop(5.0)))]
    assert found.clip_file(entry.entry_id, KEY, "flur", clip.name) == folder / clip.name and found.film_mark(entry.entry_id, RECORD) == 401
    # Nach einem Neustart liest die Ablage dasselbe aus dem Namen
    again = store.CameraImages(hass)
    await again.async_load()
    assert again.clips == found.clips
    # Nichts mehr zu tun: kein zweiter Lauf
    await ct.async_finish(hass, found, entry.entry_id, RECORD)
    assert len(writer.calls) == 1


async def test_a_film_grows_in_pieces_and_ends_as_one(hass: HomeAssistant, writer, monkeypatch) -> None:
    """
    Während der Aufnahme wird ein Stück fertig, sobald genug da ist (so ist Sekunden nach dem Auslösen zu sehen, was davor war); was noch wächst, bleibt
    liegen. Am Ende wird aus allem, was lückenlos zusammengehört, eine einzige Datei.
    """
    monkeypatch.setattr(ct, "CAMERA_TAPE_SEGMENT", 0.25)
    await add_cameras(hass)
    entry = await setup_cameras(hass)
    found = images(hass)

    async def add(*numbers: int) -> None:
        for number in numbers:
            assert await found.async_add_clip(entry.entry_id, RECORD, HALL, number * 100, gop(5.0 + number * 0.1))

    await add(0, 1)
    await ct.async_finish(hass, found, entry.entry_id, RECORD, HALL, final=False)
    assert [c.ext for c in found.clip_list(entry.entry_id, KEY, "flur")] == ["ts", "ts"] and writer.calls == []  # noch zu wenig
    await add(2, 3)
    await ct.async_finish(hass, found, entry.entry_id, RECORD, HALL, final=False)
    assert [(c.ms, c.ext, c.length) for c in found.clip_list(entry.entry_id, KEY, "flur")] == [(0, "mp4", 400)]
    await add(4, 5)
    await ct.async_finish(hass, found, entry.entry_id, RECORD, HALL)
    (clip,) = found.clip_list(entry.entry_id, KEY, "flur")
    assert (clip.ms, clip.length) == (0, 600) and [c[0] for c in writer.calls] == ["mp4", "mp4", "concat"]
    assert [p.name for p in (found.dir / entry.entry_id / KEY / "flur").iterdir()] == ["0_600.hevc.mp4"]


async def test_a_break_in_the_stream_makes_two_films(hass: HomeAssistant, writer) -> None:
    """Nach einem Abriss beginnt die Zeit im Strom neu: zusammen in einer Datei liefe der Film dort falsch. Unlesbares fällt weg, statt liegen zu bleiben."""
    await add_cameras(hass)
    entry = await setup_cameras(hass)
    found = images(hass)
    for ms, at in ((0, 5.0), (100, 5.1), (5000, 1.4), (5100, 1.5)):
        assert await found.async_add_clip(entry.entry_id, RECORD, HALL, ms, gop(at))
    assert await found.async_add_clip(entry.entry_id, RECORD, HALL, 9000, b"kein Video" * 40)
    await ct.async_finish(hass, found, entry.entry_id, RECORD)
    assert [(c.ms, c.length, c.ext) for c in found.clip_list(entry.entry_id, KEY, "flur")] == [(0, 200, "mp4"), (5000, 200, "mp4")]
    assert sorted(p.name for p in (found.dir / entry.entry_id / KEY / "flur").iterdir()) == ["0_200.hevc.mp4", "5000_200.hevc.mp4"]
    assert [c[0] for c in writer.calls] == ["mp4", "mp4"]


async def test_a_film_that_cannot_be_written_leaves_nothing_broken(hass: HomeAssistant, writer) -> None:
    """Scheitert ffmpeg während der Aufnahme, bleiben die Bildgruppen für den nächsten Versuch; am Ende fallen sie weg. Nie bleibt eine halbe Datei."""
    await add_cameras(hass)
    entry = await setup_cameras(hass)
    found = images(hass)
    for number in range(4):
        assert await found.async_add_clip(entry.entry_id, RECORD, HALL, number * 100, gop(5.0 + number * 0.1))
    writer.ok = False
    folder = found.dir / entry.entry_id / KEY / "flur"
    await ct.async_finish(hass, found, entry.entry_id, RECORD, HALL, final=False)
    assert len(found.clip_list(entry.entry_id, KEY, "flur")) == 4 and len(list(folder.iterdir())) == 4
    await ct.async_finish(hass, found, entry.entry_id, RECORD, HALL)
    assert found.clip_list(entry.entry_id, KEY, "flur") == [] and list(folder.iterdir()) == []
    # Der Alarm ist inzwischen gelöscht: der fertige Film bekommt keinen Platz mehr
    other = "2027-01-03T10:00:00+00:00"
    writer.ok = True
    assert await found.async_add_clip(entry.entry_id, other, HALL, 0, gop(5.0))
    tmp = found.folder(entry.entry_id, store.record_key(other), "flur") / "tmp.mp4"
    tmp.write_bytes(b"film")
    found.async_drop(entry.entry_id, store.record_key(other))
    assert not await found.async_swap(entry.entry_id, store.record_key(other), "flur", [], store.Clip(0, "mp4", 0, None, 100, "hevc"), tmp)
    await hass.async_block_till_done()
    assert not tmp.exists() and store.record_key(other) not in found.clips.get(entry.entry_id, {})


# ----- Alarm -----


def clips(hass: HomeAssistant, entry, record_id: str, camera_name: str = "flur") -> list[store.Clip]:
    return images(hass).clip_list(entry.entry_id, store.record_key(record_id), camera_name)


async def alarm(hass: HomeAssistant, sensor: str = FRONT_DOOR) -> None:
    await call(hass, "alarm_arm_away")
    hass.states.async_set(sensor, "on")
    await settle(hass)


async def test_an_alarm_stores_the_video_with_the_seconds_before(hass: HomeAssistant, taped, writer) -> None:
    """
    PastVision schneidet mit; im Alarm kommt der Mitschnitt in die Ablage, mit der Zeit davor, und am Ende ist er ein Film. Die Bilder daneben sind die
    Vollbilder der Kamera.
    """
    await add_cameras(hass)
    taped()
    entry = await setup_cameras(hass, cameras=[assign(HALL)], settings={"past_seconds": 30})
    engine = entry.runtime_data.cameras
    engine.vision.release(entry.entry_id)
    engine._past()
    await run_for(0.6, lambda: engine.vision.taping(HALL))
    assert engine.public()[HALL]["video"] is True and images(hass).clips == {}  # ohne Alarm liegt nichts in der Ablage
    await alarm(hass)
    record = entry.runtime_data.recorder.current["id"]
    await run_for(0.5, lambda: len(clips(hass, entry, record)) >= 4)
    parts = clips(hass, entry, record)
    assert parts[0].ms < -300 and parts[-1].ms > 0 and all(c.ext == "ts" for c in parts)
    assert all(b.ms - a.ms == pytest.approx(100, abs=30) for a, b in zip(parts, parts[1:]))  # lückenlos, Bildgruppe um Bildgruppe
    mark = entry.runtime_data.recorder.public()[0]["films"]
    await call(hass, "alarm_disarm")
    await run_for(0.3, lambda: [c.ext for c in clips(hass, entry, record)] == ["mp4"])
    (film,) = clips(hass, entry, record)
    assert film.ms == parts[0].ms and film.codec == "hevc" and film.length >= (parts[-1].ms - parts[0].ms) and film.size > 0
    assert entry.runtime_data.recorder.public()[0]["films"] != mark  # das Panel sieht, dass der Film fertig ist
    # Die Bilder: eines je Vollbild, auch von davor
    shots = [s.ms for s in images(hass).listing(entry.entry_id, record)["flur"]]
    assert len(shots) >= 4 and shots[0] < 0 and all(b - a == pytest.approx(100, abs=30) for a, b in zip(shots, shots[1:]))
    # Nichts kommt mehr dazu
    await run_for(0.3)
    assert clips(hass, entry, record) == [film]


async def test_the_pace_of_single_images_does_not_thin_out_the_previews(hass: HomeAssistant, taped, writer, monkeypatch) -> None:
    """Mit Video zeigt das Panel den Takt nicht mehr: ein langsamer von früher darf dann auch die Vorschaubilder nicht ausdünnen."""
    monkeypatch.setattr(cams, "PREVIEW_EVERY", 0.05)
    await add_cameras(hass)
    taped()
    entry = await setup_cameras(hass, cameras=[assign(HALL)])
    entry.runtime_data.cameras.settings["every"] = 10
    await alarm(hass)
    record = entry.runtime_data.recorder.current["id"]
    await run_for(0.8, lambda: len(images(hass).listing(entry.entry_id, record).get("flur", [])) >= 4)
    assert len(images(hass).listing(entry.entry_id, record)["flur"]) >= 4


async def test_while_the_alarm_runs_pieces_of_the_film_are_ready(hass: HomeAssistant, taped, writer, monkeypatch) -> None:
    monkeypatch.setattr(cams, "CAMERA_TAPE_SEGMENT", 0.3)
    monkeypatch.setattr(ct, "CAMERA_TAPE_SEGMENT", 0.3)
    await add_cameras(hass)
    taped()
    entry = await setup_cameras(hass, cameras=[assign(HALL)])
    await alarm(hass)
    record = entry.runtime_data.recorder.current["id"]
    await run_for(0.8, lambda: any(c.ext == "mp4" for c in clips(hass, entry, record)))
    assert any(c.ext == "mp4" for c in clips(hass, entry, record)) and entry.runtime_data.recorder.current is not None
    await call(hass, "alarm_disarm")
    await run_for(0.3, lambda: [c.ext for c in clips(hass, entry, record)] == ["mp4"])
    assert [c.ext for c in clips(hass, entry, record)] == ["mp4"] and "concat" in [c[0] for c in writer.calls]


async def test_disarmed_in_time_leaves_no_video(hass: HomeAssistant, taped, writer) -> None:
    """Das Video der Eingangsverzögerung liegt nur im Arbeitsspeicher. Wer rechtzeitig deaktiviert, hinterlässt nichts, ausser der Film soll bleiben."""
    await add_cameras(hass)
    taped()
    entry = await setup_cameras(hass, cameras=[assign(HALL)], settings={"past_seconds": 30}, entry_delay_away=30, entry_sensors=[FRONT_DOOR])
    engine = entry.runtime_data.cameras
    engine.vision.release(entry.entry_id)
    engine._past()
    await run_for(0.5, lambda: engine.vision.taping(HALL))
    await alarm(hass)
    record = entry.runtime_data.recorder.current["id"]
    await run_for(0.4, lambda: len(clips(hass, entry, record)) >= 3)
    assert len(clips(hass, entry, record)) >= 3 and all(c.data is not None for c in clips(hass, entry, record)) and not list(images(hass).dir.rglob("*.ts"))
    await call(hass, "alarm_disarm")
    await run_for(0.2)
    assert images(hass).clips == {} and not list(images(hass).dir.rglob("*.*")) and writer.calls == []
    # Mit "Film behalten": er kommt jetzt auf den Datenträger und wird fertig gemacht
    engine.settings["keep_entry"] = True
    hass.states.async_set(FRONT_DOOR, "off")
    await settle(hass)
    await alarm(hass)
    record = entry.runtime_data.recorder.current["id"]
    await run_for(0.4, lambda: len(clips(hass, entry, record)) >= 3)
    await call(hass, "alarm_disarm")
    await run_for(0.3, lambda: [c.ext for c in clips(hass, entry, record)] == ["mp4"])
    (film,) = clips(hass, entry, record)
    assert film.ms < 0 and film.data is None and (images(hass).dir / entry.entry_id / store.record_key(record) / "flur" / film.name).is_file()


async def test_the_entry_delay_and_the_alarm_are_one_film(hass: HomeAssistant, taped, writer) -> None:
    await add_cameras(hass)
    taped()
    entry = await setup_cameras(hass, cameras=[assign(HALL)], entry_delay_away=0.3, entry_sensors=[FRONT_DOOR])
    await alarm(hass)
    record = entry.runtime_data.recorder.current["id"]
    await run_for(0.8, lambda: bool(clips(hass, entry, record)) and all(c.data is None for c in clips(hass, entry, record)))
    assert all(c.data is None for c in clips(hass, entry, record))  # mit dem Auslösen auf dem Datenträger
    await call(hass, "alarm_disarm")
    await run_for(0.3, lambda: [c.ext for c in clips(hass, entry, record)] == ["mp4"])
    (film,) = clips(hass, entry, record)
    assert film.length >= 500  # Eingangsverzögerung und Alarm


async def test_with_the_setting_off_everything_is_as_before(hass: HomeAssistant, taped) -> None:
    fakes = await add_cameras(hass)
    seen: list = []
    taped(seen=seen)
    entry = await setup_cameras(hass, cameras=[assign(HALL)], settings={"video": False, "past_seconds": 30})
    engine = entry.runtime_data.cameras
    engine.vision.release(entry.entry_id)
    engine._past()
    await run_for(0.2)
    assert seen == [] and fakes[HALL].calls >= 3  # auch PastVision nimmt dann einzelne Bilder
    await alarm(hass)
    record = entry.runtime_data.recorder.current["id"]
    await run_for(0.3)
    assert seen == [] and fakes[HALL].calls >= 3 and images(hass).clips == {} and len(images(hass).listing(entry.entry_id, record)["flur"]) >= 3
    assert entry.runtime_data.cameras.public()[HALL]["video"] is False and entry.runtime_data.cameras.public()[HALL]["video_off"] == ""


async def test_the_panel_learns_why_a_camera_is_not_taped(hass: HomeAssistant, taped) -> None:
    """Ohne das fiele eine Kamera still auf einzelne Bilder zurück, und niemand wüsste, warum ihr Film kein Video ist."""
    await add_cameras(hass)
    taped(kind=MJPEG)
    entry = await setup_cameras(hass, cameras=[assign(HALL)], settings={"past_seconds": 30})
    engine = entry.runtime_data.cameras
    engine.vision.release(entry.entry_id)
    engine._past()
    await run_for(0.3, lambda: engine.public()[HALL]["video_off"] != "")
    assert engine.public()[HALL]["video_off"] == "codec" and engine.public()[HALL]["video"] is False
    engine.vision.release(entry.entry_id)
    await run_for(0.2)


async def test_the_time_limit_ends_the_video(hass: HomeAssistant, taped, writer) -> None:
    """Der Film reicht so weit wie eingestellt, nicht bis zum Ende des Alarms: danach kommt kein Video mehr dazu, und er wird gleich fertig."""
    await add_cameras(hass)
    taped()
    entry = await setup_cameras(hass, cameras=[assign(HALL)])
    entry.runtime_data.cameras.settings["seconds"] = 0.4
    await alarm(hass)
    record = entry.runtime_data.recorder.current["id"]
    await run_for(0.8, lambda: [c.ext for c in clips(hass, entry, record)] == ["mp4"])
    (film,) = clips(hass, entry, record)
    assert entry.runtime_data.recorder.current is not None and 300 <= film.ms + film.length <= 650
    await run_for(0.3)
    assert clips(hass, entry, record) == [film]


async def test_groups_left_by_a_crash_become_a_film_on_the_next_start(hass: HomeAssistant, writer) -> None:
    """Home Assistant wurde mitten in einem Alarm beendet: die Bildgruppen liegen noch da. Beim nächsten Start wird daraus der Film."""
    await add_cameras(hass)
    entry = await setup_cameras(hass, cameras=[assign(HALL)])
    await alarm(hass)
    record = entry.runtime_data.recorder.current["id"]
    await call(hass, "alarm_disarm")
    await run_for(0.1)
    for number in range(3):
        assert await images(hass).async_add_clip(entry.entry_id, record, HALL, number * 100, gop(5.0 + number * 0.1))
    await hass.config_entries.async_reload(entry.entry_id)
    await run_for(0.3, lambda: [c.ext for c in clips(hass, entry, record)] == ["mp4"])
    assert [(c.ext, c.length) for c in clips(hass, entry, record)] == [("mp4", 300)]


# ----- Adressen -----


async def test_the_film_of_an_alarm_over_its_address(hass: HomeAssistant, hass_ws_client, hass_client, hass_client_no_auth, hass_read_only_access_token, writer) -> None:
    """Das Panel bekommt je Kamera die fertigen Stücke mit signierter Adresse. Die Datei kommt auch in Teilen (Range): nur so spielt Safari ein Video."""
    await add_cameras(hass)
    entry = await setup_cameras(hass, cameras=[assign(HALL)])
    await alarm(hass)
    record = entry.runtime_data.recorder.current["id"]
    await run_for(0.1)
    await call(hass, "alarm_disarm")
    await run_for(0.05, lambda: not entry.runtime_data.cameras._tasks)  # die Aufnahme ist ganz zu Ende, auch ihr Film
    found = images(hass)
    for number in range(4):
        assert await found.async_add_clip(entry.entry_id, record, HALL, number * 100, gop(5.0 + number * 0.1))
    client = await hass_ws_client(hass)
    listed = (await ws(client, type=f"{DOMAIN}/recording_images", entry_id=entry.entry_id, recording=record))["result"]["cameras"][0]
    assert listed["videos"] == []  # Bildgruppen allein sind noch kein Film
    assert (await (await hass_client()).get(f"{CAMERA_FILM_URL}/{entry.entry_id}/{store.record_key(record)}/flur/0.ts")).status == 404  # und nie abrufbar
    await ct.async_finish(hass, found, entry.entry_id, record)
    listed = (await ws(client, type=f"{DOMAIN}/recording_images", entry_id=entry.entry_id, recording=record))["result"]["cameras"][0]
    (listed_video,) = listed["videos"]
    assert (listed_video["ms"], listed_video["len"], listed_video["mime"]) == (0, 400, 'video/mp4; codecs="hvc1.1.6.L120.90"') and "authSig=" in listed_video["url"]
    browser = await hass_client_no_auth()
    whole = await browser.get(listed_video["url"])
    assert whole.status == 200 and whole.content_type == "video/mp4" and whole.headers["X-Content-Type-Options"] == "nosniff"
    body = await whole.read()
    assert len(body) == 4 * len(gop(5.0))
    part = await browser.get(listed_video["url"], headers={"Range": "bytes=10-19"})
    assert part.status == 206 and await part.read() == body[10:20]
    # Ohne Anmeldung, ohne Rechte und mit erfundenen Namen gibt es nichts
    path = f"{CAMERA_FILM_URL}/{entry.entry_id}/{store.record_key(record)}/flur/0_400.hevc.mp4"
    assert (await browser.get(path)).status == 401
    reader = await hass_client(hass_read_only_access_token)
    assert (await reader.get(path)).status == 401
    admin = await hass_client()
    assert (await admin.get(path)).status == 200
    for name in ("0.ts", "tmp.mp4", "..%2F..%2Fsecrets.yaml", "0_400.avc.mp4"):
        assert (await admin.get(f"{CAMERA_FILM_URL}/{entry.entry_id}/{store.record_key(record)}/flur/{name}")).status in (400, 404)


async def test_images_are_made_from_the_film_when_a_device_cannot_play_it(hass: HomeAssistant, hass_ws_client, writer, monkeypatch) -> None:
    """Ein Gerät spielt das Video nicht ab: auf Anfrage rechnet der Server Bilder daraus, einmal; sie bleiben beim Alarm. Der Befehl nennt den Stand."""
    await add_cameras(hass)
    entry = await setup_cameras(hass, cameras=[assign(HALL)])
    await alarm(hass)
    record = entry.runtime_data.recorder.current["id"]
    await run_for(0.1)
    await call(hass, "alarm_disarm")
    await run_for(0.05, lambda: not entry.runtime_data.cameras._tasks)  # die Aufnahme ist ganz zu Ende, auch ihr Film
    entry.runtime_data.cameras.settings["every"] = 2  # eingestellt ist ein Bild alle 2 Sekunden
    found = images(hass)
    client = await hass_ws_client(hass)
    ask = {"type": f"{DOMAIN}/film_images", "entry_id": entry.entry_id, "recording": record, "camera": HALL}
    assert (await ws(client, **ask))["result"] == {"state": "none", "percent": 0}  # kein Video, nichts zu rechnen
    before = len(found.listing(entry.entry_id, record).get("flur", []))
    for number in range(40):
        assert await found.async_add_clip(entry.entry_id, record, HALL, 5000 + number * 100, gop(5.0 + number * 0.1))
    await ct.async_finish(hass, found, entry.entry_id, record)
    gate = asyncio.Event()
    asked: list = []

    async def frames(hass, binary, source: Path, every: float):
        asked.append((source.name, every))
        for number in range(9):
            if number == 4:
                await gate.wait()
            yield cf.Shot(JPEG + bytes([number]), number * 0.5)

    monkeypatch.setattr(ct, "async_frames", frames)
    first = (await ws(client, **ask))["result"]
    assert first["state"] == "running"
    await run_for(0.1, lambda: len(found.listing(entry.entry_id, record)["flur"]) == before + 4)
    running = (await ws(client, **ask))["result"]
    assert running["state"] == "running" and 30 <= running["percent"] <= 50 and len(asked) == 1  # wer zweimal fragt, bekommt dieselbe Umwandlung
    gate.set()
    await run_for(0.1, lambda: len(found.listing(entry.entry_id, record)["flur"]) == before + 9)
    assert (await ws(client, **ask))["result"] == {"state": "done", "percent": 100}
    assert asked == [("5000_4000.hevc.mp4", 0.5)]  # nie weiter auseinander als eine halbe Sekunde, auch wenn ein langsamerer Takt eingestellt ist
    assert [s.ms for s in found.listing(entry.entry_id, record)["flur"]][-9:] == [5000 + number * 500 for number in range(9)]
    # Nach einem Neustart sind die Bilder noch da: nichts wird neu gerechnet
    ct.get_jobs(hass).jobs.clear()
    assert (await ws(client, **ask))["result"] == {"state": "done", "percent": 100} and len(asked) == 1
    # Einen Alarm, den es nicht gibt, und einen Pfad nimmt der Befehl nie an
    for bad in ({"recording": "2020-01-01T00:00:00+00:00"}, {"camera": "../../secrets"}, {"camera": 0}):
        assert not (await ws(client, **{**ask, **bad}))["success"]


async def test_a_conversion_that_fails_says_so(hass: HomeAssistant, monkeypatch) -> None:
    jobs = ct.get_jobs(hass)
    kept: list = []

    async def frames(hass, binary, source: Path, every: float):
        yield cf.Shot(JPEG, 0.0)
        raise cf.CameraError("failed")

    monkeypatch.setattr(ct, "async_frames", frames)
    job = jobs.start(("a",), [(Path("/x/1.mp4"), 0, 1000)], 0.5, lambda ms, data: kept.append(ms))
    await run_for(0.05, lambda: job.state != "running")
    assert job.public() == {"state": "failed", "percent": 0} and kept == [0]
    # Kein Platz mehr für die Bilder: aufhören, nicht den ganzen Film weiterrechnen
    async def many(hass, binary, source: Path, every: float):
        for number in range(5):
            yield cf.Shot(JPEG, number * 0.1)

    monkeypatch.setattr(ct, "async_frames", many)
    refused: list = []
    assert jobs.start(("a",), [(Path("/x/1.mp4"), 0, 1000)], 0.5, lambda ms, data: bool(refused.append(ms))) is not job  # ein neuer Versuch
    await run_for(0.05, lambda: jobs.jobs[("a",)].state != "running")
    assert jobs.jobs[("a",)].state == "failed" and refused == [0]
    jobs.forget(("a",))
    assert jobs.jobs == {}


# ----- PastVision im Live-Fenster -----


def held_gops(start: float = 0.0, count: int = 4, at: float = 5.0) -> list[ct.Gop]:
    base = dt_util.utc_from_timestamp(1_800_000_000)
    return [ct.Gop(base + timedelta(seconds=start + n * 0.1), at + n * 0.1, 0.1, gop(at + n * 0.1)) for n in range(count)]


def held_frames(*seconds: float) -> list[pv.Frame]:
    base = dt_util.utc_from_timestamp(1_800_000_000)
    return [pv.Frame(base + timedelta(seconds=s), JPEG + bytes([i])) for i, s in enumerate(seconds)]


async def test_the_held_film_is_the_video_of_the_camera(hass: HomeAssistant, hass_client, hass_client_no_auth, writer) -> None:
    """
    PastVision im Live-Fenster: aus dem Mitschnitt wird gleich eine Videodatei, danach hält der Ausschnitt ihn nicht mehr im Arbeitsspeicher. Das Panel
    spielt sie ab (auch in Teilen), und zum Herunterladen gibt es genau sie.
    """
    await add_cameras(hass)
    await setup_cameras(hass, cameras=[assign(HALL)])
    holds = ch.get_holds(hass)
    hold = holds.hold({HALL: held_frames(0.0, 0.1, 0.2, 0.3), ENTRANCE: held_frames(0.0, 0.3)}, {HALL: held_gops()})
    assert hold.end == dt_util.utc_from_timestamp(1_800_000_000) + timedelta(seconds=0.4)  # das Video reicht weiter als das letzte Bild
    await holds.async_videos(hold)
    film = hold.films[0]
    assert film.gops == [] and [(v.ms, v.length, v.codec) for v in film.videos] == [(-400, 400, "hevc")] and film.videos[0].file.is_file()
    (listed,) = holds.videos(hold, 0)
    assert (listed["ms"], listed["len"], listed["mime"]) == (-400, 400, ct.MIME["hevc"]) and holds.videos(hold, 1) == []
    assert holds.listing(hold, 0)[-1]["ms"] == -100  # die Bilder zählen bis zum selben Ende
    assert (await (await hass_client_no_auth()).get(f"{CAMERA_HELD_URL}/{hold.hold_id}/0/v0.mp4")).status == 401
    admin = await hass_client()
    whole = await admin.get(f"{CAMERA_HELD_URL}/{hold.hold_id}/0/v0.mp4")
    body = await whole.read()
    assert whole.status == 200 and whole.content_type == "video/mp4" and len(body) == 4 * len(gop(5.0))
    part = await admin.get(f"{CAMERA_HELD_URL}/{hold.hold_id}/0/v0.mp4", headers={"Range": "bytes=0-9"})
    assert part.status == 206 and await part.read() == body[:10]
    download = await admin.get(f"{CAMERA_HELD_URL}/{hold.hold_id}/0/{ch.CLIP}")
    assert download.status == 200 and await download.read() == body  # das Video der Kamera, nicht aus Bildern zusammengesetzt
    assert (await admin.get(f"{CAMERA_HELD_URL}/{hold.hold_id}/0/v7.mp4")).status == 404
    assert (await admin.get(f"{CAMERA_HELD_URL}/{hold.hold_id}/1/v0.mp4")).status == 404
    folder = hold.folder
    holds.release(hold.hold_id)
    await run_for(0.02, lambda: not folder.exists())
    assert not folder.exists()  # freigegeben: nichts bleibt auf dem Datenträger


async def test_the_button_holds_video_and_images_of_the_same_moment(hass: HomeAssistant, hass_ws_client, taped, writer) -> None:
    await add_cameras(hass)
    taped()
    entry = await setup_cameras(hass, cameras=[assign(HALL)], settings={"past_seconds": 30})
    engine = entry.runtime_data.cameras
    engine.vision.release(entry.entry_id)
    engine._past()
    await run_for(0.6, lambda: len(engine.vision.wheels[HALL].gops) >= 4 if HALL in engine.vision.wheels else False)
    client = await hass_ws_client(hass)
    (held,) = (await ws(client, type=f"{DOMAIN}/hold_cameras"))["result"]["cameras"]
    (listed,) = held["videos"]
    assert listed["ms"] < -300 and listed["ms"] + listed["len"] == pytest.approx(0, abs=40) and held["images"][0]["ms"] < 0
    assert set(cams.past_tapes(hass)) == {HALL}
    hass.data[DATA_CAMERA_HOLDS].release()
    engine.vision.release(entry.entry_id)
    await run_for(0.3)


async def test_images_from_the_held_video(hass: HomeAssistant, hass_ws_client, hass_client, writer, monkeypatch) -> None:
    """Spielt das Gerät das Video nicht ab, rechnet der Server Bilder daraus; sie liegen im Arbeitsspeicher wie die übrigen und gehen mit dem Ausschnitt."""
    await add_cameras(hass)
    await setup_cameras(hass, cameras=[assign(HALL)])
    holds = ch.get_holds(hass)
    hold = holds.hold({HALL: held_frames(0.0, 0.3), ENTRANCE: held_frames(0.0)}, {HALL: held_gops()})
    await holds.async_videos(hold)

    async def frames(hass, binary, source: Path, every: float):
        for number in range(4):
            yield cf.Shot(JPEG + bytes([number]), number * 0.1)

    monkeypatch.setattr(ct, "async_frames", frames)
    client = await hass_ws_client(hass)
    ask = {"type": f"{DOMAIN}/film_images", "hold": hold.hold_id, "camera": 0}
    assert (await ws(client, **ask))["result"]["state"] in ("running", "done")
    await run_for(0.05, lambda: len(hold.films[0].dense) == 4)
    done = (await ws(client, **ask))["result"]
    assert done["state"] == "done" and [i["ms"] for i in done["images"]] == [-400, -300, -200, -100]
    admin = await hass_client()
    got = await admin.get(f"{CAMERA_HELD_URL}/{hold.hold_id}/0/d2")
    assert got.status == 200 and await got.read() == JPEG + bytes([2]) and (await admin.get(f"{CAMERA_HELD_URL}/{hold.hold_id}/0/d9")).status == 404
    assert (await ws(client, **{**ask, "camera": 1}))["result"] == {"state": "none", "percent": 0}  # eine Kamera ohne Video
    # Die Bilder zählen zum Arbeitsspeicher des Ausschnitts: ist er voll, hört die Umwandlung auf
    other = holds.hold({HALL: held_frames(0.0, 0.3)}, {HALL: held_gops()})
    await holds.async_videos(other)
    limit = other.size + 100
    monkeypatch.setattr(ch, "ring_total", lambda: limit)
    holds.async_dense(other, 0, 0.1)
    await run_for(0.05, lambda: ct.get_jobs(hass).jobs[("hold", other.hold_id, 0)].state != "running")
    assert ct.get_jobs(hass).jobs[("hold", other.hold_id, 0)].state == "failed" and len(other.films[0].dense) == 1 and other.size <= limit
    holds.release(other.hold_id)
    assert not (await ws(client, **{**ask, "camera": 5}))["success"] and not (await ws(client, **{**ask, "hold": "gibtesnicht"}))["success"]
    holds.release(hold.hold_id)
    assert ct.get_jobs(hass).jobs == {}
    await hass.async_block_till_done()


# ----- Das echte ffmpeg, wo es eines gibt -----


def real_ffmpeg() -> bool:
    if shutil.which("ffmpeg") is None:
        return False
    found = subprocess.run(["ffmpeg", "-hide_banner", "-encoders"], capture_output=True, text=True, check=False).stdout
    return "libx264" in found


@pytest.mark.skipif(not real_ffmpeg(), reason="kein ffmpeg mit libx264 auf diesem Rechner")
async def test_with_the_real_ffmpeg_from_stream_to_film_and_images(hass: HomeAssistant, tmp_path) -> None:
    """
    Alles, was die nachgebauten Teile nur behaupten, mit dem echten ffmpeg: ein Video als MPEG-TS, geteilt in Bildgruppen, aus einem Vollbild ein JPEG,
    aus den Bildgruppen ein Film, zwei Filme zu einem, und Bilder aus dem Film mit ihrer Zeit.
    """
    hass.data.pop(DATA_CAMERA_FFMPEG, None)
    made = subprocess.run(["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=size=320x180:rate=10", "-t", "4", "-c:v", "libx264",
                           "-preset", "ultrafast", "-g", "10", "-bf", "0", "-f", "mpegts", "-"], capture_output=True, check=True).stdout
    splitter = ct.Splitter()
    found = [*splitter.feed(made), splitter.flush()]
    assert splitter.codec == "avc" and len(found) == 40 and [n for n, u in enumerate(found) if u.key] == [0, 10, 20, 30]
    assert all(round(b.at - a.at, 3) == 0.1 for a, b in zip(found, found[1:]))
    groups = [splitter.psi + b"".join(u.data for u in found[n:n + 10]) for n in range(0, 40, 10)]
    image = await ct.async_key_image("ffmpeg", splitter.psi + found[10].data)
    assert store.image_ext(image) == "jpg" and len(image) > 1000
    first, second, whole = tmp_path / "1.mp4", tmp_path / "2.mp4", tmp_path / "o'brien.mp4"
    assert await ct.async_mp4("ffmpeg", "avc", groups[:2], first) and await ct.async_mp4("ffmpeg", "avc", groups[2:], second)
    assert await ct.async_concat(hass, "ffmpeg", "avc", [first, second], whole)

    def probe(file: Path) -> tuple[float, int]:
        out = subprocess.run(["ffprobe", "-hide_banner", "-loglevel", "error", "-count_frames", "-show_entries", "stream=nb_read_frames:format=duration", "-of", "csv=p=0", str(file)],
                             capture_output=True, text=True, check=True).stdout.split()
        return round(float(out[1]), 1), int(out[0])

    assert probe(first) == (2.0, 20) and probe(whole) == (4.0, 40)
    shots = [s async for s in ct.async_frames(hass, "ffmpeg", whole, 0.5)]
    assert [s.at for s in shots] == [n * 0.5 for n in range(8)] and all(store.image_ext(s.data) == "jpg" for s in shots)
