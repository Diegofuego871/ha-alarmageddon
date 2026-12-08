// Nachgebaute Pläne: Bild mit Kantenglättung (4-fach überabgetastet), Formen in Planeinheiten
import { writeFileSync, readFileSync } from "fs";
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
export function savePgm(img, file) {
  writeFileSync(file, Buffer.concat([Buffer.from(`P5 ${img.w} ${img.h} 255\n`), Buffer.from(img.data)]));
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
  const G = 120, T = 16;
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
// Beispielplan des Nachbaus (eigener Zeichenstil, geschlossene Räume, Möbel grau), gerendert mit Chromium auf 2400 Bildpunkte Breite
export function simSample() {
  const buf = readFileSync("sample.pgm");
  const head = buf.toString("latin1", 0, 30).split(/\s+/);
  const w = Number(head[1]), h = Number(head[2]);
  const off = buf.length - w * h;
  return { img: { data: new Uint8Array(buf.subarray(off)), w, h, s: w / 1000 }, W: 1000, H: Math.round(1000 * h / w), expect: 5 }; // vier benannte Räume und die Fläche unten rechts
}
