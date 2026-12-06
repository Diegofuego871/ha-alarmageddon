# Fenster mit Listen am Handy (v2)

Rückmeldung des Nutzers zu v1 (2026-12-06): "Ich möchte zum Beispiel direkt in das Protokoll kommen bei HealthCheck", und es soll klarer
sein, wie man bearbeitet und wo die Optionen sind. In Variante C (v1) lag alles hinter dem Pfeil. Hier drei neue Varianten für alle sechs
Listen: Routinen, eigene Töne, Codes pro Person, HealthCheck-Dienste, Empfängergruppen, Backups.

Alle Bilder stammen aus dem Nachbau des Panels (echte Stile, Symbole, Kopf und Fusszeile der Fenster), dunkles Theme, erfundene Daten.
Quelle: `src/shots.mjs`. Am Computer bleiben alle Fenster wie heute.

Je Liste gibt es eine **Hauptaktion**, die immer mit einem Tipp erreichbar ist:

| Liste | Hauptaktion | Bearbeiten | Weitere Optionen |
| --- | --- | --- | --- |
| Routinen | Vorschau | Bearbeiten | Duplizieren, Löschen |
| Eigene Töne | Anhören | Umbenennen | Löschen |
| Codes pro Person | – | Bearbeiten | Löschen |
| HealthCheck-Dienste | Protokoll | Bearbeiten | Fehler senden, Lebenszeichen senden, Löschen |
| Empfängergruppen | Verlauf der Empfangsprüfung | Bearbeiten | Empfang prüfen, Löschen |
| Backups | Wiederherstellen | – | Herunterladen, Löschen |

Der Schalter einer Routine bleibt in jeder Variante in der Zeile (Symbol, Schalter, Text). Bei den HealthCheck-Diensten zeigt die Kachel
den Zustand (rot gescheitert, grün in Ordnung, grau noch nichts gesendet).

## Variante D (Empfehlung): beschriftete Knöpfe unter dem Text

Unter dem Text eine Leiste mit Knöpfen **mit Wort**: links die Hauptaktion (blau), dann "Bearbeiten", rechts "Mehr" für die übrigen
Optionen. Bleibt nur "Löschen" übrig, steht der Papierkorb direkt da (Töne, Codes). Alles ist mit einem Tipp erreichbar und sagt, was es
tut. Eine Zeile ist rund 110 bis 130 px hoch (heute bis 190 px).

![D, alle Listen](d-uebersicht-handy.png)

"Mehr" öffnet ein kleines Menü direkt am Knopf, mit Wort und Symbol je Eintrag, "Löschen" rot:

![D, Menü "Mehr"](d-healthcheck-menue-handy.png)

## Variante E: Hauptaktion rund, die Zeile öffnet "Bearbeiten"

Rechts ein runder Knopf für die Hauptaktion, am Ende ein runder Stift: ein Tipp auf die Zeile öffnet das Formular. Seltenes steht dort,
wo es hingehört: "Löschen" ganz unten im Formular (rot), "Fehler senden" und "Lebenszeichen senden" im Kopf des Protokolls (dort gibt es
sie schon). Kompakteste Variante (64 bis 80 px). Bei den Routinen fehlt die Kachel, sonst bleibt für den Text zu wenig Platz. Backups
haben nichts zu bearbeiten: dort führt der Pfeil zu einem kleinen Fenster mit "Herunterladen" und "Löschen".

![E, alle Listen](e-uebersicht-handy.png)

Formular mit "Löschen" unten (Beispiel HealthCheck-Dienst):

![E, Formular](e-healthcheck-formular-handy.png)

## Variante F: Hauptaktion rund und Knopf "…"

Rechts ein runder Knopf für die Hauptaktion und daneben "…" mit allen übrigen Optionen, "Bearbeiten" zuerst. Gleich kompakt wie E, aber
"Bearbeiten" braucht zwei Tipps und die Texte werden stärker gekürzt.

![F, alle Listen](f-uebersicht-handy.png)

![F, Menü "…"](f-healthcheck-menue-handy.png)

## Vergleich

| | D | E | F |
| --- | --- | --- | --- |
| Hauptaktion (zum Beispiel Protokoll) | 1 Tipp, mit Wort | 1 Tipp, Symbol | 1 Tipp, Symbol |
| Bearbeiten | 1 Tipp, mit Wort | 1 Tipp (Zeile oder Stift) | 2 Tipps (…, Bearbeiten) |
| Löschen | Mehr › Löschen (Töne, Codes direkt) | im Formular unten | … › Löschen |
| Klarheit | am klarsten: jeder Knopf sagt, was er tut | Symbole ohne Wort | Optionen gesammelt, Symbole ohne Wort |
| Höhe einer Zeile | 110 bis 130 px | 64 bis 80 px | 64 bis 80 px |
| Texte | ganz lesbar | leicht gekürzt | stärker gekürzt |

## Offene Fragen zum Entscheid

1. Welche Variante (D, E oder F), für alle sechs Listen gleich?
2. Stimmt die Hauptaktion je Liste (Tabelle oben)?
