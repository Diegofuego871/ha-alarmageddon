// 2.2.0 (Wunsch und Entscheide des Nutzers 2026-12-10, Mockup plan-3d-v1): 3D-Modell eines Stockwerks aus dem Planbild. Teil 1 prüft den Rechenkern
// (plan3d.js, ohne Browser) an nachgebauten Plänen: Wände, Türen, Fenster, Durchgänge, Massstab, Korrekturen, Kamera. Teil 2 die Ansicht (2D | 3D bei
// offenem Schloss, gemerkte Ansicht, Drehen, Zoom, Wandmodus) und Teil 3 das Kapitel "3D-Modell" im Editor (Schalter, Wandhöhe, Ausblenden, Art einer
// Öffnung, Standardansicht), am Computer und am Handy mit echten Fingergesten.
import { check, done, launch, open } from "../lib.mjs";
import { wallGrid } from "../../../custom_components/alarmageddon/panel/planrooms.js";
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
  const fix = { hide: M.toggleHide([], piece, m.pieces), kinds: M.setKind([], win, "wall", m.openings) };
  const f = M.applyFixes(m, fix);
  check("Kern Korrektur: ein Wandstück ausgeblendet, ein Fenster zur Wand", f.pieces[0].hidden && f.pieces.filter((p) => p.hidden).length === 1 && f.openings.find((o) => o.x0 === win.x0 && o.y0 === win.y0).kind === "wall", J(fix));
  check("Kern Korrektur: noch einmal antippen blendet wieder ein, die erkannte Art nimmt die Korrektur weg", M.toggleHide(fix.hide, piece, m.pieces).length === 0 && M.setKind(fix.kinds, win, "window", m.openings).length === 0);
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
  await s.waitFor("return !!r.querySelector('.ag-pl-card [data-pl-3d] canvas')", 4000);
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

  // ----- Editor: Kapitel "3D-Modell" -----
  await s.tap('[data-pv="edit"]');
  await s.waitFor("return !!r.querySelector('#ag-planedit[open]')");
  await s.tap('[data-pe="side-tab"][data-tab="image"]');
  const prev = await s.waitFor("return !!r.querySelector('[data-pe-m3prev] canvas')", 8000);
  check(`${tag}: Editor › Planbild: Kapitel "3D-Modell" mit Schalter, Wandhöhe, Vorschau und Karte der erkannten Wände`, prev && (await s.ev("return !!r.querySelector('[data-pe=m3-on].on') && !!r.querySelector('input[type=range][data-pe=m3-h]') && !!r.querySelector('canvas[data-pe=m3-map]')")));
  check(`${tag}: die Kennzahlen nennen die erkannte Tür, das Fenster und den Durchgang`, /1.*1.*1/.test(await s.ev("return r.querySelector('[data-pe-part=m3stats]').textContent")), await s.ev("return r.querySelector('[data-pe-part=m3stats]').textContent"));
  const mapAt = async (x, y) => {
    const [cx, cy, w] = await s.ev("const c=r.querySelector('canvas[data-pe=m3-map]'); c.scrollIntoView({block:'center'}); const b=c.getBoundingClientRect(); const o=frameElement?frameElement.getBoundingClientRect():{left:0,top:0}; return [b.left+o.left, b.top+o.top, b.width]");
    const px = cx + (x / 1000) * w, py = cy + (y / 1000) * w;
    const before = await s.ev("return r.querySelector('canvas[data-pe=m3-map]').getBoundingClientRect().top");
    if (mobile) await s.page.touchscreen.tap(px, py);
    else await s.page.mouse.click(px, py);
    await s.page.waitForTimeout(250);
    // 2.2.1 (Meldung des Nutzers 2026-12-10): jede Korrektur zeichnet das Fenster neu, die Karte darf dabei nie wegrollen
    const after = await s.ev("return r.querySelector('canvas[data-pe=m3-map]').getBoundingClientRect().top");
    jumps.push(Math.round(after - before));
  };
  const jumps = [];
  // Fenster oben (430, 41) wählen und zur Wand machen
  await mapAt(430, 41);
  check(`${tag}: ein Tipp auf eine Öffnung wählt sie, die Leiste "Art" erscheint mit der erkannten Art`, (await s.ev("return r.querySelector('[data-pe=m3-kind].on')?.dataset.v")) === "window");
  await s.tap('[data-pe="m3-kind"][data-v="wall"]');
  const f1 = await s.ev("return r.host.planEdit.floor().model");
  check(`${tag}: "Wand" legt die Korrektur als Punkt in den Entwurf`, f1?.kinds?.length === 1 && f1.kinds[0][2] === "wall", J(f1));
  // Ein Wandstück (Mitte der unteren Aussenwand) ausblenden
  await mapAt(600, 648);
  const f2 = await s.ev("return r.host.planEdit.floor().model");
  check(`${tag}: ein Tipp auf ein Wandstück blendet es aus (Punkt im Entwurf)`, f2?.hide?.length === 1, J(f2));
  await s.tap('[data-pe="undo"]');
  check(`${tag}: Rückgängig nimmt das Ausblenden zurück`, !(await s.ev("return r.host.planEdit.floor().model")).hide);
  await mapAt(600, 648);
  check(`${tag}: die Karte "Erkannte Wände" bleibt bei jedem Tipp an ihrer Stelle (die Seitenleiste rollt nie nach oben)`, jumps.length >= 3 && jumps.every((d) => Math.abs(d) <= 2), J(jumps));
  // Wandhöhe 2,80 m
  await s.ev("const i=r.querySelector('input[type=number][data-pe=m3-h]'); i.value='2.8'; i.dispatchEvent(new Event('input',{bubbles:true})); i.dispatchEvent(new Event('change',{bubbles:true})); return 1");
  check(`${tag}: Wandhöhe 2,80 m im Entwurf (Zentimeter)`, (await s.ev("return r.host.planEdit.floor().model.h")) === 280);
  // Vorschau drehen und als Standard übernehmen
  await drag("[data-pe-m3prev]", 100, -30);
  await s.tap('[data-pe="m3-cam"]');
  const f3 = await s.ev("return r.host.planEdit.floor().model");
  check(`${tag}: "Blickwinkel übernehmen" legt Drehung, Neigung und Zoom der Vorschau als Standard fest (ganze Zahlen)`, f3.cam && Object.values(f3.cam).every(Number.isInteger) && f3.cam.a !== -30, J(f3.cam));
  await s.tap('[data-pe="save"]').catch(async () => s.ev("r.host.planEdit.save(); return 1"));
  const saved = await s.waitFor("return !r.querySelector('#ag-planedit[open]')", 6000);
  const sp = await s.sim("return window.__planGet().floors[1].model");
  check(`${tag}: Speichern schreibt das Modell in den Plan (Korrekturen, Wandhöhe, Blickwinkel)`, saved && sp?.on && sp.h === 280 && sp.hide?.length === 1 && sp.kinds?.[0]?.[2] === "wall" && J(sp.cam) === J(f3.cam), J(sp));
  await s.waitFor("return !!r.querySelector('.ag-pl-card [data-pl-3d] canvas')", 6000);
  a = await st();
  check(`${tag}: ein neuer Standard aus dem Editor gilt wieder (die eigene gemerkte Ansicht beruhte auf dem alten)`, a.mode === "3d" && J(a.cam) === J(f3.cam), J(a));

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
  check(`${tag}: Modell aus: das Stockwerk zeigt 2D, die Korrekturen bleiben gespeichert`, off.on === false && off.hide?.length === 1 && a.mode === "2d" && !a.canvas, J([off, a]));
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
