// Mockups (kein Test): "Räume erkennen" im Plan-Editor (Wunsch des Nutzers 2026-12-08: "beim Plan überall Räume vorzeichnen und durchnummerieren; im
// Nachgang Name anpassen und entscheiden, ob es eine Zone oder ein Bereich sein soll"). Gezeichnet im echten Panel des Nachbaus (?plan=sample, dunkles
// Theme, grüne Akzentfarbe, erfundene Daten). Die Formen der Vorschläge hat der Rechenkern der Machbarkeitsprüfung auf genau diesem Planbild gefunden
// (Kanten auf der Mitte der Wände); im Mockup sind sie fest eingetragen.
// Aufruf in tests/panel: node ../../docs/mockups/raeume-erkennen-v1/src/shots.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open, PORT } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = await startServer(PORT);
const browser = await launch();

// Ergebnis des Rechenkerns für das Erdgeschoss des Nachbaus (Planeinheiten, Breite 1000, Höhe 688; Innenwände bis zur Mitte, Aussenwände ganz) und je
// Vorschlag ein Punkt für die Nummer
const FOUND = [
  { pts: [[36, 36], [300, 36], [300, 360], [36, 360]], at: [170, 200] },
  { pts: [[300, 36], [560, 36], [560, 300], [300, 300]], at: [430, 170] },
  { pts: [[560, 36], [964, 36], [964, 460], [740, 460], [740, 300], [560, 300]], at: [760, 170] },
  { pts: [[36, 360], [300, 360], [300, 652], [36, 652]], at: [170, 504] },
  { pts: [[300, 300], [740, 300], [740, 460], [964, 460], [964, 652], [300, 652]], at: [520, 474] },
];
const OFF = 4; // Vorschlag 5 ist im Mockup abgewählt (Index)

const CSS = `
  .mk-sug { fill: color-mix(in srgb, var(--ag-primary) 16%, transparent); stroke: var(--ag-primary); stroke-width: 3; stroke-dasharray: 10 7; vector-effect: non-scaling-stroke; }
  .mk-sug.off { fill: none; stroke: color-mix(in srgb, var(--ag-text) 45%, transparent); }
  .mk-num { position: absolute; transform: translate(-50%, -50%); width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; z-index: 6;
    background: var(--ag-primary); color: #fff; font-weight: 700; font-size: 15px; box-shadow: 0 1px 4px rgba(0,0,0,.35); pointer-events: none; }
  .mk-num.off { background: var(--ag-card); color: var(--ag-text2); border: 2px dashed color-mix(in srgb, var(--ag-text) 45%, transparent); }
  .mk-badge { flex: none; width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; background: var(--ag-primary); color: #fff; font-weight: 700; font-size: 13px; }
  .mk-badge.off { background: var(--ag-divider); color: var(--ag-text2); }
  .mk-rows { display: flex; flex-direction: column; width: 100%; }
  .mk-rows .ag-pl-row { cursor: pointer; gap: 10px; }
  .mk-rows .ag-pl-row.off .tx { opacity: .55; }
  .mk-rows .ag-box { margin: 0; flex: none; width: 24px; height: 24px; }
  .mk-note { display: flex; gap: 8px; align-items: flex-start; width: 100%; margin: 0 0 6px; font-size: 13px; color: var(--ag-text2); line-height: 1.4; }
  .mk-note .ag-ic { flex: none; color: var(--ag-primary); }
  .mk-empty { display: flex; flex-direction: column; align-items: center; gap: 12px; width: 100%; padding: 6px 0 4px; text-align: center; }
  .mk-empty p { margin: 0; font-size: 13px; color: var(--ag-text2); line-height: 1.4; }
  .mk-or { font-size: 12px; color: var(--ag-text3); }
  .mk-bar { display: flex; flex-direction: column; gap: 8px; margin-top: 10px; padding: 10px 12px; border-radius: 14px; background: var(--ag-primary-soft); }
  .mk-bar .mk-sum { display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 500; }
  .mk-bar .mk-sum .ag-ic { color: var(--ag-primary); }
  .mk-bar .ag-btn:not(.primary) { background: var(--ag-card); }
  .mk-dlg { position: fixed; inset: 0; z-index: 90; display: grid; place-items: center; background: rgba(0,0,0,.55); }
  .mk-dlg > div { width: min(880px, 100vw - 24px); max-height: calc(100vh - 40px); overflow: auto; background: var(--ag-card); border-radius: 22px; padding: 18px 20px; box-sizing: border-box; }
  .mk-dlg h3 { display: flex; align-items: center; gap: 10px; margin: 0 0 12px; font-size: 20px; }
  .mk-dlg .mk-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; align-items: start; }
  .mk-dlg .mk-prev { position: relative; border-radius: 12px; overflow: hidden; background: var(--ag-bg); }
  .mk-dlg .mk-prev img { display: block; width: 100%; }
  .mk-dlg .mk-prev svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .mk-dlg .mk-line { display: grid; grid-template-columns: auto 1fr; gap: 6px 10px; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--ag-divider); }
  .mk-dlg .mk-line .ag-input { width: 100%; box-sizing: border-box; }
  .mk-dlg .mk-line .ag-seg { grid-column: 2; }
  .mk-dlg .mk-foot { display: flex; justify-content: flex-end; gap: 10px; margin-top: 14px; }
  @media (max-width: 600px) { .mk-dlg { place-items: stretch; } .mk-dlg > div { width: 100vw; max-height: none; border-radius: 0; } .mk-dlg .mk-grid { grid-template-columns: 1fr; } }
`;

// Variante und Zustand: a-leer (Knopf in der leeren Liste), a-vorschlag (Vorschläge auf dem Plan, einer abgewählt), a-nachher (angelegte Zonen),
// b (Fenster mit Name und Art je Raum), c (sofort angelegt, Meldung mit Rückgängig)
const SHOTS = process.argv[2] ? process.argv.slice(2) : ["a-leer", "a-vorschlag", "a-nachher", "b", "c"];

for (const shot of SHOTS) {
  for (const mobile of [false, true]) {
    const s = await open(browser, mobile
      ? { mobile: true, lang: "de", theme: "dark", query: "&plan=sample", context: { viewport: { width: 390, height: shot === "b" ? 844 : 2400 } } }
      : { lang: "de", theme: "dark", query: "&plan=sample", size: { width: 1400, height: 980 }, context: { deviceScaleFactor: 2 } });
    await s.sim("window.__systems.forEach((x) => { x.accent = 'green'; }); const fl = window.__planGet().floors; fl[1].rooms = []; window.__setPlans(fl); return 1");
    await s.ev("r.host._fetch(); return 1");
    await s.page.waitForTimeout(400);
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
    await s.tap('[data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-stage')");
    await s.ev(`const st=document.createElement('style'); st.textContent=${JSON.stringify(CSS)}; r.appendChild(st); return 1`);
    const made = shot === "a-nachher" || shot === "c";
    await s.ev(`const e=r.host.planEdit; const f=e.draft.floors.find((x)=>x.name==='Erdgeschoss'); e.floorId=f.id; e.sel=null; e.sideTab='rooms';
      const found=${JSON.stringify(FOUND)}; const n=${made ? (shot === "c" ? 5 : 4) : 0};
      f.rooms = found.slice(0, n).map((x, i) => ({ id: 'rm_mk' + String(i).padStart(8, '0'), name: 'Raum ' + (i + 1), pts: x.pts, sensors: (f.marks || []).filter((m) => {
        let c = false; for (let a = 0, b = x.pts.length - 1; a < x.pts.length; b = a, a += 1) { const p = x.pts[a], q = x.pts[b];
          if ((p[1] > m.y) !== (q[1] > m.y) && m.x < ((q[0] - p[0]) * (m.y - p[1])) / (q[1] - p[1]) + p[0]) c = !c; } return c; }).map((m) => m.e) }));
      e.render(); return 1`);
    await s.page.waitForTimeout(500);
    await s.frame.evaluate(async ([shot, mobile, FOUND, OFF]) => {
      const r = document.querySelector("alarmageddon-panel").shadowRoot;
      const url = performance.getEntriesByType("resource").map((e) => e.name).find((n) => n.includes("/common.js"));
      const { ic, esc } = await import(url);
      const host = r.host;
      const ed = host.planEdit;
      const d = r.getElementById("ag-planedit");
      const f = ed.floor();
      const H = f.h;
      const marks = f.marks || [];
      const inPoly = (x, y, pts) => { let c = false; for (let a = 0, b = pts.length - 1; a < pts.length; b = a, a += 1) { const p = pts[a], q = pts[b];
        if ((p[1] > y) !== (q[1] > y) && x < ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]) + p[0]) c = !c; } return c; };
      const nIn = (pts) => marks.filter((m) => inPoly(m.x, m.y, pts)).length;
      const sens = (n) => (n === 1 ? "1 Sensor" : `${n} Sensoren`);
      // Icon "Räume erkennen": Grundriss mit Funken (wie "Auto-Ausrichten" mit Funken)
      const detectIc = (size) => `<svg class="ag-ic" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M2,2H18V9H16V4H11V8H9V4H4V11H9V9.5H11V13H4V18H11V15H13V20H2ZM19,13.5L20.2,17.3L24,18.5L20.2,19.7L19,23.5L17.8,19.7L14,18.5L17.8,17.3Z"/></svg>`;
      const stage = d.querySelector("[data-pe-part=stage]");
      const layer = stage.querySelector("[data-pl-layer]") || stage.querySelector(".ag-pl-stage");
      const svg = layer.querySelector("svg");
      const card = d.querySelector("[data-pe-rooms]");
      const chapT = card?.closest(".ag-chap")?.querySelector(".ag-chap-t");
      const btnDetect = (cls = "") => `<button class="ag-btn ag-toolbtn ${cls}" type="button">${detectIc(18)}Räume erkennen</button>`;
      if (shot === "a-leer") {
        card.innerHTML = `<div class="mk-empty"><p>Noch keine Bereiche oder Zonen.</p>${btnDetect()}<p>Sucht die Räume im Planbild und schlägt sie nummeriert vor. Du wählst, welche angelegt werden.</p>
          <span class="mk-or">oder zeichne eine Form mit dem Werkzeug "Zeichnen"</span></div>`;
      }
      if (shot === "a-vorschlag" || shot === "b") {
        const NS = "http://www.w3.org/2000/svg";
        FOUND.forEach((x, i) => {
          const off = shot === "a-vorschlag" && i === OFF;
          const poly = document.createElementNS(NS, "polygon");
          poly.setAttribute("points", x.pts.map((p) => p.join(",")).join(" "));
          poly.setAttribute("class", `mk-sug ${off ? "off" : ""}`);
          svg.appendChild(poly);
          layer.insertAdjacentHTML("beforeend", `<span class="mk-num ${off ? "off" : ""}" style="left:${x.at[0] / 10}%;top:${(x.at[1] / H) * 100}%">${i + 1}</span>`);
        });
      }
      if (shot === "a-vorschlag") {
        const on = FOUND.length - 1;
        const rows = FOUND.map((x, i) => `<div class="ag-pl-row ${i === OFF ? "off" : ""}" role="checkbox" aria-checked="${i !== OFF}"><span class="ag-box ${i === OFF ? "" : "on"}">${i === OFF ? "" : ic("check", 16)}</span>
          <span class="mk-badge ${i === OFF ? "off" : ""}">${i + 1}</span><span class="tx"><b>Raum ${i + 1}</b><small>Zone · ${sens(nIn(x.pts))}</small></span></div>`).join("");
        const btns = `<div class="ag-pl-btns ag-pl-acts"><button class="ag-btn primary">${ic("check", 18)}${on} übernehmen</button><button class="ag-btn">${ic("close", 18)}Verwerfen</button></div>`;
        if (chapT) chapT.innerHTML = `Vorschläge<span class="ag-t2">${on} von ${FOUND.length}</span>`;
        card.innerHTML = `<div class="mk-note">${detectIc(18)}<span>${FOUND.length} Räume gefunden. Angelegt werden die angekreuzten, als Zonen "Raum 1" bis "Raum ${FOUND.length}"; Namen und Bereich gibst du danach mit dem Stift.</span></div>
          <div class="mk-rows">${rows}</div>${mobile ? "" : btns}`;
        if (mobile) {
          const bar = d.querySelector("[data-pe-part=alignbar]");
          bar.innerHTML = `<div class="mk-bar"><span class="mk-sum">${detectIc(18)}<span>${FOUND.length} Räume gefunden, ${on} angekreuzt</span></span>${btns}</div>`;
        }
      }
      if (shot === "a-nachher" || shot === "c") {
        host._toast(shot === "c" ? "5 Zonen angelegt" : "4 Zonen angelegt", shot === "c" ? { label: "Rückgängig", run: () => {} } : undefined);
        card.insertAdjacentHTML("afterbegin", `<div class="mk-note">${ic("pencil", 18)}<span>Mit dem Stift gibst du jedem Raum seinen Namen und wählst Zone oder Bereich von Home Assistant.</span></div>`);
        if (shot === "a-nachher") card.insertAdjacentHTML("beforeend", `<div style="display:flex;justify-content:center;width:100%;margin-top:8px">${btnDetect()}</div>`);
      }
      if (shot === "b") {
        const img = stage.querySelector("img")?.src || "";
        const polys = FOUND.map((x, i) => `<polygon class="mk-sug" points="${x.pts.map((p) => p.join(",")).join(" ")}"/><text x="${x.at[0]}" y="${x.at[1] + 12}" text-anchor="middle" font-size="40" font-weight="700" fill="var(--ag-primary)">${i + 1}</text>`).join("");
        const seg = (area) => `<div class="ag-seg" data-seg><button type="button" class="${area ? "" : "on"}">${ic("rect", 16)}Zone</button><button type="button" class="${area ? "on" : ""}">${ic("area", 16)}Bereich</button></div>`;
        const NAMES = ["Flur", "Küche", "Wohnzimmer", "Bad", "Raum 5"];
        const lines = FOUND.map((x, i) => `<div class="mk-line"><span class="mk-badge">${i + 1}</span><input class="ag-input" value="${esc(NAMES[i])}">${seg(i < 4)}</div>`).join("");
        d.appendChild(Object.assign(document.createElement("div"), { className: "mk-dlg", innerHTML: `<div><h3><span class="ag-oav on">${detectIc(20)}</span>Räume erkennen</h3>
          <div class="mk-grid"><div class="mk-prev"><img src="${img}"><svg viewBox="0 0 1000 ${H}" preserveAspectRatio="none">${polys}</svg></div><div>${lines}</div></div>
          <div class="mk-foot"><button class="ag-btn">${ic("close", 18)}Abbrechen</button><button class="ag-btn primary">${ic("check", 18)}5 anlegen</button></div></div>` }));
      }
    }, [shot, mobile, FOUND, OFF]);
    await s.page.waitForTimeout(800);
    const file = `${shot}-${mobile ? "handy" : "computer"}.png`;
    if (!mobile || shot === "b") {
      await s.page.screenshot({ path: join(out, file) });
    } else {
      const fr = await s.page.evaluate(() => { const b = document.getElementById("panel-frame").getBoundingClientRect(); return { y: b.top }; });
      const box = await s.ev(`const d=r.getElementById('ag-planedit'); const a=d.querySelector('.ag-pl-stage').getBoundingClientRect(); const b=d.querySelector('[data-pe-rooms]').getBoundingClientRect();
        return { y: a.top, h: b.bottom - a.top }`);
      await s.page.screenshot({ path: join(out, file), clip: { x: 0, y: Math.max(0, fr.y + box.y - 10), width: 390, height: box.h + 20 } });
    }
    console.log(file, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
server.close();
