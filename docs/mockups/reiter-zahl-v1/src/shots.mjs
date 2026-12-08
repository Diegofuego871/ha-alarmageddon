// Mockups (kein Test): Wunsch des Nutzers (2026-12-08): "kannst du mal mockups machen, wie es aussehen würde, die Anzahl oben rechts zu platzieren
// des jeweiligen gewählten Tab". Gemeint ist die Leiste "wo?" (1.173.0) im Fenster einer Zone oder eines Bereichs ("Im Bereich / Nicht platziert / Alle")
// und in der Sensorliste des Plan-Editors ("Nicht platziert / Platziert / Alle"). Heute stehen Symbol und Zahl nebeneinander, der Text darunter.
// Gezeichnet im echten Panel des Nachbaus (?plan=sample, dunkles Theme, grüne Akzentfarbe, erfundene Daten); je Variante wird nur CSS ergänzt,
// das Markup bleibt das von heute (Symbol, Zahl .ag-pl-tabn, Text .ag-pl-tabtx).
// Aufruf in tests/panel: node ../../docs/mockups/reiter-zahl-v1/src/shots.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open, PORT, R } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = await startServer(PORT);
const browser = await launch();
const ROOM = "rm_aaaaaaaa0023";

// Gemeinsam für A bis C: Symbol oben, Text darunter, beide mittig über die ganze Breite; die Zahl liegt frei darüber
const BASE = `
  .ag-seg.ag-pl-stack.ag-pl-place > button { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; padding: 7px 2px; }
  .ag-pl-place > button > .ag-pl-tabtx { width: 100%; }
`;
const CSS = {
  heute: "",
  // A: Zahl als Pille in der Ecke oben rechts des Reiters (grau, beim gewählten in der Akzentfarbe)
  a: BASE + `
  .ag-pl-place > button > .ag-pl-tabn { position: absolute; top: 5px; right: 6px; }
  `,
  // B: Zahl als Plakette am Symbol (oben rechts, halb über dem Symbol, mit Ring in der Farbe des Grunds)
  b: `
  .ag-seg.ag-pl-stack.ag-pl-place > button { display: grid; grid-template-columns: 1fr; justify-items: center; gap: 3px; padding: 8px 2px 7px; }
  .ag-pl-place > button > svg { grid-area: 1 / 1; justify-self: center; }
  .ag-pl-place > button > .ag-pl-tabn { grid-area: 1 / 1; justify-self: start; align-self: start; margin: -7px 0 0 calc(50% + 3px); font-size: 11px; line-height: 16px;
    min-width: 16px; padding: 0 5px; box-shadow: 0 0 0 2px color-mix(in srgb, var(--ag-text) 7%, var(--ag-card)); }
  .ag-seg > button.on .ag-pl-tabn { box-shadow: 0 0 0 2px var(--ag-bg); }
  .ag-pl-place > button > .ag-pl-tabtx { grid-column: 1; grid-row: 2; width: 100%; }
  `,
  // C: Zahl schlicht oben rechts, ohne Pille (grau, beim gewählten fett in der Akzentfarbe)
  c: BASE + `
  .ag-pl-place > button > .ag-pl-tabn { position: absolute; top: 4px; right: 8px; min-width: 0; padding: 0; background: none; color: var(--ag-text2); font-size: 12px; font-weight: 500; }
  .ag-seg > button.on .ag-pl-tabn { background: none; color: var(--ag-primary); font-weight: 700; }
  `,
};

for (const variant of Object.keys(CSS)) {
  for (const mobile of [false, true]) {
    const s = await open(browser, mobile
      ? { mobile: true, lang: "de", theme: "dark", query: "&plan=sample", context: { viewport: { width: 390, height: 1600 } } }
      : { lang: "de", theme: "dark", query: "&plan=sample", size: { width: 1400, height: 980 }, context: { deviceScaleFactor: 2 } });
    await s.sim("window.__systems.forEach((x) => { x.accent = 'green'; }); return 1");
    await s.ev("r.host._fetch(); return 1");
    await s.page.waitForTimeout(400);
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
    await s.tap('[data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit [data-seg=pltray]')");
    await s.ev(`const st=document.createElement('style'); st.textContent=${JSON.stringify(CSS[variant])}; r.appendChild(st); return 1`);
    // Zwei Sensoren nicht platziert (Entwurf), damit "Nicht platziert" eine Zahl hat
    await s.ev(`const e=r.host.planEdit; const g=e.draft.floors.find((f)=>f.name==='Erdgeschoss'); e.floorId=g.id;
      g.marks=g.marks.filter((m)=>!['binary_sensor.fenster_bad','binary_sensor.fenster_kueche'].includes(m.e)); e.sideTab='sensors'; e.render(); return 1`);
    await s.page.waitForTimeout(600);
    const fr = await s.page.evaluate(() => { const b = document.getElementById("panel-frame").getBoundingClientRect(); return { x: b.left, y: b.top }; });
    const shot = async (file, box) => {
      const clip = { x: Math.max(0, fr.x + box.x - 12), y: Math.max(0, fr.y + box.y - 12), width: box.w + 24, height: box.h + 24 };
      await s.page.screenshot({ path: join(out, file), clip });
      console.log(file, s.errors.join(" | "));
    };
    // Sensorliste des Editors: vom Titel der Karte bis zur Zeile "N von M Sensoren"
    const tray = await s.ev(`const c=r.querySelector('#ag-planedit [data-pe-tray]').closest('.ag-chap'); const a=c.getBoundingClientRect();
      const b=c.querySelector('.ag-pl-shown').getBoundingClientRect(); return { x: a.left, y: a.top, w: a.width, h: b.bottom - a.top }`);
    await shot(`${variant}-liste-${mobile ? "handy" : "computer"}.png`, tray);
    // Fenster der Zone "Wohnzimmer": vom Kapitel "Sensoren in der Zone" bis zur Zeile "N von M Sensoren"
    await s.ev(`r.host.planEdit.openRoomForm('${ROOM}'); return 1`);
    await s.waitFor("return r.getElementById('ag-plroom').open");
    await s.page.waitForTimeout(700);
    const win = await s.ev(`const d=r.getElementById('ag-plroom'); const seg=d.querySelector('[data-seg=plroomf]'); const c=seg.closest('.ag-chap')||seg.parentElement;
      const a=c.getBoundingClientRect(); const b=d.querySelector('.ag-pl-shown').getBoundingClientRect(); return { x: a.left, y: a.top, w: a.width, h: b.bottom - a.top }`);
    await shot(`${variant}-fenster-${mobile ? "handy" : "computer"}.png`, win);
    await s.ctx.close();
  }
}
await browser.close();
server.close();
