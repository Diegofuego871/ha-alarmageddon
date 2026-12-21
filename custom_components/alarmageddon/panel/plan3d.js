// 3D-Modell eines Stockwerks (2.2.0, Wunsch und Entscheide des Nutzers 2026-12-10, Mockup plan-3d-v1). Teil 1 ist ein reiner Rechenkern ohne
// Abhängigkeiten: aus dem Wandraster von planrooms.wallGrid entstehen Wandstücke (Quader), Öffnungen (Tür, Fenster, Durchgang) und der Massstab.
// Teil 2 ist ein eigener kleiner WebGL-Zeichner (keine Bibliothek: three.js wäre über 600 KB für das Panel). Gerechnet und gezeichnet wird nur im
// Browser; der Server dekodiert weiterhin nie ein Bild und speichert nur, was der Nutzer festlegt (plans._floor_model). Das Modell zeigt nur an:
// nie hängt Alarm, Scharfschalten oder eine Meldung daran, ein Fehler darin lässt die 2D-Ansicht stehen.

// Wie auf dem Server (plans.MODEL_*; tests/test_plans.py vergleicht beide Seiten)
export const KINDS = ["door", "window", "pass", "wall", "slide", "garage", "balcony", "windowfull"]; // seit 2.9.0 Schiebetür und Garagentor, seit 2.24.0 Balkontür und Fenster bodentief
export const OP_KINDS = ["door", "window", "pass", "slide", "garage", "balcony", "windowfull", "stairup", "stairdown", "sofa", "sofal", "table", "bed", "dresser", "wardrobe", "sideboard", "desk", "kitchen", "toilet", "basin", "dining", "shower", "bathtub", "fridge", "chair", "tv", "plant", "shelf", "island", "tvset"]; // von Hand gesetzte Öffnung: nie "wall"; Treppen seit 2.22.0, Möbel seit 2.23.0
// Treppe (2.22.0, Wunsch des Nutzers 2026-12-17): gerade, nach oben oder nach unten; wird mit "Öffnung einsetzen" gesetzt, schneidet aber nie eine Wand
export const STAIRS = ["stairup", "stairdown"];
export const isStair = (k) => STAIRS.includes(k);
// Fenster (2.24.0, Wunsch des Nutzers 2026-12-17: "bodentief oder nicht"): "windowfull" ohne Brüstung; Balkontür "balcony": Glastür, dreht auf wie eine Tür
export const isWindow = (k) => k === "window" || k === "windowfull";
// Möbel (2.23.0, Wunsch des Nutzers 2026-12-17): mit "Einsetzen" gesetzt wie eine Öffnung, aber frei im Raum; Grösse und Lage beliebig, nie ein Schnitt
// in eine Wand. Standardgrösse in Metern [entlang x, entlang y] beim Antippen
export const FURNITURE = ["sofa", "sofal", "table", "bed", "dresser", "wardrobe", "sideboard", "desk", "kitchen", "toilet", "basin", "dining", "shower", "bathtub", "fridge", "chair", "tv", "plant", "shelf", "island", "tvset"]; // seit 2.24.0 auch Sideboard, Pult, Küchenzeile, WC, Lavabo, seit 2.25.0 Esstisch mit sechs Stühlen, seit 2.26.0 Dusche und Badewanne, seit 2.27.0 Kühlschrank, seit 2.28.0 Stuhl, seit 2.37.0 Fernseher und Pflanze, seit 2.38.0 Gestell und Kücheninsel, seit 2.39.0 TV-Gerät
export const isFurniture = (k) => FURNITURE.includes(k);
// Kategorien der Möbel (seit 2.30.0, Entscheid des Nutzers 2026-12-17: "dann haben wir etwas Ordnung"): im Fenster eine Reiterleiste über den Möbeln.
// Jedes Möbel steht in genau einer Kategorie (Test Teil 1j)
// Eigene Höhe (2.31.0, Wunsch des Nutzers 2026-12-17: "Bei Schrank, Kommode, Sideboard, Kühlschrank möchte ich die Höhe definieren können"): ein sechster
// Wert in `ops`, cm in PIECE_H (plans.MODEL_FURN_H_KINDS, Nachbau gleich). Ohne ihn die Standardhöhe FURN_H_DEF; nie über die Decke
export const FURN_H = ["wardrobe", "dresser", "sideboard", "fridge", "shelf"];
export const FURN_H_DEF = { wardrobe: 210, dresser: 87, sideboard: 77, fridge: 185, shelf: 180 };
export const FURN_CATS = { living: ["sofa", "sofal", "table", "dining", "chair", "sideboard", "desk", "tv", "tvset", "plant"], sleeping: ["bed", "dresser", "wardrobe", "shelf"], kitchen: ["kitchen", "island", "fridge"], bath: ["toilet", "basin", "shower", "bathtub"] };
export const furnCat = (kind) => Object.keys(FURN_CATS).find((c) => FURN_CATS[c].includes(kind)) || "living";
export const FURN_SIZE = { sofa: [2.0, 0.9], sofal: [2.6, 1.6], table: [1.6, 0.9], bed: [1.6, 2.0], dresser: [1.2, 0.5], wardrobe: [2.0, 0.6], sideboard: [1.8, 0.45], desk: [1.4, 0.7], kitchen: [2.4, 0.6], toilet: [0.4, 0.65], basin: [0.6, 0.45], dining: [1.8, 1.8], shower: [0.9, 0.9], bathtub: [1.7, 0.75], fridge: [0.6, 0.65], chair: [0.45, 0.5], tv: [1.6, 0.45], plant: [0.5, 0.5], shelf: [1.7, 0.5], island: [1.8, 0.9], tvset: [1.2, 0.25] };
// Frei im Raum: schneidet keine Wand, verschiebt sich in beide Richtungen
export const isFree = (k) => isStair(k) || isFurniture(k);
// Was auf einem Möbel stehen kann (2.38.0 Pflanze, 2.39.0 TV-Gerät): steht ihre Mitte auf einem Möbel, stehen sie auf dessen oberster Fläche; sie tragen
// nie einen Punkt in `flips` (der Punkt des Möbels darunter läge in ihnen), ihre Richtung ergibt sich (topBases)
export const TOPPERS = ["plant", "tvset"];
// Geländer der Treppe (2.32.0, Wunsch des Nutzers 2026-12-18: "kein Geländer, Glas, ein normales und Mauer", "auf welchen Seiten"): ein ganzer Wert an
// sechster Stelle der Treppe in `ops` (plans.MODEL_RAIL_MAX, Nachbau gleich): Art in den Bits 0 und 1 (RAIL_TYPES: 0 keins, 1 Stäbe, 2 Glas, 3 Mauer),
// darüber die Seiten als Bits (RAIL_SIDES: links, rechts, Ende, Anfang, gesehen in Gehrichtung vom Anfang zum Ende). Ohne den Wert gilt RAIL_DEFAULT
// (nach unten Stäbe links, rechts und am Ende, wie bis 2.31.x; nach oben keins)
export const RAIL_TYPES = ["none", "bars", "glass", "wall"];
export const RAIL_SIDES = ["left", "right", "end", "start"];
export const RAIL_MAX = 63;
export const RAIL_DEFAULT = { stairdown: 1 + 4 * 7, stairup: 0 };
export const RAIL_SIDES_OF = { stairdown: ["left", "right", "end", "start"], stairup: ["left", "right"] }; // wo ein Geländer sinnvoll ist (oben endet die Treppe auf dem nächsten Stockwerk)
export const railCode = (type, sides) => type + 4 * RAIL_SIDES.reduce((m, s, i) => m + (sides.includes(s) ? 1 << i : 0), 0);
export const railOf = (op) => {
  const code = Number.isInteger(op?.rail) && op.rail >= 0 && op.rail <= RAIL_MAX ? op.rail : RAIL_DEFAULT[op?.kind] ?? 0;
  return { code, type: code & 3, sides: RAIL_SIDES.filter((_, i) => (code >> 2) & (1 << i)) };
};
export const STAIR = { RISE_M: 0.18, MIN_STEPS: 3, MAX_STEPS: 24, WIDTH_M: 1.0 }; // Stufenhöhe, so viele Stufen höchstens, Breite einer neuen Treppe
export const stairSteps = (wallCm) => Math.max(STAIR.MIN_STEPS, Math.min(STAIR.MAX_STEPS, Math.round(wallCm / 100 / STAIR.RISE_M) || STAIR.MIN_STEPS));
// Entfernte Öffnung (2.17.0, Entscheid des Nutzers 2026-12-14 "ganz leer"): an der Stelle steht nichts, weder Wand noch Sturz. Nie ein Reiter der Art,
// nur über "Entfernen"; ein zweiter Tipp holt die erkannte Art zurück. Der Server kennt sie in MODEL_KINDS
export const NONE = "none";
// "Neu erkennen" (2.21.0): diese Felder sind Korrekturen und fallen weg; die übrigen (KEEP_KEYS) sind Einstellungen und bleiben. Zusammen genau
// die Felder, die der Server kennt (plans.MODEL_KEYS, tests/test_plans.py prüft es)
export const FIX_KEYS = ["hide", "kinds", "heights", "walls", "blocks", "links", "thin", "areas", "scale", "ops", "flips", "cuts"];
export const KEEP_KEYS = ["on", "h", "std", "cam", "crop", "det"];
const SET_KINDS = [...KINDS, NONE];
export const OP_MIN = 6; // kleinste Seite einer von Hand gesetzten Öffnung (plans.MODEL_OP_MIN)
export const SCALE_CM = [10, 10000]; // wirkliche Länge der Massstab-Strecke in cm (plans.MODEL_SCALE_CM)
export const SCALE_PLAN_M = [2, 200]; // so breit darf der ganze Plan mit dem Massstab sein (Meter, plans.MODEL_SCALE_PLAN_M)
export const SCALE_MIN = 20; // kürzeste Massstab-Strecke auf dem Bild (plans.MODEL_SCALE_MIN)
export const WALL_H_MIN = 200;
export const WALL_H_MAX = 400;
export const WALL_H_DEFAULT = 250;
export const CAM_RANGE = { a: [-180, 180], t: [15, 89], z: [500, 3000] };
export const CAM_DEFAULT = { a: -30, t: 50, z: 1000 };
export const CAM_PAN = 1000; // so weit darf der Blickpunkt höchstens neben der Mitte liegen (plans.MODEL_CAM_PAN); die Kamera hält ihn ausserdem im Modell
export const PIECE_H = [30, 400]; // eigene Höhe eines Wandstücks, Zugs oder einer gezeichneten Wand in cm (2.3.0, Entscheid des Nutzers 2026-12-10)
export const WALL_T = [2, 200]; // Dicke einer gezeichneten Wand in Planeinheiten (bis 200 seit 2026-12-15, Wunsch des Nutzers: Schränke abdecken; bis dahin 40)
// Block (Entscheid des Nutzers 2026-12-15, "Eigene Höhe, Holzton"): Möbel, Schränke, Holz. Keine Wand: steht mit eigener Höhe (ohne Angabe BLOCK_CM) im
// Raum, keine von Hand gesetzte Öffnung schneidet ihn, er zählt nicht als Wand (Kennzahlen, Hinweise). Gezeichnete Wand: [..., Dicke, cm, "block"];
// erkannte Stücke: Liste blocks wie hide ([x, y], [x, y, 1] = Zug) oder ein Rechteck [x0, y0, x1, y1] (plans.MODEL_BLOCK, MODEL_BLOCK_CM)
export const BLOCK = "block";
export const BLOCK_CM = 90;
const BLOCK_SIDE = "rgb(232, 201, 143)"; // #e8c98f
const BLOCK_TOP = "rgb(201, 164, 106)";
// Treppe (2.22.0): seit 2.29.0 Holztritte (oben) mit hellen Setzstufen (Seiten); Stufen müssen sich von Wänden und Blöcken unterscheiden
const STAIR_SIDE = "rgb(236, 232, 224)";
const STAIR_TOP = "rgb(196, 152, 98)";
// Stoff von Sofa und Bett (2.23.0): kühles Grau, wie auf der Karte (plan3dedit MAP_COL.fabric)
const FABRIC_SIDE = "rgb(142, 154, 176)";
const FABRIC_TOP = "rgb(176, 186, 204)";
// Keramik von WC und Lavabo (2.24.0): fast weiss
const CERAMIC_SIDE = "rgb(232, 236, 241)";
const CERAMIC_TOP = "rgb(250, 251, 252)";
// Materialien der Möbel, Rahmen und Geländer (seit 2.29.0, Wunsch des Nutzers 2026-12-17: "viel schöner", "mit mehr Liebe"): [Seiten, oben]. Teile aus
// diesen Arten zeichnet Scene3D mit der Farbe je Ecke in einem einzigen Aufruf, ohne Kanten und ohne Durchsicht (sie sind niedrig und klein); im Boden
// werfen sie keinen eigenen Schatten, dafür liefert jedes Möbel einen weichen Schatten (Art "shadow")
export const MATS = {
  oak: ["rgb(208, 168, 116)", "rgb(224, 190, 140)"], // Eiche
  pine: ["rgb(226, 200, 152)", "rgb(240, 218, 174)"], // Kiefer, unbehandelt (Gestell, 2.38.0): heller und gelber als Eiche
  walnut: ["rgb(112, 80, 56)", "rgb(132, 96, 68)"], // Nussbaum (Füsse, Beine)
  white: ["rgb(234, 234, 230)", "rgb(246, 246, 243)"], // Korpus in weissem Lack
  front: ["rgb(246, 245, 241)", "rgb(252, 251, 248)"], // Fronten, heller als der Korpus
  fabric: ["rgb(116, 130, 156)", "rgb(140, 155, 180)"], // Polster (Rahmen von Sofa, Kopfteil)
  cushion: ["rgb(134, 149, 174)", "rgb(166, 180, 203)"], // Kissen
  accent: ["rgb(206, 128, 86)", "rgb(226, 152, 110)"], // Zierkissen
  linen: ["rgb(232, 232, 228)", "rgb(250, 250, 248)"], // Bettwäsche, Matratze
  duvet: ["rgb(150, 172, 200)", "rgb(182, 202, 226)"], // Bettdecke
  ceramic: [CERAMIC_SIDE, CERAMIC_TOP],
  ceramicIn: ["rgb(206, 214, 224)", "rgb(214, 224, 234)"], // Inneres von Becken und Wanne (im Schatten)
  water: ["rgb(150, 196, 222)", "rgb(170, 210, 232)"],
  steel: ["rgb(160, 166, 175)", "rgb(206, 211, 217)"], // Chrom, Griffe, Armaturen
  steeldark: ["rgb(88, 94, 102)", "rgb(112, 118, 126)"], // Becken einer Spüle, Kochzonen
  inox: ["rgb(190, 195, 201)", "rgb(212, 216, 221)"], // Edelstahl (Kühlschrank)
  inoxfront: ["rgb(202, 206, 212)", "rgb(222, 226, 230)"],
  black: ["rgb(48, 51, 57)", "rgb(30, 32, 36)"], // Sockel, Kochfeld, Bildschirm
  stone: ["rgb(108, 112, 118)", "rgb(138, 142, 148)"], // Arbeitsplatte
  frame: ["rgb(244, 245, 246)", "rgb(252, 252, 252)"], // Rahmen von Fenstern und Türen, Fensterbank
  rail: ["rgb(70, 74, 82)", "rgb(96, 100, 108)"], // Geländer
  pane: ["rgb(208, 228, 238)", "rgb(208, 228, 238)"], // Glas der Dusche (durchsichtig, wie Fensterglas mit seiner Wand gezeichnet)
  screen: ["rgb(36, 44, 58)", "rgb(52, 62, 80)"], // Bildschirm des Fernsehers (2.37.0), etwas bläulicher als sein schwarzes Gehäuse
  pot: ["rgb(184, 104, 72)", "rgb(204, 124, 90)"], // Topf der Pflanze (2.37.0), Terrakotta
  soil: ["rgb(86, 64, 48)", "rgb(98, 74, 56)"], // Erde
  leaf: ["rgb(88, 142, 76)", "rgb(112, 168, 96)"], // Blätter
  leafdark: ["rgb(62, 112, 60)", "rgb(80, 134, 74)"], // Blätter weiter innen
};
export const isDecor = (kind) => Object.hasOwn(MATS, kind);
// Möbel durchsichtig (2.30.0): ab so viel verdecktem Boden hinter einem Stück (Anteil der Wandhöhe, rund 0,9 m bei 2,5 m) und so stark
export const PIECE_HIDE = 0.36;
export const PIECE_GHOST = 0.22;

export const M3 = {
  CELL: 2, // Zelle des Rasters in Planeinheiten (planrooms ROOMS.CELL)
  LINTEL: 2.05, // Türsturz in Metern (fest; nie höher als die Wand)
  SILL: 0.9, // Brüstung eines Fensters in Metern
  DOOR: 0.9, // so breit ist eine Tür im Mittel (Massstab)
  LOW: 1.0, // Wandmodus "Niedrig": alles auf diese Höhe gekappt
  GLASS: 0.7, // ein Fenster: mindestens zwei Linien in der Lücke, die so viel ihrer Länge bedecken
  MIN_CELLS: 6, // kleinere Öffnungen (Zellen) sind keine
  PLAN_M: 12, // ohne Tür: der Plan ist so viele Meter breit
  MIN_M: 4, // ein geschätzter Plan ist nie schmaler ...
  MAX_M: 60, // ... und nie breiter
  MIN_WALL: 0.08, // dünnste Wand im Modell in Metern (Strichzeichnungen: ein Strich ist sonst hauchdünn)
  OPEN_LINTEL: 1.4, // ein Durchgang bis zu dieser Breite (Meter) hat einen Sturz, ein breiterer reicht bis an die Decke
  LINK_M: 0.8, // Sensor und Öffnung gehören bis zu diesem Abstand (Meter) automatisch zusammen (Mockup plan-3d-v1)
  THIN_LONG: 24, // "Auch dünne Linien" (2.3.0): gerade Striche ab dieser Länge (Planeinheiten) bleiben Wände, statt planrooms ROOMS.LONG
  // Zusammenschmelzen (2.21.0, Wunsch des Nutzers 2026-12-16: kleine Teile an Mauern verschmelzen, "Schlucht" = Wand)
  NOTCH: 2, // freie Kerben bis zu so vielen Zellen zwischen zwei Wandzellen werden Wand (Kantenrauschen, Lücken an Ecken)
  CANYON_M: 0.3, // zwei gerade parallele Striche bis zu diesem Abstand (Meter) sind die beiden Seiten einer Wand: dazwischen wird Wand
  CANYON_MAX: 16, // ... nie mehr als so viele Zellen (falscher Massstab ohne Tür)
  CANYON_LINE: 3, // ... nur dünne Striche (Zellen); eine dicke Wand hat keine Schlucht
  CANYON_LEN: 12, // ... beide Striche laufen mindestens so viele Zellen gerade (und mindestens doppelt so weit, wie die Schlucht breit ist)
  MERGE_FILL: 0.85, // zwei Stücke, die sich berühren, werden eines, wenn ihr gemeinsames Rechteck mindestens so voll Wand ist ...
  MERGE_JOG: 2, // ... höchstens so viele Zellen dicker wird als das dickere der beiden ...
  MERGE_PASSES: 6, // ... und keine Öffnung schneidet; so viele Durchgänge höchstens
  // Erkennung 2 (2.36.0, Wunsch des Nutzers 2026-12-19: gerade Wandzüge statt kleiner Einzelteile)
  RUN_CORE: 3, // eine Zelle gehört klar zu einer Richtung, wenn ihr Lauf dort mindestens so viel mal länger ist als quer
  RUN_BUMP: 3, // dickere oder dünnere Stellen bis zu so vielen Wanddicken Länge (Pfeiler, Kamin, Kerbe) unterbrechen einen Zug nicht ...
  RUN_BUMP_MIN: 6, // ... mindestens so viele Zellen ...
  RUN_BUMP_MAX: 30, // ... und höchstens so viele
  RUN_DRIFT: 4, // ein Zug bleibt ein Stück, solange seine Kanten höchstens um die Wanddicke durch diesen Wert wandern (mindestens eine Zelle): leicht schiefe Pläne
  RUN_SNAP: 3, // das Ende eines Zugs rückt bis zu so viele Zellen an die Seite des Zugs, an den er stösst (keine Ritze, keine Überdeckung)
  RUN_FILL: 0.6, // ein Zug muss mindestens so voll Wand sein, sonst bleibt es bei den alten Rechtecken (Kurven, Flächen)
  RUN_GAP: 0.7, // eine Stelle einer Öffnung ist Lücke, wenn quer durch die Wand weniger als dieser Anteil Wand ist (Glaslinien zählen so nicht) ...
  RUN_GAP_MIN: 3, // ... und eine Öffnung ist mindestens so viele Zellen lang, sonst ist sie Wand
  RUN_JAMB: 4, // eine Öffnung nimmt die Tiefe der Wand an ihren Laibungen an, wenn diese höchstens das Vielfache der Wanddicke tief ist (plus 4 Zellen)
};

const median = (list) => {
  const s = [...list].sort((a, b) => a - b);
  return s.length ? s[s.length >> 1] : 0;
};

// Zusammenhängende Flächen (4er-Nachbarschaft) einer Maske: Rahmen und Zahl der Zellen
function components(m, gw, gh) {
  const seen = new Uint8Array(gw * gh);
  const out = [];
  const st = [];
  for (let s = 0; s < m.length; s += 1) {
    if (!m[s] || seen[s]) continue;
    let x0 = gw, y0 = gh, x1 = -1, y1 = -1, n = 0;
    st.push(s);
    seen[s] = 1;
    while (st.length) {
      const i = st.pop();
      n += 1;
      const x = i % gw, y = (i / gw) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (const j of [x > 0 ? i - 1 : -1, x < gw - 1 ? i + 1 : -1, y > 0 ? i - gw : -1, y < gh - 1 ? i + gw : -1]) {
        if (j >= 0 && m[j] && !seen[j]) {
          seen[j] = 1;
          st.push(j);
        }
      }
    }
    out.push({ x0, y0, x1, y1, n });
  }
  return out;
}

// Wandzellen zu Quadern zusammenfassen: zuerst waagrechte Stücke (breiter als hoch und mindestens minW lang), dann senkrechte aus dem Rest. So teilen
// sich die Wände an Ecken und Öffnungen, und ein langes Wandstück ist ein Quader
function mesh(g, gw, gh, minW) {
  const used = new Uint8Array(gw * gh);
  const out = [];
  const free = (x, y) => g[y * gw + x] && !used[y * gw + x];
  const take = (x, y, w, h) => {
    for (let yy = y; yy < y + h; yy += 1) for (let xx = x; xx < x + w; xx += 1) used[yy * gw + xx] = 1;
    out.push({ x, y, w, h });
  };
  for (let y = 0; y < gh; y += 1) {
    for (let x = 0; x < gw; x += 1) {
      if (!free(x, y)) continue;
      let w = 1;
      while (x + w < gw && free(x + w, y)) w += 1;
      let h = 1;
      grow: while (y + h < gh) {
        for (let k = 0; k < w; k += 1) if (!free(x + k, y + h)) break grow;
        h += 1;
      }
      if (w >= h && w >= minW) take(x, y, w, h);
    }
  }
  for (let x = 0; x < gw; x += 1) {
    for (let y = 0; y < gh; y += 1) {
      if (!free(x, y)) continue;
      let h = 1;
      while (y + h < gh && free(x, y + h)) h += 1;
      let w = 1;
      grow2: while (x + w < gw) {
        for (let k = 0; k < h; k += 1) if (!free(x + w, y + k)) break grow2;
        w += 1;
      }
      take(x, y, w, h);
    }
  }
  return out;
}

// Teile einer Öffnung zusammenfassen: Glaslinien teilen die Lücke eines Fensters, eine Wand aus zwei Linien hat je Linie eine Lücke. Zwei Teile
// gleicher Richtung, die sich der Länge nach zu mindestens 60 % überdecken und quer höchstens `gap` Zellen auseinanderliegen, sind eine Öffnung
function mergeParts(parts, gap) {
  const list = parts.map((c) => ({ ...c, horiz: c.x1 - c.x0 >= c.y1 - c.y0 }));
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < list.length && !changed; i += 1) {
      for (let j = i + 1; j < list.length && !changed; j += 1) {
        const a = list[i], b = list[j];
        if (a.horiz !== b.horiz) continue;
        const [a0, a1, b0, b1] = a.horiz ? [a.x0, a.x1, b.x0, b.x1] : [a.y0, a.y1, b.y0, b.y1];
        const over = Math.min(a1, b1) - Math.max(a0, b0) + 1;
        const across = a.horiz ? Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1) - 1 : Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1) - 1;
        if (over < 0.6 * Math.min(a1 - a0 + 1, b1 - b0 + 1) || across > gap) continue;
        list[i] = { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1), n: a.n + b.n, horiz: a.horiz };
        list.splice(j, 1);
        changed = true;
      }
    }
  }
  return list;
}

// Aussenraum: freie Zellen, die über freie Zellen mit dem Bildrand verbunden sind (im geschlossenen Raster)
function outside(wall, gw, gh) {
  const out = new Uint8Array(gw * gh);
  const st = [];
  const push = (i) => {
    if (!wall[i] && !out[i]) {
      out[i] = 1;
      st.push(i);
    }
  };
  for (let x = 0; x < gw; x += 1) { push(x); push((gh - 1) * gw + x); }
  for (let y = 0; y < gh; y += 1) { push(y * gw); push(y * gw + gw - 1); }
  while (st.length) {
    const i = st.pop();
    const x = i % gw, y = (i / gw) | 0;
    if (x > 0) push(i - 1);
    if (x < gw - 1) push(i + 1);
    if (y > 0) push(i - gw);
    if (y < gh - 1) push(i + gw);
  }
  return out;
}

// Summen über Rechtecke (Summentabelle einer Maske): Zahl der gesetzten Zellen in [x0, x1) × [y0, y1)
function sums(m, gw, gh) {
  const W = gw + 1, s = new Int32Array(W * (gh + 1));
  for (let y = 0; y < gh; y += 1) {
    let row = 0;
    for (let x = 0; x < gw; x += 1) {
      row += m[y * gw + x] ? 1 : 0;
      s[(y + 1) * W + x + 1] = s[y * W + x + 1] + row;
    }
  }
  return (x0, y0, x1, y1) => s[y1 * W + x1] - s[y0 * W + x1] - s[y1 * W + x0] + s[y0 * W + x0];
}

// Länge des geraden Laufs durch jede Wandzelle, waagrecht (h) und senkrecht (v)
function runsOf(m, gw, gh) {
  const h = new Uint16Array(gw * gh), v = new Uint16Array(gw * gh);
  const scan = (len, at, put) => {
    let run = 0;
    for (let k = 0; k <= len; k += 1) {
      if (k < len && at(k)) { run += 1; continue; }
      for (let j = k - run; j < k; j += 1) put(j, Math.min(run, 65535));
      run = 0;
    }
  };
  for (let y = 0; y < gh; y += 1) scan(gw, (x) => m[y * gw + x], (x, r) => { h[y * gw + x] = r; });
  for (let x = 0; x < gw; x += 1) scan(gh, (y) => m[y * gw + x], (y, r) => { v[y * gw + x] = r; });
  return { h, v };
}

// Kerben und Schluchten füllen (2.21.0, Wunsch des Nutzers 2026-12-16: "wenn sich ein Raum in einer Schlucht befindet, ist die Chance gross, dass
// das eine Mauer ist"). Ein freier Lauf in einer Zeile oder Spalte zwischen zwei Wandzellen wird Wand, wenn er höchstens NOTCH Zellen lang ist
// (Rauschen an der Kante, Lücke an einer Ecke) oder wenn er zwischen zwei dünnen, geraden, parallelen Strichen liegt, die mindestens CANYON_LEN
// Zellen weit laufen (eine Wand als Doppellinie im CAD-Plan: bisher zwei hauchdünne Wände). Nie eine Zelle einer Öffnung (`hole`); eine Treppe
// (dritter Strich im gleichen Abstand daneben) ist keine Schlucht. Ergebnis: das Raster, aus dem die Quader werden; die Öffnungen bleiben, wie sie sind
function solidify(open, hole, gw, gh, canyon, o) {
  const out = open.slice();
  const { h, v } = runsOf(open, gw, gh);
  // Lauf in einer Zeile (dx = 1) oder Spalte: `along` ist der Lauf quer dazu (der Strich), `thick` seine Dicke in Richtung des Laufs
  const scan = (len, idx, along, thick) => {
    const lineAt = (k, need) => k >= 0 && k < len && open[idx(k)] && thick[idx(k)] <= o.CANYON_LINE && along[idx(k)] >= need;
    // Der nächste freie Lauf hinter einem Strich und der Strich danach: gleich weit weg = Treppe oder Schraffur
    const periodic = (k, dir, gap, need) => {
      let j = k;
      while (j >= 0 && j < len && open[idx(j)]) j += dir;
      let n = 0;
      while (j >= 0 && j < len && !open[idx(j)] && n <= gap + 2) { j += dir; n += 1; }
      return Math.abs(n - gap) <= 2 && lineAt(j, need);
    };
    let k = 0;
    while (k < len) {
      if (open[idx(k)]) { k += 1; continue; }
      const a = k;
      while (k < len && !open[idx(k)]) k += 1;
      const b = k - 1, gap = b - a + 1;
      if (a === 0 || k >= len || gap > Math.max(o.NOTCH, canyon)) continue;
      let fill = gap <= o.NOTCH;
      if (!fill) {
        const need = Math.max(o.CANYON_LEN, 2 * gap);
        fill = lineAt(a - 1, need) && lineAt(k, need) && !periodic(a - 1, -1, gap, need) && !periodic(k, 1, gap, need);
      }
      if (!fill) continue;
      let clear = true;
      for (let j = a; j <= b && clear; j += 1) if (hole[idx(j)]) clear = false;
      if (clear) for (let j = a; j <= b; j += 1) out[idx(j)] = 1;
    }
  };
  for (let y = 0; y < gh; y += 1) scan(gw, (x) => y * gw + x, v, h);
  for (let x = 0; x < gw; x += 1) scan(gh, (y) => y * gw + x, h, v);
  return out;
}

// Stücke verschmelzen (2.21.0, Wunsch des Nutzers 2026-12-16: "kleine Elemente bei Mauern werden oft als einzelne Elemente erkannt"): ein leicht
// schräger oder kantengeglätteter Plan zerfällt in Stufen und dünne Streifen entlang der Wand. Zwei Stücke, die sich berühren, werden eines, wenn ihr
// gemeinsames Rechteck mindestens MERGE_FILL voll Wand ist, höchstens MERGE_JOG dicker als das dickere und keine Zelle einer Öffnung enthält. Ein
// drittes Stück im Rechteck geht mit, wenn es ganz darin liegt, sonst bleibt alles. Ein gebogener Zug (Gebüsch, schräge Wand) bleibt in Stufen: dort
// ist das gemeinsame Rechteck halb leer. Rechtecke in Zellen { x, y, w, h }
function fuse(rects, solid, hole, gw, gh, o) {
  const fillOf = sums(solid, gw, gh), holeOf = sums(hole, gw, gh);
  const list = rects.map((r) => ({ ...r }));
  const alive = list.map(() => true);
  const owner = new Int32Array(gw * gh).fill(-1);
  const own = (r, i) => { for (let y = r.y; y < r.y + r.h; y += 1) for (let x = r.x; x < r.x + r.w; x += 1) owner[y * gw + x] = i; };
  list.forEach((r, i) => own(r, i));
  const thin = (r) => Math.min(r.w, r.h);
  const tryMerge = (i, j) => {
    const a = list[i], b = list[j];
    const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), x1 = Math.max(a.x + a.w, b.x + b.w), y1 = Math.max(a.y + a.h, b.y + b.h);
    const u = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    if (thin(u) > Math.max(thin(a), thin(b)) + o.MERGE_JOG) return false;
    if (fillOf(x0, y0, x1, y1) < o.MERGE_FILL * u.w * u.h || holeOf(x0, y0, x1, y1) > 0) return false;
    // Andere Stücke im gemeinsamen Rechteck: nur ganz darin liegende gehen mit
    const inner = new Set();
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        const k = owner[y * gw + x];
        if (k < 0 || k === i || k === j || inner.has(k)) continue;
        const c = list[k];
        if (c.x < x0 || c.y < y0 || c.x + c.w > x1 || c.y + c.h > y1) return false;
        inner.add(k);
      }
    }
    list[i] = u;
    for (const k of [j, ...inner]) alive[k] = false;
    own(u, i);
    return true;
  };
  for (let pass = 0; pass < o.MERGE_PASSES; pass += 1) {
    let changed = false;
    const order = list.map((r, i) => i).filter((i) => alive[i]).sort((p, q) => list[q].w * list[q].h - list[p].w * list[p].h);
    for (const i of order) {
      if (!alive[i]) continue;
      // Nachbarn: Stücke direkt an den vier Seiten
      let again = true;
      while (again) {
        again = false;
        const r = list[i];
        const near = new Set();
        const look = (x, y) => {
          if (x < 0 || y < 0 || x >= gw || y >= gh) return;
          const k = owner[y * gw + x];
          if (k >= 0 && k !== i && alive[k]) near.add(k);
        };
        for (let x = r.x; x < r.x + r.w; x += 1) { look(x, r.y - 1); look(x, r.y + r.h); }
        for (let y = r.y; y < r.y + r.h; y += 1) { look(r.x - 1, y); look(r.x + r.w, y); }
        for (const k of near) {
          if (alive[k] && tryMerge(i, k)) { changed = true; again = true; break; }
        }
      }
    }
    if (!changed) break;
  }
  // Nasen: ein Stück, das in keiner Richtung länger ist als NOTCH und nur an einem einzigen anderen hängt (meist eine Zelle an der Laibung neben
  // einer Öffnung, die nicht verschmelzen darf), fällt weg. Ein Stück, das zwei andere verbindet, bleibt (sonst klaffte die Ecke)
  const rest = list.filter((r, i) => alive[i]);
  const touch = (a, b) => a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;
  // `n`: so viele Zellen des Rechtecks sind wirklich Wand (ein verschmolzenes Stück schliesst ein paar leere ein; chainLength rechnet damit)
  return rest.filter((r) => Math.max(r.w, r.h) > o.NOTCH || rest.filter((q) => q !== r && touch(r, q)).length !== 1)
    .map((r) => ({ ...r, n: fillOf(r.x, r.y, r.x + r.w, r.y + r.h) }));
}

// ----- Erkennung 2 (2.36.0, Wunsch des Nutzers 2026-12-19: "immer wieder kleine Teile innerhalb von einem Wandzug als Einzelteile", "schön flüssig",
// "Unterbrüche höchstens bei Ecken") -----
// Die alte Zerlegung (mesh, fuse) füllt die Wandzellen mit Rechtecken: jede Linie an der Wandfläche (Glaslinie, Fensterbank), jede Stufe und jeder Pfeiler
// ergibt eigene Stücke, links und rechts einer Öffnung stehen zwei Stücke mit eigenem Querschnitt. Neu: zuerst gerade Wandzüge suchen (auf dem Raster mit
// geschlossenen Öffnungen, damit ein Zug durch Türen und Fenster läuft), je Zug ein Querschnitt; die Öffnungen sind Abschnitte ihres Zugs und so tief wie
// er, die Wandstücke sind der Zug ohne diese Abschnitte. Was kein gerader Zug ist (Kurven, Flächen, Pfeiler), geht den alten Weg.

// Richtung je Wandzelle: 1 waagrecht, 2 senkrecht. Klar ist sie, wo der Lauf in einer Richtung RUN_CORE-mal länger ist als quer ("Kern"). An einer
// Kreuzung sind beide Läufe lang: dort gehört die Zelle der Wand, die durchläuft (im selben Lauf liegt auf beiden Seiten eine Kernzelle), so behält an einem
// T-Stoss die durchgehende Wand die Kreuzung und bleibt ein Stück; sonst (Ecke, Kreuz, Klotz) gewinnt der Kern, dann der längere Lauf
function directions(S, gw, gh, o) {
  const { h, v } = runsOf(S, gw, gh);
  const n = gw * gh;
  const hc = new Uint8Array(n), vc = new Uint8Array(n), hT = new Uint8Array(n), vT = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) {
    if (!S[i]) continue;
    if (h[i] >= o.RUN_CORE * v[i]) hc[i] = 1;
    else if (v[i] >= o.RUN_CORE * h[i]) vc[i] = 1;
  }
  const sweep = (len, idx, core, out) => {
    let k = 0;
    while (k < len) {
      if (!S[idx(k)]) { k += 1; continue; }
      const a = k;
      while (k < len && S[idx(k)]) k += 1;
      let seen = false;
      for (let j = a; j < k; j += 1) { if (seen) out[idx(j)] = 1; if (core[idx(j)]) seen = true; }
      seen = false;
      for (let j = k - 1; j >= a; j -= 1) { if (!seen) out[idx(j)] = 0; if (core[idx(j)]) seen = true; }
    }
  };
  for (let y = 0; y < gh; y += 1) sweep(gw, (x) => y * gw + x, hc, hT);
  for (let x = 0; x < gw; x += 1) sweep(gh, (y) => y * gw + x, vc, vT);
  const dir = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) {
    if (!S[i]) continue;
    if (hT[i] !== vT[i]) dir[i] = hT[i] ? 1 : 2;
    else if (hc[i]) dir[i] = 1;
    else if (vc[i]) dir[i] = 2;
    else dir[i] = h[i] >= v[i] ? 1 : 2;
  }
  return dir;
}

// Gleitender Median einer Zahlenreihe (Fenster 2 * r + 1, am Rand gekürzt): Ausreisser kürzer als r fallen weg, eine Stufe bleibt an ihrer Stelle
function medianFilter(list, r) {
  const n = list.length, out = new Int32Array(n);
  for (let i = 0; i < n; i += 1) {
    const w = [];
    for (let k = Math.max(0, i - r); k <= Math.min(n - 1, i + r); k += 1) w.push(list[k]);
    w.sort((a, b) => a - b);
    out[i] = w[w.length >> 1];
  }
  return out;
}

// Gerade Züge einer Richtung (want: 1 waagrecht, 2 senkrecht): zusammenhängende Zellen dieser Richtung, je Stelle entlang des Zugs ihr Querschnitt
// (erste und letzte Zelle quer). Pfeiler, Kerben und Rauschen (kürzer als RUN_BUMP Wanddicken) glättet der Median weg; wo der Querschnitt bleibend
// wechselt (andere Dicke, Versatz) oder um mehr als RUN_DRIFT wandert, beginnt ein neuer Zug. Ergebnis: Rechtecke in Zellen { x, y, w, h, horiz }
function straightRuns(S, dir, want, gw, gh, fillOf, o) {
  const horiz = want === 1;
  const LA = horiz ? gw : gh;
  const idx = horiz ? (a, c) => c * gw + a : (a, c) => a * gw + c;
  const seen = new Uint8Array(gw * gh);
  const out = [];
  const st = [];
  for (let s0 = 0; s0 < dir.length; s0 += 1) {
    if (dir[s0] !== want || seen[s0]) continue;
    const cells = [];
    st.push(s0);
    seen[s0] = 1;
    let a0 = LA, a1 = -1;
    while (st.length) {
      const i = st.pop();
      cells.push(i);
      const x = i % gw, y = (i / gw) | 0, a = horiz ? x : y;
      if (a < a0) a0 = a;
      if (a > a1) a1 = a;
      for (const j of [x > 0 ? i - 1 : -1, x < gw - 1 ? i + 1 : -1, y > 0 ? i - gw : -1, y < gh - 1 ? i + gw : -1]) {
        if (j >= 0 && dir[j] === want && !seen[j]) { seen[j] = 1; st.push(j); }
      }
    }
    const len = a1 - a0 + 1;
    const lo = new Int32Array(len).fill(1 << 30), hi = new Int32Array(len).fill(-1);
    for (const i of cells) {
      const x = i % gw, y = (i / gw) | 0, a = (horiz ? x : y) - a0, c = horiz ? y : x;
      if (c < lo[a]) lo[a] = c;
      if (c > hi[a]) hi[a] = c;
    }
    const thick = median(Array.from(lo, (v, k) => hi[k] - v + 1));
    const r = Math.min(o.RUN_BUMP_MAX, Math.max(o.RUN_BUMP_MIN, o.RUN_BUMP * thick));
    const flo = medianFilter(lo, r), fhi = medianFilter(hi, r);
    const drift = Math.max(1, Math.round(thick / o.RUN_DRIFT));
    // Abschnitte: solange beide Kanten in der Toleranz bleiben
    const segs = [];
    let k = 0;
    while (k < len) {
      const b = k;
      let l0 = flo[k], l1 = flo[k], h0 = fhi[k], h1 = fhi[k];
      k += 1;
      while (k < len) {
        const nl0 = Math.min(l0, flo[k]), nl1 = Math.max(l1, flo[k]), nh0 = Math.min(h0, fhi[k]), nh1 = Math.max(h1, fhi[k]);
        if (nl1 - nl0 > drift || nh1 - nh0 > drift) break;
        [l0, l1, h0, h1] = [nl0, nl1, nh0, nh1];
        k += 1;
      }
      segs.push({ b, e: k, lo: median(Array.from(flo.subarray(b, k))), hi: median(Array.from(fhi.subarray(b, k))) + 1 });
    }
    // Ein dickerer Abschnitt zwischen zwei gleichen (ein Kamin, ein Block an der Wand): die Wand läuft darunter durch und bleibt ein Zug, der Block wird
    // ein eigenes Stück. Ein Wechsel der Dicke bis ans Ende der Wand bleibt ein Bruch
    for (let i = 0; i < segs.length - 2; i += 1) {
      const A = segs[i];
      let j = -1;
      for (let z = i + 2; z < segs.length; z += 1) {
        const B = segs[z - 1], Z = segs[z];
        if (B.lo > A.lo || B.hi < A.hi || B.hi - B.lo <= A.hi - A.lo) break;
        if (Math.abs(A.lo - Z.lo) <= drift && Math.abs(A.hi - Z.hi) <= drift) j = z;
      }
      if (j < 0) continue;
      const Z = segs[j];
      const [lo, hi] = A.e - A.b >= Z.e - Z.b ? [A.lo, A.hi] : [Z.lo, Z.hi];
      segs.splice(i, j - i + 1, { b: A.b, e: Z.e, lo, hi });
      i -= 1;
    }
    // Ein kurzer Abschnitt neben einem langen mit fast demselben Querschnitt (die Stufe eines leicht schiefen Plans fällt neben eine Laibung) gehört dazu
    for (let i = 0; i < segs.length && segs.length > 1; i += 1) {
      const B = segs[i];
      if (B.e - B.b >= Math.max(o.RUN_BUMP_MIN, 2 * (B.hi - B.lo))) continue;
      const near = [segs[i - 1], segs[i + 1]].filter((q) => q && q.e - q.b > B.e - B.b && Math.abs(q.lo - B.lo) <= drift + 1 && Math.abs(q.hi - B.hi) <= drift + 1).sort((p, q) => (q.e - q.b) - (p.e - p.b))[0];
      if (!near) continue;
      near.b = Math.min(near.b, B.b);
      near.e = Math.max(near.e, B.e);
      segs.splice(i, 1);
      i -= 1;
    }
    for (const g of segs) {
      if (g.hi <= g.lo) continue;
      const rect = horiz ? { x: a0 + g.b, y: g.lo, w: g.e - g.b, h: g.hi - g.lo, horiz } : { x: g.lo, y: a0 + g.b, w: g.hi - g.lo, h: g.e - g.b, horiz };
      // Nur, was wirklich Wand ist: eine Kurve oder eine Fläche mit Löchern bleibt bei den alten Rechtecken
      if (fillOf(rect.x, rect.y, rect.x + rect.w, rect.y + rect.h) >= o.RUN_FILL * rect.w * rect.h) out.push(rect);
    }
  }
  return out;
}

// Enden an die Seite des Zugs rücken, an den sie stossen: nach dem Begradigen bliebe sonst an einer Ecke eine Ritze oder eine Überdeckung von einer Zelle
function snapRuns(runs, o) {
  for (const r of runs) {
    const [a0, a1, c0, c1] = r.horiz ? [r.x, r.x + r.w, r.y, r.y + r.h] : [r.y, r.y + r.h, r.x, r.x + r.w];
    let n0 = a0, n1 = a1;
    for (const q of runs) {
      if (q === r || q.horiz === r.horiz) continue;
      // q steht quer: seine Dicke liegt entlang von r, seine Länge quer zu r
      const [qa0, qa1, qc0, qc1] = r.horiz ? [q.x, q.x + q.w, q.y, q.y + q.h] : [q.y, q.y + q.h, q.x, q.x + q.w];
      if (Math.min(c1, qc1) - Math.max(c0, qc0) < (c1 - c0) / 2) continue;
      if (Math.abs(qa1 - a0) <= o.RUN_SNAP && qa0 < a0) n0 = qa1;
      if (Math.abs(qa0 - a1) <= o.RUN_SNAP && qa1 > a1) n1 = qa0;
    }
    if (n1 - n0 < 1) continue;
    if (r.horiz) { r.x = n0; r.w = n1 - n0; } else { r.y = n0; r.h = n1 - n0; }
  }
  return runs;
}

// Die Tiefe einer Öffnung an ihren Laibungen: so weit die Wand links und rechts (oben und unten) der Lücke quer reicht. Ohne das wäre ein Fenster nur
// so tief wie seine Lücke zwischen den Glaslinien, und die Linie an der Wandfläche bliebe als hauchdünne Wand quer durchs Fenster stehen
function jambRange(base, gw, gh, c, horiz, limit) {
  const at = (a, k) => (horiz ? (a >= 0 && a < gw && k >= 0 && k < gh && base[k * gw + a]) : (a >= 0 && a < gh && k >= 0 && k < gw && base[a * gw + k]));
  const [a0, a1, c0, c1] = horiz ? [c.x0, c.x1, c.y0, c.y1] : [c.y0, c.y1, c.x0, c.x1];
  const side = (a) => {
    let s = -1;
    for (let k = c0; k <= c1 && s < 0; k += 1) if (at(a, k)) s = k;
    if (s < 0) return null;
    let lo = s, hi = s;
    while (at(a, lo - 1)) lo -= 1;
    while (at(a, hi + 1)) hi += 1;
    return hi - lo + 1 > limit ? null : [lo, hi];
  };
  const l = side(a0 - 1), r = side(a1 + 1);
  let lo = c0, hi = c1;
  if (l && r) { if (Math.max(l[0], r[0]) <= Math.min(l[1], r[1])) { lo = Math.min(lo, Math.max(l[0], r[0])); hi = Math.max(hi, Math.min(l[1], r[1])); } } else if (l || r) { const q = l || r; lo = Math.min(lo, q[0]); hi = Math.max(hi, q[1]); }
  return [lo, hi];
}

// Wandstücke und Öffnungen der Erkennung 2. `open` Wände mit offenen Öffnungen, `mask` geschlossene Lücken, `comps` die Lücken als Rechtecke in Zellen
// mit `ok` (eine Öffnung) oder nicht (zu klein: Wand; breiter Block in einer Ecke: frei). Ergebnis { pieces (Zellen, mit `run`), boxes (je Öffnung ihr
// Rechteck in Zellen, `run` und die Stücke an ihren Enden) }
function runPieces(open, mask, comps, gw, gh, t, canyon, o) {
  const n = gw * gh;
  const acc = new Uint8Array(n), rej = new Uint8Array(n), hole = new Uint8Array(n);
  const mark = (c, m) => { for (let y = c.y0; y <= c.y1; y += 1) for (let x = c.x0; x <= c.x1; x += 1) if (mask[y * gw + x]) m[y * gw + x] = 1; };
  // Die Wand ohne Öffnungen. Winzige Lücken (unter MIN_CELLS) sind Wand: bisher blieben sie als Loch im Zug stehen und teilten ihn für immer
  const walls = () => {
    acc.fill(0);
    rej.fill(0);
    for (const c of comps) if (c.ok) mark(c, acc);
    for (const c of comps) if (c.wide) mark(c, rej);
    const base = open.slice();
    for (let i = 0; i < n; i += 1) {
      if (acc[i]) rej[i] = 0;
      if (mask[i] && !acc[i] && !rej[i]) base[i] = 1;
      hole[i] = acc[i] || rej[i];
    }
    return solidify(base, hole, gw, gh, canyon, o);
  };
  const limit = o.RUN_JAMB * t + 4;
  let solid = walls();
  // Eine Öffnung ist nur, wo quer durch die Wand wirklich eine Lücke ist. An einer leicht schiefen oder gebogenen Linie schliesst planrooms die Stufen
  // zwischen zwei Läufen einer Zeile: ein hauchdünner Streifen der Wand entlang, den mergeParts mit einer Tür daneben zu einer viel zu langen Öffnung
  // verband. Darum zählt je Stelle entlang der Öffnung: in der Lücke ist kaum Wand (Glaslinien zählen so nicht), und direkt daneben hängt quer keine
  // dicke Wand (höchstens eine Linie an der Wandfläche). Es bleibt der längste Abschnitt, der Lücke ist; ist er zu kurz, ist es keine Öffnung
  let trimmed = false;
  for (const c of comps) {
    if (!c.ok) continue;
    const [a0, a1, c0, c1] = c.horiz ? [c.x0, c.x1, c.y0, c.y1] : [c.y0, c.y1, c.x0, c.x1];
    const LC = c.horiz ? gh : gw, M = c1 - c0 + 1, thin = Math.max(1, M >> 1);
    const at = (a, k) => k >= 0 && k < LC && solid[c.horiz ? k * gw + a : a * gw + k] === 1;
    let best = [0, -1], from = -1;
    for (let a = a0; a <= a1 + 1; a += 1) {
      let gap = false;
      if (a <= a1) {
        let wall = 0, u = 0, d = 0;
        for (let k = c0; k <= c1; k += 1) wall += at(a, k) ? 1 : 0;
        while (u <= thin && at(a, c0 - 1 - u)) u += 1;
        while (d <= thin && at(a, c1 + 1 + d)) d += 1;
        gap = wall < o.RUN_GAP * M && u <= thin && d <= thin;
      }
      if (gap && from < 0) from = a;
      if (!gap && from >= 0) { if (a - from > best[1] - best[0] + 1) best = [from, a - 1]; from = -1; }
    }
    if (best[0] === a0 && best[1] === a1) continue;
    trimmed = true;
    if (best[1] - best[0] + 1 < o.RUN_GAP_MIN) c.ok = false;
    else if (c.horiz) { c.x0 = best[0]; c.x1 = best[1]; } else { c.y0 = best[0]; c.y1 = best[1]; }
  }
  if (trimmed) solid = walls();
  // Geschlossen: die Öffnungen sind Wand, so tief wie an ihren Laibungen; Schluchten (Doppellinien) auch in der Öffnung gefüllt
  const closed = solid.slice();
  for (const c of comps) {
    if (!c.ok) continue;
    const [lo, hi] = jambRange(solid, gw, gh, c, c.horiz, limit);
    c.lo = lo; c.hi = hi;
    for (let k = lo; k <= hi; k += 1) for (let a = c.horiz ? c.x0 : c.y0; a <= (c.horiz ? c.x1 : c.y1); a += 1) { const i = c.horiz ? k * gw + a : a * gw + k; if (!rej[i]) closed[i] = 1; }
  }
  const S = solidify(closed, rej, gw, gh, canyon, o);
  const fillS = sums(S, gw, gh);
  const dir = directions(S, gw, gh, o);
  // Ein Zug ist länger als eine Kerbe: winzige Flecken (der Stumpf eines Türflügels an der Laibung) gehen mit dem Rest
  const runs = snapRuns([...straightRuns(S, dir, 1, gw, gh, fillS, o), ...straightRuns(S, dir, 2, gw, gh, fillS, o)].filter((r) => Math.max(r.w, r.h) > o.NOTCH + 1), o);
  // Jede Öffnung gehört dem Zug gleicher Richtung, der sie am meisten überdeckt, und bekommt seinen Querschnitt
  const cuts = runs.map(() => []);
  const boxes = comps.filter((c) => c.ok).map((c) => {
    let best = -1, area = 0;
    // Die Öffnung mit der Tiefe ihrer Laibungen
    const [ox0, oy0, ox1, oy1] = c.horiz ? [c.x0, c.lo, c.x1 + 1, c.hi + 1] : [c.lo, c.y0, c.hi + 1, c.y1 + 1];
    runs.forEach((r, k) => {
      if (r.horiz !== c.horiz) return;
      const w = Math.min(r.x + r.w, ox1) - Math.max(r.x, ox0), h = Math.min(r.y + r.h, oy1) - Math.max(r.y, oy0);
      if (w > 0 && h > 0 && w * h > area) { area = w * h; best = k; }
    });
    const b = { c, run: best, x0: c.x0, y0: c.y0, x1: c.x1 + 1, y1: c.y1 + 1, sides: [-1, -1] };
    if (best >= 0) {
      const r = runs[best];
      // Entlang: die Lücke, im Zug; quer: der Zug
      if (c.horiz) { b.x0 = Math.max(r.x, c.x0); b.x1 = Math.min(r.x + r.w, c.x1 + 1); b.y0 = r.y; b.y1 = r.y + r.h; } else { b.y0 = Math.max(r.y, c.y0); b.y1 = Math.min(r.y + r.h, c.y1 + 1); b.x0 = r.x; b.x1 = r.x + r.w; }
      cuts[best].push(b);
    }
    return b;
  });
  // Wandstücke: der Zug ohne seine Öffnungen
  const fillOf = sums(solid, gw, gh);
  const pieces = [];
  const covered = new Uint8Array(n);
  const cover = (x0, y0, x1, y1) => { for (let y = Math.max(0, y0); y < Math.min(gh, y1); y += 1) for (let x = Math.max(0, x0); x < Math.min(gw, x1); x += 1) covered[y * gw + x] = 1; };
  runs.forEach((r, k) => {
    const [a0, a1] = r.horiz ? [r.x, r.x + r.w] : [r.y, r.y + r.h];
    // Zwei Lücken, die sich im selben Zug überdecken oder berühren (an einem leicht schiefen Fenster schliesst planrooms die Zeilen in zwei Teilen),
    // sind eine Öffnung; es gilt die Art der wichtigeren (Tür vor Fenster vor Durchgang)
    const rank = (b) => ["pass", "window", "door"].indexOf(b.c.kind);
    const list = [];
    for (const b of cuts[k].sort((p, q) => (r.horiz ? p.x0 - q.x0 : p.y0 - q.y0))) {
      const prev = list[list.length - 1];
      if (prev && (r.horiz ? b.x0 <= prev.x1 : b.y0 <= prev.y1)) {
        if (r.horiz) prev.x1 = Math.max(prev.x1, b.x1); else prev.y1 = Math.max(prev.y1, b.y1);
        if (rank(b) > rank(prev)) prev.c = b.c;
        b.dead = true;
      } else list.push(b);
    }
    cover(r.x, r.y, r.x + r.w, r.y + r.h);
    let a = a0, prev = null;
    const emit = (b0, b1, next) => {
      let i = -1;
      if (b1 > b0) {
        const q = r.horiz ? { x: b0, y: r.y, w: b1 - b0, h: r.h } : { x: r.x, y: b0, w: r.w, h: b1 - b0 };
        const wall = fillOf(q.x, q.y, q.x + q.w, q.y + q.h);
        // Ein Abschnitt ohne Wand (zwei Öffnungen stossen aneinander) ist kein Stück
        if (wall > 0) { i = pieces.length; pieces.push({ ...q, n: wall, run: k, horiz: r.horiz }); }
      }
      if (prev) prev.sides[1] = i;
      if (next) next.sides[0] = i;
    };
    for (const b of list) {
      const [b0, b1] = r.horiz ? [b.x0, b.x1] : [b.y0, b.y1];
      emit(a, Math.max(a, b0), b);
      a = Math.max(a, b1);
      prev = b;
    }
    emit(a, a1, null);
  });
  const live = boxes.filter((b) => !b.dead);
  for (const b of live) cover(b.x0, b.y0, b.x1, b.y1);
  // Der Rest (Kurven, Flächen, Pfeiler, Möbelstriche): die alten Rechtecke. Ein schmaler Streifen direkt an der Längsseite eines Zugs (Fensterbank,
  // Linie an der Wandfläche, Kantenrauschen) gehört zur Wand und fällt weg
  const rest = new Uint8Array(n);
  let any = false;
  for (let i = 0; i < n; i += 1) if (solid[i] && !covered[i]) { rest[i] = 1; any = true; }
  if (any) {
    const sliver = (q) => runs.some((r) => {
      const along = r.horiz ? [q.x, q.x + q.w, r.x, r.x + r.w] : [q.y, q.y + q.h, r.y, r.y + r.h];
      const cross = r.horiz ? [q.y, q.y + q.h, r.y, r.y + r.h] : [q.x, q.x + q.w, r.x, r.x + r.w];
      const th = cross[3] - cross[2];
      return cross[1] - cross[0] <= Math.max(o.NOTCH + 1, Math.round(th / 2)) && along[0] >= along[2] - 2 && along[1] <= along[3] + 2 && (Math.abs(cross[0] - cross[3]) <= 1 || Math.abs(cross[1] - cross[2]) <= 1);
    });
    // Winzige Reste direkt an einem Zug oder einer Öffnung (der Stumpf eines Türflügels an der Laibung) ebenso
    const near = (q, r) => q.x <= r.x1 + 1 && r.x0 <= q.x + q.w + 1 && q.y <= r.y1 + 1 && r.y0 <= q.y + q.h + 1;
    const stub = (q) => Math.max(q.w, q.h) <= o.NOTCH + 1 && (runs.some((r) => near(q, { x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h })) || live.some((b) => near(q, b)));
    for (const q of fuse(mesh(rest, gw, gh, 2 * t), rest, hole, gw, gh, o)) if (!sliver(q) && !stub(q)) pieces.push({ ...q, run: -1 });
  }
  return { pieces, boxes: live };
}

// Massstab: eine Tür ist im Mittel 0,9 m breit; ohne Tür ist der Plan PLAN_M breit. Nie ein Plan unter MIN_M oder über MAX_M
function scaleFrom(doors, o) {
  const widths = doors.map((d) => d.r).filter((r) => r > 0);
  const mpu = widths.length ? o.DOOR / median(widths) : o.PLAN_M / 1000;
  return { mpu: Math.min(o.MAX_M / 1000, Math.max(o.MIN_M / 1000, mpu)), n: widths.length };
}

// Modell aus dem Wandraster (planrooms.wallGrid): Wandstücke und Öffnungen in Planeinheiten, Massstab in Metern je Planeinheit.
// Öffnung = geschlossen, aber nicht Wand. Ihre Art: eine erkannte Tür, deren Lücke dort liegt; sonst Glaslinien darin oder eine Lücke in der
// Aussenwand (Fenster); sonst Durchgang. Was falsch erkannt ist, korrigiert der Nutzer im Editor (applyFixes).
export function detectModel(grid, o = M3, det = 1) {
  if (!grid?.open || !grid.wall) return null;
  const { open, wall, raw, gw, gh } = grid;
  const t = Math.max(1, grid.thick || 1);
  const C = o.CELL;
  const doors = grid.doors || [];
  const mask = new Uint8Array(gw * gh);
  for (let i = 0; i < mask.length; i += 1) mask[i] = wall[i] && !open[i] ? 1 : 0;
  const openings = [];
  const outer = outside(wall, gw, gh);
  const isOut = (x, y) => x < 0 || y < 0 || x >= gw || y >= gh || outer[y * gw + x] === 1;
  const parts = mergeParts(components(mask, gw, gh), Math.max(10, t + 4));
  for (const c of parts) {
    if (c.n < o.MIN_CELLS) continue;
    const horiz = c.horiz;
    // Eine Öffnung liegt in einer Wand und ist darum quer schmal; ein breiter Block (zwei Lücken, die sich in einer Ecke treffen) ist keine
    if ((horiz ? c.y1 - c.y0 : c.x1 - c.x0) + 1 > Math.max(12, 3 * t + 4)) { c.wide = true; continue; }
    c.ok = true;
    c.op = openings.length;
    const L = horiz ? c.x1 - c.x0 + 1 : c.y1 - c.y0 + 1;
    const box = { x0: c.x0 * C, y0: c.y0 * C, x1: (c.x1 + 1) * C, y1: (c.y1 + 1) * C };
    const pad = (t + 2) * C;
    // Tür: die Mitte ihrer Lücke (von der Laibung über die Breite des Flügels) liegt in der Öffnung, die Richtung passt
    const door = doors.find((d) => {
      if (horiz !== (d.uy === 0)) return false;
      const mx = d.x + (d.ux * d.r) / 2, my = d.y + (d.uy * d.r) / 2;
      return mx >= box.x0 - pad && mx <= box.x1 + pad && my >= box.y0 - pad && my <= box.y1 + pad;
    });
    let kind = door ? "door" : "pass";
    if (!door && raw) {
      // Fenster: Linien quer durch die ganze Lücke (Glas), nicht nur ein Strich am Rand
      let glass = 0;
      if (horiz) {
        for (let y = c.y0; y <= c.y1; y += 1) {
          let k = 0;
          for (let x = c.x0; x <= c.x1; x += 1) k += raw[y * gw + x];
          if (k >= o.GLASS * L) glass += 1;
        }
      } else {
        for (let x = c.x0; x <= c.x1; x += 1) {
          let k = 0;
          for (let y = c.y0; y <= c.y1; y += 1) k += raw[y * gw + x];
          if (k >= o.GLASS * L) glass += 1;
        }
      }
      // Eine einzelne Linie genügt, wenn sie innen liegt (Glas zwischen zwei Wandlinien), nicht am Rand der Lücke
      if (glass >= 2) kind = "window";
      else if (glass === 1 && (horiz ? c.y1 - c.y0 : c.x1 - c.x0) >= 2) {
        const mid = horiz ? [c.y0 + 1, c.y1 - 1] : [c.x0 + 1, c.x1 - 1];
        for (let k = mid[0]; k <= mid[1] && kind !== "window"; k += 1) {
          let n = 0;
          for (let a = horiz ? c.x0 : c.y0; a <= (horiz ? c.x1 : c.y1); a += 1) n += raw[horiz ? k * gw + a : a * gw + k];
          if (n >= o.GLASS * L) kind = "window";
        }
      }
      // Aussenwand: auf genau einer Seite der Lücke liegt der Aussenraum
      if (kind === "pass") {
        const d = t + 3;
        const [ax, ay, bx, by] = horiz
          ? [(c.x0 + c.x1) >> 1, c.y0 - d, (c.x0 + c.x1) >> 1, c.y1 + d]
          : [c.x0 - d, (c.y0 + c.y1) >> 1, c.x1 + d, (c.y0 + c.y1) >> 1];
        if (isOut(ax, ay) !== isOut(bx, by)) kind = "window";
      }
    }
    // Innenseite (2.3.0, für das Kippfenster): die Seite, die nicht im Aussenraum liegt; ohne Aussenraum nach unten oder rechts
    const dd = t + 3;
    const [ix, iy, jx, jy] = horiz ? [(c.x0 + c.x1) >> 1, c.y0 - dd, (c.x0 + c.x1) >> 1, c.y1 + dd] : [c.x0 - dd, (c.y0 + c.y1) >> 1, c.x1 + dd, (c.y0 + c.y1) >> 1];
    const inSign = isOut(jx, jy) && !isOut(ix, iy) ? -1 : 1;
    const inn = horiz ? [0, inSign] : [inSign, 0];
    c.kind = kind;
    openings.push({ ...box, horiz, inn, auto: kind, kind, len: L * C, ...(door ? { hinge: { x: door.x, y: door.y, ux: door.ux, uy: door.uy, nx: door.nx, ny: door.ny, r: door.r } } : {}) });
  }
  const { mpu, n: doorCount } = scaleFrom(doors, o);
  // Wände zusammenschmelzen (2.21.0): Kerben und Schluchten füllen, dann Stufen und Streifen verschmelzen; Öffnungen (`mask`) bleiben frei
  const canyon = Math.min(o.CANYON_MAX, Math.floor(o.CANYON_M / (mpu * C)));
  if (det === 2) {
    // Erkennung 2 (2.36.0): gerade Wandzüge; jede Öffnung ist ein Abschnitt ihres Zugs und so tief wie er (`run`), `sides` nennt die Stücke an ihren Enden
    const found = runPieces(open, mask, parts, gw, gh, t, canyon, o);
    const ops2 = found.boxes.map((b) => {
      const op = openings[b.c.op];
      return { ...op, x0: b.x0 * C, y0: b.y0 * C, x1: b.x1 * C, y1: b.y1 * C, len: (op.horiz ? b.x1 - b.x0 : b.y1 - b.y0) * C, run: b.run, sides: b.sides };
    });
    // `horiz` am Stück eines Zugs: seine Richtung ist die des Zugs, nie die seiner Form (ein kurzer Stumpf neben einem Fenster ist höher als lang)
    const pieces2 = found.pieces.map((r) => ({ x0: r.x * C, y0: r.y * C, x1: (r.x + r.w) * C, y1: (r.y + r.h) * C, a: r.n * C * C, run: r.run, ...(r.run >= 0 ? { horiz: r.horiz } : {}) }));
    // Bricht ein Zug genau an einer Öffnung (ein leicht schiefer Plan: die Wand vor und hinter dem Fenster sind zwei Züge), steht an diesem Ende das
    // Stück des anderen Zugs, das dort in derselben Flucht endet: die Öffnung folgt beiden Seiten, und der Zug läuft durch sie weiter (chains)
    for (const op of ops2) {
      const [a0, a1, c0, c1] = op.horiz ? [op.x0, op.x1, op.y0, op.y1] : [op.y0, op.y1, op.x0, op.x1];
      op.sides = op.sides.map((side, end) => {
        if (side >= 0) return side;
        return pieces2.findIndex((p) => {
          if (p.horiz !== op.horiz) return false;
          const [b0, b1, d0, d1] = op.horiz ? [p.x0, p.x1, p.y0, p.y1] : [p.y0, p.y1, p.x0, p.x1];
          return Math.abs(end ? b0 - a1 : b1 - a0) <= C && Math.min(c1, d1) - Math.max(c0, d0) >= 0.5 * Math.min(c1 - c0, d1 - d0);
        });
      });
    }
    return { pieces: pieces2, openings: ops2, mpu, doors: doorCount, thick: t * C, det: 2 };
  }
  const solid = solidify(open, mask, gw, gh, canyon, o);
  // `a`: Wandfläche des Stücks in Planeinheiten im Quadrat (höchstens die Fläche des Rechtecks)
  const pieces = fuse(mesh(solid, gw, gh, 2 * t), solid, mask, gw, gh, o).map((r) => ({ x0: r.x * C, y0: r.y * C, x1: (r.x + r.w) * C, y1: (r.y + r.h) * C, a: r.n * C * C }));
  return { pieces, openings, mpu, doors: doorCount, thick: t * C };
}

const inBox = (r, x, y, pad) => x >= r.x0 - pad && x <= r.x1 + pad && y >= r.y0 - pad && y <= r.y1 + pad;

// Welches Stück trägt einen Punkt? Genau eines: wer ihn enthält (das kleinste), sonst das nächste in der Toleranz. Nie mehrere: ein dünnes Stück grenzt
// an seine Nachbarn, mit der Toleranz allein blendete ein Tipp auch sie aus
// Eine Pflanze trägt nie einen Punkt in `flips` (2.38.0): sie steht oft auf einem Möbel, und der Punkt eines umgedrehten Möbels (seine Mitte) läge dann
// in beiden; als kleinere gewönne sonst die Pflanze ihn, Löschen oder Verschieben der Pflanze nähme ihn mit. Umdrehen ändert an einer Pflanze nichts
const NOBOX = { x0: -1e9, y0: -1e9, x1: -1e9, y1: -1e9 };
const flipOwners = (list) => list.map((o) => (TOPPERS.includes(o.kind) ? NOBOX : o));
const ownerOf = (list, x, y, pad) => {
  let best = -1, bd = Infinity, ba = Infinity;
  list.forEach((r, i) => {
    if (!inBox(r, x, y, pad)) return;
    const d = Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.y0 - y, 0, y - r.y1));
    const a = (r.x1 - r.x0) * (r.y1 - r.y0);
    if (d < bd || (d === bd && a < ba)) { best = i; bd = d; ba = a; }
  });
  return best;
};

// ----- Wandzüge (2.3.0, Bildschirmfotos des Nutzers 2026-12-10: ein gebogenes Gebüsch zerfiel in viele kleine Quader, jeder Tipp traf nur einen) -----
// Stücke, die sich berühren, gehören zu einem Zug, bis zu einer Kreuzung. Kreuzung ist ein Stück, das ein anderes mitten an seiner Längsseite berührt
// und von ihm weg weiterläuft (T-Stoss: eine Innenwand an der Aussenwand); in einer gebogenen Linie liegen die Stücke nur treppenartig aneinander
const touches = (a, b) => a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1;
function tee(a, b) {
  const horiz = a.x1 - a.x0 >= a.y1 - a.y0;
  const th = horiz ? a.y1 - a.y0 : a.x1 - a.x0;
  const end = Math.max(12, 1.5 * th);
  const [lo, hi] = horiz ? [a.x0, a.x1] : [a.y0, a.y1];
  const [c0, c1] = horiz ? [Math.max(a.x0, b.x0), Math.min(a.x1, b.x1)] : [Math.max(a.y0, b.y0), Math.min(a.y1, b.y1)];
  const ext = horiz ? Math.max(b.y1 - a.y1, a.y0 - b.y0) : Math.max(b.x1 - a.x1, a.x0 - b.x0);
  return c0 > lo + end && c1 < hi - end && ext >= Math.max(16, 2 * th);
}

// Zug je Stück (einmal je Modell gerechnet): { id: Nummer des Zugs je Stück, groups: Stücke je Zug }. Eine Kreuzung ist ein Zug für sich
export function chains(model) {
  if (model._chains) return model._chains;
  const P = model.pieces, n = P.length;
  const o2 = M3.CELL; // "Ende an Ende": höchstens eine Zelle Abstand
  const nb = P.map(() => []);
  for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) if (touches(P[i], P[j])) { nb[i].push(j); nb[j].push(i); }
  const junction = P.map((a, i) => nb[i].some((j) => tee(a, P[j])));
  // Erkennung 2 (2.36.0): die Stücke eines Zugs (dieselbe Wand links und rechts ihrer Türen und Fenster) gehören immer zusammen, auch wenn die Wand
  // eine Kreuzung ist; "Ganzer Zug" meint so die ganze gerade Wand
  // Auch zwei Züge in einer Flucht, die Ende an Ende stossen (ein leicht schiefer Plan bricht eine Wand in zwei, drei Züge; ein Wechsel der Dicke), sind
  // dieselbe Wand
  const mates = P.map(() => []);
  if (model.det === 2) {
    const root = P.map((p, i) => i);
    const find = (i) => { while (root[i] !== i) { root[i] = root[root[i]]; i = root[i]; } return i; };
    const first = new Map();
    P.forEach((p, i) => {
      if (!(p.run >= 0)) return;
      if (first.has(p.run)) root[find(i)] = find(first.get(p.run)); else first.set(p.run, i);
    });
    for (let i = 0; i < n; i += 1) {
      if (!(P[i].run >= 0)) continue;
      for (const j of nb[i]) {
        if (j < i || !(P[j].run >= 0) || P[j].run === P[i].run) continue;
        const a = P[i], b = P[j], horiz = a.horiz;
        if (horiz !== b.horiz) continue;
        const [a0, a1, c0, c1, b0, b1, d0, d1] = horiz ? [a.x0, a.x1, a.y0, a.y1, b.x0, b.x1, b.y0, b.y1] : [a.y0, a.y1, a.x0, a.x1, b.y0, b.y1, b.x0, b.x1];
        const end = Math.abs(a1 - b0) <= o2 || Math.abs(b1 - a0) <= o2;
        if (end && Math.min(c1, d1) - Math.max(c0, d0) >= 0.5 * Math.min(c1 - c0, d1 - d0)) root[find(i)] = find(j);
      }
    }
    // ... und die beiden Stücke an den Enden einer Öffnung
    for (const op of model.openings) if (Array.isArray(op.sides) && op.sides[0] >= 0 && op.sides[1] >= 0 && op.sides[0] < n && op.sides[1] < n) root[find(op.sides[0])] = find(op.sides[1]);
    const groupsOf = new Map();
    P.forEach((p, i) => { if (p.run >= 0) groupsOf.set(find(i), [...(groupsOf.get(find(i)) || []), i]); });
    for (const list of groupsOf.values()) {
      const cross = list.some((i) => junction[i]);
      for (const i of list) { junction[i] = cross; mates[i] = list; }
    }
  }
  const id = new Array(n).fill(-1), groups = [];
  for (let s = 0; s < n; s += 1) {
    if (id[s] >= 0) continue;
    const g = groups.length, list = [];
    const add = (i) => { for (const j of mates[i].length ? mates[i] : [i]) if (id[j] < 0) { id[j] = g; list.push(j); } };
    add(s);
    if (!junction[s]) {
      for (let k = 0; k < list.length; k += 1) {
        for (const j of nb[list[k]]) if (id[j] < 0 && !junction[j]) add(j);
      }
    }
    groups.push(list);
  }
  // Nicht aufzählbar: ein Abbild des Modells (applyFixes) trägt den Zug mit, JSON und Vergleiche sehen ihn nie
  Object.defineProperty(model, "_chains", { value: { id, groups }, enumerable: false, configurable: true });
  return model._chains;
}

export const chainOf = (model, i) => {
  const c = chains(model);
  return c.groups[c.id[i]] || [i];
};

// Länge eines Zugs in Metern: Fläche durch Dicke (die Stücke einer dicken Kurve liegen quer übereinander, die Summe ihrer Längen wäre viel zu gross)
export function chainLength(model, list) {
  const P = list.map((i) => model.pieces[i]);
  // Gezählt wird die Wand, nicht das Rechteck (2.21.0: ein verschmolzenes Stück schliesst ein paar leere Zellen ein), die Dicke aus der Erkennung
  const area = P.reduce((s, p) => s + (p.a ?? (p.x1 - p.x0) * (p.y1 - p.y0)), 0);
  const thick = Math.max(1, median(P.map((p) => Math.min(p.x1 - p.x0, p.y1 - p.y0))), model.thick || 1);
  return (area / thick) * model.mpu;
}

// Gezeichnete Wand (2.3.0): ein Quader entlang der Strecke, auch schräg. Ecken in der Reihenfolge wie ein Rechteck auf dem Bild (für die Seitenflächen)
function wallCorners(x0, y0, x1, y1, t) {
  const len = Math.hypot(x1 - x0, y1 - y0) || 1;
  const dx = (x1 - x0) / len, dy = (y1 - y0) / len;
  const nx = -dy * (t / 2), ny = dx * (t / 2);
  return [[x0 - nx, y0 - ny], [x1 - nx, y1 - ny], [x1 + nx, y1 + ny], [x0 + nx, y0 + ny]];
}

// Abstand eines Punkts zur Strecke
function segDist(x, y, x0, y0, x1, y1) {
  const vx = x1 - x0, vy = y1 - y0, l2 = vx * vx + vy * vy || 1;
  const k = Math.max(0, Math.min(1, ((x - x0) * vx + (y - y0) * vy) / l2));
  return Math.hypot(x - (x0 + k * vx), y - (y0 + k * vy));
}

// Korrekturen des Nutzers (plans._floor_model), alles als Punkte auf dem Bild, damit sie eine neue Erkennung überstehen:
// hide [x, y] blendet das Stück aus, [x, y, 1] seinen ganzen Zug; heights [x, y, cm] gibt dem Stück eine eigene Höhe, [x, y, cm, 1] dem Zug;
// kinds [x, y, Art] ändert die Art einer Öffnung; walls [x0, y0, x1, y1, Dicke, cm?] sind gezeichnete Wände
export function applyFixes(model, fix = {}) {
  if (!model) return null;
  const P = model.pieces;
  const list = (v) => (Array.isArray(v) ? v : []);
  const targets = (q, whole) => {
    const o = ownerOf(P, q[0], q[1], 1);
    if (o < 0) return [];
    return whole ? chainOf(model, o) : [o];
  };
  const hidden = new Set(), hcm = new Map();
  for (const q of list(fix.hide)) for (const i of targets(q, q[2] === 1)) hidden.add(i);
  // Blöcke (2026-12-15): Punkte wie hide oder ein Rechteck (jedes Stück mit der Mitte darin)
  const blocks = new Set();
  for (const q of list(fix.blocks)) {
    if (!Array.isArray(q)) continue;
    if (q.length === 4) {
      if (validArea(q)) P.forEach((p, i) => { if (inArea(q, p)) blocks.add(i); });
    } else for (const i of targets(q, q[2] === 1)) blocks.add(i);
  }
  // Bereiche (2.5.0): ein Rechteck blendet alle Stücke mit der Mitte darin aus oder gibt ihnen eine Höhe (ein Eintrag statt eines Punkts je Stück)
  for (const a of list(fix.areas)) {
    if (!validArea(a)) continue;
    P.forEach((p, i) => {
      if (!inArea(a, p)) return;
      if (a.length === 4) hidden.add(i);
    });
  }
  // Höhen: erst ganze Züge, dann Bereiche (der spätere gilt), dann einzelne Stücke; ein Stück kann so immer eine eigene behalten
  for (const q of list(fix.heights)) if (q[3] === 1) for (const i of targets(q, true)) hcm.set(i, q[2]);
  for (const a of list(fix.areas)) if (validArea(a) && a.length === 5) P.forEach((p, i) => { if (inArea(a, p)) hcm.set(i, a[4]); });
  for (const q of list(fix.heights)) if (q[3] !== 1) for (const i of targets(q, false)) hcm.set(i, q[2]);
  // Ausschneiden (2.17.0, Wunsch des Nutzers 2026-12-14): ein Rechteck nimmt genau das weg, was darin liegt; ein Stück, das nur hineinragt, wird zugeschnitten
  // (parts: was übrig bleibt, leer = ganz weg), nie ganz entfernt
  const cuts = list(fix.cuts).filter(validCut);
  const partsOf = (p) => {
    if (!cuts.some((c) => c[0] < p.x1 && c[2] > p.x0 && c[1] < p.y1 && c[3] > p.y0)) return null;
    return cuts.reduce((acc, c) => acc.flatMap((q) => minusRect(q, c.slice(0, 4))), [[p.x0, p.y0, p.x1, p.y1]]).map(([x0, y0, x1, y1]) => ({ x0, y0, x1, y1 }));
  };
  const out = {
    ...model,
    cuts,
    pieces: P.map((p, i) => {
      const parts = partsOf(p);
      return { ...p, hidden: hidden.has(i), ...(hcm.has(i) ? { hcm: hcm.get(i) } : {}), ...(parts ? { parts } : {}), ...(blocks.has(i) ? { block: true } : {}) };
    }),
    openings: [
      ...model.openings.map((op, i) => {
        const k = list(fix.kinds).find(([x, y, kind]) => SET_KINDS.includes(kind) && ownerOf(model.openings, x, y, 2) === i);
        return { ...op, kind: k ? k[2] : op.auto, fixed: Boolean(k) };
      }),
      // Von Hand gesetzte Öffnungen (2.9.0) stehen hinter den erkannten: die Nummern der erkannten und der Wandstücke bleiben, wie sie sind
      ...manualOps(fix.ops),
    ],
    drawn: list(fix.walls).filter((w) => Array.isArray(w) && w.length >= 5 && w.slice(0, 5).every(Number.isFinite)).map(([x0, y0, x1, y1, t, cm, kind], i) => ({
      i, x0, y0, x1, y1, t, ...(Number.isFinite(cm) ? { hcm: cm } : {}), ...(kind === BLOCK ? { block: true } : {}), corners: wallCorners(x0, y0, x1, y1, t),
    })),
  };
  // Umgedreht (2.9.0): [x, y, n]; 1 = Anschlag am anderen Ende, 2 = öffnet zur anderen Seite, 3 = beides. Gilt für erkannte und gesetzte Öffnungen
  for (const q of list(fix.flips)) {
    if (!Array.isArray(q) || !validFlip(q[2])) continue;
    const i = ownerOf(flipOwners(out.openings), q[0], q[1], 2);
    if (i >= 0) out.openings[i] = flipped(out.openings[i], q[2]);
  }
  // Massstab von Hand (2.9.0): eine Strecke auf dem Bild und ihre wirkliche Länge schlagen die Schätzung aus der Türbreite
  const sc = scaleOf(fix.scale);
  if (sc) { out.mpu = sc; out.scaled = true; }
  if (model._chains) Object.defineProperty(out, "_chains", { value: model._chains, enumerable: false, configurable: true });
  return out;
}

// ----- Auf die Erkennung 2 umstellen (2.36.0) -----
// Korrekturen sind Punkte auf dem Bild; ein Punkt meinte bisher ein kleines Stück der alten Zerlegung. Bei den langen Stücken der neuen träfe er eine ganze
// Wand: ein ausgeblendeter Streifen an der Wandfläche blendete die Wand aus. Darum stellt ein gespeichertes Modell nie von selbst um, sondern der Nutzer
// im Editor (ein Schritt für "Rückgängig"), und die Korrekturen werden umgerechnet: was mit der alten Erkennung zu sehen war, soll mit der neuen möglichst
// gleich aussehen.
// - Unverändert bleibt, was nicht an Wandstücken hängt: gezeichnete Wände, von Hand gesetzte Öffnungen, Treppen und Möbel, Ausschnitte, Massstab, dazu
//   die Einstellungen (KEEP_KEYS).
// - Art, Umdrehen und Verknüpfung einer erkannten Öffnung gehen an die neue Öffnung, die die Mitte der alten enthält; gibt es sie nicht mehr (ein Streifen,
//   den die alte Erkennung für eine Öffnung hielt), fällt der Eintrag weg.
// - Ausgeblendet, eigene Höhe und Block je neuem Stück nach der Fläche der alten Stücke darunter: fast ganz ausgeblendet (UPG_ALL) bleibt ausgeblendet;
//   ein Teil wird dort über die ganze Tiefe der Wand ausgeschnitten (`cuts`), ausser es ist nur ein Streifen an der Wandfläche. Höhe und Block bekommt
//   das neue Stück, wenn die Mehrheit (UPG_MOST) seiner sichtbaren Fläche sie hatte: die kleinen Teile eines Zugs, die bisher "höher als andere" blieben,
//   gehen so mit ihrer Wand. Bereiche und Blöcke als Rechteck zählen dabei mit (sie wirken über die Mitte eines Stücks) und bleiben als Rechteck nur,
//   wenn sie mit den neuen Stücken noch dasselbe meinen. Unter einer gezeichneten Wand wird nie ausgeschnitten.
// Ergebnis { model: das neue Feld floor.model mit det 2, lost: so viele Korrekturen passten nicht mehr und fielen weg }
export const UPG_ALL = 0.9;
export const UPG_MOST = 0.5;
export const UPG_SLIVER = 4;
export function upgradeFix(oldModel, newModel, fix = {}, limit = 200) {
  const out = {};
  for (const k of [...KEEP_KEYS, "walls", "ops", "cuts", "scale", "thin"]) if (k in fix && k !== "det") out[k] = fix[k];
  out.det = 2;
  let lost = 0;
  // Öffnungen: der Punkt gehört einer erkannten (dann zur neuen) oder einer von Hand gesetzten (dann bleibt er)
  const oldOps = applyFixes(oldModel, { ops: fix.ops }).openings;
  const reopen = (x, y, all) => {
    const i = ownerOf(all ? oldOps : oldModel.openings, x, y, 2);
    if (i < 0 || Number.isInteger(oldOps[i].manual)) return [x, y];
    const [cx, cy] = [(oldOps[i].x0 + oldOps[i].x1) / 2, (oldOps[i].y0 + oldOps[i].y1) / 2];
    const q = newModel.openings.find((n) => n.horiz === oldOps[i].horiz && cx >= n.x0 && cx <= n.x1 && cy >= n.y0 && cy <= n.y1);
    return q ? center(q) : null;
  };
  const move = (list, at, all) => arr(list).flatMap((q) => {
    if (!Array.isArray(q) || q.length < at + 2) return [q];
    const pt = reopen(q[at], q[at + 1], all);
    if (!pt) { lost += 1; return []; }
    const next = q.slice();
    next[at] = pt[0];
    next[at + 1] = pt[1];
    return [next];
  });
  const kinds = move(fix.kinds, 0, false), flips = move(fix.flips, 0, true), links = move(fix.links, 1, true);
  // Wandstücke: der Zustand jedes alten Stücks aus allen Korrekturen (Punkte, Bereiche, Blöcke als Rechteck). Bereiche und Rechtecke wirken über die
  // Mitte eines Stücks: bei den langen Stücken der neuen Erkennung träfe ein Rechteck über einem Teil der Wand die ganze Wand oder nichts
  const f1 = applyFixes(oldModel, { hide: fix.hide, heights: fix.heights, blocks: fix.blocks, areas: fix.areas });
  const P2 = newModel.pieces;
  const want = P2.map(() => ({ hidden: false, high: -1, block: false }));
  const cuts = arr(fix.cuts).slice(), seen = new Set(cuts.map((c) => c.slice(0, 4).join()));
  const over = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
  const sliver = (p) => Math.min(p.x1 - p.x0, p.y1 - p.y0) <= UPG_SLIVER;
  // Unter einer gerade gezeichneten Wand wird nie ausgeschnitten: der Schnitt träfe auch sie (boxes), und wer ein Bruchstück ausblendete und die Wand
  // von Hand darüber zeichnete, hätte danach ein Loch in beiden
  const drawn = arr(fix.walls).filter((w) => Array.isArray(w) && w.length >= 5).map(([x0, y0, x1, y1, t]) => ({ x0: Math.min(x0, x1) - t / 2, y0: Math.min(y0, y1) - t / 2, x1: Math.max(x0, x1) + t / 2, y1: Math.max(y0, y1) + t / 2 }));
  const touched = f1.pieces.filter((p) => p.hidden || Number.isFinite(p.hcm) || p.block);
  const kept = new Set();
  if (touched.length) {
    P2.forEach((q, k) => {
      let all = 0, hid = 0, blk = 0;
      const byH = new Map(), parts = [];
      for (const p of f1.pieces) {
        const a = over(p, q);
        if (!a) continue;
        all += a;
        parts.push(p);
        if (p.hidden) { hid += a; continue; }
        const key = Number.isFinite(p.hcm) ? p.hcm : -1;
        byH.set(key, (byH.get(key) || 0) + a);
        if (p.block) blk += a;
      }
      if (!all) return;
      if (hid >= UPG_ALL * all) {
        want[k].hidden = true;
        for (const p of parts) kept.add(p);
        return;
      }
      const vis = all - hid;
      let best = -1, most = 0;
      for (const [h, a] of byH) if (a > most) { best = h; most = a; }
      want[k].high = most >= UPG_MOST * vis ? best : -1;
      want[k].block = blk >= UPG_MOST * vis;
      for (const p of parts) if (p.hidden || ((Number.isFinite(p.hcm) ? p.hcm : -1) === want[k].high && Boolean(p.block) === want[k].block)) kept.add(p);
      // Ein ausgeblendeter Teil der Wand wird ausgeschnitten, über die ganze Tiefe des neuen Stücks: entlang des Stücks jeder Abschnitt, in dem die
      // ausgeblendeten alten Stücke quer die Mehrheit sind (ein Streifen an der Wandfläche allein ist es nie: ihn gibt es nicht mehr, und ein Schnitt
      // nur neben ihm liesse wieder eine hauchdünne Wand stehen)
      const hidden = parts.filter((p) => p.hidden);
      if (!hidden.length) return;
      const horiz = q.x1 - q.x0 >= q.y1 - q.y0;
      const [a0, a1, c0, c1] = horiz ? [q.x0, q.x1, q.y0, q.y1] : [q.y0, q.y1, q.x0, q.x1];
      const span = (p) => (horiz ? [Math.max(a0, p.x0), Math.min(a1, p.x1), Math.max(0, Math.min(c1, p.y1) - Math.max(c0, p.y0))] : [Math.max(a0, p.y0), Math.min(a1, p.y1), Math.max(0, Math.min(c1, p.x1) - Math.max(c0, p.x0))]);
      const spans = hidden.map(span);
      const marks = [...new Set(spans.flatMap(([b0, b1]) => [b0, b1]))].sort((x, y) => x - y);
      let from = null;
      const emit = (to) => {
        if (from === null) return;
        const box = horiz ? [from, c0, to, c1] : [c0, from, c1, to];
        from = null;
        if (drawn.some((w) => over({ x0: box[0], y0: box[1], x1: box[2], y1: box[3] }, w) > 0) || seen.has(box.join())) return;
        seen.add(box.join());
        cuts.push(box);
      };
      for (let m = 0; m < marks.length - 1; m += 1) {
        const depth = spans.reduce((t, [b0, b1, d]) => t + (b0 <= marks[m] && b1 >= marks[m + 1] ? d : 0), 0);
        if (depth >= UPG_MOST * (c1 - c0)) { if (from === null) from = marks[m]; } else emit(marks[m]);
      }
      emit(marks[marks.length - 1]);
    });
    // Was nirgends mehr gilt: Stücke mit eigener Höhe oder Block, deren neue Wand mehrheitlich anders ist. Ein Streifen oder ein Stück, das es nicht
    // mehr gibt (ohne neues Stück darunter), zählt nicht als Verlust
    for (const p of touched) if (!kept.has(p) && !p.hidden && !sliver(p) && P2.some((q) => over(p, q) > 0)) lost += 1;
  }
  // Ein Bereich oder ein Block als Rechteck bleibt, wie er ist, wenn er mit den neuen Stücken noch dasselbe meint (jedes Stück mit der Mitte darin soll
  // genau das haben): ein Eintrag statt eines Punkts je Stück (eine schraffierte Treppe sind Hunderte). Sonst gelten die Punkte je Stück
  const done = P2.map(() => ({ hidden: false, high: false, block: false }));
  const within = (a) => P2.map((q, k) => k).filter((k) => inArea(a, P2[k]));
  const areas = arr(fix.areas).filter((a) => {
    if (!validArea(a)) return false;
    const list = within(a);
    if (!list.length) return false;
    if (a.length === 4) {
      if (!list.every((k) => want[k].hidden)) return false;
      for (const k of list) done[k].hidden = true;
    } else {
      if (!list.every((k) => want[k].hidden || want[k].high === a[4])) return false;
      for (const k of list) done[k].high = true;
    }
    return true;
  });
  const blocks = arr(fix.blocks).filter((q) => {
    if (!Array.isArray(q) || q.length !== 4 || !validArea(q)) return false;
    const list = within(q);
    if (!list.length || !list.every((k) => want[k].hidden || want[k].block)) return false;
    for (const k of list) done[k].block = true;
    return true;
  });
  const hide = [], heights = [];
  P2.forEach((q, k) => {
    const c = center(q);
    if (want[k].hidden) { if (!done[k].hidden) hide.push(c); return; }
    if (want[k].high >= 0 && !done[k].high) heights.push([...c, want[k].high]);
    if (want[k].block && !done[k].block) blocks.push(c);
  });
  const put = (k, list) => {
    if (list.length > limit) { lost += list.length - limit; list = list.slice(0, limit); }
    if (list.length) out[k] = list; else delete out[k];
  };
  put("kinds", kinds);
  put("flips", flips);
  put("links", links);
  put("hide", hide);
  put("heights", heights);
  put("blocks", blocks);
  put("areas", areas);
  put("cuts", cuts);
  return { model: out, lost };
}

// Meter je Planeinheit aus der Massstab-Strecke [x0, y0, x1, y1, cm]; null, wenn sie fehlt oder nicht taugt
export function scaleOf(sc) {
  if (!Array.isArray(sc) || sc.length !== 5 || !sc.every(Number.isFinite)) return null;
  const len = Math.hypot(sc[2] - sc[0], sc[3] - sc[1]);
  if (len < SCALE_MIN || sc[4] < SCALE_CM[0] || sc[4] > SCALE_CM[1]) return null;
  // Der ganze Plan (1000 Einheiten) wäre damit SCALE_PLAN_M breit: ein Tippfehler darf nie Wände ergeben, die tausende Einheiten hoch sind
  const mpu = sc[4] / 100 / len;
  return 1000 * mpu < SCALE_PLAN_M[0] || 1000 * mpu > SCALE_PLAN_M[1] ? null : mpu;
}

const validOp = (q) => Array.isArray(q) && (q.length === 5 || (q.length === 6 && ((FURN_H.includes(q[4]) && Number.isInteger(q[5]) && q[5] >= PIECE_H[0] && q[5] <= PIECE_H[1]) || (isStair(q[4]) && Number.isInteger(q[5]) && q[5] >= 0 && q[5] <= RAIL_MAX)))) && q.slice(0, 4).every(Number.isFinite) && q[2] - q[0] >= OP_MIN && q[3] - q[1] >= OP_MIN && OP_KINDS.includes(q[4]);

// Von Hand gesetzte Öffnungen als Öffnungen des Modells: Rechteck in der Wand, die lange Seite läuft mit der Wand; `manual` = Stelle in der Liste
function manualOps(ops) {
  const out = [];
  arr(ops).forEach((q, k) => {
    if (!validOp(q)) return;
    const [x0, y0, x1, y1, kind, cm] = q;
    const horiz = x1 - x0 >= y1 - y0;
    out.push({ x0, y0, x1, y1, horiz, inn: horiz ? [0, 1] : [1, 0], auto: kind, kind, fixed: false, manual: k, len: horiz ? x1 - x0 : y1 - y0, ...(Number.isInteger(cm) ? (isStair(kind) ? { rail: cm } : { hcm: cm }) : {}) });
  });
  return out;
}

// Scharnier einer Öffnung: das erkannte, sonst am Anfang der Öffnung, der Flügel geht nach innen auf (seit 2.22.0 auch für die Symbole der Karte)
export function hingeOf(op) {
  const horiz = op.horiz;
  const mid = horiz ? (op.y0 + op.y1) / 2 : (op.x0 + op.x1) / 2;
  const len = horiz ? op.x1 - op.x0 : op.y1 - op.y0;
  const hi = op.hinge;
  if (hi) return { x: horiz ? Math.min(op.x1, Math.max(op.x0, hi.x)) : mid, y: horiz ? mid : Math.min(op.y1, Math.max(op.y0, hi.y)), ux: hi.ux, uy: hi.uy, nx: hi.nx, ny: hi.ny, r: len };
  const [ux, uy] = horiz ? [1, 0] : [0, 1];
  const [nx, ny] = op.inn || (horiz ? [0, 1] : [1, 0]);
  return { x: horiz ? op.x0 : mid, y: horiz ? mid : op.y0, ux, uy, nx, ny, r: len };
}

// Türblatt einer Tür ohne Sensor (2.34.0, Wunsch des Nutzers 2026-12-18: "geschlossenes Türblatt", "pro Tür wählbar"): in `flips` die Bits 8 und 16 als Zahl
// 0 geschlossen, 1 angelehnt, 2 offen (3 gibt es nicht); Winkel in LEAF_DEG. Eine Tür mit Sensor folgt ihm (Bewegung) und zeichnet nie ein festes Blatt
export const LEAF_DEG = [0, 35, 75];
export const LEAF_KEYS = ["closed", "ajar", "open"];
export const leafOf = (n) => (Number.isInteger(n) ? Math.min(2, (n >> 3) & 3) : 0);
export const validFlip = (n) => Number.isInteger(n) && n >= 1 && n <= 23;

// Öffnung umdrehen: Bit 1 setzt den Anschlag ans andere Ende, Bit 2 lässt sie zur anderen Seite aufgehen (auch die Kipprichtung eines Fensters)
function flipped(op, n) {
  // Bit 4 (2.28.0): eine gesetzte Öffnung steht quer zu ihrer längeren Seite; so bleibt die Richtung, wenn man sie grösser oder kleiner zieht
  if (n & 4 && Number.isInteger(op.manual)) {
    const horiz = !op.horiz;
    op = { ...op, horiz, inn: horiz ? [0, 1] : [1, 0], len: horiz ? op.x1 - op.x0 : op.y1 - op.y0, hinge: undefined };
  }
  let h = hingeOf(op);
  let inn = op.inn || (op.horiz ? [0, 1] : [1, 0]);
  if (n & 1) h = { ...h, x: h.x + h.ux * h.r, y: h.y + h.uy * h.r, ux: -h.ux, uy: -h.uy };
  if (n & 2) { h = { ...h, nx: -h.nx, ny: -h.ny }; inn = [-inn[0] || 0, -inn[1] || 0]; }
  return { ...op, hinge: h, inn, flip: n, leaf: leafOf(n) };
}

// Umdrehen ändern: n = 0 nimmt den Eintrag weg
export function setFlip(flips, opening, n) {
  const c = center(opening);
  const keep = arr(flips).filter((q) => !(inBox(opening, q[0], q[1], 2)));
  return n ? [...keep, [...c, n]] : keep;
}

// Öffnung verschieben oder in der Grösse ändern (2.22.0, Wunsch des Nutzers 2026-12-17: "Durchgänge kann ich nicht verschieben", "die Breite selbst
// bestimmen"). `i` ist die Stelle in model.openings (mit allen Korrekturen), `box` das neue Rechteck. Kein neues Feld: eine von Hand gesetzte Öffnung
// ändert ihr Rechteck in `ops`; eine erkannte wird an ihrer Stelle zur Wand (`kinds` "wall") und steht als von Hand gesetzte Öffnung derselben Art am
// neuen Ort (sie schneidet die Wand selbst auf). Anschlag und Seite (`flips`) und eine Verknüpfung von Hand (`links`) gehen mit. Ergebnis: die neuen
// Listen { kinds, ops, flips, links } und `k`, die Stelle in `ops`; null, wenn das Rechteck nicht taugt (zu klein, ausserhalb, quer länger als lang)
export function reshapeOp(fix, model, i, box, H = Infinity, opts = {}) {
  const op = model?.openings?.[i];
  if (!op || !OP_KINDS.includes(op.kind)) return null;
  const [x0, y0, x1, y1] = box.map(Math.round);
  if (x1 - x0 < OP_MIN || y1 - y0 < OP_MIN || x0 < 0 || y0 < 0 || x1 > 1000 || y1 > H) return null;
  // Die Richtung hängt nie an der Form (2.28.0, Meldung des Nutzers 2026-12-17: "Objekte drehen sich beim Grösserziehen"): sie bleibt, ausser beim
  // ausdrücklichen Drehen (`opts.turn`, seit 2.27.0); weicht sie von der längeren Seite ab, trägt das Umdrehen Bit 4
  const horiz = opts.turn ? !op.horiz : Boolean(op.horiz);
  const quer = (x1 - x0 >= y1 - y0) !== horiz ? 4 : 0;
  const nb = { x0, y0, x1, y1 };
  const pt = pointIn(nb, op);
  const owners = flipOwners(model.openings);
  const mine = (x, y) => ownerOf(owners, x, y, 2) === i;
  let kinds = arr(fix.kinds), ops = arr(fix.ops).slice(), k, n;
  if (Number.isInteger(op.manual)) {
    k = op.manual;
    // Die eigene Höhe eines Möbels (2.31.0) bleibt beim Verschieben, Ziehen und Drehen
    // (seit 2.32.0 auch das Geländer einer Treppe)
    ops[k] = [x0, y0, x1, y1, op.kind, ...(Number.isInteger(op.hcm) ? [op.hcm] : Number.isInteger(op.rail) ? [op.rail] : [])];
    n = TOPPERS.includes(op.kind) ? 0 : ((op.flip || 0) & 3) | ((op.flip || 0) & 24) | quer; // das Türblatt (Bits 8 und 16, 2.34.0) bleibt
  } else {
    kinds = setKind(kinds, op, "wall", model.openings.filter((o) => !Number.isInteger(o.manual)));
    k = ops.length;
    ops.push([x0, y0, x1, y1, op.kind]);
    // Die neue Öffnung beginnt mit dem Anschlag am Anfang und geht zur Seite +y (+x) auf; umgedreht wird, was die erkannte anders hatte
    const h = hingeOf(op);
    const [ux, uy] = horiz ? [1, 0] : [0, 1], [nx, ny] = horiz ? [0, 1] : [1, 0];
    n = (h.ux * ux + h.uy * uy < 0 ? 1 : 0) | (h.nx * nx + h.ny * ny < 0 ? 2 : 0) | quer;
  }
  const flips = [...arr(fix.flips).filter((q) => !(Array.isArray(q) && mine(q[0], q[1]))), ...(n ? [[...pt, n]] : [])];
  const links = arr(fix.links).map((l) => (Array.isArray(l) && l.length >= 3 && mine(l[1], l[2]) ? [l[0], ...pt] : l));
  return { kinds, ops, flips, links, k };
}

// Ein Punkt in der neuen Öffnung, der nicht in der alten liegt (sonst gehörte ein Umdrehen oder eine Verknüpfung dort der alten, jetzt zur Wand
// geschlossenen); liegt die neue ganz in der alten, die Mitte (die kleinere gewinnt)
function pointIn(nb, old) {
  const cands = [[(nb.x0 + nb.x1) / 2, (nb.y0 + nb.y1) / 2]];
  if (old.x0 > nb.x0) cands.push([(nb.x0 + Math.min(old.x0, nb.x1)) / 2, (nb.y0 + nb.y1) / 2]);
  if (old.x1 < nb.x1) cands.push([(Math.max(old.x1, nb.x0) + nb.x1) / 2, (nb.y0 + nb.y1) / 2]);
  if (old.y0 > nb.y0) cands.push([(nb.x0 + nb.x1) / 2, (nb.y0 + Math.min(old.y0, nb.y1)) / 2]);
  if (old.y1 < nb.y1) cands.push([(nb.x0 + nb.x1) / 2, (Math.max(old.y1, nb.y0) + nb.y1) / 2]);
  const p = cands.find(([x, y]) => !inBox(old, x, y, 2.5)) || cands[0];
  return [Math.round(p[0]), Math.round(p[1])];
}

// Möbel oder Treppe duplizieren (2.38.0, Wunsch des Nutzers 2026-12-21: "in genau der gleichen Grösse"): ein neuer Eintrag in `ops` mit allem, was
// am Eintrag hängt (Art, eigene Höhe, Geländer), am Rechteck `box` (gleich gross wie das Original, das Fenster wählt den Platz daneben), und
// derselbe Wert in `flips` (Richtung, Seite, Liege des L-Sofas) an der Mitte der Kopie. Die Kopie darf das Original nicht überdecken: ein Punkt
// in `flips` gehört sonst womöglich dem falschen. Ergebnis { ops, flips, k } (k = Stelle in `ops`) oder null
// Die Punkte in `flips`, die der Öffnung i gehören, entfernen (2.38.0): nur ihre eigenen, nie die eines Möbels, auf dem eine Pflanze steht (setFlip nimmt
// alles im Rechteck weg)
export const dropFlips = (flips, model, i) => {
  const owners = flipOwners(model?.openings || []);
  return arr(flips).filter((q) => !(Array.isArray(q) && ownerOf(owners, q[0], q[1], 2) === i));
};

export function copyOp(fix, model, i, box, H = Infinity) {
  const op = model?.openings?.[i];
  const src = op && Number.isInteger(op.manual) ? arr(fix.ops)[op.manual] : null;
  if (!Array.isArray(src) || !isFree(op.kind)) return null;
  const [x0, y0, x1, y1] = box.map(Math.round);
  if (x1 - x0 < OP_MIN || y1 - y0 < OP_MIN || x0 < 0 || y0 < 0 || x1 > 1000 || y1 > H) return null;
  if (x0 < op.x1 + 2.5 && op.x0 - 2.5 < x1 && y0 < op.y1 + 2.5 && op.y0 - 2.5 < y1) return null;
  const ops = [...arr(fix.ops), [x0, y0, x1, y1, ...src.slice(4)]];
  const n = op.flip || 0;
  const flips = n ? [...arr(fix.flips), [Math.round((x0 + x1) / 2), Math.round((y0 + y1) / 2), n]] : arr(fix.flips).slice();
  return { ops, flips, k: ops.length - 1 };
}

// Öffnung von Hand setzen (ganze Zahlen im Bild), ihre Art ändern, sie entfernen
export function addOp(ops, x0, y0, x1, y1, kind) {
  return [...arr(ops), [Math.round(Math.min(x0, x1)), Math.round(Math.min(y0, y1)), Math.round(Math.max(x0, x1)), Math.round(Math.max(y0, y1)), OP_KINDS.includes(kind) ? kind : "door"]];
}
export const setOpKind = (ops, k, kind) => arr(ops).map((q, i) => (i === k && OP_KINDS.includes(kind) ? [...q.slice(0, 4), kind] : q));
export const removeOp = (ops, k) => arr(ops).filter((_, i) => i !== k);
// Eigene Höhe eines Möbels (2.31.0): cm setzen oder mit null die Standardhöhe; nur bei FURN_H, sonst unverändert
// Geländer einer Treppe (2.32.0): Code setzen (railCode); der Standard der Art wird nie gespeichert; nur bei Treppen, sonst unverändert
export const setOpRail = (ops, k, code) => arr(ops).map((q, i) => (i !== k || !isStair(q[4]) ? q : Number.isInteger(code) && code >= 0 && code <= RAIL_MAX && code !== RAIL_DEFAULT[q[4]] ? [...q.slice(0, 5), code] : q.slice(0, 5)));
export const setOpHeight = (ops, k, cm) => arr(ops).map((q, i) => (i !== k || !FURN_H.includes(q[4]) ? q : Number.isInteger(cm) ? [...q.slice(0, 5), Math.min(PIECE_H[1], Math.max(PIECE_H[0], cm))] : q.slice(0, 5)));

// Ausgeschnittene Rechtecke (2.17.0): [x0, y0, x1, y1] mit Fläche; ein Tipp hinein nimmt das kleinste wieder weg
// Mit 1 an fünfter Stelle schneidet es auch ein Loch in den Boden (2.17.0, Entscheid des Nutzers: Schalter "Auch den Boden ausschneiden", etwa für eine Treppe)
const validCut = (c) => Array.isArray(c) && (c.length === 4 || (c.length === 5 && c[4] === 1)) && c.slice(0, 4).every(Number.isFinite) && c[0] < c[2] && c[1] < c[3];
export function addCut(cuts, box, floor = false) {
  return [...arr(cuts).filter((c) => c.slice(0, 4).join() !== box.join()), floor ? [...box, 1] : [...box]];
}
export function cutAt(cuts, x, y) {
  let best = -1, area = Infinity;
  arr(cuts).forEach((c, i) => {
    const a = (c[2] - c[0]) * (c[3] - c[1]);
    if (validCut(c) && x >= c[0] && x <= c[2] && y >= c[1] && y <= c[3] && a < area) { best = i; area = a; }
  });
  return best;
}
export const removeCut = (cuts, k) => arr(cuts).filter((_, i) => i !== k);

// Rechteck a ohne Rechteck b: bis zu vier Rechtecke [x0, y0, x1, y1]
function minusRect(a, b) {
  const [ax0, ay0, ax1, ay1] = a, [bx0, by0, bx1, by1] = b;
  if (bx0 >= ax1 || bx1 <= ax0 || by0 >= ay1 || by1 <= ay0) return [a];
  const out = [];
  if (by0 > ay0) out.push([ax0, ay0, ax1, by0]);
  if (by1 < ay1) out.push([ax0, by1, ax1, ay1]);
  const y0 = Math.max(ay0, by0), y1 = Math.min(ay1, by1);
  if (bx0 > ax0) out.push([ax0, y0, bx0, y1]);
  if (bx1 < ax1) out.push([bx1, y0, ax1, y1]);
  return out;
}

// Was liegt an einem Punkt des Plans? Öffnungen zuerst (sie sind klein und liegen in der Wand), dann gezeichnete Wände, dann das kleinste Wandstück;
// tol in Planeinheiten. Ergebnis { type: "opening" | "drawn" | "piece", index }
export function pickAt(model, x, y, tol = 6) {
  if (!model) return null;
  const best = (items, type) => {
    let hit = null;
    items.forEach((r, index) => {
      if (!inBox(r, x, y, tol)) return;
      if (r.parts && !r.parts.some((q) => inBox(q, x, y, tol))) return; // ausgeschnitten (2.17.0)
      const area = (r.x1 - r.x0) * (r.y1 - r.y0);
      const d = Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.y0 - y, 0, y - r.y1));
      if (!hit || d < hit.d || (d === hit.d && area < hit.area)) hit = { type, index, d, area };
    });
    return hit;
  };
  const op = best(model.openings, "opening");
  if (op && op.d === 0) return op;
  let dr = null;
  (model.drawn || []).forEach((w, index) => {
    const d = Math.max(0, segDist(x, y, w.x0, w.y0, w.x1, w.y1) - w.t / 2);
    if (d <= tol && (!dr || d < dr.d)) dr = { type: "drawn", index, d };
  });
  if (dr && dr.d === 0) return dr;
  const piece = best(model.pieces, "piece");
  return [op, dr, piece].filter(Boolean).sort((a, b) => a.d - b.d)[0] || null;
}

const center = (r) => [Math.round((r.x0 + r.x1) / 2), Math.round((r.y0 + r.y1) / 2)];

// ----- Bereiche (2.5.0, Meldung des Nutzers 2026-12-10: eine schraffierte Treppe bestand aus über 200 Stücken, "Entfernen" scheiterte an der Grenze
// der Korrekturen): [x0, y0, x1, y1] blendet aus, [x0, y0, x1, y1, cm] gibt eine Höhe; gilt für jedes Stück, dessen Mitte darin liegt -----
function validArea(a) {
  return Array.isArray(a) && (a.length === 4 || a.length === 5) && a.every(Number.isFinite) && a[0] < a[2] && a[1] < a[3];
}
function inArea(a, p) {
  const x = (p.x0 + p.x1) / 2, y = (p.y0 + p.y1) / 2;
  return x >= a[0] && x <= a[2] && y >= a[1] && y <= a[3];
}
// Rechteck in ganzen Planeinheiten, im Bild (Höhe H)
export function areaBox(b, H) {
  const c = (v, hi) => Math.max(0, Math.min(hi, Math.round(v)));
  const x0 = c(Math.min(b[0], b[2]), 1000), x1 = c(Math.max(b[0], b[2]), 1000), y0 = c(Math.min(b[1], b[3]), H), y1 = c(Math.max(b[1], b[3]), H);
  return x1 > x0 && y1 > y0 ? [x0, y0, x1, y1] : null;
}
// Bereich zum Ausblenden anfügen (ein gleicher fällt vorher weg)
export function addHideArea(areas, box) {
  const list = arr(areas).filter((a) => !(a.length === 4 && a.slice(0, 4).join() === box.join()));
  return [...list, [...box]];
}
// Bereich mit Höhe: null nimmt jeden Höhenbereich weg, der ein Stück der Liste enthält
export function setAreaHeight(areas, model, box, pieces, cm) {
  const list = arr(areas).filter((a) => !(a.length === 5 && (a.slice(0, 4).join() === box.join() || (cm == null && pieces.some((i) => inArea(a, model.pieces[i]))))));
  return cm == null ? list : [...list, [...box, Math.round(cm)]];
}
// Wieder zeigen: jeder Bereich zum Ausblenden, der eines der Stücke enthält, fällt weg (alles darin kommt zurück)
export function showAreas(areas, model, pieces) {
  return arr(areas).filter((a) => !(a.length === 4 && pieces.some((i) => inArea(a, model.pieces[i]))));
}
// Ist das Stück über einen Bereich ausgeblendet?
export const hiddenByArea = (areas, model, i) => arr(areas).some((a) => validArea(a) && a.length === 4 && inArea(a, model.pieces[i]));
const arr = (v) => (Array.isArray(v) ? v : []);

// Trifft ein Punkt (der Liste hide oder heights) das Stück i? Ein Punkt mit Zug trifft jedes Stück seines Zugs
function hitsPiece(model, q, i, wholeFlag) {
  const o = ownerOf(model.pieces, q[0], q[1], 1);
  if (o < 0) return false;
  return q[wholeFlag] === 1 ? chainOf(model, o).includes(i) : o === i;
}

// Stück (whole: seinen ganzen Zug) aus- oder einblenden; Ergebnis ist die neue Liste der Punkte. Ein ausgeblendeter Zug kommt als Ganzes zurück
export function toggleHide(hide, model, i, whole = false) {
  const group = whole ? chainOf(model, i) : [i];
  const list = arr(hide);
  const keep = list.filter((q) => !group.some((g) => hitsPiece(model, q, g, 2)));
  if (keep.length < list.length) return keep;
  const p = model.pieces[i];
  return [...list, whole ? [...center(p), 1] : center(p)];
}

// Eigene Höhe in cm (null: wieder Raumhöhe) für das Stück oder seinen Zug; bei einem Zug fallen auch die Höhen seiner einzelnen Stücke weg
export function setHeight(heights, model, i, whole, cm) {
  const group = whole ? chainOf(model, i) : [i];
  const keep = arr(heights).filter((q) => {
    const o = ownerOf(model.pieces, q[0], q[1], 1);
    if (o < 0) return true;
    if (whole) return !group.includes(o) && !(q[3] === 1 && chainOf(model, o).includes(i));
    return !(q[3] !== 1 && o === i);
  });
  if (cm == null) return keep;
  const p = model.pieces[i];
  return [...keep, whole ? [...center(p), Math.round(cm), 1] : [...center(p), Math.round(cm)]];
}

// ----- Bereich markieren (2.4.0) -----
// Was liegt im Rechteck? Wandstücke und Öffnungen mit ihrer Mitte darin (auch ausgeblendete Stücke), gezeichnete Wände mit beiden Enden darin.
// Ergebnis { pieces, walls, openings } (Indizes)
export function pickBox(model, x0, y0, x1, y1) {
  if (!model) return { pieces: [], walls: [], openings: [] };
  const [a, b] = [Math.min(x0, x1), Math.max(x0, x1)], [c, d] = [Math.min(y0, y1), Math.max(y0, y1)];
  const inside = (x, y) => x >= a && x <= b && y >= c && y <= d;
  return {
    pieces: model.pieces.map((p, i) => (inside((p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2) ? i : -1)).filter((i) => i >= 0),
    walls: (model.drawn || []).filter((w) => inside(w.x0, w.y0) && inside(w.x1, w.y1)).map((w) => w.i),
    openings: model.openings.map((op, i) => (inside((op.x0 + op.x1) / 2, (op.y0 + op.y1) / 2) ? i : -1)).filter((i) => i >= 0),
  };
}

// Gruppen markierter Stücke: ein Zug, der ganz markiert ist, ist eine Gruppe (ein Punkt mit Zug), sonst jedes Stück für sich. Ergebnis [[Index, ganzer Zug]]
export function groupsOf(model, pieces) {
  const set = new Set(pieces);
  const done = new Set();
  const out = [];
  for (const i of pieces) {
    if (done.has(i)) continue;
    const chain = chainOf(model, i);
    const whole = chain.length > 1 && chain.every((j) => set.has(j));
    out.push([i, whole]);
    for (const j of whole ? chain : [i]) done.add(j);
  }
  return out;
}

// Eigene Höhe (null: Raumhöhe) für alle markierten Stücke
export function setHeights(heights, model, pieces, cm) {
  let list = arr(heights);
  for (const [i, whole] of groupsOf(model, pieces)) list = setHeight(list, model, i, whole, cm);
  return list;
}

// Markierte Stücke aus- (hide) oder wieder einblenden; einblenden nimmt jeden Punkt weg, der eines davon trifft (ein Zug kommt als Ganzes zurück)
export function hideMany(hide, model, pieces, on) {
  let list = arr(hide);
  if (!on) return list.filter((q) => !pieces.some((i) => hitsPiece(model, q, i, 2)));
  for (const [i, whole] of groupsOf(model, pieces)) {
    const group = whole ? chainOf(model, i) : [i];
    if (group.every((g) => list.some((q) => hitsPiece(model, q, g, 2)))) continue; // schon ausgeblendet: nie ein zweiter Punkt
    list = list.filter((q) => !(q[2] !== 1 && group.some((g) => hitsPiece(model, q, g, 2))));
    list = [...list, whole ? [...center(model.pieces[i]), 1] : center(model.pieces[i])];
  }
  return list;
}

// Art einer Öffnung festlegen; die erkannte Art nimmt die Korrektur wieder weg
export function setKind(kinds, opening, kind, openings = [opening]) {
  const i = openings.indexOf(opening);
  const list = arr(kinds).filter(([x, y]) => ownerOf(openings, x, y, 2) !== i);
  return !SET_KINDS.includes(kind) || kind === opening.auto ? list : [...list, [...center(opening), kind]];
}

// Gezeichnete Wände: anfügen, Höhe ändern, löschen (Index in der Liste)
export function addWall(walls, x0, y0, x1, y1, t, cm) {
  const w = [x0, y0, x1, y1, t].map((v) => Math.round(v));
  return [...arr(walls), cm == null ? w : [...w, Math.round(cm)]];
}
export function setWallHeight(walls, i, cm) {
  // Ein Block behält seine Art; ohne eigene Höhe steht er BLOCK_CM hoch (die Höhe ist dann im Eintrag, die Art braucht sie)
  return arr(walls).map((w, k) => {
    if (k !== i) return w;
    if (w[6] === BLOCK) return [...w.slice(0, 5), Math.round(cm ?? BLOCK_CM), BLOCK];
    return cm == null ? w.slice(0, 5) : [...w.slice(0, 5), Math.round(cm)];
  });
}
// Art einer gezeichneten Wand (2026-12-15): "block" oder "wall"; ein Block beginnt mit BLOCK_CM, eine Wand mit der Raumhöhe
export function setWallKind(walls, i, kind) {
  return arr(walls).map((w, k) => {
    if (k !== i || (kind === BLOCK) === (w[6] === BLOCK)) return w;
    return kind === BLOCK ? [...w.slice(0, 5), BLOCK_CM, BLOCK] : w.slice(0, 5);
  });
}
// Erkannte Stücke als Block (on) oder wieder als Wand: jeder Punkt oder Bereich, der eines davon trifft, fällt weg. Neu: mehrere Gruppen mit einer
// Markierung (box) als ein Rechteck (nie ein Punkt je Stück, wie Höhe und Ausblenden: _asArea), sonst je Gruppe ein Punkt (ein ganzer Zug mit 1)
export function setBlocks(blocks, model, pieces, on, box = null) {
  const hits = (q) => (Array.isArray(q) && q.length === 4 ? pieces.some((i) => inArea(q, model.pieces[i])) : pieces.some((i) => hitsPiece(model, q, i, 2)));
  const list = arr(blocks).filter((q) => !hits(q));
  // Was ein getroffener Eintrag sonst noch abdeckte, bleibt Block (2.18.1, Entscheid des Nutzers 2026-12-15): bis dahin nahm "Wand" an einem Stück das ganze
  // Rechteck einer Markierung oder den ganzen Zug zurück. Die übrigen Stücke kommen als ein Rechteck zurück, wenn es keines der genannten Stücke enthält,
  // sonst je Stück ein Punkt
  const named = new Set(pieces);
  const rest = new Set();
  for (const q of arr(blocks)) {
    if (!hits(q)) continue;
    const covered = q.length === 4 ? model.pieces.map((p, i) => (validArea(q) && inArea(q, p) ? i : -1)).filter((i) => i >= 0)
      : q[2] === 1 ? (() => { const o = ownerOf(model.pieces, q[0], q[1], 1); return o < 0 ? [] : chainOf(model, o); })() : [];
    for (const i of covered) if (!named.has(i)) rest.add(i);
  }
  if (rest.size) list.push(...restBlocks(model, [...rest], named));
  if (!on || !pieces.length) return list;
  const groups = groupsOf(model, pieces);
  if (box && groups.length > 1) return [...list, [...box]];
  return [...list, ...groups.map(([i, whole]) => (whole ? [...center(model.pieces[i]), 1] : center(model.pieces[i])))];
}
// Übrige Stücke eines Block-Eintrags: ein Rechteck um ihre Mitten, wenn keines der zurückgenommenen Stücke darin liegt, sonst je Stück ein Punkt
function restBlocks(model, rest, named) {
  if (rest.length > 1) {
    const cs = rest.map((i) => center(model.pieces[i]));
    const box = [Math.min(...cs.map((c) => c[0])) - 1, Math.min(...cs.map((c) => c[1])) - 1, Math.max(...cs.map((c) => c[0])) + 1, Math.max(...cs.map((c) => c[1])) + 1];
    const inside = model.pieces.map((p, i) => (inArea(box, p) ? i : -1)).filter((i) => i >= 0);
    if (inside.every((i) => !named.has(i)) && inside.every((i) => rest.includes(i))) return [box];
  }
  return rest.map((i) => center(model.pieces[i]));
}
export const removeWall = (walls, i) => arr(walls).filter((_, k) => k !== i);

// ----- Verknüpfung Sensor ↔ Öffnung (2.3.0) -----
// Tür-, Fenster- und Schloss-Sensoren gehören zur nächsten Öffnung passender Art bis LINK_M Meter weit (Schloss: Tür). Von Hand (links): [e, x, y] die
// Öffnung an diesem Punkt, [e] keine. marks: [{ e, x, y, kind }] auf dem Bild. Ergebnis: Map Sensor -> Index der Öffnung (nur verknüpfte)
const LINKABLE = { door: ["door", "pass", "slide", "garage", "balcony"], lock: ["door", "pass", "slide", "balcony"], window: ["window", "windowfull", "balcony"] };
export function linkMap(model, marks, links, o = M3) {
  const out = new Map();
  if (!model) return out;
  const manual = new Map(arr(links).filter((l) => Array.isArray(l) && typeof l[0] === "string").map((l) => [l[0], l.length >= 3 ? [l[1], l[2]] : null]));
  const R = o.LINK_M / model.mpu;
  for (const mk of marks || []) {
    if (manual.has(mk.e)) {
      const pt = manual.get(mk.e);
      const idx = pt ? ownerOf(model.openings, pt[0], pt[1], 2) : -1;
      if (idx >= 0) out.set(mk.e, idx);
      continue;
    }
    const want = LINKABLE[mk.kind];
    if (!want) continue;
    let best = -1, bd = Infinity;
    model.openings.forEach((op, i) => {
      if (!want.includes(op.kind)) return;
      const d = Math.hypot(Math.max(op.x0 - mk.x, 0, mk.x - op.x1), Math.max(op.y0 - mk.y, 0, mk.y - op.y1));
      if (d <= R && d < bd) { best = i; bd = d; }
    });
    if (best >= 0) out.set(mk.e, best);
  }
  return out;
}

// Verknüpfung ändern: opening = Öffnung (von Hand), null = keine, undefined = wieder automatisch
export function setLink(links, e, opening) {
  const keep = arr(links).filter((l) => l[0] !== e);
  if (opening === undefined) return keep;
  return [...keep, opening ? [e, ...center(opening)] : [e]];
}

// Höhen in Planeinheiten aus der Wandhöhe in Zentimetern (der Sturz nie höher als die Wand)
export function heights(model, wallCm = WALL_H_DEFAULT, o = M3) {
  const u = 1 / model.mpu;
  const wall = (Math.min(WALL_H_MAX, Math.max(WALL_H_MIN, wallCm)) / 100) * u;
  const lintel = Math.min(o.LINTEL * u, wall - 0.1 * u);
  return { u, wall, lintel, sill: Math.min(o.SILL * u, lintel - 0.3 * u), low: o.LOW * u, minWall: o.MIN_WALL * u };
}

// Eigene Höhe eines Stücks oder einer gezeichneten Wand in Planeinheiten (PIECE_H in cm)
const ownH = (cm, h) => (Number.isFinite(cm) ? (Math.min(PIECE_H[1], Math.max(PIECE_H[0], cm)) / 100) * h.u : h.wall);

// Alle Quader des Modells: [x0, y0, x1, y1, z0, z1, art, ecken?]. Ausgeblendete Wandstücke fehlen; eine Öffnung mit Art "wall" ist eine ganze Wand; über Türen
// und schmalen Durchgängen ein Sturz, unter und über Fenstern Brüstung und Sturz, dazwischen Glas (ausser in `o.paneless`: dort zeichnet die Ansicht den
// Flügel selbst, weil er kippt). Zu dünne Wände werden auf MIN_WALL verbreitert. Gezeichnete Wände tragen ihre Ecken (auch schräg)
// Treppe (2.22.0): Stufen vom Anfang (Anschlag, `hingeOf`) zum Ende. Nach oben: Quader der Art "stair", jede Stufe höher, die letzte an der Decke.
// Nach unten (seit 2.24.0 in 3D, Meldung des Nutzers 2026-12-17: "sieht so flach aus"): ein Loch im Boden (Art "hole", die Stufen im neunten Feld) und
// darunter echte Stufen, jede eine Stufenhöhe tiefer, dazu die Wände des Schachts. Alles unter dem Boden (z1 <= 0) zeichnet Scene3D nur durch das Loch
function stairBoxes(op, h) {
  const H = hingeOf(op);
  const n = stairSteps((h.wall / h.u) * 100);
  const rise = h.wall / n;
  const along = op.horiz ? [op.x0, op.x1] : [op.y0, op.y1];
  const down = op.kind === "stairdown";
  const bottom = -(n + 1) * rise;
  const out = down ? [[op.x0, op.y0, op.x1, op.y1, 0, 0, "hole", undefined, { stair: { x: H.x, y: H.y, ux: H.ux, uy: H.uy, len: H.r, n } }]] : [];
  for (let k = 0; k < n; k += 1) {
    // Stufe k liegt von k/n bis (k+1)/n der Länge, vom Anfang aus gezählt
    const a = H.ux + H.uy > 0 ? along[0] + (k * H.r) / n : along[1] - ((k + 1) * H.r) / n;
    const b = a + H.r / n;
    const [z0, z1] = down ? [bottom, -(k + 1) * rise] : [0, (h.wall * (k + 1)) / n];
    out.push(op.horiz ? [a, op.y0, b, op.y1, z0, z1, "stair"] : [op.x0, a, op.x1, b, z0, z1, "stair"]);
  }
  if (down) {
    // Wände des Schachts rund um das Loch: man sieht sie schräg durch das Loch
    const t = Math.max(1, 0.1 * h.u);
    for (const r of [[op.x0 - t, op.y0 - t, op.x1 + t, op.y0], [op.x0 - t, op.y1, op.x1 + t, op.y1 + t], [op.x0 - t, op.y0, op.x0, op.y1], [op.x1, op.y0, op.x1 + t, op.y1]]) out.push([...r, bottom, 0, "shaft"]);
  }
  // Geländer (seit 2.29.0 nach unten, seit 2.32.0 wählbar: Art und Seiten, nach oben und unten, `railOf`). Nach unten auf der Mitte der Schachtwände, nach
  // oben innen am Rand der Stufen, jede Stufe ein Stück in ihrer Höhe. Stäbe mit Eichenhandlauf, Glas mit Handlauf aus Stahl, Mauer in Weiss mit Abdeckung.
  // Nach oben nie über die Decke (die Treppe endet auf dem nächsten Stockwerk)
  const rail = railOf(op);
  if (rail.type) {
    const [a0, a1] = along, [c0, c1] = op.horiz ? [op.y0, op.y1] : [op.x0, op.x1];
    const R = (p0, p1, q0, q1, z0, z1, kind) => out.push(op.horiz ? [p0, q0, p1, q1, z0, z1, kind] : [q0, p0, q1, p1, z0, z1, kind]);
    const startLo = H.ux + H.uy > 0;
    const leftC0 = op.horiz ? H.ux > 0 : H.uy < 0; // links gesehen in Gehrichtung: die kleinere Querseite?
    const t = down ? Math.max(1, 0.1 * h.u) : 0;
    const ps = Math.max(0.6, 0.025 * h.u), gap = 0.12 * h.u, rh = 0.95 * h.u, hr = Math.max(1, 0.05 * h.u), gt = Math.max(0.5, 0.012 * h.u), tw = Math.max(1.2, 0.08 * h.u), cp = Math.max(0.8, 0.03 * h.u);
    const thick = rail.type === 3 ? tw : rail.type === 2 ? gt : ps;
    // Ein Stück Geländer: Lauf von lo bis hi (axis "p": entlang der Treppe bei Quermitte c, "q": quer bei Längsmitte c), unten bei zb, oben bei zb + höhe
    const piece = (axis, lo, hi, c, zb, height) => {
      const z1 = Math.min(zb + height, h.wall - 0.01 * h.u);
      if (z1 - zb < 0.3 * height || hi - lo < 1e-6) return;
      const rect = (l0, l1, w0, w1, za, zz, kind) => (axis === "p" ? R(l0, l1, w0, w1, za, zz, kind) : R(w0, w1, l0, l1, za, zz, kind));
      if (rail.type === 1) {
        const n = Math.max(1, Math.round((hi - lo) / gap));
        for (let k = 0; k <= n; k += 1) { const a = lo + ((hi - lo - ps) * k) / n; rect(a, a + ps, c - ps / 2, c + ps / 2, zb, z1 - hr / 2, "rail"); }
        rect(lo, hi, c - hr / 2, c + hr / 2, z1 - hr / 2, z1, "oak");
      } else if (rail.type === 2) {
        rect(lo, hi, c - gt / 2, c + gt / 2, zb, z1 - hr * 0.6, "glass");
        rect(lo, hi, c - hr * 0.35, c + hr * 0.35, z1 - hr * 0.6, z1, "steel");
      } else {
        rect(lo, hi, c - tw / 2, c + tw / 2, zb, z1 - cp, "white");
        rect(lo, hi, c - tw / 2 - cp * 0.3, c + tw / 2 + cp * 0.3, z1 - cp, z1, "stone");
      }
    };
    // Mitte der Längsseiten (quer) und der Enden (längs)
    const qc = (side) => ((side === "left") === leftC0 ? (down ? c0 - t / 2 : c0 + thick / 2) : down ? c1 + t / 2 : c1 - thick / 2);
    const [r0, r1] = down ? (startLo ? [a0, a1 + t] : [a0 - t, a1]) : [a0, a1];
    for (const side of ["left", "right"]) {
      if (!rail.sides.includes(side)) continue;
      if (down) piece("p", r0, r1, qc(side), 0, rh);
      else {
        // Stufe für Stufe: das Stück steht auf der Stufe und steigt mit ihr
        const n = stairSteps((h.wall / h.u) * 100);
        for (let k = 0; k < n; k += 1) {
          const lo = startLo ? a0 + (k * H.r) / n : a1 - ((k + 1) * H.r) / n;
          piece("p", lo, lo + H.r / n, qc(side), (h.wall * (k + 1)) / n, rh);
        }
      }
    }
    if (down) {
      const endA = startLo ? a1 + t / 2 : a0 - t / 2, startA = startLo ? a0 - t / 2 : a1 + t / 2;
      if (rail.sides.includes("end")) piece("q", c0 - t / 2, c1 + t / 2, endA, 0, rh);
      if (rail.sides.includes("start")) piece("q", c0 - t / 2, c1 + t / 2, startA, 0, rh);
    }
  }
  return out;
}

// Richtung des Esstischs (2.30.0): entlang der längeren Seite seines Platzes, bei Gleichstand waagrecht; Karte und 3D gleich
export const diningHoriz = (op) => op.x1 - op.x0 >= op.y1 - op.y0;

// Esstisch (2.25.0): Tisch in der Mitte der Tiefe, je drei Stühle an den Längsseiten. Stühle als [p0, p1, q0, q1, aussen (-1 an c0, 1 an c1)]
// in Lauf (p) und Tiefe (q); dieselbe Teilung für Karte und 3D
export function diningParts(a0, a1, c0, c1, m) {
  const L = a1 - a0, D = c1 - c0;
  const cd = Math.min(D * 0.26, m(0.5));
  const w = Math.min(m(0.45), (L / 3) * 0.78);
  const chairs = [];
  for (let k = 0; k < 3; k += 1) {
    const mid = a0 + ((k + 0.5) * L) / 3;
    chairs.push([mid - w / 2, mid + w / 2, c0, c0 + cd * 0.9, -1], [mid - w / 2, mid + w / 2, c1 - cd * 0.9, c1, 1]);
  }
  return { cd, table: [c0 + cd, c1 - cd], chairs };
}

// Möbel (2.23.0) als Quader; seit 2.29.0 (Wunsch des Nutzers 2026-12-17: "mit viel mehr Liebe", "es ist alles nur angedeutet") aus vielen Teilen in
// eigenen Materialien (MATS: Eiche, Nussbaum, Lack, Polster, Bettwäsche, Stein, Chrom, Keramik). Jedes Möbel wird in eigenen Koordinaten gebaut: p vom
// Kopfende (Anfang `u` aus hingeOf) entlang der Länge, q von hinten (Rücken, Wand) nach vorn (`n`), Höhen in Metern über m(). Küche und Esstisch rechnen
// in der Länge wie ihre Karte vom Anfang des Rechtecks (diningParts). Jedes Teil bleibt im Rechteck des Möbels und unter der Decke; zuerst kommt ein weicher Schatten
// (Art "shadow", nur im Boden gemalt, nie ein Quader)
// `base` (2.38.0, Wunsch des Nutzers 2026-12-21: "eine Pflanze auf ein Möbel stellen"): das Möbel steht so hoch (Planeinheiten), etwa die Pflanze auf
// dem Sideboard; dann ohne eigenen Schatten auf dem Boden (das Möbel darunter wirft ihn)
// `face` (2.39.0): vorn liegt auf der Seite der grösseren c-Werte (true) oder der kleineren (false), statt aus hingeOf (TV-Gerät: wie das Möbel darunter
// oder weg von der Wand)
function furnitureBoxes(op, h, base = 0, face = null) {
  const m = (v) => v * h.u;
  const H = hingeOf(op);
  // Der Esstisch hat seine Stühle immer an den langen Kanten (seit 2.30.0, Entscheid des Nutzers 2026-12-17), unabhängig von der gespeicherten Richtung
  const horiz = op.kind === "dining" ? diningHoriz(op) : op.horiz;
  const [a0, a1] = horiz ? [op.x0, op.x1] : [op.y0, op.y1], [c0, c1] = horiz ? [op.y0, op.y1] : [op.x0, op.x1];
  const L = a1 - a0, D = c1 - c0;
  // Küche und Esstisch rechnen in der Länge wie ihre Karte vom Anfang des Rechtecks (Spüle, Kochfeld, Stühle); die Front der Küche folgt "Umdrehen"
  // wie auf der Karte, der Esstisch ist in der Tiefe gleich
  const front = face ?? (op.kind === "dining" || (horiz ? H.ny : H.nx) >= 0); // vorn = grössere c-Werte
  const fwd = op.kind === "kitchen" || op.kind === "dining" || H.ux + H.uy > 0; // Kopfende bei a0
  const ceil = h.wall - m(0.02);
  // Eigene Höhe (2.31.0) bei Schrank, Kommode, Sideboard und Kühlschrank: die ganze Höhe des Möbels, nie über die Decke
  const own = FURN_H.includes(op.kind) && Number.isInteger(op.hcm) ? Math.min(ceil, m(op.hcm / 100)) : null;
  const top = own ?? Math.min(h.wall - m(0.05), m(2.1));
  const out = [];
  // Ein Teil: p0..p1 vom Kopfende, q0..q1 von hinten, z0..z1 in Planeinheiten; was über das Rechteck oder die Decke hinausragte, wird abgeschnitten
  const add = (p0, p1, q0, q1, z0, z1, kind) => {
    [p0, p1, q0, q1] = [Math.max(0, p0), Math.min(L, p1), Math.max(0, q0), Math.min(D, q1)];
    [z0, z1] = [Math.max(0, z0) + base, Math.min(ceil, z1 + base)];
    if (!(p1 - p0 > 1e-6 && q1 - q0 > 1e-6 && z1 - z0 > 1e-6)) return;
    const [x0, x1] = fwd ? [a0 + p0, a0 + p1] : [a1 - p1, a1 - p0];
    const [y0, y1] = front ? [c0 + q0, c0 + q1] : [c1 - q1, c1 - q0];
    out.push(horiz ? [x0, y0, x1, y1, z0, z1, kind] : [y0, x0, y1, x1, z0, z1, kind]);
  };
  // Vier Beine der Kante s in den Ecken des Rechtecks p0..p1 × q0..q1
  const legs = (p0, p1, q0, q1, s, z1, kind, z0 = 0) => {
    for (const p of [p0, p1 - s]) for (const q of [q0, q1 - s]) add(p, p + s, q, q + s, z0, z1, kind);
  };
  // Becken (Wanne, Lavabo, WC, Dusche): vier Ränder zwischen aussen o und innen i ([p0, p1, q0, q1]); der Boden darunter reicht bis in die Mitte der
  // Ränder, damit seine Seiten nie in derselben Fläche wie die Ränder liegen
  const ring = (o, i, z0, z1, kind) => {
    add(o[0], o[1], o[2], i[2], z0, z1, kind);
    add(o[0], o[1], i[3], o[3], z0, z1, kind);
    add(o[0], i[0], i[2], i[3], z0, z1, kind);
    add(i[1], o[1], i[2], i[3], z0, z1, kind);
  };
  const floorIn = (o, i, z0, z1, kind) => add((o[0] + i[0]) / 2, (o[1] + i[1]) / 2, (o[2] + i[2]) / 2, (o[3] + i[3]) / 2, z0, z1, kind);
  // Stuhl: Beine aus Nussbaum, Sitz aus Eiche mit Polster, Lehne hinten (q0) oder vorn (q1)
  const chair = (p0, p1, q0, q1, backAtQ0) => {
    const s = Math.min(m(0.035), (p1 - p0) / 8, (q1 - q0) / 8), bt = Math.min(m(0.03), (q1 - q0) * 0.12);
    legs(p0 + s * 0.5, p1 - s * 0.5, q0 + s * 0.5, q1 - s * 0.5, s, m(0.43), "walnut");
    add(p0, p1, q0, q1, m(0.43), m(0.46), "oak");
    add(p0 + s, p1 - s, backAtQ0 ? q0 + bt : q0 + s, backAtQ0 ? q1 - s : q1 - bt, m(0.46), m(0.5), "cushion");
    // Lehne: zwei Pfosten bis oben, dazwischen das Brett
    const [b0, b1] = backAtQ0 ? [q0, q0 + bt] : [q1 - bt, q1];
    add(p0, p0 + s, b0, b1, m(0.46), m(0.88), "oak");
    add(p1 - s, p1, b0, b1, m(0.46), m(0.88), "oak");
    add(p0 + s, p1 - s, b0, b1, m(0.62), m(0.86), "oak");
  };
  // Fronten mit Fugen und Griffen: n Felder von p0 bis p1 in der Höhe z0..z1, vor dem Korpus (der bis D - 2 cm reicht)
  const fd = Math.min(m(0.018), D * 0.05);
  const fronts = (p0, p1, n, z0, z1, handle = "bar") => {
    const g = Math.min(m(0.004), (p1 - p0) / 60), w = (p1 - p0) / n;
    for (let k = 0; k < n; k += 1) {
      const f0 = p0 + k * w + g, f1 = p0 + (k + 1) * w - g;
      add(f0, f1, D - fd, D - fd * 0.3, z0 + g, z1 - g, "front");
      if (handle === "bar") {
        const hw = Math.min(m(0.07), w * 0.25), mid = (f0 + f1) / 2;
        add(mid - hw, mid + hw, D - fd * 0.3, D, z1 - g - m(0.045), z1 - g - m(0.03), "steel");
      } else {
        const hp = k % 2 ? f0 + m(0.035) : f1 - m(0.05);
        add(hp, hp + m(0.015), D - fd * 0.3, D, (z0 + z1) / 2 - m(0.2), (z0 + z1) / 2 + m(0.2), "steel");
      }
    }
  };
  // Ein TV-Gerät an der Wand wirft keinen Schatten auf den Boden: ein Schatten ohne Fläche führt nur sein Stück an (Scene3D, pieceOf)
  if (!base && op.kind === "tvset") out.push([(op.x0 + op.x1) / 2, (op.y0 + op.y1) / 2, (op.x0 + op.x1) / 2, (op.y0 + op.y1) / 2, 0, 0, "shadow"]);
  else if (!base) out.push(horiz ? [op.x0 + L * 0.02, op.y0 + D * 0.02, op.x1 - L * 0.02, op.y1 - D * 0.02, 0, 0, "shadow"] : [op.x0 + D * 0.02, op.y0 + L * 0.02, op.x1 - D * 0.02, op.y1 - L * 0.02, 0, 0, "shadow"]);
  switch (op.kind) {
    case "sofa": {
      // Füsse, Unterbau, Armlehnen, Rücken, Sitz- und Rückenkissen, zwei Zierkissen
      const s = Math.min(m(0.05), L / 10, D / 8), arm = Math.min(m(0.17), L * 0.15), bt = Math.min(m(0.16), D * 0.2), g = m(0.012);
      legs(s, L - s, s, D - s, s, m(0.1), "walnut");
      add(0, L, 0, D, m(0.1), m(0.3), "fabric");
      add(0, arm, 0, D, m(0.1), m(0.6), "fabric");
      add(L - arm, L, 0, D, m(0.1), m(0.6), "fabric");
      add(arm, L - arm, 0, bt, m(0.3), m(0.8), "fabric");
      const n = Math.max(1, Math.min(4, Math.round((L - 2 * arm) / m(0.65)))), w = (L - 2 * arm) / n, bc = Math.min(m(0.16), D * 0.2);
      for (let k = 0; k < n; k += 1) {
        const p0 = arm + k * w;
        add(p0 + g, p0 + w - g, bt + bc, D - g, m(0.3), m(0.45), "cushion");
        add(p0 + g, p0 + w - g, bt, bt + bc, m(0.3), m(0.76), "cushion");
      }
      if (L - 2 * arm > m(1.1) && D > m(0.6)) {
        const pw = Math.min(m(0.4), (L - 2 * arm) / 4);
        add(arm + 2 * g, arm + pw, bt + bc, bt + bc + m(0.12), m(0.45), m(0.68), "accent");
        add(L - arm - pw, L - arm - 2 * g, bt + bc, bt + bc + m(0.12), m(0.45), m(0.68), "accent");
      }
      break;
    }
    case "sofal": {
      // L-Sofa (2.32.0, Wunsch des Nutzers 2026-12-18): Rücken über die ganze Länge, Armlehne am Kopfende, am anderen Ende die Liege bis nach vorn
      const s = Math.min(m(0.05), L / 12, D / 10), arm = Math.min(m(0.17), L * 0.1), bt = Math.min(m(0.16), D * 0.14), g = m(0.012);
      const ds = Math.min(m(0.95), D * 0.6), cw = Math.min(m(0.95), L * 0.38), bc = Math.min(m(0.16), ds * 0.2);
      legs(s, L - s, s, ds - s, s, m(0.1), "walnut");
      legs(L - cw + s, L - s, ds, D - s, s, m(0.1), "walnut");
      add(0, L, 0, ds, m(0.1), m(0.3), "fabric");
      add(L - cw, L, ds, D, m(0.1), m(0.3), "fabric");
      add(0, arm, 0, ds, m(0.1), m(0.6), "fabric");
      add(L - arm, L, 0, D, m(0.1), m(0.6), "fabric");
      add(arm, L - arm, 0, bt, m(0.3), m(0.8), "fabric");
      const n = Math.max(1, Math.min(4, Math.round((L - cw - arm) / m(0.65)))), w = (L - cw - arm) / n;
      for (let k = 0; k < n; k += 1) {
        const p0 = arm + k * w;
        add(p0 + g, p0 + w - g, bt + bc, ds - g, m(0.3), m(0.45), "cushion");
        add(p0 + g, p0 + w - g, bt, bt + bc, m(0.3), m(0.76), "cushion");
      }
      // Die Liege: ein langes Sitzkissen bis nach vorn, dahinter das Rückenkissen
      add(L - cw + g, L - arm - g, bt + bc, D - g, m(0.3), m(0.45), "cushion");
      add(L - cw + g, L - arm - g, bt, bt + bc, m(0.3), m(0.76), "cushion");
      if (L - cw - arm > m(1.0) && ds > m(0.6)) add(arm + 2 * g, arm + Math.min(m(0.4), (L - cw - arm) / 4), bt + bc, bt + bc + m(0.12), m(0.45), m(0.68), "accent");
      break;
    }
    case "table": {
      // Platte, Zargen zwischen den Beinen, vier Beine
      const s = Math.min(m(0.06), L / 8, D / 8), i = Math.min(m(0.05), L / 10, D / 10), z = m(0.72), t = Math.min(m(0.022), s * 0.4);
      add(0, L, 0, D, z, m(0.76), "oak");
      legs(i, L - i, i, D - i, s, z, "walnut");
      const q = i + (s - t) / 2;
      add(i + s, L - i - s, q, q + t, m(0.64), z, "oak");
      add(i + s, L - i - s, D - q - t, D - q, m(0.64), z, "oak");
      add(q, q + t, i + s, D - i - s, m(0.64), z, "oak");
      add(L - q - t, L - q, i + s, D - i - s, m(0.64), z, "oak");
      break;
    }
    case "dining": {
      // Esstisch (2.25.0) mit sechs Stühlen nach diningParts (wie die Karte), Lehne aussen
      const { table, chairs } = diningParts(0, L, 0, D, m);
      const [t0, t1] = table;
      const s = Math.min(m(0.07), L / 8, (t1 - t0) / 6), i = Math.min(m(0.06), L / 10);
      add(0, L, t0, t1, m(0.72), m(0.76), "oak");
      legs(i, L - i, t0 + i, t1 - i, s, m(0.72), "walnut");
      for (const [p0, p1, q0, q1, outer] of chairs) chair(p0, p1, q0, q1, outer < 0);
      break;
    }
    case "chair":
      chair(0, L, 0, D, true);
      break;
    case "tv": {
      // Fernseher (2.37.0, Wunsch des Nutzers 2026-12-20): Lowboard aus weissem Lack mit Eichenplatte, Fronten und Füssen; darauf auf einem Fuss der
      // Bildschirm, der nach vorn schaut (q1). Seine Breite folgt dem Möbel bis 1,45 m, das Bild 16 : 9
      const s = Math.min(m(0.04), L / 12, D / 6), zb = m(0.06), zt = m(0.44), zp = m(0.47);
      legs(s, L - s, s, D - s, s, zb, "walnut");
      add(0, L, 0, D - fd, zb, zt, "white");
      fronts(0, L, L > m(1.2) ? 3 : 2, zb + m(0.02), zt - m(0.02));
      add(0, L, 0, D, zt, zp, "oak");
      const w = Math.min(L * 0.9, m(1.45)), sh = w * (9 / 16), t = Math.min(m(0.045), D * 0.12), qm = D * 0.45, p0 = (L - w) / 2;
      const bw = Math.min(w * 0.35, m(0.36)), bd = Math.min(D * 0.55, m(0.22));
      add(L / 2 - bw / 2, L / 2 + bw / 2, qm - bd / 2, qm + bd / 2, zp, zp + m(0.015), "black");
      add(L / 2 - Math.min(m(0.03), w / 20), L / 2 + Math.min(m(0.03), w / 20), qm - t * 1.4, qm - t * 0.5, zp + m(0.015), zp + m(0.12), "black");
      const z0 = zp + m(0.08);
      add(p0, p0 + w, qm - t * 0.5, qm + t * 0.5, z0, z0 + sh, "black");
      const b = Math.min(m(0.012), w / 40);
      add(p0 + b, p0 + w - b, qm + t * 0.5, qm + t * 0.5 + Math.min(m(0.004), t * 0.2), z0 + b, z0 + sh - b, "screen");
      break;
    }
    case "tvset": {
      // TV-Gerät (2.39.0, Wunsch des Nutzers 2026-12-21: "ein TV, Wandmontage oder auf Möbel"): auf einem Möbel (base) steht es auf einem Fuss, sonst
      // hängt es an der Wand hinten (q0) auf einer Halterung, die Mitte des Bilds auf 1,25 m. Bild 16 : 9 über fast die ganze Länge, nie über die Decke
      const w = L * 0.96, sh = Math.min(w * (9 / 16), ceil - base - m(0.15)), t = Math.min(m(0.045), D * 0.3), p0 = (L - w) / 2, b = Math.min(m(0.012), w / 40);
      const screen = (qb, z0) => {
        add(p0, p0 + w, qb, qb + t, z0, z0 + sh, "black");
        add(p0 + b, p0 + w - b, qb + t, qb + t + Math.min(m(0.004), t * 0.2), z0 + b, z0 + sh - b, "screen");
      };
      if (base) {
        const qm = D * 0.45, bw = Math.min(w * 0.35, m(0.36)), bd = Math.min(D * 0.8, m(0.22));
        add(L / 2 - bw / 2, L / 2 + bw / 2, qm - bd / 2, qm + bd / 2, 0, m(0.015), "black");
        add(L / 2 - Math.min(m(0.03), w / 20), L / 2 + Math.min(m(0.03), w / 20), qm - t * 1.4, qm - t * 0.5, m(0.015), m(0.12), "black");
        screen(qm - t * 0.5, m(0.08));
      } else {
        const zc = Math.max(sh / 2 + m(0.3), Math.min(m(1.25), ceil - sh / 2 - m(0.1)));
        add(L / 2 - Math.min(m(0.15), w / 4), L / 2 + Math.min(m(0.15), w / 4), 0, Math.min(m(0.03), D * 0.2), zc - Math.min(m(0.12), sh / 4), zc + Math.min(m(0.12), sh / 4), "steel");
        screen(Math.min(m(0.03), D * 0.2), zc - sh / 2);
      }
      break;
    }
    case "plant": {
      // Pflanze (2.37.0, Wunsch des Nutzers 2026-12-20): Topf aus Terrakotta mit Rand und Erde, ein Stamm, darüber Blätter in Lagen, abwechselnd quer und
      // längs und heller und dunkler, damit sie von allen Seiten buschig wirkt. Höhe mit der Grösse, nie über 1,9 m (der Schrank bleibt das Höchste)
      const S = Math.min(L, D), pc = L / 2, qc = D / 2;
      const ps = S * 0.62, ph = Math.min(m(0.42), S * 0.75), rim = Math.min(m(0.025), S * 0.05);
      // Auf einem Möbel (base) nie über die Decke: sie wird dann kleiner, der Topf bleibt
      const H = Math.max(ph * 1.2, Math.min(m(1.9), ceil - base - m(0.03), Math.max(ph * 1.6, Math.max(L, D) * 2.2)));
      add(pc - ps / 2, pc + ps / 2, qc - ps / 2, qc + ps / 2, 0, ph - rim, "pot");
      add(pc - ps / 2 - rim, pc + ps / 2 + rim, qc - ps / 2 - rim, qc + ps / 2 + rim, ph - rim, ph, "pot");
      add(pc - ps / 2 + rim, pc + ps / 2 - rim, qc - ps / 2 + rim, qc + ps / 2 - rim, ph - rim * 2, ph + Math.min(m(0.008), rim * 0.4), "soil");
      const st = Math.min(m(0.025), S * 0.06), z1 = ph + (H - ph) * 0.25;
      add(pc - st / 2, pc + st / 2, qc - st / 2, qc + st / 2, ph, z1 + m(0.02), "walnut");
      // Lagen von unten nach oben: breit, dann schmaler; je Lage ein Blatt quer und eines längs in verschiedenen Längen (nie dieselbe Fläche)
      const n = 4, lh = (H - z1) / n;
      for (let k = 0; k < n; k += 1) {
        const r = (L / 2) * (1 - k * 0.17), rq = (D / 2) * (1 - k * 0.17), th = 0.38 - k * 0.04;
        const za = z1 + k * lh, zb = za + lh * (k === n - 1 ? 1 : 1.25);
        const [ka, kb] = k % 2 ? ["leafdark", "leaf"] : ["leaf", "leafdark"];
        add(pc - r, pc + r, qc - rq * th, qc + rq * th, za, zb, ka);
        add(pc - r * th * 1.1, pc + r * th * 1.1, qc - rq * 0.93, qc + rq * 0.93, za + lh * 0.12, zb - lh * 0.08, kb);
      }
      break;
    }
    case "bed": {
      // Füsse, Rahmen, Kopfteil mit Polster, Matratze, Decke mit umgeschlagenem Laken, Kissen
      const s = Math.min(m(0.06), L / 12, D / 10), hb = Math.min(m(0.07), L * 0.06), up = Math.min(m(0.05), L * 0.04), i = Math.min(m(0.03), D / 20);
      legs(hb + s, L - s, s, D - s, s, m(0.1), "walnut");
      add(hb, L, 0, D, m(0.1), m(0.3), "oak");
      add(0, hb, 0, D, 0, m(1.0), "oak");
      add(hb, hb + up, m(0.06), D - m(0.06), m(0.42), m(0.9), "fabric");
      add(hb + up, L - i, i, D - i, m(0.3), m(0.52), "linen");
      const d0 = hb + (L - hb) * 0.34;
      add(d0, L - i * 0.5, i * 0.5, D - i * 0.5, m(0.5), m(0.57), "duvet");
      add(d0, d0 + Math.min(m(0.22), L * 0.1), i * 0.5, D - i * 0.5, m(0.57), m(0.59), "linen");
      const n = D > m(1.2) ? 2 : 1, g = m(0.07), pw = (D - (n + 1) * g) / n, pl = Math.min(m(0.4), L * 0.2);
      for (let k = 0; k < n; k += 1) add(hb + up + m(0.06), hb + up + m(0.06) + pl, g + k * (pw + g), g + k * (pw + g) + pw, m(0.52), m(0.64), "linen");
      break;
    }
    case "dresser": {
      // Sockel, Korpus in Lack, Deckplatte aus Eiche, drei Reihen Schubladen mit Griffen
      const hh = own ?? Math.min(top, m(0.87)), b = Math.min(m(0.08), hh * 0.12), z1 = hh - Math.min(m(0.03), hh * 0.05);
      add(m(0.03), L - m(0.03), m(0.02), D - m(0.06), 0, b, "walnut");
      add(0, L, 0, D - m(0.02), b, z1, "white");
      add(0, L, 0, D, z1, hh, "oak");
      // Schubladen etwa 25 cm hoch, eine bis sechs Reihen
      const n = Math.max(1, Math.min(4, Math.round(L / m(0.6)))), rows = Math.max(1, Math.min(6, Math.round((z1 - b) / m(0.25)))), rh = (z1 - b) / rows;
      for (let r = 0; r < rows; r += 1) fronts(0, L, n, b + r * rh, b + (r + 1) * rh);
      break;
    }
    case "shelf": {
      // Gestell (2.38.0, Wunsch des Nutzers 2026-12-21: "Kellergestell", Bild eines Holzregals): unbehandelte Kiefer, Felder von etwa 85 cm; an jedem
      // Ende und zwischen den Feldern eine Leiter aus zwei Pfosten (vorn und hinten) mit Sprossen unter jedem Tablar, die Tablare liegen dazwischen.
      // Füsse aus Stahl. Höhe wie beim Schrank (Standard 1,8 m, eigene Höhe möglich, nie über die Decke)
      const hh = own ?? Math.min(top, m(1.8));
      const s = Math.min(m(0.045), L / 8, D / 4), ft = m(0.015), bt = Math.min(m(0.022), hh / 40), rt = Math.min(m(0.028), hh / 30);
      const bays = Math.max(1, Math.round(L / m(0.85)));
      const posts = Array.from({ length: bays + 1 }, (_, k) => (k === 0 ? 0 : k === bays ? L - s : (k * L) / bays - s / 2));
      const z0 = m(0.12), z1 = hh - bt, n = Math.max(3, Math.round((z1 - z0) / m(0.42)) + 1);
      const levels = Array.from({ length: n }, (_, k) => z0 + ((z1 - z0) * k) / (n - 1));
      for (const p of posts) {
        for (const q of [0, D - s]) {
          add(p + s * 0.15, p + s * 0.85, q + s * 0.15, q + s * 0.85, 0, ft, "steel");
          add(p, p + s, q, q + s, ft, hh, "pine");
        }
        for (const z of levels) add(p + s * 0.2, p + s * 0.8, s, D - s, z - rt, z, "pine");
      }
      for (let k = 0; k < bays; k += 1) {
        const p0 = posts[k] + s, p1 = posts[k + 1];
        for (const z of levels) add(p0, p1, m(0.008), D - m(0.008), z, z + bt, "pine");
      }
      break;
    }
    case "island": {
      // Kücheninsel (2.38.0, Wunsch des Nutzers 2026-12-21: "eine Erweiterung ohne Spülbecken und Herd"): wie die Küchenzeile Sockel, Unterschränke mit
      // Fronten und die Arbeitsplatte aus Stein, ohne Spüle, Kochfeld und Oberschränke; die Platte steht hinten etwas über (Sitzplatz)
      const over = Math.min(m(0.25), D * 0.28);
      add(0, L, over + m(0.02), D - m(0.06), 0, m(0.1), "black");
      add(0, L, over, D - m(0.02), m(0.1), m(0.86), "white");
      fronts(0, L, Math.max(1, Math.round(L / m(0.6))), m(0.1), m(0.86));
      add(0, L, 0, D, m(0.86), m(0.9), "stone");
      break;
    }
    case "wardrobe": {
      // Sockel, Korpus, Türen mit Fugen und Stangengriffen, Kranz aus Eiche
      const b = m(0.08);
      add(m(0.03), L - m(0.03), m(0.02), D - m(0.06), 0, b, "walnut");
      add(0, L, 0, D - m(0.02), b, top - m(0.03), "white");
      add(0, L, 0, D, top - m(0.03), top, "oak");
      fronts(0, L, Math.max(1, Math.min(6, Math.round(L / m(0.5)))), b, top - m(0.03), "post");
      break;
    }
    case "sideboard": {
      // Metallfüsse, Korpus aus Eiche, helle Fronten mit Griffen
      const hh = own ?? Math.min(top, m(0.765)), s = Math.min(m(0.03), L / 12, D / 8), b = Math.min(m(0.16), hh * 0.21), z1 = hh - Math.min(m(0.025), hh * 0.04);
      legs(m(0.04), L - m(0.04), m(0.04), D - m(0.06), s, b, "steel");
      add(0, L, 0, D - m(0.02), b, z1, "oak");
      add(0, L, 0, D, z1, hh, "oak");
      fronts(0, L, Math.max(2, Math.min(5, Math.round(L / m(0.55)))), b + m(0.02), z1 - m(0.02));
      break;
    }
    case "desk": {
      // Platte, Metallwange, Schubladenkorpus am Kopfende, Bildschirm hinten
      const z = m(0.72), sw = Math.min(m(0.04), L / 20), cw = Math.min(m(0.42), L * 0.32);
      add(0, L, 0, D, z, m(0.75), "oak");
      add(L - sw - m(0.03), L - m(0.03), m(0.04), D - m(0.04), 0, z, "steel");
      if (cw > m(0.2)) {
        add(m(0.03), m(0.03) + cw, m(0.05), D - m(0.06), 0, m(0.68), "white");
        const rh = m(0.62) / 3;
        for (let r = 0; r < 3; r += 1) {
          const z0 = m(0.04) + r * rh, z1 = m(0.04) + (r + 1) * rh - m(0.006);
          add(m(0.035), m(0.025) + cw, D - m(0.06), D - m(0.045), z0, z1, "front");
          add(m(0.03) + cw / 2 - m(0.05), m(0.03) + cw / 2 + m(0.05), D - m(0.045), D - m(0.03), z1 - m(0.045), z1 - m(0.03), "steel");
        }
      } else add(m(0.03), m(0.03) + sw, m(0.04), D - m(0.04), 0, z, "steel");
      if (L > m(0.9) && D > m(0.5)) {
        const mc = L / 2, mw = Math.min(m(0.3), L * 0.25);
        add(mc - m(0.1), mc + m(0.1), m(0.08), m(0.22), m(0.75), m(0.765), "steel");
        add(mc - m(0.02), mc + m(0.02), m(0.12), m(0.15), m(0.765), m(1.0), "steel");
        add(mc - mw, mc + mw, m(0.09), m(0.115), m(0.96), m(1.3), "black");
      }
      break;
    }
    case "kitchen": {
      // Sockel, Unterschränke mit Fronten, Arbeitsplatte aus Stein, Spüle mit Armatur und Kochfeld an der Stelle der Karte, Oberschränke
      add(0, L, m(0.02), D - m(0.06), 0, m(0.1), "black");
      add(0, L, 0, D - m(0.02), m(0.1), m(0.86), "white");
      fronts(0, L, Math.max(1, Math.round(L / m(0.6))), m(0.1), m(0.86));
      add(0, L, 0, D, m(0.86), m(0.9), "stone");
      const cq = D / 2, r0 = Math.min(D * 0.3, L * 0.1);
      const s0 = L * 0.18, s1 = s0 + 2.2 * r0;
      add(s0, s1, cq - r0, cq + r0, m(0.9), m(0.904), "steel");
      add(s0 + r0 * 0.15, s1 - r0 * 0.15, cq - r0 * 0.85, cq + r0 * 0.85, m(0.904), m(0.906), "steeldark");
      const sc = (s0 + s1) / 2, tq = Math.max(m(0.02), cq - r0 - m(0.06));
      add(sc - m(0.018), sc + m(0.018), tq - m(0.018), tq + m(0.018), m(0.9), m(1.18), "steel");
      add(sc - m(0.015), sc + m(0.015), tq - m(0.015), Math.min(cq, tq + m(0.22)), m(1.15), m(1.18), "steel");
      const hob = L * 0.72, rr = Math.min(D * 0.12, L * 0.04);
      add(hob - 2.6 * rr, hob + 2.6 * rr, cq - 2.6 * rr, cq + 2.6 * rr, m(0.9), m(0.905), "black");
      for (const [dp, dq] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const cp = hob + dp * rr * 1.3, cc = cq + dq * rr * 1.3, r = rr * 0.8;
        add(cp - r, cp + r, cc - r, cc + r, m(0.905), m(0.907), "steeldark");
      }
      if (top > m(2.0)) {
        const ud = Math.min(m(0.35), D * 0.6), uz0 = m(1.45), uz1 = Math.min(top - m(0.02), m(2.15)), n = Math.max(1, Math.round(L / m(0.6))), w = L / n, g = m(0.004);
        add(0, L, 0, ud - m(0.02), uz0, uz1, "white");
        for (let k = 0; k < n; k += 1) {
          add(k * w + g, (k + 1) * w - g, ud - m(0.02), ud - m(0.004), uz0 + g, uz1 - g, "front");
          add(k * w + w / 2 - m(0.07), k * w + w / 2 + m(0.07), ud - m(0.004), ud + m(0.012), uz0 + m(0.03), uz0 + m(0.045), "steel");
        }
      }
      break;
    }
    case "fridge": {
      // Edelstahl, zwei Türen mit Fuge, Stangengriffe
      // Ab 1,2 m zwei Türen (Kühl- und Gefrierteil), darunter eine (Kühlschrank unter der Arbeitsplatte)
      const z1 = own ?? Math.min(top, m(1.85)), d = Math.min(m(0.03), D * 0.06), g = m(0.006), hp = L - Math.min(m(0.07), L * 0.15);
      add(0, L, 0, D - d, 0, z1, "inox");
      if (z1 >= m(1.2)) {
        const split = z1 * 0.62;
        add(g, L - g, D - d, D - d * 0.3, m(0.03), split - g, "inoxfront");
        add(g, L - g, D - d, D - d * 0.3, split + g, z1 - g, "inoxfront");
        add(hp, hp + m(0.02), D - d * 0.3, D, split - m(0.45), split - m(0.08), "steel");
        add(hp, hp + m(0.02), D - d * 0.3, D, split + m(0.08), Math.min(z1 - m(0.06), split + m(0.4)), "steel");
      } else {
        add(g, L - g, D - d, D - d * 0.3, Math.min(m(0.03), z1 * 0.05), z1 - g, "inoxfront");
        add(hp, hp + m(0.02), D - d * 0.3, D, z1 * 0.45, z1 - Math.min(m(0.08), z1 * 0.15), "steel");
      }
      break;
    }
    case "toilet": {
      // Spülkasten mit Drücker hinten, Sockel, Schüssel mit Rand und Wasser
      const tk = Math.min(m(0.17), D * 0.3);
      add(L * 0.08, L * 0.92, 0, tk, m(0.3), m(0.8), "ceramic");
      add(L * 0.38, L * 0.62, tk * 0.3, tk * 0.65, m(0.8), m(0.81), "steel");
      add(L * 0.28, L * 0.72, tk * 0.4, D * 0.8, 0, m(0.32), "ceramic");
      const o = [L * 0.1, L * 0.9, tk, D], i = [L * 0.24, L * 0.76, tk + (D - tk) * 0.15, D - (D - tk) * 0.14];
      add(o[0], o[1], o[2], o[3], m(0.3), m(0.36), "ceramic");
      ring(o, i, m(0.36), m(0.42), "ceramic");
      floorIn(o, i, m(0.36), m(0.375), "water");
      break;
    }
    case "basin": {
      // Unterschrank aus Eiche mit Fronten, Waschtisch aus Keramik mit vertieftem Becken, Armatur hinten
      add(m(0.02), L - m(0.02), 0, D - m(0.02), m(0.42), m(0.8), "oak");
      fronts(m(0.02), L - m(0.02), L > m(0.8) ? 2 : 1, m(0.43), m(0.79));
      const o = [0, L, 0, D], i = [L * 0.16, L * 0.84, D * 0.3, D * 0.86];
      ring(o, i, m(0.8), m(0.86), "ceramic");
      floorIn(o, i, m(0.8), m(0.815), "ceramicIn");
      const tq = D * 0.14;
      add(L / 2 - m(0.018), L / 2 + m(0.018), tq - m(0.018), tq + m(0.018), m(0.86), m(1.0), "steel");
      add(L / 2 - m(0.015), L / 2 + m(0.015), tq - m(0.015), Math.min(D * 0.45, tq + m(0.16)), m(0.97), m(1.0), "steel");
      break;
    }
    case "shower": {
      // Flache Wanne mit Rand und Ablauf, Glaswände vorn und am Kopfende zwischen Profilen aus Chrom, Brausestange mit Kopf und Griff
      const gt = Math.min(top, m(2.0)), gw = Math.min(m(0.01), D / 30, L / 30), pr = m(0.025), r = Math.min(m(0.04), L / 10, D / 10);
      const o = [0, L, 0, D], i = [r, L - r, r, D - r];
      ring(o, i, 0, m(0.06), "ceramic");
      floorIn(o, i, 0, m(0.035), "ceramicIn");
      add(L / 2 - m(0.04), L / 2 + m(0.04), D / 2 - m(0.04), D / 2 + m(0.04), m(0.035), m(0.038), "steel");
      // Glas zwischen den Profilen (oben, in der Ecke), nie in derselben Fläche wie sie
      add(pr, L, D - pr / 2 - gw / 2, D - pr / 2 + gw / 2, m(0.06), gt - pr, "pane");
      add(pr / 2 - gw / 2, pr / 2 + gw / 2, 0, D - pr, m(0.06), gt - pr, "pane");
      add(0, pr, D - pr, D, m(0.06), gt, "steel");
      add(pr, L, D - pr, D, gt - pr, gt, "steel");
      add(0, pr, 0, D - pr, gt - pr, gt, "steel");
      const sp = L - Math.min(m(0.12), L * 0.2);
      add(sp, sp + m(0.025), m(0.015), m(0.04), m(0.9), gt - m(0.06), "steel");
      add(sp - m(0.09), Math.min(sp + m(0.115), L - m(0.01)), m(0.04), m(0.24), gt - m(0.1), gt - m(0.08), "steel");
      add(sp - m(0.04), Math.min(sp + m(0.065), L - m(0.01)), m(0.01), m(0.06), m(1.0), m(1.07), "steel");
      break;
    }
    case "bathtub": {
      // Wanne mit Wänden und Rand, vertieftem Boden, Ablauf und Armatur am Fussende (wie der Abfluss auf der Karte)
      const t = Math.min(m(0.07), D * 0.12, L * 0.06);
      const o = [0, L, 0, D], i = [t, L - t, t, D - t];
      ring(o, i, 0, m(0.55), "ceramic");
      floorIn(o, i, 0, m(0.14), "ceramicIn");
      add(L - t - m(0.14), L - t - m(0.06), D / 2 - m(0.035), D / 2 + m(0.035), m(0.14), m(0.143), "steel");
      add(L - t * 0.7, L - t * 0.2, D / 2 - m(0.02), D / 2 + m(0.02), m(0.55), m(0.67), "steel");
      add(L - m(0.17), L - t * 0.2, D / 2 - m(0.018), D / 2 + m(0.018), m(0.64), m(0.67), "steel");
      break;
    }
    default:
      add(0, L, 0, D, 0, top, BLOCK);
  }
  return out;
}

// Rahmen einer Öffnung (2.29.0) in der Art "frame": Fenster und Balkontür mit Blendrahmen in der Ebene des Glases (Seiten, oben, unten), ein breites Fenster
// mit Pfosten (nicht, wenn der Flügel sich bewegt), innen und aussen eine Fensterbank; Tür, Schiebetür und Garagentor mit einer Zarge, die ein wenig vor
// die Wand steht. r ist das Rechteck der Öffnung (fat), sill die Brüstung. Kein Flügel: der zeigt nur an verknüpften Öffnungen ihren Zustand (plan._dyn3d)
function frameBoxes(op, r, h, sill, moving) {
  const out = [];
  const [x0, y0, x1, y1] = r;
  const [a0, a1] = op.horiz ? [x0, x1] : [y0, y1], [c0, c1] = op.horiz ? [y0, y1] : [x0, x1];
  const len = a1 - a0, mid = (c0 + c1) / 2, dep = c1 - c0;
  const R = (p0, p1, q0, q1, z0, z1) => { if (p1 - p0 > 1e-6 && q1 - q0 > 1e-6 && z1 - z0 > 1e-6) out.push(op.horiz ? [p0, q0, p1, q1, z0, z1, "frame"] : [q0, p0, q1, p1, z0, z1, "frame"]); };
  if (op.kind === "door" || op.kind === "slide" || op.kind === "garage") {
    const zw = Math.min(0.04 * h.u, len / 8), over = 0.012 * h.u;
    R(a0, a0 + zw, c0 - over, c1 + over, 0, h.lintel);
    R(a1 - zw, a1, c0 - over, c1 + over, 0, h.lintel);
    R(a0 + zw, a1 - zw, c0 - over, c1 + over, h.lintel - zw, h.lintel);
    return out;
  }
  const fw = Math.min(0.06 * h.u, len / 6), fd = Math.min(0.08 * h.u, dep * 0.9);
  const [q0, q1] = [mid - fd / 2, mid + fd / 2];
  R(a0, a0 + fw, q0, q1, sill, h.lintel);
  R(a1 - fw, a1, q0, q1, sill, h.lintel);
  R(a0 + fw, a1 - fw, q0, q1, h.lintel - fw, h.lintel);
  R(a0 + fw, a1 - fw, q0, q1, sill, sill + (sill > 0 ? fw : Math.min(fw, 0.03 * h.u)));
  if (!moving && op.kind !== "balcony" && len > 1.3 * h.u) R((a0 + a1) / 2 - fw * 0.4, (a0 + a1) / 2 + fw * 0.4, q0, q1, sill, h.lintel);
  if (sill > 0) { const over = 0.04 * h.u; R(a0, a1, c0 - over, c1 + over, sill, sill + 0.025 * h.u); }
  return out;
}

// Worauf jede Pflanze steht (2.38.0): Map Stelle der Pflanze in model.openings -> { z, under } (Höhe der obersten Fläche und Stelle des Möbels) für
// jede Pflanze, deren Mitte auf einem anderen Möbel (nie einer Pflanze) liegt. `fb` nimmt die gebauten Möbel auf (boxes() braucht sie danach)
function plantBases(model, h, fb = new Map()) {
  return topBases(model, h, fb);
}
// Worauf steht, was auf einem Möbel stehen kann (TOPPERS), und wohin es schaut: Map Stelle -> { z, under, face }. z und under nur auf einem Möbel
// (sonst 0 und -1). face: ein TV-Gerät auf einem Möbel schaut wie dessen Front (gleiche Richtung) oder sonst wie hingeOf; an der Wand weg von der
// nächsten Wand hinter seinen Längsseiten. Eine Pflanze steht ohne Möbel einfach auf dem Boden (nicht in der Liste)
function topBases(model, h, fb = new Map()) {
  const furnOf = (j) => {
    if (!fb.has(j)) fb.set(j, furnitureBoxes(model.openings[j], h));
    return fb.get(j);
  };
  const out = new Map();
  const frontOf = (o) => { const H = hingeOf(o); return (o.horiz ? H.ny : H.nx) >= 0; };
  model.openings.forEach((op, i) => {
    if (!TOPPERS.includes(op.kind)) return;
    const cx = (op.x0 + op.x1) / 2, cy = (op.y0 + op.y1) / 2;
    let z = 0, under = -1;
    model.openings.forEach((o, j) => {
      if (j === i || TOPPERS.includes(o.kind) || !isFurniture(o.kind) || !inBox(o, cx, cy, 0)) return;
      for (const b of furnOf(j)) if (b[6] !== "shadow" && cx >= b[0] && cx <= b[2] && cy >= b[1] && cy <= b[3] && b[5] > z) { z = b[5]; under = j; }
    });
    if (op.kind === "plant") {
      if (under >= 0) out.set(i, { z, under, face: null });
      return;
    }
    let face;
    if (under >= 0) {
      const o = model.openings[under];
      face = Boolean(o.horiz) === Boolean(op.horiz) ? (o.kind === "dining" ? true : frontOf(o)) : frontOf(op);
    } else {
      // An der Wand: die nächste Wand (Stück oder gezeichnete Wand) hinter einer Längsseite ist hinten
      const hz = Boolean(op.horiz), [a0, a1] = hz ? [op.x0, op.x1] : [op.y0, op.y1], [c0, c1] = hz ? [op.y0, op.y1] : [op.x0, op.x1], mid = (c0 + c1) / 2;
      let d0 = Infinity, d1 = Infinity;
      const walls = [...(model.pieces || []).filter((p) => !p.hidden && !p.block), ...(model.drawn || []).filter((w) => !w.block)];
      for (const r of walls) {
        const [p0, p1] = hz ? [Math.min(r.x0, r.x1), Math.max(r.x0, r.x1)] : [Math.min(r.y0, r.y1), Math.max(r.y0, r.y1)];
        const [q0, q1] = hz ? [Math.min(r.y0, r.y1), Math.max(r.y0, r.y1)] : [Math.min(r.x0, r.x1), Math.max(r.x0, r.x1)];
        if (p1 < a0 || p0 > a1) continue;
        if (q0 < mid) d0 = Math.min(d0, Math.max(0, c0 - q1));
        if (q1 > mid) d1 = Math.min(d1, Math.max(0, q0 - c1));
      }
      face = d0 === Infinity && d1 === Infinity ? frontOf(op) : d0 <= d1;
    }
    out.set(i, { z, under, face });
  });
  return out;
}

// Für die Karte des Fensters (2.39.0): worauf steht, was auf einem Möbel stehen kann, und wohin es schaut (topBases)
export const topInfo = (model, wallCm = WALL_H_DEFAULT) => topBases(model, heights(model, wallCm));

// Pflanzen wandern mit (2.38.0, Wunsch des Nutzers 2026-12-21: "Pflanze soll mitwandern, wenn ich das Möbel verschiebe"): wird das Möbel an Stelle i
// nur verschoben (gleich gross), gehen die Pflanzen, die darauf stehen, um denselben Weg mit. `ops` sind die neuen Einträge (etwa aus reshapeOp),
// `box` das neue Rechteck des Möbels; Drehen oder Ziehen an einem Griff nimmt sie nicht mit
export function carryPlants(ops, model, i, box, wallCm = WALL_H_DEFAULT, H = Infinity) {
  const op = model?.openings?.[i];
  if (!op || !isFurniture(op.kind) || TOPPERS.includes(op.kind) || !Array.isArray(ops)) return ops;
  const [x0, y0, x1, y1] = box.map(Math.round);
  const dx = x0 - op.x0, dy = y0 - op.y0;
  if ((!dx && !dy) || x1 - x0 !== op.x1 - op.x0 || y1 - y0 !== op.y1 - op.y0) return ops;
  const on = [...plantBases(model, heights(model, wallCm)).entries()].filter(([, b]) => b.under === i).map(([p]) => model.openings[p].manual).filter(Number.isInteger);
  if (!on.length) return ops;
  // Nie aus dem Plan (eine Pflanze darf über den Rand ihres Möbels ragen): am Rand bleibt sie stehen
  const move = (q) => {
    const mx = Math.min(Math.max(dx, -q[0]), 1000 - q[2]), my = Math.min(Math.max(dy, -q[1]), H - q[3]);
    return [q[0] + mx, q[1] + my, q[2] + mx, q[3] + my, ...q.slice(4)];
  };
  return ops.map((q, k) => (on.includes(k) && Array.isArray(q) ? move(q) : q));
}

export function boxes(model, wallCm = WALL_H_DEFAULT, o = M3, extra = {}) {
  const h = heights(model, wallCm, o);
  const out = [];
  const fat = (r) => {
    let { x0, y0, x1, y1 } = r;
    if (x1 - x0 < h.minWall) { const m = (x0 + x1) / 2; x0 = m - h.minWall / 2; x1 = m + h.minWall / 2; }
    if (y1 - y0 < h.minWall) { const m = (y0 + y1) / 2; y0 = m - h.minWall / 2; y1 = m + h.minWall / 2; }
    return [x0, y0, x1, y1];
  };
  // Von Hand gesetzte Öffnungen (2.9.0) schneiden ihre Lücke in die Wandstücke und in gerade gezeichnete Wände
  // Ausgeschnittene Rechtecke des Nutzers (2.17.0) wirken wie eine Öffnung ohne Sturz
  const userCuts = (model.cuts || []).map((c) => c.slice(0, 4));
  const cuts = [...model.openings.filter((op) => Number.isInteger(op.manual) && !isFree(op.kind)).map((op) => fat(op)), ...userCuts];
  // Ein Block (2026-12-15) ist keine Wand: nur Ausschneiden wirkt auf ihn, nie eine von Hand gesetzte Öffnung
  const cutsOf = (block) => (block ? userCuts : cuts);
  const cut = (r, block = false) => cutsOf(block).reduce((list, c) => list.flatMap((q) => minusRect(q, c)), [r]);
  // Höhe und Art: ein Block ohne eigene Höhe steht BLOCK_CM hoch
  const pieceH = (x) => (x.block ? ownH(Number.isFinite(x.hcm) ? x.hcm : BLOCK_CM, h) : ownH(x.hcm, h));
  const pieceKind = (x) => (x.block ? BLOCK : "wall");
  // Das neunte Feld nennt die Herkunft ({ p: Wandstück } oder { w: gezeichnete Wand }): ein aufgeschnittenes Stück ergibt mehrere Quader (2.11.0)
  model.pieces.forEach((p, i) => { if (!p.hidden) for (const q of p.parts || [p]) for (const r of cut(fat(q), p.block)) out.push([...r, 0, pieceH(p), pieceKind(p), undefined, { p: i }]); });
  // Erkennung 2 (2.36.0, Meldung des Nutzers 2026-12-19: "kleine Teile ... sind höher als andere"): Sturz, Brüstung und eine zur Wand gemachte Öffnung
  // sind so hoch wie die Wand, in der sie sitzen (bisher immer Raumhöhe: über jeder Tür einer niedrigen Wand stand ein Klotz bis zur Decke). Eine erkannte
  // Öffnung kennt die Stücke an ihren Enden (`sides`), eine von Hand gesetzte sitzt im Stück oder in der gezeichneten Wand unter ihrer Mitte. Ist die Wand
  // dort ausgeblendet, zeichnet die Öffnung nichts
  const wallTop = (op) => {
    if (model.det !== 2) return h.wall;
    let list = [];
    if (Number.isInteger(op.manual)) {
      const [cx, cy] = [(op.x0 + op.x1) / 2, (op.y0 + op.y1) / 2];
      const i = ownerOf(model.pieces, cx, cy, 1);
      const w = i < 0 ? (model.drawn || []).find((d) => segDist(cx, cy, d.x0, d.y0, d.x1, d.y1) <= d.t / 2 + 1) : null;
      list = i >= 0 ? [model.pieces[i]] : w ? [w] : [];
    } else list = (op.sides || []).filter((i) => i >= 0).map((i) => model.pieces[i]);
    if (!list.length) return h.wall;
    const shown = list.filter((x) => !x.hidden);
    return shown.length ? Math.max(...shown.map(pieceH)) : 0;
  };
  // Eine Pflanze steht auf dem Möbel unter ihrer Mitte (2.38.0, plantBases). Die Teile einer Pflanze auf einem Möbel folgen in der Liste direkt dem
  // Möbel: ohne eigenen Schatten gehört sie so zu seinem Stück (Scene3D, pieceOf) und wird mit ihm durchsichtig, nie mit dem Stück, das zufällig vor
  // ihr in `ops` steht
  const fb = new Map();
  const bases = topBases(model, h, fb);
  const furnOf = (j) => fb.get(j) || furnitureBoxes(model.openings[j], h);
  const onTop = new Map(), placed = new Set();
  for (const [i, { z, under, face }] of bases) {
    if (under < 0) continue;
    onTop.set(under, [...(onTop.get(under) || []), ...furnitureBoxes(model.openings[i], h, z, face)]);
    placed.add(i);
  }
  model.openings.forEach((op, i) => {
    if (op.kind === NONE) return; // entfernt: weder Wand noch Sturz
    if (isStair(op.kind)) { out.push(...stairBoxes(op, h)); return; }
    if (TOPPERS.includes(op.kind)) { if (!placed.has(i)) out.push(...furnitureBoxes(op, h, 0, bases.get(i)?.face ?? null)); return; }
    if (isFurniture(op.kind)) { out.push(...furnOf(i), ...(onTop.get(i) || [])); return; }
    const r = fat(op);
    const top = wallTop(op);
    if (top <= 0) return;
    // Mit der alten Erkennung und in einer Wand in Raumhöhe ist das genau wie bisher: top = h.wall, hh = h
    const hh = top < h.lintel ? { ...h, lintel: top } : h;
    if (op.kind === "wall") out.push([...r, 0, top, "wall"]);
    else if (isWindow(op.kind) || op.kind === "balcony") {
      // Bodentiefes Fenster und Balkontür (2.24.0): Glas vom Boden bis zum Sturz, keine Brüstung
      const sill = Math.min(op.kind === "window" ? h.sill : 0, top);
      if (sill > 0) out.push([...r, 0, sill, "wall"]);
      if (top > hh.lintel) out.push([...r, hh.lintel, top, "wall"]);
      if (hh.lintel <= sill) return; // die Wand endet unter der Brüstung: kein Glas, kein Rahmen
      out.push(...frameBoxes(op, r, hh, sill, extra.paneless?.has(i)));
      if (extra.paneless?.has(i)) return;
      const [x0, y0, x1, y1] = r;
      const g = 0.6;
      out.push(op.horiz ? [x0, (y0 + y1) / 2 - g, x1, (y0 + y1) / 2 + g, sill, hh.lintel, "glass"] : [(x0 + x1) / 2 - g, y0, (x0 + x1) / 2 + g, y1, sill, hh.lintel, "glass"]);
    } else if (op.kind === "door" || op.kind === "slide" || op.kind === "garage") {
      if (top > hh.lintel) out.push([...r, hh.lintel, top, "wall"]);
      out.push(...frameBoxes(op, r, hh, 0, true));
      // Türblatt (2.34.0): eine Tür ohne Sensor (mit Sensor zeichnet die Ansicht das bewegte Blatt) ist geschlossen, angelehnt oder offen, wie sie gewählt ist;
      // das Blatt gehört zum Rahmen (gleiche Art "frame"): es geht mit seiner Wand durchsichtig
      if (op.kind === "door" && !extra.paneless?.has(i)) {
        const c = leafCorners(op, LEAF_DEG[leafOf(op.flip)], hh);
        const xs = c.map((q) => q[0]), ys = c.map((q) => q[1]);
        out.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), 0, hh.lintel, "frame", c]);
      }
    } else if (op.len * model.mpu <= o.OPEN_LINTEL && top > hh.lintel) out.push([...r, hh.lintel, top, "wall"]);
  });
  for (const w of model.drawn || []) {
    const xs = w.corners.map((c) => c[0]), ys = w.corners.map((c) => c[1]);
    const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    // Nur, wenn ein Schnitt die Wand berührt: sonst bleibt sie mit ihren Ecken (eine gerade gezeichnete Wand ohne Schnitt unverändert)
    const hit = cutsOf(w.block).some((c) => c[0] < box[2] && c[2] > box[0] && c[1] < box[3] && c[3] > box[1]);
    if (hit && (w.x0 === w.x1 || w.y0 === w.y1)) for (const r of cut(box, w.block)) out.push([...r, 0, pieceH(w), pieceKind(w), undefined, { w: w.i }]);
    else out.push([...box, 0, pieceH(w), pieceKind(w), w.corners, { w: w.i }]);
  }
  // Löcher im Boden (2.17.0): Höhe 0, Art "hole"; immer am Ende, damit die Nummern der übrigen Quader bleiben
  for (const c of model.cuts || []) if (c[4] === 1) out.push([c[0], c[1], c[2], c[3], 0, 0, "hole"]);
  return out;
}

// Hinweise zur Qualität der Erkennung (2.11.0): Kennungen, die das Fenster als Text mit dem passenden nächsten Schritt zeigt.
// "noscale": keine Tür und kein Massstab von Hand; "nowalls": kaum Wände; "noisy": sehr viele kleine Stücke (Möbel, Schraffur); "noopenings": keine Öffnung
export const QUALITY = { FEW: 4, MANY: 350, SMALL: 14, SMALL_SHARE: 0.6 };
export function quality(model, o = QUALITY) {
  if (!model) return [];
  const out = [];
  const P = model.pieces.filter((p) => !p.hidden && !p.block); // ein Block ist keine Wand
  if (!model.doors && !model.scaled) out.push("noscale");
  if (P.length + (model.drawn || []).length < o.FEW) out.push("nowalls");
  else {
    const small = P.filter((p) => Math.max(p.x1 - p.x0, p.y1 - p.y0) < o.SMALL).length;
    if (P.length > o.MANY || (P.length >= 40 && small / P.length > o.SMALL_SHARE)) out.push("noisy");
  }
  if (!model.openings.some((op) => op.kind !== "wall" && op.kind !== NONE && !isFree(op.kind)) && !out.includes("nowalls")) out.push("noopenings");
  return out;
}

// Von wo schaut die Kamera, damit ein Punkt (sx, sy) gut zu sehen ist? Von der gegenüberliegenden Seite der Mitte (cx, cy): der Punkt liegt dann hinten,
// die Wände davor zeichnet der Wandmodus "vorne durchsichtig" ohnehin blass. Ergebnis: Drehung in Grad; null, wenn der Punkt in der Mitte liegt
export function faceAngle(cx, cy, sx, sy) {
  const dx = sx - cx, dy = sy - cy;
  if (Math.hypot(dx, dy) < 20) return null;
  return (Math.atan2(-dx, -dy) * 180) / Math.PI;
}

// Kürzester Weg von einer Drehung zur anderen (Grad, -180..180)
export const turnTo = (from, to) => ((((to - from) % 360) + 540) % 360) - 180;

// Grösse eines Modells (Zahl der Wandstücke, Türen, Fenster); bis 2.30.x als Kennzahlen im Editor gezeigt, seit 2.31.0 nur noch für die Prüfungen
export function stats(model) {
  const n = (k) => model.openings.filter((op) => op.kind === k).length;
  return {
    walls: model.pieces.filter((p) => !p.hidden && !p.block).length, hidden: model.pieces.filter((p) => p.hidden).length,
    blocks: model.pieces.filter((p) => !p.hidden && p.block).length + (model.drawn || []).filter((w) => w.block).length, doors: n("door") + n("slide") + n("garage") + n("balcony"), windows: n("window") + n("windowfull"), passes: n("pass"),
    drawn: (model.drawn || []).filter((w) => !w.block).length,
  };
}

// ----- Bewegte Teile (2.3.0, Mockup plan-3d-v1: Tür, Fenster, Bewegung, Rauch, Wasser) -----
// Dreiecke in Planeinheiten des Bildes: [x, y, Höhe] je Ecke. Der Zeichner rechnet sie in die Lage der Ansicht um (Scene3D.draw, o.dyn)

const quad = (a, b, c, d) => [...a, ...b, ...c, ...a, ...c, ...d];

// Ein Quader aus vier Ecken am Boden (z0) und oben (z1)
export function prism(corners, z0, z1) {
  const lo = corners.map(([x, y]) => [x, y, z0]), hi = corners.map(([x, y]) => [x, y, z1]);
  const t = [];
  for (let j = 0; j < 4; j += 1) t.push(...quad(lo[j], lo[(j + 1) % 4], hi[(j + 1) % 4], hi[j]));
  t.push(...quad(hi[0], hi[1], hi[2], hi[3]));
  return t;
}

// Türflügel: dreht um das Scharnier um `deg` Grad (0 = zu, in der Lücke). Ohne erkanntes Scharnier liegt es am Anfang der Öffnung, der Flügel geht nach
// innen auf
// Die vier Ecken des Türblatts von oben (auch für das feste Blatt einer Tür ohne Sensor in `boxes`, gleiche Lage wie die Bewegung)
export function leafCorners(op, deg, hs) {
  const { x: hx, y: hy, ux, uy, nx, ny, r: len } = hingeOf(op);
  const a = (deg * Math.PI) / 180;
  const dx = ux * Math.cos(a) + nx * Math.sin(a), dy = uy * Math.cos(a) + ny * Math.sin(a);
  const th = Math.max(1, 0.04 * hs.u) / 2;
  const ex = hx + dx * len, ey = hy + dy * len;
  const px = -dy * th, py = dx * th;
  return [[hx - px, hy - py], [ex - px, ey - py], [ex + px, ey + py], [hx + px, hy + py]];
}

export function doorLeaf(op, deg, hs) {
  return prism(leafCorners(op, deg, hs), 0, hs.lintel);
}

// Schiebetür (2.9.0): der Flügel gleitet um `frac` (0 = zu, 1 = offen) seiner Breite am Anschlag vorbei in die Wand
export function slideLeaf(op, frac, hs) {
  const { x: hx, y: hy, ux, uy, nx, ny, r: len } = hingeOf(op);
  const th = Math.max(1, 0.04 * hs.u) / 2;
  const off = -frac * len * 0.92;
  const sx = hx + ux * off + nx * 2 * th, sy = hy + uy * off + ny * 2 * th;
  const ex = sx + ux * len, ey = sy + uy * len;
  const px = nx * th, py = ny * th;
  return prism([[sx - px, sy - py], [ex - px, ey - py], [ex + px, ey + py], [sx + px, sy + py]], 0, hs.lintel);
}

// Garagentor (2.9.0): das Tor fährt um `frac` (0 = zu, 1 = offen) nach oben, sichtbar bleibt der Teil unter dem Sturz
export function garageLeaf(op, frac, hs) {
  const { x: hx, y: hy, ux, uy, nx, ny, r: len } = hingeOf(op);
  const th = Math.max(1, 0.05 * hs.u) / 2;
  const ex = hx + ux * len, ey = hy + uy * len;
  const px = nx * th, py = ny * th;
  const z0 = Math.min(hs.lintel * 0.94, hs.lintel * frac);
  return prism([[hx - px, hy - py], [ex - px, ey - py], [ex + px, ey + py], [hx + px, hy + py]], z0, hs.lintel);
}

// Fensterflügel: kippt nach innen um die untere Kante (0 = zu)
export function windowPane(op, deg, hs) {
  const [ix, iy] = op.inn || (op.horiz ? [0, 1] : [1, 0]);
  const a = (deg * Math.PI) / 180;
  const sill = op.kind === "windowfull" ? 0 : hs.sill; // bodentief (2.24.0): ab dem Boden
  const H = hs.lintel - sill;
  const off = H * Math.sin(a), top = sill + H * Math.cos(a);
  const mx = (op.x0 + op.x1) / 2, my = (op.y0 + op.y1) / 2;
  const [p0, p1] = op.horiz ? [[op.x0, my], [op.x1, my]] : [[mx, op.y0], [mx, op.y1]];
  const b0 = [...p0, sill], b1 = [...p1, sill];
  const t0 = [p0[0] + ix * off, p0[1] + iy * off, top], t1 = [p1[0] + ix * off, p1[1] + iy * off, top];
  return quad(b0, b1, t1, t0);
}

// Kegel von einem Punkt in der Höhe z zum Boden (Bewegungsmelder), Halbmesser unten r
export function cone(x, y, z, r, n = 20) {
  const t = [];
  for (let k = 0; k < n; k += 1) {
    const a0 = (2 * Math.PI * k) / n, a1 = (2 * Math.PI * (k + 1)) / n;
    t.push(x, y, z, x + r * Math.cos(a0), y + r * Math.sin(a0), 0, x + r * Math.cos(a1), y + r * Math.sin(a1), 0);
  }
  return t;
}

// Scheibe in der Höhe z (Lache am Boden, Rauch unter der Decke), Ring mit `inner` > 0
export function disc(x, y, z, r, inner = 0, n = 24) {
  const t = [];
  for (let k = 0; k < n; k += 1) {
    const a0 = (2 * Math.PI * k) / n, a1 = (2 * Math.PI * (k + 1)) / n;
    const o0 = [x + r * Math.cos(a0), y + r * Math.sin(a0), z], o1 = [x + r * Math.cos(a1), y + r * Math.sin(a1), z];
    if (inner > 0) {
      const i0 = [x + inner * Math.cos(a0), y + inner * Math.sin(a0), z], i1 = [x + inner * Math.cos(a1), y + inner * Math.sin(a1), z];
      t.push(...quad(i0, o0, o1, i1));
    } else t.push(x, y, z, ...o0, ...o1);
  }
  return t;
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// Teil 2: Kamera und Zeichner. Welt: x = Planeinheit - 500 (rechts), z = Planeinheit - H/2 (zum Betrachter, wie unten im Plan), y nach oben. Gezeichnet
// wird im Rahmen der Ansicht (dieselbe Lage des Planbilds `tf` wie in 2D: Drehung, Massstab und Verschiebung um die Mitte).
// ---------------------------------------------------------------------------------------------------------------------------------------------------

export const FOV = 34; // Öffnungswinkel der Kamera (Grad, senkrecht)
const TOP = 89.5; // Neigung der Draufsicht (genau 90 Grad hätte keine Richtung nach oben)
const DEG = Math.PI / 180;

const clampCam = (c) => ({
  a: ((((Number.isFinite(c?.a) ? c.a : CAM_DEFAULT.a) + 180) % 360) + 360) % 360 - 180,
  t: Math.min(CAM_RANGE.t[1], Math.max(CAM_RANGE.t[0], Number.isFinite(c?.t) ? c.t : CAM_DEFAULT.t)),
  z: Math.min(CAM_RANGE.z[1], Math.max(CAM_RANGE.z[0], Number.isFinite(c?.z) ? c.z : CAM_DEFAULT.z)),
  // Verschieben (2.10.0): der Blickpunkt liegt um px, py (Planeinheiten der Ansicht) neben der Mitte; 0 steht nie da (ältere Blickwinkel bleiben gleich)
  ...(Number.isFinite(c?.px) && Math.abs(c.px) >= 0.5 ? { px: Math.min(CAM_PAN, Math.max(-CAM_PAN, c.px)) } : {}),
  ...(Number.isFinite(c?.py) && Math.abs(c.py) >= 0.5 ? { py: Math.min(CAM_PAN, Math.max(-CAM_PAN, c.py)) } : {}),
});
export { clampCam };

// Ein Punkt des Plans (Daten, Lage auf dem Bild) in der Ansicht: wie PlanUi.tfMap
export function tfFwd(tf, H) {
  const n = (v, d) => (Number.isFinite(v) ? v : d);
  const x = n(tf?.x, 0), y = n(tf?.y, 0), k = n(tf?.s, 1000) / 1000, a = (n(tf?.r, 0) / 10) * DEG;
  const cx = 500, cy = H / 2, cos = Math.cos(a), sin = Math.sin(a);
  return { k, fwd: (px, py) => { const dx = (px - cx) * k, dy = (py - cy) * k; return [cx + dx * cos - dy * sin + x, cy + dx * sin + dy * cos + y]; } };
}

// Zuschneiden (2.6.0): das Rechteck `crop` (Planeinheiten auf dem Bild) als Ausschnitt in Weltkoordinaten der Ansicht ([x0, z0, x1, z1], wie camera() ihn nimmt),
// begrenzt auf den Rahmen; null ohne Zuschnitt oder ohne Fläche
export function viewBox(tf, H, crop) {
  if (!Array.isArray(crop) || crop.length !== 4 || !crop.every(Number.isFinite)) return null;
  const { fwd } = tfFwd(tf, H);
  const xs = [], zs = [];
  for (const [x, y] of [[crop[0], crop[1]], [crop[2], crop[1]], [crop[2], crop[3]], [crop[0], crop[3]]]) {
    const [vx, vy] = fwd(x, y);
    xs.push(vx - 500);
    zs.push(vy - H / 2);
  }
  const b = [Math.max(-500, Math.min(...xs)), Math.max(-H / 2, Math.min(...zs)), Math.min(500, Math.max(...xs)), Math.min(H / 2, Math.max(...zs))];
  return b[2] - b[0] > 1 && b[3] - b[1] > 1 ? b : null;
}

// Liegt ein Punkt des Plans (auf dem Bild) im Zuschnitt? Ohne Zuschnitt immer
export const inCrop = (crop, x, y) => !Array.isArray(crop) || (x >= crop[0] && x <= crop[2] && y >= crop[1] && y <= crop[3]);

// Erkennung nur im Zuschnitt: ausserhalb wird das Graubild weiss (kein Wandstück, keine Öffnung); verändert das übergebene Bild
export function cropGray(img, crop) {
  if (!img || !Array.isArray(crop) || crop.length !== 4) return img;
  const x0 = Math.max(0, Math.floor(crop[0] * img.s)), x1 = Math.min(img.w, Math.ceil(crop[2] * img.s));
  const y0 = Math.max(0, Math.floor(crop[1] * img.s)), y1 = Math.min(img.h, Math.ceil(crop[3] * img.s));
  for (let y = 0; y < img.h; y += 1) {
    const inside = y >= y0 && y < y1;
    for (let x = 0; x < img.w; x += 1) if (!inside || x < x0 || x >= x1) img.data[y * img.w + x] = 255;
  }
  return img;
}

const mul = (a, b) => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c += 1) for (let r = 0; r < 4; r += 1) {
    let s = 0;
    for (let k = 0; k < 4; k += 1) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
};
const perspective = (fov, aspect, near, far) => {
  const f = 1 / Math.tan((fov * DEG) / 2), nf = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
};
const lookAt = (e, t, u) => {
  let zx = e[0] - t[0], zy = e[1] - t[1], zz = e[2] - t[2];
  let l = Math.hypot(zx, zy, zz) || 1;
  zx /= l; zy /= l; zz /= l;
  let xx = u[1] * zz - u[2] * zy, xy = u[2] * zx - u[0] * zz, xz = u[0] * zy - u[1] * zx;
  l = Math.hypot(xx, xy, xz) || 1;
  xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
};

// Kamera aus Blickwinkel (a Drehung, t Neigung in Grad, z Zoom in Promille) und Übergang (grow 0 = Draufsicht ohne Wände, 1 = ganz 3D).
// Abstand: in der Draufsicht genau der Rahmen, gekippt etwas weiter weg, damit das ganze Stockwerk im Bild bleibt
// box (2.6.0, Zuschneiden): der Ausschnitt [x0, z0, x1, z1] in Weltkoordinaten (viewBox), den die Kamera ins Bild nimmt; die Draufsicht (2D) zeigt immer den ganzen Rahmen
export function camera(cam, H, aspect, grow = 1, top = 0, box = null) {
  const c = clampCam(cam);
  const e = grow * grow * (3 - 2 * grow);
  const t = TOP + (c.t - TOP) * e;
  const a = c.a * e;
  const fit = Math.max(H / 2, 500 / aspect) / Math.tan((FOV * DEG) / 2);
  const full = [-500, -H / 2, 500, H / 2];
  const bx = Array.isArray(box) && box.length === 4 ? box : full;
  const [x0, z0, x1, z1] = full.map((v, i) => v + (bx[i] - v) * e);
  // Verschieben (2.10.0): der Blickpunkt wandert mit px, py, bleibt aber immer im Ausschnitt (das Modell kann nie aus dem Bild geschoben werden)
  const lim = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const tg = [lim((x0 + x1) / 2 + (c.px || 0) * e, x0, x1), 0, lim((z0 + z1) / 2 + (c.py || 0) * e, z0, z1)];
  const build = (dist) => {
    const eye = [tg[0] + dist * Math.cos(t * DEG) * Math.sin(a * DEG), dist * Math.sin(t * DEG), tg[2] + dist * Math.cos(t * DEG) * Math.cos(a * DEG)];
    return { vp: mul(perspective(FOV, aspect, Math.max(1, dist / 50), dist * 8), lookAt(eye, tg, [0, 1, 0])), eye, a, t, dist, tg };
  };
  // Gekippt so weit weg, dass Boden und Oberkante der Wände (top, Planeinheiten) ganz im Bild stehen; in der Draufsicht genau der Rahmen
  let dist = fit;
  if (e > 0.001) {
    for (let i = 0; i < 4; i += 1) {
      const v = build(dist).vp;
      let m = 0;
      for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) {
        for (const y of [0, top * e]) {
          const cw = v[3] * x + v[7] * y + v[11] * z + v[15];
          if (cw <= 0) { m = 2; continue; }
          m = Math.max(m, Math.abs((v[0] * x + v[4] * y + v[8] * z + v[12]) / cw), Math.abs((v[1] * x + v[5] * y + v[9] * z + v[13]) / cw));
        }
      }
      if (m < 0.97 && m > 0.85) break;
      dist *= Math.max(0.6, Math.min(2, m / 0.92));
    }
    dist = fit + (dist - fit) * e;
  }
  return build(dist / (1 + ((c.z / 1000) - 1) * e));
}

// Kamera zu einem Punkt (2.10.0): vom Blickwinkel `base` gleitet der Blickpunkt zu (px, py) und der Zoom auf mindestens FOCUS_ZOOM; p = 0..1.
// Nur für die Anzeige: der Aufrufer speichert das Ergebnis nie
export const FOCUS_ZOOM = 1700;
export const FOCUS_MS = 520;
export function focusCam(base, px, py, p) {
  const b = clampCam(base);
  const k = Math.min(1, Math.max(0, p));
  const e = k * k * (3 - 2 * k);
  const mix = (a, c) => a + (c - a) * e;
  return clampCam({ ...b, px: mix(b.px || 0, px), py: mix(b.py || 0, py), z: mix(b.z, Math.max(b.z, FOCUS_ZOOM)) });
}

// ----- Drehen mit Finger oder Maus (2.6.0, Wunsch des Nutzers 2026-12-11: "macht keinen grossen Spass"; Vorbilder: OrbitControls, Sketchfab, model-viewer) -----
// Ein Finger dreht und kippt, wie eine Weltkugel; die Empfindlichkeit folgt der Grösse der Fläche (nie "300 Pixel für eine Umdrehung" auf einem grossen Bildschirm
// und "50" auf dem Handy); nach dem Loslassen läuft die Drehung mit Schwung aus; eine fast waagrechte Bewegung kippt nicht und eine fast senkrechte dreht nicht;
// zwei Finger zoomen (Spreizen) und drehen (Verdrehen). Gemeinsam für die Übersicht, die Vorschau im Editor und die Vorschau im Fenster.
export const ORBIT = {
  AZ: 330, // Grad Drehung für eine Bewegung über die kürzere Seite der Fläche
  TILT: 130, // Grad Neigung für eine Bewegung über die kürzere Seite
  MIN_SIDE: 240, // kürzere Seiten zählen so gross (kleine Vorschau: nicht zu scharf)
  DEAD: 5, // Pixel, bevor aus einem Tippen ein Ziehen wird (Maus: 3)
  LOCK: 12, // Pixel Bewegung einer Achse, bevor sie zählt ...
  LOCK_RATIO: 0.45, // ... und mindestens so viel Anteil der anderen Achse
  PAN_DEAD: 10, // Pixel, um die sich die Mitte zweier Finger bewegt, bevor sie verschieben (2.10.0)
  TWIST_DEAD: 7, // Grad Verdrehen mit zwei Fingern, bevor es dreht
  TAU: 360, // ms: Zeitkonstante des Auslaufens
  FLING_MIN: 0.03, // Grad je ms, ab der ein Schwung bleibt
  FLING_MAX: 1.6,
  STOP: 0.004, // Grad je ms: darunter steht die Drehung
};

export class Orbit {
  // o: { get(): Blickwinkel, set(Blickwinkel), size(): [Breite, Höhe] der Fläche in Pixeln }
  constructor(o) {
    this.o = o;
    this.ptr = new Map();
    this.mode = null;
    this.moved = false;
    this.cam = null;
    this.raf = 0;
    this.rafApply = 0;
    this.vel = null;
    this._tick = (ts) => this._step(ts);
  }

  _k() {
    const [w, h] = this.o.size();
    const side = Math.max(ORBIT.MIN_SIDE, Math.min(w || 0, h || 0));
    return { a: ORBIT.AZ / side, t: ORBIT.TILT / side };
  }

  down(e) {
    this.stop();
    // Ein erster Finger beginnt immer neu (Review 2026-12-14, P3D-12): kam das Loslassen eines früheren nie an (Fläche während der Geste aus dem
    // Dokument genommen), galt der nächste Finger sonst als zweiter, und ein Finger zoomte
    if (e.isPrimary) this.ptr.clear();
    this.ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (this.ptr.size === 1) {
      this.cam = { ...this.o.get() };
      this.moved = false;
      this.mode = "orbit";
      // Rechte oder mittlere Maustaste (oder Umschalt): verschieben statt drehen
      if (e.pointerType === "mouse" && (e.button === 1 || e.button === 2 || e.shiftKey)) {
        this.mode = "pan";
        this.moved = true;
        this.g = null;
        this.pn = { id: e.pointerId, x: e.clientX, y: e.clientY, cam: { ...this.cam } };
        return;
      }
      this.g = { id: e.pointerId, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, tx: 0, ty: 0, pa: 0, pt: 0, az: false, tilt: false, mouse: e.pointerType === "mouse", hist: [[this._now(e), this.cam.a, this.cam.t]] };
    } else if (this.ptr.size === 2) {
      const [a, b] = [...this.ptr.values()];
      this.cam = { ...this.o.get() };
      this.mode = "pinch";
      this.moved = true;
      this.g = null;
      this.pz = { d: Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1])), ang: Math.atan2(b[1] - a[1], b[0] - a[0]), cam: { ...this.cam }, twisting: false, mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2, panning: false };
    }
  }

  // Verschieben um dx, dy Pixel: der Inhalt folgt dem Finger. Rechts auf dem Bild ist (cos a, -sin a) am Boden, nach hinten (-sin a, -cos a);
  // gekippt ist die Tiefe verkürzt, darum geteilt durch den Sinus der Neigung. Massstab: der Rahmen (1000 Einheiten) füllt die Breite der Fläche
  _panBy(cam, dx, dy, zoom) {
    const [w] = this.o.size();
    const wpp = (this.o.wpp ? this.o.wpp() : 1000 / Math.max(1, w)) / (Math.max(CAM_RANGE.z[0], zoom) / 1000);
    const a = cam.a * DEG, s = Math.max(0.35, Math.sin(Math.min(CAM_RANGE.t[1], Math.max(CAM_RANGE.t[0], cam.t)) * DEG));
    // Begrenzt schon beim Zählen auf den Ausschnitt (o.box: [x0, z0, x1, z1]): wer über den Rand hinaus zieht und umkehrt, bewegt den Inhalt sofort wieder
    const b = this.o.box?.() || null;
    const hx = b ? (b[2] - b[0]) / 2 : CAM_PAN, hy = b ? (b[3] - b[1]) / 2 : CAM_PAN;
    const lim = (v, h) => Math.min(Math.min(CAM_PAN, h), Math.max(-Math.min(CAM_PAN, h), v));
    return {
      px: lim((cam.px || 0) - dx * wpp * Math.cos(a) - (dy * wpp / s) * Math.sin(a), hx),
      py: lim((cam.py || 0) + dx * wpp * Math.sin(a) - (dy * wpp / s) * Math.cos(a), hy),
    };
  }

  _now(e) {
    return Number.isFinite(e?.timeStamp) && e.timeStamp > 0 ? e.timeStamp : performance.now();
  }

  // true: die Geste gehört der Drehung (der Aufrufer zeichnet nichts anderes damit)
  move(e) {
    if (!this.ptr.has(e.pointerId)) return false;
    this.ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (this.mode === "pinch" && this.ptr.size >= 2) {
      const [a, b] = [...this.ptr.values()];
      const z = this.pz;
      const d = Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1]));
      let da = ((Math.atan2(b[1] - a[1], b[0] - a[0]) - z.ang) / DEG) % 360;
      if (da > 180) da -= 360;
      if (da < -180) da += 360;
      // Verdrehen erst ab einer kleinen Schwelle (Spreizen dreht nie von selbst), danach ohne Sprung
      if (Math.abs(da) > ORBIT.TWIST_DEAD) z.twisting = true;
      const twist = z.twisting ? da - Math.sign(da) * Math.min(Math.abs(da), ORBIT.TWIST_DEAD) : 0;
      // Im Uhrzeigersinn verdreht dreht auch das Modell im Uhrzeigersinn (von oben gesehen)
      // Zwei Finger gemeinsam verschieben (2.10.0): erst ab einer kleinen Schwelle, damit Spreizen allein nichts verschiebt
      const mdx = (a[0] + b[0]) / 2 - z.mx, mdy = (a[1] + b[1]) / 2 - z.my;
      if (!z.panning && Math.hypot(mdx, mdy) > ORBIT.PAN_DEAD) { z.panning = true; z.ox = mdx; z.oy = mdy; }
      const zoom = z.cam.z * (d / z.d);
      const moved = z.panning ? this._panBy(z.cam, mdx - z.ox, mdy - z.oy, zoom) : {};
      this.cam = { ...z.cam, a: z.cam.a + twist, z: zoom, ...moved };
      this._push();
      return true;
    }
    if (this.mode === "pan" && this.pn?.id === e.pointerId) {
      this.cam = { ...this.pn.cam, ...this._panBy(this.pn.cam, e.clientX - this.pn.x, e.clientY - this.pn.y, this.pn.cam.z) };
      this._push();
      return true;
    }
    const g = this.g;
    if (this.mode !== "orbit" || !g || g.id !== e.pointerId) return false;
    const dx = e.clientX - g.lx, dy = e.clientY - g.ly;
    g.lx = e.clientX;
    g.ly = e.clientY;
    g.tx += dx;
    g.ty += dy;
    if (!this.moved) {
      if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < (g.mouse ? 3 : ORBIT.DEAD)) return true;
      this.moved = true;
    }
    const ax = Math.abs(g.tx), ay = Math.abs(g.ty);
    if (!g.az && ax >= Math.max(ORBIT.LOCK, ORBIT.LOCK_RATIO * ay)) g.az = true;
    if (!g.tilt && ay >= Math.max(ORBIT.LOCK, ORBIT.LOCK_RATIO * ax)) g.tilt = true;
    const k = this._k();
    if (g.az) {
      this.cam.a -= (g.tx - g.pa) * k.a;
      g.pa = g.tx;
    }
    if (g.tilt) {
      this.cam.t = Math.min(CAM_RANGE.t[1], Math.max(CAM_RANGE.t[0], this.cam.t + (g.ty - g.pt) * k.t));
      g.pt = g.ty;
    }
    g.hist.push([this._now(e), this.cam.a, this.cam.t]);
    while (g.hist.length > 2 && g.hist[g.hist.length - 1][0] - g.hist[0][0] > 120) g.hist.shift();
    this._push();
    return true;
  }

  up(e) {
    if (!this.ptr.delete(e.pointerId)) return;
    if (this.mode === "pinch") {
      if (this.ptr.size < 2) {
        // Der übrige Finger beginnt keine neue Drehung: erst alle loslassen
        this.mode = this.ptr.size ? "idle" : null;
        this.g = null;
      }
      return;
    }
    if (this.mode === "pan") {
      this.mode = null;
      this.pn = null;
      return;
    }
    const g = this.g;
    if (this.mode === "orbit" && g && g.id === e.pointerId) {
      this.mode = null;
      this.g = null;
      if (this.moved && e.type !== "pointercancel") this._fling(this._now(e), g.hist);
      return;
    }
    if (!this.ptr.size) this.mode = null;
  }

  // Schwung aus den letzten 120 ms (Grad je ms); ruhte der Finger vor dem Loslassen, bleibt keiner
  _fling(now, hist) {
    if (hist.length < 2) return;
    const last = hist[hist.length - 1], first = hist[0];
    const dt = last[0] - first[0];
    if (dt < 8 || now - last[0] > 70) return;
    const lim = (v) => Math.max(-ORBIT.FLING_MAX, Math.min(ORBIT.FLING_MAX, v));
    const va = lim((last[1] - first[1]) / dt), vt = lim((last[2] - first[2]) / dt);
    if (Math.hypot(va, vt) < ORBIT.FLING_MIN) return;
    this.vel = { a: va, t: vt };
    this.out = clampCam(this.cam);
    this.tPrev = performance.now();
    this.raf = requestAnimationFrame(this._tick);
  }

  _step(ts) {
    this.raf = 0;
    if (!this.vel) return;
    // Hat inzwischen jemand anderes den Blickwinkel gesetzt (Zoom-Knopf, Doppeltipp), hört der Schwung auf und überschreibt nichts
    const cur = this.o.get();
    if (this.out && (Math.abs(((cur.a - this.out.a + 540) % 360) - 180) > 1 || Math.abs(cur.t - this.out.t) > 1 || Math.abs(cur.z - this.out.z) > 2)) {
      this.vel = null;
      return;
    }
    const dt = Math.min(50, Math.max(1, ts - this.tPrev));
    this.tPrev = ts;
    const f = Math.exp(-dt / ORBIT.TAU);
    const run = ORBIT.TAU * (1 - f);
    this.cam.a += this.vel.a * run;
    const t = this.cam.t + this.vel.t * run;
    this.cam.t = Math.min(CAM_RANGE.t[1], Math.max(CAM_RANGE.t[0], t));
    if (this.cam.t !== t) this.vel.t = 0;
    this.vel.a *= f;
    this.vel.t *= f;
    this.out = clampCam(this.cam);
    this.o.set(this.out);
    if (Math.hypot(this.vel.a, this.vel.t) < ORBIT.STOP) this.vel = null;
    else this.raf = requestAnimationFrame(this._tick);
  }

  // Zeichnen höchstens einmal je Bild (ein iPhone mit 120 Hz meldet doppelt so viele Bewegungen)
  _push() {
    if (this.rafApply) return;
    this.rafApply = requestAnimationFrame(() => {
      this.rafApply = 0;
      if (this.cam) this.o.set(clampCam(this.cam));
    });
  }

  // Ein Tipp oder ein neuer Finger hält die auslaufende Drehung an
  stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.vel = null;
  }
}

// Punkt des Plans (in Planeinheiten der Ansicht, Höhe in Planeinheiten) -> Anteil des Rahmens (0..1) und Tiefe; null hinter der Kamera
export function project(vp, H, x, y, h = 0) {
  const X = x - 500, Y = h, Z = y - H / 2;
  const cx = vp[0] * X + vp[4] * Y + vp[8] * Z + vp[12];
  const cy = vp[1] * X + vp[5] * Y + vp[9] * Z + vp[13];
  const cz = vp[2] * X + vp[6] * Y + vp[10] * Z + vp[14];
  const cw = vp[3] * X + vp[7] * Y + vp[11] * Z + vp[15];
  if (cw <= 0) return null;
  return [(cx / cw + 1) / 2, (1 - cy / cw) / 2, cz / cw];
}

// Höhe eines Sensors über dem Boden (Meter) nach seiner Art: Kontakte oben an Tür und Fenster, Bewegung knapp unter der Decke, Rauch an der Decke,
// Wasser am Boden, ein Schloss auf Griffhöhe, ein Messwert in der Mitte des Raums
export function sensorHeight(kind, wallM) {
  const top = Math.max(1.2, wallM - 0.12);
  return { door: Math.min(2.0, wallM - 0.2), window: Math.min(2.0, wallM - 0.2), motion: top, smoke: wallM - 0.02, water: 0.05, lock: 1.05, measure: 1.5 }[kind] ?? 1.2;
}

// Quader (seit 2.29.0): Farbe je Ecke (aCol, Möbel in einem Aufruf, uVC = 1) oder aus den Uniforms; Licht von oben links und ein schwaches Gegenlicht,
// Seiten nahe am Boden dunkler (uAO: Höhe der Abdunklung). Mit "Niedrig" (uCap) fällt ein Quader, der erst über der Kappe beginnt (aLo), ganz weg: er
// läge sonst als flache Platte auf der Höhe der Kappe (Sturz über einer Tür, Oberschränke)
const VS_BOX = `attribute vec3 aPos;attribute vec3 aNor;attribute float aTop;attribute vec3 aCol;attribute float aLo;uniform mat4 uVP;uniform float uGrow;uniform float uCap;
varying vec3 vN;varying float vTop;varying vec3 vCol;varying float vY;
void main(){vec3 p=aPos;p.y=min(p.y,uCap);vY=p.y;p.y*=uGrow;gl_Position=aLo>=uCap-0.001?vec4(2.0,2.0,2.0,1.0):uVP*vec4(p,1.0);vN=aNor;vTop=aTop;vCol=aCol;}`;
const FS_BOX = `precision mediump float;uniform vec3 uSide;uniform vec3 uTopC;uniform float uAlpha;uniform float uVC;uniform float uAO;varying vec3 vN;varying float vTop;varying vec3 vCol;varying float vY;
void main(){vec3 n=normalize(vN);float d=max(dot(n,normalize(vec3(-0.45,0.8,0.35))),0.0);float f=max(dot(n,normalize(vec3(0.55,0.3,-0.6))),0.0);
float ao=mix(0.8,1.0,smoothstep(0.0,uAO,vY));vec3 s=mix(uSide,vCol,uVC)*(0.6+0.32*d+0.1*f)*ao;vec3 t=mix(uTopC,vCol,uVC);
vec3 c=mix(s,t,vTop);gl_FragColor=vec4(c*uAlpha,uAlpha);}`;
const VS_FLAT = `attribute vec3 aPos;attribute vec2 aUV;uniform mat4 uVP;uniform float uGrow;varying vec2 vUV;void main(){vec3 p=aPos;p.y*=uGrow;gl_Position=uVP*vec4(p,1.0);vUV=aUV;}`;
const FS_TEX = `precision mediump float;uniform sampler2D uTex;varying vec2 vUV;void main(){gl_FragColor=texture2D(uTex,vUV);}`;
const FS_COL = `precision mediump float;uniform vec4 uCol;varying vec2 vUV;void main(){gl_FragColor=vec4(uCol.rgb*uCol.a,uCol.a);}`;

let supported = null;
export function webglOk() {
  if (supported !== null) return supported;
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl") || c.getContext("experimental-webgl");
    supported = Boolean(gl);
    // Den Kontext der Probe gleich freigeben: er zählte sonst bis zur Speicherbereinigung zu den wenigen Kontexten, die der Browser erlaubt
    gl?.getExtension?.("WEBGL_lose_context")?.loseContext();
  } catch {
    supported = false;
  }
  return supported;
}

// Farbe als [r, g, b] von 0 bis 1. Der Browser liefert eine berechnete Farbe nicht immer als rgb(): ein Theme mit oklch() bleibt oklch(), color-mix()
// wird color(srgb 0..1). Die Zahlen daraus als 0..255 zu lesen ergab fast Schwarz (Review 2026-12-14, P3D-13): solche Farben malt eine Zeichenfläche
// von 1 × 1 Punkt und liest sie zurück (je Farbe einmal)
const RGB_SEEN = new Map();
let rgbCtx = null;
const rgb = (css) => {
  const key = String(css || "");
  const m = key.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  if (m) return [m[1] / 255, m[2] / 255, m[3] / 255];
  if (RGB_SEEN.has(key)) return RGB_SEEN.get(key);
  let out = [0.5, 0.5, 0.5];
  try {
    if (!rgbCtx) {
      const c = document.createElement("canvas");
      c.width = c.height = 1;
      rgbCtx = c.getContext("2d", { willReadFrequently: true });
    }
    rgbCtx.clearRect(0, 0, 1, 1);
    rgbCtx.fillStyle = "#808080";
    rgbCtx.fillStyle = key; // eine ungültige Angabe lässt das Grau stehen
    rgbCtx.fillRect(0, 0, 1, 1);
    const d = rgbCtx.getImageData(0, 0, 1, 1).data;
    out = [d[0] / 255, d[1] / 255, d[2] / 255];
  } catch {
    /* ohne Zeichenfläche das Grau */
  }
  if (RGB_SEEN.size > 64) RGB_SEEN.clear();
  RGB_SEEN.set(key, out);
  return out;
};

// Eine Farbe als "rgb(r, g, b)" für Stellen, die mit dem Text weiterrechnen (Transparenz im Boden): gleich wie rgb()
export const cssRgb = (css) => (/^rgba?\(/i.test(String(css || "")) ? String(css) : `rgb(${rgb(css).map((v) => Math.round(v * 255)).join(", ")})`);

// Zeichner: eine Zeichenfläche, die bleibt (die Übersicht ersetzt ihr HTML laufend; die Fläche wird nur an die neue Stelle gehängt)
export class Scene3D {
  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "ag-pl-3dcv";
    this.canvas.setAttribute("aria-hidden", "true");
    // Schablone (stencil, 2.24.0): was unter dem Boden liegt (Treppe nach unten), erscheint nur durch sein Loch
    const gl = this.canvas.getContext("webgl", { antialias: true, alpha: true, premultipliedAlpha: true, stencil: true }) || this.canvas.getContext("experimental-webgl", { stencil: true });
    this.gl = gl;
    this.ok = false;
    this.lost = false;
    this.broken = false;
    this.boxes = [];
    this.sig = "";
    this.texSig = "";
    // Wer zeichnet, erfährt Verlust und Wiederherstellung (zeichnet dann 2D oder wieder 3D)
    this.onChange = null;
    if (!gl) return;
    this._init();
    // Kontext verloren (Grafiktreiber, Handy im Hintergrund oder unter Speicherdruck; Review 2026-12-14, P3D-1): bis zur Wiederherstellung zeichnet die
    // Ansicht 2D (ok = false, can3d fragt es). Programme, Puffer und Textur gehören zum alten Kontext: nach der Wiederherstellung alles neu, auch
    // Modell und Boden (sig, texSig leer). Bis 2.17.x blieb der Rahmen leer bis zum Neuladen der Seite
    this.canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.ok = false;
      this.lost = true;
      this._changed();
    });
    this.canvas.addEventListener("webglcontextrestored", () => {
      this.lost = false;
      this._init();
      this._changed();
    });
  }

  _changed() {
    try {
      this.onChange?.();
    } catch {
      /* nur Anzeige */
    }
  }

  _init() {
    const gl = this.gl;
    this.sig = "";
    this.texSig = "";
    let linked = true;
    const prog = (vs, fs) => {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      // Ein Programm, das auf diesem Gerät nicht übersetzt oder verknüpft (P3D-11), zeichnete nichts: dann bleibt die Ansicht in 2D. Ein verlorener
      // Kontext meldet ebenfalls "nicht verknüpft"; das ist kein kaputter Shader, die Wiederherstellung versucht es neu
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) linked = false;
      return p;
    };
    this.pBox = prog(VS_BOX, FS_BOX);
    this.pTex = prog(VS_FLAT, FS_TEX);
    this.pCol = prog(VS_FLAT, FS_COL);
    this.vBox = gl.createBuffer();
    this.vEdge = gl.createBuffer();
    this.vFloor = gl.createBuffer();
    this.vStem = gl.createBuffer();
    this.tex = gl.createTexture();
    this.broken = !linked;
    this.ok = linked && !gl.isContextLost();
  }

  // Szene: Quader (boxes() in Planeinheiten des Bildes), Lage des Bildes (tf), Höhe des Plans, Farben; die Geometrie wird nur bei einer Änderung neu gebaut
  setModel(list, tf, H, sig, box = null) {
    if (!this.ok || sig === this.sig) return;
    this.sig = sig;
    this.H = H;
    const gl = this.gl;
    const { k, fwd } = tfFwd(tf, H);
    this._k = k;
    this._fwd = fwd;
    const v = [], d = [], e = [];
    // Je Ecke: Lage, Normale, oben (0/1), Farbe (nur Möbel), Unterkante des Quaders (für "Niedrig")
    const N = 11;
    const cols = new Map(Object.entries(MATS).map(([kd, [sd, tp]]) => [kd, [rgb(sd), rgb(tp)]]));
    // Stücke (2.30.0): die Teile eines Möbels stehen in boxes() hintereinander, angeführt von seinem Schatten; ein Geländer folgt seiner Treppe. Ein
    // Stück wird als Ganzes durchsichtig (draw), das Glas der Dusche mit ihm
    const pieceOf = new Map();
    let pc = -1, run = false;
    list.forEach((b, j) => {
      if (b[6] === "shadow") { pc += 1; run = true; return; }
      if (b[6] === "pane") { if (pc >= 0) pieceOf.set(j, pc); return; }
      const dec = cols.has(b[6]) && b[6] !== "frame";
      if (dec && !run) pc += 1;
      if (dec) pieceOf.set(j, pc);
      run = dec;
    });
    const all = list.map((b, j) => [b, j]).filter(([b]) => b[6] !== "hole" && b[6] !== "shadow").map(([[x0, y0, x1, y1, z0, z1, kind, corners], j], i) => {
      // Gezeichnete Wände (2.3.0) tragen ihre Ecken, auch schräg; sonst das Rechteck
      const c = (corners || [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]).map(([x, y]) => { const [vx, vy] = fwd(x, y); return [vx - 500, vy - H / 2]; });
      const lo = z0 * k, hi = z1 * k;
      // Möbel (2.29.0) kommen in einen eigenen Teil des Puffers: ein Aufruf zeichnet sie alle. Rahmen von Fenstern und Türen werden mit ihrer Wand
      // durchsichtig (vorne) und darum einzeln gezeichnet, mit ihrer Farbe, ohne Kanten
      const mat = cols.get(kind);
      const decor = kind === "frame" || kind === "pane" ? null : mat;
      const out = decor ? d : v;
      const P = (j, y) => [c[j][0], y, c[j][1]];
      const quad = (a, b, cc, dd, n, top) => { const col = decor ? decor[top] : [0, 0, 0]; for (const p of [a, b, cc, a, cc, dd]) out.push(...p, ...n, top, ...col, lo); };
      const nrm = (j) => { const [ax, az] = c[j], [bx, bz] = c[(j + 1) % 4]; const nx = bz - az, nz = -(bx - ax); const l = Math.hypot(nx, nz) || 1; return [nx / l, 0, nz / l]; };
      const start = out.length / N;
      for (let j = 0; j < 4; j += 1) quad(P(j, lo), P((j + 1) % 4, lo), P((j + 1) % 4, hi), P(j, hi), nrm(j), 0);
      quad(P(0, hi), P(1, hi), P(2, hi), P(3, hi), [0, 1, 0], 1);
      const cx = (c[0][0] + c[2][0]) / 2, cz = (c[0][1] + c[2][1]) / 2;
      if (decor) return { i, kind, decor: true, piece: pieceOf.get(j), start, count: 30, cx, cz, top: hi, op: 1, below: false, deep: 0 };
      if (mat) return { i, kind, mat, piece: pieceOf.get(j), start, count: 30, cx, cz, top: hi, op: 1, below: false, deep: 0 };
      const eStart = e.length / 7;
      for (let j = 0; j < 4; j += 1) {
        for (const p of [P(j, lo), P(j, hi), P(j, hi), P((j + 1) % 4, hi)]) e.push(...p, 0, 1, 0, 0);
      }
      return { i, kind, start, count: 30, eStart, eCount: 16, cx, cz, top: hi, op: 1, below: z1 <= 0 && z0 < 0, deep: z1 < 0 ? Math.min(1, -z1 / Math.max(1e-6, -z0)) : 0 };
    });
    // Möbel hinter den übrigen Quadern im Puffer: ihr Anfang verschiebt sich um deren Zahl
    const base = v.length / N;
    for (const b of all) if (b.decor) b.start += base;
    this.decorStart = base;
    this.decorN = d.length / N;
    this.boxes = all;
    // Stücke mit ihrem Bereich im Puffer (hintereinander), Mitte, Höhe; die Wandhöhe als Massstab für "verdeckt etwas" (draw)
    const pieces = [];
    for (const b of all) {
      if (!b.decor || b.piece === undefined) continue;
      const q = pieces[b.piece] || (pieces[b.piece] = { start: b.start, end: b.start, xs: [], zs: [], top: 0, op: 1 });
      q.start = Math.min(q.start, b.start);
      q.end = Math.max(q.end, b.start + b.count);
      q.xs.push(b.cx);
      q.zs.push(b.cz);
      q.top = Math.max(q.top, b.top);
    }
    this.pieces = pieces.filter(Boolean).map((q) => ({ id: pieces.indexOf(q), start: q.start, count: q.end - q.start, cx: (Math.min(...q.xs) + Math.max(...q.xs)) / 2, cz: (Math.min(...q.zs) + Math.max(...q.zs)) / 2, top: q.top, op: 1 }));
    this.pieceById = new Map(this.pieces.map((q) => [q.id, q]));
    this.wallH = Math.max(1e-6, ...all.filter((b) => b.kind === "wall").map((b) => b.top), 0);
    for (const x of d) v.push(x);
    // Löcher einer Treppe nach unten (2.24.0): Vierecke im Boden für die Schablone, in der Lage der Ansicht (auch gedreht)
    const holes = [];
    for (const b of list) {
      if (b[6] !== "hole" || !b[8]?.stair) continue;
      const c = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([x, y]) => { const [vx, vy] = fwd(x, y); return [vx - 500, vy - H / 2]; });
      for (const j of [0, 1, 2, 0, 2, 3]) holes.push(c[j][0], 0, c[j][1], 0, 0);
    }
    this.holeN = holes.length / 5;
    if (this.holeN) {
      this.vHole = this.vHole || gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vHole);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(holes), gl.STATIC_DRAW);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vBox);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vEdge);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(e), gl.STATIC_DRAW);
    // Boden: der Rahmen der Ansicht (0..1000, 0..H), dazu eine Platte darunter
    // Mit Zuschnitt (2.6.0) nur dessen Fläche: die Textur bleibt die des ganzen Rahmens, die Koordinaten folgen der Lage im Rahmen
    const [fx0, fz0, fx1, fz1] = Array.isArray(box) && box.length === 4 ? box : [-500, -H / 2, 500, H / 2];
    const u = (x) => (x + 500) / 1000, w = (z) => (z + H / 2) / H;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vFloor);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([fx0, 0, fz0, u(fx0), w(fz0), fx1, 0, fz0, u(fx1), w(fz0), fx1, 0, fz1, u(fx1), w(fz1), fx0, 0, fz0, u(fx0), w(fz0), fx1, 0, fz1, u(fx1), w(fz1), fx0, 0, fz1, u(fx0), w(fz1)]), gl.STATIC_DRAW);
  }

  // Boden: Planbild und Farben der Bereiche und Zonen, in einer Zeichenfläche zusammengesetzt (nur neu bei einer Änderung)
  setFloor(canvas, sig) {
    if (!this.ok || sig === this.texSig || !canvas) return;
    this.texSig = sig;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  // Ein Bild: cam (Blickwinkel), grow (Übergang), front ("front" = Vorne durchsichtig, "low" = Niedrig, "full" = Ganz), cap (Höhe "Niedrig"),
  // Farben (CSS), stems: Linien der Sensoren zum Boden [[x, y, h]] in Planeinheiten der Ansicht. Liefert true, solange die Durchsicht noch gleitet
  draw(o) {
    if (!this.ok) return false;
    const gl = this.gl;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(this.canvas.clientWidth * dpr)), h = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    const H = this.H || 750;
    const camv = camera(o.cam, H, w / h, o.grow, o.top || 0, o.box);
    this.vp = camv.vp;
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const attr = (p, name, size, stride, off) => { const l = gl.getAttribLocation(p, name); if (l < 0) return; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride * 4, off * 4); };
    // Boden
    gl.useProgram(this.pTex);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vFloor);
    attr(this.pTex, "aPos", 3, 5, 0);
    attr(this.pTex, "aUV", 2, 5, 3);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.pTex, "uVP"), false, camv.vp);
    gl.uniform1f(gl.getUniformLocation(this.pTex, "uGrow"), 1);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    // Löcher in die Schablone schreiben (2.24.0): nur Schablone, keine Farbe, keine Tiefe
    const holes = this.holeN > 0 && this.gl.getContextAttributes?.()?.stencil;
    if (holes) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vHole);
      attr(this.pTex, "aPos", 3, 5, 0);
      attr(this.pTex, "aUV", 2, 5, 3);
      gl.enable(gl.STENCIL_TEST);
      gl.stencilFunc(gl.ALWAYS, 1, 0xff);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
      gl.colorMask(false, false, false, false);
      gl.drawArrays(gl.TRIANGLES, 0, this.holeN);
      gl.colorMask(true, true, true, true);
      gl.disable(gl.STENCIL_TEST);
    }
    gl.depthMask(true);
    // Wände: Durchsicht vorne (was zwischen Kamera und Mitte liegt), weich nachgeführt
    const yr = camv.a * DEG, dx = Math.sin(yr), dz = Math.cos(yr), R = Math.max(500, H / 2);
    // Durchsicht (seit 2.30.0 ein eigener Schalter o.see, unabhängig von den Wänden "full" | "low"; ältere Aufrufer geben walls "front")
    const front = (o.see ?? o.walls === "front") && camv.t < 80;
    let busy = false;
    // Möbel (2.30.0, Wunsch des Nutzers 2026-12-17: "durchsichtig, wo es Sinn macht, wenn sie im Weg stehen, je nach Winkel"): ein Stück vorne wird
    // durchsichtig, wenn es beim aktuellen Kippwinkel mehr als PIECE_HIDE der Wandhöhe Boden dahinter verdeckt (Höhe / tan(Kippwinkel)). Steil von oben
    // nur hohe Möbel (Schrank, Küche mit Oberschränken), flach auch niedrige; mit "Niedrig" zählt die gekappte Höhe
    const tanT = Math.tan(Math.max(5, camv.t) * DEG);
    for (const q of this.pieces || []) {
      const h = o.walls === "low" ? Math.min(q.top, o.cap ?? q.top) : q.top;
      const ahead = (((q.cx - camv.tg[0]) * dx + (q.cz - camv.tg[2]) * dz) / R) > 0.06;
      const want = front && ahead && h / tanT > PIECE_HIDE * (this.wallH || 1) ? PIECE_GHOST : 1;
      q.op += (want - q.op) * (o.instant ? 1 : 0.22);
      if (Math.abs(want - q.op) < 0.01) q.op = want; else busy = true;
    }
    for (const b of this.boxes) {
      if (b.decor) continue; // Möbel als Stück (oben)
      if (b.kind === "pane" && b.piece !== undefined) { b.op = this.pieceById?.get(b.piece)?.op ?? 1; continue; } // Glas der Dusche mit ihr
      const want = front && !b.below && b.kind !== "glass" && b.kind !== "pane" && (((b.cx - camv.tg[0]) * dx + (b.cz - camv.tg[2]) * dz) / R) > 0.06 ? 0.16 : 1;
      b.op += (want - b.op) * (o.instant ? 1 : 0.22);
      if (Math.abs(want - b.op) < 0.01) b.op = want; else busy = true;
    }
    const side = rgb(o.colors.side), topc = rgb(o.colors.top), glass = rgb(o.colors.glass), edge = rgb(o.colors.edge);
    gl.useProgram(this.pBox);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vBox);
    attr(this.pBox, "aPos", 3, 11, 0);
    attr(this.pBox, "aNor", 3, 11, 3);
    attr(this.pBox, "aTop", 1, 11, 6);
    attr(this.pBox, "aCol", 3, 11, 7);
    attr(this.pBox, "aLo", 1, 11, 10);
    const U = (n) => gl.getUniformLocation(this.pBox, n);
    gl.uniformMatrix4fv(U("uVP"), false, camv.vp);
    gl.uniform1f(U("uGrow"), Math.max(0.0001, o.grow));
    gl.uniform1f(U("uCap"), o.walls === "low" ? o.cap : 1e6);
    gl.uniform1f(U("uVC"), 0);
    // Abdunklung am Boden bis 14 % der Wandhöhe (rund 35 cm)
    gl.uniform1f(U("uAO"), Math.max(0.001, (o.top || 0) * 0.14));
    const ex = camv.eye;
    const far = (b) => -((b.cx - ex[0]) ** 2 + (b.cz - ex[2]) ** 2);
    const clear = (b) => b.kind === "glass" || b.kind === "pane";
    const solid = this.boxes.filter((b) => !b.decor && !b.below && !clear(b) && b.op >= 0.999);
    const thin = this.boxes.filter((b) => !b.below && (clear(b) || b.op < 0.999)).sort((a, b) => far(a) - far(b));
    // Gewählte Wände (Vorschau im Fenster "3D-Modell bearbeiten", 2.3.0) in der Akzentfarbe
    const sel = o.colors.sel ? rgb(o.colors.sel) : glass, selTop = o.colors.selTop ? rgb(o.colors.selTop) : sel;
    // Block (2026-12-15): heller Holzton, oben etwas dunkler; dieselbe Farbe wie auf der Karte des Fensters (plan3dedit MAP_COL.block)
    const wood = rgb(o.colors.block || BLOCK_SIDE), woodTop = rgb(o.colors.blockTop || BLOCK_TOP);
    const stone = rgb(STAIR_SIDE), stoneTop = rgb(STAIR_TOP), cloth = rgb(FABRIC_SIDE), clothTop = rgb(FABRIC_TOP), clay = rgb(CERAMIC_SIDE), clayTop = rgb(CERAMIC_TOP);
    // Unter dem Boden wird es nach unten dunkler (2.24.0): man sieht, dass die Treppe hinabführt
    const dim = (c, b) => (b.below ? c.map((v) => v * (1 - 0.6 * (b.kind === "shaft" ? 0.8 : b.deep))) : c);
    const one = (b) => {
      const isGlass = b.kind === "glass", isSel = b.kind === "sel", isBlock = b.kind === BLOCK, isStairB = b.kind === "stair", isCloth = b.kind === "fabric", isClay = b.kind === "ceramic";
      gl.uniform3fv(U("uSide"), dim(b.mat ? b.mat[0] : isGlass ? glass : isSel ? sel : isBlock ? wood : isStairB ? stone : isCloth ? cloth : isClay ? clay : side, b));
      gl.uniform3fv(U("uTopC"), dim(b.mat ? b.mat[1] : isGlass ? glass : isSel ? selTop : isBlock ? woodTop : isStairB ? stoneTop : isCloth ? clothTop : isClay ? clayTop : topc, b));
      gl.uniform1f(U("uAlpha"), isGlass ? 0.38 * b.op : b.kind === "pane" ? 0.3 * b.op : b.op);
      gl.drawArrays(gl.TRIANGLES, b.start, b.count);
    };
    // Unter dem Boden (Treppe nach unten) nur durch das Loch; ohne Schablone gar nicht (sonst schiene es durch den ganzen Boden)
    const under = this.boxes.filter((b) => b.below);
    if (under.length && holes) {
      gl.enable(gl.STENCIL_TEST);
      gl.stencilFunc(gl.EQUAL, 1, 0xff);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
      for (const b of under) one(b);
      gl.disable(gl.STENCIL_TEST);
    }
    for (const b of solid) one(b);
    // Möbel mit ihrer Farbe je Ecke: ganze Stücke in möglichst wenigen Aufrufen (aufeinanderfolgende in einem), durchsichtige danach von hinten nach
    // vorn, je zuerst nur in die Tiefe und dann mit LEQUAL: so zeigt ein durchsichtiges Stück nur seine vordersten Flächen, nie seine Teile innen
    if (this.decorN) {
      gl.uniform1f(U("uVC"), 1);
      gl.uniform1f(U("uAlpha"), 1);
      const ghosts = [];
      let r0 = -1, r1 = -1;
      const flush = () => { if (r1 > r0) gl.drawArrays(gl.TRIANGLES, r0, r1 - r0); r0 = r1 = -1; };
      for (const q of this.pieces || []) {
        if (q.op < 0.999) { flush(); ghosts.push(q); continue; }
        if (r1 === q.start) r1 = q.start + q.count;
        else { flush(); r0 = q.start; r1 = q.start + q.count; }
      }
      flush();
      if (!this.pieces?.length) gl.drawArrays(gl.TRIANGLES, this.decorStart, this.decorN);
      ghosts.sort((a, b) => far(a) - far(b));
      for (const q of ghosts) {
        gl.colorMask(false, false, false, false);
        gl.drawArrays(gl.TRIANGLES, q.start, q.count);
        gl.colorMask(true, true, true, true);
        gl.depthFunc(gl.LEQUAL);
        gl.depthMask(false);
        gl.uniform1f(U("uAlpha"), q.op);
        gl.drawArrays(gl.TRIANGLES, q.start, q.count);
        gl.depthMask(true);
        gl.depthFunc(gl.LESS);
      }
      gl.uniform1f(U("uAlpha"), 1);
      gl.uniform1f(U("uVC"), 0);
    }
    gl.depthMask(false);
    for (const b of thin) one(b);
    gl.depthMask(true);
    // Kanten der Wände und Linien der Sensoren
    gl.useProgram(this.pCol);
    const C = (n) => gl.getUniformLocation(this.pCol, n);
    gl.uniformMatrix4fv(C("uVP"), false, camv.vp);
    gl.uniform1f(C("uGrow"), Math.max(0.0001, o.grow));
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vEdge);
    attr(this.pCol, "aPos", 3, 7, 0);
    const uv = gl.getAttribLocation(this.pCol, "aUV");
    if (uv >= 0) gl.disableVertexAttribArray(uv);
    if (o.walls !== "low") {
      for (const b of this.boxes) {
        if (b.mat || b.kind === "glass" || (b.below && !holes)) continue;
        if (b.below) {
          gl.enable(gl.STENCIL_TEST);
          gl.stencilFunc(gl.EQUAL, 1, 0xff);
        }
        gl.uniform4f(C("uCol"), edge[0], edge[1], edge[2], 0.55 * b.op);
        gl.drawArrays(gl.LINES, b.eStart, b.eCount);
        if (b.below) gl.disable(gl.STENCIL_TEST);
      }
    }
    // Bewegte Teile (2.3.0): Dreiecke in Planeinheiten des Bildes [x, y, Höhe], je Gruppe eine Farbe; durchsichtige ohne Tiefe schreiben
    if (o.dyn?.length && o.grow > 0.05 && this._fwd) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vDyn || (this.vDyn = gl.createBuffer()));
      for (const d of o.dyn) {
        if (!d?.tris?.length) continue;
        const w = new Float32Array(d.tris.length);
        for (let j = 0; j < d.tris.length; j += 3) {
          const [vx, vy] = this._fwd(d.tris[j], d.tris[j + 1]);
          w[j] = vx - 500;
          w[j + 1] = d.tris[j + 2] * this._k;
          w[j + 2] = vy - H / 2;
        }
        gl.bufferData(gl.ARRAY_BUFFER, w, gl.DYNAMIC_DRAW);
        attr(this.pCol, "aPos", 3, 3, 0);
        const c = rgb(d.color);
        const a = Math.max(0, Math.min(1, d.alpha ?? 1));
        gl.uniform4f(C("uCol"), c[0], c[1], c[2], a);
        if (a < 1) gl.depthMask(false);
        gl.drawArrays(gl.TRIANGLES, 0, w.length / 3);
        gl.depthMask(true);
      }
    }
    if (o.stems?.length && o.grow > 0.05) {
      const s = [];
      for (const [x, y, hgt] of o.stems) s.push(x - 500, 0, y - H / 2, x - 500, hgt, y - H / 2);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vStem);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(s), gl.DYNAMIC_DRAW);
      attr(this.pCol, "aPos", 3, 3, 0);
      const st = rgb(o.colors.stem);
      gl.uniform4f(C("uCol"), st[0], st[1], st[2], 0.7);
      gl.drawArrays(gl.LINES, 0, s.length / 3);
    }
    return busy;
  }
}

// Boden des Modells: Planbild in der Lage der Ansicht (tf) und darüber die Farben der Bereiche und Zonen wie in 2D (rooms: [{ pts, fill, stroke, width }],
// Punkte auf dem Bild). Höchstens 2048 Bildpunkte breit und 4096 hoch (jede Grafikkarte nimmt das an)
export const SHADE = { BLUR: 14, DX: 3, DY: 4 }; // weicher Schatten am Wandfuss in Planeinheiten (Unschärfe, Versatz)
export function floorCanvas(o) {
  const H = o.H || 750;
  const s = Math.min(2.048, 4096 / H);
  const c = document.createElement("canvas");
  c.width = Math.round(1000 * s);
  c.height = Math.round(H * s);
  const g = c.getContext("2d");
  g.fillStyle = o.paper || "#fbfaf6";
  g.fillRect(0, 0, c.width, c.height);
  g.save();
  g.scale(s, s);
  const n = (v, d) => (Number.isFinite(v) ? v : d);
  const tf = o.tf || {};
  g.translate(500 + n(tf.x, 0), H / 2 + n(tf.y, 0));
  g.rotate((n(tf.r, 0) / 10) * DEG);
  g.scale(n(tf.s, 1000) / 1000, n(tf.s, 1000) / 1000);
  g.translate(-500, -H / 2);
  if (o.img) {
    try {
      if (o.dark) g.filter = "invert(.9) hue-rotate(180deg)";
      g.drawImage(o.img, 0, 0, 1000, H);
    } catch {
      /* ein Bild, das sich nicht zeichnen lässt: der Boden bleibt Papier */
    }
    g.filter = "none";
  }
  for (const r of o.rooms || []) {
    if (!r.pts?.length) continue;
    g.beginPath();
    r.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    if (r.fill) { g.fillStyle = r.fill; g.fill(); }
    if (r.stroke) { g.strokeStyle = r.stroke; g.lineWidth = r.width || 2; g.stroke(); }
  }
  // Weiche Schatten am Fuss der Wände (2.10.0): in den Boden gemalt, ohne Schattenrechnung im Zeichner. Nur was am Boden steht (z0 = 0), kein Glas
  if (o.shade?.length) {
    g.shadowColor = o.dark ? "rgba(0, 0, 0, .6)" : "rgba(40, 46, 60, .5)";
    g.shadowBlur = SHADE.BLUR * s;
    g.shadowOffsetX = SHADE.DX * s;
    g.shadowOffsetY = SHADE.DY * s;
    g.fillStyle = o.dark ? "rgba(0, 0, 0, .4)" : "rgba(60, 66, 80, .22)";
    // Alle Grundrisse in einem Pfad, einmal gefüllt: ein einziger Weichzeichner statt einem je Wandstück (bei einigen hundert Stücken am Handy spürbar)
    g.beginPath();
    for (const b of o.shade) {
      // Teile von Möbeln (2.29.0) werfen hier keinen Schatten: jedes Möbel hat einen eigenen, weicheren (unten)
      if (b[4] !== 0 || b[6] === "glass" || b[6] === "hole" || b[6] === "shadow" || isDecor(b[6])) continue;
      const cs = b[7] || [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]];
      cs.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
    }
    g.fill("nonzero");
    g.shadowColor = "transparent";
    // Möbel (2.29.0): nur ein weicher Schatten unter dem Möbel, ohne harten Rand. Die Grundrisse auf einer eigenen Fläche, deren Schatten an die
    // richtige Stelle fällt, während die Fläche selbst daneben liegt (ohne Drehung der Lage gerechnet: Versatz in Bildpunkten der Zeichenfläche)
    const feet = o.shade.filter((b) => b[6] === "shadow");
    if (feet.length) {
      const f = document.createElement("canvas");
      f.width = c.width;
      f.height = c.height;
      const fg = f.getContext("2d");
      fg.setTransform(g.getTransform());
      fg.fillStyle = "#000";
      fg.beginPath();
      for (const b of feet) fg.rect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
      fg.fill();
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.shadowColor = o.dark ? "rgba(0, 0, 0, .55)" : "rgba(40, 46, 60, .3)";
      g.shadowBlur = SHADE.BLUR * 0.6 * s;
      g.shadowOffsetX = c.width + SHADE.DX * 0.5 * s;
      g.shadowOffsetY = SHADE.DY * 0.5 * s;
      g.drawImage(f, -c.width, 0);
      g.restore();
    }
  }
  // Löcher im Boden (2.17.0): dunkel mit einem Schatten an den Rändern, damit man sieht, dass es dort offen ist (der Boden ist eine Textur)
  for (const b of o.shade || []) {
    if (b[6] !== "hole") continue;
    const [x0, y0, x1, y1] = b;
    g.fillStyle = o.dark ? "#050607" : "#2f343c";
    g.fillRect(x0, y0, x1 - x0, y1 - y0);
    // Treppe nach unten (2.22.0): die Stufen werden vom Anfang zum Ende dunkler, man sieht, wohin es hinuntergeht
    const st = b[8]?.stair;
    if (st) {
      const horiz = st.ux !== 0;
      for (let k = 0; k < st.n; k += 1) {
        const f = 1 - k / st.n;
        g.fillStyle = o.dark ? `rgba(160, 166, 176, ${0.05 + 0.3 * f})` : `rgba(235, 230, 220, ${0.12 + 0.75 * f})`;
        const a = (st.ux + st.uy > 0 ? (horiz ? x0 : y0) + (k * st.len) / st.n : (horiz ? x1 : y1) - ((k + 1) * st.len) / st.n);
        const w = st.len / st.n;
        if (horiz) g.fillRect(a + 0.6, y0 + 0.6, w - 1.2, y1 - y0 - 1.2);
        else g.fillRect(x0 + 0.6, a + 0.6, x1 - x0 - 1.2, w - 1.2);
      }
    }
    const edge = Math.max(1, Math.min(6, (x1 - x0) / 6, (y1 - y0) / 6));
    g.strokeStyle = o.dark ? "rgba(255, 255, 255, .12)" : "rgba(0, 0, 0, .45)";
    g.lineWidth = edge;
    g.strokeRect(x0 + edge / 2, y0 + edge / 2, x1 - x0 - edge, y1 - y0 - edge);
  }
  g.restore();
  return c;
}
