# Empfangsprüfung: Reihenfolge der Stufen darstellen (Mockup v1)

Anlass (Meldung des Nutzers, 2026-11-30): Die Pfeile zwischen den drei Stufen sehen aus wie Knöpfe zum Aufklappen
(runder Rahmen mit Winkel). Gewünscht: etwas, das nur zeigt, dass es von oben nach unten abläuft, und nicht anklickbar aussieht.
Alle Daten sind erfunden. Quelle: `src/stufen.html` (Parameter `?v=a|b|c`), Bilder mit `src/render.mjs`.

| Variante | Bilder | Idee |
|---|---|---|
| **A** Linie mit Pfeilspitze | `a-desktop.png`, `a-handy.png` | Eine dünne Linie mit Pfeilspitze verbindet die Kacheln, daneben der Text "Keine Antwort? Dann weiter mit:". Dieselbe Sprache wie die Zeitleiste "So läuft es ab". |
| **B** Langer Pfeil rechts | `b-desktop.png`, `b-handy.png` | Ein durchgehender Pfeil läuft rechts neben allen drei Stufen nach unten, mit senkrechter Beschriftung "nacheinander, bis das Handy antwortet". |
| **C** Nummerierte Kacheln | `c-desktop.png`, `c-handy.png` | Die Kachel trägt die Zahl 1, 2, 3, eine Linie verbindet sie; das Symbol der Stufe steht rechts. |

## Empfehlung: A

- Nichts erinnert an einen Aufklapp-Knopf: keine Kreise, keine Winkel, kein Rahmen.
- Der Text sagt, warum die nächste Stufe kommt ("Keine Antwort?"), das tut ein reiner Pfeil nicht.
- Kein Platzverlust in der Breite: Auf dem Handy bleibt der ganze Text der Stufen lesbar.
- B nimmt rechts rund 48 px weg, der Text "Leise Meldung, sofort wieder entfernt" bricht dann früher um; die senkrechte Schrift ist schwer lesbar.
- C ist am ruhigsten, sagt aber nichts über das Verhalten bei fehlender Antwort, und das Symbol der Stufe wandert nach rechts (gegen die Regel "Symbol links vor dem Schalter").
