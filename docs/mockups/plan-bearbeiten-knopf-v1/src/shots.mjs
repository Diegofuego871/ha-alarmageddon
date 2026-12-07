// Mockups (kein Test): wohin mit dem Knopf, der den Plan-Editor öffnet (Wunsch des Nutzers, 2026-12-07: "Mich stört noch, dass der Button zum Einsteigen
// in den Edit-Mode im Plan oben rechts beim Schloss ist ... zum Beispiel unten dran in der Fusszeile, wo die Legende ist, als viereckiger Knopf ... die
// Legende eher links anordnen und den Knopf rechts ... Dann wäre der Platz oben rechts exklusiv für das Schloss reserviert ... 2, 3 Mockups").
// Gezeichnet im echten Panel des Nachbaus, dunkles Theme, grüne Akzentfarbe, erfundener Plan. Oben rechts steht in allen Varianten nur noch das Schloss.
// Aufruf in tests/panel: node ../../docs/mockups/plan-bearbeiten-knopf-v1/src/shots.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open, PORT } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = await startServer(PORT);
const browser = await launch();

const CSS = `
  .ag-pl-headbtns [data-pv=edit] { display: none !important; }
  .mk-edit > svg { width: 18px; height: 18px; }
  /* A: Legende links, Knopf rechts in derselben Zeile; am Handy nur das Symbol in der eckigen Kachel */
  .mk-a { display: flex; align-items: center; gap: 12px 16px; }
  .mk-a > .ag-pl-legend { flex: 1 1 auto; min-width: 0; }
  .mk-a > .mk-edit { flex: none; height: 40px; }
  :host([narrow]) .mk-a > .mk-edit { width: 44px; height: 44px; padding: 0; justify-content: center; font-size: 0; gap: 0; }
  :host([narrow]) .mk-a > .mk-edit > svg { padding: 6px; }
  /* B: eigene Zeile unter der Legende mit Trennlinie, rechts; am Handy über die ganze Breite */
  .mk-b { display: flex; flex-direction: column; gap: 12px; }
  .mk-b > .mk-row { display: flex; justify-content: flex-end; padding-top: 12px; border-top: 1px solid var(--ag-divider); }
  .mk-b .mk-edit { height: 40px; }
  :host([narrow]) .mk-b .mk-edit { width: 100%; justify-content: center; height: 44px; }
  /* C: in der Leiste über dem Plan neben "Ansicht"; am Handy nur das Symbol wie "Ansicht" */
  .mk-c { flex: none; }
  :host([narrow]) .ag-ov-tools .mk-c { order: 2; font-size: 0; gap: 0; width: 44px; padding: 0; justify-content: center; }
`;

const shots = [];
for (const variant of ["heute", "a", "b", "c"]) {
  for (const mobile of [false, true]) {
    const s = await open(browser, mobile ? { mobile: true, lang: "de", theme: "dark", query: "&plan=sample", context: { viewport: { width: 390, height: 1500 } } } : { lang: "de", theme: "dark", query: "&plan=sample", size: { width: 1400, height: 1150 } });
    await s.sim("window.__systems.forEach((x) => { x.accent = 'green'; }); return 1");
    await s.ev("r.host._fetch(); return 1");
    await s.page.waitForTimeout(500);
    // Am Computer folgt der Plan der Fensterhöhe; für das Bild etwas niedriger, damit Leiste, Plan und Fusszeile in einem Ausschnitt stehen
    await s.ev(`const st=document.createElement('style'); st.textContent='.ag-pl-card { --pl-vh: 470px !important; }'; r.appendChild(st); return 1`);
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
    if (variant !== "heute") {
      await s.ev(`const st=document.createElement('style'); st.textContent=${JSON.stringify(CSS)}; r.appendChild(st);
        const pen=r.querySelector('.ag-pl-headbtns [data-pv=edit] svg').outerHTML;
        const btn=(cls)=>'<button class="ag-btn ag-toolbtn mk-edit '+cls+'" data-pv="edit">'+pen+'<span>Plan bearbeiten</span></button>';
        const v=${JSON.stringify(variant)}; const p=r.host.plan; const legend=p._legend.bind(p);
        if (v === 'a') p._legend = () => '<div class="mk-a">' + legend() + btn('') + '</div>';
        if (v === 'b') p._legend = () => '<div class="mk-b">' + legend() + '<div class="mk-row">' + btn('') + '</div></div>';
        if (v === 'c') { const l=r.host.list; const tools=l.toolsHtml.bind(l); l.toolsHtml = () => tools().replace(/<\\/div>\\s*$/, btn('mk-c') + '</div>'); }
        r.host._render(); return 1`);
      await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
    }
    await s.page.waitForTimeout(500);
    // Ausschnitt: von der Leiste über dem Plan bis unter die Karte (Leiste oben im Bild; am Handy wird das Fenster dafür höher)
    const name = `${variant}-${mobile ? "handy" : "computer"}.png`;
    const measure = () => s.ev("r.querySelector('.ag-ov-tools, .ag-tools').scrollIntoView({ block: 'start' }); const f=(q)=>r.querySelector(q).getBoundingClientRect(); const a=f('.ag-ov-tools, .ag-tools'), c=f('.ag-pl-card'); return { top: a.top, bottom: c.bottom }");
    let b = await measure();
    await s.page.waitForTimeout(300);
    b = await measure();
    const frame = await s.page.evaluate(() => document.getElementById("panel-frame").getBoundingClientRect().top);
    await s.page.screenshot({ path: join(out, name), clip: { x: 0, y: Math.max(0, frame + b.top - 10), width: mobile ? 390 : 1400, height: Math.ceil(b.bottom - b.top + 22) } });
    shots.push(name);
    console.log(name, JSON.stringify(b), s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
server.close();
