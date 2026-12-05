# Regler der Lautstärke (v1)

Wunsch des Nutzers vom 2026-12-05: den Regler der Lautstärke schöner gestalten, vorher Vorschläge.

Heute ist es der Regler des Browsers (`input[type=range].ag-range` mit `accent-color`): dünne Spur, kleiner Griff, der Wert als Text rechts oben. Er steht im Editor der Aktionen (Lautstärke eines Tons, auch je Medienplayer; ebenso Helligkeit und Position), bei den Meldungen (Lautstärke kritischer Meldungen) und in den Regeln der Überwachung.

Varianten:

- **A Breite Spur mit Füllung** (Empfehlung): 32 px hoch (nach dem Wunsch des Nutzers 15 % schlanker als im ersten Vorschlag mit 38 px), Füllung in der Akzentfarbe, das Symbol des Lautsprechers folgt dem Pegel (stumm, leise, mittel, laut), der Wert steht in der Spur. Grosse Trefferfläche am Handy, die ganze Spur lässt sich ziehen. Bei 0 % grau mit "Stumm".
- **B Schlanke Spur mit grossem Griff:** Spur 6 px mit Füllung, Griff 24 px, Symbole an den Enden, Wert als Pille.
- **C Pegel in Stufen:** 20 Balken (je 5 %). Zeigt die Schritte, braucht mehr Höhe, am Handy schmal zu treffen.
- **D Wie A, mit Minus und Plus:** zwei Knöpfe für genaue Schritte von 5 %; die Spur wird dadurch kürzer.
- **E Wie A, mit Zahlfeld rechts** (Entscheid des Nutzers 2026-12-05: "A, aber daneben ein Eingabefeld, mit dem man eine Zahl eingeben kann, rechts davon"): die breite Spur zum Ziehen, rechts ein Zahlfeld für den genauen Wert; in der Spur steht nur noch das Symbol.

Umgesetzt in 1.143.0 als Variante E; nach weiteren Wünschen des Nutzers vom selben Tag ist die Spur im Panel genau so hoch und gleich gerundet wie ein Schalter (22 px, `.ag-toggle`), die Bilder hier zeigen den Stand davor (32 px).

Für alle gilt: darunter bleibt ein echtes `input[type=range]` (Tastatur, Screenreader, Ziehen), nur die Gestaltung ändert. Derselbe Regler gilt dann für alle Regler dieser Art (Helligkeit, Position), mit dem Symbol der jeweiligen Angabe.

- `vorschlag-dunkel.png`, `vorschlag-hell.png`: alle Varianten bei 0, 35, 70 und 100 %, Computer und Handy
- `src/build.mjs` erzeugt `src/index.html`, `src/render.mjs` die Bilder
