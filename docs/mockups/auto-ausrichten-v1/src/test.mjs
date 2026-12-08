// Machbarkeitstest (kein Test der Suite): nachgebauter Plan mit dicken grauen Wänden, Türen, einer schrägen Wand und einem Möbelstück; fünf ungenau
// gezeichnete Formen vor und nach "Auto-Ausrichten". Aufruf im Wurzelverzeichnis: node docs/mockups/auto-ausrichten-v1/src/test.mjs && python3 docs/mockups/auto-ausrichten-v1/src/draw.py
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { alignShape } from "../../../../custom_components/alarmageddon/panel/planalign.js";

const here = dirname(fileURLToPath(import.meta.url));
const W = 1000, H = 800, s = 2;
const w = W * s, h = H * s;
const data = new Uint8Array(w * h).fill(255);
const poly = (pts, v) => {
  const ys = pts.map((p) => p[1]);
  for (let y = Math.floor(Math.min(...ys) * s); y < Math.ceil(Math.max(...ys) * s); y += 1) {
    const yy = (y + 0.5) / s; const xs = [];
    for (let i = 0; i < pts.length; i += 1) { const a = pts[i], b = pts[(i + 1) % pts.length]; if ((a[1] > yy) !== (b[1] > yy)) xs.push(a[0] + ((yy - a[1]) * (b[0] - a[0])) / (b[1] - a[1])); }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k] * s); x < Math.round(xs[k + 1] * s); x += 1) if (x >= 0 && x < w) data[y * w + x] = v;
  }
};
const rect = (x0, y0, x1, y1, v) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], v);
rect(100, 100, 900, 700, 130); rect(116, 116, 884, 684, 225);
rect(480, 116, 492, 684, 130); rect(480, 300, 492, 380, 225); rect(480, 560, 492, 640, 225);
rect(116, 400, 480, 410, 130); rect(200, 400, 290, 410, 225);
poly([[492, 500], [884, 380], [884, 392], [492, 512]], 130); poly([[640, 455], [700, 437], [700, 449], [640, 467]], 225);
rect(540, 160, 700, 240, 200);
let r = 12345;
for (let i = 0; i < data.length; i += 1) { r = (r * 1103515245 + 12345) & 0x7fffffff; data[i] = Math.max(0, Math.min(255, data[i] + ((r >> 16) % 13) - 6)); }
const img = { data, w, h, s };
const shapes = {
  "Raum oben links (5 bis 10 daneben)": [[122, 110], [470, 110], [470, 393], [122, 393]],
  "Raum unten links (verdreht gezeichnet)": [[124, 418], [472, 414], [476, 690], [120, 678]],
  "Raum oben rechts (Schräge zu flach)": [[500, 122], [876, 122], [876, 385], [500, 490]],
  "Raum unten rechts (unter der Schrägen)": [[497, 520], [880, 400], [880, 678], [497, 678]],
  "Sofa-Ecke (frei im Raum)": [[560, 150], [690, 150], [690, 250], [560, 250]],
};
const out = Object.entries(shapes).map(([name, pts]) => { const res = alignShape(img, pts, W, H); return { name, before: pts, after: res.pts, found: res.found, edges: pts.length }; });
writeFileSync(join(here, "plan.pgm"), Buffer.concat([Buffer.from(`P5\n${w} ${h}\n255\n`), Buffer.from(data)]));
writeFileSync(join(here, "result.json"), JSON.stringify(out, null, 1));
for (const o of out) console.log(o.name, o.found, "von", o.edges, JSON.stringify(o.after));
