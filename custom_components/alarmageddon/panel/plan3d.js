// 3D-Modell eines Stockwerks (2.2.0, Wunsch und Entscheide des Nutzers 2026-12-10, Mockup plan-3d-v1). Teil 1 ist ein reiner Rechenkern ohne
// Abhängigkeiten: aus dem Wandraster von planrooms.wallGrid entstehen Wandstücke (Quader), Öffnungen (Tür, Fenster, Durchgang) und der Massstab.
// Teil 2 ist ein eigener kleiner WebGL-Zeichner (keine Bibliothek: three.js wäre über 600 KB für das Panel). Gerechnet und gezeichnet wird nur im
// Browser; der Server dekodiert weiterhin nie ein Bild und speichert nur, was der Nutzer festlegt (plans._floor_model). Das Modell zeigt nur an:
// nie hängt Alarm, Scharfschalten oder eine Meldung daran, ein Fehler darin lässt die 2D-Ansicht stehen.

// Wie auf dem Server (plans.MODEL_*; tests/test_plans.py vergleicht beide Seiten)
export const KINDS = ["door", "window", "pass", "wall"];
export const WALL_H_MIN = 200;
export const WALL_H_MAX = 400;
export const WALL_H_DEFAULT = 250;
export const CAM_RANGE = { a: [-180, 180], t: [15, 89], z: [500, 3000] };
export const CAM_DEFAULT = { a: -30, t: 50, z: 1000 };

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

// Modell aus dem Wandraster (planrooms.wallGrid): Wandstücke und Öffnungen in Planeinheiten, Massstab in Metern je Planeinheit.
// Öffnung = geschlossen, aber nicht Wand. Ihre Art: eine erkannte Tür, deren Lücke dort liegt; sonst Glaslinien darin oder eine Lücke in der
// Aussenwand (Fenster); sonst Durchgang. Was falsch erkannt ist, korrigiert der Nutzer im Editor (applyFixes).
export function detectModel(grid, o = M3) {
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
  for (const c of mergeParts(components(mask, gw, gh), Math.max(10, t + 4))) {
    if (c.n < o.MIN_CELLS) continue;
    const horiz = c.horiz;
    // Eine Öffnung liegt in einer Wand und ist darum quer schmal; ein breiter Block (zwei Lücken, die sich in einer Ecke treffen) ist keine
    if ((horiz ? c.y1 - c.y0 : c.x1 - c.x0) + 1 > Math.max(12, 3 * t + 4)) continue;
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
    openings.push({ ...box, horiz, auto: kind, kind, len: L * C, ...(door ? { hinge: { x: door.x, y: door.y, ux: door.ux, uy: door.uy, nx: door.nx, ny: door.ny, r: door.r } } : {}) });
  }
  const pieces = mesh(open, gw, gh, 2 * t).map((r) => ({ x0: r.x * C, y0: r.y * C, x1: (r.x + r.w) * C, y1: (r.y + r.h) * C }));
  // Massstab: eine Tür ist im Mittel 0,9 m breit; ohne Tür ist der Plan PLAN_M breit. Nie ein Plan unter MIN_M oder über MAX_M
  const widths = doors.map((d) => d.r).filter((r) => r > 0);
  let mpu = widths.length ? o.DOOR / median(widths) : o.PLAN_M / 1000;
  mpu = Math.min(o.MAX_M / 1000, Math.max(o.MIN_M / 1000, mpu));
  return { pieces, openings, mpu, doors: widths.length, thick: t * C };
}

const inBox = (r, x, y, pad) => x >= r.x0 - pad && x <= r.x1 + pad && y >= r.y0 - pad && y <= r.y1 + pad;

// Welches Stück trägt einen Punkt? Genau eines: wer ihn enthält (das kleinste), sonst das nächste in der Toleranz. Nie mehrere: ein dünnes Stück grenzt
// an seine Nachbarn, mit der Toleranz allein blendete ein Tipp auch sie aus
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

// Korrekturen des Nutzers (plans._floor_model): ausgeblendete Wandstücke und Öffnungen mit anderer Art, als Punkte auf dem Bild
export function applyFixes(model, fix = {}) {
  if (!model) return null;
  const hide = Array.isArray(fix.hide) ? fix.hide : [];
  const kinds = Array.isArray(fix.kinds) ? fix.kinds : [];
  return {
    ...model,
    pieces: model.pieces.map((p, i) => ({ ...p, hidden: hide.some(([x, y]) => ownerOf(model.pieces, x, y, 1) === i) })),
    openings: model.openings.map((op, i) => {
      const k = kinds.find(([x, y, kind]) => KINDS.includes(kind) && ownerOf(model.openings, x, y, 2) === i);
      return { ...op, kind: k ? k[2] : op.auto, fixed: Boolean(k) };
    }),
  };
}

// Was liegt an einem Punkt des Plans? Öffnungen zuerst (sie sind klein und liegen in der Wand), dann das kleinste Wandstück; tol in Planeinheiten
export function pickAt(model, x, y, tol = 6) {
  if (!model) return null;
  const best = (list, type) => {
    let hit = null;
    list.forEach((r, index) => {
      if (!inBox(r, x, y, tol)) return;
      const area = (r.x1 - r.x0) * (r.y1 - r.y0);
      const d = Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.y0 - y, 0, y - r.y1));
      if (!hit || d < hit.d || (d === hit.d && area < hit.area)) hit = { type, index, d, area };
    });
    return hit;
  };
  const op = best(model.openings, "opening");
  if (op && op.d === 0) return op;
  const piece = best(model.pieces, "piece");
  if (!op) return piece;
  if (!piece) return op;
  return op.d <= piece.d ? op : piece;
}

const center = (r) => [Math.round((r.x0 + r.x1) / 2), Math.round((r.y0 + r.y1) / 2)];

// Wandstück aus- oder einblenden: neue Liste der Punkte (alle Punkte im Stück fallen weg, oder ein Punkt in seiner Mitte kommt dazu)
export function toggleHide(hide, piece, pieces = [piece]) {
  const i = pieces.indexOf(piece);
  const list = (Array.isArray(hide) ? hide : []).filter(([x, y]) => ownerOf(pieces, x, y, 1) !== i);
  return list.length < (hide || []).length ? list : [...list, center(piece)];
}

// Art einer Öffnung festlegen; die erkannte Art nimmt die Korrektur wieder weg
export function setKind(kinds, opening, kind, openings = [opening]) {
  const i = openings.indexOf(opening);
  const list = (Array.isArray(kinds) ? kinds : []).filter(([x, y]) => ownerOf(openings, x, y, 2) !== i);
  return !KINDS.includes(kind) || kind === opening.auto ? list : [...list, [...center(opening), kind]];
}

// Höhen in Planeinheiten aus der Wandhöhe in Zentimetern (der Sturz nie höher als die Wand)
export function heights(model, wallCm = WALL_H_DEFAULT, o = M3) {
  const u = 1 / model.mpu;
  const wall = (Math.min(WALL_H_MAX, Math.max(WALL_H_MIN, wallCm)) / 100) * u;
  const lintel = Math.min(o.LINTEL * u, wall - 0.1 * u);
  return { u, wall, lintel, sill: Math.min(o.SILL * u, lintel - 0.3 * u), low: o.LOW * u, minWall: o.MIN_WALL * u };
}

// Alle Quader des Modells: [x0, y0, x1, y1, z0, z1, art]. Ausgeblendete Wandstücke fehlen; eine Öffnung mit Art "wall" ist eine ganze Wand; über Türen
// und schmalen Durchgängen ein Sturz, unter und über Fenstern Brüstung und Sturz, dazwischen Glas. Zu dünne Wände werden auf MIN_WALL verbreitert.
export function boxes(model, wallCm = WALL_H_DEFAULT, o = M3) {
  const h = heights(model, wallCm, o);
  const out = [];
  const fat = (r) => {
    let { x0, y0, x1, y1 } = r;
    if (x1 - x0 < h.minWall) { const m = (x0 + x1) / 2; x0 = m - h.minWall / 2; x1 = m + h.minWall / 2; }
    if (y1 - y0 < h.minWall) { const m = (y0 + y1) / 2; y0 = m - h.minWall / 2; y1 = m + h.minWall / 2; }
    return [x0, y0, x1, y1];
  };
  for (const p of model.pieces) if (!p.hidden) out.push([...fat(p), 0, h.wall, "wall"]);
  for (const op of model.openings) {
    const r = fat(op);
    if (op.kind === "wall") out.push([...r, 0, h.wall, "wall"]);
    else if (op.kind === "window") {
      out.push([...r, 0, h.sill, "wall"], [...r, h.lintel, h.wall, "wall"]);
      const [x0, y0, x1, y1] = r;
      const g = 0.6;
      out.push(op.horiz ? [x0, (y0 + y1) / 2 - g, x1, (y0 + y1) / 2 + g, h.sill, h.lintel, "glass"] : [(x0 + x1) / 2 - g, y0, (x0 + x1) / 2 + g, y1, h.sill, h.lintel, "glass"]);
    } else if (op.kind === "door" || op.len * model.mpu <= o.OPEN_LINTEL) out.push([...r, h.lintel, h.wall, "wall"]);
  }
  return out;
}

// Grösse eines Modells für die Kennzahlen im Editor
export function stats(model) {
  const n = (k) => model.openings.filter((op) => op.kind === k).length;
  return { walls: model.pieces.filter((p) => !p.hidden).length, hidden: model.pieces.filter((p) => p.hidden).length, doors: n("door"), windows: n("window"), passes: n("pass"), fixed: model.openings.filter((op) => op.fixed).length };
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
});
export { clampCam };

// Ein Punkt des Plans (Daten, Lage auf dem Bild) in der Ansicht: wie PlanUi.tfMap
export function tfFwd(tf, H) {
  const n = (v, d) => (Number.isFinite(v) ? v : d);
  const x = n(tf?.x, 0), y = n(tf?.y, 0), k = n(tf?.s, 1000) / 1000, a = (n(tf?.r, 0) / 10) * DEG;
  const cx = 500, cy = H / 2, cos = Math.cos(a), sin = Math.sin(a);
  return { k, fwd: (px, py) => { const dx = (px - cx) * k, dy = (py - cy) * k; return [cx + dx * cos - dy * sin + x, cy + dx * sin + dy * cos + y]; } };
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
export function camera(cam, H, aspect, grow = 1, top = 0) {
  const c = clampCam(cam);
  const e = grow * grow * (3 - 2 * grow);
  const t = TOP + (c.t - TOP) * e;
  const a = c.a * e;
  const fit = Math.max(H / 2, 500 / aspect) / Math.tan((FOV * DEG) / 2);
  const build = (dist) => {
    const eye = [dist * Math.cos(t * DEG) * Math.sin(a * DEG), dist * Math.sin(t * DEG), dist * Math.cos(t * DEG) * Math.cos(a * DEG)];
    return { vp: mul(perspective(FOV, aspect, Math.max(1, dist / 50), dist * 8), lookAt(eye, [0, 0, 0], [0, 1, 0])), eye, a, t, dist };
  };
  // Gekippt so weit weg, dass Boden und Oberkante der Wände (top, Planeinheiten) ganz im Bild stehen; in der Draufsicht genau der Rahmen
  let dist = fit;
  if (e > 0.001) {
    for (let i = 0; i < 4; i += 1) {
      const v = build(dist).vp;
      let m = 0;
      for (const [x, z] of [[-500, -H / 2], [500, -H / 2], [500, H / 2], [-500, H / 2]]) {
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

const VS_BOX = `attribute vec3 aPos;attribute vec3 aNor;attribute float aTop;uniform mat4 uVP;uniform float uGrow;uniform float uCap;varying vec3 vN;varying float vTop;
void main(){vec3 p=aPos;p.y=min(p.y,uCap)*uGrow;gl_Position=uVP*vec4(p,1.0);vN=aNor;vTop=aTop;}`;
const FS_BOX = `precision mediump float;uniform vec3 uSide;uniform vec3 uTopC;uniform float uAlpha;varying vec3 vN;varying float vTop;
void main(){vec3 L=normalize(vec3(-0.45,0.8,0.35));float d=max(dot(normalize(vN),L),0.0);vec3 c=mix(uSide*(0.66+0.34*d),uTopC,vTop);gl_FragColor=vec4(c*uAlpha,uAlpha);}`;
const VS_FLAT = `attribute vec3 aPos;attribute vec2 aUV;uniform mat4 uVP;uniform float uGrow;varying vec2 vUV;void main(){vec3 p=aPos;p.y*=uGrow;gl_Position=uVP*vec4(p,1.0);vUV=aUV;}`;
const FS_TEX = `precision mediump float;uniform sampler2D uTex;varying vec2 vUV;void main(){gl_FragColor=texture2D(uTex,vUV);}`;
const FS_COL = `precision mediump float;uniform vec4 uCol;varying vec2 vUV;void main(){gl_FragColor=vec4(uCol.rgb*uCol.a,uCol.a);}`;

let supported = null;
export function webglOk() {
  if (supported !== null) return supported;
  try {
    const c = document.createElement("canvas");
    supported = Boolean(c.getContext("webgl") || c.getContext("experimental-webgl"));
  } catch {
    supported = false;
  }
  return supported;
}

const rgb = (css) => {
  const m = String(css || "").match(/[\d.]+/g);
  return m && m.length >= 3 ? [m[0] / 255, m[1] / 255, m[2] / 255] : [0.5, 0.5, 0.5];
};

// Zeichner: eine Zeichenfläche, die bleibt (die Übersicht ersetzt ihr HTML laufend; die Fläche wird nur an die neue Stelle gehängt)
export class Scene3D {
  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "ag-pl-3dcv";
    this.canvas.setAttribute("aria-hidden", "true");
    const gl = this.canvas.getContext("webgl", { antialias: true, alpha: true, premultipliedAlpha: true }) || this.canvas.getContext("experimental-webgl");
    this.gl = gl;
    this.ok = Boolean(gl);
    this.boxes = [];
    this.sig = "";
    this.texSig = "";
    if (!gl) return;
    const prog = (vs, fs) => {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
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
    this.canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.ok = false; });
  }

  // Szene: Quader (boxes() in Planeinheiten des Bildes), Lage des Bildes (tf), Höhe des Plans, Farben; die Geometrie wird nur bei einer Änderung neu gebaut
  setModel(list, tf, H, sig) {
    if (!this.ok || sig === this.sig) return;
    this.sig = sig;
    this.H = H;
    const gl = this.gl;
    const { k, fwd } = tfFwd(tf, H);
    const v = [], e = [];
    this.boxes = list.map(([x0, y0, x1, y1, z0, z1, kind], i) => {
      const c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => { const [vx, vy] = fwd(x, y); return [vx - 500, vy - H / 2]; });
      const lo = z0 * k, hi = z1 * k;
      const P = (j, y) => [c[j][0], y, c[j][1]];
      const quad = (a, b, cc, d, n, top) => { for (const p of [a, b, cc, a, cc, d]) v.push(...p, ...n, top); };
      const nrm = (j) => { const [ax, az] = c[j], [bx, bz] = c[(j + 1) % 4]; const nx = bz - az, nz = -(bx - ax); const l = Math.hypot(nx, nz) || 1; return [nx / l, 0, nz / l]; };
      const start = v.length / 7;
      for (let j = 0; j < 4; j += 1) quad(P(j, lo), P((j + 1) % 4, lo), P((j + 1) % 4, hi), P(j, hi), nrm(j), 0);
      quad(P(0, hi), P(1, hi), P(2, hi), P(3, hi), [0, 1, 0], 1);
      const eStart = e.length / 7;
      for (let j = 0; j < 4; j += 1) {
        for (const p of [P(j, lo), P(j, hi), P(j, hi), P((j + 1) % 4, hi)]) e.push(...p, 0, 1, 0, 0);
      }
      const cx = (c[0][0] + c[2][0]) / 2, cz = (c[0][1] + c[2][1]) / 2;
      return { i, kind, start, count: 30, eStart, eCount: 16, cx, cz, top: hi, op: 1 };
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vBox);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vEdge);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(e), gl.STATIC_DRAW);
    // Boden: der Rahmen der Ansicht (0..1000, 0..H), dazu eine Platte darunter
    const hw = 500, hh = H / 2;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vFloor);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-hw, 0, -hh, 0, 0, hw, 0, -hh, 1, 0, hw, 0, hh, 1, 1, -hw, 0, -hh, 0, 0, hw, 0, hh, 1, 1, -hw, 0, hh, 0, 1]), gl.STATIC_DRAW);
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
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const H = this.H || 750;
    const camv = camera(o.cam, H, w / h, o.grow, o.top || 0);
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
    gl.depthMask(true);
    // Wände: Durchsicht vorne (was zwischen Kamera und Mitte liegt), weich nachgeführt
    const yr = camv.a * DEG, dx = Math.sin(yr), dz = Math.cos(yr), R = Math.max(500, H / 2);
    const front = o.walls === "front" && camv.t < 80;
    let busy = false;
    for (const b of this.boxes) {
      const want = front && b.kind !== "glass" && ((b.cx * dx + b.cz * dz) / R) > 0.06 ? 0.16 : 1;
      b.op += (want - b.op) * (o.instant ? 1 : 0.22);
      if (Math.abs(want - b.op) < 0.01) b.op = want; else busy = true;
    }
    const side = rgb(o.colors.side), topc = rgb(o.colors.top), glass = rgb(o.colors.glass), edge = rgb(o.colors.edge);
    gl.useProgram(this.pBox);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vBox);
    attr(this.pBox, "aPos", 3, 7, 0);
    attr(this.pBox, "aNor", 3, 7, 3);
    attr(this.pBox, "aTop", 1, 7, 6);
    const U = (n) => gl.getUniformLocation(this.pBox, n);
    gl.uniformMatrix4fv(U("uVP"), false, camv.vp);
    gl.uniform1f(U("uGrow"), Math.max(0.0001, o.grow));
    gl.uniform1f(U("uCap"), o.walls === "low" ? o.cap : 1e6);
    const ex = camv.eye;
    const far = (b) => -((b.cx - ex[0]) ** 2 + (b.cz - ex[2]) ** 2);
    const solid = this.boxes.filter((b) => b.kind !== "glass" && b.op >= 0.999);
    const thin = this.boxes.filter((b) => b.kind === "glass" || b.op < 0.999).sort((a, b) => far(a) - far(b));
    const one = (b) => {
      const isGlass = b.kind === "glass";
      gl.uniform3fv(U("uSide"), isGlass ? glass : side);
      gl.uniform3fv(U("uTopC"), isGlass ? glass : topc);
      gl.uniform1f(U("uAlpha"), isGlass ? 0.38 * b.op : b.op);
      gl.drawArrays(gl.TRIANGLES, b.start, b.count);
    };
    for (const b of solid) one(b);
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
        if (b.kind === "glass") continue;
        gl.uniform4f(C("uCol"), edge[0], edge[1], edge[2], 0.55 * b.op);
        gl.drawArrays(gl.LINES, b.eStart, b.eCount);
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
  g.restore();
  return c;
}
