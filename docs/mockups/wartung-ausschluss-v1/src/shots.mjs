// Mockups (kein Test): Sensoren von einer Wartungsmeldung ausschliessen (Ansatz des Nutzers, 2026-12-05).
// Die Vorschläge werden in das echte Panel des Nachbaus gezeichnet (echte Stile und Symbole), nur erfundene Daten.
// Aufruf im Verzeichnis tests/panel: node ../../docs/mockups/wartung-ausschluss-v1/src/shots.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open, PORT } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = await startServer(PORT);
const browser = await launch();

// Erfundene Sensoren: Name, Bereich, Symbol, Art, Batterie
const SENSORS = [
  ["Fenster Bad", "Bad", "window", "Fenster", 61], ["Bewegung Flur", "Flur", "motion", "Bewegung", 88], ["Haustür", "Flur", "door", "Tür", 74],
  ["Rauchmelder Flur", "Flur", "smoke", "Rauch", 92], ["Bewegung Garage", "Garage", "motion", "Bewegung", 12], ["Garagentor", "Garage", "garage", "Garagentor", 45],
  ["Fenster Küche", "Küche", "window", "Fenster", 80], ["Wassermelder Keller", "Keller", "water", "Wasser", 17], ["Terrassentür", "Wohnzimmer", "door", "Tür", 66],
];
const EXCLUDED = ["Bewegung Garage", "Wassermelder Keller", "Garagentor"];

// Läuft im Panel: `M` sind die Bausteine aus common.js (ic, iconTitle, searchField), `r` der Shadow-Root
const inPage = (body) => `const u=performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('common.js'));
  return import(u).then((M) => { const { ic, esc } = M; const A = arg; ${body} });`;

const STYLE = `
  .mk-exrow { display:flex; align-items:center; gap:12px; flex-wrap:wrap; }
  .mk-exrow .ag-settx { flex:1 1 220px; min-width:0; }
  .mk-count { display:inline-flex; align-items:center; gap:6px; height:24px; padding:0 10px; border-radius:999px; font-size:12.5px; font-weight:500; color:var(--ag-warning-text); background:var(--ag-warning-soft); }
  .mk-list { border:1px solid var(--ag-divider); border-radius:14px; overflow:hidden; margin-top:12px; }
  .mk-row { display:flex; align-items:center; gap:10px; padding:8px 10px; border-bottom:1px solid var(--ag-divider); background:var(--ag-card); }
  .mk-row:last-child { border-bottom:0; }
  .mk-row > span.t { flex:1; min-width:0; } .mk-row b { font-weight:500; display:block; } .mk-row small { display:block; font-size:11.5px; color:var(--ag-text2); }
  .mk-row .ag-iconbtn { flex:none; }
  .mk-bat { flex:none; font-size:12.5px; color:var(--ag-text2); font-variant-numeric:tabular-nums; } .mk-bat.low { color:var(--ag-warning-text); font-weight:500; }
  .mk-head { font-size:12px; font-weight:600; letter-spacing:.02em; color:var(--ag-text2); padding:10px 10px 4px; background:color-mix(in srgb, var(--ag-text2) 6%, var(--ag-card)); border-bottom:1px solid var(--ag-divider); }
  .mk-pill { white-space:nowrap; display:inline-flex; align-items:center; gap:6px; height:26px; padding:0 10px; border-radius:999px; font-size:12.5px; font-weight:500; color:var(--ag-warning-text); background:var(--ag-warning-soft); border:1px solid color-mix(in srgb, var(--ag-warning) 45%, transparent); cursor:pointer; }
  .mk-note { margin-top:10px; font-size:12.5px; color:var(--ag-text2); }
  dialog.mk-dlg::backdrop { background: rgba(0,0,0,.55); }
  dialog.mk-warn h3.ag-ttl .ag-oav { background: var(--ag-warning-soft); color: var(--ag-warning-text); }
`;

// Zeile im Fenster der Meldung: Kapitel "Ausnahmen" mit Zusammenfassung und Knopf (öffnet das zweite Fenster)
const ROW = inPage(`
  const d = r.getElementById('ag-ntkind');
  if (!r.getElementById('mk-style')) { const st = document.createElement('style'); st.id = 'mk-style'; st.textContent = A.style; r.appendChild(st); }
  const names = A.excluded.join(', ');
  const sec = document.createElement('section');
  sec.className = 'ag-chap ag-chap-s mk-ex';
  sec.innerHTML = '<h4 class="ag-sec-t">Ausnahmen</h4><div class="ag-card ag-efcard"><div class="mk-exrow"><div class="ag-settx"><b>Sensoren ausschliessen <span class="mk-count">' + ic('bellOff', 14) + A.excluded.length + ' ausgeschlossen</span></b>'
    + '<small>Für diese Sensoren geht die Meldung "Batterie schwach" nicht hinaus: ' + esc(names) + '. Alarm und Störungsmeldungen bleiben.</small></div>'
    + '<button type="button" class="ag-btn">' + ic('pencil', 18) + 'Ausnahmen bearbeiten</button></div></div>';
  d.querySelector('.ag-ntk-test').before(sec);
  sec.scrollIntoView({ block: 'center' });
  return 1;`);

// Zweites Fenster, Variante A (wie vom Nutzer beschrieben): Liste der ausgeschlossenen Sensoren mit Papierkorb, "Sensoren hinzufügen" öffnet die Auswahl
const LIST_A = inPage(`
  const row = ([name, area, icon, kind, bat]) => '<div class="mk-row"><span class="ag-av">' + ic(icon, 18) + '</span><span class="t"><b>' + esc(name) + '</b><small>' + esc(area + ' · ' + kind) + '</small></span>'
    + '<span class="mk-bat ' + (bat < 20 ? 'low' : '') + '">' + bat + ' %</span><span class="ag-wf-btns"><button type="button" class="ag-iconbtn" aria-label="Entfernen" title="Entfernen">' + ic('trash', 18) + '</button></span></div>';
  const rows = A.sensors.filter((x) => A.excluded.includes(x[0])).map(row).join('');
  const d = document.createElement('dialog');
  d.className = 'ag-dlg ag-wide mk-dlg mk-warn';
  d.innerHTML = '<div class="ag-dlg-body">' + M.iconTitle('bellOff', '', 'Ausnahmen: Batterie schwach') + '<div class="ag-t2">Diese Sensoren bekommen die Meldung "Batterie schwach" nicht. In der Übersicht bleibt ihr Zustand sichtbar.</div>'
    + '<label class="list-search" style="margin-top:12px">' + ic('search', 18) + '<input type="search" placeholder="Suchen" aria-label="Suchen"></label>'
    + '<div class="mk-list">' + rows + '</div>'
    + '<div class="ag-dlg-btns"><button class="ag-btn">Schliessen</button><button class="ag-btn primary">' + ic('plus', 18) + 'Sensoren hinzufügen</button></div></div>';
  r.appendChild(d); d.showModal();
  return 1;`);

// Die Auswahl dazu (derselbe Aufbau wie "Sensoren hinzufügen" unter Konfiguration › Sensoren)
const PICK_A = inPage(`
  const sel = ['Fenster Bad', 'Fenster Küche'];
  let area = null;
  const rows = A.sensors.filter((x) => !A.excluded.includes(x[0])).map(([name, ar, icon, kind, bat]) => {
    const on = sel.includes(name);
    const head = ar !== area ? '<div class="ag-group-label" style="padding:8px 10px 2px">' + esc((area = ar)) + '</div>' : '';
    return head + '<button class="ag-erow ' + (on ? 'on' : '') + '" role="checkbox" aria-checked="' + on + '"><span class="ag-box ' + (on ? 'on' : '') + '">' + (on ? ic('check', 18) : '') + '</span><span class="ag-av">' + ic(icon, 18) + '</span>'
      + '<span style="flex:1;min-width:0"><b style="font-weight:500">' + esc(name) + '</b><small class="ag-t2">' + esc(kind + ' · Batterie ' + bat + ' %') + '</small></span></button>';
  }).join('');
  const chips = ['Alle', 'Türen & Fenster', 'Bewegung', 'Rauch & Wasser'].map((c, i) => '<button class="ag-chip ' + (i === 0 ? 'on' : '') + '">' + c + '</button>').join('');
  const d = document.createElement('dialog');
  d.className = 'ag-dlg ag-wide mk-dlg';
  d.innerHTML = '<div class="ag-dlg-body">' + M.iconTitle('plus', 'on', 'Sensoren ausschliessen') + '<div class="ag-t2">Wähle die Sensoren, für die "Batterie schwach" nicht mehr gemeldet wird.</div>'
    + '<label class="list-search" style="margin-top:12px">' + ic('search', 18) + '<input type="search" placeholder="Suchen" aria-label="Suchen"></label>'
    + '<div class="ag-tools ag-pick-chips">' + chips + '</div><div class="ag-elist ag-pick-list">' + rows + '</div>'
    + '<div class="ag-dlg-btns"><button class="ag-btn">Abbrechen</button><button class="ag-btn primary">' + ic('plus', 18) + '2 ausschliessen</button></div></div>';
  r.appendChild(d); d.showModal();
  return 1;`);

// Zweites Fenster, Variante B: eine einzige Liste aller Sensoren zum Ankreuzen, die ausgeschlossenen stehen oben
const LIST_B = inPage(`
  const row = (on) => ([name, area, icon, kind, bat]) => '<button class="ag-erow ' + (on ? 'on' : '') + '" role="checkbox" aria-checked="' + on + '"><span class="ag-box ' + (on ? 'on' : '') + '">' + (on ? ic('check', 18) : '') + '</span><span class="ag-av">' + ic(icon, 18) + '</span>'
    + '<span style="flex:1;min-width:0"><b style="font-weight:500">' + esc(name) + '</b><small class="ag-t2">' + esc(area + ' · ' + kind) + '</small></span><span class="mk-bat ' + (bat < 20 ? 'low' : '') + '">' + bat + ' %</span></button>';
  const inside = A.sensors.filter((x) => A.excluded.includes(x[0])).map(row(true)).join('');
  const others = A.sensors.filter((x) => !A.excluded.includes(x[0])).map(row(false)).join('');
  const chips = ['Alle', 'Nur ausgeschlossene', 'Türen & Fenster', 'Bewegung'].map((c, i) => '<button class="ag-chip ' + (i === 0 ? 'on' : '') + '">' + c + '</button>').join('');
  const d = document.createElement('dialog');
  d.className = 'ag-dlg ag-wide mk-dlg mk-warn';
  d.innerHTML = '<div class="ag-dlg-body">' + M.iconTitle('bellOff', '', 'Ausnahmen: Batterie schwach') + '<div class="ag-t2">Angekreuzte Sensoren bekommen die Meldung "Batterie schwach" nicht. In der Übersicht bleibt ihr Zustand sichtbar.</div>'
    + '<label class="list-search" style="margin-top:12px">' + ic('search', 18) + '<input type="search" placeholder="Suchen" aria-label="Suchen"></label>'
    + '<div class="ag-tools ag-pick-chips">' + chips + '</div>'
    + '<div class="ag-elist ag-pick-list"><div class="mk-head">Ausgeschlossen (3)</div>' + inside + '<div class="mk-head">Alle anderen Sensoren</div>' + others + '</div>'
    + '<div class="ag-dlg-btns"><button class="ag-btn">Abbrechen</button><button class="ag-btn primary">Übernehmen</button></div></div>';
  r.appendChild(d); d.showModal();
  return 1;`);

// Sensoransicht: orange Pille bei den Marken unter dem Titel
const PILL = inPage(`
  if (!r.getElementById('mk-style')) { const st = document.createElement('style'); st.id = 'mk-style'; st.textContent = A.style; r.appendChild(st); }
  const meta = r.querySelector('#ag-sensor .ag-sv-meta');
  if (!meta) return 0;
  const p = document.createElement('div');
  p.style.cssText = 'margin-top:8px;display:flex;flex-wrap:wrap;gap:6px';
  p.innerHTML = '<button type="button" class="mk-pill" title="Ausnahmen der Meldung öffnen">' + ic('bellOff', 14) + 'Keine Meldung: Batterie schwach</button>';
  meta.after(p);
  return 1;`);

async function shot(s, selector, name) {
  const frame = s.frame || s.page;
  const h = await frame.evaluateHandle((sel) => {
    const r = document.querySelector("alarmageddon-panel").shadowRoot;
    return sel === "last-dialog" ? [...r.querySelectorAll("dialog")].filter((d) => d.open).at(-1) : r.querySelector(sel);
  }, selector);
  await s.page.waitForTimeout(300);
  await h.asElement().screenshot({ path: join(out, `${name}.png`) });
}

for (const mobile of [true, false]) {
  const tag = mobile ? "handy" : "computer";
  const arg = { style: STYLE, sensors: SENSORS, excluded: EXCLUDED };
  const s = await open(browser, { mobile, lang: "de", theme: "dark", tab: "config", context: { deviceScaleFactor: 2 }, ...(mobile ? {} : { size: { width: 1280, height: 900 } }) });
  await s.page.waitForTimeout(500);
  await s.tap('[data-sub="notify"]');
  await s.waitFor("return !!r.querySelector('[data-nt=\"edit\"][data-kind=\"battery_low\"]')");
  await s.tap('[data-nt="edit"][data-kind="battery_low"]');
  await s.waitFor("return r.getElementById('ag-ntkind').open && !!r.querySelector('#ag-ntkind .ag-ntk-test')");
  await s.ev(ROW, arg);
  await shot(s, "#ag-ntkind", `1-meldung-${tag}`);
  await s.ev(LIST_A, arg);
  await shot(s, "last-dialog", `2a-liste-${tag}`);
  await s.ev(PICK_A, arg);
  await shot(s, "last-dialog", `2a-auswahl-${tag}`);
  await s.ev("[...r.querySelectorAll('dialog.mk-dlg')].forEach((d) => d.remove()); return 1");
  await s.ev(LIST_B, arg);
  await shot(s, "last-dialog", `2b-eine-liste-${tag}`);
  await s.page.close();

  // Sensoransicht mit der Pille
  const v = await open(browser, { mobile, lang: "de", theme: "dark", context: { deviceScaleFactor: 2 }, ...(mobile ? {} : { size: { width: 1280, height: 900 } }) });
  await v.page.waitForTimeout(500);
  await v.waitFor(`return !!r.querySelector('[data-act="more"][data-entity="binary_sensor.haustuer"]')`);
  await v.tap('[data-act="more"][data-entity="binary_sensor.haustuer"]');
  await v.waitFor("return r.getElementById('ag-sensor').open && !!r.querySelector('#ag-sensor .ag-sv-meta')", 8000);
  await v.page.waitForTimeout(600);
  await v.ev(PILL, arg);
  const frame = v.frame || v.page;
  const head = await frame.evaluateHandle(() => document.querySelector("alarmageddon-panel").shadowRoot.querySelector("#ag-sensor .ag-sv-ttl").parentElement);
  await v.page.waitForTimeout(300);
  await head.asElement().screenshot({ path: join(out, `3-sensoransicht-${tag}.png`) });
  await v.page.close();
}
await browser.close();
server.close?.();
process.exit(0);
