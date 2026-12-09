# Reiter im Kopf (Mockup v1)

Frage des Nutzers (2026-12-09, mit Bildschirmfotos vom iPhone): Lässt sich die Leiste oben mit dem Menüknopf für die drei Hauptreiter nutzen? Beim
Scrollen sollen "Übersicht", "Protokoll" und "Konfig." verkleinert hineingesogen werden und dort kleben, damit man auch weit unten wechseln kann.

Machbar: Die Leiste (`.ag-menubar`, 44 px) gehört seit 2.0.0 dem Panel, nicht Home Assistant. Sie erscheint nur, wo Home Assistant den Menüknopf
zeigt (Handy, Computer mit ausgeblendeter Seitenleiste), nie im Kioskmodus. Dort bleiben die Reiter wie heute.

Bewegliches Mockup: `src/index.html` (scrollen, Reiter antippen, "Vorführen").

- **A · Einsaugen (empfohlen):** die Reiter folgen dem Scrollen Pixel für Pixel, schrumpfen, das Symbol wandert neben den Text, am Ende ein kurzes Nachfedern.
- **B · Einblenden:** die grossen Reiter scrollen weg wie heute, danach gleiten kleine Reiter in die Leiste.

Bilder (Variante A, dunkel, 390 × 844): `a-oben.png`, `a-uebergang.png`, `a-eingesogen.png`, `a-protokoll-unten.png` (nach einem Wechsel weit unten).
Erfundene Daten.
