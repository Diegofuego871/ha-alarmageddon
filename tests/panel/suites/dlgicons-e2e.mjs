// 1.99.0 (Wunsch des Nutzers 2026-11-29): jedes Fenster trägt im Titel dasselbe Symbol in derselben Farbe wie die Zeile, die es öffnet
// (Codes, Eigene Töne, Backup, Routinen, HealthCheck, Selbsttest, Akzentfarbe, Umbenennen, Zurücksetzen, Löschen). Verglichen werden die Form
// des Symbols (Pfad), die Farbe und der Grund der Kachel; die Zeile ist immer eingefärbt, auch ohne Inhalt (kein Grau neben einem farbigen Fenster).
import { check, done, launch, open } from "../lib.mjs";

const PAIRS = [
  { name: "Codes pro Person", row: ".ag-codesum > .ag-oav", open: '[data-sys="code-open"]' },
  { name: "Eigene Töne", row: ".ag-oav.ag-tint-sounds", open: '[data-sys="cs-open"]' },
  { name: "Backup", row: ".ag-bklast > .ag-oav", open: '[data-sys="bk-open"]' },
  { name: "Routinen", row: ".ag-rt .ag-rtsum > .ag-oav", open: '[data-sys="rt-open"]' },
  { name: "HealthCheck", row: ".ag-hcsum > .ag-oav", open: '[data-hc="open"]' },
  { name: "Selbsttest", row: ".ag-stsum > .ag-oav", open: '[data-st="open"]' },
  { name: "Akzentfarbe", row: ".ag-accrow > .ag-oav", open: '[data-sys="acc-open"]' },
  { name: "Name der Anlage (Umbenennen)", row: ".ag-namerow > .ag-oav", open: '[data-sys="rename"]' },
  { name: "Zurücksetzen", row: ".ag-dangerzone .ag-setrow:nth-of-type(1) > .ag-oav", js: "r.host._openReset()" },
  { name: "Löschen", row: ".ag-dangerzone .ag-setrow:nth-of-type(2) > .ag-oav", js: "r.host._openDelete()" },
];

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    for (const theme of ["light", "dark"]) {
      const tag = `${lang}/${mobile ? "Handy" : "Desktop"}/${theme}`;
      const s = await open(browser, { mobile, lang, theme, tab: "config", prefs: { sub: "system" } });
      await s.waitFor("return !!r.querySelector('[data-sys=\"bk-open\"], .ag-sys')", 15000);
      await s.sim(`window.__setState("alarm_control_panel.haus", "disarmed", { arm_mode: null, changed_by: null, deadline: null }); return 1`);
      await s.page.waitForTimeout(400);
      for (const p of PAIRS) {
        const read = (sel) => `const e=${sel}; const svg=e?.querySelector('svg'); const cs=e && getComputedStyle(e); const sc=svg && getComputedStyle(svg); return e ? { d: [...svg.querySelectorAll('path')].map((x) => x.getAttribute('d')).join('|'), color: sc.color, bg: cs.backgroundColor } : null`;
        const row = await s.ev(read(`r.querySelector(${JSON.stringify(p.row)})`));
        if (!row) { check(`${tag}: ${p.name}: Zeile gefunden`, false, p.row); continue; }
        if (p.js) await s.ev(`${p.js}; return 1`);
        else await s.ev(`const b=r.querySelector(${JSON.stringify(p.open)}); b.scrollIntoView({ block: 'center' }); b.click(); return 1`);
        const ok = await s.waitFor("return !!r.querySelector('dialog[open] .ag-ttl-av')", 8000);
        const title = ok ? await s.ev(read("[...r.querySelectorAll('dialog[open] .ag-ttl-av')].pop()")) : null;
        check(`${tag}: ${p.name}: Titel des Fensters wie die Zeile (Symbol, Farbe, Grund)`, !!title && title.d === row.d && title.color === row.color && title.bg === row.bg, JSON.stringify({ row, title }));
        await s.ev("r.querySelectorAll('dialog[open]').forEach((d) => d.close()); return 1");
        await s.page.waitForTimeout(150);
      }
      check(`${tag}: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
      await s.ctx.close();
    }
  }
}
await browser.close();
done();
