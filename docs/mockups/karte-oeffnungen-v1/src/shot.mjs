// Bilder des Mockups: node shot.mjs (aus diesem Ordner); erfundene Daten
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import { fileURLToPath } from "node:url";
const here = fileURLToPath(new URL(".", import.meta.url));
const b = await chromium.launch();
for (const v of ["a", "b", "c"]) {
  for (const phone of [false, true]) {
    const p = await b.newPage(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true } : { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
    await p.goto(`file://${here}mockup.html?v=${v}${phone ? "&phone=1" : ""}${v === "b" && !phone ? "&sel=1" : ""}`);
    await p.screenshot({ path: `${here}../${v}-${phone ? "handy" : "computer"}.png`, fullPage: true });
    await p.close();
  }
}
await b.close();
