# Stockwerk hinzufügen im Plan-Editor (v1)

Wunsch des Nutzers (2026-12-06): "Das Plus mit gestrichelt und Kreis gefällt mir nicht so wirklich. Könnte man nicht oben den Schieber um 1
erweitern und dort den Plus-Button einbauen, vielleicht noch farblich hervorgehoben, dass es klar ist. Macht doch mal 3 Designvorschläge."

Gezeichnet im echten Panel des Nachbaus (dunkles Theme, grüne Akzentfarbe, erfundene Stockwerke "Keller", "Erdgeschoss", "Garage").
Quelle: `src/shots.mjs` (Aufruf in `tests/panel`: `node ../../docs/mockups/stockwerk-plus-v1/src/shots.mjs`).

Für alle drei Varianten gleich:

- Das Plus ist der letzte Reiter der Stockwerk-Leiste, nach einem feinen Trennstrich. Es ist eine Aktion, kein Stockwerk: es bekommt nie
  die Kapsel und öffnet wie heute das Formular "Stockwerk hinzufügen".
- Der Stift daneben (Stockwerke verwalten) bleibt der runde Knopf wie überall (44 px).
- Kein gestrichelter Kreis mehr.

| Variante | Beschreibung | Handy | Computer |
| --- | --- | --- | --- |
| Heute | Gestrichelter Kreis mit Plus neben der Leiste | ![](heute-handy.png) | ![](heute-computer.png) |
| A · Plus in der Akzentfarbe | Schlicht: nur das grüne Plus im Reiter | ![](a-handy.png) | ![](a-computer.png) |
| B · Kachel (Empfehlung) | Weiche Kachel in der Akzentfarbe wie bei "Voreinstellungen"; am Computer mit dem Wort "Stockwerk" | ![](b-handy.png) | ![](b-computer.png) |
| C · Gefüllter Kreis | Am stärksten hervorgehoben: grüner Kreis mit weissem Plus | ![](c-handy.png) | ![](c-computer.png) |

Empfehlung B: als Aktion klar erkennbar, ohne neue Form (dieselbe Kachel wie bei den Knöpfen neben Pillen), am Computer mit Text.
A ist leicht zu übersehen, C bringt eine runde Form in eine eckige Leiste.
