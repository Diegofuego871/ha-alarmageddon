# Learnings

Übernommen aus Diegofuego871/ha-device-panel (Stand 2.210.0, 2026-11-08), das
seinerseits die Erfahrungen aus Diegofuego871/unifi_dynamic gesammelt hat.
Jede Regel hat dort einen echten Fehler oder Umweg gekostet. Datei- und
Funktionsnamen (`devices.py`, `_fetch`, `device-panel.js` …) beziehen sich auf
ha-device-panel; für Alarmageddon gilt das Prinzip, nicht der Name.

Neue Learnings aus Alarmageddon kommen in den Abschnitt "Alarmageddon"
zuoberst.

## Alarmageddon

- **HomeKit-Bridge und Alarmanlage (HA 2026.2, `homekit/type_security_systems.py`):** Apple Home bietet nur an, was
  `supported_features` meldet (ARM_HOME → "Zuhause", ARM_AWAY → "Abwesend", ARM_NIGHT → "Nacht"; "Aus" und "Alarm"
  immer). `arming` zeigt HomeKit als "Aus" mit Ziel "Abwesend", auch beim Scharfschalten auf "Anwesend"; darum für
  "Anwesend" und "Nacht" standardmässig keine Ausgangsverzögerung. `pending` steht in keiner Tabelle der Bridge:
  Apple Home zeigt weiter den vorigen Zustand ("scharf"). Ein Code kommt nur aus der HomeKit-Konfiguration
  (`entity_config` → `code`) oder aus dem Standardcode der Entität (Entitätseinstellungen von HA,
  `code_or_default_code` in der Basisklasse). Ändert sich `supported_features`, baut die Bridge das Zubehör neu.
- **HomeKit im Test:** Das echte Zubehör braucht die Pakete der Bridge (`requirements_test.txt`) und eine echte
  `AccessoryIIDStorage` (mit `MagicMock` scheitert die Vergabe der IIDs). Die Bridge übernimmt einen neuen Zustand
  eine Runde später: nach einer Kette (Sensor → Alarm → Bridge) ein zusätzliches `async_block_till_done()`.
- **Nicht gemeldete Funktion:** Ruft man einen Dienst auf, dessen Funktion die Entität nicht meldet (zum Beispiel
  `alarm_arm_night` ohne ARM_NIGHT), lehnt HA ihn selbst ab (`service_not_supported`); die Entität sieht den Aufruf nie.
- **Eigenschaften, die von Optionen abhängen:** `supported_features`, `code_format` und `code_arm_required` sind in
  der Basisklasse `cached_property`; als eigene `@property` überschreiben, sonst bleibt der erste Wert stehen.
- **Gleitende Kapsel nach Neuaufbau:** Eine neu gezeichnete Kapsel beginnt bei Breite 0 und gleitet sichtbar von links
  heran. Beim ersten Setzen die Übergangsanimation kurz abschalten (`transition: none`, Reflow, zurück), nur Wechsel gleiten.
- **Fenster und `setHtml` (2.12.1):** `_setHtml` vergleicht mit dem zuletzt geschriebenen HTML, nicht mit dem DOM. Getippte Werte stehen nur im Feld: ein Fenster, das mit identischem HTML wieder geöffnet wird, behielte sie. Darum vergisst jedes `<dialog>` beim Schliessen sein gemerktes HTML; nie wieder je Fenster von Hand `_lastHtml.delete` als einzige Absicherung.
- **Optimistische Änderung und `setHtml`:** Wer Klassen im DOM vorab umstellt (Kapsel sofort beim Antippen), muss nach
  einem Fehler den gemerkten Text verwerfen (`_lastHtml.delete`), sonst überspringt `setHtml` den Neuaufbau, weil der
  Text gleich ist, und die falsche Auswahl bleibt stehen. Gleiches beim Schliessen eines Dialogs (Ereignis `close`).
- **`innerText` und Grossbuchstaben:** `text-transform: uppercase` wirkt sich auf `innerText` aus ("LETZTE EREIGNISSE");
  in Tests ohne Gross-/Kleinschreibung vergleichen oder `textContent` nehmen.
- **Zustand setzen im Test behält keine Attribute:** `hass.states.async_set(entity, "on")` ohne Attribute entfernt
  die Geräteklasse. Logik, die die Sensorart aus dem Zustand liest (Voreinstellungen), greift dann nicht mehr; echte
  Sensoren behalten ihre Attribute. In Tests die bisherigen Attribute mitgeben (`open_sensor` in `test_sensor_options.py`).
- **Warten in einem Ablauf:** `asyncio.sleep` läuft in echter Zeit; im Test schiebt die eingefrorene Zeit
  (`freezer`, `async_fire_time_changed`) ihn nicht weiter. Warten deshalb über `async_call_later` mit einer
  `@callback`-Funktion und einem Future (`WorkflowRunner._sleep`). Lange laufende Abläufe als
  `hass.async_create_background_task` starten: `async_block_till_done` wartet sonst auf sie und der Test hängt.
- **Tags vor dem CHANGELOG prüfen, nicht erst vor dem Push:** 0.2.0 wurde veröffentlicht, während 0.3.0 entstand;
  der CHANGELOG markierte 0.2.0 kurz als "nicht veröffentlicht". Vor dem Schreiben eines neuen Abschnitts die Tags und
  Releases auf GitHub ansehen.
- **Recorder im Test:** Die Fixture `recorder_mock` muss vor `hass` aufgebaut werden; autouse-Fixtures, die `hass`
  anfordern (`skip_frontend`), stehen sonst davor und der Recorder bricht ab (`assert not hass_fixture_setup`). Lösung:
  eigene Testdatei, die diese Fixtures gleichnamig überschreibt und zuerst `recorder_db_url` anfordert
  (`tests/test_forecast_recorder.py`). Verlauf lesen mit `history.get_significant_states(...,
  significant_changes_only=False, minimal_response=True, no_attributes=True)` im Executor des Recorders; ab dem zweiten
  Eintrag kommen dann dicts statt `State`.
- **Regelmässige Prüfungen im Test:** Vorspulen (`advance`) löst auch `async_track_time_interval` aus. Ein Test, der
  danach selbst prüft, findet das Problem schon gemeldet; an den gesendeten Meldungen zählen, nicht am Rückgabewert.
- **Datei wählen im Panel:** Ein verstecktes `<input type="file">` hinter einem echten Knopf (Tastatur), die Wahl kommt
  über das Ereignis `input`; danach `value = ""`, damit dieselbe Datei noch einmal gewählt werden kann.
- **Eingefrorene Uhr und Zeitgeber der Anlage:** Wird die Anlage vor der Fixture `freezer` aufgebaut, haben ihre Zeitgeber
  die echte Monotonic-Uhr; friert `freezer` die Zeit danach auf die Wanduhr ein (viel grösser), gelten sie als fällig und
  feuern sofort. Tests mit `freezer` fordern ihn deshalb vor `entry` an (damals `test_update_check.py`; die Update-Funktion ist seit 0.28.0 entfernt, das Prinzip gilt). Folge im Test: eine
  Prüfung lief schon und der Zwischenspeicher blockierte die nächste.
- **Zwischenspeicher im Test:** Ein Aufruf, der Einstellungen setzt (damals `set_update`, seit 0.28.0 entfernt), prüft sofort und füllt den
  Zwischenspeicher; die Antwort der "GitHub"-Attrappe muss vorher stehen.
- **Kein Fehlalarm nach Neustart:** Sensoren kommen beim Start als "nicht verfügbar" und dann mit ihrem Zustand.
  Nur `off` → `on` zählt als Auslösung (`controller._on_sensor`), Tests in `test_alarm.py` und `test_restore.py`.
- **Zeitgeber und direkter Zustandswechsel (Code-Review 1.33.1):** Wird ein Zustand auch direkt gerufen (zweiter Sensor in der
  Eingangsverzögerung, Panik, "Immer aktiv" mitten in einer Verzögerung), muss der wartende Zeitgeber der Verzögerung
  abgebrochen werden; setzt man nur den Verweis auf `None`, schlägt er später noch einmal zu (Alarm bei deaktivierter
  Anlage, ein laufender Alarm wird still "scharf"). `controller._timer_spent(now)`: ohne Zeit (direkter Aufruf) abbrechen,
  mit Zeit (der Zeitgeber selbst) nur den Verweis löschen. Wer einen neuen Weg in einen Zustand baut, fragt: welcher Zeitgeber
  läuft noch, und wer bricht ihn ab? Tests in `tests/test_stale_timers.py`.
- **Mutationsprobe: ein Muster, eine Stelle:** `replace(old, new, 1)` traf bei mehreren Treffern die erste, nicht
  unbedingt die gemeinte (heute ersetzt die Probe mit `replace(old, new)` alle Treffer; das gilt nur für Zeilen in `ALL_PLACES`, sonst muss
  das Muster eindeutig sein). Die Probe meldet jetzt "MEHRDEUTIG", wenn ein Muster mehrfach vorkommt (ausser die Zeile steht in
  `ALL_PLACES`); ein Zeilenanfang (`"\n    if ..."`) macht ein Muster oft eindeutig. Nach einem Umbau meldet "FEHLT", dass das
  Muster nachzuführen ist; nie die Zeile löschen.
- **Tote Stellen findet man mit Werkzeugen, nicht beim Lesen:** ESLint mit `no-unused-vars` (`eslint -c <Konfiguration ausserhalb
  des Repos> panel/*.js`), ein Skript über den AST für Python (Namen ohne Verweis im Paket, Hooks von HA ausnehmen), ein Skript
  für CSS-Klassen, IDs und Attribute sowie für Panel-Texte; Schlüssel, die der Code aus Teilen bildet (`ntT_${kind}`,
  `${key}Short`, `wf${part}Add`), nie nur nach dem Wortlaut beurteilen.
- **Platzhalter in einem Durchgang:** Aufeinanderfolgendes `replace` ersetzt auch Platzhalter, die ein eingesetzter Wert
  selbst enthält (Anlage "Haus {sensor}"). Server (`notify.PLACEHOLDER`) und Vorschau im Panel (`actions.js _ntPreview`)
  ersetzen mit einem regulären Ausdruck in einem Durchgang; die Prüfung im Panel steht in `actions-e2e.mjs`.
- **Ein getippter Code bleibt nie im Fenster stehen:** Passwortfelder werden im gemeinsamen `close`-Zuhörer aller Fenster
  geleert (`alarmageddon-panel.js _initDialogs`), egal wie das Fenster schliesst. Prüfungen in `hardening-e2e.mjs` (Code
  hinzufügen) und `overview-e2e.mjs` (Code zum Scharf- und Deaktivieren).

## Aus ha-device-panel und unifi_dynamic

Erfahrungen aus über 60 Releases von Diegofuego871/unifi_dynamic. Jede Regel
hat dort einen echten Fehler oder Umweg gekostet.

### Home Assistant (Backend)

- **Termine nie als lambda (2.204.1):** `async_call_later`, `async_track_*` und `bus.async_listen` prüfen, ob das Ziel eine Koroutine
  oder mit `@callback` markiert ist (`get_hassjob_callable_job_type`, auch durch `functools.partial` hindurch). Alles andere, also auch eine
  einfache `lambda`, läuft als Executor-Job in einem Thread. Von dort wirft `hass.async_create_task` (und vieles mehr) einen RuntimeError.
  So blieb in der App "Updates" das nächste Update für immer auf "läuft". Regel: Ziel ist eine `@callback`-Methode, Argumente über
  `partial(self._methode, arg)`; die Methode nimmt den Zeitpunkt als letztes Argument (`_now: Any = None`).
- **Veraltete Eigenschaften nie in Schleifen lesen (1.31.1):** Seit HA 2026.10 meldet jedes
  Lesen von `DeviceEntry.config_entries` / `primary_config_entry` zur Laufzeit
  (`report_usage` untersucht den Aufrufstapel, rund 1 ms je Aufruf auf einem PC, auf einem
  Raspberry Pi ein Vielfaches). Das Panel las sie pro Gerät mehrfach je Abfrage (150 Geräte:
  rund 750 Lesezugriffe pro `list_devices`), alles im Event-Loop: Panel lud nicht, ganz HA
  träge. Regel: Geräte-Einträge nur über `compat.device_entry_ids()` lesen
  (`config_entry_id`, Rückfall für ältere HA); `tests/test_compat.py` prüft den Quelltext.
  Gleiches gilt für `device_registry.devices` als Abbildung (`.values()`, `.get()`): iterieren,
  Rückfall für ältere HA in `compat.registry_devices()`. Das Log von HA (Logger
  `homeassistant.helpers.frame`) nennt Datei und Zeile jeder Fundstelle.
  Vor jedem HA-Release die Entwickler-Blogs ("developers.home-assistant.io/blog") auf
  Veraltungen lesen, die Laufzeit-Meldungen auslösen.
- **Gesten und Neuzeichnen (2.0.1):** ersetzt `innerHTML` das Element, auf dem ein Finger liegt, kommen dessen `pointermove`/`pointerup` nur noch beim
  entfernten Element an (nicht am Shadow-Root, nicht am Fenster), solange der Zeiger nicht mit `setPointerCapture` an einem verbundenen Element hängt. Eine Geste,
  die erst nach einigen Pixeln festhält (damit ein Tipp ein Klick bleibt), braucht darum beides: kein Neuzeichnen bis dahin (`plan.js holdsRender`) und Mithören am
  Element unter dem Finger (`_swWatch`). Prüfen nur mit echten Fingern (CDP `Input.dispatchTouchEvent`), synthetische PointerEvents am Fenster zeigen es nie.
- **Seit 2.0.0 eigenes Panel** (`panel_custom` mit `embed_iframe` und `handle_safe_area`, ab Home Assistant 2026.9): ein iframe-Panel lässt Home Assistant seit 2026.8
  absichtlich über dem Home-Balken enden (`ha-panel-iframe`, `hass-subpage`), das lässt sich aus dem iframe nicht sauber ändern (1.189.2 versuchte es, wirkungslos).
  Das eigene Panel zeichnet seinen Menüknopf selbst (`hass-toggle-menu`) und hält die Abstände aus `--safe-area-inset-*` selbst frei. Für ältere Versionen bleibt:
- **Panel als eingebautes iframe-Panel** registrieren
  (`frontend.async_register_built_in_panel(component_name="iframe", …,
  require_admin=True)`), nicht als Custom Panel. HA rendert dann Kopfzeile,
  Menü-Knopf (mit Mitteilungs-Punkt) und Safe-Area selbst, das iframe hat eine
  feste Höhe. Custom-Panel-Varianten scheiterten an Sticky-Header, iOS-
  Safe-Area und Scrollen. `panel.html` holt `hass` aus dem Elternfenster und
  überträgt die Theme-Variablen (siehe `panel/panel.html`).
- **Cache-Buster:** `panel.html?v=PANEL_VERSION`, die Seite reicht `?v=` an
  alle JS-Importe weiter. Bei jeder Panel-Änderung erhöhen.
  Nie ein statisches `import ... from "./x.js"` in einem Modul (seit 1.101.0 Test `test_panel_preload.py`): es holt eine unversionierte zweite Kopie,
  die die App bis zu 31 Tage zwischenspeichert (Meldung des Nutzers: Symbol fehlte). Immer `const V = new URL(import.meta.url).search;` und `await import(`./x.js${V}`)`.
- **WebSocket-Befehle** statt REST: `websocket_api.websocket_command` +
  `require_admin`, einmal pro Instanz registrieren (Flag in `hass.data`).
  Jeden Befehl, der eine Config-Entry-ID annimmt, auf `entry.domain ==
  DOMAIN` prüfen.
- **Zahlen im Optionsdialog:** `NumberSelector` liefert Kommazahlen (`10.0`);
  vor dem Speichern in `int` umwandeln, damit Panel und Dialog dieselben
  Werte schreiben. `unit_of_measurement` nur setzen, wenn es eine Einheit
  gibt: Das Schema verlangt `str`, `None` scheitert. Ungültige Bereiche
  lehnt der Selektor selbst ab (`InvalidData`).
- **Deaktivierte Geräte:** `er.async_entries_for_device` lässt deaktivierte
  Entitäten weg; für ein deaktiviertes Gerät `include_disabled_entities=True`
  übergeben, sonst hat es keine Entitäten (Typ, Popup). Zustände gibt es für
  sie nicht.
- **Anhaltende Benachrichtigung:** `persistent_notification.async_create`
  mit fester ID ersetzt die Meldung; `async_register_callback` meldet
  `UpdateType.REMOVED`, wenn der Benutzer sie wegklickt. Sie lebt nur im
  Speicher: nach einem Neustart neu aufbauen. In `manifest.json` unter
  `dependencies` (wie unifi_dynamic).
- **Push in Tests:** `async_mock_service(hass, "notify", "handy")` liefert die
  Aufrufe; für "lehnt Zusatzdaten ab" einen eigenen Dienst registrieren, der
  bei `data` eine Ausnahme wirft.
- **Speichern:** `Store.async_delay_save` entprellt und verschiebt bei jedem
  Aufruf. Bei häufigen Änderungen wird im Betrieb nie geschrieben, nur beim
  Beenden. Immer `storage_util.PeriodicSaver` verwenden (schreibt spätestens
  nach `delay`). In Alarmageddon gibt es keinen `PeriodicSaver`: wo häufig gespeichert wird, gilt das Prinzip mit einem eigenen Zeitgeber
  (`healthcheck_log.py`, `recording.py`); jede neue Stelle mit `async_delay_save` und häufigen Änderungen prüfen (Review 2026-12-14, DOCS-9).
- **Recorder-Last:** Jede Zustands- oder Attributänderung ist eine Zeile in
  der Datenbank. Werte, die sich bei jedem Poll ändern (Zeitstempel, RSSI),
  stufen (z. B. 5 Minuten) oder als `_unrecorded_attributes` markieren.
  Verläufe im Panel aus eigenen Dateien, nicht aus dem Recorder.
- **"Keine Daten" ist nicht "offline":** HA-Neustarts und Ausfälle der
  Datenquelle als Lücke (None) speichern, nicht als Ausfall. Beim Start die
  Lücke seit dem letzten Lauf markieren.
- **Offene Blöcke abschliessen:** Laufende Aggregationsblöcke (5 Min./Stunde)
  bei jedem Durchgang für alle Schlüssel prüfen und abschliessen; sonst bleiben
  Werte verschwundener Objekte für immer "aktuell". Abfragen nach Zeitraum
  filtern, auch den laufenden Block.
- **Options-Änderungen:** Update-Listener nötig; nur bei Werten neu laden, die
  beim Setup eingefroren werden (Intervall, Zeitpläne), sonst frisch lesen.
- **Config-Flow:** Verbindungsdaten im Flow testen; `reconfigure` und
  `reauth` anbieten; Unique-ID sauber wählen (bei mehreren Instanzen).
- **Sprache serverseitig** (Push, Optionslisten): `hass.config.language`,
  Deutsch bei `de`/`de-*`, sonst Englisch. Keine festen deutschen Texte.
- **Dienste** brauchen Übersetzungen in `strings.json` (`services.<name>`),
  sonst erscheint in der englischen Oberfläche der Text aus `services.yaml`.
- **Geräte-Lookup** über eine zentrale Hilfsfunktion (API-Änderungen in HA
  2026.8: `async_get_device_by_identifier`).
- Mindestversion in `hacs.json` (`homeassistant`) ehrlich setzen und gegen
  die genutzten APIs prüfen.
- **Andere Integrationen importieren** (z. B. `homeassistant.components.zha`,
  `bluetooth`): hassfest verlangt sie in `dependencies` oder
  `after_dependencies`. Für "nutzen, wenn vorhanden" `after_dependencies`.
  Lokal läuft hassfest nicht, erst in der CI: Manifest bei neuen Importen
  selbst prüfen. Seit 1.40.0 prüft `tests/test_manifest.py` das (1.39.0 scheiterte in hassfest an `ffmpeg`).
- **Entitätsname:** Bei `has_entity_name` ohne eigenen Namen (`name` und
  `original_name` leer) heisst die Hauptentität wie das Gerät. Nicht auf
  `friendly_name` aus dem Zustand verlassen: der fehlt, wenn ein Zustand
  ohne Attribute gesetzt wurde.
- **HACS ohne stabiles Release:** Gibt es nur Vorabversionen und ist der
  Schalter "Pre-release" aus, nimmt HACS den neuesten Commit des
  Standard-Branches als "Version" (`display_available_version`) und meldet
  nach jedem Push ein Update. Auch installiert wird dann der Stand von
  `main`, kein Release. Abhilfe: ein stabiles Release (oder den Schalter
  einschalten).
- **GitHub `releases/latest`** antwortet mit 404, solange es nur
  Vorabversionen gibt. Das ist kein Fehler: dann gibt es eben keine stabile
  Version (`update_check.async_latest_release`; nur ha-device-panel, in Alarmageddon seit 0.28.0 entfernt).
- **Tests ohne Netz:** Die tägliche Versionsprüfung läuft auch beim
  Aufräumen von `hass` noch an (nur ha-device-panel; in Alarmageddon seit 0.28.0 entfernt). Der Patch auf `update_check._async_get_json`
  steht deshalb als erste autouse-Fixture in `tests/conftest.py` (vor allem,
  was `hass` startet), sonst ist er beim Aufräumen schon weg. Das Modul dort
  beim Sammeln importieren: später zeigt `custom_components` je nach
  Reihenfolge auf das Testpaket von HA.
- **Verfügbarkeitsprotokoll:** gleiche Regel wie die Liste verwenden
  (`device_status`), sonst widersprechen sich Liste und Verlauf. Beim Stoppen
  sofort "keine Daten" schreiben; beim Start die Lücke ab dem letzten
  Lebenszeichen. Im echten HA geprüft: Ausfall, Rückkehr, Neustart-Lücke.

- **`last_changed` überlebt keinen Neustart:** Nach dem Start haben alle
  Zustände `last_changed` = Zeitpunkt, an dem die Entität angelegt wurde.
  Wer daraus die Ausfalldauer liest, zeigt nach jedem Neustart die Zeit seit
  dem Start (Fehler bis 0.12.0). Dauer über Neustarts nur aus eigenen Daten
  (Protokoll: Beginn = erster Ausfall nach der letzten Beobachtung "online",
  Lücken ohne Daten beenden ihn nicht).
- **"Kurzer Aussetzer" ist nach dem Start kein Lebenszeichen:** Die Regel
  "unter der Schwelle gilt als online" machte jedes schon ausgefallene Gerät
  in den ersten Minuten nach dem Start online (last_changed = Start). Das
  Protokoll schrieb "online", die Meldung "wieder online" ging hinaus. Ein
  Zustand "alle Entitäten weg, noch unter der Schwelle" darf nichts
  schreiben (`devices.device_down_since`).
- **Neustart-Tests wie beim Hochfahren:** Im Test läuft HA schon; die erste
  Bewertung kam beim Einrichten, bevor die Meldungen zuhörten, und der
  Fehler blieb verborgen. `hass.set_state(CoreState.not_running)` vor dem
  Einrichten, danach `running` und `EVENT_HOMEASSISTANT_STARTED` feuern.
  Im echten HA: Testintegration mit Gerät, dessen Verfügbarkeit eine Datei
  steuert (siehe "Prüfung im echten Home Assistant").

- **Dateien beim Entfernen löschen, aber zuerst ausstehend schreiben:**
  `async_remove_entry` läuft nach dem Entladen. Ein mit `async_delay_save`
  geplantes Schreiben (Meldungen, Batterie: 1 s) legte die Datei nach dem
  Löschen neu an, weil `Store.async_remove` nur die eigene Instanz kennt.
  Darum beim Entladen sofort `async_save` (verwirft den Termin), dann im
  Entfernen mit neuen `Store`-Instanzen löschen und geladene Stände aus
  `hass.data` nehmen (sonst brächte ein neues Einrichten ohne Neustart sie
  zurück). Test: Unterbruch planen, entfernen, Zeit vorspulen, nichts da.
- Mehrere Zeiten pro Integration ("Ausgefallen nach"): jede Stelle, die die
  Schwelle brauchte (Erkennung, Liste, Ausfallbeginn, Nachfüllen aus dem
  Recorder), muss sie je Gerät holen (`options_api.offline_after_for`);
  ein globaler Wert, der an einer Stelle übrig bleibt, gibt widersprüchliche
  Status (Liste "ausgefallen", Protokoll "online"). Nicht überwachte Geräte
  gehören in `listed_devices`, nicht in `monitored_devices`.

- `ai_task` (Home Assistant ab 2025.8): `async_generate_data(hass, task_name=,
  entity_id=, instructions=)` liefert `.data` (Text ohne `structure`). Ohne
  `entity_id` gilt die Standard-Aufgabe; ist keine gesetzt, wirft es
  `HomeAssistantError("No entity_id provided and no preferred entity set")`.
  Import erst beim Aufruf, damit die Integration auch ohne ai_task läuft;
  In der CI fehlt `hassil` (Abhängigkeit von `conversation`, die `ai_task`
  braucht): der Test mit echter `ai_task`-Komponente überspringt sich dort
  (`pytest.importorskip("hassil")`), läuft aber lokal.
  Fehlertexte nicht ins Panel geben, ohne sie zu kürzen (sie können
  Anbieter-Meldungen enthalten).
- Matter-Diagnose (`matter/node_diagnostics`): `node_type` kennt
  `end_device`, `sleepy_end_device`, `routing_end_device` (Router und
  Leader), `bridge`, `unknown`; `network_name` ist bei Thread der Netzname,
  bei WLAN die SSID (aus `lastNetworkID`). Werte vorher im Quelltext von
  python-matter-server nachlesen (`pip download python-matter-server
  --no-deps`), nicht raten: "router" gibt es dort nicht.

- Einstellungen, die nur für eine von mehreren Meldungen gelten, sagen das
  im Namen und in einem sichtbaren Hinweis, nicht nur in grauer Kleinschrift:
  "Inhalt der Meldung" (nur Ausfall) wurde für die Batterie-Warnung gehalten
  (Rückmeldung des Nutzers, 0.33.1). `notify_fields` wirkt nur in
  `outage.message_parts`; die Batterie-Meldung (`battery.py`) hat festen Inhalt.

### Panel (Frontend)

- **Vanilla Web Component**, kein Lit, kein Build, kein CDN. Logik, Texte
  (`strings.js`) und Styles (`styles.js`) in eigenen Modulen, alle mit dem
  Cache-Buster geladen.
- **Nie mit `innerHTML` vergleichen:** Der Browser serialisiert anders
  (`disabled` → `disabled=""`). Vergleich immer mit dem zuletzt gesetzten
  String (`setHtml`-Helfer mit WeakMap). Sonst wird bei jedem `hass`-Update
  neu aufgebaut, Klicks gehen verloren, Dropdowns schliessen.
- **Zurück von einer HA-Seite:** Seit dem Frontend 20260930 merkt sich HA in
  jedem Verlaufseintrag, woher man kam (`history.state.from`, gesetzt von
  seinem `navigate()`). Der Pfeil der Seiten mit festem Rücksprung
  (`back-path`, z. B. die Geräteseite) geht nur bei gesetztem `from` im
  Verlauf zurück (`goBack()`), sonst zur festen Seite. Links ins Frontend von HA
  deshalb als `pushState({from: pathname})` im Elternfenster (`_navigate`),
  nicht mit `null`; sonst landet man in der Geräteliste. `?historyBack=1` hilft
  hier nicht (nur bei den Listenseiten). Prüfen: das Wheel
  `home-assistant-frontend` der gewünschten Version holen (für neuere als die
  des installierten HA `pip download --python-version 3.14 --only-binary=:all:`),
  nach `site-packages/hass_frontend` entpacken, HA mit `--skip-pip` starten;
  Pfeil mit echter Maus anklicken (ein programmatisches `click()` auf den
  Knopf löst die Navigation nicht aus). Im Simulator: `history.state.from`.
- **`hass`-Setter wird sehr oft aufgerufen** (jede Zustandsänderung in HA).
  Dort nur günstige, idempotente Arbeit.
- **Abruf:** nie zwei gleichzeitig (ältere Antwort überschreibt neuere),
  Polling pausieren, wenn `document.visibilityState === "hidden"`, beim
  Zurückkehren sofort laden. Verbindungsfehler (Code 1/3, "connection_lost")
  still mit Backoff wiederholen, erst nach 30 s melden.
- **Nur der `<tbody>` wird neu gerendert;** Werkzeugleiste und Kopf bleiben,
  damit Suchfeld und Filter Fokus und Cursor behalten.
- **Sticky-Kopf + horizontales Scrollen:** ein einziger Scroll-Container
  (`.content`, overflow auto), Kopfzeilen `position: sticky`, Tabelle selbst
  ist die Karte. `overscroll-behavior: contain` (nicht `none`, fühlt sich auf
  iOS unnatürlich an).
- **Dialoge:** `<dialog>` mit `showModal`, auf dem Handy als Blatt von unten.
  Unter-Fenster (Statistik) dimmen den Dialog dahinter stark und blenden
  dessen X aus; eigenes X, kein Zurück-Knopf. Das `close`-Ereignis (auch bei
  Escape) kommt asynchron: Aufräumen dort, Tests darauf warten lassen.
  `open` ist sofort `false`, was `close` nachführt (z. B. `aria-expanded`
  am Knopf "Spalten") erst wenige Millisekunden später; `view-e2e` las das
  in 0.26.0 zu früh und war in CI zeitweise rot. Beides in derselben
  Warte-Bedingung prüfen.
- **Fixierte erste Spalte:** `position: sticky; left: -<Innenabstand>` an `th`
  und `td`, deckende Hintergründe (Farben mit der Kartenfarbe mischen, nicht
  mit `transparent`). Kopf, Chips und Fusszeile mit `sticky; left: 0`, damit
  sie beim seitlichen Scrollen stehen bleiben. Gruppenzeilen: Text in einem
  eigenen `sticky`-Element, die Zelle über alle Spalten klebt nicht.
- **HACS erkennen:** Update-Entität über `hass.entities` (Plattform `hacs`)
  und den Link `release_url` des Repositorys, nie über eine feste Entity-ID.
  Der Schalter "Pre-release" hängt am selben HACS-Gerät; ist er deaktiviert,
  fehlt er in `hass.entities` und steht nur in `config/entity_registry/list`.
- **Hover und Hauptknöpfe:** Eine allgemeine Hover-Regel (`background`) darf
  farbige Hauptknöpfe nicht überschreiben; eigene Hover-Regel je Variante.
- **Entitäts-Dialog von HA** aus dem iframe: `hass-more-info` am Element
  `home-assistant` des Elternfensters auslösen (`bubbles`, `composed`).
- **CSS-Klassennamen eindeutig halten** (Kollisionen zwischen Tabelle und
  Dialog haben mehrfach Layouts zerschossen).
- **Benutzereinstellungen** (Spalten, Sortierung, Filter, Zeitraum) pro
  Benutzer über `frontend/set_user_data`, lokale Kopie in localStorage, der
  neuere Stand gewinnt. Instanzweite Einstellungen im Backend speichern.
- **Alle Einstellungen gelten erst mit "Speichern"**, "Abbrechen" verwirft
  (einheitlich, auch für Benutzer-Optionen).
- **Deep-Links** (`?entry=…&mac=…`) aus Push-Meldungen öffnen direkt die
  Geräteansicht; auf `location-changed` des Elternfensters hören.
- **Maskieren:** jeder Wert aus Geräte-/Entitätsnamen geht durch `_escape`.

- **`escape` muss auch `"` und `'` maskieren:** `div.textContent` +
  `innerHTML` maskiert nur `&`, `<`, `>`. In Attributen (`data-short`,
  `aria-label`, `title`, `value`) brach ein Text mit `"` ab (0.8.0 behoben,
  Prüfung in `settings-e2e`).
- **Fehler-Rahmen gegen "geändert":** `.opt.changed > .opt-line .opt-input`
  ist spezifischer als `.opt-input.bad`; das Feld blieb trotz Fehler blau.
  Die Fehlerregel braucht dieselbe Kette (`.opt.changed > .opt-line
  .opt-input.bad`). Prüfung über die berechnete Rahmenfarbe, nicht nur die
  Klasse.
- **Zeitfeld (`input[type=time]`):** liefert "" solange die Eingabe
  unvollständig ist; wie die Zahlenfelder beim Tippen nur
  `_updateSettingsMeta` (Markierung, Fehler, Kurzzeile), kein Neuaufbau.
  Der `TimeSelector` von HA liefert "HH:MM:SS", gespeichert wird "HH:MM".
  Die Anzeige folgt dem Browser (en-US "08:00 AM", headless Chromium immer
  so), nicht der Sprache von HA: keine feste Breite (84 px schnitt "AM" ab),
  `width: auto`. Die Paar-Zeile (Auswahl + Uhrzeit) braucht `flex: 1 1 auto`,
  sonst rechnet Chrome die Breite des umbrechenden Flex-Containers zu knapp
  und bricht auch auf dem Desktop um.
- **Fokus nach Neuaufbau nie an Auswahlfelder auf Touch-Geräten:** iOS
  öffnet eine `<select>` (und Zeitfelder), sobald sie per `focus()` den
  Fokus bekommt. Das Popup und die Einstellungen geben nach dem Neuaufbau
  den Fokus zurück; das liess die Auswahl nach jeder Wahl und jeder Abfrage
  wieder aufgehen (0.9.1). `refocus()` lässt Auswahl- und Zeitfelder bei
  `(pointer: coarse)` aus, sonst `focus({ preventScroll: true })`. Test:
  vorher fokussieren, wählen, abfragen, dann `activeElement` prüfen
  (Playwright mit `isMobile`/`hasTouch` meldet `pointer: coarse`).
- **Einstellungen gelöschter Geräte behalten:** HA stellt ein wieder
  hinzugefügtes Gerät (gleiche Kennungen) mit derselben Geräte-ID her
  (`deleted_devices`). Darum bleiben Einträge in
  `.storage/device_panel.devices`; die Übersicht zum Zurücksetzen zeigt nur
  vorhandene Geräte.
- **Zurücksetzen mit Geräte-IDs, nicht "alle":** Das Panel schickt die
  markierten Geräte; ein Wert, den jemand anderes inzwischen gesetzt hat,
  bleibt stehen.
- **Lokale Bereichsprüfung ist kein Speicherfehler:** Im Popup nichts
  senden, die Eingabe stehen lassen und den Bereich unter dem Feld nennen;
  "Konnte nicht gespeichert werden" nur für Antworten des Backends.
- **Ziehen mit Pointer-Ereignissen, Zuhörer am Fenster:** Wer die Zeile
  beim Ziehen im DOM verschiebt, verliert `setPointerCapture` am Griff; die
  Zeile wanderte auf dem Desktop nur eine Position weit (0.13.0).
  `pointermove`/`pointerup` darum am Fenster (`ownerDocument.defaultView`,
  im iFrame), `touch-action: none` am Griff, damit der Finger nicht scrollt.
  Pfeiltasten auf dem Griff für die Tastatur. Erst beim Loslassen in den
  Entwurf schreiben und neu aufbauen, nie während des Ziehens.
- **Toast hinter modalem Dialog:** `showModal()` legt den Dialog in die
  oberste Ebene (top layer); ein Toast im Shadow DOM bleibt dahinter
  unsichtbar, egal welcher `z-index`. Bleibt ein Dialog nach einer Aktion
  offen (Einstellungen seit 0.15.0), gehört die Bestätigung in den Dialog.
- **Zusammenfassungen nicht wie Zustände formulieren:** "Batterie schwach"
  als Liste eingeschalteter Meldungen las sich wie eine Warnung; mit Verb
  ("meldet …").
- **Langzeitstatistik im Test (0.22.0):** `async_import_statistics` mit
  `source: "recorder"` und der Entität als `statistic_id` schreibt echte
  Stundenwerte in die Test-Datenbank (`mean_type`, `unit_class` angeben,
  sonst Warnung); danach `async_wait_recording_done`. So läuft
  `statistics_during_period` wie im Betrieb.
- **Batteriesensoren melden selten (0.22.0):** Zwischen 22 % und 100 %
  lagen im Test 18 Std.; ein Wechsel nur "innert 3 Std." wurde nicht
  erkannt. Der vorige Punkt zählt darum immer.
- **Negative Zahlen auf dem Handy (0.21.0):** `inputmode="numeric"` zeigt
  auf iOS nur Ziffern, ohne Minus; für die Empfang-Schwelle in dBm darum
  `type="number"` ohne `inputmode` (Zahlen- und Zeichentastatur). Auf einem
  echten iPhone noch nicht geprüft.
- **Geräte-Registry kennt das Anlegedatum (0.21.0):** `DeviceEntry.created_at`
  (seit HA 2024.7); ältere Einträge hat die Migration auf 1970 gesetzt. Im
  Test lässt sich ein Eintrag mit `attr.evolve(device, created_at=…)`
  ersetzen (private Attribute wie `_suggested_area` verhindern den
  Konstruktor).
- **Empfang ohne Verlauf im Recorder (0.24.0):** ZHA liefert LQI/RSSI am
  Geräteobjekt (die Sensoren dafür sind meist deaktiviert), Bluetooth den
  RSSI aus `async_last_service_info`. Beide stehen nicht im Recorder; der
  Verlauf braucht eine eigene Aufzeichnung. Beide liefern nach einem Ausfall
  den letzten Wert weiter: nur aufzeichnen, solange das Protokoll das Gerät
  online sieht. Für den Verlauf eines ausgefallenen Sensor-Geräts den Sensor
  nach der Registry suchen (`signal_sensor`), nicht nach dem Zustand.
- **Tipp-Hervorhebung in Bildschirmfotos (0.24.0):** Auf dem Handy-Nachbau
  (Touch) zeichnet Chromium die Hervorhebung des angetippten Elements
  (Kachel im Popup) kurz über dem darüber geöffneten Fenster; im Bild eine
  fremde Fläche. Kein Fehler des Panels; ohne Tipp geöffnet ist sie weg.
- **Globale Klassen im Panel (0.23.0):** `.sub` (Unterzeile in der Liste)
  setzt `display: block`; als Zusatzklasse an einer Flex-Zeile stapelte sie
  Kästchen und Name untereinander. Neue Bausteine bekommen eigene,
  eindeutige Klassen (`.arow.in` statt `.arow.sub`), und jede neue Ansicht
  wird im Bild geprüft, nicht nur per Test.
- **Popover unter einem tiefen Anker (0.23.0):** Der Chip "Bereich" steht
  unter dem Kopf, also weit unten; ein Popover mit fester Höchsthöhe ragte
  aus dem Fenster, Zeilen darunter waren nicht erreichbar (Playwright:
  "element is outside of the viewport"). Höhe darum aus dem Platz bis zum
  unteren Rand (`_placeAreas`).
- **Dialog statt Popover (0.26.0):** Das Spalten-Popover brauchte eigene
  Handler für Klick ausserhalb, Escape und einen Klick-Fänger, damit der
  Klick ausserhalb nicht zugleich die Liste traf. Als `<dialog>` mit
  `showModal()` erledigt der Browser Escape und den Fokus; Klick auf den
  Hintergrund ist ein Klick auf das Dialog-Element selbst
  (`ev.target === dlg`), und das Ereignis `close` setzt den Zustand
  zurück, egal wie geschlossen wurde.
- **Kopf pro Bereich ohne neue Abfrage (0.26.0):** Der Puls lässt sich im
  Panel aus den Streifen `avail24.strip` der Geräte im Bereich zählen
  (Wert 1 = Unterbruch im Abschnitt), weil das Backend den Puls gleich
  zählt; nur die Sammelausfälle brauchten die Geräte-IDs im Ergebnis.
  `test_incident_and_pulse` prüft, dass die Streifen je Abschnitt
  zusammengezählt den Puls des Backends ergeben.
- **Puls zählte Abschnitte statt Geräte (bis 0.25.0):** `pulse` erhöhte
  den Zähler pro Ausfall-Abschnitt; ein Gerät, das in einer halben Stunde
  dreimal kurz weg war, ergab 3. Aufgefallen erst im echten HA beim
  Vergleich mit dem Puls aus den Streifen (Kopf pro Bereich), die Tests
  hatten je Gerät nur einen Ausfall. Jetzt pro Gerät eine Menge der
  Abschnitte (`test_pulse_counts_devices_not_outages`).
- **Raster-Spalte `1fr` wächst mit dem Inhalt (0.26.0):** `1fr` heisst
  `minmax(auto, 1fr)`; eine Zeile mit `white-space: nowrap` macht die
  Spalte so breit wie der Text, `text-overflow: ellipsis` greift nie, und
  der Bereich hinter "Verfügbarkeit" lief bis in den Rand der Kachel.
  `minmax(0, 1fr)` lässt die Spalte schrumpfen. Prüfung in `area-e2e`:
  Abstand des Bereichs zum Rand jeder Kachel mindestens 12 px.
- **Recorder ohne Zeile im Zeitraum (0.27.0):** Der Recorder schreibt nur
  Wechsel (`state_changed`), keine gleichen Werte; ein Sensor, der sich
  länger nicht ändert, als der Recorder aufbewahrt (Standard 10 Tage), hat
  weder eine Zeile im Zeitraum noch einen Stand zu Beginn.
  `state_changes_during_period` liefert dann nichts, ebenso für einen in
  der Konfiguration ausgeschlossenen Sensor (kein `states_meta`). Der
  Zustand selbst weiss es aber: `last_changed` sagt, seit wann der Wert
  gilt (`battery_history.held`). Ob der Recorder eine Entität aufzeichnet:
  `get_instance(hass).entity_filter` (in HA 2026.9 ist `is_entity_recorded`
  nach `recorder/entity_options.py` gewandert, nicht mehr in
  `recorder/__init__`).
- **Lokale Variable verdeckt Funktion (0.27.0):** In `SignalLog.sample`
  hiess der Merker `recorded` wie die neue Funktion `recorded()`; Python
  meldete "bool object is not callable" erst zur Laufzeit. Merker heisst
  jetzt `wrote`. Ein Test über den neuen Pfad hat es gefunden.
- **callWS wirft nicht immer einen Error (0.27.1):** Nach dem Ruhezustand
  des Handys lehnt HA offene Abfragen mit einer Zahl (`ERR_CONNECTION_LOST`
  = 3) oder einem Objekt ohne `message` ab; `err.message || String(err)`
  ergab "[object Object]" (Fehlerbericht des Nutzers). Fehlertext immer
  über `errText`, Verbindungsfehler über `isConnectionError`: Daten
  behalten, Hinweis, Wiederholung mit wachsendem Abstand und sofort bei
  `visibilitychange`, `online`, `pageshow`, `focus`. Eine Abfrage kann auch
  nie antworten: `_callWithTimeout` (20 s), sonst bliebe `_fetching` für
  immer besetzt. Nachbau: `window.__wsFail` (number, object, empty, text),
  Suite `reconnect-e2e`.
- **Tagesmittel und Batteriewechsel (0.29.0):** Bei Tagesmitteln
  verteilt sich ein Sprung (19 → 59 → 98 %) auf zwei Tage und zählte als
  zwei Wechsel; `changes()` nimmt für `period == "day"` ein Fenster von
  2 Tagen. Und: sechs Zeiträume in `.seg-sw` machten das Fenster auf dem
  Handy breiter als den Bildschirm (Inhalt rutschte seitlich weg); die
  Auswahl `.stat-range` scrollt jetzt selbst, `battery-e2e` prüft
  `scrollWidth <= clientWidth`.
- **Vorschau muss jeden Schalter zeigen (0.29.1):** Die Vorschau von
  "Inhalt der Meldung" nahm das erste ausgefallene Gerät; hatte es keine
  Batterie, änderte der Schalter "Batterie" nichts und wirkte kaputt
  (Rückmeldung des Nutzers). Jetzt das Gerät mit den meisten Angaben, fehlende
  Werte als Beispiel in Kursiv, mit Hinweis. Allgemein: Eine Vorschau mit
  echten Daten braucht einen Ersatz, wenn die Daten die Einstellung nicht
  zeigen.
- **Hinweis mit Aktion (0.23.0):** `.toast` steht mit `left: 50%` und
  `translateX(-50%)`; ohne `width: max-content` bricht der Text schon bei
  der halben Fensterbreite um.
- **Alter Stand überdeckt eigene Änderung (0.20.0):** `_fetch` lief nie
  doppelt; eine Abfrage, die vor einer Änderung im Popup begonnen hatte,
  lieferte danach den alten Stand und überschrieb die sofort gezeigte Wahl,
  das Neuladen nach der Änderung wurde übersprungen. Folge: Thread von Hand
  sprang bis zur nächsten Abfrage (10 s) auf Matter zurück (Fehlerbericht
  des Nutzers). Nach jeder eigenen Änderung `_fetch(true)`: ein Zähler
  markiert laufende Abfragen als veraltet, ihr Ergebnis wird verworfen und
  sofort neu abgefragt. Test: Nachbau mit `__listDelay` (Antwort mit dem
  Stand vom Beginn, verzögert).

- `setHtml` ersetzt den ganzen Inhalt, sobald sich der String ändert. Alles,
  was im String von der Uhrzeit abhängt (Achsen, Tooltips mit Zeiten),
  ändert ihn bei jeder Abfrage und ersetzt Knoten unter dem Finger: Ein Tipp
  zwischen "touchend" und "click" geht dann verloren (Puls-Kachel, 0.33.1,
  nur gelegentlich in der Testsuite aufgefallen: "Fenster offen" scheiterte
  etwa bei jedem 20. Lauf). Zeiten im String auf die Minute abrunden. Der
  Fehler fand sich mit einem MutationObserver und einem Vorher/Nachher-Vergleich
  des HTML-Strings, nicht durch Wiederholen oder Warten.

- **`node --check` prüft die Panel-Module nicht (0.34.0):** Node 22 meldete
  für `device-panel.js` (mit `import`, ohne `"type": "module"`) Exit 0,
  obwohl eine schliessende Klammer fehlte; erst das Laden im Browser
  scheiterte ("Unexpected token 'else'"). Mit Modul-Syntax prüfen:
  `node --input-type=module --check < datei.js` (findet den Fehler, auch
  `.mjs` geht). `CLAUDE.md` nennt seither diesen Befehl.
- **Klassen mit gängigen Namen kollidieren (0.34.0):** Die Zusatzklasse
  `bat` am neuen Zeitstrahl erbte `.bat { display: inline-flex }` der
  Batterie-Zelle in der Liste; alle Marken lagen übereinander. Zusatzklassen
  neuer Bausteine mit eigenem Präfix (`mtl-b`, `mk-p`), und
  `:first-of-type` zählt nach Elementtyp: Vor den Marken steht der Balken
  (auch ein `div`), die Regel griff nie (`.mtl-bar + .mtl-mk`).
- **Code zwischen zwei Kommentaren entfernen (0.34.0):** Beim Ausschneiden
  der alten Tabellen-Funktionen "von Kommentar A bis Kommentar B" ging
  `_connCatalog` mit, das dazwischen stand; die Einstellungen öffneten sich
  nicht mehr. Danach die Liste der Methoden vor und nach dem Eingriff
  vergleichen (`grep -oE "^  _[A-Za-z0-9]+\("` und `diff`).

- **Sticky im scrollenden Dialog überdeckt den sticky Kopf:** Ein Element mit
  `position: sticky` und `z-index` (die Haftgruppe der Chip-Vorschau, z-index 2)
  steht im selben Stapel wie der sticky Kopf des Dialogs (ebenfalls 2); bei
  gleichem z-index gewinnt, was später im DOM steht, und die Gruppe deckt beim
  Scrollen den Kopf ab. Abhilfe: Streifen mit `isolation: isolate`, Kopf und
  Aktionsleiste höher (4). Test: das Element unter den Kopf scrollen und mit
  `elementFromPoint` prüfen, was dort oben liegt.

### Tests

- **Python mit echtem HA:** `pytest-homeassistant-custom-component` (Python
  3.13). Frontend im Test als geladen markieren (`hass.config.components.add
  ("frontend")`), sonst scheitert das Setup an `hass_frontend`.
- **Fehlertests zuerst rot sehen:** Einen Test gegen den alten Code laufen
  lassen und prüfen, dass er fehlschlägt.
- **Panel:** HA-Nachbau (`tests/panel/sim/`) mit erfundenen Daten, der
  `callWS` simuliert; Playwright-Suiten pro Thema, Desktop und Handy,
  echte Klicks/Taps statt `element.click()` wo es um Gesten geht.
  `run.mjs` startet Server und alle Suiten, CI führt sie bei jedem Push aus.
- **Testabdeckung unter Python 3.13 (2026-12-14):** `pytest --cov` verfolgt dort jede Zeile mit dem CTracer; Tests mit der Aufzeichnung von
  Home Assistant (eigener Thread, SQLAlchemy) brauchten in der CI so 30 bis 67 statt 2 bis 5 Sekunden, der ganze Job 7 bis 17 statt rund 4
  Minuten (wie unter 3.14, das `sys.monitoring` nimmt). `COVERAGE_CORE=sysmon` schaltet 3.13 auf dasselbe Verfahren (nur Zeilen; Zweige würde es
  dort nicht messen). Lokal: ohne Messung 29 s, CTracer 62 s, sysmon 28 s für dieselben Tests.
- **Mutationsprobe: Startzeit statt Tests (2026-12-14):** eine Zeile kostete rund 2,75 s, davon 2,3 s Start von pytest und Home Assistant.
  Vorladen und je Zeile nur `os.fork()` mit `pytest.main` im Kind kostet 0,3 bis 1 s; die Integration darf dabei nie vorgeladen sein (sonst
  prüfte jede Zeile den unveränderten Code: `preload` bricht ab). Mehrere Zeilen gleichzeitig nur in getrennten Kopien des Repos (die Probe
  schreibt den Quelltext um). Python erkennt eine veraltete `.pyc` nur an Zeit in Sekunden und Grösse: jede Mutation bekommt eine eigene,
  nie wiederholte Zeit, das Original beim Zurückschreiben wieder seine (dessen `.pyc` bleibt gültig). Zusammen 1022 Zeilen in 166 statt rund
  1500 s. **Rückgabewert genau lesen:** die alte Probe zählte jeden Fehler von pytest als "erkannt"; fünf Zeilen prüften so nichts (vier
  Ersatztexte leerten einen Block, ein Syntaxfehler liess jeden Test scheitern; eine wählte mit `-k` einen Test, den es nie gab: Rückgabe 5).
- **uv statt pip in der CI (2026-12-14):** dieselben Pins in rund 20 s statt 45 bis 95 s (auch mit `cache: pip`); `uv pip install --system`
  nimmt das Python von `setup-python`.
- **Teile der CI nach Dauer, nicht nach Namen (2.17.1):** reihum nach dem Namen verteilt dauerten die sechs Panel-Teile
  7½ bis 13½ Minuten (lange Suiten wie `monitor`, `plan3d`, `plan` fielen zufällig zusammen); nach gemessener Dauer
  (`durations.json`, längste zuerst in den Teil mit der kleinsten Summe) sind alle Teile gleich lang. Die längste einzelne
  Suite (`monitor-e2e`, rund 3 Minuten) ist die Untergrenze eines Teils.
- Screenshots der Suiten nach `tests/panel/output/` (nicht im Repo).
- **Eingabe in Zahlenfelder:** `ElementHandle` kennt in der verwendeten
  Version von `playwright-core` kein `pressSequentially` (nur `Locator`);
  `fill("")` und dann `type("10")` nutzen. Das Panel baut beim Tippen nicht
  neu auf (nur `_updateSettingsMeta`), sonst spränge der Cursor.
- **`pkill -f` mit einem Muster, das in der eigenen Befehlszeile steht**
  (z. B. `http.server 8950`), beendet die eigene Shell (Exit 144). Beenden und
  Starten in getrennten Aufrufen, wie bei HA.
- **Chromium in der Cloud-Session:** Der vorinstallierte Browser passt nicht
  zur Version von `playwright-core` ("Executable doesn't exist"); statt
  herunterzuladen `CHROMIUM_PATH=/opt/pw-browsers/chromium node run.mjs`.
- **Nachbau:** keine globalen Funktionen mit Namen von `window`-Eigenschaften
  (`history`, `location`, `name` …): eine Funktion `history` verdeckte
  `window.history`, und `pushState` des Panels schlug fehl.
- **Keine Tageszeit in Erwartungen:** Ob die heutige Säule (7 Tage) rot ist,
  hing von der Uhrzeit des Laufs ab (vor 11 Uhr falsch). Erwartungen aus den
  Daten des Nachbaus ableiten (`window.__availHistory`).
- **Touch-Gesten mit CDP:** Playwright hat kein Touch-Ziehen;
  `Input.dispatchTouchEvent` (touchStart, mehrere touchMove, touchEnd) über
  `ctx.newCDPSession(page)` erzeugt echte Pointer-Ereignisse vom Typ
  "touch". Danach 1,5 s warten: Chrome 153 (CI, `chromium-headless-shell`)
  verschluckt bis knapp 1 s nach so einer Folge den Klick des nächsten
  Tipps (`pointerdown`/`pointerup` kommen, `click` nicht); Chrome 141 lokal
  nicht. Kein Fehler des Panels (geprüft: kein Nachlauf-Scrollen, ohne
  Neuaufbau gleich). CI-Fehler mit der Browser-Version der CI nachstellen:
  `chrome-headless-shell` von `cdn.playwright.dev` ins Scratchpad laden und
  über `CHROMIUM_PATH` nutzen. Positionen erst messen,
  nachdem die Liste einmal ins Bild gescrollt ist, sonst verschiebt das
  Scrollen das Ziel.
- **Recorder in Python-Tests:** `recorder_mock` muss vor `hass` entstehen;
  die automatischen Fixtures in `conftest.py` brauchen `hass` aber schon
  vorher ("assert not hass_fixture_setup"). Im Testmodul die Fixture
  `mock_recorder_before_hass` mit `async_test_recorder` überschreiben (so
  macht es HA selbst). Verlauf in der Vergangenheit: `freezer.move_to`,
  `hass.states.async_set`, `async_wait_recording_done`. Der Lauf des
  Recorders beginnt dabei zur echten Zeit, also nach der eingefrorenen.
- **Playwright `click()`** scrollt das Element vorher ins Bild; bei breiten
  Tabellenzeilen verschiebt das die Tabelle seitlich. Für Prüfungen auf die
  Scrollposition mit `page.mouse.click(x, y)` klicken.

### Prüfung im echten Home Assistant

Der Nachbau ersetzt keinen Test in der echten Oberfläche. In der Session:
`pip install home-assistant-frontend==<Version aus components/frontend/manifest.json>`,
Konfiguration mit `frontend:`, `config:` und `demo:` (Demo-Geräte), dazu die
Pakete aus den Manifesten von `assist_pipeline`, `conversation`, `camera`
usw., sonst scheitert `get_services` und die Oberfläche bleibt bei "Loading
data". Ersteinrichtung und Anmeldung über `/api/onboarding/*` und
`/auth/token`, Integration über `/api/config/config_entries/flow`, Tokens als
`hassTokens` in `localStorage` (vor dem Test erneuern: das Zugriffstoken
gilt 30 Min.). Geräte mit `POST /api/states/<entity_id>` auf `unavailable`
setzen. Push prüfen: eine kleine eigene Integration in der Test-Konfiguration
registriert `notify.testhandy` und schreibt jeden Aufruf in eine Datei; eine
Batterie entsteht, indem man bei einem Demo-Sensor die Geräteklasse in der
Registry auf `battery` setzt (`config/entity_registry/update`) und den
Zustand per REST setzt (die Registry-Klasse hat Vorrang vor dem Attribut).
Ausfall über einen Neustart: `POST /api/states` reicht nicht (Demo-Geräte
sind nach dem Start wieder da). Eine Testintegration mit Konfigurationsfluss
legt ein Gerät mit einer Lampe an (`should_poll`, alle 10 s), die nicht
verfügbar ist, solange eine Datei existiert; Datei anlegen, Ausfall
abwarten, HA stoppen und starten, Liste, Protokoll und Pushes prüfen.
"Ausgefallen nach" und Anlaufphase auf 1 Min. stellen spart Wartezeit.
Nachfüllen aus dem Recorder prüfen (0.18.0): `recorder:` in die
Konfiguration, einen Lauf mit einem Ausfall aufzeichnen, HA stoppen, das
Protokoll vor einem Zeitpunkt nach dem Ausfall kürzen (wie eine frische
Installation) und den Merker `backfilled` löschen, starten und 2 Min.
warten; der Ausfall muss wieder im Protokoll stehen. Achtung: Ein Gerät mit
einem zweiten lebenden Sensor (z. B. Batterie ohne Kategorie) fällt nie
ganz aus, live wie beim Nachfüllen; die Kategorie in der Registry
überschreibt die Integration beim Start, `hidden_by` bleibt.
`recorder/info` scheitert ohne Recorder; das ist harmlos. Ebenso
ein `pageerror` "Object" beim Laden, der auch auf `/config/dashboard`
auftritt (HA-Frontend, nicht das Panel).

### Release und HACS

- Struktur: `custom_components/<domain>/`, `hacs.json` im Repo-Root,
  `manifest.json` mit `version`, `documentation`, `issue_tracker`,
  `codeowners`, `iot_class`, `integration_type`.
- **Bild der Push-Meldung mit Rand:** iOS zeigt `icon_url` als Absender-Bild
  in einem abgerundeten Quadrat (Android oft rund) und schneidet dabei die
  Ecken ab. Ein knapp zugeschnittenes Icon verliert sie; eigenes Bild mit
  rund 20 % Rand. Neuer Dateiname bzw. Pfad, damit kein Zwischenspeicher
  das alte Bild weiter zeigt.
- Logo/Icon: `custom_components/<domain>/brand/icon.png` und `logo.png`
  (HA ≥ 2026.3 lädt Brand-Bilder lokal), optional zusätzlich PR an
  home-assistant/brands.
- GitHub Actions: `validate.yml` (HACS-Action + hassfest) und `tests.yml`.
- Releases über GitHub-Tags `vX.Y.Z`; HACS zeigt die Release Notes.
  Vorabversionen als GitHub-Pre-Release (Versionsnummer mit `b1`/`rc1`
  macht die Erkennung robuster).
- Veröffentlichte Tags nie umschreiben.
- Claude-Code-Sessions können keine Tags pushen und keine Remote-Branches
  löschen (beides 403); der Push auf `main` funktioniert. Tags, Releases und
  das Löschen von Branches übernimmt deshalb der Nutzer.
- Beim Anlegen eines Release auf GitHub ist das Ziel standardmässig `main`.
  Liegt der Stand auf einem anderen Branch, zeigt der Tag auf den falschen
  Commit (so geschehen bei `v0.1.0b1`). Deshalb nur auf `main` arbeiten.

## Ziehen testen: erst messen, wenn die Seite steht

Die Konfigurationsseiten gleiten beim Reiterwechsel herein. Misst ein Test den Griff
währenddessen, liegt die Maus daneben und das Ziehen tut nichts (kein Fehler, nur
"nicht verschoben"). Im Test nach dem Reiterwechsel kurz warten und den Schritt mit
`scrollIntoView` ins Bild holen: ausserhalb des Fensters trifft `page.mouse` nichts.
Pfeiltasten-Test: Reihenfolge so wählen, dass sie nicht zufällig den Ausgangszustand
herstellt (dann ist der Entwurf sauber und "Abbrechen" gesperrt).

## Tabellenkopf klebt auch auf dem Handy

`position: sticky` am Tabellenkopf wirkt nur, wenn kein Vorfahre bis zum scrollenden Container `overflow` ausser `visible`/`clip` hat. Ein Umschlag mit `overflow-x: auto` (damit eine breite Tabelle seitlich wischt) macht ihn zum Rollbereich, und der Kopf scrollt mit. Auf dem Handy darum `overflow: clip` und die Tabelle so kompakt bauen, dass sie in die Breite passt (Symbole statt Namen, Zellen dürfen umbrechen, Nebensächliches ins Blatt). Die Filter darüber scrollen dort weg, sonst bleibt für die Zeilen zu wenig Platz. Im Test nach dem Scrollen warten (sanftes Scrollen) und bedenken, dass eine kurze Seite nicht weit genug scrollt.

## Dashboard-Karten (1.34.0)

- Die Karte liest nur Entitäten (`hass.states`, `hass.entities` für Gerät und `translation_key` der "Bereit"-Entitäten) und ruft Dienste;
  kein WebSocket-Befehl des Panels (der wäre nur für Administratoren). Den Code prüft HA (`ServiceValidationError`).
- `card.js` liegt im Panel-Ordner (gleiche `?v=`-Zahl `PANEL_VERSION`) und wird mit `frontend.add_extra_js_url` geladen. In Tests fehlt
  `hass.data["frontend_extra_js_url"]` ohne die Integration `frontend`: dort ersetzen, sonst `KeyError`. Ein scheiternder Eintrag darf
  die Anlage nie mitnehmen (`_register_cards` fängt ab, Test).
- Entitätsdienst im Test aufrufen: `blocking=True` und den Zustandsautomaten nicht aus demselben Task erneut abwarten; Code-Prüfung und
  Zustandsprüfung danach (Wettlauf, wenn der Alarm während der Code-Prüfung endet) stehen in `controller.async_acknowledge`.
- Der Code steht nur im Eingabefeld des Fensters und wird beim Schliessen geleert (`_wipe`), wie in den Fenstern des Panels.
- Statistik der Status-Entität schreibt nur bei Änderung (`StatusSensor`), sonst füllt jeder Sensorwechsel den Verlauf.

## Zwei Zeitgeber in einem Schritt der Testuhr (1.144.0)

- `advance(hass, freezer, n)` feuert alle Zeitgeber, die bis dahin fällig sind, im selben Augenblick und in keiner festen Reihenfolge. Hängt eine
  Zusage an der Reihenfolge ("erst scharf, dann wäre die Bestätigung fällig"), rückt der Test in zwei Schritten vor und prüft dazwischen den Zustand.
  Sonst besteht er je nach Lauf auch ohne die Schutzmassnahme: die Mutationsprobe übersah die Zeile "Ausgangsverzögerung: offen zurück noch in der
  Verzögerung" in der CI gelegentlich (2026-12-05, `tests/test_exit_delay_offline.py -k returning_during`).
- `async_fire_time_changed` (und damit `advance`) feuert alles, was in den nächsten **0,5 s** fällig ist (`RANDOM_MICROSECOND_MAX`, ein Zuschlag der
  Testbibliothek von Home Assistant). Zwei Schritte reichen darum nur, wenn der erste mindestens 0,5 s vor dem späteren Zeitgeber endet: im Test oben
  stand der erste Schritt bei Scharfwerden + 0,5 s, das Fenster reichte bis zur Bestätigung (+1 s), und die Probe übersah die Zeile wieder (Tag
  v1.171.0, 2026-12-07; lokal 2 von 25 Läufen). Seither geht der erste Schritt genau bis zum Scharfwerden. Wackelt eine Zeile der Mutationsprobe,
  den Test mit eingebauter Mutation 25 Mal laufen lassen: ein einziges "bestanden" ist der Beweis.
- Macht eine Korrektur den Code robuster, kann eine Zeile der Mutationsprobe ihren Test verlieren: seit der Gegendienst auch nach einem gescheiterten
  Aufruf vorgemerkt wird, fing `test_a_failing_selftest_never_skips_the_counter_service` den ausgebauten `try` im Selbsttest nicht mehr. Nach einer
  Änderung an `workflow._action` oder `_bounded` die Zeilen mit `tests/test_action_hang.py` gezielt laufen lassen (lokal reichen die neuen Zeilen nicht).

## `touch-action` nie breit an Vorfahren (1.185.1)

1.185.0 setzte `touch-action: pan-y pinch-zoom` an `:host`, `dialog` und jede senkrechte Rollfläche, damit ein Wischen zur Seite das Panel nicht mehr
verschiebt. Im Nachbau (Chromium, Berührungen über CDP) lief jede Suite grün, auf dem iPhone des Nutzers waren danach die Gesten im Code "sehr buggy":
Wischen zwischen den Stockwerken auf dem Plan, Greifen und Ziehen der Kapsel. In 1.185.1 wieder entfernt. `touch-action` nur an dem Element setzen, das die
Geste selbst führt (wie `.ag-pl-view`, `.ag-seg > button.on`); eine Änderung an Gesten nur mit Prüfung auf dem iPhone ausliefern.

Nachtrag (1.185.2): auch nach dem Entfernen der `touch-action`-Regeln meldete der Nutzer das Wischen auf dem iPhone als fehlerhaft; darum ging alles rund um den
Plan auf 1.184.0 zurück. Eine Änderung am Plan, die Gesten berühren kann (auch nur durch Neuzeichnen oder Messen im laufenden Betrieb), in kleinen Schritten
ausliefern und jeden Schritt auf dem iPhone bestätigen lassen.

Nachtrag (1.185.3): Mit 1.185.2 (Panel-Code gleich wie 1.184.0) blieb das Wischen auf dem iPhone fehlerhaft. Verdacht auf 1.184.0: ein Schutz, der das Neuzeichnen
aufhält, solange ein Eingabefeld den Fokus hat. Auf dem iPhone behält ein Feld den Fokus oft auch nach einem Tipp anderswo; ein solcher Schutz kann das
Neuzeichnen für immer aufhalten. **Nie das Neuzeichnen einer ganzen Ansicht vom Fokus eines Feldes abhängig machen**; stattdessen nur das Feld schonen (Wert
und Fokus nach dem Zeichnen wiederherstellen) oder den Fokus beim Tipp anderswo selbst lösen.

Stand 1.186.0 (Review 2026-12-14, DOCS-9): bewusst wieder eingeführt, aber nur für das Zoom-Feld bei offenem Schloss (`plan.typingZoom`,
`alarmageddon-panel.js`, `plancard.js`); `_releaseZoom` löst den Fokus beim Tipp anderswo, sodass das Neuzeichnen nie dauerhaft hängt. Jede weitere
Ausnahme dieser Art braucht denselben Weg, den Fokus selbst zu lösen.

Ursache gefunden (1.185.4): nicht `touch-action` und nicht das Zoom-Feld, sondern Überlauf seit 1.182.0. **`clip-path` schneidet nur, was man sieht, nie die
Rollfläche:** ein Element, das mit `overflow: visible` über seinen Rahmen hinausragt, macht die Seite breiter, auch wenn es unsichtbar abgeschnitten ist;
auf dem iPhone schluckt dann das Scrollen der Seite jede seitliche Geste. Wer etwas über einen Rahmen hinausragen lässt, begrenzt es an einem Vorfahren mit
`overflow: clip` (schafft keine Rollfläche) und prüft `scrollWidth` der Rollfläche im gezoomten und verschobenen Zustand. Eingrenzen mit dem Nutzer über
ältere Versionen (Bisektion) war der schnellste Weg; Tests in Chromium hatten den Fall (gezoomte gemerkte Ansicht) nicht abgedeckt.


## Prüfungen, die von der Uhrzeit des Laufs abhängen (2.31.0)

`wtchart-e2e.mjs` fiel jede Nacht von etwa 00:02 bis 01:23 UTC durch (bemerkt 2026-12-18, als die CI um 01:00 UTC lief): der Vorfall des Nachbaus
beginnt "vor 83 Minuten" und endet "vor 2 Minuten"; liegt Mitternacht dazwischen, tragen Beginn und Ende im Zeitraum "7 Tage" zwei verschiedene Tage
und stehen nebeneinander (gewollt, `log.js wtTicks`), die Prüfung verlangte aber jede Marke an ihrer Linie. Daten, die sich aus "jetzt" rechnen, mit
`fixedTime` an den Grenzen prüfen (kurz nach Mitternacht, mitten am Tag), nie nur zur zufälligen Uhrzeit des Laufs. Fällt eine Suite durch, die die
Änderung nicht berührt: zuerst im Stand davor laufen lassen (`git archive` in einen Ordner), dann die Uhrzeit ansehen.

Dasselbe in den Python-Tests (2.40.0): die Testumgebung rechnet in `US/Pacific`, 11:17 UTC ist dort 03:17, und dann läuft das tägliche Backup. Ein Test, der
um diese Minute die Uhr vorstellte, bekam es mit und war einmal am Tag rot. Ein Test mit einem Zeitsprung setzt zuerst eine feste Uhrzeit (`freezer.move_to`).

Vor dem Push nach einer grösseren Änderung an `controller.py` oder `workflow.py` die Mutationsprobe lokal **ganz** laufen lassen, nicht nur die neuen Zeilen
(2.40.0): ein altes Muster kann noch passen und trotzdem ungültigen Code ergeben oder übersehen werden, weil ein neuer Schutz denselben Fall schon abfängt.

Ein Vergleich grosser Bytes oder Texte steht nie direkt in einem `assert` (2.40.0): mit der Variable `CI` kürzt pytest den Unterschied nicht und rechnet sich
daran fest (ein Ton von 130 KB: über 20 Minuten, lokal ohne die Variable 0,4 s). Länge und Prüfsumme vergleichen. Die Mutationsprobe lokal mit `CI=true`
starten, sonst zeigt sich so etwas erst auf GitHub.

## Ein gescheitertes import() merkt sich mancher Browser für immer (2.39.1)

Die Plan-Karte lud ihre Module nach einem Fehler neu, mit derselben Adresse. Lokal (Chrome 158) ging das, in der CI (Chrome 153, von `playwright-core`)
nie: dort scheitert der zweite `import()` derselben Adresse ohne jede Anfrage. Gemessen mit beiden Versionen; eine neue Adresse (`&r=1`) lädt in beiden.
Ein neuer Versuch braucht darum immer eine eigene Adresse, und sie muss an die Module weitergehen, die das Modul selbst lädt. Der lokale Browser ist nicht
derselbe wie in der CI: fällt dort eine Suite wiederholt durch, die lokal besteht, die Version der CI holen
(`storage.googleapis.com/chrome-for-testing-public/<Version>/linux64/chrome-headless-shell-linux64.zip`) und mit `CHROMIUM_PATH` laufen lassen.

## Texte, die lokal passen, ragen auf GitHub aus dem Knopf (2.41.0)

Lokal nimmt der Browser Inter, auf GitHub eine breitere Schrift: vier französische und russische Texte waren nur dort zu lang. Welche Schrift ein Nutzer
hat, ist ebenso offen. `FONT="DejaVu Sans" node run.mjs langs-e2e.mjs` stellt es lokal nach.

## Ein festes Datum in einem Test läuft ab (2.47.1)

Vier Tests speicherten Aufzeichnungen vom 2026-01-01; am 2027-01-01 räumte die Aufbewahrung (`KEEP_DAYS`, 365 Tage) sie weg, und die Tests scheiterten ohne jede Änderung am Code. Gespeicherte Zeitpunkte darum mit
`conftest.days_ago` oder mit angehaltener Uhr (`freezer.move_to`). Prüfen lässt es sich mit einer Kopie des Repositorys und `KEEP_DAYS = 10`.

## Eine Meldung, die nirgends scheitert und doch nie ankommt (2.48.1)

Der Nutzer meldete, das Kamerabild komme nicht an; das Panel zeigte "gesendet", die Tests waren grün. Ursache im Quelltext des Push-Servers
(`home-assistant/mobile-apps-fcm-push`, `functions/ios.js`): `data.tag` wird ungekürzt zur `apns-collapse-id`, und die darf höchstens 64 Byte haben. Apple weist die
Meldung ab, der Dienst `notify.mobile_app_*` endet trotzdem ohne Fehler, Home Assistant schreibt nur eine Zeile ins Log. Mit `alarmageddon_<Kennung der Anlage>_` sind
40 Byte schon weg. Zu Hause fällt es nicht auf: dort spricht die App direkt mit Home Assistant. Darum bei jeder neuen Meldung die Grenzen der Gegenseite im Quelltext
nachlesen, und "angekommen" erst sagen, wenn das Handy unterwegs war (WLAN aus).

## Ein gedrehtes Element dreht auch seine Bedienung (2.49.0)

Safari und die Companion App lassen eine Seite weder ins Vollbild (`requestFullscreen` gibt es am iPhone nur für `<video>`) noch ins Querformat (`screen.orientation.lock`
fehlt). Das Vollbild der Kameras dreht darum den Inhalt selbst um 90 Grad. Ein `<input type="range">` rechnet dann weiter mit der waagrechten Lage des Fingers und springt: den
Wert aus den Koordinaten selbst rechnen (`camfull.js`, `scrub`), der Schieber bekommt `pointer-events: none`. `position: fixed` gilt in einem gedrehten Element für dieses, nicht für den
Bildschirm; die sicheren Ränder drehen mit. Und im echten Vollbild zeigt der Browser nur das eine Element: eine Meldung daneben sieht niemand.

## Ein Takt hängt an der Grösse der Bilder (2.50.0)

Der Nutzer hatte 0,5 s eingestellt und fand im Film alle 3 s ein Bild. Die Kamera war nicht schuld: 64 MB je Kamera reichen für 5 Minuten nur, solange ein Bild klein ist. Gemessen an 1080p mit
ffmpeg `-q:v 5`: am Tag rund 80 KB, nachts mit Bildrauschen rund 340 KB (q7 185 KB, q9 109 KB, q12 66 KB). Der Speicher dünnte darum aus, und der Film nahm als Takt den mittleren Abstand
aller Bilder, also den des ausgedünnten Teils. Zwei Lehren: eine Grenze in Bytes ist bei Bildern keine Grenze in Zeit, und wer etwas still weglässt, muss es sagen. Jetzt sinkt zuerst die
Bildqualität, und das Panel nennt den echten Abstand, wenn die Kamera selbst langsamer ist.

## Ankunft ist nicht Aufnahme: der Takt gehört auf die Uhr der Kamera (2.56.0)

Der Nutzer meldete, die Bilder kämen "nicht sauber alle 0,5 Sekunden". Die Tests waren grün, weil sie mit gestellten Bildern rechneten. Erst ein Messaufbau zeigte es: eine nachgebaute Kamera (ffmpeg `testsrc2`
mit 15, 20 und 25 Bildern pro Sekunde über RTSP, jedes Bild trägt seine Nummer als 16 Kästchen), dazwischen ein kleiner TCP-Proxy, der die Daten wie ein WLAN in Schüben von rund 0,3 s weitergibt oder sekundenlang
anhält, und ein Leser, der aus den gelieferten Bildern die Nummern liest. Gemessen mit Takt 0,5 s über 52 Sekunden:

| Netz, Kamera | bis 2.55.0 | seit 2.56.0 |
|---|---|---|
| ruhig, 15 Bilder/s | 52 von 55 Bildern, jedes nach 0,533 s | 105 von 105, Abstände 0,467 und 0,533 s, im Mittel 0,5 s |
| Schübe von 0,3 s, 15 Bilder/s | 81 von 106, Abstände 0,33 bis 0,93 s, Zeitstempel 6 ms bis 1,1 s auseinander | 105 von 105, alle im Raster, Zeitstempel höchstens 36 ms daneben |
| Stocken von 3 s, 15 Bilder/s | 91 von 106, ein Loch von 3,5 s | 106 von 106, kein Loch |
| Wechsel der Kompression | Loch von rund 3 s (neu verbinden) | kein Loch, grösster Abstand 0,533 s |

Drei Ursachen, alle in der alten Logik: (1) gewählt wurde nach der Zeit der Ankunft (`-use_wallclock_as_timestamps`), also nach dem Netz statt nach der Kamera; (2) "das erste Bild, das 95 % des Takts nach dem
letzten kommt" rundet bei jeder Bildrate anders auf und summiert jede Verspätung; (3) als Zeit eines Bilds galt der Moment, in dem Home Assistant es las. Über TCP geht kein Bild verloren, es kommt nur später:
wer nach der Zeit im Strom wählt, bekommt nach einem Stocken alle Bilder nach. Lehren: was von einem Takt abhängt, an einem Aufbau mit gestörtem Netz messen, nicht an gestellten Daten; die Zeit einer Messung
dort nehmen, wo sie entsteht (bei der Kamera), nicht wo sie ankommt; ein Raster statt eines Abstands, wenn sich nichts summieren darf. Der Aufbau liegt nicht im Repository (er braucht einen RTSP-Server); neu
gebaut ist er in einer Stunde: mediamtx, `ffmpeg -re -f lavfi -i testsrc2 … -f rtsp`, ein asyncio-Proxy, und ein Leser mit Pillow. ffmpeg gibt die Zeit je Bild im Format smjpeg mit (12 Byte Kopf je Bild).

## Eine Rate braucht eine Uhr, und ein Anhang ist nicht allein (2.60.0)

(1) Die Schätzung "Rund 21 GB Video je Kamera und Alarm" kam aus Bytes geteilt durch die Zeit im Strom: eine nach einem Abriss angefangene Bildgruppe (Vollbild und ein Bild, 17 ms) ergab 24,7 MB/s, und der gleitende
Mittelwert brauchte 20 Bildgruppen, um das zu vergessen. Am Messaufbau war die Zahl immer richtig, weil dort nie etwas abriss. Eine Rate gehört über eine Zeitspanne der eigenen Uhr gemessen; und eine Zahl, die der Nutzer
sieht, gehört auch mit einem Abriss geprüft. (2) Die Bildmeldung trug `entity_id`, damit das iPhone beim langen Drücken live zeigt: gut gemeint, nie am Gerät geprüft (stand als offen in den Regeln), und für den Nutzer ein
schwarzes Videofenster statt des Bilds. Was eine fremde App aus einem Feld macht, steht in ihrem Quelltext (`home-assistant/iOS`): nachlesen, bevor ein Feld dazukommt.

## Kopieren statt dekodieren, und was ffmpeg dabei verschweigt (2.59.0)

Der Mitschnitt (`camera_tape.py`) kam aus einer Messung, nicht aus einer Idee: alles dekodieren rund 20 % eines Kerns, unverändert kopieren fast nichts. Was sich erst am Messaufbau zeigte: (1) **Ein dauernder
Dekoder mit `-skip_frame nokey` gibt ein Vollbild erst heraus, wenn das nächste kommt** (eine ganze Bildgruppe später, 2 bis 4 Sekunden): seine Ausgabe hängt an der Umordnung der Bilder. Ein kurzes ffmpeg je
Vollbild (60 bis 170 ms samt Start) liefert sofort, weil das Ende der Eingabe alles herausgibt. (2) **`-fflags nobuffer` verwirft, was ffmpeg beim Untersuchen des Stroms gelesen hat:** aus einer Pipe fehlte
damit die erste Bildgruppe. Für den Film ist das gewollt (kein alter Puffer), für Mitschnitt und Dekoder aus dem Mitschnitt falsch. (3) **Das Format smjpeg endet mit der Marke `DONE`:** ein Leser, der jedes
unvollständige Stück als Abbruch wertet, meldet jedes saubere Ende als Fehler. Das fand erst der Test mit dem echten ffmpeg; nachgebaute Ausgaben enden, wie ihr Autor es sich vorstellt. (4) **Die Länge eines
Bilds steht im MPEG-TS nicht:** fertig ist es erst, wenn das nächste beginnt, und das letzte eines abgerissenen Stroms ist nie sicher ganz. (5) **Ein Parser in Python darf nicht je Paket laufen:** 2700 Pakete
pro Sekunde und Kamera in der Ereignisschleife; gesucht wird mit Bytefolgen (`bytes.translate`, `find`) nur, womit etwas beginnt. (6) **Das Chromium der Tests spielt weder H.264 noch H.265:** das Panel fragt
darum den Browser mit dem Format, das der Server nennt, und die Suite liefert WebM. (7) **Ein Bild je Vollbild kostet auch:** rund 150 ms Rechenzeit je Bild bei 2K in H.265; solange nur PastVision
bereitsteht, genügt eines alle 10 Sekunden. Lehren: vor einem Umbau die Mechanik einzeln am Aufbau prüfen (jede dieser Fragen war in Minuten beantwortet); zu jedem nachgebauten ffmpeg gehört mindestens ein
Test mit dem echten; und die Last gehört mit wenig Rechenleistung gemessen (`taskset` und Endlosschleifen): mit einem Achtel eines Kerns lieferte der Mitschnitt 32 Sekunden lückenlos, wo der Film die Hälfte der
Bilder verlor.

## Der Messaufbau war stärker als der Rechner des Nutzers (2.58.0)

Nach 2.56.0 meldete der Nutzer, es springe "immer noch 3 Sekunden". Der Messaufbau zeigte saubere Zahlen, weil er auf einem schnellen Rechner lief und kleine Testströme in H.264 nahm. Erst die Rückfrage brachte
es: Raspberry Pi, zwei Kameras über RTSP. Gemessen mit einer nachgebauten Kamera in 2304 × 1296, H.265, 20 Bilder/s: alles dekodieren kostet rund 20 % eines Kerns eines Server-Prozessors, nur Vollbilder 2 %,
unverändert kopieren fast nichts. Mit einem Achtel eines Kerns für den Leser: 56 von 119 Bildern, bis 25 Sekunden Rückstand, und Löcher, sobald der RTSP-Server Daten verwirft ("write queue is full"). Lehren:
(1) zuerst fragen, worauf es läuft und wie die Geräte eingebunden sind, dann messen; (2) ein Messaufbau muss auch den schwächsten üblichen Rechner nachstellen (`taskset` und ein paar Endlosschleifen auf
demselben Kern genügen); (3) wer aus einem Videostrom einzelne Bilder greift, dekodiert trotzdem alle: die Last hängt an Auflösung und Bildrate der Kamera, nicht am eigenen Takt. Der Ausweg für kleine Rechner
ist, den Strom unverändert mitzuschneiden und erst bei Bedarf zu dekodieren (HANDOVER, offen).

## Ein Tag prüft noch einmal, und ein Wert von vor dem Warten ist alt (2.56.1)

Der Lauf der CI zum Push von 2.56.0 war grün, der Lauf zum Tag `v2.56.0` rot: derselbe Commit, dieselben Tests, ein anderer Moment. `_still` merkte sich den Takt vor dem Holen des Bilds und rechnete die Pause danach mit diesem Wert.
Meldete sich in der Zwischenzeit jemand mit einem schnelleren Takt an, weckte das niemanden (das Rad schlief nicht, es wartete auf das Bild), und die Pause des alten Takts lief ganz ab. Die alte Fassung las den Takt erst nach dem Bild
und hatte den Fehler nicht. Lehren: (1) nach jedem `await` gilt nur, was danach gelesen wird; ein Ereignis, das "weckt", hilft nur dem, der schläft. (2) Ein grüner Lauf beweist bei Tests mit echter Zeit wenig: vor dem Melden die
betroffene Testdatei vollständig und vielfach parallel laufen lassen, nicht nur den neuen Teil (ich hatte beim vielfachen Lauf gerade die Tests "im Alarm" ausgelassen, um Zeit zu sparen). (3) Der Tag löst die Tests noch einmal aus:
"grün auf `main`" ist nicht "grün am Tag".

## Bild in Bild: nur mit frischem Tippen, nur mit einem Video am Dokument (2.50.0)

`requestPictureInPicture` und `webkitSetPresentationMode` gelingen nur kurz nach einem Tippen (Chrome rund 5 Sekunden), ein Stream von Home Assistant braucht oft länger: darum erst das Video laden,
dann versuchen, und bei einer Ablehnung um ein zweites Tippen bitten. Ein Video innerhalb des Panels endet nach fünf Minuten im Hintergrund, weil Home Assistant das Panel dann entfernt; am
`document.body` bleibt es. Auf dem iPhone läuft HLS ohne JavaScript weiter, WebRTC braucht die offene Verbindung: dort zuerst HLS, sonst überall WebRTC. Der headless Browser der Tests kann beides
echt, mit einem `canvas` als Kamera und zwei `RTCPeerConnection` im Nachbau.

## Der Fokusrahmen des Browsers gehört nicht zum Design (2.50.0)

Ohne eigene Regel zeichnet Safari um ein Textfeld `outline: auto` in der blauen Systemfarbe, ausserhalb des Felds. Im scrollenden Inhalt eines Fensters schneidet der Rand ihn links und rechts ab,
übrig bleiben zwei blaue Striche über und unter dem Feld. Ein Rahmen nach innen (`outline-offset: -1px`) in der Akzentfarbe hat das Problem nicht.

## Tests mit echter Zeit warten auf das Ergebnis, nicht auf die Uhr (2.51.0)

Die Aufgaben der Kameras laufen in echter Zeit. "0,3 Sekunden warten, dann müssen drei Bilder da sein" stimmt auf einem freien Rechner und scheitert in der CI, wo vier Prozesse zugleich rechnen.
`run_for(0.3, until=…)` aus `tests/camera_helpers.py` lässt die Zeit vergehen (so fällt auch auf, was zu viel kommt) und wartet danach höchstens 5 Sekunden auf das Erwartete. Nachstellen lässt sich
so ein Fehler mit zwölf gleichzeitigen Läufen derselben Testdatei. Eine neue Art von Schritt braucht ausserdem einen Blick in alle Suiten, die eine Liste der angenommenen Arten festhalten
(`disarm-e2e.mjs`): nur die Suite der eigenen Funktion laufen zu lassen genügt nicht.
