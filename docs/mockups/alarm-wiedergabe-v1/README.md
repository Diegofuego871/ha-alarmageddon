# Alarm auf dem Plan abspielen (v1)

Wunsch des Nutzers vom 2026-12-03: ein aufgezeichneter Alarm soll sich auf dem Plan der Übersicht mit einer Zeitleiste durchspielen lassen, auch über mehrere
Stockwerke. Erfundene Daten.

| Variante | Bild | Idee |
|---|---|---|
| A | `a-protokoll.png` | Plan und Zeitleiste direkt in der aufgeklappten Karte des Alarms im Protokoll |
| B (Empfehlung) | `b-fenster.png`, `b-handy.png` | Knopf "Auf dem Plan abspielen" am Alarm, eigenes grosses Fenster (auf dem Handy Vollbild) |

Gemeinsam: Zeitleiste mit Marken je Ereignis, Abspielen/Pause, Schritt zum vorigen und nächsten Ereignis, Tempo; Stockwerke mit Marke, wo etwas geschah;
"gerade aktiv" kräftig, "vorher aktiv" schwach, Auslöser rot, Reihenfolge als Zahlen und gepunktete Linie; der Ablauf rechts hebt das laufende Ereignis hervor.

Technik (Vorschlag): kein Video. Die Aufzeichnung enthält schon jeden Wechsel jedes Sensors der Anlage mit Zeit; neu käme je Alarm ein Abbild des Plans von
damals dazu (Formen, Lage und Namen der Sensoren, Kennung der Planbilder). Die Wiedergabe zeichnet daraus.

Quelle: `src/mockup.html` (`#a`, `#b`, `#m`), Bilder mit `node src/shot.cjs`.
