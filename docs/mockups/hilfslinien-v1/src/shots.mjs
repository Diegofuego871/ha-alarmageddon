// Mockups (kein Test): Hilfslinien beim Verschieben eines Sensors im Plan-Editor, wie in PowerPoint.
// Wunsch des Nutzers (2026-12-08, Bild des Editors mit zwei Bewegungsmeldern übereinander): "Könnte man beim Verschieben noch Hilfslinien anzeigen? Damit
// es zum Beispiel einfach ist, Sensoren genau auf einer Flucht auszurichten? Wenn man dann sehr nah an der Flucht eines anderen Sensors ist, könnte er dort
// etwas festkleben als Hilfe. ... so wie in PowerPoint."
// Gezeichnet im echten Editor des Nachbaus (helles Theme, grüne Akzentfarbe) mit dem erfundenen Grundriss aus plan-drehen-v1. Der Bewegungsmelder im
// Wohnzimmer wird gezogen und steht gerade senkrecht unter dem Fenster der Küche und waagrecht neben Rauchmelder und Bewegungsmelder im Flur.
// Die Linien sind von Hand eingezeichnet (SVG in Planeinheiten), sonst ist alles das Panel, wie es ist.
// Aufruf in tests/panel: node ../../docs/mockups/hilfslinien-v1/src/shots.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open, PORT, R } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";
import { floor, planSvg, H } from "../../plan-drehen-v1/src/floor.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = await startServer(PORT);
const browser = await launch();
const SVG = planSvg();
const MOVE = "binary_sensor.bewegung_wohnzimmer";
const AT = [270, 868]; // gezogen: x wie das Fenster der Küche, y wie Rauchmelder und Bewegungsmelder im Flur
const V_REF = ["binary_sensor.fenster_kueche"];
const H_REF = ["binary_sensor.rauchmelder_flur", "binary_sensor.bewegung_flur"];

const CSS = `
  .mk-guides { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
  .mk-guides line { stroke: var(--ag-primary); stroke-width: 1.6px; vector-effect: non-scaling-stroke; }
  .mk-guides line.full { stroke-dasharray: 6 5; stroke-width: 1.2px; opacity: .9; }
  .mk-guides line.room { stroke-dasharray: 2 4; }
  .ag-pl-mk.mk-ref { box-shadow: 0 0 0 2px var(--ag-card), 0 0 0 4px color-mix(in srgb, var(--ag-primary) 55%, transparent) !important; }
  .mk-chip { position: absolute; z-index: 5; translate: -50% 0; padding: 2px 8px; border-radius: 999px; background: var(--ag-primary); color: #fff; font-size: 11.5px;
    font-weight: 600; white-space: nowrap; pointer-events: none; }
`;

// [Datei, Handy, Variante]
const SHOTS = [["heute-computer", false, "heute"], ["a-computer", false, "a"], ["b-computer", false, "b"], ["c-computer", false, "c"],
  ["heute-handy", true, "heute"], ["a-handy", true, "a"], ["b-handy", true, "b"], ["c-handy", true, "c"]];

for (const [file, mobile, variant] of SHOTS) {
  const s = await open(browser, mobile
    ? { mobile: true, lang: "de", query: "&plan=sample", context: { viewport: { width: 390, height: 1400 } } }
    : { lang: "de", query: "&plan=sample", size: { width: 1400, height: 980 }, context: { deviceScaleFactor: 2 } });
  await s.sim(`window.__systems.forEach((x) => { x.accent = 'green'; }); const svg = ${JSON.stringify(SVG)}; const orig = window.__planFetch;
    window.__planFetch = async (path, init) => (!init?.method && path.endsWith('plan_aaaaaaaa0001')) ? { ok: true, status: 200, blob: async () => new Blob([svg], { type: 'image/svg+xml' }) } : orig(path, init);
    const fl = window.__sampleFloors(); fl[1] = ${JSON.stringify(floor)}; window.__setPlans(fl); return 1`);
  await s.ev("r.host.plan.blobs?.clear?.(); r.host._fetch(); return 1");
  await s.page.waitForTimeout(400);
  await s.tap('[data-list-layout="plan"]');
  await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
  await s.tap('[data-pv="edit"]');
  await s.waitFor("return !!r.querySelector('#ag-planedit [data-pe-stage]')");
  await s.ev(`const e=r.host.planEdit; const f=e.draft.floors.find((x)=>x.name==='Erdgeschoss'); e.floorId=f.id; const m=f.marks.find((x)=>x.e==='${MOVE}');
    m.x=${AT[0]}; m.y=${AT[1]}; e.sel={ kind: 'mark', e: '${MOVE}' }; e.sideTab='sensors'; e.render(); return 1`);
  await s.page.waitForTimeout(900);
  await s.ev(`const st=document.createElement('style'); st.textContent=${JSON.stringify(CSS)}; r.appendChild(st); return 1`);
  if (variant !== "heute") {
    await s.frame.evaluate(async ([R, variant, H, AT, V_REF, H_REF, floor, mobile]) => {
      const r = eval(R);
      const url = performance.getEntriesByType("resource").map((e) => e.name).find((n) => n.includes("/common.js"));
      const { ic } = await import(url);
      const d = r.getElementById("ag-planedit");
      const stage = d.querySelector("[data-pe-stage]");
      const layer = stage.querySelector("[data-pl-layer]");
      const pos = (e) => floor.marks.find((m) => m.e === e);
      const ln = (x1, y1, x2, y2, cls = "") => `<line class="${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
      const vEnd = Math.min(...V_REF.map((e) => pos(e).y));
      const hEnd = Math.max(...H_REF.map((e) => pos(e).x));
      let lines = "";
      if (variant === "a" || variant === "c") lines = ln(AT[0], vEnd, AT[0], AT[1]) + ln(AT[0], AT[1], hEnd, AT[1]);
      if (variant === "b") lines = ln(AT[0], 0, AT[0], H, "full") + ln(0, AT[1], 1000, AT[1], "full");
      if (variant === "c") lines += ln(AT[0], 700, AT[0], 1120, "room");
      layer.querySelector(":scope > svg")?.insertAdjacentHTML("afterend", `<svg class="mk-guides" viewBox="0 0 1000 ${H}" preserveAspectRatio="none">${lines}</svg>`);
      for (const e of [...V_REF, ...H_REF]) d.querySelector(`[data-pe-mark="${e}"]`)?.classList.add("mk-ref");
      if (variant === "c") {
        // Mitte der Zone "Wohnzimmer" (70 bis 470): die senkrechte Flucht ist zugleich ihre Mitte
        layer.insertAdjacentHTML("beforeend", `<span class="mk-chip" style="left:${AT[0] / 10}%;top:${(985 / H) * 100}%">Mitte Wohnzimmer</span>`);
      }
      // Hinweis unter der Fläche (am Computer) und Schalter "Hilfslinien" neben "Raster" im Steuerkreuz
      const hint = d.querySelector(".ag-pl-vphint");
      if (hint && !mobile) hint.textContent = "Strg + Mausrad: Zoom · Leertaste + Ziehen: Verschieben · Alt beim Ziehen: ohne Hilfslinien";
      const grid = d.querySelector("[data-pe=grid]");
      const guidesIcon = `<svg class="ag-ic" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M11 2h2v5h-2zM11 17h2v5h-2zM2 11h5v2H2zM17 11h5v2h-5z"/><rect x="8" y="8" width="8" height="8" rx="2" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
      grid?.insertAdjacentHTML("afterend", `<button class="ag-btn ag-toolbtn ag-pl-gridbtn on" aria-pressed="true">${guidesIcon}Hilfslinien</button>`);
    }, [R, variant, H, AT, V_REF, H_REF, floor, mobile]);
  }
  await s.page.waitForTimeout(600);
  const fr = await s.page.evaluate(() => { const b = document.getElementById("panel-frame").getBoundingClientRect(); return { x: b.left, y: b.top }; });
  let box;
  if (mobile) {
    // Am Handy: der Plan und darunter das Steuerkreuz mit "Raster" und "Hilfslinien"
    await s.ev("r.getElementById('ag-planedit').querySelector('[data-pe-stage]').scrollIntoView({ block: 'start' }); return 1");
    await s.page.waitForTimeout(300);
    box = await s.ev(`const d=r.getElementById('ag-planedit'); const a=d.querySelector('[data-pe-vp]').getBoundingClientRect(); const p=d.querySelector('[data-pe-pad]')?.getBoundingClientRect() || a;
      return { x: 0, y: a.top - 8, w: 390, h: Math.max(a.bottom, p.bottom) - a.top + 16 }`);
  } else {
    box = await s.ev("const d=r.getElementById('ag-planedit').getBoundingClientRect(); return { x: d.left, y: d.top, w: d.width, h: d.height }");
  }
  const vp = s.page.viewportSize();
  const y0 = Math.max(fr.y, fr.y + box.y);
  await s.page.screenshot({ path: join(out, `${file}.png`), clip: { x: Math.max(0, fr.x + box.x), y: y0, width: Math.min(box.w, vp.width), height: Math.min(box.h - (y0 - fr.y - box.y), vp.height - y0) } });
  console.log(file, s.errors.join(" | "));
  await s.ctx.close();
}
await browser.close();
server.close();
