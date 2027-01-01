# Regeln: Aktionen und Ablauf

Ausgelagert aus `CLAUDE.md` (Review 2026-12-14, DOCS-1), Wortlaut unverändert. Vor Arbeit an diesem Thema ganz lesen; die Vorgaben im Kern
(`CLAUDE.md`) gelten daneben. `tests/test_rules_complete.py` prüft, dass keine Regel aus `CLAUDE.md` verloren geht.

## Aus "Sicherheitsregeln (Alarmageddon)"

- Wie lange Sirene und Ton laufen, bestimmt allein der Nutzer (rechtlich wichtig: eine Sirene endet nach der gewählten Zeit).
  Nie eine feste Dauer in den Code schreiben. Die Dauer steht im Ablauf (Schritt "Warten", "Dauer" beim Ton), gilt genau und
  zählt ab dem ersten Start des Schritts, auch über Neuladen und Neustart (`workflow._remaining`). Die Grenzen des Wächters
  begrenzen nur Antwortzeiten und liegen immer über der eingestellten Zeit. Jede Änderung an Schritten mit Dauer braucht einen
  Test in `tests/test_duration.py`.
- Töne stellen den Lautsprecher nach dem Ende selbst zurück (seit 1.26.0, Standard an, je Schritt `restore`): Merken vorher
  (`workflow._remember`) und Zurückstellen danach (`_put_back`, auch wieder aus, wenn er aus war) sind nie ein Hindernis: jeder Aufruf
  steht unter den Grenzen, `step_budget` rechnet sie ein. Tests in `tests/test_tone_restore.py` (auch hängend und scheiternd), Zeilen
  in `scripts/mutation_check.py`.
- Aktionen beim Deaktivieren (seit 1.27.0, Schritt `dechime` und Liste `workflows_disarmed` je Modus): Sie laufen bei jedem Deaktivieren
  (`workflow._on_disarmed`, aus dem Alarm im Lauf der Aktionen nach dem Quittieren, `_end`), nie bei "Quittieren" und nie ohne scharfen
  Modus (`_mode_seen`). Sie sind Zusatz: Scharfschalten und Alarm beenden sie sofort, kein Gerät und kein Fehler hält den Alarm oder das
  Scharfschalten auf. Tests in `tests/test_disarmed_actions.py` und `tests/test_action_hang.py`, Zeilen in `scripts/mutation_check.py`.
- **Verschiedene Gerätearten in einem Schritt (seit 2.40.0, Review LOG-33, Entscheid des Nutzers 2026-12-23 "Nur verriegeln"):** `homeassistant.turn_on`/`turn_off` überspringt Rollläden, Ventile und
  Schlösser still. `schemas.split_mixed` gibt darum jeder Art ihren Dienst: "Einschalten" öffnet Rollläden und Ventile und verriegelt Schlösser, "Ausschalten" schliesst sie und lässt Schlösser, wie sie
  sind. **Ein gemischter Schritt entriegelt nie ein Schloss**, auch nicht über "Rückgängig nach einer Zeit"; Entriegeln geht nur mit einem eigenen Schritt. Jeder Ort, der einen Schritt "Gerät schalten"
  ausführt (`workflow._step`, `monitor._step`), geht über `split_mixed`; die Arten laufen nebeneinander. Hinweis im Panel: `optsMixed`. Tests `tests/test_mixed_devices.py`.
- **Farbe einer Lampe (seit 2.40.0, LOG-06):** gemerkt wird die Farbe des aktiven Farbmodus (`COLOR_ATTRS`), nie ein Wert ohne Angabe (None): `light.turn_on` lehnte den Aufruf sonst ab.
- Rückgängig nach einer Zeit (seit 1.37.0, Schritt "Gerät schalten", `undo_after`): die Zeit bestimmt allein der Nutzer und zählt ab dem Aufruf, auch über
  Neuladen und Neustart (`run["undo"]`, `workflow._arm_undo`); Deaktivieren, Quittieren und das Ende eines Tests schalten sofort zurück
  (`_flush_undos`), der Gegendienst ist wie jeder Aufruf begrenzt. **Seit 1.142.0 (Code-Review 1.141.0, Entscheide des Nutzers 2026-12-04):** ein begonnener Gegendienst wird nie abgebrochen
  (`_undo_flights`, `asyncio.shield`; `_flush_undos` wartet auf ihn, bevor `_restore` zurückstellt), ein gehaltener Lauf nach dem Neustart überschreibt nie einen
  neuen (`_hold_undos`, `_adopt_undos`); "Warten, bis zurückgeschaltet" (`wait_undo`, nur mit `wait` und `undo_after`, sonst beim Einlesen entfernt) wartet
  auf den Gegendienst, auch über Neustart (`_await_undo`, `step_budget`); im Panel Reiterleiste "Gleichzeitig / Bis eingeschaltet / Bis ausgeschaltet" (seit 1.142.1 mit Symbolen und "Gleichzeitig" statt "Nebenher", Wunsch des Nutzers 2026-12-05; ebenso Symbole in "Wie lange wiederholen?" der Gruppe, Klasse `ag-wseg`) und die Pille nennt,
  worauf gewartet wird (Suite `groupwait-e2e.mjs`). **Seit 1.144.0 (Durchsicht des Ablaufs 2026-12-05):** der Gegendienst wird auch vorgemerkt, wenn der Aufruf
  zu spät antwortet oder einen Fehler meldet (`workflow._action`, `except`: das Gerät kann trotzdem geschaltet haben; bis 1.143.0 blieb es dann an), ausser bei
  `toggle` (ob es geschaltet hat, ist unbekannt); der Schritt gilt weiter als gescheitert und wartet nie (Tests `-k "too_late or late_device or failed_is_never"`).
  Wer einen Aufruf vor `_plan_undo` einfügt, merkt den Gegendienst auch im Fehlerfall vor. Tests in `tests/test_undo_after.py`, Zeilen in `scripts/mutation_check.py`.
- Aktions-Gruppe (seit 1.59.0, Schritt `group`; Entscheide des Nutzers, 2026-11-17): wiederholt ihre Schritte eine Anzahl Durchläufe, für eine Dauer oder
  bis deaktiviert wird (`mode`: `count`, `duration`, `until_disarmed`). In allen Listen der Aktionen (nicht in der Überwachung), mit den Schritten, die dort
  erlaubt sind (`schemas._valid_group` prüft die Schritte mit der Prüfung ihrer Liste); "bis deaktiviert" nur im Ablauf des Alarms; nie eine Gruppe in der
  Gruppe, nie "Quittieren" darin; `undo_after` in einer Gruppe (seit 1.60.0, Entscheid des Nutzers): je Gerät nur ein vorgemerkter Gegendienst, jede Runde
  ersetzt den der vorigen (`workflow._plan_undo`, `_IN_GROUP`), nie eine Liste, die mit den Runden wächst; höchstens `GROUP_MAX_STEPS` Schritte, sie zählen zu `MAX_STEPS` (`schemas.step_list`). "wait" wie bei den
  anderen Schritten (Standard: läuft nebenher); "bis deaktiviert" wartet nie (`workflow.step_waits`). Jeder Schritt der Gruppe steht unter denselben Grenzen
  wie im Ablauf (`workflow._group`: `_watched` je abgewartetem Schritt, ein Fehler bricht nie die übrigen ab); jede Runde dauert mindestens `GROUP_MIN_ROUND`
  Sekunden (nie eine Schleife ohne Pause). **Je Stelle höchstens eine laufende Kopie** eines Schritts, der nebenher läuft (seit 1.141.0): in `duration` und `until_disarmed`
  merkt eine Runde ihn vor, solange er läuft, und er startet direkt nach seinem Ende wieder (seit 1.145.0, Entscheid des Nutzers 2026-12-05: `again`, `_repeat`, in
  derselben Aufgabe, höchstens einer vorgemerkt, nie nach dem Ende der Gruppe, `alive`; bis 1.144.0 fiel er aus, ein Ton so lang wie die Runde spielte nur jede zweite);
  in `count` wartet die Runde auf die Kopie der vorigen (seit 1.142.0, Entscheid des Nutzers 2026-12-04: jeder Schritt
  genau N mal), ausser einem Ton, der nie endet (einmal). Das Panel zeigt an jeder Karte einer Gruppe, die nebenher länger läuft als die kürzeste Runde (`groupRound`),
  einen orangen Hinweis mit "Auf das Ende warten"; gesperrt wird nichts. An der Gruppe selbst stehen seit 1.145.0 zwei Hinweise (`actions.js _groupOwnNotes`, `groupWaitSum`,
  Klasse `ag-wf-gown`): in ihr wartet nichts (sie wiederholt jede Sekunde, eine Meldung darin geht jede Sekunde hinaus; Knopf "Warten hinzufügen") und "Dauer" kürzer als
  eine Runde (sie läuft einmal ganz durch). Tests in `tests/test_duration.py`. Die Dauer bestimmt der Nutzer und zählt ab dem ersten Start, auch über Neuladen und Neustart; eine Runde beginnt
  nur, wenn sie noch ganz in die Zeit passt (nie länger als eingestellt, nie Ende mitten in der Runde). Nach einem Neustart mitten im Alarm läuft "bis
  deaktiviert" wieder an (`run["endless"]`, `_resume_endless`), nie doppelt; eine abgewartete Gruppe mit Anzahl macht mit den restlichen Runden weiter
  (`run["group"]`); eine Gruppe nebenher mit Anzahl oder Dauer ebenso mit ihrem Rest (seit 1.145.0: Vermerk `run["groups"]` mit `round` oder `until`, `_note_group`,
  `_resume_groups`; ohne Vermerk oder mit geändertem Schritt startet nichts, "nicht raten"). **Der gespeicherte Schritt wird nach einem Neustart wieder ausgeführt:** was
  nebenher läuft und eine Dauer hat (Ton, Gruppe), behält darum seinen Vermerk und spielt nur den Rest (`_note_tone` gibt den Schritt mit der Restdauer zurück, None wenn
  sie um ist; bis 1.144.0 spielte ein Ton am gespeicherten Schritt seine ganze Dauer noch einmal). Jeder neue Schritt mit Dauer, der nebenher laufen kann, braucht dafür einen Test. Seit 2.40.0 läuft er nicht wieder, wenn der Ablauf schon durchgelaufen war (Vermerk `done`, siehe "Neustart mitten im Alarm" in `docs/rules/sicherheit.md`). Wer Schritte einer Liste durchsucht (Meldung vorhanden, Empfänger, Lautsprecher, Geräte zum Zurückstellen), nimmt die Schritte der
  Gruppen mit (`workflow.flat_steps`, `notify._with_groups`, `step_entities`). Panel: Variante B, Rahmen in der Farbe der Liste (`--z`), die Liste in einer
  Gruppe ist eine Liste wie die anderen (`data-zone="<Liste>:<Stelle>"`, `actions.js baseZone/groupIndex`); wandert eine Gruppe in einen anderen Bereich,
  fallen ungültige Aktionen erst nach einer Rückfrage weg (`_moveAcross`). Tests in `tests/test_group.py` und `tests/test_action_hang.py`, Suite
  `group-e2e.mjs`, Zeilen "Aktions-Gruppe" in `scripts/mutation_check.py`. Jede neue Schrittart ergänzt `GROUP_EXCLUDED` oder ist in Gruppen erlaubt (Test).
- Aktion verschieben oder kopieren (seit 1.85.0, Wunsch und Entscheide des Nutzers vom 2026-11-23, Mockups `aktion-verschieben-v1`/`-v2`): Knopf (`data-wf="xfer"`, Symbol `fileMove`) zwischen "Duplizieren" und "Löschen"; "Duplizieren" bleibt. Das Fenster (`panel/xfer.js`, `#ag-xfer`) rechnet nichts selbst, es fragt `ActionsUi`: Phasen `xfPhases(trigger)` (Verzögerungen nur mit Zeit, "Immer aktiv" nie scharf, wie die Ansicht und der Filter "Phase"), erlaubte Stellen nur nach `_zoneKinds` (dieselben Regeln wie beim Ziehen), Kapazität `xfFull`. Die Stelle zählt vor dem Entfernen (Einfügepunkt zwischen den Aktionen); die Stellen neben der Aktion selbst gelten nur fürs Kopieren. `_relocate` ändert nur den Entwurf, springt zur Aktion (`_lineEl`, nach dem Zeichnen, auch in einen anderen Modus, ein Filter "Phase" gibt sie frei), hebt sie hervor (`ag-flash`) und liefert `undo` (gilt nur, solange `_rev` und der Entwurf unverändert sind). Eine Gruppe in einen anderen Bereich fragt wie beim Ziehen (`_confirmGroupMove`). Nie in der Überwachung. Die Meldung mit Knopf (`host._toast(text, { label, run })`) steht über der festen Fusszeile. Suite `xfer-e2e.mjs`; eine neue Schrittart mit eigener erlaubter Liste braucht dort nichts, sie folgt `_zoneKinds`.
- Feste Meldungen im Reiter Aktionen (seit 1.62.0, Wunsch und Entscheide des Nutzers vom 2026-11-17): "Scharf geschaltet", "Deaktiviert",
  "Eingangsverzögerung" und "Stiller Alarm" gehören zum Ablauf einer Anlage, je Auslöser (`CONF_EVENT_NOTIFY[auslöser][art]`, `EVENT_NOTICE_SCHEMA`,
  `valid_event_notify`; für "Immer aktiv" nur "Stiller Alarm", `EVENT_NOTIFY_ALWAYS`). Sie sind feste Elemente wie "Alarm endet": immer da, ein/aus,
  eigener Text (leer = Standardtext; bleibt vom eigenen Text nichts übrig, gilt ebenfalls der Standardtext), Empfänger (leer = Standard-Empfänger),
  kritisch, Lautstärke, "stehen lassen", Klickziel, Testmeldung (`alarmageddon/test_event_notify`). **Das Update ändert nichts:** hat eine Anlage für
  einen Auslöser nichts Eigenes gespeichert, gilt die frühere gemeinsame Einstellung der Art samt den Werten je Modus (`notify.event_notice`; für
  "Immer aktiv" der Wert des Modus, in dem die Anlage scharf ist, wie bis 1.61.0). Es gibt keine Migration: `settings.notify["types"]` behält die vier
  Arten, der Reiter Benachrichtigungen zeigt sie nicht mehr und lässt ihre Werte unberührt. Das Panel sendet beim Speichern nur geänderte Meldungen
  (`actions.js save`); der Server ersetzt je Auslöser und Art und behält den Rest. "Deaktiviert" nimmt die Werte des Modus, der scharf war
  (`Notifier._mode_seen`); nach einem Alarm geht nur die Abschlussmeldung hinaus. Tests in `tests/test_event_notify.py`, Suite `notices-e2e.mjs`,
  Zeilen "Feste Meldung" in `scripts/mutation_check.py`. Eine neue feste Meldung ergänzt `EVENT_NOTIFY_KINDS`, `NOTICE_KINDS` und `NOTICE_TOKENS`
  (`tests/test_alarm_kinds.py` vergleicht Panel und Server). Seit 1.63.0 (Entscheid des Nutzers vom 2026-11-17) gehört die Abschlussmeldung unter "Alarm
  endet" dazu, gleich aufgebaut (Schalter, Play, Stift): `workflow_end[auslöser].send: false` schaltet sie aus (dann geht nach einem Alarm nichts
  hinaus, die Alarmmeldung bleibt auf dem Handy); fehlt `send`, geht sie wie bisher hinaus. `notify.enabled` heisst dort weiterhin nur "eigene Werte
  statt Standard" und wird nie als "aus" gelesen (ältere Werte, Schema-Standard `False`). Tests `test_event_notify.py -k closing`, Zeilen
  "Abschlussmeldung" in `scripts/mutation_check.py`.
- Aktionen bei einem stillen Alarm (seit 1.62.0, Liste `workflows_report` je Auslöser, Kapitel "Bei einem stillen Alarm" vor dem Alarm): Der Automat
  meldet `sensor_report` mit `scope` (der Modus oder "always", `controller._report`); Meldung und Aktionen nehmen die Werte dieses Auslösers. Die
  Aktionen sind ein Lauf neben dem Alarm (`phase: "report"`, in `SIDE_PHASES`) mit den Schritten des Scharfschaltens (`valid_report_step`): **nie ein
  Alarm, nie eine Sirene, nie "bis deaktiviert"**. Vorrang haben Alarm, Test und eine laufende Verzögerung (dann startet er nicht,
  `workflow.async_run_report`, `_report_possible`); er ersetzt Aktivierungston, Aktionen nach dem Quittieren und einen früheren stillen Alarm; Alarm und
  Deaktivieren beenden ihn sofort. Kein Gerät und kein Fehler darin hält Alarm oder Deaktivieren auf. Tests in `tests/test_event_notify.py` und
  `tests/test_action_hang.py` (hängt, scheitert), Zeilen "Aktionen bei einem stillen Alarm" in `scripts/mutation_check.py`.
- Zeichen der Wiederholung in einer Gruppe (seit 1.62.0): `.ag-wf-loop` ist reine Zierde (`aria-hidden`, `pointer-events: none`), nur bei Gruppen
  mit Schritten; es darf nie Klicks oder das Ziehen stören (Suite `notices-e2e.mjs`, `group-e2e.mjs`).
- **Gewählter Auslöser und offene Änderungen (seit 2.40.0, Review LOG-34 und LOG-35):** `actions.trigger` ist nach `ensureDraft` immer einer aus `triggers(s)`; Rückfall "Abwesend", sonst der erste. `_changedTriggers` vergleicht nur
  `triggers(s)`, nie die gespeicherten Listen abgeschalteter Auslöser (sie bleiben beim Server liegen und kommen mit dem Modus zurück). Suite `drafts-e2e.mjs`.
- **Takt in halben Sekunden (seit 2.45.0, Wunsch des Nutzers 2026-12-29):** 0.5 bis 60 (`schemas._valid_rhythm`, `BLINK_MIN_EVERY`), im Panel über `_halfDur` genannt (`fmtDur` rundet auf ganze). Schneller nie: an und aus zusammen füllen gerade eine
  Runde (`GROUP_MIN_ROUND`). Der Schritt "Warten" rechnet darum mit Kommazahlen; ganzzahlig wäre 0.5 keine Pause.
- **Blinken und Farbe bei "Gerät schalten" (seit 2.43.0, Wunsch des Nutzers 2026-12-29):** `blink: {every, seconds}` an einem Schritt `turn_on`, nur wenn alle Ziele in `BLINK_DOMAINS` stehen (`schemas._valid_blink`). `seconds` 0 heisst "bis deaktiviert",
  direkt in den Listen der Verzögerungen "solange sie läuft"; wo danach niemand deaktiviert, braucht es eine Dauer (`_blink_ends`). Es läuft intern als Aktions-Gruppe (`workflow.blink_group`, `as_group`), nie als eigener Takt daneben: so gelten Aufsicht je
  Aufruf, Ende mit dem Lauf und Rest nach Neustart ohne zweiten Weg. Danach steht das Gerät **immer** wie vor dem Blinken, nie zufällig an oder aus (Vermerk `run["blinks"]`, übersteht einen Neustart). Ein Schritt auf der Zeitachse, nicht einer je Wechsel. Farbe
  (`rgb_color`) und Farbtemperatur schliessen sich aus; in CSS kommen nur gerechnete Zahlen, nie ein Text des Clients. Tests `tests/test_blink.py`, Suite `blink-e2e.mjs`, Zeilen "Blinken" in `scripts/mutation_check.py`.
- **Auswahl vor dem Test (seit 2.43.0, Entscheid des Nutzers 2026-12-29, "zu riskant, dass jemand einen Schritt aus Versehen dann nicht mehr einschaltet"):** "Testen" öffnet zuerst ein Fenster mit allen Schritten, die aktiven vorgewählt (auch im Einrichtungsassistenten, `openTest(after)`); abwählen gilt nur für
  diesen Test und wird **nie gespeichert oder gemerkt**. Das Panel sendet die gewählten Schritte (`steps` in `test_workflow`, nie zusammen mit `step`). Der Test eines einzelnen Schritts behält seine Rückfrage.
  **Seit 2.44.0** ist das Fenster der Testlauf des nächsten Punkts; das Panel sendet `test_run`, nicht mehr `steps`.
- **Testlauf über alle Phasen (seit 2.44.0, Wunsch des Nutzers 2026-12-29: "Ich möchte jeden einzelnen Schritt sauber testen können", Mockup `aktionen-testen-v1`):** "Aktionen testen" (Knopf mit Symbol **und** Text, auch am Handy) öffnet
  ein Fenster im Vollbild (`panel/testrun.js`, `#ag-testrun`) mit jeder Phase, die etwas zu testen hat: feste Meldung (nur wenn eingeschaltet) und Schritte. Phase, **Aktionsgruppe als Ganzes** und jeder Schritt darin sind einzeln wählbar (Kästchen mit
  drei Zuständen), alles ist vorgewählt, gespeichert oder gemerkt wird nie etwas. Deaktivierte Schritte stehen blass mit Pille da, sind nicht wählbar und laufen auch auf dem Server nie (`skip`, Grund `off`).
  - **Server führt, Panel zeigt** (`testrun.py`, `test_run`, `test_run_status`, `test_run_skip`): Stand je Kennung (`wait`, `run`, `ok`, `bad`, `skip`) mit Ursache als Kennung, nie der Text eines Geräts. "Schritt für Schritt": je Schritt höchstens
    10 s, ohne Wartezeiten und Wiederholungen. "Wie im Alarm": der echte Ablauf je Phase, höchstens 60 s. Beide nutzen den Ablauf aus `workflow.py`, nie einen zweiten Weg zum Gerät.
  - **Vorrang:** Scharfschalten, Deaktivieren, Verzögerung, stiller Alarm, Alarm und Entladen beenden den Testlauf sofort (`aborted`). Ein Alarm stellt nur Geräte zurück, die er selbst zurückstellen soll, nie eines, das der Test vorher geschaltet hat.
  - **Ehrliche Texte:** "ohne Fehler ausgeführt" nur, wenn alles lief; übersprungen, beendet und abgebrochen heissen auch so. Ein Haken bedeutet: Home Assistant hat den Befehl angenommen. Dass Meldungen und Berichte wirklich hinausgehen und Schlösser, Ventile, Szenen
    und Skripte nicht zurückkehren (zurück kehrt nur, was in `RESTORABLE_DOMAINS` steht; ändert sich die Liste, auch die Texte `trHintAll` und `trBack`), steht vor dem Start im Fenster. Schliessen beendet den Test, das Schliessen der App nicht.
  - **Play-Knöpfe:** "Aktionen testen" und "Nochmal" werden nicht selbst zum roten Stopp (Ausnahme zu 1.63.0): das Fenster hat dafür "Test beenden". Läuft ein Test ohne Fenster (App neu geöffnet), ist der Knopf unten der rote Stopp.
  - **Fusszeile der Aktionen:** kein Knopf überdeckt je eine Auswahl, in keiner Breite und Sprache; bis 1500 px zeigen "Rückgängig" und "Wiederholen" nur ihr Symbol, reicht das nicht, bricht die Zeile um. Am Handy steht alles in drei Zeilen.
  - Was das Panel sendet, steht in `tests/panel/testrun-payloads.json`: die Suite vergleicht damit, `test_testrun.py` gibt genau das dem Server.
  - Tests `tests/test_testrun.py`, Suite `testrun-e2e.mjs`, Zeilen "Testlauf 2.44.0" in `scripts/mutation_check.py`.
- **Pille "Deaktiviert" (seit 2.44.0, Wunsch des Nutzers 2026-12-29: "sofort auf den ersten Blick"):** gefülltes Rot mit weisser Schrift und Symbol, in der Liste, in Gruppen und im Fenster "Aktionen testen" gleich (`_offPill`), nie
  blass wie der übrige Schritt. Orange gehört den Verzögerungen und "Wartet, bis …", das zarte Rot der Pille "Alarm".
- **Schritt deaktivieren (seit 2.43.0, Wunsch des Nutzers 2026-12-29, um etwas vorzubereiten):** `off: true` an jedem Schritt und jeder Gruppe, gespeichert nur, wenn gesetzt. Der Knopf steht in der Fussleiste des Fensters (`data-wf="step-off"`), heisst danach
  "Aktivieren" und fragt vor dem Deaktivieren mit **roter Warnung** (`askHtml` mit `red`), beim Aktivieren nicht. In der Liste ist der Schritt ausgegraut (`.ag-stepoff`, Pille "Deaktiviert"), seine Knöpfe bleiben bedienbar. Auf dem Server liest alles, was
  Schritte ausführt oder fragt, was ein Alarm tut, die Listen über `schemas.active_steps`: die Stellen bleiben (ein laufender Alarm merkt sich seinen Schritt nach der Stelle), eine Liste ohne aktive Schritte gilt als leer. Eine neue Stelle, die
  Schritte liest, nimmt immer diese Funktion. Tests `tests/test_step_off.py`, Zeilen "Schritt deaktivieren" in `scripts/mutation_check.py`.
- **Kamerabilder ans Handy (seit 2.51.0, Vorgabe des Nutzers 2027-01-01, Schritt `camera`):** eine Aktion wie die anderen, in jeder Liste und in Gruppen; in der Auswahl steht sie in einem eigenen Abschnitt "Kameraaktionen" unter
  den allgemeinen Karten, und nur mit einer Kamera in der Anlage. "HealthCheck melden" bleibt die letzte der allgemeinen Karten. Regeln zum Verhalten: `docs/rules/kameras.md`. Panel und Server nennen dieselben Stufen und Listen
  (`test_camera_action.py -k offers`).
