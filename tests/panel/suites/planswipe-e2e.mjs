// 1.161.0 (Wunsch des Nutzers 2026-12-06): bei geschlossenem Schloss wechselt ein kräftiges waagrechtes Wischen über den Plan das Stockwerk
// (nach links: das nächste der Leiste, nach rechts: das vorige, kein Umlauf). Nicht zu sensibel: kurze, langsame, schräge und senkrechte
// Bewegungen wechseln nie (Scrollen darf nie aus Versehen das Stockwerk wechseln), ebenso nie mit der Maus, mit zwei Fingern, bei offenem Schloss
// oder im Editor. Ein Tipp auf einen Sensor öffnet weiter das Mini-Fenster. Je Sprache, Computer und Handy (Fingergesten als Pointer-Ereignisse).
import { check, done, launch, open } from "../lib.mjs";

const J = JSON.stringify;
const browser = await launch();
// Geste über dem Plan: Aufsetzen auf der Fläche (Mitte), Bewegen und Loslassen am Fenster wie im Browser; ms = Dauer der Geste
const gesture = (s, { dx, dy = 0, ms = 120, type = "touch", id = 11, sel = ".ag-pl-card [data-pv-view]", cancel = false }) => s.ev(`
  const f=r.querySelector(${J(sel)}); const b=f.getBoundingClientRect(); const x0=b.left+b.width*0.5, y0=b.top+b.height*0.5;
  const W=${dx} * b.width, H=${dy} * b.width;
  const o=(x, y) => ({ bubbles: true, composed: true, pointerId: ${id}, pointerType: ${J(type)}, isPrimary: true, button: 0, clientX: x, clientY: y });
  f.dispatchEvent(new PointerEvent('pointerdown', o(x0, y0)));
  return new Promise((res) => {
    const steps = 6; let i = 0;
    const step = () => {
      i += 1;
      window.dispatchEvent(new PointerEvent('pointermove', o(x0 + W * i / steps, y0 + H * i / steps)));
      if (i < steps) return setTimeout(step, ${Math.max(0, Math.round((ms || 0) / 6))});
      window.dispatchEvent(new PointerEvent(${cancel ? "'pointercancel'" : "'pointerup'"}, o(x0 + W, y0 + H)));
      res(1);
    };
    setTimeout(step, ${Math.max(0, Math.round((ms || 0) / 6))});
  });`);

for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const s = await open(browser, mobile ? { mobile: true, lang, query: "&plan=sample" } : { lang, query: "&plan=sample", size: { width: 1400, height: 950 } });
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
    const floors = await s.ev("return r.host.plan.floors.map((f) => f.id)");
    const cur = () => s.ev("return r.host.plan.current().id");
    // Beginn beim ersten Stockwerk der Leiste
    await s.ev(`r.host.plan.pickFloor(${J(floors[0])}); r.host._renderList(); return 1`);
    check(`${tag}: Beispielplan mit mindestens drei Stockwerken, Schloss zu`, floors.length >= 3 && (await s.ev("return r.host.plan.unlocked === false")), J(floors));
    check(`${tag}: bei geschlossenem Schloss gehört der waagrechte Finger dem Plan, senkrecht scrollt die Seite (touch-action)`, await s.ev("return getComputedStyle(r.querySelector('.ag-pl-card [data-pv-view]')).touchAction === 'pan-y pinch-zoom'"));

    // ----- Kräftig nach links: das nächste Stockwerk, mit Hereingleiten -----
    await gesture(s, { dx: -0.45 });
    check(`${tag}: kräftig nach links gewischt: nächstes Stockwerk der Leiste`, (await cur()) === floors[1], await cur());
    check(`${tag}: das neue Stockwerk gleitet von rechts herein`, await s.ev("return r.querySelector('.ag-pl-card [data-pv-view]').classList.contains('sw-l')"));
    check(`${tag}: die Leiste zeigt das neue Stockwerk gewählt`, await s.waitFor(`return !!r.querySelector('.ag-pl-floors [data-pv="floor"][data-id=${J(floors[1])}].on, .ag-pl-floors [data-pv="floor"][data-id=${J(floors[1])}][aria-pressed="true"], .ag-pl-floors [data-pv="floor"][data-id=${J(floors[1])}][aria-selected="true"]')`, 3000));
    await gesture(s, { dx: 0.45 });
    check(`${tag}: kräftig nach rechts gewischt: zurück zum vorigen`, (await cur()) === floors[0], await cur());
    await gesture(s, { dx: 0.45 });
    check(`${tag}: am ersten Stockwerk nach rechts: bleibt (kein Umlauf)`, (await cur()) === floors[0], await cur());

    // ----- Nicht zu sensibel -----
    await gesture(s, { dx: -0.15 });
    check(`${tag}: kurzes Wischen (15 % der Breite) wechselt nicht`, (await cur()) === floors[0], await cur());
    await gesture(s, { dx: -0.45, dy: 0.45 });
    check(`${tag}: schräges Wischen (wie Scrollen) wechselt nicht`, (await cur()) === floors[0], await cur());
    await gesture(s, { dx: -0.1, dy: 0.6 });
    check(`${tag}: senkrechtes Wischen wechselt nicht`, (await cur()) === floors[0], await cur());
    await gesture(s, { dx: -0.45, cancel: true });
    check(`${tag}: abgebrochene Geste (der Browser scrollt) wechselt nicht`, (await cur()) === floors[0], await cur());
    await gesture(s, { dx: -0.45, ms: 1300 });
    check(`${tag}: langsames Schieben (1,3 s) wechselt nicht`, (await cur()) === floors[0], await cur());
    await gesture(s, { dx: -0.45, type: "mouse" });
    check(`${tag}: mit der Maus gezogen wechselt nicht`, (await cur()) === floors[0], await cur());
    // Zwei Finger: der zweite setzt auf, bevor der erste loslässt
    await s.ev("const f=r.querySelector('.ag-pl-card [data-pv-view]'); const b=f.getBoundingClientRect(); f.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true,pointerId:21,pointerType:'touch',clientX:b.left+b.width*0.6,clientY:b.top+b.height*0.3})); return 1");
    await gesture(s, { dx: -0.45, id: 22 });
    await s.ev("window.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:21,pointerType:'touch',clientX:0,clientY:0})); return 1");
    check(`${tag}: mit zwei Fingern wechselt nichts`, (await cur()) === floors[0], await cur());
    // Danach geht ein einzelnes kräftiges Wischen wieder
    await gesture(s, { dx: -0.45, id: 23 });
    check(`${tag}: danach wechselt ein kräftiges Wischen wieder`, (await cur()) === floors[1], await cur());

    // ----- Bis ans Ende, kein Umlauf -----
    for (let i = 2; i < floors.length; i++) await gesture(s, { dx: -0.45, id: 30 + i });
    await gesture(s, { dx: -0.45, id: 40 });
    check(`${tag}: am letzten Stockwerk nach links: bleibt (kein Umlauf)`, (await cur()) === floors.at(-1), await cur());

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
    await gesture(s, { dx: -0.45, id: 50 });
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
await browser.close();
done();
