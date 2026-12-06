// Mockups (kein Test): Rechteck bleibt Rechteck (Wunsch des Nutzers, 2026-12-06: "ein als Viereck gezeichneter Raum/Zone kann im Nachhinein nicht mehr
// als Rechteck bearbeitet werden, er verhält sich immer wie ein Vieleck. Das soll im neuen Design besser gelöst sein"). Grundlage: Variante B2 aus
// werkzeuge-plan-v2 mit "Freie Form". Gezeichnet im echten Panel des Nachbaus, dunkles Theme, grüne Akzentfarbe, erfundener Plan ("Bad" ist ein
// Rechteck, "Wohnzimmer" eine freie Form). Aufruf in tests/panel: node ../../docs/mockups/werkzeuge-plan-v3/src/shots.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open, PORT } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = await startServer(PORT);
const browser = await launch();

const CSS = `
  .mk { display: flex; flex-direction: column; gap: 8px; width: 100%; }
  .mk > .ag-seg { width: 100%; grid-auto-flow: column !important; grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
  /* Rechteck: Kanten als kurze Balken (ziehen verschiebt die ganze Kante), keine Punkte zum Einfügen */
  .ag-pl-h.mk-edge { border-radius: 6px; opacity: 1; border-style: solid; background: #fff; }
  .ag-pl-h.mk-edge.h { width: 26px; height: 10px; }
  .ag-pl-h.mk-edge.v { width: 10px; height: 26px; }
  .ag-pl-h.mk-corner { border-radius: 5px; }
  /* Freie Form: Punkt einfügen als kleines Plus zwischen zwei Ecken */
  .ag-pl-h.mk-plus { width: 18px; height: 18px; opacity: 1; border-style: solid; border-width: 1.5px; background: var(--ag-card); color: var(--ag-primary); display: grid; place-items: center; font: 700 14px/1 system-ui; }
  .mk-kind { display: inline-flex; align-items: center; gap: 5px; height: 22px; padding: 0 8px; border-radius: 999px; font-size: 12px; background: color-mix(in srgb, var(--ag-text) 8%, transparent); color: var(--ag-text2); }
  .mk-dim { position: absolute; transform: translate(-50%, -140%); padding: 2px 8px; border-radius: 8px; background: var(--ag-primary); color: #fff; font-size: 12px; white-space: nowrap; }
`;

for (const mobile of [false, true]) {
  const s = await open(browser, mobile ? { mobile: true, lang: "de", theme: "dark", query: "&plan=sample" } : { lang: "de", theme: "dark", query: "&plan=sample", size: { width: 1400, height: 900 } });
  await s.sim("window.__systems.forEach((x) => { x.accent = 'green'; }); return 1");
  await s.ev("r.host._fetch(); return 1");
  await s.page.waitForTimeout(600);
  await s.ev(`const st=document.createElement('style'); st.textContent=${JSON.stringify(CSS)}; r.appendChild(st); return 1`);
  await s.tap('[data-list-layout="plan"]');
  await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
  await s.tap('[data-pv="edit"]');
  await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-stage')");
  await s.page.waitForTimeout(500);
  const I = await s.ev(`const q=(k)=>r.querySelector('#ag-planedit [data-tool="'+k+'"] svg')?.outerHTML || ''; return { move: q('select'), sensor: q('sensor'), rect: q('rect'), poly: q('poly') }`);
  const tab = (icon, label, on = false) => `<button role="tab" class="${on ? "on" : ""}">${icon}<span>${label}</span></button>`;
  const rb = (icon, label, on = false) => `<button class="ag-iconbtn ${on ? "on" : ""}">${icon}<span>${label}</span></button>`;
  const toolbar = async () => {
    if (mobile) await s.ev(`const bar=r.querySelector('#ag-planedit .ag-pl-bar'); bar.innerHTML=${JSON.stringify(`<div class="mk"><div class="ag-seg small ag-pl-stack" data-seg="mk">${tab(I.move, "Verschieben", true)}${tab(I.sensor, "Platzieren")}${tab(I.poly, "Zeichnen")}</div></div>`)}; r.host._segSync?.(true); return 1`);
    else await s.ev(`const rail=r.querySelector('#ag-planedit .ag-pl-rail'); rail.innerHTML=${JSON.stringify(`${rb(I.move, "Verschieben", true)}${rb(I.sensor, "Platzieren")}${rb(I.poly, "Zeichnen")}`)}; return 1`);
  };
  const pick = async (id) => {
    await s.ev(`const p=r.host.planEdit; p.sel={ kind: 'room', id: '${id}', corner: null }; p.render(); return 1`);
    await s.page.waitForTimeout(300);
    await toolbar();
  };
  const card = (kind, note, buttons) => `const box=[...r.querySelectorAll('#ag-planedit [data-pe-part=side] .ag-pl-box')].find((b)=>b.querySelector('[data-pe=room-edit]'));
    if (box) { box.querySelector('.ag-pl-boxhead').insertAdjacentHTML('beforeend', ${JSON.stringify(`<span class="mk-kind">${kind}</span>`)});
      box.querySelector('.ag-pl-note span').textContent=${JSON.stringify(note)};
      box.querySelector('.ag-pl-btns').innerHTML=${JSON.stringify(buttons)}; }`;
  const btn = (icon, label) => `<button class="ag-btn">${icon}${label}</button>`;
  const shot = async (name) => {
    const file = join(out, `${name}-${mobile ? "handy" : "computer"}.png`);
    if (mobile) {
      await s.ev("r.querySelector('#ag-planedit [data-pe-vp]').scrollIntoView({block:'start'}); return 1");
      await s.page.waitForTimeout(200);
      await s.page.screenshot({ path: file, clip: { x: 0, y: 0, width: 390, height: 640 } });
      await s.ev("r.querySelector('#ag-planedit [data-pe-part=side] .ag-pl-box').scrollIntoView({block:'start'}); return 1");
      await s.page.waitForTimeout(200);
      const b = await s.ev("const e=r.querySelector('#ag-planedit [data-pe-part=side] .ag-pl-box').getBoundingClientRect(); return [e.top, e.height]");
      const o = await s.page.evaluate(() => document.getElementById("panel-frame").getBoundingClientRect().top);
      await s.page.screenshot({ path: file.replace(".png", "-kasten.png"), clip: { x: 0, y: Math.max(0, o + b[0] - 10), width: 390, height: b[1] + 20 } });
    } else {
      const b = await s.ev("const d=r.getElementById('ag-planedit').getBoundingClientRect(); return [d.left, d.top, d.width]");
      const o = await s.page.evaluate(() => { const f = document.getElementById("panel-frame").getBoundingClientRect(); return [f.left, f.top]; });
      await s.page.screenshot({ path: file, clip: { x: o[0] + b[0], y: o[1] + b[1], width: b[2], height: 620 } });
    }
  };
  // Heute: das Rechteck "Bad" trägt Punkte zum Einfügen und lässt sich an jeder Ecke einzeln verziehen
  await pick("rm_aaaaaaaa0024");
  await shot("heute-rechteck");
  // Neu: Rechteck bleibt Rechteck
  await pick("rm_aaaaaaaa0024");
  await s.ev(`r.querySelectorAll('#ag-planedit .ag-pl-h:not(.mid)').forEach((h)=>h.classList.add('mk-corner')); r.querySelectorAll('#ag-planedit .ag-pl-h.mid').forEach((h)=>{ const i=Number(h.dataset.peMid); h.classList.remove('mid'); h.classList.add('mk-edge', i % 2 ? 'v' : 'h'); });
    ${card("Rechteck", "Ecken und Kanten ziehen: die Form bleibt ein Rechteck.", `${btn("", "Zone bearbeiten")}${btn(I.poly, "Neu zeichnen")}${btn(I.poly, "In freie Form umwandeln")}${btn("", "Zone löschen")}`)} return 1`);
  await shot("neu-rechteck");
  // Neu: Ecke eines Rechtecks gezogen, die Nachbarecken gehen mit, Grösse wird angezeigt
  await s.ev(`const p=r.host.planEdit; const room=p.floor().rooms.find((x)=>x.id==='rm_aaaaaaaa0024'); room.pts=[[40,360],[340,360],[340,690],[40,690]]; p.sel.corner=2; p.render(); return 1`);
  await s.page.waitForTimeout(300);
  await toolbar();
  await s.ev(`r.querySelectorAll('#ag-planedit .ag-pl-h:not(.mid)').forEach((h)=>h.classList.add('mk-corner')); r.querySelectorAll('#ag-planedit .ag-pl-h.mid').forEach((h)=>{ const i=Number(h.dataset.peMid); h.classList.remove('mid'); h.classList.add('mk-edge', i % 2 ? 'v' : 'h'); });
    r.querySelectorAll('#ag-planedit .ag-pl-coord, #ag-planedit .ag-pl-chip').forEach((x)=>x.remove());
    const on=r.querySelector('#ag-planedit .ag-pl-h.on'); if (on) on.insertAdjacentHTML('afterend', '<span class="mk-dim" style="'+on.getAttribute('style')+'">Breite 30 % · Höhe 23 %</span>');
    ${card("Rechteck", "Die gegenüberliegende Ecke bleibt stehen, die beiden Nachbarecken gehen mit.", `${btn("", "Zone bearbeiten")}${btn(I.poly, "Neu zeichnen")}${btn(I.poly, "In freie Form umwandeln")}${btn("", "Zone löschen")}`)} return 1`);
  await shot("neu-rechteck-ziehen");
  await s.ev(`const p=r.host.planEdit; const room=p.floor().rooms.find((x)=>x.id==='rm_aaaaaaaa0024'); room.pts=[[40,360],[300,360],[300,648],[40,648]]; return 1`);
  // Neu: freie Form mit Plus zum Einfügen eines Punkts
  await pick("rm_aaaaaaaa0023");
  await s.ev(`r.querySelectorAll('#ag-planedit .ag-pl-h.mid').forEach((h)=>{ h.classList.remove('mid'); h.classList.add('mk-plus'); h.textContent='+'; });
    ${card("Freie Form", "Ecken ziehen; das Plus zwischen zwei Ecken fügt einen Punkt ein.", `${btn("", "Zone bearbeiten")}${btn(I.poly, "Neu zeichnen")}${btn(I.rect, "In Rechteck umwandeln")}${btn("", "Zone löschen")}`)} return 1`);
  await shot("neu-freieform");
  console.log(mobile ? "Handy" : "Computer", s.errors);
  await s.ctx.close();
}
await browser.close();
server.close();
