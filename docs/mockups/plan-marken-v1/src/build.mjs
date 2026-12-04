// Baut index.html aus den echten Symbolen des Panels (panel/common.js), damit die Vorschau genau die Pfade zeigt, die der Plan nutzt.
// Aufruf: node docs/mockups/plan-marken-v1/src/build.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const common = readFileSync(join(here, "../../../../custom_components/alarmageddon/panel/common.js"), "utf8");
const P = {};
for (const m of common.matchAll(/^ {2}(\w+): "([^"]+)",?$/gm)) P[m[1]] ??= m[2];
const svg = (name, size) => `<svg class="ic" viewBox="0 0 24 24" width="${size}" height="${size}"><path d="${P[name]}"/></svg>`;

// Eigene Glyphen der Varianten (nur Vorschlag): gefüllte Batterie liegend und stehend, Pegel als Lücke
const BAT_H = `<svg viewBox="0 0 16 10" width="12" height="8"><path d="M1.5,0h11a1.5,1.5 0 0 1 1.5,1.5v7a1.5,1.5 0 0 1 -1.5,1.5h-11a1.5,1.5 0 0 1 -1.5,-1.5v-7a1.5,1.5 0 0 1 1.5,-1.5zM2,2v6h3v-6z" fill-rule="evenodd" fill="currentColor"/><rect x="14.5" y="3" width="1.5" height="4" rx=".6" fill="currentColor"/></svg>`;
const BAT_V = `<svg viewBox="0 0 10 16" width="7" height="11"><rect x="3" y="0" width="4" height="1.6" rx=".6" fill="currentColor"/><path d="M1.5,1.5h7a1.5,1.5 0 0 1 1.5,1.5v11.5a1.5,1.5 0 0 1 -1.5,1.5h-7a1.5,1.5 0 0 1 -1.5,-1.5v-11.5a1.5,1.5 0 0 1 1.5,-1.5zM2,3.5v8h6v-8z" fill-rule="evenodd" fill="currentColor"/></svg>`;
const BAT_STICK = `<svg viewBox="0 0 18 11" width="18" height="11"><path d="M2,.5h11.5a1.5,1.5 0 0 1 1.5,1.5v7a1.5,1.5 0 0 1 -1.5,1.5h-11.5a1.5,1.5 0 0 1 -1.5,-1.5v-7a1.5,1.5 0 0 1 1.5,-1.5z" fill="var(--warn)" stroke="var(--card)" stroke-width="1.4"/><rect x="15.2" y="3.4" width="2.2" height="4.2" rx=".8" fill="var(--warn)" stroke="var(--card)" stroke-width="1.2"/><rect x="2.6" y="2.6" width="3" height="5.8" rx=".6" fill="#fff"/></svg>`;

const BADGE = {
  now: `<span class="bat now">${svg("battery", 10)}</span>`,
  a: `<span class="bat a">${BAT_H}</span>`,
  b: `<span class="bat b">${BAT_V}</span>`,
  c: `<span class="bat c">${BAT_STICK}</span>`,
};
const FLT = `<span class="flt">!</span>`;

const mark = (icon, cls = "", badge = "") => `<span class="mk ${cls}">${svg(icon, 18)}${badge}</span>`;
const val = (text, cls = "", badge = "") => `<span class="mk val ${cls}"><b>${text}</b>${badge}</span>`;

// Eine Zeile je Variante: Symbol und Messwert, je im Normalzustand, offen, Regel ausgelöst; daneben zum Vergleich die Störung
const row = (key) => `
  <div class="cell">${mark("door", "", BADGE[key])}</div>
  <div class="cell">${mark("motion", "warn", BADGE[key])}</div>
  <div class="cell">${val("4,9 °C", "", BADGE[key])}</div>
  <div class="cell">${val("48 %", "rule", BADGE[key])}</div>
  <div class="cell">${val("21,3 °C", "", BADGE[key])}</div>
  <div class="cell ref">${mark("offline", "gone", FLT)}</div>`;

const VARIANTS = [
  ["now", "Heute", "Kreis 15 px, Umriss-Batterie (stehend) 9 px. Der Umriss ist bei dieser Grösse kaum lesbar, wirkt wie ein Fleck."],
  ["a", "A · Kapsel mit liegender Batterie", "Orange Kapsel 20 × 14 px, darin eine gefüllte liegende Batterie mit fast leerem Pegel. Andere Form als das runde \"!\" der Störung (auch ohne Farbe unterscheidbar)."],
  ["b", "B · Kreis wie die Störung, gefüllte Batterie", "Gleich gross wie das \"!\" (16 px), darin eine gefüllte stehende Batterie. Einheitlich mit der Störung, aber schmal."],
  ["c", "C · Batterie als Aufkleber", "Keine Fläche dahinter: die liegende Batterie selbst ist orange, mit Rand in der Kartenfarbe, Pegel weiss."],
];

const sizes = [["Computer", ""], ["Handy", "narrow"]];
const section = (theme) => `
<section class="theme ${theme}">
  <h2>${theme === "dark" ? "Dunkles Theme" : "Helles Theme"}</h2>
  ${sizes.map(([label, cls]) => `
  <h3>${label}</h3>
  <div class="grid ${cls}">
    <div class="hd"></div><div class="hd">Tür</div><div class="hd">Bewegung</div><div class="hd">Messwert</div><div class="hd">Regel ausgelöst</div><div class="hd">anderer Messwert</div><div class="hd">Störung (heute)</div>
    ${VARIANTS.map(([k, t]) => `<div class="lbl">${t}</div>${row(k)}`).join("")}
  </div>`).join("")}
</section>`;

// Übersicht aller Symbole der Sensoren auf dem Plan, je Zustand (heutige Gestaltung, Batterie in Variante A)
const ICONS = [["door", "Tür, Öffnung"], ["window", "Fenster, Glasbruch"], ["garage", "Garagentor"], ["motion", "Bewegung, Anwesenheit"], ["smoke", "Rauch, Gas, CO"], ["fire", "Hitze"], ["water", "Wasser"], ["lockClosed", "Schloss"], ["alert", "Sabotage, Sicherheit"], ["sensor", "Vibration, Ton, andere"], ["offline", "nicht erreichbar"]];
const STATES = [["", "normal"], ["warn", "offen / Bewegung"], ["rule", "Regel ausgelöst"], ["alarm", "Alarm"], ["gone", "Störung"], ["orphan", "Sensor fehlt"]];
const icons = (theme) => `
<section class="theme ${theme}">
  <h2>Alle Symbole · ${theme === "dark" ? "dunkel" : "hell"}</h2>
  <div class="grid icons" style="grid-template-columns: 170px repeat(${STATES.length}, 1fr)">
    <div class="hd"></div>${STATES.map(([, t]) => `<div class="hd">${t}</div>`).join("")}
    ${ICONS.map(([i, t]) => `<div class="lbl">${t}</div>${STATES.map(([c]) => `<div class="cell">${mark(c === "gone" ? "offline" : i, c, c === "gone" ? FLT : "")}</div>`).join("")}`).join("")}
  </div>
</section>`;

const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Plan-Marken v1</title>
<style>
  body { margin: 0; font: 14px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background: #e9ecf1; color: #1f2328; }
  .wrap { padding: 24px; display: grid; gap: 24px; }
  h1 { margin: 0; font-size: 20px; }
  .note { max-width: 1100px; }
  .note li { margin: 3px 0; }
  .theme { border-radius: 18px; padding: 18px 22px 22px; background: var(--bg); color: var(--text);
    --plan: color-mix(in srgb, var(--text) 4%, var(--card)); }
  .theme.dark { --bg: #111; --card: #1c1c1c; --text: #e1e1e1; --text2: #9b9b9b; --text3: #6f6f6f; --warn: #ffa600; --err: #db4437; --motion: #1e88e5; }
  .theme.light { --bg: #f4f6f9; --card: #fff; --text: #1f2328; --text2: #6b7280; --text3: #a3a9b3; --warn: #ffa600; --err: #db4437; --motion: #1e88e5; }
  h2 { margin: 0 0 6px; font-size: 17px; } h3 { margin: 14px 0 6px; font-size: 14px; color: var(--text2); font-weight: 600; }
  .grid { display: grid; grid-template-columns: 250px repeat(6, 1fr); gap: 0; background: var(--plan); border-radius: 12px; overflow: hidden;
    background-image: linear-gradient(color-mix(in srgb, var(--text) 6%, transparent) 1px, transparent 1px), linear-gradient(90deg, color-mix(in srgb, var(--text) 6%, transparent) 1px, transparent 1px); background-size: 24px 24px; }
  .hd { padding: 8px 6px; font-size: 12px; color: var(--text2); text-align: center; background: var(--card); }
  .lbl { padding: 10px 12px; font-size: 13px; font-weight: 600; display: flex; align-items: center; background: color-mix(in srgb, var(--card) 85%, transparent); }
  .cell { height: 74px; display: grid; place-items: center; }
  .cell.ref { background: color-mix(in srgb, var(--card) 40%, transparent); }
  .ic { fill: currentColor; display: block; }
  .mk { position: relative; width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; box-sizing: border-box;
    background: color-mix(in srgb, var(--text) 7%, var(--card)); color: var(--text2); border: 2px solid var(--card); box-shadow: 0 2px 7px rgba(0,0,0,.3); }
  .mk.warn { background: color-mix(in srgb, var(--motion) 34%, var(--card)); color: color-mix(in srgb, var(--motion) 72%, var(--text)); border-color: var(--motion); box-shadow: 0 0 0 5px color-mix(in srgb, var(--motion) 28%, transparent), 0 2px 7px rgba(0,0,0,.3); }
  .mk.rule { background: color-mix(in srgb, var(--warn) 34%, var(--card)); color: color-mix(in srgb, var(--warn) 72%, var(--text)); border-color: var(--warn); box-shadow: 0 0 0 5px color-mix(in srgb, var(--warn) 28%, transparent), 0 2px 7px rgba(0,0,0,.3); }
  .mk.alarm { background: var(--err); color: #fff; border-color: #fff; box-shadow: 0 0 0 6px color-mix(in srgb, var(--err) 32%, transparent), 0 2px 7px rgba(0,0,0,.35); }
  .mk.orphan { border-style: dashed; border-color: var(--text3); color: var(--text3); }
  .mk.gone { border: 2px dashed var(--err); color: var(--err); }
  .mk.val { width: auto; min-width: 34px; height: 26px; padding: 0 8px; border-radius: 9px; }
  .mk.val b { font-size: 12px; font-weight: 600; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .narrow .mk { width: 26px; height: 26px; border-radius: 8px; } .narrow .mk .ic { width: 15px; height: 15px; }
  .narrow .mk.val { width: auto; min-width: 28px; height: 22px; padding: 0 6px; border-radius: 7px; } .narrow .mk.val b { font-size: 11px; }
  .narrow .cell { height: 62px; }
  .flt { position: absolute; top: -8px; right: -8px; min-width: 16px; height: 16px; border-radius: 50%; background: var(--err); color: #fff; display: grid; place-items: center; border: 1.5px solid var(--card); font-size: 11px; font-weight: 700; line-height: 1; box-sizing: border-box; }
  .bat { position: absolute; display: grid; place-items: center; box-sizing: border-box; color: #fff; }
  .bat svg { display: block; }
  .bat.now { top: -7px; right: -7px; width: 15px; height: 15px; border-radius: 50%; background: var(--warn); border: 1.5px solid var(--card); }
  .bat.now .ic { width: 9px; height: 9px; }
  .bat.a { top: -8px; right: -10px; width: 21px; height: 14px; border-radius: 7px; background: var(--warn); border: 1.5px solid var(--card); }
  .bat.b { top: -8px; right: -8px; width: 16px; height: 16px; border-radius: 50%; background: var(--warn); border: 1.5px solid var(--card); }
  .bat.c { top: -7px; right: -11px; }
</style></head><body><div class="wrap">
<h1>Plan: Marke "Batterie schwach" und alle Symbole (v1)</h1>
<div class="note"><ul>
${VARIANTS.map(([, t, d]) => `<li><b>${t}:</b> ${d}</li>`).join("\n")}
</ul></div>
${section("dark")}
${section("light")}
${icons("dark")}
${icons("light")}
</div></body></html>`;
writeFileSync(join(here, "index.html"), html);
console.log("ok");
