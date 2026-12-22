// 2.2.0 (Wunsch und Entscheide des Nutzers 2026-12-10, Mockup plan-3d-v1): 3D-Modell eines Stockwerks aus dem Planbild. Teil 1 prüft den Rechenkern
// (plan3d.js, ohne Browser) an nachgebauten Plänen: Wände, Türen, Fenster, Durchgänge, Massstab, Korrekturen, Kamera. Teil 2 die Ansicht (2D | 3D bei
// offenem Schloss, gemerkte Ansicht, Drehen, Zoom, Wandmodus) und Teil 3 das Kapitel "3D-Modell" im Editor (Schalter, Wandhöhe, Ausblenden, Art einer
// Öffnung, Standardansicht), am Computer und am Handy mit echten Fingergesten.
import { check, done, launch, open, PORT } from "../lib.mjs";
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
  // Seit 2.29.0 trägt ein Fenster einen Rahmen und eine Fensterbank (Art "frame"): sie fallen mit ihm weg
  const nf = (l) => l.filter((b) => b[6] !== "frame"), fr = (l) => l.filter((b) => b[6] === "frame").length;
  check("Kern Quader: das ausgeblendete Stück fehlt, das Fenster wird eine ganze Wand (Brüstung, Sturz, Glas und Rahmen fallen weg)", nf(fixed).length === nf(plain).length - 1 - 2 && fixed.filter((b) => b[6] === "glass").length === plain.filter((b) => b[6] === "glass").length - 1 && fr(fixed) <= fr(plain) - 5, `${plain.length} ${fixed.length}`);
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
    check("Kern 2.5 Bereich: wieder zeigen nimmt den Bereich weg, der ein Stück enthält", M.showAreas(ar, m, [hedge[3]]).length === 0 && ff.pieces[hedge[3]].hidden && !M.applyFixes(m, { areas: M.showAreas(ar, m, [hedge[3]]) }).pieces[hedge[3]].hidden);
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

// ----- Teil 1h: Zusammenschmelzen (2.21.0, Wunsch des Nutzers 2026-12-16: kleine Teile an Mauern verschmelzen, "Schlucht" = Wand) -----
{
  const off = { ...M.M3, NOTCH: 0, CANYON_M: 0, MERGE_FILL: 2 }; // so rechnete die Erkennung bis 2.20.0
  const small = (m) => m.pieces.filter((q) => Math.max(q.x1 - q.x0, q.y1 - q.y0) < 14).length;
  for (const name of ["userLike", "cadDouble", "userDoors", "lineArcs", "garden", "scanned"]) {
    const p = P[name](2);
    for (const thin of [false, true]) {
      const g = wallGrid(p.img, p.W, p.H, thin ? { ...ROOMS, LONG: M.M3.THIN_LONG } : ROOMS);
      const a = M.detectModel(g, off), b = M.detectModel(g);
      check(`Kern 2.21 ${name}${thin ? " (dünne Linien)" : ""}: Öffnungen und Massstab bleiben genau gleich, nie mehr Stücke`, J(a.openings) === J(b.openings) && a.mpu === b.mpu && a.doors === b.doors && b.pieces.length <= a.pieces.length, `${a.pieces.length} → ${b.pieces.length}`);
      check(`Kern 2.21 ${name}${thin ? " (dünne Linien)" : ""}: jedes Stück kennt seine Wandfläche (höchstens das Rechteck, mindestens 85 %)`, b.pieces.every((q) => q.a <= (q.x1 - q.x0) * (q.y1 - q.y0) && q.a >= 0.85 * (q.x1 - q.x0) * (q.y1 - q.y0) - 1e-9));
    }
  }
  // Ein leicht schräger, verrauschter Plan (wie ein exportiertes Bild): bisher zerfiel er in Stufen und Streifen entlang der Wände
  const sc = P.scanned(2), gs = wallGrid(sc.img, sc.W, sc.H);
  const s0 = M.detectModel(gs, off), s1 = M.detectModel(gs);
  check("Kern 2.21 schräger Plan: höchstens halb so viele Stücke, kaum noch Splitter", s1.pieces.length * 2 <= s0.pieces.length && small(s1) * 2 <= small(s0) && small(s1) <= 25, `${s0.pieces.length}/${small(s0)} → ${s1.pieces.length}/${small(s1)}`);
  // CAD-Plan mit Doppellinien: die Schlucht zwischen den beiden Linien ist Wand, keine zwei hauchdünnen Wände mehr
  const cd = P.cadDouble(2), c1 = M.detectModel(wallGrid(cd.img, cd.W, cd.H));
  // Zwei dünne parallele Stücke höchstens 20 Einheiten auseinander, die sich auf 100 Einheiten überdecken, wären eine Wand aus zwei Linien
  const pairs = (m) => {
    const T = m.pieces.filter((q) => Math.min(q.x1 - q.x0, q.y1 - q.y0) <= 4);
    let n = 0;
    for (const a of T) for (const b of T) {
      if (a === b) continue;
      const h = a.x1 - a.x0 > a.y1 - a.y0;
      if (h !== b.x1 - b.x0 > b.y1 - b.y0) continue;
      const over = h ? Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) : Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
      const gap = h ? b.y0 - a.y1 : b.x0 - a.x1;
      if (over >= 100 && gap > 0 && gap <= 20) n += 1;
    }
    return n;
  };
  const c0 = M.detectModel(wallGrid(cd.img, cd.W, cd.H), off);
  check("Kern 2.21 Doppellinien: keine Wand mehr aus zwei hauchdünnen Linien, die Aussenwand oben ist ein Quader über beide Linien", pairs(c0) >= 8 && pairs(c1) === 0 && c1.pieces.some((q) => q.x1 - q.x0 > 400 && q.y1 - q.y0 >= 14), `${pairs(c0)} → ${pairs(c1)} Paare, ${c0.pieces.length} → ${c1.pieces.length} Stücke`);
  check("Kern 2.21 sauberer Plan: keine Nase an einer Laibung mehr (Stück von höchstens 4 Einheiten)", ["userLike", "userDoors", "lineArcs"].every((n) => { const p = P[n](2); return M.detectModel(wallGrid(p.img, p.W, p.H)).pieces.every((q) => Math.max(q.x1 - q.x0, q.y1 - q.y0) > 4); }));
  // Treppe aus parallelen Strichen im gleichen Abstand ist keine Schlucht: jede Stufe bleibt ein eigener Strich
  const st = P.stairLines(2), m1 = M.detectModel(wallGrid(st.img, st.W, st.H));
  const inStair = m1.pieces.filter((q) => q.x0 >= 395 && q.x1 <= 605 && q.y0 >= 295 && q.y1 <= 505);
  const treads = inStair.filter((q) => q.x1 - q.x0 > 100);
  check("Kern 2.21 Treppe: die Stufen werden nie zu einem Block", treads.length >= 8 && treads.every((q) => q.y1 - q.y0 <= 6) && inStair.every((q) => q.x1 - q.x0 <= 6 || q.y1 - q.y0 <= 6), J(inStair.map((q) => [q.x0, q.y0, q.x1, q.y1])));
  // Die Doppellinien-Wand daneben wird trotzdem eine Wand
  check("Kern 2.21 Treppe: die Wand aus zwei Linien daneben wird ein Quader", m1.pieces.some((q) => q.x0 <= 102 && q.x1 >= 118 && q.y1 - q.y0 > 300), J(m1.pieces.filter((q) => q.x0 < 130)));
}

// ----- Teil 1i: Öffnung verschieben und in der Grösse ändern, Treppe (2.22.0, Wünsche des Nutzers 2026-12-17; ohne Browser) -----
{
  const p = P.userDoors(2), g = M.detectModel(wallGrid(p.img, p.W, p.H));
  const m = M.applyFixes(g, {});
  const di = m.openings.findIndex((o) => o.kind === "door" && o.hinge);
  const d = m.openings[di], len = d.horiz ? d.x1 - d.x0 : d.y1 - d.y0;
  const shift = (b, k) => (d.horiz ? [b[0] + k, b[1], b[2] + k, b[3]] : [b[0], b[1] + k, b[2], b[3] + k]);
  const b0 = [d.x0, d.y0, d.x1, d.y1];
  const res = M.reshapeOp({}, m, di, shift(b0, 20), p.H);
  const m2 = M.applyFixes(g, res);
  const nd = m2.openings.find((o) => o.manual === res.k);
  const h0 = M.hingeOf(d), h1 = M.hingeOf(nd);
  check("Kern 2.22 Öffnung verschieben: die erkannte wird an ihrer Stelle zur Wand, am neuen Ort steht eine gesetzte derselben Art", res && m2.openings[di].kind === "wall" && nd?.kind === "door" && J([nd.x0, nd.y0, nd.x1, nd.y1]) === J(shift(b0, 20).map(Math.round)), J(res));
  check("Kern 2.22 Öffnung verschieben: Anschlag und Seite bleiben (gleiche Richtung des Flügels)", J([h0.ux, h0.uy, h0.nx, h0.ny]) === J([h1.ux, h1.uy, h1.nx, h1.ny]), J([h0, h1]));
  // Verknüpfung von Hand und Umdrehen wandern mit; die Öffnung ist danach eine gesetzte und ändert nur noch ihr Rechteck
  const fx0 = { links: [["binary_sensor.t", (d.x0 + d.x1) / 2, (d.y0 + d.y1) / 2]], flips: [[(d.x0 + d.x1) / 2, (d.y0 + d.y1) / 2, 2]] };
  const mf = M.applyFixes(g, fx0);
  const r2 = M.reshapeOp(fx0, mf, di, shift(b0, 40), p.H);
  const mf2 = M.applyFixes(g, r2);
  const j = mf2.openings.findIndex((o) => o.manual === r2.k);
  check("Kern 2.22 Öffnung verschieben: eine Verknüpfung von Hand und ein Umdrehen gehen mit", M.linkMap(mf2, [{ e: "binary_sensor.t", x: 0, y: 0, kind: "door" }], r2.links).get("binary_sensor.t") === j && J([M.hingeOf(mf2.openings[j]).nx, M.hingeOf(mf2.openings[j]).ny]) === J([M.hingeOf(mf.openings[di]).nx, M.hingeOf(mf.openings[di]).ny]), J(r2));
  const r3 = M.reshapeOp(r2, mf2, j, shift([mf2.openings[j].x0, mf2.openings[j].y0, mf2.openings[j].x1, mf2.openings[j].y1], -10), p.H);
  check("Kern 2.22 eine gesetzte Öffnung ändert nur ihr Rechteck (kein zweiter Eintrag)", r3.ops.length === r2.ops.length && r3.k === r2.k && (r3.kinds || []).length === (r2.kinds || []).length, J(r3));
  check("Kern 2.22 ungültig: zu klein, aus dem Plan: nichts", M.reshapeOp({}, m, di, [d.x0, d.y0, d.x0 + 3, d.y0 + 3], p.H) === null
    && M.reshapeOp({}, m, di, shift(b0, -5000), p.H) === null && M.reshapeOp({}, m, m.openings.findIndex((o) => o.kind === "window"), [0, 0, 1, 1], p.H) === null);
  // Seit 2.28.0 hängt die Richtung nie an der Form: quer länger als lang bleibt die Tür in ihrer Richtung (Bit 4 beim Umdrehen)
  const rq = M.reshapeOp({}, m, di, d.horiz ? [d.x0, d.y0, d.x0 + 20, d.y0 + len] : [d.x0, d.y0, d.x0 + len, d.y0 + 20], p.H);
  const mq = rq && M.applyFixes(g, rq).openings.find((o) => o.manual === rq.k);
  check("Kern 2.28 quer länger als lang: die Öffnung behält ihre Richtung (Bit 4)", mq && mq.horiz === d.horiz && rq.flips.some((f) => f[2] & 4), J(rq));
  // Treppe: schneidet keine Wand, nach oben Stufen bis zur Decke, nach unten ein Loch mit Stufen
  const wall = M.boxes(m).filter((x) => x[6] === "wall").length;
  const P0 = m.pieces[0], sb = [P0.x0, P0.y0 - 30, P0.x0 + 120, P0.y0 + 30];
  const up = M.applyFixes(g, { ops: [[...sb, "stairup"]] }), dn = M.applyFixes(g, { ops: [[...sb, "stairdown"]] });
  const bu = M.boxes(up), bd = M.boxes(dn);
  check("Kern 2.22 Treppe: schneidet nie eine Wand auf (dieselben Wandquader)", bu.filter((x) => x[6] === "wall").length === wall && bd.filter((x) => x[6] === "wall").length === wall);
  const steps = bu.filter((x) => x[6] === "stair"), h = M.heights(up);
  check("Kern 2.22 Treppe nach oben: so viele Stufen wie Raumhöhe / 18 cm, jede höher, die letzte an der Decke", steps.length === M.stairSteps(M.WALL_H_DEFAULT) && steps.every((x, k) => !k || x[5] > steps[k - 1][5]) && Math.abs(steps[steps.length - 1][5] - h.wall) < 1e-6, J(steps.map((x) => x[5])));
  const hole = bd.find((x) => x[6] === "hole");
  // Seit 2.24.0 (Meldung des Nutzers 2026-12-17: "zu flach") echte Stufen unter dem Boden, jede tiefer, dazu vier Wände des Schachts; nichts ragt über den Boden
  const dsteps = bd.filter((x) => x[6] === "stair"), shaft = bd.filter((x) => x[6] === "shaft");
  check("Kern 2.24.0 Treppe nach unten: ein Loch im Boden und darunter Stufen, jede tiefer, mit Schacht; nichts über dem Boden", hole && hole[8]?.stair?.n === M.stairSteps(M.WALL_H_DEFAULT) && dsteps.length === hole[8].stair.n && dsteps.every((x, k) => x[5] <= 0 && (!k || x[5] < dsteps[k - 1][5])) && Math.abs(dsteps[0][0] - sb[0]) < 1e-6 && shaft.length === 4 && shaft.every((x) => x[5] === 0), J([hole, dsteps.map((x) => x[5])]));
  // Geländer (2.29.0, Wunsch des Nutzers 2026-12-17: "viel schöner"): Stäbe und Handlauf an beiden Längsseiten und am Ende, am Anfang (Einstieg) offen,
  // alles auf dem Boden und unter einem Meter
  {
    const rails = bd.filter((x) => x[6] === "rail"), hand = bd.filter((x) => x[6] === "oak"), hs = M.heights(dn);
    const ok = rails.length >= 10 && hand.length === 3 && [...rails, ...hand].every((x) => x[4] >= 0 && x[5] <= hs.u * 0.96);
    const atStart = rails.filter((x) => x[2] <= sb[0] && x[1] > sb[1] && x[3] < sb[3]), atEnd = rails.filter((x) => x[0] >= sb[2] && x[1] > sb[1] && x[3] < sb[3]);
    check("Kern 2.29 Treppe nach unten: Geländer an beiden Seiten und am Ende, der Einstieg bleibt offen", ok && atStart.length === 0 && atEnd.length >= 2 && rails.some((x) => x[3] <= sb[1]) && rails.some((x) => x[1] >= sb[3]), J([rails.length, hand.length, atStart.length, atEnd.length]));
  }
  // Umgedreht beginnt sie am anderen Ende: die unterste Stufe liegt dort
  const fl = M.applyFixes(g, { ops: [[...sb, "stairup"]], flips: [[(sb[0] + sb[2]) / 2, (sb[1] + sb[3]) / 2, 1]] });
  const sf = M.boxes(fl).filter((x) => x[6] === "stair");
  check("Kern 2.22 Treppe umgedreht: die erste Stufe liegt am anderen Ende", Math.abs(sf[0][2] - sb[2]) < 1e-6 && Math.abs(steps[0][0] - sb[0]) < 1e-6, J([steps[0], sf[0]]));
}

// ----- Teil 1j: Möbel (2.23.0, Wunsch des Nutzers 2026-12-17; ohne Browser) -----
{
  const p = P.userDoors(2), g = M.detectModel(wallGrid(p.img, p.W, p.H));
  const wall = M.boxes(M.applyFixes(g, {})).filter((x) => x[6] === "wall").length;
  const P0 = g.pieces[0], b = [P0.x0, P0.y0 - 30, P0.x0 + 140, P0.y0 + 30];
  // Teile eines Möbels: ohne Herkunft im neunten Feld, in einem Material der Möbel (seit 2.29.0; Rahmen und Glas der Fenster gehören nicht dazu)
  const own = (bx) => bx.filter((x) => !x[8] && M.isDecor(x[6]) && x[6] !== "frame");
  const kinds = {};
  for (const k of M.FURNITURE) {
    const m = M.applyFixes(g, { ops: [[...b, k]] });
    const bx = M.boxes(m), parts = own(bx);
    const n = (kd) => parts.filter((x) => x[6] === kd).length;
    kinds[k] = { walls: bx.filter((x) => x[6] === "wall").length, parts: parts.length, shadow: bx.filter((x) => x[6] === "shadow").length, n, top: Math.max(...parts.map((x) => x[5])), wallH: M.heights(m).wall, u: M.heights(m).u };
  }
  check("Kern 2.23 Möbel: keines schneidet eine Wand auf", Object.values(kinds).every((v) => v.walls === wall), J(kinds));
  // Seit 2.29.0 (Wunsch des Nutzers 2026-12-17: "mit viel mehr Liebe", "es ist alles nur angedeutet") aus vielen Teilen in eigenen Materialien
  const K = kinds;
  check("Kern 2.29 Möbel: Sofa mit Füssen, Polster (Unterbau, Rücken, zwei Armlehnen) und Kissen; Bett mit Kopfteil aus Eiche, Matratze, Decke und Kissen; Tisch mit Platte, vier Beinen und Zargen",
    K.sofa.n("walnut") === 4 && K.sofa.n("fabric") === 4 && K.sofa.n("cushion") >= 4 && K.bed.n("oak") === 2 && K.bed.n("duvet") === 1 && K.bed.n("linen") >= 3 && K.table.n("oak") === 5 && K.table.n("walnut") === 4, J(Object.fromEntries(Object.entries(K).map(([k, v]) => [k, v.parts]))));
  check("Kern 2.29 Möbel: Kommode und Schrank mit Korpus, Fronten und Griffen; Küche mit Arbeitsplatte aus Stein, Spüle, Kochfeld und Fronten; Kühlschrank aus Edelstahl mit zwei Türen",
    ["dresser", "wardrobe", "kitchen"].every((k) => K[k].n("white") >= 1 && K[k].n("front") >= 2 && K[k].n("steel") >= 2) && K.kitchen.n("stone") === 1 && K.kitchen.n("black") >= 2 && K.kitchen.n("steeldark") >= 5 && K.fridge.n("inox") === 1 && K.fridge.n("inoxfront") === 2);
  check("Kern 2.29 Möbel: jedes hat mindestens fünf Teile (ein TV-Gerät an der Wand drei: Halterung, Gehäuse, Bildschirm) und genau einen weichen Schatten im Boden", Object.entries(K).every(([k, v]) => v.parts >= (k === "tvset" ? 3 : 5) && v.shadow === 1), J(Object.fromEntries(Object.entries(K).map(([k, v]) => [k, [v.parts, v.shadow]]))));
  // 2.37.0 (Wunsch des Nutzers 2026-12-20: "Füge noch eine Pflanze und einen TV hinzu"): Fernseher auf einem Lowboard, Bildschirm nach vorn; Pflanze im Topf
  check("Kern 2.37 Fernseher: Lowboard (Füsse, Korpus, Fronten mit Griffen, Eichenplatte), darauf Fuss und Gehäuse in Schwarz und genau ein Bildschirm; Pflanze: Topf mit Rand, Erde, Stamm und Blätter in zwei Grüntönen",
    K.tv.n("walnut") === 4 && K.tv.n("white") === 1 && K.tv.n("front") >= 2 && K.tv.n("oak") === 1 && K.tv.n("black") === 3 && K.tv.n("screen") === 1
    && K.plant.n("pot") === 2 && K.plant.n("soil") === 1 && K.plant.n("walnut") === 1 && K.plant.n("leaf") === 4 && K.plant.n("leafdark") === 4, J({ tv: K.tv.parts, plant: K.plant.parts }));
  {
    const scr = (f) => { const m = M.applyFixes(g, { ops: [[200, 200, 340, 240, "tv"]], ...(f ? { flips: [[270, 220, f]] } : {}) }); const bx = M.boxes(m).filter((x) => !x[8]); const sc = bx.find((x) => x[6] === "screen"), body = bx.filter((x) => x[6] === "black").sort((a, b) => b[5] - b[4] - (a[5] - a[4]))[0]; return { sc, body, op: m.openings.find((o) => o.kind === "tv") }; };
    const a = scr(0), b = scr(2);
    check("Kern 2.37 Fernseher: der Bildschirm sitzt vor dem Gehäuse auf der Vorderseite (wie die Fronten), mit \"Umdrehen\" auf der anderen; er steht über der Platte", a.sc[1] >= a.body[3] - 1e-6 && b.sc[3] <= b.body[1] + 1e-6 && a.sc[4] > M.heights(M.applyFixes(g, {})).u * 0.47, J([a.sc, a.body, b.sc, b.body]));
    const u = M.heights(M.applyFixes(g, {})).u, ptop = (w) => Math.max(...M.boxes(M.applyFixes(g, { ops: [[200, 200, 200 + w, 200 + w, "plant"]] })).filter((x) => !x[8] && M.isDecor(x[6]) && x[6] !== "frame" && x[0] >= 200 - 1e-6 && x[2] <= 200 + w + 1e-6 && x[1] >= 200 - 1e-6 && x[3] <= 200 + w + 1e-6).map((x) => x[5])) / u;
    check("Kern 2.37 Pflanze: sie wächst mit ihrer Grösse (0,5 m breit etwa 1,1 m hoch), nie über 1,9 m", Math.abs(ptop(0.5 * u) - 1.1) < 0.02 && ptop(2.5 * u) <= 1.9 + 1e-6 && ptop(0.9 * u) > ptop(0.5 * u), J([ptop(0.5 * u), ptop(0.9 * u), ptop(2.5 * u)]));
  }
  // 2.38.0 (Wünsche des Nutzers 2026-12-21): Gestell ("Kellergestell") aus Kiefer, Kücheninsel ohne Spüle und Kochfeld, Pflanze auf einem Möbel, Duplizieren
  {
    const u = K.shelf.u, shelf = own(M.boxes(M.applyFixes(g, { ops: [[...b, "shelf"]] })));
    const posts = shelf.filter((x) => x[6] === "pine" && x[5] - x[4] > u * 1.5), boards = shelf.filter((x) => x[6] === "pine" && x[5] - x[4] < u * 0.03 && x[5] - x[4] > u * 0.015);
    check("Kern 2.38 Gestell: Pfosten aus Kiefer vorn und hinten an jedem Ende (je mit Fuss aus Stahl), Tablare in mindestens drei Höhen, Standardhöhe 1,8 m",
      posts.length >= 4 && posts.length % 2 === 0 && K.shelf.n("steel") === posts.length && boards.length >= 3 && Math.abs(K.shelf.top / u - 1.8) < 0.01, J({ posts: posts.length, boards: boards.length, top: K.shelf.top / u }));
    const isl = own(M.boxes(M.applyFixes(g, { ops: [[...b, "island"]] }))), st = isl.find((x) => x[6] === "stone"), body = isl.find((x) => x[6] === "white");
    check("Kern 2.38 Kücheninsel: Sockel, Unterschränke mit Fronten und Griffen, Arbeitsplatte aus Stein, die hinten übersteht; keine Spüle, kein Kochfeld, keine Oberschränke",
      K.island.n("stone") === 1 && K.island.n("white") === 1 && K.island.n("black") === 1 && K.island.n("front") >= 2 && K.island.n("steeldark") === 0 && K.island.top < u * 0.95
      && (st[3] - st[1]) * (st[2] - st[0]) > (body[3] - body[1]) * (body[2] - body[0]) + 1e-6, J(isl));
    // Pflanze auf einem Möbel: steht auf der obersten Fläche unter ihrer Mitte, ohne eigenen Schatten; daneben auf dem Boden
    const sb = [200, 200, 200 + 1.8 * u, 200 + 0.45 * u], pl = (cx, under) => { const r = 0.12 * u; const bx = M.boxes(M.applyFixes(g, { ops: [[...sb, under], [cx - r, 205, cx + r, 205 + 2 * r, "plant"]] })).filter((x) => !x[8]);
      const leaves = bx.filter((x) => ["pot", "soil", "leaf", "leafdark"].includes(x[6])); return { z0: Math.min(...leaves.map((x) => x[4])) / u, top: Math.max(...leaves.map((x) => x[5])) / u, shadows: bx.filter((x) => x[6] === "shadow").length, wall: M.heights(M.applyFixes(g, {})).wall / u }; };
    const on = pl(sb[0] + 0.9 * u, "sideboard"), off = pl(sb[2] + 0.4 * u, "sideboard"), sh = pl(sb[0] + 0.4 * u, "shelf");
    check("Kern 2.38 Pflanze auf einem Möbel: auf dem Sideboard steht sie auf seiner Platte (0,77 m) und wirft keinen eigenen Schatten; daneben auf dem Boden; auf dem Gestell auf dem obersten Tablar, nie über die Decke",
      Math.abs(on.z0 - 0.765) < 0.005 && on.shadows === 1 && Math.abs(off.z0) < 1e-6 && off.shadows === 2 && Math.abs(sh.z0 - 1.8) < 0.005 && sh.top < sh.wall, J({ on, off, sh }));
    // Umgedrehtes Sideboard mit Pflanze genau über seinem Punkt in `flips` (seine Mitte): der Punkt gehört dem Sideboard, auch nach Verschieben oder Löschen
    // der Pflanze; die Teile der Pflanze folgen in boxes() direkt dem Sideboard (ein Stück mit ihm), auch wenn sie in `ops` vorher steht
    {
      const sbx = [300, 300, 300 + Math.round(1.8 * u), 300 + Math.round(0.45 * u)], cx = Math.round((sbx[0] + sbx[2]) / 2), cy = Math.round((sbx[1] + sbx[3]) / 2), r = Math.round(0.15 * u);
      const fx = { ops: [[cx - r, cy - r, cx + r, cy + r, "plant"], [100, 100, 100 + Math.round(1.6 * u), 100 + Math.round(0.45 * u), "tv"], [...sbx, "sideboard"]], flips: [[cx, cy, 3]] };
      const m = M.applyFixes(g, fx), ip = m.openings.findIndex((o) => o.manual === 0), is = m.openings.findIndex((o) => o.manual === 2);
      const mv = M.reshapeOp(fx, m, ip, [cx - r + 5, cy - r, cx + r + 5, cy + r], 1000), dr = M.dropFlips(fx.flips, m, ip);
      const after = M.applyFixes(g, { ...fx, ...mv });
      const bx = M.boxes(m).filter((x) => !x[8]), kinds = bx.map((x) => x[6]);
      const lastSb = kinds.lastIndexOf("oak"), firstPot = kinds.indexOf("pot"), tvAt = kinds.indexOf("screen");
      check("Kern 2.38 Pflanze auf umgedrehtem Sideboard: das Umdrehen gehört dem Sideboard (nie der Pflanze), bleibt beim Verschieben und Löschen der Pflanze; ihre Teile folgen direkt dem Sideboard",
        m.openings[is].flip === 3 && !m.openings[ip].flip && J(dr) === J(fx.flips) && after.openings.find((o) => o.manual === 2).flip === 3 && !after.openings.find((o) => o.manual === 0).flip
        && firstPot > lastSb && firstPot > tvAt && kinds.slice(lastSb + 1, firstPot).every((k) => k !== "shadow"), J({ sb: m.openings[is].flip, plant: m.openings[ip].flip, dr, mv: mv?.flips, lastSb, firstPot, tvAt }));
    }
    // Pflanzen wandern mit, wenn ihr Möbel verschoben wird (Wunsch des Nutzers 2026-12-21); eine daneben bleibt, Ziehen an einem Griff nimmt sie nicht mit
    {
      const sbx = [300, 300, 300 + Math.round(1.8 * u), 300 + Math.round(0.45 * u)], r = Math.round(0.12 * u), cy = Math.round((sbx[1] + sbx[3]) / 2);
      const fx = { ops: [[...sbx, "sideboard"], [sbx[0] + 20 - r, cy - r, sbx[0] + 20 + r, cy + r, "plant"], [sbx[2] + 40, cy - r, sbx[2] + 40 + 2 * r, cy + r, "plant"]] };
      const m = M.applyFixes(g, fx), is = m.openings.findIndex((o) => o.manual === 0);
      const mv = (b) => M.carryPlants(M.reshapeOp(fx, m, is, b, 1000).ops, m, is, b);
      const moved = mv([sbx[0] + 30, sbx[1] - 12, sbx[2] + 30, sbx[3] - 12]), grown = mv([sbx[0], sbx[1], sbx[2] + 30, sbx[3]]), edge = mv([0, sbx[1], sbx[2] - sbx[0], sbx[3]]);
      check("Kern 2.38 Pflanze wandert mit: verschiebt man das Sideboard, geht die Pflanze darauf denselben Weg, die daneben bleibt; grösser gezogen bleibt alles; nie aus dem Plan",
        J(moved[1]) === J([fx.ops[1][0] + 30, fx.ops[1][1] - 12, fx.ops[1][2] + 30, fx.ops[1][3] - 12, "plant"]) && J(moved[2]) === J(fx.ops[2]) && J(grown[1]) === J(fx.ops[1]) && edge[1][0] >= 0 && edge[1][0] === fx.ops[1][0] - sbx[0],
        J({ moved, grown, edge }));
    }
    // TV-Gerät (2.39.0, Wunsch des Nutzers 2026-12-21: "ein TV, Wandmontage oder auf Möbel"): auf dem Sideboard steht es auf seiner Platte und schaut
    // wie das Sideboard (auch umgedreht), dessen Umdrehen bleibt seins; an einer Wand hängt es mit der Mitte auf 1,25 m und schaut von ihr weg
    {
      const sbx = [300, 300, 300 + Math.round(1.8 * u), 300 + Math.round(0.45 * u)], cx = Math.round((sbx[0] + sbx[2]) / 2), cy = Math.round((sbx[1] + sbx[3]) / 2);
      const tw = Math.round(0.6 * u), td = Math.round(0.12 * u);
      const tvOn = (flip) => { const fx = { ops: [[...sbx, "sideboard"], [cx - tw, cy - td, cx + tw, cy + td, "tvset"]], ...(flip ? { flips: [[cx, cy, flip]] } : {}) };
        const m = M.applyFixes(g, fx), bx = M.boxes(m).filter((x) => !x[8]); const sc = bx.find((x) => x[6] === "screen"), body = bx.filter((x) => x[6] === "black").sort((a, c) => c[5] - c[4] - (a[5] - a[4]))[0];
        const tvParts = bx.filter((x) => ["black", "screen"].includes(x[6])); return { sc, body, z0: Math.min(...tvParts.map((x) => x[4])) / u, sbFlip: m.openings.find((o) => o.manual === 0).flip || 0, shadows: bx.filter((x) => x[6] === "shadow").length }; };
      const a = tvOn(0), b2 = tvOn(2);
      check("Kern 2.39 TV-Gerät auf dem Sideboard: steht auf seiner Platte (0,77 m), ohne eigenen Schatten, der Bildschirm vorn wie die Fronten des Sideboards; ist das Sideboard umgedreht, schaut es mit, das Umdrehen bleibt beim Sideboard",
        Math.abs(a.z0 - 0.765) < 0.005 && a.shadows === 1 && a.sc[1] >= a.body[3] - 1e-6 && b2.sc[3] <= b2.body[1] + 1e-6 && b2.sbFlip === 2, J({ a, b2 }));
      const wp = g.pieces.find((p) => p.x1 - p.x0 > 6 * (p.y1 - p.y0) && p.x1 - p.x0 > tw * 2.5);
      const wall = (above) => { const x0 = Math.round(wp.x0 + tw * 0.2), y = above ? Math.round(wp.y0 - 2 - 2 * td) : Math.round(wp.y1 + 2);
        const m = M.applyFixes(g, { ops: [[x0, y, x0 + 2 * tw, y + 2 * td, "tvset"]] }); const bx = M.boxes(m).filter((x) => !x[8]); const sc = bx.find((x) => x[6] === "screen");
        return { sc, y, mid: y + td, zc: (sc[4] + sc[5]) / 2 / u, sh: bx.filter((x) => x[6] === "shadow").map((x) => (x[2] - x[0]) * (x[3] - x[1])) }; };
      const below = wall(false), above = wall(true);
      check("Kern 2.39 TV-Gerät an der Wand: hängt nahe der Wand, die Mitte des Bilds auf 1,25 m, der Bildschirm schaut von der Wand weg (unter und über einer Wand); kein Schatten auf dem Boden",
        below.sc[1] < below.mid && above.sc[3] > above.mid && Math.abs(below.zc - 1.25) < 0.01 && Math.abs(above.zc - 1.25) < 0.01 && J(below.sh) === J([0]), J({ below, above }));
    }
    // Duplizieren: derselbe Eintrag (Art, eigene Höhe) an einem anderen Ort, dasselbe Umdrehen; nie über dem Original
    const fx = { ops: [[300, 300, 400, 340, "wardrobe", 150]], flips: [[350, 320, 3]] }, m0 = M.applyFixes(g, fx), i0 = m0.openings.findIndex((o) => o.manual === 0);
    const cp = M.copyOp(fx, m0, i0, [420, 300, 520, 340], 1000), over = M.copyOp(fx, m0, i0, [380, 300, 480, 340], 1000), m1 = cp && M.applyFixes(g, { ...fx, ...cp });
    const twin = m1 && m1.openings.find((o) => o.manual === 1), orig = m1 && m1.openings.find((o) => o.manual === 0);
    check("Kern 2.38 Duplizieren: die Kopie trägt Art, eigene Höhe und Umdrehen des Originals, das Original bleibt; über dem Original oder ausserhalb des Plans nie",
      cp && J(cp.ops[1]) === J([420, 300, 520, 340, "wardrobe", 150]) && twin.flip === 3 && orig.flip === 3 && twin.hcm === 150 && over === null && M.copyOp(fx, m0, i0, [950, 300, 1050, 340], 1000) === null, J({ cp, twin, orig }));
  }
  check("Kern 2.23 Möbel: jedes bleibt unter der Decke, der Schrank ist das höchste", Object.values(kinds).every((v) => v.top < v.wallH) && M.FURNITURE.every((k) => kinds.wardrobe.top >= kinds[k].top), J(Object.fromEntries(Object.entries(K).map(([k, v]) => [k, v.top]))));
  // Jedes Teil bleibt im Rechteck des Möbels und zwischen Boden und Decke, in jeder Grösse, Richtung und Drehung; nie zwei Teile verschiedener Art in
  // derselben Fläche mit derselben Richtung (das Bild flimmerte dort)
  {
    const mpu = M.applyFixes(g, {}).mpu;
    const faces = (x) => [["x", x[0], -1, [x[1], x[3], x[4], x[5]]], ["x", x[2], 1, [x[1], x[3], x[4], x[5]]], ["y", x[1], -1, [x[0], x[2], x[4], x[5]]], ["y", x[3], 1, [x[0], x[2], x[4], x[5]]], ["z", x[5], 1, [x[0], x[2], x[1], x[3]]]];
    const over = (a, c) => Math.min(a[1], c[1]) - Math.max(a[0], c[0]) > 1e-4 && Math.min(a[3], c[3]) - Math.max(a[2], c[2]) > 1e-4;
    const bad = [];
    for (const k of M.FURNITURE) for (const sc of [0.25, 1, 1.6]) for (const turn of [false, true]) for (const f of [0, 1, 2, 3]) {
      let [w, d] = M.FURN_SIZE[k].map((v) => (v * sc) / mpu);
      if (turn) [w, d] = [d, w];
      const r = [300 - w / 2, 250 - d / 2, 300 + w / 2, 250 + d / 2];
      const m = M.applyFixes(g, { ops: [[...r, k]], ...(f ? { flips: [[300, 250, f]] } : {}) });
      const o = m.openings.find((x) => x.kind === k), hs = M.heights(m);
      const parts = M.boxes(m).filter((x) => !x[8] && M.isDecor(x[6]) && x[6] !== "frame");
      for (const x of parts) if (x[0] < o.x0 - 1e-6 || x[2] > o.x1 + 1e-6 || x[1] < o.y0 - 1e-6 || x[3] > o.y1 + 1e-6 || x[4] < 0 || x[5] > hs.wall || !(x[2] > x[0] && x[3] > x[1] && x[5] > x[4])) bad.push([k, sc, turn, f, "aussen", x[6]]);
      for (let i = 0; i < parts.length; i += 1) for (let j = i + 1; j < parts.length; j += 1) {
        if (parts[i][6] === parts[j][6]) continue;
        for (const fa of faces(parts[i])) for (const fb of faces(parts[j])) if (fa[0] === fb[0] && fa[2] === fb[2] && Math.abs(fa[1] - fb[1]) < 1e-4 && over(fa[3], fb[3])) bad.push([k, sc, turn, f, parts[i][6], parts[j][6]]);
      }
    }
    check("Kern 2.29 Möbel: jedes Teil bleibt im Rechteck und unter der Decke, keine zwei Materialien in derselben Fläche (in jeder Grösse und Richtung)", bad.length === 0, J(bad.slice(0, 6)));
    // "Umdrehen" wirkt in 3D wie auf der Karte: Bit 2 spiegelt jedes Möbel in der Tiefe (auch die Küche: Fronten, Armatur, Oberschränke), Bit 1 in der
    // Länge, ausser Küche und Esstisch (sie rechnen wie ihre Karte vom Anfang des Rechtecks)
    const shape = (k, f) => {
      const r = [300 - 60, 250 - 30, 300 + 60, 250 + 30];
      const m = M.applyFixes(g, { ops: [[...r, k]], ...(f ? { flips: [[300, 250, f]] } : {}) });
      return { m, list: M.boxes(m).filter((x) => !x[8] && M.isDecor(x[6]) && x[6] !== "frame") };
    };
    const key = (x, mx, my) => { const [x0, x1] = mx ? [600 - x[2], 600 - x[0]] : [x[0], x[2]], [y0, y1] = my ? [500 - x[3], 500 - x[1]] : [x[1], x[3]]; return [x0, y0, x1, y1, x[4], x[5]].map((v) => v.toFixed(2)).join(",") + x[6]; };
    const same = (a, b, mx, my) => J(a.map((x) => key(x, mx, my)).sort()) === J(b.map((x) => key(x, false, false)).sort());
    const mir = [];
    for (const k of M.FURNITURE) {
      if (M.TOPPERS.includes(k)) continue; // Pflanze und TV-Gerät (2.39.0): ohne "Umdrehen", ihre Richtung folgt ihrer Lage (Teil "Kern 2.39")
      const s0 = shape(k, 0), s2 = shape(k, 2), s1 = shape(k, 1);
      if (!same(s0.list, s2.list, false, true)) mir.push([k, 2]);
      const len = !["kitchen", "dining"].includes(k);
      if (len ? !same(s0.list, s1.list, true, false) : !same(s0.list, s1.list, false, false)) mir.push([k, 1]);
    }
    check("Kern 2.29 Möbel: \"Umdrehen\" spiegelt in 3D wie auf der Karte (Tiefe immer, Länge ausser Küche und Esstisch)", mir.length === 0, J(mir));
  }
  // Eigene Höhe (2.31.0, Wunsch des Nutzers 2026-12-17): Schrank, Kommode, Sideboard und Kühlschrank so hoch wie eingestellt, nie über die Decke; die
  // Höhe bleibt beim Verschieben; andere Möbel kennen sie nicht; "Standard" (ohne Wert) ergibt dieselben Teile wie bis 2.30.x
  {
    const mpu = M.applyFixes(g, {}).mpu;
    const tall = (k, cm) => { const r = [300, 250, 300 + Math.round(1.2 / mpu), 250 + Math.round(0.6 / mpu)]; const m = M.applyFixes(g, { ops: [[...r, k, ...(cm ? [cm] : [])]] }); const parts = M.boxes(m).filter((x) => !x[8] && M.isDecor(x[6]) && x[6] !== "frame"); return { top: +(Math.max(...parts.map((x) => x[5])) * m.mpu).toFixed(3), parts, m, wall: M.heights(m).wall * m.mpu }; };
    const got = ["wardrobe", "dresser", "sideboard", "fridge"].map((k) => [k, tall(k, 120).top]);
    const low = tall("fridge", 85), high = tall("wardrobe", 400), dr = tall("dresser", 150);
    check("Kern 2.31 Möbel: Schrank, Kommode, Sideboard und Kühlschrank so hoch wie eingestellt (1,20 m)", got.every(([, t]) => Math.abs(t - 1.2) < 0.002), J(got));
    check("Kern 2.31 Möbel: ein Kühlschrank unter 1,2 m hat eine Tür, ein Schrank über der Decke endet darunter, eine hohe Kommode hat mehr Schubladen",
      low.parts.filter((x) => x[6] === "inoxfront").length === 1 && high.top < high.wall && dr.parts.filter((x) => x[6] === "front").length > tall("dresser").parts.filter((x) => x[6] === "front").length, J([low.top, high.top, high.wall]));
    const same = ["wardrobe", "dresser", "sideboard", "fridge"].every((k) => { const a = tall(k).top; return a > 0.5; });
    check("Kern 2.31 Möbel: ohne eigenen Wert die Standardhöhe (Schrank 2,10 m, Kommode 0,87 m, Sideboard 0,77 m, Kühlschrank 1,85 m)", same && Math.abs(tall("wardrobe").top - 2.1) < 0.002 && Math.abs(tall("dresser").top - 0.87) < 0.002 && Math.abs(tall("sideboard").top - 0.765) < 0.002 && Math.abs(tall("fridge").top - 1.85) < 0.002);
    const ops = [[300, 250, 400, 300, "wardrobe", 150], [500, 250, 600, 300, "sofa"]];
    const ok = J(M.setOpHeight(ops, 0, null)[0]) === J([300, 250, 400, 300, "wardrobe"]) && J(M.setOpHeight(ops, 1, 120)[1]) === J(ops[1]) && J(M.setOpHeight(ops, 0, 5000)[0]) === J([300, 250, 400, 300, "wardrobe", 400]);
    const mw = M.applyFixes(g, { ops: [ops[0]] }), wi = mw.openings.findIndex((o) => o.kind === "wardrobe");
    const moved = M.reshapeOp({ ops: [ops[0]] }, mw, wi, [320, 260, 420, 310], p.H);
    check("Kern 2.31 Möbel: die Höhe setzt nur bei den vier Arten, \"Standard\" nimmt sie weg, beim Verschieben bleibt sie; ein Sofa mit Höhe gilt nicht", ok && moved && J(moved.ops[0]) === J([320, 260, 420, 310, "wardrobe", 150]) && M.applyFixes(g, { ops: [[300, 250, 400, 300, "sofa", 120]] }).openings.every((o) => o.kind !== "sofa"), J(moved));
  }
  // Türblatt (2.34.0, Wunsch des Nutzers 2026-12-18): eine Tür ohne Sensor trägt ein festes Blatt (Art "frame" mit Ecken, so hoch wie der Sturz): geschlossen
  // liegt es in der Öffnung, angelehnt (35°) und offen (75°) schwingt es zur Seite, auf der die Tür aufgeht; eine Tür mit Sensor (paneless) zeichnet keins
  {
    const m0 = M.applyFixes(g, {});
    const di = m0.openings.findIndex((o) => o.kind === "door");
    const d0 = m0.openings[di], c = [(d0.x0 + d0.x1) / 2, (d0.y0 + d0.y1) / 2];
    const others = new Set(m0.openings.map((o, i) => (o.kind === "door" && i !== di ? i : -1)).filter((i) => i >= 0)); // die übrigen Türen zeichnen kein Blatt: ein einziges bleibt
    const leafIn = (fl, extra = {}) => {
      const m = M.applyFixes(g, fl ? { flips: [[c[0], c[1], fl]] } : {});
      extra = { paneless: new Set([...others, ...(extra.paneless || [])]) };
      const hs = M.heights(m, 250);
      const bx = M.boxes(m, 250, M.M3, extra).filter((x) => x[6] === "frame" && x[7] && Math.abs(x[5] - hs.lintel) < 1e-6 && x[4] === 0);
      return { m, di, bx, op: m.openings[di] };
    };
    const away = (r, ref = r) => { const n = M.hingeOf(ref.op); if (!r.bx.length) return null; const v = r.bx[0][7].map((q) => (q[0] - n.x) * n.nx + (q[1] - n.y) * n.ny); return v.reduce((m, x) => (Math.abs(x) > Math.abs(m) ? x : m), 0); };
    const c0 = leafIn(0), c1 = leafIn(8), c2 = leafIn(16), cs = leafIn(0, { paneless: new Set([di]) });
    check("Kern 2.34 Türblatt: ohne Angabe zeichnet jede Tür ohne Sensor ihr Blatt (mehr als eines im Plan)", M.boxes(m0, 250).filter((x) => x[6] === "frame" && x[7] && x[4] === 0).length === m0.openings.filter((o) => o.kind === "door").length, J(m0.openings.filter((o) => o.kind === "door").length));
    const len = M.hingeOf(c0.op).r;
    check("Kern 2.34 Türblatt: eine Tür ohne Sensor hat ein geschlossenes Blatt in der Öffnung (flach, so lang wie die Tür), eine mit Sensor keins",
      c0.bx.length === 1 && Math.abs(away(c0)) < 3 && c0.bx[0][7].length === 4 && cs.bx.length === 0, J([c0.bx.length, away(c0), cs.bx.length]));
    const a1 = away(c1), a2 = away(c2);
    check("Kern 2.34 Türblatt: angelehnt schwingt es um 35° zur Seite, offen um 75° (sin 35° und sin 75° der Türbreite)", Math.abs(a1 - len * Math.sin((35 * Math.PI) / 180)) < len * 0.08 && Math.abs(a2 - len * Math.sin((75 * Math.PI) / 180)) < len * 0.08 && a1 > 5 && a2 > a1, J([len, a1, a2]));
    check("Kern 2.34 Türblatt: die Wahl steht im Öffnungsobjekt (leaf 0, 1, 2)", (c0.op.leaf ?? 0) === 0 && c1.op.leaf === 1 && c2.op.leaf === 2, J([c0.op.leaf, c1.op.leaf, c2.op.leaf]));
    check("Kern 2.34 Türblatt: leafOf und validFlip: 0, 8 bis 15 = angelehnt, 16 bis 23 = offen, 24 und mehr ungültig",
      M.leafOf(0) === 0 && M.leafOf(8) === 1 && M.leafOf(11) === 1 && M.leafOf(16) === 2 && M.leafOf(23) === 2 && M.validFlip(23) && !M.validFlip(24) && !M.validFlip(0) && !M.validFlip(7.5), J([M.leafOf(11), M.validFlip(24)]));
    // Mit Anschlag am anderen Ende (Bit 1) und offen (16) steht das Blatt am anderen Ende, immer auf der Aufgehseite
    const c3 = leafIn(17), c4 = leafIn(18);
    check("Kern 2.34 Türblatt: Anschlag (Bit 1) und Seite (Bit 2) wirken weiter; offen mit Seite 2 schwingt auf die andere Seite",
      c3.bx.length === 1 && c4.bx.length === 1 && Math.sign(away(c4, c0)) === -Math.sign(away(c2, c0)) && Math.abs(c3.bx[0][0] - c2.bx[0][0]) + Math.abs(c3.bx[0][1] - c2.bx[0][1]) + Math.abs(c3.bx[0][2] - c2.bx[0][2]) + Math.abs(c3.bx[0][3] - c2.bx[0][3]) > 1, J([away(c2, c0), away(c4, c0)]));
    // Verschieben, Ziehen und Drehen einer von Hand gesetzten Tür behält das Blatt
    const mo = M.applyFixes(g, { ops: [[300, 250, 300 + Math.round(0.9 / M.applyFixes(g, {}).mpu), 258, "door"]], flips: [[300 + Math.round(0.45 / M.applyFixes(g, {}).mpu), 254, 16]] });
    const oi = mo.openings.findIndex((o) => o.manual === 0);
    check("Kern 2.34 Türblatt: eine von Hand gesetzte Tür trägt das Blatt (offen) wie eine erkannte", oi >= 0 && mo.openings[oi].leaf === 2 && M.boxes(mo).some((x) => x[6] === "frame" && x[7] && x[4] === 0), J(mo.openings[oi]));
    // Verschieben und Ziehen behält das Blatt (Bit 16), auch zusammen mit Anschlag und Seite (Bit 1, 2)
    const u0 = Math.round(0.9 / M.applyFixes(g, {}).mpu), dop = [300, 250, 300 + u0, 258, "door"];
    const fx = { ops: [dop], flips: [[300 + u0 / 2, 254, 19]] }, m19 = M.applyFixes(g, fx);
    const mv = M.reshapeOp(fx, m19, m19.openings.findIndex((o) => o.manual === 0), [320, 262, 320 + u0 + 10, 270], p.H);
    check("Kern 2.34 Türblatt: Verschieben und Ziehen einer gesetzten Tür behält das Blatt (offen, mit Anschlag und Seite = 19)", mv && mv.flips.length === 1 && mv.flips[0][2] === 19, J(mv?.flips));
  }
  // L-Sofa (2.32.0, Wunsch des Nutzers 2026-12-18): Rücken über die ganze Länge, Liege am anderen Ende bis nach vorn; "Liege auf der anderen Seite" (Bit 1)
  // spiegelt die Länge, "Umdrehen" (Bit 3) dreht ganz; alle Teile bleiben im Rechteck und unter der Decke
  {
    const mpu = M.applyFixes(g, {}).mpu;
    const r = [300, 250, 300 + Math.round(2.6 / mpu), 250 + Math.round(1.6 / mpu)], c = [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
    const look = (fl) => {
      const m = M.applyFixes(g, { ops: [[...r, "sofal"]], ...(fl ? { flips: [[c[0], c[1], fl]] } : {}) });
      const parts = M.boxes(m).filter((x) => !x[8] && M.isDecor(x[6]) && x[6] !== "frame" && x[6] !== "shadow");
      const base = parts.filter((x) => x[6] === "fabric" && Math.abs(x[4] * m.mpu - 0.1) < 0.002 && Math.abs(x[5] * m.mpu - 0.3) < 0.002);
      let A = 0, X = 0, Y = 0;
      for (const x of base) { const a = (x[2] - x[0]) * (x[3] - x[1]); A += a; X += a * ((x[0] + x[2]) / 2 - c[0]); Y += a * ((x[1] + x[3]) / 2 - c[1]); }
      const inside = parts.every((x) => x[0] >= r[0] - 0.01 && x[2] <= r[2] + 0.01 && x[1] >= r[1] - 0.01 && x[3] <= r[3] + 0.01 && x[5] <= (m.wallH ?? 1e9) + 1e-6);
      return { area: A / ((r[2] - r[0]) * (r[3] - r[1])), cx: X / A, cy: Y / A, n: parts.length, inside, cushions: parts.filter((x) => x[6] === "cushion").length };
    };
    const a0 = look(0), a1 = look(1), a2 = look(2), a3 = look(3);
    check("Kern 2.32 L-Sofa: ein L, nicht das ganze Rechteck (Sitz und Liege rund 2/3 der Fläche), mit Kissen, alle Teile im Rechteck", a0.area > 0.55 && a0.area < 0.85 && a0.n > 12 && a0.cushions >= 5 && a0.inside, J(a0));
    const sg = (v) => Math.sign(Math.round(v * 100) / 100);
    check("Kern 2.32 L-Sofa: \"Liege auf der anderen Seite\" spiegelt die Länge, die Tiefe bleibt; \"Umdrehen\" dreht beides; die Fläche bleibt gleich",
      a0.cx !== 0 && sg(a1.cx) === -sg(a0.cx) && sg(a1.cy) === sg(a0.cy) && sg(a2.cx) === sg(a0.cx) && sg(a2.cy) === -sg(a0.cy) && sg(a3.cx) === -sg(a0.cx) && sg(a3.cy) === -sg(a0.cy) && [a1, a2, a3].every((a) => Math.abs(a.area - a0.area) < 0.001 && a.inside), J([a0, a1, a2, a3]));
  }
  // Geländer der Treppe (2.32.0, Wunsch des Nutzers 2026-12-18): Art (keines, Glas, Stäbe, Mauer) und Seiten (links, rechts, Ende, Anfang), nach oben und unten
  {
    const mpu = M.applyFixes(g, {}).mpu;
    const rect = (kind) => [300, 250, 300 + Math.round(1.0 / mpu), 250 + Math.round(2.6 / mpu)]; // Lauf entlang y
    const RK = { bars: ["rail", "oak"], glass: ["glass", "steel"], wall: ["white", "stone"] };
    // Nur die Quader des Geländers: alles, was die Treppe mit Wert 0 (keines) nicht auch hat (der Plan hat Wände, Rahmen und Glas von Fenstern)
    const kd = (x) => J(x.slice(0, 7));
    const base = {};
    for (const kind of ["stairup", "stairdown"]) base[kind] = new Set(M.boxes(M.applyFixes(g, { ops: [[...rect(kind), kind, 0]] })).map(kd));
    const all = (kind, code) => { const op = [...rect(kind), kind, ...(code === undefined ? [] : [code])]; const m = M.applyFixes(g, { ops: [op] }); return { m, b: M.boxes(m).filter((x) => !base[kind].has(kd(x))) }; };
    const kindsOf = (bx) => [...new Set(bx.map((x) => x[6]))].sort();
    // Standard wie bis 2.31.x: nach unten Stäbe links, rechts und am Ende, nach oben keins
    const rd = M.railOf({ kind: "stairdown" }), ru = M.railOf({ kind: "stairup" });
    check("Kern 2.32 Geländer: Standard nach unten Stäbe links, rechts und am Ende, nach oben keins; Code aus Art und Seiten", rd.type === 1 && J(rd.sides) === J(["left", "right", "end"]) && ru.type === 0 && ru.sides.length === 0 && M.railCode(2, ["left", "start"]) === 2 + 4 * (1 + 8)
      && J(M.railOf({ kind: "stairup", rail: 38 })) === J({ code: 38, type: 2, sides: ["left", "start"] }) && M.railOf({ kind: "stairup", rail: 99 }).code === 0, J([rd, ru]));
    const dn = (code) => all("stairdown", code), up = (code) => all("stairup", code);
    const standard = dn().b, none = dn(0).b;
    check("Kern 2.32 Geländer: ohne Wert wie bisher (Stäbe und Eichenhandlauf), mit Wert 0 keines", J(kindsOf(standard)) === J(["oak", "rail"]) && none.length === 0 && up().b.length === 0 && up(0).b.length === 0 && standard.length > 20, J([kindsOf(standard), none.length, standard.length]));
    const kinds = {};
    for (const [name, t] of [["bars", 1], ["glass", 2], ["wall", 3]]) { kinds[name] = [kindsOf(dn(t + 4 * 15).b), kindsOf(up(t + 4 * 3).b)]; }
    check("Kern 2.32 Geländer: Stäbe (Stäbe und Eiche), Glas (Glas und Stahl), Mauer (Weiss und Stein), nach unten wie nach oben", ["bars", "glass", "wall"].every((k) => kinds[k].every((got) => J(got) === J([...RK[k]].sort()))), J(kinds));
    // Seiten: links und rechts liegen auf den beiden Längsseiten, zusammen wie beide; Ende und Anfang quer an den Enden, jede Seite einzeln wählbar
    const key = (b) => J(b.map((x) => x.slice(0, 7)).sort());
    const ctr = (op) => [(op[0] + op[2]) / 2, (op[1] + op[3]) / 2];
    const sideBoxes = (kind, t, sides) => dn === null ? [] : all(kind, M.railCode(t, sides)).b;
    const L = sideBoxes("stairdown", 2, ["left"]), Rr = sideBoxes("stairdown", 2, ["right"]), both = sideBoxes("stairdown", 2, ["left", "right"]), E = sideBoxes("stairdown", 2, ["end"]), S0 = sideBoxes("stairdown", 2, ["start"]);
    const cxm = (bx) => bx.reduce((a, x) => a + (x[0] + x[2]) / 2, 0) / bx.length, cym = (bx) => bx.reduce((a, x) => a + (x[1] + x[3]) / 2, 0) / bx.length;
    const mid = ctr(rect("stairdown"));
    // "Links" ist links in Gehrichtung vom Anfang zum Ende (die Linksnormale zu (ux, uy) ist (uy, -ux) bei nach unten wachsendem y), nie nach der Karte
    const stH = M.hingeOf(all("stairdown", 0).m.openings.find((o) => o.kind === "stairdown")), ln = [stH.uy, -stH.ux];
    const side = (bx) => (cxm(bx) - mid[0]) * ln[0] + (cym(bx) - mid[1]) * ln[1];
    check("Kern 2.32 Geländer: \"links\" und \"rechts\" sind die beiden Längsseiten (gegenüber, zusammen wie beide), \"Ende\" und \"Anfang\" quer an den beiden Enden",
      L.length > 0 && Rr.length > 0 && side(L) > 10 && side(Rr) < -10 && Math.sign(cxm(L) - mid[0]) === -Math.sign(cxm(Rr) - mid[0]) && Math.abs(cym(L) - mid[1]) < 8 && key([...L, ...Rr]) === key(both) && E.length > 0 && S0.length > 0
      && Math.sign(cym(E) - mid[1]) === -Math.sign(cym(S0) - mid[1]) && Math.abs(cxm(E) - mid[0]) < 8 && !L.some((x) => E.some((y) => key([x]) === key([y]))), J([cxm(L) - mid[0], cxm(Rr) - mid[0], cym(E) - mid[1], cym(S0) - mid[1]]));
    // Nach oben: das Geländer steigt mit den Stufen und bleibt unter der Decke
    const u = up(1 + 4 * 3), wallZ = u.m.wallH ?? Math.max(...M.boxes(u.m).filter((x) => x[6] === "stair").map((x) => x[5]));
    const tops = u.b.filter((x) => x[6] === "oak").map((x) => x[5]).sort((a, b) => a - b);
    check("Kern 2.32 Geländer: nach oben steigt das Geländer mit den Stufen und bleibt unter der Decke", tops.length > 6 && tops[0] < tops.at(-1) && new Set(tops.map((v) => Math.round(v * 1000))).size > 4 && tops.at(-1) < wallZ, J([tops.length, tops[0], tops.at(-1), wallZ]));
    // Speichern: der Standard wird nie gespeichert, nur Treppen, ein Verschieben behält es
    const ops = [[300, 250, 360, 400, "stairdown"], [400, 250, 460, 400, "sofa"]];
    const set = (k, c) => M.setOpRail(ops, k, c);
    const ms = M.applyFixes(g, { ops: [[300, 250, 360, 400, "stairup", 14]] }), si = ms.openings.findIndex((o) => o.kind === "stairup");
    const moved = M.reshapeOp({ ops: [[300, 250, 360, 400, "stairup", 14]] }, ms, si, [320, 260, 380, 410], p.H);
    check("Kern 2.32 Geländer: der Standard wird nicht gespeichert, nur Treppen tragen es, beim Verschieben bleibt es, ein ungültiger Wert gilt nicht",
      J(set(0, 62)[0]) === J([300, 250, 360, 400, "stairdown", 62]) && J(set(0, 29)[0]) === J(ops[0]) && J(set(0, null)[0]) === J(ops[0]) && J(set(1, 14)[1]) === J(ops[1]) && J(set(0, 64)[0]) === J(ops[0])
      && moved && J(moved.ops[0]) === J([320, 260, 380, 410, "stairup", 14]) && M.applyFixes(g, { ops: [[300, 250, 360, 400, "stairup", 64]] }).openings.every((o) => o.kind !== "stairup")
      && M.applyFixes(g, { ops: [[300, 250, 360, 400, "stairup", 14]] }).openings.find((o) => o.kind === "stairup")?.rail === 14, J([set(0, 62)[0], moved?.ops?.[0]]));
  }
  // Kategorien (2.30.0, Entscheid des Nutzers 2026-12-17): jedes Möbel in genau einer, in der Reihenfolge Wohnen, Schlafen, Küche, Bad
  {
    const all = Object.values(M.FURN_CATS).flat();
    check("Kern 2.30 Kategorien: Wohnen, Schlafen, Küche, Bad; jedes Möbel in genau einer", J(Object.keys(M.FURN_CATS)) === J(["living", "sleeping", "kitchen", "bath"]) && all.length === M.FURNITURE.length && M.FURNITURE.every((k) => all.includes(k)) && M.furnCat("bathtub") === "bath" && M.furnCat("dining") === "living" && M.furnCat("fridge") === "kitchen", J(M.FURN_CATS));
  }
  // Esstisch (2.30.0, Entscheid des Nutzers 2026-12-17: "6 Stühle, nur an den langen Kanten"): auch tiefer als breit stehen die Stühle an den langen Kanten
  {
    const r = [b[0], b[1], b[0] + 120, b[1] + 220];
    const md = M.applyFixes(g, { ops: [[...r, "dining"]] }), u = M.heights(md).u;
    const posts = own(M.boxes(md)).filter((x) => x[6] === "oak" && Math.abs(x[5] - 0.88 * u) < 1e-6);
    const top = own(M.boxes(md)).find((x) => x[6] === "oak" && Math.abs(x[4] - 0.72 * u) < 1e-6);
    check("Kern 2.30 Esstisch: tiefer als breit stehen die sechs Stühle an den langen Kanten (links und rechts), der Tisch ist länger als breit", posts.length === 12 && posts.filter((x) => Math.abs(x[0] - r[0]) < 1e-6).length === 6 && posts.filter((x) => Math.abs(x[2] - r[2]) < 1e-6).length === 6 && top && top[3] - top[1] > top[2] - top[0], J([posts.length, top]));
  }
  // Esstisch (2.25.0, Wunsch des Nutzers 2026-12-17): Tisch in der Mitte, sechs Stühle (Sitz aus Stoff, Lehne aussen), alles im Platz des Möbels
  {
    const md = M.applyFixes(g, { ops: [[b[0], b[1], b[0] + 120, b[1] + 120, "dining"]] });
    const bx = own(M.boxes(md)), u = M.heights(md).u, mid = b[1] + 60;
    // Seit 2.29.0 Stühle aus Beinen, Sitz mit Polster und einer Lehne aus zwei Pfosten und einem Brett; die Lehne steht aussen
    const seats = bx.filter((x) => x[6] === "cushion");
    const top = bx.filter((x) => x[6] === "oak" && Math.abs(x[4] - 0.72 * u) < 1e-6);
    const posts = bx.filter((x) => x[6] === "oak" && Math.abs(x[5] - 0.88 * u) < 1e-6);
    check("Kern 2.25 Esstisch: eine Tischplatte, sechs Stühle mit Lehne, drei je Längsseite, die Lehne aussen, alles im Platz des Möbels", seats.length === 6 && top.length === 1
      && seats.filter((x) => x[3] < mid).length === 3 && seats.filter((x) => x[1] > mid).length === 3 && posts.length === 12 && posts.filter((x) => Math.abs(x[1] - b[1]) < 1e-6).length === 6
      && posts.filter((x) => Math.abs(x[3] - (b[1] + 120)) < 1e-6).length === 6 && bx.every((x) => x[0] >= b[0] - 1e-6 && x[2] <= b[0] + 120 + 1e-6 && x[1] >= b[1] - 1e-6 && x[3] <= b[1] + 120 + 1e-6), J([seats.length, top.length, posts.length, bx.length]));
  }
  // Dusche und Badewanne (2.26.0): Keramik; die Dusche hat zwei Glaswände bis 2 m, die Badewanne steht 55 cm hoch
  {
    const ms = M.applyFixes(g, { ops: [[b[0], b[1], b[0] + 60, b[1] + 60, "shower"], [b[0] + 200, b[1], b[0] + 310, b[1] + 50, "bathtub"]] });
    const all = own(M.boxes(ms)).filter((x) => x[0] >= b[0] - 1e-6 && x[2] <= b[0] + 310 + 1e-6 && x[1] >= b[1] - 1e-6 && x[3] <= b[1] + 60 + 1e-6);
    const sh = all.filter((x) => x[0] < b[0] + 100), bt = all.filter((x) => x[0] >= b[0] + 100);
    const tall = (x, mm) => Math.abs(x[5] * ms.mpu - mm) < 1e-6;
    // Seit 2.29.0: die Dusche mit Rand, vertiefter Wanne, Ablauf, Glas zwischen Profilen aus Chrom bis 2 m, Brausestange; die Badewanne mit Wänden und vertieftem Boden
    check("Kern 2.26 Dusche: Wanne aus Keramik (Rand und Boden) und zwei Glaswände, oben Profile bis 2 m; Badewanne: Wanne aus Keramik, 55 cm, mit vertieftem Boden", sh.filter((x) => x[6] === "ceramic").length === 4 && sh.filter((x) => x[6] === "ceramicIn").length === 1 && sh.filter((x) => x[6] === "pane").length === 2 && sh.some((x) => x[6] === "steel" && tall(x, 2.0)) && sh.every((x) => x[5] * ms.mpu <= 2.0 + 1e-6)
      && bt.filter((x) => x[6] === "ceramic").length === 4 && bt.filter((x) => x[6] === "ceramic").every((x) => tall(x, 0.55)) && bt.filter((x) => x[6] === "ceramicIn").every((x) => x[5] * ms.mpu < 0.2), J(all.map((x) => x[6])));
  }
  // Richtung bleibt (2.28.0, Meldung des Nutzers 2026-12-17): ein senkrecht stehendes WC, das quadratisch oder breiter als tief gezogen wird, dreht nie
  {
    const ob = [b[0], b[1], b[0] + 30, b[1] + 50];
    const mw = M.applyFixes(g, { ops: [[...ob, "toilet"]] });
    const wi = mw.openings.findIndex((o) => o.kind === "toilet");
    const sq = M.reshapeOp({ ops: [[...ob, "toilet"]] }, mw, wi, [ob[0], ob[1], ob[0] + 50, ob[1] + 50], p.H);
    const wide = sq && M.reshapeOp(sq, M.applyFixes(g, sq), wi, [ob[0], ob[1], ob[0] + 80, ob[1] + 50], p.H);
    const after = (r) => M.applyFixes(g, r).openings.find((o) => o.manual === r.k);
    check("Kern 2.28 Möbel: senkrecht, dann quadratisch, dann breiter als tief gezogen: es bleibt senkrecht", !mw.openings[wi].horiz && sq && !after(sq).horiz && wide && !after(wide).horiz, J([sq, wide]));
    // Und "90° drehen" dreht auch ein quadratisches Möbel
    const tq = M.reshapeOp(sq, M.applyFixes(g, sq), wi, [ob[0], ob[1], ob[0] + 50, ob[1] + 50], p.H, { turn: true });
    check("Kern 2.28 Möbel: 90° drehen dreht auch ein quadratisches", tq && after(tq).horiz === true, J(tq));
  }
  // Kühlschrank (2.27.0): ein weisser Quader, 1,85 m hoch
  {
    const mf = M.applyFixes(g, { ops: [[b[0], b[1], b[0] + 40, b[1] + 44, "fridge"]] });
    const body = own(M.boxes(mf)).filter((x) => x[6] === "inox");
    check("Kern 2.27 Kühlschrank: ein Korpus, 1,85 m hoch (seit 2.29.0 aus Edelstahl mit zwei Türen und Griffen)", body.length === 1 && Math.abs(body[0][5] * mf.mpu - 1.85) < 1e-6, J(body));
  }
  // Treppe um 90° drehen (2.27.0, Meldung des Nutzers 2026-12-17): die Laufrichtung darf wechseln, eine Tür nicht
  {
    const sb = [b[0], b[1], b[0] + 140, b[1] + 60];
    const ms = M.applyFixes(g, { ops: [[...sb, "stairup"]] });
    const si = ms.openings.findIndex((o) => o.kind === "stairup");
    const cx = (sb[0] + sb[2]) / 2, cy = (sb[1] + sb[3]) / 2;
    const rs = M.reshapeOp({ ops: [[...sb, "stairup"]] }, ms, si, [cx - 30, cy - 70, cx + 30, cy + 70], p.H, { turn: true });
    const turned = rs && M.applyFixes(g, rs).openings.find((o) => o.manual === rs.k);
    check("Kern 2.27 Treppe: 90° drehen wechselt die Laufrichtung (senkrecht statt waagrecht)", turned && turned.kind === "stairup" && !turned.horiz && turned.y1 - turned.y0 === 140, J(rs));
  }
  // Grösse frei: ein Möbel darf tiefer als lang werden, eine Tür nicht
  const m = M.applyFixes(g, { ops: [[...b, "sofa"]] });
  const i = m.openings.findIndex((o) => o.kind === "sofa");
  const r = M.reshapeOp({ ops: [[...b, "sofa"]] }, m, i, [b[0], b[1], b[0] + 40, b[1] + 160], p.H);
  check("Kern 2.23 Möbel: Länge und Tiefe ganz frei (es darf tiefer als lang werden)", r && J(r.ops[0]) === J([b[0], b[1], b[0] + 40, b[1] + 160, "sofa"]), J(r));
}

// ----- Teil 1k: Fenster bodentief und Balkontür (2.24.0; ohne Browser) -----
{
  const p = P.userDoors(2), g = M.detectModel(wallGrid(p.img, p.W, p.H));
  const m0 = M.applyFixes(g, {});
  const wi = m0.openings.findIndex((o) => o.kind === "window"), di = m0.openings.findIndex((o) => o.kind === "door");
  const w = m0.openings[wi], d = m0.openings[di];
  const fx = { kinds: [[Math.round((w.x0 + w.x1) / 2), Math.round((w.y0 + w.y1) / 2), "windowfull"], [Math.round((d.x0 + d.x1) / 2), Math.round((d.y0 + d.y1) / 2), "balcony"]] };
  const m = M.applyFixes(g, fx);
  const h = M.heights(m);
  // Nur Quader der Öffnung selbst (ohne Herkunft im neunten Feld; Wandstücke daneben tragen { p })
  const at = (o, kind) => M.boxes(m).filter((x) => !x[8] && x[6] === kind && x[0] < o.x1 && x[2] > o.x0 && x[1] < o.y1 && x[3] > o.y0);
  check("Kern 2.24 Fenster bodentief: keine Brüstung, Glas vom Boden bis zum Sturz", m.openings[wi].kind === "windowfull" && !at(w, "wall").some((x) => x[4] === 0) && at(w, "glass").some((x) => x[4] === 0 && Math.abs(x[5] - h.lintel) < 1e-6), J(at(w, "glass")));
  check("Kern 2.24 Balkontür: Glas vom Boden bis zum Sturz, darüber der Sturz", m.openings[di].kind === "balcony" && at(d, "glass").some((x) => x[4] === 0) && at(d, "wall").some((x) => Math.abs(x[4] - h.lintel) < 1e-6));
  // Rahmen (2.29.0): ein Fenster mit Rahmen (zwei Seiten, oben, unten) und Fensterbank innen und aussen, eine Tür mit Zarge (zwei Seiten und oben),
  // die ein wenig vor die Wand steht; ein Durchgang ohne Rahmen. Alles bis zum Sturz
  {
    const m1 = M.applyFixes(g, {}), w1 = m1.openings[wi], d1 = m1.openings[di];
    const at1 = (o, kind) => M.boxes(m1).filter((x) => !x[8] && x[6] === kind && x[0] < o.x1 && x[2] > o.x0 && x[1] < o.y1 && x[3] > o.y0);
    const wf = at1(w1, "frame"), df = at1(d1, "frame").filter((x) => !x[7]); // das Blatt der Tür (2.34.0, mit Ecken) gehört nicht zur Zarge
    const sill = wf.filter((x) => (w1.horiz ? x[1] < w1.y0 && x[3] > w1.y1 : x[0] < w1.x0 && x[2] > w1.x1));
    const zarge = df.every((x) => (d1.horiz ? x[1] < d1.y0 && x[3] > d1.y1 : x[0] < d1.x0 && x[2] > d1.x1));
    const mp = M.applyFixes(g, { kinds: [[Math.round((d1.x0 + d1.x1) / 2), Math.round((d1.y0 + d1.y1) / 2), "pass"]] });
    check("Kern 2.29 Rahmen: Fenster mit Rahmen und Fensterbank, Tür mit Zarge vor der Wand, Durchgang ohne Rahmen", wf.length >= 5 && sill.length === 1 && df.length === 3 && zarge && wf.concat(df).every((x) => x[5] <= h.lintel + 1e-6)
      && M.boxes(mp).filter((x) => x[6] === "frame" && x[0] < d1.x1 && x[2] > d1.x0 && x[1] < d1.y1 && x[3] > d1.y0).length === 0, J([wf.length, sill.length, df.length, zarge]));
  }
  const pane = M.windowPane(m.openings[wi], 0, h);
  check("Kern 2.24 Fenster bodentief: der Flügel kippt ab dem Boden", pane[2] === 0 && pane[5] === 0, J(pane.slice(0, 9)));
  const mk = (kind, op) => ({ e: `binary_sensor.${kind}`, x: (op.x0 + op.x1) / 2, y: (op.y0 + op.y1) / 2, kind });
  const lm = M.linkMap(m, [mk("window", w), mk("door", d)], []);
  check("Kern 2.24 Fensterkontakt gehört zum bodentiefen Fenster, Türkontakt zur Balkontür", lm.get("binary_sensor.window") === wi && lm.get("binary_sensor.door") === di, J([...lm.entries()]));
  const st = M.stats(m);
  check("Kern 2.24 Kennzahlen: Balkontür zählt bei den Türen, bodentiefes Fenster bei den Fenstern", st.doors === M.stats(m0).doors && st.windows === M.stats(m0).windows, J([st, M.stats(m0)]));
}

// ----- Teil 1d: Zuschneiden (2.6.0, Wunsch des Nutzers 2026-12-11) -----
{
  const H = 700;
  const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 0.01);
  check("Kern Zuschnitt: das Rechteck ist der Ausschnitt in Weltkoordinaten (Mitte des Plans = 0)", near(M.viewBox(null, H, [100, 50, 900, 650]), [-400, -300, 400, 300]), J(M.viewBox(null, H, [100, 50, 900, 650])));
  check("Kern Zuschnitt: ohne Zuschnitt oder ohne Fläche gibt es keinen Ausschnitt, ein Zuschnitt über den Rahmen hinaus wird begrenzt", M.viewBox(null, H, null) === null && M.viewBox(null, H, [10, 10, 10, 90]) === null && near(M.viewBox({ x: 400 }, H, [0, 0, 1000, H]), [-100, -350, 500, 350].map((v, i) => (i === 2 ? 500 : v))), J(M.viewBox({ x: 400 }, H, [0, 0, 1000, H])));
  check("Kern Zuschnitt: ein Punkt liegt im Zuschnitt oder nicht (ohne Zuschnitt immer)", M.inCrop([100, 100, 300, 300], 200, 200) && !M.inCrop([100, 100, 300, 300], 400, 200) && M.inCrop(null, 5000, 5000) && M.inCrop([100, 100, 300, 300], 100, 300));
  const img = { data: new Uint8Array(100 * 70).fill(0), w: 100, h: 70, s: 0.1 };
  M.cropGray(img, [200, 100, 600, 500]);
  let inside = 0, outside = 0;
  for (let y = 0; y < 70; y++) for (let x = 0; x < 100; x++) (img.data[y * 100 + x] === 0 ? inside++ : outside++);
  check("Kern Zuschnitt: die Erkennung sieht ausserhalb nur Weiss (Grösse des Ausschnitts bleibt)", inside === 40 * 40 && outside === 100 * 70 - 40 * 40, J([inside, outside]));
  // Die Erkennung: das Gebüsch vor dem Haus fällt mit dem Zuschnitt weg, das Haus bleibt
  const gp = P.garden(2);
  const gfull = M.detectModel(wallGrid(gp.img, gp.W, gp.H));
  const gcut = M.detectModel(wallGrid(M.cropGray(gp.img, [0, 0, 1000, 560]), gp.W, gp.H));
  check("Kern Zuschnitt: mit dem Zuschnitt über dem Gebüsch gibt es keine Stücke mehr darunter, das Haus bleibt", gfull.pieces.some((q) => q.y0 > 580) && !gcut.pieces.some((q) => q.y0 > 575) && gcut.pieces.length > 5 && gcut.pieces.length < gfull.pieces.length, J([gfull.pieces.length, gcut.pieces.length]));
  // Die Kamera: der Zuschnitt füllt das Bild wie sonst der ganze Plan (Mitte in der Mitte), der ganze Rahmen läge dabei weit ausserhalb
  const box = M.viewBox(null, H, [100, 50, 500, 350]);
  const cam = { a: -30, t: 50, z: 1000 };
  const ext = (vp, rect) => {
    const pts = rect.map(([x, y]) => M.project(vp, H, x, y, 0));
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return { w: Math.max(...xs) - Math.min(...xs), cx: (Math.max(...xs) + Math.min(...xs)) / 2, cy: (Math.max(...ys) + Math.min(...ys)) / 2, min: Math.min(...xs, ...ys), max: Math.max(...xs, ...ys) };
  };
  const rectOf = (b) => [[b[0] + 500, b[1] + H / 2], [b[2] + 500, b[1] + H / 2], [b[2] + 500, b[3] + H / 2], [b[0] + 500, b[3] + H / 2]];
  const vpCut = M.camera(cam, H, 1, 1, 60, box).vp, vpWhole = M.camera(cam, H, 1, 1, 60).vp;
  const cut = ext(vpCut, rectOf(box)), whole = ext(vpWhole, rectOf([-500, -H / 2, 500, H / 2])), frameCut = ext(vpCut, rectOf([-500, -H / 2, 500, H / 2]));
  check("Kern Zuschnitt: die Kamera nimmt den Zuschnitt ins Bild wie sonst den ganzen Plan (ganz im Bild, mittig), der ganze Rahmen läge weit ausserhalb", cut.w > 0.6 && cut.min > 0 && cut.max < 1 && Math.abs(cut.cx - 0.5) < 0.08 && whole.w > 0.6 && frameCut.w > cut.w * 1.8, J([cut, whole, frameCut]));
  const top = M.camera(cam, H, 1000 / H, 0, 200, box).vp, top0 = M.camera(cam, H, 1000 / H, 0, 200).vp;
  check("Kern Zuschnitt: in der Draufsicht (2D) bleibt es der ganze Rahmen", J(Array.from(top)) === J(Array.from(top0)));
}

// ----- Teil 1c: Drehen mit Finger und Maus (2.6.0, plan3d.Orbit, ohne Browser) -----
{
  globalThis.requestAnimationFrame ??= (f) => setTimeout(() => f(performance.now()), 16);
  globalThis.cancelAnimationFrame ??= (id) => clearTimeout(id);
  const mk = (cam0 = { a: 0, t: 50, z: 1000 }, size = [400, 400]) => {
    const st = { cam: { ...cam0 }, sets: 0 };
    const o = new M.Orbit({ get: () => st.cam, set: (c) => { st.cam = c; st.sets += 1; }, size: () => size });
    return { o, st };
  };
  const ev = (id, x, y, t, type = "pointermove") => ({ pointerId: id, clientX: x, clientY: y, timeStamp: t, pointerType: "touch", type });
  const tick = (ms) => new Promise((ok) => setTimeout(ok, ms));
  // Ein Finger nach rechts dreht gegen den Uhrzeigersinn der Kamera (a sinkt), ohne zu kippen; die Empfindlichkeit folgt der Grösse der Fläche
  let { o, st } = mk();
  o.down(ev(1, 100, 100, 0, "pointerdown"));
  for (let i = 1; i <= 10; i++) o.move(ev(1, 100 + 10 * i, 100, i * 16));
  await tick(40);
  check("Kern Drehen: ein Finger nach rechts dreht um 100 Pixel proportional zur Fläche und kippt nie", Math.abs(st.cam.a - (0 - 100 * (M.ORBIT.AZ / 400))) < 0.5 && st.cam.t === 50, J(st.cam));
  const small = mk({ a: 0, t: 50, z: 1000 }, [200, 200]);
  small.o.down(ev(1, 100, 100, 0, "pointerdown"));
  for (let i = 1; i <= 10; i++) small.o.move(ev(1, 100 + 10 * i, 100, i * 16));
  await tick(40);
  check("Kern Drehen: auf einer kleinen Fläche (Vorschau) dreht dieselbe Bewegung nicht schärfer als auf einer Mindestgrösse", Math.abs(small.st.cam.a) <= 100 * (M.ORBIT.AZ / M.ORBIT.MIN_SIDE) + 0.5 && Math.abs(small.st.cam.a) > Math.abs(st.cam.a) * 0.9, J([small.st.cam.a, st.cam.a]));
  o.up(ev(1, 200, 100, 200, "pointerup"));
  // Kippen: senkrecht nach unten kippt zur Draufsicht, höchstens bis zur Grenze; eine Bewegung unter der Schwelle ändert nichts (Tippen)
  ({ o, st } = mk());
  o.down(ev(1, 100, 100, 0, "pointerdown"));
  for (let i = 1; i <= 30; i++) o.move(ev(1, 100, 100 + 10 * i, i * 16));
  await tick(40);
  check("Kern Drehen: senkrecht kippt (nach unten zur Draufsicht) bis zur Grenze und dreht nie", st.cam.t === M.CAM_RANGE.t[1] && st.cam.a === 0, J(st.cam));
  o.up(ev(1, 100, 400, 600, "pointerup"));
  ({ o, st } = mk());
  o.down(ev(1, 100, 100, 0, "pointerdown"));
  o.move(ev(1, 102, 101, 16));
  await tick(40);
  check("Kern Drehen: ein Tipp mit kleiner Bewegung dreht nichts", !o.moved && st.sets === 0, J([o.moved, st.sets]));
  o.up(ev(1, 102, 101, 40, "pointerup"));
  // Zwei Finger: Spreizen zoomt, Verdrehen im Uhrzeigersinn dreht das Modell im Uhrzeigersinn (von oben gesehen), erst ab einer Schwelle
  const pc = M.camera;
  const ang = (cam) => { const vp = pc(cam, 700, 1, 1, 0).vp; const a = M.project(vp, 700, 800, 350, 0), b = M.project(vp, 700, 500, 350, 0); return (Math.atan2(a[1] - b[1], a[0] - b[0]) * 180) / Math.PI; };
  ({ o, st } = mk({ a: 0, t: 89, z: 1000 }));
  o.down(ev(1, 100, 200, 0, "pointerdown"));
  o.down(ev(2, 200, 200, 0, "pointerdown"));
  // Beide Finger drehen um 40 Grad im Uhrzeigersinn (Bildschirm: y nach unten, Winkel wächst im Uhrzeigersinn) und spreizen auf das Doppelte
  const rad = (40 * Math.PI) / 180, c = [150, 200];
  o.move(ev(1, c[0] - 100 * Math.cos(rad), c[1] - 100 * Math.sin(rad), 16));
  o.move(ev(2, c[0] + 100 * Math.cos(rad), c[1] + 100 * Math.sin(rad), 17));
  await tick(40);
  const turned = ang(st.cam) - ang({ a: 0, t: 89, z: 1000 });
  check("Kern Drehen: zwei Finger spreizen zoomt (doppelter Abstand, doppelter Zoom)", Math.abs(st.cam.z - 2000) < 1, J(st.cam));
  check("Kern Drehen: zwei Finger im Uhrzeigersinn verdreht drehen das Modell im Uhrzeigersinn (um die Schwelle weniger)", Math.abs(turned - (40 - M.ORBIT.TWIST_DEAD)) < 3, J([turned, st.cam]));
  o.up(ev(2, 300, 200, 40, "pointerup"));
  o.move(ev(1, 120, 260, 50));
  await tick(30);
  check("Kern Drehen: der zweite Finger bleibt liegen, ohne neu zu drehen", st.cam.t === 89, J(st.cam));
  o.up(ev(1, 120, 260, 60, "pointerup"));
  // Schwung: ein schneller Wisch läuft aus und steht dann; ein ruhender Finger vor dem Loslassen gibt keinen Schwung; ein neuer Finger hält ihn an.
  // Alle Zeitstempel fortlaufend und über 0 (_now ersetzt 0 durch performance.now()): sonst liegt das Loslassen Sekunden nach der letzten Bewegung,
  // _fling bricht ab, und die Prüfungen bestünden auch ohne Schwung (bis 2026-12-14 so). Zuerst das Bild abwarten, das das Ziehen anwendet.
  const swipe = () => {
    const m = mk();
    m.o.down(ev(1, 100, 100, 1000, "pointerdown"));
    for (let i = 1; i <= 8; i++) m.o.move(ev(1, 100 + 12 * i, 100, 1000 + i * 8));
    return m;
  };
  ({ o, st } = swipe());
  await tick(40);
  const t0 = st.cam.a;
  o.up(ev(1, 196, 100, 1070, "pointerup"));
  check("Kern Drehen: ein schneller Wisch startet einen Schwung", !!o.vel, J(o.vel));
  await tick(300);
  const t1 = st.cam.a;
  await tick(2500);
  const t2 = st.cam.a;
  await tick(300);
  check("Kern Drehen: ein schneller Wisch dreht nach dem Loslassen weiter, verlangsamt und steht dann still", !o.vel && Math.abs(t1 - t0) > 2 && Math.abs(st.cam.a - t2) < 0.001 && Math.abs(t2 - t1) < Math.abs(t1 - t0) * 3, J([t0, t1, t2]));
  ({ o, st } = swipe());
  await tick(40);
  o.up(ev(1, 196, 100, 1064 + 500, "pointerup"));
  await tick(60);
  const q0 = st.cam.a;
  await tick(300);
  check("Kern Drehen: ruhte der Finger vor dem Loslassen, bleibt kein Schwung", !o.vel && Math.abs(st.cam.a - q0) < 0.001, J([o.vel, q0, st.cam.a]));
  ({ o, st } = swipe());
  await tick(40);
  o.up(ev(1, 196, 100, 1070, "pointerup"));
  await tick(60);
  const running = !!o.vel;
  o.down(ev(2, 300, 300, 1200, "pointerdown"));
  const h0 = st.cam.a;
  await tick(200);
  check("Kern Drehen: ein neuer Finger hält die auslaufende Drehung an", running && !o.vel && Math.abs(st.cam.a - h0) < 0.001, J([running, h0, st.cam.a]));
  o.up(ev(2, 300, 300, 1400, "pointerup"));
}

// ----- Block und dicke Wände (Wunsch und Entscheid des Nutzers 2026-12-15, "Eigene Höhe, Holzton"; ohne Browser) -----
{
  const p = P.userLike(2);
  const m = M.detectModel(wallGrid(p.img, p.W, p.H));
  const hs = M.heights(m, 250);
  // Gezeichnete Wand 150 dick (bis dahin höchstens 40) als Block: eigene Art, Höhe 90 cm, keine von Hand gesetzte Öffnung schneidet ihn
  const walls = [[100, 100, 400, 100, 150], [100, 600, 400, 600, 8]];
  let fix = { walls: M.setWallKind(walls, 0, "block"), ops: [[200, 95, 260, 105, "door"], [200, 595, 260, 605, "door"]] };
  check("Kern Block: eine gezeichnete Wand wird Block mit 90 cm, die andere bleibt", J(fix.walls) === J([[100, 100, 400, 100, 150, 90, "block"], [100, 600, 400, 600, 8]]), J(fix.walls));
  let f = M.applyFixes(m, fix);
  let bx = M.boxes(f, 250);
  const ofWall = (i) => bx.filter((b) => b[8]?.w === i);
  check("Kern Block: in 3D Art \"block\", 90 cm hoch, ganz (keine Öffnung schneidet ihn); die Wand daneben wird aufgeschnitten",
    ofWall(0).length === 1 && ofWall(0)[0][6] === "block" && Math.abs(ofWall(0)[0][5] - 0.9 * hs.u) < 1e-6 && ofWall(1).length === 2 && ofWall(1).every((b) => b[6] === "wall"), J([ofWall(0), ofWall(1).length]));
  check("Kern Block: die Dicke 150 bleibt (Ecken 150 auseinander)", Math.abs(f.drawn[0].corners[0][1] - f.drawn[0].corners[3][1]) === 150, J(f.drawn[0].corners));
  // Ausschneiden wirkt auf einen Block wie auf alles
  f = M.applyFixes(m, { ...fix, cuts: [[180, 0, 240, 200]] });
  check("Kern Block: Ausschneiden schneidet auch einen Block", M.boxes(f, 250).filter((b) => b[8]?.w === 0).length === 2);
  // Höhe ändern behält die Art, "Raumhöhe" (null) heisst beim Block 90 cm, zurück zur Wand fällt beides weg
  check("Kern Block: Höhe behält die Art", J(M.setWallHeight(fix.walls, 0, 120)[0]) === J([100, 100, 400, 100, 150, 120, "block"]) && J(M.setWallHeight(fix.walls, 0, null)[0]) === J([100, 100, 400, 100, 150, 90, "block"]) && J(M.setWallKind(fix.walls, 0, "wall")[0]) === J([100, 100, 400, 100, 150]));
  // Erkannte Stücke: Punkt (ein Stück), Rechteck (Markierung, nie ein Punkt je Stück), zurück zur Wand
  const big = m.pieces.map((q, i) => [i, Math.max(q.x1 - q.x0, q.y1 - q.y0)]).sort((a, b) => b[1] - a[1])[0][0];
  let blocks = M.setBlocks([], m, [big], true);
  f = M.applyFixes(m, { blocks });
  bx = M.boxes(f, 250);
  check("Kern Block: ein erkanntes Stück als Block: ein Punkt, Art \"block\", 90 cm, zählt nicht als Wand", blocks.length === 1 && blocks[0].length === 2 && bx.filter((b) => b[8]?.p === big).every((b) => b[6] === "block" && Math.abs(b[5] - 0.9 * hs.u) < 1e-6) && M.stats(f).walls === M.stats(M.applyFixes(m, {})).walls - 1 && M.stats(f).blocks === 1, J(blocks));
  check("Kern Block: wieder Wand nimmt den Punkt weg", M.setBlocks(blocks, m, [big], false).length === 0);
  const box = [0, 0, 1000, Math.round(p.H / 2)];
  const inBox = M.pickBox(m, ...box).pieces;
  blocks = M.setBlocks([], m, inBox, true, box);
  f = M.applyFixes(m, { blocks });
  check("Kern Block: eine Markierung wird ein Rechteck, jedes Stück darin ist Block, keins daneben", blocks.length === 1 && blocks[0].length === 4 && inBox.length > 1 && f.pieces.every((q, i) => Boolean(q.block) === inBox.includes(i)), J([blocks, inBox.length]));
  // 2.18.1 (Entscheid des Nutzers 2026-12-15): "Wand" an einem Stück eines markierten Rechtecks nimmt nur dieses Stück zurück, die übrigen bleiben Block
  {
    const one = inBox[0];
    const back = M.setBlocks(blocks, m, [one], false);
    const g = M.applyFixes(m, { blocks: back });
    check("Kern Block: \"Wand\" an einem Stück eines Rechtecks: nur dieses wird Wand, die übrigen bleiben Block",
      !g.pieces[one].block && inBox.filter((i) => i !== one).every((i) => g.pieces[i].block) && g.pieces.every((q, i) => !q.block || inBox.includes(i)), J([back, inBox.length]));
    const two = inBox.slice(0, 2);
    const back2 = M.setBlocks(blocks, m, two, false);
    const g2 = M.applyFixes(m, { blocks: back2 });
    check("Kern Block: \"Wand\" an einer Markierung in einem Rechteck: nur die markierten Stücke werden Wand",
      two.every((i) => !g2.pieces[i].block) && inBox.filter((i) => !two.includes(i)).every((i) => g2.pieces[i].block), J(back2));
    check("Kern Block: das ganze Rechteck zurück: kein Block bleibt", M.setBlocks(blocks, m, inBox, false).length === 0);
  }
  check("Kern Block: eine eigene Höhe gilt auch für einen Block", M.boxes(M.applyFixes(m, { blocks: [M.setBlocks([], m, [big], true)[0]], heights: [[...M.setHeight([], m, big, false, 140)[0]]] }), 250).filter((b) => b[8]?.p === big).every((b) => Math.abs(b[5] - 1.4 * hs.u) < 1e-6));
}

// ----- Review 2026-12-14, P3D-12: ein erster Finger beginnt immer neu (ein verlorenes Loslassen macht ihn nie zum zweiten) -----
{
  const st = { cam: { a: 0, t: 50, z: 1000 } };
  const o = new M.Orbit({ get: () => st.cam, set: (c) => { st.cam = c; }, size: () => [400, 400] });
  const pe = (id, x, y, t, type, isPrimary) => ({ pointerId: id, clientX: x, clientY: y, timeStamp: t, pointerType: "touch", type, isPrimary });
  o.down(pe(1, 100, 100, 0, "pointerdown", true)); // das Loslassen kommt nie an
  o.down(pe(2, 200, 200, 500, "pointerdown", true));
  check("Kern Drehen: nach einem verlorenen Loslassen ist der nächste erste Finger kein zweiter (dreht, zoomt nicht)", o.mode === "orbit" && o.ptr.size === 1, JSON.stringify([o.mode, o.ptr.size]));
  o.down(pe(3, 300, 200, 520, "pointerdown", false));
  check("Kern Drehen: ein echter zweiter Finger zoomt weiter", o.mode === "pinch" && o.ptr.size === 2, JSON.stringify([o.mode, o.ptr.size]));
  o.stop?.();
}

// ----- Teil 1e: Massstab, Öffnungen von Hand, Umdrehen, Schiebetür und Garagentor (2.9.0, Auftrag des Nutzers 2026-12-12) -----
{
  const base = {
    pieces: [{ x0: 100, y0: 100, x1: 500, y1: 110 }, { x0: 100, y0: 110, x1: 110, y1: 400 }],
    openings: [{ x0: 300, y0: 300, x1: 340, y1: 310, horiz: true, inn: [0, 1], auto: "door", kind: "door", len: 40, hinge: { x: 300, y: 305, ux: 1, uy: 0, nx: 0, ny: 1, r: 40 } }],
    mpu: 0.02, doors: 1, thick: 10,
  };
  const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
  // Massstab
  check("Kern Massstab: 300 Einheiten = 6 m ergibt 0,02 m je Einheit", near(M.scaleOf([100, 100, 400, 100, 600]), 0.02) && near(M.scaleOf([0, 0, 300, 400, 1000]), 0.02));
  check("Kern Massstab: zu kurze Strecke, Länge ausserhalb der Grenzen oder kein Feld gelten nicht", M.scaleOf([0, 0, 10, 0, 500]) === null && M.scaleOf([0, 0, 300, 0, 5]) === null && M.scaleOf([0, 0, 300, 0, 20000]) === null && M.scaleOf(null) === null && M.scaleOf([0, 0, 300, 0]) === null && M.scaleOf(["0", 0, 300, 0, 500]) === null);
  check("Kern Massstab: ein Massstab, mit dem der Plan absurd klein oder gross wäre (Tippfehler), gilt nicht", M.scaleOf([0, 0, 30, 0, 10000]) === null && M.scaleOf([0, 0, 1000, 0, 100]) === null && M.scaleOf([0, 0, 500, 0, 100]) !== null);
  const sc = M.applyFixes(base, { scale: [100, 100, 500, 100, 400] });
  check("Kern Massstab: von Hand schlägt die Schätzung (und ist als solcher vermerkt), ohne ihn bleibt sie", near(sc.mpu, 0.01) && sc.scaled === true && near(M.applyFixes(base, {}).mpu, 0.02) && !M.applyFixes(base, {}).scaled && near(M.applyFixes(base, { scale: [0, 0, 5, 0, 400] }).mpu, 0.02));
  check("Kern Massstab: die Höhen folgen ihm (halber Massstab = doppelt so viele Einheiten je Meter)", near(M.heights(sc, 250).wall, 2 * M.heights(base, 250).wall));
  // Öffnungen von Hand
  const fx = { ops: [[200, 100, 260, 110, "door"], [100, 200, 110, 260, "window"], [1, 1, 3, 3, "door"], [400, 100, 440, 110, "wall"]] };
  const m = M.applyFixes(base, fx);
  check("Kern Öffnung: gesetzte Öffnungen stehen hinter den erkannten, ungültige fallen weg, die Nummern der Wandstücke bleiben", m.openings.length === 3 && m.openings[0].auto === "door" && !Number.isInteger(m.openings[0].manual) && m.openings[1].manual === 0 && m.openings[2].manual === 1 && m.pieces.length === 2, J(m.openings.map((o) => [o.kind, o.manual])));
  check("Kern Öffnung: die lange Seite läuft mit der Wand (waagrecht, senkrecht), die Länge stimmt", m.openings[1].horiz === true && m.openings[1].len === 60 && m.openings[2].horiz === false && m.openings[2].len === 60);
  const bx = M.boxes(m, 250);
  const full = bx.filter((b) => b[6] === "wall" && b[4] === 0);
  const covers = (x, y) => full.some((b) => x > b[0] && x < b[2] && y > b[1] && y < b[3]);
  check("Kern Öffnung: die Wand ist an der Tür aufgeschnitten (kein Stück vom Boden), links und rechts steht sie noch", !covers(230, 105) && covers(150, 105) && covers(300, 105), J(full.map((b) => b.slice(0, 4))));
  check("Kern Öffnung: über der Tür liegt ein Sturz, das Fenster hat Brüstung, Sturz und Glas", bx.some((b) => b[0] === 200 && b[2] === 260 && b[4] > 0 && b[6] === "wall") && bx.filter((b) => b[1] === 200 && b[3] === 260 && b[6] === "wall").length === 2 && bx.some((b) => b[6] === "glass" && b[1] === 200));
  check("Kern Öffnung: ohne gesetzte Öffnungen ist die Wand ganz", M.boxes(M.applyFixes(base, {}), 250).filter((b) => b[6] === "wall" && b[4] === 0 && b[0] === 100 && b[2] === 500).length === 1);
  check("Kern Öffnung: setzen (ganze Zahlen, geordnet), Art ändern (nie Wand), entfernen", J(M.addOp(null, 260.4, 110, 200, 100, "slide")) === J([[200, 100, 260, 110, "slide"]]) && J(M.setOpKind(fx.ops, 0, "garage")[0]) === J([200, 100, 260, 110, "garage"]) && J(M.setOpKind(fx.ops, 0, "wall")[0]) === J(fx.ops[0]) && M.removeOp(fx.ops, 0).length === 3);
  // Eine Korrektur am Wandstück gilt weiter, auch wenn eine Öffnung darin liegt
  const hid = M.applyFixes(base, { ...fx, hide: [[300, 105]] });
  check("Kern Öffnung: ein ausgeblendetes Stück bleibt ausgeblendet, auch mit einer gesetzten Öffnung darin", hid.pieces[0].hidden === true && hid.pieces[1].hidden === false);
  // Umdrehen
  const fl = (n) => M.applyFixes(base, { flips: [[320, 305, n]] }).openings[0];
  check("Kern Umdrehen: 1 setzt den Anschlag ans andere Ende (Richtung kehrt)", fl(1).hinge.x === 340 && fl(1).hinge.ux === -1 && fl(1).hinge.ny === 1 && fl(1).flip === 1, J(fl(1).hinge));
  check("Kern Umdrehen: 2 lässt zur anderen Seite aufgehen (auch die Kipprichtung), 3 beides, ohne Eintrag wie erkannt", fl(2).hinge.x === 300 && fl(2).hinge.ny === -1 && fl(2).inn[1] === -1 && fl(3).hinge.x === 340 && fl(3).hinge.ny === -1 && !M.applyFixes(base, {}).openings[0].flip);
  // Seit 2.28.0 sind 1 bis 7 gültig (Bit 4: quer zur längeren Seite), seit 2.34.0 bis 23 (Türblatt: 8 und 16); 24 ist ungültig
  check("Kern Umdrehen: ein ungültiger Wert oder ein Punkt neben jeder Öffnung ändert nichts", !M.applyFixes(base, { flips: [[320, 305, 24], [900, 600, 1], "x"] }).openings[0].flip);
  check("Kern Umdrehen: setzen ersetzt den Eintrag der Öffnung, 0 nimmt ihn weg", J(M.setFlip([[320, 305, 1]], base.openings[0], 2)) === J([[320, 305, 2]]) && M.setFlip([[320, 305, 1]], base.openings[0], 0).length === 0);
  const fm = M.applyFixes(base, { ops: [[200, 100, 260, 110, "door"]], flips: [[230, 105, 1]] }).openings[1];
  check("Kern Umdrehen: gilt auch für eine gesetzte Öffnung", fm.manual === 0 && fm.hinge.x === 260 && fm.hinge.ux === -1, J(fm.hinge));
  // Flügel: der Türflügel folgt dem Anschlag, Schiebetür und Garagentor gleiten
  const hs = M.heights(base, 250);
  const xs = (tris) => tris.filter((_, i) => i % 3 === 0), zs = (tris) => tris.filter((_, i) => i % 3 === 2);
  const leaf0 = M.doorLeaf(base.openings[0], 90, hs), leaf1 = M.doorLeaf(fl(1), 90, hs);
  check("Kern Flügel: offen steht der Türflügel am Anschlag (umgedreht am anderen Ende)", Math.max(...xs(leaf0)) < 305 && Math.min(...xs(leaf1)) > 335, J([Math.max(...xs(leaf0)), Math.min(...xs(leaf1))]));
  const s0 = M.slideLeaf(base.openings[0], 0, hs), s1 = M.slideLeaf(base.openings[0], 1, hs);
  check("Kern Flügel: die Schiebetür steht zu in der Lücke und gleitet offen fast ganz daneben", Math.min(...xs(s0)) >= 299 && Math.max(...xs(s0)) <= 341 && Math.max(...xs(s1)) < 310, J([Math.min(...xs(s0)), Math.max(...xs(s0)), Math.max(...xs(s1))]));
  const g0 = M.garageLeaf(base.openings[0], 0, hs), g1 = M.garageLeaf(base.openings[0], 1, hs);
  check("Kern Flügel: das Garagentor reicht zu bis zum Boden und fährt offen unter den Sturz", Math.min(...zs(g0)) === 0 && Math.min(...zs(g1)) > 0.9 * hs.lintel && Math.max(...zs(g1)) <= hs.lintel + 1e-9);
  check("Kern Arten: Schiebetür und Garagentor haben einen Sturz wie eine Tür und zählen als Türen", M.boxes(M.applyFixes(base, { kinds: [[320, 305, "garage"]] }), 250).some((b) => b[0] === 300 && b[4] > 0) && M.stats(M.applyFixes(base, { kinds: [[320, 305, "slide"]] })).doors === 1);
  const lk = M.linkMap(M.applyFixes(base, { kinds: [[320, 305, "garage"]] }), [{ e: "binary_sensor.tor", x: 320, y: 320, kind: "door" }], []);
  check("Kern Arten: ein Türsensor verknüpft sich mit einem Garagentor in der Nähe", lk.get("binary_sensor.tor") === 0);
}

// ----- Teil 1f: Verschieben in 3D und Blick auf einen Sensor (2.10.0, Auftrag des Nutzers 2026-12-12; ohne Browser, ohne Zeitabhängigkeit) -----
{
  globalThis.requestAnimationFrame ??= (f) => setTimeout(() => f(performance.now()), 16);
  globalThis.cancelAnimationFrame ??= (id) => clearTimeout(id);
  const tick = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const H = 700;
  // Blickwinkel: ältere ohne Verschiebung bleiben genau gleich, 0 steht nie da, die Grenze gilt
  check("Kern Verschieben: ein Blickwinkel ohne Verschiebung bleibt, wie er war; 0 wird nie mitgeführt; die Grenze gilt", J(M.clampCam({ a: 10, t: 40, z: 1200 })) === J({ a: 10, t: 40, z: 1200 }) && J(M.clampCam({ a: 10, t: 40, z: 1200, px: 0, py: 0.2 })) === J({ a: 10, t: 40, z: 1200 }) && M.clampCam({ a: 0, t: 40, z: 1000, px: 5000, py: -5000 }).px === M.CAM_PAN && M.clampCam({ a: 0, t: 40, z: 1000, px: 5000, py: -5000 }).py === -M.CAM_PAN);
  const c0 = M.camera({ a: 0, t: 50, z: 1500 }, H, 1.4, 1, 60), c1 = M.camera({ a: 0, t: 50, z: 1500, px: 200, py: -100 }, H, 1.4, 1, 60);
  check("Kern Verschieben: der Blickpunkt wandert mit (px nach rechts, py nach hinten), ohne Verschiebung liegt er in der Mitte", c0.tg[0] === 0 && c0.tg[2] === 0 && c1.tg[0] === 200 && c1.tg[2] === -100, J([c0.tg, c1.tg]));
  const far = M.camera({ a: 0, t: 50, z: 1500, px: 1000, py: 1000 }, H, 1.4, 1, 60);
  check("Kern Verschieben: der Blickpunkt bleibt im Rahmen (das Modell lässt sich nie aus dem Bild schieben)", far.tg[0] === 500 && far.tg[2] === H / 2, J(far.tg));
  const inBox = M.camera({ a: 0, t: 50, z: 1500, px: 1000, py: -1000 }, H, 1.4, 1, 60, [-400, -300, 0, 0]);
  check("Kern Verschieben: mit Zuschnitt bleibt er im Zuschnitt", inBox.tg[0] === 0 && inBox.tg[2] === -300, J(inBox.tg));
  check("Kern Verschieben: in der Draufsicht (2D) verschiebt nichts", M.camera({ a: 0, t: 50, z: 1500, px: 200, py: 100 }, H, 1.4, 0, 0).tg[0] === 0);
  // Orbit: rechte Maustaste verschiebt, der Inhalt folgt dem Zeiger; Drehung und Neigung bleiben
  const mk = (cam0, size = [1000, 700]) => {
    const st = { cam: { ...cam0 }, sets: 0 };
    return { st, o: new M.Orbit({ get: () => st.cam, set: (c) => { st.cam = c; st.sets += 1; }, size: () => size }) };
  };
  const mev = (x, y, t, type, button = 0) => ({ pointerId: 1, clientX: x, clientY: y, timeStamp: t, pointerType: "mouse", type, button });
  let { o, st } = mk({ a: 0, t: 89, z: 1000 });
  o.down(mev(500, 300, 0, "pointerdown", 2));
  o.move(mev(600, 300, 16, "pointermove", 2));
  await tick(40);
  check("Kern Verschieben: die rechte Maustaste verschiebt (100 Pixel nach rechts = Blickpunkt 100 Einheiten nach links), dreht und kippt nie", Math.abs(st.cam.px + 100) < 1 && !st.cam.py && st.cam.a === 0 && st.cam.t === 89, J(st.cam));
  o.move(mev(600, 400, 32, "pointermove", 2));
  await tick(40);
  check("Kern Verschieben: nach unten gezogen rückt der Blickpunkt nach hinten (der Inhalt folgt dem Zeiger)", st.cam.py < -90 && Math.abs(st.cam.px + 100) < 1, J(st.cam));
  o.up(mev(600, 400, 48, "pointerup", 2));
  await tick(60);
  const after = J(st.cam);
  await tick(120);
  check("Kern Verschieben: nach dem Loslassen läuft nichts nach (kein Schwung beim Verschieben)", J(st.cam) === after);
  // Über den Rand hinaus und zurück: der Inhalt bewegt sich sofort wieder (gezählt wird nur bis zum Rand des Ausschnitts)
  {
    const st2 = { cam: { a: 0, t: 89, z: 1000 } };
    const o2 = new M.Orbit({ get: () => st2.cam, set: (c) => { st2.cam = c; }, size: () => [1000, 700], box: () => [-500, -350, 500, 350] });
    o2.down(mev(500, 300, 0, "pointerdown", 2));
    o2.move(mev(-2500, 300, 16, "pointermove", 2));
    await tick(40);
    const edge = st2.cam.px;
    o2.move(mev(-2400, 300, 32, "pointermove", 2));
    await tick(40);
    check("Kern Verschieben: am Rand bleibt der Blickpunkt stehen (nie weiter als der Ausschnitt)", edge === 500, J(edge));
    o2.up(mev(-2400, 300, 48, "pointerup", 2));
    o2.down(mev(500, 300, 100, "pointerdown", 2));
    o2.move(mev(560, 300, 116, "pointermove", 2));
    await tick(40);
    check("Kern Verschieben: vom Rand zurück bewegt sich der Inhalt sofort (keine tote Strecke)", Math.abs(st2.cam.px - 440) < 1, J(st2.cam));
    o2.up(mev(560, 300, 132, "pointerup", 2));
  }
  // Gedreht um 90 Grad zeigt "rechts auf dem Bild" in eine andere Richtung am Boden
  ({ o, st } = mk({ a: 90, t: 89, z: 1000 }));
  o.down(mev(500, 300, 0, "pointerdown", 1));
  o.move(mev(600, 300, 16, "pointermove", 1));
  await tick(40);
  check("Kern Verschieben: bei gedrehter Ansicht folgt der Inhalt weiter dem Zeiger (mittlere Taste, 90 Grad gedreht)", Math.abs(st.cam.py - 100) < 1 && Math.abs(st.cam.px || 0) < 1, J(st.cam));
  o.up(mev(600, 300, 32, "pointerup", 1));
  // Hineingezoomt bewegt dieselbe Geste den Blickpunkt weniger weit
  ({ o, st } = mk({ a: 0, t: 89, z: 2000 }));
  o.down(mev(500, 300, 0, "pointerdown", 2));
  o.move(mev(600, 300, 16, "pointermove", 2));
  await tick(40);
  check("Kern Verschieben: hineingezoomt (200 %) verschiebt dieselbe Bewegung halb so weit", Math.abs(st.cam.px + 50) < 1, J(st.cam));
  o.up(mev(600, 300, 32, "pointerup", 2));
  // Linke Taste dreht weiter wie bisher
  ({ o, st } = mk({ a: 0, t: 50, z: 1000, px: 40 }));
  o.down(mev(500, 300, 0, "pointerdown", 0));
  for (let i = 1; i <= 6; i++) o.move(mev(500 + 20 * i, 300, 16 * i, "pointermove", 0));
  await tick(40);
  check("Kern Verschieben: die linke Taste dreht wie bisher und behält die Verschiebung", st.cam.a < -10 && st.cam.px === 40, J(st.cam));
  o.up(mev(620, 300, 400, "pointerup", 0));
  // Zwei Finger: gemeinsam bewegt verschieben sie, Spreizen allein verschiebt nichts
  const tev = (id, x, y, t, type) => ({ pointerId: id, clientX: x, clientY: y, timeStamp: t, pointerType: "touch", type });
  ({ o, st } = mk({ a: 0, t: 89, z: 1000 }));
  o.down(tev(1, 400, 300, 0, "pointerdown"));
  o.down(tev(2, 600, 300, 0, "pointerdown"));
  for (let i = 1; i <= 8; i++) { o.move(tev(1, 400 + 10 * i, 300, 16 * i, "pointermove")); o.move(tev(2, 600 + 10 * i, 300, 16 * i, "pointermove")); }
  await tick(40);
  check("Kern Verschieben: zwei Finger gemeinsam nach rechts verschieben (ohne zu zoomen oder zu drehen)", st.cam.px < -40 && Math.abs(st.cam.z - 1000) < 1 && st.cam.a === 0, J(st.cam));
  o.up(tev(1, 480, 300, 200, "pointerup")); o.up(tev(2, 680, 300, 200, "pointerup"));
  ({ o, st } = mk({ a: 0, t: 89, z: 1000 }));
  o.down(tev(1, 400, 300, 0, "pointerdown"));
  o.down(tev(2, 600, 300, 0, "pointerdown"));
  for (let i = 1; i <= 8; i++) { o.move(tev(1, 400 - 10 * i, 300, 16 * i, "pointermove")); o.move(tev(2, 600 + 10 * i, 300, 16 * i, "pointermove")); }
  await tick(40);
  check("Kern Verschieben: Spreizen allein zoomt und verschiebt nichts", st.cam.z > 1500 && !st.cam.px && !st.cam.py, J(st.cam));
  o.up(tev(1, 320, 300, 200, "pointerup")); o.up(tev(2, 680, 300, 200, "pointerup"));
  // Blick auf einen Sensor: gleitet vom Blickwinkel zum Punkt und zoomt hinein; nie weiter hinaus als vorher
  const base = { a: 20, t: 45, z: 1000 };
  check("Kern Blick: am Anfang der gemerkte Blickwinkel, am Ende der Punkt mit Zoom, dazwischen dazwischen; Drehung und Neigung bleiben", J(M.focusCam(base, 200, -100, 0)) === J(base) && J(M.focusCam(base, 200, -100, 1)) === J({ a: 20, t: 45, z: M.FOCUS_ZOOM, px: 200, py: -100 }) && M.focusCam(base, 200, -100, 0.5).px === 100 && M.focusCam(base, 200, -100, 0.5).a === 20 && J(M.focusCam(base, 200, -100, 7)) === J(M.focusCam(base, 200, -100, 1)));
  check("Kern Blick: wer schon weiter hineingezoomt hat, wird nicht hinausgezoomt", M.focusCam({ a: 0, t: 45, z: 2500 }, 10, 10, 1).z === 2500);
}

// ----- Teil 1g: Hinweise zur Erkennung, Drehung zur Auswahl, Herkunft der Quader (2.11.0) -----
{
  const wall = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
  const house = { pieces: [wall(0, 0, 400, 10), wall(0, 10, 10, 300), wall(390, 10, 400, 300), wall(0, 300, 400, 310)], openings: [{ x0: 100, y0: 0, x1: 140, y1: 10, horiz: true, auto: "door", kind: "door", len: 40 }], mpu: 0.02, doors: 1, thick: 10 };
  check("Kern Hinweise: ein Haus mit Tür braucht keinen Hinweis", M.quality(house).length === 0, J(M.quality(house)));
  check("Kern Hinweise: ohne Tür ist der Massstab nur geschätzt (ausser er ist von Hand gesetzt)", M.quality({ ...house, doors: 0 }).includes("noscale") && !M.quality({ ...house, doors: 0, scaled: true }).includes("noscale"));
  check("Kern Hinweise: kaum Wände (ausgeblendete zählen nicht, gezeichnete schon); dann kein zweiter Hinweis auf fehlende Öffnungen", J(M.quality({ ...house, pieces: [wall(0, 0, 400, 10)], openings: [] })) === J(["nowalls"]) && !M.quality({ ...house, pieces: house.pieces.map((q) => ({ ...q, hidden: true })), drawn: [{}, {}, {}, {}] }).includes("nowalls") && M.quality({ ...house, pieces: house.pieces.map((q) => ({ ...q, hidden: true })) }).includes("nowalls"));
  check("Kern Hinweise: keine Öffnung (eine zur Wand gemachte zählt nicht)", M.quality({ ...house, openings: [] }).includes("noopenings") && M.quality({ ...house, openings: [{ ...house.openings[0], kind: "wall" }] }).includes("noopenings"));
  const many = Array.from({ length: 60 }, (_, i) => wall(i * 12, 500, i * 12 + 8, 508));
  check("Kern Hinweise: sehr viele kleine Stücke (Möbel, Schraffur)", M.quality({ ...house, pieces: [...house.pieces, ...many] }).includes("noisy") && !M.quality(house).includes("noisy") && M.quality(null).length === 0);
  // Drehung zur Auswahl: die Kamera steht danach auf der anderen Seite der Mitte
  const near = (a, b) => Math.abs(M.turnTo(a, b)) < 1e-6;
  check("Kern Auswahl: ein Punkt hinten (oben im Plan) wird von vorn gesehen (0 Grad), einer rechts von links (-90), einer in der Mitte gar nicht", near(M.faceAngle(500, 350, 500, 50), 0) && near(M.faceAngle(500, 350, 900, 350), -90) && near(M.faceAngle(500, 350, 500, 650), 180) && M.faceAngle(500, 350, 505, 352) === null);
  check("Kern Auswahl: der kürzeste Weg der Drehung (nie über 180 Grad)", M.turnTo(170, -170) === 20 && M.turnTo(-170, 170) === -20 && M.turnTo(0, 90) === 90 && M.turnTo(10, 10) === 0);
  // Herkunft der Quader: ein aufgeschnittenes Stück ergibt mehrere Quader mit derselben Nummer
  const cutm = M.applyFixes(house, { ops: [[200, 0, 260, 10, "door"]], walls: [[50, 150, 350, 150, 8]] });
  const bx = M.boxes(cutm, 250);
  check("Kern Herkunft: jeder Wandquader nennt sein Wandstück oder seine gezeichnete Wand, auch nach dem Aufschneiden", bx.filter((b) => b[8]?.p === 0).length === 2 && bx.filter((b) => b[8]?.p === 1).length === 1 && bx.filter((b) => b[8]?.w === 0).length === 1 && bx.filter((b) => b[6] === "wall" && b[4] === 0).every((b) => b[8]), J(bx.map((b) => b[8] || null)));
}

// ----- Kern 2.36 (Wunsch des Nutzers 2026-12-19: "immer wieder kleine Teile innerhalb von einem Wandzug als Einzelteile", "höher als andere", "Problem
// beim Einsetzen von Fenstern"): Erkennung 2 findet gerade Wandzüge; Öffnungen sind Abschnitte ihres Zugs; die alte Erkennung bleibt Bit für Bit -----
{
  const gridOf = (p) => wallGrid(p.img, p.W, p.H);
  const two = (p) => M.detectModel(gridOf(p), M.M3, 2);
  const arch = P.architect(2), A1 = M.detectModel(gridOf(arch)), A = two(arch);
  const rect = (q) => [q.x0, q.y0, q.x1, q.y1].join();
  const at = (m, x, y) => m.pieces.findIndex((q) => x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1);
  const inBox = (q, b) => Math.max(0, Math.min(q.x1, b[2]) - Math.max(q.x0, b[0])) * Math.max(0, Math.min(q.y1, b[3]) - Math.max(q.y0, b[1]));
  const count = (m, b) => m.pieces.filter((q) => inBox(q, b) > 0).length;
  const slivers = (m) => m.pieces.filter((q) => Math.min(q.x1 - q.x0, q.y1 - q.y0) <= 2 && Math.max(q.x1 - q.x0, q.y1 - q.y0) > 50).length;
  const overlap = (m) => m.openings.reduce((s, o) => s + m.pieces.reduce((t, q) => t + inBox(q, [o.x0, o.y0, o.x1, o.y1]), 0), 0);
  // Die alte Erkennung bleibt Bit für Bit: Fingerabdruck (FNV-1a über Modell, Züge und Quader, Zahlen auf sechs Stellen) je Plan, gerechnet mit dem Stand
  // vor 2.36.0. Gespeicherte Korrekturen sind Punkte auf diesen Stücken: wer hier etwas ändert, ändert die Modelle der Nutzer
  const fnv = (t) => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i += 1) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); };
  const OLD = { userLike: "11aa6939", lineDrawing: "6490180f", cadDouble: "1597e74c", smallScale: "57bbdca5", patio: "18ce4894", corridor: "10abf669", lineArcs: "486ba383", userDoors: "28d6313b", garden: "a3e890be", scanned: "7080ea94", stairLines: "d01e98d5", architect: "123efe31" };
  const print = (name) => { const m = model(name); return fnv(JSON.stringify([m, M.chains(m).groups, M.boxes(M.applyFixes(m, {}), 250)], (k, v) => (typeof v === "number" ? Math.round(v * 1e6) / 1e6 : v))); };
  const changed = Object.keys(OLD).filter((name) => print(name) !== OLD[name]);
  check("Kern 2.36: die alte Erkennung ist an allen zwölf Plänen unverändert (Fingerabdruck von vor 2.36.0: Modell, Züge, Quader)", changed.length === 0, J(changed.map((name) => [name, print(name)])));
  check("Kern 2.36: ohne Angabe rechnet detectModel wie bisher (kein `det`, keine Züge an den Stücken), mit 2 die neue Erkennung", A1.det === undefined && A1.pieces.every((q) => !("run" in q)) && J(A1) === J(M.detectModel(gridOf(arch), M.M3, 1)) && A.det === 2);
  check("Kern 2.36 Architektenplan: die Aussenwand oben ist zwischen ihren Fenstern je ein Stück in voller Dicke (alt: Streifen und Stücke übereinander)",
    rect(A.pieces[at(A, 140, 108)]) === "100,100,180,116" && rect(A.pieces[at(A, 460, 108)]) === "300,100,620,116" && rect(A.pieces[at(A, 830, 108)]) === "760,100,900,116" && count(A, [300, 100, 620, 116]) === 1 && count(A1, [300, 100, 620, 116]) > 1, J([count(A, [300, 100, 620, 116]), count(A1, [300, 100, 620, 116])]));
  check("Kern 2.36: kein hauchdünner Streifen der Wand entlang und kein Stück in einer Öffnung (alt: beides, Glaslinien standen als Wand im Fenster)", slivers(A) === 0 && overlap(A) === 0 && slivers(A1) >= 3 && overlap(A1) > 0, J([slivers(A), overlap(A), slivers(A1), overlap(A1)]));
  check("Kern 2.36 T-Stoss: die durchgehende Wand bleibt ein Stück (Innenwand mit anstossender Wand und Kaminblock; Aussenwand links, an die die Innenwand stösst), die anstossende beginnt an ihrer Seite",
    rect(A.pieces[at(A, 400, 404)]) === "250,400,560,408" && rect(A.pieces[at(A, 108, 500)]) === "100,320,116,684" && rect(A.pieces[at(A, 354, 450)]) === "350,408,358,520" && count(A1, [100, 320, 116, 684]) >= 2, J(A.pieces.map(rect)));
  check("Kern 2.36: ein Pfeiler und ein Kaminblock an der Wand sind eigene Stücke, die Wand läuft darunter durch", rect(A.pieces[at(A, 455, 670)]) === "440,664,470,684" && rect(A.pieces[at(A, 528, 380)]) === "508,360,548,400");
  check("Kern 2.36: ein bleibender Wechsel der Dicke entlang einer Linie bricht den Zug (zwei Stücke, je eigene Dicke)", rect(A.pieces[at(A, 684, 535)]) === "680,520,688,550" && rect(A.pieces[at(A, 684, 600)]) === "676,550,692,684");
  const ks = (m) => m.openings.map((o) => o.kind).sort().join();
  check("Kern 2.36: dieselben Öffnungen wie die alte Erkennung (Zahl, Art, Massstab), jede enthält die Mitte der alten", A.openings.length === 10 && ks(A) === ks(A1) && A.mpu === A1.mpu
    && A1.openings.every((o) => A.openings.some((q) => q.kind === o.kind && (o.x0 + o.x1) / 2 >= q.x0 && (o.x0 + o.x1) / 2 <= q.x1 && (o.y0 + o.y1) / 2 >= q.y0 && (o.y0 + o.y1) / 2 <= q.y1)), ks(A));
  const cross = (q, h) => (h ? [q.y0, q.y1] : [q.x0, q.x1]).join();
  check("Kern 2.36: jede Öffnung ist so tief wie ihre Wand und nennt die Stücke an ihren Enden (derselbe Zug, derselbe Querschnitt)", A.openings.every((o) => o.run >= 0 && o.sides.every((i) => i >= 0 && A.pieces[i].run === o.run && cross(A.pieces[i], o.horiz) === cross(o, o.horiz)))
    && rect(A.openings.find((o) => o.x0 === 180 && o.horiz)) === "180,100,300,116" && rect(A1.openings.find((o) => o.x0 === 180 && o.horiz)) === "180,102,300,114", J(A.openings.map((o) => [rect(o), o.run, o.sides])));
  // "Höher als andere": die Aussenwand oben mit ihrem ganzen Zug auf 1 m
  const top = at(A, 460, 108), u = 1 / A.mpu;
  const low = M.applyFixes(A, { heights: M.setHeight([], A, top, true, 100) });
  const foot = (bx, b) => bx.filter((x) => ["wall", "glass", "frame"].includes(x[6]) && inBox({ x0: x[0], y0: x[1], x1: x[2], y1: x[3] }, b) > 0);
  const tops = (bx, b) => Math.max(0, ...foot(bx, b).map((x) => x[5]));
  const top1 = at(A1, 460, 108), low1 = M.applyFixes(A1, { heights: M.setHeight([], A1, top1, true, 100) });
  check("Kern 2.36 Zug: \"Ganzer Zug\" meint die ganze gerade Wand, auch links und rechts ihrer Fenster", J(M.chainOf(A, top).slice().sort((a, b) => a - b)) === J([at(A, 140, 108), top, at(A, 830, 108)].sort((a, b) => a - b)));
  check("Kern 2.36 Höhe: eine niedrige Wand ist über ihre ganze Länge niedrig, auch Brüstung, Glas und Rahmen ihrer Fenster; kein Sturz steht mehr bis zur Decke (alt: ja)",
    Math.abs(tops(M.boxes(low, 250), [100, 100, 900, 116]) - u) < 1e-6 && tops(M.boxes(low1, 250), [100, 100, 900, 116]) > 2 * u, J([tops(M.boxes(low, 250), [100, 100, 900, 116]) / u, tops(M.boxes(low1, 250), [100, 100, 900, 116]) / u]));
  const tall = M.boxes(M.applyFixes(A, {}), 250);
  check("Kern 2.36 Höhe: ohne eigene Höhe steht alles wie bisher (Sturz bis zur Decke, Brüstung 0,9 m, Glas bis zum Sturz)", Math.abs(tops(tall, [180, 100, 300, 116]) - 2.5 * u) < 1e-6 && tall.some((x) => x[6] === "glass" && x[0] === 180 && Math.abs(x[4] - 0.9 * u) < 1e-6 && Math.abs(x[5] - 2.05 * u) < 1e-6));
  const gone = M.applyFixes(A, { hide: M.chainOf(A, top).reduce((h, i) => M.toggleHide(h, A, i), []) });
  check("Kern 2.36: ist die Wand ausgeblendet, zeichnet auch ihr Fenster nichts (kein Glas, kein Rahmen, kein Sturz in der Luft)", foot(M.boxes(gone, 250), [100, 100, 900, 116]).length === 0 && foot(M.boxes(gone, 250), [100, 320, 116, 684]).length > 0);
  const hand = M.applyFixes(A, { heights: M.setHeight([], A, top, false, 100), ops: [[400, 100, 460, 116, "window"]] });
  check("Kern 2.36: auch ein von Hand eingesetztes Fenster folgt der Höhe seiner Wand", Math.abs(tops(M.boxes(hand, 250), [400, 100, 460, 116]) - u) < 1e-6 && tops(M.boxes(M.applyFixes(A, { ops: [[400, 100, 460, 116, "window"]] }), 250), [400, 100, 460, 116]) > 2 * u);
  // Andere Pläne
  const U = two(P.userDoors(2)), U1 = model("userDoors");
  check("Kern 2.36 Plan wie beim Nutzer: jede Wand ein Stück (13 statt 24), Fenster so tief wie die Wand (12), keine Streifen, dieselben Öffnungen", U.pieces.length === 13 && U1.pieces.length === 24 && slivers(U) === 0 && overlap(U) === 0 && ks(U) === ks(U1)
    && U.openings.filter((o) => o.kind === "window").every((o) => Math.min(o.x1 - o.x0, o.y1 - o.y0) === 12), J([U.pieces.length, U1.pieces.length, slivers(U), ks(U)]));
  const D = two(P.cadDouble(2));
  check("Kern 2.36 Doppellinien: Wände in voller Dicke, jedes Fenster so tief wie die Wand, keine Streifen", D.pieces.length <= 20 && slivers(D.pieces.length ? { pieces: D.pieces.filter((q) => q.run >= 0) } : D) === 0 && D.openings.filter((o) => o.kind === "window").length === 5 && D.openings.filter((o) => o.kind === "window").every((o) => Math.min(o.x1 - o.x0, o.y1 - o.y0) >= 14), J(D.openings.map(rect)));
  const G = two(P.garden(2)), G1 = model("garden");
  check("Kern 2.36 Gebüsch: eine gebogene Linie bleibt in Stufen, aber in weniger Stücken; der Streifen unter dem Bogen ist keine Öffnung mehr", G.openings.length === 0 && G1.openings.length === 1 && G.pieces.length < 0.6 * G1.pieces.length && G.pieces.length > 10, J([G.pieces.length, G1.pieces.length]));
  // Leicht gedreht und verrauscht: dieselben Öffnungen, wenige Stücke
  for (const deg of [0.3, -0.3]) {
    const T = two(P.turned(arch, deg, 20, 7)), T1 = M.detectModel(gridOf(P.turned(arch, deg, 20, 7)));
    check(`Kern 2.36 um ${deg}° gedreht und verrauscht: dieselben zehn Öffnungen (alt: Streifen als "Fenster" dazu), kein Stück in einer Öffnung, viel weniger Stücke`, ks(T) === ks(A) && overlap(T) === 0 && T1.openings.length > 10 && T.pieces.length <= 0.5 * T1.pieces.length, J([ks(T), T.pieces.length, T1.pieces.length, T1.openings.length]));
  }
  for (const nat of [1, 3]) {
    const N = two(P.architect(nat, nat === 3 ? 0.4 : 0));
    check(`Kern 2.36 Bild in Auflösung ${nat}: dieselben Stücke und Öffnungen`, N.pieces.length === A.pieces.length && ks(N) === ks(A) && slivers(N) === 0 && overlap(N) === 0, J([N.pieces.length, ks(N)]));
  }
  // Umstellen (upgradeFix): Korrekturen wie ein Nutzer auf der alten Erkennung
  const byRect = (r) => A1.pieces.findIndex((q) => rect(q) === r);
  const i0 = byRect("100,100,900,102"), i22 = at(A1, 354, 640), i14 = at(A1, 300, 694), i26 = byRect("548,400,560,408"), i25 = byRect("500,290,508,360"), i19 = at(A1, 108, 360);
  const w0 = A1.openings.find((o) => o.x0 === 180 && o.horiz), d3 = A1.openings.find((o) => o.kind === "door" && o.x0 === 500), w9 = A1.openings.find((o) => o.x0 === 530 && o.y0 > 600);
  // Möbel, eine gezeichnete Wand im Raum und eine über einem ausgeblendeten Bruchstück ("überzeichnet"), Massstab; ein Bereich zum Ausblenden über
  // einem Teil der Innenwand (alt: die Mitte der beiden Stücke 248..500 liegt darin), ein Bereich mit Höhe und ein Block als Rechteck über einem Stück
  let fix = { on: true, h: 260, cam: { az: 30, tilt: 50, zoom: 100 }, ops: [[300, 300, 360, 340, "sofa"]], walls: [[200, 600, 300, 600, 8, 120], [540, 404, 570, 404, 8]], scale: [100, 50, 900, 50, 960],
    areas: [[240, 395, 420, 412], [100, 420, 116, 560, 120]], blocks: [[880, 110, 905, 205]] };
  fix.hide = [i0, i22, i26, i25].reduce((h, i) => M.toggleHide(h, A1, i), []);
  fix.heights = M.setHeight(M.setHeight([], A1, i14, false, 100), A1, i19, false, 150);
  fix.kinds = M.setKind([], w0, "wall", A1.openings);
  // Umdrehen und Verknüpfung stehen an einem Punkt neben der Mitte der alten Öffnung: sie müssen an die Mitte der neuen gehen
  fix.flips = [[d3.x0 + 2, d3.y0 + 6, 3]];
  fix.links = [["binary_sensor.kueche_fenster", w9.x0 + 6, w9.y0 + 2]];
  const up = M.upgradeFix(A1, A, fix);
  const n = up.model;
  check("Kern 2.36 Umstellen: Einstellungen, Möbel, gezeichnete Wände und Massstab bleiben, wie sie sind; das Modell trägt det 2", n.det === 2 && n.on === true && n.h === 260 && J(n.cam) === J(fix.cam) && J(n.ops) === J(fix.ops) && J(n.walls) === J(fix.walls) && J(n.scale) === J(fix.scale) && !("det" in fix), J(n));
  check("Kern 2.36 Umstellen: ein ganz ausgeblendetes Wandstück bleibt ausgeblendet; ein ausgeblendeter Teil einer jetzt längeren Wand wird dort über die ganze Tiefe ausgeschnitten (auch aus einem Bereich), ein Streifen allein nie, und nie unter einer gezeichneten Wand",
    J(n.hide) === J([[354, 637]]) && J(n.cuts) === J([[250, 400, 500, 408], [500, 290, 508, 360]]), J([n.hide, n.cuts]));
  check("Kern 2.36 Umstellen: die Höhe geht an die Wand, deren Mehrheit sie hatte; eine Minderheit fällt weg und wird gezählt", J(n.heights) === J([[315, 692, 100]]) && up.lost === 1, J([n.heights, up.lost]));
  check("Kern 2.36 Umstellen: ein Bereich bleibt als Rechteck nur, wenn er mit den neuen Stücken dasselbe meint (Höhe über der Aussenwand: ja; Ausblenden über einem Teil der Innenwand: nein, dort wird geschnitten); ebenso ein Block als Rechteck",
    J(n.areas) === J([[100, 420, 116, 560, 120]]) && J(n.blocks) === J([[880, 110, 905, 205]]), J([n.areas, n.blocks]));
  check("Kern 2.36 Umstellen: Art, Umdrehen und Verknüpfung gehen an die neue Öffnung", J(n.kinds) === J([[240, 108, "wall"]]) && J(n.flips) === J([[504, 255, 3]]) && J(n.links) === J([["binary_sensor.kueche_fenster", 590, 692]]), J([n.kinds, n.flips, n.links]));
  const F2 = M.applyFixes(A, n), naive = M.applyFixes(A, { ...fix, det: 2 }), F1 = M.applyFixes(A1, fix);
  const b2 = M.boxes(F2, 260), b1 = M.boxes(F1, 260), u2 = 1 / F2.mpu;
  // Von oben: je Zelle die Höhe der Wände (Blöcke zählen mit)
  const raster = (bx) => { const t = new Float32Array(500 * 400); for (const x of bx) { if (x[6] !== "wall" && x[6] !== "block") continue; for (let cy = Math.max(0, Math.floor(x[1] / 2)); cy < Math.min(400, Math.ceil(x[3] / 2)); cy += 1) for (let cx = Math.max(0, Math.floor(x[0] / 2)); cx < Math.min(500, Math.ceil(x[2] / 2)); cx += 1) { const px = cx * 2 + 1, py = cy * 2 + 1; if (px > x[0] && px < x[2] && py > x[1] && py < x[3]) t[cy * 500 + cx] = Math.max(t[cy * 500 + cx], x[5]); } } return t; };
  const r1 = raster(b1), r2 = raster(b2), rn = raster(M.boxes(naive, 260));
  const zone = (r, b) => { let lo = Infinity, hi = 0; for (let cy = Math.floor(b[1] / 2); cy < Math.ceil(b[3] / 2); cy += 1) for (let cx = Math.floor(b[0] / 2); cx < Math.ceil(b[2] / 2); cx += 1) { lo = Math.min(lo, r[cy * 500 + cx]); hi = Math.max(hi, r[cy * 500 + cx]); } return [lo / u2, hi / u2]; };
  const eq = (v, w) => Math.abs(v[0] - w[0]) < 1e-3 && Math.abs(v[1] - w[1]) < 1e-3;
  check("Kern 2.36 Umstellen: von oben gesehen wie vorher: die ausgeblendete Wand fehlt, der Teil der Innenwand aus dem Bereich fehlt und daneben steht sie (ohne Umrechnen fehlte sie bis zur Tür), der ausgeblendete Teil der Wand zum Kamin fehlt",
    eq(zone(r2, [351, 592, 357, 682]), [0, 0]) && eq(zone(r1, [351, 592, 357, 682]), [0, 0]) && eq(zone(r2, [252, 402, 498, 408]), [0, 0]) && eq(zone(r1, [252, 402, 498, 408]), [0, 0])
    && eq(zone(r2, [510, 402, 546, 408]), [2.6, 2.6]) && eq(zone(r1, [510, 402, 546, 408]), [2.6, 2.6]) && eq(zone(rn, [510, 402, 536, 408]), [0, 0]) && eq(zone(r2, [501, 292, 507, 358]), [0, 0]) && eq(zone(r2, [501, 362, 507, 398]), [2.6, 2.6]),
    J([zone(r2, [252, 402, 498, 408]), zone(r2, [510, 402, 546, 408]), zone(rn, [510, 402, 536, 408]), zone(r2, [501, 292, 507, 358]), zone(r2, [501, 362, 507, 398])]));
  check("Kern 2.36 Umstellen: die Aussenwand oben steht in voller Höhe (ohne Umrechnen wäre sie mit ihrem ausgeblendeten Streifen ganz ausgeblendet)", eq(zone(r2, [310, 101, 610, 115]), [2.6, 2.6]) && F2.pieces[at(A, 460, 108)].hidden === false && naive.pieces[at(A, 460, 108)].hidden === true);
  const dw = (bx) => bx.filter((x) => x[8]?.w === 1);
  check("Kern 2.36 Umstellen: die gezeichnete Wand über dem ausgeblendeten Bruchstück bleibt ganz (ein Quader, kein Schnitt), darunter steht jetzt die erkannte Wand", dw(b2).length === 1 && dw(b1).length === 1 && J(dw(b2)[0].slice(0, 4)) === J(dw(b1)[0].slice(0, 4)) && eq(zone(r2, [549, 401, 559, 407]), [2.6, 2.6]), J(dw(b2).map((x) => x.slice(0, 6))));
  check("Kern 2.36 Umstellen: die niedrige Aussenwand unten ist über ihre ganze Tiefe 1 m (alt blieb ihr Streifen an der Wandfläche in voller Höhe stehen); die Aussenwand links trägt weiter ihre Höhe aus dem Bereich, das Stück rechts oben bleibt ein Block",
    eq(zone(r2, [110, 685, 520, 699]), [1, 1]) && zone(r1, [110, 685, 520, 699])[1] > 2 && eq(zone(r2, [101, 410, 115, 682]), [1.2, 1.2]) && eq(zone(r1, [101, 410, 115, 682]), [1.2, 1.2]) && F2.pieces[at(A, 892, 158)].block === true && F1.pieces[at(A1, 893, 158)].block === true,
    J([zone(r2, [110, 685, 520, 699]), zone(r1, [110, 685, 520, 699]), zone(r2, [101, 410, 115, 682])]));
  check("Kern 2.36 Umstellen: das zur Wand gemachte Fenster ist Wand in voller Tiefe, die Tür ist umgedreht, der Sensor hängt am Fenster unten", F2.openings.find((o) => o.x0 === 180 && o.horiz).kind === "wall" && F2.openings.find((o) => o.kind === "door" && o.x0 === 500).flip === 3
    && M.linkMap(F2, [{ e: "binary_sensor.kueche_fenster", x: 100, y: 100 }], n.links).get("binary_sensor.kueche_fenster") === F2.openings.findIndex((o) => o.x0 === 530 && o.y0 > 600), J(F2.openings.map((o) => [o.kind, o.flip])));
  const none = M.upgradeFix(A1, A, { on: true });
  check("Kern 2.36 Umstellen: ein Modell ohne Korrekturen bekommt nur det 2, nichts fällt weg; die Grenze je Liste gilt", J(none.model) === J({ on: true, det: 2 }) && none.lost === 0 && M.upgradeFix(A1, A, { on: true, cuts: Array.from({ length: 6 }, (_, k) => [k, 0, k + 1, 1]) }, 4).model.cuts.length === 4);
  check("Kern 2.36: FIX_KEYS und KEEP_KEYS: `det` ist eine Einstellung (\"Neu erkennen\" löscht sie nicht)", M.KEEP_KEYS.includes("det") && !M.FIX_KEYS.includes("det"));
}

// ----- Teil 2 und 3: Ansicht und Editor im Nachbau -----
const browser = await launch(["--enable-unsafe-swiftshader"]);
for (const mobile of [false, true]) {
  const tag = mobile ? "Handy" : "Computer";
  // P3D_DET=2 (nur von Hand, 2.36.0): dieselben Prüfungen an einem Modell mit der neuen Erkennung; was von der Zahl oder Lage alter Stücke abhängt, schlägt dann fehl
  const DETQ = process.env.P3D_DET === "2" ? "&plan3ddet=2" : "";
  const s = await open(browser, mobile ? { mobile: true, query: `&plan=sample&plan3d=1${DETQ}` } : { query: `&plan=sample&plan3d=1${DETQ}`, size: { width: 1400, height: 950 } });
  const cdp = mobile ? await s.ctx.newCDPSession(s.page) : null;
  // Ziehen beginnt an einer freien Stelle der Fläche (nie auf einem Sensor), die Fläche steht dafür im Bild
  const free = (sel) => s.ev(`const el=r.querySelector(${J(sel)}); el.scrollIntoView({block:'center'}); const b=el.getBoundingClientRect(); const o=frameElement?frameElement.getBoundingClientRect():{left:0,top:0};
    for (const [fx,fy] of [[.5,.5],[.3,.3],[.7,.3],[.3,.7],[.7,.7],[.5,.2],[.5,.8],[.2,.5],[.8,.5]]) { const x=b.left+b.width*fx, y=b.top+b.height*fy; const hit=r.elementFromPoint(x,y); if (hit && !hit.closest('.ag-pl-mk, .ag-pl-name, button')) return [x+o.left, y+o.top]; }
    return [b.left+o.left+b.width/2, b.top+o.top+b.height/2]`);
  // fling: false = der Finger ruht vor dem Loslassen (kein Schwung, damit die Prüfungen nach dem Ziehen einen festen Stand sehen), true = ohne Pause (Schwung)
  const drag = async (sel, dx, dy, fling = false) => {
    const [x, y] = await free(sel);
    if (mobile) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      for (let i = 1; i <= 10; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + (dx * i) / 10, y: y + (dy * i) / 10 }] });
      if (!fling) await s.page.waitForTimeout(120);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else {
      await s.page.mouse.move(x, y);
      await s.page.mouse.down();
      for (let i = 1; i <= 10; i++) await s.page.mouse.move(x + (dx * i) / 10, y + (dy * i) / 10);
      if (!fling) await s.page.waitForTimeout(120);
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
  // 2.12.0 (Auftrag des Nutzers 2026-12-12): die Erkennung rechnet im Hintergrund (Worker); fällt er aus, rechnet der Hauptthread mit demselben Ergebnis
  const via = await s.ev("const p=r.host.plan; const g=p.geo(p.current()); return { via:p._geoVia, n:g?.pieces.length, o:g?.openings.length, mpu:g?.mpu, no:!!p._noWorker }");
  check(`${tag}: die Erkennung des Modells lief im Hintergrund (Worker), das Panel stand dafür nicht still`, via.via === "worker" && via.n > 5 && !via.no, J(via));
  await s.ev("const p=r.host.plan; p._geos.clear(); p._noWorker=true; p.geo(p.current()); return 1");
  await s.waitFor("const p=r.host.plan; return !!p.geo(p.current())", 8000);
  const main = await s.ev("const p=r.host.plan; const g=p.geo(p.current()); return { via:p._geoVia, n:g?.pieces.length, o:g?.openings.length, mpu:g?.mpu }");
  check(`${tag}: ohne Worker rechnet der Hauptthread selbst und kommt auf dasselbe Modell (Rückfall)`, main.via === "main" && main.n === via.n && main.o === via.o && main.mpu === via.mpu, J([via, main]));
  await s.ev("const p=r.host.plan; p._noWorker=false; return 1");
  // Review 2026-12-14, P3D-1: verliert WebGL den Kontext, zeichnet das Stockwerk 2D (nie ein leerer Rahmen); kommt er zurück, wieder 3D mit Modell und Boden.
  // Die eigene Ansicht merkt dabei nie den Rückfall
  const lost = await s.ev("const p=r.host.plan; const x=p.scene.gl.getExtension('WEBGL_lose_context'); if(!x) return null; window.__agLose=x; x.loseContext(); return 1");
  if (lost) {
    const in2d = await s.waitFor("const p=r.host.plan; return p.scene.ok===false && p.mode(p.current())==='2d' && !r.querySelector('.ag-pl-card [data-pl-3d]') && !!r.querySelector('.ag-pl-card .ag-pl-img')", 5000);
    const own = await stored();
    check(`${tag}: WebGL-Kontext verloren: das Stockwerk zeigt 2D mit Planbild, die gemerkte Ansicht bleibt (P3D-1)`, in2d && (own === null || own?.m !== "2d"), J({ st: await st(), own }));
    await s.ev("window.__agLose.restoreContext(); return 1");
    const back = await s.waitFor("const p=r.host.plan; return p.scene.ok===true && p.mode(p.current())==='3d' && !!r.querySelector('.ag-pl-card [data-pl-3d] canvas') && p.scene.sig!=='' && p.scene.texSig!=='' && p.scene.boxes.length>0", 8000);
    check(`${tag}: WebGL-Kontext wieder da: 3D mit Modell und Boden, ohne die Seite neu zu laden (P3D-1)`, back, J(await s.ev("const p=r.host.plan; return { ok: p.scene.ok, sig: p.scene.sig.length, tex: p.scene.texSig.length, boxes: p.scene.boxes.length, canvas: !!r.querySelector('.ag-pl-card [data-pl-3d] canvas') }")));
  } else check(`${tag}: WEBGL_lose_context fehlt im Testbrowser`, false);
  // P3D-13: eine Farbe des Themes in oklch() oder color(srgb …) wird richtig gelesen (nie fast Schwarz)
  const col = await s.ev("const p3=r.host.plan.p3; const host=r.host; const keep=host.style.getPropertyValue('--ag-primary'); host.style.setProperty('--ag-primary','oklch(0.6 0.15 250)'); const a=r.host.plan._css('--ag-primary','rgb(1, 2, 3)'); host.style.setProperty('--ag-primary','color-mix(in srgb, red 50%, blue)'); const b=r.host.plan._css('--ag-primary','rgb(1, 2, 3)'); if(keep) host.style.setProperty('--ag-primary',keep); else host.style.removeProperty('--ag-primary'); return { a, b, c: p3.cssRgb('rgb(30, 136, 229)') }");
  const nums = (x) => (String(x).match(/^rgb\((\d+), (\d+), (\d+)\)$/) || []).slice(1).map(Number);
  const [ar, ag, ab] = nums(col.a), [br, bg, bb] = nums(col.b);
  check(`${tag}: Farben des Themes in oklch() und color(srgb …) als rgb() gelesen (P3D-13)`, ab > 150 && ag > 80 && ar < 120 && Math.abs(br - 128) < 3 && bg < 3 && Math.abs(bb - 128) < 3 && col.c === "rgb(30, 136, 229)", J(col));
  // P3D-11: verknüpft ein Programm auf dem Gerät nicht, gilt der Zeichner als nicht bereit, und das Stockwerk zeigt 2D (nie ein leerer Rahmen)
  const brokenGl = await s.ev(`const pl=r.host.plan; const P=WebGLRenderingContext.prototype; const keep=P.getProgramParameter;
    P.getProgramParameter=function(p, n){ return n===this.LINK_STATUS ? false : keep.call(this, p, n); };
    const old=pl.scene; pl.scene=null; let out;
    try { r.host._renderList(); const f=pl.current(); out={ ok: pl.scene?.ok, broken: pl.scene?.broken, mode: pl.mode(f), stage3d: !!r.querySelector('.ag-pl-card [data-pl-3d]'), img: !!r.querySelector('.ag-pl-card .ag-pl-img') }; }
    finally { P.getProgramParameter=keep; }
    pl.scene=old; r.host._renderList(); return out`);
  await s.waitFor("return !!r.querySelector('.ag-pl-card [data-pl-3d] canvas')", 5000);
  check(`${tag}: Programme verknüpfen nicht: Zeichner nicht bereit, das Stockwerk zeigt 2D mit Planbild (P3D-11)`, brokenGl.ok === false && brokenGl.broken === true && brokenGl.mode === "2d" && !brokenGl.stage3d && brokenGl.img, J(brokenGl));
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
  await drag("[data-pl-3d]", -120, 70);
  a = await st();
  check(`${tag}: Ziehen dreht und kippt das Modell (wie eine Weltkugel)`, Math.abs(a.cam.a - before.a) > 20 && a.cam.t > before.t, J([before, a.cam]));
  // 2.6.0 (Wunsch des Nutzers 2026-12-11: das Drehen macht keinen Spass): eine fast waagrechte Bewegung kippt nicht, ein Schwung läuft nach dem Loslassen aus
  const lvl = (await st()).cam;
  await drag("[data-pl-3d]", 110, 8);
  a = await st();
  check(`${tag}: eine fast waagrechte Bewegung dreht, ohne zu kippen (Achsenhilfe)`, Math.abs(a.cam.a - lvl.a) > 15 && Math.abs(a.cam.t - lvl.t) < 0.01, J([lvl, a.cam]));
  const pre = (await st()).cam;
  await drag("[data-pl-3d]", -100, 0, true);
  const mid = (await st()).cam;
  await s.page.waitForTimeout(500);
  const post = (await st()).cam;
  await s.page.waitForTimeout(1500);
  const rest = (await st()).cam;
  const dA = (x, y) => Math.abs(((x - y + 540) % 360) - 180);
  check(`${tag}: nach einem schnellen Wischen dreht die Ansicht und steht dann still (der Schwung selbst: Teil 1c, ohne Zeitabhängigkeit; auf einem langsamen Rechner ist er schon vor dem ersten Messen ausgelaufen)`, dA((await st()).cam.a, rest.a) < 0.001 && dA(rest.a, pre.a) > 15, J([pre, mid, post, rest]));
  await s.tap('[data-pv="zoom-in"]');
  const zin = (await st()).cam;
  check(`${tag}: ein Knopf während eines Schwungs gilt (der Schwung überschreibt den Zoom nie)`, zin.z > rest.z, J([rest, zin]));
  await s.tap('[data-pv="zoom-out"]');
  check(`${tag}: gedreht ist "Ansicht speichern" frei`, a.keep, J(a));
  await s.tap('[data-pv="zoom-in"]');
  a = await st();
  check(`${tag}: "+" zoomt das Modell (Zahl im Feld folgt)`, Math.round(a.cam.z) === 1250 && (await s.ev("return r.querySelector('[data-pv=zoom-value]').value")) === "125", J(a.cam));
  // Wände und Durchsicht getrennt (seit 2.30.0, Wunsch des Nutzers 2026-12-17): "Hoch | Niedrig" und daneben der Schalter "Durchsichtig" (Standard an)
  const wr = await s.ev("const tabs=[...r.querySelectorAll('[data-seg=plwalls] [data-pv=walls]')].map((b)=>b.dataset.v), see=r.querySelector('[data-pv=see]'); return { tabs, see: see?.getAttribute('aria-pressed'), icon: !!see?.querySelector('svg'), text: see?.textContent.trim(), on: r.querySelector('[data-seg=plwalls] .on')?.dataset.v }");
  check(`${tag}: Wände "Hoch | Niedrig" (Hoch gewählt) und daneben "Durchsichtig" (an, mit Symbol)`, J(wr.tabs) === J(["full", "low"]) && wr.on === "full" && wr.see === "true" && wr.icon && !!wr.text, J(wr));
  await s.tap('[data-pv="walls"][data-v="low"]');
  check(`${tag}: Wandmodus "Niedrig" ist gewählt und je Gerät gemerkt, die Durchsicht bleibt an`, (await s.ev("return r.host.plan.walls3d")) === "low" && (await s.ev("return localStorage.getItem('alarmageddon.plwalls')")) === "low" && (await s.ev("return r.host.plan.see3d && r.querySelector('[data-pv=see]').getAttribute('aria-pressed')")) === "true");
  await s.tap('[data-pv="see"]');
  check(`${tag}: "Durchsichtig" aus: getrennt von den Wänden ("Niedrig" bleibt), je Gerät gemerkt`, (await s.ev("return [r.host.plan.see3d, r.host.plan.walls3d, localStorage.getItem('alarmageddon.plsee'), r.querySelector('[data-pv=see]').getAttribute('aria-pressed')].join()")) === "false,low,0,false");
  await s.tap('[data-pv="see"]');
  await s.tap('[data-pv="walls"][data-v="full"]');
  // Gemerkte Werte bis 2.29.x ("plwalls" allein): "front" = hoch und durchsichtig, "full" = hoch, "low" = niedrig, ohne Durchsicht; "plsee" gilt vor
  const mig = await s.ev("const P=r.host.plan.constructor; return [P.wallPrefs('front', null), P.wallPrefs('full', null), P.wallPrefs('low', null), P.wallPrefs(null, null), P.wallPrefs('low', '1'), P.wallPrefs('front', '0')].map((x)=>x.walls3d + '/' + x.see3d).join()");
  check(`${tag}: frühere Wandmodi werden übernommen`, mig === "full/true,full/false,low/false,full/true,low/true,full/false", mig);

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

  // ----- Zuschneiden in der Ansicht (2.6.0): Sensoren ausserhalb fehlen in 3D, die Erkennung sieht nur den Zuschnitt, die Kamera nimmt ihn ins Bild -----
  const v0 = await s.ev("const p=r.host.plan; const f=p.current(); return { marks: r.querySelectorAll('.ag-pl-card [data-pl-3d] .ag-pl-3dmarks .ag-pl-mk').length, box: p._box3d(f), pieces: p.geo(f).pieces.length }");
  await s.ev("const p=r.host.plan; const f=p.current(); f.model = { ...f.model, crop: [0, 0, 900, 560] }; r.host._renderList(); return 1");
  await s.waitFor("const p=r.host.plan; const f=p.current(); return p.geoState(f)==='ready' && !!r.querySelector('.ag-pl-card [data-pl-3d] canvas')", 10000);
  await s.page.waitForTimeout(600);
  const v1 = await s.ev("const p=r.host.plan; const f=p.current(); return { marks: r.querySelectorAll('.ag-pl-card [data-pl-3d] .ag-pl-3dmarks .ag-pl-mk').length, box: p._box3d(f), maxY: Math.max(...p.geo(f).pieces.map((q) => q.y0)), all: f.marks.length }");
  check(`${tag}: Zuschnitt: die Kamera nimmt ihn ins Bild, Sensoren ausserhalb fehlen in 3D, die Erkennung sieht nur ihn`, !v0.box && v1.box && Math.abs(v1.box[2] - 400) < 1 && v1.marks < v0.marks && v1.maxY < 560 && v1.marks >= 4, J([v0, v1]));
  await s.ev("const p=r.host.plan; const f=p.current(); delete f.model.crop; r.host._renderList(); return 1");
  await s.waitFor("const p=r.host.plan; const f=p.current(); return p.geoState(f)==='ready' && !!r.querySelector('.ag-pl-card [data-pl-3d] canvas')", 10000);
  await s.page.waitForTimeout(400);
  const v2 = await s.ev("const p=r.host.plan; const f=p.current(); return { marks: r.querySelectorAll('.ag-pl-card [data-pl-3d] .ag-pl-3dmarks .ag-pl-mk').length, box: p._box3d(f) }");
  check(`${tag}: ohne Zuschnitt ist wieder alles da`, !v2.box && v2.marks === v0.marks, J([v0, v2]));

  // ----- 2.10.0 (Auftrag des Nutzers 2026-12-12): Blick auf einen Sensor aus "Jetzt aktiv", Schatten im Boden -----
  {
    await s.ev("const p=r.host.plan; if (p.unlocked) r.querySelector('[data-pv=lock]').click(); return 1");
    await s.page.waitForTimeout(300);
    const rows = await s.ev("return [...r.querySelectorAll('.ag-pl-box [data-pv=focus]')].map((b)=>({ e:b.dataset.entity, w:b.getBoundingClientRect().width, label:b.getAttribute('aria-label') }))");
    check(`${tag}: jede Zeile von "Jetzt aktiv" mit platziertem Sensor hat den Knopf "Auf dem Plan zeigen"`, rows.length >= 2 && rows.every((x) => x.w >= 24 && x.label), J(rows));
    const before = await s.ev("const p=r.host.plan; return { cam:p.cam(p.current(), true), stored: localStorage.getItem('alarmageddon.planview') }");
    await s.ev("r.querySelector('.ag-pl-box [data-pv=focus][data-entity=\"binary_sensor.bewegung_flur\"]').click(); return 1");
    await s.waitFor("const p=r.host.plan; return !!p._focus && !p._focusBusy && p.tip==='binary_sensor.bewegung_flur'", 4000);
    await s.page.waitForTimeout(900);
    const fo = await s.ev("const p=r.host.plan; const f=p.current(); const fr=r.querySelector('.ag-pl-card [data-pl-3d]').getBoundingClientRect(); const mk=r.querySelector('.ag-pl-card [data-pl-3d] .ag-pl-mk[data-entity=\"binary_sensor.bewegung_flur\"]').getBoundingClientRect(); return { floor:f.id, cam:p.cam(f), raw:p.cam(f,true), stored: localStorage.getItem('alarmageddon.planview'), unl:p.unlocked, tip: !!r.querySelector('.ag-pl-tip'), dx: Math.abs((mk.left+mk.right)/2-(fr.left+fr.right)/2)/fr.width, dy: Math.abs((mk.top+mk.bottom)/2-(fr.top+fr.bottom)/2)/fr.height, vis: fr.top>=-1 && fr.bottom<=innerHeight+1 }");
    check(`${tag}: der Knopf zeigt den Sensor: sein Mini-Fenster ist offen, die Kamera ist hineingezoomt und der Sensor steht nahe der Bildmitte, der Plan steht im Bild`, fo.tip && fo.cam.z >= 1690 && (fo.cam.px || fo.cam.py) && fo.dx < 0.25 && fo.dy < 0.3 && fo.vis, J(fo));
    check(`${tag}: der Blick ist nur vorübergehend: der gemerkte Blickwinkel und der Speicher bleiben, das Schloss bleibt zu`, J(fo.raw) === J(before.cam) && fo.stored === before.stored && !fo.unl, J([fo.raw, before]));
    await s.tap('[data-pv="tip-close"]');
    await s.page.waitForTimeout(300);
    check(`${tag}: Schliessen des Mini-Fensters nimmt den Blick weg (wieder der gemerkte Blickwinkel)`, await s.ev(`const p=r.host.plan; return !p._focus && JSON.stringify(p.cam(p.current())) === ${J(J(before.cam))}`));
    // Schatten: der Boden ist neben einer Wand dunkler als mitten im Raum
    const sh = await s.ev(`const p3=r.host.plan.p3; const mk=(shade)=>{ const c=p3.floorCanvas({ H:700, paper:'#ffffff', shade }); const g=c.getContext('2d'); const s=c.width/1000; const px=(x,y)=>g.getImageData(Math.round(x*s),Math.round(y*s),1,1).data[0]; return [px(500,112), px(500,400)]; };
      return { with: mk([[100,100,900,108,0,120,'wall']]), without: mk([]), glass: mk([[100,100,900,108,40,90,'glass']]), lintel: mk([[100,100,900,108,80,120,'wall']]) }`);
    check(`${tag}: weiche Schatten am Wandfuss sind in den Boden gemalt (neben der Wand dunkler, mitten im Raum unverändert), nie unter Glas oder einem Sturz`, sh.with[0] < sh.without[0] - 8 && sh.with[1] === sh.without[1] && sh.glass[0] === sh.without[0] && sh.lintel[0] === sh.without[0], J(sh));
    await s.tap('[data-pv="lock"]');
    await s.page.waitForTimeout(300);
  }

  // ----- Editor: Kapitel "3D-Modell" (2.3.0: Schalter, Wandhöhe, Vorschau, Knopf zum Fenster) -----
  await s.tap('[data-pv="edit"]');
  await s.waitFor("return !!r.querySelector('#ag-planedit[open]')");
  // Abzeichen "3D" am Reiter "Planbild" (2.35.0, Wunsch des Nutzers 2026-12-19): in der Ecke oben rechts, violett, nur mit 3D-Modell; kein eigener Knopf
  const bdg = () => s.ev(`const tabs=[...r.querySelectorAll('#ag-planedit [data-pe=side-tab]')]; const b=tabs.find((x) => x.dataset.tab === 'image'); const cs=getComputedStyle(b, '::after'); const br=b.getBoundingClientRect();
    return { n: tabs.length, text: b.textContent.trim(), others: tabs.filter((x) => x !== b).map((x) => getComputedStyle(x, '::after').content), content: cs.content, bg: cs.backgroundColor, w: parseFloat(cs.width), h: parseFloat(cs.height), top: parseFloat(cs.top), right: parseFloat(cs.right),
      inside: parseFloat(cs.right) >= 0 && parseFloat(cs.top) >= 0 && parseFloat(cs.right) + parseFloat(cs.width) < br.width / 2, title: b.title,
      clear: [...b.querySelectorAll('span, svg')].every((x) => { const q=x.getBoundingClientRect(); const bl=br.right - parseFloat(cs.right) - parseFloat(cs.width) - 2 * parseFloat(cs.paddingLeft), bb=br.top + parseFloat(cs.top) + parseFloat(cs.height); return q.right <= bl + 0.5 || q.top >= bb - 0.5; }), buttons: r.querySelectorAll('#ag-planedit .ag-pl-sidetabs button').length }`);
  const b1 = await bdg();
  const rgb = (c) => (c.match(/\d+/g) || []).slice(0, 3).map(Number);
  check(`${tag}: Editor: der Reiter "Planbild" trägt das Abzeichen "3D" in der Ecke oben rechts (violett), es liegt nie auf Symbol oder Text, sein Text bleibt, kein weiterer Knopf`,
    b1.content === '"3D"' && b1.n === 3 && b1.buttons === 3 && !/3D/.test(b1.text) && b1.others.every((c) => c === "none" || c === "normal") && b1.inside && b1.clear && b1.h >= 12 && b1.top <= 6 && b1.right <= 8
    && (() => { const [R, G, B] = rgb(b1.bg); return R > 120 && B > 150 && G < 110; })(), J(b1));
  await s.tap('[data-pe="side-tab"][data-tab="image"]');
  const prev = await s.waitFor("return !!r.querySelector('[data-pe-m3prev] canvas')", 8000);
  check(`${tag}: Editor › Planbild: Kapitel "3D-Modell" mit Schalter, Wandhöhe, Vorschau und "3D-Modell bearbeiten"`, prev && (await s.ev("return !!r.querySelector('[data-pe=m3-on].on') && !!r.querySelector('input[type=range][data-pe=m3-h]') && !!r.querySelector('[data-pe=m3-open]') && !r.querySelector('canvas[data-pe=m3-map]')")));
  // Ohne 3D-Modell kein Abzeichen: Schalter aus, das Abzeichen verschwindet; wieder an, es steht wieder da
  const stack0 = await s.ev("return r.host.planEdit.undoStack.length");
  await s.tap('[data-pe="m3-on"]');
  await s.waitFor("return !r.querySelector('[data-pe=m3-on].on')", 4000);
  const b0 = await bdg();
  // Zurück mit "Rückgängig" (der Entwurf und sein Stapel sind danach wie vorher)
  await s.ev("const p=r.host.planEdit; p.undo(); p.redoStack.length = 0; return 1");
  await s.waitFor("return !!r.querySelector('[data-pe=m3-on].on')", 4000);
  const b2 = await bdg();
  check(`${tag}: Editor: ohne 3D-Modell trägt der Reiter kein Abzeichen, mit Modell wieder`, (b0.content === "none" || b0.content === "normal") && b2.content === '"3D"' && (await s.ev("return r.host.planEdit.undoStack.length")) === stack0, J([b0.content, b2.content]));
  // 2.36.0 (Wunsch des Nutzers 2026-12-19): ein Modell aus einer früheren Version rechnet mit der alten Erkennung; das Kapitel bietet "Umstellen" an.
  // Der Knopf geht, sobald auch das neue Modell gerechnet ist; er rechnet die Korrekturen um (ein Schritt für "Rückgängig"), gespeichert wird nichts
  if (!DETQ) {
    const upgReady = await s.waitFor("return r.querySelector('#ag-planedit [data-pe=m3-upgrade]')?.disabled === false", 12000);
    const upg0 = await s.ev(`const pe=r.host.planEdit, p=r.host.plan, f=pe.floor(); const n=r.querySelector('#ag-planedit [data-pe-part=m3-upg]'), b=r.querySelector('#ag-planedit [data-pe=m3-upgrade]'), c=r.querySelector('#ag-planedit [data-pe-part=model3d] .ag-card');
      const R=(e)=>e.getBoundingClientRect(); return { det: f.model.det ?? null, n: p.geo(f).pieces.length, det0: p.geo(f).det ?? null, undo: pe.undoStack.length, text: n?.textContent.trim().slice(0, 28), fits: !!n && R(n).left >= R(c).left - 1 && R(n).right <= R(c).right + 1 && R(b).right <= R(n).right + 1 && R(b).left >= R(n).left - 1 && R(b).height >= 36,
        above: !!n && R(n).bottom <= R(r.querySelector('#ag-planedit [data-pe=m3-open]')).top + 1, wide: R(b).width, noteW: R(n).width }`);
    check(`${tag}: Editor: ein Modell aus einer früheren Version zeigt "Bessere Erkennung verfügbar" mit dem Knopf "Umstellen" über "Neu erkennen" und "Bearbeiten", in der Karte${mobile ? ", am Handy der Knopf unter dem Text über die ganze Breite" : ""}`,
      upgReady && upg0.det === null && upg0.det0 === null && upg0.text.startsWith("Bessere Erkennung verfügbar") && upg0.fits && upg0.above && (!mobile || upg0.wide >= upg0.noteW - 30), J(upg0));
    await s.tap('[data-pe="m3-upgrade"]');
    await s.waitFor("const pe=r.host.planEdit, f=pe.floor(); return f.model?.det === 2 && r.host.plan.geoState(f) === 'ready' && !r.querySelector('#ag-planedit [data-pe-part=m3-upg]')", 8000);
    const upg1 = await s.ev(`const pe=r.host.planEdit, p=r.host.plan, f=pe.floor(), g=p.geo(f); return { det: f.model.det, model: f.model, n: g?.pieces.length, det2: g?.det, runs: g?.pieces.filter((q) => q.run >= 0).length, undo: pe.undoStack.length, note: !!r.querySelector('#ag-planedit [data-pe-part=m3-upg]'),
      toast: r.querySelector('.ag-toast')?.textContent || '', canvas: !!r.querySelector('#ag-planedit [data-pe-m3prev] canvas'), dirty: pe.dirty?.() ?? null }`);
    check(`${tag}: "Umstellen": das Modell trägt det 2 und rechnet mit der neuen Erkennung (weniger Stücke, gerade Züge), ein Schritt für "Rückgängig", der Hinweis ist weg, eine Meldung sagt es`,
      upg1.det === 2 && upg1.det2 === 2 && upg1.n < upg0.n && upg1.runs >= 4 && upg1.undo === upg0.undo + 1 && !upg1.note && /neue Erkennung umgestellt/.test(upg1.toast) && upg1.canvas && J(upg1.model) === J({ on: true, det: 2 }), J([upg0.n, upg1]));
    await s.ev("const pe=r.host.planEdit; pe.undo(); pe.redoStack.length = 0; return 1");
    check(`${tag}: "Rückgängig" führt zurück zur alten Erkennung, der Hinweis steht wieder da`, await s.waitFor("const pe=r.host.planEdit, f=pe.floor(); return f.model.det === undefined && !!r.querySelector('#ag-planedit [data-pe-part=m3-upg]') && r.host.plan.geo(f)?.det === undefined", 6000)
      && (await s.ev("return r.host.planEdit.undoStack.length")) === upg0.undo);
    // Ein neu erstelltes Modell (Schalter aus und wieder an, ohne Korrekturen) rechnet gleich mit der neuen Erkennung; aus nimmt die Angabe wieder weg
    await s.tap('[data-pe="m3-on"]');
    await s.waitFor("return !r.querySelector('[data-pe=m3-on].on')", 4000);
    const offModel = await s.ev("return r.host.planEdit.floor().model ?? null");
    await s.tap('[data-pe="m3-on"]');
    await s.waitFor("return !!r.querySelector('[data-pe=m3-on].on')", 4000);
    const onModel = await s.ev("return r.host.planEdit.floor().model ?? null");
    check(`${tag}: ein neu erstelltes Modell rechnet mit der neuen Erkennung (det 2), kein Hinweis; ausgeschaltet bleibt nichts zurück`, offModel === null && J(onModel) === J({ on: true, det: 2 }) && !(await s.ev("return !!r.querySelector('#ag-planedit [data-pe-part=m3-upg]')")), J([offModel, onModel]));
    await s.ev("const pe=r.host.planEdit; pe.undo(); pe.undo(); pe.redoStack.length = 0; return 1");
    await s.waitFor("const f=r.host.planEdit.floor(); return f.model?.on === true && f.model.det === undefined && r.host.plan.geoState(f) === 'ready'", 6000);
  } else check(`${tag}: ein Modell mit der neuen Erkennung zeigt keinen Hinweis zum Umstellen`, !(await s.ev("return !!r.querySelector('#ag-planedit [data-pe-part=m3-upg]')")));
  // P3D-11 im Editor: verknüpfen die Programme der Vorschau nicht, zeigt das Kapitel den Hinweis statt einer leeren Fläche, 3D ist nicht wählbar
  const edBroken = await s.ev(`const pe=r.host.planEdit; const P=WebGLRenderingContext.prototype; const keep=P.getProgramParameter;
    P.getProgramParameter=function(p, n){ return n===this.LINK_STATUS ? false : keep.call(this, p, n); };
    const old=pe._m3scene; pe._m3scene=null; let out;
    try { pe.render(); out={ ok: pe._m3scene?.ok, can: pe._can3d(pe.floor()), note: !!r.querySelector('#ag-planedit [data-pe-part=model3d] .ag-pl-note.warn'), canvas: !!r.querySelector('#ag-planedit [data-pe-m3prev] canvas') }; }
    finally { P.getProgramParameter=keep; }
    pe._m3scene=old; pe.render(); return out`);
  check(`${tag}: Editor: Programme der Vorschau verknüpfen nicht: Hinweis statt leerer Fläche, kein 3D (P3D-11)`, edBroken.ok === false && edBroken.can === false && edBroken.note && !edBroken.canvas, J(edBroken));
  // Pille "Beta" (2.17.0, Wunsch des Nutzers 2026-12-14): direkt hinter "3D-Modell erstellen", in einer Zeile, nichts ragt aus der Karte
  const beta = await s.ev("const b=r.querySelector('.ag-pl-m3on .ag-otx b .ag-beta'); if (!b) return null; const t=b.parentElement.getBoundingClientRect(), x=b.getBoundingClientRect(), c=b.closest('.ag-orow').getBoundingClientRect(); return { text: b.textContent, title: !!b.title, color: getComputedStyle(b).color, line: b.getClientRects().length, right: x.right <= c.right + 1, h: Math.round(x.height), mid: Math.abs((x.top + x.bottom) / 2 - (t.top + t.bottom) / 2) < 8 }");
  check(`${tag}: Editor › Planbild: "3D-Modell erstellen" trägt die violette Pille "Beta" mit Erklärung, einzeilig, in der Karte`, beta && beta.text === "Beta" && beta.title && /^rgb\(\s*(142, 36, 170|206, 147, 216)\)/.test(beta.color) && beta.line === 1 && beta.right && beta.mid, JSON.stringify(beta));
  // Seit 2.31.0 (Wunsch des Nutzers 2026-12-17: "Diese Angaben braucht es nicht") keine Kennzahlen mehr unter der Wandhöhe
  check(`${tag}: keine Kennzahlen (Wandstücke, Türen, Fenster) im Kapitel "3D-Modell"`, await s.ev("return !r.querySelector('[data-pe-part=m3stats], .ag-pl-m3stats')"));
  await s.ev("const i=r.querySelector('input[type=number][data-pe=m3-h]'); i.value='2.8'; i.dispatchEvent(new Event('input',{bubbles:true})); i.dispatchEvent(new Event('change',{bubbles:true})); return 1");
  check(`${tag}: Wandhöhe 2,80 m im Entwurf (Zentimeter)`, (await s.ev("return r.host.planEdit.floor().model.h")) === 280);
  // 2.5.1 (Meldung des Nutzers 2026-12-10): die Vorschau ist klein, der Schalter "Startet in" ist weg
  const pv = await s.ev("const b=r.querySelector('[data-pe-m3prev]').getBoundingClientRect(); return { h: b.height, std: !!r.querySelector('[data-pe=m3-std], [data-seg=pl3dstd]'), cam: !!r.querySelector('[data-pe=m3-cam]') }");
  check(`${tag}: Editor: die Vorschau ist höchstens 240 px hoch, ohne Schalter "Startet in", ohne "Blickwinkel übernehmen" (2.12.1)`, pv.h <= 241 && pv.h > 100 && !pv.std && !pv.cam, J(pv));
  // 2.12.1 (Wunsch des Nutzers 2026-12-12): Drehen der Vorschau ändert den Entwurf nie; "3D-Modell bearbeiten" halb so breit, linksbündig
  await drag("[data-pe-m3prev]", 100, -30);
  const f3 = await s.ev("return r.host.planEdit.floor().model");
  check(`${tag}: Drehen der Vorschau ändert den Blickwinkel im Entwurf nicht`, !f3.cam, J(f3.cam));
  const ob = await s.ev("const b=r.querySelector('[data-pe=m3-open]').getBoundingClientRect(), p=r.querySelector('.ag-p3-open').getBoundingClientRect(); return { r: p.right - b.right, w: b.width / p.width, fits: b.width >= r.querySelector('[data-pe=m3-open]').scrollWidth - 1 }");
  check(`${tag}: "3D-Modell bearbeiten" rechtsbündig (2.17.1), halb so breit (oder so breit wie sein Text)`, Math.abs(ob.r) < 1 && ob.w > 0.45 && ob.w < (mobile ? 0.52 : 0.8) && ob.fits, J(ob));
  // 2.17.0 (Wunsch des Nutzers 2026-12-14): "3D-Modell bearbeiten" steht über der Vorschau, direkt unter den Angaben zum Massstab
  check(`${tag}: "3D-Modell bearbeiten" steht über der Vorschau`, await s.ev("const b=r.querySelector('[data-pe=m3-open]').getBoundingClientRect(), v=r.querySelector('[data-pe-m3prev]').getBoundingClientRect(), sc=r.querySelector('.ag-pl-m3scale').getBoundingClientRect(); return b.bottom <= v.top && b.top >= sc.bottom"));
  // ----- "Neu erkennen" (2.21.0, Wunsch des Nutzers 2026-12-16): links neben "Bearbeiten", Rückfrage, alle Korrekturen weg, Einstellungen bleiben -----
  const rb = await s.ev(`const b=r.querySelector('[data-pe=m3-redetect]'), o=r.querySelector('[data-pe=m3-open]'), c=r.querySelector('#ag-planedit [data-pe-part=model3d] .ag-card'); if (!b) return null;
    const x=b.getBoundingClientRect(), y=o.getBoundingClientRect(), k=c.getBoundingClientRect();
    return { off: b.disabled, title: b.title, label: b.getAttribute('aria-label'), text: b.textContent.trim(), same: Math.abs(x.width - y.width) < 1.5, row: Math.abs(x.top - y.top) < 1, left: x.right <= y.left, inside: x.left >= k.left && y.right <= k.right, fits: b.scrollWidth <= Math.ceil(x.width) + 1 && o.scrollWidth <= Math.ceil(y.width) + 1 }`);
  check(`${tag}: "Neu erkennen" steht links neben "Bearbeiten", gleich breit, in einer Zeile, ganz lesbar`, rb && rb.text === "Neu erkennen" && rb.label === "3D-Modell neu erkennen" && rb.same && rb.row && rb.left && rb.inside && rb.fits, J(rb));
  check(`${tag}: ohne Korrektur ist "Neu erkennen" gesperrt und nennt den Grund`, rb && rb.off && /keine Korrekturen/.test(rb.title), J(rb));
  // Korrekturen und Einstellungen in den Entwurf, dann neu erkennen
  const fixes = { hide: [[200, 200]], kinds: [[300, 300, "window"]], heights: [[250, 250, 120]], walls: [[100, 100, 200, 100, 8]], blocks: [[120, 120]], links: [["binary_sensor.haustuer", 310, 232]], thin: true, areas: [[10, 10, 50, 50]], scale: [0, 0, 100, 0, 300], ops: [[400, 400, 450, 410, "door"]], flips: [[300, 300, 1]], cuts: [[600, 600, 650, 650]] };
  await s.ev(`const p=r.host.planEdit; p._m3edit(p.floor(), (m) => Object.assign(m, ${J(fixes)}, { crop: [0, 0, 1000, 700] })); p.render(); return 1`);
  const rdBefore = await s.ev("return JSON.stringify(r.host.planEdit.floor().model)");
  check(`${tag}: mit Korrekturen ist "Neu erkennen" frei`, await s.waitFor("return r.querySelector('[data-pe=m3-redetect]')?.disabled === false", 4000));
  await s.tap('[data-pe="m3-redetect"]');
  const ask = await s.waitFor("const d=r.querySelector('#ag-confirm[open]'); return d && /3D-Modell neu erkennen\\?/.test(d.textContent) && /Korrekturen dieses Stockwerks gehen verloren/.test(d.textContent) && /Wandhöhe, Zuschnitt und Blickwinkel bleiben/.test(d.textContent)", 4000);
  check(`${tag}: "Neu erkennen" fragt zuerst und sagt, was verloren geht und was bleibt`, ask);
  await s.tap('#ag-confirm [data-c="no"]');
  await s.waitFor("return !r.querySelector('#ag-confirm[open]')", 4000);
  check(`${tag}: "Abbrechen" ändert nichts`, (await s.ev("return JSON.stringify(r.host.planEdit.floor().model)")) === rdBefore);
  await s.tap('[data-pe="m3-redetect"]');
  await s.waitFor("return !!r.querySelector('#ag-confirm[open]')", 4000);
  await s.tap('#ag-confirm [data-c="yes"]');
  await s.waitFor("const m=r.host.planEdit.floor().model; return !r.querySelector('#ag-confirm[open]') && !('hide' in m)", 4000);
  const rdAfter = await s.ev("return r.host.planEdit.floor().model");
  const fixKeys = Object.keys(fixes);
  check(`${tag}: "Neu erkennen" nimmt alle Korrekturen weg; Schalter, Wandhöhe, Zuschnitt und Blickwinkel bleiben`, rdAfter && fixKeys.every((k) => !(k in rdAfter)) && rdAfter.on === true && rdAfter.h === 280 && J(rdAfter.crop) === J([0, 0, 1000, 700]) && J(rdAfter.cam) === J(JSON.parse(rdBefore).cam), J(rdAfter));
  check(`${tag}: danach ist der Knopf wieder gesperrt, das Modell wird neu gerechnet`, await s.waitFor("return r.querySelector('[data-pe=m3-redetect]')?.disabled === true && !!r.querySelector('[data-pe-m3prev] canvas')", 8000));
  await s.tap('#ag-planedit [data-pe="undo"]');
  check(`${tag}: "Rückgängig" holt die Korrekturen zurück (gespeichert wird erst mit "Speichern")`, (await s.ev("return JSON.stringify(r.host.planEdit.floor().model)")) === rdBefore);
  // Wieder wie vorher: ohne Korrekturen und Zuschnitt
  await s.ev(`const p=r.host.planEdit; p._m3edit(p.floor(), (m) => { for (const k of ${J(fixKeys)}) delete m[k]; delete m.crop; }); p.render(); return 1`);
  await s.waitFor("return !!r.querySelector('[data-pe-m3prev] canvas')", 8000);
  // 2.13.0 (Wunsch des Nutzers 2026-12-12): unter der Fläche "2D | 3D"; in 3D steht statt der Zoom-Leiste nur "Ansicht als Standard festlegen" und legt den Blickwinkel fest
  check(`${tag}: Editor: unter der Fläche die Reiterleiste "2D | 3D"`, await s.ev("return !!r.querySelector('#ag-planedit [data-seg=pedim]') && r.querySelector('#ag-planedit [data-pe=dim].on').dataset.v === '2d'"));
  await s.tap('#ag-planedit [data-pe="dim"][data-v="3d"]');
  check(`${tag}: in 3D zeigt die Fläche das Modell, ohne Zoom-Leiste und ohne die Vorschau im Kapitel (dieselbe Zeichenfläche)`, await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-m3main canvas') && !r.querySelector('#ag-planedit [data-pe-zoom]') && !!r.querySelector('#ag-planedit [data-pe=view-keep3d]') && !r.querySelector('#ag-planedit .ag-pl-m3prev')", 8000));
  // Der Blickwinkel der Vorschau (oben gedreht) gilt auch hier; auf den gespeicherten gestellt, ist der Knopf gesperrt
  check(`${tag}: der Knopf ist gesperrt, solange der Blickwinkel dem gespeicherten gleicht`, await s.ev("const p=r.host.planEdit; const f=p.floor(); p._m3cam=p.host.plan.p3.clampCam(f.model.cam || p.host.plan.p3.CAM_DEFAULT); p._paintKeep3d(); return r.querySelector('#ag-planedit [data-pe=view-keep3d]').disabled === true"));
  await drag("#ag-planedit .ag-pl-m3main", 120, -40);
  check(`${tag}: Drehen der Fläche gibt den Knopf frei`, await s.ev("return r.querySelector('#ag-planedit [data-pe=view-keep3d]').disabled === false"));
  await s.tap('#ag-planedit [data-pe="view-keep3d"]');
  const f4 = await s.ev("return r.host.planEdit.floor().model");
  check(`${tag}: "Ansicht als Standard festlegen" legt Drehung, Neigung und Zoom als Standard fest (ganze Zahlen), das Stockwerk startet in 3D`, f4.cam && Object.values(f4.cam).every(Number.isInteger) && !f4.std, J(f4.cam));
  await s.tap('#ag-planedit [data-pe="dim"][data-v="2d"]');
  check(`${tag}: zurück auf 2D: der flache Plan mit Zoom-Leiste und die Vorschau im Kapitel`, await s.waitFor("return !!r.querySelector('#ag-planedit [data-pe-stage]') && !!r.querySelector('#ag-planedit [data-pe-zoom]') && !!r.querySelector('#ag-planedit [data-pe-m3prev] canvas')", 8000));

  // "Zuschneiden" in 3D (2.17.2, Meldung des Nutzers 2026-12-14: der Knopf tat in 3D nichts Sichtbares): er schaltet auf 2D, der Rahmen erscheint auf dem flachen Plan
  await s.tap('#ag-planedit [data-pe="dim"][data-v="3d"]');
  await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-m3main canvas')", 8000);
  await s.tap('#ag-planedit [data-pe="crop-tool"]');
  check(`${tag}: "Zuschneiden" in 3D schaltet auf den flachen Plan und zeigt den Rahmen`, await s.waitFor("const p=r.host.planEdit; return p.cropping && !p.d3 && !!r.querySelector('#ag-planedit [data-pe-stage]') && !r.querySelector('#ag-planedit .ag-pl-m3main') && r.querySelector('#ag-planedit [data-pe=dim].on')?.dataset.v === '2d'", 4000));
  await s.tap('#ag-planedit [data-pe="crop-tool"]');
  // ----- Fenster "3D-Modell bearbeiten" (2.3.0, Mockup plan-3d-v2, Variante A) -----
  await s.tap('[data-pe="m3-open"]');
  check(`${tag}: das Fenster öffnet über dem Plan-Editor, die Karte ist bereit`, await s.waitFor("return !!r.querySelector('#ag-pl3d[open] canvas.ag-p3-map') && r.host.plan3dEdit.geoState()==='ready'", 8000));
  if (!mobile) {
    const wd = await s.ev("const a=r.getElementById('ag-pl3d').getBoundingClientRect(), b=r.getElementById('ag-planedit').getBoundingClientRect(); return { a:[a.left,a.width], b:[b.left,b.width] }");
    check(`${tag}: das Fenster ist so breit wie "Plan bearbeiten" dahinter und liegt bündig darüber`, Math.abs(wd.a[1] - wd.b[1]) < 2 && Math.abs(wd.a[0] - wd.b[0]) < 2, J(wd));
  }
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
    check(`${tag}: Fenster am Handy: ein hoher Grundriss füllt die Höhe bis auf die Zeile mit Zoomleiste und kleiner 3D-Vorschau (2.11.0) und ist hineingezoomt`, tall.h > 380 && tall.gap >= 0 && tall.gap < 100 && tall.z > 1.5, J(tall));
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
  // Die eingestellte Raumhöhe steht im Reiter "Raumhöhe" (2.32.0, Wunsch des Nutzers 2026-12-18: "dass man weiss, was das gerade ist")
  const rh = await s.ev("const p=r.host.plan3dEdit; return { shown: [...r.querySelectorAll('#ag-pl3d [data-p3=h-mode][data-v=room] .ag-p3-hval')].map((x) => x.textContent.trim()), want: p._m((p.draft.h || p.p3.WALL_H_DEFAULT) / 100) + ' m' }");
  check(`${tag}: Fenster: der Reiter "Raumhöhe" nennt die eingestellte Höhe in Metern`, rh.shown.length === 1 && rh.shown[0] === rh.want && /^\d[.,]\d\d m$/.test(rh.want), J(rh));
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
  // Review 2026-12-14, P3D-4: liegt eine von Hand gesetzte Öffnung über einer erkannten mit geänderter Art, nimmt "Wie erkannt" die Art trotzdem zurück
  hm = await s.ev(`const p=r.host.plan3dEdit; const M=p.model(); const i=p.sel.openings.find((j)=>!Number.isInteger(M.openings[j].manual)); const o=M.openings[i];
    const found=M.openings.filter((q)=>!Number.isInteger(q.manual));
    p.draft.kinds=p.p3.setKind(p.draft.kinds, o, o.auto==='window'?'door':'window', found); /* kleiner als die erkannte Öffnung: ownerOf über alle Öffnungen nähme sie */ const cx=Math.round((o.x0+o.x1)/2), cy=Math.round((o.y0+o.y1)/2); p.draft.ops=[...(p.draft.ops||[]), [cx-3, cy-3, cx+4, cy+4, 'pass']]; p.render(); return (p.draft.kinds||[]).length`);
  await tapIn('[data-p3="kind-auto"]');
  const ka = await s.ev("const p=r.host.plan3dEdit; return { kinds: (p.draft.kinds||[]).length }");
  check(`${tag}: Fenster: "Wie erkannt" wirkt auch unter einer von Hand gesetzten Öffnung (P3D-4)`, hm === 1 && ka.kinds === 0, J([hm, ka]));
  await s.ev("const p=r.host.plan3dEdit; p.draft.ops=(p.draft.ops||[]).slice(0,-1); if(!p.draft.ops.length) delete p.draft.ops; p.render(); return 1");
  // P3D-2: beim Ziehen einer Wand (this.live) folgt die Vorschau dem gezogenen Stand, nicht dem Entwurf
  const live = await s.ev(`const p=r.host.plan3dEdit; if(!p.scene?.ok) return 'ohne WebGL'; p.live={...p.draft, walls:[[100,100,400,333,8]]}; p._drawPrev(true); const a=p.scene.sig; p.live=null; p._drawPrev(true); const b=p.scene.sig; return { live: a.includes('[100,100,400,333,8]'), back: !b.includes('[100,100,400,333,8]') }`);
  check(`${tag}: Fenster: die 3D-Vorschau folgt einer gezogenen Wand, danach wieder dem Entwurf (P3D-2)`, live === "ohne WebGL" || (live.live && live.back), J(live));
  // P3D-5: die Grenze je Liste gilt auch für die Art einer einzelnen Öffnung (Meldung statt späterer Ablehnung beim Speichern)
  const lim0 = await s.ev(`const p=r.host.plan3dEdit; const M=p.model(); const i=M.openings.findIndex((o)=>!Number.isInteger(o.manual)); const o=M.openings[i];
    window.__agKeep=p.draft.kinds; p.draft.kinds=Array.from({length:200},(_,k)=>[2+(k%100)*3, 1+Math.floor(k/100), 'wall']); p.sel={type:'opening', i}; p.render(); return { want: o.kind==='window'?'pass':'window' }`);
  await s.ev(`r.querySelector('#ag-pl3d [data-p3="kind"][data-v="${lim0.want}"]').scrollIntoView({block:'center'}); return 1`);
  await s.page.waitForTimeout(250);
  await s.tap(`#ag-pl3d [data-p3="kind"][data-v="${lim0.want}"]`);
  await s.page.waitForTimeout(300);
  const lim = await s.ev("const p=r.host.plan3dEdit; const after=(p.draft.kinds||[]).length; const toast=[...r.querySelectorAll('.ag-toast')].map((x)=>x.textContent).join(' | '); p.draft.kinds=window.__agKeep; p.sel=null; p.render(); return { after, toast }");
  check(`${tag}: Fenster: Art einer Öffnung über der Grenze von 200: Meldung, nichts dazu (P3D-5)`, lim.after <= 200 && /200/.test(lim.toast), J(lim));
  // P3D-9: Namen in "Verknüpft mit" nur einmal maskiert ("&" bleibt "&")
  const amp = await s.ev(`const p=r.host.plan3dEdit; const M=p.model(); const first=[...p._links(M).entries()][0]; if(!first) return 'keine Verknüpfung'; const keep=r.host._name; r.host._name=()=> 'A & B'; p.sel={type:'opening', i:first[1]}; p.render(); const txt=r.querySelector('[data-p3-part=sel]').textContent; r.host._name=keep; p.sel=null; p.render(); return txt`);
  check(`${tag}: Fenster: "Verknüpft mit" zeigt Namen ohne doppelte Maskierung (P3D-9)`, amp.includes("A & B") && !amp.includes("&amp;"), amp);
  // Block und dicke Wände (Wunsch und Entscheid des Nutzers 2026-12-15): eine gezeichnete Wand über 40 dick wird mit der Reiterleiste "Art" zum Block
  await s.ev("const p=r.host.plan3dEdit; window.__agWalls=p.draft.walls; p.draft.walls=[[100, 100, 400, 100, 150]]; p.sel={type:'drawn', i:0}; p.render(); return 1");
  const bar = await s.ev("const tabs=[...r.querySelectorAll('#ag-pl3d [data-p3=pkind]')]; return tabs.map((x)=>({ v: x.dataset.v, on: x.classList.contains('on'), icon: !!x.querySelector('svg'), dot: !!x.querySelector('.ag-p3-kdot'), text: x.textContent.trim() }))");
  check(`${tag}: Fenster: gezeichnete Wand: Reiterleiste "Art" mit Wand und Block, je Symbol und Punkt, Wand gewählt`, bar.length === 2 && bar[0].v === "wall" && bar[0].on && bar[1].v === "block" && !bar[1].on && bar.every((x) => x.icon && x.dot && x.text), J(bar));
  await s.ev(`r.querySelector('#ag-pl3d [data-p3="pkind"][data-v="block"]').scrollIntoView({block:'center'}); return 1`);
  await s.page.waitForTimeout(200);
  await s.tap('#ag-pl3d [data-p3="pkind"][data-v="block"]');
  await s.page.waitForTimeout(300);
  const blk = await s.ev(`const p=r.host.plan3dEdit; const sc=p.scene; return { wall: p.draft.walls?.[0], undo: p.undo.length, h: r.querySelector('#ag-pl3d input[type=number][data-p3=h-val]')?.value, mode: !!r.querySelector('#ag-pl3d [data-p3=h-mode]'),
    on: r.querySelector('#ag-pl3d [data-p3="pkind"][data-v="block"]')?.classList.contains('on'), kinds: sc?.ok ? (p.sel=null, p._drawPrev(true), [...new Set(sc.boxes.map((b)=>b.kind))]) : 'ohne WebGL', legend: (p._openInfo(), !!r.querySelector('#ag-p3legend[open] .ag-pl-m3legend i.b') && (r.getElementById('ag-p3legend').close(), true)) }`);
  check(`${tag}: Fenster: "Block" macht die Wand zum Block (90 cm, Dicke 150 bleibt), Höhe als Regler ohne "Raumhöhe", in 3D als Block, Legende`,
    J(blk.wall) === J([100, 100, 400, 100, 150, 90, "block"]) && blk.h === "0.90" && !blk.mode && blk.on && (blk.kinds === "ohne WebGL" || blk.kinds.includes("block")) && blk.legend, J(blk));
  // Dicke ziehen bis 200 (bis dahin 40)
  const thick = await s.ev("const p=r.host.plan3dEdit; const w=p.draft.walls[0]; const g=p._sideGrips(w, 0)[0]; const nw=p._thickWall(w, g.side, [g.x + g.nx * 400, g.y + g.ny * 400], [g.x, g.y]); return nw && nw[4]");
  check(`${tag}: Fenster: eine gezeichnete Wand lässt sich bis 200 dick ziehen`, thick === 200, J(thick));
  // Erkannte Stücke als Block: ein Stück (ein Punkt), ein ganzer Zug (ein Punkt mit 1), eine Markierung über mehrere Gruppen (genau ein Rechteck)
  const pk = async (setup) => {
    await s.ev(`const p=r.host.plan3dEdit; p.draft.blocks=undefined; delete p.draft.blocks; ${setup}; p.render(); return 1`);
    await s.ev(`r.querySelector('#ag-pl3d [data-p3="pkind"][data-v="block"]').scrollIntoView({block:'center'}); return 1`);
    await s.page.waitForTimeout(150);
    await s.tap('#ag-pl3d [data-p3="pkind"][data-v="block"]');
    await s.page.waitForTimeout(250);
    return s.ev("const p=r.host.plan3dEdit; const M=p.model(); const s=p.sel; const ps=s.type==='multi' ? s.pieces.filter((i)=>!M.pieces[i].hidden) : s.whole ? p.p3.chainOf(M, s.i) : [s.i]; return { blocks: p.draft.blocks || [], all: ps.every((i)=>M.pieces[i].block), n: ps.length, others: M.pieces.filter((q, i)=>q.block && !q.hidden && !ps.includes(i)).length }");
  };
  const one = await pk("const M=p.model(); const i=M.pieces.findIndex((q, k)=>!q.hidden && p.p3.chainOf(M, k).length > 1); p.sel={type:'piece', i, whole:false}");
  check(`${tag}: Fenster: ein Stück als Block: ein Punkt, nur dieses Stück`, one.blocks.length === 1 && one.blocks[0].length === 2 && one.all && one.n === 1 && one.others === 0, J(one));
  const chainB = await pk("const M=p.model(); const i=M.pieces.findIndex((q, k)=>!q.hidden && p.p3.chainOf(M, k).length > 1); p.sel={type:'piece', i, whole:true}");
  check(`${tag}: Fenster: ein Zug als Block: ein Punkt mit Zug, jedes Stück des Zugs`, chainB.blocks.length === 1 && chainB.blocks[0].length === 3 && chainB.blocks[0][2] === 1 && chainB.all && chainB.n > 1 && chainB.others === 0, J(chainB));
  const multiB = await pk("const M=p.model(); const H=p.floor().h; const box=[0, 0, 1000, Math.round(H / 2)]; const got=p.p3.pickBox(M, ...box); p.sel={type:'multi', pieces: got.pieces, walls: [], openings: [], box}");
  check(`${tag}: Fenster: eine Markierung als Block: genau ein Rechteck, alles darin Block, nichts daneben`, multiB.blocks.length === 1 && multiB.blocks[0].length === 4 && multiB.all && multiB.n > 1 && multiB.others === 0, J(multiB));
  await s.ev("const p=r.host.plan3dEdit; delete p.draft.blocks; p.sel=null; p.render(); return 1");
  await s.ev("const p=r.host.plan3dEdit; p.draft.walls=window.__agWalls; if(!p.draft.walls) delete p.draft.walls; p.sel=null; p.render(); return 1");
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
  // 2.17.0 (Wunsch des Nutzers 2026-12-14): das Rechteck schneidet genau aus, was darin liegt; was hineinragt, wird zugeschnitten, nie ganz entfernt
  mk = await s.ev(`const p=r.host.plan3dEdit; const M=p.model(); const c=(p.draft.cuts||[])[0]; const inC=(x,y) => c && x > c[0] + 0.5 && x < c[2] - 0.5 && y > c[1] + 0.5 && y < c[3] - 0.5;
    const left=M.pieces.flatMap((q) => q.parts || [q]); return { cuts: (p.draft.cuts||[]).length, areas: (p.draft.areas||[]).length, hide: (p.draft.hide||[]).length, inside: left.filter((q) => inC((q.x0+q.x1)/2, (q.y0+q.y1)/2)).length, trimmed: M.pieces.filter((q) => q.parts).length, undo: p.undo.length }`);
  check(`${tag}: Fenster: ein Rechteck in "Entfernen" schneidet aus (ein Eintrag, nichts bleibt darin, Stücke werden zugeschnitten statt ausgeblendet, ein Schritt)`, mk.cuts === 1 && mk.areas === 0 && mk.hide === 0 && mk.inside === 0 && mk.trimmed > 0 && mk.undo === 1, J(mk));
  await tapAt(500, 729);
  mk = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); return { cuts: (p.draft.cuts||[]).length, trimmed: M.pieces.filter((q)=>q.parts).length }");
  check(`${tag}: Fenster: ein Tipp in den ausgeschnittenen Bereich holt ihn zurück`, mk.cuts === 0 && mk.trimmed === 0, J(mk));
  // Zuschneiden im Fenster (2.6.0): am Griff ziehen, im Rahmen verschieben, ausserhalb neu aufziehen, zurücksetzen; ein Schritt je Geste
  await s.ev("const p=r.host.plan3dEdit; p.draft=JSON.parse(p.base); p.undo=[]; p.redo=[]; p.sel=null; p.tool='select'; p.render(); return 1");
  await pickTool("crop");
  const H3 = await s.ev("return r.host.plan3dEdit.floor().h");
  const cropNow = () => s.ev("const p=r.host.plan3dEdit; return { crop: p.draft.crop || null, undo: p.undo.length, hint: !!r.querySelector('[data-p3-part=sel] [data-p3=crop-reset]'), reset: !r.querySelector('[data-p3=crop-reset]').disabled }");
  let cr = await cropNow();
  check(`${tag}: Zuschneiden: ohne Zuschnitt ist "Zuschnitt zurücksetzen" gesperrt`, !cr.crop && cr.hint && !cr.reset, J(cr));
  // 2.6.1 (Meldung des Nutzers 2026-12-11: "kann auf dem Plan nichts auswählen"): beim Wählen des Werkzeugs liegen alle acht Griffe ganz im Bild,
  // der Plan ist ganz zu sehen, und die Anleitung ist ohne Rollen sichtbar (Handy: Hinweis unter der Karte mit "Zurücksetzen")
  await s.page.waitForTimeout(400);
  const vis = await s.ev(`const p=r.host.plan3dEdit; const H=p.floor().h; const {s,ox,oy,w,h}=p._xf(); const R=p.narrow?11:8;
    const pts=[[0,0],[1000,0],[1000,H],[0,H],[500,0],[500,H],[0,H/2],[1000,H/2]];
    const inside=pts.every(([x,y])=>{const X=ox+x*s,Y=oy+y*s;return X-R>=0&&X+R<=w&&Y-R>=0&&Y+R<=h;});
    const cb=r.querySelector('[data-p3-part=crop-callout]'); const rc=cb&&cb.getBoundingClientRect(); const hint=r.querySelector('.ag-p3-hint.crop');
    const body=r.querySelector('.ag-p3-tbar')||r.querySelector('.ag-dlg-body'); const br=body&&body.getBoundingClientRect();
    return { inside, z:p.view.z, narrow:p.narrow, callout: !!cb, calloutVisible: !!rc && rc.bottom <= br.top + 1, hint: !!hint }`);
  check(`${tag}: Zuschneiden: alle acht Griffe liegen ganz im Bild, der Plan ist ganz zu sehen`, vis.inside && Math.abs(vis.z - 1) < 0.01, J(vis));
  check(`${tag}: Zuschneiden: die Anleitung ist sofort zu sehen (${mobile ? "Hinweis mit Zurücksetzen unter der Karte" : "Hinweis auf der Karte"})`, mobile ? vis.callout && vis.calloutVisible : vis.hint, J(vis));
  await dragAt(0, 0, 150, 90);
  cr = await cropNow();
  check(`${tag}: Zuschneiden: der Griff oben links zieht den Rahmen (ganze Zahlen, ein Schritt)`, cr.crop && Math.abs(cr.crop[0] - 150) < 8 && Math.abs(cr.crop[1] - 90) < 8 && cr.crop[2] === 1000 && cr.crop[3] === H3 && cr.undo === 1 && cr.reset, J(cr));
  await dragAt(1000, H3, 800, H3 - 120);
  const c2 = (await cropNow()).crop;
  check(`${tag}: Zuschneiden: der Griff unten rechts zieht die andere Ecke`, c2 && Math.abs(c2[2] - 800) < 8 && Math.abs(c2[3] - (H3 - 120)) < 8 && c2[0] === cr.crop[0], J(c2));
  await dragAt((c2[0] + c2[2]) / 2 - 30, (c2[1] + c2[3]) / 2, (c2[0] + c2[2]) / 2 - 80, (c2[1] + c2[3]) / 2 + 40);
  const c3 = (await cropNow()).crop;
  check(`${tag}: Zuschneiden: im Rahmen verschiebt ihn, ohne die Grösse zu ändern`, c3 && c3[2] - c3[0] === c2[2] - c2[0] && c3[3] - c3[1] === c2[3] - c2[1] && Math.abs(c3[0] - (c2[0] - 50)) < 8, J([c2, c3]));
  await s.waitFor("return r.host.plan3dEdit.geoState()==='ready'", 8000);
  const nin = await s.ev("const p=r.host.plan3dEdit; const c=p.draft.crop; return p.model().pieces.every((q)=>q.x0>=c[0]-20 && q.x1<=c[2]+20 && q.y0>=c[1]-20 && q.y1<=c[3]+20)");
  check(`${tag}: Zuschneiden: die Erkennung rechnet nur im Rahmen (kein Wandstück ausserhalb)`, nin);
  await s.tap('[data-p3="undo"]');
  const c4 = (await cropNow()).crop;
  check(`${tag}: Zuschneiden: Rückgängig macht den letzten Schritt rückgängig`, J(c4) === J(c2), J([c4, c2]));
  await s.tap('[data-p3="crop-reset"]');
  cr = await cropNow();
  check(`${tag}: Zuschneiden: "Zuschnitt zurücksetzen" nimmt ihn weg (ein Schritt)`, !cr.crop && cr.undo === 3 + 0 || (!cr.crop && cr.undo >= 3), J(cr));
  // ----- 2.9.0 (Auftrag des Nutzers 2026-12-12): Öffnung von Hand, Arten, Umdrehen, Massstab, Wandende ziehen -----
  await s.ev("const p=r.host.plan3dEdit; p.draft=JSON.parse(p.base); p.undo=[]; p.redo=[]; p.sel=null; p.tool='select'; p.render(); return 1");
  await s.page.waitForTimeout(200);
  const wallAt = await s.ev("const M=r.host.plan3dEdit.model(); const q=M.pieces.filter((x)=>x.x1-x.x0>200&&x.y1-x.y0<30)[0]; return [q.x0, q.y0, q.x1, q.y1]");
  const wy = (wallAt[1] + wallAt[3]) / 2;
  await s.tap('#ag-pl3d [data-p3="tool"][data-v="op"]');
  check(`${tag}: das Werkzeug "Öffnung einsetzen" (seit 2.17.0 in der Leiste, vorher Knopf in der Karte "Auswahl") schaltet den Modus ein, der Hinweis sagt, was zu tun ist`, await s.ev("const p=r.host.plan3dEdit; return p.placing==='op' && /Wand/.test((r.querySelector('#ag-pl3d [data-p3-part=sel]')||{}).textContent||'')"));
  await dragAt(wallAt[0] + 60, wy, wallAt[0] + 150, wy);
  let o9 = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); return { ops:p.draft.ops||[], sel:p.sel, undo:p.undo.length, placing:p.placing, kind: p.sel&&M.openings[p.sel.i]?.kind, manual: p.sel&&M.openings[p.sel.i]?.manual }");
  check(`${tag}: Ziehen entlang der Wand setzt eine Tür quer über die Wand (mindestens 6 Einheiten dick, ganze Zahlen, ein Schritt), sie ist gewählt`, o9.ops.length === 1 && Math.abs(o9.ops[0][0] - (wallAt[0] + 60)) < 8 && Math.abs(o9.ops[0][2] - (wallAt[0] + 150)) < 8 && o9.ops[0][1] <= wallAt[1] && o9.ops[0][3] >= wallAt[3] && o9.ops[0][3] - o9.ops[0][1] >= 6 && o9.ops[0][3] - o9.ops[0][1] <= 30 && o9.ops[0][4] === "door" && o9.ops[0].slice(0, 4).every(Number.isInteger) && o9.undo === 1 && !o9.placing && o9.sel?.type === "opening" && o9.manual === 0, J([o9, wallAt]));
  const kinds9 = await s.ev("const b=[...r.querySelectorAll('#ag-pl3d [data-seg=p3kind] [data-p3=kind]')]; const rows=new Set(b.map((x)=>Math.round(x.getBoundingClientRect().top))); const seg=r.querySelector('#ag-pl3d [data-seg=p3kind]').getBoundingClientRect(); return { v:b.map((x)=>x.dataset.v), rows:rows.size, fits:b.every((x)=>x.scrollWidth<=x.clientWidth+1 && x.getBoundingClientRect().right<=seg.right+1), del:!!r.querySelector('#ag-pl3d [data-p3=sel-del]'), flips:[...r.querySelectorAll('#ag-pl3d [data-p3=flip]')].map((x)=>x.dataset.v) }");
  check(`${tag}: eine gesetzte Öffnung bietet Tür, Fenster, Durchgang, Schiebetür, Garagentor seit 2.22.0 Treppe, seit 2.24.0 Balkontür (nie "Wand"), in Zeilen ohne abgeschnittenen Text, mit Umdrehen und Löschen`, J(kinds9.v) === J(["door", "balcony", "window", "pass", "slide", "garage", "stair"]) && kinds9.rows <= 3 && kinds9.fits && kinds9.del && J(kinds9.flips) === J(["1", "2"]), J(kinds9));
  await s.tap('#ag-pl3d [data-p3="kind"][data-v="slide"]');
  await s.tap('#ag-pl3d [data-p3="flip"][data-v="1"]');
  await s.tap('#ag-pl3d [data-p3="flip"][data-v="2"]');
  o9 = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); return { ops:p.draft.ops, flips:p.draft.flips, flip:M.openings[p.sel.i].flip, undo:p.undo.length }");
  check(`${tag}: Art und Umdrehen stehen im Entwurf (Schiebetür, Anschlag und Seite = 3), je ein Schritt`, o9.ops[0][4] === "slide" && o9.flips?.length === 1 && o9.flips[0][2] === 3 && o9.flip === 3 && o9.undo === 4, J(o9));
  await s.tap('#ag-pl3d [data-p3="flip"][data-v="1"]');
  await s.tap('#ag-pl3d [data-p3="flip"][data-v="2"]');
  check(`${tag}: zweimal umdrehen nimmt den Eintrag wieder weg`, await s.ev("return !r.host.plan3dEdit.draft.flips"));
  // Eine erkannte Öffnung bietet auch "Wand" (sechs Arten, seit 2.24.0 sieben mit der Balkontür; "Bodentief" ist ein Schalter beim Fenster)
  await s.ev("const p=r.host.plan3dEdit; p.sel={type:'opening', i:0}; p.render(); return 1");
  check(`${tag}: eine erkannte Öffnung bietet alle sieben Arten`, (await s.ev("return [...r.querySelectorAll('#ag-pl3d [data-seg=p3kind] [data-p3=kind]')].map((x)=>x.dataset.v).join()")) === "door,balcony,window,pass,wall,slide,garage");
  // Türblatt (2.34.0, Wunsch des Nutzers 2026-12-18): eine Tür ohne Sensor bietet "Türblatt" mit Geschlossen, Angelehnt, Offen; mit Sensor nur den Hinweis
  const keep = await s.ev("const p=r.host.plan3dEdit; return { draft: JSON.stringify(p.draft), undo: p.undo.length, redo: p.redo.length }");
  await s.ev("const p=r.host.plan3dEdit; const q=p.model().pieces.filter((x)=>x.x1-x.x0>200&&x.y1-x.y0<30).sort((a,b)=>(b.x1-b.x0)-(a.x1-a.x0))[0]; const L=q.x1-q.x0; p.draft.ops=[...(p.draft.ops||[]), [q.x1-Math.min(90, L/3)-8, q.y0-2, q.x1-8, q.y1+2, 'door']]; p.render(); return 1");
  const lf = await s.ev(`const p=r.host.plan3dEdit; const M=p.model(); const res={ free:null, linked:null }; M.openings.forEach((o,i)=>{ if (o.kind!=='door') return; p.sel={type:'opening', i}; p.render();
    const seg=r.querySelector('#ag-pl3d [data-seg=p3leaf]'); if (seg && res.free===null) res.free=i; if (!seg && res.linked===null && /Sensor|sensor/.test(r.querySelector('#ag-pl3d [data-p3-part=sel]')?.textContent||'')) res.linked=i; }); return res`);
  check(`${tag}: Fenster: eine erkannte Tür ohne Sensor bietet "Türblatt"`, lf.free !== null, J(lf));
  if (lf.free !== null) {
    await s.ev(`const p=r.host.plan3dEdit; p.sel={type:'opening', i:${lf.free}}; p.render(); return 1`);
    const leafState = () => s.ev(`const p=r.host.plan3dEdit; const M=p.model(); const o=M.openings[p.sel.i]; const hs=p.p3.heights(M, p.draft.h||p.p3.WALL_H_DEFAULT);
      const lv=p.p3.boxes(M, p.draft.h||p.p3.WALL_H_DEFAULT).filter((x)=>x[6]==='frame' && x[7] && x[4]===0 && Math.abs(x[5]-hs.lintel)<1e-6 && x[0]<=o.x1+hs.u && x[2]>=o.x0-hs.u && x[1]<=o.y1+hs.u && x[3]>=o.y0-hs.u);
      return { tabs:[...r.querySelectorAll('#ag-pl3d [data-seg=p3leaf] [data-p3=leaf]')].map((b)=>[b.textContent.trim(), b.classList.contains('on')]), flips: p.draft.flips || null, leaf: o.leaf ?? 0, n: lv.length, fits: [...r.querySelectorAll('#ag-pl3d [data-seg=p3leaf] button')].every((b)=>b.scrollWidth<=b.clientWidth+1) }`);
    let l0 = await leafState();
    check(`${tag}: Fenster: "Türblatt": Geschlossen, Angelehnt, Offen (Geschlossen gewählt), ein Blatt in 3D, der Text passt`, J(l0.tabs.map((x) => x[1])) === J([true, false, false]) && l0.tabs.length === 3 && l0.n >= 1 && l0.fits && l0.flips === null, J(l0));
    await s.tap('#ag-pl3d [data-p3="leaf"][data-v="2"]');
    l0 = await leafState();
    check(`${tag}: Fenster: "Offen" speichert den Wert 16 in flips (nur das Blatt), in 3D schwingt es (Eckpunkte ausserhalb der Öffnung)`, l0.leaf === 2 && l0.flips?.length === 1 && l0.flips[0][2] === 16 && l0.tabs[2][1] === true, J(l0));
    await s.tap('#ag-pl3d [data-p3="leaf"][data-v="1"]');
    l0 = await leafState();
    check(`${tag}: Fenster: "Angelehnt" ersetzt den Wert (8)`, l0.leaf === 1 && l0.flips?.length === 1 && l0.flips[0][2] === 8, J(l0));
    await s.tap('#ag-pl3d [data-p3="flip"][data-v="2"]');
    l0 = await leafState();
    check(`${tag}: Fenster: Seite wechseln lässt das Blatt, wie es ist (angelehnt + Seite = 10)`, l0.leaf === 1 && l0.flips?.[0]?.[2] === 10, J(l0));
    await s.tap('#ag-pl3d [data-p3="flip"][data-v="2"]');
    await s.tap('#ag-pl3d [data-p3="leaf"][data-v="0"]');
    l0 = await leafState();
    check(`${tag}: Fenster: wieder "Geschlossen": der Eintrag fällt weg`, l0.leaf === 0 && l0.flips === null && l0.tabs[0][1] === true, J(l0));
  }
  if (lf.linked !== null) check(`${tag}: Fenster: eine Tür mit Sensor bietet kein Türblatt, nur den Hinweis`, await s.ev(`const p=r.host.plan3dEdit; p.sel={type:'opening', i:${lf.linked}}; p.render(); return !r.querySelector('#ag-pl3d [data-seg=p3leaf]') && /Sensor|sensor/.test(r.querySelector('#ag-pl3d [data-p3-part=sel]').textContent)`));
  // Zurück zum Ausgangszustand für die folgenden Prüfungen
  await s.ev("const p=r.host.plan3dEdit; p.draft=JSON.parse(arg.draft); p.undo.length=arg.undo; p.redo.length=arg.redo; p.sel={type:'opening', i:0}; p.render(); return 1", keep);

  await s.tap('#ag-pl3d [data-p3="kind"][data-v="garage"]');
  check(`${tag}: "Garagentor" an einer erkannten Öffnung steht als Korrektur ihrer Art im Entwurf`, await s.ev("const p=r.host.plan3dEdit; return (p.draft.kinds||[]).some((q)=>q[2]==='garage') && p.model().openings[0].kind==='garage'"));
  // Löschen der gesetzten Öffnung
  await s.ev("const p=r.host.plan3dEdit; p.sel={type:'opening', i:p.model().openings.findIndex((o)=>o.manual===0)}; p.render(); return 1");
  await s.tap('#ag-pl3d [data-p3="sel-del"]');
  check(`${tag}: "Löschen" nimmt die gesetzte Öffnung weg`, await s.ev("const p=r.host.plan3dEdit; return !p.draft.ops && !p.sel"));
  // Neben einer Wand: nichts wird gesetzt, eine Meldung sagt warum
  await s.tap('#ag-pl3d [data-p3="tool"][data-v="op"]');
  await dragAt(wallAt[0] + 60, wy + 80, wallAt[0] + 150, wy + 80);
  check(`${tag}: neben einer Wand wird nichts gesetzt (Meldung), der Modus bleibt`, await s.ev("const p=r.host.plan3dEdit; return !p.draft.ops && p.placing==='op' && !!r.querySelector('.ag-toast')"));
  await s.tap('#ag-pl3d [data-p3="tool"][data-v="select"]');
  if (DETQ) {
    // 2.36.0, nur an einem Modell mit der neuen Erkennung (Suite plan3ddet2-e2e.mjs): die drei Beschwerden des Nutzers vom 2026-12-19 durch die Oberfläche:
    // kleine Teile im Wandzug, "höher als andere", Probleme beim Einsetzen von Fenstern
    const keep2 = await s.ev("const p=r.host.plan3dEdit; return { draft: JSON.stringify(p.draft), undo: p.undo.length, redo: p.redo.length }");
    const w2 = await s.ev(`const p=r.host.plan3dEdit, M=p.model(); const i=M.pieces.findIndex((x)=>x.run>=0&&x.horiz&&x.x1-x.x0>200&&x.y1-x.y0<30); const q=M.pieces[i]; const ov=(a,b)=>Math.max(0,Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0))*Math.max(0,Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0));
      return { det: M.det, i, box: [q.x0, q.y0, q.x1, q.y1], chain: p.p3.chainOf(M, i).slice().sort((a,b)=>a-b), mates: M.pieces.map((x,k)=>k).filter((k)=>M.pieces[k].run===q.run),
        slivers: M.pieces.filter((x)=>x.run>=0&&Math.min(x.x1-x.x0,x.y1-x.y0)<=2&&Math.max(x.x1-x.x0,x.y1-x.y0)>50).length, over: M.openings.reduce((t,o)=>t+M.pieces.reduce((u,x)=>u+ov(x,o),0),0),
        deep: M.openings.filter((o)=>!Number.isInteger(o.manual)).every((o)=>o.run>=0&&o.sides.every((k)=>k<0||(o.horiz?M.pieces[k].y0===o.y0&&M.pieces[k].y1===o.y1:M.pieces[k].x0===o.x0&&M.pieces[k].x1===o.x1))) }`);
    check(`${tag}: neue Erkennung im Fenster: das Modell rechnet mit det 2; kein Stück liegt in einer Öffnung, jede erkannte Öffnung ist so tief wie die Wand an ihren Enden, der Zug hält seine Stücke zusammen`,
      w2.det === 2 && w2.i >= 0 && w2.over === 0 && w2.deep && w2.mates.every((k) => w2.chain.includes(k)), J(w2));
    const my = (w2.box[1] + w2.box[3]) / 2;
    await s.tap('#ag-pl3d [data-p3="tool"][data-v="op"]');
    await dragAt(w2.box[0] + 60, my, w2.box[0] + 150, my);
    await s.tap('#ag-pl3d [data-p3="kind"][data-v="window"]');
    const win = await s.ev(`const p=r.host.plan3dEdit, M=p.model(), op=(p.draft.ops||[])[0], u=1/M.mpu; if (!op) return null; const hit=(x)=>x[0]<op[2]-1&&x[2]>op[0]+1&&x[1]<op[3]&&x[3]>op[1]; const bx=p.p3.boxes(M, p.draft.h||250).filter(hit);
      return { op, glass: bx.filter((x)=>x[6]==='glass').length, top: Math.max(0,...bx.filter((x)=>x[6]==='wall').map((x)=>x[5]))/u, sill: Math.min(...bx.filter((x)=>x[6]==='glass').map((x)=>x[4]))/u, through: bx.filter((x)=>x[6]==='wall'&&x[4]===0&&x[5]>1.5*u).length }`);
    check(`${tag}: neue Erkennung: ein von Hand in die lange Wand gezogenes Fenster sitzt quer durch die ganze Wand (ein Stück, kein Bruchstück daneben), mit Brüstung, Glas und Sturz; nichts steht in voller Höhe im Fenster`,
      !!win && win.op[1] <= w2.box[1] && win.op[3] >= w2.box[3] && win.op[3] - win.op[1] <= w2.box[3] - w2.box[1] + 4 && win.glass === 1 && Math.abs(win.sill - 0.9) < 0.01 && win.through === 0 && win.top > 2.4, J([w2.box, win]));
    // Die Wand wählen, "Ganzer Zug", 1 m: die ganze gerade Wand ist niedrig, mit ihrem Fenster
    await s.tap('#ag-pl3d [data-p3="tool"][data-v="select"]');
    await tapAt(w2.box[2] - 30, my);
    const picked = await s.ev("const p=r.host.plan3dEdit; return p.sel");
    await s.tap('[data-p3="sel-scope"]');
    await s.tap('[data-p3="h-mode"][data-v="own"]');
    await s.ev("const i=r.querySelector('input[type=number][data-p3=h-val]'); i.value='1.00'; i.dispatchEvent(new Event('input',{bubbles:true})); i.dispatchEvent(new Event('change',{bubbles:true})); return 1");
    const low = await s.ev(`const p=r.host.plan3dEdit, M=p.model(), u=1/M.mpu, b=${J(w2.box)}; const bx=p.p3.boxes(M, p.draft.h||250).filter((x)=>['wall','glass','frame'].includes(x[6])&&x[0]<b[2]&&x[2]>b[0]&&x[1]<b[3]&&x[3]>b[1]);
      return { heights: p.draft.heights, top: Math.max(0,...bx.map((x)=>x[5]))/u, n: bx.length, hcm: ${J(w2.chain)}.map((k)=>M.pieces[k].hcm) }`);
    check(`${tag}: neue Erkennung: ein Tipp wählt den Wandabschnitt, "Ganzer Zug" und 1 m machen die ganze gerade Wand niedrig (ein Punkt), auch Brüstung, Glas und Rahmen des Fensters; nichts bleibt in Raumhöhe stehen`,
      picked?.type === "piece" && picked.i === w2.i && low.heights?.length === 1 && low.heights[0][2] === 100 && low.heights[0][3] === 1 && low.hcm.every((v) => v === 100) && low.n > 2 && low.top <= 1.0001, J([picked, low]));
    // "Entfernen" mit einem Tipp: der Wandabschnitt (ein Stück), nicht der Zug
    await s.tap('#ag-pl3d [data-p3="tool"][data-v="erase"]');
    await tapAt(w2.box[2] - 30, my);
    const er = await s.ev("const p=r.host.plan3dEdit, M=p.model(); return { hidden: M.pieces.map((x,k)=>x.hidden?k:-1).filter((k)=>k>=0), hide: p.draft.hide }");
    check(`${tag}: neue Erkennung: ein Tipp mit "Entfernen" nimmt genau den Wandabschnitt (ein Stück, ein Punkt ohne Zug)`, J(er.hidden) === J([w2.i]) && er.hide?.length === 1 && er.hide[0].length === 2, J(er));
    await s.ev("const p=r.host.plan3dEdit; p.draft=JSON.parse(arg.draft); p.undo.length=arg.undo; p.redo.length=arg.redo; p.sel=null; p.placing=null; p.tool='select'; p.render(); return 1", keep2);
    await s.page.waitForTimeout(200);
  }
  // Massstab messen
  await s.ev("r.querySelector('#ag-pl3d [data-p3=scale-pick]').scrollIntoView({block:'center'}); return 1");
  const mpu0 = await s.ev("return r.host.plan3dEdit.model().mpu");
  await s.tap('#ag-pl3d [data-p3="scale-pick"]');
  await s.page.waitForTimeout(mobile ? 700 : 200);
  check(`${tag}: "Messen" schaltet den Modus ein`, await s.ev("return r.host.plan3dEdit.placing==='scale'"));
  await dragAt(wallAt[0] + 20, wy + 60, wallAt[0] + 320, wy + 60);
  check(`${tag}: nach dem Ziehen fragt die Karte nach der wirklichen Länge (vorbelegt mit der Schätzung)`, await s.waitFor("const i=r.querySelector('#ag-pl3d [data-p3=scale-m]'); const p=r.host.plan3dEdit; return !!i && Number(i.value) > 0 && !!p.scaleDraft && !p.placing && !p.draft.scale"));
  await s.ev("r.querySelector('#ag-pl3d [data-p3=scale-m]').value='99999'; return 1");
  await s.tap('#ag-pl3d [data-p3="scale-apply"]');
  check(`${tag}: eine unmögliche Länge wird nicht übernommen`, await s.ev("const p=r.host.plan3dEdit; return !p.draft.scale && !!p.scaleDraft"));
  await s.ev("r.querySelector('#ag-pl3d [data-p3=scale-m]').value='6'; return 1");
  await s.tap('#ag-pl3d [data-p3="scale-apply"]');
  const sc9 = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); return { scale:p.draft.scale, mpu:M.mpu, scaled:M.scaled, text:r.querySelector('#ag-pl3d [data-p3-part=scale]')?.textContent||'', reset:!r.querySelector('#ag-pl3d [data-p3=scale-reset]').disabled }");
  check(`${tag}: 300 Einheiten = 6 m: der Massstab steht im Entwurf (cm, ganze Zahlen), das Modell rechnet damit, der Text nennt "von Hand"`, sc9.scale?.length === 5 && sc9.scale[4] === 600 && sc9.scale.every(Number.isInteger) && Math.abs(sc9.mpu - 6 / Math.hypot(sc9.scale[2] - sc9.scale[0], sc9.scale[3] - sc9.scale[1])) < 1e-9 && sc9.scaled && Math.abs(sc9.mpu - mpu0) > 1e-6 && /Hand/.test(sc9.text) && sc9.reset, J(sc9));
  await s.tap('#ag-pl3d [data-p3="scale-reset"]');
  check(`${tag}: "Wieder schätzen" nimmt den Massstab weg`, await s.ev(`const p=r.host.plan3dEdit; return !p.draft.scale && Math.abs(p.model().mpu - ${mpu0}) < 1e-9`));
  // Ende einer gezeichneten Wand ziehen
  await s.ev("const p=r.host.plan3dEdit; p.draft=JSON.parse(p.base); p.draft.walls=[[300,300,500,300,8]]; p.undo=[]; p.redo=[]; p.sel={type:'drawn', i:0}; p.tool='select'; p.render(); return 1");
  await s.page.waitForTimeout(200);
  await dragAt(500, 300, 560, 360);
  const w9 = await s.ev("const p=r.host.plan3dEdit; return { w:p.draft.walls[0], undo:p.undo.length, live:p.live, sel:p.sel }");
  check(`${tag}: das Ende einer gewählten gezeichneten Wand lässt sich ziehen (das andere bleibt, ein Schritt, die Wand bleibt gewählt)`, w9.w[0] === 300 && w9.w[1] === 300 && Math.abs(w9.w[2] - 560) < 10 && Math.abs(w9.w[3] - 360) < 10 && w9.w[4] === 8 && w9.undo === 1 && !w9.live && w9.sel?.type === "drawn", J(w9));
  // 2.12.0 (Meldung des Nutzers 2026-12-12): auch ohne vorherige Wahl am Ende ziehen; in der Mitte ziehen verschiebt die ganze Wand; ein Tipp wählt nur
  await s.ev("const p=r.host.plan3dEdit; p.sel=null; p.render(); return 1");
  await dragAt(300, 300, 240, 300);
  let w10 = await s.ev("const p=r.host.plan3dEdit; return { w:p.draft.walls[0], undo:p.undo.length, sel:p.sel }");
  check(`${tag}: ein Ende lässt sich ziehen, ohne die Wand vorher zu wählen (sie ist danach gewählt)`, Math.abs(w10.w[0] - 240) < 10 && Math.abs(w10.w[1] - 300) < 10 && w10.undo === 2 && w10.sel?.type === "drawn", J(w10));
  const mid0 = [(w10.w[0] + w10.w[2]) / 2, (w10.w[1] + w10.w[3]) / 2];
  await dragAt(mid0[0], mid0[1], mid0[0] + 70, mid0[1] - 50);
  const w11 = await s.ev("const p=r.host.plan3dEdit; return { w:p.draft.walls[0], undo:p.undo.length, live:p.live, sel:p.sel }");
  check(`${tag}: in der Mitte gezogen wandert die ganze Wand (Länge, Richtung und Dicke bleiben, ein Schritt)`, Math.abs(w11.w[0] - w10.w[0] - 70) < 10 && Math.abs(w11.w[1] - w10.w[1] + 50) < 10 && w11.w[2] - w11.w[0] === w10.w[2] - w10.w[0] && w11.w[3] - w11.w[1] === w10.w[3] - w10.w[1] && w11.w[4] === 8 && w11.undo === 3 && !w11.live && w11.sel?.type === "drawn", J([w10.w, w11]));
  await s.ev("const p=r.host.plan3dEdit; p.sel=null; p.render(); return 1");
  await tapAt((w11.w[0] + w11.w[2]) / 2, (w11.w[1] + w11.w[3]) / 2);
  check(`${tag}: ein Tipp auf die Wand wählt sie nur (nichts verschoben, kein Schritt)`, await s.ev(`const p=r.host.plan3dEdit; return p.sel?.type==='drawn' && p.undo.length===3 && JSON.stringify(p.draft.walls[0])===${J(J(w11.w))}`));
  await s.tap('[data-p3="undo"]');
  await s.tap('[data-p3="undo"]');
  // Beim Zeichnen ist die Vorschau eckig: an der Spitze der Strecke steht quer die volle Dicke der Wand (ein runder Strich wäre dort schmal)
  await pickTool("draw");
  const sq = await s.ev(`const p=r.host.plan3dEdit; p.wallT=p.wallT||'in'; p.drawing={ p0:[600,500], s0:false, p1:[700,500], s1:false, fixed:true }; p._drawMap();
    const M=p.model(); const th=Math.max(p._thick(p.wallT, M), 4/p._xf().s)/2; const {s:k,ox,oy}=p._xf(); const dpr=p.cv.width/p.cv.clientWidth; const g=p.cv.getContext('2d');
    const px=(x,y)=>[...g.getImageData(Math.round((ox+x*k)*dpr), Math.round((oy+y*k)*dpr), 1, 1).data];
    const corner=px(700-0.4, 500-th*0.8), bg=px(700+th*2+6, 500-th*0.8); p.drawing=null; p._drawMap(); return { corner, bg, th }`);
  check(`${tag}: die Wand ist beim Zeichnen eckig (auch in der Ecke am Ende der Strecke gefüllt, nie ein runder Strich)`, J(sq.corner) !== J(sq.bg), J(sq));
  await pickTool("select");
  // Eigener Ausgangszustand: die Rückgängig-Schritte davor lassen die Wand je nach Gerät an einer anderen Stelle
  await s.ev("const p=r.host.plan3dEdit; p.draft.walls=[[300,300,500,300,8]]; p.undo=[]; p.redo=[]; p.sel={type:'drawn', i:0}; p.render(); return 1");
  await s.page.waitForTimeout(200);
  await dragAt(500, 300, 560, 360);
  await s.tap('[data-p3="undo"]');
  const wback = await s.ev("const p=r.host.plan3dEdit; return { w: p.draft.walls[0], undo: p.undo.length, redo: p.redo.length, tool: p.tool, sel: p.sel }");
  check(`${tag}: Rückgängig stellt das Wandende zurück`, J(wback.w) === J([300, 300, 500, 300, 8]), J(wback));
  // 2.17.0 (Wunsch des Nutzers 2026-12-14): an der gewählten Wand je Längsseite ein eckiger Griff knapp ausserhalb; Ziehen ändert die Dicke, die andere Seite bleibt
  await s.ev("const p=r.host.plan3dEdit; p.draft.walls=[[300,300,500,300,8]]; p.undo=[]; p.redo=[]; p.sel={type:'drawn', i:0}; p.tool='select'; p.render(); return 1");
  await s.page.waitForTimeout(200);
  const grip = (side) => s.ev(`const p=r.host.plan3dEdit; const h=p._sideGrips(p.draft.walls[0]).find((q) => q.side === ${side}); return [h.x, h.y]`);
  const grips = await s.ev("const p=r.host.plan3dEdit; const off=p._gripOff(); return { at: p._sideGrips(p.draft.walls[0], 0).map((h) => [h.x, h.y]), out: p._sideGrips(p.draft.walls[0]).map((h) => Math.abs(h.y - 300) - 4), off }");
  check(`${tag}: Dicke: die gewählte Wand hat zwei Griffe, je in der Mitte einer Längsseite, knapp ausserhalb der Wand`, grips.at.length === 2 && grips.at.every(([x]) => x === 400) && grips.at.map(([, y]) => y).sort().join() === "296,304" && grips.out.every((d) => Math.abs(d - grips.off) < 0.01 && d > 0), J(grips));
  const u0 = await s.ev("return r.host.plan3dEdit.undo.length");
  let gp = await grip(1);
  await dragAt(gp[0], gp[1], gp[0], gp[1] + 16);
  const wt = await s.ev("const p=r.host.plan3dEdit; return { w:p.draft.walls[0], undo:p.undo.length, live:p.live, sel:p.sel, tv:r.querySelector('#ag-pl3d [data-p3-part=\\'tval\\']')?.textContent || '' }");
  check(`${tag}: Dicke: am unteren Griff 16 nach unten gezogen wird die Wand dicker (8 → 24), die obere Seite (y 296) bleibt, ein Schritt, die Zahl in der Karte folgt`, Math.abs(wt.w[4] - 24) <= 1 && Math.abs(wt.w[1] - wt.w[4] / 2 - 296) <= 1 && wt.w[1] === wt.w[3] && wt.undo === u0 + 1 && !wt.live && wt.sel?.type === "drawn" && /\d/.test(wt.tv), J(wt));
  gp = await grip(-1);
  await dragAt(gp[0], gp[1], gp[0], gp[1] - 260);
  const wmax = await s.ev("return r.host.plan3dEdit.draft.walls[0]");
  const bottom = wt.w[1] + wt.w[4] / 2;
  check(`${tag}: Dicke: nie über die grösste Dicke (200, bis 2026-12-15 40), die untere Seite bleibt`, wmax[4] === 200 && Math.abs(wmax[1] + wmax[4] / 2 - bottom) <= 1, J([wt.w, wmax]));
  gp = await grip(-1);
  await dragAt(gp[0], gp[1], gp[0], gp[1] + 260);
  const wmin = await s.ev("return r.host.plan3dEdit.draft.walls[0]");
  check(`${tag}: Dicke: über die andere Seite hinaus gezogen bleibt die kleinste Dicke (2), nie umgeklappt; die untere Seite bleibt`, wmin[4] === 2 && Math.abs(wmin[1] + 1 - bottom) <= 1, J(wmin));
  // Auf der Wand selbst angesetzt verschiebt der Finger sie weiter, auch wenn sie gewählt und schmal ist (am Handy fing der Griff das zuerst ab)
  await dragAt((wmin[0] + wmin[2]) / 2, wmin[1], (wmin[0] + wmin[2]) / 2 + 40, wmin[1]);
  const wmv = await s.ev("return r.host.plan3dEdit.draft.walls[0]");
  check(`${tag}: Dicke: eine gewählte schmale Wand lässt sich in der Mitte weiter verschieben (Dicke bleibt)`, Math.abs(wmv[0] - wmin[0] - 40) < 10 && wmv[4] === 2 && wmv[1] === wmin[1], J([wmin, wmv]));
  await s.ev("const p=r.host.plan3dEdit; while (p.undo.length) p.draft=JSON.parse(p.undo.pop()); p.render(); return 1");
  check(`${tag}: Dicke: Rückgängig stellt die Wand zurück`, J(await s.ev("return r.host.plan3dEdit.draft.walls[0]")) === J([300, 300, 500, 300, 8]));
  // Block (2026-12-15): Verschieben und ein Ende ziehen behalten Höhe und Art
  await s.ev("const p=r.host.plan3dEdit; p.draft.walls=[[300, 300, 500, 300, 8, 90, 'block']]; p.sel={type:'drawn', i:0}; p.render(); return 1");
  await s.page.waitForTimeout(200);
  await dragAt(400, 300, 440, 300);
  const bmv = await s.ev("return r.host.plan3dEdit.draft.walls[0]");
  await dragAt(bmv[2], bmv[3], bmv[2] + 30, bmv[3] + 60);
  const bend = await s.ev("return r.host.plan3dEdit.draft.walls[0]");
  check(`${tag}: Block: Verschieben und Ende ziehen behalten Höhe und Art`, bmv[0] !== 300 && bmv[5] === 90 && bmv[6] === "block" && (bend[2] !== bmv[2] || bend[3] !== bmv[3]) && bend[5] === 90 && bend[6] === "block", J([bmv, bend]));
  await s.ev("const p=r.host.plan3dEdit; while (p.undo.length) p.draft=JSON.parse(p.undo.pop()); p.sel=null; p.render(); return 1");
  // 2.17.0 (Meldung und Entscheid des Nutzers 2026-12-14, "ganz leer"): "Entfernen" an einer erkannten Öffnung lässt die Stelle leer, ein zweiter Tipp holt sie zurück
  await s.ev("const p=r.host.plan3dEdit; p.draft=JSON.parse(p.base); p.undo=[]; p.redo=[]; p.sel=null; p.tool='erase'; p.render(); return 1");
  await s.page.waitForTimeout(200);
  const opn = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); const i=M.openings.findIndex((o) => !Number.isInteger(o.manual) && o.kind !== 'wall' && (o.x1 - o.x0) * (o.y1 - o.y0) > 20); const o=M.openings[i]; return { i, kind: o.kind, auto: o.auto, c: [(o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2] }");
  await tapAt(opn.c[0], opn.c[1]);
  const gone = await s.ev(`const p=r.host.plan3dEdit; const M=p.model(); const o=M.openings[${opn.i}]; const b=p.p3.boxes(M); const hit=b.filter((q) => !q[8] && q[0] <= ${opn.c[0]} && q[2] >= ${opn.c[0]} && q[1] <= ${opn.c[1]} && q[3] >= ${opn.c[1]}); return { kind: o.kind, kinds: p.draft.kinds, undo: p.undo.length, boxes: hit.length }`);
  check(`${tag}: Öffnung entfernen: ein Tipp mit "Entfernen" macht die Öffnung leer (kein Quader an der Stelle, ein Schritt)`, gone.kind === "none" && (gone.kinds || []).some((k) => k[2] === "none") && gone.undo === 1 && gone.boxes === 0, J([opn, gone]));
  await tapAt(opn.c[0], opn.c[1]);
  const back = await s.ev(`const p=r.host.plan3dEdit; const o=p.model().openings[${opn.i}]; return { kind: o.kind, kinds: p.draft.kinds || [], undo: p.undo.length }`);
  check(`${tag}: Öffnung entfernen: ein zweiter Tipp holt die erkannte Art zurück (kein Eintrag mehr)`, back.kind === opn.auto && !back.kinds.some((k) => k[2] === "none") && back.undo === 2, J(back));
  // Farbiger Punkt je Art im Reiter (Vorschlag des Nutzers): dieselbe Farbe wie auf der Karte, "Wand" in der Akzentfarbe
  await s.ev(`const p=r.host.plan3dEdit; p.tool='select'; p.sel={type:'opening', i:${opn.i}}; p.render(); return 1`);
  await s.page.waitForTimeout(200);
  const dots = await s.ev("const d=r.getElementById('ag-pl3d'); const tabs=[...d.querySelectorAll('.ag-p3-kinds [data-p3=kind]')]; const prim=getComputedStyle(d.querySelector('.ag-p3')).getPropertyValue('--ag-primary'); return tabs.map((b) => { const i=b.querySelector('.ag-p3-kdot'); const bb=b.getBoundingClientRect(), ib=i?.getBoundingClientRect(); return { k: b.dataset.v, c: i ? getComputedStyle(i).backgroundColor : '', topRight: !!ib && ib.right <= bb.right && ib.right > bb.right - 20 && ib.top >= bb.top && ib.top < bb.top + 14 }; })");
  check(`${tag}: jeder Reiter der Art trägt oben rechts einen Punkt; Tür braun, Fenster türkis, Durchgang violett, wie auf der Karte`, dots.length >= 4 && dots.every((x) => x.c && x.topRight) && dots.find((x) => x.k === "door").c === "rgb(154, 91, 44)" && dots.find((x) => x.k === "window").c === "rgb(0, 151, 178)" && dots.find((x) => x.k === "pass").c === "rgb(138, 92, 214)", J(dots));
  // ----- 2.11.0: Hinweis nie auf den Wänden, kleine 3D-Vorschau am Handy, Drehung zur Auswahl, Hinweise zur Erkennung -----
  await s.ev("const p=r.host.plan3dEdit; p.draft=JSON.parse(p.base); p.undo=[]; p.redo=[]; p.sel=null; p.tool='select'; p.pane='map'; p.render(); return 1");
  await s.page.waitForTimeout(300);
  // Seit 2.30.0 (Wunsch des Nutzers 2026-12-17: "Text minimieren, in ein Info i verpacken, auch Desktop") steht die Anleitung der Werkzeuge nicht mehr
  // auf oder unter der Karte, sondern im Fenster hinter "i" in der Zoomleiste
  const hd = await s.ev("const out={}; const p=r.host.plan3dEdit; for (const k of ['select','draw','erase']) { p.tool=k; p.render(); out[k]=!!r.querySelector('#ag-pl3d .ag-p3-hint, #ag-pl3d .ag-p3-under'); } p.tool='select'; p.render(); return { out, info: !!r.querySelector('#ag-pl3d .ag-p3-zoom [data-p3=info]') }");
  check(`${tag}: keine Anleitung auf oder unter der Karte (Auswählen, Zeichnen, Entfernen), dafür "i" in der Zoomleiste`, !Object.values(hd.out).some(Boolean) && hd.info, J(hd));
  if (!mobile) {
    // (bis 2.29.x stand der Hinweis unten rechts auf der Karte)
  } else {
    // 2.12.1 (Wunsch des Nutzers 2026-12-12): keine kleine 3D-Vorschau mehr neben der Zoomleiste, der Reiter "3D" oben genügt
    const mini = await s.ev("const z=r.querySelector('#ag-pl3d .ag-p3-underrow .ag-p3-zoom'); const tb=r.querySelector('#ag-pl3d .ag-p3-tbar').getBoundingClientRect(); const b=z&&z.getBoundingClientRect(); return { mini: !!r.querySelector('#ag-pl3d .ag-p3-mini'), zoom: !!z, visible: !!b && b.bottom <= tb.top + 1 }");
    check(`${tag}: unter der Karte nur die Zoomleiste (ohne Rollen sichtbar), keine kleine 3D-Vorschau`, !mini.mini && mini.zoom && mini.visible, J(mini));
    await s.tap('#ag-pl3d [data-p3="pane"][data-v="3d"]');
    check(`${tag}: der Reiter "3D" zeigt die Vorschau`, await s.waitFor("const p=r.host.plan3dEdit; return p.pane==='3d' && !!r.querySelector('#ag-pl3d [data-p3-prev] canvas')"));
    await s.tap('#ag-pl3d [data-p3="pane"][data-v="map"]');
    await s.page.waitForTimeout(300);
  }
  // Drehung zur Auswahl: eine Wand vorn (unten im Plan) holt die Kamera auf die andere Seite
  await s.ev("const p=r.host.plan3dEdit; p.cam=p.p3.clampCam({ a: 0, t: 50, z: 1000 }); p._drawPrev(true); return 1");
  const low = await s.ev("const M=r.host.plan3dEdit.model(); const H=r.host.plan3dEdit.floor().h; const q=M.pieces.filter((x)=>x.x1-x.x0>200&&x.y1-x.y0<30).sort((a,b)=>b.y0-a.y0)[0]; return [(q.x0+q.x1)/2, (q.y0+q.y1)/2, H]");
  await tapAt(low[0], low[1]);
  await s.page.waitForTimeout(900);
  const la = await s.ev("const p=r.host.plan3dEdit; return { a:p.cam.a, sel:p.sel?.type, raf:p._lookRaf||0 }");
  check(`${tag}: eine gewählte Wand vorn dreht die Vorschau auf die andere Seite (sie liegt danach hinten, gut sichtbar)`, la.sel === "piece" && Math.abs(Math.abs(la.a) - 180) < 40 && !la.raf, J(la));
  const a1 = la.a;
  await tapAt(low[0] + 40, low[1]);
  await s.page.waitForTimeout(700);
  check(`${tag}: liegt die Auswahl schon gut sichtbar, dreht nichts mehr`, Math.abs((await s.ev("return r.host.plan3dEdit.cam.a")) - a1) < 0.5);
  // Hinweise zur Erkennung: mit einem winzigen Zuschnitt ohne Wände steht der passende Hinweis im Kapitel "Erkennung"
  check(`${tag}: das Beispiel braucht keinen Hinweis zur Erkennung`, await s.ev("return r.querySelectorAll('#ag-pl3d .ag-p3-q').length === 0"));
  await s.ev("const p=r.host.plan3dEdit; const M=p.model(); p.sel=null; p._edit((m)=>{ m.kinds=M.openings.map((o)=>[Math.round((o.x0+o.x1)/2), Math.round((o.y0+o.y1)/2), 'wall']); }); return 1");
  check(`${tag}: bleibt keine Öffnung übrig, sagt das Kapitel "Erkennung", was zu tun ist (es nennt das Werkzeug "Einsetzen", seit 2.23.0)`, await s.waitFor("const q=[...r.querySelectorAll('#ag-pl3d .ag-p3-q')]; return q.length === 1 && q[0].dataset.q==='noopenings' && q[0].textContent.includes('\"Einsetzen\"')", 4000), await s.ev("return [...r.querySelectorAll('#ag-pl3d .ag-p3-q')].map((x)=>x.dataset.q).join()"));
  // Zurück auf den Stand beim Öffnen, die folgenden Prüfungen beginnen dort
  await s.ev("const p=r.host.plan3dEdit; p.draft=JSON.parse(p.base); p.undo=[]; p.redo=[]; p.sel=null; p.tool='select'; p.render(); return 1");
  await s.page.waitForTimeout(200);
  // Das Gebüsch vor dem Haus (gebogen, im Modell viele kleine Quader). Seit 2.30.0 (Wunsch des Nutzers 2026-12-17: "Markiere default immer nur dieses
  // Stück, genau umgekehrt als heute") wählt ein Tipp nur das Stück, ein zweiter Tipp den ganzen Zug, "Ganzer Zug" ebenso
  await tapAt(500, 729);
  let e = await ed();
  const chainN = await s.ev("const p=r.host.plan3dEdit; return p.sel ? p.p3.chainOf(p.model(), p.sel.i).length : 0");
  const pc1 = await s.ev("return { txt: r.querySelector('[data-p3-part=sel]').textContent, scope: r.querySelector('[data-p3=sel-scope]')?.textContent.trim() }");
  check(`${tag}: Fenster: ein Tipp aufs gebogene Gebüsch wählt nur das Stück, "Ganzer Zug" steht bereit`, e.sel?.type === "piece" && !e.sel.whole && chainN > 10 && /Wandstück/.test(pc1.txt) && pc1.scope === "Ganzer Zug", J([e.sel, chainN, pc1]));
  await tapAt(500, 729);
  e = await ed();
  check(`${tag}: Fenster: ein zweiter Tipp wählt den ganzen Wandzug`, e.sel?.type === "piece" && e.sel.whole, J(e.sel));
  check(`${tag}: Fenster: die Auswahl nennt "Wandzug" mit Zahl der Stücke und Länge`, /Wandzug/.test(await s.ev("return r.querySelector('[data-p3-part=sel]').textContent")) && /\d+ Stücke · [\d,]+ m/.test(await s.ev("return r.querySelector('[data-p3-part=sel]').textContent")));
  await s.tap('[data-p3="sel-scope"]');
  check(`${tag}: Fenster: "Nur dieses Stück" wählt wieder nur das Stück`, (await ed()).sel?.whole === false);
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
  // Entfernen mit einem Tipp (seit 2.31.0, Meldung des Nutzers 2026-12-17: "es wird oft immer noch zu viel gelöscht"): nur das Stück, nochmals tippen
  // holt es zurück; ein mit dem ganzen Zug ausgeblendetes Stück (ein Punkt mit Zug, wie bis 2.30.x) holt mit einem Tipp den ganzen Zug zurück
  await pickTool("erase");
  const erased = () => s.ev("const p=r.host.plan3dEdit; return { hide: p.draft.hide || [], hidden: p.model().pieces.filter((q)=>q.hidden).length }");
  await tapAt(500, 729);
  let er = await erased();
  check(`${tag}: Fenster: ein Tipp mit "Entfernen" blendet nur das Stück aus, nie den ganzen Zug`, er.hide.length === 1 && er.hide[0].length === 2 && er.hidden === 1, J(er));
  await tapAt(500, 729);
  er = await erased();
  check(`${tag}: Fenster: ein zweiter Tipp holt das Stück zurück`, er.hide.length === 0 && er.hidden === 0, J(er));
  await s.ev("const p=r.host.plan3dEdit; const h=p.p3.pickAt(p.model(), 500, 729, 6); p._edit((m) => { m.hide = p.p3.toggleHide(m.hide, p.geo(), h.index, true); }); return 1");
  const was = await erased();
  await tapAt(500, 729);
  er = await erased();
  check(`${tag}: Fenster: ein Tipp auf einen ganz ausgeblendeten Zug holt den ganzen Zug zurück`, was.hidden > 10 && er.hide.length === 0 && er.hidden === 0, J([was, er]));
  await pickTool("draw");
  await tapAt(740, 304);
  await tapAt(742, 458);
  e = await ed();
  check(`${tag}: Fenster: eine Wand mit zwei Tipps, fast gerade wird gerade, sie ist gewählt`, e.draft.walls?.length === 1 && e.draft.walls[0][0] === e.draft.walls[0][2] && e.sel?.type === "drawn", J([e.draft.walls, e.sel]));
  await pickTool("erase");
  await dragAt(540, 505, 880, 540);
  e = await ed();
  check(`${tag}: Fenster: ein Rechteck schneidet die Brüstung aus (2.17.0: zugeschnitten statt ausgeblendet)`, (e.draft.cuts || []).length === 1 && (await s.ev("const p=r.host.plan3dEdit; const M=p.model(); return M.pieces.some((q)=>q.parts && q.y0>495 && q.y1<550 && q.x0>530)")), J([e.draft.cuts]));
  // Ein Stück, das nur zum Teil im Rechteck liegt, bleibt ausserhalb stehen (nie ganz entfernt), in 3D wie auf der Karte (am Kern geprüft: ein Schnitt über die linke Hälfte)
  const part = await s.ev(`const p=r.host.plan3dEdit; const G=p.geo(); const q=G.pieces.find((x) => x.x1 - x.x0 > 30); if (!q) return null; const i=G.pieces.indexOf(q);
    const c=[Math.round(q.x0 - 5), Math.round(q.y0 - 5), Math.round((q.x0 + q.x1) / 2), Math.round(q.y1 + 5)]; const M=p.p3.applyFixes(G, { cuts: [c] }); const pc=M.pieces[i];
    const b=p.p3.boxes(M).filter((x) => x[8] && x[8].p === i); return { parts: pc.parts, boxes: b.length, out: b.every((x) => x[0] >= c[2] - 0.5), keeps: b.some((x) => x[2] >= q.x1 - 0.5) }`);
  check(`${tag}: Fenster: ein angeschnittenes Stück behält seinen Teil ausserhalb, in 3D liegt nichts davon im Rechteck`, part && part.parts?.length === 1 && part.boxes >= 1 && part.out && part.keeps, J(part));
  // Loch im Boden (2.17.0, Entscheid des Nutzers: Schalter "Auch den Boden ausschneiden" im Werkzeug "Entfernen", Standard aus)
  await s.ev("const p=r.host.plan3dEdit; p.sel=null; p.render(); return 1");
  const fsw = await s.ev("const b=r.querySelector('#ag-pl3d [data-p3=cut-floor]'); return b ? b.getAttribute('aria-checked') : null");
  check(`${tag}: Loch im Boden: im Werkzeug "Entfernen" steht der Schalter "Auch den Boden ausschneiden", aus`, fsw === "false", J(fsw));
  // Der Schalter muss stehen, bevor gezogen wird (CI am Handy: das Ziehen kam einmal vor dem neuen Stand)
  for (let i = 0; i < 3; i++) {
    await s.tap('#ag-pl3d [data-p3="cut-floor"]');
    if (await s.ev("return new Promise((ok) => { let n = 0; const t = () => { const p=r.host.plan3dEdit; if (p.cutFloor) return ok(true); if (++n > 20) return ok(false); setTimeout(t, 50); }; t(); })")) break;
  }
  await dragAt(560, 600, 640, 660);
  const hole = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); const c=(p.draft.cuts||[]).at(-1); const b=p.p3.boxes(M); return { c, holes: b.filter((x) => x[6] === 'hole').length, scene: (p.scene?.boxes || []).some((x) => x.kind === 'hole') }");
  check(`${tag}: Loch im Boden: das Rechteck trägt die 1 (Boden), boxes() liefert ein Loch, der Zeichner baut es nie als Quader`, hole.c?.length === 5 && hole.c[4] === 1 && hole.holes === 1 && !hole.scene, J(hole));
  await s.tap('#ag-pl3d [data-p3="cut-floor"]');
  // Das Einsetzen einer Öffnung ist ein eigenes Werkzeug der Leiste (2.17.0 als "Tür einsetzen", Meldung des Nutzers 2026-12-14: der Knopf wurde nicht gefunden)
  await s.tap('#ag-pl3d [data-p3="tool"][data-v="op"]');
  const opt = await s.ev("const p=r.host.plan3dEdit; const b=r.querySelector('#ag-pl3d [data-p3=tool][data-v=op]'); return { placing: p.placing, tool: p.tool, on: b.getAttribute('aria-pressed'), sel: r.querySelector('#ag-pl3d [data-p3=tool][data-v=select]').getAttribute('aria-pressed') }");
  // 2.17.1 (Entscheid des Nutzers 2026-12-14): das Werkzeug heisst "Öffnung" (es setzt jede Art ein), am Handy steht das Stockwerk unter dem Titel, ohne Trennpunkt
  const nm = await s.ev("const b=r.querySelector('#ag-pl3d [data-p3=tool][data-v=op]'); const h=r.querySelector('#ag-pl3d h3.ag-ttl'); const sub=h.querySelector('.ag-ttl-sub'); const f=r.host.plan3dEdit.floor().name; const main=h.querySelector('span:last-child'); const rg=document.createRange(); rg.selectNodeContents(main.firstChild); return { tool: b.textContent.trim(), sub: sub ? sub.textContent : null, text: h.textContent, f, subTop: sub ? sub.getBoundingClientRect().top : 0, mainTop: main.getBoundingClientRect().top, lines: new Set([...rg.getClientRects()].map((x) => Math.round(x.top))).size, subSize: sub ? parseFloat(getComputedStyle(sub).fontSize) : 0, hSize: parseFloat(getComputedStyle(h).fontSize), subBlock: sub ? getComputedStyle(sub).display : '', hBox: h.getBoundingClientRect().height, textBox: main.getBoundingClientRect().height, nextTop: h.nextElementSibling ? h.nextElementSibling.getBoundingClientRect().top : 1e9, textBottom: main.getBoundingClientRect().bottom, textTop: main.getBoundingClientRect().top, dlgTop: r.querySelector('#ag-pl3d').getBoundingClientRect().top }");
  // Seit 2.23.0 (Wunsch des Nutzers 2026-12-17) heisst das Werkzeug "Einsetzen": es setzt Möbel, Öffnungen und Treppen
  check(`${tag}: das Werkzeug heisst "Einsetzen"`, nm.tool === "Einsetzen", J(nm.tool));
  check(`${tag}: Titel des Fensters ${mobile ? "mit dem Stockwerk in einer eigenen Zeile, ohne Punkt" : "in einer Zeile mit Punkt"}`, (mobile || nm.lines === 1) && (mobile ? nm.sub === nm.f && !nm.text.includes("·") && nm.subTop > nm.mainTop + 10 && nm.subBlock === "block" && nm.subSize < nm.hSize && /\s/.test(nm.text.replace(nm.f, "").slice(-1)) : nm.sub === null && nm.text.includes(`· ${nm.f}`)), J(nm));
  // Der Titel ist so hoch wie sein Text (2.17.1, Code-Review: bis dahin schrumpfte er auf 42 px, ein zweizeiliger Titel ragte über Rand und Inhalt)
  check(`${tag}: der Titel des Fensters ist so hoch wie sein Text und überdeckt den Inhalt darunter nicht`, nm.hBox >= nm.textBox - 0.5 && nm.textBottom <= nm.nextTop + 0.5, J(nm));
  check(`${tag}: "Öffnung einsetzen" in der Werkzeugleiste schaltet auf das Setzen einer Öffnung (gedrückt, "Auswählen" nicht)`, opt.placing === "op" && opt.tool === "select" && opt.on === "true" && opt.sel === "false", J(opt));
  await pickTool("select");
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
  // ----- 2.22.0 (Wünsche des Nutzers 2026-12-17, Mockup karte-oeffnungen-v1, Variante B): Werkzeuge beschriftet, Legende mit Symbolen, Öffnungen ziehen, Treppen -----
  {
    const keep = await s.ev("return JSON.stringify(r.host.plan3dEdit.draft)");
    await pickTool("select");
    const lab = await s.ev("const l=r.querySelector('#ag-pl3d .ag-p3-raillab'); return l ? l.textContent.trim() : null");
    check(`${tag}: Fenster: über der Werkzeugleiste steht "Werkzeuge" (am Handy stehen die Werkzeuge unten mit Namen)`, mobile ? lab === null : lab === "Werkzeuge", J(lab));
    // Legende (seit 2.30.0, Wunsch des Nutzers 2026-12-17: "Lass die Legende ganz weg oder auch Info i, aber dafür mit mehr Struktur"): nicht mehr unter
    // den Kapiteln, sondern hinter dem Knopf "i" neben dem Zoom, in einem Fenster mit Kapiteln
    const inSide = await s.ev("return !!r.querySelector('#ag-pl3d .ag-pl-m3legend')");
    await s.ev("r.querySelector('#ag-pl3d [data-p3=info]').scrollIntoView({block:'center'}); return 1");
    await s.tap('#ag-pl3d [data-p3="info"]');
    await s.waitFor("return !!r.querySelector('#ag-p3legend[open]')", 3000);
    const lg = await s.ev("const d=r.getElementById('ag-p3legend'); return { title: d.querySelector('h3.ag-ttl')?.textContent.trim(), chaps: [...d.querySelectorAll('.ag-chap-t')].map((x)=>x.textContent.trim()), how: d.querySelector('.ag-p3-infocard')?.textContent.trim() || '', rows: [...d.querySelectorAll('.ag-p3-legrow')].map((x)=>[x.textContent.trim(), !!x.querySelector('svg.ag-p3-lgs, .ag-p3-lgsw i')]), inside: (() => { const b=d.getBoundingClientRect(); return [...d.querySelectorAll('.ag-p3-legrow')].every((x)=>{ const q=x.getBoundingClientRect(); return q.left >= b.left - 1 && q.right <= b.right + 1; }); })() }");
    const names = lg.rows.map((x) => x[0]);
    check(`${tag}: Fenster: keine Legende mehr unter den Kapiteln; "i" neben dem Zoom öffnet "Hinweise und Legende": die Anleitung des Werkzeugs, dann Wände, Öffnungen, Treppe und Möbel, Sensoren, je Zeile mit Symbol`, !inSide && lg.title === "Hinweise und Legende" && J(lg.chaps) === J(["Auswählen", "Wände", "Öffnungen", "Treppe und Möbel", "Sensoren"]) && /antippen/.test(lg.how) && lg.rows.length === 14 && lg.rows.every((x) => x[1]) && lg.inside
      && ["Balkontür", "Möbel", "Treppe", "Schiebetür", "Garagentor", "Sensor, gehört zur Öffnung", "Block", "Ausgeblendet"].every((x) => names.includes(x)) && names.some((x) => /^Tür \(Bogen/.test(x)), J(lg));
    await s.tap('#ag-p3legend .ag-dlg-btns [data-dlg-x]');
    check(`${tag}: Fenster: "Schliessen" schliesst die Legende, das Fenster "3D-Modell bearbeiten" bleibt offen`, await s.waitFor("return !r.querySelector('#ag-p3legend[open]') && !!r.querySelector('#ag-pl3d[open]')", 3000));
    // Erkannte Tür verschieben: in der Mitte ansetzen und entlang der Wand ziehen
    const d0 = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); const i=M.openings.findIndex((o)=>o.kind==='door' && !Number.isInteger(o.manual)); const o=M.openings[i]; const h=p.p3.hingeOf(o); return { i, b:[o.x0,o.y0,o.x1,o.y1], horiz:o.horiz, h:[h.ux,h.uy,h.nx,h.ny] }");
    const cx = (d0.b[0] + d0.b[2]) / 2, cy = (d0.b[1] + d0.b[3]) / 2;
    await dragAt(cx, cy, cx + (d0.horiz ? 30 : 4), cy + (d0.horiz ? 4 : 30));
    let e1 = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); const o=p.sel?.type==='opening' ? M.openings[p.sel.i] : null; const h=o ? p.p3.hingeOf(o) : null; return { kinds:p.draft.kinds, ops:p.draft.ops, sel:o ? { kind:o.kind, manual:o.manual, b:[o.x0,o.y0,o.x1,o.y1], h:[h.ux,h.uy,h.nx,h.ny] } : null, closed: M.openings[" + d0.i + "].kind }");
    const sh = d0.horiz ? [30, 0, 30, 0] : [0, 30, 0, 30];
    check(`${tag}: Fenster: eine erkannte Tür lässt sich entlang der Wand verschieben (quer bleibt sie in der Wand)`, e1.sel && e1.sel.kind === "door" && Number.isInteger(e1.sel.manual) && J(e1.sel.b) === J(d0.b.map((v, k) => v + sh[k])) && e1.closed === "wall", J([d0, e1]));
    check(`${tag}: Fenster: Anschlag und Aufgehrichtung gehen mit (die Tür geht weiter gleich auf)`, e1.sel && J(e1.sel.h) === J(d0.h), J([d0.h, e1.sel?.h]));
    // Breite am runden Griff, Tiefe am eckigen; nie tiefer als die Wand daneben
    const grip = (type, k) => s.ev(`const p=r.host.plan3dEdit; const M=p.model(); const o=M.openings[p.sel.i]; const g=p._opGrips(o).find((q)=>q.type===${J(type)} && (q.end===${k} || q.side===${k})); return [g.x, g.y]`);
    const [ex, ey] = await grip("end", 1);
    await dragAt(ex, ey, ex + (d0.horiz ? 25 : 0), ey + (d0.horiz ? 0 : 25));
    const e2 = await s.ev("const p=r.host.plan3dEdit; const o=p.model().openings[p.sel.i]; return { b:[o.x0,o.y0,o.x1,o.y1], len:o.len }");
    check(`${tag}: Fenster: der runde Griff am Ende macht die Öffnung breiter`, Math.abs(e2.len - (d0.horiz ? d0.b[2] - d0.b[0] : d0.b[3] - d0.b[1]) - 25) <= 1, J([d0.b, e2]));
    const [sx, sy] = await grip("side", 1);
    await dragAt(sx, sy, sx + (d0.horiz ? 0 : 80), sy + (d0.horiz ? 80 : 0));
    const e3 = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); const o=M.openings[p.sel.i]; const g=p._opRange(M, o); return { d: o.horiz ? o.y1-o.y0 : o.x1-o.x0, lo:g[0], hi:g[1], c1: o.horiz ? o.y1 : o.x1 }");
    check(`${tag}: Fenster: der eckige Griff macht sie tiefer, höchstens so dick wie die Wand daneben`, e3.c1 <= e3.hi && e3.d > (d0.horiz ? d0.b[3] - d0.b[1] : d0.b[2] - d0.b[0]), J([d0.b, e3]));
    // Treppe einsetzen: Werkzeug "Öffnung einsetzen", "Treppe", eine Strecke im Raum ziehen
    await pickTool("op");
    await s.tap('[data-p3="place-kind"][data-v="stair"]');
    await dragAt(470, 560, 640, 560);
    const st1 = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); const o=p.sel?.type==='opening' ? M.openings[p.sel.i] : null; return o ? { kind:o.kind, b:[o.x0,o.y0,o.x1,o.y1], w:Math.round(p.p3.STAIR.WIDTH_M / M.mpu), tabs:[...r.querySelectorAll('#ag-pl3d [data-seg=p3stair] [data-p3=stair-dir]')].map((b)=>b.dataset.v), on:r.querySelector('#ag-pl3d [data-seg=p3kind] .on')?.dataset.v } : null");
    check(`${tag}: Fenster: "Treppe" setzt eine Treppe nach oben mitten in den Raum, 1 m breit, mit Wahl der Richtung`, st1 && st1.kind === "stairup" && st1.b[0] === 470 && st1.b[2] === 640 && Math.abs(st1.b[3] - st1.b[1] - st1.w) <= 1 && J(st1.tabs) === J(["stairup", "stairdown"]) && st1.on === "stair", J(st1));
    const ups = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); const wall=p.draft.h||p.p3.WALL_H_DEFAULT; const b=p.p3.boxes(M, wall).filter((x)=>x[6]==='stair'); return { n:b.length, want:p.p3.stairSteps(wall), rising:b.every((x,k)=>k===0||x[5]>b[k-1][5]), top:Math.round(b[b.length-1]?.[5]), wall:Math.round(p.p3.heights(M, wall).wall) }");
    check(`${tag}: Fenster: nach oben steigen die Stufen in 3D bis an die Decke`, ups.n === ups.want && ups.rising && ups.top === ups.wall, J(ups));
    await s.tap('[data-p3="stair-dir"][data-v="stairdown"]');
    const dn = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); const o=M.openings[p.sel.i]; const b=p.p3.boxes(M, p.draft.h||p.p3.WALL_H_DEFAULT); return { kind:o.kind, up:b.filter((x)=>x[6]==='stair' && x[5]>0).length, under:b.filter((x)=>x[6]==='stair' && x[5]<=0).length, hole:b.some((x)=>x[6]==='hole' && x[8]?.stair) }");
    check(`${tag}: Fenster: "Nach unten" macht ein Loch im Boden mit Stufen darunter, keine Stufen nach oben`, dn.kind === "stairdown" && dn.up === 0 && dn.under > 2 && dn.hole, J(dn));
    // Geländer (2.32.0, Wunsch des Nutzers 2026-12-18): Art als Reiterleiste (keines, Glas, normal, Mauer), die Seiten rund um ein Bild der Treppe
    const railState = () => s.ev(`const p=r.host.plan3dEdit; const M=p.model(); const o=M.openings[p.sel.i]; const q=p.draft.ops[o.manual];
      return { kind: o.kind, op: q.length === 6 ? q[5] : null, types: [...r.querySelectorAll('#ag-pl3d [data-seg=p3rail] [data-p3=rail-type]')].map((b) => [b.dataset.v, b.textContent.trim(), b.classList.contains('on')]),
        sides: [...r.querySelectorAll('#ag-pl3d [data-p3=rail-side]')].map((b) => [b.dataset.v, b.classList.contains('on'), b.disabled]), boxes: [...new Set(p.p3.boxes(M, p.draft.h || p.p3.WALL_H_DEFAULT).filter((x) => ['rail', 'glass', 'white'].includes(x[6]) && x[0] >= o.x0 - 15 && x[2] <= o.x1 + 15 && x[1] >= o.y0 - 15 && x[3] <= o.y1 + 15).map((x) => x[6]))].sort(),
        fit: [...r.querySelectorAll('#ag-pl3d .ag-p3-rail button')].every((b) => b.scrollWidth <= b.clientWidth + 1) }`);
    let rl = await railState();
    check(`${tag}: Fenster: eine Treppe nach unten zeigt "Geländer" mit Keines, Glas, Normal, Mauer (Normal gewählt) und die Seiten Ende, Links, Rechts, Anfang (links, rechts, Ende an)`,
      rl.kind === "stairdown" && J(rl.types) === J([["0", "Keines", false], ["2", "Glas", false], ["1", "Normal", true], ["3", "Mauer", false]]) && J(rl.sides.map((x) => x[0])) === J(["end", "left", "right", "start"])
      && J(rl.sides.map((x) => x[1])) === J([true, true, true, false]) && rl.op === null && rl.fit, J(rl));
    await s.tap('#ag-pl3d [data-p3="rail-type"][data-v="2"]');
    rl = await railState();
    check(`${tag}: Fenster: "Glas" setzt die Art (Wert 2 + Seiten), die Treppe in 3D bekommt Glas statt Stäbe`, rl.op === 2 + 4 * 7 && rl.types.find((x) => x[2])?.[1] === "Glas" && J(rl.boxes) === J(["glass"]), J(rl));
    await s.tap('#ag-pl3d [data-p3="rail-side"][data-v="start"]');
    rl = await railState();
    check(`${tag}: Fenster: eine Seite antippen schaltet sie ein (Anfang), nochmals aus`, rl.op === 2 + 4 * 15 && rl.sides.find((x) => x[0] === "start")[1] === true, J(rl));
    await s.tap('#ag-pl3d [data-p3="rail-side"][data-v="start"]');
    await s.tap('#ag-pl3d [data-p3="rail-side"][data-v="left"]');
    rl = await railState();
    check(`${tag}: Fenster: die Seite "Links" ausgeschaltet: nur noch rechts und am Ende`, rl.op === 2 + 4 * (2 + 4) && J(rl.sides.map((x) => x[1])) === J([true, false, true, false]), J(rl));
    await s.tap('#ag-pl3d [data-p3="rail-type"][data-v="0"]');
    rl = await railState();
    check(`${tag}: Fenster: "Keines" nimmt jedes Geländer weg (Wert 0), die Seiten sind dann gesperrt`, rl.op === 0 && rl.boxes.length === 0 && rl.sides.every((x) => x[2] === true && x[1] === false), J(rl));
    await s.tap('#ag-pl3d [data-p3="rail-type"][data-v="3"]');
    rl = await railState();
    check(`${tag}: Fenster: von "Keines" auf "Mauer": die üblichen Seiten (links, rechts, Ende) stehen wieder da`, rl.op === 3 + 4 * 7 && J(rl.boxes) === J(["white"]), J(rl));
    await s.tap('#ag-pl3d [data-p3="rail-type"][data-v="1"]');
    rl = await railState();
    check(`${tag}: Fenster: wieder "Normal" mit den Standardseiten: der Wert fällt weg (Standard wird nie gespeichert)`, rl.op === null && J(rl.boxes) === J(["rail"]), J(rl));
    await s.tap('[data-p3="stair-dir"][data-v="stairup"]');
    rl = await railState();
    check(`${tag}: Fenster: eine Treppe nach oben bietet nur Links und Rechts, ohne Geländer; "Glas" setzt beide Seiten`, rl.kind === "stairup" && J(rl.sides.map((x) => x[0])) === J(["left", "right"]) && rl.types.find((x) => x[2])?.[1] === "Keines" && rl.sides.every((x) => x[2]), J(rl));
    await s.tap('#ag-pl3d [data-p3="rail-type"][data-v="2"]');
    rl = await railState();
    check(`${tag}: Fenster: Treppe nach oben mit Glas: Wert 2 + links und rechts, Glas in 3D`, rl.op === 2 + 4 * 3 && J(rl.boxes) === J(["glass"]), J(rl));
    await s.tap('[data-p3="stair-dir"][data-v="stairdown"]');
    // "90° drehen" auch bei der Treppe (2.27.0, Meldung des Nutzers 2026-12-17)
    const tb = await s.ev("const p=r.host.plan3dEdit; const o=p.model().openings[p.sel.i]; return { turn: !!r.querySelector('#ag-pl3d [data-p3=turn]'), b:[o.x0,o.y0,o.x1,o.y1], h:o.horiz }");
    await s.tap('[data-p3="turn"]');
    const ta = await s.ev("const p=r.host.plan3dEdit; const o=p.model().openings[p.sel.i]; return { kind:o.kind, b:[o.x0,o.y0,o.x1,o.y1], h:o.horiz }");
    check(`${tag}: Fenster: eine Treppe lässt sich um 90° drehen (Länge und Tiefe tauschen, die Laufrichtung wechselt)`, tb.turn && ta.kind === "stairdown" && ta.h !== tb.h && ta.b[2] - ta.b[0] === tb.b[3] - tb.b[1] && ta.b[3] - ta.b[1] === tb.b[2] - tb.b[0], J([tb, ta]));
    await s.tap('[data-p3="turn"]');
    // Die Treppe frei verschieben und länger ziehen
    await pickTool("select");
    await s.ev("const p=r.host.plan3dEdit; const M=p.model(); p.sel={ type:'opening', i:M.openings.findIndex((o)=>o.kind==='stairdown') }; p.render(); return 1");
    const m0 = await s.ev("const p=r.host.plan3dEdit; const o=p.model().openings[p.sel.i]; return [o.x0,o.y0,o.x1,o.y1]");
    await dragAt((m0[0] + m0[2]) / 2, (m0[1] + m0[3]) / 2, (m0[0] + m0[2]) / 2 - 40, (m0[1] + m0[3]) / 2 + 30);
    const m1 = await s.ev("const p=r.host.plan3dEdit; const o=p.model().openings[p.sel.i]; return { kind:o.kind, b:[o.x0,o.y0,o.x1,o.y1] }");
    // Jeder Knopf der Auswahl fasst seinen Text (2.31.0, Bildschirmfoto des Nutzers 2026-12-18: "Anfang am anderen Ende" lief über den Rand)
    const fit = await s.ev(`return [...r.querySelectorAll('#ag-pl3d .ag-p3-btns > .ag-btn')].filter((b) => b.offsetWidth).map((b) => { const br=b.getBoundingClientRect();
      const ink=[...b.childNodes].map((n) => { const g=document.createRange(); g.selectNodeContents(n); return g.getBoundingClientRect(); }).filter((x) => x.width);
      return { t: b.textContent.trim(), over: Math.max(0, b.scrollWidth - b.clientWidth, ...ink.map((x) => Math.ceil(x.right - br.right + 1)), ...ink.map((x) => Math.ceil(br.left + 1 - x.left))) }; })`);
    check(`${tag}: Fenster: Treppe gewählt, jeder Knopf der Auswahl fasst seinen Text (nichts läuft über den Rand)`, fit.length >= 3 && fit.some((b) => /Anfang|other end/.test(b.t)) && fit.every((b) => b.over === 0), J(fit));
    check(`${tag}: Fenster: eine Treppe lässt sich frei verschieben (in beide Richtungen)`, m1.kind === "stairdown" && J(m1.b) === J([m0[0] - 40, m0[1] + 30, m0[2] - 40, m0[3] + 30]), J([m0, m1]));
    const [tx, ty] = await grip("side", 1);
    await dragAt(tx, ty, tx, ty + 30);
    const m2 = await s.ev("const p=r.host.plan3dEdit; const o=p.model().openings[p.sel.i]; return [o.x0,o.y0,o.x1,o.y1]");
    check(`${tag}: Fenster: am eckigen Griff wird die Treppe breiter, so breit man will`, m2[3] - m2[1] === m1.b[3] - m1.b[1] + 30, J([m1.b, m2]));
    // ----- Möbel (2.23.0, Wunsch des Nutzers 2026-12-17): "Einsetzen" › "Möbel" über "Öffnungen"; ein Tipp stellt es in Standardgrösse hin -----
    await pickTool("op");
    const pc = await s.ev("return { furn:[...r.querySelectorAll('#ag-pl3d [data-seg=p3furn] [data-p3=place-kind]')].map((b)=>b.textContent.trim()), open:[...r.querySelectorAll('#ag-pl3d [data-seg=p3place] [data-p3=place-kind]')].map((b)=>b.dataset.v), first: (() => { const a=r.querySelector('#ag-pl3d [data-seg=p3furn]'), b=r.querySelector('#ag-pl3d [data-seg=p3place]'); return a && b && a.getBoundingClientRect().top < b.getBoundingClientRect().top; })() }");
    // Seit 2.30.0 (Entscheid des Nutzers 2026-12-17) in Kategorien: eine Reiterleiste darüber, Wohnen zuerst
    check(`${tag}: Fenster: "Einsetzen" bietet oben die Möbel der Kategorie "Wohnen", darunter die Öffnungen "In der Wand" und "Treppe"`, J(pc.furn) === J(["Sofa", "Sofa L-Form", "Tisch", "Esstisch", "Stuhl", "Sideboard", "Pult", "Fernseher", "TV-Gerät", "Pflanze"]) && J(pc.open) === J(["wall", "stair"]) && pc.first, J(pc));
    const cats = await s.ev("return { cats:[...r.querySelectorAll('#ag-pl3d [data-seg=p3fcat] [data-p3=fcat]')].map((b)=>[b.dataset.v, b.textContent.trim(), !!b.querySelector('svg')]), on: r.querySelector('#ag-pl3d [data-seg=p3fcat] .on')?.dataset.v, above: r.querySelector('#ag-pl3d [data-seg=p3fcat]').getBoundingClientRect().bottom <= r.querySelector('#ag-pl3d [data-seg=p3furn]').getBoundingClientRect().top + 1 }");
    check(`${tag}: Fenster: Kategorien Wohnen, Schlafen, Küche, Bad mit Symbol über den Möbeln, "Wohnen" gewählt`, J(cats.cats.map((c) => c[1])) === J(["Wohnen", "Schlafen", "Küche", "Bad"]) && cats.cats.every((c) => c[2]) && cats.on === "living" && cats.above, J(cats));
    const inCat = async (c) => { await s.tap(`#ag-pl3d [data-p3="fcat"][data-v="${c}"]`); return s.ev("return [...r.querySelectorAll('#ag-pl3d [data-seg=p3furn] [data-p3=place-kind]')].map((b)=>b.dataset.v)"); };
    const byCat = { sleeping: await inCat("sleeping"), kitchen: await inCat("kitchen"), bath: await inCat("bath") };
    check(`${tag}: Fenster: jede Kategorie zeigt ihre Möbel (Schlafen: Bett, Kommode, Schrank, Gestell; Küche: Küchenzeile, Kücheninsel, Kühlschrank; Bad: WC, Lavabo, Dusche, Badewanne)`, J(byCat) === J({ sleeping: ["bed", "dresser", "wardrobe", "shelf"], kitchen: ["kitchen", "island", "fridge"], bath: ["toilet", "basin", "shower", "bathtub"] }), J(byCat));
    await inCat("living");
    await s.tap('[data-p3="place-kind"][data-v="sofa"]');
    const onTabs = await s.ev("return [...r.querySelectorAll('#ag-pl3d [data-p3=place-kind].on')].map((b)=>b.dataset.v)");
    check(`${tag}: Fenster: nur das gewählte Möbel ist markiert (die Leiste der Öffnungen zeigt keine Kapsel)`, J(onTabs) === J(["sofa"]), J(onTabs));
    await tapAt(640, 300);
    const so = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); const o=p.sel?.type==='opening' ? M.openings[p.sel.i] : null; return o ? { kind:o.kind, b:[o.x0,o.y0,o.x1,o.y1], w:Math.round(2.0/M.mpu), d:Math.round(0.9/M.mpu), title:r.querySelector('#ag-pl3d [data-p3-part=sel] .ag-p3-title b')?.textContent.trim(), tabs:[...r.querySelectorAll('#ag-pl3d [data-seg=p3kind] [data-p3=kind]')].map((b)=>b.dataset.v) } : null");
    check(`${tag}: Fenster: ein Tipp stellt ein Sofa in Standardgrösse (2,0 × 0,9 m) um den Punkt, die Auswahl nennt es und bietet die Möbel`, so && so.kind === "sofa" && Math.abs(so.b[2] - so.b[0] - so.w) <= 1 && Math.abs(so.b[3] - so.b[1] - so.d) <= 1 && Math.abs((so.b[0] + so.b[2]) / 2 - 640) <= 1 && so.title === "Sofa" && J(so.tabs) === J(["sofa", "sofal", "table", "dining", "chair", "sideboard", "desk", "tv", "tvset", "plant"]), J(so));
    // L-Sofa (2.32.0): im Möbel-Reiter "Sofa L-Form", dazu "Liege auf der anderen Seite"; die Karte zeichnet das L, 3D baut es
    await s.tap('#ag-pl3d [data-seg=p3kind] [data-p3="kind"][data-v="sofal"]');
    const sl = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); const o=M.openings[p.sel.i]; const b=p.p3.boxes(M, p.draft.h||p.p3.WALL_H_DEFAULT); return { kind:o.kind, title:r.querySelector('#ag-pl3d [data-p3-part=sel] .ag-p3-title b')?.textContent.trim(), side:[...r.querySelectorAll('#ag-pl3d [data-p3=flip][data-v=\"1\"]')].map((x)=>x.textContent.trim()), turn: !!r.querySelector('#ag-pl3d [data-p3=flip][data-v=\"3\"]'), cushions: b.filter((x)=>x[6]==='cushion').length, icon: !!r.querySelector('#ag-pl3d [data-seg=p3kind] [data-v=sofal] svg') }");
    check(`${tag}: Fenster: "Sofa L-Form" im Möbel-Reiter: die Auswahl nennt es, bietet "Liege auf der anderen Seite" und "Umdrehen", in 3D stehen Kissen`, sl.kind === "sofal" && sl.title === "Sofa L-Form" && J(sl.side) === J(["Liege auf der anderen Seite"]) && sl.turn && sl.cushions >= 4 && sl.icon, J(sl));
    await s.tap('#ag-pl3d [data-p3="flip"][data-v="1"]');
    const sf = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); const o=M.openings[p.sel.i]; return { flip: (p.draft.flips||[]).length, op: o.flip }");
    check(`${tag}: Fenster: "Liege auf der anderen Seite" merkt die Spiegelung (ein Eintrag in flips)`, sf.flip >= 1, J(sf));
    await s.tap('#ag-pl3d [data-p3="flip"][data-v="1"]');
    await s.tap('#ag-pl3d [data-seg=p3kind] [data-p3="kind"][data-v="sofa"]');
    const fb = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); const b=p.p3.boxes(M, p.draft.h||p.p3.WALL_H_DEFAULT); const n=(k)=>b.filter((x)=>x[6]===k).length; return { fabric:n('fabric'), cushion:n('cushion'), legs:n('walnut'), shadow:n('shadow') }");
    check(`${tag}: Fenster: in 3D steht das Sofa aus Unterbau, Rücken und zwei Armlehnen, mit Kissen, Füssen und Schatten (seit 2.29.0)`, fb.fabric === 4 && fb.cushion >= 2 && fb.legs === 4 && fb.shadow === 1, J(fb));
    await pickTool("select");
    await s.ev("const p=r.host.plan3dEdit; const M=p.model(); p.sel={ type:'opening', i:M.openings.findIndex((o)=>o.kind==='sofa') }; p.render(); return 1");
    const f0 = await s.ev("const p=r.host.plan3dEdit; const o=p.model().openings[p.sel.i]; return [o.x0,o.y0,o.x1,o.y1]");
    await dragAt((f0[0] + f0[2]) / 2, (f0[1] + f0[3]) / 2, (f0[0] + f0[2]) / 2 - 30, (f0[1] + f0[3]) / 2 + 25);
    const f1 = await s.ev("const p=r.host.plan3dEdit; const o=p.model().openings[p.sel.i]; return [o.x0,o.y0,o.x1,o.y1]");
    check(`${tag}: Fenster: ein Möbel lässt sich frei verschieben`, J(f1) === J([f0[0] - 30, f0[1] + 25, f0[2] - 30, f0[3] + 25]), J([f0, f1]));
    const [fx, fy] = await grip("side", 1);
    const len0 = f1[2] - f1[0];
    await dragAt(fx, fy, fx, fy + len0);
    const f2 = await s.ev("const p=r.host.plan3dEdit; const o=p.model().openings[p.sel.i]; return { b:[o.x0,o.y0,o.x1,o.y1], kind:o.kind, h:o.horiz }");
    // Seit 2.27.0 (Meldung des Nutzers 2026-12-17: das Lavabo drehte sich beim Vergrössern) wird es höchstens so tief wie lang, die Richtung bleibt
    // 2.27.0 höchstens so tief wie lang; seit 2.28.0 (Meldung des Nutzers 2026-12-17: es drehte sich trotzdem) wieder beliebig tief, die Richtung bleibt
    check(`${tag}: Fenster: ein Möbel wird am eckigen Griff beliebig tief, auch tiefer als lang, und dreht sich dabei nie`, f2.kind === "sofa" && f2.b[3] - f2.b[1] > len0 && f2.h === true, J([f1, f2]));
    await s.tap('[data-p3="turn"]');
    const f3 = await s.ev("const p=r.host.plan3dEdit; const o=p.model().openings[p.sel.i]; return { b:[o.x0,o.y0,o.x1,o.y1], kind:o.kind }");
    check(`${tag}: Fenster: "90° drehen" tauscht Länge und Tiefe um die Mitte`, f3.kind === "sofa" && f3.b[2] - f3.b[0] === f2.b[3] - f2.b[1] && f3.b[3] - f3.b[1] === f2.b[2] - f2.b[0], J([f2, f3]));
    // Art wechseln über die Kategorie (2.30.0): "Schlafen" zeigt Bett, Kommode, Schrank; das Sofa bleibt, bis eine Art gewählt ist
    await s.tap('#ag-pl3d [data-p3="fcat"][data-v="sleeping"]');
    const sc = await s.ev("const p=r.host.plan3dEdit; return { kind: p.model().openings[p.sel.i].kind, tabs:[...r.querySelectorAll('#ag-pl3d [data-seg=p3kind] [data-p3=kind]')].map((b)=>b.dataset.v), on: r.querySelector('#ag-pl3d [data-seg=p3kind] .on')?.dataset.v || null }");
    check(`${tag}: Fenster: am gewählten Möbel wechselt "Schlafen" nur die Liste, das Sofa bleibt (keine Kapsel)`, sc.kind === "sofa" && J(sc.tabs) === J(["bed", "dresser", "wardrobe", "shelf"]) && sc.on === null, J(sc));
    await s.tap('[data-p3="kind"][data-v="wardrobe"]');
    const f4 = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); const o=M.openings[p.sel.i]; const b=p.p3.boxes(M, p.draft.h||p.p3.WALL_H_DEFAULT); const w=Math.max(...b.filter((x)=>!x[8] && p.p3.isDecor(x[6]) && x[6]!=='frame').map((x)=>x[5])); return { kind:o.kind, b:[o.x0,o.y0,o.x1,o.y1], top:w, wall:p.p3.heights(M, p.draft.h||p.p3.WALL_H_DEFAULT).wall }");
    check(`${tag}: Fenster: aus dem Sofa wird ein Schrank in derselben Grösse, in 3D unter der Decke`, f4.kind === "wardrobe" && J(f4.b) === J(f3.b) && f4.top < f4.wall && f4.top > f4.wall * 0.7, J(f4));
    // Eigene Höhe (2.31.0, Wunsch des Nutzers 2026-12-17): beim Schrank "Höhe" mit "Standard | Eigene"; "Eigene" setzt die Standardhöhe als eigenen Wert,
    // die Zahl ändert ihn, "Standard" nimmt ihn weg; in 3D so hoch, wie eingestellt
    const fh = () => s.ev("const p=r.host.plan3dEdit; const M=p.model(); const o=M.openings[p.sel.i]; const b=p.p3.boxes(M, p.draft.h||p.p3.WALL_H_DEFAULT); const top=Math.max(...b.filter((x)=>!x[8] && p.p3.isDecor(x[6]) && x[6]!=='frame').map((x)=>x[5])); return { row: !!r.querySelector('#ag-pl3d [data-seg=p3fh]'), on: r.querySelector('#ag-pl3d [data-seg=p3fh] .on')?.dataset.v, entry: p.draft.ops[o.manual], m: +(top * M.mpu).toFixed(2) }");
    let h0 = await fh();
    check(`${tag}: Fenster: der Schrank bietet "Höhe" mit "Standard" (gewählt) und "Eigene"`, h0.row && h0.on === "std" && h0.entry.length === 5, J(h0));
    await s.tap('#ag-pl3d [data-p3="fh-mode"][data-v="own"]');
    h0 = await fh();
    check(`${tag}: Fenster: "Eigene" setzt die Standardhöhe 2,10 m als eigenen Wert`, h0.on === "own" && h0.entry[5] === 210 && Math.abs(h0.m - 2.1) < 0.011, J(h0));
    await s.ev("const i=r.querySelector('#ag-pl3d input[type=number][data-p3=fh-val]'); i.value='1.50'; i.dispatchEvent(new Event('input',{bubbles:true})); i.dispatchEvent(new Event('change',{bubbles:true})); return 1");
    h0 = await fh();
    check(`${tag}: Fenster: 1,50 m im Zahlfeld macht den Schrank in 3D 1,50 m hoch (ein Schritt für Rückgängig)`, h0.entry[5] === 150 && Math.abs(h0.m - 1.5) < 0.011, J(h0));
    await s.tap('#ag-pl3d [data-p3="fh-mode"][data-v="std"]');
    h0 = await fh();
    check(`${tag}: Fenster: "Standard" nimmt die eigene Höhe wieder weg`, h0.on === "std" && h0.entry.length === 5, J(h0));
    // ----- Fenster bodentief und Balkontür (2.24.0, Wünsche des Nutzers 2026-12-17) -----
    await s.ev(`const p=r.host.plan3dEdit; p.draft=JSON.parse(${J(keep)}); const M=p.model(); p.sel={ type:'opening', i:M.openings.findIndex((o)=>o.kind==='window') }; p.placeKind=null; p.placing=null; p.render(); return 1`);
    const w0 = await s.ev("const p=r.host.plan3dEdit; return { row: !!r.querySelector('#ag-pl3d [data-p3=floorlen]'), on: r.querySelector('#ag-pl3d [data-p3=floorlen]')?.getAttribute('aria-checked'), tab: r.querySelector('#ag-pl3d [data-seg=p3kind] .on')?.dataset.v }");
    check(`${tag}: Fenster: ein Fenster bietet den Schalter "Bodentief" (aus), der Reiter "Fenster" ist gewählt`, w0.row && w0.on === "false" && w0.tab === "window", J(w0));
    await s.tap('[data-p3="floorlen"]');
    const w1 = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); const o=M.openings[p.sel.i]; const b=p.p3.boxes(M, p.draft.h||p.p3.WALL_H_DEFAULT); const r0=[o.x0,o.y0,o.x1,o.y1]; const at=b.filter((x)=>x[0]<=r0[2] && x[2]>=r0[0] && x[1]<=r0[3] && x[3]>=r0[1] && (x[6]==='glass')); return { kind:o.kind, kinds:p.draft.kinds, on: r.querySelector('#ag-pl3d [data-p3=floorlen]')?.getAttribute('aria-checked'), tab: r.querySelector('#ag-pl3d [data-seg=p3kind] .on')?.dataset.v, glass0: at.length ? Math.min(...at.map((x)=>x[4])) : null }");
    check(`${tag}: Fenster: "Bodentief" macht das Fenster bodentief (Glas ab dem Boden), der Reiter bleibt "Fenster"`, w1.kind === "windowfull" && w1.on === "true" && w1.tab === "window" && w1.glass0 === 0 && w1.kinds?.some((k) => k[2] === "windowfull"), J(w1));
    await s.tap('[data-p3="floorlen"]');
    check(`${tag}: Fenster: noch einmal "Bodentief" gibt die Brüstung zurück (keine Korrektur mehr)`, (await s.ev("const p=r.host.plan3dEdit; return p.model().openings[p.sel.i].kind + '|' + JSON.stringify(p.draft.kinds||[])")) === "window|[]");
    await s.ev("const p=r.host.plan3dEdit; const M=p.model(); p.sel={ type:'opening', i:M.openings.findIndex((o)=>o.kind==='door') }; p.render(); return 1");
    await s.tap('[data-p3="kind"][data-v="balcony"]');
    const bd = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); const o=M.openings[p.sel.i]; return { kind:o.kind, flip: !!r.querySelector('#ag-pl3d [data-p3=flip][data-v=\"1\"]'), link: [...p.p3.linkMap(M, p._marks(), p.draft.links).entries()].filter(([,i])=>i===p.sel.i).map(([e])=>e) }");
    check(`${tag}: Fenster: eine Tür wird zur Balkontür, behält Anschlag und Seite und ihren Türkontakt`, bd.kind === "balcony" && bd.flip && bd.link.includes("binary_sensor.haustuer"), J(bd));
    // ----- Türen frei platzieren (2.27.0, Wunsch des Nutzers 2026-12-17): auf eine andere Wand ziehen, sie rastet in deren Mitte ein; 90° drehen -----
    await s.ev(`const p=r.host.plan3dEdit; p.draft=JSON.parse(${J(keep)}); const M=p.model(); p.sel={ type:'opening', i:M.openings.findIndex((o)=>o.kind==='door') }; p.render(); return 1`);
    const mv = await s.ev("const p=r.host.plan3dEdit; const M=p.model(); const o=M.openings[p.sel.i]; const v=M.pieces.filter((q)=>!q.hidden && q.y1-q.y0 > 3*(q.x1-q.x0) && q.y1-q.y0 > 120).sort((a,b)=>b.x0-a.x0)[0]; return { c:[(o.x0+o.x1)/2,(o.y0+o.y1)/2], w:[(v.x0+v.x1)/2,(v.y0+v.y1)/2] }");
    await dragAt(mv.c[0], mv.c[1], mv.w[0] + 3, mv.w[1]);
    const mv2 = await s.ev("const p=r.host.plan3dEdit; const o=p.sel?.type==='opening' ? p.model().openings[p.sel.i] : null; return o ? { kind:o.kind, cx:(o.x0+o.x1)/2, cy:(o.y0+o.y1)/2, manual:o.manual } : null");
    check(`${tag}: Fenster: eine Tür lässt sich frei auf eine andere Wand ziehen und rastet quer in deren Mitte ein`, mv2 && mv2.kind === "door" && Number.isInteger(mv2.manual) && Math.abs(mv2.cx - mv.w[0]) <= 1 && Math.abs(mv2.cy - mv.w[1]) <= 2, J([mv, mv2]));
    const t0 = await s.ev("const p=r.host.plan3dEdit; return p.model().openings[p.sel.i].horiz");
    // Nach einem Ziehen mit dem Finger verliert der erste Tipp im Testbrowser seinen Klick (wie bei pickTool): einmal nachtippen
    for (let n = 0; n < 2; n++) {
      await s.ev("r.querySelector('#ag-pl3d [data-p3=turn]').scrollIntoView({block:'center'}); return 1");
      await s.tap('[data-p3="turn"]');
      if (await s.waitFor(`const p=r.host.plan3dEdit; return p.model().openings[p.sel.i]?.horiz !== ${J(t0)}`, 1500)) break;
    }
    const t1 = await s.ev("const p=r.host.plan3dEdit; const o=p.model().openings[p.sel.i]; return { h:o.horiz, kind:o.kind }");
    check(`${tag}: Fenster: "90° drehen" dreht auch eine Tür (andere Richtung der Wand)`, t1.kind === "door" && t1.h !== t0, J([t0, t1]));
    // Wieder wie vorher (die folgenden Prüfungen bauen auf dem Entwurf davor auf)
    await s.ev(`const p=r.host.plan3dEdit; p.draft=JSON.parse(${J(keep)}); p.sel=null; p.placeKind=null; p.render(); return 1`);
  }
  // Seit 2.30.0 (Wunsch des Nutzers 2026-12-17: "Das muss automatisch funktionieren, streich es raus") keine Wahl "Nur dicke | Auch dünne Linien" und
  // keine Kennzahlen mehr im Kapitel "Erkennung"; ein früher gespeichertes `thin` rechnet weiter ein eigenes Modell
  const setThin = (on) => s.ev(`const e=r.host.plan3dEdit; e.sel=null; e._edit((m) => { if (${on}) m.thin = true; else delete m.thin; }); return 1`);
  check(`${tag}: Fenster: im Kapitel "Erkennung" weder die Wahl der dünnen Linien noch die Kennzahlen`, await s.ev("return !r.querySelector('#ag-pl3d [data-seg=p3thin], #ag-pl3d [data-p3=thin], #ag-pl3d [data-p3-part=stats]')"));
  await setThin(true);
  check(`${tag}: Fenster: ein gespeichertes "thin" rechnet weiter ein eigenes Modell`, (await ed()).draft.thin === true && (await s.waitFor("return r.host.plan3dEdit.geoState()==='ready'", 8000)));
  // "Speichern" im Fenster (2.20.0, Wunsch des Nutzers 2026-12-15): speichert den Plan mit den Änderungen hier, das Fenster bleibt offen, danach
  // "Keine Änderungen" hier und im Plan-Editor; die drei Knöpfe der Fusszeile passen nebeneinander (auch am Handy)
  {
    const foot = await s.ev("const b = [...r.querySelectorAll('#ag-pl3d .ag-pl-fbtns .ag-btn')]; const d = r.getElementById('ag-pl3d').getBoundingClientRect(); return { n: b.length, keys: b.map((x) => x.dataset.p3), fit: b.every((x) => { const q = x.getBoundingClientRect(); return q.left >= d.left && q.right <= d.right + 1 && x.scrollWidth <= x.clientWidth + 1; }), saveOn: !r.querySelector('#ag-pl3d [data-p3=\"save\"]').disabled }");
    check(`${tag}: Fenster: Fusszeile mit "Speichern", "Abbrechen", "Übernehmen", alle passen, "Speichern" frei bei Änderungen`, foot.n === 3 && J(foot.keys) === J(["save", "cancel", "apply"]) && foot.fit && foot.saveOn, J(foot));
    await s.sim("window.__planSaved = null; return 1");
    await s.tap('[data-p3="save"]');
    const savedHere = await s.waitFor("return r.host.plan3dEdit.active && !r.host.plan3dEdit.saving && !r.host.plan3dEdit.dirty() && !r.host.planEdit.dirty()", 8000);
    const who = await s.sim("return window.__planSaved");
    const pm0 = await s.ev("return { m: r.host.planEdit.floor().model, open: !!r.querySelector('#ag-pl3d[open]'), txt: r.querySelector('#ag-pl3d [data-p3-part=foot] .ag-pl-cnt')?.textContent.trim(), saveOff: r.querySelector('#ag-pl3d [data-p3=\"save\"]').disabled, peOff: r.querySelector('#ag-planedit [data-pe=\"save\"]')?.disabled }");
    check(`${tag}: Fenster: "Speichern" speichert den Plan auf dem Server und lässt das Fenster offen; hier und im Plan-Editor "Keine Änderungen"`, savedHere && who === "e_haus" && pm0.open && pm0.m.thin && pm0.m.walls?.length === 1 && pm0.saveOff && pm0.peOff !== false, J([who, pm0]));
    // Weiterarbeiten nach dem Speichern: eine Änderung macht "Speichern" wieder frei, "Übernehmen" legt nur sie in den Entwurf
    await setThin(false);
    await s.waitFor("return r.host.plan3dEdit.geoState()==='ready'", 8000);
    check(`${tag}: Fenster: nach dem Speichern geht es weiter, "Speichern" ist wieder frei`, await s.ev("return r.host.plan3dEdit.dirty() && !r.querySelector('#ag-pl3d [data-p3=\"save\"]').disabled"));
    await setThin(true);
    await s.waitFor("return r.host.plan3dEdit.geoState()==='ready'", 8000);
    // Für "Übernehmen" unten braucht es eine offene Änderung: die eigene Höhe des einen Stücks anders (bleibt ein Eintrag)
    await s.ev("const e = r.host.plan3dEdit; e._edit((m) => { m.heights[0][2] = 150; }); return 1");
  }
  await s.tap('[data-p3="apply"]');
  await s.waitFor("return !r.querySelector('#ag-pl3d[open]')", 3000);
  const pm = await s.ev("return r.host.planEdit.floor().model");
  check(`${tag}: Fenster: "Übernehmen" legt alles in den Entwurf des Plans (ein Schritt)`, pm.thin && pm.walls?.length === 1 && pm.links?.length === 2 && pm.heights?.length === 1 && pm.h === 280, J(pm));
  await s.tap('[data-pe="save"]').catch(async () => s.ev("r.host.planEdit.save(); return 1"));
  const saved = await s.waitFor("return !r.querySelector('#ag-planedit[open]')", 6000);
  const sp = await s.sim("return window.__planGet().floors[1].model");
  check(`${tag}: Speichern schreibt das Modell in den Plan (Korrekturen, Wände, Verknüpfungen, Blickwinkel)`, saved && J(sp) === J(pm) && J(sp.cam) === J(f4.cam), J(sp));
  await s.waitFor("return !!r.querySelector('.ag-pl-card [data-pl-3d] canvas') && r.host.plan.geoState(r.host.plan.current())==='ready'", 8000);
  await s.page.waitForTimeout(400);
  a = await st();
  check(`${tag}: ein neuer Standard aus dem Editor gilt wieder (die eigene gemerkte Ansicht beruhte auf dem alten)`, a.mode === "3d" && J(a.cam) === J(f4.cam), J(a));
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
  check(`${tag}: Modell aus: das Stockwerk zeigt 2D, die Korrekturen bleiben gespeichert`, off.on === false && off.walls?.length === 1 && (off.hide?.length >= 1 || off.cuts?.length >= 1) && a.mode === "2d" && !a.canvas, J([off, a]));
  // Rahmen in 3D so hoch wie der Plan, auf jedem Gerät und bei jedem Blickwinkel (seit 2.29.1, Meldung des Nutzers 2026-12-17: "sehr irritierend, wenn es
  // immer grösser und kleiner wird"; 2.3.0 bis 2.29.0 folgte er am Handy dem Modell im Bild). Ein Plan im Hochformat, steil, flach, gedreht und gezoomt
  await s.sim(`const f = window.__planGet().floors; f[1].model = { on: true }; f[1].h = 1450; window.__setPlans(f); return 1`);
  await s.ev("return r.host._fetch().then(() => 1)");
  const okFr = await s.waitFor("return !!r.querySelector('.ag-pl-card [data-pl-3d] canvas') && !!r.host.plan._d3", 8000);
  check(`${tag}: Plan im Hochformat: 3D ist bereit`, okFr);
  const frames = [];
  for (const cam of [null, { a: -30, t: 18, z: 1000 }, { a: 75, t: 85, z: 1000 }, { a: 160, t: 35, z: 2600 }]) {
    if (cam) {
      await s.sim(`const f = window.__planGet().floors; f[1].model = { on: true, cam: ${J(cam)} }; window.__setPlans(f); return 1`);
      await s.ev("return r.host._fetch().then(() => 1)");
    }
    await s.page.waitForTimeout(500);
    frames.push(await s.ev("const d=r.host.plan._d3; const v=r.querySelector('.ag-pl-card [data-pv-view]').getBoundingClientRect(); return { H: d.H, ratio: +(v.height / v.width).toFixed(3), h: Math.round(v.height) }"));
  }
  check(`${tag}: der Rahmen in 3D ist so hoch wie der Plan und bleibt bei jedem Blickwinkel und Zoom gleich (seit 2.29.1, auch am Handy)`,
    frames.every((f) => Math.abs(f.ratio - f.H / 1000) < 0.03 && f.h === frames[0].h), J(frames));
  // Möbel durchsichtig (2.30.0, Wunsch des Nutzers 2026-12-17: "wo es Sinn macht, wenn sie im Weg stehen, je nach Winkel"): zwei Schränke in
  // gegenüberliegenden Ecken und ein Stuhl. Bei 50° wird genau der Schrank vorne durchsichtig, nie der niedrige Stuhl; ohne "Durchsichtig" und steil
  // von oben keiner
  if (await s.ev("return !!r.host.plan.scene?.ok")) {
    const ops = [[60, 60, 180, 130, "wardrobe"], [820, 1320, 940, 1390, "wardrobe"], [480, 700, 520, 745, "chair"]];
    const ghost = async (cam, see) => {
      await s.sim(`const f = window.__planGet().floors; f[1].model = { on: true, ops: ${J(ops)}, cam: ${J(cam)} }; window.__setPlans(f); return 1`);
      await s.ev("return r.host._fetch().then(() => 1)");
      await s.page.waitForTimeout(300);
      return s.ev(`const p=r.host.plan; p.see3d=${see}; p._draw3d(true); return (p.scene.pieces||[]).map((q)=>+q.op.toFixed(2))`);
    };
    const g50 = await ghost({ a: -30, t: 50, z: 1000 }, true), off = await ghost({ a: -30, t: 50, z: 1000 }, false), top = await ghost({ a: -30, t: 85, z: 1000 }, true);
    check(`${tag}: Möbel: bei 50° wird nur der Schrank vorne durchsichtig, ohne "Durchsichtig" und steil von oben keines`, g50.length === 3 && g50.filter((v) => v < 0.5).length === 1 && g50[2] === 1 && off.every((v) => v === 1) && top.every((v) => v === 1), J({ g50, off, top }));
    await s.ev("r.host.plan.see3d=true; return 1");
  }
  check(`${tag}: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}

// ----- Karte fürs Dashboard: nie 3D (Entscheid des Nutzers 2026-12-10: vorerst nur im Panel) -----
// Die Seite selbst öffnen wie plancard-e2e: im Dashboard ersetzt der Nachbau #panel-frame durch #dash, open() aus lib.mjs wartete vergeblich
// (bis 2026-12-14 lief der Abschnitt darum nie: der Fehler wurde verschluckt). Kein catch: scheitert das Öffnen, scheitert die Suite.
{
  const ctx = await browser.newContext({ viewport: { width: 900, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${PORT}/ha-sim.html?lang=de&plan=sample&plan3d=1&plancard=1&dash=plancard`);
  await page.waitForFunction(() => window.__ready, null, { timeout: 10000 });
  const shown = await page.waitForFunction(() => !!document.querySelector("alarmageddon-plan-card")?.shadowRoot?.querySelector(".ag-pl-stage"), null, { timeout: 10000 }).then(() => true, () => false);
  check("Karte fürs Dashboard: der Plan steht da", shown);
  // Das Modell entstünde erst nach dem Lesen des Planbilds: kurz warten, bevor "kein 3D" gilt
  await page.waitForTimeout(1500);
  const d3 = await page.evaluate(() => {
    const card = document.querySelector("alarmageddon-plan-card");
    const root = card?.shadowRoot;
    return { card: Boolean(card), d3: Boolean(root?.querySelector("[data-pl-3d]")), seg: Boolean(root?.querySelector("[data-seg=pldim]")) };
  });
  check("Karte fürs Dashboard: auch ein Stockwerk mit Modell bleibt 2D, ohne Leiste 2D | 3D", d3.card && !d3.d3 && !d3.seg, J(d3));
  check("Karte fürs Dashboard: keine Fehler der Seite", errors.length === 0, errors.join(" | "));
  await ctx.close();
}
await browser.close();
done();
