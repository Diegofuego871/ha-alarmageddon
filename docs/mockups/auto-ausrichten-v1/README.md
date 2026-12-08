# Automatisch ausrichten: Machbarkeit und Ablauf (v1)

Wunsch des Nutzers (2026-12-08, mit Bildschirmfoto seines Plans): "könnte man theoretisch ein Feature einbauen, welches die Linien von Räumen/Zonen
automatisch den naheliegenden Linien auf dem Plan ausrichtet? ... es müsste natürlich so schlau sein, dass es bei einem Gang oder einer Türe keine
grossen Anpassungen macht. Aber eine Wand, die länger parallel mit der Linie verläuft, könnte dann genau ausgerichtet werden." Danach: "Oke setz das
bitte um. Inkl schräger Wände". Gebaut in 1.175.0 (`panel/planalign.js`); ein Mockup vorab gab es nicht, dieser Ordner hält den Machbarkeitstest und
den gebauten Ablauf fest.

## Machbarkeitstest

Nachgebauter Plan (erfunden): dicke graue Wände auf hellem Boden, Türen, eine schräge Wand, ein Möbelstück, etwas Bildrauschen. Fünf ungenau
gezeichnete Formen, links wie gezeichnet, rechts nach "Auto-Ausrichten". Quelle: `src/test.mjs` (ruft den echten Rechenkern auf) und `src/draw.py`.

![](machbarkeit.png)

- Blau und Grün: 5 bis 10 Einheiten daneben bzw. verdreht gezeichnet, danach genau an den Innenseiten der Wände; die Türen stören nicht.
- Rot: die Kante an der schrägen Wand war zu flach gezeichnet und folgt danach der Schrägen.
- Violett: drei von vier Kanten. Die linke Kante bleibt, weil die Tür dort die Hälfte der Kante ausmacht (unter 60 % Linie).
- Grau (Sofa-Ecke): keine Linie des Plans läuft weit genug mit, die Form bleibt, wie sie ist.

## Ablauf im Editor

Der Knopf "Auto-Ausrichten" steht in der Karte der gewählten Form. Das Ergebnis ist ein Vorschlag, gestrichelt auf dem Plan; übernommen wird erst
mit "Übernehmen" (ein Rückgängig-Schritt), "Verwerfen" oder ein Griff auf den Plan lässt ihn fallen. Am Handy stehen die beiden Knöpfe direkt unter
dem Plan.

| Computer | Handy |
| --- | --- |
| ![](vorschlag-computer.png) | ![](vorschlag-handy.png) |

## Regeln (Werte in `ALIGN`)

- Gesucht wird je Kante in einem Streifen von ±2 % der Planbreite, auch leicht gedreht (schräge Wände, ungenau gezeichnete Kanten).
- Gezogen wird nur an eine Linie, die auf mindestens 60 % der Kante mitläuft; Kanten unter 4 % der Planbreite werden nicht gesucht.
- Unter mehreren Linien gewinnt die nächste (bei einer dicken Wand die Seite, an der die Kante schon liegt), bei einem dünnen Strich seine Mitte.
- Keine Ecke springt weiter als 5 % der Planbreite; ergibt sich keine saubere Form, bleibt alles.
- Gerechnet wird im Browser, der Server dekodiert weiterhin nie ein Bild.

**Nicht geprüft:** der echte Plan des Nutzers (liegt nicht vor), Fotos und Handskizzen.
