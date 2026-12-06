// 1.130.0: Vorfälle der Überwachung. Eine ausgelöste Regel steht im Protokoll in einem eigenen Reiter (nie unter den Alarmen), mit
// gelesen/ungelesen, einem orangen Kreis im Kopf (nie rot) und einem kleinen Werteverlauf; je Regel der Schalter "Als Vorfall festhalten".
import { check, done, launch, open, outDir } from "../lib.mjs";

const J = JSON.stringify;
const T = {
  de: { tab: "Überwachung", ok: "Wieder in Ordnung", run: "Läuft", sw: "Als Vorfall festhalten", read: "Als gelesen markieren", unread: "Als ungelesen markieren" },
  en: { tab: "Monitoring", ok: "Back to normal", run: "Running", sw: "Keep as an incident", read: "Mark as read", unread: "Mark as unread" },
};

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const t = T[lang];
    const s = await open(browser, { mobile, lang, query: "&watch=sample&monitor=1" });
    const calls = () => s.sim("return (window.__watchCalls || []).map((c) => [c.type, c.seen === false ? 'unread' : 'x'].join(':'))");
    await s.waitFor("return !!r.querySelector('.ag-headsys')");

    // ----- Oranger Kreis im Kopf -----
    const btn = await s.ev("const b=r.querySelector('.ag-headsys .ag-wtbtn'); if(!b) return null; const c=getComputedStyle(b); const warn=getComputedStyle(r.host).getPropertyValue('--ag-warning').trim(); const err=getComputedStyle(r.host).getPropertyValue('--ag-error').trim(); return { title: b.title, primary: c.getPropertyValue('--ag-primary').trim(), warn, err, red: r.querySelectorAll('.ag-headsys .ag-albtn:not(.ag-wtbtn)').length }");
    check(`${tag}: ein ungelesener Vorfall zeigt im Kopf einen orangen Kreis (nicht den roten des Alarms)`, btn && btn.title.length > 5 && btn.red === 0 && btn.primary !== btn.err, J(btn));
    await s.page.screenshot({ path: `${outDir}watch-head-${lang}-${mobile ? "mobile" : "desktop"}.png` });
    await s.tap('.ag-headsys .ag-wtbtn');
    await s.waitFor("return !!r.querySelector('.ag-log-pane[data-pane=\"watch\"]:not([hidden]) .ag-wt')");
    const panes = await s.ev("return [...r.querySelectorAll('.ag-log-seg [data-log=\"pane\"]')].map((b) => [b.dataset.pane, b.textContent.trim(), b.classList.contains('on')])");
    check(`${tag}: der Kreis führt nach Protokoll › "${t.tab}", ein eigener Reiter zwischen Alarmen und Ereignissen`, J(panes.map((p) => p[0])) === J(["alarms", "watch", "events"]) && panes[1][1] === t.tab && panes[1][2], J(panes));
    const cards = await s.ev("return [...r.querySelectorAll('.ag-log-pane[data-pane=\"watch\"] .ag-wt')].map((c) => ({ open: c.classList.contains('open'), text: c.querySelector('.ag-inc-text b').textContent, tag: c.querySelector('.ag-tag').textContent, dot: !!c.querySelector('.ag-unread-dot'), facts: c.querySelectorAll('.ag-wt-fact').length, chart: !!c.querySelector('[data-wt-chart] path'), limit: c.querySelectorAll('.ag-wt-limit').length, del: !!c.querySelector('[data-log=\"wt-delete\"]') }))");
    check(`${tag}: zwei Vorfälle, der neueste (laufend) ist aufgeklappt mit Angaben, Werteverlauf und Grenze, ohne "Löschen"`, cards.length === 2 && cards[0].open && cards[0].tag === t.run && cards[0].facts >= 8 && cards[0].chart && cards[0].limit === 1 && !cards[0].del && !cards[1].open, J(cards));
    check(`${tag}: unter den Alarmen steht kein Vorfall der Überwachung`, await s.ev("return !r.querySelector('.ag-log-pane[data-pane=\"alarms\"] .ag-wt')"));
    check(`${tag}: der Vorfall gilt damit als gesehen: der Server bekommt es, der Kreis ist weg`, await s.waitFor("return !r.querySelector('.ag-headsys .ag-wtbtn')") && J(await calls()) === J(["incident_seen:x"]), J(await calls()));
    await s.page.screenshot({ path: `${outDir}watch-log-${lang}-${mobile ? "mobile" : "desktop"}.png` });

    // ----- Beendeter Vorfall: aufklappen, als ungelesen markieren, löschen -----
    await s.ev("r.querySelectorAll('.ag-log-pane[data-pane=\"watch\"] [data-log=\"wt-toggle\"]')[1].click(); return 1");
    await s.waitFor("return r.querySelectorAll('.ag-log-pane[data-pane=\"watch\"] .ag-wt.open').length === 2");
    const second = await s.ev("const c=r.querySelectorAll('.ag-log-pane[data-pane=\"watch\"] .ag-wt')[1]; return { tag: c.querySelector('.ag-tag').textContent, facts: c.querySelectorAll('.ag-wt-fact').length, seen: c.querySelector('[data-log=\"wt-seen\"]').getAttribute('aria-label'), del: !!c.querySelector('[data-log=\"wt-delete\"]'), fits: c.getBoundingClientRect().right <= r.host.getBoundingClientRect().right + 1 }");
    check(`${tag}: der beendete Vorfall nennt "${t.ok}", hat "Löschen" und "${t.unread}", nichts läuft über`, second.tag === t.ok && second.facts >= 9 && second.del && second.seen === t.unread && second.fits, J(second));
    await s.ev("r.querySelectorAll('.ag-log-pane[data-pane=\"watch\"] .ag-wt')[1].querySelector('[data-log=\"wt-seen\"]').click(); return 1");
    check(`${tag}: als ungelesen markiert: Punkt am Vorfall, der orange Kreis erinnert wieder`, await s.waitFor("const c=r.querySelectorAll('.ag-log-pane[data-pane=\"watch\"] .ag-wt')[1]; return !!c?.querySelector('.ag-unread-dot') && !!r.querySelector('.ag-headsys .ag-wtbtn')") && (await calls()).includes("incident_seen:unread"), J(await calls()));
    await s.ev("r.querySelectorAll('.ag-log-pane[data-pane=\"watch\"] .ag-wt')[1].querySelector('[data-log=\"wt-delete\"]').click(); return 1");
    await s.waitFor("return r.getElementById('ag-confirm').open");
    await s.ev("r.querySelector('#ag-confirm [data-c=\"yes\"]').click(); return 1");
    check(`${tag}: nach der Rückfrage gelöscht: ein Vorfall bleibt, der Kreis ist weg`, await s.waitFor("return r.querySelectorAll('.ag-log-pane[data-pane=\"watch\"] .ag-wt').length === 1 && !r.querySelector('.ag-headsys .ag-wtbtn')") && (await calls()).includes("delete_incident:x"), J(await calls()));

    // ----- Regel: Schalter "Als Vorfall festhalten" -----
    await s.tap('[data-tab="config"]');
    await s.tap('[data-sub="actions"]');
    await s.waitFor("return !!r.querySelector('[data-wf=\"mon-edit\"]') || !!r.querySelector('.ag-modeseg')");
    if (!(await s.ev("return !!r.querySelector('[data-wf=\"mon-edit\"]')"))) await s.ev("[...r.querySelectorAll('.ag-modeseg button')].at(-1).click(); return 1");
    await s.waitFor("return !!r.querySelector('[data-wf=\"mon-edit\"]')");
    await s.ev("r.querySelector('[data-wf=\"mon-edit\"]').click(); return 1");
    await s.waitFor("return r.getElementById('ag-mon').open && !!r.querySelector('#ag-mon [data-wf=\"mon-incident\"]')");
    const sw = await s.ev("const b=r.querySelector('#ag-mon [data-wf=\"mon-incident\"]'); const row=b.closest('.ag-setrow'); return { on: b.getAttribute('aria-checked'), label: row.querySelector('b').textContent, left: b.getBoundingClientRect().left < row.querySelector('b').getBoundingClientRect().left }");
    check(`${tag}: die Regel hat den Schalter "${t.sw}", standardmässig an, links vom Text`, sw.on === "true" && sw.label === t.sw && sw.left, J(sw));
    await s.ev("r.querySelector('#ag-mon [data-wf=\"mon-incident\"]').click(); return 1");
    await s.waitFor("return r.querySelector('#ag-mon [data-wf=\"mon-incident\"]').getAttribute('aria-checked') === 'false'");
    await s.ev("r.querySelector('#ag-mon [data-wf=\"mon-save-form\"]').click(); return 1");
    await s.waitFor("return !r.getElementById('ag-mon').open");
    await s.sim("window.__calls.length = 0; return 1");
    await s.tap('[data-wf="mon-save"]');
    await s.page.waitForFunction(() => window.__calls.some((c) => JSON.stringify(c).includes('"monitors"')), null, { timeout: 8000 });
    const saved = await s.sim("const c=window.__calls.find((x) => JSON.stringify(x).includes('\"monitors\"')); const m=(c.monitors || c.options?.monitors || [])[0]; return m ? m.incident : 'keine Regel'");
    check(`${tag}: ausgeschaltet und gespeichert: die Regel trägt incident: false`, saved === false, J(saved));
    check(`${tag}: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
    await s.page.context().close();
  }
}
await browser.close();
done();
