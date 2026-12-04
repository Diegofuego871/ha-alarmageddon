# Plan: Marke "Batterie schwach" und alle Symbole (v1)

Rückmeldung des Nutzers vom 2026-12-04 (Bildschirmfoto Handy, Messwert "4,9 °C"): das Batterie-Symbol am Sensor ist nicht gelungen; dazu eine Vorschau aller Symbole.

Befund heute: oranger Kreis 15 px mit der Umriss-Batterie aus `common.js` (`battery`) in 9 px. Bei dieser Grösse bleibt vom Umriss nur ein heller Fleck, die Batterie ist nicht erkennbar.

Varianten für die Batterie-Marke:

- **A Kapsel mit liegender Batterie** (Empfehlung): orange Kapsel 21 × 14 px, gefüllte liegende Batterie mit fast leerem Pegel. Andere Form als das runde "!" der Störung, auch ohne Farbe unterscheidbar.
- **B Kreis wie die Störung:** 16 px wie das "!", gefüllte stehende Batterie. Einheitlich, aber schmal.
- **C Aufkleber:** die Batterie selbst ist orange, ohne Fläche dahinter.

Ein oranger Punkt ohne Symbol kommt nicht in Frage: ein oranger Punkt heisst im Panel immer "ungespeicherte Änderung".

- `vorschlag-dunkel.png`, `vorschlag-hell.png`: Varianten an Tür, Bewegung, Messwert, ausgelöster Regel, Computer und Handy
- `symbole-dunkel.png`, `symbole-hell.png`: alle Symbole des Plans je Zustand (heutige Gestaltung)
- `src/build.mjs`: erzeugt `src/index.html` aus den echten Symbolpfaden des Panels
