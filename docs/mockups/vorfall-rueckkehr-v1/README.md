# Grafik eines Vorfalls: "Wieder in Ordnung" und Uhrzeiten auf der Zeitachse (v1)

Wunsch des Nutzers (2026-12-05): die Grafik eines Vorfalls zeigt nur die Grenze. Unklar bleibt, ab wann der Vorfall endet (Rückkehr-Spanne
der Regel) und wann genau er ausgelöst wurde. Drei Vorschläge, je für einen laufenden und einen beendeten Vorfall. Beispiel: Regel "über
14 °C", Rückkehr-Spanne 1 °C (in Ordnung bei 13 °C oder tiefer), "Muss gelten seit" 30 Minuten.

Eigenständige Seite mit erfundenen Daten, Quelle `src/mock.html`, Bilder mit `src/shots.mjs`.

## Variante A: zwei Linien (Empfehlung)

Rote Grenze und grüne Linie "In Ordnung", dazwischen die Pufferzone. Senkrechte Linien mit Uhrzeit auf der Zeitachse: Auslösen (orange)
und Ende (grün). Kleinste Änderung zur heutigen Grafik.

| Laufend, Handy | Beendet, Handy |
| --- | --- |
| ![A laufend](a-handy.png) | ![A beendet](a-handy-beendet.png) |

![A Computer](a-computer.png)

## Variante B: drei Zonen

Der Hintergrund zeigt wie im Editor der Regel die drei Bereiche: ausserhalb (rot), Pufferzone (orange), in Ordnung (grün).

| Laufend, Handy | Beendet, Handy |
| --- | --- |
| ![B laufend](b-handy.png) | ![B beendet](b-handy-beendet.png) |

![B Computer](b-computer.png)

## Variante C: Ablauf mit Ereignissen

Punkte auf der Kurve, ein Balken und eine Liste zeigen den Ablauf: Grenze überschritten, nach der Wartezeit ausgelöst, zurück in der
Pufferzone, wieder in Ordnung.

| Laufend, Handy | Beendet, Handy |
| --- | --- |
| ![C laufend](c-handy.png) | ![C beendet](c-handy-beendet.png) |

![C Computer](c-computer.png)

## Für die Umsetzung

- Ein Vorfall speichert heute nur die Grenze als Text, nicht die Rückkehr-Spanne und nicht "Muss gelten seit". Beides müsste beim
  Auslösen mit in den Vorfall (neue Felder, geprüft, im Backup). Für ältere Vorfälle fehlt die grüne Linie dann.
- Variante C braucht zusätzlich den Zeitpunkt, an dem die Grenze überschritten wurde (vor der Wartezeit), und die Werte davor.
- Offene Fragen: bei "ausserhalb von … bis …" gibt es zwei Grenzen und zwei Rückkehr-Linien; Ja/Nein-Sensoren haben keine Grafik.

## Entscheid des Nutzers (2026-12-05)

Variante A, umgesetzt in 1.148.0.
