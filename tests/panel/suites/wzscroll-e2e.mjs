// 1.97.0 (Meldung des Nutzers 2026-11-28): jeder Schritt des Einrichtungsassistenten beginnt oben. Wer auf einer langen Seite weit nach unten
// gescrollt hat und mit "Weiter" (oder "Zurück", Schrittliste, Strich) wechselt, sieht die nächste Seite ab dem Anfang, nie in der Mitte
// (sonst läuft die Animation auf "Fertig" an der falschen Stelle). Je Sprache, Desktop und Handy; auch wenn ein Elternelement oder die Seite scrollt.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const s = await open(browser, { mobile, lang, query: "&wizard=open&wzstep=monitor&monitoron=1" });
    const stepIs = (st) => s.waitFor(`return r.querySelector('.ag-wz')?.dataset.step === ${JSON.stringify(st)} && !r.querySelector('.ag-wz-next[disabled]')`, 12000);
    // Zustand aller Scrollbereiche: Inhalt, Elternelemente, Seite
    const tops = () => s.ev("let el=r.host._content; const out=[]; while (el) { out.push(el.scrollTop || 0); el = el.parentElement || el.getRootNode?.().host || null; } return { chain: out, win: window.scrollY };");
    await stepIs("monitor");
    // Die Seite lang machen (der Nachbau hat auf dieser Seite wenig Inhalt) und ganz nach unten scrollen
    await s.ev("const c=r.host._content; c.style.paddingBottom='3000px'; c.scrollTop = c.scrollHeight;");
    await s.page.waitForTimeout(200);
    const before = await tops();
    check(`${tag}: vorher weit unten (Inhalt gescrollt)`, before.chain[0] > 300, JSON.stringify(before));
    await s.tap('[data-wz="next"]');
    check(`${tag}: "Fertig" beginnt oben (Inhalt)`, (await stepIs("done")) && (await s.waitFor("return r.host._content.scrollTop === 0", 3000)));
    await s.page.waitForTimeout(900);
    const after = await tops();
    check(`${tag}: nach 0,9 s noch oben, nichts anderes gescrollt`, after.chain.every((v) => v === 0) && after.win === 0, JSON.stringify(after));
    // Zurück, wieder gescrollt, über die Schrittliste/den Strich: ebenfalls oben
    await s.ev("const c=r.host._content; c.scrollTop = c.scrollHeight;");
    await s.page.waitForTimeout(200);
    await s.tap('[data-wz="back"]');
    check(`${tag}: "Zurück" beginnt ebenfalls oben`, (await stepIs("monitor")) && (await s.waitFor("return r.host._content.scrollTop === 0", 3000)));
    check(`${tag}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
