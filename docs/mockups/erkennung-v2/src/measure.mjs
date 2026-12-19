// Zerstückelung und ihre Folgen messen: je Plan Stücke zählen und zeichnen, dazu vier Zähler für die Beschwerden des Nutzers
// Aufruf (im Ordner des Repos): node docs/mockups/erkennung-v2/src/measure.mjs "$PWD" vorher ; node docs/mockups/erkennung-v2/src/measure.mjs "$PWD" nachher 2
// Schreibt je Plan ein Bild <Kennung>-<Plan>.ppm in den aktuellen Ordner und eine Tabelle; nur erfundene Pläne (tests/panel/roomplans.mjs)
import { writeFileSync } from "node:fs";
const repo = process.argv[2] || "/home/user/ha-Alarmageddon";
const tag = process.argv[3] || "now";
const det = process.argv[4] ? Number(process.argv[4]) : undefined;
const only = process.argv[5] ? process.argv[5].split(",") : null;
const { wallGrid } = await import(`${repo}/custom_components/alarmageddon/panel/planrooms.js`);
const M = await import(`${repo}/custom_components/alarmageddon/panel/plan3d.js`);
const P = await import(`${repo}/tests/panel/roomplans.mjs`);
const plans = { ...P };
const names = Object.keys(plans).filter((k) => typeof plans[k] === "function" && !["canvas", "turnedOf", "turned"].includes(k) && (!only || only.includes(k)));
const rows = [];
const C = 2;
for (const name of names) {
  const p = plans[name](2);
  const grid = wallGrid(p.img, p.W, p.H);
  const t0 = performance.now();
  const m = det ? M.detectModel(grid, M.M3, det) : M.detectModel(grid);
  const ms = performance.now() - t0;
  if (!m) { rows.push({ name, none: true }); continue; }
  const P0 = m.pieces;
  const len = (q) => Math.max(q.x1 - q.x0, q.y1 - q.y0), th = (q) => Math.min(q.x1 - q.x0, q.y1 - q.y0), hz = (q) => q.x1 - q.x0 >= q.y1 - q.y0;
  const small = P0.filter((q) => len(q) < 3 * Math.max(m.thick, 6));
  const ch = M.chains(m);
  // (a) Versatz: Öffnung und die Stücke an ihren beiden Enden haben nicht denselben Querschnitt; Stücke gleicher Richtung Ende an Ende mit Versatz
  let opStep = 0, pcStep = 0, opOverlap = 0;
  const cross = (q, h) => (h ? [q.y0, q.y1] : [q.x0, q.x1]), along = (q, h) => (h ? [q.x0, q.x1] : [q.y0, q.y1]);
  for (const op of m.openings) {
    const h = op.horiz, [a0, a1] = along(op, h), [c0, c1] = cross(op, h);
    const ends = P0.filter((q) => { const [b0, b1] = along(q, h), [d0, d1] = cross(q, h); return d0 < c1 + 2 && d1 > c0 - 2 && (Math.abs(b1 - a0) <= 2 || Math.abs(b0 - a1) <= 2) && hz(q) === h && len(q) >= 2 * th(q); });
    if (ends.some((q) => { const [d0, d1] = cross(q, h); return d0 !== c0 || d1 !== c1; })) opStep += 1;
    // (b) Überdeckung einer Öffnung mit sichtbaren Stücken
    for (const q of P0) { const w = Math.min(q.x1, op.x1) - Math.max(q.x0, op.x0), hh = Math.min(q.y1, op.y1) - Math.max(q.y0, op.y0); if (w > 0 && hh > 0) opOverlap += w * hh; }
  }
  for (let i = 0; i < P0.length; i += 1) for (let j = i + 1; j < P0.length; j += 1) {
    const a = P0[i], b = P0[j];
    if (hz(a) !== hz(b)) continue;
    const h = hz(a), [a0, a1] = along(a, h), [b0, b1] = along(b, h), [c0, c1] = cross(a, h), [d0, d1] = cross(b, h);
    if ((a1 === b0 || b1 === a0) && c0 < d1 && d0 < c1 && (c0 !== d0 || c1 !== d1)) pcStep += 1;
  }
  // (c) verwaiste Lücken: Zellen, die geschlossen, aber weder Wand noch Öffnung sind
  let orphan = 0;
  for (let y = 0; y < grid.gh; y += 1) for (let x = 0; x < grid.gw; x += 1) {
    const i = y * grid.gw + x;
    if (!grid.wall[i] || grid.open[i]) continue;
    const px = (x + 0.5) * C, py = (y + 0.5) * C;
    if (!m.openings.some((o) => px >= o.x0 && px <= o.x1 && py >= o.y0 && py <= o.y1) && !P0.some((q) => px >= q.x0 && px <= q.x1 && py >= q.y0 && py <= q.y1)) orphan += 1;
  }
  // (d) "höher als andere": das längste Stück bekommt mit seinem ganzen Zug 100 cm; entlang seiner Geraden (so weit die geschlossene Wand reicht)
  // zählt jede Zelle, über der noch etwas höher steht (Stürze, Bruchstücke, Glaslinien)
  let tall = 0, lineCells = 0;
  {
    const i = P0.reduce((b, q, k) => (len(q) > len(P0[b]) ? k : b), 0), q = P0[i], h = hz(q);
    const f = M.applyFixes(m, { heights: M.setHeight([], m, i, true, 100) });
    const bx = M.boxes(f, 250).filter((b) => b[6] === "wall" || b[6] === "glass" || b[6] === "frame");
    const zLow = bx.filter((b) => b[8]?.p === i)[0]?.[5];
    const mid = h ? Math.floor((q.y0 + q.y1) / 2 / C) : Math.floor((q.x0 + q.x1) / 2 / C);
    const closed = (k) => (h ? grid.wall[mid * grid.gw + k] : grid.wall[k * grid.gw + mid]);
    let k0 = Math.floor((h ? q.x0 : q.y0) / C), k1 = Math.floor(((h ? q.x1 : q.y1) - 1) / C);
    const lim = h ? grid.gw : grid.gh;
    while (k0 > 0 && closed(k0 - 1)) k0 -= 1;
    while (k1 < lim - 1 && closed(k1 + 1)) k1 += 1;
    const [c0, c1] = cross(q, h);
    for (let k = k0; k <= k1; k += 1) {
      lineCells += 1;
      const a = (k + 0.5) * C;
      const top = Math.max(0, ...bx.filter((b) => (h ? a >= b[0] && a <= b[2] && b[1] < c1 + 4 && b[3] > c0 - 4 && (b[3] - b[1]) <= 4 * (c1 - c0) : a >= b[1] && a <= b[3] && b[0] < c1 + 4 && b[2] > c0 - 4 && (b[2] - b[0]) <= 4 * (c1 - c0))).map((b) => b[5]));
      if (zLow !== undefined && top > zLow + 1e-6) tall += 1;
    }
  }
  rows.push({ name, pieces: P0.length, small: small.length, chains: ch.groups.length, ops: m.openings.length, opStep, pcStep, opOverlap, orphan, tall: `${tall}/${lineCells}`, ms: Math.round(ms) });
  // Bild: Planbild blass, Stücke farbig
  const S = 2, w = p.W * S, h = p.H * S, png = { data: new Uint8Array(w * h * 4) };
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const v = p.img.data[Math.min(p.img.h - 1, Math.floor(y / S * p.img.s)) * p.img.w + Math.min(p.img.w - 1, Math.floor(x / S * p.img.s))];
    const g = 255 - (255 - v) * 0.25, i = (y * w + x) * 4;
    png.data[i] = png.data[i + 1] = png.data[i + 2] = g; png.data[i + 3] = 255;
  }
  const fill = (x0, y0, x1, y1, [r, g, b], a = 1) => { for (let y = Math.max(0, Math.round(y0 * S)); y < Math.min(h, Math.round(y1 * S)); y += 1) for (let x = Math.max(0, Math.round(x0 * S)); x < Math.min(w, Math.round(x1 * S)); x += 1) { const i = (y * w + x) * 4; png.data[i] = png.data[i] * (1 - a) + r * a; png.data[i + 1] = png.data[i + 1] * (1 - a) + g * a; png.data[i + 2] = png.data[i + 2] * (1 - a) + b * a; } };
  const frame = (q, c) => { const d = 1 / S; fill(q.x0, q.y0, q.x1, q.y0 + d, c); fill(q.x0, q.y1 - d, q.x1, q.y1, c); fill(q.x0, q.y0, q.x0 + d, q.y1, c); fill(q.x1 - d, q.y0, q.x1, q.y1, c); };
  const hue = (k) => { const hh = (k * 137.5) % 360, c = 0.75, x = c * (1 - Math.abs(((hh / 60) % 2) - 1)); const [r, g, b] = hh < 60 ? [c, x, 0] : hh < 120 ? [x, c, 0] : hh < 180 ? [0, c, x] : hh < 240 ? [0, x, c] : hh < 300 ? [x, 0, c] : [c, 0, x]; return [r, g, b].map((v) => Math.round((v + 0.15) * 255)); };
  P0.forEach((q, k) => { fill(q.x0, q.y0, q.x1, q.y1, hue(k), 0.85); frame(q, [20, 20, 20]); });
  m.openings.forEach((o) => { fill(o.x0, o.y0, o.x1, o.y1, o.kind === "door" ? [150, 90, 40] : o.kind === "window" ? [60, 160, 230] : [120, 120, 120], 0.6); });
  small.forEach((q) => frame({ x0: q.x0 - 2, y0: q.y0 - 2, x1: q.x1 + 2, y1: q.y1 + 2 }, [255, 0, 0]));
  const rgb = Buffer.alloc(w * h * 3); for (let i = 0; i < w * h; i += 1) { rgb[i * 3] = png.data[i * 4]; rgb[i * 3 + 1] = png.data[i * 4 + 1]; rgb[i * 3 + 2] = png.data[i * 4 + 2]; }
  writeFileSync(`${tag}-${name}.ppm`, Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`), rgb]));
}
console.table(rows);
writeFileSync(`${tag}.json`, JSON.stringify(rows, null, 1));
