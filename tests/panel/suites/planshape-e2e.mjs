// 1.166.0 (Wunsch und Entscheide des Nutzers 2026-12-06, Mockups werkzeuge-plan-v1 bis -v4): drei Werkzeuge "Verschieben", "Platzieren", "Zeichnen";
// eine zweite Leiste nur, wenn sie gebraucht wird, linksbündig und mit Abstand unter der Hauptleiste (am Computer eingerückt unter dem Werkzeug):
// beim Zeichnen die Form, bei einer gewählten Form die Art, sie zu bearbeiten, beides "Rechteck" oder "Freie Form". Im Rechteck zieht man am Rahmen
// um die ganze Form (auch eine freie Form wird so grösser oder kleiner, alle Kanten bleiben parallel). Seit 1.169.0 (Wunsch des Nutzers 2026-12-07) beginnt
// jede gewählte Form als Rechteck, egal wie sie gezeichnet wurde; "Freie Form" gilt nur, solange sie gewählt bleibt.
// Je Sprache, Computer und Handy.
import { check, done, launch, open } from "../lib.mjs";

const T = {
  de: { tools: ["Verschieben", "Platzieren", "Zeichnen"], rect: "Rechteck", free: "Freie Form" },
  en: { tools: ["Move", "Place", "Draw"], rect: "Rectangle", free: "Freeform" },
};
const J = JSON.stringify;
const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const t = T[lang];
    const s = await open(browser, mobile ? { mobile, lang, query: "&plan=sample" } : { lang, query: "&plan=sample", size: { width: 1400, height: 950 } });
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
    await s.tap('[data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-stage')");
    const subs = () => s.ev("return [...r.querySelectorAll('#ag-planedit .ag-pl-subbar > button, #ag-planedit .ag-pl-railsub > button')].map((b) => b.textContent.trim() + (b.classList.contains('on') ? '*' : ''))");

    const main = await s.ev(`return [...r.querySelectorAll('#ag-planedit ${mobile ? ".ag-pl-tools" : ".ag-pl-rail"} > [data-pe=tool]')].map((b) => b.textContent.trim())`);
    check(`${tag}: drei Werkzeuge "${t.tools.join('", "')}"`, J(main) === J(t.tools), J(main));
    check(`${tag}: ohne gewählte Form keine zweite Leiste`, (await subs()).length === 0, J(await subs()));

    // Zeichnen: zweite Leiste mit der Form, "Rechteck" vorgewählt
    await s.tap('#ag-planedit [data-pe="tool"][data-tool="draw"]');
    await s.waitFor("return r.host.planEdit.tool === 'rect'");
    check(`${tag}: "Zeichnen" zeigt "${t.rect}" (gewählt) und "${t.free}"`, J(await subs()) === J([`${t.rect}*`, t.free]), J(await subs()));
    if (mobile) {
      const g = await s.ev("const a=r.querySelector('#ag-planedit .ag-pl-tools').getBoundingClientRect(); const b=r.querySelector('#ag-planedit .ag-pl-subbar').getBoundingClientRect(); return { left: Math.round(b.left - a.left), gap: Math.round(b.top - a.bottom), narrower: b.width < a.width - 40 }");
      check(`${tag}: die zweite Leiste steht linksbündig unter der Hauptleiste, mit Abstand (berührt sie nicht)`, g.left === 0 && g.gap >= 6 && g.narrower, J(g));
    } else {
      check(`${tag}: am Computer stehen die Formen eingerückt direkt unter "Zeichnen"`, await s.ev("const z=r.querySelector('#ag-planedit .ag-pl-rail > [data-tool=draw]'); return z.nextElementSibling?.classList.contains('ag-pl-railsub') && z.nextElementSibling.querySelectorAll('[data-tool=rect], [data-tool=poly]').length === 2"));
    }
    await s.tap('#ag-planedit [data-pe="tool"][data-tool="poly"]');
    await s.tap('#ag-planedit [data-pe="tool"][data-tool="select"]');
    check(`${tag}: "Verschieben" ohne gewählte Form: die zweite Leiste ist wieder weg`, (await subs()).length === 0);
    await s.tap('#ag-planedit [data-pe="tool"][data-tool="draw"]');
    check(`${tag}: "Zeichnen" merkt die zuletzt gewählte Form ("${t.free}")`, await s.waitFor("return r.host.planEdit.tool === 'poly'") && J(await subs()) === J([t.rect, `${t.free}*`]), J(await subs()));
    await s.tap('#ag-planedit [data-pe="tool"][data-tool="select"]');

    // Jede Form öffnet als Rechteck (Rahmen, acht Griffe), auch eine freie Form; "Freie Form" zeigt Ecken und Plus
    const pick = (id) => s.ev(`const p=r.host.planEdit; p.sel={ kind: 'room', id: '${id}', corner: null }; p.render(); return 1`);
    const handles = () => s.ev("return { frame: r.querySelectorAll('#ag-planedit [data-pe-frame]').length, corners: r.querySelectorAll('#ag-planedit [data-pe-handle]').length, mids: r.querySelectorAll('#ag-planedit [data-pe-mid]').length, box: !!r.querySelector('#ag-planedit .ag-pl-frame') }");
    await pick("rm_aaaaaaaa0024");
    let h = await handles();
    check(`${tag}: im Rechteck spricht der Hinweis von Griffen, nie von Ecken`, await s.ev(`const n=r.querySelector('#ag-planedit .ag-pl-note')?.textContent || ''; return n.includes(${J(lang === "de" ? "Kein Griff gewählt" : "No handle selected")}) && !n.includes(${J(lang === "de" ? "Ecke" : "corner")})`));
    check(`${tag}: "Bad" (gerades Viereck) öffnet als Rechteck: gestrichelter Rahmen, acht Griffe, keine einzelnen Ecken`, h.frame === 8 && h.corners === 0 && h.mids === 0 && h.box && J(await subs()) === J([`${t.rect}*`, t.free]), J({ h, subs: await subs() }));
    await pick("rm_aaaaaaaa0023");
    h = await handles();
    check(`${tag}: "Wohnzimmer" (freie Form mit sechs Ecken) öffnet ebenfalls als Rechteck (seit 1.169.0)`, h.frame === 8 && h.corners === 0 && h.mids === 0 && J(await subs()) === J([`${t.rect}*`, t.free]), J({ h, subs: await subs() }));
    await s.tap('#ag-planedit [data-pe="shape-mode"][data-v="free"]');
    h = await handles();
    check(`${tag}: "${t.free}" zeigt Ecken und ein Plus je Kante`, h.frame === 0 && h.corners === 6 && h.mids === 6 && J(await subs()) === J([t.rect, `${t.free}*`]), J({ h, subs: await subs() }));
    // 1.168.1 (Meldung des Nutzers 2026-12-07): das Plus war ein Schriftzeichen und sass je nach Schrift neben der Mitte; es ist gezeichnet und mittig
    const plus = await s.ev("return [...r.querySelectorAll('#ag-planedit [data-pe-mid]')].map((e) => { const c=getComputedStyle(e, '::before'); return { content: c.content, w: c.width, h: c.height, ml: c.marginLeft, mr: c.marginRight, mt: c.marginTop, mb: c.marginBottom, grad: (c.backgroundImage.match(/linear-gradient/g) || []).length }; })");
    check(`${tag}: das Plus zwischen zwei Ecken ist gezeichnet (kein Schriftzeichen) und sitzt genau in der Mitte des Kreises`, plus.length === 6 && plus.every((p) => p.content === '""' && p.grad === 2 && p.w === p.h && p.ml === p.mr && p.mt === p.mb && parseFloat(p.ml) > 0 && parseFloat(p.mt) > 0), J(plus[0]));

    // "Freie Form" gilt nur, solange die Form gewählt bleibt: eine andere Form und die Rückkehr beginnen wieder als Rechteck
    await pick("rm_aaaaaaaa0024");
    check(`${tag}: eine andere Form beginnt wieder als Rechteck`, (await handles()).frame === 8);
    await pick("rm_aaaaaaaa0023");
    check(`${tag}: zurück zum "Wohnzimmer": wieder als Rechteck, "${t.free}" ist nicht gemerkt`, (await handles()).frame === 8 && J(await subs()) === J([`${t.rect}*`, t.free]), J(await subs()));
    await s.tap('#ag-planedit [data-pe="shape-mode"][data-v="free"]');
    check(`${tag}: ein Klick auf die Fläche neben der Form, dann wieder die Form: Rechteck`, (await handles()).corners === 6 && await s.ev("const p=r.host.planEdit; p.sel=null; p.render(); p.sel={ kind: 'room', id: 'rm_aaaaaaaa0023', corner: null }; p.render(); return r.querySelectorAll('#ag-planedit [data-pe-frame]').length === 8"));
    await s.tap('#ag-planedit [data-pe="shape-mode"][data-v="free"]');

    // Umschalten auf "Rechteck" und am Rahmen ziehen: die ganze freie Form wird kleiner, alle Kanten bleiben parallel
    await s.tap('#ag-planedit [data-pe="shape-mode"][data-v="rect"]');
    h = await handles();
    check(`${tag}: "${t.rect}" zeigt auch bei der freien Form den Rahmen mit acht Griffen`, h.frame === 8 && h.corners === 0, J(h));
    const before = await s.ev("return JSON.parse(JSON.stringify(r.host.planEdit.floor().rooms.find((x) => x.id === 'rm_aaaaaaaa0023')))");
    const pos = await s.ev("const e=r.querySelector('#ag-planedit [data-pe-frame=\"4\"]'); e.scrollIntoView({ block: 'center' }); const b=e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]");
    const o = await s.page.evaluate(() => { const f = document.getElementById("panel-frame").getBoundingClientRect(); return [f.left, f.top]; });
    await s.page.mouse.move(o[0] + pos[0], o[1] + pos[1]);
    await s.page.mouse.down();
    await s.page.mouse.move(o[0] + pos[0] - 40, o[1] + pos[1] - 30, { steps: 8 });
    await s.page.mouse.up();
    await s.page.waitForTimeout(300);
    const after = await s.ev("return JSON.parse(JSON.stringify(r.host.planEdit.floor().rooms.find((x) => x.id === 'rm_aaaaaaaa0023')))");
    const [kx, ky] = [(after.pts[1][0] - 560) / (before.pts[1][0] - 560), (after.pts[2][1] - 40) / (before.pts[2][1] - 40)];
    const parallel = before.pts.every(([x, y], i) => Math.abs(after.pts[i][0] - (560 + (x - 560) * kx)) <= 1 && Math.abs(after.pts[i][1] - (40 + (y - 40) * ky)) <= 1);
    check(`${tag}: Griff unten rechts: die Ecke oben links bleibt, die ganze Form wird kleiner, alle Punkte im selben Verhältnis (Kanten parallel)`,
      after.pts.length === 6 && J(after.pts[0]) === J([560, 40]) && kx < 0.97 && ky < 0.97 && parallel, J({ before: before.pts, after: after.pts, kx, ky }));
    check(`${tag}: Umschalten speichert nichts an der Form (sie bleibt eine freie Form ohne Angabe)`, after.shape === undefined, J(after));
    await s.tap('#ag-planedit [data-pe=undo]');
    check(`${tag}: Rückgängig holt die alte Grösse zurück`, (await s.ev("return JSON.stringify(r.host.planEdit.floor().rooms.find((x) => x.id === 'rm_aaaaaaaa0023').pts)")) === J(before.pts));
    await s.tap('#ag-planedit [data-pe="shape-mode"][data-v="free"]');
    h = await handles();
    check(`${tag}: zurück auf "${t.free}": wieder Ecken und Plus`, h.frame === 0 && h.corners === 6 && h.mids === 6, J(h));

    // "Platzieren" holt rechts den Reiter "Sensoren" nach vorn (seit 1.168.1, Wunsch des Nutzers 2026-12-07): dort liegt die Ablage
    const sideTab = () => s.ev("return r.querySelector('#ag-planedit [data-pe=side-tab].on')?.dataset.tab || ''");
    check(`${tag}: mit gewählter Form steht rechts "Bereiche & Zonen"`, (await sideTab()) === "rooms", await sideTab());
    await s.tap('#ag-planedit [data-pe="tool"][data-tool="sensor"]');
    check(`${tag}: "${t.tools[1]}" holt den Reiter "Sensoren" mit der Ablage nach vorn, die Form ist nicht mehr gewählt`, (await sideTab()) === "sensors" && await s.ev("return r.host.planEdit.sel === null && !!r.querySelector('#ag-planedit [data-pe=tray], #ag-planedit .ag-pl-trayrows')"), await sideTab());
    await s.tap('#ag-planedit [data-pe="side-tab"][data-tab="rooms"]');
    await s.tap('#ag-planedit [data-pe="tool"][data-tool="sensor"]');
    check(`${tag}: auch wenn "${t.tools[1]}" schon gewählt ist, führt ein erneuter Tipp zu "Sensoren"`, (await sideTab()) === "sensors", await sideTab());
    await s.tap('#ag-planedit [data-pe="tool"][data-tool="select"]');

    // Neue Formen merken, wie sie gezeichnet wurden ("rect" oder "free"; "Neu zeichnen" beginnt damit), öffnen beim Bearbeiten aber als Rechteck
    const fresh = await s.ev(`const p=r.host.planEdit; const out={};
      for (const [rect, pts] of [[true, null], [false, [[120, 520], [260, 500], [300, 640], [140, 660]]]]) {
        p.drawing = rect ? { rect: true, pts: [], a: [100, 480], cur: [280, 620] } : { rect: false, pts, a: null, cur: null };
        p.finishDrawing(); p.roomOk();
        const room=p.floor().rooms[p.floor().rooms.length - 1]; out[rect ? 'rect' : 'free'] = { shape: room.shape, id: room.id };
      }
      return out`);
    check(`${tag}: neue Formen merken die Art: Rechteck "rect", freie Form "free"`, fresh.rect?.shape === "rect" && fresh.free?.shape === "free", J(fresh));
    await pick(fresh.free.id);
    check(`${tag}: auch eine neue freie Form öffnet als Rechteck (seit 1.169.0)`, (await handles()).frame === 8 && (await handles()).corners === 0);
    await s.tap(`#ag-planedit .ag-pl-box [data-pe="room-redraw"][data-id="${fresh.free.id}"]`);
    check(`${tag}: "Neu zeichnen" beginnt bei ihr weiter mit der freien Form`, (await s.ev("return r.host.planEdit.tool")) === "poly", await s.ev("return r.host.planEdit.tool"));
    await s.tap('#ag-planedit [data-pe="draw-cancel"]');
    await pick(fresh.free.id);
    if (!mobile && lang === "de") {
      await s.ev("r.host.planEdit.save(); return 1");
      await s.page.waitForTimeout(800);
      const srv = await s.sim("const f=window.__planGet().floors.find((x) => x.rooms.some((y) => y.shape)); return f ? f.rooms.filter((y) => y.shape).map((y) => y.shape).sort().join() : ''");
      check(`${tag}: gespeichert: der Server bekommt "rect" und "free" (wie der Server prüft)`, srv === "free,rect", srv);
    }
    check(`${tag}: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
// Hinweis "Strg + Mausrad" und Zoomleiste überdecken sich nie (bis 1.165.x verdeckte der deutsche Hinweis bei rund 1180 px die Zahl des Zooms)
for (const lang of ["de", "en"]) {
  for (const width of [1180, 1400]) {
    const s = await open(browser, { lang, query: "&plan=sample", size: { width, height: 950 } });
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
    await s.tap('[data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-stage')");
    // Seit 1.168.1 (Meldung des Nutzers 2026-12-07: die Leiste deckte Griffe und die Grösse ab) stehen beide unter der Fläche, nie auf dem Plan
    const m = await s.ev("const g=(q)=>r.querySelector('#ag-planedit '+q).getBoundingClientRect(); const v=g('.ag-pl-vp'), h=g('.ag-pl-vphint'), z=g('.ag-pl-zoom'); return { vp: Math.round(v.width), free: h.right <= z.left || h.bottom <= z.top || z.bottom <= h.top, below: h.top >= v.bottom && z.top >= v.bottom, inside: z.left >= v.left - 1 && z.right <= v.right + 1 && h.left >= v.left - 1, gap: Math.round(Math.min(h.top, z.top) - v.bottom), vpH: Math.round(v.height) }");
    check(`${lang}/Computer ${width} px: Hinweis und Zoomleiste stehen unter der Fläche (nie auf dem Plan), überdecken sich nie, in der Breite der Fläche`, m.free && m.below && m.inside && m.gap >= 4 && m.gap <= 16 && m.vpH >= 300, J(m));
    await s.ctx.close();
  }
}
await browser.close();
done();
