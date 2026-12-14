# Review Bereich `core` (Kennung CORE), Stand main ea9bdb5

## 1. Gelesen

| Datei | Zeilen | vollständig |
| --- | --- | --- |
| custom_components/alarmageddon/workflow.py | 2464 | ja |
| custom_components/alarmageddon/controller.py | 1449 | ja |
| custom_components/alarmageddon/alarm_control_panel.py | 135 | ja |
| custom_components/alarmageddon/__init__.py | 498 | ja |
| custom_components/alarmageddon/const.py | 665 | ja |
| CLAUDE.md | – | ja (Systemkontext) |
| docs/REVIEW-2026-11-17.md | 151 | ja |
| docs/LEARNINGS.md | 716 | Abschnitt "Alarmageddon" und "Zwei Zeitgeber" gelesen, Rest überflogen (Überschriften) |
| HA 2026.2.3 `homeassistant/components/homekit/type_security_systems.py` | – | ja (Tabellen, `set_security_state`, `async_update_state`) |

Zusätzlich gezielt gelesen (nicht vollständig): `tests/test_delay_actions.py` 270–300, `tests/test_review_1_58.py` 45–60 und 242–290, `tests/test_homekit.py` 1–170, `monitor.py` 225–310, `websocket_api.py` um `ws_acknowledge` und `ws_log`, `routines.check_routines`.

Probetests (nur in der Kopie `$D/repo/tests/`): `test_probe_core.py`, `test_probe_core_restore.py`, `test_probe_core_perf.py`, `test_probe_core_hk.py`; Logs `$D/probe1.log` bis `probe3.log`. Umgebung: Python 3.13, HA 2026.2.3.

## 2. Befunde

### CORE-1 Deaktivieren oder Quittieren kurz nach Beginn des Alarms: die Alarmaktionen starten trotzdem, laufen verwaist weiter, und der nächste echte Alarm bleibt ohne Aktionen

- Datei: `workflow.py:938–975` (`async_run`), Folgen an `:952`, `:1202`, `:609–622`, `:861`
- Kategorie: Zuverlässigkeit (Race Condition)
- Priorität: **P0**
- Status: **bestätigt** (fünf Probetests, siehe Nachweis)

**Befund und Ursache.** Läuft beim Auslösen ein Lauf neben dem Alarm (Voralarm/Töne der Eingangsverzögerung, Aktivierungston, Aktionen beim Scharfschalten, stiller Alarm, Aktionen nach dem Quittieren, Test), beendet `async_run` ihn zuerst:

```python
# workflow.py 938–953
if self._run is not None and not test and (self._run.get("test") or self._run.get("after")):
    inherited = self._run
    ...
    await self._watched(self._end_test(), SNAPSHOT_TIMEOUT, "test")   # bis 3 s, _end_test setzt self._run = None
    ...
    self._run = None
if self._run is not None:
    return False
...
run = {...}
if not test:
    self._mark_alarm(run)        # setzt alarm_since nur, wenn TRIGGERED: hier still übersprungen
...
self._run = run
await self._watched(self._prepare(...))
if self._run is not run:         # 973: sieht nur einen Stopp, der NACH "self._run = run" kam
    return False
self._begin(run)
```

Während des Wartens auf `_end_test` ist `self._run` `None`. Deaktiviert (oder quittiert) jemand in diesem Fenster, findet `_end` → `async_stop` keinen Lauf (Zeile 2273: `run, self._run = self._run, None` mit `None`) und tut nichts. Danach legt `async_run` den Alarmlauf an und startet ihn, **ohne den Zustand der Anlage zu prüfen**. Alle anderen Starter prüfen nach ihrem `await` neu (`async_run_delay` 664, `async_run_report` 831, `async_run_disarmed` 883; `_check_started` 1199 prüft TRIGGERED); `async_run` als einziger nicht.

Die Länge des Fensters ist die Zeit, die der abgelöste Lauf zum Aufhören braucht (der Ton stoppt im `finally` den Lautsprecher und stellt ihn zurück: `media_stop`, `volume_set`, …), höchstens `SNAPSHOT_TIMEOUT` = 3 s. Typischer Fall: Eingangsverzögerung mit Voralarm auf einem Medienplayer, die Person tippt den Code eine halbe Sekunde nach Ablauf der Frist.

Folgen (alle bestätigt):
1. Die Anlage ist deaktiviert, aber die Alarmaktionen laufen (Sirene geschaltet, Alarmton spielt).
2. Der Lauf bleibt als `self._run` stehen (ohne `after`, ohne `phase`). Nichts beendet ihn: erneutes Deaktivieren ändert den Zustand nicht (`_on_change` 528), Scharfschalten und Deaktivieren stoppen nur Läufe mit `after`/`phase` (609–619, 861). Ein Ton "bis zum Deaktivieren" spielt so **ohne Ende** weiter.
3. Der **nächste echte Alarm startet keine Aktionen**: `async_run` endet bei `if self._run is not None: return False` (952), und der Startwächter hält den verwaisten Lauf für begonnen (`self._begun is run`, 1202). Hat der Ablauf einen Schritt "Push-Meldung", schickt auch der Notifier keine eigene Alarmmeldung (`notifier.workflow_has_notify`). Erst das Ende dieses (stummen) Alarms räumt den verwaisten Lauf ab.
4. Zwischendurch laufen auch keine Aktionen beim Scharfschalten (`async_run_armed` 616–618: "ein Alarm oder ein Test läuft").

**Nachweis** (`$D/repo/tests/test_probe_core.py`, Logs `$D/probe1.log`–`probe3.log`):

| Probe | Lautsprecher beim Stopp | Ergebnis |
| --- | --- | --- |
| `test_probe_disarm_while_the_prealarm_stops_never_starts_the_siren` | wartet auf ein Event, nach dem Deaktivieren freigegeben | Zustand `disarmed`, `switch.sirene` eingeschaltet, `running` = verwaister Lauf |
| `test_probe_slow_speaker_200ms` | `await asyncio.sleep(0.2)`, Deaktivieren nach 50 ms | `SLOW200 SIREN 1`, verwaister Lauf |
| `test_probe_hanging_speaker_watchdog` | antwortet nie; `SNAPSHOT_TIMEOUT`, `SERVICE_TIMEOUT` 0,3 s, `start_budget` 0,5 s | `HANG FIRST 1 SECOND 1 STATE triggered`: Sirene nach dem Deaktivieren, und der nächste Alarm (Fenster ohne Verzögerung) schaltet sie nicht, auch nach Ablauf des Startwächters |
| `test_probe_after_the_race_the_next_alarm_is_silent` | Event | `FIRST 1 SECOND 1 STATE triggered`: nächster Alarm ohne Aktionen |
| `test_probe_endless_tone_after_disarm` | 0,2 s; Ablauf = Alarmton Dauer 0 | Ton startet nach dem Deaktivieren; nach erneutem Scharf/Deaktivieren steht der Lauf mit `tones: [{index: 0}]` und einer laufenden Aufgabe weiter |
| `test_probe_acknowledge_window` | 0,2 s; Quittieren statt Deaktivieren | Zustand `armed_home`, Sirene eingeschaltet, verwaister Lauf |

Ausgabe (Auszug):
```
RUNNING: {'trigger': 'home', 'index': 0, 'test': False, 'snapshot': {}, 'sonos': [], 'steps': None, 'prepared': True} SIREN CALLS: 1 STATE: disarmed
SLOW200 SIREN 1 RUN {'trigger': 'home', ... 'prepared': True}
HANG FIRST 1 SECOND 1 STATE triggered
FIRST 1 SECOND 1 STATE triggered RUN {...}
ENDLESS after disarm: 1 STATE disarmed
RUN after arm/disarm: {..., 'tones': [{'index': 0}]} side tasks: 1
ACK STATE armed_home / ACK SIREN 1 RUN {...}
```

**Testlücke:** Kein Test deckt das Fenster ab. `test_delay_actions.py::test_stopping_a_delay_run_never_touches_an_alarm_that_started_meanwhile` prüft die umgekehrte Richtung (Alarm beginnt während `_stop_side_run`), `test_workflow_failsafes.py:56` nur ein scheiterndes `_end_test`. Keine Zeile in `scripts/mutation_check.py`. Die Regel "Jede Änderung … braucht Tests für: Deaktivieren während Verzögerung" ist für diesen Übergang (Verzögerung → Alarm → sofort deaktiviert) nicht erfüllt.

**Auswirkung.** Sirene/Alarmton bei deaktivierter Anlage (Nachbarn, Ton "bis zum Deaktivieren" lässt sich in der Oberfläche nicht mehr stoppen, nur mit einem weiteren Alarm oder Neuladen) und – schwerer – ein späterer echter Alarm ohne Sirene, ohne Gerät, ohne Ablaufmeldung. Der Zustand der Entität und HomeKit zeigen den Alarm korrekt; nur die Aktionen fehlen.

**Empfehlung** (Varianten):
- A (klein): direkt nach dem Block `_end_test` in `async_run`, nur für `not test`: `if self._ctl.state != AlarmControlPanelState.TRIGGERED: ... return False`. Vorher den abgelösten Lauf (`inherited`) wie jedes Ende abschliessen: `_flush_undos(inherited)` und `_restore(inherited)` (sonst bleiben seine Gegendienste und sein Schnappschuss liegen, denn `_end_test` stellt nichts zurück). Prüft auch `_realarm` (setzt `self._run = None` vor `_start`, prüft TRIGGERED vorher; harmlos). Einziger Aufrufer ohne `test=True` ist `_start` (Suche in `custom_components` und `tests`: nur `test_security.py:848` erwartet `False` bei deaktivierter Anlage, bleibt so). Risiko: Quittieren und sofort neuer Alarm im Fenster: Zustand wieder TRIGGERED, der alte `_start` macht weiter (mit dem Plan des neuen Alarms aus `_also`/`steps(trigger)` des alten Auslösers) und der neue `_start` endet bei 952. Das ist das Verhalten von heute, kein Rückschritt.
- B (genauer): eine Laufnummer je Alarm (`_on_change` erhöht sie bei TRIGGERED und beim Verlassen von TRIGGERED); `async_run` merkt sie vor dem ersten `await` und gibt nach jedem `await` auf, wenn sie sich geändert hat. Deckt auch Quittieren mit sofortigem neuem Alarm ab. Mehr Aufwand.
- Zusätzlich (Robustheit): `_check_started` und `async_run` könnten einen Lauf ohne `alarm_since`, während der Automat TRIGGERED mit anderer `state_since` zeigt, als fremd erkennen (Gegenstück zu `_same_alarm`). Damit würde ein verwaister Lauf den nächsten Alarm nie mehr blockieren, auch bei einem künftigen ähnlichen Fehler.
- Tests: die Proben oben (Event-Variante ohne `freezer`, weil `asyncio.wait`-Zeitgrenzen sonst nie ablaufen), je für Deaktivieren und Quittieren, mit Aktion, Endlos-Ton und "nächster Alarm"; Zeile in `scripts/mutation_check.py`.

Aufwand: A rund 1–2 Stunden mit Tests, B halber Tag. Verhalten ändert sich: ja (nach Deaktivieren/Quittieren im Fenster starten keine Alarmaktionen mehr; der abgelöste Lauf wird zurückgestellt). Optik: nein. **Sofort umsetzbar: nein** (Verhaltensänderung, workflow.py).

### CORE-2 Neustart in Eingangs- oder Ausgangsverzögerung mit unlesbarem Modus: die Anlage kommt still deaktiviert zurück

- Datei: `controller.py:1390–1393`, `1426–1449`; Rückfall `1320–1323`
- Kategorie: Zuverlässigkeit
- Priorität: P2 (nur bei beschädigtem oder fehlendem `mode` im gespeicherten Stand)
- Status: **bestätigt**

**Befund.** `_restore` nimmt den Modus aus `data["mode"]`; ist er ungültig, gibt es einen Rückfall nur für scharfe Zustände (`STATE_MODE`). Für `pending` und `arming` bleibt `mode = None`, der Zweig `elif last_state in (ARMING, PENDING) and mode:` greift nicht, es geht in `else` → `DISARMED`. Dasselbe beim Rückfall `self._restore(last_state, {})` nach einer Ausnahme (dann fehlt `mode` immer). Für `triggered` geht es richtig (bleibt Alarm).

**Nachweis** (`$D/repo/tests/test_probe_core_restore.py`, nutzt `_restore_cache`/`_boot` aus `test_review_1_58.py`):
```
PROBE pending None -> disarmed      PROBE arming None -> disarmed      PROBE triggered None -> triggered
PROBE pending 5 -> disarmed         PROBE arming 5 -> disarmed         PROBE triggered 5 -> triggered
PROBE pending 'gibt_es_nicht' -> disarmed  PROBE arming 'gibt_es_nicht' -> disarmed
```
Die Matrix `test_damaged_state_never_stops_the_system_or_disarms_it` beschädigt jeden Wert ausser `mode` (Parameterliste Zeile 257–260 setzt immer `mode: "home"`).

**Auswirkung.** Eine Eingangsverzögerung, die über einen Neustart mit beschädigtem Stand läuft, endet nicht im Alarm, sondern deaktiviert (widerspricht "im Zweifel alarmieren", Docstring des Moduls). Praktisch selten (der Stand schreibt `mode` immer; der Modus kann nur über beschädigte Daten verloren gehen; einen aktiven Modus abschalten verhindern Optionsdialog und Backup).

**Empfehlung.** `pending` ohne gültigen Modus: als Alarm wiederherstellen ("Immer aktiv"-Plan oder erster eingeschalteter Modus, `alarm_flows` aus den Daten, sonst `alarm_plan`-Rückfall); `arming` ohne Modus: deaktiviert lassen ist vertretbar, besser der einzige eingeschaltete Modus, wenn eindeutig. Alternativ den Modus aus `alarm_flows` oder `triggered_by` (Zone) ableiten. Test: Matrix um `{"mode": None}`, `{"mode": 5}` erweitern. Aufwand klein. Verhalten: ja (nur im Fehlerfall). Sofort umsetzbar: nein (Verhaltensänderung, controller.py).

### CORE-3 Moduswechsel aus Apple Home ohne Code in der HomeKit-Konfiguration: abgelehnt, Apple Home bleibt auf dem neuen Ziel stehen; nicht getestet

- Datei: `controller.py:1182–1187` (`code_mode_required`, Standard an), `alarm_control_panel.py:62–68`; HA `homekit/type_security_systems.py` `set_security_state`
- Kategorie: Kompatibilität (HomeKit), Tests
- Priorität: P2
- Status: **bestätigt** (Verhalten), Bewertung als Entscheid des Nutzers (M3/1.88.0) bleibt

**Befund.** Mit einem Code und ohne `code` in der HomeKit-Konfiguration schickt die Bridge keinen Code. Scharfschalten aus "Aus" klappt (Code zum Scharfschalten aus), der Wechsel "Zuhause" → "Abwesend" scheitert mit `code_mode_change`. Die Bridge setzt ihr Ziel nur bei einem Zustandswechsel zurück; da sich nichts ändert, zeigt Apple Home "Ziel Abwesend, aktuell Zuhause" (Kachel bleibt im Zustand "Wird aktiviert …"). Mit `code` in der HomeKit-Konfiguration klappt es.

**Nachweis** (`$D/repo/tests/test_probe_core_hk.py`):
```
HK None state armed_home current 0 target 1      (Fehler im Log: "Enter the code to change the mode while the alarm system is armed")
HK 1234 state armed_away current 1 target 1
```
`tests/test_homekit.py` prüft Scharfschalten und Deaktivieren mit und ohne HomeKit-Code, aber keinen Moduswechsel im scharfen Zustand.

**Auswirkung.** Wer Apple Home ohne hinterlegten Code nutzt (der HomeKit-Code steht im Klartext in der YAML/Config, viele lassen ihn darum weg), kann den Modus dort nicht wechseln und sieht einen hängenden Zielzustand. Für Deaktivieren gilt das schon (bekannt, getestet).

**Empfehlung.** Test für den Moduswechsel aus Apple Home mit und ohne HomeKit-Code; im Handbuch (Abschnitt Apple HomeKit) nennen, dass "Moduswechsel verlangt den Code" auch für Apple Home gilt und den HomeKit-Code oder den Standardcode der Entität braucht. Ob der hängende Zielzustand behebbar ist (die Bridge hört nur auf `state_changed`), ist **nicht beurteilbar** ohne Prüfung am Gerät. Verhalten: nein (Doku und Test). Sofort umsetzbar: der Test ja (keine Verhaltensänderung); Text im Handbuch ist eine sichtbare Änderung der Doku, mit dem Nutzer abstimmen.

### CORE-4 Wiederherstellen eines Alarms mit Frist beendet den Alarm selbst (Rest der vor 0.25.0 entfernten Alarmdauer)

- Datei: `controller.py:1438–1445`
- Kategorie: Altlast (mit Bezug Zuverlässigkeit)
- Priorität: P3
- Status: bestätigt (Code), kein Probetest nötig: `test_review_1_58.py:267–268` hält das Verhalten fest

**Befund.** Seit 0.25.0 gibt es keine Alarmdauer (`CONF_TRIGGER_TIME` wird nur noch angenommen und ignoriert: `schemas.py:612–615`, `websocket_api.py:1005–1016`; `_go_triggered` setzt `deadline = None`, kein Weg setzt im Zustand TRIGGERED eine Frist). Der Zweig `elif remaining > 0: _schedule(deadline, _go_armed)` / `else: _go_armed()` wirkt nur für Stände aus Versionen vor 0.25.0 und beendet dort den Alarm nach einem Neustart ohne Deaktivieren. Heute kann `deadline` im Zustand TRIGGERED nur aus beschädigten Daten kommen; dann endet ein Alarm still (entgegen "Der Alarm dauert, bis er quittiert wird").

**Empfehlung.** Zweig entfernen: TRIGGERED immer als Alarm wiederherstellen, `deadline` ignorieren; Test `test_review_1_58.py:267` anpassen (Entscheid des Nutzers nötig, weil sich das Verhalten für uralte Stände ändert). Sofort umsetzbar: nein.

### CORE-5 Kommentare und Docstrings veraltet

- Kategorie: Altlast/Wartbarkeit, P3, **bestätigt** (Zitate)
- `workflow.py:70–71`: `TONE_RESUME_TYPES = ("sound", "prealarm")  # Läufe neben dem Alarm, die mit dem Deaktivieren sofort enden` – der Kommentar gehört zu `SIDE_PHASES` (Zeile 69), die Zeile darüber beschreibt `TONE_RESUME_TYPES`.
- `workflow.py:1799` (`_note_tone`): "Nach einem Neustart mitten im Alarm spielt er den Rest (_resume_endless)" – zuständig ist `_resume_tones` (1832).
- `controller.py:1–11`: "Panel (Phase 2) und Szenario-Engine (Phase 3) später" – beides existiert längst.
- `controller.py:537–545` (`blocking_unreachable`): "'Umgehen' gilt nur für offene Sensoren (blocking_sensors)" – "Umgehen" gibt es seit 1.92.0 nicht mehr.
- `const.py:195–197` (`OPT_REACHABLE`): "(mit 'Umgehen' nicht: …)" – ebenso.
- `const.py:551–552`: "ein gemeinsamer Plan für alle Anlagen" – seit 1.137.0 ein Plan je Anlage.
- `const.py:125`: "Panel (eingebautes iframe-Panel, siehe LEARNINGS)" – seit 2.0.0 ab HA 2026.9 `panel_custom`.

Empfehlung: Text korrigieren. Verhalten/Optik: nein. **Sofort umsetzbar: ja** (nur Kommentare; in workflow.py/controller.py zählt das nicht als Umbau). Patch je Stelle: alten Kommentar durch den richtigen ersetzen, z. B. Zeile 69–71:
```python
SIDE_PHASES = ("armed", "arming", "pending", "report")  # Läufe neben dem Alarm, die mit dem Deaktivieren sofort enden
# Töne, die nach einem Neustart mitten im Alarm weiterspielen, wenn sie nebenher liefen (1.87.0, Code-Review H3)
TONE_RESUME_TYPES = ("sound", "prealarm")
```
und in `_note_tone` "(_resume_endless)" → "(_resume_tones)". Test: `pyflakes`, bestehende Tests (keine Logik berührt).

### CORE-6 `GROUP_NAME_MAX` zweimal definiert

- Datei: `const.py:421` (Empfängergruppen) und `const.py:478` (Aktions-Gruppe), beide `Final = 40`
- Kategorie: Altlast/Wartbarkeit, P3, **bestätigt**
- Zwei Bedeutungen unter einem Namen; die zweite Zuweisung überschreibt die erste (bei `Final` ein Typfehler für mypy). Wer eine der beiden Grenzen ändert, ändert still beide. Benutzt in `schemas.py:226` (Aktions-Gruppe) und `websocket_api.py:1861–1988`, `recipient_groups.py:76` (Empfängergruppen).
- Empfehlung: in `RECIPIENT_GROUP_NAME_MAX` und `ACTION_GROUP_NAME_MAX` trennen. Verhalten: nein (beide 40). **Sofort umsetzbar: ja**: `const.py:421` → `RECIPIENT_GROUP_NAME_MAX: Final = 40`, Import/Verwendung in `websocket_api.py` und `recipient_groups.py` umbenennen; `const.py:478` bleibt `GROUP_NAME_MAX` (oder ebenso umbenennen). Test: bestehende `tests/test_recipient_groups.py`, `tests/test_group.py`; `grep GROUP_NAME_MAX` im Panel (die Grenze geht als `name_max` hinaus, nicht über den Namen).

### CORE-7 `bypassable_sensors` und `blocking_sensors` sind seit 1.92.0 dasselbe

- Datei: `controller.py:522–531`
- Kategorie: Altlast, P3, **bestätigt** (`blocking_sensors` gibt `self.bypassable_sensors(mode)` zurück)
- Empfehlung: bei Gelegenheit zusammenführen (Aufrufer in `async_arm` 1195/1203, `_open_after_arming`, Panel-Daten prüfen). Nicht "sofort" (controller.py, mehrere Aufrufer).

### CORE-8 Fehlversuche mit Code während eines Neuladens gehen der Zählung verloren

- Datei: `controller.py:210` (`_code_lock` je Instanz), `650–651` (`_save_state` schreibt nach `_stopped` nicht mehr), `1145`
- Kategorie: Security, P3, **Verdacht** (nicht geprobt)
- Ein Versuch, dessen Prüfung (Executor) beim Entladen noch läuft, erhöht den Zähler der alten Instanz, die nicht mehr schreibt; die neue Instanz hat ihren Stand schon gelesen und eine eigene Sperre (`asyncio.Lock`). Ein Neuladen löst nur ein Administrator aus (Speichern im Panel, Optionen); für einen Angreifer ohne Administratorrechte nicht steuerbar. Empfehlung: Zähler bei `_stopped` an die neue Instanz übergeben (wie `DATA_SENSOR_HANDOVER`) oder dokumentieren.

## 3. Offene Punkte aus docs/REVIEW-2026-11-17.md Abschnitt 4

| Nr. | Gilt heute noch? | Nachweis |
| --- | --- | --- |
| 2 Quittieren im Panel ohne Code | **ja** | `websocket_api.py:1585–1589`: `ws_acknowledge` ruft `controller.acknowledge(...)` ohne Code-Prüfung (nur Administratoren) |
| 3 `ws_log` schickt das ganze Protokoll | **teilweise** | `websocket_api.py:2709–2729`: unverändert → `{"unchanged": True}`; bei jeder Änderung der Revision aber weiter `item["events"] = rt.events.events` (ganze Liste bis 5000), im Alarm also bei jedem Eintrag |
| 5 Ton "bis zum Deaktivieren" nach Neustart | **behoben** (1.87.0) | `workflow._note_tone` 1796ff. legt den Ton ab, `_resume_tones` 1832ff. startet ihn wieder (auch Restdauer) |
| 6 Überwachung: Abläufe/Haltezeiten beim Neuladen | **ja, Schritte nach "Warten" gehen verloren** | `monitor.py:309–310` speichert je Regel nur `since`, `last`, `entity`; `monitor.py:301–306` bricht laufende `_flows` beim Stopp ab; kein Fortsetzen der Schritte (keine erneute Meldung, das ist gewollt) |
| 9 Kleinigkeiten | `known` in `check_routines` **behoben** (`routines.py:110–119`, `old = known_routines(known)`); die übrigen drei Teile liegen ausserhalb meines Bereichs: **nicht beurteilbar** |

## 4. Geprüft und in Ordnung

- Jedes `await` in `async_run` (946, 968) und `_execute` (1332) steht unter `_watched`; in `_group` ebenso (1635, 1644) bzw. `_sleep` mit begrenzter Zeit (1615 nur bis Ende der Dauer, 1661 höchstens `GROUP_MIN_ROUND`).
- `step_budget` hat für jede Schrittart eine endliche Grenze (group, notify, healthcheck, acknowledge, wait, sound/chime/dechime/prealarm mit Lautsprecherzahl, action mit/ohne `wait_undo`, Rückfall für unbekannte Typen).
- Fehler in Schritten: `_execute` fängt je Schritt (1333–1336), `_side` (1350–1353), `_on_flow_done` setzt nach einem Abbruch beim nächsten Schritt fort (Ende garantiert).
- `_call_each`: jeder Zuhörer einzeln in `try`; Alarmaktionen hängen am selben Weg.
- Zeitgeber: alle Ziele von `async_call_later`/`async_track_point_in_utc_time` sind `@callback`-Methoden oder `partial` davon (`_return_confirmed`, `_test_over`, `_done` in `_sleep`, `_go_armed`, `_go_triggered`, Aufräumen in `__init__`); HA löst `partial` beim Bestimmen der Jobart auf. Kein `lambda` als Ziel.
- Entladen: `controller.async_stop` hebt Zuhörer, Zeitgeber, Rückkehrprüfungen auf und gibt das Sensorgedächtnis weiter; `_schedule` und `_save_state` tun nach `_stopped` nichts; Befehle auf einer entladenen Instanz lehnt `_check_running` ab. `workflow.async_unload` meldet Zuhörer ab, bricht Wächter und Aufgaben ab, speichert den Lauf unter Zeitgrenze.
- Zeitgeber der Verzögerung bei direktem Übergang: `_timer_spent` (LEARNINGS 1.33.1) an allen Übergängen.
- Neustart mitten im Alarm: `_resumes`/`_same_alarm`/`_retire`/`_catch_up` in der Reihenfolge nachvollzogen; `_catch_up` startet vor `_retire` (kein Warten auf hängende Geräte); Restdauer über `_remaining`, `_note_tone`, `_noted_left`; Endlos-Gruppen über `_resume_endless`.
- Zeitzonen/Zeitumstellung: Automat und Ablauf rechnen ausschliesslich mit `dt_util.utcnow()` bzw. `loop.time()` (Gruppe mit zwei Uhren); keine Ortszeit im Bereich.
- Code-Sperre: `_code_lock` serialisiert Prüfungen; Zähler, Stufen, Sperrzeit im eigenen Stand, beim Laden begrenzt (`<= CODE_LOCKOUT_STEPS[-1]`); nach der Prüfung wird der Zustand neu geprüft (`async_arm` 1191, `async_acknowledge` 1258).
- HomeKit: `supported_features` gegen `HASS_TO_HOMEKIT_*` und `HK_TO_SERVICE` verglichen: jeder Zustand des Automaten (disarmed, arming, armed_home/away/night, pending, triggered) ist abbildbar; `pending` fehlt in den Tabellen (Apple Home zeigt den vorigen Zustand, wie in LEARNINGS beschrieben); TRIGGER wird gemeldet, die Bridge nutzt es nicht; `code_format`, `code_arm_required` als `@property` (nicht `cached_property`).
- Altlast-Konstanten `CONF_OPEN_SENSORS`, `OPEN_*`, `CONF_SCHEDULES`, `SCHEDULE_*`, `CONF_TRIGGER_TIME`, `CONF_CODE_HASH/SALT`, `OPT_BYPASS`: alle noch für ältere Optionen oder Backups genutzt (`schemas.py:612–638`, `websocket_api.py:1005–1033`, `routines.py:175–202`, `__init__._migrate_*`, `settings.fold_bypass`), nicht tot.
- `alarm_control_panel.py`: Wiederherstellen über `newer_state` und `async_restore` vor `controller.async_start`; Zuhörer über `async_on_remove`.

## 5. Messungen

`$D/repo/tests/test_probe_core_perf.py`, 200 Fenster-Sensoren in allen Zonen, Python 3.13, HA 2026.2.3:
```
PERF disarmed: 0.4 us per event (on->off)
PERF armed (Ausgangsverzögerung): 5.0 us per event (on->off)
PERF full path 200 state changes incl. HA: 84.5 ms  (≈ 0,4 ms je Ereignis, überwiegend Home Assistant selbst)
```
Die Auswertung je Sensorereignis (`_observe`) ist vernachlässigbar; kein Befund.
