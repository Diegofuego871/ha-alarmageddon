# Diskette mit Auge (v1)

Wunsch des Nutzers (2026-12-07): "Kannst du die diskette noch mit einem auge ergänzen? Mach vorschläge". Danach, mit einem Bildschirmfoto des
Knopfs "Ansicht": "Mach zusätzlich vorschläge der buttons in diesem design. Aber immer mit diskette. Es muss aber kein runder button sein".

Gemeint ist der Knopf "Ansicht auf diesem Gerät speichern" (`data-pv="view-keep"`), der bei offenem Schloss direkt rechts neben den Stockwerken
steht. Gezeichnet im echten Panel des Nachbaus (dunkles Theme, grüne Akzentfarbe, erfundener Plan), das Schloss offen und die Ansicht gezoomt: der
Knopf ist dann wählbar. Die Nahaufnahmen (`nah.png`) zeigen jede Variante hell und dunkel, wählbar und gesperrt (ohne Änderung des Ausschnitts).
Quelle: `src/shots.mjs` (Aufruf in `tests/panel`: `node ../../docs/mockups/diskette-auge-v1/src/shots.mjs`), die Symbole stehen in `src/icons.json`.

## Rund (wie heute)

| Variante | Computer | Handy |
| --- | --- | --- |
| Heute: Diskette | ![](heute-computer.png) | ![](heute-handy.png) |
| A: Diskette, Auge als Plakette unten rechts | ![](a-computer.png) | ![](a-handy.png) |
| B: Auge, Diskette als Plakette unten rechts | ![](b-computer.png) | ![](b-handy.png) |
| C: Diskette, das runde Etikett ist ein Auge | ![](c-computer.png) | ![](c-handy.png) |
| D: Diskette und Auge nebeneinander, Kapsel | ![](d-computer.png) | ![](d-handy.png) |

## Eckig mit Kachel (wie "Ansicht")

Aufbau wie der Knopf "Ansicht" (`.ag-btn.ag-toolbtn`): Ecken 12 px, Symbol in der Kachel in der Akzentfarbe, gesperrt wird die Kachel grau.

| Variante | Computer | Handy |
| --- | --- | --- |
| E: Symbol B (Auge mit Diskette), nur Symbol | ![](e-computer.png) | ![](e-handy.png) |
| F: Symbol A (Diskette mit Auge), nur Symbol | ![](f-computer.png) | ![](f-handy.png) |
| G: Symbol A mit Text "Ansicht speichern" (am Handy nur das Symbol) | ![](g-computer.png) | ![](g-handy.png) |
| H: Symbol C (Diskette, Etikett als Auge), nur Symbol | ![](h-computer.png) | ![](h-handy.png) |

## Nahaufnahmen

![](nah.png)

## Einschätzung

- **A / F (Diskette mit Auge-Plakette):** die Diskette bleibt das Hauptsymbol, das Auge ist auch am Handy klar zu erkennen. Am wenigsten
  Umgewöhnung.
- **B / E (Auge mit Disketten-Plakette):** gleiche Familie wie "Ansicht" (Auge mit Zahnrad). Aber die kleine Diskette liest sich in 20 px wie ein
  Vorhängeschloss, und direkt daneben steht das Schloss des Plans: Verwechslungsgefahr.
- **C / H (Etikett als Auge):** ruhig und kompakt, das Auge ist aber nur rund 8 px breit und geht leicht unter; gesperrt wirkt es wie eine leere
  Diskette.
- **D (Kapsel mit beiden Symbolen):** am deutlichsten, aber 76 px breit und bricht die Regel "runde Knöpfe sind überall gleich"; am Handy nimmt sie
  den Stockwerken Platz.
- **G (mit Text):** am Computer selbsterklärend und genau wie "Ansicht" (Computer mit Text, Handy nur Symbol). Der Knopf wird am Computer rund 175 px
  breit; neben den Stockwerken ist dort Platz.
- Eckig mit Kachel (E bis H): wählbar ist die Kachel grün, gesperrt grau. Der Unterschied ist etwas schwächer als heute (dort trägt der wählbare
  Knopf zusätzlich einen grünen Rand).

Empfehlung: **G** (eckig mit Kachel, Symbol A; am Computer mit Text "Ansicht speichern", am Handy nur das Symbol, also F). Er folgt genau dem Knopf
"Ansicht" und bleibt mit der Diskette als Hauptsymbol eindeutig vom Schloss getrennt. Wer rund bleiben will: **A**.

**Entscheid des Nutzers (2026-12-07):** E (eckig mit Kachel, Auge mit Disketten-Plakette, überall nur das Symbol). Gebaut in 1.172.0.
