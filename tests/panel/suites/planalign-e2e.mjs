// 1.175.0 (Wunsch des Nutzers 2026-12-08): "Automatisch ausrichten" legt die Kanten einer Form an die Linien des Planbilds, auch an schräge Wände;
// eine Tür unterbricht die Linie nur kurz, eine grosse Öffnung oder ein Durchgang zieht nichts an. Teil 1 prüft den Rechenkern (planalign.js, ohne
// Browser) an nachgebauten Plänen, Teil 2 den Ablauf im Editor: Vorschlag gestrichelt, "Übernehmen" (ein Rückgängig-Schritt) und "Verwerfen".
import { check, done, launch, open } from "../lib.mjs";
import { alignShape, sidesOf, ALIGN } from "../../../custom_components/alarmageddon/panel/planalign.js";

const W = 1000, H = 800;
const J = JSON.stringify;

// ----- Teil 1: Rechenkern -----
function canvas(s, fill) {
  const w = W * s, h = H * s;
  const data = new Uint8Array(w * h).fill(fill);
  const poly = (pts, v) => {
    const ys = pts.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys) * s); y < Math.ceil(Math.max(...ys) * s); y += 1) {
      const yy = (y + 0.5) / s;
      const xs = [];
      for (let i = 0; i < pts.length; i += 1) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        if ((a[1] > yy) !== (b[1] > yy)) xs.push(a[0] + ((yy - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k] * s); x < Math.round(xs[k + 1] * s); x += 1) if (x >= 0 && x < w && y >= 0 && y < h) data[y * w + x] = v;
    }
  };
  const rect = (x0, y0, x1, y1, v) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], v);
  const noise = (amount) => {
    let r = 12345;
    for (let i = 0; i < data.length; i += 1) {
      r = (r * 1103515245 + 12345) & 0x7fffffff;
      data[i] = Math.max(0, Math.min(255, data[i] + ((r >> 16) % (2 * amount + 1)) - amount));
    }
  };
  return { img: { data, w, h, s }, poly, rect, noise };
}
// Plan mit dicken grauen Wänden auf hellem Boden, Türen, einer schrägen Wand und einem Möbelstück (wie ein gerenderter Grundriss)
function walls(s) {
  const c = canvas(s, 255);
  c.rect(100, 100, 900, 700, 130);
  c.rect(116, 116, 884, 684, 225);
  c.rect(480, 116, 492, 684, 130);
  c.rect(480, 300, 492, 380, 225); // Tür
  c.rect(116, 400, 480, 410, 130);
  c.rect(200, 400, 290, 410, 225); // Tür
  c.poly([[492, 500], [884, 380], [884, 392], [492, 512]], 130); // schräge Wand
  c.poly([[640, 455], [700, 437], [700, 449], [640, 467]], 225); // Tür in der Schrägen
  c.rect(540, 160, 700, 240, 200); // Möbel
  c.noise(6);
  return c.img;
}
// Strichzeichnung: dünne dunkle Striche, die Mittelwand mit einer grossen Öffnung (nur 42 % Strich)
function strokes(s) {
  const c = canvas(s, 250);
  c.rect(100, 99, 900, 101, 40);
  c.rect(100, 699, 900, 701, 40);
  c.rect(99, 100, 101, 700, 40);
  c.rect(899, 100, 901, 700, 40);
  c.rect(499, 100, 501, 700, 40);
  c.rect(499, 250, 501, 600, 250);
  c.rect(100, 399, 500, 401, 40);
  return c.img;
}
// Planbild mit Kantenglättung wie aus einem echten Bild: `nat` Bildpunkte je Planeinheit, gezeichnet vierfach feiner und gemittelt; Rechtecke
// [x0, y0, x1, y1, Helligkeit] in Planeinheiten
function smooth(nat, shapes, bg = 221) {
  const S = nat * 4, w = Math.round(W * S), h = Math.round(H * S);
  const hi = new Uint8Array(w * h).fill(bg);
  for (const [x0, y0, x1, y1, v] of shapes) for (let y = Math.round(y0 * S); y < Math.round(y1 * S); y += 1) for (let x = Math.round(x0 * S); x < Math.round(x1 * S); x += 1) hi[y * w + x] = v;
  const ow = Math.round(W * nat), oh = Math.round(H * nat), data = new Uint8Array(ow * oh);
  for (let y = 0; y < oh; y += 1) for (let x = 0; x < ow; x += 1) {
    let sum = 0;
    for (let yy = y * 4; yy < y * 4 + 4; yy += 1) for (let xx = x * 4; xx < x * 4 + 4; xx += 1) sum += hi[yy * w + xx];
    data[y * ow + x] = Math.round(sum / 16);
  }
  return { data, w: ow, h: oh, s: nat };
}
// Wie auf dem Bild des Nutzers (2026-12-08, Zone "Treppe"): heller Grund, dünne hellgraue Striche von einem Bildpunkt, rechts eine dicke Wand
const stairs = (nat, line = 175) => smooth(nat, [
  [0, 104 - 0.5 / nat, 530, 104 + 0.5 / nat, line], [135 - 0.5 / nat, 104, 135 + 0.5 / nat, 288, line], [135, 288 - 0.5 / nat, 505, 288 + 0.5 / nat, line],
  [530, 0, 555, 285, 128], [505, 285, 640, 285 + 1 / nat, line], [280, 430, 525, 430 + 1 / nat, line],
]);
const near = (got, want, tol = 1) => Array.isArray(got) && got.length === want.length && got.every((p, i) => Math.abs(p[0] - want[i][0]) <= tol && Math.abs(p[1] - want[i][1]) <= tol);
const area = (pts) => Math.abs(pts.reduce((sum, p, i) => sum + p[0] * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * p[1], 0)) / 2;

for (const s of [1, 2]) {
  const tag = `Kern/${s}x`;
  const A = walls(s);
  let r = alignShape(A, [[122, 110], [470, 110], [470, 393], [122, 393]], W, H);
  check(`${tag}: Raum 5 bis 10 daneben gezeichnet: liegt danach genau an den Innenseiten der Wände (Türen stören nicht)`, r.found === 4 && near(r.pts, [[116, 116], [480, 116], [480, 400], [116, 400]], 0), J(r));
  r = alignShape(A, [[500, 122], [876, 122], [876, 385], [500, 490]], W, H);
  check(`${tag}: schräge Wand, zu flach gezeichnet: die Kante folgt der Schrägen (mit Tür darin)`, r.found === 4 && near(r.pts, [[492, 116], [884, 116], [884, 380], [492, 500]]), J(r));
  r = alignShape(A, [[497, 520], [880, 400], [880, 678], [497, 678]], W, H);
  check(`${tag}: Raum unter der Schrägen: ihre untere Seite`, near(r.pts, [[492, 512], [884, 392], [884, 684], [492, 684]]), J(r));
  r = alignShape(A, [[124, 110], [470, 122], [476, 393], [118, 405]], W, H);
  check(`${tag}: stark verdreht gezeichnet: wieder ein genaues Rechteck`, near(r.pts, [[116, 116], [480, 116], [480, 400], [116, 400]], 0), J(r));
  r = alignShape(A, [[116, 116], [480, 116], [480, 400], [116, 400]], W, H);
  check(`${tag}: schon ausgerichtet: Linien gefunden, kein Vorschlag`, r.pts === null && r.found === 4 && r.moved === 0, J(r));
  r = alignShape(A, [[180, 280], [400, 280], [400, 370], [180, 370]], W, H);
  check(`${tag}: mitten im Raum, keine Linie in der Nähe: nichts gefunden, nichts bewegt`, r.pts === null && r.found === 0, J(r));
  r = alignShape(A, [[122, 122], [474, 122], [474, 250], [300, 250], [300, 392], [122, 392]], W, H);
  check(`${tag}: L-Form: die Kanten im offenen Raum bleiben genau, wo sie sind`, r.pts && J(r.pts.slice(2, 5)) === J([[480, 250], [300, 250], [300, 392]]) && J(r.pts[0]) === J([116, 116]), J(r));
  r = alignShape(A, [[560, 150], [690, 150], [690, 250], [560, 250]], W, H);
  check(`${tag}: ein Möbelstück mit schwachem Kontrast zieht keine Form an`, r.pts === null || r.found === 0, J(r));
  const B = strokes(s);
  r = alignShape(B, [[106, 94], [493, 94], [493, 406], [106, 406]], W, H);
  check(`${tag}: Strichzeichnung: die Kanten gehen in die Mitte der Striche; die Kante an der Wand mit grosser Öffnung (42 %) bleibt`, r.found === 3 && near(r.pts, [[100, 100], [493, 100], [493, 400], [100, 400]], 0), J(r));
  // Zufällige Formen: das Ergebnis ist immer eine saubere Form, und keine Ecke springt weit
  let seed = 7, bad = "";
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let k = 0; k < 150 && !bad; k += 1) {
    const cx = 150 + rnd() * 700, cy = 150 + rnd() * 500, n = 3 + Math.floor(rnd() * 5);
    const pts = Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI + rnd() * 0.5; const d = 60 + rnd() * 160; return [Math.round(Math.max(0, Math.min(W, cx + Math.cos(a) * d))), Math.round(Math.max(0, Math.min(H, cy + Math.sin(a) * d)))]; });
    const res = alignShape(A, pts, W, H);
    if (!res.pts) continue;
    const far = res.pts.some((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]) > 2.5 * ALIGN.RADIUS + 1.5);
    const out = res.pts.some((p) => !Number.isInteger(p[0]) || !Number.isInteger(p[1]) || p[0] < 0 || p[1] < 0 || p[0] > W || p[1] > H);
    if (res.pts.length !== n || far || out || area(res.pts) < 1) bad = J({ pts, got: res.pts });
  }
  check(`${tag}: 150 zufällige Formen: immer ganze Koordinaten auf dem Plan, gleich viele Ecken, keine springt weiter als ${2.5 * ALIGN.RADIUS} Einheiten`, !bad, bad);
}
// 1.176.0: dünne helle Striche (bis 1.175.0 lag ein Strich von einem Bildpunkt oft zwischen zwei Messpunkten) und freie Formen mit Punkten auf einer Seite
for (const nat of [2.4, 1.2, 1]) {
  const r = alignShape(stairs(nat), [[130, 104], [530, 104], [530, 278], [130, 270]], W, H);
  check(`Kern/${nat} Bildpunkte je Einheit: dünne helle Striche wie auf dem Bild des Nutzers: alle vier Kanten liegen danach genau auf Strich und Wand, auch die schief gezeichnete untere`,
    r.found === 4 && near(r.pts, [[135, 104], [530, 104], [530, 288], [135, 288]], 0), J(r));
}
for (const s of [1, 2]) {
  const A = walls(s);
  let r = alignShape(A, [[122, 110], [300, 113], [470, 108], [474, 250], [468, 393], [300, 396], [122, 390]], W, H);
  check(`Kern/${s}x: freie Form mit Punkten mitten auf den Seiten: die Punkte rücken auf die Wand, die Ecken in die Ecken`,
    near(r.pts, [[116, 116], [300, 116], [480, 116], [480, 250], [480, 400], [300, 400], [116, 400]], 0), J(r));
  const top = [[122, 112], [150, 110], [180, 113], [210, 109], [240, 112], [270, 110], [300, 111], [330, 113], [360, 110], [390, 112], [420, 109], [470, 111]];
  r = alignShape(A, [...top, [470, 393], [122, 393]], W, H);
  check(`Kern/${s}x: freie Form mit vielen kurzen Stücken (je unter ${ALIGN.MIN_LEN} Einheiten) entlang einer Wand: die ganze Seite liegt danach an der Wand`,
    !!r.pts && r.pts.slice(0, 12).every((p) => p[1] === 116) && J(r.pts[0]) === J([116, 116]) && J(r.pts[11]) === J([480, 116]), J(r));
}
check("Kern: Seiten einer freien Form: Punkte auf einer Geraden gehören zu einer Seite, ein echter Knick (20 Grad) trennt", J(sidesOf([[0, 0], [100, 2], [200, 0], [200, 200], [0, 200]])) === J([[0, 2], [2, 1], [3, 1], [4, 1]])
  && sidesOf([[0, 0], [100, 0], [200, 35], [200, 200], [0, 200]]).every(([, c]) => c === 1), J([sidesOf([[0, 0], [100, 2], [200, 0], [200, 200], [0, 200]]), sidesOf([[0, 0], [100, 0], [200, 35], [200, 200], [0, 200]])]));
// 1.176.0 (Wunsch des Nutzers 2026-12-08: "können wir uns auch an anderen Zonen Linien orientieren?"): die Kanten anderer Formen sind Führungen
{
  const box = [[122, 110], [470, 110], [470, 393], [122, 393]];
  const edges = (pts) => pts.map((p, i) => [p, pts[(i + 1) % pts.length]]);
  let r = alignShape(null, box, W, H, ALIGN, edges([[116, 400], [480, 400], [480, 600], [116, 600]]));
  check("Kern: ohne Planbild, eine Zone darunter: die untere Kante legt sich genau an ihre Kante, der Rest bleibt",
    r.found === 1 && r.guided === 1 && J(r.pts) === J([[122, 110], [470, 110], [470, 400], [122, 400]]), J(r));
  r = alignShape(null, box, W, H, ALIGN, [[[100, 400], [300, 400]], [[300, 400], [500, 400]]]);
  check("Kern: zwei Zonen hintereinander auf derselben Geraden zählen zusammen (je allein unter 60 %)",
    r.found === 1 && J(r.pts?.[2]) === J([470, 400]) && J(r.pts?.[3]) === J([122, 400]), J(r));
  r = alignShape(null, box, W, H, ALIGN, [[[100, 400], [300, 400]]]);
  check("Kern: eine Kante, die nur ein Stück mitläuft (unter 60 %), zieht nichts", r.pts === null && r.found === 0, J(r));
  r = alignShape(null, box, W, H, ALIGN, [[[300, 380], [300, 420]], [[120, 380], [140, 420]]]);
  check("Kern: quer oder schräg liegende Kanten anderer Formen ziehen nichts", r.pts === null && r.found === 0, J(r));
  r = alignShape(null, [[122, 110], [470, 110], [470, 393], [122, 393]], W, H, ALIGN, edges([[116, 400], [480, 405], [480, 600], [116, 600]]));
  check("Kern: eine leicht schräge Kante einer anderen Zone wird genau übernommen (nie gerade gezogen)", J(r.pts?.slice(2)) === J([[470, 405], [122, 400]]), J(r));
  for (const s of [1, 2]) {
    const A = walls(s);
    r = alignShape(A, box, W, H, ALIGN, [[[116, 401], [480, 401]]]);
    check(`Kern/${s}x: Wand bei 400, Kante einer Zone bei 401: die Zone geht vor (höchstens ${ALIGN.GUIDE_PREFER} Einheiten weiter weg), die übrigen Kanten an die Wände`,
      J(r.pts) === J([[116, 116], [480, 116], [480, 401], [116, 401]]) && r.guided === 1, J(r));
    r = alignShape(A, box, W, H, ALIGN, [[[116, 404], [480, 404]]]);
    check(`Kern/${s}x: Kante einer Zone deutlich weiter weg als die Wand: die Wand gewinnt`, J(r.pts) === J([[116, 116], [480, 116], [480, 400], [116, 400]]) && r.guided === 0, J(r));
  }
}
// 1.176.0 (Bild des Nutzers 2026-12-08, Zone "Schlafzimmer": "erkennen, dass eine Linie nicht schön horizontal ist, und korrigieren"): fast gerade Kanten
// ohne Linie werden genau waagrecht oder senkrecht
for (const s of [1, 2]) {
  const A = walls(s);
  let r = alignShape(A, [[180, 280], [400, 284], [400, 370], [180, 370]], W, H);
  check(`Kern/${s}x: leicht schiefe Kante mitten im Raum (1 Grad, keine Linie): genau waagrecht durch ihre Mitte, der Rest bleibt`,
    r.found === 0 && r.straightened === 1 && J(r.pts) === J([[180, 282], [400, 282], [400, 370], [180, 370]]), J(r));
  r = alignShape(A, [[180, 280], [184, 370], [400, 370], [400, 280]], W, H);
  check(`Kern/${s}x: leicht schiefe senkrechte Kante: genau senkrecht`, r.straightened === 1 && J(r.pts?.slice(0, 2)) === J([[182, 280], [182, 370]]), J(r));
  r = alignShape(A, [[180, 280], [290, 282], [400, 284], [400, 370], [180, 370]], W, H);
  check(`Kern/${s}x: freie Form mit einem Punkt mitten auf der schiefen Seite: die ganze Seite wird gerade, der Punkt rückt darauf`,
    J(r.pts?.slice(0, 3)) === J([[180, 282], [290, 282], [400, 282]]), J(r));
  r = alignShape(A, [[180, 280], [400, 303], [400, 370], [180, 370]], W, H);
  check(`Kern/${s}x: eine Kante mit 6 Grad ist gewollt schräg: sie bleibt`, r.pts === null && r.straightened === 0, J(r));
  r = alignShape(A, [[124, 110], [470, 112], [470, 393], [122, 393]], W, H);
  check(`Kern/${s}x: eine Kante mit Linie folgt der Linie, nie zusätzlich gerade gerichtet`, r.found === 4 && r.straightened === 0 && J(r.pts) === J([[116, 116], [480, 116], [480, 400], [116, 400]]), J(r));
}
check("Kern: ohne Bild oder mit weniger als drei Ecken kein Vorschlag", alignShape(null, [[0, 0], [10, 0], [10, 10]], W, H).pts === null && alignShape(walls(1), [[0, 0], [10, 0]], W, H).pts === null);

// ----- Teil 2: Ablauf im Editor -----
const T = {
  de: { btn: "Auto-Ausrichten", short: "Ausrichten", ok: "Übernehmen", no: "Verwerfen", none: "Keine Linie", noImage: "weder ein Planbild noch andere Bereiche oder Zonen" },
  en: { btn: "Auto-align", short: "Align", ok: "Apply", no: "Discard", none: "No line", noImage: "neither a plan image nor other areas or zones" },
};
const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const t = T[lang];
    const s = await open(browser, { lang, query: "&plan=sample", ...(mobile ? { mobile: true } : { size: { width: 1400, height: 950 } }) });
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage .ag-pl-img')");
    await s.tap('[data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-stage .ag-pl-img')");
    const OFF = [[307, 47], [553, 46], [551, 292], [309, 294]];
    const setup = (pts) => s.ev(`const e=r.host.planEdit; const f=e.draft.floors.find((x)=>x.name==='Erdgeschoss'); e.floorId=f.id; const rm=f.rooms.find((x)=>x.name==='Küche');
      rm.pts=${J(pts)}; e.sel={kind:'room', id:rm.id, corner:null}; e.sideTab='rooms'; e.align=null; e.render(); return 1`);
    const st = () => s.ev(`const e=r.host.planEdit; const d=r.getElementById('ag-planedit'); const rm=e.floor().rooms.find((x)=>x.name==='Küche');
      return { pts: rm.pts, undo: e.undoStack.length, prev: d.querySelector('[data-pe-align]')?.getAttribute('points') || null, handles: d.querySelectorAll('[data-pe-frame], [data-pe-handle]').length,
        ok: d.querySelectorAll('[data-pe=align-ok]').length, bar: !!d.querySelector('.ag-pl-alignbar'), toast: r.querySelector('.ag-toast')?.textContent || '' }`);
    const press = async (sel) => { await s.ev(`r.querySelector('#ag-planedit ${sel}').click(); return 1`); await s.page.waitForTimeout(350); };
    await setup(OFF);
    await s.page.waitForTimeout(300);
    const btns = await s.ev("return [...r.querySelectorAll('#ag-planedit .ag-pl-acts > .ag-btn')].map((x) => { const b=x.getBoundingClientRect(); return { pe: x.dataset.pe, text: x.textContent.trim(), w: Math.round(b.width), y: Math.round(b.top), over: x.scrollWidth > x.clientWidth + 1, icon: !!x.querySelector('svg'), off: x.disabled }; })");
    check(`${tag}: vier gleich breite Knöpfe in zwei Zeilen, "${mobile ? t.short : t.btn}" mit Symbol an dritter Stelle, nichts abgeschnitten`, btns.length === 4 && btns[2].pe === "room-align" && btns[2].text === (mobile ? t.short : t.btn) && btns[2].icon && !btns[2].off
      && new Set(btns.map((x) => x.w)).size === 1 && btns[0].y === btns[1].y && btns[2].y === btns[3].y && btns[2].y > btns[0].y && btns.every((x) => !x.over), J(btns));
    // Vorschlag
    await press('[data-pe="room-align"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit [data-pe-align]')", 5000);
    let v = await st();
    const want = "300,44 560,44 560,300 300,300";
    check(`${tag}: Vorschlag gestrichelt an den Linien des Plans (oben die Innenseite der dicken Aussenwand), die Form selbst ist noch unverändert`, v.prev === want && J(v.pts) === J(OFF) && v.undo === 0, J(v));
    check(`${tag}: solange der Vorschlag steht: keine Griffe, "${t.ok}" und "${t.no}" genau einmal${mobile ? " (direkt unter dem Plan)" : " (in der Karte der Form)"}`, v.handles === 0 && v.ok === 1 && v.bar === mobile
      && await s.ev(`const b=[...r.querySelectorAll('#ag-planedit [data-pe=align-ok], #ag-planedit [data-pe=align-no]')]; const w=b.map((x)=>Math.round(x.getBoundingClientRect().width)); return b.length === 2 && w[0] === w[1] && b[0].textContent.trim() === ${J(t.ok)} && b[1].textContent.trim() === ${J(t.no)}`), J(v));
    if (mobile) check(`${tag}: der Plan mit dem Vorschlag und die beiden Knöpfe stehen im Bild`, await s.waitFor("const d=r.getElementById('ag-planedit'); const a=d.querySelector('[data-pe-stage]').getBoundingClientRect(); const b=d.querySelector('[data-pe=align-ok]').getBoundingClientRect(); return a.top >= 0 && b.bottom <= innerHeight", 3000));
    // Verwerfen
    await press('[data-pe="align-no"]');
    v = await st();
    check(`${tag}: "${t.no}": der Vorschlag ist weg, die Form unverändert, die Griffe wieder da`, v.prev === null && J(v.pts) === J(OFF) && v.undo === 0 && v.handles > 0, J(v));
    // Ein Griff auf die Fläche verwirft ebenfalls
    await press('[data-pe="room-align"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit [data-pe-align]')", 5000);
    await s.ev("const st=r.querySelector('#ag-planedit [data-pe-stage]'); st.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true, pointerId: 7, pointerType: 'mouse', button: 0, clientX: 5, clientY: 5 })); st.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, composed: true, pointerId: 7, pointerType: 'mouse' })); return 1");
    await s.page.waitForTimeout(300);
    v = await st();
    check(`${tag}: ein Griff auf die Fläche verwirft den Vorschlag, nichts ändert sich`, v.prev === null && J(v.pts) === J(OFF) && v.undo === 0, J(v));
    // Übernehmen und Rückgängig
    await press('[data-pe="room-align"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit [data-pe-align]')", 5000);
    await press('[data-pe="align-ok"]');
    v = await st();
    check(`${tag}: "${t.ok}": die Form liegt an den Linien, ein Rückgängig-Schritt`, J(v.pts) === J([[300, 44], [560, 44], [560, 300], [300, 300]]) && v.undo === 1 && v.prev === null, J(v));
    await press('[data-pe="undo"]');
    v = await st();
    check(`${tag}: Rückgängig stellt die gezeichnete Form wieder her`, J(v.pts) === J(OFF), J(v));
    // Keine Linie in der Nähe
    await setup([[360, 500], [660, 500], [660, 600], [360, 600]]);
    await press('[data-pe="room-align"]');
    check(`${tag}: mitten im leeren Raum: Meldung "${t.none} …", kein Vorschlag`, await s.waitFor(`return (r.querySelector('.ag-toast')?.textContent || '').includes(${J(t.none)}) && !r.querySelector('#ag-planedit [data-pe-align]')`, 5000));
    // Stockwerk ohne Planbild und ohne andere Form: gesperrt mit Grund
    await s.ev("const e=r.host.planEdit; const f=e.draft.floors.find((x)=>x.name==='Keller'); f.rooms=f.rooms.slice(0, 1); e.floorId=f.id; e.sel={kind:'room', id:f.rooms[0].id, corner:null}; e.sideTab='rooms'; e.align=null; e.render(); return 1");
    await s.page.waitForTimeout(300);
    check(`${tag}: Stockwerk ohne Planbild und ohne andere Form: der Knopf ist gesperrt und nennt den Grund`, await s.ev(`const b=r.querySelector('#ag-planedit [data-pe="room-align"]'); return !!b && b.disabled && b.getAttribute('title').includes(${J(t.noImage)})`));
    // 1.176.0: ohne Planbild, aber mit einer anderen Zone: die Kante legt sich an die Kante der anderen Zone, nichts sonst ändert sich
    await s.ev(`const e=r.host.planEdit; const f=e.floor(); const a=JSON.parse(JSON.stringify(f.rooms[0])); a.id='zz_a'; a.name='Zone A'; delete a.area; a.pts=[[100,100],[300,100],[300,300],[100,300]]; a.sensors=[]; delete a.out;
      const b=JSON.parse(JSON.stringify(a)); b.id='zz_b'; b.name='Zone B'; b.pts=[[100,306],[300,306],[300,450],[100,450]]; f.rooms=[a,b]; e.sel={kind:'room', id:'zz_b', corner:null}; e.align=null; e.render(); return 1`);
    await s.page.waitForTimeout(300);
    check(`${tag}: ohne Planbild, mit einer anderen Zone: der Knopf ist frei`, await s.ev(`const b=r.querySelector('#ag-planedit [data-pe="room-align"]'); return !!b && !b.disabled`));
    await press('[data-pe="room-align"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit [data-pe-align]')", 5000);
    await press(mobile ? '.ag-pl-alignbar [data-pe="align-ok"]' : '[data-pe="align-ok"]');
    const zb = await s.ev("return r.host.planEdit.floor().rooms.find((x)=>x.id==='zz_b').pts");
    check(`${tag}: übernommen: die obere Kante von Zone B liegt genau auf der unteren Kante von Zone A, die übrigen bleiben`, J(zb) === J([[100, 300], [300, 300], [300, 450], [100, 450]]), J(zb));
    check(`${tag}: keine Fehler in der Konsole`, !s.errors.length, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
