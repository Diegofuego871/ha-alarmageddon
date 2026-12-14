# Bericht Teil-Review `pview` (Stand main ea9bdb5)

## 1. Gelesen

| Datei | Zeilen | vollständig |
| --- | --- | --- |
| custom_components/alarmageddon/panel/sensors.js | 1442 | ja |
| custom_components/alarmageddon/panel/monitor.js | 1326 | ja |
| custom_components/alarmageddon/panel/log.js | 1218 | ja |
| custom_components/alarmageddon/panel/sensorview.js | 1001 | ja |
| custom_components/alarmageddon/panel/notify.js | 750 | ja |
| CLAUDE.md | – | ja |
| docs/REVIEW-2026-11-17.md | 151 | ja (Abschnitte 0 bis 7) |
| docs/LEARNINGS.md | 716 | teilweise: Überschriften, Abschnitt Panel (Z. 261–528) gezielt durchsucht |
| Hilfsdateien | – | teilweise, nur die Stellen, die zum Vergleich nötig waren: panel/common.js (esc, txt, credibleBattery, DEFAULT_PRESETS), panel/alarmageddon-panel.js (_setHtml, _fetch, _renderLive, _checkNarrow, _fitToContent, Zuhörer von `ag-sheet`), panel/list.js (rows), websocket_api.py (ws_save_presets, ws_save_notify), schemas.py (MONITOR_*), monitor.py (value_met, check_monitors, async_test_step), monitor_incidents.py (async_mark_seen), recording.py (Kennung), sensor_history.py (change_rows, async_incident_history, battery_summary), forecast.py, settings.py (valid_exclude, valid_notify), controller.py (own_option, option, only_mode), backup.py (Prüfung der Optionen) |

Probetests lagen alle unter `/tmp/claude-0/s/987606189313/scratchpad/review/pview/` (Node-Proben in `probe/`, die Playwright-Probe in `repo/tests/panel/probe/sheet.mjs`, mit eigenem freiem Port). Im Repository wurde nichts geändert.

## 2. Befunde

### PVIEW-1: Das Sensor-Blatt öffnet sich auf mittlerer Breite nach Escape von selbst wieder
- Ort: alarmageddon-panel.js:223–227 (Ursache, ausserhalb meines Bereichs), sensors.js:596, 605–609
- Kategorie: Zuverlässigkeit (UI). Priorität: P2. Status: **bestätigt** (Playwright)
- Befund: Ist das Panel schmaler als 1300 px (`medium`, das ist auch ein Laptop mit Seitenleiste von HA), zeigt `renderSide` das Blatt als `<dialog>` (Z. 596: `narrow || medium`). Schliesst man es mit Escape, setzt der Zuhörer `close` nur bei `narrow` `sensors.detail = null` zurück. `detail` bleibt also gesetzt. Beim nächsten `_renderLive` (Zustandswechsel eines Sensors in der Liste) ruft `renderSide` wieder `dlg.showModal()` auf, und das Blatt springt ungefragt wieder auf. Dieselbe nur auf `narrow` bezogene Bedingung steht in alarmageddon-panel.js:2615.
- Nachweis: `probe/sheet.mjs` (Nachbau, Fenster 1100 × 900, Escape, danach `__setState` am Sensor):
  ```
  medium 1100 { opened: true, closed: true, reopenedAfterStateChange: true }   FAIL
  narrow 390  { opened: true, closed: true, reopenedAfterStateChange: false }  PASS
  ```
- Auswirkung: Am Laptop oder Tablet lässt sich das Blatt mit Escape nicht dauerhaft schliessen; es öffnet sich mitten in der Arbeit wieder modal.
- Empfehlung: Im Zuhörer `(this.hasAttribute("narrow") || this.hasAttribute("medium"))` prüfen, mit derselben Bedingung wie `renderSide`. Besser ist eine gemeinsame Hilfsfunktion `sheetAsDialog()` in SensorsUi, die beide Stellen und Z. 2615 nutzen. Dazu ein Test in `sensor-e2e.mjs` bei 1100 px. Aufwand: klein.
- Verhaltensänderung: ja (das Blatt bleibt zu). Sofort umsetzbar: nein (sichtbare Korrektur, Datei ausserhalb des Bereichs).

### PVIEW-2: Überwachung: Geräteliste nach einem Ladefehler nie wieder geladen, jede Bedingung zeigt "Gerät nicht mehr vorhanden"
- Ort: monitor.js:154–168, 263, 490, 597–598; dasselbe Muster in routines.js:98–103, 174, 498 (nicht mein Bereich, nur gesehen)
- Kategorie: Zuverlässigkeit. Priorität: P2. Status: **bestätigt** (Node-Probe)
- Befund: Scheitert `monitor_entities` beim ersten Abruf (zum Beispiel ein Verbindungsfehler beim Wiederöffnen der App), setzt `load()` `ents = {list: [], byId: {}, failed: true}`. Neu geladen wird nur, solange `ents === null` gilt (Z. 263, 490, 1060, 1094). Das ist danach nie mehr der Fall. `_leafRow` prüft `this.ents && !this.ents.byId[id]` und markiert darum **jede** Bedingung mit "monDeviceGone". Die Auswahl zeigt bis zum Neuladen der Seite "rtLoadFailed". Auch nach einem erfolgreichen Abruf wird die Liste nie aufgefrischt: Geräte, die man später in HA anlegt, fehlen in der Auswahl, bis die Seite neu lädt. Das widerspricht der Regel "Nachladen und Verbindung" (1.145.0): bald wieder fragen und nichts Falsches anzeigen.
- Nachweis (`probe/mon.mjs`):
  ```
  Abrufe nach Fehler und zwei Neuzeichnungen: 1 ents.failed: true
  Hinweis 'monDeviceGone' an einem vorhandenen Sensor: true
  ```
- Auswirkung: Der Editor meldet fälschlich, alle Sensoren seien verschwunden. Wer die Regel daraufhin "repariert", ändert sie unnötig.
- Empfehlung: (a) Den Hinweis "Gerät weg" nie bei `ents.failed` zeigen. (b) Nach einem Fehler beim nächsten `open()` oder `mon-pick` neu laden (`!this.ents || this.ents.failed`), bei einem Verbindungsfehler wie im Protokoll mit kurzem Rückversuch. (c) Optional beim Öffnen des Editors neu laden, wenn der Stand älter als einige Minuten ist. Dasselbe in routines.js. Aufwand: klein.
- Verhaltensänderung: ja (Hinweis und Liste). Sofort umsetzbar: nein (sichtbar).

### PVIEW-3: Protokoll: Antworten verhungern, wenn Zustandswechsel schneller kommen als die Antwort
- Ort: log.js:255–266; Aufruf aus alarmageddon-panel.js:961–971 (`_renderLive` → `this.log.load()`), der für Messwerte, Batterie und Empfang höchstens alle `SOFT_MS` (2 s) kommt
- Kategorie: Zuverlässigkeit, Performance. Priorität: P2. Status: **bestätigt** (Node-Probe mit verzögerter Antwort)
- Befund: Jeder Aufruf von `load()` erhöht `seq` und verwirft die laufende Antwort. Braucht `alarmageddon/log` länger als den Abstand zweier `_renderLive` (grosses Protokoll mit bis zu 5000 Ereignissen je Anlage, langsames Handy, Netz), wird nie eine Antwort übernommen. Gleichzeitig geht jede Abfrage an den Server.
- Nachweis (`probe/starve.mjs`: Antwort nach 2,5 s, `load()` alle 2 s):
  ```
  Abfragen gesendet: 7 angenommene Antworten: keine
  ```
- Auswirkung: Gerade bei vielen Zustandswechseln (Alarm, viele Messwerte) bleibt das Protokoll beim alten Stand oder bei der Ladeanzeige. Der Server bekommt doppelte Abfragen.
- Empfehlung: Während eine Abfrage läuft, keine neue starten, sondern eine einzige Folgeabfrage vormerken (`this._again = true`, nach der Antwort einmal nachladen). Verwerfen nur noch bei einem Wechsel von Filter oder Anlage. Test mit verzögerter Antwort im Nachbau (`__listDelay`-Muster, LEARNINGS). Aufwand: klein bis mittel.
- Verhaltensänderung: nein für den Nutzer (nur frischere Daten). Sofort umsetzbar: nein (Ablauf des Nachladens ändert sich, braucht einen Test der Suite).

### PVIEW-4: Protokoll "Gestern" ist an den Tagen nach der Zeitumstellung um eine Stunde verschoben
- Ort: log.js:334 (`[today - 86400e3, today]`), Folgefehler in `_rangeText` Z. 958
- Kategorie: Zuverlässigkeit (Anzeige). Priorität: P2. Status: **bestätigt** (Node-Probe, TZ=Europe/Zurich)
- Befund: "Gestern" rechnet 24 Stunden zurück. Der Sonntag der Umstellung hat aber 25 oder 23 Stunden; Z. 337 (`day`) rechnet richtig über den Kalender.
- Nachweis (`probe/yday.mjs`): Die ausgegebenen "24 Stunden" sind der Fehler, der Tag hatte 25 bzw. 23 Stunden:
  ```
  Mo 26.10.2026: gestern: So 25.10. 01:00 MESZ -> Mo 00:00   Stunden: 24   (00:00–01:00 fehlt)
  Mo 30.03.2026: gestern: Sa 28.03. 23:00 MEZ -> Mo 00:00   Stunden: 24   (eine Stunde vom Samstag zu viel)
  ```
  Im Frühling zeigt `_rangeText` dadurch "28. März – 29. März" statt eines einzelnen Tages.
- Auswirkung: Ereignisse und Alarme der ersten Stunde fehlen, oder es erscheinen welche vom Vortag. Das gilt auch für den CSV-Export, der genau den Zeitraum ausgibt.
- Empfehlung: `const y = new Date(today); y.setDate(y.getDate() - 1); return [y.getTime(), today];` (wie Z. 337). Test in einer Suite mit `timezoneId: "Europe/Zurich"` und `fixedTime` (Muster `dst-e2e.mjs`). Aufwand: klein.
- Verhaltensänderung: ja (richtiger Zeitraum an zwei Tagen im Jahr). Sofort umsetzbar: nein (sichtbar, wenn auch nur als Korrektur).

### PVIEW-5: Vorfall-Grafik über 7 Tage: Tagesbeschriftung nach der Zeitumstellung falsch
- Ort: log.js:575–583
- Kategorie: Zuverlässigkeit (Anzeige). Priorität: P3. Status: **bestätigt** (Node-Probe, TZ=Europe/Zurich)
- Befund: Die Marken entstehen mit der UTC-Verschiebung von `t0` (`off`) und festem Schritt. Nach der Umstellung im Herbst liegen die Tagesmarken auf 23:00 des Vortags und tragen dessen Datum.
- Nachweis (`probe/dst.mjs`, Vorfall bis 28.10.2026):
  ```
  Labels: Do 22. | Fr 23. | Sa 24. | So 25. | So 25. | Mo 26.
  ... Sun Oct 25 2026 23:00 MEZ, Mon Oct 26 2026 23:00 MEZ
  ```
  "So 25." steht zweimal, "Di 27." fehlt, und jede Marke danach steht eine Stunde zu früh. Bei Stundenschritten (2 h, 6 h) liegen die Marken nach der Umstellung auf ungeraden Stunden.
- Empfehlung: Marken über den Kalender erzeugen (ab `t0` auf den nächsten Schritt runden, dann mit `setHours`/`setDate` weiterzählen statt `+= stepX`). Testfall in `wtchart-e2e.mjs` mit Zeitzone. Aufwand: klein.
- Verhaltensänderung: ja (Beschriftung). Sofort umsetzbar: nein.

### PVIEW-6: Sensoransicht: weitere Unschärfen mit Zeitzone und Zeitumstellung
- Ort: sensorview.js:658–662 (`_band`), 733–757 (`_bars`), 251–256 (`_dayLabel`), 706 (`_dayRows`), 774–777 (`_heat`)
- Kategorie: Zuverlässigkeit (Anzeige). Priorität: P3. Status: (a) **bestätigt**, (b) bis (d) **bestätigt per Code**
- (a) `_band` setzt die Marken auf Vielfache des Schritts in **UTC**. Nachweis (`probe/band.mjs`):
  ```
  Europe/Zurich 24 h: 16:00 19:00 22:00 01:00 04:00 ...
  Asia/Kolkata  24 h: 20:30 23:30 02:30 ...
  ```
  Die Marken liegen damit nie auf runden Ortszeiten (log.js rechnet die Verschiebung ein, sensorview.js nicht). `_bars` rundet ebenso in UTC (bei Zeitzonen mit halben Stunden liegen die Abschnitte quer).
- (b) `_dayLabel` bestimmt "gestern" mit `now - 86400000`. In der ersten Stunde nach Mitternacht am Tag nach der Umstellung im Frühling ist das der falsche Tag.
- (c) `_dayRows` rechnet die Lage am Tag der Umstellung aus den vergangenen Stunden seit Mitternacht. Nach 02:00/03:00 steht ein Balken eine Stunde neben der Uhrzeit der Achse; das ist für 25 Stunden kommentiert, für 23 nicht.
- (d) `_heat` legt beide 02-Uhr-Stunden der Umstellung im Herbst zusammen (gewollt? nicht kommentiert).
- Empfehlung: Marken in Ortszeit (wie log.js), "gestern" über den Kalender. Einen Testfall in `dst-e2e.mjs` für Tick-Beschriftungen ergänzen. Aufwand: klein.
- Sofort umsetzbar: nein (sichtbare Beschriftung).

### PVIEW-7: "Zum Alarm" aus der Sensoransicht springt ins Leere, wenn der Alarm ausserhalb des gewählten Zeitraums liegt
- Ort: sensorview.js:209–216
- Kategorie: Zuverlässigkeit (Bedienung). Priorität: P2. Status: **bestätigt per Code**
- Befund: Die Sensoransicht zeigt Ereignisse bis 30 Tage (`RANGES.state` mit 720). Das Protokoll startet ohne gemerkte Wahl mit 7 Tagen (`DEFAULT_RANGE`). Der Knopf setzt nur `log.open`, `touched` und `pane`, nicht `log.reveal`. `_applyReveal` (log.js:358–368), das genau dafür den Zeitraum einmal auf "Alle" stellt, greift deshalb nicht. Ein Alarm vor 8 bis 30 Tagen ist nach dem Sprung nicht zu sehen. Ebenso, wenn im Protokoll eine andere Anlage gewählt ist.
- Auswirkung: Widerspricht der Zusage "nie ein Alarm, den man antippt und dann nicht findet" (Kommentar log.js:355–357, CLAUDE.md "Zeitraum des Protokolls").
- Empfehlung: Im Klick `this.host.log.reveal = id` setzen (zusätzlich `open`). `_applyReveal` könnte bei einer anderen gewählten Anlage auch `system = "all"` setzen, wie `_applyWatchReveal`. Testfall in `sensor-e2e.mjs` mit einem Alarm vor 10 Tagen. Aufwand: klein.
- Verhaltensänderung: ja. Sofort umsetzbar: nein.

### PVIEW-8: Überwachung kann eine Sirene einschalten, obwohl die Zusage "nie Sirene" lautet (Entscheid nötig)
- Ort: monitor.js:30 (`siren: SWITCH_ACTIONS` in `ACTIONS`), 34; Server schemas.py MONITOR_STEP (`action`: jeder `cv.service`), monitor.py `async_test_step` (Z. 531 ff., keine Sperre einer Domäne)
- Kategorie: Security/Zuverlässigkeit (Widerspruch zu einer Zusage). Priorität: P2. Status: **bestätigt per Code**
- Befund: CLAUDE.md (Überwachung 1.48.0) sagt "nie Sirene oder Alarm", CHANGELOG 1.48.0/1.57.0 sagt "löst nie die Sirene aus" und "Ein Test löst nie Sirene oder Alarm aus". Der Schritt "Gerät schalten" bietet im Panel aber ausdrücklich die Domäne `siren` an (Ein/Aus). Der Server nimmt jede Dienstbezeichnung an, auch beim Test-Knopf (`test_monitor_step`). Ausgeschlossen ist nur die Schrittart `sound` (`BAD_RULES["siren step is not allowed"]`), nicht ein Gerät `siren.*`.
- Auswirkung: Eine Regel (oder ein Tipp auf Play im Editor) schaltet die echte Sirene, ohne Alarm, ohne Code und ohne die Dauerbegrenzung der Alarmaktionen. Das ist rechtlich heikel (CLAUDE.md: "eine Sirene endet nach der gewählten Zeit"), denn ein "Ein" ohne "Aus" in "Wieder in Ordnung" läuft unbegrenzt.
- Empfehlung, Varianten: (A) `siren` aus `ACTIONS` und `DOMAIN_ICON` streichen und die Domäne im Server für Schritte der Überwachung ablehnen (Schema und `check_monitors`, mit Mutationszeile). Bestehende Regeln mit Sirene würden dann beim nächsten Speichern abgelehnt und brauchen einen Hinweis oder eine Migration. (B) Behalten, aber die Zusage in CLAUDE.md, Handbuch und CHANGELOG präzisieren ("nie die Alarmaktionen", ein Gerät darf geschaltet werden). Der Nutzer entscheidet. Aufwand: A mittel, B klein.
- Verhaltensänderung: A ja. Sofort umsetzbar: nein.

### PVIEW-9: Protokoll zeichnet bei laufendem Alarm oder Vorfall den ganzen Inhalt jede Sekunde neu
- Ort: log.js:302, 312 (Takt 1 s bei laufendem Alarm), 879 (Dauer im String), 666 (Dauer eines laufenden Vorfalls), 511 (`Date.now()` in der Grafik), 1056 (`_setHtml(view, _body())`), 1067–1080 (`_wtLayout` bei jedem Zeichnen)
- Kategorie: Performance, Zuverlässigkeit (Bedienung). Priorität: P3. Status: Rechenzeit **gemessen**, verlorene Tipps **Verdacht**
- Befund: Die Dauer im Kopf jeder laufenden Karte ändert den HTML-String bei jedem Takt. `_setHtml` ersetzt darum den ganzen Inhalt, mit allen Alarmkarten, allen Vorfallkarten samt SVG und der Liste der Ereignisse samt Auswahl "Routine" und Pillen, auch im gerade nicht sichtbaren Reiter. Das ist genau der Fall aus LEARNINGS (0.33.1: "Zeiten im String … ersetzen Knoten unter dem Finger, ein Tipp geht verloren"). Eine offene Auswahl `ag-evroutine` schliesst sich bei laufendem Alarm jede Sekunde. `_wtLayout` läuft bei jedem `render()` (auch wenn `_setHtml` nichts schrieb): Es trennt den ResizeObserver, misst jede Grafik und meldet sie neu an. Die neue Anmeldung löst den Beobachter sofort noch einmal aus, so wird jede Grafik zweimal je Takt vermessen (erzwungenes Layout).
- Messung (`probe/perf.mjs`, Node, ein Kern, ohne DOM): `_body()` und Zählung je Takt bei 5000 Ereignissen (EVENTS_KEEP) 9,3 ms, bei 20 000 (vier Anlagen) 33,6 ms. Dazu kommt das Ersetzen des DOM im Browser (nicht gemessen). Am Handy ist mit einem Mehrfachen zu rechnen, bei laufendem Alarm jede Sekunde.
- Empfehlung: Laufende Dauern auf die Minute runden oder (besser) als eigenes Element nachführen (`textContent`), damit der String gleich bleibt. `_wtLayout` nur aufrufen, wenn `_setHtml` wirklich geschrieben hat (Rückgabewert), und den Beobachter nur für neue Flächen anmelden. Den nicht sichtbaren Reiter nicht mitzeichnen. Aufwand: mittel.
- Sofort umsetzbar: nein.

### PVIEW-10: Vorfall-Grafik mit Zeitraum (1 Std. bis 7 Tage) eines laufenden Vorfalls bleibt auf dem Stand des ersten Abrufs
- Ort: log.js:504–514, 639–656, 1170–1178
- Kategorie: Zuverlässigkeit (Anzeige). Priorität: P3. Status: **bestätigt per Code**
- Befund: `_watchHist` läuft nur beim Tipp auf den Reiter. `_watchChart` zeigt danach `wtHist` ohne Rücksicht auf das Alter. `WT_KEEP_RUNNING` (60 s) wirkt nur beim nächsten Tipp. Klappt man einen laufenden Vorfall später wieder auf (`wtRange` bleibt gemerkt), endet die Kurve beim alten `hist.end`, während "Vorfall" mitläuft.
- Empfehlung: In `_watchChart` bei einem laufenden Vorfall und abgelaufenem Stand `_watchHist` anstossen (die Regel "alte Grafik gedimmt, darüber die Ladeanzeige" ist schon gebaut). Aufwand: klein.
- Sofort umsetzbar: nein (sichtbar).

### PVIEW-11: Sensoransicht merkt geholte Zeiträume nicht (Abweichung von der Design-Regel)
- Ort: sensorview.js:202–204, 131–150
- Kategorie: Wartbarkeit/Performance. Priorität: P3. Status: **bestätigt per Code**
- Befund: CLAUDE.md "Ladeanzeige bei Grafiken: … geholte Zeiträume kurz zwischenspeichern". Jeder Wechsel des Zeitraums und jeder Wechsel zurück fragt den Recorder erneut (`sensor_history`, bei 30 Tagen und 1 Jahr eine teure Abfrage). Die Vorfall-Grafik (log.js `wtHist`) hält sich an die Regel, die Sensoransicht nicht. Auch die Unterklassen `HealthLogView` und `DeliveryView` erben das.
- Empfehlung: kleiner Zwischenspeicher je `id|tab|hours` mit kurzer Gültigkeit (wie `WT_KEEP_*`). Aufwand: klein.
- Sofort umsetzbar: nein (Ablauf beim Laden ändert sich, Suiten `sensor-e2e`, `rangeslide-e2e` betroffen).

### PVIEW-12: "Voreinstellungen auf Sensoren anwenden" entfernt ein eigenes "Immer aktiv" (Widerspruch prüfen)
- Ort: sensors.js:921–951 (`applyDiffs` über alle `OPTIONS`, auch `always`), 17–19; Server websocket_api.py:984–988 (`keep` behält nur `entry_delay`, `always_off`)
- Kategorie: Zuverlässigkeit. Priorität: P2 (Entscheid nötig). Status: **bestätigt per Code**, ob gewollt: **nicht beurteilbar**
- Befund: Seit 1.93.0 ist "Immer aktiv" kein Wert der Voreinstellung mehr, sondern wird "beim Sensor gewählt" (Kommentar Z. 17). `applyDiffs` vergleicht trotzdem auch `always` mit der Voreinstellung. Ein Türsensor, den der Nutzer bewusst auf "Immer aktiv" gestellt hat, erscheint darum immer als Abweichung "Immer aktiv: an → aus", ist **vorgewählt**, und Panel (`_dropOwn`) und Server löschen den Wert. Da die Voreinstellung für "always" im Panel nicht mehr wählbar ist, lässt sich diese Abweichung nie beseitigen. Der Kommentar Z. 18 sagt, dass verglichen wird, aber nicht, dass ein bewusst gewählter Modus beim Anwenden fällt.
- Auswirkung: Ein Klick auf "Auf Sensoren anwenden" mit der Vorauswahl schaltet "Immer aktiv" eines Sensors ab (Rauch/Wasser ausgenommen, soweit die Voreinstellung es enthält). Der Sensor löst bei deaktivierter Anlage dann nicht mehr aus.
- Empfehlung: Den Nutzer entscheiden lassen. Variante A: `always` (und eigene Werte im Bereich `always`) wie `entry_delay` zu `keep` zählen, im Panel (`applyDiffs`, `_dropOwn`) und im Server, mit Test in `test_presets_apply.py`. Variante B: so lassen und den Fall nicht vorwählen. Aufwand: klein.
- Sofort umsetzbar: nein.

### PVIEW-13: "Regel duplizieren" kann einen zu langen Namen erzeugen, das Speichern scheitert dann
- Ort: monitor.js:1010–1012
- Kategorie: Zuverlässigkeit. Priorität: P3. Status: **bestätigt per Rechnung**
- Befund: Ab der zehnten Kopie wird der Name `copy.name.slice(0, NAME_MAX - 4) + " (10)"`, das sind 41 + 5 = 46 Zeichen, mehr als `NAME_MAX` (45) und das Schema (`Length(max=45)`). Der Duplikat-Weg geht nicht durch `problems()`. Das Speichern der Seite scheitert dann mit einer Fehlermeldung des Schemas. Der Vergleich nutzt `toLowerCase()` ohne `trim()` (Server: `strip().casefold()`).
- Empfehlung: Den Platz für die Nummer aus der Länge des Suffixes rechnen; gleiche Normalisierung wie `problems()`. Aufwand: sehr klein. Sofort umsetzbar: nein (andere Namen in Randfällen sichtbar).

### PVIEW-14: Meldungen: Speichern verändert den Entwurf schon vor dem Aufruf
- Ort: notify.js:578–587
- Kategorie: Zuverlässigkeit. Priorität: P3. Status: **bestätigt per Code**
- Befund: Meldungen ohne Empfänger werden vor `callWS` im Entwurf ausgeschaltet. Scheitert das Speichern (Verbindung), bleibt der Entwurf ausgeschaltet. `_empty()` ist weiter gesetzt, ein zweiter Versuch ist harmlos, aber die Karte zeigt nach dem Fehler "aus", ohne dass der Nutzer es getan hat.
- Empfehlung: An einer Kopie arbeiten und den Entwurf erst nach Erfolg ersetzen. Aufwand: klein. Sofort umsetzbar: nein (Anzeige im Fehlerfall).

### PVIEW-15: Protokoll und Sensoren: Zuhörer und Zeitgeber, die nie enden
- Ort: sensors.js:859–862 (`window` "resize", nie entfernt, hält SensorsUi und Host fest); log.js:1069–1074 (`_wtRo` hält bis zum nächsten `render` getrennte Flächen), 323–326 (`stop()` trennt weder Beobachter noch `_flashTimer`)
- Kategorie: Performance (Speicher). Priorität: P3. Status: **Verdacht** (nicht gemessen; dieselbe Bauart in planedit.js:354, plan3dedit.js:104)
- Befund: Bei einem Neuaufbau des Panel-Elements (Verbindung, Wechsel des Panels) bleibt die alte Instanz über den `window`-Zuhörer erreichbar. `stop()` lässt den Beobachter an Flächen hängen, die beim Wechsel des Reiters aus dem DOM fallen.
- Empfehlung: Zuhörer mit `AbortController` je Host anmelden und in `disconnectedCallback` lösen; in `stop()` `this._wtRo?.disconnect()`. Aufwand: klein.
- Sofort umsetzbar: `stop()` mit `disconnect` ja (kein Unterschied für den Nutzer; der nächste `render` meldet ohnehin neu an). Patch: log.js Z. 323–326
  alt: `  stop() {\n    clearTimeout(this._timer);\n    this.seq += 1;\n  }`
  neu: `  stop() {\n    clearTimeout(this._timer);\n    this._wtRo?.disconnect();\n    this.seq += 1;\n  }`
  Test: `wtchart-e2e.mjs` und `logconn-e2e.mjs` laufen lassen (Reiterwechsel und Neuzeichnen).

### PVIEW-16: "Sensoren hinzufügen": das Suchfeld kann beim Eintreffen der Kandidaten ersetzt werden
- Ort: sensors.js:721–736, 792–801
- Kategorie: Bedienung. Priorität: P3. Status: **Verdacht**
- Befund: `openPick` zeichnet das ganze Fenster nach dem Laden der Kandidaten noch einmal (`renderPick`). Tippt der Nutzer schon (die Liste wurde dabei direkt nachgeführt), ersetzt das neue HTML das Eingabefeld. Fokus und Schreibmarke gehen verloren (der Wert bleibt aus `pick.q`).
- Empfehlung: Nach dem Laden nur Liste, Pillen und Fusszeile nachführen (`renderPickList` plus Pillen). Aufwand: klein.

### PVIEW-17: Altlasten und veraltete Kommentare
- Kategorie: Altlast. Priorität: P3. Status: **bestätigt** (Grep über die Datei; für Imports zusätzlich über alle Panel-Dateien und Suiten)
- a) Ungenutzte Imports: `MODE_ICON` in monitor.js:8, `DC` in notify.js:9 (je nur in der Importzeile). **Sofort umsetzbar: ja.**
  - monitor.js Z. 8 alt: `const { ic, esc, txt, fmtDur, MODE_KEY, MODE_ICON, chapter, ...` neu: `const { ic, esc, txt, fmtDur, MODE_KEY, chapter, ...`
  - notify.js Z. 9 alt: `... volumeSlider, DC, iconTitle, ...` neu: `... volumeSlider, iconTitle, ...`
  - Test: `node --input-type=module --check < Datei`, Suiten `monitor-e2e.mjs`, `ntcards-e2e.mjs`.
- b) sensors.js:1014–1015: In `_refreshApplyRow` sind die Zweige `row.remove()` und `insertAdjacentHTML` tot, weil `_applyRowHtml` seit 1.91.1 immer HTML liefert ("Zeile steht immer da"). **Sofort umsetzbar: ja.** Ersetzen durch `if (row) row.outerHTML = this._applyRowHtml();` (Test: `presetapply-e2e.mjs`).
- c) notify.js:592: Das Herausnehmen von `selftest_hours`, `selftest_hours_armed` und `healthcheck` ist tot: Der Server legt sie nie in `settings.notify` ab (settings.py:207 `_healthcheck_1_68`, Z. 216–220 `pop`), und der Entwurf entsteht nur aus `_data.notify` oder dem Vorgabewert. Nötig bleibt das Herausnehmen von `selftest_minutes*`. Sofort umsetzbar: ja (gleich gesendete Nachricht), Test: `ntcards-e2e.mjs`. Niedriger Nutzen.
- d) Veraltete oder falsch platzierte Kommentare: monitor.js:636 ("Einheit der Rückkehr-Spanne …" steht über `_colorsHtml`, gehört zu `_marginUnit` Z. 644); log.js:533–534 ("der Vorfall kennt die Art der Regel nicht", seit 1.148.0 kennt er `op`, die Schätzung ist nur noch Rückfall); log.js:498–499 nennt "die Linie orange, solange der Wert ausserhalb liegt" (seit 1.148.0: solange der Vorfall läuft, Z. 597). Sofort umsetzbar: ja.
- e) sensorview.js:442 und 456: zwei Variablen `from` mit verschiedener Bedeutung (Beginn der Ereignisliste und Beginn des Zeitraums), die innere verdeckt die äussere. Fehleranfällig. sensors.js:868–870 `_fitPresets` ist nur eine Weiterleitung.
- f) log.js:191–207 (`mergeLog`, Antwort ohne `parts` vor 1.141.0): **kein** Befund. Nach einem Update ohne Neustart läuft alter Server mit neuem Panel (PanelFilesView ohne Cache), der Rückfall ist also begründet.

### PVIEW-18: Testlücken
- Kategorie: Tests. Priorität: P2 (DST, Blatt), sonst P3. Status: **bestätigt** (Suche in `tests/panel/suites`)
- Keine Suite prüft das Protokoll in `Europe/Zurich` ("Gestern", Tagesmarken der Vorfall-Grafik); `dst-e2e.mjs` prüft nur die Tageszeilen der Sensoransicht (PVIEW-4, -5, -6).
- Kein Test für das Sensor-Blatt bei mittlerer Breite nach Escape (PVIEW-1).
- Kein Test für einen gescheiterten Abruf von `monitor_entities` (PVIEW-2) und für verzögerte Antworten des Protokolls bei laufenden Zustandswechseln (PVIEW-3).
- Kein Test für "Zum Alarm" mit einem Alarm ausserhalb von 7 Tagen (PVIEW-7).

## 3. Geprüft und in Ordnung

- **XSS:** Jede HTML-Senke der fünf Dateien geprüft: `innerHTML`/`outerHTML`/`insertAdjacentHTML` an sensors.js 763, 780, 856, 1013, 1015, 1097, 1099, 1437; monitor.js 1204, 1224, 1234, 1291, 1300, 1312; log.js 981; sensorview.js 619; notify.js 351, 475, 566, 567; dazu alle Wege über `_setHtml`.
  - Werte aus `hass.states`, Namen, Bereiche, Integrationen, Protokolleinträge, Vorfälle, Regelnamen, Dienste und Kennungen laufen durch `esc()`/`txt()`.
  - Unmaskierte Einfügungen sind nur interne Konstanten, Zahlen (`toFixed`) oder Werte des Servers aus festen Mengen: `e.kind` "out"/"ok" aus sensor_history.py:664, `data-css` der Fahne nur aus Zahlen.
  - `--mc` (monitor.js:302) stammt nur aus `MONITOR_COLORS`: geprüft in `save_monitors` (Schema `vol.In`), im Backup (`SYSTEM_OPTIONS_SCHEMA` → `MONITORS`) und im Panel (`COLORS`). `CSS.escape` beim Selektor in log.js:412. Die CSV-Ausfuhr schützt vor Formeln.
- **Überholte Antworten:** `sensorview.load` (seq, auch beim Schliessen), `log.load` (seq), `openPick` (Identität von `pick`), Rückfragen beim Löschen (prüfen nach dem `await`, ob dieselbe Regel oder derselbe Schritt noch an der Stelle steht).
- **Verbindungsfehler im Protokoll:** Der Inhalt bleibt stehen, kurzer Rückversuch, erst der zweite andere Fehler wird gezeigt (Regel 1.145.0).
- **Rechnungen wie im Server:**
  - Rückkehr-Spanne: Pufferzonen in `_marginHtml` = `monitor.value_met`; Linie "In Ordnung" in log.js `_watchSeg`.
  - `change_rows` (sensorview `_stateEventsSpec` = sensor_history.py:345–361).
  - "Gelesen gilt für ältere" (log `_setSeen`, `_setWatchSeen` = recording/monitor_incidents `async_mark_seen`).
  - `_dropOwn` = `ws_save_presets` (`keep`); `eff`/`own` = `controller.own_option`/`option`/`only_mode` (Bereich `always` für die Option "Immer aktiv").
  - Grenzen des Editors: `NAME_MAX` 45, `MAX_MONITORS` 20, `MAX_STEPS` 10, `MAX_LEAVES` 10, `MAX_GROUPS` 3, `HOLD_MAX`, `REMIND_MAX_MIN`, `WAIT_MAX` = `MAX_DELAY`, Spanne ≤ 100000, Titel 100, Text 300, notify `RANGES`, `ALIAS_MAX` 80, Verzögerung 0 bis 3600; alle gleich wie der Server.
  - Ausnahmen: Kennungen `lock.` sind im Server erlaubt (`EXCLUDE_ENTITY_RE`).
- **Batterie** überall über `host._battery` / `credibleBattery` (Regel 1.188.0).
- **Fenster beim Öffnen frisch:** `_setHtml` vergisst sein gemerktes HTML beim Schliessen; Teil-Neuzeichnungen löschen `_lastHtml`, wo nötig (monitor `_pickRefresh`, `_refreshMessage`, sensorview `_renderRows`).
- **Ungenutzte Konstanten und Funktionen** auf oberster Ebene: keine ausser PVIEW-17a (`NOTIFY_ICON`/`NOTIFY_TONE` nutzt wizard.js; `loading` der Sensoransicht nutzen die Suiten).
- **Prognose der Batterie:** `days_left` ist nie negativ (forecast.py), die Grafik bleibt im Rahmen.

## 4. Messungen

- `_body()` + Zählung des Protokolls (Node 22, ein Kern, ohne DOM): 5000 Ereignisse 9,3 ms, 20 000 Ereignisse 33,6 ms je Takt (bei laufendem Alarm jede Sekunde).
- Verhungern des Protokolls: Antwortzeit 2,5 s, `load()` alle 2 s: 7 Abfragen in 12,5 s, keine übernommen.
- Proben: `/tmp/claude-0/s/987606189313/scratchpad/review/pview/probe/{dst,yday,band,mon,starve,perf}.mjs`, `/tmp/claude-0/s/987606189313/scratchpad/review/pview/repo/tests/panel/probe/sheet.mjs`.
