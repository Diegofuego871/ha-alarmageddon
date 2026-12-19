// Nachgebaute Grundrisse für die Suiten plrooms-e2e.mjs (Räume erkennen, 1.180.0) und plan3d-e2e.mjs (3D-Modell, 2.2.0, unter anderem `garden`):
// Bild mit Kantenglättung (4-fach überabgetastet), Formen in Planeinheiten. Dieselben Pläne wie in der Machbarkeitsprüfung (docs/mockups/raeume-erkennen-v1/machbarkeit.png); `expect` ist die Zahl der Räume.
export function canvas(W, H, nat, bg) {
  const S = nat * 4, w = Math.round(W * S), h = Math.round(H * S);
  const hi = new Uint8Array(w * h).fill(bg);
  const put = (x, y, v) => { if (x >= 0 && y >= 0 && x < w && y < h) hi[y * w + x] = v; };
  const api = {
    rect(x0, y0, x1, y1, v) { for (let y = Math.round(y0 * S); y < Math.round(y1 * S); y += 1) for (let x = Math.round(x0 * S); x < Math.round(x1 * S); x += 1) put(x, y, v); },
    line(x0, y0, x1, y1, t, v) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * S * 2); for (let k = 0; k <= n; k += 1) { const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n; for (let a = -t / 2; a <= t / 2; a += 1 / S) for (let b = -t / 2; b <= t / 2; b += 1 / S) put(Math.round((x + a) * S), Math.round((y + b) * S), v); } },
    arc(cx, cy, r, a0, a1, t, v) { const n = Math.ceil(r * S * 4); for (let k = 0; k <= n; k += 1) { const a = a0 + (a1 - a0) * k / n; const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; for (let q = -t / 2; q <= t / 2; q += 1 / S) for (let p = -t / 2; p <= t / 2; p += 1 / S) put(Math.round((x + q) * S), Math.round((y + p) * S), v); } },
    hatch(x0, y0, x1, y1, gap, v) { for (let k = x0 - (y1 - y0); k < x1; k += gap) api.line(Math.max(x0, k), y0 + Math.max(0, x0 - k), Math.min(x1, k + (y1 - y0)), Math.min(y1, y0 + (x1 - k)), 1, v); },
    img() {
      const ow = Math.round(W * nat), oh = Math.round(H * nat), data = new Uint8Array(ow * oh);
      for (let y = 0; y < oh; y += 1) for (let x = 0; x < ow; x += 1) { let s = 0; for (let yy = y * 4; yy < y * 4 + 4; yy += 1) for (let xx = x * 4; xx < x * 4 + 4; xx += 1) s += hi[yy * w + xx]; data[y * ow + x] = Math.round(s / 16); }
      return { data, w: ow, h: oh, s: nat };
    },
  };
  return api;
}
// Wie der Plan des Nutzers: graue Wände (12), heller Boden, weisser Aussenraum, Türen mit Bogen, Fenster als weisse Lücken, eine schraffierte Treppe
export function userLike(nat = 2) {
  const W = 1000, H = 800, c = canvas(W, H, nat, 255);
  const G = 136, F = 224, T = 12;
  // Haus: Hauptbereich und Anbau oben rechts
  c.rect(300, 330, 880, 760, F);
  c.rect(640, 60, 880, 330, F);
  const wallR = (x0, y0, x1, y1) => { c.rect(x0, y0, x1, y0 + T, G); c.rect(x0, y1 - T, x1, y1, G); c.rect(x0, y0, x0 + T, y1, G); c.rect(x1 - T, y0, x1, y1, G); };
  wallR(640, 60, 880, 342); // Anbau (Abstellraum)
  c.rect(640, 330, 880, 342, G);
  wallR(300, 330, 880, 760); // Hauptbau
  // Innenwände: Flur oben (330..440) über die ganze Breite links, Zimmer unten
  c.rect(300, 440, 640, 452, G); // Wand unter dem Flur links
  c.rect(470, 452, 482, 760, G); // Wand zwischen Zimmer 1 und 2
  c.rect(628, 440, 640, 760, G); // Wand zwischen Zimmer 2 und Wohnraum
  // Türen (Lücken mit Flügel und Bogen)
  const door = (x, y, horiz) => { if (horiz) { c.rect(x, y, x + 50, y + T, F); c.line(x, y + T, x, y + T + 50, 1.5, 60); c.arc(x, y + T, 50, 0, Math.PI / 2, 1.2, 90); } else { c.rect(x, y, x + T, y + 50, F); c.line(x + T, y, x + T + 50, y, 1.5, 60); c.arc(x + T, y, 50, 0, Math.PI / 2, 1.2, 90); } };
  door(360, 440, true); door(530, 440, true); door(628, 560, false); door(700, 330, true);
  // Haustür aussen
  c.rect(300, 360, 312, 410, F); c.line(312, 360, 362, 360, 1.5, 60); c.arc(312, 360, 50, 0, Math.PI / 2, 1.2, 90);
  // Fenster: weisse Lücken in Aussenwänden
  c.rect(350, 748, 420, 760, 255); c.rect(520, 748, 590, 760, 255); c.rect(868, 500, 880, 600, 255); c.rect(720, 60, 800, 72, 255);
  // Treppe im Flur, schraffiert
  c.rect(500, 345, 600, 425, 200); c.hatch(500, 345, 600, 425, 8, 150);
  // Möbel im Wohnraum (dunkle Umrisse), Schrift
  c.line(700, 650, 820, 650, 2, 100); c.line(700, 650, 700, 700, 2, 100); c.line(820, 650, 820, 700, 2, 100); c.line(700, 700, 820, 700, 2, 100);
  return { img: c.img(), W, H, expect: 4 }; // Anbau, Zimmer 1, Zimmer 2, Flur mit Wohnraum (keine Wand dazwischen)
}
// Strichzeichnung: dünne schwarze Linien auf Weiss, Türen als Lücken ohne Bogen
export function lineDrawing(nat = 2) {
  const W = 1000, H = 800, c = canvas(W, H, nat, 255);
  const L = (x0, y0, x1, y1) => c.line(x0, y0, x1, y1, 1.5, 20);
  L(100, 100, 900, 100); L(100, 700, 900, 700); L(100, 100, 100, 700); L(900, 100, 900, 700);
  L(500, 100, 500, 330); L(500, 400, 500, 700); // Tür 330..400
  L(100, 400, 250, 400); L(320, 400, 500, 400); // Tür 250..320
  L(500, 450, 720, 450); L(790, 450, 900, 450);
  L(700, 100, 700, 450); // Zimmer oben rechts geteilt, ohne Tür (geschlossen)
  return { img: c.img(), W, H, expect: 5 };
}
// CAD-Plan: Wände als Doppellinien mit Endkappen, Türen mit Flügel und Bogen, Fenster mit Glaslinien, Beschriftung und Möbel als dünne Striche
export function cadDouble(nat = 2) {
  const W = 1000, H = 800, c = canvas(W, H, nat, 255);
  const t = 14, v = 30, L = (x0, y0, x1, y1) => c.line(x0, y0, x1, y1, 0.8, v);
  // Wand als Mittellinie mit Lücken [a,b]
  const wallH = (y, x0, x1, gaps = []) => {
    let x = x0;
    for (const [a, b] of [...gaps, [x1, x1]]) {
      if (a > x) { L(x, y - t / 2, a, y - t / 2); L(x, y + t / 2, a, y + t / 2); }
      if (a < x1) { L(a, y - t / 2, a, y + t / 2); L(b, y - t / 2, b, y + t / 2); }
      x = b;
    }
  };
  const wallV = (x, y0, y1, gaps = []) => {
    let y = y0;
    for (const [a, b] of [...gaps, [y1, y1]]) {
      if (a > y) { L(x - t / 2, y, x - t / 2, a); L(x + t / 2, y, x + t / 2, a); }
      if (a < y1) { L(x - t / 2, a, x + t / 2, a); L(x - t / 2, b, x + t / 2, b); }
      y = b;
    }
  };
  wallH(150, 143, 857, [[680, 800]]); wallH(650, 143, 857, [[250, 350], [560, 760]]);
  wallV(150, 150, 650, [[300, 380]]); wallV(850, 150, 650, [[420, 500]]);
  wallV(450, 150, 650, [[230, 290], [500, 560]]); wallH(400, 150, 450, [[330, 390]]); wallV(650, 150, 400, [[300, 360]]);
  wallH(400, 650, 850, [[700, 760]]);
  // Glaslinien in den Fenstern
  for (const [a, b, y] of [[680, 800, 150], [250, 350, 650], [560, 760, 650]]) L(a, y, b, y);
  for (const [a, b, x] of [[300, 380, 150], [420, 500, 850]]) L(x, a, x, b);
  // Türflügel und Bögen
  const doorV = (x, a, b) => { L(x + t / 2, a, x + t / 2 + (b - a), a); c.arc(x + t / 2, a, b - a, 0, Math.PI / 2, 0.8, 60); };
  const doorH = (y, a, b) => { L(a, y + t / 2, a, y + t / 2 + (b - a)); c.arc(a, y + t / 2, b - a, 0, Math.PI / 2, 0.8, 60); };
  doorV(450, 230, 290); doorV(450, 500, 560); doorH(400, 330, 390); doorV(650, 300, 360); doorH(400, 700, 760);
  // Beschriftung (dünne Striche) und Möbel
  for (const [x, y] of [[260, 270], [270, 520], [530, 260], [720, 260], [700, 530]]) for (let k = 0; k < 6; k += 1) { L(x + k * 9, y, x + k * 9 + 6, y); L(x + k * 9, y, x + k * 9, y + 12); L(x + k * 9, y + 12, x + k * 9 + 6, y + 12); }
  L(470, 600, 620, 600); L(620, 600, 620, 643); L(470, 600, 470, 643); // Küchenzeile an der Wand
  return { img: c.img(), W, H, expect: 4 };
}
// Kleiner Massstab: der Plan des Nutzers auf 55 % verkleinert in der Mitte (dünnere Wände, kleinere Räume)
export function smallScale(nat = 2) {
  const big = userLike(nat).img, W = 1000, H = 800, c = canvas(W, H, nat, 255).img();
  const f = 0.55, ox = 180, oy = 140;
  for (let y = 0; y < c.h; y += 1) for (let x = 0; x < c.w; x += 1) {
    const sx = Math.round((x / nat - ox) / f * nat), sy = Math.round((y / nat - oy) / f * nat);
    if (sx >= 0 && sy >= 0 && sx < big.w && sy < big.h) c.data[y * c.w + x] = big.data[sy * big.w + sx];
  }
  return { img: c, W, H, expect: 4 };
}
// Wohnraum mit breiter Terrassentür (220) und offener Küche (Durchgang 150 ohne Tür)
export function patio(nat = 2) {
  const W = 1000, H = 800, c = canvas(W, H, nat, 255);
  const G = 120;
  c.rect(100, 100, 900, 700, 235);
  const R = (x0, y0, x1, y1) => c.rect(x0, y0, x1, y1, G);
  R(100, 100, 900, 116); R(100, 684, 900, 700); R(100, 100, 116, 700); R(884, 100, 900, 700);
  c.rect(250, 684, 470, 700, 255); // Terrassentür
  R(500, 100, 516, 230); R(500, 380, 516, 700); // Wand mit Durchgang 230..380 (150) zur Küche
  R(516, 400, 700, 416); R(780, 400, 900, 416); // Küche oben rechts, Bad unten rechts mit Tür 700..780
  return { img: c.img(), W, H, expect: 3 };
}
// Flur in der Mitte, Zimmer links und rechts mit Wänden auf gleicher Höhe (der Flur darf dort nicht zugehen), Türen ohne Bogen
export function corridor(nat = 2) {
  const W = 1000, H = 800, c = canvas(W, H, nat, 255);
  const G = 110, T = 10;
  c.rect(150, 100, 850, 700, 240);
  const R = (x0, y0, x1, y1) => c.rect(x0, y0, x1, y1, G);
  R(150, 100, 850, 110); R(150, 690, 850, 700); R(150, 100, 160, 700); R(840, 100, 850, 700);
  R(420, 110, 430, 690); R(560, 110, 570, 690); // Flur 430..560 (130 breit)
  for (const y of [300, 500]) { R(160, y, 420, y + T); R(570, y, 840, y + T); }
  for (const [x, a] of [[420, 180], [420, 380], [420, 580], [560, 200], [560, 400], [560, 600]]) c.rect(x, a, x + T, a + 60, 240);
  return { img: c.img(), W, H, expect: 7 };
}
// 2.1.3 (Meldung des Nutzers 2026-12-10, Bildschirmfotos: Türen wurden als runde Wand erkannt, die Schwenkfläche sogar als eigener Raum)
// Strichzeichnung wie lineDrawing, aber jede Tür mit Flügel und Viertelbogen: es müssen dieselben Räume herauskommen
export function lineArcs(nat = 2) {
  const W = 1000, H = 800, c = canvas(W, H, nat, 255);
  const L = (x0, y0, x1, y1) => c.line(x0, y0, x1, y1, 1.5, 20);
  L(100, 100, 900, 100); L(100, 700, 900, 700); L(100, 100, 100, 700); L(900, 100, 900, 700);
  L(500, 100, 500, 330); L(500, 400, 500, 700);
  L(100, 400, 250, 400); L(320, 400, 500, 400);
  L(500, 450, 720, 450); L(790, 450, 900, 450);
  L(700, 100, 700, 450);
  L(500, 330, 570, 330); c.arc(500, 330, 70, 0, Math.PI / 2, 1.5, 20); // Tür 330..400 nach rechts
  L(250, 400, 250, 470); c.arc(250, 400, 70, 0, Math.PI / 2, 1.5, 20); // Tür 250..320 nach unten
  L(720, 450, 720, 380); c.arc(720, 450, 70, -Math.PI / 2, 0, 1.5, 20); // Tür 720..790 nach oben
  return { img: c.img(), W, H, expect: 5, doors: 3 };
}
// Wie die Bilder des Nutzers: graue dicke Wände, Türflügel als schmales Rechteck, dünner Bogen, dazu viele dünne Linien (Geländer, Glaslinien, Möbel):
// damit gelten die Wände als dünn und dünne Striche bleiben stehen. Eine Tür in der Ecke (der Flügel liegt an der Aussenwand) und eine Doppeltür
export function userDoors(nat = 2) {
  const W = 1000, H = 800, c = canvas(W, H, nat, 255);
  const G = 130, F = 228, T = 12, D = 40;
  c.rect(100, 100, 900, 700, F);
  const R = (x0, y0, x1, y1) => c.rect(x0, y0, x1, y1, G);
  R(100, 100, 900, 100 + T); R(100, 700 - T, 900, 700); R(100, 100, 100 + T, 700); R(900 - T, 100, 900, 700);
  R(100, 400, 900, 400 + T); R(500, 112, 500 + T, 400); R(500, 412, 500 + T, 688);
  // Flügel als schmales Rechteck (3 breit, hell gefüllt) an der Laibung `hinge`, Bogen zur anderen Laibung
  const leafH = (x, face, w, s) => { c.rect(x, Math.min(face, face + s * w), x + 3, Math.max(face, face + s * w), D); c.rect(x + 0.8, Math.min(face, face + s * w) + 1, x + 2.2, Math.max(face, face + s * w) - 1, 250); };
  const doorH = (y0, a, b, up) => {
    c.rect(a, y0, b, y0 + T, F);
    const w = b - a, face = up ? y0 : y0 + T, s = up ? -1 : 1;
    leafH(a, face, w, s);
    c.arc(a, face, w, up ? -Math.PI / 2 : 0, up ? 0 : Math.PI / 2, 1, D);
  };
  const doorV = (x0, a, b, right) => {
    c.rect(x0, a, x0 + T, b, F);
    const w = b - a, face = right ? x0 + T : x0, s = right ? 1 : -1;
    c.rect(Math.min(face, face + s * w), a, Math.max(face, face + s * w), a + 3, D);
    c.arc(face, a, w, right ? 0 : Math.PI / 2, right ? Math.PI / 2 : Math.PI, 1, D);
  };
  doorH(400, 112, 192, true); // in der Ecke: der Flügel liegt an der Aussenwand
  doorV(500, 520, 600, true); doorH(688, 300, 380, true);
  // Doppeltür 640..800 nach unten: zwei Flügel mit halber Breite
  c.rect(640, 400, 800, 412, F);
  leafH(640, 412, 80, 1); c.arc(640, 412, 80, 0, Math.PI / 2, 1, D);
  leafH(797, 412, 80, 1); c.arc(800, 412, 80, Math.PI / 2, Math.PI, 1, D);
  for (const y of [70, 76, 82, 88]) c.line(100, y, 900, y, 1, 60);
  for (const [a, b] of [[180, 300], [620, 760]]) { c.rect(a, 100, b, 112, 255); for (const y of [100.5, 106, 111.5]) c.line(a, y, b, y, 1, 60); }
  c.rect(888, 200, 900, 320, 255); for (const x of [888.5, 894, 899.5]) c.line(x, 200, x, 320, 1, 60);
  for (const [x0, y0, x1, y1] of [[600, 500, 760, 560], [150, 470, 260, 640], [560, 150, 700, 230]]) { c.line(x0, y0, x1, y0, 1, 70); c.line(x0, y1, x1, y1, 1, 70); c.line(x0, y0, x0, y1, 1, 70); c.line(x1, y0, x1, y1, 1, 70); }
  return { img: c.img(), W, H, expect: 4, doors: 5 };
}
// 2.3.0: Haus mit dicken Wänden, einer Treppenbrüstung (gerade Linie mittlerer Dicke) und einem gebogenen Gebüsch vor dem Haus (wie beim Nutzer:
// eine Kurve, die im Modell in viele kleine Quader zerfällt), dazu eine dünne Innenwand, die nur mit "Auch dünne Linien" eine Wand wird
export function garden(nat = 2) {
  const W = 1000, H = 800, c = canvas(W, H, nat, 255);
  const G = 120, F = 232, T = 12;
  c.rect(100, 80, 900, 560, F);
  const R = (x0, y0, x1, y1) => c.rect(x0, y0, x1, y1, G);
  R(100, 80, 900, 80 + T); R(100, 560 - T, 900, 560); R(100, 80, 100 + T, 560); R(900 - T, 80, 900, 560);
  R(420, 92, 420 + T, 548);
  c.line(560, 400, 820, 400, 6, G); // Treppenbrüstung
  c.line(112, 300, 172, 300, 2, 70); // dünne kurze Innenwand an der Aussenwand (60 lang, unter LONG)
  c.arc(520, 1800, 1200, -Math.PI / 2 - 0.42, -Math.PI / 2 + 0.36, 9, 70); // Gebüsch
  return { img: c.img(), W, H };
}
// Leicht schräg und verrauscht (2.21.0, Wunsch des Nutzers 2026-12-16: kleine Teile an Mauern verschmolzen nicht): der Plan wie `userLike`, um 0,7 Grad
// gedreht, mit Rauschen (fester Startwert); so sieht ein exportiertes oder gescanntes Bild aus
export function scanned(nat = 2) {
  const p = userLike(nat), { img } = p, out = new Uint8Array(img.data.length);
  const a = (0.7 * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a), cx = img.w / 2, cy = img.h / 2;
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const at = (x, y) => (x < 0 || y < 0 || x >= img.w || y >= img.h ? 255 : img.data[y * img.w + x]);
  for (let y = 0; y < img.h; y += 1) for (let x = 0; x < img.w; x += 1) {
    const sx = ca * (x - cx) + sa * (y - cy) + cx, sy = -sa * (x - cx) + ca * (y - cy) + cy;
    const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
    const v = at(x0, y0) * (1 - fx) * (1 - fy) + at(x0 + 1, y0) * fx * (1 - fy) + at(x0, y0 + 1) * (1 - fx) * fy + at(x0 + 1, y0 + 1) * fx * fy + (rnd() - 0.5) * 36;
    out[y * img.w + x] = Math.max(0, Math.min(255, Math.round(v)));
  }
  return { ...p, img: { ...img, data: out } };
}
// Treppe aus waagrechten Strichen im Abstand von 20 Einheiten neben einer Wand aus zwei Linien (2.21.0): die Stufen sind keine Schlucht, die Wand schon
export function stairLines(nat = 2) {
  const W = 1000, H = 800, c = canvas(W, H, nat, 255);
  const L = (x0, y0, x1, y1) => c.line(x0, y0, x1, y1, 1.5, 20);
  L(100, 100, 900, 100); L(100, 700, 900, 700); L(900, 100, 900, 700);
  L(100, 100, 100, 700); L(116, 116, 116, 684); L(100, 116, 900, 116); L(116, 684, 900, 684); L(884, 116, 884, 684); // Doppellinien
  for (let y = 300; y <= 500; y += 20) L(400, y, 600, y); // Stufen
  L(400, 300, 400, 500); L(600, 300, 600, 500); // Wangen
  return { img: c.img(), W, H, expect: 1 };
}
// 2.36.0 (Wunsch des Nutzers 2026-12-19: "kleine Teile innerhalb von einem Wandzug als Einzelteile"): Architektenplan mit allem, was die alte Zerlegung
// in Stücke schlug: Aussenwand 16 und Innenwände 8, Fenster mit Glaslinien an beiden Wandflächen und einer Fensterbank aussen, T-Stösse mitten in einer
// durchgehenden Wand, ein Wechsel der Dicke entlang einer Linie, ein Pfeiler, ein Kaminblock an der Wand, Küchenzeile, Beschriftung und Masslinie.
// `shift` verschiebt alles um einen Bruchteil einer Zelle (Wandkanten mitten in den Zellen)
export function architect(nat = 2, shift = 0) {
  const W = 1000, H = 800, c = canvas(W, H, nat, 255);
  const G = 110, F = 236, T = 16, t = 8, D = 50, s = shift;
  c.rect(100 + s, 100 + s, 900 + s, 700 + s, F);
  const R = (x0, y0, x1, y1, v = G) => c.rect(x0 + s, y0 + s, x1 + s, y1 + s, v);
  const L = (x0, y0, x1, y1, w = 1, v = 70) => c.line(x0 + s, y0 + s, x1 + s, y1 + s, w, v);
  // Aussenwände
  R(100, 100, 900, 100 + T); R(100, 700 - T, 900, 700); R(100, 100, 100 + T, 700); R(900 - T, 100, 900, 700);
  // Innenwände: waagrecht durchgehend, senkrechte stossen an (T-Stösse mitten in der Wand)
  R(116, 400, 884, 400 + t);
  R(500, 116, 500 + t, 400);
  R(350, 408, 350 + t, 684);
  R(680, 408, 680 + t, 550); R(677, 550, 677 + 14, 684); // Dickenwechsel entlang einer Linie
  // Pfeiler innen an der unteren Aussenwand, Kaminblock in der Ecke
  R(440, 664, 470, 684); R(508, 360, 548, 400);
  // Fenster: weisse Lücke, Glaslinien an beiden Wandflächen und in der Mitte, Fensterbank aussen
  const winH = (a, b, y0, out) => { R(a, y0, b, y0 + T, 255); for (const y of [y0 + 0.5, y0 + T / 2, y0 + T - 0.5]) L(a, y, b, y, 1, 60); L(a - 5, y0 + (out < 0 ? -3 : T + 3), b + 5, y0 + (out < 0 ? -3 : T + 3), 1, 60); };
  const winV = (a, b, x0, out) => { R(x0, a, x0 + T, b, 255); for (const x of [x0 + 0.5, x0 + T / 2, x0 + T - 0.5]) L(x, a, x, b, 1, 60); L(x0 + (out < 0 ? -3 : T + 3), a - 5, x0 + (out < 0 ? -3 : T + 3), b + 5, 1, 60); };
  winH(180, 300, 100, -1); winH(620, 760, 100, -1); winH(530, 650, 684, 1); winV(200, 320, 884, 1);
  // Türen mit Flügel und Bogen
  const doorH = (y0, th, a, b, up) => { R(a, y0, b, y0 + th, F); const w = b - a, face = up ? y0 : y0 + th, sg = up ? -1 : 1; R(a, Math.min(face, face + sg * w), a + 3, Math.max(face, face + sg * w), D); c.arc(a + s, face + s, w, up ? -Math.PI / 2 : 0, up ? 0 : Math.PI / 2, 1, D); };
  const doorV = (x0, th, a, b, right) => { R(x0, a, x0 + th, b, F); const w = b - a, face = right ? x0 + th : x0, sg = right ? 1 : -1; R(Math.min(face, face + sg * w), a, Math.max(face, face + sg * w), a + 3, D); c.arc(face + s, a + s, w, right ? 0 : Math.PI / 2, right ? Math.PI / 2 : Math.PI, 1, D); };
  doorH(400, t, 180, 250, true); doorH(400, t, 560, 630, false); doorV(500, t, 220, 290, true); doorV(350, t, 520, 590, true); doorV(680, t, 450, 520, true);
  doorV(100, T, 240, 320, true); // Haustür
  // Küchenzeile an der Wand, Möbel, Beschriftung, Masslinie
  L(520, 176, 760, 176); L(520, 116, 520, 176); L(760, 116, 760, 176);
  for (const [x0, y0, x1, y1] of [[150, 470, 260, 640], [730, 470, 860, 560]]) { L(x0, y0, x1, y0); L(x0, y1, x1, y1); L(x0, y0, x0, y1); L(x1, y0, x1, y1); }
  for (const [x, y] of [[230, 250], [650, 260], [180, 560], [470, 560], [760, 620]]) for (let k = 0; k < 6; k += 1) { L(x + k * 9, y, x + k * 9 + 6, y); L(x + k * 9, y, x + k * 9, y + 12); }
  L(100, 60, 900, 60); for (const x of [100, 300, 500, 900]) L(x, 54, x, 66);
  return { img: c.img(), W, H, expect: 5 };
}
// Ein Plan leicht gedreht und verrauscht (wie `scanned`, mit freiem Winkel): so sieht ein exportiertes oder gescanntes Bild aus
export function turned(p, deg, noise = 0, seed = 7) {
  const { img } = p, out = new Uint8Array(img.data.length);
  const a = (deg * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a), cx = img.w / 2, cy = img.h / 2;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const at = (x, y) => (x < 0 || y < 0 || x >= img.w || y >= img.h ? 255 : img.data[y * img.w + x]);
  for (let y = 0; y < img.h; y += 1) for (let x = 0; x < img.w; x += 1) {
    const sx = ca * (x - cx) + sa * (y - cy) + cx, sy = -sa * (x - cx) + ca * (y - cy) + cy;
    const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
    const v = at(x0, y0) * (1 - fx) * (1 - fy) + at(x0 + 1, y0) * fx * (1 - fy) + at(x0, y0 + 1) * (1 - fx) * fy + at(x0 + 1, y0 + 1) * fx * fy + (rnd() - 0.5) * noise;
    out[y * img.w + x] = Math.max(0, Math.min(255, Math.round(v)));
  }
  return { ...p, img: { ...img, data: out } };
}
// 2.36.1 (Zonenerkennung): die Strichzeichnung `lineDrawing` in einem gezeichneten Blattrahmen mit Schriftfeld. Das Haus grenzt dann nirgends an den
// Aussenraum (der Rahmen umschliesst es), ist aber keine Insel in einem Raum: es müssen dieselben fünf Räume herauskommen
export function framed(nat = 2) {
  const W = 1000, H = 800, c = canvas(W, H, nat, 255);
  const L = (x0, y0, x1, y1) => c.line(x0, y0, x1, y1, 1.5, 20);
  L(100, 100, 900, 100); L(100, 700, 900, 700); L(100, 100, 100, 700); L(900, 100, 900, 700);
  L(500, 100, 500, 330); L(500, 400, 500, 700);
  L(100, 400, 250, 400); L(320, 400, 500, 400);
  L(500, 450, 720, 450); L(790, 450, 900, 450);
  L(700, 100, 700, 450);
  L(30, 30, 970, 30); L(30, 770, 970, 770); L(30, 30, 30, 770); L(970, 30, 970, 770); // Blattrahmen
  L(700, 720, 970, 720); L(700, 720, 700, 770); // Schriftfeld
  return { img: c.img(), W, H, expect: 5 };
}
// 2.36.1: Strichzeichnung mit zwei Zimmern (Wand mit Türlücke); im grossen steht frei eine Treppe aus Strichen, daneben ein Tisch. Der Raum läuft als
// Ring um die Treppe: bisher zerfiel er an den schmalen Stellen darüber und darunter in zwei. Zwei Räume, die Inseln teilen keinen
export function islands(nat = 2) {
  const W = 1000, H = 800, c = canvas(W, H, nat, 255);
  const L = (x0, y0, x1, y1) => c.line(x0, y0, x1, y1, 1.5, 20);
  L(60, 100, 940, 100); L(60, 700, 940, 700); L(60, 100, 60, 700); L(940, 100, 940, 700);
  L(780, 100, 780, 330); L(780, 400, 780, 700); // Wand mit Tür 330..400
  for (let y = 280; y <= 520; y += 20) L(330, y, 510, y); // Stufen
  L(330, 280, 330, 520); L(510, 280, 510, 520); // Wangen
  L(600, 160, 700, 160); L(600, 220, 700, 220); L(600, 160, 600, 220); L(700, 160, 700, 220); // Tisch
  return { img: c.img(), W, H, expect: 2 };
}
// 2.36.1: ein Plan mit gerasterten (jeder zweite Bildpunkt) oder schraffierten (jeder dritte) statt satt gefüllten Wänden. Die Wände sind dann blass,
// aber es sind die Wände dieses Plans: die Räume müssen dieselben bleiben (eine erste Fassung mit fester Schwelle der Tinte fand keinen einzigen)
export function paleWalls(base, nat = 2, step = 2) {
  const p = base(nat), d = new Uint8Array(p.img.data);
  for (let y = 0; y < p.img.h; y += 1) for (let x = 0; x < p.img.w; x += 1) { const i = y * p.img.w + x; if (d[i] < 170 && (x + y) % step !== 0) d[i] = 250; }
  return { ...p, img: { ...p.img, data: d } };
}
// 2.36.1: eine Trennwand mitten im Raum mit einem Durchgang der Breite `gap` an beiden Enden (als Strich oder dick). Sie grenzt nirgends an den
// Aussenraum und hängt an keiner Wand, teilt den Raum aber in zwei: keine Insel
export function divider(thick, gap, nat = 2) {
  const W = 1000, H = 800, c = canvas(W, H, nat, 255);
  const t = thick ? 12 : 0;
  const wall = (x0, y0, x1, y1) => (thick ? c.rect(Math.min(x0, x1) - (x0 === x1 ? 6 : 0), Math.min(y0, y1) - (y0 === y1 ? 6 : 0), Math.max(x0, x1) + (x0 === x1 ? 6 : 0), Math.max(y0, y1) + (y0 === y1 ? 6 : 0), 120) : c.line(x0, y0, x1, y1, 1.5, 20));
  wall(100, 100, 900, 100); wall(100, 700, 900, 700); wall(100, 100, 100, 700); wall(900, 100, 900, 700);
  wall(100 + t / 2 + gap, 400, 900 - t / 2 - gap, 400);
  return { img: c.img(), W, H, expect: 2 };
}
