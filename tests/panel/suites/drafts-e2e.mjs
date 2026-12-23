// Entwürfe der Konfiguration (2.40.0): der Reiter "Aktionen" mit abgeschaltetem "Abwesend" (Review LOG-34). Je Sprache, Desktop und Handy.
import { check, done, launch, open } from "../lib.mjs";

const J = JSON.stringify;
const TEXT = {
  de: { ask: "Änderungen verwerfen?", where: "Konfiguration" },
  en: { ask: "Discard changes?", where: "Configuration" },
};
const browser = await launch();

for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const t = TEXT[lang];
    // Das Haus ohne "Abwesend"; sein Ablauf für "Abwesend" bleibt beim Server gespeichert. `patch`: weitere Felder der Anlage
    const without = async (patch) => {
      const s = await open(browser, { lang, mobile, tab: "overview", prefs: { sub: "actions" } });
      await s.sim("Object.assign(window.__systems.find((x) => x.entry_id === 'e_haus'), { modes: ['home', 'night'] }, arg); return 1", patch);
      await s.ev("return r.host._fetch().then(() => 1)");
      await s.tap('[data-tab="config"]');
      await s.waitFor("return !!r.querySelector('.ag-wf [data-wf=\"end-on\"]')");
      return s;
    };
    const notify = [{ type: "notify", critical: false, targets: [] }];

    // ----- LOG-34: "Einstellungen pro Modus" an, "Abwesend" abgeschaltet, kein Reiter gewählt -----
    {
      const s = await without({ workflows: { away: notify, night: notify } });
      const st = await s.ev("const a = r.host.actions; return { trigger: a.trigger, perMode: a.draft.perMode, on: [...r.querySelectorAll('.ag-wf-head [data-trigger].on')].map((b) => b.dataset.trigger), dirty: a.dirtyCount() }");
      check(`${tag}: ohne "Abwesend" ist der erste vorhandene Modus gewählt und hervorgehoben`, st.perMode && st.trigger === "home" && J(st.on) === J(["home"]) && st.dirty === 0, J(st));
      await s.tap('.ag-wf [data-wf="end-on"]');
      await s.waitFor("return r.host.actions.dirtyCount() > 0");
      await s.sim("window.__calls.length = 0; return 1");
      await s.tap('.ag-foot [data-wf="save"]');
      await s.waitFor("return r.host.actions.saveState === 'saved'", 5000);
      const sent = await s.sim("return window.__calls.find((c) => c.type === 'alarmageddon/save_workflows')");
      check(`${tag}: die Änderung geht mit dem gezeigten Modus an den Server, der abgeschaltete geht nicht mit`, sent?.workflow_end?.home?.send === false && !("away" in (sent?.workflows || {})) && !("away" in (sent?.workflow_end || {})), J(sent?.workflow_end));
      check(`${tag}: nach dem Speichern steht der Schalter weiter auf "aus"`, await s.waitFor("return r.host.actions.trigger === 'home' && r.host.actions.dirtyCount() === 0 && !r.querySelector('.ag-wf [data-wf=\"end-on\"]').classList.contains('on')", 5000));
      // Die Standardansicht setzt den Auslöser auf "Abwesend" zurück: auch danach gilt ein vorhandener Modus
      await s.ev("const h = r.host; h.list.view.home = { mode: 'overview', layout: 'last' }; h._goHome(true); return 1");
      await s.waitFor("return r.host._tab === 'overview'");
      await s.tap('[data-tab="config"]');
      await s.tap('[data-sub="actions"]');
      check(`${tag}: ebenso nach der Rückkehr zur Standardansicht`, await s.waitFor("return r.host.actions.trigger === 'home' && !!r.querySelector('.ag-wf-head [data-trigger=\"home\"].on')"));
      check(`${tag}: LOG-34: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
      await s.ctx.close();
    }
    // Mit "Abwesend" bleibt es der Standard
    {
      const s = await open(browser, { lang, mobile, tab: "config", prefs: { sub: "actions" } });
      await s.waitFor("return !!r.querySelector('.ag-wf-head [data-trigger].on')");
      check(`${tag}: mit "Abwesend" beginnt der Reiter weiter dort`, await s.ev("return r.host.actions.trigger === 'away'"));
      await s.ctx.close();
    }
  }
}
await browser.close();
done();
