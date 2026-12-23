# Regeln: Sicherheit

Ausgelagert aus `CLAUDE.md` (Review 2026-12-14, DOCS-1), Wortlaut unverändert. Vor Arbeit an diesem Thema ganz lesen; die Vorgaben im Kern
(`CLAUDE.md`) gelten daneben. `tests/test_rules_complete.py` prüft, dass keine Regel aus `CLAUDE.md` verloren geht.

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
- Deaktivieren per Push-Aktion ist standardmässig aus.
- Scharfschalten per Push-Knopf (seit 1.18.0, Meldung "Scharfschalten nicht möglich": "Erneut versuchen", "Trotzdem scharf
  schalten") ist standardmässig an (Entscheid des Nutzers, 2026-11-12). Die Knöpfe wirken nur bei deaktivierter Anlage, eine
  Stunde lang (`ARM_BUTTONS_VALID`), nur vom Handy eines Empfängers dieser Meldung, für den Modus des gescheiterten Versuchs
  (nie aus dem Ereignis des Handys) und ohne Code. Jede dieser Bedingungen hat einen Test in `tests/test_arm_buttons.py`
  und eine Zeile in `scripts/mutation_check.py`.
- Neustart in einer Verzögerung mit unlesbarem Modus (seit 2.18.0, Review CORE-2, CORE-4): eine Eingangsverzögerung endet im Alarm (Modus aus den Abläufen des Alarms, sonst aus der einzigen Zone mit dem auslösenden Sensor, sonst der erste eingeschaltete), eine Ausgangsverzögerung läuft nur mit genau einem eingeschalteten Modus weiter, sonst deaktiviert; ein wiederhergestellter Alarm dauert immer bis zum Deaktivieren oder Quittieren (keine Frist). Tests `tests/test_review_1_58.py`.
- Anlage beim Neuladen (seit 2.18.0, Meldung des Nutzers 2026-12-15): fehlt die gewählte Anlage oder die des Einrichtungsassistenten kurz in `data` (Neuladen nach dem Speichern), bleibt sie bis `REKEEP_TRIES` Abrufe gewählt (`alarmageddon-panel.js _fetch`), nie nach "Anlage löschen". Suite `wzcode-e2e.mjs`.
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
  `_await_free` und stellt über `_restore(run, owner)` zurück. **Seit 2.39.1 (Review 2026-12-23, LOG-72 und LOG-80)** gilt das auch für einen endenden
  Ton neben dem Alarm (`_stop_side_run`: `yield`, in `_stopping`, auch beim letzten Stopp): der Stand vor dem Ton liegt schon vor dem Stoppen im Lauf (`_offer`, sonst
  machte Sonos einen Schnappschuss mitten im Ton), der Lauf wartet auch auf einen Ton mit "Bis der Ton endet" (`wait`, `_unwinding`), und ein Sonos ohne Schnappschuss
  bekommt danach seine Lautstärke gesetzt (nie, solange ein Alarm auf ihm spielt). Tests `tests/test_review_2_39.py`, immer mit abgewartetem und mit
  nebenher laufendem Ton. **Sensorgedächtnis (H1, M1):** zu → ausgefallen (während überwacht) → offen zählt nach
  `RETURN_CONFIRM` als Öffnen; Wechsel während des Neuladens reicht `_replay_handover` nach (gemerkt in `_take_handover`); nie ein Alarm aus "nicht verfügbar → offen" ohne vorheriges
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
  Ausgangsverzögerung verlangt den Code (`code_mode_change`), ausser `skip_code`; seit 1.88.0 je Anlage abschaltbar (`code_mode_required`, Standard an, nur `False` schaltet ab, Tests `tests/test_mode_code.py`). **Eigene Töne nur mit Anmeldung** (seit 2.16.0; ersetzt den Entscheid M7 "Nie umsetzen" vom 2026-11-24, aufgehoben vom Nutzer 2026-12-14 auf die Prüfung der Einreichung bei HACS hin): siehe Regel "Eigene Töne".
- Nachalarm pro Modus (seit 1.89.0, Wunsch des Nutzers 2026-11-25): Schalter `realarm_per_mode` wie bei den Zeiten (Standard aus, nur `True` schaltet
  ein); an, gilt `realarm_scopes[auslöser]` des laufenden Alarms (`const.realarm_for`, Auslöser = `plan[0]`, "Immer aktiv" = `always`), fehlt er, der
  gemeinsame Wert. Beschädigte Werte bleiben im Bereich 1 bis 10, der Alarm läuft immer weiter. Panel, Backup und `save_system` prüfen streng
  (`schemas.REALARM_SCOPES`). Ein neuer Auslöser ergänzt `WORKFLOW_TRIGGERS`, `RA_SCOPES` (Panel) und die Tests `tests/test_realarm_per_mode.py`.
- **Übergabe an den Alarm ohne Lücke (seit 2.40.0, Review 2026-12-23, LOG-74 bis LOG-77, LOG-79, LOG-81; ersetzt `_offer`):** Ein Lauf gilt bis zu seinem letzten Aufruf als endend
  (`_stopping` bis `_ended`), auch während seine Gegendienste laufen. Das Ende eines Tons ist eine eigene Aufgabe, die nie mitten drin abbricht (`_end_tone`, `_put_down`); wer
  einen Lauf beendet oder die Anlage entlädt, wartet mit Grenze darauf (`_await_ends`). Vor **jedem** Aufruf an ein Gerät fragt `_restore_one`, ob es inzwischen dem Alarm gehört.
  Was ein Alarm sich als "Stand von vorher" merkt, ist der Stand vor dem Ton (`_tone_state`) und nach allen vorgemerkten Gegendiensten (`_settled`, `_undo_state`), nie ein halb
  zurückgestellter. Löst ein Alarm ohne eigene Aktionen einen Test oder Lauf ab, endet dieser wie jeder andere (`_retire`). Ein neuer Aufruf an ein Gerät am Ende eines Laufs meldet sich mit
  `_mark_busy`/`_mark_idle`. Tests `tests/test_review_2_40.py` (Alarm in jeder Phase eines langsamen Lautsprechers), Zeilen "Review LOG-74" bis "LOG-81" in `scripts/mutation_check.py`.
- **Neustart mitten im Alarm (seit 2.40.0, LOG-01, LOG-03, LOG-15):** Fehlt beim Start von Home Assistant ein Gerät oder Dienst noch, laufen die übrigen Schritte sofort, der fehlende wird je Gerät
  vorgemerkt und nachgeholt, sobald es da ist (`workflow._absent`, `_miss`, `_catch_up_device`; gespeichert in `run["missed"]`), höchstens bis `STARTUP_GRACE` nach dem Start (`startup.py`) und nur, solange derselbe
  Alarm läuft; ein späterer Schritt für dasselbe Gerät ersetzt ihn. Im laufenden Betrieb gilt das nie. Ebenso die Alarmmeldung an ein Handy, dessen Dienst noch fehlt
  (`notify._send_later`, auch Mitglieder einer Empfängergruppe), und ein fälliger Gegendienst (`_undo_ready`). Ein durchgelaufener Ablauf trägt `done` (`_on_flow_done`): nach Neuladen oder Neustart läuft
  sein letzter Schritt nicht noch einmal (`_resume_at`); ohne Vermerk (Absturz mitten darin) schon, im Zweifel alarmieren. Tests `tests/test_restart_alarm.py`.
- **Ausfall während des Alarms (seit 2.40.0, LOG-07):** fällt ein Sensor der Zone während des Alarms aus, meldet ihn die Anlage nach dem Quittieren wie nach der Ausgangsverzögerung (`_arming_gone`,
  `_offline_after_arming`; mit "Ausfall gilt als Alarm" löst er einmal erneut aus), und offen zurück ist er ein Öffnen. Während des Alarms selbst keine Meldung.
- Ausfall in der Ausgangsverzögerung (seit 1.89.0): ein Sensor der Zone, der in der Ausgangsverzögerung ausfällt und beim Scharfwerden nicht zurück
  ist, wird gemeldet wie ein Ausfall im scharfen Zustand (mit "Ausfall gilt als Alarm" der Alarm); zu → ausgefallen → offen nach dem Scharfwerden ist
  ein Öffnen. Nie still scharf werden. Tests `tests/test_exit_delay_offline.py`, Zeilen "Ausgangsverzögerung" in `scripts/mutation_check.py`.
- "Wieder erreichbar" im Protokoll (seit 2.17.0, Wunsch des Nutzers 2026-12-14): kommt ein Sensor zurück, dessen Ausfall als `sensor_offline` gemeldet wurde, schreibt der Automat
  `sensor_back` mit `seconds` (ab Beginn des Ausfalls, in der Ausgangsverzögerung ab `last_changed`) und `to` (`controller._note_offline`, `_note_back`, `_offline_since`, auch nach dem
  Deaktivieren, über Neuladen in der Übergabe, nicht über einen Neustart). **Nur Anzeige:** nie eine Meldung, ein Alarm oder ein Eintrag in der Aufzeichnung; Merken im `try`.
  Panel: Text `evBack`, Pille "Störungen" (`log.js FAULTS`). Tests `tests/test_sensor_back.py`, Zeilen "Wieder erreichbar 2.17.0" in `scripts/mutation_check.py`, Suite `log-e2e.mjs` (Nachbau `&outage=1`).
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
  ein Test scheitert; "ÜBERSEHEN", "FEHLT", "MEHRDEUTIG", "KEIN TEST" (pytest endet mit 4 oder 5: `-k` wählt nichts mehr) und "UNGÜLTIG"
  (der Ersatz ist kein gültiger Python-Code, etwa ein leerer Block: dann scheitert jeder Test ohne Bezug zur Massnahme) sind Fehler, auch in
  der CI. Seit 2026-12-14 zählt nur ein scheiternder Test (1) oder ein Abbruch (2) als erkannt; bis dahin galt jeder Fehler von pytest als
  erkannt, und fünf Zeilen prüften so nichts. Ein Ersatz, der einen Block leert, schreibt `pass`.
- Neue Zustände, Modi oder Empfängertypen ergänzen die parametrisierten Tests (Zustandsmatrix, Wiederherstellung,
  `recipient_users`), nicht nur einen Einzelfall.
- Geheimnisse (Code, Hash, Salz) dürfen in keiner Antwort, Ablage oder Logzeile der Integration stehen:
  `test_codes_and_hashes_never_leave_the_server` um jede neue Antwort und Ablage erweitern.
- Fehlertests zuerst rot sehen (LEARNINGS); Panel-Änderungen bekommen eine Prüfung in einer Suite unter `tests/panel`
  (`review-e2e.mjs` für Logik, die Server und Panel gleich rechnen müssen).
- **Gescheitertes Scharfschalten (seit 2.40.0):** läuft immer über `controller._arm_failed`: Meldung und Protokoll je Modus, offenen und nicht erreichbaren Sensoren höchstens einmal in `ARM_FAILED_THROTTLE` Sekunden, eine noch
  nicht gemeldete Zusammenstellung sofort; der Aufrufer bekommt den Fehler jedes Mal. Trotz Drossel gemeldet werden ein Tipp auf einen Knopf der Meldung (`by_button`, sonst hielte man die Anlage für
  scharf) und der erste Fehlschlag nach einem Scharfschalten (die alten Knöpfe sind verbraucht), zusammen höchstens `ARM_FAILED_EXTRA` in `ARM_FAILED_EXTRA_WINDOW` Sekunden: auch ein Empfänger ist meist ein normaler Benutzer.
  Die Knöpfe gelten ab dem letzten Versuch, schalten aber nie einen anderen Modus scharf als den der neuesten Meldung.
  Was ein normaler Benutzer beliebig oft auslösen kann, sendet und protokolliert nie ungedrosselt. Tests `tests/test_arm_failed_throttle.py`, eigene Zeilen in `scripts/mutation_check.py`.
