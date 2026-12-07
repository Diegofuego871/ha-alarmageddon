// Mockups (kein Test): Knopf "Stockwerke verwalten" im Plan-Editor (Wunsch des Nutzers, 2026-12-07: "ein eher eckiges Symbol ... zuerst muss man bereits den
// Stift drücken, dass wir in den Editor kommen, dann gibt es nochmal einen Stift ... ausschreiben ... eher die eckige Art von Button ... 2 Mockups zum Vergleichen").
// Gezeichnet im echten Panel des Nachbaus, dunkles Theme, grüne Akzentfarbe, erfundener Plan. Nur der Knopf neben den Stockwerken ist ersetzt.
// Aufruf in tests/panel: node ../../docs/mockups/stockwerke-knopf-v1/src/shots.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open, PORT } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = await startServer(PORT);
const browser = await launch();

// Der eckige Knopf wie "Voreinstellungen" (.ag-btn.ag-toolbtn); in der Leiste der Stockwerke gleich hoch wie sie
const CSS = `
  .ag-pl-floors { flex-wrap: wrap; }
  .ag-pl-floors > .mk-btn { height: 44px; flex: none; font-size: 14px; }
  .ag-pl-floors > .mk-btn > svg { width: 18px; height: 18px; }
`;

for (const variant of ["heute", "a", "b"]) {
  for (const [mobile, count] of [[false, 3], [true, 2], [true, 3]]) {
    const s = await open(browser, mobile ? { mobile: true, lang: "de", theme: "dark", query: "&plan=sample" } : { lang: "de", theme: "dark", query: "&plan=sample", size: { width: 1400, height: 900 } });
    await s.sim("window.__systems.forEach((x) => { x.accent = 'green'; }); return 1");
    if (count === 2) await s.sim("const f=window.__planGet().floors; window.__setPlans([f[1], f[0]]); return 1");
    await s.ev("r.host._fetch(); return 1");
    await s.page.waitForTimeout(600);
    await s.ev(`const st=document.createElement('style'); st.textContent=${JSON.stringify(CSS)}; r.appendChild(st); return 1`);
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
    await s.tap('[data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-stage')");
    await s.page.waitForTimeout(500);
    if (variant !== "heute") {
      const label = mobile ? "Stockwerke" : "Stockwerke verwalten";
      await s.ev(`const d=r.getElementById('ag-planedit'); const old=d.querySelector('[data-pe="floors"]'); const tile=d.querySelector('.ag-pl-floors > .ag-oav');
        const icon=${JSON.stringify(variant)} === 'a' ? old.querySelector('svg').outerHTML : tile.querySelector('svg').outerHTML;
        const b=document.createElement('button'); b.className='ag-btn ag-toolbtn mk-btn'; b.innerHTML=icon + '<span>${label}</span>'; old.replaceWith(b);
        // B: das Symbol der Ebenen steht jetzt im Knopf, die Kachel links davor fällt weg (sonst stünde es zweimal da)
        if (${JSON.stringify(variant)} === 'b') tile.style.display='none';
        return 1`);
    }
    await s.page.waitForTimeout(300);
    const name = `${variant}-${mobile ? `handy-${count}` : "computer"}.png`;
    if (mobile) await s.page.screenshot({ path: join(out, name), clip: { x: 0, y: 0, width: 390, height: 520 } });
    else await s.page.screenshot({ path: join(out, name), clip: { x: 0, y: 0, width: 1400, height: 520 } });
    console.log(name);
    await s.ctx.close();
  }
}
await browser.close();
server.close();
