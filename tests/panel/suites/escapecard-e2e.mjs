// Maskierung in den Dashboard-Karten (Review 2026-12-22, SEC-14), wie escape-e2e.mjs für das Panel
import { check, DESKTOP, done, launch, MOBILE, PORT } from "../lib.mjs";
const PAY = `"'><img src=x data-xss onerror="window.__xss=(window.__xss||0)+1">`;
const b = await launch();
for (const [lang, mobile] of [["de", false], ["de", true], ["en", false], ["en", true]]) {
  const p = await (await b.newContext(mobile ? MOBILE : DESKTOP)).newPage();
  await p.goto(`http://127.0.0.1:${PORT}/card-sim.html?lang=${lang}&status=warn&selftest=1&hc=fail&code=1&ack=1`);
  await p.waitForFunction(() => window.__ready);
  for (const state of ["disarmed", "armed_away", "pending", "triggered"]) {
    const r = await p.evaluate(async ([P, st]) => {
      for (const s of Object.values(window.__states)) if (s.attributes.friendly_name && !s.attributes.friendly_name.includes("data-xss")) s.attributes.friendly_name += P;
      window.__setState("alarm_control_panel.wohnung", st, { changed_by: `M${P}`, armed_by: `M${P}`, arm_mode: st === "disarmed" ? null : "away", armed_at: new Date().toISOString(), triggered_by: st === "triggered" ? "binary_sensor.haustuer" : null });
      await new Promise((ok) => setTimeout(ok, 150));
      const roots = [...document.querySelectorAll("#dash > *")].map((c) => c.shadowRoot);
      return [roots.reduce((n, x) => n + x.querySelectorAll("[data-xss]").length, 0), window.__xss || 0, roots.reduce((n, x) => n + (x.textContent.match(/onerror=/g) || []).length, 0)];
    }, [PAY, state]);
    check(`${lang}/${mobile ? "Handy" : "Desktop"} Karten ${state}: kein fremdes HTML`, !r[0] && !r[1] && r[2] > 0, r.join("/"));
  }
}
await b.close();
done();
