"""
Die Uhr eines Videostroms (2.56.0, Meldung des Nutzers 2027-01-02: "Irgendwie werden nicht sauber alle 0,5 Sekunden Bilder erfasst").

Jedes Bild des Films trägt die Zeit, die es im Strom hat (camera_fetch.Shot.at). Diese Uhr macht daraus die Zeit der Aufnahme. Bis 2.55.0 galt als Zeit eines
Bilds der Moment, in dem es bei Home Assistant ankam: eine Kamera im WLAN liefert in Schüben, und gemessen lagen die Zeitstempel dann zwischen 6 ms und 1,1 s
auseinander, obwohl die Kamera gleichmässig aufnahm.

Das Verfahren ist das der kürzesten Laufzeit: ein Bild kommt nie an, bevor es aufgenommen ist, und das schnellste Bild der letzten Zeit zeigt, wie lange der
Weg mindestens dauert. Alle anderen waren nur länger unterwegs. Die Zeit der Aufnahme ist darum die Zeit im Strom plus der kleinste Abstand zur Ankunft
(`base`). Nach unten folgt `base` sofort (ein schnelleres Bild ist ein Beweis), nach oben nur langsam (eine Uhr der Kamera, die leicht nachgeht).

Taugt die Uhr der Kamera nichts (sie läuft deutlich zu schnell, sie steht oder sie springt immer wieder), sagt die Uhr es (`bad`): dann zählt für diese
Kamera die Ankunft bei ffmpeg (past_vision.py).

Rückstand (2.58.0, Meldung des Nutzers 2027-01-02: "immer noch zu ruckelig, teilweise springt das immer noch 3 Sekunden", auf einem Raspberry Pi mit zwei
Kameras über RTSP). Kommen alle Bilder der letzten Zeit Sekunden später an als die schnellsten dieser Verbindung, und läuft die Zeit im Strom dabei weiter,
kommt der Rechner mit dem Dekodieren nicht nach (oder das Netz mit dem Strom): `behind`. Gemessen mit einer 2K-Kamera in H.265 und einem Achtel eines
Prozessorkerns: die Hälfte der Bilder, bis 18 Sekunden alt, und Löcher, sobald die Kamera Daten verwirft. Das ist kein Fehler der Uhr der Kamera, und die
Ankunft zu zählen hilft nicht: das Rad meldet es nur (past_vision.py), das Panel sagt es.
"""

from __future__ import annotations

from collections import deque

WINDOW = 20  # an so vielen Bildern zeigt sich die kürzeste Laufzeit
SLEW = 0.1  # um höchstens diesen Anteil der vergangenen Zeit rückt die Uhr nach oben nach
JUMP = 2.0  # Sekunden: ein grösserer Sprung ist kein Verzug mehr, sondern ein neuer Anfang
RATE_FRAMES = 40  # über so viele Bilder misst die Uhr, ob die der Kamera richtig geht
RATE_MAX = 0.04  # so viel darf sie abweichen (eine Sekunde in 25)
RATE_TIMES = 3  # so oft hintereinander muss die Messung danebenliegen (eine einzelne Störung reicht in zwei Messungen hinein)
JUMPS = 3  # so viele Sprünge in JUMPS_WITHIN Sekunden: die Uhr der Kamera taugt nichts
JUMPS_WITHIN = 120.0
BEHIND = 3.0  # Sekunden, die alle Bilder der letzten Zeit später kommen als die schnellsten dieser Verbindung: der Rechner kommt nicht nach
STUCK = 0.1  # läuft die Zeit im Strom langsamer als dieser Anteil der echten, steht sie (die Uhr taugt nichts); sonst ist es Rückstand


class StreamClock:
    """Die Uhr einer Verbindung. Alle Zeiten sind Sekunden auf derselben Uhr wie `now` (die der Ereignisschleife)."""

    def __init__(self) -> None:
        self.base: float | None = None
        self.bad = False
        self.behind = False
        self._best = 0.0  # die kürzeste Laufzeit dieser Verbindung seit ihrem Anfang
        self._seen: deque[tuple[float, float]] = deque(maxlen=WINDOW)  # Ankunft und Zeit im Strom der letzten Bilder
        self._offsets: deque[float] = deque(maxlen=WINDOW)
        self._last = 0.0
        self._jumps: deque[float] = deque(maxlen=JUMPS)
        self._mark: tuple[float, float] | None = None  # Zeit im Strom und kürzeste Laufzeit zu Beginn der laufenden Messung
        self._count = 0
        self._off = 0

    def taken(self, at: float, now: float) -> float:
        """Wann wurde das Bild mit der Zeit `at` im Strom aufgenommen? `now`: seine Ankunft. Nie danach: `base` ist nie grösser als der Abstand dieses Bilds."""
        offset = now - at
        if self.base is None:
            self._anchor(offset, now, first=True)
        elif at < self._last or offset < self.base - JUMP:
            self._anchor(offset, now)  # die Zeit im Strom lief zurück oder sprang voraus
        else:
            self._offsets.append(offset)
            self._seen.append((now, at))
            self._best = min(self._best, offset)
            floor = min(self._offsets)
            if floor > self.base + JUMP:
                # Alle Bilder der letzten Zeit kamen viel später. Steht die Zeit im Strom dabei (fast), taugt sie nichts; läuft sie weiter, ist es Rückstand
                (first_now, first_at), (last_now, last_at) = self._seen[0], self._seen[-1]
                if last_at - first_at < STUCK * (last_now - first_now):
                    self._anchor(floor, now)
                else:
                    self.base, self._mark, self._count, self._off = floor, None, 0, 0
            elif floor < self.base:
                self.base = floor
            else:
                self.base = min(floor, self.base + SLEW * (at - self._last))
            self._rate(at, floor)
            # Mit etwas Abstand zwischen Ein und Aus: sonst flackerte der Hinweis an der Grenze
            self.behind = len(self._offsets) == WINDOW and min(self._offsets) - self._best > (BEHIND / 2 if self.behind else BEHIND)
        self._last = at
        return self.base + at

    def _anchor(self, offset: float, now: float, first: bool = False) -> None:
        self.base = self._best = offset
        self.behind = False
        self._seen.clear()
        self._offsets.clear()
        self._offsets.append(offset)
        self._mark = None
        self._count = self._off = 0
        if not first:
            self._jumps.append(now)
            self.bad = self.bad or (len(self._jumps) == JUMPS and now - self._jumps[0] <= JUMPS_WITHIN)

    def _rate(self, at: float, floor: float) -> None:
        """
        Geht die Uhr der Kamera zu schnell? Dann sinkt die kürzeste Laufzeit stetig. Steigt sie stetig, kommen die Bilder immer später: das ist fast nie eine
        langsame Uhr, sondern Rückstand (`behind`), und dafür ist die Ankunft kein besseres Mass.
        """
        self._count += 1
        if self._mark is None:
            if len(self._offsets) == WINDOW:
                self._mark, self._count = (at, floor), 0
        elif self._count >= RATE_FRAMES and at > self._mark[0]:
            drift = (floor - self._mark[1]) / (at - self._mark[0])
            self._off = self._off + 1 if drift < -RATE_MAX else 0
            self.bad = self.bad or self._off >= RATE_TIMES
            self._mark, self._count = (at, floor), 0
