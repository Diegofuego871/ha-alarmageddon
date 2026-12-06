// Mockups (kein Test): Werkzeuge des Plan-Editors besser gliedern (Wunsch des Nutzers, 2026-12-06: "zu wenig strukturiert. Bei Rechteck und Vieleck
// geht es um Zeichnen, bei Sensor um Platzieren. Könnte man das besser strukturieren?"). Gezeichnet im echten Panel des Nachbaus (echte Stile,
// Symbole und Kapsel), dunkles Theme, grüne Akzentfarbe, erfundener Plan. Nur die Werkzeugleiste ist ersetzt.
// Aufruf im Verzeichnis tests/panel: node ../../docs/mockups/werkzeuge-plan-v1/src/shots.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open, PORT } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = await startServer(PORT);
const browser = await launch();

const svg = (d, n = 20) => `<svg class="ag-ic" width="${n}" height="${n}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg>`;
const PLUS = "M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z";
const DOWN = "M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z";

const CSS = `
  /* A: eine Leiste, drei Gruppen mit Überschrift und Trennstrich */
  .mk-a { display: grid; grid-template-columns: 1fr 1fr 2fr; column-gap: 0; row-gap: 4px; width: 100%; }
  .mk-a .mk-cap { font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--ag-text2); text-align: center; }
  .mk-a .ag-seg { grid-column: 1 / -1; width: 100%; grid-auto-flow: column !important; grid-template-columns: repeat(4, minmax(0, 1fr)) !important; }
  .mk-a .ag-seg > button { padding: 6px 2px 5px; font-size: 12.5px; }
  .mk-a .ag-seg > button.mk-sep::before { content: ""; position: absolute; left: -2px; top: 10px; bottom: 10px; width: 1px; background: var(--ag-divider); }
  /* B: drei Werkzeuge, "Zeichnen" mit Unterwahl der Form */
  .mk-b { display: flex; flex-direction: column; gap: 8px; width: 100%; }
  .mk-b > .ag-seg { width: 100%; grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .mk-sub { display: flex; align-items: center; gap: 10px; justify-content: flex-end; }
  .mk-sub > span { font-size: 13px; color: var(--ag-text2); }
  .mk-sub .ag-seg { width: auto; }
  .mk-sub .ag-seg > button { min-height: 32px; padding: 0 12px; font-size: 13px; }
  /* C: "Verschieben" und "Hinzufügen" mit Auswahl */
  .mk-c { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; width: 100%; }
  .mk-c .ag-seg { width: 100%; }
  .mk-add { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; min-height: 50px; border-radius: 14px; border: 1px dashed color-mix(in srgb, var(--ag-primary) 60%, transparent);
    background: var(--ag-primary-soft); color: var(--ag-primary); font: inherit; font-size: 12.5px; font-weight: 500; }
  .mk-add.row { flex-direction: row; gap: 6px; }
  .mk-sheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 99; background: var(--ag-card); border-radius: 22px 22px 0 0; padding: 10px 16px 28px; box-shadow: 0 -10px 40px rgba(0,0,0,.5); }
  .mk-sheet::before { content: ""; display: block; width: 40px; height: 5px; border-radius: 3px; background: var(--ag-divider); margin: 0 auto 12px; }
  .mk-sheet h4, .mk-pop h4 { margin: 0 0 8px; font-size: 15px; }
  .mk-item { display: flex; align-items: center; gap: 12px; padding: 10px 4px; border-top: 1px solid var(--ag-divider); }
  .mk-item:first-of-type { border-top: 0; }
  .mk-item .ag-oav { flex: none; }
  .mk-item b { display: block; font-weight: 500; }
  .mk-item small { color: var(--ag-text2); font-size: 12.5px; }
  .mk-pop { position: absolute; z-index: 30; width: 300px; padding: 12px 14px; border-radius: 16px; background: var(--ag-card); border: 1px solid var(--ag-divider); box-shadow: 0 12px 40px rgba(0,0,0,.45); }
  .mk-shade { position: fixed; inset: 0; z-index: 98; background: rgba(0,0,0,.45); }
  /* Leiste am Computer */
  .ag-pl-rail .mk-rcap { font-size: 10.5px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--ag-text2); text-align: center; padding: 6px 0 0; }
  .ag-pl-rail .mk-rsep { height: 1px; background: var(--ag-divider); margin: 4px 6px; }
  .ag-pl-rail .mk-rsub { display: flex; flex-direction: column; gap: 4px; padding: 4px; border-radius: 12px; background: color-mix(in srgb, var(--ag-text) 6%, transparent); }
  .ag-pl-rail .mk-rsub .ag-iconbtn { min-height: 44px; }
  .ag-pl-rail .mk-radd { border: 1px dashed color-mix(in srgb, var(--ag-primary) 60%, transparent) !important; background: var(--ag-primary-soft) !important; color: var(--ag-primary) !important; }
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
  // Symbole aus der echten Leiste
  const icons = await s.ev(`const q=(k)=>r.querySelector('#ag-planedit [data-tool="'+k+'"] svg')?.outerHTML || ''; return { move: q('select'), sensor: q('sensor'), rect: q('rect'), poly: q('poly') }`);
  const btn = (icon, label, on = false, cls = "") => `<button role="tab" class="${on ? "on" : ""} ${cls}">${icon}<span>${label}</span></button>`;
  const rbtn = (icon, label, on = false, cls = "") => `<button class="ag-iconbtn ${on ? "on" : ""} ${cls}">${icon}<span>${label}</span></button>`;
  const phone = {
    a: () => `<div class="mk-a"><span class="mk-cap">Bearbeiten</span><span class="mk-cap">Platzieren</span><span class="mk-cap">Zeichnen</span>
      <div class="ag-seg small ag-pl-stack" data-seg="mk-a">${btn(icons.move, "Verschieben", true)}${btn(icons.sensor, "Sensor", false, "mk-sep")}${btn(icons.rect, "Rechteck", false, "mk-sep")}${btn(icons.poly, "Vieleck")}</div></div>`,
    b: (draw) => `<div class="mk-b"><div class="ag-seg small ag-pl-stack" data-seg="mk-b">${btn(icons.move, "Verschieben", !draw)}${btn(icons.sensor, "Platzieren")}${btn(icons.poly, "Zeichnen", draw)}</div>
      ${draw ? `<div class="mk-sub"><span>Form</span><div class="ag-seg small" data-seg="mk-b2">${btn(icons.rect, "Rechteck", true)}${btn(icons.poly, "Vieleck")}</div></div>` : ""}</div>`,
    c: () => `<div class="mk-c"><div class="ag-seg small ag-pl-stack" data-seg="mk-c">${btn(icons.move, "Verschieben", true)}</div><button class="mk-add">${svg(PLUS)}<span>Hinzufügen</span></button></div>`,
  };
  const sheet = `<div class="mk-shade"></div><div class="mk-sheet"><h4>Hinzufügen</h4>
    <div class="mk-item"><span class="ag-oav on">${icons.sensor}</span><span><b>Sensor platzieren</b><small>Sensor aus der Liste wählen und auf den Plan tippen</small></span></div>
    <div class="mk-item"><span class="ag-oav on">${icons.rect}</span><span><b>Rechteck zeichnen</b><small>Zwei Ecken antippen</small></span></div>
    <div class="mk-item"><span class="ag-oav on">${icons.poly}</span><span><b>Vieleck zeichnen</b><small>Punkte antippen, den ersten zum Schliessen</small></span></div></div>`;
  const rail = {
    a: () => `<div class="mk-rcap">Bearbeiten</div>${rbtn(icons.move, "Verschieben", true)}<div class="mk-rsep"></div><div class="mk-rcap">Platzieren</div>${rbtn(icons.sensor, "Sensor")}<div class="mk-rsep"></div><div class="mk-rcap">Zeichnen</div>${rbtn(icons.rect, "Rechteck")}${rbtn(icons.poly, "Vieleck")}`,
    b: (draw) => `${rbtn(icons.move, "Verschieben", !draw)}${rbtn(icons.sensor, "Platzieren")}${rbtn(icons.poly, "Zeichnen", draw)}${draw ? `<div class="mk-rsub">${rbtn(icons.rect, "Rechteck", true)}${rbtn(icons.poly, "Vieleck")}</div>` : ""}`,
    c: () => `${rbtn(icons.move, "Verschieben", true)}<div class="mk-rsep"></div>${rbtn(svg(PLUS, 22), "Hinzufügen", false, "mk-radd")}`,
  };
  const shots = [["heute", null], ["a", "a"], ["b-verschieben", "b0"], ["b-zeichnen", "b1"], ["c", "c"], ["c-offen", "c1"]];
  for (const [name, v] of shots) {
    if (v) {
      const key = v[0];
      const html = mobile ? (key === "b" ? phone.b(v === "b1") : phone[key]()) : (key === "b" ? rail.b(v === "b1") : rail[key]());
      if (mobile) await s.ev(`const bar=r.querySelector('#ag-planedit .ag-pl-bar'); bar.innerHTML=${JSON.stringify(html)}; r.querySelectorAll('.mk-shade,.mk-sheet').forEach((x)=>x.remove()); ${v === "c1" ? `r.getElementById('ag-planedit').insertAdjacentHTML('beforeend', ${JSON.stringify(sheet)});` : ""} r.host._segSync?.(true); return 1`);
      else await s.ev(`const rail=r.querySelector('#ag-planedit .ag-pl-rail'); rail.innerHTML=${JSON.stringify(html)}; r.querySelectorAll('.mk-pop').forEach((x)=>x.remove());
        ${v === "c1" ? `const b=rail.querySelector('.mk-radd'); const d=r.getElementById('ag-planedit'); const rb=b.getBoundingClientRect(), db=d.getBoundingClientRect(); d.insertAdjacentHTML('beforeend', '<div class="mk-pop" style="left:'+(rb.right-db.left+10)+'px;top:'+(rb.top-db.top)+'px">'+${JSON.stringify(sheet.replace('<div class="mk-shade"></div><div class="mk-sheet">', "").replace(/<\/div>$/, ""))}+'</div>');` : ""} return 1`);
      await s.page.waitForTimeout(600);
    }
    const file = join(out, `${name}-${mobile ? "handy" : "computer"}.png`);
    if (mobile) await s.page.screenshot({ path: file });
    else {
      const b = await s.ev("const d=r.getElementById('ag-planedit').getBoundingClientRect(); return [d.left, d.top, d.width]");
      const o = await s.page.evaluate(() => { const f = document.getElementById("panel-frame").getBoundingClientRect(); return [f.left, f.top]; });
      await s.page.screenshot({ path: file, clip: { x: o[0] + b[0], y: o[1] + b[1], width: Math.min(b[2], 900), height: 560 } });
    }
  }
  console.log(mobile ? "Handy" : "Computer", s.errors);
  await s.ctx.close();
}
await browser.close();
server.close();
