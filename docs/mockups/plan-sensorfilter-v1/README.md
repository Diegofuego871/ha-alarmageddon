# Filter der Sensorliste im Plan-Editor (v1)

Wunsch des Nutzers (2026-12-07): "Hier ist nicht ganz klar wie die Filter zusammenhängen. Wie kann ich was kombinieren? Zb nicht platziert / alle
... Was auch schön wäre, sofort dynamisch zu sehen, welche zb nicht platziert sind mit Hilfe der Anzahl. Im Bild sind zb 2 nicht platziert, also
müsste es nochmals Zahlen geben. Oder wir machen oben einen Tabswitch mit Zahlen und die Filter unten."

**Heute:** zwei Filter, die mit "und" verknüpft sind, stehen als gleich aussehende Pillen in einer Reihe: "Nicht platziert" / "Alle" (einer ist
immer gewählt) und die Art des Sensors (keine oder eine). "Alle" gilt nur für die Platzierung, nicht für die Art; die Arten tragen keine Zahlen.

Gezeichnet im echten Panel des Nachbaus (dunkles Theme, grüne Akzentfarbe), nur das Kapitel "Sensoren" ist ersetzt; die Liste hat erfundene Daten in
der Grösse eines Hauses (47 Sensoren, 2 nicht platziert, Stockwerk im Editor: Erdgeschoss). Quelle: `src/shots.mjs` (Aufruf in `tests/panel`:
`node ../../docs/mockups/plan-sensorfilter-v1/src/shots.mjs`).

Übersicht aller Varianten am Handy, beschriftet:

![](uebersicht.png)

| Variante | Handy | Handy, "Alle" und "Temperatur" | Computer |
| --- | --- | --- | --- |
| Heute | ![](heute-handy.png) | | ![](heute-computer.png) |
| A: Reiterleiste "Nicht platziert / Platziert / Alle" mit Zahlen, darunter "Art" mit Zahlen | ![](a-handy.png) | ![](a-2-handy.png) | ![](a-computer.png) |
| B: Schalter "Nur nicht platzierte", darunter die Arten mit Zahlen | ![](b-handy.png) | ![](b-2-handy.png) | ![](b-computer.png) |
| C: keine Filter für die Platzierung, die Liste in Gruppen "Nicht platziert / Auf diesem Stockwerk / Auf anderen Stockwerken" | ![](c-handy.png) | ![](c-2-handy.png) | ![](c-computer.png) |

- **A:** zwei Fragen, zwei Bedienelemente: oben "wo?" als Reiterleiste (eine Wahl, mit Kapsel und Zahl je Reiter), darunter "welche Art?" als
  Pillen mit "Alle Arten" vorne. Die Zahlen der Arten zählen nur innerhalb des gewählten Reiters ("Nicht platziert": Türen & Fenster 1, Temperatur 1);
  Arten ohne Treffer fallen dort weg. Eine Zeile "6 von 47 Sensoren" mit "Art zurücksetzen" sagt, was gerade gilt. Neu: "Platziert" (alle, auch
  auf anderen Stockwerken).
- **B:** kompakter; ein Schalter statt Reiter. Die Arten ohne Treffer bleiben gedimmt stehen (nichts springt). "Platziert" allein gibt es nicht.
- **C:** am wenigsten Bedienung: keine Wahl der Platzierung, die Liste zeigt immer alles in drei Gruppen mit Zahl, die nicht platzierten zuoberst.
  Die Arten filtern alle Gruppen. Bei 47 Sensoren ist die Liste lang; wer nur die nicht platzierten sucht, sieht sie aber sofort.

Empfehlung: **A** (dein Vorschlag mit der Reiterleiste). Er beantwortet beide Fragen getrennt und zeigt die Zahlen dort, wo sie sich ändern. Die
Reiter tragen Symbol und Zahl oben, den Text darunter (wie die Werkzeuge im Editor), sonst passt "Nicht platziert" mit Zahl am Handy nicht.
Dasselbe Muster eignet sich für das Fenster eines Bereichs oder einer Zone ("Im Bereich / Nicht platziert / Alle" mit Zahlen).

**Entscheid des Nutzers (2026-12-07):** A, und dasselbe Muster im Fenster eines Bereichs oder einer Zone. Gebaut in 1.173.0; im Fenster mit drei Reitern
(der bisherige Filter "Auf diesem Stockwerk" entfällt, mit vier Reitern brach die Leiste am Handy um). Die Zahlen zählen wie in den Bildern: ein Reiter
mit der Suche über alle Arten, eine Art nur im gewählten Reiter.
