// 1.105.1 (Wunsch des Nutzers 2026-11-30): Kachel "Empfangsprüfung" im Fenster des Selbsttests, unter "Was prüft der Selbsttest?". Zeigt auf einen Blick, ob bei allen
// Handys alles ankommt (aus, in Ordnung, keine Bestätigung), und führt über den runden Pfeil zur Übersicht der Empfängergruppen. Je Sprache, Desktop und Handy.
import { check, done, launch, open } from "../lib.mjs";

const T = {
  de: { off: "Empfangsprüfung aus", fail: "Empfangsprüfung: keine Bestätigung", reached: "1 erreicht", failed: "1 ausgefallen", open: "Empfängergruppen anzeigen", groups: "Empfängergruppen" },
  en: { off: "Reception check off", fail: "Reception check: no answer", reached: "1 reached", failed: "1 failed", open: "Show recipient groups", groups: "Recipient groups" },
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
    check(`${tag}: ohne eingeschaltete Prüfung steht die Kachel "${t.off}" unter dem Ergebnis, "Was prüft der Selbsttest?" zuoberst (seit 1.164.1), mit rundem Pfeil "${t.open}"`, x && x.text.includes(t.off) && x.after && x.arrow === t.open, JSON.stringify(x));
    // Die ganze Fläche der Karte "Keine Probleme gefunden" ist ein Knopf (Wunsch des Nutzers 2026-11-30): ein Tipp auf ihren Text öffnet die Liste "Geprüft"
    await (await s.el('#ag-selftest .ag-st-ok:not(.ag-st-dl) b')).hover();
    check(`${tag}: mit der Maus über der Karte wird sie grau, genau wie die Zeile eines Befunds (Farbe "--ag-hover")`, await s.ev("const d=r.getElementById('ag-selftest'); const c=d.querySelector('.ag-st-ok:not(.ag-st-dl)'); const probe=document.createElement('div'); probe.style.background='var(--ag-hover)'; d.appendChild(probe); const want=getComputedStyle(probe).backgroundColor; probe.remove(); return getComputedStyle(c).backgroundColor === want && want !== 'rgba(0, 0, 0, 0)'"));
    await s.tap('#ag-selftest .ag-st-ok:not(.ag-st-dl) b');
    check(`${tag}: ein Tipp auf den Text der Karte "Keine Probleme" öffnet die Liste des Geprüften`, await s.waitFor("return r.getElementById('ag-stchecked').open"));
    await s.ctx.close();

    // Mit Ergebnis (1 erreicht, 1 ausgefallen): rot, mit den Zahlen; der Pfeil öffnet die Übersicht der Gruppen und schliesst den Selbsttest
    s = await open(browser, { mobile, lang, query: "&groups=unused&dl=sample" });
    await s.tap('[data-st="open"]');
    await s.waitFor("return r.getElementById('ag-selftest').open");
    x = await tile();
    check(`${tag}: mit einem ausgefallenen Gerät: "${t.fail}" mit "${t.reached}" und "${t.failed}", rotes Zeichen`, x && x.text.includes(t.fail) && x.text.includes(t.reached) && x.text.includes(t.failed) && /\berr\b/.test(x.tone), JSON.stringify(x));
    await s.tap('#ag-selftest .ag-st-dl b');
    check(`${tag}: ein Tipp auf den Text der Kachel (nicht nur auf den Pfeil) öffnet "${t.groups}" und schliesst den Selbsttest`, await s.waitFor("return r.getElementById('ag-grouplist').open && !r.getElementById('ag-selftest').open"));
    await s.ctx.close();
  }
}
await browser.close();
done();
