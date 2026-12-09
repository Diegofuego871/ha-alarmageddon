// 1.187.1 (Meldung des Nutzers 2026-12-09, Bildschirmfoto am iPhone): tippt man am Handy auf das Zoom-Feld unter dem Plan, deckte die Tastatur die
// Steuerzeile zu. Das Panel steht in einem iframe fester Höhe; iOS schiebt das Feld darum nicht selbst hoch. Jetzt rollt das Panel die Zeile knapp über
// die Tastatur (common.js keepAboveKeyboard), in der Übersicht, im Editor und in der Dashboard-Karte. Die Tastatur wird nachgestellt: die sichtbare Fläche
// des obersten Fensters (visualViewport) wird kleiner und meldet "resize", wie es iOS tut.
import { check, done, launch, open, PORT } from "../lib.mjs";

const browser = await launch();
const KB = 340; // Höhe der nachgestellten Tastatur in px
const GAP = 12;

// Ersetzt visualViewport des obersten Fensters durch eine Nachbildung, deren Höhe der Test setzt
const FAKE = `(() => {
  const t = new EventTarget();
  t.offsetTop = 0; t.offsetLeft = 0; t.scale = 1; t.width = window.innerWidth; t.height = window.innerHeight;
  Object.defineProperty(window, "visualViewport", { value: t, configurable: true });
  window.__kb = (px) => { t.height = window.innerHeight - px; t.dispatchEvent(new Event("resize")); };
  return true;
})()`;

for (const lang of ["de", "en"]) {
  // ----- Übersicht und Editor im Panel (iframe) -----
  const s = await open(browser, { mobile: true, lang, query: "&plan=sample" });
  await s.sim(`return ${FAKE}`);
  const frameTop = await s.sim("return document.querySelector('#panel-frame').getBoundingClientRect().top");
  const visBottom = await s.sim(`return window.innerHeight - ${KB}`);
  await s.tap('[data-list-layout="plan"]');
  await s.waitFor("return !!r.querySelector('.ag-pl-stage .ag-pl-img')");
  await s.tap('.ag-pl-card [data-pv="lock"]');
  const field = '.ag-pl-card [data-pv="zoom-value"]';
  await s.waitFor(`return !!r.querySelector(${JSON.stringify(field)})`);
  const rowBottom = (sel) => s.ev(`return r.querySelector(${JSON.stringify(sel)}).closest('.ag-pl-ctl').getBoundingClientRect().bottom`);
  const before = await rowBottom(field);
  check(`${lang}: Ausgangslage: die Zeile stünde unter der Tastatur`, before + frameTop > visBottom, `${before + frameTop} > ${visBottom}`);

  await s.tap(field);
  await s.sim(`window.__kb(${KB}); return true`);
  await s.page.waitForTimeout(900);
  const after = await rowBottom(field);
  const focus = await s.ev(`return r.querySelector(${JSON.stringify(field)}).matches(':focus')`);
  check(`${lang}: Übersicht: Tastatur offen: die Zeile mit dem Feld steht knapp über der Tastatur, das Feld behält den Fokus`, focus && after + frameTop <= visBottom - GAP + 1 && after + frameTop >= visBottom - GAP - 40, `${after + frameTop} / ${visBottom}`);
  await s.page.keyboard.type("150");
  await s.page.keyboard.press("Enter");
  await s.sim("window.__kb(0); return true");
  await s.page.waitForTimeout(300);
  const pad = await s.ev(`return r.querySelector(${JSON.stringify(field)}).closest('.ag-pl-ctl').style.marginBottom`);
  check(`${lang}: Übersicht: nach Enter gilt der Zoom (150) und der Abstand unter der Zeile ist wieder weg`, (await s.ev(`return r.querySelector(${JSON.stringify(field)}).value`)) === "150" && !pad, pad);

  // Editor
  await s.tap('.ag-pl-card [data-pv="edit"]');
  const efield = '#ag-planedit [data-pe="zoom-value"]';
  await s.waitFor(`return !!r.querySelector(${JSON.stringify(efield)})`);
  await s.page.waitForTimeout(400);
  const eb = await rowBottom(efield);
  await s.tap(efield);
  await s.sim(`window.__kb(${KB}); return true`);
  await s.page.waitForTimeout(900);
  const ea = await rowBottom(efield);
  const efocus = await s.ev(`return r.querySelector(${JSON.stringify(efield)}).matches(':focus')`);
  check(`${lang}: Editor: Tastatur offen: die Zeile steht über der Tastatur (vorher ${Math.round(eb + frameTop)}), das Feld behält den Fokus`, efocus && ea + frameTop <= visBottom - GAP + 1, `${ea + frameTop} / ${visBottom}`);
  await s.page.keyboard.press("Enter");
  await s.sim("window.__kb(0); return true");
  check(`${lang}: keine Fehler in der Konsole (Panel)`, s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();

  // ----- Computer: nichts verschiebt sich (keine Bildschirmtastatur, Maus) -----
  const d = await open(browser, { lang, query: "&plan=sample", size: { width: 1400, height: 950 } });
  await d.sim(`return ${FAKE}`);
  await d.tap('[data-list-layout="plan"]');
  await d.waitFor("return !!r.querySelector('.ag-pl-stage .ag-pl-img')");
  await d.tap('.ag-pl-card [data-pv="lock"]');
  await d.waitFor(`return !!r.querySelector(${JSON.stringify(field)})`);
  await d.tap(field);
  await d.page.waitForTimeout(300);
  const top0 = await d.ev("return r.querySelector('.ag-content').scrollTop");
  await d.sim("window.__kb(300); return true");
  await d.page.waitForTimeout(900);
  const top1 = await d.ev(`return [r.querySelector('.ag-content').scrollTop, r.querySelector(${JSON.stringify(field)}).closest('.ag-pl-ctl').style.marginBottom]`);
  check(`${lang}: Computer (Maus): nichts rollt, kein Abstand`, top1[0] === top0 && !top1[1], JSON.stringify(top1));
  await d.ctx.close();

  // ----- Dashboard-Karte (ohne iframe, die Seite rollt) -----
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${PORT}/ha-sim.html?lang=${lang}&plan=sample&dash=plancard&admin=0&plancard=1`);
  const C = 'document.querySelector("alarmageddon-plan-card").shadowRoot';
  await page.waitForFunction(() => window.__ready, null, { timeout: 10000 });
  await page.waitForFunction(`!!document.querySelector("alarmageddon-plan-card")?.shadowRoot?.querySelector('.ag-pl-stage .ag-pl-mk')`, null, { timeout: 10000 });
  await page.evaluate(FAKE);
  await page.evaluate(`${C}.querySelector('.ag-pl-card [data-pv="lock"]').click()`);
  await page.waitForFunction(`!!${C}.querySelector('[data-pv="zoom-value"]')`);
  // Die Karte steht unten: die Seite bekommt Platz darüber, damit die Zeile zuerst unter der Tastatur liegt
  await page.evaluate(`document.body.style.paddingTop = "420px"; true`);
  const cvis = await page.evaluate(`window.innerHeight - ${KB}`);
  const cb = await page.evaluate(`${C}.querySelector('.ag-pl-ctl').getBoundingClientRect().bottom`);
  await (await page.evaluateHandle(`${C}.querySelector('[data-pv="zoom-value"]')`)).asElement().tap();
  await page.evaluate(`window.__kb(${KB})`);
  await page.waitForTimeout(900);
  const ca = await page.evaluate(`${C}.querySelector('.ag-pl-ctl').getBoundingClientRect().bottom`);
  check(`${lang}: Dashboard-Karte: Tastatur offen: die Zeile steht über der Tastatur (vorher ${Math.round(cb)})`, cb > cvis && ca <= cvis - GAP + 1, `${ca} / ${cvis}`);
  check(`${lang}: keine Fehler in der Konsole (Karte)`, errors.length === 0, errors.join(" | "));
  await ctx.close();
}
await browser.close();
done();
