// 2.44.0 (Wunsch des Nutzers 2026-12-29): Fenster "Aktionen testen". Vollbild am Computer und am Handy, alle Phasen mit fester Meldung, Phase, Gruppe und Schritt einzeln
// an- und abwählbar, Lauf mit Stand je Schritt, Ergebnis mit Ursache und "Nochmal". Geprüft wird auch, was gesendet wird, und dass nie etwas gespeichert ist.
import { readFileSync, writeFileSync } from "node:fs";
import { check, done, launch, open, outDir } from "../lib.mjs";

// Was das Panel sendet, gibt tests/test_testrun.py genau so dem Server. Nachführen: TR_PAYLOADS=1 node run.mjs testrun-e2e.mjs
const FILE = new URL("../testrun-payloads.json", import.meta.url);
const PAYLOADS = process.env.TR_PAYLOADS ? {} : JSON.parse(readFileSync(FILE, "utf8"));

const W = "#ag-testrun";
const FITS = `const d=r.querySelector('${W}'); return [...d.querySelectorAll('button, b, small, span, .ag-tr-ph')].filter((e) => e.offsetParent && !e.matches('.ag-sr')).filter((e) => { const b=e.getBoundingClientRect(); return b.right > innerWidth + 1 || b.left < -1 || (e.matches('.ag-btn, .ag-tr-chip, .ag-seg button') && e.scrollWidth > e.clientWidth + 1); }).map((e) => e.className + ' ' + e.textContent.slice(0, 30)).join(' | ')`;
const act = (entity, more = {}) => ({ type: "action", action: `${entity.split(".")[0]}.turn_on`, target: [entity], data: {}, wait: false, ...more });
const FLOWS = {
  workflows: [{ type: "notify" }, { type: "wait", seconds: 30 }, { type: "group", name: "Sirene", mode: "until_disarmed", wait: false, steps: [act("siren.flur"), act("light.flur"), act("light.wohnzimmer", { off: true })] }, act("light.kueche", { off: true })],
  workflows_after: [act("light.flur")], workflows_armed: [act("light.flur"), act("light.wohnzimmer")], workflows_disarmed: [act("light.wohnzimmer")], workflows_report: [], workflows_arming: [], workflows_entry: [],
};

const browser = await launch();
const langs = process.env.TR_LANGS ? process.env.TR_LANGS.split(",") : ["de", "en"];
for (const lang of langs) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const s = await open(browser, { mobile, lang, tab: "config" });
    const shot = (name) => s.page.screenshot({ path: `${outDir}testrun-${name}-${lang}-${mobile ? "handy" : "desktop"}.png` });
    const view = (sel) => s.ev("const e=r.querySelector(arg); if (!e) throw new Error('nicht gefunden: ' + arg); e.scrollIntoView({ block: 'center' }); return 1", sel);
    const tap = async (sel) => { await view(sel); await s.tap(sel); };
    const checked = (sel) => s.ev("return r.querySelector(arg)?.getAttribute('aria-checked')", sel);
    const calls = (type) => s.sim(`return window.__calls.filter((c) => c.type === 'alarmageddon/${type}')`);
    const unfold = async (key) => { if (await s.ev("return r.querySelector(arg).getAttribute('aria-expanded')", `${W} [data-wf="tp-open"][data-phase="${key}"]`) === "false") await tap(`${W} [data-wf="tp-open"][data-phase="${key}"]`); };
    const row = (ref) => `${W} [data-refs="${ref}"].ag-tr-row`;
    const phase = (key) => `${W} [data-fk="p-${key}"]`;
    const view2 = (name) => s.waitFor(`return r.host.actions.testrun.s?.view === '${name}'`);
    const openIt = async () => {
      await s.waitFor("return !!r.querySelector('.ag-foot [data-wf=\"test\"]:not([disabled])')");
      await s.tap('.ag-foot [data-wf="test"]');
      await s.waitFor("return r.getElementById('ag-testrun').open");
    };
    await s.tap('[data-sub="actions"]');
    await s.waitFor("return !!r.querySelector('.ag-wf-main .ag-wf-step')");
    await s.sim(`const x=window.__systems.find((v) => v.entry_id === 'e_haus'); const f=${JSON.stringify(FLOWS)}; for (const [k, v] of Object.entries(f)) x[k] = { ...(x[k] || {}), away: v }; return 1`);
    await s.ev("const t=r.querySelector('.ag-wf-head [data-trigger=\"away\"]'); t?.click(); r.host.actions.reset?.(); return r.host._fetch().then(() => 1)");
    await s.waitFor("return !!r.querySelector('.ag-wf-main > .ag-wf-group')");

    // ----- Knopf -----
    await s.page.waitForTimeout(700); // der Reiter gleitet herein
    check(`${tag}: der Knopf trägt Symbol und Text und ragt nicht hinaus`, await s.ev("const b=r.querySelector('.ag-foot [data-wf=\"test\"]'); const x=b.getBoundingClientRect(); return !!b.querySelector('svg') && b.textContent.trim().length > 5 && x.right <= innerWidth && x.left >= 0 && b.scrollWidth <= b.clientWidth + 1 && x.height < 50 && [...r.querySelectorAll('.ag-foot > .ag-undobtn')].every((u) => Math.abs(u.getBoundingClientRect().top + u.offsetHeight / 2 - x.top - x.height / 2) < 3)"));
    await shot("knopf");
    // Kein Knopf überdeckt je eine Auswahl, in keiner Breite (auf Deutsch lag "Aktionen testen" bei 1280 px über "Alle Phasen")
    if (!mobile) {
      const size = s.page.viewportSize();
      for (const width of [900, 1024, 1180, 1280, 1440, 1920]) {
        await s.page.setViewportSize({ width, height: size.height });
        await s.page.waitForTimeout(300);
        const bad = await s.ev("const f=r.querySelector('.ag-foot'); const k=[...f.querySelectorAll('button, select, .ag-steady')].filter((x) => x.offsetParent).map((x) => [x.textContent.trim().slice(0, 20), x.getBoundingClientRect()]); return k.flatMap(([n, a], i) => [...(a.right > innerWidth + 1 ? [n + ' hinaus'] : []), ...k.slice(i + 1).filter(([, c]) => a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1).map(([m]) => n + ' / ' + m)]).join(' | ')");
        check(`${tag}: Fusszeile bei ${width} px ohne Überdeckung`, bad === "", bad);
      }
      await s.page.setViewportSize(size);
      await s.page.waitForTimeout(300);
    }

    // ----- Auswahl -----
    await openIt();
    check(`${tag}: Vollbild bis an jeden Rand`, await s.ev(`const b=r.querySelector('${W}').getBoundingClientRect(); return b.left === 0 && b.top === 0 && Math.abs(b.width - innerWidth) < 1 && Math.abs(b.height - innerHeight) < 1`));
    check(`${tag}: das Öffnen startet nichts`, !(await calls("test_run")).length);
    const phases = await s.ev(`return [...r.querySelectorAll('${W} .ag-tr-ph')].map((p) => p.dataset.phase).join()`);
    check(`${tag}: alle Phasen mit Inhalt, in der Reihenfolge des Ablaufs`, phases === "armed,report,entry,alarm,end,disarmed" || phases === "armed,report,alarm,end,disarmed", phases);
    check(`${tag}: am Handy zugeklappt, am Computer offen und in zwei Spalten`, await s.ev(`const o=r.querySelectorAll('${W} .ag-tr-ph.open').length; const c=[...r.querySelectorAll('${W} .ag-tr-col')].map((x) => Math.round(x.getBoundingClientRect().left)); return arg ? o === 0 && c[0] === c[1] : o >= 5 && c[1] > c[0] + 200`, mobile));
    check(`${tag}: alles vorgewählt`, await checked(`${W} [data-fk="all"]`) === "true");
    check(`${tag}: nichts ragt hinaus (zu)`, (await s.ev(FITS)) === "", await s.ev(FITS));
    await shot("auswahl");
    if (mobile) await s.tap(`${W} [data-wf="tp-expand"]`);
    check(`${tag}: nichts ragt hinaus (alles offen)`, (await s.ev(FITS)) === "", await s.ev(FITS));
    check(`${tag}: ein deaktivierter Schritt lässt sich nicht wählen, auch nicht in der Gruppe`, await s.ev(`const o=[...r.querySelectorAll('${W} .ag-tr-row.off')]; return o.length === 2 && o.every((x) => x.tagName === 'DIV' && x.querySelector('.ag-offpill'))`));
    // Am Computer bleibt es, wo es ist: weder am Titel verschieben noch am Rand kleiner ziehen
    if (!mobile) {
      const size = s.page.viewportSize();
      for (const [name, x, y] of [["am Titel", 300, 30], ["am rechten Rand", size.width - 2, 400], ["am unteren Rand", 500, size.height - 2]]) {
        await s.page.mouse.move(x, y);
        await s.page.mouse.down();
        await s.page.mouse.move(x - 120, y - 90, { steps: 6 });
        await s.page.mouse.up();
        const box = await s.ev(`const b=r.querySelector('${W}').getBoundingClientRect(); return [b.left, b.top, b.width - innerWidth, b.height - innerHeight].map(Math.round).join()`);
        check(`${tag}: Ziehen ${name} bewegt das Vollbild nicht`, box === "0,0,0,0", box);
      }
    }
    const total = await s.ev("const t=r.host.actions.testrun; return t._all().length");
    // Gruppe als Ganzes und ihre Schritte einzeln (Wunsch des Nutzers)
    const group = row("alarm:2:0 alarm:2:1");
    await tap(row("alarm:2:1"));
    check(`${tag}: ein Schritt der Gruppe abgewählt: Gruppe, Phase und "Alle Phasen" halb`, await checked(group) === "mixed" && await checked(phase("alarm")) === "mixed" && await checked(`${W} [data-fk="all"]`) === "mixed");
    await tap(group);
    check(`${tag}: ein Tipp auf die Gruppe wählt sie ganz`, await checked(group) === "true" && await checked(row("alarm:2:0")) === "true" && await checked(row("alarm:2:1")) === "true");
    await tap(group);
    check(`${tag}: der nächste wählt sie ganz ab`, await checked(group) === "false" && await checked(row("alarm:2:0")) === "false" && await checked(row("alarm:2:1")) === "false");
    await tap(row("alarm:2:1"));
    const inDisarmed = await s.ev("return r.host.actions.testrun.s.phases.find((p) => p.key === 'disarmed').leaves.length");
    await tap(phase("disarmed"));
    await tap(row("armed:0"));
    check(`${tag}: die Fusszeile zählt mit`, await s.ev(`return r.querySelector('${W} .ag-tr-count').textContent`).then((x) => x.includes(`${total - 2 - inDisarmed} `)), await s.ev(`return r.querySelector('${W} .ag-tr-count').textContent`));
    const focus = await s.ev("return r.activeElement?.dataset?.fk || ''");
    check(`${tag}: der Fokus bleibt beim Zeichnen`, focus === "r-armed:0", focus);
    await s.ev(`r.querySelector('${W} [data-fk="p-alarm"]').scrollIntoView({ block: 'start' }); return 1`);
    await shot("abgewaehlt");

    // ----- Lauf: Schritt für Schritt -----
    await s.sim("window.__trms = 1500; window.__trfail = { 'alarm:2:1': { reason: 'unavailable', entity: 'light.flur' } }; return 1");
    await s.tap(`${W} [data-wf="tp-go"]`);
    await view2("run");
    const sent = (await calls("test_run")).at(-1);
    check(`${tag}: gesendet werden genau die gewählten Phasen und Schritte`, sent.mode === "step" && !sent.again && !sent.phases.some((p) => p.phase === "disarmed") && JSON.stringify(sent.phases.find((p) => p.phase === "alarm").refs) === '["alarm:0","alarm:1","alarm:2:1"]' && sent.phases.find((p) => p.phase === "armed").refs.join() === "armed:1" && sent.phases.find((p) => p.phase === "report").notice === "report:n" && !("notice" in sent.phases.find((p) => p.phase === "armed")), JSON.stringify(sent));
    const same = (name, call) => {
      const { type, entry_id, id, ...body } = call;
      if (process.env.TR_PAYLOADS) PAYLOADS[name] = body;
      check(`${tag}: die Nachricht "${name}" ist die, mit der der Server geprüft wird`, JSON.stringify(PAYLOADS[name]) === JSON.stringify(body), JSON.stringify(body));
    };
    same("step", sent);
    const grp = sent.phases.find((p) => p.phase === "alarm").steps[2];
    check(`${tag}: die Gruppe kommt nur mit dem gewählten Schritt`, grp.type === "group" && grp.steps.length === 1 && grp.steps[0].target[0] === "light.flur");
    check(`${tag}: der laufende Schritt ist zu sehen, seine Phase offen`, await s.waitFor(`const x=r.querySelector('${W} .ag-tr-row.run'); if (!x) return false; const b=x.getBoundingClientRect(); return !!x.querySelector('.ag-tr-spin') && b.top > 0 && b.bottom < innerHeight && x.closest('.ag-tr-ph').classList.contains('now')`));
    check(`${tag}: im Lauf ragt nichts hinaus`, (await s.ev(FITS)) === "", await s.ev(FITS));
    await shot("lauf");
    await s.tap(`${W} [data-wf="tp-skip"]`);
    await s.waitFor("return Object.values(r.host.actions.testrun.s.res).some((x) => x.state === 'skip')");
    await s.sim("window.__trms = 40; return 1");
    await view2("done");
    check(`${tag}: Ergebnis: Fehler gezählt, Phase mit dem Fehler offen, Ursache mit dem Gerät`, await s.ev(`const t=r.querySelector('${W} .ag-tr-sum'); const b=[...r.querySelectorAll('${W} .ag-tr-row small.ag-tr-bad')]; return t.classList.contains('bad') && /1/.test(t.querySelector('b').textContent) && r.querySelector('${W} [data-phase="alarm"].ag-tr-ph').classList.contains('open') && b.length === 1 && b[0].textContent.length > 10`));
    check(`${tag}: die Wartezeit steht als übersprungen da`, await s.ev(`return !!r.querySelector('${W} [data-ref="alarm:1"] .ag-tr-st.skip') && !r.querySelector('${W} [data-ref="alarm:1"] [data-wf="tp-again"]')`));
    check(`${tag}: im Ergebnis ragt nichts hinaus`, (await s.ev(FITS)) === "", await s.ev(FITS));
    await s.ev(`r.querySelector('${W} .ag-dlg-body').scrollTop = 0; return 1`);
    await shot("ergebnis");
    // Nochmal: nur dieser Schritt, die übrigen Ergebnisse bleiben
    await s.sim("window.__trfail = {}; return 1");
    await tap(`${W} [data-wf="tp-again"][data-ref="alarm:2:1"]`);
    await s.waitFor("const t=r.host.actions.testrun.s; return t.view === 'done' && t.res['alarm:2:1'].state === 'ok'");
    const again = (await calls("test_run")).at(-1);
    same("again", again);
    check(`${tag}: "Nochmal" sendet nur diesen Schritt, der Rest bleibt stehen`, again.again === true && again.phases.length === 1 && again.phases[0].refs.join() === "alarm:2:1" && await s.ev("return r.host.actions.testrun.s.res['alarm:0'].state === 'ok'"));
    check(`${tag}: nach einem Überspringen nie "alles ausgeführt"`, await s.ev(`return r.querySelector('${W} .ag-tr-sum b').textContent === r.host._t('trNoErr')`), await s.ev(`return r.querySelector('${W} .ag-tr-sum b').textContent`));

    // ----- Neue Auswahl, wie im Alarm, beenden -----
    await s.tap(`${W} [data-wf="tp-back"]`);
    await s.waitFor(`return !!r.querySelector('${W} [data-wf="tp-go"]')`);
    check(`${tag}: "Neue Auswahl" behält die Häkchen in diesem Fenster`, await checked(phase("disarmed")) === "false");
    await tap(`${W} [data-fk="m-real"]`);
    await s.sim("window.__trms = 4000; return 1");
    await s.tap(`${W} [data-wf="tp-go"]`);
    await view2("run");
    same("real", (await calls("test_run")).at(-1));
    check(`${tag}: wie im Alarm, mit "Nächste Phase"`, (await calls("test_run")).at(-1).mode === "real" && await s.ev(`return r.querySelector('${W} [data-wf="tp-skip"]').textContent.trim() === r.host._t('trNextPhase')`));
    await s.tap(`${W} [data-wf="tp-stop"]`);
    await view2("done");
    check(`${tag}: beendet heisst beendet, nicht "ohne Fehler"`, await s.ev(`const t=r.querySelector('${W} .ag-tr-sum'); return t.querySelector('b').textContent === r.host._t('trStopped') && !t.classList.contains('ok')`));

    // ----- Ein echter Alarm hat Vorrang -----
    await s.tap(`${W} [data-wf="tp-back"]`);
    await s.tap(`${W} [data-wf="tp-go"]`);
    await view2("run");
    await s.sim("window.__trun.end('aborted'); return 1");
    await view2("done");
    check(`${tag}: abgebrochen: es sagt warum, und bietet kein "Nochmal" an`, await s.ev(`return r.querySelector('${W} .ag-tr-sum b').textContent === r.host._t('trAborted') && !r.querySelector('${W} [data-wf="tp-again"]')`));
    await s.tap(`${W} [data-wf="tp-close"]`);
    await s.waitFor("return !r.getElementById('ag-testrun').open");

    // ----- Schliessen beendet, nichts gemerkt -----
    await openIt();
    check(`${tag}: beim nächsten Öffnen ist wieder alles gewählt`, await checked(`${W} [data-fk="all"]`) === "true" && await s.ev("return r.host.actions.testrun.s.mode === 'step'"));
    await s.tap(`${W} [data-wf="tp-go"]`);
    await view2("run");
    check(`${tag}: solange er läuft, ist der Knopf unten der rote Stopp`, await s.ev("return !!r.querySelector('.ag-foot [data-wf=\"test-stop\"]')"));
    const stops = (await calls("stop_workflow")).length;
    await s.tap(`${W} > .ag-dlg-x`);
    await s.waitFor("return !r.getElementById('ag-testrun').open");
    check(`${tag}: Schliessen beendet den Test`, await s.waitFor("return !!r.querySelector('.ag-foot [data-wf=\"test\"]:not([disabled])')") && (await calls("stop_workflow")).length === stops + 1 && await s.sim("return window.__trun.state") === "stopped");
    check(`${tag}: nie etwas gespeichert`, !(await calls("save_workflows")).length);
    // Ein laufender Alarm: der Server lehnt ab, das Fenster bleibt
    await openIt();
    await s.sim("const x=window.__systems.find((v) => v.entry_id === 'e_haus'); x.workflow_running = 'away'; x.workflow_test = false; return 1");
    await s.tap(`${W} [data-wf="tp-go"]`);
    check(`${tag}: laufen echte Aktionen, startet nichts`, await s.waitFor("const t=r.querySelector('.ag-toast'); if (!t) return false; const b=t.getBoundingClientRect(); return !!r.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('.ag-toast')") && await s.ev("return r.host.actions.testrun.s.view === 'pick'"));
    check(`${tag}: keine Fehler`, !s.errors.length, s.errors.join(" | "));
    await s.ctx.close();

    // ----- Eigenes Panel am Handy mit Statusleiste (47 px) und Home-Balken (34 px): nichts liegt darunter, unten kein doppelter Abstand -----
    if (mobile) {
      const o = await open(browser, { mobile, lang, tab: "config", query: "&own=1&inset=47,34" });
      await o.ev("r.querySelector('[data-sub=\"actions\"]').click(); return 1");
      await o.waitFor("return !!r.querySelector('.ag-foot [data-wf=\"test\"]:not([disabled])')");
      await o.ev("r.querySelector('.ag-foot [data-wf=\"test\"]').click(); return 1");
      await o.waitFor("return r.getElementById('ag-testrun').open");
      const g = await o.ev(`const d=r.querySelector('${W}'); const b=(q) => d.querySelector(q).getBoundingClientRect(); return { st: getComputedStyle(r.host).getPropertyValue('--ag-st').trim(), top: d.getBoundingClientRect().top, head: b('.ag-tr-head').top, icon: b('.ag-ttl-av').top, x: b('.ag-dlg-x').top, bottom: innerHeight - b('[data-wf="tp-go"]').bottom }`);
      check(`${tag}: Statusleiste und Home-Balken frei, ohne doppelten Abstand`, g.top === 0 && Math.round(g.head) === 47 && g.icon >= 47 && g.x >= 47 && g.bottom >= 34 && g.bottom <= 34 + 24, JSON.stringify(g));
      await o.page.screenshot({ path: `${outDir}testrun-rand-${lang}.png` });
      await o.ctx.close();
    }

    // ----- Einrichtungsassistent, Schritt "Fertig": dasselbe Fenster -----
    const w = await open(browser, { mobile, lang, query: "&wizard=open&wzstep=notify" });
    await w.waitFor("return r.querySelector('.ag-wz')?.dataset.step === 'notify'");
    await w.ev("r.host.wizard.go('done'); return 1");
    await w.waitFor("return !!r.querySelector('[data-wz=\"wf-test\"]:not([disabled])')");
    await w.sim("window.__trms = 100; return 1");
    await w.tap('[data-wz="wf-test"]');
    check(`${tag}: Assistent: zuerst die Auswahl`, await w.waitFor(`return r.getElementById('ag-testrun').open && !!r.querySelector('${W} [data-wf="tp-go"]')`) && await w.sim("return !window.__calls.some((c) => c.type === 'alarmageddon/test_run')"));
    await w.page.screenshot({ path: `${outDir}testrun-assistent-${lang}-${mobile ? "handy" : "desktop"}.png` });
    await w.tap(`${W} [data-wf="tp-go"]`);
    check(`${tag}: Assistent: läuft bis zum Ergebnis`, await w.waitFor("return r.host.actions.testrun.s?.view === 'done'", 20000));
    await w.tap(`${W} [data-wf="tp-close"]`);
    check(`${tag}: Assistent: danach steht der Knopf wieder bereit`, await w.waitFor("return !r.getElementById('ag-testrun').open && !!r.querySelector('[data-wz=\"wf-test\"]:not([disabled]):not(.ag-running)')"));
    check(`${tag}: Assistent: keine Fehler`, !w.errors.length, w.errors.join(" | "));
    await w.ctx.close();
  }
}
if (process.env.TR_PAYLOADS) writeFileSync(FILE, `${JSON.stringify(PAYLOADS, null, 1)}\n`);
await browser.close();
done();
