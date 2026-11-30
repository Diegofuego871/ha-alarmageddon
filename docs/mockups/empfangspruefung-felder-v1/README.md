# Empfangsprüfung: Felder im Formular ordnen (Mockup v1)

Anlass (Meldung des Nutzers, 2026-11-30, Bildschirmfoto): Die Felder sind unterschiedlich breit und enden nicht auf derselben Linie
(Rhythmus ganz breit, Uhrzeit ragt weiter nach rechts als "Stunden"). Gewünscht: aufgeräumter, linke Felder höchstens bis zur Hälfte,
rechte Felder schmaler, alle Felder rechts mit gleichem Abstand zum Rand, Uhrzeit links und Wochentag rechts. Die Stufen tragen
die Pfeile aus `empfangspruefung-stufen-v1`, Variante A (vom Nutzer gewählt). Alle Daten sind erfunden.
Quelle: `src/felder.html` (Parameter `?v=now|a|b`), Bilder mit `src/render.mjs`.

| Bild | Inhalt |
|---|---|
| `0-heute-handy.png`, `0-heute-desktop.png` | Stand heute (nachgebaut, ohne den Fehler des Zeitfelds am iPhone) |
| `a-handy.png`, `a-desktop.png` | **Variante A:** zwei gleich breite Spalten. Links Rhythmus, Uhrzeit, Zahl, Anzahl; rechts Wochentag und Einheit. Jedes linke Feld beginnt am selben Rand, jedes rechte endet am selben Rand, nichts geht über die Hälfte. |
| `b-handy.png`, `b-desktop.png` | **Variante B:** Beschriftung rechtsbündig dicht vor dem Feld, alle Felder gleich breit (176 px) und rechtsbündig, wie die Einstellungen von iOS. Die Frist ist Zahl plus Einheit in derselben Breite; das Feld "Anzahl Wiederholungen" ist so gross wie das Zahlfeld der Frist und steht genau darunter (Anpassung nach Rückmeldung 2026-11-30). |

## Vergleich

- **A** bleibt nah am heutigen Aufbau (Beschriftung über dem Feld, wie überall im Panel) und setzt genau um, was du beschrieben hast.
  Zwei Felder rechts bleiben leer (neben Rhythmus und neben Anzahl). Höhe etwas grösser.
- **B** ist am ruhigsten: eine einzige Linie rechts, drei Zeilen weniger Höhe. Dafür bricht "Anzahl Wiederholungen" auf zwei Zeilen um,
  die Einheit muss kurz sein ("Std."), und der Aufbau weicht vom Rest des Panels ab.

## Empfehlung: A

Es entspricht deiner Beschreibung, ändert den Aufbau der übrigen Kapitel nicht und lässt Wochentag und Einheit unter sich in einer Spalte stehen.
Das Zeitfeld liegt in der linken Hälfte und kann den Rand nicht mehr erreichen, auch wenn der Browser es breiter zeichnen will.
