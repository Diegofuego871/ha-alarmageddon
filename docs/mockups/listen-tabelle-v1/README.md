# Fenster mit Listen als Tabelle (v1)

Wunsch des Nutzers (2026-12-06): "Wie heute, aber immer eine Tabelle, sortierbar, Knöpfe wie heute. Oben immer eine Suche/Filter."
Betroffen sind alle Fenster mit Listen: Routinen, eigene Töne, Codes pro Person, HealthCheck-Dienste, Empfängergruppen, Backups.

Alle Bilder stammen aus dem Nachbau des Panels (echte Stile, Symbole, Kopf und Fusszeile der Fenster), dunkles Theme, erfundene Daten.
Quelle: `src/shots.mjs`.

Für alle gleich:

- Oben die Suche wie heute, darunter (am Computer daneben) Filter als Pillen mit Anzahl.
- Eine Tabelle wie heute bei Codes und Backups: Kopfzeile mit sortierbaren Spalten (Pfeil an der gewählten Spalte), die Kopfzeile
  klebt beim Rollen. Die runden Knöpfe wie heute, rechts in der Zeile.
- Am Handy wie die Backups heute: die wichtigsten Spalten in einer Zeile, die Knöpfe darunter rechts. Passen die Knöpfe daneben (Codes:
  zwei Knöpfe), stehen sie in derselben Zeile. Spalten, die am Handy keinen Platz haben, stehen klein unter dem Namen.
- Am Computer sind alle Fenster mit Listen gleich breit (1040 px), damit Tabelle und Knöpfe ganz Platz haben.

| Handy | Computer |
| --- | --- |
| ![Handy, alle Listen](uebersicht-handy.png) | ![Computer, alle Listen](uebersicht-computer.png) |

## Was sich gegenüber heute ändert

| Fenster | Spalten Computer | Spalten Handy | Filter (neu, Vorschlag) | Sonst neu |
| --- | --- | --- | --- | --- |
| Routinen | Aktiv, Name, Wann, Dann, Gilt in | Aktiv, Name (Wann und Dann klein darunter) | Alle, Aktiv, Ausgeschaltet, Mit Warnung | heute Karten, neu Tabelle |
| Eigene Töne | Ton, Länge, Grösse, Verwendet in | Ton (Länge und Grösse darunter), Verwendet in | Alle, Genutzt, Nicht genutzt | heute Karten, neu Tabelle |
| Codes pro Person | Name, Benutzer | Name, Benutzer | Alle, Mit Benutzer, Ohne Benutzer | nur die Filter |
| HealthCheck-Dienste | Dienst, Zuletzt, Intervall, Status | Dienst, Status | Alle, Gescheitert, In Ordnung | am Handy sortierbare Spaltenköpfe statt "Sortieren nach" |
| Empfängergruppen | Name, Mitglieder | Name, Mitglieder (Anzahl statt Pillen) | wie heute (Alle, Von Alarmageddon, Von Home Assistant) | am Handy die Zahl der Handys statt der Pillen |
| Backups | Backup, Datum, Alarmanlagen | Backup, Datum | Alle, Eigene, Automatische (statt "Nur automatische") | – |

## Einzelbilder

| | Handy | Computer |
| --- | --- | --- |
| Routinen | ![](routinen-handy.png) | ![](routinen-computer.png) |
| Eigene Töne | ![](toene-handy.png) | ![](toene-computer.png) |
| Codes pro Person | ![](codes-handy.png) | ![](codes-computer.png) |
| HealthCheck-Dienste | ![](healthcheck-handy.png) | ![](healthcheck-computer.png) |
| Empfängergruppen | ![](gruppen-handy.png) | ![](gruppen-computer.png) |
| Backups | ![](backups-handy.png) | ![](backups-computer.png) |

## Offene Fragen zum Entscheid

1. Passt der Aufbau so für alle sechs Fenster?
2. Welche Filter sollen es je Liste sein (Spalte "Filter" oben)?
3. Empfängergruppen am Handy: die Zahl der Handys statt der Pillen (die Pillen stehen am Computer weiter da)?
