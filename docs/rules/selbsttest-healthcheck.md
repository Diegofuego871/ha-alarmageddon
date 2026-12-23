# Regeln: Selbsttest und HealthCheck

Ausgelagert aus `CLAUDE.md` (Review 2026-12-14, DOCS-1), Wortlaut unverändert. Vor Arbeit an diesem Thema ganz lesen; die Vorgaben im Kern
(`CLAUDE.md`) gelten daneben. `tests/test_rules_complete.py` prüft, dass keine Regel aus `CLAUDE.md` verloren geht.

## Aus "Sicherheitsregeln (Alarmageddon)"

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
  steht im Panel (im Formular ganz; die Liste zeigt seit 1.160.0 statt ihrer den letzten erfolgreichen Aufruf, `HealthCheck.last_ok`, in der Ablage und in `listing`, Tests `test_healthcheck.py -k last_successful`) und ganz im Backup; im Log, in Meldungen und in Befunden steht nur der Rechnername (`host_of`), auch die Meldung einer Ausnahme der
  Verbindung kommt nie ins Log (sie enthält oft die URL). Ein Lebenszeichen ist eine Hintergrundaufgabe mit `HEALTHCHECK_TIMEOUT`, hält nie etwas
  auf; ein Wechsel des Selbsttests geht höchstens alle `HEALTHCHECK_MIN_GAP` Sekunden hinaus. Tests in `tests/test_healthcheck.py`, Zeilen
  "HealthCheck" in `scripts/mutation_check.py`, Suite `healthcheck-e2e.mjs`. Nie die echte Ping-URL eines Nutzers (Bildschirmfoto) in Code, Tests
  oder Bildern verwenden; der Nachbau hat erfundene Adressen (`?hc=sample`). Die Liste der Dienste sortiert seit 1.160.0 auch auf dem Handy über die klebenden Spaltenköpfe (Dienst und Status; 1.74.7 bis 1.159.x stand dort "Sortieren nach" mit Auswahl und Richtung; Suite `hcsort-e2e.mjs`); der Protokoll-Knopf trägt das Symbol `chartBox`. Link zum Dashboard (seit 1.76.0, Wunsch des Nutzers 2026-11-22): freiwillig je Dienst (`page_url`, fehlt im Eintrag, wenn leer), **nur http oder https** (`valid_healthcheck_url`, Schema, Panel `validUrl`: er wird im Panel zum Link und nie `javascript:`), im Formular ganz unten (Kapitel "Dashboard"), bei erkannten Diensten vorgeschlagen (`KNOWN.page`, `suggestPage`; der Nutzer hat das letzte Wort, `pageTouched`); nur mit Link eine Zeile "Dashboard" in den Angaben des Dienstes (Link `target=_blank rel=noopener noreferrer`, Kopierknopf), im Backup. Tests `test_healthcheck.py -k page_url`, Suite `hcpage-e2e.mjs`, Zeilen "HealthCheck: Link zur Seite" in `scripts/mutation_check.py`. Selbsttest und HealthCheck sind seit 1.76.0 zwei Kapitel mit je eigener Kachel (`.ag-selftestcard`, `.ag-health`). Das Fenster der Dienste erklärt sie unter der Liste zum Aufklappen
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
- **Gemeinsame Dienste (seit 2.40.0, Review LOG-73):** Dienste, die es einmal für alle Anlagen gibt, enden nur in `_async_stop_shared` und nur, wenn keine andere Anlage geladen ist oder lädt (`_other_active`); ein neuer gemeinsamer Dienst
  kommt dort und in `tests/test_shared_services.py` (`SHARED`) dazu.
- **Anlage im Übergang (seit 2.40.0, Review LOG-21):** eine Anlage, die gerade neu lädt (`in_transition`), gilt nie als geprüft: ihre Befunde bleiben, bis sie geladen, gescheitert oder deaktiviert ist. Eine Prüfung aus dem Panel wartet mit
  `async_settled` auf das Ende des Neuladens. Tests `tests/test_selftest_reload.py`.
