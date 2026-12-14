# Bericht Bereich `docs` (DOCS-1 …), Stand main `ea9bdb5`, 2026-12-14

Nur gelesen, nichts im Repository geändert. Zwei Hinweise zum Arbeitsverzeichnis:
- Ich habe beim Lesen von `scripts/mutation_check.py` (Import über `importlib`) `scripts/__pycache__/mutation_check.cpython-313.pyc` erzeugt und wieder gelöscht (gitignored, ohne Wirkung).
- `git status` zeigt um 21:16 UTC **fremde, nicht von mir stammende Änderungen** an `custom_components/alarmageddon/websocket_api.py` (`ws_reset_system`, Kommentar "Review 2026-12-14") und `tests/test_reset_system.py`. Bitte prüfen, wer das Repository beschreibt (die Regel "nur lesen" gilt für alle Teil-Reviewer).

## 1. Gelesen

| Datei | Zeilen | vollständig |
| --- | --- | --- |
| CLAUDE.md | 1058 (237 KB) | ja (im Kontext ganz; dazu maschinell alle 450 Bezeichner in Backticks gegen den Code geprüft) |
| .github/workflows/tests.yml | 163 | ja |
| .github/workflows/validate.yml | 34 | ja (dazu `action.yml` der beiden gepinnten Actions über raw.githubusercontent) |
| .github/workflows/badge-installs.yml | 49 | ja |
| .github/scripts/changelog_section.py | 52 | ja (ausgeführt für 2.17.2 EN/DE und eine fehlende Version) |
| scripts/mutation_check.py | 2966 | Code ab Z. 2731 ganz; Liste MUTATIONS (Z. 39–2730) als Überblick plus maschinelle Prüfung (1022 Zeilen, keine doppelten Namen, alle Muster genau einmal, alle Testdateien vorhanden, `mutation_durations.json` deckungsgleich) |
| scripts/coverage_report.py | 76 | ja |
| scripts/optimize_images.py | 80 | ja |
| scripts/make_diagrams.py | 124 | ja (in Kopie ausgeführt: SVG byte-gleich) |
| scripts/make_sounds.py | 129 | ja (in Kopie ausgeführt: alle 22 WAV byte-gleich) |
| docs/LEARNINGS.md | 716 | ja (Z. 1–90 und 420–716 ganz, 90–420 ganz, lange Zeilen teils bei 220–500 Zeichen abgeschnitten gelesen) |
| docs/DESIGN.md | 305 | ja (Z. 299–305 nachgelesen ungekürzt; einzelne lange Zeilen 60–100, 140–200 auf 230 Zeichen gekürzt) |
| docs/CONCEPT.md | 95 | ja (Tabelle "Umsetzungsplan" auf 220 Zeichen je Zeile gekürzt) |
| docs/REVIEW-2026-11-17.md | 151 | ja (Tabellenzeilen auf 300 Zeichen gekürzt) |
| README.md | 151 | ja |
| README.de.md | 151 | **nein**: nur Stichproben (Z. 14, 61); gleicher Aufbau wird von einem Test geprüft |
| docs/HANDOVER.md | 1039 (333 KB) | **nein**: Z. 1–130 und 1004–1039 ganz, Überschriften ganz, Z. 533–544, 779–793, 934–943 gezielt; Rest (Versionsprotokoll 130–1003) nicht, Grund: Umfang, Inhalt wiederholt CHANGELOG |
| docs/KONZEPT-PLAN.md | 541 | **nein**: Kopf (Z. 1–25) und Überschriften; historisches Konzept mit Stand-Vermerk |
| docs/INFO-DASHBOARD-KARTEN-DEVICE-PANEL.md | 165 | **nein**: Z. 1–20 (Übergabe an ein anderes Repository, Stand 1.34.0) |
| docs/REVIEW-2026-11-09.md | 312 | **nein**: Überschriften und Abschnitt 2.5 "Offen" |
| docs/UEBERGABE-*.md (36 Dateien) | 4 518 | **nein**: Köpfe von 1.7.0 und 1.92.0, Abschnittsübersicht aller Dateien, Verweise darauf; Urteil "Altlast" darum nur **Verdacht** |
| docs/MANUAL.md / MANUAL.de.md | je 593 | **nein**: Aufbau ganz (36 Überschriften je Sprache), Inhalt gezielt: Sicherheit (281–318), Zahlen (485–505), Entwickler (581–593), Backup-Stellen |

## 2. Befunde

### DOCS-1 Pflichtlektüre zu gross: eine neue Session soll vor der Arbeit rund 660 KB lesen
- Datei: `CLAUDE.md:3-5` ("Zuerst HANDOVER, dann … CONCEPT, LEARNINGS, DESIGN"), `docs/HANDOVER.md:1-3`
- Kategorie: Wartbarkeit · Priorität P1 (Vorschlag) · Status: **bestätigt** (gemessen)
- Nachweis: `wc -c`: CLAUDE.md 236 836, HANDOVER 332 975, LEARNINGS 54 929, DESIGN 33 784, CONCEPT 5 278 Bytes = 663 802 Bytes (grob 170 000 bis 200 000 Token). CLAUDE.md allein: 1058 Zeilen, 15 Zeilen über 2000 Zeichen, die längste (Z. 410 "Plan der Übersicht") 18 118 Zeichen; Z. 204 (Empfangsprüfung) 10 249 Zeichen. 194-mal "seit x.y", 209 Nennungen "Wunsch/Entscheid/Meldung des Nutzers", 112 Suiten-Nennungen.
- Auswirkung: Eine Session verbraucht einen grossen Teil ihres Kontexts für Geschichte statt für Regeln; widersprüchliche Altstellen (DOCS-2 bis DOCS-9) werden gleichwertig mitgelesen. Regeln, die heute gelten, stecken mitten in Absätzen über frühere Fassungen.
- Empfehlung (ohne eine Vorgabe zu ändern, nur umordnen; Entscheid des Nutzers nötig):
  1. **CLAUDE.md als Kern (Ziel unter 300 Zeilen):** Projekt und feste Vorgaben, Sprache, Arbeitsweise, die Grundsätze der Sicherheit (heute Z. 148–192, 713–736), Ebenen, HACS, Quality Scale, Design-Grundregeln (Knöpfe, Kapsel, Schalter links, orange Punkte, Rückfragen), Git/Releases, Checkliste, Prüfungen, Commit.
  2. **Regeln je Thema in eigene Dateien** `docs/rules/<thema>.md` (Plan 2D, Plan 3D, Plan-Editor, Empfangsprüfung, Empfängergruppen, HealthCheck, Selbsttest, Überwachung/Vorfälle, Routinen, Backup, Codes, Töne, Assistent, Panel-Rahmen/Kopf) und in CLAUDE.md eine Tabelle "wer X ändert, liest docs/rules/X.md". Jede Regel in der Form: geltende Regel · Grund in einem Satz · Tests/Suite/Zeilen der Mutationsprobe. Verlauf ("bis 1.136.0 …", Datum, Uhrzeit des Wunsches) gehört in CHANGELOG/HANDOVER, nicht in die Regel.
  3. **Abschnitt "Sicherheitsregeln" trennen:** er reicht von Z. 146 bis 717 und enthält rund 60 Punkte reiner Oberfläche (z. B. Z. 207 "Abstand unter Knöpfen am Handy", Z. 413 "Reihenfolge im Fenster Ansicht", Z. 543 "Titel mit zweiter Zeile", Z. 569 "Zauberstab", Z. 572 "Ecken der Tabellen"). Was keine Zusage der Alarmanlage ist, gehört unter Design oder in die Themendatei.
  4. **HANDOVER.md** auf "Stand, offen, nächste Schritte" (unter 150 Zeilen) kürzen, das Versionsprotokoll nach `docs/archive/HANDOVER-verlauf.md`.
- Risiko: Beim Umordnen geht eine Einzelregel verloren. Absicherung: Liste aller Backtick-Bezeichner vor/nach vergleichen (Skript wie in diesem Review).
- Aufwand: gross (1–2 Tage), Verhalten/Optik: nein. **Sofort umsetzbar: nein** (Änderung an Vorgaben, nur Vorschlag).

### DOCS-2 CI-Abschnitt in CLAUDE.md widerspricht sich und dem Workflow
- Datei: `CLAUDE.md:1051`, `.github/workflows/tests.yml:72-163`
- Kategorie: Wartbarkeit · P2 · **bestätigt**
- Nachweis: Z. 1051 sagt "In der CI laufen seit 2026-12-03 die Mutationsprobe in vier und die Panel-Suiten in sechs parallelen Teilen" und "die Python-Jobs und die Mutationsprobe behalten heruntergeladene Pakete (`cache: pip`)"; im selben Absatz weiter hinten "in der CI zwei Teile" und "`cache: pip` gibt es darum nicht mehr". Workflow heute: `part: [1, 2]` (Z. 84), Panel `part: [1..8]` (Z. 122), kein `cache:` irgendwo, uv (Z. 48–49).
  Dazu: `docs/HANDOVER.md:6` beschreibt noch "`cache: pip` in Python und Mutationsprobe" ohne Hinweis, dass Z. 7 es ersetzt; `tests.yml:16` "Die Tests dauern etwa 5 Minuten" neben Z. 57 "7 bis 17 Minuten"; `tests.yml:114` "Die 110 Suiten" (heute 159, `tests/panel/suites/*.mjs`); Docstring `mutation_check.py:11` Beispiel `"2/4"` (harmlos).
- Empfehlung: Absatz Z. 1051 neu fassen (nur der heutige Stand: Python je Version ein Job mit `-n auto` und `COVERAGE_CORE=sysmon`; Mutationsprobe 2 Teile, `MUTATION_JOBS`; Panel 8 Teile, `PANEL_JOBS=2`; uv), Verlauf in HANDOVER. Kommentare in tests.yml Z. 16 und 114 nachführen.
- Verhalten/Optik: nein. **Sofort umsetzbar:** CLAUDE.md nein (Vorschlag). Die zwei Kommentare in `tests.yml` ja:
  - `tests.yml:16` alt `    # Die Tests dauern etwa 5 Minuten; hängt ein Lauf, soll er nicht 6 Stunden Laufzeit verbrauchen` → neu `    # Die Tests dauern rund 4 Minuten (Messung 2026-12-14, mit COVERAGE_CORE=sysmon); hängt ein Lauf, soll er nicht 6 Stunden Laufzeit verbrauchen`
  - `tests.yml:114` alt `Die 110 Suiten brauchten` → neu `Die damals 110 Suiten brauchten`. Test: YAML bleibt gültig (`python -c "import yaml; yaml.safe_load(open(...))"`), kein Lauf ändert sich.

### DOCS-3 "Vorabversion: nein" mit überholtem Grund
- Datei: `CLAUDE.md:981-983` gegen `CLAUDE.md:96` und `README.md:12,44`
- Kategorie: Wartbarkeit · P3 · **bestätigt**
- Nachweis: Z. 982 "Grund: Alarmageddon ist noch nicht im HACS-Marketplace und der Nutzer vermutlich der einzige Anwender"; Z. 96 "seit 2.17.0 … nach der Aufnahme in den Standard-Marketplace von HACS"; README "Marketplace Default", Abzeichen "active installs". Die Abschnitte "Offizielles Release nach Vorabversionen" (Z. 990–993) und "Früher galt 'Vorabversion: ja'" sind seit 2026-11-22 ohne Anwendungsfall.
- Empfehlung: Die Vorgabe selbst bleibt (nur der Nutzer widerruft); Grund ersetzen ("Alarmageddon ist im Standard-Marketplace; jedes Release geht an alle Nutzer") und die toten Sonderfälle streichen. Nebenbei: Mit echten Nutzern wiegt die Regel "Tag erst nach grüner CI" schwerer, siehe DOCS-13. **Sofort: nein.**

### DOCS-4 Checkliste nennt den falschen Ort der Modul-Liste
- Datei: `CLAUDE.md:1011` gegen `CLAUDE.md:68` und `panel/frame.js:26`
- Kategorie: Wartbarkeit · P2 · **bestätigt**
- Nachweis: Z. 1011 "Eine neue Datei unter `panel/` in die Liste `MODULES` in `panel/panel.html` eintragen"; die Liste steht seit 2.0.0 in `frame.js:26` (`export const MODULES = [...]`), `tests/test_panel_preload.py:17-20` liest sie dort. `panel.html` enthält kein `MODULES`. Ausnahme `plan3dworker.js` (nie in `MODULES`, Z. 533) steht in der Checkliste nicht.
- Auswirkung: Eine Session sucht die Liste in der falschen Datei; der Test fängt es, kostet aber einen Lauf.
- Empfehlung: "… in die Liste `MODULES` in `panel/frame.js` (Ausnahme: Worker wie `plan3dworker.js`)". **Sofort: nein** (Vorgabentext).

### DOCS-5 Zerrissener Satz in der Regel "Aufräumen beim Löschen einer Anlage"
- Datei: `CLAUDE.md:567-568`
- Kategorie: Wartbarkeit · P2 · **bestätigt**
- Nachweis: Z. 567 "… mit der letzten Anlage auch Protokoll der HealthCheck-Dienste, Wartungsstand, Zusatz (Wunsch des Nutzers 2026-11-22): `__init__._async_cleanup_leftovers` läuft … Tests `tests/test_cleanup_leftovers.py`, Zeilen 'Aufräumen' …" und Z. 568 (eingerückt) "Sensorstatistik und Empfangsverlauf (Instanzen im Speicher zuerst verwerfen …). **Backups, Einstellungen und eigene Töne bleiben.** … (`tests/test_remove_cleanup.py`)." Der Zusatz von 2026-11-22 wurde mitten in die Aufzählung eingefügt; die Liste "was mit der letzten Anlage gelöscht wird" ist so nicht mehr lesbar.
- Empfehlung: zwei Punkte daraus machen: (a) `async_remove_entry` mit vollständiger Liste und `test_remove_cleanup.py`, (b) Aufräumen der Reste `_async_cleanup_leftovers` mit `test_cleanup_leftovers.py`. **Sofort: nein.**

### DOCS-6 Ersetzte Regeln stehen weiter in CLAUDE.md (Plan und weitere), Bezeichner gibt es nicht mehr
- Kategorie: Wartbarkeit · P2 · **bestätigt** (jeder Bezeichner mit `grep -r` in `custom_components/` und `tests/` gesucht, 0 Treffer)
- Nachweis:
  - `CLAUDE.md:410` (Plan der Übersicht) enthält nebeneinander: "entsperrt steht nur der Knopf 'Ansicht speichern' (`.ag-pl-save` …) direkt rechts neben den Stockwerken in `.ag-pl-floors`" – Klasse existiert nicht; seit 1.185.0 (Z. 794) "Nie wieder … ein Knopf der Ansicht neben den Stockwerken". Ebenso in Z. 410: "**kein Info-Knopf mehr**" (1.139.0) und weiter hinten "der Hinweis der entsperrten Ansicht steht hinter dem runden Info-Knopf (`lock-info`, `lockInfo`)" (1.118.0; `lockInfo` 0 Treffer, `lock-info` nur in Suiten als "darf nicht da sein"). "Nur `binary_sensor`" (ersetzt durch 1.128.0, Z. 411), "Nicht gebaut: Anzeige für Nicht-Administratoren, Messwert-Sensoren" (gebaut 1.151.0 und 1.128.0), "Zoom und Verschieben gibt es nur im Editor … (die Ansicht zeigt den ganzen Plan)" (1.114.0, ersetzt 1.116.0/1.117.0).
  - `CLAUDE.md:425-428` (Leisten des Plan-Editors): "Plan bearbeiten … (`plan.js _footHtml`, `.ag-pl-cardfoot`, `.ag-pl-editrow`, `.ag-pl-editbtn`) … **Oben rechts in der Karte steht nur das Schloss**, links neben den Stockwerken nur die Diskette; dort nie wieder ein weiterer Knopf" – `_footHtml` gibt es in `plan.js` nicht (nur in `planedit.js`), `.ag-pl-cardfoot`/`.ag-pl-editrow` 0 Treffer; "links neben den Stockwerken die Diskette" widerspricht Z. 794 (1.185.0, Steuerzeile `.ag-pl-ctl`, `plan.js:1424`).
  - `CLAUDE.md:831` "`.ag-sv-seg` gibt es nur noch als Stil für andere Stellen" – 0 Treffer.
  - `CLAUDE.md:204` "die festen Wartezeiten der Stufen (`DELIVERY_STAGE_WAIT`)" – 0 Treffer; heute `DELIVERY_STAGE_SHARE` (`const.py:661`) und `delivery_schedule.stage_waits`.
  - `CLAUDE.md:667` "Wechsel während des Neuladens reicht `_apply_handover` nach" – heisst `_replay_handover` (`controller.py:1059`, dazu `_take_handover:1035`).
  - `CLAUDE.md:300` "Das Panel bekommt `hass` viermal je Sekunde (`panel.html`)" – gilt nur noch für das iframe-Panel (`panel.html:91`); im eigenen Panel (2.0.0, `entry.js`) setzt Home Assistant `hass` selbst bei jeder Änderung. **Verdacht** (Laufzeitverhalten des HA-Frontends nicht geprüft).
- Auswirkung: Widersprüchliche Vorgaben ("nie wieder ein Knopf neben den Stockwerken" und "links nur die Diskette"); Sessions suchen nach Namen, die es nicht gibt.
- Empfehlung: In derselben Lieferung wie DOCS-1 bereinigen. Kleinere Variante ohne Umbau: je Fundstelle den ersetzten Teil streichen oder mit "(ersetzt durch …)" markieren. Werkzeug für künftig: das Skript dieses Reviews (Backticks aus CLAUDE.md gegen den Code) als Test, der unbekannte Bezeichner meldet (Ausnahmeliste für Mockup-Namen, HA-Namen, Platzhalter). **Sofort: nein.**

### DOCS-7 DESIGN.md widerspricht CLAUDE.md in mindestens zehn Punkten, ist aber Pflichtlektüre
- Datei: `docs/DESIGN.md` (Pflichtlektüre laut `CLAUDE.md:3-5`)
- Kategorie: Wartbarkeit · P2 · **bestätigt** (Text gegen Text und, wo angegeben, gegen den Code)
- Nachweis (DESIGN ↔ heute):
  - Z. 37 "36 px rund für Symbolknöpfe" ↔ CLAUDE.md "Runde Knöpfe sind überall gleich … 44 px" (1.155.0).
  - Z. 45 "Panel als eingebautes iframe-Panel" ↔ eigenes Panel seit 2.0.0.
  - Z. 68 "Reihenfolge: Schalter, Symbol, Titel" ↔ CLAUDE.md 1.90.0 "[Symbol][Schalter][Text]; bis 1.89.x stand das Symbol zwischen Schalter und Text".
  - Z. 124 "Rückfragen (Löschen?) bleiben ohne Symbol" und Z. 132 "Rückfragen bleiben schmal (420 px)" ↔ 1.157.0 `dialog.ag-cfdlg` höchstens 360 px mit Symbol im Kreis (`styles.js:433`).
  - Z. 170 "#ag-hclist: klebender Kopf mit Titel (ohne Symbol …)" ↔ 1.98.0 "Jedes Fenster trägt im Titel eine Symbolkachel".
  - Z. 173 "Dienst: … darunter die URL in Monospace" ↔ 1.160.0 "Die Liste zeigt statt ihrer den letzten erfolgreichen Aufruf".
  - Z. 245 Assistent "Überwachung als 'nur mit passenden Sensoren'" ↔ 1.181.0 "nur bei eingeschalteter Überwachung".
  - Z. 301 Plan "orange (`warn`) für offen, belegt oder Bewegung" ↔ 1.135.0 "Orange gehört wie überall der Wartung", offen = Akzentfarbe (`--ag-motion`).
  - Z. 302 "Werkzeugleiste (Verschieben, Sensor, Rechteck, Vieleck …), Stockwerkleiste mit '+ Stockwerk' und Stift" ↔ 1.166.0 drei Werkzeuge (`planedit.js:2466`: select/sensor/draw), "nie 'Vieleck'", 1.164.0 Plus-Kreis, 1.167.0 "nie wieder ein zweiter Stift".
  - Z. 303 Filter "Symbol und Zahl nebeneinander, der Text darunter" ↔ 1.181.1 "Zahl als Pille oben rechts".
- Empfehlung: DESIGN.md entweder zur reinen Referenz der Grundsätze kürzen (Farben, Formen, Grundregeln, je mit Verweis auf CLAUDE.md/Themendatei) oder in die Themendateien von DOCS-1 aufgehen lassen. Mindestens einen Kopfvermerk "bei Widerspruch gilt CLAUDE.md". **Sofort: nein.**

### DOCS-8 CONCEPT.md nennt überholte Entscheide als "Entschieden"
- Datei: `docs/CONCEPT.md:62,14-15,40` (Pflichtlektüre)
- Kategorie: Wartbarkeit · P3 · **bestätigt**
- Nachweis: Z. 62 "Ebenen der Einstellungen: global › Alarmanlage › Bereich › Gerät" unter "Entschieden (Nutzer, 2026-11-08)" ↔ `CLAUDE.md:740-746` "zwei Ebenen … (Entscheid des Nutzers, 2026-11-08, ersetzt den früheren Entscheid für vier Ebenen)". Z. 14–15 "zwei feste Zonen Anwesend und Abwesend" ↔ "Modi frei wählbar (geändert 2026-11-08)". Z. 40 "Panel als eingebautes iframe-Panel" ↔ 2.0.0. Das Handbuch verlinkt CONCEPT als "Concept and decisions" (`MANUAL.md:593`).
- Empfehlung: Kopfvermerk "Stand 2026-11-08, historisch; massgeblich ist CLAUDE.md" (wie KONZEPT-PLAN.md es schon hat) und die zwei Zeilen als ersetzt markieren; aus der Pflichtlektüre nehmen. **Sofort: nein** (Pflichtlektüre ist Vorgabe).

### DOCS-9 LEARNINGS: Stellen, die der Code nicht mehr einhält oder die es nicht mehr gibt
- Kategorie: Wartbarkeit (Doku) · P3 · **bestätigt**
- Nachweis:
  1. `LEARNINGS.md:58,60` nennen `test_update_check.py` und `set_update`: beides gibt es nicht mehr (die Update-Funktion aus 0.7.0 ist entfernt, HANDOVER 934–940). Ebenso Z. 225–231 (`update_check.async_latest_release`, Patch `update_check._async_get_json` in conftest).
  2. `LEARNINGS.md:73` "`replace(old, new, 1)` trifft … die erste": die Probe nutzt heute `original.replace(old, new)` (`mutation_check.py:2843`), ersetzt also alle; für eindeutige Muster gleich, für `ALL_PLACES` gewollt. Text veraltet.
  3. `LEARNINGS.md` (1.185.3, Z. ~706) "**Nie das Neuzeichnen einer ganzen Ansicht vom Fokus eines Feldes abhängig machen**" ↔ Code: `alarmageddon-panel.js:1423` und `plancard.js:410` (`if (this.plan?.typingZoom?.()) return;`), `plan.js:366`. Der Kommentar dort begründet die bewusste Wiedereinführung in 1.186.0 (nur bei offenem Schloss, `_releaseZoom` löst den Fokus); die Lehre wurde nicht nachgeführt. **Doku-Befund, kein Codefehler.**
  4. `LEARNINGS.md:~165` "Speichern: … Immer `storage_util.PeriodicSaver` verwenden": im Repo gibt es keinen `PeriodicSaver`; `async_delay_save` steht in `battery_guard.py:179` (60 s, bei jeder neuen Batteriemeldung, Z. 137/152/155/167/176), `events.py:126,141`, `delivery*.py`, `healthcheck.py:433`. Die Mechanik (jeder Aufruf schiebt den Termin, `homeassistant/helpers/storage.py:476-488`) ist bestätigt; dass `battery_guard` dadurch im Betrieb praktisch erst beim Beenden schreibt, ist **Verdacht** (Häufigkeit der Meldungen nicht gemessen). Hinweis an den Python-Bereich; `healthcheck_log.py:26` und `recording.py` (Review 11-17 Nr. 12) lösen dasselbe Problem schon mit eigenem Zeitgeber.
  5. Neue Lehren aus Alarmageddon (2026-12-14 Mutationsprobe, uv, Teile nach Dauer, 1.144.0, 1.185.1) stehen in den übernommenen Abschnitten bzw. am Ende, entgegen `LEARNINGS.md:9-10` ("kommen in den Abschnitt Alarmageddon zuoberst").
- Empfehlung: veraltete Stellen streichen oder als "nur ha-device-panel" markieren; Punkt 3 um den Stand 1.186.0 ergänzen. **Sofort: nein** (Doku, aber Wortlaut der Lehren ist Sache des Nutzers).

### DOCS-10 HANDOVER: "Nächste Schritte" von 0.6.0, offene Review-Punkte ohne Stand
- Datei: `docs/HANDOVER.md:1013-1019`, `:544`; `docs/REVIEW-2026-11-17.md` Abschnitt 4
- Kategorie: Wartbarkeit · P2 · **bestätigt** (Stand je Punkt, soweit geprüft)
- Nachweis: Z. 1015 "Backlog leer (Stand 0.6.0)". Z. 544 führt alle neun Punkte aus REVIEW-11-17 §4 weiter als "Offen, Entscheid des Nutzers nötig"; das Review-Dokument selbst hat keine Statusspalte. Heutiger Stand:
  - 4.1 Moduswechsel ohne Code: **erledigt** 1.87.0/1.88.0 (`controller.py:1183-1185`, `code_mode_change`, `code_mode_required`).
  - 4.2 "Quittieren" im Panel ohne Code: **weiter offen** (`websocket_api.py:1582-1591`: `ws_acknowledge` prüft `code_ack_required` nicht).
  - 4.3 `ws_log` schickt alles: **teilweise** (`websocket_api.py:2690-2719`: `rev`, `unchanged`, `parts`); ob nur neue Einträge gehen, nicht geprüft.
  - 4.4 Töne ohne Anmeldung: eigene Töne **erledigt** 2.16.0; mitgelieferte Töne bewusst ohne Anmeldung (CLAUDE.md "Eigene Töne").
  - 4.5 Endlos-Ton nach Neustart: laut CLAUDE.md (`_resume_endless`, `workflow.py:1284`) und Handbuch **erledigt**; nicht einzeln getestet.
  - 4.6 Überwachung nach Neuladen: nicht geprüft.
  - 4.7 Zähler falscher Codes: **erledigt** 1.87.0 (M2).
  - 4.8 Routinen über Zeitumstellung: **erledigt** 1.94.0 (`tests/test_routines_dst.py`).
  - 4.9 Kleinigkeiten: nicht geprüft.
- Auswirkung: Teil-Reviewer und neue Sessions halten Erledigtes für offen (der BRIEF verweist ausdrücklich auf §4).
- Empfehlung: in REVIEW-11-17 eine Spalte "Stand (Datum, Version)" ergänzen und HANDOVER Z. 544 auf die offenen Punkte (4.2, ggf. 4.6, 4.9) kürzen; "Nächste Schritte" ersetzen. **Sofort: nein** (Status muss der Nutzer bestätigen; reine Doku).

### DOCS-11 Handbuch: Zahlen veraltet und in sich widersprüchlich
- Datei: `docs/MANUAL.md:309,334,504` und `docs/MANUAL.de.md:309,334,504`
- Kategorie: Wartbarkeit (Doku für Nutzer) · P3 · **bestätigt**
- Nachweis: Handbuch "More than 2,100 automated tests … about 11,500 checks … each of 626 safeguards" ↔ README Z. 61 "About 3,000 … 140 interface test suites … more than 900 safeguards" ↔ heute 3345 Tests (Basislauf `pytest313.log`), 159 Suiten, 1022 Zeilen der Mutationsprobe. `MANUAL.md:504` "Kept per alarm system: … 10 backups in total" ↔ `MANUAL.md:273,565` "in addition to your own 10" bzw. "up to 10 … plus the last automatic ones (5 by default, 1 to 50)" und `const.py:499,501` (`MAX_BACKUPS = 10`, `AUTO_BACKUP_KEEP = 5`); Backups sind zudem nicht "per alarm system", sondern gemeinsam.
- Empfehlung: Z. 504 "10 own backups plus the automatic ones (5 by default)" in beiden Sprachen; Zahlen in Handbuch und README gleich (oder ohne genaue Zahl, "über 3000"/"über 1000"), README "140" → "über 150". Sichtbar nur im Handbuch/README.
- **Sofort umsetzbar: ja**, wenn EN und DE zusammen (kein Verhalten, keine Panel-Optik; README/Handbuch-Aufbau-Test bleibt grün). Patch:
  - `docs/MANUAL.md:504` alt `; 10 backups in total |` → neu `; backups are shared by all alarm systems: 10 of your own plus the automatic ones (5 by default) |`
  - `docs/MANUAL.de.md:504` entsprechend (Wortlaut vorher nachlesen, ich habe die deutsche Zeile nicht ganz gelesen).
  - `MANUAL*.md:309,334` die Zahlen an README angleichen.
  Test: `python -m pytest tests/test_translations.py -q` (Aufbau, "ß", "Backup"-Regel).

### DOCS-12 Mutationsprobe: die "Gegenprobe" prüft nur die Tests der ersten Zeile
- Datei: `scripts/mutation_check.py:2915-2921`; Beschreibung `CLAUDE.md:1051` ("prüft vorher … ob die Tests ohne Mutation bestehen"), `docs/HANDOVER.md:7`
- Kategorie: Tests · P2 · Mechanik **bestätigt**, Auswirkung heute **Verdacht**
- Nachweis: `code = run_tests(_COPIES[0].root, rows[0][4], _COPIES[0].log)` – nur `rows[0][4]` (eine Testauswahl von 1022; im CI-Teil die erste Zeile dieses Teils). `DETECTED = {1, 2}` (Z. 2743): scheitert die Testauswahl einer Zeile schon ohne Mutation (wackelnder Test, Test, der in der Kopie fehlende Dinge braucht: `.git`, `mockups`, `node_modules`, `.pytest_cache` sind ausgeschlossen, Z. 2740), gilt die Zeile als "ERKANNT", ohne etwas zu prüfen. LEARNINGS (1.144.0) belegt, dass es solche wackelnden Tests gab. Ob heute eine Zeile davon betroffen ist, habe ich nicht geprüft (dafür müsste jede Testauswahl einmal ohne Mutation laufen; der BRIEF verbietet die ganze Probe). Grep: kein Test liest `mockups` (nur ein Docstring in `test_presets_apply.py:2`); `test_custom_sounds.py`, `test_translations.py` rufen Programme (node/ffmpeg) auf, in der CI vorhanden.
- Empfehlung (Varianten):
  a) Gegenprobe über alle verschiedenen Testauswahlen, gruppiert nach Datei: je Datei einmal die Vereinigung der `-k`-Ausdrücke ohne Mutation (rund so lange wie ein Python-Lauf der betroffenen Dateien, in der Kopie; einmal je Teil). Sicher, kostet Zeit.
  b) Billiger: nach "ERKANNT" mit Rückgabe 1 im Log prüfen, dass der gescheiterte Test zur Auswahl gehört (ist trivial) – hilft nicht gegen wackelnde Tests.
  c) Nur Text: CLAUDE.md/Docstring auf "eine Stichprobe" korrigieren.
  Empfehlung a), weil die Probe Zusagen sichern soll. Aufwand mittel. Verhalten: nein (nur CI-Dauer).
- **Sofort: nein** (CI-Dauer und Verfahren ändern sich; mit dem Nutzer absprechen).

### DOCS-13 Badge-Workflow schreibt auf `main`: Konflikt mit den Regeln für Push und Release
- Datei: `.github/workflows/badge-installs.yml:24-49`, `CLAUDE.md:964-968` ("Nur auf `main` pushen … Lehnt GitHub den Push auf `main` ab, über einen PR mergen"), `CLAUDE.md:1037-1039` ("ein Tag wird erst nach grüner CI gesetzt")
- Kategorie: Wartbarkeit/Prozess · P3 · **bestätigt** (ein Bot-Commit liegt schon vor: `08802c6 Badge: active installs`)
- Nachweis: Der Lauf committet täglich (wenn sich die Zahl ändert) mit `GITHUB_TOKEN` auf `main`; Pushes mit diesem Token lösen keine weiteren Workflows aus (Kommentar Z. 209–210). Folgen: (1) die Spitze von `main` ist dann ein Commit ohne eigenen CI-Lauf; "Ziel: main mit Commit-Hash" in den Release-Angaben kann auf ihn zeigen, ohne grüne CI daran; (2) eine Session, deren Push wegen dieses Commits abgelehnt wird (non-fast-forward), soll laut CLAUDE.md "über einen PR mergen" – richtig wäre `git pull --rebase` und erneut pushen; (3) der Bot-Push hat selbst kein Rebase (Z. 49 `git push origin HEAD:main`), bei einem Wettlauf scheitert der Lauf rot (harmlos, Datei bleibt).
- Empfehlung: in CLAUDE.md (Git und Releases) ergänzen: "`main` erhält täglich einen Bot-Commit (`badges/installs.json`); vor dem Push `git pull --rebase`; Release-Ziel ist der letzte Commit mit grüner CI (ein Bot-Commit ändert nur `badges/`, sein Vorgänger zählt)". Alternativ den Badge auf einem eigenen Branch `badges` ablegen (shields liest die raw-URL des Branches) – dann bleibt `main` ohne Bot; widerspricht aber "keine weiteren Branches" und braucht den Entscheid des Nutzers. **Sofort: nein.**

### DOCS-14 Workflows: Zeitgrenze fehlt, kein `concurrency`, uv ungepinnt, gepinnte Actions laufen schwebende Images
- Datei: `.github/workflows/validate.yml:12-34`, `tests.yml:3-6,48,101`
- Kategorie: Robustheit/Security (Lieferkette) · P3 · **bestätigt**
- Nachweis:
  - `validate.yml`: weder Job hat `timeout-minutes` (Standard 360 min); die HACS-Action lädt bei jedem Lauf ein Docker-Image.
  - Gepinnte SHAs stimmen (per `git ls-remote` geprüft: checkout `11d5960…` = v4.4.0, setup-python `a26af69…` = v5.6.0, setup-node `49933ea…` = v4.4.0, upload-artifact `ea165f8…` = v4.6.2). Aber `hacs/action@1ebf01c…` startet `docker://ghcr.io/hacs/action:main` (action.yml Z. 25–27) und `home-assistant/actions/hassfest@cd6f363…` `docker run … ghcr.io/home-assistant/hassfest` (ohne Tag, also `latest`). Der SHA-Pin friert dort nichts ein. Das ist für eine Prüfung gegen die aktuellen Regeln erwünscht, die Aussage "Actions mit fester Commit-Version" (`CLAUDE.md:764`) wirkt aber stärker, als sie ist.
  - `pip install uv` ohne Version (Z. 48, 101): jedes neue uv-Release läuft sofort in der CI (Reproduzierbarkeit, Lieferkette); `uv pip install` mit nur direkten Pins.
  - Kein `concurrency`: jeder Push startet 1 + 2 + 2 + 8 Jobs (plus Validate); bei schnellen Folge-Pushes laufen alle bis zum Ende. Ein `cancel-in-progress` auf `main` wäre aber gefährlich, weil ein Tag nur nach grüner CI des genauen Commits gesetzt werden soll – darum nur für PRs sinnvoll.
  - `on: push` und `pull_request` ohne Filter: ein PR aus demselben Repo läuft doppelt (selten, nur `main` wird genutzt).
- Empfehlung / **sofort umsetzbar (ja, ohne Wirkung auf Verhalten, Panel oder Daten; nur CI)**:
  - `validate.yml`, in beiden Jobs nach `runs-on: ubuntu-latest` einfügen: `    timeout-minutes: 15`.
  - `tests.yml:48` und `:101` alt `python -m pip install uv` → neu `python -m pip install "uv==<heute verwendete Version>"` (Version aus einem grünen Lauf ablesen; ich kann sie nicht nachsehen).
  - Kommentar in `validate.yml` neben den zwei Actions: `# Die Action startet ein Docker-Image ohne feste Version (HACS: :main, hassfest: latest): geprüft wird immer nach den aktuellen Regeln`.
  Test: YAML-Syntax prüfen; der nächste CI-Lauf zeigt Wirkung. `concurrency` nur nach Rückfrage.

### DOCS-15 Mindestversion `hacs.json` 2024.12.0 ist nicht getestet
- Datei: `hacs.json`, `README.md:14`, `CLAUDE.md:752` ("ehrlicher Mindestversion"), `LEARNINGS.md` ("Mindestversion … ehrlich setzen und gegen die genutzten APIs prüfen")
- Kategorie: Kompatibilität · P2 · **nicht beurteilbar** (kein Lauf gegen 2024.12)
- Nachweis: Älteste Testumgebung ist 2026.2.3 (`requirements_test.txt`). Statischer Vergleich in meiner Kopie: alle `from homeassistant… import …` der Integration existieren im Wheel `homeassistant==2024.12.0`; `async_sign_path(..., use_content_user=)` und `panel_custom.async_register_panel(..., embed_iframe=…)` gibt es dort; alle Module parsen mit Python 3.12. Das beweist kein Laufen (Laufzeitverhalten, Registry-Felder, Schemas, Frontend-Schnittstellen wie `handle_safe_area` werden nur bedingt genutzt).
- Empfehlung: a) Mindestversion auf die älteste getestete setzen (2026.2.0) – ändert, wer installieren kann (Verhaltensänderung, Entscheid des Nutzers); b) dritte CI-Umgebung mit der Mindestversion (Aufwand: passendes `pytest-homeassistant-custom-component` für 2024.12, Python 3.12/3.13); c) belassen und in CLAUDE.md vermerken "Mindestversion nur statisch geprüft". **Sofort: nein.**

### DOCS-16 Alte Übergaben und Reviews im Hauptordner `docs/`
- Datei: `docs/UEBERGABE-*.md` (36 Dateien, 4518 Zeilen, 432 KB), `docs/REVIEW-2026-11-09.md`, `docs/INFO-DASHBOARD-KARTEN-DEVICE-PANEL.md`, `docs/KONZEPT-PLAN.md`
- Kategorie: Altlast · P3 · **Verdacht** (Dateien nicht vollständig gelesen)
- Nachweis: Jede UEBERGABE beschreibt das einmalige Anwenden eines ZIP-Pakets ("Auftrag des Nutzers an den Agenten, der hochlädt. Baut auf `main` @ …", 32× Abschnitt "0. Inhalt der Übergabe und Anwenden") und beginnt mit "Zuerst diese Datei lesen" – eine neue Session, die `docs/` durchsucht, kann das als Auftrag missverstehen. Kein Code, Test oder Skript liest sie; Verweise nur aus HANDOVER, REVIEW-* und KONZEPT-PLAN. Letzte Änderung 2026-12-06 (UEBERGABE-1.92.0). INFO-DASHBOARD (Stand 1.34.0) richtet sich an ein anderes Repository; sein Satz "kein WebSocket-Befehl des Panels" gilt für die Plan-Karte (1.151.0, `plan_view`) nicht mehr. KONZEPT-PLAN trägt einen Stand-Vermerk, dessen "Entscheide 8 und 10 … sind nicht gebaut" inzwischen falsch ist (1.128.0, 1.151.0).
- Empfehlung: nach `docs/archive/` verschieben, Kopfzeile "Historisch, abgeschlossen; nicht als Auftrag lesen", Verweise in HANDOVER nachführen. Vorher die Abschnitte "Nicht geprüft / Grenzen / Hinweise für die nächste Session" mit HANDOVER abgleichen, damit kein offener Punkt verloren geht (habe ich nicht vollständig gemacht). **Sofort: nein** (verschiebt Dateien, die CLAUDE.md/HANDOVER nennen).

### DOCS-17 Widerspruch zur Sprache der Release Notes
- Datei: `CLAUDE.md:83,105-107` gegen `CLAUDE.md:985-987`; `docs/HANDOVER.md:1033`; `.github/scripts/changelog_section.py:7-8`
- Kategorie: Wartbarkeit · P3 · **bestätigt**
- Nachweis: Z. 83 (wörtlich) "Alle README und Release Notes führen wir ab jetzt in diesen beiden Sprachen", Z. 105 "Release Notes: Englisch **und** Deutsch"; Z. 985 "Release Notes im Chat **nur auf Englisch** (Entscheid des Nutzers, 2026-11-08)", Z. 996 "(nur Englisch)". HANDOVER Z. 1033 Tabelle "Englisch und Deutsch"; HANDOVER Z. 849 "nur noch Englisch". Vermutlich gilt der spätere Entscheid (nur Englisch im Chat, CHANGELOG zweisprachig); Z. 105 ist nicht nachgeführt.
- Empfehlung: Z. 105 und HANDOVER-Tabelle auf "im Chat nur Englisch; Grundlage beide CHANGELOG" angleichen, nach Rückfrage. **Sofort: nein.**

### DOCS-18 Kleinigkeiten in Skripten
- Kategorie: Wartbarkeit · P3 · **bestätigt**
- `scripts/coverage_report.py:69-70`: Schritt läuft mit `if: !cancelled()`; scheitern die Tests vor dem Schreiben von `coverage.json`, endet das Skript mit 2 und färbt einen zweiten Schritt rot (doppelte Meldung, keine falsche Aussage).
- `scripts/make_sounds.py`, `make_diagrams.py`: kein `if __name__ == "__main__"` in `make_sounds.py` (Erzeugen beim Import); Ergebnis reproduzierbar (byte-gleich geprüft).
- `scripts/optimize_images.py:144`: überschreibt das Bild auch, wenn das Ergebnis grösser ist (der Rückfall "verlustfrei" kann grösser sein als die Eingabe); nicht gemessen, ob das vorkommt.
- `scripts/mutation_check.py`: `fork` nach dem Vorladen von pytest/Home Assistant (Z. 2890–2901) und danach ein Pool mit `fork`; falls ein vorgeladenes Modul Threads startet, ist `fork` heikel (Python warnt ab 3.12). Nicht beobachtet, **Verdacht**.
- **Sofort umsetzbar:** keiner nötig; optional `make_sounds.py` mit `main()` (verhaltensneutral).

## 3. Geprüft und in Ordnung

- Alle in CLAUDE.md genannten Testdateien, Suiten und fast alle Bezeichner existieren (maschinell, Ausnahmen in DOCS-6). `tests/test_security.py` `COMMANDS`/`VIEWER_COMMANDS`/`test_every_websocket_command_is_listed` wie beschrieben; `conftest.no_deprecated_home_assistant_use` vorhanden.
- Gezielt im Code: kein `hass.async_block_till_done()` in der Integration (nur Kommentare); kein `lambda` als Ziel von `async_call_later`/`async_track_*`; `state_reported`-Filter mit `callback` (`delivery.py:443`); keine `_attr_icon`/`icon`-Eigenschaft; veraltete Registry-Zugriffe nur in `devices.py`-Helfern; `find_spec`/`which` nur im Executor (`custom_sounds.py:166-168, 296-303`); Code-Hash PBKDF2-SHA256 120 000 Runden (`const.py:115`, `code.py:19`) wie im Handbuch; Handbuch-Zahlen Sperre 60/120/240/480/900 s, `RETURN_CONFIRM` 2 s, `OFFLINE_NOTIFY_GAP` 600 s, `HANDOVER_TIMEOUT` 3 s, `TEST_SECONDS` 60, `MAX_STEPS` 40, `GROUP_MAX_STEPS` 10, `GROUP_MAX_ROUNDS` 100, `MAX_HEALTHCHECKS` 5, "erster Schritt nach 8 s" (`start_budget` = 2·3+2) stimmen.
- `mutation_check.py`: Muster aller 1022 Zeilen genau einmal (bzw. `ALL_PLACES`), keine doppelten Namen, alle Testdateien da, Dauerdatei deckungsgleich, Rückgabecodes streng (0 → ÜBERSEHEN, 3/4/5 → KEIN TEST), Syntaxprüfung vor dem Lauf, Kopien statt Arbeitsverzeichnis, eindeutige mtime gegen veraltete `.pyc`.
- `changelog_section.py`: liefert 2.17.2 EN/DE, Fehlercode 1 für unbekannte Version, exakte Versionsabgrenzung.
- Gepinnte Action-SHAs entsprechen den genannten Tags. `permissions: contents: read` in tests/validate, `contents: write` nur im Badge-Lauf.
- `make_sounds.py`/`make_diagrams.py` erzeugen die ausgelieferten Dateien byte-gleich; `optimize_images.py`: keine PNG mit Transparenz in `docs/img` (die `convert("RGB")` verliert nichts).
- README: sieben Abzeichen, Knöpfe Marketplace/Handbuch, Kaffee unter den Abzeichen, Funktionen als Liste, `loading="lazy"` an allen Bildern ausser dem Hero, Abschnitt HomeKit – wie CLAUDE.md Z. 96–100 verlangt.
- Kein "ß" in den geprüften Dateien (Treffer nur in Regeltexten).

## 4. Messungen und Beobachtungen

- Grösse der Pflichtlektüre: 663 802 Bytes (DOCS-1).
- Testzahlen: 3345 bestanden, 6 übersprungen (Basislauf 2026.2, 83 s); 159 Panel-Suiten; 1022 Zeilen Mutationsprobe; 1875 `def test_`.
- **Beobachtung, kein Befund dieses Bereichs:** der Basislauf mit Home Assistant 2026.10.4 (`pytest314.log`) endet mit "3329 passed, 6 skipped, 16 errors", alle in `tests/test_sensor_history_recorder.py` (z. B. `test_signal_line_runs_to_now_with_the_current_value`). Ob Umgebung oder Code, nicht geprüft; an den Python-Bereich weitergeben.
