# Sensoren von einer Wartungsmeldung ausschliessen (v1)

Ansatz des Nutzers (2026-12-05): nicht als Option am Sensor und nicht je Modus, sondern dort, wo die Meldung eingestellt wird.
Im Fenster der Meldung "Batterie schwach" oder "Sensor nicht erreichbar" steht unten eine Zeile "Sensoren ausschliessen"; sie
öffnet ein zweites Fenster mit Suche, in dem man Sensoren wählt, hinzufügt und wieder entfernt. Dazu eine orange Pille in der
Sensoransicht. Die Umsetzung kommt in einem eigenen Release nach 1.145.0, erst nach dem Entscheid.

Alle Bilder stammen aus dem Nachbau des Panels (echte Stile), mit erfundenen Daten. Quelle: `src/shots.mjs`.

## 1. Zeile im Fenster der Meldung

Neues Kapitel "Ausnahmen" unter "Einstellungen": eine Zeile mit der Zahl der ausgeschlossenen Sensoren, ihren Namen und dem
Knopf "Ausnahmen bearbeiten". Braucht kaum Platz, auch mit vielen Ausnahmen.

| Handy | Computer |
| --- | --- |
| ![Meldung, Handy](1-meldung-handy.png) | ![Meldung, Computer](1-meldung-computer.png) |

## 2. Das zweite Fenster

### Variante A: Liste mit Papierkorb, "Sensoren hinzufügen" öffnet die Auswahl (wie beschrieben)

Das Fenster zeigt nur die ausgeschlossenen Sensoren, je mit Papierkorb. "Sensoren hinzufügen" öffnet die bekannte Auswahl
(derselbe Aufbau wie "Sensoren hinzufügen" unter Konfiguration › Sensoren: Suche, Pillen, Ankreuzen).

| Liste, Handy | Auswahl, Handy |
| --- | --- |
| ![Liste, Handy](2a-liste-handy.png) | ![Auswahl, Handy](2a-auswahl-handy.png) |

| Liste, Computer | Auswahl, Computer |
| --- | --- |
| ![Liste, Computer](2a-liste-computer.png) | ![Auswahl, Computer](2a-auswahl-computer.png) |

### Variante B: eine einzige Liste zum Ankreuzen

Alle Sensoren in einer Liste, die ausgeschlossenen stehen oben unter "Ausgeschlossen (3)". Ein Tipp schliesst aus oder nimmt
wieder auf; die Pille "Nur ausgeschlossene" zeigt nur sie.

| Handy | Computer |
| --- | --- |
| ![Eine Liste, Handy](2b-eine-liste-handy.png) | ![Eine Liste, Computer](2b-eine-liste-computer.png) |

### Vergleich und Empfehlung

| | Variante A | Variante B |
| --- | --- | --- |
| Fenster übereinander | drei (Meldung, Liste, Auswahl) | zwei (Meldung, Liste) |
| Was ist ausgeschlossen? | auf einen Blick, nur diese Sensoren | oben in der Liste, darunter alle anderen |
| Entfernen | Papierkorb | Häkchen wegnehmen |
| Bausteine | Auswahl gibt es schon | Liste mit Ankreuzen gibt es schon |

**Empfehlung: Variante B.** Ein Fenster weniger, Hinzufügen und Entfernen an derselben Stelle, und am Handy weniger Wege.
Variante A ist die bessere Wahl, wenn die Liste der Ausnahmen für sich stehen soll (zum Beispiel mit vielen Sensoren im Haus,
aber wenigen Ausnahmen).

## 3. Sensoransicht

Ein ausgeschlossener Sensor trägt in der Sensoransicht eine orange Pille unter den Marken. Ein Tipp darauf öffnet die
Ausnahmen der Meldung. Ist der Sensor von beiden Meldungen ausgeschlossen, stehen zwei Pillen da.

| Handy | Computer |
| --- | --- |
| ![Sensoransicht, Handy](3-sensoransicht-handy.png) | ![Sensoransicht, Computer](3-sensoransicht-computer.png) |

## Wie es wirken soll (Vorschlag)

- Je Meldung eine eigene Liste: "Batterie schwach" und "Sensor nicht erreichbar" getrennt. Gilt für alle Anlagen und alle
  Modi (die Wartungsmeldungen sind schon heute gemeinsam).
- Ausgeschlossen heisst: für diesen Sensor geht diese Wartungsmeldung nicht hinaus. Alarm, die Störungsmeldung "Ausfall
  (scharf)", "Ausfall gilt als Alarm" und "Muss beim Scharfschalten erreichbar sein" bleiben, wie sie sind.
- Geändert wird im Entwurf der Seite Meldungen ("Übernehmen", dann "Speichern"), wie alle Einstellungen der Meldung.
- Die Karte der Meldung nennt die Zahl ("… · 3 Sensoren ausgeschlossen"). Die Liste gehört ins Backup.

## Offene Fragen

1. Variante A oder B für das zweite Fenster?
2. Zählt ein ausgeschlossener Sensor weiter als Problem in Statuskachel, Statusentität und Dashboard-Karte? Empfehlung: nein
   (sonst steht dort dauernd "1 Problem"); in Sensorliste und Plan bleibt sein Zustand sichtbar.
3. Die Pille in der Sensoransicht: so übernehmen? Text "Keine Meldung: Batterie schwach" beziehungsweise "Keine Meldung:
   nicht erreichbar".

## Entscheid des Nutzers (2026-12-05) und Umsetzung in 1.146.0

- Zweites Fenster: **Variante B** (eine Liste zum Ankreuzen, die ausgeschlossenen oben, Pille "Nur ausgeschlossene").
- Ein ausgeschlossener Sensor **zählt für diese Meldung nicht als Problem** (Statuskachel, Statusentität, Dashboard-Karte); sein Zustand
  bleibt in der Übersicht sichtbar.
- Pille in der Sensoransicht wie gezeigt ("Keine Meldung: …", orange); ein Tipp öffnet die Ausnahmen der Meldung.
- Nicht je Modus und nicht je Anlage: zwei Listen in den Einstellungen der Meldungen (`settings.notify["exclude"]`), im Backup.
