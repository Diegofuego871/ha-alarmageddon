# Fenster mit Listen am Handy, Variante C (v1)

Wunsch des Nutzers (2026-12-06): Variante C der Backup-Liste ([backup-liste-handy-v1](../backup-liste-handy-v1/README.md)) auch für
die übrigen Fenster mit Listen. Eine Zeile ist kompakt (Symbol, Name, ein bis zwei kleine Zeilen, rechts der runde Pfeil), ein Tipp
auf die Zeile öffnet ein Blatt von unten mit den Angaben und grossen Knöpfen über die ganze Breite; "Löschen" ist rot und fragt wie
überall mit dem kleinen Fenster in der Mitte (1.157.0).

Alle Bilder stammen aus dem Nachbau des Panels (echte Stile, Symbole, Kopf und Fusszeile der Fenster), dunkles Theme, erfundene
Daten. Quelle: `src/shots.mjs`. Am Computer bleiben alle Fenster wie heute: dort stehen die Knöpfe schon in derselben Zeile.

Welche Fenster betroffen sind (geprüft im Nachbau, Handy 390 × 844):

| Fenster | Heute am Handy | Mit C |
| --- | --- | --- |
| Routinen | gut 2 Routinen im Bild, Knöpfe in eigener Zeile | 6 Routinen im Bild |
| Eigene Töne | Knöpfe in eigener Zeile | 5 Töne im Bild, Play bleibt in der Zeile |
| Codes pro Person | schon kompakt (2 Knöpfe in der Zeile) | gleich hoch, nur einheitlich |
| HealthCheck-Dienste | 3 Dienste im Bild, 5 Knöpfe in eigener Zeile | 5 Dienste im Bild |
| Empfängergruppen | 1 bis 2 Gruppen im Bild, Handys als grosse Pillen | 4 Gruppen im Bild |
| Backups | 4 Backups im Bild | 7 Backups im Bild (siehe backup-liste-handy-v1) |

Nicht betroffen: die Tabelle unter Konfiguration › Sensoren (schon eine Zeile mit Stift), "Sensoren hinzufügen" (Liste zum Ankreuzen)
und die Fenster mit Verläufen (Tabellen ohne Knöpfe).

## Routinen

Der Schalter bleibt in der Zeile (Symbol, Schalter, Text wie überall). Unter dem Namen "Wann" und "→ Dann" je eine Zeile, darunter nur
die Warnungen ("Bestätigung fehlt", "Umgeht den Code"); "Gilt in" steht im Blatt. Das Blatt hat keinen eigenen Schalter.

| Heute | Liste | Blatt |
| --- | --- | --- |
| ![Heute](routinen-heute-handy.png) | ![Liste](routinen-liste-handy.png) | ![Blatt](routinen-blatt-handy.png) |

## Eigene Töne

Play bleibt in der Zeile (der häufigste Griff), Länge und Grösse sowie die Verwendung je eine kleine Zeile.

| Heute | Liste | Blatt |
| --- | --- | --- |
| ![Heute](toene-heute-handy.png) | ![Liste](toene-liste-handy.png) | ![Blatt](toene-blatt-handy.png) |

## Codes pro Person

Heute schon kompakt. Mit C nur der Einheitlichkeit wegen; das Blatt sagt, dass der Code verschlüsselt gespeichert und nie angezeigt wird.

| Heute | Liste | Blatt |
| --- | --- | --- |
| ![Heute](codes-heute-handy.png) | ![Liste](codes-liste-handy.png) | ![Blatt](codes-blatt-handy.png) |

## HealthCheck-Dienste

Zustand mit farbigem Punkt (rot gescheitert, grün in Ordnung), darunter Abstand und letzter Aufruf. Adresse, Zusatz bei Fehler und die
fünf Aktionen stehen im Blatt; die Zeile "Sortieren nach" bleibt wie heute.

| Heute | Liste | Blatt |
| --- | --- | --- |
| ![Heute](healthcheck-heute-handy.png) | ![Liste](healthcheck-liste-handy.png) | ![Blatt](healthcheck-blatt-handy.png) |

## Empfängergruppen

Die Handys stehen nicht mehr als Pillen in der Liste, nur ihre Zahl und der Stand der Empfangsprüfung; die Pillen stehen im Blatt.
Eine Gruppe von Home Assistant trägt das Symbol von Home Assistant; "Löschen" ist dort gesperrt mit Hinweis darunter (wie seit 1.157.0).

| Heute | Liste | Blatt |
| --- | --- | --- |
| ![Heute](gruppen-heute-handy.png) | ![Liste](gruppen-liste-handy.png) | ![Blatt](gruppen-blatt-handy.png) |

## Offene Fragen zum Entscheid

1. Alle sechs Fenster auf C umstellen (Routinen, Töne, Codes, HealthCheck-Dienste, Empfängergruppen, Backups)?
2. Codes ebenfalls, obwohl sie heute schon kompakt sind (Einheitlichkeit gegen einen Tipp mehr)?
3. Backups mit oder ohne die Abschnitte "Eigene" und "Automatische" (Frage aus backup-liste-handy-v1)?
