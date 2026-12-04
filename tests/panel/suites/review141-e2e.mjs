// Code-Review 1.141.0, Teil E: für den Nutzer ändert sich nichts.
// - Protokoll in Teilen (M10): das Panel schickt den Stand je Anlage und Teil, der Nachbau liefert nur Geändertes, zusammengesetzt ist es genau
//   der ganze Stand; ein neues Ereignis erscheint wie bisher.
// - Pläne in "data" (N17): ab dem zweiten Abruf nennt das Panel Revisionen und Kennung, die Stockwerke bleiben dieselben; eine Änderung kommt an.
// - Felder fremder Dienste (N18): Grenzen und Schritte aus den Selektoren stehen nur als Zahl im Attribut, nie als ausbrechender Text.
// Je Sprache, Desktop und Handy.
import { check, done, launch, open } from "../lib.mjs";

const J = JSON.stringify;
const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;

    // ----- Protokoll in Teilen -----
    const s = await open(browser, { mobile, lang, tab: "log" });
    await s.waitFor("return !!r.host.log.systems && !r.querySelector('.ag-log-wait')", 8000);
    // Zweiter Abruf ohne Änderung: mit Stand je Teil, die Liste bleibt
    await s.ev("return r.host.log.load().then(() => 1)");
    const sent = await s.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/log').slice(-1)[0]");
    check(`${tag}: das Panel nennt den Stand je Anlage und Teil`, !!sent?.rev && !!sent?.parts?.e_haus?.events && !!sent.parts.e_haus.recordings && !!sent.parts.e_haus.incidents, J(sent));
    const before = await s.ev("return r.querySelectorAll('.ag-inc').length");
    // Ein neues Ereignis der Anlage: es erscheint, die Aufzeichnungen bleiben (der Nachbau schickt sie nicht noch einmal)
    await s.sim("const sys = window.__systems.find((x) => x.entry_id === 'e_haus'); sys.events = [{ t: new Date().toISOString(), state: 'armed_away', mode: 'away', by: 'Lena' }, ...sys.events]; return 1");
    const reply = await s.ev("const msg = { type: 'alarmageddon/log', rev: r.host.log.rev, parts: Object.fromEntries(r.host.log.systems.map((x) => [x.entry_id, x.parts])) }; return r.host._hass.callWS(msg).then((x) => x.systems.find((y) => y.entry_id === 'e_haus'))");
    check(`${tag}: der Nachbau schickt nur die Ereignisse`, Array.isArray(reply?.events) && !("recordings" in reply) && !("incidents" in reply), J(Object.keys(reply || {})));
    await s.ev("return r.host.log.load().then(() => 1)");
    const merged = await s.ev("return r.host._hass.callWS({ type: 'alarmageddon/log' }).then((full) => JSON.stringify(full.systems) === JSON.stringify(r.host.log.systems))");
    check(`${tag}: zusammengesetzt ist es genau der ganze Stand`, merged === true);
    check(`${tag}: die Alarme stehen weiter da`, (await s.ev("return r.querySelectorAll('.ag-inc').length")) === before && before > 0, String(before));
    await s.tap('[data-log="pane"][data-pane="events"]');
    check(`${tag}: das neue Ereignis erscheint`, await s.waitFor("return r.querySelector('.ag-log-body')?.textContent.includes('Lena')", 5000));
    // Ein Teil, den das Panel nicht hat: alles neu holen, nie etwas Halbes zeigen
    await s.ev("r.host.log.systems = r.host.log.systems.map(({ recordings, ...x }) => x); return r.host.log.load().then(() => 1)");
    await s.ev("return r.host.log.load().then(() => 1)");
    check(`${tag}: fehlt ein Teil, holt das Panel wieder alles`, await s.ev("return r.host.log.systems.every((x) => Array.isArray(x.recordings) && Array.isArray(x.events) && Array.isArray(x.incidents))"));
    check(`${tag}: keine Fehler der Seite (Protokoll)`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();

    // ----- Pläne in "data" -----
    const p = await open(browser, { mobile, lang, query: "&plan=sample" });
    await p.ev("return r.host._fetch().then(() => 1)");
    const data = await p.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/data').slice(-1)[0]");
    check(`${tag}: das Panel nennt Revision und Kennung der Pläne`, data?.plan_revs?.e_haus === 3 && !!data.plan_tag, J(data));
    const same = await p.ev("return JSON.stringify(r.host._data.plans.systems.e_haus) === JSON.stringify(window.parent.__planPayload().systems.e_haus)");
    check(`${tag}: die Stockwerke bleiben dieselben`, same === true);
    check(`${tag}: der Plan steht in der Übersicht`, (await p.ev("return r.host.plan.floors.length")) === 3);
    await p.sim("const f = window.__planGet().floors; window.__setPlans(f.slice(0, 2)); return 1");
    await p.ev("return r.host._fetch().then(() => 1)");
    check(`${tag}: eine Änderung des Plans kommt an`, (await p.ev("return [r.host._data.plans.systems.e_haus.rev, r.host.plan.floors.length].join()")) === "4,2");
    check(`${tag}: keine Fehler der Seite (Plan)`, p.errors.length === 0, p.errors.join(" | "));

    // ----- Passt eine Antwort nicht zum gemerkten Stand, wartet _fetch die Wiederholung ab (1.141.1) -----
    // Der Nachbau nennt einmal eine Revision ohne Stockwerke, die das Panel nicht hat (kommt nur bei einem Fehler vor). Wer _fetch abwartet
    // (planEdit.reload, Speichern), muss danach den ganzen Plan haben, nie den Platzhalter ohne Kennung.
    // Mit 'all' bricht der Nachbau jede Antwort, aber höchstens 50-mal: eine Schleife im Panel (sie dreht ohne Zeitgeber und hielte die Seite an)
    // endet so und scheitert an der Prüfung unten, statt die Suite hängen zu lassen
    await p.sim("const real = window.__planPayload; window.__realPlanPayload = real; window.__brokenPlans = 'once'; window.__brokenCount = 0; window.__planPayload = (known, t) => { const x = real(known, t); if ((window.__brokenPlans === 'all' && ++window.__brokenCount <= 50) || (known && window.__brokenPlans === 'once')) { x.systems.e_haus = { rev: 999 }; if (window.__brokenPlans === 'once') window.__brokenPlans = ''; } return x; }; window.__calls.length = 0; return 1");
    const waited = await p.ev("return r.host._fetch().then(() => { const x = r.host._data.plans; return { tag: x.tag, rev: x.systems.e_haus?.rev, n: x.systems.e_haus?.floors?.length }; })");
    const asked = await p.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/data').slice(0, 2).map((c) => !!c.plan_revs)");
    check(`${tag}: scheitert das Zusammensetzen, wartet _fetch die Wiederholung ab (danach der ganze Plan mit Kennung)`,
      !!waited.tag && waited.rev === 4 && waited.n === 2 && J(asked) === "[true,false]", J({ waited, asked }));
    // Passt auch die ganze Antwort nicht: nur eine Wiederholung, die bisherigen Daten bleiben, nie eine Schleife
    await p.sim("window.__brokenPlans = 'all'; window.__calls.length = 0; return 1");
    await p.ev("return r.host._fetch().then(() => 1)");
    const tries = await p.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/data').length");
    await p.page.waitForTimeout(600);
    // Später höchstens ein Abruf des Takts dazu (mit seiner Wiederholung); eine Schleife fragte in dieser Zeit dutzendfach
    const later = await p.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/data').length");
    check(`${tag}: passt auch die ganze Antwort nicht: genau eine Wiederholung, keine Schleife, der Plan bleibt`,
      tries === 2 && later <= 4 && (await p.ev("return r.host._data.plans.systems.e_haus?.floors?.length")) === 2, J({ tries, later }));
    await p.sim("window.__planPayload = window.__realPlanPayload; return 1");
    check(`${tag}: keine Fehler der Seite (Wiederholung)`, p.errors.length === 0, p.errors.join(" | "));

    // ----- Felder fremder Dienste -----
    const html = (fd) => p.ev("const t = document.createElement('template'); t.innerHTML = r.host.actions._dataField('wert', arg, { domain: 'x', service: 'y', data: {}, extra: {} }); const i = t.content.querySelector('input'); return i ? { attrs: i.getAttributeNames().sort(), min: i.getAttribute('min'), max: i.getAttribute('max'), step: i.getAttribute('step'), type: i.dataset.type, range: i.type } : null", fd);
    const evil = '1" onmouseover="alert(1)';
    const bad = await html({ name: "Wert", selector: { number: { min: evil, max: 10, step: evil, mode: "slider" } } });
    check(`${tag}: ungültige Grenze: kein Attribut bricht aus, kein Schieber`, bad && !bad.attrs.includes("onmouseover") && bad.min === "" && bad.range === "number" && bad.step === "any", J(bad));
    const badRange = await html({ name: "Wert", selector: { number: { min: 0, max: 10, step: evil, mode: "slider" } } });
    check(`${tag}: ungültiger Schritt im Schieber: Schritt 1`, badRange && !badRange.attrs.includes("onmouseover") && badRange.range === "range" && badRange.step === "1", J(badRange));
    const typed = await p.ev("const t = document.createElement('template'); t.innerHTML = r.host.actions._dataField('wert', { selector: { ['x\" onclick=\"1']: {} } }, { domain: 'x', service: 'y', data: {}, extra: {} }); return [...t.content.querySelectorAll('*')].some((e) => e.hasAttribute('onclick'))");
    check(`${tag}: ein fremder Selektor-Typ bricht nicht aus`, typed === false);
    const good = await html({ name: "Wert", selector: { number: { min: 0, max: 100, step: 0.5, mode: "slider" } } });
    check(`${tag}: gültige Werte unverändert (Schieber)`, good?.range === "range" && good.min === "0" && good.max === "100" && good.step === "0.5", J(good));
    const box = await html({ name: "Wert", selector: { number: { min: "5", max: 2000 } } });
    check(`${tag}: gültige Werte unverändert (Zahlfeld)`, box?.range === "number" && box.min === "5" && box.max === "2000" && box.step === "any", J(box));
    const anyStep = await html({ name: "Wert", selector: { number: { min: 0, max: 1, step: "any", mode: "slider" } } });
    check(`${tag}: Schritt "any" bleibt`, anyStep?.step === "any", J(anyStep));
    await p.ctx.close();

    // ----- Ein Abruf, der vor dem Speichern des Plans losging, legt den alten Plan nie über den neuen -----
    const q = await open(browser, { mobile, lang, query: "&plan=sample", ...(mobile ? {} : { size: { width: 1400, height: 950 } }) });
    await q.waitFor("return !!r.host._data?.plans?.tag");
    // Die nächste Antwort von "data" wird jetzt berechnet (alter Plan), aber erst nach dem Speichern zugestellt
    await q.ev(`const h=r.host._hass; const orig=h.callWS.bind(h); window.__held=null; h.callWS=(m)=>{ if (m.type==='alarmageddon/data' && !window.__held) { const res=orig(m); return new Promise((ok)=>{ window.__held=()=>res.then(ok); }); } return orig(m); }; r.host._fetch(); return 1`);
    await q.waitFor("return !!window.__held");
    const rev0 = await q.ev("return r.host._data.plans.systems.e_haus.rev");
    const saved = await q.ev("const e=r.host.planEdit; return r.host._hass.callWS({ type: 'alarmageddon/save_plans', entry_id: 'e_haus', floors: r.host._data.plans.systems.e_haus.floors.map((f, i) => i === 0 ? { ...f, name: 'Untergeschoss' } : f), base_rev: r.host._data.plans.systems.e_haus.rev }).then((res) => { r.host._data.plans = res.plans; return res.plans.systems.e_haus.rev; })");
    await q.ev("window.__held(); return 1");
    await q.page.waitForTimeout(400);
    const after = await q.ev("const p=r.host._data.plans.systems.e_haus; return { rev: p.rev, name: p.floors[0].name }");
    check(`${tag}: die verspätete Antwort setzt den Plan nicht auf die ältere Revision zurück`, saved > rev0 && after.rev === saved && after.name === "Untergeschoss", J({ rev0, saved, after }));
    await q.ctx.close();
  }
}
await browser.close();
done();
