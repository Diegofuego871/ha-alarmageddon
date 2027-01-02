# Regeln: Kameras und PastVision

Neu mit 2.48.0 (Entscheide des Nutzers 2027-01-01, Anlass Issue 6, Mockup `docs/mockups/kameras-v1`: "genau so" bauen, mit den Empfehlungen). Vor
Arbeit an diesem Thema ganz lesen; die Vorgaben im Kern (`CLAUDE.md`) gelten daneben.

## Server

- **Ein Alarm wartet nie auf eine Kamera.** Der Zuhörer des Automaten (`cameras.CameraEngine._on_change`) legt nur Aufgaben an, nie mit `eager_start`;
  Start und Stopp der Kameras laufen isoliert (`_isolated`). Home Assistant verschluckt den Abbruch von `async_get_image`, und eine Kamera kann ganz
  hängen: darum wartet niemand ohne Zeitgrenze (`camera_fetch.async_still`), jede Aufgabe fragt nach jedem Warten, ob ihr Lauf noch gilt (`_Run.stopped`),
  und eine hängende Kamera bekommt keine zweite Anfrage.
- **Die Alarmmeldung bleibt unverändert.** Das Bild ist eine eigene, nie kritische, stille Meldung mit eigenem `tag` je Kamera (`notify.send_camera`): iOS
  ersetzt eine kritische Meldung nicht. Weitere Bilder ersetzen das vorige. Nie ein zweites Bild nach einem Neuladen.
- **Sichtbar, aber ohne Ton (seit 2.48.1, Meldung des Nutzers 2027-01-01 "nicht angekommen"):** das Bild trägt die Stufe "time-sensitive". Mit "passive" legte iOS es
  nur in die Mitteilungszentrale, ohne Banner. Das Testbild geht an die Empfänger, die im Alarm das Bild bekommen (`notify.camera_recipients`).
- **Testbild mit Wahl (seit 2.49.0, Wunsch des Nutzers 2027-01-01, "nicht klar, wo die hingeht"):** das Fenster zeigt alle Geräte, vorgewählt und markiert ("Im Alarm") ist, wer im
  Alarm das Bild bekommt; die Wahl gilt nur für diesen Test und wird nie gespeichert. Die Rückmeldung nennt die Empfänger mit Namen.
- **Bilder aufs Handy sind eine Aktion (seit 2.51.0, Vorgabe des Nutzers 2027-01-01: "Das gehört als neue Alarmaktion, die nur sichtbar ist, wenn man eine Kamera hat", "in allen Phasen", bis 2.50.0 eine Einstellung
  der Kameras):** Schritt `camera` (`cameras`, `images`, `gap`, `keep`, `targets`) in jeder Liste und in Gruppen, nie in der Überwachung. `cameras: []` heisst "Automatisch": im Alarm, in der Eingangsverzögerung und beim
  stillen Alarm die Kameras des auslösenden Sensors (ein späterer Sensor bringt seine dazu, `_Run.orders`), sonst und im Test alle. `cameras.async_send` legt nur eine Aufgabe an, der Ablauf wartet nie. Dieselbe
  Aktion (Kamera, Phase, Angaben, Empfänger) sendet nie doppelt zugleich (`_sending`), eine mit anderen Angaben geht immer hinaus. Deaktivieren beendet alles, ausser "nach dem Alarm" und "beim Deaktivieren". Nach einem Neuladen holen die Kameras ein versäumtes Bild nach, nie ein zweites.
- **Nie kritisch, auch neben dem Alarm;** der Text sagt "Bild zum Alarm" nur im Alarm. Neben dem Alarm trägt das Bild einen eigenen `tag` je Phase: es verdrängt nie das Bild zum Alarm.
- **Übernahme beim Update (`schemas.camera_push_to_steps`, Start und Backup):** jeder eingeschaltete Modus bekommt den Schritt hinter seinen Meldungen. **"Immer aktiv" nur, wenn dort schon Aktionen stehen:** ein leerer Ablauf
  heisst "es gilt der des Modus", mit nur den Bildern darin liefe dessen Sirene nicht mehr. `ws_save_cameras` speichert die Einstellungen immer mit, sonst gälte die Anlage beim nächsten Start als eine alte.
  Neue Kameras tragen die Aktion nie von selbst ein; das Kapitel "Kameras" zeigt dann einen Hinweis mit Link (`cameras.js sends`).
- **PastVision** (Produktname, in allen Sprachen gleich, `past_vision.py`): ein Rad je Kamera für alle Anlagen, es hält die letzten Sekunden nur im
  Arbeitsspeicher. Auf den Datenträger kommt erst etwas, wenn der Alarm ausgelöst hat; wer in der Eingangsverzögerung deaktiviert, hinterlässt nichts.
  **Speichern gehört dazu (seit 2.50.0, Vorgabe des Nutzers 2027-01-01: "Wenn PastVision aktiv ist, wird das beim Alarm immer gespeichert"):** es gibt keinen eigenen Schalter mehr.
  `past_seconds` 0 heisst "Vor dem Alarm: nichts". Eine Kamera, bei der PastVision einzeln aus ist (Batterie), nimmt ab dem Alarm auf. Alte Einstellungen und Backups übersetzt
  `schemas.camera_settings_from_2_49`: Speichern aus wird PastVision aus, nur Speichern an wird PastVision an mit 0 Sekunden.
  Grenzen `CAMERA_RING_MAX` je Kamera und `CAMERA_RING_TOTAL` für alle. Standard: an, "Immer", 30 Sekunden, ein Bild je Sekunde.
- **Film behalten, wenn rechtzeitig deaktiviert wird (`keep_entry`, seit 2.57.0, Wunsch des Nutzers 2027-01-02: "bereits bei einem Voralarm … dort möchte ich das PastVision auch schon haben, genau wie es eingestellt ist"; seine
  Entscheide: ein Schalter, **Standard aus**, und ist der Speicher voll, fallen diese Filme zuerst weg):** Ausnahme zu "wer in der Eingangsverzögerung deaktiviert, hinterlässt nichts". Nur mit dem Schalter kommen beim Deaktivieren die Zeit
  davor und die Eingangsverzögerung auf den Datenträger (`cameras._end_run`, `_store_entry`); bis sie geschrieben sind, gilt der Alarm als laufend. Ohne "Schon ab der Eingangsverzögerung" nimmt dort keine Kamera auf, also bleibt auch
  nichts. Der Standard bleibt aus: sonst würde nach einem Update jedes Heimkommen gespeichert, ohne dass jemand es gewählt hat. Welche Filme nie auslösten, führt `CameraImages.entry_only` (nach jedem Laden aus dem Protokoll,
  `_mark_entry_only`); `camera_store._old` nennt sie vor den Alarmen. Ein neuer Weg, Bilder ohne Alarm zu behalten, braucht ebenso einen Schalter mit Standard aus.
- **Bis zu 5 Minuten zurück (seit 2.49.0, Wunsch des Nutzers 2027-01-01, Stufen 10 s, 30 s, 1, 2, 3, 5 Minuten):** wird der Speicher knapp, fällt nie Zeit weg, sondern es
  gibt von früher weniger Bilder (`_thin`), die letzten Sekunden bleiben dicht. Alle Kameras zusammen nehmen nie mehr als ein Achtel des Arbeitsspeichers
  (`camera_store.ring_total`): Home Assistant darf nie am Speicher scheitern, sonst gibt es gar keinen Alarm. Das Panel nennt die Grenze, sobald sie greift.
- **Der eingestellte Takt geht vor (seit 2.50.0, Meldung des Nutzers 2027-01-01: 0,5 s eingestellt, im Film alle 3 s ein Bild):** passen die Bilder nicht in den Speicher, komprimiert der Film sie
  zuerst stärker (`past_vision._tune`, `CAMERA_FILM_QUALITY`), ausgedünnt wird erst danach. Ein Wechsel heisst neu verbinden: nie im Alarm (`urgent`), für bessere Bilder höchstens alle
  `CAMERA_FILM_BETTER` Sekunden. Der Film zum Herunterladen läuft im Takt des dichten Teils (`camera_hold.steps`). Was eine Kamera wirklich liefert, misst das Rad (`gap`), das Panel nennt es,
  wenn es langsamer ist als eingestellt (`_slowText`).
- **Sauberer Takt (seit 2.56.0, Meldung des Nutzers 2027-01-02: "Irgendwie werden nicht sauber alle 0,5 Sekunden Bilder erfasst", "Es muss 100x bessere Logik haben"; gemessen an einer nachgebauten Kamera, siehe LEARNINGS):**
  - **Die Uhr der Kamera gibt den Takt an, nie das Netz.** ffmpeg wählt je Rasterfeld das erste Bild nach der Zeit im Videostrom (`camera_fetch.film_command`: `floor(t/Takt)`), nie "so lange nach dem letzten". Nur das Bild wird
    angefordert (`-allowed_media_types video`). Die Ankunft bei ffmpeg zählt nur, wenn die Uhr der Kamera nichts taugt (`PastVision.wallclock`, gemessen von `camera_clock.StreamClock.bad`), Home Assistant es für die Kamera so
    eingestellt hat oder die Adresse über HTTP läuft; auch dann auf dem festen Raster.
  - **`Frame.when` ist die Zeit der Aufnahme, nie die der Ankunft.** Jedes Bild des Films trägt seine Zeit im Strom (`Shot.at`, Format smjpeg); `StreamClock` macht daraus die Aufnahme (kürzeste Laufzeit der letzten Bilder). Ein ffmpeg
    ohne smjpeg liefert wie bis 2.55.0 ohne Zeit (`film_timed`, einmal gefragt). Die Zeit im Rad läuft nie zurück: ein Bild, das älter ist als das letzte, fällt weg (`_add`), ausser die Uhr des Rechners wurde zurückgestellt.
  - **Eine Verbindung wird nahtlos gewechselt (`_film`):** andere Kompression, schnellerer Takt oder andere Uhr heissen: die neue verbindet, und erst mit ihrem ersten Bild endet die alte. Nie mehr "beenden und neu beginnen", ausser
    die Kamera nimmt keine zweite Verbindung an (`PastVision.solo`, gilt `CAMERA_SWAP_RETRY` Sekunden). Ein Film, der lange lief und abreisst, verbindet sofort neu (`CAMERA_FILM_HEALTHY`); als abgerissen gilt er nach
    `CAMERA_FILM_STALL` Sekunden ohne Bild (bei langsamem Takt nach drei Takten), nicht erst nach der Zeit für das Verbinden.
  - **Der Takt wird nach jedem Warten neu gelesen, nie vorher gemerkt (seit 2.56.1):** wer sich anmeldet, während das Rad auf ein Bild wartet, weckt es nicht (`changed` gilt nur im Schlaf). `_still` liest `wheel.every` darum nach dem
    Bild noch einmal; 2.56.0 schlief sonst die Pause des alten Takts aus.
  - **Einzelne Bilder sind auf einem festen Raster fällig (`_still`),** höchstens einen halben Takt zu spät holen sie auf, sonst fallen Rasterfelder aus. Halten sie den Takt nicht sauber (`_ragged`: mittlerer Abstand zu lang oder
    drei von acht Abständen daneben), und zwar `STILL_RAGGED_FOR` Sekunden am Stück und nie während des Starts von Home Assistant (der Film kostet Rechenzeit, ein kurzes Ruckeln darf ihn nicht für immer einschalten), übernimmt der Film; bis er sein erstes Bild bringt, kommen weiter einzelne (`_bridge`). Ein Film, der Bilder gebracht hat, bleibt nach einem Abriss der Weg dieser Kamera (`filmed`).
  - Ein neuer Weg zum Bild oder eine Änderung an Auswahl und Zeitstempeln wird am Messaufbau gemessen, nicht geschätzt (LEARNINGS, "Ankunft ist nicht Aufnahme").
- **Rückstand ist kein Fehler der Kamera (seit 2.58.0, Meldung des Nutzers 2027-01-02: "immer noch zu ruckelig, teilweise springt das immer noch 3 Sekunden", Raspberry Pi mit zwei Kameras über RTSP):** der Film dekodiert jedes
  Videobild, um einzelne zu greifen (gemessen: 2304 × 1296, H.265, 20 Bilder/s kosten rund 20 % eines Server-Kerns; nur Vollbilder 2 %, unverändert kopieren fast nichts). Kommt der Rechner nicht nach, kommen alle Bilder immer später, und
  die Kamera verwirft Daten: Lücken. Das meldet `StreamClock.behind` (alle Bilder der letzten Zeit mehr als `BEHIND` Sekunden später als die schnellsten der Verbindung, bei laufender Zeit im Strom), das Rad gibt es weiter
  (`PastVision.behind`), der Stand je Kamera nennt es (`behind`), das Live-Fenster sagt es (`camBehind`) mit dem, was hilft. **Nie** als unbrauchbare Uhr der Kamera werten (`bad` nur, wenn die Zeit im Strom zu schnell läuft, steht oder
  springt): die Ankunft zu zählen hilft gegen Rückstand nicht. Ein schnellerer Takt kostet kaum mehr (dieselbe Dekodierarbeit) und hilft darum auch nicht. Geplant, nicht gebaut: den Strom unverändert mitschneiden und Bilder erst bei
  Bedarf machen (HANDOVER).
- **Mitschnitt: der Film ist ein echtes Video (seit 2.59.0, Entscheid des Nutzers 2027-01-02: "ein vollwertiges Video", "du könntest erkennen, ob das Gerät das richtige Video abspielen kann und nur als Fallback auf Einzelbilder gehen", "bau das bitte alles so in einem grossen Schritt", `camera_tape.py`):** wer Video verlangt (`Want.video`: PastVision und die Aufnahme eines Alarms, Einstellung `video`, Standard ein), bekommt den unveränderten Videostrom der Kamera: ffmpeg kopiert ihn als MPEG-TS (`tape_command`, `-c copy`, nie `nobuffer`, nie Ton), `Splitter` teilt ihn in Bilder und Bildgruppen, das Rad hält sie als Ring (`_Wheel.gops`, `past_vision._tape`). **Dekodiert wird dabei nie der ganze Strom:** aus einem Vollbild macht ein kurzes ffmpeg ein JPEG (`async_key_image`; ein dauernder Dekoder gäbe es erst mit dem nächsten Vollbild heraus), und nur solange jemand das Live-Bild ansieht, dekodiert `Viewer` denselben Mitschnitt (nie eine zweite Verbindung zur Kamera; kommt er nicht nach, fällt alles bis zum nächsten Vollbild weg, nie ein halbes Bild, und das Rad meldet `behind`). Solange nur PastVision bereitsteht, entsteht höchstens alle `CAMERA_TAPE_KEY_IDLE` Sekunden ein Bild; im Alarm, fürs Live-Bild und wenn jemand auf ein Bild wartet, aus jedem Vollbild.
- **Rückfall auf den bisherigen Weg:** kein Videostrom, ein anderes Format als H.264 oder H.265, keine oder zu seltene Vollbilder (`CAMERA_TAPE_GOP`: Kacheln, Prüfung und Meldung leben von ihnen), aus Vollbildern wird kein Bild: sofort Film oder einzelne Bilder, der Mitschnitt kommt erst nach `CAMERA_TAPE_RETRY` wieder an die Reihe. Dreimal ohne ein einziges Vollbild: der bisherige Weg übernimmt, mit wachsender Pause. **Nie still:** das Rad merkt sich den Grund (`CameraError.why`, `PastVision.video_off`: source, ffmpeg, codec, keyframes, image, timeout, failed), der Stand je Kamera nennt ihn (`video_off`), das Live-Fenster sagt ihn in einem Satz (`camVideoOff`; kein Videostrom ist der Normalfall und kein Hinweis), und das Log nennt ihn einmal, mit der Kamera und einem festen Wort, nie mit der Adresse oder einer Ausgabe von ffmpeg (Anlass: das Bildschirmfoto des Nutzers vom 2027-01-02 mit "nur alle 4,7 s ein Bild", aus dem sich nicht ablesen liess, ob der Rechner nicht nachkommt oder ffmpeg die Kamera gar nicht erreicht). Ein Mitschnitt, der lief und abriss, verbindet sofort neu; die angefangene Bildgruppe bleibt, ihr letztes Bild nicht (ob es ganz ankam, weiss niemand).
- **Film eines Alarms (`cameras._capture`, `_keep_tape`, `camera_tape.async_finish`):** die Bildgruppen kommen wie Bilder in die Ablage (`camera_store.Clip`, `<ms>.ts`, in der Eingangsverzögerung nur im Arbeitsspeicher), daraus wird ohne Dekodieren `<ms>_<Länge>.<Format>.mp4` (H.265 mit der Marke `hvc1`, sonst spielt Safari es nicht; `faststart`). Während der Aufnahme in Stücken von `CAMERA_TAPE_SEGMENT` Sekunden, am Ende eine Datei je lückenlosem Lauf (`runs`: nach einem Abriss beginnt die Zeit im Strom neu, zusammen liefe der Film dort falsch). Beginn, Länge und Format stehen im Namen: es gibt weiter kein Verzeichnis. Video zählt für Platz, Aufbewahrung und Löschen wie die Bilder. Die Adresse (`CameraFilmView`) liefert nur fertige Filme aus dem Verzeichnis, nur an Administratoren, und auch in Teilen (Range): ohne sie spielt Safari kein Video.
- **PastVision im Live-Fenster:** beim Festhalten wird aus dem Mitschnitt gleich eine Videodatei in einem eigenen temporären Ordner (`camera_hold._videos`), danach hält der Ausschnitt ihn nicht mehr im Arbeitsspeicher; freigegeben verschwindet der Ordner. "Film herunterladen" liefert genau diese Datei.
- **Ein Gerät spielt das Video nicht ab:** das Panel fragt den Browser (`canPlayType` mit der Angabe des Servers) und fällt auch dann auf die Bilder zurück, wenn das Video nicht lädt oder nicht beginnt (`camfilm.js _videoFailed`; beim Film eines Alarms zuerst einmal neu fragen). Dann rechnet der Server auf Anfrage Bilder aus dem Video (`film_images`, `FilmJobs`, höchstens `FILM_IMAGES_EVERY` Sekunden Abstand): einmal je Film, eine Umwandlung nach der anderen, mit Stand für das Panel; beim Alarm bleiben sie in der Ablage, im Live-Fenster im Arbeitsspeicher des Ausschnitts. Das ist die einzige Stelle, an der ein ganzes Video dekodiert wird, und nie von selbst.
- **Der Teiler arbeitet nie Paket für Paket in Python:** ein Strom von 4 Mbit/s hat 2700 Pakete pro Sekunde, und er läuft in der Ereignisschleife von Home Assistant. Er sucht mit Bytefolgen nur die Pakete, mit denen etwas beginnt.
- **Takt 0,25 s (seit 2.58.0, Wunsch des Nutzers 2027-01-02):** sechs feste Stufen, alle in einer Zeile, auch bei 320 px.
- **PastVision im Live-Bild (seit 2.50.0, in 2.49.0 hinter "Pause", `camera_hold.py`):** auf einen Tipp hält der Server fest, was das Rad gerade hat, höchstens `CAMERA_HELD_MAX` Ausschnitte zugleich, `CAMERA_HELD_KEEP`
  Sekunden ohne Zugriff, nur im Arbeitsspeicher, nur für Administratoren, die Kennung zufällig. Der Film (`film.mp4`) entsteht erst beim Herunterladen mit ffmpeg aus diesen Bildern,
  ohne Adresse der Kamera, einer nach dem anderen, mit zwei Kernen und höchstens `CAMERA_CLIP_TIMEOUT` lang: daneben läuft eine Alarmanlage. Nur dieser Film liegt dabei kurz in einem
  temporären Ordner (MP4 braucht eine Datei) und ist danach sofort gelöscht. **Seit 2.53.0 ist ein Ausschnitt eine Gruppe mit allen Kameras** (`past_films`, jede Kamera einmal, auch aus anderen Anlagen), zählt
  einmal gegen `CAMERA_HELD_MAX`, und hat je Kamera einen eigenen Film. In der Adresse steht die Nummer der Kamera, nie ihre Kennung. Dazu gehört nur, was PastVision behält (`PastVision.kept`): nie ein Rad nur für das
  Live-Bild, nie das eine alte Bild einer ausgefallenen Kamera. Das Signieren der Adressen gibt nach jeder Kamera ab (`asyncio.sleep(0)`), sonst hielten viele Kameras einen Alarm auf.
- **Ein Fehler des Rads zählt nie als Fehler der Überwachung**, ein gutes Bild des Rads zählt als gut (`_good`). Eine ausgeschaltete Kamera
  (Privatsphäre, `is_on`) ist nie ein Fehler.
- **Kamera mit Batterie** (`battery_of`): Überwachung und PastVision sind beim Hinzufügen aus, der Server entscheidet (fehlen `check` und `past` im Befehl).
- **ffmpeg:** nur Adressen aus dem Netz (`_SOURCE`), als eigenes Argument, nie über eine Shell; die Adresse (oft mit Passwort) und die Ausgabe von ffmpeg
  stehen nie im Log. Niemand sieht mehr zu: der Prozess endet sofort.
- **Ablage** (`camera_store.py`): `alarmageddon_cameras/<Anlage>/<Alarm>/<Kamera>/<ms>.<Endung>`, nie unter `/local`. Der Ordner selbst ist das Verzeichnis.
  Namen nur aus geprüften Teilen, die Art aus den ersten Bytes, der Server dekodiert nie ein Bild. Obergrenze je Anlage wählbar (`max_mb`, 250 MB bis 10 GB, Standard 500 MB; seit 2.49.0, Wunsch des Nutzers 2027-01-01, vorher fest 500 MB für alle zusammen),
  freier Platz `CAMERA_FREE_MIN`; darüber fallen die ältesten Alarme derselben Anlage weg, nie ein laufender. Ist der Datenträger fast voll, weichen die ältesten Alarme aller Anlagen;
  reicht auch das nicht, bleibt das Alte, und das neue Bild fällt weg. Eine kleinere Grenze gilt sofort. Aufgeräumt wird nur, wenn das Protokoll wirklich gelesen ist (`recorder.loaded`).
- **Die Bildmeldung nennt nie eine Entität (seit 2.60.0, Meldung des Nutzers 2027-01-02: "irgendwie kommt das als Video an"):** mit `entity_id: camera.…` öffnet die Companion App auf dem iPhone beim langen Drücken den Stream der Kamera statt des
  angehängten Bilds (geprüft im Quelltext der App, `NotificationViewController.possibleControllers`: die Kamera kommt vor dem Anhang). Gilt für Testbild und Aktion (`notify.send_camera`).
- **Bilder nur für Administratoren** (Alarm, letztes Bild, Live-Bild); die Adresse in der Meldung ist signiert, zufällig und gilt eine Stunde für genau ein
  Bild. Live-Bilder gibt es nur für Kameras einer Anlage.
- **Ausnahme zu "der Server dekodiert nie ein Bild" (seit 2.49.0):** für das Herunterladen des Films von PastVision im Live-Bild liest ffmpeg die Bilder dieser einen Kamera, in einem eigenen
  Prozess, nur als JPEG (`-c:v mjpeg`, Art aus den ersten Bytes) und nur auf Knopfdruck eines Administrators. Home Assistant selbst dekodiert weiterhin nie ein Bild.
- **Backup:** Zuweisungen und Einstellungen (`cameras`, `camera_settings`) ja, Bilder nie.
- Die Einstellung "Stream vorladen" einer Kamera gehört Home Assistant: nie umstellen, nur im Handbuch nennen.

## Panel

- `cameras.js` (Kapitel, Fenster, Kacheln, Live-Bild, Sensoransicht), `camfilm.js` (Film im Protokoll). Abgefragt wird nur, was zu sehen ist; im Hintergrund
  und hinter einem Fenster ruht alles. Der Film ist je Alarm ein bleibendes Element, das Protokoll zeichnet nur seine Stelle (`slot`, `mount`).
- Tab "Kameras" der Übersicht **immer, auch ohne Kamera** (seit 2.54.0, Wunsch des Nutzers 2027-01-02: "weil sie doch etwas versteckt ist"; bis 2.53.0 nur mit mindestens einer): ohne Kamera steht dort wie beim
  leeren Plan eine Karte mit "Kameras hinzufügen" (`cameras._noneHtml`). Am Handy grosse Kacheln, am Computer vier je Zeile.
- **"Kamera-Tab anzeigen" (seit 2.54.0, Wunsch des Nutzers 2027-01-02, Standard ein, auch mit Kameras ausschaltbar):** zuoberst im Reiter "Einstellungen" des Fensters "Kameras", Kapitel "Übersicht", auch ohne Kamera
  erreichbar. **Eine gemeinsame Einstellung** (`Settings.camera_tab`, `save_display`), nicht je Anlage: die Übersicht zeigt alle Anlagen zugleich und hat nur einen Tab. Sie blendet nur den Tab aus; Kameras, PastVision,
  Meldungen und Protokoll laufen weiter. Ausgeschaltet gilt "Liste", wenn "Kameras" gewählt war (`list.layout`), und `list.layouts` bietet sie auch im Fenster "Ansicht" nicht an. Nur sie zu speichern lädt keine Anlage neu:
  PastVision behält seine Bilder (`cameras._setSave`). Jede Liste der Ansichten geht über `list.layouts()`.
- **"Tab ausblenden" in der leeren Ansicht (seit 2.55.0, Wunsch des Nutzers 2027-01-02: "neben dem Button um die Kamera hinzuzufügen"):** derselbe Schalter (`cameras._showTab`, `_saveTab`), sofort und ohne Rückfrage. Die Meldung
  danach nennt immer den Ort des Schalters und trägt "Rückgängig", weil der Knopf mit dem Tab verschwindet. Nur ohne Kamera; mit Kameras bleibt der Schalter in den Einstellungen der einzige Weg.
- Vier Tabs kosten keine Zeile (seit 2.54.0): am Computer geben "Alle Arten" und "Gruppiert nach …" Platz ab (sonst so breit wie ihr längster Eintrag), am Handy sind die Spalten so breit wie ihr Text. In "Kameras" stehen weder Suche noch
  Filter, auch nicht die Auswahlfelder unter dem festen Kopf (`.ag-ov-sels`). Die Suite misst beides.
- Im Backup sind Zuordnung, Reihenfolge, Schalter je Kamera und alle Einstellungen (je Anlage), Anzeigenamen und Kamera-Tab (gemeinsame Einstellungen), **nie Bilder oder Filme** (Vorgabe des Nutzers 2027-01-02). Eine neue
  Einstellung der Kameras kommt in `test_everything_set_up_for_cameras_is_part_of_the_backup` dazu.
- Film: beginnt beim Bild im Moment des Alarms, spielt beim ersten Mal von vorn (mit den Sekunden davor). Farben der Phasen `--ag-film-*`, PastVision türkis.
- **Film als Video im Panel (seit 2.59.0, `camfilm.js`):** im grossen Bild liegt ein `<video>` über dem Vollbild (stumm, ohne eigene Bedienelemente, sichtbar erst mit seinem ersten Bild); es bleibt über jedes Neuzeichnen dasselbe Element und wird wieder eingehängt. Schieber, Zeit ("Video · 0:05 von 0:20"), Phasen und die Farben des Schiebers folgen der Zeit des Videos, nicht der Nummer eines Bilds; "Voriges/Nächstes Bild" gehen einen kleinen Schritt. Mehrere Stücke laufen hintereinander; der Film fragt neu, sobald sich `record.films` ändert (das Ende einer Aufnahme ändert die Zahl der Bilder nicht). Die Vorschaubilder sind die Vollbilder. Vollbild und Zoom gelten dem Video wie dem Bild. Kamera wechseln: gleicher Moment; hat die andere kein abspielbares Video, zeigt der Film ihre Bilder. Unter dem Bild steht nur dann ein Satz, wenn das Gerät das Video nicht abspielt und Bilder berechnet werden oder das scheitert.
- **Schalter "Als Video aufnehmen" (seit 2.59.0):** zuoberst im Block von PastVision, Standard ein. Mit Video nennt die Notiz den Platz für das Video (`camNoteVideo`; Bytes je Sekunde aus `camera_usage.video`, sonst 300 KB) statt der Zahl der Bilder, und der Arbeitsspeicher rechnet damit (`camPastShort`, wenn er nicht für die ganze Zeit reicht).
- **"Ein Bild alle" nur, wo es gilt (seit 2.60.0, Meldung des Nutzers 2027-01-02: "ist doch alles auf Video umgestellt"):** unter dem Schalter "Als Video aufnehmen"; mit Video nur, wenn eine Kamera keines hat (`_noVideo`: kein
  Videostrom laut Home Assistant oder `video_off`), und dann mit ihrem Namen. Mit Video bestimmt der Takt auch die Vorschaubilder nicht (`cameras.PREVIEW_EVERY`).
- **Aufnahme und Film, nicht Bilder (seit 2.60.0, Meldung des Nutzers 2027-01-02):** Texte zu PastVision und zum Protokoll gelten für Video und für einzelne Bilder zugleich und sagen darum "Aufnahme" und "Film". "Bild" heisst nur, was eines ist:
  Testbild, Kamerabilder ans Handy, "Bild herunterladen", "Kein Bild".
- **Platz nach der Uhr messen (seit 2.60.0, Meldung des Nutzers 2027-01-02: "Rund 21 GB"):** was eine Kamera sendet, misst das Rad an den empfangenen Bytes über `TAPE_RATE` Sekunden echter Zeit, nie an der Zeit im Strom; ein Film unter
  `FILM_TELLS` zählt für die Schätzung nicht. Reicht der Arbeitsspeicher nicht für die eingestellte Zeit, nennt die Notiz, für wie lange er reicht (`camPastShort`).
- **Kapitel mit zwei Knöpfen (seit 2.49.0, Wunsch des Nutzers 2027-01-01):** "Hinzufügen" und "Einstellungen" (seit 2.54.0 auch ohne Kamera, dann nur mit dem Kapitel "Übersicht"). Alles andere steht im Fenster
  `#ag-camlist` mit den zwei Reitern "Kameras" und "Einstellungen"; die Einstellungen haben dort einen eigenen Entwurf mit eigenem "Speichern" (`_setSave`), nie den der Seite.
- **Eigener Knopf "PastVision" (seit 2.50.0, Vorgabe des Nutzers 2027-01-01: "nicht in der Pause", "Post-Vision"; "Pause" gibt es nicht mehr, das Wort steht nirgends):** unter der Reihe der Kameras.
  Ein Tipp dreht jederzeit die eingestellte Zeit zurück und zeigt sie als Film (`camfilm.held`, beginnt beim ältesten Bild), zum Abspielen und Herunterladen. "Neu holen" und "Zum Live-Bild" geben die Bilder auf dem Server frei (bis 2.52.0 auch eine andere Kamera).
- **Entweder live oder PastVision, nie beides (seit 2.60.0, Vorgabe des Nutzers 2027-01-02: "dann brauche ich oben das Live-Bild nicht mehr ... hat ganz oben den Switch, wo man klein ... alle Kameras sieht und darunter
  immer das gewählte Bild mit den Optionen ... das Live-Bild bitte in diesem Moment entfernen, das ist nur verwirrend"; 2.50.0 bis 2.59.0 lief es über dem Film weiter):** der Titel heisst "PastVision" und nennt die Kamera,
  darunter die kleinen Bilder (am Handy drei je Zeile) mit "Zum Live-Bild" rechts in der Zeile "Alle Kameras", darunter der Film. Das grosse Live-Bild, seine Knöpfe und die Zeile "PastVision" gibt es solange nicht
  (`_renderLive` mit `this.past`), und niemand holt ein Live-Bild: der Server dekodiert dann nichts dafür. Beide Ansichten beginnen oben (`_toTop`).
- **PastVision läuft bei allen Kameras zugleich (seit 2.53.0, Wunsch des Nutzers 2027-01-01: "sollen alle Kameras gespeichert werden. Im grossen Bild ist die jeweils gewählte Kamera zu sehen, klein läuft es aber
  parallel auch bei den anderen Kameras mit. Exportiert wird immer die gerade gewählte Kamera"):** ein Tipp holt mit `hold_cameras` einen Ausschnitt mit allen Kameras, alle zählen vom selben Ende (`camera_hold.Hold.end`).
  Der Film gibt den Moment vor (`pastAt`), die kleinen Bilder (`_tiles`) zeigen das neueste Bild davor, höchstens zwei laden zugleich und mit wenig Vorrang; das grosse Bild wartet nie auf sie. Hat eine Kamera zu dem
  Moment keines, steht "Kein Bild", nie ein Bild von einer anderen Zeit. Solange der Film offen ist, tragen sie das Zeichen von PastVision und fragen nicht nach dem Bild von jetzt.
- **Kamera wechseln behält alles:** Ausschnitt, Moment, Tempo und Abspielen bleiben, nichts springt, der Streifen bleibt dasselbe Element (`_renderLive` mit festem Gerüst). Eine Kamera ohne Bilder ist nie eine
  Sackgasse: Hinweis, "Neu holen", "Zum Live-Bild". Herunterladen gilt immer für die Kamera beim Antippen, auch wenn man danach wechselt (`film.saving` je Kamera).
- **Keine Sensoren im Live-Fenster (seit 2.53.0, Vorgabe des Nutzers 2027-01-01: "Streich das bitte aus dieser Live-Ansicht raus"):** keine Pillen zum Zustand der zugehörigen Sensoren.
- **Zeichen von PastVision (seit 2.50.0, Wunsch des Nutzers 2027-01-01):** überall `pastVision`, eine Kamera mit ausgesparter Sanduhr; `history` heisst im Panel "Verlauf" und steht nie für PastVision.
- **Einstellungen in Kapiteln (seit 2.50.0, Vorgabe des Nutzers 2027-01-01):** Titel mit Strich davor (`.ag-chap-t`); alles zum Film steht bei PastVision. Die Grafik
  (`.ag-camline`) ist immer zu sehen, im "i" steht nur der Text.
- **PastVision ist ein einziger Block (seit 2.52.0, Wünsche des Nutzers 2027-01-01: "Nimm alles zusammen, ohne den Trennstrich", "Mach diese Settings gleich unterhalb der Linie, auf gleicher Höhe"; 2.50.0 und
  2.51.0 hatten zwei Teile, "Aufnahme" und "Speicher"):** keine Trennstriche und keine Zwischentitel. Die Auswahlfelder "Vor dem Alarm" und "Ab dem Alarm" stehen direkt unter dem Zeitstrahl, gleich breit und auf
  gleicher Höhe, nirgends ein zweites Mal; "Wie lang wird der Film?" steht ganz am Schluss. "Läuft": "Immer" trägt das grüne und das rote Schild nebeneinander, "Nur scharf" nur das rote (Farben wie beim Selbsttest).
- **Reihenfolge der Kameras (seit 2.52.0, Wunsch des Nutzers 2027-01-01: "Ich möchte die Kameras sortieren können. Die gilt dann auch auf dem Dashboard"):** die der gespeicherten Liste (`options["cameras"]`), am
  Greifer umzuordnen (`rowsort.js`, `cameras.js _sort`), sofort gespeichert. Jede Ansicht nimmt sie aus `cameras.list()` oder `cameras.all()` und sortiert nie selbst; die Reiter des Films folgen ihr
  (`camfilm._sorted`), zuerst zu sehen ist eine der Kameras, die als erste aufnahmen. Mehrere Anlagen: die Kameras der ersten zuerst.
  **Im Panel umsortiert lädt die Anlage nicht neu** (`ws_save_cameras` meldet es an: `runtime.resorted`, `cameras.only_sorted`, `__init__._async_reload`): sonst verlöre PastVision seine Bilder. Jeder andere Weg lädt neu,
  auch wenn sich nur die Reihenfolge unterscheidet: ein Backup benachrichtigt eine Anlage nicht eigens über neue Voreinstellungen, wenn sich ihre Optionen ändern, weil sie ohnehin neu lädt.
- **Live-Fenster am Computer so gross, wie der Bildschirm es zulässt (seit 2.56.0, Wunsch des Nutzers 2027-01-02: "mach das Fenster auf dem Desktop grösser"; bis 2.55.0 höchstens 1180 × 900 px):** das Bild wächst, bis Titel,
  Knöpfe, "Alle Kameras" und der Knopf "PastVision" gerade noch ohne Scrollen darunter passen (`#ag-camlive`, rund 400 px), höchstens 1960 px breit. Eine neue Zeile im Fenster rechnet diese Höhe neu; die Suite misst es.
- **"Bild in Bild" nur am Handy (seit 2.56.0, Vorgabe des Nutzers 2027-01-02: "bitte Bild in Bild auf Desktop ausblenden"):** am Computer steht der Knopf nie, ausser ein kleines Fenster läuft schon (sonst liesse es sich nicht beenden).
- **Bild in Bild (seit 2.50.0, Wunsch des Nutzers 2027-01-01, `campip.js`):** ein eigenes `<video>` mit dem Stream von Home Assistant (`camera/stream`, `camera/webrtc/*`) und den Rechten des
  angemeldeten Kontos. Ausnahme zu "im Hintergrund ruht alles". Es hängt am Dokument, nicht am Panel: Home Assistant entfernt ein Panel nach fünf Minuten im Hintergrund. Der Browser öffnet es
  nur kurz nach einem Tippen, darum gibt es den zweiten Knopf "Kleines Fenster öffnen". Kommt kein Bild mehr, schliesst es sich: lieber keines als ein eingefrorenes. Die Adresse des Streams
  trägt ein Geheimnis und steht nie in einer Meldung, in der Konsole oder in einem Test.
- **Zoom im Vollbild (seit 2.50.0, Wunsch des Nutzers 2027-01-01, `camfull.js`):** zwei Finger, Mausrad, zweimal tippen; die Stelle unter den Fingern bleibt dort, auch gedreht, nie eine leere
  Fläche am Rand, höchstens sechsfach. Ein Schieben ist kein Tippen (blendet keine Knöpfe aus), der Schieber des Films vergrössert nichts.
- **Vollbild im Querformat (seit 2.49.0, Wunsch des Nutzers 2027-01-01, `camfull.js`):** Knopf unten rechts im Bild, für das Live-Bild, den Film von PastVision und den eines Alarms. Am Handy im
  Hochformat um 90 Grad gedreht (die Companion App und Safari lassen eine Seite nicht drehen), im Querformat aufrecht, am Computer das echte Vollbild des Browsers. Ein eigener
  `<dialog>`, kein `position: fixed`; der Film zieht hinein und wieder zurück, sein Element bleibt dasselbe. Der Schieber rechnet selbst (`scrub`): ein gedrehter läuft dem Finger sonst quer.
- **"Live" steht nur auf einem Bild von jetzt**, nie auf dem letzten der Überwachung, das beim Öffnen kurz zu sehen ist.
- **Anzeigename (seit 2.49.0, Wunsch des Nutzers 2027-01-01):** dasselbe Prinzip, dieselbe Ablage und dasselbe Fenster wie bei den Sensoren (`display_names.py`, `#ag-senalias`, Stift am
  Titel). Er gilt überall: Kacheln, Live-Bild, Protokoll, Meldungen, Selbsttest, Backup.
- **Aktion in der Auswahl (seit 2.51.0):** eigener Abschnitt "Kameraaktionen" (`.ag-kindcams`) unter den allgemeinen Karten, nur mit mindestens einer Kamera in dieser Anlage. Weitere Aktionen mit Kameras gehören dort hinein.
  Eine gewählte Kamera, die nicht mehr zur Anlage gehört, bleibt mit Pille stehen und lässt sich abwählen; der Selbsttest meldet sie (`camera_gone`). `cameraText` schreibt die Kurzfassung für Karte und Protokoll.
- Ein Name einer Kamera ist Text, nie HTML; er beginnt nie doppelt mit "Kamera" (`cameras.label`, `notify.camera_label`).

## Prüfen

- Tests `test_cameras.py`, `test_camera_check.py`, `test_camera_store.py`, `test_camera_hold.py`, `test_past_vision.py`, `test_camera_clock.py`, `test_camera_action.py`, `test_camera_order.py`, Zeilen "Kameras (2.48.0)" bis "Kameras (2.50.0)" "Kamerabilder ans Handy", "Reihenfolge der Kameras", "PastVision aller Kameras" und "Bilderfassung (2.56.0)" in `scripts/mutation_check.py`,
  Suiten `cameras-e2e.mjs`, `camsort-e2e.mjs`, `camaction-e2e.mjs`, `camfilm-e2e.mjs`, `camlive-e2e.mjs` und `campast-e2e.mjs`, Nachbau `tests/panel/sim/cameras.js` (`&cams=1`, `&cams=new`).
- In diesen Tests nie die Zeit einfrieren, während ein Rad dreht: es läuft auf der Uhr der Ereignisschleife.
- Bild in Bild prüft die Suite mit echtem WebRTC im Nachbau (`window.__camStream`, `window.__camRtc`) und echtem `requestPictureInPicture`, HLS und Safari nicht.
- Rückstand: Tests `test_camera_clock.py -k "cannot_keep_up or stall_of_the_network"`, `test_past_vision.py -k "wheel_says or panel_learns"`, Zeilen "Rückstand (2.58.0)", Suite `camlive-e2e.mjs`. Am Messaufbau nachgestellt mit einer
  H.265-Kamera und einem Achtel eines Kerns für den Leser (gemeldet nach 28 s, mit genug Leistung nie).
- Film einer Eingangsverzögerung ohne Alarm: Tests `test_cameras.py -k "disarmed_in_time or while_it_is_written or after_a_restart"`, `test_camera_store.py -k give_way_before`, Zeilen "Film der Eingangsverzögerung (2.57.0)", Suiten
  `cameras-e2e.mjs` (Schalter) und `camfilm-e2e.mjs` (Film am Ereignis "Kein Alarm, rechtzeitig deaktiviert").
- Mitschnitt (2.59.0): `tests/test_camera_tape.py` (Teiler, Aufrufe von ffmpeg, Rad mit Ring, Rückfall, Dekoder des Live-Bilds, Ablage, Film eines Alarms, Adressen, Bilder aus dem Film, PastVision im Live-Fenster; ein Test mit dem echten ffmpeg, wo es eines mit libx264 gibt), nachgebauter Strom in `tests/tape_helpers.py`; Suite `camvideo-e2e.mjs` mit einem echten kleinen Video (`sim/film.webm`: das Chromium der Tests spielt weder H.264 noch H.265, darum WebM; das Panel nimmt das Format, das der Server nennt). Messaufbau wie bei 2.56.0, dazu `tape_e2e.py` (das echte Rad an der nachgebauten Kamera, auch mit einem Achtel eines Kerns).
- Nicht an echten Kameras und Geräten geprüft (Stand 2.59.0): der Mitschnitt an den Kameras des Nutzers (Format, Abstand der Vollbilder, Zeitstempel), das Abspielen von H.265 auf iPhone, iPad, Android und in Browsern, das Herunterladen grosser Videos in der Companion App, die Dauer der Bilder aus dem Film auf einem Raspberry Pi, lange Ausschnitte auf einem langsamen Datenträger.
- Nicht an echten Kameras geprüft (Stand 2.56.0): der neue Takt des Films (nur am Messaufbau mit ffmpeg 6.1), Kameras mit unbrauchbarer Uhr, Kameras mit nur einer Verbindung, die Last beim Dekodieren hoch aufgelöster Ströme auf kleinen Rechnern.
- Nicht am echten Gerät geprüft (Stand 2.51.0): Bild in Bild auf dem iPhone (in Alarmageddon, länger als fünf Minuten im Hintergrund, gesperrter Bildschirm, zurück in die App), der Zoom mit zwei Fingern auf
  dem iPhone, der Fokusrahmen der Textfelder; dazu Herunterladen von Bild und Film in der Companion App, die Dauer der Umwandlung auf einem kleinen Rechner, das gedrehte Vollbild auf dem iPhone,
  dazu wie schon bei 2.48.0: das stille Ersetzen der Meldung und das Live-Bild beim langen Drücken auf dem iPhone, Kameras einzelner Hersteller.
