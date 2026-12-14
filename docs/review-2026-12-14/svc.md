# Review Bereich `svc` (Selbsttest, HealthCheck, Empfangsprüfung, Empfang, Verlauf, Wartung, Batterie-Wächter)

Stand: main, Commit ea9bdb5 (Version 2.17.2). Nur gelesen; alle Probetests liegen in der Kopie
`/tmp/claude-0/s/987606189313/scratchpad/review/svc/repo/tests/test_probe_svc*.py` und liefen in beiden Umgebungen
(Python 3.13 / HA 2026.2.3 und venv314 / HA 2026.10.4: 7 bestanden).

## 1. Gelesen

| Datei | Zeilen | vollständig |
| --- | --- | --- |
| selftest.py | 957 | ja |
| healthcheck.py | 493 | ja |
| healthcheck_log.py | 612 | ja |
| delivery.py | 675 | ja |
| delivery_schedule.py | 327 | ja |
| delivery_log.py | 112 | ja |
| reception.py | 640 | ja |
| sensor_history.py | 693 | ja |
| maintenance.py | 203 | ja |
| battery_guard.py | 242 | ja |
| forecast.py | 44 | ja |

Zusätzlich gezielt gelesen: CLAUDE.md, docs/REVIEW-2026-11-17.md (Abschnitt 4), docs/LEARNINGS.md (Abschnitt Alarmageddon),
`notify.async_send/async_persist/async_send_healthcheck`, `recipient_groups.ha_groups`, `__init__.async_unload_entry/async_erase_shared_history`,
`sensor.py _problems`, `websocket_api._battery_levels/ws_test_delivery`, `quality_scale.yaml` (log-when-unavailable), HA-Quelltext
(`helpers/storage.py` Store.async_delay_save/async_remove, `mobile_app/notify.py`, zha/matter/bluetooth-Helfer, habluetooth).

## 2. Befunde

### SVC-1 Batterie-Wächter: Schreiben wird bei laufenden Meldungen beliebig lange hinausgeschoben
- Datei: `battery_guard.py:178-179` (`_save`)
- Kategorie: Zuverlässigkeit (Ablage) · Priorität: P2 · Status: **bestätigt**
- Befund: `_save` ruft bei jeder verarbeiteten Meldung `Store.async_delay_save(..., 60)`. In HA bricht `async_delay_save` den bisherigen Termin ab und plant neu
  (`helpers/storage.py`; dieselbe Begründung steht in `healthcheck_log.py:26-28`). Sieht irgendein Leser (offenes Panel mit `data` alle 30 s, Statusentität
  bei Zustandswechsel, Wartung) mindestens alle 60 s eine neue Batteriemeldung (`last_reported`), wird nie geschrieben, nur beim Beenden.
- Nachweis: `test_probe_svc.py::test_svc1_guard_save_is_postponed_while_reports_keep_coming`: 40 Lesungen im Abstand von 30 s (20 Minuten), Ablage
  `alarmageddon.battery_guard` wird nie geschrieben (`written_at None`); Gegenprobe ohne weitere Meldung schreibt nach 61 s.
- Auswirkung: nur bei Absturz/Stromausfall: ein gehaltener Ausreisser (oder der glaubwürdige Stand) ging verloren; nach dem Start gilt die erste Meldung
  als glaubwürdig, ein Messfehler kann dann "Batterie schwach" auslösen. Schmal, aber genau der Fall, für den die Ablage gebaut wurde (Docstring Z. 18-19).
- Empfehlung: Termin nie verschieben, wie `SensorStats._save_soon` (Merker). Aufwand klein.
- Verhalten/Optik: nein (nur Zeitpunkt des Schreibens).
- **Sofort umsetzbar: ja.** Patch `battery_guard.py`:
  - alt: `        self._entries: dict[str, _Entry] = {}\n`
    neu: `        self._entries: dict[str, _Entry] = {}\n        self._save_pending = False  # ein Schreiben ist geplant: weitere Meldungen verschieben es nie (wie SensorStats._save_soon)\n`
  - alt:
    ```python
        def _save(self) -> None:
            self._store.async_delay_save(lambda: {"entries": {k: e.dump() for k, e in self._entries.items()}}, SAVE_DELAY)
    ```
    neu:
    ```python
        def _save(self) -> None:
            if self._save_pending:
                return
            self._save_pending = True
            self._store.async_delay_save(self._data_for_save, SAVE_DELAY)

        def _data_for_save(self) -> dict[str, Any]:
            self._save_pending = False
            return {"entries": {k: e.dump() for k, e in self._entries.items()}}
    ```
  - Test (in `tests/test_battery_guard.py`, Marke `battery_guard`): wie `test_svc1_...`, aber `assert written_at is not None and written_at <= 3`.
    Mit dem Patch in der Kopie: Probe, `test_battery_guard.py`, `test_remove_cleanup.py` 16 bestanden. Zeile in `scripts/mutation_check.py`
    ("Batterie-Wächter: weitere Meldungen schieben das Schreiben hinaus", Ersatz `if self._save_pending:` -> `if False:`).

### SVC-2 Ablagen kommen nach dem Entfernen der letzten Anlage wieder (Sensorstatistik, Batterie-Wächter)
- Datei: `__init__.py:472-475` (`async_erase_shared_history`), Ursache in `sensor_history.py:199`, `battery_guard.py:179`
- Kategorie: Zuverlässigkeit/Altlast (Aufräumen) · P3 · Status: **bestätigt**
- Befund: gelöscht wird über eine **neue** `Store`-Instanz; ein geplantes `async_delay_save` der lebenden Instanz (Statistik 30 s, Wächter 60 s) bleibt
  geplant (der Termin gehört dem anderen Objekt; `Store.async_remove` räumt nur den eigenen ab) und legt die Datei wieder an. Der Kommentar "Instanz
  zuerst weg, dann seine Ablage" verhindert das nicht: `hass.data.pop` hält keinen Zeitgeber an. `test_remove_cleanup.py` prüft nur sofort danach.
- Nachweis: `test_probe_svc5.py`: `stats.note(...)`, `guard.level(...)`, letzte Anlage entfernen, 120 s: `RECREATED ['alarmageddon.battery_guard',
  'alarmageddon.sensor_stats', 'alarmageddon.state.<entry_id>']` (beide Umgebungen). Der Inhalt ist der alte Stand (Sensor und Stunde).
  Hinweis ausserhalb des Bereichs: auch `alarmageddon.state.<entry_id>` (Zustand der Anlage) entsteht wieder; Bereich Controller/`__init__` prüfen.
- Auswirkung: Reste nach dem Entfernen (CLAUDE.md "Aufräumen beim Löschen"); beim Zurücksetzen mit "Gemeinsame Daten" könnte ein alter Stand
  zurückkommen (dort ist die Anlage vorher entladen, die Instanzen leben aber weiter, bis sie gepoppt werden).
- Empfehlung: über die Ablage der lebenden Instanz löschen (bricht deren Termin ab), wie es `DATA_STATE_STORES` schon macht:
  ```python
      # alt
      hass.data.pop(DATA_STATS, None)
      hass.data.pop(battery_guard.DATA_BATTERY_GUARD, None)  # Batterie-Wächter (1.188.0): Instanz zuerst weg, dann seine Ablage
      # neu
      for live in (hass.data.pop(DATA_STATS, None), hass.data.pop(battery_guard.DATA_BATTERY_GUARD, None)):
          if live is not None:
              await live._store.async_remove()
  ```
  Achtung beim Test: `pytest_homeassistant_custom_component` ersetzt `Store.async_remove` durch eine Attrappe, die keinen Termin abbricht; der Test muss
  die Attrappe so umhüllen, dass sie zusätzlich `self._async_cleanup_delay_listener()` ruft (echtes Verhalten), sonst bleibt er mit und ohne Patch rot.
- Verhalten: nein (nur keine Reste). **Sofort umsetzbar: ja**, mit dem beschriebenen Test (`test_remove_cleanup.py`, zusätzlich 120 s vorspulen).

### SVC-3 Laufendes Lebenszeichen beim Entladen schreibt mit der alten Instanz weiter
- Datei: `healthcheck.py:153-162` (`async_stop`), `:377-429` (`_send`), `healthcheck_log.py:312-319`
- Kategorie: Zuverlässigkeit · P3 · Status: **bestätigt**
- Befund: `async_stop` bricht laufende `_send`-Aufgaben nicht ab. Endet eine danach, schreibt sie über die alte Instanz `status` (Store, 5 s) und das Protokoll
  (`HealthLog._save`: Termin 600 s plus Zuhörer `FINAL_WRITE`). Nach dem Entfernen der letzten Anlage legt das beide Dateien wieder an; nach dem Neuladen der
  einzigen Anlage (jedes Speichern einer Anlage) schreiben alte und neue Instanz dieselben Dateien, beim Beenden gewinnt die zuletzt schreibende (die alte
  kennt die Aufrufe seit dem Neuladen nicht).
- Nachweis: `test_probe_svc3.py`: Lebenszeichen mit verzögerter Antwort, Anlage entfernen (`after remove: False False`), Antwort freigeben, vorspulen:
  `after ping: True True` (`alarmageddon.healthcheck`, `alarmageddon.healthcheck_log`).
- Auswirkung: selten (nur wenn ein Aufruf genau beim Neuladen läuft, höchstens `HEALTHCHECK_TIMEOUT`); Reste oder verlorene Protokollzeilen.
- Empfehlung: in `async_stop` laufende Aufgaben merken und abbrechen (`self._tasks`), oder in `_send` nach dem `await` prüfen `if not self.started: return`.
  Aufwand klein. Verhalten: ein beim Entladen laufender Aufruf steht nicht mehr im Protokoll. **Sofort: nein** (Protokollinhalt ändert sich minimal; mit Nutzer klären, sonst unkritisch).

### SVC-4 Pausierte Lebenszeichen: der Takt hält auch den Fehler des Selbsttests zurück
- Datei: `healthcheck.py:257-259` (`_tick`)
- Kategorie: Zuverlässigkeit (Abweichung von Zusage) · P3 · Status: **bestätigt**
- Befund: CLAUDE.md und CHANGELOG 1.80.0: "Lebenszeichen pausieren … (die Fehlermeldung des Selbsttests geht weiter hinaus)". `async_ping` prüft das
  (`if hid in self._paused and not self.failing()`), `_tick` überspringt pausierte Dienste aber immer (`continue`). Ein Fehler-Aufruf kommt nur noch beim
  **Wechsel** des Selbsttests (`_on_selftest`); hatte der Selbsttest schon vor dem Alarm Probleme, geht während des ganzen Alarms nie ein Fehler hinaus.
  Der Test `-k failure_of_the_selftest` ruft `async_ping` direkt und sieht `_tick` nicht.
- Nachweis: `test_probe_svc2.py`: Alarm mit `pause`, `failing() -> True`, 4 × Intervall (300 s) vorspulen: `calls [] paused {'abc'} triggered`.
- Auswirkung: gering, der Dienst sieht während der Pause ohnehin nichts "in Ordnung" (er wird von selbst rot); weicht aber vom Text ab.
- Empfehlung: in `_tick` `if item["id"] in self._paused and not failing: continue` (failing einmal je Takt), Test über den Takt, Zeile in der Mutationsprobe.
  Alternativ Text in CLAUDE.md/Handbuch präzisieren ("beim Wechsel"). Verhalten: ja (während eines pausierten Alarms gehen Fehler-Aufrufe im Abstand
  hinaus). **Sofort: nein** (Entscheid).

### SVC-5 Empfangsprüfung: Änderung des Zeitplans meldet sofort "Prüfung überfällig"
- Datei: `delivery.py:189-200` (`async_set_config`), `:245-264` (`overdue`)
- Kategorie: Zuverlässigkeit (Fehlbefund) · P2 · Status: **bestätigt** (Rechnung mit derselben Funktion `slots` wie `overdue`)
- Befund: `armed_from` wird nur beim Einschalten neu gesetzt. Ändert man bei eingeschalteter Prüfung den Rhythmus, Wochentag oder die Uhrzeit, rechnet
  `overdue()` die neuen Prüfzeiten ab dem letzten Lauf (`done_slot`); liegt eine davon mehr als `DELIVERY_MAX_LATE` zurück, ist die Gruppe sofort "überfällig".
- Nachweis: `dst_probe.py`/Inline-Probe: monatlich, zuletzt gelaufen So 6.12., am Mo 14.12. auf wöchentlich (So 10:00) umgestellt:
  `slots(weekly, max(armed, done), now - MAX_LATE)` = `[2026-12-13 10:00]` -> `delivery_overdue`.
- Auswirkung: Befund im Selbsttest, Wartungsmeldung der Art `delivery` und Fehler-URL an die HealthCheck-Dienste, bis zur nächsten Prüfung (bis 1 Woche).
- Verwandt (P3, bestätigt): verlegt man die Uhrzeit auf früher am selben Tag (10:00 -> 09:00 um 09:30), startet `_tick` innert 30 s eine Prüfung
  (`due_slot` liefert `2026-12-14 09:00`), weil die neue Zeit innerhalb `DELIVERY_MAX_LATE` liegt.
- Empfehlung: bei jeder Änderung von Rhythmus, Wochentag, Uhrzeit oder Abstand `armed_from = jetzt` setzen ("Zeitplan beginnt jetzt", wie beim
  Einschalten); Test in `test_delivery_schedule.py`/`test_delivery_api.py`. Verhalten: ja. **Sofort: nein** (Entscheid, gleiche Regel wie Einschalten).

### SVC-6 Test eines einzelnen Geräts verschluckt die Prüfung der ganzen Gruppe nach Zeitplan
- Datei: `delivery.py:276` (`_tick`: `service in self._runs`), `:328-336` (`_run` finally: `done_slot = last_run`)
- Kategorie: Zuverlässigkeit · P3 · Status: **bestätigt**
- Befund: läuft ein Test nur für ein Gerät (`ws_test_delivery` mit `member`, Frist standardmässig 3 h) über eine Prüfzeit, überspringt `_tick` die Gruppe, und
  danach gilt die Zeit als bearbeitet. Die übrigen Geräte werden in diesem Zyklus (bei monatlich: einen Monat) nicht geprüft. Die Regel "`done_slot` = Ende"
  (CLAUDE.md) ist für Läufe der ganzen Gruppe richtig; für `only` passt sie nicht.
- Nachweis: `test_probe_svc4.py`: Test nur für Anna, `_tick` während und nach dem Lauf: `bert calls: 0`, kein Lauf; Gegenprobe ohne Test startet die Prüfung.
- Empfehlung: bei `only is not None` `done_slot` nicht verschieben (oder einen fälligen Zeitplan nach dem Test sofort nachholen). Verhalten: ja. **Sofort: nein.**

### SVC-7 HealthCheck: Warnung im Log bei jedem gescheiterten Lebenszeichen
- Datei: `healthcheck.py:423-424`; `quality_scale.yaml:75-77`
- Kategorie: Kompatibilität (Quality Scale) / Wartbarkeit · P3 · Status: **bestätigt** (Code)
- Befund: jeder gescheiterte Aufruf schreibt `_LOGGER.warning`. Bei Internetausfall (genau dem Fall, für den es die Dienste gibt) und Abstand 1 Minute: je
  Dienst eine Warnung pro Minute, unbegrenzt. `quality_scale.yaml` setzt `log-when-unavailable: exempt` mit "Keine eigene Verbindung, die ausfallen könnte";
  die HealthCheck-Aufrufe sind eine eigene Verbindung. Die URL steht korrekt nie im Log (nur Name und Rechner).
- Empfehlung: einmal beim Übergang auf "fehlt" warnen und einmal "wieder erreichbar" (`self._fails`/`_down` gibt es schon), dazwischen `debug`;
  Bewertung in `quality_scale.yaml` neu begründen. Verhalten: Log ändert sich. **Sofort: nein** (Quality-Scale-Abweichung mit Nutzer absprechen).

### SVC-8 Anzeige "Nächste Prüfung" in der Herbst-Umstellungsstunde in der Vergangenheit
- Datei: `delivery_schedule.py:165-187, 305-310` (`next_run`), Aufruf `delivery.py:229` mit `dt_util.now()`
- Kategorie: Zuverlässigkeit (Anzeige, Zeitumstellung) · P3 · Status: **bestätigt**
- Befund: `next_run` bekommt `now` mit derselben `ZoneInfo` wie die Prüfzeiten; Python vergleicht Zeitpunkte mit **demselben** tzinfo-Objekt naiv (ohne
  `fold`/Offset). In der doppelten Stunde (So 25.10.2026, zweiter Durchgang 02:20 MEZ) gilt 02:30 MESZ (00:30 UTC, schon vorbei) als "später".
  `due_slot`/`overdue` sind nicht betroffen (dort UTC-`now`).
- Nachweis: `dst_probe.py`: `next_run 2026-10-25 02:30:00+02:00 … in Vergangenheit: True`.
- Empfehlung: in `status()` `next_run(cfg, dt_util.utcnow(), tz)` übergeben (UTC-Vergleich). Aufwand winzig. Verhalten: Anzeige in einer halben
  Stunde pro Jahr korrekt. **Sofort: ja** (keine Änderung ausser dem Fehlerfall; Test mit `Europe/Zurich` am 25.10.2026 01:20 UTC in `test_delivery_schedule.py`,
  Panel-Text unverändert). Nebenbei: Docstring `_slot` "nimmt die nächste gültige" stimmt nur ungefähr (02:30 im Frühling wird 03:30 MESZ).

### SVC-9 Tote Stellen
- Kategorie: Altlast · P3 · Status: **bestätigt** (grep über Paket, tests, scripts, panel; keine dynamischen Aufrufe gefunden)
  - `delivery.py:211-217` `DeliveryCheck.async_clear`: kein Aufrufer (das Zurücksetzen nutzt `async_discard` und neue Stores, `__init__.py:466-469`);
    damit ist `DeliveryLog.async_clear` (`delivery_log.py:83-86`) nur noch von `test_delivery_log.py:89` genutzt.
  - `battery_guard.py:124-127` `BatteryGuard.known`: nur Tests (Docstring "für das Panel" ist veraltet, das Panel bekommt `battery_levels`).
  - `delivery_schedule.py:285-287` `round_seconds`: nur `test_delivery_schedule.py:121-126` (und ein Kommentar in `panel/groups.js:600`).
  - `selftest.py:390` Alias `_used_recipients`: nur `test_selftest_groups.py:81`.
  - `delivery.py:441` `getattr(ha_const, "EVENT_STATE_REPORTED", None)`: Rückfall für HA < 2024.4; Mindestversion in `hacs.json` ist 2024.12.0 -> toter
    Kompatibilitätspfad (`if ... is not None` immer wahr).
- Empfehlung: entfernen oder Tests auf die öffentlichen Funktionen umstellen. Verhalten: nein. **Sofort: ja** für den `getattr`-Rückfall
  (`ha_const.EVENT_STATE_REPORTED` direkt; Test `test_delivery.py` deckt Stufe 1 ab) und `_used_recipients` (Test auf `used_recipients` umstellen);
  `async_clear`/`known`/`round_seconds` nur mit Anpassung der Tests.

### SVC-10 (Verdacht) Empfangsprüfung bei zwei Handys mit gleichem Gerätenamen
- Datei: `delivery.py:351-362` (`_device_entities`)
- Kategorie: Zuverlässigkeit · P3 · Status: **Verdacht**
- Befund: HA bildet doppelte Gerätenamen auf **einen** Dienst ab (`mobile_app/notify.py push_registrations`: Wörterbuch nach `device_name`, der letzte gewinnt);
  `_device_entities` sammelt aber die Tracker **aller** Einträge mit diesem Namen. Dann kann der Standort des einen Handys Stufe 1 für das andere bestätigen.
  Nicht mit einem Test nachgestellt; HA warnt bei doppelten Namen selbst nicht. Empfehlung: bei mehr als einem passenden Eintrag Stufe 1 auslassen.

### SVC-11 (Hinweis, gemessen) Sensorstatistik serialisiert im Event-Loop
- Datei: `sensor_history.py:191-203`
- Kategorie: Performance · P3 · Status: **bestätigt** (gemessen, unkritisch)
- `Store` ohne `serialize_in_event_loop=False`: bei Aktivität höchstens alle 30 s die ganze Statistik. Gemessen mit `json_bytes` (orjson), alle 720 Stunden
  belegt: 50 Sensoren 1,27 MB in 2,5 ms, 150 Sensoren 3,8 MB in 7,5 ms. Real meist weniger belegte Stunden. Empfehlung nur bei Gelegenheit:
  wie `ReceptionLog` eigene Kopie und Serialisierung im Executor. Kein Handlungsbedarf.

## 3. Geprüft und in Ordnung
- Selbsttest liest nur: keine Dienstaufrufe in `check_*`; `async_note`/`async_resolve` synchron mit `try`; Prüfung je Anlage, Gruppen, Empfang im eigenen `try`;
  Befunde tragen nur Kennungen/Namen (`FIELDS`, `_clean_place`, Längen); Ablage einzeln geprüft (`_clean_problem`); Meldung je Befund einmal; keine
  Rückkopplungsschleife über `notify_failed` (neuer Befund nur einmal).
- Reparaturen: `ir.async_create_issue` ohne Änderung löst kein Ereignis aus (HA-Quelltext); alte Issues werden aufgeräumt.
- HealthCheck: URL nie in Log, Befund, Meldung, Protokoll (nur `host_of`); Ausnahmetext nie geloggt; `asyncio.timeout(HEALTHCHECK_TIMEOUT)`;
  Hintergrundaufgaben; `apply_fail_suffix` im Berichtsweg ist durch `valid_fail_suffix` vorher abgesichert; Halteliste im `try`.
- HealthLog: Schreiben nie verschoben (eigener Termin), Tageswerte mit 25-Stunden-Tag (`values[8] <= 90000`, `start_of_local_day`), Backup-Prüfung je Zeile.
- Empfangsprüfung: Code `secrets.token_urlsafe(16)` je Prüfung und Gerät, gilt nur in `_tokens` und erst nach `sent[2]`; View liefert immer dasselbe PNG
  mit `no-store`, kein Hinweis auf Gültigkeit; Kennung der Push-Aktion zufällig; Log nur Typnamen von Ausnahmen; `MAX_PARALLEL` nur für das Senden,
  `SEND_TIMEOUT` je Aufruf; Zeitplan im `try`; Frühlings-/Herbstumstellung in `due_slot` korrekt (UTC-Vergleich, eine Ausführung); `state_reported` mit
  `@callback`-Filter; Delivery-Log ohne Code/Adresse. (Code und Adresse landen als Dienstdaten im `call_service`-Ereignis des Recorders: unvermeidlich
  beim Aufruf von `notify`, nur Administratoren, nach der Prüfung wertlos.)
- Empfang: alle internen Schnittstellen (ZHA `async_get_zha_device_proxy`, Matter `node_from_ha_device_id`, Bluetooth `async_scanner_devices_by_address`,
  habluetooth `discovered_device_timestamps`) existieren in 2026.2.3 und stehen im `try`; jeder Wert vor Vergleich auf Typ/Plausibilität geprüft; keine
  veralteten Registry-Zugriffe (`entry_ids`, `main_device`, `device_field`); beschädigte Ablage -> leerer Verlauf; Schreiben im Executor mit Kopie.
- Verlauf: Recorder-Abfragen (`get_significant_states`, `statistics_during_period`) im Executor des Recorders; Fehler -> leere Liste; Stunden in UTC;
  Backup-Werte einzeln geprüft.
- Wartung: Ausnahmen, `battery_checks`, Hysterese, "gemeldet" nur bei Zustellung oder Glocke; Batterie-Wächter `level` wirft nie (`try`), Ablage einzeln geprüft.
- forecast: Division durch 0 abgefangen (`var == 0`), keine Prognose unter 3 Tagen.

## 4. Messungen
- SVC-1: 20 Minuten Lesungen alle 30 s -> 0 Schreibvorgänge (vorher), mit Patch Schreiben nach ≤ 90 s.
- SVC-11: Serialisierung Sensorstatistik 2,5 ms (50 Sensoren × 720 h) / 7,5 ms (150 × 720 h).
