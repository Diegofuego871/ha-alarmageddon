# Regeln: Routinen

Ausgelagert aus `CLAUDE.md` (Review 2026-12-14, DOCS-1), Wortlaut unverändert. Vor Arbeit an diesem Thema ganz lesen; die Vorgaben im Kern
(`CLAUDE.md`) gelten daneben. `tests/test_rules_complete.py` prüft, dass keine Regel aus `CLAUDE.md` verloren geht.

## Aus "Sicherheitsregeln (Alarmageddon)"

- Routinen (seit 1.44.0, `routines.py`, ersetzen den Zeitplan; Entscheid des Nutzers, 2026-11-16): Eine Routine schaltet die Anlage nach Zeit oder
  wenn Geräte von HA etwas tun. Sie läuft nur bei einem **echten Wechsel** zwischen zwei bekannten Zuständen und neu erfüllter Bedingung (nie im
  Dauerzustand, nie nach einem Neustart, nie bei der Rückkehr aus "nicht verfügbar" oder "unbekannt": ein Funkabriss schaltet die Anlage nie).
  Der Zustand der Anlage beim Auslösen muss zu den gewählten Zuständen der Routine gehören, sonst wird übersprungen und protokolliert
  (`routine_skipped`). Scharfschalten gilt nie bei Eingangsverzögerung oder Alarm (Schema und Laufzeit prüfen es unabhängig). **Jeder Zustand ausser "Anlage deaktiviert"** braucht `unsafe` (Bestätigung "Ich habe das verstanden") in der Routine, für Deaktivieren und Scharfschalten (Entscheid des Nutzers, 2026-11-16, ersetzt "nur Deaktivieren"): neue Routinen starten nur mit "Anlage deaktiviert", im Panel sind die anderen Zustände bis zur Bestätigung gesperrt, der Server prüft neue und geänderte Routinen streng (`routines.check_routines`, `known`); unveränderte Routinen aus dem Bestand und Sicherungen gelten weiter und tragen "Bestätigung fehlt". Kein zusätzlicher Schalter der Anlage;
  Deaktivieren in anderen Zuständen trägt im Panel die Marke "Umgeht den Code". Eine Routine löst nie eine andere aus (Entitäten von Alarmageddon sind als Auslöser
  abgelehnt), je Routine gilt eine Sperre von `ROUTINE_COOLDOWN` Sekunden. Jede dieser Bedingungen hat einen Test in `tests/test_routines.py`
  und eine Zeile in `scripts/mutation_check.py`. **Zeitumstellung (seit 1.94.0, Wunsch des Nutzers 2026-11-28):** eine Uhrzeit des Zeitplans läuft je Kalendertag in Ortszeit nur einmal (`RoutineEngine._ran`: im Herbst kommt die Stunde 02:00 bis 03:00 zweimal, die Sperre von `ROUTINE_COOLDOWN` deckt eine Stunde Abstand nicht ab); im Frühling holt die Minutenuhr (`_on_tick`) Uhrzeiten und Zeitfenster der ausgefallenen Stunde um 03:00 nach, aber nur bei einem Sprung der UTC-Verschiebung vorwärts und nie nach einem Start. Tests `tests/test_routines_dst.py` (Europe/Zurich), Zeilen "Routine: … Zeitumstellung" in `scripts/mutation_check.py`. Neue Bedingungsarten oder Geräte-Domänen (`LEAF_STATES`) ergänzen die parametrisierten
  Prüfungen `test_save_routines_rejects_invalid` und die Suite `routines-e2e.mjs`.
- Vorschau einer Routine (seit 1.62.0, Wunsch des Nutzers): das Auge je Zeile im Fenster "Routinen" zeigt `flowHtml` der gespeicherten oder
  ungespeicherten Routine nur zum Lesen, im selben Fenster anstelle der Liste (`routines.js viewing`, `_viewHtml`); "Schliessen" führt zur Liste
  zurück (Suche und Rollstand bleiben), "Bearbeiten" öffnet den Editor, das X schliesst das Fenster. Die Vorschau hat nie Felder oder Schalter.
