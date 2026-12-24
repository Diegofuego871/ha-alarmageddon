// 2.42.0 (Wunsch des Nutzers 2026-12-24): Sprache wählen unter Konfiguration › Anlage › Allgemein, Standard "Automatisch" (wie Home Assistant). Gilt für
// Panel, Dashboard-Karten und Meldungen, für alle Anlagen und Benutzer. SHOTS=1 legt Bilder der Zeile ab.
import { launch, open, check, done, outDir, PORT } from "../lib.mjs";

const J = JSON.stringify;
const browser = await launch();
const SEL = "r.querySelector('select[data-sys=\"lang\"]')";
const TAB = "return r.querySelector('.ag-tabs [data-tab=\"config\"]').textContent.trim()";
const choose = (s, v) => s.ev(`const e=${SEL}; e.value=arg; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return e.value`, v);
const page = async (lang, mobile) => {
  const s = await open(browser, { lang, mobile, tab: "config" });
  await s.waitFor("return !!r.querySelector('[data-sub=\"system\"]')");
  await s.ev("r.querySelector('[data-sub=\"system\"]').click(); return 1");
  await s.waitFor(`return !!${SEL}`);
  return s;
};

for (const mobile of [false, true]) {
  const tag = mobile ? "Handy" : "Desktop";
  const s = await page("de", mobile);
  check(`${tag}: Standard ist "Automatisch", dazu jede Sprache mit ihrem eigenen Namen`,
    J(await s.ev(`return [${SEL}.value, [...${SEL}.options].map((o) => o.text)]`)) === J(["auto", ["Automatisch", "Deutsch", "English", "Español", "Français", "Italiano", "Русский"]]));
  check(`${tag}: Symbol da, ohne Änderung kein "Noch nicht gespeichert"`, await s.ev("const p=r.querySelector('.ag-langrow .ag-ic path')?.getBBox(); return p?.width > 10 && !r.querySelector('.ag-langrow .ag-unsaved')"));
  const box = await s.ev(`const e=${SEL}.getBoundingClientRect(); const c=${SEL}.closest('.ag-card').getBoundingClientRect(); return [e.left >= c.left, e.right <= c.right, e.height]`);
  check(`${tag}: die Auswahl liegt in der Karte${mobile ? " und ist gross genug zum Tippen" : ""}`, box[0] && box[1] && box[2] >= (mobile ? 40 : 30), J(box));
  if (process.env.SHOTS) {
    await s.ev(`${SEL}.closest('.ag-card').scrollIntoView({ block: 'center' }); return 1`);
    await s.page.waitForTimeout(300);
    await s.page.screenshot({ path: `${outDir}langpick-${mobile ? "handy" : "pc"}.png` });
  }
  await choose(s, "fr");
  check(`${tag}: die Wahl ist zuerst ein Entwurf, das Panel bleibt deutsch`, await s.waitFor("return !r.querySelector('.ag-foot [data-sys=\"save\"]').disabled && r.querySelector('.ag-langrow .ag-unsaved').checkVisibility()") && (await s.ev(TAB)).startsWith("Konfig"), await s.ev(TAB));
  await choose(s, "auto");
  check(`${tag}: zurück auf "Automatisch" ist keine Änderung`, await s.ev("return r.querySelector('.ag-foot [data-sys=\"save\"]').disabled && !r.querySelector('.ag-langrow .ag-unsaved')"));
  await choose(s, "fr");
  await s.ev("r.querySelector('.ag-foot [data-sys=\"save\"]').click(); return 1");
  check(`${tag}: nach "Speichern" spricht das ganze Panel Französisch`, await s.waitFor("return /^Config/.test(r.querySelector('.ag-tabs [data-tab=\"config\"]').textContent.trim())", 8000), await s.ev(TAB));
  check(`${tag}: gespeichert wird nur die Sprache`, J(await s.sim("return (window.__displayCalls || []).map(({ type, language, ...x }) => [language, Object.keys(x).filter((k) => k !== 'id')])")) === J([["fr", []]]), J(await s.sim("return window.__displayCalls")));
  check(`${tag}: Datum und Uhrzeit folgen, mit dem Land von Home Assistant`, (await s.ev("return r.host._locale")) === "fr-CH", await s.ev("return r.host._locale"));
  check(`${tag}: die Auswahl steht auf Französisch`, await s.waitFor(`return ${SEL}?.value === 'fr' && !r.host.systemUi.dirtyCount()`), await s.ev(`return ${SEL}?.value`));
  // Andere Sprache an einem anderen Gerät gewählt: mit dem nächsten Abruf folgt das Panel
  await s.sim("window.__language = 'en'; return 1");
  await s.ev("r.host._fetch(); return 1");
  check(`${tag}: eine Wahl an einem anderen Gerät kommt mit dem nächsten Abruf`, await s.waitFor("return r.host._lang === 'en' && r.host._locale === 'en-CH' && /^Config/.test(r.querySelector('.ag-tabs [data-tab=\"config\"]').textContent.trim())", 8000));
  await s.sim("window.__language = 'auto'; return 1");
  await s.ev("r.host._fetch(); return 1");
  check(`${tag}: "Automatisch" führt zurück zur Sprache von Home Assistant`, await s.waitFor("return r.host._lang === 'de' && r.host._locale === 'de' && /^Konfig/.test(r.querySelector('.ag-tabs [data-tab=\"config\"]').textContent.trim())", 8000), await s.ev(TAB));
  check(`${tag}: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}

// Gemerkt je Browser: das Panel steht schon vor der ersten Antwort in der gewählten Sprache da; ein fremder Wert im Speicher ändert nichts
for (const [stored, want] of [["it", "it"], ["__proto__", "de"], ["<b>", "de"]]) {
  const s = await open(browser, { lang: "de" });
  await s.frame.evaluate((v) => localStorage.setItem("alarmageddon.language", v), stored);
  const got = await s.ev("const h=r.host; const d=h._data; h._data=null; h._syncLang(false); const x=h._lang; h._data=d; h._syncLang(false); return x");
  check(`im Browser gemerkt "${stored}": vor der ersten Antwort ${want}`, got === want, got);
  await s.ctx.close();
}

// Scheitert das Speichern, bleibt die Wahl als Entwurf stehen und das Panel in seiner Sprache
{
  const s = await page("de", false);
  await s.sim("window.__failDisplay = true; return 1");
  await choose(s, "es");
  await s.ev("r.querySelector('.ag-foot [data-sys=\"save\"]').click(); return 1");
  check("Speichern gescheitert: Meldung, Wahl bleibt, Panel bleibt deutsch", await s.waitFor(`return !!r.querySelector('.ag-foot .ag-err') && ${SEL}.value === 'es' && r.host._lang === 'de'`, 8000));
  await s.ctx.close();
}

// Dashboard-Karten: die Wahl steht als Attribut an der Alarmanlage, darum folgen sie auch bei Benutzern ohne Administratorrechte
{
  const p = await browser.newPage({ viewport: { width: 900, height: 900 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(`http://127.0.0.1:${PORT}/card-sim.html?lang=de&admin=0`);
  const HOME = "document.querySelector('alarmageddon-card')?.shadowRoot?.querySelector('[data-mode=\"home\"]')?.innerText.trim()";
  const says = (text) => p.waitForFunction(`${HOME} === ${J(text)}`, null, { timeout: 8000 }).then(() => true, () => false);
  const put = (state, attrs) => p.evaluate(([st, at]) => window.__setState("alarm_control_panel.wohnung", st, at), [state, attrs]);
  check("Karte: ohne Wahl wie Home Assistant", await says("Anwesend"), await p.evaluate(HOME));
  await put("disarmed", { language: "fr" });
  check("Karte: folgt der Wahl", await says("Maison"), await p.evaluate(HOME));
  check("Karte: Datum und Uhrzeit auch", (await p.evaluate("document.querySelector('alarmageddon-card')._locale")) === "fr-CH");
  await p.evaluate(() => { const c = document.querySelector("alarmageddon-card"); const h = c.hass; c.hass = { ...h, states: { ...h.states, "alarm_control_panel.wohnung": { ...h.states["alarm_control_panel.wohnung"], state: "unavailable", attributes: {} } } }; });
  check("Karte: ist die Anlage nicht erreichbar, bleibt die Sprache", (await p.evaluate("document.querySelector('alarmageddon-card')._lang")) === "fr");
  await put("disarmed", { language: "xx" });
  check("Karte: ein unbekannter Wert zählt nicht", await says("Anwesend"), await p.evaluate(HOME));
  check("Karte: keine Fehler", errors.length === 0, errors.join(" | "));
  await p.close();
}
await browser.close();
done();
