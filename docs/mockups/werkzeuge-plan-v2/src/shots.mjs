// Mockups (kein Test): Variante B aus werkzeuge-plan-v1 verfeinert (Wunsch des Nutzers, 2026-12-06: "Verfeinere B noch weiter. Wie könnte die Leiste
// für Rechteck und Vieleck auch noch aussehen? Und gibt's ein besseres Wort für Vieleck?"). Hauptleiste "Verschieben", "Platzieren", "Zeichnen";
// vier Formen der Wahl der Form, überall mit "Freie Form" statt "Vieleck". Gezeichnet im echten Panel des Nachbaus, dunkles Theme, grüne
// Akzentfarbe, erfundener Plan. Aufruf in tests/panel: node ../../docs/mockups/werkzeuge-plan-v2/src/shots.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open, PORT } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = await startServer(PORT);
const browser = await launch();

const CSS = `
  .mk { display: flex; flex-direction: column; gap: 8px; width: 100%; position: relative; }
  .mk > .ag-seg { width: 100%; grid-auto-flow: column !important; grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
  /* B1: Leiste darunter */
  .mk-sub { display: flex; align-items: center; gap: 10px; }
  .mk-sub > span { font-size: 13px; color: var(--ag-text2); flex: none; }
  .mk-sub .ag-seg { flex: 1; grid-auto-flow: column !important; grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
  .mk-sub .ag-seg > button { min-height: 36px; font-size: 13.5px; }
  /* B2: Lasche unter dem Reiter "Zeichnen" */
  .mk.tab > .ag-seg { border-bottom-right-radius: 0; }
  .mk-tray { align-self: flex-end; margin-top: -8px; display: grid; grid-template-columns: 1fr 1fr; gap: 2px; width: calc(66.7% - 2px); padding: 3px; grid-template-columns: repeat(2, minmax(0, 1fr)); border-radius: 0 0 14px 14px;
    background: color-mix(in srgb, var(--ag-text) 7%, var(--ag-card)); }
  .mk-tray > button { display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 38px; border: 0; border-radius: 11px; background: none; color: color-mix(in srgb, var(--ag-text) 72%, transparent); font: inherit; font-size: 13px; white-space: nowrap; padding: 0 4px; gap: 5px; }
  .mk-tray > button.on { background: var(--ag-bg); color: var(--ag-primary); font-weight: 500; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ag-text) 7%, transparent); }
  /* B3: Wahl der Form im Kasten "Neue Form" */
  .mk-pick { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .mk-tile { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; padding: 10px 12px; border-radius: 14px; border: 1px solid var(--ag-divider); background: none; color: var(--ag-text); font: inherit; text-align: left; }
  .mk-tile.on { border-color: var(--ag-primary); background: var(--ag-primary-soft); }
  .mk-tile .mk-ti { display: flex; align-items: center; gap: 8px; font-weight: 500; }
  .mk-tile.on .mk-ti { color: var(--ag-primary); }
  .mk-tile small { color: var(--ag-text2); font-size: 12.5px; line-height: 1.3; }
  /* B4: geteilter Reiter, die Formen als kleine Knöpfe im Reiter */
  .mk-split { display: flex; gap: 4px; margin-top: 1px; }
  .mk-split > i { display: grid; place-items: center; width: 40px; height: 26px; border-radius: 8px; color: var(--ag-text2); }
  .mk-split > i.on { background: var(--ag-primary-soft); color: var(--ag-primary); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ag-primary) 45%, transparent); }
  .ag-seg.ag-pl-stack > button.mk-splitbtn { justify-content: center; gap: 3px; padding: 6px 2px 5px; }
  /* Leiste am Computer */
  .ag-pl-rail .mk-rsub { display: flex; flex-direction: column; gap: 4px; padding: 4px; border-radius: 12px; background: color-mix(in srgb, var(--ag-text) 6%, transparent); }
  .ag-pl-rail { position: relative; overflow: visible; }
  .mk-fly { position: absolute; z-index: 30; display: flex; gap: 4px; padding: 4px; border-radius: 14px; background: var(--ag-card); border: 1px solid var(--ag-divider); box-shadow: 0 10px 30px rgba(0,0,0,.45); }
  .mk-fly .ag-iconbtn { width: 84px; min-height: 56px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; border-radius: 12px; }
  .mk-fly .ag-iconbtn span { font-size: 12px; }
  .mk-fly .ag-iconbtn.on { background: var(--ag-primary-soft); color: var(--ag-primary); }
  .ag-pl-rail .mk-rsplit { display: flex; gap: 3px; margin-top: 2px; }
  .ag-pl-rail .mk-rsplit > i { display: grid; place-items: center; width: 30px; height: 24px; border-radius: 7px; color: var(--ag-text2); }
  .ag-pl-rail .mk-rsplit > i.on { background: color-mix(in srgb, var(--ag-primary) 22%, transparent); color: var(--ag-primary); }
`;

for (const mobile of [true, false]) {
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
  const I = await s.ev(`const q=(k,n)=>{const e=r.querySelector('#ag-planedit [data-tool="'+k+'"] svg'); if(!e) return ''; const c=e.cloneNode(true); if(n){c.setAttribute('width',n);c.setAttribute('height',n);} return c.outerHTML;}; return { move: q('select'), sensor: q('sensor'), rect: q('rect'), poly: q('poly'), rect16: q('rect',16), poly16: q('poly',16), crosshair: r.querySelector('#ag-planedit .ag-pl-note svg')?.outerHTML || '' }`);
  const tab = (icon, label, on = false, cls = "", extra = "") => `<button role="tab" class="${on ? "on" : ""} ${cls}">${icon}<span>${label}</span>${extra}</button>`;
  const main = (draw, zeichnen = null) => `<div class="ag-seg small ag-pl-stack" data-seg="mk">${tab(I.move, "Verschieben", !draw)}${tab(I.sensor, "Platzieren")}${zeichnen || tab(I.poly, "Zeichnen", draw)}</div>`;
  const rb = (icon, label, on = false, cls = "", extra = "") => `<button class="ag-iconbtn ${on ? "on" : ""} ${cls}">${icon}<span>${label}</span>${extra}</button>`;
  const card = `<div class="ag-card ag-pl-box mk-card"><div class="ag-pl-boxhead"><span class="ag-oav on" aria-hidden="true">${I.rect}</span><b>Neue Form zeichnen</b></div>
    <div class="mk-pick"><button class="mk-tile on"><span class="mk-ti">${I.rect}Rechteck</span><small>Zwei Ecken antippen</small></button><button class="mk-tile"><span class="mk-ti">${I.poly}Freie Form</span><small>Punkte setzen, den ersten zum Schliessen</small></button></div>
    <div class="ag-pl-note">${I.crosshair}<span>Auf den Plan tippen setzt die erste Ecke.</span></div></div>`;
  const V = {
    b1: { phone: `<div class="mk">${main(true)}<div class="mk-sub"><span>Form</span><div class="ag-seg small" data-seg="mk2">${tab(I.rect, "Rechteck", true)}${tab(I.poly, "Freie Form")}</div></div></div>`,
      rail: `${rb(I.move, "Verschieben")}${rb(I.sensor, "Platzieren")}${rb(I.poly, "Zeichnen", true)}<div class="mk-rsub">${rb(I.rect, "Rechteck", true)}${rb(I.poly, "Freie Form")}</div>` },
    b2: { phone: `<div class="mk tab">${main(true)}<div class="mk-tray"><button class="on">${I.rect}Rechteck</button><button>${I.poly}Freie Form</button></div></div>`,
      rail: `${rb(I.move, "Verschieben")}${rb(I.sensor, "Platzieren")}${rb(I.poly, "Zeichnen", true, "mk-zbtn")}`, fly: `<div class="mk-fly">${rb(I.rect, "Rechteck", true)}${rb(I.poly, "Freie Form")}</div>` },
    b3: { phone: `<div class="mk">${main(true)}${card}</div>`,
      rail: `${rb(I.move, "Verschieben")}${rb(I.sensor, "Platzieren")}${rb(I.poly, "Zeichnen", true)}`, side: card },
    b4: { phone: `<div class="mk">${main(true, tab("", "Zeichnen", true, "mk-splitbtn", `<span class="mk-split"><i class="on">${I.rect16}</i><i>${I.poly16}</i></span>`).replace("<span>Zeichnen</span>", "<span>Zeichnen</span>"))}</div>`,
      rail: `${rb(I.move, "Verschieben")}${rb(I.sensor, "Platzieren")}${rb("", "Zeichnen", true, "", `<span class="mk-rsplit"><i class="on">${I.rect16}</i><i>${I.poly16}</i></span>`)}` },
  };
  for (const [name, v] of [["heute", null], ...Object.entries(V)]) {
    if (v) {
      if (mobile) await s.ev(`const bar=r.querySelector('#ag-planedit .ag-pl-bar'); bar.innerHTML=${JSON.stringify(v.phone)}; r.host._segSync?.(true); return 1`);
      else await s.ev(`r.querySelectorAll('#ag-planedit .mk-fly, #ag-planedit [data-pe-part=side] .mk-card').forEach((x)=>x.remove()); const rail=r.querySelector('#ag-planedit .ag-pl-rail'); rail.innerHTML=${JSON.stringify(v.rail)};
        ${v.fly ? `const b=rail.querySelector('.mk-zbtn'); const d=r.getElementById('ag-planedit'); const rr=b.getBoundingClientRect(), db=d.getBoundingClientRect(); d.insertAdjacentHTML('beforeend', ${JSON.stringify(v.fly)}); const f=d.querySelector('.mk-fly'); f.style.left=(rr.right-db.left+8)+'px'; f.style.top=(rr.top-db.top-4)+'px';` : ""}
        ${v.side ? `const sd=r.querySelector('#ag-planedit [data-pe-part=side]'); const tabs=sd.querySelector('.ag-pl-sidetabs'); tabs.insertAdjacentHTML('afterend', ${JSON.stringify(v.side)});` : ""} return 1`);
      await s.page.waitForTimeout(600);
    }
    const file = join(out, `${name}-${mobile ? "handy" : "computer"}.png`);
    if (mobile) await s.page.screenshot({ path: file, clip: { x: 0, y: 0, width: 390, height: 620 } });
    else {
      const b = await s.ev("const d=r.getElementById('ag-planedit').getBoundingClientRect(); return [d.left, d.top, d.width]");
      const o = await s.page.evaluate(() => { const f = document.getElementById("panel-frame").getBoundingClientRect(); return [f.left, f.top]; });
      await s.page.screenshot({ path: file, clip: { x: o[0] + b[0], y: o[1] + b[1], width: b[2], height: 520 } });
    }
  }
  console.log(mobile ? "Handy" : "Computer", s.errors);
  await s.ctx.close();
}
await browser.close();
server.close();
