# Regeln: Home Assistant und Geschwindigkeit

Ausgelagert aus `CLAUDE.md` (Review 2026-12-14, DOCS-1), Wortlaut unverändert. Vor Arbeit an diesem Thema ganz lesen; die Vorgaben im Kern
(`CLAUDE.md`) gelten daneben. `tests/test_rules_complete.py` prüft, dass keine Regel aus `CLAUDE.md` verloren geht.

## Aus "Sicherheitsregeln (Alarmageddon)"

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
  darin hält ganz Home Assistant an. Das Panel bekommt `hass` viermal je Sekunde (`panel.html`, iframe-Panel; im eigenen Panel seit 2.0.0 setzt Home Assistant `hass` bei jeder Änderung): in `set hass` nur billige Arbeit, und neu gezeichnet wird nur
  für Sensoren, die zu sehen sind (`_shownSensors`), Zustände sofort, Messwerte, Batterie und Empfang gesammelt höchstens alle `SOFT_MS` (`_stateSigs`: zwei
  Signaturen). Wer eine Ansicht um laufend wechselnde Werte erweitert, legt sie in die zweite Signatur. Suite `perf-e2e.mjs` (grosses Haus im Nachbau:
  `?house=`, `?housechosen=`, `?churn=`), Tests `test_websocket.py::test_data`, `test_review_1_58.py -k data_lists`, `test_ha_compat.py -k once_per_device`.
- **Protokoll im Alarm (seit 2.40.0, Review PERF-09):** während eines Alarms geht nur er über die Leitung (`running`), die abgeschlossenen Aufzeichnungen nur, wenn sich eine geändert hat (`done`). Wer eine abgeschlossene
  Aufzeichnung ändert, ruft `AlarmRecorder._done_changed()` (zählt `rev` und `rev_done`); nur ein Eintrag des laufenden zählt allein `rev`. Neue Felder der Anfrage `alarmageddon/log` nie in `parts` und nur, wenn die letzte
  Antwort sie genannt hat (ein alter Server lehnt unbekannte Felder ab). Tests `tests/test_log_running.py`, Suite `logrun-e2e.mjs`.
- **Schreiben grosser Ablagen (seit 2.40.0, Review PERF-01):** eine Ablage mit viel Inhalt, die sich im Normalbetrieb laufend ändert, schreibt gesammelt (Minuten), mit eigenem Zeitgeber, der sich nie verschiebt, FINAL_WRITE und einer
  eigenen Kopie für den Executor (Vorbild `sensor_history.py`, `recording.py`); eine Zeile der Statistik ändert sich nie an Ort und Stelle (`_bucket`). Tests `tests/test_sensor_history.py`.
