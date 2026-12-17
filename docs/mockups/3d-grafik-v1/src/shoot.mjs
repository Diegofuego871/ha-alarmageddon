import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
// Aufruf aus der Wurzel des Repos: node docs/mockups/3d-grafik-v1/src/shoot.mjs nachher (SRC=old: alter Stand aus old_plan3d.js daneben; DARK=1 dunkles Design; W, H, DPR Grösse)
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const { launch } = await import(path.join(ROOT, "tests/panel/lib.mjs"));
const tag = process.argv[2] || "now";
const srv = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  const f = u.pathname === "/showroom.html" ? path.join(HERE, "showroom.html") : u.pathname === "/old_plan3d.js" ? path.join(HERE, "old_plan3d.js") : path.join(ROOT, u.pathname);
  if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": f.endsWith(".html") ? "text/html" : "text/javascript" });
  res.end(fs.readFileSync(f));
}).listen(0);
const port = srv.address().port;
const browser = await launch(["--enable-unsafe-swiftshader", "--use-angle=swiftshader"]);
const VW = Number(process.env.W || 1400), VH = Number(process.env.H || 900);
const page = await browser.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: Number(process.env.DPR || 1) });
page.on("console", (m) => console.log("console:", m.text()));
page.on("pageerror", (e) => console.log("pageerror:", e.message));
await page.goto(`http://127.0.0.1:${port}/showroom.html?v=${Date.now()}${process.env.SRC ? "&src=" + process.env.SRC : ""}&w=${VW}&h=${VH}${process.env.DARK ? "&dark=1" : ""}`);
await page.waitForFunction(() => window.__ready, null, { timeout: 20000 });
const views = (process.env.VIEWS || "all").split(",");
const cams = {
  all: [{ a: -30, t: 50, z: 1000 }, "front"],
  living: [{ a: -20, t: 40, z: 3000, px: -200, py: -150 }, "low"],
  kitchen: [{ a: 15, t: 38, z: 3000, px: 206, py: -150 }, "low"],
  bed: [{ a: -30, t: 42, z: 3000, px: -194, py: 140 }, "low"],
  bath: [{ a: 25, t: 45, z: 3000, px: 206, py: 140 }, "low"],
  kitchenFull: [{ a: 10, t: 30, z: 3000, px: 206, py: -100 }, "front"],
  bathFull: [{ a: 160, t: 40, z: 3000, px: 206, py: 160 }, "front"],
  full: [{ a: -30, t: 50, z: 1000 }, "full"],
  north: [{ a: 180, t: 18, z: 1800, px: 0, py: -250 }, "full"],
  east: [{ a: 90, t: 18, z: 1800, px: 300, py: -100 }, "full"],
  az0: [{ a: 0, t: 15, z: 1300 }, "full"],
  az90: [{ a: 90, t: 15, z: 1300 }, "full"],
  az180: [{ a: 180, t: 15, z: 1300 }, "full"],
  az270: [{ a: -90, t: 15, z: 1300 }, "full"],
  winA: [{ a: 0, t: 22, z: 3000, px: -230, py: -60 }, "front"],
  doorB: [{ a: 90, t: 30, z: 3000, px: 0, py: -100 }, "front"],
};
for (const v of (views[0] === "all" ? Object.keys(cams) : views)) {
  const [cam, walls] = cams[v];
  const n = await page.evaluate(([c, w]) => window.__draw(c, w), [cam, walls]);
  await page.locator("canvas").screenshot({ path: `${tag}-${v}.png` });
  console.log(v, n);
}
await browser.close(); srv.close();
