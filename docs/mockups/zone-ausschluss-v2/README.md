# Ausgeschlossene Sensoren direkt wieder aufnehmen (v2)

Entscheid des Nutzers zu `zone-ausschluss-v1` (2026-12-08): Variante A ("Ausschluss merken"), "aber bei den ausgeschlossenen könnte man doch direkt
hinzufügen anbieten auf der Liste darunter? Mach nochmals Mockup". Dazu: ein ausgeschlossener Sensor, den man selbst in die Zone zieht, **bleibt
draussen**; zurück geht es nur über das Aufnehmen.

Gezeigt wird nur die Seitenleiste der gewählten Zone (Plan-Editor, Reiter "Bereiche & Zonen"). Beispiel im Nachbau: Zone "Wohnzimmer", "Fenster
Wohnzimmer" und "Terrassentür" liegen in der Zone und sind ausgeschlossen; auf dem Plan tragen sie einen gestrichelten Ring, solange die Zone gewählt
ist. Das Fenster der Zone bleibt wie in v1 A (Marke "Ausgeschlossen" an der Zeile, Ankreuzen nimmt auf). Gezeichnet im echten Panel des Nachbaus
(dunkles Theme, grüne Akzentfarbe, erfundene Daten). Quelle: `src/shots.mjs` (Aufruf in `tests/panel`:
`node ../../docs/mockups/zone-ausschluss-v2/src/shots.mjs`), die Übersicht mit `python3 src/overview.py` im Ordner des Mockups.

Übersicht am Handy, beschriftet:

![](uebersicht.png)

| Variante | Computer | Handy |
| --- | --- | --- |
| A1: Zeile je ausgeschlossenem Sensor mit rundem Plus-Knopf "Wieder aufnehmen" | ![](a1-computer.png) | ![](a1-handy.png) |
| A2: Zeile mit eckigem Knopf "Aufnehmen" (Plus in der Kachel) | ![](a2-computer.png) | ![](a2-handy.png) |
| A3: die ganze Liste der Zone zum Ankreuzen, ausgeschlossene mit Marke | ![](a3-computer.png) | ![](a3-handy.png) |
| A1 nach dem Tipp auf + bei "Terrassentür" | ![](a1-nachher-computer.png) | ![](a1-nachher-handy.png) |

## Die Varianten

- **A1: runder Plus-Knopf.** Unter den Pillen der Sensoren der Zone der Abschnitt "Ausgeschlossen" mit Zahl; je Sensor eine Zeile wie in der
  Sensorliste (Symbol, Name, "Bereich · liegt in der Zone") und rechts der runde Knopf (44 px wie alle runden Knöpfe, Tooltip "Wieder aufnehmen").
  Ein Tipp nimmt den Sensor auf: er wandert zu den Pillen oben, der Ring auf dem Plan verschwindet, eine kurze Meldung bestätigt es; Rückgängig wie
  bei jeder Änderung im Editor.
- **A2: eckiger Knopf "Aufnehmen".** Wie A1, der Knopf trägt Text. Deutlicher, aber am Handy kürzt er Namen und Bereich ("Fenster Wohn…").
- **A3: Ankreuzen.** "Sensoren in der Zone" wird eine Liste zum Ankreuzen wie im Fenster der Zone: dazugehörende angekreuzt, ausgeschlossene nicht und
  mit Marke "Ausgeschlossen"; der Zähler sagt "1 von 3". Damit lässt sich in beide Richtungen arbeiten (auch ausschliessen, ohne das Fenster zu
  öffnen). Die Liste nennt aber nur Sensoren, die dazugehören oder ausgeschlossen sind, nicht alle, die man hinzufügen könnte; dafür bleibt das Fenster.

## Einschätzung

- **A1** ist kurz, lässt die Pillen oben unverändert und benutzt den runden Knopf, den jede Liste im Panel hat. Am Handy passen Name und Bereich.
- **A2** sagt am deutlichsten, was passiert, kostet am Handy aber den Platz für die Namen.
- **A3** ist am mächtigsten, ändert aber die Seitenleiste am meisten und doppelt das Fenster der Zone.

Empfehlung: **A1**.

**Entscheid des Nutzers (2026-12-08):** "oke mach A": gebaut ist A1 in 1.174.0 (der runde Knopf ist im Plan-Editor 40 px wie die übrigen runden Knöpfe dort).
Für die offene Frage unten gilt der Vorschlag: ein ausgeschlossener Sensor, der nicht mehr in der Form liegt, fällt aus der Liste.

## Was zu A gehört (gilt für alle drei)

- Ausgeschlossen wird ein Sensor, wenn man ihn im Fenster der Zone abwählt und er in der Form liegt (sonst gibt es nichts zu merken).
- Verschieben, Vergrössern, Ziehen einer Ecke und "Neu zeichnen" nehmen ausgeschlossene Sensoren nicht auf; ebenso nicht, wenn man den Sensor selbst
  in die Zone zieht (Entscheid des Nutzers).
- Wieder aufgenommen wird nur von Hand: mit dem Knopf in der Seitenleiste oder durch Ankreuzen im Fenster der Zone.
- Gespeichert je Form im Plan (Server prüft die Liste, im Backup, in der Wiedergabe alter Alarme ohne Wirkung). Ein Sensor, der vom Plan entfernt
  wird oder nicht mehr zur Anlage gehört, fällt aus der Liste.
- **Offene Frage:** Was gilt für einen ausgeschlossenen Sensor, der nicht mehr in der Form liegt (Form verkleinert, Sensor verschoben)? Vorschlag:
  er fällt aus der Liste, sobald er ausserhalb liegt. Kommt er später wieder in die Form, nimmt die Zone ihn wieder auf. Die Alternative ist, ihn
  dauerhaft zu merken; dann stünde er unter "Ausgeschlossen", obwohl er gar nicht mehr in der Zone liegt.
