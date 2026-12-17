# Mockup karte-oeffnungen-v1: Öffnungen auf der Karte von "3D-Modell bearbeiten"

Stand 2026-12-17. Erfundener Grundriss (Wohnen, Zimmer, Garage). Grundlage sind drei Meldungen des Nutzers vom selben Tag:

1. Die Symbole für Türen, Fenster, Schiebetüren und Durchgänge auf der flachen Karte sind unklar. Man sieht nicht, wohin eine Tür aufgeht. Punkt und Strich versteht man nicht.
2. Die Breite einer Öffnung soll sich ziehen lassen, etwa ein zu schmales Fenster so tief wie die Tür daneben.
3. Eine gesetzte Öffnung lässt sich nicht verschieben. Über der Werkzeugleiste fehlt eine Beschriftung.

## Ursachen (geprüft im Code von 2.21.0)

- **Symbole:** `plan3dedit.js` füllt jede Öffnung als Balken in der Farbe ihrer Art (`MAP_COL`). Anschlag und Aufgehrichtung kennt das Modell (`plan3d.hingeOf`, `flipped`; derselbe Flügel dreht in 3D auf), die Karte zeichnet sie nicht. Schiebetür und Garagentor fehlen in der Legende.
- **Punkt und Strich:** der Punkt ist ein Tür-, Fenster- oder Schlosssensor (weisser Kreis mit farbigem Rand), die gestrichelte Linie verbindet ihn mit seiner Öffnung. Nichts auf der Karte sagt das.
- **Breite und Verschieben:** "Auswählen" kennt Griffe nur an gezeichneten Wänden (`g.wend`, `g.wmove`, `g.wthick`). Eine Öffnung lässt sich nur in der Art ändern, umdrehen oder entfernen. Ihre Tiefe kommt aus der Erkennung: liegt die Lücke nur in einer Linie einer Doppellinie, bleibt sie dünn.

## Bilder

| Datei | Inhalt |
|---|---|
| `a-computer.png`, `a-handy.png` | Variante A: Symbole wie im Bauplan, alle in einer dunklen Farbe |
| `b-computer.png`, `b-handy.png` | Variante B: dieselben Symbole in den Farben der Arten; am Computer mit gewähltem Fenster und Griffen |
| `c-computer.png`, `c-handy.png` | Variante C: Balken wie heute, mit Symbol in der Mitte und Pfeil für die Aufgehrichtung |

## Vorschlag (Empfehlung: Variante B)

**Symbole** (A und B gleich, B in Farbe):

- **Tür:** Flügel als kräftiger Strich am Anschlag, gestrichelter Viertelkreis zeigt, wohin sie aufgeht. "Anschlag" und "Seite" im Fenster drehen das Symbol mit.
- **Fenster:** Laibungen und zwei feine Glaslinien in der Mitte der Wand.
- **Schiebetür:** zwei versetzte Flügel und ein Doppelpfeil in Schieberichtung.
- **Durchgang:** gestrichelte Linien an beiden Wandseiten, wie ein Sturz im Bauplan.
- **Garagentor:** Balken über die Breite, innen gestrichelt der Weg, den das Tor unter die Decke fährt.
- **Sensor:** runder Knopf mit dem Symbol seiner Art (Tür, Fenster, Garage) statt eines leeren Punkts; die Verbindung ist eine feine Linie in der Farbe der Öffnung mit einem Punkt in deren Mitte.
- **Legende** zeigt diese Symbole statt Farbquadraten, mit Schiebetür, Garagentor und "Sensor, gehört zur Öffnung".

B empfehle ich, weil die Farben dieselben bleiben wie in der Legende und an den Reitern der Art (`kindDot`), die Symbole aber erklären, was die Farbe bedeutet. A ist ruhiger, Türen und Fenster unterscheidet man dort nur an der Form. C ist am kräftigsten, zeigt aber die Aufgehrichtung nur als Pfeil und deckt schmale Öffnungen mit dem Symbol zu.

**Öffnung verschieben und in der Grösse ändern** (in jeder Variante, nur Werkzeug "Auswählen"):

- Mitte ziehen verschiebt die Öffnung entlang ihrer Wand (nie aus der Wand hinaus).
- Runde Griffe an den Enden: breiter oder schmaler (mindestens 6 Einheiten wie heute beim Einsetzen).
- Eckige Griffe an den Längsseiten: tiefer oder flacher, höchstens so dick wie die Wand daneben. Damit wird ein dünnes Fenster so tief wie die Tür.
- Beim Ziehen steht die Grösse in Metern über der Öffnung, die Karte "Auswahl" nennt Breite und Tiefe.
- **Gespeichert ohne neues Format:** eine erkannte Öffnung, die man zieht, wird an ihrer alten Stelle zur Wand (`kinds` mit "wall") und steht an der neuen als von Hand gesetzte Öffnung derselben Art (`ops`, schneidet die Wand selbst auf); Anschlag, Seite und Verknüpfung gehen mit. Eine von Hand gesetzte Öffnung ändert einfach ihr Rechteck. Ein Rückgängig-Schritt je Geste. "Wie erkannt" holt die erkannte Öffnung zurück.

**Beschriftung "Werkzeuge"** über der Leiste am Computer (am Handy stehen die Werkzeuge unten und tragen ihren Namen schon).

## Offene Fragen an den Nutzer

1. Welche Variante: A, B oder C?
2. Soll die Tiefe einer erkannten Öffnung zusätzlich von selbst so dick werden wie die Wand daneben (dann wäre dein Fenster ohne Ziehen richtig), oder nur von Hand?

Quelle: `src/mockup.html` (`?v=a|b|c`, `&phone=1`, `&sel=1`), Bilder mit `node src/shot.mjs`.

## Entscheid

2026-12-17: Variante B umgesetzt in 2.22.0. Dazu kamen am selben Tag Treppen (nach oben oder unten, bei "Öffnung einsetzen"). Frage 2 (Tiefe von selbst wie die Wand) ist noch offen: umgesetzt ist nur das Ziehen von Hand.
