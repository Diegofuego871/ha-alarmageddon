// Rendert index.html je Theme als Bild. Aufruf im Verzeichnis tests/panel (dort liegt Playwright): node ../../docs/mockups/lautstaerke-regler-v1/src/render.mjs
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(join(process.cwd(), "x.js"))("playwright");
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1300, height: 900 }, deviceScaleFactor: 2 });
await p.goto(pathToFileURL(join(here, "index.html")).href);
for (const [id, name] of [["dark", "vorschlag-dunkel"], ["light", "vorschlag-hell"]]) await (await p.$(`#${id}`)).screenshot({ path: join(here, `../${name}.png`) });
await b.close();
