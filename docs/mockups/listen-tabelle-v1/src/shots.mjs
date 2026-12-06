// Mockups (kein Test): jede Liste in einem Fenster als sortierbare Tabelle, Knöpfe wie heute, oben Suche und Filter
// (Wunsch des Nutzers, 2026-12-06: "wie heute, aber immer eine Tabelle, sortierbar, Knöpfe wie heute. Oben immer eine Suche/Filter").
// Gezeichnet im echten Panel des Nachbaus (echte Stile, Symbole, Kopf und Fusszeile der Fenster), nur erfundene Daten.
// Aufruf im Verzeichnis tests/panel: node ../../docs/mockups/listen-tabelle-v1/src/shots.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open, PORT } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = await startServer(PORT);
const browser = await launch();

// Tabelle wie "Codes pro Person" und "Backups" heute: Kopf mit sortierbaren Spalten, Knöpfe rechts. Am Handy wie die Backups heute:
// die Spalten in einer Zeile, die Knöpfe darunter rechts (zwei Knöpfe passen daneben)
const CSS = `
  .mk-twrap { padding: 0; overflow: hidden; }
  .mk-t td { padding: 10px 14px; vertical-align: middle; }
  .mk-t th { padding: 0; height: 46px; background: var(--ag-card); }
  .mk-t th.mk-acth { width: 1%; }
  .mk-t td.ag-acts .ag-wf-btns { justify-content: flex-end; gap: 10px; }
  .mk-t tr:last-child td { border-bottom: 0; }
  .mk-t b.mk-n { font-weight: 500; }
  .mk-t .mk-sub { display: block; font-size: 12.5px; color: var(--ag-text2); margin-top: 2px; }
  .mk-t .mk-m { display: none; }
  .mk-t .mk-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
  .mk-t .mk-tags .ag-tag { margin: 0; font-size: 11.5px; padding: 2px 7px; }
  .mk-t .mk-pills { display: flex; flex-wrap: wrap; gap: 6px; }
  .mk-t .mk-pills > span { display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; border-radius: 999px; font-size: 13px; color: var(--ag-primary); background: var(--ag-primary-soft); }
  .mk-t .mk-ton { display: flex; align-items: center; gap: 10px; }
  .mk-t td.mk-c0 { width: 1%; }
  .mk-t .dim { opacity: .5; }
  .mk-count { margin: 10px 4px 6px; }
  /* Am Computer sind alle Fenster mit Listen gleich breit, damit die Tabelle mit allen Knöpfen Platz hat */
  :host(:not([narrow])) dialog.ag-dlg.mk-wide { width: min(1040px, calc(100vw - 48px)); max-width: none; }
  .mk-t .ag-hcaddr { display: block; max-width: 300px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  :host([narrow]) .mk-t .ag-hcaddr { max-width: 100%; }
  .mk-t .mk-clamp { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .mk-chips { display: flex; flex-wrap: wrap; gap: 8px; }
  :host([narrow]) .mk-t, :host([narrow]) .mk-t tbody { display: block; width: 100%; }
  :host([narrow]) .mk-t tr { display: flex; flex-wrap: wrap; align-items: center; border-bottom: 1px solid var(--ag-divider); }
  :host([narrow]) .mk-t tr:last-child { border-bottom: 0; }
  :host([narrow]) .mk-t td, :host([narrow]) .mk-t th { border-bottom: 0; padding: 10px 8px; height: auto; }
  :host([narrow]) .mk-t th { padding: 0; }
  :host([narrow]) .mk-t th .ag-sortbtn { padding: 14px 8px; }
  :host([narrow]) .mk-t .mk-d, :host([narrow]) .mk-t th.mk-acth { display: none; }
  :host([narrow]) .mk-t .mk-m { display: block; }
  :host([narrow]) .mk-t .mk-c0 { flex: none; width: auto; padding-left: 12px; }
  :host([narrow]) .mk-t .mk-c1 { flex: 1 1 0; min-width: 0; }
  :host([narrow]) .mk-t td.mk-c1:first-child { padding-left: 12px; }
  :host([narrow]) .mk-t .mk-c2 { flex: 0 0 auto; max-width: 44%; text-align: right; padding-right: 12px; }
  :host([narrow]) .mk-t th.mk-c2 .ag-sortbtn { justify-content: flex-end; }
  :host([narrow]) .mk-t td.ag-acts { flex: 0 0 100%; width: auto; padding: 0 12px 12px; }
  :host([narrow]) .mk-t td.ag-acts .ag-wf-btns { width: 100%; gap: 14px; margin: 0; }
  :host([narrow]) .mk-t.mk-inline td.ag-acts { flex: 0 0 auto; width: auto; padding: 8px 12px 8px 0; }
  :host([narrow]) .mk-t.mk-inline td.ag-acts .ag-wf-btns { width: auto; gap: 10px; }
`;

// Spalten: [Text, Klasse (mk-c0/c1/c2 am Handy sichtbar, mk-d nur am Computer), sortiert ("asc"/"desc"/"")]
const LISTS = {
  routinen: {
    sub: "system", query: "&sounds=1", btn: '[data-sys="rt-open"]', dlg: "ag-rtlist", target: ".ag-rtrows", mode: "inner",
    chips: [["", "Alle 5", true], ["power", "Aktiv 4"], ["powerOff", "Ausgeschaltet 1"], ["alert", "Mit Warnung 3"]],
    cols: [["Aktiv", "mk-c0", ""], ["Name", "mk-c1", "asc"], ["Wann", "mk-d", ""], ["Dann", "mk-d", ""], ["Gilt in", "mk-d", ""]],
    acts: [["eye", "Vorschau"], ["pencil", "Bearbeiten"], ["copy", "Duplizieren"], ["trash", "Löschen"]],
    rows: [
      [true, "Alle weg", "Wenn niemand zu Hause ist", "Anlage scharf: Abwesend", "Anlage deaktiviert", []],
      [false, "Ferien", "Sa um 08:00", "Anlage scharf: Abwesend", "Anlage deaktiviert", []],
      [true, "Heimkommen", "Wenn Haustür-Schloss ist aufgeschlossen oder (Marco ist zu Hause und zwischen 22:00 und 06:00)", "Anlage deaktivieren", "Ausgangsverzögerung, Anlage scharf", [["err", "Umgeht den Code"]]],
      [true, "Morgens aus", "Mo–Fr um 06:45", "Anlage deaktivieren", "Nur wenn scharf", [["err", "Umgeht den Code"]]],
      [true, "Nachts scharf", "Jeden Tag um 22:30", "Anlage scharf: Nacht", "Ausgangsverzögerung, Anlage scharf, Anlage deaktiviert", [["warn", "Bestätigung fehlt"]]],
    ],
  },
  toene: {
    sub: "system", query: "&sounds=1", btn: '[data-sys="cs-open"]', dlg: "ag-cslist", target: ".ag-dlg-body > .ag-card.ag-setlist", mode: "outer",
    chips: [["", "Alle 5", true], ["check", "Genutzt 3"], ["minus", "Nicht genutzt 2"]],
    cols: [["Ton", "mk-c1", "asc"], ["Länge", "mk-d", ""], ["Grösse", "mk-d", ""], ["Verwendet in", "mk-c2", ""]],
    acts: [["play", "Anhören"], ["pencil", "Umbenennen"], ["trash", "Löschen"]],
    rows: [["Ansage Nacht", "5,5 s", "472 kB", "Scharf geschaltet (Nacht)", "d4"], ["Glocke", "1,2 s", "104 kB", "Nicht genutzt", "e5"], ["Gong sanft", "2,1 s", "180 kB", "Aktivierungston", "b2"],
      ["Haustür-Sirene", "4,2 s", "361 kB", "Nicht genutzt", "a1"], ["Hund bellt", "8,0 s", "690 kB", "Alarm (Abwesend)", "c3"]],
  },
  codes: {
    sub: "system", query: "", btn: '[data-sys="code-open"]', dlg: "ag-codelist", target: ".ag-codebody", mode: "inner", inline: true,
    chips: [["", "Alle 5", true], ["person", "Mit Benutzer 2"], ["key", "Ohne Benutzer 3"]],
    cols: [["Name", "mk-c1", "asc"], ["Benutzer", "mk-c2", ""]],
    acts: [["pencil", "Bearbeiten"], ["trash", "Löschen"]],
    rows: [["Anna", "Anna"], ["Ben", "Ben"], ["Grosseltern", "–"], ["Nachbarn", "–"], ["Reinigung", "–"]],
  },
  healthcheck: {
    sub: "system", query: "&hc=sample", btn: '[data-hc="open"]', dlg: "ag-hclist", target: ".ag-hcbody", mode: "inner", count: "5 von 5 Diensten",
    chips: [["", "Alle 5", true], ["alert", "Gescheitert 1"], ["check", "In Ordnung 3"]],
    cols: [["Dienst", "mk-c1", "asc"], ["Zuletzt", "mk-d", ""], ["Intervall", "mk-d", ""], ["Status", "mk-c2", ""]],
    acts: [["chartBox", "Protokoll", "log"], ["alert", "Fehler senden", "test-fail"], ["check", "Lebenszeichen senden", "test-ok"], ["pencil", "Bearbeiten"], ["trash", "Löschen"]],
    rows: [["Better Stack Büro", "https://uptime.example.com/api/v1/heartbeat/7d2…", "Better Stack", "12:34:08", "15 min", "err", "Gescheitert · keine Antwort"],
      ["Cronitor", "https://cronitor.example.net/p/3f9a6c2e8b1d…", "Cronitor", "12:09:57", "1 h", "ok", "Lebenszeichen gesendet"],
      ["Healthchecks Haus", "https://hc-ping.example.org/5b2f3c1e-8d4a…", "Healthchecks.io", "12:41:02", "5 min", "ok", "Lebenszeichen gesendet"],
      ["Uptime Garage", "https://status.example.com/api/push/Kd81…", "", "12:38:44", "10 min", "ok", "Lebenszeichen gesendet"],
      ["Webhook Büro", "https://hooks.example.com/ping/a71c…", "", "–", "30 min", "none", "Noch nichts gesendet"]],
  },
  gruppen: {
    sub: "notify", query: "&groups=sample", btn: '[data-grp="open"]', dlg: "ag-grouplist", target: ".ag-grpbody > .ag-card", mode: "outer", keepTools: true,
    cols: [["Name", "mk-c1", "asc"], ["Mitglieder", "mk-c2", ""]],
    acts: [["chartBox", "Verlauf"], ["check", "Empfang prüfen", "dl-test"], ["pencil", "Bearbeiten"], ["trash", "Löschen"]],
    rows: [["alle_handys", true, ["mobile_app_anna", "mobile_app_marco", "mobile_app_tablet"], "Empfangsprüfung aus"], ["Familie", false, ["mobile_app_anna", "mobile_app_marco"], "2 bestätigt"],
      ["Gäste", false, ["mobile_app_tablet"], "Empfangsprüfung aus"], ["Wartung", false, ["mobile_app_marco"], "Empfangsprüfung aus"]],
  },
  backups: {
    sub: "system", query: "", btn: '[data-sys="bk-open"]', dlg: "ag-bklist", target: ".ag-bkbody", mode: "inner", seed: true, count: "6 von 10 Backups · 15 von 15 automatisch",
    chips: [["", "Alle 21", true], ["archive", "Eigene 6"], ["restore", "Automatische 15"]],
    cols: [["Backup", "mk-c1", ""], ["Datum", "mk-c2", "desc"], ["Alarmanlagen", "mk-d", ""]],
    acts: [["arrowLine", "Herunterladen"], ["restore", "Wiederherstellen"], ["trash", "Löschen"]],
    rows: [["", true, "05.12.2026, 23:54", "1,2 MB", "Haus"], ["Vor dem Umbau", false, "03.12.2026, 04:42", "1,2 MB", "Haus"], ["", false, "01.12.2026, 07:06", "980 kB", "Haus"],
      ["", true, "28.11.2026, 23:54", "1,2 MB", "Haus"], ["Neue Sirene", false, "26.11.2026, 23:54", "1,3 MB", "Haus, Garage"], ["Ferien 2026", false, "22.11.2026, 04:42", "860 kB", "Haus"]],
  },
};

// Zellen je Liste (im Browser gebaut; ic, esc, soundBadge aus dem Panel)
const CELLS = `
  const { ic, esc } = window.__mk;
  const tags = (list) => list.length ? '<div class="mk-tags">' + list.map(([c, t]) => '<span class="ag-tag ' + c + '">' + ic('alert', 12) + esc(t) + '</span>').join('') + '</div>' : '';
  return {
    routinen: ([on, name, when, then, scope, warn]) => ['<button class="ag-toggle ' + (on ? 'on' : '') + '" role="switch" aria-checked="' + on + '"></button>',
      '<div class="' + (on ? '' : 'dim') + '"><b class="mk-n">' + esc(name) + '</b><span class="mk-sub mk-m">' + esc(when.length > 34 ? when.slice(0, 33) + '…' : when) + '</span><span class="mk-sub mk-m">→ ' + esc(then) + '</span>' + tags(warn) + '</div>',
      '<span class="mk-clamp ' + (on ? '' : 'dim') + '" title="' + esc(when) + '">' + esc(when) + '</span>', '<span class="' + (on ? '' : 'dim') + '">' + esc(then) + '</span>', '<span class="ag-t2">' + esc(scope) + '</span>'],
    toene: ([name, len, size, used, id]) => ['<div class="mk-ton">' + window.__mkBadge(id) + '<div><b class="mk-n">' + esc(name) + '</b><span class="mk-sub mk-m">' + esc(len + ' · ' + size) + '</span></div></div>',
      esc(len), esc(size), '<span class="ag-t2">' + esc(used) + '</span>'],
    codes: ([name, user]) => ['<b class="mk-n">' + esc(name) + '</b>', '<span class="ag-t2">' + esc(user) + '</span>'],
    healthcheck: ([name, url, known, last, every, tone, text]) => ['<b class="mk-n">' + esc(name) + '</b><span class="ag-mono ag-hcaddr mk-sub">' + esc(url) + '</span>' + (known ? '<span class="mk-sub mk-d"><span class="ag-tag none">' + esc(known) + '</span> Bei Fehler: /fail</span>' : ''),
      '<span class="ag-t2">' + esc(last) + '</span>', '<span class="ag-t2">' + esc(every) + '</span>', '<span class="ag-hcstate ' + tone + '">' + esc(text) + '</span>'],
    gruppen: ([name, ha, members, status]) => ['<b class="mk-n">' + esc(name) + '</b>' + (ha ? ' <span class="ag-tag none" style="margin-left:4px">' + ic('homeAssistant', 13) + 'Home Assistant</span>' : '') + '<span class="mk-sub" style="display:flex;align-items:center;gap:4px">' + ic('signal', 13) + esc(status) + '</span>',
      '<div class="mk-pills mk-d">' + members.map((m) => '<span>' + ic('bell', 14) + esc(m) + '</span>').join('') + '</div><span class="mk-m ag-t2">' + members.length + (members.length === 1 ? ' Handy' : ' Handys') + '</span>'],
    backups: ([name, auto, date, size, sys]) => [(name ? '<b class="mk-n">' + esc(name) + '</b>' : auto ? '' : '<b class="mk-n">–</b>') + (auto ? '<span class="ag-tag none" style="margin:0">Automatisch</span>' : '') + '<span class="mk-sub mk-m">' + esc(sys) + '</span>',
      '<span class="ag-t2">' + esc(date) + '</span><span class="mk-sub">' + esc(size) + '</span>', '<span class="ag-t2">' + esc(sys) + '</span>'],
  };`;

async function shot(name, L, mobile) {
  const s = await open(browser, { mobile, theme: "dark", tab: "config", query: L.query, size: mobile ? null : { width: 1280, height: 800 } });
  await s.tap(`[data-sub="${L.sub}"]`);
  await s.page.waitForTimeout(700);
  if (L.seed) {
    await s.sim("window.__backups = [{ id: 'x1', name: 'Vor dem Umbau', data: { created: '2026-12-03T03:42:00Z', systems: [{ title: 'Haus' }] } }]; return 1");
    await s.ev("return r.host.systemUi.loadBackups().then(() => 1)");
  }
  await s.ev(`r.querySelector(${JSON.stringify(L.btn)}).scrollIntoView({ block: 'center' }); return 1`);
  await s.tap(L.btn);
  await s.waitFor(`return r.getElementById(${JSON.stringify(L.dlg)})?.open`);
  await s.page.waitForTimeout(500);
  await s.ev(`const names = performance.getEntriesByType('resource').map((e) => e.name);
    return Promise.all([import(names.find((n) => n.includes('common.js'))), import(names.find((n) => n.includes('customsounds.js')))]).then(([c, cs]) => { window.__mk = c; window.__mkBadge = cs.soundBadge; return 1; })`);
  await s.ev(`let st = r.getElementById('mk-style'); if (!st) { st = document.createElement('style'); st.id = 'mk-style'; r.appendChild(st); } st.textContent = ${JSON.stringify(CSS)};
    const { ic, esc } = window.__mk; const L = ${JSON.stringify(L)}; const name = ${JSON.stringify(name)};
    const cells = (() => { ${CELLS} })()[name];
    const d = r.getElementById(L.dlg); d.classList.add('mk-wide');
    // Oben: Suche (wie heute) und Filter als Pillen
    if (!L.keepTools) {
      const tools = d.querySelector('.ag-pop-tools'); tools.hidden = false;
      const search = tools.querySelector('.list-search');
      tools.innerHTML = ''; if (search) tools.appendChild(search);
      tools.insertAdjacentHTML('beforeend', '<div class="mk-chips">' + L.chips.map(([i2, t, on]) => '<button type="button" class="ag-chip ' + (on ? 'on' : '') + '">' + (i2 ? ic(i2, 16) : '') + esc(t) + '</button>').join('') + '</div>');
    }
    const th = ([label, cls, sort]) => '<th class="' + cls + '"><button type="button" class="ag-sortbtn ' + (sort ? 'on' : '') + '">' + esc(label) + '<span class="ag-sortic">' + (sort ? ic(sort === 'desc' ? 'arrowDown' : 'arrowUp', 14) : '') + '</span></button></th>';
    const btn = ([i2, label, key]) => '<button class="ag-iconbtn" ' + (key ? (name === 'gruppen' ? 'data-grp' : 'data-hc') + '="' + key + '"' : '') + ' aria-label="' + esc(label) + '" title="' + esc(label) + '">' + ic(i2, 18) + '</button>';
    const rows = L.rows.map((row) => { const c = cells(row); return '<tr>' + c.map((html, i) => '<td class="' + L.cols[i][1] + '">' + html + '</td>').join('') + '<td class="ag-acts"><div class="ag-wf-btns">' + L.acts.map(btn).join('') + '</div></td></tr>'; }).join('');
    const table = '<div class="ag-card mk-twrap"><table class="ag-table mk-t ' + (L.inline ? 'mk-inline' : '') + '"><tr>' + L.cols.map(th).join('') + '<th class="mk-acth"></th></tr>' + rows + '</table></div>';
    const html = (L.count ? '<div class="ag-t2 ag-small mk-count">' + esc(L.count) + '</div>' : '') + table;
    const el = d.querySelector(L.target);
    if (L.mode === 'inner') el.innerHTML = html; else el.outerHTML = html;
    d.querySelector('.ag-dlg-body').scrollTop = 0;
    return 1;`);
  await s.page.waitForTimeout(300);
  const file = `${name}-${mobile ? "handy" : "computer"}.png`;
  await s.page.screenshot({ path: join(out, file) });
  console.log(file);
  await s.ctx.close();
}

for (const [name, L] of Object.entries(LISTS)) for (const mobile of [true, false]) await shot(name, L, mobile);
await browser.close();
server.close?.();
process.exit(0);
