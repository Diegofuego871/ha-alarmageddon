// Entwürfe der Konfiguration (2.40.0): der Reiter "Aktionen" mit abgeschaltetem "Abwesend" (Review LOG-34) und mit einem gespeicherten Ablauf eines
// abgeschalteten Modus (Review LOG-35), und die Rückfrage beim Wechsel der Anlage ausserhalb der Konfiguration (Review LOG-36). Je Sprache, Desktop und Handy.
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

    // ----- LOG-35: alle Abläufe gleich, der abgeschaltete Modus hat noch einen gespeicherten Ablauf -----
    {
      const s = await without({ always_enabled: false, workflows: { away: notify }, workflows_armed: { away: notify }, workflows_after: { always: notify } });
      const st = await s.ev("const a = r.host.actions; return { perMode: a.draft.perMode, dirty: a.dirtyCount(), dot: r.querySelector('[data-sub=\"actions\"]').classList.contains('has-edit'), main: r.querySelector('[data-tab=\"config\"]').classList.contains('has-edit'), save: r.querySelector('.ag-foot [data-wf=\"save\"]').disabled }");
      check(`${tag}: ein gespeicherter Ablauf eines abgeschalteten Modus ist keine offene Änderung`, st.perMode === false && st.dirty === 0 && !st.dot && !st.main && st.save === true, J(st));
      // Der unberührte Entwurf folgt dem Server (Änderung an einem anderen Gerät)
      await s.sim("window.__systems.find((x) => x.entry_id === 'e_haus').workflows = { away: arg, home: arg, night: arg }; return 1", notify);
      await s.ev("return r.host._fetch().then(() => 1)");
      check(`${tag}: der unberührte Entwurf folgt einer Änderung von einem anderen Gerät`, await s.waitFor("return r.host.actions.ensureDraft().wf.home?.length === 1 && r.host.actions.dirtyCount() === 0"));
      // Eine echte Änderung zählt weiter, und nach dem Speichern ist wieder nichts offen
      await s.tap('.ag-wf [data-wf="end-on"]');
      check(`${tag}: eine echte Änderung zählt weiter`, await s.waitFor("return r.host.actions.dirtyCount() === 2 && r.querySelector('[data-sub=\"actions\"]').classList.contains('has-edit')"), String(await s.ev("return r.host.actions.dirtyCount()")));
      await s.tap('.ag-foot [data-wf="save"]');
      await s.waitFor("return r.host.actions.saveState === 'saved'", 5000);
      await s.ev("return r.host._fetch().then(() => 1)");
      check(`${tag}: nach dem Speichern ist nichts mehr offen, der Ablauf des abgeschalteten Modus geht nicht mit`, await s.waitFor("return r.host.actions.dirtyCount() === 0 && !r.querySelector('[data-sub=\"actions\"]').classList.contains('has-edit')", 5000)
        && !("away" in (await s.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/save_workflows').slice(-1)[0].workflows"))));
      check(`${tag}: LOG-35: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
      await s.ctx.close();
    }

    // ----- LOG-36: Wechsel der Anlage in Übersicht und Protokoll mit offenen Änderungen -----
    {
      const s = await open(browser, { lang, mobile, tab: "config", query: "&monitor=1", prefs: { sub: "actions" } });
      const pick = (entry) => s.ev("const e = r.querySelector('[data-act=\"system\"]'); e.value = arg; e.dispatchEvent(new Event('change', { bubbles: true })); return 1", entry);
      const asked = () => s.ev("return r.getElementById('ag-discard').open");
      const leaves = () => s.ev("const ev = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(ev); return ev.defaultPrevented");
      const change = async () => {
        await s.tap('[data-tab="config"]').catch(() => {});
        await s.waitFor("return !!r.querySelector('.ag-wf [data-wf=\"end-on\"]')");
        await s.tap('.ag-wf [data-wf="end-on"]');
        await s.waitFor("return r.host.actions.dirtyCount() > 0");
      };
      await s.waitFor("return !!r.querySelector('.ag-wf [data-wf=\"end-on\"]')");
      check(`${tag}: ohne offene Änderung warnt der Browser beim Verlassen der Seite nicht`, (await leaves()) === false);
      for (const tab of ["overview", "log"]) {
        const where = tab === "log" ? "Protokoll" : "Übersicht";
        await change();
        await s.tap(`[data-tab="${tab}"]`);
        await s.waitFor(`return r.host._tab === '${tab}' && !!r.querySelector('[data-act="system"]')`);
        check(`${tag}: ${where}: der Wechsel des Reiters selbst fragt nicht`, !(await asked()));
        check(`${tag}: ${where}: beim Verlassen der Seite warnt der Browser`, (await leaves()) === true);
        await pick("e_garage");
        const dlg = await s.ev("const d = r.getElementById('ag-discard'); const q = d.getBoundingClientRect(); return { open: d.open, text: d.innerText, sel: r.host._sel, fit: q.left >= 0 && q.right <= innerWidth && q.top >= 0 && q.bottom <= innerHeight }");
        check(`${tag}: ${where}: eine andere Anlage fragt vor dem Verwerfen und nennt, wo die Änderungen sind`, dlg.open && dlg.text.includes(t.ask) && dlg.text.includes(t.where) && dlg.sel === "e_haus" && dlg.fit, J(dlg));
        if (!dlg.open) break;
        await s.tap('#ag-discard [data-act="keep"]');
        check(`${tag}: ${where}: "Weiter bearbeiten": Anlage und Änderung bleiben`, await s.waitFor("return !r.getElementById('ag-discard').open && r.host._sel === 'e_haus' && r.host.actions.dirtyCount() > 0 && r.querySelector('[data-act=\"system\"]').value === 'e_haus'"));
        await pick("e_garage");
        await s.waitFor("return r.getElementById('ag-discard').open");
        await s.tap('#ag-discard [data-act="discard"]');
        check(`${tag}: ${where}: "Verwerfen" wechselt die Anlage`, await s.waitFor(`return r.host._sel === 'e_garage' && r.host.actions.dirtyCount() === 0 && r.host._tab === '${tab}'`));
        await pick("e_haus");
        check(`${tag}: ${where}: ohne offene Änderung wechselt sie ohne Rückfrage`, (await s.ev("return r.host._sel === 'e_haus'")) && !(await asked()));
      }
      // Sprünge aus der Übersicht: zu einer Regel oder einem Ort einer anderen Anlage fragt, in derselben Anlage nie
      await change();
      await s.tap('[data-tab="overview"]');
      await s.ev("r.host.openMonitorRule('e_garage', 'm_x'); return 1");
      check(`${tag}: Sprung zu einer Regel einer anderen Anlage fragt`, (await asked()) && (await s.ev("return r.host._sel === 'e_haus'")));
      if (await asked()) await s.tap('#ag-discard [data-act="keep"]');
      await s.ev("r.host.openPlace('sensors', 'e_garage'); return 1");
      check(`${tag}: ebenso der Sprung zu den Sensoren einer anderen Anlage`, (await asked()) && (await s.ev("return r.host._sel === 'e_haus'")));
      if (await asked()) await s.tap('#ag-discard [data-act="keep"]');
      await s.ev("r.host.openPlace('sensors', 'e_haus'); return 1");
      check(`${tag}: in derselben Anlage fragt kein Sprung, der Entwurf bleibt`, !(await asked()) && (await s.ev("return r.host._tab === 'config' && r.host.actions.dirtyCount() > 0")));
      // Rückkehr zur Standardansicht: verwirft nichts und fragt nichts; mit offenen Änderungen bleibt das Panel, wo es ist
      await s.ev("const h = r.host; h.list.view.home = { mode: 'overview', layout: 'last' }; h._goHome(true); return 1");
      check(`${tag}: die Standardansicht wartet mit offenen Änderungen und fragt nicht`, !(await asked()) && (await s.ev("return r.host._tab === 'config' && r.host.actions.dirtyCount() > 0")));
      await s.ev("r.host._resetConfig(); r.host._tab = 'overview'; r.host._render(); return 1");
      // Eben gespeichert, die neuen Daten sind noch unterwegs: nichts ist offen, also fragt auch nichts (jede Seite der Konfiguration)
      for (const [sub, ui, change1, save] of [
        ["sensors", "sensors", '[data-sen="permode"]', '[data-sen="save"]'],
        ["system", "systemUi", '[data-sys="permode"]', '[data-sys="save"]'],
        ["actions", "actions", '.ag-wf [data-wf="end-on"]', '[data-wf="save"]'],
        ["notify", "notify", '[data-nt="permode"]', '[data-nt="save"]'],
      ]) {
        await s.tap('[data-tab="config"]');
        await s.tap(`[data-sub="${sub}"]`);
        await s.waitFor(`return !!r.querySelector('${change1}')`);
        await s.ev(`r.querySelector('${change1}').click(); return 1`);
        const open1 = await s.waitFor(`return r.host.${ui}.dirtyCount() > 0`, 2000);
        await s.sim("window.__delay = { ...(window.__delay || {}), 'alarmageddon/data': 1500 }; return 1");
        await s.ev(`r.querySelector('${save}').click(); return 1`);
        const saved = await s.waitFor(`return !r.host.${ui}.saving && r.host.${ui}.saveState === 'saved'`, 6000);
        await s.tap('[data-tab="overview"]');
        await pick("e_garage");
        check(`${tag}: eben gespeichert (${sub}), neue Daten unterwegs: der Wechsel der Anlage fragt nicht`, open1 && saved && !(await asked()) && (await s.ev("return r.host._sel === 'e_garage'")), J([open1, saved, await asked(), await s.ev("return r.host._sel")]));
        if (await asked()) await s.tap('#ag-discard [data-act="discard"]');
        await s.sim("window.__delay = {}; return 1");
        await s.page.waitForTimeout(1700); // die verspäteten Daten sind da
        check(`${tag}: auch danach ist nichts offen (${sub})`, !(await s.ev("return r.host._dirty()")));
        await pick("e_haus");
        if (await asked()) await s.tap('#ag-discard [data-act="discard"]');
      }
      check(`${tag}: LOG-36: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
      await s.ctx.close();
    }
  }
}
await browser.close();
done();
