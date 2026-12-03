# Sensoransicht: Kopf mit Anzeigename (v1)

Meldung des Nutzers vom 2026-12-03: der Kopf der Sensoransicht wirkt am Handy unordentlich (langer Name des Sensors, Anzeigename in "", Angaben in einer Zeile). Wunsch: Anzeigename fett, die übrigen Angaben besser gegliedert, "clean".

Drei Varianten (`kopf-varianten.png`, Quelle `src/kopf.html`, erfundene Daten):

- **A (Empfehlung):** Anzeigename als Titel, Name des Sensors klein darunter (eine Zeile), Art, Bereich und Integration als Marken.
- **B:** Anzeigename als Titel, Angaben als beschriftete Zeilen (Sensor, Art, Bereich).
- **C:** Anzeigename als Titel, eine graue Zeile; der Name des Sensors nur im Reiter "Gerät".

**Entscheid des Nutzers (2026-12-03): A**, gebaut in 1.128.0 (Sensoransicht und Sensor-Blatt).

Ohne Anzeigenamen bleibt der Name des Sensors der Titel.
