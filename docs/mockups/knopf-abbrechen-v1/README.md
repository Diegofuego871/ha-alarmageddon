# Knopf "Abbrechen" und "Schliessen" mit Symbol (Mockup v1)

Wunsch des Nutzers (2026-12-17): "Die Buttons in der Fusszeile für Abbrechen und Schliessen haben nie ein Icon. Bitte zeichne eines dafür. Mach kurz
Mockups."

Gezeigt im Nachbau des Panels mit erfundenen Daten, an drei Stellen: Fusszeile der Konfiguration ("Abbrechen" neben "Speichern"), Fenster "Routinen"
("Schliessen" neben "Routine hinzufügen") und "3D-Modell bearbeiten" mit einer Änderung ("Abbrechen" zwischen "Speichern" und "Übernehmen").

- `handy.png`: am Handy (390 Punkte breit), dunkles Design.
- `computer.png`: am Computer, helles Design.

Varianten:

- **Heute:** "Abbrechen" und "Schliessen" ohne Symbol, alle anderen Knöpfe der Fusszeile mit.
- **A (Empfehlung): X für beide.** Dasselbe Zeichen wie das runde X oben rechts in jedem Fenster; "Schliessen" und "Abbrechen" tun dasselbe (das
  Fenster ohne zu speichern verlassen, mit Rückfrage bei Änderungen), im 3D-Fenster wechselt derselbe Knopf nur seinen Text.
- **B: ⊘ für "Abbrechen", X für "Schliessen".** Unterscheidet "Änderungen verwerfen" von "Fenster zu". Das Zeichen ⊘ steht sonst für "gesperrt" oder
  "verboten" und wirkt neben "Speichern" streng.
- **C: Pfeil zurück für beide.** Liest sich als "zurück, ohne etwas zu tun"; der Pfeil nach links steht im Panel aber auch für Navigation (Sensoransicht,
  Assistent) und wäre dann doppelt belegt.

**Entscheid des Nutzers (2026-12-17): Variante A ("x für beide"), umgesetzt in 2.30.0.** Umsetzung: an jeder Stelle mit dem Text `t("cancel")` oder `t("close")` als Knopf der Fusszeile, eine Regel wie bei "Speichern trägt
immer die Diskette" und ein Test am Quelltext (`tests/test_panel_icons.py`).

Quelle unter `src/`: `shots.mjs` (aus der Wurzel des Repos `node docs/mockups/knopf-abbrechen-v1/src/shots.mjs`).
