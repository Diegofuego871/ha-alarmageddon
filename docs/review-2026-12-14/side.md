# Review Bereich `side` (Stand main ea9bdb5)

Probetests: `/tmp/claude-0/s/987606189313/scratchpad/review/side/repo/tests/test_probe_side.py` (6 Tests). Alle 6 bestehen in **beiden** Umgebungen
(HA 2026.2.3 / Python 3.13 und HA 2026.10.4 / Python 3.14.11); "bestehen" heisst hier: das beschriebene Fehlverhalten tritt ein.

## 1. Gelesen

| Datei | Zeilen | vollständig |
| --- | --- | --- |
| monitor.py | 588 | ja |
| monitor_incidents.py | 339 | ja |
| routines.py | 458 | ja |
| notify.py | 1059 | ja |
| recipient_groups.py | 260 | ja |
| events.py | 155 | ja |
| recording.py | 600 | ja |
| last_change.py | 137 | ja |
| devices.py | 213 | ja |

Dazu gezielt: `__init__.py` 200-470 (`_isolated`, Start/Entladen), `controller.py` (arm/disarm/acknowledge, alle `_emit`), `schemas.py` (Monitor-/Routinen-Schemas, Schritttypen je Liste), `settings.py` 225-290, `const.py`, `selftest.py` 320-356, `workflow.py` (has_notify, notify-Schritt); HA-Quelltext: `mobile_app/webhook.py` (`webhook_fire_event`), `mobile_app/notify.py`, `notify/legacy.py`, `group/notify.py`, `core.async_create_task` (2026.2.3 und 2026.10.4), `helpers/device_registry.py` (2026.10.4). CLAUDE.md, BRIEF, REVIEW-2026-11-17, LEARNINGS (Abschnitt Alarmageddon und Backend).

## 2. Befunde

### SIDE-1 Push-Knopf "Quittieren" umgeht "Quittieren verlangt den Code" und hat kein `authenticationRequired`
- notify.py:914-915 (Knopf ohne `authenticationRequired`), notify.py:773-774 (`self._ctl.acknowledge(self._t("by_push"))` statt `async_acknowledge`), controller.py:1263-1276 (`acknowledge` prüft keinen Code; nur `async_acknowledge` 1254 prüft `code_ack_required`)
- Kategorie: Security · Priorität: P2 (Entscheid nötig) · Status: **bestätigt** (Code-Weg); Wirkung am iOS-Sperrbildschirm: **nicht beurteilbar** (kein Gerät)
- Befund: Mit `code_ack_required=True` und programmiertem Code quittiert der Push-Knopf ohne Code. Der Knopf ist standardmässig an; nur "Deaktivieren" trägt `authenticationRequired`.
- Nachweis (`test_probe_push_ack_ignores_code_ack_required`):
  ```python
  entry = await setup_alarm(hass, exit_delay_away=0, code_hash=code_hash, code_salt=salt, code_ack_required=True)
  ... # Alarm, Empfänger notify.mobile_app_handy (Benutzer Anna)
  hass.bus.async_fire("mobile_app_notification_action", {"action": f"ALARMAGEDDON_ACK_{entry.entry_id}"}, context=anna)
  assert state(hass) == AlarmControlPanelState.ARMED_AWAY   # besteht: ohne Code quittiert
  ```
- Einordnung: Der Hinweis `sysAckCodeHint` (CHANGELOG 1.87.0: "gilt für die Dashboard-Karten und die Aktion alarmageddon.acknowledge") nennt den Push-Weg nicht; entschieden ist er nirgends. Absender wird geprüft, die Anlage bleibt scharf, ein neuer Auslöser alarmiert wieder. Risiko: wer ein Empfänger-Handy in der Hand hat, stoppt Sirene und Aktionen.
- Empfehlung: (A) mit `code_ack_required` den Knopf mit `authenticationRequired: True` senden (iOS fragt Face ID/Gerätecode, Android unverändert) – klein; (B) Knopf weglassen, solange `code_ack_required` an ist; (C) nur dokumentieren. Gleiches gilt für "Alarmton stumm" (Standard aus). Empfehlung A.
- Verhalten/Optik: ja. **Sofort umsetzbar: nein** (Entscheid).

### SIDE-2 Beschädigte Regel der Überwachung bricht den Start aller Regeln ab
- monitor.py:249-263 (nur `_start_rule` im `try`; Zeile 255 `x["kind"]` und die Schlussschleife mit `_evaluate` nicht), monitor.py:338-341 (`_on_alarm_change` ohne `try` je Regel), Regel ohne `tree` wird nie als beschädigt erkannt (`_leaves` fängt `KeyError`, `_result` liest `rule["tree"]`)
- Kategorie: Zuverlässigkeit · P2 · Status: **bestätigt**
- Befund: Eine als beschädigt erkannte Regel steht in `damaged`, wird aber in der Schlussschleife trotzdem bewertet; `KeyError` beendet `async_start`. Alle späteren Regeln werden beim Start nie bewertet, ihre Erinnerungen nie geplant; eine Regel, deren Bedingung schon gilt, löst erst beim nächsten Zustandswechsel aus. `_isolated(..., "monitor", hass)` (`__init__.py:346`, 211-217) loggt und vermerkt dann `start_failed` im Selbsttest (Code-Nachweis, nicht in der Probe abgefragt).
- Nachweis (`test_probe_damaged_monitor_rule_breaks_start`): Regel "Kaputt" `{"kind": "value", "op": "above", "limit": 1}` ohne `entity_id` vor Regel "Gut" (Temperatur 9 > 8, Halt 0):
  ```
  ERROR custom_components.alarmageddon: Haus: starting the monitoring failed; the alarm system runs without it
    monitor.py line 263 self._evaluate(rule) -> line 176 state = hass.states.get(leaf["entity_id"])  KeyError: 'entity_id'
  damaged: ['m0'] started: True active: {} reminders: []      # "Gut" nie ausgelöst
  ```
- Auslöser: nur Optionen am Schema vorbei (beschädigte Ablage, alte Formate); kein Test für beschädigte Regeln der Überwachung vorhanden (nur für Routinen, `test_selftest.py:241`).
- Empfehlung (Patch monitor.py, Schlussschleife):
  alt:
  ```python
          for rule in rules:
              if rule["id"] in self._active:
                  self._schedule_reminder(rule)
              self._evaluate(rule)
  ```
  neu:
  ```python
          for rule in rules:
              if str(rule.get("id", "")) in self.damaged:
                  continue
              try:
                  if rule["id"] in self._active:
                      self._schedule_reminder(rule)
                  self._evaluate(rule)
              except (KeyError, ValueError, TypeError):
                  _LOGGER.warning("%s: monitoring rule '%s' is damaged and does not run", self.entry.title, rule.get("name"))
                  self.damaged.append(str(rule.get("id", "")))
  ```
  dazu Zeile 255 `x.get("kind") == "armed"` und in `_on_alarm_change` je Regel `try`. Test: Probe oben mit `assert "m1" in engine._active and engine.damaged == ["m0"]`, Zeile in `scripts/mutation_check.py`.
- Verhalten: für gültige Daten keins; bei beschädigten Daten laufen die übrigen Regeln korrekt an. **Sofort umsetzbar: nein** nach Kriterium (a) streng gelesen (Verhalten im Fehlerfall ändert sich); kleiner, eindeutiger Robustheits-Fix, Empfehlung: mit dem nächsten Update umsetzen.

### SIDE-3 Neuladen kurz nach "wieder in Ordnung" meldet die Rückkehr ein zweites Mal
- monitor.py:214 und 234-238 (Ablage wird nur gelesen, wenn `self._active` leer ist), 309-310 (`async_delay_save` 1 s), 297-307 (`async_stop` schreibt nicht)
- Kategorie: Zuverlässigkeit · P3 · Status: **bestätigt**
- Befund: Endet eine Regel, ist `_active` im Speicher leer, die Ablage nennt sie noch bis 1 s als laufend. Lädt die Anlage in dieser Sekunde neu (jedes Speichern im Panel, Voreinstellungen), unterscheidet `async_start` "leer im Speicher" nicht von "Neustart", liest die alte Ablage und meldet erneut "wieder in Ordnung" (Push und Protokolleintrag `monitor_ok`).
- Nachweis (`test_probe_reload_right_after_recovery_reports_ok_twice`):
  ```python
  await set_temp(hass, "12"); await tick(hass, freezer, 5)   # laufend, Ablage geschrieben
  await set_temp(hass, "5")                                    # wieder in Ordnung
  await hass.config_entries.async_reload(entry.entry_id)       # innert 1 s
  # PUSHES: ['⚠️ Kühlschrank', '✅ Kühlschrank', '✅ Kühlschrank']
  ```
- Empfehlung: Vermerk je Anlage in `hass.data`, dass die Ablage gelesen wurde, und erst **nach** gelungenem Lesen setzen (scheitert der erste Start vor dem Lesen, muss ein späteres Neuladen die Ablage noch lesen); nur ohne Vermerk die Ablage lesen. `async_remove_monitor_store` entfernt den Vermerk mit. Alternative: beim Entladen sofort schreiben (async, Entladen müsste es abwarten). Aufwand klein.
- Verhalten: nur im Wettlauf. **Sofort umsetzbar: nein** (Verhaltensänderung im Fehlerfall, Entscheid über Variante).

### SIDE-4 Eigene Empfänger der Art "Alarm" (`types.triggered.targets`): Standardmeldung geht an sie, ihre Knöpfe wirken nie
- notify.py:731-742 (`_alarm_recipients` beginnt mit `cfg["alarm_targets"]`), notify.py:920 und 1041-1046 (`send_alarm` → `_targets("triggered")` nimmt `types.triggered.targets`)
- Kategorie: Zuverlässigkeit/Altlast · P3 · Status: **bestätigt**
- Befund: `settings.valid_notify` und WS `save_notify` nehmen `types.triggered.targets` an (`test_notify_types.py:333` setzt es); das Panel bietet die Art "Alarm" nicht (seit vor 1.5.0). Ist das Feld gesetzt (WS direkt, Backup), gehen Standard-Alarmmeldung und "Alarm beendet" dorthin, die Absenderprüfung kennt diese Empfänger aber nicht.
- Nachweis (`test_probe_legacy_triggered_targets_buttons_ignored`):
  ```
  STATE AFTER ACK: triggered
  LOG: ["Haus: push action 'acknowledge' ignored, the sender is not a configured alarm recipient"]
  ```
  Sicherheit nicht betroffen (geht zu, nicht auf).
- Empfehlung: (A) `_alarm_recipients` beginnt mit `self._targets("triggered")` (konsistent; für Daten aus dem Panel identisch); (B) Feld beim Einlesen verwerfen (Datenänderung). Empfehlung A.
- **Sofort umsetzbar: nein** (Knöpfe wirken danach für diese versteckte Einstellung).

### SIDE-5 "Beschädigte" Routinen und Regeln laufen teilweise doch
- routines.py:300-311 (`_start_device` meldet den Zustandszuhörer an, bevor die Zeitränder angemeldet werden), monitor.py:288-295 (gleich gebaut)
- Kategorie: Zuverlässigkeit · P3 · Status: **bestätigt** (Routine), Monitor gleich gebaut (Code)
- Befund: Ein Zeitfenster "25:00" rechnet `_clock` noch, `async_track_time_change(hour=25)` wirft; die Routine steht in `damaged` (Selbsttest: "beschädigt, läuft nicht"), der schon angemeldete Gerätezuhörer schaltet aber weiter. Nur mit Daten am Schema (`CLOCK`) vorbei.
- Nachweis (`test_probe_damaged_routine_still_runs_on_state`): Routine `away`, Baum "Schloss verriegelt ODER 25:00-26:00":
  ```
  damaged: ['r1']
  STATE: armed_away        # nach hass.states.async_set(LOCK, "locked")
  ```
- Empfehlung: Abmeldefunktionen je Regel lokal sammeln und erst nach Erfolg übernehmen, bei Fehler wieder abmelden. **Sofort umsetzbar: nein** (routines.py nach Brief nie sofort; Verhaltensänderung bei beschädigten Daten).

### SIDE-6 Toter Code, Doppeltes, feste Zahlen
- Kategorie: Altlast/Wartbarkeit · P3 · Status: **bestätigt** (grep über Paket, Panel, Tests, Skripte)
- a) `MonitorEngine._started` (monitor.py:219, 257, 307) wird nur geschrieben; gelesen nur in `tests/test_monitor_incidents.py:318` (`... and monitor._started`).
  Patch: monitor.py Zeilen `        self._started = False` (219 und 307) und `        self._started = True` (257) löschen; Test 318 alt `assert "m1" in monitor._active and monitor._started` → neu `assert "m1" in monitor._active`. Verhaltensneutral. **Sofort umsetzbar: ja.**
- b) Text `by_schedule` (notify.py:131 `"by_schedule": "Schedule",` und 271 `"by_schedule": "Zeitplan",`): kein Leser seit dem Wegfall der Zeitpläne (1.44.0); kein dynamischer Schlüssel `by_…` im Code; alte Protokolleinträge speichern den übersetzten Text. Patch: beide Zeilen löschen. Test: `tests/test_translations.py`/`test_notify_types.py` laufen lassen (gleiche Schlüssel EN/DE bleibt erfüllt). **Sofort umsetzbar: ja.**
- c) Doppelte Logik: HA-Notify-Gruppen lesen in `notify.recipient_users` (405-411: alle Plattformen, `action` oder `service`, fester Schlüssel `"notify_services"`) und `recipient_groups.ha_groups` (nur "group", nur `action`, `legacy.NOTIFY_SERVICES`); dazu `notify._with_groups` neben `workflow.flat_steps`. Zusammenführen. Nein (kein Muss).
- d) Feste Zahl 15 s in `notify._async_call` (549) statt Konstante in `const.py`; `recording.py:43` importiert die private Funktion `last_change._item`. Kosmetik.

### SIDE-7 Absenderprüfung der Alarm-Knöpfe ist breiter als die Empfänger der Meldung
- notify.py:731-742
- Kategorie: Security · P3 · Status: **bestätigt** (Mechanismus); ob gewollt: Entscheid
- Befund: Erlaubt sind Alarm-Empfänger plus Empfänger aller Push-Schritte **aller** Auslöser plus die eigenen Empfänger von "Alarm endet" aller Auslöser, auch wenn diese Meldung ausgeschaltet ist (`end.get("notify")` ohne `enabled`). Die Aktionskennung enthält nur die `entry_id`, keine Kennung des Alarms.
- Nachweis (`test_probe_end_only_recipient_can_acknowledge`): Benutzer "Gast" (notify.mobile_app_tablet) steht nur in `workflow_end.away.notify` mit `enabled: False`; Alarm in "home":
  ```
  STATE: armed_home    # ACK von "Gast" wirkte
  ```
  Mit eingeschaltetem "Deaktivieren"-Knopf gilt dasselbe fürs Deaktivieren.
- Empfehlung: auf die Empfänger der Meldungen des laufenden Plans einschränken (`_alarm_steps()` bzw. Standardmeldung `_targets("triggered")`, "Alarm endet" nur mit `enabled`). Docstring sagt "konfigurierte Alarm-Empfänger", Handbuch ebenso – darum Entscheid des Nutzers. **Sofort umsetzbar: nein.**

## 3. Geprüft und in Ordnung
- Arm-Knöpfe: Schalter, nur deaktiviert, `ARM_BUTTONS_VALID`, nur Empfänger von `arm_failed` (gleiche Auflösung wie beim Senden, Modus `None`), Modus aus dem gemerkten Versuch, Verbrauch beim Scharfwerden, Fehler abgefangen.
- Deaktivieren per Push standardmässig aus (`disarm_action: False` in den Standardwerten), mit `authenticationRequired`, nur im Alarm, ohne beglaubigten Benutzer nichts; mehrdeutige Dienstnamen gelten für niemanden. HA: `webhook_fire_event` setzt `registration_context`.
- Notify-Schritte gibt es nur in den Alarmlisten (`AFTER/ARMED/ENTRY/DISARMED_STEP_TYPES` ohne notify).
- Empfängergruppen: je Mitglied `GROUP_SEND_TIMEOUT`, Log nur Fehlertyp, Schleifenschutz per ContextVar, keine eigene Gruppe als Mitglied, `has_service` vor dem Anmelden, Abmelden nur eigener Dienste.
- Routinen: echter Wechsel, kein Nachholen nach Start (`_last`), Sperre ohne `await` zwischen Prüfen und Setzen, Zeitumstellung (`_ran`, `_on_tick` nur bei Sprung vorwärts), Ereignisse nur frisch, Alarmageddon-Entitäten abgelehnt, Scharfschalten nie in pending/triggered (Schema und Laufzeit), `check_routines` nutzt `known` korrekt (Review 4.9 erledigt).
- Überwachung: Sensor ohne Wert zählt nie, Ausnahme 1.159.0 nur oberste Ebene "oder", alle Zeitziele `@callback`, `_bounded` mit `SERVICE_TIMEOUT`, Fehler eines Schritts hält die übrigen nicht auf, Zuhörer nur auf eigene Entitäten.
- Vorfälle: Aufrufe im `try`, ein Schreibtermin, `async_flush` beim Entladen, Validierung je Feld.
- Aufzeichnung: Zusatz im `try`, ein Termin (2 s, nie verschoben), Serialisierung im Executor, Reihenfolge durch Lock – hält, weil `hass.async_create_task` in 2026.2.3 (core.py:759) und 2026.10.4 (core.py:792) `eager_start=True` hat; Vorlauf als Hintergrundaufgabe mit Zeitgrenze, Grenzen je Alarm, Schreiben beim Beenden.
- Ereignisprotokoll: Schreiben beim Entladen, Backup-Validierung (`plain`), keine Codes in `emit`-Daten (alle `_emit` in controller.py geprüft).
- Texte: keine URL, kein Code, keine Ausnahme-Texte in Meldungen; HealthCheck nur Name und Rechner.
- devices.py gegen 2026.10.4: `config_entries` meldet bei Composite-Geräten nicht (Zeile 435), `async_get_device_by_identifier(identifier, config_entry_id)` passt; `display_name`/`sensor_info` lesen `name`, `name_by_user`, `area_id`: Felder von `BaseDeviceEntry` (406-415), nicht im Kompatibilitäts-`__getattr__` von `ChildDeviceEntry` (meldet nur Hardware-Felder wie `manufacturer`, `model`), also keine Meldung. Rückfälle (`async_get_device`, `async_generate_entity_id`) gelten für die Mindestversion 2024.12.0 aus `hacs.json`.
- Keine Zuhörer auf `state_changed` ohne Filter in diesen Dateien.

## 4. Nicht geprüft / nicht beurteilbar
- Prüfbereich 7 (Tests und Zeilen der Mutationsprobe dieses Bereichs) nicht systematisch durchgesehen; nur die Lücke bei beschädigten Regeln der Überwachung gefunden.
- Zeitfenster der Überwachung über die Zeitumstellung: `monitor.py` hat nur `_on_edge` (kein Minutentakt wie die Routinen); ein Rand in der übersprungenen Stunde feuert vermutlich nie – nicht getestet (Verdacht, P3).
- `Service.job.target` (recipient_groups `_owner`) nur als Attribut im HA-Quelltext gesehen (core.py:2582), nicht mit Test geprüft.
- Von den Textschlüsseln mit nur zwei Treffern ist nur `by_schedule` verfolgt; die übrigen werden dynamisch gebildet (`type_`, `mode_`, `st_`, `hc_` …) und wurden nicht einzeln gegen ihre Bildung geprüft.
- Verhalten auf echten Handys (iOS-Sperrbildschirm, verspätet zugestellte Aktionen).

## 5. Messungen
- Serialisierung von 5000 Protokolleinträgen (EventLog serialisiert im Event-Loop): `json_bytes` rund 1 ms je Schreibvorgang – unkritisch.
- `EventLog.async_import` (Doppelte über `json.dumps`): 5000 + 5000 Einträge rund 35 ms im Event-Loop, einmal beim Wiederherstellen – unkritisch.
