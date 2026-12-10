# 3D-Ansicht des Plans (Mockup v1)

Frage des Nutzers (2026-12-10, mit Bild des Plan-Editors): Kann ein Knopf aus dem Planbild automatisch ein 3D-Modell machen? Wände hochgezogen,
Böden, Möbel und Schrift flach, Türen (Lücke mit Viertelbogen und Flügel) nie als runde Wand, Fenster mit Brüstung und Sturz, drehbar "wie eine
Weltkugel", die Sensoren darin. Der Nutzer soll praktisch nichts tun müssen. Ort: im Plan-Editor im Reiter "Planbild" ein neues Kapitel
"3D-Modell"; in der Ansicht bei offenem Schloss zwischen 2D und 3D wechseln.

Bewegliches Mockup: `src/index.html`. Stockwerk-Leiste oben, Schloss öffnen, "2D | 3D", ziehen, Mausrad, Doppeltipp, Sensoren antippen. Unter der
Karte die Mockup-Steuerung "Ereignisse vorführen" (Haustür, Terrassentür, Fenster kippen, Schloss ver- und entriegeln, blockiert, Rauch, Wasser,
Bewegung, CO2) und "Vorführen". three.js r128 kommt im Mockup von cdnjs; im Produkt käme ein eigener kleiner WebGL-Zeichner, kein CDN.

## Entschieden 2026-12-10

1. **Umschalter: Variante A**, die Reiterleiste "2D | 3D" in der Steuerzeile unter dem Plan, nur bei offenem Schloss. Variante B (ein eckiger Knopf
   "3D") ist verworfen: sie sagt nicht, wie man zurückkommt, und eine Auswahl ist im Panel immer eine Reiterleiste mit Kapsel.
2. **3D gehört zur Ansicht, wie die Lage.**
   - Wer im Editor ein 3D-Modell erstellt, dessen Stockwerk startet danach in 3D (Standard des Stockwerks).
   - Bei offenem Schloss lässt sich umschalten; "Ansicht speichern" merkt 2D oder 3D, Blickwinkel (Drehung, Neigung) und Zoom je Gerät.
   - Schliessen des Schlosses stellt die gemerkte Ansicht wieder her, ohne gemerkte Ansicht den Standard des Stockwerks. Nie fällt man dabei auf 2D
     zurück, wenn 3D gemerkt ist.
   - "Als Standard" im Editor setzt den Standard des Stockwerks für alle Geräte, mit 2D oder 3D und Blickwinkel.
3. **Je Stockwerk eigenes 3D an oder aus**, gewechselt wird mit der Stockwerk-Leiste. Im Mockup hat das Obergeschoss einen eigenen erfundenen Plan,
   eine eigene Erkennung und standardmässig kein Modell (nur 2D); im Kapitel lässt es sich einschalten. Das Kapitel gilt immer für das gewählte
   Stockwerk.
4. **Wandhöhe einstellbar** je Stockwerk, Regler mit Zahlfeld, 2,00 bis 4,00 m, Standard 2,50 m, wirkt sofort. Türsturz (2,05 m) und Brüstung
   (0,90 m) bleiben fest, der Sturz nie höher als die Wand.
5. **Zonen und lebendige Sensoren** (siehe unten).
6. **Wandmodus:** "Vorne durchsichtig" ist Standard; die Wahl ("Vorne durchsichtig", "Ganz", "Niedrig") wird je Gerät gemerkt.
7. **Verknüpfung Sensor ↔ Öffnung** entsteht automatisch und lässt sich im Kapitel "3D-Modell" von Hand ändern (andere Öffnung wählen oder lösen).

Später: mehrere Stockwerke übereinander; Karte fürs Dashboard. Vorschlag: das Nachleuchten der Zonen folgt dem Wert "Bewegung nachleuchten" der
Ansicht (im Mockup verkürzt auf 3 Sekunden). Bei der Umsetzung zu lösen: am Handy ist das Modell in 3D klein, grösser gezoomt schneidet der Rand ab.

## Machbarkeit und Erkennung

Ja, auf sauberen Plänen mit dicken Wänden. Die Erkennung läuft wirklich im Mockup, auf beiden erfundenen Planbildern, im Browser (vereinfachte Fassung
von `planrooms.js`, `wallGrid`): Raster aus Zellen von 2 Einheiten, Öffnen 3 × 3 gegen dünne Striche, kleine Reste weg, Lücken in geraden Wänden
schliessen, die Öffnungen klassifizieren (Glaslinien: Fenster; Viertelbogen an einer Laibung: Tür mit Scharnier und Aufschlagseite; sonst Durchgang),
Massstab aus der mittleren Türbreite (≈ 0,90 m), Wandzellen per Greedy-Meshing zu Quadern.

Ergebnis: Erdgeschoss 26 Wandstücke (plus die gefüllt gezeichnete Kochinsel, die im Editor ausgeblendet wird), 5 Türen, 8 Fenster, 2 Durchgänge;
Obergeschoss 3 Türen, 5 Fenster. Alles richtig, rund 140 ms je Plan.

![](so-entsteht-es.png)

Vereinfacht gegenüber dem echten Kern: lange dünne gerade Striche fallen hier weg (der echte Kern behält sie als dünne Innenwände), keine Doppeltüren,
keine schrägen Wände.

## Zonen und Sensoren im 3D

Zonen (im Mockup "Flur", "Wohnen", "Küche", "Bad"; oben "Zimmer 1", "Zimmer 2", "Bad", "Gang") färben die Bodenfläche knapp über dem Boden, mit einer
weichen Kante an der Wand, sobald ein Sensor darin anspricht. Farben wie im 2D-Plan: Akzentfarbe für offen oder Bewegung (mit kurzem Nachleuchten),
rot nur für Gefahr oder Alarm, orange nur für Wartung und ausgelöste Regeln der Überwachung. Die Fläche ist auch in 2D zu sehen.

Ein Tür-, Fenster- oder Schloss-Sensor wird automatisch mit der nächsten Öffnung passender Art verknüpft (bis 0,8 m). Das Kapitel zeigt die
Verknüpfungen ("Haustür ← Kontakt Haustür, Schloss Haustür") und lässt sie von Hand ändern (Entscheid 2026-12-10; im Mockup nur die Anzeige).

| Art | Ort und Höhe | Ruhe | Ereignis, Animation | Störung |
| --- | --- | --- | --- | --- |
| Tür | An der verknüpften Tür, Marke auf 2 m | Flügel in der Lücke | Flügel dreht um das Scharnier auf 75° (0,6 s) und zurück; Zone in der Akzentfarbe. Tür ohne Sensor: offen wie im Plan, ruhig und blass | Marke rot gestrichelt mit "!", Teil im Modell grau, nie animiert |
| Fenster | Am verknüpften Fenster | Glas in der Lücke | Flügel kippt nach innen um die untere Kante (12°) | wie oben (im Mockup: "Fenster Schlafen") |
| Schloss | An der Tür, 1,05 m; Farbmarke am Türrahmen | Verriegelt, ruhig | Entriegelt: Bügel offen in der Akzentfarbe, die Bügel-Animation nur bei einem echten Wechsel. Nur Anzeige, nie ein Knopf | Blockiert: rot gestrichelt mit "!", Farbmarke rot |
| Rauch | Flache Scheibe an der Decke | Ruhig | Roter Ring pulsiert, Rauch wabert von der Decke nach unten (Partikel), Zone rot | wie oben |
| Wasser | Am Boden | Ruhig | Blaue Lache breitet sich langsam aus (auch in 2D), Zone rot | wie oben |
| Bewegung | Decke in der Ecke | Ruhig | Durchsichtiger Kegel blitzt in der Akzentfarbe auf, Zone mit Nachleuchten | wie oben |
| Messwert | Schwebende Wertpille auf 1,5 m (CO2, Temperatur) | Wert | Ausgelöste Regel der Überwachung: Pille orange | wie oben |
| Gas, CO, Glasbruch | Wie Rauch (Gas am Boden) | Ruhig | Gefahr: roter Ring, Zone rot, ohne Partikel | wie oben |
| Garagentor | An der erkannten Öffnung | Zu | Tor fährt hoch | wie oben |
| Vibration | Am Gegenstand | Ruhig | Kurzes Zittern der Marke, Zone in der Akzentfarbe | wie oben |

Batterie schwach: die orange Marke wie bisher (im Mockup der Wassermelder mit 8 %). Verdeckt eine Wand einen Sensor, tritt seine Marke zurück.

**Fenster: ein Bild für "offen".** Home Assistant meldet für einen Fensterkontakt nur "offen" oder "zu", nicht ob gekippt oder ganz geöffnet. Darum
zeigt das Modell für "offen" immer dasselbe, gut erkennbare Bild: der Flügel kippt nach innen. Ein ganz geöffneter Flügel würde mehr behaupten, als
der Sensor weiss.

**Nicht erreichbar.** Im Mockup wie im 2D-Plan heute: die Marke rot gestrichelt mit "!" (Regel des Panels "Störung"), das Teil im Modell grau und
ruhig. Die Anweisung "grau gestrichelt" passt zur Form im 2D-Plan, nicht zur Marke; bitte bei Bedarf entscheiden.

**Akku und "Bewegung reduzieren".** Gezeichnet wird nur, solange sich etwas bewegt; Rauchpartikel und Lache laufen nur während eines Alarms. Mit
"Bewegung reduzieren" laufen Tür, Fenster, Kegel und Lache kürzer, bleiben aber erkennbar; die Bügel-Animation des Schlosses läuft wie im Panel.

## Bilder

| Bild | Inhalt |
| --- | --- |
| `computer-3d.png` | Computer 1400 × 950, hell, 3D mit offener Haustür (Flügel gedreht) und gekipptem Fenster Wohnen, Zonen Flur und Wohnen in der Akzentfarbe |
| `computer-rauch-dunkel.png` | Computer, dunkel, Rauchalarm in der Küche: rote Zone, Partikel, pulsierende Marke (näher gezoomt) |
| `handy-3d.png` | Handy 390 × 844, dunkel, 3D mit entriegeltem Schloss und Bewegungskegel im Flur |
| `handy-editor.png` | Handy, hell, Kapitel "3D-Modell" mit Wandhöhe und Verknüpfungen |
| `obergeschoss-2d.png` | Obergeschoss in 2D, noch ohne Modell; das Kapitel bietet das Einschalten an |
| `uebergang.png` | Mitten im Wechsel 2D → 3D (Wände wachsen) |
| `steuerung-a.png` | Steuerzeile bei offenem Schloss: Zoom, "2D | 3D", "Ansicht speichern", "Plan bearbeiten" |

![](computer-3d.png)
![](computer-rauch-dunkel.png)
![](handy-3d.png)
![](handy-editor.png)
![](obergeschoss-2d.png)

## Was gespeichert werden müsste (Vorschlag für später)

- Je Stockwerk `model3d` mit `on`, `wall_h`, ausgeblendeten Wandstücken als Punkte (überstehen eine neue Erkennung) und eigenen Verknüpfungen;
  jeder Wert im Server geprüft, im Backup.
- Die Ansicht des Stockwerks (`floor.view`, Standard für alle Geräte) und die gemerkte Ansicht je Gerät (`planview`) bekommen `mode` "2d" oder "3d"
  und den Blickwinkel (Drehung, Neigung).
- Erkannt wird jedes Mal neu im Browser; der Server dekodiert weiterhin nie ein Bild.

## Korrekturen und Stufen (Entscheid des Nutzers 2026-12-10, umgesetzt in 2.2.0)

- Korrigiert wird auf der flachen Karte im Editor, nie im gedrehten Modell.
- **Stufe 1 (2.2.0):** Wandstücke ausblenden und die Art einer Öffnung ändern (Tür, Fenster, Durchgang, Wand); gespeichert als Punkte auf dem Bild
  (`floor.model.hide`, `kinds`), Wandhöhe, Standard 2D oder 3D und Blickwinkel je Stockwerk.
- **Stufe 2 (offen):** "Wand zeichnen", bewegte Sensoren (Türflügel, Kippfenster, Schloss, Rauch, Wasser, Bewegungskegel), Verknüpfungen Sensor ↔ Öffnung
  von Hand, grösseres Modell am Handy, Stockwerke übereinander, Karte fürs Dashboard.

## Aufwand und Risiken

- Eigener kleiner WebGL-Zeichner (Quader, Flächen, eine Textur, einfache Partikel), mit den Animationen rund 900 bis 1300 Zeilen.
- Leistung: 30 bis 300 Quader, WebGL 1 genügt; alte Handys: Kanten und Partikel vereinfachen.
- Nur Anzeige: nie Einfluss auf Alarm, Scharfschalten oder Meldungen; ein Fehler im Modell lässt die 2D-Ansicht stehen.
- Grenzen: Fotos, Scans, Handskizzen; Pläne nur aus dünnen Linien (Rückfall: Umrisse der Bereiche und Zonen als Wände); schräge und runde Wände.

Erfundene Daten: Grundrisse, Räume, Sensoren, Zeiten und Werte sind ausgedacht.
