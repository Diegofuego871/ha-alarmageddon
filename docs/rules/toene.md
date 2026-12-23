# Regeln: Eigene Töne

Ausgelagert aus `CLAUDE.md` (Review 2026-12-14, DOCS-1), Wortlaut unverändert. Vor Arbeit an diesem Thema ganz lesen; die Vorgaben im Kern
(`CLAUDE.md`) gelten daneben. `tests/test_rules_complete.py` prüft, dass keine Regel aus `CLAUDE.md` verloren geht.

## Aus "Sicherheitsregeln (Alarmageddon)"

- Eigene Töne (seit 1.39.0, `custom_sounds.py`): Hochladen nur für Administratoren; das Format kommt aus den ersten Bytes (`sniff`), nie aus
  der Endung; Nicht-WAV nur über PyAV (`av`) oder das Programm ffmpeg, beide in einem eigenen Prozess (nie im Prozess von Home Assistant: eine kaputte Datei darf nur den Wandler abstürzen lassen) mit fest vorgegebenem Format, Zeitgrenze und Länge `MAX_CUSTOM_SECONDS`; Grenzen für Anzahl, Grösse,
  Länge, Abtastrate stehen in `const.py`. Fehlt die Datei eines eigenen Tons, spielt der Schritt den Standardton seiner Art (`workflow._sound`):
  ein Alarm darf nie stumm bleiben. Der Wächter rechnet für eigene Töne mit `MAX_CUSTOM_SECONDS`. Tests in `tests/test_custom_sounds.py`,
  Zeilen in `scripts/mutation_check.py`; Sicherungen tragen die Töne und prüfen sie beim Zurückholen (`valid_backup_sounds`).
  **Nur mit Anmeldung (seit 2.16.0, Prüfung der Einreichung bei HACS durch einen Prüfer von Home Assistant, Entscheid des Nutzers 2026-12-14):** Vorhören
  (`CustomSoundView`) und Schleife (`sound_loop.CustomSoundLoopView`, `/api/alarmageddon/sound_loop/…`) verlangen die Anmeldung; das Panel holt mit `fetchWithAuth`
  als `blob:` (`common.js soundSrc`, `dropSoundSrc`), ein Lautsprecher bekommt `sound_loop.loop_url` signiert mit `use_content_user=True`, gültig Stück plus
  `SIGNED_MARGIN_SECONDS` (nie länger, nie der Zugang der Person, die testet). Die mitgelieferten Töne bleiben ohne Anmeldung (`SoundLoopView` liefert nur
  `ALL_SOUNDS`, nie einen eigenen). Scheitert das Signieren, spielt der Standardton der Schrittart (`workflow._loop`). Wandler (PyAV, ffmpeg) sucht
  `CustomSounds.async_probe` einmal beim Start im Executor; `converter_available` und `ffmpeg_binary` lesen nie das Dateisystem (nie `find_spec` oder `which`
  im Event-Loop). Tests `test_custom_sounds.py -k "authentication or short_lived or cannot_be_signed or event_loop or never_stops_the_setup"`, Zeilen
  "Eigener Ton 2.16.0" in `scripts/mutation_check.py`.
- **Senden eines Tons (seit 2.40.0, Review SEC-05):** ein Ton geht immer in Blöcken mit fester `Content-Length` hinaus (`sound_loop.Loop`), nie als ganze Datei im Speicher und nie "chunked"; nie eine Obergrenze, die im Alarm einen
  Lautsprecher abweist; Dateifehler müssen vor der Antwort auffallen (Rückfall auf den Standardton). `tests/test_sound_loop.py` vergleicht Bytes und Kopfzeilen mit der früheren Funktion.
