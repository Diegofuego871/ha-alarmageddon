// Mockups (kein Test): die Diskette "Ansicht auf diesem Gerät speichern" neben den Stockwerken mit einem Auge ergänzen (Wunsch des Nutzers, 2026-12-07:
// "Kannst du die diskette noch mit einem auge ergänzen? Mach vorschläge"; danach: "Mach zusätzlich vorschläge der buttons in diesem design [Knopf
// "Ansicht"]. Aber immer mit diskette. Es muss aber kein runder button sein"). A bis D rund, E bis H eckig mit Kachel wie "Ansicht". Gezeichnet im echten Panel des Nachbaus (dunkles Theme, grüne Akzentfarbe,
// erfundener Plan), das Schloss offen und die Ansicht gezoomt (der Knopf ist dann wählbar). Dazu Nahaufnahmen hell und dunkel, wählbar und gesperrt.
// Aufruf in tests/panel: node ../../docs/mockups/diskette-auge-v1/src/shots.mjs
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open, PORT } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = await startServer(PORT);
const browser = await launch();

// Symbole im Raster 24 × 24 (Material Design Icons: content-save, content-save-outline, eye, eye-outline)
const FLOPPY = "M15,9H5V5H15M12,19A3,3 0 0,1 9,16A3,3 0 0,1 12,13A3,3 0 0,1 15,16A3,3 0 0,1 12,19M17,3H5C3.89,3 3,3.9 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V7L17,3Z";
const FLOPPY_OUT = "M17 3H5C3.89 3 3 3.9 3 5V19C3 20.1 3.89 21 5 21H19C20.1 21 21 20.1 21 19V7L17 3M19 19H5V5H16.17L19 7.83V19M6 6H15V10H6V6Z";
const EYE = "M12,9A3,3 0 0,0 9,12A3,3 0 0,0 12,15A3,3 0 0,0 15,12A3,3 0 0,0 12,9M12,17A5,5 0 0,1 7,12A5,5 0 0,1 12,7A5,5 0 0,1 17,12A5,5 0 0,1 12,17M12,4.5C7,4.5 2.73,7.61 1,12C2.73,16.39 7,19.5 12,19.5C17,19.5 21.27,16.39 23,12C21.27,7.61 17,4.5 12,4.5Z";
const EYE_OUT = "M12,9A3,3 0 0,1 15,12A3,3 0 0,1 12,15A3,3 0 0,1 9,12A3,3 0 0,1 12,9M12,4.5C17,4.5 21.27,7.61 23,12C21.27,16.39 17,19.5 12,19.5C7,19.5 2.73,16.39 1,12C2.73,7.61 7,4.5 12,4.5M3.18,12C4.83,15.36 8.24,17.5 12,17.5C15.76,17.5 19.17,15.36 20.82,12C19.17,8.64 15.76,6.5 12,6.5C8.24,6.5 4.83,8.64 3.18,12Z";
const svg = (inner, size = 20) => `<svg class="ag-ic" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;

const ICONS = {
  // A: Diskette, unten rechts ein Auge als Plakette (ausgeschnitten wie beim Knopf "Ansicht")
  a: svg(`<mask id="mk-a"><rect width="24" height="24" fill="#fff"/><circle cx="18.2" cy="18.3" r="6.4" fill="#000"/></mask>
    <g mask="url(#mk-a)"><path fill="currentColor" d="${FLOPPY}"/></g>
    <g transform="translate(18.2 18.3) scale(.5) translate(-12 -12)"><path fill="currentColor" d="${EYE}"/></g>`),
  // B: Auge, unten rechts eine Diskette als Plakette (wie "Ansicht": Auge mit Zahnrad)
  b: svg(`<mask id="mk-b"><rect width="24" height="24" fill="#fff"/><circle cx="17.6" cy="17.6" r="6.6" fill="#000"/></mask>
    <g mask="url(#mk-b)"><path fill="currentColor" transform="translate(0 -1.2) scale(.92)" d="${EYE}"/></g>
    <g transform="translate(17.6 17.6) scale(.56) translate(-12 -12)"><path fill="currentColor" d="${FLOPPY}"/></g>`),
  // C: Diskette, in der das runde Etikett zum Auge wird
  c: svg(`<path fill="currentColor" d="${FLOPPY_OUT}"/><g transform="translate(12 14.8) scale(.44) translate(-12 -12)"><path fill="currentColor" d="${EYE}"/></g>`),
  // D: Diskette und Auge nebeneinander in einem breiteren Knopf
  d: svg(`<path fill="currentColor" d="${FLOPPY}"/>`) + svg(`<path fill="currentColor" d="${EYE_OUT}"/>`),
};

// E bis H: eckiger Knopf mit Kachel wie "Ansicht" (`.ag-btn.ag-toolbtn`); G am Computer mit Text, am Handy nur das Symbol
const TILE = { e: ["b", false], f: ["a", false], g: ["a", true], h: ["c", false] };
const CSS = `
  .ag-pl-floors > .ag-pl-save.mk-d { width: 76px; border-radius: 22px; display: inline-flex; align-items: center; justify-content: center; gap: 4px; }
  .ag-pl-floors > .mk-t { flex: none; margin-left: 4px; height: 44px; }
  .ag-pl-floors > .mk-t.mk-icon { width: 44px; padding: 0; gap: 0; justify-content: center; }
  :host([narrow]) .ag-pl-floors > .mk-t { width: 44px; padding: 0; gap: 0; justify-content: center; font-size: 0; }
`;

// Ersetzt das Symbol im Knopf, auch nach jedem Neuzeichnen der Übersicht
const swap = (variant) => `const st=document.createElement('style'); st.textContent=${JSON.stringify(CSS)}; r.appendChild(st);
  const tile=${JSON.stringify(TILE[variant] || null)}; const html=${JSON.stringify(ICONS[TILE[variant]?.[0] || variant] || "")}; const v=${JSON.stringify(variant)};
  const fix=()=>{ for (const b of r.querySelectorAll('[data-pv=view-keep]:not([data-mk])')) { b.setAttribute('data-mk', v); if (html) b.innerHTML=html; if (v==='d') b.classList.add('mk-d');
    if (tile) { b.className='ag-btn ag-toolbtn mk-t' + (tile[1] ? '' : ' mk-icon'); if (tile[1]) b.insertAdjacentHTML('beforeend', '<span>Ansicht speichern</span>'); } } };
  new MutationObserver(fix).observe(r, { childList: true, subtree: true }); fix(); return 1`;

const prepare = async (s, variant, zoom = true) => {
  await s.sim("window.__systems.forEach((x) => { x.accent = 'green'; }); return 1");
  await s.ev("r.host._fetch(); return 1");
  await s.page.waitForTimeout(400);
  await s.ev(`const st=document.createElement('style'); st.textContent='.ag-pl-card { --pl-vh: 470px !important; }'; r.appendChild(st); return 1`);
  await s.tap('[data-list-layout="plan"]');
  await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
  await s.ev(swap(variant));
  await s.tap("[data-pv=lock]");
  await s.waitFor("return !!r.querySelector('[data-pv=view-keep]')");
  if (zoom) {
    await s.tap("[data-pv=zoom-in]");
    await s.waitFor("return !r.querySelector('[data-pv=view-keep]').disabled");
  }
  await s.page.waitForTimeout(900);
};

const VARIANTS = (process.env.ONLY || "heute,a,b,c,d,e,f,g,h").split(",");
const near = {};
for (const variant of VARIANTS) {
  // Im Zusammenhang: Kopf der Karte mit Stockwerken, Diskette und Schloss, darunter ein Stück Plan
  for (const mobile of [false, true]) {
    const s = await open(browser, mobile
      ? { mobile: true, lang: "de", theme: "dark", query: "&plan=sample", context: { viewport: { width: 390, height: 1400 } } }
      : { lang: "de", theme: "dark", query: "&plan=sample", size: { width: 1400, height: 1100 }, context: { deviceScaleFactor: 2 } });
    await prepare(s, variant);
    const b = await s.ev("const c=r.querySelector('.ag-pl-card'); c.scrollIntoView({ block: 'center' }); const a=c.getBoundingClientRect(), h=r.querySelector('.ag-pl-head').getBoundingClientRect(); return { x: a.left, y: a.top, w: a.width, head: h.bottom - a.top }");
    await s.page.waitForTimeout(300);
    const c = await s.ev("const a=r.querySelector('.ag-pl-card').getBoundingClientRect(); return { x: a.left, y: a.top, w: a.width }");
    const frame = await s.page.evaluate(() => document.getElementById("panel-frame").getBoundingClientRect().top);
    const name = `${variant}-${mobile ? "handy" : "computer"}.png`;
    await s.page.screenshot({ path: join(out, name), clip: { x: Math.max(0, c.x - 8), y: frame + c.y - 8, width: Math.min(mobile ? 390 : 1400, c.w + 16), height: Math.ceil(b.head + (mobile ? 190 : 230)) } });
    console.log(name, s.errors.join(" | "));
    await s.ctx.close();
  }
  // Nahaufnahmen: hell und dunkel, wählbar und gesperrt (vierfach vergrössert)
  near[variant] = {};
  for (const theme of ["dark", "light"]) {
    for (const on of [true, false]) {
      const s = await open(browser, { lang: "de", theme, query: "&plan=sample", size: { width: 1400, height: 1100 }, context: { deviceScaleFactor: 4 } });
      await prepare(s, variant, on);
      await s.ev("r.querySelector('.ag-pl-card').scrollIntoView({ block: 'center' }); return 1");
      await s.page.waitForTimeout(300);
      const f = await s.ev("const a=r.querySelector('[data-pv=view-keep]').getBoundingClientRect(), fl=r.querySelector('.ag-pl-floors').getBoundingClientRect(); return { x: a.left - 46, y: fl.top, w: a.width + 60, h: fl.height }");
      const frame = await s.page.evaluate(() => document.getElementById("panel-frame").getBoundingClientRect());
      const buf = await s.page.screenshot({ clip: { x: frame.left + f.x - 10, y: frame.top + f.y - 10, width: f.w + 20, height: f.h + 20 } });
      near[variant][`${theme}-${on ? "on" : "off"}`] = buf.toString("base64");
      await s.ctx.close();
    }
  }
}

// Bogen mit allen Nahaufnahmen
const LABEL = { heute: "Heute", a: "A", b: "B", c: "C", d: "D", e: "E", f: "F", g: "G", h: "H" };
const rows = VARIANTS.map((v) => `<tr><th>${LABEL[v]}</th>${["dark-on", "dark-off", "light-on", "light-off"].map((k) => `<td class="${k.startsWith("dark") ? "dk" : "lt"}"><img src="data:image/png;base64,${near[v][k]}"></td>`).join("")}</tr>`).join("");
const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 1 });
await page.setContent(`<html><head><style>
  body { margin: 0; padding: 24px; font: 15px system-ui, sans-serif; background: #fff; color: #222; }
  table { border-collapse: separate; border-spacing: 10px; } th { text-align: left; padding: 0 12px 0 0; font-size: 18px; }
  thead th { font-size: 14px; font-weight: 600; color: #555; } td { padding: 0; vertical-align: middle; } td img { border-radius: 10px; }
  img { display: block; height: 150px; }
</style></head><body><table><thead><tr><th></th><th>Dunkel, wählbar</th><th>Dunkel, gesperrt</th><th>Hell, wählbar</th><th>Hell, gesperrt</th></tr></thead><tbody>${rows}</tbody></table></body></html>`);
await page.waitForTimeout(300);
const size = await page.evaluate(() => { const t = document.querySelector("table").getBoundingClientRect(); return { w: Math.ceil(t.right + 24), h: Math.ceil(t.bottom + 24) }; });
await page.setViewportSize({ width: size.w, height: size.h });
await page.screenshot({ path: join(out, "nah.png"), fullPage: true });
writeFileSync(join(out, "src", "icons.json"), JSON.stringify(ICONS, null, 2));
await browser.close();
server.close();
