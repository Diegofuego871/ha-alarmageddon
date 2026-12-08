// Aufruf in tests/panel: node ../../docs/mockups/symbol-ausrichten-v1/src/shots.mjs
import { launch, open } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";
import { ICONS } from "./icons.mjs";
const OUT = new URL("../", import.meta.url).pathname;
const srv = startServer(Number(process.env.PANEL_PORT || 8960));
const browser = await launch();
for (const mobile of [false, true]) {
  const s = await open(browser, { lang: "de", query: "&plan=sample", ...(mobile ? { mobile: true } : { size: { width: 1400, height: 950 } }) });
  await s.tap('[data-list-layout="plan"]');
  await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage .ag-pl-img')");
  await s.tap('[data-pv="edit"]');
  await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-stage .ag-pl-img')");
  await s.ev("const e=r.host.planEdit; const f=e.draft.floors.find((x)=>x.name==='Erdgeschoss'); e.floorId=f.id; const rm=f.rooms.find((x)=>x.name==='Küche'); e.sel={kind:'room', id:rm.id, corner:null}; e.sideTab='rooms'; e.render(); return 1");
  await s.page.waitForTimeout(500);
  await s.ev("r.querySelector('#ag-planedit .ag-pl-acts').scrollIntoView({block:'center'}); return 1");
  await s.page.waitForTimeout(300);
  for (const [k, d] of Object.entries(ICONS)) {
    await s.ev(`const p=r.querySelector('#ag-planedit [data-pe=room-align] svg path'); p.setAttribute('d', ${JSON.stringify(d)}); return 1`);
    const box = await s.ev("const b=r.querySelector('#ag-planedit .ag-pl-acts').getBoundingClientRect(); return {x:b.left,y:b.top,w:b.width,h:b.height}");
    const fr = await s.page.evaluate(() => { const f = document.querySelector('#panel-frame'); if (!f) return { x: 0, y: 0 }; const b = f.getBoundingClientRect(); return { x: b.left, y: b.top }; });
    await s.page.screenshot({ path: `${OUT}${k}-${mobile ? "handy" : "computer"}.png`, clip: { x: box.x + fr.x - 8, y: box.y + fr.y - 8, width: box.w + 16, height: box.h + 16 } });
  }
  await s.page.close();
}
await browser.close();
srv.close?.();
process.exit(0);
