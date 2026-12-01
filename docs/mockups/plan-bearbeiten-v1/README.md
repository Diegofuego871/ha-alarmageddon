# Mockup "Plan bearbeiten" (v1)

Stand 2026-12-01, gegen Version 1.113.0. Wunsch des Nutzers: Am Computer ist der Plan im Bearbeitungsmodus viel zu gross, die
Seitenleiste mit den Sensoren hat zu wenig Platz (Namen abgeschnitten, keine Filter nach Art), das Raum-Fenster hat keine Suche.
Entscheid des Nutzers: **Variante A** wird umgesetzt.

## Bilder

| Bild | Inhalt |
| --- | --- |
| `0-heute-desktop.png`, `0-heute-handy.png` | Zustand heute (Plan im Hochformat gestreckt, um das Problem zu zeigen) |
| `A-arbeitsplatz-desktop.png` | **Variante A (Empfehlung, gewählt):** Werkzeugleiste links, Plan passt in die Höhe mit Zoom und Verschieben, ziehbarer Trenner, Seitenleiste mit Reitern Sensoren / Räume / Bild, Suche und Pillen nach Art |
| `B-ablage-unten-desktop.png` | Variante B: Plan über die ganze Breite, Sensoren als Karten im Fach darunter |
| `C-schwebend-desktop.png` | Variante C: Plan füllt das Fenster, die Ablage schwebt (verschiebbar, in der Grösse ziehbar, einklappbar) |
| `D-bild-ausrichten-desktop.png`, `D-bild-ausrichten-handy.png` | Reiter "Bild": Planbild stufenlos verschieben, zoomen und drehen (nur im Bearbeitungsmodus) |
| `A-arbeitsplatz-handy.png` | Variante A auf dem Handy: Ablage als Blatt von unten |
| `E-raum-suche-handy.png` | Raum-Fenster mit Suche und Pillen (Alle, Gewählt, Hier platziert, nach Art) |

## Entscheide des Nutzers (2026-12-01)

- Variante A.
- Raum-Fenster: die Sensoren dieses Stockwerks plus alle noch nicht platzierten Sensoren, unabhängig vom Stockwerk.
- Pro Raum: Raumname anzeigen ja/nein und Position (Mitte, oben, unten, links, rechts).
- Ausrichten, Verschieben, Zoomen und Drehen des Planbilds nur im Bearbeitungsmodus, danach ist die Ansicht fest.

## Wie die Bilder entstanden sind

`src/mockup.mjs` startet den Nachbau der Home-Assistant-Seite aus `tests/panel/` mit dem **echten Panel** und baut die Teile der
Varianten mit den echten Klassen darauf. Die Daten sind erfunden. Jedes Bild ist ein fester Zustand, nichts ist verdrahtet.

```sh
PANEL_PORT=8971 node docs/mockups/plan-bearbeiten-v1/src/mockup.mjs /pfad/zum/ausgabeordner
```
