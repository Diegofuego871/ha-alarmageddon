# 3D-Grafik v1: Vorher und Nachher (2.29.0)

Wunsch des Nutzers (2026-12-17): "Kannst du bitte das ganze 3D-Modell grafisch noch etwas aufwerten? Auch die ganzen Möbel … es ist alles nur
angedeutet … Mach es bitte viel schöner, das Ganze."

Kein Mockup vor der Umsetzung (die Wirkung zeigt sich erst im echten Zeichner), darum hier Vorher und Nachher aus demselben Zeichner `Scene3D`,
mit erfundenem Grundriss (`tests/panel/roomplans.mjs`, `userDoors`) und allen Möbeln, zwei Treppen und den erkannten Fenstern und Türen.

- `vorher-uebersicht.png`, `nachher-uebersicht.png`: Standardblick, Wände "Vorne durchsichtig".
- `vorher-raeume.png`, `nachher-raeume.png`: vier Räume näher, Wände "Niedrig".
- `handy-390.png`: dieselben Blicke am Handy (390 Punkte breit), Vorher und Nachher nebeneinander.
- `nachher-dunkel.png`: Nachher im dunklen Design (Farben der Wände und des Bodens wie `plan.js`; die Möbel behalten ihre Materialien).

Was sich ändert (Einzelheiten im CHANGELOG 2.29.0):

- Möbel aus vielen Teilen in eigenen Materialien (Eiche, Nussbaum, weisser Lack, Polster, Bettwäsche, Stein, Chrom, Keramik), mit weichem Schatten.
- Fenster mit Rahmen, Pfosten und Fensterbank; Türen mit Zarge. Kein Flügel an einer nicht verknüpften Tür: er sähe aus wie ein Zustand.
- Treppen mit Tritten aus Holz; die Treppe nach unten mit Geländer, am Einstieg offen.
- Licht mit Fülllicht und Abdunklung am Boden; "Niedrig" lässt Teile über dem Schnitt weg.

Quelle unter `src/`: `showroom.html` (Grundriss, Möbel, Zeichner), `shoot.mjs` (Bilder; aus der Wurzel des Repos `node
docs/mockups/3d-grafik-v1/src/shoot.mjs nachher`; für Vorher (Stand 2.28.0, Commit `0c17960`) zuerst `git show 0c17960:custom_components/alarmageddon/panel/plan3d.js >
docs/mockups/3d-grafik-v1/src/old_plan3d.js` und `SRC=old`), `inv.mjs` (prüft jedes Möbel: Teile im Rechteck, keine zwei Materialien in derselben
Fläche).
