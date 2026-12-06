# Wischen zwischen Stockwerken (v1)

Wunsch des Nutzers (2026-12-06) zu 1.161.0: "Der Effekt zum Rübersliden gefällt mir nicht wirklich. An einem gewissen Punkt sollte sich der Plan
bereits zu bewegen beginnen, nicht sofort, aber heute ist es mehr ein plötzlicher Wechsel. Es soll dynamischer werden. Die Empfindlichkeit gefällt
mir grundsätzlich gut."

Bewegliches Mockup zum Ausprobieren, am besten am Handy: `src/index.html` (dunkles Theme, grüne Akzentfarbe, erfundene Stockwerke und Sensoren).
Am Computer geht es zum Testen auch mit der Maus; im Panel nur mit dem Finger.

Für alle drei Varianten gleich:

- Empfindlichkeit wie in 1.161.0: gewechselt wird erst ab 30 % der Breite (mindestens 90 px), fast waagrecht (senkrecht höchstens die Hälfte);
  geht der Finger zuerst nach oben oder unten, scrollt die Seite.
- Neu: nach einer toten Zone von 18 px geht der Plan weich anlaufend mit dem Finger mit; beim Loslassen federt er (mit der Geschwindigkeit des
  Fingers) ganz hinüber oder zurück. Die Kapsel der Leiste wandert mit, das Ziel wird grün, sobald die Schwelle erreicht ist.
- Am ersten und letzten Stockwerk gibt der Plan nur wenig nach (Gummiband) und federt zurück.
- Ein Tipp auf einen Sensor öffnet weiter sein Mini-Fenster; bei offenem Schloss wechselt Wischen nie.
- Feineinstellungen zum Ausprobieren: "Werte anzeigen" (Weg und Schwelle), "Zeitlimit 0,8 s" (wie heute; mit Mitziehen eher unnötig),
  "Schwung zählt" (schnelles, kürzeres Wischen ab 18 %; macht es empfindlicher).

| Variante | Beschreibung | Handy | Computer |
| --- | --- | --- | --- |
| A · Mitziehen (Empfehlung) | Wie Seiten in einem Buch: der Plan geht mit, das nächste Stockwerk schiebt sich von der Seite herein. | ![](a-handy.png) | ![](a-computer.png) |
| B · Stapel | Der Plan hebt sich wie eine Karte ab, dreht leicht und gibt das nächste Stockwerk darunter frei. | ![](b-handy.png) | ![](b-computer.png) |
| C · Ring | Der Plan folgt gebremst, vom Rand kommt ein runder Knopf mit dem Ziel, sein Ring füllt sich bis zur Schwelle. | ![](c-handy.png) | ![](c-computer.png) |

Die Bilder zeigen den Moment mitten in der Geste (36 % der Breite nach links, vom EG zum UG).

## Offene Fragen zum Entscheid

1. Welche Variante (A, B oder C)?
2. Soll das Zeitlimit von 0,8 s bleiben (heute an) oder mit dem Mitziehen wegfallen?
3. Soll "Schwung" zählen (schnelles, kürzeres Wischen)?
