# Rückfrage beim Löschen, überall gleich (v1)

Wunsch des Nutzers (2026-12-06): Die Rückfrage beim Löschen ist heute nicht einheitlich. Am Handy erscheint sie mal als Blatt von
unten (Aktion), mal als ganzes Fenster mit grünem Knopf "Löschen" (Backup) und mal als ganzes Fenster mit rotem Knopf (Code).
Neu: ein kleines Fenster in der Mitte, der Hintergrund bleibt sichtbar und wird nur leicht abgedunkelt. Jede Rückfrage zum Löschen
sieht danach genau gleich aus.

Alle Bilder stammen aus dem Nachbau des Panels (echte Stile), dunkles Theme, erfundene Daten. Quelle: `src/shots.mjs`.

Für alle Varianten gleich: Breite höchstens 360 px, Abstand zum Rand mindestens 24 px, runde Ecken wie jedes Fenster, kein X
(Abbrechen, Escape und ein Tipp daneben schliessen), der Name des Gelöschten fett in Anführungszeichen, "Löschen" immer rot mit
Papierkorb, "Abbrechen" immer links.

## Variante A: Symbol und Titel nebeneinander

Wie der Kopf aller anderen Fenster (rote Kachel mit Papierkorb, Titel daneben), Text linksbündig, Knöpfe gleich breit.

| Handy | Computer |
| --- | --- |
| ![A, Handy](a-action-handy.png) | ![A, Computer](a-action-computer.png) |

## Variante B (Empfehlung): Symbol im Kreis oben, alles mittig

Wie die Rückfrage des Handys selbst. Auf einen Blick als Warnung erkennbar, ruhig und kompakt; auch ein langer Titel
("Alarmageddon-Backup löschen?") hat Platz.

| Handy | Computer |
| --- | --- |
| ![B, Handy](b-action-handy.png) | ![B, Computer](b-action-computer.png) |
| ![B, Backup, Handy](b-backup-handy.png) | ![B, Backup, Computer](b-backup-computer.png) |

## Variante C: wie B, Knöpfe untereinander

"Löschen" oben über die ganze Breite, "Abbrechen" darunter. Grösste Trefferflächen, aber höher.

| Handy | Computer |
| --- | --- |
| ![C, Handy](c-action-handy.png) | ![C, Computer](c-action-computer.png) |

## Wo es gilt (heutiger Stand)

| Stelle | Heute |
| --- | --- |
| Aktion oder Gruppe (Aktionen) | Rückfrage, am Handy Blatt von unten |
| Regel und Schritt der Überwachung | Rückfrage, am Handy Blatt von unten |
| Vorfall im Protokoll | Rückfrage, rot |
| Alarm im Protokoll | Rückfrage, nicht rot |
| HealthCheck-Dienst | Rückfrage, nicht rot |
| Eigener Ton | Rückfrage, nicht rot |
| Stockwerk im Plan-Editor | Rückfrage, nicht rot |
| Backup | eigenes Fenster, Knopf grün |
| Code pro Person | eigenes Fenster, Knopf rot |
| Empfängergruppe | eigenes Fenster |
| Anlage löschen, Anlage zurücksetzen | Fenster mit Eingabe des Namens, danach Rückfrage |

Nach dem Entscheid laufen alle diese Stellen über einen einzigen Baustein. Bei "Anlage löschen" und "Anlage zurücksetzen" bleibt
das Fenster mit der Eingabe des Namens (es ist ein Formular); die Rückfrage danach ist die neue.
