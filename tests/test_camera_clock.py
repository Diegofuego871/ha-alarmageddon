"""Die Uhr eines Videostroms (2.56.0): aus der Zeit im Strom und der Ankunft wird die Zeit der Aufnahme."""

from __future__ import annotations

import random

import pytest

from custom_components.alarmageddon import camera_clock as cc
from custom_components.alarmageddon.camera_clock import StreamClock

LATENCY = 0.12  # so lange ist ein Bild mindestens unterwegs


def run(clock: StreamClock, frames: list[tuple[float, float]]) -> list[float]:
    """frames: (Zeit im Strom, Ankunft). Zurück: der Fehler je Bild gegenüber der wahren Aufnahme (Ankunft des schnellsten Wegs)."""
    return [clock.taken(at, now) - (at + frames[0][1] - frames[0][0]) for at, now in frames]


def test_bursts_of_the_network_do_not_reach_the_time() -> None:
    """Eine Kamera im WLAN: jedes Bild ist zufällig bis zu 0,3 s länger unterwegs. Die Zeit der Aufnahme stimmt trotzdem auf wenige Hundertstel."""
    rnd = random.Random(1)
    start = 1000.0
    frames = [(n * 0.5, start + n * 0.5 + LATENCY + (0.0 if n % 7 == 0 else rnd.uniform(0, 0.3))) for n in range(200)]
    clock = StreamClock()
    errors = run(clock, frames)
    assert max(abs(e) for e in errors) < 0.01 and not clock.bad
    # Der Abstand der Zeiten ist der der Aufnahme, nicht der der Ankunft
    taken = [at + start + LATENCY + e for (at, _now), e in zip(frames, errors)]
    assert all(b - a == pytest.approx(0.5, abs=0.01) for a, b in zip(taken, taken[1:]))


def test_the_first_images_of_a_slow_start_catch_up() -> None:
    """Das erste Bild war länger unterwegs als die folgenden: sobald ein schnelleres kommt, gilt dessen Laufzeit. Nie eine Zeit nach der Ankunft."""
    clock = StreamClock()
    assert clock.taken(0.0, 100.25) == 100.25  # noch unbekannt: die Ankunft
    assert clock.taken(0.5, 100.5 + 0.05) == pytest.approx(100.55)
    assert clock.taken(1.0, 101.0 + 0.3) == pytest.approx(101.05)  # 0,25 s länger unterwegs: die Zeit bleibt die der Aufnahme
    for n, late in enumerate([0.4, 0.05, 0.2, 0.02, 0.3, 0.0], start=3):
        now = 100.0 + n * 0.5 + late
        assert clock.taken(n * 0.5, now) <= now + 1e-9


def test_a_stall_keeps_the_times_of_the_images() -> None:
    """Das Netz stockt drei Sekunden, dann kommen alle Bilder auf einmal: jedes behält die Zeit seiner Aufnahme (bis 2.55.0 trugen alle die der Ankunft)."""
    frames = [(n * 0.5, 50.0 + n * 0.5 + LATENCY) for n in range(30)]
    frames += [(15.0 + n * 0.5, 50.0 + 18.0 + LATENCY + n * 0.001) for n in range(6)]  # sechs Bilder aus drei Sekunden, zusammen angekommen
    frames += [(18.0 + n * 0.5, 50.0 + 18.0 + n * 0.5 + LATENCY + 0.01) for n in range(1, 20)]
    clock = StreamClock()
    assert max(abs(e) for e in run(clock, frames)) < 0.02 and not clock.bad


def test_a_camera_clock_that_runs_a_little_slow_is_followed() -> None:
    """Die Uhr der Kamera geht ein Promille nach: die Zeit der Aufnahme wandert mit, ohne Sprung, und die Uhr gilt weiter."""
    frames = [(n * 0.5 * 0.999, 10.0 + n * 0.5 + LATENCY) for n in range(2000)]
    clock = StreamClock()
    taken = [clock.taken(at, now) for at, now in frames]
    assert not clock.bad and all(now - t < 0.05 for (_at, now), t in zip(frames, taken))
    assert all(0.4 < b - a < 0.6 for a, b in zip(taken, taken[1:]))


@pytest.mark.parametrize("rate", [1.06, 1.25, 20.0], ids=["etwas-zu-schnell", "zu-schnell", "viel-zu-schnell"])
def test_a_camera_clock_with_a_wrong_rate_is_reported(rate) -> None:
    """Läuft die Zeit im Strom deutlich schneller als die echte, taugt sie nicht für den Takt: die Uhr meldet es nach kurzer Messung."""
    clock = StreamClock()
    for n in range(cc.WINDOW + cc.RATE_TIMES * cc.RATE_FRAMES + 2):
        clock.taken(n * 0.5 * rate, 10.0 + n * 0.5 + LATENCY)
    assert clock.bad and not clock.behind


@pytest.mark.parametrize("rate", [0.5, 0.8, 0.94], ids=["halb-so-schnell", "zu-langsam", "etwas-zu-langsam"])
def test_images_that_arrive_later_and_later_mean_the_machine_cannot_keep_up(rate) -> None:
    """
    Meldung des Nutzers 2027-01-02 (Raspberry Pi, zwei Kameras): "immer noch zu ruckelig, teilweise springt das immer noch 3 Sekunden". Kommt der Rechner mit
    dem Dekodieren nicht nach, rückt die Zeit im Strom langsamer vor als die echte, und jedes Bild ist älter als das vorige. Das meldet die Uhr als Rückstand,
    nie als unbrauchbare Uhr der Kamera: die Ankunft zu zählen hülfe nichts.
    """
    clock = StreamClock()
    for n in range(cc.WINDOW):
        clock.taken(n * 0.5, 10.0 + n * 0.5 + LATENCY)
    assert not clock.behind
    at, now = cc.WINDOW * 0.5, 10.0 + cc.WINDOW * 0.5 + LATENCY
    late = 0.0
    while late < cc.BEHIND + 0.5 * (cc.WINDOW + 2):  # bis auch das älteste Bild der Messung mehr als BEHIND zu spät ist
        at += 0.5 * rate
        now += 0.5
        late += 0.5 * (1 - rate)
        clock.taken(at, now)
    assert clock.behind and not clock.bad
    # Holt er wieder auf (die Last ist weg), endet die Meldung
    for _ in range(3 * cc.WINDOW):
        at += 0.5
        now += 0.5 * 0.2 if late > 0 else 0.5
        late = max(0.0, late - 0.4)
        clock.taken(at, now)
    assert not clock.behind and not clock.bad


def test_a_stall_of_the_network_is_not_falling_behind() -> None:
    """Das Netz stockt fünf Sekunden, dann kommen alle Bilder auf einmal: das holt sich von selbst auf und ist kein Rückstand."""
    clock = StreamClock()
    frames = [(n * 0.5, 50.0 + n * 0.5 + LATENCY) for n in range(40)]
    frames += [(20.0 + n * 0.5, 50.0 + 25.0 + LATENCY + n * 0.001) for n in range(10)]
    frames += [(25.0 + n * 0.5, 50.0 + 25.0 + n * 0.5 + LATENCY) for n in range(1, 60)]
    flags = [(clock.taken(at, now), clock.behind)[1] for at, now in frames]
    assert not any(flags) and not clock.bad


@pytest.mark.parametrize("rate", [0.98, 0.999, 1.0, 1.001, 1.02])
def test_a_camera_clock_that_is_nearly_right_counts(rate) -> None:
    clock = StreamClock()
    for n in range(600):
        clock.taken(n * 0.5 * rate, 10.0 + n * 0.5 + LATENCY)
    assert not clock.bad


def test_one_bad_measurement_is_not_enough() -> None:
    """Eine einzelne Störung (eine Messung lang läuft die Zeit im Strom zu schnell) reicht nicht, auch nicht drei weit auseinander: gezählt wird nur am Stück."""
    clock = StreamClock()
    at = now = 0.0
    for n in range(cc.WINDOW + 14 * cc.RATE_FRAMES + 2):
        wrong = any(start < n - cc.WINDOW <= start + cc.RATE_FRAMES for start in (0, 4 * cc.RATE_FRAMES, 8 * cc.RATE_FRAMES))
        at += 0.5 * (1.1 if wrong else 1.0)
        now += 0.5
        clock.taken(at, now)
    assert not clock.bad


def test_a_jump_is_a_new_start_and_many_jumps_are_reported() -> None:
    clock = StreamClock()
    now = 500.0
    assert clock.taken(10.0, now) == now
    assert clock.taken(10.5, now + 0.5) == pytest.approx(now + 0.5)
    # Die Zeit im Strom läuft zurück (die Kamera begann neu): ab hier gilt der neue Anfang, nie eine Zeit in der Vergangenheit
    assert clock.taken(0.2, now + 1.0) == pytest.approx(now + 1.0) and not clock.bad
    assert clock.taken(0.7, now + 1.5) == pytest.approx(now + 1.5)
    # Sie springt weit voraus
    assert clock.taken(900.0, now + 2.0) == pytest.approx(now + 2.0) and not clock.bad
    # Der dritte Sprung in kurzer Zeit: diese Uhr taugt nichts
    assert clock.taken(3.0, now + 2.5) == pytest.approx(now + 2.5) and clock.bad


def test_jumps_far_apart_are_no_reason() -> None:
    clock = StreamClock()
    at, now = 0.0, 0.0
    for jump in range(6):
        for _ in range(200):  # 100 Sekunden ruhiger Lauf zwischen zwei Sprüngen
            at += 0.5
            now += 0.5
            clock.taken(at, now)
        at -= 50.0
    assert not clock.bad


def test_a_stream_whose_time_stands_still_is_reported() -> None:
    """
    Die Zeit im Strom bleibt fast stehen (so schreibt ffmpeg sie, nachdem die Kamera ihre Uhr zurückgestellt hat): alle Bilder kommen viel später, als ihre Zeit
    sagt. Die Uhr fängt immer wieder neu an und meldet bald, dass sie nichts taugt.
    """
    clock = StreamClock()
    for n in range(cc.WINDOW):
        clock.taken(n * 0.5, 100.0 + n * 0.5)
    base, now = clock.base, 100.0 + cc.WINDOW * 0.5
    for n in range(4 * cc.WINDOW):
        assert clock.taken(cc.WINDOW * 0.5 + n * 0.001, now + n * 0.5) <= now + n * 0.5
    assert clock.bad and clock.base > base + cc.JUMP
