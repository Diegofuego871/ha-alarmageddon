import { wallGrid } from "../../../../custom_components/alarmageddon/panel/planrooms.js";
import * as M from "../../../../custom_components/alarmageddon/panel/plan3d.js";
import * as P from "../../../../tests/panel/roomplans.mjs";
const p = P.userDoors(2), g = M.detectModel(wallGrid(p.img, p.W, p.H));
const base = M.applyFixes(g, {});
const wallN = M.boxes(base, 250).length;
let bad = 0, n = 0;
const E = 1e-6;
const faces = (b) => {
  const [x0, y0, x1, y1, z0, z1] = b;
  // [Achse, Lage, Richtung, Rechteck in den beiden anderen Achsen]
  return [["x", x0, -1, [y0, y1, z0, z1]], ["x", x1, 1, [y0, y1, z0, z1]], ["y", y0, -1, [x0, x1, z0, z1]], ["y", y1, 1, [x0, x1, z0, z1]], ["z", z1, 1, [x0, x1, y0, y1]]];
};
const overl = (a, b) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 1e-4 && Math.min(a[3], b[3]) - Math.max(a[2], b[2]) > 1e-4;
for (const kind of M.FURNITURE) {
  for (const scale of [0.25, 0.6, 1, 1.6]) {
    for (const turn of [false, true]) {
      for (const f of [0, 1, 2, 3]) {
        const [lm, dm] = M.FURN_SIZE[kind];
        let w = (lm * scale) / base.mpu, d = (dm * scale) / base.mpu;
        if (turn) [w, d] = [d, w];
        const cx = 300, cy = 250;
        const r = [cx - w / 2, cy - d / 2, cx + w / 2, cy + d / 2].map((v) => Math.round(v * 10) / 10);
        const fix = { ops: [[...r, kind]], ...(f ? { flips: [[cx, cy, f]] } : {}) };
        const m = M.applyFixes(g, fix);
        const op = m.openings[m.openings.length - 1];
        const hs = M.heights(m, 250);
        const list = M.boxes(m, 250).slice(wallN);
        n += 1;
        const tag = `${kind} x${scale} ${turn ? "quer" : "längs"} f${f}`;
        for (const b of list) {
          if (b[6] === "shadow") continue;
          const out = b[0] < op.x0 - E || b[2] > op.x1 + E || b[1] < op.y0 - E || b[3] > op.y1 + E || b[4] < -E || b[5] > hs.wall + E;
          const empty = !(b[2] > b[0] && b[3] > b[1] && b[5] > b[4]);
          if (out || empty) { bad += 1; console.log("AUSSERHALB/LEER", tag, b.slice(0, 7).map((v) => (typeof v === "number" ? v.toFixed(2) : v)).join(" ")); }
        }
        // gleiche Fläche, gleiche Richtung, verschiedene Art, überlappend
        const B = list.filter((b) => b[6] !== "shadow");
        for (let i = 0; i < B.length; i += 1) for (let j = i + 1; j < B.length; j += 1) {
          if (B[i][6] === B[j][6]) continue;
          for (const fa of faces(B[i])) for (const fb of faces(B[j])) {
            if (fa[0] !== fb[0] || fa[2] !== fb[2] || Math.abs(fa[1] - fb[1]) > 1e-4) continue;
            if (overl(fa[3], fb[3])) { bad += 1; if (bad < 60) console.log("FLÄCHE", tag, B[i][6], B[j][6], fa[0], fa[1].toFixed(2)); }
          }
        }
      }
    }
  }
}
console.log("Fälle", n, "Befunde", bad);
