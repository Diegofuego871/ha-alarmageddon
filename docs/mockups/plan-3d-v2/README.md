# Mockup plan-3d-v2: 3D-Modell bearbeiten (Paket 2)

Stand 2026-12-10. Grundlage: Wünsche des Nutzers nach 2.2.0 (Bildschirmfoto seines Plans):

- Die Korrektur unter "Planbild" ist zu eng; alles zum 3D-Modell in ein eigenes Fenster.
- Wände streichen und fehlende Wände einzeichnen.
- Die Höhe einzelner Wände tiefer stellen (zum Beispiel an der Treppe).
- Die Korrektur stark verbessern: ein Gebüsch vor dem Haus sieht aus wie eine Mauer, besteht aber aus vielen einzelnen Teilen.

Erkennung und 3D-Bilder stammen aus den echten Modulen von 2.2.0 (`planalign.js`, `planrooms.js`, `plan3d.js`) auf einem erfundenen Grundriss
(Nachbau `?plan3d=1` plus Treppenbrüstung und gebogenes Gebüsch). Das Gebüsch zerfällt dort wie beim Nutzer in 55 Quader: das ist der Ist-Zustand.
Neu gezeichnet ist nur, was Paket 2 bringen würde.

## Ursachen (geprüft)

- **Gebüsch in vielen Teilen:** das Modell kennt nur gerade Quader (`plan3d.mesh`), eine gebogene Linie wird zu einer Treppe aus kleinen Quadern.
  Jeder Tipp trifft eines davon.
- **Fehlende Innenwände:** bei dicken Aussenwänden fallen dünne Linien weg (`planrooms.thinOut`, gedacht gegen Möbel); dünn gezeichnete Innenwände
  gehen dabei mit.
- **Karte zu klein:** die Karte steht in der Seitenleiste des Plan-Editors, rund 400 Punkte breit.

## Bilder

| Datei | Inhalt |
|---|---|
| `kapitel.png` | Reiter "Planbild": nur noch Schalter, Vorschau, Kennzahlen, "3D-Modell bearbeiten", "Startet in" |
| `a-computer.png` | Variante A: Werkzeuge links, Karte gross, rechts Vorschau, Auswahl, Erkennung. Ein Tipp aufs Gebüsch wählt den ganzen Wandzug |
| `a-zeichnen.png` | Variante A, Werkzeug "Wand zeichnen": Länge beim Ziehen, Einrasten an Wänden, Dicke Innen-/Aussenwand |
| `a-entfernen.png` | Variante A, Werkzeug "Entfernen": Rechteck aufziehen, alles darin wird ausgeblendet |
| `b-computer.png` | Variante B: Karte und 3D gleich gross, Werkzeuge oben, Eigenschaften schweben an der Auswahl (Brüstung 1,00 m) |
| `a-handy.png` | Handy: Vollbild, "Karte \| 3D", Werkzeuge unten, Auswahl als Blatt von unten |
| `a-handy-3d.png` | Handy, Reiter "3D": die gewählte Wand ist hervorgehoben |

## Vorschlag (Empfehlung: Variante A)

1. **Eigenes Fenster "3D-Modell bearbeiten"** (am Handy Vollbild), geöffnet aus dem Kapitel unter "Planbild". Es ändert nur den Entwurf des Plans;
   gespeichert wird wie bisher mit "Speichern" im Plan-Editor ("Übernehmen" im Fenster, Rückgängig und Wiederholen darin).
2. **Wandzug:** ein Tipp wählt den ganzen zusammenhängenden Zug bis zur nächsten Kreuzung, ein zweiter Tipp nur das Stück. Ausblenden und Höhe
   wirken auf den ganzen Zug.
3. **Werkzeuge:** "Auswählen", "Wand zeichnen" (Anfang und Ende tippen, rastet an Wänden ein, Umschalt für gerade), "Entfernen" (Tipp oder Rechteck;
   erkannte Stücke werden ausgeblendet und kommen mit einem Tipp zurück, gezeichnete Wände werden gelöscht).
4. **Höhe je Wand:** "Raumhöhe" oder "Eigene" (Vorschlag 0,30 bis 4,00 m), auf der Karte schraffiert mit Marke "1,00 m".
5. **Erkennung:** Wahl "Nur dicke Wände | Auch dünne Linien" je Stockwerk.

## Speichern (Vorschlag, wie Stufe 1 als Punkte auf dem Bild, damit es eine neue Erkennung übersteht)

- `model.walls`: gezeichnete Wände `[x0, y0, x1, y1, dicke, höhe?]`, ganze Zahlen, Grenzen im Server, im Backup.
- `model.heights`: `[x, y, cm]` je Punkt eines Wandstücks oder Zugs.
- `model.thin`: `true` für "Auch dünne Linien".
- Alles zusammen weiter unter `MAX_PLAN_MODEL_FIXES` oder eigenen Grenzen; Standardwerte nie gespeichert.

## Entscheide des Nutzers (2026-12-10), umgesetzt in 2.3.0

- Variante A am Computer, am Handy wie gezeigt.
- Alles in einer Version: auch bewegte Sensoren, Verknüpfungen von Hand und das grössere Modell am Handy (Rahmen so hoch wie das Modell).
- Gebogene Linien als ein Zug (kein glatter Bogen).
- Höhe einzelner Wände 0,30 bis 4,00 m.

## Offene Entscheide (Stand vor dem Entscheid)

- Variante A oder B (Computer); Handy wie gezeigt?
- Rest von Paket 2 (bewegte Sensoren: Türflügel, Kippfenster, Schloss, Rauch, Wasser, Bewegungskegel; Verknüpfung Sensor ↔ Öffnung von Hand;
  grösseres Modell am Handy) gleich mit oder als eigene Version danach?
- Gebogene Wände: nur als Zug zusammenhalten (Vorschlag) oder zusätzlich glatt als Bogen zeichnen (mehr Aufwand, nicht geprüft)?

Erfundene Daten: Grundriss, Masse und Zahlen sind ausgedacht.
