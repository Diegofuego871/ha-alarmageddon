# Plan der Übersicht: ganze Breite und Drehen (v1)

**Entscheid des Nutzers (2026-12-08):** "Das Einzige, was ich möchte, ist, dass mehr Fläche nutzbar ist, um den Plan zu verschieben ... drehen nur beim
Planbild, einfach die nutzbare Fläche erweitern, dass sie nicht durch die gestrichelte Linie limitiert ist. Mehr möchte ich nicht." Umgesetzt in 1.182.0 ist
nur das Bild "A, nicht gedreht" (Fläche über die ganze Breite); **kein Drehen in der Ansicht** (die Varianten A bis C zum Drehen entfallen), die Zoomleiste
bleibt unten rechts in der Fläche, am Handy ändert sich nichts. Drehen gibt es weiter allein unter "Planbild" im Editor.

Wunsch des Nutzers (2026-12-08, Bild eines Plans im Hochformat mit leeren Flächen links und rechts): "Wieso geht dieser Bereich nicht auch weiter raus?"
Danach: "Es soll dem User überlassen sein. Wenn er ihn weiter raus bewegen möchte oder drehen etc., soll er das dürfen. Wichtig ist auch das Handy zu
beachten."

Gezeichnet im echten Panel des Nachbaus (helles Theme, grüne Akzentfarbe) mit einem erfundenen Grundriss im Hochformat (`src/floor.mjs`, 1000 × 1450
Planeinheiten). "Heute" ist das Panel, wie es ist; in den Varianten sind Lage und Drehung der Fläche und die Knöpfe der Zoomleiste von Hand gesetzt.

## Warum der Bereich heute schmal ist

Der Rahmen der Ansicht (`[data-pv-view]`) hat seit 1.114.0 immer die Form des Plans: am Computer so hoch wie der sichtbare Bereich, die Breite folgt
daraus. Bei einem Plan im Hochformat bleibt er schmal, links und rechts ist die Karte leer, und alles ausserhalb des Rahmens wird abgeschnitten (im Bild
"Heute" bei 90 % der linke Rand). Zoom und Lage sind als Anteile dieses Rahmens gespeichert (Schloss je Gerät, "Ansicht festlegen" im Editor).

## Vorschlag für alle Varianten

- **Die Fläche zum Zoomen und Verschieben reicht über die ganze Karte**, wie die Fläche im Editor. Ungezoomt steht der Plan eingepasst in der Mitte, wie
  heute. Gezoomt, verschoben oder gedreht nutzt er die ganze Breite und wird erst am Rand der Karte abgeschnitten. Wie weit man ihn hinausschiebt, bestimmt
  der Nutzer; nur ein Teil bleibt immer sichtbar (wie heute und im Editor).
- **Die gespeicherten Ansichten behalten ihre Bedeutung:** Zoom und Lage beziehen sich weiter auf den eingepassten Plan, nichts wird umgerechnet.
- **Die Zoomleiste steht nie auf dem Plan** (wie im Editor seit 1.168.1): am Computer in der Fusszeile der Karte zwischen Legende und "Plan bearbeiten"
  (die Karte wird nicht höher), am Handy in einer eigenen Zeile direkt unter der Fläche (heute deckt sie dort einen Teil des Plans ab).
- **Drehen gilt je Gerät und je Stockwerk**, gemerkt mit der Diskette wie Zoom und Lage: am Computer quer, am Handy hochkant, ohne dass das eine das andere
  ändert. Am Handy folgt die Höhe der Fläche dem gedrehten Plan (gedreht wird sie flacher, die ganze Breite bleibt genutzt).
- Der Editor bleibt ungedreht (Zeichnen und Platzieren in gedrehter Lage wären ein eigener Umbau); die Lage des Planbilds für alle stellt man weiter dort
  unter "Planbild" ein. Die Karte fürs Dashboard zeichnet mit demselben Baustein und bekommt dasselbe.

## Varianten

Computer (1400 px):

![](uebersicht-computer.png)

Handy (390 px):

![](uebersicht-handy.png)

| Bild | Computer | Handy |
| --- | --- | --- |
| Heute | ![](heute-computer.png) | ![](heute-handy.png) |
| A, nicht gedreht | ![](a-computer.png) | ![](a-handy.png) |
| A, 90° gedreht | ![](a-computer-gedreht.png) | ![](a-handy-gedreht.png) |
| B, 90° gedreht | ![](b-computer-gedreht.png) | ![](b-handy-gedreht.png) |
| C, frei gedreht | ![](c-computer-frei.png) | ![](c-handy-frei.png) |

- **A: zwei Knöpfe "90° nach links" und "90° nach rechts"** in der Zoomleiste (dieselben Symbole wie unter "Planbild" im Editor). Klar und genau, vier
  Lagen.
- **B: ein Knopf "Drehen"**, jeder Tipp 90° im Uhrzeigersinn. Am wenigsten Platz, zurück braucht drei Tipps.
- **C: wie A, dazu frei drehen**: am Handy mit zwei Fingern (wie in einer Karte, zusammen mit dem Zoom), am Computer mit Umschalt + Mausrad; nahe 0°, 90°,
  180° und 270° rastet es ein, der Winkel steht zwischen den Knöpfen.

## Einschätzung

- **A** deckt den häufigsten Fall ab (Hochformat am Computer quer legen) und bleibt eindeutig; nie eine schiefe Lage aus Versehen.
- **B** spart einen Knopf, ist aber umständlicher zurück.
- **C** lässt dem Nutzer am meisten Freiheit, wie gewünscht ("es soll dem User überlassen sein"). Risiko: beim Zoomen mit zwei Fingern dreht der Plan leicht
  mit; das Einrasten fängt kleine Winkel ab. Eine schiefe Lage zeigt Namen und Symbole weiter aufrecht.

Empfehlung: **C** (A mit freiem Drehen und Einrasten), weil der Wunsch ausdrücklich freie Hand verlangt; wer nur 90° will, nutzt die Knöpfe.

Aufruf: in `tests/panel` `node ../../docs/mockups/plan-drehen-v1/src/shots.mjs`, danach im Ordner des Mockups `python3 src/overview.py`.
