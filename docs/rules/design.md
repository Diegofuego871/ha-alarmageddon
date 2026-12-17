# Regeln: Design

Ausgelagert aus `CLAUDE.md` (Review 2026-12-14, DOCS-1), Wortlaut unverändert. Vor Arbeit an diesem Thema ganz lesen; die Vorgaben im Kern
(`CLAUDE.md`) gelten daneben. `tests/test_rules_complete.py` prüft, dass keine Regel aus `CLAUDE.md` verloren geht.

## Design-Regeln

Übernommen aus ha-device-panel (`docs/reference/device-panel-DESIGN.md`),
Klassen und Präfix (`--ag-`) für Alarmageddon neu. Details in
`docs/DESIGN.md`.

- **Runde Knöpfe sind überall gleich (seit 1.155.0, Wunsch des Nutzers 2026-12-05):** 44 px, Abstand 10 px, am Handy 14 px (`.ag-wf-btns`); auch das Schloss des Plans (`.ag-pl-headbtns`, seit 1.168.0 allein: "Plan bearbeiten" steht unten rechts in der Karte) (der Knopf "Ansicht speichern" ist seit 1.172.0 eckig mit Kachel wie "Ansicht", 44 px; seit 1.185.0 steht er in der Zeile unter dem Plan, siehe "Steuerung unter dem Plan"; Suite `planview-e2e.mjs`). Nie wieder eine eigene Grösse für eine Reihe runder Knöpfe ohne Absprache.
- **Plus "Anlage hinzufügen" nur unter Konfiguration (seit 2.14.0, Wunsch des Nutzers 2026-12-13):** `_sysBar` zeichnet den Knopf `data-act="add"` nur bei `_tab === "config"`; in Übersicht und Protokoll steht er nie. Die leere Ansicht ohne Anlage behält ihren eigenen Knopf (`.ag-empty`). Suite `addsystem-e2e.mjs`.
- **Steuerung unter dem Plan (seit 1.185.0, wieder seit 1.186.0 nach der Zurücknahme in 1.185.2, Mockup `plan-steuerung-v1`, Entscheide des Nutzers 2026-12-08):** in der Übersicht, in der Dashboard-Karte und im Editor steht direkt unter dem Plan dieselbe Zeile `.ag-pl-ctl`: links die Zoom-Leiste, **nur wo sie wirkt** (Schloss offen, Editor), rechts die eckigen Knöpfe `.ag-pl-ctlbtn` (44 px). Schloss zu: "Plan bearbeiten"; Schloss offen: "Ansicht auf diesem Gerät speichern" und "Plan bearbeiten" (am Computer beide mit Text, am Handy "Speichern" mit Text im freien Platz und der Stift allein, Variante D); Editor: "Ansicht als Standard festlegen" (Handy "Als Standard"). Oben bleibt nur das Schloss (nie im Editor). **Der Text hat Vorrang:** `common.js fitCtl` misst nach jedem Zeichnen und bei jeder Grössenänderung; passt ein Text (`[data-fit]`) nicht, trägt die Zeile `tight`: nur Symbole, die Knöpfe teilen sich den Platz zu gleichen Teilen. Nie wieder eine schwebende Zoom-Leiste auf dem Plan oder ein Knopf der Ansicht neben den Stockwerken. Suiten `planview-e2e.mjs`, `planctl-e2e.mjs`. **Zoom-Feld am Handy (seit 1.187.1, Meldung des Nutzers 2026-12-09):** beim Antippen rollt das Panel die Zeile knapp über die Bildschirmtastatur (`common.js keepAboveKeyboard`, über `focusin` in Panel und Karte; gemessen an `visualViewport` des obersten Fensters, weil das Panel im iframe fester Höhe steht; fehlt Platz, nur ein vorübergehender Abstand an der eigenen Zeile). Ein neues Feld weit unten auf einer Seite nutzt denselben Baustein; Suite `planzoomkb-e2e.mjs`. **Getippter Zoom (seit 1.189.2, Meldung des Nutzers 2026-12-09):** solange das Feld den Fokus hat und die Zahl vom Stand abweicht, ist "Speichern" frei und übernimmt sie (`plan.js _pendingZoom`, `onInput` in Panel und Karte); ein Knopf, der einen Wert eines Feldes speichert, ist nie gesperrt, nur weil das Feld noch den Fokus hat (am iPhone geben Knöpfe ihn nicht ab). Suite `planzoomnum-e2e.mjs`. **Schablone am Handy (seit 1.187.1, Wunsch des Nutzers 2026-12-09):** bei geschlossenem Schloss hält eine unsichtbare Zoom-Leiste (`.ag-pl-zoomghost`, `inert`, `aria-hidden`, ohne `data-pv`) ihren Platz frei, "Plan bearbeiten" ist so breit wie die Knöpfe bei offenem Schloss; passt der Text daneben nicht, fällt zuerst der Platzhalter weg (`fitCtl`, Klasse `noghost`), erst dann der Text. Am Computer kein Platzhalter. Suite `planctl-e2e.mjs`.
- **Datei-Symbole (seit 1.162.1; seit 2.10.0 als Viereck mit Pfeil, Wunsch des Nutzers 2026-12-12: "das kennt man als User besser"):** was hinausgeht, ist ein Viereck, aus dem der Pfeil hinausgeht (`fileOut`), was hereinkommt, ein Viereck, in das der Pfeil hineingeht (`fileIn`); seit 2.13.2 reicht der Pfeil tief ins Viereck (Spitze bzw. Schaft bei y = 18, Wunsch des Nutzers 2026-12-12: "in klein kaum zu erkennen"); bis 2.9.0 ein Pfeil mit Strich: was hinausgeht, zeigt vom Strich weg (`fileOut`: Exportieren, Backup herunterladen, CSV exportieren), was hereinkommt, zeigt auf den Strich (`fileIn`: Importieren, Ton hochladen, Planbild wählen); überall gleich, nie die Winkel `arrowDown`/`arrowUp` dafür (sie bedeuten Menü oder Verschieben). Ein neuer Knopf mit einer Datei kommt in `tests/test_panel_icons.py`.
- **"Speichern" trägt immer die Diskette (seit 1.172.1, Wunsch des Nutzers 2026-12-07):** jeder Knopf mit dem Text "Speichern" (`t("save")`, beim Hochladen eines Tons `upGo`) trägt `ic("floppy", 18)`, nie den Haken; der Haken bleibt für "Übernehmen" und ähnliche Knöpfe, die nichts speichern. Test `tests/test_panel_icons.py -k floppy` (findet jeden Knopf mit diesem Text am Quelltext).
- **"Abbrechen" und "Schliessen" tragen immer das X (seit 2.30.0, Wunsch und Entscheid des Nutzers 2026-12-17, Mockup `knopf-abbrechen-v1`, Variante A: "x für beide"):** jeder Knopf mit dem Text "Abbrechen" oder "Schliessen" (`t("cancel")`, `t("close")`, auch wenn er je nach Entwurf wechselt) trägt `ic("close", 18)`, dasselbe Zeichen wie das runde X oben rechts in jedem Fenster; nie ein anderes Symbol dafür. Ausgenommen sind die Rückfragen (`askHtml`: `data-c="no"`, `data-wz="ask-close"`), deren zweiter Knopf meist auch kein Symbol trägt. Test `tests/test_panel_icons.py -k cancel_and_close` (findet jeden Knopf mit diesem Text am Quelltext).
- **Roter Knopf, roter Fokusring (seit 1.162.1, Wunsch des Nutzers 2026-12-06):** ein roter Knopf (`.ag-btn.danger`, `.ag-btn-danger-text`, laufender Test `.ag-running`) trägt nie einen Ring in der Akzentfarbe, sondern einen roten (`styles.js`; Suite `dlgchapters-e2e.mjs`). Rot bleibt Alarm, Störung und Löschen vorbehalten.
- **Jede Reiterleiste trägt Symbole (Vorgabe des Nutzers, 2026-12-05, seit 1.143.0):** jeder Reiter einer Reiterleiste hat ein sprechendes Symbol vor
  dem Text, auf dem Handy bei drei oder mehr Reitern über dem Text (`.ag-wseg`, `.ag-pl-stack`). Ausgenommen sind nur Leisten, deren Reiter reine Zahlen
  oder Zeitwerte sind (Zeitraum, Sekunden, Schrittweite, Tempo) und die Kacheln `.ag-sv-tiles`. Eine neue Leiste kommt in die Suite `tabicons-e2e.mjs`.
- **Rückfrage beim Löschen und "Rückgängig" in den Aktionen (seit 1.153.0, Wünsche des Nutzers 2026-12-05):** der Papierkorb einer Aktion oder Gruppe öffnet `host._confirm` (rot, Text nennt den Namen und "erst mit Speichern"), entfernt wird nur aus dem Entwurf und nur die Aktion, nach der gefragt wurde. Fusszeile: Knopf `data-wf="draft-undo"` (nie `undo`: das gehört dem Editor) neben der Anzahl der Änderungen; `actions.js _noteUndo` legt bei jedem Zeichnen einen geänderten Stand des Entwurfs auf den Stapel (höchstens 100, "BASE" = gespeichert), `_clearUndo` nach Speichern, Abbrechen und `reset`; ein Entwurf, der wieder dem gespeicherten gleicht, behält seinen Verlauf. Am Handy stehen Abbrechen und Speichern gleich breit in einer eigenen Zeile (`.ag-footact`), die Anzahl wird nie überdeckt. Seit 1.154.0 auch in der Überwachung (`monitor.js _noteUndo`, `data-wf="mon-draft-undo"`, erster Stand `draft.base`) und im Plan-Editor in der Fusszeile (`planedit._footHtml`: Rückgängig und Wiederholen, nicht mehr in der Werkzeugleiste; am Handy Abbrechen und Speichern in eigener Zeile). Seit 1.155.0 (Wunsch des Nutzers 2026-12-05: "überall beide Knöpfe") überall auch "Wiederholen" (`redoStack`, `data-wf="draft-redo"`/`"mon-draft-redo"`; eine neue eigene Änderung leert ihn) und die Rückfrage auch beim Löschen einer Regel oder eines Schritts der Überwachung (`monDelTitle`). **Die Anzeige der Änderungen nimmt immer den Platz ihrer längsten Form ein** (seit 1.156.1, Wunsch des Nutzers 2026-12-05: `common.js steadyText`, die unsichtbaren Formen tragen ihren Text nur in `attr(data-t)`, nie im Text der Seite), Rückgängig und Wiederholen springen nie. Regeln in `styles.js` für die Fusszeile nur über `.ag-foot:has(.ag-footact)`, nie für alle Fusszeilen (1.153.0 machte so die Seite Meldungen am Handy zu breit). Suiten `undo-e2e.mjs`, `actions-e2e.mjs`, `planview-e2e.mjs`, `planlayout-e2e.mjs`.
- **Rückfragen sind überall gleich (seit 1.157.0, Wunsch und Entscheide des Nutzers 2026-12-06, Mockup `loeschen-bestaetigung-v1`, Variante B):** jede Rückfrage ist das kleine Fenster in der Mitte (`dialog.ag-cfdlg`, höchstens 360 px, auch am Handy, Hintergrund sichtbar) mit dem Baustein `common.js askHtml`: Symbol im Kreis (rot beim Löschen, sonst orange), Titel, Text (erster Name in "" fett), Knöpfe gleich breit, "Abbrechen" links; zu lange Texte stellen die Knöpfe untereinander, nie ein Knopf mit zwei Zeilen; kein X, Escape und ein Tipp auf den Hintergrund wirken wie "Abbrechen". **Löschen fragt immer über `host._confirm(..., this._t("deleteOk"), true)`**: Titel "… löschen?", roter Knopf "Löschen"; nie wieder ein eigenes Fenster für eine Rückfrage. Seit 1.160.1 (Wunsch des Nutzers 2026-12-06) fragen auch Routinen (`rt-del`) und das Entfernen eines Sensors (`sensors.askRemove`, Tabelle und Blatt); seit 1.165.0 (Meldung des Nutzers 2026-12-06) im Plan-Editor auch Bereiche und Zonen (`planedit._askDeleteRoom`: Liste, Seitenleiste, Fenster), jedes Stockwerk (auch leer, mit Namen) und "Vom Plan entfernen" (`_askRemoveMark`, Knopf und Entf-Taste; nur eine Ecke löscht ohne Rückfrage: sie ändert die Form, Rückgängig genügt); ein Sensor wird **entfernt, nie gelöscht** (Titel "Sensor entfernen?", Knopf "Entfernen" = `remove`: er bleibt in Home Assistant). Der Knopf "Aus der Liste entfernen" im Blatt steht links und ist nur so breit wie sein Text (`.ag-senremove`). Suite `dlgchapters-e2e.mjs` (eine neue Rückfrage kommt dort dazu).
- **"Ablauf" statt Schalter (seit 1.143.0, Entscheid des Nutzers 2026-12-05):** worauf ein Schritt wartet, wählt man in der Reiterleiste "Ablauf"
  (`actions.js _waitModeRow`): "Gleichzeitig" (nie mehr "Nebenher") oder das Ende des Schritts, mit Worten und Symbol je Schrittart (`_waitItems`); wo
  sich nicht warten lässt, ist nur "Gleichzeitig" wählbar (`_waitFixed`, Reiter gesperrt, Hinweis darunter). Die Pille der Karte nennt dieselben Worte.
  Nie wieder ein Schalter "Warten, bis die Aktion beendet ist". Gespeichert wird unverändert `wait` und `wait_undo`. Suiten `groupwait-e2e.mjs`, `group-e2e.mjs`.
- **Regler der Lautstärke (seit 1.143.0, Wunsch und Entscheide des Nutzers 2026-12-05, Mockup `lautstaerke-regler-v1`, Variante E):** immer der Baustein
  `common.js volumeSlider(label, attr, wert)`: Spur mit Füllung in der Akzentfarbe und Lautsprecher-Symbol je Pegel, **genau so hoch und gleich gerundet
  wie ein Schalter** (`.ag-toggle`, 22 px), rechts ein Zahlfeld für den genauen Wert (0 bis 100, Schritt 1). Das echte `input[type=range]` liegt
  unsichtbar darüber (Trefferfläche über die Spur hinaus) und trägt die Attribute der Seite; das Panel hält alles gleich (`_onInput`, `_onChange`,
  `volumePaint`). Nie wieder ein eigener Regler für eine Lautstärke. Suite `volslider-e2e.mjs`.
- **Auswahlknöpfe:** Jede Auswahl in Reiter- oder Segmentform ist eine
  Reiterleiste mit gleitender Kapsel am gewählten Knopf. Nie eine eigene
  Segmentleiste ohne Kapsel. Grösse darf abweichen, Stil nie. Eine Leiste
  ohne gewählten Knopf zeigt keine Kapsel.
- **Kapsel greifen (seit 1.164.0, Wunsch des Nutzers 2026-12-06: "überall ... den aktiven Tab greifen, rüberziehen und loslassen, mit dem gleichen Nachfedereffekt"):** in jeder
  Reiterleiste mit Kapsel lässt sich der gewählte Reiter mit Finger oder Stift greifen (nie mit der Maus); nach `SEG_DRAG_MIN` Pixeln waagrecht folgt die Kapsel dem Finger
  (nur in der Leiste, `data-seg-hold` hält `_segSync` fern), der Reiter darunter trägt `.ag-seg-near`, Loslassen wählt ihn per `click()` wie ein Tipp und die Kapsel fährt von
  ihrer Lage (`_segLast` mit `live`) mit dem Nachfedern an ihren Platz; senkrecht zuerst ist Scrollen (nur in einzeiligen Leisten: eine Leiste in mehreren Zeilen trägt `data-seg-rows`, seit 1.164.1, Meldung des Nutzers 2026-12-06, dort folgt die Kapsel frei in jede Richtung in der Grösse des gegriffenen Reiters, gewählt wird der Reiter unter ihrer Mitte, `touch-action: none` am gewählten Reiter), ein Tipp bleibt ein Tipp, der Klick nach der Geste wird geschluckt
  (`_segNoClick`). Zentral im Baustein `panel/seg.js` (`installSeg(host, root)`: `_segSync`, `_segGrab`, `_segMove`, `_segDrop` am host; seit 1.171.0, vorher im Panel), den Panel und Karte fürs Dashboard
  (`plancard.js`, Wunsch des Nutzers 2026-12-07: "genauso wie im Panel") nutzen, nie eine zweite Fassung; die Karte startet ihn in `connectedCallback` und hält ihn in `disconnectedCallback` an (`stop()`).
  Keine Leiste braucht eigenen Code; ein Knopf in einer Leiste, der kein Reiter ist (eine Aktion), trägt `data-seg-skip`. Suiten `segdrag-e2e.mjs`, `planswipe-e2e.mjs` (Karte).
- **Auch der Zeitraum ist eine Reiterleiste mit Kapsel (seit 1.73.0, Wunsch des Nutzers 2026-11-21):** die Leiste 3 Std. bis 1 Jahr in der Sensoransicht und im
  Protokoll der HealthCheck-Dienste ist `.ag-seg.ag-sv-range` mit `data-seg` (in der Sensoransicht je Reiter einer), die Kapsel fährt auch, wenn das Fenster beim Laden
  neu zeichnet (`_segSync` merkt die Lage je Leiste). Nie wieder eine eigene Leiste ohne Kapsel (`.ag-sv-seg` gibt es nicht mehr). Suite
  `rangeslide-e2e.mjs` misst die Zwischenstände der Kapsel.
- **Reiter der Modi:** Jede Leiste, die zwischen den Modi wechselt
  (Sensoren, Aktionen, Benachrichtigungen, Anlage), trägt `ag-modeseg`:
  Symbole dunkelrot, "Überwachung" orange, Rand am gewählten Reiter, Text
  neutral. Nie blau, nie eigene Gestaltung (`docs/DESIGN.md`, seit 1.64.0). Die Reiter des Protokolls tragen dieselben Farben am Symbol (seit 1.188.0, Wunsch des Nutzers
  2026-12-09): "Alarme" rot, "Überwachung" orange, Text und Kapsel bleiben wie bei jeder Leiste (`.ag-log-seg`, Suite `logrange-e2e.mjs`).
- **Hinzufügen und Anzeigen:** Listen in eigenem Fenster haben dieselbe
  Zeile `.ag-rtsum`: links "… hinzufügen" mit Plus (öffnet das Formular,
  bei Backups "Backup erstellen"), rechts "… anzeigen" mit eigenem Symbol
  je Liste (Routinen `groups`, Töne `speaker`, Codes `key`, HealthCheck
  `heartPulse`, Backups `archive`).
- **Suchfelder:** `<input type="search">` mit Lupe links und eigenem X zum
  Leeren rechts (nur sichtbar mit Inhalt, Fokus bleibt im Feld). Ein
  gemeinsamer Handler, keine eigene Gestaltung je Feld.
- **Pfeile:** Jeder Pfeil, der eine Zeile, Kachel oder einen Abschnitt öffnet
  oder weiterspringt, ist derselbe runde Pfeil-Knopf (24 px, Pfeil 16 px).
  Ausnahmen: Dropdowns und Auswahlfelder behalten ihren kleinen Pfeil.
  Die Zeilen der Sensortabelle (Konfiguration › Sensoren) haben seit 1.66.1
  (Wunsch des Nutzers 2026-11-19) statt des Pfeils einen runden Stift
  (`.ag-wf-btns.ag-senbtns`, `data-sen="detail"`), am Computer davor den
  runden Papierkorb (`data-sen="remove"`), auf dem Handy nur den Stift.
- **Ladeanzeige bei Grafiken:** Reiter wechselt sofort, danach lädt es. Die
  alte Grafik bleibt gedimmt, darüber drei sich drehende Punkte in der Farbe
  der Grafik. Überholte Antworten verwerfen, geholte Zeiträume kurz
  zwischenspeichern. Nie "Lädt …" als Text oder einen Balken.
- **Einheitlich speichern:** Änderungen sind ein Entwurf mit "Abbrechen" und
  "Speichern". Beim Wechsel zwischen Reitern geht nie etwas verloren: jeder
  Reiter behält seinen Entwurf, ein gelber Punkt am Reiter zeigt offene
  Änderungen. Rückfrage nur dort, wo ein Entwurf wirklich ersetzt oder
  verworfen würde (andere Anlage, Neuladen der Seite).
- **Übersicht am Handy (seit 1.171.0, Wunsch des Nutzers 2026-12-07):** fest stehen nur Leiste (Liste, Karten, Plan), Suche und Filterpillen (`.ag-ov-tools`); die Auswahl nach Anlage,
  Bereich und Art steht darunter in einer eigenen Zeile (`.ag-ov-sels`, `list.selectsHtml`) und scrollt unter den festen Kopf. Alle Abstände gleich (`--ag-gap`: Pillen bis Auswahl, Auswahl bis
  Inhalt, Streifen unter den Pillen beim Scrollen); der feste Kopf deckt den Rand links und rechts (`box-shadow` in `--ag-bg`), sonst schaut der Schatten der Karte darunter hervor
  (seit 1.183.0 jeder feste Teil `.ag-content .ag-stk` auf jeder Seite und am Computer, Meldung des Nutzers 2026-12-08; Suite `stickygap-e2e.mjs`). Am Computer bleibt
  die Auswahl in der Werkzeugzeile. Suite `ovsels-e2e.mjs`.
- **Tabellenkopf klebt immer (Vorgabe des Nutzers, 2026-11-09):** Die oberste
  Zeile jeder Tabelle (Beschriftung, Filtern, Sortieren) scrollt nie weg, auf
  Desktop und auf dem Handy; nur die Zeilen darunter scrollen. Auf dem Handy
  scrollen dafür die Filter weg, und die Tabelle ist so kompakt, dass sie ohne
  seitliches Scrollen passt (ein Rollbereich mit `overflow` verhindert das
  Festkleben). Jede neue Tabelle bekommt einen Test, der auf Desktop und Handy
  scrollt und die Lage des Kopfes prüft.
- **Orange Punkte (Vorgabe des Nutzers, 2026-11-10):** Ein orange Punkt bedeutet immer "ungespeicherte Änderung" (zum Beispiel am Reiter). Jede andere Markierung, etwa "eigener Wert", ist blau. Verschwindet ein orange Punkt nach dem Speichern nicht, ist es ein Fehler.
- **Schalter links, Text rechts (Grundregel, Vorgabe des Nutzers, 2026-11-11):** Jeder Schalter steht links, sein Text
  rechts davon und nahe dabei; der Text wächst nach rechts. Nie ein Schalter am rechten Rand, weit weg von seinem Text,
  auf Desktop und auf dem Handy. Die Regel gilt zentral im CSS für alle Zeilenarten (`order: -1` in `styles.js`); eine neue
  Zeilenart wird dort ergänzt. Ausnahme: Schalter in Tabellenzellen (die Spalte ist ihre Beschriftung).
  `tests/panel/suites/switches-e2e.mjs` prüft das ganze Panel samt allen Fenstern; jede neue Ansicht mit Schaltern kommt dort dazu.
- **Symbol oben links (seit 1.90.0, Vorgaben des Nutzers 2026-11-25: "das Icon soll immer oben links, im weissen Bereich sein", "Schalter sind
  immer links vor dem Text"; Mockup `docs/mockups/symbole-v1`):** eine Zeile mit Symbol beginnt mit der Kachel (`.ag-oav`, `common.js rowIcon`),
  danach der Schalter, dann der Text: [Symbol][Schalter][Text]. Die Kachel steht oben (ein langer Text beginnt auf ihrer Höhe), der Schalter mittig
  auf der Kachel, Felder und Knöpfe rechts bleiben mittig; auf dem Handy rutschen sie unter den Text. Zentral in `styles.js` (`order: -2` für
  `.ag-oav` in `.ag-orow`, `.ag-setrow`, `.ag-pmsw`, `.ag-mon-head`, für `.ag-ntk-icon` und `.ag-wf-icon`); bis 1.89.x stand das Symbol zwischen Schalter und Text.
  Unterzeilen mit eigenem Symbol (`.ag-osub` im Sensor, `.ag-rtsub` in der Routine) beginnen mit dem Symbol unter dem Schalter der Zeile darüber.
  **Zeile ohne Schalter in einer Liste mit Schaltern** (seit 1.92.0, Wunsch des Nutzers 2026-11-26 zur "Eigenen Eingangsverzögerung": "Text auf der
  gleichen Flucht wie die anderen Texte und dort einfach etwas Leerraum lassen"): nach der Kachel `<span class="ag-tgap" aria-hidden="true">` in der
  Breite des Schalters, der Text steht in der Flucht der übrigen. Die Kopfzeilen der Karten mit Zusammenfassung und Knöpfen (Codes, Backups) sind
  davon ausgenommen (gleicher Aufbau wie bei Tönen und Routinen, ohne Schalter).
  "Einstellungen pro Modus" trägt auf jeder Seite `perModeIcon` ("tune", blau wenn an). Eine Unteroption (wie "Höchstens" beim Nachalarm) ist
  `.ag-setrow.ag-rowsub`: ohne Symbol und ohne Strich dazwischen, bündig mit dem Text der Zeile darüber. Suite `icons-e2e.mjs` (Lage je Zeile auf
  allen vier Seiten); eine neue Zeilenart mit Symbol kommt dort dazu. **Auch im Einrichtungsassistenten** (seit 1.91.0, Wunsch des
  Nutzers 2026-11-25: "überall das gleiche Icon", "in dem gleichen Stil, mit den gleichen Icons"): jede Zeile seiner Karten beginnt mit
  `rowIcon`; Meldungen nehmen Symbol und Farbe aus `notify.js` (`NOTIFY_ICON`, `NOTIFY_TONE`, Kachel `.ag-ntone`), nie eine eigene Tabelle; das Schloss
  der Alarmmeldung steht an der Stelle des Schalters (`.ag-wz-lock`). Suite `wzicons-e2e.mjs`; eine neue Zeile im Assistenten kommt dort dazu. **Mehrere Hinweise untereinander sind ein Feld** (seit 1.144.0, Wunsch des Nutzers 2026-12-05: `wizard._infos`, `.ag-wz-infos`, je Zeile Symbol und Text; nie zwei Hinweisfelder direkt untereinander).
- **Animation auf der Seite "Fertig" des Assistenten (seit 1.95.0, Wunsch und Entscheide des Nutzers 2026-11-28, Mockup `docs/mockups/einrichtung-fertig-v1`, Variante F):** `panel/celebrate.js`, nur CSS-Animationen (`@keyframes`, keine Web-Animations-API: der Nutzer sah Varianten mit `element.animate` in seiner Vorschau nicht laufen). Sie läuft einmal je Aufruf der Seite (`wizard._doneShown`, nie bei jedem Neuzeichnen; nie nach der Rückkehr aus "Weitere Funktionen", `_quietDone`, seit 1.181.0, Meldung des Nutzers 2026-12-08, Suite `wzmore-e2e.mjs`), fängt nie einen Klick ab (`pointer-events: none`), endet von selbst und sofort beim Verlassen der Seite (`_stopCelebrate`), läuft auch bei "Bewegung reduzieren" (seit 1.106.0, Wunsch des Nutzers 2026-11-30, wie der Zauberstab) und fällt bei jedem Fehler darin auf das sofort sichtbare Schild zurück. **Oben bleibt immer ein kleines Schild mit Haken, nie ein Kreis; die Welle ist einfach (eine), die fallenden Striche behalten ihre Dicke.** Der Text "Die Anlage ist bereit" steht `HOLD` (0,7 s) lesbar da, bevor die Welle beginnt (Wunsch des Nutzers 2026-11-28). **Jeder Schritt beginnt oben** (`wizard._toTop`: Inhalt, Elternelemente und Seite, nach dem Zeichnen mehrfach; Suite `wzscroll-e2e.mjs`). Suite `celebrate-e2e.mjs`.
- **Fenster mit Listen sind sortierbare Tabellen (seit 1.160.0, Wunsch und Entscheide des Nutzers 2026-12-06, Mockup `listen-tabelle-v1`):** Routinen, eigene Töne, Codes, HealthCheck-Dienste,
  Empfängergruppen und Backups: oben nur die Suche (keine neuen Filter; die Pillen der Gruppen und "Nur automatische" der Backups bleiben), darunter eine Tabelle mit sortierbaren
  Spaltenköpfen (`ag-sortbtn`, Pfeil an der gewählten Spalte), die runden Knöpfe wie bisher rechts in der Zeile. Am Computer sind diese Fenster so breit wie jedes Fenster (`dialog.ag-wide`, 880 px; 1.160.0 machte sie 1040 px breit, seit 1.160.1 wieder 880 px, Wunsch des Nutzers 2026-12-06: "so breit wie vor dem Redesign", nur die kleinen Fenster wie Rückfragen bleiben klein); die Routinen tragen darum "Gilt in" klein unter "Dann" (Variante A, keine eigene Spalte), die Suite `poptables-e2e.mjs` prüft, dass nichts aus seiner Zelle ragt. Am Handy stehen
  die wichtigsten Spalten in einer Zeile, Spalten ohne Platz klein unter dem Namen, die Knöpfe in einer eigenen Zeile darunter (zwei Knöpfe daneben); die erste Zeile klebt unter Titel
  und Suche (`common.js stickHead`, `--ag-pophead`). Routinen und Töne nutzen `.ag-poptable` (nie `.ag-ltable`: das ist die Liste der Übersicht); die Grösse ist bei Tönen und Backups eine
  eigene Spalte; die Gruppen zeigen am Handy die Zahl der Mitglieder statt der Pillen. Eine neue Liste in einem Fenster wird ebenso gebaut und kommt in `popsticky-e2e.mjs` und `corners-e2e.mjs`.
- **Knöpfe in einer Zeile (seit 1.95.0, Wunsch des Nutzers 2026-11-28):** mehrere Knöpfe in einer Zeile teilen sich auf dem Handy die Breite zu gleichen Teilen (`.ag-rtsum .ag-btnrow > .ag-btn`), überall gleich, nie eigene Breiten je Zeile (`docs/DESIGN.md`). **Knöpfe unter Vorfall und Alarm im Protokoll** (seit 1.156.2, Wunsch und Entscheid des Nutzers 2026-12-06): am Handy zwei gleich breite Spalten (`.ag-inc-foot` als Grid), "Löschen" nur eine Spalte breit, bei drei Knöpfen links unter "Gelesen" (seit 1.157.0, Wunsch des Nutzers 2026-12-06), bei zwei daneben; passt ein Text einzeilig nicht hinein, gibt es am Handy einen kurzen Text (`log.js _seenHtml`: "Ungelesen"/"Gelesen"), der lange bleibt als `aria-label` und Tooltip; nie zweizeilige Knöpfe, nie kleinere Schrift (Suite `wtchart-e2e.mjs`).
- **Knöpfe neben Filter-Pillen (seit 1.92.0, Wunsch des Nutzers 2026-11-26, Mockup `docs/mockups/voreinstellungen-knopf-v1`, Entscheid "mach A"):** ein
  Knopf, der neben Pillen (`.ag-chip`) steht, trägt `.ag-btn.ag-toolbtn`: Ecken 12 px wie das Suchfeld statt runder Enden, das Symbol in einer Kachel
  (`--ag-primary-soft`) wie in den Zeilen der Einstellungen; Höhe wie jeder Knopf, nicht breiter. Heute "Voreinstellungen" (Sensoren), am Computer
  "Ansicht" (Übersicht; auf dem Handy bleibt er der runde Symbolknopf ohne Kachel) und seit 1.163.0 "Alle aufklappen"/"Alle zuklappen" der Überwachung (Symbol `unfoldMore`/`unfoldLess` je Zustand). Andere `.ag-btn` bleiben rund. Ein neuer Knopf neben Pillen
  bekommt die Klasse und eine Prüfung in der Suite `toolbtn-e2e.mjs`. **Steuerknöpfe sind ebenso eckig, nie eine Pille** (seit 1.165.0, Wunsch des Nutzers
  2026-12-06: "eher eckig, nicht wie eine Filterpille"): im Plan-Editor "90° nach links/rechts", "Zurücksetzen" (Planbild) und der Schalter "Raster"
  (`aria-pressed`, an: Rahmen und gefüllte Kachel in der Akzentfarbe); `.ag-chip` nur für Filter und Anzeigen, nie für einen Knopf, der etwas tut oder schaltet. Am Handy
  stehen die Knöpfe des Planbilds in zwei gleich breiten Spalten (seit 1.165.1, Wunsch des Nutzers 2026-12-06: Drehungen nebeneinander mit kurzem Text `plImgTurn*Short`,
  der lange als `title` und `aria-label`, "Zurücksetzen" halb so breit darunter; `.ag-pl-imgbtns`).
- **Fenster am Computer verschieben und in der Grösse ändern (seit 2.19.0, Wunsch des Nutzers 2026-12-15, "wie man es von Windows kennt", ohne Mockup):** jedes `<dialog>` des Panels, nur mit der Maus (`pointerType === "mouse"`), nie am Handy (`narrow`): am Titel greifen (`GRAB` in `windows.js`: `h3.ag-ttl`, `.ag-dlg-body > h3`, `.ag-dlg-body > .ag-sys-top`, `.ag-papply-head`, `.ag-pop-head`, `.ag-side-head`, `.ag-sv-head`, `.ag-rp-head`; nie an Knöpfen und Feldern; ein neues Fenster mit eigenem Kopf ergänzt `GRAB` und die Suite) und verschieben, an Rändern und Ecken (`EDGE` 7 px) die Grösse ändern, mit Zeiger; nie über den Bildschirmrand (`MARGIN`), nie unter `MIN` (320 × 240). Standardgrösse beim Öffnen; `close` setzt alle Inline-Werte zurück, **nichts wird gemerkt** (Entscheid des Nutzers). Ein Fenster, das die Person verändert hat, trägt `_agWin`; `_fitToContent` lässt es dann. Ein Baustein `panel/windows.js` (`installWindows(host, root)`, am host wie `seg.js`), nie eine zweite Fassung je Fenster; die Bildlaufleiste eines Rollbereichs am rechten Rand bleibt Scrollen. Nach jeder Änderung der Grösse löst der Baustein einmal je Bild `resize` am Fenster des Browsers aus (seit 2.19.1, Meldung des Nutzers: die Karte des 3D-Fensters blieb verzerrt): wer nach seiner Grösse zeichnet, hört darauf oder nutzt einen `ResizeObserver`. Suite `windows-e2e.mjs` (Geometrie ohne Browser, echte Mausgesten, Handy ohne Wirkung).
- **Fenster mit Listen am Computer (seit 1.90.0, Wünsche des Nutzers 2026-11-25):** "Voreinstellungen je Sensorart" ist so breit wie der Inhalt des
  Panels dahinter (`host._fitToContent`, seit 1.181.0 gemeinsam mit "Plan bearbeiten"; bündig, folgt der Fenstergrösse); "Sensoren hinzufügen" ist immer gleich hoch (`#ag-pick`: Höhe
  `min(92vh, 900px)`, nur die Liste `.ag-pick-list` scrollt), damit Suche und Knöpfe nie springen. Auf dem Handy bleiben beide Vollbild. Suite
  `icons-e2e.mjs`.
- **Voreinstellungen auf Sensoren anwenden (seit 1.91.0, Wunsch des Nutzers 2026-11-25, Mockup `voreinstellungen-anwenden-v1`, Variante A):**
  nie wieder ein Schalter, der eigene Werte vieler Sensoren löscht, ohne zu zeigen, was sich ändert. Das Fenster `#ag-papply` nennt nur echte
  Abweichungen (`sensors.js applyDiffs`, gegen die Voreinstellungen im Fenster, auch ungespeicherte; gemeinsam und je Modus; ohne `notFor`, Anzeige
  mit `invert`), je mit "bisher → neu" und dem, was bleibt (eigene Eingangsverzögerung); alle vorgewählt, je Sensor und je Art wählbar, Suche und
  dieselben Pillen wie die Sensortabelle. Gelöscht wird erst mit "Speichern" der Voreinstellungen, nur bei den gewählten Sensoren je Anlage
  (`reset_entities`; der Server prüft Anlagen und Kennungen vor jeder Änderung). Solange die Seite Sensoren ungespeicherte Änderungen hat, ist der
  Knopf gesperrt. Die Zeile steht immer da (seit 1.91.1, Meldung des Nutzers "Hier fehlt der Button"): ohne Abweichung mit gesperrtem Knopf und
  Hinweis, nie ausgeblendet. Eine neue Option in `OPTIONS` erscheint dort von selbst; eine neue Angabe, die wie `entry_delay` bleiben soll, ergänzt `keep` im
  Server (`ws_save_presets`) und im Panel (`_dropOwn`, `applyDiffs`). Suite `presetapply-e2e.mjs`, Tests `tests/test_presets_apply.py`.
- **Zeilenumbruch in Kurzfassungen (seit 2.13.3, Meldung des Nutzers 2026-12-13):** jede Textzeile unter einem Titel (`<small>`, `.ag-small`) schreibt `common.js txt()` statt `esc()`: eine Zahl bleibt mit dem kurzen Wort danach zusammen ("4 s", nie "4" am Zeilenende und "s" darunter), der Trennpunkt "·" bleibt mit dem Wort davor am Zeilenende. Nur Spannen `.ag-nw`, nie andere Zeichen (der Text bleibt gleich), nie in Attributen oder Feldern. Suite `wrap-e2e.mjs`; eine neue Seite mit Kurzfassungen kommt in ihren Rundgang.
- **Fenster werden beim Öffnen immer frisch gezeichnet (seit 2.12.1, Meldung des Nutzers 2026-12-12):** `_setHtml` vergleicht nur mit dem zuletzt geschriebenen HTML; getippte Werte stehen nur im Feld. Darum vergisst jedes `<dialog>` beim Schliessen sein gemerktes HTML (Zuhörer `close` in `_setHtml`); sonst zeigte ein mit gleichem HTML geöffnetes Fenster einen früher getippten Wert (Aktion eines anderen Modus, verworfener Wert nach "Abbrechen"). Nie entfernen; ein Fenster, das kein `<dialog>` ist, braucht dieselbe Absicherung. Suite `dlgfresh-e2e.mjs`.
- **Entwürfe und Daten des Servers (seit 1.91.0):** nach jedem Abruf (`_fetch`) fällt ein Entwurf weg, der gegen die bisherigen oder die neuen
  Daten unverändert ist; nur eine echte Änderung des Nutzers bleibt. Nie nur gegen die neuen Daten prüfen: eine Änderung des Servers (Zurücksetzen,
  anderes Gerät) stünde sonst als ungespeicherte Änderung da und würde zurückgeschrieben. Eine neue Seite mit Entwurf kommt in die Liste in `_fetch`
  und in die Suite `extchange-e2e.mjs`.
- **Nachladen und Verbindung (seit 1.145.0, Meldung des Nutzers 2026-12-05):** eine Ansicht, die von selbst nachlädt, ersetzt bei einem Fehler nie, was schon geladen
  ist. Ein Verbindungsfehler (`common.js isConnectionError`: die App wurde wieder geöffnet, das Netz hat gewechselt) zeigt keine Fehlermeldung, sondern lässt den Inhalt
  stehen (beim ersten Laden die Ladeanzeige) und fragt bald wieder; ein anderer Fehler wird erst beim zweiten Mal hintereinander gezeigt. Das Protokoll hält sich daran
  (`log.js load`, `RETRY_MS`, `RETRY_FAST`) und lädt beim Sichtbarwerden sofort nach. Suite `logconn-e2e.mjs` (Nachbau `window.__failLog`); eine neue Ansicht mit eigenem
  Takt kommt dort dazu.
- **Zeitraum des Protokolls (seit 1.91.0, Wunsch des Nutzers 2026-11-25):** ohne gemerkte Wahl "Letzte 7 Tage" (`log.js DEFAULT_RANGE`), eine Wahl
  bleibt je Browser (`logRange`). Ein Alarm, den der rote Kreis oder der Link einer Meldung öffnet, ist immer zu sehen (`reveal`, `_applyReveal`:
  einmal "Alles", ohne die Wahl zu ändern). Suite `logrange-e2e.mjs`.
- **Sensorkarten gleich hoch (Vorgabe des Nutzers, 2026-11-13):** Alle Karten der Übersicht sind immer gleich hoch, im Raster und auf
  dem Handy. Der Name hat immer Platz für drei Zeilen (danach "…", voll im Tooltip), die übrigen Zeilen haben feste Höhen, fehlende
  Angaben stehen als "–" da. Eine neue Zeile oder Angabe auf der Karte bekommt eine feste Höhe; `tests/panel/suites/cardheight-e2e.mjs`
  prüft das mit langen Namen, auf Desktop und Handy.
- **Play-Knöpfe (Vorgabe des Nutzers, 2026-11-17):** Jeder Play-Knopf im Panel verhält sich gleich: beim Drücken rot mit weissem Stopp-Symbol
  (Klasse `ag-running`, pulsiert), Stopp macht ihn wieder zum Play-Knopf. Was läuft, hält Stopp an; einmalige Tests (Testmeldung, Schritt der
  Überwachung) über `common.js onceBtn`, `paintOnce`, `runOnce`: rot bis zur Antwort, mindestens `ONCE_MS`, Stopp beendet nur die Anzeige. Beim Wechsel
  nur die Knöpfe ummalen (`paintOnce`), nie die Seite neu zeichnen (ein Neuzeichnen während des Neuladens nach dem Speichern liess die Ladeanzeige
  stehen). Ein neuer Play-Knopf kommt in `tests/panel/suites/play-e2e.mjs`.
- **Felder in Fenstern sind Kapitel (seit 1.73.0, Vorgabe des Nutzers 2026-11-21: "es soll überall gleich aussehen"):** jedes Feld eines Fensters (Code hinzufügen, Ton hochladen,
  Backup erstellen, Anlage hinzufügen, umbenennen, löschen) trägt seinen Titel als `chapter()` (fetter Titel mit Strich davor), nie als kleine graue Beschriftung (`.ag-label`, `.ag-ef-l`,
  `label.ag-t2.ag-small`). Der Fokus geht mit `focus({ preventScroll: true })` ins erste Feld. Suite `dlgchapters-e2e.mjs`. **Noch nicht angeglichen:** die Editoren der Aktionen und der
  Überwachung (`actions.js`, `monitor.js`, Feldtitel `.ag-ef-l`) und die Filter im Protokoll (`log.js`): grössere Umbauten, nur auf Wunsch.
- **Jedes Fenster trägt im Titel eine Symbolkachel (seit 1.98.0/1.99.0, Meldungen des Nutzers 2026-11-28/29):** `common.js iconTitle(symbol, Klasse, Text)` für gewöhnliche Fenster, `dangerTitle(symbol, Text)` für Zurücksetzen, Löschen und Entfernen (rote Kachel der Danger Zone, `h3.ag-ttl.ag-ttl-danger`), `host._confirm(Titel, Text, OK, danger, symbol)` für Rückfragen (orange Kachel, mit `danger` rot). Nie ein schlichtes `<h3>` in einem Fenster (`tests/test_panel_titles.py` prüft es am Quelltext; Ausnahmen stehen dort in `ALLOWED`); **Es heisst überall nur "Backup"** (seit 1.164.1, Wunsch des Nutzers 2026-12-06: "nur noch von Backup sprechen"; 1.99.0 bis 1.164.0 hiess es in Titeln "Alarmageddon-Backup"), auch in Kapiteln, Fenstern, Rückfragen und Meldungen (Test `tests/test_translations.py -k only_backup`). Codes pro Person sind überall violett (`ag-tint-codes`, auch ohne Codes). **Zeile und Fenster zeigen dasselbe Symbol in derselben Farbe, die Kachel einer Kapitelzeile ist immer eingefärbt (nie grau, auch ohne Inhalt)**; Suite `dlgicons-e2e.mjs` vergleicht Zeile und Fenster, ein neues Fenster mit zugehöriger Zeile kommt dort dazu. Symbol und Farbe sind die der Zeile, die das Fenster öffnet. Suite `dlgchapters-e2e.mjs`.
- **Kapitel:** Einstellungen stehen in Kapiteln; jedes hat einen Titel mit
  einem Strich davor (`chapter()` in `panel/common.js`), darunter die Karte. Das Fenster "Ansicht" folgt dem seit 1.34.4 (Vorgabe
  des Nutzers 2026-11-14): Abschnitte als Kapitel statt kleiner grauer Grossbuchstaben (`.ag-label`). Andere Fenster mit `.ag-label`
  als Abschnittstitel sind noch nicht angeglichen.
  Reiter der Konfiguration gleiten beim Wechsel seitlich herein.
- **Drag and Drop** mit Pointer-Ereignissen am Fenster und Tastatur-Ersatz
  (siehe LEARNINGS); auf Touch zusätzlich Antippen statt Ziehen.
