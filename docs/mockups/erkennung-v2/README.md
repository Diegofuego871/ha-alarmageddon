# Erkennung 2: gerade Wandzüge statt kleiner Einzelteile (2.36.0)

Wunsch des Nutzers (2026-12-19): "Das Problem ist heute, dass immer wieder kleine Teile innerhalb von einem Wandzug plötzlich als Einzelteile erkannt
werden und dann zum Beispiel höher sind als andere oder man ein Problem hat beim Einsetzen von Fenstern. Wenn etwas erkannt wird, soll es am besten alles
schön flüssig sein. Unterbrüche gibt es höchstens bei Ecken." Kein Mockup zur Auswahl (die Oberfläche bleibt), sondern Vorher und Nachher der Erkennung
an erfundenen Plänen.

## Was vorher schiefging (gemessen)

Die alte Zerlegung füllte die Wandzellen mit Rechtecken. Am Plan nach dem Vorbild des Nutzers (`userDoors`) und am Architektenplan (`architect`):

- Jede Linie an der Wandfläche (Glaslinie eines Fensters, Fensterbank) ergab einen hauchdünnen Streifen über die ganze Wand, auch quer durchs Fenster,
  in voller Höhe: das Fenster war in 3D zugemauert.
- Links und rechts einer Öffnung standen zwei Stücke mit eigenem Querschnitt; die Öffnung war nur so tief wie die Lücke zwischen den Glaslinien.
- An einem T-Stoss nahm die anstossende Wand der durchgehenden die Kreuzung weg: die durchgehende Wand zerfiel in zwei Stücke.
- Sturz, Brüstung und eine zur Wand gemachte Öffnung standen immer in Raumhöhe, auch in einer niedrigen Wand ("höher als andere").
- An leicht schiefen Plänen hielt die Erkennung Streifen der Wand entlang für Fenster.

| Plan | Stücke vorher | Stücke nachher | Zellen "höher als die Wand" vorher / nachher |
| --- | --- | --- | --- |
| `userDoors` (wie beim Nutzer) | 24 | 13 | 130 von 400 / 8 von 300 |
| `architect` | 35 | 21 | 130 von 400 / 15 von 400 |
| `cadDouble` (Doppellinien) | 30 | 19 | 60 von 330 / 0 von 330 |
| `architect`, 0,3° gedreht, verrauscht | 65 | 27 | 231 von 401 / 24 von 401; Öffnungen 12 (2 falsche) / 10 |
| `garden` (gebogenes Gebüsch) | 89 | 42 | Öffnungen: 1 (falsch) / 0 |

## Bilder

- `karte-plan-wie-beim-nutzer.png`, `karte-architektenplan.png`: die Stücke von oben, jede Farbe ein Stück, Öffnungen blau (Fenster) und braun (Tür).
- `3d-vorher-nachher.png`: der Architektenplan in 3D. Vorher sind die Fenster zugemauert (Streifen in voller Höhe), nachher sind es Fenster.
- `3d-wand-niedrig.png`: die Aussenwand gewählt, "Ganzer Zug", 1 m. Vorher bleibt fast alles stehen, nachher ist die ganze Wand mit ihren Fenstern niedrig.

## Neue Erkennung in Kürze

1. Gerade Wandzüge suchen, auf dem Raster mit geschlossenen Öffnungen: ein Zug läuft durch seine Türen und Fenster und hat einen Querschnitt.
2. An einer Kreuzung gehört die Zelle der Wand, die durchläuft (T-Stoss); Pfeiler, Kerben und Rauschen unterbrechen einen Zug nicht, ein Block an der
   Wand wird ein eigenes Stück, ein bleibender Wechsel der Dicke bricht den Zug.
3. Öffnungen sind Abschnitte ihres Zugs und so tief wie er; Wandstücke sind der Zug ohne diese Abschnitte.
4. Was kein gerader Zug ist (Kurven, Flächen), geht den alten Weg.
5. Sturz, Brüstung, Glas und Rahmen folgen der Höhe ihrer Wand; "Ganzer Zug" meint die ganze gerade Wand.

Ein gespeichertes Modell stellt nie von selbst um (seine Korrekturen sind Punkte auf den alten Stücken): der Editor bietet "Umstellen" an und rechnet die
Korrekturen um (`plan3d.upgradeFix`), ein Schritt für "Rückgängig". Die Zellen "höher als die Wand", die nachher bleiben, sind Wände, die die Linie
kreuzen (dort steht zu Recht etwas).

## Zonenerkennung im 2D-Plan (2.36.1)

`zonen-vorher-nachher.png`: vier Fälle, in denen "Räume erkennen" danebenlag, vorher und nachher. An den geraden, sauberen Plänen, an Plänen mit
gerasterten oder schraffierten Wänden und an Trennwänden mit Durchgängen ändert sich keine Form (alt gegen neu geprobt, Fingerabdrücke in der Suite).

- Eine frei stehende Treppe aus Strichen teilte ihren Raum in zwei: kleine Wandstücke, die nirgends an den Aussenraum grenzen, zählen nicht mehr.
- In leicht gedrehten oder gescannten Bildern galt ein dünner Strich als dicke Wand: die Länge eines Strichs zählt jetzt ohne die Wand, an der er hängt,
  und ein einzelner Fleck, wo zwei Striche sich treffen, ist keine dicke Wand. Am verrauschten Scan teilt das Möbelstück den Wohnraum nicht mehr (fünf
  statt sechs Räume); die Schraffur der Treppe verengt den Flur weiter (gerade wären es vier).
- Ein Plan in einem Blattrahmen ergab einen einzigen Raum (das ganze Blatt).

## Quelle

`src/measure.mjs` (Zähler und Karten), `src/show.html` (3D-Bild im Browser, eingebunden wie die Suiten: Wurzel des Repos als Webserver). Alle Pläne sind
erfunden (`tests/panel/roomplans.mjs`).
