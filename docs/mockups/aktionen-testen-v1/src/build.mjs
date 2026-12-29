// Setzt die Icons des Panels ein und rendert die Bilder: node docs/mockups/aktionen-testen-v1/src/build.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const dir = new URL(".", import.meta.url).pathname;
const common = readFileSync(dir + "../../../../custom_components/alarmageddon/panel/common.js", "utf8");
const tpl = readFileSync(dir + "template.html", "utf8");
const icon = (n) => common.match(new RegExp(`^\\s+${n}: "(M[^"]+)"`, "m"))?.[1];
const names = ["play", "stop", "close", "check", "minus", "undo", "chevRight", "bell", "bellOff", "power", "timer", "repeat", "heartPulse", "flash", "blinds", "door", "alert", "shield", "shieldOff"];
const icons = Object.fromEntries(names.map((n) => [n, icon(n)]));
icons.music = icon("music") || icon("volume") || icon("speaker") || "M14,3.23V5.29C16.89,6.15 19,8.83 19,12C19,15.17 16.89,17.84 14,18.7V20.77C18,19.86 21,16.28 21,12C21,7.72 18,4.14 14,3.23M16.5,12C16.5,10.23 15.5,8.71 14,7.97V16C15.5,15.29 16.5,13.76 16.5,12M3,9V15H7L12,20V4L7,9H3Z";
for (const [n, d] of Object.entries(icons)) if (!d) throw new Error(`Icon fehlt: ${n}`);
writeFileSync(dir + "../index.html", tpl.replace("/*ICONS*/", JSON.stringify(icons)));

const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch();
const errors = [];
for (const [name, w, h] of [["handy", 390, 844], ["computer", 1440, 900]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2, colorScheme: "dark" });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("file://" + dir + "../index.html");
  const shot = async (n) => {
    const wide = await page.evaluate(() => [...document.querySelectorAll("#app *")].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline" && !e.closest("svg")).map((e) => e.className + ":" + e.textContent.slice(0, 30)));
    if (wide.length) console.log(name, n, "läuft über:", wide.slice(0, 5));
    await page.screenshot({ path: `${dir}../${name}-${n}.png` });
  };
  await shot("1-knopf");
  await page.click('[data-a="open"]');
  await shot("2-auswahl");
  if (w < 700) await page.click('[data-x="alarm"]');
  await page.click('[data-p="report"]');
  await page.click('[data-g]');
  await shot("3-aufgeklappt");
  await page.click('[data-a="run"]');
  await page.waitForFunction(() => /Schritt 7/.test(document.querySelector(".dfoot").textContent), null, { timeout: 20000 });
  await shot("4-lauf");
  await page.waitForFunction(() => /Ergebnis/.test(document.querySelector(".head").textContent), null, { timeout: 30000 });
  await shot("5-ergebnis");
  await page.close();
}
await browser.close();
console.log(errors.length ? errors : "keine Fehler");
