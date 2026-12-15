// 2.18.0 (Entscheid des Nutzers 2026-12-15, Review PSHELL-12): die Modusleiste der Bedienteil-Karte nutzt denselben Baustein wie Panel und Plan-Karte
// (seg.js): die Kapsel steht beim gewählten Modus, gleitet beim Wechsel, lässt sich mit dem Finger greifen und zum anderen Modus ziehen (Loslassen
// wählt ihn wie ein Tipp). Desktop und Handy.
import { check, done, launch, PORT } from "../lib.mjs";

const browser = await launch();
for (const mobile of [false, true]) {
  const tag = mobile ? "Handy" : "Desktop";
  const size = mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1200, height: 800 } };
  const ctx = await browser.newContext(size);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${PORT}/card-sim.html?lang=de&theme=light`);
  await page.waitForFunction(() => window.__ready, null, { timeout: 8000 });
  const ev = (code) => page.evaluate(new Function(`const r = document.querySelectorAll('#dash > *')[0].shadowRoot; ${code}`));
  await page.waitForTimeout(400);
  const fit = () => ev(`const b = r.querySelector('.ag-seg > button.on'), p = r.querySelector('.ag-seg > .ag-pill'); if (!b || !p) return null;
    const q = b.getBoundingClientRect(), k = p.getBoundingClientRect(); return { mode: b.dataset.mode, dx: Math.round(Math.abs(q.left - k.left)), dw: Math.round(Math.abs(q.width - k.width)) }`);
  const first = await fit();
  check(`${tag}: die Kapsel steht beim gewählten Modus`, first && first.dx <= 1 && first.dw <= 1, JSON.stringify(first));
  await page.evaluate(() => (window.__calls = []));
  await ev(`const b = r.querySelector('.ag-seg > button.on'), to = r.querySelector('.ag-seg > button[data-mode="away"]');
    const q = b.getBoundingClientRect(), t = to.getBoundingClientRect(); const x0 = q.left + q.width / 2, y0 = q.top + q.height / 2, W = t.left + t.width / 2 - x0;
    const o = (x, y) => ({ bubbles: true, composed: true, pointerId: 32, pointerType: 'touch', isPrimary: true, button: 0, clientX: x, clientY: y });
    b.dispatchEvent(new PointerEvent('pointerdown', o(x0, y0)));
    for (let i = 1; i <= 8; i++) window.dispatchEvent(new PointerEvent('pointermove', o(x0 + W * i / 8, y0)));
    window.__mid = (() => { const p = r.querySelector('.ag-seg > .ag-pill').getBoundingClientRect(); return Math.round(p.left - q.left); })();
    window.dispatchEvent(new PointerEvent('pointerup', o(x0 + W, y0)));
    return 1`);
  const mid = await page.evaluate(() => window.__mid);
  check(`${tag}: mit dem Finger folgt die Kapsel dem Ziehen`, mid > 20, String(mid));
  await page.waitForTimeout(600);
  const calls = await page.evaluate(() => window.__calls.map((c) => c.service));
  check(`${tag}: Loslassen über "Abwesend" wählt ihn wie ein Tipp`, calls.length === 1 && calls[0] === "alarm_arm_away", JSON.stringify(calls));
  const after = await fit();
  check(`${tag}: danach steht die Kapsel beim neuen Modus`, after && after.mode === "away" && after.dx <= 1, JSON.stringify(after));
  check(`${tag}: keine Fehler der Seite`, errors.length === 0, errors.join(" | "));
  await ctx.close();
}
await browser.close();
done();
