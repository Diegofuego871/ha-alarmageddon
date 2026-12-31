// Setzt die Icons des Panels ein und rendert die Bilder: node docs/mockups/alarm-ansicht-v1/src/build.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const dir = new URL(".", import.meta.url).pathname;
const common = readFileSync(dir + "../../../../custom_components/alarmageddon/panel/common.js", "utf8");
const icon = (n) => common.match(new RegExp(`^\\s+${n}: "(M[^"]+)"`, "m"))?.[1];
const names = ["play", "check", "chevRight", "chevDown", "bell", "power", "timer", "flash", "blinds", "door", "motion", "alert", "shieldOff", "eyeOff", "trash"];
const icons = Object.fromEntries(names.map((n) => [n, icon(n)]));
icons.music = icon("volume") || "M14,3.23V5.29C16.89,6.15 19,8.83 19,12C19,15.17 16.89,17.84 14,18.7V20.77C18,19.86 21,16.28 21,12C21,7.72 18,4.14 14,3.23M16.5,12C16.5,10.23 15.5,8.71 14,7.97V16C15.5,15.29 16.5,13.76 16.5,12M3,9V15H7L12,20V4L7,9H3Z";
icons.chevDown ||= "M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z";
for (const [n, d] of Object.entries(icons)) if (!d) throw new Error(`Icon fehlt: ${n}`);
writeFileSync(dir + "../index.html", readFileSync(dir + "template.html", "utf8").replace("/*ICONS*/", JSON.stringify(icons)));
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch();
await Promise.all([["handy", 390, 844], ["computer", 1440, 900]].flatMap(([name, w, h]) => ["a", "b", "c", "b-dunkel"].map(async (v) => {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  page.on("pageerror", (e) => console.log("FEHLER", e.message));
  await page.goto(`file://${dir}../index.html#v=${v[0]}${v.includes("dunkel") ? "&dark=1" : ""}${v === "c" ? "&list=1" : ""}`);
  const wide = await page.evaluate(() => [...document.querySelectorAll("#app *")].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline" && !e.closest("svg")).map((e) => `${e.className}:${e.textContent.slice(0, 30)}`));
  if (wide.length) console.log(name, v, "läuft über:", wide.slice(0, 5));
  await page.screenshot({ path: `${dir}../${name}-${v}.png`, fullPage: true });
})));
await browser.close();
