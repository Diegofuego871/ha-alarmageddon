> **Historisch, abgeschlossen** (verschoben nach `docs/archive/` im Review 2026-12-14, DOCS-16): eine Übergabe von damals, **nicht als Auftrag
> lesen**. Es gelten `CLAUDE.md`, `docs/rules/` und `docs/HANDOVER.md`.

# Übergabe 1.112.0 (2026-12-01): Plan der Übersicht (Stockwerke, Sensoren, Räume, Steuerkreuz)

Auftrag des Nutzers an die externe Prüfstelle (2026-12-01, 12:27): "Kannst du das umsetzen und mir das ZIP übergeben mit allen Infos für den
anderen Agenten? Inkl. neuem README und Release Notes". Grundlage ist das Konzept `docs/KONZEPT-PLAN.md` (Mockups `docs/mockups/grundriss-v1/`).
Basis dieser Übergabe ist `main` auf **`423a427` (1.111.0)**. Es wurde nichts committet und nichts gepusht. Zuerst lesen, dann `docs/HANDOVER.md`
(Abschnitt 1.112.0) und `CLAUDE.md` (Regel "Plan der Übersicht").

## 0. Inhalt der Übergabe und Anwenden

Das ZIP `alarmageddon-1.112.0.zip` enthält dieses Protokoll, `RELEASE-NOTES-1.112.0.md` (Englisch und Deutsch), den Patch `1.112.0.patch`, den Ordner
`vorschau/` (Bilder der fertigen Oberfläche) und unter `files/` jede gegenüber 1.111.0 geänderte oder neue Datei vollständig (Pfade wie im Repository).

- `main` steht auf `423a427`: `git apply --index --binary 1.112.0.patch` (enthält die neuen PNG-Bilder), oder `files/` über das Repository kopieren.
- Steht `main` weiter: der Patch ist nur gegen `423a427` geprüft; sonst `files/` zusammenführen. Betroffen sind unter anderem `strings.js`, `styles.js`,
  `list.js`, `alarmageddon-panel.js`, `websocket_api.py`, `const.py` (`PANEL_VERSION`!), `manifest.json`, beide CHANGELOG-Dateien und `docs/HANDOVER.md`.
- `PANEL_VERSION` steht auf **379**, `manifest.json` auf **1.112.0**. Wer die Datei zusammenführt, nimmt den höheren Wert von `PANEL_VERSION` plus eins.

Danach die Prüfungen aus `CLAUDE.md`, Commit, Push, Tag und Titel `v1.112.0` (Tags legt der Nutzer an).

## 1. Was umgesetzt ist

| Punkt | Umsetzung |
| --- | --- |
| Dritte Ansicht "Plan" neben Liste und Karten | `layout: "plan"` in `list.js` (`sanitizeView`); Schalter `Liste | Karten | Plan` am Computer in der Zeile, auf dem Handy in einer eigenen Zeile; `PlanUi` in `plan.js` |
| Plan je Stockwerk mit Bild | Stockwerke mit Name (40), Kurzname (4), freiwilligem Bild und Höhe `h`; ohne Bild Raster; Ablage `plans.py` (Store plus Dateien in `alarmageddon_plans/`) |
| Edit-Modus, Stockwerke hinzufügen | `PlanEditUi` in `planedit.js`, grosses Fenster `#ag-planedit`; Stockwerke hinzufügen, benennen, ordnen, löschen, Bild hochladen |
| Sensoren platzieren | Ablage rechts (Suche, "Nicht platziert"/"Alle"), antippen oder ziehen, Steuerkreuz, entfernen; ein Sensor steht nur an einer Stelle |
| Bereich ("Raum") zeichnen, Steuerkreuz | Rechteck (ziehen oder zwei Ecken antippen) und Vieleck (3 bis 64 Ecken); **Steuerkreuz** = Bildschirm-Pfeiltasten (Schritt 1/5/20, Raster, Pfeiltasten der Tastatur) für Punkt, Ecke, Sensor und ganzen Raum |
| Raum wird orange | Bewegung, offenes Fenster oder offene Tür, auch während der Eingangsverzögerung des Auslösers; **rot** beim Alarm des Auslösers und bei Gefahrensensoren (Rauch, Gas, CO, Hitze, Wasser, Glasbruch, Sabotage); **grau gestrichelt** bei Ausfall (nie orange); Nachleuchten der Bewegung (aus, 30 s, 1 min, 5 min, Standard 1 min) |
| Ansichtsmodus | Stockwerkleiste mit Zählern, Karten "Jetzt aktiv" und "Raum", Legende; Stockwerk bei Alarm oder grösster Aktivität; Filter der Übersicht blenden Symbole nur ab; Optionen im Fenster "Ansicht" (Namen, Räume einfärben, dunkles Design, Nachleuchten) |
| Speichern, Konflikte | Entwurf mit Rückgängig/Wiederholen, "Speichern"/"Schliessen" mit Rückfrage; Revision `rev`/`base_rev` (`rev_conflict`): Hinweis in der Fusszeile, "Neu laden" |
| Server, Backup, Zurücksetzen, Diagnose | WS `save_plans`; Plan samt Bildern im Backup (ersetzt beim Zurückholen, Vorschau zeigt Zahlen); "Gemeinsame Daten zurücksetzen" entfernt ihn; Diagnose nur Zahlen |
| Bilder sicher | nur Administratoren und angemeldet; Format aus den ersten Bytes; der Server dekodiert nie ein Bild; SVG/PDF abgelehnt; Antwort mit `Content-Security-Policy`, `nosniff`, `no-store`; Browser wandelt vor dem Hochladen um (`prepareImage`) |
| README, Handbuch, CHANGELOG, Release Notes | `README*.md` (Kapitel "Floor plan"/"Plan" mit Bild), `docs/MANUAL*.md` (Kapitel "Floor plan"/"Plan", Backup-Texte, Sicherheitstabelle), `CHANGELOG*.md` (1.112.0), `RELEASE-NOTES-1.112.0.md`, neue Bilder `docs/img/plan*.png` |

**Nicht gebaut (Entscheide des Nutzers, im Konzept):** Anzeige für Nicht-Administratoren (zum Beispiel Dashboard-Karte), Messwert-Sensoren (Temperatur,
Luftfeuchtigkeit) auf dem Plan, PDF-Import, die Anzeige "Überwachung des Modus zeigen" (gestrichelter Rand), Zoom und Lupe.

## 2. Entscheide, die die Prüfstelle getroffen hat (der Nutzer hat sie nicht einzeln bestätigt)

1. **Steuerkreuz = Bildschirm-Pfeiltasten** zum Feinjustieren (Annahme aus dem Wort "Steuerkreuz"; nicht bestätigt). Ändert sich das, betrifft es nur
   `planedit.js` (`_padHtml`, `nudge`) und die Texte `plPad*`.
2. **"Raum"** statt "Bereich" (Bereich ist der Bereich von Home Assistant); nur Texte.
3. **Stockwerkleiste oben** (Variante A des Mockups), Etagenwähler als Schiene links nicht gebaut.
4. Sensoren eines Raums: **gespeicherte Liste**, beim Zeichnen nach Lage vorgeschlagen.
5. Gefahrensensoren färben **rot**, auch ohne Alarm.
6. Plan **im Backup**, ersetzt beim Zurückholen den vorhandenen Plan, nur mit dem Schalter der gemeinsamen Einstellungen; ein Backup ohne Plan lässt ihn.
7. Handy: Schalter in eigener Zeile.
8. **Abweichung vom Mockup:** der Bearbeitungsmodus ist auch am Computer ein grosses Fenster, nicht die Liste, die sich an Ort und Stelle ersetzt;
   die Fusszeile zählt die Änderungen, es gibt keinen orangen Punkt (der Entwurf lebt nur im Fenster).
9. **Abweichung von der Vorgabe der Übersicht:** bei einem hohen Fenster (ab 760 px) bleiben in der Liste die Karten der Anlagen fest stehen (Vorgabe des Nutzers, 1.10.0); im Plan nicht
   (`_stickySync`), weil dem Plan sonst nur rund 300 px blieben. Kopfzeile, Reiter und Werkzeugleiste bleiben fest. Wenn der Nutzer die Karten auch im Plan fest haben will: die Ausnahme
   `this.list.view.layout !== "plan"` in `alarmageddon-panel.js` entfernen und den Test in `plan-e2e.mjs` anpassen.

## 3. Dateien (gegenüber 1.111.0)

- **Neu:** `custom_components/alarmageddon/plans.py`, `panel/plan.js`, `panel/planedit.js`, `tests/test_plans.py`, `tests/panel/suites/plan-e2e.mjs`,
  `docs/KONZEPT-PLAN.md`, `docs/mockups/grundriss-v1/`, `docs/img/plan-{de,en}.png`, `plan-edit-{de,en}.png`, `plan-mobile-{de,en}.png`,
  `docs/archive/UEBERGABE-1.112.0.md`.
- **Geändert (Server):** `const.py` (Konstanten, `PANEL_VERSION` 379), `websocket_api.py`, `backup.py`, `diagnostics.py`, `panel.py`, `manifest.json`.
- **Geändert (Panel):** `panel.html` (`MODULES`), `alarmageddon-panel.js`, `list.js`, `common.js`, `system.js`, `strings.js`, `styles.js`.
- **Geändert (Tests und Werkzeuge):** `tests/test_security.py` (`COMMANDS`), `tests/panel/sim/ha-sim.html` (Plan im Nachbau, `?plan=sample`),
  `tests/panel/readme-shots.mjs` (Bilder des Plans), `scripts/mutation_check.py` (40 Zeilen "Plan: …").
- **Geändert (Doku):** `README.md`, `README.de.md`, `docs/MANUAL.md`, `docs/MANUAL.de.md`, `CHANGELOG.md`, `CHANGELOG.de.md`, `CLAUDE.md`, `docs/DESIGN.md`,
  `docs/HANDOVER.md`.

## 4. Prüfungen (Stand dieser Übergabe)

Alle Zahlen vom 2026-12-01, auf dem Stand dieser Übergabe, in `/home/claude/work/alarm-main` (Basis `423a427` plus die Änderungen dieser Übergabe).

| Prüfung | Ergebnis |
| --- | --- |
| `pytest` (Python 3.13, Home Assistant 2026.2.3) | **2171 bestanden, 6 übersprungen**, kein Fehler (4:57 min); darin `tests/test_plans.py` mit 119 Tests (Format, Grenzen, Bildkopf, Hochladen und Abrufen, Speichern, Konflikte, Backup, Zurücksetzen, Diagnose) und `tests/test_security.py` (`save_plans` in `COMMANDS`) |
| `pytest` (Python 3.14.6, Home Assistant 2026.10.4, zweite Umgebung) | **2171 bestanden, 6 übersprungen**, kein Fehler (3:46 min) |
| Playwright, alle **106 Suiten** (`node run.mjs` in `tests/panel`, Nachbau auf Port 8960, Chromium, Computer und Handy, Deutsch und Englisch) | **alle bestanden, 0 Fehler**; letzter vollständiger Lauf 11 604 Prüfungen. Danach kamen noch zwei Prüfungen in `plan-e2e.mjs` (Handy: drei Stockwerke in einer Zeile) und eine CSS-Regel für das Handy dazu; `plan` (jetzt 338 Prüfungen), `layout` und `toolbtn` liefen danach erneut grün |
| Mutationsprobe (`python scripts/mutation_check.py`) | **626 von 626 erkannt**, darunter 40 neue Zeilen "Plan: …" (Rechte, Bildkopf, Grenzen, Format, Konflikt, Backup, Diagnose); die Dateien waren danach unverändert (Prüfsummen) |
| `pyflakes` (Code, Tests, Werkzeuge), `node --check` (alle Panel-Dateien und Suiten) | ohne Meldung |
| Bilder der README (`readme-shots.mjs`) | neu: `plan-{de,en}.png`, `plan-edit-{de,en}.png`, `plan-mobile-{de,en}.png`, mit `scripts/optimize_images.py` verkleinert (Abweichung je Bild geprüft); die übrigen Bilder sind unverändert |
| Vorschaubilder dieser Übergabe | Ordner `vorschau/` (10 Bilder, alle angesehen) |

**Beim Prüfen gefundene und behobene Fehler** (alle mit Test abgesichert):

- Ein Rechteck endete beim Zeichnen bei 1000/750, weil der Editor die Fläche beim Neuzeichnen ersetzt und die Geste noch das alte Element abfragte (`_at(ev)` fragt jetzt immer die aktuelle Fläche).
- Im Plan blieben bei einem hohen Fenster (ab 760 px) die Karten der Anlagen fest stehen und liessen dem Plan nur rund 300 px; `_stickySync` lässt sie im Plan jetzt weg (die Liste bleibt unverändert).
- Zahlen ohne Einzahl ("1 Sensoren", "1 Räume") im Editor; jetzt "1 Sensor · 1 Raum".
- Auf dem Handy wurde bei drei Stockwerken das dritte im Editor halb abgeschnitten; "+ Stockwerk" zeigt dort nur noch das Plus.
- Die Suite `cards-e2e.mjs` erwartete zwei Tasten und keine Zeile des Schalters auf dem Handy (Stand vor dem Plan); angepasst auf drei Tasten und die eigene Zeile.
- Texte der Doku, die nicht zur Oberfläche passten (Schritte, orange Punkt, Beschriftungen), und ein Wortfehler ("entschlüsselt" statt "dekodiert").

## 5. Nicht geprüft, Risiken und offene Punkte (bitte lesen)

1. **Kein echtes Home Assistant, kein echtes Gerät.** Alles lief gegen den Nachbau (`tests/panel/sim`) und die Testumgebungen. Offen: ein Plan mit echtem
   Grundriss, die Companion App (iOS und Android, iframe-Panel) und **echte Finger**. Die Suite simuliert Berührungen über CDP (`Input.dispatchTouchEvent`);
   Chrome unterdrückt das Antippen nur nach künstlichen Berührungen, am echten Gerät ist das nicht bekannt. Besonders prüfen: Ziehen eines Raums und eines
   Symbols, Steuerkreuz mit dem Daumen, Verhalten beim Rollen der Seite hinter dem Fenster, iOS-Auswahl eines Fotos (HEIC wird vom Browser umgewandelt oder abgelehnt).
2. **Zeichnen mit Maus und Finger:** die Zeiger-Ereignisse laufen am Fenster (`setPointerCapture`). Mehrfinger-Gesten (Zoom) gibt es nicht.
3. **Backup mit grossen Planbildern über den Import im Panel:** HA nimmt über WebSocket höchstens 4 MiB je Nachricht (aiohttp-Standard; `WebSocketResponse(heartbeat=55)`
   in HA ohne `max_msg_size`, geprüft im Quelltext der Testumgebung). Ein Backup mit mehreren grossen Bildern (bis 12 MB, als Base64 rund 16 MB) kommt so nicht
   an: die Verbindung bricht ab. Typische Pläne (ein Bild von 300 bis 600 KB je Stockwerk, der Browser verkleinert auf 2400 px) passen. **Nicht gebaut**; mögliche
   Lösung: Import über eine HTTP-Adresse oder in Teilen. Backups in der Integration und HA-eigene Backups sind nicht betroffen.
4. **Steuerkreuz** ist eine Annahme (Abschnitt 2, Punkt 1).
5. **Beide Testumgebungen** (HA 2026.2.3 mit Python 3.13, HA 2026.10.4 mit Python 3.14) sind grün; das ersetzt keine Prüfung mit der Home-Assistant-Version des Nutzers (unbekannt, nicht geprüft).
6. **Nachleuchten ist nur Anzeige im Browser** (ein Zeitgeber im Panel, nichts davon auf dem Server); mehrere offene Panels können kurz verschieden aussehen, und ein neu geladenes
   Panel kennt eine Bewegung von vor wenigen Sekunden nicht mehr als "nachleuchtend". Es beeinflusst nie den Alarm.
7. **Der Plan ersetzt beim Zurückholen den vorhandenen Plan** (ein Plan ist ein Ganzes); es gibt keine eigene Rückfrage dazu über den Schalter "Gemeinsame Einstellungen
   auch wiederherstellen" hinaus.
8. **Bilder ohne Pillow:** der Server braucht keine Bildbibliothek (er liest nur den Kopf); die Umwandlung macht der Browser. Ein Browser, der ein Format nicht lesen kann,
   meldet "Der Browser konnte dieses Bild nicht lesen" (Text `plErr_unreadable`).
9. **Flackern des Planbilds:** bei jeder relevanten Zustandsänderung zeichnet die Ansicht den Plan neu und ersetzt dabei das `<img>`. Im Test ist das Bild sofort wieder geladen
   (`complete`, Breite 1600, Blob aus dem Zwischenspeicher), es gibt kein leeres Bild; ob Safari oder die Companion App dabei sichtbar flackern, ist ungeprüft. Falls ja: das `<img>`-Element
   beim Neuzeichnen übernehmen, statt es neu zu erzeugen (`plan.js stageHtml`).
10. **Mutationsprobe und pytest** prüfen nur, was Tests beschreiben; die Plan-Farben und Gesten sind durch die Suite `plan-e2e.mjs` im Nachbau gesichert, nicht durch ein echtes Gerät.
11. **Release:** ob `v1.111.0` schon einen Tag hat, konnte die Prüfstelle nicht prüfen (kein GitHub-Zugriff in dieser Session). Laut `docs/HANDOVER.md` war der letzte Tag `v1.110.0`.
    Hat 1.111.0 keinen Tag, gelten die Regeln aus `CLAUDE.md` ("Übersprungene Versionen"): in beiden CHANGELOG-Dateien 1.111.0 mit "Not released"/"Nicht veröffentlicht"
    ohne Link-Fussnote und Release Notes mit dem Satz "Includes the changes from 1.111.0". Die Datei `RELEASE-NOTES-1.112.0.md` enthält beide Fassungen.

## 6. Hinweise für die nächste Session

- **Format des Plans** (`plans.validate_floors`): Breite immer 1000, ganze Zahlen, `h` rechnet der Server aus dem Bild (nie vom Client). Ein neues Feld ergänzt
  `validate_floors`, `valid_backup_plans`, `plan_counts`, den Nachbau und `tests/test_plans.py`.
- **Panel-Module:** `plan.js` (Ansicht) und `planedit.js` (Editor) importieren einander nie statisch (`await import(\`./x.js${V}\`)`); `planedit.js` hängt von `common.js` und `plan.js` ab.
- **Neuzeichnen im Editor:** `render()` baut das ganze Fenster neu und stellt den Fokus über `data-pe` wieder her; während einer Geste nur `renderStage`/`renderFoot`/`renderTray`.
  Die Fläche wird dabei ersetzt: `_at(ev)` fragt immer die aktuelle `[data-pe-stage]`, nie das Element vom Beginn der Geste (früherer Fehler: Rechteck endete bei 1000/750).
- **Tests auf dem Handy:** Berührungen gehen in `plan-e2e.mjs` über eine CDP-Sitzung; gemischt mit Playwright-`touchscreen.tap` verschluckt Chrome Klicks, und nach jeder Berührung braucht
  es rund 350 ms Pause.
- **Suite gezielt starten:** `ONLY="de/Handy" node suites/plan-e2e.mjs` (Nachbau auf Port 8960 starten: `node -e 'import("./server.mjs").then(m=>m.startServer(8960))'` im Ordner `tests/panel`).
- **Bilder neu erzeugen:** `ONLY=plan,plan-edit,plan-mobile node tests/panel/readme-shots.mjs`, dann `python scripts/optimize_images.py` (fasst alle Bilder an: nur die `plan-*` übernehmen,
  die übrigen mit `git checkout -- docs/img` zurücksetzen, wenn sich nur Bytes ändern).
