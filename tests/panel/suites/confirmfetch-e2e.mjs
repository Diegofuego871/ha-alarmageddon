// Review LOG-37: Trifft während einer Rückfrage ein Abruf ein (alle 30 Sekunden, nach jedem Speichern), geschieht das Bestätigte trotzdem. Der Abruf
// baut einen unberührten Entwurf neu auf: gleicher Inhalt, neue Objekte; ein Vergleich über das Objekt hielt die Liste darum für geändert, und die
// rote Bestätigung blieb ohne Wirkung. Gegenprobe: hat sich die Liste wirklich geändert, geschieht weiter nichts.
// Echte Klicks und Taps: Aktion löschen, Gruppe verschieben (Pfeiltaste und Fenster), Aktionen übernehmen, Routine löschen.
import { check, done, launch, open } from "../lib.mjs";

const J = JSON.stringify;
const GROUP = { type: "group", mode: "until_disarmed", count: 3, steps: [{ type: "wait", seconds: 5 }] };

const browser = await launch();
// Die gewählte Anlage wird anderswo entfernt: das Panel behält sie noch eine Weile (REKEEP_TRIES Abrufe) und wählt dann die nächste. `prepare` macht deren
// Inhalt gleich (`first`: die gewählte, `next`: die nächste)
const gone = async (s, prepare) => {
  await s.sim(`const [first, next] = window.__systems; next.modes = [...first.modes]; ${prepare}; window.__systems.splice(0, 1); return 1`);
  await s.ev("const h = r.host; return (async () => { for (let i = 0; i < 25; i++) await h._fetch(); return 1; })()");
  await s.waitFor("return r.host._sel === 'e_garage'");
};
for (const [lang, mobile] of [["de", false], ["en", true]]) {
  for (const fetch of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}, ${fetch ? "mit Abruf während der Rückfrage" : "ohne Abruf"}`;
    // Rückfrage abwarten, den Abruf laufen lassen, bestätigen
    const confirm = async (s) => {
      if (!(await s.waitFor("return r.getElementById('ag-confirm').open"))) return false;
      if (fetch) await s.ev("return r.host._fetch().then(() => 1)");
      await s.tap('#ag-confirm [data-c="yes"]');
      return s.waitFor("return !r.getElementById('ag-confirm').open");
    };

    const s = await open(browser, { lang, mobile, tab: "config", prefs: { sub: "actions", trigger: "away" } });
    await s.waitFor("return r.querySelectorAll('.ag-wf-main .ag-wf-step').length > 1");
    const count = () => s.ev("return r.host.actions.steps('main').length");
    const before = await count();
    await s.tap('.ag-wf-main .ag-wf-step[data-index="0"] [data-wf="delete"]');
    check(`${tag}: Löschen einer Aktion fragt nach`, await confirm(s));
    check(`${tag}: die bestätigte Aktion ist weg`, await s.waitFor(`return r.host.actions.steps('main').length === ${before - 1}`), J([before, await count()]));

    // Gruppe "bis deaktiviert" am Anfang des Alarms: in einem anderen Bereich gibt es das nicht, darum die Rückfrage
    const withGroup = async () => {
      await s.sim("const w = window.__systems[0].workflows; w.away = [arg, ...(w.away || []).filter((x) => x.type !== 'group')]; return 1", GROUP);
      await s.ev("const a = r.host.actions; a.reset(); return r.host._fetch().then(() => { a.render(); return 1; })");
    };
    const moved = "const a = r.host.actions; return a.steps('after')[0]?.type === 'group' && a.steps('main')[0]?.type !== 'group'";
    await withGroup();
    await s.ev("r.host.actions._moveAcross(0, 'main', 'after', 0); return 1");
    check(`${tag}: eine Gruppe in einen anderen Bereich ziehen fragt nach`, await confirm(s));
    check(`${tag}: die gezogene Gruppe steht im anderen Bereich`, await s.waitFor(moved));
    await withGroup();
    await s.ev("const t = 'away'; r.host.actions._relocate({ trigger: t, zone: 'main', index: 0 }, { trigger: t, zone: 'after', at: 0 }, false); return 1");
    check(`${tag}: "Verschieben oder kopieren" mit einer Gruppe fragt nach`, await confirm(s));
    check(`${tag}: die verschobene Gruppe steht im anderen Bereich`, await s.waitFor(moved));
    await s.ev("r.host.actions.reset(); return 1");

    // Aktionen eines anderen Modus übernehmen: ersetzt die eigenen, darum die Rückfrage
    await s.sim("window.__systems[0].workflows.home = [{ type: 'wait', seconds: 3 }]; return 1");
    await s.ev("return r.host._fetch().then(() => 1)");
    await s.ev("r.host.actions._copyFrom('home'); return 1");
    check(`${tag}: "Aktionen übernehmen von" fragt nach`, await confirm(s));
    check(`${tag}: die Aktionen des anderen Modus stehen im Entwurf`, await s.waitFor("const a = r.host.actions; return a.dirtyCount() > 0 && JSON.stringify(a.steps('main')) === JSON.stringify(a.steps('main', 'home'))"));
    await s.ev("r.host.actions.reset(); return 1");

    // Gegenprobe: die Liste hat sich während der Rückfrage wirklich geändert (anderes Gerät), dann wird nichts entfernt
    if (fetch) {
      await s.ev("r.host.actions.render(); return 1");
      await s.waitFor("return r.querySelectorAll('.ag-wf-main .ag-wf-step').length > 1");
      await s.tap('.ag-wf-main .ag-wf-step[data-index="0"] [data-wf="delete"]');
      await s.waitFor("return r.getElementById('ag-confirm').open");
      await s.sim("const w = window.__systems[0].workflows; w.away = [{ type: 'wait', seconds: 77 }, ...w.away]; return 1");
      const now = await s.sim("return window.__systems[0].workflows.away.length");
      check(`${tag}: eine inzwischen andere Liste bleibt, wie sie ist`, (await confirm(s)) && (await count()) === now, J([now, await count()]));
    }
    check(`${tag}: Aktionen: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();

    // Gegenproben: gleicher Inhalt genügt nicht, es muss dieselbe Anlage und dieselbe Liste sein
    if (fetch) {
      const ways = {
        "Löschen": (x) => x.tap('.ag-wf-main .ag-wf-step[data-index="0"] [data-wf="delete"]'),
        "Ziehen": (x) => x.ev("r.host.actions._moveAcross(0, 'main', 'after', 0); return 1"),
        "Verschieben": (x) => x.ev("r.host.actions._relocate({ trigger: 'away', zone: 'main', index: 0 }, { trigger: 'away', zone: 'after', at: 0 }, false); return 1"),
      };
      const lists = (x) => x.ev("const a = r.host.actions; const d = a.ensureDraft(); return JSON.stringify([d.entry, a.steps('main', 'away'), a.steps('after', 'away'), a.dirtyCount()])");
      for (const [way, start] of Object.entries(ways)) {
        const first = way === "Löschen" ? { type: "wait", seconds: 5 } : GROUP; // nur eine Gruppe fragt beim Verschieben nach
        for (const [what, change] of [
          ["die gewählte Anlage verschwindet, die nächste hat dieselben Aktionen", (x) => gone(x, "next.workflows = JSON.parse(JSON.stringify(first.workflows))")],
          ["ein anderes Gerät löscht eine von zwei gleichen Aktionen", async (x) => { await x.sim("window.__systems[0].workflows.away.shift(); return 1"); await x.ev("return r.host._fetch().then(() => 1)"); }],
        ]) {
          const x = await open(browser, { lang, mobile, tab: "config", prefs: { sub: "actions", trigger: "away" } });
          await x.sim("window.__systems[0].workflows.away = [arg, arg, { type: 'wait', seconds: 9 }]; return 1", first);
          await x.ev("const a = r.host.actions; a.reset(); return r.host._fetch().then(() => { a.render(); return 1; })");
          await x.waitFor("return r.host.actions.steps('main', 'away').length === 3 && r.querySelectorAll('.ag-wf-main .ag-wf-step').length >= 3");
          await start(x);
          await x.waitFor("return r.getElementById('ag-confirm').open");
          await change(x);
          const now = await lists(x);
          await x.tap('#ag-confirm [data-c="yes"]');
          await x.waitFor("return !r.getElementById('ag-confirm').open");
          await x.page.waitForTimeout(150);
          const then = await lists(x);
          check(`${tag}: ${way}: ${what}: nichts wird entfernt`, now === then && JSON.parse(now)[1].length >= 2, J([now, then]));
          await x.ctx.close();
        }
      }
    }

    const q = await open(browser, { lang, mobile, tab: "config", prefs: { sub: "system" } });
    await q.tap('[data-sys="rt-open"]');
    await q.waitFor("return r.getElementById('ag-rtlist').open && r.querySelectorAll('#ag-rtlist .ag-rtrow').length > 1");
    const ids = () => q.ev("return r.host.systemUi.ensureDraft().routines.map((x) => x.id)");
    const [first, ...rest] = await ids();
    await q.tap('#ag-rtlist [data-sys="rt-del"][data-index="0"]');
    check(`${tag}: Löschen einer Routine fragt nach`, await confirm(q));
    check(`${tag}: die bestätigte Routine ist weg, die übrigen bleiben`, await q.waitFor(`return JSON.stringify(r.host.systemUi.ensureDraft().routines.map((x) => x.id)) === ${J(J(rest))}`), J([first, await ids()]));
    // Gegenprobe: während der Rückfrage verschwindet die Anlage, die nächste hat eine Routine mit derselben Kennung: sie bleibt
    if (fetch) {
      const last = rest[0];
      await q.tap('#ag-rtlist [data-sys="rt-del"][data-index="0"]');
      await q.waitFor("return r.getElementById('ag-confirm').open");
      await gone(q, "next.routines = JSON.parse(JSON.stringify(first.routines))");
      const kept = await q.ev("const d = r.host.systemUi.ensureDraft(); return [d.entry, d.routines.map((x) => x.id)]");
      await q.tap('#ag-confirm [data-c="yes"]');
      await q.waitFor("return !r.getElementById('ag-confirm').open");
      await q.page.waitForTimeout(150);
      const left = await q.ev("const d = r.host.systemUi.ensureDraft(); return [d.entry, d.routines.map((x) => x.id)]");
      check(`${tag}: die gewählte Anlage ist weg: die gleiche Routine der nächsten Anlage bleibt`, kept[0] === "e_garage" && kept[1].includes(last) && J(left) === J(kept), J([kept, left]));
    }
    check(`${tag}: Routinen: keine Fehler in der Konsole`, q.errors.length === 0, q.errors.join(" | "));
    await q.ctx.close();
  }
}
await browser.close();
done();
