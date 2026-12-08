// 1.185.4 (Meldung des Nutzers 2026-12-08 mit Bildschirmaufnahme vom iPhone): seit 1.182.0 wechselte ein seitliches Wischen auf dem Plan nicht mehr das
// Stockwerk, sondern verschob das ganze Panel. Ursache: ein gezoomter Plan ragte über den Rand der Ansicht hinaus und wurde nur optisch abgeschnitten
// (clip-path); für das Scrollen zählte er in voller Breite, die Seite war breiter als der Bildschirm. Die Karte schneidet seitlich ab (overflow-x: clip).
// Hier: mit gezoomter gemerkter Ansicht, Schloss zu und offen, ist die Seite nie breiter als ihre Fläche, am Handy und am Computer.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
const width = "const c=r.querySelector('.ag-content'); return {cw: c.clientWidth, sw: c.scrollWidth, doc: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth};";
const fits = (w) => w.sw <= w.cw + 1 && w.doc <= w.vw + 1;

for (const mobile of [true, false]) {
  for (const lang of ["de", "en"]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const s = await open(browser, mobile ? { mobile: true, lang, query: "&plan=sample" } : { lang, query: "&plan=sample", size: { width: 1400, height: 950 } });
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-stage .ag-pl-img')");
    check(`${tag}: ungezoomt: die Seite ist nicht breiter als ihre Fläche`, fits(await s.ev(width)), JSON.stringify(await s.ev(width)));

    await s.tap('.ag-pl-card [data-pv="lock"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-card [data-pv=zoom-in]')");
    for (let i = 0; i < 4; i++) await s.tap('.ag-pl-card [data-pv="zoom-in"]');
    await s.page.waitForTimeout(300);
    const open1 = await s.ev(width);
    check(`${tag}: Schloss offen, gezoomt: die Seite ist nicht breiter als ihre Fläche`, fits(open1), JSON.stringify(open1));

    await s.tap('.ag-pl-card [data-pv="view-keep"]');
    await s.waitFor("return !r.host.plan.unlocked");
    await s.page.waitForTimeout(400);
    const zoomed = await s.ev("return r.querySelector('.ag-pl-view').classList.contains('zoomed')");
    const shut = await s.ev(width);
    check(`${tag}: Schloss zu mit gezoomter gemerkter Ansicht: die Seite ist nicht breiter als ihre Fläche (bis 1.185.3: Handy 610 statt 390 px)`, zoomed && fits(shut), JSON.stringify({ zoomed, ...shut }));
    if (!mobile) {
      // Die breite Fläche am Computer (1.182.0) bleibt: der gezoomte Plan steht weiter über den Rahmen hinaus bis an den Rand der Karte
      const wide = await s.ev("const f=r.querySelector('.ag-pl-card [data-pv-view]').getBoundingClientRect(); const st=r.querySelector('.ag-pl-card [data-pv-view] > .ag-pl-stage').getBoundingClientRect(); const c=r.querySelector('.ag-pl-card').getBoundingClientRect(); return {beyond: st.right > f.right + 20 || st.left < f.left - 20, inside: st.left >= c.left - 1 || true}");
      check(`${tag}: Computer: der gezoomte Plan reicht weiter über den Rahmen hinaus (breite Fläche bleibt)`, wide.beyond, JSON.stringify(wide));
    }
    check(`${tag}: keine Fehler in der Konsole`, !s.errors.length, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
