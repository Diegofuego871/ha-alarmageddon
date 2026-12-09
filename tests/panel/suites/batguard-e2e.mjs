// 1.188.0 (Wunsch des Nutzers 2026-12-09): ein Messfehler im Batteriestand (plötzlich 3 % statt 80 %) färbt im Panel und in der Karte fürs Dashboard
// nichts orange, solange der Server (battery_guard.py) ihn nicht bestätigt hat. Das Panel liest den Stand weiter aus hass.states und nimmt den
// glaubwürdigen Stand des Servers (`battery_levels`), wenn der Wert mindestens BATTERY_JUMP Punkte darunter liegt. Ein Anstieg gilt sofort.
// Je Sprache, Computer und Handy; die Karte im Nachbau eines Dashboards.
import { check, done, launch, open, PORT } from "../lib.mjs";

const J = JSON.stringify;
const SENSOR = "binary_sensor.fenster_kueche";
const BAT = "sensor.fenster_kueche_batterie";
const browser = await launch();

for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const s = await open(browser, { mobile, lang, query: "&plan=sample" });
    await s.sim(`window.__batteryLevels = { ${J(BAT)}: 80 }; window.__setState(${J(BAT)}, "80", { device_class: "battery", unit_of_measurement: "%" }); return true`);
    await s.ev("return r.host._fetch().then(() => true)");
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-stage .ag-pl-mk')");
    const look = () => s.ev(`const mk = r.querySelector('[data-pv=mark][data-entity=${J(SENSOR)}]');
      return { value: r.host._battery(${J(SENSOR)}), bat: !!mk?.querySelector('.ag-pl-bat'), mark: !!mk }`);
    const settle = () => s.page.waitForTimeout(2600); // länger als SOFT_MS: die Batterie ist sicher neu gezeichnet
    let x = await look();
    check(`${tag}: Ausgangslage: 80 %, keine Batterie-Marke auf dem Plan`, x.mark && x.value === 80 && !x.bat, J(x));

    // Messfehler: Home Assistant meldet 3 %, der Server hält 80 %
    await s.sim(`window.__setState(${J(BAT)}, "3", { device_class: "battery", unit_of_measurement: "%" }); return true`);
    await settle();
    x = await look();
    check(`${tag}: Messfehler (3 %): das Panel zeigt weiter 80 %, der Sensor auf dem Plan bleibt ohne orange Batterie`, x.value === 80 && !x.bat, J(x));

    // Auch bevor der Server die Meldung kennt: liegt sein letzter Stand mindestens 25 Punkte darüber, gilt er
    await s.ev("return r.host._fetch().then(() => true)");
    await settle();
    x = await look();
    check(`${tag}: nach dem Nachladen weiter 80 %`, x.value === 80 && !x.bat, J(x));

    // Bestätigt: der Server nennt 3 %, jetzt orange
    await s.sim(`window.__batteryLevels = { ${J(BAT)}: 3 }; return true`);
    await s.ev("return r.host._fetch().then(() => true)");
    await settle();
    x = await look();
    check(`${tag}: bestätigt (Server 3 %): 3 % und die orange Batterie auf dem Plan`, x.value === 3 && x.bat, J(x));

    // Batteriewechsel: ein Anstieg gilt sofort, ohne auf den Server zu warten
    await s.sim(`window.__setState(${J(BAT)}, "100", { device_class: "battery", unit_of_measurement: "%" }); return true`);
    // Batteriewerte zeichnet das Panel gesammelt neu (höchstens alle SOFT_MS)
    await s.waitFor(`return !r.querySelector('[data-pv=mark][data-entity=${J(SENSOR)}] .ag-pl-bat')`, 12000);
    x = await look();
    check(`${tag}: Batteriewechsel (100 %) gilt sofort`, x.value === 100 && !x.bat, J(x));

    // Ein kleiner Abfall (unter 25 Punkten) gilt sofort
    await s.sim(`window.__batteryLevels = { ${J(BAT)}: 30 }; window.__setState(${J(BAT)}, "12", { device_class: "battery", unit_of_measurement: "%" }); return true`);
    await s.ev("return r.host._fetch().then(() => true)");
    await settle();
    x = await look();
    check(`${tag}: kleiner Abfall (30 % auf 12 %) gilt sofort und ist schwach`, x.value === 12 && x.bat, J(x));
    check(`${tag}: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }

  // ----- Karte fürs Dashboard: dieselbe Regel mit dem Stand aus plan_view -----
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(([bat]) => { window.__batteryLevels = { [bat]: 80 }; }, [BAT]);
  await page.goto(`http://127.0.0.1:${PORT}/ha-sim.html?lang=${lang}&plan=sample&dash=plancard&admin=0&plancard=1`);
  await page.waitForFunction(() => window.__ready, null, { timeout: 10000 });
  const C = 'document.querySelector("alarmageddon-plan-card")';
  await page.waitForFunction(`!!${C}?.shadowRoot?.querySelector('.ag-pl-stage .ag-pl-mk')`, null, { timeout: 10000 });
  await page.evaluate(`window.__setState(${J(BAT)}, "3", { device_class: "battery", unit_of_measurement: "%" })`);
  await page.waitForTimeout(1200);
  const card = await page.evaluate(`({ value: ${C}._battery(${J(SENSOR)}), bat: !!${C}.shadowRoot.querySelector('[data-pv=mark][data-entity=${J(SENSOR)}] .ag-pl-bat') })`);
  check(`${lang}: Karte fürs Dashboard: Messfehler (3 %) zeigt weiter 80 %, keine orange Batterie`, card.value === 80 && !card.bat, J(card));
  check(`${lang}: Karte: keine Fehler in der Konsole`, errors.length === 0, errors.join(" | "));
  await ctx.close();
}
await browser.close();
done();
