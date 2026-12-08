// Beispielplan des Nachbaus als Graustufenbild (sample.pgm, 2400 Bildpunkte breit) für testplans.mjs simSample: das SVG aus tests/panel/sim/ha-sim.html
// (planSvg) wird mit Chromium gerendert. Aufruf im Arbeitsordner: node <pfad>/render.mjs
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../../../", import.meta.url));
const require = createRequire(`${root}tests/panel/package.json`);
const { chromium } = require("playwright-core");
const src = readFileSync(`${root}tests/panel/sim/ha-sim.html`, "utf8");
const a = src.indexOf("const planSvg = () => {");
const planSvg = (0, eval)(`(${src.slice(a + "const planSvg = ".length, src.indexOf("};", a) + 1)})`);
const w = 2400, h = Math.round((w * 1100) / 1600);
const b = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const p = await b.newPage({ viewport: { width: w, height: h } });
await p.setContent(`<html><body style="margin:0"><img src="data:image/svg+xml;base64,${Buffer.from(planSvg()).toString("base64")}" style="width:${w}px;height:${h}px;display:block"></body></html>`);
const gray = await p.evaluate(async ([w, h]) => {
  const img = document.querySelector("img");
  await img.decode();
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const x = c.getContext("2d");
  x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data;
  const out = new Array(w * h);
  for (let i = 0; i < w * h; i += 1) out[i] = Math.round(0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]);
  return out;
}, [w, h]);
writeFileSync("sample.pgm", Buffer.concat([Buffer.from(`P5 ${w} ${h} 255\n`), Buffer.from(gray)]));
writeFileSync("simSample.pgm", readFileSync("sample.pgm"));
await b.close();
