# Änderungsprotokoll

[English](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/CHANGELOG.md)

Alle nennenswerten Änderungen an dieser Integration stehen in dieser Datei.

Das Format folgt [Keep a Changelog](https://keepachangelog.com/de/1.1.0/),
die Versionsnummern folgen [Semantic Versioning](https://semver.org/lang/de/).

## [2.60.0] - 2027-01-02

PastVision tritt an die Stelle des Live-Bilds, und die Meldung mit dem Kamerabild zeigt wirklich ein Bild.

### Geändert

- **PastVision im Live-Fenster ist eine eigene Ansicht:** Solange du zurückdrehst, ist das Live-Bild weg. Zuoberst stehen die kleinen Bilder aller Kameras zum Umschalten, darunter der Film der gewählten mit allen Knöpfen. "Zum Live-Bild" bringt dich zurück. In dieser Zeit holt Home Assistant auch keine Live-Bilder, das entlastet kleine Rechner.
- **"Ein Bild alle" nur noch, wo es gilt:** Nimmt jede Kamera Video auf, gibt es diese Auswahl nicht mehr. Hat eine Kamera kein Video, steht sie unter "Als Video aufnehmen" und nennt diese Kamera. Ist "Als Video aufnehmen" aus, gilt sie wie bisher für alle.
- **Texte:** Die Einstellungen von PastVision und das Protokoll sprechen von Aufnahme und Film statt von Bildern. Im Kopf eines Alarms mit Video steht "Film" statt einer Zahl von Bildern, und die Auswahl der Kamera nennt die Länge ihres Videos.
- **Arbeitsspeicher:** Reicht er für die eingestellte Zeit vor dem Alarm nicht, sagt die Notiz jetzt, für wie lange er reicht.

### Behoben

- **Kamerabild in der Meldung:** Auf dem iPhone öffnete langes Drücken auf die Meldung den Stream der Kamera mit Bedienelementen eines Videos statt des gesendeten Bilds. Jetzt zeigt sie das Bild, beim Testbild und bei der Aktion "Kamerabilder ans Handy".
- **Viel zu hohe Schätzung des Speicherplatzes ("Rund 21 GB Video je Kamera und Alarm"):** Ein einziges Bruchstück nach einem kurzen Abriss der Verbindung verfälschte sie. Gemessen wird jetzt über 20 Sekunden echter Zeit, was die Kamera sendet.
- **Vorschaubilder eines Videos:** Ein langsamer Takt für einzelne Bilder dünnte sie aus.

## [2.59.0] - 2027-01-02

Der Film ist jetzt ein echtes Video: Alarmageddon schneidet den Videostrom der Kamera unverändert mit, statt einzelne Bilder daraus zu greifen.

### Hinzugefügt

- **Film als Video:** Hat eine Kamera einen Videostrom, schneidet PastVision ihn unverändert mit, ohne ihn zu dekodieren. Der Film eines Alarms und der von PastVision im Live-Fenster sind damit das Video der Kamera, mit jedem Bild. Im Panel läuft es als Video, mit Schieber, Phasen, Vorschaubildern, Tempo und Vollbild wie bisher.
- **Kaum Rechenlast:** Dekodiert wird nur noch ein Vollbild der Kamera alle paar Sekunden. Gemessen an einer nachgebauten Kamera mit 2304 × 1296 Pixeln, H.265 und 20 Bildern pro Sekunde sind es rund 3 Prozent eines Prozessorkerns statt rund 20. Mit einem Achtel eines Kerns, wo bisher nur die Hälfte der Bilder ankam und bis 25 Sekunden zu spät, ist das Video lückenlos.
- **Geräte, die das Videoformat nicht abspielen,** bekommen stattdessen Bilder: Das Panel fragt den Browser, und scheitert ein Video trotzdem, fällt der Film von selbst auf die Bilder zurück. Der Server rechnet dann auf Anfrage dichtere Bilder aus dem Video (höchstens eine halbe Sekunde Abstand) und zeigt, wie weit er ist. Das geschieht einmal je Film und dauert auf einem kleinen Rechner.
- **Film herunterladen:** Im Protokoll lädt "Film herunterladen" das Video eines Alarms, im Live-Fenster das von PastVision: die Datei der Kamera in voller Bildrate, auch auf Geräten, die sie nicht abspielen.
- **Schalter "Als Video aufnehmen"** in den Einstellungen der Kameras, bei PastVision (Standard ein). Ausgeschaltet nimmt PastVision einzelne Bilder im Takt auf wie bis 2.58.0.
- **Der Grund steht da:** Lässt sich das Video einer Kamera nicht mitschneiden, sagt das Live-Fenster, warum (etwa "ihr Videostrom antwortet nicht" oder "ihr Videoformat ist weder H.264 noch H.265"), und das Protokoll von Home Assistant nennt es einmal. Die Kamera nimmt dann einzelne Bilder auf wie bisher.
- **Schon während des Alarms** ist der erste Teil des Films als Video da, mit der Zeit davor; am Ende wird daraus eine einzige Datei.

### Geändert

- **Bilder neben dem Video:** Mit Video legt Alarmageddon je Vollbild der Kamera ein Bild ab (meist eines alle 2 bis 4 Sekunden) statt eines im eingestellten Takt; solange nur PastVision bereitsteht, eines alle 10 Sekunden. Sie dienen als Vorschau, für Kacheln, Überwachung und Meldungen. "Ein Bild alle" gilt weiter für Kameras ohne Videostrom und für die Bilder, die ein Gerät anstelle des Videos bekommt.
- **Live-Bild:** Sieht jemand zu, dekodiert Alarmageddon denselben Mitschnitt für ein Bild pro Sekunde, ohne zweite Verbindung zur Kamera. Ist der Rechner dafür zu langsam, zeigt das Live-Bild ein neues Bild je Vollbild der Kamera und sagt es; der Film ist davon nicht betroffen.
- **Speicherplatz:** Ein Video braucht so viel Platz, wie die Kamera sendet. Die Einstellungen schätzen es aus den Filmen, die es schon gibt; vorher rechnen sie mit 300 KB je Sekunde, das sind bei 2 Minuten und 30 Sekunden davor rund 44 MB je Kamera und Alarm. Prüfe, ob der eingestellte Speicherplatz für deine Kameras reicht.
- **Netz:** Für das Video bleibt zu jeder Kamera, für die PastVision läuft, dauernd eine Videoverbindung offen, auch zu Kameras, die bisher einzelne Standbilder lieferten. Wer das nicht möchte, schaltet "Als Video aufnehmen" aus.
- **Ohne Ton:** Der Mitschnitt nimmt nur das Bild auf, nie den Ton.
- **Wann es bei einzelnen Bildern bleibt:** bei Kameras ohne Videostrom, bei einem anderen Format als H.264 oder H.265 und wenn die Kamera seltener als alle 8 Sekunden ein Vollbild sendet.

## [2.58.0] - 2027-01-02

Nicht veröffentlicht; enthalten in 2.59.0.

Vier Bilder pro Sekunde, und ein klares Wort, wenn der Rechner nicht nachkommt.

### Hinzugefügt

- **Vier Bilder pro Sekunde:** "Ein Bild alle" bietet jetzt auch 0,25 s. Das braucht doppelt so viel Speicherplatz wie 0,5 s; die Einstellungen zeigen, wie viel.
- **Hinweis, wenn der Rechner nicht nachkommt:** um einzelne Bilder aus einem Videostrom zu greifen, muss Home Assistant jedes Videobild der Kamera dekodieren. Ein kleiner Rechner schafft das für mehrere hoch aufgelöste Kameras nicht: die Bilder kommen dann Sekunden zu spät und mit Lücken. Das Live-Fenster sagt es jetzt, mit dem, was hilft: eine kleinere Auflösung oder weniger Bilder pro Sekunde in der Kamera, oder PastVision nur scharf.

## [2.57.0] - 2027-01-02

Der Film einer Eingangsverzögerung kann bleiben, auch wenn du rechtzeitig deaktivierst.

### Hinzugefügt

- **Film behalten, wenn rechtzeitig deaktiviert wird:** neuer Schalter unter Konfiguration › Anlage › Kameras › Einstellungen, gleich unter "Schon ab der Eingangsverzögerung", standardmässig aus. Eingeschaltet behält das Ereignis "Kein Alarm, rechtzeitig deaktiviert" im Protokoll seinen Film: die Zeit davor (PastVision, wie eingestellt) und die Eingangsverzögerung. Bedenke: so wird jedes Heimkommen mit Eingangsverzögerung gespeichert.

### Geändert

- **Voller Speicherplatz:** Filme von Eingangsverzögerungen, aus denen kein Alarm wurde, fallen zuerst weg, der älteste zuerst. Erst wenn keiner mehr da ist, weichen die Filme der ältesten Alarme. Häufiges Heimkommen verdrängt so nie den Film eines echten Alarms.

## [2.56.1] - 2027-01-02

Nicht veröffentlicht; enthalten in 2.57.0.

### Behoben

- **Kamerabilder kamen verspätet, nachdem ein schnellerer Takt verlangt wurde:** wurde das Live-Bild geöffnet oder begann ein Alarm genau, während eine Kamera ein Bild lieferte, behielt die Kamera noch eine Pause lang ihren langsameren Takt (mit PastVision auf 10 s bis zu 10 Sekunden ohne neues Bild). Der schnellere Takt gilt jetzt sofort. Betroffen waren nur Kameras, die einzelne Standbilder liefern, seit 2.56.0.

## [2.56.0] - 2027-01-02

Kamerabilder im sauberen Takt, und ein grösseres Live-Fenster am Computer.

### Geändert

- **Live-Fenster am Computer:** es nutzt jetzt den Bildschirm. Bisher war es höchstens 1180 × 900 Pixel gross, egal wie gross der Monitor ist.
- **"Bild in Bild" nur am Handy:** am Computer steht der Knopf nicht mehr.
- **Ein abgerissener Videostrom fällt früher auf:** nach 6 statt 10 Sekunden ohne Bild, und eine Verbindung, die gut lief, verbindet sofort neu.

### Behoben

- **Bilder im sauberen Takt:** PastVision und die Bilder eines Alarms richten sich jetzt nach der Uhr der Kamera, auf einem festen Raster. Bisher zählte der Moment, in dem ein Bild über das Netz ankam. Eine Kamera im WLAN liefert in Schüben: statt eines Bilds alle 0,5 s lagen die Abstände zwischen 0,3 und 0,9 s, und ein Viertel der Bilder fehlte. Gemessen an einer Testkamera ist jetzt jedes Bild da, auch wenn das Netz sekundenlang stockt.
- **Takt leicht zu langsam:** bei einer Kamera mit 15 Bildern pro Sekunde war "alle 0,5 s" in Wahrheit alle 0,53 s. Im Mittel stimmt der Takt jetzt genau.
- **Die Zeit eines Bilds ist die seiner Aufnahme,** nicht mehr die seiner Ankunft. Die Bilder im Film eines Alarms und in PastVision liegen darum gleichmässig auseinander.
- **Kein Loch beim Erneuern der Verbindung zu einer Kamera:** braucht PastVision nachts kleinere Bilder oder einen schnelleren Takt, übernimmt die neue Verbindung erst, wenn sie liefert. Bisher fehlten jedes Mal einige Sekunden.
- **Unregelmässige einzelne Bilder:** eine Kamera, die ihre Standbilder einmal schnell und einmal langsam liefert, wird jetzt über ihren Videostrom gelesen, wenn sie einen hat. Einzelne Bilder sind auf einem festen Raster fällig: ein verspätetes verschiebt nicht mehr alle folgenden.

## [2.55.0] - 2027-01-02

Nicht veröffentlicht; enthalten in 2.56.0.

Den Kamera-Tab gleich dort ausblenden, wo man ihn sieht.

### Hinzugefügt

- **"Tab ausblenden" in der leeren Kamera-Ansicht:** wer keine Kameras hat und keine möchte, blendet den Tab "Kameras" jetzt gleich dort aus, neben "Kameras hinzufügen". Das gilt sofort und für alle Alarmanlagen. Die Meldung danach trägt "Rückgängig" und nennt den Ort, an dem du den Tab wieder einschaltest: Konfiguration › Anlage › Kameras › Einstellungen.

## [2.54.0] - 2027-01-02

Kameras leichter zu finden, mit wählbarem Kamera-Tab.

### Hinzugefügt

- **Kameras im Einrichtungsassistenten:** die Liste "Weitere Funktionen" am Schluss hat jetzt eine Zeile "Kameras". Der runde Pfeil öffnet Konfiguration › Anlage mit dem Fenster "Kameras", und das Schliessen des Fensters führt zurück in den Assistenten.
- **Kamera-Tab anzeigen:** neue Einstellung unter Konfiguration › Anlage › Kameras › Einstellungen, standardmässig ein. Ausgeschaltet fehlt der Tab "Kameras" in der Übersicht, auch mit Kameras; Kameras, PastVision und Meldungen laufen weiter. Die Einstellung gilt für alle Alarmanlagen und ist Teil des Backups.

### Geändert

- **Tab "Kameras" immer sichtbar:** die Übersicht zeigt ihn jetzt auch ohne Kamera. Dort steht dann, dass diese Anlage noch keine Kameras hat, mit dem Knopf "Kameras hinzufügen".
- **Knopf "Einstellungen" bei den Kameras** ist jetzt auch ohne Kamera da. Ohne Kamera enthält er nur die Einstellung zum Tab.
- **"Was ist im Backup?"** nennt jetzt auch die Kameras: Zuordnung zu Sensoren, Reihenfolge, Einstellungen und Anzeigenamen. Gesichert waren sie schon vorher. Bilder und Filme der Kameras sind nicht enthalten.

### Behoben

- **Zurück in den Assistenten nach dem Speichern:** wer ein Fenster aus "Weitere Funktionen" gleich nach dem Speichern schloss, landete manchmal nicht wieder im Assistenten, weil Home Assistant die Alarmanlage noch neu lud. Das Panel wartet jetzt, bis sie wieder da ist.
- **"Darstellung der Übersicht" am Handy:** mit dem Tab "Kameras" liefen die Texte dieser Auswahl im Fenster "Ansicht" ineinander.
- **Filter über den Kameras:** am Handy standen im Tab "Kameras" die Auswahlfelder für Anlage, Bereich und Art der Sensoren, obwohl sie dort nichts bewirken. Sie sind jetzt ausgeblendet, wie am Computer.

## [2.53.0] - 2027-01-01

PastVision im Live-Bild zeigt alle Kameras zugleich.

### Hinzugefügt

- **PastVision mit allen Kameras:** ein Tipp auf "PastVision" im Live-Bild hält jetzt die letzten Sekunden aller Kameras fest, für die PastVision läuft. Die gewählte Kamera läuft gross, die kleinen Bilder unter "Alle Kameras" laufen zum selben Zeitpunkt mit, beim Abspielen, Blättern und Ziehen am Schieber. Tippst du eine andere an, zeigt das grosse Bild sie an derselben Stelle und spielt weiter. "Bild herunterladen" und "Film herunterladen" gelten immer für die gewählte Kamera.

### Geändert

- **Kleine Bilder mit Zeichen:** solange der Film offen ist, tragen sie das Zeichen von PastVision. Hat eine Kamera zu diesem Zeitpunkt kein Bild, steht dort "Kein Bild", nie eines von einem anderen Zeitpunkt.

### Entfernt

- **Zustand der Sensoren im Live-Bild:** die Schilder der zugehörigen Sensoren stehen nicht mehr unter dem Live-Bild. Welche Sensoren zu einer Kamera gehören, siehst und änderst du unter Konfiguration › Anlage › Kameras und in der Sensoransicht.

## [2.52.0] - 2027-01-01

Kameras sortieren und aufgeräumte Einstellungen von PastVision.

### Hinzugefügt

- **Kameras sortieren:** im Fenster "Kameras" ziehst du eine Kamera am Greifer an ihre Stelle, mit der Tastatur geht es mit den Pfeiltasten. Die Reihenfolge wird sofort gespeichert und gilt überall: in der Übersicht, im Live-Bild, in der Auswahl der Aktionen und beim Film im Protokoll. Die Anlage lädt dafür nicht neu, PastVision behält seine Bilder.

### Geändert

- **Pause statt Stopp:** der Film einer Kamera und "Auf dem Plan abspielen" zeigen während des Abspielens das Pause-Symbol, denn sie bleiben an ihrer Stelle stehen und laufen von dort weiter.
- **Einstellungen von PastVision:** "Vor dem Alarm" und "Ab dem Alarm" wählst du direkt unter dem Zeitstrahl, nebeneinander. Alles steht in einem Block ohne Trennlinien, "Wie lang wird der Film?" kommt zuletzt.
- **Läuft:** "Immer" zeigt ein grünes und ein rotes Schild (nicht scharf und scharf), "Nur scharf" nur das rote, wie beim Selbsttest.

## [2.51.0] - 2027-01-01

"Bild aufs Handy" ist jetzt eine Aktion, in jeder Phase einsetzbar.

### Hinzugefügt

- **Aktion "Kamerabilder ans Handy":** steht in der Auswahl unter "Kameraaktionen", sobald die Anlage eine Kamera hat. Sie geht in jeder Phase (beim Scharfschalten, in den Verzögerungen, bei einem stillen Alarm, im Alarm, danach und beim Deaktivieren) und in Aktions-Gruppen. Wählbar sind die Kameras (automatisch oder eine Auswahl), 1, 3, 5 oder 10 Bilder je Kamera, der Abstand (3, 5, 10 oder 30 Sekunden), eigene Empfänger und ob jedes Bild stehen bleibt oder das vorige ersetzt.
- **Testlauf und Selbsttest kennen die Aktion:** der Testlauf nennt eine Kamera, von der kein Bild kam; der Selbsttest meldet, wenn eine gewählte Kamera nicht mehr zur Anlage gehört.

### Geändert

- **Einstellungen der Kameras:** "Bild aufs Handy" ist dort weg. War es eingeschaltet, bekommt beim Update jeder Modus die Aktion mit deiner bisherigen Anzahl und deinem Abstand, im Alarm kommen also dieselben Bilder wie vorher. War es aus, bleibt es dabei.
- **Neue Kameras schicken nichts von selbst:** füge dafür die Aktion hinzu. Solange keine Aktion Bilder schickt, steht im Kapitel "Kameras" ein Hinweis mit einem Link dorthin.
- **"Immer aktiv" ohne eigene Aktionen in einem Alarm, während die Anlage nicht scharf ist:** hier kommt kein Bild mehr aufs Handy, bis du die Aktion dort hinzufügst. Das Update trägt sie nicht von selbst ein, weil ein eigener Ablauf den des Modus ersetzt.

## [2.50.0] - 2027-01-01

Nicht veröffentlicht; enthalten in 2.51.0.

Kameras, dritter Teil: PastVision als eigener Knopf, der eingestellte Takt stimmt, Bild in Bild und Zoom.

### Hinzugefügt

- **Knopf "PastVision" im Live-Bild:** ein Tipp dreht jederzeit die eingestellte Zeit zurück. Der Film läuft unter dem Live-Bild, lässt sich abspielen und herunterladen; das Live-Bild läuft weiter.
- **Bild in Bild:** das Live-Bild einer Kamera in einem kleinen Fenster, auch wenn du die App verlässt. Nur bei Kameras mit Videostrom, ohne Ton; der Start dauert einige Sekunden und braucht manchmal ein zweites Tippen.
- **Zoom im Vollbild:** zwei Finger auseinander, schieben mit einem Finger, zweimal tippen; am Computer mit Mausrad, Ziehen und Doppelklick. Bis sechsfach, für Live-Bild und Filme.
- **"Vor dem Alarm: nichts":** der Film beginnt auf Wunsch erst mit dem Alarm.
- **Echter Takt:** liefert eine Kamera selbst langsamer Bilder als eingestellt, steht das im Live-Bild.

### Geändert

- **Ein Schalter für alles:** solange PastVision an ist, speichert jeder Alarm seinen Film. Der eigene Schalter "Bilder zum Alarm speichern" ist weg. Beim Update bleibt deine Wahl: war das Speichern aus, ist PastVision jetzt aus; war nur das Speichern an, ist PastVision an mit "Vor dem Alarm: nichts".
- **Einstellungen der Kameras:** in Kapiteln mit Titel und Strich. Die Grafik "Vor dem Alarm / Ab dem Alarm" ist immer zu sehen, im "i" steht nur noch der Text. PastVision hat ein eigenes Zeichen: eine Kamera mit Sanduhr.
- **Arbeitsspeicher für PastVision:** höchstens 192 MB je Kamera, bisher 64 MB; weiterhin höchstens 256 MB für alle zusammen und nie mehr als ein Achtel des Arbeitsspeichers.

### Entfernt

- **"Pause" im Live-Bild:** ersetzt durch den Knopf "PastVision".

### Behoben

- **Takt der Filme:** bei grossen Bildern, etwa nachts, hielt PastVision den eingestellten Abstand nicht ein (zum Beispiel ein Bild alle 3 statt alle 0,5 Sekunden). Jetzt bleibt der Takt, und die Bilder werden dafür etwas stärker komprimiert.
- **Blaue Striche an Textfeldern:** beim Tippen zeigen alle Felder den Rahmen von Alarmageddon statt des abgeschnittenen blauen Rahmens des Browsers.

## [2.49.0] - 2027-01-01

Kameras, zweiter Teil: das Live-Bild anhalten und zurückspulen, im Vollbild, mit bis zu 5 Minuten Vergangenheit, und aufgeräumte Einstellungen.

### Hinzugefügt

- **Pause im Live-Bild:** "Pause" hält fest, was die Kamera gerade gesehen hat. Spring zurück, spiel es ab, lade ein Bild oder alles zusammen als Film (MP4) herunter.
- **Vollbild im Querformat:** für das Live-Bild, das Angehaltene und den Film eines Alarms. Hältst du das Handy hochkant, ist das Bild gedreht, auch bei gesperrter Drehung; am Computer ist es das echte Vollbild.
- **PastVision bis 5 Minuten:** zusätzlich zu 10 Sekunden, 30 Sekunden und 1 Minute gibt es 2, 3 und 5 Minuten. Das braucht mehr Arbeitsspeicher (höchstens 64 MB je Kamera und 256 MB für alle zusammen, auf einem kleinen Rechner höchstens ein Achtel); reicht er nicht, gibt es von weiter zurück weniger Bilder.
- **Speicherplatz wählbar:** 250 MB, 500 MB, 1, 2, 5 oder 10 GB je Alarmanlage. Die Backups von Home Assistant enthalten die Bilder und wachsen mit.
- **Anzeigename je Kamera:** der Stift am Titel einer Kamera, gleich wie bei den Sensoren. Er gilt im Panel, im Protokoll und in den Meldungen.
- **Testbild mit Empfängern:** du siehst, wer im Alarm das Bild bekommt, und wählst, an wen das Testbild geht.
- **"Wie lang wird der Film?":** eine Erklärung zum Aufklappen zeigt mit deinen Werten, was die Zeit vor dem Alarm und die Zeit ab dem Alarm bedeuten und was bei mehreren Alarmen geschieht.

### Geändert

- **Kapitel "Kameras":** es hat nur noch die Knöpfe "Hinzufügen" und "Einstellungen". Die Liste der Kameras und alle Einstellungen stehen in einem eigenen Fenster mit zwei Reitern.
- **Grenze je Alarmanlage:** der Speicherplatz für Kamerabilder gilt jetzt je Alarmanlage, bisher galten 500 MB für alle zusammen. Mindestens 500 MB bleiben auf dem Datenträger immer frei.

### Behoben

- **Knöpfe am Handy:** ein einzelner Knopf ist nur noch eine halbe Zeile breit und steht links, zwei Knöpfe teilen sich die Zeile genau in der Mitte, überall im Panel.
- **Marke "Live":** beim Öffnen stand sie kurz auf dem letzten gespeicherten Bild. Jetzt erscheint sie erst mit dem ersten Bild von jetzt.

## [2.48.1] - 2027-01-01

Nicht veröffentlicht; enthalten in 2.49.0.

Meldungen, die ein iPhone unterwegs nie erreichten, kommen jetzt an, darunter das Kamerabild.

### Behoben

- **Meldungen, die ein iPhone nicht erreichten:** das Kamerabild (bei einem längeren Namen der Kamera), "Weiterer Sensor im Alarm" und der stille Alarm trugen eine Kennung von mehr als 64 Byte. Apple weist eine solche Meldung ganz ab; nur im Log von Home Assistant stand eine Zeile dazu ("apns-collapse-id"). Zu Hause im WLAN konnten sie trotzdem ankommen, weil die App dann direkt mit Home Assistant spricht. Die Kennung ist jetzt immer kurz genug. Die Alarmmeldung selbst war nie betroffen.
- **Kamerabild:** es erscheint auf dem iPhone jetzt als Banner und auf dem Sperrbildschirm, weiterhin ohne Ton. Bisher legte iOS es still in die Mitteilungszentrale.
- **Testbild:** es geht jetzt an dieselben Empfänger wie das Bild eines Alarms, auch an die in den Push-Aktionen gewählten. Bisher ging es nur an die Empfänger der Meldung "Alarm".

## [2.48.0] - 2027-01-01

Sieh, was los ist: Kameras zeigen bei einem Alarm Bilder, auf dem Handy, im Protokoll und live in der Übersicht. Mit PastVision sind auch die Sekunden davor dabei.

### Hinzugefügt

- **Kameras:** unter Konfiguration › Anlage, neues Kapitel "Kameras". Jede Kamera von Home Assistant lässt sich hinzufügen; sie gehört zu allen Sensoren oder zu einer Auswahl. Auch in der Sensoransicht, Reiter "Gerät", siehst und änderst du, welche Kameras zu einem Sensor gehören.
- **Bild aufs Handy:** nach der Alarmmeldung kommt das Bild der Kamera als eigene, stille Meldung, auf Wunsch drei hintereinander. Die Alarmmeldung bleibt unverändert und geht sofort hinaus; ein Alarm wartet nie auf eine Kamera.
- **PastVision:** holt von jeder Kamera laufend Bilder und verwirft sie wieder, wie eine Bodycam. Bei einem Alarm sind so auch die 10, 30 oder 60 Sekunden davor dabei, und die Kamera ist schon verbunden. Die Bilder liegen bis dahin nur im Arbeitsspeicher. Läuft immer oder nur scharf, abschaltbar je Kamera.
- **Film im Protokoll:** die Bilder eines Alarms spielen im neuen Bereich "Kamerabilder" ab, mit bis zu zwei Bildern pro Sekunde, in den Farben der Phasen, mit Vorschau, Herunterladen und Löschen. Wird während der Eingangsverzögerung rechtzeitig deaktiviert, bleibt kein Bild zurück.
- **Kameras in der Übersicht:** vierter Reiter neben Liste, Karten und Plan, sobald es eine Kamera gibt. Ein Tipp öffnet das Live-Bild, mit dem Zustand der zugehörigen Sensoren.
- **Überwachung der Kameras:** Alarmageddon prüft in Abständen, ob jede Kamera ein Bild liefert, und meldet "Kamera ohne Bild" als Wartungsmeldung. Statuskachel und Selbsttest nennen sie ebenfalls. Eine ausgeschaltete Kamera ist kein Fehler.
- **Last und Platz:** PastVision lässt die Kameras dauernd senden; das belastet Netz und Prozessor. Bei Kameras mit Batterie sind PastVision und Überwachung darum beim Hinzufügen aus. Die Bilder liegen im Ordner `config/alarmageddon_cameras` (höchstens 500 MB) und sind damit in den Backups von Home Assistant. Das Backup im Panel enthält die Einstellungen der Kameras, nie Bilder.

### Behoben

- **Karten der Meldungen:** in der orangen Zeile ("Kein Empfänger · unter 20 % …") standen die Wörter zu weit auseinander.

## [2.47.1] - 2027-01-01

Die Eingangsverzögerung eines Sensors lässt sich jetzt wirklich pro Modus einstellen.

### Behoben

- **Eingangsverzögerung pro Modus:** Mit eingeschalteten "Einstellungen pro Modus" bei den Sensoren änderte der Schalter "Eingangsverzögerung" eines Sensors trotzdem alle Modi zugleich. Er gilt jetzt nur für den Modus des gewählten Reiters: Die Haustür kann in "Abwesend" eine Eingangsverzögerung haben und in "Nacht" sofort auslösen. Bestehende Einstellungen bleiben, wie sie sind, bis du sie änderst.
- Im Reiter "Immer aktiv" ist der Schalter gesperrt, weil ein immer aktiver Sensor ohnehin sofort auslöst.
- In den Einstellungen eines Sensors war die Zeile "Eigener Wert … zurück zum Grundwert" am Handy abgeschnitten.

## [2.47.0] - 2026-12-31

Wann ein Sensor angesprochen hat, steht jetzt auch in der Grafik.

### Hinzugefügt

- **Zeit am Balken:** in der Alarmansicht des Protokolls trägt jeder Balken den Abstand zum Beginn, zum Beispiel "+3 s" oder "+8 s", wie in der Liste darunter. Ab einer Minute steht am Handy die kurze Form "+1:50". Bei einem kurzen Balken steht die Zeit daneben; liegen mehrere sehr dicht beieinander, zeigt sie der Tooltip.

## [2.46.0] - 2026-12-31

Auf einen Blick: in welcher Phase ist was passiert, und war es überhaupt ein Alarm?

### Geändert

- **Neue Alarmansicht im Protokoll:** eine Spalte je Phase (Eingangsverzögerung, Alarm, Ende), am Handy untereinander, jede mit Name, Beginn und Dauer. Über der Grafik der Sensoren steht ein Band mit denselben Phasen und Farben.
- **"Kein Alarm, rechtzeitig deaktiviert":** hast du schon in der Eingangsverzögerung deaktiviert, sagt das jetzt der Titel. Bisher hiess jede Aufzeichnung "Alarm". Am Ende steht, wer deaktiviert oder quittiert hat.
- Ansprechen und Ruhe eines Sensors sind ein Eintrag mit seiner Dauer, zum Beispiel "1 min 35 s offen". Geräteaktionen stehen in Worten da, zum Beispiel "Einschalten" statt "light.turn_on".
- "Auf dem Plan abspielen" steht jetzt unten bei den übrigen Knöpfen.

### Behoben

- Das Protokoll nannte jeden Ton "Alarmton", auch den Voralarm während der Eingangsverzögerung. Jetzt steht dort der richtige Name samt Klang, zum Beispiel "Voralarm (Warnung)", auch im CSV-Export und beim Abspielen auf dem Plan.

## [2.45.0] - 2026-12-29

Doppelt so schnell blinken.

### Hinzugefügt

- **Takt von 0.5 Sekunden:** "Blinken" kann jetzt jede halbe Sekunde umschalten, als Knopf oder von Hand eingetragen; andere halbe Werte wie 1.5 gehen auch. Wie gleichmässig es blinkt, hängt davon ab, wie schnell die Lampe und ihre Bridge reagieren.

## [2.44.0] - 2026-12-29

Nicht veröffentlicht; enthalten in 2.45.0.

Teste den ganzen Ablauf: jede Phase, jede Gruppe und jeden Schritt, mit einem Ergebnis für jeden.

### Hinzugefügt

- **Aktionen testen, im Vollbild:** das Fenster zeigt jetzt jede Phase des Ablaufs, vom Scharfschalten bis zum Deaktivieren, mit ihrer Meldung und ihren Schritten. Schalte ganze Phasen, ganze Gruppen oder einzelne Schritte ab, auch innerhalb einer Gruppe. Zuerst ist alles gewählt, deaktivierte Schritte laufen nie, und die Auswahl wird nie gespeichert.
- **Zwei Arten zu testen:** "Schritt für Schritt" führt jeden gewählten Schritt einzeln höchstens 10 Sekunden aus und lässt Wartezeiten und Wiederholungen weg, so kommt jeder an die Reihe. "Wie im Alarm" behält die echten Wartezeiten und Wiederholungen, höchstens 60 Sekunden je Phase.
- **Sehen, was geschieht:** jeder Schritt zeigt, ob er läuft, angenommen wurde, gescheitert ist oder übersprungen wurde. Du kannst einen Schritt oder eine Phase überspringen und jederzeit beenden.
- **Ergebnis mit Ursache:** zum Beispiel "Licht Flur: nicht erreichbar" oder "Keine Antwort innerhalb von 10 s". Ein einzelner Schritt lässt sich mit einem Tipp nochmals ausführen.

### Geändert

- **"Deaktiviert" in Rot:** die Pille an einem deaktivierten Schritt oder einer Gruppe ist jetzt rot gefüllt, damit du sie auf den ersten Blick siehst, in der Liste und im Fenster des Tests.
- **Knopf "Aktionen testen":** er trägt jetzt auch auf dem Handy Symbol und Text und testet auch einen Ablauf, der nur Meldungen hat. Der Einrichtungsassistent nutzt dasselbe Fenster. Damit er Platz hat, zeigen "Rückgängig" und "Wiederholen" in der Leiste unten bei den Aktionen bis 1500 Pixel Fensterbreite nur ihr Symbol.
- **Meldungen gehören zum Test:** die Meldungen der Phasen gehen an ihre echten Empfänger, HealthCheck-Berichte an ihren Dienst. Nach dem Test stehen die Geräte wieder wie vorher, ausser Schlösser, Ventile, Szenen und Skripte. Scharfschalten, Deaktivieren, ein stiller Alarm oder ein Alarm beendet einen Test sofort.

### Behoben

- **Listen zum Wählen von Geräten und Sensoren:** sie lassen sich nicht mehr seitlich verschieben, wenn ein Name oder eine Entitäts-ID lang ist. Der Text bricht stattdessen um, und die Liste rollt nur nach unten.

## [2.43.0] - 2026-12-29

Licht in Farbe, Blinken in einem Schritt und ein Test, der nur ausführt, was du anwählst.

### Hinzugefügt

- **Farbe:** "Gerät schalten" setzt beim Einschalten die Farbe einer Lampe, mit sechs fertigen Farben oder einer eigenen. Sichtbar bei Lampen, die Farben können.
- **Blinken:** Lampen, Steckdosen und Schalter blinken in einem Schritt, im Takt von 1 bis 60 Sekunden, für eine feste Dauer oder bis die Alarmanlage deaktiviert wird. Danach ist das Gerät wieder wie vorher. Eine Gruppe aus Ein, Warten und Aus braucht es dafür nicht mehr.
- **Auswählen, was getestet wird:** "Testen" öffnet jetzt zuerst ein Fenster, in dem alle Schritte angewählt sind. Wähle einzelne ab, zum Beispiel die Sirene, und führe den Rest aus. Das gilt auch für den Test im Einrichtungsassistenten. Die Auswahl wird nie gespeichert: ein echter Alarm führt immer alle aktiven Schritte aus.
- **Schritt deaktivieren:** jeder Schritt und jede Gruppe hat unten im Fenster den Knopf "Deaktivieren", zum Beispiel um etwas vorzubereiten. Er steht ausgegraut in der Liste und läuft nicht, auch nicht bei einem echten Alarm, bis du "Aktivieren" drückst. Eine Warnung sagt das vorher.

## [2.42.0] - 2026-12-24

Wähle die Sprache von Alarmageddon selbst.

### Hinzugefügt

- **Sprache:** unter Konfiguration › Anlage › Allgemein wählst du die Sprache: "Automatisch" (Standard, folgt wie bisher Home Assistant), Deutsch, Englisch, Französisch, Italienisch, Spanisch oder Russisch. Sie gilt für Panel, Dashboard-Karten und Meldungen, für alle Alarmanlagen und alle Benutzer, sobald du speicherst. Datum und Uhrzeit folgen ihr ebenfalls, mit dem in Home Assistant eingestellten Land. Die Namen der Entitäten und die Dialoge von Home Assistant folgen weiter Home Assistant.
- **Backup:** die gewählte Sprache ist Teil davon. Ein Backup ohne Sprache lässt die Einstellung, wie sie ist.
- **Attribut `language`** an der Alarmanlage, nur solange eine Sprache gewählt ist: so folgen ihr die Karten auch bei Benutzern ohne Administratorrechte.

## [2.41.0] - 2026-12-24

Alarmageddon spricht vier weitere Sprachen: Französisch, Italienisch, Spanisch und Russisch.

### Hinzugefügt

- **Französisch, Italienisch, Spanisch und Russisch:** das Panel, die Dashboard-Karten, die Push-Meldungen und die Texte in Home Assistant, automatisch nach der Sprache von Home Assistant. Bisher bekamen diese Sprachen Englisch. Jede andere Sprache bekommt weiterhin Englisch. Die neuen Sprachen hat kein Muttersprachler durchgesehen; sie können kleine Mängel haben, in der Formulierung oder wo ein Text zu lang für seinen Platz ist; [Korrekturen sind willkommen](https://github.com/Diegofuego871/ha-alarmageddon/issues). README und Handbuch bleiben Deutsch und Englisch.
- **Danke:** die französischen Texte stützen sich auf den Beitrag von [pascalwillocq](https://github.com/Diegofuego871/ha-alarmageddon/pull/2).

### Geändert

- **Läuft dein Home Assistant in einer dieser Sprachen:** Push-Meldungen und angezeigte Namen der Entitäten von Alarmageddon wechseln mit dem Update in diese Sprache. Entitäts-IDs, Einstellungen, Automationen und selbst geschriebene Texte bleiben, wie sie sind.
- **Die Sprache wechseln:** stellst du sie in Home Assistant um, folgt das offene Panel sofort.

### Behoben

- **Hilfetexte:** drei Erklärungen des Selbsttests und der Hinweis "Kaum Wände gefunden" im 3D-Modell nannten Optionen, die es nicht mehr gibt. Die englischen Texte zu kritischen Meldungen sagen jetzt klar, dass diese auch bei "Nicht stören" ertönen.

## [2.40.0] - 2026-12-23

Der zweite Teil der Korrekturen aus dem Review des Codes: der Alarm bei Neustart und Geräten, die gerade noch beschäftigt sind, die Empfangsprüfung, das Speichern im Panel und weniger Last.

### Geändert

- **Verschiedene Gerätearten in einem Schritt "Gerät schalten":** "Einschalten" öffnet jetzt auch Rollläden und Ventile und verriegelt Schlösser, "Ausschalten" schliesst Rollläden und Ventile und lässt Schlösser, wie sie sind. Bisher überging ein gemischter Schritt sie ohne Meldung. Ein gemischter Schritt entriegelt nie ein Schloss. **Bitte prüfen, wenn du solche Schritte hast:** ihre Rollläden bewegen sich jetzt.
- **"Scharfschalten nicht möglich":** dieselbe Meldung für denselben Modus und dieselben Sensoren kommt höchstens einmal je Minute, auch im Protokoll. Ein weiterer offener Sensor und ein Tipp auf "Erneut versuchen" werden sofort gemeldet.
- **Empfangsprüfung nach einem Neustart:** eine unterbrochene Prüfung beginnt von vorn, wenn ihre Prüfzeit höchstens 12 Stunden zurückliegt, sonst meldet sie der Selbsttest als überfällig. Bisher zählte sie ohne Ergebnis als erledigt.
- **Statistik der Sensoren:** sie wird alle 10 Minuten statt alle 30 Sekunden geschrieben, das schont die Speicherkarte. Nach einem Stromausfall fehlen in ihr höchstens diese Minuten.
- **Weniger Last:** während eines Alarms überträgt das offene Protokoll nur noch diesen Alarm, ein laufender Vorfall der Überwachung schreibt nur noch sich selbst, und Vorschau und Wiederherstellen eines grossen Backups halten Home Assistant nicht mehr an.

### Behoben

- **Neustart mitten im Alarm:** ist eine Sirene, ein Lautsprecher oder ein Handy beim Start von Home Assistant noch nicht bereit, folgt sein Schritt oder seine Alarmmeldung, sobald es da ist (bis 2 Minuten nach dem Start). Bisher ging beides verloren. Ein schon durchgelaufener Ablauf wiederholt nach Neustart oder Speichern seinen letzten Schritt nicht mehr.
- **Alarm, während ein Gerät noch zurückgestellt wird:** endet gerade ein Ton oder ein "Rückgängig nach einer Zeit", schaltet das alte Ende Sirene oder Lautsprecher des Alarms nicht mehr aus oder leiser, auch bei einem langsamen Lautsprecher und beim Speichern im Panel. Nach dem Deaktivieren steht jedes Gerät wie vor dem Ton.
- **Alarm ohne eigene Aktionen:** er lässt kein Gerät mehr eingeschaltet zurück, das ein Test oder ein anderer Ablauf eingeschaltet hatte.
- **Sensor fällt während des Alarms aus:** nach dem Quittieren wird er gemeldet; mit "Ausfall gilt als Alarm" löst er dann einmal erneut aus. Bisher blieb der Ausfall unbemerkt.
- **Farbige Lampen:** nach dem Alarm haben sie wieder ihre Farbe von vorher; bisher blieben sie in der Farbe des Alarms.
- **Empfangsprüfung:** Speichern im Panel bricht eine laufende Prüfung nicht mehr ab. Nach dem Wiederherstellen eines Backups läuft sie wieder nach Zeitplan (bisher stand sie auf "ein", lief aber nie). Ein Handy, das du aus der Gruppe nimmst, bleibt nicht mehr als "hat nicht bestätigt" stehen.
- **Selbsttest:** er bemerkt jetzt, wenn ein einzelnes Mitglied einer Empfängergruppe eine Meldung nicht bekommt. Speichern im Panel löst keine doppelte Meldung mehr aus, und die HealthCheck-Dienste bekommen währenddessen kein falsches "in Ordnung". Bei mehreren Alarmanlagen bleibt er nicht mehr stehen, wenn eine entfernt wird, während eine andere lädt.
- **Überwachung "ausserhalb" mit zu grosser Rückkehr-Spanne:** eine solche Regel endete nach dem ersten Auslösen nie. Neue lassen sich nicht mehr speichern, bestehende enden, sobald der Messwert in der mittleren Hälfte des Bereichs liegt.
- **Eigene Entitäten als Sensor:** "Bereit zum Scharfschalten" und andere Entitäten von Alarmageddon lassen sich nicht mehr als Sensor einer Anlage wählen; das belastete Home Assistant mit einer Endlosschleife. Aus bestehenden Einrichtungen fallen sie beim nächsten Start weg.
- **Plan-Editor und Fenster des 3D-Modells:** Änderungen, die du machst, während noch gespeichert wird, bleiben offen statt verloren zu gehen. Scheitert das Speichern im 3D-Fenster, bleibt im Plan-Editor nichts davon zurück, und "Speichern" lässt sich noch einmal tippen. Die Rückfragen vor "Korrekturen zurücksetzen" und "Neu erkennen" nennen jetzt auch Möbel und Treppen.
- **Fehlendes Planbild:** auch bei sehr schmalen oder flachen Plänen bleiben Räume und Sensoren erhalten, ein unlesbarer Plan kostet nie mehr seine Bilder, und ein Backup, dem ein Planbild fehlt, lässt sich trotzdem wiederherstellen (ohne dieses Bild).
- **Reiter "Aktionen" ohne den Modus "Abwesend":** er beginnt beim ersten vorhandenen Modus; bisher bearbeitete man eine unsichtbare Liste, und die Änderungen gingen beim Speichern verloren. Ein alter Ablauf eines abgeschalteten Modus gilt nicht mehr als offene Änderung.
- **Wechsel der Alarmanlage:** auch in Übersicht und Protokoll fragt das Panel jetzt, bevor es ungespeicherte Änderungen der Konfiguration verwirft.

### Sicherheit

- **"Alarmton stumm" am gesperrten Handy:** verlangt das Quittieren den Code, fragt das iPhone jetzt auch bei diesem Knopf nach Face ID oder dem Gerätecode.
- **Töne:** sie gehen in kleinen Stücken an die Medienplayer; viele gleichzeitige Abfragen füllen den Arbeitsspeicher von Home Assistant nicht mehr. Der Ton selbst ist unverändert.

## [2.39.1] - 2026-12-23

Nicht veröffentlicht; enthalten in 2.40.0.

Korrekturen aus einem vollständigen Review des Codes. Bedienung, Texte, Entitäten, Dienste und Einstellungen sind unverändert.

### Behoben

- **Ein abgeschalteter Modus behält seine Sensoren:** schaltete man einen Modus (etwa "Nacht") ab und speicherte danach die Sensoren, wurde seine Sensorliste geleert; wieder eingeschaltet, liess er sich scharf schalten, überwachte aber nichts. Bereits geleerte Listen kommen nicht zurück: wer einen Modus ab- und wieder eingeschaltet hat, prüft bitte dessen Sensoren. Ausserdem liessen sich die Sensoren nicht mehr speichern, wenn einer mit Eingangsverzögerung nur im abgeschalteten Modus stand.
- **Alarmton auf einem Lautsprecher, der gerade einen anderen Ton beendet:** löste der Alarm genau dann aus, wenn ein Ausgangston oder ein Aktivierungston endete, konnte der alte Ton den gemeinsamen Lautsprecher mitten im Alarm ausschalten oder leise stellen. Der Alarmton behält jetzt Lautsprecher und Lautstärke, auch wenn der Ablauf auf den alten Ton wartet ("Bis der Ton endet") und wenn ein anderes Gerät langsam antwortet. Nach dem Deaktivieren steht der Lautsprecher wieder wie vor dem Ton.
- **Alarmmeldung an eine Empfängergruppe:** sie ging verloren, wenn der Alarm begann, während die Anlage neu geladen wurde oder Home Assistant startete, oder wenn gleichzeitig eine andere Anlage entfernt wurde.
- **Test und echter Alarm zugleich:** das Ende eines Tests schaltet die Sirene eines Alarms, der in diesem Augenblick beginnt, nicht mehr aus.
- **Wechsel des Modus, während ein Ton endet:** die Aktionen beim Scharfschalten überschreiben einen gerade begonnenen Alarm nicht mehr, und die Aktionen des neuen Modus laufen zu Ende. Zwei gleichzeitige Befehle zum Scharfschalten starten die Ausgangsverzögerung nicht mehr neu.
- **Eigene Töne:** ein beschädigter Eintrag nimmt Panel und Plan nicht mehr mit, eine leere WAV-Datei spielt den Standardton, und gebaute Tondateien verlassen den Arbeitsspeicher wieder.
- **Plan:** fehlt die Datei eines Planbilds, gehen die übrigen Stockwerke nicht mehr verloren (Ausnahme: sehr schmale oder flache Pläne). Die Karte fürs Dashboard erholt sich von einem gescheiterten Laden, "Rückgängig" gibt der nächsten Pfeiltaste einen eigenen Schritt, und Zwischenspeichern im 3D-Fenster hinterlässt keinen falschen Konflikt mehr.
- **Panel:** Löschen und Verschieben wirken auch, wenn während der Rückfrage neue Daten eintreffen, und treffen nie eine andere Aktion. Die Protokolle von HealthCheck und Empfangsprüfung zeigen nach schnellem Wechsel nicht mehr die Daten des falschen Eintrags.

### Geändert

- **Kleinerer Download in HACS:** Bilder der Doku und Mockups sind nicht mehr Teil des Archivs (rund 5 statt 168 MB).
- **Weniger Arbeit im Browser:** 3D-Boden, Standbild des Nachbarstockwerks, Wiedergabe und Protokoll zeichnen nur neu, wenn sich etwas geändert hat; die Dashboard-Karten laden ihre Module zugleich.

### Sicherheit

- **Diagnose:** Zugangsdaten in den Daten einer Aktion werden auch bei Schlüsselnamen geschwärzt, die vorher nicht erkannt wurden.
- **Karte fürs Dashboard:** normale Benutzer bekommen vom 3D-Modell nur noch, was die Karte zeichnet.
- **Tondateien ohne Anmeldung:** eine unsinnig lange Zahl in der Adresse ergibt keinen Fehler auf dem Server mehr.

## [2.39.0] - 2026-12-21

### Hinzugefügt

- **3D-Modell: TV-Gerät an der Wand oder auf einem Möbel** (Wunsch des Nutzers: "ein TV, Wandmontage oder auf Möbel"): "TV-Gerät" in der Kategorie "Wohnen", der Bildschirm allein ohne das Lowboard von "Fernseher". Auf einem Möbel (seine Mitte darauf) steht es mit einem Fuss oben darauf und schaut wie das Möbel, auch wenn es umgedreht ist; sonst hängt es an der nächsten Wand auf einer Halterung, die Mitte des Bilds auf 1,25 m, und schaut in den Raum. Das Bild ist 16 : 9 über fast die ganze Breite und reicht nie bis zur Decke. Wie eine Pflanze wandert es mit seinem Möbel und übernimmt nie dessen "Umdrehen"; "90° drehen" dreht es, "Umdrehen" braucht es nicht.

## [2.38.0] - 2026-12-21

### Hinzugefügt

- **3D-Modell: Möbel duplizieren** (Wunsch des Nutzers: "in genau der gleichen Grösse"): an einem gewählten Möbel oder einer Treppe steht "Duplizieren" neben "Löschen". Die Kopie hat dieselbe Grösse, Richtung, eigene Höhe und dasselbe Geländer, steht direkt neben dem Original (zuerst entlang der längeren Seite) und ist gewählt, bereit zum Ziehen oder für die Pfeiltasten. Strg+D (am Mac Befehl+D) tut dasselbe.
- **3D-Modell: Pfeiltasten** (Wunsch des Nutzers: "in den kleinst möglichen Schritten"): am Computer verschieben die Pfeiltasten die Auswahl (Möbel, Treppe, Öffnung, gezeichnete Wand) um eine Planeinheit, den kleinsten Schritt, den es gibt, mit Umschalt um zehn. Eine Folge von Tastendrücken ist ein Schritt für "Rückgängig". Ein Klick auf die Karte gibt ihr den Fokus der Tastatur, und nach einem Knopf der Auswahl (etwa "Duplizieren") übernimmt sie ihn, damit die Tasten (auch Entf) jetzt immer ankommen.
- **3D-Modell: Menü der rechten Maustaste** (Wunsch des Nutzers: "zusätzlich zu den Buttons, nur Desktop"): die rechte Maustaste ohne Ziehen wählt das Teil darunter und öffnet ein kleines Menü mit denselben Aktionen wie die Knöpfe der Auswahl, "Duplizieren" und "Löschen" (bei einem Wandstück "Entfernen"). Escape oder ein Klick daneben schliesst es; mit gedrückter rechter Maustaste ziehen verschiebt die Karte wie bisher. Nicht am Handy.
- **3D-Modell: eine Pflanze kann auf einem Möbel stehen** (Wunsch des Nutzers): steht die Mitte einer Pflanze auf einem Möbel, steht sie auf dessen oberster Fläche (etwa auf dem Sideboard oder dem obersten Tablar des Gestells), ohne eigenen Schatten auf dem Boden, und wird nie höher als bis zur Decke. Verschiebt man das Möbel (Ziehen oder Pfeiltasten), wandern die Pflanzen darauf mit; Grösserziehen oder Drehen nimmt sie nicht mit. Auf der Karte liegt die Pflanze über dem Möbel, ein Klick wählt die Pflanze. Eine Pflanze hat kein "90° drehen" und "Umdrehen" (sie änderten nichts), so übernimmt sie nie das "Umdrehen" des Möbels darunter.
- **3D-Modell: Gestell und Kücheninsel** (Wünsche des Nutzers: "Kellergestell", "Insel ohne Spülbecken und Herd"): "Gestell" in der Kategorie "Schlafen", ein offenes Regal aus unbehandelter Kiefer mit Feldern von etwa 85 cm, Leitern mit Sprossen und Füssen aus Stahl, standardmässig 1,8 m hoch und mit eigener Höhe wie der Schrank. "Kücheninsel" in der Kategorie "Küche": Sockel, Unterschränke mit Fronten und die Arbeitsplatte aus Stein der Küchenzeile, ohne Spüle, Kochfeld und Oberschränke; die Platte steht hinten über.

### Geändert

- **Tests:** die zweite Testumgebung (Home Assistant 2026.10) legt `habluetooth` auf die Version von Home Assistant fest; eine neue Version liess dort jeden Test scheitern.
- **Plan: das Schloss bleibt beim Scrollen sichtbar** (Wunsch des Nutzers: "fest kleben und runter rutschen"): am Computer klebt das Schloss des Plans oben auf der Höhe von "Jetzt aktiv" und gleitet mit, bis die Karte endet. Am Handy und in der Karte fürs Dashboard bleibt es im Kopf der Karte.

## [2.37.1] - 2026-12-20

### Behoben

- **Plan in 3D: das erste Wischen nach dem Öffnen zeigte das Nachbarstockwerk flach** (Meldung des Nutzers): mit zwei Stockwerken in 3D zeigte das erste Wischen nach dem Öffnen der App das Nachbarstockwerk kurz als flachen Plan, bevor es zu 3D wechselte; erst ab dem zweiten Wischen glitt es in 3D herein. Ein Stockwerk gleitet in 3D mit einem Standbild seines Modells mit, und dieses Bild gab es erst, nachdem das Stockwerk einmal in 3D gezeigt worden war; sein Modell wurde erst gerechnet, wenn man es wählte. Die Übersicht stösst Modell und Planbild der Stockwerke links und rechts, die in 3D gezeigt werden, jetzt gleich an und zeichnet ihr Standbild, sobald sie nichts zu tun hat (nie während man wischt oder dreht); das sichtbare Stockwerk ändert sich dabei nicht, auf der Seite verschiebt sich nichts. Ändert sich ein Sensor oder eine Zone dieses Stockwerks, wird sein Standbild neu gezeichnet. Ein Nachbarstockwerk in 3D gleitet jetzt schon beim ersten Wischen in 3D herein, sobald sein Modell gerechnet ist (im Testaufbau rund 0,7 Sekunden nachdem die 3D-Ansicht erscheint; bei einem grossen Plan kann die Erkennung länger dauern). Steht das angezeigte Stockwerk in 2D, gleitet der Nachbar weiterhin flach herein, sein Modell ist aber gerechnet und er steht bei der Ankunft sofort in 3D.

## [2.37.0] - 2026-12-20

### Hinzugefügt

- **3D-Modell: Fernseher und Pflanze** (Wunsch des Nutzers): zwei weitere Möbel in der Kategorie "Wohnen". Der Fernseher steht auf einem weissen Lowboard mit Eichenplatte, Fronten und Füssen; der Bildschirm sitzt auf einem Fuss und schaut nach vorn ("Umdrehen" dreht ihn zur anderen Seite), bis 1,45 m breit. Die Pflanze steht in einem Topf aus Terrakotta mit Erde und wird mit ihrer Grösse höher (0,5 m breit rund 1,1 m hoch, höchstens 1,9 m); ihre Blätter liegen in zwei Grüntönen übereinander. Auf der Karte zeigt der Fernseher sein Lowboard mit dem Bildschirm als dunklem Balken, die Pflanze einen runden Topf mit Blättern.

## [2.36.2] - 2026-12-20

### Behoben

- **Reiterleisten: ein Tipp direkt nach dem Ziehen der Kapsel ging verloren** (Meldung aus dem Schwesterprojekt UniFi Dynamic Clients, das denselben Baustein nutzt): nach dem Ziehen der Kapsel mit dem Finger überging die Leiste eine halbe Sekunde lang den nächsten Klick, weil sie den Klick erwartete, den der Browser nach einer Geste schickt. Nach einer Fingerbewegung schickt der Browser aber oft keinen, und ein echter Tipp auf einen anderen Reiter in dieser halben Sekunde tat nichts. Ein neuer Druck beginnt jetzt immer eine neue Geste.
- **Reiterleisten in Karten fürs Dashboard: die Kapsel folgte nach dem Aus- und Einhängen der Karte keiner Breitenänderung mehr** (dieselbe Meldung): nahm das Dashboard eine Karte von der Seite und setzte sie wieder ein (etwa beim Wechsel der Ansicht), blieb ihre Reiterleiste beim alten Beobachter der Grösse angemeldet, und nach der nächsten Breitenänderung (Handy gedreht) stand die Kapsel neben ihrem Reiter. Die Leiste wird jetzt neu angemeldet und die Kapsel sofort ausgerichtet.

## [2.36.1] - 2026-12-19

### Behoben

- **Räume erkennen: eine frei stehende Treppe teilt ihren Raum nicht mehr** (Wunsch des Nutzers): eine Treppe aus Strichen, ein Tisch oder eine Brüstung mitten im Raum machte den Raum zu einem Ring darum, und der Ring zerfiel an seinen schmalen Stellen in zwei Räume. Ein kleines Wandstück, das nirgends an den Aussenraum grenzt, zählt beim Suchen der Räume nicht mehr. Eine Trennwand zwischen zwei Durchgängen teilt weiter: ein Stück, das an beiden Enden nahe an eine Wand reicht, bleibt.
- **Räume erkennen: leicht gedrehte oder gescannte Planbilder** (Wunsch des Nutzers): ein dünner Strich (Küchenzeile, Möbel) wurde in einem solchen Bild ein Band von drei Zellen und galt als dicke Wand. Ein Raum endete dann an der Küchenzeile statt an der Wand, und ein Möbelstück teilte einen Raum. Die Länge eines dünnen Strichs zählt jetzt ohne die Wand, an der er hängt, und ein einzelner dunkler Fleck, wo zwei dünne Striche sich treffen, ist keine dicke Wand mehr. Weiter eine Grenze: die Schraffur einer Treppe in einem verrauschten Scan kann einen Flur so verengen, dass er als zwei Räume gefunden wird.
- **Räume erkennen: Plan in einem gezeichneten Blattrahmen**: der Streifen zwischen Rahmen und Haus galt als einziger Raum (das ganze Blatt), und jeder echte Raum fiel als "in einem grösseren Raum" weg. Die Räume werden jetzt gefunden wie ohne Rahmen.
- **Räume erkennen: ein schmales zweites Zimmer** (Bad, Flur) neben einem grossen Raum fällt nicht mehr als Türtasche weg.

## [2.36.0] - 2026-12-19

### Hinzugefügt

- **3D-Modell: neue Erkennung mit durchgehenden Wänden** (Wunsch des Nutzers: "kleine Teile innerhalb von einem Wandzug werden plötzlich als Einzelteile erkannt, sind höher als andere oder machen Probleme beim Einsetzen von Fenstern"): die Erkennung des 3D-Modells ist neu gebaut. Sie sucht zuerst gerade Wandzüge, durch ihre Türen und Fenster hindurch, und gibt jedem Zug einen Querschnitt. Eine Wand ist jetzt zwischen ihren Öffnungen ein Stück; Unterbrüche gibt es nur noch an Ecken, wo eine Wand an einer anderen endet, und wo die Dicke wirklich wechselt. Eine Wand, an die eine andere im T stösst, bleibt ein Stück. Pfeiler und ein Kaminblock an der Wand sind eigene Stücke, die Wand läuft darunter durch.
- **Fenster so tief wie ihre Wand** (Wunsch des Nutzers): eine Öffnung ist ein Abschnitt ihres Wandzugs und genau so tief wie die Wand. Glaslinien und die Linie einer Fensterbank stehen nicht mehr als hauchdünne Wände in voller Höhe im Fenster: ein Fenster ist in 3D ein Fenster und nicht mehr zugemauert.
- **Sturz, Brüstung, Glas und Rahmen folgen der Höhe ihrer Wand** (Meldung des Nutzers: "höher als andere"): in einer Wand mit eigener Höhe steht über einer Tür oder einem Fenster nichts mehr bis zur Decke; eine zur Wand gemachte Öffnung ist so hoch wie ihre Wand, ein von Hand eingesetztes Fenster ebenso. Ist die Wand ausgeblendet, zeichnet auch ihr Fenster nichts. "Ganzer Zug" meint jetzt die ganze gerade Wand, auch links und rechts ihrer Türen und Fenster. Ein Tipp mit "Entfernen" nimmt darum den ganzen Wandabschnitt zwischen zwei Öffnungen oder Ecken; für einen Teil davon ziehst du ein Rechteck.
- **"Umstellen" für bestehende Modelle**: ein Modell aus einer früheren Version rechnet weiter mit der alten Erkennung, weil seine Korrekturen Punkte auf den alten Stücken sind. Das Kapitel "3D-Modell" im Plan-Editor zeigt "Bessere Erkennung verfügbar" mit dem Knopf "Umstellen": er rechnet die Korrekturen um (ein Schritt für "Rückgängig", gespeichert erst mit "Speichern"). Möbel, von Hand gesetzte Öffnungen und Wände, Ausschnitte, Massstab und Einstellungen bleiben; Art, Umdrehen und Verknüpfung einer Öffnung gehen an die neue Öffnung; ein ganz ausgeblendetes Stück bleibt ausgeblendet, ein ausgeblendeter Teil einer jetzt längeren Wand wird dort ausgeschnitten (nie unter einer Wand, die du darüber gezeichnet hast); eine Höhe oder ein Block geht an die Wand, deren grösserer Teil sie hatte; ein Bereich bleibt ein Bereich, wenn er noch dasselbe meint. Eine Meldung nennt, wie viele Korrekturen nicht mehr passten. Ein neues Modell und "Neu erkennen" rechnen gleich mit der neuen Erkennung.

### Geändert

- **Leicht gedrehte oder gescannte Planbilder**: die alte Erkennung hielt hauchdünne Streifen der Wand entlang für Fenster oder Durchgänge und zerlegte Wände in viele Stufen; die neue behält die echten Öffnungen (ein Streifen ohne echte Lücke quer durch die Wand ist Wand) und braucht viel weniger Stücke. Eine gebogene Linie (ein Gebüsch) besteht weiter aus Stufen, in etwa halb so vielen Stücken.

## [2.35.0] - 2026-12-19

Nicht veröffentlicht; enthalten in 2.36.0.

### Hinzugefügt

- **Abzeichen "3D" am Reiter "Planbild"** (Wunsch des Nutzers): im Plan-Editor trägt der Reiter "Planbild" oben rechts in der Ecke ein kleines violettes Abzeichen "3D", sobald das Stockwerk ein 3D-Modell hat. So ist klar, wo die Einstellungen für 3D zu finden sind. Es ist nur eine Marke am vorhandenen Reiter, kein weiterer Knopf; ohne 3D-Modell fehlt das Abzeichen. Am Computer hält der Reiter etwas Platz dafür frei, das Abzeichen liegt nie auf dem Text.

## [2.34.0] - 2026-12-18

### Hinzugefügt

- **Türblatt an jeder Tür** (Wunsch des Nutzers): eine Tür ohne Sensor ist kein blosser Rahmen mehr, der wie ein offener Durchgang aussieht; in 3D trägt sie jetzt ein geschlossenes Türblatt. Eine Tür mit Sensor bewegt sich wie bisher mit dem Sensor.
- **Türblatt je Tür: geschlossen, angelehnt oder offen** (Wunsch des Nutzers): eine gewählte Tür zeigt "Türblatt" mit "Geschlossen", "Angelehnt" und "Offen" (35° und 75°, zur Seite, auf der die Tür aufgeht). Die Wahl wird bei der Tür gespeichert und bleibt beim Verschieben, Ziehen und Drehen; "Anschlag wechseln" und "Andere Seite" gelten weiter. Eine Tür mit Sensor zeigt stattdessen einen Hinweis: das Türblatt folgt dem Sensor.

## [2.33.0] - 2026-12-18

### Hinzugefügt

- **Wartungsmeldungen als Schalter am Sensor** (Wunsch des Nutzers): die Sensoransicht, Reiter "Gerät", hat jetzt ein Kapitel "Wartungsmeldungen" mit zwei Schaltern, "Batterie schwach" und "Sensor nicht erreichbar", standardmässig an. Ausschalten trägt den Sensor gleich in die Ausnahmen der Meldung ein (gespeichert, nur diese Liste; es ist dieselbe Liste wie unter Konfiguration › Meldungen, wo sie sich auch bearbeiten lässt), Einschalten nimmt ihn heraus. Bei einem Sensor ohne Batterie ist der Schalter "Batterie schwach" mit einem Hinweis gesperrt.

### Geändert

- **Kapitel "Sensor-Konfiguration" mit schönerem Knopf** (Wunsch des Nutzers): der Knopf "In der Konfiguration zeigen" steht in einem eigenen Kapitel; er ist jetzt ein breiter Knopf mit Symbolkachel, einer Zeile Text und einem Pfeil. Funktion wie bisher.

## [2.32.0] - 2026-12-18

### Hinzugefügt

- **Treppengeländer wählbar** (Wunsch des Nutzers: "kein Geländer, Glas, ein normales und Mauer", "auf welchen Seiten"): eine gewählte Treppe zeigt jetzt "Geländer" mit "Keines", "Glas", "Normal" und "Mauer" und darunter die Seiten rund um ein kleines Bild der Treppe, gesehen beim Gehen vom Anfang (unten) zum Ende (oben): Links, Rechts, Ende und Anfang. Eine Seite antippen schaltet ihr Geländer ein oder aus; bei "Keines" sind die Seiten gesperrt, von "Keines" aus kommen die üblichen Seiten zurück. Normal ist ein Geländer mit Eichenhandlauf, Glas hat einen Handlauf aus Stahl, die Mauer ist weiss mit Abdeckung aus Stein. Eine Treppe nach unten bietet alle vier Seiten (wie bisher Normal links, rechts und am Ende), eine Treppe nach oben Links und Rechts (wie bisher ohne Geländer); dort steigt das Geländer mit den Stufen und bleibt unter der Decke.
- **Sofa in L-Form** (Wunsch des Nutzers): unter "Wohnen" gibt es neben "Sofa" das "Sofa L-Form": Rücken über die ganze Länge, eine Armlehne am Kopfende und am anderen Ende die Liege bis nach vorn, mit Sitz-, Rücken- und Liegekissen. "Liege auf der anderen Seite" spiegelt es, "Umdrehen" dreht es ganz; Karte und 3D sind gleich.
- **Raumhöhe wird angezeigt** (Wunsch des Nutzers: "dass man weiss, was das gerade ist an dieser Stelle"): der Reiter "Raumhöhe" eines Wandstücks nennt den Wert, zum Beispiel "Raumhöhe 2,50 m".

### Behoben

- **Text der Knöpfe in der Auswahl**: "Anfang am anderen Ende" lief in einer schmalen Seitenleiste über den Rand des Knopfs; lange Texte in den Knöpfen der Auswahl brechen jetzt um.

## [2.31.0] - 2026-12-18

### Hinzugefügt

- **Eigene Höhe für Schrank, Kommode, Sideboard und Kühlschrank** (Wunsch des Nutzers): ein gewähltes Möbel dieser Arten zeigt "Höhe" mit "Standard" (Schrank 2,10 m, Kommode 0,87 m, Sideboard 0,77 m, Kühlschrank 1,85 m) oder "Eigene" mit Regler und Zahl von 0,30 m bis zur Wandhöhe. In 3D entsteht das Möbel in dieser Höhe: eine höhere Kommode bekommt mehr Schubladen, ein Kühlschrank unter 1,2 m eine Tür. Die Höhe bleibt beim Verschieben, Ziehen und Drehen; ein Wechsel der Art beginnt wieder bei "Standard".

### Geändert

- **Keine Kennzahlen unter "Wandhöhe"** (Wunsch des Nutzers: "Diese Angaben braucht es nicht"): das Kapitel "3D-Modell" im Plan-Editor nennt keine Wandstücke, Türen, Fenster, Durchgänge, ausgeblendeten und gezeichneten Wände mehr.
- **"Entfernen" mit einem Tipp entfernt nur das Wandstück** (Meldung des Nutzers: "es wird oft immer noch zu viel gelöscht"): ein Tipp mit "Entfernen" blendet jetzt nur das angetippte Stück aus, so wie "Auswählen" es wählt; nochmals tippen holt es zurück. Ein als Ganzes ausgeblendeter Zug (auch aus früheren Versionen) kommt mit einem Tipp als Ganzes zurück. Um nur einen Teil eines langen Stücks zu entfernen, ein Rechteck darüber ziehen.
- **Hauptreiter in der Leiste oben: gleich grosse Schrift, saubere Bewegung** (Meldung und Wunsch des Nutzers: "Heute wird bei diesem Effekt die Schriftgrösse minim kleiner", "Mach den Effekt perfekt"): wandern "Übersicht", "Protokoll" und "Konfiguration" beim Scrollen in die Leiste neben dem Menüknopf, bleibt die Schrift so gross wie in den grossen Reitern darunter (am Handy 13 px, am Computer 14 px; bisher 12,5 px) und wird unterwegs nicht mehr verkleinert; nur das Symbol und die Leiste werden kleiner. Symbol und Text wandern jetzt im Feld ihres eigenen Reiters: zuerst rückt das Symbol links neben den Text, dann kommen beide auf eine Zeile, im Gleichschritt mit der Leiste. Die Leiste wird zuerst schmal und steigt dann neben den Menüknopf. Am Computer tragen die Reiter in der Leiste dieselben langen Namen wie die grossen. Auf sehr schmalen Handys (320 px) hat die Leiste etwas mehr Platz.

### Behoben

- **Einsaugen der Hauptreiter**: unterwegs lag das Symbol kurz auf seinem Text, der Text ragte kurz aus der Kapsel des gewählten Reiters, und die Ecke der Leiste fuhr unter den Strichen des Menüknopfs durch. Geprüft wird jetzt jeder einzelne Scrollpixel.
- **Punkt "ungespeichert" in der Leiste**: der Punkt an "Konfiguration" fehlte, sobald die Reiter in der Leiste steckten; er wandert jetzt mit hinein.
- **Text der Reiter am Computer**: beim Einsaugen wechselte der Text von "Konfiguration" auf "Konfig."; er bleibt jetzt gleich.
- **Gerät gedreht, während die Reiter halb in der Leiste stecken**: die Kapsel des gewählten Reiters blieb neben ihrem Reiter stehen, bis man scrollte; sie fährt jetzt von selbst an ihren Platz.
- **Reiter "Protokoll" in der Leiste, Handy gedreht** (Wunsch des Nutzers): steckten die Reiter im Protokoll in der Leiste und drehte man das Handy von quer auf hoch, fielen sie heraus und die Seite sprang nach oben. Ist eine Seite kürzer als der Bildschirm, wurde der Platz unten zu knapp berechnet; er reicht jetzt immer bis zur Stelle, an der die Reiter in der Leiste stecken.

## [2.30.0] - 2026-12-17

Enthält die Änderungen aus 2.29.1.

### Hinzugefügt

- **Kategorien der Möbel** (Entscheid des Nutzers: "dann haben wir etwas Ordnung"): unter "Einsetzen" › "Möbel" zeigt eine Reiterleiste "Wohnen" (Sofa, Tisch, Esstisch, Stuhl, Sideboard, Pult), "Schlafen" (Bett, Kommode, Schrank), "Küche" (Küchenzeile, Kühlschrank) und "Bad" (WC, Lavabo, Dusche, Badewanne) nur die Möbel einer Kategorie; ebenso am gewählten Möbel, um seine Art zu wechseln.

### Geändert

- **"Durchsichtig" und die Wände sind zwei Einstellungen** (Wunsch des Nutzers): unter der 3D-Ansicht wählt "Wände" jetzt "Hoch" oder "Niedrig", daneben macht der Schalter "Durchsichtig" vorne durchsichtig, bei hohen wie bei niedrigen Wänden. Die bisherige Wahl wird übernommen ("Vorne durchsichtig" wird hoch und durchsichtig, "Ganz" hoch, "Niedrig" niedrig).
- **Möbel werden durchsichtig, wo sie im Weg stehen** (Wunsch des Nutzers): mit "Durchsichtig" wird ein Möbel vorne als Ganzes durchsichtig, wenn es beim aktuellen Winkel den Blick verdeckt. Steil von oben nur hohe (Schrank, Küche mit Oberschränken, Dusche), flach auch niedrigere; niedrige wie Stühle bleiben beim üblichen Winkel ganz.
- **Esstisch:** die sechs Stühle stehen immer an den langen Kanten, auch wenn der Esstisch tiefer als breit gezogen wird.
- **Weniger Text in "3D-Modell bearbeiten"** (Wunsch des Nutzers: "Text minimieren, in ein Info i verpacken, auch Desktop"): die Anleitung des Werkzeugs und die Legende stehen nicht mehr auf und unter der Karte; der Knopf "i" in der Zoomleiste öffnet das Fenster "Hinweise und Legende" mit der Anleitung des gewählten Werkzeugs und der Legende in Kapiteln (Wände, Öffnungen, Treppe und Möbel, Sensoren). Nur Verknüpfen, Messen und Zuschneiden zeigen ihre Anleitung weiter sofort.
- **"Abbrechen" und "Schliessen" mit X** (Wunsch und Entscheid des Nutzers, Mockup Variante A): jeder Knopf "Abbrechen" oder "Schliessen" in einer Fusszeile oder einem Formular trägt jetzt dasselbe X wie der runde Knopf oben rechts in jedem Fenster; Rückfragen bleiben, wie sie sind.
- **Ein Tipp wählt nur das Wandstück** (Wunsch des Nutzers: "Markiere default immer nur dieses Stück, genau umgekehrt als heute"): mit "Auswählen" wählt ein Tipp auf eine Wand jetzt nur dieses Stück; ein zweiter Tipp darauf oder "Ganzer Zug" wählt den ganzen Wandzug. "Entfernen" blendet mit einem Tipp weiter den ganzen Zug aus.
- **Keine Wahl "Nur dicke | Auch dünne Linien" mehr** (Wunsch des Nutzers: "Das muss automatisch funktionieren, streich es raus"): unter "Erkennung" fallen die Wahl und die Kennzahlen (Wandstücke, Türen, Fenster) weg; erkannt wird wie mit "Nur dicke" (lange dünne Linien an einer Wand sind schon Wände). Ein mit "Auch dünne Linien" gespeichertes Stockwerk behält sein Modell bis "Neu erkennen".

## [2.29.1] - 2026-12-17

Nicht veröffentlicht; enthalten in 2.30.0.

### Behoben

- **Der Rahmen in 3D behält am Handy seine Grösse** (Meldung des Nutzers: "sehr irritierend, wenn es immer grösser und kleiner wird"): bisher folgte seine Höhe dem Modell im Bild beim aktuellen Blickwinkel und änderte sich mit jedem Drehen, Kippen und Zoomen. Jetzt ist er immer so hoch wie der Plan, wie am Computer.

## [2.29.0] - 2026-12-17

Enthält die Änderungen aus 2.28.0.

### Geändert

- **Ein viel schöneres 3D-Modell** (Wunsch des Nutzers: "viel mehr Liebe", "es ist alles nur angedeutet"): jedes Möbel besteht jetzt aus vielen Teilen in eigenen Materialien (Eiche, Nussbaum, weisser Lack, Polster, Bettwäsche, Stein, Chrom, Keramik):
  - Sofa mit Füssen, Sitz- und Rückenkissen und zwei Zierkissen; Bett mit gepolstertem Kopfteil, Matratze, Decke und Kissen.
  - Tisch und Esstisch mit Beinen und Zargen; jeder Stuhl mit Beinen, Polster und einer Lehne aus zwei Pfosten und einem Brett.
  - Kommode, Schrank und Sideboard mit Sockel oder Füssen und Fronten mit Fugen und Griffen; Pult mit Schubladenkorpus und Bildschirm.
  - Küchenzeile mit Sockel, Fronten, Arbeitsplatte aus Stein mit Spüle, Armatur und Kochfeld und Oberschränken; Kühlschrank aus Edelstahl mit zwei Türen.
  - WC mit Spülkasten, Drücker und Schüssel; Lavabo mit vertieftem Becken und Armatur auf einem Unterschrank; Dusche mit Wanne, Ablauf, Glas zwischen Profilen aus Chrom und Brause; Badewanne mit Wänden, vertieftem Boden, Ablauf und Armatur.
- **Fenster, Türen und Treppen in 3D:** Fenster haben einen Rahmen (breite mit Pfosten) und innen und aussen eine Fensterbank, Türen, Schiebetüren und Garagentore eine Zarge. Treppen haben Tritte aus Holz und helle Setzstufen; eine Treppe nach unten hat ein Geländer an beiden Seiten und am Ende, am Einstieg offen.
- **Licht und Schatten:** ein weiches zweites Licht, Wände und Möbel am Boden etwas dunkler und unter jedem Möbel ein weicher Schatten. Möbel bleiben ganz sichtbar, wenn die Wände vorne durchsichtig werden, und werden in einem Durchgang gezeichnet, damit auch viele Möbel flüssig bleiben.
- **Wände "Niedrig":** Teile, die erst über dem Schnitt beginnen (Sturz über einer Tür, Oberschränke), fallen weg, statt als flache Platte auf der Höhe des Schnitts zu liegen.

## [2.28.0] - 2026-12-17

Nicht veröffentlicht; enthalten in 2.29.0.

### Hinzugefügt

- **Stuhl** (Wunsch des Nutzers): ein einzelner Stuhl als neues Möbel (0,45 × 0,5 m), mit Sitz aus Stoff und Lehne aus Holz.

### Behoben

- **Möbel und Öffnungen drehen sich beim Grösser- oder Kleinerziehen nie mehr** (Meldung des Nutzers: "gewisse Objekte drehen sich noch immer"): bisher folgte die Richtung der längeren Seite, ein senkrecht stehendes Möbel drehte sich, sobald es quadratisch wurde. Die Richtung wird jetzt mit dem Möbel gespeichert; Möbel lassen sich wieder beliebig lang und tief ziehen, ohne sich zu drehen, und "90° drehen" dreht auch quadratische.

## [2.27.0] - 2026-12-17

Enthält die Änderungen aus 2.26.0.

### Hinzugefügt

- **Kühlschrank** (Wunsch des Nutzers): ein neues Möbel (0,6 × 0,65 m): auf der Karte mit Tür, Gefrierfach und Griff, in 3D weiss und 1,85 m hoch.
- **Türen und andere Öffnungen frei platzieren** (Wunsch des Nutzers): eine Öffnung, die man in der Mitte zieht, verschiebt sich jetzt in alle Richtungen; nahe einer Wand rastet sie in deren Mitte ein. "90° drehen" dreht jetzt auch Türen, Fenster, Durchgänge, Schiebe- und Garagentore, damit sie auf eine Wand der anderen Richtung passen.
- **Treppen um 90° drehen** (Meldung des Nutzers): auch Treppen haben jetzt "90° drehen"; ihre Laufrichtung dreht mit.

### Geändert

- **Möbel drehen sich beim Grösserziehen nicht mehr** (Meldung des Nutzers: "das Lavabo dreht sich ständig"): an einem Griff ziehen behält die Richtung; es wird höchstens so tief wie lang. Gedreht wird mit "90° drehen".

## [2.26.0] - 2026-12-17

Nicht veröffentlicht; enthalten in 2.27.0.

### Hinzugefügt

- **Dusche und Badewanne** (Wunsch des Nutzers): zwei neue Möbel unter "Einsetzen" › "Möbel". Die Dusche (0,9 × 0,9 m) zeigt ihre Wanne mit dem Abfluss und die Glaswände vorn und am Anfang; in 3D eine flache Wanne aus Keramik mit zwei Glaswänden bis 2 m. Die Badewanne (1,7 × 0,75 m) zeigt die gerundete Wanne mit dem Abfluss; in 3D weisse Keramik, 55 cm hoch. Beide lassen sich verschieben, in der Grösse ändern und drehen wie die übrigen Möbel.

## [2.25.0] - 2026-12-17

### Hinzugefügt

- **Esstisch mit sechs Stühlen** (Wunsch des Nutzers): ein neues Möbel unter "Einsetzen" › "Möbel". Ein Tipp stellt ihn mit 1,8 × 1,8 m hin: der Tisch in der Mitte, je drei Stühle mit Lehne an den Längsseiten. Verschieben, beliebig gross ziehen, drehen oder in ein anderes Möbel ändern wie bei den übrigen Möbeln; die Stühle passen sich der Grösse an. In 3D steht der Tisch auf vier Beinen, die Stühle haben Sitze aus Stoff und Lehnen aus Holz.

## [2.24.0] - 2026-12-17

### Hinzugefügt

- **Weitere Möbel** (Wunsch des Nutzers): Sideboard, Pult, Küchenzeile, WC und Lavabo, gesetzt und bearbeitet wie die übrigen Möbel. Die Küchenzeile zeigt auf der Karte Spüle und Kochfeld und hat in 3D eine Arbeitsplatte aus Stein; WC und Lavabo sind aus weisser Keramik.
- **Bodentiefe Fenster** (Wunsch des Nutzers): ein Fenster hat unter seinen Arten den Schalter "Bodentief"; das Glas reicht dann ohne Brüstung bis zum Boden, ein verknüpftes Fenster kippt ab dem Boden.
- **Balkontüren** (Wunsch des Nutzers): neue Art "Balkontür" für erkannte und gesetzte Öffnungen: Glas vom Boden bis zum Sturz; mit einem Türkontakt schwingt der Glasflügel in 3D auf wie eine Tür. Tür- und Fensterkontakte gehören von selbst dazu.

### Behoben

- **Treppen nach unten sehen in 3D wie Treppen aus** (Meldung des Nutzers: "zu flach"): statt Streifen auf dem Boden hat der Boden jetzt eine echte Öffnung, darunter führen die Stufen einzeln hinab, nach unten dunkler, mit den Wänden des Treppenschachts. Sie erscheinen nur durch die Öffnung, nie durch den Boden.

## [2.23.0] - 2026-12-17

### Hinzugefügt

- **Möbel in "3D-Modell bearbeiten"** (Wunsch des Nutzers): das Werkzeug "Einsetzen" bietet über "Öffnungen" jetzt "Möbel": Sofa, Tisch, Bett, Kommode und Schrank. Antippen, wo das Möbel stehen soll (es erscheint in einer üblichen Grösse, zum Beispiel ein Sofa 2,0 × 0,9 m), oder ein Rechteck in seiner Grösse ziehen. Mit "Auswählen" frei verschieben, an den Griffen Länge und Tiefe beliebig ziehen, "90° drehen" oder "Umdrehen", oder in ein anderes Möbel ändern. Auf der Karte stehen sie wie in einem Einrichtungsplan (Sofa mit Rücken und Armlehnen, Bett mit Kopfteil und Kissen, Kommode mit Schubladen, Schrank mit Türen), in 3D aus Holz oder Stoff und nie höher als der Raum. Ein Möbel schneidet nie eine Wand auf.

### Geändert

- **"Öffnung einsetzen" heisst jetzt "Einsetzen"** (Wunsch des Nutzers): es setzt Möbel, Öffnungen in der Wand und Treppen. Unter "Möbel" bietet "Öffnungen" wie bisher "In der Wand" und "Treppe".

## [2.22.0] - 2026-12-17

### Hinzugefügt

- **Treppen in "3D-Modell bearbeiten"** (Wunsch des Nutzers): "Öffnung einsetzen" bietet jetzt "In der Wand" oder "Treppe". Die Treppe von ihrem Anfang bis zu ihrem Ende ziehen (1 m breit), "Nach oben" oder "Nach unten" wählen, den Anfang ans andere Ende legen, sie frei verschieben und länger oder beliebig breit ziehen. Nach oben: in 3D steigen die Stufen bis an die Decke. Nach unten: eine Öffnung im Boden, die Stufen werden nach unten dunkler. Eine Treppe schneidet nie eine Wand auf. Vorerst nur gerade Treppen. Eine gesetzte Öffnung lässt sich mit der neuen Art "Treppe" auch zur Treppe machen.
- **Öffnungen verschieben und in der Grösse ändern** (Wunsch des Nutzers): mit "Auswählen" eine Öffnung in der Mitte greifen und entlang ihrer Wand verschieben; die runden Griffe an den Enden machen sie breiter oder schmaler, die eckigen an den Seiten tiefer (höchstens so dick wie die Wand daneben). Beim Ziehen steht die Grösse in Metern da, die Karte "Auswahl" nennt Breite und Tiefe. Eine erkannte Öffnung, die man zieht, wird an ihrer alten Stelle zur Wand und eine gesetzte Öffnung derselben Art; Anschlag, Seite und eine Verknüpfung von Hand gehen mit. Ein Schritt für "Rückgängig".
- **"Werkzeuge" über der Werkzeugleiste** von "3D-Modell bearbeiten" am Computer (Wunsch des Nutzers).

### Geändert

- **Klare Symbole für Öffnungen auf der Karte von "3D-Modell bearbeiten"** (Meldung des Nutzers: "man erkennt nicht, in welche Richtung die Türe öffnet"; Mockup karte-oeffnungen-v1, Variante B): wie im Bauplan, in der Farbe der Art. Eine Tür zeigt ihren Flügel am Anschlag und einen gestrichelten Bogen, wohin sie aufgeht, gleich wie in 3D; ein Fenster zwei Glaslinien; eine Schiebetür zwei versetzte Flügel mit Doppelpfeil; ein Durchgang gestrichelte Linien; ein Garagentor einen Balken mit dem gestrichelten Weg unter die Decke. Sensoren sind runde Knöpfe mit dem Symbol ihrer Art statt eines leeren Punkts; die Linie zu ihrer Öffnung trägt deren Farbe. Die Legende zeigt diese Symbole, auch Schiebetür, Garagentor, Treppe und Sensor.

## [2.21.0] - 2026-12-16

### Hinzugefügt

- **"Neu erkennen" für das 3D-Modell** (Wunsch des Nutzers): im Plan-Editor, Reiter "Planbild", Kapitel "3D-Modell", links neben "3D-Modell bearbeiten". Nach einer Rückfrage, die genau nennt, was wegfällt, nimmt er alle Korrekturen des Stockwerks weg (ausgeblendete und gezeichnete Wände, Höhen, Blöcke, Arten und von Hand gesetzte Öffnungen, Ausschnitte, Verknüpfungen mit Sensoren, Massstab von Hand und "Auch dünne Linien"), und das Modell wird neu erkannt; Wandhöhe, Zuschnitt und Blickwinkel bleiben. Ein Schritt für "Rückgängig", gespeichert erst mit "Speichern". Gesperrt, solange es nichts zurückzusetzen gibt.

### Geändert

- **3D-Modell: kleine Teile an Wänden verschmelzen** (Wunsch des Nutzers). Die Erkennung füllt Kerben und schmale Spalten in einer Wand, macht aus einer Wand aus zwei parallelen Linien (CAD-Plan) einen Quader statt zweier hauchdünner Wände und verschmilzt Stufen und Streifen entlang einer leicht schrägen oder kantengeglätteten Wand zu grösseren Stücken; einzelne Nasen neben einer Tür oder einem Fenster fallen weg. Eine Treppe aus Strichen im gleichen Abstand und ein gebogenes Gebüsch behalten ihre Form; Türen, Fenster, Durchgänge und der Massstab bleiben genau wie bisher. Auf den Testplänen hat ein schräger Plan rund 60 % weniger Stücke, ein CAD-Plan rund 70 % weniger.
- **Eine Korrektur auf einem früheren Splitter gilt jetzt für das ganze Stück, in dem er aufgegangen ist.** Korrekturen sind Punkte auf dem Planbild; ein Punkt, der einen kleinen Splitter ausblendete oder erhöhte, blendet jetzt die Wand aus, zu der der Splitter gehört, oder erhöht sie. Fehlt nach dem Update eine Wand, blende sie in "3D-Modell bearbeiten" wieder ein oder nimm "Neu erkennen".

## [2.20.0] - 2026-12-15

Enthält die Änderungen aus 2.19.1.

### Hinzugefügt

- **"Speichern" in "3D-Modell bearbeiten"** (Wunsch des Nutzers): speichert den Plan mit den Änderungen im Fenster sofort, ohne es zu schliessen, zum Zwischenspeichern. "Übernehmen" und "Abbrechen" bleiben, wie sie sind. Am Handy trägt der Knopf nur die Diskette.

## [2.19.1] - 2026-12-15

Nicht veröffentlicht; enthalten in 2.20.0.

### Behoben

- **Jedes Fenster lässt sich am Titel verschieben** (Meldung des Nutzers): die Schritt-Editoren der Aktionen und der Meldungen, die Sensoransicht, die Protokolle der HealthCheck-Dienste und der Empfangsprüfung und "Voreinstellungen anwenden" nahmen den Griff am Titel nicht an; jetzt tun sie es, und beim Ziehen wird nie der Text des Titels markiert. Knöpfe und Felder im Titel bleiben Knöpfe und Felder.
- **Ein mit der Maus in der Grösse geändertes Fenster lässt keine verzerrte Karte oder Grafik mehr stehen** (Meldung des Nutzers): die Karte in "3D-Modell bearbeiten" und anderer Inhalt, der nach seiner Grösse zeichnet, zeichnet schon beim Ziehen des Randes neu, nicht erst nach Scrollen oder Zoomen.

## [2.19.0] - 2026-12-15

### Hinzugefügt

- **Fenster am Computer lassen sich mit der Maus verschieben und in der Grösse ändern** (Wunsch des Nutzers): ein Fenster am Titel greifen und ziehen, oder an seinen Rändern und Ecken grösser oder kleiner ziehen, wie ein Fenster am Computer; der Zeiger zeigt es an. Jedes Fenster öffnet in seiner Standardgrösse, nach dem Schliessen gilt sie wieder, nichts wird gemerkt. Nie über den Bildschirmrand hinaus, nie kleiner als 320 × 240. Am Handy und Tablet bleiben die Fenster Vollbild.

## [2.18.1] - 2026-12-15

Enthält die Änderungen aus 2.17.4 und 2.18.0.

### Geändert

- **Der Test eines einzelnen Handys lässt die geplante Prüfung seiner Empfängergruppe nicht mehr ausfallen.** Lief der Test eines Handys noch zu einer geplanten Prüfzeit, startete die Prüfung der ganzen Gruppe nicht und galt als erledigt; die übrigen Handys blieben einen ganzen Rhythmus ungeprüft (bei monatlicher Prüfung einen Monat). Jetzt läuft die geplante Prüfung der ganzen Gruppe direkt nach dem Test.
- **3D-Modell: ein Teil eines Blocks zurück zur Wand behält den Rest.** "Wand" an einem Stück (oder einem markierten Teil) eines Bereichs, der auf einmal zum Block wurde, machte den ganzen Bereich wieder zu Wänden; jetzt werden nur diese Stücke Wand, die übrigen bleiben Block.
- **Der Selbsttest meldet einen Schritt der Überwachung, der eine Sirene schaltet.** Ein solcher Schritt, gespeichert vor 2.18.0, wird übersprungen (die Überwachung löst nie einen Alarm aus); der Selbsttest nennt jetzt Regel und Schritt, mit dem, was zu tun ist, statt ihn still zu überspringen.

## [2.18.0] - 2026-12-15

Nicht veröffentlicht; enthalten in 2.18.1.

Offene Punkte des Code-Reviews vom 2026-12-14 (Bericht `docs/REVIEW-2026-12-14.md`), wie entschieden, und zwei Wünsche zum 3D-Modell. Enthält die Änderungen aus 2.17.4.

### Hinzugefügt

- **Neue Art "Block" im 3D-Modell** für Möbel und Schränke: heller Holzton mit eigener Höhe (ohne Angabe 90 cm). Unter "Art" für eine gezeichnete Wand, ein erkanntes Stück oder einen markierten Bereich "Block" wählen; keine Öffnung, die du einsetzt, schneidet ihn.
- **Die Leiste der Modi der Bedienteil-Karte** im Dashboard verhält sich wie im Panel: die Kapsel gleitet, lässt sich mit dem Finger greifen und zu einem anderen Modus ziehen.

### Geändert

- **Gezeichnete Wände im 3D-Modell dürfen bis 200 Einheiten dick sein** (bisher 40), um einen Schrank oder Block mit einer Wand abzudecken.
- **Die Überwachung schaltet nie eine Sirene:** die Geräteliste von "Gerät schalten" bietet keine an, ein neuer oder geänderter Schritt damit wird abgelehnt, ein älterer Schritt mit Sirene wird übersprungen.
- **Ein Neustart in der Eingangsverzögerung mit beschädigtem gespeichertem Modus endet im Alarm** statt still deaktiviert; die Ausgangsverzögerung läuft weiter, wenn nur ein Modus eingeschaltet ist. Ein nach dem Neustart wiederhergestellter Alarm dauert immer bis zum Deaktivieren oder Quittieren.
- **Beschädigte Routinen und Regeln der Überwachung laufen nicht mehr teilweise;** sie bleiben aus und stehen im Selbsttest.
- **"Voreinstellungen auf Sensoren anwenden" behält ein eigenes "Immer aktiv" eines Sensors.**
- **Eine Funkqualität (LQI) von 0 gilt als "kein Messwert"**, wie 0 dBm; gibt es eine Signalstärke (RSSI), steht diese da.
- **Fehlertexte von Geräten gehen nicht mehr ans Panel;** es sagt stattdessen "Ein Gerät hat nicht rechtzeitig geantwortet" oder "Ein Gerät hat einen Fehler gemeldet (Art)".
- **Prüfungen von Eingaben nehmen keinen abschliessenden Zeilenumbruch mehr an.**
- Texte: die Fenster "Zurücksetzen" und "Löschen", das Protokoll der HealthCheck-Dienste und die Hinweise zum Anzeigenamen sagen jetzt richtig, was im Backup ist und wo der Anzeigename gilt; die Optionen der Ansicht des Plans nennen die Akzentfarbe statt Orange; der Selbsttest nennt Empfängergruppen und Empfangsprüfung mit Namen statt interner Kennungen; kleinere Korrekturen.
- Handbuch: der Moduswechsel aus Apple Home braucht den in der HomeKit Bridge eingetragenen Code (oder die Option abschalten); Block und Wanddicke; Zahlen nachgeführt.
- Entwicklung: Regeln aufgeteilt in `CLAUDE.md` und `docs/rules/` mit Test auf Vollständigkeit; die Gegenprobe der Mutationsprobe prüft jede Testauswahl; der Workflow des Abzeichens startet die Prüfungen für seinen Commit; die Images der Prüfungen haben einen festen Digest.

### Behoben

- **Einrichtungsassistent: "Code hinzufügen" wirft dich nicht mehr aus dem Assistenten** und auf eine andere Anlage (die Anlage lädt nach dem Speichern des Codes kurz neu).
- **Plan-Editor:** das X im Suchfeld des Fensters eines Bereichs oder einer Zone wirkt; nach den Pfeiltasten sind "Speichern" und "Rückgängig" sofort frei; nach "Neu zeichnen", Schliessen und Öffnen ist jede Form sichtbar; die Vorschau eines neuen Planbilds bleibt; ein neues Planbild mit 3D-Korrekturen verhindert das Speichern nicht mehr (die Korrekturen fallen weg, das Fenster sagt es); manche Bildgrössen lassen einen Sensor auf der untersten Zeile nicht mehr am Speichern scheitern; das Planbild flackert beim Ziehen nicht mehr; zu viele Sensoren in einer Form und vergebene Namen meldet das Fenster.
- **3D-Modell:** geht der Grafikkontext verloren (etwa in der App nach der Rückkehr aus dem Hintergrund), zeigt das Stockwerk 2D und kehrt von selbst zu 3D zurück; Geräte, die es nicht zeichnen können, zeigen 2D statt eines leeren Rahmens; Farben stimmen mit Themes, die oklch() oder color-mix() nutzen; in "3D-Modell bearbeiten" folgt die Vorschau einer gezogenen Wand, "Wie erkannt" wirkt unter einer eingesetzten Öffnung, die Grenze von 200 Korrekturen wird sofort gemeldet, Namen in "Verknüpft mit" stehen richtig; ein verlorener Fingerkontakt lässt den nächsten Finger nicht mehr zoomen.
- **Übersicht, Protokoll und Sensoransicht:** das Sensor-Blatt bleibt nach Escape auch auf mittelbreiten Bildschirmen zu; das Protokoll kommt auch bei vielen Änderungen nach; "Gestern", Beschriftungen der Grafiken und Tageszeilen stimmen nach der Zeitumstellung; "Zum Alarm" zeigt auch ältere Alarme und Alarme einer anderen Anlage; die Grafik eines laufenden Vorfalls lädt nach; geholte Zeiträume bleiben eine Minute gemerkt; "Sensoren hinzufügen" behält den Fokus im Suchfeld.
- **Konfiguration:** die Meldung "Gespeichert" liegt nicht mehr auf den Knöpfen unten in einem Fenster (am schmalen Handy blockierte sie "Code hinzufügen"); der Tabellenkopf bleibt in den Fenstern Codes, Empfängergruppen und Backups stehen; Aktionen prüfen "Warten" und das Klickziel wie der Server; die Pfeiltaste schiebt nie in eine volle Liste; Escape im Schritt-Editor hält einen Vorhör-Ton an; Namen von Routinen und Regeln werden wie im Server verglichen; Codes lassen sich für Benutzer mit langem Namen anlegen; Speichern einer Anlage scheitert nicht mehr an einem Wert eines abgeschalteten Modus; "Wiederholen" holt nach einer Änderung auf dem Server keinen alten Entwurf zurück; nach einem Ladefehler laden die Backups neu; ein gescheitertes Speichern der Meldungen schaltet nichts aus; Duplizieren einer Regel erzeugt nie einen zu langen Namen; nach einem Verbindungsfehler zeigt der Editor der Überwachung Sensoren nicht mehr als verschwunden.
- **Push-Knöpfe wirken auch bei Handys, die als eigene Empfänger der Alarmmeldung eingetragen sind.**
- **Die Überwachung meldet "wieder in Ordnung" nicht mehr doppelt,** wenn die Anlage kurz danach neu lädt.
- **Empfangsprüfung:** eine Änderung des Zeitplans meldet nicht mehr sofort "überfällig"; "Nächste Prüfung" zeigt in der doppelten Herbststunde keine vergangene Zeit; "Nur Auffälliges" zählt alle auffälligen Prüfungen; die Zeitleiste rechnet wie der Server.
- **HealthCheck:** ein Aufruf, der beim Entfernen der letzten Anlage läuft, legt keine Dateien an; Fehler des Selbsttests gehen auch während eines Alarms mit pausierten Lebenszeichen hinaus.
- **Backups:** beim Wiederherstellen gilt die Gesamtgrenze der Planbilder; Alarme mit sehr schmalem oder breitem Planbild behalten ihr Abbild des Plans; ein zurückgeholter eigener Ton mit langem, schon vergebenem Namen kommt unter einem freien Namen zurück.
- Ein Tipp auf den Modus, in dem die Anlage schon ist, tut nichts; die Zeile des Selbsttests ist vor der ersten Prüfung grau; eine neuere Ansicht auf diesem Gerät wird nicht von einer älteren überschrieben.

## [2.17.4] - 2026-12-15

Nicht veröffentlicht; enthalten in 2.18.1.

Offene Punkte des Code-Reviews vom 2026-12-14 (Bericht `docs/REVIEW-2026-12-14.md`), wie entschieden.

### Behoben

- **Deaktivieren oder Quittieren im ersten Moment eines Alarms stoppt seine Aktionen.** Lief beim Auslösen noch etwas (Voralarm der Eingangsverzögerung, ein Test), warteten die Alarmaktionen bis zu 3 Sekunden, bis es aufhörte. Ein Deaktivieren oder Quittieren in diesem Moment fand nichts zum Stoppen, und die Alarmaktionen starteten trotzdem: Sirene und Alarmton bei deaktivierter Anlage, ein Ton "bis zum Deaktivieren" ohne Ende, und der liegengebliebene Lauf hielt die Aktionen des nächsten echten Alarms auf. Jetzt starten die Aktionen nicht mehr, wenn der Alarm schon zu Ende ist, der abgelöste Lauf wird wie jeder andere zurückgestellt, und ein liegengebliebener Lauf eines früheren Alarms hält einen neuen Alarm nie auf.
- **Eine Anlage, die während des Wiederherstellens eines Backups scharf wird, behält ihren Modus.** Die Prüfung, dass ein Backup nie den Modus abschaltet, in dem eine Anlage scharf ist, lief nur am Anfang; wurde die Anlage während des Wiederherstellens (Töne, Einstellungen, Verlauf) scharf, war sie danach ohne Meldung deaktiviert und der Modus aus. Jetzt prüft es unmittelbar vor dem Schreiben der Einstellungen; der Modus bleibt an.
- **Ein beschädigtes Backup leert keine Empfänger, Gruppen oder HealthCheck-Dienste mehr.** Beschädigte gemeinsame Einstellungen (Meldungen, Voreinstellungen, HealthCheck-Dienste, Empfängergruppen, Empfangsprüfung) fielen auf die Grundeinstellung zurück und ersetzten deine, etwa die Empfänger der Alarmmeldung, ohne Fehler, auch in der Vorschau. Ein solches Backup wird jetzt als ungültig abgelehnt; ältere Formen von Backups kommen weiter zurück.
- **Ein eigener Ton, dessen Datei fehlt, spielt den Standardton des Schritts.** Verschwand die Datei bei laufendem Home Assistant, bekam der Lautsprecher einen Fehler und blieb still, und der Selbsttest blieb grün. Jetzt spielt der Standardton des Schritts, und der Selbsttest meldet den fehlenden Ton.
- **Eine beschädigte Regel der Überwachung hält die übrigen beim Start nicht mehr auf.**
- **Ein Backup entsteht auch, wenn die Datei eines eigenen Tons oder Planbilds fehlt** (ohne diese Datei, mit Warnung im Log); bisher scheiterte jedes Backup bis zum nächsten Neustart.
- **Beschädigte Uploads werden abgelehnt statt mit einem Serverfehler beantwortet** (NaN oder Infinity in einer Backup-Datei, eine Schrittart als Liste).

### Sicherheit

- **Der Knopf "Quittieren" der Alarmmeldung verlangt das Entsperren des Handys, wenn Quittieren den Code verlangt.** Wie bei "Deaktivieren" fragt iOS am gesperrten Handy jetzt nach Face ID oder dem Gerätecode, bevor quittiert wird; bisher quittierte der Knopf auch mit "Quittieren verlangt den Code" ohne jede Abfrage. Android fragt nicht (die Companion App kennt es nicht), wie bei "Deaktivieren". Nicht am Gerät geprüft.

### Geändert

- Die Panel-Dateien gehen gepackt hinaus (gzip), wenn der Browser es annimmt, rund 780 KB statt 2,75 MB.
- Härtungen auf dem Server ohne sichtbare Änderung: Speichern der Zonen prüft Kennungen wie das Backup, der Name eines hochgeladenen Tons wird nur bis 4 KB gelesen, die Prüfung des Protokolls eines Backups sieht eine begrenzte Zahl Einträge an, Sensorstatistik und Batterie-Wächter kommen nach dem Entfernen der letzten Anlage nicht wieder. Tests: mehr Zusagen geprüft, Tests ohne Home Assistant starten keines mehr, neue Zeilen der Mutationsprobe.
- Panel: Zuhörer, Beobachter und Zwischenspeicher werden freigegeben, wenn das Panel oder eine Ansicht verschwindet; kleine Härtungen ohne sichtbare Änderung; die Panel-Suiten prüfen strenger.
- **Mindestversion von Home Assistant ist jetzt 2026.2.0** (bisher 2024.12.0). Alarmageddon brauchte schon mindestens 2025.10 und startete auf älteren Versionen nicht; 2026.2 ist die älteste Version, gegen die die Tests laufen.

## [2.17.3] - 2026-12-14

Code-Review der ganzen Integration (Bericht `docs/REVIEW-2026-12-14.md`). Diese Version enthält nur Korrekturen, die kein Verhalten ändern, auf das du dich verlässt, und Sicherheitskorrekturen; offene Punkte, die einen Entscheid brauchen, stehen im Bericht.

### Sicherheit

- **Die Diagnose enthält keine Zugangsdaten aus Aktionen mehr.** Adressen, Passwörter, Tokens, API-Schlüssel und Klickziele, die du in Dienstaufrufen deiner Aktionen eingetragen hast, standen im Klartext im Download der Diagnose (geschwärzt waren nur Code, Hash und Salz).
- **Zurücksetzen einer Anlage prüft direkt vor der Änderung noch einmal.** Eine Anlage, die während des Wartens (Backup, Einstellungen) scharf wurde, verlor ohne Meldung Sensoren, Codes und Modus. Das Zurücksetzen wartet jetzt auch auf ein laufendes Bearbeiten eines Codes, das sonst gelöschte Codes zurückbrachte.
- **Ein Backup mit übergrossem Planabbild hält Home Assistant nicht mehr an.** Das Prüfen eines solchen (manipulierten) Abbilds blockierte Home Assistant Sekunden bis Minuten; Abbilder, die grösser sind als jede Aufzeichnung, fallen ungeprüft weg, der Alarm bleibt. Echte Backups sind nie betroffen.
- **Die Ton-Schleife ohne Anmeldung antwortet bei ungültigen Längen** wie "²" mit "nicht gefunden" statt mit einem Fehler samt Traceback im Log.

### Behoben

- **Der Batterie-Wächter wird auch bei laufenden Meldungen gespeichert.** Bei offenem Panel verschob jede neue Meldung das Schreiben, nach einem Absturz fehlten die glaubwürdigen Batteriestände.
- **Entfernen eines Codes scheitert nicht mehr**, wenn die gespeicherte Liste einen beschädigten Eintrag enthält.
- **Panel: keine Dauerschleife mehr im Ruhezustand.** Das Panel mass seine festen Leisten mit jedem Bild (60-mal je Sekunde); die 3D-Ansicht zeichnete bei einem Rauchalarm nach einem Wechsel des Reiters in eine verborgene Fläche weiter; die Plan-Karte fürs Dashboard fragte nach dem Entfernen weiter beim Server nach.

### Geändert

- Tests: mehrere Prüfungen, die nie scheitern konnten, prüfen jetzt wirklich (darunter die Regel "eine Scharfschalt-Routine gilt nie in Eingangsverzögerung oder Alarm" beim Speichern), ein zeitabhängiger Test, den die Mutationsprobe übersah, ist stabil, neue Zeilen in der Mutationsprobe.
- Toter Code, 24 ungenutzte Panel-Texte je Sprache und ungenutzte Stilregeln entfernt. Beschreibung der Prüfungen nachgeführt.

## [2.17.2] - 2026-12-14

### Behoben

- **Plan-Editor: "Zuschneiden" tat in 3D nichts Sichtbares** (Meldung des Nutzers). Stand der Plan unter der Fläche auf "3D", schaltete der Knopf "Zuschneiden" im Kapitel "Planbild" das Werkzeug zwar ein, aber der Rahmen liegt auf dem flachen Plan und blieb verborgen. Der Knopf schaltet jetzt auf 2D und zeigt den Rahmen, wie die übrigen Werkzeuge.

## [2.17.1] - 2026-12-14

### Geändert

- **"3D-Modell bearbeiten" rechtsbündig** (Wunsch des Nutzers). Im Kapitel "3D-Modell" des Plan-Editors steht der Knopf jetzt rechts, weiterhin halb so breit.
- **3D-Modell: das Werkzeug "Tür einsetzen" heisst jetzt "Öffnung einsetzen"** (am Handy "Öffnung"; Entscheid des Nutzers). Es setzt jede Art Öffnung ein: Tür, Fenster, Durchgang, Schiebetür oder Garagentor.
- **Fenster "3D-Modell bearbeiten" am Handy: das Stockwerk steht unter dem Titel** (Entscheid des Nutzers). Bisher brach der Titel so um, dass sein Trennpunkt am Ende der ersten Zeile hing; am Computer bleibt er in einer Zeile.
- **3D-Modell, Englisch: die Art "Opening" heisst jetzt "Passage"** (Code-Review). Auf Englisch hiess die Art einer Öffnung ohne Tür gleich wie das neue Werkzeug und wie jede Öffnung; der deutsche Text ("Durchgang") bleibt.

### Behoben

- **3D-Modell: der Hinweis "Keine Türen oder Fenster gefunden" nannte einen Knopf, den es nicht mehr gibt** (Code-Review). Er nennt jetzt das Werkzeug "Öffnung einsetzen"; der Hinweis des Werkzeugs selbst spricht von einer Öffnung (Tür, Fenster, Durchgang).
- **Fenster: ein mehrzeiliger Titel überdeckt den Inhalt nicht mehr** (Code-Review). Der Kopf eines Fensters war immer 42 px hoch; ein Titel, der umbrach (ein langer Name auf einem schmalen Handy), ragte über den Rand und den Inhalt darunter. Der Kopf ist jetzt so hoch wie sein Text.

## [2.17.0] - 2026-12-14

### Hinzugefügt

- **3D-Modell: gezeichnete Wand dicker oder dünner ziehen** (Wunsch des Nutzers). Im Fenster "3D-Modell bearbeiten", Werkzeug "Auswählen", trägt die gewählte gezeichnete Wand in der Mitte jeder Längsseite einen eckigen Griff. Ziehen daran ändert die Dicke; die gegenüberliegende Seite bleibt stehen. Die Dicke bleibt zwischen dem kleinsten und dem grössten erlaubten Wert und klappt nie um. Die Karte der Wand zeigt die Dicke als Zahl, auch während des Ziehens. Ein Rückgängig-Schritt je Ziehen.
- **3D-Modell: jede Art hat einen farbigen Punkt** (Vorschlag des Nutzers). Die Reiter der Art einer Öffnung (Tür, Fenster, Durchgang, Wand, Schiebetür, Garagentor) tragen oben rechts einen Punkt in der Farbe, die die Art auf der Karte hat; "Wand" nimmt die Akzentfarbe. Die Legende unter der Karte bleibt: sie erklärt die Karte, bevor etwas gewählt ist, und nennt auch eigene Höhe, gezeichnete Wände und Ausgeblendetes.
- **3D-Modell: genau ausschneiden, was in einem Rechteck liegt** (Wunsch des Nutzers). Mit "Entfernen" schneidet ein Rechteck jetzt genau die markierte Fläche aus: Wände, die nur hineinragen, werden zugeschnitten und behalten ihren Teil ausserhalb, nichts ausserhalb des Rechtecks verschwindet. Bisher verschwand jedes Wandstück, dessen Mitte darin lag, ganz, und die übrigen blieben ganz. Der ausgeschnittene Bereich trägt auf der Karte einen rot gestrichelten Rahmen; ein Tipp mit "Entfernen" hinein holt ihn zurück.
- **3D-Modell: Löcher im Boden** (Wunsch des Nutzers, etwa für eine Treppe). Der Schalter "Auch den Boden ausschneiden" im Werkzeug "Entfernen" (Standard aus) lässt beim nächsten Rechteck auch eine dunkle Öffnung im Boden, damit man sieht, dass es dort offen ist.
- **3D-Modell: Werkzeug "Tür einsetzen"** (Meldung des Nutzers: der Knopf war kaum zu finden). Eine Tür oder ein Fenster von Hand einsetzen ist jetzt ein eigenes Werkzeug in der Leiste (am Handy unten, "Tür").
- **Protokoll: Filterpille "Störungen"** (Meldung des Nutzers). Unter "Alle Ereignisse" zeigt eine Pille die Störungen bei scharfer Anlage: ein Sensor, der nicht erreichbar wird oder offen bleibt. Bisher standen sie nur unter "Alle".
- **Protokoll: "Wieder erreichbar" mit der Dauer des Ausfalls** (Wunsch des Nutzers). Meldet sich ein Sensor wieder, dessen Ausfall bei scharfer Anlage gemeldet wurde, steht im Protokoll "Wieder erreichbar: <Sensor> (Ausfall 4 min 58 s)", auch wenn die Anlage inzwischen deaktiviert ist; die Pille "Störungen" zeigt es ebenfalls. Nur ein Eintrag im Protokoll: keine Meldung, kein Alarm. Ein Ausfall, der in der Ausgangsverzögerung begann, zählt ab seinem Beginn. Speichern im Panel vergisst den Ausfall nicht, ein Neustart von Home Assistant mitten im Ausfall schon (dann fehlt der Eintrag).
- **3D-Modell als Beta gekennzeichnet** (Wunsch des Nutzers). Der Schalter "3D-Modell erstellen" trägt eine kleine violette Pille "Beta": die Funktion ist noch in Entwicklung und kann sich noch ändern. Man sieht sie dort, wo man das Modell einschaltet.

### Geändert

- **"3D-Modell bearbeiten" steht über der Vorschau** (Wunsch des Nutzers). Im Kapitel "3D-Modell" des Editors folgt der Knopf jetzt direkt auf den Massstab, über der Vorschau.
- **Handbuch: neuer Kopf und alle Bilder neu** (Wunsch des Nutzers). Das Handbuch beginnt wie die README mit dem Logo, dem Knopf "Im Marketplace öffnen" und einem Knopf zurück zur Übersicht. Alle Bilder sind neu, zwei zeigen das 3D-Modell (Ansicht und Fenster "3D-Modell bearbeiten").
- **3D-Modell: "Tür einsetzen" nur noch in der Werkzeugleiste.** Der zweite Knopf mit demselben Zweck in der leeren Karte "Auswahl" ist weg.

### Behoben

- **3D-Modell: eine Öffnung lässt sich entfernen** (Meldung des Nutzers). Im Fenster "3D-Modell bearbeiten" tat das Werkzeug "Entfernen" an einer Öffnung (zum Beispiel einem fälschlich erkannten Durchgang) nichts. Jetzt entfernt ein Tipp sie ganz: an der Stelle steht weder Wand noch Sturz, die Karte zeigt sie grau gestrichelt, ein zweiter Tipp holt die erkannte Art zurück. Ein Rechteck entfernt auch die Öffnungen darin. Eine von Hand gesetzte Öffnung wird gelöscht. Zur Wand schliessen geht wie bisher mit "Auswählen" und der Art "Wand".
- **Meldungen: Text der Karte zerdrückt** (beim Erneuern der Bilder gefunden). Bei rund 1180 px Breite wurde die Kurzfassung der Karten "Batterie schwach" und "Sensor nicht erreichbar" neben der Pille der Ausnahmen auf einen Buchstaben je Zeile zerdrückt. Die Pille rückt jetzt unter den Text, wenn der Platz fehlt.

## [2.16.0] - 2026-12-14

### Sicherheit

- **Eigene Töne nur noch mit Anmeldung** (Prüfung der Einreichung bei HACS). Bisher konnte die Dateien hochgeladener Töne jeder herunterladen, der Home Assistant erreicht und die Adresse kennt. Das Vorhören im Panel holt sie jetzt mit der Anmeldung von Home Assistant, ein Lautsprecher bekommt eine signierte Adresse, die wenige Minuten nach dem Ende des Stücks abläuft (5 Minuten plus seine Länge), signiert für den Inhaltsbenutzer von Home Assistant, so wie Home Assistant seine eigenen Medien weitergibt. Die mitgelieferten Töne bleiben, wie sie sind. Lässt sich die Adresse eines eigenen Tons nicht signieren, spielt der Standardton des Schritts: ein Alarm bleibt nie stumm.

### Behoben

- **Keine Zugriffe auf das Dateisystem im Event-Loop** (Prüfung der Einreichung bei HACS). Ob PyAV installiert ist und wo das Programm ffmpeg liegt, ermittelt Alarmageddon jetzt einmal beim Start im Hintergrund; die Übersicht (alle 30 Sekunden) und das Hochladen lesen nur das gemerkte Ergebnis.

### Geändert

- **Empfangsprüfung: das Formular hat drei Abschnitte** (Wunsch des Nutzers). "Zeitplan", "Stufen" und "Ausfall", je mit Titel. "Ausfall gilt nach" stand eingerückt unter der Wiederholung einer Stufe, als gehöre es dazu; es hat jetzt einen eigenen Abschnitt mit dem orangen Hinweis. "Bei fehlender Antwort erneut versuchen" gehört zu den Stufen. Die Wiederholung der letzten leisen Stufe (ohne Neubeginn) steht direkt unter dieser Stufe statt unter der ausgeschalteten Push-Aktion.
- **3D-Modell: Türen sind braun** (Wunsch des Nutzers). Auf der Karte des Fensters "3D-Modell bearbeiten" waren Türen grün und bei der Akzentfarbe Grün nicht von den Wänden zu unterscheiden; jetzt sind sie braun wie Holz, Schiebetüren hellbraun. Braun kommt in keiner Akzentfarbe vor.

## [2.15.0] - 2026-12-14

### Hinzugefügt

- **Empfangsprüfung: auch Stufe 2 lässt sich wiederholen** (Wunsch des Nutzers). Im Expertenmodus lässt sich jetzt auch die Meldung mit Bild in festem Abstand erneut senden, wie seit 2.14.0 der stille Befehl. Jede neue ersetzt die vorige Meldung, im Mitteilungszentrum bleibt immer nur eine stehen. Eine Stufe wiederholt sich bis zum Beginn der nächsten; die letzte bis zum Neubeginn (mit "Bei fehlender Antwort erneut versuchen") oder sonst bis zum Ausfall. Stufe 1 lässt sich jetzt auch wiederholen, wenn sie die einzige Stufe ist. Die Push-Aktion mit Ton wird nie wiederholt.

### Geändert

- **Empfangsprüfung: klarere Texte und Zeitleiste** (Wunsch des Nutzers). Jede rote Meldung nennt die betroffene Stufe und die Zeiten (zum Beispiel "Stufe 2 würde erst beginnen, wenn die Prüfung schon 1 Tag läuft, die Prüfung endet aber mit der Frist (3 h)"). Unter einem roten Feld steht jetzt, was erlaubt ist. Der orange Hinweis unter "Ausfall gilt nach" sagt in einem Satz, was eine längere Frist bewirkt, und verweist auf die Zeitleiste. Die Zeitleiste "So läuft es ab" nennt bei jedem Schritt, was wann hinausgeht (unsichtbar, sichtbar, mit Ton), wie oft und bis wann eine Stufe erneut gesendet wird, ab wann nichts mehr hinausgeht und was ohne Antwort geschieht.
- Der Schalter "Stufe 1 bis dahin wiederholen" heisst jetzt "Stufe 1 bis zur nächsten Stufe wiederholen" (oder "bis zum Neubeginn", "bis zum Ausfall").

## [2.14.1] - 2026-12-14

Nicht veröffentlicht; enthalten in 2.15.0.

### Geändert

- **Empfangsprüfung: der orange Hinweis unter "Ausfall gilt nach" erklärt jetzt, was geschieht** (Frage des Nutzers). Bisher sagte er nur, dass Prüfungen dazwischen ausfallen, solange eine Prüfung läuft. Jetzt sagt er: antwortet ein Handy nicht, läuft seine Prüfung bis zum Ausfall weiter, und bis dahin beginnt keine neue; antwortet es, beginnt die nächste Prüfung wie geplant. Mit "Stufe 1 bis dahin wiederholen" sagt er auch, dass Stufe 1 bis zur nächsten Stufe weiter fragt und erst danach keine neue Prüfung beginnt.

## [2.14.0] - 2026-12-13

### Hinzugefügt

- **Empfangsprüfung: bis zur nächsten Stufe still erneut fragen** (Wunsch des Nutzers). Auf manchen Handys (zum Beispiel iPhone) kommt eine stille Anfrage, die nicht sofort ankommt, meist gar nicht mehr an; bei einer langen Wartezeit nach Stufe 1 brachte eine einzige Anfrage darum wenig. Im Expertenmodus sendet der neue Schalter "Stufe 1 bis dahin wiederholen" unter "Keine Antwort? Nächste Stufe nach" die stille Anfrage in festem Abstand (1 Stunde bis 365 Tage) erneut, bis die nächste Stufe beginnt, zum Beispiel 14 Tage lang täglich und erst danach die Meldung mit Bild. Jede Anfrage geht eine feste Anzahl Abstände nach der ersten hinaus, eine Antwort beendet das Wiederholen sofort, und die Zeitleiste zeigt, wie oft erneut gefragt wird. Der Abstand muss kürzer sein als die Wartezeit nach Stufe 1, sonst erscheint eine rote Meldung und "Speichern" bleibt gesperrt. Standard aus; bestehende Einstellungen bleiben, wie sie sind.

### Geändert

- **Das Plus zum Hinzufügen einer Anlage erscheint nur noch unter Konfiguration** (Wunsch des Nutzers). In Übersicht und Protokoll nahm es im Kopf nur Platz.

## [2.13.3] - 2026-12-13

### Behoben

- **Zahlen bleiben beim Zeilenumbruch bei ihrer Einheit** (Meldung des Nutzers). In den Kurzfassungen unter einem Titel (Karten der Aktionen und Meldungen, Listen in Fenstern) konnte eine Zahl am Zeilenende stehen und ihre Einheit auf der nächsten Zeile ("4" und "s"). Jetzt bleibt eine Zahl immer mit dem kurzen Wort danach zusammen ("4 s", "40 %", "3 Prüfungen"), und der Trennpunkt "·" bleibt mit dem Wort davor am Zeilenende, nie am Anfang. Der Text selbst bleibt gleich; sehr lange Wörter brechen weiter um, damit nichts aus einer schmalen Spalte ragt.

## [2.13.2] - 2026-12-12

### Geändert

- **Symbole für Importieren und Exportieren sind klein besser zu erkennen** (Wunsch des Nutzers). Der Pfeil reicht jetzt tief ins Viereck: beim Importieren steht seine Spitze knapp über dem Boden, beim Exportieren beginnt er dort.

## [2.13.1] - 2026-12-12

### Behoben

- **Wischen zwischen Stockwerken geht jetzt auch in 3D** (Meldung des Nutzers). Mit geschlossenem Schloss liess sich ein Stockwerk in 3D nur über die Leiste der Stockwerke wechseln, ein Wischen tat nichts. Jetzt wechselt ein Wischen mit dem Finger das Stockwerk wie in 2D: das Stockwerk in 3D gleitet als Standbild mit und das Nachbarstockwerk schiebt sich herein (ein noch nie in 3D gesehenes gleitet flach herein), danach steht das neue Stockwerk wieder in seiner eigenen Ansicht. Mit offenem Schloss dreht ein Finger weiter das Modell.

## [2.13.0] - 2026-12-12

### Hinzugefügt

- **Planbild zuschneiden** (Wunsch des Nutzers). Im Plan-Editor, Reiter "Planbild", zeigt "Zuschneiden" neben "Zurücksetzen" einen Rahmen mit acht Griffen: an einem Griff ziehen ändert die Grösse, im Rahmen ziehen verschiebt ihn, ausserhalb zieht man einen neuen auf; jede Geste ein Rückgängig-Schritt. Übersicht und Dashboard-Karte zeigen danach nur diesen Teil, vergrössert auf den ganzen Rahmen; ein Garten oder ein leerer Rand nimmt keinen Platz mehr weg. Der Editor zeigt immer den ganzen Plan, ausserhalb des Rahmens abgedunkelt. Sensoren ausserhalb bleiben platziert und werden im Kapitel genannt, erscheinen aber nicht auf dem Plan; die Wiedergabe eines Alarms zeigt immer den ganzen Plan. Der Zuschnitt ist führend für das 3D-Modell: es übernimmt ihn, und in "3D-Modell bearbeiten" lässt sich nur innerhalb davon enger zuschneiden (ein bestehender Zuschnitt des Modells wird darauf begrenzt). Ein neuer Zuschnitt setzt die Standardansicht des Stockwerks und die auf Geräten gemerkten Ansichten zurück. Gespeichert im Plan und im Backup.
- **Plan-Editor: "2D | 3D" unter dem Plan** (Wunsch des Nutzers). Mit 3D-Modell lässt sich der Plan im Editor auf 3D stellen; drehen und zoomen, dann legt "Ansicht als Standard festlegen" darunter diesen Blickwinkel als Standard des Stockwerks fest, für jedes Gerät ohne eigene gemerkte Ansicht, an derselben Stelle wie die Ansicht in 2D. Das ersetzt den in 2.12.1 entfernten Knopf "Blickwinkel übernehmen" und hebt auch ein altes "startet in 2D" auf.

## [2.12.1] - 2026-12-12

Nicht veröffentlicht; enthalten in 2.13.0.

### Geändert

- **Plan-Editor, Kapitel "3D-Modell": der Knopf "Blickwinkel übernehmen" ist weg** (Wunsch des Nutzers). Die Vorschau dreht und zoomt weiter; den Blickwinkel der Ansicht merkt man in der Übersicht mit "Ansicht speichern", ein früher übernommener gilt weiter. "3D-Modell bearbeiten" ist halb so breit und linksbündig wie die übrigen Einstellungen (am Handy mit dem kurzen Text "Bearbeiten").
- **"3D-Modell bearbeiten" am Handy: die kleine 3D-Vorschau neben der Zoomleiste ist weg** (Wunsch des Nutzers); das Modell zeigt der Reiter "3D" oben. Die Karte bekommt dafür etwas mehr Platz.

### Behoben

- **Ein Fenster zeigte einen beim letzten Mal getippten Wert statt des Werts im Entwurf** (Meldung des Nutzers). Beispiel: Deaktivierungston im Modus "Abwesend" auf 6 s gestellt, dann dieselbe Aktion in "Anwesend" (4 s) geöffnet: die Karte zeigte 4 s, das Feld im Fenster 6 s. Ebenso stand nach "Abbrechen" beim nächsten Öffnen wieder der verworfene Wert im Feld. Das Panel zeichnet ein Fenster nur neu, wenn sich sein Inhalt ändert; ein getippter Wert ändert das Feld, nicht den gemerkten Inhalt, darum behielt ein Fenster mit demselben Inhalt das alte Feld. Jedes Fenster vergisst seinen gemerkten Inhalt jetzt beim Schliessen und wird beim Öffnen immer frisch gezeichnet. Betroffen waren alle Fenster, die das nicht schon selbst taten, vor allem der Editor der Aktionen.

## [2.12.0] - 2026-12-12

### Geändert

- **"3D-Modell bearbeiten": gezeichnete Wände lassen sich direkt verlängern und verschieben** (Meldung des Nutzers: "Wand zeichnen ist unbrauchbar"). Im Werkzeug "Auswählen" zieht man ein Ende jeder gezeichneten Wand, um sie zu verlängern oder zu drehen, und ihre Mitte, um die ganze Wand zu verschieben, ohne sie vorher zu wählen; ein Tipp wählt weiterhin nur. Ein Rückgängig-Schritt je Zug. Die Enden sind als Griffe grösser gezeichnet.
- **"3D-Modell bearbeiten": eine Wand ist beim Zeichnen eckig.** Die Vorschau ist ein Rechteck in der Dicke der Wand mit geraden Enden genau an den beiden Punkten; bisher war sie ein gestrichelter Strich mit runden Enden, was Ecken schwer treffbar machte.
- **"3D-Modell bearbeiten" ist am Computer so breit wie "Plan bearbeiten" dahinter** und folgt der Fenstergrösse.

- **3D-Modell: die Erkennung rechnet im Hintergrund.** Wände und Öffnungen aus einem grossen Planbild zu rechnen dauerte spürbar, und das Panel stand solange still. Sie läuft jetzt in einem Hintergrund-Worker des Browsers; das Panel bleibt bedienbar. Kann der Browser den Worker nicht starten oder antwortet er nicht innert 20 Sekunden, rechnet das Panel wie bisher selbst, mit demselben Ergebnis. An den Server geht dafür weiterhin nichts.

## [2.11.0] - 2026-12-12

Nicht veröffentlicht; enthalten in 2.12.0.

### Hinzugefügt

- **"3D-Modell bearbeiten": Hinweise zur Erkennung.** Das Kapitel "Erkennung" sagt, wenn das Ergebnis Hilfe braucht, und was zu tun ist: keine Tür gefunden (der Massstab ist nur geschätzt: "Messen"), kaum Wände ("Auch dünne Linien" oder zeichnen), sehr viele kleine Stücke wie Möbel oder Schraffur ("Zuschneiden" oder "Entfernen"), keine Türen oder Fenster ("Tür oder Fenster einsetzen").
- **"3D-Modell bearbeiten" am Handy: eine kleine 3D-Vorschau neben der Zoomleiste** unter der Karte; so sieht man die Wirkung einer Korrektur ohne Umschalten, ein Tipp öffnet den Reiter "3D". Die Karte ist dafür etwas weniger hoch; auf der Karte liegt nichts.
- **"3D-Modell bearbeiten": die Vorschau dreht sich zur Auswahl.** Läge eine gewählte Wand, Öffnung oder gezeichnete Wand vorn, dreht sich die Vorschau so, dass sie hinten liegt, wo die Wände davor blass gezeichnet sind; eine Geste in der Vorschau hält die Drehung an.

### Geändert

- **"3D-Modell bearbeiten" am Computer: der Hinweis steht bei jedem Werkzeug unten rechts auf der Karte**, neben der Zoomleiste; bisher lag er oben über den Wänden.

### Behoben

- "3D-Modell bearbeiten": eine gewählte Wand mit einer von Hand eingesetzten Öffnung ist in der Vorschau ganz hervorgehoben (jeder Quader des Modells nennt jetzt die Wand, aus der er stammt).

## [2.10.0] - 2026-12-12

Nicht veröffentlicht; enthalten in 2.12.0.

### Hinzugefügt

- **3D-Ansicht: verschieben.** Bei offenem Schloss verschieben zwei gemeinsam bewegte Finger (oder die rechte oder mittlere Maustaste, oder Umschalt und Ziehen) die Ansicht; so erreicht man hineingezoomt jede Ecke des Stockwerks. Der Blickpunkt bleibt immer im Modell, es lässt sich nie aus dem Bild schieben. "Einpassen" holt ihn zurück in die Mitte; das Schliessen des Schlosses stellt wie bisher die gemerkte Ansicht her, "Ansicht auf diesem Gerät speichern" und "Blickwinkel übernehmen" merken die verschobene Ansicht.
- **"Auf dem Plan zeigen" in "Jetzt aktiv".** Jeder auf dem Plan platzierte Sensor hat in seiner Zeile einen runden Knopf: er wechselt zum Stockwerk des Sensors und öffnet sein Mini-Fenster; in 3D gleitet die Kamera zum Sensor und zoomt hinein. Dieser Blick ist nur vorübergehend und wird nie gespeichert: jede Geste, das Schloss, ein anderes Stockwerk oder das Schliessen des Mini-Fensters beendet ihn.
- **3D-Ansicht: weiche Schatten am Fuss der Wände**, in den Boden gemalt, damit sich die Wände deutlicher vom Boden abheben (auch in den Vorschauen des Editors).

### Geändert

- **Export und Import tragen das bekannte Symbol** (Wunsch des Nutzers): ein Viereck mit einem Pfeil, der hinausgeht (Exportieren, Backup herunterladen, CSV exportieren) oder hineingeht (Importieren, Ton hochladen, Planbild wählen), überall.

## [2.9.0] - 2026-12-12

Nicht veröffentlicht; enthalten in 2.12.0.

### Hinzugefügt

- **3D-Modell: Massstab selbst festlegen.** Bisher war der Massstab nur geschätzt (aus der Breite einer erkannten Tür, sonst galt der Plan als 12 m breit), und Wandhöhe, Sturz, Brüstung und die automatische Verknüpfung von Sensor und Öffnung hingen davon ab. Im Fenster "3D-Modell bearbeiten", Kapitel "Erkennung", zieht man mit "Messen" eine Linie an etwas entlang, dessen Länge man kennt, und gibt sie in Metern ein; "Wieder schätzen" nimmt ihn weg. Hinweis: mit einem anderen Massstab ändert sich auch, welche Sensoren innerhalb von 0,8 m einer Öffnung liegen; eine automatische Verknüpfung (und ihre Animation) kann dadurch entstehen oder wegfallen.
- **3D-Modell: Türen und Fenster von Hand einsetzen.** Mit "Tür oder Fenster einsetzen" (Werkzeug "Auswählen", nichts gewählt) zieht man entlang einer Wand; die Öffnung wird in die Wand geschnitten, mit Sturz, Brüstung und Glas wie eine erkannte, und ein Sensor in der Nähe verknüpft sich mit ihr. Sie lässt sich zu Fenster, Durchgang, Schiebetür oder Garagentor ändern und wieder löschen. In einer schräg gezeichneten Wand geht es nicht.
- **3D-Modell: Schiebetür und Garagentor** als Arten einer Öffnung (auch für erkannte): mit einem verknüpften Sensor gleitet die Schiebetür zur Seite und das Garagentor fährt nach oben.
- **3D-Modell: Anschlag und Seite wechseln.** Eine Tür, Schiebetür oder ein Garagentor kann den Anschlag am anderen Ende haben und zur anderen Seite aufgehen; ein Fenster kann zur anderen Seite kippen.
- **3D-Modell: Enden einer gezeichneten Wand verschieben.** Ist eine gezeichnete Wand gewählt, zieht man eines ihrer Enden auf der Karte (es rastet ein wie beim Zeichnen); ein Rückgängig-Schritt je Zug.

## [2.8.1] - 2026-12-11

Nicht veröffentlicht; enthalten in 2.12.0.

### Behoben

- **Regeln der Überwachung:** die Einheit-Felder von "Muss gelten seit" und "Alle" (Wiederholen) sind jetzt gleich breit (sie richteten sich nach ihren Optionen).

## [2.8.0] - 2026-12-11

### Geändert

- **Regeln der Überwachung stehen alphabetisch sortiert** (Wunsch des Nutzers: bisher standen sie in der Reihenfolge des Erstellens, das ergab wenig Sinn). Die Liste unter Konfiguration › Aktionen › Überwachung zeigt die Regeln nach Namen (Zahlen zählen nach Wert, Gross- und Kleinschreibung spielt keine Rolle); eine neue oder kopierte Regel rückt sofort an ihren Platz. Sortiert ist nur die Anzeige: die gespeicherte Reihenfolge und alle anderen Funktionen bleiben, nichts gilt als Änderung.

### Behoben

- **Fenster "Ansicht" am Handy:** nach der Wahl "Übersicht" als Standardansicht rollt das Fenster verlässlich, bis die neue Wahl ganz zu sehen ist (mit dem grösseren Abstand unter den Knöpfen blieb es manchmal ein paar Pixel zu früh stehen).

## [2.7.0] - 2026-12-11

Nicht veröffentlicht; enthalten in 2.8.0.

### Geändert

- **Regeln der Überwachung: "Wiederholen" ist ein Schalter mit Einheit** (Wunsch des Nutzers). Die Erinnerung einer Regel ist jetzt ein Schalter "Wiederholen"; erst wenn er an ist, erscheint der Abstand, mit wählbarer Einheit: Minuten, Stunden oder Tage (1 Minute bis 7 Tage; bisher ganze Stunden bis 72). Früher gespeicherte Regeln behalten ihren Abstand (er wird als Stunden gelesen, in der passenden Einheit gezeigt und beim nächsten Speichern in Minuten abgelegt). Der Abstand steht in Minuten (`remind_min`); die Erinnerung wiederholt weiterhin nur die Push-Schritte.
- **Knöpfe am unteren Rand halten Abstand zum Bildschirmrand** (Meldung des Nutzers, iPhone: der Knopf "Fertig" im Sensorblatt sass direkt am Rand und wurde von der Rundung des Bildschirms abgeschnitten). Am Handy halten alle Leisten mit Knöpfen am unteren Rand (Fenster, Sensorblatt, Fusszeile der Seiten, Plan-Editor, Assistent, Wiedergabe) mindestens 18 px unter den Knöpfen frei; meldet das Gerät einen grösseren Sicherheitsabstand, gilt dieser.

### Behoben

- **Werkzeug "Zuschneiden": man sieht sofort, was zu tun ist** (Meldung des Nutzers: am Handy liess sich nichts auswählen oder verkleinern). Mit "Zuschneiden" zeigt die Karte den ganzen Plan mit dem Rahmen und allen acht Griffen ganz im Bild (bisher blieb die Karte auf die erkannten Wände eingepasst, der Rahmen und seine Griffe lagen ausserhalb des sichtbaren Bereichs). Die Griffe sind grösser (am Handy noch grösser). Die Anleitung steht am Handy direkt unter der Karte als hervorgehobenes Feld mit "Zuschnitt zurücksetzen" (sie lag bisher unterhalb des sichtbaren Bereichs), am Computer unten auf der Karte, damit sie die oberen Griffe nicht mehr verdeckt. Der Wechsel zum oder vom Werkzeug passt die Karte neu an. Ein zweiter Finger bricht das Ziehen des Rahmens ab.

## [2.6.0] - 2026-12-11

### Hinzugefügt

- 3D-Modell: Zuschneiden (Wunsch des Nutzers: den Rand oder einen Garten abschneiden, statt einen zweiten Plan hochzuladen). Neues Werkzeug "Zuschneiden" im Fenster "3D-Modell bearbeiten": ein Rahmen auf der Karte mit acht Griffen; an einem Griff ziehen ändert die Grösse, im Rahmen ziehen verschiebt ihn, ausserhalb zieht man einen neuen auf. Was ausserhalb liegt, wird nicht erkannt (keine Hecke, keine Beschriftung am Rand, keine falsche Tür), der Boden wird nur innen gezeichnet, und die Kamera nimmt den Ausschnitt ins Bild: das Haus füllt es, statt klein in der Mitte zu stehen. Sensoren ausserhalb haben in 3D keinen Platz (in 2D bleiben sie wie bisher). Ein Eintrag je Stockwerk (ein Rechteck auf dem Planbild, auf jeder Seite mindestens 60 Einheiten), "Zuschnitt zurücksetzen" nimmt ihn weg, jede Geste ist ein Schritt für "Rückgängig". Auch die Vorschauen im Editor zeigen den Ausschnitt. Der Server prüft das Rechteck (ganze Zahlen im Plan); es gehört ins Backup. In 2D ändert sich nichts.

### Geändert

- Das Drehen der 3D-Ansicht mit Finger oder Maus fühlt sich besser an (Wunsch des Nutzers: "macht keinen grossen Spass"), in der Übersicht, in der Vorschau des Editors und in der Vorschau des Fensters: die Empfindlichkeit folgt der Grösse der Fläche (ein Wisch über die Fläche dreht am Handy und an einem grossen Bildschirm ähnlich weit), die Drehung läuft nach dem Loslassen mit Schwung aus und wird langsamer (ein Tipp oder ein neuer Finger hält sie an; ruht der Finger vor dem Loslassen, gibt es keinen Schwung), eine fast waagrechte Bewegung dreht nur und eine fast senkrechte kippt nur (kein unbeabsichtigtes Abdriften auf der anderen Achse), zwei Finger zoomen (Spreizen) und drehen (Verdrehen, im Uhrzeigersinn dreht das Modell im Uhrzeigersinn), und gezeichnet wird höchstens einmal je Bild. Ein Zoom-Knopf während eines Schwungs gilt, der Schwung hört auf.

## [2.5.1] - 2026-12-11

### Geändert

- Plan-Editor, Kapitel "3D-Modell": die Vorschau ist kleiner (feste Höhe von höchstens 240 px statt der Form des ganzen Plans, die sie bei einem Plan im Hochformat sehr hoch machte), und der Schalter "2D | 3D" darunter ist weg: er wählte nur, wie ein Stockwerk startet, und änderte im Editor nichts Sichtbares. Ein Stockwerk mit Modell startet immer in 3D; "Blickwinkel übernehmen" legt weiter den Standard-Blickwinkel fest (und setzt auch ein älteres "Startet in 2D" zurück). Bei offenem Schloss wechselt die Übersicht weiter zwischen 2D und 3D.

## [2.5.0] - 2026-12-10

### Geändert

- Fenster "3D-Modell bearbeiten": mehrere Wandstücke auf einmal markieren oder entfernen wird jetzt als ein Bereich gespeichert (ein Rechteck auf dem Planbild) statt als ein Korrekturpunkt je Stück. Das gilt für ein Rechteck in "Entfernen" und für "Entfernen" und "Höhe" eines markierten Bereichs: ein Eintrag blendet jedes Stück aus, dessen Mitte darin liegt, oder gibt ihm eine eigene Höhe. Bereiche stehen als gestrichelter Rahmen auf der Karte (grau: ausgeblendet, Akzentfarbe: eigene Höhe). Ein Tipp auf ein ausgeblendetes Stück in einem Bereich holt den ganzen Bereich zurück; "Wieder zeigen" und "Raumhöhe" einer Markierung nehmen die Bereiche weg, die sie berührt. Ein einzelnes Stück oder ein ganzer Wandzug wird weiter als Punkt gespeichert. Eine Höhe, die ein einzelnes Stück per Tipp bekommen hat, gilt weiter vor dem Bereich. Der Server prüft jeden Bereich (ganze Zahlen im Plan, immer mit Fläche, Höhe 0,30 bis 4,00 m); er gehört wie die übrigen Korrekturen ins Backup.

### Behoben

- Fenster "3D-Modell bearbeiten": eine schraffierte Fläche wie eine Treppe liess sich nicht entfernen (Meldung des Nutzers mit Bildschirmfoto: "Höchstens 200 Korrekturen einer Art je Stockwerk"). Die Erkennung macht aus jedem Schraffurstrich ein kleines Wandstück, und Entfernen speicherte einen Punkt je Stück, mehr als der Server je Liste annimmt (200, eine Grenze gegen übergrosse Pläne). Mit Bereichen ist es ein Eintrag.

## [2.4.0] - 2026-12-10

### Hinzugefügt

- Fenster "3D-Modell bearbeiten": einen Bereich markieren, in jedem Werkzeug (Wunsch des Nutzers). Mit "Auswählen" zieht Ziehen ein Rechteck auf; mit "Wand zeichnen" und "Entfernen" gedrückt halten und dann ziehen (ein Ring zeigt, dass das Markieren begonnen hat; gewöhnliches Ziehen zeichnet oder entfernt wie bisher). Gewählt ist alles darin: Wandstücke und Öffnungen mit ihrer Mitte darin, gezeichnete Wände mit beiden Enden darin. Ein ganzer Wandzug im Rechteck bleibt ein einziger Punkt. Die Auswahl nennt ihre Teile ("9 Wandstücke · 3 Öffnungen") und ändert alle zugleich: Höhe (Raumhöhe oder eigene, 0,30 bis 4,00 m), entfernen oder wieder zeigen, Art der Öffnungen (Tür, Fenster, Durchgang, Wand oder "Wie erkannt") und die Dicke gezeichneter Wände. Jede Änderung ist ein Schritt für "Rückgängig". Liegt im Rechteck nur ein Stück, ein Zug, eine gezeichnete Wand oder eine Öffnung, ist sie gewählt wie mit einem Tipp.

### Geändert

- Fenster "3D-Modell bearbeiten": mit "Auswählen" markiert Ziehen mit einem Finger oder der linken Maustaste jetzt einen Bereich, statt die Karte zu verschieben. Die Karte verschieben zwei Finger, die rechte oder die mittlere Maustaste, in jedem Werkzeug; Mausrad und Zoomleiste zoomen wie bisher. Die Hinweise über der Karte sind kürzer.

### Behoben

- 3D-Ansicht des Plans am Computer: das Modell nutzte nur den Rahmen in der Form des Plans, nicht die ganze gestrichelte Fläche (Bildschirmfoto des Nutzers mit einem Plan im Hochformat: schmales Modell in der Mitte, links und rechts leer). In 3D reicht die Fläche jetzt bis an den Rand der Karte, wie der Plan in 2D seit 1.182.0, und das Modell wird in diese breitere Fläche eingepasst; von oben gesehen passt es weiter genau in den Rahmen des Plans, der Wechsel zwischen 2D und 3D springt nicht. Am Handy ändert sich nichts.

## [2.3.1] - 2026-12-10

Nicht veröffentlicht; enthalten in 2.4.0.

### Behoben

- Fenster "3D-Modell bearbeiten" am Handy: die Karte war sehr klein (Meldung des Nutzers mit einem Plan im Hochformat): sie behielt die Form des ganzen Planbilds und war auf 56 % der Bildschirmhöhe begrenzt. Die Karte öffnet jetzt auf dem Modell selbst (Wände, Öffnungen, gezeichnete Wände und Sensoren, ohne den leeren Rand des Bildes), am Handy ist sie so breit wie das Fenster und so hoch, wie das Modell braucht, bis zur Werkzeugleiste unten; der Untertitel fällt dort weg. Der Knopf "Modell einpassen" (vorher "Ganzen Plan zeigen") kehrt auch am Computer zu diesem Ausschnitt zurück.

## [2.3.0] - 2026-12-10

### Hinzugefügt

- Fenster "3D-Modell bearbeiten" (Mockup "plan-3d-v2", Variante A): das Kapitel "3D-Modell" unter "Planbild" öffnet ein grosses Fenster für alle Korrekturen. Am Computer stehen links die Werkzeuge, in der Mitte die Karte der erkannten Wände und rechts die Vorschau in 3D mit der Auswahl; am Handy füllt es den Bildschirm mit "Karte | 3D" und den Werkzeugen unten. "Übernehmen" legt die Änderungen als einen Schritt in den Entwurf des Plans; gespeichert wird wie bisher mit dem Plan.
- Wandzüge: Wände, die sich berühren, bilden einen Zug bis zur nächsten Kreuzung. Ein Tipp wählt den ganzen Zug, ein zweiter Tipp nur das Stück. Eine gebogene Linie wie eine Hecke, die das Modell aus vielen kleinen Stücken baut, wird mit einem Tipp ausgeblendet oder geändert.
- Höhe einzelner Wände: ein Wandstück, ein ganzer Zug oder eine gezeichnete Wand bekommt eine eigene Höhe von 0,30 bis 4,00 m (zum Beispiel eine Treppenbrüstung oder eine Hecke), auf der Karte schraffiert.
- Wände zeichnen: Anfang und Ende antippen (oder ziehen); die Enden rasten an Wänden ein, fast gerade Wände werden gerade (Umschalt: immer). Dicke einer Innen- oder Aussenwand, eigene Höhe, löschen.
- Entfernen: eine Wand antippen oder ein Rechteck aufziehen; alles darin wird ausgeblendet (ein ganzer Zug mit einem Punkt). Ein Tipp auf eine ausgeblendete Wand holt sie zurück.
- Erkennung "Auch dünne Linien": dünne Linien, die an eine Wand stossen, werden Innenwände (neben dicken Wänden fielen sie bisher weg).
- Bewegte Sensoren in 3D: ein Türkontakt dreht seinen Türflügel um 75° auf, ein Fensterkontakt kippt sein Fenster nach innen, Bewegung zeigt einen Kegel, Rauch einen pulsierenden roten Ring mit Rauch unter der Decke, Wasser eine Lache, die sich ausbreitet. Gezeichnet wird nur, solange sich etwas bewegt.
- Verknüpfung Sensor ↔ Öffnung: Tür-, Fenster- und Schloss-Sensoren gehören automatisch zur nächsten passenden Öffnung (bis 0,8 m); im Fenster lässt sich ein Sensor von Hand mit einer anderen Öffnung verknüpfen, mit keiner, oder wieder automatisch.
- Am Handy ist der Rahmen in 3D nur so hoch wie das Modell (bei einem Plan im Hochformat blieb unter dem Modell ein grosser leerer Streifen).

### Geändert

- Das Kapitel "3D-Modell" im Plan-Editor zeigt jetzt Schalter, Wandhöhe, Vorschau und den Knopf "3D-Modell bearbeiten"; die Karte "Erkannte Wände" ist ins neue Fenster gewandert.
- Korrekturen stehen wie bisher als Punkte auf dem Planbild und überstehen so eine neue Erkennung; der Server prüft jeden neuen Wert (Höhen, Wände, Verknüpfungen, "Auch dünne Linien"), alles gehört zum Backup.

## [2.2.1] - 2026-12-10

Nicht veröffentlicht; enthalten in 2.3.0.

### Behoben

- Plan-Editor, Kapitel "3D-Modell": jede Korrektur auf der Karte "Erkannte Wände" rollte die Seitenleiste wieder ganz nach oben (Meldung des Nutzers). Die Seitenleiste behält jetzt ihre Stelle, wenn das Fenster neu zeichnet, und die Karte ändert beim Arbeiten ihre Höhe nicht mehr: die Leiste "Art der Öffnung" bleibt immer stehen (ausgegraut, bis du eine Öffnung antippst), und die Kennzahlen nennen immer, wie viele Stücke ausgeblendet sind.

## [2.2.0] - 2026-12-10

### Hinzugefügt

- 3D-Modell eines Stockwerks (Wunsch des Nutzers, Mockup "plan-3d-v1"): im Plan-Editor, Reiter "Planbild", zieht das neue Kapitel "3D-Modell" die Wände des Planbilds hoch. Türen und Fenster werden Öffnungen (ein Fenster mit Brüstung, Sturz und Glas, eine Tür mit Sturz), Boden, Möbel und Schrift bleiben flach auf dem Boden mit dem Planbild, und die Zonen färben den Boden wie in 2D. Der Massstab wird aus der Breite der Türen geschätzt (je 0,9 m); ohne Tür gilt der Plan als 12 m breit. Wandhöhe 2,00 bis 4,00 m (Standard 2,50 m). Gerechnet wird ganz in deinem Browser; Home Assistant speichert nur die Einstellung und deine Korrekturen.
- Korrekturen im Editor: die Karte "Erkannte Wände" zeigt, was erkannt wurde. Ein Tipp auf ein Wandstück blendet es aus (oder wieder ein), ein Tipp auf eine Öffnung lässt ihre Art wählen (Tür, Fenster, Durchgang, Wand). Korrekturen stehen als Punkte auf dem Planbild und überstehen eine neue Erkennung; "Korrekturen zurücksetzen" entfernt sie.
- Ein Stockwerk mit 3D-Modell startet in 3D. Bei offenem Schloss wechselt die Leiste "2D | 3D" die Darstellung, Ziehen dreht und kippt das Modell, zwei Finger oder das Mausrad zoomen, ein Doppeltipp kehrt zum Standard zurück. "Ansicht speichern" merkt 2D oder 3D, Blickwinkel und Zoom auf diesem Gerät; das Schloss ohne Speichern zu schliessen kehrt zur gemerkten Ansicht zurück. Im Editor macht "Blickwinkel übernehmen" den Blickwinkel der Vorschau zum Standard des Stockwerks für jedes Gerät. Bei offenem Schloss wählt "Wände", wie Wände gezeichnet werden: "Vorne durchsichtig" (Standard; die Wände zum Betrachter sind durchsichtig), "Ganz" oder "Niedrig"; die Wahl gilt auf diesem Gerät. Sensoren stehen als Marken an ihrem Platz im Raum; ein Tipp öffnet das Mini-Fenster wie in 2D.
- Nur Anzeige: das Modell hat nie Einfluss auf den Alarm, und die Karte fürs Dashboard bleibt vorerst in 2D. Nicht geprüft: Fotos, Scans und Handskizzen; ein Browser ohne WebGL zeigt das Stockwerk in 2D.

## [2.1.3] - 2026-12-10

### Behoben

- Angedockt bleiben die Hauptreiter in der Leiste mit dem Menüknopf, bis man selbst nach oben scrollt (Bildschirmaufnahme des Nutzers): ein kürzerer Unterreiter (zum Beispiel "Überwachung" oder "Alarme" im Protokoll nach "Alle Ereignisse") oder eine Seite, die sich neu zeichnete, machte die Seite kürzer, der Browser setzte die Scrollstelle nach oben und die Reiter kamen wieder aus der Leiste. Die Seite bekommt jetzt noch vor dem nächsten Bild unten gerade so viel Platz, die Reiter bleiben in der Leiste.
- "Räume erkennen" hält Türen nicht mehr für Wände (Bildschirmfotos des Nutzers): die Schwenkfläche einer Tür wurde als eigener Raum vorgeschlagen oder schnitt einen Keil aus einem Raum. Jede Lücke in einer Wand wird jetzt auf einen Viertelkreis geprüft, der so breit ist wie die Lücke und an einer Laibung ansetzt (bei Doppeltüren zwei halbe; mit Türflügel auch direkt in einer Ecke); Bogen und Flügel gelten nicht mehr als Wand, die Lücke der Tür wird geschlossen. Dicke Wände bleiben dick, auch wenn der Plan viele dünne Linien hat (Geländer, Glaslinien, Möbel), und eine lange dünne Linie gilt nur als dünne Wand, wenn sie an einer Wand hängt: ein Tisch oder ein Bett wird nicht mehr als Raum vorgeschlagen.

## [2.1.2] - 2026-12-10

### Geändert

- Fenster am Handy beginnen 18 Punkte unter der Statusleiste, etwa auf der Höhe, auf der das Symbol des Fensters beginnt, und ihre oberen Ecken sind gerundet (Wunsch des Nutzers). Der Streifen darüber hat die Farbe des Seitengrunds wie die Leiste mit dem Menüknopf, so wirken die Fenster nicht mehr unter die Statusleiste gequetscht. Kleine Rückfragen in der Mitte bleiben, wie sie sind.
- Das Fenster "Ansicht" zeigt nur, was zur gewählten Darstellung gehört (Wunsch des Nutzers): die Spalten bei "Liste", die Angaben auf den Karten bei "Karten". Beide Einstellungen bleiben erhalten.

### Behoben

- Ein Wechsel des Reiters in der Leiste mit dem Menüknopf konnte ein dunkles Viereck unter der Leiste zurücklassen, und die Kapsel stand nicht beim gewählten Reiter (Bildschirmfotos des Nutzers): kamen die Reiter in der Leiste an, während die Kapsel noch zum neuen Reiter glitt, blieb sie dort stehen, wo sie beim Einsaugen war. Jetzt sitzt sie immer am gewählten Reiter, sobald die Reiter in der Leiste stehen.

## [2.1.1] - 2026-12-10

### Geändert

- Die Leiste mit dem Menüknopf ist ein paar Punkte höher (50 statt 44): Menüknopf und kleine Reiter bleiben, wo sie sind, darunter bleibt etwas mehr Luft bis zum Inhalt (Wunsch des Nutzers).

### Behoben

- Gleich nachdem die Reiter in der Leiste angekommen waren, verschoben sie sich kurz leicht hin und her (Bildschirmaufnahme des Nutzers): das kurze Nachfedern bei der Ankunft bewegte Hintergrund und Reiter um verschiedene Punkte. Das Nachfedern ist weg; in der Leiste bewegt sich nichts mehr.
- Beim Einsaugen lag das Symbol eines Reiters kurz über dem ersten Buchstaben seines Textes; es wandert jetzt zuerst neben den Text und dann auf seine Höhe.

## [2.1.0] - 2026-12-09

### Hinzugefügt

- Hauptreiter in der Leiste (Wunsch des Nutzers, Mockup "kopf-reiter-v1", Variante A "Einsaugen"): wo die unsichtbare Leiste mit dem Menüknopf zu sehen ist (am Handy, oder am Computer mit ausgeblendeter Seitenleiste), wandern die drei Hauptreiter "Übersicht", "Protokoll" und "Konfiguration" beim Scrollen in die Leiste. Sobald sie sie erreichen, werden sie Pixel für Pixel kleiner, das Symbol wandert neben den Text, und sie bleiben dort, klein, rechts vom Menüknopf, mit einem kurzen Nachfedern bei der Ankunft. Scrollt man zurück nach oben, kommen sie wieder heraus. So lässt sich der Reiter auch weiter unten auf der Seite wechseln.
- Ein Reiter, der in der Leiste gewählt wird, öffnet seine Seite oben, gerade so weit gescrollt, dass die Reiter in der Leiste bleiben (Wunsch des Nutzers); kurze Seiten bekommen unten gerade so viel Platz dafür. Ein Reiter in den grossen Reitern öffnet seine Seite wie bisher ganz oben.
- Wie in jeder Reiterleiste lässt sich die Kapsel in der Leiste mit dem Finger greifen und zu einem anderen Reiter ziehen.

### Geändert

- Mit der Leiste bleibt die Kopfzeile (Logo, Anlage und Reiter) in Protokoll und Konfiguration beim Scrollen nicht mehr oben stehen; ihre Reiter stehen dafür in der Leiste. Ohne Leiste (Computer mit sichtbarer Seitenleiste, Kioskmodus, Home Assistant vor 2026.9) ändert sich nichts.

## [2.0.1] - 2026-12-09

### Behoben

- Wischen zwischen den Stockwerken des Plans tat manchmal nichts, vor allem beim langsamen Wischen, und danach taten auch die nächsten Wischbewegungen nichts, bis es plötzlich wieder ging (Meldung des Nutzers). Ursache: Bis ein Wischen erkannt ist (die ersten Pixel), hält das Panel den Finger nicht fest, damit ein Tipp auf einen Sensor weiter sein Mini-Fenster öffnet. Zeichnete die Übersicht in diesem Moment neu (zum Beispiel, weil ein Sensor seinen Zustand änderte), lag der Finger auf einem Element, das es nicht mehr gab: Das Panel verlor die Geste und hielt sie bis zu drei Sekunden für noch laufend. Ein langsames Wischen bleibt länger in dieser ersten Phase und war darum öfter betroffen. Jetzt wartet die Übersicht mit dem Neuzeichnen, solange ein Finger auf dem Plan liegt und noch kein Wischen erkannt ist (höchstens bis das Wischen erkannt ist oder der Finger sich hebt), und der Plan folgt der Geste auch, wenn das Element unter dem Finger ersetzt wird. Dasselbe gilt für die Plan-Karte fürs Dashboard.

## [2.0.0] - 2026-12-09

### Geändert

- Das Seitenpanel ist jetzt ein eigenes Panel von Home Assistant (mit Home Assistant 2026.9 oder neuer) und reicht bis an den unteren Rand des Bildschirms, wie die Dashboards (Wunsch des Nutzers, Meldung mit Bildschirmfotos: der dunkle Streifen ganz unten war mit 1.189.2 noch da). Home Assistant hält diesen Streifen unter jedem iframe-Panel absichtlich frei; ein eigenes Panel darf die Abstände für Statusleiste und Home-Balken selbst freihalten, das bietet Home Assistant seit 2026.9 an ("handle_safe_area"). Jetzt reichen Plan, Listen und Übersicht bis an den unteren Rand; nur Fusszeilen, Knöpfe und Meldungen halten den Platz für den Home-Balken frei. Oben liegt die Statusleiste auf dem Hintergrund des Panels.
- Statt des Kopfs von Home Assistant gibt es eine unsichtbare Leiste nur mit dem Menüknopf (44 pt, die kleinste sichere Trefferfläche), in der Farbe des Hintergrunds. Er öffnet die Seitenleiste von Home Assistant und zeigt einen Punkt für offene Mitteilungen, wie der Knopf von Home Assistant. Wie bei Home Assistant erscheint er nur, wo die Seitenleiste nicht zu sehen ist: am Handy, oder am Computer mit ausgeblendeter Seitenleiste. Am Computer mit sichtbarer Seitenleiste beginnt das Panel direkt mit Logo und Anlage. Leisten, die beim Scrollen oben stehen bleiben, kleben darunter; nichts wird verdeckt.
- Wischen vom linken Rand öffnet die Seitenleiste in der Companion-App am iPhone und iPad (ab Werk an, Einstellung "Gesten" der App). Die Android-App kennt diese Geste ebenfalls, ab Werk aber ohne Aktion, und nicht, wenn die Gestensteuerung von Android den linken Rand für "Zurück" nutzt; dafür ist der Menüknopf da.
- Mit Home Assistant vor 2026.9 bleibt das Panel ein iframe-Panel wie bisher, mit dem Kopf von Home Assistant und dem Streifen unten; sonst ändert sich dort nichts.

### Entfernt

- Der Umweg aus 1.189.2, der den Rahmen des Panels über den Streifen unten verlängerte: er wirkte am iPhone nicht. Das eigene Panel ersetzt ihn.

## [1.189.2] - 2026-12-09

### Behoben

- Plan: ein im Zahlfeld unter dem Plan getippter Zoom galt erst beim Verlassen des Feldes. Solange die Tastatur offen war, blieb "Speichern" ausgegraut und ein Tipp darauf ohne Wirkung; schloss man danach das Schloss, kam die bisher gespeicherte Ansicht zurück (Meldung des Nutzers mit Bildschirmfotos). Jetzt ist "Speichern" frei, sobald die getippte Zahl abweicht, übernimmt sie und speichert genau diese Ansicht, auch wenn das Feld den Fokus behält (iPhone). Das Schloss allein speichert weiterhin nichts und holt die gespeicherte Ansicht zurück.
- Handy: der dunkle Streifen ganz unten im Panel ist weg (Meldung des Nutzers mit Bildschirmfotos: "Sie darf auch bis ganz nach unten", wie die Dashboards von Home Assistant). Home Assistant hält diesen Streifen bei jedem iframe-Panel über dem Home-Balken frei; das Panel verlängert sich jetzt selbst darüber, so reichen Plan, Listen und Übersicht bis an den unteren Rand. Nur Fusszeilen, Knöpfe und Meldungen halten den Platz für den Home-Balken frei. Scrollen und Wischen zwischen Stockwerken gehen wie bisher, auch wenn der Finger im früheren Streifen aufsetzt. Das Panel ändert nur seinen eigenen Rahmen und nur, wenn der Aufbau von Home Assistant der erwartete ist; sonst bleibt alles wie in 1.189.1.

## [1.189.1] - 2026-12-09

### Behoben

- Handy: unter den Fussleisten (zum Beispiel "Speichern" im Plan-Editor oder "Fertig" im Fenster "Ansicht") blieb der Platz für den Home-Balken des iPhones doppelt frei (Meldung des Nutzers mit Bildschirmfotos). Neuere Versionen von Home Assistant lassen das Panel schon über dem Home-Balken enden (der dunkle Streifen ganz unten gehört zu Home Assistant); das Panel erkennt das jetzt und hält denselben Platz nicht noch einmal frei. Der Plan und jedes Fenster bekommen so rund 34 Punkte mehr Platz. Lässt Home Assistant das Panel bis an den unteren Rand reichen (ältere Versionen), bleibt der Abstand wie bisher.

## [1.189.0] - 2026-12-09

### Geändert

- Empfangsprüfung: "Ausfall gilt nach" und die Wartezeiten des Expertenmodus erlauben jetzt bis 365 Tage statt 14 (Wunsch des Nutzers). Ist die Frist länger als der Abstand zwischen zwei Prüfungen, sagt das ein oranger Hinweis unter dem Feld: solange eine Prüfung läuft, fallen die Prüfungen dazwischen aus (wie bisher, jetzt sichtbar). Ein Neustart von Home Assistant beendet eine laufende Prüfung ohne Ergebnis; mit einer langen Frist geschieht das häufiger.

### Behoben

- Empfangsprüfung: eine ungültige Frist färbte das Feld rot, ohne den Grund zu nennen. Jetzt steht der erlaubte Bereich rot unter dem Feld.
- Empfangsprüfung: bei langen Fristen ragten die Zeiten der Zeitleiste "So läuft es ab" in die Symbole ("114 h 17 min 9 s"). Sie stehen jetzt in höchstens zwei Einheiten ("4 T 18 h"), ebenso an den Pfeilen zwischen den Stufen.
- Empfangsprüfung: nach einer Prüfung, die länger dauerte als der Abstand zwischen zwei Prüfungen, meldete der Selbsttest die übersprungenen wöchentlichen, monatlichen oder vierteljährlichen Prüfungen als überfällig. Jetzt gelten die Zeiten, die während einer Prüfung verstrichen, bei jedem Rhythmus als erledigt, wie bisher schon beim eigenen Abstand.

## [1.188.2] - 2026-12-09

### Behoben

- Plan: das Wischen zwischen den Stockwerken flackert nicht mehr (Meldung des Nutzers: "noch immer nicht schön sauber"). Die Übersicht zeichnet den Plan während des Wischens mehrmals neu (zu Beginn, beim Loslassen, am Ende der Feder und bei jeder Änderung eines Sensors); jedes Mal entstand das Planbild neu und musste neu dekodiert werden, am iPhone war dazwischen kurz eine leere Fläche zu sehen. Jetzt bleiben die Planbilder bei jedem Neuzeichnen dieselben, im Panel und in der Karte fürs Dashboard. Ausserdem werden die Bilder aller Stockwerke vorab geladen und erst fertig dekodiert gezeigt; das nächste Stockwerk erscheint nicht mehr ohne Bild, das mitten in der Bewegung auftaucht.

## [1.188.1] - 2026-12-09

### Behoben

- Plan: das Wischen zwischen den Stockwerken sieht wieder sauber aus (Meldung des Nutzers mit Bildschirmaufnahme). Bei einem gezoomten Plan blieben neben und unter dem neuen Stockwerk Teile des vorigen sichtbar, während es hereinglitt, und bei unterschiedlich hohen Stockwerken sprang der Rahmen im Moment des Wechsels auf die neue Höhe, so dass der Plan zu ruckeln schien. Jetzt gleitet jedes Stockwerk in einer eigenen, gerundeten und abgeschnittenen Fläche (auch das, von dem man wegwischt), und der Rahmen ändert seine Höhe stufenlos mit der Bewegung statt zu springen. Die Geste selbst bleibt gleich.

## [1.188.0] - 2026-12-09

### Geändert

- Batteriestand: Messfehler werden im Hintergrund abgefangen (Wunsch des Nutzers). Manche Sensoren melden kurz einen unmöglichen Wert (zum Beispiel 80 % - 3 % - 78 % innerhalb von Minuten); bisher ging dann "Batterie schwach" hinaus, und der Sensor war in der Übersicht, auf dem Plan, auf der Statuskarte und in der Karte fürs Dashboard orange. Jetzt wird ein Abfall um mindestens 25 Punkte, der schneller ist, als eine Batterie sich entladen kann (2 Punkte je Minute plus 10), gehalten: bis zur Bestätigung gilt überall der letzte glaubwürdige Stand. Bestätigt wird er durch eine weitere Meldung des Geräts mit passendem Wert frühestens 10 Minuten später (auch dieselbe Zahl noch einmal), sonst nach 6 Stunden; kehrt der Stand vorher zurück, fällt der falsche Wert still weg. Ein Anstieg, ein langsamer Abfall und ein grosser Abfall nach langer Zeit ohne Meldung gelten sofort. Verlauf und Prognose der Sensoransicht lassen einen solchen kurzen Abfall weg (bisher zählte der Anstieg danach sogar als Batteriewechsel). Die Regel folgt Device Panel 2.43.0, mit einem Unterschied: dort gilt ein gehaltener Wert nach 30 Minuten, auch wenn der Sensor nicht mehr gemeldet hat. Davon ist nichts zu sehen; ein gehaltener Stand übersteht einen Neustart von Home Assistant. Die "3 Prüfungen hintereinander" für die Meldung bleiben.
- Protokoll: der Reiter "Alarme" trägt ein rotes, der Reiter "Überwachung" ein oranges Symbol, wie die Reiter der Modi (Wunsch des Nutzers); die Texte bleiben, wie sie sind.

## [1.187.1] - 2026-12-09

Nicht veröffentlicht; enthalten in 1.188.0.

### Geändert

- Handy: Bei geschlossenem Schloss ist "Plan bearbeiten" unter dem Plan so breit wie die Knöpfe neben der Zoom-Leiste bei offenem Schloss und im Editor (Wunsch des Nutzers): ein unsichtbarer Platzhalter hält den Platz der Zoom-Leiste frei, die Zeile ist so immer gleich aufgeteilt, und der Knopf ändert beim Öffnen des Schlosses seine Breite nicht mehr. Passt der Text neben dem Platzhalter nicht (schmale Handys), weicht der Platzhalter, der Text bleibt. Am Computer ändert sich nichts.

### Behoben

- Handy: Tippte man auf das Zoom-Feld unter dem Plan, verschwand die Zeile mit dem Feld unter der Tastatur (Meldung des Nutzers mit Bildschirmfoto). Das Panel läuft in einem Rahmen fester Höhe, darum schob iOS das Feld nicht selbst hoch. Jetzt rollt das Panel die Zeile knapp über die Tastatur, sobald sie erscheint, in der Übersicht, im Editor und in der Dashboard-Karte "Plan"; verliert das Feld den Fokus, ist alles wie vorher. Am Computer ändert sich nichts. Neue Suite `planzoomkb-e2e.mjs`.

## [1.187.0] - 2026-12-09

### Geändert

- Plan: Wischen zwischen Stockwerken geht leichter (Meldung des Nutzers: "etwas zu anstrengend", der Plan schien zu kleben). Es genügt ein Viertel der Breite (mindestens 60 statt 90 Pixel) statt 30 %, die Zeitgrenze von 0,8 Sekunden fällt weg (auch ein ruhiges Mitziehen über die Schwelle wechselt), ein schnelles Wischen wechselt ab 10 % der Breite statt ab 18 %, und der Plan folgt dem Finger direkter (er beginnt nach 10 statt 18 Pixeln und hängt höchstens 20 statt 38 Pixel nach). Scrollen der Seite wechselt weiterhin nie das Stockwerk.

## [1.186.0] - 2026-12-08

### Hinzugefügt

- Alles rund um den Plan aus 1.184.0 bis 1.185.1 ist zurück, nachdem die Ursache des fehlerhaften Wischens auf dem iPhone gefunden und behoben ist (1.185.4): die Zeile mit der Steuerung direkt unter dem Plan in Übersicht, Dashboard-Karte und Editor (links die Zoom-Leiste nur, wo sie wirkt, rechts die Knöpfe; am Handy "Speichern" mit Text und der Stift allein), das Feld zum Eintippen des Zooms in der entsperrten Ansicht und im Editor "Ansicht als Standard festlegen" ausgegraut, bis der Plan verschoben oder gezoomt wurde (Wunsch des Nutzers).

### Behoben

- Zoom-Feld der Ansicht: auf dem iPhone behält ein Feld den Fokus oft auch nach einem Tipp anderswo. Ein Tipp ausserhalb des Feldes und das Schliessen des Schlosses lösen den Fokus jetzt immer, und die Ansicht wartet beim Neuzeichnen nie auf das Feld (in 1.184.0 konnte ein hängender Fokus das Neuzeichnen für immer aufhalten).

## [1.185.4] - 2026-12-08

### Behoben

- iPhone: ein seitliches Wischen auf dem Plan verschob seit 1.182.0 das ganze Panel, statt das Stockwerk zu wechseln (Meldung des Nutzers mit Bildschirmaufnahme; auch die Ursache der Wischprobleme in 1.185.0 bis 1.185.3). War der Plan gezoomt (etwa mit einer gespeicherten Standardansicht), ragte er über seinen Rahmen hinaus und wurde nur optisch abgeschnitten; für das Scrollen zählte die Seite seine volle Breite und war breiter als der Bildschirm (am Handy 610 statt 390 px). Die Plan-Karte schneidet ihren Inhalt jetzt seitlich ab, die Seite ist nie breiter als der Bildschirm; die breite Fläche am Computer bleibt. Neue Suite `planoverflow-e2e.mjs`.

## [1.185.3] - 2026-12-08

### Geändert

- Plan in der Übersicht und Dashboard-Karte "Plan": die Prozentzahl des Zooms der entsperrten Ansicht ist wieder reiner Text wie bis 1.183.x; das Feld zum Eintippen (seit 1.184.0) ist vorerst entfernt. Vermuteter Grund für das fehlerhafte Wischen auf dem iPhone seit 1.184.0 (Meldung des Nutzers): solange das Feld den Fokus hatte, zeichnete die Übersicht nicht neu, und auf dem iPhone behält ein Feld den Fokus oft auch nach einem Tipp anderswo; das Ende jeder Wischgeste zwischen den Stockwerken braucht dieses Neuzeichnen. Diese Version prüft den Verdacht: wischt es wieder sauber, kommt das Feld mit sicherem Fokus zurück. Das Feld im Plan-Editor bleibt.

## [1.185.2] - 2026-12-08

### Behoben

- iPhone: das seitliche Wischen lief auch mit 1.185.1 noch schlecht (Meldung des Nutzers). Alles rund um den Plan ist wieder auf dem Stand von 1.184.0: die Gesten, die Zoom-Leiste auf dem Plan, der Knopf zum Speichern neben den Stockwerken, "Plan bearbeiten" unter der Legende und der Knopf "Ansicht als Standard festlegen" im Editor. Die Zeile mit der Steuerung unter dem Plan aus 1.185.0 ist wieder entfernt.

## [1.185.1] - 2026-12-08

### Geändert

- Plan-Editor: "Ansicht als Standard festlegen" ist ausgegraut, bis man den Plan im Editor verschiebt oder zoomt, und nach dem Festlegen wieder ausgegraut (Wunsch des Nutzers), wie "Ansicht auf diesem Gerät speichern" in der Übersicht.

### Behoben

- iPhone: die Wischgesten des Panels liefen seit 1.185.0 schlecht (Meldung des Nutzers: Wischen zwischen den Stockwerken auf dem Plan, Greifen und Ziehen der Kapsel einer Reiterleiste). Die Regel aus 1.185.0, die mit dem Finger nur senkrechtes Scrollen zuliess, ist wieder entfernt; alle Gesten laufen wie in 1.184.0. Ein Wischen zur Seite über oder unter dem Plan kann das Panel wieder seitlich verschieben, wie vor 1.185.0.

## [1.185.0] - 2026-12-08

### Geändert

- Plan: eine Zeile mit der Steuerung direkt unter dem Plan, gleich in der Übersicht und im Editor (Wunsch des Nutzers, Mockup `plan-steuerung-v1`, Variante D): links die Zoom-Leiste, nur wo sie wirkt (Schloss offen, Editor); rechts die Knöpfe. Schloss zu: "Plan bearbeiten". Schloss offen: "Ansicht auf diesem Gerät speichern" und "Plan bearbeiten", am Computer beide mit Text, am Handy "Speichern" mit Text und der Stift allein. Editor: "Ansicht als Standard festlegen" (am Handy "Als Standard"). Passt ein Text nicht neben die Zoom-Leiste, bleiben nur die Symbole und teilen sich den Platz zu gleichen Teilen; der ganze Text steht im Tooltip. Vorher schwebte die Zoom-Leiste auf dem Plan, der Knopf zum Speichern stand neben den Stockwerken und "Plan bearbeiten" unter der Legende.

### Behoben

- Handy: ein Wischen nach links oder rechts über oder unter dem Plan, in der Liste, in den Karten, in Fenstern und im Plan-Editor zog das ganze Panel seitlich mit (Meldung des Nutzers mit Bildschirmfotos vom iPhone; nur auf dem Plan nicht). Jede senkrechte Rollfläche, die Fenster und das Panel selbst lassen mit dem Finger jetzt nur senkrechtes Scrollen und Zoomen zu; Zeilen, die seitlich scrollen (Filterpillen, Stockwerke, breite Tabellen), wischen weiter und geben ein Wischen über ihr Ende hinaus nicht mehr weiter. Neue Suite `noswipe-e2e.mjs`.

## [1.184.0] - 2026-12-08

### Hinzugefügt

- Plan in der Übersicht, entsperrt: die Prozentzahl des Zooms ist ein Feld wie im Editor (Wunsch des Nutzers, Bildschirmfoto am Handy): antippen, eine ganze Zahl (50 bis 800) eintippen und Enter drücken; ein zu grosser oder zu kleiner Wert wird begrenzt, alles, was keine Zahl ist, lässt den Zoom, wie er ist. Beim Tippen zeichnet die Ansicht nicht neu, auch wenn sich ein Sensor ändert. Die Dashboard-Karte "Plan" hat dasselbe Feld.

### Geändert

- Das Zoom-Feld ist in der Übersicht und im Editor etwas grösser (höher und breiter; am Handy 16 px Schrift, damit iOS beim Tippen die Seite nicht vergrössert).
- Plan-Editor: der Knopf unter dem Plan heisst jetzt "Ansicht als Standard festlegen" (er legt den Ausschnitt als Ansicht des Stockwerks für alle Geräte fest) und trägt dasselbe Symbol wie der Knopf zum Speichern der Ansicht in der Übersicht (Auge mit Diskette). Am Handy rückt er in eine eigene Zeile, wenn der Text neben den Zoom-Knöpfen nicht Platz hat, und die Zoom-Knöpfe brechen nie einzeln um (Wunsch des Nutzers).

## [1.183.1] - 2026-12-08

### Hinzugefügt

- Selbsteinschätzung nach der Integration Quality Scale von Home Assistant (`quality_scale.yaml`, Wunsch des Nutzers): alle 54 Regeln mit Stand und Begründung; ein Test hält die Datei vollständig und prüft mehrere Angaben am Code. Eine Stufe vergibt Home Assistant nur Integrationen im Kern, darum nennt das Manifest keine.
- Tests: der Testlauf auf GitHub misst jetzt die Testabdeckung je Modul und warnt bei jedem Modul mit 95 % oder weniger; neue Tests für Wege, die bisher in keinem Test liefen (Rollläden und Licht kehren nach einem Alarm auf Lage, Helligkeit und Farbtemperatur von vorher zurück; ein Fehler beim Speichern des Stands hält nie einen Schritt, eine Gruppe, einen Ton oder ein "Rückgängig" auf; ein Schritt, dessen Restzeit sich nicht bestimmen lässt, läuft mit seiner eingestellten Dauer; "Alarmton stumm" wirkt auch, wenn das Merken scheitert; beschädigte Einträge der Empfangsprüfung und des HealthCheck fallen weg). Jedes Modul liegt jetzt über 95 %.
- Handbuch: neue Abschnitte "Wie sich die Werte aktualisieren", "Beispiele für Automationen", "Hinzufügen, Optionen und Entfernen" (die Dialoge von Home Assistant und wie man Alarmageddon entfernt, mit allem, was bewusst bleibt) und "Fehlersuche".
- Der Dienst "Alarm quittieren" hat ein eigenes Symbol in der Liste der Aktionen von Home Assistant.

### Geändert

- Dialoge von Home Assistant: zwei veraltete Texte korrigiert. Beim Hinzufügen einer Anlage hiess es, die Sensoren wähle man danach in den Optionen; jetzt verweist der Text auf das Seitenpanel und seinen Einrichtungsassistenten. Im Optionsdialog hiess es, die grafische Einrichtung folge in einer späteren Version; jetzt steht dort, dass diese und alle weiteren Einstellungen auch im Seitenpanel stehen.
- Der Statussensor nimmt sein Symbol aus den Symbol-Übersetzungen der Integration (`icons.json`) statt aus dem Code. Es ist dasselbe Symbol; der Zustand trägt kein Attribut `icon` mehr.

### Entfernt

- Unbenutzter Code im Selbsttest (ein zweiter Weg zum Entfernen der Reparaturen, den nichts aufrief). Das Verhalten ändert sich nicht.

## [1.183.0] - 2026-12-08

### Hinzugefügt

- Plan-Editor: Hilfslinien beim Ziehen, wie in Präsentationsprogrammen (Wunsch des Nutzers). Zieht man einen Sensor oder einen frei gesetzten Namen nahe an die Flucht eines anderen Sensors oder Namens, waagrecht oder senkrecht, rastet er dort ein; eine gestrichelte Linie läuft über den ganzen Plan, und die Sensoren in der Flucht tragen einen Ring. Nur während des Ziehens; der Schalter "Hilfslinien" neben "Raster" schaltet sie ab, am Computer auch Alt (Mac: Wahltaste) beim Ziehen. Das Steuerkreuz verschiebt weiter genau um den Schritt. Gilt auch bei gedrehtem Planbild.
- Sensoransicht: die Liste der Ereignisse lässt sich bei jedem Sensor nach jeder Spalte sortieren (Wunsch des Nutzers): ein Tipp auf den Spaltenkopf sortiert, ein zweiter kehrt die Richtung um. Bisher waren nur Sensoren der Überwachung sortierbar.

### Geändert

- Sensoransicht: Sortierung, Suche und Reiter der Liste beginnen bei jedem Öffnen des Fensters von vorn: nach Zeit, neueste ganz oben (Wunsch des Nutzers). Bisher blieben sie, solange derselbe Sensor wieder geöffnet wurde.
- Sensorliste: die Spalte "Prognose" heisst jetzt "Restlaufzeit" (Wunsch des Nutzers); sie zeigt, wie lange die Batterie voraussichtlich noch hält.
- Plan der Übersicht am Handy: der Knopf "Plan bearbeiten" ist halb so breit und rechtsbündig (Wunsch des Nutzers); bisher ging er über die ganze Breite.

### Behoben

- Übersicht und Konfiguration am Computer: beim Scrollen nach unten erschien links und rechts der festen Kopfzeilen eine feine Linie (der Schatten der Karten, die darunter durchlaufen). Die festen Zeilen decken jetzt den Rand auf beiden Seiten ab, wie am Handy schon die Filter der Übersicht.

## [1.182.0] - 2026-12-08

### Geändert

- Plan der Übersicht am Computer: bei offenem Schloss reicht die Fläche zum Zoomen und Verschieben über die ganze Breite der Karte (Wunsch des Nutzers). Die gestrichelte Linie umfasst die ganze Breite, man zieht auch neben dem Plan, und gezoomt oder verschoben wird der Plan erst am Rand der Karte abgeschnitten. Bisher war die Fläche ein Rahmen in der Form des Plans; bei einem Plan im Hochformat war er schmal, und alles daneben wurde abgeschnitten, obwohl die Karte Platz hatte. Ungezoomt sieht der Plan aus wie bisher, gemerkte Ansichten behalten ihre Bedeutung, und am Handy (dort ist die Fläche schon so breit wie die Karte) ändert sich nichts. Die Plan-Karte fürs Dashboard verhält sich gleich.

## [1.181.1] - 2026-12-08

### Geändert

- Plan-Editor: in der Leiste "wo?" der Sensorliste und des Fensters einer Zone oder eines Bereichs ("Nicht platziert / Platziert / Alle", "Im Bereich / Nicht platziert / Alle") steht die Zahl jedes Reiters jetzt als Pille oben rechts im Reiter, Symbol und Name mittig untereinander (Wunsch des Nutzers; bisher stand die Zahl neben dem Symbol). Die Zahlen und was sie zählen bleiben gleich.

## [1.181.0] - 2026-12-08

### Hinzugefügt

- Einrichtungsassistent, Schritt "Modi": ein neues Kapitel "Überwachung" mit der Zeile "Messwerte überwachen" (zum Beispiel ein Kühlschrank, der zu warm wird, oder ein feuchter Keller; nie ein Alarm; Standard aus). Die Zeile steht immer da; ohne passende Messwerte sagt sie es, Sensoren lassen sich später hinzufügen. Nur eingeschaltet folgt der Schritt "Überwachung"; Schrittliste und "Schritt 1 von N" folgen dem Schalter sofort, gespeichert wird mit "Weiter".

### Geändert

- Einrichtungsassistent: der Schritt "Überwachung" erscheint nur, wenn die Überwachung im Schritt "Modi" eingeschaltet ist, und hat keinen eigenen Schalter mehr. Bisher erschien er, sobald Home Assistant passende Messwerte hatte, mit eigenem Schalter "Überwachung verwenden".
- Plan-Editor: am Computer ist das Fenster "Plan bearbeiten" so breit wie das Panel dahinter und bündig damit (bisher höchstens 1480 Pixel, mittig). Die Fenster, die sich daraus öffnen (Zone oder Bereich, Stockwerke, Stockwerk), sind so breit wie jedes Fenster (880 Pixel) statt so breit wie der Editor.

### Behoben

- Einrichtungsassistent: nach einem Sprung aus "Weitere Funktionen" auf der Seite "Fertig" (zum Beispiel zu den Routinen) und dem Schliessen dieses Fensters läuft die Animation der Seite "Fertig" nicht mehr noch einmal.

## [1.180.0] - 2026-12-08

### Hinzugefügt

- Plan-Editor: "Räume erkennen" sucht die Räume im Planbild und schlägt sie vor, nummeriert und gestrichelt auf dem Plan (Wunsch des Nutzers). Der Knopf steht in der leeren Liste "Bereiche und Zonen" und unter der Liste, sobald es Formen gibt; ohne Planbild ist er gesperrt und nennt den Grund. In der Karte "Vorschläge" ist jeder Raum eine Zeile zum Ankreuzen (zuerst alle angekreuzt); ein Tipp auf die Zeile oder auf die Nummer auf dem Plan wählt ihn an oder ab, abgewählte Räume bleiben grau auf dem Plan. "N übernehmen" legt die angekreuzten Räume als Zonen "Raum 1", "Raum 2" … an, in einem Schritt für "Rückgängig" (jeder behält die Nummer vom Plan), "Verwerfen" lässt alles, wie es war. Namen und Zone oder Bereich gibst du danach mit dem Stift, wie bei jeder Form. Am Handy stehen die beiden Knöpfe direkt unter dem Plan.
- "Räume erkennen" läuft auch über einen Plan mit gezeichneten Formen: was schon gezeichnet ist, bleibt, wie es ist, und wird nie noch einmal vorgeschlagen (ein Raum, der zur Hälfte in einer vorhandenen Form liegt, gilt als gezeichnet); vorgeschlagen werden nur die fehlenden Räume mit den nächsten freien Nummern, und die Karte sagt, wie viele übersprungen wurden. Wird eine Form geändert, während Vorschläge stehen, fallen sie weg.
- So werden Räume gefunden: gerechnet wird nur im Browser, der Server dekodiert weiterhin nie ein Bild. Türen und Fenster in einer geraden Wand werden geschlossen (Lücken bis etwa einem Viertel der Planbreite, nie über eine Wand hinweg, die quer durch die Lücke geht, ein Flur zwischen Zimmern bleibt also offen); bei dicken Wänden zählen Türbögen, Schraffuren, Möbel und Schrift nicht, lange dünne Linien bleiben Wände. Die Kanten liegen in der Mitte einer Innenwand und reichen durch eine Aussenwand, so gehören Tür- und Fensterkontakte auf der Aussenwand zum Raum. Eine neue Zone nimmt die Sensoren auf, die in ihr liegen, wie eine gezeichnete.
- Bekannte Grenzen: ein offener Übergang ohne Wand ergibt einen Raum; sehr breite Öffnungen werden nicht geschlossen; schräge und runde Wände ergeben einen vereinfachten Umriss ("Auto-Ausrichten" hilft danach). Geprüft an sieben nachgebauten Plänen und an einem Bildschirmfoto eines echten Plans; Fotos, Scans und Handskizzen sind ungeprüft.

## [1.179.0] - 2026-12-08

Nicht veröffentlicht; enthalten in 1.180.0.

### Geändert

- Plan-Editor: ein SVG als Planbild wird scharf übernommen. Bisher rasterte der Browser es in seiner eigenen Grösse, oft nur wenige hundert Pixel breit, darum wurden die Linien beim Hineinzoomen unscharf. Jetzt wird es mit bis zu 4096 Pixeln an der langen Seite gerastert (höchstens 12 Millionen Bildpunkte, die Grenze des Servers) und als PNG behalten; nur wenn die Datei zu gross würde, werden zuerst kleinere PNG versucht, erst danach JPEG. Fotos und andere Rasterbilder bleiben bei höchstens 2400 Pixeln: grösser würden sie nicht schärfer.

## [1.178.0] - 2026-12-08

Nicht veröffentlicht; enthalten in 1.180.0.

### Hinzugefügt

- Plan-Editor: ein Planbild lässt sich vom Computer (zum Beispiel aus dem Datei-Explorer) in die grüne Fläche des Stockwerk-Fensters ziehen. Schwebt eine Datei darüber, wird die Fläche kräftiger; losgelassen wird das Bild genau wie mit "Bild wählen" vorbereitet und hochgeladen. Eine Datei, die anderswo im Fenster losgelassen wird, wird abgefangen, so öffnet der Browser sie nicht mehr selbst und verlässt Home Assistant nicht. Ein Klick auf die Fläche öffnet ebenfalls die Dateiwahl.
- Plan-Editor, Fenster "Stockwerke": der Greifer links an jeder Zeile funktioniert jetzt. Ein Stockwerk an seine neue Stelle ziehen (eine Linie zeigt, wo es landet; es wechselt erst beim Loslassen, ein Schritt für "Rückgängig"), oder am Greifer die Pfeiltasten verwenden.

### Geändert

- Plan-Editor, Fenster "Stockwerke": die Liste steht jetzt in derselben Reihenfolge wie die Leiste der Stockwerke, die oberste Zeile ist ganz links. Bisher stand das höchste Stockwerk oben und damit in der Leiste ganz rechts. Nach oben und unten verschiebt ein Stockwerk in der Leiste um eine Stelle nach links oder rechts.

## [1.177.0] - 2026-12-08

### Hinzugefügt

- Plan-Editor, "Auto-Ausrichten": die Kanten der anderen Bereiche und Zonen des Stockwerks zählen jetzt auch als Linien. Eine Kante, die nah an einer Kante einer anderen Form entlangläuft (innerhalb von 2 % der Planbreite, höchstens 15 Grad schräg, auf mindestens 60 % ihrer Länge), kommt genau darauf zu liegen, so stossen benachbarte Zonen ohne Spalt und ohne Überlappung aneinander. Mehrere Formen hintereinander auf derselben Linie zählen zusammen. Liegt eine Linie des Planbilds deutlich näher, gewinnt sie; sonst geht die andere Form vor. Bisher zählte nur das Planbild, und die grauen Umrisse der anderen Zonen im Editor sind nicht Teil des Bildes. Auto-Ausrichten geht jetzt auch auf einem Stockwerk ohne Planbild, sobald es einen anderen Bereich oder eine andere Zone gibt.
- Plan-Editor, "Auto-Ausrichten": eine Kante, die keine Linie findet, aber fast waagrecht oder senkrecht ist (bis 4 Grad), wird genau waagrecht oder senkrecht, durch ihre Mitte; Punkte einer freien Form auf dieser Seite rücken darauf. Eine gewollt schräge Kante (über 4 Grad) bleibt. Der Vorschlag nennt, wie viele Kanten gerade gerichtet wurden.

## [1.176.0] - 2026-12-08

### Hinzugefügt

- Plan-Editor: die Liste "Bereiche und Zonen" hat ein Suchfeld wie die Sensorliste. Gesucht wird im Namen und in der Art ("Bereich", "Zone"); beim Tippen zeigt die Zahl im Titel "N von M", das X leert das Feld.

### Geändert

- Plan-Editor, "Auto-Ausrichten": dünne helle Striche werden zuverlässig gefunden. Bisher mass der Editor quer zur Kante nur einmal je Planeinheit, so fiel ein Strich von einem Bildpunkt oft zwischen zwei Messpunkte und blieb unsichtbar: auf Plänen mit dünnen grauen Linien behielt eine Kante ihre Schräge oder blieb neben ihrer Linie. Jetzt misst er in Vierteln einer Einheit, gleicht Bildrauschen entlang der Kante aus und rechnet mit der vollen Auflösung des Planbilds. Schwache Möbel ziehen weiterhin nichts an; sehr blasse Linien (unter etwa einem Achtel der Helligkeitsspanne) findet er unter Umständen weiterhin nicht.
- Plan-Editor, "Auto-Ausrichten" bei einer freien Form: mehrere Punkte an einer Wand gelten jetzt als eine Seite. Die ganze Seite wird als eine Linie gesucht (so werden auch kurze Stücke zwischen nahen Punkten ausgerichtet), die Punkte dazwischen rücken auf diese Linie. Ein echter Knick der Wand (ab 12 Grad) bleibt eine Ecke.
- Plan-Editor: der Knopf "Auto-Ausrichten" hat ein eigenes Symbol (eine Form in einer Wandecke mit Funken) statt des Magneten.
- README Englisch und Deutsch: kürzer und übersichtlicher, auch am Handy in HACS: die Funktionen als Liste statt als Tabelle mit drei Spalten (sie war breiter als der Bildschirm), weniger Abzeichen, Knöpfe zum Öffnen in HACS und zum Hinzufügen der Integration, Bilder laden erst beim Hinscrollen, der Kaffee-Knopf am Schluss.

## [1.175.0] - 2026-12-08

### Hinzugefügt

- Plan-Editor: "Auto-Ausrichten" legt die Kanten einer gewählten Zone oder eines gewählten Bereichs an die Linien des Planbilds. Für jede Kante sucht der Editor in einem schmalen Streifen auf beiden Seiten (bis 2 % der Planbreite) nach einer Wandkante oder einem Strich im Bild. Eine Kante wird nur an eine Linie gezogen, die auf mindestens 60 % ihrer Länge mitläuft: eine Tür unterbricht die Linie nur kurz und stört nicht, eine grosse Öffnung, ein Durchgang oder ein Möbelstück zieht nichts an. Schräge Wände gehen ebenso, und eine leicht verdreht gezeichnete Kante wird auf ihre Wand gedreht; fast waagrechte und senkrechte Kanten kommen genau gerade heraus. Bei einer dicken Wand geht die Kante an die Seite, an der sie schon am nächsten liegt, bei einem dünnen Strich in seine Mitte. Kurze Kanten (unter 4 % der Planbreite) werden nicht gesucht; sie folgen ihren Nachbarn. Das Ergebnis ist ein Vorschlag: gestrichelt auf dem Plan, mit "Übernehmen" (ein Rückgängig-Schritt) und "Verwerfen"; ein Griff auf den Plan verwirft ihn. Sensoren bleiben an ihrem Platz. Keine Ecke springt weiter als 5 % der Planbreite, und passt nichts, ändert sich nichts und eine Meldung sagt es. Gerechnet wird ganz im Browser; der Server dekodiert weiterhin nie ein Bild. Auf einem Stockwerk ohne Planbild ist der Knopf gesperrt. Geprüft an nachgebauten Plänen (dicke graue Wände, Strichzeichnungen, schräge Wände); auf Fotos oder Handskizzen findet es unter Umständen weniger Linien.

## [1.174.0] - 2026-12-08

Nicht veröffentlicht; enthalten in 1.175.0.

### Hinzugefügt

- Plan-Editor: eine Zone oder ein Bereich merkt sich Sensoren, die du von Hand ausgeschlossen hast. Bisher nahm eine Form jeden Sensor auf, über den sie verschoben, vergrössert oder neu gezeichnet wurde, auch einen, den du vorher in ihrem Fenster abgewählt hattest; die nächste kleine Verschiebung holte ihn zurück. Jetzt ist ein Sensor ausgeschlossen, der in der Form liegt und im Fenster der Zone oder des Bereichs abgewählt wird (die Zeile trägt die Marke "Ausgeschlossen", ein Hinweis über der Liste erklärt es). Verschieben, Vergrössern, Ziehen einer Ecke und "Neu zeichnen" nehmen ihn nicht wieder auf, ebenso wenig das Ziehen des Sensors selbst innerhalb der Form. Ist die Form gewählt, nennt die Seitenleiste diese Sensoren unter "Ausgeschlossen", je mit einem runden Plus-Knopf "Wieder aufnehmen", und auf dem Plan tragen sie einen gestrichelten Ring. Ein Sensor, der nicht mehr in der Form liegt oder vom Plan entfernt wurde, fällt aus der Liste; kommt er später wieder hinein, nimmt die Form ihn wieder auf. Die Liste wird mit dem Plan gespeichert und gehört ins Backup.

### Geändert

- Plan-Editor: die Knöpfe einer gewählten Zone, eines gewählten Bereichs oder Sensors sind gleich breit und stehen in zwei Spalten (bisher war jeder so breit wie sein Text). Am Handy tragen sie kurze Texte ("Bearbeiten", "Neu zeichnen", "Löschen"; der ganze Text bleibt als Tooltip), damit zwei nebeneinander passen.

## [1.173.0] - 2026-12-07

### Geändert

- Plan-Editor, Liste der Sensoren: die Filter zeigen jetzt, wie sie zusammenhängen (Mockup "plan-sensorfilter-v1", Variante A). Oben eine Reiterleiste "Nicht platziert / Platziert / Alle" mit der Zahl der Sensoren je Reiter, darunter "Art" mit "Alle Arten" vorne und jeder Art mit ihrer Zahl, dann eine Zeile wie "6 von 47 Sensoren" und, solange eine Art gewählt ist, "Art zurücksetzen". Bisher standen "Nicht platziert", "Alle" und die Arten als gleich aussehende Pillen in einer Reihe, die Arten ohne Zahlen, und es war nicht klar, dass "Alle" nur die Platzierung meinte. Ein Reiter zählt die Sensoren, die zur Suche passen, über alle Arten; eine Art zählt nur im gewählten Reiter, Arten ohne Treffer dort fallen weg (die gewählte bleibt). Neu: "Platziert" (auch Sensoren auf anderen Stockwerken).
- Fenster eines Bereichs oder einer Zone: dasselbe Muster mit "Im Bereich" (oder "In der Zone") / "Nicht platziert" / "Alle" und den Arten mit Zahlen; ein angekreuzter Sensor ändert die Zahlen sofort, die Liste bleibt, wie sie ist. Den Filter "Auf diesem Stockwerk" gibt es nicht mehr: das Fenster bietet nur die Sensoren dieses Stockwerks und die nicht platzierten, er war also "Alle" ohne "Nicht platziert"; mit vier Reitern passte die Leiste am Handy nicht in eine Zeile.

### Behoben

- Fenster eines Bereichs oder einer Zone: ein Sensor der Form, der auf einem anderen Stockwerk steht, hiess "noch nicht platziert" und zählte als nicht platziert; jetzt steht dort "auf <Stockwerk>".

## [1.172.1] - 2026-12-07

Nicht veröffentlicht; enthalten in 1.173.0.

### Geändert

- Jeder Knopf "Speichern" im Panel trägt die Diskette statt des Hakens: in den Fusszeilen von Sensoren, Aktionen, Überwachung, Meldungen, Anlage und Plan-Editor und in den Fenstern für Routinen, Codes, HealthCheck-Dienste, Empfängergruppen, Anzeigename, Voreinstellungen, Umbenennen und Hochladen eines Tons (die letzten drei hatten kein Symbol). Der Haken bleibt für "Übernehmen" in Fenstern, die nur den Entwurf ändern.

## [1.172.0] - 2026-12-07

### Geändert

- Plan mit offenem Schloss: der Knopf, der den Ausschnitt auf diesem Gerät merkt, sieht aus wie der Knopf "Ansicht" (eckig mit runden Ecken, das Symbol in einer Kachel in der Akzentfarbe) und zeigt ein Auge mit einer kleinen Diskette statt eines runden Knopfs mit Diskette. Er steht an derselben Stelle rechts neben den Stockwerken, ist gleich gross wie bisher (44 × 44 px) und tut dasselbe; solange sich der Ausschnitt nicht geändert hat, ist die Kachel grau. Auch in der Dashboard-Karte "Plan".

## [1.171.0] - 2026-12-07

### Geändert

- Übersicht am Handy: die Auswahl nach Anlage, Bereich und Art klebt nicht mehr oben. Sie steht in einer eigenen Zeile unter den Filterpillen und scrollt unter den festen Kopf, damit Plan und Liste mehr Platz haben; die Leiste (Liste, Karten, Plan), die Suche und die Filterpillen bleiben wie bisher oben stehen. Die Abstände sind überall gleich: Pillen bis zur Auswahl, Auswahl bis zum Plan oder zur Liste und beim Scrollen der Streifen unter den Pillen. Der feste Kopf deckt jetzt auch den Rand links und rechts, wo der Schatten der Karte darunter als feine Linie hervorschaute.
- Dashboard-Karte "Plan": die Leiste der Stockwerke trägt die gleitende Kapsel wie im Panel. Sie gleitet zum gewählten Stockwerk, wandert beim Wischen zwischen den Stockwerken mit und lässt sich mit dem Finger greifen und zu einem anderen Stockwerk ziehen. Panel und Karte nutzen dafür denselben Baustein.

## [1.170.0] - 2026-12-07

### Geändert

- Sensoransicht von Türen, Fenstern und Schlössern: jeder Wechsel steht in einer eigenen Zeile mit eigener Uhrzeit, "Geöffnet" und "Geschlossen" (bei Schlössern "Entriegelt" und "Verriegelt", das Schliessen mit grünem Punkt), die Dauer beim Schliessen. Bisher gab es eine Zeile je Öffnung mit ihrer Dauer, die Zeit des Schliessens oder Verriegelns stand nirgends. Ein Sensor, der schon vor dem gewählten Zeitraum offen war, zeigt nur sein Schliessen; fällt er offen aus, folgt statt des Schliessens die Zeile "Nicht erreichbar". Die Zahl über der Liste zählt diese Zeilen für den ganzen Zeitraum, auch wenn die Liste nur die neuesten 300 Abschnitte zeigt (der Server liefert sie als `rows_total`). Bewegung und andere Sensoren behalten eine Zeile je Ereignis.

## [1.169.0] - 2026-12-07

Nicht veröffentlicht; enthalten in 1.170.0.

### Geändert

- Plan-Editor: jeder gewählte Bereich und jede gewählte Zone beginnt als "Rechteck", egal wie die Form gezeichnet wurde, weil Verschieben und grösser oder kleiner ziehen viel häufiger sind als einzelne Ecken. "Freie Form" gilt, bis eine andere oder keine Form gewählt ist; "Neu zeichnen" beginnt weiter mit der Art, mit der die Form gezeichnet wurde.

## [1.168.1] - 2026-12-07

### Geändert

- Plan-Editor: der Knopf, der das Zeichnen einer Form abschliesst, heisst nicht mehr "Fertig" mit Haken, sondern zeigt eine Diskette mit "Anlegen" für einen neuen Bereich oder eine neue Zone und "Übernehmen" bei "Neu zeichnen". Der Hinweis zum Zeichnen einer freien Form nennt denselben Knopf. Gespeichert wird der Plan wie bisher erst mit "Speichern".
- Plan-Editor am Computer: die Zoomleiste ("−", Zoomwert, "+", "Ganzen Plan einpassen", "Ansicht festlegen") und der Hinweis zu Strg + Mausrad stehen jetzt in einer Zeile unter der Fläche des Plans statt auf dem Plan, wo sie Griffe und die Grösse beim Ziehen verdeckten.
- Plan-Editor: "Platzieren" holt in der Seitenleiste den Reiter "Sensoren" mit der Ablage nach vorn; eine gewählte Zone oder ein gewählter Bereich ist danach nicht mehr gewählt, wie beim Wechsel auf diesen Reiter.

### Behoben

- Plan-Editor: das Plus zwischen zwei Ecken einer freien Form sass je nach Schrift des Systems leicht neben der Mitte seines Kreises. Es ist jetzt gezeichnet statt ein Schriftzeichen und sitzt genau in der Mitte.

## [1.168.0] - 2026-12-07

### Geändert

- Plan der Übersicht: "Plan bearbeiten" steht nicht mehr oben rechts neben dem Schloss, sondern unten rechts in der Karte des Plans, als eckiger Knopf mit Text wie "Voreinstellungen". Am Computer rechts neben der Legende in derselben Zeile, am Handy in einer eigenen Zeile unter der Legende über die ganze Breite. Oben rechts steht nur noch das Schloss, neben den Stockwerken erscheint bei offenem Schloss nur die Diskette.

## [1.167.0] - 2026-12-07

### Geändert

- Plan-Editor: der Knopf neben den Stockwerken ist kein runder Stift mehr, sondern ein eckiger Knopf mit dem Symbol der Stockwerke und Text, "Stockwerke verwalten" (am Handy "Stockwerke"), wie "Voreinstellungen". Er öffnet wie bisher das Fenster "Stockwerke verwalten"; im Editor gibt es keinen zweiten Stift mehr (der runde Stift des Plans öffnet den Editor). Am Computer fällt die Kachel mit den Ebenen vor der Leiste weg, das Symbol steht jetzt im Knopf. Am Handy steht der Knopf neben den Stockwerken, wenn er Platz hat, sonst in einer eigenen Zeile darunter.

## [1.166.0] - 2026-12-06

### Hinzugefügt

- Plan-Editor: jeder Bereich und jede Zone lässt sich als "Rechteck" oder als "Freie Form" bearbeiten. Als Rechteck liegt ein gestrichelter Rahmen mit acht eckigen Griffen um die ganze Form: ein Griff an der Ecke zieht in beide Richtungen, einer an der Kante in eine; die ganze Form wird grösser oder kleiner, alle Kanten bleiben parallel, auch bei einer freien Form (die Sensoren bleiben an ihrem Platz, ein von Hand gesetzter Name wandert mit). Beim Ziehen steht die Grösse am Griff. Als freie Form hat jede Ecke ihren runden Griff, ein Plus zwischen zwei Ecken fügt eine neue ein, wie bisher.
- Vorgewählt ist, wie die Form gezeichnet wurde: neue Formen merken es sich (gespeichert mit dem Plan und im Backup), ältere Formen mit vier geraden Ecken öffnen als Rechteck, alle anderen als freie Form. Umschalten ändert nur, wie man bearbeitet, nie die Form selbst; "Neu zeichnen" merkt die neue Art.

### Geändert

- Plan-Editor: drei Werkzeuge "Verschieben", "Platzieren" und "Zeichnen" statt vier. Eine zweite Leiste erscheint nur, wenn sie gebraucht wird: beim Zeichnen mit der Form ("Rechteck" oder "Freie Form", "Zeichnen" merkt die letzte), bei einem mit "Verschieben" gewählten Bereich oder einer Zone mit der Art, sie zu bearbeiten. Am Handy steht sie linksbündig unter den Werkzeugen mit eigenem Abstand, am Computer eingerückt direkt unter ihrem Werkzeug.
- "Freie Form" ersetzt überall "Vieleck".

### Behoben

- Plan-Editor am Computer: auf einer schmalen Fläche (etwa in einem Fenster von rund 1200 Pixel Breite) verdeckte der Hinweis "Strg + Mausrad: Zoom …" die Zahl des Zooms. Passen beide nicht nebeneinander, steht der Hinweis jetzt über der Zoomleiste.

## [1.165.1] - 2026-12-06

Nicht veröffentlicht; enthalten in 1.166.0.

### Geändert

- Plan-Editor am Handy, Reiter "Planbild": die beiden Knöpfe zum Drehen stehen nebeneinander ("90° links", "90° rechts"; der volle Name bleibt als Tooltip), "Zurücksetzen" darunter, halb so breit.

## [1.165.0] - 2026-12-06

### Hinzugefügt

- Fenster Selbsttest: die Kachel der Empfangsprüfung zeigt die überwachten Empfängergruppen, je eine Zeile mit Ampelpunkt (grün: alle Handys haben bestätigt, rot: mindestens ein Handy ohne Bestätigung, orange: Prüfung läuft, grau: nicht prüfbar), den Handys mit Bestätigung von den prüfbaren und der Zeit des letzten Signals (die jüngste Bestätigung eines ihrer Handys).

### Geändert

- Fenster Selbsttest: "Was prüft der Selbsttest?" steht zuoberst, über dem Ergebnis; die Kachel der Empfangsprüfung folgt nach dem Ergebnis.
- Plan-Editor: die Steuerknöpfe "90° nach links", "90° nach rechts", "Zurücksetzen" (Planbild) und "Raster" (Steuerkreuz) sind eckig mit dem Symbol in einer Kachel wie "Voreinstellungen", statt wie Filterpillen auszusehen; "Raster" zeigt "an" mit Rahmen und Kachel in der Akzentfarbe. Am Handy stehen die drei Knöpfe des Planbilds gleich breit untereinander.

### Behoben

- Plan-Editor: das Löschen eines Bereichs oder einer Zone (in der Liste, in der Seitenleiste und in ihrem Fenster), das Löschen eines Stockwerks und das Entfernen eines Sensors vom Plan (Knopf und Entf-Taste) fragen jetzt zuerst, wie überall; auch bei einem leeren Stockwerk, und der Text nennt, was gelöscht wird. Bisher verschwanden Bereiche, Zonen und Sensoren sofort.

## [1.164.1] - 2026-12-06

### Geändert

- Plan-Editor am Computer: die Werkzeuge in der Leiste links zeigen wie am Handy ihren Namen unter dem Symbol; die Linie unter dem letzten Werkzeug ist weg.
- Texte sprechen nur noch von "Backup", nicht mehr von "Alarmageddon-Backup" (Titel der Fenster, Rückfragen und die Meldung eines gescheiterten automatischen Backups).

### Behoben

- Fenster "Ansicht", Kapitel "Namen": die Symbole der beiden Schalter bleiben am Handy klein und quadratisch (sie waren in die Breite gezogen).
- Plan-Editor unter 1200 Pixel Breite: die Reiter der Seitenleiste zeigen das Symbol über dem Namen; bisher wurden die Namen abgeschnitten.
- Reiterleisten in mehreren Zeilen (zum Beispiel die Modi am Handy in zwei Reihen): die gegriffene Kapsel folgt dem Finger jetzt in jede Richtung, auch nach unten, oben und schräg, und gewählt wird der Reiter unter ihr (unterwegs behält sie ihre Grösse, ein breiter Reiter dazwischen lässt sie nicht mehr stecken). Bisher ging sie nur nach links und rechts. In Leisten mit einer Zeile scrollt eine Bewegung, die zuerst nach oben oder unten geht, weiter die Seite.
- Plan-Editor: das Werkzeug "Verschieben" zeigt Pfeile in vier Richtungen statt eines Mauszeigers (auch in der Leiste am Computer).

## [1.164.0] - 2026-12-06

### Hinzugefügt

- Reiterleisten: in jeder Leiste mit Reitern (Übersicht, Protokoll und Konfiguration, die Reiter darunter, die Darstellung der Übersicht, die Leisten in Fenstern und im Plan-Editor) lässt sich der gewählte Reiter mit dem Finger greifen und hinüberziehen. Die Kapsel folgt dem Finger, der Reiter darunter leuchtet, und beim Loslassen ist er gewählt und die Kapsel federt an ihren Platz. Ein Tipp wählt weiterhin; geht der Finger zuerst nach oben oder unten, scrollt die Seite; mit der Maus wird nicht gezogen.

### Geändert

- Plan-Editor am Handy: die Werkzeuge tragen ihre Namen (Symbol oben, Name darunter).
- Plan-Editor: "Stockwerk hinzufügen" ist jetzt der letzte Knopf der Stockwerk-Leiste, ein rundes Plus in der Akzentfarbe nach einem feinen Trennstrich, statt des gestrichelten Kreises neben der Leiste.

## [1.163.0] - 2026-12-06

Nicht veröffentlicht; enthalten in 1.164.0.

### Hinzugefügt

- Einrichtungsassistent, Schritt "Sensoren": auch die Schlösser des Hauses lassen sich dort wählen (Pille "Schlösser", nur wenn es welche gibt). Jede Zeile sagt "Schloss · nur Anzeige", ein Hinweis darunter erklärt es: ein gewähltes Schloss kommt in die Liste der Schlösser der Anlage wie unter Konfiguration › Sensoren, nie in die Zuordnung zu den Modi, und löst nie einen Alarm aus.

### Geändert

- Überwachung: der Knopf "Alle aufklappen" / "Alle zuklappen" sieht nicht mehr aus wie eine Filterpille. Er ist eckig wie "Voreinstellungen" mit dem Symbol in einer Kachel, und das Symbol folgt dem Zustand (Pfeile auseinander zum Aufklappen, zueinander zum Zuklappen).
- Fenster "Ansicht", Kapitel "Namen": "Anzeigenamen verwenden" und "Gerätename vor dem Sensornamen" beginnen jetzt wie jede Einstellungszeile mit einem Symbol (Etikett und Chip, in der Akzentfarbe, solange der Schalter an ist).

### Behoben

- Plan, Wischen zwischen Stockwerken: am ersten oder letzten Stockwerk konnte ein schnelles Wischen über das Ende hinaus den Plan aus dem Bild werfen (besonders, wenn das Handy die Berührung abbrach). Die Feder geht jetzt nie weiter hinaus als das Gummiband und nur wenig über die Mitte.

## [1.162.1] - 2026-12-06

Nicht veröffentlicht; enthalten in 1.163.0.

### Behoben

- Fenster der Backups: die Knöpfe "Exportieren" und "Importieren" trugen Winkel, die im Panel sonst "Menü aufklappen" oder "verschieben" bedeuten. Jetzt tragen sie Datei-Pfeile, im ganzen Panel gleich: was hinausgeht, zeigt vom Strich weg ("Exportieren", "Herunterladen" in jeder Zeile der Backups, "Als CSV exportieren" im Protokoll), was hereinkommt, zeigt auf den Strich ("Importieren", Datei wählen für einen eigenen Ton oder ein Planbild).
- Rückfragen: der Fokusring eines roten Knopfs (Löschen, Entfernen) ist ebenfalls rot, nicht mehr in der Akzentfarbe.
- Einrichtungsassistent, "Später": die drei Knöpfe tragen nur noch ihren Text; die kleinen Zusatzzeilen passten nicht ins schmale Fenster (die Erklärung steht im Text darüber).

## [1.162.0] - 2026-12-06

### Geändert

- Plan, Wischen zwischen Stockwerken: der Plan geht jetzt nach wenigen Pixeln weich anlaufend mit dem Finger mit; das Nachbarstockwerk schiebt sich von der Seite herein, die Kapsel der Stockwerk-Leiste wandert mit, das Ziel leuchtet auf, sobald weit genug gewischt ist. Beim Loslassen federt alles ins neue Stockwerk hinüber oder zurück und nimmt den Schwung des Fingers mit. Neben dem kräftigen Wischen (30 % der Breite in höchstens 0,8 s) wechselt jetzt auch ein schnelles, kürzeres Wischen (ab 18 %). Am ersten und letzten Stockwerk gibt der Plan nur wenig nach und federt zurück. Wie bisher nie beim Scrollen, mit der Maus, mit zwei Fingern, bei offenem Schloss oder im Editor.

## [1.161.0] - 2026-12-06

### Hinzugefügt

- Plan: bei geschlossenem Schloss wechselt ein kräftiges waagrechtes Wischen mit einem Finger das Stockwerk (nach links das nächste, nach rechts das vorige, kein Umlauf); das neue Stockwerk gleitet herein. Kurze, langsame, schräge und senkrechte Bewegungen wechseln nie, so wechselt Scrollen nicht aus Versehen das Stockwerk; nicht mit der Maus, mit zwei Fingern, bei offenem Schloss oder im Editor.

## [1.160.1] - 2026-12-06

Nicht veröffentlicht; enthalten in 1.161.0.

### Geändert

- Die Fenster mit Listen (Routinen, eigene Töne, Codes, HealthCheck-Dienste, Empfängergruppen, Backups) und ihre Formulare sind am Computer wieder so breit wie vor 1.160.0 (880 px, wie jedes Fenster); nur kleine Fenster wie Rückfragen bleiben klein. Routinen: "Gilt in" hat keine eigene Spalte mehr, es steht klein unter "Dann" (für fünf Spalten und vier Knöpfe reicht der Platz nicht).
- HealthCheck-Dienste: die Uhrzeit des letzten erfolgreichen Signals bricht nie mitten durch ("02:21:05 PM").
- Routinen: der Papierkorb fragt zuerst nach, im selben kleinen Fenster wie jede Rückfrage ("Routine löschen?"); bis jetzt verschwand die Routine sofort aus der Liste (weg war sie erst mit dem Speichern).
- Sensoren: "Aus der Liste entfernen" (im Sensor-Blatt und am Papierkorb der Tabelle) fragt zuerst nach ("Sensor entfernen?", roter Knopf "Entfernen", nie "Löschen": der Sensor bleibt in Home Assistant). Der Knopf im Blatt steht links und ist nur so breit wie sein Text, nicht mehr über die ganze Breite.

## [1.160.0] - 2026-12-06

### Geändert

- Jedes Fenster mit einer Liste ist jetzt eine sortierbare Tabelle, oben die Suche, die runden Knöpfe wie bisher (Mockup `listen-tabelle-v1`). Routinen: Spalten Aktiv (Schalter), Name, Wann, Dann und Gilt in; Warnungen stehen unter dem Namen. Eigene Töne: Spalten Ton, Länge, Grösse und Verwendet. Backups: die Grösse hat eine eigene Spalte. Am Computer sind alle diese Fenster gleich breit (1040 px), damit Tabelle und alle Knöpfe Platz haben; die Formulare der Codes, Empfängergruppen und HealthCheck-Dienste sind so breit wie ihre Liste. Auf dem Handy stehen die wichtigsten Spalten in einer Zeile und die Knöpfe in einer Zeile darunter, wie bisher bei den Backups; auch dort sortieren die Spaltenköpfe.
- HealthCheck-Dienste: die Liste zeigt statt der URL das letzte erfolgreiche Signal mit Zeitpunkt (die URL steht im Formular und bleibt durchsuchbar). Auf dem Handy sortieren die Spalten Dienst und Status im Kopf; die Auswahl "Sortieren nach" gibt es nicht mehr.
- Empfängergruppen: auf dem Handy zeigt die Spalte Mitglieder nur ihre Zahl statt der Pillen, die die Zeilen sehr hoch machten.

## [1.159.1] - 2026-12-06

Nicht veröffentlicht; enthalten in 1.160.0.

### Behoben

- Grafik eines Vorfalls: Beschriftungen überdecken sich nicht mehr. Die Schilder "Grenze" und "In Ordnung" stehen über und unter ihrer Linie, wenn die beiden Linien dicht beieinander liegen (bisher rückte "In Ordnung" nach links und lief in "Grenze"). Jede Uhrzeit auf der Zeitachse steht an ihrer Linie: Beginn, Ende und Wechsel der Grenze stehen links und rechts nebeneinander, wenn sie dicht beieinander liegen, das Ende am rechten Rand endet an seiner Linie (bisher wurde es davon weggeschoben). Ein Wert der Achse, der breiter ist als sein Rand ("2.000 ppm" am Handy), macht den Rand breiter, statt in die Grafik zu ragen; die Marke "Vorfall … bis …" überdeckt nie einen Wert. Die Beschriftungen werden nach dem Zeichnen gemessen und bei einer anderen Breite neu gelegt (Handy drehen, Fenstergrösse). Haben drei Uhrzeiten nebeneinander keinen Platz, fällt der Wechsel der Grenze auf der Achse weg (die Legende nennt ihn weiter). Ein Schild, das breiter ist als die Grafik (schmales Handy), bricht auf zwei Zeilen um, statt über die Werte der Achse zu laufen.

## [1.159.0] - 2026-12-06

### Geändert

- Überwachung: in einer Regel, deren Sensoren mit "oder" verknüpft sind, hält ein nicht erreichbarer Sensor das Ende nur noch auf, wenn er selbst ausgelöst hat. Bisher hielt jeder nicht erreichbare Sensor der Regel sie offen, so lief eine CO2-Regel mit mehreren Räumen wegen eines dauerhaft ausgefallenen Sensors immer weiter, obwohl alle anderen Räume in Ordnung waren. Fällt der Sensor aus, der ausgelöst hat, meldet die Regel weiter nie "wieder in Ordnung"; Regeln mit "und" bleiben wie bisher.

## [1.158.0] - 2026-12-06

### Geändert

- Plan: ein Sensor, der von der Wartungsmeldung "Sensor nicht erreichbar" ausgenommen ist, behält seine rot gestrichelte Marke mit "!", aber gedämpft in blassem Rot, damit er weniger Gewicht hat als ein Sensor, der gemeldet wird. Ebenso die orange Batterie-Marke eines Sensors, der von "Batterie schwach" ausgenommen ist.

## [1.157.0] - 2026-12-06

Enthält die Änderungen aus 1.156.2.

### Geändert

- Jede Rückfrage im Panel ist jetzt dasselbe kleine Fenster in der Mitte, auch am Handy; der Hintergrund bleibt sichtbar (Mockup `loeschen-bestaetigung-v1`, Variante B). Oben ein Symbol im Kreis (rot beim Löschen, sonst orange), darunter Titel und Text mit dem Namen in Fett, "Abbrechen" links. Abbrechen, Escape oder ein Tipp neben das Fenster schliessen es. Bisher erschien eine Rückfrage je nach Stelle als Blatt von unten, als Fenster über den ganzen Bildschirm oder als schmales Fenster.
- Löschen fragt überall gleich, der Knopf heisst immer "Löschen" und ist rot: Aktionen, Gruppen, Regeln und Schritte der Überwachung, Vorfälle, Alarme, Backups (bisher mit grünem Knopf), Codes, Empfängergruppen, HealthCheck-Dienste, eigene Töne und Stockwerke. Die Titel heissen "… löschen?" statt "… entfernen?". Die Rückfrage zum Backup nennt das Backup.
- "Änderungen verwerfen?" und die Rückfragen des Einrichtungsassistenten nutzen dasselbe Fenster.
- Protokoll, Knöpfe unter einem Vorfall am Handy: "Löschen" steht jetzt links unter "Gelesen"/"Ungelesen" (bei nur zwei Knöpfen, wie beim Alarm, daneben).
- Empfängergruppen: eine Gruppe von Home Assistant zeigt den Papierkorb ausgegraut (sie lässt sich hier nicht löschen, der Tooltip sagt es); bisher blieb sein Platz leer.

## [1.156.2] - 2026-12-06

Nicht veröffentlicht; enthalten in 1.157.0.

### Geändert

- Protokoll, Knöpfe unter einem Vorfall und einem Alarm am Handy: zwei gleich breite Spalten, "Löschen" rechts und nur so breit wie eine Spalte. Der Knopf für gelesen/ungelesen heisst dort nur "Ungelesen" oder "Gelesen" (der volle Text bleibt für Vorlesen und als Tooltip); am Computer ändert sich nichts.

## [1.156.1] - 2026-12-05

### Behoben

- Protokoll › Überwachung: beendet eine geänderte Grenze den laufenden Vorfall (der Wert liegt nicht mehr jenseits der neuen Grenze), trägt der Vorfall die Änderung jetzt ebenfalls: die Grafik zeigt die neue Grenze mit der grauen Marke zur Zeit der Änderung. Bisher endete er mit der alten Grenze und ohne Marke.
- Plan: der runde Knopf mit der Diskette neben den Stockwerken ist jetzt so gross wie Schloss und Stift (44 px).
- Fusszeile der Aktionen, der Überwachung und des Plan-Editors: "Rückgängig" und "Wiederholen" springen nicht mehr seitlich, wenn aus "Keine Änderungen" "1 Änderung" wird; der Text daneben nimmt immer den Platz seiner längsten Form ein.

## [1.156.0] - 2026-12-05

Enthält die Änderungen aus 1.155.0.

### Hinzugefügt

- Protokoll › Überwachung: ändert man bei einer laufenden Regel die Grenze, die Art der Grenze oder die Rückkehr-Spanne, übernimmt der laufende Vorfall die neuen Werte mit Uhrzeit. Die Grafik zeichnet Grenze, "In Ordnung" und Pufferzone abschnittsweise (bis zur Änderung der alte Wert, danach der neue), auf der Zeitachse steht eine graue Marke mit der Uhrzeit der Änderung, die Schilder nennen den geltenden Wert, und die Angabe "Grenze" trägt "(geändert HH:MM)". Bisher behielt der Vorfall die Werte vom Auslösen. Ältere Vorfälle sehen aus wie bisher.

### Behoben

- Grafik eines Vorfalls am Handy: eine lange Uhrzeit der Zeitachse (zum Beispiel "09:10 PM") ragte rechts über den Rand.

## [1.155.0] - 2026-12-05

Nicht veröffentlicht; enthalten in 1.156.0.

### Hinzugefügt

- Aktionen und Überwachung: Knopf "Wiederholen" neben "Rückgängig" in der Fusszeile, wie im Plan-Editor. Er nimmt ein Rückgängig wieder zurück, bis zur nächsten eigenen Änderung.
- Überwachung: Löschen einer Regel oder eines Schritts fragt zuerst nach, wie bei den Aktionen. Weg ist sie erst mit "Speichern".
- Einrichtungsassistent, "Weitere Funktionen": "Plan" zuoberst. Der Pfeil schliesst den Assistenten, zeigt die Übersicht als Plan und öffnet den Editor.

### Geändert

- Plan: Schloss und Stift sind gleich gross und haben denselben Abstand wie die übrigen runden Knöpfe (44 Pixel, am Handy 14 Pixel Abstand).

### Behoben

- Grafik eines Vorfalls am Handy: die Werte der Achse links waren abgeschnitten. Sie stehen jetzt in einem eigenen Rand; die Uhrzeit des Endes ragt nicht mehr aus der Grafik, und ein Wert direkt auf der Zeitachse trägt keine Beschriftung mehr, die unter der Uhrzeit des Beginns lag.
- Knöpfe unter einem Vorfall am Handy: der Text brach auf drei Zeilen um. Die Knöpfe teilen sich jetzt die Breite, der Text bleibt einzeilig.

## [1.154.0] - 2026-12-05

Enthält die Änderungen aus 1.151.0, 1.152.0 und 1.153.0.

### Hinzugefügt

- Überwachung: Knopf "Rückgängig" in der Fusszeile neben der Anzahl der Änderungen, wie bei den Aktionen.

### Geändert

- Plan-Editor: "Rückgängig" und "Wiederholen" stehen in der Fusszeile neben der Anzahl der Änderungen statt in der Werkzeugleiste. Am Handy stehen "Abbrechen" und "Speichern" gleich breit in einer eigenen Zeile.

### Behoben

- Konfiguration › Meldungen war am Handy seit 1.153.0 einige Pixel zu breit (eine Regel der neuen Fusszeile galt für alle Fusszeilen).

## [1.153.0] - 2026-12-05

Nicht veröffentlicht; enthalten in 1.154.0.

### Hinzugefügt

- Aktionen: Löschen einer Aktion oder Gruppe fragt zuerst nach ("Aktion entfernen?"). Weg ist sie wie bisher erst mit "Speichern".
- Aktionen: Knopf "Rückgängig" in der Fusszeile neben der Anzahl der Änderungen. Jeder Druck nimmt die letzte übernommene Änderung zurück, auch in Gruppen und an den festen Meldungen, Schritt für Schritt bis zum gespeicherten Stand. Nach "Speichern" oder "Abbrechen" ist nichts mehr zurückzunehmen.

### Geändert

- Fusszeile der Aktionen am Handy: die Anzahl der Änderungen wird nie mehr überdeckt, "Abbrechen" und "Speichern" stehen gleich breit in einer eigenen Zeile.

## [1.152.0] - 2026-12-05

Nicht veröffentlicht; enthalten in 1.154.0.

### Hinzugefügt

- Konfiguration › Anlage › "Allgemein": Schalter "Plan auf dem Dashboard für alle Benutzer zeigen" unter der Akzentfarbe. Eingeschaltet und gespeichert, sehen auch Personen ohne Administratorrechte den Plan dieser Anlage in der Karte "Alarmageddon: Plan", nur zum Ansehen. Standard aus.

## [1.151.0] - 2026-12-05

Nicht veröffentlicht; enthalten in 1.154.0.

### Hinzugefügt

- Dashboard-Karte "Alarmageddon: Plan": zeigt den Plan einer Anlage zum Ansehen, mit der Leiste der Stockwerke, dem Schloss (entsperrt zoomen und verschieben, die Ansicht lässt sich je Gerät merken) und dem Mini-Fenster je Sensor. Nichts lässt sich darin einstellen, kein Knopf führt ins Seitenpanel. Die Karte hat eine Mindestgrösse, damit der Plan erkennbar bleibt. Administratoren sehen den Plan immer; für andere Personen muss er je Anlage freigegeben sein (Standard aus).
- Backups: die Liste nennt unter dem Datum die Grösse jedes Backups, mit den Tönen und Planbildern, die es enthält.

### Geändert

- Mini-Fenster eines Sensors auf dem Plan: "Letzte Änderung" und "Aktualisiert" zeigen heute nur die Uhrzeit, sonst Datum und Uhrzeit (in einem früheren Jahr mit Jahr). Bisher stand bei älteren Zeiten nur das Datum.

## [1.150.0] - 2026-12-05

Enthält die Änderungen aus 1.149.0.

### Hinzugefügt

- Backup mit Verlauf: eigene, automatische und heruntergeladene Backups enthalten neu die Statistik der Sensoren und den Empfangsverlauf (rund 30 Tage, so lange bewahrt Alarmageddon sie auf) und das Protokoll der HealthCheck-Dienste (bis ein Jahr). Eigene und automatische Backups enthalten dasselbe. Beim Wiederherstellen kommt nur dazu, was fehlt: die Zeit seit dem Backup bleibt, wie sie ist, nichts wird ersetzt oder gelöscht. Der Schalter heisst neu "Protokoll, Alarme und Verlauf auch dazunehmen". Ein Backup, das älter ist als 30 Tage, bringt keine Statistik der Sensoren mehr zurück; bei einer neuen Anlage fehlt die Zeit zwischen Backup und heute.
- Plan, Fenster "Stockwerk bearbeiten": zehn weitere Symbole (Dach, Auto, Schlafen, Küche, Büro, Baum, Garten, Sport, Hobby, Werkstatt), neu 24 zur Auswahl.

### Geändert

- Jedes Backup liegt in einer eigenen Datei statt alle in einer; Planbilder und eigene Töne liegen einmal da, auch wenn mehrere Backups sie enthalten. Erstellen, Auflisten und Löschen bleiben damit schnell, auch mit Verlauf. Die bisherige Ablage wird beim ersten Start einmal umgestellt und erst entfernt, wenn jedes Backup an seinem neuen Platz nachgelesen ist. Ein heruntergeladenes Backup ist weiterhin eine einzige Datei, und ältere Dateien lassen sich weiter importieren.

## [1.149.0] - 2026-12-05

Nicht veröffentlicht; enthalten in 1.150.0.

### Hinzugefügt

- Schlösser als reine Anzeige: "Sensoren hinzufügen" (Konfiguration › Sensoren) hat die neue Pille "Schlösser". Ein Schloss, das einer Anlage hinzugefügt ist, steht in der Übersicht (Liste und Karten), in der Sensortabelle und lässt sich wie jeder Sensor auf dem Plan platzieren. Es zeigt "verriegelt", "entriegelt", "offen" oder "klemmt"; entriegelt steht in der Akzentfarbe wie eine offene Tür, klemmt und nicht erreichbar als Störung. Ein Schloss löst nie einen Alarm aus, gehört nie zu einer Zone, hält nie das Scharfschalten auf, und Alarmageddon bedient es nie.
- Das Schloss trägt das Symbol, das für "Ansicht sperren" des Plans gezeichnet wurde, mit geschlossenem oder offenem Bügel. Auf dem Plan bewegt sich der Bügel kurz, wenn der Zustand wirklich wechselt.
- Sensoransicht eines Schlosses: Zustand mit "seit", Verlauf über die Zeit mit der Liste der Ereignisse, Batterie und Empfang, wo vorhanden, und ein Anzeigename wie bei jedem Sensor.
- Überwachung, Editor einer Regel: ein neuer Knopf "Schloss" bietet nur die Schlösser an, die dieser Anlage hinzugefügt sind (mehrere lassen sich auf einmal ankreuzen). Unter "Gerätezustand" werden Schlösser nicht mehr angeboten; bestehende Regeln mit einem Schloss bleiben gültig.
- Schlösser zählen für die Wartungsmeldungen "Batterie schwach" und "Sensor nicht erreichbar" und lassen sich dort wie jeder Sensor ausschliessen. Die Liste der Schlösser gehört zum Backup.

## [1.148.0] - 2026-12-05

Enthält die Änderungen aus 1.147.1.

### Hinzugefügt

- Grafik eines Vorfalls (Protokoll › Überwachung): eine grüne gestrichelte Linie "In Ordnung: 13 °C oder tiefer" zeigt, ab welchem Wert der Vorfall endet (die Grenze, um die Rückkehr-Spanne der Regel versetzt), die Pufferzone zwischen ihr und der Grenze ist leicht hinterlegt. Der Beginn des Vorfalls ist eine senkrechte orange Linie mit der genauen Uhrzeit auf der Zeitachse; ein beendeter Vorfall hat eine grüne Linie mit der Uhrzeit seines Endes. Vorfälle aus der Zeit vor dieser Version kennen die Rückkehr-Spanne nicht und zeigen wie bisher nur die Grenze.

### Geändert

- Grafik eines Vorfalls: die Linie ist orange, solange der Vorfall läuft (auch in der Pufferzone unter der Grenze), nicht mehr nur, solange der Wert jenseits der Grenze liegt; die rote Fläche jenseits der Grenze entfällt. Die Legende nennt "im Vorfall", "Wieder in Ordnung" und "Pufferzone".
- Plan: die Legende nennt "Batterie schwach" und "Nicht erreichbar" statt "Wartung: Batterie schwach" und "Störung: nicht erreichbar".

## [1.147.1] - 2026-12-05

Nicht veröffentlicht; enthalten in 1.148.0.

### Geändert

- Plan: die Legende nennt "Batterie schwach" und "Nicht erreichbar" statt "Wartung: Batterie schwach" und "Störung: nicht erreichbar".

## [1.147.0] - 2026-12-05

Enthält die Änderungen aus 1.146.1.

### Hinzugefügt

- Meldungen: die Karten "Batterie schwach" und "Sensor nicht erreichbar" zeigen jetzt die Zahl der Ausnahmen als Pille links vom Play-Knopf: "Keine Ausnahmen", "1 Ausnahme" oder "3 Ausnahmen" (orange hervorgehoben, sobald es welche gibt). So sieht man auf einen Blick, dass es Ausnahmen gibt und ob welche gesetzt sind. Ein Tipp auf die Pille öffnet die Ausnahmen dieser Meldung. Die Kurzfassung der Karte nennt die Zahl nicht mehr zusätzlich.

### Geändert

- Fenster einer Meldung: die Knöpfe "Ausnahmen bearbeiten" und "Testmeldung senden" sind jetzt gleich gross, in beiden Sprachen; am Handy beginnt "Testmeldung senden" in der Flucht des Inhalts der Karten darüber.

## [1.146.1] - 2026-12-05

Nicht veröffentlicht; enthalten in 1.147.0.

### Geändert

- Fenster einer Meldung: die Knöpfe "Ausnahmen bearbeiten" und "Testmeldung senden" sind jetzt gleich gross, in beiden Sprachen; am Handy beginnt "Testmeldung senden" in der Flucht des Inhalts der Karten darüber.

## [1.146.0] - 2026-12-05

### Hinzugefügt

- Ausnahmen für die Wartungsmeldungen "Batterie schwach" und "Sensor nicht erreichbar": das Fenster jeder der zwei Meldungen (Konfiguration › Meldungen, Stift) hat einen neuen Abschnitt "Ausnahmen" mit dem Knopf "Ausnahmen bearbeiten". Er öffnet ein zweites Fenster mit allen Sensoren aller Anlagen in einer Liste, mit Suche und den gewohnten Filter-Pillen; angekreuzte Sensoren sind ausgeschlossen, sie stehen oben unter "Ausgeschlossen", und "Nur ausgeschlossene" zeigt nur sie. Ein ausgeschlossener Sensor bekommt diese Meldung nicht und zählt dafür nicht als Problem (Statuskachel der Übersicht, Statusentität, Dashboard-Karte); in der Übersicht bleibt sein Zustand sichtbar, Alarm und Störungsmeldungen sind nicht betroffen. Die zwei Listen sind unabhängig, gelten für alle Anlagen und Modi, werden wie jede Einstellung einer Meldung mit "Speichern" auf der Seite gespeichert und gehören zum Backup. Für "Batterie schwach" bietet die Liste nur Sensoren mit Batterie an.
- Sensoransicht: ein Sensor, der von einer der zwei Meldungen ausgeschlossen ist, trägt unter seinem Namen eine orange Pille "Keine Meldung: Batterie schwach" oder "Keine Meldung: Sensor nicht erreichbar". Ein Tipp darauf öffnet die Ausnahmen dieser Meldung.
- Vorfall der Überwachung (Protokoll › Überwachung): die Grafik eines Vorfalls hat die Reiter "Vorfall", "1 Std.", "3 Std.", "24 Std." und "7 Tage". "Vorfall" zeigt die Werte, die der Vorfall festgehalten hat; die anderen Zeiträume zeigen den Verlauf des Sensors aus Home Assistant bis zum Ende des Vorfalls (bei einem laufenden bis jetzt), so lässt sich der Vorfall mit dem gewohnten Verhalten des Sensors vergleichen.

### Geändert

- Grafik eines Vorfalls: eine Zeitachse mit Uhrzeiten (bei längeren Zeiträumen mit dem Tag), eine Werteachse mit Einheit, die Grenze als rote gestrichelte Linie mit Beschriftung ("Grenze: über 8 °C"), die Fläche jenseits der Grenze getönt, der Vorfall selbst als hinterlegtes Band mit Fähnchen ("Vorfall seit 22:25"), die Linie orange, solange sie jenseits der Grenze liegt, und eine Legende. Während ein anderer Zeitraum lädt, bleibt die bisherige Grafik gedimmt mit den Ladepunkten stehen.
- Plan, kleines Sensorfenster: ein Tipp auf eine Regel der Überwachung, die "ausgelöst" ist, führt jetzt zu ihrem laufenden Vorfall im Protokoll (Protokoll › Überwachung, aufgeklappt, im Bild und kurz markiert) statt zu den Einstellungen der Regel. Regeln im Zustand "in Ordnung" oder "aus" öffnen wie bisher die Regel, ebenso eine ausgelöste Regel, bei der "Als Vorfall festhalten" aus ist. Gibt es keinen laufenden Vorfall, sagt es eine Meldung und bietet "Regel öffnen" an.
- Überwachung, Editor einer Regel: beim Hinzufügen einer Bedingung "Messwert" oder "Gerätezustand" ist das Auswahlfenster jetzt eine Liste zum Ankreuzen. Mehrere Sensoren lassen sich auf einmal wählen; "Hinzufügen (N)" legt für jeden eine eigene Bedingung an, in der Reihenfolge des Ankreuzens (in einer Gruppe landen sie in der Gruppe). Eine Regel fasst höchstens 10 Bedingungen: ist das erreicht, lässt sich nichts mehr ankreuzen, und ein Hinweis sagt es. Den Sensor einer bestehenden Bedingung ändert wie bisher ein Tipp.

## [1.145.0] - 2026-12-05

Enthält die Änderungen aus 1.144.0. Ergebnisse einer Durchsicht des ganzen Ablaufs der Aktionen.

### Geändert

- Aktions-Gruppe mit "Dauer" oder "bis deaktiviert": ein Schritt, der gleichzeitig läuft und beim Beginn der nächsten Runde noch läuft, startet jetzt direkt nach seinem Ende wieder, statt in dieser Runde auszufallen. Ein Ton, der so lang ist wie die Runde (oder etwas länger), wiederholt sich damit lückenlos; vorher spielte er nur jede zweite Runde. Nie zwei Kopien zugleich, höchstens eine ist vorgemerkt, und nach dem Ende der Gruppe startet nichts mehr. Ein Ton "bis zum Deaktivieren" spielt weiterhin einmal; eine Gruppe mit Anzahl bleibt, wie sie ist.
- Eine Aktions-Gruppe mit Anzahl oder Dauer, die gleichzeitig läuft, macht nach einem Neustart von Home Assistant oder einem Neuladen mitten im Alarm weiter, mit ihren restlichen Runden oder ihrer restlichen Zeit. Vorher hörte sie auf; nur "bis deaktiviert" und Gruppen, auf die der Ablauf wartet, liefen weiter.
- Editor der Aktionen: eine Gruppe, in der nichts wartet, trägt einen orangen Hinweis, dass sie ihre Aktionen jede Sekunde wiederholt (und dass eine Meldung darin jede Sekunde hinausgeht), mit dem Knopf "Warten hinzufügen". Eine Gruppe, deren "Dauer" kürzer ist als eine Runde, trägt den Hinweis, dass sie einmal ganz durchläuft. Gesperrt wird nichts.
- "Ablauf" bei Rollladen, Ventil und Schloss: der Hinweis unter "Bis geöffnet", "Bis geschlossen" und "Bis verriegelt" sagt jetzt, dass gewartet wird, bis das Gerät den Befehl angenommen hat, nicht bis es am Ziel ist.
- Hinweis an einem Ton in einer Aktions-Gruppe, der länger läuft als eine Runde: er sagt jetzt, dass sich der Ton lückenlos wiederholt.

### Behoben

- Ein Ton mit Dauer, der gleichzeitig läuft und der Schritt ist, an dem der Ablauf stand (zum Beispiel der letzte Schritt), spielte nach einem Neustart von Home Assistant oder nach dem Speichern einer Einstellung mitten im Alarm seine ganze Dauer noch einmal, also länger als eingestellt. Er spielt jetzt nur noch seinen Rest, und nichts, wenn seine Zeit um ist.
- Protokoll: wurde die App wieder geöffnet, während das Protokoll zu sehen war (oder brach die Verbindung kurz ab), stand rund fünf Sekunden lang "Das hat nicht geklappt: Connection lost" anstelle des ganzen Protokolls da. Jetzt bleibt stehen, was geladen ist, die Abfrage geht gleich noch einmal hinaus, und beim Wiederöffnen der App lädt das Protokoll sofort nach. Ein echter Fehler des Servers wird weiterhin gezeigt, aber erst beim zweiten Mal hintereinander und nie anstelle geladener Einträge.

## [1.144.0] - 2026-12-05

Nicht veröffentlicht; enthalten in 1.145.0.

### Hinzugefügt

- Plan: solange das kleine Fenster eines Sensors offen ist, bleibt dieser Sensor vergrössert und trägt einen Ring in der Akzentfarbe, die übrigen Sensoren und Namen treten zurück (ein Sensor im Alarm wird nie abgeschwächt). So ist klar, welchen Sensor man getroffen hat, wenn mehrere dicht beieinander liegen, am Computer und am Handy.
- Plan: im kleinen Fenster eines Sensors steht jede Regel der Überwachung jetzt in der Farbe der Regel, mit demselben leichten Verlauf wie ihre Karte unter Konfiguration › Aktionen › Überwachung. Eine ausgelöste Regel behält ihren orangen Rand.

### Geändert

- Einrichtungsassistent, Schritt "Code": die zwei Hinweise unten sind jetzt ein Feld mit zwei Zeilen.
- Wortlaut: das Panel sagt jetzt, dass Codes "verschlüsselt" gespeichert werden, statt "als Hash" (Assistent und Konfiguration › Anlage › Codes pro Person). An der Ablage der Codes ändert sich nichts.

### Behoben

- "Gerät schalten" mit "Nach einer Zeit rückgängig machen": antwortete das Gerät später als nach 10 Sekunden oder meldete der Aufruf einen Fehler, wurde das Gerät nach der eingestellten Zeit nie zurückgeschaltet (es blieb an bis zum Deaktivieren, und nur mit "Rückgängig beim Deaktivieren"). Der Gegendienst wird jetzt auch in diesem Fall vorgemerkt: eine Steckdose mit Sirene geht nach der gewählten Zeit aus, auch wenn sie spät geantwortet hat. Der Schritt gilt weiter als gescheitert und hält den nächsten nie auf. "Umschalten" ist die Ausnahme: nach einem gescheiterten Aufruf ist nicht bekannt, ob das Gerät geschaltet hat, darum wird nicht ein zweites Mal umgeschaltet. Den Fehler gab es seit 1.37.0.

## [1.143.0] - 2026-12-05

Enthält die Änderungen aus 1.142.1.

### Geändert

- Editor der Aktionen: jeder Schritt wählt unter "Ablauf" in einer Reiterleiste mit Symbolen, worauf der Ablauf wartet, statt des Schalters "Warten, bis die Aktion beendet ist": "Gleichzeitig" (Standard) oder das Ende des Schritts ("Bis eingeschaltet" bei einem Gerät, "Bis der Ton endet" bei einem Ton, "Bis ausgeführt" bei Szene und eigenem Dienst, "Bis die Gruppe fertig ist" bei einer Gruppe). Die Pille auf der Karte nennt dieselben Worte. Wo sich nicht warten lässt (Ton bis zum Deaktivieren, Ton, der der Verzögerung folgt, Gruppe "bis deaktiviert"), ist nur "Gleichzeitig" wählbar. Gespeicherte Abläufe und ihr Verhalten ändern sich nicht.
- Jede Reiterleiste im Panel trägt jetzt an jedem Reiter ein Symbol (Leisten, deren Reiter reine Zahlen oder Zeiträume sind, bleiben, wie sie sind).
- Lautstärke: der Regler ist jetzt eine breite Spur mit Füllung in der Akzentfarbe und einem Lautsprecher-Symbol, das dem Pegel folgt, so hoch wie ein Schalter, rechts daneben ein Zahlfeld für den genauen Wert (0 bis 100 %). Er gilt bei Tönen (auch je Medienplayer), bei kritischen Meldungen und in den Regeln der Überwachung. Der Wert lässt sich neu in Schritten von 1 % einstellen.

## [1.142.1] - 2026-12-05

Nicht veröffentlicht; enthalten in 1.143.0.

### Geändert

- Editor der Aktionen: die Reiterleisten "Ablauf" (Gleichzeitig, Bis eingeschaltet, Bis ausgeschaltet) und "Wie lange wiederholen?" einer Aktions-Gruppe (Anzahl, Dauer, Bis deaktiviert) tragen an jedem Reiter ein Symbol; auf dem Handy steht das Symbol über dem Text.
- "Ablauf" bei "Gerät schalten" mit "Nach einer Zeit rückgängig machen": die erste Wahl heisst neu "Gleichzeitig" statt "Nebenher".

## [1.142.0] - 2026-12-04

Korrekturen aus einer Code-Review von 1.141.0, und Warten, bis ein Gerät zurückgeschaltet ist.

### Hinzugefügt

- "Gerät schalten" mit "Nach einer Zeit rückgängig machen" kann warten, bis das Gerät zurückgeschaltet ist ("Warten, bis zurückgeschaltet"); die Zeit zählt über Neuladen und Neustart, Deaktivieren schaltet sofort zurück.

### Geändert

- "Gerät schalten" mit "Nach einer Zeit rückgängig machen": statt des Schalters "Warten, bis die Aktion beendet ist" wählt eine Reiterleiste, worauf der Ablauf wartet (Nebenher, Bis eingeschaltet, Bis ausgeschaltet), und die Pille auf der Karte nennt genau, worauf gewartet wird; in einer Aktions-Gruppe trägt jede Aktion, die nebenher länger läuft als die kürzeste Runde, einen orangen Hinweis, was passieren wird, mit dem Knopf "Auf das Ende warten".
- In einer Aktions-Gruppe mit Anzahl läuft jeder Schritt genau so oft wie eingestellt: eine Runde wartet auf die Kopie eines nebenher laufenden Schritts aus der vorigen Runde (ein Ton "bis zum Deaktivieren" spielt weiterhin einmal).

### Behoben

- Ein begonnener Gegendienst von "Nach einer Zeit rückgängig machen" wird nicht mehr abgebrochen, wenn sein Lauf endet (Deaktivieren, Neuladen, ein Alarm übernimmt, eine nach dem Neustart fortgesetzte Verzögerung); das Gerät wird immer zurückgeschaltet, nie zweimal.
- Nach einem Neustart wird ein Lauf, der während des Aufräumens beginnt (Deaktivieren, ein Alarm), nicht mehr ersetzt; ein Alarm übernimmt die vorgemerkten Gegendienste mit ihrer Zeit, jeder andere Lauf schaltet sie sofort zurück.
- Nach einem Neustart oder Neuladen warten die Alarmaktionen nicht mehr, bis die Geräte eines gespeicherten Laufs (Test oder früherer Alarm) zurückgestellt sind. Ein Alarm oder ein Scharfschalten, das während des Starts der Aktionen beginnt, wird nie ersetzt oder doppelt gestartet, das Zurückstellen eines gespeicherten Laufs schaltet die Sirene eines solchen Alarms nie aus, und nur der gespeicherte Lauf des laufenden Alarms macht bei seinem Schritt weiter (der Lauf eines früheren Alarms lässt die Aktionen von vorn beginnen).
- Eine wiederhergestellte Eingangs- oder Ausgangsverzögerung endet nach Neustart oder Neuladen zur eingestellten Zeit, auch wenn der Start der Alarmaktionen auf Geräte warten muss, die nicht antworten, und ein Sensor, der während des Neuladens öffnet, ersetzt nicht mehr den Auslöser einer schon abgelaufenen Eingangsverzögerung.
- Plan-Editor: ein manuell platzierter Name eines Bereichs oder einer Zone wandert mit, wenn ein Stockwerk ein Planbild mit anderem Seitenverhältnis bekommt (wie Sensoren und Formen); vorher stand er neben seiner Form, und bei einem kürzeren Bild scheiterte das Speichern mit einer irreführenden Meldung.
- Kann das Panel eine Änderung des Plans nicht mit dem vorhandenen Plan zusammensetzen, wartet es das vollständige Neuladen (einmal) ab, statt mit dem alten Plan weiterzuarbeiten; das nächste Speichern scheitert so nicht mehr am Konflikt.
- Backups: ein Backup, das entsteht, während die Liste gelesen wird (zum Beispiel das automatische Backup beim Start), fehlt nicht mehr in der Liste.
- Empfangsprüfung: die Wartezeit auf einen freien Platz zum Senden (viele Handys, ein hängender Benachrichtigungsdienst) zählt nicht mehr gegen die Frist eines Geräts, die Antwortzeit zählt ab dem Senden.
- Empfängergruppen: das Log meldet einen Benachrichtigungsdienst nicht mehr als "gehört einer anderen Integration", wenn es ihn nur nicht mehr gibt oder er nicht lesbar war.

## [1.141.0] - 2026-12-04

Code-Review: Korrekturen im Zustandsautomaten, an den Push-Knöpfen und an der Empfangsprüfung.

### Geändert

- Scharfschalten im Modus, in dem die Anlage schon scharf ist oder scharf wird, wird ignoriert: die Ausgangsverzögerung beginnt nicht von vorn, Aktionen und Meldungen laufen nicht noch einmal.
- Ein Sensor, der in der Ausgangsverzögerung geöffnet wurde und beim Scharfwerden noch offen ist, steht jetzt im Protokoll und wird gemeldet (wie ein nicht erreichbarer Sensor im scharfen Zustand); er löst keinen Alarm aus und bleibt überwacht.
- Push-Knöpfe gelten nicht mehr für einen Benachrichtigungsdienst, dessen Name von Geräten verschiedener Benutzer getragen wird; der Knopfdruck wird mit einer Warnung im Log ignoriert (zwei Geräte desselben Benutzers wirken weiter).
- Die Empfangsprüfung prüft jetzt alle Handys einer Gruppe zugleich; begrenzt ist nur das Senden auf fünf gleichzeitig.
- Im Alarm wird alle zwei Sekunden nur noch der laufende Alarm geschrieben (eigene Ablage); die übrigen Aufzeichnungen erst einmal am Ende, Home Assistant stockt beim Schreiben grosser Aufzeichnungen nicht mehr.
- Backups erstellen und anzeigen hält Home Assistant nicht mehr an: Kopie und Prüfsummen laufen im Hintergrund, die Liste kommt aus einem kleinen Verzeichnis.
- Der Verlauf von Home Assistant wird im Hintergrund ausgewertet statt im Event-Loop.
- Der Empfangsverlauf kürzt alte Werte, ohne jede Minute alle Listen neu zu bauen, und wird im Hintergrund geschrieben.
- Das Abbild des Plans für die Aufzeichnung eines Alarms liegt seit dem Speichern des Plans bereit; beim Auslösen wird nichts mehr dafür gerechnet.
- Der Reiter Protokoll holt nur noch die Teile (Ereignisse, Alarme, Vorfälle der Überwachung) je Anlage, die sich geändert haben, statt alle 5 Sekunden das ganze Protokoll aller Anlagen.
- Die Übersicht schickt die Pläne aller Anlagen nicht mehr bei jedem Abruf mit; Stockwerke kommen nur, wenn sich ein Plan geändert hat.
- Batterie- und Empfangssensoren werden nur noch für die Geräte der Sensoren der Anlagen gesucht, statt bei jedem Abruf die ganze Entitäts-Registry zu durchlaufen.
- Die Statusentität rechnet ihre Werte je Aktualisierung einmal statt dreimal.
- Die Zonensensoren schreiben ihre ganze Sensorliste nicht mehr bei jeder Änderung in die Aufzeichnung; die offenen Sensoren werden weiter aufgezeichnet.
- Grenzen und Schritte aus den Feldbeschreibungen fremder Dienste verwendet der Aktionseditor nur noch als Zahl.
- Plan-Editor: die Lage des Namens eines Bereichs oder einer Zone bietet jetzt Oben, Mitte, Unten und neu "Manuell" (den Namen frei ziehen oder mit dem Steuerkreuz bewegen); "Links" und "Rechts" fallen weg, links oder rechts stehende Namen werden einmal zu "Manuell" an derselben Stelle (auch in Backups und bei der Wiedergabe älterer Alarme).

### Behoben

- Ein Befehl, dessen Code-Prüfung noch lief, während die Anlage neu lud, ändert die alte Instanz nicht mehr; er scheitert mit "Die Anlage lädt gerade neu, bitte erneut versuchen.", der gespeicherte Zustand bleibt richtig, auch nach einem Neustart.
- Eine nach dem Neustart wiederhergestellte Ein- oder Ausgangsverzögerung läuft erst weiter, wenn Protokoll, Aufzeichnung und Meldungen zuhören; ein Alarm am Ende einer kurzen Restzeit hat so immer Eintrag, Aufzeichnung und Meldung.
- Ein Sensor mit "Immer aktiv" in der Zone des Modus, der gerade scharf wird (zum Beispiel ein Rauchmelder), löst jetzt auch in der Ausgangsverzögerung aus, mit den Aktionen von "Immer aktiv" (hat "Immer aktiv" keine eigenen Alarmaktionen, laufen die des Modus: ein Alarm bleibt nie stumm).
- Quittieren eines Alarms, der in der Ausgangsverzögerung begann, meldet jetzt Sensoren, die in der Verzögerung ausfielen oder offen blieben, wie es das Ende der Ausgangsverzögerung tut.
- Push-Knöpfe wirken jetzt auch, wenn der Empfänger eine Empfängergruppe von Alarmageddon ist; drücken dürfen nur Mitglieder der Gruppe.
- Die Empfangsprüfung hört nur noch auf die Entitäten des geprüften Geräts statt auf jede Zustandsänderung im Haus.
- Das Entfernen einer Empfängergruppe meldet nie einen Benachrichtigungsdienst gleichen Namens ab, den inzwischen eine andere Integration angemeldet hat.
- Ein laufender Vorfall der Überwachung wurde nicht gespeichert, solange sein Sensor laufend neue Werte lieferte; jetzt steht er nach spätestens zwei Sekunden auf der Platte.
- Ein Schritt, der in einer Aktions-Gruppe nebenher läuft, startet nicht mehr neu, solange seine Kopie aus der vorigen Runde noch läuft; ein Ton "bis zum Deaktivieren" in einer Gruppe "bis deaktiviert" spielt jetzt einmal, statt sich jede Sekunde zu vervielfachen.
- Wiederholen und Pausieren von "HealthCheck melden" enden jetzt auch nach einem Nachalarm mit dem Alarm.
- "Nach einer Zeit rückgängig machen" in den Aktionen neben dem Alarm (scharf, deaktiviert, stiller Alarm, nach dem Quittieren, Verzögerungen) behält jetzt über Neuladen und Neustart die Restzeit, statt verloren zu gehen oder sofort zurückzuschalten.
- Die Grenze des Wächters für Töne rechnet jetzt mit jedem Lautsprecher; mehrere träge Lautsprecher führen nicht mehr zum falschen Befund "Schritt hängt".
- Ein Gerät, das nicht antwortet, hält Start und Stopp von Home Assistant nicht mehr auf; Deaktivieren beendet den Aufruf weiterhin.
- Plan: ein Abruf der Übersicht, der beim Speichern eines Plans schon unterwegs war, legt nicht mehr den älteren Plan über den neuen (ein offener Editor sprang auf den alten Stand zurück).
- Plan-Editor: gleich nach dem Speichern wieder geöffnet, reagiert das Fenster wieder (das verspätete Schliessen des vorigen Fensters schaltete den neuen Editor ab).

## [1.140.1] - 2026-12-04

Nicht veröffentlicht; enthalten in 1.141.0.

### Geändert

- Plan: die Marke für eine schwache Batterie ist jetzt eine orange Kapsel mit liegender Batterie und fast leerem Pegel, am Sensor und in der Legende. Der runde Punkt mit der Umriss-Batterie war in seiner Grösse kaum lesbar. Die Kapsel unterscheidet sich auch in der Form vom runden roten "!" einer Störung.

## [1.140.0] - 2026-12-04

### Hinzugefügt

- **Plan: Grenzwerte im kleinen Sensorfenster** (Wunsch eines Nutzers): gehört ein Sensor zu einer Regel der Überwachung, zeigt das kleine Fenster auf dem Plan die Grenze für diesen Sensor (zum Beispiel "über 14 °C", bei einem Ja/Nein-Sensor die Bedingung wie "ist nass") mit dem Namen der Regel und ihrem Zustand: "ausgelöst" (orange), "in Ordnung" oder "aus". Bei mehreren Regeln am selben Sensor stehen ausgelöste zuerst, dann laufende, dann ausgeschaltete; höchstens drei, "+N weitere" öffnet die Sensoransicht im Reiter "Regeln". Ein Tipp auf eine Regel öffnet sie unter Konfiguration › Aktionen › Überwachung.

## [1.139.1] - 2026-12-04

### Geändert

- **Plan: mehr Abstand zwischen Schloss und Stift am Handy** (Wunsch eines Nutzers): die zwei runden Knöpfe oben rechts im Plan stehen jetzt 12 px auseinander statt 6 px (Schloss offen) und 8 px (Schloss zu), damit man mit einem Tipp nicht mehr so leicht den falschen trifft.

## [1.139.0] - 2026-12-04

### Geändert

- **Plan: die Ansicht speichert eine Diskette** (Wunsch eines Nutzers): bei offenem Schloss speichert ein runder Knopf mit Diskette den Ausschnitt auf diesem Gerät; er steht direkt rechts neben den Stockwerken, weit weg vom Schloss, damit ein Tipp nicht mehr den falschen Knopf trifft. Er ersetzt "Ansicht fixieren" und ist am Computer, am Tablet und am Handy gleich. Der Info-Knopf daneben fällt weg.

## [1.138.0] - 2026-12-04

Enthält die Änderungen aus 1.135.1, 1.136.0 und 1.137.0.

### Geändert

- **Meldungen nennen den Anzeigenamen** (Wunsch eines Nutzers): hast du einem Sensor einen Anzeigenamen gegeben, nennen ihn jetzt auch die Push-Meldungen (Alarm, Eingangsverzögerung, stiller Alarm, nicht erreichbar, Wartung wie eine schwache Batterie, der Platzhalter {sensor} der Regeln der Überwachung und die Zeilen des Selbsttests), denn es ist der Name, den du gewählt hast und kennst. Ohne Anzeigenamen oder mit ausgeschaltetem "Anzeigenamen verwenden" bleibt der Name von Home Assistant. Fehlertexte der Anlage und ihre Entitäten nennen weiter den Namen von Home Assistant.
- **Plan: ein Sensor wird unter der Maus leicht grösser** (Wunsch eines Nutzers): am Computer wächst ein Sensor auf dem Plan ein wenig, solange der Zeiger darauf steht; ein Klick öffnet wie bisher das kleine Fenster. Nicht auf Touch-Bildschirmen, nicht im Editor und nicht in der Wiedergabe eines Alarms.

## [1.137.0] - 2026-12-04

Nicht veröffentlicht; enthalten in 1.138.0.

### Geändert

- **Ein Plan je Anlage** (Wunsch eines Nutzers): bisher gab es einen Plan für alle Anlagen. Jetzt hat jede Anlage ihren eigenen Plan mit eigenen Stockwerken, Planbildern, Bereichen, Zonen und Sensoren. Die Übersicht zeigt den Plan der Anlage, die im Kopf gewählt ist, der Editor bietet nur die Sensoren dieser Anlage an und speichert nur ihren Plan. Planbilder, die mehrere Anlagen nutzen, liegen nur einmal da.
- **Update ohne Verlust**: der bisherige Plan wird einmal in jede Anlage übernommen, mit allen Stockwerken, Bildern, Bereichen, Zonen und ihren Namen, aber nur mit den Sensoren dieser Anlage. Ein Plan, der beim Update auf einem anderen Gerät im Editor offen ist, kann ihn nicht überschreiben.
- **Backup**: der Plan gehört im Backup jetzt zu seiner Anlage und kommt mit ihr zurück, auch in eine andere Zielanlage und ohne "Gemeinsame Einstellungen auch wiederherstellen". Ein Backup von 1.112.0 bis 1.136.0 trägt noch einen gemeinsamen Plan: er kommt wie bisher nur mit diesem Schalter zurück, und jede wiederhergestellte Anlage bekommt ihn mit ihren eigenen Sensoren.
- **Zurücksetzen einer Anlage löscht auch ihren Plan** (er gehört jetzt zur Anlage); das Fenster "Anlage zurücksetzen" nennt ihn. "Gemeinsame Daten zurücksetzen" berührt keinen Plan mehr. **Entfernen einer Anlage** nimmt ihren Plan mit; Planbilder, die eine andere Anlage noch nutzt, bleiben.

### Behoben

- Die Einladung bei fehlendem Plan sagt nicht mehr, ein Bereich leuchte "orange" (Bewegung hat seit 1.136.0 die Akzentfarbe).

## [1.136.0] - 2026-12-04

Nicht veröffentlicht; enthalten in 1.138.0.

### Geändert

- **Plan: Bewegung in der Akzentfarbe** (Wunsch eines Nutzers): Bewegung und offene Sensoren, ihre Bereiche, Zonen und die Zähler an den Stockwerken nehmen jetzt die Akzentfarbe der Anlage statt eines festen Blaus. Ist die Farbe des Themes ("Home Assistant") grau, rot oder orange, gilt ein festes Blau, damit Bewegung nie wie eine Störung oder ein Alarm aussieht.
- **Akzentfarben ohne Orange, Rot und Graphit**: Orange und Rot gehören jetzt allein Wartung, Störung und Alarm, Graphit sah aus wie "ruhig". Eine Anlage oder ein Backup mit einer dieser Farben nimmt die Farbe des Themes. "Rosa" heisst jetzt "Magenta" und liegt weiter weg vom Rot eines Alarms.
- **Plan: das kleine Fenster eines Sensors zeigt nur den Anzeigenamen** (Wunsch eines Nutzers); den Namen von Home Assistant zeigt die Sensoransicht ("Öffnen").
- **Plan am Handy ohne Info-Knopf** (Wunsch eines Nutzers): "Fixieren", Schloss und Stift passen neben zwei Stockwerke.

## [1.135.1] - 2026-12-04

Nicht veröffentlicht; enthalten in 1.138.0.

### Geändert

- **Plan: das Schloss ist auch bei "Bewegung reduzieren" animiert** (Wunsch eines Nutzers), wie der Zauberstab des Einrichtungsassistenten. Bisher stand dann der Körper des Schlosses still.

## [1.135.0] - 2026-12-04

Enthält die Änderungen aus 1.134.0.

### Geändert

- **Plan: Farben wie in der übrigen Integration** (Wunsch eines Nutzers). Orange steht überall für die Wartung und kennzeichnet auf dem Plan keine Bewegung mehr. **Bewegung und offen** sind jetzt **blau** (Bereiche, Zonen, Sensoren, die Zähler an den Stockwerken und die Karte "Jetzt aktiv"; die kleinste Form voll, grössere darum schwach, wie bisher). **Wartung** bleibt orange: eine schwache Batterie ist eine kleine orange Batterie-Marke am Sensor, ein Messwert mit ausgelöster Regel der Überwachung hat einen orangen Rahmen. Ein **nicht erreichbarer** Sensor ist eine Störung: rot gestrichelt mit rotem "!" (statt grau). Der Alarm bleibt rot. Die Legende nennt alle fünf. Die Wiedergabe eines Alarms auf dem Plan nimmt dieselben Farben.
- **Plan: "Ansicht fixieren" neben dem Schloss** (Wunsch eines Nutzers): bei entsperrter Ansicht stehen der Info-Knopf und "Ansicht fixieren" links vom Schloss im Kopf, auf einer Zeile, statt in einer eigenen Zeile. Am Handy heisst der Knopf "Fixieren"; die vier Knöpfe stehen auf einer Zeile, und nur wenn die Stockwerke daneben keinen Platz haben, rücken diese in eine eigene Zeile darüber (sie werden nie zusammengedrückt).
- **Plan: das Schloss ist animiert**: beim Öffnen hebt sich der Bügel und klappt zur Seite, der Körper nickt kurz; beim Schliessen rastet der Bügel mit leichtem Federn ein.

## [1.134.0] - 2026-12-04

Nicht veröffentlicht; enthalten in 1.135.0.

### Hinzugefügt

- **Sensoransicht: Stift neben dem Titel** (Wunsch eines Nutzers): der Anzeigename eines Sensors lässt sich jetzt direkt in der Sensoransicht ändern, auf jeder Seite. Der Stift steht direkt hinter dem Namen, öffnet dasselbe kleine Fenster wie das Sensor-Blatt und speichert sofort; der Titel zeigt den neuen Namen ohne Neuöffnen.

## [1.133.0] - 2026-12-04

### Hinzugefügt

- **Plan-Editor: Zoom als Zahl eintippen** (Wunsch eines Nutzers): die Prozentzahl zwischen − und + ist jetzt ein Feld. Antippen, eine ganze Zahl (50 bis 1000) eintippen und Enter drücken; was keine Zahl ist, lässt den Zoom, wie er ist.

### Geändert

- **Plan-Editor: feinere Schritte für + und −**: sie gehen jetzt zur nächsten Zehnerstufe (56 % → 60 % → 70 %) statt 25 % je Druck.
- **Plan: kleinere Sensoren auf mittelgrossen Anzeigen** (Meldung eines Nutzers: auf einem 11-Zoll-Tablet wirkten sie zu gross): bis 1366 px Breite sind Sensoren, Messwerte und ihre Namen 20 % kleiner, in der Ansicht, im Editor und in der Wiedergabe eines Alarms. Handy und grosse Bildschirme bleiben, wie sie waren.
- **Protokoll am Computer: die drei Reiter liegen in der Flucht der Hauptreiter** (Meldung eines Nutzers): "Alarme", "Überwachung" und "Alle Ereignisse" sind jetzt genau so breit wie "Übersicht", "Protokoll" und "Konfiguration" darüber, Reiter unter Reiter. Am Handy war das schon so.
- **Standardansicht: die Erklärung steht über der Auswahl** (Wunsch eines Nutzers), direkt unter dem Kapiteltitel.

## [1.132.1] - 2026-12-03

### Geändert

- **Standardansicht: das Fenster rollt zu dem, was erscheint** (Wunsch eines Nutzers): die Wahl "Übersicht" im Fenster "Ansicht" zeigt darunter die Darstellungen, der Info-Knopf seine Erklärung. Beides erscheint ganz unten und lag unter dem Rand; das Fenster rollt jetzt so weit, dass es ganz zu sehen ist.

- **Standardansicht: die Erklärung ist eine aufklappbare Zeile unter der Auswahl** (Wunsch eines Nutzers), dieselbe Zeile mit dem Info-Symbol wie "Was ist im Backup?", statt eines runden Knopfs neben der Auswahl.

### Behoben

- **Protokoll am Handy: die drei Reiter sind gleich breit** (Meldung eines Nutzers): "Alarme", "Überwachung" und "Alle Ereignisse" waren verschieden breit und standen nicht in der Flucht der Hauptreiter darüber. Sie teilen sich die Breite jetzt zu gleichen Teilen, genau unter "Übersicht", "Protokoll" und "Konfiguration".

## [1.132.0] - 2026-12-03

Enthält die Änderungen aus 1.129.0, 1.130.0 und 1.131.0.

### Hinzugefügt

- **Bewegung nachleuchten: 5 und 10 Sekunden** (Wunsch eines Nutzers): "Bewegung nachleuchten" im Fenster "Ansicht" bietet jetzt Aus, 5 Sekunden, 10 Sekunden, 30 Sekunden, 1 Minute und 5 Minuten. Mit kurzen Zeiten lässt sich eine Bewegung durchs Haus besser verfolgen.

### Geändert

- **Spalten und Angaben auf den Karten durch Ziehen sortieren** (Wunsch eines Nutzers): im Fenster "Ansicht" ersetzt ein Greifer rechts die zwei Pfeile je Zeile. Greifer fassen und die Zeile nach oben oder unten ziehen; eine Linie in der Akzentfarbe zeigt, wo sie eingefügt wird, die Liste selbst bleibt bis zum Loslassen ruhig, und das Fenster rollt an seinen Rändern mit. Loslassen ausserhalb der Liste oder eine unterbrochene Berührung ändert nichts. Mit der Tastatur: Pfeil nach oben und unten am Greifer.

## [1.131.0] - 2026-12-03

Nicht veröffentlicht; enthalten in 1.132.0.

### Hinzugefügt

- **Standardansicht** (Wunsch eines Nutzers): ein neues Kapitel ganz unten im Fenster "Ansicht". Wähle, wohin das Panel zurückkehrt, wenn es länger als 10 Minuten nicht offen war: "Letzte Seite merken" (Standard; bleibt immer genau dort, wo du warst, auch in der Konfiguration), "Übersicht" mit ihrer Darstellung ("Zuletzt gewählt", Liste, Karten oder Plan) oder "Protokoll". Ein runder Info-Knopf erklärt es. Die Wahl gilt je Gerät wie der Rest der Ansicht. Ungespeicherte Änderungen, ein offenes Fenster und der Einrichtungsassistent werden nie unterbrochen.

### Geändert

- **Die Rückkehr zur Übersicht nach einer halben Stunde entfällt**: bisher ging das Panel nach 30 Minuten immer zur Übersicht zurück. Mit dem Standard "Letzte Seite merken" bleibt es jetzt, wo es war; wer das frühere Verhalten möchte, wählt "Übersicht" als Standardansicht (nach 10 Minuten).
- Der Hinweis unter den Schaltern für die Namen in "Ansicht" sagt jetzt, was für Meldungen gilt: der Gerätename ja, Anzeigenamen nie.

## [1.130.0] - 2026-12-03

Nicht veröffentlicht; enthalten in 1.132.0.

### Hinzugefügt

- **Vorfälle der Überwachung im Protokoll** (Wunsch eines Nutzers). Jedes Mal, wenn eine Regel der Überwachung auslöst, hält die Anlage das als Vorfall in einem neuen Reiter "Überwachung" des Protokolls fest, zwischen "Alarme" und "Alle Ereignisse": Beginn, Ende, Dauer, Sensor, Grenze, der Wert beim Auslösen, der höchste und der tiefste Wert, der Wert am Ende und ein kleiner Verlauf der Werte während des Vorfalls mit der Grenze als Linie. Ein Vorfall ist nie ein Alarm: er steht nicht unter den Alarmen und löst nichts aus.
- **Gelesen und ungelesen, mit einem orangen Kreis im Kopf**: ein neuer Vorfall ist ungelesen und zeigt neben dem Namen der Anlage einen orangen Kreis mit Auge (nie den roten eines Alarms). Ein Tipp öffnet den Vorfall im Protokoll; dort geöffnet, gilt er als gelesen, und er lässt sich wieder als ungelesen markieren. Beendete Vorfälle lassen sich nach einer Rückfrage löschen.
- **Je Regel: "Als Vorfall festhalten"** (Standard an). Ausgeschaltet schreibt eine Regel nur den gewöhnlichen Protokolleintrag, für Regeln, die oft auslösen und keine Aufmerksamkeit brauchen.
- Vorfälle bleiben ein Jahr (höchstens 200 je Anlage), gehören mit dem Protokoll zum Backup und verschwinden mit "Protokoll und Aufzeichnungen löschen".

## [1.129.0] - 2026-12-03

Nicht veröffentlicht; enthalten in 1.132.0.

### Geändert

- **Plan: Sensoren und Messwerte wachsen beim Hineinzoomen mit** (Meldung eines Nutzers: bei starkem Zoom blieben sie gleich gross, wirkten neben dem Plan winzig und waren schwer zu treffen). Sie wachsen jetzt gedämpft mit, weniger stark als der Plan selbst (bei 200 % rund 1,4-fach, bei 400 % rund 1,9-fach, höchstens 2,2-fach), in der Ansicht und im Editor. Beim Herauszoomen bleiben sie, wie sie sind.

## [1.128.0] - 2026-12-03

### Hinzugefügt

- **Messwerte auf dem Plan** (Wunsch eines Nutzers). Die Messwerte der Anlagen (Temperatur, Luftfeuchtigkeit, CO2 und ähnliche, unter Sensoren bei eingeschalteter Überwachung hinzugefügt) lassen sich wie jeder Sensor auf ein Stockwerk setzen: ziehen, mit einem Anzeigenamen benennen und Bereichen und Zonen zuweisen. Auf dem Plan zeigt ein Messwert statt eines Symbols seinen **aktuellen Wert im Rahmen**. Ein Tipp öffnet das kleine Fenster mit dem Wert, wann er aktualisiert wurde, Batterie und Empfang, wo vorhanden, und "Öffnen" zur Sensoransicht. Der Rahmen wird orange, solange eine Regel der Überwachung für den Messwert ausgelöst ist, und grau gestrichelt, wenn er nicht erreichbar ist; ein Messwert wird nie rot. In der Wiedergabe eines Alarms steht ein Messwert als Symbol da, ohne den Wert von damals.

### Geändert

- **Aufgeräumter Kopf der Sensoransicht und des Sensor-Blatts** (Wunsch eines Nutzers): der Anzeigename ist der fette Titel, der Name des Sensors steht klein darunter, Art, Bereich und Integration sind kleine Marken. Ohne Anzeigenamen ist der Name des Sensors der Titel. Mit ausgeschaltetem "Anzeigenamen verwenden" ist der Sensor der Titel und der Anzeigename steht in Anführungszeichen darunter.

## [1.127.0] - 2026-12-03

Nicht veröffentlicht; enthalten in 1.128.0.

### Geändert

- **Ein Anzeigename darf bis zu 80 Zeichen lang sein** statt 40 (Wunsch eines Nutzers: 40 waren teilweise knapp), in den Sensor-Einstellungen und im Plan-Editor. Namen von Stockwerken, Bereichen und Zonen bleiben bei 40.

## [1.126.0] - 2026-12-03

### Hinzugefügt

- **Ein Anzeigename je Sensor, für das ganze Panel und den Plan** (Wunsch eines Nutzers). Konfiguration › Sensoren: das Blatt eines Sensors hat die neue Zeile "Anzeigename" mit Stift; das Fenster ist mit dem aktuellen Namen vorausgefüllt, er muss nur noch angepasst werden. Ein Sensor mit Anzeigenamen steht in Listen, Karten, Protokoll, Wiedergabe eines Alarms und Sensoransicht unter diesem da. Es ist derselbe Name wie der Anzeigename auf dem Plan: auf einer Seite gesetzt, gilt er auf beiden. Namen, die vor dieser Version auf dem Plan gesetzt wurden, werden übernommen. Meldungen nennen weiter den Namen des Sensors. Die Anzeigenamen gehören zum Backup und zu "Gemeinsame Daten zurücksetzen".
- **Ansicht: Schalter "Anzeigenamen verwenden"** (Standard an), über "Gerätename vor dem Sensornamen", der für Sensoren ohne Anzeigenamen gilt. Der Plan zeigt den Anzeigenamen immer.

### Geändert

- **Sensoransicht und Blatt eines Sensors nennen den Sensor und in Anführungszeichen seinen Anzeigenamen**, damit der Bezug zum Sensor nie verloren geht.
- **Ein Sensor mit Anzeigenamen bringt ihn mit, wenn er auf den Plan gesetzt wird.**

## [1.125.0] - 2026-12-03

Nicht veröffentlicht; enthalten in 1.126.0.

### Geändert

- **Plan-Editor: die Karte eines gewählten Sensors zeigt seinen Anzeigenamen** unter dem Namen des Sensors (Wunsch eines Nutzers), damit beide Namen auf einen Blick zu sehen sind.

## [1.124.0] - 2026-12-03

### Geändert

- **Plan-Editor am Handy: die Reiter "Sensoren", "Bereiche & Zonen" und "Planbild"** (Wunsch eines Nutzers). Sie stehen direkt unter dem Plan, wie am Computer; gezeigt wird immer nur ein Teil statt einer langen Liste. Einen Bereich, eine Zone oder einen Sensor zu wählen, holt den passenden Reiter nach vorn, der Wechsel des Reiters hebt die Auswahl auf.

## [1.123.0] - 2026-12-03

### Geändert

- **Alarm auf dem Plan abspielen: ein Sensor ohne eigenen Platz lässt seinen Bereich oder seine Zone leuchten** (Wunsch eines Nutzers). Ist ein Sensor des Alarms nicht auf dem Plan platziert, gehört aber zu einer Form (er steht in ihrer Liste, oder die Form ist mit dem Bereich von Home Assistant verknüpft, in dem der Sensor liegt), leuchtet diese Form, und der Sensor steht als gestricheltes Symbol in ihrer Mitte, mit Zustand und Zahl der Reihenfolge. Nur Sensoren, die zu keiner Form gehören, bleiben "nicht auf dem Plan".
- **Plan-Editor: jeder Reiter der Seitenleiste zeigt nur das Seine** (Wunsch eines Nutzers). Einen Bereich oder eine Zone zu wählen, holt "Bereiche & Zonen" nach vorn, einen Sensor zu wählen "Sensoren"; der Wechsel auf einen anderen Reiter hebt die Auswahl auf. "Planbild" zeigt nur das Planbild.
- **Plan: das kleine Sensorfenster zeigt den Anzeigenamen des Plans** (Wunsch eines Nutzers), den Namen des Sensors klein darunter.

## [1.122.0] - 2026-12-03

### Geändert

- **Auch automatische Backups tragen Protokoll und Alarme** (Wunsch eines Nutzers): beide Arten von Backup enthalten jetzt dasselbe. Hat sich seit dem letzten automatischen Backup nur das Protokoll geändert und nicht die Einstellungen, entsteht kein weiteres Backup; das neueste automatische bekommt das Protokoll und den Zeitpunkt von jetzt, damit die aufbewahrten Backups weiterhin verschiedene Stände der Einstellungen zeigen. Backups werden um das Protokoll grösser (höchstens ein Jahr, 5000 Ereignisse und 200 Alarme je Anlage).
- **Die Hauptnavigation "Übersicht / Protokoll / Konfiguration" ist höher, mit dem Symbol über dem Text** (Wunsch eines Nutzers), damit sie sich als Hauptschalter von den Reiterleisten darunter abhebt. Am Handy stand das Symbol schon über dem Text; dort ist die Leiste höher, mit grösserem Symbol.
- **Plan: das Fenster eines platzierten Sensors zeigt seinen Namen schon vorausgefüllt** als Anzeigenamen (Wunsch eines Nutzers), damit du ihn einfach anpassen kannst. Bleibt er unverändert, wird kein Anzeigename gespeichert und der Plan folgt weiter dem Namen des Sensors.
- **Plan-Editor: die Reiter "Sensoren", "Bereiche & Zonen" und "Planbild" stehen immer zuoberst in der Seitenleiste angeheftet** (Wunsch eines Nutzers). Mit einer gewählten Form oder einem gewählten Sensor rutschten sie bisher unter deren Karten und sprangen umher; jetzt sind sie das erste Element und bleiben beim Rollen stehen.
- **Alarm auf dem Plan abspielen: die Hinweise sind eine zugeklappte Zeile** (Wunsch eines Nutzers). "3 Hinweise zu dieser Wiedergabe" öffnet eine Liste; sie nehmen dem Plan keinen Platz mehr weg, am grossen Bildschirm und am Handy. Ein gescheiterter Abruf färbt die Zeile orange.

## [1.121.0] - 2026-12-03

### Hinzugefügt

- **Alarm auf dem Plan abspielen** (Wunsch eines Nutzers). Jeder aufgezeichnete Alarm im Protokoll hat den Knopf "Auf dem Plan abspielen". Er öffnet ein grosses Fenster (auf dem Handy Vollbild) mit dem Plan und den Zuständen von damals: eine Zeitleiste mit einer Marke je Ereignis, Abspielen und Anhalten, voriges und nächstes Ereignis, das Tempo (0,5× bis 4×) und daneben der Ablauf; ein Tipp auf einen Eintrag des Ablaufs springt dorthin. Was gerade aktiv ist, ist kräftig orange, was vorher aktiv war, schwach und gestrichelt, der Auslöser rot. Jeder Sensor bekommt beim ersten Ansprechen ab dem Auslöser eine Zahl, und eine gepunktete Linie verbindet die Zahlen auf demselben Stockwerk: der Weg durchs Haus. Bei mehreren Stockwerken trägt ein Stockwerk mit Geschehen eine Marke, und "Mitgehen" wechselt beim Abspielen zum Stockwerk, auf dem gerade etwas geschieht. Es ist kein Video: die Aufzeichnung trägt schon jeden Wechsel jedes Sensors der Anlage; das Fenster zeichnet nur daraus und ändert nichts.
- **Jeder Alarm behält den Plan von damals.** Ab dieser Version legt ein Alarm den Plan ab, wie er war (Formen, Lage und Namen der Sensoren), damit eine spätere Änderung am Plan einen alten Alarm nicht verfälscht. Planbilder werden nicht kopiert: gibt es ein Bild von damals nicht mehr, stehen Bereiche, Zonen und Sensoren ohne Bild da, mit Hinweis. Alarme aus früheren Versionen laufen auf dem heutigen Plan, mit Hinweis.
- **Vorlauf vor dem Auslöser.** Das Fenster zeigt auch, was die Sensoren der Anlage in der Minute vor dem Alarm taten (aus dem Verlauf von Home Assistant, kurz nach dem Auslösen im Hintergrund gelesen): auf der Zeitleiste schraffiert, ohne Zahlen. Ohne Recorder, oder wenn der Verlauf nichts hat, hat der Alarm einfach keinen Vorlauf.
- **Protokoll und Alarme gehören zum Backup** (Wunsch eines Nutzers). Ein Backup, das du erstellst oder herunterlädst, trägt je Anlage neu die Ereignisse und die beendeten Alarme mit ihren Aufzeichnungen: was die Anlage ohnehin aufbewahrt, also höchstens ein Jahr (höchstens 5000 Ereignisse und 200 Alarme). Beim Wiederherstellen nimmt der Schalter "Protokoll und Alarme auch dazunehmen" (standardmässig an) nur dazu, was in den gewählten Anlagen fehlt; nichts wird dort ersetzt oder gelöscht, und ein zurückgeholter Alarm lässt den roten Kreis nicht erscheinen. Automatische Backups bleiben ohne Protokoll: sie zeigen Stände der Einstellungen, liegen auf derselben Platte wie das Protokoll selbst und wären sonst jedes Mal "geändert". Codes sind nie enthalten.
- **Plan: Symbole an den Reitern des Editors** (Wunsch eines Nutzers): Zone und Bereich, die Lage des Namens (ein Balken an seiner Stelle im Rahmen), die Schriftgrösse (ein "A", das wächst) und "Name auf dem Plan anzeigen" tragen je Reiter ein Symbol.

### Geändert

- **Plan: bei offenem Schloss öffnet ein Tipp auf einen Sensor das kleine Sensorfenster** (Wunsch eines Nutzers): wer heranzoomt, kann den Sensor dann auch antippen; Ziehen verschiebt weiterhin die Ansicht.
- **Plan: die Zahlfelder des Planbilds stehen in einer Flucht**, links und rechts, mit und ohne Einheit (Wunsch eines Nutzers).
- "Was ist im Backup?" nennt Protokoll und Alarme.

## [1.120.0] - 2026-12-03

### Hinzugefügt

- **Plan: Anzeigename und "Name anzeigen" je Sensor** (Wunsch eines Nutzers). Jeder platzierte Sensor hat in der Liste des Editors einen Stift: ein Anzeigename nur für den Plan (zum Beispiel ein kürzerer) und ob sein Name gezeigt wird: wie in "Ansicht", immer oder nie. Das übersteuert die Option "Namen an den Sensoren" für diesen Sensor.

### Geändert

- **Neue Symbole für Fenster und Rauchmelder**, in der kleinen Grösse auf dem Plan besser zu erkennen (Wunsch eines Nutzers); sie gelten überall, wo der Sensor erscheint.
- **Plan: das Stockwerk-Fenster ist kompakter**: die Leiste der Schriftgrösse und die Fläche des Planbilds gehen nicht mehr über die ganze Breite. Eine Zeile sagt, wenn alle Bereiche und Zonen der Grösse des Stockwerks folgen; der Schalter zum Übernehmen erscheint, sobald eine Form eine eigene Grösse hat.
- **Plan: die Liste der Sensoren zeigt kein Greifer-Symbol mehr**; platzierte Sensoren tragen den Haken und den Stift.
- **Plan: eine Form nimmt die Sensoren auf, über die sie verschoben, vergrössert oder neu gezeichnet wird**, im selben Rückgängig-Schritt, und die Seitenleiste der gewählten Form nennt ihre Sensoren: so siehst du, was du speicherst (Wunsch eines Nutzers). Sensoren, die danach ausserhalb liegen, bleiben zugeordnet.
- **Plan: "Neu zeichnen" beginnt mit dem Rechteck** statt mit dem Vieleck; das Vieleck bleibt wählbar.
- **Plan: "Sensoren dieses Bereichs übernehmen" fällt auf**, solange Sensoren des Bereichs noch nicht gewählt sind: der Knopf in der Akzentfarbe, der Hinweis daneben grösser und in der Akzentfarbe.
- **Plan: das Fenster eines Bereichs oder einer Zone nennt die Form im Titel** ("Bereich bearbeiten: Wohnzimmer"), auch während du zwischen Zone und Bereich umstellst oder einen Namen tippst (Wunsch eines Nutzers).

### Behoben

- **Das X einer Rückfrage hatte keine Wirkung** (Meldung eines Nutzers). Es schliesst die Rückfrage jetzt wie "Abbrechen".

## [1.119.0] - 2026-12-03

### Hinzugefügt

- **Plan: Bereiche und Zonen statt Räume** (Wunsch eines Nutzers). Eine Form auf dem Plan ist entweder ein **Bereich**, verknüpft mit einem Bereich von Home Assistant (der Name kommt von dort und folgt jeder Umbenennung; mehrere Formen dürfen denselben Bereich tragen), oder eine **Zone** mit eigenem Namen, zum Beispiel eine Sofa-Ecke in einem Bereich. Im Fenster der Form stellst du jederzeit zwischen beiden um. Wird ein Bereich in Home Assistant gelöscht, wird die Form zu einer Zone mit dem letzten Namen; Form und Sensoren bleiben. Bestehende Räume sind nach dem Update Zonen, am Plan ändert sich nichts.
- **Plan: "Sensoren dieses Bereichs übernehmen"** wählt im Fenster der Form die Sensoren, die in Home Assistant zum gewählten Bereich gehören. Es gilt erst mit "Übernehmen" und ändert den Plan nie von selbst.
- **Plan: eine Zone im Bereich leuchtet heller.** Ein Sensor gehört zu jeder Form, in der er liegt; die kleinste leuchtet voll, jede grössere darum herum nur schwach.
- **Plan: die Ansicht eines Stockwerks für alle Geräte.** Der Knopf im Editor, jetzt "Ansicht festlegen", legt den Ausschnitt für alle Geräte und Nutzer fest. Er gehört zum Plan (ein Rückgängig-Schritt, gilt nach "Speichern", Teil des Backups). Das Schloss der Ansicht merkt weiterhin nur auf diesem Gerät; eine später im Editor festgelegte Ansicht gilt wieder überall.
- **Plan: ein Symbol je Stockwerk**, im Stockwerk-Fenster aus 14 Symbolen gewählt und in der Leiste der Stockwerke zu sehen.

### Geändert

- **Plan: der Name auf dem Plan wird in der Seitenleiste der gewählten Form eingestellt** (Schalter, Lage, Schriftgrösse) statt im Fenster, damit man den Plan beim Verstellen sieht. Jede Wahl ändert den Entwurf sofort (je ein Rückgängig-Schritt); gespeichert wird mit "Speichern" des Editors. Beide Reiterleisten sind gleich breit.
- **Plan: der Schalter "Für alle Bereiche und Zonen dieses Stockwerks übernehmen" erscheint immer, sobald eine Form eine abweichende eigene Schriftgrösse hat**, nicht erst nach dem Verstellen der Grösse des Stockwerks. Das Kapitel heisst "Standard-Schriftgrösse Bereiche & Zonen" und hat mehr Luft darunter.
- **Plan: die Reiter der Seitenleiste tragen je ein Symbol**, und der Reiter der Bereiche und Zonen zeigt keine Zahl mehr.
- **Plan: die Pille "Hier platziert" heisst "Auf diesem Stockwerk"**, die Pille der gewählten Sensoren "In der Zone" oder "Im Bereich".
- **Übersicht: das Dropdown zum Gruppieren steht zwischen den Reitern der Ansicht und "Ansicht"**, damit die Reiter beim Wechsel zum Plan nicht mehr springen (Wunsch eines Nutzers).
- **Plan: der Info-Knopf der entsperrten Ansicht steht am Computer direkt neben "Ansicht fixieren"**, in der Akzentfarbe.
- **Tests: Mutationsprobe und Panel-Suiten laufen auf GitHub in parallelen Jobs** (rund 10 bis 15 statt 45 Minuten).

## [1.118.0] - 2026-12-02

Enthält die Änderungen aus 1.117.1.

### Hinzugefügt

- **Plan: ein Sensor, der in einen Raum gesetzt wird, gehört zu diesem Raum** (Wunsch eines Nutzers). Platzieren oder Verschieben eines Sensors in einen Raum im Plan-Editor ordnet ihn dem Raum zu, gleich ob Raum oder Sensor zuerst da war; aus einem anderen Raum fällt er weg. Liegen Räume übereinander, gilt der kleinste. Ein Sensor ausserhalb aller Räume behält seine Zuordnung. Ein Rückgängig-Schritt stellt Lage und Zuordnung zurück.
- **Plan: Schriftgrösse eines Stockwerks für alle seine Räume übernehmen** (Wunsch eines Nutzers). Wer im Stockwerk-Fenster die Schriftgrösse verstellt, während Räume des Stockwerks eine eigene Grösse haben, sieht den Schalter "Für alle Räume dieses Stockwerks übernehmen". Eingeschaltet entfernt "Übernehmen" die eigenen Grössen; gespeichert wird erst mit "Speichern" des Editors.

### Geändert

- **Plan: "Neu zeichnen" blendet die alte Form beim Zeichnen aus** (Wunsch eines Nutzers). "Abbrechen" holt sie zurück, "Fertig" ersetzt sie. Die Sensoren des Raums wandern jetzt mit: ihre Lage im Rahmen der alten Form gilt im Rahmen der neuen, im selben Rückgängig-Schritt.
- **Plan: der Hinweis der entsperrten Ansicht steht hinter einem runden Info-Knopf** neben "Ansicht fixieren" und braucht keinen eigenen Block mehr (Wunsch eines Nutzers).
- **Plan: die Pille im Raum-Fenster heisst "Im Raum"** statt "Gewählt" (Wunsch eines Nutzers).

## [1.117.1] - 2026-12-02

Nicht veröffentlicht; enthalten in 1.118.0.

### Behoben

- **Räume und Sensoren standen nach dem Update auf 1.117.0 verschoben da** (Meldung eines Nutzers). Seit 1.117.0 gilt die Lage des Planbilds für den ganzen Inhalt eines Stockwerks. Pläne aus 1.115.0 und 1.116.0 mit ausgerichtetem Bild wurden nicht umgerechnet, ihre Räume und Sensoren rückten darum vom Bild weg. Sie werden jetzt beim Start von Home Assistant einmal umgerechnet und stehen wieder, wo sie vor dem Update standen; dasselbe geschieht mit Backups aus diesen Versionen beim Wiederherstellen. Stockwerke ohne ausgerichtetes Bild waren nie betroffen. Ein Punkt, der ausserhalb des Bildes läge, kommt an dessen Rand. Wer Räume in 1.117.0 schon von Hand korrigiert hat, prüft dieses Stockwerk nach dem Update einmal.
- **"Ansicht fixieren" im Plan-Editor schien nichts zu tun.** Die Ansicht wurde gemerkt, die Bestätigung erschien aber hinter dem Fenster. Meldungen erscheinen jetzt in einem offenen Fenster, über dessen Fusszeile; das gilt auch für die übrigen Meldungen des Plan-Editors ("Raum neu gezeichnet", Grenze erreicht).
- **"Ansicht fixieren" im Plan-Editor: kein Rahmen im Rahmen.** Auf dem Handy haben die Zoomknöpfe keinen eigenen Rand mehr um den Knopf; am Computer ist der Knopf eingefärbt und ohne Rand.

## [1.117.0] - 2026-12-02

### Hinzugefügt

- **Schriftgrösse der Raumnamen je Stockwerk.** Im Stockwerk-Fenster: klein, normal, gross oder sehr gross, für jeden Raum des Stockwerks. Ein Raum kann sie überschreiben: seine Einstellung "Standard" folgt dem Stockwerk, jeder andere Wert ist sein eigener. Gehört ins Backup; ältere Pläne bleiben unverändert.
- **Plan-Ansicht: "Ansicht fixieren".** Bei offenem Schloss erscheint der Knopf "Ansicht fixieren". Nur dieser Knopf merkt den Ausschnitt auf diesem Gerät. Wer nur umherfährt und das Schloss wieder schliesst, bekommt die gemerkte Ansicht zurück.
- **Plan-Editor: "Ansicht fixieren".** Bei den Zoomknöpfen. Der Ausschnitt, den man im Editor mit Zoom und Verschieben eingestellt hat, wird zur Ansicht dieses Stockwerks auf diesem Gerät; der Editor beginnt mit dem gemerkten Ausschnitt.
- **Textfelder in den Fenstern des Plans haben ein X zum Leeren** (Name und Kurzname des Stockwerks, Raumname).

### Geändert

- **Beim Ausrichten des Planbilds gehen Räume und Sensoren mit** (Wunsch eines Nutzers: "genau gleich wie das Bild"). Verschieben, Zoomen und Drehen im Reiter "Planbild" gelten jetzt für den ganzen Inhalt des Stockwerks: Bild, Räume und Sensoren bleiben zusammen. Die Symbole der Sensoren und die Raumnamen bleiben aufrecht und gleich gross. Ein gezogener Sensor oder eine gezogene Ecke landet weiter unter dem Zeiger, und das Steuerkreuz bewegt in die Richtung, die man sieht. Hinweis: wer mit 1.115.0 oder 1.116.0 ein Bild ausgerichtet hat, nachdem Räume und Sensoren gesetzt waren, sieht sie jetzt mit dieser Ausrichtung mitgehen; das Stockwerk einmal prüfen.
- **Die Plan-Ansicht zoomt und verschiebt wie der Editor** (Wunsch eines Nutzers: "so wie es im Edit-Mode funktioniert, ist es perfekt"). Bei offenem Schloss lässt sich auch bis 50 % herauszoomen und der Plan frei verschieben; ein Teil bleibt immer im Rahmen. Das Panel hält den Finger während der Geste fest, sie reisst also nicht mehr ab, wenn die Übersicht neu zeichnet.
- **Plan-Editor im Stil der übrigen Einstellungen** (Meldung eines Nutzers: "eine andere Designsprache"). Sensoren, Räume, Planbild und Steuerkreuz sind Kapitel mit Titel und Strich in der Akzentfarbe; Stift, Papierkorb und Schloss sind die runden Knöpfe mit Rand wie überall.
- **Raum-Fenster am Handy:** füllt die Breite, Suche, Pillen und Liste haben Abstand, die fünf Lagen und die fünf Schriftgrössen stehen je in einer Zeile, die vier Knöpfe unten in zwei gleichen Spalten. Auch die Stockwerk-Fenster füllen die Breite.

## [1.116.0] - 2026-12-02

### Hinzugefügt

- **Plan-Ansicht: ein Schloss für Zoom und Lage.** Ein Schloss-Knopf neben "Bearbeiten". Entsperrt zoomt man (Knöpfe "+", "−", "Ganzen Plan einpassen", Mausrad, zwei Finger) und zieht den Plan; wieder gesperrt bleibt der Plan genau so stehen. Der Ausschnitt wird je Stockwerk auf diesem Gerät gemerkt (Browser oder App), nie auf dem Server und nicht im Backup: ein Ausschnitt für den Monitor passt am Handy selten. Er ersetzt nicht die Grundlage des Bildes aus dem Editor.
- **Plan-Ansicht: ein kleines Fenster je Sensor.** Ein Klick oder Tippen auf einen Sensor im Plan öffnet ein kleines Fenster auf dem Plan: Name, Zustand, Batterie und Empfang (nur wo das Gerät sie hat), letzte Änderung und ein Knopf "Öffnen" für die Sensoransicht. Nie beim Überfahren; ein Klick auf eine leere Stelle oder das X schliesst es.
- **Schriftgrösse des Raumnamens.** Im Raum-Fenster unter der Lage: klein, normal, gross oder sehr gross, je Raum. Der Server nimmt nur diese vier Werte an; "normal" wird nie gespeichert, ältere Pläne bleiben also unverändert; gehört ins Backup.
- **Raum neu zeichnen.** Ein gewählter Raum und das Raum-Fenster haben den Knopf "Neu zeichnen": die neue Form mit dem Vieleck oder dem Rechteck zeichnen; Name, Sensoren und die Lage des Namens bleiben, die alte Form wird beim Abschliessen ersetzt (ein Schritt für "Rückgängig", "Abbrechen" lässt den Raum, wie er war). Das Raum-Fenster hat jetzt auch "Raum löschen", neben dem Papierkorb in der Liste und dem Knopf am gewählten Raum.
- **Plan-Editor am Handy: Zoom.** Der Plan steht in einer eigenen Fläche, darunter "+", "−" und "Ganzen Plan einpassen"; zwei Finger zoomen. Gezoomt verschiebt Ziehen den Plan.
- **Plan-Editor, Reiter "Planbild": das Bild ziehen.** Ist am Computer der Reiter "Planbild" offen, verschiebt Ziehen im Plan das Bild; die Zahlenfelder folgen, ein Ziehen ist ein Schritt für "Rückgängig".

### Geändert

- **Plan-Editor am Handy: Wischen auf dem Plan scrollt die Seite** (Meldung eines Nutzers: "ich kann nicht scrollen, wenn ich auf den Plan tippe, es fühlt sich an, als würde die App hängen"). Mit dem Werkzeug "Verschieben" und ohne Zoom scrollt ein Wischen auf dem Plan; Sensoren, Eckgriffe und der gewählte Raum werden weiter direkt gezogen. Ein Raum wird beim Loslassen des Fingers gewählt, ein Wischen wählt also nichts. Beim Zeichnen (Sensor, Rechteck, Vieleck) bleibt die Fläche fest.
- **Plan-Editor am Handy: die Fusszeile ist eine Zeile und schliesst bündig ab.** Zähler links, "Schliessen" und "Speichern" rechts. Die Zeile ist jetzt ein Teil des Fensters unter dem Rollbereich; vorher blieb darunter ein Streifen, durch den der Inhalt schien (Meldung eines Nutzers). Das Fenster füllt den Bildschirm bis unten.
- **Raumnamen bleiben, wo ihre Lage es sagt.** Ein Name rückt nicht mehr von selbst weg, wenn an seiner Stelle ein Sensor liegt (Wunsch eines Nutzers). Schalter "Raumname anzeigen" und Lage je Raum wie bisher.
- **Ziehen auf einer leeren Stelle oder auf einem nicht gewählten Raum verschiebt im Editor den Plan** (gezoomt), wie auf einer Karte.
- **Die Dateien des Panels werden nicht mehr lange zwischengespeichert.** Der Browser fragt bei jedem Laden nach, ob sich eine Datei geändert hat, und bekommt meist die kurze Antwort "nicht geändert". Vorher konnten sich nach einem Update ohne Neustart von Home Assistant neue und alte Dateien unter derselben Versionsnummer mischen: der Plan-Editor stand ohne sein Layout da (Meldung eines Nutzers). Braucht einmal einen Neustart von Home Assistant, damit es wirkt.
- **Der Reiter "Bild" des Plan-Editors heisst "Planbild"** (Wunsch eines Nutzers).
- **Fenster "Stockwerke verwalten"**: die Liste steht in einem Kapitel wie in den übrigen Fenstern.

## [1.115.0] - 2026-12-02

### Hinzugefügt

- **Planbild ausrichten (nur im Editor).** Ein neuer Reiter "Bild" in der Seitenleiste des Plan-Editors (auf dem Handy eine Karte unter den Räumen) verschiebt, zoomt und dreht das Bild des Stockwerks, alles stufenlos: Zoom 20 bis 500 % in Schritten von 0,1 %, Drehung -180° bis 180° in Schritten von 0,1°, zwei Verschiebungen seitlich und hoch/runter, je als Regler und als Zahlenfeld, dazu "90° nach links/rechts" und "Zurücksetzen". Die Änderung ist sofort auf der Fläche zu sehen; eine Geste ist ein Schritt für "Rückgängig". Die Ansicht zeigt das Ergebnis fest, ohne Bedienelemente. Räume und Sensoren bleiben, wo sie sind, nur das Bild bewegt sich. Die Lage wird je Stockwerk gespeichert (`tf`: `x`, `y` in Planeinheiten, `s` in Promille, `r` in Zehntelgrad); der Server prüft Schlüssel, ganze Zahlen und Grenzen und lehnt eine Lage bei einem Stockwerk ohne Bild ab. Der Standard wird nie gespeichert, ältere Pläne bleiben also unverändert; die Lage gehört ins Backup.

### Geändert

- **Plan-Editor: das Mausrad zoomt nicht mehr.** Beim Scrollen über dem Plan scrollte die Seite und der Plan zoomte zugleich (Meldung eines Nutzers). Zoom braucht jetzt Strg (oder Cmd) mit dem Mausrad, die Zwei-Finger-Geste am Trackpad oder die Knöpfe "+" und "−"; ein Mausrad ohne Taste scrollt die Seite wie überall.

## [1.114.0] - 2026-12-01

### Hinzugefügt

- **Plan-Editor am Computer neu gestaltet (Mockup "Plan bearbeiten", Variante A).** Die Werkzeuge stehen in einer Leiste links, der Plan liegt in einer Fläche mit fester Höhe, die den ganzen Plan zeigt, und rechts hat die Seitenleiste die Reiter "Sensoren" und "Räume". **Zoom und Verschieben** des Plans (nur im Editor, nie gespeichert, die Ansicht zeigt weiter den ganzen Plan): Mausrad um den Zeiger, die Knöpfe "+", "−" und "Ganzen Plan einpassen", Ziehen auf dem Hintergrund, die mittlere Maustaste oder die Leertaste mit Ziehen; ein Rest des Plans bleibt immer sichtbar. **Trenner ziehen** ändert die Breite der Seitenleiste (300 bis 640 px, im Browser gemerkt). Die Ablage hat neben "Nicht platziert" und "Alle" Filter nach Art, eine Suche, und lange Namen laufen auf zwei Zeilen. Auf dem Handy bleibt der Editor wie bisher.
- **Raumname pro Raum.** Im Raum-Fenster ein Schalter "Raumname anzeigen" (standardmässig an) und die Lage: Mitte, oben, unten, links oder rechts. Der Server prüft die sechs Werte (`label`: `off`, `center`, `top`, `bottom`, `left`, `right`; `center` wird nie gespeichert, ältere Pläne bleiben unverändert); sie gehört zum Plan und damit ins Backup.
- **Raum-Fenster neu gestaltet.** So breit wie der Editor mit fester Höhe (nur die Liste scrollt): oben Name des Raums und Lage des Raumnamens, darunter eine Suche und die Filter Alle, Gewählt, Hier platziert, Nicht platziert und nach Art. Die Liste bietet die Sensoren des Stockwerks und alle Sensoren, die noch nicht platziert sind, egal wo sie später stehen. Die Fenster "Stockwerke verwalten" und "Stockwerk hinzufügen" sind gleich breit.

### Geändert

- **Bessere Symbole für Rauchmelder, Hitze und Luftfeuchte** (Meldung eines Nutzers: das Symbol des Rauchmelders ist schlecht). Das Symbol "smoke" war ein Wassertropfen mit Prozentzeichen und stand für Rauch, Gas, Kohlenmonoxid, Hitze und Luftfeuchte zugleich. Rauch-, Gas- und Kohlenmonoxidmelder zeigen jetzt einen Melder (Ring mit Rauchwolke), Hitze eine Flamme, und die Luftfeuchte behält den Tropfen mit dem Prozentzeichen.
- **Plan-Ansicht am Computer: der Plan folgt der sichtbaren Höhe, nicht der Breite der Spalte** (Meldung eines Nutzers mit 36-Zoll-Monitor: "der Plan ist viel zu gross"). Ein hoher Plan ist nie höher als das Fenster und braucht kein Scrollen; die Filterzeile scrollt im Plan-Layout weg, damit der Plan die Höhe bekommt, und die Karten rechts bleiben im Bild. Auf dem Handy ändert sich nichts.

## [1.113.1] - 2026-12-01

### Behoben

- **Plan-Ansicht: ein gewählter Raum liess sich nicht mehr abwählen.** Ein Klick oder Tipp auf eine leere Stelle der Plan-Karte (der Plan ausserhalb der Räume, die Legende, die Ränder) hebt die Raumauswahl jetzt auf. Sensoren und Knöpfe behalten ihr Verhalten: ein Klick auf einen Sensor öffnet weiter seine Ansicht und lässt die Auswahl unberührt.

## [1.113.0] - 2026-12-01

### Geändert

- **Backup: Wiederherstellen und Importieren hängen nicht mehr von der Grösse einer Nachricht ab.** Home Assistant nimmt über den WebSocket höchstens 4 MB je Nachricht an; eine Backup-Datei mit eigenen Tönen und Planbildern ist oft grösser und liess sich nicht importieren. Ein abgelegtes Backup wird jetzt über seine Kennung wiederhergestellt (`restore_backup`): der Inhalt bleibt auf dem Server und geht nie durch den Browser. Eine importierte Datei geht in Teilen zu höchstens 400'000 Zeichen zum Server (`backup_upload_start`, `_chunk`, `_finish`, `_cancel`), insgesamt bis 64 MB. Der Server liest die Datei einmal, Vorschau und Wiederherstellen nehmen sie über die Kennung, genau wie "import" (das für bestehende Aufrufe bleibt). Ein Upload gehört dem Administrator, der ihn begonnen hat, liegt nur im Speicher (nie auf der Platte, nie im Log), höchstens zwei gleichzeitig, und verfällt nach 15 Minuten ohne Zugriff; Abbrechen des Fensters gibt ihn sofort frei.

## [1.112.1] - 2026-12-01

### Behoben

- **Plan-Editor: das Werkzeug "Sensor" tat am Handy nichts.** Ohne gewählten Sensor gab es kein Zeichen: die Ablage liegt am Handy unter dem Plan, das Tippen auf den Plan bewirkte nichts Sichtbares. Jetzt sagt ein Hinweis "Zuerst in der Ablage einen Sensor wählen, dann auf den Plan tippen." (am Handy mit dem Knopf "Ablage zeigen"), die Wahl des Werkzeugs oder ein Tippen auf den Plan ohne Sensor führt zur Ablage, und es wird nie versehentlich etwas gesetzt.
- **Plan-Editor: der Wechsel des Werkzeugs konnte bei grossen Planbildern hängen.** Jeder Wechsel zeichnete das ganze Fenster und das Planbild neu; das Bild bleibt jetzt erhalten.

## [1.112.0] - 2026-12-01

### Hinzugefügt

- **Plan: eine dritte Ansicht der Übersicht.** Neben "Liste" und "Karten" gibt es jetzt "Plan" (Schalter in der Zeile der Übersicht, auf dem Handy in einer eigenen Zeile). Er zeigt ein Stockwerk nach dem anderen mit seinem Planbild, den Sensoren als Symbolen (dieselbe Kachel wie in der Liste, ein Tipp öffnet die Sensoransicht) und den Räumen, die du gezeichnet hast. Ein Raum ist **orange**, solange ein Sensor darin offen ist oder Bewegung meldet, **rot**, solange ein Alarm läuft, den ein Sensor des Raums ausgelöst hat, oder ein Gefahrensensor des Raums an ist (Rauch, Gas, Kohlenmonoxid, Hitze, Wasser, Glasbruch, Sabotage), und **grau gestrichelt**, solange ein Sensor des Raums nicht erreichbar ist (nie orange: ein ausgefallener Sensor ist kein offener). Ein Tipp auf einen Raum öffnet ein Blatt mit seinen Sensoren. Die Stockwerkleiste oben zeigt an jedem Stockwerk mit Aktivität einen Zähler; beim Öffnen steht der Plan auf dem Stockwerk mit einem Alarm, sonst auf dem mit der meisten Aktivität. Die Karte "Jetzt aktiv" nennt jeden Sensor, der orange oder rot ist, mit Raum und Stockwerk. Die Filter der Übersicht blenden Symbole, die nicht passen, nur ab, sie leeren den Plan nie. In dieser Ansicht scrollen die Karten der Anlagen weg (in der Liste bleiben sie bei einem hohen Fenster stehen), damit der Plan die Höhe behält.
- **Bearbeitungsmodus für den Plan.** "Bearbeiten" öffnet ein grosses Fenster (auf dem Handy Vollbild) mit Entwurf, "Abbrechen" und "Speichern" wie überall; die Fusszeile zählt die ungespeicherten Änderungen, beim Schliessen wird zuerst gefragt. Darin legst du Stockwerke an, benennst, ordnest und löschst sie ("Stockwerke verwalten", das oberste Stockwerk oben), lädst das Planbild je Stockwerk hoch, setzt Sensoren (in der Ablage einen wählen und den Plan antippen, oder ziehen; die Ablage zeigt, welche Sensoren noch nicht gesetzt sind, mit Suche und Filter) und zeichnest Räume als **Rechteck** (von Ecke zu Ecke ziehen) oder **Vieleck** (3 bis 64 Ecken). Das **Steuerkreuz** (vier Pfeile und eine Taste, die den Punkt setzt; die Pfeiltasten der Tastatur gehen auch) bewegt das Fadenkreuz, eine gewählte Ecke, einen gewählten Sensor oder den ganzen Raum um einen Schritt; den Schritt (1, 5 oder 20 von 1000 Einheiten über den Plan) wählst du daneben. Eine Koordinatenanzeige nennt die Stelle des Punktes. Rückgängig und Wiederholen gelten für jeden Schritt. Ein Raum bekommt einen Namen; die Sensoren darin werden nach ihrer Lage vorgeschlagen, die Liste kannst du ändern. Stockwerke gehen auch ohne Bild (Zeichnen auf einem Raster).
- **Planbilder.** PNG, JPEG und WebP; dein Browser verkleinert grosse Bilder auf höchstens 2400 Pixel, kodiert Fotos als JPEG und macht aus SVG und GIF ein PNG, bevor er hochlädt. PDF wird mit klarem Hinweis abgelehnt (den Plan als Bild exportieren oder fotografieren). Jedes Stockwerk kann ein eigenes Bild haben, der Plan behält das Seitenverhältnis des Bildes, und Sensoren und Räume behalten ihre Stelle im Verhältnis dazu.
- **Ansichtsoptionen für den Plan.** Im Fenster "Ansicht": Namen unter den Symbolen, Räume einfärben (Standard an), Plan an das dunkle Design anpassen (kehrt helle Pläne um, damit sie nicht blenden, Standard an) und **"Bewegung nachleuchten"** (aus, 30 Sekunden, 1 Minute, 5 Minuten; Standard 1 Minute): viele Bewegungsmelder melden nur wenige Sekunden lang, der Raum bleibt danach für die gewählte Zeit orange (nur Anzeige).
- **Mehrere Personen gleichzeitig.** Beim Speichern des Plans wird eine Revision geprüft: hat ein anderes Gerät inzwischen eine neuere Fassung gespeichert, sagt es die Fusszeile, "Speichern" ist gesperrt und "Neu laden" zeigt den neueren Plan. Ein Entwurf, den du nicht angefasst hast, folgt dem Plan des Servers ohne Rückfrage.
- **Backup, Zurücksetzen und Diagnose.** Der Plan (Stockwerke, Symbole, Räume, Bilder) gehört zum Alarmageddon-Backup und ersetzt beim Zurückholen den vorhandenen Plan (mit dem Schalter "Gemeinsame Einstellungen auch wiederherstellen"); die Vorschau vor dem Zurückholen nennt Stockwerke, Sensoren und Räume. "Gemeinsame Daten zurücksetzen" entfernt den Plan samt Bildern. Die Diagnose enthält nur Zahlen, nie Namen oder Bilder.
- Tests: `tests/test_plans.py` (119 Tests: Format, Grenzen, Erkennung der Bilder, Hochladen und Abrufen, Speichern, Konflikte, Backup, Zurücksetzen, Diagnose), 40 neue Zeilen der Mutationsprobe, die Suite `plan-e2e.mjs` (Ansicht, Bearbeiten, Hochladen, Konflikt, Backup-Vorschau; beide Sprachen, Computer und Handy).

### Geändert

- **Texte des Backups:** "Was ist im Backup?" und der Hinweis unter den Backup-Einstellungen nennen den Plan. Die Zeile "Gemeinsame Daten zurücksetzen" nennt ihn ebenfalls.

### Sicherheit

- **Der Plan zeigt nur an.** Nichts daran löst einen Alarm aus, quittiert, schaltet scharf oder deaktiviert, und ein Fehler im Plan berührt die Alarmanlage nie. Die Sensoren auf dem Plan werden nur gelesen.
- **Planbilder sind nur für Administratoren.** Hochladen und Abrufen brauchen einen angemeldeten Administrator (`/api/alarmageddon/plan_images`); ein Grundriss zeigt, wo Sensoren fehlen, darum gibt es keinen Zugriff ohne Anmeldung. Das Panel lädt ein Bild mit der Anmeldung des Panels und zeigt es als lokales Bild (`blob:`).
- **Der Server dekodiert nie ein Bild.** Das Format kommt aus den ersten Bytes (nie aus dem Dateinamen), zur Grösse wird nur der Kopf gelesen (mit begrenzten Schleifen); SVG und PDF lehnt der Server ab, wie die Datei auch heisst. Grenzen: 3 MB je Bild, 12 MB für alle Bilder, 4096 Pixel je Seite, 12 Megapixel, 12 wartende Bilder. Das Bild geht mit `Content-Security-Policy: default-src 'none'; sandbox`, `X-Content-Type-Options: nosniff` und `Cache-Control: private, no-store` hinaus.
- **Das Format des Plans wird streng geprüft**, beim Speichern und beim Zurückholen eines Backups: Kennungen, Namen (keine doppelten), höchstens 12 Stockwerke, 60 Räume je Stockwerk, 64 Ecken je Raum, 400 Sensoren auf dem Plan, 100 je Raum, nur `binary_sensor`-Entitäten, ganze Zahlen innerhalb des Plans.

## [1.111.0] - 2026-11-30

### Geändert

- **Empfangsprüfung: die Knöpfe stehen in derselben Reihenfolge und sehen aus wie bei den HealthCheck-Diensten.** In der Liste der Empfängergruppen steht der Verlauf ganz links, dann der Test, dann der Stift. Der Test ist das grüne Häkchen (kein Play-Symbol mehr; während eine Prüfung läuft, ist es der rote Stopp-Knopf). Das Fenster "Verlauf" zeigt oben rechts dasselbe grüne Häkchen.

## [1.110.0] - 2026-11-30

### Geändert

- **Empfangsprüfung, Expertenmodus: die Zeile der Wiederholungen heisst "Höchstens [20] Mal".** Die Beschriftung steht wie bei allen anderen Zeilen neben dem Feld, auch auf dem Handy (vorher war das lange Wort "Anzahl Wiederholungen" abgeschnitten oder stand über dem Feld).

## [1.109.0] - 2026-11-30

### Hinzugefügt

- **Empfangsprüfung, Expertenmodus: eine Vorschlags-Pille.** Zur roten Meldung (Wartezeiten länger als die Frist oder Wiederholungen, die nicht hineinpassen) gehört eine Pille mit dem berechneten Maximum, das gerade noch passt: die Anzahl der Wiederholungen oder die Wartezeit vor der letzten Stufe ("Wartezeit nach Stufe 1 auf 44 h 59 min setzen"). Ein Klick übernimmt es.

### Behoben

- **Empfangsprüfung, Expertenmodus: das Warnsymbol blieb ohne Text stehen.** Ohne Problem war die rote Meldung ausgeblendet, ihr Warnsymbol blieb aber sichtbar. Es verschwindet jetzt ganz.
- **Empfangsprüfung auf dem Handy:** "Anzahl Wiederholungen" steht jetzt über dem Feld, das Wort war abgeschnitten.

## [1.108.0] - 2026-11-30

### Hinzugefügt

- **Empfangsprüfung: Expertenmodus.** Der Schalter "Expertenmodus" steht im Formular unten links, neben Abbrechen und Speichern. Ist er an, wird der berechnete Wartetext zwischen den Stufen zu Feldern (Zahl mit Minuten, Stunden oder Tagen, 1 Minute bis 14 Tage): "Keine Antwort? Nächste Stufe nach" zwischen den gewählten Stufen und, bei eingeschaltetem "Bei fehlender Antwort erneut versuchen", "Keine Antwort? Von vorne beginnen nach" unter den Stufen mit einem Pfeil zurück nach oben. Beim Einschalten stehen in den Feldern die Werte der Automatik. Passen die Wartezeiten nicht in die Frist ("Ausfall gilt nach") oder die Wiederholungen nicht hinein, erscheint eine rote Meldung und "Speichern" bleibt gesperrt; nichts wird still gekürzt (der Server prüft dasselbe). Die Einstellungen tragen `expert` und `wait_after` und sind Teil des Backups.

### Geändert

- **Empfangsprüfung: die Anzahl der Wiederholungen erscheint nur im Expertenmodus.** Sonst gibt es immer 20 Wiederholungen, wie bisher gleichmässig über die Frist verteilt. Eine gespeicherte Anzahl gilt nur im Expertenmodus.

## [1.107.0] - 2026-11-30

### Geändert

- **Empfangsprüfung: die Meldungen von Stufe 2 und 3 werden am Ende ersetzt.** Am iPhone läuft die Anweisung zum Abräumen ("clear_notification") oft nur mit Hintergrundzeit, die Meldung blieb stehen. Nach der Prüfung ersetzt jetzt ein leiser Hinweis unter demselben Tag die Meldung mit Bild und die Push-Aktion ("Die Prüfung ist vorbei, du kannst diese Meldung löschen", ohne Bild, ohne Knopf, ohne Banner und Ton), so bleibt höchstens eine Meldung je Handy stehen, und die nächste Prüfung ersetzt sie wieder. Das Abräumen wie bisher (sofort, nach 30 Sekunden und nach 5 Minuten) folgt weiter: klappt es, ist auch der Hinweis weg. Der Tag der Meldungen ist jetzt je Gruppe und Gerät fest (ein Hash, nie ein Name; bisher war er je Prüfung zufällig), so ersetzen die Meldungen und der Hinweis der nächsten Prüfung die der vorigen, statt sich zu sammeln, und das späte Abräumen einer vorigen Prüfung endet, wenn eine neue beginnt. Eine Prüfung nur mit Stufe 1 sendet nichts. Am iPhone noch nicht geprüft.

## [1.106.2] - 2026-11-30

### Geändert

- **Empfangsprüfung: das Zeitfeld ist so breit wie das Zahlfeld der Tage** (72 px, bisher 96 px).

## [1.106.1] - 2026-11-30

### Behoben

- **Empfängergruppen: die Knöpfe stehen in jeder Zeile an derselben Stelle.** Eine Gruppe von Home Assistant lässt den Platz des Papierkorbs leer, so stehen Play, Verlauf und Stift in allen Zeilen genau übereinander (auf dem Handy und am Computer).
- **Empfangsprüfung, Uhrzeit am iPhone:** die Uhrzeit stand noch immer mitten im Feld. Das iPhone zeichnet sein eigenes Zeitfeld und zentriert es, das lässt sich nicht ändern. Auf Geräten mit Touch zeigt jetzt ein gewöhnliches Feld die Zeit links und in der Zeilenmitte, und das echte Zeitfeld liegt unsichtbar darüber und öffnet beim Tippen die Auswahl des iPhones. Das Feld ist ausserdem schmaler (96 px). Am Computer bleibt es das echte Feld (am iPhone noch nicht geprüft).

## [1.106.0] - 2026-11-30

### Geändert

- **Einrichtungsassistent: die Animation auf der letzten Seite läuft auch bei "Bewegung reduzieren"** (wie der Zauberstab), sie fehlt also an einem Computer mit dieser Einstellung nicht mehr.
- **Fenster des Selbsttests: die ganze Fläche einer Kachel ist ein Knopf.** Ein Tipp irgendwo auf "Keine Probleme gefunden", "… Einträge geprüft" und "Empfangsprüfung" öffnet die Liste (Enter und Leertaste gehen mit der Tastatur); der runde Pfeil bleibt als Zeichen.

### Behoben

- **Empfangsprüfung, Zeitfeld am iPhone:** die Uhrzeit ("10:00") stand mitten im Feld und zu hoch; sie steht jetzt links wie in den anderen Feldern (das iPhone zentriert sie von sich aus; am iPhone noch nicht geprüft).

### Hinzugefügt

- **Empfangsprüfung: der Verlauf zeigt, wann die nächste Prüfung geplant ist** ("Nächste Prüfung: Heute, 10:00", "Morgen, …", sonst Wochentag und Datum), rechts neben dem Zustand im Kopf, auf dem Handy darunter. Nur bei eingeschalteter Prüfung.

## [1.105.1] - 2026-11-30

### Hinzugefügt

- **Kachel "Empfangsprüfung" im Fenster des Selbsttests:** unter "Was prüft der Selbsttest?" zeigt eine Kachel auf einen Blick, ob die Empfangsprüfung in Ordnung ist (aus, erreicht, keine Bestätigung, läuft, noch kein Ergebnis), mit den Zahlen aller Gruppen; der runde Pfeil öffnet die Empfängergruppen. Ohne eine Gruppe gibt es die Kachel nicht.

### Geändert

- **Empfangsprüfung: bis zu 500 Wiederholungen** (bisher 20). Bei Fristen von Tagen waren 20 Wiederholungen zu wenig; der Abstand ist automatisch und nie unter 30 Sekunden, 500 deckt also stündliche Prüfungen über 14 Tage.
- **Empfangsprüfung: die Wartezeit steht zwischen den Stufen.** Die Zeile unter einer Stufe nennt jetzt, wie lange die Prüfung auf eine Antwort wartet, bevor die nächste Stufe folgt ("Keine Antwort nach 7 min 30 s? Dann weiter mit:"), gerechnet wie auf dem Server aus Frist und Anzahl der Wiederholungen; sie folgt beim Tippen.

## [1.105.0] - 2026-11-30

### Geändert

- **Empfangsprüfung, Rhythmus:** zur Wahl stehen minütlich, stündlich, täglich, wöchentlich, monatlich, alle 3 Monate. Bei minütlich, stündlich und täglich erscheint ein Feld, wie oft: "alle 5 Minuten", "alle 10 Stunden", "alle 3 Tage" (1 Minute bis 365 Tage). Wochentag und Uhrzeit erscheinen nur, wo sie etwas bewirken: minütlich und stündlich haben keines von beiden, täglich nur die Uhrzeit, wöchentlich und länger beides. "Eigener Abstand" gibt es nicht mehr (die Zahl steckt in jedem Abstand).
- **Raster des Verlaufs feiner, wie beim HealthCheck-Protokoll:** eine Zelle je 5 Minuten (3 Stunden, 36 Zellen), 15 Minuten (12 Stunden, 48), 30 Minuten (1 Tag, 48), 1 Stunde (7 Tage, 168), 6 Stunden (30 Tage, 120); so sieht man auch Prüfungen jede Minute oder alle paar Minuten. 6 Monate (Wochen) und 1 Jahr (Monate) wie bisher. Ab 7 Tagen nennt eine Zelle Tag und Uhrzeit.
- **Formular der Empfangsprüfung:** die Beschriftungen stehen rechtsbündig dicht vor ihrem Feld, alle Felder sind gleich breit (176 px) und enden am selben rechten Rand, die Zahlfelder (Abstand, Frist, Anzahl der Wiederholungen) sind gleich klein und stehen genau übereinander (Variante B des Mockups `empfangspruefung-felder-v1`). Das Zeitfeld kann nicht mehr über den Rand ragen.

### Behoben

- **Texte zur Meldung mit Bild berichtigt:** Stufe 2 geht nicht unsichtbar hinaus. Am iPhone kommt sie ohne Banner und Ton an, ist aber im Mitteilungszentrum sichtbar; die Aussage in 1.104.0, sie werde sofort entfernt und man sehe sie normalerweise nie, war falsch. Formular, Erklärung und Handbuch sagen es jetzt, und das Handbuch nennt, dass der stille Befehl (Stufe 1) am iPhone oft nur klappt, wenn die Companion App geöffnet wird.
- **Meldungen der Empfangsprüfung werden später noch einmal abgeräumt:** die erste Anweisung zum Abräumen kommt gleich nach der Bestätigung, oft bevor die Meldung angezeigt ist. Sie wird jetzt nach 30 Sekunden und nach 5 Minuten wiederholt (eine Hintergrundaufgabe, die nie eine Prüfung aufhält). Ob das Handy folgt, entscheidet iOS (am iPhone noch nicht geprüft).
- **Der Verlauf der Empfangsprüfung aktualisiert sich bei einer Prüfung nach Zeitplan von selbst:** bisher merkte das offene Fenster nichts, wenn eine Prüfung ohne Klick begann oder endete (Kopf "Wird geprüft", Knopf Play/Stopp, Raster, Liste). Jeder Abruf der Daten (alle 30 Sekunden) zieht den offenen Verlauf jetzt nach, und solange eine Prüfung läuft, wird der Stand alle 3 Sekunden geholt.
- **Das Formular einer Gruppe öffnet sich am Computer so breit wie die Fenster dahinter** (die Liste und der Verlauf).

## [1.104.1] - 2026-11-30

Nicht veröffentlicht; enthalten in 1.105.0.

### Behoben

- **Empfangsprüfung: die Meldungen tragen jetzt das Symbol von Alarmageddon** links, wie jede andere Meldung von Alarmageddon (die Meldung mit Bild der Stufe 2 und die Push-Meldung der Stufe 3 hatten keines). Die Aussage in 1.104.0, das Symbol lasse sich am iPhone nicht ändern, war falsch und ist entfernt.
- **Formular einer Gruppe von Home Assistant:** unter dem Titel steht kein Dienstname (`notify.…`) mehr, nur der Name und der Hinweis.
- **Pfeile zwischen den Stufen:** eine dünne Linie mit Pfeilspitze unter der Kachel statt eines runden Knopfes mit Winkel, der wie ein Aufklapp-Knopf aussah.
- **Formular der Empfangsprüfung:** das Zeitfeld ragt am iPhone nicht mehr über den rechten Rand (es wird ohne das Aussehen des Systems und mit der Breite seiner Spalte gezeichnet; am iPhone noch nicht geprüft).

## [1.104.0] - 2026-11-29

### Hinzugefügt

- **Empfangsprüfung, neue Rhythmen:** jede Minute, stündlich und täglich, dazu "Eigener Abstand" (1 Minute bis 365 Tage in Minuten, Stunden oder Tagen, zum Beispiel alle 5 Minuten). Wochentag und Uhrzeit bleiben stehen und sind ausgegraut, wenn sie nichts bewirken (bei jedem Abstand kein Wochentag, die Uhrzeit nur bei täglich oder Tagen). Ein eigener Abstand holt nichts nach, startet nie eine zweite Prüfung, solange eine läuft, und die Zeiten, die während einer langen Prüfung verstrichen, gelten als erledigt.
- **Pfeile zwischen den Stufen:** im Formular sind die drei Stufen von oben nach unten verbunden ("Keine Antwort? Dann weiter mit:"), damit die Reihenfolge klar ist.
- **Verlauf:** eine Liste aller Prüfungen mit der Pille "Nur Auffälliges" (ausgefallen oder erst mit Stufe 2 oder 3 bestätigt) statt der zwei Reiter "Ereignisse" und "Alle Prüfungen", die fast immer dasselbe zeigten.

### Geändert

- **"Bei fehlender Antwort erneut versuchen":** statt des freien Felds "Wiederholen alle" gibt es einen Schalter (Standard an) und die Anzahl der Wiederholungen (1 bis 20, Standard 3), allein in einer eigenen Zeile. Der Abstand ist immer automatisch: die Wiederholungen verteilen sich gleichmässig über die Frist (Frist geteilt durch Wiederholungen + 1, nie schneller als alle 30 Sekunden), und die Wartezeiten der Stufen sind Anteile einer Runde (25 %, 25 %, 50 %) statt fester 1, 3 und 30 Minuten. Bisher endeten die Wiederholungen nach der gewählten Anzahl im Abstand von 15 Minuten (mit 20 Wiederholungen nach 5 Stunden einer Frist von 3 Tagen); jetzt decken sie die ganze Frist ab. Einstellungen mit freiem Abstand werden übernommen: 0 = nie wird "aus", alles andere "an" mit 20 Wiederholungen.
- **Meldung mit Bild ist leise, und die Texte sagen es:** Stufe 2 geht ohne Banner und Ton hinaus und wird sofort wieder entfernt, sobald das Handy das Bild geladen hat, du siehst sie also normalerweise nie (Entscheid des Nutzers). Formular, Erklärung und Handbuch nennen sie nicht mehr "sichtbar".
- **Kurze Erklärung:** der Text "Was ist die Empfangsprüfung?" ist viel kürzer (Wozu, Stufen, keine Antwort, Gut zu wissen).
- **Symbol vor dem Schalter:** im Formular beginnt jede Zeile mit der Symbolkachel, dann der Schalter, dann der Text, wie überall.
- **Meldung auf dem Handy:** Absender ist "Alarmageddon" (Untertitel), der Gruppenname steht nicht mehr da (er stand doppelt und sagte dem Empfänger nichts), und der Text sagt, warum die Meldung kommt: in regelmässigen Abständen, damit Alarmageddon prüfen kann, ob das Handy noch erreichbar ist, mit der Bitte, "Habe ich erhalten" zu tippen.
- **Ein Test sieht aus wie jede andere Prüfung:** keine eigene Farbe, keine Marke "Test" und keine Spalte "Auslöser" im Verlauf, damit die Grafik zeigt, welche Stufe (1, 2 oder 3) getestet wurde. Die Farben der Stufen unterscheiden sich stärker (grün, blau, orange, rot).
- **Formular:** alle Felder sind zwei genau gleich breite Hälften (Eingabe links, Auswahl rechts); der Rhythmus steht allein in der ersten Zeile, darunter Wochentag und Uhrzeit nebeneinander.

### Entfernt

- **"Alle 6 Monate" und "Jährlich"** gibt es im Rhythmus nicht mehr (Entscheid des Nutzers). Eine gespeicherte Einstellung mit einem von beiden prüft ab jetzt alle 3 Monate, nie seltener.

### Behoben

- Der Schalter im Formular hiess "Gerät wechseln" (ein Textschlüssel war doppelt vergeben); er heisst jetzt "Überwachen, ob Meldungen bei diesen Geräten ankommen".
- Bei ausgeschalteter Prüfung zeigte die Karte zwei Striche unter dem Schalter; jetzt nur die Umrandung.
- Wochentag und Uhrzeit sind immer zwei genau gleich breite Hälften, auch auf einem schmalen Handy und egal, wie breit der Browser ein Zeitfeld von sich aus zeichnet (der Browser der CI zeichnete es breiter).

## [1.103.0] - 2026-11-29

### Hinzugefügt

- **Eigene Meldungsart "Empfangsprüfung":** unter Konfiguration › Meldungen › Wartungsmeldungen eine Karte mit Schalter, Test (Play) und Stift wie bei Selbsttest und HealthCheck. Ein Gerät, das nicht bestätigt hat, geht als diese Meldung hinaus (eigene Empfänger, eigener Text und "bleibt in Home Assistant stehen", Standard an, nicht kritisch) und nicht mehr als "Selbsttest"; der Befund selbst bleibt im Selbsttest. Je Gerät einmal, erst nach einer Bestätigung wieder.
- **"Was ist die Empfangsprüfung?":** ein aufklappbarer Text unter der Liste der Empfängergruppen und im Formular erklärt die Stufen, den Ablauf und den Zusammenhang mit Selbsttest, Wartungsmeldung und HealthCheck-Diensten.
- **Ablauf im Formular:** eine Zeitleiste "So läuft es ab" folgt den gewählten Stufen, der Frist und der Wiederholung sofort.

### Geändert

- **Verlaufsfenster wie das Protokoll der HealthCheck-Dienste neu gebaut:** dieselben Bausteine (Kopf mit Auswahl und runden Knöpfen, Reiter und Zeitraum mit gleitender Kapsel, Kennzahlen, Raster mit einer Zeile je Gerät in den Farben der Stufen, Liste mit Suche und Sortierung, die scrollt, während der Kopf stehen bleibt). Vorher war das Fenster eine vereinfachte eigene Fassung.
- **Liste der Empfängergruppen:** die Zeile mit dem Dienstnamen (`notify.…`) entfällt, Name, Marke und Schloss stehen zusammen, auf dem Handy haben die Knöpfe eine eigene Zeile. Das Kontrollkästchen "Nicht verwendete Gruppen anzeigen" ist jetzt ein grosser Schalter mit Zähler; gibt es nichts zu zeigen, ist er ausgegraut und sagt es.
- **Formular:** die Einheiten von "Ausfall gilt nach" und "Wiederholen alle" sind vollständig lesbar (Minuten, Stunden, Tage), Rhythmus und Wochentag stehen nebeneinander.

### Behoben

- **CI:** das Suchfeld der Liste der Empfängergruppen wurde bei breiterer Schrift vom Kontrollkästchen überdeckt (Test `groupsui`).

## [1.102.0] - 2026-11-29

### Hinzugefügt

- **Empfangsprüfung für Empfängergruppen:** eine Gruppe kann nach Zeitplan prüfen, ob Meldungen bei jedem Handy ankommen. Standardmässig aus; je Gruppe unter Konfiguration › Meldungen › Empfängergruppen einzustellen (Stift, auch bei Gruppen von Home Assistant). Drei Stufen, jede ein- und ausschaltbar (mindestens eine): ein stiller Befehl (auf dem Handy unsichtbar), eine Meldung mit Bild (das Handy lädt das Bild, das bestätigt es) und eine Push-Aktion "Habe ich erhalten" (fragt nach Bestätigung). Sie läuft nur nach dem gewählten Zeitplan (wöchentlich, monatlich, alle 3 oder 6 Monate, jährlich; Wochentag und Uhrzeit; Standard monatlich, Sonntag, 10:00), nie beim Scharfschalten. "Ausfall gilt nach" (1 Minute bis 14 Tage, Standard 3 Stunden) beginnt mit der Prüfung; die Wartezeiten der Stufen werden auf die verbleibende Zeit gekürzt. Innerhalb dieser Zeit werden die leisen Stufen wiederholt (Standard automatisch, alle 15 Minuten oder bei kurzer Frist früher; eigener Abstand von 1 Minute bis 14 Tagen, 0 = nie); die Push-Aktion geht einmal hinaus. Ein Gerät, das nicht rechtzeitig bestätigt, ist ein Befund des Selbsttests (Meldung "Selbsttest" an die Wartungs-Empfänger, Fehler an die HealthCheck-Dienste wie bei jedem Befund) und verschwindet, wenn das Gerät wieder bestätigt. Dienste ohne Zustellnachweis (alles ausser `notify.mobile_app_*`) sind "nicht prüfbar", nie ein Fehler. Die Liste zeigt den Stand je Gruppe, einen Play-Knopf (jetzt prüfen, rot während der Prüfung, bricht sie ab), den Verlauf und den Stift; das Kontrollkästchen "Nicht verwendete Gruppen anzeigen" zeigt Gruppen von Home Assistant, die nirgends Empfänger sind (standardmässig ausgeblendet). Das Fenster "Verlauf" zeigt Verlauf (ein Punkt je Prüfung und Gerät in vier Farben), Bestätigungszeit und Gerät (Name und Dienst zum Kopieren) mit Zeiträumen von 3 Stunden bis 1 Jahr, Suche und Sortierung. Teil des Backups und von "Gemeinsame Daten zurücksetzen". Die Adresse des Bildes enthält einen Code, der nur während der Prüfung gilt; nichts Geheimes wird angezeigt, protokolliert oder im Backup abgelegt.

### Bekannte Grenzen

- Am iPhone getestet: Stufe 1 und Stufe 2. Nicht getestet: Stufe 3, die leise Form der Stufe 2 und Android.

## [1.101.0] - 2026-11-29

### Hinzugefügt

- **Eine Gruppe von Home Assistant als Mitglied wird aufgelöst:** wählst du eine Gruppe, die Home Assistant selbst mitbringt, als Mitglied einer Empfängergruppe, werden ihre Handys einzeln hinzugefügt (Stand von jetzt; spätere Änderungen an dieser Gruppe werden nicht übernommen), und ein oranger Hinweis sagt es. Doppelte werden einmal übernommen, verschachtelte Gruppen werden verfolgt (eine Schleife endet), jedes Handy lässt sich einzeln entfernen. Die Auswahl nennt eine solche Gruppe mit ihrer Mitgliederzahl.
- **Der Selbsttest prüft die Mitglieder der Empfängergruppen:** eine Gruppe, die irgendwo als Empfänger verwendet wird (Standard-Empfänger, Meldungsarten, Aktionen, "Alarm endet", feste Meldungen, Regeln der Überwachung), wird auf ihre Mitglieder geprüft. Fehlt ein Dienst, gibt es einen Befund (einen je Dienst, mit allen Gruppen, die ihn nennen); gibt es kein Mitglied mehr (oder hat die Gruppe keines), ist die Gruppe leer und der Befund schwerer, denn die Meldung ginge an niemanden. Gruppen, die Home Assistant mitbringt, werden ebenso geprüft (beheben lässt sich dort). Gruppen, die niemand verwendet, werden nicht geprüft; eine Gruppe innerhalb einer verwendeten Gruppe gilt als verwendet (Verschachtelung wird verfolgt, eine Schleife endet). Die Statuskachel zählt die Befunde, die Mitglieder stehen in der Liste "Geprüft". Die Prüfung liest nur und ruft nie einen Dienst auf. Im Fenster "Empfängergruppen" weist ein Hinweis auf eigene Gruppen mit Befunden hin.

### Behoben

- **Home-Assistant-Logo fehlte im Fenster "Empfängergruppen" (Handy):** das Modul der Gruppen lud `common.js` ohne den Cache-Buster der Seite, deshalb konnte die App eine ältere Kopie aus ihrem Zwischenspeicher nehmen (leere Stelle statt Logo). Es lädt jetzt wie alle anderen Module; ein Test prüft, dass kein Modul ein anderes ohne Cache-Buster importiert.
- **Suchfelder ohne Knopf zum Leeren (X):** im Fenster "Empfängergruppen" erschien das X beim Tippen nicht; die Sensorsuche im Einrichtungsassistenten und die Suche bei der Wahl der Aktion eines Schritts der Überwachung hatten keines. Jedes Suchfeld zeigt jetzt das X, sobald etwas getippt ist (Grundregel); ein Test prüft, dass kein Suchfeld ohne es gebaut wird.

## [1.100.1] - 2026-11-29

### Geändert

- **Klarere Symbole im Fenster "Empfängergruppen":** die Pille "Von Alarmageddon" zeigt das Schild, die Pille "Von Home Assistant" das Logo von Home Assistant (kein Schloss mehr). In der Tabelle trägt die Marke "Home Assistant" das Logo; das Schloss steht getrennt daneben und bedeutet nur "nur lesbar".

### Behoben

- **Knöpfe Bearbeiten und Entfernen einer Gruppe (Handy):** Stift und Papierkorb stehen immer in einer Zeile, der Papierkorb rechts. Reicht der Platz neben dem Text nicht, beginnen sie eine Zeile darunter, und der Eintrag wächst nach unten (vorher standen sie untereinander).

## [1.100.0] - 2026-11-29

### Hinzugefügt

- **Empfängergruppen:** mehrere Handys oder andere Benachrichtigungsdienste unter einem Namen. Eine Gruppe ist ein eigener Dienst `notify.<name>` (zum Beispiel `notify.familie`), der Titel, Nachricht und `data` (kritische Push-Meldungen, Aktionsknöpfe) unverändert an alle Mitglieder weitergibt. Er steht in ganz Home Assistant bereit, auch für eigene Automationen, und lässt sich wie jeder andere Dienst als Empfänger wählen. Unter Konfiguration › Meldungen steht ganz oben ein neues Kapitel "Empfängergruppen" (Zusammenfassung, "Gruppe hinzufügen", "Gruppen anzeigen", wie bei Routinen und Codes); das Fenster listet die Gruppen mit Suche, Filterpillen (Alle, Von Alarmageddon, Von Home Assistant) und einer Tabelle mit den Mitgliedern; Gruppen, die Home Assistant selbst mitbringt (Benachrichtigungsart `group`), stehen mit in der Liste, nur lesbar und mit der Marke "Home Assistant". Der Einrichtungsassistent hat oben im Schritt "Meldungen" eine Zeile mit einem Knopf, der dasselbe Fenster öffnet. Der Name wird zum Dienstnamen und lässt sich danach nicht mehr ändern (Automationen und Empfänger nutzen ihn); ein Name, den es als Dienst schon gibt, wird abgelehnt, ein vorhandener Dienst nie überschrieben. Ein Mitglied, das scheitert, hängt (Grenze 10 Sekunden) oder fehlt, hält die übrigen nie auf. Eine Gruppe kann keine andere Gruppe enthalten. Die Gruppen sind Teil des Backups und von "Gemeinsame Daten zurücksetzen". Warum nicht die Gruppen aus den Helfern von Home Assistant: sie bestehen aus Benachrichtigungs-Entitäten, die Companion App bietet aber nur den älteren Dienst `notify.mobile_app_*`.

### Geändert

- **Ein Code, der mit einem Benutzer von Home Assistant verknüpft ist, trägt dessen Namen:** im Formular "Code hinzufügen" ist das Feld "Name" gesperrt und zeigt den Namen des gewählten Benutzers ("Folgt dem Namen dieses Benutzers in Home Assistant"). Wird der Benutzer in Home Assistant umbenannt, gilt der neue Name sofort überall: in der Liste der Codes, bei "geändert von" und in den Protokolleinträgen ab dann, ob der Benutzer im Panel schaltet oder den Code tippt. Ohne Benutzer behält der Code seinen eigenen Namen, auch wenn der Benutzer in Home Assistant gelöscht wird (der letzte Name gilt als Rückfall). Ältere Protokolleinträge behalten den Namen, mit dem sie geschrieben wurden.

## [1.99.1] - 2026-11-29

Nicht veröffentlicht; enthalten in 1.100.0.

### Geändert

- **Hinweise im Fenster "Zurücksetzen" fallen mehr auf:** "Das Protokoll ist nicht Teil eines Backups." beginnt mit einem gelben Warndreieck, "Nur bei der letzten verbleibenden Anlage verfügbar." mit einem roten Kreuz, beide in der Grösse der Schrift.

### Behoben

- **Die Akzentfarbe wechselt mit der Anlage:** beim Wechsel der Anlage im Auswahlfeld blieb die Farbe der vorigen Anlage stehen, bis man die Seite neu lud. Die Farbe folgt jetzt sofort der gewählten Anlage.
- **Eine neu hinzugefügte Anlage erscheint sofort:** nach "Anlage hinzufügen" konnte die neue Anlage fehlen (der Assistent öffnete sich nicht), bis man das Panel verliess und neu öffnete, weil eine Anlage erst erscheint, wenn sie geladen ist. Der Server antwortet jetzt, wenn die Anlage geladen ist, und das Panel fragt einige Sekunden lang nach, falls sie noch fehlt.

- **"Zurücksetzen" und "Löschen" öffnen auf dem Handy oben:** die Fenster standen ganz heruntergescrollt. Das Feld für den Namen liegt unten, und sein Fokus öffnet die Tastatur, worauf iOS zum Feld scrollt. Auf dem Handy bekommt das Feld jetzt keinen Fokus mehr (die Tastatur kommt beim Antippen), und das Fenster beginnt immer oben; am Computer behält das Feld den Fokus.

## [1.99.0] - 2026-11-29

### Geändert

- **Alle Rückfragen und kleinen Fenster mit Symbol im Titel:** "Änderungen verwerfen?" und die übrigen Rückfragen (Aktion testen, Gruppe verschieben, Kopieren, Dienst löschen, Protokoll löschen, Ton löschen) zeigen ein Warnsymbol auf orangem Grund; "Backup löschen", "Code entfernen" und die zweite Warnung beim "Zurücksetzen" die rote Kachel der Danger Zone (Papierkorb, Kreispfeil); die Eingabe des Codes beim Scharf- und Deaktivieren die Kachel der Codes. Gleiche Schrift wie alle anderen Fenster.
- **Jedes Fenster mit Symbol im Titel:** "Ansicht", "Sensoren hinzufügen", "Voreinstellungen je Sensorart", "Aktion hinzufügen", "Routine hinzufügen", "Schritt bearbeiten" und die übrigen Fenster der Überwachung, "Messwerte hinzufügen" und die beiden Rückfragen des Einrichtungsassistenten ("Assistent später fortsetzen?", "Änderungen verwerfen?") zeigen jetzt die Symbolkachel und die Schrift der übrigen Fenster. Ein Test (`tests/test_panel_titles.py`) hält schlichte Titel fern.
- **Papierkorb an den Aktionskarten wie die übrigen Knöpfe:** der Papierkorb an den Karten unter Konfiguration › Aktionen ist nicht mehr rot, sondern hat die Farbe der anderen runden Knöpfe.
- **Einrichtungsassistent, Schritt "Meldungen": Kapitel "Meldungen testen":** die Karte "Kommen die Meldungen an?" trägt einen Kapiteltitel mit Strich davor, wie die übrigen Karten des Schritts.
- **"Alarmageddon-Backup" in jedem Titel:** die Titel des Kapitels und der Fenster (Alarmageddon-Backup, erstellen, wiederherstellen, löschen, Liste der Backups, "Was ist im Alarmageddon-Backup?") und der Titel der Meldung "das automatische Alarmageddon-Backup ist gescheitert" nennen es so, zur Unterscheidung vom Backup von Home Assistant. Im Fliesstext bleibt es "Backup".
- **"Was ist im Alarmageddon-Backup?" als Liste:** jeder Punkt steht in einer eigenen Zeile unter den Zwischentiteln "Je Anlage", "Für alle Anlagen" und "Nicht enthalten".
- **Symbole der Kapitel immer eingefärbt, Fenster mit demselben Symbol in derselben Farbe wie ihre Zeile:** die Kacheln von Codes, Eigene Töne, Backup, Routinen und HealthCheck werden nicht mehr grau, solange es noch nichts gibt; Zeile und Fenster, das sie öffnet, zeigen dasselbe Symbol in derselben Farbe. "Ansicht", "Voreinstellungen je Sensorart" und die Fenster zum Hinzufügen nehmen wie ihre Knöpfe die Akzentfarbe. Eine neue Suite (`dlgicons-e2e`) vergleicht zehn Paare aus Zeile und Fenster in beiden Sprachen, am Computer und auf dem Handy, hell und dunkel.
- **Codes überall violett:** das Symbol der Codes (Zeile, Fenster, Einrichtungsassistent, Zusammenfassung) ist in jedem Zustand violett (Purpur, etwas röter als die Routinen), auch wenn es noch keine Codes gibt; es war stellenweise grau oder türkis.


## [1.98.0] - 2026-11-28

### Geändert

- **Zurücksetzen fragt ein zweites Mal:** "Zurücksetzen" im Fenster öffnet jetzt eine weitere Warnung mit dem Namen der Anlage, was als Nächstes geschieht (mit oder ohne Backup, Protokoll und gemeinsame Daten) und einem roten Knopf "Zurücksetzen"; erst dieser setzt zurück. "Abbrechen" dort lässt das erste Fenster offen.
- **Fenster Zurücksetzen, Texte:** "Das Protokoll ist nicht Teil eines Backups." steht fett in einer eigenen Zeile unter "Auch Protokoll und Aufzeichnungen löschen". "Auch gemeinsame Daten zurücksetzen" sagt nicht mehr, warum es angeboten wird; bei mehreren Anlagen steht es ausgegraut (nicht schaltbar) mit dem Hinweis "Nur bei der letzten verbleibenden Anlage verfügbar." da, statt ausgeblendet zu sein.
- **Fenster Zurücksetzen: "Was ist im Backup?":** unter dem Schalter "Vorher ein Backup erstellen" zeigt dieselbe aufklappbare Liste wie im Fenster "Backups anzeigen", was ein Backup enthält und was nicht (beim Öffnen zugeklappt).
- **Fenster Zurücksetzen kürzer und klarer:** die Texte sind gekürzt, der Zusatz "(unten einschalten, um sie zu entfernen)" ist weg, und unter "Das bleibt" stehen die Voreinstellungen und Meldungen aller Anlagen, die HealthCheck-Dienste und die eigenen Töne als eigene Punkte (mit ihrer Anzahl).
- **Fenster Löschen listet auf, was bleibt:** die anderen Anlagen, Voreinstellungen je Sensorart, Empfänger und Einstellungen der Meldungen, HealthCheck-Dienste, eigene Töne und Backups, je als eigener Punkt (statt mehrerer Dinge in einem Satz).
- **Zurücksetzen: Name der Anlage eintippen:** wie beim Löschen hat das Fenster "Zurücksetzen" ein Kapitel "Bestätigung"; der rote Knopf "Zurücksetzen" ist erst frei, wenn der Name getippt ist (Leerzeichen am Rand zählen nicht). Danach folgt die zweite Warnung.
- **Fenster Löschen bei der letzten Anlage:** unter "Das verschwindet" stehen zusätzlich die gemeinsamen Verläufe (Selbsttest, Protokoll der HealthCheck-Dienste, Wartung, Sensorstatistik, Empfang), die mit der letzten Anlage gelöscht werden.
- **"Was ist im Backup?" ohne "Hauptcode":** den Hauptcode gibt es seit 1.90.0 nicht mehr; der Text nennt nur noch "Codes".
- **Fenster Akzentfarbe mit dem Symbol seiner Zeile:** der Titel zeigt dieselbe neutrale Palette mit Farbpunkten wie die Zeile unter Konfiguration › Anlage, statt der orangen Palette.
- **Fenster "Alarmanlage umbenennen" und "Alarmanlage hinzufügen" mit Symbol:** die Titel tragen die Symbolkachel und die Schrift der übrigen Fenster (Stift, Plus) statt schlichtem Text.
- **Fenster "Zurücksetzen" und "Löschen" mit dem Symbol ihrer Zeile:** die Titel zeigen die rote Symbolkachel der Danger Zone (Kreispfeil, Papierkorb) in der Schrift der übrigen Fenster, statt eines kleinen Warndreiecks.
- **Seite "Fertig" wartet etwas länger vor der Welle:** der Haken und der Text "Die Anlage ist bereit" stehen 0,7 Sekunden länger, bevor sich die Welle ausbreitet, damit man den Text lesen kann.

### Behoben

- **Jeder Schritt des Einrichtungsassistenten beginnt oben:** wer auf einer langen Seite weit nach unten scrollte und "Weiter" tippte, blieb auf der nächsten Seite unten, und die Animation auf "Fertig" lief an der falschen Stelle. Inhalt, Elternelemente und die Seite stehen jetzt wieder oben, nach dem Zeichnen noch einmal (bis man den Inhalt selbst anfasst).

## [1.97.0] - 2026-11-28

### Hinzugefügt

- **Einrichtungsassistent: neuer Schritt "Voreinstellungen" nach "Sensoren":** dieselbe Ansicht wie im Fenster "Voreinstellungen je Sensorart" (Tabelle mit einem Kästchen je Option, "Auf Sensoren anwenden", "Standard wiederherstellen"), als eigener Schritt. "Weiter" speichert die Voreinstellungen (nur bei einer Änderung), "Zurück" führt zu den Sensoren. Die Voreinstellungen gelten für alle Anlagen. Der Assistent hat nun acht nummerierte Schritte (Fortschrittsstriche und Schrittliste wachsen um einen), die Zusammenfassung auf der letzten Seite zeigt die Voreinstellungen.

## [1.96.0] - 2026-11-28

Nicht veröffentlicht; enthalten in 1.97.0.

### Geändert

- **Einrichtungsassistent mit denselben Farben wie die Einstellungen:** die Modi und "Immer aktiv" sind rot, "Zeit zum Verlassen" orange, "Zeit zum Deaktivieren" blau, die Überwachung orange (auch in der Zusammenfassung auf der letzten Seite, dort zusammen mit dem Code).
- **Farbe des Nachalarms:** sein Symbol ist rotorange (ein erneuter Alarm) statt in der Farbe der Anlage.
- **Einzelne Knöpfe so gross wie die anderen (Handy):** "Assistent starten", "Zurücksetzen" und "Löschen" sind genau die halbe Zeile breit und linksbündig, wie jeder Knopf eines Paars (zum Beispiel "Fortsetzen" und "Nicht mehr anzeigen").
- **Zurücksetzen und Löschen: der Name steht im Titel:** die Zeile heisst ""Name" zurücksetzen" bzw. ""Name" löschen", der Knopf trägt nur das Symbol und "Zurücksetzen" oder "Löschen"; die Beschreibung wiederholt den Namen nicht mehr.
- **Farben der Zeiten (Konfiguration › Anlage › Zeiten):** "Ausgangsverzögerung" ist orange, "Eingangsverzögerung" blau und "Bestätigungsfenster" grün, statt alle drei in der Farbe der Anlage.

## [1.95.0] - 2026-11-28

### Hinzugefügt

- **Einrichtungsassistent: Animation auf der Seite "Fertig":** die sieben Striche des Fortschritts lösen sich, wirbeln zur Mitte und werden zum Schild, der Haken zeichnet sich, eine einzelne Welle in Schildform dehnt sich aus, und das Schild fliegt nach oben, wird kleiner und bleibt als kleines Schild mit Haken vor dem Titel stehen. Rund 4 Sekunden, läuft einmal je Aufruf der Seite (nicht bei jedem Neuzeichnen), hält nie einen Klick auf, endet sofort beim Verlassen der Seite und fehlt bei "Bewegung reduzieren" (das kleine Schild steht sofort da). Reine CSS-Animation (`panel/celebrate.js`).
- **Einrichtungsassistent: Fusszeile mit Symbolen:** "Zurück" trägt auf jeder Seite einen Pfeil nach hinten davor, "Fertig" einen Haken (neben "Weiter" mit dem Pfeil nach vorn).
- **Einrichtungsassistent: "Später" mit Uhr-Symbol:** der Knopf "Später" oben rechts trägt dasselbe Uhr-Symbol wie "Morgen wieder anzeigen" im Fenster danach (auch auf dem Handy).
- **Einrichtungsassistent, Handy: die Striche der erledigten Schritte sind Knöpfe:** ein Tipp auf einen grünen Strich oben springt zu diesem Schritt zurück (die späteren Striche bleiben gesperrt, wie die Liste der Schritte am Computer).

### Geändert

- **Farben der Modi-Zeilen (Konfiguration › Anlage):** die Symbole von "Anwesend", "Abwesend", "Nacht" und "Immer aktiv" sind rot, das von "Überwachung" orange, wie die Reiter der Modi bei den Aktionen; ein ausgeschalteter Modus ist grau.
- **Das Fenster "Zurücksetzen" zeigt genau, was passiert:** die Listen "Das wird entfernt", "Das bleibt" und "Danach" folgen den Schaltern (Backup, Protokoll und Aufzeichnungen, gemeinsame Daten) und nennen die echten Zahlen dieser Anlage (Sensoren, Codes, Schritte der Aktionen, Routinen, Regeln der Überwachung, mit gemeinsamen Daten auch HealthCheck-Dienste und eigene Töne). Die Warnung darüber sagt, ob ein Backup entsteht.
- **Zwei Knöpfe in einer Zeile teilen sich auf dem Handy die Breite:** "Fortsetzen" und "Nicht mehr anzeigen" auf der Karte des Assistenten nehmen je die Hälfte der Zeile, wie alle anderen Zeilen. Regel in den Gestaltungsregeln.
- **Kapitel Allgemein:** "Umbenennen" und "Akzentfarbe ändern" stehen auf dem Handy linksbündig und gleich breit; die Zeile "Name" hat eine eigene Farbe, die Akzentzeile ein neutrales Palettensymbol mit Farbpunkten.

### Behoben

- **"Das hat nicht geklappt: [object Object]" nach dem Wiederöffnen der App:** ein unbekannter Fehler direkt nach der Rückkehr in die App (Verbindung noch im Aufbau) zeigt keine Meldung mehr; das Panel wiederholt einmal still und zeigt erst einen zweiten Fehler hintereinander. Ein Fehlerobjekt ohne Text steht nie mehr als "[object Object]" da.

## [1.94.0] - 2026-11-28

### Hinzugefügt

- **Zurücksetzen mit zwei weiteren Schaltern:** das Fenster "Zurücksetzen" bietet jetzt "Auch Protokoll und Aufzeichnungen löschen" (Protokoll, Alarmaufzeichnungen und gemerkter Stand dieser Anlage; immer angeboten) und "Auch gemeinsame Daten zurücksetzen" (Voreinstellungen je Sensorart, Meldungen, Anzeige der Namen, HealthCheck-Dienste, eigene Töne und die gemeinsamen Verläufe: Selbsttest, Protokoll der HealthCheck-Dienste, Wartung, Sensorstatistik, Empfang). Der zweite Schalter erscheint nur, wenn es genau eine Anlage gibt, weil er sonst alle anderen mittreffen würde; bei mehreren Anlagen wird er gar nicht angezeigt, und der Server lehnt ihn ebenfalls ab. Beide sind standardmässig aus. Backups bleiben immer, auch das eben angelegte Backup "Vor Reset". Neue Felder `clear_log` und `clear_shared` des Befehls `reset_system`.
- **Akku- und Empfangssymbol mit Füllstand:** in der Sensoransicht zeigt die Kachel "Batterie" einen nach Prozent gefüllten Akku (unter der Warnschwelle orange, ab der Hälfte rot) und die Kachel "Empfang" vier Balken, so viele in der Akzentfarbe, wie der Wert hergibt (dBm nach den Zonen der Grafik: gut ab -65, mittel bis -80, schwach darunter; LQI und Prozent in Vierteln).

### Geändert

- **Kapitel "Allgemein" mit dem Namen der Anlage:** das Kapitel "Akzentfarbe" unter Konfiguration › Anlage heisst jetzt "Allgemein" und enthält über der Akzentfarbe die Zeile "Name" mit dem Knopf "Umbenennen". Der Bleistift neben dem Namen im Kopf entfällt (Umbenennen ist selten, der Bleistift hatte aber einen festen Platz in jeder Ansicht).
- **Karte des Einrichtungsassistenten:** "Von vorn" entfällt; "Fortsetzen" und "Nicht mehr anzeigen" stehen in einer Zeile mit Symbol und Text, auch auf dem Handy.
- **Sensoransicht, Reiter "Gerät":** "In der Konfiguration zeigen" hat dieselbe Form wie "Voreinstellungen" (Ecken von 12 px, Symbol in einer Kachel) statt einer Pille.

### Behoben

- **Kachel HealthCheck:** vor dem grünen Punkt stand ein grauer (eine Klasse des Fensters der Dienste zeichnete ihn zusätzlich).

## [1.93.1] - 2026-11-28

Nicht veröffentlicht; enthalten in 1.94.0.

### Behoben

- **Routinen und Zeitumstellung:** im Herbst kommt die Stunde von 02:00 bis 03:00 zweimal, und eine Uhrzeit des Zeitplans darin lief zweimal, eine Stunde auseinander (die Sperre von 10 Sekunden deckt das nicht ab). Sie läuft jetzt je Kalendertag einmal. Im Frühling fällt die Stunde aus, und eine Uhrzeit darin lief gar nicht; sie wird jetzt um 03:00 nachgeholt, einmal, ebenso ein Zeitfenster, das in der ausgefallenen Stunde beginnt. Nach einem Start von Home Assistant wird nichts nachgeholt.

## [1.93.0] - 2026-11-28

### Hinzugefügt

- **Danger Zone mit "Zurücksetzen":** das letzte Kapitel unter Konfiguration › Anlage ist rot umrahmt und heisst in jeder Sprache "Danger Zone". Neu über "Anlage löschen": "Zurücksetzen" stellt die Anlage auf die Werkseinstellungen zurück, wie eine eben angelegte (Sensoren und Zonen, eigene Sensorwerte, Codes, Aktionen, Routinen, Überwachung, Akzentfarbe und alle weiteren Einstellungen verschwinden; der Einrichtungsassistent beginnt wieder). Name, Gerät, Entitäten, Protokoll, Aufzeichnungen und die gemeinsamen Einstellungen aller Anlagen bleiben. Ein Fenster warnt zuerst und erstellt standardmässig vorher ein Backup mit dem Namen "Vor Reset · Datum und Uhrzeit". Nur bei deaktivierter Anlage (der Server prüft es ebenso); neuer WebSocket-Befehl `reset_system` (nur Administratoren).
- **"Nicht mehr anzeigen" auf der Karte des Einrichtungsassistenten:** Konfiguration › Anlage bietet "Fortsetzen", "Von vorn" und "Nicht mehr anzeigen" in einer Zeile an (die Schrittnummer steht nicht mehr im Knopf; auf dem Handy sind die Knöpfe Symbole). "Nicht mehr anzeigen" wirkt sofort, ohne Rückfrage, und verwirft den aktuellen Durchlauf.

### Geändert

- **Zeiten mit farbigen Symbolen:** die Symbole von "Ausgangsverzögerung", "Eingangsverzögerung" und Bestätigungsfenster sind farbig, sobald die Einstellung an ist, wie bei den anderen Zeilen.
- **Kachel HealthCheck umgedreht:** der grüne Punkt, etwas grösser, und "Alles in Ordnung" stehen im Vordergrund; "1 von 5 Diensten" steht klein darunter.
- **Voreinstellungen je Sensorart ohne "Immer aktiv":** das ist ein Modus und wird je Sensor gewählt (Reiter "Immer aktiv"). Bestehende Voreinstellungen (Rauch, Wasser, Gas) bleiben unverändert.
- **"Was ist im Backup?" ins Fenster "Backups anzeigen" verschoben** und unter der Liste aufklappbar, wie die Erklärung der HealthCheck-Dienste.
- **"Ansicht" auf dem Handy:** der Knopf in der Übersicht ist wie am Computer ein Rechteck mit runden Ecken und Symbolkachel, weiterhin nur das Symbol ohne Text.

## [1.92.3] - 2026-11-26

### Geändert

- **Symbole von "Ausprobieren" im Einrichtungsassistenten farbig:** im letzten Schritt sind die Symbole von "Alarmaktionen testen" und "Testmeldung Alarm" rot, "Testmeldung Wartung" orange und "Bereit zum Scharfschalten" grün, wie die Meldungen und Zustände, für die sie stehen.

## [1.92.2] - 2026-11-26

### Geändert

- **Standard-Empfänger in den Einstellungen in der Farbe der Meldungen:** unter Konfiguration › Benachrichtigungen sind die Symbole der Empfänger von Alarmen (Glocke) und von Wartungsmeldungen (Zahnrad) rot und orange wie im Einrichtungsassistenten.

## [1.92.1] - 2026-11-26

### Geändert

- **Empfänger im Einrichtungsassistenten in der Farbe der Meldungen:** im Schritt "Meldungen" sind die Symbole der Empfänger von Alarmen (Glocke) und von Wartungsmeldungen (Zahnrad) rot und orange wie die Meldungen darunter.

## [1.92.0] - 2026-11-26

Die Option "Beim Scharfschalten umgehen" gibt es nicht mehr: sie widersprach "Muss beim Scharfschalten geschlossen sein". Wo sie wirkte, darf der Sensor jetzt beim Scharfschalten offen sein; Scharfschalten geht wie bisher, der Sensor wird danach überwacht, statt bis zum Deaktivieren übergangen zu werden.

### Geändert

- **Einstellungen eines Sensors:** der Text von "Eigene Eingangsverzögerung" (eine Zeile ohne Schalter) steht jetzt in der Flucht der Texte der anderen Zeilen; an der Stelle des Schalters bleibt Leerraum.
- **Knöpfe neben Filter-Pillen:** "Voreinstellungen" (Konfiguration › Sensoren) und am Computer "Ansicht" (Übersicht) haben Ecken wie das Suchfeld und ihr Symbol in einer kleinen Kachel wie die Zeilen der Einstellungen, damit sie nicht mehr wie eine weitere Filter-Pille aussehen. Gleich hoch, nicht breiter; auf dem Handy bleibt "Ansicht" der runde Symbolknopf neben der Suche.

### Entfernt

- **"Beim Scharfschalten umgehen":** den Schalter unter "Muss beim Scharfschalten geschlossen sein" (Einstellungen eines Sensors, je Modus und die Spalte in "Voreinstellungen je Sensorart") gibt es nicht mehr. Ein Sensor, der geschlossen sein muss, verhindert das Scharfschalten immer, solange er offen ist; "Trotzdem scharf schalten" (in der Meldung "Scharfschalten nicht möglich") übergeht offene Sensoren weiterhin bis zum Deaktivieren. Die Erklärung von "Muss beim Scharfschalten geschlossen sein" sagt jetzt, was "aus" bedeutet: er darf offen sein, erst ein neues Öffnen nach dem Scharfschalten zählt.
- **Deine Einstellungen werden einmal umgestellt:** mit dem Update bekommt jeder Sensor, bei dem "Umgehen" wirkte (eigener Wert, je Modus oder aus der Voreinstellung seiner Art), "Muss beim Scharfschalten geschlossen sein" aus. Scharfschalten mit offenem Sensor geht wie bisher, der Sensor wird aber nicht mehr bis zum Deaktivieren übergangen: ist er einmal geschlossen, löst ein neues Öffnen aus wie bei jedem anderen Sensor. Sensoren, bei denen "Umgehen" eingestellt war, aber nichts bewirkte (weil "Muss geschlossen sein" ohnehin aus war, oder bei Bewegungsmeldern), bleiben, wie sie waren. Voreinstellungen je Sensorart mit "Umgehen" werden zu "Muss beim Scharfschalten geschlossen sein" aus. Backups früherer Versionen werden beim Zurückholen ebenso umgestellt, mit den Voreinstellungen aus dem Backup. Prüfe die Sensoren, die du umgangen hattest: soll ein offener Sensor das Scharfschalten verhindern, schalte "Muss beim Scharfschalten geschlossen sein" wieder ein.

### Sicherheit

- Das Panel kann "Umgehen" nicht mehr speichern (abgelehnt wie jeder unbekannte Wert); die Umstellung der gespeicherten Einstellungen, nicht geladener Anlagen und alter Backups hat Tests und sieben Zeilen der Mutationsprobe.

## [1.91.1] - 2026-11-25

### Geändert

- **"Auf Sensoren anwenden" immer sichtbar:** im Fenster "Voreinstellungen je Sensorart" steht die Zeile "Auf Sensoren anwenden" jetzt immer unter der Tabelle. Hat kein Sensor eigene Werte, die von den Voreinstellungen abweichen, ist der Knopf "Sensoren wählen (0)" gesperrt, und die Zeile sagt, dass alle Sensoren diesen Voreinstellungen folgen; sobald eine Voreinstellung im Fenster einen eigenen Wert abweichen lässt, wird der Knopf frei. In 1.91.0 fehlte die Zeile in diesem Fall, und die Funktion schien verschwunden.

## [1.91.0] - 2026-11-25

Die Voreinstellungen je Sensorart lassen sich jetzt gezielt auf Sensoren anwenden: ein Fenster nennt jeden Sensor mit abweichenden eigenen Werten, zeigt, was sich ändern würde, und lässt einzeln oder je Sensorart wählen. Das Protokoll beginnt mit "Letzte 7 Tage" und behält den Zeitraum, den du wählst, und der Einrichtungsassistent zeigt seine Symbole wie die Konfiguration: Symbol, Schalter, Text.

### Geändert

- **Voreinstellungen gezielt anwenden:** im Fenster "Voreinstellungen je Sensorart" ersetzt die Zeile "Auf Sensoren anwenden" mit dem Knopf "Sensoren wählen (7)" den Schalter "Auf alle Sensoren anwenden". Die Zeile erscheint nur, wenn Sensoren eigene Werte haben, die von den Voreinstellungen im Fenster abweichen (auch von noch nicht gespeicherten Änderungen), und zählt nur diese: ein eigener Wert gleich der Voreinstellung ändert nichts und zählt nicht (bisher zählte der Schalter jeden Sensor mit eigenen Werten). Der Knopf öffnet das Fenster "Voreinstellungen auf Sensoren anwenden": jeder solche Sensor aller Anlagen mit Bereich und Anlage, dazu je Option, die sich ändern würde, Symbol, Name und "bisher → neu" (ein eigener Wert nur für einen Modus trägt den Modus, zum Beispiel "Abwesend"); was bleibt, steht grün darunter ("Eigene Eingangsverzögerung 45 s bleibt"). Eine Suche, dieselben Filter wie die Sensortabelle (nur Arten, die vorkommen), ein Kästchen je Sensorart (die ganze Art an oder ab, halb gefüllt bei teilweiser Wahl), "Alle" und "Keine"; zu Beginn sind alle gewählt. Am Computer ist das Fenster immer gleich hoch und nur die Liste scrollt, auf dem Handy füllt es den Bildschirm. "Übernehmen" führt zurück zu den Voreinstellungen: die Zeile nennt, wer die Voreinstellungen übernimmt und wer seine eigenen Werte behält, trägt "Noch nicht gespeichert" und bietet "Verwerfen" und "Auswahl ändern". Erst "Speichern" der Voreinstellungen löscht die eigenen Werte, und nur die der gewählten Sensoren (bisher löschte der Schalter die eigenen Werte aller Sensoren jeder Art). Wer danach eine Voreinstellung ändert, sieht die Zeile neu berechnet. Solange die Seite Sensoren ungespeicherte Änderungen hat, ist der Knopf mit einem Hinweis gesperrt: diese Änderungen enthalten eigene Werte, die sonst wieder gespeichert würden.
- **Symbole im Einrichtungsassistenten:** jede Zeile des Assistenten beginnt jetzt mit ihrem Symbol, dann der Schalter, dann der Text, wie in der Konfiguration seit 1.90.0 (bisher stand der Schalter vor dem Symbol, und mehrere Zeilen hatten keines). Die Meldungen tragen dieselben Symbole und Farben wie unter Konfiguration › Benachrichtigungen (Störungen rot, Wartung orange, grau, solange aus; bisher teils andere Symbole), die Empfänger von Alarmen und von Wartungsmeldungen die Glocke und das Zahnrad, "Kommen die Meldungen an?" ein Handy mit Haken. Die Alarmmeldung, die immer an ist, zeigt ihr Schloss an der Stelle des Schalters. Auf dem Handy zeigt jeder Eingangssensor das Symbol seiner Art (blau beim Eingang); "Überwachung verwenden" hat das Auge, "Messwerte" die Kurve; im letzten Schritt haben auch "Alarmaktionen testen", beide Testmeldungen, "Bereit zum Scharfschalten" und "Konfiguration öffnen" ein Symbol, und die weiteren Funktionen nutzen dieselben farbigen Kacheln wie unter Konfiguration › Anlage.
- **Zeitraum des Protokolls:** beginnt mit "Letzte 7 Tage" (bisher "Alles"). Ein gewählter Zeitraum bleibt, auch nach dem Neuladen der Seite (je Browser). Ein Alarm, den der rote Kreis oder eine Meldung öffnet, ist immer zu sehen: liegt er vor dem gewählten Zeitraum, zeigt die Liste dieses Mal "Alles", ohne deine Wahl zu ändern.
- Bilder des Handbuchs: das neue Fenster und das Protokoll mit dem Zeitraum "Letzte 7 Tage".

### Behoben

- **Änderungen von anderswo standen als ungespeicherte Änderungen da:** änderte Home Assistant etwas, während eine Seite der Konfiguration offen war (zum Beispiel eigene Werte über "Auf alle Sensoren anwenden" gelöscht oder auf einem anderen Gerät gespeichert), zeigte die Seite "1 Änderung" oder mehr mit orangen Punkten, obwohl du nichts geändert hattest, und "Speichern" hätte die alten Werte zurückgeschrieben. Jetzt übernimmt die Seite die neuen Werte; eigene ungespeicherte Änderungen bleiben wie bisher.

### Sicherheit

- Das Speichern der Voreinstellungen nimmt die gewählten Sensoren je Anlage: nur Binärsensoren, nur geladene Anlagen dieser Integration. Eine unbekannte oder nicht geladene Anlage lehnt den ganzen Aufruf ab, bevor sich etwas ändert, auch die Voreinstellungen. Die eigene Eingangsverzögerung und "Scharf: nur der Modus zählt" bleiben, wie beim bisherigen Schalter. Neue Tests und vier Zeilen der Mutationsprobe.

## [1.90.0] - 2026-11-25

Es gibt keinen Hauptcode mehr: ein bestehender wird zum Code pro Person "Hauptcode" und gilt weiter. Jede Zeile der Konfiguration zeigt ihr Symbol oben links, vor dem Schalter, und das Kapitel "Zeiten" fasst alle Zeiten in einer Karte zusammen.

### Geändert

- **Symbol oben links:** jede Zeile der Konfiguration mit Symbol zeigt es zuerst, oben links im weissen Bereich der Zeile, danach den Schalter, dann den Text (bisher stand der Schalter vor dem Symbol, und in vielen Zeilen stand das Symbol mittig neben einem langen Text). Ein langer Text beginnt auf der Höhe des Symbols, der Schalter sitzt mittig auf dem Symbol. Auf dem Handy rutschen Felder und Knöpfe wie bisher unter den Text. Auch in den Karten der Benachrichtigungen, bei den festen Meldungen unter Aktionen und in den Regeln der Überwachung steht das Symbol vor dem Schalter. Unteroptionen ("Beim Scharfschalten umgehen" in den Einstellungen eines Sensors, die Modi unter "Anlage scharf" in einer Routine) beginnen mit ihrem Symbol unter dem Schalter der Zeile darüber.
- **Neue Symbole:** "Einstellungen pro Modus" trägt auf allen vier Seiten (Sensoren, Aktionen, Benachrichtigungen, Anlage) das Symbol der Einstellungen, blau, solange es an ist. Weitere Symbole für die Zeiten (Ausgangs-, Eingangsverzögerung, Bestätigungsfenster), die Schalter zum Code (Schloss, Pfeile, durchgestrichene Glocke), "Selbsttest alle", die Empfänger von Alarmen (Glocke) und von Wartungsmeldungen (Zahnrad) und "Anlage löschen" (roter Papierkorb).
- **Kapitel "Zeiten":** bisher "Zeiten und Verhalten" mit zwei Karten und den Untertiteln "Zeiten" und "Verhalten". Jetzt eine Karte mit Ausgangsverzögerung, Eingangsverzögerung und Bestätigungsfenster.
- **"Höchstens" beim Nachalarm:** gehört zum Nachalarm und steht jetzt direkt darunter, ohne Strich dazwischen, bündig mit seinem Text.
- **Fenster "Voreinstellungen je Sensorart" am Computer:** so breit wie das Panel dahinter (bisher höchstens 880 Pixel), die Tabelle braucht kein seitliches Scrollen. Auf dem Handy wie bisher über den ganzen Bildschirm.
- **Fenster "Sensoren hinzufügen" am Computer:** immer gleich hoch (900 Pixel, höchstens 92 % des Fensters), egal wie viele Einträge es zeigt: Suche, Filter und Knöpfe bleiben am selben Ort, nur die Liste scrollt. Auf dem Handy wie bisher über den ganzen Bildschirm.
- **Benutzer eines Codes erklärt:** der Hinweis zum Feld "Benutzer in Home Assistant" beim Hinzufügen eines Codes sagt jetzt, was es bewirkt: es verknüpft den Code mit einem Benutzer von Home Assistant; schaltet dieser Benutzer ohne Code (zum Beispiel in diesem Panel), nennt das Protokoll ebenfalls diese Person. Ohne Benutzer gilt der Code für sich, zum Beispiel für Gäste oder angebundene Systeme.
- Bilder des Handbuchs: die Konfiguration mit den neuen Symbolen und das Kapitel "Codes pro Person" neu. Das Skript, das die Bilder verkleinert, vergleicht jetzt auch die mittlere Abweichung: bisher konnte ein helles Grau auf grossen Flächen leicht rosa werden (jedes Pixel nur wenig daneben, darum liess die Prüfung der grössten Abweichung es durch).

### Entfernt

- **Hauptcode:** bisher hatte eine Anlage neben den Codes pro Person einen Hauptcode, der niemandem gehörte (festgelegt beim Hinzufügen der Anlage, im Optionsdialog von Home Assistant oder seit 1.89.0 im Panel). Er konnte nichts, was ein Code pro Person nicht kann, denn ein Code pro Person braucht keinen Benutzer: "Benutzer in Home Assistant" bleibt einfach leer, zum Beispiel für Gäste oder angebundene Systeme. Darum gibt es nur noch Codes pro Person. **Wer den Hauptcode nutzt, tippt weiter dieselben Ziffern:** beim ersten Start nach dem Update wird er zum Code pro Person "Hauptcode" ("Main code", wenn Home Assistant nicht auf Deutsch läuft; "Hauptcode 2", wenn ein Code schon so heisst), ohne Benutzer. Dieselben Ziffern gelten weiter, gespeichert ist er wie bisher nur als Hash, und die Schalter "Scharfschalten", "Moduswechsel" und "Quittieren verlangt den Code" bleiben, wie sie waren. Ein sichtbarer Unterschied: Protokoll und Attribut "geändert von" nennen beim Eintippen jetzt diesen Code ("Hauptcode"); bisher nannten sie den Benutzer von Home Assistant, der geschaltet hat, oder niemanden. Im Fenster "Codes anzeigen" lässt er sich umbenennen, mit einem Benutzer verknüpfen oder entfernen. Ein beschädigter Hauptcode (Hash oder Salz fehlt oder ist unlesbar) fällt weg. Die Umstellung läuft einmal.
- **Code in den Dialogen von Home Assistant:** das Hinzufügen einer Anlage unter Einstellungen › Geräte & Dienste fragt nur noch nach Name und Modus "Nacht", der Optionsdialog hat keinen Abschnitt "Code" mehr. Codes legst du im Panel an: Konfiguration › Anlage › Codes pro Person, oder im Schritt "Code" des Einrichtungsassistenten. "Code zum Scharfschalten" und "Code zum Quittieren" im Optionsdialog brauchen weiterhin einen Code; ohne Code sagt der Dialog, wo du ihn anlegst.
- **Hauptcode im Panel:** seine Zeile im Kapitel "Codes pro Person" und im Einrichtungsassistenten fällt weg, ebenso die Befehle `set_main_code` und `remove_main_code`. Die Zusammenfassung des Kapitels "Codes pro Person" zählt die Codes ("1 Code"); ohne Code steht "Noch keine Codes" mit dem Hinweis, dass die Anlage nie einen Code verlangt und die Schalter zum Code mit dem ersten Code erscheinen.

### Sicherheit

- Das Entfernen des letzten Codes schaltet "Scharfschalten" und "Quittieren verlangt den Code" weiterhin aus; es zählen nur vollständige Codes (ein beschädigter Eintrag gilt nicht mehr als Code). Der Optionsdialog prüft dasselbe. Die Umstellung des Hauptcodes schreibt nie Code, Hash oder Salz ins Log; neue Tests und Zeilen der Mutationsprobe sichern die Umstellung, die Sprache des Namens, belegte Namen, beschädigte Werte und die entfernten Befehle.

## [1.89.0] - 2026-11-25

Alles, was der Optionsdialog von Home Assistant einstellt, geht jetzt auch im Panel. Der Nachalarm lässt sich pro Modus einstellen, ein Sensor, der während der Ausgangsverzögerung ausfällt, wird nicht mehr still übergangen, und "Beim Scharfschalten umgehen" gilt nur noch für offene Sensoren.

### Hinzugefügt

- **Hauptcode im Panel:** unter Konfiguration › Anlage, Kapitel "Codes pro Person", lässt sich der Hauptcode festlegen, ändern und entfernen. Ohne Hauptcode steht in seiner Zeile "Hauptcode festlegen", mit Hauptcode zwei runde Knöpfe zum Ändern und Entfernen (wie in der Tabelle der Codes). Das Fenster ist dasselbe wie bei "Code hinzufügen", nur mit den beiden Codefeldern (Auge, Warnung bei einfachen Codes). Dieselben Regeln wie im Optionsdialog: 4 bis 8 Ziffern, nie derselbe Code wie ein Code pro Person; der bisherige Hauptcode muss nicht angegeben werden. Gespeichert wird sofort und nur als Hash; nie angezeigt, nie im Log, nie in einer Antwort an das Panel. Entfernen fragt nach und sagt, wenn danach kein Code mehr bleibt; dann gehen "Scharfschalten" und "Quittieren verlangt den Code" aus (wie beim Entfernen des letzten Codes pro Person).
- **"Scharfschalten verlangt den Code" im Panel:** der Schalter steht jetzt auch im Kapitel "Codes pro Person" (Teil des Entwurfs der Seite). Er gilt überall, auch im Panel, und auch für den Wechsel des Modus.
- **Nachalarm pro Modus:** im Kapitel "Nach einem Alarm" gibt der Schalter "Einstellungen pro Modus" (wie bei den Zeiten, standardmässig aus) den eingeschalteten Modi und "Immer aktiv" je einen Reiter mit eigenem Nachalarm (an oder aus, höchstens 1 bis 10 Mal). Es gilt der Wert des Auslösers des laufenden Alarms; ein Alarm eines Sensors "Immer aktiv" nimmt "Immer aktiv". Aus: ein Nachalarm für alle, wie bisher. Gespeichert mit "Speichern" der Seite, im Backup (streng geprüft: nur die vier Auslöser, nur an/aus und 1 bis 10).
- **Alle Einstellungen zum Code im Einrichtungsassistenten:** der Schritt "Code" hat auch die Zeile des Hauptcodes (festlegen, ändern, entfernen) und, sobald es einen Code gibt, die Schalter "Scharfschalten", "Moduswechsel" und "Quittieren verlangt den Code" ("Weiter" speichert sie).

### Geändert

- **Kapitel "Codes pro Person" kompakter:** die Schalter zum Code ("Scharfschalten", "Moduswechsel" und "Quittieren verlangt den Code") erscheinen nur mit einem Code; ohne Code sagt eine Zeile, dass die Anlage nie einen Code verlangt (bisher drei gesperrte Schalter). "Moduswechsel verlangt den Code" erscheint nur, solange "Scharfschalten verlangt den Code" aus ist: ist es an, verlangt jeder Wechsel ohnehin den Code, der Schalter hätte keine Wirkung.
- Der Knopf "Optionen öffnen" beim Hauptcode entfällt. Der Optionsdialog von Home Assistant bleibt und stellt dasselbe ein.
- Kommt ein Code dazu oder fällt der letzte weg, folgen die Schalter dem Stand der Anlage, ohne als ungespeicherte Änderung stehen zu bleiben.
- **Einrichtungsassistent am Computer als Fenster:** er deckt das ganze Panel ab, vom Panel ist dahinter nichts zu sehen; auf einem breiten Bildschirm steht er wie das Panel in der Mitte (höchstens 1680 Pixel breit). Auf dem Handy füllt er den Bildschirm wie bisher. Meldungen des Panels (zum Beispiel ein Fehler beim Speichern) erscheinen über ihm und über seiner Fusszeile.
- Der Hinweis der Meldung "Scharfschalten nicht möglich" nennt auch nicht erreichbare Sensoren (seit 1.87.0 verhindern auch sie das Scharfschalten).
- **"Beim Scharfschalten umgehen" nur für offene Sensoren:** bisher liess es auch einen nicht erreichbaren Sensor trotz "Muss beim Scharfschalten erreichbar sein" durch, genau wie das Ausschalten davon, dasselbe also an zwei Stellen. Jetzt entscheidet über nicht erreichbare Sensoren allein "Muss beim Scharfschalten erreichbar sein", "Umgehen" nur über offene. **Strenger als bisher:** ein Sensor mit "Umgehen" und "Muss beim Scharfschalten erreichbar sein" verhindert jetzt das Scharfschalten, wenn er nicht antwortet (die Meldung "Scharfschalten nicht möglich" bietet "Trotzdem scharf schalten"); umgestellt wird nichts. In den Einstellungen eines Sensors steht der Schalter eingerückt direkt unter "Muss beim Scharfschalten geschlossen sein" und erscheint nur, solange dieser an ist (sonst wirkt er nicht: ein Sensor, der offen sein darf, bleibt überwacht); Bewegungsmelder haben ihn nicht mehr. In den Voreinstellungen steht "–", wo er nicht wirkt. Panel, Karte und die Entität "Bereit zum Scharfschalten" rechnen gleich.
- **Logo der README:** "Alarmageddon" in einer Zeile direkt unter dem Schild, im Orange des Schilds; der Schriftzug ist als Pfade gezeichnet, GitHub zeigt ihn nicht mehr in einer Ersatzschrift. Die Überschrift "Alarmageddon" unter dem Logo entfällt (das Logo trägt den Namen).

### Behoben

- **Sensor fällt während der Ausgangsverzögerung aus:** bisher wurde die Anlage still scharf: keine Meldung, kein Eintrag, und kam der Sensor danach offen zurück, nur ein Eintrag im Protokoll, kein Alarm. Jetzt wird ein Sensor des Modus, der während der Ausgangsverzögerung ausfällt und beim Scharfwerden noch nicht zurück ist, gemeldet wie ein Ausfall im scharfen Zustand (Meldung "Sensor im scharfen Zustand nicht erreichbar"; mit "Ausfall gilt als Alarm" der Alarm). War er zu, als er ausfiel, und kommt er nach dem Scharfwerden offen zurück, gilt er nach 2 Sekunden als geöffnet (Alarm). Ein Sensor, der noch während der Ausgangsverzögerung zurückkommt, ändert nichts; Sensoren, die schon vor dem Scharfschalten nicht erreichbar waren (erlaubt oder "Trotzdem scharf schalten"), werden nicht erneut gemeldet; Deaktivieren oder ein neuer Versuch während der Ausgangsverzögerung vergisst die Ausfälle.
- **Einstellungen eines Sensors am Computer scrollten mit der Liste weg:** das Blatt neben der Tabelle sollte stehen bleiben, seine Spalte war aber nur so hoch wie das Blatt selbst; die Einstellungen eines Sensors weit unten in der Liste waren darum nicht zu sehen. Jetzt bleibt es beim Scrollen der Liste neben dem Tabellenkopf stehen, und seine Einstellungen scrollen für sich.
- Eine ungültige Zahl der Nachalarme nannte den Bereich "0 bis 3600" statt "1 bis 10".
- Der Einrichtungsassistent (Schritt "Sensoren") nannte "Darf offen sein" als Beispiel einer Einstellung je Sensor; seit 1.87.0 heisst sie "Muss beim Scharfschalten geschlossen sein".
- Bilder der README und des Handbuchs: kleine Farbflächen konnten beim Verkleinern grau werden (der grüne Punkt "Alles in Ordnung" der HealthCheck-Dienste). Das Skript nimmt jetzt je Bild das Verfahren mit der kleinsten Abweichung und lässt ein Bild verlustfrei, wenn jedes sichtbar abweicht; alle Bilder sind neu erzeugt.

### Sicherheit

- Die neuen Befehle `set_main_code` und `remove_main_code` sind nur für Administratoren, arbeiten unter derselben Sperre wie die Codes pro Person (ein gleichzeitig angelegter gleicher Code pro Person kommt nicht durch) und geben nie Code, Hash oder Salz zurück. Geprüft vom Test, der jede Antwort und Ablage der Integration auf Geheimnisse prüft, und von neuen Zeilen der Mutationsprobe.

## [1.88.0] - 2026-11-24

### Hinzugefügt

- **"Moduswechsel verlangt den Code" je Anlage:** Seit 1.87.0 verlangt der Wechsel zwischen "Anwesend", "Abwesend" und "Nacht" im scharfen Zustand oder während der Ausgangsverzögerung den Code. Der neue Schalter unter Konfiguration › Anlage (neben "Quittieren verlangt den Code", und im Optionsdialog von Home Assistant unter "Verhalten") schaltet das ab. Standardmässig an, auch für bestehende Anlagen; ein beschädigter gespeicherter Wert lässt ihn an. Aus: der Wechsel verlangt den Code nur, wenn auch das Scharfschalten ihn verlangt ("Code zum Scharfschalten"), wie bis 1.86.x. Wirkt nur mit einem Code; Deaktivieren verlangt den Code immer. Teil des Backups.
- Die Alarm-Entität hat das Attribut `code_mode_required` (der wirksame Wert).

### Geändert

- Die Dashboard-Karte fragt beim Moduswechsel nur dann nach dem Code, wenn die Anlage ihn verlangt (Attribut `code_mode_required`).

## [1.87.0] - 2026-11-24

Nicht veröffentlicht; enthalten in 1.88.0.

Ergebnis eines vollständigen Code-Reviews der Alarmlogik (2026-11-24). Jeder Befund wurde zuerst mit einem Test gegen 1.86.2 nachgestellt; die Tests sichern jetzt die Korrekturen.

**Bitte beachten, zwei Änderungen im Verhalten:** Ein Tür-, Fenster- oder Bewegungssensor, der nicht antwortet, verhindert jetzt das Scharfschalten (wer das nicht will, schaltet "Muss beim Scharfschalten erreichbar sein" für einen Sensor oder eine Sensorart aus), und der Wechsel zwischen Modi im scharfen Zustand verlangt den Code (Apple Home: Code in der Konfiguration der HomeKit Bridge eintragen).

### Hinzugefügt

- **"Muss beim Scharfschalten erreichbar sein":** eine neue Option je Sensor und je Sensorart. Ein Sensor, der beim Scharfschalten nicht antwortet (nicht verfügbar, unbekannt, fehlt), verhindert das Scharfschalten wie ein offener; mit "Beim Scharfschalten umgehen" schaltet die Anlage scharf und überwacht den Sensor, sobald er sich meldet. Standardmässig an für Türen, Fenster und Bewegungsmelder; bestehende Installationen bekommen sie mit diesem Update einmal (Voreinstellungen und alte Backups), wer sie danach ausschaltet, für den bleibt sie aus. Die Meldung "Scharfschalten nicht möglich", der Fehler im Panel, "Bereit für" in der Übersicht, die Dashboard-Karte und der Einrichtungsassistent nennen die nicht erreichbaren Sensoren; die Entitäten "Bereit zum Scharfschalten" gehen aus und tragen das neue Attribut `unreachable_sensors`.
- **Weiterer Sensor während eines Alarms:** Steht die Anlage noch im Alarm, hält das Protokoll einen weiteren Sensor fest, und die neue Meldung "Weiterer Sensor während eines Alarms" geht hinaus (standardmässig an und kritisch, je Sensor höchstens einmal in 5 Minuten). Bisher blieb das ohne Spur.
- **Nachalarm:** unter Konfiguration › Anlage › "Nach einem Alarm". Sind die Alarmaktionen durchgelaufen, startet ein weiterer Sensor sie erneut, höchstens 1 bis 10 Mal je Alarm (Standard 3). Standardmässig aus. Deaktivieren stellt die Geräte auf den Stand vor dem ersten Alarm zurück. Teil des Backups.
- **Falsche Codes im Protokoll und eine Meldung bei einer Sperre:** Jeder falsche Code wird festgehalten (nie der Code selbst), und die neue Meldung "Codes nach Fehleingaben gesperrt" (standardmässig an, nicht kritisch) meldet eine Sperre mit ihrer Dauer.
- **Diagnose:** Die Diagnose von Home Assistant (Einstellungen › Geräte & Dienste › Alarmageddon, Menü der Anlage) enthält Einstellungen und Zustand der Anlage, ohne Codes, Hashes oder Salz.

### Geändert

- **Optionen der Sensoren lesen sich für jeden Sensor gleich:** "Darf beim Scharfschalten offen sein" steht jetzt als Gegenteil da, "Muss beim Scharfschalten geschlossen sein" (gespeichert wie bisher). Bewegungsmelder zeigen sie nicht mehr: sie dürfen Bewegung melden, während du gehst. Zusammen mit "Muss beim Scharfschalten erreichbar sein" und "Beim Scharfschalten umgehen" in den Einstellungen jedes Sensors und in den Voreinstellungen je Sensorart.
- **Die Sperre nach falschen Codes wächst:** Fünf falsche Codes sperren die Codes für 1 Minute, jede weitere Sperre für 2, 4, 8 und dann 15 Minuten, bis ein richtiger Code kommt. Zähler und Sperre überstehen jetzt das Speichern im Panel und einen Neustart.
- **Moduswechsel im scharfen Zustand verlangt den Code:** Der Wechsel zwischen "Anwesend", "Abwesend" und "Nacht" im scharfen Zustand oder während der Ausgangsverzögerung braucht den Code, auch wenn das Scharfschalten aus "Deaktiviert" ohne Code geht (ein Wechsel kann Bewegungsmelder aus der Überwachung nehmen). Routinen und die Knöpfe der Meldung "Scharfschalten nicht möglich" brauchen keinen Code. Mit einem Code in der Konfiguration der HomeKit Bridge wechselt Apple Home wie bisher.
- **Weniger Meldungen eines flatternden Sensors:** "Sensor im scharfen Zustand nicht erreichbar" geht je Sensor höchstens alle 10 Minuten hinaus; das Protokoll hält weiterhin jeden Abriss fest.
- Der Hinweis zu "Quittieren verlangt den Code" sagt jetzt, dass er für die Dashboard-Karten und die Aktion `alarmageddon.acknowledge` gilt und Administratoren im Panel ohne Code quittieren.
- Der Dienst "Quittieren" wird beim Start der Integration angemeldet, nicht mit der Alarm-Entität (Quality Scale von Home Assistant "action-setup"); die Plattformen setzen `PARALLEL_UPDATES` ("parallel-updates"). Die eigene Ablage des Zustands wird mit einem Abgleich auf die Platte geschrieben.

### Behoben

- **Quittieren und sofort ein neuer Alarm:** Löste gleich nach dem Quittieren wieder ein Sensor aus, konnte das Ende des alten Alarms die Sirene des neuen abschalten, oder das Deaktivieren danach liess die Sirene an. Die Geräte gehen jetzt an den neuen Alarm über: die Sirene bleibt an, und Deaktivieren stellt alles auf den Stand vor dem ersten Alarm zurück.
- **Voralarm und Alarmton auf demselben Lautsprecher:** Bei einem trägen Lautsprecher konnte das Zurückstellen nach dem Voralarm der Eingangsverzögerung erst ankommen, als der Alarmton schon lief (Alarmton gestoppt oder mit der Lautstärke von vorher). Der Lautsprecher geht jetzt an den Alarm über.
- **Zu, nicht erreichbar, wieder offen:** Ein Sensor, der zu war, während der Überwachung ausfiel und offen zurückkam (Funkstörung, Sabotage), zählte nie. Er gilt jetzt nach 2 Sekunden als geöffnet; nur kurz offen beim Wiederverbinden zählt nicht. Ein Sensor, der vor dem Scharfschalten ausfiel und offen zurückkommt, steht im Protokoll.
- **Ein Sensor, der beim Speichern öffnete, ging verloren:** Jedes Speichern im Panel lädt die Anlage neu; ein Sensor, der in diesem Moment öffnet, schliesst oder ausfällt, wird jetzt gleich nach dem Neuladen ausgewertet.
- **Ton "bis zum Deaktivieren" nach einem Neustart:** Nach einem Neustart von Home Assistant mitten im Alarm startete ein Ton, der bis zum Deaktivieren läuft, nicht wieder, wenn der Ablauf schon weiter war. Er startet jetzt wieder, genau einmal.
- **Verzögerungen nach einem Neustart:** Eine verbleibende Eingangs- oder Ausgangsverzögerung konnte länger sein als eingestellt, wenn die Uhr beim Start falsch ging (Rechner ohne Echtzeituhr nach einem Stromausfall). Sie ist jetzt auf die eingestellte Verzögerung begrenzt.
- **"Bereit zum Scharfschalten" folgte nur offenen Sensoren:** Ein Sensor, der nicht mehr erreichbar war, änderte die Entität nicht, bis er öffnete oder schloss.

### Sicherheit

- Die Sperre nach falschen Codes wächst bis 15 Minuten, übersteht Speichern und Neustart, und jeder falsche Code steht im Protokoll; eine Sperre kommt als Push-Meldung.
- Der Wechsel des Modus im scharfen Zustand verlangt den Code.
- Die Diagnose enthält nie Codes, Hashes oder Salz (geprüft vom Test, der jede Antwort und Ablage der Integration auf Geheimnisse prüft).

## [1.86.2] - 2026-11-23

### Behoben

- **Die Marken des Selbsttests sitzen nie an der falschen Karte:** die Marken an den Karten der Aktionen beruhen auf der Stelle des Schritts. Wer im Entwurf Aktionen verschob, duplizierte, löschte oder umordnete, konnte eine Marke bis zur nächsten Prüfung an einer anderen Karte sehen. Jetzt fehlen die Marken einer Liste, sobald ihre Reihenfolge vom gespeicherten Stand abweicht, und kommen nach dem Speichern und der Prüfung danach wieder (oder wenn die Reihenfolge wieder stimmt). Andere Listen behalten ihre Marken.

## [1.86.1] - 2026-11-23

### Behoben

- **Die Marken des Selbsttests verschwinden gleich nach dem Speichern:** nach dem Beheben eines Befunds und dem Speichern der Aktionen blieb das Ausrufezeichen an der Karte stehen, bis die Seite wieder abfragte (bis zu einer Minute), und die Statuskachel der Übersicht meldete weiter "1 Problem" und "Fehler gemeldet". Jetzt läuft die Prüfung sofort beim Speichern der Aktionen (oder der Regeln der Überwachung), parallel zum Neuladen der Anlage. Bis das Ergebnis da ist, zeigen die markierten Karten "Wird geprüft …" (drehender Ring); eine Marke verschwindet nur, wenn die Prüfung den Befund wirklich nicht mehr findet. Die Marken, das Fenster des Selbsttests und die Statuskachel folgen dem neuen Stand, und kurz danach wird die Kachel noch einmal aktualisiert (das Lebenszeichen nach einem behobenen Befund geht im Hintergrund hinaus).

## [1.86.0] - 2026-11-23

### Hinzugefügt

- **Befunde des Selbsttests an den Aktionen:** findet der Selbsttest ein Problem mit einer Aktion (eine Entität fehlt oder ist nicht erreichbar, ein Dienst, Lautsprecher oder Empfänger ist weg), trägt die Karte der Aktion jetzt ein **grosses rotes Ausrufezeichen** an der Ecke, einen roten Rahmen und eine Zeile mit dem Befund; ein Tipp auf die Zeile öffnet genau diesen Befund im Fenster des Selbsttests. Befunde ausserhalb des Alarmablaufs sind orange. Eine Gruppe zeigt die Zahl der Befunde ihrer Aktionen und markiert die Karten darin; auch der Reiter eines Modus mit Befunden trägt ein Ausrufezeichen. Nach "Jetzt prüfen" oder der nächsten Prüfung folgen die Marken dem neuen Stand. So lässt sich ein Problem viel schneller beheben: man sieht sofort, wo die fehlende oder nicht erreichbare Entität verwendet wird.

## [1.85.0] - 2026-11-23

### Hinzugefügt

- **Aktion verschieben oder kopieren:** jede Aktion hat zwischen "Duplizieren" und "Löschen" einen neuen runden Knopf (Blatt mit Pfeil); "Duplizieren" bleibt. Er öffnet ein Fenster mit den Reitern der Modi (mit "Einstellungen pro Modus") und einem Baum aller Phasen des Ablaufs; die gewählte Phase klappt auf und zeigt ihre Aktionen mit Einfügepunkten, so wählst du die **genaue Stelle**. Gezeigt werden nur Stellen, an denen die Aktion erlaubt ist (wie beim Ziehen), auch in einer Gruppe. **Verschieben** nimmt die Aktion von ihrem Ort weg, **Kopieren** lässt sie dort stehen; beides ändert nur den Entwurf. Danach **springt die Seite zur Aktion** (auch in einen anderen Modus), hebt sie kurz hervor, und eine Meldung nennt das Ziel und bietet **Rückgängig** an, solange sonst nichts geändert wurde. Die Meldung steht jetzt über der Fusszeile der Seite und verdeckt dort die Knöpfe nicht mehr.

## [1.84.0] - 2026-11-23

### Geändert

- **Farbstreifen am Rahmen statt an jeder Karte:** unter Konfiguration › Benachrichtigungen sitzt der farbige Streifen (Störungsmeldungen rot, Wartungsmeldungen orange) jetzt am linken Rand des Rahmens um die Karten, nicht mehr an jeder einzelnen Meldung.

## [1.83.0] - 2026-11-23

### Behoben

- **Die Zauberstab-Animation bricht beim Wechsel des Reiters nicht mehr ab:** ein Reiterwechsel baut die Seite neu auf, dabei blieb der laufende Zauberstab (und der rote Alarmkreis) stehen. Jetzt läuft er an der Stelle weiter, wo er war, die Kometen weiter gleichzeitig.
- **Die Schrift in den Zustands-Pillen der Routinen-Vorschau bleibt in der Pille:** ein langer Name ("Eingangsverzögerung", "Ausgangsverzögerung") ragte über den Rand seiner Pille. Die Pillen sind jetzt so breit wie ihr Text.
- **"Nicht mehr anzeigen" im Einrichtungsassistenten entfernt jetzt den Zauberstab:** der Knopf mit dem Zauberstab im Kopf blieb nach "Nicht mehr anzeigen" stehen. Jetzt ist er weg, wie nach "Fertig"; den Assistenten startest du weiterhin von Hand unter Konfiguration › Anlage › Einrichtungsassistent. "Morgen wieder anzeigen" lässt den Knopf wie bisher stehen.

### Geändert

- **"HealthCheck melden" ist in der Auswahl der Aktionen immer sichtbar:** ohne HealthCheck-Dienst steht es ausgegraut da und lässt sich nicht wählen, mit einem kurzen orangen Hinweis ("Kein Dienst eingerichtet: Konfiguration › Anlage › HealthCheck"), damit man sieht, dass es die Aktion gibt. Sobald ein Dienst eingerichtet ist, wählt man sie wie bisher.
- **Wartungsmeldungen im Rahmen:** unter Konfiguration › Benachrichtigungen stehen die Wartungsmeldungen im gleichen Rahmen wie die Störungsmeldungen.
- **Das Fenster "Akzentfarbe" ist am Computer so breit** wie die Fenster der Listen (Dienste, Töne, Backups).
- **Symbol bei "Von vorn":** unter Konfiguration › Anlage › Einrichtungsassistent trägt der Knopf "Von vorn" jetzt wie "Fortsetzen" ein Symbol.

## [1.82.0] - 2026-11-22

Enthält die Änderungen aus 1.81.0, 1.80.0 und 1.79.1.

### Hinzugefügt

- **Roter Kreis nach einem Alarm:** nach einem echten Alarm (einem, den das Protokoll aufzeichnet) erscheint im Kopf neben dem Stift ein roter Kreis mit Alarmzeichen, rundherum derselbe Komet mit demselben Aufblitzen wie beim Zauberstab (rot, ohne Stab). Mit dem Knopf des Assistenten sind beide zu sehen, und die Kometen starten und blitzen im selben Augenblick. Der Kreis gehört zur ganzen Anlage (auf dem Server gemerkt) und bleibt, bis ihn jemand antippt (Protokoll › Alarme öffnet sich mit diesem Alarm aufgeklappt) oder den Alarm im Protokoll von Hand öffnet. Er erscheint sofort, wenn ein Alarm beginnt. Alarme aus früheren Versionen gelten als gesehen.
- **Alarm als gelesen oder ungelesen markieren:** im aufgeklappten Alarm des Protokolls wechselt ein Knopf neben "Alarm löschen" zwischen "Als ungelesen markieren" und "Als gelesen markieren" (Beschriftung und Symbol wechseln mit). Ein Alarm, der auf ungelesen steht, bringt den roten Kreis als Erinnerung zurück; ungelesene Alarme tragen vor dem Titel einen fetten, langsam pulsierenden roten Punkt.
- **Aufräumen beim Löschen einer Anlage:** jede Anlage nimmt jetzt auch die gemerkten letzten Änderungen ihrer Sensoren mit (nur die, die keine andere Anlage nutzt). Mit der letzten Anlage gehen auch die gemeinsamen Verläufe: das Protokoll der HealthCheck-Dienste, der Wartungsstand, die Sensorstatistik und der Empfangsverlauf. Backups, Einstellungen und eigene Töne bleiben, damit nach einer Neuinstallation nichts verloren ist. **Reste andernorts gelöschter Anlagen:** 5 Minuten nach jedem Start von Home Assistant und danach täglich räumt die Integration auch auf, was eine gelöschte Anlage hinterlassen hat (ihre Ablagen und gemerkte Sensoränderungen), auch wenn die Anlage in Home Assistant selbst und nicht im Panel entfernt wurde. Jede noch vorhandene Anlage zählt, auch eine deaktivierte; Backups, Einstellungen und eigene Töne bleiben unberührt.
- **Filter "Phase" bei den Aktionen:** in der Fusszeile der Seite Konfiguration › Aktionen zeigt neben "Aktionen übernehmen von …" eine zweite Auswahl nur eine Phase des Ablaufs (Scharfschalten beginnt, Anlage scharf geschaltet, Stiller Alarm, Eingangsverzögerung läuft, Alarm beginnt, Alarm endet, Anlage deaktiviert), in der Reihenfolge des Ablaufs; Standard sind alle Phasen. Nur die Ansicht: Entwurf, Speichern und Kopieren betreffen immer den ganzen Ablauf. Phasen, die es in einem Reiter nicht gibt (zum Beispiel Scharfschalten bei "Immer aktiv"), werden dort nicht angeboten.
- **"HealthCheck melden": Meldung wiederholen und Lebenszeichen pausieren (nur im Ablauf des Alarms):** unter "Bis der Alarm endet" hat die Aktion zwei Schalter, bei einer neuen Aktion beide **an**. **"Meldung wiederholen"** sendet die Meldung bis zum Ende des Alarms erneut, **im selben Abstand wie die Lebenszeichen des gewählten Dienstes**: der Abstand steht im Text und lässt sich hier nicht ändern, beim Anbieter muss also nichts angepasst werden. **"Lebenszeichen pausieren"** hält die normalen Lebenszeichen dieses Dienstes bis zum Ende des Alarms zurück, damit sie die Meldung nicht überschreiben (die Fehlermeldung des Selbsttests geht weiter hinaus). Beides endet mit Deaktivieren oder Quittieren; die Lebenszeichen laufen dann gleich wieder an. Es gilt nie in einem Test und nie in den Listen neben dem Alarm und hält nie einen Schritt oder den Alarm auf. Nach einem Neustart mitten im Alarm geht es weiter (eine Meldung geht gleich hinaus). Aktionen, die vor dieser Version gespeichert wurden, tragen die Schalter nicht und verhalten sich wie bisher (Schalter aus); das Protokoll des Dienstes zeigt die Wiederholungen als "Wiederholte Meldung".

### Geändert

- **"HealthCheck melden" ganz unten in der Liste:** in der Auswahl einer neuen Aktion steht der Schritt jetzt zuunterst, nach der Gruppe, in jeder Liste.
- **"Aufruf" in der Aktion "HealthCheck melden" ist eine reine Anzeige:** er sieht nicht mehr wie ein Textfeld aus (keine Eingabefläche), die Adresse steht als lesbarer Text da, und ein Kopierknopf daneben legt die ganze Adresse in die Zwischenablage.

### Entfernt

- **Knopf "Integration in HA öffnen"** in der Kopfzeile des Panels.

## [1.81.0] - 2026-11-22

Nicht veröffentlicht; enthalten in 1.82.0.

## [1.80.0] - 2026-11-22

Nicht veröffentlicht; enthalten in 1.82.0.

## [1.79.1] - 2026-11-22

Nicht veröffentlicht; enthalten in 1.82.0.

## [1.79.0] - 2026-11-22

### Entfernt

- **Einstellung "Deaktivieren im Alarm" (aus 1.78.0):** der senkrechte Schieber und seine Warnung entfallen wieder. "Deaktivieren" beendet den Alarm immer und schaltet die Anlage ab, wie in Home Assistant und HomeKit. Ein von 1.78.0 gespeicherter Wert wird beim Laden der Anlage verworfen; Backups aus 1.78.0 lassen sich weiter einspielen (der Wert wird ignoriert). Sonst ist alles wie in 1.77.0.

## [1.78.0] - 2026-11-22

### Hinzugefügt

- **Deaktivieren im Alarm (Einstellung je Anlage):** unter Konfiguration › Anlage › Zeiten und Verhalten wählt ein senkrechter Schieber (die Reiterleiste mit ihrer gleitenden Kapsel, aufrecht), was "Deaktivieren" tut, solange ein Alarm läuft. **"Deaktivieren beendet den Alarm"** (Standard, wie bisher und wie in Home Assistant und HomeKit): der Alarm stoppt und die Anlage schaltet ab. **"Deaktivieren quittiert nur":** der Alarm endet, die Anlage bleibt im selben Modus scharf, die Aktionen "Nach dem Quittieren" laufen, "Beim Deaktivieren" erst beim zweiten Deaktivieren; ein Code wird weiter verlangt. Die Einstellung gilt für die ganze Anlage, nicht je Modus, wird mit "Speichern" gesichert und gehört ins Backup. Bestehende Anlagen behalten den Standard. Ein von Hand ausgelöster Alarm bei deaktivierter Anlage endet immer deaktiviert. Solange "Deaktivieren quittiert nur" gewählt ist (Abweichung vom Standard), warnt ein Hinweis unter dem Schieber, dass HomeKit und andere Apps weiter "Scharf" zeigen und ein zweites Deaktivieren nötig ist.

## [1.77.0] - 2026-11-22

### Hinzugefügt

- **Aktion "HealthCheck melden":** einen Alarm an einen HealthCheck-Dienst zu melden ist jetzt eine Aktion; so passt es zum Konzept der Alarmaktionen und lässt sich einsetzen, wo es Sinn macht (Alarm, nach dem Quittieren, beim Scharfschalten, in den Verzögerungen, beim Deaktivieren, bei einem stillen Alarm, auch in einer Gruppe; nicht in der Überwachung). Sie wird erst angeboten, wenn ein Dienst eingerichtet ist. Du wählst den Dienst in einer Auswahl der eingerichteten, und das Einzige, das du bearbeitest, ist der **Zusatz**; bei einem erkannten Dienst wird der Vorschlag eingesetzt, und "Vorschlag übernehmen" steht daneben, sobald du ihn änderst. Ein Feld darunter zeigt nur zur Ansicht den ganzen Aufruf (die Adresse des Dienstes mit deinem Zusatz). Ein Link "HealthCheck-Dienste öffnen" führt zu den Diensten, ohne die Aktion zu verlassen. Der Play-Knopf der Karte sendet die Meldung einmal (als Test, im Protokoll des Dienstes als solcher zu sehen, der Selbsttest liest nur). Jede Aktion hat ihren eigenen Zusatz, so lässt sich je Alarmart etwas anderes melden. Der Aufruf ist eine eigene Aufgabe: er wartet nie und hält den Alarm nie auf. Wird der Dienst später gelöscht, sagt die Karte "Dienst fehlt" und der Selbsttest meldet es.

### Geändert

- **Dienste haben keinen Alarm-Zusatz mehr:** das Kapitel "Bei Alarm" entfällt im Formular eines Dienstes, ebenso der automatische Alarm-Aufruf (ein Dienst wurde aufgerufen, sobald eine Anlage auslöste) und der Knopf "Alarm senden" in der Liste und im Kopf des Protokolls; es bleiben "Fehler senden" und "Lebenszeichen senden". **Ein eingerichteter Alarm-Zusatz (1.73.0 bis 1.76.x) entfällt: richte stattdessen eine Aktion "HealthCheck melden" ein.** Der Text "Was sind HealthCheck-Dienste?" nennt, dass sich Dienste in den Alarmaktionen verwenden lassen.
- **Vorschau einer Routine (Editor und Auge):** die Zustände, in denen die Routine nicht läuft, tragen jetzt ein rotes Kreuz an der Stelle, wo der ausgeführte Zustand den Haken hat. Knopf und Schrift bleiben grau.
- **"Vorschlag übernehmen":** der Knopf neben einem Vorschlag (Fehler-Zusatz, Dashboard-Link, Aktion) heisst jetzt "Vorschlag übernehmen", damit man ihn nicht mit Speichern verwechselt.
- **Namen ohne "(freiwillig)":** das Namensfeld einer Aktions-Gruppe und eines Backups trägt keinen Zusatz "(freiwillig)" oder "(optional)" mehr; es bleibt kein Pflichtfeld.

## [1.76.2] - 2026-11-22

Nicht veröffentlicht; enthalten in 1.77.0.

## [1.76.1] - 2026-11-22

### Geändert

- **Ampel in der Zeile der HealthCheck-Dienste:** unter Konfiguration › Anlage sagt die Zeile der Dienste es jetzt positiv: ein kleiner grüner Punkt und "Alles in Ordnung", wenn kein Lebenszeichen gescheitert ist, ein kleiner roter Punkt und "1 Dienst: letztes Lebenszeichen gescheitert", wenn eines gescheitert ist. Der Text bleibt schlicht wie bei den anderen Zeilen.

### Behoben

- **Langer Dashboard-Link in den Angaben eines Dienstes:** ein langer Link lief auf dem Handy aus der Zeile und unter den Kopierknopf. Er bricht jetzt wie die anderen langen Werte innerhalb der Zeile um.

## [1.76.0] - 2026-11-22

### Hinzugefügt

- **Link zum Dashboard eines HealthCheck-Dienstes (freiwillig):** beim Hinzufügen und Bearbeiten eines Dienstes nimmt ein neues Kapitel "Dashboard" ganz unten im Formular einen Link zur Anmeldeseite oder zum Dashboard des Dienstes auf. Bei Diensten, die Alarmageddon kennt, schlägt es einen vor (Healthchecks.io, Better Stack und Cronitor: ihre Anmeldeseite; Uptime Kuma und ein selbst gehostetes Healthchecks: die Adresse deines eigenen Servers), trägt ihn ein, solange du das Feld nicht berührt hast, und bietet danach "Übernehmen" an; du kannst ihn durch den Link direkt zu deinem eigenen Dashboard ersetzen oder leer lassen. Nur wenn ein Link gesetzt ist, zeigen die Angaben des Dienstes eine Zeile "Dashboard" mit dem Link (öffnet in einem neuen Fenster) und einem Knopf, der ihn kopiert. Angenommen werden nur http- und https-Links; der Link gehört zum Backup.

### Geändert

- **Protokoll der HealthCheck-Dienste: 7 Tage als grosses Raster, keine Auswahl bei einem einzigen Dienst:** die Grafik der 7 Tage ist jetzt das Raster aus Tagen und Stunden der 30 Tage, nur grösser (eine Zeile je Tag mit Beschriftung, quadratische Zellen, das schlechteste Ergebnis jeder Stunde); die Zeitleiste je Tag entfällt. Bei nur einem Dienst steht der Name im Kopf der Angaben ohne Pfeil und ohne Menü, denn es gibt nichts umzuschalten.
- **Selbsttest und HealthCheck sind zwei Kapitel:** unter Konfiguration › Anlage ist das Kapitel "HealthCheck" aufgeteilt. "Selbsttest" (letzte Prüfung, "Jetzt prüfen", "Probleme anzeigen", die beiden Abstände) und "HealthCheck" (die Lebenszeichen an externe Dienste, "Dienst hinzufügen", "Dienste anzeigen") haben je einen eigenen Kapitelmarker und eine eigene Kachel mit eigenem Symbol, gleich aufgebaut wie die anderen.

## [1.75.3] - 2026-11-22

### Geändert

- **Akzentfarbe: nur der Punkt in der Zeile, ein verschiebbarer Schieber im Fenster:** die Zeile unter Konfiguration › Anlage zeigt nur noch die gewählte Farbe als Punkt mit ihrem Namen (die kleine Vorschau aus Schalter, Knopf und Balken entfällt, sie sah aus wie echte Bedienelemente). Im Fenster ist der Balken der Vorschau jetzt ein Schieber, den du ziehen oder antippen kannst; er füllt sich in der gewählten Farbe. Wie der Rest der Vorschau ändert er nichts und speichert nichts. Auf dem Handy ist der Knopf "Akzentfarbe ändern" nicht mehr über die ganze Breite gestreckt: er steht links und ist so gross wie "Assistent starten".

## [1.75.2] - 2026-11-22

### Geändert

- **Akzentfarbe: Vorschau in der Zeile und bedienbare Vorschau im Fenster:** die Zeile unter Konfiguration › Anlage zeigt die gewählte Farbe als Punkt (wie das Logo) mit ihrem Namen und einer kleinen Vorschau (Schalter, Knopf, Balken). Im Fenster ist die Vorschau eine kleine Simulation: Reiter, Schalter, Haken, Marke und Knopf lassen sich antippen und reagieren in der gewählten Farbe; es wird nichts geändert oder gespeichert.

## [1.75.1] - 2026-11-22

### Geändert

- **Akzentfarbe in eigenem Fenster:** Unter Konfiguration › Anlage ist die Akzentfarbe jetzt eine Zeile wie Eigene Töne, Codes pro Person und Backups: mit eigenem Symbol (eine Farbpalette, in Orange) und dem Knopf "Akzentfarbe ändern". Das Fenster zeigt die zehn Farben und darunter eine kleine Vorschau, wie das Panel mit der gewählten Farbe aussieht (Reiter, Knopf, Schalter, runder Pfeil, Haken, Markierung, Link und Balken); die Farbe zeigt sich auch sofort im ganzen Panel hinter dem Fenster. "Übernehmen" nimmt die Farbe in die Seite, "Abbrechen" (oder das Kreuz) stellt die alte Farbe zurück. Gespeichert wird erst mit "Speichern" der Seite: bis dahin trägt die Zeile "Noch nicht gespeichert" mit dem orangen Punkt.

## [1.75.0] - 2026-11-21

### Hinzugefügt

- **Akzentfarbe je Alarmanlage:** Unter Konfiguration › Anlage, über dem Einrichtungsassistenten, wählst du die Farbe der Knöpfe, Schalter, Pfeile und Markierungen dieser Alarmanlage, aus denselben zehn Farben wie im Device Panel (Home Assistant, Himmelblau, Ozeanblau, Türkis, Indigo, Rosa, Orange, Rot, Tannengrün, Graphit). "Home Assistant" folgt der Farbe deines Themes. Die Farbe zeigt sich sofort als Vorschau und wird mit "Speichern" der Seite gesichert. Beim Hinzufügen einer Alarmanlage wählst du die Farbe im selben Fenster. Sie gilt überall dort, wo das Panel sein Blau nutzte, und gehört zum Backup.

### Geändert

- **HealthCheck-Dienste, Knopf "Protokoll":** Der Knopf in der Liste der Dienste hat ein neues Symbol, ein Diagramm im Kasten (vorher eine Uhr mit Pfeil).
- **HealthCheck-Dienste, "Sortieren nach" auf dem Handy:** Neben der Zahl stehen eine Auswahl (Dienst, Zuletzt, Intervall, Status) und ein Knopf für die Richtung, wie im Device Panel. Die Zeile klebt unter Titel und Suche; am Computer bleiben die sortierbaren Spaltenköpfe der Tabelle.

## [1.74.7] - 2026-11-21

Nicht veröffentlicht; enthalten in 1.75.0.

## [1.74.6] - 2026-11-21

### Behoben

- **Zauberstab des Assistenten, Schweif und Punkt:** Der Schweif kommt jetzt wirklich aus dem Punkt. Der Punkt ist der Träger der Sternschnuppe (er dreht um die Mitte des Knopfes, und der Schweif gehört zu ihm), darum kann der Schweif dem Punkt weder vorauslaufen noch hinterherhinken. Der dunkle Rand um den Punkt ist dünner und weicher, der Punkt bleibt auf der Fahrt kleiner, und die Explosion am Ende ist ein dünner Ring in der Farbe des Punktes.

## [1.74.5] - 2026-11-21

### Hinzugefügt

- **Einrichtungsassistent, Startseite:** Oben links ein Logo, ein runder Farbverlauf von Blau zu Violett mit dem weissen Zauberstab (derselbe Stab wie im Knopf im Kopf), damit man den Assistenten später wiedererkennt.

### Geändert

- **Zauberstab des Assistenten:** Der Punkt bleibt die ganze Zeit sichtbar: Nach dem Einsaugen der Sterne fährt er selbst als Kopf der Sternschnuppe um den Knopf, den Schweif hinter sich (vorher verschwand er und tauchte am Ende wieder auf). Die Runde dauert 1,3 statt 1 Sekunde, eine Welle 3,9 Sekunden.

## [1.74.4] - 2026-11-21

### Geändert

- **Zauberstab des Assistenten, Ablauf wie im Comic:** Alles löst der Stab aus, ohne Pausen. Er schwingt im kleinen Kreis und schnippt zum Punkt; mit dem Schnippen gleiten die Sterne zum Punkt und werden eingesogen, der Punkt schwillt mit jedem Stern an. Kaum ist der letzte drin, rast der Punkt als Sternschnuppe los, dreht eine Runde um den Knopf, leuchtet bei der Ankunft auf und explodiert in einem Ring, und im selben Augenblick werden die Sterne an ihrem Platz wieder eingeblendet. Eine Welle dauert 3,6 Sekunden.

## [1.74.3] - 2026-11-21

### Geändert

- **Zauberstab des Assistenten, neuer Ablauf:** Zuerst bewegt sich nur der Stab (1,4 s). Mit seiner letzten Bewegung beginnen die Sterne zu wackeln, und im selben Augenblick fängt die Sternschnuppe an, um den Knopf zu drehen (der Punkt löst sich). Die Sterne holen aus, schiessen nacheinander zur Sternschnuppe und gehen in ihr auf, die kurz heller leuchtet; sie beschleunigt und saust einmal um den Knopf. Bei der Ankunft blitzt der Punkt auf und bleibt, und die Sterne tauchen nacheinander blinkend wieder auf. Eine Welle dauert 4,4 Sekunden.

## [1.74.2] - 2026-11-21

### Geändert

- **Zauberstab des Assistenten:** Stab, Sterne und Sternschnuppe beginnen im selben Augenblick, ohne Lücke: während der Stab schwingt, wackeln die Sterne, und die Sternschnuppe fährt vom Punkt aus los, erst langsam und dann immer schneller (kurze Beschleunigungskurve) einmal um den Knopf; sobald der Stab zur Ruhe kommt, blitzt der Punkt kurz auf und bleibt stehen.

## [1.74.1] - 2026-11-21

### Geändert

- **Formular der HealthCheck-Dienste:** Der Titel "Bei Alarm (freiwillig)" heisst jetzt "Bei Alarm"; beide Zusätze sind freiwillig. Bei einem erkannten Dienst setzt Alarmageddon beide für dich ein (solange du sie nicht angefasst hast); du kannst sie leeren oder ohne sie speichern. Ohne Fehler- oder Alarm-Zusatz wird der passende Test-Knopf ("Fehler senden", "Alarm senden") nicht angezeigt, in der Liste und im Kopf des Protokolls.
- **Zauberstab des Assistenten:** Sobald der Stab aufhört sich zu bewegen, fangen die Sterne an zu wackeln, und gleichzeitig fährt die Sternschnuppe vom Punkt aus los, erst langsam und dann immer schneller (kurze Beschleunigungskurve) einmal um den Knopf; am Ende blitzt der Punkt kurz auf und bleibt stehen.

### Behoben

- **Einrichtungsassistent, "Weitere Funktionen":** nach dem Sprung in ein Fenster der Konfiguration und dem Schliessen bleibt der letzte Schritt an der Stelle, an der du ihn verlassen hast (vorher sprang er nach oben). Auf dem Handy ist "Assistent starten" (Konfiguration › Anlage) linksbündig und so breit wie "Anlage löschen" darunter, nicht über die ganze Breite.
- **Neue Routine:** Das Feld "Name" war rot und eine Meldung zur Zahl der Zeichen stand da, sobald das Fenster aufging, als hätte jemand schon versucht zu speichern. Das Formular beginnt jetzt ruhig: Der Name wird erst rot, wenn man ihn angefasst hat, die Meldung erscheint nach der ersten Änderung im Formular, und "Speichern" bleibt gesperrt, solange etwas fehlt. Fokus und Lage des Fensters bleiben, wie sie waren.

## [1.74.0] - 2026-11-21

Enthält die Änderungen aus 1.72.0 und 1.73.0 (beide wurden nicht als solche veröffentlicht).

### Behoben

- **Update vom Stand, der als "1.73.0" veröffentlicht wurde:** Ein Release mit dem Tag `1.73.0` (ohne "v") wurde versehentlich auf einem Zwischenstand desselben Tages veröffentlicht. Die Versionsnummer war damit vergeben, und Home Assistant bot den fertigen Stand nicht als Update an. 1.74.0 trägt den fertigen Stand von 1.73.0 unter neuer Nummer.

## [1.73.0] - 2026-11-21

Nicht veröffentlicht; enthalten in 1.74.0.

### Hinzugefügt

- **Alarm-Aufruf der HealthCheck-Dienste:** Neben dem Fehler-Zusatz (der Selbsttest hat Probleme) kann ein Dienst einen **Alarm-Zusatz** haben (freiwillig). Löst eine Anlage aus, ruft Alarmageddon den Dienst sofort damit auf (erkannt innerhalb von 10 Sekunden, nie vom Mindestabstand aufgehalten), damit der Dienst "Alarm ausgelöst" statt "Selbsttest fehlgeschlagen" meldet. Endet der Alarm, geht das normale Lebenszeichen hinaus. Ein Alarm hat Vorrang vor einem Fehler des Selbsttests. Dienste ohne Alarm-Zusatz verhalten sich wie bisher. Ein hängender Dienst hält einen Alarm nie auf.
- **Zweiter Knopf "Alarm senden"** in der Liste der Dienste und im Kopf des Protokolls, nur bei einem Dienst mit Alarm-Zusatz; das Protokoll hält den Aufruf als eigene Art Ereignis fest.
- **Vorschläge mit Nachricht auf Englisch:** Für Cronitor (`?state=fail&message=…`) und Uptime Kuma (`?status=down&msg=…`) tragen Fehler- und Alarm-Zusatz eine kurze Nachricht; für Healthchecks.io und Better Stack (die Nachricht geht dort nur per POST) `/fail` und für den Alarm `/2`. Den Alarm-Zusatz schlägt das Fenster nur vor ("Übernehmen"), es füllt ihn nie von selbst aus.
- **Zauberstab des Einrichtungsassistenten:** Er wiederholt sich nach 30 Sekunden Pause und endet mit einer Sternschnuppe rund um den Knopf, wie im Device Panel; die Sternschnuppe startet in dem Moment, in dem der Zauberstab aufhört sich zu bewegen.

### Geändert

- **Formular der HealthCheck-Dienste in Kapiteln:** Dienst, Bei Fehler des Selbsttests, Bei Alarm (freiwillig), Intervall, je mit Titel und Strich davor.
- **Protokoll der HealthCheck-Dienste:** Die Grafik für 90 Tage ist jetzt eine **6-Monats**-Grafik (voller); 90 Tage entfällt.
- **Aktionsknöpfe eingefärbt:** "Lebenszeichen senden" leicht grün, "Fehler senden" leicht orange, "Alarm senden" leicht rötlich; Stift und Protokoll bleiben neutral. Das X und die runden Knöpfe im Kopf des Protokolls sind auf dem iPad gleich gross und auf einer Höhe.
- **"Übernehmen" beim Vorschlag** (Fehler- und Alarm-Zusatz) ist ein kräftiger Knopf mit getöntem Hintergrund und Rand statt eines blassen Links, damit er nicht überlesen wird.
- **Einrichtungsassistent, "Weitere Funktionen":** Ein runder Pfeil in jeder Zeile springt direkt zur Funktion (Routinen, Codes pro Person, Eigene Töne, HealthCheck): Konfiguration › Anlage öffnet sich mit dem Fenster. Das Schliessen des Fensters führt zurück in den Assistenten auf denselben Schritt; unterwegs wird nichts abgeschlossen. Die Dashboard-Karte hat keinen Sprung (sie steht im Dashboard von Home Assistant).
- **Zeitraum der Sensoransicht und des Protokolls der HealthCheck-Dienste** (3 Stunden bis 1 Jahr) ist eine Reiterleiste mit gleitender Kapsel wie überall; vorher war es eine ruhende Leiste ohne Kapsel, beim Wechseln bewegte sich nichts.
- **Code hinzufügen:** Benutzer, Name und Code sind Kapitel (fetter Titel mit Strich davor, wie bei "Routine hinzufügen"); der Einrichtungsassistent nutzt dasselbe Fenster. Der Fokus geht gleich ins Feld "Name", damit man lostippen kann, das Fenster scrollt dafür aber nicht mehr nach unten (auf dem iPhone verschwand der Titel).
- **Kleine Fenster mit einem Namensfeld sehen überall gleich aus:** "Backup erstellen", "Anlage hinzufügen", Umbenennen und Löschen tragen den Feldtitel als Kapitel (fetter Titel mit Strich davor), wie "Code hinzufügen" und "Ton hochladen". Das Fenster zum Löschen bekommt das Kapitel "Bestätigung". Der Fokus scrollt in diesen Fenstern nicht mehr.
- **Abstände des Selbsttests** (Konfiguration › Anlage › HealthCheck): die Symbole vor "Nicht scharf" und "Scharf" sind grün und rot, im selben Ton wie auf der Karte der Anlage; die Schrift bleibt neutral.
- **Ton hochladen** (Fenster "Eigene Töne" und Schritt der Aktionen): "Name" und "Datei" sind Kapitel wie bei "Code hinzufügen", mit gleicher Schrift und Grösse.

### Behoben

- **Ecken der Tabellen auf dem Handy:** Die klebende Kopfzeile der Tabellen in den Fenstern HealthCheck-Dienste und Backups deckte die runden Ecken der Karte zu; die Ecken sind jetzt rund. Die sechs Knöpfe eines Dienstes passen auf dem Handy in die Zeile.

## [1.72.0] - 2026-11-20

Nicht veröffentlicht; enthalten in 1.74.0.

### Hinzugefügt

- **Statuskarte mit HealthCheck:** Sobald HealthCheck-Dienste eingerichtet sind, zeigt die Statuskarte auf einem Dashboard sie neben dem Selbsttest, wie die Statuskachel des Panels (alle in Ordnung, Fehler gemeldet, gescheitert). Die Statusentität trägt die Zahlen als Attribute (`healthcheck`, `healthcheck_ok`, `healthcheck_report`, `healthcheck_fail`), nie eine Adresse.
- **Einrichtungsassistent, "Weitere Funktionen":** "Eigene Töne" stehen jetzt auch in der Liste.

### Geändert

- **Filter der Sensoren** (Konfiguration › Sensoren und "Sensoren hinzufügen"): ein eigener Filter für Wassermelder; bei eingeschalteter Überwachung filtern Temperatur, Luftfeuchtigkeit, Helligkeit und Luftqualität die Messwerte nach Art, statt eines Filters "Messwerte". "Weitere" nimmt alles, was keinen eigenen Filter hat (Rauch, Gas, Hitze, Erschütterung, Sabotage, Geräusch, Glasbruch und Ähnliches, Luftdruck). Es erscheinen nur die Filter, zu denen es Sensoren gibt.
- **Einrichtungsassistent, "Weitere Funktionen":** Die Symbole haben die Farbe ihres Kapitels unter Konfiguration › Anlage.

## [1.71.0] - 2026-11-20

### Hinzugefügt

- **Knopf für den Einrichtungsassistenten im Kopf:** Solange der Einrichtungsassistent einer Anlage nicht fertig ist ("Später", "Nicht mehr anzeigen" oder noch nicht begonnen), steht neben dem Stift ein runder Knopf mit Zauberstab, in jedem Reiter. Er führt genau beim Schritt weiter, bei dem du aufgehört hast (der Tooltip nennt ihn); bei offenen Änderungen fragt er vorher. Einmal je Laden des Panels, fünf Sekunden nachdem er erscheint, schwingt der Zauberstab kurz. Nach "Fertig" ist der Knopf weg; "Von vorn" bleibt unter Konfiguration › Anlage.
- **Einrichtungsassistent, zwei Testmeldungen:** Der Schritt "Meldungen" und "Ausprobieren" am Schluss bieten einen Test für die Empfänger von Alarmen und einen für die Empfänger von Wartungsmeldungen (sie können verschieden sein). Jeder Knopf ist frei, sobald seine Gruppe einen Empfänger hat; offene Änderungen der Seite werden wie bisher von selbst gespeichert.

### Geändert

- **Einrichtungsassistent auf dem Handy:** "Zurück" und "Weiter" teilen sich die Breite der Fusszeile zu gleichen Teilen.
- **Einrichtungsassistent auf breiten Bildschirmen:** "Später" oben und "Weiter" unten stehen am rechten Rand des Inhalts statt am Rand des Fensters.

### Behoben

- **Listen in Fenstern auf dem Handy:** In "Messwerte hinzufügen" des Einrichtungsassistenten liefen lange Namen in die nächste Zeile (die Zeilen wurden auf die Höhe der Liste zusammengedrückt). Jede Zeile behält jetzt die Höhe ihres Inhalts; die Zeilen der Messwerte haben dazu mehr Platz, und die Bereiche heben sich als Überschriften ab. Dasselbe gilt für die anderen Listen dieser Art ("Sensoren hinzufügen", die Wahl von Geräten und Sensoren in Regeln und Routinen).

## [1.70.0] - 2026-11-20

### Geändert

- **Einrichtungsassistent, Schritt "Überwachung":** Die Messwerte erscheinen nicht mehr alle auf einmal als Knöpfe (bei vielen Sensoren eine sehr lange Liste, die die Regeln weit nach unten schob). Die Liste beginnt leer; "Messwerte hinzufügen" öffnet ein Fenster wie "Sensoren hinzufügen" mit Suche und Filtern (Temperatur, Luftfeuchtigkeit, Helligkeit, Luftqualität, Weitere; nur die vorhandenen), in dem du die gewünschten Messwerte ankreuzt. Die gewählten stehen in einer Liste fester Höhe mit ihrem jetzigen Wert, Suche, denselben Filtern und einem Papierkorb zum Entfernen. Hinzufügen und Entfernen gelten wie bisher sofort.
- **Einrichtungsassistent, "Fertig":** Aus "Wenn du mehr willst" wird "Weitere Funktionen", eine Liste zur Information statt Kacheln, die anklickbar aussahen: Routinen, Codes pro Person, HealthCheck und die Dashboard-Karte, je mit dem Ort, wo sie stehen. Darunter schliesst "Konfiguration öffnen" den Assistenten wie "Fertig" ab und öffnet Konfiguration › Anlage.
- **Einrichtungsassistent, Testmeldung im Schritt "Meldungen":** Der Hinweis sagt nicht mehr "(speichert diesen Schritt zuerst)". Der Knopf speichert offene Änderungen der Seite wie bisher selbst; separat speichern muss man nichts.

### Behoben

- **Einrichtungsassistent:** Wer beim Schritt "Überwachung" "Später" wählte, landete am nächsten Tag bei "Fertig" statt bei "Überwachung", weil der Schritt ausgeblendet war, solange die Messwerte noch luden. Jetzt geht es genau dort weiter.

## [1.69.0] - 2026-11-20

### Hinzugefügt

- **Einrichtungsassistent:** eine neue Anlage öffnet von selbst einen Einrichtungsassistenten, einmal, beim ersten Mal, wenn das Panel sie zeigt (im Panel oder unter Einstellungen › Geräte & Dienste hinzugefügt). Er fragt nur das Wichtigste und erklärt unterwegs: **Modi** (Anwesend, Abwesend, Nacht, dazu Rauch, Wasser und Gas immer aktiv), **Sensoren** (alle passenden Sensoren von Home Assistant mit Filtern und Suche), **Zuordnung und Eingang** (die Sensortabelle aus Konfiguration › Sensoren, vorbelegt nach Sensorart: Türen und Fenster in jedem Modus, Bewegung nur bei Abwesend, Rauch, Wasser und Gas immer; die Eingangstür, die Zeit zum Verlassen und die Zeit zum Deaktivieren), **Code** (freiwillig; mit dem eigenen Benutzer vorbelegt), **Meldungen** (Empfänger der Alarm- und der Wartungsmeldungen, ein Schalter je Meldung, eine Testmeldung), **Alarmaktionen** (der Editor aus Konfiguration › Aktionen, dazu schnell hinzuzufügen "Sirene 3 Minuten" und "Alarmton") und **Überwachung** (nur, wenn es passende Messwert-Sensoren gibt). "Fertig" fasst alles zusammen, mit "Ändern" je Schritt, einem Test der Alarmaktionen, einer Testmeldung und "Bereit zum Scharfschalten" je Modus.
  - Jeder Schritt wird mit "Weiter" gespeichert, über dasselbe Speichern wie die Reiter der Konfiguration. Am Computer zeigt links eine Schrittliste, was erledigt ist, auf dem Handy ein Fortschrittsbalken.
  - "Später" fragt "Morgen wieder anzeigen" (am nächsten Tag öffnet er genau beim Schritt, bei dem du aufgehört hast) oder "Nicht mehr anzeigen".
  - Ein neues Kapitel "Einrichtungsassistent" unter Konfiguration › Anlage, direkt vor "Anlage löschen", zeigt, wo er steht, und startet ihn erneut, bei diesem Schritt oder von vorn, mit allem, was eingerichtet ist, vorgewählt.
  - Anlagen, die es vor diesem Update gab, und Anlagen aus einem Backup bekommen ihn nicht von selbst. Sein Stand gehört nicht ins Backup und verschwindet mit der Anlage.

### Geändert

- **Anlage im Panel hinzufügen** öffnet jetzt den Einrichtungsassistenten der neuen Anlage (bisher: Konfiguration › Sensoren). "Später" führt wie bisher dorthin.
- **Konfiguration › Benachrichtigungen, neues Design:** Jede Meldung unter "Störungsmeldungen" und "Wartungsmeldungen" ist eine Karte wie die festen Meldungen unter Konfiguration › Aktionen: Schalter, Symbol in der Farbe ihres Kapitels (Störungsmeldungen rot, Wartungsmeldungen orange, ausgeschaltet grau), Titel, eine Kurzfassung (an wen, kritisch, die eigenen Einstellungen wie "unter 20 % · nach 3 Prüfungen"), Play (Testmeldung) und Stift. Der Stift öffnet ein Fenster mit allen Einstellungen der Meldung: "Meldung senden", Empfänger, Zustellung (Kritisch mit Lautstärke, "in Home Assistant stehen lassen") und die eigenen Einstellungen der Meldung. Zahlen sind einheitlich: Beschriftung links, Feld und Einheit rechts in einer Flucht, der Hinweis darunter. "Übernehmen" überträgt die Änderungen auf die Seite; gespeichert wird wie bisher nur mit "Speichern" unten. Eine geänderte Karte zeigt "Noch nicht gespeichert" mit dem orangen Punkt, wie überall im Panel; "Abbrechen", X und Escape fragen, bevor sie Änderungen im Fenster verwerfen. Am Computer stehen die Karten in zwei Spalten, auf dem Handy in einer. "Einstellungen pro Modus" bleibt oben bei den Störungsmeldungen.
- **Meldungen der HealthCheck-Dienste:** jetzt eine Wartungsmeldung "HealthCheck-Dienst antwortet nicht" unter Konfiguration › Benachrichtigungen › Wartungsmeldungen, aufgebaut wie "Selbsttest": Schalter, Empfänger (Standard: die der Wartung), Kritisch mit Lautstärke, "in Home Assistant stehen lassen", Testmeldung, dazu "Meldung nach … Fehlversuchen" (1 bis 10, Standard 2) und "Melden, wenn er wieder antwortet" (Standard an; dieselben Empfänger, nie kritisch, ersetzt die Meldung "antwortet nicht"). Die Texte sind fest; das Kapitel "HealthCheck-Dienste" mit eigenen Texten und Klickziel entfällt. Einstellungen aus 1.68.0 werden übernommen (an/aus, Empfänger, Kritisch, Lautstärke, "stehen lassen", die Zahl und an/aus von "antwortet wieder").
- **Protokoll der HealthCheck-Dienste:** Der Kopf zeigt statt "Bearbeiten" die runden Knöpfe der Liste: "Fehler senden", "Lebenszeichen senden" und den Stift, mit denselben Symbolen und in derselben Reihenfolge. Nach dem Senden lädt das Protokoll neu, mit dem neuen Aufruf.

## [1.68.0] - 2026-11-19

### Hinzugefügt

- **Protokoll der HealthCheck-Dienste:** Ein neuer runder Knopf "Protokoll" als erster Knopf in jeder Zeile der HealthCheck-Dienste öffnet das Protokoll dieses Dienstes, aufgebaut wie die Sensoransicht. Oben der Name als Auswahl zum Wechseln zwischen den Diensten (je in der Farbe seines Zustands und seit wann), der Zustand und "Bearbeiten". Drei Kacheln: **Verlauf**, **Antwortzeit** und **Dienst**; der Zeitraum reicht von 3 Stunden bis 1 Jahr.
  - **Verlauf:** bis 1 Tag ein "Herzschlag" mit einem Balken je Aufruf oder Abschnitt (Höhe: Antwortzeit, Farbe: Lebenszeichen, Fehler gemeldet, gescheitert, Test; grau, wo es keine Daten gibt, weil Home Assistant aus war) und darunter ein Band, das den Zustand ohne Unterbruch zeigt. 7 Tage zeigen eine Zeitleiste je Tag, 30 Tage ein Raster aus Tagen und Stunden wie bei den Bewegungsmeldern, 90 Tage und 1 Jahr ein Raster aus Monaten und Tagen (eine Zelle je Tag, grau bei einer Lücke von mehr als 30 Minuten) mit der Zahl der Tage mit Ausfall, mit Fehlermeldung und mit Lücke. Kennzahlen: erfolgreich in Prozent, Lebenszeichen, gescheitert, Fehler gemeldet, Antwortzeit im Mittel.
  - **Antwortzeit:** eine Linie mit den Zonen schnell (bis 300 ms), langsam und sehr langsam (über 1 s) und eine gestrichelte rote Marke bei jedem gescheiterten Aufruf; Kennzahlen aktuell, im Mittel, langsamster Aufruf, ohne Antwort.
  - **Dienst:** Name, erkannter Dienst, die ganze Ping-URL, Fehler-Zusatz, Aufruf bei Fehler, Intervall, Zustand, letzter Aufruf und seit wann das Protokoll aufzeichnet, je mit Knopf zum Kopieren.
  - **Listen "Ereignisse" und "Alle Aufrufe":** Ereignisse sind gescheitert (aufeinanderfolgende Fehler als ein Ereignis mit ihrer Anzahl), Fehler gemeldet wegen des Selbsttests (mit der Zahl der Probleme), Test, wieder in Ordnung und das erste Lebenszeichen nach einem Start; alle Aufrufe zeigen Ergebnis, Antwortzeit und Auslöser. Beide folgen genau dem oben gewählten Zeitraum, und die Zahl am Reiter ist die Zahl der Liste. Einzelne Aufrufe bleiben 24 Stunden; ab 7 Tagen sagt die Liste, dass sie die letzten 24 Stunden zeigt. Suche und Sortierung nach jeder Spalte.
  - Aufbewahrt: einzelne Aufrufe 24 Stunden, Stundenwerte 30 Tage, Tageswerte und Ereignisse ein Jahr (höchstens 1000 Ereignisse je Dienst); bei 5 Minuten Intervall üblich rund 60 KB je Dienst, höchstens rund 160 KB. Geschrieben spätestens 10 Minuten nach einem Aufruf und beim Beenden von Home Assistant. Das Protokoll enthält nie die URL, ist nicht im Backup und verschwindet mit dem Dienst. Es beginnt mit diesem Update.
- **Statuskachel mit den HealthCheck-Diensten:** Sind Dienste eingerichtet, ist die Zeile des Selbsttests unten in der Statuskachel in der Mitte geteilt, ohne dass die Kachel höher wird: links der Selbsttest, rechts die Dienste, je mit farbigem Symbol (grün alle in Ordnung, orange Fehler gemeldet, rot gescheitert); ein Tipp öffnet den Selbsttest oder die Liste der Dienste. Ohne Dienste bleibt die Kachel wie bisher.
- **Meldungen der HealthCheck-Dienste:** Ein neues Kapitel "HealthCheck-Dienste" unter Konfiguration › Benachrichtigungen, immer da: "Meldung nach … gescheiterten Aufrufen" (1 bis 10 hintereinander, Standard 2; es zählt jeder automatische Aufruf (Intervall, nach dem Speichern, Wechsel des Selbsttests), nie der Testknopf) und die Meldungen "Dienst antwortet nicht" (einmal je Ausfall, auch über einen Neustart) und "Dienst antwortet wieder" (nur, wenn "antwortet nicht" hinausging). Jede wird eingestellt wie die festen Meldungen im Reiter Aktionen: Schalter, Testmeldung, eigener Titel und Text mit {name}, {host}, {reason}, {count} und {since} (nie die URL), Empfänger (Standard: die der Wartung), Kritisch mit Lautstärke, "bleibt in Home Assistant stehen" und das Ziel eines Tipps (Standard: die Liste der Dienste).

### Geändert

- **Batterie schwach erst nach mehreren Prüfungen:** Die Meldung "Batterie schwach" geht erst hinaus, wenn die Batterie bei mehreren Prüfungen der Wartung hintereinander unter der Schwelle liegt ("Meldung nach … Prüfungen", 1 bis 10, Standard 3; die Wartung prüft alle 15 Minuten, standardmässig also frühestens nach 30 Minuten). Ein Wert über der Schwelle beginnt neu. Ein einzelner falscher Wert eines Geräts, etwa "Batterie 1 %" bei einer Batterie mit 61 %, löst keine Meldung mehr aus. Die Statusentität und die Übersicht zeigen weiterhin sofort den aktuellen Wert.
- **Meldung des Selbsttests:** Ein gescheitertes Lebenszeichen eines HealthCheck-Dienstes geht nicht mehr über die Meldung "Selbsttest" hinaus (es hat jetzt eigene Meldungen); es bleibt ein Problem des Selbsttests und zählt in der Statuskachel mit.
- **Fenster der HealthCheck-Dienste:** Die Spalte der Knöpfe ist breiter, damit alle fünf runden Knöpfe auf dem Computer ihre volle Grösse behalten.
- **Was ist im Backup?** nennt das Protokoll der HealthCheck-Dienste bei dem, was nicht enthalten ist.

### Behoben

- **Sensoransicht, Batterie und Empfang:** Die Spalte "Änderung" der Liste zeigte Dezimalzahlen auf Deutsch mit Punkt ("+0.8 %"); jetzt in der Schreibweise der Sprache ("+0,8 %").

## [1.67.0] - 2026-11-19

### Hinzugefügt

- **Selbsttest alle paar Minuten:** "Selbsttest alle" unter Konfiguration › Anlage › HealthCheck nimmt für beide Abstände (nicht scharf, scharf) Minuten oder Stunden, von 5 Minuten bis 24 Stunden, etwa alle 5 Minuten, solange eine Anlage scharf ist. Der Standard bleibt 6 Stunden und 1 Stunde; in Stunden gespeicherte Abstände werden übernommen. Alarmageddon schaut jetzt jede Minute, ob eine Prüfung fällig ist (vorher alle 5 Minuten).
- **Was sind HealthCheck-Dienste?** Das Fenster der Dienste hat unter der Liste eine Erklärung zum Aufklappen, wie beim Selbsttest: was diese Dienste tun, wie der Fehler-Zusatz wirkt und wie man einen Check einrichtet, mit Healthchecks.io, Cronitor, Better Stack und Uptime Kuma als Beispielen.

### Geändert

- **Fenstertitel mit dem Symbol ihres Kapitels:** Routinen, Eigene Töne, Codes pro Person, HealthCheck-Dienste, Selbsttest, Geprüft und Backups, dazu ihre Formulare, zeigen im Titel dasselbe getönte Symbol wie ihre Zeile unter Konfiguration › Anlage, etwas grösser.
- **Abstände des Selbsttests untereinander:** "Nicht scharf" und "Scharf" stehen auch am Computer unter dem Text, wie auf dem Handy, je mit Feld und Einheit.
- **Formulare so breit wie die anderen Fenster:** Hinzufügen oder Bearbeiten eines HealthCheck-Dienstes oder eines Codes und Erstellen oder Wiederherstellen eines Backups haben am Computer die Standardbreite der Fenster (vorher schmaler als die Liste dahinter). Rückfragen wie "Entfernen?" bleiben schmal; auf dem Handy bleibt alles ganzer Bildschirm.

### Behoben

- **Sensoransicht, "seit" in der Kachel "Verlauf":** Nach einem Neustart von Home Assistant stand dort die Zeit des Neustarts ("in Ordnung seit 13:23", "ruhig seit 13:23"), weil Home Assistant dann die Zeit der letzten Änderung neu setzt. Jetzt steht dort die letzte echte Änderung zwischen offen und zu (bei Bewegung das Ende der letzten Bewegung, bei Rauch, Wasser und Ähnlichem das Ende der letzten Auslösung), für alle Sensorarten. "Nicht verfügbar" und "unbekannt" dazwischen (Neustart, Verbindungsabbruch) zählen nicht mehr. Ist der Sensor nicht erreichbar, gilt der Beginn des Ausfalls, auch über einen Neustart hinweg. Ist keine echte Änderung bekannt (ein Rauchmelder, der nie ausgelöst hat), steht nur der Zustand da, ohne Zeit.

## [1.66.1] - 2026-11-19

### Geändert

- **Gleiche Knöpfe in jedem Fenster mit Liste:** Codes pro Person, Eigene Töne und Backups haben je Zeile runde Knöpfe wie Routinen und die HealthCheck-Dienste; auf dem Handy stehen die Knöpfe der Backups in einer eigenen Zeile unter Name und Datum. "Schliessen" im Fenster der Backups ist weiss wie in allen anderen Fenstern.
- **Codes pro Person:** Die Spalte "Code" fällt weg. Sie zeigte nur "••••••"; ein Code ist als Hash gespeichert und lässt sich nie anzeigen.
- **Sensortabelle (Konfiguration › Sensoren):** Ein runder Stift am Ende jeder Zeile öffnet die Einstellungen des Sensors (vorher ein Pfeil), am Computer entfernt der runde Papierkorb daneben den Sensor. Auf dem Handy steht nur der Stift, wie bisher ohne Papierkorb.

### Behoben

- **Sensoransicht, Zahl der Ereignisse:** Die Zahl auf dem Reiter "Ereignisse" zählt immer die Ereignisse des oben gewählten Zeitraums, gleich wie die Liste. Bei mehr als 300 Ereignissen im Zeitraum stand dort 300 (die Länge der Liste); jetzt steht die echte Zahl, und der Hinweis unter der Liste sagt "Es werden die neuesten 300 von N Ereignissen im Zeitraum gezeigt".

## [1.66.0] - 2026-11-19

### Hinzugefügt

- **Selbsttest: kürzerer Abstand bei scharfer Anlage.** Neben dem Abstand für "nicht scharf" (Standard alle 6 Stunden) hat der Selbsttest einen zweiten, der gilt, solange eine Anlage nicht deaktiviert ist (Ausgangsverzögerung, scharf, Eingangsverzögerung, Alarm): Standard jede Stunde. Beide sind von 1 bis 24 Stunden einstellbar unter Konfiguration › Anlage › HealthCheck. Das Fenster des Selbsttests nennt den Abstand, der gerade gilt. Findet der Selbsttest ein Problem, bekommen die HealthCheck-Dienste sofort den Fehler-Aufruf; sie behalten darum ein Intervall.
- **Selbsttest: Liste von allem Geprüften.** Ein runder Pfeil im Fenster des Selbsttests (in "Keine Probleme gefunden" oder unter den Problemen) öffnet eine Liste von allem, was die letzte Prüfung angeschaut hat: jede Entität mit ihrem Namen (Sensoren der Anlagen und der Überwachung, Geräte in den Aktionen, Lautsprecher, Geräte, die Routinen auslösen), jede Aktion und jeder Empfänger, gruppiert, grün, wenn in Ordnung, mit Suche. "Schliessen" schliesst nur die Liste.
- **Backup: "Was ist im Backup?"** Eine Info-Zeile über der Karte des Backups klappt eine Liste auf, was ein Backup enthält und was nicht: Codes, das Protokoll (Alarme, Ereignisse, Aufzeichnungen der Alarme), Verlauf der Sensoren, Zustände und Ergebnisse sind nicht dabei; das Backup von Home Assistant selbst sichert alles.
- **HealthCheck: ein Name für jeden Dienst.** Jeder Dienst hat jetzt einen Namen (Pflichtfeld, bis 60 Zeichen), in der Liste zuerst, die URL gekürzt darunter (ganz im Tooltip und im Formular). Dienste aus 1.65.0 heissen wie der Rechner ihrer URL, bis du den Namen änderst.

### Geändert

- **Liste der HealthCheck-Dienste:** runde Knöpfe wie bei Routinen und Tönen; auf dem Handy stehen sie in einer eigenen Zeile unter dem Eintrag. "Schliessen" steht rechts neben "Dienst hinzufügen", wie in allen Fenstern mit Liste. Die Liste ist nach Name sortiert.
- **Fenster des Selbsttests:** "Schliessen" und "Jetzt prüfen" stehen rechts nebeneinander, wie in allen Fenstern.
- **Kapitel unter Konfiguration › Anlage:** Die Symbole von Routinen, Codes pro Person, Eigene Töne, den HealthCheck-Diensten und Backup haben je eine eigene, leichte Farbe; so heben sich die Kapitel ab. Nur das Symbol ändert sich; ein leeres Kapitel bleibt grau, der Selbsttest behält seine Farbe nach dem Ergebnis.
- **Meldung eines gescheiterten Lebenszeichens:** nennt den Dienst mit Namen und Rechner (nie die URL).
- **Zeitpunkt der Lebenszeichen:** Ein Lebenszeichen geht höchstens 10 Sekunden nach Ablauf seines Intervalls hinaus. Ein Lebenszeichen, das nach einem Wechsel des Selbsttests aufgeschoben ist, entfällt, wenn das reguläre zuerst hinausgeht; so gehen nie zwei Aufrufe kurz nacheinander hinaus.

### Behoben

- **Batterieprognose in der Sensorliste.** Bei manchen Sensoren stand in der Spalte "Prognose" "–", obwohl die Sensoransicht eine Prognose zeigte (etwa "~16 Monate" bei "1 Jahr"). Zwei Ursachen: Die Prognose umfasste nur die Sensoren der Zonen und "immer aktiv", Messwerte der Überwachung und Sensoren nur in der Liste bekamen nie eine; und sie rechnete nur mit dem Verlauf des Recorders, den Home Assistant standardmässig 10 Tage aufbewahrt, so bekam eine Batterie, die seit Wochen gleich stand oder zuletzt leicht stieg, keine Prognose. Die Liste umfasst jetzt alle ihre Sensoren und rechnet wie die Sensoransicht bei "1 Jahr", aus der Langzeitstatistik seit dem letzten Batteriewechsel.

## [1.65.0] - 2026-11-18

Enthält die Änderungen aus 1.64.0.

### Hinzugefügt

- **Selbsttest.** Alarmageddon prüft sich jetzt regelmässig selbst: Gibt es alle Geräte, Lautsprecher, Aktionen (Dienste), Empfänger und eigenen Töne noch, die die Aktionen, die Regeln der Überwachung, die Routinen und die Benachrichtigungen verwenden, und sind sie erreichbar? Gibt es die Sensoren der Anlagen noch, und hat Home Assistant eine Adresse für die Lautsprecher? Im Betrieb hält er zudem Schritte fest, die scheiterten oder nicht antworteten, Meldungen, die nicht hinausgingen, Teile, die nicht starteten, ein gescheitertes automatisches Backup und Lebenszeichen an die HealthCheck-Dienste, die nicht hinausgingen. Ein Gerät, das ein Schritt schaltet (Sirene, Schalter, Lautsprecher), zählt, sobald es seit fünf Minuten nicht erreichbar ist; nicht erreichbare Sensoren melden weiterhin die Wartungsmeldungen (keine doppelte Meldung). Der Selbsttest liest nur: er schaltet nie etwas, spielt keinen Ton, sendet keine Testmeldung und hält nie einen Alarm auf.
  - **Wann:** wenige Minuten nach dem Start von Home Assistant, kurz nach jedem Speichern, alle 6 Stunden (einstellbar von 1 bis 24 Stunden unter Konfiguration › Anlage › HealthCheck) und mit "Jetzt prüfen".
  - **Wo:** Die Statuskachel der Übersicht zeigt immer eine Zeile mit der letzten Prüfung; Probleme zählen bei "N brauchen Aufmerksamkeit" mit. Ein Klick öffnet ein Fenster mit allen Problemen, je Anlage: was los ist, wo (mit "Öffnen", das dorthin springt), was es bedeutet, mögliche Ursachen und wie man es behebt. Jede Anlage bekommt eine neue Entität "Selbsttest" (Problem, Diagnose), die Statusentität und die Infokarte zählen die Probleme mit, und Home Assistant zeigt sie unter Reparaturen (eine Meldung je Anlage und eine für alle).
  - **Meldung:** neue Wartungsmeldung "Selbsttest", einzeln ein- und auszuschalten und einzustellen wie die anderen (Empfänger, kritisch, in Home Assistant); jedes Problem wird einmal gemeldet, erneut erst, wenn es nach dem Beheben wiederkommt.
  - **Verschwinden:** Ein Problem der Einrichtung verschwindet von selbst, sobald es behoben ist. Ein Problem im Betrieb verschwindet, sobald derselbe Aufruf wieder klappt (im Alarm oder im Test), oder mit "Erledigt" im Fenster.
- **HealthCheck: Lebenszeichen an externe Dienste.** Neues Kapitel unter Konfiguration › Anlage, für alle Anlagen: der Selbsttest (letzte Prüfung, "Jetzt prüfen", "Probleme anzeigen", Abstand) und bis zu fünf Dienste wie Healthchecks.io, Cronitor, Better Stack oder Uptime Kuma, die Alarmageddon regelmässig aufruft. Fällt Home Assistant aus oder verliert es das Internet, bleiben die Lebenszeichen aus, und der Dienst meldet sich, unabhängig von Home Assistant.
  - **Generisch:** Jeder Eintrag hat eine Ping-URL (http oder https), einen Fehler-Zusatz (freiwillig) und ein Intervall von 1 Minute bis 24 Stunden (Zahl und Einheit oder eine Schnellwahl). Solange der Selbsttest Probleme hat, ruft Alarmageddon stattdessen die URL mit dem Fehler-Zusatz auf ("/…" verlängert den Pfad, "?…" oder "&…" setzt Parameter); ohne Zusatz geht nur das Lebenszeichen hinaus. Ein Wechsel des Selbsttests geht sofort hinaus, höchstens einmal je Minute und Dienst.
  - **Vorschläge, nie eine Wahl für dich:** Bei bekannten Diensten (Healthchecks.io, Better Stack, Cronitor, Uptime Kuma) erkennt das Formular die URL und schlägt den Fehler-Zusatz vor. Er wird nur eingetragen, solange du das Feld nicht berührt hast; sonst steht der Vorschlag mit "Übernehmen" daneben. Eine Vorschau zeigt den genauen Aufruf bei Fehler.
  - **Liste im Fenster** wie Töne, Routinen und Codes: Tabelle mit Suche und Sortierung (URL, Zuletzt, Intervall, Status), je Zeile "Fehler senden" und "Lebenszeichen senden" als Test, Bearbeiten und Entfernen. Die Zeile im Kapitel zeigt, wie viele Dienste eingerichtet sind und ob ein Lebenszeichen gescheitert ist.
  - **Sicherheit:** Die Ping-URL steht ganz im Panel und im Backup (sie ist deine Einstellung); Log, Meldungen und Probleme des Selbsttests nennen nur den Rechnernamen. Ein Lebenszeichen wartet höchstens 10 Sekunden und hält nie etwas auf. Ein Lebenszeichen, das nicht hinausgeht, wird ein Problem des Selbsttests ("Öffnen" führt zur Liste); für das nächste Lebenszeichen zählt es nicht als Fehler.
- **Sensoransicht: Reiter "Ereignisse" und "Regeln" für jeden Sensor der Überwachung.** Messwerte und Ja/Nein-Sensoren, die in einer Regel der Überwachung vorkommen, zeigen unter der Grafik zwei Reiter. "Regeln" listet die Regeln der Überwachung mit diesem Sensor (alle Anlagen) mit der Bedingung in Worten und dem Zustand "Aktiv", "Aus" oder "Ausserhalb". Beide Listen lassen sich durchsuchen und nach jeder Spalte sortieren. Der Pfeil einer Regel öffnet sie unter Konfiguration › Aktionen › Überwachung, aufgeklappt und kurz markiert; offene Änderungen an einer anderen Anlage fragen vorher nach.

### Geändert

- **Jede Grenze ist in der Grafik zu sehen.** Bisher fiel eine Grenze weit weg von den Werten ohne Hinweis weg (ein Kühlschrank mit 5 °C zeigte für eine Grenze von 14 °C keine Linie); jetzt reicht die Grafik immer bis zu ihr.

### Behoben

- **Hinweis des Kapitels "Wartungsmeldungen".** Er nannte noch Updates, die Alarmageddon seit 0.27.0 nicht mehr prüft; jetzt nennt er den Selbsttest.

## [1.64.0] - 2026-11-18

Nicht veröffentlicht; enthalten in 1.65.0.

### Hinzugefügt

- **Codes pro Person: "Code hinzufügen" direkt auf der Seite.** Wie bei den Routinen und den eigenen Tönen steht links "Code hinzufügen" und rechts "Codes anzeigen". Es öffnet dasselbe Fenster wie "Code hinzufügen" in der Liste; bei 20 Codes ist der Knopf gesperrt.
- **Anlage hinzufügen: Entitäts-ID kopieren.** Ein Knopf direkt neben der Alarm-Entität (zum Beispiel `alarm_control_panel.garage`) kopiert sie in die Zwischenablage, mit einem Häkchen als Rückmeldung. Es ist derselbe Knopf wie in der Sensoransicht, wo sich Werte schon kopieren liessen.

### Geändert

- **Jeder Knopf "… anzeigen" hat ein eigenes Symbol.** Routinen behalten die Liste, eigene Töne den Lautsprecher, Codes bekommen einen Schlüssel und Backups eine Archivkiste; bisher hatten Routinen, Codes und Backups dasselbe Listensymbol. Das Plus von "… hinzufügen" bleibt überall gleich.
- **Die Zeilen "Routinen", "Eigene Töne" und "Codes pro Person" sind gleich aufgebaut.** Auf dem Handy sind die beiden Knöpfe einer Zeile gleich breit, wenn sie nebeneinander Platz haben.
- **Kapitel "Backup" wie die anderen.** Oben steht "Letztes Backup" mit "Backup erstellen" und "Backups anzeigen" nebeneinander in einer Zeile, darunter das automatische Backup; der Hinweis steht über der Karte. Bisher standen die beiden Knöpfe in zwei Zeilen.
- **Deutsch heisst es durchgängig "Backup".** Das Panel mischte bisher "Sicherung" und "Backup" (zum Beispiel "Sicherung (alle Anlagen)" neben "Backup erstellen"); jetzt sagt es überall "Backup", auch in den Fenstern, Hinweisen und Fehlermeldungen und beim Löschen einer Anlage. Englisch ist unverändert.
- **Die Reiter der Modi sehen überall gleich aus.** In den Reitern Sensoren, Benachrichtigungen und Anlage, und in den Aktionen ohne Überwachung, sehen die Reiter der Modi jetzt aus wie in den Aktionen mit Überwachung: Symbole im Dunkelrot der Zone "Alarm" ("Überwachung" orange), der gewählte Reiter mit rotem Rand, der Text neutral statt blau.

### Behoben

- **Sensoransicht: der Stand eines Ereignisses der Überwachung im Format der Sprache.** Auf Deutsch stand "9.2 °C" statt "9,2 °C".

## [1.63.0] - 2026-11-17

### Hinzugefügt

- **Play-Knopf auf jeder festen Meldung.** Die Karten "Scharf geschaltet", "Stiller Alarm", "Eingangsverzögerung", "Deaktiviert" und die Abschlussmeldung haben vor dem Stift einen Play-Knopf: Er sendet eine Testmeldung mit den Werten der Karte, auch ungespeichert. Ist die Meldung ausgeschaltet, ist er gesperrt.
- **Die Abschlussmeldung lässt sich ausschalten.** Ihr Schalter steht jetzt aussen auf der Karte wie bei den anderen festen Meldungen; im Fenster heisst er "Meldung senden". Aus: Wenn der Alarm endet, geht keine Meldung hinaus, die Alarmmeldung bleibt dann auf dem Handy stehen. Bisher ging "Alarm beendet" immer hinaus.
- **Codes pro Person: Code bearbeiten.** Der Stift öffnet dasselbe Fenster wie "Code hinzufügen", Name und Benutzer stehen drin. Leer gelassen behalten die Codefelder den bisherigen Code; ein neuer Code ersetzt ihn. Es gelten dieselben Regeln wie beim Hinzufügen (kein Code, Name oder Benutzer einer anderen Person).
- **Codes pro Person: ein Auge in den Codefeldern** blendet den gerade getippten Code ein und wieder aus. Gespeicherte Codes lassen sich nicht anzeigen: gespeichert ist nur ein Hash.
- **Codes pro Person: Warnung bei leicht zu erratenden Codes.** Rot und fett mit Achtung-Zeichen unter den Codefeldern: Zahlenfolgen (1234, 2468), nur eine Ziffer (0000), wiederholte Muster (1212, 1122), drei gleiche Ziffern hintereinander, Spiegelzahlen (1221), Linien auf dem Tastenfeld (2580), Jahreszahlen (1987) und Daten (24121990); während des Tippens weniger als 4 Ziffern "Zu kurz". Speichern bleibt möglich; Codes mit weniger als 4 oder mehr als 8 Ziffern werden wie bisher abgelehnt.

### Geändert

- **Jeder Play-Knopf verhält sich gleich.** Beim Drücken wird er rot und zum Stopp-Knopf, überall im Panel: Schritt testen, "Testen" unten, feste Meldungen, Test im Fenster einer Meldung, Probehören eines Tons, eigene Töne, Schritt der Überwachung, Testmeldung im Reiter Benachrichtigungen. Bisher wurde das Probehören blau, der Test der Überwachung blieb ein Play-Knopf, und die Testmeldungen zeigten gar nichts. Eine Testmeldung ist nach dem Senden schon unterwegs: Ihr Knopf bleibt rot, bis der Server geantwortet hat, mindestens 1,5 Sekunden; Stopp beendet dort nur die Anzeige.
- **Die Abschlussmeldung ist aufgebaut wie die anderen festen Meldungen.** "Meldung: Abschlussmeldung", darunter die Empfänger, kritisch und "eigener Text", dasselbe Glockensymbol. Im Fenster gibt es keinen zweiten Schalter "eigene Meldung" mehr: Titel und Text stehen gleich da, leer gilt der Standardtext. Bestehende Einstellungen bleiben, wie sie sind.
- **"Meldungen" heisst "Störungsmeldungen".** Das Kapitel im Reiter Benachrichtigungen enthält seit 1.62.0 nur noch "Scharfschalten nicht möglich" und "Sensor im scharfen Zustand nicht erreichbar"; darunter folgt "Wartungsmeldungen".
- **Eigene Töne: ein eigener Knopf "Hochladen" für die Datei.** Statt des Felds des Browsers ("Choose File", auf dem iPhone mit einem leeren Viereck vor dem Namen) steht ein Knopf im Stil des Panels mit Upload-Symbol, daneben der Name der Datei. Der Knopf unten heisst "Speichern".
- **Fenster "Routinen", "Eigene Töne", "Sicherungen" und "Codes pro Person": Titel und Suchfeld bleiben beim Scrollen oben stehen.** Die Liste läuft darunter durch, der Abstand vom Suchfeld zur Liste bleibt immer gleich. Bisher scrollte das Suchfeld mit und wurde auf dem Handy am oberen Rand halb abgeschnitten.
- **Codes pro Person im Fenster.** Die Seite behält die Zusammenfassung mit "Codes anzeigen", den Hauptcode und "Quittieren verlangt den Code". Das Fenster (auf dem Handy als Vollbild) zeigt eine Tabelle mit Name, Benutzer und Code, sortierbar nach Name und Benutzer, mit einem Suchfeld, das oben stehen bleibt; der Code steht nur als "••••••" da. "Code hinzufügen" steht in der Fusszeile, Stift und Papierkorb in jeder Zeile. Unter 360 Pixel Breite fällt die Spalte Code weg.
- **Reiter "Überwachung": der Schalter "Einstellungen pro Modus" steht auch hier.** Bisher hielt ein leerer Platz seine Stelle frei. Die Reiterzeile steht in allen Reitern an derselben Stelle; wer im Reiter "Überwachung" umschaltet, bleibt dort.
- **Aktions-Gruppe: "Wiederholen bis deaktiviert" fällt mehr auf.** Wie die Gruppe wiederholt, steht in der Kopfzeile etwas grösser und fett.
- **Anlage in Home Assistant hinzufügen: ein vergebener Name wird wie im Panel abgelehnt.** Gross- und Kleinschreibung und doppelte Leerzeichen machen keinen anderen Namen mehr ("haus" neben "Haus" war möglich); der Dialog zeigt den Fehler beim Namen, statt abzubrechen.
- **Der Hauptcode kann nicht mehr derselbe sein wie der Code einer Person.** In den Optionen der Integration wird ein neuer Hauptcode, der einer Person gehört, abgelehnt; "geändert von" bliebe sonst leer. Beim Hinzufügen eines persönlichen Codes wurde der Hauptcode schon abgelehnt.
- **Speichern der Zonen behält die Zone eines Modus, der in der Anfrage fehlt.** Das Panel sendet immer alle Modi; betroffen waren nur andere Aufrufer.
- **Dashboard-Karte: weniger Arbeit bei jeder Zustandsänderung im Haus.** Die Karte sucht die Entitäten ihrer Anlage nur, wenn sich die Registrierung der Entitäten ändert.
- **Ein Knopf, der etwas sendet, nimmt bis zur Antwort keinen zweiten Druck an.** "Speichern" beim Hinzufügen und Bearbeiten eines Codes, "Sichern" einer Sicherung, "Wiederherstellen" und das Umbenennen eines eigenen Tons. Ein Doppelklick schickte bisher alles zweimal (zwei gleiche Sicherungen, ein zweiter Import).
- **Weniger Abfragen nach einem Verbindungsabbruch.** Das Panel versucht es alle 5 Sekunden wieder, mit einer Abfrage. Bisher plante jede gescheiterte Abfrage eine eigene Wiederholung: nach einer Stunde ohne Verbindung liefen rund 120 nebeneinander, und alle kamen bei der Rückkehr der Verbindung zugleich bei Home Assistant an.
- **Fehlertexte der Zahlenfelder nennen die richtige Einheit.** Erinnerung einer Regel der Überwachung in Stunden, der Schritt "Warten" der Überwachung in Minuten oder Sekunden (bis 60 Minuten oder 3600 Sekunden), die Anzahl automatischer Sicherungen als Zahl. Bisher hiess es überall "Sekunden", beim Schritt "Warten" "von 0 bis 60".
- **Die Geräteauswahl von Routinen und Überwachung lädt mit den drei Punkten** wie überall im Panel, statt mit dem Text "Geräte werden geladen ...".
- **Screenreader nennen die Zahlenfelder im Reiter Anlage beim Titel** ("Ausgangsverzögerung") statt beim internen Schlüssel ("exit_delay").

### Behoben

- **Handy: Zeilen "Routinen" und "Eigene Töne" im Reiter Anlage.** Die Knöpfe drückten die Zusammenfassung auf die Breite null, der Text lief Wort für Wort unter die Knöpfe ("3 Ro…", auch mit "Änderungen noch nicht gespeichert"). Auf dem Handy stehen die Knöpfe jetzt unter dem Text.
- **Handy: Play und Stift der festen Meldungen** stehen unter dem Text wie bei den Schritten; daneben war für "Meldung: Abschlussmeldung" zu wenig Platz.
- **Reiter Benachrichtigungen: der Hinweis auf den neuen Ort der Meldungen klebte** an der Karte darüber und am nächsten Kapitel. Er hat jetzt Abstand.
- **Eine beschädigte Routine hält die Anlage nicht mehr vom Laden ab.** Bisher wurden nur einige Fehler abgefangen; ein Auslöser, der sich nicht lesen liess, liess die ganze Anlage ungeladen. Die übrigen Routinen laufen.
- **Ein beschädigter Verlauf des Empfangs oder der Sensorstatistik hält die Aufzeichnung nicht mehr an.** Bisher wurde bis zum Neustart von Home Assistant nichts aufgezeichnet, und die Sensoransicht zeigte bei jedem Sensor einen Fehler.
- **Wiederherstellen einer Sicherung in eine neue Anlage, deren Einrichtung scheiterte,** bricht nicht mehr mitten drin mit einem Fehler ab.
- **Gleichzeitig erstellte oder gelöschte Sicherungen verlieren keine Änderung mehr** (automatische Sicherung und Panel).
- **Zwei gleichzeitig hochgeladene Töne** können nicht mehr denselben Namen bekommen oder die Grenze überschreiten.
- **Doppelklick auf "Speichern" beim Hinzufügen eines Codes legte den Code zweimal an** (dieselbe Person mit demselben Code zweimal). Hinzufügen, Bearbeiten und Entfernen von Codes laufen je Anlage jetzt nacheinander; gleichzeitiges Bearbeiten und Entfernen holt einen entfernten Code nicht mehr zurück.
- **Sensoransicht, Reiter "Gerät": "Immer aktiv" nur dort, wo es gilt.** Es stand bei jeder Anlage, deren Sensorart "Immer aktiv" voreingestellt hat, auch wenn der Sensor gar nicht zu dieser Anlage gehörte oder "Immer aktiv" dort ausgeschaltet war. Die Ansicht rechnet jetzt wie die Liste der Übersicht.
- **Tastatur nach dem Ziehen über die Kästchen im Reiter Sensoren:** die erste Leertaste oder Eingabetaste auf einem Kästchen bewirkte nichts.

## [1.62.0] - 2026-11-17

### Hinzugefügt

- **Feste Meldungen im Reiter Aktionen.** "Scharf geschaltet", "Deaktiviert", "Eingangsverzögerung" und "Stiller Alarm" stehen jetzt als festes Element an ihrem Punkt im Ablauf, wie die Abschlussmeldung unter "Alarm endet": immer da, mit einem Schalter zum Ein- und Ausschalten und einem Stift für die Einstellungen. Sie gelten je Alarmanlage und, mit "Einstellungen pro Modus", je Modus; im Reiter "Immer aktiv" gibt es nur "Stiller Alarm". Als Empfänger sind die Standard-Empfänger aus den Benachrichtigungen vorgewählt, eigene Empfänger lassen sich je Meldung wählen.
- **Eigener Titel und Text für diese Meldungen.** Im Fenster der Meldung: Titel und Text mit Platzhaltern, darunter neu {person} (wer scharf geschaltet oder deaktiviert hat) und {delay} (die Zeit der Eingangsverzögerung), mit Vorschau. Leer gilt der bisherige Standardtext. Dazu wie bisher kritisch mit Lautstärke und "in Home Assistant stehen lassen", neu das Klickziel und eine Testmeldung mit den Werten aus dem Fenster.
- **Neues Kapitel "Bei einem stillen Alarm" mit eigenen Aktionen.** Vor dem Kapitel "Bei einem Alarm". Spricht ein Sensor mit der Option "Stiller Alarm" an, geht die Meldung hinaus, und die Aktionen darunter laufen: Aktivierungston, Gerät schalten, Warten, Szene, eigene Aktion, auch in einer Gruppe. Es gibt dabei nie einen Alarm, darum auch keine Sirene und keine Alarmmeldung. Sie laufen je Sensor höchstens einmal je Minute, für den Modus, in dem die Anlage scharf ist; für immer aktive Sensoren gilt die Liste im Reiter "Immer aktiv". Ein Alarm, ein Test und eine laufende Ein- oder Ausgangsverzögerung haben Vorrang; ein Alarm oder Deaktivieren beendet sie sofort. Geräte werden nicht zurückgestellt.
- **Vorschau einer Routine.** Im Fenster "Routinen" hat jede Zeile ein Auge. Es zeigt die Routine so, wie sie der Editor ganz unten zeigt (Auslöser, Prüfung des Zustands, Aktion), nur zum Lesen, im selben Fenster und auf dem Handy als Vollbild. "Schliessen" führt zurück zur Liste (die Suche bleibt), "Bearbeiten" öffnet den Editor.
- **Eine Gruppe zeigt, dass sie sich wiederholt.** Links neben den Aktionen einer Gruppe führt ein dünner gestrichelter Bogen vom letzten Schritt zurück zum ersten.

### Geändert

- **Die vier Meldungen stehen nicht mehr im Reiter Benachrichtigungen.** Ein Hinweis dort nennt den neuen Ort. Deine bisherigen Einstellungen gelten weiter: Solange eine Alarmanlage für einen Modus nichts Eigenes gespeichert hat, sendet sie diese Meldungen genau wie vor dem Update (ein/aus, kritisch, Lautstärke, eigene Empfänger, auch die Werte je Modus). Der Reiter Aktionen zeigt diesen Stand. Erst was du dort speicherst, gilt für diese Anlage und diesen Modus.
- **"Empfänger" heisst "Standard-Empfänger".** Das Kapitel im Reiter Benachrichtigungen; die Meldungen im Reiter Aktionen nennen sie ebenso.
- **"Aktionen übernehmen von …" nimmt die festen Meldungen und die Aktionen bei einem stillen Alarm mit.** Von einem Modus nach "Immer aktiv" und umgekehrt nur die Meldung "Stiller Alarm".
- **Die Sicherung enthält die festen Meldungen und die Aktionen bei einem stillen Alarm.** Eine ältere Sicherung lässt sich wie bisher einspielen; ihre Anlagen melden dann nach den gemeinsamen Einstellungen.

### Behoben

- **Fenster einer Meldung auf dem Handy: das Auswahlfeld "Klickziel" ragte über den Rand.** Auf Deutsch war es breiter als seine Karte (im Fenster der Abschlussmeldung und der Alarmmeldung). Es bleibt jetzt in der Karte.

## [1.61.0] - 2026-11-17

### Geändert

- **Zeiten sehen überall gleich aus.** Ab 60 Sekunden steht eine Zeit in Minuten und Sekunden, ab einer Stunde mit Stunden; Teile, die null sind, entfallen ("45 s", "1 min 30 s", "2 min", "1 h 5 min"). Vorher konnte dieselbe Zeit auf einer Karte "120 s" und auf der nächsten "2 min" heissen, und eine Stunde Gruppenzeit hiess "60 min". Es gilt für die Karten der Aktionen (Warten, Tonlänge, "Rückgängig nach", Gruppe), die Schnellwahl im Editor, die Verzögerungen, die Kurzfassung der Überwachungsregeln (Haltezeit, Erinnerung, früher "30 Min." und "2 Std."), die Routinen, die Länge eines hochgeladenen Tons, die Zeitachse eines Alarms und die Push-Meldung "Alarm in 2 min" während der Eingangsverzögerung. Eingabefelder zählen weiter in Sekunden.

## [1.60.0] - 2026-11-17

### Hinzugefügt

- **"Nach einer Zeit rückgängig machen" auch in einer Aktions-Gruppe.** Die Option von "Gerät schalten" (zum Beispiel eine Steckdose mit Sirene: ein, nach 2 Minuten aus) gab es in einer Gruppe nicht. Jetzt gibt es sie dort wie überall. In einer Gruppe gilt je Gerät nur ein vorgemerktes Zurückschalten, und jede Runde beginnt die Zeit neu: Ist die Runde länger als die Zeit, schaltet das Gerät in jeder Runde nach der Zeit zurück. Ist sie kürzer, schaltet es erst zurück, wenn keine Runde es mehr schaltet, also nach der letzten Runde. Deaktivieren, Quittieren und "Alarmton stumm" schalten wie bisher sofort zurück. Das Fenster des Schritts sagt das in der Gruppe dazu.
- **Suchfeld in den Fenstern "Routinen", "Eigene Töne" und "Sicherungen".** Über jeder Liste steht ein Suchfeld. Es findet alles, was die Zeile zeigt (Name, Auslöser und Wirkung in Worten, Marken wie "Umgeht den Code", Länge und Grösse eines Tons, Datum und Anlagen einer Sicherung), bei Routinen auch die Entitäts-IDs der Geräte, zum Beispiel "lock.haustuer". Mehrere Wörter müssen alle vorkommen, Gross- und Kleinschreibung zählen nicht. Die Knöpfe einer gefundenen Zeile wirken wie gewohnt.
- **Filter "Nur automatische" bei den Sicherungen.** Neben dem Suchfeld; zeigt nur die automatischen Sicherungen und lässt sich mit der Suche verbinden.

### Geändert

- **Die Übersicht hält Home Assistant nicht mehr an.** Auf neueren Versionen von Home Assistant (gemessen an 2026.10.4 und 2026.11.1) stand bei jedem Abruf der Übersicht ganz Home Assistant still: an einer echten Anlage mit 151 Sensoren rund 1,4 Sekunden, beim Öffnen des Panels und danach alle 30 Sekunden. Ursache: Alarmageddon las je Sensor zweimal ein Feld der Geräte-Registry, das Home Assistant dort nur noch als veraltete Brücke führt, und jeder Zugriff darauf kostet mehrere Millisekunden. Mit eingeschalteter Überwachung zählte jede Temperatur und Luftfeuchtigkeit des Hauses mit, darum wurde es mit den Messwerten spürbar. Jetzt wird das neue Feld gelesen, und Empfang und Hardware je Gerät nur einmal. Im Test mit 151 Sensoren sinkt der Abruf von rund 250 auf rund 6 Millisekunden. Dasselbe traf einmal je Minute die Aufzeichnung des Empfangs.
- **Die Antwort für die Übersicht ist kleiner.** Sie nennt nur noch die Sensoren der Anlagen. Die Liste aller passenden Sensoren des Hauses holt das Panel erst, wenn du "Sensoren hinzufügen" öffnest (dort kurz mit der Ladeanzeige). In einem Haus mit 400 Geräten sind das rund 14 kB statt 475 kB, bei jedem Öffnen der Übersicht und danach alle 30 Sekunden.
- **Wechselnde Messwerte bauen die Liste nicht mehr laufend neu.** Seit 1.58.0 übernimmt das Panel neue Zustände viermal je Sekunde; jede Änderung irgendeines passenden Sensors des Hauses baute dabei die ganze Sensorliste neu auf. Jetzt zählen nur Sensoren, die zu sehen sind. Zustände (Tür offen, Bewegung, Alarm) erscheinen weiterhin sofort; Messwerte, Batterie und Empfang werden gesammelt und höchstens alle 2 Sekunden neu gezeichnet. In der Messung mit 20 Messwerten und 10 Änderungen je Sekunde wird die Liste in 10 Sekunden 4-mal statt 40-mal neu aufgebaut.
- **Getestet gegen eine aktuelle Version von Home Assistant.** Die Tests liefen bisher nur gegen 2026.2.3; die Mängel dieser Version waren dort nicht zu sehen. Jetzt laufen sie zusätzlich gegen 2026.10.4, und ein Test scheitert, sobald Home Assistant eine veraltete Nutzung durch Alarmageddon meldet.

### Behoben

- **Die Einstellung "Nach einer Zeit rückgängig machen" ging verloren, wenn ein Schritt in eine Gruppe gezogen wurde.** Sie fiel ohne Hinweis weg: Das Gerät wäre eingeschaltet geblieben, bis jemand deaktiviert. Sie bleibt jetzt erhalten.
- **Sensoransicht eines Messwerts: "Batterie" und "Empfang" zeigten nur "Der Verlauf konnte nicht geladen werden".** Der Server lehnte beide Reiter für jeden Messwert-Sensor ab (zum Beispiel einen Temperatursensor). Sie zeigen jetzt den Verlauf wie bei Tür- und Fenstersensoren.
- **Eine Sicherung mit einem unbekannten Eintrag wird auf neueren Versionen von Home Assistant wieder als Ganzes abgelehnt.** Dort wurde ein unbekannter Eintrag in den Einstellungen je Modus oder in den Aktionen stillschweigend weggelassen und der Rest eingespielt. Gespeichert wurde davon nichts; die Regel "eine Sicherung mit einem ungültigen Wert wird abgelehnt" gilt jetzt wieder mit jeder Version.
- **Keine veralteten Schnittstellen von Home Assistant mehr.** Das Umbenennen einer Anlage und die Vorschau der Entitäts-ID nutzten Funktionen, die Home Assistant 2027 entfernt (bisher eine Warnung im Log).

## [1.59.0] - 2026-11-17

Enthält die Änderungen aus 1.58.0.

### Hinzugefügt

- **Aktions-Gruppe.** Ein neues Element unter Konfiguration › Aktionen: Eine Gruppe wiederholt ihre Aktionen in der Reihenfolge, zum Beispiel "Licht ein, 2 Sekunden warten, Licht aus, 2 Sekunden warten" als Blinklicht oder eine Sirene im Takt. Du wählst, wie lange: eine **Anzahl** Durchläufe (1 bis 100), eine **Dauer** (1 bis 3600 Sekunden) oder **bis deaktiviert** (nur im Ablauf des Alarms; endet mit Deaktivieren, Quittieren oder "Alarmton stumm"). Die Gruppe ist ein Rahmen mit Kopfzeile in der Farbe ihres Bereichs (beim Alarm rot, beim Scharfschalten hellrot, bei den Verzögerungen orange, nach dem Quittieren und beim Deaktivieren grün); darin liegen die Aktionen als dieselben Karten wie überall. Aktionen kommen über das Plus in die Gruppe oder durch Ziehen, und ebenso wieder heraus; mit der Tastatur geht eine Aktion mit den Pfeiltasten in eine Gruppe hinein, hindurch und hinaus. Die Gruppe gibt es in allen Listen der Aktionen (nicht in den Regeln der Überwachung), jeweils mit den Aktionen, die dort möglich sind; eine Gruppe hat höchstens 10 Aktionen, die zur Grenze von 40 je Liste zählen.
- **"Warten, bis die Aktion beendet ist" auch für die Gruppe.** Wie bei den anderen Aktionen: aus (Standard) läuft die Gruppe nebenher und die folgenden Aktionen starten sofort, ein wartet der Ablauf auf ihr Ende. Auf eine Gruppe "bis deaktiviert" lässt sich nicht warten.
- **Rückfrage, wenn eine Gruppe in einen anderen Bereich wandert.** Ziehst du eine Gruppe zum Beispiel vom Alarm zum Scharfschalten, nennt ein Fenster die Aktionen, die es dort nicht gibt (etwa Push-Meldung oder Alarmton), und entfernt sie erst nach deiner Bestätigung; "bis deaktiviert" wird dort zu einer Anzahl Durchläufe. "Abbrechen" lässt die Gruppe, wo und wie sie ist.
- **Sicher wie die anderen Alarmaktionen.** Jede Aktion in der Gruppe steht unter denselben Grenzen (ein Gerät, das nicht antwortet, wird nach 10 Sekunden übergangen, ein Fehler bricht nie die übrigen ab). Jede Runde dauert mindestens 1 Sekunde, damit eine Gruppe ohne "Warten" keine Flut von Schaltbefehlen und Meldungen auslöst. Bei "Dauer" beginnt eine Runde nur, wenn sie noch ganz in die Zeit passt: Die Gruppe läuft nie länger als eingestellt und endet nie mitten in einer Runde (das Licht bleibt nicht an). Nach einem Neustart von Home Assistant mitten im Alarm läuft eine Gruppe "bis deaktiviert" wieder an; eine abgewartete Gruppe macht mit den restlichen Runden oder der restlichen Zeit weiter. Ein Gerät mit "Rückgängig" kehrt beim Deaktivieren in seinen vorherigen Zustand zurück, auch wenn mitten in einer Runde deaktiviert wird.

### Geändert

- **Die Aufzeichnung eines Alarms hat eine harte Grenze.** Aktionen und Meldungen kamen bisher immer auf die Zeitachse. Ab 600 Einträgen kommen nur noch Zustandswechsel und das Ende dazu: Eine Gruppe, die bis zum Deaktivieren jede Runde eine Meldung sendet, lässt die Aufzeichnung so nicht ohne Ende wachsen. Die Aktionen einer Gruppe stehen nur für die erste Runde auf der Zeitachse.

## [1.58.0] - 2026-11-17

Nicht veröffentlicht; enthalten in 1.59.0.

Ergebnis eines vollständigen Code-Reviews (Logik, Stabilität, Geschwindigkeit) und Wünsche zur Oberfläche.

### Hinzugefügt

- **"Ton hochladen" direkt auf der Seite Anlage.** Das Kapitel "Eigene Töne" hat neben "Töne anzeigen" den Knopf "Ton hochladen" (ein normaler Knopf, nicht blau); er öffnet das Fenster gleich mit dem Formular. Lädst du einen Ton im Editor eines Schritts hoch, steht unter der Auswahl ein dezenter oranger Hinweis: "Hochgeladen und für diesen Schritt gewählt. Der Schritt ist noch nicht gespeichert." Der Ton selbst ist sofort abgelegt; offen ist nur noch der Schritt.
- **"Routine hinzufügen" direkt auf der Seite Anlage.** Das Kapitel "Routinen" hat neben "Routinen anzeigen" den Knopf "Routine hinzufügen" (nicht blau); er öffnet gleich den Editor. Eine neue oder geänderte Routine trägt in der Liste die orange Marke "Noch nicht gespeichert", die Zusammenfassung der Seite "Änderungen noch nicht gespeichert", bis du die Seite speicherst.
- **Eigene Ablage für den Zustand der Anlage.** Jeder Wechsel (scharf, Verzögerung, Alarm, deaktiviert) wird sofort geschrieben. Home Assistant selbst legt Zustände nur alle 15 Minuten und beim sauberen Beenden ab: Nach einem Absturz oder Stromausfall kam die Anlage sonst mit einem bis zu 15 Minuten alten Stand zurück (zum Beispiel deaktiviert, obwohl sie scharf war). Beim Start gilt der neuere der beiden Stände; die Ablage wird mit der Anlage gelöscht.

### Geändert

- **Die Übersicht lädt schneller.** Die 15 Dateien des Panels wurden nacheinander geholt, jede erst nach der vorherigen; jetzt lädt der Browser alle zugleich (in der Messung bei 120 ms Verzögerung je Anfrage 1,0 s statt 2,7 s bis zur fertigen Übersicht, im lokalen Netz 0,27 s statt 0,4 s). Die Antwort mit den Daten enthält die Messwert-Sensoren des Hauses nur noch, wenn eine Anlage die Überwachung eingeschaltet hat, und die erste Antwort nach einem Neustart wartet höchstens 1,5 Sekunden auf den Verlauf für "Letzte Änderung" (der Rest wird nachgereicht).
- **Zustände erscheinen im Panel sofort.** Das Panel übernahm den Stand von Home Assistant nur alle 5 Sekunden: Ein Alarm oder ein offener Sensor stand bis zu 5 Sekunden zu spät da, und nach dem Scharfschalten drehte die Ladeanzeige bis zu 4 Sekunden. Jetzt prüft es alle 250 ms, ob es einen neuen Stand gibt.
- **Neues Symbol für "Sicherungen anzeigen":** eine Liste, wie bei "Routinen anzeigen". Das bisherige Symbol (Pfeil mit Auge) las sich als "Sicherung anlegen" oder "wiederherstellen".
- **Die Reiterzeile unter Konfiguration › Aktionen bleibt beim Wechsel auf "Überwachung" auf gleicher Höhe.** Der Platz des Schalters "Einstellungen pro Modus" bleibt dort frei, statt dass die Zeile nach oben springt.
- **Neustart mitten im Alarm ohne gespeicherten Ablauf:** Die Alarmaktionen beginnen von vorn, statt auszubleiben (im Zweifel alarmieren). Ein Alarm, den "Alarmton stumm" still gestellt hat, bleibt nach einem Neustart still. Ein Test oder Aktionen nach dem Quittieren werden nach einem Neustart nicht mehr als Alarmablauf fortgesetzt.
- **Weniger Arbeit je Sensorereignis.** Die Prüfung "Immer aktiv" und die Status-Entität haben bei jedem Ereignis eines Sensors alle Sensoren und die Registry durchsucht; ein Alarmton wurde für jeden Lautsprecher einzeln aufgebaut. Beides geschieht jetzt einmal.

### Behoben

- **Alarm ohne Sirene nach einem Neustart.** Lief die Eingangsverzögerung während eines Neustarts von Home Assistant ab, wechselte die Anlage zwar auf "Alarm", aber Alarmaktionen, Push-Meldung, Protokoll und Aufzeichnung blieben aus: Sie hörten zu diesem Zeitpunkt noch nicht zu. Der Alarm beginnt jetzt, sobald alle Teile bereit sind.
- **Beschädigte abgelegte Daten machten die Anlage "nicht verfügbar".** Ein unlesbarer Zeitpunkt oder ein falscher Typ im abgelegten Stand brach das Laden ab. Jeder Wert wird jetzt einzeln geprüft; was unlesbar ist, wird übergangen, der Zustand bleibt erhalten.
- **Der Modus, in dem die Anlage scharf ist, liess sich abschalten.** Im Dialog "Konfigurieren" der Integration und beim Wiederherstellen einer Sicherung: Die Anlage war danach ohne Meldung deaktiviert. Beides wird jetzt abgelehnt, mit dem Hinweis, zuerst zu deaktivieren.
- **Sensoransicht über 7 und 30 Tage blieb nach der Zeitumstellung im Herbst hängen.** Am Tag mit 25 Stunden lief die Berechnung der Tageszeilen endlos ("Invalid string length"), solange dieser Tag im Zeitraum lag, also bis zu 30 Tage lang.
- **Anlage anlegen oder löschen blieb im Panel stehen,** wenn in Home Assistant gerade eine lange Aufgabe lief (zum Beispiel eine Automation mit Wartezeit): Der Befehl wartete auf alle Aufgaben von Home Assistant statt nur auf die eigene.
- **Die Meldung "Eingangsverzögerung" nannte die Zeit des Modus,** auch wenn der auslösende Sensor eine eigene Verzögerung hat. Sie nennt jetzt die Zeit, die wirklich läuft.
- **Überwachung: der Schritt "Warten" beendete seine Wartezeit aus einem fremden Thread.** Das ist in Home Assistant nicht zulässig und konnte die folgenden Schritte verzögern oder verlieren.
- **Aufzeichnung eines Alarms: das Schreiben wurde bei vielen Ereignissen immer weiter verschoben.** Es wird jetzt spätestens 2 Sekunden nach dem ersten Ereignis geschrieben.

### Sicherheit

- **Die Sperre nach fünf falschen Codes liess sich mit gleichzeitigen Versuchen umgehen.** Die Prüfung eines Codes dauert einen Moment; Versuche, die in dieser Zeit eintrafen, wurden alle geprüft, bevor der Zähler stieg. Codes werden jetzt einzeln nacheinander geprüft.

## [1.57.0] - 2026-11-17

### Hinzugefügt

- **Test-Knopf an jedem Schritt einer Überwachungsregel.** Jede Schrittkarte einer Regel ("Ausserhalb der Grenzen" und "Wieder in Ordnung") hat an erster Stelle einen Play-Knopf, wie die Alarm-Aktionen. Er führt nur diesen Schritt einmal aus, auch wenn die Regel noch nicht gespeichert ist: eine Push-Meldung geht mit dem Titel "Test: ..." und den aktuellen Werten der Regel in den Platzhaltern hinaus, ein Geräteschritt schaltet das Gerät. "Warten" gibt es nicht zu testen, sein Knopf ist gesperrt. Während ein Test läuft, sind die Knöpfe gesperrt; danach meldet eine Meldung "Schritt getestet." oder den Grund des Fehlers (zum Beispiel ein Gerät, das nicht antwortet, nach höchstens 10 Sekunden). Ein Test löst nie Sirene oder Alarm aus, und nur Administratoren können ihn ausführen.

## [1.56.0] - 2026-11-16

Nicht veröffentlicht; enthalten in 1.57.0.

### Geändert

- **Eigene Töne öffnen in einem eigenen Fenster.** Auf der Seite Anlage zeigt das Kapitel "Eigene Töne" nur eine Zusammenfassung ("1 eigener Ton") und einen Knopf "Töne anzeigen". Die Liste (abspielen, umbenennen, löschen) und das Formular zum Hochladen liegen im Fenster (auf dem Handy als Vollbild), wie bei den Routinen. Ohne Ton lädt eine Karte mit zentriertem Knopf "Ton hochladen" zum Hinzufügen ein, sonst steht der Knopf in der Fusszeile. Änderungen werden weiterhin sofort gespeichert. Auf dem Handy stehen die Knöpfe eines Tons unter seinem Namen, damit der Name Platz hat.
- **Das Formular zum Hochladen bleibt in seiner Karte**, auch in einem schmalen Fenster (die Felder ragen nicht mehr über den Rand).

## [1.55.1] - 2026-11-16

Nicht veröffentlicht; enthalten in 1.56.0.

### Geändert

- **Der Knopf "Sichern" heisst jetzt "Backup erstellen".** "Sichern" wirkte, als würde er die Einstellungen der Seite speichern. Der Knopf, das Fenster "Backup erstellen" und die Hinweise sagen jetzt klar, dass eine Sicherungskopie angelegt wird (Meldung: "Backup erstellt.").
- **Neues Symbol für "Sicherungen anzeigen".** Der Wiederherstellen-Pfeil trägt jetzt ein Auge in der Mitte; der Knopf liest sich so als "Sicherungen ansehen" und nicht als "wiederherstellen".
- **"Exportieren" und "Importieren" stehen jetzt in der Fusszeile des Fensters "Sicherungen anzeigen".** Sie liegen nicht mehr auf der Seite neben "Backup erstellen"; der Hinweis auf der Seite sagt, wo sie sind. Der Hinweis ist kürzer und trennt die eigenen Backups (höchstens 10) von den automatischen, die nicht dazu zählen. "Backup erstellen" ist jetzt ein normaler Knopf (nicht mehr blau, mit Plus statt Häkchen), damit er nicht nach "Speichern" aussieht. Auf dem Handy bleiben die drei Knöpfe der Fusszeile (Exportieren, Importieren, Schliessen) in einer Zeile.

## [1.55.0] - 2026-11-16

### Geändert

- **Routinen und Sicherungsliste öffnen in einem eigenen Fenster.** Auf der Seite Anlage zeigen Routinen nur eine Zusammenfassung ("3 Routinen · 3 aktiv") und einen Knopf "Routinen anzeigen"; bei den Sicherungen steht "Letzte Sicherung: Datum, Name" und ein Knopf "Sicherungen anzeigen". Liste und Editor einer neuen Routine liegen im Fenster (auf dem Handy als Vollbild). Die Übersicht der Routinen sieht aus wie bisher; eine neue Routine entsteht im Fenster; ohne Routine lädt eine Karte mit zentriertem Knopf zum Hinzufügen ein, sonst steht der Knopf in der Fusszeile. Änderungen an den Routinen bleiben ein Entwurf und werden mit "Speichern" der Seite gesichert. Die Knöpfe für Sicherungs-Einstellungen, "Jetzt sichern", "Exportieren" und "Importieren" bleiben auf der Seite. Der Rollbereich der Sicherungsliste (ab sieben Zeilen) liegt jetzt im Fenster.
- **Automatische Sicherung wird mit der Seite gespeichert.** Schalter, Anzahl und Abstand gehören zum Entwurf der Seite wie jede andere Einstellung: orange Punkt, "1 Änderung", "Abbrechen" verwirft sie, eine ungültige Anzahl sperrt "Speichern". Vorher speicherte das Ändern der Anzahl sofort.
- **Gleiche Knöpfe bei Regeln und Routinen.** Die Regelkarten der Überwachung und die Zeilen der Routinen tragen die runden 44-px-Knöpfe (bearbeiten, kopieren, löschen) in derselben Reihenfolge wie die Aktionen.
- **Schlüsselzeilen einer Überwachungsregel grösser und fett.** "Löst aus" und "Wieder in Ordnung" fallen in der Karte auf.

## [1.54.0] - 2026-11-16

### Hinzugefügt

- **Messwert-Sensoren in der Übersicht und in der Sensoransicht.** Bei eingeschalteter Überwachung stehen die Temperatur-, Luftfeuchtigkeits- und CO2-Sensoren der Überwachung in der Übersicht, mit Wert und Einheit (statt eines Zustandsworts). Ein Tipp öffnet dieselbe Ansicht wie bei den anderen Sensoren: Reiter "Verlauf" mit dem Werteverlauf als saubere Grafik (schöne Achse in der Einheit des Sensors, die Grenzen der Regeln als gestrichelte Linien, der aktuelle Wert als Punkt), die Kennzahlen (aktuell, im Mittel, niedrigster, höchster Wert), die Zeiträume 3 Stunden bis 30 Tage, dazu Batterie, Empfang und Gerät mit denselben Grafiken wie bei den anderen Sensoren. Unter der Grafik stehen nur die Ereignisse der Überwachung ("Ausserhalb der Grenzen", "Wieder in Ordnung", mit Wert und Regel), nie die einzelnen Werte. Läuft eine Regel, ist der Sensor gelb markiert und zählt unter "Probleme". In der Arten-Auswahl gibt es den Filter "Messwerte".
- **Rückkehr-Spanne mit deinen Werten erklärt.** Unter dem Feld zeigt der Editor der Regel live beim Tippen: bei welchen Werten die Regel auslöst, ab welchem Wert sie wieder in Ordnung ist, die Pufferzone dazwischen (dort bleibt die Regel in ihrem Zustand) und den aktuellen Wert des Sensors, als Balken in den Farben der Überwachung. Die Karte der Regel nennt ebenfalls den Wert, ab dem sie wieder in Ordnung ist.

### Geändert

- **Sicherungen auf dem Handy scrollen ab sieben Zeilen** (am Computer ab zehn); alle Zeilen sind dort gleich hoch.
- **Cursor am Ende des Textes.** Tippt man ein Feld an, das schon Inhalt hat, steht der Cursor nach dem letzten Zeichen, nicht davor (Text, Zahlen und Textbereiche im ganzen Panel).

## [1.53.0] - 2026-11-16

### Geändert

- **Routinen: nur "Anlage deaktiviert" braucht keine Bestätigung.** Die Karte "Sicherheit" ("Ich habe das verstanden") erscheint jetzt bei jeder Routine, über den Zuständen. Jeder Zustand ausser "Anlage deaktiviert" (Schärfe läuft, scharf, Eingangsverzögerung, Alarm) lässt sich erst nach der Bestätigung einschalten, beim Deaktivieren wie beim Scharfschalten, weil eine Routine in diesen Zuständen sonst einen Code umgehen könnte (Wechsel von Anwesend auf Abwesend, Unterbrechen der Eingangsverzögerung). Eine neue Routine startet nur mit "Anlage deaktiviert". Schaltet man die Bestätigung aus, fallen die anderen Zustände wieder weg. Der Server prüft dieselbe Regel für neue und geänderte Routinen. Bisherige Routinen und Sicherungen laufen unverändert weiter; die Liste zeigt an ihnen "Bestätigung fehlt", bis sie erneut gespeichert werden, und eine Änderung braucht die Bestätigung. Die Texte der Karte, der Zustände und der Fehlermeldung sind angepasst.
- **Überwachung: die bearbeitete Regel bleibt offen.** Nach dem Bleistift und dem Zurückkehren (auch nach "Abbrechen") ist die Karte aufgeklappt.

### Hinzugefügt

- **Überwachung: Lautstärke bei kritischen Meldungen.** Ist "Kritische Meldung" an, zeigt der Push-Schritt einen Lautstärkeregler (Standard 100 %), wie bei den Alarmmeldungen.
- **Vorarbeit für Messwert-Sensoren im Panel (Server).** Der Befehl der Sensoransicht liefert jetzt auch den Werteverlauf von Temperatur-, Luftfeuchtigkeits- und CO2-Sensoren, die die Überwachung führt, mit den Ereignissen der Überwachung und den Grenzen der Regeln; Ereignisse der Überwachung tragen Wert und Einheit. Das Panel nutzt es ab 1.54.0.

## [1.52.1] - 2026-11-16

Nicht veröffentlicht; enthalten in 1.53.0.

### Geändert

- **Die Reiterleiste der Aktionen ist nicht mehr getönt; nur die Icons tragen Farbe.** Spur und Text bleiben neutral. Die Icons der Reiter, die einen Alarm auslösen können (Anwesend, Abwesend, Nacht, Immer aktiv), sind dunkelrot, im selben Rot wie die Zone "Alarm" im Ablauf; das Icon von "Überwachung" ist orange. Nicht gewählte Reiter sind etwas gedämpft; der gewählte Reiter bekommt einen feinen Rand in der Farbe seiner Gruppe und ein volles Icon. Auf dem Handy mit fünf Reitern (Nacht an) steht "Überwachung" jetzt über die ganze Breite unter den anderen, statt aus seiner Zelle zu laufen.

## [1.52.0] - 2026-11-16

### Hinzugefügt

- **Überwachungsregeln sind standardmässig zugeklappt.** Man öffnet die gewünschten; "Alle aufklappen" / "Alle zuklappen" öffnet oder schliesst weiterhin alle.
- **Das Protokoll nach Routine filtern.** Unter Protokoll › Alle Ereignisse gibt es eine neue Pille "Routinen" (alles, was eine Routine getan oder übersprungen hat) und, immer sichtbar unter den Pillen, ein Dropdown über die ganze Breite, in dem man eine Routine über ihren Titel wählt; dann erscheinen nur deren Ereignisse. Das Dropdown führt alle Routinen mit der Anzahl ihrer Ereignisse auf.

## [1.51.2] - 2026-11-16

Nicht veröffentlicht; enthalten in 1.52.0.

### Geändert

- **Regeln der Überwachung: der Pfeil zum Zuklappen steht oben rechts**, weg vom Schalter. Die Farbe einer Regel beginnt oben links wie ein Sonnenaufgang und blasst rasch aus, eine offene Regel ist also nur im oberen Teil gefärbt.

## [1.51.1] - 2026-11-16

Nicht veröffentlicht; enthalten in 1.52.0.

### Behoben

- **Die getönte Reiterleiste der Aktionen auf dem Handy.** Brechen die Reiter in zwei Spalten um, ist nur die Zelle "Überwachung" orange und der Rest rot, statt eines orangen Verlaufs über die anderen Reiter.

## [1.51.0] - 2026-11-16

### Geändert

- **Die Reiterleiste der Aktionen ist getönt.** Die Reiter, die einen Alarm auslösen können (Anwesend, Abwesend, Nacht, Immer aktiv), stehen auf einer leicht roten Spur, "Überwachung" auf einer leicht orangen, mit weichem Übergang erst gegen Ende von "Immer aktiv". Man sieht den Unterschied schon vor dem Wählen.

## [1.50.0] - 2026-11-16

Nicht veröffentlicht; enthalten in 1.51.0.

### Hinzugefügt

- **Regeln der Überwachung lassen sich zuklappen und durchsuchen.** Ein runder Pfeil an jeder Regel klappt sie auf den Kopf zu (nur die Ansicht, nichts wird gespeichert), "Alle zuklappen / Alle aufklappen" tut es für alle. Das Suchfeld darüber filtert nach dem Namen der Regel sowie nach Name und Entitäts-ID der darin verwendeten Sensoren und Geräte.
- **Vorschau der Meldung.** Das Fenster eines Push-Schritts zeigt die Meldung, wie sie aufs Handy kommt, mit den Platzhaltern aufgelöst durch die aktuellen Werte des ersten Sensors der Regel; sie folgt jedem Tastendruck und zeigt den Standardtext, wenn deiner leer ist.
- **Eine Farbe für jede Regel der Überwachung.** Im Fenster der Regel, Kapitel "Darstellung": eine von zehn Farben oder keine; die Karte der Regel färbt sich dann mit einem sanften Farbverlauf ein. Nur das Aussehen; die Farbe gehört in die Sicherung.
- **Die Liste der Sicherungen passt aufs Handy.** Dort entfällt die Spalte "Alarmanlagen", die Anlagen stehen unter dem Namen.
- **Die Liste der Sicherungen ist sortierbar und hat eine eigene Spalte "Datum".** Ein Klick auf eine Spaltenüberschrift sortiert nach Sicherung, Datum oder Alarmanlage; Standard ist nach Datum, neueste oben. Ab zehn Zeilen rollt die Tabelle für sich, die Kopfzeile bleibt sichtbar.

## [1.49.0] - 2026-11-16

Nicht veröffentlicht; enthalten in 1.50.0.

### Hinzugefügt

- **Wählbar, wie viele automatische Sicherungen bleiben.** Ein Feld neben "Wöchentlich" unter Konfiguration › Anlage › Sicherung: 1 bis 50, Standard 5. Deine eigenen Sicherungen (bis 10) zählen getrennt.

## [1.48.1] - 2026-11-16

### Hinzugefügt

- **Jede Regel steht in einer eigenen umrandeten Karte** (Kopf, "Ausserhalb der Grenzen" und "Wieder in Ordnung" zusammen), damit klar ist, welche Abläufe zusammengehören.
- **Platzhalter sind antippbare Pillen.** Unter dem Titel und unter dem Text eines Push-Schritts hat jedes Feld seine eigene Reihe Pillen ({rule}, {sensor}, {value}, {unit}, {limit}, {since}, {name}); ein Antippen fügt den Platzhalter an der Schreibmarke dieses Feldes ein.

### Geändert

- **Eine Regel kann nur Messwerte aus der Sensorliste wählen** (Konfiguration › Sensoren › Sensoren hinzufügen, Filter "Messwerte"), nicht jeden Sensor von Home Assistant.

## [1.48.0] - 2026-11-16

### Hinzugefügt

- **Überwachung: Messwerte und Ja/Nein-Sensoren, unabhängig vom Alarm.** Ein neuer Bereich neben Anwesend, Abwesend, Nacht und Immer aktiv, mit eigenem Reiter unter Konfiguration › Aktionen › Überwachung. Eingeschaltet wird er unter Konfiguration › Anlage › Modi (**standardmässig aus**). Typische Fälle: ein Kühlschrank über 8 °C seit 30 Minuten oder seine Tür seit 5 Minuten offen. Jede Regel ist ein Kapitel mit ihrem Ablauf in den Farben der Aktionen: "Ausserhalb der Grenzen" (orange) und "Wieder in Ordnung" (grün). Eine Regel hat:
  - eine **Bedingung**: Messwert über, unter oder ausserhalb von Grenzen, Gerätezustand (Tür, Schalter, Schloss ...), Uhrzeit und "Anlage ist scharf" (in gewählten Modi), verbunden mit Und/Oder und Gruppen wie bei den Routinen;
  - eine **Dauer**: so lange muss die Bedingung gelten, bevor der erste Ablauf läuft;
  - eine **Rückkehr-Spanne**: ein Wert gilt erst so weit innerhalb der Grenze als wieder in Ordnung, damit ein Wert, der um die Grenze flattert, nicht ständig neu meldet;
  - **Schritte**: Push-Meldung (eigener Titel und Text mit `{rule}`, `{sensor}`, `{value}`, `{unit}`, `{limit}`, `{since}`, `{name}`, eigene Empfänger, auf Wunsch kritisch), Gerät schalten, Warten;
  - eine optionale **Erinnerung** alle N Stunden, solange es anhält (wiederholt nur die Push-Schritte).
- **Messwerte in der Sensorliste.** Bei eingeschalteter Überwachung bietet "Sensoren hinzufügen" auch Temperatur, Luftfeuchtigkeit, CO2 und andere Messwerte an (neuer Filter "Messwerte"). Sie stehen ausgegraut in der Tabelle: keine Zone, nie immer aktiv, keine Eingangsverzögerung. Der Alarm sieht sie nie; die Wartungsprüfung (Batterie, nicht erreichbar) erfasst sie. Sie gehören wie die Regeln in die Sicherung.
- **Sicher gebaut.** Ein Sensor, der nicht antwortet, zählt nie: Er löst keine Regel aus und beendet auch keine, ein Funkabriss meldet also nie "wieder in Ordnung". Eine laufende Regel meldet sich nach einem Neustart, einem Neuladen oder beim Speichern der Seite nicht noch einmal. Die Überwachung läuft auch bei deaktivierter Anlage und löst nie die Sirene oder den Alarm aus; kritische Ereignisse wie Feuer oder Wasser bleiben bei "Immer aktiv". Ein Gerät, das hängt, hält nichts auf (jeder Aufruf wartet höchstens 10 Sekunden), und ein fehlerhafter Schritt stoppt die übrigen nie.

### Geändert

- **Die Titel der Aktionskarten sind fett** (gleiche Grösse), damit sie deutlicher hervortreten.

## [1.47.0] - 2026-11-16

Nicht veröffentlicht; enthalten in 1.48.0.

### Hinzugefügt

- **Automatische Sicherung.** Unter Konfiguration › Anlage › Sicherung gibt es einen Schalter "Automatisch sichern" (standardmässig an) und die Wahl "Täglich / Wöchentlich / Monatlich" (standardmässig wöchentlich). Die Integration legt die Konfiguration aller Anlagen dann selbst ab, geprüft jede Nacht um 03:17 und kurz nach dem Start von Home Assistant (eine verpasste Sicherung wird nachgeholt). Es bleiben die letzten 5 automatischen Sicherungen, zusätzlich zu deinen 10 eigenen; in der Liste tragen sie die Marke "Automatisch". Hat sich seit der letzten automatischen Sicherung nichts geändert, wird keine gleiche Kopie abgelegt, damit die fünf verschiedene Stände zeigen. Wie jede Sicherung enthalten sie nie Codes; die Einstellung selbst gehört nicht zur Sicherung. Eine fehlgeschlagene automatische Sicherung stört die Anlagen nie.

### Geändert

- **Die Vorschau einer Routine sagt es in einfachen Worten.** "Sobald Folgendes eintritt" statt "Wenn das Gerät neu zutrifft", und "Nur bei einer echten Änderung: nicht nach einem Neustart und nicht, wenn ein Gerät wieder erreichbar wird".

## [1.46.1] - 2026-11-16

### Behoben

- **Der orange Punkt am Reiter "Anlage" blieb nach dem Speichern von Routinen stehen.** Der Server ergänzt Vorgaben (zum Beispiel die Modi bei "Anlage scharf") und ordnet die Werte anders, darum sah die gespeicherte Liste nicht mehr aus wie der Entwurf. Beide Seiten werden jetzt vor dem Vergleich in dieselbe Form gebracht, gespeicherte Routinen (auch alte, kopierte oder gelöschte) lassen nichts mehr offen.
- **Die Geräteauswahl einer Routine ist auf dem Handy nicht mehr viel zu gross.** Das Suchfeld war auf die ganze Fensterhöhe gewachsen; es hat wieder seine normale Höhe.

### Geändert

- **Die Zustände in der Vorschau einer Routine sind aufgeräumter.** Die Pillen sind gleich gross und werden nicht mehr mitten im Wort umgebrochen ("Ausgangsverzö-gerung"); die gewählten tragen ein Häkchen. Auf dem Handy stehen sie untereinander und die Kachel wächst nach unten, am Computer füllen sie die Zeile gleichmässig.

## [1.46.0] - 2026-11-16

### Hinzugefügt

- **Scharf nur in gewählten Modi.** Unter "Anlage scharf" hat die Routine einen Schalter je Modus der Anlage: sie gilt dann nur, wenn die Anlage in einem der gewählten Modi scharf ist (zum Beispiel nur "Abwesend"). Sonst wird sie übersprungen und das steht im Protokoll.
- **Routine duplizieren.** Ein Knopf neben dem Stift kopiert eine Routine (ausgeschaltet, mit freiem Namen "… (Kopie)"); die Kopie gilt, sobald du die Seite speicherst.

### Geändert

- **Die Vorschau des Ablaufs ist ruhiger und nutzt die Farben der Aktionen.** Drei Schritte an einer Linie mit nummerierten Kreisen; die Karten tragen die Zonenfarben der Aktionen mit ihrem Verlauf (Scharfschalten hellrot, Deaktivieren dunkelgrün). Der "Nein"-Zweig entfällt: Ein Hinweis sagt, dass die Routine in jedem anderen Zustand übersprungen wird und das im Protokoll steht.
- Der Name einer Routine darf bis zu 45 Zeichen haben (bisher 40).

## [1.45.0] - 2026-11-16

### Hinzugefügt

- **Tasten als Auslöser.** Eine Routine nach Gerät kann jetzt einen Tastendruck nutzen: jede Taste eines Fernbedieners oder Dimmers (zum Beispiel eines Hue-Tasters; es sind die "event"-Entitäten von Home Assistant) mit jeder Art des Drückens (kurz, lang, doppelt ...). In der Geräteauswahl hilft der Filter "Tasten". Ein Druck zählt nur im Augenblick, in dem er geschieht, nie ein wiederhergestellter alter (nach dem Neuladen einer Integration kommt der alte Zeitpunkt zurück und löst nie aus), und er lässt sich nicht mit "muss N Sekunden gelten" verbinden.
- **Vorschau des Ablaufs.** Am Ende des Editors einer Routine zeigt eine Grafik, was passiert: 1 Auslöser (mit Und/Oder-Baum oder den Zeiten), 2 Prüfung (die fünf Zustände der Anlage, die gewählten grün), danach JA zur Aktion (rot mit der Marke "Umgeht den Code" beim Deaktivieren) und NEIN zu "Übersprungen, steht im Protokoll". Sie folgt dem Entwurf beim Bearbeiten und ist reine Anzeige.

### Entfernt

- **Der Schalter "Deaktivieren per Routine erlauben" entfällt.** Die Bestätigung "Ich habe das verstanden" in der Routine genügt. Eine Routine, die deaktiviert, läuft jetzt immer (bei ausgeschaltetem Schalter wurde sie übersprungen); bitte prüfe deine Routinen, die deaktivieren. Gespeicherte Werte und Sicherungen von 1.44.0 bleiben benutzbar.

### Geändert

- Im Editor einer Routine steht der Papierkorb einer Gruppe neben "Alle (und) / Eine davon (oder)", und die Hinweise unter dem Bedingungsbaum haben mehr Abstand.

## [1.44.0] - 2026-11-16

### Hinzugefügt

- **Routinen: nach Zeit oder nach Gerät.** Unter Konfiguration › Anlage wird aus dem Kapitel "Zeitplan" das Kapitel "Routinen". Eine Routine schaltet die Anlage (Anwesend, Abwesend oder Nacht scharf, oder deaktivieren), wenn ihr Auslöser eintritt. Der Auslöser ist ein **Zeitplan** (eine oder mehrere Zeiten, jede mit eigenen Wochentagen) oder ein **Gerät** von Home Assistant, zum Beispiel ein Smart Lock, das abschliesst. Bedingungen bei Geräten sind "Gerät ist Zustand" (Schloss, Schalter, Licht, Abdeckung, Tür- oder Bewegungsmelder, Person ...) und "Uhrzeit von–bis" (auch über Mitternacht, mit Wochentagen). Sie werden mit "Alle (und)" oder "Eine davon (oder)" verbunden, mit einer Ebene Gruppen wie bei Magic Push im Device Panel (bis zu 10 Bedingungen in bis zu 3 Gruppen), und können erst nach N Sekunden gelten. Die Geräteauswahl sucht nach Name, Bereich und Entitäts-ID (die Entitäts-ID wird nie angezeigt) und filtert nach Art und Bereich.
- **Die Zustände, in denen eine Routine gilt.** Fünf Schalter je Routine: Ausgangsverzögerung, Anlage scharf, Eingangsverzögerung, Beim Alarm, Anlage deaktiviert (standardmässig nur der letzte). Der Zustand der Anlage im Moment des Auslösens entscheidet; sonst wird die Routine übersprungen und das steht im Protokoll ("Routine … übersprungen: gilt nicht im Zustand: …").
- **"Deaktivieren per Routine erlauben"** unter Konfiguration › Anlage (standardmässig aus, wie das Deaktivieren per Push-Aktion). Eine Routine, die deaktiviert, umgeht den Code: Sie trägt die Marke "Umgeht den Code", braucht die Bestätigung "Ich habe das verstanden" und gilt bei Eingangsverzögerung oder Alarm nur, wenn du diese Zustände ausdrücklich wählst (mit roter Warnung).

### Geändert

- **Eine Routine läuft nur bei einem echten Wechsel.** Sie läuft, wenn ihre Bedingungen neu zutreffen: nicht solange sie zutreffen, nicht nach einem Neustart von Home Assistant und nicht bei der Rückkehr aus "nicht verfügbar" oder "unbekannt" (ein Funkabriss schaltet die Anlage nie). Eine Routine läuft nie zweimal innerhalb von 10 Sekunden und löst nie eine andere aus (Entitäten von Alarmageddon sind als Auslöser nicht erlaubt). Scharfschalten gilt nie bei Eingangsverzögerung oder Alarm.
- **Zeitpläne sind zu Routinen geworden.** Beim ersten Start dieser Version wird jeder Zeitplan zu einer Routine mit dem Auslöser "Zeitplan", demselben Ziel und den Zuständen Ausgangsverzögerung, scharf und deaktiviert (was ein Zeitplan bisher tat: nie bei Eingangsverzögerung oder Alarm). Wenn ein Zeitplan deaktivierte, wurde "Deaktivieren per Routine erlauben" für diese Anlage eingeschaltet, damit er weiterläuft. Alte Sicherungen werden beim Wiederherstellen umgewandelt.
- Das Protokoll nennt die Routine ("Routine: Haus verlassen") als Herkunft des Scharfschaltens und Deaktivierens.

## [1.43.5] - 2026-11-15

### Behoben

- **Der Plus-Knopf und seine Linien in den Aktionen sehen sauber aus.** Die Linien sind dünner (1,5 px wie der Ring), alle im Blau des Knopfes (das kurze Stück über dem Abschluss-Punkt war grau-grün) und treffen den Ring oben und unten genau in der Mitte: Der gestrichelte Ring besteht jetzt aus 12 gleichen Strichen, je einer liegt genau oben und genau unten, es gibt dort keine Lücke, wo die Linie ankommt.

## [1.43.4] - 2026-11-15

### Geändert

- **Die Linien zum Plus-Knopf haben die Farbe des Knopfes.** In den Aktionen sind die kurzen Linien über und unter einem Plus-Knopf nicht mehr wie die Zone eingefärbt, sondern haben das Blau des Knopfes und treffen ihn oben und unten genau in der Mitte.

## [1.43.3] - 2026-11-15

### Geändert

- **Reiter des Sensorfensters am Tablet und Computer: Symbol über Beschriftung und Wert.** Die vier Reiter sehen jetzt aus wie auf dem Handy (Symbol oben, mittig), mit Beschriftung und Wert in zwei Zeilen darunter, damit nichts verloren geht, wo Platz ist. Nur das Handy behält die Kurzform.

## [1.43.2] - 2026-11-15

### Behoben

- **Die gewählte Datei bleibt erhalten, wenn der Name eines neuen Tons schon vergeben ist.** Der Name wird vor dem Hochladen geprüft (Gross- und Kleinschreibung und doppelte Leerzeichen zählen nicht). Ist er vergeben, bleibt das Formular, wie es ist, die Datei bleibt gewählt ("Gewählt: …") und du änderst nur den Namen. Das gilt auch nach jedem anderen Fehler beim Hochladen.

### Geändert

- **Der feste Block "Abschlussmeldung" ist eingefärbt wie die Aktionen nach dem Quittieren.** Er trägt denselben hellgrünen Verlauf und dieselbe Verbindungslinie wie die Schritte seiner Zone.
- **Reiter des Sensorfensters auf dem Handy: Symbol plus Kurztext.** Jeder Reiter zeigt sein Symbol mit einem kurzen Text darunter: "Verlauf" und "Gerät" mit dem Wort, "Batterie" und "Empfang" mit dem Wert (zum Beispiel "72 %" und "-58 dBm"). Nichts wird mehr abgeschnitten. Am Computer und Tablet ändert sich nichts.

## [1.43.1] - 2026-11-15

### Geändert

- **Alle Symbol-Kacheln der Seite "Anlage" sind gleich gross.** Die Symbole der Modi, des Hauptcodes, der Codes pro Person und der eigenen Töne (das Tondatei-Symbol) sind jetzt gleich gross (36 px, das Symbol darin 20 px), etwas grösser als bisher, und auf allen Seiten mit solchen Kacheln gleich (zum Beispiel in den Optionen eines Sensors).

### Behoben

- **Dateiauswahl für eigene Töne auf dem iPhone, zweiter Versuch.** Das Auswahlfenster bot weiterhin die Fotomediathek und die Videoaufnahme an. Die Liste der erlaubten Dateien besteht jetzt nur noch aus reinen Endungen (".wav", ".mp3", ".flac") und nennt "audio/*" nicht mehr, das das iPhone ebenfalls als Wunsch nach Medien behandelt. M4A- und OGG-Dateien sind absichtlich nicht genannt (das iPhone behandelt M4A als Video); werden sie auf dem iPhone ausgegraut, wähle im Dateifenster "Alle Dateien" oder melde es.
- **Die zwei Reiter im Protokoll sind gleich breit.** "Alarme" und "Alle Ereignisse" teilen sich die Leiste genau, auch auf dem Handy, statt dass der rechte breiter ist.

## [1.43.0] - 2026-11-15

### Geändert

- **MP3, OGG, FLAC und M4A brauchen das Programm ffmpeg nicht mehr.** Alarmageddon wandelt diese Formate jetzt mit PyAV um, das Home Assistant für die Integration "stream" ohnehin mitbringt (es enthält die FFmpeg-Bibliotheken). Das Hochladen geht damit auf jeder Installation mit der Standardkonfiguration, ohne dass du etwas installierst. Die Umwandlung läuft in einem eigenen Prozess, mit festem Format, Zeitgrenze und denselben Grenzen wie bisher (30 Sekunden, 8 MB): eine beschädigte Datei kann höchstens diesen Prozess stoppen, nie Home Assistant. Lässt sich PyAV nicht benutzen, gilt wie bisher das Programm ffmpeg; nur ohne beides bietet das Formular nur WAV an.

## [1.42.0] - 2026-11-15

### Hinzugefügt

- **Empfang von Thread-Geräten.** Geräte, die über Thread (Matter) funken, zeigen ihren Empfang jetzt wie Bluetooth-Geräte: einen Wert in der Liste und den Reiter "Empfang" mit dem Verlauf, nichts über Router oder Technik. Home Assistant zeigt diesen Wert nirgends; Alarmageddon liest ihn aus der Nachbartabelle des Geräts (der stärkste Nachbar zählt, bei einem Endgerät ist das sein Elternteil), ignoriert ungültige Werte und zeigt keinen Wert (der Reiter bleibt), solange Matter das Gerät nicht erreicht. Der Verlauf wird wie bei Bluetooth-Geräten aufgezeichnet. Matter-Geräte im WLAN haben keine solche Tabelle und bleiben bei ihrem Empfangssensor. Liefert dein Matter-Server die Tabelle nicht, bleibt der Empfang leer wie bisher.

## [1.41.0] - 2026-11-15

### Hinzugefügt

- **Empfang von Bluetooth- und ZHA-Geräten.** Geräte, deren Empfang nur Home Assistant selbst kennt (Bluetooth-Geräte, ZHA), zeigen jetzt auch ohne Empfangssensor einen Wert und einen Verlauf. Du siehst nur den Wert (dBm oder LQI) in der Liste und den Reiter "Empfang" mit dem Verlauf, nichts über Empfänger oder Technik. Bei mehreren Bluetooth-Adaptern oder Proxys zählt der **stärkste** Empfänger; der Wert springt nicht zwischen zwei fast gleich starken hin und her (der bisherige Empfänger bleibt, solange kein anderer mehr als 2 dB stärker ist; nur Empfänger, die das Gerät kürzlich gehört haben, zählen; ungültige Werte wie 0 dBm werden ignoriert). Der Wert folgt dem Median der letzten Minuten. Den Verlauf zeichnet das Panel selbst auf (jede Minute für überwachte Geräte, die leben: 5-Minuten-Blöcke für einen Tag, Stunden für 31 Tage), weil Home Assistant diese Werte nicht speichert. Ein Gerät, das gerade nicht gehört wird, behält den Reiter und zeigt "–". Geräte mit Empfangssensor funktionieren wie bisher.

### Geändert

- **"Aktionen" statt "Schritte" bei den eigenen Tönen.** In Konfiguration › Anlage › Eigene Töne steht die Nutzung als "in 1 Aktion genutzt" oder "in 3 Aktionen genutzt" (ebenso in der Rückfrage vor dem Löschen), mit richtiger Einzahl und Mehrzahl statt "Schritt(en)".

## [1.40.0] - 2026-11-15

### Hinzugefügt

- **Zonenfarben in den Aktionen.** Jede der sechs Zonen hat ihre eigene Farbe, so siehst du sofort, wohin ein Schritt gehört: Ausgangsverzögerung helles Orange, Eingangsverzögerung dunkles Orange, scharf geschaltet helles Rot, Alarm dunkles Rot, nach dem Quittieren helles Grün, beim Deaktivieren dunkles Grün. Die Schritte laufen von der Zonenfarbe nach neutral, die Verbindungslinie trägt die Farbe, und eine kleine Pille an jedem Schritt nennt die Zone in Worten (so geht es auch ohne Farben zu unterscheiden). Helles und dunkles Thema, Computer und Handy; die Schrift der Pille hat mindestens 3:1 Kontrast.
- **Tondatei-Symbol für eigene Töne.** Jeder Ton in Konfiguration › Anlage › Eigene Töne trägt vorn ein kleines Dateisymbol mit Wellenform. Die Wellenform ergibt sich aus dem Ton, jeder sieht also anders aus, und beim Abspielen bewegen sich die Balken.

### Geändert

- **Abspiel-Knopf der eigenen Töne** (Konfiguration › Anlage › Eigene Töne): Solange ein Ton spielt, ist der Knopf rot und pulsiert, genau wie der Stopp-Knopf eines getesteten Schritts, und wird wieder normal, wenn der Ton endet oder gestoppt wird. Der Knopf "Testen" unten bei den Aktionen verhielt sich schon so; ein Test sichert das jetzt ab.

### Behoben

- **Dateiauswahl für eigene Töne auf dem iPhone.** Das Auswahlfenster bietet die Fotomediathek und die Videoaufnahme nicht mehr an, nur noch Dateien. Die Liste der erlaubten Endungen nennt ".m4a", ".aac" und ".ogg" nicht mehr (das iPhone behandelt sie als Video); "audio/*" deckt weiterhin alle Audiodateien ab.
- **Verständliche Fehlermeldungen beim Hochladen eines Tons.** Statt "Das Hochladen ist fehlgeschlagen" sagt das Panel jetzt, was tatsächlich nicht stimmt: "Das ist ein Bild, kein Ton" (auch für iPhone-Fotos im Format HEIC), "ein Dokument", "eine Textdatei", "Die Datei hat keine Tonspur", "konnte nicht als Ton gelesen werden (beschädigt oder kein unterstütztes Audioformat)", oder, wenn die Anfrage nicht ankommt, "Die Datei konnte nicht gesendet werden" mit dem Hinweis, die Verbindung zu prüfen und dass die Datei auf dem Gerät liegt und nicht nur in der Cloud. Antwortet Home Assistant unerwartet, nennt die Meldung den Statuscode und verweist auf das Protokoll von Home Assistant, in dem die Ursache jetzt steht. Eine Datei, die sich nicht lesen lässt, endet nie als Serverfehler.
- **Prüfung durch Home Assistant (hassfest).** Die Integration führt ffmpeg als optionale Abhängigkeit (`after_dependencies`); ohne sie scheiterte die Prüfung von 1.39.0. Ein neuer Test vergleicht jede importierte Integration mit dem Manifest, damit das nicht mehr unbemerkt passiert.

## [1.39.0] - 2026-11-15

### Hinzugefügt

- **Eigene Töne.** Überall, wo ein Ton gewählt wird (Alarmton, Voralarm, Aktivierungs- und Deaktivierungston), endet die Liste mit "Eigenen Ton hochladen …": Namen geben, Datei wählen, fertig. Der Ton steht danach in der Liste jedes Schritts und jeder Alarmanlage; ein Schritt verweist nur auf ihn, ein kopierter Schritt kopiert nie die Datei. In Konfiguration › Anlage listet das neue Kapitel "Eigene Töne" sie mit Abspielen, Umbenennen und Löschen. Formate: WAV immer; MP3, OGG, FLAC und M4A, wenn ffmpeg in Home Assistant vorhanden ist (sonst sagt das Formular es). Grenzen: 20 Töne, 8 MB je Datei, 30 Sekunden, 12 MB insgesamt. Hochladen dürfen nur Administratoren. Das Format wird am Inhalt erkannt, nie an der Endung. Eigene Töne gehören zur Sicherung und kommen beim Wiederherstellen zurück.
- **Ein gelöschter Ton macht keinen Alarm stumm.** Vor dem Löschen eines genutzten Tons fragt das Fenster nach und nennt die Zahl der Schritte und die Alarmanlagen. Danach spielen diese Schritte den Standardton ihrer Art (Alarmton, Voralarm, Aktivierungs-, Deaktivierungston) und zeigen "Eigener Ton gelöscht (Standardton spielt)".

### Geändert

- **Hinweis zur Vorschau.** Er lautet jetzt "Vorschau spielt auf diesem Gerät und nicht auf der echten Anlage." statt Handy oder Computer zu nennen.
- **Reiter im Sensorfenster** sind immer gleich breit und füllen die ganze Leiste, auch bei nur zwei Reitern und auf dem Handy. Text, der nicht passt, wird mit "…" gekürzt statt abgeschnitten.
- **Titel des Fensters "Ansicht"** ist etwas grösser als die Kapiteltitel darunter, nicht fett. Dasselbe gilt für die Titel der anderen Fenster.

## [1.38.0] - 2026-11-15

### Hinzugefügt

- **Kopieren-Knopf für jede Angabe zu einem Gerät.** Im Fenster eines Sensors zeigt der Reiter "Gerät" hinter jeder Angabe (Hersteller, Modell, Firmware, Integration, Bereich, Entität) einen kleinen Knopf. Er kopiert den ganzen Wert, auch den langen Namen der Entität, den die Zeile abschneidet, und zeigt ein Häkchen. Erlaubt der Browser die Zwischenablage nicht (Companion App ohne HTTPS), gilt ein Ersatzweg.

### Geändert

- **Die Reiter des Sensorfensters sehen aus wie alle anderen Reiter.** "Verlauf", "Batterie", "Empfang" und "Gerät" oben sind eine verbundene Leiste mit gleitender Kapsel unter dem gewählten Reiter, wie überall im Panel, statt einzelner Kacheln mit blauem Rahmen. Grösse und die zwei Zeilen (Beschriftung oben, Wert darunter) bleiben.

## [1.37.0] - 2026-11-15

### Hinzugefügt

- **Einen Geräteschritt nach einer Zeit rückgängig machen.** Der Schritt "Gerät schalten" hat eine neue, optionale Einstellung "Nach einer Zeit rückgängig machen": nach der eingestellten Zeit (1 Sekunde bis 1 Stunde) folgt das Gegenteil, zum Beispiel bei einer Steckdose mit Sirene: ein, nach 2 Minuten aus; auch öffnen und schliessen, verriegeln und entriegeln; "Umschalten" schaltet wieder um. Die Karte des Schritts zeigt es ("Ausschalten nach 2 min"). Die Zeit bestimmst allein du, sie zählt ab dem Aufruf, auch über ein Neuladen oder einen Neustart von Home Assistant (nach einem Neustart läuft nur der Rest; war die Zeit inzwischen um, schaltet es sofort zurück). Deaktivieren, Quittieren und das Ende eines Tests schalten sofort zurück: eine Steckdose mit Sirene bleibt nie länger an als der Alarm. Der Gegenaufruf ist wie jeder Aufruf begrenzt (10 Sekunden), ein Gerät, das nicht antwortet, hält nichts auf. Schritte ohne Gegenteil (Position setzen, Temperatur setzen, Szene, eigener Dienst) bieten es nicht an.

## [1.36.1] - 2026-11-15

### Geändert

- **Mehr Platz für die Sensoren auf einem Tablet.** Auf einem Tablet (iPad im Querformat, mit oder ohne Seitenleiste von Home Assistant; Panel schmaler als 1200 Pixel) scrollt die Übersicht jetzt wie auf dem Handy: die Kopfzeile und die Kacheln der Alarmanlage und des Status scrollen weg, nur Suche und Filter bleiben oben stehen, und die Abstände bleiben beim Scrollen gleich. Ab etwa 14 Zoll (Panel 1200 Pixel und breiter) ändert sich nichts: Kopfzeile, Kacheln und Filter bleiben fest.

## [1.36.0] - 2026-11-15

### Hinzugefügt

- **Einen Schritt duplizieren.** Jeder Schritt der Aktionen hat einen neuen Knopf mit zwei Quadraten, zwischen "Bearbeiten" und "Löschen". Er legt direkt unter dem Schritt eine gleiche Kopie an, in derselben Liste (in den Verzögerungen, beim Scharfschalten, beim Alarm, nach dem Quittieren, beim Deaktivieren). Die Kopie ist vom Original unabhängig. Wie jede Änderung ist sie ein Entwurf, bis du speicherst. Eine Liste hat höchstens 40 Schritte; bei dieser Zahl ist der Knopf abgeschaltet.

## [1.35.5] - 2026-11-15

### Behoben

- **Lautstärke eines Tons: Karte und Fenster stimmten nicht überein.** Hatte ein Ton-Schritt eine eigene Lautstärke je Medienplayer und waren alle gleich (zum Beispiel 80 %), zeigte die Karte in der Liste weiter den alten gemeinsamen Wert (75 %), der im Fenster gar nicht mehr zu sehen ist, und das Speichern behielt diesen alten Wert. Die Karte zeigt jetzt den Wert, der wirklich spielt, und beim Übernehmen des Fensters werden gleiche Werte zur gemeinsamen Lautstärke. Schritte, die vor dieser Korrektur gespeichert wurden, zeigen sofort den richtigen Wert.

## [1.35.4] - 2026-11-15

### Behoben

- **Der Test eines Tons endet, wenn der Ton vorbei ist.** Der Stopp-Knopf eines getesteten Schritts blieb stehen, bis das Zeitfenster eines Tests (60 Sekunden) um war, auch wenn ein kurzer Ton längst zu Ende war. Ein Test, der nur Töne spielt, endet jetzt mit dem Ton, und das Panel fragt alle paar Sekunden nach, damit der Knopf von selbst verschwindet. Ein Test mit Geräteaktion (Licht, Schalter einer Sirene) bleibt bis zum Ende des Zeitfensters, damit man die Wirkung sieht, bevor alles zurückgestellt wird.

### Geändert

- **Der Stopp-Knopf eines laufenden Tests ist rot und pulsiert,** am Schritt und unten ("Test stoppen"). Man sieht auf einen Blick, dass etwas läuft und wo man es anhält. Ist am Gerät "Bewegung reduzieren" eingestellt, pulsiert er nicht.

## [1.35.3] - 2026-11-14

### Geändert

- **Das Fenster "Ansicht" ist am Computer breiter** (680 statt 420 Pixel): die Auswahl "Gruppieren nach" steht in einer Zeile, die Spalten haben Platz. Auf dem Handy füllt das Fenster weiterhin den Bildschirm.

## [1.35.2] - 2026-11-14

### Behoben

- **Der Test eines Tons "solange die Verzögerung läuft" spielt die ganze Verzögerung.** Der Test-Knopf eines Schritts wie dem Aktivierungston (oder dem Voralarm) piepste nur wenige Sekunden, weil während eines Tests keine Verzögerung läuft. Er spielt jetzt so lange, wie die Verzögerung des Modus eingestellt ist (Ausgangsverzögerung beim Aktivierungston, Eingangsverzögerung beim Voralarm), höchstens aber so lange, wie ein Test dauert (60 Sekunden). Stopp beendet ihn früher. Ist für den Modus keine Verzögerung eingestellt, gilt wie bisher die Dauer des Schritts.

## [1.35.1] - 2026-11-14

### Geändert

- **Ein eindeutigeres Symbol für "Ansicht":** der Knopf neben dem Suchfeld (auf dem Handy nur das Symbol) ist ein Auge mit Zahnrad statt drei Spalten, damit klar ist, dass er die Einstellungen der Ansicht öffnet. Der Knopf hat ausserdem einen Namen für Hilfsmittel und einen Tooltip.

## [1.35.0] - 2026-11-14

### Geändert

- **Das Panel startet nach 30 Minuten Abwesenheit wieder auf der Übersicht.** Bisher merkte es sich für immer, wo man zuletzt war (eine Seite der Konfiguration, ein Modus der Aktionen). Jetzt gilt das nur noch 30 Minuten: wer später zurückkommt, landet auf der Übersicht, in der Konfiguration auf "Sensoren". Das gilt beim erneuten Öffnen des Panels und wenn das Panel im Hintergrund offen blieb (Handy). Ungespeicherte Änderungen gehen vor: wer mitten in einer Bearbeitung war, bleibt dort. Die gewählte Alarmanlage, die Ansicht der Liste und die Filter des Protokolls bleiben wie bisher gemerkt.

## [1.34.4] - 2026-11-14

### Geändert

- **"Ansicht" sieht aus wie die Einstellungen:** die Abschnitte des Fensters (Darstellung, Gruppieren nach, Sortieren nach, Spalten, Angaben auf den Karten, Namen) haben jetzt denselben fetten Titel mit dem blauen Strich wie die Kapitel der Konfiguration, in derselben Grösse, statt kleiner grauer Grossbuchstaben.

## [1.34.3] - 2026-11-14

### Behoben

- **"Deaktiviert seit 08:26" springt bei einem Neustart von Home Assistant nicht mehr.** Die Zeit neben dem Zustand ("seit …", auch im Alarmband: "… um …") kam aus `last_changed` der Entität, und Home Assistant setzt sie beim Neustart auf dessen Zeit. Die Alarmanlage merkt sich jetzt die Zeit ihres letzten Zustandswechsels selbst, im gespeicherten Stand, und zeigt sie im Panel und auf den Karten. Neues Attribut `state_since` der Alarm-Entität. Hat sich der Zustand während des Neustarts geändert (eine Eingangsverzögerung ist abgelaufen), gilt die Zeit des Neustarts, wie es sein soll. Gespeicherte Stände von vor dieser Version kennen die Zeit nicht: sie zeigen bis zum nächsten Wechsel die von Home Assistant.

## [1.34.2] - 2026-11-14

Die Texte gehen nicht mehr davon aus, dass alle Apple Home oder Sonos nutzen.

### Geändert

- **Neutrale Formulierungen:** die Texte des Panels und die README nennen Apple Home nur noch als Beispiel für ein angebundenes System ("auch in angebundenen Systemen, zum Beispiel Apple Home") und erwähnen Sonos nicht mehr: Töne spielen auf "Medienplayern", und Player, die ihre ganze Wiedergabe sichern können (Quelle, Titel, Gruppe), nutzen das. Der Abschnitt "Apple HomeKit" der README bleibt als Anleitung für alle, die es nutzen. Am Verhalten ändert sich nichts.

## [1.34.1] - 2026-11-13

Die Dashboard-Karten sehen im dunklen Thema richtig aus, und die README sagt, was zu tun ist, wenn eine Karte nicht erscheint.

### Behoben

- **Dunkles Thema bei den Karten:** die Karten wussten nicht, dass das Dashboard dunkel ist, das Alarmband wurde im hellen Stil gezeichnet. Sie folgen jetzt dem Thema von Home Assistant.

### Geändert

- **README:** der Abschnitt "Dashboard-Karten" nennt, was zu tun ist, wenn die Karte im Auswahldialog nicht erscheint (Home Assistant neu starten, Seite neu laden oder den Frontend-Cache der App zurücksetzen, mit YAML testen).

## [1.34.0] - 2026-11-13

Zwei Dashboard-Karten: das Bedienteil und die Info-Kachel des Seitenpanels, für jedes Dashboard und jede Person.

### Hinzugefügt

- **Karte "Alarmageddon":** das Bedienteil des Seitenpanels als Dashboard-Karte. Sie zeigt den Zustand, die Modi zum Scharfschalten, "Bereit für" und bei einem Alarm das Alarmband mit "Quittieren" und "Deaktivieren". Sie sieht aus wie das Seitenpanel (hell und dunkel, Deutsch und Englisch).
- **Karte "Alarmageddon Status":** die Info-Kachel als Karte: Alarm, nicht erreichbare Sensoren und schwache Batterien, mit den Namen der Sensoren.
- **Karten hinzufügen:** beide Karten stehen in der Kartenauswahl ("Karte hinzufügen" › "Alarmageddon") und werden von der Integration selbst registriert, ohne Eintrag bei den Ressourcen. Der Karteneditor bietet die Alarmanlage, einen Namen und die Auswahl der angezeigten Teile.
- **Dienst `alarmageddon.acknowledge`:** stellt einen laufenden Alarm für jede Person ab, die die Karte benutzen darf, nicht nur für Administratoren. Ohne laufenden Alarm wird er abgelehnt.
- **Einstellung "Quittieren verlangt den Code":** in Konfiguration › Anlage (und im Optionsdialog von Home Assistant). Standardmässig aus; ist sie an, fragt "Quittieren" nach einem Code. Braucht einen programmierten Code; sie wird zurückgesetzt, wenn der Code entfernt wird.
- **Status-Entität je Alarmanlage** (`sensor.<name>_status`): die Zahl der offenen Probleme (Alarm, nicht erreichbare Sensoren, schwache Batterien); die Attribute nennen die Sensoren. Die Status-Karte liest sie.

### Geändert

- **Codes auf der Karte:** ist ein Code programmiert, fragt die Karte beim Deaktivieren danach (und beim Scharfschalten, wenn dafür der Code nötig ist), genau wie die Entität. Der Code bleibt nach dem Schliessen des Fensters nirgends in der Seite.
- **Das Seitenpanel bleibt nur für Administratoren.** Die Karten kann man jeder Person geben; sie nutzen nur Entitäten und Dienste von Home Assistant.

## [1.33.1] - 2026-11-13

Eine vollständige Code-Prüfung von allem, was zuletzt entstanden ist: eine Sicherheitskorrektur im Zustandsautomaten, ein robusterer Start und Stopp und Aufräumen, das für dich nichts ändert.

### Entfernt

- **Reste ohne Funktion:** fünf ungenutzte Konstanten und eine ungenutzte Methode der Integration; ungenutzte Stilregeln, drei ungenutzte Texte, einige ungenutzte Variablen und ein Klick-Zweig, den nichts auslöste, im Panel. Für dich ändert sich nichts.

### Behoben

- **Ein wartender Zeitgeber konnte ein zweites Mal auslösen (Sicherheit).** Löste ein zweiter Sensor in der Eingangsverzögerung aus, oder schlugen Rauch, Wasser, Gas oder "Panik" in der Eingangs- oder Ausgangsverzögerung an, begann der Alarm sofort, aber der Zeitgeber der laufenden Verzögerung wurde nicht abgebrochen, und "Deaktivieren" fand ihn nicht. So konnte der alte Zeitgeber nach dem Deaktivieren bei einer deaktivierten Alarmanlage Alarm auslösen, und am Ende einer Ausgangsverzögerung wurde ein schon laufender Alarm still zu "scharf". Jeder Wechsel des Zustands bricht jetzt den wartenden Zeitgeber ab. Quittierst du einen Alarm, der in der Ausgangsverzögerung begann (die Alarmanlage war nie scharf), zeigt die Kachel danach auch, seit wann sie scharf ist.
- **Ein Fehler in der Statistik hätte den Alarm aufhalten können.** Die Stundenzähler der Sensoransicht und die "Letzte Änderung" der Liste wurden vor der Alarmlogik geschrieben; scheiterte das, lief die Alarmlogik nicht. Jetzt läuft sie immer, und der Fehler steht im Log.
- **Ein scheiternder Zusatz nimmt die Alarmanlage nicht mehr mit.** Scheitert das Laden der Statistik, des Ereignisprotokolls oder der Alarmaufzeichnungen, der Start der Alarmaktionen oder der Start der Wartungsprüfung (zum Beispiel eine unlesbare Datei), startet die Alarmanlage trotzdem, hört auf ihre Sensoren und meldet; der Fehler steht im Log. Beim Entladen lässt ein Fehler beim Speichern des Ereignisprotokolls, der Aufzeichnungen oder der Aktionen die Alarmanlage nicht mehr ohne ihre Entität zurück, bis Home Assistant neu startet.
- **Beschädigte Code-Einträge:** ein Hauptcode ohne Salz oder ein Salz, das kein Hex-Text ist, lässt das Scharf- und Deaktivieren nicht mehr mit jedem Code scheitern. Der Eintrag wird übersprungen, die anderen Codes funktionieren weiter.
- **Alarmanlage löschen:** der Zustand wird nach dem Anlegen der Sicherung noch einmal geprüft. Wurde die Alarmanlage inzwischen scharf geschaltet oder löste aus, wird sie nicht gelöscht.
- **Platzhalter in Texten:** `{name}`, `{sensor}` und die übrigen werden in einem Durchgang ersetzt. Bisher wurde ein Wert, der selbst einen Platzhalter enthielt (eine Alarmanlage namens "Haus {sensor}"), ein zweites Mal ersetzt, in der Meldung und in der Vorschau des Panels.
- **Zwei Alarmanlagen, die zusammen starten,** konnten beim Start einige Stundenzähler der Sensoransicht verlieren: die zweite arbeitete mit einer Statistik, die noch nicht geladen war.
- **Schritte der Alarmaktionen** teilten sich einen leeren Standardwert für "data" und für die Ziele; jetzt hat jeder Schritt seinen eigenen (keine bekannte Wirkung, vorsorglich geändert).
- **CSV-Export des Protokolls:** Zellen, die mit einem Tabulator oder Zeilenumbruch beginnen, werden wie Zellen mit einem Formelzeichen am Anfang entschärft (Empfehlung von OWASP).
- **Aktion testen:** der Play-Knopf einer Aktion konnte nach einem anderen Test bis zu eine Minute gesperrt bleiben, auch wenn dessen Ton längst zu Ende war, weil ein Test die Alarmaktionen bis zum Ende seines Zeitfensters als "laufend" hielt. Jetzt beendet ein neuer Test den laufenden und startet (die Geräte des alten Tests kehren zurück): es läuft immer nur ein Test, und kein Play-Knopf bleibt gesperrt. Ein echter Alarm wird nie ersetzt: während eines Alarms lässt sich nichts testen.
- **"Aktionen übernehmen von …"** tat nichts, wenn die Aktionen beider Modi gleich waren und nur ein Detail im Schritt abwich (zum Beispiel die Lautstärke eines Lautsprechers), oder wenn sich nur "Beim Scharfschalten", die Verzögerungen oder "Beim Deaktivieren" unterschieden. Der Vergleich sah nur die Hauptliste, "Alarm endet" und "Danach", und nur die Aktionen, nicht die Einstellungen darin. Jetzt wird alles verglichen, auch alle Listen und die Details jedes Schritts.
- **Die letzte Alarmanlage löschen** zeigt sofort die leere Seite. Bisher wartete das Panel bis zu 30 Sekunden mit der Ladeanzeige und der schon gelöschten Alarmanlage, als würde sie neu geladen.
- **Die Auswahl der Alarmanlage in der Kopfzeile** (bei mehreren Alarmanlagen) wird beim Auffrischen nicht mehr neu gezeichnet; ein geöffnetes Dropdown klappt nicht mehr alle 30 Sekunden zu.
- **Empfänger für Alarme und Wartung** werden wie die Listen je Meldungsart und je Schritt geprüft: nur gültige Namen von notify-Diensten (`notify.` und Buchstaben, Ziffern, Unterstrich). Ungültige Einträge fallen weg; es gibt keine Obergrenze, damit nie ein Empfänger still verloren geht.
- **Tests:** neue Tests für die wartenden Zeitgeber (`tests/test_stale_timers.py`), das Mitschreiben, Start und Stopp, beschädigte Codes, das Rennen beim Löschen, die Platzhalter und das Panel; die Mutationsprobe hat für jede dieser Schutzmassnahmen neue Zeilen.

### Sicherheit

- **Ein getippter Code bleibt nie in einem geschlossenen Fenster stehen.** Die Code-Felder von "Code hinzufügen" und des Fensters zum Scharf- und Deaktivieren werden geleert, sobald das Fenster schliesst, egal wie. Bisher blieb der getippte Code im versteckten Fenster der Seite stehen, bis es das nächste Mal öffnete.

## [1.33.0] - 2026-11-13

Eine Sicherung auf jede Alarmanlage wiederherstellen, gleich wie sie heisst.

### Geändert

- **Beim Wiederherstellen wählst du für jede Anlage der Sicherung das Ziel; der Name spielt keine Rolle mehr.** Bisher liess sich eine Sicherung nur auf eine Alarmanlage mit demselben Namen anwenden. Die Einstellungen haben mit dem Namen nichts zu tun, darum zeigt das Fenster jetzt für jede Anlage der Sicherung eine Karte mit einer Wahl: **auf eine bestehende Anlage anwenden** (auf irgendeine, auch mit anderem Namen), **als neue Anlage hinzufügen** (mit einem Namen, den du ändern kannst; sie entsteht ohne Code und bekommt die gesicherten Einstellungen) oder **nicht wiederherstellen**. Vorgeschlagen bleibt das Bisherige: die Anlage mit demselben Namen, und eine neue Anlage, wo es keine gibt. Eine gelöschte Anlage kommt damit direkt aus ihrer Sicherung zurück. "Wiederherstellen" bleibt gesperrt, solange zwei Anlagen der Sicherung dasselbe Ziel haben oder ein neuer Name leer, schon vergeben oder doppelt ist. Ein Schalter bestimmt, ob auch die **gemeinsamen Einstellungen** (Voreinstellungen je Sensorart, Meldungen, Anzeige der Namen) wiederhergestellt werden; wie bisher ist er an. Codes sind weiterhin nie Teil einer Sicherung und bleiben, wie sie sind. Der Server prüft die ganze Wahl, bevor er etwas ändert.
- **Die Warnung beim Löschen einer Anlage** sagt nicht mehr, dass eine Sicherung sie nicht zurückbringen kann: mit der Sicherung lassen sich ihre Einstellungen später wiederherstellen, als neue Anlage oder auf eine andere.

## [1.32.0] - 2026-11-13

Alarmanlage im Panel löschen.

### Hinzugefügt

- **Eine Alarmanlage löschen.** Ganz unten in Konfiguration › Anlage, unter den Sicherungen, steht ein neues Kapitel "Anlage löschen" mit einem roten Textknopf. Er öffnet einen Warn-Dialog, der sagt, was verschwindet (das Gerät und alle seine Entitäten, ihre Sensoren, Aktionen, Zeitpläne und Codes, ihr Protokoll und ihre Aufzeichnungen) und was bleibt (die anderen Alarmanlagen, die Voreinstellungen je Sensorart, die Empfänger der Meldungen, Sicherungen), und der daran erinnert, dass Automationen, Szenen, Dashboards und Apple Home, die die Alarm-Entität nutzen, du selbst anpassen musst. "Endgültig löschen" wird erst frei, wenn du den genauen Namen der Alarmanlage eingetippt hast. Ein Schalter "Vorher eine Sicherung anlegen" ist standardmässig an; er belegt einen der 10 Sicherungsplätze. Eine Sicherung bringt eine gelöschte Alarmanlage nicht von selbst zurück, aber legst du eine Alarmanlage mit demselben Namen neu an und stellst die Sicherung wieder her, sind ihre Einstellungen zurück.
- **Nur im deaktivierten Zustand.** Eine scharfe Alarmanlage, eine in der Ausgangs- oder Eingangsverzögerung und eine im Alarm lässt sich nicht löschen; der Knopf ist gesperrt und sagt es, und auch der Server lehnt es ab (sie verschwindet nie still, während sie das Haus schützt). Ein Code wird nicht verlangt.
- **Neuer Befehl für Administratoren:** `delete_system`. Ohne Administratorrechte lässt sich keine Alarmanlage löschen. Er prüft Zustand und eingetippten Namen auf dem Server, nicht nur im Panel, und legt die Sicherung nur an, wenn beides stimmt.

## [1.31.0] - 2026-11-13

Alarmanlage im Panel hinzufügen.

### Hinzugefügt

- **Der Knopf "Anlage hinzufügen" ist zurück in der Kopfzeile und öffnet jetzt einen eigenen Dialog im Panel** statt Home Assistant. Am Computer steht er als "+ Anlage hinzufügen" neben "Integration in HA öffnen"; auf dem Handy ist es nur ein kleines rundes Plus, gleich gross und gleich geformt wie der Knopf zu Home Assistant. Der Dialog hat einen kurzen Erklärungstext, ein Namensfeld und eine **Vorschau der Identität**: den Namen des Geräts und die Entitäts-ID, die Home Assistant der Alarm-Entität gibt (zum Beispiel `alarm_control_panel.garage_nord`, Umlaute und belegte IDs rechnet der Server). Ein leerer und ein schon vergebener Name (Gross-/Kleinschreibung zählt nicht) werden abgelehnt, bevor du "Hinzufügen" drückst. Danach wechselt das Panel zur neuen Alarmanlage, in Konfiguration › Sensoren, damit du gleich ihre Sensoren wählen kannst; offene Änderungen an der bisherigen Anlage werden vorher nachgefragt. Modi, Aktionen und den Code stellst du danach in der Konfiguration ein; der Code wird nie in diesem Dialog eingegeben. Die leere Seite ohne jede Alarmanlage nutzt denselben Dialog. Das Hinzufügen in Home Assistant funktioniert weiter wie bisher.
- **Zwei neue Befehle für Administratoren:** `create_system` und `preview_system`. Ohne Administratorrechte lässt sich weder eine Anlage hinzufügen noch die Vorschau abfragen.

## [1.30.0] - 2026-11-13

Kein Knopf "+ Alarmanlage" mehr in der Kopfzeile.

### Entfernt

- **Der Knopf "+ Alarmanlage" oben rechts in der Übersicht auf dem Desktop ist weg.** Er führte an denselben Ort wie der Knopf "Integration in HA öffnen" daneben: zur Seite der Integration in Home Assistant, wo man eine Alarmanlage hinzufügt. Der Knopf "Integration in HA öffnen" bleibt. Auf dem Handy gab es den Knopf schon vorher nicht. Nur ohne jede Alarmanlage bietet die leere Seite weiterhin den Knopf zum Einrichten an.

## [1.29.0] - 2026-11-13

Alle Sensorkarten sind gleich hoch.

### Geändert

- **Die Sensorkarten der Übersicht sind immer gleich hoch,** im Raster auf dem Desktop und untereinander auf dem Handy, gleich bei welchem Sensor. Bisher war eine Karte so hoch wie ihr Inhalt: ein langer Name, ein Netzgerät ohne Batterie oder ein fehlender Wert machten die Karten ungleich. Jetzt hat jede Karte Platz für **drei Zeilen Name**; ein längerer Name wird mit "…" gekürzt (voll steht er im Tooltip und in den Optionen des Sensors). Die Zeile mit Batterie, Prognose, Empfang und Firmware hat eine feste Höhe (ab drei Angaben zwei Zeilen), und jede Angabe, die du unter "Ansicht" einschaltest (Modell, Integration, Letzte Änderung), steht immer da, mit "–", wo es keinen Wert gibt. Schaltest du unter "Ansicht" Angaben ab, werden alle Karten gleichmässig niedriger.

## [1.28.0] - 2026-11-13

Push-Meldungen, die sagen, was passiert ist: neue Platzhalter und passende Standardtexte.

### Hinzugefügt

- **Drei neue Platzhalter für den eigenen Push-Text:** `{type}` (die Art des Sensors in Worten, zum Beispiel "Rauchmelder" oder "Fenster"), `{area}` (der Raum oder Bereich des Sensors) und `{alarm}` (die Alarmart: "Feueralarm", "Wasseralarm", "Gasalarm", "Hitzealarm", "Einbruchalarm", sonst "Alarm"). Sie gelten in denselben Feldern wie `{name}`, `{sensor}`, `{time}` und `{mode}`: im Push-Schritt der Alarmaktionen und in der eigenen Meldung von "Alarm endet". Das Panel zeigt sie als Knöpfe und füllt die Vorschau mit dem ersten Sensor des Modus. Bei einem Alarm von Hand gibt es keinen Sensor: `{type}` und `{area}` bleiben leer, `{alarm}` lautet "Alarm".
- **Passender Standardtext für Rauch, Wasser, Gas und Hitze.** Ohne eigenen Text sendet ein Rauchmelder jetzt "🔥 Feueralarm: …" mit "… meldet Rauch um …", ein Wassersensor "💧 Wasseralarm", ein Gas- oder CO-Sensor "⚠️ Gasalarm" und ein Hitzemelder "🌡️ Hitzealarm". Türen, Fenster und Bewegungsmelder behalten den Standardtext wie bisher. Ein eigener Text gilt immer.

### Behoben

- **"Alarm endet" kennt jetzt den Sensor, der den Alarm ausgelöst hat.** Der Platzhalter `{sensor}` in der eigenen Meldung von "Alarm endet" blieb leer, wenn der Alarm durch Deaktivieren oder Quittieren endete, weil die Alarmanlage den Sensor da schon vergessen hatte. Die Meldungsstelle merkt ihn sich jetzt für den laufenden Alarm (auch über einen Neustart von Home Assistant).

## [1.27.0] - 2026-11-12

Aktionen beim Deaktivieren, mit einem Deaktivierungston.

### Hinzugefügt

- **Neues Kapitel "Beim Deaktivieren" ganz unten auf der Seite "Aktionen".** Unter dem festen Punkt "Anlage deaktiviert" steht eine eigene Liste mit einem Plus, wie beim Scharfschalten. Was dort steht, **läuft immer, wenn die Alarmanlage deaktiviert wird**: aus dem scharfen Zustand, mitten in der Ausgangs- oder Eingangsverzögerung und im Alarm (dann nach den Aktionen nach dem Quittieren). Es gilt je Modus, für den Modus, der scharf war; "Immer aktiv" hat keine. Möglich sind ein Deaktivierungston, ein Gerät, Warten, eine Szene oder eine eigene Aktion. Wieder scharf schalten oder ein Alarm beendet sie sofort, und der Alarm wartet nie darauf (auch ein hängender Lautsprecher hält nichts auf).
- **Neue Art von Ton: der Deaktivierungston,** das Gegenstück zum Aktivierungston. Er ist kurz, hat eine Dauer, die du wählst, läuft nie endlos und stellt den Lautsprecher danach zurück (standardmässig an, je Schritt abschaltbar). Er hat **fünf eigene Klänge**, die zu den Aktivierungstönen passen, aber fallen statt steigen: "Dreiklang absteigend", "Abschluss, zwei Töne", "Tiefe Glocke", "Sanft ausklingend" und "Doppelpiep, fallend". Jeder lässt sich im Panel probehören.
- **In der Sicherung und bei "Aktionen übernehmen von".** Die Liste gehört zu den Einstellungen, die gesichert und wiederhergestellt werden, und sie wird mit den anderen Listen kopiert.

### Geändert

- **Drag and Drop kennt die neue Liste.** Ein Schritt lässt sich wie in die anderen Listen nach "Beim Deaktivieren" ziehen, aber nur, was dort hingehört (Gerät, Warten, Szene, eigene Aktion, Deaktivierungston); der Deaktivierungston geht in keine andere Liste.

## [1.26.0] - 2026-11-12

Nicht veröffentlicht; enthalten in 1.27.0.

Jeder Ton stellt den Lautsprecher danach zurück.

### Hinzugefügt

- **"Lautsprecher danach zurückstellen" bei jeder Art von Ton.** Aktivierungston, Voralarm und der Alarmton in den Listen ausserhalb des Alarmablaufs (beim Scharfschalten, während der Verzögerungen, nach dem Quittieren) merken sich vor dem Start, wie der Lautsprecher war: ein oder aus, Lautstärke, Stummschaltung, bei Sonos die ganze Wiedergabe mit Quelle und Gruppe. Sie spielen in der gewählten Lautstärke und stellen den Lautsprecher danach zurück, schalten ihn auch wieder aus, wenn er aus war. **Standardmässig an**, und jeder Schritt kann es abschalten (Schalter im Schritt). Auch Schritte, die vor 1.26.0 ohne diese Angabe gespeichert wurden, stellen zurück.
- **Auch wenn mitten im Ton deaktiviert wird**, und für einen Voralarm im Alarmablauf, der nun beim Deaktivieren ebenfalls mit den anderen Geräten zurückkehrt.

### Geändert

- **Ein Lautsprecher, der aus war, wird wieder ausgeschaltet**, wenn der Alarmton beim Deaktivieren zurückgestellt wird (vorher blieb er nach dem Ton an).
- **Sicher wie bisher.** Merken und Zurückstellen sind nie ein Hindernis: Antwortet ein Lautsprecher nicht, gehen Ton, Ablauf und Sirene nach den Zeitgrenzen weiter (Tests mit hängenden und scheiternden Lautsprechern, dazu in der Mutationsprobe).
- **Aktionen: kein Hinweisfeld mehr in einem leeren Ablauf.** Unter "Alarm beginnt" genügt das Plus; das Feld "Noch keine Aktionen. Füge einen ersten Schritt hinzu …" mit eigenem Knopf entfällt und nimmt keinen Platz mehr weg.
- **Aktionen: das Feld unter "Alarm endet" heisst nur noch "Abschlussmeldung".** Die lange Beschreibung entfällt; nur wenn noch keine eigene Meldung geschrieben ist, steht dort "Standard: "Alarm beendet"".
- **Aktionen: die Vorschau eines Tons ist ein einziger Knopf, wie bei den Testknöpfen.** Er beginnt als Play-Zeichen und wird beim Abspielen zum Stopp-Zeichen; der getrennte Pause-Knopf entfällt. Die gelbe Umrandung bleibt, weil sie auf den Hinweis verweist, dass die Vorschau auf diesem Handy oder Computer spielt und nicht auf der echten Anlage.
- **Benachrichtigungen: die Empfängergruppe einer Meldung lässt sich zuerst entfernen.** Bei jeder Art von Meldung (und je Modus) lässt sich jetzt auch der letzte Empfänger entfernen, wie oben bei den Empfängern von Alarmen. Es erscheint eine Warnung. Speichert man ohne Empfänger, geht der Schalter dieser Meldung automatisch aus und ihre eigene Liste kehrt zum Standard zurück, damit nichts aktiv aussieht, was nicht aktiv ist. Vorher liess sich der letzte nicht entfernen, man musste zuerst den neuen hinzufügen.
- **Tablet (iPad im Querformat): die Optionen eines Sensors öffnen als Fenster und scrollen.** Unter 1300 px Breite liegt das Blatt nicht mehr über der Sensortabelle (der Tabellenkopf verdeckte seinen Titel). Es öffnet wie auf dem Handy als Fenster in der Mitte mit eigenem Scrollen und dem Knopf "Fertig". Auf breiten Bildschirmen bleibt das Blatt neben der Tabelle, ist aber nie höher als der sichtbare Bereich: der Kopf steht fest, die Optionen scrollen darin.
- **Die Kachel "Einstellungen pro Modus" ist nur so breit wie nötig**.
- Alarmtöne in den Listen ausserhalb des Alarmablaufs, die früher mit "Rückgängig" aus gespeichert wurden, behalten diesen Wert; im Schritt lässt er sich einschalten.

## [1.25.1] - 2026-11-12

Nicht veröffentlicht; enthalten in 1.27.0.

Einheitliche Benennung der Aktionen der Push-Meldung.

### Geändert

- **Benachrichtigungen › "Scharfschalten nicht möglich": die beiden Knöpfe heissen wie die anderen Aktionen der Push-Meldung.** Aus Knopf "Erneut versuchen" und Knopf "Trotzdem scharf schalten" wird Aktion "Erneut versuchen" und Aktion "Trotzdem scharf schalten", und ihre Beschreibung beginnt mit "Knopf unter der Meldung:", wie bei "Öffnen", "Quittieren" und "Deaktivieren".

## [1.25.0] - 2026-11-12

Das Abzeichen im Easter Egg ist ein massiver 3D-Körper.

### Geändert

- **Easter Egg: das Abzeichen ist dick, wie ein echtes Abzeichen.** Das Schild besteht aus vielen Ebenen in der Tiefe, hat beim Drehen sichtbare Dicke und sieht nicht mehr aus wie Papier. Vorder- und Rückseite haben einen runden Wulst mit Glanzlicht, die Seitenwand ist ein dunklerer Ton derselben Farben, und am Boden liegt ein weicher Schatten. Das Licht kommt von links oben: Die Helligkeit jeder Fläche folgt der Drehung, und ein Glanzstreifen läuft über die Vorderseite. Die Farben bleiben wie bisher.

## [1.24.0] - 2026-11-12

Nicht veröffentlicht; enthalten in 1.25.0.

Schritte ziehen: die Seite scrollt mit.

### Hinzugefügt

- **Die Seite scrollt beim Ziehen mit.** Hält man einen Schritt nahe am oberen oder unteren Rand des sichtbaren Bereichs (unter den festen Reitern, über der Leiste mit "Speichern"), scrollt die Seite von selbst, umso schneller, je näher am Rand. So erreicht man auch eine weit entfernte Liste in einem langen Ablauf. Bisher funktionierte das Scrollen am Rand im Panel nicht.
- **Eine Liste nimmt den Schritt auch an, wenn man ihn nur auf eine ihrer Aktionen zieht** oder knapp daneben (bis 48 px), nicht nur auf das Plus. Eine leere Liste gilt samt ihrem Plus.
- **Eine Liste, die den Schritt nicht aufnimmt, leuchtet rot.** Zum Beispiel die Sirene über "Eingangsverzögerung läuft": nichts wird verschoben, und man sieht, warum.

## [1.23.0] - 2026-11-12

Symbole in allen Auswahlknöpfen der Ansicht.

### Geändert

- **"Ansicht": jeder Auswahlknopf hat ein Symbol.** Im Fenster "Ansicht" der Sensorliste tragen "Liste" und "Karten" dieselben Symbole wie der Umschalter in der Werkzeugleiste, "Bereich", "Sensorart", "Anlage" und "Keine" (Gruppieren) sowie "Aufsteigend" und "Absteigend" je ein eigenes. Am Computer stehen die vier Gruppierknöpfe jetzt wie auf dem Handy in zwei Zeilen, damit nichts abgeschnitten wird.

## [1.22.0] - 2026-11-12

Nicht veröffentlicht; enthalten in 1.23.0.

Schritte per Ziehen zwischen den Listen verschieben.

### Hinzugefügt

- **Einen Schritt in eine andere Liste ziehen.** Auf der Seite "Aktionen" lässt sich ein Schritt am Griff jetzt auch auf eine andere Liste ziehen, auch auf eine leere (auf ihr Plus oder ihre Fläche). Die Liste leuchtet mit gestricheltem Rahmen auf, und beim Loslassen springt der Schritt dorthin. Das geht zwischen "Scharfschalten beginnt", "Anlage scharf geschaltet", "Eingangsverzögerung läuft", "Alarm beginnt" und "Nach dem Quittieren", aber nur in Listen, die diese Art von Schritt aufnehmen: die Sirene (Alarmton) geht nicht in eine Verzögerung, ein Voralarm nicht in "Scharfschalten beginnt", eine Meldung nur in den Alarmablauf.
- **Der Schritt wird für die neue Liste umgerechnet.** Ein Aktivierungston oder Voralarm, den man in eine Verzögerung zieht, folgt dieser Verzögerung (Schalter an, wie ein neuer Schritt dort); wieder herausgezogen hat er seine feste Dauer. Nach dem Quittieren kehrt nichts mehr zurück, wie bisher.
- **Tastatur statt Ziehen.** Pfeil nach oben beim ersten oder Pfeil nach unten beim letzten Schritt einer Liste verschiebt ihn in die nächste Liste, die ihn aufnimmt; der Fokus folgt.
## [1.21.0] - 2026-11-12

Nicht veröffentlicht; enthalten in 1.22.0.

Die Ladeanimation ignoriert "Bewegung reduzieren".

### Geändert

- **Ladeanimation der Grafiken: "Bewegung reduzieren" gilt nicht mehr.** Die drei kreisenden Punkte bewegen sich auch dann, wenn die Systemeinstellung "Bewegung reduzieren" an ist (Wunsch des Nutzers). Vorher pulsierten sie in diesem Fall nur sanft.

## [1.20.0] - 2026-11-12

Eine kleine Überraschung in der Kopfzeile.

### Hinzugefügt

- **Easter Egg: Dreifachklick aufs Logo.** Tippt man das Logo oben links dreimal rasch hintereinander an, zoomt es in die Bildmitte und wird zum Pop-up: Das Schild dreht sich um seine Achse, ein Lichtkegel kreist wie bei einer Sirenenleuchte, und das "A" pulsiert. Darunter steht die installierte Version. Ein Tipp irgendwohin oder Escape schliesst es. Auf dem Handy füllt es den ganzen Bildschirm. Die Animation läuft auch, wenn die Systemeinstellung "Bewegung reduzieren" an ist (Wunsch des Nutzers).

## [1.19.0] - 2026-11-12

Aktionen während der Ausgangs- und der Eingangsverzögerung.

### Hinzugefügt

- **Aktionen, solange die Ausgangsverzögerung läuft.** Die Aktionen-Seite hat vor "Anlage scharf geschaltet" einen neuen festen Punkt "Scharfschalten beginnt". Was du dort ablegst, startet, sobald jemand die Anlage scharf schaltet, zum Beispiel ein Aktivierungston, der alle zum Gehen auffordert. Ist die Anlage scharf, enden die Aktionen, ein laufender Ton verstummt, und die Schritte von "Anlage scharf geschaltet" folgen. Deaktivieren stoppt sie sofort.
- **Aktionen, solange die Eingangsverzögerung läuft.** Ein neuer fester Punkt "Eingangsverzögerung läuft" vor "Alarm beginnt": Schritte, die laufen, solange die Zeit zum Deaktivieren läuft, zum Beispiel ein Voralarm. Sie enden, wenn der Alarm beginnt (die Alarmaktionen übernehmen) oder die Anlage deaktiviert wird.
- **Ein Ton, der der Verzögerung folgt.** Bei Aktivierungston und Voralarm in diesen beiden Listen gibt es den Schalter "Solange die Ausgangsverzögerung läuft" (bzw. "Eingangsverzögerung"), bei neuen Schritten an. Der Ton dauert dann genau so lange wie die Verzögerung, die gerade läuft: der Wert des Modus, oder, hat der Sensor, der sie gestartet hat, eine eigene Eingangsverzögerung, deren Wert. Er folgt der Einstellung der Anlage; die feste Dauer gilt nur, wenn der Schalter aus ist. Die Karte des Schritts zeigt statt der Sekunden eine blaue Pille.
- **Zwei Kapitel.** Die Seite ist in "Beim Scharfschalten" und "Bei einem Alarm" gegliedert, die Punkte in der Reihenfolge der Zeit: Scharfschalten beginnt, scharf, Eingangsverzögerung läuft, Alarm beginnt, Alarm endet. Im Reiter "Immer aktiv" gibt es keines von beiden.
- **Nur wo es die Verzögerung gibt.** "Scharfschalten beginnt" steht nur in einem Modus, dessen Ausgangsverzögerung grösser als 0 ist, und "Eingangsverzögerung läuft" nur dort, wo eine Eingangsverzögerung laufen kann (ein Eingangssensor in der Zone, mit einer Verzögerung über 0). Gespeicherte Schritte bleiben erhalten.
- **Auch bei "Aktionen übernehmen von" und in der Sicherung.**

### Geändert

- **Der Alarm wartet nie auf diese Aktionen.** Ein Gerät, das während einer Verzögerung hängt oder scheitert, hält nichts auf: die Alarmaktionen starten in dem Moment, in dem der Alarm beginnt, das Ende der Aktionen der Verzögerung wird höchstens 3 Sekunden abgewartet. Ein Neuladen oder ein Neustart mitten in einer Verzögerung setzt nur die Töne für die Restzeit fort; ein Gerät wird nicht ein zweites Mal geschaltet.

## [1.18.1] - 2026-11-12

Der Testknopf eines Schritts wird zum Stopp-Knopf.

### Geändert

- **Aktionen: der Test eines Schritts wird beim Schritt gestoppt.** Testest du einen einzelnen Schritt, wird sein Play-Knopf zum Stopp-Knopf, und du beendest den Test genau dort. Der Knopf in der Fusszeile bleibt bei einem solchen Test gesperrt: er gehört zum Test des ganzen Ablaufs und ist während dieses Tests der Stopp-Knopf.

## [1.18.0] - 2026-11-12

"Scharfschalten nicht möglich" mit Knöpfen: erneut versuchen oder trotzdem scharf schalten.

### Hinzugefügt

- **Knöpfe in der Meldung "Scharfschalten nicht möglich".** Verhindert ein offener Sensor das Scharfschalten, trägt die Push-Meldung jetzt zwei Knöpfe. "Erneut versuchen" schaltet denselben Modus noch einmal scharf, zum Beispiel nachdem du das Fenster geschlossen hast; ist es noch offen, kommt die Meldung erneut. "Trotzdem scharf schalten" schaltet scharf, obwohl Sensoren offen sind: sie werden bis zum Deaktivieren übergangen und lösen keinen Alarm aus (angezeigt als übergangen wie mit der Option "Beim Scharfschalten umgehen"); alle anderen Sensoren werden überwacht.
- **Sicher gebaut.** Die Knöpfe gelten eine Stunde und nur, solange die Anlage deaktiviert ist; wurde sie scharf geschaltet (gleich auf welchem Weg), ist eine ältere Meldung verbraucht. Nur das Handy eines Empfängers dieser Meldung kann sie drücken. Scharf geschaltet wird der Modus, der gescheitert ist, mit seiner Ausgangsverzögerung. Ein Code ist nicht nötig, auch wenn die Anlage zum Scharfschalten einen verlangt.
- **Jeder Knopf lässt sich abschalten** unter Konfiguration › Meldungen › "Scharfschalten nicht möglich". Beide sind standardmässig an.

## [1.17.12] - 2026-11-12

Der orange Punkt verschwindet nach dem Speichern, und die Modi sind Schalter.

### Geändert

- **Anlage: je Modus ein Schalter.** Unter Konfiguration › Anlage sind die Modi Anwesend, Abwesend, Nacht und "Immer aktiv" keine Pillen mehr, sondern Zeilen wie die übrigen Einstellungen: Schalter links, Symbol, Name und eine kurze Beschreibung.

### Behoben

- **Anlage: "1 Änderung" und der orange Punkt blieben nach dem Speichern stehen.** Wer die Ausgangs- oder die Eingangsverzögerung änderte, während ein Modus abgeschaltet war (zum Beispiel Nacht), sah gleich nach dem Speichern wieder "1 Änderung", und erneutes Speichern half nicht. Das Panel speichert die Zeiten aller Modi, auch die eines abgeschalteten (er behält seine Werte), der Server meldete die Werte eines solchen Modus aber nicht zurück; das Panel hielt den gespeicherten Stand für geändert. Der Server meldet jetzt die Zeiten aller Modi. Die anderen Reiter speichern und lesen gleich zurück (mit Tests geprüft).

## [1.17.11] - 2026-11-11

Die Grafiken für Empfang und Batterie bleiben nicht mehr leer.

### Behoben

- **Sensoransicht: "In diesem Zeitraum gibt es noch keine Werte", obwohl es einen Wert gab.** Der Verlauf von Home Assistant kennt nur Wechsel. Änderte sich der Empfang (oder der Batteriestand) im gewählten Zeitraum nicht, gab es nur den Stand am Anfang, also einen einzigen Punkt, und statt der Grafik stand der Hinweis da, obwohl direkt darüber aktueller Wert, Mittel und schwächster Wert standen. Die Linie läuft jetzt bis jetzt und endet mit dem aktuellen Wert; ein gleichbleibender Wert ist eine waagrechte Linie. Liefert die Statistik von Home Assistant weniger als zwei Werte, wird zusätzlich der Verlauf gefragt.

## [1.17.10] - 2026-11-11

Fenster öffnen, ohne dass das Suchfeld aufspringt.

### Behoben

- **Aktionen: das Suchfeld geht nicht mehr von selbst auf.** Beim Öffnen eines Schritts setzte der Browser die Schreibmarke ins erste Feld des Fensters. Bei "Gerät schalten", Alarmton, Voralarm und Aktivierungston ist das die Suche nach Geräten oder Medienplayern: die Vorschlagsliste klappte auf, und auf dem Handy kam die Tastatur, obwohl du den Schritt nur ansehen wolltest. Ein Fenster öffnet jetzt ruhig; die Liste erscheint, sobald du ins Suchfeld tippst. Das gilt auch für "Sensoren hinzufügen" und den Schritt "Warten". Fenster, die bewusst im Feld starten (Umbenennen, Code), tun das weiterhin.

## [1.17.9] - 2026-11-11

Das Protokoll öffnet mit zugeklappten Alarmen.

### Geändert

- **Protokoll: auch der neueste Alarm ist zugeklappt.** Bisher war der neueste Alarm beim Öffnen des Protokolls immer aufgeklappt, und die Liste begann mit seiner langen Zeitachse. Jetzt ist jeder beendete Alarm zugeklappt, ein Tipp klappt ihn auf. Zwei Fälle bleiben von selbst offen: ein Alarm, der noch läuft, und der neueste Alarm nach einem Tipp auf die Alarmmeldung.

## [1.17.8] - 2026-11-11

Jeder Schalter links, sein Text gleich daneben, im ganzen Panel.

### Geändert

- **Schalter stehen überall links.** Was 1.17.7 für die Meldungen gemacht hat, gilt jetzt im ganzen Panel: im Sensor-Blatt, im Schritt-Editor der Aktionen ("Lautstärke setzen", "Bis die Alarmanlage deaktiviert wird", "Rückgängig", "Warten, bis die Aktion beendet ist", die Knöpfe der Push-Meldung), bei "Alarm endet", in den Voreinstellungen, im Fenster "Ansicht" und beim Umbenennen steht jeder Schalter links und sein Text gleich daneben und wächst nach rechts. Bisher standen die Schalter am rechten Rand, auf einem breiten Bildschirm weit weg von ihrem Text.
- **Zeitplan:** Der Schalter einer Zeit steht vorn in seiner Zeile. Auf dem Handy ist die Zeile aufgeräumter: Schalter, Uhrzeit und Papierkorb in der ersten Zeile, darunter die Aktion in voller Breite, dann die Wochentage; die Aktion wird nicht mehr abgeschnitten.
- **Schritt-Editor:** Eine Zeile mit Schalter hat mehr Luft zu dem, was über ihr steht, und zu ihrem Regler.

## [1.17.7] - 2026-11-11

Meldungen: jeder Schalter links, sein Text wächst nach rechts.

### Geändert

- **Meldungen: die Schalter stehen links.** In Konfiguration › Meldungen steht jeder Schalter (die Meldungsart selbst, "Kritisch", "Zusätzlich als Benachrichtigung in Home Assistant stehen lassen") links vom Text, und der Text wächst nach rechts, am Computer und auf dem Handy. Bisher standen sie am rechten Rand, auf einem breiten Bildschirm weit vom Text entfernt und auf dem Handy an merkwürdigen Stellen umgebrochen, sodass nicht klar war, welcher Schalter zu welcher Option gehört.

## [1.17.6] - 2026-11-11

"Einstellungen pro Modus" springt nicht mehr zurück.

### Behoben

- **Aktionen: "Einstellungen pro Modus" sprang nach 10 bis 20 Sekunden zurück auf "aus".** Wer den Schalter einschaltete und noch nichts anderes geändert hatte, dessen Entwurf hielt das Panel bei der nächsten regelmässigen Aktualisierung für unverändert und verwarf ihn; der Schalter fiel auf "aus" zurück. Der Schalter bleibt jetzt so, wie du ihn gesetzt hast, bis du speicherst, abbrichst oder die Seite verlässt.

## [1.17.5] - 2026-11-11

Der Modus in den Titeln des Ablaufs.

### Geändert

- **Aktionen: der Modus steht hinter den festen Punkten.** Mit eingeschaltetem "Einstellungen pro Modus" sagen die drei festen Punkte jetzt, welchen Ablauf du gerade siehst: "Anlage scharf geschaltet (Anwesend)", "Alarm beginnt (Anwesend)" und "Alarm endet (quittiert) (Anwesend)", ebenso für Abwesend, Nacht und Immer aktiv. So siehst du es auch nach dem Hinunterscrollen, wenn die Reiter nicht mehr im Bild sind. Bei ausgeschaltetem Schalter bleiben die Titel wie bisher.

## [1.17.4] - 2026-11-11

Besser zu treffen: die Knöpfe der Alarmschritte.

### Geändert

- **Aktionen: grössere Knöpfe mit Umrandung.** Testen, Bearbeiten und Löschen eines Schritts sind jetzt richtige Knöpfe mit Umrandung, mindestens 44 Pixel gross und mit mehr Abstand untereinander (auf dem Handy noch mehr), damit man sie mit dem Finger gut trifft. Löschen ist rot dargestellt.

## [1.17.3] - 2026-11-11

Mehr Abstand zwischen den Lautstärke-Reglern der Medienplayer.

### Geändert

- **Lautstärke je Medienplayer: mehr Luft.** Mit "Je Medienplayer einzeln" haben die Regler jetzt einen deutlichen Abstand zum Schalter darüber, untereinander und zwischen dem Namen des Lautsprechers und seinem Regler. Bisher standen sie eng untereinander.

## [1.17.2] - 2026-11-11

Die Reiter des Protokolls ohne Zahlen.

### Geändert

- **Protokoll: keine Zahlen in den Reitern.** "Alarme" und "Alle Ereignisse" zeigen nicht mehr die Anzahl der Einträge im gewählten Zeitraum; die Listen zeigen sie ohnehin.

## [1.17.1] - 2026-11-11

Badges oben im README; die Änderungen aus 1.17.0 (nicht separat veröffentlicht) sind enthalten.

### Geändert

- **README:** Ganz oben stehen jetzt Badges mit der Version, dem Stand der Tests und der Prüfungen von HACS und hassfest, der Anzahl Downloads und der Lizenz.
- **README:** Der Hinweis "Status: stabil (1.0.0)" ist entfernt.

## [1.17.0] - 2026-11-11

Töne spielen am Stück statt abgehackt.

### Geändert

- **Ein Ton spielt für seine ganze Dauer am Stück.** Bisher startete die Anlage die kurze Tondatei (1 bis 4 Sekunden) auf den Lautsprechern immer wieder neu. Jeder Neustart braucht auf einem Medienplayer einen Moment und schneidet den laufenden Ton ab: es klang abgehackt, als wäre die Datei zu kurz. Jetzt bekommt der Lautsprecher eine einzige Datei in der eingestellten Länge und wird nur einmal gestartet. Das gilt für alle Töne: Alarmton, Voralarm und Aktivierungston.
- **Weicher Anfang, weiches Ende.** Jeder Ton wird am Anfang kurz ein- und am Ende ausgeblendet, statt hart einzusetzen und abzubrechen.
- **Durchgehende Töne ohne Naht.** Sirene, Zweiton und Jaulton sind neu so berechnet, dass eine Wiederholung ohne Sprung und ohne Einbruch an die nächste anschliesst.
- **Sehr lange Töne** (über 3 Minuten und "bis zum Deaktivieren") bestehen aus Stücken von 3 Minuten; der Neustart dazwischen fällt in die ausgeblendete Stelle.

## [1.16.0] - 2026-11-11

Lautstärke je Medienplayer, und zwei Fehler beim Speichern der Aktionen.

### Hinzugefügt

- **Lautstärke je Medienplayer.** Bei Alarmton, Voralarm und Aktivierungston gibt es mit mehr als einem Medienplayer den Schalter "Je Medienplayer einzeln": dann hat jeder Lautsprecher seinen eigenen Regler, zum Beispiel leiser im Schlafzimmer. Ohne den Schalter gilt wie bisher ein Wert für alle. Die Karte des Schritts zeigt dann die Spanne ("30–70 %").

### Behoben

- **Aktionen: "Änderungen" nach dem Speichern oder Testen, obwohl nichts offen war.** Home Assistant legt einen gespeicherten Ablauf etwas anders ab, als das Panel ihn schickt (Vorgaben ergänzt, Felder in anderer Reihenfolge). Sobald das Panel die Daten neu lud, etwa nach dem Speichern oder nach einem Test, hielt es den Ablauf für geändert: unten stand "3 Änderungen", und "Speichern" war wieder aktiv. Das Panel vergleicht jetzt den Inhalt statt der Schreibweise.
- **Die Ladeanzeige drehte nach dem Speichern bis zu 25 Sekunden.** Wer in diesem Zustand noch einmal speicherte, speicherte denselben Stand. Home Assistant lädt die Anlage dann nicht neu, das Panel wartete aber auf diesen Neustart. Der Server sagt dem Panel jetzt, ob die Anlage neu lädt; ohne Neustart gibt es keine Ladeanzeige. Das gilt auch für Sensoren und Anlage.

## [1.15.0] - 2026-11-11

Drei Arten von Tönen mit eigenen Klängen: Alarmton, Voralarm und Aktivierungston.

### Hinzugefügt

- **Voralarm.** Eine neue Schrittart im Ablauf des Alarms: ein leiser Warnton auf Lautsprechern, bevor der Alarmton einsetzt. Standard sind 20 Sekunden bei 30 % Lautstärke; der Ablauf wartet auf sein Ende, danach folgt der nächste Schritt (zum Beispiel der Alarmton). Deaktivieren stoppt ihn sofort, der Alarmton setzt dann nicht mehr ein.
- **Eigene Klänge je Art.** Jede Art bietet ihre eigenen Töne an, alle zum Probehören:
  - **Alarmton:** Sirene, Alarm-Piepen, Hupe und neu Zweiton hoch-tief und Jaulton.
  - **Voralarm:** Gong, Warnung (bisher Alarmtöne) und neu langsames Piepsen, pulsierender Ton, ansteigender Ton.
  - **Aktivierungston:** Piepsen, Doppelpiep, sanfter Ton (dezent), Glocke, Dreiklang aufsteigend (freundlich), Bestätigung (zwei Töne), Ticken (sehr dezent).

### Geändert

- **Einheitliche Begriffe: Alarmton, Voralarm, Aktivierungston.** Der Schritt heisst "Alarmton" (bisher "Alarmton abspielen"), und der Knopf der Push-Meldung heisst "Alarmton stumm" (bisher "Sirene stumm"): nicht jeder hat eine Sirene, und der Knopf meint den Ton des Alarms. Auch die Einstellung dazu und der Eintrag im Protokoll heissen so.
- **Der Aktivierungston spielt nur ganze Wiederholungen.** Ein Ton von 1 Sekunde erklingt in 3 Sekunden dreimal, eine Melodie von 2 Sekunden einmal: sie wird nie mittendrin abgeschnitten. Seine Auswahl zeigt nur noch die eigenen Töne.
- **Früher gewählte Klänge bleiben gültig.** Ein Alarmton mit Gong oder Warnung spielt weiter wie bisher und bleibt im Schritt wählbar, solange er eingestellt ist.

## [1.14.0] - 2026-11-11

Aktionen beim Scharfschalten mit einem Aktivierungston, und besser lesbare Texte auf dem Handy.

### Hinzugefügt

- **Aktionen beim Scharfschalten.** Bei den Alarmaktionen steht ganz oben der neue feste Punkt "Anlage scharf geschaltet" mit einem Plus. Was du dort ablegst, läuft, sobald die Anlage scharf ist (nach der Ausgangsverzögerung), je Modus wie die Alarmaktionen; im Reiter "Immer aktiv" gibt es den Punkt nicht. Die Schritte laufen nicht nach einem quittierten Alarm (die Anlage war durchgehend scharf) und nicht beim Start von Home Assistant. Deaktivieren stoppt sie sofort, ein Alarm hat Vorrang.
- **Aktivierungston.** Eine eigene Schrittart neben dem Alarmton: ein kurzer Ton auf Lautsprechern, standardmässig ein Piepsen von 3 Sekunden; Ton, Lautstärke und Dauer (bis 5 Minuten) stellst du ein, mit Probehören. Er läuft nie "bis zum Deaktivieren" und stellt nichts zurück, damit er von der Sirene zu unterscheiden ist. Verfügbar beim Scharfschalten und nach dem Quittieren; beim Alarm bleibt es beim Alarmton.

### Geändert

- **Die festen Punkte des Ablaufs sind grösser.** "Anlage scharf geschaltet", "Alarm beginnt" und "Alarm endet (quittiert)" tragen ein grösseres Symbol und kräftigere Schrift: scharf mit rotem Schild, der Alarm in vollem Rot, das Ende grün.
- **Handy: Beschreibungen in lesbarer Grösse.** Hinweise und Beschreibungen sind auf dem Handy durchgängig grösser (14.5 statt rund 12 Pixel).

### Behoben

- **Die Schrift wurde beim Aufklappen eines Alarms grösser.** Auf dem iPhone vergrösserte die Automatik des Browsers einzelne Textblöcke, sobald die Seite länger wurde: derselbe Hinweis im Protokoll war einmal klein und einmal gross. Die Automatik ist abgeschaltet, die Grösse ist jetzt immer dieselbe.

## [1.13.3] - 2026-11-11

### Geändert

- **Derselbe Aufbau in Protokoll und Konfiguration.** Zuoberst steht die Hauptwahl (Übersicht, Protokoll, Konfiguration), direkt darunter an derselben Stelle die zweite Zeile mit den Reitern des Bereichs. Im Protokoll stehen dort jetzt "Alarme" und "Alle Ereignisse" (vorher unter Zeitraum und Anlage); Zeitraum und Anlage folgen darunter.
- **Symbole auf jeder Ebene.** Auch die zweite Zeile trägt Symbole, am Computer wie auf dem Handy, links vom Text: Sensoren, Aktionen, Benachrichtigungen, Anlage sowie Alarme und Alle Ereignisse. Auf dem Handy richten sich die Breiten dieser Reiter nach ihrem Inhalt, damit alle vier mit Symbol Platz haben.
- **README:** alle Bildschirmfotos neu erzeugt (Reiter mit Symbolen, Protokoll mit zwei Reitern).

## [1.13.2] - 2026-11-11

### Geändert

- **Ladeanzeige in Sensoransicht und Protokoll.** Wo eine Grafik lädt, steht jetzt dieselbe Ladeanzeige wie im ganzen Panel (drei kreisende Punkte in der Farbe des Panels), mitten in der Fläche der Grafik und etwas kleiner; die Textzeile "Verlauf wird geladen …" entfällt. Beim Wechsel des Zeitraums bleiben Kennzahlen, Grafik und Liste gedimmt stehen, bis die neuen Daten da sind: nichts springt. Das Protokoll zeigt sie beim ersten Laden statt eines leeren Reiters.

## [1.13.1] - 2026-11-11

### Geändert

- **Hauptreiter mit Symbol auch am Computer.** "Übersicht", "Protokoll" und "Konfiguration" tragen am Computer dasselbe Symbol wie auf dem Handy, links vom Text.

## [1.13.0] - 2026-11-11

Das Protokoll mit zwei Reitern, ein Jahr Aufbewahrung und das Löschen einzelner Alarme.

### Hinzugefügt

- **Protokoll mit zwei Reitern.** "Alarme" (gewählt) und "Alle Ereignisse" stehen jetzt nebeneinander statt untereinander, jeder mit der Anzahl im gewählten Zeitraum. Vorher standen die Ereignisse unter den Alarmen und rutschten mit jedem Alarm weiter nach unten. Zeitraum und Anlage gelten für beide Reiter, die Filter der Ereignisse stehen im Reiter "Alle Ereignisse". Die Reiter stehen im festen Teil oben und sind beim Scrollen immer erreichbar.
- **Einen Alarm löschen.** Ein geöffneter Alarm hat unten den Knopf "Alarm löschen" mit Papierkorb. Erst nach einer Rückfrage wird die Aufzeichnung entfernt; die Einträge unter "Alle Ereignisse" bleiben. Ein laufender Alarm lässt sich nicht löschen.
- **"Weitere anzeigen".** Lange Listen zeigen zuerst 30 Alarme oder 200 Ereignisse und holen mit einem Knopf die nächsten. Vorher endete die Liste der Ereignisse mit einem Hinweis auf den Export.

### Geändert

- **Aufbewahrung: ein Jahr.** Alarme und Ereignisse bleiben jetzt ein Jahr und werden danach verworfen. Bisher blieben die letzten 30 Alarme und die letzten 1000 Ereignisse je Anlage, gleich wie alt: in einem lebhaften Haushalt reichten 1000 Ereignisse nur für wenige Monate. Die Anzahl ist nur noch eine Obergrenze, damit die Ablage nicht unbegrenzt wächst (200 Alarme und 5000 Ereignisse je Anlage).

## [1.12.0] - 2026-11-11

Du wählst, wie deine Sensoren heissen: "Gerät - Sensor" oder nur der Name des Sensors.

### Hinzugefügt

- **Namen der Sensoren wählbar.** In der Ansicht der Übersicht gibt es den Schalter "Gerätename vor dem Sensornamen". An (Standard): der Name setzt sich aus Gerät und Sensor zusammen, mit Bindestrich getrennt, zum Beispiel "Hue Motion Keller - Bewegung". So ist jeder Sensor eindeutig, auch wenn mehrere von sich aus gleich heissen. Aus: nur der Name des Sensors ("Bewegung", oder der Name, den du der Entität selbst gegeben hast). Anders als der Rest der Ansicht gilt die Wahl überall, wo ein Sensor genannt wird (Listen, Sensoransicht, Protokoll, Push-Meldungen), und auf allen Geräten; sie steht auch in der Sicherung.

### Geändert

- **Eine Regel statt einer Vermutung.** 1.11.0 nahm den eigenen Namen allein, wenn du ihn der Entität selbst gegeben hattest, und sonst den Anzeigenamen von Home Assistant. Das entscheidet jetzt dein Schalter. Steht der Name des Geräts schon im Namen des Sensors, wird er nicht noch einmal davorgesetzt; die Hauptentität eines Geräts heisst wie das Gerät; Sensoren älterer Integrationen, die ihren vollen Namen selbst tragen, bleiben unverändert.

## [1.11.0] - 2026-11-11

Der Alarm im Rot der scharfen Anlage, eine Kachel, die sagt, wer scharf geschaltet und was ausgelöst hat, und ein aufgeräumtes Protokoll.

### Hinzugefügt

- **Attribute `armed_at` und `armed_by`** der Anlage: seit wann sie scharf ist und wer sie scharf geschaltet hat. Sie bleiben während Eingangsverzögerung und Alarm und nach dem Quittieren stehen (die Anlage war durchgehend scharf) und überstehen einen Neustart; Deaktivieren löscht sie.
- **README:** die Stärken stehen am Anfang (keine Automationen nötig, Push-Meldungen kommen von selbst, alles grafisch einstellbar), neue Abschnitte mit Bild für die Sensoransicht und den Alarm, alle Bildschirmfotos neu erzeugt.

### Geändert

- **Der Alarm im selben Rot wie "scharf".** Das Alarmband war eine flache Fläche in der Fehlerfarbe und stand im dunklen Design blass neben den übrigen Rottönen. Es hat jetzt denselben Verlauf und denselben roten Rand wie die scharfe Kachel. Die Kachel der Anlage bleibt im Alarm rot (am kräftigsten); vorher verlor sie ihr Rot genau dann. Zwischen Band und Kachel steht ein Abstand.
- **Die Kachel sagt im Alarm, was ausgelöst hat und wer scharf geschaltet hat.** Unter "Alarm" stand "seit 07:16 · Leo", als hätte Leo den Alarm ausgelöst. Jetzt steht dort "seit 07:16" mit dem Sensor, der ausgelöst hat, und in einer eigenen Zeile "Abwesend scharf seit 06:50 · Leo". Dasselbe gilt in der Eingangsverzögerung.
- **Protokoll: ein laufender Alarm aktualisiert sich jede Sekunde.** Dauer und Balken laufen gleichmässig hoch statt alle 5 Sekunden zu springen. Ohne laufenden Alarm bleibt es bei 5 Sekunden.
- **Protokoll auf dem Handy: "von" und "bis" nebeneinander.** Bei "Zeitraum wählen" steht die Auswahl in der ersten Zeile, die beiden Datumsfelder stehen gleich breit darunter (vorher das eine schmal neben der Auswahl, das andere breit darunter).

### Behoben

- **Protokoll: die Verbindung der Schritte läuft nie mehr durch ein Symbol.** In der Liste eines Alarms lief eine durchgehende Linie hinter den Symbolen durch und schien durch deren halb durchsichtige Fläche. Jede Zeile zeichnet jetzt ein Stück über und eines unter ihrem Symbol, beide enden kurz davor (wie bei den Alarmaktionen).
- **Sensornamen: nicht umbenannte Sensoren behalten den Namen ihres Geräts.** Seit 1.10.2 hiess ein Sensor, den du nicht selbst benannt hast, nur noch wie seine Entität in der Integration, also zum Beispiel jeder Bewegungsmelder "Bewegung": in der Liste, im Protokoll und in der Alarmmeldung ("Alarm: Bewegung") war nicht mehr zu erkennen, welcher gemeint ist. Der eigene Name steht jetzt nur dann allein, wenn du ihn der Entität selbst gegeben hast ("Wohnzimmer Belegung"); sonst bleibt der Name des Geräts davor ("Hue Motion Keller Bewegung").

## [1.10.2] - 2026-11-11

### Behoben

- **Ein Name für jeden Sensor, überall.** Home Assistant setzt den Anzeigenamen einer Entität aus dem Namen des Geräts und ihrem eigenen Namen zusammen. Wer das Gerät umbenannt hat, bekam in jeder Liste einen langen Namen wie "Aqara FP400 Anwesenheitssensor Wohnzimmer Wohnzimmer Belegung". Das Panel und alle Meldungen (Alarm, Eingangsverzögerung, Stiller Alarm, nicht erreichbar, Batterie, Scharfschalten nicht möglich) verwenden jetzt nur den eigenen Namen der Entität ("Wohnzimmer Belegung"); die Hauptentität eines Geräts, die keinen eigenen Namen hat, heisst wie das Gerät. Entitäten, die ihren vollen Namen selbst tragen, behalten ihn. Der Name des Geräts bleibt wie bisher sichtbar (Sensoransicht, Kachel "Gerät"). Eine Regel für Server und Panel (`devices.display_name`), damit der Name in Liste, Blatt, Protokoll und Push-Meldung gleich ist.

## [1.10.1] - 2026-11-10

### Behoben

- **Die Alarmanlage lädt auch, wenn sich das Panel nicht anmelden lässt.** Scheiterte die Anmeldung des Seitenpanels (zum Beispiel "Cannot register a resource into frozen router", wenn der Webserver schon eingefroren ist), lud die ganze Alarmanlage nicht. Das Panel ist Bequemlichkeit, die Alarmanlage nicht: Der Fehler wird jetzt als Fehler protokolliert, und die Anlage läuft ohne Panel weiter, scharf und alarmierend.

## [1.10.0] - 2026-11-10

Aktionen nach dem Quittieren, und Schritte, die standardmässig weiterlaufen.

### Hinzugefügt

- **Aktionen nach dem Quittieren.** Unter "Alarm endet (quittiert)" und der Meldung dazu steht jetzt ein weiteres Plus: Schritte, die laufen, sobald der Alarm vorbei ist, ob jemand quittiert oder die Anlage deaktiviert hat, zum Beispiel die Storen wieder schliessen oder das Licht ausschalten. Sie starten erst, wenn die Alarmaktionen gestoppt und die Geräte zurückgekehrt sind ("Rückgängig"), jeder Modus hat seine eigene Liste wie die Alarmaktionen, und "Aktionen übernehmen von" nimmt sie mit. Möglich sind Gerät, Ton mit Dauer, Warten, Szene und eigene Aktion; eine Alarmmeldung, Quittieren und "Rückgängig" gibt es hier nicht, weil nichts mehr folgt, das etwas zurücknehmen könnte. Ein neuer Alarm hat immer Vorrang: er bricht sie ab und startet sofort seine eigenen Aktionen.

### Geändert

- **Schritte laufen standardmässig weiter.** Bisher wartete ein Ablauf auf das Ende jedes Schritts, ausser "Nicht abwarten" war eingeschaltet. Das ist jetzt umgekehrt: jeder Schritt, der etwas ausführt (Gerät, Ton, Szene, eigene Aktion), startet den nächsten sofort, die Aktionen laufen so schnell wie möglich nacheinander durch; niemand muss auf das Ende einer Sirene warten. Soll der nächste Schritt erst starten, wenn dieser fertig ist, schaltest du im Schritt "Warten, bis die Aktion beendet ist" ein; er trägt dann eine Pille mit diesem Text. "Warten" wartet weiterhin, und auf einen Ton "bis zum Deaktivieren" lässt sich nicht warten.
- **Bestehende Abläufe verhalten sich wie bisher.** Schritte aus früheren Versionen, die gewartet haben, warten weiter und zeigen jetzt die Pille; Schritte, die nebenher liefen, tun das weiterhin und tragen keine Marke mehr. Ändern kannst du es im Schritt.
- **Alle Verbindungen im Ablauf sehen gleich aus.** Die gestrichelte blaue Linie nach einem Schritt, der nebenher lief, ist weg, ebenso der Schalter an der Karte: ob der Ablauf wartet, sagt die Pille auf dem Schritt.
- **"Alarm endet (quittiert)".** Die Marke am Ende des Ablaufs sagt jetzt, was sie meint; die Texte ihrer Meldung nennen Quittieren und Deaktivieren.
- **Handy: der Abstand unter der Reiterleiste bleibt beim Scrollen.** Unter der Leiste mit Sensoren, Aktionen, Meldungen und Anlage steht beim Scrollen immer derselbe Abstand wie über ihr. Bisher schob sich der Tabellenkopf ohne Abstand an die Leiste, es sah aus, als würden beide zusammenschmelzen.

## [1.9.0] - 2026-11-10

Eine Sensoransicht: einen Sensor der Übersicht antippen und sehen, was er getan hat, wie es seiner Batterie geht und wie gut sein Empfang ist.

### Hinzugefügt

- **Sensoransicht.** Ein Tipp auf einen Sensor der Übersicht (Liste oder Karten) öffnet ein eigenes Fenster statt des Geräts in Home Assistant. Es ist eine reine Übersicht ohne Einstellungen; der Knopf "In HA öffnen" im Kopf führt zum Sensor in Home Assistant. Auf dem Computer ist das Fenster so breit wie das der Voreinstellungen, auf dem Handy füllt es den Bildschirm, mit einem X oben. Kopf, Kacheln, Zeitraum, Kennzahlen und Grafik bleiben stehen, nur die Liste der Ereignisse scrollt.
- **Kacheln als Reiter:** "Verlauf", "Batterie", "Empfang" und "Gerät". Jede zeigt ihren aktuellen Wert; die gewählte bestimmt Grafik, Kennzahlen und Liste. Eine Kachel ohne Daten entfällt (keine "Batterie" bei einem Gerät am Netz).
- **Eine Grafik je Sensorart,** für 3 Stunden, 12 Stunden, 1 Tag, 7 Tage oder 30 Tage. Türen und Fenster: eine Zeitleiste mit den offenen Zeiten, ab 7 Tagen eine Zeile je Tag von 0 bis 24 Uhr. Bewegung: die Anzahl Bewegungen je Stunde als Balken, ab 7 Tagen ein Raster aus Tag und Stunde, das Gewohnheiten und Ausreisser zeigt. Rauch, Wasser und Ähnliches: die Erreichbarkeit mit Ausfällen und Auslösungen. Blau zeigt, wann die Anlage scharf war, Rot ein Ereignis, das einen Alarm ausgelöst hat.
- **Liste der Ereignisse** mit Zeit, Dauer und dem Zustand der Anlage in diesem Moment, nach Tagen gruppiert, auch "Nicht erreichbar". Ein Ereignis, das einen Alarm ausgelöst hat, trägt die Marke "Alarm ausgelöst"; ein Tipp darauf zeigt diesen Alarm im Protokoll.
- **Batterie:** der Stand über 30 Tage, 90 Tage oder ein Jahr mit der Schwelle der Warnung, einer Marke beim Batteriewechsel, dem Verbrauch je Tag und einer Prognose. **Empfang:** der Verlauf mit den Zonen gut, mittel und schwach.
- **Gerät:** Hersteller, Modell, Firmware, Integration und Bereich, dazu in welchen Modi welcher Anlage der Sensor überwacht wird, mit einem Link zu seiner Stelle in der Konfiguration.
- **30 Tage Verlauf für alle.** Home Assistant bewahrt den Verlauf von Zuständen standardmässig 10 Tage auf. Die Integration merkt sich jetzt je Sensor kleine Stundenwerte (Anzahl Auslösungen, Zeit offen) für 30 Tage und verwirft ältere; Grafik und Kennzahlen reichen damit immer 30 Tage zurück. Nach dem Update werden die Stunden davor einmal aus dem Verlauf von Home Assistant nachgetragen. Die Liste der einzelnen Ereignisse reicht so weit wie dieser Verlauf, mit einem Hinweis, wenn er kürzer ist als der gewählte Zeitraum.

### Geändert

- **Handy: jedes Fenster füllt den Bildschirm.** Die Fenster der Einstellungen (Ansicht, Voreinstellungen, Schritt bearbeiten, Sensoren hinzufügen, Blatt des Sensors, Codes und die neue Sensoransicht) öffnen sich nicht mehr als Blatt mit Rand oben. Das X steht immer ganz oben rechts, die Leiste mit den Knöpfen (Abbrechen, Fertig, Speichern) immer ganz unten: sie liegt ausserhalb des scrollenden Inhalts und bewegt sich nicht, auch nicht beim Ziehen über das Ende hinaus. Nur die kurzen Rückfragen ("Verwerfen?") bleiben ein kleines Blatt von unten.
- **Scharf ist rot, auf jedem Gerät und im dunklen Design.** Bisher zeigte das nur der schwache Farbverlauf der Kachel, auf dem Handy und im dunklen Design kaum zu sehen, während Symbol, Zustand und gewählter Modus blau waren. Jetzt sind das Symbol, der Zustand ("Abwesend scharf") und der gewählte Modus rot, die Kachel hat einen roten Rahmen, und der Verlauf ist im dunklen Design kräftiger. Deaktiviert: "Aus" ist grün. Ein Alarm hebt sich von "scharf" mit einem gefüllten roten Symbol ab. Auf dem Handy zeigt die Leiste bei vier Modi (Aus, Anwesend, Abwesend, Nacht) nur noch Text: mit Symbolen liefen die Beschriftungen ineinander.

## [1.8.0] - 2026-11-10

### Hinzugefügt

- **Übersicht, Kachel der Alarmanlage:** Die Kachel bekommt einen schwachen Farbverlauf von unten, wie die Karten der Sensoren: rot, solange die Anlage scharf ist (mit dem Modus dunkler: hell bei Anwesend, mittel bei Nacht, dunkel bei Abwesend), grün, solange sie deaktiviert ist.

## [1.7.0] - 2026-11-10

Eine klare Regel für Sensoren, die "Immer aktiv" sind und zugleich in der Zone eines Modus stehen, beide Abläufe der Alarmaktionen nebeneinander, einheitliche Punkte für Ungespeichertes eine Zeichnung des Ablaufs, die nicht mehr danebengehen kann, und die Sensorkarten der Übersicht so gruppiert, wie du es wählst.

### Hinzugefügt

- **Übersicht, Sensoren gruppiert nach Wahl:** nach Bereich, nach Sensorart (Türen, Fenster, Bewegung, Rauch und Wasser, …), nach Anlage oder gar nicht. Auf dem Computer steht die Auswahl in der Werkzeugleiste neben "Liste / Karten", auf dem Handy in "Ansicht"; sie wird je Gerät gemerkt und gilt für die Liste und für die Karten. In der Kartenansicht hat jede Gruppe einen Titel mit der Anzahl ihrer Sensoren über die ganze Breite, die Karten laufen nicht mehr ineinander.

### Geändert

- **"Immer aktiv" und zugleich ein Modus: ein Schalter, im Standard eindeutig.** Für einen Sensor, der "Immer aktiv" ist und zugleich in der Zone eines Modus steht, hat das Blatt des Sensors den Schalter "Scharf in <Modus>: nur <Modus> zählt" (vorher: "Immer aktiv ignorieren"). **An (neuer Standard):** Solange die Anlage in diesem Modus scharf ist, gelten für den Sensor nur die Einstellungen und die Aktionen dieses Modus. **Aus:** "Immer aktiv" gilt zusätzlich: der Sensor löst sofort aus, und beide Abläufe der Alarmaktionen laufen nebeneinander, der des Modus und der von "Immer aktiv". Bei deaktivierter Anlage und in Modi, deren Zone den Sensor nicht enthält, gilt "Immer aktiv" wie bisher. Vor dieser Version war der Standard für die Regel umgekehrt (der Sensor löste auch in seinem Modus sofort aus), und bei scharfer Anlage liefen immer nur die Aktionen des Modus.
- **Welche Alarmaktionen laufen,** richtet sich jetzt nach dem Sensor: deaktiviert oder scharf in einem Modus, der den Sensor nicht enthält, laufen die Aktionen von "Immer aktiv" (vorher liefen bei scharfer Anlage immer die Aktionen des Modus, auch für einen Rauchmelder ausserhalb der Zone). Hat "Immer aktiv" keine eigenen Aktionen, laufen die des scharfen Modus, damit kein Alarm ohne Aktionen bleibt. Ohne "Einstellungen pro Modus" bei den Aktionen (ein Ablauf für alles) läuft der Ablauf nie doppelt.
- **Blatt des Sensors:** Der Rahmen "Diese Einstellungen gelten …" steht immer da und sagt genau, wann die Einstellungen greifen, zum Beispiel "deaktiviert und scharf in Anwesend" mit dem Hinweis "Scharf in Abwesend gelten stattdessen die Einstellungen und Aktionen des Modus". Die Pillen "Alarmmodi" sind aus dem Blatt entfernt: zu welchen Modi ein Sensor gehört, steht in der Tabelle (die Kästchen und die Spalte "Immer aktiv").
- **Oranger Punkt = ungespeichert, überall gleich:** am Reiter "Konfiguration", am Unterreiter und neu auch am Reiter des Modus, der ungespeicherte Änderungen hat (Sensoren, Aktionen, Benachrichtigungen, Anlage). Die Punkte und die markierten Zeilen verschwinden sofort beim Speichern, nicht erst, wenn die Anlage neu geladen hat. Eigene Werte (Overrides) sind blau markiert, nie orange; der Balken an einer geänderten Sensorzeile ist orange.

### Behoben

- **Zeichnung des Ablaufs der Aktionen:** Die Verbindungslinie war teils blau, teils grau und konnte über einem Symbol liegen. Jede Verbindung zeichnet ihre Linie jetzt selbst im Fluss der Seite (ein Stück über und eines unter dem Plus) statt einer Linie hinter allem: sie endet immer am Plus und an den Karten, hat eine Farbe je Verbindung (gestrichelt blau nach einem Schritt, der nebenher läuft, auch auf dem Stück zu "Alarm endet") und liegt in jeder Breite und in beiden Designs auf einer Achse mit den Symbolen.
- **Zwei Abläufe unter derselben Aufsicht:** Der zweite Ablauf hat seinen eigenen Wächter, seine eigenen eingestellten Zeiten und seine eigene Stelle für einen Neustart oder ein Neuladen; eine Sirene schaltet also in beiden Abläufen nach der eingestellten Zeit aus.
## [1.6.5] - 2026-11-10

### Geändert

- **Punkte:** Orange Punkte bedeuten jetzt immer "ungespeicherte Änderung" (an den Reitern). Der Punkt am Kästchen, der einen "eigenen Wert" markiert (weicht von der Voreinstellung der Sensorart ab), ist jetzt blau wie der Punkt am Sensornamen und nicht mehr orange.

## [1.6.4] - 2026-11-10

### Behoben

- **Sensor-Blatt auf dem Handy:** Unter der Leiste mit "Fertig" schien der Inhalt des Blatts in einem Streifen am unteren Bildschirmrand durch (der Abstand zur Home-Anzeige wurde doppelt gezählt). Die Leiste endet jetzt genau am unteren Rand.

## [1.6.3] - 2026-11-10

### Behoben

- **Sensor-Blatt mit "Einstellungen pro Modus":** Ein Sensor, der nur "Immer aktiv" ist und im gewählten Reiter (zum Beispiel "Anwesend") in keiner Zone steht, zeigte die Einstellungen dieses Modus, die für ihn keine Wirkung haben. Das Blatt zeigt für einen solchen Sensor jetzt den Bereich "Immer aktiv" ("in jedem Zustand der Anlage", blauer Rahmen); steht er in der Zone des Reiters, zeigt es wieder den Modus.

## [1.6.2] - 2026-11-10

### Geändert

- **Blatt mit den Sensor-Optionen:** Der Abschnitt "Zonen" heisst jetzt "Alarmmodi" und zeigt "Immer aktiv" als Pille neben Anwesend, Abwesend und Nacht, damit klar ist, in welchen Zuständen ein Sensor gilt (die eigene Zeile "Immer aktiv" in der Liste entfällt). Der Schalter "Immer aktiv ignorieren" steht direkt darunter, sobald der Sensor "Immer aktiv" ist und in einer Zone steht; in einem Reiter, dessen Modus den Sensor nicht enthält, sagt ein Hinweis, dass es nichts zu überschreiben gibt.

## [1.6.1] - 2026-11-10

### Behoben

- **Übersicht:** Der Abstand zwischen den Filtern und dem Tabellenkopf bleibt beim Scrollen der Liste erhalten; vorher ging er zu, und über dem Kopf schienen Zeilen durch.

## [1.6.0] - 2026-11-10

### Hinzugefügt

- **"Immer aktiv" abschalten:** In Konfiguration › Anlage steht neben den Modi die Pille "Immer aktiv", die sich abschalten lässt (Standard an). Aus heisst: Kein Sensor ist immer aktiv, Rauch- und Wassermelder alarmieren dann nur noch, wenn sie in der Zone eines scharfen Modus stehen, und eine gelbe Warnung weist darauf hin. Reiter, Spalte und Option "Immer aktiv" verschwinden bei den Sensoren und der Reiter bei den Aktionen; alle Werte und Aktionen bleiben erhalten und kommen beim Einschalten zurück. Sensoren, die nur "Immer aktiv" sind, stehen in der Übersicht nicht in der Liste, solange es aus ist. Die Einstellung gehört zur Sicherung.

### Behoben

- **Beim Speichern der Aktionen geht der Ablauf eines abgeschalteten Modus oder von "Immer aktiv" nicht mehr verloren:** Auslöser, die nicht in der gespeicherten Meldung stehen, behalten ihren Ablauf und ihre Einstellungen für "Alarm endet"; ein leerer Ablauf in der Meldung löscht ihn weiterhin.

## [1.5.0] - 2026-11-10

### Hinzugefügt

- **Empfänger je Meldung:** Jede Meldung in Konfiguration › Benachrichtigungen hat ein Dropdown "Empfänger hinzufügen" mit den Empfängern als Pillen. Die oben gewählten Empfänger (Alarme oder Wartung) sind als Standard vorgewählt; wer einen hinzufügt oder entfernt, überschreibt sie für diese Meldung, "Zurück zum Standard" macht das rückgängig. Mit "Einstellungen pro Modus" können die Empfänger auch je Modus abweichen (Wert des Modus, dann der Meldung, dann die Gruppe oben). Der letzte Empfänger lässt sich nicht entfernen, damit keine Meldung ohne Empfänger bleibt. Testmeldungen und die gesammelte Wartungsmeldung folgen den eigenen Empfängern; Batterie- und Nicht-erreichbar-Meldungen mit verschiedenen Empfängern gehen getrennt hinaus. Die Werte gehören zur Sicherung.

## [1.4.0] - 2026-11-10

Nicht veröffentlicht; enthalten in 1.5.0.

### Hinzugefügt

- **Aktionen von einem anderen Modus übernehmen:** In Konfiguration › Aktionen bietet die Fusszeile mit "Einstellungen pro Modus" "Aktionen übernehmen von …". Sie ersetzt alle Aktionen des offenen Reiters (Schritte und "Alarm endet") durch die eines anderen Modus oder von "Immer aktiv", mit Rückfrage, wenn der Reiter eigene Aktionen hat. Gespeichert wird erst mit "Speichern".
- **Schalter "Immer aktiv ignorieren":** Für einen Sensor mit "Immer aktiv", der zugleich in der Zone eines Modus steht, lässt ein Schalter in den Sensor-Optionen (je Modus mit "Einstellungen pro Modus"; Standard aus) nur die Regel dieses Modus gelten, solange die Anlage darin scharf ist. In Modi, deren Zone den Sensor nicht enthält, tut er nichts, ein Rauchmelder bleibt dort also aktiv.

### Geändert

- **"Immer aktiv" ist immer aktiv:** Ein Sensor mit dieser Option löst in jedem Zustand der Anlage aus, scharf wie deaktiviert, und zwar sofort. Seine Optionen (zum Beispiel "Stiller Alarm") kommen jetzt immer aus dem Reiter "Immer aktiv", auch bei scharfer Anlage. Vorher las eine scharfe Anlage sie aus dem Reiter des aktiven Modus. Steht der Sensor zugleich in der Zone des scharfen Modus, laufen beide Regeln und die stärkere Wirkung zählt (ein Alarm schlägt eine stille Meldung).

### Behoben

- **Rauch- und Wassermelder wurden nicht beachtet und nicht angezeigt:** Ein Sensor, dessen Art standardmässig "immer aktiv" ist (Rauch, Wasser, Gas), wurde nur beachtet, wenn er in einer Zone stand oder einen eigenen Wert "Immer aktiv" hatte. Stand er nur in der Liste der Konfiguration, löste er keinen Alarm aus und erschien nicht in der Übersicht. Jetzt wird jeder Sensor der Anlage beachtet und aufgelistet, für den "Immer aktiv" gilt (eigener Wert oder Standard der Art).
- **Fenster "Ansicht":** Das Feld "Sortieren nach" war zusammengedrückt; es hat jetzt dieselbe Höhe und Rundung wie die Auswahlleisten darüber.
- **Grafik im Ablauf:** Nach einem Schritt, der "nebenher läuft", ragte die gestrichelte Linie in die Karte darüber und lag auf der durchgehenden Linie. Sie liegt jetzt genau zwischen Karte und Plus-Knopf, und die durchgehende Linie scheint nicht mehr durch.

## [1.3.0] - 2026-11-10

### Hinzugefügt

- **Knopf "Quittieren" im Panel:** Das rote Alarm-Band in der Übersicht hat neben "Deaktivieren" einen Knopf "Quittieren". Er beendet den Alarm und lässt die Anlage scharf; er steht nur da, solange ein Alarm läuft.

### Geändert

- **Der Knopf "Quittieren" in der Push-Meldung ist standardmässig an** (pro Push-Schritt abschaltbar). Er schaltet nichts ab, braucht also anders als "Deaktivieren" keine Freigabe; er wirkt weiterhin nur, solange der Alarm läuft, und nur vom Handy eines konfigurierten Alarm-Empfängers.

## [1.2.0] - 2026-11-10

Nicht veröffentlicht; enthalten in 1.3.0.

### Hinzugefügt

- **Alarm quittieren:** eine neue Aktion "Alarm beenden (quittieren)" für den Ablauf und ein Knopf "Quittieren" in der Push-Meldung. Quittieren beendet den Alarm: Die laufenden Schritte stoppen, die Geräte gehen in den früheren Zustand zurück ("Alarm endet" läuft wie beim Deaktivieren), das Protokoll hält fest, wer quittiert hat. Die Anlage **bleibt scharf** in ihrem Modus, der nächste Auslöser alarmiert wieder. Die Push-Meldung "Alarm beendet" ersetzt die Alarmmeldung auf dem Handy. Während der Eingangsverzögerung und bei scharfer Anlage ohne Alarm gibt es nichts zu quittieren. Der Knopf wirkt nur, solange der Alarm läuft, und nur vom Handy eines konfigurierten Alarm-Empfängers; der Schritt tut im Test nichts. Deaktivieren beendet den Alarm weiterhin ebenfalls und schaltet die Anlage aus.

## [1.1.0] - 2026-11-10

Nicht veröffentlicht; enthalten in 1.2.0.

### Hinzugefügt

- **Eingangsverzögerung pro Sensor:** Jeder Eingangssensor kann im Blatt mit den Sensor-Optionen eine eigene Eingangsverzögerung haben (0 bis 3600 s). Ohne eigenen Wert gilt die Eingangsverzögerung der Anlage für den aktuellen Modus; das Blatt zeigt die Herkunft des Werts und setzt ihn zurück. Mit "Einstellungen pro Modus" kann der Wert je Modus abweichen. 0 löst sofort aus. Der Wert gehört zur Sicherung. "Auf alle Sensoren anwenden" bei den Voreinstellungen lässt ihn stehen.
- **Eigene Empfänger je Meldung:** Der Schritt "Push-Meldung" und die Push-Meldung von "Alarm endet" können eigene Empfänger haben statt der Alarm-Empfänger aus der Konfiguration. Der Dialog zeigt die Standard-Empfänger; ein Schalter ersetzt sie durch eine eigene Liste. Eine leere Liste bedeutet wieder Standard. Push-Knöpfe werden von jedem Empfänger des Alarms akzeptiert, auch von denen aus den Schritten.
- **Emoji in jedem Standardtitel:** 🚨 Alarm, ⏳ Eingangsverzögerung, 🔒 scharf, 🔓 deaktiviert, ✅ Alarm beendet, ⛔ Scharfschalten nicht möglich, 📡 Sensor nicht erreichbar, 🔕 Stiller Alarm, ⚠️ Wartung, 🧪 Test. Ein Test stellt sicher, dass jeder Standardtitel mit einem Emoji beginnt. Eigene Titel bleiben, wie du sie schreibst.

### Geändert

- **Sensorliste:** Karten und Zeilen von Sensoren, die offen sind oder eine Bewegung erkannt haben, bekommen einen schwachen Farbverlauf von unten und fallen so auf einen Blick auf.
- Version 1.0.1 wurde nicht veröffentlicht; ihre Änderungen sind hier enthalten.

### Behoben

- **Fenster "Ansicht":** Ein Klick auf einen Schalter, eine Spalte oder die Reihenfolge scrollt das Fenster nicht mehr nach oben; es bleibt an derselben Stelle.

## [1.0.1] - 2026-11-10

Nicht veröffentlicht; enthalten in 1.1.0.

Kleine Design-Korrekturen für die Ansicht am Computer.

### Geändert

- **Kopfzeile in jedem Reiter gleich:** Der Name der Alarmanlage (bei mehreren ein Dropdown), der Stift und der Knopf "Integration in HA öffnen" stehen jetzt auch in der Übersicht und im Protokoll oben, nicht nur in der Konfiguration.
- **Blatt der Sensor-Optionen und oben rechts:** Bei einem breiten Fenster endet das Blatt der Sensor-Optionen auf derselben Linie wie die Knöpfe oben rechts (vorher hörte es vor dem Rand auf).
- **Sensoren, Reiter eines Modus:** Der Titel der Spalte des gewählten Modus (zum Beispiel "Abwesend") ist zusätzlich fett.

### Behoben

- **Abstand über der Sensortabelle:** Der Abstand zwischen der Kachel "Einstellungen pro Modus" und der Tabelle ist fest und verschwindet beim Scrollen nicht mehr.
- **Sortieren nach Zustand** in der Sensorliste brachte "ruhig" und "zu" in keine Ordnung; gleiche Zustände stehen jetzt beieinander.
- **Pfeil der Auswahlfelder** (Dropdowns): als Bild gezeichnet, damit er bei manchen Zoomstufen keine Kerbe zeigt.

## [1.0.0] - 2026-11-10

Erste stabile Version. Keine neue Funktion gegenüber 0.40.0: Versionsnummer und Status im README ändern sich, weil die ganze Integration durch einen externen Code-Review geprüft wurde (siehe 0.40.0) und keine Vorabversion mehr ist.

### Geändert

- **Version 1.0.0, keine Vorabversion mehr.** Das README nennt Alarmageddon nicht mehr eine frühe Vorabversion, und die Installation verlangt in HACS nicht mehr "Pre-release". Alles von 0.24.0 bis 0.40.0 ist enthalten; die Abschnitte darunter listen es auf.

## [0.40.0] - 2026-11-09

Nicht veröffentlicht; enthalten in 1.0.0.

Härtung nach einem externen Code-Review: Wettläufe im Zustandsautomaten, ein Test, der einen echten Alarm verschlucken konnte, ein veralteter Knopf "Deaktivieren", Knöpfe der Alarmmeldung nur für die konfigurierten Empfänger, und das Panel rechnet beim Scharfschalten gleich wie die Anlage.

### Hinzugefügt

- **Wächter für die Alarmaktionen.** Der Ablauf der Alarmaktionen steht jetzt als Ganzes unter Aufsicht, gleich aus welchem Grund etwas dauert: Nach dem Auslösen beginnt der erste Schritt nach höchstens 8 Sekunden (hängt oder scheitert der Start, startet der Wächter die Schritte selbst, ohne den Schnappschuss der Geräte); kein Schritt hält den nächsten länger auf als seine eigene Grenze (eine Aktion 12 Sekunden, ein Warten seine Zeit plus 2 Sekunden, ein Ton seine Dauer plus die Zeit, die der Player zum Antworten haben darf); und bricht der Ablauf selbst unerwartet ab, macht er mit dem nächsten Schritt weiter. Jeder Eingriff steht im Log von Home Assistant und in der Zeitachse des Alarms ("Wächter: …"). Ein hängender Schritt wird nicht abgebrochen (ein Skript darf fertig werden), aber nicht mehr abgewartet; Deaktivieren beendet ihn.

### Sicherheit

- **Knöpfe der Alarmmeldung nur für konfigurierte Empfänger:** "Deaktivieren" und "Sirene stumm" werden nur von einem Handy angenommen, dessen Home-Assistant-Benutzer zu einem konfigurierten Alarm-Empfänger gehört: ein direkt gewählter Dienst `notify.mobile_app_<gerät>` oder ein Mitglied einer gewählten notify-Gruppe (Plattform `group`, auch verschachtelt). Vorher konnte jede bei Home Assistant registrierte Companion App das Ereignis hinter den Knöpfen senden, auch das Handy eines Benutzers, der keine Alarmmeldungen bekommt. Home Assistant beglaubigt nur den Benutzer, der das Handy registriert hat, nicht das einzelne Gerät: zwei Handys desselben Benutzers lassen sich nicht unterscheiden. Ein abgewiesener Versuch steht im Log von Home Assistant. Empfänger, die keine Dienste der Companion App sind, können die Knöpfe nicht benutzen (sie konnten sie nie senden).

### Geändert

- **Ein Ton "bis zum Deaktivieren" läuft immer nebenher.** Er endet nie von selbst; als "abwarten" gespeichert, starteten die Schritte danach (zum Beispiel die Sirene) nie. Der Ablauf zeigt ihn als "läuft nebenher", der Schalter ist fest; bestehende Abläufe verhalten sich so, ohne neu zu speichern.
- **"Deaktivieren" und "Sirene stumm" in der Alarmmeldung** wirken nur, solange der Alarm läuft. Eine alte Alarmmeldung, die auf dem Handy liegen blieb (das "Alarm beendet" kam nie an), kann eine später wieder scharf geschaltete Anlage nicht mehr deaktivieren.
- **Echter Alarm während eines Tests der Alarmaktionen:** der Test endet sofort und der echte Ablauf startet, ohne auf etwas zu warten; die Geräte kehren beim Deaktivieren in den Zustand von vor dem Test zurück. Vorher liefen der Ablauf und, mit einem Push-Schritt im Ablauf, auch die Alarmmeldung nicht, solange der Test (bis 60 s) lief.
- **Meldungen, Einstellungen pro Modus:** mit eingeschaltetem Schalter stehen die Arten, die nicht vom Modus abhängen ("Scharfschalten nicht möglich", "Deaktiviert"), unter den Reitern der Modi unter "Für alle Modi"; mit eingeschaltetem Schalter waren sie gar nicht erreichbar. Mit ausgeschaltetem Schalter ändert sich nichts.
- **Sensortabelle, Reiter eines Modus:** die kleine Zeile unter dem Sensornamen zeigt die Optionen, die im gewählten Modus gelten (wie das Blatt), nicht die Werte für alle Modi.

### Behoben

- **Die eingestellte Dauer zählt ab dem ersten Start.** Wie lange eine Sirene oder ein Ton läuft, steht in den Alarmaktionen ("Sirene ein, Warten, Sirene aus" oder ein Ton mit Dauer). Wurden mitten im Alarm Einstellungen gespeichert (die Anlage lädt neu) oder startete Home Assistant neu, begann die Wartezeit oder der Ton von vorn, eine Sirene konnte bis zu doppelt so lange laufen wie eingestellt. Jetzt läuft nur der Rest; ist die Zeit schon um, folgt sofort der nächste Schritt.
- **Nichts hält die Alarmaktionen mehr auf.** Ein hängendes Gerät oder eine hängende Push-Meldung tat das schon bisher nicht (höchstens 10 Sekunden, eine Push-Meldung gar nicht). Jetzt gilt dasselbe für alles andere, was beim Auslösen mitläuft: scheitert das Ereignisprotokoll, die Alarm-Aufzeichnung, die Meldung oder die Benachrichtigung in Home Assistant, starten die Alarmaktionen trotzdem und die übrigen Teile laufen weiter (vorher stoppte ein scheiternder Teil alles danach, auch die Sirene). Hängt oder scheitert die Ablage vor dem ersten Schritt, starten die Schritte trotzdem (nach höchstens 3 Sekunden), und ein Fehler beim Schreiben der Zeitachse stoppt die folgenden Schritte nicht mehr.
- **Scharfschalten während der Code-Prüfung:** die Code-Prüfung läuft in einem Hilfsthread. Ging in diesem Moment ein Eingangssensor auf (Eingangsverzögerung läuft), beendete das Scharfschalten in einen anderen Modus die Verzögerung still, und die Anlage war scharf statt im Alarm. Das Scharfschalten wird jetzt abgelehnt ("zuerst deaktivieren"), die Verzögerung läuft zum Alarm weiter.
- **Mehrere Anlagen, die beim Start zugleich laden,** legten zwei Kopien der globalen Einstellungen (Voreinstellungen je Sensorart, Meldungen) auf derselben Datei an; eine geänderte Voreinstellung konnte dann das Neuladen einer Anlage auslassen. Eine Kopie, wie beim Panel.
- **"Alarm endet" nach einem Neustart von Home Assistant mitten im Alarm** nahm die Meldung von "Immer aktiv" statt die des Modus, in dem der Alarm lief.
- **Übersicht, "Bereit für" und offene Sensoren:** das Panel wendet dieselben Regeln an wie die Anlage: "Umgehen" und die Werte je Modus (Schalter "Einstellungen pro Modus") zählen. Vorher galt ein Sensor, den die Anlage umgehen würde, als Hindernis.
- **Sensorliste auf der Übersicht:** Sensoren, die nur im Reiter "Immer aktiv" (Einstellungen pro Modus) auf "Immer aktiv" stehen, fehlten in der Liste.
- **Alarm-Aufzeichnung:** ein Alarm, der ohne Deaktivieren endete (alte Alarmdauer aus der Zeit vor 0.25.0, wiederhergestellt), wurde nie abgeschlossen, und der nächste Alarm wurde nicht aufgezeichnet. Einträge eines Sensors, der in der Eingangsverzögerung dauernd ausfällt und zurückkommt (samt der Meldungen dazu), zählen jetzt wie Sensoreinträge gegen die Grenze je Alarm; Zustandswechsel, Schritte und die Alarmmeldung bleiben immer erhalten.
- **Panel:** ein fehlgeschlagenes Scharfschalten zeigte den Fehler in seltenen Fällen im falschen Fenster; der Zeitgeber der Datenabfrage wird freigegeben; ein entferntes Panel stoppt seine Zeitgeber; die Symbole der Sensorklassen Hitze, Schloss und Bewegt sich; in der Kurzfassung eines Alarmtons ohne Lautstärke fehlte ein Leerzeichen; der CSV-Export des Protokolls entschärft Zellen, die wie eine Tabellenformel beginnen.
- **Optionsdialog von Home Assistant:** Eingangssensoren werden gegen die wirklich eingeschalteten Modi geprüft (Anwesend und Abwesend lassen sich im Panel abschalten); der eingegebene Code wird nach einem Eingabefehler nicht in das Formular zurückgegeben.
- **Konfiguration:** ein persönlicher Code ohne Salz oder ein beschädigter Code-Eintrag bricht weder die Code-Prüfung noch das Panel.
- **Reiter Protokoll:** das Panel fragt bei offenem Reiter alle 5 Sekunden; der Server antwortet jetzt mit "unverändert", bis ein Ereignis oder ein Eintrag eines Alarms dazukam, statt jedes Mal bis zu 1000 Ereignisse und 30 Alarme je Anlage zu senden.
- **"Letzte Änderung" der Sensoren** wird innert 5 Sekunden geschrieben, auch wenn sich Sensoren dauernd ändern (vorher schob jede Änderung das Schreiben hinaus, es geschah erst beim Beenden von Home Assistant).
- **Voreinstellungen speichern mit "Auf alle Sensoren anwenden" und eine Sicherung einspielen** laden jede Anlage einmal statt zweimal neu; unveränderte Voreinstellungen laden nichts neu.
- **Code:** die Reste der entfernten Update-Funktion (`http_limit.py`), die ungenutzte Kartenansicht der Sensortabelle und 61 ungenutzte Texte des Panels sind weg; die eigenen Werte pro Sensor werden einmal je Stand der Optionen ermittelt statt bei jedem Sensorereignis.
- **README:** neu geschrieben und neu gegliedert: warum man es nutzt, ein Schnellstart, ein Rundgang mit Bildschirmfotos, die Sicherheitsmechanismen mit Schaubild, die Grenzen und die Details in einem Abschnitt "Gut zu wissen", der sich auf Klick öffnet. Die Bilder entstehen aus dem Nachbau (`tests/panel/readme-shots.mjs`).
- **Tests:** eine systematische Sicherheits-Testreihe (jeder Befehl des Panels nur für Administratoren und nur für die eigene Anlage, Codes und Hashes verlassen den Server nie, Code-Sperre, Zustandsautomat, feindliche Sicherungen und Eingaben, Pfade ohne Anmeldung) und eine Mutationsprobe, die jede Schutzmassnahme ausbaut und verlangt, dass ein Test scheitert; beides läuft bei jedem Push.

## [0.39.0] - 2026-11-09

Sicherungen können einen Namen haben.

### Hinzugefügt

- **Name für eine Sicherung:** "Sichern" fragt nach einem Namen (freiwillig, zum Beispiel "vor dem Umbau"). Die Liste zeigt den Namen mit dem Datum darunter; ohne Namen steht das Datum.

### Behoben

- **Übersicht auf dem Handy:** Suche, Filter-Pillen und Tabellenkopf stehen ganz oben am Bildschirmrand, nur die Zeilen scrollen; die Kopfzeile mit Logo und Reitern und die beiden Kacheln scrollen zuerst weg. Suche und "Ansicht" teilen sich eine Zeile, die Filter-Pillen stehen in einer Zeile zum Wischen, die Auswahlfelder in einer Zeile. Der Titel "Sensoren 19 von 19" entfällt dort (die Pille "Alle" zeigt die Anzahl).
- **Übersicht auf dem Handy:** Der Umschalter Liste/Karten steht nur noch unter "Ansicht" (er brauchte zu viel Platz in der Werkzeugleiste); am Computer bleibt er an beiden Orten.
- **Protokoll:** Die Filter-Pillen der Ereignisse gleiten unter den festen Zeitraum und bleiben dort stehen, während die Liste scrolt.
- **Alarmaktionen hängen nie:** Ein Gerät, das nicht innerhalb von 10 Sekunden antwortet (vorher: 15), hält den Ablauf nicht mehr auf; er geht mit dem nächsten Schritt weiter, und die Zeitachse des Alarms zeigt "Keine Antwort innerhalb von 10 s, der Ablauf ging weiter". Der hängende Aufruf wird nicht abgebrochen (ein Skript darf fertig werden), aber nicht mehr abgewartet, und Deaktivieren beendet ihn, auch wenn er den Abbruch ignoriert. Der Sonos-Schnappschuss vor dem ersten Schritt verzögert den Alarm höchstens um 3 Sekunden. Auch eine fehlschlagende Aktion steht auf der Zeitachse. Deaktivieren, während der Ablauf startet, hinterlässt keinen halb gestarteten Ablauf mehr. Meldungen an die Handys warten ebenfalls höchstens 15 Sekunden.
- **Alarmablauf auf dem Handy:** Die gestrichelte Linie und die Linie zu "Alarm endet" liegen jetzt genau unter der Mitte der Plus-Knöpfe (sie lagen 3 px zu weit rechts).

## [0.38.0] - 2026-11-09

Sicherungen in der Integration, mit Liste.

### Hinzugefügt

- **Sichern** (Konfiguration › Anlage › Sicherung): Ein Knopf legt die aktuelle Konfiguration (alle Anlagen, Voreinstellungen, Benachrichtigungen; nie Codes) in der Integration ab. Darunter listet eine Tabelle die Sicherungen mit Datum und Anlagen: **wiederherstellen** (mit derselben Rückfrage wie beim Import), eine einzelne Sicherung als Datei **herunterladen** oder **löschen**. Es bleiben höchstens 10 Sicherungen; kommt eine elfte dazu, fällt die älteste weg. "Exportieren" und "Importieren" mit einer Datei bleiben.

## [0.37.0] - 2026-11-09

Nicht veröffentlicht; enthalten in 0.38.0.

Scharf- und Deaktivieren in der Übersicht zeigt, dass die Anlage arbeitet.

### Geändert

- **Sensoren auf dem Handy:** Dieselbe Tabelle mit den Kästchen wie am Computer, kompakt (Symbole in der Kopfzeile, Name, vier Kästchen, Pfeil), statt einer Karte je Sensor. Die Eingangsverzögerung und "Sensor entfernen" stehen im Blatt, das der Pfeil öffnet.
- **Knopf "Integration in HA öffnen"** steht wieder in jedem Reiter der Konfiguration (neben dem Namen oben), nicht nur bei Anlage.
- **Übersicht, Scharf- und Deaktivieren:** Der Knopf wechselt sofort; danach erscheint die Ladeanzeige (drei drehende Punkte, wie sonst) über dem leicht verschwommenen Hintergrund, bis Home Assistant den neuen Zustand meldet (höchstens 4 Sekunden). Währenddessen lässt sich nichts antippen, so ist klar, dass die Anlage arbeitet und nicht hängt.

## [0.36.0] - 2026-11-09

Nicht veröffentlicht; enthalten in 0.38.0.

Ein aufgeräumteres Protokoll, besonders auf dem Handy.

### Geändert

- **Filter im Protokoll** sind beschriftet ("Zeitraum", "Alarmanlage"), und eine Zeile mit den Daten, die der gewählte Zeitraum umfasst (zum Beispiel "Montag, 9. November 2026"), macht klar, was die Liste zeigt.
- **Download** steht als unauffälliges Download-Symbol in der festen Leiste unten, neben der Anzahl der Ereignisse und Alarme.

### Entfernt

- **JSON-Export.** Der CSV-Download bleibt.

### Behoben

- **Sensoren auf dem Handy:** Die Erklärung zum Schalter "Einstellungen pro Modus" steht da (die Leiste mit Schalter und Reitern scrollt auf dem Handy mit der Seite, am Computer bleibt sie fest). Damit zeigen alle vier Stellen mit diesem Schalter (Sensoren, Aktionen, Meldungen, Anlage) eine Erklärung, die sich mit dem Schalter ändert.
- **Aktionen auf dem Handy:** Die Erklärung zum Schalter "Einstellungen pro Modus" steht wieder da (die Leiste scrollt mit der Seite, statt fest zu stehen).
- **Tabellenköpfe kleben auch auf dem Handy** (Übersicht und Sensoren): Die oberste Zeile einer Tabelle mit Beschriftung, Filtern und Sortieren scrollt nie weg; auf dem Handy scrollen dafür die Filter weg, und die Tabellen sind so kompakt, dass sie ohne seitliches Scrollen passen. Die Standardspalten der Übersicht auf dem Handy sind jetzt Zustand, Batterie und Empfang (Firmware lässt sich unter "Ansicht" ergänzen).
- **Sensor-Blatt auf dem Handy:** Nur noch ein X statt zwei, und das Blatt läuft nicht mehr 22 px über den rechten Rand (die Leiste mit "Fertig" war zu breit, was den Inhalt nach links verschob).
- **Alarmablauf:** Auch unter den Plus-Knöpfen mehr Abstand (zwischen Plus und nächster Aktion).
- **Handy:** Die vier Reiter der Einstellungen pro Modus (Modi und "Immer aktiv") stehen in zwei Reihen statt sich zu überlappen.
- **Mehrere Alarmanlagen beim Start:** Lud Home Assistant zwei oder mehr Alarmanlagen zugleich, scheiterte eine mit "Einrichtungsfehler" ("Overwriting panel alarmageddon") und fehlte im Panel. Das Panel wird jetzt sicher nur einmal registriert.
- **Laden mit beschädigten Optionen:** Eine Alarmanlage lädt auch dann, wenn ein Eintrag der Sensor-Optionen beschädigt ist (kein Wörterbuch), bei der Übernahme der alten Wahl "Offener Sensor beim Scharfschalten" oder später. Die Ursache eines Einrichtungsfehlers steht immer im Protokoll von Home Assistant; zeigt eine Anlage "Einrichtungsfehler", hilft der vollständige Eintrag dort.

## [0.35.2] - 2026-11-09

### Geändert

- **Name der Alarmanlage** (Titel oder Dropdown, Stift, "Integration in HA öffnen") steht ganz oben neben dem Logo statt unter den Reitern. Der Name (oder das Dropdown zum Wechseln der Anlage, mit dem Stift zum Umbenennen) bleibt in jedem Reiter der Konfiguration sichtbar, auch bei Benachrichtigungen. Der Knopf "Integration in HA öffnen" steht nur im Reiter Anlage. Auf dem Handy zeigt der Knopf nur das Symbol.

## [0.35.1] - 2026-11-09

### Geändert

- **Aktionen:** Der Knopf "Testen" steht in der festen Leiste unten, neben "Abbrechen" und "Speichern" (auf dem Handy nur das Symbol).

### Behoben

- **Aktionen:** Die Leiste mit Schalter und Reitern bleibt beim Scrollen jetzt wirklich fest (sie scrollte bisher weg); auf dem Handy ist sie kompakt, ohne Erklärtext.
- **Aktionen auf dem Handy:** Die Karte "Alarm endet" wird nicht mehr in eine schmale Spalte gequetscht.

## [0.35.0] - 2026-11-09

Die Alarmanlage lässt sich umbenennen, mit Kurzbefehl nach Home Assistant.

### Hinzugefügt

- **Name der Alarmanlage** gross und fett oben in der Konfiguration (Sensoren, Aktionen, Anlage), mit einem Stift zum Umbenennen. Der Name ändert sich durchgängig in Home Assistant: Eintrag, Gerät und Name aller Entitäten. Ein Schalter "Entitäts-IDs aus dem neuen Namen neu erzeugen" benennt auch die Entitäts-IDs um, die noch dem alten Namen folgen (selbst benannte IDs bleiben); Automationen, die die alte ID nutzen, müssen angepasst werden. Ein Name, den eine andere Alarmanlage schon hat, wird abgelehnt.
- **Knopf "Integration in HA öffnen"** neben dem Namen: öffnet die Integrationsseite dieser Alarmanlage in Home Assistant.
- **Einstellungen pro Modus bei den Aktionen** (Konfiguration › Aktionen): derselbe Schalter wie bei Sensoren, Meldungen und Anlage. Aus (Standard): Ein Ablauf, samt "Alarm endet", gilt für jeden Alarm, in allen Modi und bei immer aktiven Sensoren. Ein: Reiter der Modi und "Immer aktiv", jeder mit eigenem Ablauf. Anlagen, deren Abläufe sich schon unterscheiden, starten mit eingeschaltetem Schalter. Beim Ausschalten gilt der Ablauf des ersten Modus für alle (zurücknehmen mit "Abbrechen").
- **Filter-Pillen bei den Ereignissen** im Reiter Protokoll (Alle, Alarme, Scharf, Deaktiviert, Scharfschalten fehlgeschlagen), mit Anzahl.

### Geändert

- **Reiterleisten der Einstellungen pro Modus** (Sensoren, Aktionen, Benachrichtigungen › Meldungen, Anlage) stehen links bündig unter dem Schalter. Bei den Sensoren bleibt die Leiste mit Schalter und Reitern beim Scrollen fest.
- **Bei mehreren Alarmanlagen** wird der Name zu einem gleich grossen Dropdown zum Wechseln der Anlage (statt des kleinen Dropdowns neben den Reitern). Benachrichtigungen gelten für alle Anlagen und zeigen keinen Namen.

## [0.34.2] - 2026-11-09

Nicht veröffentlicht; enthalten in 0.35.0.

### Behoben

- **Alarmablauf:** Die gestrichelte Linie eines Schritts, der nebenher läuft, geht nicht mehr durch den Plus-Knopf; der Plus-Knopf hat etwas mehr Abstand nach oben.

## [0.34.1] - 2026-11-09

Nicht veröffentlicht; enthalten in 0.35.0.

Der Geltungsbereich der Einstellungen pro Modus ist jetzt klar ersichtlich.

### Geändert

- **Einstellungen pro Modus:** Schalter, Reiter und alle Einstellungen darunter stehen in einer umrandeten Gruppe (Sensoren, Benachrichtigungen › Meldungen, Anlage › Zeiten und Verhalten), mit der Zeile "Alles darunter gilt nur für <Modus>".
- **Sensor-Blatt:** Ein grosses Banner "Diese Einstellungen gelten nur für <Modus>" (im Reiter "Immer aktiv": "…solange die Anlage deaktiviert ist") ersetzt die kleine Überschrift.

## [0.34.0] - 2026-11-09

Ein Reiter "Immer aktiv" bei den Einstellungen pro Modus, und Einstellungen pro Modus bei den Meldungen.

### Hinzugefügt

- **Reiter "Immer aktiv"** bei den Einstellungen pro Modus der Sensoren (Konfiguration › Sensoren, Schalter an): Er hat alle Sensor-Optionen für sich und gilt, solange die Anlage deaktiviert ist. Die Spalte "Immer aktiv" gehört zu diesem Reiter; die Option "Immer aktiv" selbst hängt nie an einem Modus, ein Rauchmelder lässt sich also nicht in einem Modus abschalten.
- **Einstellungen pro Modus bei den Meldungen** (Konfiguration › Benachrichtigungen › Meldungen): ein Schalter "Einstellungen pro Modus"; nur wenn er an ist, erscheinen die Reiter der Modi (es gibt keinen Reiter "Alle Modi", der erste Modus ist gewählt), und jeder Modus bekommt eigenes An/Aus, Kritisch, Lautstärke und "In Home Assistant stehen lassen" für die Meldungen im scharfen Zustand: Stiller Alarm, **Sensor nicht erreichbar, während scharf**, Eingangsverzögerung und Scharf geschaltet. Bei ausgeschaltetem Schalter gilt alles für alle Modi; die eigenen Werte bleiben gespeichert. Teil des Entwurfs und der Sicherung.

- **Einstellungen pro Modus bei der Alarmanlage** (Konfiguration › Anlage › Zeiten und Verhalten): ein Schalter "Einstellungen pro Modus", standardmässig aus. Aus: ein Satz Ausgangsverzögerung, Eingangsverzögerung und Bestätigungsfenster für alle Modi. Ein: Die Reiter der Modi erscheinen, und jeder Modus hat eigene Werte. Anlagen, deren Modi sich schon unterscheiden, starten mit eingeschaltetem Schalter. Beim Ausschalten gelten die Werte des ersten Modus für alle Modi. Teil der Sicherung.

### Geändert

- **"Sensor nicht erreichbar, während scharf"** steht jetzt bei den übrigen Meldungen (vorher unter Wartung), damit es je Modus abweichen kann. "Sensor nicht erreichbar" (längere Zeit) bleibt unter Wartung.

## [0.33.0] - 2026-11-09

Einstellungen pro Modus vereinfacht: dieselbe Tabelle, mit den Einstellungen des gewählten Modus.

### Geändert

- **Einstellungen pro Modus funktionieren anders** (Konfiguration › Sensoren): Die Reiter der Modi erscheinen nur, wenn der Schalter "Einstellungen pro Modus" an ist; es gibt keinen Reiter "Alle Modi" mehr, und der erste Modus ist gewählt. Mit eingeschaltetem Schalter hat die Tabelle die **gleichen Spalten wie vorher** (Zonen aller Modi, "Immer aktiv", Eingangsverzögerung), so siehst du immer, in welchen Modi ein Sensor aktiv ist. Die Spalte des gewählten Modus und "Immer aktiv" (gilt dann für diesen Modus) sind hervorgehoben. Alle anderen Sensor-Optionen (darf offen sein, umgehen, scharf sobald geschlossen, Ausfall gilt als Alarm, braucht zweiten Sensor, stiller Alarm) stellst du im Blatt des Sensors ein, für den gewählten Modus. Mit ausgeschaltetem Schalter ist alles wie vor 0.32.0. Am Handy zeigen die Zonen-Knöpfe der Karten den gewählten Modus mit einem Rahmen. Mehr Abstand um den Schalter.
- **Der Herkunftstext** einer Option in einem Modus heisst "Grundwert (wie vor dem Einschalten)" und "Eigener Wert für {Modus}" mit "zurück zum Grundwert".

## [0.32.0] - 2026-11-09

Sensor-Einstellungen pro Modus, und "Umgehen" ist jetzt eine Einstellung pro Sensor.

### Hinzugefügt

- **Einstellungen pro Modus** in Konfiguration › Sensoren: Ein Schalter "Einstellungen pro Modus" über der Tabelle. Aus (Standard): Die Einstellungen eines Sensors gelten für alle Modi, wie bisher. Ein: Die Reiter "Alle Modi", "Anwesend", "Abwesend" und "Nacht" sind wählbar, und jeder Modus kann für **alle** Sensor-Optionen eigene Werte haben (immer aktiv, darf offen sein, umgehen, scharf sobald geschlossen, Ausfall gilt als Alarm, braucht zweiten Sensor, stiller Alarm). Der Reiter eines Modus zeigt die Tabelle mit allen Optionen als Kästchen (ein Punkt markiert einen eigenen Wert dieses Modus), das Blatt eines Sensors zeigt die Werte des gewählten Modus mit Herkunft ("Eigener Wert für Abwesend" / "Wie bei Alle Modi") und "zurück zu Alle Modi". Ohne eigenen Wert gilt der Wert für alle Modi, dann die Voreinstellung der Sensorart. Beim Ausschalten bleiben die Werte erhalten (sie gelten nur nicht). Teil des Entwurfs und der Sicherung.
- **Neue Sensor-Option "Beim Scharfschalten umgehen":** Ist der Sensor beim Scharfschalten offen und darf nicht offen sein, wird er bis zum Deaktivieren übergangen, statt das Scharfschalten zu verhindern. Sie gehört auch zu den Voreinstellungen je Sensorart.

### Entfernt

- **Die Einstellung "Offener Sensor beim Scharfschalten"** (verhindern oder umgehen) der Alarmanlage, im Panel und im Optionsdialog von Home Assistant. Das entscheidet jetzt jeder Sensor und, wenn du willst, jeder Modus. Bestehende Alarmanlagen behalten ihr Verhalten: Ein früheres "Umgehen" wird einmal auf die Option "Umgehen" der Sensoren übertragen (je Modus, wenn die Modi sich unterschieden); die alten Werte verschwinden.

## [0.31.0] - 2026-11-09

Meldungen können in Home Assistant stehen bleiben, "Nur melden" heisst neu "Stiller Alarm", und die Scrollposition springt nicht mehr.

Nicht veröffentlicht; enthalten in 0.32.0.

### Hinzugefügt

- **Als Benachrichtigung in Home Assistant stehen lassen** (Konfiguration › Benachrichtigungen): Jede Art, Alarm und Wartung, kann zusätzlich in der Glocke von Home Assistant erscheinen. Sie bleibt, bis jemand sie wegklickt, unabhängig von den Empfängern; dieselbe Art ersetzt ihren eigenen Eintrag (die Alarmmeldung wird durch "Alarm beendet" ersetzt). Die Einstellung kann auch je Modus abweichen, wo es Meldungen je Modus gibt. Teil der Sicherung.

### Geändert

- **Die Sensor-Option "Nur melden" heisst "Stiller Alarm"** überall (Option, Hinweise, Liste).

### Behoben

- **Sensoren hinzufügen scrollt nicht mehr nach oben:** Im Fenster "Sensoren hinzufügen" bleibt die Liste stehen, wenn du einen Sensor antippst, und Fenster behalten ihre Scrollposition, wenn sie neu gezeichnet werden.
- **Tabellenkopf und Blatt oben nicht mehr abgeschnitten:** Die festen Teile oben (Reiter, Unterreiter, Werkzeugleiste) verdecken die ersten Zeilen nicht mehr; ihr Abstand gehört zu den Teilen selbst und ist darum beim Scrollen gleich.

## [0.30.0] - 2026-11-09

Darstellungsfehler in der Sensortabelle und im Ablauf der Aktionen behoben.

### Behoben

- **Sensortabelle:** Auf einem breiten Bildschirm behält die Tabelle ihre Breite, und die Kästchen bleiben an ihrem Platz, wenn die Optionen eines Sensors aufgehen (das Blatt steht daneben). Papierkorb und Pfeil stehen auf einer Zeile, der Pfeil ganz rechts.
- **Feste Teile oben** (Reiter, Unterreiter, Werkzeugleiste, Spaltenkopf) schieben sich beim Scrollen nicht mehr übereinander; sie werden neu gemessen, wenn sich ihre Höhe ändert (zum Beispiel wenn das Logo geladen ist).
- **Ablauf der Aktionen:** Die Symbole "Alarm beginnt" und "Alarm endet" sind undurchsichtig, die Linie scheint nicht mehr durch.

## [0.29.0] - 2026-11-09

Eigene Meldungswerte je Modus für alles, was passiert, während die Anlage scharf ist.

Enthält die Änderungen aus 0.28.0.

### Hinzugefügt

- **Meldungen je Modus** (Konfiguration › Benachrichtigungen › Meldungen): Unterreiter "Alle Modi", "Anwesend", "Abwesend", "Nacht". Die Arten, die nur im scharfen Zustand vorkommen (**Stiller Alarm**, **Eingangsverzögerung**, **Scharf geschaltet**, **Sensor nicht erreichbar, während scharf**), können je Modus eigene Werte haben (an/aus, Kritisch, Lautstärke, eigene Testmeldung). Ohne eigenen Wert gilt der Wert von "Alle Modi"; jede Art zeigt ihre Herkunft ("Eigener Wert für diesen Modus" / "Wie bei Alle Modi") mit "Zurücksetzen", und "Alle Modi" weist auf die Modi mit eigenen Werten hin. Teil des Entwurfs und der Sicherung, vom Server geprüft.

## [0.28.0] - 2026-11-09

Die Update-Funktion ist entfernt, "Alarm endet" hat eine eigene Meldung, und die Sensortabelle zeigt "Immer aktiv".

Nicht veröffentlicht; enthalten in 0.29.0.

### Entfernt

- **Die ganze Update-Funktion** (Konfiguration › Updates, die tägliche Prüfung, die Entität von HACS, die Meldung "Update verfügbar" unter Reparaturen und bei den Meldungsarten, "Updates automatisch installieren", die Release Notes im Panel und die Einstellungen in der Sicherung). Aktualisiert wird über HACS wie bei jeder Integration. Alte Einstellungen und die alte Meldung unter Reparaturen verschwinden von selbst.

### Hinzugefügt

- **Element "Alarm endet"** am Ende jedes Ablaufs (Konfiguration › Aktionen, je Modus) mit einer optionalen **eigenen Meldung**, wenn jemand deaktiviert: dieselben Optionen wie die Alarmmeldung (Titel und Text mit Platzhaltern, Vorschau, Kritisch, Lautstärke, Klickziel; ohne Knöpfe), in einem Fenster wie bei den Schritten, mit Testknopf. Die Meldung ersetzt die Standardmeldung "Alarm beendet" (gleicher tag, ersetzt also die Alarmmeldung auf dem Handy). Teil der Sicherung. Ob Geräte nach dem Alarm zurückkehren, entscheidet allein "Rückgängig beim Deaktivieren/Quittieren" im jeweiligen Schritt.
- **"Immer aktiv" als Kästchen** in der Sensortabelle unter Konfiguration › Sensoren (und als Knopf auf den Karten am Handy): zeigt den wirksamen Wert; ein Klick setzt einen eigenen Wert für diesen Sensor.
- **Filter nach Sensorart** (Aufklappmenü) in der Sensorliste der Übersicht.
- **Übersicht bleibt im Blick:** Bei hohem Fenster bleiben die Karten der Alarmanlagen, die Filter und der Spaltenkopf beim Scrollen stehen.

### Geändert

- **Sensortabelle (Konfiguration):** Pfeil und Löschsymbol stehen nebeneinander, der Pfeil ganz rechts; die Spalten Integration und Batterie entfallen, damit es übersichtlich bleibt.
- **Ablauf der Aktionen:** Die Linie läuft nicht mehr durch die Karten und endet bei "Alarm endet", das ein farbiges Symbol hat.
- **Lautstärkeregler** höchstens halb so breit; **Rollbalken in Fenstern** mit mehr Abstand zum Rand.
- **Fenster:** Der Spaltenkopf der Tabellen wird nicht mehr von der Werkzeugleiste verdeckt.
- **"Sensor meldet (kein Alarm)" heisst neu "Stiller Alarm"**, und das Kapitel "Alarmmeldungen" heisst "Meldungen" (Konfiguration › Benachrichtigungen).

## [0.27.0] - 2026-11-09

Ein Element "Alarm endet" am Ende jedes Ablaufs bestimmt, was Deaktivieren tut.

Enthält die Änderungen aus 0.24.0, 0.25.0 und 0.26.0.

### Behoben

- **Die Ansicht springt nicht mehr nach oben**, wenn der Bildschirm neu gezeichnet wird (Sensoren markieren, Sensoren hinzufügen, Fenster schliessen): Die Scrollposition bleibt innerhalb derselben Ansicht erhalten, und ein schliessendes Fenster kehrt zur Position beim Öffnen zurück.

### Hinzugefügt

- **Element "Alarm endet"** am Ende jedes Ablaufs (Konfiguration › Aktionen, je Modus): die Wahl "Beim Deaktivieren/Quittieren": **Stoppen, markierte Schritte rückgängig** (wie bisher, Standard), **Stoppen, alle Schritte rückgängig** (alle Geräte, die die Schritte verändert haben, kehren in den Zustand vor dem Alarm zurück, unabhängig von der Einstellung je Schritt) oder **Nur stoppen, nichts rückgängig** (alle Schritte stoppen und Alarmtöne verstummen, geschaltete Geräte bleiben). Die Wahl gehört zum Entwurf, zur Sicherung und zu den Daten der Anlage; der Standard wird nicht gespeichert.

## [0.26.0] - 2026-11-09

Strukturierte Fenster mit Schliessen-Knopf und festen Knöpfen, feste Kopfzeile mit sortierbarer Liste, freie Spaltenwahl je Gerät, Filter "Belegung" und Voreinstellungen für alle Sensoren übernehmbar.

Nicht veröffentlicht; enthalten in 0.27.0.

### Hinzugefügt

- **Fenster (Popups) wie in Device Panel:** Jedes Fenster hat oben rechts einen runden Schliessen-Knopf (x), und die Knöpfe unten (Abbrechen, Übernehmen, Speichern …) bleiben im Blick, während der Inhalt scrollt. "Abbrechen", das x und Escape fragen "Änderungen verwerfen?", wenn etwas eingegeben oder geändert wurde (Aktionsschritt, Sensorauswahl, Voreinstellungen, neuer Code).
- **Feste Kopfzeile:** Titelleiste mit Reitern, Unterreiter, Werkzeugleiste und der Spaltenkopf der Sensortabellen bleiben beim Scrollen stehen; es scrollt nur die Liste.
- **Nach Spalte sortieren:** Ein Klick auf einen Spaltenkopf der Sensorliste sortiert danach (ein zweiter Klick kehrt um, ein Pfeil zeigt die Richtung); jede Spalte lässt sich sortieren (Zustand, Batterie, Prognose, Empfang, Firmware, Modell, Integration, letzte Änderung, Bereich, Zonen). Leere Werte stehen immer am Ende. Die Kopfzeile ist prägnanter. Die Wahl steht auch im Fenster "Ansicht" als Aufklappmenü.
- **Filter "Belegung":** Bewegungs-, Belegungs- und Anwesenheitssensoren haben einen eigenen Filter; "Offen" zählt sie nicht mehr mit.
- **Sensorzeile überall antippen** in Konfiguration › Sensoren (auf dem Handy auch die Karte) öffnet die Optionen; Kästchen, Schalter und Knöpfe in der Zeile behalten ihre Aufgabe.
- **"Auf alle Sensoren anwenden"** bei den Voreinstellungen je Sensorart: löscht die eigenen Werte aller Sensoren, damit jeder Sensor den Voreinstellungen folgt (mit Warnung und Anzahl der betroffenen Sensoren).
- **Logo** der Integration neben den Reitern.
- **"Rückgängig beim Deaktivieren/Quittieren"** (vorher "Beim Deaktivieren in den vorherigen Zustand zurück") mit klarem Hinweis bei jeder Aktion, wo es sinnvoll ist (Gerät schalten, Alarmton, Eigene Aktion mit Geräten). Nicht bei "Szene oder Skript", deren Wirkung sich nicht allgemein rückgängig machen lässt.

### Geändert

- **Alarmton:** Der neue Schritt ist standardmässig "Nicht abwarten", der nächste Schritt startet also sofort; bestehende Schritte bleiben wie gespeichert.
- **Aufklappmenüs sehen überall gleich aus** (eigener Pfeil mit Abstand zum Rand); die Wahl der Alarmanlage in der Konfiguration ist auffällig.
- **Breite Bildschirme:** Der Inhalt ist höchstens 1680 px breit, links und rechts bleibt Weissraum.
- **Dialog der Push-Meldung** in Kapiteln mit Strich vor dem Titel (Meldung, Zustellung, Klickziel, Aktionen); das Design gilt in allen Aktionsdialogen.

## [0.25.0] - 2026-11-09

Die Sensorliste auf der Übersicht funktioniert wie die Liste in Device Panel (eigene Spalten für Handy und Computer), und der Alarm dauert, bis er quittiert wird.

Nicht veröffentlicht; enthalten in 0.27.0.

### Hinzugefügt

- **Sensorliste wie in Device Panel:** Die Liste ist die Standardansicht, am Computer und auf dem Handy. Spalten werden für den **Computer** und das **Handy** getrennt gewählt und angeordnet (Ansicht › "Für diesen Computer" / "Für das Handy"), mit eigener Sortierung, Richtung und Gruppierung, und pro Benutzer in Home Assistant gespeichert (zusätzlich im Browser als Rückfall). Spalten: Zustand, Batterie, Prognose, Empfang, Firmware, Modell, Integration, letzte Änderung, Bereich, Zonen. Das Handy bekommt standardmässig einen kompakten Satz (Zustand, Batterie, Empfang, Firmware).
- **Kartenansicht ist optional** auf beiden Geräten (Umschalter "Liste / Karten"); die Karten zeigen die für das Gerät gewählten Felder.

### Geändert

- **Der Alarm dauert, bis er quittiert wird:** Der Zustand "Alarm" bleibt, bis jemand deaktiviert, in jedem Modus und auch bei immer aktiven Sensoren. Die Einstellung "Alarmdauer" ist aus dem Panel, dem Optionsdialog und den Alarmanlagen entfernt. Wie lange eine Sirene oder ein Alarmton läuft, steht im Schritt der Aktionen (Alarmton: "Dauer"). Deaktivieren stoppt weiterhin alle Schritte und stellt die Geräte zurück. Alte Werte in den Optionen oder in einer Sicherung werden ignoriert.
- **Die Vorschau der Pushmeldung** steht jetzt direkt unter den Platzhaltern, vor den Optionen zur Zustellung.
- **Verständlichere Beschriftung der Knöpfe der Pushmeldung** (Konfiguration › Aktionen, Schritt "Push-Meldung"): Die Gruppe heisst "Aktionen der Pushmeldung", jeder Eintrag sagt, dass er als Knopf unter der Meldung erscheint und was er tut. Der Hinweis zum Alarmton erwähnt die Alarmdauer nicht mehr.
- **Die Ebene "Immer aktiv" entfällt** in Konfiguration › Anlage › "Einstellungen je Modus": Sie enthielt nur die Alarmdauer. Die Aktionen für "immer aktiv" bleiben in Konfiguration › Aktionen.

## [0.24.0] - 2026-11-09

Nicht veröffentlicht; enthalten in 0.27.0.

### Geändert

- **Alle Reiter- und Auswahlleisten folgen dem Design von Device Panel** (Design-Regel "Auswahlknöpfe"): gleich breite Felder mit 2 px Abstand, 3 px Innenabstand und 14 px Rundung, die Leiste in 7 % Textfarbe über der Kartenfarbe, das gewählte Feld als Kapsel in der Farbe des Seitengrunds mit dünnem Innenrand, der gewählte Reiter in der Akzentfarbe (Schrift 500). Die Kapsel gleitet in 0,46 s mit leichtem Nachschwingen zum neuen Reiter und ist unterwegs etwas durchscheinend.
- **Neuzeichnen unterbricht das Gleiten nicht:** Das Panel merkt sich die letzte Lage jeder Kapsel und fährt von dort weiter, auch wenn die Leiste mitten in der Fahrt neu gezeichnet wird (kein Sprung zurück). Ohne gewählten Reiter gibt es keine Kapsel. Bei "Bewegung reduzieren" im System steht die Kapsel sofort am Ziel. Jede Leiste hat einen eigenen Schlüssel, zwei Leisten teilen sich nie eine Lage.
- **Handy:** Tippfläche mindestens 44 px, die Leisten füllen die Breite, ab fünf Reitern vier Spalten in Zeilen (bei schmalen Handys drei). Kleine Leisten (zum Beispiel der Umschalter Liste / Karten) bleiben so breit wie ihr Inhalt.
- **"Offener Sensor beim Scharfschalten" ist ein Aufklappmenü** (Konfiguration › Anlage › Verhalten) statt zwei Reitern: Reiter wirkten dort zu nah an der Navigation und verwirrten.

### Behoben

- **"Letzte Änderung" in der Sensorliste** springt nicht mehr auf den Zeitpunkt des letzten Neustarts von Home Assistant. Nur ein Wechsel zwischen offen und zu zählt; "nicht verfügbar" und zurück (Neustart, Funkabbruch) nicht. Alarmageddon merkt sich die Zeit selbst und liest für Sensoren ohne gemerkte Zeit einmal den Verlauf (Recorder, letzte 90 Tage); ohne echten Wechsel in dieser Zeit zeigt die Liste "–".


## [0.23.0] - 2026-11-08

Enthält die Änderungen aus 0.22.0.

### Hinzugefügt

- **Kartenlayout für die Sensorliste** (Übersicht): ein Umschalter "Liste / Karten" neben "Ansicht". Die Karten zeigen je Sensor eine kleine Karte mit allen Angaben der gewählten Spalten (Zustand, Batterie, Prognose, Empfang, Firmware, Modell, Integration, letzte Änderung, Zonen), als Raster und wie die Liste gruppiert. Auf dem Handy gelten immer die Karten, sie folgen der Breite.
- **Klickziel der Alarmmeldung** (Konfiguration › Aktionen, Schritt "Push-Meldung"): Standardmässig öffnet ein Tipp das Protokoll mit dem laufenden Alarm (was seit dem Auslösen wann passiert ist, die Ansicht aktualisiert sich alle 5 Sekunden). Alternativ die Übersicht oder ein eigener Pfad in Home Assistant (zum Beispiel `/lovelace/alarm`). Der Knopf "Öffnen" nutzt dasselbe Ziel.
- **"Wartet auf das Ende" / "Läuft nebenher" an jedem Schritt** des Ablaufs: Ein Schalter an der Karte stellt es mit einem Tipp um, und nach einem Schritt, der nebenher läuft, ist die Verbindung zum nächsten gestrichelt, so sieht man den Ablauf auf einen Blick.
- **Durchsuchbare Auswahl** bei "Art" und "Aktion" einer eigenen Aktion: Tippen filtert die Liste.
- **Sensoren hinzufügen** (Konfiguration › Sensoren › "Sensoren hinzufügen"): dieselben Filterpillen wie die Sensorliste (Alle, Türen & Fenster, Bewegung, Weitere) und ein höheres Suchfeld.
- Das Protokoll aktualisiert sich alle 5 Sekunden, solange es offen ist (vorher nur bei laufendem Alarm).

### Geändert

- **Filterpillen haben Abstand** (auch zwischen den Zeilen, wenn sie umbrechen).
- **Das Kapitel "Alarmmeldung" in Konfiguration › Benachrichtigungen entfällt** (die Einstellungen stehen im Push-Schritt, ein weiterer Hinweis braucht es nicht).

### Behoben

- **Die Alarmanlage wurde nach dem Hinzufügen von Sensoren vergessen** ("Noch keine Alarmanlage", und das Panel hing): Home Assistant lädt die Alarmanlage beim Speichern neu, und das Seitenpanel wurde dabei entfernt und neu angelegt. Das Panel bleibt jetzt stehen; die Oberfläche behält die letzten Daten und zeigt die Ladeanzeige (dieselbe wie Device Panel: gedimmter Inhalt, drei drehende Punkte), bis das Neuladen fertig ist. Das Seitenpanel verschwindet erst, wenn die letzte Alarmanlage entfernt wird.

## [0.22.0] - 2026-11-08

Nicht veröffentlicht; enthalten in 0.23.0.

### Hinzugefügt

- **Zeitraum im Protokoll** (Reiter Protokoll): "Alles", "Letzte 3 Stunden", "Letzte 24 Stunden", "Heute", "Gestern", "Letzte 7 Tage", "Letzte 30 Tage", "Tag wählen …" (mit dem Datumsfeld zu einem Tag springen) und "Zeitraum wählen …" (von, bis). Bei mehreren Alarmanlagen lässt sich auch nach Alarmanlage filtern. Die Liste zeigt, wie viele Ereignisse und Alarme passen. Der Zeitraum wird pro Browser gemerkt.
- **Export des Protokolls** als CSV (Semikolon und BOM, öffnet sich in Excel richtig) oder JSON. Der Export enthält genau das, was der gewählte Zeitraum und die gewählte Alarmanlage zeigen: die Ereignisse und die Zeitachsen der Alarme (CSV: eine Zeile je Eintrag mit Zeit, Alarmanlage, Art, Beschreibung, Sensor, Person und dem Alarm, zu dem er gehört). Die Liste auf dem Bildschirm zeigt die neuesten 300 Ereignisse; der Export enthält alle.

### Geändert

- **Das Protokoll behält mehr:** bis zu 1000 Ereignisse und 30 Alarme je Alarmanlage (vorher 50 und 20), damit Zeiträume wie "Letzte 30 Tage" etwas bringen.

## [0.21.0] - 2026-11-08

Nicht veröffentlicht; enthalten in 0.23.0.

### Hinzugefügt

- **Symbol der Integration in den Meldungen:** Jede Meldung von Alarmageddon (Alarm, Sensoren, Wartung, Update) trägt das Symbol der Integration. Android zeigt es als Symbol der Meldung. iOS zeigt immer das Symbol der Home-Assistant-App; das lässt sich von einer Integration nicht ersetzen. Das Symbol liefert Home Assistant ohne Anmeldung aus (`/alarmageddon_icon.png`).

## [0.20.0] - 2026-11-08

Nicht veröffentlicht; enthalten in 0.23.0.

### Geändert

- **Alarmmeldung nur im Push-Schritt** (Konfiguration › Aktionen, "Push-Meldung"): Kritisch, Lautstärke und die Knöpfe "Öffnen", "Sirene stumm" und "Deaktivieren" stellst du dort ein, zusammen mit Titel und Text, für jeden Modus und Push-Schritt getrennt. In Konfiguration › Benachrichtigungen gibt es die Art "Alarm" und das Kapitel "Knöpfe in der Meldung" nicht mehr; ein Hinweis mit Knopf führt zu den Aktionen.
- **Bestehende Alarmanlagen verhalten sich wie bisher:** Ein Push-Schritt ohne eigene Werte nutzt die früheren globalen Werte (Kritisch, Lautstärke, Knöpfe), bis du sie im Schritt änderst.
- **Ein Knopf wirkt nur, wenn die Meldung ihn anbietet.** Das wird aus der Konfiguration abgeleitet und wirkt darum auch nach einem Neustart von Home Assistant bei einer Meldung, die noch auf dem Handy steht.
- **Die Alarmmeldung lässt sich nicht mehr abschalten:** Sie geht immer raus (ein früheres "aus" bei der Art "Alarm" zählt nicht mehr). Ohne Push-Schritt in den Aktionen geht eine Standardmeldung raus (kritisch, Knopf "Öffnen").

## [0.19.0] - 2026-11-08

Nicht veröffentlicht; enthalten in 0.23.0.

### Hinzugefügt

- **Eigener Titel und Text der Alarmmeldung** (Konfiguration › Aktionen, Schritt "Push-Meldung", mit dem Stift öffnen): Der Standardtext steht in den Feldern und lässt sich beliebig ändern. Die Platzhalter `{name}` (Alarmanlage), `{sensor}` (auslösender Sensor), `{time}` (Uhrzeit) und `{mode}` (Modus) fügt man mit einem Tipp ein, beim Alarm werden sie gefüllt; eine Vorschau zeigt die Meldung mit echten Namen. "Standardtext wiederherstellen" bringt den Standard zurück. Ein unveränderter Text wird nicht gespeichert und folgt so weiter der Sprache von Home Assistant. Knöpfe, Kritisch und Lautstärke kommen wie bisher aus Konfiguration › Benachrichtigungen.

## [0.18.0] - 2026-11-08

Nicht veröffentlicht; enthalten in 0.23.0.

### Geändert

- **Alarmton: Dauer statt Wiederholungen** (Konfiguration › Aktionen): "Wie lange es klingeln darf" in Sekunden (mit Schnellwahl 10 s, 30 s, 1 min, 5 min) oder "Bis die Alarmanlage deaktiviert wird": Der Ton wiederholt sich dann ohne Ende, bis jemand deaktiviert, die Sirene stumm schaltet oder die Alarmdauer endet. Ist die Zeit um, werden die Medienplayer gestoppt, damit der Ton nicht ausklingt. Bestehende Schritte mit Wiederholungen funktionieren weiter (angezeigt als passende Sekundenzahl, gespeichert wie bisher, bis du sie bearbeitest).
- **"Sirene stumm" wirkt immer:** Der Knopf in der Meldung stoppt jetzt auch dann die Medienplayer, wenn alle Schritte der Aktionen schon durch sind, ein Ton aber noch klingen könnte, und er wirkt bei einem Ton ohne Ende.

## [0.17.0] - 2026-11-08

Nicht veröffentlicht; enthalten in 0.23.0.

### Hinzugefügt

- **"Nicht abwarten"** (Konfiguration › Aktionen, je Schritt der Art Gerät schalten, Alarmton, Szene oder Skript, Eigene Aktion): Der nächste Schritt startet sofort und nicht erst, wenn dieser zu Ende ist. Für einen sehr langen Alarmton oder ein träges Gerät, damit die folgenden Schritte nicht aufgehalten werden. Deaktivieren stoppt auch Schritte, die nebenher laufen. Ein fehlerhafter Schritt hält die anderen nie auf, mit oder ohne die Option (wie bisher). Schritte, die nebenher laufen, werden nach einem Neustart von Home Assistant mitten im Alarm nicht fortgesetzt; die Schritte danach schon.

### Behoben

- **Leiste mit Speichern unten:** Bei Seiten mit wenig Inhalt (zum Beispiel ein Alarm ohne Schritte) sitzt die Leiste mit "Abbrechen" und "Speichern" jetzt am unteren Fensterrand statt mitten im Bild; der Abstand darüber bleibt.


## [0.16.0] - 2026-11-08

Nicht veröffentlicht; enthalten in 0.23.0.

### Hinzugefügt

- **Knöpfe der Alarmmeldung mit eigenen Schaltern** (Konfiguration › Benachrichtigungen, Kapitel "Knöpfe in der Meldung"): "Öffnen" (standardmässig an), "Deaktivieren" (standardmässig aus, wie bisher) und neu "Sirene stumm" (standardmässig aus). "Sirene stumm" stoppt alle Schritte der Alarmaktionen und stellt die Geräte zurück; die Alarmanlage bleibt im Alarm, bis jemand deaktiviert. Es wirkt nur bei einem echten Alarm mit laufenden Aktionen, die letzten Ereignisse und die Zeitachse des Alarms zeigen es.

### Behoben

- **Eigene Aktion im Aktionen-Editor** zeigte die technischen Namen von Home Assistant (`cover.set_cover_position`, Feld `speed`). Arten, Aktionen, Beschreibungen, Feldnamen und Auswahlwerte erscheinen jetzt in deiner Sprache, geholt bei Home Assistant wie in dessen eigener Oberfläche; wo Home Assistant keine Übersetzung hat, wird der Name lesbar gemacht ("Set cover position").
- **Abstände:** Das letzte Element einer Seite klebt nicht mehr an der Leiste mit "Abbrechen" und "Speichern"; Hinweise, Warnungen und die Zeilen mit "Testmeldung" haben mehr Platz.


## [0.15.0] - 2026-11-08

Nicht veröffentlicht; enthalten in 0.23.0.

### Geändert

- **Nicht erreichbare Sensoren an einer Stelle** (Konfiguration › Benachrichtigungen, Kapitel "Wartungsmeldungen"): Die beiden Einträge "Sensor im scharfen Zustand nicht erreichbar" und "Sensor nicht erreichbar" sind jetzt eine Karte "Sensor nicht erreichbar" mit zwei Fällen, je mit eigenem Schalter, Kritisch, Lautstärke und Testmeldung: "Während die Anlage scharf ist" (wird sofort gemeldet, geht an die Empfänger für Alarme) und "Längere Zeit ausgefallen" (nach der eingestellten Zeit, auch bei deaktivierter Anlage, geht an die Empfänger für Wartung). Einstellungen und Empfänger bleiben unverändert.
- **Bessere Erklärungen:** "Sensor meldet (kein Alarm)" sagt jetzt, dass statt eines Alarms nur diese Meldung rausgeht, höchstens eine pro Sensor und Minute, und wo die Option "Nur melden" gesetzt wird (pro Sensor).

## [0.14.0] - 2026-11-08

Nicht veröffentlicht; enthalten in 0.23.0.

### Geändert

- **Sensorliste ist eine Auswahl** (Konfiguration › Sensoren): Die Liste zeigt nicht mehr jeden Sensor, den Home Assistant kennt; so blieben Sensoren sichtbar, die mit einer Alarmanlage nichts zu tun haben. "Sensoren hinzufügen" öffnet ein Fenster mit allen Sensoren, die Alarmageddon erkennt (Suche, nach Bereich gruppiert); du wählst die, die zu dieser Alarmanlage gehören, und nimmst sie auf. Jede Alarmanlage hat ihre eigene Liste.
- **Aus der Liste entfernen:** je Sensor mit dem Papierkorb-Knopf (oder im Seitenblatt des Sensors). Zonen, Eingangsverzögerung und eigene Optionen dieses Sensors werden gelöscht; er lässt sich jederzeit wieder aufnehmen.
- **Bestehende Alarmanlagen:** Sensoren, die schon in einer Zone stehen oder eigene Optionen haben, bleiben in der Liste; alle anderen müssen einmal hinzugefügt werden. Für Alarm, Zonen und Übersicht ändert sich nichts.
- Die Liste ist Teil der Sicherung.

## [0.13.0] - 2026-11-08

Nicht veröffentlicht; enthalten in 0.23.0.

### Hinzugefügt

- **Aktionen und Meldungen in der Zeitachse des Alarms:** Jeder gestartete Schritt der Alarmaktionen (Meldung, Aktion mit Geräten, Alarmton, Warten) und jede Meldung, die während des Alarms rausgeht, erscheint im Reiter Protokoll in der Reihenfolge mit den Sensoren. Schritte eines Testlaufs sind mit "Test" markiert.

## [0.12.0] - 2026-11-08

Protokoll als eigener Reiter mit grafischer Zeitachse für jeden Alarm.

Enthält die Änderungen aus 0.7.0, 0.8.0, 0.9.0, 0.10.0 und 0.11.0.

### Hinzugefügt

- **Alarm-Aufzeichnung:** Jeder Alarm wird vom ersten Auslöser (Eingangsverzögerung oder Alarm) bis zum Quittieren durch Deaktivieren aufgezeichnet. Die Aufzeichnung enthält die Zustandswechsel und jede Änderung der Sensoren der Alarmanlage (angesprochen, wieder ruhig, nicht erreichbar, auch Sensoren, die nur melden) mit der Uhrzeit. Sie läuft nach einem Neustart von Home Assistant mitten im Alarm weiter. Auch Eingangsverzögerungen, die mit dem Deaktivieren enden, werden aufgezeichnet. Höchstens 20 Alarme je Alarmanlage und 300 Einträge je Alarm; bei einem flatternden Sensor bleiben die ersten Einträge (die Ursache) und das Ende. Die Aufzeichnungen sind Laufzeitdaten und nicht Teil der Sicherung.
- **Reiter Protokoll** auf der Startseite: Jeder Alarm als Karte mit Zeitachse (eine Bahn je Sensor mit einem Balken für die Zeit, in der er angesprochen hat, Linien für Eingangsverzögerung, Alarm und quittiert, Zeitachse) und darunter die Reihenfolge mit Uhrzeit und Abstand zum Anfang. Ein laufender Alarm aktualisiert sich alle 5 Sekunden; der neueste Alarm ist offen, ältere sind zugeklappt.

### Geändert

- **Letzte Ereignisse** sind von der Übersicht in den Reiter Protokoll gewandert ("Alle Ereignisse", bis zu 100 über alle Alarmanlagen).

## [0.11.0] - 2026-11-08

Nicht veröffentlicht; enthalten in 0.12.0.

### Geändert

- **Aktionen-Editor neu gebaut** (Konfiguration › Aktionen): Die Bausteine sind "Push-Meldung", "Gerät schalten", "Alarmton abspielen", "Warten", "Szene oder Skript" und "Eigene Aktion". Nirgends mehr JSON.
  - **Gerät schalten** liest bei Home Assistant, was das Gerät kann: Man wählt Geräte (Suche, Gewählte als Pille mit x) und sieht dann nur passende Aktionen (ein/aus/umschalten, Rollläden öffnen/schliessen, Schlösser ver-/entriegeln) und beim Einschalten die Einstellungen, die das Gerät wirklich unterstützt (Helligkeit, Farbtemperatur, Position des Rollladens, Ventilatorstufe, Temperatur und Modus eines Thermostats), je mit Regler oder Dropdown. Nicht eingeschaltete Einstellungen bleiben, wie sie sind.
  - **Eigene Aktion** listet jede Aktion von Home Assistant mit ihren Feldern (Text, Zahl mit Regler, Auswahl, Entitäten-Dropdown, Schalter). Pflichtfelder sind markiert und werden geprüft. Werte von Feldern, die der Editor nicht zeigen kann, bleiben erhalten.
  - **Alarmton abspielen:** Medienplayer über ein Suchfeld mit Pillen, der Ton als Dropdown, daneben Abspielen und Pause (klar als Vorschau auf diesem Handy oder Computer gekennzeichnet, nicht auf der echten Anlage), Lautstärke und Wiederholungen mit Regler und Feld.
  - Bestehende Schritte erscheinen in den neuen Bausteinen, ohne dass sich die gespeicherten Daten ändern.
- Suchfelder im Editor behalten beim Tippen den Fokus; die Liste ist nur offen, solange das Feld benutzt wird.

### Hinzugefügt

- **Testknopf je Schritt:** führt nur diesen Schritt auf den echten Geräten aus, nach einer Rückfrage. Der Test des ganzen Ablaufs bleibt wie bisher.
- **Umordnen per Ziehen:** Jeder Schritt hat einen Griff; nach oben oder unten ziehen (Finger oder Maus), die Pfeiltasten gehen auch. Das Verschieben gehört wie jede Änderung zum Entwurf.

## [0.10.0] - 2026-11-08

Nicht veröffentlicht; enthalten in 0.12.0.

### Geändert

- **Einstellungen je Modus** (Konfiguration › Anlage): "Anwesend", "Abwesend", "Nacht" oder "Immer aktiv" wählen und die Werte dieses Modus einstellen: Ausgangsverzögerung, Eingangsverzögerung, Alarmdauer, Verhalten bei offenen Sensoren und das Bestätigungsfenster der Zwei-Sensor-Bestätigung. "Immer aktiv" ist der Alarm eines immer aktiven Sensors (Rauch, Wasser), während die Anlage deaktiviert ist, und hat nur die Alarmdauer. Jeder Modus behält seine eigenen Werte, auch wenn er abgeschaltet ist.
- **Bestehende Anlagen verhalten sich wie bisher:** Solange ein Modus keinen eigenen Wert hat, gilt für ihn der gemeinsame Wert früherer Versionen.
- **Der Optionsdialog von Home Assistant** setzt gemeinsame Werte: Ein dort geänderter Wert gilt danach für alle Modi; unveränderte Werte lassen die Werte je Modus in Ruhe.
- Die Sicherung enthält die Werte je Modus.

## [0.9.0] - 2026-11-08

Nicht veröffentlicht; enthalten in 0.12.0.


Meldungen neu aufgebaut: jede Meldungsart hat eigene Einstellungen, und ein Sensor kann melden statt auszulösen.

Enthält die Änderungen aus 0.7.0 und 0.8.0.

### Hinzugefügt

- **Einstellungen je Meldungsart** (Konfiguration › Meldungen): Jede Art (Alarm, Sensor meldet, Sensor im scharfen Zustand nicht erreichbar, Eingangsverzögerung, Scharfschalten nicht möglich, scharf, deaktiviert, Batterie schwach, Sensor nicht erreichbar, Update verfügbar) lässt sich ein- und ausschalten, kritisch oder nicht einstellen und hat ihre eigene Lautstärke (iOS). Jede Art hat einen eigenen Knopf "Testmeldung senden", der mit ihren gespeicherten Einstellungen hinausgeht: So hörst du, wie sie klingt.
- **Empfänger als Dropdown:** Einen Benachrichtigungsdienst im Dropdown wählen; gewählte erscheinen als Pille mit x. Getrennt für Alarme und Wartung. Eine Warnung erscheint, wenn eine Gruppe keinen Empfänger hat.
- **Nur melden** (neue Option pro Sensor): Spricht dieser Sensor im scharfen Zustand an, kommt eine Meldung (Art "Sensor meldet (kein Alarm)", standardmässig kritisch) statt eines Alarms. Für Sensoren, die oft ohne Einbruch ansprechen (Haustier, Sonnenlicht) oder deren Batterie zur Neige geht. Höchstens eine Meldung pro Sensor und Minute; die letzten Ereignisse zeigen sie. Nie voreingestellt; geht auf Wunsch auch bei "immer aktiven" Sensoren.

### Geändert

- **Meldungen in Kapiteln:** Empfänger, Alarmmeldungen, Wartungsmeldungen, Knöpfe in der Meldung.
- **Alte Einstellungen werden übernommen:** das einzelne "kritisch" und die "Lautstärke" früherer Versionen werden zu den Einstellungen von Alarm und "Sensor im scharfen Zustand nicht erreichbar"; ausgeschaltete Arten bleiben aus. Sicherungen früherer Versionen werden ebenso gelesen.
- Wartungsmeldungen und die Update-Meldung sind nur kritisch, wenn du das für ihre Art einschaltest (Standard: nein).

## [0.8.0] - 2026-11-08

Nicht veröffentlicht; enthalten in 0.12.0.


Neues Aussehen der Einstellungen wie in Device Panel, und beim Reiterwechsel geht nichts verloren.

Enthält die Änderungen aus 0.7.0.

### Geändert

- **Einstellungen in Kapiteln:** jedes Kapitel hat einen Titel mit Strich davor (Konfiguration › Anlage: Modi, Zeiten, Verhalten, Zeitplan, Codes pro Person, Sicherung; Updates: Version, Einstellungen).
- **Reiter gleiten:** Beim Wechsel zwischen den Reitern der Konfiguration gleitet die Seite von der Seite herein.
- **Beim Reiterwechsel geht nichts verloren:** Jeder Reiter behält seine ungespeicherten Änderungen, auch wenn du zur Übersicht und zurück gehst. Ein gelber Punkt am Reiter zeigt, wo noch etwas offen ist; "Abbrechen" und "Speichern" bleiben in jedem Reiter. Eine Rückfrage kommt nur dort, wo ein Entwurf wirklich ersetzt würde (andere Alarmanlage) und beim Neuladen oder Schliessen der Seite.

## [0.7.0] - 2026-11-08

Nicht veröffentlicht; enthalten in 0.12.0.


Updates aus dem Panel, wie in Device Panel.

### Hinzugefügt

- **Konfiguration › Updates:** zeigt die installierte und die neueste Version (GitHub und HACS), die Release Notes aller Versionen dazwischen (in deiner Sprache, aus dem CHANGELOG) und "Aktualisieren", das die neue Version über HACS installiert. Home Assistant startet nie von selbst neu: "Jetzt neu starten" erscheint, sobald die neue Version auf der Platte liegt, mit Rückfrage. Ein Punkt am Reiter zeigt, dass etwas wartet.
- **Tägliche Prüfung:** fragt einmal am Tag bei GitHub nach (die erste Prüfung zu einer zufälligen Zeit nach dem Start) und meldet eine neue Version unter Reparaturen. Lässt sich ausschalten.
- **Meldung "Update verfügbar"** an die Wartungs-Empfänger, einmal pro Version, unter Benachrichtigungen ein- und ausschaltbar.
- **Updates automatisch installieren:** standardmässig aus. Lädt die neue Version nach der täglichen Prüfung über HACS herunter; der Neustart bleibt bei dir. Benutzt wird nur die HACS-Entität dieses Repositorys.
- **Vorabversionen:** auf Wunsch angeboten (Standard: ja, solange eine Vorabversion installiert ist). HACS installiert sie nur mit seinem eigenen Schalter "Pre-release"; das Panel erklärt das und verlinkt auf das HACS-Gerät.
- Die Einstellungen der Updates gehören zur Sicherung.

## [0.6.0] - 2026-11-08

Zeitplan zum Scharfschalten und Deaktivieren, und die Modi einer Alarmanlage werden jetzt im Panel gewählt.

Enthält die Änderungen aus 0.3.0, 0.4.0 und 0.5.0.

### Hinzugefügt

- **Zeitplan:** pro Alarmanlage beliebig viele Zeiten unter Konfiguration › Anlage: "Anwesend", "Abwesend" oder "Nacht" scharf schalten oder deaktivieren, zu einer festen Uhrzeit an gewählten Wochentagen, jede Zeit einzeln ein- und ausschaltbar. Ein laufender Alarm oder eine Eingangsverzögerung wird per Zeitplan nie deaktiviert oder überschrieben (steht in den letzten Ereignissen). Offene Sensoren verhindern das Scharfschalten wie gewohnt, die Meldung "Scharfschalten nicht möglich" folgt. Ein Code ist nicht nötig. "Geändert von" zeigt "Zeitplan". Zeiten, die verstreichen, während Home Assistant aus ist, werden nicht nachgeholt.

### Geändert

- **Modi frei wählbar:** "Anwesend", "Abwesend" und "Nacht" lassen sich pro Alarmanlage unter Konfiguration › Anlage einzeln ein- und ausschalten (vorher nur "Nacht", und nur beim Einrichten oder in den Optionen). Mindestens ein Modus; Apple Home und die Übersicht bieten nur die eingeschalteten an. Ein abgeschalteter Modus behält Zone und Aktionen. Den Modus, in dem die Anlage gerade scharf ist, kann man nicht abschalten.

## [0.5.0] - 2026-11-08

Nicht veröffentlicht; enthalten in 0.6.0.

Wartungsmeldungen und Batterieprognose, Zwei-Sensor-Bestätigung gegen Fehlalarm, Codes pro Person und eine Sicherung aller Einstellungen.


### Hinzugefügt

- **Wartungsmeldungen:** schwache Batterien und dauerhaft nicht erreichbare Sensoren gehen an die Wartungs-Empfänger, für alle Alarmanlagen. Jedes Problem wird einmal gemeldet, mehrere gesammelt in einer Meldung; erneut erst, wenn die Batterie gewechselt wurde oder der Sensor wieder antwortet. Schwelle (Standard 20 %) und Zeit bis "nicht erreichbar" (Standard 60 Minuten) unter Konfiguration › Benachrichtigungen. Geprüft wird alle 15 Minuten.
- **Batterieprognose:** Die Sensorliste zeigt, wann eine Batterie schwach wird, berechnet aus dem Verlauf seit dem letzten Batteriewechsel (Recorder, letzte 90 Tage). Ohne genug Verlauf erscheint keine Prognose.
- **Zwei-Sensor-Bestätigung:** neue Option pro Sensor "Braucht einen zweiten Sensor". Im scharfen Zustand löst ein solcher Sensor nur aus, wenn ein weiterer Sensor mit dieser Option innerhalb des Bestätigungsfensters anspricht (Standard 60 Sekunden, Konfiguration › Anlage). Gegen Fehlalarm durch Haustiere oder Sonnenlicht. Standardmässig aus; Sensoren ohne diese Option lösen weiterhin allein aus, und während der Eingangsverzögerung gilt sie nicht. Eine nicht bestätigte Auslösung steht in den letzten Ereignissen.
- **Codes pro Person:** beliebig viele persönliche Codes pro Alarmanlage unter Konfiguration › Anlage, auf Wunsch mit einem Benutzer von Home Assistant verknüpft. "Geändert von", die letzten Ereignisse und die Meldungen zeigen die Person. Zwei Personen können nicht denselben Code haben. Codes werden nur als Hash gespeichert und nie angezeigt; der Hauptcode aus den Optionen gilt weiter.
- **Sicherung:** alle Einstellungen als Datei exportieren (Zonen, Verzögerungen, Optionen pro Sensor, Aktionen, Voreinstellungen, Benachrichtigungen) und wiederherstellen, mit Vorschau, welche Alarmanlagen gefunden werden (Zuordnung über den Namen). Codes sind nie Teil einer Sicherung.

### Geändert

- **Schwelle "Batterie schwach"** kommt aus den Benachrichtigungen und gilt gleich für Liste, Statuskachel und Wartungsmeldung.

### Behoben

- **Letzte Ereignisse:** "Scharfschalten nicht möglich" erschien als "deaktiviert".
- **Handy:** Die Auswahl "Offener Sensor beim Scharfschalten" wurde abgeschnitten.

## [0.4.0] - 2026-11-08

Nicht veröffentlicht; enthalten in 0.6.0.

Alarmaktionen als grafischer Ablauf pro Alarm, eigene Alarmtöne für Medienplayer und Benachrichtigungen mit kritischen Push-Meldungen.


### Hinzugefügt

- **Konfiguration › Aktionen:** ein Ablauf pro Alarmanlage und Alarm ("Anwesend", "Abwesend", "Nacht" und "immer aktiv" für Rauch, Wasser, Gas). Bausteine: Push-Meldung, Einschalten, Ausschalten, Rollläden öffnen und schliessen, Alarmton auf Medienplayern, Warten, Skript und jede Aktion von Home Assistant mit eigenen Daten. Schritte lassen sich an jeder Stelle einfügen, bearbeiten, verschieben und löschen; Änderungen sind ein Entwurf mit "Abbrechen" und "Speichern". Ein Ablauf mit eigenem Push-Schritt ersetzt die automatische Alarmmeldung, sie kommt nicht doppelt.
- **Alarmtöne:** fünf eigene Töne (Sirene, Alarm-Piepen, Hupe, Warnung, Gong) für Medienplayer wie Sonos, mit Vorhören im Panel, Lautstärke und Wiederholungen. Die Töne liefert Home Assistant selbst aus; der Medienplayer muss die lokale Adresse von Home Assistant erreichen.
- **Zurück in den Zustand davor:** Vor dem ersten Schritt merkt sich Alarmageddon den Zustand aller Geräte im Ablauf (ein/aus, Helligkeit, Position, Lautstärke, Quelle; bei Sonos zusätzlich den Sonos-Schnappschuss mit Gruppen). Deaktivieren oder das Ende der Alarmdauer stoppt alle Schritte und stellt markierte Geräte zurück. Bei Alarmtönen ist das standardmässig an. Das gilt auch nach einem Neustart von Home Assistant mitten im Alarm.
- **Test:** führt den Ablauf ohne Alarm aus und endet spätestens nach 60 Sekunden von selbst oder mit "Test stoppen". Ein echter Alarm lässt sich nicht im Ablauf stoppen, nur durch Deaktivieren.
- **Konfiguration › Benachrichtigungen (für alle Alarmanlagen):** Empfänger getrennt für Alarme und Wartungsmeldungen (jeder `notify`-Dienst, zum Beispiel die Companion App), kritische Alarmmeldung mit Lautstärke (iOS: kritisch, Android: Alarmkanal), Ereignisse (Alarm, Eingangsverzögerung, scharf, deaktiviert, Scharfschalten nicht möglich, Sensor im scharfen Zustand nicht erreichbar) und Testmeldungen.
- **Alarmmeldung:** mit Uhrzeit und auslösendem Sensor, Knopf "Öffnen"; "Alarm beendet" ersetzt nach dem Deaktivieren die Alarmmeldung auf dem Handy. Ein Sensor, der im scharfen Zustand nicht mehr erreichbar ist, wird kritisch gemeldet.
- **Knopf "Deaktivieren" in der Alarmmeldung:** standardmässig aus. iOS fragt nach Face ID oder dem Code des Geräts, Android nicht; das Panel weist darauf hin.

## [0.3.0] - 2026-11-08

Nicht veröffentlicht; enthalten in 0.6.0.

Neue Startseite mit einer Liste der Sensoren wie in Device Panel, ein Bereich Konfiguration mit Optionen pro Sensor und "Bereit zum Scharfschalten".

### Hinzugefügt

- **Optionen pro Sensor:** "Immer aktiv" (Rauch, Wasser, Gas lösen auch unscharf aus), "Darf beim Scharfschalten offen sein" (zum Beispiel ein Bewegungsmelder auf dem Weg zur Tür), "Scharf, sobald geschlossen" (das Schliessen der Haustür beendet die Ausgangsverzögerung nach wenigen Sekunden), "Ausfall gilt als Alarm" (nicht erreichbar im scharfen Zustand löst aus). Ohne eigenen Wert gilt die Voreinstellung der Sensorart.
- **Voreinstellungen je Sensorart:** Tür, Fenster, Bewegung, Rauch/Wasser/Gas, Glasbruch/Erschütterung/Sabotage und weitere, für alle Anlagen. Vorschlag: Türen "Scharf, sobald geschlossen", Bewegung "Darf beim Scharfschalten offen sein", Rauch/Wasser/Gas "Immer aktiv", Glasbruch/Erschütterung/Sabotage "Ausfall gilt als Alarm".
- **Bereit zum Scharfschalten:** eine Entität pro Modus (zum Beispiel "Bereit für Abwesend") mit den verhindernden Sensoren als Attribut; die Übersicht zeigt "Bereit für" je Modus.
- **Startseite:** oben die Steuerung aller Anlagen und eine Kachel mit dem Status ("Alles in Ordnung" oder Warnungen wie schwache Batterie und nicht erreichbare Sensoren; ein Tipp filtert die Liste). Darunter eine Liste aller zugeordneten Sensoren mit Suche, Filtern (Probleme, offen, Batterie schwach, nicht erreichbar, Anlage, Bereich) und Ansichtseinstellung (Spalten, Gruppierung, Sortierung, pro Browser gemerkt). Spalten: Bereich, Zonen, Zustand, Batterie, Empfang (dBm oder LQI), Firmware, Hersteller/Modell, Integration, letzte Änderung.
- **Konfiguration › Sensoren:** das Raster der Zonen wie bisher, mit einem Seitenblatt pro Sensor (Zonen, Eingangsverzögerung, Optionen mit Herkunft "Voreinstellung" oder "Eigener Wert" und Zurücksetzen), auf dem Handy als Blatt von unten. Knopf "Voreinstellungen" für die Voreinstellungen je Sensorart.
- **Konfiguration › Anlage:** Modus "Nacht", Ausgangsverzögerung pro Modus, Eingangsverzögerung, Alarmdauer und Verhalten bei offenen Sensoren direkt im Panel.
- **Sensorausfall im scharfen Zustand** steht in den letzten Ereignissen.

### Geändert

- **Reiter des Panels:** "Übersicht" und "Konfiguration" (vorher "Übersicht" und "Sensorgruppen").

## [0.2.0] - 2026-11-08

Seitenpanel mit einer Übersicht aller Alarmanlagen und grafischen Sensorgruppen.

Enthält die Änderungen aus 0.1.0.

### Hinzugefügt

- **Seitenpanel "Alarmageddon":** wird mit der ersten Alarmanlage automatisch angelegt und mit der letzten entfernt. Nur für Administratoren. Funktioniert auf dem Desktop-Monitor und in der Companion App auf dem Handy.
- **Übersicht:** eine Karte pro Alarmanlage mit Zustand, Umschalten des Modus (Aus, Anwesend, Abwesend, Nacht), offenen Sensoren, nicht erreichbaren Sensoren und schwachen Batterien (unter 20 %). Ein Countdown zeigt die restliche Ausgangs- oder Eingangsverzögerung. Während eines Alarms steht zuoberst ein rotes Band mit "Deaktivieren". Das Panel fragt den Code nur, wenn er nötig ist (ein Standardcode in Home Assistant geht ohne Eingabe).
- **Letzte Ereignisse:** wer welche Alarmanlage scharf geschaltet oder deaktiviert hat und welcher Sensor ausgelöst hat, gespeichert pro Alarmanlage (die letzten 50).
- **Sensorgruppen:** eine Tabelle mit einer Spalte pro Zone und einem Schalter für die Eingangsverzögerung. Über mehrere Felder ziehen setzt alle auf einmal, "Alle" setzt eine ganze Spalte, mit Suche und Filtern (Türen & Fenster, Bewegung, Weitere). Sensoren nach Bereich gruppiert, mit Integration und Batterie. Auf dem Handy: eine Karte pro Sensor mit Zonen-Knöpfen. Änderungen sind ein Entwurf mit "Abbrechen" und "Speichern"; wer mit offenen Änderungen wechselt, wird gefragt.
- **Sensoren jeder Integration:** Das Panel bietet alle binären Sensoren mit passender Geräteklasse an (Tür, Fenster, Bewegung, Rauch, Wasser, Glasbruch und weitere). Die Batterie kommt vom Batteriesensor desselben Geräts.
- **Glasbruch:** binäre Sensoren mit der neuen Geräteklasse "Glasbruch" (Home Assistant 2026.10) werden ebenfalls angeboten.

## [0.1.0] - 2026-11-08

Nicht veröffentlicht; enthalten in 0.2.0.

Erste Vorabversion: der Kern der Alarmanlage mit Unterstützung für Apple HomeKit. Die grafische Einrichtung im Seitenpanel folgt in einer späteren Version.

### Hinzugefügt

- **Alarmanlage als Entität:** ein `alarm_control_panel` mit den Modi "Anwesend" und "Abwesend", optional "Nacht" (standardmässig aus), Ausgangsverzögerung pro Modus, Eingangsverzögerung für gewählte Sensoren (zum Beispiel die Haustür) und Alarmdauer (0 = bis zum Deaktivieren).
- **Mehrere Alarmanlagen:** ein Eintrag pro Alarmanlage, jede mit eigenem Gerät. Die Namen müssen eindeutig sein.
- **Apple HomeKit:** funktioniert mit der HomeKit-Bridge von Home Assistant. Apple Home bietet "Zuhause", "Abwesend", "Aus" und mit eingeschaltetem Modus "Nacht" auch "Nacht" an. Mit der echten HomeKit-Bridge getestet.
- **Zonen:** eine Entität pro Zone, "ein", sobald ein Sensor der Zone offen ist.
- **Offener Sensor beim Scharfschalten:** Scharfschalten verhindern oder die offenen Sensoren bis zum Deaktivieren umgehen.
- **Code:** optional, 4 bis 8 Ziffern, nur als Hash gespeichert, auf Wunsch auch zum Scharfschalten nötig. Nach fünf falschen Codes eine Minute gesperrt. Der Standardcode aus den Entitätseinstellungen von Home Assistant wird unterstützt.
- **Neustart:** Zustand, Verzögerungen und Alarm laufen nach einem Neustart oder beim Ändern der Optionen weiter. Eine Eingangsverzögerung, die während des Neustarts abgelaufen ist, wird zum Alarm. Ein Sensor, der aus "nicht verfügbar" als offen zurückkommt, löst nicht aus.
- **Sprachen:** Englisch und Deutsch.

[2.60.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.60.0
[2.59.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.59.0
[2.57.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.57.0
[2.56.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.56.0
[2.54.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.54.0
[2.53.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.53.0
[2.52.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.52.0
[2.51.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.51.0
[2.49.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.49.0
[2.48.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.48.0
[2.47.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.47.1
[2.47.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.47.0
[2.46.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.46.0
[2.45.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.45.0
[2.43.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.43.0
[2.42.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.42.0
[2.41.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.41.0
[2.40.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.40.0
[2.39.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.39.0
[2.38.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.38.0
[2.37.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.37.1
[2.37.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.37.0
[2.36.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.36.2
[2.36.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.36.1
[2.36.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.36.0
[2.34.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.34.0
[2.33.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.33.0
[2.32.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.32.0
[2.31.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.31.0
[2.30.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.30.0
[2.29.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.29.0
[2.27.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.27.0
[2.25.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.25.0
[2.24.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.24.0
[2.23.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.23.0
[2.22.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.22.0
[2.21.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.21.0
[2.20.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.20.0
[2.19.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.19.0
[2.18.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.18.1
[2.17.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.17.3
[2.17.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.17.2
[2.17.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.17.1
[2.17.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.17.0
[2.16.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.16.0
[2.15.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.15.0
[2.14.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.14.0
[2.13.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.13.3
[2.13.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.13.2
[2.13.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.13.1
[2.13.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.13.0
[2.12.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.12.0
[2.8.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.8.0
[2.6.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.6.0
[2.5.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.5.1
[2.5.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.5.0
[2.4.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.4.0
[2.3.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.3.0
[2.2.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.2.0
[2.1.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.1.3
[2.1.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.1.2
[2.1.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.1.1
[2.1.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.1.0
[2.0.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.0.1
[2.0.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v2.0.0
[1.189.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.189.2
[1.189.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.189.1
[1.189.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.189.0
[1.188.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.188.2
[1.188.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.188.1
[1.188.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.188.0
[1.187.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.187.0
[1.186.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.186.0
[1.185.4]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.185.4
[1.185.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.185.3
[1.185.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.185.2
[1.185.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.185.1
[1.185.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.185.0
[1.184.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.184.0
[1.183.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.183.1
[1.183.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.183.0
[1.182.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.182.0
[1.181.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.181.1
[1.181.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.181.0
[1.180.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.180.0
[1.177.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.177.0
[1.176.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.176.0
[1.175.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.175.0
[1.173.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.173.0
[1.172.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.172.0
[1.171.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.171.0
[1.170.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.170.0
[1.168.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.168.1
[1.168.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.168.0
[1.167.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.167.0
[1.166.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.166.0
[1.165.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.165.0
[1.164.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.164.1
[1.164.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.164.0
[1.162.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.162.0
[1.161.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.161.0
[1.160.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.160.0
[1.159.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.159.0
[1.158.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.158.0
[1.157.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.157.0
[1.156.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.156.1
[1.156.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.156.0
[1.154.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.154.0
[1.150.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.150.0
[1.148.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.148.0
[1.147.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.147.0
[1.146.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.146.0
[1.145.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.145.0
[1.143.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.143.0
[1.142.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.142.0
[1.141.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.141.0
[1.140.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.140.0
[1.139.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.139.1
[1.139.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.139.0
[1.138.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.138.0
[1.135.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.135.0
[1.133.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.133.0
[1.132.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.132.1
[1.132.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.132.0
[1.128.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.128.0
[1.126.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.126.0
[1.124.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.124.0
[1.123.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.123.0
[1.122.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.122.0
[1.121.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.121.0
[1.120.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.120.0
[1.119.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.119.0
[1.118.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.118.0
[1.117.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.117.0
[1.116.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.116.0
[1.115.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.115.0
[1.114.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.114.0
[1.113.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.113.1
[1.113.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.113.0
[1.112.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.112.1
[1.112.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.112.0
[1.111.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.111.0
[1.110.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.110.0
[1.109.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.109.0
[1.108.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.108.0
[1.107.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.107.0
[1.106.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.106.2
[1.106.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.106.1
[1.106.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.106.0
[1.105.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.105.1
[1.105.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.105.0
[1.104.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.104.0
[1.103.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.103.0
[1.102.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.102.0
[1.101.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.101.0
[1.100.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.100.1
[1.100.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.100.0
[1.99.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.99.0
[1.98.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.98.0
[1.97.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.97.0
[1.95.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.95.0
[1.94.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.94.0
[1.93.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.93.0
[1.92.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.92.3
[1.92.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.92.2
[1.92.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.92.1
[1.92.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.92.0
[1.91.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.91.1
[1.91.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.91.0
[1.90.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.90.0
[1.89.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.89.0
[1.88.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.88.0
[1.86.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.86.2
[1.86.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.86.1
[1.86.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.86.0
[1.85.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.85.0
[1.84.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.84.0
[1.83.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.83.0
[1.82.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.82.0
[1.79.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.79.0
[1.78.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.78.0
[1.77.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.77.0
[1.76.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.76.1
[1.76.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.76.0
[1.75.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.75.3
[1.75.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.75.2
[1.75.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.75.1
[1.75.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.75.0
[1.74.6]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.74.6
[1.74.5]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.74.5
[1.74.4]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.74.4
[1.74.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.74.3
[1.74.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.74.2
[1.74.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.74.1
[1.74.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.74.0
[1.71.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.71.0
[1.70.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.70.0
[1.69.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.69.0
[1.68.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.68.0
[1.67.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.67.0
[1.66.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.66.1
[1.66.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.66.0
[1.65.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.65.0
[1.63.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.63.0
[1.62.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.62.0
[1.61.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.61.0
[1.60.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.60.0
[1.59.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.59.0
[1.57.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.57.0
[1.55.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.55.0
[1.54.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.54.0
[1.53.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.53.0
[1.52.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.52.0
[1.51.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.51.0
[1.48.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.48.1
[1.48.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.48.0
[1.46.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.46.1
[1.46.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.46.0
[1.45.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.45.0
[1.44.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.44.0
[1.43.5]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.43.5
[1.43.4]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.43.4
[1.43.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.43.3
[1.43.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.43.2
[1.43.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.43.1
[1.43.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.43.0
[1.42.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.42.0
[1.41.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.41.0
[1.40.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.40.0
[1.39.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.39.0
[1.38.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.38.0
[1.37.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.37.0
[1.36.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.36.1
[1.36.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.36.0
[1.35.5]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.35.5
[1.35.4]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.35.4
[1.35.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.35.3
[1.35.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.35.2
[1.35.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.35.1
[1.35.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.35.0
[1.34.4]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.34.4
[1.34.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.34.3
[1.34.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.34.2
[1.34.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.34.1
[1.34.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.34.0
[1.33.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.33.1
[1.33.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.33.0
[1.32.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.32.0
[1.31.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.31.0
[1.30.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.30.0
[1.29.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.29.0
[1.28.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.28.0
[1.27.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.27.0
[1.25.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.25.0
[1.23.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.23.0
[1.20.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.20.0
[1.19.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.19.0
[1.18.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.18.1
[1.18.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.18.0
[1.17.12]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.12
[1.17.11]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.11
[1.17.10]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.10
[1.17.9]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.9
[1.17.8]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.8
[1.17.7]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.7
[1.17.6]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.6
[1.17.5]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.5
[1.17.4]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.4
[1.17.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.3
[1.17.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.2
[1.17.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.1
[1.17.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.17.0
[1.16.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.16.0
[1.15.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.15.0
[1.14.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.14.0
[1.13.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.13.3
[1.13.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.13.2
[1.13.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.13.1
[1.13.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.13.0
[1.12.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.12.0
[1.11.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.11.0
[1.10.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.10.2
[1.10.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.10.1
[1.10.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.10.0
[1.9.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.9.0
[1.8.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.8.0
[1.7.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.7.0
[1.6.5]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.6.5
[1.6.4]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.6.4
[1.6.3]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.6.3
[1.6.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.6.2
[1.6.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.6.1
[1.6.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.6.0
[1.5.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.5.0
[1.3.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.3.0
[1.0.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v1.0.0
[0.39.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.39.0
[0.38.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.38.0
[0.35.2]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.35.2
[0.35.1]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.35.1
[0.35.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.35.0
[0.34.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.34.0
[0.33.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.33.0
[0.32.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.32.0
[0.30.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.30.0
[0.29.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.29.0
[0.27.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.27.0
[0.23.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.23.0
[0.12.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.12.0
[0.6.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.6.0
[0.2.0]: https://github.com/Diegofuego871/ha-alarmageddon/releases/tag/v0.2.0
