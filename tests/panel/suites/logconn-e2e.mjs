// 1.145.0 (Meldung des Nutzers 2026-12-05): wird die App wieder geöffnet, während das Protokoll offen ist, bricht die laufende Abfrage mit
// "Connection lost" ab. Bis 1.144.0 ersetzte diese Meldung das ganze Protokoll, bis der Takt nach 5 Sekunden wieder fragte. Jetzt bleibt stehen,
// was geladen ist (beim ersten Laden die Ladeanzeige), die Abfrage geht gleich noch einmal hinaus, und beim Wiederöffnen wird sofort nachgeladen.
// Ein echter Fehler des Servers steht weiter da, aber erst beim zweiten Mal hintereinander und nie anstelle geladener Einträge.
import { check, done, launch, open } from "../lib.mjs";

const J = JSON.stringify;
const LOST = { code: 3, message: "Connection lost" };
const BROKEN = { code: "unknown_error", message: "kaputt" };
const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const s = await open(browser, { mobile, lang, query: "&watch=sample&monitor=1" });
    await s.page.waitForTimeout(400);
    const calls = () => s.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/log').length");
    const look = () => s.ev(`const p=r.querySelector('.ag-log-pane[data-pane="watch"]'); return { cards: p ? p.querySelectorAll('.ag-wt').length : 0, error: !!r.querySelector('.ag-log .ag-empty, .ag-card.ag-empty'),
      text: (r.host._view?.innerText || '').includes('Connection lost') || (r.host._view?.innerText || '').includes('kaputt'), wait: !!r.querySelector('.ag-log-wait') }`);

    // Erstes Laden mit unterbrochener Verbindung: Ladeanzeige statt Fehlermeldung, gleich darauf die Einträge
    await s.sim(`window.__failLog = [${J(LOST)}]; return 1`);
    await s.tap('[data-tab="log"]');
    await s.page.waitForTimeout(250);
    let q = await look();
    check(`${tag}: erstes Laden ohne Verbindung: keine Fehlermeldung, die Ladeanzeige bleibt`, !q.error && !q.text, J(q));
    await s.ev("r.querySelector('[data-log=\"pane\"][data-pane=\"watch\"]')?.click(); return 1");
    check(`${tag}: die Abfrage geht gleich noch einmal hinaus: die Einträge sind nach höchstens 2,5 Sekunden da (vorher erst nach 5)`,
      await s.waitFor("return r.querySelectorAll('.ag-log-pane[data-pane=\"watch\"] .ag-wt').length === 2", 2500), J(await look()));

    // Nachladen scheitert an der Verbindung (die App wurde wieder geöffnet): das Geladene bleibt stehen
    const before = await calls();
    await s.sim(`window.__failLog = [${J(LOST)}]; return 1`);
    await s.ev("r.host.log.load(); return 1");
    await s.page.waitForTimeout(300);
    q = await look();
    check(`${tag}: Nachladen ohne Verbindung: beide Vorfälle bleiben stehen, keine Fehlermeldung`, q.cards === 2 && !q.error && !q.text, J(q));
    let again = false;
    for (let i = 0; i < 25 && !again; i++) {
      again = (await calls()) >= before + 2;
      if (!again) await s.page.waitForTimeout(100);
    }
    check(`${tag}: und die Abfrage wird bald wiederholt (zwei Abrufe innert 2,5 Sekunden)`, again, `${before} -> ${await calls()}`);

    // Mehrere Abbrüche hintereinander: nie die Fehlermeldung, nie ein leeres Protokoll
    await s.sim(`window.__failLog = [${J(LOST)}, ${J(LOST)}, ${J(LOST)}]; return 1`);
    await s.ev("r.host.log.load(); return 1");
    let worst = { cards: 2, error: false, text: false };
    for (let i = 0; i < 12; i++) {
      await s.page.waitForTimeout(150);
      q = await look();
      if (q.cards !== 2 || q.error || q.text) worst = q;
    }
    check(`${tag}: drei Abbrüche hintereinander: das Protokoll bleibt die ganze Zeit stehen`, worst.cards === 2 && !worst.error && !worst.text, J(worst));
    check(`${tag}: danach lädt es wieder (die Liste der Fehler ist abgearbeitet)`, (await s.sim("return (window.__failLog || []).length")) === 0 && (await look()).cards === 2);

    // Die App wird wieder geöffnet (das Dokument wird sichtbar): das Protokoll lädt sofort nach, nicht erst mit dem nächsten Takt
    await s.page.waitForTimeout(1200);
    const resume = await calls();
    await s.ev("r.host.ownerDocument.dispatchEvent(new Event('visibilitychange')); return 1");
    await s.page.waitForTimeout(400);
    check(`${tag}: wieder sichtbar: das Protokoll fragt sofort nach`, (await calls()) > resume, `${resume} -> ${await calls()}`);

    // Ein echter Fehler des Servers bei geladenem Protokoll: die Einträge bleiben, beim zweiten Mal hintereinander eine Meldung
    await s.sim(`window.__failLog = [${J(BROKEN)}, ${J(BROKEN)}]; return 1`);
    await s.ev("r.host.log.load(); return 1");
    check(`${tag}: zwei Fehler des Servers hintereinander: eine Meldung nennt den Fehler`, await s.waitFor("return (r.querySelector('.ag-toast')?.textContent || '').includes('kaputt')", 4000));
    q = await look();
    check(`${tag}: die geladenen Einträge bleiben trotzdem stehen`, q.cards === 2 && !q.error, J(q));
    check(`${tag}: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();

    // Ein echter Fehler ohne geladenes Protokoll: beim ersten Mal still wiederholt, beim zweiten steht die Fehlermeldung da; danach lädt es wieder
    const f = await open(browser, { mobile, lang, query: "&watch=sample&monitor=1" });
    await f.page.waitForTimeout(400);
    await f.sim(`window.__failLog = [${J(BROKEN)}, ${J(BROKEN)}]; return 1`);
    await f.tap('[data-tab="log"]');
    await f.page.waitForTimeout(250);
    check(`${tag}: erster Fehler des Servers beim ersten Laden: noch keine Fehlermeldung`, await f.ev("return !(r.host._view?.innerText || '').includes('kaputt')"));
    check(`${tag}: zweiter Fehler hintereinander: die Fehlermeldung steht da`, await f.waitFor("return (r.host._view?.innerText || '').includes('kaputt')", 3000));
    check(`${tag}: und sie verschwindet, sobald der Abruf wieder klappt`, await f.waitFor("return !(r.host._view?.innerText || '').includes('kaputt') && !!r.querySelector('.ag-log-pane')", 8000));
    await f.ctx.close();

    // Review 2026-12-14 (PVIEW-3): kommen Aufrufe (Zustandswechsel) schneller als die Antwort, geht keine zweite Abfrage hinaus, solange eine läuft,
    // und eine Antwort wird übernommen (bis 2.17.4 verwarf jeder Aufruf die laufende Antwort: nie eine übernommen, jede Abfrage an den Server)
    const g = await open(browser, { mobile, lang });
    await g.tap('[data-tab="log"]');
    await g.waitFor("return !!r.host.log.systems", 5000);
    const n0 = await g.sim("window.__logDelay = 1500; window.__systems[0].events.push({ t: new Date().toISOString(), state: 'armed_away', mode: 'away', by: 'Langsam' }); return window.__calls.filter((c) => c.type === 'alarmageddon/log').length");
    for (let i = 0; i < 8; i += 1) {
      await g.ev("r.host.log.load(); return 1");
      await g.page.waitForTimeout(500);
    }
    await g.page.waitForTimeout(1700);
    const res = await g.ev("const s=r.host.log.systems?.[0]; return { got: (s?.events || []).some((e) => e.by === 'Langsam') }");
    const n1 = await g.sim("window.__logDelay = 0; return window.__calls.filter((c) => c.type === 'alarmageddon/log').length");
    check(`${tag}: langsame Antworten: der neue Eintrag ist da`, res.got, J(res));
    check(`${tag}: langsame Antworten: höchstens eine Abfrage zugleich (8 Aufrufe in 4 s, Antwort nach 1,5 s)`, n1 - n0 <= 5, `${n0} → ${n1}`);
    await g.ctx.close();
  }
}
await browser.close();
done();
