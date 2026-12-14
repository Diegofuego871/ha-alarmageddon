# Bericht Teil-Review `pplan` (Plan-Ansicht und Plan-Editor), Stand main ea9bdb5

## 1. Gelesen

| Datei | Zeilen | vollständig |
| --- | --- | --- |
| `custom_components/alarmageddon/panel/plan.js` | 2154 | ja, Zeile für Zeile |
| `custom_components/alarmageddon/panel/planedit.js` | 3792 | ja, Zeile für Zeile |
| `custom_components/alarmageddon/plans.py` | 1588 | nur zum Abgleich: `_room`, `validate_floors`, `_floor_model`, `_model_*`, `_floor_crop`, `fit_model_crop`, `_floor_view`, `payload`, `view`, `valid_snapshot` (Zeilen 217–300, 347–442, 468–848, 941–958, 1251–1300) |
| `panel/common.js` | – | nur `esc`, `txt`, `iconTitle`, `chapter`, `searchField`, `lockSvg`, `steadyText` |
| `panel/alarmageddon-panel.js` | – | nur `_renderList`, `_renderLive`, `_onClick` (Weiche data-pv/data-pe), Dialog-Rückfragen (`_dlgDirty`, `_onDlgClick`) |
| CLAUDE.md, BRIEF, `docs/REVIEW-2026-11-17.md` Abschnitt 4, LEARNINGS (überflogen) | | ja |

Probetests (alle in der Kopie `$D/repo`, Nachbau `ha-sim.html`, Playwright, Port 8991): `$D/repo/tests/panel/probe/p1.mjs` bis `p6.mjs`; Python-Probe gegen `plans.validate_floors` (Home Assistant 2026.2.3, Python 3.13). `$D = /tmp/claude-0/s/987606189313/scratchpad/review/pplan`.

## 2. Befunde

### PPLAN-1 X im Suchfeld des Fensters "Bereich/Zone" tut nichts
- Datei: `planedit.js:3205` (Suchfeld `rm-search`), `planedit.js:3212–3690` (`onClick` ohne Fall `rm-search-clear`)
- Kategorie: Zuverlässigkeit (Bedienung) · Priorität P2 · **bestätigt**
- Befund: `searchField("data-pe", "rm-search", …)` erzeugt den Knopf `data-pe="rm-search-clear"`. `onClick` kennt nur `tray-search-clear` und `room-search-clear`; `rm-search-clear` fällt auf `default: return false`, und `alarmageddon-panel.js _onClick` hat keinen allgemeinen Handler. CLAUDE.md: "Suchfelder … eigenes X zum Leeren".
- Nachweis (`probe/p1.mjs`, Teil A): Suche "zzz", Tipp auf X → `before {"q":"zzz","xHidden":false,"rows":0} after {"q":"zzz","value":"zzz","xHidden":false,"rows":0}`. Mit Patch: `after {"q":"","value":"","xHidden":true,"rows":8}`.
- Auswirkung: Wer im Fenster einer Zone sucht, kann die Suche nur von Hand löschen; das X ist tot.
- Empfehlung (Aufwand klein): Fall in `onClick` vor `case "room-search-clear":` ergänzen:
  ```js
      case "rm-search-clear": {
        const input = this.host._root.querySelector("#ag-plroom [data-pe=rm-search]");
        if (this.roomForm) this.roomForm.q = "";
        if (input) {
          input.value = "";
          input.focus();
        }
        el.hidden = true;
        this._renderRoomList();
        return true;
      }
  ```
  Test: in `planlayout-e2e.mjs` nach der Suche "fenster" auf `[data-pe=rm-search-clear]` tippen, prüfen: Feld leer, X verborgen, alle Zeilen wieder da.
- Verhalten/Optik: ja, das X wirkt jetzt (Fehlerbehebung). Sofort umsetzbar: nein nach Kriterium (b), aber risikoarm.

### PPLAN-2 Pfeiltasten: Fusszeile bleibt stehen, "Speichern" gesperrt trotz Änderung
- Datei: `planedit.js:1449–1455` (`this.renderSoon?.()`; die Methode gibt es nicht)
- Kategorie: Zuverlässigkeit · P2 · **bestätigt**
- Befund: Pfeiltasten rufen `_nudge` (zeichnet nur die Fläche über `_soon`) und dann `this.renderSoon?.()`. `renderSoon` existiert nirgends (grep über Panel und Tests), der Aufruf tut nichts. Zähler, Rückgängig und Speichern werden nicht nachgeführt (das Steuerkreuz mit Maus/Finger zeichnet in `_stopRepeat` neu, die Tastatur nie).
- Nachweis (`probe/p3.mjs`): Sensor angetippt, 3× Pfeil rechts → `{"save":true,"undo":true,"cnt":"Keine Änderungen","changes":1}` (save/undo = disabled). Mit Patch: `{"save":false,"undo":false,"cnt":"1 Änderung","changes":1}`.
- Auswirkung: Wer nur mit der Tastatur verschiebt (Tastatur-Ersatz für Drag and Drop laut CLAUDE.md), kann nicht speichern, bis etwas anderes neu zeichnet; Rückgängig ist gesperrt. Abbrechen fragt korrekt nach (`_dlgDirty` liest `dirty()`), es geht also nichts still verloren.
- Patch: `planedit.js:1453` `      if (!ev.repeat) this.renderSoon?.();` → `      this.renderFoot(); // Zähler, Rückgängig und Speichern folgen dem Entwurf (die Fläche zeichnet _nudge)`. Test: Probe p3 als Prüfung in `plan-e2e.mjs`.
- Verhalten/Optik: ja (Knöpfe werden korrekt frei). Sofort: nein nach (b), risikoarm.

### PPLAN-3 "Neu zeichnen" überlebt das Schliessen: nach erneutem Öffnen fehlt die Form, ein Zeichnen ersetzt sie
- Datei: `planedit.js:310–357` (`open()` setzt `redraw` und `modeFor` nicht zurück), `_closed()` 364–380 ebenso; Folgen `_stageHtml` 2627 (`shown` blendet `this.redraw` aus), `_sideHtml` 2669, `onClick "tool"` 3231 (`redraw` bleibt bei Werkzeug Zeichnen)
- Kategorie: Zuverlässigkeit · P2 · **bestätigt**
- Nachweis (`probe/p6.mjs`): Form wählen, "Neu zeichnen", Editor mit "Schliessen" verlassen (keine Änderung, keine Rückfrage), wieder öffnen → `{"redraw":"rm_aaaaaaaa0021","tool":"select","roomsShown":3,"roomsDraft":4,"redrawCard":true,"hiddenRoomShown":false}`. Mit Patch: `redraw:null, roomsShown:4, redrawCard:false`.
- Auswirkung: Eine Zone ist im Editor unsichtbar, die Karte "… neu zeichnen" steht da, obwohl das Werkzeug "Verschieben" ist. Wählt man danach "Zeichnen" und zeichnet eine neue Form, ersetzt `finishDrawing` die alte Zone (statt eine neue anzulegen) und verschiebt ihre Sensoren.
- Patch: in `open()` nach `this.drawing = null;` die Zeilen `this.redraw = null;` und `this.modeFor = null;` ergänzen. Test: Probe p6 als Prüfung.
- Verhalten/Optik: ja (Fehlerbehebung). Sofort: nein nach (b), risikoarm.

### PPLAN-4 3D-Bildfolge läuft bei Rauchalarm weiter, wenn die Übersicht nicht zu sehen ist
- Datei: `plan.js:1886–1888` (`_draw3d`), `1992–2010` (`_loop3d`), `1986` (`busy = true` solange ein Rauchmelder anspricht), `mount3d` 1833–1853
- Kategorie: Performance · P2 · **bestätigt**
- Befund: `_d3live` wird nur in `mount3d` gesetzt, das nur `_renderList` (Übersicht) aufruft. Wechselt man den Reiter, bleibt `_d3live` true, die Zeichenfläche ist nicht mehr im Dokument, und die Schleife zeichnet mit jedem Bild weiter, solange ein Rauchmelder auf dem 3D-Stockwerk "on" ist (oder eine Tür/Ansicht gleitet).
- Nachweis (`probe/p4.mjs`, `&plan=sample&plan3d=1`, Rauchmelder Flur an): Übersicht 51 Bilder/s; nach Wechsel auf Konfiguration in 2 s `{"draws":121,"live":true,"connected":false}`. Mit Patch: 0 Bilder in Konfiguration, zurück in der Übersicht wieder 46/s.
- Auswirkung: Genau während eines Rauchalarms rechnet das Handy dauernd WebGL für eine unsichtbare Fläche (Akku, Wärme, Ruckeln anderer Ansichten). Kein Einfluss auf den Alarm selbst.
- Patch (sofort umsetzbar: ja, nichts Sichtbares ändert sich): `plan.js:1888`
  alt: `    if (!this.scene?.ok || !d || !this._d3live) return false;`
  neu: `    if (!this.scene?.ok || !d || !this._d3live || !this.scene.canvas.isConnected) return false;`
  `mount3d` startet die Schleife beim Wiederanhängen selbst (`_draw3d(true)` setzt `_busy3d`, danach `_loop3d`). Ein unterbrochener Übergang 2D/3D (`_growAnim`) läuft dort ebenfalls weiter. Test: Probe p4 als Suite-Prüfung (Zähler auf `_draw3d`, Reiterwechsel, null Aufrufe).

### PPLAN-5 Hochgeladenes Planbild: Vorschau verschwindet, Bild wird doppelt geladen (gc der Übersicht)
- Datei: `plan.js:998–1007` (`gc`), Aufruf in `bodyHtml` 1388 bei jedem Neuzeichnen der Übersicht; `planedit.js:2231` (`setBlob`), `_formHtml` 3078
- Kategorie: Zuverlässigkeit/Performance · P3 · **bestätigt**
- Befund: `gc()` behält nur Bilder des Plans, des Entwurfs und der Wiedergabe. Ein eben hochgeladenes Bild steht erst nach "Übernehmen" im Entwurf; bis dahin gibt jedes Neuzeichnen der Übersicht (jede Zustandsänderung im Haus) die blob-Adresse frei und löscht den Eintrag. `_formHtml` holt es dann neu, `_load` ruft danach `_renderList` (gc löscht wieder) und `planEdit.render`, nie `renderForm`.
- Nachweis (`probe/p1.mjs` Teil B): nach Upload `blob:`, nach einer Zustandsänderung `GELOESCHT`, nach Tipp auf eine Schriftgrösse keine Vorschau mehr, auch nach 3 s nicht; nach "Übernehmen" wird das Bild erneut vom Server geholt. Mit Patch: Vorschau bleibt, kein zweiter Abruf.
- Auswirkung: Vorschau im Stockwerk-Fenster verschwindet nach jeder Änderung im Formular (Symbol statt Bild), unnötiger zweiter Download; der Kommentar an `setBlob` ("kein zweiter Abruf") gilt nicht.
- Patch (`plan.js gc`, nach der Zeile mit `planEdit?.draft?.floors`):
  ```js
    const pe = this.host.planEdit;
    if (pe?.active) for (const id of [pe.form?.image, ...Object.keys(pe.imgs || {})]) if (id) used.add(id);
  ```
  Verhalten/Optik: ja (Vorschau bleibt). Sofort: nein nach (b), risikoarm. Test: Probe p1 Teil B.

### PPLAN-6 Anderes Planbild mit 3D-Korrekturen: Speichern scheitert mit "ungültiger Eintrag"
- Datei: `planedit.js:2066–2089` (`floorOk`: Sensoren, Ecken, `ly` werden auf die neue Höhe umgerechnet, `fl.model` nur `crop` gelöscht); Server `plans.py:505–560`, `663–735` (`_model_xy` verlangt `y <= height`)
- Kategorie: Zuverlässigkeit · P2 (Fehlfunktion mit Bedingung; nach Definition auch P1 vertretbar, betrifft aber nur die Beta-Funktion 3D und nie den Alarm) · **bestätigt** (Server) / Code (Panel)
- Nachweis (Python-Probe): Stockwerk mit Bild 1000×750 und `model.hide [[50,700]]` gültig; neues Bild 2000×1000 (Höhe 500) → `PlanError('invalid_plan')` an `floors[0].model.hide[0]`. Panel zeigt "Der Plan enthält einen ungültigen Eintrag." ohne Hinweis, woran es liegt.
- Auswirkung: Wer das Planbild eines Stockwerks mit 3D-Korrekturen gegen ein flacheres tauscht, kann den Plan nicht mehr speichern, bis er die Korrekturen unten im Bild einzeln entfernt oder den Tausch rückgängig macht. Ausserdem passen Korrekturen (Punkte auf dem alten Bild) inhaltlich nicht zum neuen.
- Empfehlung (Verhaltensänderung, mit dem Nutzer klären): A) beim Bildwechsel alle Korrekturen des Modells verwerfen (`hide`, `kinds`, `heights`, `walls`, `links` mit Punkt, `areas`, `ops`, `flips`, `cuts`, `scale`), `on`, `h`, `std`, `cam`, `thin` behalten; B) sie wie die Sensoren auf die neue Höhe umrechnen (nur sinnvoll bei gleichem Grundriss); C) mindestens klemmen. Empfehlung A mit Hinweis im Formular. Aufwand klein. Sofort: nein (Daten ändern sich).

### PPLAN-7 Höhe eines Stockwerks: Panel rundet anders als der Server
- Datei: `planedit.js:2074` (`clamp(Math.round((W * info.h) / info.w), 100, 4000)`), `plans.py:770` (`round(PLAN_WIDTH * h / w)`, Python rundet halbe Werte zur geraden Zahl, ohne Klemmen)
- Kategorie: Zuverlässigkeit · P3 · **bestätigt** (Rechnung)
- Nachweis: Bild 2400×1806 (so liefert `prepareImage` Bilder mit langer Seite 2400): Server 752, Panel 753. Liegt danach ein Sensor, eine Ecke oder ein Name auf der untersten Zeile (Umrechnen klemmt auf 753, Ziehen bis zum Rand ebenso), lehnt der Server das Speichern ab (`invalid_plan`/`invalid_room`). Für sehr flache Bilder (Höhe < 100) klemmt das Panel auf 100, der Server nicht.
- Empfehlung: im Panel wie der Server rechnen (halbe Werte zur geraden Zahl, ohne Klemmen) oder die Höhe aus der Antwort des Uploads übernehmen; nichts Gespeichertes ändert sich. Server ändern (`_js_round`) würde gespeicherte Höhen um 1 ändern: nicht empfohlen. Sofort umsetzbar (Panel): ja, Test mit 2400×1806 in `plan-e2e.mjs`.

### PPLAN-8 Startbild der 3D-Ansicht beim Wischen: synchrones PNG im ersten Moment der Geste
- Datei: `plan.js:491` (`_snap3d()` in `onPointerMove` beim Erkennen des Wischens), `659–669` (`toDataURL("image/png")`), auch `pickFloor` 932
- Kategorie: Performance · P2 · **bestätigt (gemessen im Nachbau), Auswirkung am Gerät Verdacht**
- Messung (`probe/p2.mjs`, Chromium headless mit Software-WebGL): `_snap3d` 25–76 ms (Desktop, Fläche 970×590: 66/34/76/39/43 ms; Handy 676×528: 37/38/75/28/25 ms), davon `toDataURL` 25–37 ms; Länge des Daten-URL 150–180 kB je Stockwerk. Das blockiert genau das Bild, in dem der Plan dem Finger zu folgen beginnt (2–4 verlorene Bilder bei 60 Hz). Auf einem iPhone mit DPR 3 ist die Fläche grösser; nicht gemessen.
- Empfehlung: statt `toDataURL` eine Kopie per `drawImage` in eine 2D-Zeichenfläche (oder `createImageBitmap(canvas)`) und diese Fläche im Wischbild zeigen; alternativ das Standbild nach jedem fertigen 3D-Bild im Leerlauf vorbereiten (`requestIdleCallback`). Verhalten gleich, Optik gleich. Aufwand mittel; Gesten-Regel aus LEARNINGS (kleine Schritte, `pl3dswipe-e2e.mjs`, echte Fingergesten).

### PPLAN-9 Caches ohne Grenze: `_geos`, `_imgEls`, `_snaps`
- Datei: `plan.js:165–167`, `1652–1683` (`_geos` je Bild|Höhe|dünn|Zuschnitt), `1855–1868` (`_imgEls` je blob-Adresse), `665` (`_snaps`)
- Kategorie: Performance (Speicher) · P3 · **bestätigt (Code), Grösse Verdacht**
- Befund: Keiner der drei Maps wird je geleert (grep: nur `set`/`get`). `_geos`: jedes Loslassen beim Zuschneiden im Editor oder im Fenster "3D-Modell bearbeiten" und jedes Umschalten "Auch dünne Linien" ergibt einen neuen Schlüssel, eine neue Erkennung (bis `WORKER_MS`) und ein weiteres Modell im Speicher. `_imgEls`: hält dekodierte Bilder fest, auch nachdem `gc()` die blob-Adresse freigegeben hat; nach jedem Neuladen eines Bildes (Wechsel der Anlage, Rückkehr nach `gc`) kommt ein Eintrag dazu (ein Planbild 2400×1800 ist dekodiert rund 17 MB). `_snaps`: je Stockwerk 150–180 kB, auch für gelöschte Stockwerke. Ebenso bleibt der Worker nach dem Schliessen bestehen.
- Empfehlung: `_geos` je Stockwerk nur den jüngsten Schlüssel behalten (plus den gespeicherten); `_imgEls` in `gc()` mitbereinigen (Einträge, deren Adresse freigegeben wurde); `_snaps` auf vorhandene Stockwerke beschränken. Verhaltensneutral, sofort umsetzbar mit Tests (Grösse der Maps nach Zuschneiden/Wechsel der Anlage). Aufwand klein.

### PPLAN-10 `renderStage` baut das Planbild bei jeder Bewegung neu auf
- Datei: `planedit.js:2317–2327` (`part.innerHTML = this._mainHtml(f)` bei jedem `_soon` während Ziehen, Pfeilen, Zuschneiden)
- Kategorie: Performance · P3 · **Verdacht** (am iPhone nicht prüfbar)
- Befund: `render()` (2291–2309) und die Übersicht (`keepImages`, 1.188.2) behalten das `<img>`, weil iOS ein neues Bild neu dekodiert und kurz leer zeigt. `renderStage` tut das nicht: bei jedem Bild einer Geste entsteht ein neues `<img class="ag-pl-img">`.
- Empfehlung: `this.plan.keepImages(part, () => { part.innerHTML = this._mainHtml(f); })`. Verhaltensneutral; Test: Identität des `<img>` vor und nach einem Ziehen gleich.

### PPLAN-11 Fenster einer Zone: Grenzen für Sensoren und Ausgeschlossene nicht geprüft
- Datei: `planedit.js:1582–1624` (`roomOk`), `3452–3459` (`rm-area-sensors` nimmt alle Sensoren des Bereichs)
- Kategorie: Zuverlässigkeit · P3 · **bestätigt (Code)**
- Befund: `_adopt`/`_adoptInto`/`room-readd` halten `limits.room_sensors` (100) ein, `roomOk` nicht; `out` (alles in der Form, nicht angekreuzt) ist ebenfalls unbegrenzt. Der Server (`_room`, `MAX_PLAN_ROOM_SENSORS`) lehnt dann den ganzen Plan mit "ungültiger Eintrag" ab. `payload().limits` liefert kein `room_sensors`; das Panel nimmt still 100.
- Empfehlung: Prüfung in `roomOk` mit verständlicher Meldung; `room_sensors` in `limits` aufnehmen. Selten (über 100 Sensoren in einer Form).

### PPLAN-12 Namensvergleich: Panel `toLowerCase`, Server `casefold`
- Datei: `planedit.js:1551, 1595, 1729, 1773, 2036`; `plans.py:362, 762`
- Kategorie: Zuverlässigkeit · P3 · **bestätigt (Code)**
- Befund: "Straße" und "STRASSE" sind im Panel verschieden, auf dem Server gleich (`name_taken` beim Speichern statt im Fenster). Bei Schweizer Schreibweise praktisch ohne Wirkung.
- Empfehlung: im Panel zusätzlich `ß`→`ss` (ungefähres casefold) oder belassen und als bekannt vermerken.

### PPLAN-13 Toter Code und veraltete Kommentare
- Kategorie: Altlast · P3 · **bestätigt** (grep über Panel und Tests, sofern nicht anders vermerkt). Alle verhaltensneutral, sofort umsetzbar.
  - `planedit.js:1298` `_normalise() {}` und Aufruf 1290: leere Methode.
  - `planedit.js:2868–2880` `PlanEditUi._css`: nie aufgerufen (`plan3dedit` nutzt `plan._css`).
  - `planedit.js:3333/3340` `const dlg` mit `void dlg` im Fall `fl-sug`.
  - `planedit.js:1453` `renderSoon?.()` (siehe PPLAN-2).
  - `plan.js:849/851` `const real = ""` und `${real}`: Rest von 1.135.x.
  - `plan.js:255` `el.style.cssText.split("/*v*/")[0]`: `cssText` enthält nie Kommentare (Probe p5: `"aspect-ratio: 1000 / 750; --plh: 750; --pl-mz: 1; width: 200%; left: -10%;"`), die Teilung ist wirkungslos; es funktioniert nur, weil spätere Angaben frühere überschreiben. Einfacher: die Werte von `viewStyle` einzeln mit `style.setProperty` setzen.
  - `plan.js:137–141` Zweig "left"/"right" in `labelSpot`: der Server rechnet diese Werte beim Einlesen (Ablage, Backup, Abbild) immer zu "manual" um, `save_plans` lehnt sie ab; das Panel bekommt sie nie mehr. **Verdacht** tot (der Test in `test_plans.py` nutzt fest eingetragene Werte, nicht den Code).
  - Veraltete Kommentare: `plan.js:1–2` ("Räume … orange", seit 1.135/1.136 Akzentfarbe; "Räume" heissen seit 1.119.0 Bereiche und Zonen); `plan.js:644–646` gehört zu `_swFrameH`, steht über `_snapOf`; `planedit.js:750–752` beschreibt `keepView`, steht über `_keepTarget`; `planedit.js:3162` "Mitte, oben, unten, links, rechts" (links/rechts gibt es seit 1.141.0 nicht); `planedit.js:2625–2626` "bis 'Fertig'" (seit 1.168.1 "Übernehmen"); `planedit.js:98` doppelter Kommentar `// …; // …`; `planedit.js:1` "Rechteck oder Vieleck" (heute "Freie Form").
  - Doppelte Konstanten statt Server-Grenzen: `planedit.js:3704,3707` Wandhöhe 200/400/250 fest (vorhanden als `p3.WALL_H_MIN/MAX/DEFAULT`), `MAX_BYTES`/`MAX_PIXELS` fest statt `limits.image_bytes`; derzeit gleich wie der Server.

### PPLAN-14 Kleinere Beobachtungen (Verdacht, P3)
- `planedit.js:796–797` `keepView` löscht die auf diesem Gerät gemerkte Ansicht sofort, auch wenn der Editor danach verworfen wird (der Standard des Plans wird dann nicht gespeichert, die eigene Ansicht ist trotzdem weg).
- `planedit.js:2251–2255` Änderungen am Entwurf während eines laufenden `save_plans` (der Entwurf ist nicht gesperrt) gelten danach als gespeichert (`this.base = snapOf(draft)`) und das Fenster schliesst ohne Rückfrage. Sehr kurzes Fenster.
- `planedit.js:104–120` `createImageBitmap`-Ergebnis wird nie mit `close()` freigegeben (Speicher erst beim GC).
- `planedit.js:1236–1295` `pointercancel` beim Ziehen eines Sensors, einer Ecke oder Form übernimmt den halben Zug (nur beim Zuschneiden wird zurückgestellt); uneinheitlich, aber sichtbar und rückgängig machbar.
- Rückgängig-Stapel: bis 100 vollständige JSON-Abbilder aller Stockwerke samt 3D-Korrekturen (je Liste bis 200 je Stockwerk); im Extremfall zweistellige MB, üblich klein. Nicht gemessen.

## 3. Geprüft und in Ordnung
- XSS: jeder Name (Stockwerk, Kurzname, Zone, Bereich, Sensor, Anzeigename, Regel, Bild-Dateiname) geht durch `esc()`, `txt()`, `iconTitle()`/`chapter()` (beide escapen); `_t()` mit Werten wird immer als Ganzes escaped. `style`-Attribute nur aus Zahlen (Koordinaten vom Server als ganze Zahlen geprüft), `--mc` nur aus `#rrggbb` (Regex), Klassen nur aus festen Listen (`ROOM_SIZES`, `FLOOR_ICONS`, Zustände). Selektoren mit `CSS.escape`. Blob- und data-Adressen escaped.
- Bilder nur über `hass.fetchWithAuth` als `blob:` (`plan.js _load`), Adresse vom Server (`/api/alarmageddon/plan_images/<id>`); Freigabe über `gc`/`setBlob` (bis auf PPLAN-5/-9). SVG nur über `<img>`, nie im DOM; PDF abgelehnt.
- Plan zeigt nur an: `plan.js` enthält keinen `callWS`/`callService`; `planedit.js` nur `save_plans` und den Upload.
- Entwurf/Revision: `base_rev` gesendet, `rev_conflict` → Hinweis mit "Neu laden" (Text nennt den Verlust), `onData` folgt bei unverändertem Entwurf, sonst Konflikt; Abbrechen, X und Escape fragen bei offenen Änderungen (`_dlgDirty`).
- Abgleich mit `validate_floors`: `inPoly` = `_in_poly`, `pruneOut` = Filter von `out`, Grenzen Stockwerke/Formen/Ecken/Sensoren/Namen/Kurznamen/Anzeigename, `tf`-Bereiche, `view` (Promille nach `_clampView` stets in `FLOOR_VIEW_RANGES`), Zuschnitt (`CROP_MIN`, ganzer Plan nie gespeichert, `fit_model_crop` = `_normCrop`), `PLACEABLE` = `PLAN_SENSOR_RE`, `MARK_LABELS`, `ROOM_LABELS`, `ROOM_SHAPES`, Wandhöhe (Ausnahmen PPLAN-6, -7, -11, -12).
- Gesten: Pointer-Capture in Ansicht (`host`) und Editor (`dlg`); Zwei-Finger-Zoom verwirft halbe Gesten; `holdsRender`/`_flushRender` und `_swWatch`/`_swUnwatch` werden bei Ende, Abbruch und veralteter Geste aufgeräumt; `_swSettle` begrenzt Schwung; Feder-rAF endet selbst.
- Timer/rAF beim Schliessen des Editors: `_raf`, Wiederholung des Steuerkreuzes gestoppt; `close`-Ereignis eines wieder geöffneten Fensters schaltet den neuen Editor nicht ab.
- Neuzeichnen: `_setHtml` vergleicht; Wischen/Pan ohne Neuzeichnen (`_swPaint`, `_setView`); `keepImages` in der Übersicht. WebGL: je Ansicht genau ein `Scene3D`, kein wiederholtes Anlegen.

## 4. Messungen
- `_snap3d` (PPLAN-8): Desktop 34–76 ms, Handy-Nachbau 25–75 ms je Aufruf; `toDataURL` 25–37 ms; 150–180 kB je Standbild (headless Chromium, SwiftShader).
- 3D-Schleife bei Rauchalarm (PPLAN-4): 51 Bilder/s in der Übersicht, ~60 Bilder/s weiter im Reiter Konfiguration (121 in 2 s); mit Patch 0.
- Gegenprobe der Patches PPLAN-1, -2, -3, -4, -5 in der Kopie: alle Probes grün (Ausgaben oben). Zusätzlich `plan`-Suite (de/Desktop) in der gepatchten Kopie gestartet; Ergebnis im Abschnitt "Nachtrag".

## Nachtrag
- Der Lauf der Suite(n) `plan` in der gepatchten Kopie (`ONLY="de/Desktop" node run.mjs plan`) brach nach der Zeitgrenze von 600 s ab (der Filter `plan` wählt vermutlich alle `plan*`-Suiten); er liefert kein Ergebnis. Um Rechenzeit zu schonen, nicht wiederholt. Die Patches sind nur mit den Proben p1, p3, p4, p6 (und p1 Teil B für PPLAN-5) geprüft; vor dem Übernehmen die Suiten `plan-e2e`, `planlayout-e2e`, `planout-e2e`, `pl3dswipe-e2e` laufen lassen.
