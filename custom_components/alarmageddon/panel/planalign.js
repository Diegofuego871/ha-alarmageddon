// Automatisch ausrichten (1.175.0, Wunsch des Nutzers 2026-12-08: "die Linien von Räumen/Zonen automatisch den naheliegenden Linien auf dem Plan
// ausrichten ... eine Wand, die länger parallel mit der Linie verläuft ... inkl. schräger Wände"). Reiner Rechenkern ohne Abhängigkeiten: der
// Editor (planedit.js) reicht das Planbild als Graustufen herein und zeigt das Ergebnis als Vorschlag, übernommen wird erst auf Knopfdruck.
//
// So wird gesucht: je Kante der Form ein Streifen von ±RADIUS Planeinheiten quer zur Kante. Für jede mögliche Lage der Kante (Versatz am Anfang und
// am Ende, also auch leicht gedreht: schräge Wände und ungenau gezeichnete Kanten) wird gezählt, auf welchem Anteil ihrer Länge dort im Bild ein
// Helligkeitssprung liegt (Wandkante oder Strich). Nur eine Linie, die über MIN_COVER der Kante mitläuft, zieht die Kante an: eine Türöffnung oder
// ein Durchgang unterbricht sie nur kurz, ein Möbelstück oder eine quer laufende Wand deckt nie so viel ab. Kurze Kanten (unter MIN_LEN) werden
// nicht gesucht; sie folgen ihren Nachbarn über die neuen Ecken. Unter mehreren Linien gewinnt die nächste (bei einer dicken Wand die Seite, an der
// die Kante schon liegt), bei einem dünnen Strich seine Mitte. Der Server sieht davon nichts: er dekodiert weiterhin nie ein Bild.

export const ALIGN = {
  RADIUS: 20, // so weit (Planeinheiten, Plan ist 1000 breit) darf eine Kante springen
  MIN_LEN: 40, // kürzere Kanten werden nicht selbst gesucht
  MIN_COVER: 0.6, // Anteil der Kante, auf dem die Linie mitlaufen muss
  NEAR_BEST: 0.85, // eine nähere Linie gewinnt nur, wenn sie fast so gut abdeckt wie die beste
  TILT_GAIN: 0.1, // gedreht wird nur, wenn es so viel mehr abdeckt als parallel
  STRAIGHT: 1.2, // so wenig Gefälle über die ganze Kante gilt als waagrecht oder senkrecht
  THIN: 4, // zwei gegenläufige Sprünge so nah beieinander sind ein Strich: die Kante geht in seine Mitte
  CHAIN_TURN: 12, // Kanten einer freien Form, die weniger als so viele Grad abbiegen, gehören zu einer Seite und werden zusammen gesucht
  CHAIN_DEV: 8, // ... solange kein Punkt dazwischen weiter als so viele Einheiten neben der Seite liegt
  STRAIGHTEN: 4, // eine Kante ohne Linie, die höchstens so viele Grad von waagrecht oder senkrecht abweicht, wird genau gerade gerichtet
  GUIDE_ANGLE: 15, // eine Kante einer anderen Form zählt nur, wenn sie höchstens so viele Grad schräg zur Kante liegt
  GUIDE_PREFER: 2, // eine Kante einer anderen Form gewinnt, solange sie höchstens so viele Einheiten weiter weg liegt als die Linie im Bild
  MAX_PIXELS: 9_000_000,
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Schwelle für einen Helligkeitssprung: ein Anteil der Spanne des Bildes (helle und dunkle Pläne, verwaschene Fotos), nie unter einem festen Wert
export function contrastOf(img) {
  const hist = new Uint32Array(256);
  const step = Math.max(1, Math.floor(img.data.length / 200000));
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
  return Math.max(14, 0.2 * (at(0.98) - at(0.02)));
}

// Helligkeit an einem Punkt des Plans (Planeinheiten), zwischen den Bildpunkten gemittelt
function sampler(img) {
  const { data, w, h, s } = img;
  return (x, y) => {
    const px = clamp(x * s - 0.5, 0, w - 1.001);
    const py = clamp(y * s - 0.5, 0, h - 1.001);
    const x0 = Math.floor(px), y0 = Math.floor(py);
    const fx = px - x0, fy = py - y0;
    const i = y0 * w + x0;
    return (data[i] * (1 - fx) + data[i + 1] * fx) * (1 - fy) + (data[i + w] * (1 - fx) + data[i + w + 1] * fx) * fy;
  };
}

// Beste Lage einer Kante A -> B: { t0, t1 } (Versatz quer zur Kante am Anfang und am Ende) oder null, wenn keine Linie weit genug mitläuft
export function edgeFit(img, a, b, thr, o = ALIGN) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < o.MIN_LEN) return null;
  const dx = (b[0] - a[0]) / len, dy = (b[1] - a[1]) / len;
  const nx = -dy, ny = dx;
  const R = o.RADIUS;
  const K = 2 * R + 1;
  // Die Enden bleiben aus der Zählung: dort kreuzen die Nachbarwände und täuschen einen Sprung vor
  const margin = Math.min(R, len * 0.1);
  const n = Math.max(8, Math.floor(len - 2 * margin));
  const at = sampler(img);
  // Sprung quer zur Kante je Stelle und Versatz: +1 heller in Richtung der Normalen, -1 dunkler, 0 keiner; dazu seine Stärke und seine genaue Lage.
  // Gemessen wird quer zur Kante in Vierteln einer Planeinheit (SUB), gezählt je ganzer Einheit der stärkste Wert des über eine Einheit geglätteten Sprungs darin (seit 1.176.0: bis 1.175.0
  // nur je ganzer Einheit; ein Strich von einem Bildpunkt fiel je nach Lage zwischen zwei Messpunkte und blieb unsichtbar, Bild des Nutzers 2026-12-08)
  const SUB = 4;
  const off0 = -R - 2;
  const M = (2 * R + 4) * SUB + 1;
  const sign = new Int8Array(n * K);
  const mag = new Float32Array(n * K);
  const grad = new Float32Array(n * K);
  const F = K * SUB; // Sprünge je Viertel: Versatz -R - 0.5 + f / SUB
  const steps = new Float32Array(n * F);
  const prof = new Float32Array(M);
  const uOf = (i) => margin + ((len - 2 * margin) * (i + 0.5)) / n;
  const raw = new Float32Array(n * F);
  for (let i = 0; i < n; i += 1) {
    const u = uOf(i);
    const bx = a[0] + dx * u, by = a[1] + dy * u;
    for (let j = 0; j < M; j += 1) prof[j] = at(bx + nx * (off0 + j / SUB), by + ny * (off0 + j / SUB));
    // prof beginnt bei -R - 2, der Versatz -R - 0.5 liegt bei Index 1.5 * SUB; der Sprung ist die Änderung über eine Einheit davor und danach
    for (let f = 0; f < F; f += 1) raw[i * F + f] = prof[f + 1.5 * SUB + SUB] - prof[f + 1.5 * SUB - SUB];
  }
  // Entlang der Kante über drei Messpunkte gemittelt: eine Linie läuft durch, Bildrauschen nicht (ein Möbelstück mit Kontrast knapp unter der Schwelle
  // bleibt darunter, statt je nach Rauschen mal zu ziehen)
  for (let i = 0; i < n; i += 1) {
    const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
    for (let f = 0; f < F; f += 1) {
      let sum = 0;
      for (let ii = i0; ii <= i1; ii += 1) sum += raw[ii * F + f];
      steps[i * F + f] = sum / (i1 - i0 + 1);
    }
  }
  for (let i = 0; i < n; i += 1) {
    for (let k = 0; k < K; k += 1) {
      // Je Einheit der stärkste Wert des gleitenden Mittels über eine Einheit: ein dünner Strich liegt ganz in einem der Fenster und zählt fast voll,
      // Bildrauschen ist schon gedämpft (der stärkste einzelne Viertelwert hob es an: Möbel mit wenig Kontrast zogen eine Form an)
      let g = 0;
      for (let f = k * SUB; f < (k + 1) * SUB; f += 1) {
        let m = 0;
        for (let d = -SUB / 2; d < SUB / 2; d += 1) m += steps[i * F + clamp(f + d, 0, F - 1)] / SUB;
        if (Math.abs(m) > Math.abs(g)) g = m;
      }
      grad[i * K + k] = g;
      if (Math.abs(g) >= thr) {
        sign[i * K + k] = g > 0 ? 1 : -1;
        mag[i * K + k] = Math.abs(g);
      }
    }
  }
  // Abdeckung und Stärke jeder Lage (k0 am Anfang, k1 am Ende); gezählt wird je Vorzeichen, damit nicht zwei verschiedene Linien zusammenzählen
  const score = (k0, k1, want) => {
    let pos = 0, neg = 0, sp = 0, sn = 0;
    for (let i = 0; i < n; i += 1) {
      const k = Math.round(k0 + ((k1 - k0) * i) / (n - 1));
      const s = sign[i * K + k];
      if (s > 0) { pos += 1; sp += mag[i * K + k]; } else if (s < 0) { neg += 1; sn += mag[i * K + k]; }
    }
    if (want === 1) return { cover: pos / n, strength: sp, s: 1 };
    if (want === -1) return { cover: neg / n, strength: sn, s: -1 };
    return pos >= neg ? { cover: pos / n, strength: sp, s: 1 } : { cover: neg / n, strength: sn, s: -1 };
  };
  const all = new Map();
  const get = (k0, k1) => {
    if (k0 < 0 || k1 < 0 || k0 >= K || k1 >= K) return null;
    const key = k0 * K + k1;
    if (!all.has(key)) all.set(key, score(k0, k1, 0));
    return all.get(key);
  };
  // Kandidaten: Lagen, die weit genug abdecken und in ihrer Stärke nicht von der um eins verschobenen Lage übertroffen werden (sonst gewänne der
  // Rand eines weichen Sprungs statt seiner Mitte)
  const cands = [];
  for (let k0 = 0; k0 < K; k0 += 1) {
    for (let k1 = 0; k1 < K; k1 += 1) {
      const c = get(k0, k1);
      if (c.cover < o.MIN_COVER) continue;
      const lo = get(k0 - 1, k1 - 1), hi = get(k0 + 1, k1 + 1);
      if ((lo && lo.s === c.s && lo.strength > c.strength) || (hi && hi.s === c.s && hi.strength > c.strength)) continue;
      cands.push({ k0, k1, ...c, dist: Math.abs(k0 - R) + Math.abs(k1 - R) });
    }
  }
  if (!cands.length) return null;
  const nearest = (list) => {
    const best = Math.max(...list.map((c) => c.cover));
    return list.filter((c) => c.cover >= Math.max(o.MIN_COVER, o.NEAR_BEST * best)).sort((x, y) => x.dist - y.dist || y.strength - x.strength)[0];
  };
  const tilted = nearest(cands);
  const flat = cands.filter((c) => c.k0 === c.k1);
  const straight = flat.length ? nearest(flat) : null;
  // Parallel hat Vorrang: gedreht wird nur, wenn es deutlich mehr abdeckt (eine gerade Kante bleibt gerade, ein Rechteck ein Rechteck)
  let pick = straight && straight.cover >= tilted.cover - o.TILT_GAIN ? straight : tilted;
  // Feinanpassung: die gewählte Lage ist auf ganze Einheiten gerastert und endet vor den Ecken. Eine Ausgleichsgerade durch die genauen Stellen der
  // Sprünge gibt den Versatz an beiden Enden der Kante. Die Stelle je Messpunkt ist die Mitte des Sprungs nahe der Lage (Schwerpunkt der Viertel, die
  // mindestens halb so stark springen wie der stärkste): eine scharfe Kante springt über zwei Einheiten gleich stark, ihre Mitte ist die Kante
  const refine = (k0, k1, s) => {
    const us = [], ts = [];
    for (let i = 0; i < n; i += 1) {
      const kc = Math.round(k0 + ((k1 - k0) * i) / (n - 1));
      const lo = Math.max(0, (kc - 2) * SUB), hi = Math.min(F, (kc + 3) * SUB);
      let top = 0;
      for (let f = lo; f < hi; f += 1) top = Math.max(top, steps[i * F + f] * s);
      if (top < thr) continue;
      let sw = 0, so = 0;
      for (let f = lo; f < hi; f += 1) {
        const g = steps[i * F + f] * s;
        if (g >= 0.5 * top) { sw += g; so += g * (-R - 0.5 + f / SUB); }
      }
      us.push(uOf(i));
      ts.push(so / sw);
    }
    if (us.length < 8) return null;
    let alpha = 0, beta = 0;
    let keep = us.map(() => true);
    for (let pass = 0; pass < 2; pass += 1) {
      let m = 0, su = 0, st = 0, suu = 0, sut = 0;
      for (let j = 0; j < us.length; j += 1) if (keep[j]) { m += 1; su += us[j]; st += ts[j]; suu += us[j] * us[j]; sut += us[j] * ts[j]; }
      const den = m * suu - su * su;
      if (m < 8 || Math.abs(den) < 1e-6) return null;
      beta = (m * sut - su * st) / den;
      alpha = (st - beta * su) / m;
      keep = us.map((u, j) => Math.abs(ts[j] - (alpha + beta * u)) <= 1.5);
    }
    return { t0: clamp(alpha, -R, R), t1: clamp(alpha + beta * len, -R, R) };
  };
  const fine = refine(pick.k0, pick.k1, pick.s) || { t0: pick.k0 - R, t1: pick.k1 - R };
  let { t0, t1 } = fine;
  // Dünner Strich: liegt gleich daneben der gegenläufige Sprung, gehört die Kante in die Mitte dazwischen
  for (let d = 1; d <= o.THIN; d += 1) {
    const found = [d, -d].find((dd) => {
      if (pick.k0 + dd < 0 || pick.k1 + dd < 0 || pick.k0 + dd >= K || pick.k1 + dd >= K) return false;
      return score(pick.k0 + dd, pick.k1 + dd, -pick.s).cover >= o.MIN_COVER;
    });
    if (found) {
      const other = refine(pick.k0 + found, pick.k1 + found, -pick.s) || { t0: pick.k0 - R + found, t1: pick.k1 - R + found };
      t0 = (t0 + other.t0) / 2;
      t1 = (t1 + other.t1) / 2;
      break;
    }
  }
  return { t0, t1, cover: pick.cover, nx, ny };
}

const cross = (ax, ay, bx, by) => ax * by - ay * bx;

// Schnittpunkt zweier Geraden (je zwei Punkte) oder null, wenn sie fast parallel laufen
function meet(p1, p2, p3, p4) {
  const d1x = p2[0] - p1[0], d1y = p2[1] - p1[1], d2x = p4[0] - p3[0], d2y = p4[1] - p3[1];
  const den = cross(d1x, d1y, d2x, d2y);
  if (Math.abs(den) < 0.08 * Math.hypot(d1x, d1y) * Math.hypot(d2x, d2y)) return null;
  const t = cross(p3[0] - p1[0], p3[1] - p1[1], d2x, d2y) / den;
  return [p1[0] + d1x * t, p1[1] + d1y * t];
}

function foot(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1);
  return [a[0] + dx * t, a[1] + dy * t];
}

function crosses(pts) {
  const n = pts.length;
  const side = (a, b, c) => Math.sign(cross(b[0] - a[0], b[1] - a[1], c[0] - a[0], c[1] - a[1]));
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 2; j < n; j += 1) {
      if (i === 0 && j === n - 1) continue;
      const a = pts[i], b = pts[(i + 1) % n], c = pts[j], d = pts[(j + 1) % n];
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true;
    }
  }
  return false;
}

// Kanten anderer Formen als Führung (seit 1.176.0, Wunsch des Nutzers 2026-12-08: "können wir uns auch an anderen Zonen Linien orientieren?"): liegt
// eine Kante einer anderen Form desselben Stockwerks im Streifen der Kante, fast parallel, und läuft sie auf mindestens MIN_COVER der Kante mit, kommt die
// Kante genau auf ihre Gerade: so stossen Zonen ohne Spalt und ohne Überlappung aneinander. Mehrere Kanten auf derselben Geraden (zwei Zonen hintereinander)
// zählen zusammen. `guides` sind Strecken [[x, y], [x, y]]; Ergebnis { a, b, dist, cover } auf der Geraden der Führung oder null
export function guideFit(a, b, guides, o = ALIGN) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < o.MIN_LEN || !guides?.length) return null;
  const dx = (b[0] - a[0]) / len, dy = (b[1] - a[1]) / len;
  const margin = Math.min(o.RADIUS, len * 0.1);
  const n = Math.max(8, Math.floor(len - 2 * margin));
  const sinMax = Math.sin((o.GUIDE_ANGLE * Math.PI) / 180);
  const groups = [];
  for (const [p, q] of guides) {
    const gl = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (gl < 1) continue;
    const gx = (q[0] - p[0]) / gl, gy = (q[1] - p[1]) / gl;
    if (Math.abs(cross(dx, dy, gx, gy)) > sinMax) continue;
    // Abstand der Enden der Kante zur Geraden der Führung, mit Vorzeichen (gleiche Gerade: gleiche Abstände, auch bei umgekehrter Richtung)
    const sgn = dx * gx + dy * gy < 0 ? -1 : 1;
    const da = sgn * cross(gx, gy, a[0] - p[0], a[1] - p[1]), db = sgn * cross(gx, gy, b[0] - p[0], b[1] - p[1]);
    if (Math.abs(da) > o.RADIUS || Math.abs(db) > o.RADIUS) continue;
    let g = groups.find((x) => Math.abs(x.da - da) <= 0.75 && Math.abs(x.db - db) <= 0.75);
    if (!g) groups.push((g = { da, db, p, q, cov: new Uint8Array(n) }));
    for (let i = 0; i < n; i += 1) {
      const u = margin + ((len - 2 * margin) * (i + 0.5)) / n;
      const t = (a[0] + dx * u - p[0]) * gx + (a[1] + dy * u - p[1]) * gy;
      if (t >= -0.5 && t <= gl + 0.5) g.cov[i] = 1;
    }
  }
  let best = null;
  for (const g of groups) {
    const cover = g.cov.reduce((sum, v) => sum + v, 0) / n;
    const dist = (Math.abs(g.da) + Math.abs(g.db)) / 2;
    if (cover >= o.MIN_COVER && (!best || dist < best.dist)) best = { g, cover, dist };
  }
  return best ? { a: foot(a, best.g.p, best.g.q), b: foot(b, best.g.p, best.g.q), dist: best.dist, cover: best.cover } : null;
}

const areaOf = (pts) => Math.abs(pts.reduce((s, p, i) => s + cross(p[0], p[1], pts[(i + 1) % pts.length][0], pts[(i + 1) % pts.length][1]), 0)) / 2;

// Eine fast waagrechte oder senkrechte Strecke genau gerade, durch ihre Mitte; null, wenn sie schräger ist, zu kurz oder schon gerade
function straightLine(a, b, o) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  if (Math.hypot(dx, dy) < o.MIN_LEN || dx === 0 || dy === 0) return null;
  const deg = (Math.atan2(Math.min(Math.abs(dx), Math.abs(dy)), Math.max(Math.abs(dx), Math.abs(dy))) * 180) / Math.PI;
  if (deg > o.STRAIGHTEN) return null;
  if (Math.abs(dx) >= Math.abs(dy)) {
    const y = (a[1] + b[1]) / 2;
    return { a: [a[0], y], b: [b[0], y], fit: null, straight: true };
  }
  const x = (a[0] + b[0]) / 2;
  return { a: [x, a[1]], b: [x, b[1]], fit: null, straight: true };
}

// Seiten einer Form: [erste Kante, Anzahl Kanten]. Eine Seite beginnt an einer Ecke, die deutlich abbiegt, und nimmt die folgenden Kanten auf, solange
// sie weniger als CHAIN_TURN Grad von ihrer ersten abweichen und kein Punkt weiter als CHAIN_DEV neben der Sehne liegt. Biegt keine Ecke deutlich ab
// (eine runde Form), ist jede Kante eine Seite
export function sidesOf(pts, o = ALIGN) {
  const n = pts.length;
  const dir = (i) => {
    const a = pts[i % n], b = pts[(i + 1) % n];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  };
  const angle = (i, j) => {
    const p = dir(i), q = dir(j);
    return (Math.acos(clamp(p[0] * q[0] + p[1] * q[1], -1, 1)) * 180) / Math.PI;
  };
  const start = pts.findIndex((_, i) => angle((i + n - 1) % n, i) >= o.CHAIN_TURN);
  if (start < 0) return pts.map((_, i) => [i, 1]);
  const sides = [];
  let done = 0;
  while (done < n) {
    const first = (start + done) % n;
    let count = 1;
    while (done + count < n && angle(first, first + count) < o.CHAIN_TURN) {
      const a = pts[first], b = pts[(first + count + 1) % n];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      let ok = true;
      for (let k = 1; k <= count; k += 1) {
        const p = pts[(first + k) % n];
        if (Math.abs(cross(b[0] - a[0], b[1] - a[1], p[0] - a[0], p[1] - a[1])) / len > o.CHAIN_DEV) ok = false;
      }
      if (!ok) break;
      count += 1;
    }
    sides.push([first, count]);
    done += count;
  }
  return sides;
}

// Die ganze Form: neue Ecken aus den Schnittpunkten der ausgerichteten Kanten. Ergebnis { pts, found, moved, guided, straightened }: `found` Kanten haben
// eine Linie (`guided` davon die Kante einer anderen Form), `straightened` Kanten ohne Linie wurden gerade gerichtet,
// `moved` Ecken stehen danach anders; `pts` ist null, wenn sich nichts ändert oder das Ergebnis keine saubere Form wäre (dann bleibt alles)
export function alignShape(img, pts, W, H, o = ALIGN, guides = []) {
  const n = pts.length;
  const none = { pts: null, found: 0, moved: 0, guided: 0, straightened: 0 };
  if ((!img && !guides?.length) || n < 3) return none;
  const thr = img ? contrastOf(img) : 0;
  const fitLine = (a, b) => {
    const fit = img ? edgeFit(img, a, b, thr, o) : null;
    let line = null;
    if (fit) {
      const p = [a[0] + fit.nx * fit.t0, a[1] + fit.ny * fit.t0], q = [b[0] + fit.nx * fit.t1, b[1] + fit.ny * fit.t1];
      // Fast waagrecht oder senkrecht (höchstens STRAIGHT Einheiten Gefälle über die ganze Kante): genau gerade ziehen, ein Rechteck bleibt eines
      const axis = Math.abs(q[0] - p[0]) >= Math.abs(q[1] - p[1]) ? 1 : 0;
      if (Math.abs(q[axis] - p[axis]) <= o.STRAIGHT) p[axis] = q[axis] = (p[axis] + q[axis]) / 2;
      line = { a: p, b: q, fit, dist: (Math.abs(fit.t0) + Math.abs(fit.t1)) / 2 };
    }
    // Eine Kante einer anderen Form geht vor, solange sie nicht deutlich weiter weg liegt; sie bleibt genau, wie sie ist (nie gerade gezogen)
    const guide = guideFit(a, b, guides, o);
    if (guide && (!line || guide.dist <= line.dist + o.GUIDE_PREFER)) return { a: guide.a, b: guide.b, fit: { guide: true }, guide: true };
    return line;
  };
  // Seiten (seit 1.176.0, Meldung des Nutzers 2026-12-08: "gerade bei freiform klappt es noch nicht so gut"): eine freie Form hat oft mehrere Punkte
  // auf einer Wand. Solche Kanten werden zusammen als eine Seite gesucht (mehr Länge, auch kurze Stücke unter MIN_LEN zählen mit), die Punkte
  // dazwischen rücken auf die Linie der Seite. Findet die Seite keine Linie, wird jede Kante für sich gesucht wie bisher
  const lines = pts.map((a, i) => ({ a, b: pts[(i + 1) % n], fit: null, side: -1 }));
  for (const [first, count] of sidesOf(pts, o)) {
    if (count > 1) {
      const line = fitLine(pts[first], pts[(first + count) % n]);
      if (line) {
        for (let k = 0; k < count; k += 1) lines[(first + k) % n] = { ...line, side: first };
        continue;
      }
    }
    for (let k = 0; k < count; k += 1) {
      const i = (first + k) % n;
      const line = fitLine(lines[i].a, lines[i].b);
      if (line) lines[i] = { ...line, side: -1 };
    }
    // Keine Linie für die ganze Seite, aber fast waagrecht oder senkrecht (seit 1.176.0, Bild des Nutzers 2026-12-08: "erkennen, dass eine Linie nicht
    // schön horizontal ist zum Plan, und korrigieren"): genau gerade richten, durch die Mitte der Seite; die Punkte dazwischen rücken darauf
    const own = Array.from({ length: count }, (_, k) => (first + k) % n);
    if (own.every((i) => !lines[i].fit)) {
      const line = straightLine(pts[first], pts[(first + count) % n], o);
      if (line) for (const i of own) lines[i] = { ...line, side: count > 1 ? first : -1 };
    }
  }
  const found = lines.filter((l) => l.fit).length;
  const straightened = lines.filter((l) => l.straight).length;
  if (!found && !straightened) return none;
  const limit = 2.5 * o.RADIUS;
  const next = pts.map((p, i) => {
    const before = lines[(i + n - 1) % n], after = lines[i];
    if (!before.fit && !before.straight && !after.fit && !after.straight) return p;
    // Ein Punkt mitten in einer Seite rückt senkrecht auf ihre Linie
    if (before.side >= 0 && before.side === after.side) return [clamp(Math.round(foot(p, after.a, after.b)[0]), 0, W), clamp(Math.round(foot(p, after.a, after.b)[1]), 0, H)];
    let q = meet(before.a, before.b, after.a, after.b);
    // Fast gerade durchlaufende Kanten haben keinen brauchbaren Schnittpunkt: die Ecke rückt auf die ausgerichtete Linie (bei zweien in die Mitte)
    if (!q || Math.hypot(q[0] - p[0], q[1] - p[1]) > limit) {
      const feet = [before, after].filter((l) => l.fit || l.straight).map((l) => foot(p, l.a, l.b));
      q = [feet.reduce((s, f) => s + f[0], 0) / feet.length, feet.reduce((s, f) => s + f[1], 0) / feet.length];
    }
    return [clamp(Math.round(q[0]), 0, W), clamp(Math.round(q[1]), 0, H)];
  });
  const clean = next.filter((p, i) => { const q = next[(i + n - 1) % n]; return p[0] !== q[0] || p[1] !== q[1]; });
  const guided = lines.filter((l) => l.guide).length;
  if (clean.length !== n || areaOf(clean) < 1 || crosses(clean)) return { pts: null, found, moved: 0, guided, straightened };
  const moved = next.filter((p, i) => p[0] !== pts[i][0] || p[1] !== pts[i][1]).length;
  return { pts: moved ? next : null, found, moved, guided, straightened };
}

// Planbild als Graustufen in der Auflösung des Plans (im Browser): `url` ist die blob-Adresse des Editors. Transparenz gilt als weiss.
export async function grayOf(url, W, H, o = ALIGN) {
  const image = new Image();
  image.decoding = "async";
  image.src = url;
  await image.decode();
  // In der Auflösung des Planbilds selbst (seit 1.176.0, bis 1.175.0 höchstens zwei Bildpunkte je Planeinheit): ein Strich von einem Bildpunkt
  // bleibt so ein Bildpunkt und wird beim Verkleinern nicht blass
  let s = Math.max(1, image.naturalWidth / W);
  if (W * s * H * s > o.MAX_PIXELS) s = Math.max(1, Math.sqrt(o.MAX_PIXELS / (W * H)));
  const w = Math.round(W * s), h = Math.round(H * s);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, w, h);
  const rgba = ctx.getImageData(0, 0, w, h).data;
  canvas.width = 0; // Zeichenfläche gleich freigeben (iOS begrenzt den Speicher aller Zeichenflächen), die Bildpunkte liegen schon in rgba
  const data = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < data.length; i += 1, j += 4) data[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
  return { data, w, h, s };
}
