# Liste der Backups am Handy (v1)

Wunsch des Nutzers (2026-12-06): Die Fenster mit Listen bestehen am Handy aus sehr hohen Zeilen. Angefangen mit den Backups:
heute trägt jede Zeile Name, Anlage, Datum und Grösse und darunter eine eigene Zeile mit drei runden Knöpfen (Herunterladen,
Wiederherstellen, Löschen). Eine Zeile ist so rund 112 px hoch, im Fenster stehen etwa vier Backups.

Alle Bilder stammen aus dem Nachbau des Panels (echte Stile und Symbole), dunkles Theme, erfundene Daten (6 eigene, 15
automatische Backups). Quelle: `src/shots.mjs`.

Für alle Varianten gleich:

- Am Computer bleibt die Tabelle wie heute (`heute-computer.png`); sie ist dort schon kompakt.
- Statt der Spaltenköpfe "Backup | Datum" steht am Handy eine klebende Zeile "Sortieren nach" mit Auswahl und Richtung, wie bei
  den HealthCheck-Diensten (seit 1.74.7).
- Eine Zeile beginnt mit einer Symbolkachel: eigenes Backup Archiv in der Farbe der Backups, automatisches Backup Uhr in Grau.
  Die Marke "Automatisch" fällt weg. Ein eigenes Backup ohne Namen heisst "Ohne Namen" (grau) statt "–".
- Datum, Grösse und Anlagen stehen in einer kleinen zweiten Zeile.
- Löschen fragt wie überall mit dem kleinen Fenster in der Mitte (1.157.0).

## Heute

| Handy | Computer |
| --- | --- |
| ![Heute, Handy](heute-handy.png) | ![Heute, Computer](heute-computer.png) |

## Variante A: Knopf "…" mit Menü

Rechts ein runder Knopf (44 px), der ein kleines Menü direkt am Knopf öffnet. Zeile rund 64 px, etwa sieben Backups im Fenster.
Nachteil: ein Tipp mehr je Aktion, und ein Menü am Knopf gibt es im Panel bisher nirgends (neues Muster).

| Liste | Menü offen |
| --- | --- |
| ![A, Liste](a-liste-handy.png) | ![A, Menü](a-menue-handy.png) |

## Variante B: Knöpfe in derselben Zeile

Die drei runden Knöpfe (44 px) rücken neben den Text. Kein zusätzlicher Tipp. Zeile rund 77 px, etwa sechs Backups im Fenster.
Nachteile: über 60 runde Knöpfe in der Liste, wirkt unruhig; für den Text bleiben nur rund 150 px, lange Namen brechen um; mit vier
Knöpfen (HealthCheck-Dienste, Empfängergruppen) passt es nicht mehr.

![B, Liste](b-liste-handy.png)

## Variante C (Empfehlung): Zeile öffnet ein Blatt von unten

Die ganze Zeile ist die Trefferfläche, rechts der runde Pfeil wie überall. Ein Tipp öffnet ein Blatt von unten mit den Angaben
(Erstellt, Grösse, Alarmanlagen) und drei grossen Knöpfen über die ganze Breite; "Löschen" rot. Zeile rund 64 px, etwa sieben
Backups im Fenster.

| Liste | Blatt offen |
| --- | --- |
| ![C, Liste](c-liste-handy.png) | ![C, Blatt](c-blatt-handy.png) |

Warum C:

- kürzeste Zeilen und ruhigste Liste, grösste Trefferflächen (ganze Zeile, Knöpfe 48 px über die ganze Breite);
- beim Rollen trifft man nie aus Versehen "Wiederherstellen" oder "Löschen";
- das Blatt hat Platz für Angaben, die in der Zeile keinen Platz haben;
- lässt sich auf alle Fenster mit Listen übertragen (Codes, eigene Töne, Routinen, HealthCheck-Dienste, Empfängergruppen):
  eine kompakte Zeile, die Aktionen im Blatt; ein Play-Knopf (Töne, Test) kann in der Zeile bleiben.

Nachteil: ein Tipp mehr je Aktion.

### Zusatz zu C (freiwillig): eigene und automatische Backups getrennt

Zwei Abschnitte "Eigene Backups 6 von 10" und "Automatische Backups 15 von 15 · wöchentlich", je neueste zuerst. Die Zählzeile
und die Marke fallen weg; die eigenen Backups stehen immer oben und gehen zwischen den automatischen nicht unter.

![C mit Abschnitten](c-gruppen-handy.png)

## Offene Fragen zum Entscheid

1. Welche Variante (A, B oder C)?
2. Mit oder ohne die Abschnitte "Eigene" und "Automatische"? Mit Abschnitten entfiele am Handy das Sortieren (immer neueste
   zuerst je Abschnitt); "Nur automatische" bliebe.
3. Danach dasselbe Muster für die übrigen Fenster mit Listen (Codes, Töne, Routinen, HealthCheck-Dienste, Empfängergruppen)?
   Dafür kommen je eigene Mockups.
