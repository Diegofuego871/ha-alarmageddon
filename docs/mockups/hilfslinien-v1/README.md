# Hilfslinien beim Verschieben von Sensoren (v1)

**Entscheid des Nutzers (2026-12-08):** Variante **B** (Linie über den ganzen Plan), "das gleich auch bei anderen Elementen wie wenn man den Raumnamen manuell
platziert". Umgesetzt in 1.183.0 für Sensoren und frei gesetzte Namen. Anders als unten beschrieben merkt sich der Schalter "Hilfslinien" nichts über das
Schliessen des Editors hinaus (wie das Raster, das sich ebenfalls nicht merkt).

Wunsch des Nutzers (2026-12-08, Bild des Plan-Editors mit zwei Bewegungsmeldern übereinander): "Könnte man beim Verschieben noch Hilfslinien anzeigen?
Damit es zum Beispiel einfach ist, Sensoren genau auf einer Flucht auszurichten? Wenn man dann sehr nah an der Flucht eines anderen Sensors ist, könnte er
dort etwas festkleben als Hilfe. ... so wie in PowerPoint."

Gezeichnet im echten Plan-Editor des Nachbaus (helles Theme, grüne Akzentfarbe, erfundener Grundriss aus `plan-drehen-v1`). Der Bewegungsmelder im
Wohnzimmer wird gerade gezogen: er steht senkrecht unter dem Fenster der Küche und waagrecht auf der Höhe von Rauchmelder und Bewegungsmelder im Flur. Die
Linien sind von Hand eingezeichnet, alles andere ist das Panel, wie es ist.

## Machbarkeit

Machbar, ohne Änderung am Server: beim Ziehen rechnet der Editor jede Lage schon heute neu (`planedit.js`, Zweig `mark`, dort sitzt auch das Einrasten am
Raster). Dazu kämen die Fluchten der übrigen Sensoren desselben Stockwerks: liegt die Mitte des gezogenen Sensors waagrecht oder senkrecht nahe an der Mitte
eines anderen, rastet er dort ein und die Linie erscheint; beides unabhängig (eine senkrechte und eine waagrechte Flucht zugleich). Gerechnet wird in der
Lage, wie man sie sieht (auch bei gedrehtem Planbild), die Nähe in Bildschirmpunkten (rund 8 px, bei jedem Zoom gleich). Die Linien verschwinden beim
Loslassen; gespeichert wird nur die Lage des Sensors, wie bisher.

## Varianten

Computer:

![](uebersicht-computer.png)

Handy:

![](uebersicht-handy.png)

| Variante | Computer | Handy |
| --- | --- | --- |
| Heute | ![](heute-computer.png) | ![](heute-handy.png) |
| A | ![](a-computer.png) | ![](a-handy.png) |
| B | ![](b-computer.png) | ![](b-handy.png) |
| C | ![](c-computer.png) | ![](c-handy.png) |

- **A: Linie zwischen den Sensoren (Empfehlung).** Wie die intelligenten Führungslinien in PowerPoint: eine feine Linie in der Akzentfarbe vom gezogenen
  Sensor bis zum letzten Sensor derselben Flucht; die Sensoren in der Flucht tragen einen schwachen Ring. Man sieht sofort, woran man ausgerichtet ist.
- **B: Linie über den ganzen Plan.** Gestrichelt von Rand zu Rand, die Sensoren in der Flucht ebenfalls mit Ring. Wirkt wie ein Lineal, zeigt aber weniger
  deutlich, welcher Sensor die Flucht gibt.
- **C: wie A, dazu Bereiche und Zonen.** Zusätzlich rastet der Sensor an der Mitte (und den Kanten) des Bereichs oder der Zone ein, in der er liegt; ein
  kleines Schild nennt sie ("Mitte Wohnzimmer"). Mehr Hilfe, aber auch mehr Linien.

Für alle gleich:

- **Schalter "Hilfslinien"** neben "Raster" im Steuerkreuz (Standard an, je Gerät gemerkt wie das Raster).
- **Am Computer:** mit gedrückter Alt-Taste (Mac: Wahltaste) zieht man ohne Hilfslinien und ohne Einrasten (wie in PowerPoint); der Hinweis unter der Fläche
  nennt es.
- **Am Handy:** gleich beim Ziehen mit dem Finger; ohne Taste schaltet man sie mit dem Schalter ab.
- **Steuerkreuz und Pfeiltasten** verschieben immer genau um den Schritt, ohne Einrasten (wer fein justiert, will nicht springen).
- Gilt für Sensoren. Ob auch der frei gesetzte Name einer Form (Lage "Frei") einrasten soll, wäre eine Erweiterung.

## Einschätzung

- **A** zeigt genau das, was man beim Ausrichten wissen will (woran), und stört den Plan am wenigsten.
- **B** ist ruhiger in der Form, aber eine Linie über alles verdeckt Raumnamen und sagt nicht, welcher Sensor gemeint ist.
- **C** hilft zusätzlich beim Mittig-Setzen in einem Raum, bringt aber mehr Einrasten, das auch stören kann (zwei Ziele nahe beieinander).

Empfehlung: **A**.

Aufruf: in `tests/panel` `node ../../docs/mockups/hilfslinien-v1/src/shots.mjs`, danach im Ordner des Mockups `python3 src/overview.py`.
