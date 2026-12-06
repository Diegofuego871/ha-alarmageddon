// Mockups (kein Test): je Zone zwischen Rahmen und Ecken umschalten (Wunsch des Nutzers, 2026-12-06: "dass man bei jeder Zone zwischen Rechteck-Mode und
// Vieleck-Mode switchen kann. Und so z. B. auch ein Vieleck einfach parallel vergrössern könnte. Vorgewählt ist jeweils das, wie es zuletzt gezeichnet
// wurde. Basis kann B2 sein. Aber mir gefällt nicht, dass die beiden Tableisten sich berühren. Es soll simpel und clean bleiben.").
// Gezeichnet im echten Panel des Nachbaus, dunkles Theme, grüne Akzentfarbe, erfundener Plan ("Wohnzimmer" ist eine freie Form mit sechs Ecken).
// Aufruf in tests/panel: node ../../docs/mockups/werkzeuge-plan-v4/src/shots.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open, PORT } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = await startServer(PORT);
const browser = await launch();

const W = 1000, H = 688;
const PTS = [[560, 40], [960, 40], [960, 460], [740, 460], [740, 300], [560, 300]];
const pct = ([x, y]) => `left:${(x / W) * 100}%;top:${(y / H) * 100}%`;
const box = { x0: 560, y0: 40, x1: 960, y1: 460 };
const frameHandles = [[box.x0, box.y0], [(box.x0 + box.x1) / 2, box.y0], [box.x1, box.y0], [box.x1, (box.y0 + box.y1) / 2], [box.x1, box.y1], [(box.x0 + box.x1) / 2, box.y1], [box.x0, box.y1], [box.x0, (box.y0 + box.y1) / 2]];

const CSS = `
  .mk { display: flex; flex-direction: column; gap: 10px; width: 100%; }
  .mk > .ag-seg { width: 100%; grid-auto-flow: column !important; grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
  /* Zweite Leiste: kleiner, mit Abstand, rechtsbündig unter dem Werkzeug, zu dem sie gehört (berührt die Hauptleiste nie) */
  .mk-sb { display: flex; gap: 2px; padding: 3px; border-radius: 14px; background: color-mix(in srgb, var(--ag-text) 7%, var(--ag-card)); box-sizing: border-box; }
  .mk-sb > button { flex: 1 1 0; min-width: 0; display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 36px; padding: 0 8px; border: 0; border-radius: 11px; background: none;
    color: color-mix(in srgb, var(--ag-text) 72%, transparent); font: inherit; font-size: 13px; white-space: nowrap; }
  .mk-sb > button.on { background: var(--ag-bg); color: var(--ag-primary); font-weight: 500; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ag-text) 7%, transparent); }
  .mk-second { width: calc(66.7% - 4px); align-self: flex-end; }
  .mk-second.left { align-self: flex-start; }
  /* Rahmen: gestrichelter Rahmen um die Form, acht eckige Griffe; die Ecken der Form ohne Griffe */
  .mk-frame { position: absolute; border: 1.5px dashed var(--ag-primary); pointer-events: none; }
  .ag-pl-h.mk-sq { border-radius: 4px; width: 15px; height: 15px; opacity: 1; border-style: solid; }
  .ag-pl-h.mk-plus { width: 18px; height: 18px; opacity: 1; border-style: solid; border-width: 1.5px; background: var(--ag-card); color: var(--ag-primary); display: grid; place-items: center; font: 700 14px/1 system-ui; }
  .mk-float { position: absolute; transform: translate(-100%, 16px); z-index: 5; display: grid; grid-template-columns: 1fr 1fr; gap: 2px; padding: 3px; border-radius: 13px; background: var(--ag-card); box-shadow: 0 6px 20px rgba(0,0,0,.45); border: 1px solid var(--ag-divider); }
  .mk-float > button { display: flex; align-items: center; gap: 5px; min-height: 32px; padding: 0 10px; border: 0; border-radius: 10px; background: none; color: var(--ag-text2); font: inherit; font-size: 12.5px; white-space: nowrap; }
  .mk-float > button.on { background: var(--ag-primary-soft); color: var(--ag-primary); font-weight: 500; }
  .mk-moderow { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .mk-moderow > span { font-size: 13px; color: var(--ag-text2); }
  .mk-moderow .mk-sb { flex: 1; min-width: 200px; }
  .ag-pl-rail .mk-rsub { display: flex; flex-direction: column; gap: 4px; padding: 4px; margin-top: 2px; border-radius: 12px; background: color-mix(in srgb, var(--ag-text) 6%, transparent); }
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
  const main = (which) => `<div class="ag-seg small ag-pl-stack" data-seg="mk">${tab(I.move, "Verschieben", which === "move")}${tab(I.sensor, "Platzieren")}${tab(I.poly, "Zeichnen", which === "draw")}</div>`;
  const sbtn = (icon, label, on) => `<button class="${on ? "on" : ""}">${icon}<span>${label}</span></button>`;
  const second = (a, b, onA = true, left = false) => `<div class="mk-sb mk-second ${left ? "left" : ""}">${sbtn(a[0], a[1], onA)}${sbtn(b[0], b[1], !onA)}</div>`;
  const setBar = (html) => mobile
    ? s.ev(`const bar=r.querySelector('#ag-planedit .ag-pl-bar'); bar.innerHTML=${JSON.stringify(`<div class="mk">${html}</div>`)}; r.host._segSync?.(true); return 1`)
    : Promise.resolve();
  const setRail = (html) => mobile ? Promise.resolve() : s.ev(`const rail=r.querySelector('#ag-planedit .ag-pl-rail'); rail.innerHTML=${JSON.stringify(html)}; return 1`);
  const select = async () => {
    await s.ev("r.querySelectorAll('#ag-planedit .mk-moderow, #ag-planedit .mk-float, #ag-planedit .mk-frame, #ag-planedit .mk-sq').forEach((x)=>x.remove()); const p=r.host.planEdit; p.sel=null; p.render(); return 1");
    await s.page.waitForTimeout(200);
    await s.ev("const p=r.host.planEdit; p.sel={ kind: 'room', id: 'rm_aaaaaaaa0023', corner: null }; p.render(); return 1");
    await s.page.waitForTimeout(300);
  };
  const frameMode = () => s.ev(`const layer=r.querySelector('#ag-planedit .ag-pl-layer'); layer.querySelectorAll('.ag-pl-h').forEach((h)=>h.remove());
    layer.insertAdjacentHTML('beforeend', ${JSON.stringify(`<span class="mk-frame" style="left:${box.x0 / 10}%;top:${(box.y0 / H) * 100}%;width:${(box.x1 - box.x0) / 10}%;height:${((box.y1 - box.y0) / H) * 100}%"></span>` + frameHandles.map((p) => `<span class="ag-pl-h mk-sq" style="${pct(p)}"></span>`).join(""))}); return 1`);
  const cornerMode = () => s.ev(`r.querySelectorAll('#ag-planedit .ag-pl-h.mid').forEach((h)=>{ h.classList.remove('mid'); h.classList.add('mk-plus'); h.textContent='+'; }); return 1`);
  const cardNote = (text, extraTop = "") => s.ev(`const b=[...r.querySelectorAll('#ag-planedit [data-pe-part=side] .ag-pl-box')].find((x)=>x.querySelector('[data-pe=room-edit]')); if (b) { b.querySelector('.ag-pl-note span').textContent=${JSON.stringify(text)}; ${extraTop ? `b.querySelector('.ag-pl-boxhead').insertAdjacentHTML('afterend', ${JSON.stringify(extraTop)});` : ""} } r.host._segSync?.(true); return 1`);
  const float = (onFrame) => s.ev(`r.querySelector('#ag-planedit .ag-pl-layer').insertAdjacentHTML('beforeend', ${JSON.stringify(`<span class="mk-float" style="${pct([box.x1, box.y1])}"><button class="${onFrame ? "on" : ""}">${I.rect}Rahmen</button><button class="${onFrame ? "" : "on"}">${I.poly}Ecken</button></span>`)}); return 1`);
  const shot = async (name, card = false) => {
    await s.page.waitForTimeout(500);
    const file = join(out, `${name}-${mobile ? "handy" : "computer"}.png`);
    if (mobile) {
      await s.ev("const d=r.getElementById('ag-planedit'); [d, ...d.querySelectorAll('*')].forEach((e)=>{ if (e.scrollTop) e.scrollTop=0; }); return 1");
      await s.page.waitForTimeout(200);
      await s.page.screenshot({ path: file, clip: { x: 0, y: 0, width: 390, height: 640 } });
      if (card) {
        await s.ev("r.querySelector('#ag-planedit [data-pe-part=side] .ag-pl-box').scrollIntoView({block:'center'}); return 1");
        await s.page.waitForTimeout(200);
        const b = await s.ev("const e=r.querySelector('#ag-planedit [data-pe-part=side] .ag-pl-box').getBoundingClientRect(); return [e.top, e.height]");
        const o = await s.page.evaluate(() => document.getElementById("panel-frame").getBoundingClientRect().top);
        await s.page.screenshot({ path: file.replace(".png", "-kasten.png"), clip: { x: 0, y: Math.max(0, o + b[0] - 10), width: 390, height: b[1] + 20 } });
      }
    } else {
      const b = await s.ev("const d=r.getElementById('ag-planedit').getBoundingClientRect(); return [d.left, d.top, d.width]");
      const o = await s.page.evaluate(() => { const f = document.getElementById("panel-frame").getBoundingClientRect(); return [f.left, f.top]; });
      await s.page.screenshot({ path: file, clip: { x: o[0] + b[0], y: o[1] + b[1], width: b[2], height: 600 } });
    }
  };
  const rectT = [I.rect, "Rechteck"], freeT = [I.poly, "Freie Form"], frameT = [I.rect, "Rahmen"], cornT = [I.poly, "Ecken"];
  // 1. Zeichnen: die zweite Leiste mit Abstand unter "Zeichnen"
  await s.ev("const p=r.host.planEdit; p.sel=null; p.render(); return 1");
  await s.page.waitForTimeout(300);
  await setBar(main("draw") + second(rectT, freeT, true));
  await setRail(`${rb(I.move, "Verschieben")}${rb(I.sensor, "Platzieren")}${rb(I.poly, "Zeichnen", true)}<div class="mk-rsub">${rb(I.rect, "Rechteck", true)}${rb(I.poly, "Freie Form")}</div>`);
  await shot("zeichnen");
  // M1: Umschalter im Kasten der gewählten Form
  for (const [mode, onFrame] of [["rahmen", true], ["ecken", false]]) {
    await select();
    await setBar(main("move"));
    await setRail(`${rb(I.move, "Verschieben", true)}${rb(I.sensor, "Platzieren")}${rb(I.poly, "Zeichnen")}`);
    if (onFrame) await frameMode(); else await cornerMode();
    await cardNote(onFrame ? "Griffe am Rahmen ziehen: die ganze Form wird grösser oder kleiner, alle Kanten bleiben parallel." : "Ecken einzeln ziehen; das Plus zwischen zwei Ecken fügt einen Punkt ein.",
      `<div class="mk-moderow"><span>Bearbeiten mit</span><div class="mk-sb">${sbtn(frameT[0], frameT[1], onFrame)}${sbtn(cornT[0], cornT[1], !onFrame)}</div></div>`);
    await shot(`m1-${mode}`, true);
  }
  // M2: Umschalter als zweite Leiste unter "Verschieben" (gleicher Platz wie die Formen beim Zeichnen)
  for (const [mode, onFrame] of [["rahmen", true], ["ecken", false]]) {
    await select();
    await setBar(main("move") + second(frameT, cornT, onFrame, true));
    await setRail(`${rb(I.move, "Verschieben", true)}<div class="mk-rsub">${rb(I.rect, "Rahmen", onFrame)}${rb(I.poly, "Ecken", !onFrame)}</div>${rb(I.sensor, "Platzieren")}${rb(I.poly, "Zeichnen")}`);
    if (onFrame) await frameMode(); else await cornerMode();
    await cardNote(onFrame ? "Griffe am Rahmen ziehen: die ganze Form wird grösser oder kleiner, alle Kanten bleiben parallel." : "Ecken einzeln ziehen; das Plus zwischen zwei Ecken fügt einen Punkt ein.");
    await shot(`m2-${mode}`);
  }
  // M3: Umschalter direkt an der Form auf dem Plan
  for (const [mode, onFrame] of [["rahmen", true], ["ecken", false]]) {
    await select();
    await setBar(main("move"));
    await setRail(`${rb(I.move, "Verschieben", true)}${rb(I.sensor, "Platzieren")}${rb(I.poly, "Zeichnen")}`);
    if (onFrame) await frameMode(); else await cornerMode();
    await float(onFrame);
    await cardNote(onFrame ? "Griffe am Rahmen ziehen: die ganze Form wird grösser oder kleiner, alle Kanten bleiben parallel." : "Ecken einzeln ziehen; das Plus zwischen zwei Ecken fügt einen Punkt ein.");
    await shot(`m3-${mode}`);
  }
  console.log(mobile ? "Handy" : "Computer", s.errors);
  await s.ctx.close();
}
await browser.close();
server.close();
