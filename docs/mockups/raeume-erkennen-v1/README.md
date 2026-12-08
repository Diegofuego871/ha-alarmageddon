# Räume erkennen (v1)

Wunsch des Nutzers (2026-12-08): "Könnten wir hier auch eine Raumerkennung anbieten? Es würde dann beim Plan überall Räume vorzeichnen und
durchnummerieren. Im Nachgang könnte man dann Namen anpassen und entscheiden, ob es eine Zone oder ein Bereich sein soll."

Dieser Ordner enthält zwei Dinge: die **Machbarkeitsprüfung** (ein Rechenkern, geprüft an sieben Plänen) und das **Mockup des Ablaufs** im
Plan-Editor (drei Varianten, Computer und Handy). Gezeichnet im echten Panel des Nachbaus (`?plan=sample`, dunkles Theme, grüne Akzentfarbe, erfundene
Daten). Die Formen der Vorschläge im Mockup hat der Rechenkern auf genau diesem Planbild gefunden.

## Machbarkeit

Gerechnet wird nur im Browser, wie beim Auto-Ausrichten: das Planbild wird in eine Zeichenfläche gelesen, der Server sieht davon nichts und dekodiert
weiterhin nie ein Bild. Der Kern (`src/planrooms.js`, ohne Abhängigkeiten) arbeitet in fünf Schritten:

1. Raster aus Zellen von 2 Planeinheiten; eine Zelle ist Wand, wenn ein Bildpunkt darin deutlich dunkler ist als der helle Grund.
2. Sind die Wände dick, fallen dünne Striche weg (Türbögen, Schraffuren, Möbel, Schrift), lange gerade Linien bleiben (dünne Innenwände). Sind alle
   Striche dünn (Strichzeichnung, CAD), fallen nur kleine freistehende Stücke weg (Schrift).
3. Türen und Fenster werden geschlossen: Lücken bis 250 Planeinheiten zwischen zwei langen Wandstücken auf einer Linie, nie über eine Wand hinweg, die
   quer durch die Lücke geht (ein Flur zwischen zwei Zimmern mit Wänden auf gleicher Höhe bleibt offen).
4. Räume sind Flächen mit grossem Abstand zur Wand; zwei Flächen wachsen nur über eine breite Verbindung zusammen, nie mit dem Aussenraum am Bildrand.
   Türtaschen, Reste unter Treppen und Möbel in einem Raum fallen weg.
5. Jede Fläche wird ein Rechteck oder eine Form aus waagrechten und senkrechten Kanten, sonst ein vereinfachter Umriss. Die Kanten rücken in die Wand:
   bis zur Mitte, wenn dahinter ein anderer Raum liegt (zwei Räume teilen sich die Mittellinie), ganz durch eine Aussenwand (so liegen Fenster- und
   Türkontakte auf der Aussenwand im Raum).

Geprüft an sieben Plänen (`machbarkeit.png`), alle richtig erkannt:

![](machbarkeit.png)

| Plan | Stil | Räume |
| --- | --- | --- |
| 1 | Graue Wände wie im Plan des Nutzers, Türbögen, schraffierte Treppe, Fenster als Lücken, Möbel | 4 von 4 |
| 2 | Strichzeichnung, Türen als Lücken | 5 von 5 |
| 3 | CAD: Doppellinien mit Endkappen, Türflügel und Bögen, Glaslinien, Schrift, Küchenzeile | 4 von 4 |
| 4 | Plan 1 auf 55 % verkleinert (dünnere Wände) | 4 von 4 |
| 5 | Terrassentür 220 breit, offene Küche mit Durchgang 150 | 3 von 3 |
| 6 | Flur zwischen sechs Zimmern, Wände auf gleicher Höhe | 7 von 7 |
| 7 | Beispielplan des Nachbaus (anderer Zeichenstil): trifft die von Hand gezeichneten Räume auf die Einheit genau | 5 von 5 |

Rechenzeit 80 bis 230 Millisekunden je Plan (Bilder 2000 bis 2400 Bildpunkte breit). Aufruf: `src/run.mjs` (siehe Kopfzeile), die Testpläne in
`src/testplans.mjs`, der Beispielplan mit `src/render.mjs`.

**Nicht geprüft:** echte Pläne. Die frei lizenzierten Grundrisse von Wikimedia Commons waren aus der Umgebung nicht erreichbar; alle sieben Pläne sind
nachgebaut. Fotos, Scans, Handskizzen, farbige Pläne und Pläne mit Bemassung sind offen. Der erste echte Test ist der Plan des Nutzers.

**Bekannte Grenzen:**

- Ein offener Übergang ohne Wand ergibt einen Raum (Plan 1: Flur und Wohnraum sind "Raum 4").
- Öffnungen über 250 Planeinheiten (etwa 3 m bei einem 12 m breiten Haus) werden nicht geschlossen; ein Raum dahinter kann dann fehlen.
- In Strichzeichnungen schneidet ein Möbelstück an der Wand eine Ecke aus dem Raum (Plan 3, Küchenzeile).
- Schräge und runde Wände ergeben einen vereinfachten Umriss, keine genaue Form; danach hilft "Auto-Ausrichten".
- Bei Doppellinien endet ein Raum an der inneren Linie, nicht in der Mitte der Wand.
- Ein Kontakt auf einer Innenwand liegt auf der Grenze zweier Räume und gehört zu einem davon oder zu keinem.
- Die Grenzen (250, Mindestgrösse) sind Planeinheiten, also relativ zur Breite des Plans: ein Haus, das nur einen kleinen Teil des Bildes füllt, wird
  weniger sicher erkannt.

## Ablauf: drei Varianten

Übersicht am Handy, beschriftet:

![](uebersicht.png)

| Variante | Computer | Handy |
| --- | --- | --- |
| A: leere Liste mit Knopf "Räume erkennen" | ![](a-leer-computer.png) | ![](a-leer-handy.png) |
| A: Vorschläge auf dem Plan, einer abgewählt | ![](a-vorschlag-computer.png) | ![](a-vorschlag-handy.png) |
| A: nach "4 übernehmen" | ![](a-nachher-computer.png) | ![](a-nachher-handy.png) |
| B: Fenster mit Name und Art je Raum | ![](b-computer.png) | ![](b-handy.png) |
| C: sofort angelegt, Meldung mit Rückgängig | ![](c-computer.png) | ![](c-handy.png) |

- **A: Vorschläge auf dem Plan (Empfehlung).** Knopf "Räume erkennen" in der Karte "Bereiche und Zonen" (in der leeren Liste gross, sonst unter der
  Liste). Die gefundenen Räume stehen gestrichelt und nummeriert auf dem Plan, die Karte wird zu "Vorschläge" mit einer Liste zum Ankreuzen (alle
  vorgewählt, ein Tipp auf die Zeile wählt ab; abgewählte stehen grau gestrichelt auf dem Plan). "N übernehmen" legt die angekreuzten als Zonen "Raum 1"
  bis "Raum N" an (ein Rückgängig-Schritt), "Verwerfen" lässt alles, wie es war. Am Handy stehen die beiden Knöpfe direkt unter dem Plan wie beim
  Auto-Ausrichten. Danach gibt man mit dem Stift jedem Raum seinen Namen und wählt Zone oder Bereich (das bestehende Fenster).
- **B: Fenster.** Ein eigenes Fenster mit kleinem Plan und je Raum Name und Wahl "Zone | Bereich" (für einen Bereich käme noch die Auswahl des Bereichs
  von Home Assistant dazu, im Mockup weggelassen); "N anlegen" legt alles in einem Zug an. Am Handy ist das Fenster lang, die Knöpfe stehen ganz unten.
- **C: sofort anlegen.** Ein Tipp legt alle gefundenen Räume als Zonen an; eine Meldung mit "Rückgängig" nimmt alle wieder weg.

Für alle Varianten gleich:

- Nummeriert wird in Lesereihenfolge (zeilenweise von oben links). Gibt es schon Zonen "Raum …", zählen die neuen weiter.
- Vorhandene Formen bleiben: ein Raum, der zur Hälfte in einer vorhandenen Form liegt, wird nicht vorgeschlagen; man kann also zuerst ein paar Räume von
  Hand zeichnen und den Rest erkennen lassen.
- Eine neue Zone nimmt die Sensoren auf, die in ihr liegen, wie beim Zeichnen (im Mockup "Zone · 3 Sensoren"); ausgeschlossene Sensoren nie.
- Ohne Planbild ist der Knopf gesperrt und nennt den Grund.
- Das Symbol ist ein Entwurf: Grundriss mit Funken, passend zu "Auto-Ausrichten".

## Einschätzung

- **A** passt zur Regel "nie still korrigieren" und zum Auto-Ausrichten (Vorschlag, dann "Übernehmen"); man sieht vor dem Anlegen, was entsteht, und
  wählt falsche Vorschläge ab. Benennen und Zone oder Bereich kommen danach, wie gewünscht, im bestehenden Fenster. Kosten: je Raum ein Tipp auf den
  Stift.
- **B** erledigt alles in einem Zug, doppelt aber das Fenster der Zone (Name, Zone oder Bereich, Auswahl des Bereichs) als zweiten Editor und wird am
  Handy lang.
- **C** ist am schnellsten, legt aber auch falsch erkannte Räume an, ohne dass man sie vorher sieht; Rückgängig gilt nur für alle zusammen.

Empfehlung: **A**.
