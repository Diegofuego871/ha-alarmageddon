// 1.105.1 (Wunsch des Nutzers 2026-11-30): Kachel "Empfangsprüfung" im Fenster des Selbsttests, seit 1.165.0 unter dem Ergebnis, seit 1.165.0 mit der Übersicht der Gruppen. Zeigt auf einen Blick, ob bei allen
// Handys alles ankommt (aus, in Ordnung, keine Bestätigung), und führt über den runden Pfeil zur Übersicht der Empfängergruppen. Je Sprache, Desktop und Handy.
import { check, done, launch, open } from "../lib.mjs";

const T = {
  de: { off: "Empfangsprüfung aus", fail: "Empfangsprüfung: keine Bestätigung", reached: "1 erreicht", failed: "1 ausgefallen", open: "Empfängergruppen anzeigen", groups: "Empfängergruppen", running: "Prüfung läuft", na: "nicht prüfbar" },
  en: { off: "Reception check off", fail: "Reception check: no answer", reached: "1 reached", failed: "1 failed", open: "Show recipient groups", groups: "Recipient groups", running: "Check running", na: "not testable" },
};

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const t = T[lang];
    // Ohne eingeschaltete Prüfung: die Kachel sagt "aus"
    let s = await open(browser, { mobile, lang, query: "&groups=unused" });
    await s.tap('[data-st="open"]');
    await s.waitFor("return r.getElementById('ag-selftest').open");
    const tile = () => s.ev("const d=r.getElementById('ag-selftest'); const c=d.querySelector('.ag-st-dl'); const about=d.querySelector('.ag-st-about'); const res=d.querySelector('.ag-st-list > .ag-card:not(.ag-st-dl), .ag-st-list > .ag-st-group'); return c ? { text: c.innerText, after: Boolean(about && res && (about.compareDocumentPosition(res) & Node.DOCUMENT_POSITION_FOLLOWING) && (res.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING) && about === d.querySelector('.ag-st-list').firstElementChild), arrow: c.querySelector('.ag-cbtn[data-st=\"dl-open\"]')?.getAttribute('aria-label') || '', tone: c.querySelector('.ag-mini').className } : null");
    let x = await tile();
    check(`${tag}: ohne eingeschaltete Prüfung steht die Kachel "${t.off}" unter dem Ergebnis, "Was prüft der Selbsttest?" zuoberst (seit 1.165.0), mit rundem Pfeil "${t.open}"`, x && x.text.includes(t.off) && x.after && x.arrow === t.open, JSON.stringify(x));
    check(`${tag}: ohne eingeschaltete Prüfung keine Übersicht der Gruppen`, await s.ev("return !r.querySelector('#ag-selftest .ag-st-dlrows')"));
    // Die ganze Fläche der Karte "Keine Probleme gefunden" ist ein Knopf (Wunsch des Nutzers 2026-11-30): ein Tipp auf ihren Text öffnet die Liste "Geprüft"
    await (await s.el('#ag-selftest .ag-st-ok:not(.ag-st-dl) b')).hover();
    check(`${tag}: mit der Maus über der Karte wird sie grau, genau wie die Zeile eines Befunds (Farbe "--ag-hover")`, await s.ev("const d=r.getElementById('ag-selftest'); const c=d.querySelector('.ag-st-ok:not(.ag-st-dl)'); const probe=document.createElement('div'); probe.style.background='var(--ag-hover)'; d.appendChild(probe); const want=getComputedStyle(probe).backgroundColor; probe.remove(); return getComputedStyle(c).backgroundColor === want && want !== 'rgba(0, 0, 0, 0)'"));
    await s.tap('#ag-selftest .ag-st-ok:not(.ag-st-dl) b');
    check(`${tag}: ein Tipp auf den Text der Karte "Keine Probleme" öffnet die Liste des Geprüften`, await s.waitFor("return r.getElementById('ag-stchecked').open"));
    check(`${tag}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();

    // Mit Ergebnis (1 erreicht, 1 ausgefallen): rot, mit den Zahlen; der Pfeil öffnet die Übersicht der Gruppen und schliesst den Selbsttest
    s = await open(browser, { mobile, lang, query: "&groups=unused&dl=sample" });
    await s.tap('[data-st="open"]');
    await s.waitFor("return r.getElementById('ag-selftest').open");
    x = await tile();
    check(`${tag}: mit einem ausgefallenen Gerät: "${t.fail}" mit "${t.reached}" und "${t.failed}", rotes Zeichen`, x && x.text.includes(t.fail) && x.text.includes(t.reached) && x.text.includes(t.failed) && /\berr\b/.test(x.tone), JSON.stringify(x));
    // Übersicht der überwachten Gruppen (1.165.0, Mockup empfang-uebersicht-v1, Variante A): je Gruppe mit eingeschalteter Prüfung eine Zeile mit Ampelpunkt,
    // Name, Handys mit Bestätigung von den prüfbaren und dem letzten Signal; Punkt unter dem Symbol, Name in der Flucht des Titels
    const rows = () => s.ev("return [...r.querySelectorAll('#ag-selftest .ag-st-dl .ag-st-dlrow')].map((x) => ({ dot: x.querySelector('.ag-st-dot').className, name: x.querySelector('.ag-st-dlname').textContent, n: x.querySelector('.ag-st-dln').textContent, time: x.querySelector('.ag-st-dltime').textContent }))");
    const want = await s.ev("const g=[...r.host.groups.data.own, ...r.host.groups.data.ha].filter((x) => x.delivery?.config?.enabled); const last=Math.max(...g.flatMap((x) => Object.values(x.delivery.members || {}).map((m) => Date.parse(m.last_ok)).filter(Number.isFinite))); return { names: g.map((x) => x.name), time: r.host._fmtTime(new Date(last).toISOString()) }");
    let rw = await rows();
    check(`${tag}: Übersicht: eine Zeile je überwachte Gruppe (${want.names.join(", ")}), roter Punkt, "1/2", letztes Signal "${want.time}"`, rw.length === want.names.length && rw[0].name === want.names[0] && /\berr\b/.test(rw[0].dot) && rw[0].n === "1/2" && rw[0].time === want.time, JSON.stringify({ rw, want }));
    const line = await s.ev("const c=r.querySelector('#ag-selftest .ag-st-dl'); const ic=c.querySelector('.ag-st-dlhead .ag-mini').getBoundingClientRect(); const b=c.querySelector('.ag-st-dlhead b').getBoundingClientRect(); const d=c.querySelector('.ag-st-dot').getBoundingClientRect(); const n=c.querySelector('.ag-st-dlname').getBoundingClientRect(); return { dot: Math.abs((d.left + d.width / 2) - (ic.left + ic.width / 2)), name: Math.abs(n.left - b.left) }");
    check(`${tag}: Übersicht: der Punkt steht unter dem Symbol der Kachel, der Name in der Flucht des Titels`, line.dot < 1.5 && line.name < 1.5, JSON.stringify(line));
    // Weitere Zustände aus erfundenen Gruppen: in Ordnung (grün), läuft (orange), nichts prüfbar (grau), ausgeschaltet (keine Zeile)
    await s.ev(`const g=r.host.groups.data.own; const base=g.find((x) => x.delivery?.config?.enabled); const mk=(name, d) => ({ ...base, id: 'mk_' + name, name, delivery: { ...base.delivery, ...d } });
      const now=new Date().toISOString();
      g.push(mk('Gruen', { running: false, counts: { ok: 2, failed: 0, pending: 0, na: 0 }, members: { a: { state: 'ok', last_ok: now }, b: { state: 'ok', last_ok: now } } }),
        mk('Orange', { running: true, counts: { ok: 0, failed: 0, pending: 1, na: 0 }, members: { a: { state: 'pending' } } }),
        mk('Grau', { running: false, counts: { ok: 0, failed: 0, pending: 0, na: 2 }, members: { a: { state: 'na' }, b: { state: 'na' } } }),
        mk('Aus', { config: { ...base.delivery.config, enabled: false } }));
      r.host.selftest.render(); return 1`);
    rw = await rows();
    const by = Object.fromEntries(rw.map((x) => [x.name, x]));
    check(`${tag}: Übersicht: grün mit Uhrzeit, orange "${t.running}", grau "${t.na}" und "–", eine ausgeschaltete Gruppe ohne Zeile`,
      /\bok\b/.test(by.Gruen?.dot) && by.Gruen.n === "2/2" && /^\d/.test(by.Gruen.time) && /\brun\b/.test(by.Orange?.dot) && by.Orange.time === t.running && /\boff\b/.test(by.Grau?.dot) && by.Grau.n === "–" && by.Grau.time === t.na && !by.Aus, JSON.stringify(rw));
    await s.tap('#ag-selftest .ag-st-dl b');
    check(`${tag}: ein Tipp auf den Text der Kachel (nicht nur auf den Pfeil) öffnet "${t.groups}" und schliesst den Selbsttest`, await s.waitFor("return r.getElementById('ag-grouplist').open && !r.getElementById('ag-selftest').open"));
    check(`${tag}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
