# Mockup "Empfangsprüfung" (v1, 2026-11-29)

Wunsch des Nutzers: je Empfängergruppe regelmässig prüfen, ob eine Meldung bei jedem Mitglied wirklich ankommt, und das Ergebnis als Statistik zeigen, im Aufbau
des Protokolls der HealthCheck-Dienste.

Gebaut aus dem echten Panel im Nachbau (`src/mockup.mjs`), Desktop (1400 px) und Handy (390 px, Vollbild), erfundene Daten.

| Bild | Inhalt |
| --- | --- |
| `1-gruppe-*` | Statistik einer Gruppe: alle Mitglieder in einem Raster (Monate × Mitglied), Farbe = Stufe, mit der das Handy bestätigt hat |
| `2-geraet-verlauf-*` | Detailansicht eines Geräts, Tab "Verlauf": Grafik wie beim HealthCheck, darunter die einzelnen Prüfungen |
| `3-geraet-zeit-*` | Tab "Bestätigungszeit" (wie "Antwortzeit" beim HealthCheck) |
| `4-geraet-info-*` | Tab "Gerät": Angaben zum Gerät, Dienst und Geräte-Kennung mit Knopf zum Kopieren |
| `5-einstellungen-*` | Gruppe bearbeiten: Schalter, Rhythmus, Wochentag, Uhrzeit, Erklärung der drei Stufen |
| `6-liste-*` | Fenster "Empfängergruppen" mit dem Zustand der Prüfung je Gruppe |
| `5b-einstellungen-ha-*` | Stift bei einer Gruppe von Home Assistant: Name und Mitglieder nur lesbar, nur die Empfangsprüfung ist einstellbar |
| `6b-liste-verwendet-*` | Das echte Fenster "Empfängergruppen": Stift auch bei Gruppen von Home Assistant, Kontrollkästchen "Nicht verwendete Gruppen anzeigen" aus (Voreinstellung) |
| `6b-liste-alle-*` | Dasselbe mit angehaktem Kästchen: nicht verwendete Gruppen von Home Assistant erscheinen gedimmt mit der Marke "Nicht verwendet" |
| `8-meldungen-handy` | Die Meldungen auf dem Handy (Stufe 2, Stufe 3, Meldung an die Wartung) mit Text und zeitlichem Ablauf |
| `7-uebersicht-*` | Übersicht: Befund in der Statuskachel (Selbsttest: "Empfang: … nicht erreichbar") |

## Entscheide des Nutzers (2026-11-29)

1. **Dreistufig:** Stufe 1 stiller Befehl (`request_location_update`, das Handy meldet sich von selbst), Stufe 2 Bild-Abruf (das Handy ruft ein Bild bei Home
   Assistant ab), Stufe 3 Push-Meldung mit der Push-Aktion "Habe ich erhalten" (so heisst es überall im Panel: Aktion einer Push-Meldung, nie "Taste"). Bleibt alles ohne Antwort, ist das Gerät "nicht erreicht".
2. **Nur nach Zyklus**, nie beim Scharfschalten (sonst müsste man jedes Mal bestätigen, wenn Stufe 1 und 2 scheitern).
3. **Rhythmus frei einstellbar**, Standard **monatlich, Sonntag** (zehn Uhr, Uhrzeit frei). Wöchentlich, monatlich, alle 3, alle 6 Monate, jährlich.
   Gelingt eine Prüfung nicht, beginnt die Frist (siehe unten); innerhalb der Frist werden die leisen Stufen alle 15 Minuten wiederholt.
4. **Wartungs-Empfänger genügen** (nie das betroffene Handy selbst); alles ist ein eigener, einstellbarer Punkt je Gruppe, gut beschrieben.
5. **Statistik wie beim HealthCheck:** am Computer ein Fenster, auf dem Handy Vollbild, mit **Testknopf** (Prüfung jetzt starten); Detailansicht je Gerät mit
   Tabs, Grafik 1:1 vom HealthCheck, darunter die einzelnen Aufrufe. **In der Grafik erkennbar:** Stufe 1, Stufe 2, Stufe 3 und "nicht erreicht" (dazu "Test").
6. **Der Selbsttest liest das Ergebnis** (er prüft selbst nichts und ruft nie einen Dienst auf) und schlägt an, wenn ein Gerät im eingestellten Rhythmus nicht
   erreichbar war ("nicht erreichbar") oder die Prüfung überfällig ist; die Meldung geht über die bestehende Meldung "Selbsttest" an die Wartungs-Empfänger.
   Sichtbar in der Statuskachel der Übersicht, in der Statusentität und in der Infokarte fürs Dashboard.
7. **Gruppen von Home Assistant** werden ebenso geprüft, sofern sie verwendet werden; jedes Mitglied einzeln, nie über die Gruppe. Verschachtelte Gruppen werden
   aufgelöst (besuchte Dienste werden gemerkt, eine Schleife endet), ein Dienst, der mehrfach vorkommt, wird einmal geprüft.
8. **Liste der Gruppen (Wunsch des Nutzers 2026-11-29, Handy-Bildschirmfoto):** auch bei Gruppen von Home Assistant steht ein **Stift** (ohne Papierkorb), er öffnet
   dasselbe Formular mit gesperrtem Namen und nur lesbaren Mitgliedern, einstellbar ist nur die Empfangsprüfung. Statt eines Filters steht unter den Pillen ein
   **Kontrollkästchen "Nicht verwendete Gruppen anzeigen"**: ohne Haken erscheinen nur die Gruppen von Home Assistant, die irgendwo als Empfänger verwendet werden;
   mit Haken alle verfügbaren, die nicht verwendeten gedimmt und mit der Marke "Nicht verwendet". Eigene Gruppen von Alarmageddon stehen immer da (Vorschlag:
   man hat sie selbst angelegt und muss sie ändern können). Die Zähler der Pillen folgen dem, was angezeigt wird.
9. Dienste ohne Zustellnachweis (zum Beispiel Telegram) sind **"nicht prüfbar"**, nie ein Fehler und nie grün.

## Vorschläge von Claude, bitte prüfen

- **Die Prüfung ist aus**, bis man sie je Gruppe einschaltet (wie die Überwachung).
- **Tabs der Detailansicht wie beim HealthCheck:** "Verlauf", "Bestätigungszeit", "Gerät". Gewünscht waren "Gerät" und die Statistik; "Bestätigungszeit" ist die
  Entsprechung der "Antwortzeit" und lässt sich weglassen.
- **Ein manueller Test** (Knopf im Kopf) führt alle drei Stufen aus, auch die Push-Aktion, denn man löst ihn selbst aus und ist anwesend; Auslöser "Test" im Protokoll.
- **Das Protokoll** (Laufzeit, nicht im Backup) hält je Prüfung Zeit, Mitglied, Stufe, Ergebnis, Dauer und Auslöser; **nie** die Webhook-Kennung, den Push-Schlüssel
  oder einen Code (Bild `4-geraet-info-*`: kopierbar sind nur Dienstname und Geräte-Kennung).
- **Die Einstellungen** (aus, Rhythmus, Wochentag, Uhrzeit) gehören ins Backup und zu "Gemeinsame Daten zurücksetzen", das Protokoll nicht.

## Technische Befunde und Risiken (ehrlich)

- Getestet hat der Nutzer **nur ein iPhone**: Stufe 1 und Stufe 2 funktionieren dort zuverlässig, das Ereignis `mobile_app_notification_received` mit
  `confirmation: true` lieferte auf dem iPhone nichts. **Android ist ungetestet** und wird als solches gekennzeichnet.
- **Stufe 1** setzt voraus, dass die App Standortzugriff "Immer" hat und der Standort-Befehl nicht durch Energiesparen blockiert ist; sonst bleibt sie ohne Antwort
  und die nächste Stufe greift (kein Fehler, nur Stufe 2 oder 3).
- **Stufe 2** braucht eine **von aussen erreichbare Adresse** von Home Assistant; ohne sie entfällt diese Stufe. Der Abruf läuft über einen Webhook mit einem
  **einmaligen, nicht erratbaren Code je Prüfung** (nie dauerhaft, nie in Protokoll oder Meldungen), der danach ungültig wird.
- **Datenschutz und Akku:** Der stille Befehl lässt das Handy seinen Standort melden; das geschieht ohnehin regelmässig und nur im eingestellten Rhythmus.
- Die Prüfung **hält nie etwas auf:** kein Alarm, kein Scharfschalten und keine Aktion wartet auf sie (eigene Aufgabe, Zeitlimit je Aufruf, Fehler brechen nichts ab);
  Tests "scheitert" und "hängt" und eine Zeile in der Mutationsprobe wie bei jedem neuen Zuhörer.

## Meldungen auf dem Handy: Texte, Verhalten, Zeiten (Bild `8-meldungen-handy`)

| Stufe | Was die Person sieht | Verhalten |
| --- | --- | --- |
| 1 Stiller Befehl | nichts (stille Hintergrund-Nachricht, **die einzige unsichtbare Stufe**) | Das Handy meldet sich selbst. Antwort innerhalb von 1 Minute: fertig. iOS kann solche Nachrichten drosseln. |
| 2 Bild-Abruf | **eine sichtbare Meldung** "Empfangsprüfung · Dieses Handy wird gerade geprüft (Gruppe Familie). Du musst nichts tun." mit dem Alarmageddon-Zeichen als Bild; keine stille Nachricht | geplant leise (ohne Ton, ohne Vibration, ohne den Bildschirm zu wecken) und von selbst entfernt, sobald das Handy das Bild geladen hat; **die leise Form ist noch nicht am iPhone geprüft**, ohne sie erscheint die Meldung mit Banner und Ton wie bei Test 3 des Nutzers; wer das nicht will, schaltet Stufe 2 ab |
| 3 Push-Aktion | Meldung "Empfangsprüfung · Familie · Bitte bestätige, dass diese Meldung bei dir angekommen ist." mit der Push-Aktion "Habe ich erhalten" | gewöhnlicher Ton; bleibt, bis die Push-Aktion gewählt wird; ohne Antwort nach 30 Minuten gilt das Handy als nicht erreicht |
| ausgefallen | nichts auf dem betroffenen Handy; die Wartungs-Empfänger erhalten "⚠️ Selbsttest: 1 Problem · Empfang: … in der Gruppe … hat bei der letzten Prüfung nicht bestätigt" | erst nach Ablauf der Frist "Ausfall gilt nach", einmal je Befund |

Zeiten (Vorschlag, fest, in v1 nicht einstellbar): Stufe 1 wartet 1 Minute, Stufe 2 wartet 3 Minuten, Stufe 3 wartet 30 Minuten.

**Das Bild der Stufe 2** liefert Alarmageddon selbst (eine eigene Adresse mit einem **einmaligen, nicht erratbaren Code je Prüfung**, danach ungültig). Es zeigt das
Alarmageddon-Zeichen, damit die Meldung nicht kaputt aussieht; der Abruf des Bildes ist der Beweis. Die Adresse ist ohne Anmeldung erreichbar (das Handy lädt
das Bild ohne Zugangsdaten), darum der einmalige Code.

### Nicht geprüft (ehrlich)

- **Leise Meldung und Entfernen der Meldung** (iOS: Unterbrechungsstufe "passiv", Entfernen über `clear_notification` mit `tag`) entsprechen meinem Kenntnisstand der
  Companion App, sind aber **nicht am iPhone des Nutzers getestet**. Vor dem Bau gibt es dafür einen kurzen Test (wie bei den ersten vier Tests); klappt es nicht,
  bleibt die Meldung der Stufe 2 sichtbar stehen und verschwindet erst nach dem Zeitlimit. Auf **Android** ist nichts davon getestet.
- Die Darstellung im Bild ist an iOS angelehnt, nicht pixelgenau.

## Testknopf

- **In der Liste der Gruppen** steht je Gruppe ein runder Play-Knopf (vor dem Stift): "Prüfung jetzt starten". Er ist nur bedienbar, wenn die Empfangsprüfung dieser
  Gruppe an ist; sonst gedimmt und gesperrt (Hinweis im Titel: "Prüfung ist aus"). Er gilt auch für Gruppen von Home Assistant.
- **Im Detailfenster** (Gruppe und Gerät) steht derselbe Knopf im Kopf, an der Stelle der Knöpfe im Protokoll der HealthCheck-Dienste (gleiche Bausteine, gleiche Abstände
  zum X; auf dem Handy in der Zeile unter dem Titel). Beim Gerät prüft er nur dieses Gerät, bei der Gruppe alle Mitglieder.
- **Verhalten wie jeder Play-Knopf im Panel:** beim Drücken rot mit Stopp-Symbol (pulsiert), bis die Prüfung fertig ist; Stopp bricht die laufende Prüfung ab (keine weitere
  Stufe wird gestartet, ein schon gesendetes Bild oder eine Push-Aktion wird entfernt). Eine Prüfung kann bis zu 34 Minuten dauern, darum bleibt die Anzeige so lange rot.
  Nur Administratoren; der Auslöser heisst im Protokoll "Test".

## Frist, Stufen und Folgen (Wünsche des Nutzers, 2026-11-29, nach dem Mockup)

- **Frist "Ausfall gilt nach"** je Gruppe (Pflichtfeld, Bild `5-einstellungen-*`): Zahl und Einheit (Minuten, Stunden, Tage), **kürzeste Frist 1 Minute, längste 14 Tage**
  (in Minuten bis 20160, in Stunden bis 336, in Tagen bis 14), Standard **3 Stunden**. Sie beginnt, wenn **alle gewählten Stufen ohne Antwort** blieben. Bis dahin heisst der
  Zustand "nicht bestätigt"; **erst nach Ablauf der Frist gilt das Gerät als "ausgefallen"**.
- **Wer sich in der Frist noch melden kann:** die Push-Aktion der Stufe 3 bleibt auf dem Handy stehen und zählt, wenn sie innerhalb der Frist gewählt wird; ebenso ein
  Test (Play-Knopf). **Entscheid des Nutzers:** Während der Frist wiederholt Alarmageddon die leisen Stufen (1 und 2, soweit gewählt) alle 15 Minuten, nie die Push-Aktion mit Ton.
  Ist die Frist kürzer, wird früher wiederholt (Abstand = die Hälfte der Frist, nie unter 30 Sekunden). Der feste "zweite Versuch am nächsten Tag" aus dem ersten Entwurf
  entfällt. Ist nur Stufe 3 gewählt, gibt es keine automatische Wiederholung.
- **Stufen einzeln wählbar** (Schalter je Stufe, links vor dem Text): zum Beispiel Stufe 1 aus und nur 2 und 3. **Mindestens eine Stufe bleibt an** (der Server lehnt
  eine leere Wahl ab). Nur Stufe 3 allein heisst, dass bei jeder Prüfung jemand bestätigen muss; das steht als Hinweis im Formular.
- **Folge eines Ausfalls = Befund des Selbsttests,** also genau wie jeder andere negative Befund: Statuskachel, Selbsttest-Fenster und Entität, Meldung "Selbsttest" an die
  Wartungs-Empfänger, **und die HealthCheck-Dienste melden den Fehler** (Fehler-Adresse, solange der Befund besteht; das ist die bestehende Regel "solange der Selbsttest
  Probleme hat"). Ein Test dafür kommt mit dem Bau (Befund vorhanden: der HealthCheck meldet "Fehler"; Befund weg: wieder Lebenszeichen). Verschwindet der Befund, sobald das
  Gerät wieder bestätigt.
- **Zustände im Panel:** bestätigt (grün, mit Stufe), nicht bestätigt (orange, "Frist bis 13:00"), ausgefallen (rot), nicht prüfbar (grau gestreift).

## Ablauf-Text im Formular (Bilder `5c`, `5d`, `5e`)

Unter den Schaltern der Stufen steht eine Zeile **"So läuft es ab"**, die sich mit der Wahl ergänzt: sie nennt nur die gewählten Stufen in ihrer Reihenfolge mit ihren Wartezeiten
(1 Minute, 3 Minuten, 30 Minuten), die Frist, die Wiederholung (nur wenn Stufe 1 oder 2 an ist) und den Satz zur Push-Aktion (nur wenn Stufe 3 an ist). Eine abgeschaltete Stufe
erscheint gedimmt mit "(aus)". Ist nur Stufe 3 gewählt, kommt eine orange Warnung dazu: bei jeder Prüfung muss jemand bestätigen. Die Zeile berechnet das Panel selbst aus den
Einstellungen; das Mockup zeigt drei Zustände (alle Stufen, ohne Stufe 1, nur Stufe 3).

## Umgesetzt in 1.102.0 (Abweichungen vom Mockup)

- **Frist und Wiederholung sind frei einstellbar** (Entscheid des Nutzers, 2026-11-29): "Ausfall gilt nach" (Zahl und Einheit, 1 Minute bis 14 Tage, Standard 3 Stunden)
  und "Wiederholen alle" (leer = automatisch, 15 Minuten oder bei kurzer Frist früher; Zahl mit Einheit; 0 = nie). Der "zweite Versuch am nächsten Tag" entfällt. Die festen
  Wartezeiten der Stufen (1, 3, 30 Minuten) werden auf die Restfrist gekürzt.
- **Stufe 2 ist keine stille Nachricht**, sondern eine sichtbare Meldung (nur Stufe 1 ist unsichtbar). Die Adresse des Bildes trägt einen Code je Prüfung (kein Webhook).
- **Formular kurz gehalten:** Schalter, Rhythmus/Wochentag/Uhrzeit, drei Stufen mit je einer Kurzzeile, Frist, Wiederholung; die Erklärung steht im Handbuch.
- Nicht geprüft: Stufe 3, die leise Form von Stufe 2 und Android (im Handbuch vermerkt).
