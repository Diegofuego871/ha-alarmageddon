# Kameras v1 (2027-01-01)

Wunsch des Nutzers (angestossen durch Issue 6): Kameras einem Sensor zuweisen, eigenes Kapitel unter Konfiguration › Anlage, vierter Reiter "Kameras" in der
Übersicht, Kamerabild in der Alarmmeldung, Bilder beim Alarm im Protokoll, Überwachung der Kameras.

`index.html` im Browser öffnen, mit erfundenen Daten und gezeichneten Kamerabildern; oben wählt man den Bildschirm.

**Entscheid des Nutzers (2027-01-01): genau so gebaut, mit den Empfehlungen** (Übersicht A am Handy und B am Computer, Protokoll B), in 2.48.0. Dazu kam
PastVision (die Sekunden vor dem Alarm, Takt wählbar, Film); im Mockup fehlt es noch.

## Bildschirme

1. **Anlage:** Kapitel "Kameras" zwischen "Eigene Töne" und "Selbsttest" mit allen Einstellungen.
2. **Kameras:** Liste mit kleiner Vorschau und den zugewiesenen Sensoren.
3. **Hinzufügen:** alle Kameras, die Home Assistant kennt, mit Vorschau und Suche.
4. **Kamera einstellen:** grosses Live-Bild, alle Sensoren oder Auswahl, Testbild, Überwachung.
5. **Übersicht:** A grosse Kacheln, B kompakt. Empfehlung: A am Handy, B am Computer. Am Handy steht das Symbol über dem Text.
6. **Live:** Tippen auf eine Kachel.
7. **Alarm im Protokoll:** A Bilderstreifen in der Spalte jeder Phase, B eigener Bereich zum Abspielen (Empfehlung).
8. **Meldung:** Alarm sofort, das Bild danach als zweite, stille Meldung.

## Grundsätze

- Ein Alarm und seine Meldung warten nie auf eine Kamera.
- Gespeicherte Bilder liegen in Home Assistant, nur mit Anmeldung abrufbar, mit Obergrenze und Ablauf; nie unter `/local`.
- Die Bilder gehören nicht in das Backup des Panels, die Zuweisungen und Einstellungen schon.
- Eine ausgeschaltete Kamera ist kein Fehler. Nur im Fenster oder in der Übersicht sichtbare Kameras werden abgefragt.

## Geprüft (Dokumentation der Companion App, Quelltext von Home Assistant)

- Eine Meldung trägt genau ein Bild (JPEG, PNG oder GIF, bis 10 MB). Ein neues Bild mit demselben `tag` ersetzt das vorige.
- Das iPhone ersetzt kritische Meldungen nicht. Darum ist das Bild eine eigene, nicht kritische Meldung neben dem Alarm.
- Ein bewegtes GIF zeigt Android erst ab Version 14, und der Server müsste dafür Bilder umrechnen: nicht vorgesehen.
- Unterwegs lädt das Handy das Bild nur, wenn Home Assistant von aussen erreichbar ist.

Noch auf echten Geräten zu prüfen: das Live-Bild des iPhones beim langen Drücken (`entity_id`) und das stille Ersetzen auf beiden Systemen.

Quelle: `src/template.html`, bauen und rendern mit `node docs/mockups/kameras-v1/src/build.mjs`.
