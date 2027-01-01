# CLAUDE.md – Alarmageddon

Anweisungen für Claude Code in diesem Repository. Zuerst `docs/HANDOVER.md`
(Stand, nächste Schritte, Zweisprachigkeit), dann vor jeder Arbeit lesen,
zusammen mit `docs/CONCEPT.md`, `docs/LEARNINGS.md` und `docs/DESIGN.md`.

Die Regeln sind aus Diegofuego871/ha-device-panel übernommen (Wunsch des
Nutzers, 2026-11-08) und auf Alarmageddon angepasst. Bei Fragen zum Vorgehen
dort nachsehen: ha-device-panel ist Vorbild in Aufbau, Arbeitsweise und
Design.

## Projekt

Home-Assistant-Integration (HACS, Domain `alarmageddon`): stellt eine
Alarmanlage als `alarm_control_panel`-Entität bereit. Einrichtung grafisch in
einem automatisch angelegten Seitenpanel: Sensorgruppen "Anwesend" und
"Abwesend" per Drag and Drop, frei konfigurierbare Alarmszenarien (Sirene,
Rollläden, Medien, kritische Push-Meldungen mit Aktionen), Wartungsübersicht
der Sensoren nach Bereich (Batterie, letzte Aktivität, Prognose) und
Überwachung nach dem Vorbild von Device Panel. Konzept: `docs/CONCEPT.md`,
Mockups: `docs/mockups/konzept-v1/`.

Feste Vorgaben des Nutzers (2026-11-08):

- **Mehrere Alarmanlagen pro HA:** ein Config Entry pro Alarmanlage, jede mit
  eigenem Gerät und eigener `alarm_control_panel`-Entität. Kein
  `single_config_entry`.
- **Apple HomeKit ist zentral:** Jede Alarmanlage muss sich über die
  HomeKit-Bridge von HA übergeben und dort steuern lassen. Zustände,
  unterstützte Funktionen und Code-Verhalten so wählen, dass HomeKit sie
  abbildet; Verhalten im HA-Quellcode (`homeassistant/components/homekit`)
  prüfen und mit Tests absichern, nicht annehmen.
- **Neutrale Texte (Vorgabe des Nutzers, 2026-11-14):** In Texten für Nutzer (Panel, Meldungen, README, Release Notes) nie davon
  ausgehen, dass jemand Apple Home oder ein bestimmtes Gerät hat. Apple Home nur als Beispiel ("zum Beispiel Apple Home"), der
  Abschnitt "Apple HomeKit" der README bleibt als Anleitung. Herstellernamen wie Sonos nicht in Texten, sondern "Medienplayer".
  Im Quelltext (Dienstaufrufe, Tests, Nachbau) sind sie erlaubt.
- **Modi frei wählbar (geändert 2026-11-08, vorher waren "Anwesend" und
  "Abwesend" immer da):** pro Alarmanlage "Anwesend", "Abwesend" und
  "Nacht" einzeln ein- und ausschaltbar, im Panel unter Konfiguration ›
  Anlage, mindestens einer. Standard: Anwesend und Abwesend an, Nacht aus.
  Den Modus, in dem die Anlage gerade scharf ist, kann man nicht abschalten.
- **Veröffentlichung über HACS:** alle Regeln von HACS und hassfest
  einhalten (siehe `docs/rules/hacs.md`).
- **Jede Funktechnik:** Alarmageddon arbeitet nur mit HA-Entitäten
  (`binary_sensor`, `sensor` für Batterie, `siren`, `cover` …) und ist damit
  unabhängig von der Technik. Der Nutzer selbst nutzt WLAN und Thread
  (Matter); Zigbee (ZHA, Zigbee2MQTT), Z-Wave, Bluetooth und andere müssen
  ebenso gehen. Angaben je Technik (Signal, "zuletzt gesehen",
  Koordinator-Ausfall) nur als Zusatz, wo verfügbar, nie als Voraussetzung.
- **Responsiv:** Das Panel nutzt einen Desktop-Monitor in der Breite gut
  aus (mehrspaltig, Kacheln füllen die Fläche, keine schmale Mittelspalte)
  und ist auf dem Handy in der Companion App ebenso gut bedienbar (Tippen
  statt Ziehen, grosse Trefferflächen, Blätter von unten, Safe-Area). Jede
  Ansicht wird auf Desktop und Handy (390 × 844) gebaut und geprüft. **Unterer Sicherheitsabstand (seit 1.189.1, Meldung des Nutzers
  2026-12-09):** nie `env(safe-area-inset-bottom)` direkt, immer `var(--ag-sb)`; das Panel setzt ihn auf 0, wenn Home Assistant das iframe schon über
  dem Home-Balken enden lässt (`hass-subpage` hält den Bereich frei, der dunkle Streifen ganz unten gehört HA und lässt sich aus dem iframe nicht
  nutzen; `alarmageddon-panel.js _checkSafeBottom`), sonst ginge der Platz doppelt verloren. Der Umweg aus 1.189.2 (das iframe über den Streifen von `hass-subpage` verlängern) wirkte am iPhone nicht und ist seit 2.0.0 entfernt; nie wieder an Rahmen von
  Home Assistant herumbauen, die es absichtlich so setzt (Recherche zuerst im Quelltext von `home-assistant/frontend`). Suite `safebottom-e2e.mjs` (iframe-Panel, `&iframe=1`).
- **Eigenes Panel (seit 2.0.0) und Hauptreiter in der Leiste (seit 2.1.0):** feste Vorgaben des Nutzers, wörtlich in `docs/rules/panel.md`.

## Sprache (Vorgabe des Nutzers, wörtlich)

> Die Integration soll grundsätzlich English sein, erkennt aber zusätzlich
> Deutsch, wenn HA so läuft.
> Alle README und Release Notes führen wir ab jetzt in diesen beiden Sprachen.
> Mockups sind grundsätzlich deutsch.

Umsetzung:

- Integration: Englisch ist die Grundsprache und der Rückfall. Deutsch, wenn
  HA auf `de`/`de-*` läuft (Panel: `hass.locale.language`; Server:
  `hass.config.language`). Jede andere Sprache bekommt Englisch.
- **Seit 2.41.0 (Entscheid des Nutzers 2026-12-24)** gibt es dazu Französisch, Italienisch, Spanisch und Russisch in Panel, Karten, Meldungen und HA-Texten; ein dort
  fehlender Text erscheint auf Englisch. README, Handbuch und CHANGELOG bleiben Englisch und Deutsch. Regeln und Fachwörter: `docs/rules/sprachen.md`.
- README: `README.md` (Englisch) und `README.de.md` (Deutsch), gleicher
  Aufbau, gegenseitig verlinkt, immer beide im selben Commit. Die README ist seit 1.141.0 (Wunsch des Nutzers 2026-12-04) ein Schaufenster: frecher Einstieg, GIF eines Alarms auf dem Plan mit
  Wiedergabe (`tests/panel/readme-hero.mjs`), Raster aller Funktionen, Sicherheit im Fokus, Vergleich mit Automationen, drei Schritte mit dem GIF des
  Assistenten (`readme-wizard.mjs`), Rundgang, ehrliche Grenzen, das Handbuch gross verlinkt; alle Einzelheiten stehen im Handbuch `docs/MANUAL.md` und `docs/MANUAL.de.md` (gleicher Aufbau, ein Test prüft es).
  Neue Einzelheiten gehören ins Handbuch, nicht in die README. **Seit 1.176.0 (Entscheid des Nutzers 2026-12-08: "übersichtlich und einladend", viele lesen sie
  in HACS in der Companion App)** gilt für den Aufbau: Logo, Titel, kurzer Einstieg, **seit 2.17.0 (Wunsch des Nutzers 2026-12-14, nach der Aufnahme in den Standard-Marketplace von HACS: "genau wie beim Device Panel")** der Knopf "Im Marketplace öffnen" (my.home-assistant `hacs_repository`), der Knopf "Handbuch" (keine interaktive Tour: Alarmageddon hat keine), sieben Abzeichen wie beim Device Panel (Marketplace Default, Release, Home Assistant ab `hacs.json`, aktive Installationen, Lizenz, Tests, Marketplace / hassfest) und der Kaffee-Knopf direkt darunter (2026-12-09 bis 2.16.0: höchstens drei Abzeichen, Kaffee am Schluss); die Zahl der Installationen schreibt der Workflow `badge-installs.yml` alle sechs Stunden (bis 2026-12-15 täglich; Wunsch des Nutzers) nach `badges/installs.json`, shields.io liest sie als Endpoint, nie direkt die Statistik von Home Assistant: über 700 KB, Timeout 408), Sprache, Hero-GIF, Funktionen als **Liste, nie als
  Tabelle mit mehreren Spalten** (HACS zeigt HTML-Tabellen am Handy breiter als den Bildschirm), drei Schritte mit den Knöpfen "In HACS öffnen" und "Integration
  hinzufügen" (my.home-assistant), jedes Bild ausser dem Hero-GIF mit `loading="lazy"`; der Knopf "Buy Me a Coffee" steht seit 2.17.0 wieder **unter den Abzeichen** (1.176.0 bis 2.16.0 am Schluss; `width`/`height` als Attribute, GitHub entfernt `style`); Schritt 1 der Installation nennt die Suche im Marketplace, das eigene Repository nur als Rückfall. HACS filtert HTML wie das Frontend von Home Assistant
  (`markdown-worker.ts`: `align` an `p`, `div`, `h1`-`h6`, `img` erlaubt, kein `style`); eine geänderte README vor dem Push am Handy so prüfen (Nachbau mit
  `marked` und `xss`, 390 px breit, nichts ragt hinaus).
- CHANGELOG: `CHANGELOG.md` (Englisch) und `CHANGELOG.de.md` (Deutsch),
  gleicher Aufbau nach Keep a Changelog (Added/Hinzugefügt, Changed/Geändert,
  Deprecated/Veraltet, Removed/Entfernt, Fixed/Behoben, Security/Sicherheit),
  immer beide im selben Commit.
- Release Notes: im Chat nur Englisch (Entscheid des Nutzers 2026-11-08, siehe "Git und Releases"; das Zitat oben nennt den ersten Wunsch,
  Englisch und Deutsch); CHANGELOG und README bleiben zweisprachig. Grundlage sind die Abschnitte aus beiden
  CHANGELOG-Dateien.
- Mockups: Deutsch, mit erfundenen Daten.
- Panel-Texte in `panel/strings.js`, Englisch und Deutsch mit denselben
  Schlüsseln; HA-Texte in `strings.json` = `translations/en.json` und
  `translations/de.json`. Kein Text fest im Code.
- **"Backup", nie "Sicherung" (Vorgabe des Nutzers, 2026-11-18):** Deutsch
  heisst es in Panel, HA-Texten, README und Handbuch durchgängig "das Backup",
  "Backup erstellen", "Backups anzeigen"; nie "Sicherung", "sichern",
  "gesichert" für ein Backup (`tests/test_translations.py -k backup`).
  "Sicherheit" ist etwas anderes. Code-Kommentare und frühere Einträge im
  CHANGELOG bleiben, wie sie sind.
- **"Verschlüsselt", nie "Hash" (Vorgabe des Nutzers, 2026-12-05, seit 1.144.0):** in Panel und HA-Texten heisst es, ein Code werde
  "verschlüsselt gespeichert" / "stored encrypted"; "Hash" ist für Endbenutzer nicht verständlich
  (`tests/test_translations.py -k never_say_hash`). README und Handbuch nennen im Abschnitt Sicherheit weiter die Technik ("Hash mit Salz").
- Kommunikation mit dem Nutzer: Deutsch, Schweizer Rechtschreibung (nie "ß",
  immer "ss"), präzise, ohne Füllwörter. Anführungszeichen: "".
- Code-Kommentare und Docstrings auf Deutsch. Kommentare erklären das Warum,
  nicht das Was.
- **Zeitangaben in Schweizer Zeit (Vorgabe des Nutzers, 2026-11-15):** Jede Uhrzeit, die dem Nutzer genannt wird (geplante CI-Prüfungen,
  Zeitpunkte aus Logs, Release-Zeiten), steht in Schweizer Zeit (`Europe/Zurich`: im Winter MEZ = UTC+1, im Sommer MESZ = UTC+2), nie in
  UTC. Bei `send_later` und geplanten Aufgaben die Zeit mit `[Europe/Zurich]` angeben und dem Nutzer die Schweizer Zeit nennen. Zeitstempel
  in Commits, Logs und Dateien bleiben unverändert.

## Arbeitsweise

- Vor grösseren UI-Änderungen Mockups bauen (HTML, gerendert als Bild,
  mehrere Varianten mit Empfehlung, Desktop und Handy). Der Nutzer
  entscheidet visuell. Ablage: `docs/mockups/<thema>-vN/` mit `README.md`,
  Bildern und Quelle unter `src/`.
- Bei Entscheidungen mit Verhaltensänderung oder Risiko nachfragen, mit
  Auswirkungen und Empfehlung. Kleine, klare Fehler direkt beheben.
- Nichts annehmen, was sich prüfen lässt: Code, HA-Quellcode, Tests.
- Screenshots, Mockups und Testdaten nur mit erfundenen Daten.
- Sicherheitsrelevantes (Tokens, Keys, Alarmcode) nie im Panel anzeigen und
  nie loggen.
- Andere Integrationen nie ohne ausdrücklichen Knopfdruck des Nutzers ändern.
  Szenario-Aktionen, die der Nutzer selbst eingerichtet hat, sind davon
  ausgenommen.

## Regeln je Thema (`docs/rules/`)

Die Regeln zu einzelnen Themen stehen wörtlich in eigenen Dateien (ausgelagert 2026-12-14, Review DOCS-1). **Vor Arbeit an einem Thema die
zugehörige Datei ganz lesen**; berührt eine Änderung mehrere Themen, alle zugehörigen. Eine neue Regel kommt in die Datei ihres Themas (nie
nur in den Kern); ein neues Thema bekommt eine eigene Datei und eine Zeile hier. `tests/test_rules_complete.py` prüft, dass kein Satz der
früheren `CLAUDE.md` (`docs/archive/CLAUDE-2026-12-14.md`) verloren geht und dass der Kern klein bleibt. Eine Regel nennt eine andere
bei ihrem Titel (etwa "Ladeanzeige bei Grafiken"); `grep -rn "Titel" CLAUDE.md docs/rules` findet sie.

- `docs/rules/sicherheit.md` (Sicherheit): immer bei Arbeit am Automaten (`controller.py`), am Ablauf (`workflow.py`), an Codes, an Tests der Sicherheit oder an der Mutationsprobe.
- `docs/rules/aktionen.md` (Aktionen und Ablauf): bei Arbeit an Schritten und Listen der Aktionen (`workflow.py`, `schemas.py`, `panel/actions.js`, `panel/xfer.js`).
- `docs/rules/routinen.md` (Routinen): bei Arbeit an Routinen.
- `docs/rules/meldungen.md` (Meldungen): bei Arbeit an Empfängergruppen, Meldungsarten und ihren Ausnahmen (`notify.py`, `recipient_groups.py`, `panel/notify.js`, `panel/groups.js`).
- `docs/rules/empfangspruefung.md` (Empfangsprüfung): bei Arbeit an der Empfangsprüfung.
- `docs/rules/ueberwachung.md` (Überwachung): bei Arbeit an der Überwachung, ihren Vorfällen oder der Sensoransicht der Überwachung.
- `docs/rules/kameras.md` (Kameras und PastVision): bei Arbeit an Kameras, ihren Bildern im Alarm, PastVision oder dem Film im Protokoll.
- `docs/rules/toene.md` (Eigene Töne): bei Arbeit an eigenen Tönen, ihrem Hochladen und Abspielen.
- `docs/rules/sensoren.md` (Sensoren): bei Arbeit an Empfang, Sensoransicht, Schlössern, Anzeigenamen oder Batterie.
- `docs/rules/codes.md` (Codes): bei Arbeit an Codes und am Optionsdialog.
- `docs/rules/selbsttest-healthcheck.md` (Selbsttest und HealthCheck): bei Arbeit am Selbsttest, an den HealthCheck-Diensten oder ihrem Protokoll.
- `docs/rules/backup.md` (Backup): bei Arbeit an Backups, Zurücksetzen, Aufräumen oder einer neuen Ablage.
- `docs/rules/plan.md` (Plan (Ansicht)): bei Arbeit an der Ansicht des Plans, der Plan-Karte oder der Wiedergabe eines Alarms.
- `docs/rules/plan-editor.md` (Plan-Editor): bei Arbeit am Plan-Editor.
- `docs/rules/plan-3d.md` (3D-Modell): bei Arbeit am 3D-Modell.
- `docs/rules/panel.md` (Panel): bei Arbeit am Rahmen des Panels, am Kopf, an der Übersicht, am Assistenten oder an der Akzentfarbe.
- `docs/rules/design.md` (Design): vor jeder sichtbaren Änderung am Panel.
- `docs/rules/sprachen.md` (Weitere Sprachen): bei jedem neuen oder geänderten Text und bei Beiträgen mit Übersetzungen.
- `docs/rules/server.md` (Home Assistant und Geschwindigkeit): beim Lesen von Registry-Daten, bei `ws_data` und beim Anheben der Testumgebungen.
- `docs/rules/hacs.md` (HACS und Quality Scale): bei Änderungen an Manifest, `hacs.json`, Workflows, Entitäten, Diensten oder Dialogen (Quality Scale).

## Regel: Ebenen einer Einstellung

- Eine Einstellung, die sich mehr als global ändern lässt, bekommt alle
  Ebenen zugleich, mit Anzeige der Herkunft, Zurücksetzen, Übersicht der
  eigenen Werte, Sicherung und Wiederherstellung und Tests. Nie nur einen
  Teil der Ebenen bauen und den Rest später nachreichen.
- Ebenen für Alarmageddon (Entscheid des Nutzers, 2026-11-08, ersetzt den
  früheren Entscheid für vier Ebenen): zwei Ebenen, Voreinstellung je
  Sensorart (global, für alle Anlagen) › eigener Wert pro Sensor (Wirksam:
  Sensor > Sensorart). Keine eigenen Ebenen für Alarmanlage und Bereich.

## Git und Releases

- Nur auf `main` pushen, keine weiteren Branches. Gilt auch, wenn die
  Session einen anderen Branch vorgibt. Liegt Arbeit auf einem anderen
  Branch, nach `main` bringen und den Branch löschen. Lehnt GitHub den Push
  auf `main` ab, über einen PR mergen und den Branch danach löschen. Remote-
  Branches löschen kann die Session nicht (403): dann den Nutzer bitten.
- `main` bekommt bis zu viermal täglich einen Commit des Workflows `badge-installs.yml` (`badges/installs.json`, "Badge: active installs"; Review 2026-12-14,
  DOCS-13): vor einem Push darum `git pull --rebase`; lehnt GitHub den Push nur deswegen ab, genügt das, ein PR ist dafür nicht nötig. Der
  Workflow startet nach seinem Push Tests und Prüfungen selbst, auch dieser Commit hat also eine CI; Ziel eines Release ist ein Commit mit grüner CI.
- Tags und Releases legt der Nutzer selbst an, immer mit Ziel `main`
  (Sessions können keine Tags pushen). Ob ein Tag existiert, prüft Claude auf
  GitHub unmittelbar vor jedem Push: Tags und Releases, mit und ohne
  "v"-Präfix.
- Korrekturen an einer Version, deren Tag noch nicht existiert, bleiben in
  derselben Version (CHANGELOG-Abschnitt ergänzen). Neue Funktionen
  bekommen eine neue Nummer, auch wenn die vorige noch keinen Tag hat; die
  vorige wird dann übersprungen.
- Nach jedem Push, der die Integration ändert (Code, Manifest, CHANGELOG),
  liefert Claude die Release-Angaben für den aktuellen Stand von `main`:
  - Version (wie in `manifest.json`), Tag und Titel `vX.Y.Z`
  - Ziel: `main` mit Commit-Hash
  - Vorabversion: **ja, jedes Release ist eine Vorabversion (Vorgabe des Nutzers, 2026-12-19, ersetzt "nein" vom 2026-11-22, gilt bis auf Widerruf)**:
    "Pre-release"-Haken setzen, nicht nachfragen, ausser der Nutzer sagt ausdrücklich, ein Release sei offiziell (dann gilt das für dieses). Die Release-Angaben
    nennen "Vorabversion: ja". Früher galt "ja" (Version 1.0.0 war die erste offizielle, Entscheid des Nutzers, 2026-11-10), vom 2026-11-22 bis 2026-12-18 "nein"
    (damals war Alarmageddon noch nicht im HACS-Marketplace; seit 2.17.0 ist es im Standard-Marketplace). Versionsnummern ohne a/b/rc-Suffix.
  - Release Notes im Chat **nur auf Englisch** (Entscheid des Nutzers,
    2026-11-08; CHANGELOG und README bleiben zweisprachig), als
    Markdown-Codeblock, beginnend mit `## X.Y.Z (JJJJ-MM-TT)`. Grundlage:
    `python3 .github/scripts/changelog_section.py X.Y.Z` (Englisch) und
    `python3 .github/scripts/changelog_section.py X.Y.Z de` (Deutsch).
  - **Offizielles Release nach Vorabversionen** (seit 2026-12-19 der Normalfall, wenn der Nutzer ein offizielles Release verlangt): Die Notes fassen alles seit
    dem letzten *offiziellen* Release zusammen, mit dem Satz "Includes the
    changes from X and Y" / "Enthält die Änderungen aus X und Y".
  - **Übersprungene Versionen:** Die Notes fassen alles seit dem letzten
    Release zusammen (Abschnitte zusammengeführt), mit demselben Satz.
- **Vorgabe des Nutzers (2026-11-08):** Immer wenn ein Release fertig ist und
  Claude auf den Nutzer wartet, gibt Claude die kompletten Release Notes
  (nur Englisch) seit dem letzten vom Nutzer veröffentlichten Tag
  aus, nicht nur die der letzten Version. Vorher auf GitHub prüfen, welches
  der letzte veröffentlichte Tag ist. Seit 2026-12-19 sind alle
  Releases Vorabversionen ("Vorabversion: ja"); die Notes fassen alles seit dem letzten Tag zusammen, nicht nur die der letzten Version.
- Im CHANGELOG (beide Sprachen) bleiben übersprungene Versionen mit eigenem
  Abschnitt stehen, mit dem Vermerk "Not released" / "Nicht veröffentlicht"
  und ohne Link-Fussnote.
- Veröffentlichte Tags nie ändern: Ist ein Release falsch, neue Version.

## Bei jeder funktionalen Änderung

1. Version in `manifest.json` erhöhen (SemVer: Patch für Fehler, Minor für
   Funktionen oder Verhaltensänderungen).
2. `PANEL_VERSION` in `const.py` erhöhen, sobald sich Dateien unter
   `panel/` ändern (Cache-Buster). Eine neue Datei unter `panel/` in die Liste `MODULES` in `panel/frame.js` eintragen (bis 2.0.0 in `panel/panel.html`) (seit 1.58.0
   lädt das Panel alle Module zugleich; `tests/test_panel_preload.py` prüft die Liste).
3. CHANGELOG-Eintrag in `CHANGELOG.md` und `CHANGELOG.de.md` inkl.
   Link-Fussnote.
4. README und Handbuch (`docs/MANUAL*.md`) EN und DE nachführen, bei jeder Lieferung (Vorgabe des Nutzers, 2026-11-11). Hat sich die Oberfläche sichtbar
   geändert, auch die Bilder neu erzeugen: `node tests/panel/readme-shots.mjs`, danach `python scripts/optimize_images.py` (nennt je Bild Verfahren
   und Abweichung; seit 1.89.0 verliert kein Bild mehr Farben, seit 1.90.0 zählt unter den passenden Verfahren die mittlere Abweichung, damit grosse
   Flächen nicht leicht die Farbe wechseln). Danach jedes Bild einzeln ansehen, nicht nur Stichproben (Vorgabe des Nutzers).
5. Sicherung und Wiederherstellung prüfen: Alles, was der Nutzer eingestellt
   hat (Zonen, Szenarien, Überwachung, Einstellungen pro Gerät), gehört in
   die Sicherung, mit Prüfung des Werts und Test. Laufzeitdaten nicht.
6. Prüfungen (siehe unten) und Tests laufen lassen.
7. `.pyc`/`__pycache__` nie committen.
8. Nach dem Push die Release-Angaben ausgeben (siehe "Git und Releases").
9. `docs/HANDOVER.md` nachführen (Stand, offene Punkte).
10. Quality Scale prüfen (siehe `docs/rules/hacs.md`, "Quality Scale"): betroffene Regeln eingehalten, `quality_scale.yaml` nachgeführt, Warnungen der Testabdeckung behoben;
    eine unvermeidbare Abweichung vorher mit dem Nutzer absprechen.

## Prüfungen vor jedem Commit

**Seit 2026-12-03 (Entscheid des Nutzers, "ja mach 1 & 3"; die volle Kette brauchte lokal über eine Stunde):** vor dem Commit laufen lokal nur die
schnellen Prüfungen (Pyflakes, Syntax der Panel-Dateien, JSON und Übersetzungen, kein "ß") und **gezielt** die Tests, Panel-Suiten und Zeilen der
Mutationsprobe, die zur Änderung gehören (dazu die Suiten, die dieselben Dateien berühren). Die volle Kette (beide Python-Umgebungen, alle
Panel-Suiten, ganze Mutationsprobe) läuft danach auf GitHub in parallelen Jobs (rund 10 bis 15 Minuten) und ist die verbindliche Prüfung: **ein Tag
wird erst nach grüner CI gesetzt**, Claude meldet das Ergebnis und bessert einen roten Lauf sofort nach. Die Mutationsprobe arbeitet seit
2026-12-14 nur in Wegwerfkopien unter einem temporären Ordner und ändert das Arbeitsverzeichnis nie (Abbrechen und Committen während des Laufs
schaden nicht mehr); ganz läuft sie lokal in rund 3 Minuten. Die volle Kette lokal nur noch, wenn der Nutzer es verlangt oder GitHub nicht
erreichbar ist.

Die Prüfungen im Einzelnen (lokal gezielt, in der CI vollständig), sobald der jeweilige Teil existiert:

- Python: `python -m pyflakes custom_components/alarmageddon/*.py`
- JSON gültig, `strings.json` identisch mit `translations/en.json`,
  `translations/de.json` mit denselben Schlüsseln
- `node --input-type=module --check < Datei` für alle Panel-Dateien
  (`node --check` allein findet in Modulen keine Syntaxfehler)
- kein "ß" in Code, Texten, README, CHANGELOG
- README und CHANGELOG EN/DE gleich aufgebaut (Test)
- `python -m pytest` in beiden Testumgebungen: Python 3.13 mit `pip install -r requirements_test.txt` (Home Assistant 2026.2.3) und Python 3.14 mit
  `pip install -r requirements_test_current.txt` (Home Assistant 2026.10.4)
- `python scripts/mutation_check.py` (Mutationsprobe der Sicherheitstests, siehe `docs/rules/sicherheit.md`, "Sicherheitstests"); keine Argumente, jeder Aufruf startet die Probe. In der CI laufen die Mutationsprobe in zwei und die Panel-Suiten in acht parallelen Teilen (seit 2026-12-14; 2026-12-03 bis 2.17.0 vier und sechs), die Python-Tests mit `-n auto` (`MUTATION_SHARD`, `PANEL_SHARD`, `.github/workflows/tests.yml`). **Seit 2.17.1 (Wunsch des Nutzers 2026-12-14, schnellere Prüfungen):** die Panel-Suiten laufen in acht Teilen, verteilt nach der gemessenen Dauer je Suite (`tests/panel/durations.json`, aus der CI; `run.mjs` prüft, dass jede Suite in genau einem Teil steht; nachführen mit `PANEL_DURATIONS=datei.json node run.mjs`, eine neue Suite ohne Messwert zählt mit dem Mittel). Mit `PANEL_JOBS=2 node run.mjs …` laufen Suiten gleichzeitig (Standard 1, die CI nimmt seit 2026-12-14 zwei: ein Teil rund 4 statt 8 Minuten; ein Fehler wird einmal allein wiederholt, bevor er zählt; `durations.json` nur aus einem Lauf mit einer Suite zugleich nachführen). **Mutationsprobe seit 2026-12-14 (Wunsch des Nutzers):** sie lädt pytest und Home Assistant einmal und spaltet je Zeile nur einen Prozess ab (fork; die Integration kommt nie vorgeladen, jede Zeile liest sie frisch aus ihrer Kopie), prüft so viele Zeilen gleichzeitig wie Kerne (`MUTATION_JOBS`, höchstens 4), jede in einer eigenen Kopie des Repos, und prüft vorher die Muster aller Zeilen und ob die Tests ohne Mutation bestehen ("Gegenprobe"); 1022 Zeilen lokal in rund 3 statt 25 Minuten, in der CI zwei Teile nach gemessener Dauer (`scripts/mutation_durations.json`, nachführen mit `MUTATION_DURATIONS=datei.json`). Ein eigenes Hilfsskript, das die Datei mit `importlib` lädt, trägt das Modul in `sys.modules` ein (die Prozesse der Kopien brauchen es). Abhängigkeiten installiert die CI mit uv (rund 20 statt 45 bis 95 s; `cache: pip` gibt es darum nicht mehr). Der Python-Job misst die Testabdeckung mit `COVERAGE_CORE=sysmon` (unter Python 3.13 machte der CTracer die Tests mit der Aufzeichnung 10- bis 15-mal langsamer, LEARNINGS); nie wieder entfernen, ohne die Dauer zu vergleichen.
- Panel-Tests mit HA-Nachbau und Playwright, je Sprache, Desktop und Handy
  (390 × 844), echte Klicks/Taps.

## Commit-Nachrichten

Kurze Betreffzeile mit Version ("0.2.0: …"), Liste der Änderungen, am Ende
die vom System vorgegebenen Co-Author-/Session-Zeilen.
