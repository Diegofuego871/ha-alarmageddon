// 2.43.0 (Wünsche des Nutzers 2026-12-29): Farbe und Blinken bei "Gerät schalten", Auswahl der Schritte vor dem Test, Schritt deaktivieren.
// Geprüft wird, was gespeichert und gesendet wird, die rote Warnung, der ausgegraute Schritt, und dass am Handy nichts aus dem Bild ragt. Je Sprache, Computer und Handy.
import { check, done, launch, open, outDir } from "../lib.mjs";

const FITS = "const d=r.querySelector(arg); const w=d.getBoundingClientRect(); return [...d.querySelectorAll('button, input, b, small, span')].filter((e) => e.offsetParent).every((e) => { const b=e.getBoundingClientRect(); return b.left >= w.left - 0.5 && b.right <= w.right + 0.5; })";
const RED = "const n=r.querySelector(arg); const p=document.createElement('i'); p.style.color='var(--ag-error)'; r.appendChild(p); const red=getComputedStyle(p).color; p.remove(); return getComputedStyle(n).color === red";
const card = (i, zone = "main") => `.ag-wf-${zone} > .ag-wf-step[data-index="${i}"]`;

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const s = await open(browser, { mobile, lang, tab: "config", query: "&rgb=1" });
    const shot = (name) => s.page.screenshot({ path: `${outDir}blink-${name}-${lang}-${mobile ? "handy" : "desktop"}.png` });
    const click = (sel) => s.ev("const e=r.querySelector(arg); if (!e) throw new Error('nicht gefunden: ' + arg); e.click(); return 1", sel);
    const saved = async () => {
      await click('.ag-foot [data-wf="save"]');
      await s.waitFor("return !r.querySelector('.ag-foot [data-wf=\"save\"]') || r.querySelector('.ag-foot [data-wf=\"save\"]').disabled");
      return s.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/save_workflows').at(-1)");
    };
    await s.tap('[data-sub="actions"]');
    await s.waitFor("return !!r.querySelector('.ag-wf-main .ag-wf-step')");
    await s.ev("const t=r.querySelector('.ag-wf-head [data-trigger=\"away\"]'); t?.click(); return 1");
    await s.waitFor("return r.querySelectorAll('.ag-wf-main > .ag-wf-step').length === 5");

    // ----- Blinken und Farbe -----
    const add = async (at, zone = "main") => {
      await click(`.ag-wf-${zone} > .ag-wf-plus > [data-wf="add"][data-at="${at}"]`);
      await s.waitFor("return !!r.querySelector('#ag-step [data-kind=\"device\"]')");
      await click('#ag-step [data-kind="device"]');
    };
    const pickDev = async (id) => {
      await s.ev("const i=r.querySelector('#ag-step [data-wf=\"eq\"]'); i.focus(); return 1");
      await s.waitFor(`return !!r.querySelector('#ag-step [data-wf="pick"][data-ent="${id}"]')`);
      await click(`#ag-step [data-wf="pick"][data-ent="${id}"]`);
    };
    await add(5);
    await pickDev("siren.flur");
    check(`${tag}: eine Sirene blinkt nicht`, await s.ev("return !!r.querySelector('#ag-step [data-value=\"toggle\"]') && !r.querySelector('#ag-step [data-value=\"blink\"]')"));
    await click('#ag-step [data-wf="unpick"][data-ent="siren.flur"]');
    await pickDev("switch.steckdose_flur");
    check(`${tag}: eine Steckdose blinkt, ohne Farbe`, await s.ev("return !!r.querySelector('#ag-step [data-value=\"blink\"]') && !r.querySelector('#ag-step [data-key=\"rgb_color\"]')"));
    await click('#ag-step [data-wf="unpick"][data-ent="switch.steckdose_flur"]');
    await pickDev("light.flur");
    await click('#ag-step [data-value="blink"]');
    await s.waitFor("return !!r.querySelector('#ag-step [data-key=\"blinkEvery\"]')");
    check(`${tag}: Blinken: kein Rückgängig-Schalter, Ablauf nur "Gleichzeitig" (endet mit dem Deaktivieren)`, await s.ev("return !r.querySelector('#ag-step [data-wf=\"undo\"]') && !r.querySelector('#ag-step [data-wf=\"restore\"]') && r.querySelector('#ag-step [data-wf=\"blinkuntil\"]').getAttribute('aria-checked') === 'true' && r.querySelector('#ag-step [data-wf=\"waitmode\"][data-value=\"done\"]').disabled"));
    await click('#ag-step [data-wf="blinkset"][data-key="blinkEvery"][data-value="2"]');
    await click('#ag-step [data-wf="opt-on"][data-key="color_temp_kelvin"]');
    await click('#ag-step [data-wf="opt-on"][data-key="rgb_color"]');
    check(`${tag}: Farbe und Farbtemperatur schliessen sich aus`, await s.ev("const on=(k) => r.querySelector(`#ag-step [data-wf=\"opt-on\"][data-key=\"${k}\"]`).getAttribute('aria-checked'); return on('rgb_color') === 'true' && on('color_temp_kelvin') === 'false'"));
    await click('#ag-step [data-wf="optcolor"][data-rgb="0,0,255"]');
    check(`${tag}: Blau gewählt und benannt`, await s.ev("return r.querySelector('#ag-step [data-rgb=\"0,0,255\"]').getAttribute('aria-pressed') === 'true' && /Blau|Blue/.test(r.querySelector('#ag-step .ag-colorhead').textContent)"));
    check(`${tag}: nichts ragt aus dem Fenster`, await s.ev(FITS, "#ag-step .ag-dlg-body"));
    await s.ev("r.querySelector('#ag-step [data-wf=\"action\"]').scrollIntoView({ block: 'start' }); return 1");
    await shot("schritt");
    await s.ev("const c=r.querySelector('#ag-step input[type=color]'); c.value='#12ab34'; c.dispatchEvent(new Event('input', { bubbles: true })); return 1");
    check(`${tag}: eigene Farbe`, await s.ev("return r.querySelector('#ag-step .ag-colorhead').textContent.includes('#12AB34') && !r.querySelector('#ag-step .ag-swatches button.on')"));
    await click('#ag-step [data-wf="apply"]');
    await s.waitFor("return !r.getElementById('ag-step').open");
    check(`${tag}: Karte nennt Blinken, Farbe und Takt`, await s.ev("const t=r.querySelector(arg).innerText; return /Blinken|Blink/.test(t) && t.includes('#12AB34') && /2\\ss/.test(t)", card(5)));
    let msg = await saved();
    check(`${tag}: gespeichert`, JSON.stringify(msg.workflows.away[5]) === JSON.stringify({ type: "action", action: "light.turn_on", target: ["light.flur"], data: { rgb_color: [18, 171, 52] }, restore: true, blink: { every: 2, seconds: 0 }, wait: false }), JSON.stringify(msg.workflows.away[5]));
    await s.page.waitForTimeout(400);
    check(`${tag}: nach dem Speichern keine offene Änderung`, await s.ev("const b=r.querySelector('.ag-foot [data-wf=\"save\"]'); return !b || b.disabled"));
    // Wieder öffnen: Dauer statt "bis deaktiviert", danach lässt sich warten
    await click(`${card(5)} [data-wf="edit"]`);
    await s.waitFor("return !!r.querySelector('#ag-step [data-wf=\"blinkuntil\"]')");
    check(`${tag}: Fenster zeigt die gespeicherten Werte`, await s.ev("return r.querySelector('#ag-step [data-value=\"blink\"]').getAttribute('aria-pressed') === 'true' && r.querySelector('#ag-step [data-key=\"blinkEvery\"]').value === '2' && r.querySelector('#ag-step input[type=color]').value === '#12ab34'"));
    await click('#ag-step [data-wf="blinkuntil"]');
    await click('#ag-step [data-wf="blinkset"][data-key="blinkSeconds"][data-value="10"]');
    await click('#ag-step [data-wf="waitmode"][data-value="done"]');
    await click('#ag-step [data-wf="apply"]');
    // Beim Scharfschalten deaktiviert niemand: dort gibt es nur eine Dauer
    await add(0, "armed");
    await pickDev("switch.steckdose_flur");
    await click('#ag-step [data-value="blink"]');
    check(`${tag}: beim Scharfschalten nur mit Dauer`, await s.ev("return !r.querySelector('#ag-step [data-wf=\"blinkuntil\"]') && !!r.querySelector('#ag-step [data-key=\"blinkSeconds\"]')"));
    await click('#ag-step [data-wf="apply"]');
    msg = await saved();
    check(`${tag}: Dauer und Warten gespeichert, beim Scharfschalten nie ohne Ende`, JSON.stringify(msg.workflows.away[5].blink) === '{"every":2,"seconds":10}' && msg.workflows.away[5].wait === true && JSON.stringify(msg.workflows_armed.away[0].blink) === '{"every":1,"seconds":30}', JSON.stringify([msg.workflows.away[5], msg.workflows_armed.away]));

    // ----- Deaktivieren -----
    await click(`${card(1)} [data-wf="edit"]`);
    await s.waitFor("return !!r.querySelector('#ag-step [data-wf=\"step-off\"]')");
    check(`${tag}: Fussleiste passt, "Deaktivieren" steht darin`, (await s.ev(FITS, "#ag-step .ag-step-foot")) && await s.ev("return /Deaktivieren|Deactivate/.test(r.querySelector('#ag-step .ag-step-foot [data-wf=\"step-off\"]').textContent)"));
    await s.tap('#ag-step [data-wf="step-off"]');
    await s.waitFor("return r.getElementById('ag-confirm').open");
    check(`${tag}: Rückfrage mit roter Warnung`, (await s.ev(RED, "#ag-confirm .ag-cf-note")) && await s.ev("return /echten Alarm|real alarm/.test(r.querySelector('#ag-confirm .ag-cf-note').textContent)"));
    await shot("warnung");
    await click('#ag-confirm [data-c="no"]');
    check(`${tag}: Abbrechen ändert nichts`, await s.ev("return !r.querySelector('#ag-step .ag-offnote') && /Deaktivieren|Deactivate/.test(r.querySelector('#ag-step [data-wf=\"step-off\"]').textContent)"));
    await s.tap('#ag-step [data-wf="step-off"]');
    await s.waitFor("return r.getElementById('ag-confirm').open");
    await click('#ag-confirm [data-c="yes"]');
    check(`${tag}: der Knopf heisst jetzt "Aktivieren", ein Hinweis steht oben`, await s.waitFor("return !!r.querySelector('#ag-step .ag-offnote') && /Aktivieren|Activate/.test(r.querySelector('#ag-step [data-wf=\"step-off\"]').textContent)"));
    await shot("deaktiviert");
    await click('#ag-step [data-wf="apply"]');
    await s.waitFor("return !r.getElementById('ag-step').open");
    check(`${tag}: Karte ausgegraut mit Pille, Knöpfe bleiben bedienbar`, await s.ev("const c=r.querySelector(arg); return c.classList.contains('ag-stepoff') && Number(getComputedStyle(c.querySelector('.ag-wf-icon')).opacity) < 0.6 && /Deaktiviert|Deactivated/.test(c.querySelector('.ag-offpill').textContent) && [...c.querySelectorAll('.ag-wf-btns button')].every((b) => !b.disabled && getComputedStyle(b).opacity === '1')", card(1)));
    msg = await saved();
    check(`${tag}: nur dieser Schritt trägt "off"`, msg.workflows.away.map((x) => x.off === true).join() === "false,true,false,false,false,false", JSON.stringify(msg.workflows.away.map((x) => x.off)));
    await s.page.waitForTimeout(400);
    await s.waitFor("return !r.querySelector('.ag-foot [data-wf=\"test\"]').disabled"); // neu geladen
    await s.page.waitForTimeout(2500);
    await s.ev("r.querySelector(arg).scrollIntoView({ block: 'center' }); return 1", card(1));
    await shot("liste");

    // ----- Auswahl vor dem Test -----
    await s.waitFor("return !r.querySelector('.ag-foot [data-wf=\"test\"]').disabled");
    const before = await s.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/save_workflows').length");
    await s.tap('.ag-foot [data-wf="test"]');
    await s.waitFor("return !!r.querySelector('#ag-step [data-wf=\"tp-go\"]')");
    const state = () => s.ev("return [...r.querySelectorAll('#ag-step .ag-erow:not(.ag-tp-all)')].map((x) => x.getAttribute('aria-checked')).join()");
    check(`${tag}: alle aktiven Schritte vorgewählt, der deaktivierte nicht`, await state() === "true,false,true,true,true,true", await state());
    check(`${tag}: das Fenster startet noch keinen Test`, await s.sim("return !window.__calls.some((c) => c.type === 'alarmageddon/test_workflow')"));
    check(`${tag}: Fenster passt`, await s.ev(FITS, "#ag-step .ag-dlg-body"));
    await shot("test");
    await s.tap('#ag-step [data-keys="0"]');
    check(`${tag}: abgewählt, die Zahl stimmt, "Alle Schritte" halb`, await state() === "false,false,true,true,true,true" && await s.ev("return r.querySelector('.ag-tp-count').textContent.includes('4') && r.querySelector('.ag-tp-all').getAttribute('aria-checked') === 'mixed'"));
    await s.tap("#ag-step .ag-tp-all");
    await s.tap("#ag-step .ag-tp-all");
    check(`${tag}: ohne Schritt lässt sich nichts starten`, await state() === "false,false,false,false,false,false" && await s.ev("return r.querySelector('#ag-step [data-wf=\"tp-go\"]').disabled"));
    for (const k of ["1", "4"]) await s.tap(`#ag-step [data-keys="${k}"]`);
    await s.tap('#ag-step [data-wf="tp-go"]');
    await s.waitFor("return !!r.querySelector('.ag-foot [data-wf=\"test-stop\"]')");
    const test = await s.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/test_workflow').at(-1)");
    check(`${tag}: gesendet werden genau die gewählten Schritte, ohne "off"`, test.steps?.length === 2 && test.steps.every((x) => !("off" in x)) && test.steps[0].action === "cover.open_cover" && test.steps[1].type === "sound" && test.steps[1].sound === msg.workflows.away[4].sound && test.trigger === "away", JSON.stringify(test));
    await s.tap('.ag-foot [data-wf="test-stop"]');
    await s.waitFor("return !!r.querySelector('.ag-foot [data-wf=\"test\"]') && !r.querySelector('.ag-foot [data-wf=\"test\"]').disabled");
    await s.tap('.ag-foot [data-wf="test"]');
    await s.waitFor("return !!r.querySelector('#ag-step [data-wf=\"tp-go\"]')");
    check(`${tag}: nichts gemerkt: wieder alle aktiven vorgewählt, nichts gespeichert`, await state() === "true,false,true,true,true,true" && before === await s.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/save_workflows').length"));
    await click('#ag-step [data-wf="tp-close"]');

    // ----- Gruppe: einzelne Schritte darin; Aktivieren fragt nicht -----
    await s.sim("const w=window.__systems.find((x) => x.entry_id === 'e_haus').workflows; w.away[0] = { type: 'group', mode: 'count', count: 2, seconds: 60, wait: true, steps: [{ type: 'wait', seconds: 5 }, { type: 'action', action: 'light.turn_on', target: ['light.flur'], data: {}, restore: false, wait: false, off: true }] }; return 1");
    await s.ev("const p=r.host; p._fetch(); return 1");
    await s.waitFor("return !!r.querySelector('.ag-wf-main > .ag-wf-group')");
    check(`${tag}: deaktivierter Schritt in der Gruppe ausgegraut`, await s.ev("const g=r.querySelector('.ag-wf-main > .ag-wf-group'); return !g.classList.contains('ag-stepoff') && [...g.querySelectorAll('.ag-wf-glist > .ag-wf-step')].map((x) => x.classList.contains('ag-stepoff')).join() === 'false,true'"));
    await s.tap('.ag-foot [data-wf="test"]');
    await s.waitFor("return !!r.querySelector('#ag-step [data-keys=\"0:0\"]')");
    check(`${tag}: Gruppe halb gewählt, ihre Schritte einzeln`, await s.ev("const v=(k) => r.querySelector(`#ag-step [data-keys=\"${k}\"]`).getAttribute('aria-checked'); return [v('0:0 0:1'), v('0:0'), v('0:1')].join() === 'mixed,true,false'"));
    await s.tap('#ag-step [data-wf="tp-go"]');
    await s.waitFor("return !!r.querySelector('.ag-foot [data-wf=\"test-stop\"]')");
    check(`${tag}: die Gruppe läuft im Test nur mit dem gewählten Schritt`, await s.sim("const t=window.__calls.filter((c) => c.type === 'alarmageddon/test_workflow').at(-1); return t.steps[0].type === 'group' && t.steps[0].count === 2 && t.steps[0].steps.length === 1 && t.steps[0].steps[0].type === 'wait'"));
    await s.tap('.ag-foot [data-wf="test-stop"]');
    await click(`${card(1)} [data-wf="edit"]`);
    await s.waitFor("return !!r.querySelector('#ag-step .ag-offnote')");
    await s.tap('#ag-step [data-wf="step-off"]');
    check(`${tag}: Aktivieren fragt nicht`, await s.waitFor("return !r.querySelector('#ag-step .ag-offnote') && !r.getElementById('ag-confirm').open"));
    await click('#ag-step [data-wf="apply"]');
    msg = await saved();
    check(`${tag}: wieder aktiv, ohne Rest der Angabe`, !("off" in msg.workflows.away[1]), JSON.stringify(msg.workflows.away[1]));
    // ----- Endloses, deaktiviertes Blinken in andere Listen: verschieben und kopieren passen es an, statt dass das Speichern scheitert -----
    await s.sim("const x=window.__systems.find((v) => v.entry_id === 'e_haus'); const b={ type: 'action', action: 'light.turn_on', target: ['light.flur'], data: {}, restore: true, wait: false, blink: { every: 1, seconds: 0 }, off: true }; x.workflows.away = [b, { ...b }]; x.workflows_armed = {}; x.workflows_disarmed = {}; return 1");
    await s.ev("r.host._fetch(); return 1");
    await s.waitFor("return r.querySelectorAll('.ag-wf-main > .ag-wf-step.ag-stepoff').length === 2");
    await s.ev("const a=r.host.actions; return a._moveAcross(0, 'main', 'armed', 0).then(() => a._relocate({ trigger: 'away', zone: 'main', index: 0 }, { trigger: 'away', zone: 'disarmed', at: 0 }, true)).then(() => 1)");
    const calls = await s.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/save_workflows').length");
    msg = await saved();
    const moved = [msg.workflows_armed?.away?.[0], msg.workflows_disarmed?.away?.[0], msg.workflows.away?.[0]];
    check(`${tag}: beim Verschieben und Kopieren bekommt endloses Blinken eine Dauer, "deaktiviert" wandert mit`, JSON.stringify(moved.map((x) => [x?.blink?.seconds, x?.off])) === "[[30,true],[30,true],[0,true]]", JSON.stringify(moved));
    check(`${tag}: das Speichern gelingt`, calls + 1 === await s.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/save_workflows').length") && await s.waitFor("const b=r.querySelector('.ag-foot [data-wf=\"save\"]'); return !b || b.disabled"));
    check(`${tag}: keine Fehler`, !s.errors.length, s.errors.join(" | "));
    await s.ctx.close();

    // ----- Assistent, Schritt "Fertig": derselbe Test mit derselben Auswahl -----
    const w = await open(browser, { mobile, lang, query: "&wizard=open&wzstep=notify" });
    await w.waitFor("return r.querySelector('.ag-wz')?.dataset.step === 'notify'");
    await w.ev("r.host.wizard.go('done'); return 1");
    await w.waitFor("return !!r.querySelector('[data-wz=\"wf-test\"]:not([disabled])')");
    await w.tap('[data-wz="wf-test"]');
    check(`${tag}: Assistent: zuerst die Auswahl, noch kein Test`, await w.waitFor("return r.getElementById('ag-step').open && !!r.querySelector('#ag-step [data-wf=\"tp-go\"]')") && await w.sim("return !window.__calls.some((c) => c.type === 'alarmageddon/test_workflow')"));
    await w.page.screenshot({ path: `${outDir}blink-assistent-${lang}-${mobile ? "handy" : "desktop"}.png` });
    await w.tap('#ag-step [data-keys="0"]');
    await w.tap('#ag-step [data-wf="tp-go"]');
    check(`${tag}: Assistent: der Knopf wird zu Stopp, gesendet ist die Auswahl`, await w.waitFor("return !!r.querySelector('[data-wz=\"wf-test\"].ag-running')") && await w.sim("const t=window.__calls.filter((c) => c.type === 'alarmageddon/test_workflow').at(-1); return t.steps.length > 0 && t.steps[0].type !== 'notify'"));
    await w.tap('[data-wz="wf-test"]');
    check(`${tag}: Assistent: Stopp beendet den Test ohne Fenster`, await w.waitFor("return !!r.querySelector('[data-wz=\"wf-test\"]:not(.ag-running)')") && await w.ev("return !r.getElementById('ag-step').open"));
    check(`${tag}: Assistent: keine Fehler`, !w.errors.length, w.errors.join(" | "));
    await w.ctx.close();
  }
}
await browser.close();
done();
