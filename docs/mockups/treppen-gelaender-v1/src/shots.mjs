// Bilder "treppen-gelaender-v1" (Wunsch des Nutzers 2026-12-18): Geländer der Treppe (Art und Seiten) und Sofa in L-Form im Fenster "3D-Modell bearbeiten".
// Aus der Wurzel des Repos: PANEL_PORT=8990 node docs/mockups/treppen-gelaender-v1/src/shots.mjs. Erfundene Daten (Nachbau des Panels)
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const { startServer } = await import(path.join(ROOT, "tests/panel/server.mjs"));
const { launch, open } = await import(path.join(ROOT, "tests/panel/lib.mjs"));
const OUT = path.resolve(HERE, "..");
await startServer(Number(process.env.PANEL_PORT));
const browser = await launch(["--enable-unsafe-swiftshader"]);
const scenes = [
  ["computer-glas", { theme: "light", tab: "config", size: { width: 1280, height: 900 }, query: "&plan=sample&plan3d=1" }, "stairdown", 2 + 4 * 7, "stair"],
  ["computer-mauer", { theme: "light", tab: "config", size: { width: 1280, height: 900 }, query: "&plan=sample&plan3d=1" }, "stairdown", 3 + 4 * 3, "stair"],
  ["computer-sofa-l", { theme: "light", tab: "config", size: { width: 1280, height: 900 }, query: "&plan=sample&plan3d=1" }, "sofal", null, "sofa"],
  ["handy-gelaender", { mobile: true, theme: "dark", tab: "config", query: "&plan=sample&plan3d=1" }, "stairup", 1 + 4 * 3, "stair"],
];
for (const [name, opts, kind, code, what] of scenes) {
  const s = await open(browser, opts);
  await s.tap('[data-tab="overview"]').catch(() => {});
  await s.tap('[data-list-layout="plan"]').catch(() => {});
  await s.waitFor("return !!r.querySelector('[data-pv=\"edit\"]')", 8000);
  await s.tap('[data-pv="edit"]');
  await s.waitFor("return !!r.querySelector('#ag-planedit[open]')");
  await s.ev("r.host.plan3dEdit.open(r.host.planEdit.draft.floors.find((x)=>x.model?.on).id); return 1");
  await s.waitFor("return !!r.querySelector('#ag-pl3d[open]') && r.host.plan3dEdit.geoState()==='ready'", 10000);
  const op = what === "sofa" ? [470, 480, 470 + 168, 480 + 103, kind] : [470, 480, 534, 650, kind, ...(code === null ? [] : [code])];
  await s.ev(`const e=r.host.plan3dEdit; e._edit((m)=>{ m.ops=[${JSON.stringify(op)}]; }); const M=e.model(); e.sel={ type:'opening', i: M.openings.findIndex((o)=>o.manual===0) }; e.render(); return 1`);
  await s.page.waitForTimeout(700);
  const box = await s.ev("const d=r.querySelector('#ag-pl3d'); const b=d.getBoundingClientRect(); const o=frameElement?frameElement.getBoundingClientRect():{left:0,top:0}; return { x:b.left+o.left, y:b.top+o.top, w:b.width, h:b.height }");
  // Das Fenster scrollt: die Auswahl ins Bild
  await s.ev("const p=r.querySelector('#ag-pl3d [data-p3-part=sel]'); p?.scrollIntoView({block:'center'}); return 1");
  await s.page.waitForTimeout(300);
  const vp = s.page.viewportSize();
  await s.page.screenshot({ path: path.join(OUT, `${name}.png`), clip: { x: Math.max(0, box.x), y: Math.max(0, box.y), width: Math.min(box.w, vp.width - Math.max(0, box.x)), height: Math.min(box.h, vp.height - Math.max(0, box.y)) } });
  await s.ctx.close();
}
await browser.close();
process.exit(0);
