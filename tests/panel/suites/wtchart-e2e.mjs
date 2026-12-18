// 1.146.0 (Wunsch und Entscheide des Nutzers 2026-12-05, Mockup vorfall-grafik-v1, Variante A): Grafik in der Karte eines Vorfalls der Überwachung.
// Zeitachse an runden Zeiten, Werteachse, die Grenze rot gestrichelt mit Schild, der Vorfall als Band; darüber der Zeitraum als Reiterleiste
// (Vorfall, 1 Std., 3 Std., 24 Std., 7 Tage). "Vorfall" zeigt die festgehaltenen Werte sofort, die anderen holen den Verlauf des Sensors auf Abruf:
// der Reiter wechselt sofort, die alte Grafik bleibt gedimmt mit der Ladeanzeige, geholte Zeiträume werden gemerkt.
import { check, done, launch, open } from "../lib.mjs";

const J = JSON.stringify;
const T = {
  de: { chg: "Grenze geändert", chgAt: "(geändert ", pill10: "Grenze: über 10 °C", ok9: "In Ordnung: 9 °C oder tiefer", tabs: ["Vorfall", "1 Std.", "3 Std.", "24 Std.", "7 Tage"], pill: "Grenze: über 8 °C", pill2: "Grenze: über 70 %", ok: "In Ordnung: 7 °C oder tiefer", since: "Vorfall seit", ended: /^Vorfall .+ bis .+$/, none: "keinen Verlauf", failed: "konnte nicht geladen werden", legend: 5 },
  en: { chg: "Limit changed", chgAt: "(changed ", pill10: "Limit: above 10 °C", ok9: "OK: 9 °C or lower", tabs: ["Incident", "1 h", "3 h", "24 h", "7 days"], pill: "Limit: above 8 °C", pill2: "Limit: above 70 %", ok: "OK: 7 °C or lower", since: "Incident since", ended: /^Incident .+ to .+$/, none: "no history", failed: "could not be loaded", legend: 5 },
};
const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const t = T[lang];
    const s = await open(browser, { mobile, lang, query: "&watch=sample&monitor=1" });
    await s.page.waitForTimeout(400);
    await s.tap('[data-tab="log"]');
    await s.page.waitForTimeout(300);
    await s.tap('[data-log="pane"][data-pane="watch"]');
    await s.waitFor("return r.querySelectorAll('.ag-log-pane[data-pane=\"watch\"] .ag-wt').length === 2");
    const openCard = (n) => s.ev(`const c=r.querySelectorAll('.ag-log-pane[data-pane="watch"] .ag-wt')[${n}]; if (!c.classList.contains('open')) c.querySelector('[data-log="wt-toggle"]').click(); return 1`);
    const chart = (n = 0) => s.ev(`const c=r.querySelectorAll('.ag-log-pane[data-pane="watch"] .ag-wt')[${n}].querySelector('[data-wt-chart]'); if (!c) return null; const p=c.querySelector('.ag-wt-plot');
      return { range: c.dataset.range, busy: c.classList.contains('busy'), loader: !!c.querySelector('.ag-ld'), tabs: [...c.querySelectorAll('[data-log="wt-range"]')].map((b) => b.textContent.trim()), on: c.querySelector('[data-log="wt-range"].on')?.dataset.range,
        svg: !!p?.querySelector('svg'), pts: Number(p?.dataset.pts || 0), side: p?.dataset.side || '', limit: p?.querySelectorAll('.ag-wt-limit').length || 0, pill: p?.querySelector('.ag-wt-pill')?.textContent || '', flag: p?.querySelector('.ag-wt-flag')?.textContent || '',
        y: [...(p?.querySelectorAll('.ag-wt-lab.y') || [])].map((x) => x.textContent), ylim: p?.querySelector('.ag-wt-lab.y.lim')?.textContent || '', x: [...(p?.querySelectorAll('.ag-wt-lab.x') || [])].map((x) => x.textContent),
        bands: p?.querySelectorAll('.ag-wt-band').length || 0, own: p?.querySelectorAll('.ag-wt-band.own').length || 0, out: !!p?.querySelector('.ag-wt-line.out'), legend: c.querySelectorAll('.ag-wt-legend > span').length,
        text: p?.textContent.trim() || '', dim: p && p.firstElementChild ? Number(getComputedStyle(p.firstElementChild).opacity) : 1 }`);
    const calls = () => s.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/incident_history').map((c) => [c.entry_id, c.incident, c.hours])");
    const tapRange = (n, range) => s.ev(`r.querySelectorAll('.ag-log-pane[data-pane="watch"] .ag-wt')[${n}].querySelector('[data-log="wt-range"][data-range="${range}"]').click(); return 1`);
    const settled = (n, range) => s.waitFor(`const c=r.querySelectorAll('.ag-log-pane[data-pane="watch"] .ag-wt')[${n}].querySelector('[data-wt-chart]'); return c.dataset.range === "${range}" && !c.classList.contains('busy')`, 5000);

    await openCard(0);
    await s.waitFor("return !!r.querySelector('.ag-wt.open [data-wt-chart] svg')");
    let c = await chart();
    check(`${tag}: Reiter ${t.tabs.join(", ")}; "${t.tabs[0]}" ist gewählt`, J(c.tabs) === J(t.tabs) && c.on === "inc" && c.range === "inc", J([c.tabs, c.on]));
    check(`${tag}: "${t.tabs[0]}": die festgehaltenen Werte sofort, ohne Abruf`, c.svg && c.pts === 6 && !c.busy && (await calls()).length === 0, J([c.pts, await calls()]));
    check(`${tag}: die Grenze ist eingezeichnet: Linie, Schild "${t.pill}" und ihr Wert an der Werteachse`, c.limit === 1 && c.pill === t.pill && c.ylim === "8 °C" && c.side === "above", J([c.limit, c.pill, c.ylim, c.side]));
    // 1.155.0 (Meldung des Nutzers 2026-12-05): die Werte der Achse stehen ganz im eigenen Rand links der Grafik, keine Beschriftung ragt aus dem
    // Rahmen, und die Knöpfe unter der Grafik tragen ihren Text in einer Zeile
    const gutter = await s.ev(`const p=r.querySelector('.ag-log-pane[data-pane="watch"] .ag-wt .ag-wt-plot'); const pb=p.getBoundingClientRect(), ab=p.querySelector('.ag-wt-area').getBoundingClientRect();
      const ys=[...p.querySelectorAll(':scope > .ag-wt-lab.y:not([hidden])')].map((e) => e.getBoundingClientRect()); const all=[...p.querySelectorAll('.ag-wt-lab:not([hidden]), .ag-wt-tick:not([hidden]), .ag-wt-pill, .ag-wt-flag')].map((e) => e.getBoundingClientRect());
      const foot=[...r.querySelectorAll('.ag-log-pane[data-pane="watch"] .ag-wt .ag-inc-foot > .ag-btn')].map((b) => ({ h: b.getBoundingClientRect().height, lines: Math.round(b.scrollHeight / parseFloat(getComputedStyle(b).lineHeight || 20)) }));
      const tk=[...p.querySelectorAll('.ag-wt-tick:not([hidden])')].map((e) => e.getBoundingClientRect()); const hit=ys.some((y) => tk.some((t) => y.left < t.right && y.right > t.left && y.top < t.bottom && y.bottom > t.top)); return { hit, yIn: !hit && ys.length > 0 && ys.every((y) => y.left >= pb.left - 0.5 && y.right <= ab.left + 0.5), inside: all.every((e) => e.left >= pb.left - 0.5 && e.right <= pb.right + 0.5), btn: foot.every((f) => f.h <= 46), n: foot.length }`);
    check(`${tag}: Werteachse ganz sichtbar im Rand links, keine Beschriftung ausserhalb, Knöpfe einzeilig`, gutter.yIn && gutter.inside && gutter.btn && gutter.n >= 2, J(gutter));
    if (mobile) {
      // 1.156.1 (Wunsch des Nutzers 2026-12-06): am Handy zwei gleich breite Spalten, "Löschen" rechts und nur so breit wie eine Spalte, kurzer Text
      await openCard(1);
      const fl = await s.ev(`const f=r.querySelectorAll('.ag-log-pane[data-pane="watch"] .ag-wt')[1].querySelector('.ag-inc-foot'); const fb=f.getBoundingClientRect(); const b=[...f.children].map((x) => x.getBoundingClientRect());
        const seen=f.querySelector('[data-log="wt-seen"]'), del=f.querySelector('[data-log="wt-delete"]').getBoundingClientRect();
        return { n: b.length, same: b.every((x) => Math.abs(x.width - b[0].width) < 1.5), half: Math.abs(b[0].width * 2 + 8 - fb.width) < 3, row: Math.abs(b[0].top - b[1].top) < 1, left: Math.abs(del.left - fb.left) < 1.5 && del.top > b[0].bottom && Math.abs(del.left - seen.getBoundingClientRect().left) < 1.5,
          one: [...f.children].every((x) => x.scrollWidth <= x.clientWidth + 1 && x.getBoundingClientRect().height <= 46), text: seen.textContent.trim(), aria: seen.getAttribute('aria-label') }`);
      check(`${tag}: Knöpfe des Vorfalls: zwei gleich breite Spalten, "Löschen" links unter "Gelesen" halb breit, alles einzeilig, kurzer Text mit langer Beschriftung`, fl.n === 3 && fl.same && fl.half && fl.row && fl.left && fl.one && (fl.text === (lang === "de" ? "Gelesen" : "Read") || fl.text === (lang === "de" ? "Ungelesen" : "Unread")), J(fl));
      check(`${tag}: der kurze Text trägt die lange Beschriftung`, /markieren|Mark as/.test(fl.aria || ""), J(fl));
    }
    check(`${tag}: Werteachse mit mehreren Werten, Zeitachse mit Uhrzeiten`, c.y.length >= 4 && c.x.length >= 1 && c.x.every((x) => /^\d{1,2}:\d{2}/.test(x)), J([c.y, c.x]));
    check(`${tag}: der Vorfall als Band mit Marke "${t.since} …", die Linie jenseits der Grenze hervorgehoben, Legende mit ${t.legend} Einträgen`, c.own === 1 && c.flag.startsWith(t.since) && c.out && c.legend === t.legend, J([c.own, c.flag, c.out, c.legend]));
    // 1.148.0 (Mockup vorfall-rueckkehr-v1, Variante A): Linie "In Ordnung" aus der Rückkehr-Spanne, Pufferzone, Uhrzeit des Beginns auf der Zeitachse
    const extra = (n = 0) => s.ev(`const p=r.querySelectorAll('.ag-log-pane[data-pane="watch"] .ag-wt')[${n}].querySelector('.ag-wt-plot'); const q=(x) => x ? Math.round(x.getBoundingClientRect().left + x.getBoundingClientRect().width / 2) : null;
      return { ok: p.dataset.ok, lines: p.querySelectorAll('.ag-wt-ok').length, buf: p.querySelectorAll('.ag-wt-buf').length, okPill: p.querySelector('.ag-wt-pill.okl')?.textContent || '', yok: p.querySelector('.ag-wt-lab.y.okl')?.textContent || '',
        ticks: [...p.querySelectorAll('.ag-wt-tick')].map((x) => [x.classList.contains('end') ? 'end' : 'start', x.textContent, q(x)]), edges: [...p.querySelectorAll('.ag-wt-edge')].map((x) => [x.classList.contains('end') ? 'end' : 'start', q(x)]),
        flag: p.querySelector('.ag-wt-flag').textContent, labs: [...p.querySelectorAll('.ag-wt-lab.x:not([hidden])')].map((x) => q(x)), zone: p.querySelectorAll('.ag-wt-zone').length }`);
    const e0 = await extra();
    check(`${tag}: grüne Linie "${t.ok}" bei 7 °C mit Pufferzone, keine rote Fläche mehr`, e0.ok === "7" && e0.lines === 1 && e0.buf === 1 && e0.okPill === t.ok && /7/.test(e0.yok) && e0.zone === 0, J(e0));
    check(`${tag}: der Beginn steht mit seiner Uhrzeit auf der Zeitachse, unter der senkrechten Linie`, e0.ticks.length === 1 && e0.ticks[0][0] === "start" && e0.flag.endsWith(e0.ticks[0][1]) && e0.edges.length === 1 && Math.abs(e0.edges[0][1] - e0.ticks[0][2]) <= 14, J(e0));
    check(`${tag}: keine runde Uhrzeit überdeckt die Marke`, e0.labs.every((x) => Math.abs(x - e0.ticks[0][2]) > 30), J(e0));
    // Ein älterer Vorfall kennt die Rückkehr-Spanne nicht: keine grüne Linie, die Grafik steht wie bisher mit der Grenze da
    await s.sim("window.__watch[0] = { ...window.__watch[0], margin: undefined, op: undefined }; window.__watchRev = (window.__watchRev || 0) + 1; return 1");
    await s.ev("r.host.log.rev = null; r.host.log.load(); return 1");
    check(`${tag}: ohne gespeicherte Rückkehr-Spanne (älterer Vorfall): keine Linie "In Ordnung", die Grenze bleibt`, await s.waitFor("const p=r.querySelector('.ag-wt.open .ag-wt-plot'); return !!p && p.dataset.ok === '' && !p.querySelector('.ag-wt-ok') && !p.querySelector('.ag-wt-pill.okl') && p.querySelectorAll('.ag-wt-limit').length === 1 && p.dataset.side === 'above'", 8000));
    await s.sim("window.__watch[0] = { ...window.__watch[0], margin: 1, op: 'above' }; window.__watchRev = (window.__watchRev || 0) + 1; return 1");
    await s.ev("r.host.log.rev = null; r.host.log.load(); return 1");
    await s.waitFor("return r.querySelector('.ag-wt.open .ag-wt-plot')?.dataset.ok === '7'", 8000);
    const fit = await s.ev("const c=r.querySelector('.ag-wt.open [data-wt-chart]'); const a=c.getBoundingClientRect(), seg=c.querySelector('.ag-wt-range').getBoundingClientRect(); return { seg: seg.left >= a.left - 1 && seg.right <= a.right + 1, h: Math.round(c.querySelector('svg').getBoundingClientRect().height), kaps: !!c.querySelector('.ag-wt-range').dataset.seg }");
    check(`${tag}: die Reiterleiste passt in die Karte (Leiste mit Kapsel), die Grafik ist 200 px hoch`, fit.seg && fit.h === 200 && fit.kaps, J(fit));

    // Anderer Zeitraum: der Reiter wechselt sofort, die alte Grafik bleibt gedimmt mit der Ladeanzeige, dann der Verlauf vom Server
    await s.sim("window.__delay = { 'alarmageddon/incident_history': 700 }; return 1");
    await tapRange(0, 24);
    await s.page.waitForTimeout(200);
    c = await chart();
    check(`${tag}: "${t.tabs[3]}" angetippt: der Reiter ist sofort gewählt, die bisherige Grafik gedimmt, darüber die Ladeanzeige`, c.range === "24" && c.on === "24" && c.busy && c.loader && c.svg && c.dim < 0.5, J([c.range, c.busy, c.loader, c.dim]));
    await settled(0, 24);
    c = await chart();
    const id = await s.sim("return window.__watch[0].id");
    check(`${tag}: geladen: der Verlauf von 24 Stunden (viele Werte), ein Abruf mit Anlage, Vorfall und Stunden`, c.pts > 100 && !c.loader && J(await calls()) === J([["e_haus", id, 24]]), J([c.pts, await calls()]));
    check(`${tag}: auch im Vergleich: Grenze, Schild, Band des Vorfalls am rechten Rand`, c.limit === 1 && c.pill === t.pill && c.own === 1 && c.flag.startsWith(t.since), J([c.pill, c.own, c.flag]));
    await s.sim("window.__delay = {}; return 1");
    await tapRange(0, "inc");
    c = await chart();
    check(`${tag}: zurück zu "${t.tabs[0]}": sofort die Werte des Vorfalls`, c.range === "inc" && c.pts === 6 && !c.busy);
    await tapRange(0, 24);
    await s.page.waitForTimeout(250);
    c = await chart();
    check(`${tag}: ein geholter Zeitraum ist gemerkt: kein zweiter Abruf, die Grafik steht sofort da`, c.pts > 100 && !c.busy && (await calls()).length === 1, J(await calls()));
    await tapRange(0, 168);
    await settled(0, 168);
    c = await chart();
    check(`${tag}: "${t.tabs[4]}": die Zeitachse nennt Tage statt Uhrzeiten`, c.x.length >= 2 && c.x.every((x) => !x.includes(":") && /\d/.test(x)), J(c.x));
    await tapRange(0, 1);
    await settled(0, 1);
    await tapRange(0, 3);
    await settled(0, 3);
    check(`${tag}: jeder Zeitraum fragt mit seinen Stunden`, J((await calls()).map((x) => x[2])) === J([24, 168, 1, 3]), J(await calls()));

    // Der Abruf scheitert: ein Hinweis statt einer leeren Grafik; ein weiterer Tipp fragt wieder
    await openCard(1);
    await s.waitFor("return r.querySelectorAll('.ag-wt.open [data-wt-chart]').length === 2");
    c = await chart(1);
    check(`${tag}: beendeter Vorfall (Luftfeuchtigkeit): Schild "${t.pill2}", Marke mit Beginn und Ende`, c.pill === t.pill2 && t.ended.test(c.flag), J([c.pill, c.flag]));
    const e1 = await extra(1);
    check(`${tag}: beendeter Vorfall: Beginn (orange) und Ende (grün) stehen mit Uhrzeit auf der Zeitachse, Linie "In Ordnung" bei 67 %`, e1.ok === "67" && e1.ticks.map((x) => x[0]).join() === "start,end" && e1.edges.length === 2 && e1.ticks[1][2] - e1.ticks[0][2] > 30, J(e1));
    await s.sim("window.__failIncHistory = [{ code: 'unknown_error', message: 'kaputt' }]; return 1");
    await tapRange(1, 24);
    await settled(1, 24);
    await s.page.waitForTimeout(200);
    c = await chart(1);
    check(`${tag}: der Abruf scheitert: die Werte des Vorfalls bleiben nicht fälschlich stehen, ein Hinweis steht da`, !c.svg && c.text.includes(t.failed), J([c.svg, c.text]));
    await tapRange(1, 24);
    await settled(1, 24);
    await s.page.waitForTimeout(200);
    c = await chart(1);
    check(`${tag}: noch einmal angetippt: jetzt lädt der Verlauf`, c.svg && c.pts > 100, J([c.svg, c.pts]));
    // Review 2026-12-14 (PVIEW-9): zeichnet das Protokoll unverändert neu (bei laufendem Alarm jede Sekunde), werden die Grafiken nicht neu vermessen
    const lay = await s.ev("const l=r.host.log; l.render(); const o=l._wtLayout; let n=0; l._wtLayout=function (v) { n += 1; return o.call(this, v); }; l.render(); const same=n; r.host._lastHtml.delete(r.host._view.querySelector('.ag-log-body')); l.render(); l._wtLayout=o; return { same, fresh: n - same, plots: r.querySelectorAll('.ag-wt-plot').length }");
    check(`${tag}: unverändertes Protokoll: die Grafiken werden nicht neu vermessen, neu geschrieben schon`, lay.same === 0 && lay.fresh === 1 && lay.plots > 0, J(lay));
    check(`${tag}: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();

    // Home Assistant hat keinen Verlauf mehr (alter Vorfall): der Hinweis nennt es, "Vorfall" zeigt weiter die festgehaltenen Werte
    const e = await open(browser, { mobile, lang, query: "&watch=sample&monitor=1&wthist=empty" });
    await e.page.waitForTimeout(400);
    await e.tap('[data-tab="log"]');
    await e.page.waitForTimeout(300);
    await e.tap('[data-log="pane"][data-pane="watch"]');
    await e.waitFor("return r.querySelectorAll('.ag-log-pane[data-pane=\"watch\"] .ag-wt').length === 2");
    await e.ev("r.querySelector('.ag-log-pane[data-pane=\"watch\"] .ag-wt [data-log=\"wt-toggle\"]').click(); return 1");
    await e.waitFor("return !!r.querySelector('.ag-wt.open [data-wt-chart] svg')");
    await e.ev("r.querySelector('.ag-wt.open [data-log=\"wt-range\"][data-range=\"168\"]').click(); return 1");
    check(`${tag}: ohne Verlauf in Home Assistant: ein Hinweis, keine leere Grafik`, await e.waitFor(`const c=r.querySelector('.ag-wt.open [data-wt-chart]'); return !c.classList.contains('busy') && !c.querySelector('svg') && c.querySelector('.ag-wt-plot').textContent.includes(${J(t.none)})`, 5000));
    await e.ev("r.querySelector('.ag-wt.open [data-log=\"wt-range\"][data-range=\"inc\"]').click(); return 1");
    check(`${tag}: "${t.tabs[0]}" zeigt weiter die Werte des Vorfalls`, await e.waitFor("return Number(r.querySelector('.ag-wt.open .ag-wt-plot')?.dataset.pts) === 6", 3000));
    await e.ctx.close();

    // 1.156.0 (Entscheid des Nutzers 2026-12-05, Variante B "mit Verlauf"): die Grenze wurde während des Vorfalls von 8 auf 10 °C geändert. Die
    // Grafik zeichnet sie abschnittsweise, der Wechsel steht mit seiner Uhrzeit auf der Zeitachse, die Schilder nennen die geltende Grenze.
    const g = await open(browser, { mobile, lang, query: "&watch=sample&monitor=1&watchlimits=1" });
    await g.page.waitForTimeout(400);
    await g.tap('[data-tab="log"]');
    await g.page.waitForTimeout(300);
    await g.tap('[data-log="pane"][data-pane="watch"]');
    await g.waitFor("return r.querySelectorAll('.ag-log-pane[data-pane=\"watch\"] .ag-wt').length === 2");
    await g.ev("r.querySelector('.ag-log-pane[data-pane=\"watch\"] .ag-wt [data-log=\"wt-toggle\"]').click(); return 1");
    await g.waitFor("return !!r.querySelector('.ag-wt.open [data-wt-chart] svg')");
    const lim = await g.ev(`const c=r.querySelector('.ag-wt.open'); const p=c.querySelector('.ag-wt-plot'); const pb=p.getBoundingClientRect(); const mid=(x) => { const b=x.getBoundingClientRect(); return Math.round(b.left + b.width / 2); };
      const lines=[...p.querySelectorAll('.ag-wt-limit')].map((l) => ({ seg: l.dataset.seg, x1: Number(l.getAttribute('x1')), x2: Number(l.getAttribute('x2')), y: Number(l.getAttribute('y1')) }));
      const oks=[...p.querySelectorAll('.ag-wt-ok')].map((l) => ({ seg: l.dataset.seg, x1: Number(l.getAttribute('x1')), x2: Number(l.getAttribute('x2')), y: Number(l.getAttribute('y1')) }));
      const tk=p.querySelector('.ag-wt-tick.chg'), ed=p.querySelector('.ag-wt-edge.chg');
      return { segs: p.dataset.segs, ok: p.dataset.ok, lines, oks, pill: p.querySelector('.ag-wt-pill:not(.okl)')?.textContent || '', okPill: p.querySelector('.ag-wt-pill.okl')?.textContent || '',
        ylim: [...p.querySelectorAll('.ag-wt-lab.y.lim')].map((x) => x.textContent), tick: tk?.textContent || '', title: tk?.getAttribute('title') || '', tickMid: tk ? mid(tk) : null, edgeMid: ed ? mid(ed) : null,
        buf: p.querySelectorAll('.ag-wt-buf').length, legend: c.querySelector('.ag-wt-legend').textContent, fact: [...c.querySelectorAll('.ag-wt-fact')].map((f) => f.textContent).join(' | '),
        outside: [...p.querySelectorAll('.ag-wt-lab:not([hidden]), .ag-wt-tick:not([hidden]), .ag-wt-pill, .ag-wt-flag')].filter((x) => { const b=x.getBoundingClientRect(); return b.left < pb.left - 0.5 || b.right > pb.right + 0.5; }).map((x) => [x.className, x.textContent, Math.round(x.getBoundingClientRect().left - pb.left), Math.round(x.getBoundingClientRect().right - pb.right)]) }`);
    const [l0, l1] = lim.lines;
    check(`${tag}: Grenze geändert: zwei Abschnitte, 8 °C bis zum Wechsel, danach 10 °C (höher), an derselben Stelle aneinander`,
      lim.segs === "2" && lim.lines.length === 2 && l0.seg === "0" && l1.seg === "1" && Math.abs(l0.x2 - l1.x1) < 0.2 && l0.x1 < 5 && l1.x2 > 590 && l1.y < l0.y, J(lim.lines));
    // Der Wechsel liegt vor 20 Minuten, der Vorfall begann vor 40: ungefähr in der Mitte der Zeitachse
    const frac = (l0.x2 - 4) / (600 - 12);
    check(`${tag}: der Wechsel steht an der richtigen Stelle der Zeitachse (etwa in der Mitte)`, frac > 0.4 && frac < 0.6, J(frac));
    check(`${tag}: Marke "${t.chg}" mit Uhrzeit auf der Zeitachse, unter der senkrechten Linie des Wechsels`,
      /^\d{1,2}:\d{2}/.test(lim.tick) && lim.title.startsWith(t.chg) && lim.title.endsWith(lim.tick) && lim.edgeMid !== null && Math.abs(lim.tickMid - lim.edgeMid) <= 14, J(lim));
    check(`${tag}: die Schilder nennen die geltende Grenze: "${t.pill10}", "${t.ok9}"; die Werteachse beide Grenzen`,
      lim.pill === t.pill10 && lim.okPill === t.ok9 && lim.ok === "9" && lim.ylim.includes("8 °C") && lim.ylim.includes("10 °C"), J(lim));
    check(`${tag}: "In Ordnung" und Pufferzone je Abschnitt`, lim.oks.length === 2 && lim.oks[1].y < lim.oks[0].y && lim.buf === 2, J([lim.oks, lim.buf]));
    check(`${tag}: Legende nennt "${t.chg} …", die Angaben die geltende Grenze mit "${t.chgAt}…)"`, lim.legend.includes(t.chg) && /10 °C/.test(lim.fact) && lim.fact.includes(t.chgAt), J([lim.legend, lim.fact]));
    check(`${tag}: mit Wechsel der Grenze liegt keine Beschriftung ausserhalb der Grafik`, lim.outside.length === 0, J(lim.outside));
    check(`${tag}: keine Fehler in der Konsole (Grenze geändert)`, g.errors.length === 0, g.errors.join(" | "));
    await g.ctx.close();

    // 1.159.1 (Meldung des Nutzers 2026-12-06, &watchtight=1): Grenze zwei Minuten nach dem Beginn von 500 auf 2000 ppm gestellt, "In Ordnung"
    // 1800 ppm dicht darunter, das Ende ganz rechts. Keine Beschriftung überdeckt eine andere, keine ragt aus der Grafik, jede Uhrzeit steht an
    // ihrer Linie (die Linie liegt in der Pille oder höchstens 2 px daneben), die Schilder weichen nach oben und unten aus, kein Wert ragt in die Grafik
    const k = await open(browser, { mobile, lang, query: "&watch=sample&monitor=1&watchtight=1" });
    // Dazu fest kurz nach Mitternacht (Beginn gestern, Ende heute) und mitten am Tag (beide am selben Tag), unabhängig von der Uhrzeit des Laufs
    for (const [name, time, two] of [["kurz nach Mitternacht", "2026-12-06T00:40:00", true], ["mitten am Tag", "2026-12-06T14:40:00", false]]) {
      const n = await open(browser, { mobile, lang, query: "&watch=sample&monitor=1&watchtight=1", fixedTime: new Date(time) });
      await n.page.waitForTimeout(400);
      await n.tap('[data-tab="log"]');
      await n.page.waitForTimeout(300);
      await n.tap('[data-log="pane"][data-pane="watch"]');
      await n.waitFor("return r.querySelectorAll('.ag-log-pane[data-pane=\"watch\"] .ag-wt').length === 2");
      await n.ev("const c=r.querySelectorAll('.ag-log-pane[data-pane=\"watch\"] .ag-wt')[0]; if (!c.classList.contains('open')) c.querySelector('[data-log=\"wt-toggle\"]').click(); return 1");
      await n.waitFor("return !!r.querySelector('.ag-wt.open [data-wt-chart] svg')");
      await n.ev(`r.querySelector('.ag-wt.open [data-log="wt-range"][data-range="168"]').click(); return 1`);
      await n.waitFor(`const c=r.querySelector('.ag-wt.open [data-wt-chart]'); return c && c.dataset.range === '168' && !c.classList.contains('busy')`, 6000);
      await n.page.waitForTimeout(200);
      const q = await n.ev(`const p=r.querySelector('.ag-wt.open .ag-wt-plot'); const pb=p.getBoundingClientRect(); const t=[...p.querySelectorAll('.ag-wt-tick')].filter((e) => !e.hidden);
        const b=t.map((e) => e.getBoundingClientRect()); return { texts: t.map((e) => e.textContent), kinds: t.map((e) => [...e.classList].find((c) => c !== 'ag-wt-tick')),
          cut: b.some((a, i) => b.some((o, j) => j > i && a.left < o.right && a.right > o.left)), out: b.some((a) => a.left < pb.left - 0.5 || a.right > pb.right + 0.5) }`);
      check(`${tag}: 7 Tage, ${name}: ${two ? "Beginn und Ende tragen zwei Tage und stehen nebeneinander" : "ein Tag, nur das Ende steht da"}, nichts überdeckt sich oder ragt hinaus`,
        !q.cut && !q.out && q.kinds.includes("end") && (two ? new Set(q.texts).size === 2 && q.kinds.includes("start") : q.texts.length === 1), J(q));
      await n.ctx.close();
    }
    await k.page.waitForTimeout(400);
    await k.tap('[data-tab="log"]');
    await k.page.waitForTimeout(300);
    await k.tap('[data-log="pane"][data-pane="watch"]');
    await k.waitFor("return r.querySelectorAll('.ag-log-pane[data-pane=\"watch\"] .ag-wt').length === 2");
    await k.ev("const c=r.querySelectorAll('.ag-log-pane[data-pane=\"watch\"] .ag-wt')[0]; if (!c.classList.contains('open')) c.querySelector('[data-log=\"wt-toggle\"]').click(); return 1");
    await k.waitFor("return !!r.querySelector('.ag-wt.open [data-wt-chart] svg')");
    const tight = () => k.ev(`const p=r.querySelector('.ag-wt.open .ag-wt-plot'); const pb=p.getBoundingClientRect(), ab=p.querySelector('.ag-wt-area').getBoundingClientRect();
      const els=[...p.querySelectorAll('.ag-wt-lab, .ag-wt-tick, .ag-wt-pill, .ag-wt-flag')].filter((e) => !e.hidden).map((e) => [e.className + ': ' + e.textContent, e.getBoundingClientRect()]);
      const hits=[]; for (let i=0;i<els.length;i++) for (let j=i+1;j<els.length;j++) { const a=els[i][1], b=els[j][1]; if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) hits.push(els[i][0] + ' / ' + els[j][0]); }
      const out=els.filter(([, b]) => b.left < pb.left - 0.5 || b.right > pb.right + 0.5 || b.top < pb.top - 0.5 || b.bottom > pb.bottom + 0.5).map(([n]) => n);
      const edges=[...p.querySelectorAll('.ag-wt-edge')].map((e) => [[...e.classList].find((c) => c !== 'ag-wt-edge'), e.getBoundingClientRect().left + e.getBoundingClientRect().width / 2]);
      const far=[...p.querySelectorAll('.ag-wt-tick')].filter((t) => !t.hidden).filter((t) => { const b=t.getBoundingClientRect(); const kind=[...t.classList].find((c) => c !== 'ag-wt-tick'); return !edges.some(([e, x]) => e === kind && x >= b.left - 2.5 && x <= b.right + 2.5); }).map((t) => t.textContent);
      const ticks=[...p.querySelectorAll('.ag-wt-tick')].filter((t) => !t.hidden).map((t) => [...t.classList].find((c) => c !== 'ag-wt-tick'));
      const yIn=[...p.querySelectorAll(':scope > .ag-wt-lab.y')].filter((e) => !e.hidden).every((e) => e.getBoundingClientRect().right <= ab.left + 0.5);
      const lim=p.querySelector('.ag-wt-pill:not(.okl)').getBoundingClientRect(), ok=p.querySelector('.ag-wt-pill.okl').getBoundingClientRect();
      const ly=[...p.querySelectorAll('.ag-wt-limit[data-seg="1"]')].map((l) => l.getBoundingClientRect().top)[0], oy=[...p.querySelectorAll('.ag-wt-ok[data-seg="1"]')].map((l) => l.getBoundingClientRect().top)[0];
      const texts=[...p.querySelectorAll('.ag-wt-tick')].filter((t) => !t.hidden).map((t) => t.textContent);
      return { hits, out, far, ticks, texts, yIn, sides: lim.bottom <= ly + 1 && ok.top >= oy - 1 }`);
    // Im Zeitraum "7 Tage" tragen Beginn und Ende den Tag statt der Uhrzeit. Liegt Mitternacht dazwischen (der Vorfall begann vor 83 Minuten: in der
    // CI kurz nach 00:00 UTC), sind es zwei verschiedene Tage an fast derselben Stelle: dann stehen beide ohne Überlappen nebeneinander (log.js
    // wtTicks, letzter Ausweg), eine davon nicht an ihrer Linie. Bis 2.31.0 fiel die Prüfung darum jede Nacht eine gute Stunde lang durch.
    const atLines = (q, days) => q.far.length === 0 || (days && new Set(q.texts).size > 1 && q.far.length < q.texts.length);
    for (const range of ["inc", 3, 168]) {
      if (range !== "inc") {
        await k.ev(`r.querySelector('.ag-wt.open [data-log="wt-range"][data-range="${range}"]').click(); return 1`);
        await k.waitFor(`const c=r.querySelector('.ag-wt.open [data-wt-chart]'); return c && c.dataset.range === '${range}' && !c.classList.contains('busy')`, 6000);
        await k.page.waitForTimeout(200);
      }
      const x = await tight();
      check(`${tag}: dichte Grenzen (${range}): keine Beschriftung überdeckt eine andere oder ragt hinaus, jeder Wert der Achse steht im Rand`, x.hits.length === 0 && x.out.length === 0 && x.yIn, J(x));
      check(`${tag}: dichte Grenzen (${range}): jede Uhrzeit an ihrer Linie, Beginn und Ende immer da`, atLines(x, range === 168) && x.ticks.includes("end") && (x.ticks.includes("start") || range === 168), J(x));
      check(`${tag}: dichte Grenzen (${range}): Schild "Grenze" über, "In Ordnung" unter seiner Linie`, x.sides, J(x));
      // Am Handy im Zeitraum "3 Std." haben drei Uhrzeiten ("11:37 AM") neben dem Ende keinen Platz: dann fällt der Wechsel weg (die Legende nennt ihn)
      if (range === "inc" || (range === 3 && !mobile)) check(`${tag}: dichte Grenzen (${range}): Beginn und Wechsel zwei Minuten auseinander stehen beide da`, x.ticks.includes("start") && x.ticks.includes("chg"), J(x));
    }
    // Andere Breite (Drehen, Fenstergrösse): die Beschriftung wird neu gelegt; am Handy auch sehr schmal (320 px): ein zu breites Schild
    // bricht dann auf zwei Zeilen um, statt über die Werte der Achse zu laufen (in der CI mit breiterer Schrift schon bei 360 px)
    for (const size of mobile ? [{ width: 360, height: 780 }, { width: 320, height: 700 }] : [{ width: 1100, height: 800 }]) {
      await k.page.setViewportSize(size);
      await k.page.waitForTimeout(500);
      const z = await tight();
      // Ohne Überdecken geht vor "über und unter der Linie": bei 320 px brechen die Schilder um, über der Linie bleibt unter der Marke des Vorfalls kein Platz
      check(`${tag}: dichte Grenzen bei ${size.width} px Breite: weiter ohne Überdecken und an den Linien`, z.hits.length === 0 && z.out.length === 0 && atLines(z, true) && (z.sides || size.width < 360), J(z));
    }
    check(`${tag}: keine Fehler in der Konsole (dichte Grenzen)`, k.errors.length === 0, k.errors.join(" | "));
    await k.ctx.close();
  }
}
// Review 2026-12-14 (PVIEW-10): die Grafik eines laufenden Vorfalls mit gewähltem Zeitraum lädt nach, sobald ihr Stand älter ist als eine Minute
// (bis 2.17.4 blieb die Kurve beim ersten Abruf stehen); ein beendeter Vorfall fragt nicht neu
{
  const s = await open(browser, { lang: "de", query: "&watch=sample&monitor=1" });
  await s.tap('[data-tab="log"]');
  await s.page.waitForTimeout(300);
  await s.tap('[data-log="pane"][data-pane="watch"]');
  await s.waitFor("return r.querySelectorAll('.ag-log-pane[data-pane=\"watch\"] .ag-wt').length === 2");
  const running = await s.ev("return r.host.log.watch().findIndex((w) => !w.end)");
  const calls = () => s.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/incident_history').length");
  await s.ev(`const c=r.querySelectorAll('.ag-log-pane[data-pane="watch"] .ag-wt')[${running}]; if (!c.classList.contains('open')) c.querySelector('[data-log="wt-toggle"]').click(); return 1`);
  await s.waitFor("return !!r.querySelector('.ag-wt.open [data-wt-chart]')");
  await s.ev(`r.querySelectorAll('.ag-log-pane[data-pane="watch"] .ag-wt')[${running}].querySelector('[data-log="wt-range"][data-range="24"]').click(); return 1`);
  await s.waitFor("return r.host.log.wtHist.size > 0 && !r.host.log.wtBusy.size", 5000);
  const n0 = await calls();
  await s.ev("r.host.log.render(); return 1");
  await s.page.waitForTimeout(300);
  check("laufender Vorfall: frischer Stand, kein neuer Abruf beim Neuzeichnen", (await calls()) === n0, `${n0}`);
  await s.ev("for (const v of r.host.log.wtHist.values()) v.at -= 61000; r.host.log.render(); return 1");
  check("laufender Vorfall: nach einer Minute lädt die Grafik von selbst nach", await s.waitFor(`return window.parent.__calls.filter((c) => c.type === 'alarmageddon/incident_history').length === ${n0 + 1}`, 5000), `${n0} → ${await calls()}`);
  check("keine Fehler (Nachladen)", s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}
await browser.close();
done();
