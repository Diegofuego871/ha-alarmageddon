// Mockups (kein Test): Grafik eines Vorfalls mit "Wieder in Ordnung" und Uhrzeiten auf der Zeitachse (Wunsch des Nutzers, 2026-12-05).
// Eigenständige Seite mit erfundenen Daten. Aufruf im Verzeichnis tests/panel: node ../../docs/mockups/vorfall-rueckkehr-v1/src/shots.mjs
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { launch } from "../../../../tests/panel/lib.mjs";
const here = dirname(fileURLToPath(import.meta.url)), out = join(here, "..");
const browser = await launch();
for (const v of ["A", "B", "C"]) {
  for (const [name, w, s] of [["handy", 390, "run"], ["handy-beendet", 390, "end"], ["computer", 1100, "run,end"]]) {
    const page = await browser.newPage({ viewport: { width: w, height: 500 }, deviceScaleFactor: 2 });
    await page.goto(`${pathToFileURL(join(here, "mock.html"))}?v=${v}&s=${s}`);
    await page.screenshot({ path: join(out, `${v.toLowerCase()}-${name}.png`), fullPage: true });
    await page.close();
  }
}
await browser.close();
