# Teil-Review `static` (Stand main, Commit ea9bdb5)

## 1. Gelesen

| Datei | Zeilen | vollständig |
| --- | --- | --- |
| custom_components/alarmageddon/panel/styles.js | 3631 | ja (Zeilen 1–3631; das erzeugte CSS zusätzlich per `import` ausgewertet, 362 960 Zeichen) |
| custom_components/alarmageddon/panel/strings.js | 6557 | ja (EN 1–3276, DE 3277–6544, Funktionen 6545–6557) |
| custom_components/alarmageddon/strings.json | 166 | ja |
| custom_components/alarmageddon/translations/en.json | 166 | ja (byte-gleich mit strings.json, `cmp`) |
| custom_components/alarmageddon/translations/de.json | 166 | ja |
| custom_components/alarmageddon/services.yaml | 11 | ja |
| custom_components/alarmageddon/icons.json | 14 | ja |
| custom_components/alarmageddon/manifest.json | 28 | ja |
| custom_components/alarmageddon/quality_scale.yaml | 160 | ja |
| hacs.json | 5 | ja |
| brand/ (icon.png 256×256, icon@2x.png 512×512, logo.png 256×295, logo@2x.png 512×590, alle RGBA) | – | nur Masse (wie beauftragt) |
| config_flow.py | 177 | ja (zur Prüfung der Übersetzungsschlüssel) |
| CLAUDE.md, docs/REVIEW-2026-11-17.md Abschnitt 4, docs/LEARNINGS.md (Anfang, Abschnitt Release/HACS) | – | CLAUDE.md ganz, LEARNINGS überflogen |

Querschnittlich per Skript (in der Kopie `$D/repo`, Werkzeuge unter `$D/tools`): alle `panel/*.js` und `panel.html` (Nutzer von Texten und
CSS-Klassen), alle `*.py` der Integration (vulture, AST, Konstanten), `tests/`, `tests/panel/` (Nutzung in Tests und Nachbau). Gegen
Home Assistant geprüft: installiertes 2026.2.3, Quelltext 2024.12.0 (Wheel entpackt), `script/hassfest/{icons,manifest,services,translations,
quality_scale}.py` von `dev` (gelesen bzw. gezielt durchsucht; `config_flow.py`, `dependencies.py`, `brand.py` nur geladen, nicht geöffnet),
`helpers/service.py` der Tags 2025.1.0, 2025.5.0, 2025.9.0 (HTTP 200 belegt) und 2025.10.0.

## 2. Befunde

### STATIC-1 Mindestversion in hacs.json ist falsch: unter Home Assistant 2025.10 lädt Alarmageddon gar nicht
- Datei: `hacs.json:4` (`"homeassistant": "2024.12.0"`), `__init__.py:109`, `README.md:14`, `README.de.md:14` (Abzeichen "2024.12+")
- Kategorie: Kompatibilität (HACS-Regel "ehrliche Mindestversion", CLAUDE.md › HACS)
- Priorität: **P1** (wer Home Assistant 2024.12 bis 2025.9 hat, kann installieren, aber die ganze Integration startet nicht: keine
  Alarmanlage, kein Alarm)
- Status: **bestätigt**
- Befund: `async_setup` ruft `service.async_register_platform_entity_service(...)` auf. Diese Funktion gibt es in `homeassistant/helpers/service.py`
  erst ab 2025.10.0. Belegt: im entpackten Wheel 2024.12.0 fehlt sie; `helpers/service.py` der Tags 2025.1.0, 2025.5.0 und 2025.9.0 per
  raw.githubusercontent.com geladen (HTTP 200, 38–44 KB, `async_register_entity_service` vorhanden) ohne die Funktion; 2025.10.0 mit ihr.
  Weitere Brüche gegenüber 2024.12.0 habe ich nicht gefunden: geprüft wurden nur Attributzugriffe über Modul-Aliasse (`er.`, `dr.`, `ar.`,
  `ir.`, `frontend.`, `panel_custom.`, `selector.`, `cv.`, `bluetooth.`, `legacy.`, `dt_util.`, `hass.http/services/config_entries.`) per
  Namenssuche im Quelltext; `from … import`-Namen, Signaturen und Schlüsselwortargumente sind **nicht** geprüft. Getestet wird nur gegen
  2026.2.3 und 2026.10.4.
- Nachweis (Probetest in der Kopie, `tests/test_probe_static_min_version.py`):
  ```python
  async def test_setup_without_platform_entity_service_helper(hass, monkeypatch):
      monkeypatch.delattr(service, "async_register_platform_entity_service")   # Zustand von 2024.12 bis 2025.9
      ok = await async_setup_component(hass, DOMAIN, {})
      assert ok is False
  ```
  Ausgabe: `AttributeError: module 'homeassistant.helpers.service' has no attribute 'async_register_platform_entity_service'.
  Did you mean: 'async_register_entity_service'?` · `async_setup_component -> False` · `1 passed`.
- Auswirkung: HACS bietet die Version Nutzern ab 2024.12 an; dort meldet Home Assistant nur "Setup failed". Gerade bei einer Alarmanlage
  ist ein stilles Nichtladen nach einem Update heikel.
- Empfehlung: (a) `hacs.json` auf die tiefste getestete Version setzen (`"2026.2.0"`, Testumgebung 2026.2.3), Abzeichen in beiden README
  nachführen; ehrlich und ohne Code. (b) Alternativ mindestens `"2025.10.0"`; dann wäre 2025.10 bis 2026.1 ungetestet. (c) Rückfall auf
  `entity_platform`-Registrierung für ältere Versionen ist möglich, widerspricht aber dem Entscheid "action-setup" und bliebe ungetestet.
  Empfehlung (a); zusätzlich ein Test, der `hacs.json` mit der `homeassistant`-Version in `requirements_test.txt` vergleicht. Aufwand klein.
- Verhalten/Optik: ja (HACS bietet das Update auf älteren HA-Versionen nicht mehr an; Abzeichen zeigt eine andere Zahl).
- Sofort umsetzbar? **Nein** (ändert, wer installieren kann; mit dem Nutzer absprechen). Danach entfällt auch STATIC-10.

### STATIC-2 Texte behaupten, Protokoll und Aufzeichnungen seien nicht im Backup (seit 1.121.0/1.150.0 falsch)
- Dateien: `panel/strings.js:1943` `rsBackupHint`, `:1947` `rsClearLogNote`, `:1978` `delBackupHint`, `:2526` `hlSvKeep`; DE `:5211`,
  `:5215`, `:5246`, `:5794`
- Kategorie: Altlast / Korrektheit der Bedienung (auch Datenschutz-Aussage)
- Priorität: **P2**
- Status: **bestätigt**
- Befund: "Codes, log and recordings are not included" (Zurücksetzen), fett mit Warnsymbol "The log is not part of a backup."
  (`alarmageddon-panel.js:1968`, im Dialog Zurücksetzen direkt unter dem Schalter "Auch Protokoll und Aufzeichnungen löschen"),
  "Codes, log and recordings are not part of it" (Löschen), "The log is not part of backups" (Protokoll der HealthCheck-Dienste).
  Tatsächlich: `backup._create_backup` → `async_export(hass, version)` mit `include_log=True` (`backup.py:785`, `:90–100`, Kommentar 784:
  "Auch automatische Backups tragen Protokoll, Alarme und Verlauf"), `backup_history.py:57` exportiert `healthlog`. Der Dialog selbst zeigt
  daneben `bkAboutText` mit "The log and the alarms with their recordings" und "The log of the HealthCheck services" – der Nutzer sieht
  im selben Fenster zwei widersprüchliche Aussagen.
- Auswirkung: Wer vor dem Zurücksetzen/Löschen ein Backup macht, glaubt, das Protokoll sei unwiederbringlich weg, und weiss nicht, dass die
  heruntergeladene Datei Protokoll und Alarme (mit Sensornamen und Zeiten) enthält.
- Empfehlung: Texte anpassen, z. B. `rsBackupHint` "Uses one of the 10 backup places. Codes are not included; the log and the recordings are."
  / "Belegt einen von 10 Plätzen. Ohne Codes; Protokoll und Aufzeichnungen sind dabei.", `rsClearLogNote` entfernen oder ersetzen durch
  "The backup made first keeps the log." / "Das Backup, das vorher entsteht, behält das Protokoll.", `delBackupHint` analog, `hlSvKeep`
  letzter Satz "It is part of backups and is removed with the service." / "Es ist im Backup und verschwindet mit dem Dienst." Aufwand klein;
  ein Test, der in `strings.js` nach "not part of a backup"/"nicht im Backup" für Protokoll sucht, hält es fest.
- Verhalten/Optik: ja (sichtbarer Text).
- Sofort umsetzbar? Nein (sichtbare Änderung im Panel), aber reine Textkorrektur ohne Risiko.

### STATIC-3 Fehlende Panel-Texte für zwei Teile des Selbsttests; Push und Reparaturen zeigen interne Schlüssel
- Dateien: `__init__.py:376,380` (Teile `recipient_groups`, `delivery` an `_isolated`), `panel/selftest.js:292,300` (`stPart_${p.part}`),
  `panel/strings.js:2289–2297` (nur 9 `stPart_*`), `selftest.py:107` (`PARTS`, 9 Einträge, ungenutzt), `selftest.py:813–815`
  (`part=problem.get("part")` roh in `st_start_failed`), `notify.py:171,311`
- Kategorie: Altlast / Fehler in der Anzeige
- Priorität: **P3**
- Status: **bestätigt**
- Befund: Scheitert der Start der Empfängergruppen oder der Empfangsprüfung, meldet `_isolated` `start_failed` mit `part="recipient_groups"`
  bzw. `"delivery"`. Das Panel übersetzt `stPart_<part>`; die Schlüssel fehlen, `translate` gibt den Schlüssel selbst zurück:
  ```
  node: translate('de','stPart_delivery') -> "stPart_delivery"
        translate('en','stT_start_failed',{part: ...}) -> "stPart_delivery did not start"
  ```
  Die Suite `selftest-e2e.mjs:28,32` prüft nur die 9 alten Teile. Unabhängig davon setzen Push-Meldung und Reparatur (`selftest.line`)
  für **jeden** Teil den internen Namen ein ("Haus: a part could not start (auto_backup)" / "ein Teil konnte nicht starten (auto_backup)").
  `selftest.PARTS` ist eine veraltete, nirgends genutzte Kopie der Liste.
- Empfehlung: `stPart_recipient_groups` ("Recipient groups"/"Empfängergruppen") und `stPart_delivery` ("Reception check"/"Empfangsprüfung")
  ergänzen; `PARTS` entweder löschen oder als einzige Quelle nutzen (Test: jeder `part` in `__init__.py` steht in `PARTS` und hat
  `stPart_`-Text in EN/DE); in `selftest.line` den Teil über eine Tabelle in `notify.TEXTS` übersetzen. Aufwand klein.
- Verhalten/Optik: ja (Text im Fehlerfall).
- Sofort umsetzbar? Die zwei Schlüssel: nein nach Regel (b) (sichtbar, wenn auch nur im Fehlerfall), aber unkritisch. `PARTS` löschen: ja (siehe STATIC-9).

### STATIC-4 Texte zum Plan nennen Orange für Bewegung (seit 1.136.0 Akzentfarbe)
- Dateien: `panel/strings.js:2823` `plOptRoomsHint` "Orange for motion or an open door, red for an alarm", `:2827` `plOptGlowHint`
  "… stays orange for the chosen time"; DE `:6091`, `:6095`
- Kategorie: Altlast (Text widerspricht Entscheid 1.135.0/1.136.0: "Orange gehört wie überall der Wartung", Bewegung = `--ag-motion`)
- Priorität: **P3** · Status: **bestätigt** (`styles.js:2888` `.ag-pl-room.warn` nutzt `--ag-motion`)
- Empfehlung: "In the accent colour for motion or an open door, red for an alarm" / "In der Akzentfarbe bei Bewegung oder offener Tür,
  rot beim Alarm"; "… stays lit …" / "… bleibt … eingefärbt". Verhalten/Optik: ja (Text). Sofort: nein (sichtbar).

### STATIC-5 Einzelne falsche oder regelwidrige Texte
- Kategorie: Altlast/Text · Priorität **P3** · Status **bestätigt**
  - `strings.js:608` EN `monRecipientsHint`: "(Settings › Notifications)" – das Panel hat keinen Reiter "Settings"; DE sagt korrekt
    "Konfiguration › Meldungen". Vorschlag "(Configuration › Notifications)".
  - `strings.js:3805` DE `rtSafetyTextArm`: "während die Anlage schon läuft (Schärfe läuft, scharf, …)" – "Schärfe läuft" ist kein Deutsch;
    gemeint ist "Ausgangsverzögerung". Vorschlag "(Ausgangsverzögerung, scharf, Eingangsverzögerung oder Alarm)".
  - `strings.js:153/3425` `viewNamesOn`: Beispiel "Hue Motion Basement" / "Hue Motion Keller" – Herstellername in einem Nutzertext
    (Vorgabe 2026-11-14 "Herstellernamen … nicht in Texten"). Vorschlag "Motion sensor Basement - Motion".
  - DE uneinheitlich für Schlösser: `rtSt_locked/unlocked/jammed` "abgeschlossen/aufgeschlossen/blockiert" (`:4072–4074`) gegenüber
    "verriegelt/entriegelt/klemmt" überall sonst (`lockLocked`, `monSt_*`, `svEv*`, `actLock`).
  - `styles.js:2214` Kommentar "Sechs Knöpfe (mit "Alarm senden")" – den Knopf gibt es seit 1.77.0 nicht mehr.
- Verhalten/Optik: ja (Texte), Kommentar nein. Sofort: nur der Kommentar.

### STATIC-6 Tote Panel-Texte (24 Schlüssel, je EN und DE)
- Datei: `panel/strings.js`
- Kategorie: Altlast · Priorität **P3** · Status **bestätigt**
- Methode: Alle 3249 Schlüssel gegen alle Bezeichner in `panel/*.js` (ohne strings.js) und `panel.html`; 561 ohne wörtlichen Treffer, davon
  alle Familien mit dynamisch gebildeten Schlüsseln (`stT_${code}`, `${key}Short`, `${key}Hint`, `wf${part}…`, `fldDelay${part}…`,
  `monSt_${state}_${kind}`, `dlAgainTip${n}`, `plGlow_${v}` usw.) von Hand gegen ihre Wertelisten abgeglichen. Übrig bleiben ohne jeden
  Nutzer im Panel, in `tests/`, `tests/panel/` und im Nachbau:
  `optOpenOk`, `optOpenOkHint` (seit 1.87.0 "optMustClose" mit `invert`), `mon_remind` (`_num` nur noch mit "margin", `monitor.js:709`),
  `dlRes_ok` (nur `dlRes_failed`/`dlRes_na`, `delivery.js:342`), `dlLeg_ok`, `dlLeg_later`, `dlLeg_failed`, `dlLeg_na` (Legende nutzt
  `dlLegS1…`), `dlTruncated`, `dlCopyName`, `dlCopyId`, `bkAutoSaved`, `invalidHours`, `hoursUnit`, `ntRecipientsShort` (kein Schlüssel
  `ntRecipients`), `wzNoSensors`, `wzResume` (nur `wzResumeShort`), `acc_orange`, `acc_red`, `acc_graphite` (`common.js:228` ACCENTS ohne sie,
  `websocket_api.py:2165` liefert ausgemusterte Akzente als "ha"), `plToolSensor`, `plToolRect`, `plToolPoly` (Werkzeuge seit 1.166.0
  `plToolSelect/Place/Draw`), `plViewKeepTip`.
- Nicht tot (zur Abgrenzung): `hlBy_alarm`, `hcStAlarmSent`, `hlEvAlarm`, `hlEvTestAlarm` (gespeicherte Protokolle bis ein Jahr aus der Zeit
  vor 1.77.0), `sch*`, `evScheduleSkipped*` (alte Protokolleinträge).
- Empfehlung: die 24 Schlüssel in beiden Sprachen löschen; `test_panel_uses_only_known_strings` um die Gegenrichtung ergänzen (Liste
  erlaubter dynamischer Präfixe). Aufwand klein.
- Gegenprobe Tests/Nachbau nach Präfix (`acc_`, `dlRes_`, `dlLeg_`, `plTool`, …): einziger Treffer `tests/test_panel_icons.py:62`
  (`"plToolSelect"`, bleibt).
- Verhalten/Optik: nein. **Sofort umsetzbar: ja.** Patch: `$D/patch_static_strings.diff` (24 Schlüssel × 2 Sprachen = 48 Zeilen entfernt,
  in der Kopie angewandt). Geprüft in der Kopie: `node --input-type=module --check` für strings.js ok; `pytest tests/test_translations.py
  tests/test_panel_icons.py tests/test_panel_preload.py` (Teil des Laufs unten) grün.

### STATIC-7 Tote CSS-Regeln
- Datei: `panel/styles.js`
- Kategorie: Altlast · Priorität **P3** · Status **bestätigt**
- Methode: 1358 Klassen aus den Selektoren des erzeugten CSS gegen alle Token in `panel/*.js`/`panel.html`, dynamisch gebildete Klassen
  (`k-${kind}`, `ag-tint-${tone}`, `a-${anchor}`, `z-${size}`, `t-${tool}`, `mon-${kind}`, `ag-armed-${…}`, `ag-wf-mon-${zone}`,
  `ag-grp-th-${k}`) von Hand geprüft; dazu alle Attributselektoren `[data-x="y"]`. Ohne Nutzer:
  - `.ag-actrow` (`:1288–1289`), `.ag-dl-stic` (`:2676`), `.ag-pl-gridline` (`:2951`), `.ag-pl-keeprow` samt 7 Regeln (`:3212–3219`,
    Info-Knopf gibt es seit 1.139.0 nicht mehr), `.ag-pl-m3kind` (`:3146–3148`), `.ag-pl-m3map` (`:3081–3082`), `.ag-subh` (`:621`, `:1352`;
    `icons-e2e.mjs:57` prüft nur, dass es sie nicht gibt), `.hl-band` (Teil von `:1750–1751`; `hclog-e2e.mjs:93` prüft `band === 0` –
    diese Prüfung ist damit wirkungslos), `.ag-mon-timesel` (Teil von `:1881`);
  - `[data-hc="test-alarm"]`, `[data-sv="test-alarm"]` (`:734–735`): der Knopf "Alarm senden" wurde in 1.77.0 entfernt.
- Empfehlung: Regeln bzw. Selektorteile entfernen; in `hclog-e2e.mjs` die Prüfung auf `rect.hl-band` streichen oder durch eine echte ersetzen.
- Verhalten/Optik: nein. **Sofort umsetzbar: ja.** Patch: Teil `panel/styles.js` in `$D/patch_static_code.diff` (in der Kopie angewandt,
  inkl. des verwaisten Kommentars über `.ag-actrow`). Geprüft in der Kopie: Syntax ok; Panel-Suiten `hclog` (230 bestanden), `icons` (116
  bestanden) sowie `planview`, `plan3d`, `delivery`, `healthcheck`, `accent` (Ergebnis siehe Abschnitt 4). Ergänzend empfohlen: ein
  Skript-Test "jede Klasse in styles.js hat einen Nutzer" mit Liste der dynamischen Präfixe.

### STATIC-8 Undefinierte CSS-Variablen mit festen Rückfallfarben
- Datei: `panel/styles.js:2578` (`--ag-text-2`), `:2582` (`--ag-warn`, 2×), `:2606`, `:2631`, `:2665` (`--ag-danger`), `:2637`, `:2700`
  (`--ag-border`), `:2686` (`--ag-surface`)
- Kategorie: Wartbarkeit / Design · Priorität **P3** · Status **bestätigt** (Code; Auswirkung im Bild nicht angesehen)
- Befund: Die Variablen werden nirgends definiert (Skript: `var(--x)` im CSS gegen alle `--x:` und `setProperty` im Panel). Es greift
  immer die feste Rückfallfarbe: `.ag-dl-pt { stroke: var(--ag-surface, #fff) }` zeichnet auch im dunklen Design weisse Ringe um die
  Punkte der Grafik der Empfangsprüfung (statt `--ag-card`); `.ag-grp-badge.warn` nimmt festes `#e69500/#b26a00` statt `--ag-warning(-text)`;
  `--ag-danger` ignoriert eine Fehlerfarbe des Themes. Zusätzlich setzt `:2606` eine allgemeine Regel `.ag-running` mit anderer Animation
  (`ag-dl-pulse`) als die zentrale Regel `:738` (gilt dort nur wegen höherer Spezifität nicht) – zwei Fassungen des laufenden Play-Knopfs.
- Empfehlung: durch `--ag-text2`, `--ag-warning`/`--ag-warning-text`, `--ag-error`, `--ag-divider`, `--ag-card` ersetzen; `:2606` löschen,
  wenn kein Element ausser `.ag-btn`/`.ag-iconbtn` `ag-running` trägt (zu prüfen). Verhalten/Optik: ja, leicht (Farben im dunklen Design
  bzw. bei Themes). Sofort: nein (sichtbar).

### STATIC-9 Toter oder nur von Tests genutzter Python-Code
- Kategorie: Altlast · Priorität **P3** · Status **bestätigt** (vulture 60 % + AST-Zählung + grep über Integration, Tests, Skripte)
  - `controller.py:671` `async_remove_state` – kein Aufrufer.
  - `plans.py:210` `mime_of` – kein Aufrufer.
  - `selftest.py:107` `PARTS` – kein Nutzer, veraltet (siehe STATIC-3).
  - `delivery.py:396` Parameter `group_name` von `_check_member` – nie gelesen (einziger Aufruf `:320`).
  - `monitor.py:219,257,307` `self._started` – nur geschrieben; gelesen nur in `tests/test_monitor_incidents.py:318`.
  - `delivery_schedule.py:285` `round_seconds` – nur von `tests/test_delivery_schedule.py:121–126` genutzt (Wrapper um `_auto_round`).
  - Kein toter Code: `CONFIG_SCHEMA`, Plattform-Hooks, Properties der Entitäten, `requires_auth`, `post` der Views, `sound_loop._custom_unit`
    Parameter `modified` (Schlüssel des `lru_cache`, gewollt).
  - Konstanten in `const.py`: alle 342 werden genutzt; `OPEN_BLOCK/OPEN_BYPASS/OPEN_SENSOR_MODES`, `SCHEDULE_OFF/SCHEDULE_ACTIONS` nur von
    Lesepfaden für Optionen bis 0.31.0 bzw. Zeitpläne bis 1.43 (`schemas.py:437,616`, `__init__._migrate_open_sensors`) – gewollte
    Übernahme alter Daten, kein Befund.
- Empfehlung: `async_remove_state`, `mime_of`, `PARTS` löschen; `group_name` aus Signatur und Aufruf entfernen; `_started` entweder lesen
  oder samt Testzeile streichen; `round_seconds` als Testhilfe kennzeichnen oder Test auf `_auto_round` umstellen.
- Verhalten/Optik: nein. **Sofort umsetzbar: ja** für `mime_of`, `PARTS`, `group_name` (keine Umbauten in den geschützten Dateien).
  `group_name` ändert die Signatur; `tests/test_delivery.py:383–386` ruft `_check_member` positional über eine Attrappe auf und wird im
  selben Patch angepasst. Patch: `$D/patch_static_code.diff` (plans.py, selftest.py, delivery.py, tests/test_delivery.py). Geprüft in der
  Kopie: `pytest tests/test_delivery.py tests/test_delivery_api.py tests/test_plans.py tests/test_selftest.py tests/test_translations.py
  tests/test_panel_icons.py tests/test_panel_preload.py` → **633 passed in 40.8 s**; `scripts/mutation_check.check_patterns` über alle 1022
  Zeilen → keine "FEHLT"/"MEHRDEUTIG" (kein Muster berührt die geänderten Stellen). `async_remove_state` (controller.py), `_started` und
  `round_seconds` (von Tests gelesen): **nein, Patch offen**.

### STATIC-10 Kompatibilitätscode für Versionen unter der Mindestversion
- Datei: `delivery.py:441` `getattr(ha_const, "EVENT_STATE_REPORTED", None)`
- Kategorie: Altlast · Priorität **P3** · Status **bestätigt**
- Befund: `EVENT_STATE_REPORTED` ist in 2024.12.0 vorhanden (`const.py:329` des Wheels) und damit in jeder heute möglichen
  Mindestversion; der Rückfall ist tot. Gleiche Art: `battery_guard.py:131` `getattr(state, "last_reported", None)` (`State.last_reported`
  in 2024.12.0 vorhanden, `core.py:1772`); dort könnte der `getattr` aber auch Testattrappen ohne Attribut dienen – nicht geändert.
  Sonst kein Versionsvergleich, kein `AwesomeVersion`; das einzige `except ImportError` (`custom_sounds.py:181`) steht im Skript des
  Wandler-Unterprozesses für das optionale `av` (PyAV), nicht für HA. `devices.py:101–143` (`config_entry_id`/`config_entries`,
  `async_get_available_entity_id`) und `panel.py:164` (`handle_safe_area`) sind Brücken nach **oben** (neuere HA) und begründet.
- Empfehlung: `from homeassistant.const import EVENT_STATE_REPORTED` und direkt nutzen. Verhalten: nein. **Sofort umsetzbar: ja.** Patch:
  Teil `delivery.py` in `$D/patch_static_code.diff`; `scripts/mutation_check.py` hat kein Muster auf diese Zeilen (geprüft); Tests wie bei
  STATIC-9 grün (633 passed).

### STATIC-11 Wartbarkeit in styles.js
- Kategorie: Wartbarkeit · Priorität **P3** · Status **bestätigt** (Code), Auswirkung jeweils keine bis gering
  - `.ag-origin` zweimal mit widersprüchlichen Werten (`:630` `inline-flex`, 11.5 px, `margin-top: 4px`; `:1338` `block`, 12 px, 2 px) –
    die zweite gewinnt, die erste ist halb tot; ebenso `.ag-origin.own`.
  - `:1819–1820` `.ag-tabs > button > svg` 18 px / `gap: 7px` werden von `:1823–1824` (24 px / 4 px) vollständig überschrieben.
  - `.ag-warntext` (`:1016`) und `.ag-delnote` (`:1472`) identisch (Kommentar erklärt die Trennung, gewollt).
  - `--pl-side` hat zwei Bedeutungen: Breite der Seitenleiste im Editor (`:3275`, `planedit.js:1133`) und seitliche Fläche der Ansicht
    (`:2780`). Heute ohne Überschneidung (Editor enthält kein `.ag-pl-view`), aber anfällig.
  - `:1318` `.ag-egg.full .ag-egg-pop` nutzt `env(safe-area-inset-top)` direkt statt `var(--ag-st)` (im eigenen Panel setzt HA den Abstand
    als `--safe-area-inset-top`) – **Verdacht**, nicht am Gerät geprüft (Easter Egg, reine Zierde).
  - `WAVE_LAND` (`:35`): Parameter `deg` von `tf` ungenutzt.
- Empfehlung: bei Gelegenheit zusammenführen. Verhalten: nein (ausser Egg). Sofort: nein, Patch offen (nicht in der Kopie erprobt;
  `.ag-origin` braucht einen Blick auf die Seiten).

### STATIC-13 Weitere veraltete Texte (gleiche Art wie STATIC-2)
- Kategorie: Altlast / Text · Priorität **P3** · Status **bestätigt**
  - `aliasHint` (`strings.js:148`, DE `:3420`) "Notifications keep the name of the sensor" und `viewNamesAll` (`:155`, DE `:3427`)
    "… display names never do": seit 1.138.0 nennen Meldungen den Anzeigenamen (`devices.notify_name`, `devices.py:150–162`: Anzeigename,
    solange "Anzeigenamen verwenden" an ist). Der Text sagt das Gegenteil.
  - `errCodeLocked` (`:46`, DE `:3318`) "Try again in a minute": das Panel zeigt ihn bei Fehler `code_locked` (`alarmageddon-panel.js:2536`),
    die Sperre wächst aber bis 900 s (`CODE_LOCKOUT_STEPS = (60, 120, 240, 480, 900)`, `const.py:121`); der Server liefert die Sekunden,
    das Panel verwirft sie. Vorschlag: Platzhalter `{minutes}` wie in `evCodeLocked`.
  - `bkSettingsHint` (`:1168`, DE `:4438`) zählt "the floor plan" zu den gemeinsamen Einstellungen. Seit 1.137.0 kommt der Plan mit seiner
    Anlage zurück, unabhängig vom Schalter (`backup.py:338` `_restore_plan` mit `item["plan"]`); nur der gemeinsame Plan alter Backups
    (1.112.0–1.136.0) hängt am Schalter. Vorschlag: "… and the floor plan of backups before version 1.137".
- Verhalten/Optik: ja (Text). Sofort: nein.

### STATIC-12 Leistung: jede Dashboard-Karte legt das ganze Panel-CSS an (nicht beurteilbar)
- Dateien: `card.js:52`, `plancard.js:71` (`<style>${CSS}…</style>`, CSS 363 KB je Karte)
- Kategorie: Performance · Priorität **P2/P3** · Status **nicht beurteilbar** (nicht gemessen; Blink und WebKit teilen geparste Stylesheets
  gleichen Inhalts in Shadow Roots, der Aufwand könnte gering sein). Empfehlung: einmal messen (Dashboard mit 3 Karten, Companion App),
  bei Bedarf `adoptedStyleSheets` mit einem gemeinsamen `CSSStyleSheet` oder ein reduziertes Karten-CSS.

## 3. Geprüft und in Ordnung
- `strings.json` byte-gleich mit `translations/en.json`; DE mit denselben Schlüsseln und Platzhaltern; keine HTML, URLs, einfach
  quotierten Platzhalter, führende/abschliessende Leerzeichen (Regeln aus `hassfest/translations.py`); `data_description`-Schlüssel stehen
  in `data`; Schritt-Titel nicht gleich dem Integrationsnamen.
- Jeder Übersetzungsschlüssel hat einen Nutzer: Fehler `name_required/name_taken` (über `systems.new_system_name`), `entry_not_in_zone`,
  `code_missing`, `mode_active`; Entitäten `zone_*`, `ready_*` (f-String `binary_sensor.py:53,92`), `selftest`, `status`; alle 9
  Ausnahmen (jeder `_error("…")` in `controller.py` hat einen Schlüssel, keiner fehlt); Dienst `acknowledge`; Reparaturen `selftest`,
  `selftest_global`. Kein `raise` einer Bedienfehlermeldung ohne `translation_key`.
- `icons.json` (Format `{"service": …}` versteht schon 2024.12, `helpers/icon.py:24–42`), `manifest.json` gegen das Schema in
  `hassfest/manifest.py` (`dev`; `integration_type: device`, `iot_class: calculated`, keine `categories`/`connectivity` nötig für Custom),
  `services.yaml` gegen `hassfest/services.py:270–360` (Dienst mit Symbol, Name, Beschreibung, Feld mit Name/Beschreibung). Nicht geöffnet:
  `hassfest/config_flow.py`, `dependencies.py` (Abhängigkeiten deckt `tests/test_manifest.py` ab); `brand.py` betrifft nur Kern-Marken.
- `quality_scale.yaml`: genau die 54 Regeln von `ALL_RULES` in hassfest `dev`, keine fehlt, keine zu viel; Begründungen vorhanden;
  Angaben zu Symbolen, `PARALLEL_UPDATES`, Reparaturen (`system_not_loaded` entsteht in `check_global` mit `entry_id=None`,
  `selftest.py:490–492`, und landet so in `selftest_global`, `:834–836`) und Diagnose (`diagnostics.py:18–30` schwärzt `hash`, `salt`,
  `code`, `codes`, `url` u. a.) stimmen mit dem Code. `PARALLEL_UPDATES` nur über den bestehenden Test (`test_parallel_updates_in_every_platform`).
  `test-coverage: done` nicht nachgemessen (ganze Suite nicht gestartet).
- Brand-Bilder: Masse wie vorgeschrieben (icon 256², @2x 512², logo kürzeste Seite 256/512).
- Panel-Texte: EN/DE gleiche 3249 Schlüssel, keine doppelten Schlüssel im Objektliteral (JS würde sie still überschreiben), kein
  literal genutzter Schlüssel fehlt; dynamische Familien gegen die Werte des Servers geprüft (`upErr_`, `plErr_` mit Rückfall,
  `groupErr_`, `dlErr_`, `stT_` gegen `CONFIG_CODES`/`RUNTIME_CODES`, `stR_` gegen die Gründe in `selftest.py:178`, `hlBy_`, `p3Q_` gegen
  `plan3d.quality`) – bis auf STATIC-3 vollständig. `stI_<role>`: die Rollen kommen als Variable `role` in `_Collector.entity`
  (`selftest.py:170`); die Werte an den Aufrufstellen habe ich **nicht** gegen `stI_sensor/output/player/trigger/watch` abgeglichen.
- Zahlen in Texten gegen `const.py`: 30 s/8 MB/20 Töne, 64 MB Upload, 3/12 MB Planbilder, 4096 px/12 MP, 10 Backups, 20 Codes,
  Batterie 5–50 %, 15-Minuten-Wartung, HealthCheck-Aufbewahrung 24 h/30 d/1 Jahr/1000 – alle stimmen.
- Kein "ß"; "Backup" statt "Sicherung"; kein "Hash" in Nutzertexten (bestehende Tests).
- CSS: `env(safe-area-inset-bottom)` nur in `--ag-sb` (`:75`); alle unteren Fusszeilen am Handy mit `--ag-sbf`
  (`.ag-foot`, `.ag-dlg-btns`, `.ag-wz-foot`, `.ag-pl-foot`, `.ag-rp-foot`, Sensoransicht).
- Konstanten in `const.py` ohne Nutzer: keine.

## 4. Messungen
- Keine Laufzeitmessung. Probetest STATIC-1: `1 passed in 0.16s` (Python 3.13, HA 2026.2.3).
- Absicherung der "sofort"-Patches in der Kopie (alle Patches zusammen angewandt): pytest (7 Dateien) **633 passed in 40.8 s**;
  `check_patterns` der Mutationsprobe über 1022 Zeilen ohne Befund; Panel-Suiten (Port 8977, je eine Suite zugleich): `hclog` 230,
  `icons` 116, `accent` 92, `delivery` 428, `healthcheck` 200, `plan3d` 384, `planview` 335 Prüfungen, alle bestanden.
- Patches: `/tmp/claude-0/s/987606189313/scratchpad/review/static/patch_static_code.diff` (plans.py, selftest.py, delivery.py,
  tests/test_delivery.py, panel/styles.js) und `/tmp/claude-0/s/987606189313/scratchpad/review/static/patch_static_strings.diff`
  (panel/strings.js); nicht im Repository angewandt. Beim Übernehmen gilt der Ablauf aus CLAUDE.md (Version, `PANEL_VERSION` wegen
  geänderter Panel-Dateien, CHANGELOG EN/DE).
- Werkzeuge: `$D/tools/strkeys.py`, `strdyn.py` (Panel-Texte), `cssclasses.py` (CSS-Klassen), vulture 2.x in `$D/v`
  (`$D=/tmp/claude-0/s/987606189313/scratchpad/review/static`).
