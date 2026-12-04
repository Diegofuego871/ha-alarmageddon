// Film der README (kein Test): der Einrichtungsassistent Schritt für Schritt, vom Willkommen bis "Fertig" mit der Animation.
// Aufruf im Wurzelverzeichnis: `node tests/panel/readme-wizard.mjs`; braucht ffmpeg. Ausgabe: docs/img/wizard-<sprache>.gif.
// Nur erfundene Daten (CLAUDE.md): der Nachbau liefert sie (`?wizard=open`).
import { mkdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { launch, R } from "./lib.mjs";
import { startServer } from "./server.mjs";

const PORT = 8964;
const out = fileURLToPath(new URL("../../docs/img/", import.meta.url));
const tmp = fileURLToPath(new URL("./output/wizard/", import.meta.url));
mkdirSync(out, { recursive: true });
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
const server = await startServer(PORT);
const browser = await launch();
const wait = (page, ms) => page.waitForTimeout(ms);

async function scene(lang) {
  const size = { width: 1180, height: 740 };
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, recordVideo: { dir: tmp, size } });
  const page = await ctx.newPage();
  const started = Date.now();
  await page.goto(`http://127.0.0.1:${PORT}/ha-sim.html?lang=${lang}&theme=light&wizard=open`);
  const frameEl = await page.waitForSelector("#panel-frame");
  const frame = await frameEl.contentFrame();
  const until = (code, timeout = 12000) => frame.waitForFunction(new Function(`const r=${R}; ${code}`), null, { timeout });
  await until("return r.querySelector('.ag-wz')?.dataset.step === 'welcome'");
  const box = await frameEl.boundingBox();
  await wait(page, 600);
  const t0 = (Date.now() - started) / 1000;
  await wait(page, 1800);
  // Mit "Weiter" durch alle Schritte; jeder Schritt bleibt kurz stehen, damit man ihn erkennt
  for (let k = 0; k < 14; k++) {
    const step = await frame.evaluate(new Function(`return ${R}.querySelector('.ag-wz')?.dataset.step || ''`));
    if (step === "done") break;
    await until("return !r.querySelector('.ag-wz-next[disabled]')");
    await frame.evaluate(new Function(`${R}.querySelector('[data-wz="next"]').click()`));
    await until(`return r.querySelector('.ag-wz')?.dataset.step !== ${JSON.stringify(step)} && !r.querySelector('.ag-wz-next[disabled]')`).catch(() => {});
    await wait(page, 1700);
  }
  await wait(page, 3200);
  const t1 = (Date.now() - started) / 1000;
  const video = page.video();
  await ctx.close();
  const webm = await video.path();
  const crop = `crop=${Math.round(box.width)}:${Math.round(box.height)}:${Math.round(box.x)}:${Math.round(box.y)}`;
  execFileSync("ffmpeg", ["-y", "-v", "error", "-ss", String(t0), "-t", String(t1 - t0), "-i", webm, "-vf", `${crop},fps=8,scale=820:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`, "-loop", "0", `${out}wizard-${lang}.gif`]);
  console.log(`wizard-${lang}.gif`);
}

for (const lang of ["en", "de"]) if (!process.env.ONLY || process.env.ONLY === lang) await scene(lang);
await browser.close();
server.close();
