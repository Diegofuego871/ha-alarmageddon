# Eigenes Panel mit eigenem Kopf (v1, für 2.0.0)

Wunsch des Nutzers (2026-12-09, Bildschirmfotos am iPhone): "Der schwarze Rand unten ist immer noch da. Eigentlich hätte ich den ganz weg ... Sie darf auch
bis ganz nach unten." Die Dashboards von Home Assistant reichen bis an den unteren Rand, das Panel nicht.

**Ursache (Recherche im Quelltext von Home Assistant):** Alarmageddon ist ein iframe-Panel. Home Assistant lässt iframe-Panels seit 2026.8 absichtlich
über dem Home-Balken enden (`ha-panel-iframe`, Änderung #53127 vom 2026-07-15). Der offizielle Weg für ein Panel bis an den Rand ist ein eigenes Panel
(`panel_custom`) mit `handle_safe_area` (Frontend ab 2026.8, Backend ab Home Assistant 2026.9.0). Dann zeichnet Home Assistant keinen Kopf mehr; das
Panel zeichnet ihn selbst und hält die Abstände für Statusleiste und Home-Balken selbst frei. Entscheid des Nutzers: offizieller Weg, als Version 2.0.0.

Gezeichnet im echten Panel des Nachbaus (dunkles Theme, erfundene Daten); nachgestellt sind nur Statusleiste, Kopf, Streifen und Home-Balken.
Quelle: `src/shots.mjs` (Aufruf in `tests/panel`: `node ../../docs/mockups/eigenes-panel-v1/src/shots.mjs`). Vergleich am Handy nebeneinander:
`vergleich-oben-handy.png`, `vergleich-plan-handy.png` (von links: heute, A, B, C).

- **Heute:** Kopf von Home Assistant (56 pt, Menüknopf, Titel), unten der dunkle Streifen über dem Home-Balken (`heute-*.png`).
- **A: Kopf wie heute, unten bis an den Rand.** Alarmageddon zeichnet denselben Kopf selbst (56 pt, Menüknopf am Handy, Titel), er bleibt oben stehen
  wie bei den Dashboards. Am Computer wie heute nur der Titel (der Menüknopf erscheint nur, wenn die Seitenleiste ausgeblendet ist, wie bei Home
  Assistant). Gewinn: der Streifen unten (34 pt am iPhone). (`a-*.png`)
- **B: Kompakter Kopf wie die Apps von Home Assistant.** Am Handy ein Kopf von 40 pt, am Computer gar keiner (das Panel beginnt mit Logo und Anlage).
  Gewinn: unten 34 pt, am Handy oben 16 pt, am Computer oben 56 pt. (`b-*.png`)
- **C: Kein eigener Kopf.** Der Menüknopf steht am Handy vor dem Logo in der ersten Zeile des Panels und scrollt mit weg; für das Menü scrollt man nach
  oben. Gewinn: unten 34 pt, oben 56 pt. Am Computer wie B. (`c-*.png`)

Nachtrag (2026-12-09): Entscheid zuerst A, dann Frage des Nutzers nach C "mit dem Schwarz bis ganz oben" und sein Vorschlag, den Menüknopf in einem
unsichtbaren, schwarzen Kopf festzuhalten, damit er nicht mitscrollt. Dazu D und E (nur Handy; am Computer wie B), Vergleich `vergleich-cde-oben-handy.png`
und `vergleich-cde-plan-handy.png` (von links: C, D, E):

- **D: schwarze Leiste nur mit dem Menüknopf** (44 pt, Mindestgrösse einer Trefferfläche), fest oben; Logo, Anlage und Reiter scrollen darunter weg.
- **E: die erste Zeile des Panels bleibt fest oben, schwarz** (Menüknopf, Logo, Anlage, Plus, rund 60 pt); nur die Reiter scrollen weg. Keine leere
  Leiste, die Anlage lässt sich jederzeit wechseln. Oben ungescrollt 44 pt weniger als D, gescrollt 16 pt mehr.

**Empfehlung zu D und E: E.**

- **F: C mit festem Menüknopf** (Frage des Nutzers 2026-12-09: "den Hamburger nicht trotzdem oben fixieren"): keine Leiste; der Menüknopf schwebt als
  runder Knopf fest oben links über dem Inhalt (Hintergrundfarbe, feiner Rand, Schatten), die erste Zeile hält ihm den Platz frei. Beim Scrollen läuft der
  Inhalt unter ihm durch und wird an dieser Ecke verdeckt (im Bild der Rand der Leiste "Liste / Karten / Plan"). `f-handy-hell-dunkel.png` (von links:
  dunkel oben, dunkel Plan, hell oben, hell Plan), Quelle `src/shots-c.mjs` mit `MK_FLOAT=1`.

**Entscheid des Nutzers (2026-12-09): D.** Zuerst F gewählt; F verdeckt am Handy aber dauerhaft den linken Rand der festen Leisten (Übersicht: "Liste /
Karten / Plan", Suche, Filter; andere Seiten: Filter, Tabellenköpfe). Darum: "Eine unsichtbare Leiste mit dem Menü, so klein wie möglich. Dann haben wir
das Problem mit dem Scrollen und Überlappen nicht. Und unten geht es bis ganz nach unten." Umsetzung: Leiste in der Hintergrundfarbe, 44 pt hoch, nur der
Menüknopf (mit Punkt für Mitteilungen), nur wenn Home Assistant den Knopf auch zeigen würde (Handy, oder Seitenleiste ausgeblendet); am Computer mit
sichtbarer Seitenleiste keine Leiste. Version 2.0.0.

**Android (Quelltext `home-assistant/android`):** die App meldet die Abstände als `--app-safe-area-inset-*` an Home Assistant, Home Assistant reicht sie an
ein Panel mit `handle_safe_area` weiter: gleich wie am iPhone. Die Randgeste "Wischen vom linken Rand" gibt es auch, ab Werk aber ohne Aktion
(`PrefsRepositoryImpl.getGestureAction`), und bei der Gestensteuerung von Android, die den linken Rand für "Zurück" belegt, bietet die App sie nicht an
(`isEdgeReservedForSystemGestures`). Der Menüknopf ist darum nötig.

**Menü durch Wischen vom Rand:** die Companion-App (iPhone, iPad) bringt das selbst mit: Wischen vom linken Bildschirmrand öffnet die Seitenleiste von
Home Assistant (Quelltext `home-assistant/ios`: `UIScreenEdgePanGestureRecognizer` am WebView, Standard `.swipeRight: .showSidebar`, Nachricht
`sidebar/show` an das Frontend; einstellbar in den Einstellungen der App unter Gesten). Das ist nativ und wirkt über jedem Panel, unabhängig von
Variante und Panel-Art. Im Browser (Safari, Computer) gibt es das nicht; das Web-Frontend schliesst die Seitenleiste nur durch Wischen
(`ha-drawer`), öffnen nicht. Darum bleibt ein Menüknopf nötig.

Variante C in hell und dunkel (Wunsch des Nutzers 2026-12-09), Quelle `src/shots-c.mjs`: am Handy `c-handy-hell-dunkel.png` (von links: dunkel oben,
dunkel Plan, hell oben, hell Plan), am Computer `c-oben-computer-hell-dunkel.png` und `c-plan-computer-hell-dunkel.png` (links dunkel, rechts hell). Die
Statusleiste trägt die Farbe des Hintergrunds von Home Assistant (dunkel schwarz, hell hellgrau); am Computer gibt es keinen Kopf, das Panel beginnt
mit Logo und Anlage, der Menüknopf erscheint dort nur bei ausgeblendeter Seitenleiste.

Ursprüngliche Empfehlung zu A bis C: **A.** Es sieht aus und verhält sich wie die Dashboards, auf die sich der Wunsch bezieht: der Menüknopf ist immer erreichbar, nichts Neues
zu lernen, der ganze Gewinn liegt unten, wo er gewünscht ist. B gewinnt am Handy nur 16 pt mehr und weicht am Computer von den übrigen Seiten ab; C
versteckt das Menü beim Scrollen.

Für alle Varianten gleich:

- Ein Wischen von der untersten Kante gehört immer iOS (App-Umschalter), wie bei Home Assistant selbst. Der Inhalt reicht bis unten, Fusszeilen, Knöpfe
  und Meldungen bleiben über dem Home-Balken.
- Home Assistant vor 2026.9: Alarmageddon bleibt dort ein iframe-Panel wie bisher (der Streifen bleibt), nichts geht kaputt.
- Der Punkt am Menüknopf für Mitteilungen (Home Assistant zeigt ihn bei offenen Mitteilungen) wird nachgebaut.
