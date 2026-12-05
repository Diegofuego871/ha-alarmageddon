# Grafik der Vorfall-Karte (v1)

Wunsch des Nutzers (2026-12-05) zur Karte eines Vorfalls unter Protokoll › Überwachung: die Zeitachse ist nicht klar, die
Grenze schlecht zu sehen. Die Grafik soll beides deutlich zeigen und einen Zeitraum zum Umschalten bekommen (1 Stunde,
3 Stunden, 24 Stunden, 7 Tage), damit man den Vorfall mit dem üblichen Verlauf vergleichen kann. Die Umsetzung kommt in einem
eigenen Release nach 1.145.0, erst nach dem Entscheid.

Alle Bilder stammen aus dem Nachbau des Panels (echte Stile), mit erfundenen Daten. Quelle: `src/shots.mjs`.

## Heute

| Handy | Computer |
| --- | --- |
| ![Heute, Handy](0-heute-handy.png) | ![Heute, Computer](0-heute-computer.png) |

## Was beide Varianten neu zeigen

- **Zeitachse:** beschriftet an runden Zeiten (alle 10 Minuten, alle 6 Stunden, je Tag), auf dem Handy weniger Marken.
- **Werteachse:** links, mit Hilfslinien.
- **Grenze:** gestrichelte Linie mit dem Schild "Grenze: über 8 °C", ihr Wert steht auch an der Werteachse; der Bereich
  jenseits der Grenze ist leicht getönt.
- **Linie:** grau, solange der Wert in Ordnung ist, orange, sobald er die Grenze überschreitet.
- **Vorfall:** als oranges Band mit Marke "Vorfall seit 08:27"; frühere Vorfälle im gewählten Zeitraum ebenfalls als Band.
- **Legende** unter der Grafik.

## Variante A: eine Grafik, Zeitraum als Reiterleiste (Empfehlung)

Reiter "Vorfall", "1 Std.", "3 Std.", "24 Std.", "7 Tage" (Reiterleiste mit Kapsel wie in der Sensoransicht). "Vorfall" ist
die Voreinstellung und zeigt den Vorfall mit etwas Vorlauf; die anderen zeigen den Verlauf des Sensors bis jetzt (bei einem
beendeten Vorfall bis zu seinem Ende).

| Vorfall | 24 Std. | 7 Tage |
| --- | --- | --- |
| ![A, Vorfall, Handy](a-vorfall-handy.png) | ![A, 24 Std., Handy](a-24-std-handy.png) | ![A, 7 Tage, Handy](a-7-tage-handy.png) |

| Vorfall, Computer | 24 Std., Computer |
| --- | --- |
| ![A, Vorfall, Computer](a-vorfall-computer.png) | ![A, 24 Std., Computer](a-24-std-computer.png) |

## Variante B: zwei Grafiken (Vorfall und Vergleich)

Oben immer der Vorfall, darunter "Zum Vergleich" mit den Reitern 1 Std. bis 7 Tage.

| Handy | Computer |
| --- | --- |
| ![B, Handy](b-zwei-grafiken-handy.png) | ![B, Computer](b-zwei-grafiken-computer.png) |

## Vergleich und Empfehlung

| | Variante A | Variante B |
| --- | --- | --- |
| Höhe der Karte | wie heute plus Reiterleiste | fast doppelt so hoch |
| Vergleich | durch Umschalten | beides gleichzeitig zu sehen |
| Handy | passt gut | viel Rollen |

**Empfehlung: Variante A.** Sie bleibt kompakt, und das Band des Vorfalls macht den Vergleich in jedem Zeitraum sichtbar.

## Woher die Werte kommen (Vorschlag)

- "Vorfall": die Werte, die der Vorfall selbst festgehalten hat (wie heute), dazu einige Minuten Vorlauf aus dem Verlauf des
  Sensors, wo es ihn noch gibt.
- "1 Std." bis "7 Tage": der Verlauf des Sensors aus Home Assistant, auf Abruf geladen wie in der Sensoransicht (Reiter
  wechselt sofort, die Grafik lädt nach). Reicht der Verlauf von Home Assistant nicht mehr so weit zurück (alter Vorfall),
  sagt das ein Hinweis, und es bleibt bei den Werten des Vorfalls.
- Nur bei Messwerten. Ein Vorfall eines Ja/Nein-Sensors hat wie heute keine Grafik.

## Offene Fragen

1. Variante A oder B?
2. Die Grenze ist rot gezeichnet, damit sie sich von der orangen Linie abhebt. Rot steht sonst für Alarm und Störung; soll
   die Grenze lieber weiss gestrichelt sein?
3. Zeiträume "1 Std., 3 Std., 24 Std., 7 Tage" so, oder zusätzlich "12 Std."?

## Entscheid des Nutzers (2026-12-05) und Umsetzung in 1.146.0

- **Variante A**: eine Grafik mit den Reitern "Vorfall", "1 Std.", "3 Std.", "24 Std.", "7 Tage"; die Grenze rot gestrichelt mit
  Beschriftung wie im Mockup.
- Abweichung vom Mockup: der Reiter "Vorfall" zeigt nur die Werte, die der Vorfall festgehalten hat, ohne Vorlauf vor seinem Beginn
  (der Vorlauf steht in den Reitern mit Zeitraum, die den Verlauf aus Home Assistant holen).
