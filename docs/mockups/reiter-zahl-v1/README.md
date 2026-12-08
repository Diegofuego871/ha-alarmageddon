# Zahl oben rechts im Reiter (v1)

Wunsch des Nutzers (2026-12-08): "Kannst du mal Mockups machen, wie es aussehen würde, die Anzahl oben rechts zu platzieren des jeweiligen gewählten
Tab?" Gemeint ist die Leiste "wo?" aus 1.173.0 (Mockup `plan-sensorfilter-v1`): im Fenster einer Zone oder eines Bereichs "In der Zone" (oder "Im
Bereich") / "Nicht platziert" / "Alle", in der Sensorliste des Plan-Editors "Nicht platziert" / "Platziert" / "Alle". Heute stehen Symbol und Zahl
nebeneinander, der Text darunter.

Gezeichnet im echten Panel des Nachbaus (`?plan=sample`, dunkles Theme, grüne Akzentfarbe, erfundene Daten, zwei Sensoren nicht platziert). Je Variante
ist nur CSS ergänzt, das Markup ist das von heute: an der Zählung, den Zahlen, den Pillen "Art" und an der Höhe der Leiste ändert sich nichts.

## Varianten

Handy (390 px), oben das Fenster der Zone "Wohnzimmer", unten die Sensorliste:

![](uebersicht-handy.png)

Computer (1400 px), links das Fenster der Zone, rechts die Sensorliste der Seitenleiste:

![](uebersicht-computer.png)

| Variante | Fenster Computer | Fenster Handy | Liste Computer | Liste Handy |
| --- | --- | --- | --- | --- |
| Heute | ![](heute-fenster-computer.png) | ![](heute-fenster-handy.png) | ![](heute-liste-computer.png) | ![](heute-liste-handy.png) |
| A | ![](a-fenster-computer.png) | ![](a-fenster-handy.png) | ![](a-liste-computer.png) | ![](a-liste-handy.png) |
| B | ![](b-fenster-computer.png) | ![](b-fenster-handy.png) | ![](b-liste-computer.png) | ![](b-liste-handy.png) |
| C | ![](c-fenster-computer.png) | ![](c-fenster-handy.png) | ![](c-liste-computer.png) | ![](c-liste-handy.png) |

- **A: Pille in der Ecke (Empfehlung).** Symbol und Text stehen mittig untereinander, die Zahl als dieselbe Pille wie heute oben rechts im Reiter (grau,
  am gewählten Reiter in der Akzentfarbe).
- **B: Plakette am Symbol.** Die Zahl sitzt etwas kleiner oben rechts am Symbol und überdeckt es zum Teil, mit einem Ring in der Farbe des Grunds.
- **C: Zahl ohne Pille.** Die Zahl steht schlicht oben rechts im Reiter (grau, am gewählten Reiter fett in der Akzentfarbe).

## Einschätzung

- **A** setzt die Zahl genau dorthin, wo du sie eingekreist hast, und behält die Pille, die man von den Pillen "Art" kennt; Symbol und Text stehen ruhig
  in der Mitte, der Text hat die ganze Breite. Nachteil: am Computer sind die Reiter breit (rund 250 px), dort steht die Zahl ein Stück weit weg von
  Symbol und Text; sie bleibt aber im Reiter und damit zugeordnet.
- **B** hält Zahl und Symbol zusammen (am Computer kompakt), sieht aber aus wie ungelesene Meldungen an einem App-Symbol und überdeckt das Symbol; am
  Handy wird es mit 11 px kleiner Schrift eng ("Platziert" mit Haken).
- **C** ist am ruhigsten, aber eine Zahl ohne Pille liest sich schlechter als Zahl des Reiters (sie könnte zum Text daneben gehören) und ist am Handy
  klein; der gewählte Reiter hebt sich nur durch die Farbe ab.

Dreistellige Zahlen (etwa "Alle 129", nachgerechnet, nicht gezeichnet): in A und C bleibt die Zahl auch am Handy rechts neben dem Symbol und über dem Text, in B wächst die Plakette nach rechts über das Symbol hinaus.
Am Handy bricht "Nicht platziert" in der Sensorliste wie heute nicht um (Abstand im Reiter wie heute 2 px seitlich).

Empfehlung: **A**.

Aufruf: in `tests/panel` `node ../../docs/mockups/reiter-zahl-v1/src/shots.mjs`, danach im Ordner des Mockups `python3 src/overview.py`.
