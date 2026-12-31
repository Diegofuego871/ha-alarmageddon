# Alarmansicht v1 (2026-12-31)

Wunsch des Nutzers: In der Alarmansicht (Protokoll › Alarme) steht immer der Name der Phase, und die ganze Ansicht wird überarbeitet. Anlass: ein
Voralarm in der Eingangsverzögerung stand im Protokoll als "Alarmton" und sah aus wie die Sirene.

`index.html` ist beweglich (im Browser öffnen), mit erfundenen Daten: oben "rechtzeitig deaktiviert", unten ein echter Alarm.

## In allen Varianten

- Der Kopf sagt, was war: "Alarm" (rot) oder "Kein Alarm, rechtzeitig deaktiviert" (orange).
- Die Phasen stehen mit Name und Dauer als farbiges Band über der Grafik.
- Töne mit Art und Klang, etwa "Voralarm (Warnung)" oder "Alarmton (Sirene)".
- Ansprechen und Ruhe eines Sensors sind ein Eintrag mit Dauer.

## Varianten

- **A Spalten:** Grafik in voller Breite, darunter eine Spalte je Phase.
- **B Geteilt (Empfehlung):** links die Grafik, dazu Zeilen für Meldungen und Aktionen; sie bleibt beim Scrollen stehen. Rechts der Ablauf in Kapiteln je Phase.
- **C Grafik:** alles in der Grafik, der Ablauf ist eine zugeklappte Liste mit der Phase als Schild an jedem Eintrag.

Am Handy steht in jeder Variante alles untereinander. Alle Angaben werden heute schon aufgezeichnet, frühere Alarme erscheinen also auch so.

Quelle: `src/template.html`, bauen und rendern mit `node docs/mockups/alarm-ansicht-v1/src/build.mjs`.

**Entscheid des Nutzers (2026-12-31): Variante A**, umgesetzt in 2.46.0.
