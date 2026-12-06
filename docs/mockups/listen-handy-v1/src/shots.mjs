// Mockups (kein Test): Variante C der Backup-Liste (backup-liste-handy-v1) für die übrigen Fenster mit Listen am Handy
// (Wunsch des Nutzers, 2026-12-06): kompakte Zeile, ein Tipp öffnet ein Blatt von unten mit Angaben und grossen Knöpfen.
// Gezeichnet im echten Panel des Nachbaus (echte Stile, Symbole, Kopf und Fusszeile der Fenster), nur erfundene Daten.
// Aufruf im Verzeichnis tests/panel: node ../../docs/mockups/listen-handy-v1/src/shots.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open, PORT } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = await startServer(PORT);
const browser = await launch();

// Gleiche Stile wie Variante C der Backups, dazu Schalter, Marken, Play-Knopf und lange Angaben
const CSS = `
  .mk-list { padding: 0; overflow: hidden; }
  .mk-row { display: flex; align-items: center; gap: 12px; padding: 10px 12px; min-height: 64px; box-sizing: border-box; border-top: 1px solid var(--ag-divider); }
  .mk-row:first-child { border-top: 0; }
  .mk-tile { --ag-tile: 40px; flex: none; }
  .mk-row > .ag-toggle { flex: none; margin: 0; }
  .mk-tx { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .mk-tx b { font-weight: 500; font-size: 15px; color: var(--ag-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .mk-tx small { font-size: 12.5px; color: var(--ag-text2); line-height: 1.35; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .mk-tx small.mk-wrap { white-space: normal; }
  .mk-tx small.mk-icl { display: flex; align-items: center; gap: 4px; }
  .mk-row.dim .mk-tx, .mk-row.dim .mk-tile { opacity: .5; }
  .mk-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 3px; }
  .mk-tags .ag-tag { margin: 0; font-size: 11.5px; padding: 2px 7px; }
  .mk-row .ag-cbtn { flex: none; margin-left: 2px; }
  .mk-row .mk-play { flex: none; width: 44px; height: 44px; border-radius: 50%; border: 1px solid color-mix(in srgb, var(--ag-text2) 40%, transparent); background: var(--ag-card); color: var(--ag-text); display: grid; place-items: center; padding: 0; }
  .mk-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 5px; vertical-align: 1px; }
  .mk-dot.err { background: var(--ag-error); } .mk-dot.ok { background: var(--ag-success, #43a047); } .mk-dot.off { background: var(--ag-text3, #888); }
  .mk-tx small.err { color: var(--ag-error); }
  :host([narrow]) dialog.ag-dlg.mk-sheet, dialog.ag-dlg.mk-sheet { margin: auto 0 0 0; width: 100vw; max-width: 100vw; height: fit-content; max-height: 88dvh; border-radius: 22px 22px 0 0; border: 1px solid var(--ag-divider); border-bottom: 0; padding: 0; overflow: auto; }
  dialog.mk-sheet::backdrop { background: rgba(0,0,0,.42); backdrop-filter: none; -webkit-backdrop-filter: none; }
  .mk-sh { padding: 8px 16px calc(16px + env(safe-area-inset-bottom, 0px)); }
  .mk-grab { width: 40px; height: 5px; border-radius: 3px; background: var(--ag-divider); margin: 0 auto 14px; }
  .mk-shhead { display: flex; align-items: center; gap: 12px; }
  .mk-shhead .mk-tile { --ag-tile: 44px; }
  .mk-shhead > div { min-width: 0; flex: 1; }
  .mk-shhead b { font-size: 18px; font-weight: 600; color: var(--ag-text); display: block; overflow-wrap: anywhere; }
  .mk-shhead small { font-size: 13px; color: var(--ag-text2); }
  .mk-shhead > .ag-toggle { flex: none; }
  .mk-facts { margin: 16px 0 12px; border: 1px solid var(--ag-divider); border-radius: 14px; }
  .mk-facts > div { display: flex; justify-content: space-between; gap: 12px; padding: 11px 14px; font-size: 14px; border-top: 1px solid var(--ag-divider); }
  .mk-facts > div:first-child { border-top: 0; }
  .mk-facts > div > span:first-child { color: var(--ag-text2); flex: none; }
  .mk-facts > div > span:last-child { color: var(--ag-text); text-align: right; min-width: 0; overflow-wrap: anywhere; }
  .mk-facts > div.mk-col { flex-direction: column; gap: 4px; }
  .mk-facts > div.mk-col > span:last-child { text-align: left; }
  .mk-facts .mk-mono { font-family: ui-monospace, Menlo, monospace; font-size: 12.5px; }
  .mk-facts .err { color: var(--ag-error) !important; }
  .mk-chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .mk-chips > span { display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; border-radius: 999px; font-size: 13px; color: var(--ag-primary); background: var(--ag-primary-soft); }
  .mk-shtags { display: flex; flex-wrap: wrap; gap: 6px; margin: -2px 0 12px; }
  .mk-acts { display: flex; flex-direction: column; gap: 10px; }
  .mk-acts .ag-btn { justify-content: center; min-height: 48px; width: 100%; }
  .mk-acts .ag-btn.mk-del { color: var(--ag-error); border-color: color-mix(in srgb, var(--ag-error) 45%, transparent); }
  .mk-acts .ag-btn:disabled { opacity: .42; }
  .mk-acts .ag-btn .mk-ic-warn { color: var(--ag-warning); } .mk-acts .ag-btn .mk-ic-ok { color: var(--ag-success, #43a047); }
  .mk-note { font-size: 12.5px; color: var(--ag-text2); margin: -4px 4px 0; text-align: center; }
`;

// Helfer im Browser: Zeile und Blatt (window.__mkRow, window.__mkSheet)
const HELPERS = `
  const { ic, esc } = window.__mk;
  const tile = (icon, tint, on = true) => '<span class="ag-oav ' + (tint ? 'ag-tint ' + tint + ' ' : '') + (on ? 'on ' : '') + 'mk-tile">' + ic(icon, 20) + '</span>';
  window.__mkTile = tile;
  window.__mkRow = (o) => '<div class="mk-row ' + (o.dim ? 'dim' : '') + '">' + (o.tileHtml || '') + (o.toggle !== undefined ? '<button class="ag-toggle ' + (o.toggle ? 'on' : '') + '" role="switch" aria-checked="' + o.toggle + '"></button>' : '')
    + '<div class="mk-tx"><b>' + esc(o.title) + '</b>' + (o.subs || []).map((s) => '<small class="' + (s.cls || '') + '">' + (s.html || esc(s.text)) + '</small>').join('')
    + (o.tags?.length ? '<div class="mk-tags">' + o.tags.map(([cls, text]) => '<span class="ag-tag ' + cls + '">' + ic('alert', 12) + esc(text) + '</span>').join('') + '</div>' : '') + '</div>'
    + (o.play ? '<button class="mk-play" aria-label="Anhören">' + ic('play', 18) + '</button>' : '') + '<span class="ag-cbtn">' + ic('chevRight', 16) + '</span></div>';
  window.__mkSheet = (o) => {
    let d = r.getElementById('mk-sheet'); if (!d) { d = document.createElement('dialog'); d.id = 'mk-sheet'; d.className = 'ag-dlg mk-sheet'; r.appendChild(d); }
    d.innerHTML = '<div class="mk-sh"><div class="mk-grab"></div><div class="mk-shhead">' + o.tileHtml + '<div><b>' + esc(o.title) + '</b><small>' + esc(o.sub) + '</small></div>'
      + (o.toggle !== undefined ? '<button class="ag-toggle ' + (o.toggle ? 'on' : '') + '" role="switch" aria-checked="' + o.toggle + '"></button>' : '') + '</div>'
      + '<div class="mk-facts">' + o.facts.map(([k, v, cls, html]) => '<div class="' + (cls || '') + '"><span>' + esc(k) + '</span><span' + (cls && cls.includes('err') ? ' class="err"' : '') + '>' + (html ? v : esc(v)) + '</span></div>').join('') + '</div>'
      + (o.tags?.length ? '<div class="mk-shtags">' + o.tags.map(([cls, text, warn]) => '<span class="ag-tag ' + cls + '">' + (warn ? ic('alert', 13) : '') + esc(text) + '</span>').join('') + '</div>' : '')
      + '<div class="mk-acts">' + o.acts.map(([icon, label, cls, dis, icls]) => '<button class="ag-btn ' + (cls || '') + '" ' + (dis ? 'disabled' : '') + '><span class="' + (icls || '') + '" style="display:inline-flex">' + ic(icon, 18) + '</span>' + esc(label) + '</button>').join('') + '</div>'
      + (o.note ? '<p class="mk-note">' + esc(o.note) + '</p>' : '') + '</div>';
    if (!d.open) d.showModal();
    d.querySelector('.ag-btn:not([disabled])')?.blur();
    return 1;
  };
  return 1;`;

// ----- Die Listen (erfundene Daten) -----
const LISTS = {
  routinen: {
    sub: "system", query: "&sounds=1", btn: '[data-sys="rt-open"]', dlg: "ag-rtlist", target: ".ag-rtrows", mode: "inner",
    rows: `[
      { tileHtml: __mkTile('clock', '', true), toggle: true, title: 'Nachts scharf', subs: [{ text: 'Jeden Tag um 22:30' }, { text: '→ Anlage scharf: Nacht' }], tags: [['warn', 'Bestätigung fehlt']] },
      { tileHtml: __mkTile('clock', '', true), toggle: true, title: 'Morgens aus', subs: [{ text: 'Mo–Fr um 06:45' }, { text: '→ Anlage deaktivieren' }], tags: [['err', 'Umgeht den Code']] },
      { tileHtml: __mkTile('lockClosed', '', true), toggle: true, title: 'Heimkommen', subs: [{ text: 'Wenn Haustür-Schloss ist aufgeschlossen oder (Marco …' }, { text: '→ Anlage deaktivieren' }], tags: [['err', 'Umgeht den Code']] },
      { tileHtml: __mkTile('person', '', true), toggle: true, title: 'Alle weg', subs: [{ text: 'Wenn niemand zu Hause ist' }, { text: '→ Anlage scharf: Abwesend' }] },
      { tileHtml: __mkTile('clock', '', false), toggle: false, dim: true, title: 'Ferien', subs: [{ text: 'Sa um 08:00' }, { text: '→ Anlage scharf: Abwesend' }] },
      { tileHtml: __mkTile('toggle', '', true), toggle: true, title: 'Gästemodus aus', subs: [{ text: 'Wenn Gästemodus ausgeschaltet' }, { text: '→ Anlage scharf: Anwesend' }] },
    ]`,
    sheet: `{ tileHtml: __mkTile('lockClosed', '', true), title: 'Heimkommen', sub: 'Routine · aktiv',
      facts: [['Wann', 'Wenn Haustür-Schloss ist aufgeschlossen oder (Marco ist zu Hause und zwischen 22:00 und 06:00)', 'mk-col'], ['Dann', 'Anlage deaktivieren'], ['Gilt in', 'Ausgangsverzögerung, Anlage scharf']],
      tags: [['err', 'Umgeht den Code', true]],
      acts: [['eye', 'Vorschau'], ['pencil', 'Bearbeiten'], ['copy', 'Duplizieren'], ['trash', 'Löschen', 'mk-del']] }`,
  },
  toene: {
    sub: "system", query: "&sounds=1", btn: '[data-sys="cs-open"]', dlg: "ag-cslist", target: ".ag-dlg-body > .ag-card.ag-setlist", mode: "outer",
    rows: `[
      ['Haustür-Sirene', '4,2 s · 361 kB', 'Nicht genutzt', 'a1'], ['Gong sanft', '2,1 s · 180 kB', 'Aktivierungston', 'b2'], ['Hund bellt', '8,0 s · 690 kB', 'Alarm (Abwesend)', 'c3'],
      ['Ansage Nacht', '5,5 s · 472 kB', 'Scharf geschaltet (Nacht)', 'd4'], ['Glocke', '1,2 s · 104 kB', 'Nicht genutzt', 'e5'],
    ].map(([title, sub, used, id]) => ({ tileHtml: '<span class="mk-tile" style="display:grid;place-items:center;width:40px;height:40px">' + window.__mkBadge(id) + '</span>', title, subs: [{ text: sub }, { text: used }], play: true }))`,
    sheet: `{ tileHtml: '<span class="mk-tile" style="display:grid;place-items:center;width:44px;height:44px">' + window.__mkBadge('c3') + '</span>', title: 'Hund bellt', sub: 'Eigener Ton',
      facts: [['Länge', '8,0 s'], ['Grösse', '690 kB'], ['Verwendet in', 'Alarm (Abwesend)']],
      acts: [['play', 'Anhören'], ['pencil', 'Umbenennen'], ['trash', 'Löschen', 'mk-del']] }`,
  },
  codes: {
    sub: "system", query: "", btn: '[data-sys="code-open"]', dlg: "ag-codelist", target: ".ag-codebody", mode: "inner",
    rows: `[['Anna', 'Benutzer: Anna'], ['Ben', 'Benutzer: Ben'], ['Grosseltern', 'Ohne Benutzer'], ['Reinigung', 'Ohne Benutzer'], ['Nachbarn', 'Ohne Benutzer']]
      .map(([title, sub]) => ({ tileHtml: __mkTile('key', 'ag-tint-codes', true), title, subs: [{ text: sub }] }))`,
    sheet: `{ tileHtml: __mkTile('key', 'ag-tint-codes', true), title: 'Anna', sub: 'Code pro Person',
      facts: [['Benutzer', 'Anna'], ['Code', 'verschlüsselt gespeichert, nie angezeigt']],
      acts: [['pencil', 'Bearbeiten'], ['trash', 'Löschen', 'mk-del']] }`,
  },
  healthcheck: {
    sub: "system", query: "&hc=sample", btn: '[data-hc="open"]', dlg: "ag-hclist", target: ".ag-hcbody > .ag-card", mode: "outer",
    rows: `[
      ['Better Stack Büro', 'err', 'Gescheitert · keine Antwort', '15 min', '12:34'], ['Cronitor', 'ok', 'Lebenszeichen gesendet', '1 h', '12:09'], ['Healthchecks Haus', 'ok', 'Lebenszeichen gesendet', '5 min', '12:41'],
      ['Uptime Garage', 'ok', 'Lebenszeichen gesendet', '10 min', '12:38'], ['Webhook Büro', 'off', 'Noch nichts gesendet', '30 min', ''],
    ].map(([title, st, text, every, last]) => ({ tileHtml: __mkTile('heartPulse', 'ag-tint-health', true), title, subs: [{ html: '<span class="mk-dot ' + st + '"></span>' + esc(text), cls: st === 'err' ? 'err' : '' }, { text: 'Alle ' + every + (last ? ' · zuletzt ' + last : '') }] }))`,
    count: ["Dienste", "5 von 5 Diensten"],
    sheet: `{ tileHtml: __mkTile('heartPulse', 'ag-tint-health', true), title: 'Better Stack Büro', sub: 'HealthCheck-Dienst · Better Stack',
      facts: [['Adresse', 'https://uptime.example.com/api/v1/heartbeat/…', 'mk-col', false], ['Bei Fehler', '/fail'], ['Zustand', 'Gescheitert · keine Antwort', 'err'], ['Intervall', '15 min'], ['Zuletzt', '12:34:08']],
      acts: [['chartBox', 'Protokoll anzeigen'], ['alert', 'Fehler senden', '', false, 'mk-ic-warn'], ['check', 'Lebenszeichen senden', '', false, 'mk-ic-ok'], ['pencil', 'Bearbeiten'], ['trash', 'Löschen', 'mk-del']] }`,
  },
  gruppen: {
    sub: "notify", query: "&groups=sample", btn: '[data-grp="open"]', dlg: "ag-grouplist", target: ".ag-grpbody > .ag-card", mode: "outer",
    rows: `[
      { tileHtml: __mkTile('homeAssistant', 'ag-tint-neutral', true), title: 'alle_handys', subs: [{ text: 'Home Assistant · 3 Handys' }, { html: ic('signal', 13) + 'Empfangsprüfung aus', cls: 'mk-icl' }] },
      { tileHtml: __mkTile('peopleGroup', 'ag-tint-groups', true), title: 'Familie', subs: [{ text: '2 Handys' }, { html: '<span class="mk-dot ok"></span>2 bestätigt' }] },
      { tileHtml: __mkTile('peopleGroup', 'ag-tint-groups', true), title: 'Gäste', subs: [{ text: '1 Handy' }, { html: ic('signal', 13) + 'Empfangsprüfung aus', cls: 'mk-icl' }] },
      { tileHtml: __mkTile('peopleGroup', 'ag-tint-groups', true), title: 'Wartung', subs: [{ text: '1 Handy' }, { html: ic('signal', 13) + 'Empfangsprüfung aus', cls: 'mk-icl' }], tags: [['warn', 'Nicht verwendet']] },
    ]`,
    sheet: `{ tileHtml: __mkTile('homeAssistant', 'ag-tint-neutral', true), title: 'alle_handys', sub: 'Empfängergruppe von Home Assistant',
      facts: [['Mitglieder', '<span class="mk-chips"><span>' + ic('bell', 14) + 'mobile_app_anna</span><span>' + ic('bell', 14) + 'mobile_app_marco</span><span>' + ic('bell', 14) + 'mobile_app_tablet</span></span>', 'mk-col', true], ['Dienst', 'notify.alle_handys'], ['Empfangsprüfung', 'aus']],
      acts: [['chartBox', 'Verlauf der Empfangsprüfung'], ['check', 'Empfang jetzt prüfen', '', false, 'mk-ic-ok'], ['pencil', 'Bearbeiten'], ['trash', 'Löschen', 'mk-del', true]],
      note: 'Gruppen von Home Assistant lassen sich nur in Home Assistant löschen.' }`,
  },
};

async function shot(name, L, withSheet) {
  const s = await open(browser, { mobile: true, theme: "dark", tab: "config" , query: L.query });
  await s.tap(`[data-sub="${L.sub}"]`);
  await s.page.waitForTimeout(700);
  await s.ev(`r.querySelector(${JSON.stringify(L.btn)}).scrollIntoView({ block: 'center' }); return 1`);
  await s.tap(L.btn);
  await s.waitFor(`return r.getElementById(${JSON.stringify(L.dlg)})?.open`);
  await s.page.waitForTimeout(500);
  await s.ev(`const names = performance.getEntriesByType('resource').map((e) => e.name);
    return Promise.all([import(names.find((n) => n.includes('common.js'))), import(names.find((n) => n.includes('customsounds.js')))]).then(([c, cs]) => { window.__mk = c; window.__mkBadge = cs.soundBadge; return 1; })`);
  await s.ev(HELPERS);
  await s.ev(`let st = r.getElementById('mk-style'); if (!st) { st = document.createElement('style'); st.id = 'mk-style'; r.appendChild(st); } st.textContent = ${JSON.stringify(CSS)};
    const { ic, esc } = window.__mk; const __mkTile = window.__mkTile;
    const rows = ${L.rows};
    const el = r.querySelector('#${L.dlg} ${L.target}');
    const html = '<div class="ag-card mk-list">' + rows.map(window.__mkRow).join('') + '</div>';
    if (${JSON.stringify(L.mode)} === 'inner') el.innerHTML = html; else el.outerHTML = html;
    ${L.count ? `for (const n of r.querySelectorAll('#${L.dlg} .ag-hcrow *')) if (n.children.length === 0 && /${L.count[0]}/.test(n.textContent)) n.textContent = ${JSON.stringify(L.count[1])};` : ""}
    r.querySelector('#${L.dlg} .ag-dlg-body').scrollTop = 0;
    return 1;`);
  if (withSheet) await s.ev(`const { ic, esc } = window.__mk; const __mkTile = window.__mkTile; return window.__mkSheet(${L.sheet});`);
  await s.page.waitForTimeout(350);
  const file = `${name}-${withSheet ? "blatt" : "liste"}-handy.png`;
  await s.page.screenshot({ path: join(out, file) });
  console.log(file);
  await s.ctx.close();
}

// Heute (zum Vergleich): die Fenster wie sie sind
async function today(name, L) {
  const s = await open(browser, { mobile: true, theme: "dark", tab: "config", query: L.query });
  if (name === "codes") await s.sim("window.__systems[0].codes.push({ id: 'c_ben', name: 'Ben', user_id: '' }, { id: 'c_putz', name: 'Reinigung', user_id: '' }); return 1");
  await s.tap(`[data-sub="${L.sub}"]`);
  await s.page.waitForTimeout(700);
  if (name === "codes") { await s.ev("return Promise.resolve(r.host._fetch?.()).then(() => 1)"); await s.page.waitForTimeout(500); }
  await s.ev(`r.querySelector(${JSON.stringify(L.btn)}).scrollIntoView({ block: 'center' }); return 1`);
  await s.tap(L.btn);
  await s.waitFor(`return r.getElementById(${JSON.stringify(L.dlg)})?.open`);
  await s.page.waitForTimeout(600);
  const file = `${name}-heute-handy.png`;
  await s.page.screenshot({ path: join(out, file) });
  console.log(file);
  await s.ctx.close();
}

for (const [name, L] of Object.entries(LISTS)) {
  await today(name, L);
  await shot(name, L, false);
  await shot(name, L, true);
}
await browser.close();
server.close?.();
process.exit(0);
