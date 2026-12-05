// Rendert index.html je Theme als Bild, dazu die gewählte Variante E einzeln (dunkles Theme, Computer und Handy).
// Aufruf im Verzeichnis tests/panel (dort liegt Playwright): node ../../docs/mockups/lautstaerke-regler-v1/src/render.mjs
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(join(process.cwd(), "x.js"))("playwright");
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1300, height: 900 }, deviceScaleFactor: 2 });
await p.goto(pathToFileURL(join(here, "index.html")).href);
for (const [id, name] of [["dark", "vorschlag-dunkel"], ["light", "vorschlag-hell"]]) await (await p.$(`#${id}`)).screenshot({ path: join(here, `../${name}.png`) });
const names = ["variante-e-computer", "variante-e-handy"];
for (const el of await p.$$("#dark .var")) {
  const text = await el.innerText();
  if (text.startsWith("E ·") && names.length) await el.screenshot({ path: join(here, `../${names.shift()}.png`) });
}
await b.close();
