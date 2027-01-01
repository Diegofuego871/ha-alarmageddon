// Setzt die Symbole ein und rendert die Bilder: node docs/mockups/kameras-v1/src/build.mjs [Bildschirm …]
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const dir = new URL(".", import.meta.url).pathname;
writeFileSync(dir + "../index.html", readFileSync(dir + "template.html", "utf8").replace("/*ICONS*/", JSON.stringify(JSON.parse(readFileSync(dir + "icons.json", "utf8")))));
const { chromium } = createRequire(import.meta.url)("playwright");
const SHOTS = { "1-anlage": "anlage", "2-kameras": "liste", "3-hinzufuegen": "hinzu", "4-kamera": "kamera", "5-uebersicht-a": "uebersicht-a", "5-uebersicht-b": "uebersicht-b", "6-live": "live", "7-alarm-a": "alarm-a", "7-alarm-b": "alarm-b", "8-meldung": "push" };
const only = process.argv.slice(2);
const browser = await chromium.launch();
const jobs = [["handy", 390, 844], ["computer", 1440, 900]].flatMap(([n, w, h]) => Object.entries(SHOTS).filter(([f]) => !only.length || only.some((o) => f.includes(o))).map(([f, s]) => [n, w, h, f, s]));
const run = async () => { for (let j; (j = jobs.shift());) {
  const [n, w, h, f, s] = j;
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  page.on("pageerror", (e) => console.log("FEHLER", f, e.message));
  await page.goto(`file://${dir}../index.html#${s}`);
  await page.evaluate(() => document.body.classList.add("shot"));
  const wide = await page.evaluate(() => [...document.querySelectorAll("#app *")].filter((e) => e.scrollWidth > e.clientWidth + 1 && !["inline", "contents"].includes(getComputedStyle(e).display) && !e.closest("svg") && !e.matches(".scroll,.scroll *")).map((e) => `${e.className}:${e.textContent.slice(0, 30)}`));
  if (wide.length) console.log(n, f, "läuft über:", wide.slice(0, 4));
  await page.screenshot({ path: `${dir}../${n}-${f}.png`, fullPage: true });
  await page.close();
} };
await Promise.all([run(), run(), run()]);
await browser.close();
