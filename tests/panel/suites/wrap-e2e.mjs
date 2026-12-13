// 2.13.3 (Meldung des Nutzers 2026-12-13): In den Kurzfassungen der Karten bleibt eine Zahl immer mit ihrer Einheit auf einer Zeile ("4 s", nie "4"
// am Ende und "s" auf der nächsten), und der Trennpunkt "·" beginnt nie eine Zeile. Der Text selbst bleibt unverändert (nur Spannen .ag-nw, common.js txt).
import { check, done, launch, open } from "../lib.mjs";

// Prüft in einem Element jede Zahl mit folgendem kurzem Wort und jeden Trennpunkt: gleiche Zeile wie das Zeichen davor
const SCAN = `
  const lineOf = (node, i) => { const g = document.createRange(); g.setStart(node, i); g.setEnd(node, i + 1); const b = [...g.getClientRects()].filter((x) => x.width > 0)[0]; return b ? Math.round(b.top + b.height / 2) : null; };
  const bad = [];
  const scan = (el) => {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = []; let n; while ((n = walk.nextNode())) nodes.push(n);
    // Zeichen mit Lage über alle Textknoten, damit auch "4" + Spanne "s" erkannt würde
    const chars = []; for (const t of nodes) for (let i = 0; i < t.data.length; i++) chars.push({ c: t.data[i], t, i });
    const s = chars.map((x) => x.c).join("");
    for (const m of s.matchAll(/\\d[ \\u00a0](\\S{1,12})(?=\\s|$)/gu)) {
      const a = lineOf(chars[m.index].t, chars[m.index].i), b = lineOf(chars[m.index + 2].t, chars[m.index + 2].i);
      if (a !== null && b !== null && Math.abs(a - b) > 3) bad.push(s.slice(m.index, m.index + 2 + m[1].length));
    }
    for (const m of s.matchAll(/ ·/g)) {
      if (m.index === 0) continue;
      const a = lineOf(chars[m.index - 1].t, chars[m.index - 1].i), b = lineOf(chars[m.index + 1].t, chars[m.index + 1].i);
      if (a !== null && b !== null && Math.abs(a - b) > 3) bad.push("· am Zeilenanfang: " + s.slice(Math.max(0, m.index - 8), m.index + 6));
    }
    return s;
  };
`;

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const s = await open(browser, { mobile, lang, tab: "config" });
    await s.tap('[data-sub="actions"]');
    await s.waitFor("return !!r.querySelector('.ag-wf-main')");
    await s.page.waitForTimeout(400);
    // Fall des Nutzers: Deaktivierungston mit langem Lautsprechernamen, 40 %, 4 s
    await s.ev("const a=r.host.actions; const d=a.ensureDraft(); d.perMode=true; d.disarmed={ ...(d.disarmed || {}), home: [{ type: 'dechime', players: ['media_player.sonos_kueche'], sound: 'off_fall', duration: 4, volume: 0.4, restore: true }] }; a.trigger='home'; a.render(); return 1");
    await s.page.waitForTimeout(300);
    const sel = ".ag-wf-disarmed .ag-wf-step .ag-small";
    const text = await s.ev(`return r.querySelector('${sel}')?.textContent || ''`);
    check(`${tag}: Kurzfassung des Deaktivierungstons mit 40 % und 4 s, Text unverändert (keine Sonderzeichen)`, /40 %/.test(text) && /4 s/.test(text) && !/\u00a0/.test(text), JSON.stringify(text));
    const spans = await s.ev(`return [...r.querySelectorAll('${sel} .ag-nw')].map((x) => x.textContent)`);
    check(`${tag}: "40 %", "4 s" und jeder Trennpunkt mit dem Wort davor stehen in Spannen ohne Umbruch`, spans.includes("40 % ·") && spans.includes("4 s") && spans.filter((x) => x.endsWith(" ·")).length >= 3, JSON.stringify(spans));
    // Jede Breite von 90 bis 360 px: nie "4" und "s" auf zwei Zeilen, nie "·" am Zeilenanfang
    const res = await s.ev(`${SCAN} const el = r.querySelector('${sel}'); const box = el.closest('.ag-wf-text'); const keep = box.style.cssText; const out = [];
      for (let w = 90; w <= 360; w += 3) { box.style.cssText = 'flex: 0 0 ' + w + 'px; width: ' + w + 'px; max-width: ' + w + 'px'; void el.offsetWidth; scan(el); }
      const lines = el.getClientRects().length; box.style.cssText = keep; return { bad: [...new Set(bad)], lines };`);
    check(`${tag}: in allen Breiten bleibt jede Zahl bei ihrer Einheit und kein "·" beginnt eine Zeile`, res.bad.length === 0, JSON.stringify(res.bad.slice(0, 6)));

    // Rundgang: alle Untertitel der Konfigurationsseiten in der Breite von jetzt
    for (const sub of ["actions", "notify", "system", "sensors"]) {
      await s.tap(`[data-sub="${sub}"]`);
      await s.page.waitForTimeout(500);
      const r2 = await s.ev(`${SCAN} let count = 0; for (const el of r.querySelectorAll('small, .ag-small')) { if (!el.offsetParent) continue; count++; scan(el); } return { bad: [...new Set(bad)], count };`);
      check(`${tag}: Konfiguration › ${sub}: ${r2.count} Untertitel ohne getrennte Zahl und Einheit`, r2.count > 0 && r2.bad.length === 0, JSON.stringify(r2.bad.slice(0, 6)));
    }
    await s.page.close();
  }
}
await browser.close();
done();
