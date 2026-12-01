# Mockup "Grundriss" (v1)

Stand 2026-12-01, gegen Version 1.111.0. Zum Konzept `docs/KONZEPT-PLAN.md`. Nichts davon ist umgesetzt.

## Was gezeigt wird

Dritte Ansicht "Plan" neben "Liste" und "Karten" in der Übersicht, mit Ansichtsmodus und Bearbeitungsmodus. Jeder Bildschirm als
Computer (1400 px) und als Handy (390 × 844, doppelte Auflösung).

| Bild | Inhalt |
| --- | --- |
| `1a-ansicht-reiter-*` | Ansichtsmodus, Stockwerkleiste oben (Variante A, Empfehlung) |
| `1b-ansicht-reiter-alarm-*` | Ansichtsmodus im Alarm (Raum der Garage rot) |
| `2-ansicht-etagenwaehler-*` | Variante B: Etagenwähler als Schiene links |
| `3-bearbeiten-sensoren-*` | Bearbeitungsmodus: Sensoren aus der Ablage platzieren |
| `3b-bearbeiten-verschieben-*` | Symbol mit dem Steuerkreuz verschieben |
| `3c-bearbeiten-raum-ecken-*` | Raum bearbeiten: Ecken |
| `4-raum-zeichnen-steuerkreuz-*` | Raum zeichnen: Fadenkreuz, Steuerkreuz, Schrittweite |
| `5a-stockwerke-*` | Stockwerke verwalten (umbenennen, ordnen, löschen) |
| `5b-stockwerk-hinzufuegen-*` | Stockwerk hinzufügen (Name, Kurzname, Plan) |
| `6-ansicht-fenster-*` | Fenster "Ansicht" mit drittem Layout und Kapitel "Plan" |
| `7-ansicht-dunkel-handy.png` | Ansichtsmodus im dunklen Design |

## Wie die Bilder entstanden sind

`src/mockup.mjs` startet den Nachbau der Home-Assistant-Seite aus `tests/panel/` mit dem **echten Panel** (Klassen, Farben,
Schalter, Fenster, Fusszeile) und legt die neuen Teile darauf. Die Daten sind erfunden: ein Haus mit Erdgeschoss und
Obergeschoss, zehn Sensoren, ein gezeichneter Plan (SVG, 1000 × 700 Einheiten). Der Ablauf ist **nicht** verdrahtet: Tippen und
Ziehen tun in den Bildern nichts, jedes Bild ist ein fester Zustand.

Neu erzeugen, im Wurzelverzeichnis des Repositorys (Voraussetzung: `cd tests/panel && npm ci`):

```sh
CHROMIUM_PATH=/pfad/zu/chrome node docs/mockups/grundriss-v1/src/mockup.mjs
```

## Was die Bilder nicht zeigen

- Die Wahl "Bewegung nachleuchten" im Kapitel "Plan" des Fensters "Ansicht".
- Zoom, Verschieben, Lupe (Lieferung 3 im Konzept).
- Das Blatt, das sich bei einem Tipp auf einen Raum öffnet.
- Fehlertexte beim Hochladen eines Plans.
- Das Verhalten auf einem echten Gerät (Companion App, Finger, Zweifinger-Gesten): nicht geprüft.
