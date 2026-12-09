// 1.161.0 (Wunsch des Nutzers 2026-12-06): bei geschlossenem Schloss wechselt ein kräftiges waagrechtes Wischen über den Plan das Stockwerk
// (nach links: das nächste der Leiste, nach rechts: das vorige, kein Umlauf). Seit 1.162.0 (Entscheid des Nutzers nach dem Mockup plan-wischen-v1:
// Variante A, Zeitlimit 0,8 s und "Schwung zählt" an; seit 1.187.0 leichter: 25 % ohne Zeitlimit, Schwung ab 10 %): nach einer toten Zone geht der Plan mit dem Finger mit, das Nachbarstockwerk schiebt sich
// herein, die Kapsel der Leiste wandert mit, das Ziel leuchtet ab der Schwelle; beim Loslassen federt alles hinüber oder zurück. Nicht zu sensibel:
// kurze, langsame, schräge und senkrechte Bewegungen wechseln nie, ebenso nie mit der Maus, mit zwei Fingern, bei offenem Schloss oder im Editor.
// Ein Tipp auf einen Sensor öffnet weiter das Mini-Fenster. Je Sprache, Computer und Handy (Fingergesten als Pointer-Ereignisse).
import { check, done, launch, open, PORT } from "../lib.mjs";

const J = JSON.stringify;
const browser = await launch();
// Geste über dem Plan: Aufsetzen auf der Fläche, Bewegen und Loslassen am Fenster wie im Browser. dx, dy in Anteilen der Breite; ms = Dauer;
// keep = nicht loslassen (Zwischenzustand prüfen); danach wartet die Feder aus (settle)
const gesture = (s, { dx, dy = 0, ms = 120, type = "touch", id = 11, sel = ".ag-pl-card [data-pv-view]", cancel = false, keep = false }) => s.ev(`
  const f=r.querySelector(${J(sel)}); const b=f.getBoundingClientRect(); const x0=b.left+b.width*0.6, y0=b.top+b.height*0.5;
  const W=${dx} * b.width, H=${dy} * b.width;
  const o=(x, y) => ({ bubbles: true, composed: true, pointerId: ${id}, pointerType: ${J(type)}, isPrimary: true, button: 0, clientX: x, clientY: y });
  f.dispatchEvent(new PointerEvent('pointerdown', o(x0, y0)));
  window.__g = { o, x0, y0, W, H };
  return new Promise((res) => {
    const steps = 8; let i = 0;
    const step = () => {
      i += 1;
      window.dispatchEvent(new PointerEvent('pointermove', o(x0 + W * i / steps, y0 + H * i / steps)));
      if (i < steps) return setTimeout(step, ${Math.max(1, Math.round((ms || 0) / 8))});
      if (!${keep}) window.dispatchEvent(new PointerEvent(${cancel ? "'pointercancel'" : "'pointerup'"}, o(x0 + W, y0 + H)));
      res(1);
    };
    setTimeout(step, ${Math.max(1, Math.round((ms || 0) / 8))});
  });`);
const release = (s) => s.ev("const g=window.__g; window.dispatchEvent(new PointerEvent('pointerup', g.o(g.x0 + g.W, g.y0 + g.H))); return 1");
const settled = (s) => s.waitFor("return !r.host.plan._swOn() && !r.querySelector('.ag-pl-card .ag-pl-swpane') && !r.querySelector('.ag-pl-card [data-seg-hold]')", 4000);

for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const s = await open(browser, mobile ? { mobile: true, lang, query: "&plan=sample" } : { lang, query: "&plan=sample", size: { width: 1400, height: 950 } });
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
    const floors = await s.ev("return r.host.plan.floors.map((f) => f.id)");
    const cur = () => s.ev("return r.host.plan.current().id");
    const swipe = async (o) => { await gesture(s, o); await settled(s); };
    await s.ev(`r.host.plan.pickFloor(${J(floors[0])}); r.host._renderList(); return 1`);
    check(`${tag}: Beispielplan mit mindestens drei Stockwerken, Schloss zu`, floors.length >= 3 && (await s.ev("return r.host.plan.unlocked === false")), J(floors));
    check(`${tag}: bei geschlossenem Schloss gehört der waagrechte Finger dem Plan, senkrecht scrollt die Seite (touch-action)`, await s.ev("return getComputedStyle(r.querySelector('.ag-pl-card [data-pv-view]')).touchAction === 'pan-y pinch-zoom'"));

    // ----- Tote Zone: die ersten Pixel bewegen nichts -----
    await gesture(s, { dx: -6 / 900, keep: true });
    check(`${tag}: in der toten Zone bewegt sich der Plan nicht`, await s.ev("return (r.host.plan._swPos || 0) === 0"), await s.ev("return r.host.plan._swPos"));
    await release(s);
    await settled(s);

    // ----- Mitten in der Geste: der Plan geht mit, das nächste Stockwerk schiebt sich herein, die Kapsel wandert, das Ziel leuchtet -----
    // Vorher steht die Kapsel still beim gewählten Stockwerk (nach pickFloor fährt sie rund 0,46 s dorthin; mitten in der Fahrt gemessen wäre der Vergleich Zufall)
    await s.waitFor("const p=r.querySelector('.ag-pl-card .ag-pl-strip > .ag-pill'); return !p || p.getAnimations().length === 0", 3000);
    const pill0 = await s.ev("const p=r.querySelector('.ag-pl-card .ag-pl-strip > .ag-pill'); return p ? new DOMMatrixReadOnly(getComputedStyle(p).transform).m41 : null");
    const lefts = await s.ev(`const b=(id) => r.querySelector('.ag-pl-card .ag-pl-strip > button[data-id="' + id + '"]')?.offsetLeft; return [b(${J(floors[0])}), b(${J(floors[1])})]`);
    await gesture(s, { dx: -0.4, keep: true });
    const mid = await s.ev(`const f=r.querySelector('.ag-pl-card [data-pv-view]'); const panes=[...f.querySelectorAll(':scope > .ag-pl-swpane')]; const fb=f.getBoundingClientRect();
      const nx=panes.find((p) => p.dataset.swd === '1'); const cu=panes.find((p) => p.dataset.swd === '0'); const p=r.querySelector('.ag-pl-card .ag-pl-strip > .ag-pill');
      return { swiping: f.classList.contains('swiping'), panes: panes.length, curLeft: Math.round(cu.getBoundingClientRect().left - fb.left), nextLeft: nx ? Math.round(nx.getBoundingClientRect().left - fb.left) : null, w: Math.round(fb.width),
        hold: !!r.querySelector('.ag-pl-card .ag-pl-strip[data-seg-hold]'), pill: p ? new DOMMatrixReadOnly(getComputedStyle(p).transform).m41 : null, armed: r.querySelector('.ag-pl-card .ag-pl-strip > button.armed')?.dataset.id || '' }`);
    check(`${tag}: mitten in der Geste: das gewählte Stockwerk geht nach links mit, das nächste ist am rechten Rand zu sehen`, mid.swiping && mid.panes === 2 && mid.curLeft < -mid.w * 0.15 && mid.nextLeft !== null && mid.nextLeft > 0 && mid.nextLeft < mid.w, J(mid));
    if (!mobile || pill0 !== null) check(`${tag}: die Kapsel der Leiste wandert mit (gehalten vom Plan), das Ziel leuchtet ab der Schwelle`, mid.hold && Math.abs(pill0 - lefts[0]) < 1 && mid.pill > lefts[0] + 5 && mid.pill < lefts[1] - 5 && mid.armed === floors[1], J({ ...mid, pill0, lefts }));
    // Seit 1.188.1 (Bildschirmaufnahme des Nutzers 2026-12-09: Reste des anderen Plans, Sprung der Höhe): jede Fläche ist abgeschnitten und gerundet,
    // auch die des gewählten Stockwerks, und der Rahmen gleitet in der Höhe vom einen Stockwerk zum anderen
    const hs = await s.ev(`const hOf=(id) => r.host.plan.floors.find((f) => f.id === id).h || 750; const f=r.querySelector('.ag-pl-card [data-pv-view]');
      const fits=[...f.querySelectorAll(':scope > .ag-pl-swpane')].map((p) => p.firstElementChild);
      return { a: hOf(${J(floors[0])}), b: hOf(${J(floors[1])}), w: f.getBoundingClientRect().width, h: f.getBoundingClientRect().height,
        r: (f.getBoundingClientRect().height / f.getBoundingClientRect().width) * 1000, clipped: fits.length === 2 && fits.every((x) => x && x.classList.contains('ag-pl-swfit') && getComputedStyle(x).overflow === 'hidden' && parseFloat(getComputedStyle(x).borderTopLeftRadius) > 0) }`);
    check(`${tag}: mitten in der Geste ist jede Fläche abgeschnitten und gerundet, auch die des gewählten Stockwerks (nichts ragt in den Platz des Nachbarn)`, hs.clipped, J(hs));
    // Gemessen als Seitenverhältnis (Höhe je 1000 Breite): am Computer folgt der Rahmen der sichtbaren Höhe und ändert die Breite, am Handy die Höhe
    const hA = hs.a, hB = hs.b;
    check(`${tag}: Beispiel mit verschieden hohen Stockwerken; mitten in der Geste liegt das Seitenverhältnis des Rahmens zwischen beiden`, Math.abs(hA - hB) > 20 && hs.r < Math.max(hA, hB) - 2 && hs.r > Math.min(hA, hB) + 2, J(hs));
    // Seit 1.188.2 (Meldung des Nutzers 2026-12-09: "noch immer nicht schön sauber"): das Bild des Nachbarn ist schon geladen, wenn es hereinkommt
    // (vorab geholt), und übersteht jedes Neuzeichnen als dasselbe Element (nie ein neues <img>, das kurz leer bleibt)
    const pre = await s.ev(`const im=r.querySelector('.ag-pl-card [data-pv-view] .ag-pl-swpane[data-swd="1"] img.ag-pl-img'); if (im) im.__keep = 1; return { has: !!im, ok: !!im && im.complete && im.naturalWidth > 0 }`);
    check(`${tag}: mitten in der Geste ist das Planbild des nächsten Stockwerks schon geladen (vorab geholt)`, pre.has && pre.ok, J(pre));
    await s.ev("r.host._renderList(); return 1");
    check(`${tag}: ein Neuzeichnen mitten in der Geste behält das Planbild als dasselbe Element`, await s.ev(`const im=r.querySelector('.ag-pl-card [data-pv-view] .ag-pl-swpane[data-swd="1"] img.ag-pl-img'); return !!im && im.__keep === 1`));
    await s.ev(`const f=() => r.querySelector('.ag-pl-card [data-pv-view]'); window.__hs=[]; const tick=() => { const x=f(); if (x) { const b=x.getBoundingClientRect(); window.__hs.push((b.height / b.width) * 1000); } if (window.__hs.length < 400) window.__hsRaf=requestAnimationFrame(tick); }; tick(); return 1`);
    await release(s);
    check(`${tag}: losgelassen über der Schwelle: nächstes Stockwerk der Leiste`, (await cur()) === floors[1], await cur());
    check(`${tag}: danach federt es aus und die Ansicht zeichnet wieder nur das Stockwerk selbst`, await settled(s));
    const glide = await s.ev(`cancelAnimationFrame(window.__hsRaf); const h=window.__hs; let step=0; for (let i=1;i<h.length;i++) step=Math.max(step, Math.abs(h[i]-h[i-1]));
      return { step, n: h.length, last: h.at(-1), mid: h.filter((x) => x > ${Math.min(hA, hB)} + 2 && x < ${Math.max(hA, hB)} - 2).length }`);
    check(`${tag}: nach Wechsel und Ausfedern ist das Planbild noch dasselbe Element (kein Neuladen, kein leerer Moment)`, await s.ev("const im=r.querySelector('.ag-pl-card [data-pv-view] img.ag-pl-img'); return !!im && im.__keep === 1"));
    check(`${tag}: beim Ausfedern gleitet das Seitenverhältnis des Rahmens zum neuen Stockwerk, ohne Sprung, und endet genau dort`, glide.step < Math.abs(hA - hB) * 0.4 && glide.mid >= 3 && Math.abs(glide.last - hB) < 3, J({ ...glide, hA, hB }));
    check(`${tag}: die Kapsel steht danach beim neuen Stockwerk`, await s.ev(`const p=r.querySelector('.ag-pl-card .ag-pl-strip > .ag-pill'); const b=r.querySelector('.ag-pl-card .ag-pl-strip > button[data-id=${J(floors[1])}]'); return !p || Math.abs(new DOMMatrixReadOnly(getComputedStyle(p).transform).m41 - b.offsetLeft) < 2`));
    await swipe({ dx: 0.45 });
    check(`${tag}: kräftig nach rechts gewischt: zurück zum vorigen`, (await cur()) === floors[0], await cur());
    await gesture(s, { dx: 0.45, keep: true });
    check(`${tag}: am ersten Stockwerk nach rechts: der Plan gibt nur wenig nach (Gummiband)`, await s.ev("return r.host.plan._swPos > 0 && r.host.plan._swPos <= 0.121"), await s.ev("return r.host.plan._swPos"));
    await release(s);
    await settled(s);
    check(`${tag}: … und bleibt (kein Umlauf)`, (await cur()) === floors[0], await cur());

    // ----- Nicht zu sensibel -----
    await swipe({ dx: -0.15, ms: 500 });
    check(`${tag}: kurzes, ruhiges Wischen (15 % der Breite) wechselt nicht, federt zurück`, (await cur()) === floors[0], await cur());
    await swipe({ dx: -0.07, ms: 40 });
    check(`${tag}: ganz kurzes schnelles Wischen (7 %) wechselt nicht`, (await cur()) === floors[0], await cur());
    await swipe({ dx: -0.45, dy: 0.45 });
    check(`${tag}: schräges Wischen (wie Scrollen) wechselt nicht`, (await cur()) === floors[0], await cur());
    await swipe({ dx: -0.1, dy: 0.6 });
    check(`${tag}: senkrechtes Wischen wechselt nicht`, (await cur()) === floors[0], await cur());
    await swipe({ dx: -0.45, cancel: true });
    check(`${tag}: abgebrochene Geste (der Browser scrollt) wechselt nicht`, (await cur()) === floors[0], await cur());
    // Seit 1.187.0 (Meldung des Nutzers 2026-12-09: "etwas zu anstrengend") ohne Zeitlimit: ruhiges Mitziehen über die Schwelle wechselt, darunter nie
    await swipe({ dx: -0.2, ms: 1300 });
    check(`${tag}: langsames Schieben unter der Schwelle (20 %) wechselt nicht`, (await cur()) === floors[0], await cur());
    await swipe({ dx: -0.3, ms: 1300 });
    check(`${tag}: ruhiges Mitziehen über die Schwelle (30 %, 1,3 s) wechselt (seit 1.187.0)`, (await cur()) === floors[1], await cur());
    await swipe({ dx: 0.3, ms: 1300 });
    check(`${tag}: … und ebenso zurück`, (await cur()) === floors[0], await cur());
    await swipe({ dx: -0.45, type: "mouse" });
    check(`${tag}: mit der Maus gezogen wechselt nicht`, (await cur()) === floors[0] && (await s.ev("return !r.querySelector('.ag-pl-card .ag-pl-swpane')")), await cur());
    // Zwei Finger: der zweite setzt auf, bevor der erste loslässt
    await gesture(s, { dx: -0.2, id: 22, keep: true });
    await s.ev("const f=r.querySelector('.ag-pl-card [data-pv-view]'); const b=f.getBoundingClientRect(); f.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true,pointerId:21,pointerType:'touch',clientX:b.left+b.width*0.3,clientY:b.top+b.height*0.3})); return 1");
    await s.ev("const g=window.__g; for (let i=1;i<=4;i++) window.dispatchEvent(new PointerEvent('pointermove', g.o(g.x0 + g.W - i * 40, g.y0))); window.dispatchEvent(new PointerEvent('pointerup', g.o(g.x0 + g.W - 200, g.y0))); window.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:21,pointerType:'touch',clientX:0,clientY:0})); return 1");
    await settled(s);
    check(`${tag}: mit zwei Fingern wechselt nichts`, (await cur()) === floors[0], await cur());

    // ----- Schwung: ein schnelles, kürzeres Wischen (ab 10 %, seit 1.187.0; vorher 18 %) wechselt -----
    await swipe({ dx: -0.15, ms: 60, id: 23 });
    check(`${tag}: schnelles Wischen mit Schwung (15 % in 60 ms) wechselt`, (await cur()) === floors[1], await cur());
    await swipe({ dx: 0.15, ms: 60, id: 24 });
    check(`${tag}: … und zurück`, (await cur()) === floors[0], await cur());

    // ----- Bis ans Ende, kein Umlauf -----
    for (let i = 1; i < floors.length; i++) await swipe({ dx: -0.45, id: 30 + i });
    await swipe({ dx: -0.45, id: 40 });
    check(`${tag}: am letzten Stockwerk nach links: bleibt (kein Umlauf)`, (await cur()) === floors.at(-1), await cur());
    // 1.163.0 (Meldung des Nutzers 2026-12-06: am letzten Stockwerk mit Schwung weiter gewischt, verschwand der Plan): die Feder läuft nie weiter
    // hinaus als das Gummiband, auch nicht bei schnellem Schwung und nicht bei einem abgebrochenen Finger (iOS meldet dann x = 0)
    const watchPos = () => s.ev("window.__swMax = 0; const p=r.host.plan; const f=() => { window.__swMax = Math.max(window.__swMax, Math.abs(p._swPos || 0)); if (p._swOn()) requestAnimationFrame(f); }; requestAnimationFrame(f); return 1");
    for (const [how, end] of [["Schwung", "const g=window.__g; window.dispatchEvent(new PointerEvent('pointerup', g.o(g.x0 + g.W, g.y0))); return 1"],
      ["abgebrochener Finger", "const g=window.__g; window.dispatchEvent(new PointerEvent('pointercancel', g.o(0, 0))); return 1"]]) {
      await gesture(s, { dx: -0.3, ms: 40, id: 45, keep: true });
      await watchPos();
      await s.ev(end);
      await settled(s);
      const max = await s.ev("return window.__swMax");
      check(`${tag}: am letzten Stockwerk weiter gewischt (${how}): der Plan bleibt im Bild (höchstens das Gummiband) und das Stockwerk bleibt`, max <= 0.121 && (await cur()) === floors.at(-1)
        && await s.ev("const f=r.querySelector('.ag-pl-card [data-pv-view]').getBoundingClientRect(); const g=r.querySelector('.ag-pl-card .ag-pl-stage').getBoundingClientRect(); return Math.abs(g.left - f.left) < 2"), J({ max, cur: await cur() }));
    }
    // Zweimal schnell hintereinander: die zweite Geste beginnt, während die erste noch federt
    await s.ev(`r.host.plan.pickFloor(${J(floors[0])}); r.host._renderList(); return 1`);
    await gesture(s, { dx: -0.45, id: 41 });
    await swipe({ dx: -0.45, id: 42 });
    check(`${tag}: zweimal schnell hintereinander gewischt: zwei Stockwerke weiter, nichts bleibt hängen`, (await cur()) === floors[2], await cur());

    // ----- Ein Tipp auf einen Sensor öffnet weiter das Mini-Fenster -----
    await s.ev(`r.host.plan.pickFloor(${J(floors[0])}); r.host._renderList(); return 1`);
    await s.page.waitForTimeout(400);
    const mark = await s.ev("return r.querySelector('.ag-pl-card [data-pv=\"mark\"]')?.dataset.entity || ''");
    await s.tap(`.ag-pl-card [data-pv="mark"][data-entity="${mark}"]`);
    check(`${tag}: ein Tipp auf einen Sensor öffnet das Mini-Fenster (das Wischen stört es nicht)`, !!mark && await s.waitFor("return !!r.querySelector('.ag-pl-tip')"), mark);
    await s.ev("r.host.plan.tip = null; r.host._renderList(); return 1");

    // ----- Offenes Schloss: Wischen verschiebt den Plan, wechselt nie das Stockwerk -----
    await s.tap('.ag-pl-card [data-pv="lock"]');
    await s.waitFor("return r.host.plan.unlocked === true");
    await swipe({ dx: -0.45, id: 50 });
    check(`${tag}: bei offenem Schloss wechselt Wischen nicht das Stockwerk`, (await cur()) === floors[0], await cur());
    await s.tap('.ag-pl-card [data-pv="lock"]');
    await s.waitFor("return r.host.plan.unlocked === false");

    // ----- Editor: kein Wischen zwischen Stockwerken -----
    await s.tap('.ag-pl-card [data-pv="edit"]');
    await s.waitFor("return r.getElementById('ag-planedit')?.open && !!r.querySelector('#ag-planedit .ag-pl-stage')");
    const edFloor = await s.ev("return r.host.planEdit.floorId");
    await gesture(s, { dx: -0.45, id: 60, sel: "#ag-planedit .ag-pl-stage" });
    check(`${tag}: im Editor wechselt Wischen nie das Stockwerk`, (await s.ev("return r.host.planEdit.floorId")) === edFloor && (await cur()) === floors[0], J([edFloor, await s.ev("return r.host.planEdit.floorId")]));

    check(`${tag}: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}

// ----- Karte fürs Dashboard (1.171.0, Wunsch des Nutzers 2026-12-07: "genauso wie im Panel") -----
// Dieselbe Geste über denselben PlanUi; seit 1.171.0 trägt die Leiste der Stockwerke auch dort die Kapsel (seg.js, derselbe Baustein wie im Panel):
// sie wandert beim Wischen mit, steht danach beim neuen Stockwerk und lässt sich mit dem Finger greifen. Nachbau eines Dashboards (?dash=plancard).
const CARD = 'document.querySelector("alarmageddon-plan-card")';
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}/Karte`;
    const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1400, height: 950 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto(`http://127.0.0.1:${PORT}/ha-sim.html?lang=${lang}&plan=sample&dash=plancard`);
    await page.waitForFunction(() => window.__ready, null, { timeout: 10000 });
    // Dieselben Hilfen wie oben, aber im Schatten der Karte (r) und mit der Karte als host
    const s = {
      ev: (code) => page.evaluate(new Function(`const c=${CARD}; const r=c.shadowRoot; ${code}`)),
      waitFor: (code, timeout = 5000) => page.waitForFunction(new Function(`const c=${CARD}; const r=c.shadowRoot; if (!c || !r) return false; ${code}`), null, { timeout }).then(() => true, () => false),
    };
    await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')", 8000);
    const floors = await s.ev("return c.plan.floors.map((f) => f.id)");
    const cur = () => s.ev("return c.plan.current().id");
    await s.ev(`c.plan.pickFloor(${J(floors[0])}); c._renderList(); return 1`);
    await s.waitFor("const p=r.querySelector('.ag-pl-card .ag-pl-strip > .ag-pill'); return !!p && p.getAnimations().length === 0", 3000);
    const pillAt = (id) => s.ev(`const p=r.querySelector('.ag-pl-card .ag-pl-strip > .ag-pill'); const b=r.querySelector('.ag-pl-card .ag-pl-strip > button[data-id=' + JSON.stringify(${J(id)}) + ']'); return p && b ? Math.round(new DOMMatrixReadOnly(getComputedStyle(p).transform).m41 - b.offsetLeft) : null`);
    check(`${tag}: die Leiste der Stockwerke trägt die Kapsel beim gewählten Stockwerk (wie im Panel)`, (await pillAt(floors[0])) === 0, String(await pillAt(floors[0])));
    const lefts = await s.ev(`const b=(id) => r.querySelector('.ag-pl-card .ag-pl-strip > button[data-id="' + id + '"]')?.offsetLeft; return [b(${J(floors[0])}), b(${J(floors[1])})]`);
    await gesture(s, { dx: -0.4, keep: true, id: 70 });
    const mid = await s.ev("const p=r.querySelector('.ag-pl-card .ag-pl-strip > .ag-pill'); return { panes: r.querySelectorAll('.ag-pl-card [data-pv-view] > .ag-pl-swpane').length, hold: !!r.querySelector('.ag-pl-card .ag-pl-strip[data-seg-hold]'), pill: p ? new DOMMatrixReadOnly(getComputedStyle(p).transform).m41 : null, armed: r.querySelector('.ag-pl-card .ag-pl-strip > button.armed')?.dataset.id || '' }");
    check(`${tag}: mitten im Wischen: das nächste Stockwerk schiebt sich herein, die Kapsel wandert mit, das Ziel leuchtet`,
      mid.panes >= 2 && mid.hold && mid.pill > lefts[0] + 5 && mid.pill < lefts[1] - 5 && mid.armed === floors[1], J({ mid, lefts }));
    await release(s);
    await s.waitFor("return !c.plan._swOn() && !r.querySelector('.ag-pl-card .ag-pl-swpane') && !r.querySelector('.ag-pl-card [data-seg-hold]')", 4000);
    check(`${tag}: losgelassen: nächstes Stockwerk, die Kapsel steht bei ihm`, (await cur()) === floors[1] && (await s.waitFor(`const p=r.querySelector('.ag-pl-card .ag-pl-strip > .ag-pill'); const b=r.querySelector('.ag-pl-card .ag-pl-strip > button[data-id=${J(floors[1])}]'); return !!p && !!b && Math.abs(new DOMMatrixReadOnly(getComputedStyle(p).transform).m41 - b.offsetLeft) < 1`, 3000)), String(await pillAt(floors[1])));

    // Kapsel greifen: den gewählten Reiter mit dem Finger zum nächsten ziehen und loslassen wählt ihn (dieselbe Geste wie im Panel)
    const grabbed = await s.ev(`const bar=r.querySelector('.ag-pl-card .ag-pl-strip'); const on=bar.querySelector(':scope > button.on'); const to=bar.querySelector(':scope > button[data-id=' + JSON.stringify(${J(floors[2])}) + ']');
      const a=on.getBoundingClientRect(), z=to.getBoundingClientRect(); const y=a.top + a.height / 2;
      const o=(x) => ({ bubbles: true, composed: true, pointerId: 71, pointerType: 'touch', isPrimary: true, button: 0, clientX: x, clientY: y });
      on.dispatchEvent(new PointerEvent('pointerdown', o(a.left + a.width / 2)));
      return new Promise((res) => { let i=0; const step=() => { i++; const x=a.left + a.width / 2 + (z.left + z.width / 2 - a.left - a.width / 2) * i / 8; window.dispatchEvent(new PointerEvent('pointermove', o(x)));
        if (i < 8) return setTimeout(step, 16); const near=bar.querySelector(':scope > button.ag-seg-near')?.dataset.id || ''; window.dispatchEvent(new PointerEvent('pointerup', o(x))); res(near); }; setTimeout(step, 16); });`);
    check(`${tag}: die Kapsel lässt sich greifen und zum nächsten Stockwerk ziehen, Loslassen wählt es`, grabbed === floors[2] && (await s.waitFor(`return c.plan.current().id === ${J(floors[2])}`, 3000)), J({ grabbed, cur: await cur() }));
    // Die Karte kommt und geht mit ihrer Seite: danach hört der Baustein auf und beginnt beim Wiederkommen neu (nie doppelt)
    const again = await s.ev("const parent=c.parentNode, next=c.nextSibling; parent.removeChild(c); parent.insertBefore(c, next); return new Promise((res) => setTimeout(() => res({ pills: r.querySelectorAll('.ag-pl-card .ag-pl-strip > .ag-pill').length }), 400))");
    check(`${tag}: entfernt und wieder eingesetzt: genau eine Kapsel, keine Fehler`, again.pills === 1 && errors.length === 0, J({ again, errors }));
    await ctx.close();
  }
}
await browser.close();
done();
