// Maskierung (Review 2026-12-22, SEC-14): Namen, Meldungen und Texte von aussen dürfen nie als HTML im Panel oder in den Karten landen.
// ?taint=1 hängt im Nachbau an jeden solchen Text ein <img data-xss onerror>; feste Wege, keine Zufallsklicks.
import { check, done, launch, open } from "../lib.mjs";

const Q = "&hc=sample&groups=sample&dl=sample&monitor=1&watch=sample&routineevents=1&locks=1&selftest=problems&outage=1&mtargets=1&alarmunseen=1&hclog=sample&taint=1";
const VIEWS = [["overview", ""], ["log", ""], ["config", "sensors"], ["config", "system"], ["config", "actions"], ["config", "notify"]];
// Knopf, der eine Einzelansicht öffnet, und woran man sie erkennt
const DETAILS = { "config/sensors": ['[data-sen="detail"]', (mobile) => (mobile ? "#ag-sheet[open]" : ".ag-side")], "config/actions": ['[data-wf="edit"]', () => "dialog[open]"] };

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    for (const [tab, sub] of VIEWS) {
      const tag = `${lang}/${mobile ? "Handy" : "Desktop"} ${tab}${sub ? `/${sub}` : ""}`;
      const s = await open(browser, { mobile, lang, tab, prefs: sub ? { sub } : {}, query: Q });
      const clean = async (what) => {
        const dom = await s.ev("const e = r.querySelectorAll('[data-xss]'); return [e.length, e[0]?.parentElement.outerHTML.slice(0, 300) || '', (r.textContent.match(/onerror=/g) || []).length]");
        const ran = await s.sim("return window.__xss || 0");
        check(`${tag}: ${what}: kein fremdes HTML`, !dom[0] && !ran, `${dom[0]}/${ran} ${dom[1]}`);
        return dom[2];
      };
      const shown = await clean("Ansicht");
      check(`${tag}: der Text ist zu sehen (sonst prüft die Suite nichts)`, shown > 0, String(shown));
      const detail = DETAILS[`${tab}/${sub}`];
      if (detail) {
        await s.tap(detail[0]);
        check(`${tag}: Einzelansicht offen`, await s.waitFor(`return (r.querySelector('${detail[1](mobile)}')?.textContent || "").includes("onerror=")`));
        await clean("Einzelansicht");
      }
      await s.ctx.close();
    }
  }
}
await browser.close();
done();
