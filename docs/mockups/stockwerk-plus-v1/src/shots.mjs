// Mockups (kein Test): "Stockwerk hinzufügen" im Plan-Editor als zusätzlicher Reiter der Stockwerk-Leiste statt des gestrichelten Kreises
// (Wunsch des Nutzers, 2026-12-06: "den Schieber um 1 erweitern und dort den Plus-Button einbauen, vielleicht farblich hervorgehoben").
// Gezeichnet im echten Panel des Nachbaus (echte Stile, Symbole, Leiste mit Kapsel), dunkles Theme, grüne Akzentfarbe, erfundene Stockwerke.
// Aufruf im Verzeichnis tests/panel: node ../../docs/mockups/stockwerk-plus-v1/src/shots.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open, PORT } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = await startServer(PORT);
const browser = await launch();

const PLUS = '<svg class="ag-ic" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z"/></svg>';
// Der Plus-Reiter ist eine Aktion, kein Stockwerk: er bekommt nie die Kapsel und steht nach einem feinen Trennstrich am Ende der Leiste
const CSS = `
  #ag-planedit .ag-pl-addfloor { display: none !important; }
  .ag-seg.ag-pl-strip > button.mk-add { position: relative; z-index: 1; flex: none; padding: 0 12px; margin-left: 9px; color: var(--ag-primary); }
  .ag-seg.ag-pl-strip > button.mk-add::before { content: ""; position: absolute; left: -6px; top: 9px; bottom: 9px; width: 1px; background: var(--ag-divider); }
  .ag-seg.ag-pl-strip > button.mk-add > span { color: var(--ag-primary); font-weight: 500; }
  /* B: weiche Kachel in der Akzentfarbe (wie die Kachel der Knöpfe neben Pillen) */
  .ag-seg.ag-pl-strip > button.mk-b { background: var(--ag-primary-soft); border-radius: 11px; }
  /* C: gefüllter Kreis in der Akzentfarbe, das weisse Plus (die stärkste Hervorhebung) */
  .ag-seg.ag-pl-strip > button.mk-c { padding: 0 6px; }
  .ag-seg.ag-pl-strip > button.mk-c > i { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; background: var(--ag-primary); color: #fff; box-shadow: 0 1px 4px rgba(0,0,0,.35); }
`;
const VARIANTS = [
  ["heute", null],
  ["a", `<button class="mk-add mk-a" title="Stockwerk hinzufügen">${PLUS}</button>`],
  ["b", `<button class="mk-add mk-b" title="Stockwerk hinzufügen">${PLUS}<span>Stockwerk</span></button>`],
  ["c", `<button class="mk-add mk-c" title="Stockwerk hinzufügen"><i>${PLUS}</i></button>`],
];

for (const mobile of [true, false]) {
  const s = await open(browser, mobile ? { mobile: true, lang: "de", theme: "dark", query: "&plan=sample" } : { lang: "de", theme: "dark", query: "&plan=sample", size: { width: 1400, height: 950 } });
  await s.sim("window.__systems.forEach((x) => { x.accent = 'green'; }); return 1");
  await s.ev("r.host._fetch(); return 1");
  await s.page.waitForTimeout(600);
  await s.tap('[data-list-layout="plan"]');
  await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
  await s.tap('[data-pv="edit"]');
  await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-stage')");
  await s.page.waitForTimeout(700);
  for (const [name, html] of VARIANTS) {
    await s.ev(`const d=r.getElementById('ag-planedit'); d.querySelectorAll('.mk-add').forEach((x) => x.remove()); let st=r.getElementById('mk-css');
      if (!st) { st=document.createElement('style'); st.id='mk-css'; r.appendChild(st); }
      st.textContent = ${JSON.stringify(name === "heute" ? "" : CSS)};
      ${html ? `d.querySelector('.ag-pl-strip').insertAdjacentHTML('beforeend', ${JSON.stringify(html)});` : ""}
      // Am Handy ohne Namen: so passt es wie heute in die Zeile
      if (${mobile}) d.querySelectorAll('.mk-b > span').forEach((x) => x.remove());
      return 1`);
    await s.page.waitForTimeout(250);
    const box = await s.ev("const d=r.getElementById('ag-planedit').getBoundingClientRect(); const f=r.querySelector('#ag-planedit .ag-pl-floors').getBoundingClientRect(); return { x: d.left, y: d.top, w: d.width, b: f.bottom }");
    const clip = { x: Math.max(0, box.x), y: Math.max(0, box.y), width: Math.min(box.w, mobile ? 390 : 1400), height: Math.round(box.b - box.y + (mobile ? 150 : 120)) };
    await s.page.screenshot({ path: join(out, `${name}-${mobile ? "handy" : "computer"}.png`), clip });
    console.log(`${name}-${mobile ? "handy" : "computer"}.png`, JSON.stringify(clip));
  }
  console.log("Fehler:", s.errors.join(" | ") || "keine");
  await s.ctx.close();
}
await browser.close();
server.close();
