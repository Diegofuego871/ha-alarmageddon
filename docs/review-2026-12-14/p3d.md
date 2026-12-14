# Review Bereich p3d (3D-Modell, Raumerkennung, Ausrichten, Worker) – Stand main ea9bdb5

## 1. Gelesen
| Datei | Zeilen | vollständig |
|---|---|---|
| panel/plan3d.js | 1525 | ja |
| panel/plan3dedit.js | 1982 | ja |
| panel/planrooms.js | 935 | ja |
| panel/planalign.js | 432 | ja |
| panel/plan3dworker.js | 17 | ja |
Zusätzlich gezielt (nicht vollständig, nur die Aufrufer): plan.js 380–545, 640–680, 1500–1700, 1800–1960 (geo, Worker, Scene3D, Orbit, Kontext); planedit.js 2545–2565, 2795–2880 (_mount3d, _m3scene, _cam3dTarget); plans.py 480–760 (_floor_model und alle _model_*); const.py (MAX_PLAN_*); common.js iconTitle; tests/panel/roomplans.mjs; tests/panel/suites/plan3d-e2e.mjs 447–700.

Probetests (alle in der Kopie `$D/repo`, Port 8977): `tests/panel/p3d_measure.mjs`, `p3d_perf.mjs`, `dbg_thr.mjs`, `dbg_thr2.mjs`, `p3d_kindauto.mjs`, `suites/p3dprobe-e2e.mjs`, `suites/p3dprobe2-e2e.mjs`.

## 2. Befunde

### P3D-1 Verlorener WebGL-Kontext: 3D-Ansicht bleibt leer, kein Rückfall auf 2D
- plan3d.js:1284 (`webglcontextlost` setzt nur `ok = false`, kein `webglcontextrestored`), plan.js:1516 (`can3d` prüft nur `webglOk()`), plan.js:1842 (`if (!this.scene.ok) return;`)
- Kategorie: Zuverlässigkeit (Anzeige), Kompatibilität · Priorität: **P2** · Status: **bestätigt**
- Befund: Nach einem Kontextverlust (Grafiktreiber, iOS/Android im Hintergrund oder unter Speicherdruck, zu viele Kontexte) bleibt `scene.ok` für immer `false`. `mode()` liefert weiter "3d", `shown3d()` true; `mount3d` hängt die Zeichenfläche gar nicht mehr ein. Ergebnis: leerer 3D-Rahmen (keine Wände, kein Boden) bis zum Neuladen der Seite. `preventDefault()` im Handler kündigt eine Wiederherstellung an, die nie kommt. Gleich in der Vorschau des Plan-Editors (`_m3scene`) und im Fenster (`plan3dedit.scene`). Der Kopfkommentar von plan3d.js sagt dagegen: "ein Fehler darin lässt die 2D-Ansicht stehen".
- Nachweis (Playwright, Nachbau `&plan=sample&plan3d=1`, `WEBGL_lose_context.loseContext()` dann `restoreContext()`, danach `_renderList()`):
  `vorher {"ok":true,"mode":"3d"}` → `nach Verlust und Wiederherstellung {"ok":false,"lost":false,"mode":"3d","shown3d":true,"stage3d":true,"canvas":false,"flat":false}`, deckende Pixel in der Mitte 0.
- Auswirkung: Am Handy (Companion App) nach Rückkehr aus dem Hintergrund oder unter Speicherdruck möglich: der Plan zeigt im 3D-Stockwerk nichts mehr, nur die Sensor-Marken; Alarm unberührt (nur Anzeige).
- Empfehlung: A) `webglcontextrestored` behandeln: Programme, Puffer und Textur neu anlegen, `sig`/`texSig` leeren, `ok = true`, neu zeichnen (vollständig, mittel). B) mindestens: `can3d()` zusätzlich `!this.scene || this.scene.ok` prüfen → Rückfall auf 2D (klein). Empfohlen A+B. Test: Suite plan3d-e2e mit `WEBGL_lose_context`.
- Verhalten/Optik ändert sich: ja (statt leerem Rahmen 2D bzw. wieder 3D). Sofort umsetzbar: nein (sichtbar).

### P3D-2 3D-Vorschau im Fenster folgt dem Ziehen einer Wand nicht
- plan3dedit.js:1632 (`sc.setModel(list, …, json([f.image, f.h, f.tf || null, this.draft, sel]), box)`), Aufrufe in `_move` 994, 1002, 1019
- Kategorie: Zuverlässigkeit (Bedienung), Performance · **P3** · **bestätigt**
- Befund: Beim Verschieben, Verlängern und beim Ziehen der Dicke einer gezeichneten Wand steht der Stand in `this.live`; `model()` rechnet damit, die Signatur von `setModel` enthält aber `this.draft` (unverändert) → `setModel` kehrt sofort zurück, die Geometrie der Vorschau bleibt alt bis zum Loslassen. Dennoch werden je Bewegung `applyFixes`, `boxes`, zwei `JSON.stringify` und ein ganzes Bild gerechnet (verschwendet).
- Nachweis (Playwright): Wand `[[100,100,400,100,8]]`, dann `live` mit y=300, `_drawMap(); _drawPrev(true)`: `{"sameSig":true,"sameGeometry":true,"modelY":300}`.
- Empfehlung: in der Signatur `this.live || this.draft` verwenden (eine Zeile). Der Boden (Schatten) bleibt absichtlich beim Entwurf (Kommentar 1635). Test: Suite prüft `scene.sig`/Quader während `live`.
- Verhalten/Optik: ja, die Vorschau läuft beim Ziehen mit (offensichtlich beabsichtigt, da `_drawPrev(true)` dort aufgerufen wird). Sofort umsetzbar: nein (sichtbar) – Rückfrage, ob gewünscht.

### P3D-3 Doppeltes Neuzeichnen nach dem Loslassen einer Wand
- plan3dedit.js:1064 `return this._edit((m) => { m.walls = live.walls; }) ?? this.render();`, `_edit` 137–146 gibt nie etwas zurück
- Kategorie: Altlast/Performance · **P3** · **bestätigt**
- Nachweis (Playwright, `render` gezählt): `render-Aufrufe beim Loslassen: 2`.
- Patch (sofort umsetzbar: ja, kein sichtbarer Unterschied):
  alt: `      return this._edit((m) => { m.walls = live.walls; }) ?? this.render();`
  neu: `      const before = this.undo.length;\n      this._edit((m) => { m.walls = live.walls; });\n      if (this.undo.length === before) this.render();\n      return;`
  (Wenn unverändert, zeichnet `_edit` nicht; dann einmal `render`, sonst nur das von `_edit`.) Bei voller Undo-Liste (100) bleibt die Länge gleich → dann doppelt wie heute; sauberer: `_edit` gibt `true` zurück, wenn es geändert hat, und hier `if (!this._edit(...)) this.render();`. Test: Zähler wie im Probetest, erwartet 1.

### P3D-4 "Erkannte Art" für mehrere Öffnungen rechnet mit allen Öffnungen statt nur den erkannten
- plan3dedit.js:1868 `setKind(kinds, M.openings[i], M.openings[i].auto, M.openings)`; sonst überall `found` (1555, 1840, 1850)
- Kategorie: Zuverlässigkeit (Korrektur) · **P3** · **bestätigt** (Rand)
- Befund: `applyFixes` ordnet `kinds`-Punkte nur den erkannten Öffnungen zu (367). Liegt eine von Hand gesetzte Öffnung über dem Punkt, sieht `setKind` mit allen Öffnungen den Punkt bei ihr und entfernt ihn nicht → die erkannte Öffnung behält die geänderte Art, obwohl "Erkannte Art" gedrückt wurde.
- Nachweis (Node, `p3d_kindauto.mjs`): `kind-auto (alle Oeffnungen): [[130,100,"window"]] -> Art window`; mit nur erkannten: `[] -> Art door`.
- Patch (sofort umsetzbar: ja; ändert nur den Fehlerfall):
  alt: `for (const i of (s.openings || []).filter((j) => M.openings[j])) kinds = this.p3.setKind(kinds, M.openings[i], M.openings[i].auto, M.openings);`
  neu: `const found = M.openings.filter((o) => !Number.isInteger(o.manual));\n          for (const i of (s.openings || []).filter((j) => M.openings[j] && !Number.isInteger(M.openings[j].manual))) kinds = this.p3.setKind(kinds, M.openings[i], M.openings[i].auto, found);`
  Test: Kern-Teil der Suite plan3d-e2e mit dem Fall aus dem Probetest.

### P3D-5 Grenze von 200 je Liste im Fenster nicht überall geprüft
- plan3dedit.js:1840 (Art einer einzelnen erkannten Öffnung), 1448 (Verknüpfung von Hand) – Server plans.py:705 `limit_reached`
- Kategorie: Zuverlässigkeit · **P3** · **bestätigt** (Code), praktisch selten
- Befund: Alle anderen Stellen prüfen `LIMIT` vor dem Ändern (hide, ops, walls, cuts, areas, flips, Mehrfachwahl der Art). Bei 200 `kinds` fügt der Reiter "Art" für eine einzelne Öffnung einen 201. Punkt hinzu; bei `links` fehlt jede Prüfung (MAX_PLAN_MARKS = 400 je Plan, also > 200 je Stockwerk möglich). Der Server lehnt dann das **ganze** Speichern des Plans ab.
- Empfehlung: dieselbe Prüfung wie in 1852 (`> LIMIT` nach dem Rechnen, Meldung `p3Limit`). Sofort umsetzbar: ja (nur Fehlerfall, Meldung statt späterer Ablehnung) – leichte sichtbare Änderung im Fehlerfall, darum eher mit Nutzer abstimmen.

### P3D-6 Kartengesten im Fenster ohne Drosselung, bis zu dreimal `applyFixes` je Bewegung
- plan3dedit.js `_move` (957ff.): `_drawMap` → `model()` (614) und `_drawPlace` → `model()` (1180), dazu `_drawPrev` → `model()` (1619); kein `requestAnimationFrame` (anders als `Orbit._push`)
- Kategorie: Performance · **P3** · **bestätigt (gemessen im Grenzfall)**
- Messung (Node 22, Desktop, `p3d_perf.mjs`): künstlicher Plan mit 601 Wandstücken, je Liste 200 Korrekturen: `applyFixes 14.3 ms je Aufruf` → rund 45 ms je pointermove; am Handy ein Mehrfaches. Mit üblichen Plänen (Testpläne 11–139 Stücke, wenige Korrekturen) unter 1 ms – kein Problem im Alltag.
- Empfehlung: `model()` einmal je Bild cachen (Schlüssel: `live||draft`-Objekt + geo) und `_drawMap` je Bild bündeln. Sofort umsetzbar: ja (verhaltensneutral), aber mit Suite plan3d-e2e absichern.
- Ebenfalls gemessen: `toggleHide` eines Zugs mit 597 Stücken bei 200 Punkten 110 ms, `hideMany(..., false)` über alle 73 ms (pro Tipp, akzeptabel). Ursache: `hitsPiece` ruft `ownerOf` je Gruppenmitglied neu auf (plan3d.js 541–551, 613–617); `ownerOf` je Punkt einmal vorab rechnen wäre linear.

### P3D-7 Zwischenspeicher `_geos` wächst unbegrenzt, jede Zuschnitt-Änderung liest das Planbild neu
- plan.js:1655–1683 (`_geoKey` enthält den Zuschnitt; Einträge werden nie gelöscht; `grayOf` je neuem Schlüssel)
- Kategorie: Performance/Speicher · **P3** · **Verdacht** (nicht gemessen am Handy)
- Befund: Jede Änderung des Zuschnitts im Fenster (`_cropEnd`) und jedes "Auch dünne Linien" erzeugt einen neuen Schlüssel: Bild neu dekodieren, Zeichenfläche bis 9 Mio. Bildpunkte, `getImageData` (~36 MB vorübergehend), neue Erkennung; das alte Modell bleibt im Speicher. Ein `error`-Eintrag bleibt ebenfalls bis zum Neuladen (kein neuer Versuch). Auf iOS sind Zeichenflächen-Speicher begrenzt; `grayOf` gibt seine Zeichenfläche nicht frei (`canvas.width = 0`).
- Empfehlung: Graubild je Bild (ohne Zuschnitt) einmal behalten, `cropGray` auf eine Kopie; `_geos` auf wenige Einträge begrenzen; in `grayOf` die Zeichenfläche nach `getImageData` auf 0 setzen. Sofort umsetzbar: der letzte Teil ja.

### P3D-8 Schwelle der Erkennung: Stichprobe mit festem Schritt trifft immer dieselben Spalten
- planrooms.js:50–68 `threshold` (Schritt `floor(n/400000)`), ebenso planalign.js:31–48 `contrastOf`
- Kategorie: Zuverlässigkeit (Erkennung) · **P3** · **Verdacht** (Fehler nur ausserhalb der Bildgrenze nachgewiesen)
- Befund: Ist die Bildbreite ein Vielfaches des Schritts (z. B. 2000 px breit, Schritt 8; 4000 px, Schritt 32), liegen alle Stichproben in denselben Spalten; dünne senkrechte Linien fehlen in der Statistik. Die Schwelle verlangt mindestens 0,5 % dunkle Punkte.
- Nachweis (`dbg_thr.mjs`): `lineDrawing` 4000×3200: dunkel tatsächlich 0,81 %, in der Stichprobe 0,43 % → `wallGrid` = null, kein Modell, keine Räume. Für alle Testpläne ≤ 9 Mio. Bildpunkte (Grenze von `grayOf`) trat kein Ausfall auf (`dbg_thr2.mjs`), die Abweichung (0,90 % ↔ 0,56 % u. ä.) ist aber da.
- Empfehlung: Stichprobe mit einem Schritt, der kein Teiler der Breite ist (oder versetzt je Zeile), oder voller Durchlauf (9 Mio. Werte sind billig). Ändert in Grenzfällen das Ergebnis der Erkennung → nicht sofort; mit Fall in roomplans.mjs absichern.

### P3D-9 Doppelt maskierte Namen in "Verknüpft mit"
- plan3dedit.js:344/347: `who = … esc(name)`, danach `t("p3LinkedWith", { names: who.join(", ") })` mit `t = (k,v) => esc(this._t(k,v))`
- Kategorie: Wartbarkeit/Anzeige · **P3** · **bestätigt** (Code); keine XSS-Lücke (eher zu viel maskiert)
- Auswirkung: ein Anzeigename mit `&`, `<`, `"` erscheint als `&amp;` usw.
- Patch (sofort: nein, sichtbar – aber nur die Korrektur eines Anzeigefehlers): `.map(([e]) => this.host._name?.(e) || e)` ohne `esc`; das äussere `t()` maskiert.

### P3D-10 Toter Code und verrutschte Kommentare
- **bestätigt**, P3, Altlast, sofort umsetzbar (ohne Verhaltensänderung):
  - plan3d.js:558 `export const isHidden` – nirgends genutzt (Panel, Worker, Tests, Doku geprüft). plan3d.js:537 `hiddenByArea` – nur in der Suite (plan3d-e2e.mjs:124) genutzt.
  - plan3d.js:763 `stats().fixed` und `.raised` – von keinem Aufrufer gelesen (plan3dedit.js:369, planedit.js:2779 nutzen nur walls/doors/windows/passes/hidden/drawn).
  - plan3dedit.js:274/362 `const f = this.floor(); … void f;` und 1179/1227 Parameter `acc` mit `void acc;` – unbenutzt, nur zum Ruhigstellen eines Linters.
  - planrooms.js:40–41: Kommentare an falscher Stelle: hinter `DOOR_MIN` steht der Kommentar zu `DOOR_EMPTY`, hinter `SMALL` die Kommentare zu `RUN_THIN` und `PEAK_SHARE`; `DOOR_EMPTY`, `RUN_THIN`, `PEAK_SHARE` selbst stehen ohne Erklärung (Zeilen 37, 39, 32).
  - `M3.CELL` (plan3d.js:28) muss gleich `ROOMS.CELL` sein (nur per Kommentar gesichert); `detectModel` könnte die Zellgrösse aus dem Raster nehmen.
  - `hatch`-Muster wird bei jedem `_drawMap` neu als Zeichenfläche gebaut (plan3dedit.js:624–636); einmal je Akzentfarbe genügt.

### P3D-11 Shader ohne Prüfung von Übersetzen/Verknüpfen; Test-Kontext von `webglOk` bleibt offen
- plan3d.js:1265–1275, 1236–1245
- Kategorie: Robustheit · **P3** · **Verdacht**
- Befund: `COMPILE_STATUS`/`LINK_STATUS` werden nie gelesen; scheitert ein Programm auf einem Gerät, bleibt `ok = true` und die Fläche leer (gleiche Folge wie P3D-1). `webglOk` legt einen eigenen Kontext an, der bis zur Speicherbereinigung zählt (mit drei `Scene3D` vier Kontexte, unter der Grenze von 16; unkritisch).
- Empfehlung: bei fehlgeschlagenem Link `ok = false` (greift dann mit P3D-1 B); Probe-Kontext mit `WEBGL_lose_context.loseContext()` freigeben.

### P3D-12 `Orbit` ohne Schutz gegen ein verlorenes Loslassen
- plan3d.js:1023–1047 (`down`); Vergleich plan3dedit.js:862–865 (`isPrimary` leert die Liste)
- Kategorie: Robustheit Gesten · **P3** · **Verdacht**
- Befund: Kommt ein `pointerup` nie an (Zeichenfläche während der Geste aus dem DOM genommen, Festhalten verloren; die Vorschauen hören nur am Element), bleibt die Kennung in `ptr`; der nächste Finger gilt als zweiter → "pinch": ein Finger zoomt/verdreht. Die Übersicht ist durch Zuhörer am Fenster geschützt, die Vorschauen (planedit `prev`, plan3dedit `scene.canvas`) nicht.
- Empfehlung: in `down` bei `e.isPrimary` `ptr` leeren (wie in plan3dedit). Sofort umsetzbar: ja (nur Fehlerfall), Kern-Test in Teil 1c.

### P3D-13 Farben aus `getComputedStyle` nur als `rgb()` lesbar
- plan3d.js:1247–1250 `rgb()`
- Kategorie: Kompatibilität · **P3** · **Verdacht** (nicht geprüft)
- Befund: Akzent `ha` übernimmt die Farbe des HA-Themes; ist sie in `oklch()`/`color()` angegeben, liefert Chrome den Wert in dieser Form, `rgb()` deutet die Zahlen falsch (Glas/Auswahl fast schwarz). Empfehlung: Farbe über eine 1×1-Zeichenfläche normalisieren.

## 3. Geprüft und in Ordnung
- Abgleich Panel ↔ Server (`plans._floor_model`): alle Listen (hide, kinds inkl. "none", heights, walls, links inkl. `lock.`, areas, ops, flips, cuts), Grenzen MODEL_WALL_H/PIECE_H/WALL_T/OP_MIN/SCALE_*/CROP_MIN/CAM_RANGES/CAM_PAN; Panel erzeugt nur ganze Zahlen im Plan (`center`, `areaBox`, `_snap`, `_opRect`, `_thickWall`, `_cropDrag`, `_cam3dTarget` rundet die Kamera); Massstab rechnet beidseits gleich; Mittelpunkte bleiben auch bei ungerader Höhe ≤ H; Wand ohne Länge wird im Panel verhindert.
- XSS: jeder Text in plan3dedit über `esc`/`t`/`iconTitle` (maskiert); `style` nur mit Zahlen (`f.h`, `_vpH`) und Farben aus `MAP_COL`; `data-q` nur aus festen Codes; Kartentexte nur auf Canvas.
- Worker: Fehlertext nie angezeigt oder zurückgegeben (nur `failed: true`), Zeitgrenze 20 s mit `terminate` und Rückfall im Hauptthread, `onerror`/`onmessageerror` behandelt, Timer bei jeder Antwort gelöscht, Kopie des Graubilds als übertragbarer Puffer, dynamische Importe mit Cache-Buster. Der Worker bleibt bis zum Entladen bestehen (einer je PlanUi, unkritisch).
- WebGL: Puffer/Programme/Textur einmal je `Scene3D`, drei langlebige Instanzen (Übersicht, Editor-Vorschau, Fenster), keine Lecks beim Neuzeichnen; Zeichnen nur bei Bedarf (`busy`, Schwung endet unter `STOP`); NPOT-Textur mit CLAMP_TO_EDGE/LINEAR zulässig; Textur ≤ 2048×4096.
- Abbruchbedingungen: `outline` (guard), `simplify` (tol < 50), `grown` (Schrittgrenze je Kante), `mergeParts`, `components`, `basins`, `camera` (4 Durchläufe), `_fitHeight` (keine Schleife), `opened` (nie null-Zugriff), `distances` (BIG).
- Gesten im Fenster: Festhalten des Zeigers, `pointercancel`, Halte-Timer wird bei Loslassen gelöscht und prüft beim Feuern `this._g === g`, `isPrimary` gegen verlorene Finger, Rad mit `passive:false`.
- Konstanten: alle Schlüssel von ROOMS, M3, ALIGN, ORBIT werden genutzt; alle Textschlüssel aus plan3dedit.js existieren in strings.js zweimal (EN/DE).
- Erkennungszeiten (siehe 4) unkritisch.

## 4. Messungen (Node 22, dieses Gerät)
| Plan | Bild | wallGrid | detectModel | detectRooms | Stücke |
|---|---|---|---|---|---|
| userLike … garden (nat 2) | 2000×1600 | 18–158 ms | 4–42 ms | 149–372 ms | 11–139 |
| dieselben (nat 4) | 4000×3200 | 40–87 ms | 6–31 ms | 127–279 ms | gleich, lineDrawing: kein Modell (P3D-8) |
| künstlich, viele schräge Wände | 2000×1600 | 266 ms | 88 ms | – | 601 |
`chains` ≤ 15 ms (601 Stücke); `applyFixes` mit 200 Korrekturen je Liste 14,3 ms; `boxes` < 0,1 ms; `JSON.stringify(Entwurf)` 0,06 ms; `floorCanvas` (Beispielplan, 70 Quader, 2048×1600) 8,9 ms im Headless-Chromium.
