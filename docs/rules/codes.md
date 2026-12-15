# Regeln: Codes

Ausgelagert aus `CLAUDE.md` (Review 2026-12-14, DOCS-1), Wortlaut unverändert. Vor Arbeit an diesem Thema ganz lesen; die Vorgaben im Kern
(`CLAUDE.md`) gelten daneben. `tests/test_rules_complete.py` prüft, dass keine Regel aus `CLAUDE.md` verloren geht.

## Aus "Sicherheitsregeln (Alarmageddon)"

- Codes pro Person (seit 1.63.0, Wunsch des Nutzers): Liste im Fenster `#ag-codelist` (Tabelle Name, Benutzer, Stift, Papierkorb in Kreisen;
  seit 1.66.1 ohne Spalte "Code", die nur einen Platzhalter zeigte; Suche; "Code hinzufügen" in der Fusszeile). Ein gespeicherter Code wird nie angezeigt (es gibt ihn nur als Hash); das Auge in den
  Codefeldern zeigt nur den gerade getippten Code. Bearbeiten über `update_code`: leeres Codefeld = bisheriger Hash bleibt. Warnung bei einfachen Codes
  (`system.js codeWeakness`) nur als Hinweis, Speichern bleibt möglich; die Regel 4 bis 8 Ziffern prüft der Server. Suite `codes-e2e.mjs`.
  Hinzufügen, Bearbeiten und Entfernen laufen je Anlage unter `websocket_api._codes_lock` (zwischen Prüfen und Schreiben liegt das Hashen im
  Executor; ohne Sperre legte ein Doppelklick denselben Code zweimal an, `tests/test_codes.py -k "double_click or same_time"`). Knöpfe, die
  etwas an den Server schicken, nehmen bis zur Antwort keinen zweiten Druck an (`system.js _sendOnce`, Suite `codereview-e2e.mjs`).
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
