// 1.171.0 (Wunsch des Nutzers 2026-12-07): in der Übersicht am Handy bleiben Leiste (Liste, Karten, Plan), Suche und Filterpillen oben stehen;
// die Auswahlfelder (Anlage, Bereich, Art) stehen darunter in einer eigenen Zeile und scrollen unter den festen Kopf, damit der Plan (und die
// Liste) mehr Platz bekommen. Die Abstände bleiben gleich und ordentlich: Pillen bis Auswahlfelder, Auswahlfelder bis Plan und beim Scrollen der
// Streifen unter den Pillen sind gleich gross (--ag-gap). Am Computer bleibt alles in der Werkzeugzeile. Je Sprache und Darstellung.
import { check, done, launch, open } from "../lib.mjs";

const J = JSON.stringify;
const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const layout of ["plan", "list", "cards"]) {
    const tag = `${lang}/Handy/${layout}`;
    const s = await open(browser, { mobile: true, lang, query: "&plan=sample" });
    await s.tap(`[data-list-layout="${layout}"]`);
    await s.waitFor(`return r.querySelector('.ag-ov-tools')?.dataset.layout === ${J(layout)}`);
    await s.page.waitForTimeout(400);
    const where = await s.ev("const sel=r.querySelector('select[data-list=\"area\"]'); const row=r.querySelector('.ag-ov-sels'); return { inTools: !!sel.closest('.ag-ov-tools'), inRow: !!sel.closest('.ag-ov-sels'), next: r.querySelector('.ag-ov-tools').nextElementSibling === row, types: !!row?.querySelector('select[data-list=\"type\"]') }");
    check(`${tag}: die Auswahlfelder stehen in einer eigenen Zeile direkt unter dem festen Kopf`, !where.inTools && where.inRow && where.next && where.types, J(where));
    const geo = () => s.ev(`const q=(x) => r.querySelector(x).getBoundingClientRect(); const c=q('.ag-content'), t=q('.ag-ov-tools'), ch=q('.ag-lchips'), row=q('.ag-ov-sels'), list=q('.ag-ov-list > *');
      return { gapTop: Math.round(row.top - ch.bottom), gapBottom: Math.round(list.top - row.bottom), gap: parseFloat(getComputedStyle(r.querySelector('.ag-content')).getPropertyValue('--ag-gap')),
        band: Math.round(t.bottom - ch.bottom), toolsTop: Math.round(t.top - c.top), rowBottom: Math.round(row.bottom), toolsBottom: Math.round(t.bottom), listTop: Math.round(list.top), sticky: getComputedStyle(r.querySelector('.ag-ov-tools')).position }`);
    const g0 = await geo();
    check(`${tag}: oben: Pillen bis Auswahlfelder und Auswahlfelder bis zum Inhalt gleich gross (${g0.gap} px)`, Math.abs(g0.gapTop - g0.gap) <= 1 && Math.abs(g0.gapBottom - g0.gap) <= 1, J(g0));
    await s.ev("const c=r.querySelector('.ag-content'); const t=r.querySelector('.ag-ov-tools'); c.scrollTop = t.offsetTop + 300; return 1");
    await s.page.waitForTimeout(500);
    const g1 = await geo();
    check(`${tag}: gescrollt: Leiste, Suche und Pillen stehen oben fest, die Auswahlfelder sind darunter verschwunden`, g1.sticky === "sticky" && Math.abs(g1.toolsTop) <= 1 && g1.rowBottom <= g1.toolsBottom, J(g1));
    check(`${tag}: gescrollt: unter den Pillen bleibt derselbe Streifen (${g1.gap} px), der Inhalt läuft darunter durch`, Math.abs(g1.band - g1.gap) <= 1 && g1.listTop < g1.toolsBottom, J(g1));
    check(`${tag}: der feste Kopf deckt auch den Rand links und rechts (kein Schatten der Karte schaut hervor)`, await s.ev("return (getComputedStyle(r.querySelector('.ag-ov-tools')).boxShadow.match(/rgb/g) || []).length === 2"));
    if (layout === "list") {
      const th = await s.ev("const c=r.querySelector('.ag-content'); const top=parseFloat(c.style.getPropertyValue('--ag-th-top')); const th=r.querySelector('.ag-table th').getBoundingClientRect(); return Math.abs(th.top - c.getBoundingClientRect().top - top) < 2");
      check(`${tag}: der Tabellenkopf klebt direkt unter dem festen Kopf`, th);
    }
    // Die Auswahl wirkt wie bisher
    await s.ev("const c=r.querySelector('.ag-content'); c.scrollTop = 0; return 1");
    const areas = await s.ev("return [...r.querySelectorAll('select[data-list=\"area\"] option')].map((o) => o.value).filter(Boolean)");
    await (await s.el('select[data-list="area"]')).selectOption(areas[0]);
    check(`${tag}: "${areas[0]}" gewählt: die Auswahl gilt und bleibt in ihrer Zeile`, await s.waitFor(`return r.host.list.area === ${J(areas[0])} && r.querySelector('.ag-ov-sels select[data-list="area"]')?.value === ${J(areas[0])}`));
    await (await s.el('select[data-list="area"]')).selectOption("");
    check(`${tag}: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
  // Am Computer bleibt alles in der Werkzeugzeile
  const d = await open(browser, { lang, query: "&plan=sample", size: { width: 1400, height: 950 } });
  await d.waitFor("return !!r.querySelector('.ag-ov-tools select[data-list=\"area\"]')");
  check(`${lang}/Computer: die Auswahlfelder stehen in der Werkzeugzeile, keine eigene Zeile`, await d.ev("return !r.querySelector('.ag-ov-sels') && !!r.querySelector('.ag-ov-tools select[data-list=\"type\"]')"));
  await d.ctx.close();
}
await browser.close();
done();
