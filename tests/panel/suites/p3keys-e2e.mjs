// 2.38.0 (Wünsche des Nutzers 2026-12-21): im Fenster "3D-Modell bearbeiten" ein Möbel duplizieren ("in genau der gleichen Grösse"), die Auswahl mit
// den Pfeiltasten verschieben ("in den kleinst möglichen Schritten"), ein Menü der rechten Maustaste mit Duplizieren und Löschen ("nur zusätzlich zu
// den Buttons, nur Desktop"); in der Übersicht klebt das Schloss am Computer beim Scrollen ("fest kleben und runter rutschen")
import { check, done, launch, open } from "../lib.mjs";

const J = JSON.stringify;
const browser = await launch(["--enable-unsafe-swiftshader"]);

for (const mobile of [false, true]) {
  const tag = mobile ? "Handy" : "Computer";
  const s = await open(browser, mobile ? { mobile: true, query: "&plan=sample&plan3d=1" } : { query: "&plan=sample&plan3d=1", size: { width: 1400, height: 760 } });
  await s.tap('[data-list-layout="plan"]');
  await s.waitFor("return !!r.querySelector('.ag-pl-card [data-pv=lock]')", 8000);
  await s.page.waitForTimeout(500);

  // ----- Schloss: am Computer klebt es beim Scrollen unter dem festen Kopf (wie "Jetzt aktiv"), am Handy bleibt es im Kopf -----
  const R = "const R=(e)=>{ const b=e.getBoundingClientRect(); return { x:Math.round(b.left), y:Math.round(b.top), r:Math.round(b.right), b:Math.round(b.bottom) }; };";
  if (!mobile) {
    const l0 = await s.ev(`${R} const c=r.querySelector('.ag-pl-card'); return { lock:R(c.querySelector('[data-pv=lock]')), head:R(c.querySelector('.ag-pl-head')), card:R(c), floors:R(c.querySelector('.ag-pl-floors')), inRail: !!c.querySelector('.ag-pl-lockrail [data-pv=lock]'), n: c.querySelectorAll('[data-pv=lock]').length }`);
    check(`${tag}: das Schloss steht zuerst wie bisher oben rechts in der Zeile der Stockwerke (der Kopf hält ihm den Platz frei), genau einmal`,
      l0.inRail && l0.n === 1 && Math.abs(l0.lock.y - l0.head.y) <= 2 && Math.abs(l0.lock.r - (l0.card.r - 17)) <= 2 && l0.floors.r <= l0.lock.x, J(l0));
    await s.ev("const c=r.querySelector('.ag-content'); c.scrollTop = c.scrollHeight; return 1");
    await s.page.waitForTimeout(300);
    const l1 = await s.ev(`${R} const c=r.querySelector('.ag-pl-card'); return { lock:R(c.querySelector('[data-pv=lock]')), head:R(c.querySelector('.ag-pl-head')), card:R(c), side:R(r.querySelector('.ag-pl-grid > .ag-pl-side')), sc: r.querySelector('.ag-content').scrollTop }`);
    check(`${tag}: gescrollt bleibt das Schloss sichtbar: es klebt auf der Höhe von "Jetzt aktiv", der Kopf der Karte ist schon darüber hinaus`,
      l1.sc > 100 && l1.head.y < l1.lock.y - 10 && Math.abs(l1.lock.y - l1.side.y) <= 2 && l1.lock.b <= l1.card.b, J(l1));
    await s.tap('[data-pv="lock"]');
    check(`${tag}: das geklebte Schloss lässt sich bedienen (öffnet)`, await s.waitFor("return r.host.plan.unlocked === true", 3000));
    await s.tap('[data-pv="lock"]');
    await s.ev("r.querySelector('.ag-content').scrollTop = 0; return 1");
  } else {
    check(`${tag}: am Handy steht das Schloss wie bisher im Kopf der Karte (keine Schiene)`, await s.ev("return !!r.querySelector('.ag-pl-card .ag-pl-head [data-pv=lock]') && !r.querySelector('.ag-pl-lockrail')"));
  }

  // ----- Fenster "3D-Modell bearbeiten" öffnen -----
  await s.tap('[data-pv="edit"]');
  await s.waitFor("return !!r.querySelector('#ag-planedit[open]')");
  await s.tap('[data-pe="side-tab"][data-tab="image"]');
  await s.tap('[data-pe="m3-open"]');
  check(`${tag}: das Fenster öffnet`, await s.waitFor("return !!r.querySelector('#ag-pl3d[open] canvas.ag-p3-map') && r.host.plan3dEdit.geoState()==='ready'", 10000));
  if (mobile) await s.ev("const p=r.host.plan3dEdit; p.pane='map'; p.render(); return 1");
  // Ein Schrank mit eigener Höhe, umgedreht; gewählt, die Karte zeigt ihn in der Mitte
  const setup = (sel = true) => s.ev(`const p=r.host.plan3dEdit; p.draft.ops=[[400,400,500,440,'wardrobe',150]]; p.draft.flips=[[450,420,3]]; p.undo=[]; p.redo=[];
    const M=p.model(); p.sel=${sel} ? { type:'opening', i:M.openings.findIndex((o)=>o.manual===0) } : null; p.tool='select'; p.view.cx=470; p.view.cy=420; p.view.z=Math.max(p.view.z, 1.5); p.render(); return 1`);
  const draft = () => s.ev("const p=r.host.plan3dEdit; return { ops:p.draft.ops||[], flips:p.draft.flips||[], undo:p.undo.length, sel:p.sel && p.sel.type==='opening' ? p.model().openings[p.sel.i]?.manual : null }");
  await setup();
  await s.page.waitForTimeout(200);

  // ----- Duplizieren mit dem Knopf -----
  const btns = await s.ev("const b=r.querySelector('#ag-pl3d [data-p3-part=side] [data-p3=sel-del]').parentElement; return [...b.querySelectorAll('button')].map((x)=>x.dataset.p3)");
  check(`${tag}: am gewählten Möbel stehen "Duplizieren" und "Löschen" nebeneinander`, J(btns) === J(["dup", "sel-del"]), J(btns));
  await s.tap('#ag-pl3d [data-p3-part="side"] [data-p3="dup"]');
  await s.page.waitForTimeout(200);
  const d1 = await draft();
  const cp = d1.ops[1] || [];
  check(`${tag}: "Duplizieren" legt eine Kopie gleich gross, mit derselben Art und eigenen Höhe direkt daneben (nie darüber), mit demselben Umdrehen; die Kopie ist gewählt, ein Schritt für "Rückgängig"`,
    d1.ops.length === 2 && cp[2] - cp[0] === 100 && cp[3] - cp[1] === 40 && cp[4] === "wardrobe" && cp[5] === 150 && cp[0] >= 500 && d1.flips.some((f) => f[2] === 3 && f[0] > 500) && d1.sel === 1 && d1.undo === 1, J(d1));

  if (!mobile) {
    // ----- Pfeiltasten: ein Klick auf die Kopie gibt der Karte den Fokus; je Taste eine Planeinheit, mit Umschalt zehn; eine Folge ist ein Schritt -----
    const at = (x, y) => s.ev(`const p=r.host.plan3dEdit; const c=p.cv.getBoundingClientRect(); const t=p._xf(); const o=frameElement?frameElement.getBoundingClientRect():{left:0,top:0}; return [o.left + c.left + t.ox + ${x}*t.s, o.top + c.top + t.oy + ${y}*t.s]`);
    const [cx, cy] = await at((cp[0] + cp[2]) / 2, (cp[1] + cp[3]) / 2);
    await s.page.mouse.click(cx, cy);
    await s.page.waitForTimeout(150);
    check(`${tag}: ein Klick auf die Karte gibt ihr den Fokus (die Tasten kommen an)`, await s.ev("return r.activeElement === r.host.plan3dEdit.cv"));
    for (let k = 0; k < 3; k += 1) await s.page.keyboard.press("ArrowRight");
    await s.page.keyboard.press("Shift+ArrowDown");
    await s.page.keyboard.press("ArrowLeft");
    const d2 = await draft();
    check(`${tag}: die Pfeiltasten verschieben die Kopie um je eine Planeinheit, mit Umschalt um zehn; Grösse bleibt; die ganze Folge ist ein Schritt für "Rückgängig"`,
      d2.ops[1][0] === cp[0] + 2 && d2.ops[1][1] === cp[1] + 10 && d2.ops[1][2] - d2.ops[1][0] === 100 && d2.undo === 2 && J(d2.ops[0]) === J(d1.ops[0]), J({ cp, d2 }));
    await s.tap('#ag-pl3d [data-p3="undo"]');
    check(`${tag}: "Rückgängig" nimmt die ganze Folge der Pfeiltasten zurück`, J((await draft()).ops[1]) === J(cp));
    await setup();
    // Die Pfeiltasten wirken nie in einem Feld (Regler der Höhe)
    await s.page.waitForTimeout(150);

    // ----- Menü der rechten Maustaste -----
    const [ox, oy] = await at(450, 420);
    await s.page.mouse.click(ox, oy, { button: "right" });
    await s.page.waitForTimeout(200);
    const m1 = await s.ev(`${R} const m=r.querySelector('#ag-pl3d .ag-p3-ctx'); return m && { items:[...m.querySelectorAll('[role=menuitem]')].map((b)=>[b.dataset.p3, b.textContent.trim()]), box:R(m), vis:getComputedStyle(m).visibility, danger: m.querySelector('[data-p3=sel-del]').classList.contains('ag-p3-danger'), focus: r.activeElement?.dataset.p3 }`);
    check(`${tag}: die rechte Maustaste auf dem Schrank öffnet am Zeiger ein Menü mit "Duplizieren" und "Löschen" (rot), wie die Knöpfe`,
      m1 && J(m1.items) === J([["dup", "Duplizieren"], ["sel-del", "Löschen"]]) && m1.vis === "visible" && m1.danger && Math.abs(m1.box.x - ox) <= 2 && Math.abs(m1.box.y - oy) <= 2 && m1.focus === "dup", J(m1));
    await s.page.keyboard.press("Escape");
    check(`${tag}: Escape schliesst das Menü, das Fenster bleibt offen, der Fokus geht zurück auf die Karte`, await s.ev("return !r.querySelector('#ag-pl3d .ag-p3-ctx') && r.getElementById('ag-pl3d').open && r.activeElement === r.host.plan3dEdit.cv"));
    await s.page.mouse.click(ox, oy, { button: "right" });
    await s.page.waitForTimeout(150);
    await s.ev("r.querySelector('#ag-pl3d .ag-p3-ctx [data-p3=dup]').click(); return 1");
    await s.page.waitForTimeout(150);
    const d3 = await draft();
    check(`${tag}: "Duplizieren" im Menü dupliziert wie der Knopf, das Menü schliesst`, d3.ops.length === 2 && d3.ops[1][2] - d3.ops[1][0] === 100 && !(await s.ev("return !!r.querySelector('#ag-pl3d .ag-p3-ctx')")), J(d3));
    // Rechts klicken auf eine leere Stelle: kein Menü; mit der rechten Maustaste ziehen verschiebt die Karte, ohne Menü
    const [ex, ey] = await at(470, 560);
    await s.page.mouse.click(ex, ey, { button: "right" });
    await s.page.waitForTimeout(150);
    const cx0 = await s.ev("return r.host.plan3dEdit.view.cx");
    await s.page.mouse.move(ex, ey);
    await s.page.mouse.down({ button: "right" });
    for (let k = 1; k <= 6; k += 1) await s.page.mouse.move(ex - k * 12, ey);
    await s.page.mouse.up({ button: "right" });
    await s.page.waitForTimeout(150);
    check(`${tag}: rechts auf eine leere Stelle gibt kein Menü; mit der rechten Maustaste ziehen verschiebt die Karte wie bisher, ohne Menü`,
      !(await s.ev("return !!r.querySelector('#ag-pl3d .ag-p3-ctx')")) && (await s.ev("return r.host.plan3dEdit.view.cx")) > cx0 + 1);
    // Ein Klick neben das Menü schliesst es
    await s.page.mouse.click(ox, oy, { button: "right" });
    await s.page.waitForTimeout(150);
    await s.page.mouse.click(ex, ey);
    await s.page.waitForTimeout(150);
    check(`${tag}: ein Klick neben das Menü schliesst es`, !(await s.ev("return !!r.querySelector('#ag-pl3d .ag-p3-ctx')")));
    // Strg+D dupliziert, Entf löscht die Auswahl (der Fokus liegt auf der Karte)
    await setup();
    await s.page.mouse.click(ox, oy);
    await s.page.waitForTimeout(150);
    await s.page.keyboard.press("Control+d");
    await s.page.waitForTimeout(150);
    const d4 = await draft();
    await s.page.keyboard.press("Delete");
    await s.page.waitForTimeout(150);
    const d5 = await draft();
    check(`${tag}: Strg+D dupliziert die Auswahl, Entf löscht danach die gewählte Kopie`, d4.ops.length === 2 && d4.sel === 1 && d5.ops.length === 1 && J(d5.ops[0]) === J([400, 400, 500, 440, "wardrobe", 150]), J({ d4, d5 }));
    // Fokus nach einem Knopf: "Duplizieren" mit der Maus geklickt, danach gleich ArrowRight; die Kopie bewegt sich (der Knopf verschwindet beim Neuzeichnen)
    await setup();
    await s.tap('#ag-pl3d [data-p3-part="side"] [data-p3="dup"]');
    await s.page.waitForTimeout(150);
    const b0 = (await draft()).ops[1];
    await s.page.keyboard.press("ArrowRight");
    await s.page.waitForTimeout(100);
    check(`${tag}: nach einem Klick auf "Duplizieren" kommen die Pfeiltasten gleich an (die Karte übernimmt den Fokus)`, (await draft()).ops[1]?.[0] === b0[0] + 1 && (await s.ev("return r.activeElement === r.host.plan3dEdit.cv")), J({ b0, now: (await draft()).ops[1] }));
    // Pflanze auf dem Sideboard, in `ops` vor ihm: auf der Karte liegt sie oben (Mitte dunkelgrün), ein Klick wählt die Pflanze, ohne Knöpfe zum Drehen
    await s.ev(`const p=r.host.plan3dEdit; p.draft.ops=[[430,402,446,418,'plant'],[400,400,500,420,'sideboard']]; p.draft.flips=[]; p.sel=null; p.view.cx=450; p.view.cy=410; p.view.z=Math.max(p.view.z, 3); p.render(); return 1`);
    await s.page.waitForTimeout(200);
    const [px, py] = await at(438, 410);
    const pix = await s.ev("const p=r.host.plan3dEdit; const c=p.cv; const t=p._xf(); const k=c.width/c.clientWidth; const d=c.getContext('2d').getImageData(Math.round((t.ox+438*t.s)*k), Math.round((t.oy+410*t.s)*k), 1, 1).data; return [d[0],d[1],d[2]]");
    await s.page.mouse.click(px, py);
    await s.page.waitForTimeout(150);
    const pk = await s.ev("const p=r.host.plan3dEdit; const op=p.sel && p.model().openings[p.sel.i]; return { kind: op?.kind, turn: !!r.querySelector('#ag-pl3d [data-p3-part=side] [data-p3=turn]'), flip: !!r.querySelector('#ag-pl3d [data-p3-part=side] [data-p3=flip]'), dup: !!r.querySelector('#ag-pl3d [data-p3-part=side] [data-p3=dup]') }");
    check(`${tag}: eine Pflanze auf einem Möbel liegt auf der Karte darüber (auch wenn sie vorher eingesetzt wurde), ein Klick wählt sie; an der Pflanze kein Drehen und Umdrehen, aber Duplizieren`,
      Math.abs(pix[0] - 74) < 12 && Math.abs(pix[1] - 122) < 12 && Math.abs(pix[2] - 62) < 12 && pk.kind === "plant" && !pk.turn && !pk.flip && pk.dup, J({ pix, pk }));
    // Pflanze wandert mit: Sideboard gewählt, Pfeiltaste und Ziehen mit der Maus nehmen die Pflanze darauf mit, die daneben bleibt
    await s.ev(`const p=r.host.plan3dEdit; p.draft.ops=[[400,400,500,420,'sideboard'],[430,402,446,418,'plant'],[520,402,536,418,'plant']]; p.draft.flips=[]; p.undo=[]; const M=p.model(); p.sel={ type:'opening', i:M.openings.findIndex((o)=>o.manual===0) }; p.view.cx=460; p.view.cy=410; p.render(); return 1`);
    await s.page.waitForTimeout(150);
    const [sx, sy] = await at(480, 410);
    await s.page.mouse.click(sx, sy);
    await s.page.keyboard.press("ArrowRight");
    await s.page.keyboard.press("ArrowDown");
    const k1 = await draft();
    await s.page.mouse.move(sx, sy);
    await s.page.mouse.down();
    const p1 = await at(480 + 2 + 20, 410 + 1);
    for (let k = 1; k <= 6; k += 1) await s.page.mouse.move(sx + ((p1[0] - sx) * k) / 6, sy + ((p1[1] - sy) * k) / 6);
    await s.page.waitForTimeout(120);
    await s.page.mouse.up();
    await s.page.waitForTimeout(150);
    const k2 = await draft();
    const dx2 = k2.ops[0][0] - k1.ops[0][0], dy2 = k2.ops[0][1] - k1.ops[0][1];
    check(`${tag}: verschiebt man das Sideboard (Pfeiltasten, Ziehen), wandert die Pflanze darauf mit, die daneben bleibt`,
      J(k1.ops[1]) === J([431, 403, 447, 419, "plant"]) && J(k1.ops[2]) === J([520, 402, 536, 418, "plant"]) && dx2 > 10 && k2.ops[1][0] === 431 + dx2 && k2.ops[1][1] === 403 + dy2 && J(k2.ops[2]) === J([520, 402, 536, 418, "plant"]), J({ k1: k1.ops, k2: k2.ops }));
    // Die Anleitung im Fenster "i" nennt Tasten und rechte Maustaste
    await s.tap('#ag-pl3d [data-p3="info"]');
    check(`${tag}: die Anleitung zum Auswählen nennt die Pfeiltasten, Strg+D und die rechte Maustaste`, await s.waitFor("const d=r.getElementById('ag-p3legend'); return d?.open && /Pfeiltasten/.test(d.textContent) && /Strg\\+D/.test(d.textContent) && /rechte Maustaste/.test(d.textContent)", 3000));
    await s.tap('#ag-p3legend [data-dlg-x]');
  } else {
    // Am Handy kein Menü: die rechte Maustaste gibt es nicht, Knöpfe genügen; "Löschen" der Kopie über den Knopf
    await s.tap('#ag-pl3d [data-p3-part="side"] [data-p3="sel-del"]');
    check(`${tag}: "Löschen" am Handy entfernt die gewählte Kopie`, (await draft()).ops.length === 1);
  }
  check(`${tag}: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}
await browser.close();
done();
