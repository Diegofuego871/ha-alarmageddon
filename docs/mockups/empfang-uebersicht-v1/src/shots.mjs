// Mockups (kein Test): kleine Übersicht der überwachten Empfängergruppen in der Kachel "Empfangsprüfung" des Selbsttests
// (Wunsch des Nutzers, 2026-12-06: "eine kleine Übersicht mit den überwachten Gruppen, vor der Gruppe jeweils ein Ampel-Symbol, eventuell noch
// den Zeitstempel des letzten Signals. Es soll clean sein."). Gezeichnet im echten Panel des Nachbaus (echte Stile und Symbole), dunkles Theme,
// grüne Akzentfarbe, erfundene Gruppen. "Was prüft der Selbsttest?" steht schon zuoberst (Wunsch desselben Tages).
// Aufruf im Verzeichnis tests/panel: node ../../docs/mockups/empfang-uebersicht-v1/src/shots.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open, PORT } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = await startServer(PORT);
const browser = await launch();

const svg = (d, n = 18) => `<svg class="ag-ic" width="${n}" height="${n}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg>`;
const CHECK = "M21,7L9,19L3.5,13.5L4.91,12.09L9,16.17L19.59,5.59L21,7Z";
const ALERT = "M13,14H11V10H13M13,18H11V16H13M1,21H23L12,2L1,21Z";
const CHEV = "M8.59,16.58L13.17,12L8.59,7.41L10,6L16,12L10,18L8.59,16.58Z";

// Erfundene Gruppen: Zustand (ok, run, err, off), erreicht/Handys, letztes Signal
const OK = [
  ["ok", "Familie", "2/2", "21:57"],
  ["ok", "Eltern", "2/2", "21:40"],
  ["ok", "Ferienhaus", "1/1", "gestern 18:04"],
];
const MIXED = [
  ["ok", "Familie", "2/2", "21:57"],
  ["err", "Eltern", "1/2", "gestern 18:04"],
  ["run", "Ferienhaus", "0/1", "läuft seit 21:55"],
  ["off", "Nachbarn", "–", "nicht prüfbar"],
];
const HEAD = {
  ok: ["ok", CHECK, "Empfangsprüfung in Ordnung", "3 Gruppen · 5 Handys erreicht"],
  mixed: ["err", ALERT, "Empfangsprüfung: keine Bestätigung", "3 erreicht · 1 ausgefallen · 1 wird geprüft"],
};
const head = ([tone, icon, title, text]) => `<div class="mk-head"><span class="ag-mini ${tone}">${svg(icon)}</span><div class="ag-grow"><b>${title}</b><small class="ag-t2">${text}</small></div><button type="button" class="ag-cbtn" aria-label="Empfängergruppen anzeigen">${svg(CHEV, 16)}</button></div>`;
const hint = { ok: "Letztes Signal", err: "Letztes Signal", run: "", off: "" };

// A: Punkt in der Farbe der Ampel, Name, Handys, Zeit rechtsbündig in einer Zeile
const rowsA = (rows) => `<div class="mk-rows">${rows.map(([s, name, n, time]) => `<div class="mk-row"><i class="mk-dot ${s}"></i><span class="mk-name">${name}</span><span class="mk-n">${n}</span><span class="mk-time">${time}</span></div>`).join("")}</div>`;
// B: kleine Ampel (drei Lampen, nur die passende leuchtet), Name, darunter Signal und Handys
const light = (s) => `<i class="mk-light ${s}" aria-hidden="true"><b class="r"></b><b class="y"></b><b class="g"></b></i>`;
const rowsB = (rows) => `<div class="mk-rows">${rows.map(([s, name, n, time]) => `<div class="mk-row b">${light(s)}<span class="mk-tx"><span class="mk-name">${name}</span><small>${[hint[s] ? `${hint[s]} ${time}` : time, n !== "–" ? `${n} Handys` : ""].filter(Boolean).join(" · ")}</small></span></div>`).join("")}</div>`;
// C: Kacheln im Raster, Punkt und Name oben, Zeit darunter
const rowsC = (rows) => `<div class="mk-grid">${rows.map(([s, name, n, time]) => `<div class="mk-cell ${s}"><span class="mk-top"><i class="mk-dot ${s}"></i><b>${name}</b></span><small>${time}</small></div>`).join("")}</div>`;

const CSS = `
  .mk-tile { display: block !important; padding: 14px 16px !important; }
  .mk-head { display: flex; align-items: center; gap: 12px; }
  .mk-head .ag-grow { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .mk-rows { margin: 12px 0 0; border-top: 1px solid var(--ag-divider); }
  .mk-row { display: grid; grid-template-columns: 28px minmax(0, 1fr) auto auto; justify-items: start; align-items: center; gap: 12px; min-height: 38px; border-bottom: 1px solid var(--ag-divider); font-size: 14px; }
  .mk-row:last-child { border-bottom: 0; }
  .mk-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
  .mk-n { color: var(--ag-text2); font-variant-numeric: tabular-nums; font-size: 13px; }
  .mk-time { color: var(--ag-text2); font-variant-numeric: tabular-nums; font-size: 13px; min-width: 52px; text-align: right; white-space: nowrap; }
  .mk-row > .mk-dot, .mk-row > .mk-light { justify-self: center; }
  .mk-dot { display: block; width: 10px; height: 10px; border-radius: 50%; background: currentColor; box-shadow: 0 0 0 3px color-mix(in srgb, currentColor 22%, transparent); }
  .ok { --mk: var(--ag-success); } .err { --mk: var(--ag-error); } .run { --mk: var(--ag-warning, #f59e0b); } .off { --mk: var(--ag-text2); }
  .mk-dot.ok, .mk-dot.err, .mk-dot.run, .mk-dot.off { color: var(--mk); }
  .mk-dot.off { box-shadow: none; opacity: .55; }
  .mk-row.b { grid-template-columns: 28px minmax(0, 1fr); min-height: 46px; }
  .mk-tx { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .mk-tx small { color: var(--ag-text2); font-size: 12.5px; }
  .mk-light { display: flex; flex-direction: column; justify-content: space-between; align-items: center; width: 12px; height: 30px; padding: 3px 0; box-sizing: border-box; border-radius: 6px; background: color-mix(in srgb, var(--ag-text) 10%, transparent); }
  .mk-light b { width: 6px; height: 6px; border-radius: 50%; background: color-mix(in srgb, var(--ag-text) 22%, transparent); }
  .mk-light.err .r { background: var(--ag-error); box-shadow: 0 0 5px var(--ag-error); }
  .mk-light.run .y { background: var(--ag-warning, #f59e0b); box-shadow: 0 0 5px var(--ag-warning, #f59e0b); }
  .mk-light.ok .g { background: var(--ag-success); box-shadow: 0 0 5px var(--ag-success); }
  .mk-light.off { opacity: .55; }
  .mk-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(128px, 1fr)); gap: 8px; margin: 12px 0 0 40px; }
  .mk-cell { display: flex; flex-direction: column; gap: 4px; padding: 9px 11px; border: 1px solid var(--ag-divider); border-radius: 12px; background: color-mix(in srgb, var(--mk) 7%, transparent); }
  .mk-top { display: flex; align-items: center; gap: 9px; min-width: 0; }
  .mk-top b { font-weight: 500; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .mk-cell small { color: var(--ag-text2); font-size: 12.5px; padding-left: 19px; font-variant-numeric: tabular-nums; }
  :host([narrow]) .mk-grid { margin-left: 0; }
`;

const VARIANTS = [["heute", null], ["a", rowsA], ["b", rowsB], ["c", rowsC]];
for (const mobile of [true, false]) {
  const s = await open(browser, mobile ? { mobile: true, lang: "de", theme: "dark", query: "&groups=unused&dl=sample" } : { lang: "de", theme: "dark", query: "&groups=unused&dl=sample", size: { width: 1400, height: 950 } });
  await s.sim("window.__systems.forEach((x) => { x.accent = 'green'; }); return 1");
  await s.ev("r.host._fetch(); return 1");
  await s.page.waitForTimeout(600);
  await s.ev(`const st=document.createElement('style'); st.textContent=${JSON.stringify(CSS)}; r.appendChild(st); return 1`);
  await s.tap('[data-st="open"]');
  await s.waitFor("return r.getElementById('ag-selftest').open");
  for (const [key, rows] of VARIANTS) {
    for (const state of ["ok", "mixed"]) {
      if (!rows && state === "mixed") continue;
      if (!mobile && rows && state === "ok") continue; // am Computer nur der gemischte Stand
      const html = rows ? `<div class="ag-card ag-st-ok ag-st-dl ag-st-tap mk-tile" data-st="dl-open" role="button" tabindex="0">${head(HEAD[state])}${rows(state === "ok" ? OK : MIXED)}</div>` : null;
      await s.ev(`const st=r.host.selftest; if (!st._orig) st._orig = st._deliveryTile; st._deliveryTile = ${html ? `() => ${JSON.stringify(html)}` : "st._orig"}; st.render(); return 1`);
      await s.page.waitForTimeout(300);
      const name = rows ? `${key}-${state}-${mobile ? "handy" : "computer"}.png` : `heute-${mobile ? "handy" : "computer"}.png`;
      if (mobile) await s.page.screenshot({ path: join(out, name) });
      else {
        const b = await s.ev("const d=r.getElementById('ag-selftest').getBoundingClientRect(); return [d.left, d.top, d.width, d.height]");
        const o = await s.page.evaluate(() => { const f = document.getElementById("panel-frame").getBoundingClientRect(); return [f.left, f.top]; });
        await s.page.screenshot({ path: join(out, name), clip: { x: o[0] + b[0], y: o[1] + b[1], width: b[2], height: b[3] } });
      }
    }
  }
  console.log(mobile ? "Handy" : "Computer", s.errors);
  await s.ctx.close();
}
await browser.close();
server.close();
