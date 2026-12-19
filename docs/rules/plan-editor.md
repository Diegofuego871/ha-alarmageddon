# Regeln: Plan-Editor

Ausgelagert aus `CLAUDE.md` (Review 2026-12-14, DOCS-1), Wortlaut unverändert. Vor Arbeit an diesem Thema ganz lesen; die Vorgaben im Kern
(`CLAUDE.md`) gelten daneben. `tests/test_rules_complete.py` prüft, dass keine Regel aus `CLAUDE.md` verloren geht.

## Aus "Sicherheitsregeln (Alarmageddon)"

- Leisten des Plan-Editors (seit 1.164.0, Wünsche des Nutzers 2026-12-06): am Handy tragen die Werkzeuge ihren Namen, gestapelt (`ag-pl-stack`), seit 1.164.1 auch
  am Computer (Leiste `.ag-pl-rail`, Name unter dem Symbol, alle gleich breit, Spalte `auto`); unter 1200 px (`compact`) stehen auch die Reiter der Seitenleiste gestapelt
  (sonst wurden die Namen abgeschnitten); "Stockwerk hinzufügen" ist der
  letzte Knopf der Stockwerk-Leiste (Variante C des Mockups `stockwerk-plus-v1`: Trennstrich, Kreis in der Akzentfarbe mit weissem Plus, `.ag-pl-add`, `data-seg-skip`, nie die
  Kapsel; die Stockwerke bleiben gleich breit), nie wieder ein gestrichelter Knopf. Suiten `planlayout-e2e.mjs`, `tabicons-e2e.mjs`. **"Stockwerke verwalten"** (seit 1.167.0, Mockup
  `stockwerke-knopf-v1`, Variante B, Entscheid des Nutzers 2026-12-07) ist ein eckiger Knopf `.ag-toolbtn.ag-pl-floorsbtn` mit dem Symbol `layers` (wie der Titel seines Fensters)
  und Text (am Handy `plFloorsTitle`), nie wieder ein zweiter Stift im Editor (mit dem Stift kommt man hinein); die Ebenen-Kachel vor der Leiste gibt es im Editor nicht mehr;
  passt er am Handy nicht neben die Leiste, steht er in einer eigenen Zeile, der Text wird nie gekürzt. Suite `toolbtn-e2e.mjs`. **"Plan bearbeiten"** (seit 1.168.0, Mockup
  `plan-bearbeiten-knopf-v1`, Entscheid des Nutzers 2026-12-07: A am Computer, B am Handy) steht unten rechts in der Karte des Plans (seit 1.185.0 in der Zeile `.ag-pl-ctl` unter dem Plan, `plan.js`, `.ag-pl-editbtn`, siehe "Steuerung unter dem Plan" in `docs/rules/design.md`; bis 1.184.x
  `.ag-pl-cardfoot`, `.ag-pl-editrow`; nie `.ag-pl-foot`, das ist die Fusszeile des Editors), eckig mit Text: am Computer rechts neben der Legende, am Handy in einer eigenen Zeile
  mit Trennlinie (seit 1.183.0 halb so breit und rechtsbündig, Wunsch des Nutzers 2026-12-08: "den Button nur bis zur Mitte, rechtsbündig"; bis 1.182.x über die ganze Breite). **Oben rechts in der Karte steht nur das Schloss**; neben den Stockwerken steht seit 1.185.0 kein Knopf mehr (die Diskette steht unter dem Plan); dort nie wieder ein weiterer Knopf. Suite
  `planview-e2e.mjs`.
- Werkzeuge und Formen im Plan-Editor (seit 1.166.0, Wünsche und Entscheide des Nutzers 2026-12-06, Mockups `werkzeuge-plan-v1` bis `-v4`, Variante B mit M2): **drei
  Werkzeuge** "Verschieben", "Platzieren", "Zeichnen" (`data-tool` `select`, `sensor`, `draw`; intern zeichnet `this.tool` weiter mit `rect` oder `poly`, `drawShape` merkt die
  letzte Form). **Die zweite Leiste erscheint nur, wenn sie gebraucht wird** (beim Zeichnen die Form, bei einer mit "Verschieben" gewählten Form die Art des Bearbeitens),
  beide Wahlen heissen "Rechteck | Freie Form" (nie "Vieleck"); am Handy linksbündig unter der Hauptleiste mit eigenem Abstand, nie an ihr klebend (`.ag-pl-toolbar`,
  `.ag-pl-subbar`; nie `.ag-pl-sub`, das ist der Hinweistext), am Computer eingerückt unter ihrem Werkzeug (`.ag-pl-railsub`). **Jede Form lässt sich als Rechteck oder als freie
  Form bearbeiten** (`_editMode`, Umschalter `data-pe="shape-mode"`, gemerkt nur für die gewählte Form in `modeFor`, nie gespeichert): Rechteck = gestrichelter Rahmen um die
  ganze Form mit acht eckigen Griffen (`data-pe-frame`, `_scaleRoom`: alle Punkte und ein manueller Name im selben Verhältnis, Kanten parallel, nie über den Plan, nie
  schmaler als `FRAME_MIN`, nie umgeklappt; **die Sensoren bleiben an ihrem Platz** (Entscheid des Nutzers 2026-12-07, "A": nie mitwandern wie bei "Neu zeichnen", gleich wie
  beim Verschieben der Form und beim Ziehen einer Ecke; nur "Neu zeichnen" nimmt die Sensoren der Zone mit, so belassen nach Entscheid des Nutzers 2026-12-07), `_adoptInto` beim Loslassen; ein Rückgängig-Schritt je Geste; das Steuerkreuz zieht einen gewählten Griff),
  freie Form = Ecken und Plus wie bisher (das Plus ist gezeichnet, nie ein Schriftzeichen: "+" sitzt je nach Schrift neben der Mitte, seit 1.168.1). Das Zeichnen schliesst der Knopf mit Diskette ab: "Anlegen" bei einer neuen Form, "Übernehmen" bei "Neu zeichnen" (seit 1.168.1, Wunsch des Nutzers 2026-12-07; nie wieder "Fertig" mit Haken). **Jede gewählte Form beginnt als Rechteck** (seit 1.169.0, Wunsch des Nutzers 2026-12-07: verschieben und grösser ziehen ist viel häufiger; `_editMode`), "Freie Form" gilt nur, solange dieselbe Form gewählt bleibt (`modeFor` fällt beim Abwählen oder Wechsel weg). `room.shape` (`plans.ROOM_SHAPES`: "rect", "free"; gesetzt beim Zeichnen und bei "Neu zeichnen", sonst nie ein
  freier Wert) bestimmt nur noch, womit "Neu zeichnen" beginnt; ohne Angabe (Pläne bis 1.165.x) gilt ein gerades Viereck als Rechteck (`_shapeOf`, `axisRect`), nichts wird umgerechnet. Tests `tests/test_plans.py -k
  "shape_a_room_was_drawn or unknown_room_shape"`, Zeilen "Plan 1.166.0" in `scripts/mutation_check.py`, Suite `planshape-e2e.mjs`. Am Computer stehen
  der Hinweis "Strg + Mausrad" und die Zoomleiste in einer umbrechenden Zeile (`.ag-pl-vpbar`) **unter der Fläche, nie auf dem Plan** (seit 1.168.1, Meldung des Nutzers 2026-12-07: sie deckten Griffe und die Grösse ab; `.ag-pl-vpcol`): passt beides nicht, rückt der Hinweis darüber, nie überdecken (dieselbe Suite). "Platzieren" holt den Reiter "Sensoren" nach vorn (`_sensorsTab`, seit 1.168.1).
- Hilfslinien beim Ziehen (seit 1.183.0, `planedit._guided`, `_guidesSvg`; Wunsch und Entscheid des Nutzers 2026-12-08, Mockup `hilfslinien-v1`, Variante B, "so wie in
  PowerPoint", "das gleich auch bei anderen Elementen wie wenn man den Raumnamen manuell platziert"): zieht man einen Sensor oder einen frei gesetzten Namen (`label`
  "manual") nahe (`GUIDE_PX` Bildschirmpunkte, bei jedem Zoom gleich) an die Flucht der Mitte eines anderen Sensors oder angezeigten Namens dieses Stockwerks, rastet er
  waagrecht und senkrecht je für sich dort ein; gerechnet in der Lage, wie man sie sieht (`tfMap`, auch gedreht), das Raster gilt für die Richtung ohne Flucht; die
  Linie läuft gestrichelt in der Akzentfarbe über den ganzen Plan (`.ag-pl-guide`, in der Ebene über die Umkehrung von `tf` gezeichnet), Sensoren in der Flucht tragen
  `.guided`. **Nur während des Ziehens** (`guideLines` fällt in `onPointerEnd` weg), nie gespeichert; Schalter "Hilfslinien" (`data-pe="guides"`, direkt nach "Raster",
  Standard an, nur im Speicher wie das Raster), am Computer Alt beim Ziehen ohne; Steuerkreuz und Pfeiltasten rasten nie ein. Ecken von Formen rasten (noch) nicht ein.
  Suite `planguides-e2e.mjs`; wer eine weitere ziehbare Sache dazunimmt, ruft `_guided` und ergänzt die Suite.
- Filter der Sensorliste im Plan-Editor und im Fenster eines Bereichs oder einer Zone (seit 1.173.0, Mockup `plan-sensorfilter-v1`, Variante A, Entscheid des Nutzers
  2026-12-07): zwei Fragen, zwei Bedienelemente. "Wo?" ist eine Reiterleiste mit Zahl je Reiter (`planedit._placeBar`, `.ag-pl-place`; seit 1.181.1 steht die Zahl als Pille oben rechts im Reiter, Symbol und Text mittig untereinander, Mockup `reiter-zahl-v1`, Variante A, Entscheid des Nutzers 2026-12-08, Suite `plfilter-e2e.mjs` prüft die Lage; Liste `pltray` "Nicht platziert /
  Platziert / Alle", Fenster `plroomf` "In der Zone"/"Im Bereich" / "Nicht platziert" / "Alle"), "welche Art?" sind Pillen mit "Alle Arten" vorne, je mit Zahl (`_kindsHtml`), darunter
  "N von M Sensoren" mit "Art zurücksetzen" (`.ag-pl-shown`). Die Zahl eines Reiters zählt mit der Suche über alle Arten, die Zahl einer Art nur im gewählten Reiter; Arten ohne
  Treffer fallen weg, die gewählte bleibt. **Nie wieder Filter verschiedener Fragen als gleich aussehende Pillen in einer Reihe.** Das Symbol bleibt direktes Kind des Reiters
  (Raster), der Text liegt über einer unsichtbaren fetten Form (`data-t`): die Leiste springt nie in der Höhe. Ein angekreuzter Sensor im Fenster zeichnet nur die Filter neu, nie
  die Zeilen (`_renderRoomList(false)`). Suite `plfilter-e2e.mjs` prüft jede Zahl gegen die Zeilen. **Suche in "Bereiche und Zonen"** (seit 1.176.0, Wunsch des
  Nutzers 2026-12-08: "gleich wie bei den Sensoren"): `searchField` `room-search` über der Liste der Seitenleiste (`_roomListRows`, Teil `roomlist`; nie
  `_roomRows`/`roomrows`, das gehört dem Fenster der Form), gesucht in Name und Art, beim Tippen nur Zahl und Zeilen neu (`renderRooms`), Zahl im Titel "N von M"
  (`plOf`). Suite `plroomsearch-e2e.mjs`.
- Ausgeschlossene Sensoren einer Form (seit 1.174.0, Frage und Entscheide des Nutzers 2026-12-08, Mockups `zone-ausschluss-v1` Variante A und `-v2` Variante A1): `room.out` ist
  die Liste der Sensoren, die in der Form liegen, aber von Hand abgewählt wurden. **Eine Form nimmt einen ausgeschlossenen Sensor nie von selbst wieder auf:** weder beim
  Verschieben, Vergrössern, Ziehen einer Ecke oder "Neu zeichnen" (`planedit._adoptInto`) noch, wenn man den Sensor selbst in ihr zieht (`_adopt`; Entscheid "bleibt draussen").
  Ausgeschlossen wird im Fenster der Form: was beim Übernehmen in der Form liegt und nicht angekreuzt ist (`roomOk`, `insideOf`, `_formPts`); die Zeile trägt die Marke
  `.ag-pl-outpill`, über der Liste steht `.ag-pl-outinfo`. Zurück nur von Hand: Ankreuzen im Fenster oder der runde Plus-Knopf in der Seitenleiste der gewählten Form (`_outHtml`,
  `data-pe="room-readd"`, ein Rückgängig-Schritt, Meldung). Auf dem Plan tragen sie einen gestrichelten Ring, solange die Form gewählt ist (`markCls` "out"). **Liegt ein
  ausgeschlossener Sensor nicht mehr in der Form (verkleinert, verschoben, vom Plan entfernt), fällt er aus der Liste** (Panel `pruneOut`, `dropOut`; Server
  `plans.validate_floors` mit `_in_poly`, Panel und Server rechnen gleich); kommt er später wieder hinein, nimmt die Form ihn auf. Server: nur Kennungen von Sensoren, jede einmal,
  höchstens `MAX_PLAN_ROOM_SENSORS`, nie einer, der zur Form gehört; ohne Eintrag fehlt das Feld (ältere Pläne unverändert); `only_sensors` nimmt fremde heraus; im Backup und im
  Abbild einer Aufzeichnung als Teil des Plans. Tests `tests/test_plans.py -k "excluded"`, Zeilen "Plan 1.174.0" in `scripts/mutation_check.py`, Suite `planout-e2e.mjs`.
  **Knöpfe der gewählten Form und des gewählten Sensors** (`planedit._act`, `.ag-pl-acts`): gleich breit in zwei Spalten, am Handy mit kurzen Texten (der lange als `title` und
  `aria-label`), nie ein Knopf nur so breit wie sein Text; ein weiterer Knopf dort nutzt `_act`.
- Automatisch ausrichten (seit 1.175.0, `panel/planalign.js`, Wunsch des Nutzers 2026-12-08: "die Linien von Räumen/Zonen automatisch den naheliegenden Linien auf dem Plan
  ausrichten ... eine Wand, die länger parallel mit der Linie verläuft ... inkl. schräger Wände"): Knopf "Auto-Ausrichten" (`data-pe="room-align"`, Symbol `alignWall` seit 1.176.0, Mockup `symbol-ausrichten-v1`, Variante C, Entscheid des Nutzers 2026-12-08; bis 1.175.0 `magnet`, am Handy
  "Ausrichten") in der Karte der gewählten Form. **Gerechnet wird nur im Browser** (`grayOf` liest die blob-Adresse des Planbilds in eine Zeichenfläche; der Server dekodiert
  weiterhin nie ein Bild, nichts geht dafür an den Server). `alignShape` sucht je Kante im Streifen ±`ALIGN.RADIUS` (20 Planeinheiten) jede Lage (Versatz am Anfang und am Ende,
  also auch gedreht: schräge Wände) und zählt, auf welchem Anteil der Kante ein Helligkeitssprung liegt; **nur ab `MIN_COVER` (60 %) wird gezogen** (Tür stört nicht, grosse
  Öffnung, Durchgang und Möbel ziehen nichts), Kanten unter `MIN_LEN` werden nicht gesucht, parallel hat Vorrang vor gedreht (`TILT_GAIN`), die nächste starke Linie gewinnt
  (`NEAR_BEST`), ein dünner Strich zieht in seine Mitte (`THIN`), eine Ausgleichsgerade verfeinert, fast gerade Kanten werden genau gerade (`STRAIGHT`). Neue Ecken sind die
  Schnittpunkte; **keine Ecke springt weiter als 2,5 × `RADIUS`, das Ergebnis ist immer eine saubere Form mit gleich vielen Ecken, sonst bleibt alles** (`pts: null`). **Nie
  still korrigieren:** das Ergebnis ist ein Vorschlag (`planedit.align`, gestrichelt `[data-pe-align]`, keine Griffe), übernommen erst mit "Übernehmen" (`_alignApply`, ein
  Rückgängig-Schritt, Sensoren bleiben, `_adoptInto` nimmt auf, was neu darin liegt, nie Ausgeschlossene), "Verwerfen" oder ein Griff auf die Fläche verwirft ihn, ebenso jede
  Änderung der Form (`_alignFor` vergleicht `base`). Am Handy stehen die beiden Knöpfe direkt unter dem Plan (`_alignBarHtml`, `.ag-pl-alignbar`), die Karte trägt dort nur den
  Hinweis. Ohne Planbild ist der Knopf gesperrt und nennt den Grund. Suite `planalign-e2e.mjs`: der Kern an nachgebauten Plänen (ohne Browser, direkt importiert) und der Ablauf im
  Editor; wer die Regeln von `ALIGN` ändert, ergänzt dort einen Fall. Nicht geprüft: Fotos und Handskizzen (CHANGELOG und Handbuch sagen es). **Seit 1.176.0
  (Bild des Nutzers 2026-12-08: dünne hellgraue Striche, die untere Kante blieb schief):** quer zur Kante wird in Vierteln einer Einheit gemessen (`SUB`; je ganzer
  Einheit nur einmal gemessen fiel ein Strich von einem Bildpunkt zwischen zwei Messpunkte), entlang der Kante über drei Messpunkte gemittelt und je Einheit der
  stärkste Wert des über eine Einheit geglätteten Sprungs gezählt (nie der stärkste einzelne Viertelwert: Rauschen hob schwache Möbel über die Schwelle); die
  Lage eines Sprungs ist der Schwerpunkt seiner Viertel (eine scharfe Kante springt über zwei Einheiten gleich stark); `grayOf` rechnet in der Auflösung des
  Planbilds (`MAX_PIXELS`). Freie Form: `sidesOf` fasst Kanten, die weniger als `CHAIN_TURN` Grad abbiegen und deren Punkte höchstens `CHAIN_DEV` neben der
  Sehne liegen, zu einer Seite zusammen; findet die Seite eine Linie, rücken die Punkte dazwischen senkrecht darauf, sonst wird jede Kante für sich gesucht.
  Tests im Teil 1 der Suite (`stairs` mit Kantenglättung, freie Formen, `sidesOf`). **Seit 1.177.0 (Bild und Frage des Nutzers 2026-12-08: "können wir uns
  auch an anderen Zonen Linien orientieren?"; die grauen Linien auf seinem Bild waren die Umrisse anderer Zonen, nicht das Planbild):** die Kanten der anderen
  Formen des Stockwerks sind Führungen (`planedit._alignGuides`, `guideFit`: im Streifen ±`RADIUS`, höchstens `GUIDE_ANGLE` schräg, Abdeckung ab `MIN_COVER`,
  mehrere Kanten auf derselben Geraden zählen zusammen); die Kante kommt genau auf ihre Gerade (nie gerade gezogen), eine Linie des Bildes gewinnt nur, wenn sie
  mehr als `GUIDE_PREFER` näher liegt. Ausrichten geht ohne Planbild, sobald eine andere Form da ist (`_alignable`). Eine Seite ohne Linie, die höchstens
  `STRAIGHTEN` Grad von waagrecht oder senkrecht abweicht, wird gerade gerichtet (`straightLine`, durch die Mitte; Ergebnis `straightened`, Texte
  `plAlignHintStraight`, `plAlignSumStraight`); eine Seite mit Linie folgt nur der Linie.
- Räume erkennen (seit 1.180.0, `panel/planrooms.js`; Wunsch und Entscheide des Nutzers 2026-12-08, Mockup `raeume-erkennen-v1`, Variante A, mit der Bedingung "auch im
  Nachhinein noch möglich, wenn man bereits einen Raum eingezeichnet hat"): Knopf "Räume erkennen" (`data-pe="rooms-detect"`, Symbol `roomsFind`) in der Karte "Bereiche und
  Zonen", in der leeren Liste mit Erklärung, sonst unter der Liste; ohne Planbild gesperrt mit Grund. **Gerechnet wird nur im Browser** (`planalign.grayOf`, `detectRooms`),
  der Server dekodiert nie ein Bild. Das Ergebnis ist ein Vorschlag (`planedit.found`: gestrichelt `[data-pe-found]`, Nummern `.ag-pl-fnum` als Knöpfe, Karte
  `[data-pe-found-card]` mit Zeilen zum Ankreuzen, am Handy die Knöpfe direkt unter dem Plan `.ag-pl-foundbar`), angelegt erst mit "N übernehmen" (`_foundApply`, ein
  Rückgängig-Schritt) als Zonen "Raum N" (`plRoomN`: jeder Vorschlag behält die Nummer vom Plan, Nummern vergebener Zonen fallen aus, Grenze `limits.rooms`), `shape`
  "rect" oder "free", Sensoren über `_adoptInto`. **Schon Gezeichnetes wird nie verändert und nie noch einmal vorgeschlagen** (`taken`: ein Raum, der zur Hälfte in einer
  Form liegt, gilt als gezeichnet; `skipped` nennt die Zahl); eine Änderung an einer Form, ein anderes Stockwerk oder ein anderes Bild verwirft die Vorschläge (`_foundFor`).
  Kern: Wandraster, bei dicken Wänden dünne Striche weg (lange gerade bleiben, `LONG`), Lücken in einer Wand schliessen (`closeGaps`, `GAP`, nie über eine Wand, die quer
  durch die Lücke geht), Becken mit Engstellen, gerade Kanten in die Mitte einer Innenwand und durch eine Aussenwand (`toWallMiddle`). **Türen (seit 2.1.3, Bildschirmfotos des Nutzers 2026-12-10: Schwenkfläche als Raum oder Keil):** `findDoors` prüft an jeder Wandlücke (mindestens eine Seite ein langes
  Wandstück; nur eine Seite lang = Tür in der Ecke, dann nur mit Flügel) einen Viertelkreis mit der Breite der Lücke an einer Laibung (Doppeltür: zwei halbe), dünn
  (`DOOR_HITS`, `DOOR_EMPTY`, Ring r ± 3 leer, `DOOR_MIN`), je Tür nur der beste Kandidat; `clearDoors` nimmt Bogen und Flügel aus dem Raster (nie die Wand, nie eine
  lange Linie auf der Schwenkseite), `shutDoors` schliesst die Lücke (nur so tief, wie die Laibung Wand ist). `wallGrid` liefert `doors` (Laibung, `u`, `n`, `r` in
  Planeinheiten), Grundlage für ein späteres 3D-Modell. Wanddicke nach Fläche gewichtet (`thickness`), lange dünne Linien bleiben nur an einer dicken Wand
  (`thinOut`: ein Möbelstück ist kein Raum). Testpläne `lineArcs`, `userDoors`. Wer die Regeln in `ROOMS` ändert,
  ergänzt einen Fall in `tests/panel/roomplans.mjs` und der Suite `plrooms-e2e.mjs`. Nicht geprüft: Fotos, Scans, Handskizzen (CHANGELOG und Handbuch sagen es).
- Zuschnitt des Planbilds (seit 2.13.0, Wunsch und Entscheide des Nutzers 2026-12-12: "A", Empfehlungen zu Sensoren ausserhalb und 3D angenommen): `floor.crop`
  [x0, y0, x1, y1] auf dem Bild, nur mit Bild, Regeln wie `model.crop` (`plans._floor_crop`, `_model_crop`, ganzer Plan nie gespeichert). **Der Zuschnitt des Planbilds ist
  führend:** `model.crop` liegt immer darin (`plans.fit_model_crop`, Panel `planedit._normCrop`, Nachbau gleich; begrenzen, nie ablehnen), ohne eigenen nimmt das Modell ihn
  (`PlanUi.crop3d`, im Fenster `_outer`/`_crop`). **Ansicht** (Übersicht, Dashboard-Karte): der Rahmen ist das Rechteck, das den Zuschnitt auf der Fläche umschliesst
  (`PlanUi.cropBox`, `viewH`, `toView`); `stageHtml` vergrössert und verschiebt nur die Ebene (`data-pl-crop`), alle Koordinaten der Fläche bleiben; Sensoren ausserhalb fehlen.
  **Nie im Editor** (ganzer Plan, ausserhalb `.ag-pl-cropdim`) **und nie in der Wiedergabe** (kein Sensor des Alarms darf fehlen). Gemerkte Ansichten beziehen sich auf den
  Rahmen: `viewSig` trägt den Zuschnitt, `_normCrop` löscht `floor.view`; der Editor rechnet seinen Ausschnitt um (`PlanUi.viewFromCrop`, `viewToCrop`). Werkzeug "Zuschneiden"
  im Kapitel "Planbild" (`data-pe="crop-tool"`, `this.cropping`): jeder Druck auf die Fläche gehört dem Rahmen (Griffe nach Abstand zu den echten Griffen, auch knapp
  ausserhalb), ein Rückgängig-Schritt je Geste, Hinweis `.ag-pl-cropout` für Sensoren ausserhalb; ein anderes Planbild nimmt beide Zuschnitte weg. Tests
  `tests/test_plans.py -k crop`, Zeilen "Plan 2.13.0" in `scripts/mutation_check.py`, Suite `plcrop-e2e.mjs`.
- Fenster "Stockwerke" und Planbild (seit 1.178.0, Meldungen und Wunsch des Nutzers 2026-12-08): die Liste steht in der Reihenfolge der Leiste der Stockwerke
  (`draft.floors`, oberste Zeile = ganz links; bis 1.177.0 umgekehrt "wie im Haus"), "nach oben" = eine Stelle nach links. Der Greifer (`data-pe="floor-grip"`,
  nur am Computer) zieht wie die Spalten im Fenster "Ansicht" (`_floorGrab`, `_floorPlace`, `_floorDrop`: nichts wird während des Ziehens neu gezeichnet, nur die
  Linie `.ag-col-drop` wandert, die Reihenfolge ändert beim Loslassen als ein Rückgängig-Schritt, `pointercancel` ändert nichts; Pfeiltasten am Greifer). Ein
  Planbild lässt sich in die Fläche `.ag-pl-drop` des Stockwerk-Fensters ziehen (`_dropInit`: Zuhörer einmal am Fenster `#ag-plfloor`; jede gezogene Datei im
  Fenster wird abgefangen, sonst öffnet der Browser sie und verlässt Home Assistant; genommen wird nur auf der Fläche und nur die erste Datei, geprüft wie bei
  "Bild wählen" über `pickImage`); ein Klick auf die Fläche öffnet die Dateiwahl. Suiten `plan-e2e.mjs`, `pldrop-e2e.mjs`. **SVG (seit 1.179.0, Wunsch des Nutzers
  2026-12-08: "gestochen scharf"):** `prepareImage` rastert ein SVG mit `SVG_SIDES` (4096, 3200, 2400 an der langen Seite, nie über `MAX_PIXELS` = `MAX_PLAN_PIXELS`)
  als PNG (`svgImage`), JPEG erst, wenn kein PNG unter `MAX_BYTES` bleibt; Rasterbilder bleiben bei `MAX_SIDE` 2400 (Vergrössern macht sie nicht schärfer).
- Zoom des Plan-Editors als Zahl (seit 1.133.0, Wunsch des Nutzers 2026-12-04): die Prozentzahl ist ein Feld (`data-pe="zoom-value"`, `planedit._zoomTo`: ganze Prozent, begrenzt auf `ZOOM_MIN` bis `ZOOM_MAX`, keine Zahl lässt den Zoom; Enter gibt den Fokus ab, beim Tippen überschreibt `_applyView` das Feld nie), + und − gehen zur nächsten Stufe von `ZOOM_STEP` (10 Prozentpunkte, nie wieder 25 %). **Sensoren auf mittelgrossen Anzeigen:** bis 1366 px Breite und nicht `narrow` gilt `--pl-ds: .8` (Sensoren, Messwerte, Namen; multipliziert mit `--pl-mz`). Suite `planlayout-e2e.mjs`.
- **Räume erkennen: Inseln, blasse Striche, Blattrahmen (seit 2.36.1, "Ja gerne" des Nutzers 2026-12-19 zu den gemessenen Schwächen; Vorher und Nachher `docs/mockups/erkennung-v2/zonen-vorher-nachher.png`):** `detectRooms` rechnet auf `planrooms.roomGrid` (nie auf `wallGrid` allein). **`wallGrid(img, W, H, o, zones)`: ohne `zones` rechnet es Bit für Bit wie bisher**, denn das 3D-Modell liest dieses Raster und seine alte Erkennung ist mit Fingerabdrücken festgehalten (Suite `plan3d-e2e`, `OLD`); jede Verbesserung für die Räume gehört hinter `zones` oder in `roomGrid`/`detectRooms`. Mit `zones`: je Zelle der Anteil dunkler Bildpunkte (`ink`); der Kern einer dicken Wand ist auch dunkel gefüllt (`SOLID`, drei Zellen in einer Reihe waagrecht oder senkrecht: ein unscharfer dünner Strich und der schräge Strich einer Schraffur sind es nie); bei den langen dünnen Linien zählt nur die Länge des Strichs selbst (nie die Dicke der Wand, an der er hängt), und Zellen in einer blassen Fläche (Block von 4 × 4 dünnen Zellen) sind keine Linie. `roomGrid` nimmt danach Inseln weg (`dropIslands`: ein Wandstück, das nirgends an den Aussenraum grenzt und höchstens `ISLAND` des Plans gross ist: Treppe aus Strichen, Tisch, Brüstung; ein Haus in einem Blattrahmen ist grösser und bleibt). `detectRooms`: ein Becken, dessen Löcher grösser sind als es selbst (`HOLE`), ist kein Raum (der Streifen zwischen Blattrahmen und Haus); als "mittlerer Raum" für die Türtaschen (`PEAK_SHARE`) gilt bei gerader Zahl der untere der beiden mittleren. **An geraden, sauberen Plänen ändert sich keine Form** (Fingerabdruck von vor 2.36.1 in der Suite). Testpläne `stairLines`, `scanned`, `architect`, `turned`, `framed`, `islands`; Suite `plrooms-e2e.mjs` Teil 1. Gegenproben 2026-12-19 (je eine Zeile geändert, Teil 1 schlägt fehl): Inseln bleiben; Inseln ohne Grenze der Grösse; dick ohne Tinte; Tinte nur in der Zelle selbst; Strichlänge mit Wanddicke; blasse Fläche als Linien; Streifen ums Haus bleibt Raum; oberer mittlerer Raum; Räume ohne `zones`. Offen: ein Flur als Ring um einen grossen Kern (grösser als `ISLAND`, Löcher grösser als der Flur) wird nicht vorgeschlagen (vorher fielen dafür die Räume im Kern weg); die Erkennung des 3D-Modells nutzt `zones` nicht (auch nicht `det` 2); Bilder ab etwa 1° Schieflage ergeben weiter Rechtecke, die nicht genau auf den Wänden liegen; Fotos und Handskizzen bleiben ungeprüft.
