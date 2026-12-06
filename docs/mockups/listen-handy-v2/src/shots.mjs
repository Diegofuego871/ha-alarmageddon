// Mockups (kein Test): Fenster mit Listen am Handy, v2 (Wunsch des Nutzers, 2026-12-06: "direkt in das Protokoll kommen bei HealthCheck",
// "klarer, wie bearbeiten, wie Optionen"). Drei Varianten für alle sechs Listen, gezeichnet im echten Panel des Nachbaus, nur erfundene Daten.
// Aufruf im Verzeichnis tests/panel: node ../../docs/mockups/listen-handy-v2/src/shots.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open, PORT } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = await startServer(PORT);
const browser = await launch();

const CSS = `
  .mk-list { padding: 0; overflow: hidden; }
  .mk-row { display: flex; align-items: center; gap: 12px; padding: 10px 12px; min-height: 64px; box-sizing: border-box; border-top: 1px solid var(--ag-divider); }
  .mk-row:first-child { border-top: 0; }
  .mk-tile { --ag-tile: 40px; flex: none; }
  .mk-row .ag-toggle { flex: none; margin: 0; }
  .mk-tx { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .mk-tx b { font-weight: 500; font-size: 15px; color: var(--ag-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .mk-tx small { font-size: 12.5px; color: var(--ag-text2); line-height: 1.35; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: flex; align-items: center; gap: 4px; }
  .mk-tx small.err { color: var(--ag-error); }
  .mk-row.dim .mk-tx, .mk-row.dim .mk-tile { opacity: .5; }
  .mk-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 3px; }
  .mk-tags .ag-tag { margin: 0; font-size: 11.5px; padding: 2px 7px; }
  .mk-dot { display: inline-block; flex: none; width: 8px; height: 8px; border-radius: 50%; margin-right: 1px; }
  .mk-dot.err { background: var(--ag-error); } .mk-dot.ok { background: var(--ag-success, #43a047); } .mk-dot.off { background: var(--ag-text3, #888); }
  /* D: beschriftete Leiste unter dem Text */
  .mk-row.mk-d { flex-direction: column; align-items: stretch; gap: 10px; padding: 12px; }
  .mk-top { display: flex; align-items: center; gap: 12px; min-width: 0; }
  .mk-bar { display: flex; gap: 8px; }
  .mk-pill { display: inline-flex; align-items: center; gap: 5px; height: 36px; padding: 0 10px; border-radius: 999px; border: 1px solid color-mix(in srgb, var(--ag-text2) 40%, transparent); background: var(--ag-card); color: var(--ag-text); font: inherit; font-size: 13px; font-weight: 500; white-space: nowrap; box-sizing: border-box; }
  .mk-pill.main { background: var(--ag-primary-soft); color: var(--ag-primary); border-color: color-mix(in srgb, var(--ag-primary) 35%, transparent); }
  .mk-pill.icon { width: 36px; padding: 0; justify-content: center; }
  .mk-pill.del { color: var(--ag-error); }
  .mk-pill.on { background: var(--ag-hover); }
  /* E und F: runde Knöpfe rechts */
  .mk-rb { flex: none; width: 44px; height: 44px; border-radius: 50%; border: 1px solid color-mix(in srgb, var(--ag-text2) 40%, transparent); background: var(--ag-card); color: var(--ag-text); display: grid; place-items: center; padding: 0; }
  .mk-rb.main { background: var(--ag-primary-soft); color: var(--ag-primary); border-color: color-mix(in srgb, var(--ag-primary) 35%, transparent); }
  .mk-rb.on { background: var(--ag-hover); }
  .mk-row .ag-cbtn { flex: none; }
  .mk-row.mk-on { background: var(--ag-hover); }
  /* Menü am Knopf */
  .mk-menu { position: fixed; z-index: 60; width: 250px; background: var(--ag-card); border: 1px solid var(--ag-divider); border-radius: 16px; box-shadow: 0 18px 48px rgba(0,0,0,.5); overflow: hidden; }
  .mk-menu button { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 12px; width: 100%; height: 50px; padding: 0 16px; color: var(--ag-text); font-size: 15px; border-top: 1px solid var(--ag-divider); }
  .mk-menu button:first-child { border-top: 0; }
  .mk-menu button.del { color: var(--ag-error); }
  .mk-menu .warn { color: var(--ag-warning); display: inline-flex; } .mk-menu .ok { color: var(--ag-success, #43a047); display: inline-flex; }
`;

// Erfundene Daten je Liste. tile: [Symbol, Farbe] oder { badge }; main: Hauptaktion; edit: Bearbeiten (oder null); more: weitere Aktionen
const LISTS = {
  routinen: {
    sub: "system", query: "&sounds=1", btn: '[data-sys="rt-open"]', dlg: "ag-rtlist", target: ".ag-rtrows", mode: "inner",
    main: ["eye", "Vorschau"], edit: "Bearbeiten", more: [["copy", "Duplizieren"], ["trash", "Löschen", "del"]], tileless: ["e", "f"],
    rows: [
      { tile: ["clock"], toggle: true, title: "Nachts scharf", subs: [{ t: "Jeden Tag um 22:30" }, { t: "→ Anlage scharf: Nacht" }], tags: [["warn", "Bestätigung fehlt"]] },
      { tile: ["clock"], toggle: true, title: "Morgens aus", subs: [{ t: "Mo–Fr um 06:45" }, { t: "→ Anlage deaktivieren" }], tags: [["err", "Umgeht den Code"]] },
      { tile: ["lockClosed"], toggle: true, title: "Heimkommen", subs: [{ t: "Wenn Haustür-Schloss ist aufgeschlossen oder (Marco …" }, { t: "→ Anlage deaktivieren" }], tags: [["err", "Umgeht den Code"]] },
      { tile: ["person"], toggle: true, title: "Alle weg", subs: [{ t: "Wenn niemand zu Hause ist" }, { t: "→ Anlage scharf: Abwesend" }] },
      { tile: ["clock"], toggle: false, dim: true, title: "Ferien", subs: [{ t: "Sa um 08:00" }, { t: "→ Anlage scharf: Abwesend" }] },
    ],
  },
  toene: {
    sub: "system", query: "&sounds=1", btn: '[data-sys="cs-open"]', dlg: "ag-cslist", target: ".ag-dlg-body > .ag-card.ag-setlist", mode: "outer",
    main: ["play", "Anhören"], edit: "Umbenennen", more: [["trash", "Löschen", "del"]],
    rows: [["Haustür-Sirene", "4,2 s · 361 kB", "Nicht genutzt", "a1"], ["Gong sanft", "2,1 s · 180 kB", "Aktivierungston", "b2"], ["Hund bellt", "8,0 s · 690 kB", "Alarm (Abwesend)", "c3"],
      ["Ansage Nacht", "5,5 s · 472 kB", "Scharf geschaltet (Nacht)", "d4"], ["Glocke", "1,2 s · 104 kB", "Nicht genutzt", "e5"]]
      .map(([title, a, b, id]) => ({ tile: { badge: id }, title, subs: [{ t: a }, { t: b }] })),
  },
  codes: {
    sub: "system", query: "", btn: '[data-sys="code-open"]', dlg: "ag-codelist", target: ".ag-codebody", mode: "inner",
    main: null, edit: "Bearbeiten", more: [["trash", "Löschen", "del"]],
    rows: [["Anna", "Benutzer: Anna"], ["Ben", "Benutzer: Ben"], ["Grosseltern", "Ohne Benutzer"], ["Reinigung", "Ohne Benutzer"], ["Nachbarn", "Ohne Benutzer"]]
      .map(([title, sub]) => ({ tile: ["key", "ag-tint-codes"], title, subs: [{ t: sub }] })),
  },
  healthcheck: {
    sub: "system", query: "&hc=sample", btn: '[data-hc="open"]', dlg: "ag-hclist", target: ".ag-hcbody > .ag-card", mode: "outer", count: "5 von 5 Diensten",
    main: ["chartBox", "Protokoll"], edit: "Bearbeiten", more: [["alert", "Fehler senden", "", "warn"], ["check", "Lebenszeichen senden", "", "ok"], ["trash", "Löschen", "del"]],
    rows: [["Better Stack Büro", "err", "Gescheitert · keine Antwort", "15 min", "12:34"], ["Cronitor", "ok", "Lebenszeichen gesendet", "1 h", "12:09"], ["Healthchecks Haus", "ok", "Lebenszeichen gesendet", "5 min", "12:41"],
      ["Uptime Garage", "ok", "Lebenszeichen gesendet", "10 min", "12:38"], ["Webhook Büro", "off", "Noch nichts gesendet", "30 min", ""]]
      .map(([title, st, text, every, last]) => ({ tile: st === "err" ? ["heartPulse", "", true, "ag-oav-danger"] : st === "ok" ? ["heartPulse", "ag-tint-confirm"] : ["heartPulse", "", false], title, subs: [{ t: text, cls: st === "err" ? "err" : "" }, { t: `Alle ${every}${last ? ` · zuletzt ${last}` : ""}` }] })),
  },
  gruppen: {
    sub: "notify", query: "&groups=sample", btn: '[data-grp="open"]', dlg: "ag-grouplist", target: ".ag-grpbody > .ag-card", mode: "outer",
    main: ["chartBox", "Verlauf"], edit: "Bearbeiten", more: [["check", "Empfang prüfen", "", "ok"], ["trash", "Löschen", "del"]],
    rows: [
      { tile: ["homeAssistant", "ag-tint-neutral"], title: "alle_handys", subs: [{ t: "Home Assistant · 3 Handys" }, { icon: "signal", t: "Empfangsprüfung aus" }] },
      { tile: ["peopleGroup", "ag-tint-groups"], title: "Familie", subs: [{ t: "2 Handys" }, { dot: "ok", t: "2 bestätigt" }] },
      { tile: ["peopleGroup", "ag-tint-groups"], title: "Gäste", subs: [{ t: "1 Handy" }, { icon: "signal", t: "Empfangsprüfung aus" }] },
      { tile: ["peopleGroup", "ag-tint-groups"], title: "Wartung", subs: [{ t: "1 Handy" }, { icon: "signal", t: "Empfangsprüfung aus" }], tags: [["warn", "Nicht verwendet"]] },
    ],
  },
  backups: {
    sub: "system", query: "", btn: '[data-sys="bk-open"]', dlg: "ag-bklist", target: ".ag-bkbody", mode: "inner", seed: true,
    main: ["restore", "Wiederherstellen"], edit: null, more: [["arrowLine", "Herunterladen"], ["trash", "Löschen", "del"]],
    rows: [["Automatisches Backup", "05.12.2026, 23:54", "1,2 MB · Haus", 1], ["Vor dem Umbau", "03.12.2026, 04:42", "1,2 MB · Haus", 0], ["Ohne Namen", "01.12.2026, 07:06", "980 kB · Haus", 0],
      ["Automatisches Backup", "28.11.2026, 23:54", "1,2 MB · Haus", 1], ["Neue Sirene", "26.11.2026, 23:54", "1,3 MB · Haus, Garage", 0], ["Ferien 2026", "22.11.2026, 04:42", "860 kB · Haus", 0]]
      .map(([title, a, b, auto]) => ({ tile: auto ? ["history", "", false] : ["archive", "ag-tint-backup"], title, dimTitle: auto || title === "Ohne Namen", subs: [{ t: a }, { t: b }] })),
  },
};

const LIB = `
  const { ic, esc } = window.__mk;
  const tile = (t) => !t ? '' : t.badge ? '<span class="mk-tile" style="display:grid;place-items:center;width:40px;height:40px">' + window.__mkBadge(t.badge) + '</span>'
    : '<span class="ag-oav ' + (t[1] ? 'ag-tint ' + t[1] + ' ' : '') + (t[2] === false ? '' : 'on ') + (t[3] ? t[3] + ' ' : '') + 'mk-tile">' + ic(t[0], 20) + '</span>';
  const sub = (s) => '<small class="' + (s.cls || '') + '">' + (s.dot ? '<span class="mk-dot ' + s.dot + '"></span>' : '') + (s.icon ? ic(s.icon, 13) : '') + '<span style="overflow:hidden;text-overflow:ellipsis">' + esc(s.t) + '</span></small>';
  const tx = (o) => '<div class="mk-tx"><b' + (o.dimTitle ? ' style="font-weight:400;color:var(--ag-text2)"' : '') + '>' + esc(o.title) + '</b>' + (o.subs || []).map(sub).join('')
    + (o.tags?.length ? '<div class="mk-tags">' + o.tags.map(([c, t]) => '<span class="ag-tag ' + c + '">' + ic('alert', 12) + esc(t) + '</span>').join('') + '</div>' : '') + '</div>';
  const tog = (o) => o.toggle !== undefined ? '<button class="ag-toggle ' + (o.toggle ? 'on' : '') + '" role="switch" aria-checked="' + o.toggle + '"></button>' : '';
  const pill = (icon, label, cls = '') => '<button class="mk-pill ' + cls + '">' + ic(icon, 16) + (label ? '<span>' + esc(label) + '</span>' : '') + '</button>';
  const DOTS = '<svg class="ag-ic" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16 12a2 2 0 1 1 4 0 2 2 0 0 1-4 0m-6 0a2 2 0 1 1 4 0 2 2 0 0 1-4 0m-6 0a2 2 0 1 1 4 0 2 2 0 0 1-4 0"/></svg>';
  window.__mkDots = DOTS;
  window.__mkRows = {
    // D: Hauptaktion, Bearbeiten und Mehr als beschriftete Knöpfe unter dem Text; ist nur noch "Löschen" übrig, steht der Papierkorb direkt da
    d: (L, o, i) => '<div class="mk-row mk-d" data-i="' + i + '"><div class="mk-top">' + tile(o.tile) + tog(o) + tx(o) + '</div><div class="mk-bar">'
      + (L.main ? pill(L.main[0], L.main[1], 'main') : '') + (L.edit ? pill('pencil', L.edit) : '')
      + (L.more.length > 1 ? '<button class="mk-pill" data-more>' + DOTS + '<span>Mehr</span></button>' : L.more.map(([ic2, lab, cls]) => L.main && L.edit ? pill(ic2, '', 'icon ' + (cls || '')) : pill(ic2, lab, cls || '')).join('')) + '</div></div>',
    // E: Hauptaktion rund, die Zeile öffnet "Bearbeiten" (Stift statt Pfeil am Ende), Seltenes steht im Formular
    e: (L, o, i) => '<div class="mk-row" data-i="' + i + '">' + tile(o.tile) + tog(o) + tx(o) + (L.main ? '<button class="mk-rb main" aria-label="' + esc(L.main[1]) + '">' + ic(L.main[0], 20) + '</button>' : '')
      + '<span class="ag-cbtn">' + ic(L.edit ? 'pencil' : 'chevRight', L.edit ? 13 : 16) + '</span></div>',
    // F: Hauptaktion rund und ein runder Knopf "…" mit allen übrigen Aktionen (Bearbeiten zuerst)
    f: (L, o, i) => '<div class="mk-row" data-i="' + i + '">' + tile(o.tile) + tog(o) + tx(o) + (L.main ? '<button class="mk-rb main" aria-label="' + esc(L.main[1]) + '">' + ic(L.main[0], 20) + '</button>' : '')
      + '<button class="mk-rb" data-more aria-label="Optionen">' + DOTS + '</button></div>',
  };
  window.__mkMenu = (anchor, items) => {
    const k = anchor.getBoundingClientRect();
    const m = document.createElement('div'); m.className = 'mk-menu';
    m.innerHTML = items.map(([i2, lab, cls, icls]) => '<button class="' + (cls || '') + '"><span class="' + (icls || '') + '" style="display:inline-flex">' + ic(i2, 20) + '</span>' + esc(lab) + '</button>').join('');
    anchor.getRootNode().getElementById?.('mk-host')?.appendChild(m) || anchor.closest('dialog').appendChild(m);
    const h = items.length * 50 + 2;
    const below = k.bottom + 6 + h < window.innerHeight - 8;
    m.style.top = (below ? k.bottom + 6 : k.top - 6 - h) + 'px';
    m.style.left = Math.max(12, Math.min(window.innerWidth - 262, k.right - 250)) + 'px';
    anchor.classList.add('on');
    return 1;
  };
  return 1;`;

async function prepare(L) {
  const s = await open(browser, { mobile: true, theme: "dark", tab: "config", query: L.query });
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
  await s.ev(LIB);
  return s;
}

async function paint(s, L, v) {
  await s.ev(`let st = r.getElementById('mk-style'); if (!st) { st = document.createElement('style'); st.id = 'mk-style'; r.appendChild(st); } st.textContent = ${JSON.stringify(CSS)};
    const L = ${JSON.stringify(L)};
    const html = (L.seed ? '<div class="ag-t2 ag-small" style="margin:10px 4px 6px">6 von 10 Backups · 15 von 15 automatisch</div>' : '') + '<div class="ag-card mk-list">' + L.rows.map((o, i) => window.__mkRows[${JSON.stringify(v)}](L, (L.tileless || []).includes(${JSON.stringify(v)}) ? { ...o, tile: null } : o, i)).join('') + '</div>';
    const el = r.querySelector('#' + L.dlg + ' ' + L.target);
    if (L.mode === 'inner') el.innerHTML = html; else el.outerHTML = html;
    if (L.count) for (const n of r.querySelectorAll('#' + L.dlg + ' .ag-hcrow *')) if (n.children.length === 0 && /Dienste/.test(n.textContent)) n.textContent = L.count;
    r.querySelector('#' + L.dlg + ' .ag-dlg-body').scrollTop = 0;
    return 1;`);
}

const files = { d: [], e: [], f: [] };
for (const v of ["d", "e", "f"]) {
  for (const [name, L] of Object.entries(LISTS)) {
    const s = await prepare(L);
    await paint(s, L, v);
    await s.page.waitForTimeout(300);
    if (v === "d") console.log("  Leiste passt:", await s.ev("return [...r.querySelectorAll('.mk-bar')].every((b) => b.scrollWidth <= b.clientWidth + 1 && b.lastElementChild.getBoundingClientRect().right <= b.closest('.mk-row').getBoundingClientRect().right - 8)"));
    const file = `${v}-${name}-handy.png`;
    await s.page.screenshot({ path: join(out, file) });
    files[v].push(file);
    console.log(file);
    // Zusatzbild an den HealthCheck-Diensten: das Menü "Mehr"/"…" (D, F) und das Formular mit "Löschen" unten (E)
    if (name === "healthcheck" && v !== "e") {
      const items = v === "f" ? [["pencil", "Bearbeiten"], ...L.more] : L.more;
      await s.ev(`const a = r.querySelector('#${L.dlg} .mk-row[data-i="0"] [data-more]'); a.closest('.mk-row').classList.add('mk-on'); return window.__mkMenu(a, ${JSON.stringify(items)});`);
      await s.page.waitForTimeout(250);
      await s.page.screenshot({ path: join(out, `${v}-healthcheck-menue-handy.png`) });
      console.log(`${v}-healthcheck-menue-handy.png`);
    }
    if (name === "healthcheck" && v === "e") {
      await s.ev("r.host.healthcheck.openForm(r.host.healthcheck.list?.()[0]?.id || (window.__hcFirst = null)); return 1").catch(() => 0);
      if (!(await s.ev("return !!r.getElementById('ag-hcform')?.open"))) {
        await s.ev("const id = (r.host.healthcheck.items || r.host.healthcheck.data?.items || [])[0]?.id; r.host.healthcheck.openForm(id); return 1").catch(() => 0);
      }
      await s.waitFor("return !!r.getElementById('ag-hcform')?.open && !!r.querySelector('#ag-hcform .ag-dlg-err')");
      await s.ev(`const { ic, esc, chapter } = window.__mk; const f = r.querySelector('#ag-hcform .ag-dlg-err');
        f.insertAdjacentHTML('beforebegin', chapter('Dienst entfernen', '<div class="ag-card ag-setlist"><div class="ag-setrow"><span class="ag-oav ag-oav-danger">' + ic('trash', 20) + '</span><div class="ag-settx"><b>Dienst löschen</b><small>Entfernt den Dienst und sein Protokoll. Das lässt sich nicht rückgängig machen.</small></div><div class="ag-btnrow"><button class="ag-btn ag-btn-danger-text" type="button">' + ic('trash', 18) + 'Löschen</button></div></div></div>', '', 'ag-chap-danger'));
        const b = r.querySelector('#ag-hcform .ag-dlg-body') || r.querySelector('#ag-hcform form'); b.scrollTop = b.scrollHeight; return 1`);
      await s.page.waitForTimeout(300);
      await s.page.screenshot({ path: join(out, "e-healthcheck-formular-handy.png") });
      console.log("e-healthcheck-formular-handy.png");
    }
    await s.ctx.close();
  }
}
await browser.close();
server.close?.();
process.exit(0);
