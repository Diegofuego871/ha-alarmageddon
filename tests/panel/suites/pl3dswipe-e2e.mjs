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
