<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/brand/readme-logo.svg" alt="Alarmageddon" width="260"></p>

<p align="center">
<a href="https://github.com/Diegofuego871/ha-alarmageddon/releases/latest"><img src="https://img.shields.io/github/v/release/Diegofuego871/ha-alarmageddon?style=flat-square&label=Version" alt="Version"></a>
<a href="https://github.com/Diegofuego871/ha-alarmageddon/actions/workflows/tests.yml"><img src="https://img.shields.io/github/actions/workflow/status/Diegofuego871/ha-alarmageddon/tests.yml?branch=main&style=flat-square&label=Tests" alt="Tests"></a>
<a href="https://github.com/Diegofuego871/ha-alarmageddon/actions/workflows/validate.yml"><img src="https://img.shields.io/github/actions/workflow/status/Diegofuego871/ha-alarmageddon/validate.yml?branch=main&style=flat-square&label=HACS%20%2B%20hassfest" alt="HACS and hassfest"></a>
<a href="https://github.com/Diegofuego871/ha-alarmageddon/releases"><img src="https://img.shields.io/github/downloads/Diegofuego871/ha-alarmageddon/total?style=flat-square&label=Downloads" alt="Downloads"></a>
<a href="https://github.com/Diegofuego871/ha-alarmageddon/blob/main/LICENSE"><img src="https://img.shields.io/github/license/Diegofuego871/ha-alarmageddon?style=flat-square&label=Lizenz" alt="Lizenz"></a>
<a href="https://hacs.xyz"><img src="https://img.shields.io/badge/HACS-Integration-41BDF5?style=flat-square" alt="HACS"></a>
</p>

<p align="center"><a href="https://www.buymeacoffee.com/Diego871"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" width="217" height="60"></a></p>

[English](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/README.md)

**Eine vollständige Alarmanlage für Home Assistant, ohne eine einzige Automation.** Ein Einrichtungsassistent fragt, welche Sensoren wachen, was bei einem Alarm passiert und wer benachrichtigt wird; dann schaltest du scharf. Alles in einem Seitenpanel, am Computer und auf dem Handy; die Push-Meldungen kommen von selbst, und Alarmageddon behält sich selbst im Blick.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/overview-de.png" alt="Übersicht mit zwei Anlagen, der Statuskachel und der Sensorliste" width="100%"></p>

## In drei Schritten

<table>
<tr>
<td width="33%" align="center" valign="top"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/step-wizard-de.png" alt="Der Einrichtungsassistent auf dem Handy: Sensoren wählen" width="250"><br><b>1. Sensoren wählen</b><br>Der Einrichtungsassistent listet die Sensoren von Home Assistant und schlägt vor, wo jeder in "Anwesend", "Abwesend" und "Nacht" wacht.</td>
<td width="33%" align="center" valign="top"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/step-actions-de.png" alt="Alarmaktionen als Ablauf auf dem Handy" width="250"><br><b>2. Alarm festlegen</b><br>Push-Meldung, Sirene, Alarmton, Licht: ein Ablauf aus Schritten, jeder mit einem Knopf testbar.</td>
<td width="33%" align="center" valign="top"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/mobile-de.png" alt="Übersicht auf dem Handy" width="250"><br><b>3. Scharf schalten</b><br>Im Panel, auf dem Dashboard, per Routine oder aus jedem System, das Home Assistant kennt.</td>
</tr>
</table>

## Was du bekommst

- **In wenigen Minuten eingerichtet.** Ein Einrichtungsassistent führt jede neue Anlage durch Modi, Sensoren, Eingangstür und Verzögerungen, Code, Meldungen und Alarmaktionen, mit Vorschlägen nach Sensorart. Unterbrechen geht jederzeit; am nächsten Tag geht es genau dort weiter.
- **Keine Automationen, kein YAML.** Zonen je Modus, Ein- und Ausgangsverzögerung, Sirene und Alarmton, Routinen nach Zeit oder Gerät, Codes pro Person: alles eingebaut und grafisch eingestellt.
- **Push-Meldungen von selbst.** Alarm, scharf, deaktiviert, Sensor nicht erreichbar, Batterie schwach (erst, wenn sie über mehrere Prüfungen schwach bleibt, nie bei einem einzelnen Ausreisser): Du wählst nur die Empfänger. Die Alarmmeldung bringt ihre Knöpfe mit ("Quittieren", "Deaktivieren"), auf Wunsch kritisch.
- **Sensoren unter Beobachtung.** Batterie mit Prognose, Empfang, letzte Änderung und der Verlauf jedes Sensors über 30 Tage. Fällt ein Sensor im scharfen Zustand aus, erfährst du es.
- **Sehen, wo es geschieht.** Ein Plan für jedes Stockwerk, ein Plan je Anlage, mit den Sensoren darauf: ein Bereich oder eine Zone leuchtet in der Akzentfarbe, wenn etwas darin offen ist oder sich bewegt, rot bei einem Alarm. Plan hochladen, Sensoren setzen, Bereiche und Zonen zeichnen und mit einem Steuerkreuz auf dem Bildschirm genau einstellen, am Computer und auf dem Handy.
- **Mehr als Einbruch.** Regeln der Überwachung für Kühlschrank, Keller oder Luft melden, wenn ein Wert seine Grenzen verlässt, getrennt vom Alarm und nie mit der Sirene.
- **Behält sich selbst im Blick.** Ein Selbsttest prüft regelmässig (standardmässig alle paar Stunden, auf Wunsch bis alle 5 Minuten), ob alles, was die Anlagen brauchen, noch da und erreichbar ist. Ein HealthCheck-Dienst draussen (Healthchecks.io, Cronitor, Better Stack …) bekommt regelmässig ein Lebenszeichen und meldet sich, wenn Home Assistant verstummt; Alarmageddon protokolliert jedes Lebenszeichen und sagt dir, wenn ein Dienst nicht mehr antwortet.
- **Nachvollziehbar.** Jeder Alarm wird mit Zeitachse aufgezeichnet: welcher Sensor, welche Schritte, welche Meldungen, wer quittiert hat.
- **Im Zweifel alarmieren.** Zustand, Verzögerungen und Alarme überstehen Neustart und Absturz, kein Gerät hält die Sirene auf, ein Wächter beaufsichtigt den Ablauf. Eine Tür, die zu ist, aus dem Funk fällt und offen zurückkommt, gilt als geöffnet; ein Tür-, Fenster- oder Bewegungssensor, der nicht antwortet, verhindert das Scharfschalten; ein weiterer Sensor während eines Alarms wird gemeldet und startet auf Wunsch die Alarmaktionen erneut.
- **Bleibt zu Hause.** Keine Cloud, kein Konto. Jede Anlage ist eine gewöhnliche `alarm_control_panel`-Entität; jeder Sensor von Home Assistant funktioniert (Zigbee, Z-Wave, Thread/Matter, WLAN, Bluetooth).

## Warum ohne Automationen?

Viele Alarmanlagen in Home Assistant sind ein Bündel von Automationen um eine Alarm-Entität. Das geht gut, bis etwas Ungewöhnliches geschieht: ein zweiter Sensor, während die erste Automation noch läuft, ein Neustart mitten im Alarm, ein Gerät, das nicht antwortet, eine umbenannte Entität. Alarmageddon ist stattdessen ein Stück Code, nur für diesen Zweck gebaut:

- **Ein Automat entscheidet.** Jede Änderung eines Sensors geht durch dieselben Regeln, eine nach der anderen. Nichts hängt vom Modus einer Automation ab ("single", "restart", "queued") oder davon, welche Automation zuerst läuft.
- **Neustart und Absturz sind eingeplant.** Zustand, Verzögerungen und der Schritt, den die Alarmaktionen erreicht hatten, werden sofort geschrieben und laufen nach einem Neustart weiter. Eine laufende Automation ist nach einem Neustart weg.
- **Nichts hält die Sirene auf.** Jeder Aufruf eines Geräts hat eine Zeitgrenze, ein scheiternder Schritt stoppt den Rest nie, und ein Wächter beaufsichtigt den ganzen Ablauf. In Automationen müsstest du das alles in jede einzeln einbauen.
- **Sicher ändern.** Änderungen sind ein Entwurf, den die Integration vor dem Speichern prüft; der Selbsttest findet eine fehlende oder nicht erreichbare Sirene, einen Lautsprecher oder Empfänger, bevor ein Alarm sie braucht.
- **Sicherheit eingebaut.** Codes pro Person nur als Hash mit Salz und mit wachsender Sperre, Push-Knöpfe, die nur vom Handy eines Empfängers wirken, ein Panel nur für Administratoren.
- **Getestet wie ein Produkt.** Jede Zusage oben wird von automatischen Tests geprüft, und eine Mutationsprobe baut jede Schutzmassnahme aus und verlangt, dass ein Test scheitert.

Automationen bleiben möglich: Jede Anlage ist eine gewöhnliche `alarm_control_panel`-Entität mit Entitäten "Bereit" und Zonen, und "Eigene Aktion" im Ablauf ruft alles auf, was Home Assistant kann. Das [Handbuch](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/docs/MANUAL.de.md#warum-ohne-automationen) erklärt es im Detail, auch, was Automationen weiterhin besser können.

## Installation

1. **Installieren:** HACS → drei Punkte → "Benutzerdefinierte Repositories" → `https://github.com/Diegofuego871/ha-alarmageddon`, Typ "Integration". "Alarmageddon" installieren und Home Assistant neu starten.
2. **Anlage hinzufügen:** Einstellungen → Geräte & Dienste → "Integration hinzufügen" → "Alarmageddon". Name vergeben. Weitere Anlagen lassen sich auch im Panel hinzufügen ("Anlage hinzufügen").
3. **Einrichten:** "Alarmageddon" in der Seitenleiste öffnen (nur Administratoren). Der Einrichtungsassistent startet von selbst und geht Modi, Sensoren, Eingang und Verzögerungen, einen Code, Meldungen und Alarmaktionen durch; jeder Schritt wird mit "Weiter" gespeichert. Danach findest du alles unter Konfiguration; Routinen, Codes pro Person, eigene Töne, HealthCheck und Backup stehen unter Konfiguration › Anlage. Mit "Testmeldung senden" und dem Abspielknopf eines Schritts probierst du alles ohne Alarm aus.

## Rundgang

### Der Einrichtungsassistent

Jede neue Anlage beginnt mit ihm: bis zu sieben kurze Schritte, die erklären, was sie fragen. Sensoren werden nach Art vorgeschlagen (Türen und Fenster in jedem Modus, Bewegung nur bei Abwesend, Rauch, Wasser und Gas immer), die Alarmaktionen nutzen den echten Editor mit "Sirene 3 Minuten" und "Alarmton" zum schnellen Hinzufügen, und die Überwachung erscheint nur, wenn Home Assistant passende Sensoren hat. "Später" bringt ihn am nächsten Tag beim selben Schritt zurück; unter Konfiguration › Anlage lässt er sich jederzeit erneut starten, mit allem, was eingerichtet ist, vorgewählt.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/wizard-de.png" alt="Einrichtungsassistent beim Schritt Zuordnung und Eingang: links die Schritte, die Sensortabelle nach Sensorart vorbelegt" width="100%"></p>

### Was bei einem Alarm passiert

Ein Ablauf aus Schritten, auf Wunsch je Modus: Push-Meldung, Gerät schalten, Ton abspielen, Warten, Szene oder eigene Aktion. Eine Aktions-Gruppe wiederholt Schritte, zum Beispiel für ein Blinklicht. Geräte kehren beim Deaktivieren in ihren vorherigen Zustand zurück. Wie lange die Sirene läuft, bestimmst allein du.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/actions-de.png" alt="Alarmaktionen als Ablauf: Push-Meldung, Voralarm, Sirene ein, Warten, Sirene aus" width="100%"></p>

### Der Alarm

Ein rotes Band nennt den Sensor, der ausgelöst hat, mit den Knöpfen "Quittieren" (der Alarm endet, die Anlage bleibt scharf) und "Deaktivieren". Dieselben Knöpfe stehen in der Push-Meldung. Jeder Alarm wird vom Auslösen bis zum Quittieren aufgezeichnet (erfundene Daten, links das Handy, rechts der Computer):

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/alarm-live-handy-de.gif" alt="Ein Alarm live auf dem Handy: Eingangsverzögerung, Alarm, Quittieren" width="240"> <img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/alarm-live-desktop-de.gif" alt="Derselbe Alarm auf dem Computer: die Zeitachse füllt sich im Protokoll" width="520"></p>

### Sensoren im Blick

Ein Tipp auf einen Sensor zeigt, was er getan hat: eine Grafik je Sensorart über 3 Stunden bis 30 Tage, die Ereignisse mit dem Zustand der Anlage in diesem Moment, dazu Batterie und Empfang mit Verlauf. Ein Sensor, den eine Regel der Überwachung verwendet, listet auch seine Regeln, und jede Grenze steht in der Grafik.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/sensor-de.png" alt="Sensoransicht einer Tür: Verlauf über 7 Tage mit Kennzahlen und Ereignisliste" width="100%"></p>

### Plan

Eine dritte Ansicht der Übersicht neben "Liste" und "Karten": dein Plan für jedes Stockwerk, die Sensoren als Symbole und die Bereiche und Zonen, die du gezeichnet hast. Jede Anlage hat ihren eigenen Plan. Ein Bereich oder eine Zone leuchtet in der Akzentfarbe, solange etwas darin offen ist oder sich bewegt, und wird rot bei einem Alarm oder bei Rauch, Wasser und Gas; eine schwache Batterie zeigt eine orange Marke, ein nicht erreichbarer Sensor ist rot gestrichelt. Ein Tipp auf ein Symbol öffnet die Sensoransicht. "Bearbeiten" öffnet den Editor: Stockwerke hinzufügen, das Planbild hochladen (PNG, JPEG oder WebP; andere Formate wandelt dein Browser um), Sensoren antippen und setzen, Bereiche und Zonen als Rechteck oder Vieleck zeichnen und jeden Punkt mit dem Steuerkreuz genau einstellen. Der Plan zeigt nur an: er löst nie etwas aus, quittiert nichts und ändert nichts, und er gehört zum Backup.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/plan-de.png" alt="Die Übersicht als Plan: das Erdgeschoss mit zwei leuchtenden Bereichen, die Stockwerkleiste mit Zählern und die Karte Jetzt aktiv" width="100%"></p>

### Überwachung

Neben dem Alarm, standardmässig aus: Regeln für das, was nichts mit Einbrechern zu tun hat. Ein Kühlschrank, der zu warm wird, ein feuchter Keller, schlechte Luft. Sie melden "Ausserhalb der Grenzen" und "Wieder in Ordnung" und lösen nie die Sirene aus.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/monitor-de.png" alt="Regeln der Überwachung: Kühlschrank zu warm mit den Abläufen ausserhalb der Grenzen und wieder in Ordnung" width="100%"></p>

### Selbsttest

Alarmageddon prüft sich alle paar Stunden (scharf öfter; beides von 5 Minuten bis 24 Stunden einstellbar) und nach jedem Speichern selbst: Gibt es alle Sirenen, Lautsprecher, Aktionen und Empfänger noch, die die Anlagen verwenden, sind sie erreichbar, und ist ein Schritt, eine Meldung oder ein Lebenszeichen gescheitert? Die Statuskachel zeigt das Ergebnis; ein Fenster erklärt jedes Problem mit Ursachen und wie man es behebt, mit einem Sprung an die richtige Stelle, und listet alles Geprüfte auf, grün, wenn in Ordnung. Jede Anlage hat eine Entität "Selbsttest", und Home Assistant führt die Probleme unter Reparaturen auf. Der Selbsttest liest nur: er schaltet nie etwas und hält nie einen Alarm auf.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/selftest-de.png" alt="Fenster des Selbsttests mit einer fehlenden Sirene, der Erklärung, den Ursachen und der Behebung" width="100%"></p>

### HealthCheck

Und wenn Home Assistant selbst ausfällt? Dann kann nichts darin es dir sagen. Unter Konfiguration › Anlage › HealthCheck schickt Alarmageddon bis zu fünf Diensten draussen, etwa Healthchecks.io, Cronitor, Better Stack oder Uptime Kuma, alle 1 Minute bis 24 Stunden ein Lebenszeichen. Bleiben die Lebenszeichen aus, meldet sich der Dienst. Solange der Selbsttest Probleme hat, ruft Alarmageddon stattdessen die Fehler-URL auf, so erfährst du auch davon. Es geht mit jedem Dienst, der einen einfachen Aufruf einer URL annimmt: Für bekannte Dienste wird der Fehler-Zusatz vorgeschlagen, entscheiden tust du. "Fehler senden" und "Lebenszeichen senden" probieren jeden Dienst aus; im Kapitel stehen auch der Selbsttest und seine zwei Abstände (nicht scharf, scharf). Der runde Knopf "Protokoll" zeigt je Dienst wie bei einem Sensor jedes Lebenszeichen von bis zu einem Jahr: Erfolgsquote, Antwortzeit, Fehler, Tests und Lücken. Sind Dienste eingerichtet, zeigt die Statuskachel der Übersicht Selbsttest und Dienste nebeneinander. Antwortet ein Dienst nicht mehr, meldet Alarmageddon das nach der Zahl gescheiterter Aufrufe, die du wählst, und noch einmal, wenn er wieder antwortet (Konfiguration › Benachrichtigungen).

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/healthcheck-list-de.png" alt="Das Fenster HealthCheck-Dienste: drei Dienste mit Name, gekürzter URL, letztem Lebenszeichen, Intervall, Status und runden Knöpfen für das Protokoll, zum Testen, Bearbeiten und Entfernen" width="100%"></p>

### Dashboard-Karten

Bedienteil und Status gibt es als Karten für jedes Dashboard ("Karte hinzufügen" › "Alarmageddon"), für alle Personen, die das Dashboard sehen dürfen. Wo ein Code programmiert ist, wird er verlangt.

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-alarmageddon/main/docs/img/cards-de.png" alt="Die Karten Alarmageddon und Alarmageddon Status auf einem Dashboard" width="100%"></p>

## Sicherheit

Eine Alarmanlage muss funktionieren, wenn etwas anderes es nicht tut. Das ist eingebaut und wird bei jeder Änderung von Tests geprüft:

- **Neustart und Absturz:** Jeder Wechsel des Zustands wird sofort geschrieben. Eine Eingangsverzögerung, die während eines Neustarts abläuft, wird zum Alarm; ein laufender Alarm geht weiter.
- **Nichts hält die Sirene auf:** Ein Gerät, das nicht antwortet, wird nach 10 Sekunden übergangen; ein scheiternder Schritt stoppt den Rest nie; ein Wächter startet den Ablauf selbst, wenn er ausbleibt.
- **Codes:** nur als Hash mit Salz gespeichert, nie angezeigt, nie in einem Backup. Fünf falsche Codes sperren die Codes für eine Minute, jede weitere Sperre länger (bis 15 Minuten); die Sperre übersteht Speichern und Neustart, jeder falsche Code steht im Protokoll, und eine Sperre kommt als Push-Meldung. Auch der Wechsel zwischen Modi im scharfen Zustand verlangt den Code (je Anlage abschaltbar). Hauptcode, Codes pro Person und alle Schalter zum Code stellst du im Panel ein.
- **Nur Administratoren** erreichen das Panel und seine Befehle. Knöpfe in Push-Meldungen wirken nur vom Handy eines Empfängers.
- **Ausfälle:** Ein Sensor, der im scharfen Zustand nicht mehr antwortet (auch einer, der schon während der Ausgangsverzögerung ausfiel), wird gemeldet (höchstens alle 10 Minuten je Sensor) oder zählt auf Wunsch als Alarm. Ein Sensor, der zu war, ausfällt und offen zurückkommt, gilt als geöffnet (nach 2 Sekunden). Türen, Fenster und Bewegungsmelder müssen beim Scharfschalten erreichbar sein (einstellbar je Sensorart und je Sensor).
- **Während eines Alarms:** Ein weiterer Sensor wird gemeldet; mit "Nachalarm" laufen die Alarmaktionen erneut, wenn sie vorbei sind (standardmässig aus, höchstens 1 bis 10 Mal, auf Wunsch je Modus). Quittieren und sofort ein neuer Alarm schalten die Sirene des neuen Alarms nicht mehr ab.
- **Speichern im scharfen Zustand:** Jedes Speichern lädt die Anlage neu; ein Sensor, der in diesem Moment öffnet oder ausfällt, wird danach ausgewertet, nie vergessen.
- **Selbsttest:** prüft regelmässig, ob alles, was der Alarm braucht, da und erreichbar ist, und hält fest, was scheiterte; er liest nur und hält nie einen Alarm auf.
- **HealthCheck:** Lebenszeichen an einen Dienst draussen melden ein verstummtes Home Assistant. Die Ping-URL steht ganz nur im Panel und im Backup, nie im Log oder in einer Meldung; ein Lebenszeichen wartet höchstens 10 Sekunden.
- **Getestet:** über 2100 automatische Tests gegen ein echtes Home Assistant (in zwei Versionen), rund 11 500 Prüfungen der Oberfläche und eine Mutationsprobe, die jede von 626 Schutzmassnahmen ausbaut und verlangt, dass ein Test scheitert.

### Grenzen

Alarmageddon ist keine zertifizierte Alarmanlage:

- Fällt Home Assistant, der Strom, das Netzwerk oder der Funk-Koordinator aus, gibt es keinen Alarm. Für kritische Einsätze hilft eine Sirene mit eigenem Akku; ein HealthCheck-Dienst meldet wenigstens, dass Home Assistant verstummt ist.
- Wie lange eine Sirene laufen darf, ist von Ort zu Ort verschieden geregelt. Kläre, was bei dir gilt, und stelle die Dauer in den Alarmaktionen ein.
- Ein Ton "bis zum Deaktivieren" und eine Sirene ohne Schritt "aus" laufen, bis jemand deaktiviert.

## Apple HomeKit

1. Die Alarm-Entität in die HomeKit Bridge von Home Assistant aufnehmen (Domäne `alarm_control_panel` oder die Entität einschliessen).
2. Apple Home zeigt "Aus" und die eingeschalteten Modi.
3. Mit Code: HomeKit fragt nicht danach. Trage ihn in der Konfiguration der HomeKit Bridge ein (`entity_config` → `code`) oder als Standardcode in den Einstellungen der Entität. Seit 1.87.0 verlangt auch der Wechsel zwischen Modi im scharfen Zustand den Code; ist er dort eingetragen, wechselt Apple Home wie bisher. Seit 1.88.0 lässt sich das je Anlage abschalten (Konfiguration › Anlage › "Moduswechsel verlangt den Code"). `entity_config` gehört zur YAML-Konfiguration der HomeKit Bridge; ein Standardcode gilt für jeden Aufruf ohne Code, auch fürs Deaktivieren.

## Mehr erfahren

- **[Handbuch](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/docs/MANUAL.de.md):** jede Ansicht und jede Einstellung im Detail, der Einrichtungsassistent, alle Sicherheitsmechanismen, Entitäten, Zahlen und Grenzen, Routinen, Selbsttest, HealthCheck, Backup, Hinweise für Entwickler.
- **[Änderungsprotokoll](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/CHANGELOG.de.md):** was sich in welcher Version geändert hat.
- **Sprachen:** Die Integration ist auf Englisch und wechselt auf Deutsch, wenn Home Assistant auf Deutsch läuft.
- **Lizenz:** siehe [LICENSE](https://github.com/Diegofuego871/ha-alarmageddon/blob/main/LICENSE).
