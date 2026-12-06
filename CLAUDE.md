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
  einhalten (siehe "HACS").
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
  Ansicht wird auf Desktop und Handy (390 × 844) gebaut und geprüft.

## Sprache (Vorgabe des Nutzers, wörtlich)

> Die Integration soll grundsätzlich English sein, erkennt aber zusätzlich
> Deutsch, wenn HA so läuft.
> Alle README und Release Notes führen wir ab jetzt in diesen beiden Sprachen.
> Mockups sind grundsätzlich deutsch.

Umsetzung:

- Integration: Englisch ist die Grundsprache und der Rückfall. Deutsch, wenn
  HA auf `de`/`de-*` läuft (Panel: `hass.locale.language`; Server:
  `hass.config.language`). Jede andere Sprache bekommt Englisch.
- README: `README.md` (Englisch) und `README.de.md` (Deutsch), gleicher
  Aufbau, gegenseitig verlinkt, immer beide im selben Commit. Die README ist seit 1.141.0 (Wunsch des Nutzers 2026-12-04) ein Schaufenster: frecher Einstieg, GIF eines Alarms auf dem Plan mit
  Wiedergabe (`tests/panel/readme-hero.mjs`), Raster aller Funktionen, Sicherheit im Fokus, Vergleich mit Automationen, drei Schritte mit dem GIF des
  Assistenten (`readme-wizard.mjs`), Rundgang, ehrliche Grenzen, das Handbuch gross verlinkt; alle Einzelheiten stehen im Handbuch `docs/MANUAL.md` und `docs/MANUAL.de.md` (gleicher Aufbau, ein Test prüft es).
  Neue Einzelheiten gehören ins Handbuch, nicht in die README. Direkt unter den Abzeichen steht in beiden READMEs der Knopf "Buy Me a Coffee"
  (Wunsch des Nutzers, 2026-11-18, Vorbild: Orphan Entity Cleaner in HACS; `width`/`height` als Attribute, GitHub entfernt `style`).
- CHANGELOG: `CHANGELOG.md` (Englisch) und `CHANGELOG.de.md` (Deutsch),
  gleicher Aufbau nach Keep a Changelog (Added/Hinzugefügt, Changed/Geändert,
  Deprecated/Veraltet, Removed/Entfernt, Fixed/Behoben, Security/Sicherheit),
  immer beide im selben Commit.
- Release Notes: Englisch **und** Deutsch (abweichend von ha-device-panel,
  wo sie nur Englisch sind). Grundlage sind die Abschnitte aus beiden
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

## Sicherheitsregeln (Alarmageddon)

- Eine Alarmanlage muss im Zweifel alarmieren, nicht schweigen. Fehler in
  einem Szenario-Schritt brechen die übrigen Schritte nicht ab.
- Deaktivieren stoppt immer alle laufenden Schritte und führt die
  Gegenaktionen aus, auch nach einem Neustart von HA mitten im Alarm.
- Kein Gerät darf den Ablauf der Alarmaktionen aufhalten: Jeder Aufruf wartet
  höchstens 10 Sekunden (`SERVICE_TIMEOUT` in `workflow.py`), dann geht der
  Ablauf weiter; Deaktivieren beendet hängende Aufrufe, auch solche, die
  Abbrüche ignorieren. Jeder neue Schritt im Ablauf braucht einen Test mit
  hängendem Gerät (`tests/test_action_hang.py`).
- Nichts, was beim Auslösen mitläuft, darf die Alarmaktionen aufhalten oder verhindern (seit 0.40.0): Zuhörer des
  Automaten werden einzeln aufgerufen (`controller._call_each`; die Alarmaktionen hängen als letzter Zuhörer an derselben
  Liste wie Protokoll, Aufzeichnung und Meldung), Meldungen gehen ohne Abwarten hinaus, die Ablage vor dem ersten Schritt
  wartet höchstens `SNAPSHOT_TIMEOUT`, Mitschreiben (Zeitachse, gespeicherter Stand) steht im `try`. Schritte, die etwas
  ausführen, laufen standardmässig weiter (seit 1.10.0; `workflow.step_waits`: nur mit `"wait": true` wartet der Ablauf,
  ältere Schritte ohne die Angabe warten wie bisher); ein Schritt, der nie von selbst endet (Ton "bis zum Deaktivieren"),
  wartet nie. Darüber wacht der
  Wächter (`workflow._watched`, `step_budget`, `start_budget`, `_check_started`, `_on_flow_done`): in `async_run` und
  `_execute` steht jedes `await` unter `self._watched(...)` (ein Test prüft das am Quelltext), jeder Schritttyp hat eine
  Grenze in `step_budget`. Jeder neue Zuhörer,
  jeder neue Schritt und alles, was vor dem ersten Schritt läuft, braucht einen Test "scheitert" und "hängt" in
  `tests/test_action_hang.py` und eine Zeile in `scripts/mutation_check.py`.
- Wie lange Sirene und Ton laufen, bestimmt allein der Nutzer (rechtlich wichtig: eine Sirene endet nach der gewählten Zeit).
  Nie eine feste Dauer in den Code schreiben. Die Dauer steht im Ablauf (Schritt "Warten", "Dauer" beim Ton), gilt genau und
  zählt ab dem ersten Start des Schritts, auch über Neuladen und Neustart (`workflow._remaining`). Die Grenzen des Wächters
  begrenzen nur Antwortzeiten und liegen immer über der eingestellten Zeit. Jede Änderung an Schritten mit Dauer braucht einen
  Test in `tests/test_duration.py`.
- Töne stellen den Lautsprecher nach dem Ende selbst zurück (seit 1.26.0, Standard an, je Schritt `restore`): Merken vorher
  (`workflow._remember`) und Zurückstellen danach (`_put_back`, auch wieder aus, wenn er aus war) sind nie ein Hindernis: jeder Aufruf
  steht unter den Grenzen, `step_budget` rechnet sie ein. Tests in `tests/test_tone_restore.py` (auch hängend und scheiternd), Zeilen
  in `scripts/mutation_check.py`.
- Aktionen beim Deaktivieren (seit 1.27.0, Schritt `dechime` und Liste `workflows_disarmed` je Modus): Sie laufen bei jedem Deaktivieren
  (`workflow._on_disarmed`, aus dem Alarm im Lauf der Aktionen nach dem Quittieren, `_end`), nie bei "Quittieren" und nie ohne scharfen
  Modus (`_mode_seen`). Sie sind Zusatz: Scharfschalten und Alarm beenden sie sofort, kein Gerät und kein Fehler hält den Alarm oder das
  Scharfschalten auf. Tests in `tests/test_disarmed_actions.py` und `tests/test_action_hang.py`, Zeilen in `scripts/mutation_check.py`.
- Rückgängig nach einer Zeit (seit 1.37.0, Schritt "Gerät schalten", `undo_after`): die Zeit bestimmt allein der Nutzer und zählt ab dem Aufruf, auch über
  Neuladen und Neustart (`run["undo"]`, `workflow._arm_undo`); Deaktivieren, Quittieren und das Ende eines Tests schalten sofort zurück
  (`_flush_undos`), der Gegendienst ist wie jeder Aufruf begrenzt. **Seit 1.142.0 (Code-Review 1.141.0, Entscheide des Nutzers 2026-12-04):** ein begonnener Gegendienst wird nie abgebrochen
  (`_undo_flights`, `asyncio.shield`; `_flush_undos` wartet auf ihn, bevor `_restore` zurückstellt), ein gehaltener Lauf nach dem Neustart überschreibt nie einen
  neuen (`_hold_undos`, `_adopt_undos`); "Warten, bis zurückgeschaltet" (`wait_undo`, nur mit `wait` und `undo_after`, sonst beim Einlesen entfernt) wartet
  auf den Gegendienst, auch über Neustart (`_await_undo`, `step_budget`); im Panel Reiterleiste "Gleichzeitig / Bis eingeschaltet / Bis ausgeschaltet" (seit 1.142.1 mit Symbolen und "Gleichzeitig" statt "Nebenher", Wunsch des Nutzers 2026-12-05; ebenso Symbole in "Wie lange wiederholen?" der Gruppe, Klasse `ag-wseg`) und die Pille nennt,
  worauf gewartet wird (Suite `groupwait-e2e.mjs`). **Seit 1.144.0 (Durchsicht des Ablaufs 2026-12-05):** der Gegendienst wird auch vorgemerkt, wenn der Aufruf
  zu spät antwortet oder einen Fehler meldet (`workflow._action`, `except`: das Gerät kann trotzdem geschaltet haben; bis 1.143.0 blieb es dann an), ausser bei
  `toggle` (ob es geschaltet hat, ist unbekannt); der Schritt gilt weiter als gescheitert und wartet nie (Tests `-k "too_late or late_device or failed_is_never"`).
  Wer einen Aufruf vor `_plan_undo` einfügt, merkt den Gegendienst auch im Fehlerfall vor. Tests in `tests/test_undo_after.py`, Zeilen in `scripts/mutation_check.py`.
- Deaktivieren per Push-Aktion ist standardmässig aus.
- Automatische Sicherung (seit 1.47.0, `backup.async_run_auto_backup`): Standard an und wöchentlich (Entscheid des Nutzers, 2026-11-16); höchstens `AUTO_BACKUP_KEEP` automatische neben `MAX_BACKUPS` eigenen; sie ist Zusatz und wirft nie einen Fehler (ein Fehler steht im Log, die Anlagen laufen weiter); Codes sind nie enthalten. Tests in `tests/test_auto_backup.py`, Zeilen in `scripts/mutation_check.py`.
- Routinen (seit 1.44.0, `routines.py`, ersetzen den Zeitplan; Entscheid des Nutzers, 2026-11-16): Eine Routine schaltet die Anlage nach Zeit oder
  wenn Geräte von HA etwas tun. Sie läuft nur bei einem **echten Wechsel** zwischen zwei bekannten Zuständen und neu erfüllter Bedingung (nie im
  Dauerzustand, nie nach einem Neustart, nie bei der Rückkehr aus "nicht verfügbar" oder "unbekannt": ein Funkabriss schaltet die Anlage nie).
  Der Zustand der Anlage beim Auslösen muss zu den gewählten Zuständen der Routine gehören, sonst wird übersprungen und protokolliert
  (`routine_skipped`). Scharfschalten gilt nie bei Eingangsverzögerung oder Alarm (Schema und Laufzeit prüfen es unabhängig). **Jeder Zustand ausser "Anlage deaktiviert"** braucht `unsafe` (Bestätigung "Ich habe das verstanden") in der Routine, für Deaktivieren und Scharfschalten (Entscheid des Nutzers, 2026-11-16, ersetzt "nur Deaktivieren"): neue Routinen starten nur mit "Anlage deaktiviert", im Panel sind die anderen Zustände bis zur Bestätigung gesperrt, der Server prüft neue und geänderte Routinen streng (`routines.check_routines`, `known`); unveränderte Routinen aus dem Bestand und Sicherungen gelten weiter und tragen "Bestätigung fehlt". Kein zusätzlicher Schalter der Anlage;
  Deaktivieren in anderen Zuständen trägt im Panel die Marke "Umgeht den Code". Eine Routine löst nie eine andere aus (Entitäten von Alarmageddon sind als Auslöser
  abgelehnt), je Routine gilt eine Sperre von `ROUTINE_COOLDOWN` Sekunden. Jede dieser Bedingungen hat einen Test in `tests/test_routines.py`
  und eine Zeile in `scripts/mutation_check.py`. **Zeitumstellung (seit 1.94.0, Wunsch des Nutzers 2026-11-28):** eine Uhrzeit des Zeitplans läuft je Kalendertag in Ortszeit nur einmal (`RoutineEngine._ran`: im Herbst kommt die Stunde 02:00 bis 03:00 zweimal, die Sperre von `ROUTINE_COOLDOWN` deckt eine Stunde Abstand nicht ab); im Frühling holt die Minutenuhr (`_on_tick`) Uhrzeiten und Zeitfenster der ausgefallenen Stunde um 03:00 nach, aber nur bei einem Sprung der UTC-Verschiebung vorwärts und nie nach einem Start. Tests `tests/test_routines_dst.py` (Europe/Zurich), Zeilen "Routine: … Zeitumstellung" in `scripts/mutation_check.py`. Neue Bedingungsarten oder Geräte-Domänen (`LEAF_STATES`) ergänzen die parametrisierten
  Prüfungen `test_save_routines_rejects_invalid` und die Suite `routines-e2e.mjs`.
- Empfängergruppen (seit 1.100.0, `recipient_groups.py`, `panel/groups.js`; Wunsch und Entscheide des Nutzers vom 2026-11-29, Mockup `benachrichtigungsgruppen-v1`): mehrere Benachrichtigungsdienste unter einem Namen, ein eigener Dienst `notify.<name>` (nie die Gruppen der Helfer von Home Assistant: sie bestehen aus Entitäten, `mobile_app` bietet nur den Dienst `notify.mobile_app_*`). **Jedes Mitglied wird einzeln und mit eigenem Zeitlimit (`GROUP_SEND_TIMEOUT`) aufgerufen, ein Fehler hält nie die übrigen auf**; Titel, Nachricht und `data` gehen unverändert weiter (kritische Meldungen, Aktionsknöpfe); nie eine Schleife (keine Gruppe in einer Gruppe, `_STACK` fängt den Rückweg über fremde Dienste); nie ein fremder Dienst überschrieben (Name vergeben: abgelehnt, beim Start unangemeldet); der Name ist nach dem Anlegen fest (er ist der Dienstname). Gruppen von Home Assistant (`notify: platform: group`) nur lesbar über eine interne Schnittstelle mit `try`, Marke "Home Assistant" (nie "YAML": die Herkunft ist nicht sicher bekannt). Teil des Backups und von "Gemeinsame Daten zurücksetzen". Der Selbsttest prüft die Mitglieder verwendeter Gruppen, auch von Home Assistant und verschachtelt (seit 1.101.0, `selftest.check_groups`, nur lesen, nie ein Dienst); eine Gruppe von Home Assistant als Mitglied wird im Formular in ihre Handys aufgelöst (Stand von jetzt, oranger Hinweis, `groups.js _addMember`), eine Gruppe von Alarmageddon bleibt als Mitglied verboten. Kein Modul des Panels importiert ein anderes statisch (`import ... from`): immer `await import(`./x.js${V}`)` (Test `test_panel_preload.py`). Panel: Kapitel ganz oben unter Konfiguration › Meldungen (Klasse `ag-grpchap`, die Suiten der Meldungen schliessen es aus), ein Fenster für Liste und eines für Formular, im Assistenten nur eine Zeile mit Knopf (kein zweiter Editor). Tests `tests/test_recipient_groups.py`, Suite `groupsui-e2e.mjs`, Zeilen "Empfängergruppe" in `scripts/mutation_check.py`; jeder neue WS-Befehl steht in `COMMANDS` von `tests/test_security.py`.
- Empfangsprüfung (seit 1.102.0, `delivery.py`, `delivery_schedule.py`, `delivery_log.py`, `panel/delivery.js`, `panel/groups.js`; Wunsch und Entscheide des Nutzers vom 2026-11-29, Mockup `empfangspruefung-v1`): prüft je Empfängergruppe (auch von Home Assistant), ob Meldungen bei jedem Handy ankommen. **Drei Stufen**, einzeln schaltbar (mindestens eine): 1 stiller Befehl `request_location_update` (Bestätigung: Änderung einer Entität des Geräts), 2 Meldung mit Bild von eigener Adresse (`DeliveryProbeView`: Laden des Bildes bestätigt; passiv, ohne Banner und Ton, aber **im Mitteilungszentrum sichtbar** (am iPhone des Nutzers gesehen 2026-11-30, die frühere Annahme "nie sichtbar" war falsch); am Ende ersetzt eine leise Meldung unter demselben Tag (`_finish_messages`; der Tag ist je Gruppe und Gerät fest, ein Hash, nie ein Name, damit auch die Meldungen der nächsten Prüfung ersetzen statt sich zu sammeln; eine neue Prüfung beendet das späte Abräumen der vorigen, `_stop_later`; ohne Bild und Knopf, Entscheid des Nutzers 2026-11-30: iOS führt `clear_notification` oft nicht aus, so bleibt höchstens eine Meldung je Handy, ohne Schalter), danach abgeräumt, sofort und noch zweimal später (`CLEAR_AGAIN`), ob das Handy es zulässt, entscheidet iOS (eine zugestellte Meldung lässt sich auf iOS nicht von selbst ablaufen lassen); Stufe 1 klappt am iPhone oft nur bei geöffneter App), 3 Push-Meldung mit der Push-Aktion "Habe ich erhalten" (nie "Taste"). **Nur nach Zeitplan** (nie beim Scharfschalten, Standard aus; Rhythmus minütlich, stündlich, täglich (mit Zahl: "alle 5 Minuten", "alle 3 Tage"), wöchentlich, monatlich, alle 3 Monate, Standard monatlich/Sonntag/10:00; Wochentag und Uhrzeit erscheinen nur, wo sie wirken, Formular Variante B (Beschriftung rechtsbündig dicht vor dem Feld, Felder 176 px, Zahlfelder 72 px übereinander; die Uhrzeit ist ein schmales Feld (72 px, gleich breit wie die Zahlfelder): auf Touch zeigt `.ag-dl-timev` den Wert, das echte `input[type=time]` liegt unsichtbar darüber, weil iOS sein Zeitfeld zentriert und nicht gestalten lässt, am Computer das echte Feld); nie nachgeholt nach `DELIVERY_MAX_LATE`; Einschalten beginnt den Zeitplan jetzt). **Expertenmodus (seit 1.108.0, Wunsch des Nutzers 2026-11-30):** Schalter unten links in der Fusszeile des Formulars; eigene Wartezeiten (`wait_after`, 1 Minute bis 14 Tage) ersetzen den Wartetext der Pfeile, nach der letzten Stufe "von vorne beginnen" (nur mit Wiederholung); die Anzahl der Wiederholungen gibt es nur dort, sonst immer 20 (`repeat_count`); passt etwas nicht in die Frist, rote Meldung und gesperrtes Speichern, **nie still kürzen** (`expert_problem`, Server und Panel rechnen gleich). Tests `test_delivery_schedule.py -k expert`, Zeilen "Expertenmodus" in `scripts/mutation_check.py`. **Frist "Ausfall gilt nach"** (1 Minute bis 14 Tage, Standard 3 Stunden) zählt ab Prüfbeginn (ohne die Wartezeit auf einen freien Platz zum Senden, seit 1.142.0; `sent[stage]` erst nach dem Senden), die festen Wartezeiten der Stufen (`DELIVERY_STAGE_WAIT`) werden auf die Restfrist gekürzt (nie ein Widerspruch bei kurzer Frist); **Wiederholung** der leisen Stufen: Schalter und Anzahl (`repeat`), der Abstand immer automatisch und gleichmässig über die Frist verteilt (Frist geteilt durch Anzahl + 1, nie unter 30 Sekunden, `retry_interval`; Runde k beginnt bei k Abständen ab Prüfbeginn, nie nach dem Ende der vorigen), die Wartezeiten der Stufen sind Anteile einer Runde (`DELIVERY_STAGE_SHARE` 25/25/50 %, `stage_waits`; ohne Wiederholung die Frist; Entscheid des Nutzers 2026-11-30), die Push-Aktion mit Ton geht nur einmal hinaus. Das Fenster des Selbsttests trägt unter "Was prüft der Selbsttest?" die Kachel "Empfangsprüfung" (`selftest._deliveryTile`, Wunsch des Nutzers 2026-11-30: auf einen Blick aus/in Ordnung/keine Bestätigung/läuft, runder Pfeil zu den Gruppen, nur mit mindestens einer Gruppe, Suite `stdelivery-e2e.mjs`). Ein Gerät ohne Bestätigung bis zur Frist ist ein Befund des Selbsttests (`delivery_failed`, `delivery_overdue`; HealthCheck meldet wie bei jedem Befund, Selbsttest liest nur und startet nie eine Prüfung); die Meldung dazu hat eine **eigene Meldungsart `delivery`** (Wartungsmeldung mit eigener Karte, Schalter, Empfängern und Text; `selftest._report` sendet Befunde mit `DELIVERY_CODES` unter dieser Art, nie unter "selftest"; Wunsch des Nutzers 2026-11-29). Das Formular zeigt die Zeitleiste `_flowHtml` (rechnet wie `_check_member`) und den aufklappbaren Text "Was ist die Empfangsprüfung?" (`dlAbout`); der Verlauf ist eine Unterklasse der Sensoransicht (`DeliveryView extends SensorView`, wie `HealthLogView`: nie wieder eigene Bausteine bauen). Dienste ausser `notify.mobile_app_*` sind "nicht prüfbar", nie ein Fehler. **Sicherheit:** die Bild-Adresse trägt einen Code je Prüfung und Gerät (nicht erratbar, gilt nur während der Prüfung und erst nach dem Senden von Stufe 2, liefert immer ein echtes PNG, auch bei unbekanntem Code); nie Code, Adresse, Kennung der Push-Aktion oder Text einer Ausnahme in Log, Meldung, Antwort, Protokoll oder Backup; die Bestätigungen sind Ereignisse, die jeder angemeldete Nutzer auslösen könnte ("dieses Gerät antwortet", nicht mehr). **Haltung:** nichts hält Alarm, Scharfschalten oder eine Aktion auf (Hintergrundaufgaben, `SEND_TIMEOUT`, jedes Gerät einzeln mit `try`, `MAX_PARALLEL`); der Zeitplan steht im `try`. WS-Befehle `save_delivery`, `test_delivery`, `stop_delivery`, `delivery_history` (nur Administratoren, in `COMMANDS`). Einstellungen im Backup (`settings.delivery`) und in "Gemeinsame Daten zurücksetzen"; Stand und Protokoll sind Laufzeit (Ablagen `DELIVERY_STORE_KEY`, `DELIVERY_LOG_STORE_KEY`, in `async_erase_shared_history`); ein entfernte Gruppe nimmt alles mit (`async_forget`). **Panel:** Liste der Gruppen mit Statuszeile, Knöpfe in der Reihenfolge wie beim HealthCheck (seit 1.111.0, Wunsch des Nutzers 2026-11-30): Verlauf ganz links, Test (grünes Häkchen, `data-grp="dl-test"`, beim Lauf der rote Stopp; im Kopf des Verlaufs ebenso, nie ein Play-Symbol), Stift, Papierkorb (auch bei HA-Gruppen: Formular nur mit der Prüfung), Kontrollkästchen "Nicht verwendete Gruppen anzeigen" (nur HA-Gruppen, eigene immer sichtbar, Standard aus); Fenster `#ag-dlview` mit den Reitern Verlauf, Bestätigungszeit, Gerät (nie Adresse oder Schlüssel; nur Name und Dienst zum Kopieren). Ein neuer Titel einer Meldung beginnt mit einem Emoji (`test_every_default_title_starts_with_an_emoji`). **Nicht am iPhone geprüft:** Stufe 3, die leise Form von Stufe 2 und `clear_notification`; Android ungetestet (im Handbuch und CHANGELOG so vermerkt). Tests `tests/test_delivery.py`, `tests/test_delivery_schedule.py`, `tests/test_delivery_api.py`, Suite `delivery-e2e.mjs`, Zeilen "Empfangsprüfung" in `scripts/mutation_check.py`. `state_reported` verlangt in Home Assistant einen mit `@callback` markierten Filter.
- Überwachung (seit 1.48.0, `monitor.py`; Entscheid des Nutzers, 2026-11-16): Regeln für Messwerte und Ja/Nein-Sensoren, **unabhängig vom Alarm, nie Sirene oder Alarm**; Standard **aus** (Anlage › Modi, `monitor_enabled`). Ein Sensor, der nichts liefert (nicht verfügbar, unbekannt, keine Zahl), zählt nie: er löst nichts aus, beendet nichts und setzt eine laufende Dauer zurück (ein Funkabriss meldet nie "wieder in Ordnung"). Eine laufende Regel meldet sich nach Neuladen und Neustart nicht erneut (`hass.data[DATA_MONITOR]`, Store). Schritte nur Push, Gerät schalten, Warten; jeder Aufruf höchstens `SERVICE_TIMEOUT`, ein Fehler bricht nie die übrigen ab, jede Regel läuft in eigener Aufgabe. Der Test-Knopf an einem Schritt (seit 1.57.0, WS `test_monitor_step`, `async_test_step`) führt nur diesen Schritt einmal aus: nur Administratoren, Meldung mit Testtitel, Gerät höchstens `SERVICE_TIMEOUT`, "Warten" nicht testbar, nie Alarm oder Sirene. Messwert-Sensoren (`monitor_sensors`) sind eine eigene Liste, nie in Zonen oder `all_sensors()`, in der Tabelle ausgegraut und nur bei eingeschalteter Überwachung sichtbar. Jede dieser Bedingungen hat einen Test in `tests/test_monitor.py` und eine Zeile in `scripts/mutation_check.py`; neue Bedingungsarten oder Schritte ergänzen `BAD_RULES` und `tests/panel/suites/monitor-e2e.mjs`. **Mehrere Sensoren auf einmal (seit 1.146.0, Wunsch des Nutzers 2026-12-05):** die Auswahl für eine Bedingung ohne Sensor ("Messwert", "Gerätezustand") ist eine Liste zum Ankreuzen (`monitor.js pick.multi`, `mon-check`, `_chooseMany`: jeder angekreuzte Sensor eine eigene Bedingung direkt nach der offenen, in der Reihenfolge des Ankreuzens; `_pickRoom` begrenzt auf `MAX_LEAVES`, weitere Zeilen sind dann gesperrt mit Hinweis; `_pickRefresh` zeichnet nur Liste und Knopf neu); eine Bedingung mit Sensor tauscht wie bisher mit einem Tipp (`mon-choose`). Suite `monpick-e2e.mjs`.
- Scharfschalten per Push-Knopf (seit 1.18.0, Meldung "Scharfschalten nicht möglich": "Erneut versuchen", "Trotzdem scharf
  schalten") ist standardmässig an (Entscheid des Nutzers, 2026-11-12). Die Knöpfe wirken nur bei deaktivierter Anlage, eine
  Stunde lang (`ARM_BUTTONS_VALID`), nur vom Handy eines Empfängers dieser Meldung, für den Modus des gescheiterten Versuchs
  (nie aus dem Ereignis des Handys) und ohne Code. Jede dieser Bedingungen hat einen Test in `tests/test_arm_buttons.py`
  und eine Zeile in `scripts/mutation_check.py`.
- Eigene Töne (seit 1.39.0, `custom_sounds.py`): Hochladen nur für Administratoren; das Format kommt aus den ersten Bytes (`sniff`), nie aus
  der Endung; Nicht-WAV nur über PyAV (`av`) oder das Programm ffmpeg, beide in einem eigenen Prozess (nie im Prozess von Home Assistant: eine kaputte Datei darf nur den Wandler abstürzen lassen) mit fest vorgegebenem Format, Zeitgrenze und Länge `MAX_CUSTOM_SECONDS`; Grenzen für Anzahl, Grösse,
  Länge, Abtastrate stehen in `const.py`. Fehlt die Datei eines eigenen Tons, spielt der Schritt den Standardton seiner Art (`workflow._sound`):
  ein Alarm darf nie stumm bleiben. Der Wächter rechnet für eigene Töne mit `MAX_CUSTOM_SECONDS`. Tests in `tests/test_custom_sounds.py`,
  Zeilen in `scripts/mutation_check.py`; Sicherungen tragen die Töne und prüfen sie beim Zurückholen (`valid_backup_sounds`).
- Empfang (seit 1.41.0, `reception.py`): Der Nutzer sieht nur Wert und Verlauf, nie Empfänger, Proxy oder Technik (Vorgabe des Nutzers, 2026-11-15). Bei Bluetooth
  zählt der stärkste Empfänger, der bisherige bleibt bis `BLE_KEEP_DB` dB Unterschied (kein Hin und Her); ungültige Werte (0 dBm) und veraltete Empfänger
  zählen nie. Interne Schnittstellen von HA und ZHA sind mit `try` gelesen: fehlt etwas, bleibt der Wert leer, nie ein Fehler in der Liste. Ausgefallene
  Geräte werden nicht aufgezeichnet. Thread (seit 1.42.0): stärkster Nachbar der Matter-Nachbartabelle, nicht erreichbares Gerät ohne Wert. **Ein Gerät ohne Wert oder mit einer werfenden Schnittstelle hält nie die Übersicht auf** (Vorfall im Device Panel, Issue 6, 2026-11-25: ein Vergleich mit `None` liess die Aktualisierung aller Sensoren scheitern; wir vergleichen Empfangswerte nirgends mit Grenzen, jeder Wert wird vorher auf `None` geprüft, das Panel rechnet mit `?? NaN`). Tests in `tests/test_reception.py` (`-k one_device_without`, `-k failing_zha`), Zeilen in `scripts/mutation_check.py`.
- Aktions-Gruppe (seit 1.59.0, Schritt `group`; Entscheide des Nutzers, 2026-11-17): wiederholt ihre Schritte eine Anzahl Durchläufe, für eine Dauer oder
  bis deaktiviert wird (`mode`: `count`, `duration`, `until_disarmed`). In allen Listen der Aktionen (nicht in der Überwachung), mit den Schritten, die dort
  erlaubt sind (`schemas._valid_group` prüft die Schritte mit der Prüfung ihrer Liste); "bis deaktiviert" nur im Ablauf des Alarms; nie eine Gruppe in der
  Gruppe, nie "Quittieren" darin; `undo_after` in einer Gruppe (seit 1.60.0, Entscheid des Nutzers): je Gerät nur ein vorgemerkter Gegendienst, jede Runde
  ersetzt den der vorigen (`workflow._plan_undo`, `_IN_GROUP`), nie eine Liste, die mit den Runden wächst; höchstens `GROUP_MAX_STEPS` Schritte, sie zählen zu `MAX_STEPS` (`schemas.step_list`). "wait" wie bei den
  anderen Schritten (Standard: läuft nebenher); "bis deaktiviert" wartet nie (`workflow.step_waits`). Jeder Schritt der Gruppe steht unter denselben Grenzen
  wie im Ablauf (`workflow._group`: `_watched` je abgewartetem Schritt, ein Fehler bricht nie die übrigen ab); jede Runde dauert mindestens `GROUP_MIN_ROUND`
  Sekunden (nie eine Schleife ohne Pause). **Je Stelle höchstens eine laufende Kopie** eines Schritts, der nebenher läuft (seit 1.141.0): in `duration` und `until_disarmed`
  merkt eine Runde ihn vor, solange er läuft, und er startet direkt nach seinem Ende wieder (seit 1.145.0, Entscheid des Nutzers 2026-12-05: `again`, `_repeat`, in
  derselben Aufgabe, höchstens einer vorgemerkt, nie nach dem Ende der Gruppe, `alive`; bis 1.144.0 fiel er aus, ein Ton so lang wie die Runde spielte nur jede zweite);
  in `count` wartet die Runde auf die Kopie der vorigen (seit 1.142.0, Entscheid des Nutzers 2026-12-04: jeder Schritt
  genau N mal), ausser einem Ton, der nie endet (einmal). Das Panel zeigt an jeder Karte einer Gruppe, die nebenher länger läuft als die kürzeste Runde (`groupRound`),
  einen orangen Hinweis mit "Auf das Ende warten"; gesperrt wird nichts. An der Gruppe selbst stehen seit 1.145.0 zwei Hinweise (`actions.js _groupOwnNotes`, `groupWaitSum`,
  Klasse `ag-wf-gown`): in ihr wartet nichts (sie wiederholt jede Sekunde, eine Meldung darin geht jede Sekunde hinaus; Knopf "Warten hinzufügen") und "Dauer" kürzer als
  eine Runde (sie läuft einmal ganz durch). Tests in `tests/test_duration.py`. Die Dauer bestimmt der Nutzer und zählt ab dem ersten Start, auch über Neuladen und Neustart; eine Runde beginnt
  nur, wenn sie noch ganz in die Zeit passt (nie länger als eingestellt, nie Ende mitten in der Runde). Nach einem Neustart mitten im Alarm läuft "bis
  deaktiviert" wieder an (`run["endless"]`, `_resume_endless`), nie doppelt; eine abgewartete Gruppe mit Anzahl macht mit den restlichen Runden weiter
  (`run["group"]`); eine Gruppe nebenher mit Anzahl oder Dauer ebenso mit ihrem Rest (seit 1.145.0: Vermerk `run["groups"]` mit `round` oder `until`, `_note_group`,
  `_resume_groups`; ohne Vermerk oder mit geändertem Schritt startet nichts, "nicht raten"). **Der gespeicherte Schritt wird nach einem Neustart wieder ausgeführt:** was
  nebenher läuft und eine Dauer hat (Ton, Gruppe), behält darum seinen Vermerk und spielt nur den Rest (`_note_tone` gibt den Schritt mit der Restdauer zurück, None wenn
  sie um ist; bis 1.144.0 spielte ein Ton am gespeicherten Schritt seine ganze Dauer noch einmal). Jeder neue Schritt mit Dauer, der nebenher laufen kann, braucht dafür einen Test. Wer Schritte einer Liste durchsucht (Meldung vorhanden, Empfänger, Lautsprecher, Geräte zum Zurückstellen), nimmt die Schritte der
  Gruppen mit (`workflow.flat_steps`, `notify._with_groups`, `step_entities`). Panel: Variante B, Rahmen in der Farbe der Liste (`--z`), die Liste in einer
  Gruppe ist eine Liste wie die anderen (`data-zone="<Liste>:<Stelle>"`, `actions.js baseZone/groupIndex`); wandert eine Gruppe in einen anderen Bereich,
  fallen ungültige Aktionen erst nach einer Rückfrage weg (`_moveAcross`). Tests in `tests/test_group.py` und `tests/test_action_hang.py`, Suite
  `group-e2e.mjs`, Zeilen "Aktions-Gruppe" in `scripts/mutation_check.py`. Jede neue Schrittart ergänzt `GROUP_EXCLUDED` oder ist in Gruppen erlaubt (Test).
- Aktion verschieben oder kopieren (seit 1.85.0, Wunsch und Entscheide des Nutzers vom 2026-11-23, Mockups `aktion-verschieben-v1`/`-v2`): Knopf (`data-wf="xfer"`, Symbol `fileMove`) zwischen "Duplizieren" und "Löschen"; "Duplizieren" bleibt. Das Fenster (`panel/xfer.js`, `#ag-xfer`) rechnet nichts selbst, es fragt `ActionsUi`: Phasen `xfPhases(trigger)` (Verzögerungen nur mit Zeit, "Immer aktiv" nie scharf, wie die Ansicht und der Filter "Phase"), erlaubte Stellen nur nach `_zoneKinds` (dieselben Regeln wie beim Ziehen), Kapazität `xfFull`. Die Stelle zählt vor dem Entfernen (Einfügepunkt zwischen den Aktionen); die Stellen neben der Aktion selbst gelten nur fürs Kopieren. `_relocate` ändert nur den Entwurf, springt zur Aktion (`_lineEl`, nach dem Zeichnen, auch in einen anderen Modus, ein Filter "Phase" gibt sie frei), hebt sie hervor (`ag-flash`) und liefert `undo` (gilt nur, solange `_rev` und der Entwurf unverändert sind). Eine Gruppe in einen anderen Bereich fragt wie beim Ziehen (`_confirmGroupMove`). Nie in der Überwachung. Die Meldung mit Knopf (`host._toast(text, { label, run })`) steht über der festen Fusszeile. Suite `xfer-e2e.mjs`; eine neue Schrittart mit eigener erlaubter Liste braucht dort nichts, sie folgt `_zoneKinds`.
- Feste Meldungen im Reiter Aktionen (seit 1.62.0, Wunsch und Entscheide des Nutzers vom 2026-11-17): "Scharf geschaltet", "Deaktiviert",
  "Eingangsverzögerung" und "Stiller Alarm" gehören zum Ablauf einer Anlage, je Auslöser (`CONF_EVENT_NOTIFY[auslöser][art]`, `EVENT_NOTICE_SCHEMA`,
  `valid_event_notify`; für "Immer aktiv" nur "Stiller Alarm", `EVENT_NOTIFY_ALWAYS`). Sie sind feste Elemente wie "Alarm endet": immer da, ein/aus,
  eigener Text (leer = Standardtext; bleibt vom eigenen Text nichts übrig, gilt ebenfalls der Standardtext), Empfänger (leer = Standard-Empfänger),
  kritisch, Lautstärke, "stehen lassen", Klickziel, Testmeldung (`alarmageddon/test_event_notify`). **Das Update ändert nichts:** hat eine Anlage für
  einen Auslöser nichts Eigenes gespeichert, gilt die frühere gemeinsame Einstellung der Art samt den Werten je Modus (`notify.event_notice`; für
  "Immer aktiv" der Wert des Modus, in dem die Anlage scharf ist, wie bis 1.61.0). Es gibt keine Migration: `settings.notify["types"]` behält die vier
  Arten, der Reiter Benachrichtigungen zeigt sie nicht mehr und lässt ihre Werte unberührt. Das Panel sendet beim Speichern nur geänderte Meldungen
  (`actions.js save`); der Server ersetzt je Auslöser und Art und behält den Rest. "Deaktiviert" nimmt die Werte des Modus, der scharf war
  (`Notifier._mode_seen`); nach einem Alarm geht nur die Abschlussmeldung hinaus. Tests in `tests/test_event_notify.py`, Suite `notices-e2e.mjs`,
  Zeilen "Feste Meldung" in `scripts/mutation_check.py`. Eine neue feste Meldung ergänzt `EVENT_NOTIFY_KINDS`, `NOTICE_KINDS` und `NOTICE_TOKENS`
  (`tests/test_alarm_kinds.py` vergleicht Panel und Server). Seit 1.63.0 (Entscheid des Nutzers vom 2026-11-17) gehört die Abschlussmeldung unter "Alarm
  endet" dazu, gleich aufgebaut (Schalter, Play, Stift): `workflow_end[auslöser].send: false` schaltet sie aus (dann geht nach einem Alarm nichts
  hinaus, die Alarmmeldung bleibt auf dem Handy); fehlt `send`, geht sie wie bisher hinaus. `notify.enabled` heisst dort weiterhin nur "eigene Werte
  statt Standard" und wird nie als "aus" gelesen (ältere Werte, Schema-Standard `False`). Tests `test_event_notify.py -k closing`, Zeilen
  "Abschlussmeldung" in `scripts/mutation_check.py`.
- Aktionen bei einem stillen Alarm (seit 1.62.0, Liste `workflows_report` je Auslöser, Kapitel "Bei einem stillen Alarm" vor dem Alarm): Der Automat
  meldet `sensor_report` mit `scope` (der Modus oder "always", `controller._report`); Meldung und Aktionen nehmen die Werte dieses Auslösers. Die
  Aktionen sind ein Lauf neben dem Alarm (`phase: "report"`, in `SIDE_PHASES`) mit den Schritten des Scharfschaltens (`valid_report_step`): **nie ein
  Alarm, nie eine Sirene, nie "bis deaktiviert"**. Vorrang haben Alarm, Test und eine laufende Verzögerung (dann startet er nicht,
  `workflow.async_run_report`, `_report_possible`); er ersetzt Aktivierungston, Aktionen nach dem Quittieren und einen früheren stillen Alarm; Alarm und
  Deaktivieren beenden ihn sofort. Kein Gerät und kein Fehler darin hält Alarm oder Deaktivieren auf. Tests in `tests/test_event_notify.py` und
  `tests/test_action_hang.py` (hängt, scheitert), Zeilen "Aktionen bei einem stillen Alarm" in `scripts/mutation_check.py`.
- Vorschau einer Routine (seit 1.62.0, Wunsch des Nutzers): das Auge je Zeile im Fenster "Routinen" zeigt `flowHtml` der gespeicherten oder
  ungespeicherten Routine nur zum Lesen, im selben Fenster anstelle der Liste (`routines.js viewing`, `_viewHtml`); "Schliessen" führt zur Liste
  zurück (Suche und Rollstand bleiben), "Bearbeiten" öffnet den Editor, das X schliesst das Fenster. Die Vorschau hat nie Felder oder Schalter.
- Zeichen der Wiederholung in einer Gruppe (seit 1.62.0): `.ag-wf-loop` ist reine Zierde (`aria-hidden`, `pointer-events: none`), nur bei Gruppen
  mit Schritten; es darf nie Klicks oder das Ziehen stören (Suite `notices-e2e.mjs`, `group-e2e.mjs`).
- Verträglichkeit mit neueren Versionen von Home Assistant (seit 1.60.0; Aufzeichnung des Nutzers vom 2026-11-17 auf 2026.11.1): Die Tests liefen bis
  1.59.0 nur gegen 2026.2.3, drei Mängel blieben deshalb unbemerkt. **Geräte-Registry:** ein Gerät gehört dort zu einem Konfigurationseintrag
  (`config_entry_id`), es gibt untergeordnete Geräte ohne Hardware-Angaben; die alten Zugriffe (`DeviceEntry.config_entries`, `primary_config_entry`,
  `registry.devices` als Wörterbuch, `async_get_device`, Hardware-Felder am untergeordneten Gerät) sind veraltete Brücken, die bei **jedem** Zugriff den
  Aufrufer in allen geladenen Modulen suchen (`frame.report_usage`, mehrere Millisekunden im Event-Loop). `reception._domains` las `config_entries` je
  Sensor zweimal: bei 151 Sensoren stand ganz Home Assistant bei jedem Abruf der Übersicht rund 1,4 Sekunden still, bei offenem Panel alle 30 Sekunden.
  Darum: Geräte nur über `devices.entry_ids`, `main_device`, `device_field`, `system_device` lesen, freie Entitäts-IDs über `devices.free_entity_id`; nie
  die alten Zugriffe direkt. Was je Gerät gleich ist (Empfang, Hardware), je Abruf einmal je Gerät lesen, nicht je Sensor. `tests/conftest.py` lässt
  jeden Test scheitern, bei dem Home Assistant eine veraltete Nutzung durch die Integration meldet (wirkt in der aktuellen Testumgebung);
  `tests/test_ha_compat.py` baut die neuen Geräte nach und läuft in beiden. **Prüf-Bibliothek:** neuere Versionen ersetzen voluptuous durch probatio;
  in einem Schema mit `REMOVE_EXTRA` (Sicherungen) verwirft sie auch in den Wörterbüchern darunter unbekannte Schlüssel, statt abzulehnen: dort nie
  `{vol.In(...): ...}`, immer `schemas.strict_map` (Test `-k lenient_nested_maps`). **Zwei Testumgebungen:** `requirements_test.txt` (2026.2.3, Python
  3.13) und `requirements_test_current.txt` (2026.10.4, Python 3.14); beide müssen bestehen (`.github/workflows/tests.yml`, Matrix). Beim Anheben der
  aktuellen Umgebung die Liste der veralteten Schnittstellen in `homeassistant/helpers/device_registry.py` und `entity_registry.py` ansehen
  (`report_usage`).
- Geschwindigkeit der Übersicht (seit 1.60.0, Meldung des Nutzers): `alarmageddon/data` nennt nur die Sensoren der Anlagen (`_sensor_info(..., candidates=False)`); die
  Kandidaten des ganzen Hauses kommen nur auf Abruf (`alarmageddon/sensor_candidates`, Panel `_loadCandidates`, Fenster "Sensoren hinzufügen"). Nie wieder alles,
  was das Haus hat, in eine Antwort legen, die bei jedem Öffnen und alle 30 Sekunden läuft; `ws_data` läuft ohne Unterbrechung im Event-Loop, jede Millisekunde
  darin hält ganz Home Assistant an. Das Panel bekommt `hass` viermal je Sekunde (`panel.html`): in `set hass` nur billige Arbeit, und neu gezeichnet wird nur
  für Sensoren, die zu sehen sind (`_shownSensors`), Zustände sofort, Messwerte, Batterie und Empfang gesammelt höchstens alle `SOFT_MS` (`_stateSigs`: zwei
  Signaturen). Wer eine Ansicht um laufend wechselnde Werte erweitert, legt sie in die zweite Signatur. Suite `perf-e2e.mjs` (grosses Haus im Nachbau:
  `?house=`, `?housechosen=`, `?churn=`), Tests `test_websocket.py::test_data`, `test_review_1_58.py -k data_lists`, `test_ha_compat.py -k once_per_device`.
- Suche in den Fenstern mit Listen (seit 1.60.0, Wunsch des Nutzers): Routinen, Eigene Töne, Sicherungen haben ein Suchfeld über der Liste
  (`common.js searchField`, `matchQuery`: jedes Wort muss vorkommen), die Sicherungen dazu den Filter "Nur automatische". Gesucht wird in allem, was die
  Zeile zeigt, bei Routinen auch in den Entitäts-IDs. Beim Tippen wird nur der Behälter der Zeilen neu gezeichnet (`.ag-rtrows`, `.ag-csrows`,
  `.ag-bkbody`): das Feld behält den Fokus, ein offenes Formular seinen Inhalt. Gefilterte Zeilen behalten ihre Stelle im Entwurf (`data-index`).
  Suite `popsearch-e2e.mjs`. Ein neues Fenster mit einer Liste bekommt dasselbe Suchfeld. Seit 1.63.0 (Wunsch des Nutzers) stehen Titel und Suchfeld in
  einem klebenden Kopf (`.ag-pop-head`, gleicher Hintergrund wie das Fenster, Abstand zur Liste immer der untere Rand des Kopfs); Suite `popsticky-e2e.mjs`.
- Codes pro Person (seit 1.63.0, Wunsch des Nutzers): Liste im Fenster `#ag-codelist` (Tabelle Name, Benutzer, Stift, Papierkorb in Kreisen;
  seit 1.66.1 ohne Spalte "Code", die nur einen Platzhalter zeigte; Suche; "Code hinzufügen" in der Fusszeile). Ein gespeicherter Code wird nie angezeigt (es gibt ihn nur als Hash); das Auge in den
  Codefeldern zeigt nur den gerade getippten Code. Bearbeiten über `update_code`: leeres Codefeld = bisheriger Hash bleibt. Warnung bei einfachen Codes
  (`system.js codeWeakness`) nur als Hinweis, Speichern bleibt möglich; die Regel 4 bis 8 Ziffern prüft der Server. Suite `codes-e2e.mjs`.
  Hinzufügen, Bearbeiten und Entfernen laufen je Anlage unter `websocket_api._codes_lock` (zwischen Prüfen und Schreiben liegt das Hashen im
  Executor; ohne Sperre legte ein Doppelklick denselben Code zweimal an, `tests/test_codes.py -k "double_click or same_time"`). Knöpfe, die
  etwas an den Server schicken, nehmen bis zur Antwort keinen zweiten Druck an (`system.js _sendOnce`, Suite `codereview-e2e.mjs`).
- Sensoransicht (seit 1.60.0): ein Messwert hat Werteverlauf, Batterie und Empfang, ein Binärsensor Verlauf, Batterie und Empfang
  (`ws_sensor_history`; bis 1.59.0 waren Batterie und Empfang für Messwerte abgelehnt). Test `test_measure_history.py -k battery_and_signal`.
  **"Seit" der Kachel "Verlauf" (seit 1.66.2, Wunsch des Nutzers 2026-11-19):** nie `last_changed` von Home Assistant (springt bei jedem
  Neustart und jeder Neuverbindung), sondern `since` aus der Antwort (`last_change.state_since`: letzte echte Änderung zu <-> offen, "nicht
  verfügbar" und "unbekannt" übersprungen; nicht erreichbar: Beginn der Unterbrechung; ohne Wechsel im Verlauf die gemerkte `last_changes`;
  der jetzige Zustand von HA kommt dazu, wenn der Recorder nachhinkt). Unbekannt: nur der Zustand, keine Zeit (`sensorview.js _since`).
  Gilt für jede neue Zeitangabe "seit" eines Sensors. Tests `test_sensor_since.py`, `test_sensor_history_recorder.py -k since`, Suite `sensor-e2e.mjs`.
- Sensoransicht der Überwachung (seit 1.65.0, Entscheide des Nutzers vom 2026-11-18): jeder Messwert und jeder Sensor, der in einer Regel
  der Überwachung vorkommt, hat über der Liste die Reiter "Ereignisse" und "Regeln", je mit Suche (`matchQuery`) und Sortierung nach jeder
  Spalte; die Leiste scrollt mit, der Tabellenkopf bleibt stehen; beim Tippen nur die Zeilen neu (`sensorview.js _renderRows`). Der Pfeil führt
  zur Regel (`openMonitorRule`: andere Anlage nur über `_guard`, Suche der Liste leer, aufgeklappt, unter den festen Leisten, `ag-flash`).
  **Jede Grenze ist in der Grafik zu sehen** (`_valueLine`), nie eine still weggelassene. Andere Sensoren bleiben ohne Reiter. Suite
  `svrules-e2e.mjs`. **Zahl der Ereignisse (seit 1.66.1, Vorgabe des Nutzers 2026-11-19):** die Zahl auf dem Reiter "Ereignisse" ist nie
  ein Total, sondern immer die Zahl des oben gewählten Zeitraums, gleich wie die Liste; der Server liefert `events_total` (Zustand und
  Messwert), die Liste höchstens `EVENTS_MAX` (300) neueste mit Hinweis `svListTruncated` ("neueste N von M"). **Benennung (Entscheid des Nutzers, 19:47):** die Einträge der Überwachung heissen überall "Regeln" (Sensoransicht,
  Konfiguration › Aktionen › Überwachung, Einstellungen), nie "Aktionen" oder "Überwachungsaktionen".
- Selbsttest (seit 1.65.0, `selftest.py`, Entscheide des Nutzers vom 2026-11-18): prüft nach dem Start (`SELFTEST_START_DELAY`), kurz nach jedem
  Speichern (Neuladen einer Anlage, `save_notify`), alle `selftest_minutes` Minuten, solange eine Anlage nicht deaktiviert ist alle `selftest_minutes_armed`
  Minuten (Standard 360 und 60, je `SELFTEST_MINUTES_RANGE` 5 bis 1440; zweiter Abstand seit 1.66.0, Minuten seit 1.67.0, Wünsche des Nutzers
  2026-11-19; bis 1.66.x `selftest_hours*` in Stunden, beim Laden, in Backups und von einem alten Panel übernommen: `SELFTEST_HOURS_KEYS`,
  `settings.valid_notify`, `ws_save_notify`; Takt `SELFTEST_TICK` 60 s; `selftest.any_armed`; im Panel je Zahl und Einheit untereinander,
  `system.js stField`, `stMinutes`), eingestellt im Kapitel
  HealthCheck unter Konfiguration › Anlage, **immer sichtbar**, auch wenn die Meldung aus ist; der Entwurf der Benachrichtigungen sendet die Werte nie mit) und mit
  "Jetzt prüfen". **Er liest nur**: nie einen Dienst aufrufen, nie einen Ton, nie eine
  Probemeldung (Test `-k reads_only`). Befunde der Konfiguration (Geräte, Lautsprecher, Aktionen, Empfänger, Töne, Adresse, Sensoren, Routinen,
  Regeln) verschwinden, sobald behoben; Befunde der Laufzeit (`async_note`: Aufruf gescheitert oder ohne Antwort, Wächter, Meldung, Start eines
  Teils, automatisches Backup) verschwinden, wenn **derselbe Aufruf** wieder klappt (`async_resolve`, im Alarm oder im Test) oder mit "Erledigt"
  (nur Laufzeit, der Server lehnt anderes ab). Ein Gerät eines Ablaufs zählt schon, wenn es seit `SELFTEST_GRACE` nicht erreichbar ist; Sensoren
  des Alarms und der Überwachung nur, wenn sie fehlen (die Wartung meldet "nicht erreichbar"). Abläufe ausgeschalteter Modi werden nicht geprüft.
  `async_note` und `async_resolve` sind synchron und fangen alles ab; die Aufrufe im Ablauf (`workflow._selftest`, `monitor._selftest`) stehen
  zusätzlich im `try`: **der Selbsttest hält nie einen Schritt, einen Alarm oder ein "Rückgängig" auf** (Tests `test_action_hang.py -k selftest`).
  Ein Befund trägt nur Kennungen und Namen, nie die Daten eines Aufrufs (Test `-k never_contain_secrets`, `test_codes_and_hashes_never_leave_the_server`).
  Ausgabe: Statuskachel (Zeile immer, Befunde zählen mit), Fenster `#ag-selftest` (`panel/selftest.js`, Hilfe je Befund: Was ist los, Wo mit
  "Öffnen", Was das bedeutet, Ursachen, So behebst du es), Liste "Geprüft" (`#ag-stchecked`, WS `selftest_checked` auf Abruf, nie in `data`;
  `_Collector.seen` hält je Prüfung fest, was angeschaut wurde, grün nur ohne Befund dazu), Entität `binary_sensor.<anlage>_self_test` (Problem, Diagnose, Liste nicht aufgezeichnet),
  Statusentität und Infokarte zählen mit, Reparaturen von HA (je Anlage und `selftest_global`), Meldungsart `selftest` (je Befund einmal, erneut
  erst nach dem Beheben). Ein neuer Befund ergänzt `CONFIG_CODES` oder `RUNTIME_CODES`, die Texte `st_*` in `notify.py` (EN/DE), `stT_`, `stW_`,
  `stI_`, `stC_`, `stF_` in `strings.js` (die Suite `selftest-e2e.mjs` prüft alle) und einen Test in `tests/test_selftest.py`.
- Befunde des Selbsttests an den Aktionen (seit 1.86.0, Wunsch des Nutzers 2026-11-23): die Karte eines Schritts mit einem Befund der Konfiguration trägt ein grosses Ausrufezeichen (`.ag-wf-badge`, rot wie `SelfTestUi._red`, sonst orange), einen Rahmen (`.ag-bad`) und je Befund eine Zeile, die den Befund im Fenster öffnet (`selftest.openAt`); Gruppen zählen die Befunde ihrer Schritte, der Reiter des Modus trägt `.ag-tabmark`. Gelesen wird nur, was eine Stelle nennt (`area: workflow`, `list`, `trigger`, `step` ab 1, `sub`); Laufzeitbefunde (ohne Stelle) bleiben im Selbsttest. Der Server ändert sich nie dafür; **eine neue Stelle im Befund (`place`) muss `SelfTestUi.stepPlaces` und die Zuordnung `_stList` in `actions.js` kennen.** Neuzeichnen: jede Antwort von `data`, "Jetzt prüfen" und jedes Speichern der Aktionen oder der Regeln der Überwachung (`SelfTestUi.checkAfterSave`: Prüfung sofort beim Speichern, parallel zum Neuladen; bis zum Ergebnis tragen markierte Karten "Wird geprüft" (`checking`, Ring `.ag-wf-badge.chk`), eine Marke verschwindet nie ohne Ergebnis der Prüfung; danach `_fetch`, nach 8 s noch einmal; `host._refreshMarks`). **Die Marken sitzen über die Stelle (Index):** `ActionsUi.marksFit` blendet die Marken einer Liste aus, solange ihre Reihenfolge im Entwurf (Art und Verschachtelung der Schritte) vom gespeicherten Stand abweicht (nie eine Marke an der falschen Karte; `SelfTestUi.stepPlaces` fragt es). Suite `stmark-e2e.mjs`.
- HealthCheck (seit 1.65.0, `healthcheck.py`, `panel/healthcheck.js`; Wunsch und Entscheide des Nutzers vom 2026-11-18): Lebenszeichen an externe Dienste,
  für alle Anlagen, höchstens `MAX_HEALTHCHECKS`, je mit Namen (seit 1.66.0 Pflichtfeld, `valid_healthcheck_name`; Einträge ohne Namen aus
  1.65.0 heissen wie ihr Rechner) und **einem** Intervall in `HEALTHCHECK_INTERVAL_RANGE`. Kein eigenes Intervall bei scharfer Anlage
  (Entscheid des Nutzers 2026-11-19: das hat nur der Selbsttest, und sein Wechsel auf "Probleme" geht ohnehin sofort hinaus). Ein Takt alle
  `HEALTHCHECK_TICK` Sekunden sendet, was fällig ist (nie zwei fast gleichzeitig). **Generisch** (Entscheid des Nutzers): URL + Fehler-Zusatz,
  keine Auswahl des Anbieters; bekannte Dienste werden nur vorgeschlagen, **der Nutzer hat immer das letzte Wort** (ein Vorschlag füllt nur ein
  unberührtes Feld, sonst "Übernehmen"). Solange der Selbsttest Probleme hat, geht die Fehler-URL hinaus; ein gescheitertes Lebenszeichen
  (`ping_failed`) zählt dafür nie (`failing()`). **Ausnahme vom Geheimnis-Grundsatz (Entscheid des Nutzers, "Ganz zeigen, im Backup"):** die Ping-URL
  steht im Panel (in der Liste gekürzt mit Tooltip, im Formular ganz) und ganz im Backup; im Log, in Meldungen und in Befunden steht nur der Rechnername (`host_of`), auch die Meldung einer Ausnahme der
  Verbindung kommt nie ins Log (sie enthält oft die URL). Ein Lebenszeichen ist eine Hintergrundaufgabe mit `HEALTHCHECK_TIMEOUT`, hält nie etwas
  auf; ein Wechsel des Selbsttests geht höchstens alle `HEALTHCHECK_MIN_GAP` Sekunden hinaus. Tests in `tests/test_healthcheck.py`, Zeilen
  "HealthCheck" in `scripts/mutation_check.py`, Suite `healthcheck-e2e.mjs`. Nie die echte Ping-URL eines Nutzers (Bildschirmfoto) in Code, Tests
  oder Bildern verwenden; der Nachbau hat erfundene Adressen (`?hc=sample`). Die Liste der Dienste hat auf dem Handy statt der Spaltenköpfe eine klebende Zeile "Sortieren nach" mit Auswahl und Richtung (seit 1.74.7, Wunsch des Nutzers 2026-11-21, wie im Device Panel; Suite `hcsort-e2e.mjs`); der Protokoll-Knopf trägt das Symbol `chartBox`. Link zum Dashboard (seit 1.76.0, Wunsch des Nutzers 2026-11-22): freiwillig je Dienst (`page_url`, fehlt im Eintrag, wenn leer), **nur http oder https** (`valid_healthcheck_url`, Schema, Panel `validUrl`: er wird im Panel zum Link und nie `javascript:`), im Formular ganz unten (Kapitel "Dashboard"), bei erkannten Diensten vorgeschlagen (`KNOWN.page`, `suggestPage`; der Nutzer hat das letzte Wort, `pageTouched`); nur mit Link eine Zeile "Dashboard" in den Angaben des Dienstes (Link `target=_blank rel=noopener noreferrer`, Kopierknopf), im Backup. Tests `test_healthcheck.py -k page_url`, Suite `hcpage-e2e.mjs`, Zeilen "HealthCheck: Link zur Seite" in `scripts/mutation_check.py`. Selbsttest und HealthCheck sind seit 1.76.0 zwei Kapitel mit je eigener Kachel (`.ag-selftestcard`, `.ag-health`). Das Fenster der Dienste erklärt sie unter der Liste zum Aufklappen
  ("Was sind HealthCheck-Dienste?", seit 1.67.0, Wunsch des Nutzers; Name bleibt "HealthCheck-Dienste", Entscheid des Nutzers 2026-11-19) mit den
  Beispielen `EXAMPLES` in `healthcheck.js` (Links in neuem Fenster, dieselben Anbieter wie `KNOWN`). Statusentität und Statuskarte (seit 1.72.0,
  Wunsch des Nutzers 2026-11-20): `HealthCheck.summary` gibt nur Zahlen (`healthcheck`, `_ok`, `_report`, `_fail` als Attribute), **nie URL, Name
  oder Rechner** (Attribute stehen in jedem Dashboard und in der Aufzeichnung; Test `test_healthcheck.py -k status_entity`); `SIGNAL_HEALTHCHECK` nach
  jedem Lebenszeichen und jeder Änderung der Liste (`_changed`, im `try`).
- Aktion "HealthCheck melden" (seit 1.77.0, Schritt `healthcheck`, Wunsch und Entscheide des Nutzers vom 2026-11-22; ersetzt den Alarm-Zusatz der Dienste aus 1.73.0, den es nicht mehr gibt:
  kein `alarm_suffix`, kein automatischer Alarm-Aufruf im Takt, kein Alarm-Testknopf in Liste und Protokollkopf, nur noch "Fehler senden" und "Lebenszeichen senden"; ein alter
  `alarm_suffix` fällt beim Einlesen weg, `settings.valid_healthchecks`): ein Schritt `{type: "healthcheck", check_id, suffix}` in jeder Liste der Aktionen (Alarm, danach, scharf,
  Verzögerungen, deaktiviert, stiller Alarm, auch in Gruppen; **nie in der Überwachung**: dort nie Alarm). Im Schritt stehen nur die Kennung des Dienstes und der Zusatz, **nie die URL**;
  der Zusatz ist Pflicht und beginnt mit "/", "?" oder "&" (`schemas.STEP_SCHEMAS`, Panel `_hcProblem`), ob er zur Adresse des Dienstes passt, prüft `HealthCheck.async_report`
  (`valid_fail_suffix`). **Der Aufruf hält nie etwas auf:** `workflow._healthcheck` gibt ihn als Hintergrundaufgabe des HealthCheck ab (`async_report`, höchstens
  `HEALTHCHECK_TIMEOUT`), der Schritt wartet nie (`step_budget`: `WATCHDOG_GRACE`) und ein Fehler darin bricht nie die übrigen ab; fehlt der Dienst oder passt der Zusatz nicht, geht nichts
  hinaus, der Schritt vermerkt `step_failed` ("healthcheck.report", behoben, sobald derselbe Aufruf klappt) und der Selbsttest findet es in der Konfiguration (`healthcheck_missing`,
  Grund `missing` oder `suffix`, nur mit gestartetem HealthCheck). Im Protokoll des Dienstes: Art `report`, `sent: "alarm"`, Auslöser `action` (im Testlauf `test`); der Takt der
  Lebenszeichen bleibt unberührt. **Wiederholen und Pausieren (seit 1.80.0, Wunsch des Nutzers 2026-11-22):** im Ablauf eines echten Alarms (Liste "Alarm", auch in einer Gruppe darin) trägt der Schritt `repeat` und `pause` (bool, neu im Panel
  beide an, **ohne Angabe = aus**, `workflow._healthcheck`: `step.get("repeat") is True`): "Meldung wiederholen" sendet die Meldung bis zum Ende des Alarms im Abstand des Dienstes (`item["interval"]`, **nie ein eigener**), "Lebenszeichen pausieren" hält die normalen
  Lebenszeichen dieses Dienstes zurück (`HealthCheck._paused`, Prüfung in `async_ping`; ein Fehler des Selbsttests geht weiter hinaus). Nie in einem Test, nie in den Läufen neben dem Alarm (`workflow._hc_hold`); der Eintrag steht in `run["hc"]` und in
  `hass.data[DATA_HEALTHCHECK_HOLDS]` (der HealthCheck startet nach den Aktionen und gleicht beim Start ab), endet mit dem Alarm (`async_stop` → `_hc_release(True)`: gleich ein Lebenszeichen), ein Neuladen löst nur (`async_unload`, danach setzt `async_start` es mit einer Meldung sofort fort).
  Nichts davon hält einen Schritt oder den Alarm auf (alles im `try`). Nicht in der Überwachung. Tests `tests/test_healthcheck_hold.py`, Zeilen "HealthCheck Halten" in `scripts/mutation_check.py`. Der Play-Knopf der Karte ist der gewöhnliche Schritt-Test (`test_workflow` mit dem Schritt). Panel (`actions.js`): im Auswahlfenster immer sichtbar, ohne eingerichteten
  Dienst ausgegraut und nicht wählbar mit kurzem orangem Hinweis (`.ag-kind-off`, `.ag-kind-note`, Text `stepHealthcheckOff`; seit 1.83.0, Wunsch des Nutzers 2026-11-23; ein vorhandener Schritt bleibt immer gültig), Auswahl der Dienste, Zusatz frei bearbeitbar mit Vorschlag erkannter Dienste (`KNOWN.alarm` in `healthcheck.js`; der Nutzer hat das
  letzte Wort, `hcTouched`; Knopf "Vorschlag übernehmen"), die ganze Adresse nur zur Ansicht, Link zu den Diensten (`hc-open`). Tests `tests/test_healthcheck.py -k "step or alarm_suffix or hanging_service"`,
  `tests/test_action_hang.py -k health_check`, Suite `hcaction-e2e.mjs`, Zeilen "HealthCheck melden" in `scripts/mutation_check.py`. Ein neuer Schritt braucht weiter `step_budget`, einen Fall in
  `HANGING_STEPS` und Tests "scheitert" und "hängt".
  Das Protokoll hat statt 90 Tagen 6 Monate (`HEALTHLOG_RANGES`: 3, 12, 24, 168, 720, 4320, 8760 Stunden).
- Roter Kreis nach einem Alarm (seit 1.82.0, Wunsch des Nutzers 2026-11-22): nur **echte Alarme**, wie das Protokoll sie aufzeichnet (nie Tests); `seen` je Alarm im Recorder (**für die ganze Anlage**, auf dem Server gemerkt; `async_mark_seen`: gelesen
  gilt für den Alarm und die älteren, ungelesen nur für ihn; ältere Alarme ohne Angabe gelten als gesehen), `alarm_unseen` in `data`. Der Kreis ist ein Knopf des Zauberstab-Aufbaus (`ag-wzbtn ag-albtn`, Farbe rot über `--ag-primary` lokal): alle Knöpfe des Kopfes
  bekommen `wave` im selben Augenblick (`_waveSchedule`), die Kometen laufen **immer gleichzeitig**. Tippen führt nach Protokoll › Alarme mit dem Alarm aufgeklappt; Öffnen im Protokoll von Hand gilt als gesehen. Ungelesene Alarme tragen den pulsierenden Punkt
  vor dem Titel. Tests `tests/test_alarm_seen.py`, Suite `alarmbtn-e2e.mjs`, Zeilen "Alarm gesehen" in `scripts/mutation_check.py`.
- Zurücksetzen einer Anlage (seit 1.93.0, `reset_system`, Wunsch des Nutzers 2026-11-26/28): nur deaktiviert und nur Administratoren, alle Optionen = `default_options()`, Assistent wieder offen (`async_set_wizard "start"`), auf Wunsch vorher ein Backup "Vor Reset · Zeit". Zwei Schalter, beide aus (seit 1.94.0): `clear_log` (Protokoll, Aufzeichnungen und Stand dieser Anlage: `async_erase_entry_log`, nur mit entladener Anlage, danach neu geladen) und `clear_shared` (Voreinstellungen, Meldungen, Namen, HealthCheck-Dienste, eigene Töne, gemeinsame Verläufe: `Settings.async_reset_shared`, `async_erase_shared_history`), **nur bei genau einer Anlage** (der Server lehnt sonst `shared_needs_single_system` ab, das Panel zeigt den Schalter dann ausgegraut und nicht schaltbar mit dem Hinweis "Nur bei der letzten verbleibenden Anlage verfügbar" (seit 1.97.0, Wunsch des Nutzers 2026-11-28; vorher ganz ausgeblendet), `rsClearSharedOnlyLast`). **Backups und die Einstellung der automatischen Backups bleiben immer.** Wie beim Löschen muss man vorher den Namen der Anlage eintippen (`#ag-reset-input`, `_checkDelete`; Knopf bis dahin gesperrt). Zweite Warnung (seit 1.98.0, Wunsch des Nutzers 2026-11-28): "Zurücksetzen" im Fenster öffnet `_confirm` (roter Knopf, Titel und Text mit Name, Backup, Protokoll, gemeinsame Daten: `rsSure*`), erst dieser ruft `reset_system` auf; Abbrechen lässt das Fenster offen (`resetsystem-e2e.mjs`). Das Fenster trägt "Was ist im Backup?" zum Aufklappen (`_bkAboutHtml`, derselbe Text `bkAboutText` wie unter "Backups anzeigen"). Tests `tests/test_reset_system.py`, Suite `resetsystem-e2e.mjs`, Zeilen "Zurücksetzen" in `scripts/mutation_check.py`; ein neuer gemeinsamer Speicher gehört in `async_erase_shared_history` und in diesen Test.
- Backup-Upload (seit 1.113.0, `backup_upload.py`, Wunsch des Nutzers 2026-12-01): Home Assistant nimmt über den WebSocket höchstens 4 MiB je Nachricht an, darum geht eine Backup-Datei in Teilen zum Server (`backup_upload_start/_chunk/_finish/_cancel`), ein abgelegtes Backup wird nur über die Kennung wiederhergestellt (`restore_backup`, der Inhalt geht nie durch den Browser). **Nie wieder einen Befehl, der eine ganze Datei in einer Nachricht erwartet.** Nur Administratoren, ein Upload gehört seinem Benutzer (ein fremder liest sich als "nicht gefunden"), nur im Speicher, nie im Log (kein Inhalt, keine Fehlermeldung mit Inhalt), Grenzen in `const.py` (`BACKUP_UPLOAD_*`), Lesen der Datei im Executor, Teile lückenlos, Verfall nach `BACKUP_UPLOAD_TTL`. Das Panel schneidet nie mitten in ein Ersatzzeichenpaar. Tests `tests/test_backup_upload.py`, Suite `backupupload-e2e.mjs`, Zeilen "Backup-Upload" in `scripts/mutation_check.py`; jeder neue WS-Befehl steht in `COMMANDS` von `tests/test_security.py`.
- Plan-Karte fürs Dashboard (seit 1.151.0, `panel/plancard.js`, WS `plan_view`; Wunsch und Entscheide des Nutzers vom 2026-12-05): Karte `custom:alarmageddon-plan-card` je Anlage (`entity`), zeichnet über `PlanUi` mit der Karte als Host (`viewer: true`: kein Bearbeiten, keine Regeln, kein "Öffnen", kein Sprung ins Panel; **nie ein zweiter Zeichner**), dieselbe Leiste der Stockwerke und dasselbe Schloss, Ansicht je Gerät in `localStorage` `alarmageddon.plancard.<entity>.*`, Mindestgrösse über `getGridOptions` und CSS. **Einzige Ausnahme von "nur Administratoren":** `plan_view` (in `VIEWER_COMMANDS` von `tests/test_security.py`, nie in `COMMANDS`) liefert einem angemeldeten Nicht-Administrator den Plan nur mit `plan_card is True` der Anlage (Schalter je Anlage, Standard aus, `save_system`, Backup), sonst dieselbe Antwort "nicht gefunden"; die Antwort trägt nur, was der Zeichner braucht (nie Optionen, Codes, Regeln, Empfänger, URLs, andere Anlagen). Planbilder für Nicht-Administratoren nur, wenn ein freigegebener Plan einer geladenen Anlage sie nennt (`plans._may_view`). Schalter im Panel seit 1.152.0 unter Konfiguration › Anlage › "Allgemein" direkt unter der Akzentfarbe (Ort mit dem Nutzer abgesprochen 2026-12-05; `system.js planCard`, `data-sys="plan-card"`, Entwurf mit "Speichern", Suite `plancardswitch-e2e.mjs`). Zeitpunkte im Mini-Fenster über `common.js fmtStamp` (heute nur Uhrzeit, sonst Datum und Uhrzeit). Tests `tests/test_plan_card.py`, Suite `plancard-e2e.mjs`, Zeilen "Plan-Karte 1.151.0" in `scripts/mutation_check.py`. **Grösse je Backup** (seit 1.151.0): `backup._sizes` (eigene Datei plus genannte gemeinsame Dateien, None ohne eigene Datei, nur Kennungen `BACKUP_ID`), ein Fehler lässt nur die Grösse weg; Panel `system.js bkSize`; Zeilen "Grösse je Backup 1.151.0".
- Verlauf im Backup und eine Datei je Backup (seit 1.150.0, `backup_history.py`, `backup.py`; Wunsch und Entscheide des Nutzers vom 2026-12-05, "Variante A", "beides gleichzeitig"): jedes Backup trägt oben `history` mit `stats` (Statistik der Sensoren), `reception` (Empfangsverlauf) und `healthlog` (Protokoll der HealthCheck-Dienste), so viel, wie Alarmageddon aufbewahrt (rund 30 Tage, HealthCheck bis 1 Jahr), höchstens `BACKUP_HISTORY_MAX_BYTES`. **Eigene und automatische Backups enthalten immer dasselbe** (Vorgabe des Nutzers: nie ein Unterschied); `backup._same` vergleicht ohne `history` und `log`. Wiederherstellen (Schalter `restore_log`, "Protokoll, Alarme und Verlauf auch dazunehmen") **nimmt nur dazu, was fehlt**: nie ersetzen, nie löschen, die Zeit seit dem Backup bleibt; jeder Eintrag wird einzeln geprüft (Grenzen `BACKUP_HISTORY_*`, Zeitpunkte in der Zukunft fallen weg), geprüft im Executor, ein ungültiger Teil fällt weg, das Backup bleibt gültig, ein Fehler darin hält das Wiederherstellen der Einstellungen nie auf. Nie URL, Code oder Text einer Ausnahme darin. **Ablage:** je Backup eine eigene Ablage (`alarmageddon.backup.<12 Hex>`), grosse Teile (Planbilder, eigene Töne) einmal nach Prüfsumme (`alarmageddon.backup_blob.<sha256>`), Verzeichnis `alarmageddon.backups_index` (`layout: 2`); Kennungen nur `[0-9a-f]{12}`, nie ein Wert vom Client als Dateiname. Die alte gemeinsame Ablage stellt `backup._migrate` einmal um: jedes Backup wird am neuen Platz nachgelesen, die alte Ablage fällt als Letztes weg, ein Abbruch lässt sich wiederholen, **nie geht dabei ein Backup verloren**. Der Download bleibt eine einzige Datei, ältere Dateien bleiben importierbar. Ein neuer Verlauf, den der Nutzer nach einem Wiederherstellen vermissen würde, ergänzt `backup_history` (Ausfuhr, Prüfung, Zusammenführen) und `bkAboutText`. Tests `tests/test_backup_history.py`, `tests/test_backup_files.py`, Zeilen "Backup-Verlauf" und "Backup-Dateien" in `scripts/mutation_check.py`. Offen (nicht gemessen): der Download geht in einer WebSocket-Antwort hinaus, der Upload nimmt höchstens `BACKUP_UPLOAD_MAX_BYTES` (64 MB) an.
- Plan der Übersicht (seit 1.112.0, `plans.py`, `panel/plan.js`, `panel/planedit.js`; Wunsch und Entscheide des Nutzers vom 2026-12-01, Konzept `docs/KONZEPT-PLAN.md`, Mockups `docs/mockups/grundriss-v1`): dritte Ansicht der Übersicht (`layout: "plan"`) mit Stockwerken, Planbild, Sensoren und Räumen. **Der Plan zeigt nur an:** nie Alarm, Quittieren, Scharfschalten oder Meldung hängen an ihm, ein Fehler darin berührt die Anlage nie (Zustände werden nur gelesen). **Daten:** **ein Plan je Anlage** (seit 1.137.0, Wunsch des Nutzers 2026-12-04; bis 1.136.0 einer für alle): Ablage `PLANS_STORE_KEY` mit `systems[entry_id] = {rev, floors}` und den gemeinsamen Bildern (Dateien in `alarmageddon_plans/`, ein Bild liegt einmal da, auch wenn mehrere Pläne es nennen; `referenced()` ist die Vereinigung), Revision je Anlage (`rev_of`, `base_rev`, Fehler `rev_conflict`), `save_plans` mit `entry_id` (nur geladene Anlage, `_entry`). Die Ablage bis 1.136.0 (`floors` oben) wird beim Laden einmal umgestellt: jede Anlage bekommt eine Kopie mit allen Stockwerken, Bildern, Bereichen und Zonen, aber nur ihren Sensoren (`only_sensors`, `options_sensors` aus den Optionen), die Revision zählt weiter; der Plan einer Anlage, die es nicht mehr gibt, fällt beim Laden weg; Entfernen (`async_forget`) und Zurücksetzen der Anlage (`async_reset(entry_id)`, auch ohne "Gemeinsame Daten") nehmen ihren Plan mit, Bilder nur, wenn kein anderer Plan sie nennt. Panel: `plan.dataOf(entry)` (Bilder, Bereiche, Grenzen gemeinsam), die Ansicht zeigt den Plan von `host._sel`, der Editor merkt die Anlage beim Öffnen (`planEdit.entry`) und bietet nur ihre Sensoren an (`_sensors`); Suite `plansystem-e2e.mjs`, Tests `tests/test_plans.py -k "per_system or other_alone or two_plans or old_shared or old_backup"`, Zeilen "Plan je Anlage 1.137.0" in `scripts/mutation_check.py`; Koordinaten sind ganze Zahlen, die Breite ist immer 1000, die Höhe `h` folgt dem Bild und rechnet allein der Server; Grenzen `MAX_PLAN_*` in `const.py`. **Bilder:** nur Administratoren und nur mit Anmeldung (`/api/alarmageddon/plan_images`; anders als die Töne, denn ein Grundriss ist vertraulich), das Format kommt aus den ersten Bytes (`plans.sniff_image`), der Server liest nur den Kopf und **dekodiert nie ein Bild**, SVG und PDF lehnt er ab; der Browser bereitet vor (`planedit.prepareImage`: PDF abgelehnt, höchstens 2400 px, Fotos als JPEG, SVG und GIF als PNG) und holt Bilder mit `hass.fetchWithAuth` als `blob:` (nie ein `<img src>` auf die Schnittstelle); die Antwort trägt `Content-Security-Policy: default-src 'none'; sandbox`, `nosniff` und `no-store`. **Farben** (`plan.js model`; seit 1.135.0, Entscheid des Nutzers 2026-12-04, Mockup `plan-wartung-v2` Variante B: **Orange gehört wie überall der Wartung**): die Akzentfarbe (`--ag-motion`, seit 1.136.0; ein festes Blau bei einem grauen, roten oder orangen Theme) = offen, belegt oder Bewegung (Klasse `warn`, mit Nachleuchten, Standard 1 Minute, nur Anzeige) und `pending` des Auslösers; rot = `triggered` des Auslösers oder ein Gefahrensensor an (`DANGER`: smoke, gas, carbon_monoxide, heat, moisture, glass_break, tamper); Wartung orange (Batterie-Marke `.ag-pl-bat`, ausgelöste Regel der Überwachung Klasse `rule`, färbt keine Form); nicht erreichbar = Störung, der Sensor rot gestrichelt mit rotem "!" (`.ag-pl-flt`, geht der Batterie-Marke vor), seine Form grau gestrichelt (**nie blau**: ein ausgefallener Sensor ist kein offener). **Schloss** (seit 1.135.0, Variante A des Mockups `schloss-animation-v1`): Bügel und Körper als eigene Teile (`_lockIcon`), die Animation hängt an der Zeit seit dem Tipp (`_lockMoving`, `--lk-d`), weil die Übersicht laufend neu zeichnet; sie läuft auch bei "Bewegung reduzieren" (Wunsch des Nutzers 2026-12-04); entsperrt steht nur ein runder Knopf mit Diskette (`.ag-pl-save`, `data-pv="view-keep"`, Symbol `floppy`) direkt rechts neben den Stockwerken in `.ag-pl-floors`, weit weg vom Schloss (seit 1.139.0, Wunsch des Nutzers 2026-12-04: am Handy traf man sonst den falschen Knopf; überall gleich, kein Text, **kein Info-Knopf mehr**), gesperrt ohne Änderung des Ausschnitts; Suite `planview-e2e.mjs` prüft Lage und Abstand. Nur `binary_sensor`. Der Plan gehört ins **Backup** mit seiner Anlage (seit 1.137.0 `systems[i].plan`, Bilder in Base64 nach Prüfsumme; ersetzt beim Zurückholen den Plan der Zielanlage, unabhängig vom Schalter der gemeinsamen Einstellungen, ein Backup ohne Plan lässt ihn; der gemeinsame `settings.plans` der Backups 1.112.0 bis 1.136.0 gilt nur mit "Gemeinsame Einstellungen auch wiederherstellen" und kommt je Anlage mit ihren Sensoren, `backup._restore_plan`; ein Fehler darin hält das Wiederherstellen nie auf; die Anzeigenamen gleicht `async_reconcile` erst nach den Plänen ab), nie mehr in "Gemeinsame Daten zurücksetzen", und als Zahlen in die Diagnose (`plans.counts`, nie Namen oder Bilder). WS `save_plans` (in `COMMANDS`). **Panel:** der Bearbeitungsmodus (`PlanEditUi`) ist ein grosses Fenster `#ag-planedit` mit Entwurf, Rückgängig und Wiederholen (JSON-Schnappschüsse), dem Steuerkreuz (Pfeile und Pfeiltasten, Schritt 1/5/20) und Zeiger-Ereignissen am Fenster (`setPointerCapture`: die Fläche wird beim Zeichnen neu aufgebaut, darum fragt `_at()` immer die aktuelle Fläche). Der Entwurf wird gegen alte und neue Daten des Servers verglichen (`onData`, Regel 1.91.0). **Lage des Planbilds (seit 1.115.0, Wunsch des Nutzers 2026-12-01):** `tf` je Stockwerk (`x`, `y` in Planeinheiten, `s` in Promille, `r` in Zehntelgrad; Grenzen `plans.IMAGE_TF_RANGES`), nur mit Bild, der Standard wird nie gespeichert; **nur im Editor einstellbar** (Reiter "Planbild", stufenlos, ein Rückgängig-Schritt je Geste), die Ansicht zeigt das Ergebnis fest (bis 1.116.0 bewegte sich nur das Bild, seit 1.117.0 der ganze Inhalt). Tests `tests/test_plans.py -k image_position`, Suite `imagetf-e2e.mjs`, Zeilen "Lage des Planbilds" in `scripts/mutation_check.py`. **Seit 1.116.0 (Wünsche und Entscheide des Nutzers 2026-12-02):** Ansicht mit **Schloss** (`plan.js views`, `unlocked`, `_setView`: Zoom und Lage je Stockwerk, **nur je Gerät** in `localStorage` `planview`, nie auf dem Server oder im Backup; geändert nur entsperrt, das Mausrad zoomt nur entsperrt; der Rahmen `[data-pv-view]` bleibt immer ganz gefüllt); **Mini-Fenster je Sensor** (`_tipHtml`, `data-pv="mark"`: nur per Klick, nie beim Überfahren; seit 1.138.0 wächst der Sensor unter der Maus leicht (`--pl-hv` 1.18 in den Regeln von `scale`, nur `@media (hover: hover) and (pointer: fine)`, nicht im Editor und nicht in der Wiedergabe, Suite `planhover-e2e.mjs`, Wunsch des Nutzers 2026-12-04); Batterie und Empfang nur wo vorhanden, "Öffnen" führt zur Sensoransicht; seit 1.140.0 (Wunsch des Nutzers 2026-12-04) je Regel der Überwachung mit diesem Sensor die Grenze nur für ihn (`MonitorUi.leafShort`), Name und Zustand (`plan.js tipRules`: aus allen Anlagen wie die Sensoransicht, ausgelöst vor laufend vor aus, höchstens `TIP_RULES_MAX`, "+N weitere" → Sensoransicht Reiter "Regeln" `data-act="more-rules"`, Tipp auf eine Regel → `openMonitorRule`, `data-act="mon-rule"`; ein Fehler in einer Regel lässt nur sie weg; seit 1.144.0 steht jede Regel in ihrer Farbe mit dem Verlauf ihrer Karte, `.ag-pl-tiprule.coloured`, `--mc` nur aus einem Wert der Form `#rrggbb`, nie ein freier Text; Suite `planmeasure-e2e.mjs`); **solange das Mini-Fenster offen ist (seit 1.144.0, Wunsch des Nutzers 2026-12-05), bleibt sein Sensor vergrössert mit Ring in der Akzentfarbe (Klasse `picked`), die übrigen Sensoren und Namen treten zurück (Fläche `has-tip`; nie ein Sensor im Alarm, nie im Editor oder in der Wiedergabe; ohne Animation, weil die Übersicht laufend neu zeichnet; Suite `planhover-e2e.mjs`)**; seit 1.121.0 öffnet es ein Tipp ohne Ziehen auch bei offenem Schloss, Wunsch des Nutzers 2026-12-03); **Raumnamen weichen nie selbsttätig aus**. Editor am Handy: Fläche `[data-pe-vp]` mit Zoom wie am Computer, Klasse `scrolly` (Werkzeug "Verschieben", kein Zoom: `touch-action: pan-y`, Sensoren, Griffe und der gewählte Raum `none`), ein Raum wird erst beim Loslassen gewählt (`pick-room`; `pointercancel` wählt nichts), Zwei-Finger-Zoom (`_touch`, `_pinch`); die **Fusszeile ist ein eigenes Kind von `#ag-planedit`** unter dem Rollbereich (nie wieder klebend im Rollbereich: darunter blieb ein Spalt). **Schriftgrösse des Raumnamens** je Raum (`size`: `s`, `m`, `l`, `xl`, `plans.ROOM_SIZES`, `m` nie gespeichert, nie ein freier Wert: er käme als CSS ins Panel; Tests `-k room_name_size`). **Raum neu zeichnen** (`planedit.redraw`, `room-redraw`: nur `pts` wird ersetzt, Name, Sensoren und `label` bleiben; ein Rückgängig-Schritt) und "Raum löschen" auch im Raum-Fenster (`room-del-form`). Suite `planview-e2e.mjs`. **Panel-Dateien** liefert `panel.PanelFilesView` mit `Cache-Control: no-cache` (nie wieder der lange Cache statischer Pfade: nach einem Update ohne Neustart mischten sich neue und alte Dateien), nur `.js` und `.html` mit einfachem Namen; Tests `tests/test_panel_preload.py -k "cached or panel_view"`, Zeilen "Panel-Dateien" in `scripts/mutation_check.py`. **Seit 1.117.0 (Wünsche des Nutzers 2026-12-02, ersetzt Teile von 1.115.0/1.116.0):** `tf` gilt für den **ganzen Inhalt** des Stockwerks: Bild, Räume und Sensoren gehen gemeinsam mit (Ebene `[data-pl-layer]` mit CSS-Transform, `PlanUi.layerStyle`; Symbole, Namen und Griffe drehen und skalieren über `--pl-ir`/`--pl-is` um ihren Anker zurück; `PlanUi.tfMap` rechnet Fläche und Plan um, `planedit._at` nimmt die Umkehrung, das Steuerkreuz dreht die Richtung in Vierteldrehungen mit). Die Daten bleiben Koordinaten auf dem Bild; der Server ändert sich dafür nicht. **Schloss:** nur "Ansicht fixieren" (`view-keep`) merkt den Ausschnitt, das Schloss allein stellt die gemerkte Ansicht wieder her; die Ansicht zoomt und verschiebt wie der Editor (50 % bis 800 %, frei, ein Teil bleibt im Rahmen; `host.setPointerCapture`, weil die Übersicht laufend neu zeichnet), der Editor hat denselben Knopf (`planedit.keepView`, gleicher Speicher `planview`) und beginnt mit dem gemerkten Ausschnitt. **Schriftgrösse je Stockwerk** (`floor.size`, "m" nie gespeichert), der Raum überschreibt (`room.size`, ohne Angabe folgt er dem Stockwerk, auch "m" wird dort gespeichert). **Design:** Karten des Editors sind Kapitel (`.ag-pl-chap`), Stift, Papierkorb und Schloss runde Knöpfe (`.ag-wf-btns`, `.ag-pl-round`); **jedes Textfeld der Plan-Fenster hat ein X** (`.ag-pl-field`, `field-clear`). Nicht gebaut (Entscheid des Nutzers): Anzeige für Nicht-Administratoren, Messwert-Sensoren, PDF-Import, "Überwachung des Modus zeigen". **Seit 1.114.0 (Meldung des Nutzers 2026-12-01, 36-Zoll-Monitor; Mockup `plan-bearbeiten-v1`, Variante A):** am Computer folgt der Plan der sichtbaren Höhe (Ansicht: CSS `--pl-vh` aus `--ag-ch` und `--ag-th-top`, die Filterzeile scrollt im Plan-Layout weg; Editor: Fläche `[data-pe-vp]`, `_applyView`), nie der Breite der Spalte; auf dem Handy bleibt es bei der Breite. Zoom und Verschieben gibt es nur im Editor und sie werden nie gespeichert (die Ansicht zeigt den ganzen Plan); der Wheel-Zuhörer hängt am Element der Fläche (am Shadow-Root erkennt ihn der Browser nicht zuverlässig). Das Raum-Fenster bietet die Sensoren des Stockwerks plus alle nicht platzierten (nie die eines anderen Stockwerks); `label` je Raum (`off`, `center`, `top`, `bottom`, `left`, `right`, `center` nie gespeichert, `plans.ROOM_LABELS`). Fenster im Plan-Editor sind so breit wie `#ag-planedit`. Suite `planlayout-e2e.mjs` (Computer in zwei Grössen und Handy, Nachbau `?plan=tall`). **Die Reiter der Seitenleiste (`.ag-pl-sidetabs`) sind immer ihr erstes Element und kleben oben** (seit 1.122.0, Wunsch des Nutzers 2026-12-03); Karten einer gewählten Form oder eines Sensors stehen darunter. **Jeder Reiter zeigt nur das Seine** (seit 1.123.0, Wunsch des Nutzers 2026-12-03): eine gewählte Form holt "Bereiche & Zonen" nach vorn, ein gewählter Sensor "Sensoren" (`_sideHtml`, `_selTabKey`), der Wechsel auf einen anderen Reiter hebt die Auswahl auf (`side-tab`). **Seit 1.124.0 dieselben Reiter auch am Handy** (Wunsch des Nutzers 2026-12-03: die Liste unter dem Plan war zu lang), direkt unter dem Plan, Symbol über dem Text, dort nicht klebend; nie wieder alle Karten untereinander. **Stand der Koordinaten (seit 1.117.1, Meldung des Nutzers 2026-12-02: nach 1.117.0 standen alle Räume verschoben):** Ablage und Backup tragen `layout` (`plans.PLAN_LAYOUT`); fehlt er (bis 1.117.0), rechnet `plans.content_onto_image` Räume und Sensoren einmal mit der Umkehrung von `tf` um (beim Laden sofort geschrieben, Revision zählt weiter; im Backup beim Prüfen). **Wer die Bedeutung gespeicherter Koordinaten oder Werte ändert, erhöht den Vermerk und rechnet den Bestand um, mit Test "sieht aus wie vorher"; nie nur ein Hinweis in den Release Notes.** Tests `tests/test_plans.py -k "converting or old_store or before_the_change"`. **Seit 1.118.0 (Wünsche des Nutzers 2026-12-02):** ein Sensor, der im Editor in einen Raum gesetzt oder gezogen wird, gehört zu diesem Raum (`planedit._adopt`: beim Loslassen und beim Steuerkreuz, kleinster Raum, aus anderen Räumen fällt er weg, ausserhalb aller Räume bleibt die Zuordnung; im selben Rückgängig-Schritt); "Neu zeichnen" blendet die alte Form nur in der Anzeige aus (`_stageHtml`, der Entwurf behält sie bis "Fertig"), die Sensoren des Raums wandern mit (Lage im Rahmen der alten Form gilt im Rahmen der neuen); Stockwerk-Fenster: Schalter "Für alle Räume dieses Stockwerks übernehmen" nur bei verstellter Grösse und Räumen mit eigener (`_ownSizes`, `sizeAll`, nie heimlich an); der Hinweis der entsperrten Ansicht steht hinter dem runden Info-Knopf (`lock-info`, `lockInfo`); die Pille des Raum-Fensters heisst "Im Raum". **Seit 1.119.0 (Wünsche und Entscheide des Nutzers 2026-12-03, ersetzt Teile von 1.116.0 bis 1.118.0):** es gibt keine "Räume" mehr, nur **Bereiche und Zonen** (im Quelltext heissen sie weiter `rooms`): `room.area` ist die Kennung eines Bereichs von Home Assistant (`PLAN_AREA_RE`, nie ein freier Text), ohne sie ist die Form eine Zone. Der Name eines Bereichs kommt immer von Home Assistant (`plans.sync_areas` beim Speichern, Laden, Zurückholen und bei jedem `EVENT_AREA_REGISTRY_UPDATED`; nie vom Browser), mehrere Formen dürfen denselben Bereich tragen, nur Zonen brauchen untereinander verschiedene Namen; ein Bereich, den es nicht mehr gibt, wird zur Zone mit dem letzten Namen (nie zwei gleich benannte Zonen: `_free_name`, sonst gälte die Ablage als ungültig); eine werfende Liste der Bereiche lässt Plan und Übersicht unberührt. `plans.payload()["areas"]` und `area_id` je Sensor dienen der Auswahl und "Sensoren dieses Bereichs übernehmen" (nur auf Knopfdruck, nur im Fenster, nie automatisch). Im Fenster (`#ag-plroom`) jederzeit zwischen Zone und Bereich umstellbar (`rm-mode`). **Ein Sensor gehört zu jeder Form, in der er liegt** (`_adopt`); die kleinste leuchtet voll, jede grössere nur schwach (`plan.js roomKind`, Klasse `soft`; kleine Formen liegen im SVG über grossen). **Ansicht für alle Geräte:** "Ansicht fixieren" im Editor schreibt `floor.view` (Promille, `FLOOR_VIEW_RANGES`, Standard nie gespeichert) in den Entwurf; das Schloss der Ansicht merkt weiter nur je Gerät (`planview`, mit `b` = Ansicht des Plans, auf der es beruht: eine neuere Ansicht des Plans gilt wieder). **Symbol je Stockwerk:** `floor.icon` aus `FLOOR_ICONS` (Server und `plan.js` gleich, Test), nie ein freier Wert. Seit 1.150.0 sind es 24 (Wunsch des Nutzers 2026-12-05: Dach, Garten, Sport, Hobby und weitere). **Name auf dem Plan** (Schalter, Lage, Schriftgrösse) steht in der Seitenleiste der gewählten Form (`[data-pe-part=sellabel]`), nie mehr im Fenster; jede Wahl ist ein Rückgängig-Schritt. Der Schalter "Für alle Bereiche und Zonen dieses Stockwerks übernehmen" erscheint, sobald eine Form eine abweichende eigene Grösse hat. Suite `planareas-e2e.mjs`, Tests `tests/test_plans.py -k "area or zone or view or icon"`, Zeilen "Plan: … 1.119.0" in `scripts/mutation_check.py`. **Seit 1.120.0 (Wünsche des Nutzers 2026-12-03):** je platziertem Sensor ein Anzeigename nur für den Plan (`mark.name`, geprüft wie jeder Name) und `mark.label` (`plans.MARK_LABELS`: "on" immer, "off" nie, ohne Angabe gilt "Namen an den Sensoren" der Ansicht), Fenster `#ag-plmark` (das Feld ist seit 1.122.0 mit dem Namen des Sensors vorausgefüllt, `_markDefault`; unverändert wird nie ein Anzeigename gespeichert) über den Stift in der Liste der Sensoren (nie wieder ein Greifer-Symbol dort: es sah nach Sortieren aus); eine Form nimmt die Sensoren auf, über die sie verschoben, vergrössert oder neu gezeichnet wird (`_adoptInto`, nie entfernen), die Seitenleiste der gewählten Form nennt ihre Sensoren (`selsensors`); der Titel des Fensters nennt die Form (`_roomTitle`); "Neu zeichnen" beginnt mit dem Rechteck; der Schalter zum Vererben der Schriftgrösse erscheint bei jeder eigenen Grösse (auch einer gleichen), sonst steht eine Zeile "alle folgen". **Meldungen in Fenstern:** `host._toast` steht im obersten offenen `<dialog>` (`.ag-toast-top`), über dessen Fusszeile; sonst wäre sie unsichtbar (Suite `planview-e2e.mjs`). Tests `tests/test_plans.py`, Suite `plan-e2e.mjs`, Zeilen "Plan:" in `scripts/mutation_check.py`; ein neues Feld im Plan ergänzt `plans.validate_floors`, den Nachbau (`ha-sim.html`, `?plan=sample`) und diese Tests.
- Messwerte auf dem Plan (seit 1.128.0, Wunsch und Entscheide des Nutzers vom 2026-12-03; ersetzt "Nur `binary_sensor`" und "Nicht gebaut: Messwert-Sensoren" der Regel zum Plan): die Messwerte der Anlagen (`monitor_sensors`, nur bei eingeschalteter Überwachung im Panel bekannt; **nie alle Messwerte des Hauses**) lassen sich wie jeder Sensor platzieren, benennen (derselbe Anzeigename) und Bereichen und Zonen zuweisen (`PLAN_SENSOR_RE` nimmt `binary_sensor` und `sensor` an, sonst nichts; `planedit._sensors`). **Auf dem Plan steht statt eines Symbols der aktuelle Wert im Rahmen** (`plan.js isMeasure`, `valueText`, `.ag-pl-mk.val`; Entscheid des Nutzers: keine eigenen Symbole je Art, kein Schalter); ein Tipp öffnet das Mini-Fenster mit Wert und "Aktualisiert" (`last_reported`, sonst `last_updated`). Farbe: orange, solange eine Regel der Überwachung für ihn ausgelöst ist (`r.alarm` aus `monitor_active`), grau gestrichelt bei "nicht erreichbar", **nie rot**; der Plan liest weiter nur. Der Vorlauf einer Alarm-Aufzeichnung kennt weiter nur Ja/Nein-Sensoren (`PLAN_BINARY_RE`), in der Wiedergabe steht ein Messwert als Symbol ohne Wert von damals. Tests `tests/test_plans.py -k measurements_can_be_placed`, Suite `planmeasure-e2e.mjs`, Zeilen "Plan: … 1.128.0" in `scripts/mutation_check.py`.
- Schlösser als reine Anzeige (seit 1.149.0, Wunsch und Entscheide des Nutzers vom 2026-12-05): eigene Liste je Anlage (`CONF_LOCKS`, nur Kennungen `LOCK_RE`, höchstens `MAX_LOCKS`; `schemas.valid_locks`, gespeichert mit `save_zones`, `controller.locks()` prüft jede Kennung noch einmal). **Nie in Zonen oder `all_sensors()`, nie ein Auslöser, nie `_observe`** (eigener Zuhörer `controller._on_lock`, nur Mitschreiben für Verlauf und "seit", im `try`), **und die Anzeige ruft nie einen Dienst eines Schlosses auf** (Test `no_lock_service_is_called`; der Schritt "Gerät schalten" der Überwachung, den der Nutzer selbst einrichtet, ist davon unberührt). Zustände: `locked` = verriegelt (ruhig), `LOCK_OPEN_STATES` = nicht verriegelt (Akzentfarbe wie ein offener Sensor; für Verlauf und "seit" wie "offen", `last_change.lock_state`), `jammed` in Übersicht und Plan eine Störung. Im Fenster "Sensoren hinzufügen" die Pille "Schlösser", **immer** wählbar (unabhängig von der Überwachung); nicht im Einrichtungsassistenten. Symbol: überall das gezeichnete Schloss von "Ansicht sperren" (`common.js lockSvg`, `ic("lockShut")`, `ic("lockAjar")`; nie ein anderes Schloss-Symbol für ein Schloss-Gerät); nur die Marke auf dem Plan bewegt den Bügel, und nur kurz nach einem echten Wechsel (`plan.js _lockSeen`, `_lockMark`, `LOCK_MS`; nie beim Laden, nie bei der Rückkehr aus "nicht erreichbar"). Regel-Editor: Knopf "Schloss" bietet nur die Schlösser der Anlage und legt eine gewöhnliche "state"-Bedingung an (Regelmodell unverändert); unter "Gerätezustand" werden Schlösser nicht mehr angeboten. Anzeigename, Plan (`PLAN_SENSOR_RE`), Ausnahmen der Wartungsmeldungen und Sensoransicht (`ws_sensor_history` nur für Schlösser einer geladenen Anlage) nehmen `lock.` an; Wartung zählt Schlösser, Statusentität und Statuskarte nicht (wie bei den Messwerten). Im Backup der Anlage. Tests `tests/test_locks.py`, Suite `locks-e2e.mjs` (Nachbau `&locks=1`), Zeilen "Schloss 1.149.0" in `scripts/mutation_check.py`.
- Reihenfolge im Fenster "Ansicht" (seit 1.132.0, Wunsch des Nutzers 2026-12-03): Spalten und "Angaben auf den Karten" werden am Greifer rechts gezogen (`.ag-colgrip`, `data-list="grip"`), nie mehr mit Pfeilen. **Während des Ziehens wird nichts neu gezeichnet und keine Zeile bewegt:** nur die Linie `.ag-col-drop` in `var(--ag-primary)` wandert (`list.js onPointerDown`, `onPointerMove`, `_dragPlace`, `_dragScroll`), die Reihenfolge ändert erst beim Loslassen (`onPointerEnd` → `_move`); `pointercancel` und Loslassen an der eigenen Stelle ändern nichts; Tastatur: Pfeiltasten am Greifer (`onKeyDown`). "Bewegung nachleuchten" kennt 0, 5, 10, 30, 60, 300 Sekunden (`common.js PLAN_GLOWS`; am Handy drei Knöpfe je Zeile). Suite `colsort-e2e.mjs`.
- Standardansicht (seit 1.131.0, Wunsch und Entscheide des Nutzers vom 2026-12-03; ersetzt die Rückkehr zur Übersicht nach 30 Minuten aus 1.34.5): Kapitel ganz unten im Fenster "Ansicht" (`list.js _homeHtml`), je Gerät in der Ansicht gespeichert (`view.home`: `mode` aus `HOME_MODES` = `keep`, `overview`, `log`; `layout` aus `HOME_LAYOUTS` = `last`, `list`, `cards`, `plan`; nie ein freier Wert). **Standard ist `keep` ("Letzte Seite merken"): das Panel bleibt immer genau dort, wo es war**, auch in der Konfiguration und nach Stunden. Sonst kehrt es nach `AWAY_MS` (10 Minuten ohne sichtbares Panel, `alarmageddon.seen`) zur Standardansicht zurück (`host._goHome`: beim Start `_homeAtStart` vor dem ersten Zeichnen, bei offen gebliebenem Panel `_backToOverviewIfAway`); "Übersicht" stellt die gewählte Darstellung ein, "Zuletzt gewählt" lässt sie. **Ungespeicherte Änderungen, ein offenes Fenster und der Einrichtungsassistent gehen immer vor.** Die Erklärung steht in der aufklappbaren Zeile über der Auswahl, direkt unter dem Kapiteltitel (seit 1.133.0, Wunsch des Nutzers 2026-12-04; 1.132.1: darunter) (`details.ag-st-about.ag-home-about`, `vhome-info`; dieselbe Zeile wie "Was ist im Backup?", nie ein runder Knopf daneben, seit 1.132.1). Was dort neu erscheint (Unterwahl der Darstellung, Erklärung), rollt das Fenster ganz ins Bild (`_revealHome`, seit 1.132.1). Suite `away-e2e.mjs`.
- Vorfälle der Überwachung (seit 1.130.0, `monitor_incidents.py`; Wunsch und Entscheide des Nutzers vom 2026-12-03): jede Auslösung einer Regel wird als Vorfall festgehalten (Beginn, Ende, Sensor, Grenze, erster, höchster und tiefster Wert, Punkte der Grafik höchstens `INCIDENT_SAMPLES_MAX`; höchstens `INCIDENTS_KEEP` und `KEEP_DAYS`, Ablage `INCIDENTS_STORE_KEY` je Anlage). **Ein Vorfall ist nie ein Alarm:** eigener Reiter "Überwachung" im Protokoll (nie unter "Alarme"), eigenes gelesen/ungelesen (`incident_unseen`, WS `incident_seen`, `delete_incident`; ein laufender Vorfall lässt sich nicht löschen), **oranger** Kreis im Kopf (`.ag-wtbtn`, nie der rote), nie eine Auslösung. **Zusatz zur Überwachung:** `begin`, `sample`, `end` fangen alles ab, die Aufrufe in `monitor.py` (`_fire`, `_recover`, `_sample`) halten nie eine Regel, einen Schritt oder eine Meldung auf (Test `-k never_stops_the_rule`). Je Regel `incident` (ohne Angabe an, nur `False` schaltet ab; Schalter "Als Vorfall festhalten"). Ein Neuladen setzt denselben Vorfall fort, eine gelöschte oder ausgeschaltete Regel beendet ihn (`close_except`, Grund `removed`). Im Backup mit dem Protokoll (`log.incidents`, nur beendete; jedes Feld einzeln geprüft, `valid_incident`: nie ein freier Wert, der als CSS ins Panel käme; zurückgeholte gelten als gesehen, nichts wird ersetzt) und gelöscht mit "Protokoll und Aufzeichnungen löschen" und beim Entfernen der Anlage (auch `_PER_ENTRY_STORE`). Panel: `log.js` (`watch`, `_watchCard`, `_watchChart`: Stufenlinie mit Grenze), `host._watchBtn`, `_openWatch`, `_markWatchSeen`. Tests `tests/test_monitor_incidents.py`, Suite `watch-e2e.mjs`, Zeilen "Vorfall der Überwachung" in `scripts/mutation_check.py`.
- Grafik eines Vorfalls (seit 1.146.0, Wunsch und Entscheide des Nutzers vom 2026-12-05, Mockup `vorfall-grafik-v1`, Variante A): eine Grafik mit Reiterleiste (`.ag-seg.ag-sv-range.ag-wt-range`, reine Zeitwerte, darum ohne Symbole) "Vorfall", 1 Std., 3 Std., 24 Std., 7 Tage (`log.js WT_RANGES`, `_watchChart`, `_watchPlot`): Zeitachse mit Uhrzeiten, Werteachse, **die Grenze rot gestrichelt mit Beschriftung**, der Vorfall als Band mit Fähnchen, die Linie orange jenseits der Grenze, Legende. "Vorfall" zeichnet die festgehaltenen Punkte; die Zeiträume holen den Verlauf auf Abruf (`alarmageddon/incident_history`, nur Administratoren, in `COMMANDS`; `sensor_history.async_incident_history`): **nur für den Sensor des Vorfalls** (die Kennung kommt aus dem Vorfall, nie vom Client, und muss `sensor.` sein), nur die Zeiträume `INCIDENT_HOURS`, das Fenster endet am Ende des Vorfalls (laufend: jetzt), Werte von vor dem Fenster kommen nie mit ihrer Zeit mit (der zuletzt gültige Wert steht am Fensterbeginn), ein Fehler des Recorders liefert eine leere Liste, nie einen Fehler; nie in `data` oder `log`. Beim Laden bleibt die bisherige Grafik gedimmt stehen (Regel "Ladeanzeige bei Grafiken"), überholte Antworten fallen weg, geholte Zeiträume werden kurz gemerkt (`WT_KEEP_RUNNING`, `WT_KEEP_ENDED`). **Sprung aus dem Mini-Fenster des Plans:** die Zeile einer ausgelösten Regel mit "Als Vorfall festhalten" führt zu ihrem laufenden Vorfall (`plan.js tipRules().incident`, `data-act="mon-incident"`, `host.openIncident`, `log.revealWatch`): das Protokoll deckt ihn erst mit frisch geladenen Daten auf (`_applyWatchReveal` in `load`, nie in `render`), klappt ihn auf, rollt ihn unter die festen Leisten (`_showWatch`, Markierung über `flashWatch`, weil das Protokoll laufend neu zeichnet), stellt Zeitraum und Anlage diesmal auf "Alle" (die gemerkte Wahl bleibt) und markiert ihn als gesehen; ohne laufenden Vorfall eine Meldung mit "Regel öffnen", nie ein Sprung ins Leere. Tests `tests/test_incident_history.py`, Suiten `wtchart-e2e.mjs`, `planmeasure-e2e.mjs`, Zeilen "Vorfall-Verlauf 1.146.0" in `scripts/mutation_check.py`. **"Wieder in Ordnung" (seit 1.148.0, Entscheid des Nutzers 2026-12-05, Mockup `vorfall-rueckkehr-v1`, Variante A):** der Vorfall merkt beim Auslösen die Art der Grenze und die Rückkehr-Spanne (`op` aus `monitor_incidents.OPS`, `margin` eine Zahl ab 0, beide einzeln geprüft, nie ein freier Wert; `monitor._context`); die Grafik zeichnet daraus die grüne Linie (`log.js oks`, `.ag-wt-ok`, Schild `wtOk*`), die Pufferzone (`.ag-wt-buf`) und senkrechte Linien für Beginn (orange) und Ende (grün) mit Uhrzeit auf der Zeitachse (`.ag-wt-tick`; eine runde Zeit dicht daneben fällt weg). Die Linie ist orange, solange ein Vorfall läuft (Zeit, nicht Wert); die rote Fläche jenseits der Grenze gibt es nicht mehr. Ohne `margin` (ältere Vorfälle, Spanne 0) keine grüne Linie, ohne `op` wird die Seite wie bisher geschätzt (`_watchSide`). Tests `test_monitor_incidents.py -k "kind_of_limit or margin"`, Zeilen "Vorfall 1.148.0". **Geänderte Grenze (seit 1.156.0, Entscheid des Nutzers 2026-12-05, "Variante B mit Verlauf"):** ein offener Vorfall übernimmt beim Start der Überwachung (`monitor._update_incidents` nach dem Neubewerten) geänderte `limit`/`op`/`margin` über `MonitorIncidents.update` (nur derselbe Sensor und dieselbe Art; vor 1.148.0 zählt nur die Grenze) und (seit 1.156.1 vor dem Neubewerten: beendet die neue Grenze den Vorfall, steht der Wechsel trotzdem im Verlauf) und merkt den Verlauf in `limits` (`[[at, limit, op, margin]]`, erster Eintrag der Anfang, höchstens `INCIDENT_LIMITS_MAX`, jeder Eintrag einzeln geprüft in `valid_incident`, im Backup); oben steht immer die geltende Grenze. Die Grafik zeichnet abschnittsweise (`log.js _watchSegs`), Marke `.ag-wt-tick.chg`. Fängt alles ab, hält nie eine Regel auf. Tests `test_monitor_incidents.py`, Zeilen "Vorfall 1.156.0", Suite `wtchart-e2e.mjs` (Nachbau `&watchlimits=1`).
- Zoom des Plan-Editors als Zahl (seit 1.133.0, Wunsch des Nutzers 2026-12-04): die Prozentzahl ist ein Feld (`data-pe="zoom-value"`, `planedit._zoomTo`: ganze Prozent, begrenzt auf `ZOOM_MIN` bis `ZOOM_MAX`, keine Zahl lässt den Zoom; Enter gibt den Fokus ab, beim Tippen überschreibt `_applyView` das Feld nie), + und − gehen zur nächsten Stufe von `ZOOM_STEP` (10 Prozentpunkte, nie wieder 25 %). **Sensoren auf mittelgrossen Anzeigen:** bis 1366 px Breite und nicht `narrow` gilt `--pl-ds: .8` (Sensoren, Messwerte, Namen; multipliziert mit `--pl-mz`). Suite `planlayout-e2e.mjs`.
- Grösse der Sensoren beim Zoomen des Plans (seit 1.129.0, Meldung des Nutzers 2026-12-03): beim Hineinzoomen wachsen Sensoren, Messwerte und ihre Namen gedämpft mit (`PlanUi.markZoom`: `z ** MARK_ZOOM_POW`, höchstens `MARK_ZOOM_MAX`; CSS-Variable `--pl-mz` an der Fläche, in der Ansicht über `viewStyle`, im Editor in `_applyView`), beim Herauszoomen bleiben sie gleich gross; der Anker bleibt der gesetzte Punkt (`transform-origin: 0 0`). Suite `planview-e2e.mjs`.
- Anzeigename je Sensor (seit 1.126.0, `display_names.py`; Wunsch und Entscheide des Nutzers vom 2026-12-03): **ein** Anzeigename je Sensor für das ganze Panel und den Plan, nie zwei. Er steht in den Einstellungen (`Settings.display_names`, höchstens `MAX_DISPLAY_NAMES`, Name höchstens `MAX_DISPLAY_NAME` (seit 1.127.0 80 Zeichen, Wunsch des Nutzers; auch für `mark.name`, im Panel `limits.alias` und `ALIAS_MAX`), Kennung nur `binary_sensor`/`sensor`: `settings.valid_display_names`); `mark.name` im Plan ist sein Spiegel (`Plans.async_apply_names`, die Revision zählt weiter, ein offener Entwurf läuft in den Konflikt). Beide Seiten schreiben: Sensor-Blatt (WS `set_display_name`, sofort gespeichert, kein Entwurf; `display_names.async_set`) und Plan-Editor (nach `save_plans`: `async_from_plan(hass, entry_id)`, nur der gespeicherte Plan zählt, seit 1.137.0; eine Marke ohne Namen nimmt den Anzeigenamen weg, ein Sensor ausserhalb des Plans behält ihn; `async_apply_names` schreibt in jeden Plan); beim Start und nach einem Backup gleicht `async_reconcile` ab (Namen aus Plänen bis 1.125.0 werden übernommen, sonst gelten die Einstellungen). **Nur Anzeige:** Fehlertexte der Anlage und Entitäten nennen weiter `devices.display_name`; **Meldungen** (Push, Wartung, Platzhalter `{sensor}` der Überwachung, Zeilen des Selbsttests) nennen seit 1.138.0 den Anzeigenamen (`devices.notify_name`: nur mit "Anzeigenamen verwenden", sonst und bei jedem Fehler `display_name`; Entscheid des Nutzers 2026-12-04, ersetzt den von 1.126.0; Tests `test_display_names.py -k "messages or alarm_push or name_for_messages or broken_setting"`, Zeilen "Anzeigename in Meldungen" in `scripts/mutation_check.py`); ein Fehler im Abgleich hält nie das Speichern des Plans, den Start oder das Wiederherstellen auf (`try`). Der Server liefert je Sensor `name` (was das Panel zeigt), `sensor_name` und `alias`; Schalter "Anzeigenamen verwenden" (`use_display_names`, Standard an, über `save_display`) gilt für das Panel, **der Plan zeigt den Anzeigenamen immer**; "Gerätename vor dem Sensornamen" gilt für Sensoren ohne Anzeigenamen. Panel: `host._name` (Anzeige), `host._realName` (Titel, Vorbelegung), `host._alias`; Kopf der Sensoransicht und des Sensor-Blatts (seit 1.128.0, Mockup `sensoransicht-kopf-v1`, Variante A, Entscheid des Nutzers): der Anzeigename ist der fette Titel, der Name des Sensors steht klein darunter (`.ag-sv-real`; der Bezug darf nie verloren gehen), Art, Bereich und Integration als Marken (`.ag-sv-meta`, `.ag-sv-mchip`; nie `.ag-sv-chips`, das gehört dem Reiter "Gerät"); mit ausgeschaltetem "Anzeigenamen verwenden" ist der Sensor der Titel und der Anzeigename steht in "" darunter (`.ag-alias`); der Stift direkt hinter dem Titel der Sensoransicht (`.ag-sv-edit`, `data-sv="alias"`, seit 1.134.0) öffnet dasselbe Fenster auf jeder Seite (die Knöpfe von `#ag-senalias` gelten überall, nie nur unter Konfiguration › Sensoren); das Fenster `#ag-senalias` ist mit dem aktuellen Namen vorausgefüllt, der Name des Sensors selbst wird nie als Anzeigename gespeichert. Im Backup (`settings.display_names`, `use_display_names`; ein älteres Backup lässt sie und nimmt die Namen seines Plans dazu) und in "Gemeinsame Daten zurücksetzen". Tests `tests/test_display_names.py`, Suite `alias-e2e.mjs`, Zeilen "Anzeigename:" in `scripts/mutation_check.py`.
- Alarm auf dem Plan abspielen (seit 1.121.0, `recording.py`, `panel/replay.js`; Wunsch und Entscheide des Nutzers vom 2026-12-03, Mockup `alarm-wiedergabe-v1`, Variante B): Knopf `data-log="replay"` oben in der Karte des Alarms, Fenster `#ag-replay` (Handy Vollbild) mit dem Plan von damals, Zeitleiste, Abspielen (Play-Regel: rot mit Stopp), vorigem und nächstem Ereignis, Tempo, "Mitgehen", Zahlen der Reihenfolge und gepunkteter Linie, Vorlauf schraffiert; alle Hinweise in einer zugeklappten Zeile (`.ag-rp-notes`, `data-rp="notes"`, seit 1.122.0, Wunsch des Nutzers: nie wieder mehrere Hinweiszeilen über dem Plan). **Das Fenster liest nur** und zeichnet aus der Aufzeichnung (kein Video); der Plan wird über `PlanUi.stageHtml(floor, { replay })` gezeichnet (nie ein zweiter Zeichner). **Abbild und Vorlauf sind Zusatz:** `_begin` legt `record["plan"]` (Kopie der Stockwerke, nie ein Bild, höchstens `RECORDING_PLAN_MAX`) im `try` ab und startet den Vorlauf als Hintergrundaufgabe (`_async_pre`: wartet `RECORDING_PRE_DELAY`, liest höchstens `RECORDING_PRE_TIMEOUT` aus dem Recorder, `RECORDING_PRE_SECONDS` vor dem Beginn, höchstens `RECORDING_PRE_MAX` Einträge, nur Sensoren der Anlage); nichts davon hält Aufzeichnung, Alarmaktionen oder Meldung auf (Tests "scheitert" und "hängt" in `tests/test_replay.py`). Beides steht nie in der Antwort `log` (`AlarmRecorder.public()`, dort nur `replay: {plan, pre}`), sondern kommt auf Abruf (`recording_replay`, nur Administratoren, in `COMMANDS`). **Sensor ohne eigenen Platz (seit 1.123.0, Wunsch des Nutzers 2026-12-03):** gehört er zu einer Form (Liste der Form, oder `room.area` = `area_id` des Sensors), leuchtet die kleinste solche Form und er steht als gestricheltes Symbol in ihrer Mitte (`replay.js s.ghost`, `.ag-rp-ghost`, über `stageHtml` `extra`), mit Zahl und Linie. Alarme ohne Abbild nehmen den heutigen Plan mit Hinweis; ein Planbild von damals wird nicht aufbewahrt (fehlt es, steht der Plan ohne Bild da, mit Hinweis). Suite `replay-e2e.mjs`, Nachbau `?replay=sample` (`?replay=fail`), Zeilen "Wiedergabe:" in `scripts/mutation_check.py`.
- Protokoll und Alarme im Backup (seit 1.121.0, Wunsch des Nutzers 2026-12-03): eigene und heruntergeladene Backups tragen je Anlage `log` (`events`, beendete `recordings` mit Abbild und Vorlauf): was die Anlage aufbewahrt, also höchstens `KEEP_DAYS`, `EVENTS_KEEP`, `RECORDINGS_KEEP`. **Auch automatische Backups** (seit 1.122.0, Wunsch des Nutzers 2026-12-03: beide Arten enthalten dasselbe; 1.121.0 liess es dort weg): `backup._same` vergleicht ohne `log`, ändert sich nur das Protokoll, bekommt das neueste automatische Backup den Stand und Zeitpunkt von jetzt statt eines weiteren. Beim Einlesen wird jeder Eintrag einzeln geprüft (`events.plain`: nur JSON-Werte in Grenzen; `valid_backup_recordings`; das Abbild wie ein Plan über `plans.valid_snapshot`, nie ein freier Wert, der als CSS ins Panel käme); **ein ungültiger Eintrag fällt weg, das Backup bleibt gültig**. Wiederherstellen (`restore_log`, Schalter `data-sys="rl"`, Standard an) **nimmt nur dazu, was fehlt** (`EventLog.async_import`, `AlarmRecorder.async_import`): nie ersetzen, nie löschen, ein laufender Alarm bleibt an erster Stelle, zurückgeholte Alarme gelten als gesehen; ein Fehler darin hält das Wiederherstellen der Einstellungen nie auf. Codes sind nie enthalten. Tests `tests/test_replay.py -k "backup or restoring or log"`, Zeilen "Backup Protokoll:" in `scripts/mutation_check.py`.
- Aufräumen beim Löschen einer Anlage (seit 1.82.0, Wunsch des Nutzers): `async_remove_entry` löscht ausser den Daten der Anlage ihre `last_changes` (nur Sensoren, die keine andere Anlage nutzt); mit der letzten Anlage auch Protokoll der HealthCheck-Dienste, Wartungsstand, Zusatz (Wunsch des Nutzers 2026-11-22): `__init__._async_cleanup_leftovers` läuft `CLEANUP_DELAY` (300 s) nach dem Start und danach alle `CLEANUP_EVERY` (24 h; `_async_schedule_cleanup`, endet mit der letzten Anlage in `async_unload_entry`) und löscht Ablagen je Anlage (`events|recordings|workflow|monitor|state.<entry_id>`) ohne Anlage sowie `last_changes` nicht mehr genannter Sensoren; jede Anlage in jedem Zustand zählt (auch deaktiviert), vor dem Löschen wird noch einmal gefragt, Backups, Einstellungen, Töne und gemeinsame Ablagen bleiben, ein Fehler steht im Log und hält nie eine Anlage auf. Tests `tests/test_cleanup_leftovers.py`, Zeilen "Aufräumen" in `scripts/mutation_check.py`.
  Sensorstatistik und Empfangsverlauf (Instanzen im Speicher zuerst verwerfen, damit nichts neu schreibt). **Backups, Einstellungen und eigene Töne bleiben.** Jede neue gemeinsame Ablage ergänzt diese Liste (`tests/test_remove_cleanup.py`).
- Zauberstab des Einrichtungsassistenten (seit 1.73.0, Wunsch des Nutzers): wiederholt sich alle `WAVE_PAUSE_MS` (30 s) nach dem Ende (`WAVE_LEN_MS`) und endet
  mit der Sternschnuppe wie im Device Panel (`ag-wz-comet`, `ag-wz-land`), auch bei "Bewegung reduzieren". Ablauf (seit 1.74.4, Wunsch des Nutzers 2026-11-21: "wie im Comic", alles vom Stab ausgelöst, **nie Pausen dazwischen**, jeder Teil beginnt, wenn der vorige endet; Zeiten in `WAVE` in `styles.js`, 3,9 s): der Stab schwingt im Kreis und schnippt zum Punkt; mit dem Schnippen gleiten die Sterne zum Punkt und werden eingesogen (Ziel `WAVE_DOT` in Einheiten des Symbols, `WAVE_FLY`), der Punkt schwillt je Stern an; mit dem letzten Stern rast der Komet los (`WAVE_LAUNCH`), **der Punkt bleibt dabei immer sichtbar und ist selbst der Träger des Kometen** (`.ag-wzbtn-dot` dreht um die Knopfmitte, Ursprung `-9px 18px`, Animation `ag-wz-orbit`; der Schweif ist sein `::before`, der sichtbare Punkt sein `::after` mit `ag-wz-land`: **der Schweif gehört immer zum Punkt, nie als eigener Ring am Knopf, sonst läuft er dem Punkt davon**; Rand des Punktes dünn und weich), 1,3 s, dreht eine Runde, bei der Ankunft (`WAVE_BOOM`) blitzt der Punkt auf und ein Ring explodiert (`::after`, `ag-wz-burst`), zugleich werden die Sterne an ihrem Platz eingeblendet. Je Stern eine Zeitleiste für Bewegung und Ein-/Ausblenden (`ag-wz-star<i>`, `ag-wz-fade<i>`, in `styles.js` erzeugt); `WAVE_LEN_MS` 4200 liegt über `WAVE.total`; der Zeitgeber stoppt, wenn der Knopf weg ist. Vor einer Änderung ein GIF aus dem Nachbau zeigen (Einzelbilder mit angehaltenen Animationen).
- Akzentfarbe je Anlage (seit 1.75.0, Wunsch des Nutzers 2026-11-21): Option `accent` der Anlage (`const.ACCENTS`: `ha` = Farbe des HA-Themes, `sky`, `ocean`, `teal`, `indigo`, `pink` (Magenta), `green`; seit 1.136.0 ohne `orange`, `red`, `graphite` (Entscheid des Nutzers 2026-12-04: Orange und Rot gehören allein Wartung, Störung und Alarm; `RETIRED_ACCENTS` werden beim Laden und im Backup zu `ha`, `__init__._migrate_accent`); die Bewegung auf dem Plan nimmt die Akzentfarbe (`--ag-motion` aus `common.js motionColor`: ein festes Blau, wenn die Farbe grau, rot oder orange ist); **nur diese Schlüssel, nie ein freier Text oder Farbwert vom Client**: er käme als CSS ins Panel), gespeichert mit `save_system`, bei `create_system` schon wählbar, im Backup, im Panel `common.js ACCENTS` (Farbwerte) und `_applyAccent` (überschreibt `--ag-primary` am Panel; überall `var(--ag-primary)` nutzen, nie ein festes Blau). Kapitel unter Konfiguration › Anlage direkt über dem Einrichtungsassistenten (seit 1.75.1, Wunsch des Nutzers 2026-11-22: eine Zeile wie Töne, Codes und Backups mit dem neutralen Symbol `paletteDots` (`ag-tint-neutral`; im Titel des Fensters dasselbe Symbol, seit 1.98.0, Meldung des Nutzers 2026-11-28: vorher die orange Palette), die Auswahl im Fenster `#ag-accent` mit Vorschau `accentPreview`; das Fenster ändert nur den Entwurf ("Übernehmen"), Abbrechen und Schliessen stellen die Vorschau zurück; die Zeile trägt bis zum Speichern "Noch nicht gespeichert"; seit 1.75.2: Punkt mit Namen in der Zeile (seit 1.75.3 ohne Mini-Vorschau: nie Attrappen von Bedienelementen in einer Zeile), die Vorschau im Fenster ist eine Simulation (`ACC_PV`, `accpv-*`, der Balken ist ein Schieber), die nie etwas ändert oder speichert). Tests `test_accent.py`, Suite `accent-e2e.mjs`, Zeilen "Akzentfarbe" in `scripts/mutation_check.py`.
- Ecken der Tabellen (seit 1.73.0): die klebende Kopfzeile einer Tabelle in einer Karte mit rundem Rand trägt dort denselben inneren Radius (17 px); auf dem
  Handy ist die Zeile selbst gerundet und ihre `th` transparent. Jede neue Tabelle in einer Karte kommt in `tests/panel/suites/corners-e2e.mjs`.
- Protokoll der HealthCheck-Dienste (seit 1.68.0, `healthcheck_log.py`, `panel/healthlog.js`; Wunsch und Entscheide des Nutzers vom 2026-11-19,
  17:06 bis 17:48, Mockups `healthcheck-protokoll-v1`/`-v2`): je Aufruf Zeit, Art (`ok`, `report`, `fail`, `test`), Ergebnis, HTTP-Status,
  Antwortzeit und Auslöser; **nie die URL und nie der Text einer Ausnahme** (Test in `test_security.py`). Aufbewahrt: einzelne Aufrufe
  `HEALTHLOG_CALL_HOURS`, Stundenwerte `HEALTHLOG_HOUR_DAYS`, Tageswerte `HEALTHLOG_DAY_DAYS` (Ortszeit von HA, mit Sekunden ohne Daten, gezählt in
  `record` über `last` und `interval`), Ereignisse `HEALTHLOG_EVENT_DAYS` und höchstens `HEALTHLOG_EVENT_MAX` je Dienst (Entscheide "ältere nur
  zusammengefasst", "passt", 18:35 "einverstanden" für 90 Tage und 1 Jahr); eigene Ablage `HEALTHLOG_STORE_KEY`, geschrieben spätestens
  `HEALTHLOG_SAVE_DELAY` nach dem ersten ungeschriebenen Aufruf (eigener Zeitgeber, **nie** `Store.async_delay_save` mit fester Verzögerung: das
  verschiebt bei jedem Aufruf und schriebe erst beim Beenden) und bei `EVENT_HOMEASSISTANT_FINAL_WRITE`; seit 1.150.0 im Backup (siehe "Verlauf im Backup"); ein entfernter Dienst nimmt sein Protokoll mit. **Das Protokoll hält nie ein Lebenszeichen auf**
  (`healthcheck._send`: `record` im `try`, nach dem Setzen des Zustands). Abruf nur auf Anfrage (`alarmageddon/healthcheck_history`, nur
  Administratoren, Zeiträume `HEALTHLOG_RANGES` bis 1 Jahr), nie in `data` (dort nur `log` = Zustand und seit wann je Dienst). **Zahl und Liste
  folgen genau dem gewählten Zeitraum** (Vorgabe des Nutzers, auch für die einzelnen Aufrufe): `events_total`, `calls_total`, höchstens 300 Zeilen
  mit Hinweis; ab 90 Tagen ganze Tage (Beginn Mitternacht des ersten Tages).
  Ansicht mit den Bausteinen der Sensoransicht (`HealthLogView extends SensorView`, Fenster `#ag-hclog`, Weiche in `_onClick`/`_onInput` vor der
  Sensoransicht; im Kopf seit 1.69.0 die runden Knöpfe der Liste "Fehler senden", "Lebenszeichen senden", Stift, `healthlog.js _actsHtml`, Wunsch
  des Nutzers 21:50); Grafik bis 1 Tag Herzschlag mit Band, 7 Tage grosses Stundenraster (seit 1.76.0, Wunsch des Nutzers 2026-11-22, "Vorschlag A"; bei nur einem Dienst keine Auswahl im Kopf), 30 Tage Raster (Entscheid "Vorschlag 1"), 90 Tage und 1 Jahr Raster
  Monat × Tag (Mockup v3 "B", Lücke ab `HEALTHLOG_GAP_DAY_MINUTES`); Antwortzeit mit Zonen 300 ms und 1 s. Statuskachel: sind Dienste eingerichtet,
  ist die Zeile des Selbsttests geteilt (`selftest.js tileHalf`, `healthcheck.js tileHalf`, gleich hoch), ohne Dienste wie bisher und ohne Einladung.
- Meldungen der HealthCheck-Dienste (seit 1.68.0, Wunsch des Nutzers vom 2026-11-19, 18:42/18:43; seit 1.69.0, Wunsch 22:16/22:17, eine
  Wartungsmeldung wie "Selbsttest"): Art `healthcheck` in `NOTIFY_TYPES` (Gruppe `maintenance`, Standard an, nicht kritisch) mit `notify.healthcheck_fails`
  (`HEALTHCHECK_NOTIFY_FAILS_RANGE`, Standard 2) und `notify.healthcheck_up` (Standard an). Feste Texte `hc_down_*`, `hc_up_*` in `notify.TEXTS`,
  **nie die URL**, Klickziel `?view=healthcheck`. `healthcheck._notify` nach jedem Aufruf **ohne** Testknopf: "antwortet nicht" einmal je Ausfall nach
  `healthcheck_fails` gescheiterten hintereinander und nur, wenn die Meldung an ist; "antwortet wieder" nur nach einem "antwortet nicht" und nur mit
  `healthcheck_up`, nie kritisch; `_fails`, `_fail_since`, `_down` in der Ablage (ein Neustart meldet nicht noch einmal); im `try` (hält nie ein
  Lebenszeichen auf). Gesendet über `notify.async_send_healthcheck` (Empfänger leer = Wartung). Die Form aus 1.68.0 (`notify["healthcheck"]` mit `fails`,
  `hc_down`, `hc_up`) übernimmt `settings._healthcheck_1_68` beim Laden, aus Backups und von einem alten Panel; `save_notify` lehnt sie ab. Der Selbsttest
  meldet `ping_failed` nicht (`selftest._report`), der Befund bleibt. Testmeldung über `test_notify` (Art `healthcheck`). Tests
  `tests/test_healthcheck_notify.py`, Suiten `hcnotify-e2e.mjs`, `play-e2e.mjs`, Zeilen "Meldung HealthCheck" in `scripts/mutation_check.py`. Tests
  `tests/test_healthcheck_log.py`, Suite `hclog-e2e.mjs`, Zeilen "Protokoll HealthCheck" in `scripts/mutation_check.py`. Der Nachbau rechnet wie der
  Server (`__hcLogHistory`, `?hclog=empty`).
- Konfiguration › Benachrichtigungen (seit 1.69.0, Wünsche des Nutzers vom 2026-11-19, 22:20 und 22:27; Entscheid 23:01 "C", Mockups `meldungen-v1`):
  jede Meldung der Kapitel "Störungsmeldungen" und "Wartungsmeldungen" ist eine Karte (`notify.js _card`, `.ag-ntk`, Farbe des Kapitels: Störung rot,
  Wartung orange) mit Schalter, Kurzfassung, Play und Stift; der Stift öffnet das Fenster `#ag-ntkind` (`renderKind`). **Gespeichert wird nur auf der
  Seite** (Vorgabe des Nutzers): das Fenster ändert den Entwurf (`NotifyUi.draft`), "Übernehmen" schliesst, "Abbrechen", X und Escape stellen nach der
  Rückfrage (`_dlgDirty` → `kindDirty`) den Stand beim Öffnen wieder her (`openKind` merkt Entwurf und leere Empfängerlisten). Eine geänderte Meldung
  trägt "Noch nicht gespeichert" mit dem orangen Punkt (`kindChanged`); eine ungültige Zahl hält "Übernehmen" auf (`ntkRange`). Zahlen einheitlich im
  Raster `.ag-ntk-nums` (Beschriftung links, Felder in einer Flucht, Hinweis darunter). Eine neue Meldungsart ergänzt `GROUPS`, bei Zahlen `NUMBERS` und
  `RANGES`, die Kurzfassung (`_summary`, Texte `ntkAfter_*`), und die Suiten `ntcards-e2e.mjs`, `switches-e2e.mjs`.
- Batterie schwach (Wartung, `maintenance.py`; seit 1.68.0, Wunsch des Nutzers vom 2026-11-19, 19:38, nach einer Meldung "Batterie 1 %" bei 61 %):
  die Meldung geht erst hinaus, wenn die Batterie bei `battery_checks` Prüfungen hintereinander (`BATTERY_CHECKS_RANGE`, Standard 3, Prüfung alle
  `MAINTENANCE_INTERVAL`) unter der Schwelle liegt; ein Wert über der Schwelle beginnt neu, ein Batteriesensor ohne Wert zählt nicht und beginnt
  nicht neu. Die Zählung (`Maintenance._low`) lebt nur im Speicher: ein Neustart verzögert höchstens. Statusentität und Übersicht zeigen den
  aktuellen Wert sofort. Tests `tests/test_maintenance.py` (ältere Tests mit `_setup(checks=1)`), Suite `hardening-e2e.mjs`, Zeilen "Batterie
  schwach" in `scripts/mutation_check.py`.
- Ausnahmen der Wartungsmeldungen (seit 1.146.0, Wunsch und Entscheide des Nutzers vom 2026-12-05, Mockup `wartung-ausschluss-v1`, Variante B): Sensoren lassen sich von "Batterie schwach" und "Sensor nicht erreichbar" ausschliessen, **bei der Meldung, nie am Sensor und nie je Modus oder Anlage** (`settings.notify["exclude"][art]`, Arten `NOTIFY_EXCLUDE_KINDS`, höchstens `MAX_NOTIFY_EXCLUDE`; nur Kennungen `binary_sensor.`/`sensor.`, nie ein freier Text: `settings.valid_exclude`, Schema von `save_notify`; das Speichern einer Liste lässt die andere). Ein ausgeschlossener Sensor bekommt die Meldung nicht (`maintenance.async_check`) **und zählt dafür nicht als Problem** (Statusentität `sensor._problems`, Statuskachel und Karte; `settings.excluded_sensors` fängt jeden beschädigten Wert ab: dann gilt "keine Ausnahme", nie ein Fehler); sein Zustand bleibt in der Übersicht sichtbar, Alarm, Störungsmeldungen und Selbsttest sind nie betroffen. Nach dem Speichern rechnet die Statusentität neu (`SIGNAL_NOTIFY_SETTINGS`). Panel: Abschnitt "Ausnahmen" im Fenster der Meldung (`notify.js _excludeRow`), zweites Fenster `#ag-ntex` mit einer Liste zum Ankreuzen (ausgeschlossene oben, Suche, Pillen, "Nur ausgeschlossene"; für die Batterie nur Sensoren mit Batterie); es ändert wie das Fenster der Meldung nur den Entwurf, gespeichert wird auf der Seite. Die Knöpfe "Ausnahmen bearbeiten" und "Testmeldung senden" sind gleich breit (seit 1.146.1, Wunsch des Nutzers 2026-12-05: gemeinsame feste Breite in `styles.js`, nie eine Mindestbreite: mit der Schrift der CI war ein Text breiter; am Handy in einer Flucht, die Suite prüft es). **Zahl auf der Karte (seit 1.147.0, Wunsch des Nutzers 2026-12-05):** die Karten der zwei Meldungen tragen links von Play die Pille `.ag-ntk-ex` ("Keine Ausnahmen", "1 Ausnahme", "N Ausnahmen"; mit Ausnahmen orange, Klasse `has`; immer da, damit man sieht, dass es Ausnahmen gibt), aus dem Entwurf gezählt; ein Tipp (`ex-card`) öffnet das Fenster der Meldung mit den Ausnahmen darüber; die Kurzfassung nennt die Zahl nicht mehr. Sensoransicht: orange Pille "Keine Meldung: …" (`sensorview.js _excludedHtml`), ein Tipp öffnet die Ausnahmen (`host.openExclude`). Im Backup (`settings.notify`) und in "Gemeinsame Daten zurücksetzen". Eine weitere Meldung mit Ausnahmen ergänzt `NOTIFY_EXCLUDE_KINDS`, `EXCLUDE_KINDS` (Panel) und die Tests. Tests `tests/test_notify_exclude.py`, Suite `ntexclude-e2e.mjs`, Zeilen "Ausnahmen 1.146.0" in `scripts/mutation_check.py`.
- Einrichtungsassistent (seit 1.69.0, `panel/wizard.js`, `settings.py` `wizard`, WS `alarmageddon/wizard`; Wunsch und Entscheide des Nutzers vom
  2026-11-19, 20:43 und 21:05, Mockups `einrichtungsassistent-v1`): Zustand je Anlage in den globalen Einstellungen (`open`; `later` mit `until` =
  Datum von morgen in Ortszeit von HA; `hidden`; `done`; dazu `step`), fällig (`due`) rechnet der Server. Eine neue Anlage bekommt ihn (kein Eintrag
  = offen); beim ersten Laden nach dem Update (Ablage ohne `wizard`) gelten alle bestehenden Anlagen als `done`, sofort geschrieben; eine Anlage aus
  einem Backup bekommt `done`; Entfernen nimmt den Zustand mit; nie im Backup. Der Befehl ändert nie die Anlage selbst. "Später" führt am nächsten
  Tag **genau zum Schritt** zurück, bei dem man aufgehört hat (jeder Schrittwechsel geht an den Server). **Kein eigener Editor:** die Schritte
  speichern über die Entwürfe und das Speichern der Reiter (`SystemUi`, `SensorsUi`, `NotifyUi`, `ActionsUi`); "Zuordnung", "Alarmaktionen" und
  "Überwachung" sind die eingebetteten Ansichten (das Panel zeichnet in `.ag-wz-slot` als `_view`, `_tab`/`_sub` stehen auf dem Schritt, Ereignisse
  laufen weiter über die Reiter). Eine Änderung an einem Reiter gilt damit auch im Assistenten; was im Assistenten fehlen soll, blendet `styles.js`
  je Schritt aus. Er öffnet sich nie über ungespeicherte Änderungen oder ein offenes Fenster; der Start von Hand fragt vorher. Der Code ist
  freiwillig (seit 1.90.0 nur Codes pro Person), "Schnell hinzufügen" nur Sirene 3 Minuten und Alarmton (Entscheid: ohne Licht), "Überwachung" nur mit
  passenden Messwerten oder eingeschalteter Überwachung (seit 1.70.0: solange die Messwerte laden, bleibt ein angefangener Schritt "Überwachung" stehen,
  `_monitorFits`; Messwerte über das Fenster `#ag-wzpick`, nie alle als Knöpfe, Wunsch des Nutzers 2026-11-20). "Weitere Funktionen" am Schluss hat seit 1.73.0 je Funktion (ausser der Dashboard-Karte)
  einen runden Pfeil (`data-wz="more-go"`, `wizard._goMore`, `MORE`): er schliesst den Assistenten **ohne ihn abzuschliessen**, springt mit `openPlace` (Routinen,
  Codes, Töne, HealthCheck) nach Konfiguration › Anlage und öffnet das Fenster; das Schliessen des Fensters (`close`-Ereignis) startet den Assistenten wieder
  auf "Fertig" (`start`, offene Änderungen fragen vorher). Suite `wzmore-e2e.mjs`. Der Knopf "Konfiguration öffnen" schliesst ab wie "Fertig". Testmeldungen im Assistenten (seit 1.71.0, Wunsch des Nutzers
  2026-11-20, 11:40): je eine an die Standard-Empfänger der Alarme und der Wartung (`test_notify` mit `group`, `Notifier.send_group_test`: ohne
  Empfänger der Gruppe geht nichts hinaus, nie an die Empfänger einer Art; `kind` und `group` schliessen sich aus). Knopf im Kopf (seit 1.71.0,
  Entscheide des Nutzers 11:48): rund neben dem Stift (`_wizardBtn`), nur solange der Assistent weder `done` noch `hidden` ("Nicht mehr anzeigen") ist (seit 1.83.0, Wunsch des Nutzers 2026-11-23, ersetzt den Entscheid von 1.71.0), führt beim gemerkten Schritt weiter
  (`data-wz="run"`, offene Änderungen fragen vorher); der Zauberstab schwingt einmal je Laden, `WAVE_MS` nach dem Erscheinen (`_waveLater`), **auch bei
  "Bewegung reduzieren"** (Entscheid "immer animieren"); Suite `wzbtn-e2e.mjs`. Der Schritt "Voreinstellungen" (seit 1.97.0, Wunsch des Nutzers 2026-11-28, nach "Sensoren") zeigt genau die Ansicht des Fensters (`SensorsUi.presetsHtml(true)`, kein eigener Editor; "Weiter" speichert nur bei Änderung über `savePresets({wizard:true})`; Suite `wzpresets-e2e.mjs`). Ein neuer Schritt ergänzt `WZ_STEPS` (Panel) und `WIZARD_STEPS` (Server), die Texte `wz*`
  und die Suite `wizard-e2e.mjs`; Tests `tests/test_wizard.py`, Zeilen "Assistent" in `scripts/mutation_check.py`.
- Neustart und Absturz (seit 1.58.0, Code-Review): Der Zustand steht in einer eigenen Ablage (`controller._save_state`, `STATE_STORE_KEY`), sofort bei jedem
  Wechsel geschrieben; beim Start gilt der neuere von eigener Ablage und Restore-Stand von HA (`controller.newer_state`). Was beim Wiederherstellen
  auslösen muss (abgelaufene Eingangsverzögerung), löst erst in `controller.async_finish_restore()` aus, wenn alle Zuhörer angemeldet sind
  (`__init__.py`, nach `workflow.async_start()`): sonst gäbe es einen Alarm ohne Aktionen, Meldung und Aufzeichnung. Abgelegte Werte werden einzeln
  geprüft, ein beschädigter Wert macht die Anlage nie "nicht verfügbar". Nie `hass.async_block_till_done()` im Code der Integration (wartet auf jede
  Aufgabe von HA); Ziele von `async_call_later` sind immer `@callback`-Funktionen, nie ein `lambda` (läuft sonst in einem Thread). Tests in
  `tests/test_review_1_58.py`, Zeilen "Code-Review 1.58.0" in `scripts/mutation_check.py`. **Start der Aktionen (seit 1.142.0, Code-Review S):** der Automat hört schon zu, während `workflow.async_start` die Ablage liest; ein gespeicherter Lauf
  ersetzt nie einen Lauf, der inzwischen begonnen hat (`_resumes`), weiter geht nur der Lauf des laufenden Alarms (`alarm_since`, `_same_alarm`), jeder andere endet für sich
  (`_retire`, mit Übergabe an einen Alarm wie K1), und die Alarmaktionen starten vor diesem Zurückstellen (`_catch_up`). Tests `tests/test_review_1_142_s.py`.
- Code-Review 1.87.0 (2026-11-24, Entscheide des Nutzers; Tests `tests/test_review_1_87.py`, Zeilen "Code-Review 1.87.0" in `scripts/mutation_check.py`):
  **Übergabe zwischen Läufen (K1):** ein endender Lauf (quittierter Alarm, Voralarm, Test) stellt Geräte, die ein neuer Alarm schon schaltet, nie zurück,
  sondern gibt ihren Zustand von vorher weiter (`workflow._owned_by_alarm`, `_hand_over`, `_taken_over`); ein Schritt des Alarms wartet höchstens
  `HANDOVER_TIMEOUT`, bis der alte Lauf ein Gerät freigibt (`_await_free`, in `step_budget` eingerechnet). Jeder neue Schritt, der Geräte schaltet, ruft
  `_await_free` und stellt über `_restore(run, owner)` zurück. **Sensorgedächtnis (H1, M1):** zu → ausgefallen (während überwacht) → offen zählt nach
  `RETURN_CONFIRM` als Öffnen; Wechsel während des Neuladens reicht `_apply_handover` nach; nie ein Alarm aus "nicht verfügbar → offen" ohne vorheriges
  "zu" unter Überwachung. **"Muss beim Scharfschalten erreichbar sein" (M4):** Option `reachable` (Voreinstellung Tür, Fenster, Bewegung; einmalige
  Migration über `presets_reachable` in Einstellungen und Backups, danach entscheidet der Nutzer); `open_ok` wird im Panel umgekehrt als "Muss
  geschlossen sein" gezeigt (`invert`), bei Bewegung nicht (`notFor`). Panel (`_unreachable`), Karte (`unreachable_sensors`) und Server
  (`blocking_unreachable`) rechnen gleich. **"Umgehen" (`bypass`) gibt es seit 1.92.0 nicht mehr** (Frage des Nutzers 2026-11-26 "das
  widerspricht sich doch", Entscheid "Ja mach es so"; 1.89.0 bis 1.91.x galt es nur für offene Sensoren, eingerückt unter "Muss geschlossen sein").
  Wo es wirkte, darf der Sensor offen sein (`settings.fold_bypass`: je Ebene wie `controller.option`, neu `open_ok` = bisher `open_ok` oder `bypass`,
  geschrieben nur, wo der Sensor dort einen eigenen Wert hatte): einmal beim Laden der Einstellungen für alle Anlagen, auch nicht geladene, mit den
  Voreinstellungen von vorher (`stored_presets`, Vermerk `presets_no_bypass`, sofort geschrieben), danach je Anlage beim Laden (Reste aus
  "Offener Sensor beim Scharfschalten" bis 0.31.0), in Backups mit deren Voreinstellungen (`SENSOR_VALUES_BACKUP` nimmt `bypass` nur dort an);
  `valid_presets` macht aus `bypass` `open_ok`. Das Panel kann `bypass` nicht speichern (`SENSOR_VALUES`, `save_presets`). Übergangen wird ein
  offener Sensor nur noch mit "Trotzdem scharf schalten" (`force`, `bypassed_sensors`). Nie wieder eine Option einführen, die einer anderen
  widerspricht. Der Aufbau für abhängige Schalter (`OPTIONS[].under`, `common.optionShown`, `.ag-osub`) bleibt, keine Option nutzt ihn. Tests
  `tests/test_bypass_removed.py`, Suiten `bypass-e2e.mjs`, `review-e2e.mjs`, Zeilen "1.92.0" in `scripts/mutation_check.py`. **Weiterer Sensor im Alarm (H2):** immer Protokoll und Meldung (`alarm_again`, gedrosselt); Nachalarm nur
  mit `realarm_enabled`, nur wenn die Aktionen durch sind, höchstens `realarm_count`, Zustand "vorher" bleibt der vor dem ersten Alarm. **Codes (M2,
  M3):** Sperre wächst nach `CODE_LOCKOUT_STEPS`, steht in der eigenen Ablage (eine `Store` je Anlage für die Laufzeit von HA, `controller.state_store`;
  nie eine zweite Instanz derselben Ablage anlegen, sonst liest das Neuladen einen alten Stand); Moduswechsel im scharfen Zustand und in der
  Ausgangsverzögerung verlangt den Code (`code_mode_change`), ausser `skip_code`; seit 1.88.0 je Anlage abschaltbar (`code_mode_required`, Standard an, nur `False` schaltet ab, Tests `tests/test_mode_code.py`). **Nie signierte Ton-URLs einbauen** (Entscheid M7 "Nie umsetzen").
- Alles aus dem Optionsdialog auch im Panel (seit 1.89.0, Wunsch des Nutzers 2026-11-25): jede Einstellung, die der Optionsdialog von HA kennt, hat
  auch einen Platz im Panel, im Stil der übrigen Seite und ohne unnötigen Platz (Schalter, die ohne eine sichere Voraussetzung nichts bewirken,
  erscheinen erst mit ihr). Die Schalter zum Code im Entwurf (`system.js CODE_KEYS`) folgen dem Server, solange sie unverändert sind (`_followCodes`);
  Entfernen des letzten vollständigen Codes setzt `code_arm_required` und `code_ack_required` zurück (`ws_remove_code`). Suite `codeswitches-e2e.mjs`.
- **Kein Hauptcode (seit 1.90.0, Frage des Nutzers "Wieso braucht es den Hauptcode überhaupt?", Entscheid "Abschaffen", 2026-11-25):** es gibt nur
  Codes pro Person; ein Code ohne Benutzer erfüllt alles, wofür der Hauptcode da war. Nie wieder einen zweiten Weg für Codes neben der Liste `codes`
  einführen. Ein Hauptcode früherer Versionen (`code_hash`, `code_salt` in den Optionen) wird beim Laden einmal zum Code pro Person "Hauptcode"/"Main code" (Sprache von HA, nie doppelt:
  "… 2") ohne Benutzer, mit demselben Hash und Salz (`__init__._migrate_main_code`, vor dem Controller; die Schalter bleiben; ein unvollständiger oder
  unlesbarer Wert fällt weg, `_hex`). Einrichtung und Optionsdialog von HA haben kein Codefeld mehr; "Code zum Scharfschalten"/"Quittieren" im Dialog
  verlangen einen vollständigen Code pro Person (`config_flow._has_code`, Fehler `code_missing`). `controller.has_code`, `_candidates` und `backup._has_code` kennen nur
  vollständige Einträge in `codes`. Es gibt keine Befehle `set_main_code`/`remove_main_code` und kein
  `main_code` in `data`. Tests `tests/test_main_code_migration.py`, `tests/test_config_flow.py -k "code"`, Zeilen "Hauptcode abgeschafft" in
  `scripts/mutation_check.py`; die Konstanten `CONF_CODE_HASH`, `CONF_CODE_SALT` bleiben nur für die Umstellung und die Schwärzung der Diagnose.
- Nachalarm pro Modus (seit 1.89.0, Wunsch des Nutzers 2026-11-25): Schalter `realarm_per_mode` wie bei den Zeiten (Standard aus, nur `True` schaltet
  ein); an, gilt `realarm_scopes[auslöser]` des laufenden Alarms (`const.realarm_for`, Auslöser = `plan[0]`, "Immer aktiv" = `always`), fehlt er, der
  gemeinsame Wert. Beschädigte Werte bleiben im Bereich 1 bis 10, der Alarm läuft immer weiter. Panel, Backup und `save_system` prüfen streng
  (`schemas.REALARM_SCOPES`). Ein neuer Auslöser ergänzt `WORKFLOW_TRIGGERS`, `RA_SCOPES` (Panel) und die Tests `tests/test_realarm_per_mode.py`.
- Ausfall in der Ausgangsverzögerung (seit 1.89.0): ein Sensor der Zone, der in der Ausgangsverzögerung ausfällt und beim Scharfwerden nicht zurück
  ist, wird gemeldet wie ein Ausfall im scharfen Zustand (mit "Ausfall gilt als Alarm" der Alarm); zu → ausgefallen → offen nach dem Scharfwerden ist
  ein Öffnen. Nie still scharf werden. Tests `tests/test_exit_delay_offline.py`, Zeilen "Ausgangsverzögerung" in `scripts/mutation_check.py`.
- Einrichtungsassistent am Computer (seit 1.89.0, Wünsche des Nutzers 2026-11-25): ein Fenster über dem ganzen Panel (`_wizardPopup`, `.ag-wzpop`),
  deckend, **vom Panel ist dahinter nichts zu sehen**; Breite wie der Inhalt des Panels (höchstens 1680 px, mittig). Der Inhalt des Panels ist
  solange leer und `inert`. Alles, was über dem Panel erscheinen muss (Meldungen `.ag-toast`, Ladeanzeige `.ag-ld`), braucht einen z-index über 40;
  Dialoge (`<dialog>`) liegen ohnehin darüber. Auf dem Handy bleibt der Assistent im Inhalt. Suite `wizard-e2e.mjs`.
- Jede Änderung am Zustandsautomaten oder an der Szenario-Engine braucht
  Tests für: Deaktivieren während Verzögerung, Neustart während Alarm,
  Sensor fällt im scharfen Zustand aus.

## Sicherheitstests (seit 0.40.0, Code-Review)

Alarmageddon ist ein Sicherheitsprodukt: Tests sichern Zusagen, nicht Zeilen. Verbindlich:

- `tests/test_security.py` prüft Zusagen vollständig statt am Beispiel. Jeder neue WebSocket-Befehl bekommt einen Eintrag
  in `COMMANDS` (sonst scheitert `test_every_websocket_command_is_listed`); damit gelten für ihn automatisch
  "nur Administratoren" und "fremde oder nicht geladene Anlage abgelehnt".
- Jede neue Schutzmassnahme (Prüfung einer Berechtigung, eines Zustands, einer Eingabe, eines Absenders) bekommt einen
  Test **und** eine Zeile in `scripts/mutation_check.py`. Die Mutationsprobe baut die Massnahme aus und verlangt, dass
  ein Test scheitert; "ÜBERSEHEN" oder "FEHLT" ist ein Fehler, auch in der CI.
- Neue Zustände, Modi oder Empfängertypen ergänzen die parametrisierten Tests (Zustandsmatrix, Wiederherstellung,
  `recipient_users`), nicht nur einen Einzelfall.
- Geheimnisse (Code, Hash, Salz) dürfen in keiner Antwort, Ablage oder Logzeile der Integration stehen:
  `test_codes_and_hashes_never_leave_the_server` um jede neue Antwort und Ablage erweitern.
- Fehlertests zuerst rot sehen (LEARNINGS); Panel-Änderungen bekommen eine Prüfung in einer Suite unter `tests/panel`
  (`review-e2e.mjs` für Logik, die Server und Panel gleich rechnen müssen).

## Regel: Ebenen einer Einstellung

- Eine Einstellung, die sich mehr als global ändern lässt, bekommt alle
  Ebenen zugleich, mit Anzeige der Herkunft, Zurücksetzen, Übersicht der
  eigenen Werte, Sicherung und Wiederherstellung und Tests. Nie nur einen
  Teil der Ebenen bauen und den Rest später nachreichen.
- Ebenen für Alarmageddon (Entscheid des Nutzers, 2026-11-08, ersetzt den
  früheren Entscheid für vier Ebenen): zwei Ebenen, Voreinstellung je
  Sensorart (global, für alle Anlagen) › eigener Wert pro Sensor (Wirksam:
  Sensor > Sensorart). Keine eigenen Ebenen für Alarmanlage und Bereich.

## HACS

- Öffentliches Repository, genau eine Integration unter
  `custom_components/alarmageddon/`.
- `hacs.json` im Root mit `name`, `render_readme`, ehrlicher Mindestversion
  `homeassistant`.
- `manifest.json` mit `domain`, `name`, `version`, `documentation`,
  `issue_tracker`, `codeowners`, `config_flow`, `iot_class`,
  `integration_type`, `requirements`, `dependencies`/`after_dependencies`
  für jede importierte Integration.
- Brand-Bilder lokal unter `custom_components/alarmageddon/brand/`
  (`icon.png` 256 × 256, `icon@2x.png`, `logo.png`, `logo@2x.png`, Test
  der Masse), optional PR an home-assistant/brands.
- GitHub: Beschreibung, Topics und Issues sind gesetzt (geprüft 2026-11-08:
  `hacs`, `hacs-integration`, `home-assistant`, `homeassistant`,
  `integration`, `marketplace`; Lizenz MIT). Die HACS-Action prüft das mit.
- Actions `validate.yml` (HACS-Action und hassfest) und `tests.yml` müssen
  grün sein; Actions mit fester Commit-Version.
- Releases als GitHub-Release mit Tag (siehe "Git und Releases").

## Design-Regeln

Übernommen aus ha-device-panel (`docs/reference/device-panel-DESIGN.md`),
Klassen und Präfix (`--ag-`) für Alarmageddon neu. Details in
`docs/DESIGN.md`.

- **Runde Knöpfe sind überall gleich (seit 1.155.0, Wunsch des Nutzers 2026-12-05):** 44 px, Abstand 10 px, am Handy 14 px (`.ag-wf-btns`); auch Schloss und Stift des Plans (`.ag-pl-headbtns`) und die Diskette neben den Stockwerken (`.ag-pl-save`, seit 1.156.1; Suite `planview-e2e.mjs`). Nie wieder eine eigene Grösse für eine Reihe runder Knöpfe ohne Absprache.
- **Jede Reiterleiste trägt Symbole (Vorgabe des Nutzers, 2026-12-05, seit 1.143.0):** jeder Reiter einer Reiterleiste hat ein sprechendes Symbol vor
  dem Text, auf dem Handy bei drei oder mehr Reitern über dem Text (`.ag-wseg`, `.ag-pl-stack`). Ausgenommen sind nur Leisten, deren Reiter reine Zahlen
  oder Zeitwerte sind (Zeitraum, Sekunden, Schrittweite, Tempo) und die Kacheln `.ag-sv-tiles`. Eine neue Leiste kommt in die Suite `tabicons-e2e.mjs`.
- **Rückfrage beim Löschen und "Rückgängig" in den Aktionen (seit 1.153.0, Wünsche des Nutzers 2026-12-05):** der Papierkorb einer Aktion oder Gruppe öffnet `host._confirm` (rot, Text nennt den Namen und "erst mit Speichern"), entfernt wird nur aus dem Entwurf und nur die Aktion, nach der gefragt wurde. Fusszeile: Knopf `data-wf="draft-undo"` (nie `undo`: das gehört dem Editor) neben der Anzahl der Änderungen; `actions.js _noteUndo` legt bei jedem Zeichnen einen geänderten Stand des Entwurfs auf den Stapel (höchstens 100, "BASE" = gespeichert), `_clearUndo` nach Speichern, Abbrechen und `reset`; ein Entwurf, der wieder dem gespeicherten gleicht, behält seinen Verlauf. Am Handy stehen Abbrechen und Speichern gleich breit in einer eigenen Zeile (`.ag-footact`), die Anzahl wird nie überdeckt. Seit 1.154.0 auch in der Überwachung (`monitor.js _noteUndo`, `data-wf="mon-draft-undo"`, erster Stand `draft.base`) und im Plan-Editor in der Fusszeile (`planedit._footHtml`: Rückgängig und Wiederholen, nicht mehr in der Werkzeugleiste; am Handy Abbrechen und Speichern in eigener Zeile). Seit 1.155.0 (Wunsch des Nutzers 2026-12-05: "überall beide Knöpfe") überall auch "Wiederholen" (`redoStack`, `data-wf="draft-redo"`/`"mon-draft-redo"`; eine neue eigene Änderung leert ihn) und die Rückfrage auch beim Löschen einer Regel oder eines Schritts der Überwachung (`monDelTitle`). **Die Anzeige der Änderungen nimmt immer den Platz ihrer längsten Form ein** (seit 1.156.1, Wunsch des Nutzers 2026-12-05: `common.js steadyText`, die unsichtbaren Formen tragen ihren Text nur in `attr(data-t)`, nie im Text der Seite), Rückgängig und Wiederholen springen nie. Regeln in `styles.js` für die Fusszeile nur über `.ag-foot:has(.ag-footact)`, nie für alle Fusszeilen (1.153.0 machte so die Seite Meldungen am Handy zu breit). Suiten `undo-e2e.mjs`, `actions-e2e.mjs`, `planview-e2e.mjs`, `planlayout-e2e.mjs`.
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
- **Auch der Zeitraum ist eine Reiterleiste mit Kapsel (seit 1.73.0, Wunsch des Nutzers 2026-11-21):** die Leiste 3 Std. bis 1 Jahr in der Sensoransicht und im
  Protokoll der HealthCheck-Dienste ist `.ag-seg.ag-sv-range` mit `data-seg` (in der Sensoransicht je Reiter einer), die Kapsel fährt auch, wenn das Fenster beim Laden
  neu zeichnet (`_segSync` merkt die Lage je Leiste). Nie wieder eine eigene Leiste ohne Kapsel (`.ag-sv-seg` gibt es nur noch als Stil für andere Stellen). Suite
  `rangeslide-e2e.mjs` misst die Zwischenstände der Kapsel.
- **Reiter der Modi:** Jede Leiste, die zwischen den Modi wechselt
  (Sensoren, Aktionen, Benachrichtigungen, Anlage), trägt `ag-modeseg`:
  Symbole dunkelrot, "Überwachung" orange, Rand am gewählten Reiter, Text
  neutral. Nie blau, nie eigene Gestaltung (`docs/DESIGN.md`, seit 1.64.0).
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
- **Animation auf der Seite "Fertig" des Assistenten (seit 1.95.0, Wunsch und Entscheide des Nutzers 2026-11-28, Mockup `docs/mockups/einrichtung-fertig-v1`, Variante F):** `panel/celebrate.js`, nur CSS-Animationen (`@keyframes`, keine Web-Animations-API: der Nutzer sah Varianten mit `element.animate` in seiner Vorschau nicht laufen). Sie läuft einmal je Aufruf der Seite (`wizard._doneShown`, nie bei jedem Neuzeichnen), fängt nie einen Klick ab (`pointer-events: none`), endet von selbst und sofort beim Verlassen der Seite (`_stopCelebrate`), läuft auch bei "Bewegung reduzieren" (seit 1.106.0, Wunsch des Nutzers 2026-11-30, wie der Zauberstab) und fällt bei jedem Fehler darin auf das sofort sichtbare Schild zurück. **Oben bleibt immer ein kleines Schild mit Haken, nie ein Kreis; die Welle ist einfach (eine), die fallenden Striche behalten ihre Dicke.** Der Text "Die Anlage ist bereit" steht `HOLD` (0,7 s) lesbar da, bevor die Welle beginnt (Wunsch des Nutzers 2026-11-28). **Jeder Schritt beginnt oben** (`wizard._toTop`: Inhalt, Elternelemente und Seite, nach dem Zeichnen mehrfach; Suite `wzscroll-e2e.mjs`). Suite `celebrate-e2e.mjs`.
- **Knöpfe in einer Zeile (seit 1.95.0, Wunsch des Nutzers 2026-11-28):** mehrere Knöpfe in einer Zeile teilen sich auf dem Handy die Breite zu gleichen Teilen (`.ag-rtsum .ag-btnrow > .ag-btn`), überall gleich, nie eigene Breiten je Zeile (`docs/DESIGN.md`). **Knöpfe unter Vorfall und Alarm im Protokoll** (seit 1.156.2, Wunsch und Entscheid des Nutzers 2026-12-06): am Handy zwei gleich breite Spalten (`.ag-inc-foot` als Grid), "Löschen" immer rechts und nur eine Spalte breit; passt ein Text einzeilig nicht hinein, gibt es am Handy einen kurzen Text (`log.js _seenHtml`: "Ungelesen"/"Gelesen"), der lange bleibt als `aria-label` und Tooltip; nie zweizeilige Knöpfe, nie kleinere Schrift (Suite `wtchart-e2e.mjs`).
- **Knöpfe neben Filter-Pillen (seit 1.92.0, Wunsch des Nutzers 2026-11-26, Mockup `docs/mockups/voreinstellungen-knopf-v1`, Entscheid "mach A"):** ein
  Knopf, der neben Pillen (`.ag-chip`) steht, trägt `.ag-btn.ag-toolbtn`: Ecken 12 px wie das Suchfeld statt runder Enden, das Symbol in einer Kachel
  (`--ag-primary-soft`) wie in den Zeilen der Einstellungen; Höhe wie jeder Knopf, nicht breiter. Heute "Voreinstellungen" (Sensoren) und am Computer
  "Ansicht" (Übersicht; auf dem Handy bleibt er der runde Symbolknopf ohne Kachel). Andere `.ag-btn` bleiben rund. Ein neuer Knopf neben Pillen
  bekommt die Klasse und eine Prüfung in der Suite `toolbtn-e2e.mjs`.
- **Fenster mit Listen am Computer (seit 1.90.0, Wünsche des Nutzers 2026-11-25):** "Voreinstellungen je Sensorart" ist so breit wie der Inhalt des
  Panels dahinter (`sensors.js _fitPresets`, bündig, folgt der Fenstergrösse); "Sensoren hinzufügen" ist immer gleich hoch (`#ag-pick`: Höhe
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
- **Jedes Fenster trägt im Titel eine Symbolkachel (seit 1.98.0/1.99.0, Meldungen des Nutzers 2026-11-28/29):** `common.js iconTitle(symbol, Klasse, Text)` für gewöhnliche Fenster, `dangerTitle(symbol, Text)` für Zurücksetzen, Löschen und Entfernen (rote Kachel der Danger Zone, `h3.ag-ttl.ag-ttl-danger`), `host._confirm(Titel, Text, OK, danger, symbol)` für Rückfragen (orange Kachel, mit `danger` rot). Nie ein schlichtes `<h3>` in einem Fenster (`tests/test_panel_titles.py` prüft es am Quelltext; Ausnahmen stehen dort in `ALLOWED`); **"Backup" in einem Titel heisst "Alarmageddon-Backup"** (Kapitel, Fenster, Rückfragen, Titel von Meldungen; Fliesstext bleibt "Backup", seit 1.99.0, Wunsch des Nutzers 2026-11-29). Codes pro Person sind überall violett (`ag-tint-codes`, auch ohne Codes). **Zeile und Fenster zeigen dasselbe Symbol in derselben Farbe, die Kachel einer Kapitelzeile ist immer eingefärbt (nie grau, auch ohne Inhalt)**; Suite `dlgicons-e2e.mjs` vergleicht Zeile und Fenster, ein neues Fenster mit zugehöriger Zeile kommt dort dazu. Symbol und Farbe sind die der Zeile, die das Fenster öffnet. Suite `dlgchapters-e2e.mjs`.
- **Kapitel:** Einstellungen stehen in Kapiteln; jedes hat einen Titel mit
  einem Strich davor (`chapter()` in `panel/common.js`), darunter die Karte. Das Fenster "Ansicht" folgt dem seit 1.34.4 (Vorgabe
  des Nutzers 2026-11-14): Abschnitte als Kapitel statt kleiner grauer Grossbuchstaben (`.ag-label`). Andere Fenster mit `.ag-label`
  als Abschnittstitel sind noch nicht angeglichen.
  Reiter der Konfiguration gleiten beim Wechsel seitlich herein.
- **Drag and Drop** mit Pointer-Ereignissen am Fenster und Tastatur-Ersatz
  (siehe LEARNINGS); auf Touch zusätzlich Antippen statt Ziehen.

## Git und Releases

- Nur auf `main` pushen, keine weiteren Branches. Gilt auch, wenn die
  Session einen anderen Branch vorgibt. Liegt Arbeit auf einem anderen
  Branch, nach `main` bringen und den Branch löschen. Lehnt GitHub den Push
  auf `main` ab, über einen PR mergen und den Branch danach löschen. Remote-
  Branches löschen kann die Session nicht (403): dann den Nutzer bitten.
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
  - Vorabversion: **nein, jedes Release ist offiziell (Vorgabe des Nutzers, 2026-11-22, gilt bis auf Widerruf)**: kein
    "Pre-release"-Haken, nicht mehr nachfragen. Grund: Alarmageddon ist noch nicht im HACS-Marketplace und der Nutzer vermutlich der einzige
    Anwender. Früher galt "Vorabversion: ja" (Version 1.0.0 war die erste offizielle, Entscheid des Nutzers, 2026-11-10). Versionsnummern ohne
    a/b/rc-Suffix. Widerruft der Nutzer, gilt wieder: vor dem Release nachfragen, standardmässig ja.
  - Release Notes im Chat **nur auf Englisch** (Entscheid des Nutzers,
    2026-11-08; CHANGELOG und README bleiben zweisprachig), als
    Markdown-Codeblock, beginnend mit `## X.Y.Z (JJJJ-MM-TT)`. Grundlage:
    `python3 .github/scripts/changelog_section.py X.Y.Z` (Englisch) und
    `python3 .github/scripts/changelog_section.py X.Y.Z de` (Deutsch).
  - **Offizielles Release nach Vorabversionen:** Die Notes fassen alles seit
    dem letzten *offiziellen* Release zusammen, mit dem Satz "Includes the
    changes from X and Y" / "Enthält die Änderungen aus X und Y".
  - **Übersprungene Versionen:** Die Notes fassen alles seit dem letzten
    Release zusammen (Abschnitte zusammengeführt), mit demselben Satz.
- **Vorgabe des Nutzers (2026-11-08):** Immer wenn ein Release fertig ist und
  Claude auf den Nutzer wartet, gibt Claude die kompletten Release Notes
  (nur Englisch) seit dem letzten vom Nutzer veröffentlichten Tag
  aus, nicht nur die der letzten Version. Vorher auf GitHub prüfen, welches
  der letzte veröffentlichte Tag ist. Seit 2026-11-22 sind alle Releases
  offiziell ("Vorabversion: nein"); die Notes fassen alles seit dem letzten Tag zusammen, nicht nur die der letzten Version.
- Im CHANGELOG (beide Sprachen) bleiben übersprungene Versionen mit eigenem
  Abschnitt stehen, mit dem Vermerk "Not released" / "Nicht veröffentlicht"
  und ohne Link-Fussnote.
- Veröffentlichte Tags nie ändern: Ist ein Release falsch, neue Version.

## Bei jeder funktionalen Änderung

1. Version in `manifest.json` erhöhen (SemVer: Patch für Fehler, Minor für
   Funktionen oder Verhaltensänderungen).
2. `PANEL_VERSION` in `const.py` erhöhen, sobald sich Dateien unter
   `panel/` ändern (Cache-Buster). Eine neue Datei unter `panel/` in die Liste `MODULES` in `panel/panel.html` eintragen (seit 1.58.0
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

## Prüfungen vor jedem Commit

**Seit 2026-12-03 (Entscheid des Nutzers, "ja mach 1 & 3"; die volle Kette brauchte lokal über eine Stunde):** vor dem Commit laufen lokal nur die
schnellen Prüfungen (Pyflakes, Syntax der Panel-Dateien, JSON und Übersetzungen, kein "ß") und **gezielt** die Tests, Panel-Suiten und Zeilen der
Mutationsprobe, die zur Änderung gehören (dazu die Suiten, die dieselben Dateien berühren). Die volle Kette (beide Python-Umgebungen, alle
Panel-Suiten, ganze Mutationsprobe) läuft danach auf GitHub in parallelen Jobs (rund 10 bis 15 Minuten) und ist die verbindliche Prüfung: **ein Tag
wird erst nach grüner CI gesetzt**, Claude meldet das Ergebnis und bessert einen roten Lauf sofort nach. Die Mutationsprobe lokal nie abbrechen
(sie baut Schutzmassnahmen aus und wieder ein; im Hintergrund gestartet ignoriert sie Strg+C) und während sie läuft nichts committen. Die volle
Kette lokal nur noch, wenn der Nutzer es verlangt oder GitHub nicht erreichbar ist.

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
- `python scripts/mutation_check.py` (Mutationsprobe der Sicherheitstests, siehe "Sicherheitstests"); keine Argumente, jeder Aufruf startet die Probe. In der CI laufen seit 2026-12-03 die Mutationsprobe in vier und die Panel-Suiten in sechs parallelen Teilen, die Python-Tests mit `-n auto` (`MUTATION_SHARD`, `PANEL_SHARD`, `.github/workflows/tests.yml`)
- Panel-Tests mit HA-Nachbau und Playwright, je Sprache, Desktop und Handy
  (390 × 844), echte Klicks/Taps.

## Commit-Nachrichten

Kurze Betreffzeile mit Version ("0.2.0: …"), Liste der Änderungen, am Ende
die vom System vorgegebenen Co-Author-/Session-Zeilen.
