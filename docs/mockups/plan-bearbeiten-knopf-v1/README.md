# Wohin mit dem Knopf "Plan bearbeiten"? (v1)

Wunsch des Nutzers (2026-12-07): "Mich stört noch, dass der Button zum Einsteigen in den Edit-Mode im Plan oben rechts beim Schloss ist. Kannst du mal
noch Varianten entwerfen, wo wir den sonst noch gut platzieren könnten? Zum Beispiel unten dran in der Fusszeile, wo die Legende ist, als viereckiger
Knopf. ... Man könnte dann die Legende eher links anordnen und den Knopf rechts. ... Dann wäre der Platz oben rechts exklusiv für das Schloss
reserviert." Neben den Stockwerken links soll er nicht stehen: dort erscheint die Diskette (Schloss offen) und im Editor "Stockwerke verwalten".

Gezeichnet im echten Panel des Nachbaus (dunkles Theme, grüne Akzentfarbe, erfundener Plan). In allen Varianten steht oben rechts nur noch das
Schloss. Der Knopf ist der eckige wie "Voreinstellungen" und "Stockwerke verwalten" (`.ag-toolbtn`, Stift in der Kachel). Am Computer ist der Plan
für das Bild etwas niedriger als sonst, damit Leiste, Plan und Fusszeile in einem Ausschnitt stehen. Quelle: `src/shots.mjs` (Aufruf in
`tests/panel`: `node ../../docs/mockups/plan-bearbeiten-knopf-v1/src/shots.mjs`).

| Variante | Computer | Handy |
| --- | --- | --- |
| Heute: oben rechts neben dem Schloss | ![](heute-computer.png) | ![](heute-handy.png) |
| A: Fusszeile, Legende links, Knopf rechts in derselben Zeile (am Handy nur das Symbol) | ![](a-computer.png) | ![](a-handy.png) |
| B: Fusszeile, eigene Zeile unter der Legende mit Trennlinie (am Handy über die ganze Breite) | ![](b-computer.png) | ![](b-handy.png) |
| C: Leiste über dem Plan, neben "Ansicht" (am Handy nur das Symbol neben dem Auge) | ![](c-computer.png) | ![](c-handy.png) |

- **A:** am Computer die ruhigste Lösung, die Zeile der Legende hat ohnehin Platz. Am Handy reicht der Platz nur für den eckigen Knopf mit Symbol,
  ohne Text.
- **B:** der Knopf ist überall beschriftet; am Handy eine grosse Fläche über die ganze Breite. Kostet eine Zeile, am Computer bleibt links davon
  Leerraum.
- **C:** "Plan bearbeiten" steht bei den anderen Einstellungen der Ansicht, die Karte des Plans hat dann gar keinen Knopf ausser dem Schloss. Aber er
  steht weit weg vom Plan (am Handy über den Filtern) und nur in der Darstellung "Plan"; die Leiste wird dafür in jeder Darstellung anders.

Empfehlung: **A am Computer, am Handy wie B** (eine Regel: der Knopf steht unten rechts in der Karte des Plans; am Handy, wo neben der Legende der
Platz fehlt, in einer eigenen Zeile mit Text). Der Knopf "Einrichten", wenn es noch keinen Plan gibt, bleibt, wie er ist.

**Entscheid des Nutzers (2026-12-07):** A am Computer, B am Handy. Gebaut in 1.168.0.
