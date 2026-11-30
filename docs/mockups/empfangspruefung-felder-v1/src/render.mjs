// Rendert die Varianten als Bilder (Handy 390 px, Desktop 900 px), erfundene Daten.
import { chromium } from "/home/user/ha-Alarmageddon/tests/panel/node_modules/playwright-core/index.mjs";
import { fileURLToPath } from "node:url";
const dir = fileURLToPath(new URL(".", import.meta.url));
const out = fileURLToPath(new URL("..", import.meta.url));
const b = await chromium.launch();
for (const v of ["now", "a", "b"]) {
  for (const [name, size] of [["handy", { width: 390, height: 600 }], ["desktop", { width: 900, height: 600 }]]) {
    const ctx = await b.newContext({ viewport: size, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    await p.goto(`file://${dir}felder.html?v=${v}`);
    await p.screenshot({ path: `${out}/${v === "now" ? "0-heute" : v}-${name}.png`, fullPage: true });
    await ctx.close();
  }
}
await b.close();
