# Teil-Review `files` (Backup, Upload, Verlauf, eigene Töne, Ton-Schleife, Plan, Einstellungen, Anzeigenamen)

Stand: main, Commit ea9bdb5. Probetests nur in der Kopie `/tmp/claude-0/s/987606189313/scratchpad/review/files/repo/tests/test_probe_files_*.py`
(Python 3.13, HA 2026.2.3). Im Repository wurde nichts geändert.

## 1. Gelesen

| Datei | Zeilen | vollständig |
| --- | --- | --- |
| custom_components/alarmageddon/backup.py | 995 | ja |
| custom_components/alarmageddon/backup_upload.py | 165 | ja |
| custom_components/alarmageddon/backup_history.py | 192 | ja |
| custom_components/alarmageddon/custom_sounds.py | 514 | ja |
| custom_components/alarmageddon/sound_loop.py | 172 | ja |
| custom_components/alarmageddon/plans.py | 1588 | ja |
| custom_components/alarmageddon/settings.py | 780 | ja |
| custom_components/alarmageddon/display_names.py | 59 | ja |

Dazu gezielt (nicht vollständig, nur die Aufrufwege): `websocket_api.py` 2415–2600 (Backup-Befehle), `events.py` (plain, valid_backup_events,
async_import/async_stop), `recording.py` 553–600, `schemas.py` 325–340 und 600–660, `workflow.py` 1997–2036, `selftest.py` 210–216,
`reception.py`/`healthcheck_log.py`/`sensor_history.py` (export), HA-Quelltext `websocket_api/connection.py`, `http/auth.py` (auch Tag 2024.12.0).

## 2. Befunde

### FILES-1 Prüfung eines Backups läuft ganz im Event-Loop, ohne Grenze für Abbilder alter Pläne – backup.py:123, recording.py:589, plans.py:300/941
- Kategorie: Performance / Zuverlässigkeit (Alarm steht still) / Security (manipulierte Datei)
- Priorität: **P1**
- Status: **bestätigt** (gemessen)
- Befund: `_restore_flow` (websocket_api.py:2448) ruft `backup.validate` synchron im Event-Loop auf. Darin laufen `valid_backup_events`,
  `valid_backup_recordings` (je Aufzeichnung `plans.valid_snapshot` → `validate_floors(..., legacy=True)`), `valid_backup_plans` (Base64 aller
  Planbilder) – alles im Loop. `valid_snapshot` kennt beim Einlesen keine Grösse (die Grenze `RECORDING_PLAN_MAX` = 200 000 Zeichen gilt nur beim
  Aufzeichnen, recording.py:302). Mit `legacy=True` geht jeder Raum mit `label` "left"/"right" durch `_legacy_label` + `label_point`
  (16×16-Gitter × Kanten, dazu eine Zeile alle 8 Einheiten × Kanten). Die Zahl der Anlagen im Backup ist nicht begrenzt. Bei einem
  Wiederherstellen läuft `validate` zweimal (Vorschau `dry_run` und echt), beim Upload auch.
- Nachweis (ohne Profiler, `snap.py`, `snap2.py`, `test_probe_files_perf.py`):
  - gültiges grosses Backup (48,8 MB: 5000 Ereignisse, 200 Alarme mit Abbild ohne alte Lagen, Plan 4×3 MB, 20 Töne): `validate` **0,50 s** am Stück.
  - echtes Abbild aus 1.121–1.141 mit alten Lagen (3 Stockwerke × 20 Räume × 6 Ecken, "left", 9 KB): **47 ms** je Alarm → 200 Alarme ≈ **9,4 s** Stillstand, ×2 mit Vorschau.
  - manipuliertes Abbild (12 × 60 Räume × 64 Ecken, "left", 614 KB): **5,56 s** je Abbild; hochgerechnet auf 64 MiB Upload rund **590 s**.
  - ohne alte Lagen: 590 KB-Abbild 27 ms.
- Auswirkung: Solange geprüft wird, steht ganz Home Assistant: kein Zustandswechsel, keine Sirene, keine Meldung. Ein Administrator, der ein
  altes oder fremdes Backup einliest (auch nur die Vorschau), kann die Anlage Sekunden bis Minuten blind machen.
- Empfehlung: (a) sofort: in `valid_backup_recordings` ein Abbild über `RECORDING_PLAN_MAX` (JSON-Länge) gar nicht prüfen, sondern weglassen –
  dieselbe Regel wie beim Aufzeichnen; (b) die Teile ohne `hass` (Protokoll, Aufzeichnungen, Vorfälle, Plan samt Bildern, Töne) in einem
  `async_add_executor_job` prüfen, nur die Optionen (Registry, Sprache) im Loop; (c) `valid_backup_plans` gibt die dekodierten Bilder weiter, damit
  `Plans.async_import` nicht ein zweites Mal Base64 dekodiert (heute ~58 ms längster Block beim Zurückholen); (d) optional `_legacy_label` je
  Raum begrenzen. Aufwand (a) klein, (b) mittel.
- Verhalten/Optik: (a) nein für echte Backups (kein echtes Abbild ist grösser); (b) nein.
- **Sofort umsetzbar:** (a) ja. Patch in `recording.py` (Bereich `recording`, nur Hinweis): vor Zeile 589
  `raw_plan = item.get("plan")` … `if raw_plan is not None and len(json.dumps(raw_plan)) <= RECORDING_PLAN_MAX and (snapshot := valid_snapshot(raw_plan)) is not None:`
  (json.dumps kann bei Nicht-JSON-Werten werfen: in `try/except (TypeError, ValueError)` fassen). Test: Abbild mit 250 000 Zeichen fällt weg,
  die Aufzeichnung bleibt; Laufzeit von `validate` mit 200 solchen Abbildern < 1 s. (b) ist ein Umbau, nicht "sofort".

### FILES-2 Fehlt die Datei eines eigenen Tons zur Laufzeit, bleibt der Tonschritt stumm – workflow.py:2003–2008, sound_loop.py:74/157, custom_sounds.py:327
- Kategorie: Zuverlässigkeit
- Priorität: **P2** (nach strenger Lesart P1: "Alarm stumm" unter einer Bedingung; die Bedingung ist ein Eingriff von aussen ins Verzeichnis
  `alarmageddon_sounds` bei laufendem HA, Sirenen- und andere Schritte sind nicht betroffen)
- Status: **bestätigt** (`test_probe_files_loopmissing.py`)
- Befund: `workflow._sound` fällt nur auf den Standardton zurück, wenn `registry.length(name)` leer ist. `length()` liest nur `items`; ob die
  Datei existiert, prüft `CustomSounds.async_load` nur beim Start. Fehlt die Datei danach, bekommt der Lautsprecher eine signierte Adresse,
  `CustomSoundLoopView` → `render` → `custom.stat()` wirft `FileNotFoundError` → **HTTP 500**, der Lautsprecher spielt nichts.
  Probe: Ton hochladen, Datei löschen, signierte Adresse abrufen: `SIGNED STATUS 500 has() True length 1.0`.
  Der Selbsttest (`selftest._sound_ok`, selftest.py:210–215) nutzt dasselbe `length()` und bleibt grün.
- Testlücke: `test_a_custom_sound_plays_in_every_kind_of_step_and_falls_back_when_its_file_is_missing` (tests/test_custom_sounds.py:503) entfernt
  mit `reg.async_delete` den **Eintrag**, nicht nur die Datei; der Fall "Eintrag da, Datei weg" ist ungeprüft. Die Zeile der Mutationsprobe
  (scripts/mutation_check.py:464) prüft nur den Rückfall bei fehlendem Eintrag.
- Empfehlung (Varianten): (A) `CustomSoundLoopView`/`_serve`: scheitert `render` für einen eigenen Ton, liefert sie den mitgelieferten
  Standardton (z. B. "siren", die View kennt die Schrittart nicht; Art als Abfrageparameter in die signierte Adresse aufnehmen) statt 500 –
  klein, ausserhalb von workflow.py; (B) `workflow._sound` prüft die Datei im Executor (ein `stat`, unter `_watched`) – Umbau in workflow.py,
  nie "sofort"; (C) zusätzlich `_sound_ok` im Selbsttest die Datei prüfen lassen (Befund statt grün). Empfehlung A + C.
- Verhalten: ja (Ton klingt statt Stille).
- Sofort umsetzbar: nein (Verhaltensänderung, Entscheid nötig).

### FILES-3 Eine fehlende Ton- oder Bilddatei lässt jedes Backup scheitern – custom_sounds.py:398–404, plans.py:1448–1456
- Kategorie: Zuverlässigkeit
- Priorität: P2
- Status: **bestätigt** (`test_probe_files_missing.py`: `SOUND: backup failed FileNotFoundError`, `PLAN: backup failed FileNotFoundError`)
- Befund: `async_export` liest jede Datei ohne `try`; fehlt eine, wirft `async_export` → `async_create_backup`, `ws_export` (Herunterladen) und
  das automatische Backup scheitern ganz. Gilt bis zum nächsten Neustart (erst `async_load` wirft den Eintrag weg). Beim automatischen Backup
  erscheint nur der Befund `backup_failed` ohne Ursache; beim eigenen ein `unknown_error`. Widerspricht "Backup ist Zusatz, nie geht etwas verloren".
- Empfehlung: im `read()` je Datei `try/except OSError`: Ton bzw. Bild fehlt im Backup (wie `_with_blobs` es für fehlende Töne schon tut), Warnung
  im Log mit Kennung. Für das Bild: das Stockwerk ohne Bild exportieren (wie `Plans._clean_floors` beim Laden), sonst lehnt das Wiederherstellen ab (FILES-13).
- Verhalten: ja (Backup entsteht statt Fehler). Sofort: nein (Verhaltensänderung), aber klein.

### FILES-4 NaN/Infinity aus einer hochgeladenen Datei enden als Serverfehler – backup_upload.py:129, settings.py:221/225, schemas.py (vol.Coerce(int))
- Kategorie: Security (Eingabeprüfung) / Robustheit
- Priorität: P3
- Status: **bestätigt** (`test_probe_files_fuzz.py`, `test_probe_files_inf.py`)
- Befund: `async_finish` liest mit `json.loads` der Standardbibliothek; sie nimmt `NaN`, `Infinity`, `-Infinity` an (der WebSocket-Parser von HA,
  orjson, lehnt sie ab: geprüft). `validate` fängt nur `vol.Invalid`: `int(inf)` in `valid_notify` (battery_threshold, offline_minutes, battery_checks,
  selftest_minutes*, healthcheck_fails, selftest_hours) und `vol.Coerce(int)` (realarm_count, confirm_window, entry_delay, trigger_time, exit_delay_*)
  werfen `OverflowError`/`ValueError`. Ergebnis: `unknown_error` statt `invalid_backup`, Traceback im Log (ohne Inhalt der Datei, geprüft in
  `connection.async_handle_exception`), der Upload bleibt bis zum Verfall liegen.
- Empfehlung: (a) `json.loads(text, parse_constant=_reject)` mit `def _reject(_c): raise ValueError` – lehnt den Upload als `invalid` ab;
  (b) in `_restore_flow` um `validate` zusätzlich `except Exception` → `invalid_backup` (Log nur Typ der Ausnahme).
- Verhalten: nein für echte Backups (Exporte von HA und Panel enthalten nie NaN: orjson/JSON.stringify schreiben `null`).
- **Sofort umsetzbar: ja** (a).
  Patch backup_upload.py:
  alt `        data = await hass.async_add_executor_job(json.loads, text)`
  neu `        data = await hass.async_add_executor_job(functools.partial(json.loads, text, parse_constant=_no_constant))`
  dazu `import functools` und
  `def _no_constant(_name: str) -> Any:\n    raise ValueError("not JSON")  # NaN und Infinity kennt JSON nicht`
  Test (tests/test_backup_upload.py): Upload `{"format": "alarmageddon", "version": 1, "settings": {"notify": {"battery_threshold": Infinity}}}` →
  `backup_upload_finish` liefert Fehler `invalid`.

### FILES-5 (Querverweis schemas.py:333) Schrittart als Liste/Objekt wirft TypeError
- Kategorie: Robustheit; Priorität P3; Status **bestätigt** (Fuzz: `TypeError: unhashable type` bei `workflows.away[0].type = []`)
- `valid_step`: `value.get("type") not in STEP_SCHEMAS` (Wörterbuch) mit unhashbarem Wert. Erreichbar über Backup-Import und `save_workflows`
  (websocket_api.py:1501, gleiches `step_list(valid_step)`): `unknown_error` statt Ablehnung. Fix: `not isinstance(value.get("type"), str) or ...`.
  Verhalten nein, sofort ja (Bereich schemas, nur Hinweis).

### FILES-6 Ton-Schleife ohne Anmeldung: Länge "²" ergibt 500 mit Traceback – sound_loop.py:112
- Kategorie: Robustheit / Security (Log-Flut durch jeden im Netz); Priorität P3; Status **bestätigt** (`test_probe_files_loop.py`: 200 / **500** / 200, `ERROR aiohttp.server Error handling request`)
- `str.isdigit()` ist für "²" wahr, `int("²")` wirft `ValueError`. Arabisch-indische Ziffern ("٣٠٠") gehen durch und ergeben 300 ms (harmlos).
- **Sofort umsetzbar: ja.** alt `    if not milliseconds.isdigit() or not 0 < int(milliseconds) <= LOOP_MAX_SECONDS * 1000:`
  neu `    if not (milliseconds.isascii() and milliseconds.isdigit()) or not 0 < int(milliseconds) <= LOOP_MAX_SECONDS * 1000:`
  Test (tests/test_sound_loop.py): GET `/alarmageddon_loop/%C2%B2/siren.wav` → 404. Verhalten: nur dieser Fehlerfall (500 → 404).

### FILES-7 Hochladen eines Tons: Teil "name" wird unbegrenzt gelesen – custom_sounds.py:481–482
- Kategorie: Security (nur Administratoren) / Speicher; Priorität P3; Status **bestätigt** (`test_probe_files_upload.py`: 40 MB "name" ohne
  Content-Length vollständig gelesen, Antwort `name_invalid` statt `too_big`)
- `request.content_length` fehlt bei Chunked-Übertragung; `await part.text()` liest den ganzen Teil und kürzt erst danach.
- **Sofort umsetzbar: ja.** alt `                    name = (await part.text())[:200]`
  neu: `name_bytes = b""` und `while chunk := await part.read_chunk(1024):` `name_bytes += chunk` `if len(name_bytes) > 4096: return web.json_response({"error": "name_invalid"}, status=400)`, danach `name = name_bytes.decode("utf-8", "replace")[:200]`.
  Test: der Probetest oben erwartet 400 `name_invalid` bevor mehr als wenige KB gelesen sind (Zähler über einen Generator). Verhalten für echte Namen: nein.

### FILES-8 Wiederherstellen schreibt die Einstellungen acht Mal ganz – backup.py:293–322, settings.py:690ff.
- Kategorie: Performance (Store-Schreibvorgänge); Priorität P3; Status **bestätigt** (`test_probe_files_writes.py`: `SETTINGS WRITES 8` in einem Zurückholen, auch bei unveränderten Werten)
- Jeder `async_set_*` schreibt sofort die ganze Ablage (mit `last_changes` aller Sensoren). Ein Abbruch dazwischen hinterlässt einen halben Stand.
- Empfehlung: eine Methode `Settings.async_restore_shared(...)`, die alle Werte setzt und einmal schreibt, danach Dispatcher/healthcheck/groups wie
  bisher. Verhalten nein; sofort möglich, aber Umbau mittlerer Grösse (Reihenfolge Verlauf/Anlagen beachten) – eher nicht "sofort".

### FILES-9 `CustomSounds.async_export` iteriert das lebende Wörterbuch im Executor – custom_sounds.py:398–401
- Kategorie: Zuverlässigkeit (Race); Priorität P3; Status **Verdacht** (Codebeleg, nicht nachgestellt)
- `read()` läuft im Executor über `self.items.items()`; ändert der Loop `items` gleichzeitig (Hochladen/Löschen während Backup), droht
  `RuntimeError: dictionary changed size during iteration` → Backup scheitert.
- **Sofort umsetzbar: ja.** Vor `def read()`: `items = [(key, dict(item)) for key, item in self.items.items()]`, in `read()` über `items` laufen. Verhalten nein.

### FILES-10 Zurückgeholter Ton mit 40 Zeichen langem, schon vergebenem Namen fehlt still – custom_sounds.py:416–421
- Kategorie: Zuverlässigkeit; Priorität P3; Status **bestätigt** (Codebeleg: `f"{name} ({key[-4:]})"[:40] == name` bei `len(name) == 40` → `_check_name` wirft `name_taken`, abgefangen, nur "could not be restored" im Log)
- Folge: Schritte verweisen auf den Ton, er spielt den Standardton (der Rückfall greift). Fix: Name vor dem Anhängen kürzen (`name[:MAX_CUSTOM_NAME - 7]`). Verhalten: ja, minimal (Ton kommt zurück). Sofort: nein (kleine Verhaltensänderung), trivial.

### FILES-11 `Plans.async_import` prüft keine Gesamtgrenze gegen den Bestand – plans.py:1458–1480
- Kategorie: Robustheit; Priorität P3; Status **bestätigt** (Codebeleg: `_decode_images` prüft nur die Bilder des Backups gegen `MAX_PLAN_TOTAL_BYTES`, `total_bytes()`/`MAX_PLAN_PENDING` werden nicht gefragt; Bilder gleicher Kennung werden überschrieben)
- Folge: mit mehreren Anlagen kann der Bestand über 12 MB wachsen; danach lehnt `async_add_image` jedes neue Bild mit `no_space` ab. Gleiche
  Kennung mit anderem Inhalt (Backup eines anderen HA) ersetzt das Bild auch im Plan einer anderen Anlage (Kennungen zufällig, sehr unwahrscheinlich: **Verdacht**).
- Empfehlung: entscheiden, ob ein Backup die Grenze überschreiten darf; sonst `no_space` vor dem Schreiben. Verhalten ja.

### FILES-12 Planbild mit extremem Seitenverhältnis: Abbild des Alarms fällt beim Zurückholen weg – plans.py:772 vs. 953
- Kategorie: Zuverlässigkeit (Zusatz); Priorität P3; Status **bestätigt** (`validate_floors` mit Bild 64×4096 → `h` 64000, 4096×64 → `h` 16; `valid_snapshot` → `None`)
- Die Höhe aus dem Bild wird nicht auf `PLAN_MIN_HEIGHT..PLAN_MAX_HEIGHT` begrenzt, `valid_snapshot` verlangt den Bereich. Folge: Alarme mit
  solchem Plan verlieren beim Wiederherstellen ihr Abbild (Wiedergabe nimmt den heutigen Plan). Fix: `sniff_image` das Seitenverhältnis
  begrenzen oder `valid_snapshot` dieselbe Regel wie `validate_floors` geben. Verhalten: ja (Grenzfall).

### FILES-13 Fehlt eine gemeinsame Bilddatei eines abgelegten Backups, lässt sich das ganze Backup nicht mehr zurückholen – backup.py:939–943
- Kategorie: Zuverlässigkeit; Priorität P3; Status **bestätigt** (`test_probe_files_blob.py`: `restore_backup` dry_run → `invalid_backup`)
- Fehlt ein Ton-Blob, fällt nur der Ton weg; fehlt ein Bild-Blob, fällt das Bild weg und `validate_floors` meldet `image_missing` → alle
  Einstellungen des Backups sind unerreichbar. Entspricht dem Entscheid 1.137.0 ("beschädigter Plan lehnt das Backup ab") und dem Kommentar
  Zeile 942, ist aber asymmetrisch zu den Tönen und zu `Plans._clean_floors` (Stockwerk ohne Bild). **Entscheid nötig**; Empfehlung: in
  `_with_blobs` das Stockwerk ohne Bild weitergeben (der Plan bleibt, nur das Bild fehlt).

### FILES-14 Toter Code: `plans.mime_of` – plans.py:210–211
- Altlast, P3, **bestätigt**: kein Aufruf in custom_components (Python und Panel), tests, scripts (grep). **Sofort: ja** (Funktion löschen; pyflakes/Tests).
  Hinweis: das Feld `mime` in exportierten Planbildern wird nie gelesen (Einlesen bestimmt das Format über `sniff_image`); es ist Teil des Dateiformats, bleibt.

### FILES-15 Fester Text im Code: Name "Ton" – custom_sounds.py:433
- Altlast/Sprache, P3, **bestätigt**: Rückfall für einen leeren Namen ist das deutsche Wort, auch in englischen Installationen (CLAUDE.md: "Kein Text fest im Code"). Vorschlag: neutral "Sound" oder Kennung. Verhalten: Text sichtbar im Grenzfall → nicht sofort.

### FILES-16 `_floor_model` kann `{"on": False}` speichern – plans.py:781–786, 733
- Kosmetik, P3, **bestätigt** (Codebeleg): fällt der Zuschnitt des Modells in `validate_floors` weg, bleibt `{"on": False}` statt `None`; das nächste Prüfen ergibt `None` (einmal ein unnötiger Revisionssprung beim nächsten Speichern). Fix: nach `model.pop("crop")` `if model == {"on": False}: model = None`. Sofort: ja (Test: Modell aus + Zuschnitt ausserhalb → kein `model`-Schlüssel).

### FILES-17 Tests: Lücken
- P3, **bestätigt**: kein Test für NaN/Infinity im Upload (FILES-4), für nicht-ASCII-Ziffern in der Ton-Schleife (FILES-6), für "Eintrag da, Datei weg" beim Abspielen (FILES-2) und beim Export (FILES-3), für die Laufzeit von `validate` mit grossen/alten Abbildern (FILES-1).

## 3. Geprüft und in Ordnung
- Codes, Hash und Salz nie im Backup: `ALLOWED` = Schlüssel von `SYSTEM_OPTIONS_SCHEMA` (ohne `codes`, `code_hash`, `code_salt`), Verlauf/Protokoll ohne Codes.
- Kennungen als Dateinamen: `BACKUP_ID`, `BLOB_DIGEST`, `_BACKUP_FILE`/`_BLOB_FILE` mit `\Z`, `_legacy_id`, `IMAGE_ID`, `ID_RE` der Töne, `_file`/`path` prüfen vor jedem Pfad; kein Path-Traversal gefunden.
- Ablage je Backup: Sperre, Migration (erst nach Nachlesen entfernt, wiederholbar), `_fits`/`_reconcile`, `_drop_unused_blobs` nur ohne kaputte Dateien und nach der Umstellung, Serialisierung im Executor, Vergleich `_same` ohne Verlauf/Protokoll.
- Upload: nur Admin, Besitzer je Upload (fremd = not_found), Grenzen Teil/Gesamt/aktiv/TTL, JSON im Executor, Rekursion abgefangen, Zeitgeber beim Stopp weg.
- Verlauf: Kopien vor dem Executor (`reception.export`, `healthcheck_log._data`, `SensorStats.async_export` in Portionen), Prüfung im Executor, jeder Teil im `try`.
- Eigene Töne: Format aus Bytes, Wandler im eigenen Prozess (`-I`, festes Skript, feste Formate, Zeitgrenze 30 s, Länge 31 s), Grössen-/Anzahl-/Gesamtgrenzen, Lock beim Hinzufügen, Probe im Executor; `CustomSoundView` und `CustomSoundLoopView` mit Anmeldung; signierte Adresse mit Inhaltsbenutzer, Gültigkeit Stück + 300 s; `use_content_user` gibt es in HA 2024.12.0 (Quelltext des Tags geprüft).
- `ffmpeg_binary`: Import von `homeassistant.components.ffmpeg` im Loop nur, wenn PyAV fehlt; einmalig ~6 ms gemessen – unbedeutend.
- Planbilder: nur Kopf gelesen (PNG/JPEG mit begrenzter Segmentzahl/WebP), nie dekodiert, SVG/PDF abgelehnt, Pixel-/Seitengrenzen, Ansicht nur mit Anmeldung, `_may_view` (Admin oder freigegebene geladene Anlage, Fehler = nein), CSP `default-src 'none'; sandbox`, `nosniff`, `no-store`, Lesen im Executor.
- Plan-Daten: jedes Feld geprüft (Kennungen, ganze Zahlen in Grenzen, Aufzählungen für `icon`, `size`, `label`, `shape`, Modellarten; Namen begrenzt); kein freier Wert, der als CSS ins Panel käme.
- Einstellungen: Schreiben ohne Termin-Verschiebung (`_save_soon`), `valid_*` je Feld; Anzeigenamen nur gültige Kennungen, Grenze.
- Fehler beim WS-Befehl loggen in HA keinen Nachrichteninhalt (connection.py:267–314).

Lesepfade alter Formate (nur aufgelistet, nicht tot): Backup bis 1.43 Zeitpläne (`migrate_options`), "Umgehen" bis 1.91.x (`fold_bypass`, `stored_presets`), `presets_reachable` vor 1.87.0, `routines_disarm`, `disarm_ends_alarm`, gemeinsamer Plan 1.112–1.136 (`settings.plans`, `_restore_plan`), Plan ohne `layout` bis 1.117.0 (`content_onto_image`), Raumlagen "left"/"right" bis 1.141.x (`_legacy_label`, `snapshot_labels`), Plan-Ablage ohne `systems` bis 1.136.0, Backup-Ablage bis 1.149.0 (`_migrate`, `_pending_legacy`, `_drop_from_legacy`), Benachrichtigungen bis 0.8.0 (`events`, `critical`, `volume`), `selftest_hours*` bis 1.66.x, HealthCheck-Meldung 1.68.0 (`_healthcheck_1_68`), `alarm_suffix` 1.73–1.76, Assistent ohne Eintrag (1.69.0), Reste `update`, `update_notified`, `cleanup`.

## 4. Messungen
- `validate` 48,8 MB gültiges Backup: 0,50 s (Loop, am Stück); Zurückholen danach: längster Loop-Block 58 ms.
- Abbild alt (60 Räume × 6 Ecken, "left"): 47 ms; ohne alte Lage 0,3 ms; 614 KB manipuliert: 5,56 s; 200 KB manipuliert: 1,56 s.
- Base64 von 20 Tönen (16 MB Text): 34 ms im Loop.
- Einstellungen beim Zurückholen: 8 volle Schreibvorgänge.
- Import `homeassistant.components.ffmpeg`: 6,4 ms (einmalig).
