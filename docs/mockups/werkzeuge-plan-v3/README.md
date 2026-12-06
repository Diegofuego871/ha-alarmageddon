# Rechteck bleibt Rechteck (v3)

Wunsch des Nutzers (2026-12-06) zu `werkzeuge-plan-v2`: "Ein als Viereck gezeichneter Raum oder eine Zone kann im Nachhinein nicht mehr als Rechteck
bearbeitet werden. Er verhält sich dann immer, als wäre er ein Vieleck. Das soll im neuen Design auch besser gelöst sein."

Grundlage: Variante B2 aus `werkzeuge-plan-v2` ("Verschieben", "Platzieren", "Zeichnen"; "Freie Form" statt "Vieleck"), noch nicht entschieden.
Gezeichnet im echten Panel des Nachbaus (dunkles Theme, grüne Akzentfarbe, erfundener Plan: "Bad" ist ein Rechteck, "Wohnzimmer" eine freie Form).
Quelle: `src/shots.mjs` (Aufruf in `tests/panel`: `node ../../docs/mockups/werkzeuge-plan-v3/src/shots.mjs`).

## Heute

Jede Form ist nur eine Liste von Punkten. Ein Rechteck bekommt nach dem Zeichnen dieselben Griffe wie eine freie Form: jede Ecke lässt sich einzeln
verziehen (danach ist es schief), und die gestrichelten Punkte zwischen den Ecken fügen eine fünfte Ecke ein.

| | Computer | Handy |
| --- | --- | --- |
| Heute | ![](heute-rechteck-computer.png) | ![](heute-rechteck-handy.png) ![](heute-rechteck-handy-kasten.png) |

## Vorschlag

| Zustand | Beschreibung | Computer | Handy |
| --- | --- | --- | --- |
| Rechteck gewählt | Eckige Griffe an den Ecken, Balken an den Kanten; keine Punkte zum Einfügen. Marke "Rechteck", Knopf "In freie Form umwandeln" | ![](neu-rechteck-computer.png) | ![](neu-rechteck-handy.png) ![](neu-rechteck-handy-kasten.png) |
| Ecke ziehen | Die gegenüberliegende Ecke bleibt stehen, die beiden Nachbarecken gehen mit; die Grösse steht am Griff. Ein Balken verschiebt die ganze Kante | ![](neu-rechteck-ziehen-computer.png) | ![](neu-rechteck-ziehen-handy.png) |
| Freie Form gewählt | Runde Griffe an den Ecken, ein Plus zwischen zwei Ecken fügt einen Punkt ein, "Ecke löschen" wie heute. Marke "Freie Form", Knopf "In Rechteck umwandeln" (umschliessendes Rechteck) | ![](neu-freieform-computer.png) | ![](neu-freieform-handy.png) ![](neu-freieform-handy-kasten.png) |

Eckige Griffe beim Rechteck, runde bei der freien Form: man sieht schon am Griff, wie sich die Form verhält.

## Technisch (zur Entscheidung)

- Jede Form merkt sich, ob sie ein Rechteck ist (neues Feld `shape: "rect"`, ohne Angabe freie Form). Der Server prüft es: ein Rechteck hat genau
  vier Ecken mit waagrechten und senkrechten Kanten, sonst gilt es als freie Form. Im Backup mit dem Plan.
- Bestehende Formen mit genau vier Ecken und geraden Kanten werden beim ersten Laden einmal als Rechteck erkannt (so auch das Bad von heute); alle
  anderen bleiben freie Formen. Nichts verschiebt sich dabei (Test "sieht aus wie vorher").
- Umwandeln ist ein Rückgängig-Schritt. "In Rechteck umwandeln" nimmt das kleinste umschliessende Rechteck und fragt vorher, weil Ecken wegfallen.
- Ein gedrehter Plan (Lage des Planbilds) dreht das Rechteck mit; es bleibt auf dem Planbild gerade.
