# Übersicht der überwachten Gruppen im Selbsttest (v1)

Wunsch des Nutzers (2026-12-06): "Bitte auch in der Vorschau eine kleine Übersicht zeigen mit den überwachten Gruppen. Vor der Gruppe jeweils ein
Ampel-Symbol, eventuell noch den Zeitstempel des letzten Signals. Es soll clean sein."

Gezeichnet im echten Panel des Nachbaus (dunkles Theme, grüne Akzentfarbe, erfundene Gruppen "Familie", "Eltern", "Ferienhaus", "Nachbarn").
"Was prüft der Selbsttest?" steht in allen Bildern schon zuoberst (Wunsch desselben Tages, bereits umgesetzt).
Quelle: `src/shots.mjs` (Aufruf in `tests/panel`: `node ../../docs/mockups/empfang-uebersicht-v1/src/shots.mjs`).

Für alle Varianten gleich:

- Die Übersicht steht in der Kachel "Empfangsprüfung" unter ihrem Titel; Titel, Zahlen und der runde Pfeil zu den Empfängergruppen bleiben.
- Gezeigt werden nur Gruppen mit eingeschalteter Empfangsprüfung, in der Reihenfolge der Liste der Gruppen.
- Ampel: grün = alle Handys haben bestätigt, rot = mindestens ein Handy ohne Bestätigung bis zur Frist, orange = Prüfung läuft,
  grau = kein Handy der Gruppe ist prüfbar.
- Zeit = letztes Signal der Gruppe (die jüngste Bestätigung eines ihrer Handys); heute nur die Uhrzeit, sonst "gestern" oder das Datum.
  Während einer Prüfung "läuft seit".
- "2/2" = Handys mit Bestätigung / prüfbare Handys.
- Alle Angaben liegen im Panel schon vor (`delivery.members[*].last_ok` und `state` je Gruppe); der Server ändert sich nicht.

| Variante | Beschreibung | Handy (alles in Ordnung) | Handy (gemischt) | Computer (gemischt) |
| --- | --- | --- | --- | --- |
| Heute | Nur Titel und Zahlen | ![](heute-handy.png) | | ![](heute-computer.png) |
| A · Liste mit Punkt (Empfehlung) | Eine Zeile je Gruppe: Ampelpunkt unter dem Symbol der Kachel, Name, Handys und Zeit rechtsbündig | ![](a-ok-handy.png) | ![](a-mixed-handy.png) | ![](a-mixed-computer.png) |
| B · Kleine Ampel | Ein Ampel-Symbol mit drei Lampen, darunter "Letztes Signal … · 2/2 Handys" | ![](b-ok-handy.png) | ![](b-mixed-handy.png) | ![](b-mixed-computer.png) |
| C · Kacheln | Je Gruppe eine kleine, leicht eingefärbte Kachel mit Punkt, Name und Zeit | ![](c-ok-handy.png) | ![](c-mixed-handy.png) | ![](c-mixed-computer.png) |

Empfehlung A: am ruhigsten, eine Zeile je Gruppe, die Punkte stehen in einer Flucht mit dem Symbol der Kachel und die Namen mit dem Titel;
die Farbe sagt alles, ohne Text. B zeigt die Ampel wörtlich, braucht aber zwei Zeilen je Gruppe und kleine Lampen, die am Handy schwer zu
unterscheiden sind. C ist am farbigsten und wirkt bei vielen Gruppen unruhig.

Offen: Soll ein Tipp auf eine Zeile direkt den Verlauf dieser Gruppe öffnen (heute führt nur der runde Pfeil zur Liste der Gruppen)?
