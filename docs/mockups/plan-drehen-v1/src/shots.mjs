// Mockups (kein Test): Plan der Übersicht, Bereich zum Zoomen und Verschieben über die ganze Karte und Drehen der Ansicht.
// Wunsch des Nutzers (2026-12-08, Bild eines Plans im Hochformat mit leeren Flächen links und rechts): "wieso geht dieser Bereich nicht auch weiter
// raus?", danach: "es soll dem User überlassen sein. Wenn er ihn weiter raus bewegen möchte oder drehen etc., soll er das dürfen. Wichtig ist auch das
// Handy zu beachten." Gezeichnet im echten Panel des Nachbaus (helles Theme, grüne Akzentfarbe) mit einem erfundenen Grundriss im Hochformat
// (src/floor.mjs); "heute" ist das Panel, wie es ist, die Varianten legen nur Lage und Drehung der Fläche fest und ergänzen die Knöpfe der Zoomleiste.
// Aufruf in tests/panel: node ../../docs/mockups/plan-drehen-v1/src/shots.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open, PORT, R } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";
import { floor, planSvg, H } from "./floor.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = await startServer(PORT);
const browser = await launch();
const SVG = planSvg();

// [Datei, Handy, Variante, Drehung in Grad, Zoom, x, y]: x und y wie heute als Anteil des eingepassten Plans (0 = eingepasst in der Mitte)
const SHOTS = [
  ["heute-computer", false, "heute", 0, 0.9, -0.08, 0],
  ["heute-handy", true, "heute", 0, 1, 0, 0],
  ["a-computer", false, "a", 0, 0.9, -0.08, 0],
  ["a-computer-gedreht", false, "a", 90, 1, 0, 0],
  ["a-handy", true, "a", 0, 1, 0, 0],
  ["a-handy-gedreht", true, "a", 90, 1, 0, 0],
  ["b-computer-gedreht", false, "b", 90, 1, 0, 0],
  ["b-handy-gedreht", true, "b", 90, 1, 0, 0],
  ["c-computer-frei", false, "c", 78, 1, 0, 0],
  ["c-handy-frei", true, "c", 78, 1, 0, 0],
];

const CSS = `
  .mk-sep { width: 1px; height: 22px; margin: 0 4px; background: var(--ag-divider); }
  .mk-ang { min-width: 40px; text-align: center; font-size: 13px; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--ag-primary); }
  /* Die Leiste steht wie im Editor unter der Fläche, nie auf dem Plan (am Handy deckte sie sonst einen Teil davon ab) */
  .mk-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px 14px; margin: -4px 0 0; }
  .mk-bar > .ag-pl-zoom { position: static; box-shadow: none; }
  .mk-hint { font-size: 12.5px; color: var(--ag-text2); }
  :host([narrow]) .mk-bar { justify-content: center; }
  .mk-footbar { margin: 0 0 0 auto; }
  .mk-footbar + * { margin-left: 0 !important; }
`;

for (const [file, mobile, variant, theta, z, x, y] of SHOTS) {
  const s = await open(browser, mobile
    ? { mobile: true, lang: "de", query: "&plan=sample", context: { viewport: { width: 390, height: 1600 } } }
    : { lang: "de", query: "&plan=sample", size: { width: 1400, height: 980 }, context: { deviceScaleFactor: 2 } });
  await s.sim(`window.__systems.forEach((x) => { x.accent = 'green'; });
    const svg = ${JSON.stringify(SVG)}; const orig = window.__planFetch;
    window.__planFetch = async (path, init) => (!init?.method && path.endsWith('plan_aaaaaaaa0001')) ? { ok: true, status: 200, blob: async () => new Blob([svg], { type: 'image/svg+xml' }) } : orig(path, init);
    const fl = window.__sampleFloors(); fl[1] = ${JSON.stringify(floor)}; window.__setPlans(fl); return 1`);
  await s.ev("r.host.plan.blobs?.clear?.(); r.host._fetch(); return 1");
  await s.page.waitForTimeout(400);
  await s.tap('[data-list-layout="plan"]');
  await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
  await s.ev("const b=[...r.querySelectorAll('.ag-pl-card .ag-pl-strip > button')].find((x)=>/Erdgeschoss|EG/.test(x.textContent)); b?.click(); return 1");
  await s.page.waitForTimeout(300);
  await s.tap('.ag-pl-card [data-pv="lock"]');
  await s.page.waitForTimeout(900);
  await s.ev(`const st=document.createElement('style'); st.textContent=${JSON.stringify(CSS)}; r.appendChild(st); return 1`);
  if (variant === "heute") {
    await s.ev(`const p=r.host.plan; const f=p.data?.floors?.find?.((x)=>x.name==='Erdgeschoss') || p.floor?.(); p._setView(f, { z: ${z}, x: ${x}, y: ${y} }); return 1`);
  } else {
    await s.frame.evaluate(async ([R, variant, theta, z, x, y, H, mobile]) => {
      const r = eval(R);
      const url = performance.getEntriesByType("resource").map((e) => e.name).find((n) => n.includes("/common.js"));
      const { ic } = await import(url);
      const card = r.querySelector(".ag-pl-card");
      const vb = card.querySelector(".ag-pl-viewbox");
      const view = vb.querySelector("[data-pv-view]");
      const stage = view.querySelector(".ag-pl-stage");
      const layer = stage.querySelector("[data-pl-layer]");
      // Höhe des Bereichs: am Computer wie heute (sichtbare Höhe), am Handy folgt sie dem gedrehten Plan
      const hNow = view.getBoundingClientRect().height;
      vb.style.width = "100%";
      vb.style.margin = "0";
      const W = vb.clientWidth;
      const a = (theta * Math.PI) / 180, c = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a));
      const Ha = mobile ? (W * (1000 * sn + H * c)) / (1000 * c + H * sn) : hNow;
      view.style.cssText = `aspect-ratio: auto; height: ${Ha}px;`;
      const k = Math.min(W / (1000 * c + H * sn), Ha / (1000 * sn + H * c));
      const bw = k * (1000 * c + H * sn), bh = k * (1000 * sn + H * c);
      const cx = (W - bw) / 2 + x * bw + (bw * z) / 2, cy = (Ha - bh) / 2 + y * bh + (bh * z) / 2;
      const w = 1000 * k * z, h = H * k * z;
      const mz = z > 1 ? Math.min(1.6, z ** 0.5) : 1;
      stage.style.cssText = `position:absolute;left:${cx - w / 2}px;top:${cy - h / 2}px;width:${w}px;height:${h}px;aspect-ratio:auto;--plh:${H};--pl-mz:${mz};transform:rotate(${theta}deg);transform-origin:50% 50%;`;
      layer.classList.add("tf");
      layer.style.setProperty("--pl-ir", `${-theta}deg`);
      layer.style.setProperty("--pl-is", "1");
      // Die Leiste steht nie auf dem Plan: am Computer in der Fusszeile der Karte zwischen Legende und "Plan bearbeiten" (die Karte wird nicht höher),
      // am Handy in einer eigenen Zeile direkt unter der Fläche
      const zoom = vb.querySelector(".ag-pl-zoom");
      const foot = card.querySelector(".ag-pl-cardfoot");
      if (mobile || !foot) vb.insertAdjacentHTML("afterend", `<div class="mk-bar"></div>`);
      else foot.querySelector(".ag-pl-legend").insertAdjacentHTML("afterend", `<div class="mk-bar mk-footbar"></div>`);
      const bar = card.querySelector(".mk-bar");
      bar.appendChild(zoom);
      zoom.querySelector("b").textContent = `${Math.round(z * 100)} %`;
      const btn = (icon, title) => `<button class="ag-iconbtn" title="${title}" aria-label="${title}">${ic(icon, 20)}</button>`;
      if (variant === "a") zoom.insertAdjacentHTML("beforeend", `<span class="mk-sep"></span>${btn("rotateLeft", "90° nach links drehen")}${btn("rotateRight", "90° nach rechts drehen")}`);
      if (variant === "b") zoom.insertAdjacentHTML("beforeend", `<span class="mk-sep"></span>${btn("rotateRight", "Drehen (90°)")}`);
      if (variant === "c") {
        zoom.insertAdjacentHTML("beforeend", `<span class="mk-sep"></span>${btn("rotateLeft", "90° nach links drehen")}<span class="mk-ang">${theta}°</span>${btn("rotateRight", "90° nach rechts drehen")}`);
        bar.insertAdjacentHTML("afterbegin", `<div class="mk-hint">${mobile ? "Mit zwei Fingern drehen, rastet bei 90° ein" : "Umschalt + Mausrad: frei drehen, rastet bei 90° ein"}</div>`);
      }
    }, [R, variant, theta, z, x, y, H, mobile]);
  }
  await s.page.waitForTimeout(900);
  const fr = await s.page.evaluate(() => { const b = document.getElementById("panel-frame").getBoundingClientRect(); return { x: b.left, y: b.top }; });
  // Die Karte ganz ins Bild rollen (am Computer unten bündig: über ihr stehen die festen Kopfzeilen), dann nur sie (am Computer mit der Spalte rechts)
  const sel = mobile ? ".ag-pl-card" : ".ag-pl-grid";
  await s.ev(`r.querySelector('${sel}').scrollIntoView({ block: '${mobile ? "center" : "end"}' }); return 1`);
  await s.page.waitForTimeout(300);
  const box = await s.ev(`const g=r.querySelector('${sel}').getBoundingClientRect(); return { x: g.left, y: g.top, w: g.width, h: g.height }`);
  const vp = s.page.viewportSize();
  const clip = { x: Math.max(0, fr.x + box.x - 8), y: Math.max(0, fr.y + box.y - 8), width: Math.min(box.w + 16, vp.width), height: Math.min(box.h + 16, vp.height) };
  await s.page.screenshot({ path: join(out, `${file}.png`), clip });
  console.log(file, s.errors.join(" | "));
  await s.ctx.close();
}
await browser.close();
server.close();
