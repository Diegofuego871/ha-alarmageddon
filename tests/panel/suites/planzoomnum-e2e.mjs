// Zoom-Feld des Plan-Editors (seit 1.184.0 etwas grösser: 36 px hoch, breiter, am Handy 16 px Schrift). Die Ansicht der Übersicht hatte in 1.184.0
// dasselbe Feld; seit 1.185.3 ist es dort wieder eine reine Zahl (Verdacht: ein auf dem iPhone hängender Fokus im Feld hielt das Neuzeichnen der Übersicht
// auf, das Wischen zwischen den Stockwerken war fehlerhaft). Ein neues Feld in der Ansicht nur nach Prüfung auf dem iPhone des Nutzers.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();

for (const mobile of [false, true]) {
  for (const lang of ["de", "en"]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const s = await open(browser, mobile ? { mobile: true, lang, query: "&plan=sample" } : { lang, query: "&plan=sample", size: { width: 1400, height: 950 } });
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-stage .ag-pl-img')");
    await s.tap('.ag-pl-card [data-pv="lock"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-card [data-pv-zoom]')");
    check(`${tag}: Ansicht: der Zoom zeigt eine Zahl, kein Eingabefeld (seit 1.185.3)`, await s.ev("return !r.querySelector('.ag-pl-card [data-pv-zoom] input') && r.querySelector('.ag-pl-card [data-pv-part=zoomlabel]').textContent.replace(/\\s/g, '') === '100%'"));

    await s.tap('.ag-pl-card [data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit [data-pe=\"zoom-value\"]')");
    const ed = await s.ev("const i=r.querySelector('#ag-planedit [data-pe=\"zoom-value\"]'); const l=i.closest('label').getBoundingClientRect(); return {h:l.height, w:i.getBoundingClientRect().width, fs:parseFloat(getComputedStyle(i).fontSize)}");
    check(`${tag}: Editor: das Feld ist 36 px hoch und breit genug, am Handy 16 px Schrift`, ed.h >= 35.5 && ed.w >= 41 && (!mobile || ed.fs >= 16), JSON.stringify(ed));
    check(`${tag}: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
