// 1.74.7: HealthCheck-Dienste: Protokoll-Knopf mit dem Symbol "Diagramm im Kasten" (Wunsch des Nutzers 2026-11-21).
// Seit 1.160.0 (Wunsch des Nutzers 2026-12-06, Mockup listen-tabelle-v1): auch auf dem Handy sortieren die Spaltenköpfe (Dienst und Status, Kopf klebt),
// die Auswahl "Sortieren nach" gibt es nicht mehr; statt der URL steht der letzte erfolgreiche Aufruf. Je Sprache, Desktop und Handy, echte Klicks/Taps.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const s = await open(browser, { mobile, lang, query: "&hc=sample" });
    await s.ev("r.host.healthcheck.openList(); return 1");
    await s.waitFor("return r.querySelectorAll('#ag-hclist tr[data-hc-row]').length >= 2", 10000);
    const names = () => s.ev("return [...r.querySelectorAll('#ag-hclist tr[data-hc-row] .ag-hcname')].map((e) => e.textContent)");
    const icon = await s.ev("const b=r.querySelector('#ag-hclist [data-hc=\"log\"]'); return b.querySelector('path').getAttribute('d').startsWith('M9,17H7V10H9V17')");
    check(`${tag}: Protokoll-Knopf zeigt das Symbol "Diagramm im Kasten"`, icon);
    check(`${tag}: keine Auswahl "Sortieren nach" mehr`, await s.ev("return !r.querySelector('#ag-hclist .ag-hcsort, #ag-hclist [data-hc=\"sortsel\"], #ag-hclist [data-hc=\"sortdir\"]')"));
    // Sichtbare Spaltenköpfe: am Computer alle vier, am Handy Dienst und Status
    const heads = await s.ev("return [...r.querySelectorAll('#ag-hclist .ag-hctable th [data-hc=\"sort\"]')].filter((b) => b.getBoundingClientRect().width > 0).map((b) => b.dataset.key)");
    check(`${tag}: sortierbare Spaltenköpfe ${mobile ? "Dienst und Status" : "Dienst, Zuletzt, Intervall, Status"}`, JSON.stringify(heads) === JSON.stringify(mobile ? ["name", "status"] : ["name", "last", "interval", "status"]), JSON.stringify(heads));
    // Statt der URL der letzte erfolgreiche Aufruf; die URL steht nicht in der Liste, bleibt aber durchsuchbar
    const okLine = await s.ev("const row=r.querySelector('#ag-hclist tr[data-hc-row=\"a1b2c3d4e5f6\"]'); return { ok: row.querySelector('.ag-hcok')?.textContent || '', url: row.textContent.includes('hc-ping.com') }");
    check(`${tag}: Zeile nennt das letzte erfolgreiche Signal, keine URL`, /\d{1,2}:\d{2}/.test(okLine.ok) && /(erfolgreiches Signal|successful signal)/.test(okLine.ok) && !okLine.url, JSON.stringify(okLine));
    await s.ev("const q=r.querySelector('#ag-hclist [data-hc=\"search\"]'); q.value='hc-ping'; q.dispatchEvent(new Event('input', { bubbles: true })); return 1");
    check(`${tag}: die Suche findet einen Dienst weiter über seine URL`, await s.waitFor("const rows=[...r.querySelectorAll('#ag-hclist tr[data-hc-row]')]; return rows.length === 1 && rows[0].dataset.hcRow === 'a1b2c3d4e5f6'"));
    await s.ev("const q=r.querySelector('#ag-hclist [data-hc=\"search\"]'); q.value=''; q.dispatchEvent(new Event('input', { bubbles: true })); return 1");
    await s.waitFor("return r.querySelectorAll('#ag-hclist tr[data-hc-row]').length >= 3");
    // Ein Tipp auf den Kopf "Dienst" kehrt die Reihenfolge um, "Status" sortiert nach dem Status
    const a = await names();
    await s.tap('#ag-hclist [data-hc="sort"][data-key="name"]');
    await s.page.waitForTimeout(250);
    const b = await names();
    check(`${tag}: Kopf "Dienst" kehrt die Reihenfolge um`, a.length >= 2 && JSON.stringify(a) === JSON.stringify([...b].reverse()), JSON.stringify([a, b]));
    await s.tap('#ag-hclist [data-hc="sort"][data-key="status"]');
    check(`${tag}: Kopf "Status" sortiert nach dem Status`, await s.waitFor("const h=r.host.healthcheck.sort; return h.key === 'status' && h.dir === 'asc' && !!r.querySelector('#ag-hclist th[aria-sort=ascending] [data-key=status]')"));
    if (mobile) {
      // Der Kopf klebt beim Rollen unter Titel und Suche (die Kopfzeile scrollt nie weg)
      await s.sim("for (const [i, n] of ['Uptime A', 'Uptime B', 'Uptime C', 'Uptime D'].entries()) window.__healthchecks.push({ id: 'f' + i + 'a1b2c3d4e5', name: n, url: 'https://status.example.org/p/' + i, fail_suffix: '/fail', interval: 600, status: null, last_ok: null }); return 1");
      await s.ev("return r.host._fetch().then(() => 1)");
      await s.waitFor("return r.querySelectorAll('#ag-hclist tr[data-hc-row]').length >= 7", 8000);
      const stick = await s.ev(`const d=r.getElementById('ag-hclist'); const body=d.querySelector('.ag-dlg-body'); body.scrollTop = 600; return new Promise((res) => requestAnimationFrame(() => { const head=d.querySelector('.ag-pop-head').getBoundingClientRect(); const tr=d.querySelector('.ag-hctable tr').getBoundingClientRect(); res({ scrolled: body.scrollTop > 0, gap: Math.round(tr.top - head.bottom) }); }))`);
      check(`${tag}: Kopf der Tabelle klebt unter Titel und Suche`, stick.scrolled && Math.abs(stick.gap) <= 2, JSON.stringify(stick));
    }
    check(`${tag}: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
