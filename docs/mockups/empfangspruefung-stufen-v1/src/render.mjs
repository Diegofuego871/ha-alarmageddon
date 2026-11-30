// Rendert die Varianten als Bilder (Desktop 900 und Handy 390 px breit), erfundene Daten.
import { chromium } from "/home/user/ha-Alarmageddon/tests/panel/node_modules/playwright-core/index.mjs";
import { fileURLToPath } from "node:url";
const dir = fileURLToPath(new URL(".", import.meta.url));
const out = fileURLToPath(new URL("..", import.meta.url));
const b = await chromium.launch();
for (const v of ["a", "b", "c"]) {
  for (const [name, size] of [["desktop", { width: 900, height: 520 }], ["handy", { width: 390, height: 560 }]]) {
    const ctx = await b.newContext({ viewport: size, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    await p.goto(`file://${dir}stufen.html?v=${v}`);
    await p.screenshot({ path: `${out}/${v}-${name}.png`, fullPage: true });
    await ctx.close();
  }
}
await b.close();
