// Mockups (kein Test): Grafik der Vorfall-Karte unter Protokoll › Überwachung (Wunsch des Nutzers, 2026-12-05): klare Zeitachse,
// deutlicher Grenzwert, Zeitraum zum Umschalten (Vorfall, 1 Std., 3 Std., 24 Std., 7 Tage) für den Vergleich mit dem üblichen Verlauf.
// Die Vorschläge werden in die echte Karte des Nachbaus gezeichnet (echte Stile), nur erfundene Daten.
// Aufruf im Verzeichnis tests/panel: node ../../docs/mockups/vorfall-grafik-v1/src/shots.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open, PORT } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = await startServer(PORT);
const browser = await launch();

const STYLE = `
  .mk-ch { margin-bottom: 14px; }
  .mk-ch-top { display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; margin-bottom:8px; }
  .mk-ch-t { font-size:13px; font-weight:600; }
  .mk-seg { display:inline-flex; padding:3px; border-radius:999px; background:color-mix(in srgb, var(--ag-text2) 14%, transparent); }
  .mk-seg button { border:0; background:none; color:var(--ag-text2); font:inherit; font-size:12.5px; height:28px; padding:0 11px; border-radius:999px; white-space:nowrap; }
  .mk-seg button.on { background:var(--ag-card); color:var(--ag-primary); font-weight:600; box-shadow:0 1px 3px rgba(0,0,0,.35); }
  :host([narrow]) .mk-ch-top { flex-direction:column; align-items:stretch; }
  :host([narrow]) .mk-seg { display:flex; } :host([narrow]) .mk-seg button { flex:1; padding:0 4px; }
  .mk-plot { position:relative; border-radius:12px; background:color-mix(in srgb, var(--ag-text2) 7%, transparent); overflow:hidden; }
  .mk-plot svg { display:block; width:100%; }
  .mk-plot .lab { position:absolute; font-size:11px; color:var(--ag-text2); line-height:1; white-space:nowrap; font-variant-numeric:tabular-nums; }
  .mk-plot .lab.y { left:6px; transform:translateY(-50%); }
  .mk-plot .lab.x { bottom:5px; transform:translateX(-50%); }
  .mk-plot .lab.x.first { transform:none; } .mk-plot .lab.x.last { transform:translateX(-100%); }
  .mk-plot .lim { position:absolute; right:8px; transform:translateY(-50%); padding:3px 8px; border-radius:999px; font-size:11.5px; font-weight:600; line-height:1; color:#fff; background:var(--ag-error); white-space:nowrap; }
  .mk-plot .flag { position:absolute; top:6px; padding:3px 7px; border-radius:7px; font-size:11px; font-weight:600; line-height:1; color:var(--ag-warning-text); background:color-mix(in srgb, var(--ag-warning) 26%, var(--ag-card)); white-space:nowrap; }
  .mk-grid { stroke:color-mix(in srgb, var(--ag-text2) 22%, transparent); stroke-width:1; vector-effect:non-scaling-stroke; }
  .mk-zone { fill:color-mix(in srgb, var(--ag-error) 9%, transparent); }
  .mk-band { fill:color-mix(in srgb, var(--ag-warning) 15%, transparent); } .mk-band.old { fill:color-mix(in srgb, var(--ag-warning) 15%, transparent); }
  .mk-limit { stroke:var(--ag-error); stroke-width:1.8; stroke-dasharray:7 5; vector-effect:non-scaling-stroke; }
  .mk-line { fill:none; stroke-width:2.2; vector-effect:non-scaling-stroke; stroke-linejoin:round; }
  .mk-line.ok { stroke:color-mix(in srgb, var(--ag-text) 62%, transparent); } .mk-line.out { stroke:var(--ag-warning); stroke-width:2.6; }
  .mk-edge { stroke:var(--ag-warning); stroke-width:1.5; vector-effect:non-scaling-stroke; }
  .mk-legend { display:flex; flex-wrap:wrap; gap:6px 14px; margin-top:8px; font-size:12px; color:var(--ag-text2); }
  .mk-legend span { display:inline-flex; align-items:center; gap:6px; }
  .mk-legend i { display:inline-block; width:18px; height:0; border-top:2.4px solid color-mix(in srgb, var(--ag-text) 62%, transparent); }
  .mk-legend i.out { border-color:var(--ag-warning); } .mk-legend i.limit { border-top:2px dashed var(--ag-error); }
  .mk-legend i.band { height:11px; border:0; border-radius:3px; background:color-mix(in srgb, var(--ag-warning) 30%, transparent); }
  .mk-sub { font-size:12px; color:var(--ag-text2); margin:12px 0 6px; font-weight:600; }
`;

// Läuft im Panel. A = { style, variant: "A" | "B", range: "inc" | 1 | 3 | 24 | 168 }
const DRAW = `
  if (!r.getElementById('mk-style')) { const st = document.createElement('style'); st.id = 'mk-style'; st.textContent = arg.style; r.appendChild(st); }
  const card = r.querySelector('.ag-log-pane[data-pane="watch"] .ag-wt.open');
  const NOW = new Date(); NOW.setSeconds(0, 0);
  const now = NOW.getTime(), MIN = 60e3, H = 3600e3;
  const LIMIT = 8, START = now - 40 * MIN;
  // Erfundener Verlauf: der Kühlschrank pendelt zwischen 4,5 und 6,5 °C; in einem Vorfall steigt er über die Grenze
  const INC = [[START, now + 1, 11.2], [now - 20.6 * H, now - 20.1 * H, 9.4], [now - 3.4 * 24 * H, now - 3.4 * 24 * H + 55 * MIN, 10.1]];
  const temp = (t) => {
    const h = t / H;
    let v = 5.5 + 0.35 * Math.sin((h * 2 * Math.PI) / 24 + 1) + 0.75 * Math.sin((h * 2 * Math.PI) / 0.72) + 0.12 * Math.sin(h * 9.1);
    for (const [a, b, peak] of INC) {
      if (t >= a - 4 * MIN && t <= b) v = Math.max(v, Math.min(peak, 6.4 + ((t - (a - 4 * MIN)) / (9 * MIN)) * (peak - 6.4)) - 0.25 * Math.abs(Math.sin(h * 40)));
      else if (t > b && t < b + 25 * MIN) v = Math.max(v, peak - ((t - b) / (25 * MIN)) * (peak - 5.5));
    }
    return Math.round(v * 10) / 10;
  };
  const fmt = (t, range) => { const d = new Date(t); return range === 168 ? d.toLocaleDateString('de-CH', { weekday: 'short' }).replace('.', '') + ' ' + d.getDate() + '.' : d.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' }); };
  const chart = (range, height) => {
    const t1 = now, t0 = range === 'inc' ? START - 8 * MIN : now - range * H;
    const step = range === 'inc' || range === 1 ? MIN : range === 3 ? 2 * MIN : range === 24 ? 6 * MIN : 30 * MIN;
    const pts = [];
    for (let t = t0; t <= t1; t += step) pts.push([t, temp(t)]);
    let lo = Math.min(LIMIT, ...pts.map((p) => p[1])), hi = Math.max(LIMIT, ...pts.map((p) => p[1]));
    lo = Math.floor(lo - 0.6); hi = Math.ceil(hi + 0.6);
    const W = 600, Hh = height, L = 46, R = 8, T = 26, B = 24;
    const x = (t) => L + ((t - t0) / (t1 - t0)) * (W - L - R);
    const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (Hh - T - B);
    const pctX = (t) => (x(t) / W) * 100, pctY = (v) => (y(v) / Hh) * 100;
    let d = 'M' + x(pts[0][0]).toFixed(1) + ',' + y(pts[0][1]).toFixed(1);
    for (let i = 1; i < pts.length; i++) d += 'H' + x(pts[i][0]).toFixed(1) + 'V' + y(pts[i][1]).toFixed(1);
    const ticksY = []; const stepY = hi - lo > 6 ? 2 : 1;
    for (let v = Math.ceil(lo / stepY) * stepY; v <= hi; v += stepY) if (Math.abs(v - LIMIT) > 0.01) ticksY.push(v);
    // Beschriftung der Zeitachse an runden Zeiten (Ortszeit): je Zeitraum ein fester Schritt, auf dem Handy weniger
    const narrow = r.host.hasAttribute('narrow');
    const stepX = range === 'inc' ? 10 * MIN : range === 1 ? 15 * MIN : range === 3 ? (narrow ? 60 : 30) * MIN : range === 24 ? (narrow ? 6 : 3) * H : 24 * H;
    const off = new Date(t0).getTimezoneOffset() * MIN;
    const ticksX = [];
    for (let t = Math.ceil((t0 - off) / stepX) * stepX + off; t <= t1; t += stepX) if (pctX(t) > (L / W) * 100 + 4 && pctX(t) < 96) ticksX.push(t);
    const bands = INC.filter(([a, b]) => b > t0).map(([a, b], i) => '<rect class="mk-band ' + (i ? 'old' : '') + '" x="' + x(Math.max(a, t0)).toFixed(1) + '" y="' + T + '" width="' + Math.max(2.5, x(Math.min(b, t1)) - x(Math.max(a, t0))).toFixed(1) + '" height="' + (Hh - T - B) + '"/>'
      + (i === 0 ? '<line class="mk-edge" x1="' + x(a).toFixed(1) + '" x2="' + x(a).toFixed(1) + '" y1="' + T + '" y2="' + (Hh - B) + '"/>' : '')).join('');
    const id = 'c' + Math.random().toString(36).slice(2, 8);
    const svg = '<svg viewBox="0 0 ' + W + ' ' + Hh + '" preserveAspectRatio="none" style="height:' + Hh + 'px" role="img" aria-label="Verlauf der Temperatur mit Grenze und Vorfall">'
      + '<defs><clipPath id="' + id + 'a"><rect x="0" y="0" width="' + W + '" height="' + y(LIMIT).toFixed(1) + '"/></clipPath><clipPath id="' + id + 'b"><rect x="0" y="' + y(LIMIT).toFixed(1) + '" width="' + W + '" height="' + Hh + '"/></clipPath></defs>'
      + '<rect class="mk-zone" x="' + L + '" y="' + T + '" width="' + (W - L - R) + '" height="' + (y(LIMIT) - T).toFixed(1) + '"/>' + bands
      + ticksY.map((v) => '<line class="mk-grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/>').join('')
      + ticksX.map((t) => '<line class="mk-grid" x1="' + x(t).toFixed(1) + '" x2="' + x(t).toFixed(1) + '" y1="' + (Hh - B) + '" y2="' + (Hh - B + 5) + '"/>').join('')
      + '<line class="mk-limit" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(LIMIT).toFixed(1) + '" y2="' + y(LIMIT).toFixed(1) + '"/>'
      + '<path class="mk-line ok" clip-path="url(#' + id + 'b)" d="' + d + '"/><path class="mk-line out" clip-path="url(#' + id + 'a)" d="' + d + '"/></svg>';
    const labels = ticksY.map((v) => '<span class="lab y" style="top:' + pctY(v).toFixed(2) + '%">' + v + ' °C</span>').join('')
      + '<span class="lab y" style="top:' + pctY(LIMIT).toFixed(2) + '%;color:var(--ag-error);font-weight:600">' + LIMIT + ' °C</span>'
      + ticksX.map((t) => '<span class="lab x" style="left:' + pctX(t).toFixed(2) + '%">' + fmt(t, range) + '</span>').join('')
      + '<span class="lim" style="top:' + pctY(LIMIT).toFixed(2) + '%">Grenze: über ' + LIMIT + ' °C</span>'
      + '<span class="flag" style="' + (pctX(START) > 55 ? 'right:8px' : 'left:' + (pctX(START) + 1).toFixed(2) + '%') + '">Vorfall seit ' + fmt(START, 1) + '</span>';
    return '<div class="mk-plot">' + svg + labels + '</div>';
  };
  const seg = (cur, items) => '<div class="mk-seg" role="tablist">' + items.map(([key, label]) => '<button role="tab" class="' + (key === cur ? 'on' : '') + '">' + label + '</button>').join('') + '</div>';
  const legend = '<div class="mk-legend"><span><i></i>Temperatur</span><span><i class="out"></i>über der Grenze</span><span><i class="limit"></i>Grenze</span><span><i class="band"></i>Vorfall</span></div>';
  const RANGES = [[1, '1 Std.'], [3, '3 Std.'], [24, '24 Std.'], [168, '7 Tage']];
  let html;
  if (arg.variant === 'A') {
    html = '<div class="mk-ch-top"><span class="mk-ch-t">Verlauf</span>' + seg(arg.range, [['inc', 'Vorfall'], ...RANGES]) + '</div>' + chart(arg.range, 200) + legend;
  } else {
    html = '<div class="mk-ch-top"><span class="mk-ch-t">Vorfall</span></div>' + chart('inc', 150)
      + '<div class="mk-ch-top" style="margin-top:14px"><span class="mk-ch-t">Zum Vergleich</span>' + seg(arg.range, RANGES) + '</div>' + chart(arg.range, 130) + legend;
  }
  let box = card.querySelector('.mk-ch');
  if (!box) { box = document.createElement('div'); box.className = 'mk-ch'; card.querySelector('.ag-wt-chart').replaceWith(box); }
  box.innerHTML = html;
  box.scrollIntoView({ block: 'center' });
  return 1;`;

for (const mobile of [true, false]) {
  const tag = mobile ? "handy" : "computer";
  const s = await open(browser, { mobile, lang: "de", theme: "dark", query: "&watch=sample&monitor=1", context: { deviceScaleFactor: 2 }, ...(mobile ? {} : { size: { width: 1100, height: 900 } }) });
  await s.page.waitForTimeout(500);
  await s.tap('[data-tab="log"]');
  await s.page.waitForTimeout(300);
  await s.tap('[data-log="pane"][data-pane="watch"]');
  await s.waitFor("return !!r.querySelector('.ag-log-pane[data-pane=\"watch\"] .ag-wt')");
  // Nur die Grafik (mit Reitern und Legende): die Karte ist höher als das Handy, die feste Fusszeile läge sonst darüber
  const part = async (sel) => (await (s.frame || s.page).evaluateHandle((q) => { const e = document.querySelector("alarmageddon-panel").shadowRoot.querySelector(`.ag-log-pane[data-pane="watch"] .ag-wt.open ${q}`); e.scrollIntoView({ block: "center" }); return e; }, sel)).asElement();
  await s.ev("r.querySelector('.ag-log-pane[data-pane=\"watch\"] .ag-wt [data-log=\"wt-toggle\"]').click(); return 1");
  await s.waitFor("return !!r.querySelector('.ag-log-pane[data-pane=\"watch\"] .ag-wt.open .ag-wt-chart')");
  // Heute (zum Vergleich)
  await s.page.waitForTimeout(300);
  await (await part(".ag-wt-chart")).screenshot({ path: join(out, `0-heute-${tag}.png`) });
  for (const [variant, range, name] of [["A", "inc", "a-vorfall"], ["A", 24, "a-24-std"], ["A", 168, "a-7-tage"], ["B", 24, "b-zwei-grafiken"]]) {
    if (!mobile && name === "a-7-tage") continue;
    await s.ev(DRAW, { style: STYLE, variant, range });
    await s.page.waitForTimeout(300);
    await (await part(".mk-ch")).screenshot({ path: join(out, `${name}-${tag}.png`) });
  }
  await s.page.close();
}
await browser.close();
server.close?.();
process.exit(0);
