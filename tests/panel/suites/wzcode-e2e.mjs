// 2.18.0 (Meldung des Nutzers 2026-12-15): im Einrichtungsassistenten einer Anlage flog man nach "Code hinzufügen" aus dem Assistenten, und das Panel
// stand auf einer anderen Anlage. Ursache: der Server lädt die Anlage nach dem Speichern des Codes neu, für einen Augenblick fehlt sie in "data"; das
// Panel wählte dann die erste andere Anlage und der Assistent schloss sich. Der Nachbau lässt die Anlage nach add_code kurz fehlen (&codereload=ms).
// Je Sprache, Desktop und Handy, echte Klicks/Taps.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const s = await open(browser, { mobile, lang, query: "&wizard=open&wzstep=code&codereload=1800", prefs: { system: "e_haus" } });
    await s.waitFor("return r.querySelector('.ag-wz')?.dataset.step === 'code' && r.host._sel === 'e_haus'", 15000);
    await s.tap('[data-wz="code-add"]');
    await s.waitFor("return r.getElementById('ag-codeform')?.open === true || !!r.querySelector('dialog[open] [data-sys=\"code-save\"]')", 8000);
    await s.ev(`const d = r.querySelector('dialog[open]'); const set = (k, v) => { const el = d.querySelector('[data-key="' + k + '"]'); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
      set('name', 'Testperson'); set('code', '482915'); set('code2', '482915'); return 1`);
    await s.tap('dialog[open] [data-sys="code-save"]');
    await s.waitFor("return !r.querySelector('dialog[open]')", 8000);
    // Während die Anlage fehlt und danach: der Assistent bleibt offen, auf demselben Schritt und derselben Anlage
    const seen = [];
    for (let i = 0; i < 12; i++) {
      seen.push(await s.ev("return { wz: !!r.host.wizard.active, step: r.host.wizard.step, sel: r.host._sel, frame: !!r.querySelector('.ag-wz') }"));
      await s.page.waitForTimeout(250);
    }
    const bad = seen.filter((x) => !x.wz || !x.frame || x.step !== "code" || x.sel !== "e_haus");
    check(`${tag}: nach "Code hinzufügen" bleibt der Assistent offen, auf "Code" und auf der Anlage "Haus", auch während sie neu lädt`, bad.length === 0, JSON.stringify(bad[0] || seen.at(-1)));
    const listed = await s.waitFor("return r.querySelector('.ag-wz')?.textContent.includes('Testperson')", 8000);
    check(`${tag}: der neue Code steht danach im Schritt`, listed);
    check(`${tag}: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
