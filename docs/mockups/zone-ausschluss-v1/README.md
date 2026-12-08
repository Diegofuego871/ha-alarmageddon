# Ausgeschlossene Sensoren einer Zone (v1)

Frage des Nutzers (2026-12-08): "Wie wird eigentlich verhindert, dass Sensoren beim Verschieben des Raumes erneut zur Zone hinzugefügt werden, wenn sie
mal extra ausgeschlossen wurden? ... Merkt sich das Panel das?" Danach: "Ja, mach ein Mockup".

**Heute** merkt sich das Panel nichts. Jede Form nimmt beim Verschieben, Vergrössern, Ziehen einer Ecke und bei "Neu zeichnen" alle platzierten
Sensoren auf, die in ihr liegen (`planedit._adoptInto`). Das gilt auch für einen Sensor, den man vorher im Fenster der Zone abgewählt hat. Ein Sensor,
den man selbst in eine Form zieht, gehört ebenso zu jeder Form, in der er liegt (`_adopt`). Gespeichert wird nur die Liste `room.sensors`.

Beispiel in den Bildern: Zone "Wohnzimmer" im Nachbau. Die "Terrassentür" liegt am Rand der Zone, wurde aber von Hand abgewählt, weil sie zur
Terrasse gehört. Danach wurde die Zone um ein paar Pixel verschoben. Gezeichnet im echten Panel des Nachbaus (dunkles Theme, grüne Akzentfarbe,
erfundene Daten). Quelle: `src/shots.mjs` (Aufruf in `tests/panel`: `node ../../docs/mockups/zone-ausschluss-v1/src/shots.mjs`), die Übersicht mit
`python3 src/overview.py` im Ordner des Mockups.

Übersicht aller Varianten am Handy, beschriftet:

![](uebersicht.png)

| Variante | Plan-Editor, Computer | Plan-Editor, Handy | Fenster der Zone, Handy |
| --- | --- | --- | --- |
| Heute: die Terrassentür ist nach dem Verschieben wieder drin, ohne Hinweis | ![](heute-editor-computer.png) | ![](heute-editor-handy.png) | |
| A: Ausschluss merken | ![](a-editor-computer.png) | ![](a-editor-handy.png) | ![](a-fenster-handy.png) |
| B: Meldung mit Knopf "Nicht aufnehmen" | ![](b-editor-computer.png) | ![](b-editor-handy.png) | |
| C: Schalter "Sensoren automatisch aufnehmen" je Zone | ![](c-editor-computer.png) | ![](c-editor-handy.png) | ![](c-fenster-handy.png) |

## Die Varianten

- **A: Ausschluss merken.** Wählst du im Fenster der Zone einen Sensor ab, der in der Form liegt, merkt sich die Zone ihn als ausgeschlossen (neu
  im Plan: eine Liste je Form, etwa `room.out`). Verschieben, Vergrössern und Neu zeichnen nehmen ihn nicht wieder auf; neue Sensoren nimmt die Zone
  weiter automatisch auf. Ankreuzen hebt den Ausschluss auf. Zu sehen ist er an drei Stellen: im Fenster der Zone als Marke "Ausgeschlossen" an der
  Zeile, mit einem Hinweis über der Liste; in der Seitenleiste der gewählten Zone unter "Ausgeschlossen"; auf dem Plan mit einem gestrichelten Ring
  um den Sensor, solange die Zone gewählt ist. Ein Sensor ausserhalb der Form, den man abwählt, wird nicht ausgeschlossen (es gibt nichts zu merken).
- **B: Meldung mit Knopf.** Nichts wird gespeichert. Nimmt eine Form beim Verschieben Sensoren auf, erscheint eine Meldung "Wohnzimmer hat 1 Sensor
  aufgenommen: Terrassentür" mit dem Knopf "Nicht aufnehmen"; in der Seitenleiste trägt der Sensor bis zum nächsten Schritt "neu". Die Meldung kommt
  bei jedem Verschieben wieder, am Handy unten über der Fusszeile (im Bild am Handy ausserhalb des Ausschnitts, am Computer zu sehen).
- **C: Schalter je Zone.** "Sensoren automatisch aufnehmen" in der Seitenleiste und im Fenster der Zone (Standard an). Aus: Verschieben, Vergrössern
  und Neu zeichnen ändern nie, welche Sensoren dazugehören; Sensoren wählt man dann nur im Fenster. Grob: auch ein neu platzierter Sensor in der Zone
  wird dann nicht mehr aufgenommen.

## Einschätzung

- **A** löst genau das Problem: die Zone weiss, was man bewusst weggelassen hat, und alles andere bleibt automatisch. Aufwand: ein neues Feld im
  Plan (Server prüft es in `plans.validate_floors`, im Backup, in der Wiedergabe alter Alarme), Tests und eine Zeile in der Mutationsprobe.
- **B** ist klein und ohne neues Feld, aber man muss bei jedem Verschieben reagieren; wer die Meldung übersieht, hat den Sensor wieder drin.
- **C** ist einfach zu verstehen, aber ein Alles-oder-nichts: wer für eine einzige Tür den Schalter ausschaltet, verliert auch das automatische
  Aufnehmen neuer Sensoren.

Empfehlung: **A**. Optional dazu die Meldung aus B ohne Knopf ("Wohnzimmer hat 1 Sensor aufgenommen: Terrassentür"), damit man sieht, was beim
Verschieben passiert ist; Rückgängig gibt es ohnehin.

**Offene Frage zu A:** Soll ein ausgeschlossener Sensor, den man **selbst** in die Zone zieht (nicht die Zone über ihn), ausgeschlossen bleiben?
Vorschlag: ja, ausgeschlossen bleibt er, bis man ihn im Fenster wieder ankreuzt; so gibt es nur einen Weg zurück, und er ist sichtbar.

**Entscheid des Nutzers (2026-12-08):** A; ein ausgeschlossener Sensor, den man selbst in die Zone zieht, bleibt draussen. Dazu der Wunsch, Sensoren
direkt in der Liste "Ausgeschlossen" der Seitenleiste wieder aufzunehmen: Mockup `zone-ausschluss-v2`.
