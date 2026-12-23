// Review LOG-31: ein abgeschalteter Modus behält seine Sensoren, auch wenn danach die Sensoren gespeichert werden, auch mit einem Entwurf, der schon
// vor dem Umschalten offen war. Entfernt man einen Sensor aus der Anlage, verschwindet er auch aus dem abgeschalteten Modus.
import { check, done, launch, open } from "../lib.mjs";

const J = JSON.stringify;
const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const s = await open(browser, { mobile, lang, tab: "config" });
    const zone = (m) => s.sim(`return [...window.__systems[0].zones.${m}].sort()`);
    const saves = () => s.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/save_zones')");
    // Modus "Nacht" umschalten und speichern, zurück zu "Sensoren"
    const night = async () => {
      await s.tap('[data-sub="system"]');
      await s.waitFor("return !!r.querySelector('[data-sys=\"mode\"][data-mode=\"night\"]')");
      await s.tap('[data-sys="mode"][data-mode="night"]');
      await s.tap('[data-sys="save"]');
      await s.waitFor("return r.host.systemUi.dirtyCount() === 0 && !r.host._wait", 30000);
      await s.tap('[data-sub="sensors"]');
      await s.waitFor("return !!r.querySelector('[data-sen=\"save\"]')");
    };
    const save = async () => {
      const n = (await saves()).length;
      await s.tap('[data-sen="save"]');
      await s.page.waitForTimeout(100);
      const ok = await s.waitFor("return r.host.sensors.dirtyCount() === 0 && !r.host.sensors.saving && !r.host._wait", 30000);
      return ok && (await saves()).length === n + 1;
    };
    // Eine kleine Änderung an "Anwesend", damit es etwas zu speichern gibt
    const change = () => s.ev("const u=r.host.sensors; const d=u.ensureDraft(); const id=[...d.zones.away][0]; u.setZone(id, 'home', !d.zones.home.has(id)); u.render(); return id");

    const before = await zone("night");
    check(`${tag}: Ausgangslage: Nacht hat Sensoren`, before.length > 1, J(before));
    await night();
    await change();
    check(`${tag}: Nacht aus: Sensoren gespeichert`, await save());
    check(`${tag}: Nacht aus, Sensoren gespeichert: die Zone von Nacht ist unverändert`, J(await zone("night")) === J(before), J(await zone("night")));
    check(`${tag}: die abgeschaltete Zone steht nie bei den aktiven`, await s.ev("const y=r.host._system(); return !('night' in y.zones) && y.zones_off.night.length > 1"));

    // Entwurf offen, dann Nacht wieder ein, dann speichern
    await change();
    await night();
    check(`${tag}: der Entwurf blieb offen`, await s.ev("return r.host.sensors.dirtyCount() > 0"));
    check(`${tag}: Nacht wieder an, offener Entwurf gespeichert`, await save());
    check(`${tag}: danach hat Nacht alle ihre Sensoren`, J(await zone("night")) === J(before), J(await zone("night")));

    // Nacht aus, einen Sensor aus der Anlage entfernen: er ist auch aus Nacht weg, die übrigen bleiben
    await night();
    await s.ev(`r.host.sensors.removeSensor(${J(before[0])}); r.host.sensors.render(); return 1`);
    check(`${tag}: Sensor entfernt und gespeichert`, await save());
    check(`${tag}: der entfernte Sensor ist auch aus dem abgeschalteten Modus weg, die übrigen bleiben`, J(await zone("night")) === J(before.slice(1)), J(await zone("night")));
    check(`${tag}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
