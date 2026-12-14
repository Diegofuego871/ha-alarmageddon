# Review Bereich `pconf` (Panel: Konfiguration › Aktionen, Anlage, Verschieben, Routinen), Stand main ea9bdb5

## 1. Gelesen

| Datei | Zeilen | vollständig |
| --- | --- | --- |
| `custom_components/alarmageddon/panel/actions.js` | 3041 | ja |
| `custom_components/alarmageddon/panel/system.js` | 1767 | ja |
| `custom_components/alarmageddon/panel/xfer.js` | 204 | ja |
| `custom_components/alarmageddon/panel/routines.js` | 904 | ja |
| `CLAUDE.md` | – | ja (im Kontext) |
| `docs/REVIEW-2026-11-17.md` | 151 | Abschnitt 4 bis 7 ganz, Rest überflogen |
| `docs/LEARNINGS.md` | 716 | nur die Überschriften/Stichpunkte überflogen (wie im Auftrag), nicht ganz gelesen |

Zum Abgleich gezielt gelesen: `common.js` (esc, txt, ic, volumeSlider, onceBtn, copyBtn, iconTitle, askHtml, searchField), `schemas.py` 104–420, `const.py` (Grenzen), `websocket_api.py` 1000–1042 (save_system), Zeilen zu add_code/update_code/backup_create/rename_sound, `routines.py check_routines`, `workflow.step_waits`, `alarmageddon-panel.js` (`_setHtml`, `_fetch`, `_renderDots`, Dialog-Zuhörer, `_dlgDirty`, `_toast`, `_segHtml`), `customsounds.soundBadge`.

Probetests in `/tmp/claude-0/s/987606189313/scratchpad/review/pconf/` (Kopie unter `repo/`, Node-Proben `probe1.mjs`, `probe2.mjs`, Playwright-Proben `repo/tests/panel/probe/{kbd,sys,esc,esc2,rt}.mjs`, eigener Port 9437, Nachbau `ha-sim.html`).

## 2. Befunde

Keiner der Befunde ist P0 oder P1. Alle betreffen nur das Panel (Entwurf, Anzeige); der Server prüft jede Speicherung erneut, ein ungültiger Entwurf führt höchstens zu einer abgelehnten Speicherung.

### PCONF-1 Pfeiltaste schiebt eine Aktion in eine volle Liste (41 von 40 Schritten) — `actions.js:2553-2559`
- Kategorie: Zuverlässigkeit (Panel/Server-Gleichheit) · Priorität P3 · **bestätigt**
- Befund: Im Zweig "über den Rand hinaus" von `onKeyDown` wird die nächste Liste nur nach `_zoneKinds(z).includes(kind)` gewählt, die Kapazität (`_full(next, size)`) wird nicht geprüft; `_moveAcross` prüft sie ebenfalls nicht. Ziehen (`room` in `onPointerDown`) und "Verschieben oder kopieren" (`xfFull` in `_relocate`) prüfen sie.
- Nachweis (Playwright `probe/kbd.mjs`): Liste "entry" mit 40 Schritten, ein "Warten" in "report", Pfeil nach unten am Griff → `vorher: {"entry":40,"entryFull":true}`, `nachher: {"entry":41,...}`. Server: `step_list(valid_entry_step)([...]*41)` → `Invalid: at most 40 steps per list, the steps of groups included`.
- Auswirkung: Entwurf zeigt 41 Schritte, "Speichern" scheitert mit technischer Meldung ("Konnte nicht gespeichert werden: …"). Kein Datenverlust.
- Empfehlung: in `onKeyDown` die Suche auf Listen mit Platz beschränken: `.find((z) => this._zoneKinds(z).includes(kind) && !this._full(z, size))` (size wie in `onPointerDown`); alternativ in `_moveAcross` zentral `if (baseZone(src) !== dstBase && this._full(dst, size)) return null;`. Variante 2 deckt alle Wege ab. Aufwand klein, Suite `actions-e2e.mjs`/`xfer-e2e.mjs` um einen Fall ergänzen.
- Verhalten/Optik: ja (die Taste überspringt eine volle Liste bzw. tut nichts). **Sofort umsetzbar: nein** (sichtbares Verhalten).

### PCONF-2 Panel prüft schwächer als das Server-Schema: "Warten" über 3600 s, Klickziel über 200 Zeichen — `actions.js:336`, `:839`, `:922`, `:1691`, `:1953`
- Kategorie: Zuverlässigkeit (Gleichheit Server/Panel) · P3 · **bestätigt**
- Befund: `toStepBase` für "wait": `Math.max(0, Math.round(...))` ohne `Math.min(3600, …)` (alle anderen Zeiten sind begrenzt). Das Feld "Eigener Pfad" (`ntClickPath`) hat kein `maxlength` und die Prüfungen (`/^\/[^\s]*$/`) keine Länge; Server: `Length(max=200)`.
- Nachweis: Node `probe1.mjs`: `toStep({...seconds: 99999})` → `{"type":"wait","seconds":99999}`; Python: `Invalid: value must be at most 3600 … ['seconds']`, Klickpfad 251 Zeichen → `Invalid: length of value must be at most 200 … ['click_path']`.
- Auswirkung: Übernehmen klappt, "Speichern" scheitert mit englischer Schema-Meldung; betrifft auch feste Meldungen und "Alarm endet" (der ganze Ablauf wird abgelehnt).
- Empfehlung: Variante A (verhaltensneutral bis auf die Grenze): `Math.min(3600, …)` beim Warten wie bei den anderen Dauern, `maxlength="200"` am Pfadfeld und `.length <= 200` in den drei Prüfungen. Variante B: Fehlermeldung `fldNtPathBad` auch für zu lang. Aufwand klein.
- Verhalten: ja (Eingabe wird begrenzt). Sofort umsetzbar: nein (sichtbar).

### PCONF-3 Ungültiger Wert in einem abgeschalteten Modus geht durch die lokale Prüfung — `system.js:239` vs `:1307`
- Kategorie: Zuverlässigkeit · P3 · **bestätigt**
- Befund: `invalid()` prüft nur eingeschaltete Modi, `save()` schickt `mode_settings` für alle drei Modi. Feld leeren (NaN) im Reiter "Nacht", danach "Nacht" ausschalten → Speichern frei, gesendet wird `exit_delay: null`.
- Nachweis (`probe/sys.mjs`): `{"bad1":["night.exit_delay"],"bad2":[],"saveDisabled":false,"night":{"exit_delay":null,…}}`; Server `SECONDS(None)` → `Invalid: expected int`.
- Auswirkung: Speichern scheitert mit technischer Meldung; der Wert ist im ausgeschalteten Modus nicht mehr sichtbar und nicht korrigierbar, bis der Modus wieder eingeschaltet wird.
- Empfehlung: entweder alle Modi in `invalid()` prüfen (Meldung zeigt dann auf einen unsichtbaren Wert, darum zusätzlich beim Ausschalten den gespeicherten Wert zurücksetzen), oder beim Speichern für ungültige Werte abgeschalteter Modi den Wert von `base(s)` senden (wie es `realarm_scopes` schon macht, `system.js:1311`). Empfohlen: zweite Variante (gleiche Logik wie beim Nachalarm). Aufwand klein.
- Verhalten: ja (geringfügig). Sofort: nein.

### PCONF-4 Namensgleichheit der Routinen: Panel `toLowerCase`, Server `casefold` — `routines.js:423`, `:712`
- Kategorie: Zuverlässigkeit (Gleichheit) · P3 · **bestätigt** (Semantik)
- Befund: Panel hält "Stra\u00dfe" (scharfes S) und "Strasse" für verschieden (`node`: `false`), der Server (`check_routines`, `casefold`) für gleich (`python`: `True`) und lehnt die ganze Speicherung der Anlage ab (`invalid_routines` → "rtSaveInvalid").
- Empfehlung: im Panel zusätzlich das scharfe S (`\u00df`) → `ss` normalisieren (`name.toLowerCase().replace(/\u00df/g, "ss")`), genügt für die relevanten Fälle; ein exaktes casefold gibt es in JS nicht. Aufwand sehr klein. Verhalten: ja (Fehler früher im Formular). Sofort: nein.

### PCONF-5 Name eines verknüpften Benutzers über 40 Zeichen lässt sich nicht als Code speichern — `system.js:1133`, `:1222`
- Kategorie: Zuverlässigkeit · P3 · **Verdacht** (Codepfad, nicht durchgespielt)
- Befund: `_syncCodeName` setzt `name.value = user.name` per Programm (umgeht `maxlength="40"`), `_saveCode` sendet ihn; `add_code`/`update_code` verlangen `Length(max=40)`. Laut CLAUDE.md ist der Name bei verknüpftem Benutzer nur Rückfall.
- Auswirkung: Benutzer mit langem Anzeigenamen (> 40) bekommt keinen Code, Meldung "errGeneric".
- Empfehlung: im Panel `name.slice(0, 40)` senden (Server zeigt ohnehin den aktuellen Benutzernamen) oder Server kürzt bei gesetztem `user_id`. Aufwand klein. Sofort: nein.

### PCONF-6 Escape schliesst den Schritt-Editor, der Vorhör-Ton läuft weiter und kann den Routinen-Editor überschreiben — `actions.js:1989-2007`, fehlender `close`-Zuhörer für `#ag-step`
- Kategorie: Zuverlässigkeit/UI · P3 · **bestätigt**
- Befund: `_stopPreview()` und `this.edit = null` laufen nur über "Abbrechen", "Übernehmen" oder Tonwechsel. Escape (Formular unverändert, `_dlgDirty` false) schliesst nativ. `this.edit` bleibt stehen. Endet der Ton später, ruft `done()` `renderEditor()` und schreibt den Aktionen-Editor in `#ag-step`, das sich die Routinen teilen.
- Nachweis: `probe/esc.mjs`: nach Escape `{"open":false,"previewing":"/alarmageddon_sounds/siren.wav","paused":false,"hasEdit":true}`. `probe/esc2.mjs`: Routinen-Editor danach geöffnet, `ended` ausgelöst → `{"before":true,"routineStill":false,"stepEditor":true,"rtForm":true}` (Routinenformular ersetzt durch den Schritt-Editor, `rt.form` bleibt gesetzt).
- Auswirkung: Ton spielt nach dem Schliessen weiter (bei eigenen Tönen bis `MAX_CUSTOM_SECONDS`); öffnet man in dieser Zeit eine Routine, verschwindet ihr Formular. Gegen Regel "Play-Knöpfe" (Stopp beim Verlassen) wie bei `openCsList`, das einen `close`-Zuhörer hat.
- Empfehlung: einmalig in `ActionsUi` (z. B. in `openEditor`/`openPicker`, gemerkt über ein Flag) `this._dlg().addEventListener("close", () => { this._stopPreview(); this.edit = null; })`; zusätzlich in `done()` nur rendern, wenn `this._dlg().open && this.edit`. Aufwand klein, Test in `play-e2e.mjs`.
- Verhalten: ja (Ton stoppt bei Escape). Sofort: nein.

### PCONF-7 Ablauf-Vorschau der Routine folgt einer geänderten Zustandswahl nicht — `routines.js:868-870`
- Kategorie: UI · P3 · **bestätigt**
- Befund: Zweig `rt-state` in `onInput` ruft `_refresh()` nicht (alle anderen Felder tun es); auch `_touched` bleibt ungesetzt.
- Nachweis (`probe/rt.mjs`): `{"changed":true,"flowSame":true,"picked":"abgeschlossen","inFlow":false}`.
- Empfehlung: `this._refresh();` nach der Zuweisung. Verhalten: Vorschau aktualisiert sich (sichtbar). Sofort: nein (sichtbar, aber trivial).

### PCONF-8 `f.extra` wird nie gefüllt: Hinweis "Zusätzlich gesetzt (bleibt erhalten)" ist tot, Kommentar falsch — `actions.js:215, 366-368, 1882-1885, 1959, 2700, 2952`
- Kategorie: Altlast · P3 · **bestätigt**
- Befund: `grep -n extra actions.js` zeigt nur `extra: {}` (blank), Zurücksetzen auf `{}` (2700, 2952) und Lesestellen. `fromStepBase` legt alle Daten eines eigenen Dienstes in `data` (`probe2.mjs`: `extra {} data {"message":"x","unknown_key":5}`). Unbekannte Werte bleiben zwar erhalten (über `data`, Rundlauf geprüft), der Hinweis `fldExtra` erscheint aber nie; Kommentar 1882 behauptet das Gegenteil.
- Empfehlung: Variante A (sofort, verhaltensneutral): `extra` samt Zeilen 1883–1885, `&& !f.extra[k]` (1959) und den Zuweisungen 2700/2952 entfernen, `toStepBase` auf `Object.entries(f.data)`; Texte `fldExtra` (strings.js EN/DE) entfernen. Variante B: in `fromStepBase` unbekannte Schlüssel nach `extra` verschieben (dann erscheint der Hinweis; sichtbare Änderung, mit Nutzer klären).
- Sofort umsetzbar (A): ja. Patch: in `blank()` `, extra: {}` entfernen; Zeile 368 `for (const [k, v] of Object.entries(f.data))`; Zeilen 1882–1885 entfernen; in 1959 `&& !f.extra[k]` entfernen; 2700 und 2952 `form.extra = {};`/`f.extra = {};` entfernen; `fldExtra` aus `strings.js` (beide Sprachen). Test: Node-Rundlauf `toStep(fromStep(x))` gleich `x.data` für einen eigenen Dienst mit unbekanntem Schlüssel, `tests/test_translations.py` (Schlüsselgleichheit).

### PCONF-9 Toter Zweig `data-wf="f"` mit `data-key` "domain"/"service" — `actions.js:2948-2953`
- Kategorie: Altlast · P3 · **bestätigt**
- Nachweis: Ausgegebene `data-wf="f"`-Schlüssel: gCount, gName, gSeconds, ntClickPath, ntMessage, ntTitle, playSeconds, seconds, sound, undoSeconds (grep). Domäne und Dienst laufen über `_cbox` (`data-wf="cb"`/`"cb-pick"`).
- Sofort umsetzbar: ja. Patch: den `if (key === "domain" || key === "service") { … this.renderEditor(); } else if` durch `if` beim Zweig `key === "sound"` ersetzen. Test: Suite `actions-e2e.mjs` (eigene Aktion wählen) bleibt grün.

### PCONF-10 Feld `repeat` im Formular wird nie gelesen — `actions.js:215, 239`
- Altlast · P3 · **bestätigt**: gesetzt in `blank()` und beim Lesen alter Alarmtöne, `toStepBase` schreibt es nie (`grep '\.repeat\b'` keine Lesestelle). `step.repeat` wird nur zum Umrechnen in `playSeconds` gebraucht (alte Form, bleibt). Sofort: ja — `repeat: 3` aus `blank()` und `repeat: step.repeat || 1,` aus Zeile 239 entfernen; Test: Rundlauf eines alten Tons `{type:"sound",repeat:3,sound:"siren"}` ergibt `duration` 12 wie bisher.

### PCONF-11 Veraltete oder verrutschte Kommentare
- Altlast · P3 · **bestätigt**, alle sofort umsetzbar (nur Kommentare, kein Test nötig ausser Syntaxprüfung):
  - `system.js:1-2`: nennt "Verhalten bei offenen Sensoren, Zeitplan" (gibt es nicht mehr: Routinen seit 1.44.0) und "Sicherung (sofort)" (automatisches Backup ist seit 1.55.0 Entwurf). Neu: "Modi, Nachalarm, Zeiten, Routinen, Selbsttest-Abstand, automatisches Backup, Akzentfarbe (Entwurf mit Speichern); dazu Codes pro Person, eigene Töne und Backups (sofort)".
  - `system.js:1372`: "Automatische Sicherung: Schalter und Abstand gelten sofort …, nicht als Entwurf" steht über `bk-sort` und widerspricht `system.js:117`/`ab-on` (Entwurf). Entfernen.
  - `system.js:694-699`: Kommentare zu `_deleteHtml` und `_wizardHtml` stehen über `_accentHtml`; zu den jeweiligen Methoden verschieben.
  - `actions.js:67`: verwaister Kommentar "Alarmton und Aktivierungston teilen sich die Felder" vor `MAX_STEPS`. Entfernen.
  - `actions.js:96-99`: Kommentar zu `waitIcons` steht vor `TONE_KINDS`. Reihenfolge tauschen.
  - `actions.js:1447`: "Nicht abwarten: … sinnvoll für lange Töne" beschreibt den abgeschafften Schalter. Entfernen.
  - `actions.js:2282-2284`: Beschreibung von `_moveAcross` steht über `_confirmGroupMove`. Verschieben.
  - `actions.js:806-807`: "Möglich sind Gerät, Ton, Warten, Szene, eigene Aktion" – auch Aktivierungston und HealthCheck (`AFTER_KINDS`). Ergänzen.

### PCONF-12 Exporte ohne Abnehmer — `actions.js` (`baseZone`, `groupIndex`, `groupWaitSum`, `groupRound`, `KINDS`, `normEnd`, `normNotice`, `fromStep`, `toStep`), `system.js` (`stMinutes`, `bkSize`, `codeWeakness`)
- Altlast · P3 · **bestätigt**: grep über `panel/` und `tests/` (py, mjs, js, html) findet keinen Import; `NOTICE_KINDS`, `NOTICE_TOKENS`, `ALARM_KINDS`, `NOTIFY_TOKENS`, `noticeKinds` liest `tests/test_alarm_kinds.py` als Text (behalten). Harmlos; `export` lässt sich entfernen oder bewusst für künftige Node-Tests behalten. Sofort: ja, aber Nutzen gering – Empfehlung: lassen und als Testschnittstelle dokumentieren (die Node-Probe hier nutzte genau diese Exporte).

### PCONF-13 Wiederholen (Redo) kann einen Entwurf vor einer Server-Änderung zurückholen — `actions.js:1194-1242`
- Kategorie: Zuverlässigkeit (Entwurf) · P3 · **Verdacht** (Codepfad, nicht durchgespielt)
- Befund: Nach "Rückgängig" bis zum gespeicherten Stand ist `draft` null, `redoStack` hält den alten Entwurf (vollständige Kopie aller Listen). Ändert inzwischen ein anderes Gerät die Abläufe (Abruf alle 30 s), holt "Wiederholen" den alten Entwurf zurück; die fremde Änderung stünde als "Änderung" da und würde beim Speichern überschrieben. `_noteUndo` leert bei `!draft` nur den Undo-, nicht den Redo-Stapel. Widerspricht der Regel "Entwürfe und Daten des Servers (seit 1.91.0)".
- Empfehlung: beim Merken des Redo-/Undo-Stands die Signatur der Serverdaten mitspeichern (`canon` der gespeicherten Listen) und Stände mit anderer Signatur verwerfen; einfacher: in `_fetch` bei geänderten Serverdaten `actions._clearUndo()` aufrufen, wenn kein Entwurf offen ist. Aufwand klein. Sofort: nein.

### PCONF-14 `system.save()`: drei Aufrufe nacheinander, Teilfehler und Eingaben während des Speicherns — `system.js:1296-1349`
- Zuverlässigkeit · P3 · **Verdacht**
- Befund: `save_system`, dann `save_notify` (Selbsttest-Abstand), dann `save_auto_backup`. Scheitert der zweite oder dritte, ist die Anlage schon gespeichert (lokales `s` angepasst), `_reloadWait` wird nie aufgerufen, die Meldung sagt pauschal "Konnte nicht gespeichert werden". Ausserdem setzt `this.draft = null` nach den `await` auch Änderungen zurück, die der Nutzer während des Speicherns gemacht hat (Felder sind nicht gesperrt). Ebenso `actions.save()` (`this.draft = null` nach `await`, `actions.js:2081`).
- Empfehlung: Teilfehler gezielt melden und nach erfolgreichem `save_system` trotzdem `_reloadWait`; während `saving` die Seite sperren oder den Entwurf vor dem Senden kopieren und nur verwerfen, wenn er unverändert ist. Sofort: nein.

### PCONF-15 Fehler beim ersten Laden der Backups zeigt "Noch kein Backup" bis zum Neuladen — `system.js:814-827`
- Zuverlässigkeit/UI · P3 · **bestätigt** (Code): `catch { this.backups = []; }`, neu geladen wird nur bei `backups === null`. Ein Verbindungsfehler beim ersten Zeichnen lässt Liste und Zeile "Letztes Backup" leer erscheinen. Regel "Nachladen und Verbindung (1.145.0)": Inhalt stehen lassen und bald wieder fragen.
- Empfehlung: im Fehlerfall `backups` auf `null` lassen und mit Zeitgeber erneut laden (wie `log.js`), Liste zeigt bis dahin die Ladeanzeige. Sofort: nein (sichtbar).

### PCONF-16 Keine Gleichheitsprüfung Panel/Server für die Grenzen dieses Bereichs
- Tests · P3 · **bestätigt**
- Befund: Panel-Konstanten `MAX_STEPS`, `GROUP_MAX_STEPS`, `GROUP_MAX_ROUNDS`, `GROUP_MIN_ROUND`, Gruppenname 40, `MAX_CODES`, `MAX_ROUTINES`, `MAX_TIMES`, `MAX_LEAVES`, `MAX_GROUPS`, `HOLD_MAX`, `NAME_MAX` 45, `ST_MIN`, `REALARM`, `WINDOW`, `MAX` 3600, Grenzen 300/600/3600 der Töne, `keep` 1–50 sind heute alle gleich wie `const.py`/`schemas.py` (geprüft), aber kein Test vergleicht sie (anders als `test_alarm_kinds.py`). PCONF-2 zeigt, dass eine fehlende Grenze unbemerkt bleibt.
- Empfehlung: Test nach dem Muster von `test_alarm_kinds.py`, der die Konstanten aus den JS-Dateien liest und mit `const.py` vergleicht. Sofort umsetzbar: ja (nur Test, kein Verhalten).

### PCONF-17 Kleinigkeiten (P3, Härtung/Wartbarkeit)
- `actions.js:1588` `<option value="${s.id}">` ohne `esc()` (IDs der mitgelieferten Töne, Konstanten des Servers): **bestätigt**, kein ausnutzbarer Weg, Härtung. Sofort umsetzbar: ja — `value="${esc(s.id)}"`, Test: Suite mit Tonauswahl unverändert.
- `actions.js:1801` `copy.dataset.value = address` setzt bei fehlender Adresse den Text "null" (Knopf verborgen): harmlos, `address || ""`.
- `xfer.js:202` `baseOf` verdoppelt `actions.baseZone`; ein Import wäre zirkulär (actions lädt xfer mit Top-Level-Await), die Verdopplung ist begründet – nur Kommentar ergänzen.
- Sechs fast gleiche `plus`-Bausteine (`_reportHtml`, `_delayHtml`, `_armedPointHtml`, `_disarmedHtml`, `_afterHtml`, `_groupCard`) und vier gleiche sortierbare Tabellenköpfe `th` (system.js Codes/Töne/Backups, routines.js): Wartbarkeit, Zusammenlegen bei Gelegenheit.
- `actions.js:543` `_full(zone, extra)` prüft die Gruppengrenze immer mit +1 statt `extra` (heute ohne Wirkung, weil nie mehrere Schritte in eine Gruppe kommen).
- Nebenbei (anderer Bereich): `const.py:421` und `:478` definieren `GROUP_NAME_MAX` zweimal für zwei verschiedene Dinge (Name der Empfängergruppe, Name der Aktions-Gruppe); die zweite überschreibt die erste. Heute beide 40. Empfehlung: `RECIPIENT_GROUP_NAME_MAX` und `GROUP_NAME_MAX` trennen.

## 3. Geprüft und in Ordnung

- XSS: alle `${…}` in den vier Dateien durchgesehen (Liste aller Ausdrücke ohne `esc`/`txt`/`ic` per grep, jeder einzeln geprüft). Namen von Routinen, Codes, Backups, Tönen, Diensten, Entitäten, Bereichen, Feldbeschreibungen, Beispielen, Einheiten, HealthCheck-Zusatz und Vorschau, Texte der Meldungen und Platzhaltervorschau gehen durch `esc()`/`txt()`; Zahlen in Attributen aus fremden Dienstbeschreibungen über `attrNum`/`attrStep`; `style` nur aus festen Tabellen (`PHASE_COLOR`, `accentColor` aus `ACCENTS`). Direkte `innerHTML`-Zuweisungen (system.js 417, 423, 573, 684, 810, 832, 977, 1115, 1449, 1697, 1705, 1728; routines.js 705, 847, 853, 857, 884, 893; actions.js 1792, 2578, 2933, 2942, 2969) bekommen nur so gebautes HTML. Ausserhalb: `host._toast` setzt `textContent`, `_segHtml` maskiert die Beschriftung, `summaryRow`/`uploadHtml` maskieren (Stichprobe). `askHtml` maskiert vor dem Fettsetzen.
- Codes: kein gespeicherter Code im Panel (Server liefert nur id, name, user_id); Auge nur am getippten Feld; Passwortfelder werden beim Schliessen geleert (host); `codeWeakness` lokal, der Code verlässt das Fenster nur mit `add_code`/`update_code`.
- Doppelklick: `saveCode`, `createBackup` (auch Enter), `importGo`, `_csRenameOk` über `_sendOnce`; Upload über `busy`; Speichern über `saving`; Löschen/Entfernen über die Rückfrage.
- Backup-Upload: Teile in Zeichen (Server zählt ebenso Zeichen, `BACKUP_UPLOAD_CHUNK_MAX` 500 000), Ersatzzeichenpaare nicht zerschnitten, Abbruch gibt den Upload frei, verworfener Dialog ebenso.
- Grenzen Panel = Server (siehe PCONF-16), erlaubte Schrittarten je Liste (`_zoneKinds` vs `AFTER/ARMED/ARMING/ENTRY/DISARMED_STEP_TYPES`, `GROUP_EXCLUDED`), "bis deaktiviert" nur im Alarm, `waits()` = `workflow.step_waits` (inkl. `detach`, `delay`, Dauer 0, Gruppen), `UNDO_SERVICES`, `wait_undo` nur mit `wait` und `undo_after`.
- Routinen: Zustände Eingangsverzögerung/Alarm beim Scharfschalten werden beim Wechsel des Ziels entfernt (`_setAction`), Bestätigung `unsafe` erzwingt "nur deaktiviert" beim Ausschalten, Grenzen und Zeitfenster wie `check_routines`; Löschen über das Objekt, nicht den Index.
- Verschieben/Kopieren (`xfer.js`, `_relocate`): Kapazität, erlaubte Ziele, Rückfrage bei Gruppen, "Rückgängig" nur bei unverändertem Entwurf.
- Zuhörer: `openCsList`, `askRestore`, `hc-open` mit `once`; Routinen-Editor bindet einmal (`_bound`); `openAccent` ersetzt `onclose`; `_watchTest` endet nach 70 s; kein dauerhaftes Leck gefunden (siehe PCONF-6 für den fehlenden Zuhörer).
- Kein statischer Import zwischen Panel-Modulen (nur `await import(...${V})`).
- Toter Code bei Methoden: jede Methode der vier Klassen hat mindestens einen Aufruf im Panel (Skript über alle `.js`), gegengeprüft für mehrdeutige Namen (`marksFit` in selftest.js, `codeSwitchesHtml` im Assistenten, `rt.dirty` im Host). Tote Zweige: siehe PCONF-8, -9, -10.

## 4. Messungen

- `_entitiesAll` (Liste aller Entitäten mit `localeCompare` sortiert, je Tastendruck im Auswahlfeld): 4,67 ms je Aufruf bei 3000 erfundenen Entitäten, gemessen in Node 22 (nicht im Browser). Unkritisch.
