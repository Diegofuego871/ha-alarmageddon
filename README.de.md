<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/brand/readme-logo.svg" alt="Alarmageddon" width="260"></p>

<p align="center">
<a href="https://github.com/Diegofuego871/ha-alarmageddon/releases/latest"><img src="https://img.shields.io/github/v/release/Diegofuego871/ha-alarmageddon?style=flat-square&label=Version" alt="Version"></a>
<a href="https://github.com/Diegofuego871/ha-alarmageddon/actions/workflows/tests.yml"><img src="https://img.shields.io/github/actions/workflow/status/Diegofuego871/ha-alarmageddon/tests.yml?branch=main&style=flat-square&label=Tests" alt="Tests"></a>
<a href="https://github.com/Diegofuego871/ha-alarmageddon/actions/workflows/validate.yml"><img src="https://img.shields.io/github/actions/workflow/status/Diegofuego871/ha-alarmageddon/validate.yml?branch=main&style=flat-square&label=HACS%20%2B%20hassfest" alt="HACS und hassfest"></a>
<a href="https://github.com/Diegofuego871/ha-alarmageddon/releases"><img src="https://img.shields.io/github/downloads/Diegofuego871/ha-alarmageddon/total?style=flat-square&label=Downloads" alt="Downloads"></a>
<a href="https://github.com/Diegofuego871/ha-alarmageddon/blob/main/LICENSE"><img src="https://img.shields.io/github/license/Diegofuego871/ha-alarmageddon?style=flat-square&label=Lizenz" alt="Lizenz"></a>
<a href="https://hacs.xyz"><img src="https://img.shields.io/badge/HACS-Integration-41BDF5?style=flat-square" alt="HACS"></a>
</p>

<p align="center"><a href="https://www.buymeacoffee.com/Diego871"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" width="217" height="60"></a></p>

<p align="center"><a href="https://github.com/Diegofuego871/ha-alarmageddon/blob/main/README.md">English</a> · <b>Deutsch</b></p>

<h1 align="center">Deine Alarmanlage. Null Automationen.</h1>

<p align="center"><b>Genug davon, eine Alarmanlage aus zwanzig Automationen, fünf Helfern, drei Blueprints und einem leisen Gebet zusammenzukleben, dass nichts im falschen Moment neu startet?</b><br>Alarmageddon ist das Ganze in einer Integration: Sensoren, Verzögerungen, Sirene, Push-Meldungen, ein Plan, der aufleuchtet, und eine Aufzeichnung jedes Alarms. In wenigen Minuten mit einem Einrichtungsassistenten eingerichtet, bedient aus einem Panel am Computer und auf dem Handy, gebaut, um im Zweifel zu alarmieren.</p>

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/hero-de.gif" alt="Ein Alarm auf dem Plan: das Badfenster geht auf, der Bereich leuchtet, die Eingangsverzögerung läuft ab und der Bereich wird rot; danach wird der aufgezeichnete Alarm Schritt für Schritt auf dem Plan abgespielt" width="100%"></p>
<p align="center"><sub>Live auf dem Plan: ein Fenster geht auf, der Bereich leuchtet, niemand deaktiviert, der Alarm beginnt. Später im Protokoll läuft derselbe Alarm Schritt für Schritt auf dem Plan ab. Alle Daten erfunden.</sub></p>

<p align="center">
<a href="https://github.com/Diegofuego871/ha-alarmageddon/blob/main/docs/MANUAL.de.md"><img src="https://img.shields.io/badge/📖%20Das%20Handbuch-jede%20Ansicht%20und%20Einstellung%20im%20Detail-0A84FF?style=for-the-badge" alt="Das Handbuch: jede Ansicht und Einstellung im Detail" height="38"></a>
</p>
<p align="center">
<a href="https://my.home-assistant.io/redirect/hacs_repository/?owner=Diegofuego871&repository=ha-alarmageddon&category=integration"><img src="https://my.home-assistant.io/badges/hacs_repository.svg" alt="In HACS öffnen"></a>
</p>

## Alles, was es braucht, nichts zum Basteln

<table>
<tr>
<td width="33%" valign="top"><h3>🧙 In Minuten eingerichtet</h3>Ein Einrichtungsassistent fragt, welche Sensoren wachen, was bei einem Alarm passiert und wer es erfährt. Vorschläge je Sensorart, jeder Schritt gespeichert, "Später" macht morgen genau dort weiter, wo du aufgehört hast.</td>
<td width="33%" valign="top"><h3>🗺️ Ein Plan, der aufleuchtet</h3>Je Stockwerk einen Grundriss hochladen, die Sensoren platzieren, Bereiche und Zonen zeichnen. Offene Türen und Bewegung leuchten in deiner Akzentfarbe, ein Alarm wird rot, eine schwache Batterie bekommt eine orange Marke.</td>
<td width="33%" valign="top"><h3>🎬 Jeder Alarm zum Nachschauen</h3>Jeder Alarm wird vom ersten Sensor bis zum Quittieren aufgezeichnet, mit den Minuten davor. Abspielen auf dem Plan von damals: wer sich wo bewegt hat, in welcher Reihenfolge.</td>
</tr>
<tr>
<td valign="top"><h3>🚨 Alarmaktionen als Ablauf</h3>Push-Meldung, Sirene, Alarmton, Licht, Szenen, Gruppen, die sich wiederholen, "nach einer Zeit rückgängig machen". Auf Wunsch je Modus, jeder Schritt mit einem Knopf testbar.</td>
<td valign="top"><h3>📱 Push-Meldungen inklusive</h3>Alarm, scharf, deaktiviert, Eingangsverzögerung, Sensor nicht erreichbar, Batterie schwach. Auf Wunsch kritisch, mit Knöpfen zum Quittieren, Stummschalten oder Deaktivieren, und Empfängergruppen für die ganze Familie.</td>
<td valign="top"><h3>🛡️ Wacht über sich selbst</h3>Ein Selbsttest prüft regelmässig (auf Wunsch alle 5 Minuten), ob Sirenen, Lautsprecher und Empfänger noch da sind und antworten. HealthCheck-Dienste ausserhalb melden, wenn Home Assistant selbst verstummt.</td>
</tr>
<tr>
<td valign="top"><h3>📬 Empfangsprüfung</h3>Kommt die Alarmmeldung wirklich auf jedem Handy an? Nach Zeitplan prüft Alarmageddon jedes Handy einer Empfängergruppe in bis zu drei Stufen und meldet die, die schweigen.</td>
<td valign="top"><h3>🌡️ Überwachung</h3>Regeln für Kühlschrank, Keller oder Luft: melden, wenn ein Wert seine Grenzen verlässt, jeden Vorfall mit seiner Kurve festhalten, nie mit der Sirene.</td>
<td valign="top"><h3>⏰ Routinen</h3>Nachts scharf schalten, deaktivieren, wenn die erste Person nach Hause kommt, nach Zeit oder wenn Geräte etwas tun. Nur bei echten Wechseln, nie nach einem Neustart oder einem Funkabriss.</td>
</tr>
<tr>
<td valign="top"><h3>🔑 Codes pro Person</h3>Ein Code je Person, nur als gesalzener Hash gespeichert, mit wachsender Sperre. Das Protokoll zeigt, wer scharf geschaltet und wer deaktiviert hat.</td>
<td valign="top"><h3>🔋 Sensoren im Blick</h3>Batterie mit Prognose, Empfang, letzte Änderung und der Verlauf jedes Sensors. Anzeigenamen, die Sinn ergeben, im Panel, auf dem Plan und in den Meldungen.</td>
<td valign="top"><h3>🏠 Bleibt zu Hause</h3>Keine Cloud, kein Konto. Jede Alarmanlage ist eine gewöhnliche Entität <code>alarm_control_panel</code>, läuft mit jeder Funktechnik und mit der HomeKit-Bridge von Home Assistant.</td>
</tr>
</table>

## Sicherheit zuerst

Eine Alarmanlage hat eine Aufgabe: zu alarmieren, wenn es darauf ankommt, auch wenn etwas anderes schiefgeht. Das ist der Grundsatz hinter jeder Zeile:

- **Im Zweifel alarmieren.** Zustand, Verzögerungen und der Stand der Alarmaktionen werden sofort geschrieben und laufen nach einem Neustart oder Absturz weiter. Eine Eingangsverzögerung, die während eines Neustarts abläuft, wird zum Alarm, mit Meldung, Protokolleintrag und Aufzeichnung.
- **Nichts hält die Sirene auf.** Jeder Aufruf eines Geräts hat eine Zeitgrenze, ein scheiternder Schritt bricht nie die übrigen ab, und ein Wächter überwacht den ganzen Ablauf. Deaktivieren stoppt immer alle Schritte und stellt die Geräte zurück, auch nach einem Neustart mitten im Alarm.
- **Funkabrisse täuschen sie nicht.** Eine Tür, die zu ist, aus dem Funk fällt und offen zurückkommt, gilt als geöffnet. Türen, Fenster und Bewegungsmelder, die nicht antworten, verhindern das Scharfschalten. Ein Sensor, der in der Ausgangsverzögerung geöffnet und offen gelassen wird, wird gemeldet.
- **Codes bleiben geheim.** Nur ein gesalzener Hash, nie angezeigt, nie im Backup, nie im Log. Fünf falsche Codes sperren die Codes für eine Minute, jede weitere Sperre länger; die Sperre übersteht einen Neustart.
- **Nur wer darf.** Nur Administratoren erreichen das Panel und seine Befehle. Knöpfe in Push-Meldungen wirken nur vom Handy eines Empfängers; ein Gerätename, den zwei verschiedene Benutzer tragen, gilt für niemanden.
- **Getestet wie ein Produkt.** Mehr als 2'500 automatische Tests gegen ein echtes Home Assistant in zwei Versionen, 120 Testsuiten der Oberfläche auf Computer und Handy, und eine Mutationsprobe, die jede von über 750 Schutzmassnahmen ausbaut und verlangt, dass ein Test scheitert.

## Warum nicht einfach Automationen?

| | Ein Haufen Automationen | Alarmageddon |
|---|---|---|
| Zweiter Sensor, während der erste Alarm läuft | hängt vom Modus der Automation ab | ein Zustandsautomat, jede Änderung der Reihe nach |
| Neustart mitten im Alarm | die laufende Automation ist weg | der Alarm und seine Aktionen laufen weiter |
| Eine Sirene, die nicht antwortet | die Automation wartet | nach 10 Sekunden übersprungen, der Rest läuft |
| Ein umbenanntes oder fehlendes Gerät | still bis zum Alarm | der Selbsttest meldet es sofort |
| Wer hat wann was getan | Traces, falls noch da | eine Aufzeichnung jedes Alarms, abspielbar auf dem Plan |
| Einrichtung | YAML, Helfer, Blueprints | ein Einrichtungsassistent und ein Panel |

Automationen bleiben möglich: jede Alarmanlage ist eine gewöhnliche Entität mit "Bereit"- und Zonen-Entitäten, und "Eigene Aktion" in einem Ablauf ruft alles auf, was Home Assistant kann. Das [Handbuch](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/docs/MANUAL.de.md#warum-ohne-automationen) sagt auch, was Automationen weiterhin besser können.

## In drei Schritten startklar

1. **Installieren** mit dem Knopf oben, oder in HACS → drei Punkte → "Benutzerdefinierte Repositories" → `https://github.com/Diegofuego871/ha-alarmageddon`, Typ "Integration". Home Assistant neu starten.
2. **Alarmanlage hinzufügen:** Einstellungen → Geräte & Dienste → "Integration hinzufügen" → "Alarmageddon". Weitere Alarmanlagen lassen sich später im Panel hinzufügen.
3. **Dem Assistenten folgen:** "Alarmageddon" in der Seitenleiste öffnen. Der Einrichtungsassistent startet von selbst: Modi, Sensoren, Voreinstellungen, Eingang und Verzögerungen, ein Code, Meldungen, Alarmaktionen und, mit passenden Sensoren, die Überwachung.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/wizard-de.gif" alt="Der Einrichtungsassistent Schritt für Schritt: Willkommen, Modi, Sensoren, Voreinstellungen, Zuordnung, Code, Meldungen, Alarmaktionen, Überwachung und die Animation am Schluss" width="100%"></p>

## Genauer hingeschaut

### Der Alarm, live

Ein rotes Band nennt den auslösenden Sensor, mit "Quittieren" (der Alarm endet, die Anlage bleibt scharf) und "Deaktivieren". Dieselben Knöpfe kommen mit der Push-Meldung. Auf dem Handy und am Computer:

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/alarm-live-handy-de.gif" alt="Ein Alarm live auf dem Handy: Eingangsverzögerung, Alarm, Quittieren" width="240"> <img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/alarm-live-desktop-de.gif" alt="Derselbe Alarm am Computer: die Zeitachse füllt das Protokoll" width="520"></p>

### Plan und Wiedergabe

Jede Alarmanlage hat ihren eigenen Plan mit beliebig vielen Stockwerken. Ein Bild hochladen (dein Browser bereitet es vor), die Sensoren antippen und platzieren, Bereiche von Home Assistant oder freie Zonen zeichnen und jeden Punkt mit dem Steuerkreuz fein ausrichten. Messwerte zeigen ihren Wert direkt auf dem Plan, und ein Tipp auf einen Sensor zeigt Zustand, Batterie, Empfang und die Grenzen seiner Regeln der Überwachung. Der Plan zeigt nur an: er löst nie etwas aus und ändert nichts.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/plan-de.png" alt="Die Übersicht als Plan mit leuchtenden Bereichen, der Leiste der Stockwerke und der Karte Jetzt aktiv" width="100%"></p>

Die Wiedergabe nimmt den Plan so, wie er am Tag des Alarms war, mit Zahlen für die Reihenfolge, einer gepunkteten Linie und den Minuten vor dem Auslöser:

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/replay-de.png" alt="Wiedergabe eines Alarms auf dem Plan: nummerierte Sensoren, gepunktete Linie, Zeitleiste und die Liste der Ereignisse" width="100%"></p>

### Was bei einem Alarm passiert

Ein Ablauf von Schritten je Modus: Push-Meldung, Gerät schalten, Ton abspielen, warten, Szene, HealthCheck melden oder eine eigene Aktion. Gruppen wiederholen Schritte (ein Blinklicht), "nach einer Zeit rückgängig machen" schaltet von selbst zurück, und beim Deaktivieren kehren die Geräte in ihren vorigen Zustand zurück. Wie lange die Sirene klingt, bestimmst allein du. Eigene Abläufe laufen beim Scharfschalten, in den Verzögerungen, bei einem stillen Alarm, nach dem Quittieren und beim Deaktivieren.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/actions-de.png" alt="Alarmaktionen als Ablauf: Push-Meldung, Voralarm, Sirene ein, warten, Sirene aus" width="100%"></p>

### Sensoren auf einen Blick

Ein Tipp auf einen Sensor zeigt, was er getan hat: eine Grafik über 3 Stunden bis 30 Tage (die Batterie bis ein Jahr), die Ereignisse mit dem Zustand der Anlage in diesem Moment, Batterie und Empfang mit ihrem Verlauf und die Regeln der Überwachung, die ihn nutzen.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/sensor-de.png" alt="Sensoransicht einer Tür: Verlauf mit Kennzahlen und der Liste der Ereignisse" width="100%"></p>

### Überwachung

Neben dem Alarm, standardmässig aus: Regeln für das, was mit Einbrechern nichts zu tun hat. Ein Kühlschrank, der zu warm wird, ein feuchter Keller, schlechte Luft. Sie melden "ausserhalb der Grenzen" und "wieder in Ordnung", halten jeden Vorfall mit seiner Kurve fest und lösen nie die Sirene aus.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/monitor-de.png" alt="Regeln der Überwachung: Kühlschrank zu warm mit den Abläufen ausserhalb der Grenzen und wieder in Ordnung" width="100%"></p>

### Selbsttest und HealthCheck

Der Selbsttest prüft regelmässig (scharf öfter) und nach jedem Speichern, ob alles, was der Alarm braucht, da und erreichbar ist. Jeder Befund kommt mit Ursache und Lösung, und Home Assistant führt ihn unter Reparaturen. Fällt Home Assistant selbst aus, kann nichts darin es melden: HealthCheck-Dienste ausserhalb (Healthchecks.io, Cronitor, Better Stack, Uptime Kuma und andere) bekommen regelmässig ein Lebenszeichen und schlagen Alarm, wenn es ausbleibt.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/selftest-de.png" alt="Fenster des Selbsttests mit einer fehlenden Sirene, Erklärung, Ursachen und Lösung" width="49%"> <img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/healthcheck-list-de.png" alt="HealthCheck-Dienste mit letztem Lebenszeichen, Intervall und Status" width="49%"></p>

### Dashboard-Karten

Tastenfeld und Status als Karten für jedes Dashboard ("Karte hinzufügen" › "Alarmageddon"), für alle, die das Dashboard sehen dürfen. Wo ein Code eingerichtet ist, wird er abgefragt.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/cards-de.png" alt="Die Karten Alarmageddon und Alarmageddon Status auf einem Dashboard" width="100%"></p>

### Und vieles mehr

- **Mehrere Alarmanlagen** in einem Home Assistant, jede mit eigenen Modi, Sensoren, Plan, Aktionen und Akzentfarbe.
- **Modi nach Wahl:** "Anwesend", "Abwesend" und "Nacht", jeder einzeln schaltbar, mit eigenen Verzögerungen und Zonen.
- **Eigene Töne** neben den mitgelieferten, im Panel hochgeladen und vor dem Einsatz geprüft.
- **Backups** von allem, was du eingerichtet hast, standardmässig wöchentlich, mit Protokoll und aufgezeichneten Alarmen, nie mit Codes.
- **Deutsch und Englisch**, je nach Sprache von Home Assistant.

## Ehrliche Grenzen

Alarmageddon ist keine zertifizierte Alarmanlage:

- Fallen Home Assistant, Strom, Netzwerk oder der Funk-Koordinator aus, gibt es keinen Alarm. Eine Sirene mit eigenem Akku hilft für den kritischen Einsatz; ein HealthCheck-Dienst meldet wenigstens, dass Home Assistant schweigt.
- Wie lange eine Sirene klingen darf, ist je nach Ort verschieden geregelt. Prüfe, was für dich gilt, und stelle die Dauer in den Alarmaktionen ein.
- Ein Ton "bis zum Deaktivieren" und eine Sirene ohne Schritt "aus" laufen, bis jemand deaktiviert.

## Apple HomeKit

1. Die Alarm-Entität in die HomeKit-Bridge von Home Assistant aufnehmen (Domain `alarm_control_panel` oder die Entität einschliessen).
2. Eine HomeKit-App (zum Beispiel Apple Home) zeigt "Aus" und die eingeschalteten Modi.
3. Mit Code: HomeKit fragt ihn nicht ab. Ihn in der Konfiguration der HomeKit-Bridge (`entity_config` → `code`) oder als Standardcode in den Einstellungen der Entität hinterlegen. Der Wechsel zwischen Modi im scharfen Zustand verlangt den Code ebenfalls (je Anlage abschaltbar unter Konfiguration › Anlage).

## Mehr erfahren

- **[📖 Handbuch](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/docs/MANUAL.de.md):** jede Ansicht und jede Einstellung im Detail, alle Sicherheitsmechanismen, Entitäten, Zahlen und Grenzen, Routinen, Plan, Selbsttest, HealthCheck, Empfangsprüfung, Backup, Hinweise für Entwickler.
- **[Änderungen](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/CHANGELOG.de.md):** was sich in welcher Version geändert hat.
- **Fehler und Ideen:** [GitHub Issues](https://github.com/Diegofuego871/ha-alarmageddon/issues).
- **English:** [README in English](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/README.md).
- **Lizenz:** siehe [LICENSE](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/LICENSE).
