// 1.152.0: Schalter "Plan auf dem Dashboard für alle Benutzer zeigen" im Kapitel "Allgemein" unter Konfiguration › Anlage (Ort mit dem Nutzer
// abgesprochen 2026-12-05): unter der Akzentfarbe, Symbol, Schalter, Text; Standard aus, ein Entwurf mit "Speichern" wie jeder Schalter der Seite.
import { check, done, launch, open } from "../lib.mjs";

const TITLE = { de: "Plan auf dem Dashboard für alle Benutzer zeigen", en: "Show the floor plan on the dashboard to all users" };
const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const s = await open(browser, { mobile, lang, tab: "config", prefs: { sub: "system" } });
    await s.waitFor("return !!r.querySelector('.ag-plancardrow')");
    const row = await s.ev(`const c=[...r.querySelectorAll('.ag-chap')].find((x) => x.querySelector('.ag-accrow')); const rows=[...c.querySelectorAll('.ag-card > .ag-setrow')]; const p=c.querySelector('.ag-plancardrow'); const ic=p.querySelector('.ag-oav').getBoundingClientRect(), t=p.querySelector('[data-sys="plan-card"]').getBoundingClientRect(), x=p.querySelector('.ag-settx').getBoundingClientRect(); return { beforeLang: rows[rows.indexOf(p) + 1] === c.querySelector('.ag-langrow'), afterAcc: rows.indexOf(p) === rows.findIndex((e) => e.classList.contains('ag-accrow')) + 1, title: p.querySelector('b').textContent.trim(), on: p.querySelector('[data-sys="plan-card"]').getAttribute('aria-checked'), order: ic.left < t.left && t.right <= x.left + 1, near: x.left - t.right < 40, unsaved: !!p.querySelector('.ag-unsaved') }`);
    check(`${tag}: Zeile im Kapitel "Allgemein" zwischen Akzentfarbe und Sprache (2.42.0), Standard aus, [Symbol][Schalter][Text]`, row.beforeLang && row.afterAcc && row.title === TITLE[lang] && row.on === "false" && row.order && row.near && !row.unsaved, JSON.stringify(row));
    await s.tap('[data-sys="plan-card"]');
    const dirty = await s.ev(`const p=r.querySelector('.ag-plancardrow'); return { on: p.querySelector('[data-sys="plan-card"]').getAttribute('aria-checked'), unsaved: !!p.querySelector('.ag-unsaved'), saveOn: !r.querySelector('[data-sys="save"]').disabled }`);
    check(`${tag}: Antippen schaltet im Entwurf ein, "Noch nicht gespeichert", Speichern frei, Server noch aus`, dirty.on === "true" && dirty.unsaved && dirty.saveOn && !(await s.sim("return window.__systems[0].plan_card === true")), JSON.stringify(dirty));
    await s.tap('[data-sys="save"]');
    check(`${tag}: gespeichert: die Anlage gibt den Plan frei, die Marke ist weg`, await s.waitFor("return !r.querySelector('.ag-plancardrow .ag-unsaved') && r.querySelector('[data-sys=\"plan-card\"]').getAttribute('aria-checked') === 'true'") && await s.sim("return window.__systems[0].plan_card === true"));
    await s.tap('[data-sys="plan-card"]');
    await s.tap('[data-sys="save"]');
    check(`${tag}: wieder aus und gespeichert: der Plan ist nicht mehr freigegeben`, await s.waitFor("return !r.querySelector('.ag-plancardrow .ag-unsaved') && r.querySelector('[data-sys=\"plan-card\"]').getAttribute('aria-checked') === 'false'") && await s.sim("return window.__systems[0].plan_card === false"));
    check(`${tag}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
