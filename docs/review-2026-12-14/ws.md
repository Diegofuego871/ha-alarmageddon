# Review Bereich `ws` (Stand main ea9bdb5, Version 2.17.2)

Probetests: `/tmp/claude-0/s/987606189313/scratchpad/review/ws/repo/tests/test_probe_ws.py` (nur in der Kopie). Messskript:
`/tmp/claude-0/s/987606189313/scratchpad/review/ws/measure_validate.py`. Umgebungen: HA 2026.2.3 / Py 3.13 (`venv`), die Rennen und die
Messung von `data` zusätzlich gegen HA 2026.10.4 (`venv314`).

## 1. Gelesen

| Datei | Zeilen | vollständig |
| --- | --- | --- |
| custom_components/alarmageddon/websocket_api.py | 2737 | ja |
| schemas.py | 658 | ja |
| code.py | 44 | ja |
| systems.py | 36 | ja |
| diagnostics.py | 57 | ja |
| config_flow.py | 177 | ja |
| panel.py | 171 | ja |
| entity.py | 33 | ja |
| sensor.py | 152 | ja |
| binary_sensor.py | 160 | ja |
| tests/test_security.py | 987 | ja |

Nur teilweise gelesen, um Aufrufwege zu prüfen: backup.py (validate, _resolve, _check_active_modes, async_restore,
async_create_backup, async_get_backup), settings.py (async_get_settings, async_set_wizard, Setter), controller.py (Code-Prüfung,
ready/blocking), recipient_groups.py, custom_sounds.py (Ansichten, rename/delete), plans.py (_decode_images, async_reset),
__init__.py (async_setup_entry, Entfernen), events.py (valid_backup_events), strings.json, icons.json, quality_scale.yaml.
Dazu CLAUDE.md, docs/REVIEW-2026-11-17.md, Überblick über docs/LEARNINGS.md.

## 2. Befunde

### WS-1 Backup-Wiederherstellung kann den scharfen Modus abschalten (Anlage still deaktiviert)
- Ort: backup.py:284-345 (`async_restore`), erreicht über websocket_api.py:2445 `_restore_flow` (Befehle `import`, `restore_backup`).
  **Bereichsübergreifend** (Fix in backup.py).
- Kategorie: Zuverlässigkeit / Security. Priorität: **P1**. Status: **bestätigt** (durch eingeschobenes Scharfschalten).
- Befund: `_check_active_modes(targets)` läuft einmal am Anfang. Danach folgen viele `await` (eigene Töne importieren mit
  Wandlung, `async_set_notify`, Gruppen, Verlauf im Executor `backup_history.async_restore`, `async_create_system` für neue
  Anlagen, `_restore_plan`), erst dann `async_update_entry(entry, options=…)` ohne erneute Prüfung. Wird eine Zielanlage in
  diesem Fenster scharf (HomeKit, Karte, Routine), schaltet das Backup ihren Modus ab; nach dem Neuladen ist sie deaktiviert.
  Genau das sollte Review 1.58 Nr. 5 verhindern.
- Nachweis: `test_probe_restore_while_armed_in_between` (Scharfschalten "Nacht" in `Settings.async_set_notify` eingeschoben):
  `ARMED IN BETWEEN armed_night` → `IMPORT RESULT True` → `AFTER disarmed night_enabled False modes ('home','away') mode None`
  (beide HA-Versionen). Die Grösse des Fensters ist nicht gemessen; mit Tönen, Verlauf oder neuen Anlagen dauert es Sekunden.
- Empfehlung: Prüfung unmittelbar vor jedem `async_update_entry` der Schleife wiederholen (kein `await` dazwischen).
  Variante A (empfohlen): der aktive Modus bleibt eingeschaltet (`options[MODE_ENABLED_KEY[mode]] = True`), Hinweis im Ergebnis.
  Variante B: diese Anlage überspringen und `mode_active` melden (der Rest ist dann schon wiederhergestellt). Aufwand klein.
- Verhalten/Optik: nur im Rennfall. Sofort umsetzbar: **nein** (Wahl A/B ist ein Entscheid).

### WS-2 Ein beschädigtes Backup löscht Empfänger, Gruppen und HealthCheck-Dienste statt abgelehnt zu werden
- Ort: backup.py:163-175 (`valid_notify`, `valid_recipient_groups`, `valid_healthchecks` lenient), 291-310 (`async_restore` schreibt
  sie). Erreicht über `import`/`restore_backup`. **Bereichsübergreifend** (backup.py/settings.py).
- Kategorie: Zuverlässigkeit. Priorität: **P1** (Alarm-Push verstummt). Status: **bestätigt**.
- Befund: Während ein ungültiger Wert in den Optionen einer Anlage das ganze Backup ablehnt, fallen beschädigte gemeinsame
  Einstellungen auf Standardwerte zurück und werden mit "Gemeinsame Einstellungen" (Standard an) über die vorhandenen geschrieben.
- Nachweis: `test_probe_import_damaged_settings_keeps_recipients` (vorher Empfänger `notify.handy`, Gruppe, 1 Dienst):
  `{"notify":"x"}`, `{"notify":{"types":"x"}}`, `{"notify":{"alarm_targets":"x"}}` → Erfolg, `alarm_targets []`,
  `maintenance_targets []`; `{"recipient_groups":[1]}` → Gruppen `[]`; `{"healthchecks":["x"]}` → Dienste 0. Dry-Run meldet
  jeweils Erfolg, das Panel warnt also nicht.
- Auswirkung: Ein von Hand bearbeitetes oder beschädigtes Backup macht die Alarmmeldung stumm, ohne Fehlermeldung.
- Empfehlung: Variante A (empfohlen): wie bei den Optionen der Anlage, ein vorhandener, aber ungültiger Abschnitt `settings.notify`,
  `recipient_groups`, `healthchecks`, `delivery`, `presets` lehnt das Backup als `invalid_backup` ab. Variante B: ungültiger Abschnitt
  zählt als "nicht vorhanden" (bleibt unverändert), Hinweis im Ergebnis. Vorher prüfen, ob ältere echte Backups Formen haben, die
  heute nur der Rückfall liest. Aufwand mittel (Tests je Abschnitt).
- Verhalten: ja (beschädigte Backups werden abgelehnt oder ignoriert). Sofort umsetzbar: nein.

### WS-3 `reset_system` prüft "deaktiviert" vor den awaits; eine dazwischen scharf gewordene Anlage verliert Sensoren und Codes
- Ort: websocket_api.py:842-891. Kategorie: Security/Zuverlässigkeit. Priorität: **P2**. Status: **bestätigt** (eingeschoben).
- Befund: Die letzte Prüfung steht vor `await settings.async_set_wizard` (Schreiben der Ablage) und
  `await floor_plans.async_reset` (wartet auf `_lock` des Plans, löscht Bilder, schreibt); danach `async_update_entry(default_options())`
  bzw. `async_unload` ohne neue Prüfung. Die eigene Zusage im Docstring ("eine scharfe Anlage verliert nie still ihre Sensoren und
  Codes") gilt dann nicht. Bei "Nacht" verschwindet zusätzlich der Modus (still deaktiviert, wie WS-1).
- Nachweis: `test_probe_reset_while_armed_in_between` (Scharfschalten in `async_reset` eingeschoben): `RESULT success True`,
  `STATE armed_home zone_home []`; Codes fehlen in `default_options()` (config_flow.py:53-65). Beide HA-Versionen. Fenster nicht gemessen.
  Nebenbefund: scheitert `async_unload` (`unload_failed`), sind Assistent und Plan schon zurückgesetzt (Plan verloren, Optionen nicht).
- Empfehlung / Patch (nur websocket_api.py, Reihenfolge so, dass zwischen letzter Prüfung und Änderung kein `await` liegt;
  `async_get_settings` gibt bei geladenen Einstellungen ohne Warten zurück, `async_set_wizard` ändert den Speicher vor seinem `await`):
  alter Text (Zeilen 854-892):
  ```
      settings = await async_get_settings(hass)
      # Zuerst der Assistent, dann die Optionen: ...
      await settings.async_set_wizard(entry.entry_id, "start")
      # Der Plan der Anlage ...
      if (floor_plans := hass.data.get(DATA_PLANS)) is not None:
          try:
              await floor_plans.async_reset(entry.entry_id)
          except Exception:  # noqa: BLE001
              _LOGGER.exception("The floor plan of the alarm system could not be reset")
      if not (msg["clear_log"] or msg["clear_shared"]):
          hass.config_entries.async_update_entry(entry, options=default_options())
          connection.send_result(msg["id"], {"ok": True})
          return
      # Mit Löschen von Daten: ...
      sensors = _entry_sensors(entry)
      if not await hass.config_entries.async_unload(entry.entry_id):
  ```
  neuer Text:
  ```
      settings = await async_get_settings(hass)
      # Zweite Prüfung ohne Warten bis zur ersten Änderung (Review 2026-12-14): eine Anlage, die während des Backups oder des Ladens
      # der Einstellungen scharf wurde, verliert nie still Sensoren, Codes oder Modus
      if entry.runtime_data.controller.state != AlarmControlPanelState.DISARMED:
          connection.send_error(msg["id"], "not_disarmed", "Disarm the alarm system first")
          return

      async def reset_wizard_and_plan() -> None:
          # Der Assistent ändert den Speicher vor dem Schreiben: die neu ladende Anlage und das Panel sehen ihn schon
          await settings.async_set_wizard(entry.entry_id, "start")
          if (floor_plans := hass.data.get(DATA_PLANS)) is not None:
              try:
                  await floor_plans.async_reset(entry.entry_id)
              except Exception:  # noqa: BLE001
                  _LOGGER.exception("The floor plan of the alarm system could not be reset")

      if not (msg["clear_log"] or msg["clear_shared"]):
          hass.config_entries.async_update_entry(entry, options=default_options())
          await reset_wizard_and_plan()
          connection.send_result(msg["id"], {"ok": True})
          return
      sensors = _entry_sensors(entry)
      if not await hass.config_entries.async_unload(entry.entry_id):
  ```
  und im `try` des Löschpfads als erste Zeile `await reset_wizard_and_plan()`.
  Test (neu in tests/test_reset_system.py): `Settings.async_set_wizard`, `Plans.async_reset` und `backup.async_create_backup` je so
  ersetzen, dass sie scharf schalten und dann das Original rufen; `hass.config_entries.async_update_entry` umhüllen und bei jedem
  Aufruf mit `default_options()` den Zustand des Automaten festhalten. Erwartung: entweder `not_disarmed` und Optionen unverändert,
  oder jeder festgehaltene Zustand ist `disarmed`. Gegenprobe: auf dem heutigen Stand rot. Zeile in `scripts/mutation_check.py`
  (zweite Prüfung entfernen).
- Verhalten/Optik: nur im Rennfall und im Fehlerfall `unload_failed`. Sofort umsetzbar: **ja** (eindeutiger Fix einer Zusage,
  legitime Nutzung unverändert).

### WS-4 `update_code` schreibt eine vor dem Hashen gelesene Code-Liste zurück (Reset wird rückgängig gemacht)
- Ort: websocket_api.py:1800-1832. Kategorie: Security/Zuverlässigkeit. Priorität: **P3** (zwei Admin-Aktionen zugleich).
  Status: **bestätigt** (echte Parallelität, ohne Einschub).
- Befund: `codes` wird vor `match_code`/`hash_code` im Executor gelesen und danach mit `{**entry.options, CONF_CODES: codes}`
  geschrieben. `reset_system` (und das Wiederherstellen) nehmen `_codes_lock` nicht. `add_code` liest dagegen beim Schreiben neu.
- Nachweis: `test_probe_update_code_during_reset` (update_code mit neuem Code, gleich danach reset_system): beide `success`,
  danach `CODES AFTER ['Anna','Bert'] zone_home []`: Werkseinstellungen, aber beide alten Codes wieder da.
- Patch: vor `codes[index] = updated` die Liste neu lesen:
  alter Text
  ```
          codes[index] = updated
          changed = hass.config_entries.async_update_entry(entry, options={**entry.options, CONF_CODES: codes})
  ```
  neuer Text
  ```
          # Erst jetzt wieder lesen (Review 2026-12-14): während des Hashens kann ein Befehl ohne diese Sperre (Zurücksetzen) die Liste geändert haben
          codes = list(entry.options.get(CONF_CODES) or [])
          index = next((i for i, c in enumerate(codes) if isinstance(c, dict) and c.get("id") == msg["code_id"]), None)
          if index is None:
              connection.send_error(msg["id"], "not_found", "Unknown code")
              return
          codes[index] = {**codes[index], **{k: v for k, v in updated.items() if k in ("name", "user_id", "hash", "salt")}}
          changed = hass.config_entries.async_update_entry(entry, options={**entry.options, CONF_CODES: codes})
  ```
  Test: wie die Probe, Erwartung `codes` leer nach dem Reset (oder `update_code` → `not_found`). Zusätzlich empfehlenswert:
  `reset_system` nimmt `_codes_lock`.
- Verhalten: nur im Rennfall. Sofort umsetzbar: **ja**.

### WS-5 Diagnose schwärzt nur `code/hash/salt/codes`: Passwörter, Tokens und URLs in Aktionsdaten gehen hinaus
- Ort: diagnostics.py:98. Kategorie: Security. Priorität: **P2**. Status: **bestätigt**.
- Nachweis: `test_probe_diagnostics_secrets`: Schritt `rest_command.ping` mit `data` `url` (mit `token=`), `password`,
  `access_token`, `code` sowie `click_path` mit Abfrage: in der Diagnose stehen `GEHEIM1` (url), `GEHEIM2` (password),
  `GEHEIM3` (access_token), `GEHEIM5` (click_path); nur `code` ist geschwärzt.
- Auswirkung: Wer die Diagnose in einem Issue anhängt, veröffentlicht Zugangsdaten, die er selbst in Aktionen eingetragen hat.
- Patch: `TO_REDACT = {CONF_CODE_HASH, CONF_CODE_SALT, CONF_CODES, "hash", "salt", "code", "password", "token", "access_token",
  "api_key", "apikey", "secret", "url", "click_path", "username"}` (wie in Integrationen von HA üblich). Test: die Probe als Test mit
  `assert`, Zeile in `scripts/mutation_check.py`.
- Verhalten: nur der Inhalt der Diagnosedatei. Sofort umsetzbar: **ja**.

### WS-6 `save_zones` prüft Kennungen nur am Präfix: Backup und Optionsdialog werden unbrauchbar
- Ort: websocket_api.py:613-656 (auch `sensors`, `monitor_sensors`, Schlüssel von `sensor_options`/`sensor_modes`, keine Obergrenzen).
  Bekannt als REVIEW-2026-11-17 Abschnitt 4 Nr. 9 ("keine Auswirkung heute"); **die Auswirkung ist jetzt belegt**.
- Kategorie: Zuverlässigkeit. Priorität: **P3** (das Panel sendet nur Kennungen aus `hass.states`; nur eine von Hand gebaute
  Admin-Nachricht erreicht es). Status: **bestätigt**.
- Nachweis: `test_probe_save_zones_accepts_ids_the_backup_rejects`: `binary_sensor.Fenster Bad` wird gespeichert; danach lehnen
  `import` (Export) und `restore_backup` (eigenes Backup) **das ganze Backup** mit `invalid_backup` ab (auch automatische Backups,
  auch die übrigen Anlagen darin). `test_probe_options_flow_with_odd_id`: Optionsdialog wirft `InvalidData` bei `zone_home[1]`.
- Empfehlung: dieselben Prüfungen wie `schemas._binary_sensors` / `_measure_sensors` (cv.entity_id), Obergrenze je Liste. Ändert die
  Antwort nur für ungültige Eingaben. Sofort umsetzbar: nein (WS-Antwort ändert sich), aber risikoarm.

### WS-7 `remove_code` stürzt bei einem Codeeintrag, der kein Wörterbuch ist
- Ort: websocket_api.py:2256. P3, **bestätigt**: `codes=["kaputt", {...}]` → `AttributeError: 'str' object has no attribute 'get'`,
  Antwort `unknown_error`; `update_code` und `data` überspringen denselben Eintrag. Nur mit beschädigter Ablage erreichbar.
- Patch: `rest = [c for c in codes if not (isinstance(c, dict) and c.get("id") == msg["code_id"])]`. Sofort umsetzbar: ja (Test
  mit beschädigtem Eintrag).

### WS-8 `backup.validate` läuft synchron im Event-Loop; ungültige Protokolleinträge werden ohne Obergrenze durchlaufen
- Ort: websocket_api.py:2448 → backup.py:123; events.py:59 (`valid_backup_events` zählt nur gültige gegen `EVENTS_KEEP`).
- Kategorie: Performance. P3. Status: **gemessen** (Kern ohne HA, Py 3.13): 5000 echte Ereignisse 26 ms je Anlage; 5 Mio. leere
  Einträge (rund 19 MB JSON) 820 ms. Eine 64-MB-Datei aus leeren Einträgen hielte HA rund 3 s an (hochgerechnet, nur Administratoren).
- Empfehlung: Schleife nach z. B. `2 × EVENTS_KEEP` Einträgen abbrechen (gleich für Aufzeichnungen und Vorfälle). Sofort umsetzbar:
  ja für die Obergrenze (gültige Backups unverändert); validate in den Executor zu legen geht nicht ohne Umbau (liest Registry/States).

### WS-9 Altlasten in der Schnittstelle (vom Panel nachweislich nicht mehr gesendet)
- P3, **bestätigt** per grep über `panel/*.js` (auch card.js, plancard.js):
  - Befehl `import` wird vom Panel nie gesendet (nur Upload + `restore_backup`); er nimmt die ganze Datei in einer Nachricht an,
    entgegen der Regel 1.113.0. Nur Tests nutzen ihn (viele).
  - `save_system`: `trigger_time`, `open_sensors` (oben und in `mode_settings`) angenommen und verworfen (bis 0.31.0).
  - `save_notify`: `selftest_hours*` (bis 1.66.x). `save_presets`: `reset_sensors` (bis 1.90.0).
  - `log` ohne `parts` sendet das Panel nur bei der ersten Abfrage (gültig, kein Altfall).
  Abschaffen ändert WS-Befehle → nicht sofort; Entscheid des Nutzers.

### WS-10 Kleinigkeiten (P3, bestätigt im Code)
- `ws_data` ruft `hass.auth.async_get_users()` zweimal (Z. 459, 571).
- `_recipient_groups_payload` liest das private `groups._registered` (Z. 1985).
- `ws_delivery_history` importiert `time` in der Funktion (Z. 2104).
- `_codes_lock`-Wörterbuch in `hass.data` wird beim Entfernen einer Anlage nie geleert (ein Lock je je angelegter Anlage).
- Prüfungen mit `re.match`/`vol.Match` und `$` nehmen ein abschliessendes `\n` an (gemessen: `LOCK_RE` mit `lock.tuer\n` → True,
  ebenso das Muster von `NOTIFY_TARGETS`). Ohne Wirkung gefunden; `\Z` bzw. `fullmatch` wäre genauer.
- `ws_test_monitor_step` (Z. 2312) und `ws_arm` (Z. 691) geben `str(err)` einer Geräte-Ausnahme an das Panel; kann eine URL des Nutzers
  enthalten (Verdacht, nur Administratoren).
- Schutzabfragen `if entry.runtime_data.notifier` / `.workflow` / `.recorder` in `ws_data`, `_alarm_run`, `ws_delete_recording` u. a.:
  in `async_setup_entry` sind diese drei immer gesetzt (__init__.py:306-312), die Abfragen sind toter Code (harmlos).

## 3. Geprüft und in Ordnung

Je WebSocket-Befehl (Admin = `require_admin`; Anlage = `_entry` geladen/eigene Domäne; Grenzen; Sperre):

| Befehl | Admin | Anlage | Grenzen / Bemerkung | Sperre / Parallelität |
| --- | --- | --- | --- | --- |
| data | ja | alle geladenen | – (gemessen, unten) | nur lesen |
| save_zones | ja | ja | Listen ohne Obergrenze, nur Präfix (WS-6) | sync, ok |
| arm | ja | ja | Code über den Dienst | Code-Sperre im Automaten |
| rename | ja | ja | Name ≤ 60 | sync |
| create_system / preview_system | ja | – | Name ≤ 60 | Doppelklick: 2. Aufruf `name_taken` (Probe) |
| delete_system | ja | ja | Name ≤ 60, deaktiviert, nach Backup neu geprüft, kein await bis Entfernen | ok |
| reset_system | ja | ja | | **WS-3** |
| save_presets | ja | reset_entities geprüft | ≤ 50 Anlagen × 1000 | sync |
| save_system | ja | ja | Zahlen begrenzt; mode_active sync | ok |
| save_notify | ja | – | Ziele `[str]` ohne Länge, aber in settings auf notify.* gefiltert (Test) | ok |
| test_notify / test_end_notify / test_event_notify | ja | ja/erste geladene | Schemas mit Längen | – |
| save_workflows / test_workflow / stop_workflow | ja | ja | step_list MAX_STEPS, Gruppen | Test beendet alten Test |
| acknowledge | ja | ja | ohne Code (dokumentiert, CHANGELOG 1.x) | – |
| delete_recording / recording_replay / alarm_seen / incident_* | ja | ja | Kennung ≤ 64 | – |
| incident_history | ja | ja | Sensor aus Vorfall, Regex, feste Stunden | nur lesen |
| routine_entities / monitor_entities / sensor_candidates | ja | – | auf Abruf | nur lesen |
| save_monitors / test_monitor_step | ja | ja | MONITORS, Längen | – |
| battery_forecast / sensor_history | ja | nur überwachte Sensoren | Regex, feste Stunden | – |
| log | ja | geladene | `parts` ohne Grenze (Admin, 4-MB-Nachricht) | – |
| export / backups / backup_create / backup_get / backup_delete | ja | – | Backup-ID `[0-9a-f]{12}` (BACKUP_ID) | Backup-Lock |
| import / restore_backup | ja | mapping geprüft (`_resolve`) | `mapping` ohne Länge (Index geprüft) | **WS-1, WS-2** |
| backup_upload_* | ja | – | Grössen in backup_upload, je Benutzer | – |
| add/update/remove_code | ja | ja | Code `^\d{4,8}$`, Name ≤ 40, MAX_CODES | `_codes_lock`; **WS-4, WS-7** |
| rename/delete_sound | ja | – | Kennung über `has()`/ID_RE (kein Pfad) | – |
| save_plans | ja | ja | ganz geprüft in plans, Revision | Lock in plans |
| plan_view | **nein (gewollt)** | Entität → eigene geladene Anlage, Schalter `is True` | Antwortfelder wie VIEWER_ANSWER | nur lesen |
| selftest_* | ja | – | key ≤ 400 | – |
| healthcheck_* | ja | – | Längen, Intervall, MAX | kein await zwischen Lesen und Ersetzen (wie Docstring) |
| wizard | ja | ja | In-Listen | – |
| preview/add/update/remove_group | ja | – | Länge, MAX; doppelte Namen: Liste wird vor dem await ersetzt | ok |
| save/test/stop_delivery, delivery_history | ja | Gruppe bekannt | Schema PREVENT_EXTRA, Bereiche | – |
| save_display / set_display_name / save_auto_backup | ja | – | Längen, Regex | – |

Weiter geprüft ohne Befund:
- `test_security.py`: COMMANDS/VIEWER_COMMANDS decken genau die registrierten Befehle; alle Nachrichten sind schemagültig, damit
  "unauthorized" wirklich die Admin-Prüfung prüft.
- code.py: `hmac.compare_digest`, alle Kandidaten werden immer geprüft, beschädigte Einträge passen nie; Aufrufer
  `controller._async_check_code` serialisiert über `_code_lock`, Sperre vor der Prüfung, Zähler gespeichert (REVIEW 4.7 erledigt).
  Gemessen: `match_code` mit 20 Codes 371 ms, mit 1 Code 21 ms (diese Maschine, unter Last des Basislaufs; langsamere Hardware
  nicht gemessen) – das ist die Wartezeit beim Deaktivieren in der Eingangsverzögerung bei vollen 20 Codes, läuft im Executor.
- config_flow: kein Codefeld, `code_missing`, `mode_active`, `entry_not_in_zone`; `data_description` für alle Felder vorhanden.
- systems.py: Name-Prüfung; kein `async_block_till_done`.
- panel.py: `PanelFilesView` nur `^[A-Za-z0-9_-]+\.(js|html)$`, `no-cache`, ohne Anmeldung nur öffentliche Dateien (Test vorhanden);
  Registrierungen von Ansichten jeweils einmal (Merker in hass.data); `require_admin=True` an beiden Panelarten.
- Entitäten: `translation_key` überall, `has_entity_name`, `unique_id`, `PARALLEL_UPDATES = 0`, nicht aufgezeichnete Listen;
  Symbol des Status in icons.json. ReadySensor hat weder Geräteklasse noch Symbol (Standardsymbol, keine Regelverletzung).
- Toter Code: pyflakes ohne Fund; jede Funktion/Klasse der Dateien wird genutzt (Skript über Namen).
- Fehlertexte: keine Codes, Hashes, Salze, URLs von HealthCheck in Antworten (zusätzlich `test_codes_and_hashes_never_leave_the_server`).

Nicht beurteilbar: ob `hacs.json` "homeassistant": "2024.12.0" ehrlich ist (getestet wird nur 2026.2.3 und 2026.10.4; in meinen
Dateien fand ich nichts Neueres, aber andere Module nicht geprüft).

## 4. Messungen

- `alarmageddon/data`, 2 Anlagen, 300 Sensoren mit Gerät und Batterie, 3000 weitere Messwerte im Haus: 4–8 ms je Abruf (HA 2026.2.3),
  5–7 ms (HA 2026.10.4), Antwort 176–182 kB; davon `_sensor_info` rund 2/3. Ohne echte ZHA/Bluetooth/Matter-Integration. Kein Befund.
- `backup.validate`-Teile: siehe WS-8. `match_code`: siehe oben.
