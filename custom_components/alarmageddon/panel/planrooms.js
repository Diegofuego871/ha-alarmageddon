// Räume erkennen (1.180.0, Wunsch des Nutzers 2026-12-08: "beim Plan überall Räume vorzeichnen und durchnummerieren; im Nachgang Namen anpassen und
// entscheiden, ob Zone oder Bereich"; Machbarkeit und Mockup docs/mockups/raeume-erkennen-v1, Variante A). Reiner Rechenkern ohne Abhängigkeiten,
// gerechnet nur im Browser auf dem Graustufenbild von planalign.grayOf; der Server sieht davon nichts und dekodiert weiterhin nie ein Bild.
//
// So wird gerechnet:
// 1. Raster aus Zellen (CELL Planeinheiten); eine Zelle ist Wand, wenn ein Bildpunkt darin deutlich dunkler ist als der helle Grund.
// 2. Sind die Wände dick, fallen dünne Striche weg (Türbögen, Schraffuren, Möbel, Schrift), lange gerade Linien bleiben (dünne Innenwände); sind alle
//    Striche dünn, fallen nur kleine freistehende Stücke weg (Schrift).
// 2a. Türen (2.1.3): an jeder Wandlücke ein Viertelkreis mit der Breite der Lücke an einer Laibung (Doppeltür: zwei halbe), mit Flügel auch in der Ecke;
//    Bogen und Flügel fallen aus dem Raster, die Lücke der Tür wird geschlossen. Die Wanddicke zählt nach Fläche (viele dünne Linien machen dicke Wände
//    nicht dünn), lange dünne Linien bleiben nur, wenn sie an einer dicken Wand hängen (ein Möbelstück ist kein Raum).
// 3. Türen und Fenster werden geschlossen: Lücken bis GAP zwischen zwei langen Wandstücken in derselben Zeile oder Spalte, nie über eine Wand hinweg, die
//    quer durch die Lücke geht (ein Flur zwischen zwei Zimmern bleibt offen).
// 4. Räume sind Becken mit grossem Abstand zur Wand (Wasserscheide); zwei Becken wachsen nur über eine breite Verbindung zusammen (NECK), nie mit dem
//    Aussenraum am Bildrand. Zu kleine und zu schmale Becken (Türtaschen, Reste) fallen weg.
// 5. Jede Fläche wird eine Form aus waagrechten und senkrechten Kanten (an ihren langen geraden Kanten geteilt), sonst ein vereinfachter Umriss; gerade
//    Kanten wachsen bis zur Wand und rücken in die Wand: bis zur Mitte, wenn dahinter ein Raum liegt, ganz durch eine Aussenwand.
// Was schon gezeichnet ist (`taken`), wird nie noch einmal vorgeschlagen (Bedingung des Nutzers 2026-12-08: die Erkennung muss auch über einen Plan mit
// gezeichneten Räumen laufen können).

export const ROOMS = {
  CELL: 2, // Kantenlänge einer Zelle in Planeinheiten
  NECK: 0.75, // zwei Becken wachsen zusammen, wenn ihre Verbindung mindestens so breit ist wie dieser Anteil des kleineren
  MIN_AREA: 1200, // kleinere Räume (Planeinheiten im Quadrat) fallen weg
  MIN_SHARE: 0.04, // ... ebenso Räume unter diesem Anteil des grössten erkannten Raums (Türflügel neben einem Wohnzimmer)
  MAX_SHARE: 0.6, // ein Becken über diesem Anteil des ganzen Plans ist kein Raum (der Grund ohne Wände)
  RECT_ERR: 0.08, // weicht das umschliessende Rechteck um höchstens diesen Anteil der Fläche ab (Türtaschen, runde Ecken), wird der Raum ein Rechteck
  ORTHO_ERR: 0.2, // ... sonst eine Form aus waagrechten und senkrechten Kanten, wenn sie höchstens so viel abweicht; sonst ein vereinfachter Umriss
  EDGE_MIN: 24, // eine gerade Kante des Raums ab dieser Länge (Planeinheiten) wird eine Kante der Form
  POCKET: 0.08, // ein kleiner Raum (unter diesem Anteil des grössten), der sein Rechteck schlecht füllt, ist eine Türtasche
  POCKET_FILL: 0.72,
  PEAK_SHARE: 0.35, // ein Raum, dessen grösster Kreis kleiner ist als dieser Anteil des mittleren Raums, ist eine Türtasche oder ein Rest unter einer Treppe
  OPEN: 3, // jeder Raum wird mit diesem Halbmesser (Zellen) geöffnet: schmale Zipfel durch nicht geschlossene Lücken fallen weg
  LONG: 80, // ... ausser langen geraden Linien (Planeinheiten): dünne Innenwände neben dicken Aussenwänden bleiben Wände, Türflügel (kürzer) nicht
  THICK: 3, // sind die Wände mindestens so dick (Zellen), fallen dünne Striche weg: Türbögen, Türflügel, Schraffuren, Möbel, Schrift
  GAP: 250, // Lücken in einer geraden Wand bis zu dieser Breite (Planeinheiten) werden geschlossen: Türen und Fenster
  RUN_THIN: 10, // ... wenn die Wand auf beiden Seiten der Lücke mindestens so lang ist (Zellen; bei dicken Wänden das Doppelte der Wanddicke)
  DOOR_HITS: 0.85, // Tür: so viele Punkte des Viertelkreises (15 bis 75 Grad) müssen auf einem Strich liegen
  DOOR_EMPTY: 0.3, // ... und höchstens so viele Punkte auf dem inneren Kreis (0,6 Halbmesser): eine Schraffur oder ein dunkler Fleck ist keine Tür
  DOOR_MIN: 20, // kleinere Bögen (Halbmesser in Planeinheiten) sind keine Tür: Möbel, Schrift, Zeichen
  SMALL: 80, // freistehende Striche, die in keine Richtung länger sind (Planeinheiten), fallen weg: Schrift, Zahlen, kleine Zeichen
  GROW: 40, // jede gerade Kante wächst bis zur Wand, höchstens so weit (Planeinheiten): was ein Fenster oder eine Tür an Fläche abgeschnitten hat, kommt zurück
  GROW_BLOCK: 0.1, // eine Kante wächst nicht weiter, sobald mehr als dieser Anteil ihrer Länge auf Wand oder einen anderen Raum trifft
  SIMPLIFY: 3, // Toleranz der Vereinfachung eines Umrisses (Planeinheiten)
  MAX_POINTS: 24, // höchstens so viele Ecken je Raum (sonst wird stärker vereinfacht)
  MAX_ROOMS: 40, // höchstens so viele Räume je Durchgang
  // Nur für die Räume (2.36.1, nie für das Wandraster des 3D-Modells: dessen alte Erkennung bleibt Bit für Bit):
  DIVIDE: 120, // ein frei stehendes Wandstück, das an beiden Enden bis auf diese Strecke (Planeinheiten, etwas mehr als eine Tür) an eine Wand reicht, ist eine Trennwand und bleibt (ein schmales Band: bis GAP)
  HOLE: 1, // ein Becken, dessen Löcher zusammen grösser sind als dieser Anteil seiner eigenen Fläche, ist kein Raum: der Streifen zwischen Blattrahmen und Haus
  ISLAND: 0.1, // ein frei stehendes Wandstück bis zu diesem Anteil des Plans (Rahmen) teilt keinen Raum: Treppe, Möbel, Brüstung; ein Haus in einem Blattrahmen ist grösser
};

// Schwelle zwischen Wand und Grund: Mitte zwischen den dunkelsten (0,5 %) und den hellen (90 %) Bildpunkten; null, wenn das Bild kaum Kontrast hat
function threshold(img) {
  const hist = new Uint32Array(256);
  const step = Math.max(1, Math.floor(img.data.length / 400000));
  let n = 0;
  for (let i = 0; i < img.data.length; i += step) {
    hist[img.data[i]] += 1;
    n += 1;
  }
  const at = (share) => {
    let sum = 0;
    for (let v = 0; v < 256; v += 1) {
      sum += hist[v];
      if (sum >= n * share) return v;
    }
    return 255;
  };
  const dark = at(0.005), bright = at(0.9);
  return bright - dark < 40 ? null : (dark + bright) / 2;
}

// Raster: 1 = Wand. Eine Zelle ist Wand, wenn ihr dunkelster Bildpunkt unter der Schwelle liegt (so bleibt auch ein Strich von einem Bildpunkt eine Wand)
// `zones` (2.36.1, nur detectRooms über roomGrid): dünne Striche strenger aussortieren (thinOut). Ohne `zones` rechnet alles wie bisher: das 3D-Modell
// liest dieses Raster, und seine alte Erkennung muss für gespeicherte Modelle Bit für Bit bleiben
export function wallGrid(img, W, H, o = ROOMS, zones = false) {
  const thr = threshold(img);
  if (thr === null) return null;
  const gw = Math.ceil(W / o.CELL), gh = Math.ceil(H / o.CELL);
  const wall = new Uint8Array(gw * gh);
  const ps = img.s * o.CELL;
  for (let gy = 0; gy < gh; gy += 1) {
    const y0 = Math.floor(gy * ps), y1 = Math.min(img.h, Math.max(y0 + 1, Math.floor((gy + 1) * ps)));
    for (let gx = 0; gx < gw; gx += 1) {
      const x0 = Math.floor(gx * ps), x1 = Math.min(img.w, Math.max(x0 + 1, Math.floor((gx + 1) * ps)));
      let min = 255;
      for (let y = y0; y < y1 && min >= thr; y += 1) for (let x = x0; x < x1; x += 1) if (img.data[y * img.w + x] < min) min = img.data[y * img.w + x];
      if (min < thr) wall[gy * gw + gx] = 1;
    }
  }
  const t = thickness(wall, gw, gh);
  // Dicke Wände: dünne Striche weg, dann Türen schliessen, danach Kleines weg (ein Wandstück zwischen zwei Türen hängt dann wieder an den Wänden).
  // Dünne Striche: Schrift zuerst weg, sonst schlösse eine Zeile Text über eine Tür hinweg; ein kurzes Wandstück fällt dabei mit weg, die Lücke
  // links und rechts davon schliesst sich dann in einem Zug
  const small = Math.round(o.SMALL / o.CELL);
  const thinned = t >= o.THICK ? thinOut(wall, gw, gh, Math.round(o.LONG / o.CELL), zones) : dropSmall(wall, gw, gh, small);
  const minRun = t >= o.THICK ? 2 * t : o.RUN_THIN;
  // Türflügel und Türbögen sind nie Wand (2.1.3, Meldung des Nutzers 2026-12-10: Türen wurden als runde Wand erkannt): gefunden im ganzen Raster, auch
  // wenn dünne Striche schon weg sind (dicke Wände), entfernt aus dem Raster ohne dünne Striche
  const doors = findDoors(wall, gw, gh, Math.round(o.GAP / o.CELL), minRun, o);
  const cleared = clearDoors(thinned, gw, gh, doors);
  const pre = shutDoors(cleared.slice(), gw, gh, doors, t);
  const closed = closeGaps(pre, gw, gh, Math.round(o.GAP / o.CELL), minRun, t + 2);
  // Für das 3D-Modell (2.2.0): `open` sind die Wände mit ihren Öffnungen (Türen, Fenster, Durchgänge offen), `raw` das Raster mit allen Strichen
  // (Glaslinien eines Fensters); `wall` (geschlossen) bleibt die Grundlage der Räume
  return {
    wall: dropSmall(closed, gw, gh, small), open: dropSmall(cleared, gw, gh, small), raw: wall, gw, gh, thick: t,
    doors: doors.map((d) => ({ ...d, x: d.x * o.CELL, y: d.y * o.CELL, r: d.r * o.CELL })),
  };
}

// Türen finden: an jeder Lücke zwischen zwei langen Wandstücken einer Zeile (Spalte) wird an beiden Laibungen und auf beiden Seiten der Wand ein
// Viertelkreis mit der Breite der Lücke als Halbmesser geprüft (bei Doppeltüren die halbe Breite an beiden Laibungen). Eine Tür ist es, wenn fast jeder
// Punkt des Bogens auf einem Strich liegt (DOOR_HITS) und der Bogen nicht in einer dunklen Fläche liegt (DOOR_EMPTY). Eine gerade Wand schneidet einen
// Kreis höchstens zweimal: sie wird nie für einen Bogen gehalten. Lage in Zellen (Mitte einer Zelle = ganze Zahl), `u` zeigt der Wand entlang zur
// anderen Laibung, `n` in den Raum, in den die Tür aufgeht.
function findDoors(wall, gw, gh, gap, minRun, o) {
  const at = (x, y) => x >= 0 && y >= 0 && x < gw && y < gh && wall[y * gw + x] === 1;
  const near = (px, py) => {
    const x = Math.round(px), y = Math.round(py);
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (at(x + dx, y + dy)) return true;
    return false;
  };
  const K = 16;
  const isArc = (d) => {
    let hits = 0, inner = 0, ring = 0;
    const pt = (f, c, s) => near(d.x + f * (c * d.ux + s * d.nx), d.y + f * (c * d.uy + s * d.ny));
    for (let k = 0; k < K; k += 1) {
      const a = ((15 + (60 * k) / (K - 1)) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
      if (pt(d.r, c, s)) hits += 1;
      if (pt(0.6 * d.r, c, s)) inner += 1;
      // Ein Bogen ist ein dünner Strich: knapp innen und aussen ist es leer (eine Schraffur oder eine Fläche ist überall voll)
      if (pt(d.r - 3, c, s)) ring += 1;
      if (pt(d.r + 3, c, s)) ring += 1;
    }
    return d.r >= o.DOOR_MIN / o.CELL && hits >= o.DOOR_HITS * K && inner <= o.DOOR_EMPTY * K && ring <= o.DOOR_EMPTY * 2 * K ? hits : 0;
  };
  // Der Flügel: eine gerade Linie von der Laibung in den Raum, so lang wie der Halbmesser (gleich daneben oder ein, zwei Zellen in der Lücke)
  const hasLeaf = (d) => {
    for (const shift of [0, 1, 2]) {
      let hits = 0;
      for (let k = 0; k < 10; k += 1) {
        const t = (0.15 + 0.08 * k) * d.r;
        if (near(d.x + shift * d.ux + t * d.nx, d.y + shift * d.uy + t * d.ny)) hits += 1;
      }
      if (hits >= 9) return true;
    }
    return false;
  };
  // Alle Kandidaten mit Güte (Treffer auf dem Bogen, Flügel); am Ende gilt je Tür nur der beste
  const cands = [];
  // strict: beide Seiten der Lücke sind lange Wandstücke; sonst (Tür in der Ecke) gilt nur ein Bogen mit Flügel
  const tryGap = (a, b, line, horiz, strict) => {
    const w = b - a + 1;
    if (w < 3) return;
    // Die Laibung an der Vorderkante der Wand (davor ist frei) passt am besten; Laibungen in der Wand drin sehen denselben Bogen etwas verschoben
    const front = (d) => !at(Math.floor(d.x - 0.5 * d.ux + 0.5 * d.nx + 0.5), Math.floor(d.y - 0.5 * d.uy + 0.5 * d.ny + 0.5));
    const score = (d) => {
      const hits = isArc(d);
      if (!hits) return 0;
      const leaf = hasLeaf(d);
      return strict || leaf ? hits + (leaf ? 4 : 0) + (front(d) ? 3 : 0) : 0;
    };
    for (const side of [1, -1]) {
      const nx = horiz ? 0 : side, ny = horiz ? side : 0;
      const off = line + side * 0.5; // die Laibung an der Seite der Wand, in die die Tür aufgeht
      const hinge = (end, dir, r) => (horiz ? { x: end, y: off, ux: dir, uy: 0, nx, ny, r } : { x: off, y: end, ux: 0, uy: dir, nx, ny, r });
      for (const dr of [0, -1, 1, -2, 2]) {
        for (const d of [hinge(a - 0.5, 1, w + dr), hinge(b + 0.5, -1, w + dr)]) {
          const q = score(d);
          if (q) cands.push({ d, q: q - Math.abs(dr) * 0.5 });
        }
      }
      // Doppeltür: zwei Flügel mit der halben Breite
      const l = hinge(a - 0.5, 1, w / 2), r = hinge(b + 0.5, -1, w / 2);
      const ql = score(l), qr = score(r);
      if (ql && qr) cands.push({ d: l, q: ql }, { d: r, q: qr });
    }
  };
  const scan = (len, lines, cell, horiz) => {
    // Mindestens eine Seite der Lücke ist ein langes Wandstück; die andere darf eine Wand sein, die die Zeile nur kreuzt (Tür in der Ecke). Der Bogen
    // entscheidet, nicht die Lücke: an einer Lücke ohne Bogen wird nichts gefunden
    for (let line = 0; line < lines; line += 1) {
      let prevEnd = -1, prevLong = false, run = 0;
      for (let k = 0; k <= len; k += 1) {
        if (k < len && cell(k, line)) { run += 1; continue; }
        if (run) {
          const start = k - run, long = run >= minRun;
          if (prevEnd >= 0 && (long || prevLong) && start - prevEnd - 1 <= gap) tryGap(prevEnd + 1, start - 1, line, horiz, long && prevLong);
          prevEnd = k - 1;
          prevLong = long;
        }
        run = 0;
      }
    }
  };
  scan(gw, gh, (x, y) => at(x, y), true);
  scan(gh, gw, (y, x) => at(x, y), false);
  // Je Tür nur der beste Kandidat: dieselbe Tür aus mehreren Zeilen einer dicken Wand, von der anderen Laibung oder der anderen Seite der Wand aus
  // gesehen fällt weg (eine Tür geht nur zu einer Seite auf)
  cands.sort((p, q) => q.q - p.q);
  const doors = [];
  for (const { d } of cands) {
    const clash = doors.some((e) => {
      if (Math.hypot(e.x - d.x, e.y - d.y) <= Math.max(6, 0.5 * e.r)) return true;
      const along = (d.x - e.x) * e.ux + (d.y - e.y) * e.uy, across = Math.abs((d.x - e.x) * e.nx + (d.y - e.y) * e.ny);
      return (e.ux === d.ux && e.uy === d.uy) || (e.ux === -d.ux && e.uy === -d.uy) ? along > 0 && along < e.r - 2 && across <= 12 : false;
    });
    if (!clash) doors.push(d);
  }
  return doors;
}

// Die Lücke jeder Tür schliessen (von der Laibung über die Breite des Flügels, durch die ganze Wand): auch an einer Tür in der Ecke, deren Lücke nicht
// zwischen zwei langen Wandstücken liegt (closeGaps schlösse sie nicht)
function shutDoors(wall, gw, gh, doors, t) {
  const cell = (px, py) => {
    const x = Math.floor(px + 0.5), y = Math.floor(py + 0.5);
    return x >= 0 && y >= 0 && x < gw && y < gh ? y * gw + x : -1;
  };
  const src = wall.slice();
  for (const d of doors) {
    // So tief, wie die Laibung Wand ist (höchstens die Wanddicke): nie über die Wand hinaus
    for (let q = 1; q <= Math.max(1, t); q += 1) {
      const jamb = cell(d.x - 0.5 * d.ux - (q - 0.5) * d.nx, d.y - 0.5 * d.uy - (q - 0.5) * d.ny);
      if (jamb < 0 || !src[jamb]) break;
      for (let k = 0; k < Math.round(d.r); k += 1) {
        const i = cell(d.x + (k + 0.5) * d.ux - (q - 0.5) * d.nx, d.y + (k + 0.5) * d.uy - (q - 0.5) * d.ny);
        if (i >= 0) wall[i] = 1;
      }
    }
  }
  return wall;
}

// Bogen und Flügel jeder Tür aus dem Raster nehmen. Nie die Wand selbst (alles bis 1,5 Zellen vor der Laibung) und nie eine lange gerade Linie, die durch
// den Bogen oder am Flügel entlang läuft (eine echte Wand: auf der Seite, in die die Tür aufgeht, länger als 1,4 Halbmesser). Gezählt wird nur auf dieser
// Seite: das Ende eines Bogens setzt oft eine Wand fort, die an der Laibung endet; als Teil dieser Wand bliebe es stehen und sähe aus wie eine Wand quer
// durch die Lücke (dann bliebe die Tür offen)
function clearDoors(wall, gw, gh, doors) {
  if (!doors.length) return wall;
  const out = wall.slice();
  for (const d of doors) {
    const swing = (x, y) => x >= 0 && y >= 0 && x < gw && y < gh && wall[y * gw + x] === 1 && (x - d.x) * d.nx + (y - d.y) * d.ny >= 1.5;
    const runAt = (x, y, dx, dy) => {
      let n = 1;
      for (let k = 1; swing(x + k * dx, y + k * dy); k += 1) n += 1;
      for (let k = 1; swing(x - k * dx, y - k * dy); k += 1) n += 1;
      return n;
    };
    const R = Math.ceil(d.r) + 3;
    const cx = Math.round(d.x), cy = Math.round(d.y);
    for (let y = Math.max(0, cy - R); y <= Math.min(gh - 1, cy + R); y += 1) {
      for (let x = Math.max(0, cx - R); x <= Math.min(gw - 1, cx + R); x += 1) {
        if (!wall[y * gw + x]) continue;
        const dx = x - d.x, dy = y - d.y;
        const along = dx * d.ux + dy * d.uy, out2 = dx * d.nx + dy * d.ny;
        if (out2 < 1.5) continue;
        const onArc = along >= -1.5 && Math.abs(Math.hypot(dx, dy) - d.r) <= 1.6;
        const onLeaf = Math.abs(along) <= 1.6 && out2 <= d.r + 1.5;
        if (!onArc && !onLeaf) continue;
        const long = 1.4 * d.r;
        if (runAt(x, y, 1, 0) >= long || runAt(x, y, 0, 1) >= long) continue;
        out[y * gw + x] = 0;
      }
    }
  }
  return out;
}

// Freistehende kleine Striche weg (Schrift, Zahlen, Zeichen): zusammenhängende Wandstücke, deren Rahmen in beiden Richtungen kürzer ist als `small`
function dropSmall(wall, gw, gh, small) {
  const out = wall.slice();
  const seen = new Uint8Array(gw * gh);
  const stack = [];
  for (let s = 0; s < out.length; s += 1) {
    if (!out[s] || seen[s]) continue;
    const part = [];
    let [x0, y0, x1, y1] = [gw, gh, -1, -1];
    stack.push(s);
    seen[s] = 1;
    while (stack.length) {
      const i = stack.pop();
      part.push(i);
      const x = i % gw, y = (i / gw) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue;
        const j = yy * gw + xx;
        if (out[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
      }
    }
    if (x1 - x0 < small && y1 - y0 < small) for (const i of part) out[i] = 0;
  }
  return out;
}

// Dünne Striche weg (Öffnen mit 3 × 3): was nicht mindestens drei Zellen dick ist, fällt weg, dicke Wände bleiben, wie sie sind. Lange gerade Striche
// (waagrecht oder senkrecht, mindestens `long` Zellen) bleiben: das sind dünne Innenwände, keine Türbögen, Schraffuren oder Schrift
// `zones` (nur für die Räume, 2.36.1): strenger, siehe unten. Eine Prüfung der Füllung je Zelle ("Tinte") gab es in einer ersten Fassung; sie fand in
// Plänen mit gerasterten oder schraffierten Wänden keinen Raum mehr und brachte sonst kaum etwas: nie wieder die Helligkeit einer Wand bewerten
function thinOut(wall, gw, gh, long, zones = false) {
  const core = new Uint8Array(gw * gh);
  for (let y = 1; y < gh - 1; y += 1) {
    for (let x = 1; x < gw - 1; x += 1) {
      let all = 1;
      for (let dy = -1; dy <= 1 && all; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (!wall[(y + dy) * gw + x + dx]) { all = 0; break; }
      core[y * gw + x] = all;
    }
  }
  if (zones) {
    // Ein einzelner Kern ist keine Wand: wo zwei dünne Striche sich kreuzen oder eine Ecke bilden (ein Möbelstück in einem leicht gedrehten oder
    // gescannten Bild), ist ein Fleck von drei, vier Zellen ganz Wand, und der Strich galt als "an einer dicken Wand". Eine dicke Wand hat der Länge
    // nach viele Kerne: was in keiner Richtung vier Kerne weit reicht, fällt weg
    const seen = new Uint8Array(gw * gh), st = [];
    for (let s0 = 0; s0 < core.length; s0 += 1) {
      if (!core[s0] || seen[s0]) continue;
      const part = [];
      let [x0, y0, x1, y1] = [gw, gh, -1, -1];
      st.push(s0);
      seen[s0] = 1;
      while (st.length) {
        const i = st.pop();
        part.push(i);
        const x = i % gw, y = (i / gw) | 0;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
        for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
          const j = i + dy * gw + dx;
          if (j >= 0 && j < core.length && core[j] && !seen[j]) { seen[j] = 1; st.push(j); }
        }
      }
      if (x1 - x0 < 3 && y1 - y0 < 3) for (const i of part) core[i] = 0;
    }
  }
  const out = new Uint8Array(gw * gh);
  for (let y = 0; y < gh; y += 1) {
    for (let x = 0; x < gw; x += 1) {
      if (!wall[y * gw + x]) continue;
      let hit = 0;
      for (let dy = -1; dy <= 1 && !hit; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < gw && yy < gh && core[yy * gw + xx]) { hit = 1; break; }
      }
      out[y * gw + x] = hit;
    }
  }
  const keepRuns = (len, at, set) => {
    let run = 0;
    for (let k = 0; k <= len; k += 1) {
      if (k < len && at(k)) { run += 1; continue; }
      if (run >= long) for (let j = k - run; j < k; j += 1) set(j);
      run = 0;
    }
  };
  const lines = new Uint8Array(gw * gh);
  // Für die Räume (`zones`) zählt nur die Länge des Strichs selbst: bisher zählte die Dicke der Wand mit, an der er hängt, und ein Strich von 60 Einheiten
  // an einer Wand von 20 (die Seite einer Küchenzeile) galt als lange dünne Innenwand
  const thin = zones ? (i) => wall[i] && !out[i] : (i) => wall[i];
  for (let y = 0; y < gh; y += 1) keepRuns(gw, (x) => thin(y * gw + x), (x) => { lines[y * gw + x] = 1; });
  for (let x = 0; x < gw; x += 1) keepRuns(gh, (y) => thin(y * gw + x), (y) => { lines[y * gw + x] = 1; });
  // Eine dünne Innenwand hängt an den dicken Wänden; ein Möbelstück (Tisch, Bett, Sofa) steht frei und wäre sonst ein eigener Raum (2.1.3, Bildschirmfoto
  // des Nutzers 2026-12-10). Lange Linien bleiben darum nur, wenn ihr Stück eine dicke Wand berührt
  const seen = new Uint8Array(gw * gh);
  const stack = [];
  for (let s0 = 0; s0 < lines.length; s0 += 1) {
    if (!lines[s0] || seen[s0] || out[s0]) continue;
    const part = [];
    let touches = false;
    stack.push(s0);
    seen[s0] = 1;
    while (stack.length) {
      const i = stack.pop();
      part.push(i);
      const x = i % gw, y = (i / gw) | 0;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue;
        const j = yy * gw + xx;
        if (out[j]) touches = true;
        else if (lines[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
      }
    }
    if (touches) for (const i of part) out[i] = 1;
  }
  return out;
}

// Häufigste Länge der Wandstücke in Zeilen und Spalten: so dick sind die Wände (jede Wand, die eine Zeile kreuzt, ergibt ein Stück ihrer Dicke)
function thickness(wall, gw, gh) {
  const hist = new Uint32Array(41);
  const scan = (len, at) => {
    let run = 0;
    for (let k = 0; k <= len; k += 1) {
      if (k < len && at(k)) run += 1;
      else {
        if (run && run <= 40) hist[run] += 1;
        run = 0;
      }
    }
  };
  for (let y = 0; y < gh; y += 1) scan(gw, (x) => wall[y * gw + x]);
  for (let x = 0; x < gw; x += 1) scan(gh, (y) => wall[y * gw + x]);
  // Nach Fläche gewichtet (2.1.3): viele dünne Linien (Geländer, Glaslinien, Möbel, Schrift) machen sonst aus dicken Wänden "dünne", und dünne
  // Striche blieben als Wand stehen (Möbel als Raum, Bildschirmfoto des Nutzers 2026-12-10)
  let best = 1;
  for (let v = 1; v <= 40; v += 1) if (hist[v] * v > hist[best] * best) best = v;
  return best;
}

// Türen und Fenster schliessen: in jeder Zeile (und Spalte) wird die Lücke zwischen zwei langen Wandstücken bis GAP zur Wand. Kurze Stücke (eine Wand,
// die die Zeile nur kreuzt, ein Türbogen) schliessen nie etwas
// Eine Lücke wird nur geschlossen, wenn beide Enden freie Wandenden sind (Türzargen): endet eine Wand an einer quer durchgehenden Wand (Flur zwischen
// zwei Zimmern mit Wänden auf gleicher Höhe), bleibt sie offen
function closeGaps(wall, gw, gh, gap, minRun, reach) {
  const out = wall.slice();
  const isWall = (x, y) => x >= 0 && y >= 0 && x < gw && y < gh && wall[y * gw + x] === 1;
  const scan = (len, at, set, cross) => {
    let prevEnd = -1, prevLen = 0, run = 0, between = [];
    for (let k = 0; k <= len; k += 1) {
      if (k < len && at(k)) { run += 1; continue; }
      // Kurze Stücke dazwischen (eine Wand, die die Lücke kreuzt, ein Möbelstrich) zählen nicht: gemessen wird zwischen den langen Stücken
      // Eine Wand, die die Lücke kreuzt und auf beiden Seiten weitergeht, trennt zwei Räume: dann bleibt die Lücke offen
      if (run >= minRun) {
        const start = k - run;
        if (prevLen && start - prevEnd - 1 <= gap && !cross(prevEnd) && !cross(start) && !between.some(cross)) for (let j = prevEnd + 1; j < start; j += 1) set(j);
        prevEnd = k - 1;
        prevLen = run;
        between = [];
      } else if (run) {
        for (let j = k - run; j < k; j += 1) between.push(j);
      }
      run = 0;
    }
  };
  for (let y = 0; y < gh; y += 1) scan(gw, (x) => wall[y * gw + x], (x) => { out[y * gw + x] = 1; }, (x) => isWall(x, y - reach) && isWall(x, y + reach));
  for (let x = 0; x < gw; x += 1) scan(gh, (y) => wall[y * gw + x], (y) => { out[y * gw + x] = 1; }, (y) => isWall(x - reach, y) && isWall(x + reach, y));
  return out;
}

// Abstand jeder freien Zelle zur nächsten Wand (Fasen-Abstand 3/4, in Dritteln einer Zelle); Wände haben 0
export function distances(wall, gw, gh) {
  const d = new Int32Array(gw * gh);
  const BIG = 1 << 28;
  for (let i = 0; i < d.length; i += 1) d[i] = wall[i] ? 0 : BIG;
  const at = (x, y) => (x < 0 || y < 0 || x >= gw || y >= gh ? BIG : d[y * gw + x]);
  for (let y = 0; y < gh; y += 1) {
    for (let x = 0; x < gw; x += 1) {
      const i = y * gw + x;
      if (!d[i]) continue;
      d[i] = Math.min(d[i], at(x - 1, y) + 3, at(x, y - 1) + 3, at(x - 1, y - 1) + 4, at(x + 1, y - 1) + 4);
    }
  }
  for (let y = gh - 1; y >= 0; y -= 1) {
    for (let x = gw - 1; x >= 0; x -= 1) {
      const i = y * gw + x;
      if (!d[i]) continue;
      d[i] = Math.min(d[i], at(x + 1, y) + 3, at(x, y + 1) + 3, at(x + 1, y + 1) + 4, at(x - 1, y + 1) + 4);
    }
  }
  // Ein Plan ganz ohne Wand ergäbe überall BIG: dann gibt es keine Räume
  for (let i = 0; i < d.length; i += 1) if (d[i] >= BIG) d[i] = 0;
  return d;
}

// Becken: von der Mitte (grösster Abstand) nach aussen, Stufe für Stufe. Innerhalb einer Stufe wachsen alle Becken gleichmässig (Warteschlange), so treffen
// sich zwei Räume in der Mitte einer Türöffnung und ein Raum läuft nie Zeile für Zeile durch ein Fenster nach draussen. Was danach auf einer Stufe noch
// frei ist, beginnt ein neues Becken. Zwei Becken wachsen nur über eine breite Verbindung zusammen (NECK), nie mit einem Becken am Bildrand (draussen)
export function basins(d, wall, gw, gh, o) {
  const n = gw * gh;
  let max = 0;
  for (let i = 0; i < n; i += 1) if (d[i] > max) max = d[i];
  const count = new Int32Array(max + 2);
  for (let i = 0; i < n; i += 1) if (!wall[i] && d[i] > 0) count[d[i]] += 1;
  const start = new Int32Array(max + 2);
  for (let v = 1; v <= max + 1; v += 1) start[v] = start[v - 1] + count[v - 1];
  const byLevel = new Int32Array(start[max + 1]);
  const fill = start.slice();
  for (let i = 0; i < n; i += 1) if (!wall[i] && d[i] > 0) byLevel[fill[d[i]]++] = i;
  const label = new Int32Array(n);
  const parent = [0], peak = [0], edge = [false];
  const find = (a) => {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]];
      a = parent[a];
    }
    return a;
  };
  const nb = (i, fn) => {
    const x = i % gw, y = (i / gw) | 0;
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      if (!dx && !dy) continue;
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < gw && yy < gh) fn(yy * gw + xx);
    }
  };
  const border = (i) => {
    const x = i % gw, y = (i / gw) | 0;
    return !x || !y || x === gw - 1 || y === gh - 1;
  };
  // Eine Zelle nimmt die Becken ihrer Nachbarn: das erste, weitere nur zusammen, wenn die Stelle breit genug ist
  const join = (i) => {
    let own = 0;
    nb(i, (j) => {
      const l = label[j];
      if (!l) return;
      const r = find(l);
      if (!own) { own = r; return; }
      if (r === own) return;
      if (!edge[own] && !edge[r] && d[i] >= o.NECK * Math.min(peak[own], peak[r])) {
        const [keep, gone] = peak[own] >= peak[r] ? [own, r] : [r, own];
        parent[gone] = keep;
        own = keep;
      }
    });
    return own;
  };
  const queue = new Int32Array(n);
  for (let level = max; level >= 1; level -= 1) {
    const a = start[level], b = start[level] + count[level];
    if (a === b) continue;
    // Wachsen: zuerst die Zellen dieser Stufe, die an ein Becken grenzen, dann ihre Nachbarn auf derselben Stufe, der Reihe nach
    let head = 0, tail = 0;
    const queued = new Set();
    for (let k = a; k < b; k += 1) {
      const i = byLevel[k];
      let near = false;
      nb(i, (j) => { if (label[j]) near = true; });
      if (near) { queue[tail++] = i; queued.add(i); }
    }
    while (head < tail) {
      const i = queue[head++];
      if (label[i]) continue;
      const own = join(i);
      if (!own) continue;
      label[i] = own;
      if (border(i)) edge[own] = true;
      nb(i, (j) => { if (!label[j] && !wall[j] && d[j] === level && !queued.has(j)) { queued.add(j); queue[tail++] = j; } });
    }
    // Was auf dieser Stufe noch frei ist, beginnt neue Becken (eine zusammenhängende Fläche gleicher Stufe ist ein Becken)
    for (let k = a; k < b; k += 1) {
      const s0 = byLevel[k];
      if (label[s0]) continue;
      const own = parent.length;
      parent.push(own);
      peak.push(level);
      edge.push(false);
      head = 0; tail = 0;
      queue[tail++] = s0;
      label[s0] = own;
      while (head < tail) {
        const i = queue[head++];
        if (border(i)) edge[own] = true;
        nb(i, (j) => { if (!label[j] && !wall[j] && d[j] === level) { label[j] = own; queue[tail++] = j; } });
      }
    }
  }
  for (let i = 0; i < n; i += 1) if (label[i]) label[i] = find(label[i]);
  return label;
}

// Öffnen einer Zellmenge um `rad` Zellen: was weiter als `rad` vom Rand entfernt liegt, und alles bis `rad` darum herum, innerhalb der Menge; nur das
// grösste zusammenhängende Stück bleibt. null, wenn nichts übrig bleibt
function opened(cells, bw, bh, rad) {
  const pad = rad + 1, pw = bw + 2 * pad, ph = bh + 2 * pad;
  const notIn = new Uint8Array(pw * ph).fill(1);
  for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) if (cells[y * bw + x]) notIn[(y + pad) * pw + x + pad] = 0;
  const inner = distances(notIn, pw, ph);
  // Kern: Zellen mindestens `rad` vom Rand; distances() misst den Abstand zu Zellen mit 1, darum ist der Kern hier mit 1 markiert
  const core = new Uint8Array(pw * ph);
  let any = false;
  for (let i = 0; i < core.length; i += 1) if (inner[i] >= 3 * rad) { core[i] = 1; any = true; }
  if (!any) return null;
  const grow = distances(core, pw, ph);
  const out = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) {
    const i = (y + pad) * pw + x + pad;
    if (cells[y * bw + x] && grow[i] <= 3 * rad) out[y * bw + x] = 1;
  }
  // Grösstes zusammenhängendes Stück
  const seen = new Uint8Array(bw * bh);
  let best = null, bestN = 0;
  for (let s = 0; s < out.length; s += 1) {
    if (!out[s] || seen[s]) continue;
    const part = [];
    const stack = [s];
    seen[s] = 1;
    while (stack.length) {
      const i = stack.pop();
      part.push(i);
      const x = i % bw, y = (i / bw) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < bw - 1 ? i + 1 : -1, y > 0 ? i - bw : -1, y < bh - 1 ? i + bw : -1]) if (j >= 0 && out[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
    }
    if (part.length > bestN) { bestN = part.length; best = part; }
  }
  const res = new Uint8Array(bw * bh);
  for (const i of best) res[i] = 1;
  return res;
}

// Form aus waagrechten und senkrechten Kanten: die Zellmenge wird an ihren langen geraden Kanten (Bruchstellen, mindestens EDGE_MIN lang) in ein grobes
// Raster geteilt; jedes grobe Feld gehört dazu, wenn es zur Hälfte gefüllt ist. Türbögen und runde Ecken ergeben keine lange gerade Kante und fallen weg.
// Ergebnis { pts, err } (err: abweichende Zellen im Verhältnis zur Fläche) oder null
function rectilinear(cells, bw, bh, filled, o) {
  const vx = new Int32Array(bw + 1), hy = new Int32Array(bh + 1);
  const at = (x, y) => x >= 0 && y >= 0 && x < bw && y < bh && cells[y * bw + x] === 1;
  for (let y = 0; y < bh; y += 1) for (let x = 0; x <= bw; x += 1) if (at(x - 1, y) !== at(x, y)) vx[x] += 1;
  for (let x = 0; x < bw; x += 1) for (let y = 0; y <= bh; y += 1) if (at(x, y - 1) !== at(x, y)) hy[y] += 1;
  const minLen = o.EDGE_MIN / o.CELL;
  const breaks = (arr) => {
    const out = [0, arr.length - 1];
    for (let i = 2; i < arr.length - 2; i += 1) {
      const s = arr[i - 1] + arr[i] + arr[i + 1];
      const l = arr[i - 2] + arr[i - 1] + arr[i], r = arr[i] + arr[i + 1] + arr[i + 2];
      if (s >= minLen && arr[i] >= arr[i - 1] && arr[i] >= arr[i + 1] && s >= l && s >= r) out.push(i);
    }
    const sorted = [...new Set(out)].sort((a, b) => a - b);
    return sorted.filter((v, k) => k === 0 || k === sorted.length - 1 || (v - sorted[k - 1] > 2 && sorted[sorted.length - 1] - v > 2));
  };
  const xs = breaks(vx), ys = breaks(hy);
  const cw = xs.length - 1, ch = ys.length - 1;
  if (cw * ch > 400) return null;
  const coarse = new Uint8Array(cw * ch);
  let err = 0;
  for (let j = 0; j < ch; j += 1) {
    for (let i = 0; i < cw; i += 1) {
      let n = 0;
      for (let y = ys[j]; y < ys[j + 1]; y += 1) for (let x = xs[i]; x < xs[i + 1]; x += 1) n += cells[y * bw + x];
      const all = (ys[j + 1] - ys[j]) * (xs[i + 1] - xs[i]);
      if (n * 2 >= all) { coarse[j * cw + i] = 1; err += all - n; } else err += n;
    }
  }
  const loop = dropStraight(outline(coarse, 0, 0, cw, ch));
  if (loop.length < 4) return null;
  return { pts: loop.map(([i, j]) => [xs[i], ys[j]]), err: err / Math.max(1, filled) };
}

// Gerade Kanten wachsen nach aussen bis zur Wand: je Schritt eine Zelle, solange höchstens GROW_BLOCK der Zellen davor Wand, ein anderer Raum, der Rand oder
// die Form selbst sind; gewachsene Zellen gehören dann diesem Raum (zwei Räume wachsen nie übereinander). Punkte in Zellen, waagrechte und senkrechte Kanten
function grown(pts, me, owner, wall, gw, gh, o) {
  const p = pts.map((q) => [...q]);
  const n = p.length;
  const steps = new Int32Array(n);
  const limit = Math.round(o.GROW / o.CELL);
  const inside = (x, y) => inPoly(x, y, p);
  let moved = true;
  while (moved) {
    moved = false;
    for (let i = 0; i < n; i += 1) {
      if (steps[i] >= limit) continue;
      const a = p[i], b = p[(i + 1) % n];
      const horiz = a[1] === b[1];
      if (!horiz && a[0] !== b[0]) continue;
      const lo = horiz ? Math.min(a[0], b[0]) : Math.min(a[1], b[1]);
      const hi = horiz ? Math.max(a[0], b[0]) : Math.max(a[1], b[1]);
      if (hi - lo < 1) continue;
      // nach aussen: die Seite, deren Mitte nicht in der Form liegt
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      const sign = horiz ? (inside(mx, my - 0.5) ? 1 : -1) : (inside(mx - 0.5, my) ? 1 : -1);
      const cells = [];
      for (let t = lo; t < hi; t += 1) {
        const cx = horiz ? t : (sign > 0 ? a[0] : a[0] - 1);
        const cy = horiz ? (sign > 0 ? a[1] : a[1] - 1) : t;
        cells.push([cx, cy]);
      }
      let blocked = 0;
      for (const [cx, cy] of cells) {
        if (cx < 0 || cy < 0 || cx >= gw || cy >= gh) { blocked += 1; continue; }
        const c = cy * gw + cx;
        if (wall[c] || (owner[c] && owner[c] !== me) || inside(cx + 0.5, cy + 0.5)) blocked += 1;
      }
      if (blocked > o.GROW_BLOCK * cells.length) continue;
      for (const [cx, cy] of cells) if (cx >= 0 && cy >= 0 && cx < gw && cy < gh && !owner[cy * gw + cx]) owner[cy * gw + cx] = me;
      if (horiz) { a[1] += sign; b[1] += sign; } else { a[0] += sign; b[0] += sign; }
      steps[i] += 1;
      moved = true;
    }
  }
  return p;
}

// Jede gerade Kante rückt in die Wand dahinter (Dicke gemessen entlang der Kante, der mittlere Wert): bis zur Mitte, wenn dahinter ein anderer Raum
// liegt (zwei Räume teilen sich die Mittellinie), ganz durch eine Aussenwand (Fensterkontakte auf der Aussenwand liegen so im Raum). Ohne Wand dahinter
// (offener Übergang) bleibt die Kante
function toWallMiddle(pts, wall, owner, gw, gh) {
  const p = pts.map((q) => [...q]);
  const n = p.length;
  const inside = (x, y) => inPoly(x, y, pts);
  const shifts = [];
  for (let i = 0; i < n; i += 1) {
    const a = pts[i], b = pts[(i + 1) % n];
    const horiz = a[1] === b[1];
    if (!horiz && a[0] !== b[0]) { shifts.push(0); continue; }
    const lo = horiz ? Math.min(a[0], b[0]) : Math.min(a[1], b[1]);
    const hi = horiz ? Math.max(a[0], b[0]) : Math.max(a[1], b[1]);
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    const sign = horiz ? (inside(mx, my - 0.5) ? 1 : -1) : (inside(mx - 0.5, my) ? 1 : -1);
    const depth = [];
    let rooms = 0;
    for (let t = lo; t < hi; t += 1) {
      let d = 0;
      for (let k = 0; k < 40; k += 1) {
        const cx = horiz ? t : (sign > 0 ? a[0] + k : a[0] - 1 - k);
        const cy = horiz ? (sign > 0 ? a[1] + k : a[1] - 1 - k) : t;
        if (cx < 0 || cy < 0 || cx >= gw || cy >= gh) break;
        if (!wall[cy * gw + cx]) { if (d && owner[cy * gw + cx] > 0) rooms += 1; break; }
        d += 1;
      }
      depth.push(d);
    }
    depth.sort((u, v) => u - v);
    const mid = depth.length ? depth[depth.length >> 1] : 0;
    const outer = rooms * 2 < depth.filter(Boolean).length;
    shifts.push(mid && mid < 40 ? sign * (outer ? mid : mid / 2) : 0);
  }
  for (let i = 0; i < n; i += 1) {
    const a = p[i], b = p[(i + 1) % n];
    if (a[1] === b[1] && pts[i][1] === pts[(i + 1) % n][1]) { a[1] += shifts[i]; b[1] += shifts[i]; } else if (pts[i][0] === pts[(i + 1) % n][0]) { a[0] += shifts[i]; b[0] += shifts[i]; }
  }
  return p;
}

// Umriss einer Zellmenge (ohne Löcher): gerichtete Zellkanten zu einer Schleife verbunden; Punkte in Zellkoordinaten
function outline(cells, bx0, by0, bw, bh) {
  const inside = (x, y) => x >= 0 && y >= 0 && x < bw && y < bh && cells[y * bw + x] === 1;
  // Kanten so, dass die Zelle links liegt; Schlüssel ist der Startpunkt
  const next = new Map();
  const key = (x, y) => y * (bw + 1) + x;
  const add = (x0, y0, x1, y1) => next.set(key(x0, y0), [x1, y1, x0, y0]);
  let first = null;
  for (let y = 0; y < bh; y += 1) {
    for (let x = 0; x < bw; x += 1) {
      if (!inside(x, y)) continue;
      if (!inside(x, y - 1)) add(x + 1, y, x, y); // oben, nach links
      if (!inside(x - 1, y)) add(x, y, x, y + 1); // links, nach unten
      if (!inside(x, y + 1)) add(x, y + 1, x + 1, y + 1); // unten, nach rechts
      if (!inside(x + 1, y)) add(x + 1, y + 1, x + 1, y); // rechts, nach oben
      if (!first) first = [x + 1, y];
    }
  }
  if (!first) return [];
  const pts = [];
  let [x, y] = first;
  const guard = next.size + 2;
  for (let k = 0; k < guard; k += 1) {
    pts.push([bx0 + x, by0 + y]);
    const e = next.get(key(x, y));
    if (!e) break;
    next.delete(key(x, y));
    [x, y] = e;
    if (x === first[0] && y === first[1]) break;
  }
  return pts;
}

// Punkte auf einer Geraden zwischen ihren Nachbarn fallen weg
function dropStraight(pts) {
  const out = [];
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[(i + pts.length - 1) % pts.length], b = pts[i], c = pts[(i + 1) % pts.length];
    if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) !== 0) out.push(b);
  }
  return out;
}

// Douglas-Peucker für eine geschlossene Form: Anfang und Ende sind die zwei am weitesten auseinander liegenden Punkte
function simplify(pts, tol) {
  if (pts.length <= 4) return pts;
  const far = (from) => pts.reduce((best, p, i) => (Math.hypot(p[0] - pts[from][0], p[1] - pts[from][1]) > Math.hypot(pts[best][0] - pts[from][0], pts[best][1] - pts[from][1]) ? i : best), from);
  const a = far(0), b = far(a);
  const [i0, i1] = a < b ? [a, b] : [b, a];
  const dp = (list) => {
    if (list.length < 3) return list;
    const p = list[0], q = list[list.length - 1];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    let worst = 0, at = 0;
    for (let i = 1; i < list.length - 1; i += 1) {
      const dist = Math.abs((q[0] - p[0]) * (p[1] - list[i][1]) - (p[0] - list[i][0]) * (q[1] - p[1])) / len;
      if (dist > worst) { worst = dist; at = i; }
    }
    if (worst <= tol) return [p, q];
    return [...dp(list.slice(0, at + 1)).slice(0, -1), ...dp(list.slice(at))];
  };
  const one = dp(pts.slice(i0, i1 + 1));
  const two = dp([...pts.slice(i1), ...pts.slice(0, i0 + 1)]);
  return [...one.slice(0, -1), ...two.slice(0, -1)];
}

const areaOf = (pts) => Math.abs(pts.reduce((s, p, i) => s + p[0] * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * p[1], 0)) / 2;

// Liegt ein Punkt in einer Form (Strahl nach rechts)
function inPoly(x, y, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const a = pts[i], b = pts[j];
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

// Inseln weg (2.36.1, nur für die Räume): ein kleines Wandstück (ISLAND), das nirgends an den Aussenraum grenzt und keine Trennwand ist (DIVIDE), steht frei in einem Raum (eine Treppe aus Strichen, ein
// Möbelstück, eine Brüstung, ein Pfeiler). Es kann keinen Raum begrenzen, teilte ihn aber: der Raum läuft als Ring darum und zerfiel an den schmalen
// Stellen in zwei Becken. Die Hülle eines Hauses grenzt immer an den Aussenraum, und jede Innenwand hängt über geschlossene Türen an ihr
function dropIslands(wall, gw, gh, share, reach, far, band) {
  const n = gw * gh;
  // Reicht das Stück an beiden Enden (waagrecht oder senkrecht, über seine ganze Breite gesehen) bis auf `reach` Zellen an eine andere Wand, ist es
  // eine Trennwand zwischen zwei Durchgängen: sie teilt den Raum wie bisher. Eine Treppe, ein Tisch, eine Brüstung haben ringsum Platz
  const hit = (x0, y0, x1, y1) => {
    for (let y = Math.max(0, y0); y <= Math.min(gh - 1, y1); y += 1) for (let x = Math.max(0, x0); x <= Math.min(gw - 1, x1); x += 1) if (wall[y * gw + x]) return true;
    return false;
  };
  // Ein schmales Band (eine Wand) zählt weiter: bis zur Breite, die closeGaps als Öffnung einer Wand schliesst (`far`). Eine Treppe ist kein Band
  const divides = (x0, y0, x1, y1) => {
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    const rx = h <= band ? far : reach, ry = w <= band ? far : reach;
    return (hit(x0 - rx, y0, x0 - 1, y1) && hit(x1 + 1, y0, x1 + rx, y1)) || (hit(x0, y0 - ry, x1, y0 - 1) && hit(x0, y1 + 1, x1, y1 + ry));
  };
  const outer = new Uint8Array(n);
  const st = [];
  const push = (i) => { if (!wall[i] && !outer[i]) { outer[i] = 1; st.push(i); } };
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
  const out = wall.slice();
  const seen = new Uint8Array(n);
  for (let s0 = 0; s0 < n; s0 += 1) {
    if (!wall[s0] || seen[s0]) continue;
    const part = [];
    let open = false;
    let [x0, y0, x1, y1] = [gw, gh, -1, -1];
    st.push(s0);
    seen[s0] = 1;
    while (st.length) {
      const i = st.pop();
      part.push(i);
      const x = i % gw, y = (i / gw) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (!x || !y || x === gw - 1 || y === gh - 1) open = true;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue;
        const j = yy * gw + xx;
        if (wall[j]) { if (!seen[j]) { seen[j] = 1; st.push(j); } } else if (outer[j]) open = true;
      }
    }
    // Nicht, was gross ist: ein Haus in einem gezeichneten Blattrahmen grenzt auch nicht an den Aussenraum
    if (!open && (x1 - x0 + 1) * (y1 - y0 + 1) <= share * n && !divides(x0, y0, x1, y1)) for (const i of part) out[i] = 0;
  }
  return out;
}

// Das Raster, auf dem die Räume gesucht werden (2.36.1): das Wandraster mit `zones`, ohne Inseln. Nie für das 3D-Modell
export function roomGrid(img, W, H, o = ROOMS) {
  const grid = wallGrid(img, W, H, o, true);
  return grid ? { ...grid, wall: dropIslands(grid.wall, grid.gw, grid.gh, o.ISLAND ?? 0.1, Math.round((o.DIVIDE ?? 120) / o.CELL), Math.round(o.GAP / o.CELL), Math.max(4, grid.thick + 2)) } : null;
}

// Alle Räume des Bildes. `taken` sind die Formen, die es schon gibt: ein Raum, der zur Hälfte in einer davon liegt, wird nicht vorgeschlagen.
// Ergebnis: { rooms: Liste von { pts, area } in Planeinheiten, nach Lage geordnet (oben links zuerst, zeilenweise), skipped: Zahl der schon gezeichneten }
export function detectRooms(img, W, H, taken = [], o = ROOMS) {
  const grid = img ? roomGrid(img, W, H, o) : null;
  if (!grid) return { rooms: [], skipped: 0 };
  let skipped = 0;
  const { wall, gw, gh } = grid;
  const d = distances(wall, gw, gh);
  const label = basins(d, wall, gw, gh, o);
  // Kennzahlen je Becken
  const info = new Map();
  for (let y = 0; y < gh; y += 1) {
    for (let x = 0; x < gw; x += 1) {
      const l = label[y * gw + x];
      if (!l) continue;
      let r = info.get(l);
      if (!r) info.set(l, (r = { n: 0, x0: x, y0: y, x1: x, y1: y, edge: false, peak: 0 }));
      r.n += 1;
      if (d[y * gw + x] > r.peak) r.peak = d[y * gw + x];
      if (x < r.x0) r.x0 = x;
      if (x > r.x1) r.x1 = x;
      if (y < r.y0) r.y0 = y;
      if (y > r.y1) r.y1 = y;
      if (!x || !y || x === gw - 1 || y === gh - 1) r.edge = true;
    }
  }
  const cellArea = o.CELL * o.CELL;
  let list = [...info.entries()].filter(([, r]) => !r.edge && r.n * cellArea >= o.MIN_AREA && r.n * cellArea <= o.MAX_SHARE * W * H);
  const biggest = Math.max(0, ...list.map(([, r]) => r.n));
  list = list.filter(([, r]) => r.n >= o.MIN_SHARE * biggest);
  // Türtaschen und Reste: der grösste Kreis im Raum ist viel kleiner als im mittleren Raum
  const peaks = list.map(([, r]) => r.peak).sort((a, b) => a - b);
  // Bei gerader Zahl der untere der beiden mittleren (2.36.1): mit zwei Räumen galt sonst der grössere als "mittlerer", und ein schmales zweites Zimmer
  // (Bad, Flur) fiel als Türtasche weg
  const midPeak = peaks.length ? peaks[(peaks.length - 1) >> 1] : 0;
  list = list.filter(([, r]) => r.peak >= o.PEAK_SHARE * midPeak);
  const owner = new Int32Array(gw * gh);
  const found = [];
  for (const [l, r] of list) {
    // Zellen des Beckens im umschliessenden Rechteck, Löcher (Möbel, Schrift, Treppen) gefüllt
    const bw = r.x1 - r.x0 + 1, bh = r.y1 - r.y0 + 1;
    const cells = new Uint8Array(bw * bh);
    for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) if (label[(r.y0 + y) * gw + r.x0 + x] === l) cells[y * bw + x] = 1;
    const outside = new Uint8Array(bw * bh);
    const stack = [];
    for (let x = 0; x < bw; x += 1) stack.push(x, (bh - 1) * bw + x);
    for (let y = 0; y < bh; y += 1) stack.push(y * bw, y * bw + bw - 1);
    while (stack.length) {
      const i = stack.pop();
      if (outside[i] || cells[i]) continue;
      outside[i] = 1;
      const x = i % bw, y = (i / bw) | 0;
      if (x > 0) stack.push(i - 1);
      if (x < bw - 1) stack.push(i + 1);
      if (y > 0) stack.push(i - bw);
      if (y < bh - 1) stack.push(i + bw);
    }
    // Der Streifen zwischen einem gezeichneten Blattrahmen und dem Haus umschliesst das ganze Haus (2.36.1): mit gefüllten Löchern wäre er das ganze
    // Blatt, und jeder echte Raum fiele als "Möbelstück in einem grösseren Raum" weg
    let holes = 0;
    for (let i = 0; i < cells.length; i += 1) if (!outside[i] && !cells[i]) holes += 1;
    if (holes > (o.HOLE ?? 1) * r.n) continue;
    for (let i = 0; i < cells.length; i += 1) if (!outside[i]) cells[i] = 1;
    // Öffnen (erst schrumpfen, dann wachsen): schmale Zipfel durch Türöffnungen und Fenster fallen weg, der Raum selbst bleibt
    const open = opened(cells, bw, bh, o.OPEN);
    if (!open) continue;
    cells.set(open);
    let filled = 0;
    let [x0, y0, x1, y1] = [bw, bh, -1, -1];
    for (let y = 0; y < bh; y += 1) {
      for (let x = 0; x < bw; x += 1) {
        if (!cells[y * bw + x]) continue;
        filled += 1;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    if (x1 < 0) continue;
    // Rechteck und Umriss beziehen sich auf den geöffneten Raum
    r.x0 += x0; r.y0 += y0; r.x1 = r.x0 + (x1 - x0); r.y1 = r.y0 + (y1 - y0);
    const sw = x1 - x0 + 1, sh = y1 - y0 + 1;
    const sub = new Uint8Array(sw * sh);
    for (let y = 0; y < sh; y += 1) for (let x = 0; x < sw; x += 1) sub[y * sw + x] = cells[(y0 + y) * bw + x0 + x];
    const cellsOf = sub;
    let pts, straight = true;
    // Türtasche: zwischen Türflügel und Bogen eingeschlossen, klein und schlecht gefüllt
    if (filled < o.POCKET * biggest && filled < o.POCKET_FILL * sw * sh) continue;
    const ortho = rectilinear(cellsOf, sw, sh, filled, o);
    if (ortho && ortho.err <= o.ORTHO_ERR && ortho.pts.length <= o.MAX_POINTS) {
      pts = ortho.pts.map(([x, y]) => [r.x0 + x, r.y0 + y]);
    } else if ((sw * sh - filled) / filled <= o.RECT_ERR) {
      pts = [[r.x0, r.y0], [r.x1 + 1, r.y0], [r.x1 + 1, r.y1 + 1], [r.x0, r.y1 + 1]];
    } else {
      straight = false;
      pts = dropStraight(outline(cellsOf, r.x0, r.y0, sw, sh));
      let tol = o.SIMPLIFY / o.CELL;
      let simple = simplify(pts, tol);
      while (simple.length > o.MAX_POINTS && tol < 50) simple = simplify(pts, (tol *= 1.5));
      pts = simple;
    }
    const me = found.length + 1;
    for (let y = 0; y < sh; y += 1) for (let x = 0; x < sw; x += 1) if (cellsOf[y * sw + x]) owner[(r.y0 + y) * gw + r.x0 + x] = me;
    found.push({ pts, straight, r, cellsOf, sw, sh });
  }
  const rooms = [];
  for (let k = 0; k < found.length; k += 1) {
    let { pts } = found[k];
    const { straight, r, cellsOf, sw, sh } = found[k];
    if (straight) pts = toWallMiddle(grown(pts, k + 1, owner, wall, gw, gh, o), wall, owner, gw, gh);
    pts = pts.map(([x, y]) => [Math.max(0, Math.min(W, Math.round(x * o.CELL))), Math.max(0, Math.min(H, Math.round(y * o.CELL)))]);
    if (pts.length < 3 || areaOf(pts) < o.MIN_AREA) continue;
    // Schon gezeichnet: die Hälfte der Zellen liegt in einer vorhandenen Form
    if (taken.length) {
      let hit = 0, all = 0;
      for (let y = 0; y < sh; y += 2) {
        for (let x = 0; x < sw; x += 2) {
          if (!cellsOf[y * sw + x]) continue;
          all += 1;
          const px = (r.x0 + x + 0.5) * o.CELL, py = (r.y0 + y + 0.5) * o.CELL;
          if (taken.some((t) => inPoly(px, py, t))) hit += 1;
        }
      }
      if (all && hit >= all / 2) {
        skipped += 1;
        continue;
      }
    }
    rooms.push({ pts, area: areaOf(pts), cx: (r.x0 + r.x1 + 1) * o.CELL / 2, cy: (r.y0 + r.y1 + 1) * o.CELL / 2, top: r.y0 * o.CELL, h: sh * o.CELL });
  }
  // Ein Raum, dessen Mitte in einem grösseren Raum liegt, ist ein Möbelstück oder eine Beschriftung in diesem Raum
  const nested = new Set(rooms.filter((a) => rooms.some((b) => b !== a && b.area > a.area && inPoly(a.cx, a.cy, b.pts))));
  for (let k = rooms.length - 1; k >= 0; k -= 1) if (nested.has(rooms[k])) rooms.splice(k, 1);
  // Lesereihenfolge: zeilenweise von oben nach unten, in der Zeile von links nach rechts (eine Zeile: Räume, deren Mitte innerhalb der halben Höhe liegt)
  rooms.sort((a, b) => a.cy - b.cy);
  const rows = [];
  for (const r of rooms) {
    const row = rows.find((x) => Math.abs(x.cy - r.cy) <= Math.min(x.h, r.h) / 2);
    if (row) row.items.push(r);
    else rows.push({ cy: r.cy, h: r.h, items: [r] });
  }
  const ordered = rows.flatMap((row) => row.items.sort((a, b) => a.cx - b.cx)).slice(0, o.MAX_ROOMS).map(({ pts, area }) => ({ pts, area }));
  return { rooms: ordered, skipped };
}

// Punkt für die Nummer eines Vorschlags: im Raum, möglichst weit weg von seinen Kanten (grobes Raster über den Rahmen; bei gleichem Abstand gewinnt der
// Punkt näher an der Mitte), so steht die Nummer einer L-Form im breiteren Teil und nie draussen
export function labelPoint(pts) {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const seg = (x, y, a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
  };
  let best = [cx, cy], score = -Infinity;
  const N = 24;
  for (let i = 1; i < N; i += 1) {
    for (let j = 1; j < N; j += 1) {
      const x = x0 + ((x1 - x0) * i) / N, y = y0 + ((y1 - y0) * j) / N;
      if (!inPoly(x, y, pts)) continue;
      const d = Math.min(...pts.map((p, k) => seg(x, y, p, pts[(k + 1) % pts.length])));
      const s = d - 0.01 * Math.hypot(x - cx, y - cy);
      if (s > score) {
        score = s;
        best = [x, y];
      }
    }
  }
  return [Math.round(best[0]), Math.round(best[1])];
}
