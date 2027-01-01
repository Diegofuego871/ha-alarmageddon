# Regeln: Kameras und PastVision

Neu mit 2.48.0 (Entscheide des Nutzers 2027-01-01, Anlass Issue 6, Mockup `docs/mockups/kameras-v1`: "genau so" bauen, mit den Empfehlungen). Vor
Arbeit an diesem Thema ganz lesen; die Vorgaben im Kern (`CLAUDE.md`) gelten daneben.

## Server

- **Ein Alarm wartet nie auf eine Kamera.** Der Zuhörer des Automaten (`cameras.CameraEngine._on_change`) legt nur Aufgaben an, nie mit `eager_start`;
  Start und Stopp der Kameras laufen isoliert (`_isolated`). Home Assistant verschluckt den Abbruch von `async_get_image`, und eine Kamera kann ganz
  hängen: darum wartet niemand ohne Zeitgrenze (`camera_fetch.async_still`), jede Aufgabe fragt nach jedem Warten, ob ihr Lauf noch gilt (`_Run.stopped`),
  und eine hängende Kamera bekommt keine zweite Anfrage.
- **Die Alarmmeldung bleibt unverändert.** Das Bild ist eine eigene, nie kritische, stille Meldung mit eigenem `tag` je Kamera (`notify.send_camera`): iOS
  ersetzt eine kritische Meldung nicht. Weitere Bilder ersetzen das vorige. Nie ein zweites Bild nach einem Neuladen.
- **Sichtbar, aber ohne Ton (seit 2.48.1, Meldung des Nutzers 2027-01-01 "nicht angekommen"):** das Bild trägt die Stufe "time-sensitive". Mit "passive" legte iOS es
  nur in die Mitteilungszentrale, ohne Banner. Das Testbild geht an die Empfänger, die im Alarm das Bild bekommen (`notify.camera_recipients`).
- **PastVision** (Produktname, in allen Sprachen gleich, `past_vision.py`): ein Rad je Kamera für alle Anlagen, es hält die letzten Sekunden nur im
  Arbeitsspeicher. Auf den Datenträger kommt erst etwas, wenn der Alarm ausgelöst hat; wer in der Eingangsverzögerung deaktiviert, hinterlässt nichts.
  Grenzen `CAMERA_RING_MAX` je Kamera und `CAMERA_RING_TOTAL` für alle. Standard: an, "Immer", 30 Sekunden, ein Bild je Sekunde.
- **Ein Fehler des Rads zählt nie als Fehler der Überwachung**, ein gutes Bild des Rads zählt als gut (`_good`). Eine ausgeschaltete Kamera
  (Privatsphäre, `is_on`) ist nie ein Fehler.
- **Kamera mit Batterie** (`battery_of`): Überwachung und PastVision sind beim Hinzufügen aus, der Server entscheidet (fehlen `check` und `past` im Befehl).
- **ffmpeg:** nur Adressen aus dem Netz (`_SOURCE`), als eigenes Argument, nie über eine Shell; die Adresse (oft mit Passwort) und die Ausgabe von ffmpeg
  stehen nie im Log. Niemand sieht mehr zu: der Prozess endet sofort.
- **Ablage** (`camera_store.py`): `alarmageddon_cameras/<Anlage>/<Alarm>/<Kamera>/<ms>.<Endung>`, nie unter `/local`. Der Ordner selbst ist das Verzeichnis.
  Namen nur aus geprüften Teilen, die Art aus den ersten Bytes, der Server dekodiert nie ein Bild. Obergrenze `CAMERA_TOTAL_MAX`, freier Platz
  `CAMERA_FREE_MIN`; nie fällt ein laufender Alarm weg. Aufgeräumt wird nur, wenn das Protokoll wirklich gelesen ist (`recorder.loaded`).
- **Bilder nur für Administratoren** (Alarm, letztes Bild, Live-Bild); die Adresse in der Meldung ist signiert, zufällig und gilt eine Stunde für genau ein
  Bild. Live-Bilder gibt es nur für Kameras einer Anlage.
- **Backup:** Zuweisungen und Einstellungen (`cameras`, `camera_settings`) ja, Bilder nie.
- Die Einstellung "Stream vorladen" einer Kamera gehört Home Assistant: nie umstellen, nur im Handbuch nennen.

## Panel

- `cameras.js` (Kapitel, Fenster, Kacheln, Live-Bild, Sensoransicht), `camfilm.js` (Film im Protokoll). Abgefragt wird nur, was zu sehen ist; im Hintergrund
  und hinter einem Fenster ruht alles. Der Film ist je Alarm ein bleibendes Element, das Protokoll zeichnet nur seine Stelle (`slot`, `mount`).
- Reiter "Kameras" der Übersicht nur mit mindestens einer Kamera; fehlt sie, gilt "Liste" (`list.layout`). Am Handy grosse Kacheln, am Computer vier je Zeile.
- Film: beginnt beim Bild im Moment des Alarms, spielt beim ersten Mal von vorn (mit den Sekunden davor). Farben der Phasen `--ag-film-*`, PastVision türkis.
- Ein Name einer Kamera ist Text, nie HTML; er beginnt nie doppelt mit "Kamera" (`cameras.label`, `notify.camera_label`).

## Prüfen

- Tests `test_cameras.py`, `test_camera_check.py`, `test_camera_store.py`, `test_past_vision.py`, Zeilen "Kameras (2.48.0)" in `scripts/mutation_check.py`,
  Suiten `cameras-e2e.mjs` und `camfilm-e2e.mjs`, Nachbau `tests/panel/sim/cameras.js` (`&cams=1`, `&cams=new`).
- In diesen Tests nie die Zeit einfrieren, während ein Rad dreht: es läuft auf der Uhr der Ereignisschleife.
- Nicht am echten Gerät geprüft (Stand 2.48.0): das stille Ersetzen der Meldung und das Live-Bild beim langen Drücken auf dem iPhone, Kameras einzelner Hersteller.
