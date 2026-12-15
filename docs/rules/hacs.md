# Regeln: HACS und Quality Scale

Ausgelagert aus `CLAUDE.md` (Review 2026-12-14, DOCS-1), Wortlaut unverändert. Vor Arbeit an diesem Thema ganz lesen; die Vorgaben im Kern
(`CLAUDE.md`) gelten daneben. `tests/test_rules_complete.py` prüft, dass keine Regel aus `CLAUDE.md` verloren geht.

## HACS

- Öffentliches Repository, genau eine Integration unter
  `custom_components/alarmageddon/`.
- `hacs.json` im Root mit `name`, `render_readme`, ehrlicher Mindestversion
  `homeassistant`.
- `manifest.json` mit `domain`, `name`, `version`, `documentation`,
  `issue_tracker`, `codeowners`, `config_flow`, `iot_class`,
  `integration_type`, `requirements`, `dependencies`/`after_dependencies`
  für jede importierte Integration.
- Brand-Bilder lokal unter `custom_components/alarmageddon/brand/`
  (`icon.png` 256 × 256, `icon@2x.png`, `logo.png`, `logo@2x.png`, Test
  der Masse), optional PR an home-assistant/brands.
- GitHub: Beschreibung, Topics und Issues sind gesetzt (geprüft 2026-11-08:
  `hacs`, `hacs-integration`, `home-assistant`, `homeassistant`,
  `integration`, `marketplace`; Lizenz MIT). Die HACS-Action prüft das mit.
- Actions `validate.yml` (HACS-Action und hassfest) und `tests.yml` müssen
  grün sein; Actions mit fester Commit-Version.
- Docker-Images der Prüfungen (HACS-Action, hassfest) laufen mit festem Digest direkt in `validate.yml` (Review 2026-12-14, DOCS-14), nie
  über ein Tag wie `main` oder `latest`; nachführen mit dem Digest aus der Registry, danach die CI ansehen (`tests/test_workflows.py`).
- Releases als GitHub-Release mit Tag (siehe "Git und Releases" in `CLAUDE.md`).

## Quality Scale (seit 1.183.1, Wunsch des Nutzers 2026-12-08)

- **Verbindliche Vorgabe (Entscheid des Nutzers 2026-12-08):** alles, was neu entwickelt oder geändert wird, hält die Regeln der Integration Quality Scale
  von Home Assistant ein (Bronze bis Gold, soweit eine Regel auf Alarmageddon zutrifft). **Lässt sich eine Abweichung nicht vermeiden, wird sie vorher mit
  dem Nutzer abgesprochen**: Regel, Grund, Auswirkung, Empfehlung; erst nach seiner Bestätigung umsetzen und in `quality_scale.yaml` begründen. Nie still
  eine Regel brechen oder eine erfüllte Regel auf `todo` oder `exempt` setzen.
- **Immer wieder neu prüfen:** bei jeder funktionalen Änderung die betroffenen Regeln prüfen (neue Entität: `translation_key`, Symbol in `icons.json`,
  Geräteklasse, Kategorie; neuer Dienst: Anmeldung in `async_setup`, übersetzte Fehler, Symbol, Doku; neue Einstellung im Dialog: `data_description`, Doku;
  neues Modul: Tests über 95 %; neue Ablage oder Datei: Abschnitt "Alarmageddon entfernen" im Handbuch). Beim Anheben der aktuellen Testumgebung
  (`requirements_test_current.txt`) die Regelliste mit `ALL_RULES` in hassfest vergleichen (`RULES` im Test) und die Bewertung in `quality_scale.yaml`
  durchgehen.
- `custom_components/alarmageddon/quality_scale.yaml` ist die Selbsteinschätzung nach der Integration Quality Scale von Home Assistant: alle Regeln wie
  `ALL_RULES` in `script/hassfest/quality_scale.py`, je Regel `done`, `todo` oder `exempt`, Ausnahmen und offene Regeln mit Begründung. Keine Stufe im
  Manifest (eine Stufe vergibt nur Home Assistant). hassfest prüft die Datei nur im Kern; `tests/test_quality_scale.py` prüft Vollständigkeit, Werte und
  einige Angaben am Code. Wer eine Regel berührt (Symbole, Ausnahmen, Dienste, Doku, Dialoge), führt die Datei nach; kommt in hassfest eine Regel dazu,
  `RULES` im Test und die Datei ergänzen.
- Symbole von Entitäten stehen in `icons.json` über `translation_key`, nie `_attr_icon` oder eine Eigenschaft `icon` (Test).
- Testabdeckung: die CI misst sie je Modul (`pytest --cov`, `scripts/coverage_report.py`) und warnt bei 95 % oder weniger (kein Fehler, Entscheid des
  Nutzers 2026-12-08: zuerst nur messen). Jedes Modul bleibt über 95 %; neuer Code bringt seine Tests mit, eine Warnung wird im selben Zug behoben.
- Symbole von Diensten ebenso in `icons.json` (jeder Dienst aus `services.yaml`, Test). Eine erfüllte Doku-Regel nennt ihren Abschnitt im Handbuch, der Test
  sucht ihn in beiden Sprachen (`test_documented_rules_point_to_both_manuals`); wer einen solchen Abschnitt umbenennt, passt den Test an.
- Entschieden (2026-12-08): `reconfiguration-flow`, `entity-disabled-by-default` und `strict-typing` werden nicht umgesetzt; sie bleiben `todo` mit diesem Vermerk
  in `quality_scale.yaml`. Neu bewerten nur auf Wunsch des Nutzers oder wenn eine neue Entität oder Funktion die Regel berührt.
