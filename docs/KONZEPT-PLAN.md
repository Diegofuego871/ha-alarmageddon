# Konzept: Plan mit Stockwerken in der Übersicht

Stand: 2026-12-01, geprüft gegen `main` (Version 1.111.0, Commit `423a427`). Kein Code, keine Version: dieses Dokument
und die Mockups `docs/mockups/grundriss-v1/` sind die Grundlage für deine Entscheide.

> **Stand: umgesetzt in 1.112.0 (2026-12-01).** Die Empfehlungen der Entscheide 1 bis 7 und 9 gelten so, wie sie hier stehen (Annahmen der
> Prüfstelle; der Nutzer hat sie nicht einzeln bestätigt, siehe `docs/archive/UEBERGABE-1.112.0.md`). Entscheide 8 und 10 (Anzeige für Nicht-Administratoren,
> Messwert-Sensoren) und Zoom und Lupe (4.6) sind **nicht** gebaut. Die drei Lieferungen aus Abschnitt 9 kamen in einer Version. **Abweichungen:** der
> Bearbeitungsmodus ist ein grosses Fenster `#ag-planedit` auch am Computer (nicht die Liste, die sich an Ort und Stelle ersetzt); die Fusszeile
> zählt die Änderungen, statt einen orangen Punkt zu zeigen; das Steuerkreuz kennt die Schritte 1, 5 und 20 und einen Schalter "Raster"; die Auswahl
> "Überwachung des Modus zeigen" aus dem Fenster "Ansicht" entfällt. Das Dokument bleibt als Begründung stehen; massgeblich für den Code sind
> `docs/rules/plan.md` (Regel "Plan der Übersicht"), `docs/MANUAL.md` (Kapitel "Floor plan") und der Quelltext.

## Auftrag (wörtlich, diktiert am 2026-12-01)

> Ich möchte dem Panel Übersicht neu die Möglichkeit haben, einen Plan zu hinterlegen. Auch für mehrere Stockwerke. Dann
> sollen die Sensoren in einem Edit-Mode auf dem Plan platziert werden können. Gleichzeitig mit einem Steuerkreuz auf dem
> Plan ein Bereich gezeichnet werden. Dieser wird dann zum Beispiel orange, wenn ein Bewegungsmelder etwas erkannt hat oder
> ein Fenster/eine Türe geöffnet ist. Wichtig: es soll einen Edit-Mode geben und einen Ansichtsmodus; neben der heutigen
> Ansicht Liste / Kacheln kommt also noch einer dazu. Man soll im Edit-Mode Stockwerke hinzufügen können.

## Kurzfassung

- **Dritte Ansicht "Plan"** neben "Liste" und "Karten" (Schalter `Liste | Karten | Plan`). Sie gilt je Gerät (Computer, Handy)
  wie die anderen beiden und ist über das Fenster "Ansicht" erreichbar.
- **Ansichtsmodus:** ein Plan je Stockwerk, darauf die Sensoren als Symbole und die gezeichneten **Räume**, die sich
  einfärben: orange bei Bewegung oder offenem Fenster/offener Tür, rot beim Alarm, grau gestrichelt bei Ausfall. Ein Tipp auf ein
  Symbol öffnet die bestehende Sensoransicht. Die Filter der Übersicht (Offen, Belegung, Anlage, Art) wirken auch hier.
- **Bearbeitungsmodus:** Stockwerke hinzufügen, umbenennen, ordnen, löschen; Plan (Bild) hochladen; Sensoren aus einer Ablage
  auf den Plan setzen; Räume als Rechteck oder Vieleck zeichnen. Das **Steuerkreuz** (vier Pfeile und Punkt-setzen-Taste) stellt
  Punkte, Ecken und Symbole auf Schritte genau, auch auf dem Handy, wo der Finger die Stelle verdeckt. Entwurf mit "Speichern" und
  "Abbrechen" wie überall, auf dem Handy als Vollbild.
- **Daten:** ein gemeinsamer Plan für alle Anlagen (ein Haus, mehrere Anlagen möglich), Bilder als Dateien in
  `alarmageddon_plans/`, Koordinaten als ganze Zahlen im Verhältnis zum Bild. Nur Administratoren, nie ohne Anmeldung abrufbar (ein
  Grundriss zeigt, wo die Sensoren fehlen).
- **Umsetzung in drei Lieferungen**, damit jede für sich prüfbar ist (Abschnitt 9). Das Datenformat steht ab der ersten
  vollständig fest, damit Backups nie umgestellt werden müssen.
- **Zehn Entscheide** stehen an (Abschnitt 11, jeweils mit Empfehlung). Die wichtigsten: 1 (stimmt meine Deutung des Steuerkreuzes?),
  3 (Stockwerkwahl), 4 (welche Sensoren färben einen Raum), 6 (Plan im Backup), 7 (Bedienung auf dem Handy).

## Was ich geprüft habe, und was nicht

Aus dem Code gelesen (sicher):

| Befund | Wo |
| --- | --- |
| Das Panel ist ein reines Administrator-Panel (`require_admin=True`) im iframe | `panel.py` |
| Layout der Übersicht ist `list` oder `cards`, je Gerät gespeichert (`alarmageddon_view` in den Benutzerdaten, mit lokaler Kopie) | `list.js` `sanitizeView`, `_saveView` |
| Auf dem Handy fehlt der Schalter Liste/Karten heute in der Zeile, er steht nur im Fenster "Ansicht" | `list.js` `toolsHtml` |
| "Offen", "Belegung", "nicht erreichbar", "Batterie schwach" sind schon berechnet (`rows()`), ebenso die Filter | `list.js` |
| Ein Tipp auf einen Sensor öffnet die Sensoransicht über `data-act="more"` und `data-entity` | `alarmageddon-panel.js` Zeile 2134 |
| Die Anlage meldet `triggered_by` (Sensor, der ausgelöst hat) schon in `pending` und in `triggered`, je Anlage | `alarm_control_panel.py`, `controller.py` |
| Die Übersicht kennt auch Messwert-Sensoren der Überwachung (Temperatur, Luftfeuchtigkeit, CO2); der Plan nimmt sie in dieser Fassung nicht auf (nur `binary_sensor.*`) | `list.js` `members()`, `schemas.py` `_binary_sensors` |
| Wiederherstellen ersetzt gemeinsame Einstellungen, wenn das Backup sie enthält und `restore_settings` an ist; eigene Töne dagegen nur, was fehlt | `backup.py` `async_restore` |
| Zurücksetzen "gemeinsame Daten" gilt nur bei genau einer Anlage und löscht eigene Töne mit | `websocket_api.py` (`clear_shared`) |
| Letzte echte Änderung je Sensor (auch Bewegung) steht serverseitig in `last_changes` | `last_change.py`, `controller.py` |
| Hochladen von Dateien, Ablage in der Konfiguration, Sicherung als Base64 mit Prüfsumme, Zurücksetzen: Vorbild sind die eigenen Töne | `custom_sounds.py`, `backup.py`, `websocket_api.py` |
| Eine Reiterleiste mit genau vier Tasten bricht auf dem Handy in 2 × 2 um (allgemeine Regel) | `styles.js` Zeile 1200 |
| Entwurf, "Speichern", "Abbrechen", Fusszeile, `canon()`-Vergleich, orange Punkte | `sensors.js`, CLAUDE.md |

Nicht geprüft, daher Annahme (vor der Umsetzung am Gerät zu prüfen):

- Verhalten von Zeiger-Ereignissen und Zweifinger-Gesten im iframe der Companion App (iOS und Android). Darum zieht der Entwurf
  nichts voraus, was nur mit Zweifinger-Gesten geht: Antippen und Steuerkreuz sind der Hauptweg, Ziehen die Abkürzung.
- Welche Bildformate der Browser des Nutzers umwandeln kann (HEIC kann Safari, Chrome nicht). Der Server verlangt darum nie
  HEIC, siehe 4.3.
- Wie gross echte Pläne sind. Die Grenzen in Abschnitt 5 sind Vorschläge, keine Messwerte.
- Ob Pillow in Home Assistant immer vorhanden ist. Der Entwurf braucht es **nicht** (der Server dekodiert nie ein Bild).

## 1. Ziel und Abgrenzung

Ziel: auf einen Blick sehen, **wo** im Haus etwas offen ist oder sich bewegt, und im Alarm **wo** er ausgelöst hat.

Nicht Teil dieses Konzepts: PDF-Import, automatische Wand-Erkennung, 3D, mehrere Gebäude, Kamerasymbole, Messwert-Sensoren
(Temperatur, Luftfeuchtigkeit) auf dem Plan, Anzeige für Nicht-Administratoren (Dashboard-Karte). Die beiden letzten sind als
mögliche Lieferung 3 und als Entscheid vermerkt.

## 2. Begriffe

| Begriff (DE) | Englisch (Panel) | Bedeutung |
| --- | --- | --- |
| Plan | Floor plan | die dritte Ansicht der Übersicht; als Ganzes alle Stockwerke |
| Stockwerk | Floor | ein Blatt mit eigenem Bild, eigenen Symbolen und Räumen; Name und Kurzname (zum Beispiel "Erdgeschoss", "EG") |
| Symbol, Marker | Marker | ein Sensor auf dem Plan (gleiche Kachel wie in der Liste, `ag-av`) |
| **Raum** | Room | eine gezeichnete Fläche (Rechteck oder Vieleck) mit Name und zugeordneten Sensoren; sie färbt sich |
| Steuerkreuz | Arrow pad | Bildschirmtasten ↑ ↓ ← → und "Punkt setzen" zum Feinjustieren |
| Fadenkreuz | Crosshair | der Punkt, den das Steuerkreuz bewegt (nur beim Zeichnen) |
| Ablage | Tray | Liste der Sensoren, die noch nicht auf einem Plan stehen |

**Warum "Raum" und nicht "Bereich" (dein Wort):** "Bereich" heisst im Panel schon der Bereich von Home Assistant (Filter "Alle
Bereiche", Spalte Bereich, Gruppierung). Im Plan stünden beide nebeneinander. "Zone" ist durch die Alarmzonen belegt. "Raum"
trifft auch eine Garage oder einen Flur gut genug. Gefällt dir "Fläche" besser, ist es nur ein Text (Entscheid 2).

## 3. Die dritte Ansicht

### 3.1 Schalter und Merken

- Der Schalter wird `Liste | Karten | Plan`, die Reiterleiste mit gleitender Kapsel wie heute (`_segHtml`, Regel "Auswahlknöpfe"),
  Symbol für Plan neu (Rahmen mit Wänden, im Mockup gezeichnet).
- **Computer:** wie heute in der Zeile neben "Ansicht" (Mockup `1a`). "Gruppiert nach …" fällt bei "Plan" weg, genau wie heute
  auf dem Handy.
- **Handy:** die Leiste steht heute nicht in der Zeile. Für den Plan wäre ein Tipp zum Wechseln besser als der Umweg über
  "Ansicht". Vorschlag: eine eigene Zeile mit drei Symbolen über der Suche (Mockup `1a-handy`). Entscheid 7.
- Gemerkt wird je Gerät wie bisher (`layout: "plan"` in `sanitizeView`; unbekannte Werte fallen auf "list" zurück). Das zuletzt
  gewählte Stockwerk merkt der Browser (`_loadPref("planFloor")`), fällt das Stockwerk weg, gilt das erste.
- Fenster "Ansicht" (Mockup `6`): dritte Taste; bei "Plan" entfallen Gruppierung, Sortierung, Spalten und Angaben, dafür kommt das
  Kapitel "Plan" mit vier Schaltern (Schalter links, Text rechts): Namen an den Symbolen, Räume einfärben, Überwachung des Modus
  zeigen, Plan an das dunkle Design anpassen; dazu die Wahl "Bewegung nachleuchten" (im Mockup noch nicht gezeichnet).

### 3.2 Ansichtsmodus (Mockups `1a`, `1b`, `2`, `7`)

Aufbau auf dem Computer: Karte mit Stockwerkleiste, Knopf "Bearbeiten" und dem Plan; rechts die Karte "Jetzt aktiv" (alle Sensoren,
die gerade orange oder rot sind, antippbar) mit der Zeile "Nicht überwacht im Modus …"; unter dem Plan die Legende. Auf dem Handy
untereinander, der Plan über die ganze Breite.

- **Stockwerkleiste:** wie die Reiterleiste der Übersicht, mit einem Zähler (orange Kapsel) je Stockwerk, wenn dort etwas offen
  oder in Bewegung ist. So sieht man Aktivität auf einem anderen Stockwerk, ohne zu wechseln. Auf dem Handy mit den Kurznamen
  (KG, EG, OG), sonst passen drei Stockwerke nicht in die Zeile.
- **Variante B (Mockup `2`):** Etagenwähler als senkrechte Schiene links neben dem Plan, oberstes Stockwerk oben, wie ein
  Gebäudeschnitt. Platzsparend bei vielen Stockwerken, aber auf dem Handy wird der Plan schmaler (280 statt 340 px) und die Schiene
  braucht eine senkrechte Kapsel, die es heute im Panel nicht gibt. **Empfehlung: A** (Leiste oben). Entscheid 3.
- **Symbole:** dieselbe Kachel wie in der Liste (`ag-av`), mit weissem Rand und Schatten, damit sie auf jedem Plan lesbar sind.
  Orange (`open`) wie in der Liste, rot bei Alarm, mit Offline-Symbol bei Ausfall, kleine orange Marke "Batterie schwach".
- **Räume:** Fläche mit 3 % Tönung, Rand grau; die Farbe richtet sich nach den zugeordneten Sensoren (3.3). Der Name steht
  mittig, auf dem Handy in 10 px.
- **Tippen:** Symbol öffnet die Sensoransicht (`data-act="more"` mit `data-entity`, keine neue Verdrahtung). Raum öffnet ein
  kleines Blatt mit den Sensoren des Raums und ihrem Zustand (Tipp darauf: Sensoransicht).
- **Filter:** Suche, Pillen (Offen, Belegung, Probleme …), Anlage, Bereich und Art wirken auf die **Symbole** (nicht passende
  werden auf 35 % gedimmt, Mockup-Klasse `dim`). Die **Raumfarben ändern sich nie durch einen Filter**, sonst zeigte der Plan etwas
  Falsches ("Offen 0", aber der Raum ist orange).
- **Leer:** ohne Stockwerk steht eine Karte "Noch kein Plan" mit dem Knopf "Plan einrichten" (öffnet den Bearbeitungsmodus). Ein
  Stockwerk ohne Symbole zeigt "Sensoren auf den Plan setzen".
- **Handy, Platz:** im Nachbau (zwei Anlagen und die Statuskachel) beginnt die Werkzeugzeile der Übersicht bei 784 px, ein Bildschirm
  hat 844 px; der Plan beginnt bei rund 1000 px, also erst nach einem Bildlauf (gemessen am Nachbau, 390 px breit). Vorschlag in
  Entscheid 7.

### 3.3 Farbregeln

**Eine Berechnung für Liste, Karten und Plan:** der Plan nutzt `ListUi.rows()` (`open`, `occupied`, `gone`, `low`, `alarm`). So
widersprechen sich die Ansichten nie. Neu ist nur die Zusammenfassung je Raum.

| Zustand eines Sensors | Symbol | Raum (höchste Stufe zählt) |
| --- | --- | --- |
| Alarm (`triggered_by` einer Anlage in `triggered`) | rot gefüllt, weisses Zeichen, Ring | **rot**, volle Fläche |
| Eingangsverzögerung (`pending`, `triggered_by`) | orange, Ring | orange |
| Gefahrenmelder an (Rauch, Gas, CO, Hitze, Wasser, Glasbruch, Sabotage) | rot | **rot** (Entscheid 5) |
| Tür, Fenster, Garagentor offen | orange | **orange** |
| Bewegung, Belegung, Anwesenheit erkannt | orange | **orange** |
| Bewegung vor Kurzem (Nachleuchten) | orange, ausblendend | orange, ausblendend |
| nicht erreichbar | roter Ton und Offline-Symbol (wie die Liste) | grau, gestrichelt, nur wenn nichts Stärkeres |
| Batterie schwach | kleine orange Marke am Symbol | **keine** Raumfarbe (orange soll "jetzt offen oder in Bewegung" bleiben) |
| ruhig | neutral | neutral |

Stufen: Alarm > Gefahrenmelder > offen/Bewegung > nicht erreichbar > ruhig.

- **"Hat etwas erkannt" ist Vergangenheit (dein Wortlaut):** viele Bewegungsmelder melden nur 5 bis 10 Sekunden "an". Der Raum
  würde kaum sichtbar blinken. Darum **Nachleuchten**: nach dem Wechsel auf "aus" bleibt der Raum orange und blendet über die
  gewählte Zeit aus (aus / 30 s / 1 Min. / 5 Min., Vorschlag Standard **1 Min.**). Gerechnet aus `last_changes` (steht schon
  serverseitig, überlebt ein Neuladen der Seite, kein neuer Server-Code). Offene Türen und Fenster leuchten nicht nach, sie
  bleiben, bis sie zu sind.
- **Armiert oder nicht:** die Farbe zeigt immer den Zustand, unabhängig vom Modus. Mit dem Schalter "Überwachung des Modus
  zeigen" bekommen Symbole, die der gewählte Modus nicht überwacht (Modus der gewählten Anlage, "Immer aktiv" eingerechnet,
  wie `controller.always_sensors`), einen gestrichelten Rand (Klasse `unwatched`). So sieht man, was Anwesend, Abwesend und Nacht
  wirklich schützen. Lieferung 3.
- **Mehrere Anlagen:** ein Sensor in zwei Anlagen steht einmal auf dem Plan. Das Auswahlfeld "Alle Anlagen" dimmt Symbole fremder
  Anlagen, die Raumfarben bleiben.
- **Bewegung reduzieren:** Puls und Ausblenden laufen nur, wenn das System keine reduzierte Bewegung verlangt; sonst stufig
  (`prefers-reduced-motion`, im Panel schon überall so, zum Beispiel `reducedMotion()` in `celebrate.js`).
- **Farben:** nur `--ag-warning`, `--ag-error`, `--ag-text3` (CSS-Variablen, hell und dunkel). Der Plan selbst ist ein Bild und bleibt
  hell; im dunklen Design dreht ein CSS-Filter ihn um (`invert` und `hue-rotate`, Mockup `7`), schaltbar.

### 3.4 Aktualisieren

Der Plan zeichnet sich bei jedem Zustandswechsel **nicht neu**, sondern setzt nur Klassen an den vorhandenen Elementen
(`paintPlan()`, wie `paintOnce` bei den Play-Knöpfen). Sonst gingen Auswahl, Bildlauf und später der Zoom verloren. Zähler,
"Jetzt aktiv" und Legende folgen mit denselben Weichen (`SOFT_MS` gilt für Batterie und Empfang, Zustände erscheinen sofort).

## 4. Bearbeitungsmodus

### 4.1 Ein- und Ausstieg

- Knopf "Bearbeiten" (Stift) in der Karte des Plans, nur für Administratoren (das Panel ist es ohnehin). Auf dem Computer
  **ersetzt der Modus Kacheln, Filter und Liste** (Mockup `3`): Der Platz gehört dem Plan. Kopf, Anlagenauswahl und Hauptreiter
  bleiben. Auf dem Handy öffnet ein **Vollbild** mit X oben rechts und fester Fusszeile (Regel "Fenster auf dem Handy").
- **Entwurf:** alles, was du im Modus änderst, ist ein Entwurf. Fusszeile "3 Änderungen · Abbrechen · Speichern", orange Punkt am
  Knopf, solange etwas offen ist (nur dort, nie sonst). Verlassen mit offenem Entwurf fragt "Änderungen verwerfen?" (`_confirm`).
  Der Vergleich Entwurf gegen Server läuft über `canon()` und gegen die **bisherigen und die neuen** Daten (Regel 1.91.0,
  Suite `extchange-e2e`).
- **Bilder** gehören nicht in den Entwurf, sie werden beim Wählen sofort hochgeladen (eigene Verbindung, wie die Töne). Verwirft
  man den Entwurf, räumt der Server das nie verwendete Bild von selbst auf (Abschnitt 6.4).
- **Speichern** sendet den ganzen Plan in einem Befehl; der Server prüft alles und antwortet mit dem gespeicherten Stand und einer
  neuen Revision. Ist die Revision veraltet (zweites Gerät hat gespeichert), erscheint "Der Plan wurde inzwischen geändert" mit
  "Neu laden" (kein stilles Überschreiben).

### 4.2 Stockwerke (Mockups `3`, `5a`, `5b`)

- **Hinzufügen:** Knopf "+ Stockwerk" in der Leiste, Fenster "Stockwerk hinzufügen": Name (mit Vorschlägen Keller, Erdgeschoss,
  1. Obergeschoss, Dachgeschoss, Garage, Aussen), Kurzname (höchstens 4 Zeichen, automatisch aus dem Namen vorgeschlagen), Plan
  (freiwillig). Ohne Bild zeichnet man auf einem Raster (4:3).
- **Verwalten:** Stift neben der Leiste öffnet "Stockwerke": Zeilen mit Name, Zähler (Sensoren, Räume, Grösse des Plans), Pfeile
  hoch/runter (auf dem Handy statt Ziehen; auf dem Computer zusätzlich Ziehgriff, Regel "Tippen statt Ziehen"), Stift, Papierkorb.
- **Reihenfolge** wie im Haus, oben das höchste Stockwerk in der Liste, in der Leiste von links nach rechts von unten nach oben.
- **Plan ersetzen oder entfernen** im Stift-Fenster. Ändert sich das Seitenverhältnis, bleiben Symbole und Räume an ihrem Platz
  **im Verhältnis zum Bild**; das Fenster sagt es vor dem Ersetzen ("Positionen bleiben in Prozent des Bildes und können
  verrutschen"). Rückgängig hilft.
- **Löschen:** Danger-Fenster (`dangerTitle`, rote Kachel) mit den Zahlen ("6 Räume und 9 Sensoren fallen vom Plan; die Sensoren
  selbst bleiben unverändert"). Die Sensoren landen wieder in der Ablage.
- Höchstens 12 Stockwerke, Name höchstens 40 Zeichen, eindeutig ohne Rücksicht auf Gross- und Kleinschreibung.

### 4.3 Plan hochladen

| Schritt | Wer | Was |
| --- | --- | --- |
| Wählen | Browser | PNG, JPEG, WebP, **SVG**, HEIC (nur wo der Browser es kann), GIF, BMP |
| Umwandeln | **Browser** (Canvas) | auf höchstens 2400 px an der langen Seite verkleinern, als PNG (Linienpläne scharf) oder, wenn über 2 MB, als WebP oder JPEG; entfernt Metadaten (EXIF, GPS), rastert SVG (dessen Skripte laufen im Bild nie) |
| Hochladen | Browser | `POST /api/alarmageddon/plan_images` mit Anmeldung (Formular, wie `SoundUploadView`) |
| **Prüfen** | **Server** | nie dem Browser trauen: Anmeldung und Administrator, Grösse beim Lesen begrenzt, Format an den ersten Bytes (nie an der Endung), Abmessungen aus dem Dateikopf, Pixelgrenze |
| Ablegen | Server | Datei `plan_<12 Hex>.<png/jpg/webp>` in `alarmageddon_plans/`, Antwort mit Kennung, Breite, Höhe, Bytes |

Der Server **dekodiert kein Bild**: er liest nur den Kopf (PNG `IHDR`, JPEG `SOF`, WebP `VP8/VP8L/VP8X`), mit begrenzten
Schleifen. SVG und PDF nimmt der Server nie an (SVG kann Skripte tragen und würde auf dem Ursprung von Home Assistant laufen,
wenn jemand die Adresse direkt öffnet). **PDF** (viele Pläne kommen so) ist nicht in dieser Fassung; Hinweis im Fenster: "als Bild
exportieren oder fotografieren". Ein späterer PDF-Import bräuchte einen Wandler im Browser oder auf dem Server; das ist eine
eigene Entscheidung.

Fehlertexte wie bei den Tönen (`is_document`, `is_text`, `too_big`, `rate` → hier `invalid_image`, `too_big`, `too_large_pixels`,
`limit_reached`).

### 4.4 Sensoren platzieren (Mockups `3`, `3b`)

- **Ablage** (rechte Spalte am Computer, Liste unter dem Plan auf dem Handy): alle Binärsensoren, die die Übersicht heute zeigt
  (`members()`, ohne die reinen Messwert-Sensoren der Überwachung, Entscheid 10), mit Suche und den Pillen "Nicht platziert" und
  "Alle". Platzierte Sensoren stehen abgeblendet mit Haken und dem Stockwerk, auf dem sie sind.
- **Setzen:** (a) Zeile antippen, danach den Plan antippen (Hauptweg, auch am Computer) oder (b) Zeile auf den Plan ziehen
  (Abkürzung am Computer). Danach ist das Symbol gewählt, das Steuerkreuz verschiebt es.
- **Verschieben:** Symbol ziehen oder wählen und Steuerkreuz (oder Pfeiltasten). "Vom Plan entfernen" auf dem Handy, Entf am Computer.
- **Ein Sensor, eine Stelle:** er steht auf höchstens einem Stockwerk. Ein Sensor, der auf einem anderen Stockwerk steht, wird dort
  gezeigt und lässt sich "hierher verschieben".
- **Nur Sensoren der Anlagen:** dieselbe Menge wie die Liste (Binärsensoren). Verlässt ein platzierter Sensor alle Anlagen oder verschwindet er aus
  Home Assistant, bleibt er gespeichert, ist im Ansichtsmodus ausgeblendet und im Bearbeitungsmodus mit Warnsymbol markiert
  (kommt er zurück, steht er wieder am alten Platz).

### 4.5 Räume zeichnen und das Steuerkreuz (Mockups `3c`, `4`)

Werkzeugleiste (am Computer Symbol und Text, auf dem Handy nur Symbole; **eigene Klasse**, eine Zeile, weil die allgemeine Regel
vier Tasten auf dem Handy sonst in 2 × 2 umbricht): `Verschieben | Sensor | Rechteck | Vieleck`, daneben Rückgängig und Wiederholen.

**Meine Deutung des Steuerkreuzes (bitte bestätigen, Entscheid 1):** Es ist kein Ersatz für Tippen oder Ziehen, sondern die
Feineinstellung: Bildschirmtasten ↑ ↓ ← → um einen Punkt, eine Ecke, ein Symbol oder einen ganzen Raum zu bewegen, in der Mitte
"Punkt setzen". Der Grund: auf dem Handy verdeckt der Finger die Stelle, und 1 Pixel des Bildschirms ist 3 bis 5 Pixel des Plans.

**Vieleck:**

1. Plan antippen oder klicken: das **Fadenkreuz** (zwei dünne Linien und ein Ring, dazu "Punkt 6 · x 4,0 % · y 60,0 %") springt an die Stelle.
2. Mit dem **Steuerkreuz** feinjustieren. Schritt wählbar (1, 5, 20 Einheiten, siehe Abschnitt 5; die Anzeige im Mockup rechnet in
   Prozent der Breite und der Höhe), Dauerdruck wiederholt und beschleunigt. Die Pfeiltasten der Tastatur tun dasselbe (Umschalt = grosser Schritt).
3. **Mitte** (Haken) setzt den Punkt. Ab dem dritten Punkt ist die Fläche zu sehen (gestrichelt, blau getönt).
4. Schliessen: ersten Punkt (grün) antippen oder "Fertig" (ab 3 Punkten). "Punkt zurück" nimmt den letzten weg; Esc bricht ab.
5. Name eingeben; die **Sensoren im Raum** sind nach Lage vorgeschlagen und abgehakt (Entscheid 4).

**Rechteck:** Am Computer von Ecke zu Ecke ziehen; auf Touch zweimal antippen (gegenüberliegende Ecken), dann justiert das
Steuerkreuz die zuletzt gewählte Ecke. Das Ergebnis ist ein Vieleck mit vier Punkten (kein eigener Typ).

**Bearbeiten eines Raums (Auswahl):** Raum antippen zeigt die Ecken als Griffe. Griff ziehen oder wählen und Steuerkreuz. Kante
antippen fügt eine Ecke ein, "Ecke löschen" nimmt sie weg (Mindestzahl 3). Raum ohne gewählte Ecke bewegt das Steuerkreuz als Ganzes.
Eigenschaften (Name, Sensoren) im Stift-Fenster der Zeile.

**Raster:** Schalter "Raster": Punkte rasten auf 10 Einheiten ein. Standard aus.

**Prüfungen beim Zeichnen** (Panel und Server): Punkte bleiben im Plan; zwei gleiche Punkte hintereinander werden zu einem;
ein Raum mit weniger als 3 verschiedenen Punkten oder ohne Fläche (alle Punkte auf einer Linie) wird abgelehnt; sich
selbst überschneidende Vielecke sind **erlaubt** (es zählt nur die Färbung, nie eine Fläche; kein Rechnen mit der Fläche).

### 4.6 Rückgängig, Tastatur, Zoom

- **Rückgängig/Wiederholen:** Schnappschüsse des Entwurfs (klein, höchstens 50); Steuerkreuz-Schübe innerhalb von 600 ms
  zählen als ein Schritt.
- **Tastatur:** Pfeile verschieben das Gewählte, Enter setzt den Punkt, Rücktaste nimmt den letzten Punkt weg, Entf löscht das
  Gewählte, Esc bricht das Werkzeug ab, Strg+Z/Y. Symbole sind Knöpfe mit `aria-label` (Regel "alles mit Tastatur").
- **Zoom und Verschieben (Lieferung 3):** Knöpfe + und −, Doppeltipp, Verschieben mit zwei Fingern oder Mausrad; auf dem Handy
  zusätzlich eine **Lupe** am Fadenkreuz (vergrösserter Ausschnitt, wie beim Textcursor). Im Ansichtsmodus bleibt der Bildlauf der
  Seite frei (`touch-action: pan-y`), nur im Bearbeitungsmodus fängt der Plan Gesten ab (`touch-action: none`).

## 5. Datenmodell

Eine gemeinsame Ablage für alle Anlagen (wie eigene Töne und Empfängergruppen: ein Plan je Haus, nicht je Alarmanlage; Regel
"mehrere Alarmanlagen pro HA" bleibt gewahrt).

```json
{
  "version": 1,
  "rev": 7,
  "floors": [
    {
      "id": "fl_0a1b2c3d4e5f",
      "name": "Erdgeschoss",
      "short": "EG",
      "image": "plan_0123456789ab",
      "h": 700,
      "marks": [ { "e": "binary_sensor.haustuer", "x": 610, "y": 660 } ],
      "rooms": [
        { "id": "rm_1a2b3c4d5e6f", "name": "Wohnzimmer",
          "pts": [[40,40],[480,40],[480,300],[400,300],[400,420],[40,420]],
          "sensors": ["binary_sensor.fenster_wohnzimmer", "binary_sensor.terrassentuer"] }
      ]
    }
  ]
}
```

- **Koordinaten:** ganze Zahlen. Die Breite des Plans ist immer 1000 Einheiten, die Höhe `h` ergibt sich aus dem Seitenverhältnis
  (`round(1000 × Höhe / Breite)`), damit eine Einheit in x und y gleich lang ist (das Steuerkreuz bewegt gleich weit nach allen
  Seiten). Genauigkeit 0,1 % der Breite, auf einem Bildschirm von 900 px etwa 1 px.
- **Keine Pixelwerte:** Bild und Bildschirm dürfen jede Grösse haben, die Anordnung bleibt. Ohne Bild gilt `h = 750` (4:3).
- **Kennungen:** `fl_`/`rm_` mit 12 Hex (`uuid4`), Bild `plan_` mit 12 Hex; alle per Regex geprüft, nie aus Eingaben zu Pfaden.
- **Sensorkennungen** müssen `binary_sensor.<name>` sein (Muster geprüft). Ob es sie gibt, prüft der Server nicht beim Speichern
  (ein Sensor darf vorübergehend fehlen), sondern der Selbsttest (Lieferung 3).
- **Eindeutigkeit:** ein Sensor höchstens einmal in `marks` über alle Stockwerke; eine Raumkennung höchstens einmal.
- **Raum und Sensoren:** `sensors` ist eine **gespeicherte Liste**, nicht aus der Lage berechnet (Entscheid 4). Die Lage dient
  nur als Vorschlag beim Zeichnen.
- **Grenzen** (Konstanten in `const.py`, Vorschläge): 12 Stockwerke; 60 Räume je Stockwerk; 3 bis 64 Punkte je Raum; 400
  Symbole insgesamt; 3 MB je Bild; 12 MB alle Bilder zusammen; 4096 px je Seite und 12 Megapixel; Namen 40 Zeichen, Kurzname 4.
  Koordinaten 0 bis 1000 (x), 0 bis `h` (y).
- **Version:** das Format ist ab Lieferung 1 vollständig (Räume sind da, nur leer), damit Backups nie umgestellt werden müssen.

## 6. Server

### 6.1 Neue Dateien und Änderungen

| Datei | Inhalt |
| --- | --- |
| `plans.py` (neu, grob 500 Zeilen) | `Plans` (Store `alarmageddon.plans`, Verzeichnis `alarmageddon_plans/`, Sperre, Revision), Prüfung (`valid_plans`), Bildkopf (`sniff_image`, `image_size`), Aufräumen, Export und Import |
| `plans.py` | `PlanImageView` (GET, Anmeldung und Administrator) und `PlanUploadView` (POST, Anmeldung und Administrator) |
| `websocket_api.py` | `plans` kommt mit `data` (wie `custom_sounds`); neu `save_plans` (nur Administratoren, mit `base_rev`) |
| `backup.py` | Export und Prüfung `settings.plans` (wie `valid_backup_sounds`), `async_restore`, Zähler im Rückgabewert von `plan()`; Bilder in der Ablage nach Prüfsumme (`_sounds_of`, `_save_store`, `async_get_backup`, heute nur Töne) |
| `const.py` | Schlüssel, Grenzen, Regex; `PANEL_VERSION` |
| `diagnostics.py` | nur Zahlen (Stockwerke, Räume, Symbole), nie Namen oder Bilder |
| `selftest.py` (Lieferung 3) | Befunde `plan_sensor_missing`, `plan_image_missing` |

### 6.2 Adressen

- `POST /api/alarmageddon/plan_images`: Formular `file`; Grösse beim Lesen begrenzt (wie `SoundUploadView`, 413 bei Überschreitung);
  Antwort `{ "image": "plan_…", "w": 1840, "h": 1288, "bytes": 654321 }` oder `{ "error": "<Schlüssel>" }`.
- `GET /api/alarmageddon/plan_images/{id}`: **mit Anmeldung** (`requires_auth = True`) **und** nur Administratoren. Antwort mit
  festem `Content-Type` aus dem erkannten Format, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`,
  `Cache-Control: no-store`. Das Panel holt das Bild mit `hass.fetchWithAuth` (wie der Upload der Töne), macht daraus eine
  `blob:`-Adresse und hält sie im Speicher; nie ein Link mit Schlüssel in der Adresse, nie ein Bild ohne Anmeldung.
- **Warum anders als die Töne:** Töne liegen ohne Anmeldung, weil Medienplayer sie ohne Schlüssel holen. Ein Grundriss verrät, wo
  Sensoren fehlen. Verworfen: signierte Adressen (`auth/sign_path`), weil sie in Verläufen und Logs der Frontends landen.

### 6.3 WebSocket

`alarmageddon/save_plans { floors: [...], base_rev: int }` → `{ plans: {...}, rev }` oder Fehler `rev_conflict`,
`invalid_plan` (mit Pfad des ersten Fehlers), `limit_reached`, `image_missing`. Nur Administratoren, ohne `entry_id` (global,
wie `save_presets`). Neuer Eintrag in `COMMANDS` von `tests/test_security.py` (sonst scheitert der Vollständigkeitstest).

### 6.4 Bilder aufräumen

Nach jedem erfolgreichen Speichern löscht der Server Bilder, die kein Stockwerk mehr nennt, und beim Start Dateien ohne Eintrag
älter als eine Stunde (abgebrochene Entwürfe). **Nie** ein Bild, das der gespeicherte Stand nennt (eigene Mutationszeile). Jeder
Pfad entsteht aus einer geprüften Kennung, nie aus einem Namen des Clients.

## 7. Backup, Zurücksetzen, Diagnose

- **Backup:** gehört hinein (Regel "alles, was der Nutzer eingestellt hat"). `settings.plans = { floors, images: [{ id, mime, data (Base64) }] }`.
  In der Ablage der Integration stehen die Bilder **einmal nach Prüfsumme** (heute nur für Töne, `_sounds_of`, `blobs`): der Umbau
  macht daraus eine gemeinsame Funktion für beides.
- **Wiederherstellen:** ein Plan ist ein zusammenhängendes Ganzes (Stockwerke verweisen auf Bilder, Symbole auf Stockwerke), er
  lässt sich nicht "nur was fehlt" zurückholen wie die Töne. Darum **ersetzt** das Wiederherstellen den Plan, wie bei den
  gemeinsamen Einstellungen (`healthchecks`, `recipient_groups`): nur wenn das Backup einen Plan enthält und der Schalter für die
  gemeinsamen Einstellungen (`restore_settings`) an ist. Alte Backups ohne `plans` lassen den vorhandenen Plan unverändert.
  Das Fenster nennt die Folge vorher ("Plan: 2 Stockwerke, 9 Sensoren, 6 Räume ersetzen den vorhandenen"). Sensoren, die es nicht
  mehr gibt, bleiben stehen und werden markiert.
- **Grösse und Datenschutz:** mit der Grenze von 12 MB sind es im Backup höchstens 16 MB Base64. Ein Backup mit Grundriss darf
  nicht herumliegen wie eines ohne (es verrät den Grundriss, die Codes sind nie darin). Das Fenster "Was ist im Backup?" nennt es.
  Entscheid 6.
- **Zurücksetzen:** "Auch gemeinsame Daten zurücksetzen" (`clear_shared`, nur bei genau einer Anlage) löscht auch den Plan samt
  Bildern, so wie schon die eigenen Töne; der Text im Fenster (`_resetPlan` im Panel, Zahlen nur für das, was es gibt) nennt
  ihn mit Zahlen ("2 Stockwerke mit Plan, 9 Sensoren auf dem Plan").
- **Diagnose:** nur Zahlen (Test wie `test_codes_and_hashes_never_leave_the_server`).
- **Home-Assistant-Backup:** `alarmageddon_plans/` liegt in der Konfiguration und ist darin enthalten (wie `alarmageddon_sounds/`).

## 8. Tests

Jede Schutzmassnahme bekommt einen Test **und** eine Zeile in `scripts/mutation_check.py` (heute rund 1600 Zeilen, Ziel bleibt 100 %).

| Massnahme | Test | Mutationszeile |
| --- | --- | --- |
| Hochladen nur für Administratoren, Anmeldung | `tests/test_plans_api.py` (Nicht-Administrator 401, ohne Anmeldung) | Prüfung entfernen |
| Abrufen nur für Administratoren und mit Anmeldung | ebenda | Prüfung entfernen, `requires_auth` aus |
| Grösse beim Lesen begrenzt | Datei über Grenze → 413, nie ganz gelesen | Grenze entfernen |
| Format an den Bytes (PNG, JPEG, WebP), nie an der Endung | SVG, HTML als `.png`, ZIP, PDF, GIF abgelehnt | Prüfung entfernen |
| Abmessungen und Pixelgrenze | 5000 × 5000, `0 × 0`, abgeschnittene Köpfe, JPEG ohne `SOF`, Endlosschleife im Kopf (Zeitgrenze) | Grenzen entfernen |
| Kennung als Regex, kein Pfad aus Eingaben | `../`, Grossbuchstaben, Länge, Doppelpunkt | Regex entfernen |
| Antwort-Kopfzeilen (`nosniff`, CSP, `no-store`) | prüft jede Kopfzeile | je Kopfzeile |
| `save_plans` prüft alles (Form, Grenzen, Eindeutigkeit, Koordinaten, Namen, Sensormuster) | tabellengetrieben über jedes Feld | je Grenze |
| Revision (`base_rev`) | zwei Geräte, das zweite scheitert | Prüfung entfernen |
| Aufräumen löscht nie ein genanntes Bild | Speichern ohne Bild, mit Bild, Neustart, abgebrochener Upload | Schutz entfernen |
| Backup: Export, Prüfung, Wiederherstellen, Ablage nach Prüfsumme, alte Backups | `tests/test_plans_backup.py`, `test_auto_backup.py` erweitert | je Prüfung |
| Zurücksetzen löscht auch den Plan | `test_reset_system.py` erweitert | Aufruf entfernen |
| Keine Namen und Bilder in der Diagnose | `test_review_1_87.py` (`test_diagnostics_never_contain_secrets`) erweitert | Schwärzung entfernen |
| `COMMANDS`-Eintrag | `test_every_websocket_command_is_listed` (automatisch) | – |

**Panel** (Playwright, je Sprache, Desktop und Handy 390 × 844, echte Klicks und Taps): neue Suiten `plan-e2e.mjs` (Schalter,
Stockwerke, Leerzustand, Bearbeiten, Setzen per Tippen und Ziehen, Rückgängig, Speichern, Abbrechen, Verwerfen-Rückfrage, Revision),
`planroom-e2e.mjs` (Rechteck, Vieleck, Steuerkreuz mit Dauerdruck, Raster, Ecken, Zuordnung, Nachleuchten mit gefälschter Uhrzeit),
`planlayout-e2e.mjs` (kein Überlauf, Fusszeile, Werkzeugleiste in einer Zeile, Vollbild auf dem Handy, Lage des Steuerkreuzes), `planupload-e2e.mjs`
(Datei wählen, Umwandeln, Fehlertexte); erweitert werden `extchange` (Entwurf fällt bei gleichen Daten weg), `icons`, `switches` (Schalter
im Kapitel "Plan"), `dlgchapters` und `dlgicons` (neue Fenster), `toolbtn`, `layout`, `livestate`, `readme-shots`. Texte in
`strings.js` mit denselben Schlüsseln in EN und DE (Test), `tests/test_panel_titles.py` für die Titel der neuen Fenster.

Pflicht bei jeder Lieferung (CLAUDE.md): Version, `PANEL_VERSION`, `MODULES` in `panel/panel.html` (neue Datei `plan.js`),
CHANGELOG EN/DE, README und Handbuch EN/DE (Kapitel "Plan"), neue Bilder mit `readme-shots.mjs` und `optimize_images.py` (jedes
einzeln ansehen), `HANDOVER.md`, beide Testumgebungen (Python 3.13 mit HA 2026.2.3, Python 3.14 mit HA 2026.10.4), Mutationsprobe.

## 9. Umsetzung in drei Lieferungen

Alle drei verwenden dasselbe, von Anfang an vollständige Datenformat.

| | Inhalt | Grober Umfang (Schätzung) |
| --- | --- | --- |
| **1. Plan mit Sensoren** | Server komplett (Ablage, Upload, Abruf, `save_plans`, Backup, Zurücksetzen, Diagnose); dritte Ansicht und Schalter; Ansichtsmodus mit Stockwerken, Symbolen, Filtern, Tipp auf Sensoransicht; Bearbeiten: Stockwerke, Plan hochladen, Sensoren platzieren (Tippen und Ziehen), Steuerkreuz für Symbole, Rückgängig, Speichern/Abbrechen; Handy-Vollbild | Server ca. 600 Zeilen und 90 Tests, Panel ca. 1300 Zeilen, 3 Suiten |
| **2. Räume und Farben** | Räume (Rechteck, Vieleck, Fadenkreuz, Steuerkreuz mit Dauerdruck, Raster, Ecken), Zuordnung der Sensoren, Färbung (orange, rot, grau), Nachleuchten, Leerzustand, Raumblatt, Alarmsprung zum Stockwerk des Auslösers | Panel ca. 900 Zeilen, 2 Suiten |
| **3. Feinschliff** | Zoom, Verschieben, Lupe; "Überwachung des Modus zeigen"; dunkle Anpassung; Selbsttest-Befunde; Entfernen der Metadaten auf dem Server (PNG-Chunks, JPEG-APPn) für Uploads ohne Browser; optional Dashboard-Karte nur lesend (Entscheid 8) | Panel ca. 500 Zeilen, Server ca. 150 |

Die Reihenfolge folgt deinem Wunsch (zuerst Plan und Sensoren, dann Bereiche mit Steuerkreuz). Wünschst du die Räume zuerst,
tauschen 1 und 2 nicht ohne Mehraufwand: Räume brauchen Stockwerke und Plan. Alles zusammen wäre eine sehr grosse Lieferung
ohne Zwischenprüfung am Gerät; davon rate ich ab.

## 10. Risiken und Abwägungen

- **Bedienung auf dem Handy** ist das grösste Risiko: der Plan ist auf dem Handy 340 px breit (im Vollbild des Bearbeitens 365 px), der Fingerabdruck rund 40 px. Darum Antippen statt Ziehen,
  Steuerkreuz, Lupe (Lieferung 3), Vollbild. Ich kann die Bedienung nicht am echten Gerät beurteilen; sie braucht deinen Test
  nach Lieferung 1 und 2, bevor Lieferung 3 beginnt.
- **Sichtbarkeit des Grundrisses:** nur Administratoren, nie ohne Anmeldung, nie im Log; aber er steht im Backup (Entscheid 6) und
  liegt als Datei in der Konfiguration (jeder mit Zugriff auf das Dateisystem sieht ihn).
- **Plan als Bild:** ein verzogenes oder verschobenes Bild passt nicht mehr zu den Räumen (Positionen sind im Verhältnis zum Bild).
  Ersetzen warnt, Rückgängig hilft; es gibt keine automatische Ausrichtung.
- **Nachleuchten ist Vergangenheit, kein Alarm:** es ändert nichts am Alarmablauf und nichts am Server (nur Darstellung).
  Nie zählen Plan oder Raumfarbe für Auslösung, Quittieren oder Meldungen: der Plan **zeigt** nur, er **steuert** nichts. Das ist
  auch der Grund, warum ein Fehler im Plan die Alarmanlage nie berührt (eigene Ablage, eigener Code, kein Zuhörer im Automaten).
- **Alarm ist nie vom Plan abhängig:** fehlt das Bild oder ist der Plan beschädigt, zeigt die Ansicht eine Meldung und der Rest der
  Übersicht läuft weiter (`try`/`catch` um den Plan, Test "Plan kaputt").
- **Kosten:** das Panel wächst um eine Datei (ca. 1500 Zeilen); der Server um ein Modul. Beides vergleichbar mit den eigenen Tönen.
- **Verworfene Wege:** (a) Pixelkoordinaten (brechen bei anderer Bildgrösse); (b) Bild in Base64 im Store (der Store wird bei jeder
  Änderung ganz geschrieben); (c) Bild über die statischen Pfade (ohne Anmeldung); (d) Räume aus Home-Assistant-Bereichen ableiten
  (Sensoren ohne Bereich, Gaststuben, Garten gingen nicht; als Vorschlag für Entscheid 4 bleibt es sichtbar); (e) Pillow auf dem Server
  (nicht sicher vorhanden, nicht nötig).

## 11. Entscheide, die ich von dir brauche

| # | Frage | Empfehlung |
| --- | --- | --- |
| 1 | **Steuerkreuz:** ich lese es als Bildschirm-Pfeiltasten zum Feinjustieren von Punkten, Ecken und Symbolen (nicht als Ersatz für Tippen/Ziehen). Stimmt das? | ja |
| 2 | Wort für die gezeichnete Fläche: "Raum" (Vorschlag), "Fläche" oder dein "Bereich" (kollidiert mit den Bereichen von Home Assistant) | Raum |
| 3 | Stockwerke wählen: **A** Leiste oben (Mockup `1a`) oder **B** Schiene links (Mockup `2`) | A |
| 4 | Welche Sensoren färben einen Raum? **A** gespeicherte Liste, Vorschlag nach Lage beim Zeichnen (Fenster in der Wand werden so nicht vergessen); **B** automatisch nach Lage; **C** nach Bereich von Home Assistant | A |
| 5 | Gefahrenmelder (Rauch, Gas, CO, Wasser …) färben den Raum **rot** statt orange | ja |
| 6 | Plan im Backup enthalten (Empfehlung, sonst nach dem Wiederherstellen weg), mit Hinweis im Fenster "Was ist im Backup?" | ja |
| 7 | Handy: Schalter `Liste | Karten | Plan` in die Zeile (Mockup `1a-handy`); im Plan die drei Kacheln auf eine Zeile verkleinern, damit der Plan weiter oben beginnt | Schalter ja; Kacheln einklappen: erst nach deinem Test |
| 8 | Anzeige des Plans für **Nicht-Administratoren** (zum Beispiel als Dashboard-Karte)? Bräuchte einen eigenen, lesenden Abruf und eine klare Aussage zum Datenschutz | später, nicht jetzt |
| 9 | "Nachleuchten" der Bewegung: Standard **1 Minute** | ja |
| 10 | Messwert-Sensoren (Temperatur, CO2) mit Wert auf dem Plan | später |

## Mockups

Ordner `docs/mockups/grundriss-v1/`: Desktop 1400 px, Handy 390 × 844. Der Plan ist erfunden (ein Haus mit Erdgeschoss und
Obergeschoss, zehn Sensoren mit erfundenen Namen), die Oberfläche stammt aus dem echten Panel (Version 1.111.0) im Nachbau der
Home-Assistant-Seite; die neuen Teile sind darauf gelegt (Quelle `src/mockup.mjs`). Stand der Mockups vor der Umsetzung (Bilder der fertigen Oberfläche: `docs/img/plan-*.png`). Was die Mockups
nicht zeigen: die Wahl "Bewegung nachleuchten", Zoom und Lupe, das Raumblatt (Tipp auf einen Raum), die Fehlermeldungen beim
Hochladen.

### 1a: Ansichtsmodus, Stockwerkleiste oben (Variante A, Empfehlung)

Dritter Schalter "Plan", Stockwerke mit Zähler, Wohnzimmer (Bewegung) und Garage (Tor offen) orange, rechts "Jetzt aktiv".

![1a Computer](mockups/grundriss-v1/1a-ansicht-reiter-desktop.png)

![1a Handy](mockups/grundriss-v1/1a-ansicht-reiter-handy.png)

### 1b: Ansichtsmodus im Alarm

Alarm durch das Garagentor: der Raum Garage ist rot, die Alarmleiste der Übersicht steht darüber.

![1b Computer](mockups/grundriss-v1/1b-ansicht-reiter-alarm-desktop.png)

![1b Handy](mockups/grundriss-v1/1b-ansicht-reiter-alarm-handy.png)

### 2: Variante B, Etagenwähler als Schiene links

![2 Computer](mockups/grundriss-v1/2-ansicht-etagenwaehler-desktop.png)

![2 Handy](mockups/grundriss-v1/2-ansicht-etagenwaehler-handy.png)

### 3: Bearbeitungsmodus, Sensoren platzieren

Werkzeugleiste, Stockwerke mit "+ Stockwerk", Ablage rechts (ein Sensor ist gewählt), Liste der Räume, Fusszeile mit "Speichern".

![3 Computer](mockups/grundriss-v1/3-bearbeiten-sensoren-desktop.png)

![3 Handy](mockups/grundriss-v1/3-bearbeiten-sensoren-handy.png)

### 3b: Symbol verschieben mit dem Steuerkreuz

![3b Computer](mockups/grundriss-v1/3b-bearbeiten-verschieben-desktop.png)

![3b Handy](mockups/grundriss-v1/3b-bearbeiten-verschieben-handy.png)

### 3c: Raum bearbeiten, Ecken

![3c Computer](mockups/grundriss-v1/3c-bearbeiten-raum-ecken-desktop.png)

![3c Handy](mockups/grundriss-v1/3c-bearbeiten-raum-ecken-handy.png)

### 4: Raum zeichnen mit Fadenkreuz und Steuerkreuz

![4 Computer](mockups/grundriss-v1/4-raum-zeichnen-steuerkreuz-desktop.png)

![4 Handy](mockups/grundriss-v1/4-raum-zeichnen-steuerkreuz-handy.png)

### 5a: Stockwerke verwalten

![5a Computer](mockups/grundriss-v1/5a-stockwerke-desktop.png)

![5a Handy](mockups/grundriss-v1/5a-stockwerke-handy.png)

### 5b: Stockwerk hinzufügen

![5b Computer](mockups/grundriss-v1/5b-stockwerk-hinzufuegen-desktop.png)

![5b Handy](mockups/grundriss-v1/5b-stockwerk-hinzufuegen-handy.png)

### 6: Fenster "Ansicht" mit drittem Layout und Kapitel "Plan"

![6 Computer](mockups/grundriss-v1/6-ansicht-fenster-desktop.png)

![6 Handy](mockups/grundriss-v1/6-ansicht-fenster-handy.png)

### 7: Ansichtsmodus im dunklen Design (Handy)

![7 Handy](mockups/grundriss-v1/7-ansicht-dunkel-handy.png)
