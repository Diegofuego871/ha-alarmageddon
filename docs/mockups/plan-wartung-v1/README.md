# Plan: Wartung auf einen Blick (v1)

Frage des Nutzers vom 2026-12-04: zeigt der Plan eine schwache Batterie (Grenze der Wartungsmeldung) oder "nicht erreichbar"? Am liebsten zweistufig und in einer anderen Farbe als Bewegung.

**Heute:** Batterie schwach ist ein kleiner oranger Punkt am Sensor (gleiche Farbe wie Bewegung und offen), nicht erreichbar ist grau gestrichelt.

**Vorschlag:** eine eigene Farbe für Wartung (Violett), zwei Stufen.

- Stufe 1 "Hinweis": Batterie unter der Grenze der Wartungsmeldung. Der Sensor bleibt, wie er ist, mit violettem Rand und violettem Batterie-Punkt.
- Stufe 2 "Störung": nicht erreichbar. Violett gestrichelt und gefüllt, mit "!".
- Der Zähler am Stockwerk bekommt neben dem orangen einen violetten, rechts steht eine Karte "Wartung" mit den betroffenen Sensoren.

Orange bleibt Bewegung und offen, Rot bleibt Alarm. Bereiche und Zonen werden für Wartung nicht eingefärbt.

- `vorschlag.png`: heute und Vorschlag nebeneinander
- `src/index.html`: Quelle
