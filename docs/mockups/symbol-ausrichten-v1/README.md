# Symbol für "Auto-Ausrichten" (v1)

Wunsch des Nutzers (2026-12-08, Bildschirmfoto der Knöpfe einer Zone): "hier ein anderes Icon" statt des Magneten. Gezeigt am echten Knopf im Nachbau
(Plan-Editor, Zone "Küche" gewählt, erfundene Daten), links am Computer, rechts am Handy. Quelle: `src/icons.mjs` (die Pfade), `src/shots.mjs` (Aufruf in
`tests/panel`: `node ../../docs/mockups/symbol-ausrichten-v1/src/shots.mjs`).

![](uebersicht.png)

| Variante | Computer | Handy |
| --- | --- | --- |
| Heute: Magnet | ![](heute-computer.png) | ![](heute-handy.png) |
| A: Funken (MDI "creation-outline") | ![](A-computer.png) | ![](A-handy.png) |
| B: An Linie ausgerichtet (MDI "align-horizontal-left") | ![](B-computer.png) | ![](B-handy.png) |
| C: Form in der Wandecke mit Funken (zusammengesetzt) | ![](C-computer.png) | ![](C-handy.png) |

## Einschätzung

- **A** ist das bekannte Zeichen für "automatisch", wird aber oft als KI gelesen und sagt nichts über Wände.
- **B** heisst genau "ausrichten", sieht aber aus wie "linksbündig" in einem Texteditor.
- **C** zeigt, was passiert (eine Form legt sich an die Wand) und dass es von selbst geht; es gibt dieses Symbol sonst nirgends im Panel.

Empfehlung: **C**.

**Entscheid des Nutzers (2026-12-08):** "icon, C". Gebaut in 1.176.0 als Symbol `alignWall` in `panel/common.js`.
