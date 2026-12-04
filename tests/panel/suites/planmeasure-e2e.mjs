// 1.128.0: Messwerte auf dem Plan. Ein Messwert der Überwachung steht als Wert im Rahmen auf dem Plan (kein Symbol), ein Tipp öffnet das
// Mini-Fenster mit Wert und "Aktualisiert"; orange, solange eine Regel der Überwachung für ihn ausgelöst ist; im Editor wie jeder Sensor.
import { check, done, launch, open, outDir } from "../lib.mjs";

const HUM = "sensor.keller_luftfeuchtigkeit";
const TEMP = "sensor.kuehlschrank_temperatur";
const J = JSON.stringify;
const T = { de: { value: "Wert", updated: "Aktualisiert", rule: "Regel ausgelöst", gone: "nicht erreichbar" }, en: { value: "Value", updated: "Updated", rule: "Rule triggered", gone: "unavailable" } };

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const t = T[lang];
    const s = await open(browser, { mobile, lang, query: "&plan=sample&monitor=1&planmeasure=1", ...(mobile ? {} : { size: { width: 1400, height: 950 } }) });
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-stage .ag-pl-mk')");
    const floorOf = async (id) => { await s.ev(`const b=[...r.querySelectorAll('[data-pv="floor"], [data-pl-floor]')].find((x) => x.dataset.id === ${J(id)}); if (b) b.click(); return 1`); };
    const mark = (id) => s.ev(`const b=r.querySelector('.ag-pl-stage [data-pv="mark"][data-entity="${id}"]'); if(!b) return null; const c=getComputedStyle(b); const q=b.getBoundingClientRect(); return { text: b.querySelector('[data-pl-val]')?.textContent || '', svg: !!b.querySelector('svg'), cls: b.className, w: Math.round(q.width), h: Math.round(q.height), border: c.borderTopWidth !== '0px' && c.borderTopStyle !== 'none', label: b.getAttribute('aria-label') }`);

    // ----- Erdgeschoss: Temperatur des Kühlschranks -----
    await s.waitFor(`return !!r.querySelector('.ag-pl-stage [data-pv="mark"][data-entity="${TEMP}"]') || !!r.querySelector('.ag-pl-floors, [data-pv="floor"]')`);
    if (!(await mark(TEMP))) await floorOf("fl_aaaaaaaa0002");
    await s.waitFor(`return !!r.querySelector('.ag-pl-stage [data-pv="mark"][data-entity="${TEMP}"]')`);
    const m1 = await mark(TEMP);
    check(`${tag}: der Messwert steht als Wert im Rahmen auf dem Plan, ohne Symbol`, /^5[.,]4 °C$/.test(m1.text) && !m1.svg && m1.border && m1.cls.includes("val") && m1.w > m1.h && m1.label.includes("5"), J(m1));
    await s.page.screenshot({ path: `${outDir}planmeasure-${lang}-${mobile ? "mobile" : "desktop"}.png` });
    check(`${tag}: ohne Tipp ist kein Mini-Fenster da`, await s.ev("return !r.querySelector('.ag-pl-tip')"));
    await s.tap(`.ag-pl-stage [data-pv="mark"][data-entity="${TEMP}"]`);
    await s.waitFor("return !!r.querySelector('.ag-pl-tip')");
    const tip = await s.ev("const x=r.querySelector('.ag-pl-tip'); return { name: x.querySelector('b').textContent, lines: [...x.querySelectorAll('.ag-pl-tipline')].map((l) => l.textContent.replace(/\\s+/g, ' ').trim()), val: x.querySelector('[data-pl-tipval]')?.textContent || '', upd: x.querySelector('[data-pl-tipupd]')?.textContent || '', open: !!x.querySelector('[data-act=\"more\"]') }");
    check(`${tag}: das Mini-Fenster nennt den aktuellen Wert und wann er aktualisiert wurde, mit "Öffnen"`, tip.name.includes("Kühlschrank") && /^5[.,]4 °C$/.test(tip.val) && tip.upd.length > 0 && tip.lines.some((l) => l.startsWith(t.value)) && tip.lines.some((l) => l.startsWith(t.updated)) && tip.open, J(tip));
    await s.page.screenshot({ path: `${outDir}planmeasure-tip-${lang}-${mobile ? "mobile" : "desktop"}.png` });

    // ----- Neuer Wert: Rahmen und Fenster folgen -----
    await s.sim(`window.__setState("${TEMP}", "6.8", { device_class: "temperature", unit_of_measurement: "°C", friendly_name: "Kühlschrank Temperatur" })`);
    check(`${tag}: ein neuer Wert erscheint im Rahmen`, await s.waitFor(`return /^6[.,]8 °C$/.test(r.querySelector('.ag-pl-stage [data-pv="mark"][data-entity="${TEMP}"] [data-pl-val]')?.textContent || '')`, 8000), J(await mark(TEMP)));
    await s.ev("r.querySelector('.ag-pl-tip [data-pv=\"tip-close\"]')?.click(); return 1");

    // ----- Regel der Überwachung ausgelöst: orange, nie rot -----
    await s.sim(`window.__systems[0].monitor_active = { ...(window.__systems[0].monitor_active || {}), m_test: { since: new Date().toISOString(), entity_id: "${TEMP}" } }`);
    await s.frame.evaluate(() => document.querySelector("alarmageddon-panel")._fetch());
    check(`${tag}: mit ausgelöster Regel ist der Rahmen orange wie die Überwachung (seit 1.135.0 Klasse rule, nie die Farbe der Bewegung, nie rot)`, await s.waitFor(`const c=r.querySelector('.ag-pl-stage [data-pv="mark"][data-entity="${TEMP}"]')?.className || ''; return / rule /.test(' ' + c + ' ') && !/ warn /.test(' ' + c + ' ') && !/ alarm /.test(' ' + c + ' ')`), J(await mark(TEMP)));
    await s.tap(`.ag-pl-stage [data-pv="mark"][data-entity="${TEMP}"]`);
    await s.waitFor("return !!r.querySelector('.ag-pl-tip')");
    check(`${tag}: das Mini-Fenster nennt die ausgelöste Regel`, await s.ev(`return r.querySelector('.ag-pl-tip').textContent.includes(${J(t.rule)})`));
    await s.ev("r.querySelector('.ag-pl-tip [data-pv=\"tip-close\"]')?.click(); return 1");

    // ----- Nicht erreichbar: grau gestrichelt, kein Wert -----
    await s.sim(`window.__setState("${TEMP}", "unavailable", { device_class: "temperature", unit_of_measurement: "°C", friendly_name: "Kühlschrank Temperatur" })`);
    check(`${tag}: nicht erreichbar: gestrichelt, statt eines Werts ein Strich`, await s.waitFor(`const b=r.querySelector('.ag-pl-stage [data-pv="mark"][data-entity="${TEMP}"]'); return !!b && / gone /.test(' ' + b.className + ' ') && b.querySelector('[data-pl-val]').textContent === '–'`, 8000), J(await mark(TEMP)));
    await s.sim(`window.__setState("${TEMP}", "5.4", { device_class: "temperature", unit_of_measurement: "°C", friendly_name: "Kühlschrank Temperatur" })`);

    // ----- Editor: Messwerte wie Sensoren (Liste, Marke, Form) -----
    if (!mobile) {
      await s.tap('[data-pv="edit"], [data-act="plan-edit"]');
      await s.waitFor("return r.getElementById('ag-planedit').open");
      const ed = await s.ev(`const d=r.getElementById('ag-planedit'); const mk=d.querySelector('[data-pe-mark="${TEMP}"]'); return { mark: !!mk, val: mk?.querySelector('[data-pl-val]')?.textContent || '', text: d.textContent.includes('Kühlschrank') }`);
      check(`${tag}: im Editor steht der Messwert auf dem Plan (als Wert) und in der Liste der Sensoren`, ed.mark && /°C$/.test(ed.val), J(ed));
    }
    check(`${tag}: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
    await s.page.context().close();
  }
}
await browser.close();
done();
