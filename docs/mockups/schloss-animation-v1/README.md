# Schloss der Plan-Ansicht: Animation beim Öffnen und Schliessen (v1)

Wunsch des Nutzers vom 2026-12-04: das Öffnen und Schliessen des Schlosses "leicht & cool" animieren. Zwei Vorschläge, je rund 0,35 s, nur CSS.

- **A · Bügel klappt auf (Empfehlung):** der Bügel hebt sich und schwenkt um das rechte Bein zur Seite, der Körper nickt kurz. Beim Schliessen rastet er mit leichtem Federn ein. Offen und zu unterscheiden sich deutlich.
- **B · Bügel springt hoch:** ruhiger, der Bügel springt nur nach oben, der ganze Knopf federt einmal.

In beiden wechselt der Hintergrund des Knopfs weich zur Akzentfarbe. Das Symbol besteht dafür aus zwei Teilen (Bügel, Körper) statt aus zwei getrennten Symbolen.

- `schloss.gif`: beide Varianten, einmal auf und einmal zu
- `offen.png`: Endzustand offen
- `src/index.html`: Quelle, im Browser anklickbar
