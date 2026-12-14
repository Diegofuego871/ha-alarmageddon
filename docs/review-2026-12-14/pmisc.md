# Code-Review Bereich `pmisc` (Commit ea9bdb5)

## 1. Gelesen

Alle unter `custom_components/alarmageddon/panel/`, jede vollständig, Zeile für Zeile:

| Datei | Zeilen | vollständig |
| --- | --- | --- |
| wizard.js | 1319 | ja |
| groups.js | 1060 | ja |
| delivery.js | 484 | ja |
| healthcheck.js | 549 | ja |
| healthlog.js | 769 | ja |
| selftest.js | 539 | ja |
| replay.js | 549 | ja |
| plancard.js | 464 | ja |

Zum Vergleich gezielt gelesen (nur die betroffenen Teile): `delivery_schedule.py` (ganz), `delivery.py` 396–600 (`_check_member`), `delivery_log.py` 88–115, `settings.py` 327–418 (HealthCheck-Prüfung, `apply_fail_suffix`), `const.py` (WIZARD_*, DELIVERY_*, NOTIFY_TYPES), `selftest.py` (Codes), `healthcheck_log.py` (Prüfung der Arten), `websocket_api.py` (Schemas `sensor_candidates`, `test_delivery`, `preview_group`), `tests/test_security.py` (COMMANDS, VIEWER_COMMANDS), Teile von `common.js`, `sensorview.js` und `plan.js` (`esc`, `txt`, `askHtml`, `copyBtn`, `img`, `gc`, `keepImages`, `bodyHtml`), `alarmageddon-panel.js` `_loadCandidates`.

## 2. Befunde

### PMISC-1 Dashboard-Karte fragt nach dem Entfernen weiter beim Server nach (Speicherleck, endloses Nachfragen)
- Datei: `plancard.js:291–325` (`_load`), `:196–207` (`disconnectedCallback`)
- Kategorie: Zuverlässigkeit / Performance (Listener-, Timer- und Speicherleck)
- Priorität: P2
- Status: **bestätigt** (Probe im Browser)
- Befund: `disconnectedCallback` löscht nur den Zeitgeber, der *gerade* aussteht (`clearTimeout(this._retry)`). Läuft beim Entfernen der Karte eine Anfrage `plan_view`, setzt ihr `catch` danach einen neuen `_retry` (Verbindungsfehler alle 5 s, andere Fehler 5 s, dann alle 60 s). `_load` prüft `isConnected` nicht, also bleibt die Kette bestehen, solange der Fehler dauert. Eine abgehängte Karte hält dabei sich selbst, PlanUi und alle Planbilder im Speicher.
- Nachweis: Seite `tests/panel/sim/probe-plancard.html` in der Kopie: Karte mit gefälschtem `hass`, `callWS` lehnt nach 300 ms ab, die Karte wird nach 100 ms entfernt (Anfrage läuft noch):
  ```
  unknown_error  Aufrufe beim Entfernen: 1  nach 16 s: 2  Karte im DOM: false
  3 (Verbindung) Aufrufe beim Entfernen: 1  nach 16 s: 4  Karte im DOM: false
  ```
  Mit dem Patch unten: beide Fälle `nach 16 s: 1`.
- Auswirkung: Wand-Tablet oder Dashboard, das beim Neustart von Home Assistant gewechselt wird: jede entfernte Karte fragt alle 5 s (bis zur Wiederverbindung) oder bei einem bleibenden Fehler (z. B. Integration nicht geladen, `unknown_command`) für immer alle 60 s nach. Last gering, Speicher wächst mit jeder neu erzeugten Karte.
- Empfehlung: in `_load` früh aussteigen, wenn die Karte nicht im Dokument steht. `connectedCallback` lädt beim Wiedereinhängen ohnehin neu. Aufwand: eine Zeile.
- Verhalten oder Optik ändern sich: nein (eine eingehängte Karte verhält sich gleich).
- **Sofort umsetzbar: ja.**
  - Patch `plancard.js`:
    alt: `    if (!hass?.callWS || !entity || this._loading) return;`
    neu: `    if (!hass?.callWS || !entity || this._loading || !this.isConnected) return;`
  - Test: Fall in `plancard-e2e.mjs` wie die Probe oben: Karte entfernen, während `callWS` hängt und dann ablehnt, 6 s warten, Zahl der Aufrufe bleibt gleich. Mit dem Patch bestehen `plancard-e2e.mjs` (228/228) und `plancardswitch-e2e.mjs` (16/16) in der Kopie.

### PMISC-2 Empfangsprüfung: "Nur Auffälliges" zählt nur unter den neuesten 300 Prüfungen, `notable_total` des Servers wird nie gelesen
- Datei: `delivery.js:410–417` (`_callsSpec`), Server `delivery_log.py:96–103`
- Kategorie: Wartbarkeit / Fehlfunktion der Anzeige
- Priorität: P2
- Status: **bestätigt** (Code)
- Befund: Der Server schickt `calls` (höchstens `EVENTS_MAX` = 300 neueste) und `notable_total` (alle auffälligen im Zeitraum). Das Panel filtert mit der Pille "Nur Auffälliges" die 300 gezeigten Zeilen und zeigt `shown.length` als Zahl: `total: this.onlyNotable ? shown.length : total`. `notable_total` kommt im Panel nirgends vor (`grep` findet es nur in `delivery_log.py`, `tests/test_delivery_api.py` und im Nachbau). Ältere auffällige Prüfungen im Zeitraum fehlen in Liste und Zahl. Der Hinweis `svListTruncated` nennt dabei die Zahl *aller* Prüfungen.
- Auswirkung: Bei minütlichem oder stündlichem Rhythmus (7 Tage minütlich sind 10 080 Prüfungen, 1 Jahr stündlich 8 760) zeigt "Nur Auffälliges" zu wenig oder gar nichts, obwohl es Ausfälle gab. Das widerspricht der Regel aus 1.66.1 (die Zahl folgt genau dem Zeitraum).
- Empfehlung: Variante A: Zahl aus `notable_total`, Hinweis "neueste N von M auffälligen". Variante B, besser: der Server schickt zusätzlich `notable` (höchstens 300 Zeilen), das Panel zeigt sie bei der Pille. B ist eine kleine Erweiterung der WS-Antwort plus ein Test in `test_delivery_api.py`. Aufwand klein.
- Verhalten oder Optik ändern sich: ja (Zahl und Zeilen unter "Nur Auffälliges").
- Sofort umsetzbar: nein (sichtbar).

### PMISC-3 Zeitleiste der Empfangsprüfung rechnet die letzte Stufe im Expertenmodus anders als der Server
- Datei: `groups.js:607–613` (`_stageWaits`), Verwendung in `_flowHtml` 555/563/570–571. Server: `delivery_schedule.py:213–221`
- Kategorie: Wartbarkeit / Logik doppelt in Server und Panel
- Priorität: P3
- Status: **bestätigt** (Abgleich mit 20 000 Zufallseinstellungen)
- Befund: `own(n)` nimmt im Expertenmodus jede gültige `wait_after[n]`, auch für eine Stufe, die nicht in `_waitKeys` steht. Das ist die letzte Stufe ohne "erneut versuchen" (oder nur Stufe 3). Diese Zeit wird nicht angezeigt und nie gesendet (`_dlPayload`). Der Server nimmt dort den automatischen Anteil (`_auto_round`). Die Zeitleiste setzt die Zeile "Ab hier geht nichts mehr hinaus" (`dlFlowIdle`) darum an eine Zeit, die aus einem unsichtbaren Feld stammt. Das widerspricht der Zusage "rechnet wie `_check_member`".
- Nachweis: `xcheck.mjs` und `xcheck.py` in `$D`: Panel-Funktionen in Node, Ergebnis durch `valid_delivery_config` und den Server:
  ```
  problem 0      (expert_problem: in allen 20 000 Fällen gleich)
  win 0          (again_window gleich)
  waits 7868     Abweichung bei gesendeter Wartezeit: 0, bei nicht gesendeter: 7868, ohne Expertenmodus: 0
  ```
  Beispiel: Stufen [1, 3], Frist 38 Tage, ohne Wiederholung. Panel: Stufe 3 wartet 33 Tage, also Zeile "nichts mehr" bei 35 Tagen. Server: 19 Tage.
- Auswirkung: nur Anzeige. Es geht in beiden Fällen nichts mehr hinaus, die Zeitangabe der Zeile ist aber falsch.
- Empfehlung: in `_stageWaits` `own(n)` nur für `n` in `_waitKeys(c)` und den Rückfall wie der Server rechnen (`_round(c, fail)` mit der Anzahl des Expertenmodus). Den Abgleich `xcheck` als Fall in `review-e2e.mjs` übernehmen. Aufwand klein.
- Verhalten oder Optik ändern sich: ja (eine Zeitangabe der Zeitleiste).
- Sofort umsetzbar: nein (sichtbar).

### PMISC-4 Vorschau und "Fehler-URL" des HealthCheck weichen in Sonderfällen vom tatsächlich gesendeten Aufruf ab
- Datei: `healthcheck.js:63–85` (`applySuffix`), Anzeige `healthcheck.js:314/320`, `healthlog.js:755/762`. Server: `settings.py:343–361` (`apply_fail_suffix`)
- Kategorie: Wartbarkeit / Logik doppelt; am Server ein kleiner Fehler
- Priorität: P3
- Status: **bestätigt** (Probe `sfx.py` / `sfx.mjs`)
- Befund: Der Kommentar sagt "Wie der Server", gerechnet wird aber verschieden:
  ```
  ANDERS 'https://h.example/p?a=1' + '/fail?x=1': Server='https://h.example/p/fail?x=1?a=1'  Panel='…/p/fail%3Fx=1?a=1'
  ANDERS 'https://h.example/p' + '?msg=a~b*c':     Server='…?msg=a~b%2Ac'                  Panel='…?msg=a%7Eb*c'
  ANDERS 'https://H.Example/p/' + '/fail':          Server='https://H.Example/p/fail'       Panel='https://h.example/p/fail'
  ANDERS '…/ping/x' + '/fail#frag':                 Server='…/x/fail#frag'                  Panel='…/x/fail%23frag'
  ```
  `valid_fail_suffix` nimmt `/fail?x=1` an, und der Server baut daraus mit einer vorhandenen Abfrage `?x=1?a=1`, eine kaputte Adresse.
- Auswirkung: Der Kopierknopf "Fehler-URL" im Protokoll liefert in diesen Fällen etwas anderes, als der Server aufruft. Nur bei ungewöhnlichen Zusätzen. Die bekannten Dienste (`KNOWN`) sind nicht betroffen.
- Empfehlung: Server: Zusatz mit "/" nur ohne `?` und `#` erlauben (`valid_fail_suffix`), sonst ablehnen. Panel ebenso (`_formProblems`). Die Fehler-URL im Protokoll vom Server liefern lassen statt sie im Panel zu rechnen. Ändert, was gespeichert werden darf: vorher mit dem Nutzer absprechen.
- Verhalten oder Optik ändern sich: ja (Prüfung des Zusatzes).
- Sofort umsetzbar: nein.

### PMISC-5 Kein Test hält `WZ_STEPS` (Panel) und `WIZARD_STEPS` (Server) gleich
- Datei: `wizard.js:13`, `const.py:269`
- Kategorie: Tests
- Priorität: P3
- Status: **bestätigt**: heute gleich; `grep` findet keinen Test, der beide vergleicht. CLAUDE.md verlangt, dass ein neuer Schritt beide ergänzt.
- Auswirkung: Ein Schritt nur im Panel liefe beim Speichern in `vol.In(WIZARD_STEPS)` (Fehler wird verschluckt, `_persist`), und "Später" führte nicht dorthin zurück.
- **Sofort umsetzbar: ja** (nur ein Test). Neu `tests/test_wizard.py` (Test in der Kopie erst grün, mit vertauschter Reihenfolge rot):
  ```python
  import re
  from pathlib import Path
  from custom_components.alarmageddon.const import WIZARD_STEPS

  PANEL = Path(__file__).parent.parent / "custom_components" / "alarmageddon" / "panel"

  def test_wizard_steps_match_the_panel() -> None:
      text = (PANEL / "wizard.js").read_text(encoding="utf-8")
      m = re.search(r"export const WZ_STEPS = \[([^\]]*)\]", text)
      assert m is not None
      assert tuple(re.findall(r'"([a-z_]+)"', m.group(1))) == WIZARD_STEPS
  ```

### PMISC-6 Ping-URL im Protokoll: Auftrag und CLAUDE.md sagen nicht dasselbe
- Datei: `healthlog.js:12–13`, `:755–762` (Kachel "Dienst": URL ganz und Fehler-URL, je mit Kopierknopf)
- Kategorie: Security (Vorgabe)
- Priorität: P3
- Status: **nicht beurteilbar** (Vorgaben unklar)
- Befund: Laut Review-Auftrag darf die Ping-URL nur im Formular stehen, "sonst nirgends (Liste, Protokoll)". CLAUDE.md nennt als Ausnahme "die Ping-URL steht im Panel (im Formular ganz; die Liste zeigt seit 1.160.0 …)". Der Kopf von `healthlog.js` beruft sich auf den Entscheid "Ganz zeigen" auch für die Kachel "Dienst". Die Daten des Protokolls selbst enthalten keine URL (geprüft). Die Kachel zeigt `item.url` aus `_data.healthchecks`, und das bekommen nur Administratoren.
- Empfehlung: beim Nutzer klären, ob die Kachel "Dienst" unter "im Panel" fällt. Falls nein: dort nur Rechnername und Kopierknopf ohne sichtbaren Text.
- Sofort umsetzbar: nein.

### PMISC-7 Einrichtungsassistent holt die Kandidaten des ganzen Hauses zweimal hintereinander
- Datei: `wizard.js:198–208` (`_loadCandidates`)
- Kategorie: Performance
- Priorität: P3
- Status: Doppelaufruf **bestätigt** (Code), Kosten **nicht gemessen**
- Befund: zuerst `h._loadCandidates()` (`sensor_candidates` ohne Messwerte), dann `sensor_candidates` mit `measures: true`. Die zweite Antwort enthält alles, was die erste liefert. `ws_sensor_candidates` läuft im Event-Loop, und CLAUDE.md warnt genau davor (Regel "Geschwindigkeit der Übersicht").
- Empfehlung: ein Aufruf mit `measures: true`, daraus `h._candidates` (ohne `kind === "value"`, ausser bei eingeschalteter Überwachung) und `this.measures` füllen. Vorher messen (grosses Haus im Nachbau, `?house=`). Aufwand klein.
- Verhalten: nein. Sofort umsetzbar: nein (Inhalt von `h._candidates` muss genau gleich bleiben, braucht Prüfung).

### PMISC-8 Planbilder der Karte werden beim Entfernen und beim Wechsel der Anlage nie freigegeben
- Datei: `plancard.js:119–126` (`setConfig` setzt `this.plan = null` ohne `gc`), `:196–207` (`disconnectedCallback`). blob-Adressen aus `plan.js:957/1013`
- Kategorie: Performance (Speicherleck)
- Priorität: P3
- Status: Code-Pfad **bestätigt**. Wie oft Home Assistant Karten neu erzeugt (Wechsel des Dashboards, Bearbeiten): **Verdacht**
- Befund: `URL.createObjectURL` wird nur in `PlanUi.gc()` freigegeben. Die Karte ruft `gc` nur bei `not_found`. Ein anderes `entity` im Karteneditor und jede verworfene Karte lassen ihre blob-Adressen bis zum Neuladen der Seite liegen (Bilder bis 2400 px, SVG gerastert bis 4096 px).
- Empfehlung: vor `this.plan = null` und in `disconnectedCallback` alle blob-Adressen freigeben, etwa mit einer kleinen Methode `PlanUi.releaseAll()`. Beim Wiedereinhängen lädt `img()` neu. Aufwand klein.
- Verhalten: nein (beim Wiedereinhängen kurz die Ladeanzeige des Bildes). Sofort umsetzbar: nein (berührt plan.js, braucht eine Suite).

### PMISC-9 Toter Code und veraltete Kommentare
- Kategorie: Altlast. Priorität: P3. Status: **bestätigt**
  - `healthlog.js:413–425` `_okSpans`: nirgends aufgerufen (`grep` über Panel, Tests, Nachbau findet nur die Definition).
  - `selftest.js:285` `if (p.code === "start_failed") return true;`: unerreichbar, `RED_CODES` (Zeile 15) enthält `start_failed` schon. Der Kommentar "rot statt gelb" (Zeile 11) steht über `CODE_ICON` statt über `RED_CODES`.
  - `export const short` in `groups.js:57` und `delivery.js:24`: identisch, von keinem Modul importiert. Der Export ist überflüssig, die Funktion doppelt.
  - `wizard.js:569–571` `_chap`: wörtlich `common.js chapter` (ohne `extra`), doppelt.
  - `healthcheck.js:4,6–7`: "Die URL steht ganz in der Tabelle", "in der Liste … die URL darunter gekürzt (ganz im Tooltip …)". Seit 1.160.0 falsch: die Liste zeigt den letzten erfolgreichen Aufruf (Zeile 257).
  - `wizard.js:2–3`: "wenn passende Sensoren da sind, die Überwachung". Seit 1.181.0 erscheint sie, wenn sie unter "Modi" eingeschaltet ist (Zeile 71–77). Ebenso der Docstring von `ws_sensor_candidates` (`websocket_api.py:400–403`).
- Empfehlung: entfernen bzw. Kommentare nachführen.
- **Sofort umsetzbar: ja** (kein Verhalten, kein Bild). Patches:
  - `healthlog.js`: Methode `_okSpans` (Zeilen 412–425 samt Kommentar) löschen.
  - `selftest.js`: Zeile `    if (p.code === "start_failed") return true;` löschen. Den Kommentar `// Befunde, die einen Alarm verhindern oder stumm machen können: rot statt gelb` vor `const RED_CODES` stellen.
  - `groups.js:57` `export const short` → `const short`; `delivery.js:24` ebenso.
  - Kommentare in `healthcheck.js` 4–7 und `wizard.js` 2–3 nachführen.
  - Absicherung: `node --input-type=module --check` je Datei, Suiten `selftest-e2e.mjs`, `hclog-e2e.mjs`, `delivery-e2e.mjs`.

### PMISC-10 Zeile des Selbsttests ist vor der ersten Prüfung grün statt grau
- Datei: `selftest.js:62` (`tileRow`)
- Kategorie: Wartbarkeit (Logik dreifach). Priorität: P3. Status: **bestätigt** (Code)
- Befund: `tileRow` rechnet den Ton selbst mit `: "ok"`. `tone()` (Zeile 48–51, laut Kommentar "grau vor der ersten Prüfung") und `tileHalf` geben dagegen `""`. Vor der ersten Prüfung steht "noch nicht geprüft" mit grünem Symbol.
- Empfehlung: `tileRow` und `tileHalf` nutzen `this.tone()`.
- Optik ändert sich: ja (grau statt grün, wenige Minuten nach dem Start). Sofort umsetzbar: nein.

### PMISC-11 Vergleich mit `innerHTML` beim Tippen im HealthCheck-Formular
- Datei: `healthcheck.js:370`
- Kategorie: Wartbarkeit (LEARNINGS "Nie mit innerHTML vergleichen"). Priorität: P3. Status: **bestätigt**
- Befund: Probe im Browser: Text mit `'` (`esc` → `&#39;`) und SVG-Symbole serialisiert der Browser anders. Solche Teile werden darum bei jedem Tastendruck neu geschrieben. Heute ohne sichtbare Folge (die Felder selbst sind ausgenommen).
- Empfehlung: zuletzt geschriebenes HTML je Teil merken (wie `_setHtml`). Sofort umsetzbar: ja, aber geringer Nutzen; nur bei Gelegenheit.

## 3. Geprüft und in Ordnung
- **XSS**: jedes `innerHTML` und Template der acht Dateien geprüft. Namen, Dienste, Gruppen, Befunde, Ereignisse, Stockwerke, Titel gehen durch `esc()` oder `txt()` (diese escapen, auch `askHtml`, `copyBtn`, `searchField`, `iconTitle`, `chapter`). Unescapte Werte sind feste Schlüssel, Zahlen oder serverseitig auf Listen geprüft: `kind` im HealthCheck-Protokoll (`healthcheck_log.KINDS/EVENT_KINDS`, auch beim Backup), Arten der Empfangsprüfung über `kindOf`, `floorIcon` über `FLOOR_ICONS`, Akzentfarbe über `accentColor`, `style` nur mit Zahlen. Unescapte Übersetzungen mit HTML (`wzL_*`, `wzLimits`) enthalten nur Zahlen als Platzhalter.
- **Links**: der Dashboard-Link (`healthlog.js:758`) und die Beispiele (`healthcheck.js:198`) haben `target=_blank rel="noopener noreferrer"`. `page_url` lässt der Server nur mit http/https zu (`valid_healthcheck_url`, auch beim Backup über `valid_healthchecks`). `javascript:` ist ausgeschlossen. Das Panel prüft beim Speichern zusätzlich (`validUrl`).
- **Ping-URL**: steht nicht in der Liste (seit 1.160.0), nicht im Tooltip, nicht in der Statuskachel; durchsuchbar nur für Administratoren. Selbsttest zeigt nur Host und Status (`selftest.js:322`).
- **Empfangsprüfung**: Panel bekommt je Gerät nur `state/since/last_ok/stage` (`delivery.py:108`), der Verlauf nur `t,m,r,s,b,d` (`delivery_log.py`). Kein Code, keine Bild-Adresse, keine Kennung der Push-Aktion.
- **`expert_problem` und `again_window`**: in allen 20 000 Zufallsfällen gleich wie der Server. Ebenso `DL_DEFAULT` = `DELIVERY_DEFAULT`, Grenzen (Frist, Abstand, Wiederholung 1–500, erneut senden ab 1 h), Rhythmen und Einheiten. Zählung der Wiederholungen und der Sendungen "erneut" in `_flowHtml` = `_check_member`.
- **WS-Befehle**: alle 18 Admin-Befehle dieser Dateien stehen in `COMMANDS` von `test_security.py`. Die Karte ruft nur `plan_view` auf (in `VIEWER_COMMANDS`). In der Ansicht `viewer` kein `callWS` aus plan.js oder list.js. Bilder holt sie mit `fetchWithAuth`. Kein Dienstaufruf, kein 3D, kein Worker in der Karte.
- **Karte, Lebenszyklus**: Zuhörer an `window` und `document` werden in `disconnectedCallback` entfernt, ebenso `ResizeObserver`, Intervall und `installSeg`. Ausnahme: PMISC-1 und PMISC-8.
- **Wiedergabe**: liest nur (`recording_replay`), keine Änderung an Anlage, Plan oder Aufzeichnung. Das Intervall endet beim Schliessen (ein Zuhörer `close`, nur einmal angemeldet) und am Ende der Zeitleiste.
- **Selbsttest**: `CODE_ICON` deckt alle `CONFIG_CODES` und `RUNTIME_CODES` des Servers ab. `openAt` mit `CSS.escape`.
- **Assistent**: `WZ_STEPS` = `WIZARD_STEPS` (heute). `KINDS` ⊂ `NOTIFY_TYPES`. `go()` nimmt nur Schritte aus `steps()`. Die Zuhörer `wheel` und `touchstart` mit `once` aus `go()`/`_restoreTop()` sammeln sich nur bis zur ersten Berührung (2 je Schrittwechsel). Unbedeutend.
- **Gruppen**: Doppelklick-Schutz (`_sendOnce`), überholte Vorschauen (`_seq`), `_followRun` endet ohne laufende Prüfung oder offenes Fenster. Auflösung verschachtelter HA-Gruppen endet bei Schleifen (`seen`).
- **Caches** in `DeliveryView` und `HealthLogView`: begrenzt durch Gruppen bzw. Dienste × 7 Zeiträume, beim Entfernen bereinigt.

## 4. Messungen
- PMISC-1: Aufrufe `plan_view` einer entfernten Karte in 16 s: Fehler 2 (vorher 1), Verbindungsfehler 4 (vorher 1). Mit Patch: 1 und 1.
- PMISC-3: 20 000 Zufallseinstellungen Panel gegen Server: `expert_problem` 0 Abweichungen, `again_window` 0. `stage_waits` 7 868 Abweichungen, alle bei nicht gesendeten Wartezeiten.
- Suiten in der Kopie mit Patch PMISC-1: `plancard-e2e.mjs` 228/228, `plancardswitch-e2e.mjs` 16/16.
- Probedateien: `$D/probe_plancard.mjs`, `$D/repo/tests/panel/sim/probe-plancard.html`, `$D/xcheck.mjs`, `$D/xcheck.py`, `$D/sfx.py`, `$D/sfx.mjs`, `$D/probe_inner.mjs`, `$D/repo/tests/test_probe_wizard_steps.py` (`$D` = `/tmp/claude-0/s/987606189313/scratchpad/review/pmisc`).
