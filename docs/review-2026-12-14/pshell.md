# Bericht Teil-Review `pshell` (Panel-Hülle), Stand main ea9bdb5

## 1. Gelesen

| Datei (custom_components/alarmageddon/panel/) | Zeilen | vollständig |
| --- | --- | --- |
| alarmageddon-panel.js | 2912 | ja |
| common.js | 727 | ja; Zeilen 130–240 (Pfaddaten der Symbole `P`/`RAW`) nur mit auf 260 Zeichen gekürzten Zeilen gelesen: reine SVG-Pfade, Logik darin geprüft (keine) |
| frame.js | 71 | ja |
| entry.js | 22 | ja |
| loader.js | 58 | ja |
| panel.html | 94 | ja |
| seg.js | 276 | ja |
| list.js | 833 | ja |
| card.js | 506 | ja |
| customsounds.js | 130 | ja |
| celebrate.js | 94 | ja |

Zusätzlich gezielt gelesen: log.js `load`/`_poll` (Z. 245–335), controller.py `async_arm`/`async_disarm`/`_set`, websocket_api.py `ws_arm`, panel.py `PanelFilesView`, recording.py/monitor_incidents.py (Format der Kennungen), Quelltext von home-assistant/frontend `ha-panel-custom.ts` und `entrypoints/custom-panel.ts` (Lebenszyklus des iframes).

Probetests in `/tmp/claude-0/s/987606189313/scratchpad/review/pshell/repo` (Kopie), Skripte `tests/panel/probe-*.mjs`, `/tmp/claude-0/s/987606189313/scratchpad/review/pshell/probes/list-updated.mjs`.

## 2. Befunde

### PSHELL-1 `_stickySync` läuft im Ruhezustand in jedem Bild (Endlosschleife über den ResizeObserver)
- alarmageddon-panel.js:1251–1255
- Kategorie: Performance · Priorität P2 · Status: **bestätigt** (gemessen)
- Befund: Im rAF-Rückruf von `_stickySync` wird der ResizeObserver jedes Mal `disconnect()`-et und alle festen Teile neu `observe()`-t. Ein neu beobachtetes Element meldet laut Spezifikation sofort seine Grösse; der Rückruf ruft `_stickySync` → nächstes Bild → wieder disconnect/observe → wieder Meldung. Ergebnis: `_stickySync`, `fitCtl`, `_fitDockSpace`, `_syncMini` und viele `getBoundingClientRect` laufen ununterbrochen mit 60 Hz, solange das Panel sichtbar ist, auf jeder Seite.
- Nachweis (`probe-sticky.mjs`, 2 s Ruhe, Nachbau): Übersicht Desktop 121 Aufrufe, Handy 120, Konfiguration 120, Protokoll Handy 120. CDP-Messung 5 s Ruhe (`probe-cpu.mjs`): TaskDuration 0,093–0,119 s (≈2 % eines schnellen Kerns, am Handy entsprechend mehr; zudem hält das dauernde rAF den Renderer aus dem Leerlauf, Akku).
- Mit Patch (unten) gemessen: 0 Aufrufe in 2 s, TaskDuration 0,006–0,007 s (13- bis 17-mal weniger). Suiten mit Patch grün: headtabs (58), stickygap (22), overview (136), ownpanel (52), planctl (108).
- Auswirkung: Dauerlast und Akkuverbrauch am Handy (Companion App bleibt oft offen), ohne sichtbaren Nutzen.
- Empfehlung: nur neu beobachten, wenn sich die Menge der festen Teile ändert. Aufwand klein.
- Verhalten/Optik: nein.
- **Sofort umsetzbar: ja.** Patch in alarmageddon-panel.js:
  - alt:
    ```js
            this._stickyRO ||= new ResizeObserver(() => this._stickySync());
            this._stickyRO.disconnect();
            items.forEach((el) => this._stickyRO.observe(el));
    ```
  - neu:
    ```js
            this._stickyRO ||= new ResizeObserver(() => this._stickySync());
            const prev = this._stickyObs || [];
            if (prev.length !== items.length || prev.some((el, i) => el !== items[i])) {
              this._stickyRO.disconnect();
              items.forEach((el) => this._stickyRO.observe(el));
              this._stickyObs = items;
            }
    ```
  - Test: neue Prüfung in `perf-e2e.mjs` oder `stickygap-e2e.mjs`: `_stickySync` umhüllen, 2 s warten, Anzahl der Aufrufe ≤ 2 (heute 120). PANEL_VERSION erhöhen.

### PSHELL-2 Tipp auf den schon gewählten Modus schickt den Befehl erneut; bei "Aus" fragt das Panel nach dem Code, obwohl die Anlage schon deaktiviert ist
- alarmageddon-panel.js:2663–2670 (Panel), card.js:365–376 (Karte "Bedienteil")
- Kategorie: Zuverlässigkeit/Bedienung · P3 · Status: **bestätigt** (Nachbau + Serverpfad)
- Befund: `_onClick` (act "mode") ruft `_arm` immer auf; nur das Verschieben der Kapsel ist an `!el.classList.contains("on")` gebunden. Für einen scharfen Modus ignoriert der Server denselben Modus (controller.py:1175, M3), für "Aus" nicht: `async_disarm` prüft bei `has_code` den Code (controller.py:1225–1226) ohne zu prüfen, ob schon deaktiviert ist → `invalid_code` → das Panel öffnet "Code eingeben – Haus deaktivieren". Ein falsch getippter Code zählt zur Sperre nach Fehlversuchen; ein richtiger setzt `changed_by` neu. Die Karte fragt bei "off" ebenfalls sofort nach dem Code (`needsCode` gilt für jeden Tipp auf "off").
- Nachweis (`probe-armactive.mjs`, `probe-disarmactive.mjs`): Tipp auf die gewählte Kapsel "Abwesend" → `alarmageddon/arm` mit mode away gesendet; Zustand deaktiviert, Tipp auf "Aus" → `alarmageddon/arm` mode off gesendet, Code-Fenster offen ("Haus deaktivieren").
- Empfehlung: Variante A (Panel und Karte): Tipp auf den gewählten Knopf tut nichts (`if (el.classList.contains("on")) return;` vor `_arm`, gleich in card.js). Variante B (Server): `async_disarm` im Zustand "deaktiviert" ohne Codeprüfung als No-op. B ändert Dienstverhalten (HomeKit, Automationen) → mit dem Nutzer absprechen; A ist risikoarm. Aufwand klein.
- Verhalten: ja (kein Code-Fenster mehr bei Tipp auf die aktive Auswahl). Nicht "sofort".

### PSHELL-3 Gemerkte Ansicht: lokaler Zeitstempel wird im Konstruktor auf 0 gesetzt, eine ältere Ansicht von Home Assistant überschreibt eine neuere lokale
- list.js:81–82
- Kategorie: Zuverlässigkeit (Komfort) · P3 · Status: **bestätigt** (Node-Probe)
- Befund: `this.views = this._loadViews()` setzt `this.viewUpdated` aus localStorage, die Zeile danach `this.viewUpdated = 0` löscht ihn. In `loadRemote` gilt dann `remote.updated >= 0` immer: Home Assistant gewinnt, auch wenn die lokale Kopie neuer ist (Änderung vor dem Laden von `get_user_data` oder ohne Verbindung; `_saveRemote` sendet nur nach `remoteLoaded`). Die lokale Änderung wird zudem mit dem alten Stand überschrieben. Widerspricht dem Kommentar Z. 156–157.
- Nachweis (`probes/list-updated.mjs`): lokal `updated: 2000, layout cards`, Server `updated: 1000, layout list` → nach Konstruktor `viewUpdated 0`, nach `loadRemote` Layout `list`.
- Empfehlung: Zeile 82 vor Zeile 81 stellen (oder entfernen). Aufwand sehr klein, Test als Node-Einheitstest oder in einer Suite.
- Verhalten: ja (welche Ansicht gilt, im Sinne des dokumentierten Ziels). Nicht "sofort" nach den Kriterien, aber klarer Fehler.

### PSHELL-4 Panel-Dateien werden unkomprimiert ausgeliefert und alle beim Start geladen (≈2,75 MB)
- panel.py:48–68 (`PanelFilesView`, `web.FileResponse`), frame.js:106–117 (`MODULES`), alarmageddon-panel.js:10–14
- Kategorie: Performance (Ladezeit) · P2 · Status: **bestätigt** (Probe gegen echtes HA 2026.2.3, Grössen gemessen)
- Befund: `PanelFilesView` liefert ohne `Content-Encoding` (Probe mit `Accept-Encoding: gzip, deflate, br`: strings.js 391 086 B, styles.js 366 202 B, kein gzip). Alle 31 Module (Summe aller Panel-Dateien 2 751 584 B; gzip zusammen ≈ 780 KB) werden per `modulepreload` und statischem `Promise.all` beim Start geladen und kompiliert, auch plan3d.js (79 KB), planalign.js (24 KB), planrooms.js (48 KB), die plan.js bewusst erst bei Bedarf dynamisch importiert (plan.js:173, 1664, 1669; planedit.js:1717, 1810) – das Vorladen in `MODULES` hebt diese Verzögerung auf. plan3dedit.js (100 KB) wird statisch im Panel geladen, obwohl es nur das Fenster "3D-Modell bearbeiten" braucht. Mit `no-cache` (Entscheid 1.116.0, bleibt) fragt jeder Start 31 Mal nach (meist 304).
- Auswirkung: Erstes Laden über Mobilfunk/Fernzugang (ohne komprimierenden Proxy) überträgt ≈3,5-mal mehr als nötig; jeder Start parst ≈2,75 MB JS.
- Empfehlung: (a) Antwort komprimieren (`web.Response(body=…, …).enable_compression()` mit ETag/304 selbst, oder beim Start `.gz`-Geschwister erzeugen, die `FileResponse` mit gzip ausliefert); (b) plan3d, planalign, planrooms aus `MODULES` nehmen (sie bleiben dynamisch); plan3dedit dynamisch laden. (b) braucht Anpassung von `tests/test_panel_preload.py` (prüft die Liste). Risiko (a): Cache-Header/ETag müssen erhalten bleiben (Test vorhanden). Aufwand mittel.
- Verhalten/Optik: nein (nur Ladezeit; bei (b) erstes Öffnen des 3D-Modells etwas später). Nicht "sofort" (Serverdatei, Testliste).

### PSHELL-5 `disconnectedCallback` räumt nur einen Teil ab
- alarmageddon-panel.js:211, 217, 230, 287–315, 316, 338–350, 812
- Kategorie: Wartbarkeit/Speicher · P3 · Status: **Verdacht** (Pfad im Quelltext von HA belegt, Auswirkung nicht gemessen)
- Befund: Entfernt werden Takt, Countdown, Toast, Retry, Welle, Sticky-rAF/RO, seg, log. Es bleiben: Zuhörer an `window` (pointermove/up/cancel, beforeunload, pagehide), `document` (visibilitychange → `_fetch()`, `log.load()`), zwei anonyme ResizeObserver, der MutationObserver am Inhalt, `_softTimer`, `watchTheme`-Intervall. HA entfernt beim `pagehide` des iframes alle Kinder von `body` und legt bei `pageshow` (Rückkehr aus dem bfcache) ein **neues** Element an (`entrypoints/custom-panel.ts`: `handleReady` → `initialize` → `createCustomPanelElement`). Das alte Element hört dann weiter auf `visibilitychange` und ruft `alarmageddon/data` und `alarmageddon/log` ins Leere ab (doppelte Abfragen, festgehaltenes Element).
- Auch `_wizardPopup` (Z. 812) legt bei jedem Öffnen einen neuen ResizeObserver an, der nie getrennt wird.
- Empfehlung: Zuhörer mit einem `AbortController` anmelden und in `disconnectedCallback` abbrechen; Observer in Feldern halten und trennen. Verhaltensneutral, Aufwand klein bis mittel. Sofort: nein (mehrere Stellen, Test für bfcache schwierig).

### PSHELL-6 `_renderMini` vergleicht mit `innerHTML` (wirkt nie)
- alarmageddon-panel.js:1006
- Kategorie: Altlast/Performance · P3 · Status: **bestätigt**
- Befund: `if (slot.innerHTML !== html)` – der Browser serialisiert `<path …/>` als `<path …></path>`; der Vergleich ist immer ungleich (LEARNINGS: nie mit innerHTML vergleichen). Nachweis `probe-mini.mjs`: nach `_render()` ist das erste Kind der Reiterleiste ein neues Element.
- Empfehlung: über `this._setHtml(slot, html)` oder einen gemerkten String. Wirkung klein (nur bei vollem Zeichnen). **Sofort: ja** – alt `if (slot.innerHTML !== html) slot.innerHTML = html;` neu `if (this._miniHtml !== html) { this._miniHtml = html; slot.innerHTML = html; }` (Suite headtabs-e2e). Achtung: `_miniNat = null` bleibt danach unverändert.

### PSHELL-7 Toter Code
- Kategorie: Altlast · P3 · Status: **bestätigt** (grep über panel/, tests/, Server; auch Strings und data-Attribute)
  - alarmageddon-panel.js:745–747 `_stateSig()`: kein Aufrufer (nur `_stateSigs`).
  - alarmageddon-panel.js:2716–2717 Zweig `act === "rename"`: kein Element trägt `data-act="rename"` (Stift seit 1.94.0 entfernt; groups-e2e prüft das Fehlen). `_openRename` selbst wird über system.js:1436 genutzt und bleibt.
  - common.js:557 `MEASURE_CLASSES`: im Panel ungenutzt (der Server hat eine eigene in const.py).
  - celebrate.js:20–26 `reducedMotion`: ungenutzt (seit 1.106.0 läuft die Animation auch bei "Bewegung reduzieren"); Treffer in Tests sind die Playwright-Option `reducedMotion`.
  - Exportiert, aber nur in der eigenen Datei genutzt (Export unnötig, kein toter Code): `CUSTOM_SOUND_PATH`, `batteryLevel`, `KB_GAP`, `NW_MAX` (common.js), `HOME_MODES`, `HOME_LAYOUTS` (list.js), `SEG_DRAG_MIN` (seg.js), `CUSTOM_RE` (customsounds.js), `TOTAL_MS` (celebrate.js), `THEME_VARS`, `syncTheme` (frame.js).
- **Sofort: ja** für `_stateSig`, den Zweig "rename", `MEASURE_CLASSES`, `reducedMotion` (ersatzlos löschen; Prüfung: `node --input-type=module --check`, Suiten groups, celebrate).

### PSHELL-8 Veraltete oder falsch platzierte Kommentare
- Kategorie: Altlast · P3 · Status: **bestätigt** (Abgleich mit Code und CLAUDE.md)
  - celebrate.js:5 "fehlt bei 'Bewegung reduzieren' ganz" – falsch seit 1.106.0.
  - alarmageddon-panel.js:15 "startet das Panel wieder auf der Übersicht", Z. 399–400 "gilt nur eine halbe Stunde … sieht die Übersicht" – seit 1.131.0 Standardansicht, 10 Minuten.
  - alarmageddon-panel.js:1946 "Kein Namenseintippen wie beim Löschen" – seit 1.98.0 muss der Name eingetippt werden (Z. 1972–1973).
  - list.js:488 (doppelter Kommentar "Pfeile zum Umordnen"), list.js:542 "hinter dem runden Info-Knopf" (seit 1.132.1 aufklappbare Zeile).
  - common.js:238–239 (Kommentar zu `fmtDur` steht über `soundSrc`), 268 (Kommentar ohne Code, Mini-Vorschau seit 1.75.3 entfernt), 501 ("Maskieren …" steht über `fitCtl`, gehört zu `esc`), 674–675 (gehört zu `searchField`, steht über `stickHead`).
- Sofort: ja (nur Kommentare).

### PSHELL-9 Zwei Fassungen der Empfangsstufen
- list.js:428–435 (`_signalHtml`: dBm-Grenzen −60/−70/−80, LQI 150/100/60) vs. common.js:333–339 (`signalBars`: −55/−65/−80, LQI/Prozent in Vierteln)
- Kategorie: Wartbarkeit · P3 · Status: **bestätigt** (Code)
- Befund: Derselbe Wert ergibt in der Liste und in anderen Ansichten (Sensoransicht, Plan) unterschiedlich viele Balken. Zudem behandelt `_signalHtml` einen Empfangssensor mit Einheit "%" als LQI ("LQI 80") – ob der Server solche Sensoren liefert, nicht geprüft (Verdacht).
- Empfehlung: `signalBars` auch in list.js. Verhalten: ja (Balken in der Liste). Aufwand klein.

### PSHELL-10 Mehrfache Neuberechnung von `rows()`/`members()` je Zeichnen
- list.js:184–249, 307–316; alarmageddon-panel.js:1425, 1533
- Kategorie: Performance · P3 · Status: **bestätigt** (Code), Auswirkung gemessen gering
- Befund: Ein Zeichnen der Übersicht berechnet `rows()` mindestens zweimal (`_renderList`, `_statusTile`), `members()` dreimal; `_selects()` ruft `rows()` dreimal. Messung (`probe-hass.mjs`, house=300, 161 Sensoren, churn 100 ms): `set hass` im Mittel 0,12 ms (max 0,5), `_renderLive` 2,7 ms, 3-mal in 5 s. Heute unkritisch; bei sehr grossen Anlagen linear mehrfach.
- Empfehlung: `rows()` je Zeichnen einmal (Cache an `_data`/hass) – nur bei Bedarf.

### PSHELL-11 Doppelte Logik zum Server (Entscheid, nur Hinweis)
- list.js:184–215 (`members`, "Immer aktiv" wie `controller.always_sensors`), alarmageddon-panel.js:1461–1481 (`_blocking`, `_unreachable`, `_optionOf` wie controller), common.js:595–598 (`credibleBattery`).
- Status: nicht beurteilbar als Fehler: laut CLAUDE.md gewollt ("Panel, Karte und Server rechnen gleich", review-e2e, Test für `BATTERY_JUMP`). Für `members()` ist mir keine Prüfung bekannt, die Panel und Server vergleicht (Verdacht auf Testlücke, nicht nachgeprüft).

### PSHELL-12 Bedienteil-Karte hat eine eigene Kapsel statt seg.js
- card.js:157–185
- Kategorie: Wartbarkeit · P3 · Status: **bestätigt** (Code)
- Befund: CLAUDE.md verlangt für Panel und Plan-Karte den gemeinsamen Baustein seg.js ("nie eine zweite Fassung"); card.js ("Bedienteil") hat eine eigene vereinfachte Fassung (kein Greifen, keine Fahrt-Fortsetzung). Ob die Regel die Bedienteil-Karte meint, ist offen → Frage an den Nutzer.

### PSHELL-13 `loaderHtml` maskiert sein Label nicht selbst
- loader.js:5–6; Aufrufer log.js:530 übergibt `t("loading")` ohne `esc`
- Kategorie: Security (Härtung) · P3 · Status: bestätigt (Code), nicht ausnutzbar (nur feste Übersetzungen)
- Empfehlung: `esc` in `loaderHtml`, Aufrufer ohne Doppelmaskierung. Verhaltensneutral. Sofort: ja, wenn gleichzeitig die fünf `loaderHtml(esc(...))`-Aufrufer auf `loaderHtml(...)` umgestellt werden (sonst `&amp;amp;` bei Texten mit "&"; heute enthält keiner eines).

### PSHELL-14 Kleinigkeiten
- list.js:587 `_setNames`: Fehlermeldung mit `String(err?.message || err?.code || err)` statt `errText` (kann "[object Object]" zeigen). P3, bestätigt (Code).
- `_applyAccent` (alarmageddon-panel.js:842–858) erzeugt bei jedem `_render` und jedem `_fetch` (alle 30 s) eine Probe mit `getComputedStyle` (erzwungene Stilberechnung). P3, gering.
- celebrate.js:18 / common.js `RAW.viewOptions`, `viewSave`: feste IDs (`agwz-gr2`, `ag-vo`, `ag-vs`) mehrfach im selben Shadow-Root; heute gleicher Inhalt, darum ohne sichtbare Folge. P3.
- seg.js:235–238: MutationObserver auf den ganzen Root (Klassen) ruft `_segSync` mit Layout-Lesungen bei jeder Klassenänderung; in der Ruhe-Messung 0 Aufrufe, unauffällig.

## 3. Geprüft und in Ordnung
- XSS: jedes `innerHTML`/`insertAdjacentHTML`/`outerHTML` in den 11 Dateien geprüft; Namen, Titel, Bereiche, Entitäts-IDs, Einheiten, Firmware, `changed_by`, `triggered_by`, `deadline`, Texte von Ereignissen und Meldungen gehen durch `esc()`/`txt()`; `style`-Werte nur aus Konstanten oder Zahlen (Akzentfarben aus `ACCENTS`, Batterie/Signal numerisch); `askHtml` maskiert vor dem Hervorheben; Toasts über `textContent`; card.js: Fehlertext und Status über `textContent`/`esc`.
- Code-Felder: `type="password"`, werden beim Schliessen jedes Fensters geleert (Panel `_initDialogs`, Karte `_wipe`).
- `fetchWithAuth`/blob: `soundSrc` → `dropSoundSrc`/`stopSound`, Aufrufer (actions.js, system.js) geben bei Ende, Stopp und überholtem Laden frei.
- `set hass`: nur `_stateSigs` (Hart/Weich, `SOFT_MS`), gemessen 0,12 ms je Aufruf mit 161 Sensoren; `_shownSensors` gecacht.
- callWS-Fehler: `_fetch` mit Zeitgrenze `WS_TIMEOUT_MS`, Reihenfolge (`_fetchSeq`), eine einzige Wiederholung, Verbindungsfehler ohne Fehlermeldung; `log.load` mit `rev`/`unchanged` (Befund 3 aus REVIEW-2026-11-17 erledigt).
- `_markAlarmSeen`/`_markWatchSeen`: Stringvergleich der Kennungen korrekt (ISO-Zeitstempel fester Form).
- seg.js `stop()`: alle Zuhörer und Observer werden entfernt (Plan-Karte); card.js trennt Intervall und ResizeObserver in `disconnectedCallback`.
- entry.js "upgrade property" in `connectedCallback` korrekt; panel.html/entry.js teilen frame.js; Cache-Buster `?v=` überall gleich.
- `_eventText` "schedule_skipped" ist kein toter Code (Ereignisse bleiben 365 Tage, `KEEP_DAYS`).
- Kartenauswahl/Editor (`getConfigForm`, `customCards`) und `_openPanel`-Pfad `/alarmageddon` passen zu `PANEL_URL_PATH`.

## 4. Messungen
- Ruhe-Schleife `_stickySync` (2 s): 120–121 Aufrufe vorher, 0 nachher (PSHELL-1).
- CDP TaskDuration 5 s Ruhe: vorher 0,093 / 0,096 / 0,119 / 0,100 s (Übersicht Desktop, Handy, Konfiguration, Plan), nachher 0,007 / 0,007 / 0,006 / 0,007 s.
- `set hass` (house=300, 161 Sensoren, churn 100 ms): Ø 0,12 ms, max 0,5 ms; `_renderLive` Ø 2,7 ms, 3× in 5 s.
- Panel-Dateien: Summe 2 751 584 B, gzip ≈ 780 326 B; Auslieferung ohne Content-Encoding (HA 2026.2.3).
- Suiten in der gepatchten Kopie (PSHELL-1) grün: headtabs 58, stickygap 22, overview 136, ownpanel 52, planctl 108.
