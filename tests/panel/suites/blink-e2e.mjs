// 2.43.0 (Wünsche des Nutzers 2026-12-29): Farbe und Blinken bei "Gerät schalten", Schritt deaktivieren (das Fenster "Aktionen testen" prüft testrun-e2e).
// Geprüft wird, was gespeichert wird, die rote Warnung, der ausgegraute Schritt, und dass am Handy nichts aus dem Bild ragt. Je Sprache, Computer und Handy.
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
    // Halbe Sekunden (2.45.0): Knopf und Feld; die Karte nennt sie ungerundet
    await click('#ag-step [data-wf="blinkset"][data-key="blinkEvery"][data-value="0.5"]');
    check(`${tag}: Takt 0.5 s wählbar und gültig, Beschriftung nicht gerundet`, await s.ev("const b=r.querySelector('#ag-step [data-key=\"blinkEvery\"][data-value=\"0.5\"]'); const i=r.querySelector('#ag-step input[data-key=\"blinkEvery\"]'); return b.classList.contains('on') && /^0[.,]5\\ss$/.test(b.textContent.trim()) && i.value === '0.5' && i.validity.valid"));
    check(`${tag}: 0.5 s wird so gespeichert und genannt`, await s.ev("const a=r.host.actions; const f=a.edit.form; return /0[.,]5\\ss/.test(a._summary(f, 'main'))"));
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
    await click('#ag-step [data-wf="blinkset"][data-key="blinkEvery"][data-value="0.5"]');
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
    check(`${tag}: Dauer und Warten gespeichert, beim Scharfschalten nie ohne Ende`, JSON.stringify(msg.workflows.away[5].blink) === '{"every":0.5,"seconds":10}' && msg.workflows.away[5].wait === true && JSON.stringify(msg.workflows_armed.away[0].blink) === '{"every":1,"seconds":30}', JSON.stringify([msg.workflows.away[5], msg.workflows_armed.away]));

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
    await s.waitFor(`for (let e=r.querySelector(${JSON.stringify(`${card(1)} .ag-offpill`)}); e; e=e.parentElement) if (getComputedStyle(e).opacity !== '1') return false; return true`); // die Liste blendet nach dem Übernehmen ein
    const pill = await s.ev(`const p=r.querySelector(arg + ' .ag-offpill'); const c=getComputedStyle(p); let o=1; for (let e=p; e; e=e.parentElement) o*=Number(getComputedStyle(e).opacity);
      const x=Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d'); x.fillStyle=c.backgroundColor; x.fillRect(0, 0, 1, 1); const [R, G, B, A]=x.getImageData(0, 0, 1, 1).data;
      const l=[R, G, B].map((v) => v / 255).map((v) => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return { R, G, B, A, o, text: c.color, contrast: 1.05 / (.2126 * l[0] + .7152 * l[1] + .0722 * l[2] + .05) }`, card(1));
    check(`${tag}: Pille "Deaktiviert" ist gefülltes Rot, nicht blass, Schrift gut lesbar`, pill.R > 150 && pill.G < 90 && pill.B < 90 && pill.A === 255 && pill.o === 1 && pill.text === "rgb(255, 255, 255)" && pill.contrast >= 4.5, JSON.stringify(pill));
    check(`${tag}: Karte ausgegraut mit Pille, Knöpfe bleiben bedienbar`, await s.ev("const c=r.querySelector(arg); return c.classList.contains('ag-stepoff') && Number(getComputedStyle(c.querySelector('.ag-wf-icon')).opacity) < 0.6 && /Deaktiviert|Deactivated/.test(c.querySelector('.ag-offpill').textContent) && [...c.querySelectorAll('.ag-wf-btns button')].every((b) => !b.disabled && getComputedStyle(b).opacity === '1')", card(1)));
    msg = await saved();
    check(`${tag}: nur dieser Schritt trägt "off"`, msg.workflows.away.map((x) => x.off === true).join() === "false,true,false,false,false,false", JSON.stringify(msg.workflows.away.map((x) => x.off)));
    await s.page.waitForTimeout(400);
    await s.waitFor("return !r.querySelector('.ag-foot [data-wf=\"test\"]').disabled"); // neu geladen
    await s.page.waitForTimeout(2500);
    await s.ev("r.querySelector(arg).scrollIntoView({ block: 'center' }); return 1", card(1));
    await shot("liste");

    // ----- Gruppe: einzelne Schritte darin; Aktivieren fragt nicht -----
    await s.sim("const w=window.__systems.find((x) => x.entry_id === 'e_haus').workflows; w.away[0] = { type: 'group', mode: 'count', count: 2, seconds: 60, wait: true, steps: [{ type: 'wait', seconds: 5 }, { type: 'action', action: 'light.turn_on', target: ['light.flur'], data: {}, restore: false, wait: false, off: true }] }; return 1");
    await s.ev("const p=r.host; p._fetch(); return 1");
    await s.waitFor("return !!r.querySelector('.ag-wf-main > .ag-wf-group')");
    check(`${tag}: deaktivierter Schritt in der Gruppe ausgegraut`, await s.ev("const g=r.querySelector('.ag-wf-main > .ag-wf-group'); return !g.classList.contains('ag-stepoff') && [...g.querySelectorAll('.ag-wf-glist > .ag-wf-step')].map((x) => x.classList.contains('ag-stepoff')).join() === 'false,true'"));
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
  }
}
await browser.close();
done();
