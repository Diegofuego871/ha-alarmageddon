# Werkzeuge des Plan-Editors, Variante B verfeinert (v2)

Wunsch des Nutzers (2026-12-06) zu `werkzeuge-plan-v1`: "Verfeinere B noch weiter. Wie könnte die Leiste für Rechteck und Vieleck auch noch aussehen?
Und gibt's ein besseres Wort für Vieleck? Das ist sehr ungewöhnlich."

Gezeichnet im echten Panel des Nachbaus (dunkles Theme, grüne Akzentfarbe, erfundener Plan). Hauptleiste überall "Verschieben", "Platzieren",
"Zeichnen"; gezeigt ist jeweils "Zeichnen" gewählt mit "Rechteck". Statt "Vieleck" steht überall "Freie Form".
Quelle: `src/shots.mjs` (Aufruf in `tests/panel`: `node ../../docs/mockups/werkzeuge-plan-v2/src/shots.mjs`).

## Wahl der Form

| Variante | Beschreibung | Handy | Computer |
| --- | --- | --- | --- |
| Heute | Vier gleichwertige Werkzeuge | ![](heute-handy.png) | ![](heute-computer.png) |
| B1 · Leiste darunter | Eigene Zeile "Form" mit "Rechteck" und "Freie Form" über die ganze Breite | ![](b1-handy.png) | ![](b1-computer.png) |
| B2 · Lasche am Reiter (Empfehlung) | Die Formen hängen als Lasche direkt unter "Zeichnen" und gehören sichtbar dazu | ![](b2-handy.png) | ![](b2-computer.png) |
| B3 · Wahl im Kasten | Ein Kasten "Neue Form zeichnen" mit zwei Kacheln samt kurzer Erklärung je Form | ![](b3-handy.png) | ![](b3-computer.png) |
| B4 · Geteilter Reiter | Der Reiter "Zeichnen" trägt die zwei Formen als kleine Symbolknöpfe, keine zusätzliche Zeile | ![](b4-handy.png) | ![](b4-computer.png) |

Empfehlung B2: am Handy die kompakteste klare Lösung; die Lasche wächst aus "Zeichnen" heraus, man sieht sofort, wozu die Formen gehören, und die
Knöpfe sind gross genug zum Tippen. Am Computer würde ich statt der Lasche daneben (sie liegt über dem Plan) die eingerückte Gruppe von B1 nehmen.

B1 ist ebenso klar, braucht aber eine ganze Zeile und das Wort "Form". B3 erklärt am meisten, schiebt am Handy aber den Plan weit nach unten.
B4 spart am meisten Platz, die Symbolknöpfe sind am Handy aber klein (rund 40 × 26 Pixel) und ohne Text.

## Wort für "Vieleck"

| Vorschlag | Bemerkung |
| --- | --- |
| Freie Form (Empfehlung) | Sagt, was man tut: Punkte frei setzen. Englisch "Freeform" |
| Freiform | Dasselbe in einem Wort, etwas technischer |
| Polygon | Fachwort, in vielen Zeichenprogrammen üblich, für viele aber ebenso fremd |
| Umriss | Bildhaft, aber missverständlich (auch ein Rechteck ist ein Umriss) |
