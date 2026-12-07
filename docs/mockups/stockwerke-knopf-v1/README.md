# Knopf "Stockwerke verwalten" im Plan-Editor (v1)

Wunsch des Nutzers (2026-12-07, Bildschirmfoto vom Handy): "Kannst du hier zum Bearbeiten der Pläne ein eher eckiges Symbol machen. Es ist in meinen
Augen etwas verwirrend, weil zuerst muss man bereits den Stift drücken, dass wir in den Editor kommen, dann gibt es nochmal einen Stift. ... könnte man
ausschreiben, einen Stift und Plan bearbeiten und eher die eckige Art von Button ... 2 Mockups zum Vergleichen."

Der runde Stift neben den Stockwerken öffnet das Fenster "Stockwerke verwalten" (umbenennen, Reihenfolge, Symbol, löschen), nicht den Editor. Als Text
steht darum "Stockwerke" (am Handy) und "Stockwerke verwalten" (am Computer); "Plan bearbeiten" heisst schon der Editor selbst. Beide Varianten sind der
eckige Knopf wie "Voreinstellungen" (`.ag-toolbtn`: Ecken 12 px, Symbol in einer Kachel), gleich hoch wie die Leiste der Stockwerke.

Gezeichnet im echten Panel des Nachbaus (dunkles Theme, grüne Akzentfarbe, erfundener Plan). Quelle: `src/shots.mjs` (Aufruf in `tests/panel`:
`node ../../docs/mockups/stockwerke-knopf-v1/src/shots.mjs`).

| Variante | Handy, 2 Stockwerke | Handy, 3 Stockwerke | Computer |
| --- | --- | --- | --- |
| Heute: runder Stift | ![](heute-handy-2.png) | ![](heute-handy-3.png) | ![](heute-computer.png) |
| A: Stift und Text | ![](a-handy-2.png) | ![](a-handy-3.png) | ![](a-computer.png) |
| B: Symbol der Stockwerke und Text | ![](b-handy-2.png) | ![](b-handy-3.png) | ![](b-computer.png) |

- **A:** derselbe Stift, aber eckig und mit Text. Man liest, was er tut; der Stift bleibt aber ein zweiter Stift im Editor.
- **B (Empfehlung):** statt des Stifts das Symbol der Stockwerke (die Ebenen, die am Computer heute links vor der Leiste stehen; dort fällt die Kachel
  dann weg, damit es nicht zweimal dasteht). Kein zweiter Stift mehr, das Symbol sagt "Stockwerke", der Text sagt den Rest.
- **Für beide:** am Handy passt der Knopf mit 2 Stockwerken neben die Leiste, ab 3 Stockwerken rutscht er in eine eigene Zeile darunter (der Plan rückt
  eine Zeile nach unten). Ein Text, der nicht passt, wird nie gekürzt.
