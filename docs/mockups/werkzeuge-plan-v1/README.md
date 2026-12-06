# Werkzeuge des Plan-Editors gliedern (v1)

Wunsch des Nutzers (2026-12-06): "Die Werkzeuge sind irgendwie zu wenig strukturiert. Bei Rechteck und Vieleck geht es um Zeichnen. Bei Sensor um
Platzieren? Könnte man das irgendwie besser strukturieren?"

Gezeichnet im echten Panel des Nachbaus (dunkles Theme, grüne Akzentfarbe, erfundener Plan). Nur die Werkzeugleiste ist ersetzt; Stockwerke,
Fläche, Seitenleiste und Fusszeile sind wie heute. Quelle: `src/shots.mjs` (Aufruf in `tests/panel`: `node ../../docs/mockups/werkzeuge-plan-v1/src/shots.mjs`).

| Variante | Beschreibung | Handy | Computer |
| --- | --- | --- | --- |
| Heute | Vier gleichwertige Werkzeuge | ![](heute-handy.png) | ![](heute-computer.png) |
| A · Gruppen mit Überschrift | Eine Leiste wie heute, darüber "Bearbeiten", "Platzieren", "Zeichnen", Trennstriche zwischen den Gruppen | ![](a-handy.png) | ![](a-computer.png) |
| B · Drei Werkzeuge, Form darunter (Empfehlung) | "Verschieben", "Platzieren", "Zeichnen"; erst mit "Zeichnen" erscheint die Wahl der Form "Rechteck" oder "Vieleck" | ![](b-verschieben-handy.png) ![](b-zeichnen-handy.png) | ![](b-verschieben-computer.png) ![](b-zeichnen-computer.png) |
| C · Verschieben und Hinzufügen | Nur "Verschieben" und "Hinzufügen"; "Hinzufügen" öffnet eine Auswahl mit Erklärung (am Handy von unten, am Computer daneben) | ![](c-handy.png) ![](c-offen-handy.png) | ![](c-computer.png) ![](c-offen-computer.png) |

Empfehlung B: drei klare Tätigkeiten mit Verben, genau so viele Reiter, wie es Arten von Arbeit gibt. Die Form ist eine Eigenschaft des Zeichnens
und erscheint nur dann; die letzte Wahl bleibt gemerkt, wer meist Rechtecke zeichnet, wählt sie nie wieder. Am Handy wird die Leiste ruhiger (drei
statt vier Reiter), am Computer stehen die zwei Formen eingerückt unter "Zeichnen".

A ändert am wenigsten, die Überschriften machen die Leiste aber höher und kleinteiliger. C ist am aufgeräumtesten, braucht aber für jedes Setzen
und Zeichnen einen Tipp mehr und versteckt, was es gibt.

Für alle Varianten gleich: was die Werkzeuge tun, ändert sich nicht (dieselben Abläufe, dieselben Tasten), nur ihre Anordnung und Namen.
