<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/brand/readme-logo.svg" alt="Alarmageddon" width="220"></p>

<h1 align="center">Deine Alarmanlage. Null Automationen.</h1>

<p align="center">Genug davon, eine Alarmanlage aus zwanzig Automationen, fünf Helfern und einem leisen Gebet zusammenzukleben, dass nichts im falschen Moment neu startet? <b>Alarmageddon ist das Ganze in einer Integration</b>, in wenigen Minuten mit einem Assistenten eingerichtet und gebaut, um im Zweifel zu alarmieren.</p>

<p align="center"><a href="https://my.home-assistant.io/redirect/hacs_repository/?owner=Diegofuego871&repository=ha-alarmageddon&category=integration"><img src="https://my.home-assistant.io/badges/hacs_repository.svg" alt="Home Assistant öffnen und das Repository im Marketplace zeigen"></a></p>

<p align="center"><a href="https://github.com/Diegofuego871/ha-alarmageddon/blob/main/docs/MANUAL.de.md"><img src="https://img.shields.io/badge/%F0%9F%93%96%20Handbuch-2E8B57?style=for-the-badge" alt="Handbuch" height="36"></a></p>

<p align="center">
<a href="https://hacs.xyz/"><img src="https://img.shields.io/badge/Marketplace-Default-41BDF5.svg" alt="Marketplace Default"></a>
<a href="https://github.com/Diegofuego871/ha-alarmageddon/releases"><img src="https://img.shields.io/github/v/release/Diegofuego871/ha-alarmageddon?label=Release" alt="Neuste Version"></a>
<img src="https://img.shields.io/badge/Home%20Assistant-2026.2%2B-41BDF5.svg" alt="Home Assistant 2026.2+">
<a href="https://analytics.home-assistant.io/custom_integrations.json"><img src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FDiegofuego871%2Fha-alarmageddon%2Fmain%2Fbadges%2Finstalls.json&amp;label=aktive%20Installationen" alt="Aktive Installationen (Home-Assistant-Statistik)"></a>
<a href="https://github.com/Diegofuego871/ha-alarmageddon/blob/main/LICENSE"><img src="https://img.shields.io/github/license/Diegofuego871/ha-alarmageddon?label=Lizenz" alt="Lizenz: MIT"></a>
<a href="https://github.com/Diegofuego871/ha-alarmageddon/actions/workflows/tests.yml"><img src="https://img.shields.io/github/actions/workflow/status/Diegofuego871/ha-alarmageddon/tests.yml?branch=main&label=Tests" alt="Tests"></a>
<a href="https://github.com/Diegofuego871/ha-alarmageddon/actions/workflows/validate.yml"><img src="https://img.shields.io/github/actions/workflow/status/Diegofuego871/ha-alarmageddon/validate.yml?branch=main&label=Marketplace%20%2F%20hassfest" alt="Marketplace / hassfest"></a>
</p>

<p align="center"><a href="https://www.buymeacoffee.com/Diego871" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" width="217" height="60"></a></p>

<p align="center"><a href="https://github.com/Diegofuego871/ha-alarmageddon/blob/main/README.md">English</a> · <b>Deutsch</b></p>

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/hero-de.gif" alt="Ein Alarm auf dem Plan: das Badfenster geht auf, der Bereich leuchtet, die Eingangsverzögerung läuft ab und der Bereich wird rot; danach wird der aufgezeichnete Alarm Schritt für Schritt auf dem Plan abgespielt" width="100%"></p>
<p align="center"><sub>Ein Fenster geht auf, der Bereich leuchtet, niemand deaktiviert, der Alarm beginnt. Später läuft derselbe Alarm Schritt für Schritt auf dem Plan ab. Alle Daten erfunden.</sub></p>

## Was du bekommst

- **🧙 In Minuten eingerichtet.** Ein Assistent fragt, welche Sensoren wachen, was bei einem Alarm passiert und wer es erfährt. "Später" macht morgen genau dort weiter, wo du aufgehört hast.
- **🗺️ Ein Plan, der aufleuchtet.** Grundriss hochladen, Räume erkennen lassen oder zeichnen, Sensoren antippen und platzieren. Offene Türen und Bewegung leuchten, ein Alarm wird rot. Auf Wunsch wird der Plan ein 3D-Modell, in dem Türen aufgehen und Fenster kippen.
- **🎬 Jeder Alarm zum Nachschauen.** Jeder Alarm wird aufgezeichnet, mit den Minuten davor, und läuft auf dem Plan ab: wer sich wo bewegt hat, in welcher Reihenfolge.
- **📷 Kameras mit PastVision.** Bei einem Alarm kommen Bilder aufs Handy, und das Protokoll zeigt den Alarm als Film, bei Kameras mit Videostrom als echtes Video. PastVision behält die letzten Sekunden im Arbeitsspeicher: Du siehst auch, was vor dem Alarm geschah.
- **🚨 Alarmaktionen als Ablauf.** Push-Meldung, Sirene, Ton, Licht in deiner Farbe oder blinkend, Szenen, Gruppen, die sich wiederholen. Teste jeden Schritt einzeln oder den ganzen Ablauf, mit einem Ergebnis für jeden Schritt.
- **📱 Push-Meldungen inklusive.** Alarm, scharf, deaktiviert, Batterie schwach, Sensor nicht erreichbar. Auf Wunsch kritisch, mit Knöpfen zum Quittieren oder Deaktivieren.
- **🛡️ Wacht über sich selbst.** Ein Selbsttest prüft, ob Sirenen, Lautsprecher und Handys noch antworten. HealthCheck-Dienste ausserhalb melden, wenn Home Assistant selbst verstummt.
- **📬 Empfangsprüfung.** Nach Zeitplan prüft Alarmageddon, ob die Meldungen wirklich auf jedem Handy ankommen, und meldet die, die schweigen.
- **🌡️ Überwachung.** Kühlschrank zu warm, Keller zu feucht: Regeln melden Werte ausserhalb ihrer Grenzen und halten jeden Vorfall mit seiner Kurve fest, nie mit der Sirene.
- **⏰ Routinen.** Nachts scharf schalten, deaktivieren, wenn die erste Person nach Hause kommt. Nur bei echten Wechseln, nie nach einem Neustart oder einem Funkabriss.
- **🔑 Codes pro Person.** Das Protokoll zeigt, wer scharf geschaltet und wer deaktiviert hat. Codes liegen nur als gesalzener Hash vor und werden nie angezeigt.
- **🏠 Bleibt zu Hause.** Keine Cloud, kein Konto. Jede Alarmanlage ist eine gewöhnliche Entität `alarm_control_panel`, läuft mit jeder Funktechnik und mit der HomeKit-Bridge.

## In drei Schritten startklar

1. **Aus dem Marketplace installieren.** Alarmageddon steht im Standard-Marketplace (HACS): nach "Alarmageddon" suchen oder den Knopf unten nutzen, herunterladen und Home Assistant neu starten. Rückfall, wenn die Suche es nicht findet (etwa mit einer alten Version): HACS → drei Punkte → "Benutzerdefinierte Repositories" → `https://github.com/Diegofuego871/ha-alarmageddon`, Typ "Integration".
2. **Alarmanlage hinzufügen** mit dem zweiten Knopf, oder unter Einstellungen → Geräte & Dienste → "Integration hinzufügen" → "Alarmageddon".
3. **Dem Assistenten folgen.** "Alarmageddon" in der Seitenleiste öffnen; der Einrichtungsassistent startet von selbst und führt durch Modi, Sensoren, Code, Meldungen und Alarmaktionen.

<p align="center"><a href="https://my.home-assistant.io/redirect/hacs_repository/?owner=Diegofuego871&repository=ha-alarmageddon&category=integration"><img src="https://my.home-assistant.io/badges/hacs_repository.svg" alt="In HACS öffnen"></a> <a href="https://my.home-assistant.io/redirect/config_flow_start/?domain=alarmageddon"><img src="https://my.home-assistant.io/badges/config_flow_start.svg" alt="Integration hinzufügen"></a></p>

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/wizard-de.gif" alt="Der Einrichtungsassistent Schritt für Schritt: Willkommen, Modi, Sensoren, Voreinstellungen, Zuordnung, Code, Meldungen, Alarmaktionen, Überwachung und die Animation am Schluss" width="100%" loading="lazy"></p>

## Sicherheit zuerst

Eine Alarmanlage hat eine Aufgabe: zu alarmieren, wenn es darauf ankommt, auch wenn etwas anderes schiefgeht.

- **Im Zweifel alarmieren.** Zustand, Verzögerungen und laufende Aktionen werden sofort gespeichert und laufen nach einem Neustart oder Absturz weiter. Eine Eingangsverzögerung, die während eines Neustarts abläuft, wird zum Alarm.
- **Nichts hält die Sirene auf.** Jeder Aufruf eines Geräts hat eine Zeitgrenze, ein scheiternder Schritt bricht nie die übrigen ab, und Deaktivieren stoppt immer alles und stellt die Geräte zurück.
- **Funkabrisse täuschen sie nicht.** Eine geschlossene Tür, die aus dem Funk fällt und offen zurückkommt, gilt als geöffnet. Türen, Fenster und Bewegungsmelder, die nicht antworten, verhindern das Scharfschalten.
- **Codes bleiben geheim.** Nur ein gesalzener Hash, nie angezeigt, nie im Backup oder im Log. Falsche Codes sperren jedes Mal länger, auch über einen Neustart.
- **Nur wer darf.** Nur Administratoren erreichen das Panel. Knöpfe in Meldungen wirken nur vom Handy eines Empfängers.
- **Getestet wie ein Produkt.** Über 3'000 automatische Tests gegen zwei Versionen von Home Assistant, über 150 Testsuiten der Oberfläche auf Computer und Handy, und eine Mutationsprobe, die jede von über 1'000 Schutzmassnahmen ausbaut und verlangt, dass ein Test scheitert.

## Warum nicht einfach Automationen?

| | Ein Haufen Automationen | Alarmageddon |
|---|---|---|
| Neustart mitten im Alarm | die laufende Automation ist weg | der Alarm und seine Aktionen laufen weiter |
| Eine Sirene, die nicht antwortet | die Automation wartet | nach 10 Sekunden übersprungen, der Rest läuft |
| Ein umbenanntes oder fehlendes Gerät | still bis zum Alarm | der Selbsttest meldet es sofort |
| Wer hat wann was getan | Traces, falls noch da | eine Aufzeichnung jedes Alarms, abspielbar |
| Einrichtung | YAML, Helfer, Blueprints | ein Assistent und ein Panel |

Automationen bleiben möglich: jede Alarmanlage ist eine gewöhnliche Entität, und "Eigene Aktion" in einem Ablauf ruft alles auf, was Home Assistant kann. Das [Handbuch](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/docs/MANUAL.de.md#warum-ohne-automationen) sagt auch, was Automationen weiterhin besser können.

## Genauer hingeschaut

### Der Alarm, live

Ein rotes Band nennt den auslösenden Sensor, mit "Quittieren" und "Deaktivieren". Dieselben Knöpfe kommen mit der Push-Meldung.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/alarm-live-handy-de.gif" alt="Ein Alarm live auf dem Handy: Eingangsverzögerung, Alarm, Quittieren" width="240" loading="lazy"> <img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/alarm-live-desktop-de.gif" alt="Derselbe Alarm am Computer: die Zeitachse füllt das Protokoll" width="520" loading="lazy"></p>

### Plan und Wiedergabe

Jede Alarmanlage hat ihren eigenen Plan mit beliebig vielen Stockwerken. Messwerte zeigen ihren Wert direkt auf dem Plan, und ein Tipp auf einen Sensor zeigt Zustand, Batterie und Empfang. Der Plan zeigt nur an: er löst nie etwas aus.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/plan-de.png" alt="Die Übersicht als Plan mit leuchtenden Bereichen, der Leiste der Stockwerke und der Karte Jetzt aktiv" width="100%" loading="lazy"></p>
<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/plan-mobile-de.png" alt="Der Plan auf dem Handy mit der Legende und dem Knopf zum Bearbeiten des Plans" width="300" loading="lazy"></p>

**Der Plan als 3D-Modell (Beta).** Das 3D-Modell entsteht **automatisch aus deinem 2D-Plan**: die Wände werden hochgezogen, Türen und Fenster werden Öffnungen, und deine Sensoren bleiben, wo du sie gesetzt hast. Danach lässt es sich anpassen: Wandhöhen ändern, Wände hinzufügen oder entfernen, Türen, Fenster, Treppen und Möbel setzen und auf den gewünschten Teil zuschneiden. Eingeschaltet wird es im Plan-Editor, Reiter "Planbild", Kapitel "3D-Modell" mit **"3D-Modell erstellen"**; danach öffnet "3D-Modell bearbeiten" das Fenster für die Anpassungen, und bei offenem Schloss wechselt die Übersicht zwischen **2D | 3D**. Die Funktion ist noch in Entwicklung: das Modell und seine Werkzeuge können sich noch ändern.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/plan-3d-model.png" alt="Der Plan als 3D-Modell: Wände, Öffnungen, Möbel und die Sensoren mit ihren Werten an ihren Plätzen" width="100%" loading="lazy"></p>

Die Wiedergabe nimmt den Plan so, wie er am Tag des Alarms war, mit Zahlen für die Reihenfolge und den Minuten vor dem Auslöser:

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/replay-de.png" alt="Wiedergabe eines Alarms auf dem Plan: nummerierte Sensoren, gepunktete Linie, Zeitleiste und die Liste der Ereignisse" width="100%" loading="lazy"></p>

### Kameras und PastVision

Jede Kamera aus Home Assistant kann zu allen oder zu einzelnen Sensoren gehören. Im Protokoll läuft ein Alarm als Film ab, und mit einer Aktion gehen Bilder aufs Handy, in jeder Phase. **PastVision** behält laufend die letzten Sekunden im Arbeitsspeicher, wie eine Bodycam: Der Film beginnt, bevor der Alarm beginnt. Ein Alarm wartet nie auf eine Kamera. Im Live-Bild drehst du mit einem Tipp jederzeit die letzten Minuten zurück, bei allen Kameras zugleich, siehst sie als Film und lädst sie herunter. Dazu Vollbild mit Zoom und Bild in Bild.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/camera-film-de.png" alt="Kamerabilder eines Alarms im Protokoll: grosses Bild, Abspielen, Schieber in den Farben der Phasen und Vorschaubilder" width="100%" loading="lazy"></p>

### Was bei einem Alarm passiert

Ein Ablauf von Schritten je Modus: Push-Meldung, Gerät schalten, Ton abspielen, warten, Szene, Kamerabilder ans Handy, HealthCheck melden oder eine eigene Aktion. Wie lange die Sirene klingt, bestimmst allein du, und beim Deaktivieren kehren die Geräte in ihren vorigen Zustand zurück.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/actions-de.png" alt="Alarmaktionen als Ablauf: Push-Meldung, Voralarm, Sirene ein, warten, Sirene aus" width="100%" loading="lazy"></p>

### Sensoren auf einen Blick

Ein Tipp auf einen Sensor zeigt, was er getan hat: eine Grafik über 3 Stunden bis 30 Tage, die Ereignisse mit dem Zustand der Anlage in diesem Moment, Batterie und Empfang mit ihrem Verlauf.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/sensor-de.png" alt="Sensoransicht einer Tür: Verlauf mit Kennzahlen und der Liste der Ereignisse" width="100%" loading="lazy"></p>

### Überwachung

Neben dem Alarm, standardmässig aus: Regeln für einen Kühlschrank, der zu warm wird, einen feuchten Keller oder schlechte Luft. Sie melden "ausserhalb der Grenzen" und "wieder in Ordnung" und lösen nie die Sirene aus.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/monitor-de.png" alt="Regeln der Überwachung: Kühlschrank zu warm mit den Abläufen ausserhalb der Grenzen und wieder in Ordnung" width="100%" loading="lazy"></p>

### Selbsttest und HealthCheck

Der Selbsttest prüft regelmässig und nach jedem Speichern, ob alles, was der Alarm braucht, da und erreichbar ist, mit Ursache und Lösung je Befund. Fällt Home Assistant selbst aus, bemerken HealthCheck-Dienste ausserhalb (Healthchecks.io, Cronitor, Uptime Kuma und andere) das fehlende Lebenszeichen.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/selftest-de.png" alt="Fenster des Selbsttests mit einer fehlenden Sirene, Erklärung, Ursachen und Lösung" width="49%" loading="lazy"> <img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/healthcheck-list-de.png" alt="HealthCheck-Dienste mit letztem Lebenszeichen, Intervall und Status" width="49%" loading="lazy"></p>

### Dashboard-Karten

Tastenfeld, Status und Plan als Karten für jedes Dashboard ("Karte hinzufügen" › "Alarmageddon").

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/cards-de.png" alt="Die Karten Alarmageddon und Alarmageddon Status auf einem Dashboard" width="100%" loading="lazy"></p>

### Und vieles mehr

- **Mehrere Alarmanlagen** in einem Home Assistant, jede mit eigenen Modi, Sensoren, Plan und Akzentfarbe.
- **Modi nach Wahl:** "Anwesend", "Abwesend" und "Nacht", jeder einzeln schaltbar, mit eigenen Verzögerungen und Zonen.
- **Eigene Töne** neben den mitgelieferten.
- **Backups** von allem, was du eingerichtet hast, standardmässig wöchentlich, nie mit Codes.
- **Sechs Sprachen**, je nach Sprache von Home Assistant oder von dir gewählt: Deutsch, Englisch und seit 2.41.0 Französisch, Italienisch, Spanisch und Russisch. Die vier neuen hat kein Muttersprachler durchgesehen; sie können kleine Mängel haben, in der Formulierung oder wo ein Text zu lang für seinen Platz ist. [Korrekturen sind willkommen](https://github.com/Diegofuego871/ha-alarmageddon/issues). Das Handbuch gibt es auf Deutsch und Englisch.

## Ehrliche Grenzen

Alarmageddon ist keine zertifizierte Alarmanlage:

- Fallen Home Assistant, Strom, Netzwerk oder der Funk-Koordinator aus, gibt es keinen Alarm. Eine Sirene mit eigenem Akku hilft; ein HealthCheck-Dienst meldet wenigstens, dass Home Assistant schweigt.
- Wie lange eine Sirene klingen darf, ist je nach Ort verschieden geregelt. Prüfe, was für dich gilt, und stelle die Dauer in den Alarmaktionen ein.

## Apple HomeKit

1. Die Alarm-Entität in die HomeKit-Bridge von Home Assistant aufnehmen (Domain `alarm_control_panel` oder die Entität einschliessen).
2. Eine HomeKit-App (zum Beispiel Apple Home) zeigt "Aus" und die eingeschalteten Modi.
3. Mit Code: HomeKit fragt ihn nicht ab. Ihn in der Konfiguration der HomeKit-Bridge (`entity_config` → `code`) oder als Standardcode in den Einstellungen der Entität hinterlegen. Der Wechsel zwischen Modi im scharfen Zustand verlangt den Code ebenfalls (je Anlage abschaltbar unter Konfiguration › Anlage).

## Mehr erfahren

- **[📖 Handbuch](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/docs/MANUAL.de.md):** jede Ansicht und Einstellung im Detail, alle Sicherheitsmechanismen, Entitäten, Zahlen und Grenzen.
- **[Änderungen](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/CHANGELOG.de.md):** was sich in welcher Version geändert hat.
- **Fehler und Ideen:** [GitHub Issues](https://github.com/Diegofuego871/ha-alarmageddon/issues).
- **English:** [README in English](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/README.md).
- **Lizenz:** siehe [LICENSE](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/LICENSE).
