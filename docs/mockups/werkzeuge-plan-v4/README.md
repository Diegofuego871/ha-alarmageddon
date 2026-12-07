# Rahmen oder Ecken: jede Zone so bearbeiten, wie man will (v4)

Wunsch des Nutzers (2026-12-06) zu `werkzeuge-plan-v3`: "Ich stelle mir vor, dass man bei jeder Zone zwischen Rechteck-Mode und Vieleck-Mode switchen kann.
Und so z. B. auch ein Vieleck einfach parallel vergrössern könnte. Vorgewählt ist jeweils das, wie es zuletzt gezeichnet/erstellt wurde. Basis kann B2
sein. Aber mir gefällt nicht, dass die beiden Tableisten sich berühren. Es soll simpel und clean bleiben." Wort für die zweite Form: "Freie Form"
(Entscheid des Nutzers).

Gezeichnet im echten Panel des Nachbaus (dunkles Theme, grüne Akzentfarbe, erfundener Plan; "Wohnzimmer" ist eine freie Form mit sechs Ecken).
Quelle: `src/shots.mjs` (Aufruf in `tests/panel`: `node ../../docs/mockups/werkzeuge-plan-v4/src/shots.mjs`).

## Zwei Arten zu bearbeiten

- **Rahmen:** ein gestrichelter Rahmen um die ganze Form mit acht eckigen Griffen. Eine Ecke zieht in beide Richtungen, eine Kante nur in eine;
  die ganze Form wird grösser oder kleiner, alle Kanten bleiben parallel (bei einem Rechteck ist der Rahmen das Rechteck selbst).
- **Ecken:** runde Griffe an jeder Ecke, einzeln verschiebbar; ein Plus zwischen zwei Ecken fügt einen Punkt ein, "Ecke löschen" wie heute.
- Vorgewählt ist, wie die Form gezeichnet wurde: ein Rechteck öffnet mit "Rahmen", eine freie Form mit "Ecken". Umschalten ändert nur, wie man
  bearbeitet, nie die Form selbst.

## Die zweite Leiste

Sie berührt die Hauptleiste nicht mehr: eigener Abstand, etwas kleiner, unter dem Werkzeug, zu dem sie gehört. Beim Zeichnen steht dort
"Rechteck | Freie Form" (rechts unter "Zeichnen"):

| | Handy | Computer |
| --- | --- | --- |
| Zeichnen | ![](zeichnen-handy.png) | ![](zeichnen-computer.png) |

## Wo steht der Umschalter "Rahmen | Ecken"?

| Variante | Beschreibung | Handy | Computer |
| --- | --- | --- | --- |
| M1 · Im Kasten der Form | Zeile "Bearbeiten mit" oben im Kasten der gewählten Form | ![](m1-rahmen-handy.png) ![](m1-rahmen-handy-kasten.png) ![](m1-ecken-handy.png) | ![](m1-rahmen-computer.png) ![](m1-ecken-computer.png) |
| M2 · Zweite Leiste (Empfehlung) | Am selben Platz wie beim Zeichnen, links unter "Verschieben", nur solange eine Form gewählt ist; am Computer eingerückt unter "Verschieben" | ![](m2-rahmen-handy.png) ![](m2-ecken-handy.png) | ![](m2-rahmen-computer.png) ![](m2-ecken-computer.png) |
| M3 · An der Form | Kleiner Umschalter direkt unter der gewählten Form auf dem Plan | ![](m3-rahmen-handy.png) ![](m3-ecken-handy.png) | ![](m3-rahmen-computer.png) ![](m3-ecken-computer.png) |

Empfehlung M2: ein Muster für alles, die zweite Leiste zeigt immer die Möglichkeiten des gewählten Werkzeugs (beim Zeichnen die Form, beim
Verschieben die Art des Bearbeitens). Am Handy ist sie oben neben dem Plan sichtbar, ohne zu scrollen.

- M2: wählt man eine Form, rückt der Plan am Handy um eine Zeile nach unten (beim Abwählen wieder hinauf).
- M1: am Computer gut, am Handy steht der Umschalter unter dem Plan und man muss scrollen.
- M3: am nächsten an der Form, liegt aber über dem Plan und kann andere Sensoren oder kleine Formen verdecken.

## Technisch (zur Entscheidung)

- Die Form merkt sich, wie sie gezeichnet wurde (neues Feld, "Rechteck" oder ohne Angabe "Freie Form"), damit die Vorwahl stimmt; "Neu zeichnen"
  setzt es neu. Bestehende Formen mit genau vier geraden Ecken gelten einmal als Rechteck, alle anderen als freie Form. Im Backup mit dem Plan.
- Der Umschalter selbst wird nicht gespeichert; jede neu gewählte Form beginnt mit ihrer Vorwahl.
- Rahmen ändert alle Punkte gemeinsam (ein Rückgängig-Schritt je Ziehen); die Sensoren der Form wandern mit, wie heute beim Verschieben.

**Gebaut in 1.166.0** (Entscheide des Nutzers: M2, "Rechteck | Freie Form" für beide Leisten, zweite Leiste linksbündig und nur wenn nötig): die
Sensoren bleiben beim Ziehen am Rahmen an ihrem Platz (wie beim Verschieben einer Form), die Form nimmt beim Loslassen auf, was sie neu überdeckt
(Entscheid des Nutzers 2026-12-07, "A").
Die Form merkt "rect" oder "free"; ohne Angabe gilt ein gerades Viereck als Rechteck.
