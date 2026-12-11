// 2.2.0 (Wunsch und Entscheide des Nutzers 2026-12-10, Mockup plan-3d-v1): 3D-Modell eines Stockwerks aus dem Planbild. Teil 1 prüft den Rechenkern
// (plan3d.js, ohne Browser) an nachgebauten Plänen: Wände, Türen, Fenster, Durchgänge, Massstab, Korrekturen, Kamera. Teil 2 die Ansicht (2D | 3D bei
// offenem Schloss, gemerkte Ansicht, Drehen, Zoom, Wandmodus) und Teil 3 das Kapitel "3D-Modell" im Editor (Schalter, Wandhöhe, Ausblenden, Art einer
// Öffnung, Standardansicht), am Computer und am Handy mit echten Fingergesten.
import { check, done, launch, open } from "../lib.mjs";
import { wallGrid, ROOMS } from "../../../custom_components/alarmageddon/panel/planrooms.js";
import * as M from "../../../custom_components/alarmageddon/panel/plan3d.js";
import * as P from "../roomplans.mjs";

const J = JSON.stringify;
const model = (name) => {
  const p = P[name](2);
  return M.detectModel(wallGrid(p.img, p.W, p.H));
};
const kinds = (m) => m.openings.map((o) => o.kind).sort().join(",");

// ----- Teil 1: Rechenkern -----
{
  // Wie im Plan des Nutzers: dicke Wände, Türen mit Bogen (auch in der Ecke und doppelt), weisse Fensterlücken mit Glaslinien
  const m = model("userDoors");
  const s = M.stats(m);
  check("Kern Plan wie beim Nutzer: vier Türen (Doppeltür eine Öffnung), drei Fenster, kein Durchgang, Wände als wenige Quader", s.doors === 4 && s.windows === 3 && s.passes === 0 && s.walls > 10 && s.walls < 60, J(s));
  check("Kern: Massstab aus der Türbreite (80 Einheiten = 0,9 m), der Plan rund 11 m breit", Math.abs(m.mpu * 1000 - 11.25) < 0.5, String(m.mpu));
  check("Kern: jede Tür trägt ihre Laibung und Richtung", m.openings.filter((o) => o.kind === "door").every((o) => o.hinge && Number.isFinite(o.hinge.r)), J(m.openings));
}
{
  const m = model("userLike");
  check("Kern graue Wände: fünf Türen, vier Fenster (weisse Lücken in der Aussenwand)", M.stats(m).doors === 5 && M.stats(m).windows === 4 && M.stats(m).passes === 0, kinds(m));
  const c = model("cadDouble");
  check("Kern Doppellinien: jedes Fenster eine Öffnung (beide Wandlinien zusammengefasst), nie ein Block über einer Ecke", M.stats(c).windows === 5 && c.openings.every((o) => Math.min(o.x1 - o.x0, o.y1 - o.y0) <= 30), kinds(c));
  check("Kern Strichzeichnung mit Bögen: drei Türen", kinds(model("lineArcs")) === "door,door,door");
  const n = model("corridor");
  check("Kern Lücken ohne Bogen im Innern: Durchgänge, keine Tür; ohne Tür ist der Plan 12 m breit", kinds(n) === "pass,pass,pass,pass,pass,pass" && Math.abs(n.mpu - 0.012) < 1e-9, kinds(n));
}
{
  const m = model("userDoors");
  const win = m.openings.find((o) => o.kind === "window");
  const piece = m.pieces[0];
  const fix = { hide: M.toggleHide([], m, 0), kinds: M.setKind([], win, "wall", m.openings) };
  const f = M.applyFixes(m, fix);
  check("Kern Korrektur: ein Wandstück ausgeblendet, ein Fenster zur Wand", f.pieces[0].hidden && f.pieces.filter((p) => p.hidden).length === 1 && f.openings.find((o) => o.x0 === win.x0 && o.y0 === win.y0).kind === "wall", J(fix));
  check("Kern Korrektur: noch einmal antippen blendet wieder ein, die erkannte Art nimmt die Korrektur weg", M.toggleHide(fix.hide, m, 0).length === 0 && M.setKind(fix.kinds, win, "window", m.openings).length === 0);
  check("Kern Korrektur: Punkte auf dem Bild (ganze Zahlen im Plan), nie Nummern", [...fix.hide, ...fix.kinds].every((q) => Number.isInteger(q[0]) && Number.isInteger(q[1])));
  const plain = M.boxes(m), fixed = M.boxes(f);
  check("Kern Quader: das ausgeblendete Stück fehlt, das Fenster wird eine ganze Wand (Brüstung, Sturz und Glas fallen weg)", fixed.length === plain.length - 1 - 2 && fixed.filter((b) => b[6] === "glass").length === plain.filter((b) => b[6] === "glass").length - 1, `${plain.length} ${fixed.length}`);
  const h = M.heights(m, 220);
  check("Kern Höhen: der Sturz liegt nie über der Wand, die Brüstung unter dem Sturz", h.lintel < h.wall && h.sill < h.lintel && Math.abs(h.wall * m.mpu - 2.2) < 1e-6, J(h));
  const at = M.pickAt(m, (win.x0 + win.x1) / 2, (win.y0 + win.y1) / 2);
  check("Kern Wahl: ein Tipp auf eine Öffnung trifft sie (vor der Wand)", at?.type === "opening" && m.openings[at.index] === win, J(at));
}
{
  // Kamera: in der Draufsicht genau der Rahmen, gekippt steht das ganze Modell im Bild, bei jeder Drehung
  const H = 700;
  const fits = [];
  for (const a of [-180, -90, -30, 0, 45, 135]) for (const t of [15, 30, 50, 89]) {
    const v = M.camera({ a, t, z: 1000 }, H, 1000 / H, 1, 180).vp;
    for (const [x, y, z] of [[0, 0, 0], [1000, 0, 0], [1000, H, 0], [0, H, 0], [0, 0, 180], [1000, H, 180]]) {
      const p = M.project(v, H, x, y, z);
      fits.push(p && p[0] > -0.01 && p[0] < 1.01 && p[1] > -0.01 && p[1] < 1.01);
    }
  }
  check("Kern Kamera: gekippt und gedreht stehen Boden und Oberkante der Wände immer ganz im Bild", fits.every(Boolean), String(fits.filter((x) => !x).length));
  const top = M.camera({ a: 40, t: 50, z: 1000 }, H, 1000 / H, 0).vp;
  const c0 = M.project(top, H, 0, 0, 0), c1 = M.project(top, H, 1000, H, 0);
  check("Kern Kamera: in der Draufsicht (Übergang 0) füllt der Plan den Rahmen wie in 2D", Math.abs(c0[0]) < 0.02 && Math.abs(c0[1]) < 0.02 && Math.abs(c1[0] - 1) < 0.02 && Math.abs(c1[1] - 1) < 0.02, J([c0, c1]));
  check("Kern Kamera: Blickwinkel bleiben in den Grenzen des Servers", J(M.clampCam({ a: 200, t: 5, z: 9000 })) === J({ a: -160, t: 15, z: 3000 }), J(M.clampCam({ a: 200, t: 5, z: 9000 })));
}

// ----- Teil 1b: Rechenkern 2.3.0 (Wandzüge, Höhen, gezeichnete Wände, Verknüpfungen, bewegte Teile) -----
{
  const p = P.garden(2);
  const m = M.detectModel(wallGrid(p.img, p.W, p.H));
  const hedge = m.pieces.map((_, i) => i).filter((i) => m.pieces[i].y0 > 580);
  const chain = M.chainOf(m, hedge[7]);
  check("Kern 2.3 Gebüsch: alle Stücke der gebogenen Linie sind ein Zug", hedge.length > 20 && chain.length === hedge.length && hedge.every((i) => chain.includes(i)), `${chain.length} von ${hedge.length}`);
  check("Kern 2.3 Gebüsch: die Länge des Zugs stimmt ungefähr (Bogen rund 11 m)", Math.abs(M.chainLength(m, chain) - 11.2) < 1.5, String(M.chainLength(m, chain)));
  const walls = m.pieces.map((_, i) => i).filter((i) => m.pieces[i].y0 < 580 && Math.max(m.pieces[i].x1 - m.pieces[i].x0, m.pieces[i].y1 - m.pieces[i].y0) > 300);
  check("Kern 2.3 Haus: eine Kreuzung (T-Stoss der Innenwand) trennt die Züge, das Gebüsch hängt nie am Haus", walls.every((i) => !M.chainOf(m, i).some((j) => hedge.includes(j))));
  let hide = M.toggleHide([], m, hedge[3], true);
  let f = M.applyFixes(m, { hide });
  check("Kern 2.3 Ausblenden: ein Punkt blendet den ganzen Zug aus", hide.length === 1 && hide[0][2] === 1 && f.pieces.filter((q) => q.hidden).length === hedge.length, J(hide));
  check("Kern 2.3 Ausblenden: ein Tipp auf ein Stück des ausgeblendeten Zugs holt den Zug zurück", M.toggleHide(hide, m, hedge[40], false).length === 0);
  const stair = m.pieces.findIndex((q) => q.y0 > 390 && q.y1 < 410 && q.x0 > 540);
  let hs = M.setHeight([], m, hedge[2], true, 120);
  hs = M.setHeight(hs, m, stair, false, 100);
  f = M.applyFixes(m, { heights: hs });
  check("Kern 2.3 Höhe: ein Punkt gibt dem ganzen Zug 1,20 m, ein anderer der Brüstung 1,00 m", f.pieces.filter((q) => q.hcm === 120).length === hedge.length && f.pieces[stair].hcm === 100, J(hs));
  const bx = M.boxes(f, 250);
  check("Kern 2.3 Höhe: die Quader sind so hoch (1,00 m bei 12 m Planbreite)", bx.some((b) => Math.abs(b[5] - 1 / m.mpu) < 0.01), "");
  check("Kern 2.3 Höhe: zurück auf Raumhöhe nimmt nur diesen Punkt weg", J(M.setHeight(hs, m, hedge[9], true, null)) === J([hs[1]]), J(M.setHeight(hs, m, hedge[9], true, null)));
  const w = M.addWall([], 300, 200, 400, 300, 8, 150);
  f = M.applyFixes(m, { walls: w });
  const last = M.boxes(f, 250).at(-1);
  check("Kern 2.3 Wand: eine schräge Wand ist ein Quader mit ihren vier Ecken und eigener Höhe", last[7]?.length === 4 && Math.abs(last[5] - 1.5 / m.mpu) < 0.01, J(last).slice(0, 120));
  check("Kern 2.3 Wand: ein Tipp auf die Wand trifft sie", J(M.pickAt(f, 352, 248)) === J({ type: "drawn", index: 0, d: 0 }), J(M.pickAt(f, 352, 248)));
  // 2.4.0 (Wunsch des Nutzers 2026-12-10): einen Bereich markieren, auch zum Ändern der Höhe
  {
    const hx = hedge.map((i) => (m.pieces[i].x0 + m.pieces[i].x1) / 2), hy = hedge.map((i) => (m.pieces[i].y0 + m.pieces[i].y1) / 2);
    const box = [Math.min(...hx) - 2, Math.min(...hy) - 2, Math.max(...hx) + 2, Math.max(...hy) + 2];
    const all = M.pickBox(m, ...box);
    check("Kern 2.4 Markieren: das Rechteck um das Gebüsch trifft genau seine Stücke, sie sind eine Gruppe (ganzer Zug)", J([...all.pieces].sort((a, b) => a - b)) === J([...hedge].sort((a, b) => a - b)) && J(M.groupsOf(m, all.pieces).map((g) => g[1])) === J([true]), J([all.pieces.length, hedge.length]));
    const half = M.pickBox(m, box[0], box[1], 500, box[3]).pieces;
    const hg = M.groupsOf(m, half);
    check("Kern 2.4 Markieren: ein halber Zug sind einzelne Stücke", half.length > 5 && half.length < hedge.length && hg.length === half.length && hg.every((g) => !g[1]), J([half.length, hg.length]));
    let hh = M.setHeights([], m, all.pieces, 100);
    let ff = M.applyFixes(m, { heights: hh });
    check("Kern 2.4 Höhe: der ganze markierte Zug bekommt 1,00 m mit einem Punkt", hh.length === 1 && hh[0][3] === 1 && hedge.every((i) => ff.pieces[i].hcm === 100), J(hh));
    hh = M.setHeights([], m, half, 60);
    ff = M.applyFixes(m, { heights: hh });
    check("Kern 2.4 Höhe: ein halber Zug bekommt die Höhe je Stück, der Rest bleibt", hh.length === half.length && half.every((i) => ff.pieces[i].hcm === 60) && hedge.filter((i) => !half.includes(i)).every((i) => !Number.isFinite(ff.pieces[i].hcm)));
    check("Kern 2.4 Höhe: Raumhöhe für die Markierung nimmt ihre Punkte weg", M.setHeights(hh, m, half, null).length === 0);
    let hd = M.hideMany([], m, half, true);
    hd = M.hideMany(hd, m, all.pieces, true);
    ff = M.applyFixes(m, { hide: hd });
    check("Kern 2.4 Entfernen: erst halb, dann ganz ausgeblendet ist ein einziger Punkt mit Zug", hd.length === 1 && hd[0][2] === 1 && hedge.every((i) => ff.pieces[i].hidden), J(hd));
    check("Kern 2.4 Entfernen: ein ausgeblendeter Zug bekommt nie einen zweiten Punkt", J(M.hideMany(hd, m, all.pieces, true)) === J(hd));
    check("Kern 2.4 Zeigen: wieder zeigen nimmt die Punkte weg", M.hideMany(hd, m, half, false).length === 0);
    // 2.5.0, Bereiche (Meldung des Nutzers 2026-12-10: eine schraffierte Treppe aus über 200 Stücken liess sich nicht entfernen): ein Eintrag für alle
    const ab = M.areaBox(box, p.H);
    let ar = M.addHideArea([], ab);
    ff = M.applyFixes(m, { areas: ar });
    check("Kern 2.5 Bereich: ein Eintrag blendet alle Stücke mit der Mitte darin aus", ar.length === 1 && hedge.every((i) => ff.pieces[i].hidden) && ff.pieces.filter((q) => q.hidden).length === all.pieces.length, J(ar));
    check("Kern 2.5 Bereich: derselbe Bereich zweimal bleibt ein Eintrag", M.addHideArea(ar, ab).length === 1);
    check("Kern 2.5 Bereich: wieder zeigen nimmt den Bereich weg, der ein Stück enthält", M.showAreas(ar, m, [hedge[3]]).length === 0 && M.hiddenByArea(ar, m, hedge[3]));
    ar = M.setAreaHeight([], m, ab, all.pieces, 80);
    ff = M.applyFixes(m, { areas: ar, heights: [[...[(m.pieces[hedge[0]].x0 + m.pieces[hedge[0]].x1) >> 1, (m.pieces[hedge[0]].y0 + m.pieces[hedge[0]].y1) >> 1], 150]] });
    check("Kern 2.5 Bereich mit Höhe: alle Stücke darin 0,80 m, ein eigener Punkt eines Stücks gilt vor dem Bereich", ff.pieces[hedge[0]].hcm === 150 && hedge.slice(1).every((i) => ff.pieces[i].hcm === 80), J(ar));
    check("Kern 2.5 Bereich mit Höhe: Raumhöhe nimmt ihn weg", M.setAreaHeight(ar, m, ab, [hedge[5]], null).length === 0);
    const fw = M.applyFixes(m, { walls: M.addWall(M.addWall([], 300, 200, 400, 300, 8), 600, 100, 700, 100, 8) });
    check("Kern 2.4 Markieren: gezeichnete Wände nur mit beiden Enden im Rechteck", J(M.pickBox(fw, 290, 190, 410, 310).walls) === J([0]) && J(M.pickBox(fw, 290, 190, 650, 310).walls) === J([0]));
  }
  check("Kern 2.3 Wand: Höhe ändern und löschen", J(M.setWallHeight(w, 0, null)) === J([[300, 200, 400, 300, 8]]) && M.removeWall(w, 0).length === 0);
  const thin = M.detectModel(wallGrid(p.img, p.W, p.H, { ...ROOMS, LONG: M.M3.THIN_LONG }));
  const isThin = (mm) => mm.pieces.some((q) => q.y0 > 295 && q.y1 < 305 && q.x1 < 200);
  check("Kern 2.3 Erkennung: eine kurze dünne Innenwand wird nur mit \"Auch dünne Linien\" eine Wand", isThin(thin) && !isThin(m));
}
{
  const p = P.userDoors(2);
  const m = M.detectModel(wallGrid(p.img, p.W, p.H));
  const door = m.openings.findIndex((o) => o.kind === "door"), win = m.openings.findIndex((o) => o.kind === "window");
  const od = m.openings[door], ow = m.openings[win];
  const marks = [{ e: "binary_sensor.tuer", x: (od.x0 + od.x1) / 2, y: od.y0 - 10, kind: "door" }, { e: "binary_sensor.fenster", x: (ow.x0 + ow.x1) / 2, y: ow.y1 + 8, kind: "window" }, { e: "lock.tuer", x: od.x0 - 5, y: od.y0, kind: "lock" }, { e: "binary_sensor.weit", x: 500, y: 300, kind: "door" }, { e: "binary_sensor.flur", x: 500, y: 300, kind: "motion" }];
  const links = M.linkMap(m, marks, []);
  check("Kern 2.3 Verknüpfung: Kontakt und Schloss an der Tür, Fenster am Fenster, ein ferner Kontakt und Bewegung an keiner", links.get("binary_sensor.tuer") === door && links.get("lock.tuer") === door && links.get("binary_sensor.fenster") === win && !links.has("binary_sensor.weit") && !links.has("binary_sensor.flur"), J([...links]));
  const manual = M.setLink(M.setLink([], "binary_sensor.fenster", null), "binary_sensor.weit", ow);
  const l2 = M.linkMap(m, marks, manual);
  check("Kern 2.3 Verknüpfung: von Hand gelöst und von Hand gesetzt gilt vor der automatischen", !l2.has("binary_sensor.fenster") && l2.get("binary_sensor.weit") === win, J([...l2]));
  check("Kern 2.3 Verknüpfung: \"Automatisch\" nimmt die Hand weg", M.setLink(manual, "binary_sensor.weit", undefined).length === 1);
  const hs = M.heights(m, 250);
  const leaf = M.doorLeaf(od, 75, hs), shut = M.doorLeaf(od, 0, hs);
  const tip = (t) => [t[3], t[4]];
  check("Kern 2.3 Türflügel: zu liegt er in der Lücke, offen um 75° gedreht, so hoch wie der Sturz", Math.max(...shut.filter((_, i) => i % 3 === 2)) === hs.lintel && J(tip(shut)) !== J(tip(leaf)), "");
  const pane = M.windowPane(ow, 12, hs);
  const tops = pane.filter((_, i) => i % 3 === 2);
  check("Kern 2.3 Fenster: der Flügel kippt um die untere Kante nach innen (oben tiefer als der Sturz)", Math.min(...tops) === hs.sill && Math.max(...tops) < hs.lintel && Math.max(...tops) > hs.sill, J(ow.inn));
  check("Kern 2.3 Kegel und Lache: Dreiecke (je drei Ecken mit Höhe)", M.cone(10, 10, 100, 50).length % 9 === 0 && M.disc(10, 10, 1, 20).length % 9 === 0 && M.disc(10, 10, 1, 20, 10).length % 9 === 0);
}

// ----- Teil 2 und 3: Ansicht und Editor im Nachbau -----
const browser = await launch(["--enable-unsafe-swiftshader"]);
for (const mobile of [false, true]) {
  const tag = mobile ? "Handy" : "Computer";
  const s = await open(browser, mobile ? { mobile: true, query: "&plan=sample&plan3d=1" } : { query: "&plan=sample&plan3d=1", size: { width: 1400, height: 950 } });
  const cdp = mobile ? await s.ctx.newCDPSession(s.page) : null;
  // Ziehen beginnt an einer freien Stelle der Fläche (nie auf einem Sensor), die Fläche steht dafür im Bild
  const free = (sel) => s.ev(`const el=r.querySelector(${J(sel)}); el.scrollIntoView({block:'center'}); const b=el.getBoundingClientRect(); const o=frameElement?frameElement.getBoundingClientRect():{left:0,top:0};
    for (const [fx,fy] of [[.5,.5],[.3,.3],[.7,.3],[.3,.7],[.7,.7],[.5,.2],[.5,.8],[.2,.5],[.8,.5]]) { const x=b.left+b.width*fx, y=b.top+b.height*fy; const hit=r.elementFromPoint(x,y); if (hit && !hit.closest('.ag-pl-mk, .ag-pl-name, button')) return [x+o.left, y+o.top]; }
    return [b.left+o.left+b.width/2, b.top+o.top+b.height/2]`);
  const drag = async (sel, dx, dy) => {
    const [x, y] = await free(sel);
    if (mobile) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      for (let i = 1; i <= 10; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + (dx * i) / 10, y: y + (dy * i) / 10 }] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else {
      await s.page.mouse.move(x, y);
      await s.page.mouse.down();
      for (let i = 1; i <= 10; i++) await s.page.mouse.move(x + (dx * i) / 10, y + (dy * i) / 10);
      await s.page.mouse.up();
    }
    await s.page.waitForTimeout(150);
  };
  const st = () => s.ev(`const p=r.host.plan; const f=p.current(); return {mode:p.mode(f), shown:p.shown3d(f), cam:p.cam(f), unl:p.unlocked, seg:!!r.querySelector('[data-seg=pldim]'), walls:!!r.querySelector('[data-seg=plwalls]'), canvas:!!r.querySelector('.ag-pl-card [data-pl-3d] canvas'), keep:!r.querySelector('[data-pv=view-keep]')?.disabled}`);
  const stored = () => s.ev("try { return JSON.parse(localStorage.getItem('alarmageddon.planview')||'{}')['fl_aaaaaaaa0002'] || null } catch { return 'x' }");
  await s.tap('[data-list-layout="plan"]');
  await s.tap('[data-pv="floor"][data-id="fl_aaaaaaaa0002"]');
  const shown = await s.waitFor("return !!r.querySelector('.ag-pl-card [data-pl-3d] canvas')", 8000);
  check(`${tag}: ein Stockwerk mit 3D-Modell startet in 3D (Standard), die Zeichenfläche steht in der Karte`, shown, J(await st()));
  check(`${tag}: WebGL zeichnet (kein Rückfall auf 2D)`, await s.ev("return r.host.plan.scene?.ok === true"));
  // 2.4.0 (Bildschirmfoto des Nutzers 2026-12-10: am Computer nutzte das Modell nur den Rahmen in der Form des Plans): die Fläche reicht bis an den Rand der Karte
  const wide = await s.ev("const v=r.querySelector('.ag-pl-card [data-pv-view]').getBoundingClientRect(), st=r.querySelector('.ag-pl-card [data-pl-3d]').getBoundingClientRect(), c=r.querySelector('.ag-pl-card'); const cs=getComputedStyle(c); const inner=c.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight); return { st: st.width, view: v.width, inner, h: Math.abs(st.height - v.height), aspect: r.host.plan._aspect3d(r.host.plan._frame3d()), ratio: st.width / st.height }");
  if (mobile) check(`${tag}: 3D: die Fläche ist so breit wie der Rahmen`, Math.abs(wide.st - wide.view) < 2, J(wide));
  else check(`${tag}: 3D: die Fläche reicht bis an den Rand der Karte, so hoch wie der Rahmen, die Kamera rechnet mit ihrer Form`, wide.st > wide.view + 20 && Math.abs(wide.st - wide.inner) < 4 && wide.h < 2 && Math.abs(wide.aspect - wide.ratio) < 0.01, J(wide));
  const marks = await s.ev(`const box=r.querySelector('[data-pl-3d]').getBoundingClientRect(); const m=[...r.querySelectorAll('[data-pl-3d] .ag-pl-mk')]; return {n:m.length, inside:m.filter(e=>{const b=e.getBoundingClientRect(); const x=b.left+b.width/2, y=b.top+b.height/2; return x>=box.left&&x<=box.right&&y>=box.top&&y<=box.bottom}).length}`);
  check(`${tag}: jeder Sensor des Stockwerks steht als Marke im Bild des Modells`, marks.n === 8 && marks.inside === 8, J(marks));
  let a = await st();
  check(`${tag}: Schloss zu: keine Leiste 2D | 3D, kein Wandmodus`, !a.unl && !a.seg && !a.walls, J(a));

  // Tipp auf einen Sensor öffnet das Mini-Fenster an seiner Stelle
  await s.tap('[data-pl-3d] .ag-pl-mk[data-entity="binary_sensor.bewegung_wohnzimmer"]');
  await s.waitFor("return !!r.querySelector('.ag-pl-tip')");
  const tipNear = await s.ev("const m=r.querySelector('[data-pl-3d] .ag-pl-mk[data-entity=\"binary_sensor.bewegung_wohnzimmer\"]').getBoundingClientRect(); const t=r.querySelector('.ag-pl-tip').getBoundingClientRect(); return Math.min(Math.abs(t.left-m.right), Math.abs(t.right-m.left), Math.abs(t.top-m.bottom), Math.abs(t.bottom-m.top)) < 60");
  check(`${tag}: Tipp auf einen Sensor öffnet das Mini-Fenster neben ihm (auch in 3D)`, tipNear);
  await s.tap('[data-pv="tip-close"]');

  // Schloss offen: 2D | 3D und Wandmodus
  await s.tap('[data-pv="lock"]');
  await s.page.waitForTimeout(300);
  a = await st();
  check(`${tag}: Schloss offen: Reiterleiste "2D | 3D" (3D gewählt) und der Wandmodus`, a.unl && a.seg && a.walls && (await s.ev("return r.querySelector('[data-seg=pldim] .on').dataset.v")) === "3d", J(a));
  check(`${tag}: jeder Reiter der beiden Leisten trägt ein Symbol`, await s.ev("return [...r.querySelectorAll('[data-seg=pldim] > button, [data-seg=plwalls] > button')].every(b=>b.querySelector('svg'))"));
  const before = (await st()).cam;
  await drag("[data-pl-3d]", -120, 40);
  a = await st();
  check(`${tag}: Ziehen dreht und kippt das Modell (wie eine Weltkugel)`, Math.abs(a.cam.a - before.a) > 20 && a.cam.t > before.t, J([before, a.cam]));
  check(`${tag}: gedreht ist "Ansicht speichern" frei`, a.keep, J(a));
  await s.tap('[data-pv="zoom-in"]');
  a = await st();
  check(`${tag}: "+" zoomt das Modell (Zahl im Feld folgt)`, Math.round(a.cam.z) === 1250 && (await s.ev("return r.querySelector('[data-pv=zoom-value]').value")) === "125", J(a.cam));
  await s.tap('[data-pv="walls"][data-v="low"]');
  check(`${tag}: Wandmodus "Niedrig" ist gewählt und je Gerät gemerkt`, (await s.ev("return r.host.plan.walls3d")) === "low" && (await s.ev("return localStorage.getItem('alarmageddon.plwalls')")) === "low");
  await s.tap('[data-pv="walls"][data-v="front"]');

  // Schloss zu ohne Speichern: zurück zur gemerkten Ansicht (Standard)
  await s.tap('[data-pv="lock"]');
  await s.page.waitForTimeout(300);
  a = await st();
  check(`${tag}: Schloss zu ohne Speichern: Blickwinkel und Zoom zurück zum Standard, weiter 3D`, a.mode === "3d" && a.cam.a === -30 && a.cam.t === 50 && a.cam.z === 1000 && (await stored()) === null, J(a));

  // Auf 2D wechseln: das Modell sinkt, danach die flache Fläche; gespeichert bleibt 2D auch nach dem Schliessen
  await s.tap('[data-pv="lock"]');
  await s.tap('[data-pv="dim"][data-v="2d"]');
  const flat = await s.waitFor("return !r.querySelector('.ag-pl-card [data-pl-3d]') && !!r.querySelector('.ag-pl-card .ag-pl-stage .ag-pl-img')", 4000);
  check(`${tag}: "2D" zeigt nach dem Übergang die flache Fläche`, flat);
  await s.tap('[data-pv="view-keep"]');
  await s.page.waitForTimeout(300);
  a = await st();
  check(`${tag}: "Ansicht speichern" merkt 2D auf diesem Gerät, das Schloss ist wieder zu`, !a.unl && a.mode === "2d" && (await stored())?.m === "2d", J([a, await stored()]));
  await s.tap('[data-pv="lock"]');
  await s.tap('[data-pv="dim"][data-v="3d"]');
  await s.waitFor("return !!r.querySelector('.ag-pl-card [data-pl-3d] canvas')", 4000);
  await s.tap('[data-pv="lock"]');
  await s.page.waitForTimeout(300);
  check(`${tag}: in 3D gewechselt, aber nicht gespeichert: das Schloss stellt die gemerkte 2D-Ansicht wieder her`, (await st()).mode === "2d");
  await s.tap('[data-pv="lock"]');
  await s.tap('[data-pv="dim"][data-v="3d"]');
  await s.waitFor("return !!r.querySelector('.ag-pl-card [data-pl-3d] canvas') && !r.host.plan._growAnim", 4000);
  await drag("[data-pl-3d]", 80, 0);
  await s.tap('[data-pv="view-keep"]');
  await s.page.waitForTimeout(300);
  const kept = await stored();
  check(`${tag}: gespeichert in 3D: das Gerät merkt 3D und den Blickwinkel; das Schloss stellt genau das wieder her`, (await st()).mode === "3d" && !kept?.m && kept?.c && Math.abs(kept.c.a - -30) > 10, J(kept));

  // Ein Stockwerk ohne Modell (Keller): nie 2D | 3D
  await s.tap('[data-pv="floor"][data-id="fl_aaaaaaaa0001"]');
  await s.tap('[data-pv="lock"]');
  a = await st();
  check(`${tag}: Stockwerk ohne 3D-Modell: keine Leiste 2D | 3D, auch bei offenem Schloss`, a.unl && !a.seg && a.mode === "2d", J(a));
  await s.tap('[data-pv="lock"]');
  await s.tap('[data-pv="floor"][data-id="fl_aaaaaaaa0002"]');

  // ----- Bewegte Teile (2.3.0): Haustür an der Tür, Küchenfenster am Fenster, Bewegung, Rauch -----
  const anim = () => s.ev("const p=r.host.plan; const d=p._d3; return { list: d.anim.map((a)=>[a.type,a.e,a.on]), vals: Object.fromEntries([...(p._anim||new Map()).entries()].map(([k,v])=>[k.split('|')[1], v])), dyn: p._dyn3d().list.map((x)=>x.color) }");
  for (const e of ["binary_sensor.haustuer", "binary_sensor.fenster_kueche", "binary_sensor.bewegung_flur", "binary_sensor.rauchmelder_flur"]) await s.sim(`window.__setState(${J(e)}, "off")`);
  await s.page.waitForTimeout(1400);
  a = await anim();
  check(`${tag}: die Haustür gehört automatisch zur Tür, das Küchenfenster zum Fenster (bis 0,8 m)`, a.list.some((x) => x[0] === "door") && a.list.some((x) => x[0] === "window"), J(a.list));
  check(`${tag}: zu: Türflügel in der Lücke (0°), Fenster zu (0°)`, Object.entries(a.vals).filter(([k]) => k.startsWith("op")).every(([, v]) => v === 0), J(a.vals));
  for (const e of ["binary_sensor.haustuer", "binary_sensor.fenster_kueche", "binary_sensor.bewegung_flur", "binary_sensor.rauchmelder_flur"]) await s.sim(`window.__setState(${J(e)}, "on")`);
  await s.page.waitForTimeout(1400);
  a = await anim();
  const opv = Object.entries(a.vals).filter(([k]) => k.startsWith("op")).map(([, v]) => v).sort((x, y) => x - y);
  check(`${tag}: offen: der Türflügel dreht auf 75°, das Fenster kippt um 12° (gleitend, nicht springend)`, J(opv) === J([12, 75]), J(a.vals));
  check(`${tag}: Bewegung zeigt den Kegel, Rauch den roten Ring und Rauch unter der Decke`, a.vals["binary_sensor.bewegung_flur"] > 0.1 && a.dyn.filter((c) => /229, 72, 77|219, 68, 55/.test(c)).length >= 1 && a.dyn.length >= 6, J(a));
  for (const e of ["binary_sensor.haustuer", "binary_sensor.fenster_kueche", "binary_sensor.bewegung_flur", "binary_sensor.rauchmelder_flur"]) await s.sim(`window.__setState(${J(e)}, "off")`);
  await s.page.waitForTimeout(1400);
  a = await anim();
  check(`${tag}: wieder zu: Flügel und Fenster zurück, nichts läuft weiter`, Object.entries(a.vals).filter(([k]) => k.startsWith("op")).every(([, v]) => v === 0) && !(await s.ev("return !!r.host.plan._raf3d")), J(a));

  // ----- Editor: Kapitel "3D-Modell" (2.3.0: Schalter, Wandhöhe, Vorschau, Knopf zum Fenster) -----
  await s.tap('[data-pv="edit"]');
  await s.waitFor("return !!r.querySelector('#ag-planedit[open]')");
  await s.tap('[data-pe="side-tab"][data-tab="image"]');
  const prev = await s.waitFor("return !!r.querySelector('[data-pe-m3prev] canvas')", 8000);
  check(`${tag}: Editor › Planbild: Kapitel "3D-Modell" mit Schalter, Wandhöhe, Vorschau und "3D-Modell bearbeiten"`, prev && (await s.ev("return !!r.querySelector('[data-pe=m3-on].on') && !!r.querySelector('input[type=range][data-pe=m3-h]') && !!r.querySelector('[data-pe=m3-open]') && !r.querySelector('canvas[data-pe=m3-map]')")));
  check(`${tag}: die Kennzahlen nennen die erkannte Tür, das Fenster und die Durchgänge`, /Türen 1 · Fenster 1/.test(await s.ev("return r.querySelector('[data-pe-part=m3stats]').textContent")), await s.ev("return r.querySelector('[data-pe-part=m3stats]').textContent"));
  await s.ev("const i=r.querySelector('input[type=number][data-pe=m3-h]'); i.value='2.8'; i.dispatchEvent(new Event('input',{bubbles:true})); i.dispatchEvent(new Event('change',{bubbles:true})); return 1");
  check(`${tag}: Wandhöhe 2,80 m im Entwurf (Zentimeter)`, (await s.ev("return r.host.planEdit.floor().model.h")) === 280);
  // 2.5.1 (Meldung des Nutzers 2026-12-10): die Vorschau ist klein, der Schalter "Startet in" ist weg
  const pv = await s.ev("const b=r.querySelector('[data-pe-m3prev]').getBoundingClientRect(); return { h: b.height, std: !!r.querySelector('[data-pe=m3-std], [data-seg=pl3dstd]'), cam: !r.querySelector('[data-pe=m3-cam]')?.disabled }");
  check(`${tag}: Editor: die Vorschau ist höchstens 240 px hoch, ohne Schalter "Startet in", "Blickwinkel übernehmen" immer wählbar`, pv.h <= 241 && pv.h > 100 && !pv.std && pv.cam, J(pv));
  await drag("[data-pe-m3prev]", 100, -30);
  await s.tap('[data-pe="m3-cam"]');
  const f3 = await s.ev("return r.host.planEdit.floor().model");
  check(`${tag}: "Blickwinkel übernehmen" legt Drehung, Neigung und Zoom der Vorschau als Standard fest (ganze Zahlen)`, f3.cam && Object.values(f3.cam).every(Number.isInteger) && f3.cam.a !== -30, J(f3.cam));

  // ----- Fenster "3D-Modell bearbeiten" (2.3.0, Mockup plan-3d-v2, Variante A) -----
  await s.tap('[data-pe="m3-open"]');
  check(`${tag}: das Fenster öffnet über dem Plan-Editor, die Karte ist bereit`, await s.waitFor("return !!r.querySelector('#ag-pl3d[open] canvas.ag-p3-map') && r.host.plan3dEdit.geoState()==='ready'", 8000));
  await s.page.waitForTimeout(400);
  // 2.3.1 (Meldung des Nutzers 2026-12-10: am iPhone war die Karte sehr klein): der erste Ausschnitt zeigt das Modell, nicht das ganze Bild;
  // am Handy ist die Karte so breit wie das Fenster und so hoch, wie das Modell braucht
  const fit = await s.ev(`const p=r.host.plan3dEdit; const M=p.model(); const [x0,y0,x1,y1]=p._contentBox(M); const t=p._xf(); const c=r.querySelector('canvas.ag-p3-map').getBoundingClientRect(); const d=r.querySelector('#ag-pl3d').getBoundingClientRect();
    return { z: p.view.z, fillW: (x1-x0)*t.s/t.w, fillH: (y1-y0)*t.s/t.h, cw: c.width, dw: d.width, ch: c.height, ih: innerHeight, sub: !!r.querySelector('#ag-pl3d .ag-pl-sub'), inside: t.ox + x0*t.s >= -1 && t.oy + y0*t.s >= -1 && t.ox + x1*t.s <= t.w + 1 && t.oy + y1*t.s <= t.h + 1 }`);
  check(`${tag}: Fenster: der Ausschnitt passt das Modell ein (eine Seite füllt die Karte fast ganz, nichts ragt hinaus)`, fit.inside && Math.max(fit.fillW, fit.fillH) > 0.9, J(fit));
  if (mobile) {
    check(`${tag}: Fenster am Handy: die Karte ist fast so breit wie das Fenster und so hoch, wie das Modell braucht, ohne Untertitel`, fit.cw >= fit.dw - 50 && fit.ch >= fit.cw * 0.74 && !fit.sub, J(fit));
    // Ein hoher Grundriss mit viel Rand (wie beim Nutzer): die Karte wächst bis zur Werkzeugleiste, nie darunter
    await s.ev("const p=r.host.plan3dEdit; p.__box=p._contentBox; p._contentBox=()=>[300,60,700,720]; p._fitted=false; p._vpH=0; p.render(); return 1");
    await s.page.waitForTimeout(500);
    const tall = await s.ev("const p=r.host.plan3dEdit; const vp=r.querySelector('[data-p3-vp]').getBoundingClientRect(), bar=r.querySelector('.ag-p3-tbar').getBoundingClientRect(); return { h: vp.height, gap: bar.top - vp.bottom, z: p.view.z }");
    await s.ev("const p=r.host.plan3dEdit; p._contentBox=p.__box; delete p.__box; p._fitted=false; p._vpH=0; p.render(); return 1");
    await s.page.waitForTimeout(500);
    check(`${tag}: Fenster am Handy: ein hoher Grundriss füllt die Höhe bis zur Werkzeugleiste und ist hineingezoomt`, tall.h > 420 && tall.gap >= 0 && tall.gap < 30 && tall.z > 1.5, J(tall));
  }
  const at = (x, y) => s.ev(`const c=r.querySelector('canvas.ag-p3-map'); c.scrollIntoView({block:'nearest'}); const b=c.getBoundingClientRect(); const o=frameElement?frameElement.getBoundingClientRect():{left:0,top:0}; const t=r.host.plan3dEdit._xf(); return [b.left+o.left+t.ox+${x}*t.s, b.top+o.top+t.oy+${y}*t.s]`);
  const jumps = [];
  const tapAt = async (x, y) => {
    const [px, py] = await at(x, y);
    const before = await s.ev("return r.querySelector('canvas.ag-p3-map').getBoundingClientRect().top");
    if (mobile) await s.page.touchscreen.tap(px, py);
    else await s.page.mouse.click(px, py);
    await s.page.waitForTimeout(220);
    jumps.push(Math.round((await s.ev("return r.querySelector('canvas.ag-p3-map').getBoundingClientRect().top")) - before));
  };
  const dragAt = async (x0, y0, x1, y1) => {
    const [a0, c0] = await at(x0, y0), [d1, e1] = await at(x1, y1);
    if (mobile) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: a0, y: c0 }] });
      for (let i = 1; i <= 8; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: a0 + ((d1 - a0) * i) / 8, y: c0 + ((e1 - c0) * i) / 8 }] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else {
      await s.page.mouse.move(a0, c0);
      await s.page.mouse.down();
      for (let i = 1; i <= 8; i++) await s.page.mouse.move(a0 + ((d1 - a0) * i) / 8, c0 + ((e1 - c0) * i) / 8);
      await s.page.mouse.up();
    }
    await s.page.waitForTimeout(250);
  };
  // Werkzeug wählen: nach einer Geste zeichnet das Fenster neu; trifft der Tipp das alte Element (langsame CI), geht er verloren, darum warten und einmal wiederholen
  const pickTool = async (k) => {
    for (let n = 0; n < 2; n++) {
      await s.page.waitForTimeout(150);
      await s.tap(`[data-p3="tool"][data-v="${k}"]`);
      if (await s.waitFor(`return r.host.plan3dEdit.tool === ${J(k)}`, 1500)) return;
    }
  };
  const ed = () => s.ev("const p=r.host.plan3dEdit; return { sel: p.sel, draft: p.draft, undo: p.undo.length }");
  // 2.4.0 (Wunsch des Nutzers 2026-12-10: "der Markierungsmodus soll überall gehen"): Ziehen markiert in "Auswählen", Gedrückthalten und Ziehen in jedem Werkzeug
  const holdDrag = async (x0, y0, x1, y1, hold) => {
    const [a0, c0] = await at(x0, y0), [d1, e1] = await at(x1, y1);
    if (mobile) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: a0, y: c0 }] });
      if (hold) await s.page.waitForTimeout(700);
      for (let i = 1; i <= 8; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: a0 + ((d1 - a0) * i) / 8, y: c0 + ((e1 - c0) * i) / 8 }] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else {
      await s.page.mouse.move(a0, c0);
      await s.page.mouse.down();
      if (hold) await s.page.waitForTimeout(700);
      for (let i = 1; i <= 8; i++) await s.page.mouse.move(a0 + ((d1 - a0) * i) / 8, c0 + ((e1 - c0) * i) / 8);
      await s.page.mouse.up();
    }
    await s.page.waitForTimeout(250);
  };
  // Ein Knopf unter der Karte: erst ins Bild rollen, dann antippen (der Tipp mitten im Rollen ging in Chromium verloren)
  // Ein Schritt mehr im Entwurf zeigt, dass der Tipp ankam; sonst ein zweiter Versuch mit Vermerk im Log (selten in der CI, nie im Nachbau von Hand gesehen)
  const tapIn = async (sel) => {
    const before = await s.ev("return r.host.plan3dEdit.undo.length");
    for (let n = 0; n < 2; n++) {
      await s.ev(`r.querySelector(${J(sel)}).scrollIntoView({block:'center'}); return 1`);
      await s.page.waitForTimeout(250);
      await s.tap(sel);
      if (await s.waitFor(`return r.host.plan3dEdit.undo.length !== ${before}`, 1200)) return;
      console.log(`WARN ${tag}: Tipp auf ${sel} ging verloren, zweiter Versuch`);
    }
  };
  const cbox = await s.ev("const p=r.host.plan3dEdit; return p._contentBox(p.model())");
  const [bx0, by0, bx1, by1] = [cbox[0] + 4, cbox[1] + 4, cbox[2] - 4, cbox[3] - 4];
  await holdDrag(bx0, by0, bx1, by1, false);
  let mk = await s.ev("const p=r.host.plan3dEdit; const s=p.sel; return s ? { type: s.type, pieces: s.pieces?.length, openings: s.openings?.length, title: r.querySelector('[data-p3-part=sel]').textContent } : null");
  check(`${tag}: Fenster: Ziehen in "Auswählen" markiert den Bereich (Wandstücke und Öffnungen, "Markierter Bereich")`, mk?.type === "multi" && mk.pieces > 10 && mk.openings >= 2 && /Markierter Bereich/.test(mk.title), J(mk));
  await tapIn('[data-p3="h-mode"][data-v="own"]');
  let hm = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); return { undo: p.undo.length, n: (p.draft.areas||[]).filter((a)=>a.length===5).length, all: p.sel.pieces.filter((i)=>!M.pieces[i].hidden).every((i)=>M.pieces[i].hcm===100) }");
  check(`${tag}: Fenster: "Eigene" Höhe gilt für alles Markierte (1,00 m), ein Schritt, gespeichert als ein Bereich mit Höhe`, hm.undo === 1 && hm.n === 1 && hm.all, J(hm));
  await s.ev("const i=r.querySelector('input[type=number][data-p3=h-val]'); i.value='0.60'; i.dispatchEvent(new Event('input',{bubbles:true})); i.dispatchEvent(new Event('change',{bubbles:true})); return 1");
  hm = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); return { undo: p.undo.length, all: p.sel.pieces.filter((i)=>!M.pieces[i].hidden).every((i)=>M.pieces[i].hcm===60) }");
  check(`${tag}: Fenster: die Zahl 0,60 m gilt für alles Markierte`, hm.undo === 2 && hm.all, J(hm));
  await tapIn('[data-p3="kind"][data-v="pass"]');
  hm = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); return p.sel.openings.map((i)=>M.openings[i].kind)");
  check(`${tag}: Fenster: die Art "Durchgang" gilt für alle markierten Öffnungen`, hm.length >= 2 && hm.every((k) => k === "pass"), J(hm));
  await tapIn('[data-p3="kind-auto"]');
  hm = await s.ev("const p=r.host.plan3dEdit; return (p.draft.kinds||[]).length");
  check(`${tag}: Fenster: "Wie erkannt" nimmt die Art aller markierten Öffnungen zurück`, hm === 0, J(hm));
  await pickTool("draw");
  await holdDrag(bx0, by0, bx1, by1, true);
  mk = await s.ev("const p=r.host.plan3dEdit; return { sel: p.sel?.type, walls: (p.draft.walls||[]).length, drawing: !!p.drawing }");
  check(`${tag}: Fenster: in "Wand zeichnen" markiert Gedrückthalten und Ziehen, ohne eine Wand zu zeichnen`, mk.sel === "multi" && mk.walls === 0 && !mk.drawing, J(mk));
  await pickTool("erase");
  await holdDrag(bx0, by0, bx1, by1, true);
  mk = await s.ev("const p=r.host.plan3dEdit; return { sel: p.sel?.type, hide: (p.draft.hide||[]).length }");
  check(`${tag}: Fenster: in "Entfernen" markiert Gedrückthalten und Ziehen, ohne zu entfernen`, mk.sel === "multi" && mk.hide === 0, J(mk));
  await tapIn('[data-p3="sel-hide"]');
  mk = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); return { hidden: M.pieces.filter((q)=>q.hidden).length, all: M.pieces.length, show: !!r.querySelector('[data-p3=sel-hide]')?.textContent.match(/Wieder zeigen/) }");
  check(`${tag}: Fenster: "Entfernen" blendet alles Markierte aus, danach heisst der Knopf "Wieder zeigen"`, mk.hidden === mk.all && mk.show, J(mk));
  mk = await s.ev("const p=r.host.plan3dEdit; return { areas: p.draft.areas, hide: (p.draft.hide||[]).length }");
  check(`${tag}: Fenster: alles Markierte entfernen ist ein einziger Bereich, nie ein Punkt je Stück`, mk.areas?.filter((a) => a.length === 4).length === 1 && mk.hide === 0, J(mk));
  await s.ev("const p=r.host.plan3dEdit; p.draft=JSON.parse(p.base); p.undo=[]; p.redo=[]; p.sel=null; p.render(); return 1");
  await pickTool("erase");
  await holdDrag(bx0, by0, bx1, by1, false);
  mk = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); return { areas: (p.draft.areas||[]).length, hide: (p.draft.hide||[]).length, hidden: M.pieces.filter((q)=>q.hidden).length, all: M.pieces.length }");
  check(`${tag}: Fenster: ein Rechteck über viele Stücke in "Entfernen" ist ein Bereich`, mk.areas === 1 && mk.hide === 0 && mk.hidden === mk.all, J(mk));
  await tapAt(500, 729);
  mk = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); return { areas: (p.draft.areas||[]).length, hidden: M.pieces.filter((q)=>q.hidden).length }");
  check(`${tag}: Fenster: ein Tipp auf ein Stück im Bereich holt den Bereich zurück`, mk.areas === 0 && mk.hidden === 0, J(mk));
  // Zurück auf den Stand beim Öffnen, die folgenden Prüfungen beginnen dort
  await s.ev("const p=r.host.plan3dEdit; p.draft=JSON.parse(p.base); p.undo=[]; p.redo=[]; p.sel=null; p.tool='select'; p.render(); return 1");
  await s.page.waitForTimeout(200);
  // Das Gebüsch vor dem Haus (gebogen, im Modell viele kleine Quader): ein Tipp wählt den ganzen Zug
  await tapAt(500, 729);
  let e = await ed();
  const chainN = await s.ev("const p=r.host.plan3dEdit; return p.sel ? p.p3.chainOf(p.model(), p.sel.i).length : 0");
  check(`${tag}: Fenster: ein Tipp aufs gebogene Gebüsch wählt den ganzen Wandzug`, e.sel?.type === "piece" && e.sel.whole && chainN > 10, J([e.sel, chainN]));
  check(`${tag}: Fenster: die Auswahl nennt "Wandzug" mit Zahl der Stücke und Länge`, /Wandzug/.test(await s.ev("return r.querySelector('[data-p3-part=sel]').textContent")) && /\d+ Stücke · [\d,]+ m/.test(await s.ev("return r.querySelector('[data-p3-part=sel]').textContent")));
  await tapAt(500, 729);
  e = await ed();
  check(`${tag}: Fenster: ein zweiter Tipp wählt nur das Stück`, e.sel?.type === "piece" && !e.sel.whole, J(e.sel));
  await s.tap('[data-p3="sel-scope"]');
  await s.tap('[data-p3="h-mode"][data-v="own"]');
  await s.ev("const i=r.querySelector('input[type=number][data-p3=h-val]'); i.value='1.20'; i.dispatchEvent(new Event('input',{bubbles:true})); i.dispatchEvent(new Event('change',{bubbles:true})); return 1");
  e = await ed();
  check(`${tag}: Fenster: eigene Höhe 1,20 m für den ganzen Zug ist ein einziger Punkt`, e.draft.heights?.length === 1 && J(e.draft.heights[0].slice(2)) === J([120, 1]), J(e.draft.heights));
  await s.tap('[data-p3="sel-hide"]');
  e = await ed();
  check(`${tag}: Fenster: "Entfernen" blendet den ganzen Zug mit einem Punkt aus`, e.draft.hide?.length === 1 && e.draft.hide[0][2] === 1, J(e.draft.hide));
  await s.tap('[data-p3="undo"]');
  e = await ed();
  check(`${tag}: Fenster: Rückgängig holt ihn zurück, die Höhe bleibt`, !e.draft.hide && e.draft.heights?.length === 1, J(e.draft));
  await pickTool("draw");
  await tapAt(740, 304);
  await tapAt(742, 458);
  e = await ed();
  check(`${tag}: Fenster: eine Wand mit zwei Tipps, fast gerade wird gerade, sie ist gewählt`, e.draft.walls?.length === 1 && e.draft.walls[0][0] === e.draft.walls[0][2] && e.sel?.type === "drawn", J([e.draft.walls, e.sel]));
  await pickTool("erase");
  await dragAt(540, 505, 880, 540);
  e = await ed();
  check(`${tag}: Fenster: ein Rechteck blendet die Brüstung aus (ein Punkt oder ein Bereich)`, (e.draft.hide || []).length + (e.draft.areas || []).length >= 1 && (await s.ev("const p=r.host.plan3dEdit; const M=p.model(); return M.pieces.some((q)=>q.hidden && q.y0>495 && q.y1<550 && q.x0>530)")), J([e.draft.hide, e.draft.areas]));
  await pickTool("select");
  await tapAt(430, 40);
  e = await ed();
  if (e.sel?.type !== "mark") {
    const pt = await at(430, 40);
    console.log("DBG", J(pt), await s.ev("const o=frameElement?frameElement.getBoundingClientRect():{left:0,top:0}; const el=r.elementFromPoint(arg[0]-o.left,arg[1]-o.top); return el ? el.tagName + '.' + el.className : 'none'", pt), J(await s.ev("const c=r.querySelector('canvas.ag-p3-map').getBoundingClientRect(); return [c.top, c.bottom, innerHeight, r.host.plan3dEdit.tool, r.host.plan3dEdit.view]")));
  }
  check(`${tag}: Fenster: ein Tipp auf den Fenstersensor wählt ihn mit seiner Verknüpfung`, e.sel?.type === "mark" && e.sel.e === "binary_sensor.fenster_kueche" && /Automatisch verknüpft: Fenster/.test(await s.ev("return r.querySelector('[data-p3-part=sel]').textContent")), J(e.sel));
  await s.tap('[data-p3="link-none"]');
  e = await ed();
  check(`${tag}: Fenster: "Keine" löst die Verknüpfung von Hand`, J(e.draft.links) === J([["binary_sensor.fenster_kueche"]]), J(e.draft.links));
  await tapAt(310, 232);
  await s.tap('[data-p3="link-pick"]');
  await tapAt(300, 230);
  e = await ed();
  check(`${tag}: Fenster: "Öffnung wählen" und ein Tipp auf die Tür verknüpft die Haustür von Hand`, e.draft.links?.some((l) => l[0] === "binary_sensor.haustuer" && l.length === 3), J(e.draft.links));
  check(`${tag}: Fenster: die Karte bleibt bei jedem Tipp an ihrer Stelle`, jumps.length >= 7 && jumps.every((d) => Math.abs(d) <= 2), J(jumps));
  await s.tap('[data-p3="thin"][data-v="1"]');
  check(`${tag}: Fenster: "Auch dünne Linien" rechnet ein eigenes Modell`, (await ed()).draft.thin === true && (await s.waitFor("return r.host.plan3dEdit.geoState()==='ready'", 8000)));
  await s.tap('[data-p3="apply"]');
  await s.waitFor("return !r.querySelector('#ag-pl3d[open]')", 3000);
  const pm = await s.ev("return r.host.planEdit.floor().model");
  check(`${tag}: Fenster: "Übernehmen" legt alles in den Entwurf des Plans (ein Schritt)`, pm.thin && pm.walls?.length === 1 && pm.links?.length === 2 && pm.heights?.length === 1 && pm.h === 280, J(pm));
  await s.tap('[data-pe="save"]').catch(async () => s.ev("r.host.planEdit.save(); return 1"));
  const saved = await s.waitFor("return !r.querySelector('#ag-planedit[open]')", 6000);
  const sp = await s.sim("return window.__planGet().floors[1].model");
  check(`${tag}: Speichern schreibt das Modell in den Plan (Korrekturen, Wände, Verknüpfungen, Blickwinkel)`, saved && J(sp) === J(pm) && J(sp.cam) === J(f3.cam), J(sp));
  await s.waitFor("return !!r.querySelector('.ag-pl-card [data-pl-3d] canvas') && r.host.plan.geoState(r.host.plan.current())==='ready'", 8000);
  await s.page.waitForTimeout(400);
  a = await st();
  check(`${tag}: ein neuer Standard aus dem Editor gilt wieder (die eigene gemerkte Ansicht beruhte auf dem alten)`, a.mode === "3d" && J(a.cam) === J(f3.cam), J(a));
  const d3 = await s.ev("const d=r.host.plan._d3; return { drawn: d.boxes.filter((b)=>b[7]).length, low: d.boxes.filter((b)=>b[5] < d.top * 0.6).length, win: d.anim.filter((x)=>x.type==='window').length }");
  check(`${tag}: die Ansicht zeigt die gezeichnete Wand, den niedrigen Zug, und das Fenster ohne Sensor bewegt sich nicht`, d3.drawn === 1 && d3.low > 5 && d3.win === 0, J(d3));

  // Modell ausschalten: nur noch 2D, die Korrekturen bleiben für das nächste Einschalten
  await s.tap('[data-pv="edit"]');
  await s.waitFor("return !!r.querySelector('#ag-planedit[open]')");
  await s.tap('[data-pe="side-tab"][data-tab="image"]');
  await s.waitFor("return !!r.querySelector('[data-pe=m3-on]')");
  await s.tap('[data-pe="m3-on"]');
  await s.ev("r.host.planEdit.save(); return 1");
  await s.waitFor("return !r.querySelector('#ag-planedit[open]')", 6000);
  const off = await s.sim("return window.__planGet().floors[1].model");
  await s.page.waitForTimeout(300);
  a = await st();
  check(`${tag}: Modell aus: das Stockwerk zeigt 2D, die Korrekturen bleiben gespeichert`, off.on === false && off.walls?.length === 1 && off.hide?.length >= 1 && a.mode === "2d" && !a.canvas, J([off, a]));
  // Am Handy ist der Rahmen in 3D nur so hoch wie das Modell (2.3.0, Bildschirmfoto des Nutzers): ein Plan im Hochformat
  await s.sim(`const f = window.__planGet().floors; f[1].model = { on: true }; f[1].h = 1450; window.__setPlans(f); return 1`);
  await s.ev("return r.host._fetch().then(() => 1)");
  const okFr = await s.waitFor("return !!r.querySelector('.ag-pl-card [data-pl-3d] canvas') && !!r.host.plan._d3", 8000);
  check(`${tag}: Plan im Hochformat: 3D ist bereit`, okFr);
  await s.page.waitForTimeout(500);
  const fr = await s.ev("const d=r.host.plan._d3; const v=r.querySelector('.ag-pl-card [data-pv-view]').getBoundingClientRect(); return { H: d.H, H3: d.H3, ratio: v.height / v.width }");
  check(mobile ? "Handy: Plan im Hochformat: der Rahmen in 3D ist niedriger als der Plan (kein leerer Streifen unter dem Modell)" : "Computer: der Rahmen in 3D bleibt so hoch wie der Plan",
    mobile ? fr.H3 < fr.H * 0.85 && Math.abs(fr.ratio - fr.H3 / 1000) < 0.03 : fr.H3 === fr.H && Math.abs(fr.ratio - fr.H / 1000) < 0.03, J(fr));
  check(`${tag}: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}

// ----- Karte fürs Dashboard: nie 3D (Entscheid des Nutzers 2026-12-10: vorerst nur im Panel) -----
{
  const s = await open(browser, { query: "&plan=sample&plan3d=1&plancard=1&dash=plancard", size: { width: 900, height: 900 } }).catch(() => null);
  if (s) {
    await s.page.waitForTimeout(1500);
    const d3 = await s.page.evaluate(() => {
      const card = document.querySelector("alarmageddon-plan-card");
      const root = card?.shadowRoot;
      return { card: Boolean(card), d3: Boolean(root?.querySelector("[data-pl-3d]")), seg: Boolean(root?.querySelector("[data-seg=pldim]")) };
    });
    check("Karte fürs Dashboard: auch ein Stockwerk mit Modell bleibt 2D, ohne Leiste 2D | 3D", d3.card && !d3.d3 && !d3.seg, J(d3));
    await s.ctx.close();
  }
}
await browser.close();
done();
