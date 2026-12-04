// Film für den Einstieg der README (kein Test): ein Alarm auf dem Plan, live und danach als Wiedergabe der Aufzeichnung.
// Aufruf im Wurzelverzeichnis: `node tests/panel/readme-hero.mjs`; braucht ffmpeg. Ausgabe: docs/img/hero-<sprache>.gif (Computer)
// (am Handy verdecken die klebenden Filter den Plan, darum nur Computer). Nur erfundene Daten (CLAUDE.md): Plan, Sensoren und Alarm kommen aus dem Nachbau (`?plan=sample&replay=sample`).
import { mkdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { launch, R } from "./lib.mjs";
import { startServer } from "./server.mjs";

const PORT = 8963;
const out = fileURLToPath(new URL("../../docs/img/", import.meta.url));
const tmp = fileURLToPath(new URL("./output/hero/", import.meta.url));
mkdirSync(out, { recursive: true });
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
const server = await startServer(PORT);
const browser = await launch();
const wait = (page, ms) => page.waitForTimeout(ms);

async function scene(lang, mobile) {
  const size = mobile ? { width: 390, height: 760 } : { width: 1040, height: 700 };
  const ctx = await browser.newContext({ viewport: size, ...(mobile ? { isMobile: true, hasTouch: true } : {}), deviceScaleFactor: 1, recordVideo: { dir: tmp, size } });
  const page = await ctx.newPage();
  const started = Date.now();
  await page.addInitScript(() => localStorage.setItem("alarmageddon.tab", "overview"));
  await page.goto(`http://127.0.0.1:${PORT}/ha-sim.html?lang=${lang}&theme=light&plan=sample&replay=sample`);
  const frameEl = await page.waitForSelector("#panel-frame");
  const frame = await frameEl.contentFrame();
  await frame.waitForFunction(new Function(`const r=${R}; return r && r.querySelector(".ag-view")`), null, { timeout: 10000 });
  const box = await frameEl.boundingBox();
  const run = (code) => frame.evaluate(new Function(`const r=${R}; const p=r.host; ${code}`));
  const until = (code, timeout = 8000) => frame.waitForFunction(new Function(`const r=${R}; const p=r.host; ${code}`), null, { timeout });
  const set = (e, s) => page.evaluate(([a, b]) => window.__setState(a, b), [e, s]);
  const alarm = (state, attrs = {}) => page.evaluate(([s, a]) => window.__setState("alarm_control_panel.haus", s, a), [state, attrs]);
  const iso = (offset = 0) => new Date(Date.now() + offset).toISOString();

  // Der Nachbau nennt "Diego": jeder Text, der es enthält, zeigt stattdessen "Marco"
  await frame.evaluate(() => {
    const root = document.querySelector("alarmageddon-panel").shadowRoot;
    const fix = () => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) if (node.nodeValue.includes("Diego")) node.nodeValue = node.nodeValue.replaceAll("Diego", "Marco");
    };
    new MutationObserver(fix).observe(root, { childList: true, subtree: true, characterData: true });
    fix();
  });
  // Ausgangslage: Haus scharf (Abwesend), Plan des Erdgeschosses
  await alarm("armed_away", { arm_mode: "away", changed_by: "Marco", armed_by: "Marco", armed_at: iso(-95 * 60e3), triggered_by: null, deadline: null });
  await run("r.querySelector('[data-list-layout=\"plan\"]').click()");
  await until("return !!r.querySelector('.ag-pl-stage .ag-pl-mk')");
  await run("const b=[...r.querySelectorAll('.ag-pl-floors [data-pv=\"floor\"], .ag-pl-floors button')].find((x) => /Erdgeschoss|EG/.test(x.textContent)); b?.click()");
  // Den Plan ganz ins Bild rollen: Kopf und Karten der Anlagen stehen darüber (nach dem roten Band des Alarms noch einmal)
  // Zweimal: erst an den oberen Rand, dann um die klebende Filterleiste zurück, die oben über dem Plan steht
  const align = () => run("const st=r.querySelector('.ag-pl-floors'); const c=p._content; c.scrollTop += st.getBoundingClientRect().top - (c.getBoundingClientRect().top + 14); const bar=r.querySelector('[data-list-layout=\"plan\"]').getBoundingClientRect().bottom; const d=bar + 16 - st.getBoundingClientRect().top; if (d > 0) c.scrollTop -= d;");
  await align();
  await wait(page, 900);
  const t0 = (Date.now() - started) / 1000;

  await wait(page, 1300);
  // Das Badfenster geht auf (derselbe Alarm, den die Aufzeichnung danach abspielt): der Bereich leuchtet, die Eingangsverzögerung läuft
  await set("binary_sensor.fenster_bad", "on");
  await alarm("pending", { arm_mode: "away", triggered_by: "binary_sensor.fenster_bad", deadline: iso(7000) });
  await wait(page, 300);
  await align();
  await wait(page, 1500);
  await set("binary_sensor.bewegung_flur", "on");
  await wait(page, 1800);
  await set("binary_sensor.bewegung_wohnzimmer", "on");
  await wait(page, 1500);
  // Niemand deaktiviert: Alarm, der Bereich des Auslösers wird rot
  await alarm("triggered", { arm_mode: "away", triggered_by: "binary_sensor.fenster_bad", deadline: null });
  await wait(page, 300);
  await align();
  await wait(page, 2600);
  // Später im Protokoll: derselbe Alarm auf dem Plan abgespielt
  await run("r.querySelector('[data-tab=\"log\"]').click()");
  await until("return r.querySelectorAll('[data-log=toggle]').length >= 1");
  await run("r.querySelectorAll('[data-log=toggle]').forEach((b) => b.getAttribute('aria-expanded') === 'false' && b.click())");
  await until("return r.querySelectorAll('[data-log=replay]').length >= 1");
  await wait(page, 700);
  // Der aufgezeichnete Alarm des Badfensters
  await run("const b=[...r.querySelectorAll('[data-log=replay]')]; b.pop().click()");
  await until("const d=r.getElementById('ag-replay'); return d && d.open && !!d.querySelector('[data-rp-mark]')");
  await wait(page, 600);
  // Ereignis für Ereignis weiter: Zahlen, Linie und Farben bauen sich auf
  await run("const i=r.querySelector('#ag-replay [data-rp=seek]'); i.value='0'; i.dispatchEvent(new Event('input',{bubbles:true}));");
  await wait(page, 900);
  for (let k = 0; k < 6; k++) {
    await run("r.querySelector('#ag-replay [data-rp=next]').click()");
    await wait(page, 1300);
  }
  await wait(page, 800);
  const t1 = (Date.now() - started) / 1000;

  const video = page.video();
  await ctx.close();
  const webm = await video.path();
  const name = mobile ? `hero-handy-${lang}` : `hero-${lang}`;
  const width = mobile ? 300 : 880;
  const crop = `crop=${Math.round(box.width)}:${Math.round(box.height)}:${Math.round(box.x)}:${Math.round(box.y)}`;
  const vf = `${crop},fps=${mobile ? 10 : 8},scale=${width}:-1:flags=lanczos`;
  execFileSync("ffmpeg", ["-y", "-v", "error", "-ss", String(t0), "-t", String(t1 - t0), "-i", webm, "-vf", `${vf},split[a][b];[a]palettegen=max_colors=${mobile ? 96 : 96}[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`, "-loop", "0", `${out}${name}.gif`]);
  console.log(`${name}.gif`);
}

const only = process.env.ONLY;
for (const lang of ["en", "de"]) for (const mobile of [false]) if (!only || only === `${lang}-${mobile ? "handy" : "pc"}`) await scene(lang, mobile);
await browser.close();
server.close();
