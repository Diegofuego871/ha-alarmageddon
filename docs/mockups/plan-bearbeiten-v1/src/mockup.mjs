// Mockup "Plan bearbeiten" (v1): baut die Varianten auf dem echten Panel (Klassen, Farben, Fenster) und legt die neuen Teile darauf.
import { startServer } from "../../../../tests/panel/server.mjs";
import { PORT, launch, open } from "../../../../tests/panel/lib.mjs";
const OUT = process.argv[2];
const server = await startServer(PORT);
const browser = await launch();

// Erfundene Sensoren: (Name, Bereich, Art, Zustand)
const SENS = [
  ["Haustür", "Flur", "door", ""], ["Aqara FP400 Wohnzimmer - Einbauschrank", "Wohnzimmer", "motion", ""],
  ["Aqara FP400 Wohnzimmer - Esstisch", "Wohnzimmer", "motion", ""], ["Aqara FP400 Wohnzimmer - Küche", "Wohnzimmer", "motion", ""],
  ["Aqara FP400 Wohnzimmer - Sofa", "Wohnzimmer", "motion", ""], ["Aqara FP400 Wohnzimmer - Treppe", "Wohnzimmer", "motion", ""],
  ["Anwesenheitssensor Dusche - Belegung", "Bad", "motion", ""], ["Fenster Küche", "Küche", "window", "offen"],
  ["Fenster Bad", "Bad", "window", ""], ["Rauchmelder Flur", "Flur", "smoke", ""], ["Terrassentür", "Wohnzimmer", "door", ""],
  ["Wassersensor Waschküche", "Keller", "moisture", ""], ["Garagentor", "Garage", "door", ""], ["Fenster Schlafzimmer links", "Schlafzimmer", "window", ""],
];

const prep = async (mobile) => {
  const s = await open(browser, { mobile, lang: "de", query: "&plan=sample" });
  await s.tap('[data-list-layout="plan"]');
  await s.waitFor("return !!r.querySelector('.ag-pl-stage .ag-pl-img')");
  await s.tap('[data-pv="edit"]');
  await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-stage')");
  await s.tap('#ag-planedit [data-pe="tray-filter"][data-v="all"]');
  await new Promise((r) => setTimeout(r, 500));
  return s;
};

// Die Seitenleiste als Vorlage: eine echte Zeile je Art, damit Symbole und Stil stimmen
const GRAB = `
  const d = r.getElementById('ag-planedit');
  const rows = [...d.querySelectorAll('.ag-pl-trayrows .ag-pl-row')];
  const byClass = {};
  for (const row of rows) byClass[row.querySelector('.ag-av').innerHTML.length] = row.querySelector('.ag-av').innerHTML;
  const icons = {};
  for (const row of rows) { const t = row.querySelector('.tx b').title; icons[t] = row.querySelector('.ag-av').innerHTML; }
  return { icons, any: rows[0]?.querySelector('.ag-av').innerHTML || '' };
`;

const CSS = `
 .mk * { box-sizing: border-box; }
 .mk-wrap { display: grid; gap: 12px; }
 .mk-vp { position: relative; border-radius: 14px; background: color-mix(in srgb, var(--ag-text2) 9%, var(--ag-card, #fff)); border: 1px solid var(--ag-divider); display: grid; place-items: center; overflow: hidden; }
 .mk-vp .ag-pl-stage { width: auto !important; height: 94%; max-width: 96%; }
 .mk-zoom { position: absolute; right: 12px; bottom: 12px; display: flex; align-items: center; gap: 4px; background: var(--ag-card, #fff); border: 1px solid var(--ag-divider); border-radius: 999px; padding: 4px; box-shadow: 0 2px 10px rgba(0,0,0,.12); }
 .mk-zoom .ag-iconbtn { width: 34px; height: 34px; }
 .mk-zoom b { min-width: 52px; text-align: center; font-size: .85em; }
 .mk-hint { position: absolute; left: 12px; bottom: 12px; font-size: .78em; color: var(--ag-text2); background: var(--ag-card, #fff); border: 1px solid var(--ag-divider); border-radius: 999px; padding: 6px 12px; }
 .mk-rail { display: flex; flex-direction: column; gap: 6px; padding: 6px; border: 1px solid var(--ag-divider); border-radius: 16px; align-self: start; }
 .mk-rail .ag-iconbtn { width: 44px; height: 44px; border-radius: 12px; }
 .mk-rail .ag-iconbtn.on { background: var(--ag-primary-soft); color: var(--ag-primary); }
 .mk-rail hr { border: 0; border-top: 1px solid var(--ag-divider); margin: 2px 6px; width: 70%; }
 .mk-grip { width: 6px; border-radius: 3px; background: var(--ag-divider); cursor: col-resize; align-self: stretch; position: relative; }
 .mk-grip::after { content: ""; position: absolute; left: -3px; right: -3px; top: 50%; height: 56px; transform: translateY(-50%); border-radius: 4px; background: var(--ag-text3); opacity: .5; }
 .mk-side { display: flex; flex-direction: column; gap: 10px; min-height: 0; }
 .mk-side .rows { display: flex; flex-direction: column; overflow: auto; border: 1px solid var(--ag-divider); border-radius: 14px; padding: 2px 10px; min-height: 0; }
 .mk-row { display: flex; align-items: center; gap: 12px; padding: 9px 0; border-bottom: 1px solid var(--ag-divider); }
 .mk-row:last-child { border-bottom: 0; }
 .mk-row .tx { display: flex; flex-direction: column; min-width: 0; flex: 1; }
 .mk-row .tx b { font-weight: 600; line-height: 1.25; }
 .mk-row .tx small { color: var(--ag-text2); }
 .mk-row .st { font-size: .78em; padding: 2px 8px; border-radius: 999px; background: var(--ag-primary-soft); color: var(--ag-primary); white-space: nowrap; }
 .mk-row .st.warn { background: color-mix(in srgb, var(--ag-warning, #f59e0b) 18%, transparent); color: var(--ag-warning, #b45309); }
 .mk-row .st.ok { background: color-mix(in srgb, var(--ag-success, #16a34a) 15%, transparent); color: var(--ag-success, #15803d); }
 .mk-row .ag-av { flex: none; }
 .mk-drawer { border: 1px solid var(--ag-divider); border-radius: 16px; padding: 12px; display: flex; flex-direction: column; gap: 10px; }
 .mk-cards { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; overflow: auto; }
 .mk-card { display: flex; gap: 10px; align-items: flex-start; border: 1px solid var(--ag-divider); border-radius: 12px; padding: 10px; }
 .mk-card .tx b { display: block; font-weight: 600; line-height: 1.25; }
 .mk-card .tx small { color: var(--ag-text2); }
 .mk-float { position: absolute; right: 14px; top: 14px; bottom: 14px; width: 390px; background: var(--ag-card, #fff); border: 1px solid var(--ag-divider); border-radius: 16px; box-shadow: 0 10px 40px rgba(0,0,0,.25); display: flex; flex-direction: column; overflow: hidden; }
 .mk-float .head { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-bottom: 1px solid var(--ag-divider); cursor: grab; background: color-mix(in srgb, var(--ag-text2) 6%, transparent); }
 .mk-float .body { padding: 12px; display: flex; flex-direction: column; gap: 10px; min-height: 0; flex: 1; }
 .mk-float .corner { position: absolute; right: 2px; bottom: 2px; width: 18px; height: 18px; border-right: 3px solid var(--ag-text3); border-bottom: 3px solid var(--ag-text3); border-radius: 0 0 8px 0; opacity: .6; }
 .mk-sheet { position: absolute; left: 0; right: 0; bottom: 0; background: var(--ag-card, #fff); border-radius: 20px 20px 0 0; border-top: 1px solid var(--ag-divider); box-shadow: 0 -8px 30px rgba(0,0,0,.22); display: flex; flex-direction: column; padding: 8px 14px 0; }
 .mk-sheet .handle { width: 44px; height: 5px; border-radius: 3px; background: var(--ag-text3); opacity: .6; margin: 0 auto 8px; }
 .mk-fieldrow { display: grid; grid-template-columns: 110px minmax(0, 1fr) 64px; align-items: center; gap: 10px; padding: 8px 0; }
 .mk-fieldrow input[type=range] { width: 100%; accent-color: var(--ag-primary); }
 .mk-fieldrow .val { text-align: right; font-variant-numeric: tabular-nums; color: var(--ag-text2); }
 .mk-handles { position: absolute; inset: 0; pointer-events: none; }
 .mk-handles i { position: absolute; width: 14px; height: 14px; border-radius: 50%; background: var(--ag-primary); border: 2px solid #fff; box-shadow: 0 1px 4px rgba(0,0,0,.4); }
 .mk-frame { position: absolute; border: 2px dashed var(--ag-primary); }
 .mk-tag { position: absolute; top: 8px; left: 8px; z-index: 3; font-size: .75em; font-weight: 600; color: #fff; background: #6b7280; border-radius: 999px; padding: 3px 10px; }
 .mk-tag.ist { background: #b91c1c; } .mk-tag.rec { background: #15803d; }
`;

const common = (s) => s.ev(`
  const d = r.getElementById('ag-planedit');
  if (!d.querySelector('style[data-mk]')) { const st = document.createElement('style'); st.dataset.mk = '1'; st.textContent = ${JSON.stringify(CSS)}; d.prepend(st); }
  return 1;`);

// Neuer Inhalt des Fensters: Titel und Fusszeile bleiben die echten
const mount = (s, html, { tall = true } = {}) => s.ev(`
  const d = r.getElementById('ag-planedit');
  const ed = d.querySelector('.ag-pl-ed');
  d.querySelectorAll(':scope > .mk-tag').forEach((e) => e.remove());
  if (!ed.dataset.orig) { ed.dataset.orig = '1'; window.__mkTitle = ed.querySelector('.ag-ttl, h3, .ag-dlgtitle')?.outerHTML; }
  const stage = (ed.querySelector('.ag-pl-stage') || window.__mkStage);
  if (stage && !window.__mkStage) window.__mkStage = stage.cloneNode(true);
  const clone = window.__mkStage.cloneNode(true);
  clone.style.aspectRatio = '${tall ? "1000 / 1100" : "1000 / 688"}';
  const tools = window.__mkTools ||= ed.querySelector('.ag-pl-tools')?.outerHTML;
  const floors = window.__mkFloors ||= ed.querySelector('.ag-pl-floors')?.outerHTML;
  const foot = window.__mkFoot ||= ed.querySelector('.ag-pl-foot')?.outerHTML;
  const titleEl = window.__mkTitleEl ||= ed.firstElementChild.outerHTML;
  const sub = window.__mkSub ||= ed.querySelector('.ag-pl-sub')?.outerHTML;
  const html = ${JSON.stringify(html)}.replace('%STAGE%', '<div data-mk-stage></div>').replace('%TOOLS%', tools).replace('%FLOORS%', floors);
  ed.innerHTML = titleEl + sub + '<div class="mk">' + html + '</div>' + foot;
  const slot = ed.querySelector('[data-mk-stage]'); if (slot) slot.replaceWith(clone);
  return 1;`);

const rowHtml = (name, area, state, icon, { card = false, check = null } = {}) => {
  const st = state ? `<span class="st ${state === "offen" ? "warn" : "ok"}">${state}</span>` : "";
  const box = check === null ? "" : `<span class="ag-box ${check ? "on" : ""}" style="width:24px;height:24px;flex:none">${check ? "✓" : ""}</span>`;
  return card
    ? `<div class="mk-card">${box}<span class="ag-av">${icon}</span><span class="tx"><b>${name}</b><small>${area}</small></span></div>`
    : `<div class="mk-row">${box}<span class="ag-av">${icon}</span><span class="tx"><b>${name}</b><small>${area}</small></span>${st}</div>`;
};

const iconFor = (icons, kind) => {
  const map = { door: "Haustür", window: "Fenster Küche", motion: "Bewegung Flur", smoke: "Rauchmelder Flur", moisture: "Wassersensor" };
  const key = Object.keys(icons).find((k) => k.toLowerCase().includes((map[kind] || "").split(" ")[0].toLowerCase())) || Object.keys(icons)[0];
  return icons[key];
};

const search = (ph) => `<label class="list-search"><svg class="ag-ic" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M9.5,3A6.5,6.5 0 0,1 16,9.5C16,11.11 15.41,12.59 14.44,13.73L14.71,14H15.5L20.5,19L19,20.5L14,15.5V14.71L13.73,14.44C12.59,15.41 11.11,16 9.5,16A6.5,6.5 0 0,1 3,9.5A6.5,6.5 0 0,1 9.5,3M9.5,5C7,5 5,7 5,9.5C5,12 7,14 9.5,14C12,14 14,12 14,9.5C14,7 12,5 9.5,5Z"></path></svg><input type="search" placeholder="${ph}" aria-label="${ph}" autocomplete="off"></label>`;
const chips = (list, on = 0) => `<div class="ag-pl-btns" style="flex-wrap:wrap">${list.map((l, i) => `<button class="ag-chip ${i === on ? "on" : ""}">${l}</button>`).join("")}</div>`;
const tabs = (list, on = 0) => `<div class="ag-seg small" role="tablist">${list.map((l, i) => `<button role="tab" class="${i === on ? "on" : ""}" aria-selected="${i === on}">${l}</button>`).join("")}</div>`;
const ibtn = (svg, on = false, label = "") => `<button class="ag-iconbtn ${on ? "on" : ""}" aria-label="${label}" title="${label}">${svg}</button>`;
const tag = (t, cls) => `<span class="mk-tag ${cls}">${t}</span>`;

// Symbole aus dem echten Panel holen (Werkzeuge, Zoom, Raum)
const icons = (s) => s.ev(`
  const out = {};
  const d = r.getElementById('ag-planedit');
  const tb = [...d.querySelectorAll('.ag-pl-tools button svg')].map((e) => e.outerHTML);
  out.select = tb[0]; out.sensor = tb[1]; out.rect = tb[2]; out.poly = tb[3];
  out.undo = d.querySelector('[data-pe=undo] svg')?.outerHTML; out.layers = d.querySelector('.ag-pl-floors .ag-oav svg')?.outerHTML;
  out.plus = d.querySelector('[data-pe=floor-add] svg')?.outerHTML;
  return out;`);

const shot = async (s, file) => { await new Promise((r) => setTimeout(r, 400)); await s.page.screenshot({ path: `${OUT}/${file}` }); console.log("ok", file); };

// ===================================== Computer =====================================
{
  const s = await prep(false);
  const ic = await icons(s);
  const { icons: IC } = await s.ev(GRAB);
  const ico = (k) => iconFor(IC, k);
  const rows = SENS.map(([n, a, k, st]) => rowHtml(n, a, st, ico(k)));
  const pills = ["Alle 14", "Türen 3", "Fenster 3", "Bewegung 6", "Rauch/Wasser 2"];
  await common(s);

  // 0 Ist: hoher Plan, Sensorbox schmal (Zustand heute, Plan im Hochformat)
  await s.ev(`const d=r.getElementById('ag-planedit'); d.querySelector('.ag-pl-stage').style.aspectRatio='1000 / 1100'; d.scrollTop=0; return 1`);
  await s.ev(`const t=document.createElement('span'); t.className='mk-tag ist'; t.textContent='Heute (Plan im Hochformat)'; r.getElementById('ag-planedit').prepend(t); return 1`);
  await s.ev(`const t=r.querySelector('#ag-planedit .mk-tag'); t.style.cssText='position:absolute;top:10px;left:50%;transform:translateX(-50%);z-index:5'; return 1`);
  await shot(s, "0-heute-desktop.png");

  // A Arbeitsplatz (Empfehlung): Werkzeugleiste links, Plan passt in die Höhe, Zoom, ziehbarer Trenner, Seitenleiste mit Reitern, Suche und Pillen
  const rail = `<div class="mk-rail">${ibtn(ic.select, true, "Verschieben")}${ibtn(ic.sensor, false, "Sensor")}${ibtn(ic.rect, false, "Rechteck")}${ibtn(ic.poly, false, "Vieleck")}<hr>${ibtn(ic.undo, false, "Rückgängig")}</div>`;
  const zoomBar = `<div class="mk-zoom">${ibtn("−")}<b>Einpassen</b>${ibtn("+")}${ibtn("⤢", false, "Einpassen")}</div><div class="mk-hint">Mausrad: Zoom · Leertaste + Ziehen: Verschieben</div>`;
  const side = `<div class="mk-side">${tabs(["Sensoren", "Räume 4", "Bild"], 0)}${search("Sensor suchen")}${chips(pills, 0)}<div class="rows" style="max-height:440px">${rows.join("")}</div></div>`;
  await mount(s, `${tag("A · Arbeitsplatz (Empfehlung)", "rec")}%FLOORS%<div class="mk-wrap" style="grid-template-columns:60px minmax(0,1fr) 8px 420px;height:590px;margin-top:10px">${rail}<div class="mk-vp">%STAGE%${zoomBar}</div><div class="mk-grip" title="Ziehen: Breite der Seitenleiste"></div>${side}</div>`);
  await s.ev(`const t=r.querySelector('#ag-planedit .mk-tag'); t.style.cssText='position:static;display:inline-block;margin:0 0 6px'; return 1`);
  await shot(s, "A-arbeitsplatz-desktop.png");

  // B Ablage unten: Plan über die ganze Breite, Sensoren als Karten in einem breiten Fach darunter
  const cards = SENS.map(([n, a, k, st]) => rowHtml(n, a, st, ico(k), { card: true }));
  await mount(s, `${tag("B · Ablage unten", "")}<div style="display:flex;gap:10px;align-items:center;margin:6px 0">%TOOLS%<span class="ag-grow" style="flex:1"></span>${ibtn(ic.undo, false, "Rückgängig")}</div>%FLOORS%
    <div class="mk-vp" style="height:300px;margin-top:8px">%STAGE%${zoomBar}</div>
    <div class="mk-drawer" style="margin-top:10px"><div style="display:flex;gap:12px;align-items:center">${tabs(["Sensoren", "Räume 4", "Bild"], 0)}<div style="flex:1;max-width:340px">${search("Sensor suchen")}</div>${chips(pills.slice(0, 4), 0)}</div><div class="mk-cards" style="max-height:230px">${cards.join("")}</div></div>`, { tall: true });
  await s.ev(`const t=r.querySelector('#ag-planedit .mk-tag'); t.style.cssText='position:static;display:inline-block;margin:0'; return 1`);
  await shot(s, "B-ablage-unten-desktop.png");

  // C Schwebende Ablage: Plan füllt das Fenster, die Ablage schwebt, lässt sich verschieben, in der Grösse ziehen und einklappen
  await mount(s, `${tag("C · Schwebende Ablage", "")}<div style="display:flex;gap:10px;align-items:center;margin:6px 0">%TOOLS%<span style="flex:1"></span>${ibtn(ic.undo, false, "Rückgängig")}</div>%FLOORS%
    <div class="mk-vp" style="height:520px;margin-top:8px;position:relative">%STAGE%${zoomBar}
      <div class="mk-float"><div class="head"><b style="flex:1">Sensoren</b><span class="ag-t2 ag-small">ziehen zum Verschieben</span>${ibtn("–", false, "Einklappen")}</div>
        <div class="body">${tabs(["Sensoren", "Räume 4", "Bild"], 0)}${search("Sensor suchen")}${chips(pills.slice(0, 4), 0)}<div class="rows mk-side" style="overflow:auto"><div class="rows" style="display:flex;flex-direction:column;overflow:auto;border:1px solid var(--ag-divider);border-radius:14px;padding:2px 10px">${rows.join("")}</div></div></div><div class="corner"></div></div></div>`);
  await s.ev(`const t=r.querySelector('#ag-planedit .mk-tag'); t.style.cssText='position:static;display:inline-block;margin:0'; return 1`);
  await shot(s, "C-schwebend-desktop.png");

  // D Bild ausrichten (Reiter "Bild" der Variante A): stufenlos verschieben, zoomen, drehen, Plan bleibt in der Fläche
  const fields = ["Verschieben X|-18", "Verschieben Y|12", "Zoom|112", "Drehen|3,5"].map((x) => {
    const [l, v] = x.split("|");
    const unit = l === "Zoom" ? " %" : l === "Drehen" ? " °" : " ‰";
    const pos = l === "Zoom" ? 62 : l === "Drehen" ? 52 : l === "Verschieben X" ? 42 : 56;
    return `<div class="mk-fieldrow"><span>${l}</span><input type="range" min="0" max="100" value="${pos}"><span class="val">${v}${unit}</span></div>`;
  }).join("");
  const imgSide = `<div class="mk-side">${tabs(["Sensoren", "Räume 4", "Bild"], 2)}
    <div class="ag-card" style="padding:12px 14px"><b>Planbild ausrichten</b><div class="ag-t2 ag-small" style="margin:2px 0 6px">Verschiebt nur das Bild. Sensoren und Räume bleiben, wo sie sind.</div>${fields}
      <div class="ag-pl-btns" style="margin-top:6px"><button class="ag-btn">Zurücksetzen</button><button class="ag-btn">Bild drehen 90°</button></div></div>
    <div class="ag-t2 ag-small">Tipp: Die Ecke des Rahmens ziehen = zoomen, den grünen Punkt ziehen = drehen, den Rahmen ziehen = verschieben. Pfeiltasten verschieben, Umschalt + Pfeil in kleinen Schritten.</div></div>`;
  const frame = `<div class="mk-handles"><div class="mk-frame" style="left:20%;top:9%;right:20%;bottom:7%"></div><i style="left:calc(20% - 7px);top:calc(9% - 7px)"></i><i style="right:calc(20% - 7px);top:calc(9% - 7px)"></i><i style="left:calc(20% - 7px);bottom:calc(7% - 7px)"></i><i style="right:calc(20% - 7px);bottom:calc(7% - 7px)"></i><i style="left:calc(50% - 7px);top:calc(9% - 34px);background:#16a34a"></i></div>`;
  await mount(s, `${tag("D · Bild ausrichten (Reiter “Bild”)", "rec")}%FLOORS%<div class="mk-wrap" style="grid-template-columns:60px minmax(0,1fr) 8px 420px;height:590px;margin-top:10px">${rail}<div class="mk-vp">%STAGE%${frame}${zoomBar}</div><div class="mk-grip"></div>${imgSide}</div>`);
  await s.ev(`const t=r.querySelector('#ag-planedit .mk-tag'); t.style.cssText='position:static;display:inline-block;margin:0 0 6px'; return 1`);
  await shot(s, "D-bild-ausrichten-desktop.png");
  await s.page.context().close();
}

// ===================================== Handy =====================================
{
  const s = await prep(true);
  const ic = await icons(s);
  const { icons: IC } = await s.ev(GRAB);
  const ico = (k) => iconFor(IC, k);
  const rows = SENS.map(([n, a, k, st]) => rowHtml(n, a, st, ico(k)));
  const pills = ["Alle 14", "Türen 3", "Fenster 3", "Bewegung 6", "Rauch/Wasser 2"];
  await common(s);
  const zoomBar = `<div class="mk-zoom">${ibtn("−")}<b>100 %</b>${ibtn("+")}${ibtn("⤢", false, "Einpassen")}</div>`;
  const bar = `<div style="display:flex;gap:6px;align-items:center;margin:6px 0;overflow:auto">${ibtn(ic.select, true)}${ibtn(ic.sensor)}${ibtn(ic.rect)}${ibtn(ic.poly)}<span style="flex:1"></span>${ibtn(ic.undo)}</div>`;
  // Heute
  await s.ev(`const t=document.createElement('span'); t.className='mk-tag ist'; t.textContent='Heute'; t.style.cssText='position:absolute;top:8px;right:60px;z-index:5'; r.getElementById('ag-planedit').prepend(t); return 1`);
  await shot(s, "0-heute-handy.png");
  // A Handy: Plan in fester Höhe mit Zoom, Ablage als Blatt von unten (Griff, Reiter, Suche, Pillen, Zeilen)
  await mount(s, `${tag("A · Handy", "rec")}<div style="position:relative;height:560px">${bar}<div class="mk-vp" style="height:230px;position:relative">%STAGE%${zoomBar}</div>
     <div class="mk-sheet" style="height:300px;position:absolute"><div class="handle"></div>${tabs(["Sensoren", "Räume 4", "Bild"], 0)}<div style="height:8px"></div>${search("Sensor suchen")}<div style="height:6px"></div>${chips(pills.slice(0, 4), 0)}<div class="rows" style="margin-top:8px;overflow:auto;border:1px solid var(--ag-divider);border-radius:14px 14px 0 0;padding:2px 10px;flex:1 1 0;min-height:0;border-bottom:0">${rows.join("")}</div></div></div>`);
  await s.ev(`const t=r.querySelector('#ag-planedit .mk-tag'); t.style.cssText='position:static;display:inline-block;margin:0'; return 1`);
  await shot(s, "A-arbeitsplatz-handy.png");

  // E Raum bearbeiten mit Suche und Pillen (alle Sensoren, nicht nur die auf dem Stockwerk gesetzten)
  const roomRows = SENS.map(([n, a, k, st], i) => rowHtml(n, a + (i < 6 ? " · hier platziert" : ""), "", ico(k), { check: i === 1 || i === 2 || i === 4 }));
  await mount(s, `<div style="display:flex;flex-direction:column;gap:10px;margin-top:6px"><div><div class="ag-ttl" style="font-weight:700;margin:0 0 6px">Raumname</div><input class="ag-input" value="Wohnzimmer" style="width:100%"></div>
      <div><div style="font-weight:700;margin:6px 0">Sensoren im Raum <span class="ag-t2">· 3 gewählt</span></div>${search("Sensor suchen")}<div style="height:6px"></div>${chips(["Alle 14", "Gewählt 3", "Hier platziert 6", "Bewegung 6", "Türen 3", "Fenster 3"], 0)}
      <div class="rows" style="margin-top:8px;border:1px solid var(--ag-divider);border-radius:14px;padding:2px 10px;max-height:430px;overflow:auto">${roomRows.join("")}</div></div></div>`);
  await shot(s, "E-raum-suche-handy.png");

  // D Handy: Bild ausrichten
  const fields = ["Verschieben X|-18 ‰|42", "Verschieben Y|12 ‰|56", "Zoom|112 %|62", "Drehen|3,5 °|52"].map((x) => {
    const [l, v, p] = x.split("|");
    return `<div class="mk-fieldrow" style="grid-template-columns:96px minmax(0,1fr) 62px"><span>${l}</span><input type="range" min="0" max="100" value="${p}"><span class="val">${v}</span></div>`;
  }).join("");
  await mount(s, `${tag("D · Bild ausrichten", "rec")}<div style="position:relative;height:560px">${bar}<div class="mk-vp" style="height:220px;position:relative">%STAGE%<div class="mk-handles"><div class="mk-frame" style="left:14%;top:9%;right:14%;bottom:7%"></div><i style="left:calc(14% - 7px);top:calc(9% - 7px)"></i><i style="right:calc(14% - 7px);top:calc(9% - 7px)"></i><i style="left:calc(14% - 7px);bottom:calc(7% - 7px)"></i><i style="right:calc(14% - 7px);bottom:calc(7% - 7px)"></i><i style="left:calc(50% - 7px);top:calc(9% - 30px);background:#16a34a"></i></div>${zoomBar}</div>
     <div class="mk-sheet" style="height:330px;position:absolute"><div class="handle"></div>${tabs(["Sensoren", "Räume 4", "Bild"], 2)}<div style="padding:8px 0"><b>Planbild ausrichten</b><div class="ag-t2 ag-small">Verschiebt nur das Bild. Sensoren und Räume bleiben.</div>${fields}<div class="ag-pl-btns"><button class="ag-btn">Zurücksetzen</button><button class="ag-btn">Drehen 90°</button></div></div></div></div>`);
  await s.ev(`const t=r.querySelector('#ag-planedit .mk-tag'); t.style.cssText='position:static;display:inline-block;margin:0'; return 1`);
  await shot(s, "D-bild-ausrichten-handy.png");
  await s.page.context().close();
}
await browser.close(); server.close();
