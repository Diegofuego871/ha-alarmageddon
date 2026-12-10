// Gemeinsame Hilfen der Panel-Suiten: Browser, Nachbau öffnen, Prüfungen mit PASS/FAIL (wie ha-device-panel).
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

export const PORT = Number(process.env.PANEL_PORT || 8960);
export const outDir = fileURLToPath(new URL("./output/", import.meta.url));
mkdirSync(outDir, { recursive: true });
// Eigener Chromium über CHROMIUM_PATH, sonst der von "npx playwright-core install chromium"
// args: weitere Schalter (das 3D-Modell braucht ohne GPU "--enable-unsafe-swiftshader", sonst hat Chromium seit Version 137 kein WebGL)
export const launch = (args = []) => chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), ...(args.length ? { args } : {}) });

export const DESKTOP = { viewport: { width: 1400, height: 950 } };
export const MOBILE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
// ?. (2.0.0): im eigenen Panel entsteht das Element erst nach dem Laden des Moduls; eine Prüfung davor wartet weiter statt zu werfen
export const R = 'document.querySelector("alarmageddon-panel")?.shadowRoot';

let failures = 0;
export function check(name, ok, detail = "") {
  if (ok) console.log(`PASS ${name}`);
  else {
    failures += 1;
    console.log(`FAIL ${name}${detail ? `: ${detail}` : ""}`);
  }
}
export const done = () => process.exit(failures ? 1 : 0);

// Seite im Nachbau öffnen; tab: gespeicherter Reiter; query: zusätzliche Parameter
// context: weitere Angaben für den Browser (zum Beispiel timezoneId); fixedTime: feste Uhrzeit des Browsers (Date), die Zeitgeber laufen weiter
export async function open(browser, { mobile = false, lang = "de", theme = "light", tab = "overview", query = "", size = null, prefs = {}, context = {}, fixedTime = null } = {}) {
  const ctx = await browser.newContext({ ...(size ? { viewport: size } : mobile ? MOBILE : DESKTOP), ...context });
  const page = await ctx.newPage();
  if (fixedTime) await page.clock.setFixedTime(fixedTime);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.addInitScript(([t, extra]) => {
    try {
      localStorage.setItem("alarmageddon.tab", t);
      // Weitere Merkzettel des Panels (zum Beispiel "sub", "seen" in Millisekunden); Werte, die eine Zahl vor "ago:" tragen, sind Minuten vor jetzt
      // Ein Schlüssel mit "@" davor steht ohne Vorsatz da (zum Beispiel "@alarmageddon_view" für die gespeicherte Ansicht)
      for (const [k, v] of Object.entries(extra)) localStorage.setItem(k.startsWith("@") ? k.slice(1) : `alarmageddon.${k}`, typeof v === "string" && v.startsWith("ago:") ? String(Date.now() - Number(v.slice(4)) * 60000) : v);
    } catch {}
  }, [tab, prefs]);
  await page.goto(`http://127.0.0.1:${PORT}/ha-sim.html?lang=${lang}&theme=${theme}${query}${process.env.SIM_QUERY || ""}`); // SIM_QUERY: Zusatz für alle Suiten, etwa "&subpage=34" (1.189.2)
  const frame = await (await page.waitForSelector("#panel-frame")).contentFrame();
  await frame.waitForFunction(new Function(`const r=${R}; return r && ((r.querySelector(".ag-view") && r.querySelector(".ag-sys, .ag-gbody .ag-card, .ag-empty, .ag-inc, .ag-cfg")) || r.querySelector(".ag-wz .ag-wz-head h2"))`), null, { timeout: 10000 });
  const ev = (code, arg) => frame.evaluate(new Function("arg", `const r=${R};` + code), arg);
  const sim = (code, arg) => page.evaluate(new Function("arg", code), arg);
  const el = (sel) => frame.evaluateHandle(new Function(`return ${R}.querySelector(${JSON.stringify(sel)})`)).then((h) => h.asElement());
  const waitFor = (code, timeout = 5000) => frame.waitForFunction(new Function(`const r=${R};` + code), null, { timeout }).then(() => true, () => false);
  // Die Übersicht zeichnet laufend neu (Zustände, Planbilder): wird das Element zwischen Suchen und Antippen ersetzt, sucht der Test es neu (höchstens dreimal)
  const tap = async (sel) => {
    for (let i = 0; ; i++) {
      const h = await el(sel);
      if (!h) throw new Error(`nicht gefunden: ${sel}`);
      try {
        if (mobile) await h.tap();
        else await h.click();
        return;
      } catch (err) {
        if (i >= 2 || !/not attached/i.test(String(err?.message))) throw err;
      }
    }
  };
  return { ctx, page, frame, ev, sim, el, tap, waitFor, errors };
}
