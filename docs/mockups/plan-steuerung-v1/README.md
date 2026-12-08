# Steuerung des Plans: überall gleich (v1)

Wunsch des Nutzers (2026-12-08, Bildschirmfoto des Plan-Editors am Handy): "Heute gibt es 3 Zustände ... einmal die Zoom-Einstellung überlappend zum
Plan und einmal unter dem Plan ... Unten rechts vom Plan ist ... immer die Zoom-Leiste links ... Rechts ist der Platz für den Button. Entweder ist dort
der Button zum Bearbeiten des Plans oder wenn man im Bearbeitungsmodus bereits drin ist ... als Standardansicht speichern ... sobald man das Schloss
öffnet, wird der Button, der früher oben links das Auge war, wandert an die Stelle ... Ansicht auf diesem Gerät speichern ... Die Knöpfe am gleichen Ort,
einfach mit leicht veränderten Funktionen ... Das Schloss soll nach wie vor nicht vorhanden sein in der Editoransicht."

Gezeichnet im echten Panel des Nachbaus (dunkles Theme, erfundener Plan); die Teile sind nur umgestellt. Quelle: `src/shots.mjs` (Aufruf in
`tests/panel`: `node ../../docs/mockups/plan-steuerung-v1/src/shots.mjs`).

**Gemeinsam in A und B:** direkt unter dem Plan eine Zeile, links die Zoom-Leiste (Minus, Zahl, Plus, Einpassen), rechts genau ein eckiger Knopf
(`.ag-toolbtn`, Symbol in der Kachel, 44 px hoch). Der Knopf wechselt nur Text und Symbol:

| Zustand | Knopf rechts (Computer) | Handy (kurz, der lange Text als Tooltip) |
| --- | --- | --- |
| Ansicht, Schloss zu | Stift, "Plan bearbeiten" | "Bearbeiten" |
| Ansicht, Schloss offen | zwei Knöpfe: "Ansicht auf diesem Gerät speichern" (Auge mit Diskette, gesperrt, solange nichts verschoben ist) und "Plan bearbeiten" | nur "Hier speichern" (A, B) oder beide als Symbol (C) |
| Plan bearbeiten (Editor) | Auge mit Diskette, "Ansicht als Standard festlegen" | "Als Standard" |

Oben bleibt rechts das Schloss (nur in der Ansicht, nie im Editor); der Knopf mit dem Auge neben den Stockwerken fällt weg, ebenso die schwebende
Zoom-Leiste im Plan. Die Legende rückt unter die Zeile. Am Handy reichen die langen Texte neben der Zoom-Leiste nicht: darum die kurzen.

- **A: Zoom immer da, mit Schloss gesperrt.** Mit geschlossenem Schloss steht die Zoom-Leiste gedimmt an ihrem Platz; nichts springt, wenn man das
  Schloss öffnet. Man sieht auch, dass es Zoom gibt.
Ergänzung des Nutzers (2026-12-08): am Computer gibt es mit offenem Schloss keine Wahl zwischen "Ansicht speichern" und "Plan bearbeiten", beide Knöpfe
stehen rechts nebeneinander; die Einschränkung gilt nur am Handy, wo der Platz fehlt.

- **B: Zoom nur, wenn er wirkt.** Mit geschlossenem Schloss ist links leer, der Knopf bleibt rechts. Ruhiger, aber die Zeile ändert beim Öffnen des
  Schlosses ihr Bild.

![Übersicht Handy](uebersicht-handy.png)
![Übersicht Computer](uebersicht-computer.png)

- **C (nur Handy): wie A, mit offenem Schloss beide Knöpfe als Symbol** (44 × 44 px, Auge mit Diskette und Stift, der Text als Tooltip und für
  Screenreader). So geht "Plan bearbeiten" auch am Handy mit offenem Schloss nicht verloren, dafür ohne Text.

- **D (nur Handy, nach dem Entscheid "Zoom nur, wenn er wirkt" und einem Bild des Nutzers 2026-12-08):** wie B; mit offenem Schloss nutzt "Speichern"
  (Auge mit Diskette, langer Text als Tooltip) den freien Platz zwischen Zoom-Leiste und Stift, "Plan bearbeiten" ist nur der Stift (44 × 44 px).

Einzelbilder: `heute-*`, `a-*`, `b-*` je `zu`, `offen`, `editor` und `handy`, `computer`.

Empfehlung: **A am Computer, C am Handy** (eine Zeile, die in allen drei Zuständen gleich aussieht; mit offenem Schloss überall beide Wege, am Handy
als Symbole, weil Zoom-Leiste und zwei beschriftete Knöpfe nicht in eine Zeile passen).

Entscheide des Nutzers (2026-12-08): Zoom nur, wenn er wirkt; am Handy D, solange der Text "Speichern" passt, sonst zwei gleich breite Symbole (der Text hat Vorrang); am Computer beide Knöpfe mit Text. Gebaut in 1.185.0.

**Zurückgenommen in 1.185.2** (Meldung des Nutzers: Wischen auf dem iPhone fehlerhaft, "mach bitte alles zurück in dem Bereich"); der Entwurf bleibt für einen späteren Anlauf.
