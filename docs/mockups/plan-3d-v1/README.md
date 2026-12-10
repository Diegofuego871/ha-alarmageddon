# 3D-Ansicht des Plans (Mockup v1)

Frage des Nutzers (2026-12-10, mit Bild des Plan-Editors): Kann ein Knopf aus dem Planbild automatisch ein 3D-Modell machen? Wände hochgezogen,
Böden, Möbel und Schrift flach, Türen (Lücke mit Viertelbogen und Flügel) nie als runde Wand, Fenster mit Brüstung und Sturz, drehbar "wie eine
Weltkugel", die Sensoren darin. Der Nutzer soll praktisch nichts tun müssen. Ort: im Plan-Editor im Reiter "Planbild" unter den Reglern und den
Knöpfen "90° links", "90° rechts", "Zurücksetzen" ein neues Kapitel "3D-Modell", dort auch erkannte Wandstücke antippen und ausblenden. In der
Ansicht bei offenem Schloss zwischen 2D und 3D wechseln.

Bewegliches Mockup: `src/index.html` (Schloss öffnen, "3D", ziehen, Mausrad, Doppeltipp, Sensoren antippen, "Vorführen"; Thema und Variante oben
rechts). three.js r128 kommt im Mockup von cdnjs; im Produkt käme ein eigener kleiner WebGL-Zeichner, kein CDN.

## Machbarkeit

Ja, auf sauberen Plänen mit dicken Wänden. Die Erkennung läuft **wirklich** im Mockup, auf dem erfundenen Planbild, im Browser (vereinfachte Fassung
von `planrooms.js`, `wallGrid`):

1. Raster aus Zellen von 2 Planeinheiten; Wand ist, was deutlich dunkler ist als der helle Grund.
2. Öffnen 3 × 3: was nicht mindestens drei Zellen dick ist, fällt weg (Türbögen, Flügel, Glaslinien, Möbel, Schrift, Masslinie, Geländer), danach
   kleine Reste.
3. Lücken in geraden Wänden schliessen; was dazukommt, sind die Öffnungen. Glaslinien darin: **Fenster**. Viertelbogen mit Halbmesser =
   Lückenbreite an einer Laibung: **Tür** (mit Scharnier und Aufschlagseite). Sonst: **Durchgang**.
4. Massstab aus der mittleren Türbreite (≈ 0,90 m): Wände 2,50 m, Türsturz 2,05 m, Brüstung 0,90 m.
5. Wandzellen per Greedy-Meshing zu Quadern ("Wandstücke"), an Öffnungen und Ecken geteilt.

Ergebnis auf dem Mockup-Plan: 26 Wandstücke (plus die Kochinsel), 5 Türen, 8 Fenster, 2 Durchgänge, alle richtig, Rechenzeit rund 140 ms.

![](so-entsteht-es.png)

Vereinfacht gegenüber dem echten Kern: lange dünne gerade Striche fallen hier weg (der echte Kern behält sie als dünne Innenwände), keine
Doppeltüren, keine schrägen Wände. Die gefüllt gezeichnete Kochinsel wird bewusst als Wand erkannt: sie zeigt, wofür das Ausblenden im Editor da ist
(in allen Bildern ausgeblendet).

## Varianten des Umschalters

- **A · Reiterleiste "2D | 3D" (empfohlen):** in der Steuerzeile unter dem Plan neben dem Zoom, nur bei offenem Schloss. Zeigt auf einen Blick, wo
  man ist, und folgt der Regel "jede Auswahl ist eine Reiterleiste mit Kapsel".
- **B · Knopf "3D":** ein eckiger Steuerknopf, gedrückt in der Akzentfarbe. Spart Platz, sagt aber nicht, wie man zurückkommt.

![](steuerung-a.png)
![](steuerung-b.png)

## Bedienung im Mockup

- Schloss zu: 2D wie heute, das Wischen der Seite bleibt frei (`touch-action: pan-y pinch-zoom`). Schloss offen: Zoom, "2D | 3D", "Ansicht
  speichern", "Plan bearbeiten". Schliessen in 3D führt zurück zu 2D.
- Übergang: die Kamera kippt von oben auf rund 50°, die Wände wachsen in rund einer Sekunde aus dem Boden; zurück sinken sie zuerst.
- In 3D: ein Finger oder die Maus dreht (Neigung 18° bis 88°, nie unter den Boden), zwei Finger oder das Mausrad zoomen, Doppeltipp stellt zurück.
  Am Handy wird die Fläche in 3D fast quadratisch (das gekippte Modell braucht Höhe).
- Wände: **"Vorne durchsichtig" (empfohlen)**: was zwischen Kamera und Mitte liegt, wird durchscheinend, kein Sensor wird verdeckt; "Ganz";
  "Niedrig (Puppenhaus)": alles auf 1 m gekappt.
- Sensoren (Marken wie im Plan): Tür und Fenster auf 2 m, Bewegung 2,3 m, Rauch an der Decke, Wasser am Boden, mit gestrichelter Linie zum Boden.
  Akzentfarbe = offen oder Bewegung (pulsiert), orange = Batterie 8 %, rot gestrichelt mit "!" = nicht erreichbar. Verdeckt eine Wand einen Sensor,
  tritt seine Marke zurück. Antippen öffnet das kleine Fenster (Zustand, seit, Batterie, Höhe).
- Editor, Kapitel "3D-Modell": Schalter "3D-Modell erstellen" (Standard an, aus = nur 2D), Kennzahlen, geschätzter Massstab, kleine Fläche mit Wänden
  (Akzentfarbe), Türen, Fenstern, Durchgängen; Antippen blendet ein Wandstück aus (schraffiert), wirkt sofort im 3D; "Alles wieder einblenden".

## Bilder

| Bild | Inhalt |
| --- | --- |
| `computer-2d.png` | Computer 1400 × 950, hell, Schloss zu, daneben der Editor |
| `computer-3d.png` | Computer, hell, 3D mit "Vorne durchsichtig" |
| `computer-3d-dunkel.png` | Computer, dunkel, 3D, Fenster der Haustür offen |
| `uebergang.png` | Mitten im Übergang 2D → 3D (Wände wachsen) |
| `handy-3d.png` | Handy 390 × 844, dunkel, 3D |
| `handy-editor.png` | Handy, hell, Kapitel "3D-Modell" mit ausgeblendeter Kochinsel |

![](computer-3d.png)
![](handy-3d.png)
![](handy-editor.png)

## Aufwand und Risiken

- Eigener WebGL-Zeichner ohne Bibliothek (Quader, eine Textur, zwei Lichter, Durchsichtigkeit): rund 600 bis 900 Zeilen; three.js gebündelt wäre über
  600 KB.
- Leistung: 30 bis 300 Quader, WebGL 1 genügt; gezeichnet nur, solange sich etwas bewegt. Alte Handys: Kanten und Licht vereinfachen.
- Speichern: erkannt wird jedes Mal neu im Browser; gespeichert werden nur ausgeblendete Wandstücke, als Punkte je Stockwerk (überstehen eine neue
  Erkennung), mit Prüfung im Server und im Backup.
- Nur Anzeige: nie Einfluss auf Alarm, Scharfschalten oder Meldungen; ein Fehler im Modell lässt die 2D-Ansicht stehen.
- Grenzen: Fotos, Scans, Handskizzen; Pläne nur aus dünnen Linien (Rückfall: Umrisse der gezeichneten Bereiche und Zonen als Wände, ohne Türen und
  Fenster); schräge und runde Wände (im Raster treppig).

## Offene Entscheide

1. Umschalter A (Reiterleiste, empfohlen) oder B (Knopf).
2. Wandmodus: "Vorne durchsichtig" als Standard (empfohlen), gemerkt je Gerät?
3. Schloss zu in 3D: zurück zu 2D (so im Mockup) oder 3D bleibt stehen.
4. Mehrere Stockwerke übereinander: spätere Stufe.
5. Karte fürs Dashboard: 3D auch dort oder nur im Panel.
6. Wandhöhe fest 2,50 m oder als Zahl im Kapitel.

Erfundene Daten: Grundriss, Räume, Sensoren, Zeiten und Werte sind ausgedacht.
