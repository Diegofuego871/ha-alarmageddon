// Baut index.html: Vorschläge für den Regler der Lautstärke (und jeden anderen Regler im Editor der Aktionen und der Meldungen).
// Aufruf: node docs/mockups/lautstaerke-regler-v1/src/build.mjs; danach render.mjs für die Bilder. Nur erfundene Daten.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const VOL = {
  off: "M12,4L9.91,6.09L12,8.18M4.27,3L3,4.27L7.73,9H3V15H7L12,20V13.27L16.25,17.53C15.58,18.04 14.83,18.46 14,18.7V20.77C15.38,20.45 16.63,19.82 17.68,18.96L19.73,21L21,19.73L12,10.73M19,12C19,12.94 18.8,13.82 18.46,14.64L19.97,16.15C20.62,14.91 21,13.5 21,12C21,7.72 18,4.14 14,3.23V5.29C16.89,6.15 19,8.83 19,12M16.5,12C16.5,10.23 15.5,8.71 14,7.97V10.18L16.45,12.63C16.5,12.43 16.5,12.21 16.5,12Z",
  low: "M7,9V15H11L16,20V4L11,9H7Z",
  mid: "M5,9V15H9L14,20V4L9,9M18.5,12C18.5,10.23 17.5,8.71 16,7.97V16C17.5,15.29 18.5,13.76 18.5,12Z",
  high: "M14,3.23V5.29C16.89,6.15 19,8.83 19,12C19,15.17 16.89,17.84 14,18.7V20.77C18,19.86 21,16.28 21,12C21,7.72 18,4.14 14,3.23M16.5,12C16.5,10.23 15.5,8.71 14,7.97V16C15.5,15.29 16.5,13.76 16.5,12M3,9V15H7L12,20V4L7,9H3Z",
};
const ic = (k, s = 20) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}"><path fill="currentColor" d="${VOL[k]}"/></svg>`;
const level = (v) => (v === 0 ? "off" : v < 34 ? "low" : v < 67 ? "mid" : "high");

// Heute: der Regler des Browsers
const now = (v) => `<div class="row now"><div class="lbl"><span>Lautstärke</span><b>${v} %</b></div><div class="n-track"><i style="width:${v}%"></i><u style="left:${v}%"></u></div></div>`;
// A: breite Spur mit Füllung, Symbol und Wert in der Spur (wie die Regler von Home Assistant und iOS)
const a = (v) => `<div class="row a"><div class="lbl"><span>Lautstärke</span></div><div class="a-track ${v === 0 ? "zero" : ""}"><i style="width:max(44px, ${v}%)"></i><span class="a-ic">${ic(level(v), 20)}</span><b class="a-val ${v > 82 ? "in" : ""}">${v === 0 ? "Stumm" : `${v} %`}</b></div></div>`;
// B: schlanke Spur mit Füllung, grosser Griff, leise und laut als Symbole an den Enden, Wert als Pille
const b = (v) => `<div class="row b"><div class="lbl"><span>Lautstärke</span><b class="pill">${v === 0 ? "Stumm" : `${v} %`}</b></div><div class="b-line"><span class="b-end">${ic(v === 0 ? "off" : "low", 18)}</span><div class="b-track"><i style="width:${v}%"></i><u style="left:${v}%"></u></div><span class="b-end">${ic("high", 18)}</span></div></div>`;
// C: Pegel aus 20 Stufen (je 5 %), die Balken wachsen wie ein Lautstärke-Keil
const c = (v) => `<div class="row c"><div class="lbl"><span>Lautstärke</span><b>${v === 0 ? "Stumm" : `${v} %`}</b></div><div class="c-line"><span class="b-end">${ic(level(v), 18)}</span><div class="c-bars">${Array.from({ length: 20 }, (_, i) => `<i class="${(i + 1) * 5 <= v ? "on" : ""}" style="height:${8 + i * 1.3}px"></i>`).join("")}</div></div></div>`;
// D: wie A, dazu Minus und Plus für genaue Schritte von 5 % (am Handy leichter als Ziehen)
const d = (v) => `<div class="row d"><div class="lbl"><span>Lautstärke</span></div><div class="d-line"><button class="step">−</button><div class="a-track ${v === 0 ? "zero" : ""}"><i style="width:max(44px, ${v}%)"></i><span class="a-ic">${ic(level(v), 20)}</span><b class="a-val ${v > 60 ? "in" : ""}">${v === 0 ? "Stumm" : `${v} %`}</b></div><button class="step">+</button></div></div>`;

// E (Wunsch des Nutzers nach v1): wie A, rechts daneben ein Zahlfeld für den genauen Wert; der Wert steht darum nicht mehr in der Spur
const e = (v) => `<div class="row e"><div class="lbl"><span>Lautstärke</span></div><div class="d-line"><div class="a-track ${v === 0 ? "zero" : ""}"><i style="width:max(44px, ${v}%)"></i><span class="a-ic">${ic(level(v), 20)}</span></div><span class="num"><input value="${v}" readonly><span>%</span></span></div></div>`;

const VARIANTS = [
  ["Heute", "Regler des Browsers: dünne Spur, kleiner Griff, Wert als Text rechts oben.", now],
  ["A · Breite Spur mit Füllung (Empfehlung)", "32 px hoch, die Füllung in der Akzentfarbe, Symbol des Lautsprechers folgt dem Pegel (stumm, leise, mittel, laut), der Wert steht in der Spur. Die ganze Fläche lässt sich ziehen.", a],
  ["B · Schlanke Spur mit grossem Griff", "Spur 6 px mit Füllung, Griff 24 px, leise und laut als Symbole an den Enden, der Wert als Pille.", b],
  ["C · Pegel in Stufen", "20 Balken (je 5 %), die nach rechts wachsen. Zeigt die Schritte, braucht aber mehr Höhe und ist am Handy schmal zu treffen.", c],
  ["E · Wie A, mit Zahlfeld rechts (gewählt)", "Die breite Spur zum Ziehen, rechts daneben ein Zahlfeld für den genauen Wert (0 bis 100). Beide zeigen immer denselben Wert; in der Spur steht nur noch das Symbol.", e],
  ["D · Wie A, mit Minus und Plus", "Die breite Spur, dazu zwei Knöpfe für genaue Schritte von 5 %.", d],
];
const LEVELS = [0, 35, 70, 100];
const block = (width, title) => `<div class="size"><h3>${title}</h3><div class="grid">${VARIANTS.map(([name, text, fn]) => `<div class="var"><div class="vh"><b>${name}</b><small>${text}</small></div><div class="card" style="width:${width}px">${LEVELS.map(fn).join("")}</div></div>`).join("")}</div></div>`;
const section = (theme) => `<section class="theme ${theme}" id="${theme}"><h2>Regler der Lautstärke · ${theme === "dark" ? "dunkles Theme" : "helles Theme"}</h2>${block(520, "Computer (Karte im Editor, Regler halbe Breite)")}${block(326, "Handy (390 px)")}</section>`;

const css = `
*{box-sizing:border-box} body{margin:0;font:14px/1.4 Roboto,"Segoe UI",system-ui,sans-serif}
.theme{padding:22px 26px 30px;width:1240px}
.dark{--bg:#111;--card:#1c1c1c;--text:#e6e6e6;--text2:#a6a6a6;--div:#3a3a3a;--pri:#5fa772;--track:#2e2e2e;--on:#fff;background:var(--bg);color:var(--text)}
.light{--bg:#f3f4f6;--card:#fff;--text:#1f2328;--text2:#62676d;--div:#dcdfe3;--pri:#2e8b57;--track:#e7e9ec;--on:#fff;background:var(--bg);color:var(--text)}
h2{margin:0 0 6px;font-size:19px} h3{margin:18px 0 10px;font-size:13px;font-weight:500;color:var(--text2);text-transform:none}
.grid{display:flex;flex-direction:column;gap:14px}
.var{display:flex;gap:22px;align-items:flex-start}
.vh{width:300px;flex:none;padding-top:4px} .vh b{display:block;font-size:14px} .vh small{display:block;color:var(--text2);font-size:12.5px;margin-top:3px}
.card{background:var(--card);border:1px solid var(--div);border-radius:18px;padding:16px 18px;display:grid;grid-template-columns:1fr 1fr;gap:18px 22px}
.size:last-child .card{grid-template-columns:1fr}
.lbl{display:flex;justify-content:space-between;align-items:center;font-size:13px;color:var(--text2);margin-bottom:8px;min-height:20px}
.lbl b{color:var(--text);font-weight:500;font-variant-numeric:tabular-nums}
/* Heute */
.n-track{position:relative;height:4px;border-radius:2px;background:var(--track);margin:8px 0 8px}
.n-track i{position:absolute;left:0;top:0;bottom:0;border-radius:2px;background:var(--pri)}
.n-track u{position:absolute;top:50%;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;background:var(--pri)}
/* A */
.a-track{position:relative;height:32px;border-radius:10px;background:var(--track);overflow:hidden;flex:1;min-width:0}
.a-track i{position:absolute;left:0;top:0;bottom:0;background:var(--pri);border-radius:10px}
.a-track.zero i{background:color-mix(in srgb,var(--text2) 45%,var(--track))}
.a-ic{position:absolute;left:12px;top:50%;transform:translateY(-50%);color:var(--on);display:flex}
.a-val{position:absolute;right:12px;top:50%;transform:translateY(-50%);font-weight:600;font-size:13px;font-variant-numeric:tabular-nums;color:var(--text)}
.a-val.in{color:var(--on)}
/* B */
.pill{background:color-mix(in srgb,var(--pri) 18%,transparent);color:var(--pri)!important;border-radius:999px;padding:1px 9px;font-size:12.5px}
.b-line,.c-line,.d-line{display:flex;align-items:center;gap:10px}
.b-end{color:var(--text2);display:flex;flex:none}
.b-track{position:relative;flex:1;height:6px;border-radius:3px;background:var(--track);margin:11px 0}
.b-track i{position:absolute;left:0;top:0;bottom:0;border-radius:3px;background:var(--pri)}
.b-track u{position:absolute;top:50%;width:24px;height:24px;margin:-12px 0 0 -12px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.45),0 0 0 1px rgba(0,0,0,.08)}
/* C */
.c-bars{flex:1;display:flex;align-items:flex-end;gap:3px;height:34px}
.c-bars i{flex:1;border-radius:2px;background:var(--track)} .c-bars i.on{background:var(--pri)}
/* E */
.num{display:flex;align-items:center;gap:6px;flex:none;color:var(--text2);font-size:13px}
.num input{width:64px;height:32px;border-radius:10px;border:1px solid var(--div);background:color-mix(in srgb,var(--text) 5%,var(--card));color:var(--text);font:inherit;font-size:15px;font-weight:500;text-align:center;font-variant-numeric:tabular-nums}
/* D */
.step{width:32px;height:32px;flex:none;border-radius:50%;border:1px solid var(--div);background:transparent;color:var(--text);font-size:20px;line-height:1;font-weight:500}
`;
writeFileSync(join(here, "index.html"), `<!doctype html><html lang="de"><meta charset="utf-8"><title>Regler der Lautstärke</title><style>${css}</style><body>${section("dark")}${section("light")}</body></html>`);
