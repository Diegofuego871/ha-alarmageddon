// 2.19.0 (Wunsch des Nutzers 2026-12-15, "wie man es von Windows kennt"): Fenster am Computer mit der Maus am Titel verschieben und an Rändern und
// Ecken in der Grösse ändern (windows.js). Standardgrösse beim Öffnen, nach dem Schliessen wieder Standard, nichts gemerkt; nie am Handy, nie mit
// dem Finger; nie über den Bildschirmrand, nie kleiner als MIN. Teil 1 prüft die Geometrie ohne Browser, Teil 2 echte Mausgesten im Nachbau.
import { check, done, launch, open } from "../lib.mjs";
import { edgeAt, moved, resized, MIN, MARGIN, EDGE } from "../../../custom_components/alarmageddon/panel/windows.js";

const J = JSON.stringify;

// ----- Teil 1: Geometrie -----
{
  const r = { left: 100, top: 100, right: 500, bottom: 400, width: 400, height: 300 };
  check("Kern: Rand und Ecke unter dem Zeiger", edgeAt(r, 300, 101) === "n" && edgeAt(r, 499, 250) === "e" && edgeAt(r, 102, 398) === "sw" && edgeAt(r, 498, 102) === "ne" && edgeAt(r, 300, 250) === "" && edgeAt(r, 300, 100 - EDGE - 1) === "");
  const s = { left: 100, top: 100, width: 400, height: 300 };
  check("Kern: Verschieben folgt dem Zeiger", J(moved(s, 50, -20, 1200, 800)) === J({ left: 150, top: 80, width: 400, height: 300 }));
  check("Kern: Verschieben nie über den Bildschirmrand", J(moved(s, -500, 900, 1200, 800)) === J({ left: MARGIN, top: 800 - MARGIN - 300, width: 400, height: 300 }));
  check("Kern: Ecke unten rechts ziehen vergrössert", J(resized(s, "se", 100, 50, 1200, 800)) === J({ left: 100, top: 100, width: 500, height: 350 }));
  check("Kern: Ecke oben links ziehen verschiebt die Kante, die gegenüber bleibt", J(resized(s, "nw", -40, -30, 1200, 800)) === J({ left: 60, top: 70, width: 440, height: 330 }));
  check("Kern: nie kleiner als MIN", J(resized(s, "se", -900, -900, 1200, 800)) === J({ left: 100, top: 100, width: MIN.w, height: MIN.h }) && resized(s, "nw", 900, 900, 1200, 800).width === MIN.w);
  check("Kern: nie über den rechten und unteren Rand", resized(s, "se", 5000, 5000, 1200, 800).width === 1200 - MARGIN - 100 && resized(s, "se", 5000, 5000, 1200, 800).height === 800 - MARGIN - 100);
  check("Kern: nie über den linken und oberen Rand", resized(s, "nw", -5000, -5000, 1200, 800).left === MARGIN && resized(s, "nw", -5000, -5000, 1200, 800).top === MARGIN);
}

// ----- Teil 2: im Nachbau -----
const browser = await launch();
const rect = (s, id) => s.ev(`const q = r.getElementById('${id}').getBoundingClientRect(); return { left: Math.round(q.left), top: Math.round(q.top), width: Math.round(q.width), height: Math.round(q.height) }`);
const drag = async (s, from, to) => {
  await s.page.mouse.move(from[0], from[1]);
  await s.page.mouse.down();
  await s.page.mouse.move(from[0] + (to[0] - from[0]) / 2, from[1] + (to[1] - from[1]) / 2, { steps: 4 });
  await s.page.mouse.move(to[0], to[1], { steps: 4 });
  await s.page.mouse.up();
};

for (const lang of ["de", "en"]) {
  // Computer: Fenster "Ansicht" (klein) und "Plan bearbeiten" (so breit wie der Inhalt)
  const s = await open(browser, { lang, query: "&plan=sample", size: { width: 1400, height: 900 } });
  await s.waitFor("return !!r.host._system()", 15000);
  await s.tap('[data-list="view"]');
  await s.waitFor("return r.getElementById('ag-view').open");
  const a = await rect(s, "ag-view");
  const title = await s.ev("const q = r.querySelector('#ag-view h3.ag-ttl').getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]");
  await drag(s, title, [title[0] - 120, title[1] - 60]);
  const b = await rect(s, "ag-view");
  const bx = moved(a, -120, -60, 1400, 900); // das Fenster kann schon am oberen Rand liegen: dann hält MARGIN es
  check(`${lang}: am Titel ziehen verschiebt das Fenster um die Strecke der Maus (begrenzt vom Rand)`, Math.abs(b.left - bx.left) <= 2 && Math.abs(b.top - bx.top) <= 2 && b.width === a.width && b.height === a.height, J([a, b, bx]));
  check(`${lang}: über dem Titel zeigt der Zeiger "Verschieben"`, await s.ev("return r.getElementById('ag-view').style.cursor") === "move");
  // Ecke unten rechts: grösser
  await drag(s, [b.left + b.width - 2, b.top + b.height - 2], [b.left + b.width + 150, b.top + b.height + 100]);
  const c = await rect(s, "ag-view");
  const cx = resized(b, "se", 152, 102, 1400, 900);
  check(`${lang}: an der Ecke unten rechts ziehen vergrössert (begrenzt vom Rand)`, Math.abs(c.width - cx.width) <= 3 && Math.abs(c.height - cx.height) <= 3 && c.left === b.left && c.top === b.top, J([b, c, cx]));
  // Linker Rand nach innen: schmaler, rechte Kante bleibt
  await drag(s, [c.left + 2, c.top + c.height / 2], [c.left + 60, c.top + c.height / 2]);
  const d = await rect(s, "ag-view");
  check(`${lang}: am linken Rand ziehen macht schmaler, die rechte Kante bleibt`, Math.abs(d.left - (c.left + 58)) <= 3 && Math.abs(d.left + d.width - (c.left + c.width)) <= 2, J([c, d]));
  // Kleiner als MIN geht nicht
  await drag(s, [d.left + d.width - 2, d.top + d.height - 2], [d.left + 10, d.top + 10]);
  const e = await rect(s, "ag-view");
  check(`${lang}: nie kleiner als ${MIN.w} × ${MIN.h}`, e.width >= MIN.w - 1 && e.height >= MIN.h - 1, J(e));
  // Über den Rand hinaus geht nicht
  const t2 = await s.ev("const q = r.querySelector('#ag-view h3.ag-ttl').getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]");
  await drag(s, t2, [t2[0] + 3000, t2[1] + 3000]);
  const f = await rect(s, "ag-view");
  check(`${lang}: nie über den Bildschirmrand`, f.left + f.width <= 1400 - MARGIN + 1 && f.top + f.height <= 900 - MARGIN + 1, J(f));
  // Ein Klick auf einen Knopf im Titelbereich bleibt ein Klick (kein Ziehen): der X-Knopf schliesst
  await s.ev("r.getElementById('ag-view').close(); return 1");
  await s.waitFor("return !r.getElementById('ag-view').open");
  await s.tap('[data-list="view"]');
  await s.waitFor("return r.getElementById('ag-view').open");
  const g = await rect(s, "ag-view");
  check(`${lang}: nach dem Schliessen öffnet das Fenster wieder in der Standardgrösse und -lage`, Math.abs(g.left - a.left) <= 2 && Math.abs(g.top - a.top) <= 2 && Math.abs(g.width - a.width) <= 2 && Math.abs(g.height - a.height) <= 2, J([a, g]));
  check(`${lang}: nichts gemerkt`, await s.ev("return Object.keys(localStorage).filter((k) => /win|dialog|fenster/i.test(k)).length") === 0);
  // Grosses Fenster: "Plan bearbeiten" folgt dem Inhalt; nach dem Verschieben hält die Automatik still, nach dem Schliessen gilt sie wieder
  await s.ev("r.getElementById('ag-view').close(); return 1");
  await s.tap('[data-list-layout="plan"]');
  await s.waitFor("return !!r.querySelector('[data-pv=\"edit\"]')", 8000);
  await s.tap('[data-pv="edit"]');
  await s.waitFor("return r.getElementById('ag-planedit').open && !!r.querySelector('#ag-planedit .ag-pl-stage')", 8000);
  const p0 = await rect(s, "ag-planedit");
  const pt = await s.ev("const q = r.querySelector('#ag-planedit h3.ag-ttl').getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]");
  await drag(s, pt, [pt[0] + 40, pt[1] + 30]);
  const p1 = await rect(s, "ag-planedit");
  const px = moved(p0, 40, 30, 1400, 900); // es füllt fast den Bildschirm: der Rand begrenzt
  check(`${lang}: "Plan bearbeiten" lässt sich verschieben (begrenzt vom Rand)`, Math.abs(p1.left - px.left) <= 2 && Math.abs(p1.top - px.top) <= 2 && (p1.left !== p0.left || p1.top !== p0.top), J([p0, p1, px]));
  await s.page.setViewportSize({ width: 1300, height: 900 });
  await s.page.waitForTimeout(300);
  const p2 = await rect(s, "ag-planedit");
  check(`${lang}: nach einer Grössenänderung des Fensters bleibt das verschobene Fenster, wo es war (die Automatik lässt es)`, Math.abs(p2.left - p1.left) <= 2 && Math.abs(p2.width - p1.width) <= 2, J([p1, p2]));
  await s.ev("r.getElementById('ag-planedit').close(); return 1");
  await s.waitFor("return !r.getElementById('ag-planedit').open");
  await s.tap('[data-pv="edit"]');
  await s.waitFor("return r.getElementById('ag-planedit').open && !!r.querySelector('#ag-planedit .ag-pl-stage')", 8000);
  const p3 = await rect(s, "ag-planedit");
  const inner = await s.ev("const c = r.host._content.getBoundingClientRect(); const cs = getComputedStyle(r.host._content); return Math.round(c.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight))");
  check(`${lang}: wieder geöffnet ist "Plan bearbeiten" wieder so breit wie der Inhalt`, Math.abs(p3.width - Math.min(inner, 1300 - 32)) <= 2, J([p3, inner]));
  // "3D-Modell bearbeiten": die Karte zeichnet nach ihrer Grösse; nach dem Ziehen eines Randes stimmt sie sofort (Meldung des Nutzers 2026-12-15: verzerrt,
  // bis man scrollte oder zoomte). Pixelgrösse der Zeichenfläche = angezeigte Grösse × devicePixelRatio
  await s.ev("r.getElementById('ag-planedit').close(); return 1");
  await s.waitFor("return !r.getElementById('ag-planedit').open");
  const s3 = await open(browser, { lang, query: "&plan=sample&plan3d=1", size: { width: 1400, height: 950 } });
  await s3.waitFor("return !!r.querySelector('[data-list-layout=\"plan\"]')", 15000);
  await s3.tap('[data-list-layout="plan"]');
  await s3.waitFor("return !!r.querySelector('[data-pv=\"edit\"]')", 8000);
  await s3.tap('[data-pv="edit"]');
  await s3.waitFor("return r.getElementById('ag-planedit').open && !!r.querySelector('[data-pe=\"side-tab\"][data-tab=\"image\"]')", 8000);
  await s3.tap('[data-pe="side-tab"][data-tab="image"]');
  await s3.waitFor("return !!r.querySelector('[data-pe=\"m3-open\"]')", 8000);
  await s3.tap('[data-pe="m3-open"]');
  await s3.waitFor("return !!r.querySelector('#ag-pl3d[open] canvas.ag-p3-map') && r.host.plan3dEdit.geoState()==='ready'", 20000);
  const q0 = await rect(s3, "ag-pl3d");
  await drag(s3, [q0.left + q0.width - 2, q0.top + q0.height - 2], [q0.left + q0.width - 260, q0.top + q0.height - 160]);
  await s3.page.waitForTimeout(250);
  const q1 = await rect(s3, "ag-pl3d");
  const cv = await s3.ev("const c = r.querySelector('#ag-pl3d canvas.ag-p3-map'); const b = c.getBoundingClientRect(); const d = Math.min(2, devicePixelRatio || 1); return { w: c.width, h: c.height, cw: Math.round(b.width * d), ch: Math.round(b.height * d) }");
  check(`${lang}: "3D-Modell bearbeiten" kleiner gezogen: die Karte zeichnet sofort in ihrer neuen Grösse (nicht verzerrt)`, q1.width < q0.width - 200 && Math.abs(cv.w - cv.cw) <= 2 && Math.abs(cv.h - cv.ch) <= 2, J([q0, q1, cv]));
  check(`${lang}: keine Fehler der Seite (3D)`, s3.errors.length === 0, s3.errors.join(" | "));
  await s3.ctx.close();
  check(`${lang}: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();

  // Fenster, deren Titel keine Symbolkachel von iconTitle ist (Meldung des Nutzers 2026-12-15: Schritt-Editor der Aktionen, Fenster einer Meldung): auch
  // dort greift der Titel
  const s4 = await open(browser, { lang, tab: "config", size: { width: 1400, height: 900 } });
  await s4.waitFor("return !!r.host._system()", 15000);
  await s4.tap('[data-sub="actions"]');
  await s4.waitFor("return r.querySelectorAll('.ag-wf-step').length === 5", 8000);
  await s4.tap('.ag-wf-step[data-index="2"] [data-wf="edit"]');
  await s4.waitFor("return r.getElementById('ag-step').open && !!r.querySelector('#ag-step .ag-sys-top h3')", 8000);
  const e0 = await rect(s4, "ag-step");
  const et = await s4.ev("const q = r.querySelector('#ag-step .ag-sys-top h3').getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]");
  await drag(s4, et, [et[0] + 90, et[1] + 70]);
  const e1 = await rect(s4, "ag-step");
  const ex = moved(e0, 90, 70, 1400, 900);
  check(`${lang}: der Schritt-Editor der Aktionen lässt sich am Titel verschieben`, Math.abs(e1.left - ex.left) <= 2 && Math.abs(e1.top - ex.top) <= 2, J([e0, e1, ex]));
  check(`${lang}: dabei wird kein Text des Titels markiert`, await s4.ev("return String(r.getSelection ? r.getSelection() : document.getSelection()).trim() === ''"));
  await s4.ev("r.getElementById('ag-step').close(); return 1");
  await s4.tap('[data-sub="notify"]');
  await s4.waitFor("return !!r.querySelector('.ag-ntk[data-ntk=\"battery_low\"]:not([data-mode]) [data-nt=\"edit\"]')", 8000);
  await s4.tap('.ag-ntk[data-ntk="battery_low"]:not([data-mode]) [data-nt="edit"]');
  await s4.waitFor("return r.getElementById('ag-ntkind').open && !!r.querySelector('#ag-ntkind .ag-sys-top h3')", 8000);
  const n0 = await rect(s4, "ag-ntkind");
  const nt = await s4.ev("const q = r.querySelector('#ag-ntkind .ag-sys-top h3').getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]");
  await drag(s4, nt, [nt[0] - 70, nt[1] + 50]);
  const n1 = await rect(s4, "ag-ntkind");
  const nx = moved(n0, -70, 50, 1400, 900);
  check(`${lang}: das Fenster einer Meldung lässt sich am Titel verschieben`, Math.abs(n1.left - nx.left) <= 2 && Math.abs(n1.top - nx.top) <= 2, J([n0, n1, nx]));
  await drag(s4, [n1.left + 2, n1.top + n1.height / 2], [n1.left - 120, n1.top + n1.height / 2]);
  const n2 = await rect(s4, "ag-ntkind");
  check(`${lang}: und am linken Rand breiter ziehen`, n2.width > n1.width + 100 && Math.abs(n2.left + n2.width - (n1.left + n1.width)) <= 2, J([n1, n2]));
  check(`${lang}: keine Fehler der Seite (Editoren)`, s4.errors.length === 0, s4.errors.join(" | "));
  await s4.ctx.close();
  // Protokoll eines HealthCheck-Dienstes (Meldung des Nutzers 2026-12-15): Kopf .ag-sv-head greift, die Knöpfe darin bleiben Knöpfe
  const s5 = await open(browser, { lang, tab: "config", prefs: { sub: "system" }, query: "&hc=sample", size: { width: 1400, height: 900 } });
  await s5.waitFor("return !!r.querySelector('.ag-hcsum [data-hc=\"open\"]')", 15000);
  await s5.tap('.ag-hcsum [data-hc="open"]');
  await s5.waitFor("return r.getElementById('ag-hclist').open && !!r.querySelector('#ag-hclist [data-hc=\"log\"]')", 8000);
  await s5.tap('#ag-hclist [data-hc="log"]');
  await s5.waitFor("return r.getElementById('ag-hclog').open && !!r.querySelector('#ag-hclog .ag-sv-head')", 8000);
  const h0 = await rect(s5, "ag-hclog");
  const ht = await s5.ev("const q = r.querySelector('#ag-hclog .ag-sv-head .ag-sv-ttl').getBoundingClientRect(); return [q.left + 10, q.bottom - 4]");
  await drag(s5, ht, [ht[0] + 60, ht[1] + 40]);
  const h1 = await rect(s5, "ag-hclog");
  const hx = moved(h0, 60, 40, 1400, 900);
  check(`${lang}: das Protokoll eines HealthCheck-Dienstes lässt sich am Kopf verschieben`, Math.abs(h1.left - hx.left) <= 2 && Math.abs(h1.top - hx.top) <= 2, J([h0, h1, hx]));
  const pen = await s5.ev("const b = r.querySelector('#ag-hclog .ag-hl-acts [data-sv=\"edit\"]'); const q = b.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]");
  await s5.page.mouse.click(pen[0], pen[1]);
  check(`${lang}: ein Knopf im Kopf bleibt ein Knopf (der Stift öffnet das Formular)`, await s5.waitFor("return r.getElementById('ag-hcform').open", 5000));
  check(`${lang}: keine Fehler der Seite (Protokoll)`, s5.errors.length === 0, s5.errors.join(" | "));
  await s5.ctx.close();

  // Handy: nichts davon, auch nicht mit der Maus
  const m = await open(browser, { mobile: true, lang });
  await m.waitFor("return !!r.host._system()", 15000);
  await m.tap('[data-list="view"]');
  await m.waitFor("return r.getElementById('ag-view').open");
  const m0 = await rect(m, "ag-view");
  const mt = await m.ev("const q = r.querySelector('#ag-view h3.ag-ttl').getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]");
  await m.ev(`const d = r.getElementById('ag-view'); const h = r.querySelector('#ag-view h3.ag-ttl'); const o = (x, y, t) => ({ bubbles: true, composed: true, pointerId: 7, pointerType: t, isPrimary: true, button: 0, clientX: x, clientY: y });
    for (const t of ['touch', 'mouse']) { h.dispatchEvent(new PointerEvent('pointerdown', o(${mt[0]}, ${mt[1]}, t))); window.dispatchEvent(new PointerEvent('pointermove', o(${mt[0]} + 80, ${mt[1]} + 80, t))); window.dispatchEvent(new PointerEvent('pointerup', o(${mt[0]} + 80, ${mt[1]} + 80, t))); } return 1`);
  const m1 = await rect(m, "ag-view");
  check(`${lang}/Handy: das Fenster bleibt Vollbild, weder Finger noch Maus verschieben es`, J(m0) === J(m1) && m1.width >= 389, J([m0, m1]));
  check(`${lang}/Handy: keine Fehler der Seite`, m.errors.length === 0, m.errors.join(" | "));
  await m.ctx.close();
}
await browser.close();
done();
