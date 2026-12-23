// 2.13.1 (Meldung des Nutzers 2026-12-12): bei geschlossenem Schloss wechselt Wischen auch in 3D das Stockwerk. Das Stockwerk in 3D gleitet als
// Standbild mit (die Zeichenfläche gibt es nur einmal); danach steht es wieder in 3D. Bei offenem Schloss dreht ein Finger, gewischt wird nie.
import { check, done, launch, open } from "../lib.mjs";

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

for (const mobile of [true, false]) {
  const tag = mobile ? "Handy" : "Computer";
  // 2.37.1 (Meldung des Nutzers 2026-12-20: "nach dem Neuöffnen sehe ich beim Wischen zuerst kurz den 2D-Plan, beim zweiten Mal stimmt es"): zwei
  // Stockwerke in 3D, frisch geöffnet; das Nachbarstockwerk (Garage, eigenes Planbild) war nie gewählt. Die Ansicht rechnet es im Leerlauf voraus,
  // schon beim ersten Wischen gleitet es in 3D herein (Standbild), nie flach. Mit 1 ist die Garage niedriger, mit 2 höher als das Erdgeschoss
  for (const both of mobile ? ["1", "2"] : ["1"]) {
    const t2 = `${tag}, Garage ${both === "1" ? "niedriger" : "höher"}`;
    const q = `&plan=sample&plan3d=1&plan3dboth=${both}`;
    const b = await open(browser, mobile ? { mobile: true, query: q } : { query: q, size: { width: 1400, height: 950 } });
    await b.tap('[data-list-layout="plan"]');
    await b.ev("const p=r.host.plan; p.pickFloor('fl_aaaaaaaa0002'); r.host._renderList(); return 1");
    const ready = await b.waitFor("return !!r.querySelector('.ag-pl-card [data-pl-3d] canvas') && r.host.plan.shown3d(r.host.plan.current())", 10000);
    const t0 = await b.ev("return performance.now()");
    const pre = await b.waitFor("const s=r.host.plan._snaps.get('fl_aaaaaaaa0003'); return !!s && s.url.length > 2000", 10000);
    const ms = Math.round((await b.ev("return performance.now()")) - t0);
    const info = await b.ev("const p=r.host.plan; const s=p._snaps.get('fl_aaaaaaaa0003'); const im=p._imgEls.get(p.img('plan_aaaaaaaa0002')); return { cur: p.current().id, h: s?.h, img: !!im?.complete && im.naturalWidth > 0, shown: p.shown3d(p.current()), d3: p._d3?.floor?.id }");
    // Zeit vom ersten Bild in 3D bis zum Standbild des Nachbarn (Erkennung im Hintergrund, Planbild, Zeichnen); im Nachbau mit Software-WebGL
    check(`${t2}: das Nachbarstockwerk (nie gewählt, eigenes Planbild) hat nach kurzem (${ms} ms) sein Standbild in 3D, mit geladenem Grundriss, in seiner eigenen Höhe; das gewählte steht unverändert in 3D`,
      ready && pre && ms < 4000 && info.cur === "fl_aaaaaaaa0002" && info.d3 === "fl_aaaaaaaa0002" && info.shown && info.h === (both === "1" ? 560 : 1000) && info.img, J({ ...info, ms }));
    // Nichts springt: ans Ende der Seite gescrollt, das Standbild von Hand neu gezeichnet; Seite, Karte, Sensoren und das Bild des gewählten
    // Stockwerks stehen danach genau wie vorher
    const look = `const p=r.host.plan; const cv=p.scene.canvas; p._draw3d(true); const rect=(e)=>{ const q=e.getBoundingClientRect(); return [q.x,q.y,q.width,q.height].map((v)=>Math.round(v*10)/10).join(','); };
      const sc=[document.scrollingElement, ...[...r.querySelectorAll('*')].filter((e)=>e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY))];
      return { scroll: sc.map((e)=>e.scrollTop).join(','), card: rect(r.querySelector('.ag-pl-card')), view: rect(r.querySelector('.ag-pl-card [data-pv-view]')), cv: rect(cv), cvStyle: cv.style.cssText,
        marks: [...r.querySelectorAll('.ag-pl-card .ag-pl-3dmarks > *')].map(rect).join('|'), nmarks: r.querySelectorAll('.ag-pl-card .ag-pl-3dmarks > *').length, tex: p.scene.texSig, img: cv.toDataURL('image/png') };`;
    await b.ev("const sc=[document.scrollingElement, ...[...r.querySelectorAll('*')].filter((e)=>e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY))]; for (const e of sc) e.scrollTop = e.scrollHeight; return 1");
    await b.page.waitForTimeout(300);
    const before = await b.ev(look);
    const redo = await b.ev("const p=r.host.plan; p._snaps.delete('fl_aaaaaaaa0003'); p._pre3d(); return !!p._snaps.get('fl_aaaaaaaa0003')");
    const after = await b.ev(look);
    const same = Object.keys(before).filter((k) => before[k] !== after[k]);
    // Gegenprobe gegen ein frisch gezeichnetes gewähltes Stockwerk: das automatische Vorausrechnen lief schon vor "before", ein Fehler beim
    // Zurückstellen stünde in beiden. Neu angehängt (mount3d) setzt die Ansicht Modell, Boden und Bild selbst; alles muss gleich sein
    await b.ev("r.host._renderList(); return 1");
    await b.page.waitForTimeout(150);
    const ref = await b.ev(look);
    const fresh0 = Object.keys(ref).filter((k) => k !== "scroll" && ref[k] !== after[k]);
    check(`${t2}: ans Ende der Seite gescrollt springt nichts, wenn das Standbild des Nachbarn entsteht (Seite, Karte, Fläche, Sensoren, Bild des gewählten Stockwerks), und alles ist wie frisch gezeichnet`,
      redo && same.length === 0 && fresh0.length === 0 && !/height/.test(after.cvStyle) && before.nmarks > 0 && before.scroll.split(",").some((v) => Number(v) > 0), J({ redo, changed: same, vsFresh: fresh0, cvStyle: after.cvStyle, scroll: [before.scroll, after.scroll], card: [before.card, after.card], cv: [before.cv, after.cv] }));
    // Ändert sich ein Sensor des Nachbarn, zeichnet die Ansicht sein Standbild im nächsten Leerlauf neu
    const key0 = await b.ev("return r.host.plan._snaps.get('fl_aaaaaaaa0003').key");
    await b.page.evaluate(() => window.__setState("binary_sensor.bewegung_garage", window.hass.states["binary_sensor.bewegung_garage"]?.state === "on" ? "off" : "on", { device_class: "motion" }));
    const fresh = await b.waitFor(`return r.host.plan._snaps.get('fl_aaaaaaaa0003')?.key !== ${J(key0)}`, 4000);
    check(`${t2}: ein Sensor der Garage ändert sich: ihr Standbild wird neu gezeichnet`, fresh);
    await b.ev("for (const e of [document.scrollingElement, ...r.querySelectorAll('*')]) if (e.scrollTop) e.scrollTop = 0; return 1");
    await b.page.waitForTimeout(300);
    await gesture(b, { dx: -0.45, keep: true });
    const mid = await b.ev("const n=r.querySelector('.ag-pl-card .ag-pl-swpane[data-swd=\"1\"]'); return { pane: !!n, snap: !!n?.querySelector('.ag-pl-snap img'), flat: !!n?.querySelector('.ag-pl-stage:not(.ag-pl-stage3d)') }");
    check(`${t2}: schon beim ersten Wischen gleitet das Nachbarstockwerk in 3D herein (Standbild), nicht als flacher Plan`, mid.pane && mid.snap && !mid.flat, J(mid));
    await release(b);
    await settled(b);
    check(`${t2}: angekommen steht das Nachbarstockwerk sofort in 3D (das Modell ist schon gerechnet)`, (await b.ev("return r.host.plan.current().id")) === "fl_aaaaaaaa0003" && (await b.waitFor("return !!r.querySelector('.ag-pl-card [data-pl-3d] canvas') && r.host.plan.shown3d(r.host.plan.current())", 1500)));
    check(`${t2}: keine Fehler der Seite`, b.errors.length === 0, b.errors.join(" | "));
    await b.ctx.close();
  }
  // Steht das gewählte Stockwerk in 2D (eigene Wahl), gibt es keine Zeichenfläche für ein Standbild: der Nachbar gleitet flach herein, sein Modell
  // ist aber schon gerechnet, angekommen steht er sofort in 3D
  {
    const q = "&plan=sample&plan3d=1&plan3dboth=1";
    const b = await open(browser, mobile ? { mobile: true, query: q } : { query: q, size: { width: 1400, height: 950 } });
    await b.tap('[data-list-layout="plan"]');
    await b.ev("const p=r.host.plan; const f=p.floors.find((x)=>x.id==='fl_aaaaaaaa0002'); p.pickFloor(f.id); p._putOwn(f, { m: '2d' }); r.host._renderList(); return 1");
    const flat = await b.waitFor("const p=r.host.plan; return p.mode(p.current()) === '2d' && !r.querySelector('.ag-pl-card [data-pl-3d]')", 5000);
    const warm = await b.waitFor("const p=r.host.plan; return p._geos.get(p._geoKey(p.floors.find((x)=>x.id==='fl_aaaaaaaa0003')))?.state === 'ready'", 10000);
    check(`${tag}: das gewählte Stockwerk in 2D: das Modell des Nachbarn in 3D ist trotzdem schon gerechnet`, flat && warm);
    await gesture(b, { dx: -0.45 });
    await settled(b);
    check(`${tag}: angekommen steht der Nachbar sofort in 3D`, (await b.ev("return r.host.plan.current().id")) === "fl_aaaaaaaa0003" && (await b.waitFor("return !!r.querySelector('.ag-pl-card [data-pl-3d] canvas') && r.host.plan.shown3d(r.host.plan.current())", 1500)));
    check(`${tag}: gewähltes in 2D: keine Fehler der Seite`, b.errors.length === 0, b.errors.join(" | "));
    await b.ctx.close();
  }
  // Review PERF-26: ein Messwert steht als Text über dem Plan, nie im Standbild. Sein neuer Wert zeichnet den Nachbarn nicht neu, eine Tür schon
  if (!mobile) {
    const v = await open(browser, { query: "&plan=sample&plan3d=1&plan3dboth=1&planmeasure=1&monitor=1", size: { width: 1400, height: 950 } });
    const VALUE = "sensor.kuehlschrank_temperatur";
    await v.tap('[data-list-layout="plan"]');
    await v.ev(`const p=r.host.plan; const [eg, ga]=[p.floors[1], p.floors[2]]; const m=eg.marks.find((x) => x.e === ${J(VALUE)}); eg.marks=eg.marks.filter((x) => x !== m); ga.marks.push({ ...m, x: 300, y: 300 }); p.pickFloor(eg.id); r.host._renderList(); return 1`);
    const there = await v.waitFor("return !!r.host.plan._snaps.get('fl_aaaaaaaa0003')", 20000);
    await v.page.waitForTimeout(1500);
    await v.ev("window.__shots = 0; const cv=r.host.plan.scene.canvas; const own=cv.toDataURL; cv.toDataURL=function (...a) { window.__shots += 1; return own.apply(this, a); }; return 1");
    const key = await v.ev("return r.host.plan._snaps.get('fl_aaaaaaaa0003').key");
    await v.page.evaluate((e) => window.__setState(e, "7.7", { device_class: "temperature", unit_of_measurement: "°C" }), VALUE);
    await v.page.waitForTimeout(3500);
    const measured = await v.ev("return { shots: window.__shots, key: r.host.plan._snaps.get('fl_aaaaaaaa0003').key }");
    check(`${tag}: ein neuer Messwert auf dem Nachbarstockwerk zeichnet dessen Standbild nicht neu`, there && measured.shots === 0 && measured.key === key, J({ there, shots: measured.shots, same: measured.key === key }));
    await v.ev("const g=r.host.plan.floors[2].marks.find((m) => m.e.startsWith('binary_sensor.')).e; window.parent.__setState(g, r.host._state(g)?.state === 'on' ? 'off' : 'on', { device_class: 'garage_door' }); return 1");
    check(`${tag}: das Garagentor zeichnet es weiter neu`, await v.waitFor("return window.__shots > 0", 6000));
    // Ein Standbild gehört zu Breite und Farben, mit denen es entstand: nach einer Änderung entsteht es einmal neu, in Ruhe nie
    const G = "fl_aaaaaaaa0003";
    const shot = () => v.ev(`const s = r.host.plan._snaps.get('${G}'); const im = new Image(); im.src = s.url; return im.decode().then(() => ({ w: im.naturalWidth, cv: r.host.plan.scene.canvas.width, key: s.key, url: s.url, shots: window.__shots }))`);
    const calm = async () => { for (let i = 0; i < 6; i++) { await v.ev("r.host._renderList(); return 1"); await v.page.waitForTimeout(500); } };
    await v.page.waitForTimeout(1500);
    const s0 = await shot();
    await calm();
    const s1 = await shot();
    check(`${tag}: in Ruhe, auch bei mehrmaligem Neuzeichnen der Übersicht: kein neues Standbild`, s1.shots === s0.shots && s1.key === s0.key, J([s0.shots, s1.shots]));
    await v.page.setViewportSize({ width: 1000, height: 950 });
    await calm();
    const s2 = await shot();
    check(`${tag}: schmaleres Fenster: das Standbild entsteht einmal neu, in der Breite der Zeichenfläche`, s2.w === s2.cv && s2.w < s1.w && s2.shots === s1.shots + 1, J([s1.w, s2.w, s2.cv, s1.shots, s2.shots]));
    await v.ev("for (const [k, c] of [['--ag-motion', 'rgb(255, 0, 255)'], ['--ag-primary', 'rgb(200, 0, 200)'], ['--ag-text2', 'rgb(255, 0, 0)']]) r.host.style.setProperty(k, c); return 1");
    await calm();
    const s3 = await shot();
    check(`${tag}: andere Farben des Themes: das Standbild entsteht einmal neu`, s3.url !== s2.url && s3.shots === s2.shots + 1, J([s2.shots, s3.shots]));
    // Dunkel statt hell mit hellem Planbild ("Plan dunkel" aus): der Boden bleibt, nur die Wände wechseln die Farbe; mit der Einstellung an stünde
    // dark schon über den Boden im Merkmal, und die Prüfung sähe nichts
    await v.ev("r.host.list.view.plan.dark = false; return 1");
    await calm();
    const s4 = await shot();
    await v.ev("r.host.toggleAttribute('dark'); return 1");
    await calm();
    const s5 = await shot();
    check(`${tag}: dunkel statt hell: ebenso, auch wenn der Plan selbst hell bleibt`, s5.url !== s4.url && s5.shots === s4.shots + 1, J([s4.shots, s5.shots]));
    check(`${tag}: Messwert im Nachbarstockwerk: keine Fehler der Seite`, v.errors.length === 0, v.errors.join(" | "));
    await v.ctx.close();
  }
  const s = await open(browser, mobile ? { mobile: true, query: "&plan=sample&plan3d=1" } : { query: "&plan=sample&plan3d=1", size: { width: 1400, height: 950 } });
  await s.tap('[data-list-layout="plan"]');
  await s.ev("const p=r.host.plan; p.pickFloor(p.floors.find((f) => f.model?.on).id); r.host._renderList(); return 1");
  const ready = await s.waitFor("return !!r.querySelector('.ag-pl-card [data-pl-3d] canvas') && r.host.plan.shown3d(r.host.plan.current())", 10000);
  check(`${tag}: das Stockwerk mit Modell steht in 3D, Schloss zu`, ready && !(await s.ev("return r.host.plan.unlocked")));
  const floors = await s.ev("return r.host.plan.floors.map((f) => f.id)");
  const cur = () => s.ev("return r.host.plan.current().id");
  const start = await cur();
  const at = floors.indexOf(start);
  const dir = at + 1 < floors.length ? -1 : 1; // nach links zum nächsten, sonst nach rechts zum vorigen
  await gesture(s, { dx: dir * 0.45, keep: true });
  const mid = await s.ev("const p=r.host.plan; const cur=r.querySelector('.ag-pl-card .ag-pl-swpane[data-swd=\"0\"]'); const img=cur?.querySelector('.ag-pl-snap img'); return { on: p._swOn(), panes: r.querySelectorAll('.ag-pl-card .ag-pl-swpane').length, img: !!img && img.src.startsWith('data:image/png'), w: img?.getBoundingClientRect().width || 0, pos: p._swPos }");
  check(`${tag}: mitten in der Geste gleitet das Stockwerk in 3D als Standbild mit, das Nachbarstockwerk schiebt sich herein`, mid.on && mid.panes >= 2 && mid.img && mid.w > 100 && Math.abs(mid.pos) > 0.2, J(mid));
  await release(s);
  await settled(s);
  const next = await cur();
  check(`${tag}: kräftig gewischt: das Stockwerk wechselt`, next === floors[at - dir], J({ start, next, floors }));
  await gesture(s, { dx: -dir * 0.45 });
  await settled(s);
  check(`${tag}: zurückgewischt: wieder das Stockwerk mit Modell, wieder in 3D`, (await cur()) === start && (await s.waitFor("return !!r.querySelector('.ag-pl-card [data-pl-3d] canvas') && r.host.plan.shown3d(r.host.plan.current())", 6000)));
  // Kurz und langsam wechselt nichts; mit offenem Schloss dreht der Finger (kein Wischen)
  await gesture(s, { dx: dir * 0.08, ms: 600 });
  await settled(s);
  check(`${tag}: eine kurze Bewegung wechselt nicht`, (await cur()) === start);
  await s.tap('[data-pv="lock"]');
  await s.page.waitForTimeout(300);
  const cam0 = await s.ev("return JSON.stringify(r.host.plan.cam(r.host.plan.current(), true))");
  await gesture(s, { dx: dir * 0.45 });
  await s.page.waitForTimeout(400);
  check(`${tag}: mit offenem Schloss dreht der Finger, das Stockwerk bleibt`, (await cur()) === start && !(await s.ev("return r.host.plan._swOn()")) && (await s.ev("return JSON.stringify(r.host.plan.cam(r.host.plan.current(), true))")) !== cam0);
  // Review 2026-12-14 (PPLAN-9): gc gibt mit einer Bild-Adresse auch ihr dekodiertes Bild frei und vergisst Standbilder entfernter Stockwerke
  const gc = await s.ev(`const p=r.host.plan; const kept=[...p._imgEls.keys()]; const snaps=p._snaps.size;
    p.blobs.set('img_weg', 'blob:http://127.0.0.1/weg'); p._imgEls.set('blob:http://127.0.0.1/weg', new Image()); p._snaps.set('fl_weg', { url: '', h: 1 });
    p.gc(); return { kept: kept.length > 0 && kept.every((u) => p._imgEls.has(u)), gone: !p._imgEls.has('blob:http://127.0.0.1/weg') && !p.blobs.has('img_weg'), snap: !p._snaps.has('fl_weg') && p._snaps.size === snaps }`);
  check(`${tag}: gc: Bild und Standbild nicht mehr gebrauchter Adressen und Stockwerke fallen weg, gebrauchte bleiben`, gc.kept && gc.gone && gc.snap, JSON.stringify(gc));
  check(`${tag}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}
await browser.close();
done();
