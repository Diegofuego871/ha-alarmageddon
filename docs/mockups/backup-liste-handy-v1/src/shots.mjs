// Mockups (kein Test): kompaktere Liste der Backups am Handy (Wunsch des Nutzers, 2026-12-06: "sehr, sehr hohe Zeilen").
// Gezeichnet im echten Panel des Nachbaus (echte Stile und Symbole), nur erfundene Daten.
// Aufruf im Verzeichnis tests/panel: node ../../docs/mockups/backup-liste-handy-v1/src/shots.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open, PORT } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = await startServer(PORT);
const browser = await launch();

// Erfundene Backups: 6 eigene, 15 automatische (wie im Bildschirmfoto des Nutzers), eine Anlage "Haus", einzelne mit "Garage"
const SEED = `
  const now = Date.parse('2026-12-06T09:30:00Z');
  const own = [['Vor dem Umbau', 3.2], ['', 5.1], ['Neue Sirene', 9.4], ['Ferien 2026', 14.2], ['', 21.7], ['Erste Einrichtung', 33.6]];
  const list = own.map(([name, d], i) => ({ id: 'o' + i, name, auto: false, size: [1240000, 980000, 1310000, 860000, 412000, 236000][i], data: { created: new Date(now - d * 86400e3).toISOString(), systems: i === 2 ? [{ title: 'Haus' }, { title: 'Garage' }] : [{ title: 'Haus' }] } }));
  for (let i = 0; i < 15; i++) list.push({ id: 'a' + i, name: '', auto: true, size: 1180000 - i * 21000, data: { created: new Date(now - (0.4 + i * 7) * 86400e3).toISOString(), systems: [{ title: 'Haus' }] } });
  window.__backups = list; return 1;`;

// Gemeinsame Zeichnung einer Zeile: Name (oder "Automatisches Backup"), Datum, Grösse, Anlagen
const ROWS = `
  const lang = 'de';
  const fmt = (iso) => new Date(iso).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' });
  const mb = (n) => n >= 1e6 ? (n / 1e6).toLocaleString(lang, { maximumFractionDigits: 1 }) + ' MB' : Math.round(n / 1e3) + ' kB';
  const all = r.host.systemUi.backups.slice().sort((x, y) => (x.created < y.created ? 1 : -1));
  const title = (b) => b.name || (b.auto ? 'Automatisches Backup' : 'Ohne Namen');
  const meta = (b) => fmt(b.created) + ' · ' + mb(b.size) + ' · ' + (b.systems || []).join(', ');
  const tile = (b) => b.auto ? '<span class="ag-oav mk-tile">' + ic('history', 20) + '</span>' : '<span class="ag-oav ag-tint ag-tint-backup on mk-tile">' + ic('archive', 20) + '</span>';
  const DOTS = '<svg class="ag-ic" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16 12a2 2 0 1 1 4 0 2 2 0 0 1-4 0m-6 0a2 2 0 1 1 4 0 2 2 0 0 1-4 0m-6 0a2 2 0 1 1 4 0 2 2 0 0 1-4 0"/></svg>';
  const count = '<div class="ag-t2 ag-small" style="margin:10px 4px 6px">6 von 10 Backups · 15 von 15 automatisch</div>';
  const sortRow = '<div class="mk-sort"><span class="ag-t2">Sortieren nach</span><span class="mk-sel">Datum ' + ic('chevRight', 14) + '</span><span class="mk-dir">' + ic('arrowDown', 16) + '</span></div>';`;

const BASE = `
  .mk-list { padding: 0; overflow: hidden; }
  .mk-row { display: flex; align-items: center; gap: 12px; padding: 10px 12px; min-height: 64px; box-sizing: border-box; border-top: 1px solid var(--ag-divider); }
  .mk-row:first-child { border-top: 0; }
  .mk-tile { --ag-tile: 40px; }
  .mk-tx { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .mk-tx b { font-weight: 500; font-size: 15px; color: var(--ag-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .mk-tx b.mk-auto { font-weight: 400; color: var(--ag-text2); }
  .mk-tx small { font-size: 12.5px; color: var(--ag-text2); line-height: 1.35; }
  .mk-more { flex: none; width: 44px; height: 44px; border-radius: 50%; border: 1px solid color-mix(in srgb, var(--ag-text2) 40%, transparent); background: var(--ag-card); color: var(--ag-text); display: grid; place-items: center; padding: 0; }
  .mk-sort { position: sticky; top: -16px; z-index: 3; display: flex; align-items: center; gap: 8px; padding: 10px 12px; background: var(--ag-card); border-radius: 17px 17px 0 0; border-bottom: 1px solid var(--ag-divider); font-size: 13px; }
  .mk-sort .mk-sel { display: inline-flex; align-items: center; gap: 4px; padding: 6px 10px; border-radius: 10px; background: var(--ag-subtle); color: var(--ag-text); font-weight: 500; }
  .mk-sort .mk-sel svg { transform: rotate(90deg); }
  .mk-sort .mk-dir { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%; background: var(--ag-subtle); color: var(--ag-text); }
  .mk-grp { margin: 16px 4px 8px; display: flex; align-items: baseline; gap: 8px; font-weight: 600; color: var(--ag-text); font-size: 14px; }
  .mk-grp small { font-weight: 400; color: var(--ag-text2); font-size: 12.5px; }
`;

// Variante A: kompakte Zeile, rechts ein runder Knopf "…" öffnet ein kleines Menü direkt am Knopf
const A_CSS = `
  .mk-menu { position: fixed; z-index: 60; width: 236px; background: var(--ag-card); border: 1px solid var(--ag-divider); border-radius: 16px; box-shadow: 0 18px 48px rgba(0,0,0,.45); overflow: hidden; }
  .mk-menu button { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 12px; width: 100%; height: 50px; padding: 0 16px; color: var(--ag-text); font-size: 15px; border-top: 1px solid var(--ag-divider); }
  .mk-menu button:first-child { border-top: 0; }
  .mk-menu button.danger { color: var(--ag-error); }
  .mk-row.mk-on { background: var(--ag-hover); }
`;
const A_BODY = ROWS + `
  const rows = all.map((b) => '<div class="mk-row" data-id="' + b.id + '">' + tile(b) + '<div class="mk-tx"><b class="' + (b.name ? '' : 'mk-auto') + '">' + esc(title(b)) + '</b><small>' + esc(meta(b)) + '</small></div><button class="mk-more" aria-label="Weitere Aktionen">' + DOTS + '</button></div>').join('');
  return count + '<div class="ag-card mk-list">' + sortRow + rows + '</div>';`;

// Variante B: zwei bis drei Zeilen Text, die drei runden Knöpfe (44 px) in derselben Zeile rechts
const B_CSS = `
  .mk-row.mk-b { gap: 10px; padding: 10px 12px; min-height: 72px; }
  .mk-row.mk-b .ag-wf-btns { width: auto; margin: 0; gap: 10px; }
  .mk-row.mk-b .mk-tx b { white-space: normal; overflow-wrap: anywhere; }
  .mk-row.mk-b .mk-tag { align-self: flex-start; margin-top: 2px; }
`;
const B_BODY = ROWS + `
  const btn = (icon, label, cls = '') => '<button class="ag-iconbtn ' + cls + '" aria-label="' + label + '" title="' + label + '">' + ic(icon, 18) + '</button>';
  const rows = all.map((b) => '<div class="mk-row mk-b"><div class="mk-tx"><b class="' + (b.name ? '' : 'mk-auto') + '">' + esc(b.auto && !b.name ? 'Automatisch' : title(b)) + '</b><small>' + esc(fmt(b.created)) + '</small><small>' + esc(mb(b.size) + ' · ' + (b.systems || []).join(', ')) + '</small></div><div class="ag-wf-btns">' + btn('arrowLine', 'Herunterladen') + btn('restore', 'Wiederherstellen') + btn('trash', 'Löschen') + '</div></div>').join('');
  return count + '<div class="ag-card mk-list">' + sortRow + rows + '</div>';`;

// Variante C: kompakte Zeile, die ganze Zeile öffnet ein Blatt von unten mit den Angaben und drei grossen Knöpfen
const C_CSS = `
  .mk-row.mk-c .ag-cbtn { margin-left: 2px; }
  :host([narrow]) dialog.ag-dlg.mk-sheet, dialog.ag-dlg.mk-sheet { margin: auto 0 0 0; width: 100vw; max-width: 100vw; height: fit-content; max-height: 88dvh; border-radius: 22px 22px 0 0; border: 1px solid var(--ag-divider); border-bottom: 0; padding: 0; }
  dialog.mk-sheet::backdrop { background: rgba(0,0,0,.42); backdrop-filter: none; -webkit-backdrop-filter: none; }
  .mk-sh { padding: 8px 16px calc(16px + env(safe-area-inset-bottom, 0px)); }
  .mk-grab { width: 40px; height: 5px; border-radius: 3px; background: var(--ag-divider); margin: 0 auto 14px; }
  .mk-shhead { display: flex; align-items: center; gap: 12px; }
  .mk-shhead .mk-tile { --ag-tile: 44px; }
  .mk-shhead b { font-size: 18px; font-weight: 600; color: var(--ag-text); display: block; }
  .mk-shhead small { font-size: 13px; color: var(--ag-text2); }
  .mk-facts { margin: 16px 0 14px; border: 1px solid var(--ag-divider); border-radius: 14px; }
  .mk-facts > div { display: flex; justify-content: space-between; gap: 12px; padding: 11px 14px; font-size: 14px; border-top: 1px solid var(--ag-divider); }
  .mk-facts > div:first-child { border-top: 0; }
  .mk-facts span:first-child { color: var(--ag-text2); }
  .mk-facts span:last-child { color: var(--ag-text); text-align: right; }
  .mk-acts { display: flex; flex-direction: column; gap: 10px; }
  .mk-acts .ag-btn { justify-content: center; min-height: 48px; width: 100%; }
  .mk-acts .ag-btn.mk-del { color: var(--ag-error); border-color: color-mix(in srgb, var(--ag-error) 45%, transparent); }
`;
const C_BODY = (groups) => ROWS + `
  const row = (b) => '<div class="mk-row mk-c">' + tile(b) + '<div class="mk-tx"><b class="' + (b.name ? '' : 'mk-auto') + '">' + esc(title(b)) + '</b><small>' + esc(meta(b)) + '</small></div><span class="ag-cbtn">' + ic('chevRight', 16) + '</span></div>';
  if (${groups}) {
    const own = all.filter((b) => !b.auto), auto = all.filter((b) => b.auto);
    return '<div class="mk-grp">Eigene Backups <small>' + own.length + ' von 10</small></div><div class="ag-card mk-list">' + own.map(row).join('') + '</div>'
      + '<div class="mk-grp">Automatische Backups <small>' + auto.length + ' von 15 · wöchentlich</small></div><div class="ag-card mk-list">' + auto.map(row).join('') + '</div>';
  }
  return count + '<div class="ag-card mk-list">' + sortRow + all.map(row).join('') + '</div>';`;

const SHEET = `
  const b = r.host.systemUi.backups.find((x) => x.id === 'o0');
  const fmt = (iso) => new Date(iso).toLocaleString('de', { dateStyle: 'medium', timeStyle: 'short' });
  let d = r.getElementById('mk-sheet'); if (!d) { d = document.createElement('dialog'); d.id = 'mk-sheet'; d.className = 'ag-dlg mk-sheet'; r.appendChild(d); }
  d.innerHTML = '<div class="mk-sh"><div class="mk-grab"></div><div class="mk-shhead"><span class="ag-oav ag-tint ag-tint-backup on mk-tile">' + ic('archive', 22) + '</span><div><b>' + esc(b.name) + '</b><small>Eigenes Backup</small></div></div>'
    + '<div class="mk-facts"><div><span>Erstellt</span><span>' + esc(fmt(b.created)) + '</span></div><div><span>Grösse</span><span>1,2 MB</span></div><div><span>Alarmanlagen</span><span>' + esc(b.systems.join(', ')) + '</span></div></div>'
    + '<div class="mk-acts"><button class="ag-btn">' + ic('arrowLine', 18) + 'Herunterladen</button><button class="ag-btn">' + ic('restore', 18) + 'Wiederherstellen</button><button class="ag-btn mk-del">' + ic('trash', 18) + 'Löschen</button></div></div>';
  if (!d.open) d.showModal();
  d.querySelector('.ag-btn').blur();
  return 1;`;

const MENU = `
  const row = r.querySelector('.mk-row[data-id="o0"]'); row.classList.add('mk-on');
  const k = row.querySelector('.mk-more').getBoundingClientRect();
  const m = document.createElement('div'); m.className = 'mk-menu';
  m.innerHTML = '<button>' + ic('arrowLine', 20) + 'Herunterladen</button><button>' + ic('restore', 20) + 'Wiederherstellen</button><button class="danger">' + ic('trash', 20) + 'Löschen</button>';
  r.getElementById('ag-bklist').appendChild(m);
  m.style.top = (k.bottom + 6) + 'px'; m.style.left = (k.right - 236) + 'px';
  return 1;`;

// Nur das Fenster der Backups öffnen und den Inhalt der Liste ersetzen
const LOAD = (s) => s.ev("return import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('common.js'))).then((m) => { window.__mk = m; return 1; })");
const PAINT = (css, body) => `
  const { ic, esc } = window.__mk;
  let st = r.getElementById('mk-style'); if (!st) { st = document.createElement('style'); st.id = 'mk-style'; r.appendChild(st); } st.textContent = ${JSON.stringify(BASE)} + ${JSON.stringify(css)};
  const html = (() => { ${body} })();
  r.querySelector('#ag-bklist .ag-bkbody').innerHTML = html;
  return 1;`;
const EXTRA = (code) => `const { ic, esc } = window.__mk; ${code}`;

async function shot(mobile, file, prep) {
  const s = await open(browser, { mobile, theme: "dark", tab: "config", size: mobile ? null : { width: 1280, height: 800 } });
  await s.tap('[data-sub="system"]');
  await s.page.waitForTimeout(600);
  await s.sim(SEED);
  await s.ev("return r.host.systemUi.loadBackups().then(() => { r.host.systemUi.bkMaxAuto = 15; r.host.systemUi.renderBackups(); return 1; })");
  await s.ev("r.querySelector('[data-sys=\"bk-open\"]').scrollIntoView({ block: 'center' }); return 1");
  await s.tap('[data-sys="bk-open"]');
  await s.waitFor("return r.getElementById('ag-bklist').open && r.querySelectorAll('#ag-bklist tr[data-bk]').length === 21");
  await LOAD(s);
  if (prep) await prep(s);
  await s.page.waitForTimeout(350);
  await s.page.screenshot({ path: join(out, file) });
  console.log(file);
  await s.ctx.close();
}

await shot(true, "heute-handy.png");
await shot(false, "heute-computer.png");
await shot(true, "a-liste-handy.png", (s) => s.ev(PAINT(A_CSS, A_BODY)));
await shot(true, "a-menue-handy.png", async (s) => { await s.ev(PAINT(A_CSS, A_BODY)); await s.ev(EXTRA(MENU)); });
await shot(true, "b-liste-handy.png", (s) => s.ev(PAINT(B_CSS, B_BODY)));
await shot(true, "c-liste-handy.png", (s) => s.ev(PAINT(C_CSS, C_BODY(false))));
await shot(true, "c-blatt-handy.png", async (s) => { await s.ev(PAINT(C_CSS, C_BODY(false))); await s.ev(EXTRA(SHEET)); });
await shot(true, "c-gruppen-handy.png", (s) => s.ev(PAINT(C_CSS, C_BODY(true))));
await browser.close();
server.close?.();
process.exit(0);
