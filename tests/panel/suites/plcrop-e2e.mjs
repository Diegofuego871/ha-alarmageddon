// 2.13.0 (Wunsch und Entscheide des Nutzers 2026-12-12, "A"): Planbild zuschneiden im Editor (Kapitel "Planbild", Knopf neben "Zurücksetzen").
// Die Ansicht zeigt nur den Ausschnitt, vergrössert; Sensoren ausserhalb bleiben gespeichert, die Ansicht zeigt sie nicht, der Editor nennt sie.
// Der Zuschnitt ist führend für das 3D-Modell. Der Editor zeigt immer den ganzen Plan.
import { check, done, launch, open } from "../lib.mjs";

const J = (x) => JSON.stringify(x);
const browser = await launch();
for (const mobile of [false, true]) {
  const tag = mobile ? "Handy" : "Computer";
  const s = await open(browser, mobile ? { mobile: true, lang: "de", query: "&plan=sample" } : { lang: "de", query: "&plan=sample", size: { width: 1400, height: 950 } });
  await s.tap('[data-list-layout="plan"]');
  await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage .ag-pl-img')", 8000);
  const fid = await s.ev("const p=r.host.plan; const f=p.floors.find((x) => x.image); p.floorId=f.id; r.host._renderList(); return f.id");
  await s.page.waitForTimeout(300);
  const frame0 = await s.ev("const b=r.querySelector('.ag-pl-card [data-pv-view]').getBoundingClientRect(); return b.width / b.height");
  const marks0 = await s.ev("return r.querySelectorAll('.ag-pl-card [data-pv=mark]').length");

  // ----- Editor: Werkzeug -----
  await s.tap('[data-pv="edit"]');
  await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-img')", 8000);
  await s.ev(`const p=r.host.planEdit; p.floorId=${J(fid)}; p.render(); return 1`);
  await s.tap('#ag-planedit [data-pe="side-tab"][data-tab="image"]');
  const btn = await s.ev("const b=r.querySelector('#ag-planedit [data-pe=crop-tool]'); const z=r.querySelector('#ag-planedit [data-pe=tf-reset]'); return b && { text: b.textContent.trim(), sameRow: b.parentElement === z.parentElement }");
  check(`${tag}: Kapitel "Planbild": Knopf "Zuschneiden" neben "Zurücksetzen"`, btn?.text === "Zuschneiden" && btn.sameRow, J(btn));
  await s.tap('#ag-planedit [data-pe="crop-tool"]');
  const tool = await s.ev("const d=r.getElementById('ag-planedit'); return { h: d.querySelectorAll('[data-pe-crop]').length, frame: !!d.querySelector('[data-pe-cropframe]'), hint: !!d.querySelector('[data-pe-part=cropcard]'), reset: d.querySelector('[data-pe=crop-reset]')?.disabled }");
  check(`${tag}: das Werkzeug zeigt Rahmen, acht Griffe und die Anleitung; "Zuschnitt aufheben" ist ohne Zuschnitt gesperrt`, tool.h === 8 && tool.frame && tool.hint && tool.reset === true, J(tool));
  // Alle Griffe liegen im sichtbaren Bereich der Fläche (Lehre aus 2.6.1)
  const inView = await s.ev("const vp=r.querySelector('#ag-planedit [data-pe-vp]').getBoundingClientRect(); return [...r.querySelectorAll('#ag-planedit [data-pe-crop]')].every((h) => { const b=h.getBoundingClientRect(); const x=b.left+b.width/2, y=b.top+b.height/2; return x >= vp.left - 1 && x <= vp.right + 1 && y >= vp.top - 1 && y <= vp.bottom + 1; })");
  check(`${tag}: alle Griffe liegen in der Fläche`, inView);

  // Griff unten rechts nach innen ziehen
  const o = await s.page.evaluate(() => { const f = document.getElementById("panel-frame").getBoundingClientRect(); return [f.left, f.top]; });
  const drag = async (sel, dx, dy) => {
    const pos = await s.ev(`const e=r.querySelector(${J(sel)}); e.scrollIntoView({ block: 'center' }); const b=e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]`);
    await s.page.mouse.move(o[0] + pos[0], o[1] + pos[1]);
    await s.page.mouse.down();
    await s.page.mouse.move(o[0] + pos[0] + dx, o[1] + pos[1] + dy, { steps: 8 });
    await s.page.mouse.up();
    await s.page.waitForTimeout(250);
  };
  await drag('#ag-planedit [data-pe-crop="4"]', -90, -60);
  const c1 = await s.ev("const f=r.host.planEdit.floor(); return { crop: f.crop, h: f.h }");
  check(`${tag}: Ziehen am Griff unten rechts setzt den Zuschnitt (ganze Zahlen, oben links bleibt bei 0)`, Array.isArray(c1.crop) && c1.crop.every(Number.isInteger) && c1.crop[0] === 0 && c1.crop[1] === 0 && c1.crop[2] < 1000 && c1.crop[3] < c1.h, J(c1));
  await drag('#ag-planedit [data-pe-crop="0"]', 40, 30);
  const c2 = await s.ev("return r.host.planEdit.floor().crop");
  check(`${tag}: Griff oben links verschiebt nur die Ecke oben links`, c2[0] > 0 && c2[1] > 0 && c2[2] === c1.crop[2] && c2[3] === c1.crop[3], J(c2));
  await s.tap('#ag-planedit [data-pe=undo]');
  check(`${tag}: Rückgängig: ein Schritt je Geste`, J(await s.ev("return r.host.planEdit.floor().crop")) === J(c1.crop));
  await s.tap('#ag-planedit [data-pe=redo]');
  check(`${tag}: Wiederholen`, J(await s.ev("return r.host.planEdit.floor().crop")) === J(c2));
  // Sensoren ausserhalb: Hinweis mit Namen (einen Sensor ausserhalb setzen)
  await s.ev("const p=r.host.planEdit; const f=p.floor(); f.marks[0].x = 999; f.marks[0].y = 5; p.render(); return 1");
  check(`${tag}: der Editor nennt Sensoren ausserhalb des Zuschnitts (orange)`, await s.ev("const n=r.querySelector('#ag-planedit [data-pe-part=cropout]'); return !!n && /ausserhalb/.test(n.textContent)"));
  await s.tap('#ag-planedit [data-pe="crop-done"]');
  check(`${tag}: "Übernehmen" schliesst das Werkzeug; der Bereich ausserhalb bleibt abgedunkelt`, await s.ev("const d=r.getElementById('ag-planedit'); return !d.querySelector('[data-pe-crop]') && !!d.querySelector('.ag-pl-cropdim')"));
  await s.tap('#ag-planedit [data-pe="save"]').catch(async () => s.ev("r.host.planEdit.save(); return 1"));
  await s.waitFor("return !r.querySelector('#ag-planedit[open]')", 6000);
  const saved = await s.ev(`return window.parent.__planPayload().systems.e_haus.floors.find((f) => f.id === ${J(fid)}).crop`);
  check(`${tag}: Speichern schreibt den Zuschnitt in den Plan`, J(saved) === J(c2), J(saved));

  // ----- Ansicht: nur der Ausschnitt, vergrössert -----
  await s.waitFor("return !!r.querySelector('.ag-pl-card [data-pl-crop]')", 6000);
  const v = await s.ev(`const f=r.host.plan.floors.find((x) => x.id === ${J(fid)}); const b=r.querySelector('.ag-pl-card [data-pv-view]').getBoundingClientRect(); const c=f.crop; return { ratio: b.width / b.height, want: (c[2] - c[0]) / (c[3] - c[1]), marks: r.querySelectorAll('.ag-pl-card [data-pv=mark]').length, all: f.marks.length, out: f.marks.filter((m) => m.x < c[0] || m.x > c[2] || m.y < c[1] || m.y > c[3]).length }`);
  check(`${tag}: der Rahmen der Ansicht hat das Seitenverhältnis des Ausschnitts (vorher ${frame0.toFixed(2)})`, Math.abs(v.ratio - v.want) < 0.03, J(v));
  check(`${tag}: Sensoren ausserhalb zeigt die Ansicht nicht, die übrigen schon`, v.marks === v.all - v.out && v.out >= 1 && marks0 >= v.marks, J({ v, marks0 }));
  // Ein Sensor im Ausschnitt steht dort, wo er im Ausschnitt liegt (linke obere Ecke des Ausschnitts = Ecke des Rahmens)
  const at = await s.ev(`const f=r.host.plan.floors.find((x) => x.id === ${J(fid)}); const c=f.crop; const m=f.marks.find((k) => k.x >= c[0] && k.x <= c[2] && k.y >= c[1] && k.y <= c[3]); const el=[...r.querySelectorAll('.ag-pl-card [data-pv=mark]')].find((e) => e.dataset.entity === m.e); const fr=r.querySelector('.ag-pl-card [data-pv-view]').getBoundingClientRect(); const lay=r.querySelector('.ag-pl-card [data-pl-layer]').getBoundingClientRect(); const ml=parseFloat(el.style.left), mt=parseFloat(el.style.top); const x=lay.left + lay.width * ml / 100, y=lay.top + lay.height * mt / 100; return { m, c, fx: (x - fr.left) / fr.width, fy: (y - fr.top) / fr.height, wx: (m.x - c[0]) / (c[2] - c[0]), wy: (m.y - c[1]) / (c[3] - c[1]), k: lay.width / fr.width, wk: 1000 / (c[2] - c[0]) }`);
  check(`${tag}: ein Sensor im Ausschnitt steht an seiner Stelle im Ausschnitt (Ebene um den Ausschnitt vergrössert)`, Math.abs(at.fx - at.wx) < 0.01 && Math.abs(at.fy - at.wy) < 0.01 && Math.abs(at.k - at.wk) < 0.01, J(at));
  // 3D nimmt den Zuschnitt des Planbilds (ohne eigenen)
  check(`${tag}: das 3D-Modell nimmt den Zuschnitt des Planbilds`, J(await s.ev(`const P=r.host.plan.constructor; return P.crop3d(r.host.plan.floors.find((x) => x.id === ${J(fid)}))`)) === J(c2));

  // ----- Aufheben -----
  await s.tap('[data-pv="edit"]');
  await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-img')", 8000);
  await s.ev(`const p=r.host.planEdit; p.floorId=${J(fid)}; p.render(); return 1`);
  await s.tap('#ag-planedit [data-pe="side-tab"][data-tab="image"]');
  await s.tap('#ag-planedit [data-pe="crop-tool"]');
  await s.tap('#ag-planedit [data-pe="crop-reset"]');
  check(`${tag}: "Zuschnitt aufheben" entfernt ihn`, await s.ev("return !r.host.planEdit.floor().crop"));
  await s.tap('#ag-planedit [data-pe="save"]').catch(async () => s.ev("r.host.planEdit.save(); return 1"));
  await s.waitFor("return !r.querySelector('#ag-planedit[open]')", 6000);
  await s.waitFor("return !r.querySelector('.ag-pl-card [data-pl-crop]')", 6000);
  const back = await s.ev("const b=r.querySelector('.ag-pl-card [data-pv-view]').getBoundingClientRect(); return b.width / b.height");
  check(`${tag}: ohne Zuschnitt hat die Ansicht wieder das Seitenverhältnis des ganzen Plans`, Math.abs(back - frame0) < 0.03, J({ back, frame0 }));
  check(`${tag}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}
await browser.close();
done();
