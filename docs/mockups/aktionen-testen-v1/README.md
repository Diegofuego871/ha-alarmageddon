# Aktionen testen v1 (2026-12-29)

Wunsch des Nutzers: Das Fenster vor dem Test ist überall Vollbild, der Knopf in der Fussleiste heisst "Aktionen testen" (Symbol und Text, auch am
Handy), und der Test umfasst alle Phasen. Phasen lassen sich einzeln an- und abwählen, aufgeklappt auch jeder Schritt darin.

Bis 2.43.0 führt "Testen" nur die Schritte bei einem Alarm aus. Alles andere (Scharfschalten, stiller Alarm, Eingangsverzögerung, Ende des Alarms,
Deaktivieren, feste Meldungen) lässt sich nur einzeln testen.

`index.html` ist beweglich (im Browser öffnen), mit erfundenen Daten. Ein Schritt dauert im Mockup rund 1 s. Bilder: `handy-*.png`, `computer-*.png`.

## Vorschlag

- **Auswahl:** alle Phasen in der Reihenfolge des Ablaufs, mit den festen Meldungen. Häkchen je Phase, Gruppe und Schritt. Nichts wird gespeichert.
  Am Handy zugeklappt, am Computer aufgeklappt und zweispaltig. Deaktivierte Schritte sind ausgegraut und laufen nicht mit.
- **Ablauf (zu entscheiden):** "Schritt für Schritt" (Empfehlung, Voreinstellung): jeder Schritt einzeln, höchstens 10 s, ohne Wartezeiten und
  Wiederholungen. "Wie im Alarm": echte Wartezeiten und Wiederholungen, höchstens 60 s je Phase, mit "Nächste Phase".
- **Lauf und Ergebnis:** Fortschritt je Schritt, "Überspringen", "Test beenden", danach das Ergebnis mit der Ursache eines Fehlers und "Nochmal" je Schritt.

"Ohne Fehler" heisst: Home Assistant hat den Befehl angenommen. Ob die Sirene wirklich zu hören war, kann Alarmageddon nicht prüfen.

Quelle: `src/template.html`, bauen und rendern mit `node docs/mockups/aktionen-testen-v1/src/build.mjs`.
