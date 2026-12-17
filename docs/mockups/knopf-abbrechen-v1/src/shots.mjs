// Mockup "knopf-abbrechen-v1" (Wunsch des Nutzers 2026-12-17): Symbole für "Abbrechen" und "Schliessen" in den Fusszeilen.
// Aus der Wurzel des Repos: node docs/mockups/knopf-abbrechen-v1/src/shots.mjs (PANEL_PORT frei wählen). Erfundene Daten (Nachbau des Panels)
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const { startServer } = await import(path.join(ROOT, "tests/panel/server.mjs"));
const { launch, open } = await import(path.join(ROOT, "tests/panel/lib.mjs"));
const OUT = path.resolve(HERE, "..");
const P = {
  close: "M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z",
  cancel: "M12 2C17.5 2 22 6.5 22 12S17.5 22 12 22 2 17.5 2 12 6.5 2 12 2M12 4C10.1 4 8.4 4.6 7.1 5.7L18.3 16.9C19.3 15.5 20 13.8 20 12C20 7.6 16.4 4 12 4M16.9 18.3L5.7 7.1C4.6 8.4 4 10.1 4 12C4 16.4 7.6 20 12 20C13.9 20 15.6 19.4 16.9 18.3Z",
  back: "M20,11V13H8L13.5,18.5L12.08,19.92L4.16,12L12.08,4.08L13.5,5.5L8,11H20Z",
};
const VARIANTS = { heute: null, A: { cancel: "close", close: "close" }, B: { cancel: "cancel", close: "close" }, C: { cancel: "back", close: "back" } };
const srv = await startServer(Number(process.env.PANEL_PORT));
const browser = await launch(["--enable-unsafe-swiftshader"]);
const inject = (s, v) => s.ev(`const V=${JSON.stringify(v)}, P=${JSON.stringify(P)}; if (!V) return 0; let n=0;
  for (const b of r.querySelectorAll('.ag-foot button, .ag-dlg-btns button, .ag-p3-foot button, .ag-pl-fbtns button')) {
    const t=b.textContent.trim(); const k = t==='Abbrechen' ? V.cancel : t==='Schliessen' ? V.close : null; if (!k || b.querySelector('svg.mock')) continue;
    b.insertAdjacentHTML('afterbegin', '<svg class="ag-ic mock" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="'+P[k]+'"/></svg>'); n++; }
  return n`);
const files = [];
for (const [dev, theme] of [["handy", "dark"], ["computer", "light"]]) {
  const mobile = dev === "handy";
  for (const [name, v] of Object.entries(VARIANTS)) {
    const s = await open(browser, mobile ? { mobile: true, theme, tab: "config", query: "&plan=sample&plan3d=1" } : { theme, tab: "config", size: { width: 1280, height: 860 }, query: "&plan=sample&plan3d=1" });
    const shot = async (scene) => {
      await inject(s, v);
      await s.page.waitForTimeout(250);
      const f = path.join(OUT, `src/_${dev}-${name}-${scene}.png`);
      if (mobile) { const vp = s.page.viewportSize(); await s.page.screenshot({ path: f, clip: { x: 0, y: vp.height - 190, width: vp.width, height: 190 } }); }
      else {
        const box = await s.ev(`const sel={sensors:'.ag-foot', routines:'#ag-rtlist .ag-dlg-btns', edit3d:'#ag-pl3d .ag-p3-foot'}['${scene}']; const e=[...r.querySelectorAll(sel)].find((x)=>x.getBoundingClientRect().height>0); const b=e.getBoundingClientRect(); const fr=document.querySelector('#panel-frame'); const o=fr?fr.getBoundingClientRect():{left:0,top:0}; return {x:Math.max(0,o.left+b.left-12), y:Math.max(0,o.top+b.top-10), w:b.width+24, h:b.height+20}`);
        await s.page.screenshot({ path: f, clip: { x: box.x, y: box.y, width: Math.min(box.w, 1280 - box.x), height: box.h } });
      }
      files.push(f);
    };
    // Konfiguration › Sensoren: Abbrechen und Speichern
    await s.page.waitForTimeout(400);
    await shot("sensors");
    // Routinen: Schliessen und Routine hinzufügen
    await s.tap('[data-sub="system"]');
    await s.waitFor(`return !!r.querySelector('[data-sys="rt-open"]')`, 6000);
    await s.ev(`r.querySelector('[data-sys="rt-open"]').click(); return 1`);
    await s.waitFor("return r.getElementById('ag-rtlist').open");
    await shot("routines");
    await s.ev("r.getElementById('ag-rtlist').close(); return 1");
    // 3D-Modell bearbeiten mit einer Änderung: Speichern, Abbrechen, Übernehmen
    await s.tap('[data-tab="overview"]').catch(() => {});
    await s.tap('[data-list-layout="plan"]').catch(() => {});
    await s.waitFor("return !!r.querySelector('[data-pv=\"edit\"]')", 8000);
    await s.tap('[data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit[open]')");
    await s.ev("r.host.plan3dEdit.open(r.host.planEdit.draft.floors.find((x)=>x.model?.on).id); return 1");
    await s.waitFor("return !!r.querySelector('#ag-pl3d[open]') && r.host.plan3dEdit.geoState()==='ready'", 10000);
    await s.ev("const e=r.host.plan3dEdit; e._edit((m)=>{ m.walls=[[100,100,300,100,8]]; }); return 1");
    await s.page.waitForTimeout(400);
    await shot("edit3d");
    await s.ctx.close();
  }
}
await browser.close(); srv?.close?.();
console.log(files.length);
process.exit(0);
