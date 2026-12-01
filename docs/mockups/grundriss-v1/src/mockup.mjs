// Mockup "Grundriss" (v1, 2026-12-01): dritte Ansicht "Plan" neben Liste und Karten, mit Stockwerken, Bearbeiten, Räumen und Steuerkreuz.
// Wunsch des Nutzers (2026-12-01): Plan hinterlegen, mehrere Stockwerke, Sensoren im Bearbeitungsmodus platzieren, Bereiche mit Steuerkreuz
// zeichnen, die Bereiche werden orange bei Bewegung oder offenem Fenster/offener Tür; Bearbeitungsmodus und Ansichtsmodus; Stockwerke im Bearbeitungsmodus hinzufügen.
// Gebaut aus dem echten Panel im Nachbau (Klassen und Hilfen des Panels, erfundene Daten, der Plan ist gezeichnet). Aufruf im Wurzelverzeichnis:
//   CHROMIUM_PATH=... node docs/mockups/grundriss-v1/src/mockup.mjs
import { launch, open, PORT } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";
import { fileURLToPath } from "node:url";

const out = fileURLToPath(new URL("../", import.meta.url));

// Läuft im Browser (r = Shadow-Root des Panels). o: { screen, mobile, dark, variant }
async function mock(r, o) {
  const { ic, chapter, iconTitle } = await import(new URL("/alarmageddon_panel/common.js", location.href).href);
  const host = r.host;
  const M = Boolean(o.mobile);
  const svg = (inner, size = 20) => `<svg class="ag-ic" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${inner}</svg>`;
  const I = {
    plan: (s) => svg('<path d="M4 4h16v16H4zM4 12h7M11 4v10M15 12v8M15 16h5"/>', s),
    layers: (s) => svg('<path d="M12 3l9 4.5-9 4.5-9-4.5zM3 12l9 4.5 9-4.5M3 16.5l9 4.5 9-4.5"/>', s),
    cursor: (s) => svg('<path d="M6 3l12 8-5.5 1.5L10 18z"/>', s),
    rect: (s) => svg('<rect x="4" y="6" width="16" height="12" rx="1.5"/>', s),
    poly: (s) => svg('<path d="M5 18l1.5-11 8-3 5 8-5.5 7z"/>', s),
    cross: (s) => svg('<path d="M12 3v18M3 12h18"/><circle cx="12" cy="12" r="3"/>', s),
  };
  const css = document.createElement("style");
  css.textContent = `
    .mk-card { padding: 16px; display: flex; flex-direction: column; gap: 14px; }
    :host([narrow]) .mk-card { padding: 12px; gap: 10px; }
    .mk-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .mk-head .ag-grow { flex: 1 1 auto; }
    .mk-grid { display: grid; grid-template-columns: minmax(0, 1fr) 330px; gap: 16px; align-items: start; }
    :host([narrow]) .mk-grid { grid-template-columns: minmax(0, 1fr); gap: 10px; }
    .mk-floors { display: flex; gap: 8px; align-items: center; min-width: 0; }
    .mk-floors .ag-seg { flex: 0 1 auto; overflow-x: auto; scrollbar-width: none; }
    .mk-floors .ag-seg > button { gap: 7px; }
    .mk-badge { min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px; background: var(--ag-warning); color: #fff; font-size: 12px; font-weight: 600; display: inline-grid; place-items: center; }
    .mk-addfloor { border: 1.5px dashed var(--ag-text3); background: transparent; color: var(--ag-text2); }
    .mk-stage { --mk-paper: #fbfaf6; position: relative; width: 100%; aspect-ratio: 1000 / 700; border-radius: 14px; overflow: hidden; background: var(--mk-paper); border: 1px solid var(--ag-divider); touch-action: none; }
    .mk-stage > svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
    :host([dark]) .mk-bg { filter: invert(.9) hue-rotate(180deg); }
    :host([dark]) .mk-stage { --mk-paper: #1f2125; }
    .mk-room { fill: color-mix(in srgb, var(--ag-text) 3%, transparent); stroke: color-mix(in srgb, var(--ag-text2) 35%, transparent); stroke-width: 1.5; vector-effect: non-scaling-stroke; }
    .mk-room.warn { fill: color-mix(in srgb, var(--ag-warning) 40%, transparent); stroke: var(--ag-warning); stroke-width: 2.5; }
    .mk-room.alarm { fill: color-mix(in srgb, var(--ag-error) 42%, transparent); stroke: var(--ag-error); stroke-width: 3; }
    .mk-room.gone { fill: color-mix(in srgb, var(--ag-text3) 25%, transparent); stroke-dasharray: 6 4; }
    .mk-room.sel { stroke: var(--ag-primary); stroke-width: 2.5; fill: color-mix(in srgb, var(--ag-primary) 14%, transparent); }
    .mk-room.draw { fill: color-mix(in srgb, var(--ag-primary) 12%, transparent); stroke: var(--ag-primary); stroke-width: 2.5; stroke-dasharray: 8 5; }
    .mk-rlab { position: absolute; transform: translate(-50%, -50%); font-size: 12px; font-weight: 500; color: color-mix(in srgb, var(--ag-text) 75%, transparent); text-shadow: 0 0 4px var(--mk-paper), 0 0 4px var(--mk-paper); pointer-events: none; white-space: nowrap; }
    :host([dark]) .mk-rlab { text-shadow: 0 0 4px #1d2024, 0 0 4px #1d2024; }
    :host([narrow]) .mk-rlab { font-size: 10px; }
    .mk-mk { position: absolute; transform: translate(-50%, -50%); width: 32px; height: 32px; border-radius: 10px; padding: 0; display: grid; place-items: center; cursor: pointer;
      background: color-mix(in srgb, var(--ag-text) 7%, var(--ag-card)); color: var(--ag-text2); border: 2px solid var(--ag-card); box-shadow: 0 2px 7px rgba(0,0,0,.3); }
    :host([narrow]) .mk-mk { width: 26px; height: 26px; border-radius: 8px; }
    :host([narrow]) .mk-mk svg { width: 15px; height: 15px; }
    .mk-mk.open { background: color-mix(in srgb, var(--ag-warning) 34%, var(--ag-card)); color: var(--ag-warning-text); border-color: var(--ag-warning); box-shadow: 0 0 0 5px color-mix(in srgb, var(--ag-warning) 28%, transparent), 0 2px 7px rgba(0,0,0,.3); }
    .mk-mk.alarm { background: var(--ag-error); color: #fff; border-color: #fff; box-shadow: 0 0 0 6px color-mix(in srgb, var(--ag-error) 32%, transparent), 0 2px 7px rgba(0,0,0,.35); }
    .mk-mk.dim { opacity: .35; }
    .mk-mk.unwatched { border-style: dashed; border-color: var(--ag-text3); }
    .mk-mk.sel { outline: 2.5px solid var(--ag-primary); outline-offset: 3px; cursor: grab; }
    .mk-mk.edit { cursor: grab; }
    .mk-mk .mk-bat { position: absolute; top: -7px; right: -7px; width: 15px; height: 15px; border-radius: 50%; background: var(--ag-warning); color: #fff; display: grid; place-items: center; border: 1.5px solid var(--ag-card); }
    .mk-mk .mk-bat svg { width: 9px; height: 9px; }
    .mk-mlab { position: absolute; transform: translate(-50%, 0); margin-top: 22px; font-size: 11px; padding: 1px 6px; border-radius: 6px; background: color-mix(in srgb, var(--ag-card) 88%, transparent); color: var(--ag-text); white-space: nowrap; pointer-events: none; box-shadow: 0 1px 3px rgba(0,0,0,.18); }
    .mk-h { position: absolute; transform: translate(-50%, -50%); width: 16px; height: 16px; border-radius: 50%; background: #fff; border: 2.5px solid var(--ag-primary); box-shadow: 0 1px 4px rgba(0,0,0,.3); }
    .mk-h.on { width: 22px; height: 22px; background: var(--ag-primary); border-color: #fff; box-shadow: 0 0 0 4px color-mix(in srgb, var(--ag-primary) 30%, transparent); }
    .mk-h.first { box-shadow: 0 0 0 5px color-mix(in srgb, var(--ag-success) 45%, transparent); border-color: var(--ag-success); }
    .mk-cx, .mk-cy { position: absolute; background: color-mix(in srgb, var(--ag-primary) 70%, transparent); pointer-events: none; }
    .mk-cx { top: 0; bottom: 0; width: 1.5px; transform: translateX(-50%); } .mk-cy { left: 0; right: 0; height: 1.5px; transform: translateY(-50%); }
    .mk-cc { position: absolute; transform: translate(-50%, -50%); width: 26px; height: 26px; border-radius: 50%; border: 2.5px solid var(--ag-primary); background: color-mix(in srgb, var(--ag-primary) 18%, transparent); pointer-events: none; }
    .mk-coord { position: absolute; transform: translate(14px, 14px); padding: 3px 9px; border-radius: 8px; background: var(--ag-primary); color: #fff; font-size: 12px; font-variant-numeric: tabular-nums; white-space: nowrap; pointer-events: none; }
    .mk-legend { display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: 12.5px; color: var(--ag-text2); }
    .mk-legend span { display: inline-flex; align-items: center; gap: 7px; } .mk-legend i { width: 14px; height: 14px; border-radius: 4px; display: inline-block; border: 1.5px solid; }
    .mk-legend .l0 { background: color-mix(in srgb, var(--ag-text) 6%, transparent); border-color: color-mix(in srgb, var(--ag-text2) 40%, transparent); }
    .mk-legend .l1 { background: color-mix(in srgb, var(--ag-warning) 40%, transparent); border-color: var(--ag-warning); }
    .mk-legend .l2 { background: color-mix(in srgb, var(--ag-error) 42%, transparent); border-color: var(--ag-error); }
    .mk-legend .l3 { background: color-mix(in srgb, var(--ag-text3) 25%, transparent); border-color: var(--ag-text3); border-style: dashed; }
    .mk-side { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
    .mk-row { display: flex; align-items: center; gap: 10px; padding: 8px 4px; border-bottom: 1px solid var(--ag-divider); min-width: 0; }
    .mk-row:last-child { border-bottom: 0; }
    .mk-row .tx { min-width: 0; flex: 1; line-height: 1.25; } .mk-row .tx b { display: block; font-weight: 500; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .mk-row .tx small { color: var(--ag-text2); font-size: 12px; }
    .mk-row.pick { background: var(--ag-primary-soft); border-radius: 12px; border-bottom-color: transparent; padding: 8px; }
    .mk-row.done { opacity: .62; }
    .mk-dpad { position: absolute; right: 12px; bottom: 12px; display: grid; grid-template-columns: repeat(3, 46px); grid-template-rows: repeat(3, 46px); gap: 4px; padding: 9px; border-radius: 28px; background: color-mix(in srgb, var(--ag-card) 94%, transparent); box-shadow: var(--ag-shadow); border: 1px solid var(--ag-divider); }
    .mk-dpad button { border: 0; border-radius: 15px; background: var(--ag-subtle); display: grid; place-items: center; color: var(--ag-text); padding: 0; }
    .mk-dpad button.mid { background: var(--ag-primary); color: #fff; border-radius: 50%; }
    .mk-dpad .up svg { transform: rotate(-90deg); } .mk-dpad .dn svg { transform: rotate(90deg); }
    .mk-pad { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .mk-pad .mk-dpad { position: static; box-shadow: none; border: 0; background: transparent; padding: 0; flex: none; }
    .mk-pad .col { display: flex; flex-direction: column; gap: 8px; flex: 1; min-width: 0; }
    .mk-step { display: inline-flex; gap: 2px; padding: 3px; border-radius: 12px; background: var(--ag-subtle); } .mk-step b { min-width: 40px; height: 32px; display: grid; place-items: center; border-radius: 10px; font-size: 13px; font-weight: 500; color: var(--ag-text2); }
    .mk-step b.on { background: var(--ag-card); color: var(--ag-primary); box-shadow: 0 1px 3px rgba(0,0,0,.18); }
    .mk-hint { display: flex; gap: 8px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; background: var(--ag-primary-soft); color: var(--ag-text); font-size: 13px; line-height: 1.35; } .mk-hint svg { flex: none; margin-top: 1px; color: var(--ag-primary); }
    .mk-alarmbar { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 16px; color: #fff; background: linear-gradient(to top, color-mix(in srgb, var(--ag-error) 92%, #000), var(--ag-error)); }
    .mk-alarmbar b { font-size: 16px; } .mk-alarmbar small { opacity: .9; display: block; }
    .mk-tray { display: flex; gap: 8px; overflow-x: auto; padding: 2px 2px 6px; scrollbar-width: none; }
    .mk-tray .ag-chip { height: 40px; flex: none; } .mk-tray .ag-chip.pick { background: var(--ag-primary-soft); border-color: var(--ag-primary); color: var(--ag-primary); }
    .mk-vfloors { position: absolute; left: 10px; top: 10px; display: flex; flex-direction: column; gap: 4px; padding: 4px; border-radius: 16px; background: color-mix(in srgb, var(--ag-card) 92%, transparent); box-shadow: 0 2px 10px rgba(0,0,0,.2); }
    .mk-vfloors button { position: relative; width: 44px; height: 40px; border: 0; border-radius: 12px; background: transparent; color: var(--ag-text2); font-weight: 600; font-size: 14px; }
    .mk-vfloors button.on { background: var(--ag-primary-soft); color: var(--ag-primary); box-shadow: inset 0 0 0 1.5px var(--ag-primary); }
    .mk-vfloors .mk-badge { position: absolute; top: -4px; right: -4px; min-width: 17px; height: 17px; font-size: 10.5px; padding: 0 4px; }
    .mk-sheet { position: fixed; inset: 0; z-index: 80; background: var(--ag-bg); display: flex; flex-direction: column; }
    .mk-sheet-top { display: flex; align-items: center; gap: 12px; padding: 12px 14px 8px; } .mk-sheet-top h3 { margin: 0; font-size: 19px; font-weight: 500; flex: 1; }
    .mk-sheet-body { flex: 1; overflow: auto; padding: 0 12px 12px; display: flex; flex-direction: column; gap: 10px; }
    .mk-sheet .ag-foot { position: static !important; margin: 0 !important; padding: 10px 12px calc(10px + env(safe-area-inset-bottom, 0px)) !important; }
    :host([narrow]) .ag-seg.mk-tools { display: grid !important; grid-auto-flow: column !important; grid-template-columns: none !important; grid-auto-columns: minmax(0, 1fr) !important; flex: 1 1 auto; }
    .mk-card .list-search { flex: none !important; width: 100%; height: 44px; box-sizing: border-box; }
    .mk-rail { display: flex; gap: 8px; align-items: stretch; }
    .mk-rail .mk-vfloors { position: static; align-self: flex-start; }
    .mk-rail .mk-stage { flex: 1; min-width: 0; width: auto; }
    .mk-drop { border: 2px dashed color-mix(in srgb, var(--ag-primary) 60%, transparent); border-radius: 16px; padding: 14px; display: flex; gap: 14px; align-items: center; background: var(--ag-primary-soft); }
    .mk-drop .thumb { width: 92px; height: 64px; border-radius: 10px; background: #fbfaf6; border: 1px solid var(--ag-divider); flex: none; overflow: hidden; }
    .mk-drop .tx { font-size: 13.5px; line-height: 1.35; } .mk-drop .tx small { color: var(--ag-text2); display: block; margin-top: 2px; }
    .mk-sug { display: flex; flex-wrap: wrap; gap: 6px; } .mk-sug .ag-chip { height: 30px; font-size: 12.5px; padding: 0 11px; }
    .mk-field { height: 44px; border-radius: 12px; border: 1px solid var(--ag-divider); background: var(--ag-input); padding: 0 14px; display: flex; align-items: center; font-size: 15px; }
    .mk-field.focus { border-color: var(--ag-primary); box-shadow: 0 0 0 3px var(--ag-primary-soft); }
  `;
  r.appendChild(css);

  // ----- Daten (erfunden) -----
  const SENS = {
    haustuer: ["Haustür", "door", "Flur"], bewegung_flur: ["Bewegung Flur", "motion", "Flur"], rauchmelder_flur: ["Rauchmelder Flur", "smoke", "Flur"],
    fenster_kueche: ["Fenster Küche", "window", "Küche"], fenster_wohnzimmer: ["Fenster Wohnzimmer", "window", "Wohnzimmer"], terrassentuer: ["Terrassentür", "door", "Wohnzimmer"],
    bewegung_wohnzimmer: ["Bewegung Wohnzimmer", "motion", "Wohnzimmer"], garagentor: ["Garagentor", "garage", "Garage"], bewegung_garage: ["Bewegung Garage", "motion", "Garage"],
    fenster_bad: ["Fenster Bad", "window", "Bad"],
  };
  const FLOORS = [["kg", "Keller", "KG"], ["eg", "Erdgeschoss", "EG"], ["og", "Obergeschoss", "OG"]];
  const WZ = [[40, 40], [480, 40], [480, 300], [400, 300], [400, 420], [40, 420]];
  const PLAN = {
    eg: {
      rooms: [
        ["Wohnzimmer", WZ, ["fenster_wohnzimmer", "terrassentuer", "bewegung_wohnzimmer"], [200, 130]],
        ["Küche", [[480, 40], [740, 40], [740, 300], [480, 300]], ["fenster_kueche"], [610, 150]],
        ["Hauswirtschaft", [[740, 40], [960, 40], [960, 300], [740, 300]], [], [850, 150]],
        ["Flur", [[480, 300], [740, 300], [740, 660], [480, 660]], ["haustuer", "bewegung_flur", "rauchmelder_flur"], [610, 560]],
        ["Garage", [[740, 300], [960, 300], [960, 660], [740, 660]], ["garagentor", "bewegung_garage"], [850, 560]],
        ["Arbeitszimmer", [[40, 420], [480, 420], [480, 660], [40, 660]], [], [260, 540]],
      ],
      marks: { haustuer: [610, 660], bewegung_flur: [610, 470], rauchmelder_flur: [690, 345], fenster_kueche: [610, 40], fenster_wohnzimmer: [40, 200], terrassentuer: [300, 40], bewegung_wohnzimmer: [250, 250], garagentor: [850, 660], bewegung_garage: [850, 470] },
    },
    og: {
      rooms: [
        ["Schlafzimmer", [[40, 40], [420, 40], [420, 360], [40, 360]], [], [230, 200]],
        ["Kinderzimmer", [[420, 40], [700, 40], [700, 360], [420, 360]], [], [560, 200]],
        ["Bad", [[700, 40], [960, 40], [960, 300], [700, 300]], ["fenster_bad"], [830, 170]],
        ["Flur", [[40, 360], [700, 360], [700, 300], [960, 300], [960, 660], [40, 660]], [], [500, 520]],
      ],
      marks: { fenster_bad: [830, 40] },
    },
    kg: { rooms: [], marks: {} },
  };
  // Zustand der Sensoren: occ = Bewegung erkannt, open = offen, "" = ruhig
  const ST = { bewegung_wohnzimmer: "occ", garagentor: "open" };
  const LOWBAT = new Set(["fenster_bad"]);
  const floor = o.floor || "eg";
  const stateOf = (id) => (o.alarm ? (id === "garagentor" ? "alarm" : "") : ST[id] || "");
  const roomState = (ids) => (ids.some((i) => stateOf(i) === "alarm") ? "alarm" : ids.some((i) => stateOf(i)) ? "warn" : "");

  // ----- Plan zeichnen (so sähe ein hochgeladenes Bild aus: dunkle Wände auf Papier) -----
  const W = (d, w = 7) => `<path d="${d}" stroke="#3b4048" stroke-width="${w}" fill="none" stroke-linecap="square"/>`;
  const gap = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fbfaf6"/>`;
  const win = (x, y, vert) => (vert ? `<path d="M${x - 3} ${y - 35}v70M${x + 3} ${y - 35}v70" stroke="#6f9bbd" stroke-width="2.5"/>` : `<path d="M${x - 35} ${y - 3}h70M${x - 35} ${y + 3}h70" stroke="#6f9bbd" stroke-width="2.5"/>`);
  const door = (x, y, rot) => `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M0 0v-58a58 58 0 0 1 58 58" stroke="#8a8f96" stroke-width="2" fill="none"/><path d="M0 0v-58" stroke="#3b4048" stroke-width="3"/></g>`;
  const planEG = `<rect width="1000" height="700" fill="#fbfaf6"/>
    ${W("M40 40H960V660H40Z", 9)}${W("M480 40V420M480 420H40M480 420V660M740 40V660M480 300H960")}
    ${gap(476, 330, 8, 60)}${gap(560, 296, 60, 8)}${gap(736, 130, 8, 60)}${gap(736, 540, 8, 60)}${gap(250, 416, 90, 8)}${gap(476, 520, 8, 60)}
    ${gap(575, 655, 70, 12)}${gap(775, 655, 150, 12)}${gap(270, 35, 70, 12)}${gap(575, 35, 70, 12)}${gap(35, 165, 12, 70)}${gap(35, 500, 12, 80)}${gap(200, 655, 100, 12)}
    ${win(610, 40)}${win(40, 200, true)}${win(40, 540, true)}${win(250, 660)}${win(300, 40)}${door(610, 660, 0)}${door(560, 300, 90)}${door(480, 390, 0)}
    <path d="M775 660H925" stroke="#9a9fa6" stroke-width="4" stroke-dasharray="14 8"/>
    <g stroke="#b9bcc1" stroke-width="2" fill="none"><path d="M400 300h80M400 330h80M400 360h80M400 390h80M400 300v120"/></g>`;
  const planOG = `<rect width="1000" height="700" fill="#fbfaf6"/>
    ${W("M40 40H960V660H40Z", 9)}${W("M420 40V360M700 40V360M40 360H700M700 300H960")}
    ${gap(416, 150, 8, 60)}${gap(696, 150, 8, 60)}${gap(500, 356, 70, 8)}${gap(830, 296, 80, 8)}${gap(250, 35, 70, 12)}${gap(560, 35, 70, 12)}${gap(795, 35, 70, 12)}${gap(35, 460, 12, 90)}
    ${win(830, 40)}${win(285, 40)}${win(595, 40)}${win(40, 505, true)}${door(416, 210, 0)}${door(700, 210, 0)}${door(870, 300, 90)}`;
  const BG = { eg: planEG, og: planOG, kg: `<rect width="1000" height="700" fill="#fbfaf6"/>${W("M40 40H960V660H40Z", 9)}` }[floor];
  const P = PLAN[floor];
  const pct = ([x, y]) => `left:${x / 10}%;top:${y / 7}%`;
  const mkIcon = (id) => ic(SENS[id][1], M ? 15 : 18);
  const labels = (rooms) => rooms.map(([n, , , c]) => `<span class="mk-rlab" style="${pct(c)}">${n}</span>`).join("");
  const markers = (cls = () => "", extra = () => "") => Object.entries(P.marks).map(([id, xy]) => {
    const st = stateOf(id);
    return `<button class="mk-mk ${st === "alarm" ? "alarm" : st ? "open" : ""} ${cls(id)}" style="${pct(xy)}" aria-label="${SENS[id][0]}">${mkIcon(id)}${LOWBAT.has(id) ? `<span class="mk-bat">${ic("battery", 10)}</span>` : ""}</button>${extra(id, xy)}`;
  }).join("");
  const roomsSvg = (selected = -1) => `<svg class="mk-ov" viewBox="0 0 1000 700" preserveAspectRatio="none">${P.rooms.map(([n, pts, ids], i) => `<polygon class="mk-room ${roomState(ids)} ${i === selected ? "sel" : ""}" points="${pts.map((p) => p.join(",")).join(" ")}"><title>${n}</title></polygon>`).join("")}</svg>`;
  const stage = (inner = "", rooms = true, sel = -1) => `<div class="mk-stage" data-plan><svg class="mk-bg" viewBox="0 0 1000 700">${BG}</svg>${rooms ? roomsSvg(sel) : ""}${inner}</div>`;
  const legend = `<div class="mk-legend"><span><i class="l0"></i>Ruhig</span><span><i class="l1"></i>Offen oder Bewegung</span><span><i class="l2"></i>Alarm</span><span><i class="l3"></i>Nicht erreichbar</span></div>`;

  // ----- Stockwerke -----
  const badge = { kg: 0, eg: o.alarm ? 1 : 2, og: 0 };
  const strip = (edit = false) => `<div class="mk-floors"><span class="ag-oav on" style="flex:none;width:36px;height:36px;border-radius:12px">${I.layers(20)}</span>
    <div class="ag-seg small" data-seg="floor">${FLOORS.map(([k, n, sh]) => `<button class="${k === floor ? "on" : ""}" data-floor="${k}">${M ? sh : n}${badge[k] && !edit ? `<span class="mk-badge">${badge[k]}</span>` : ""}</button>`).join("")}</div>
    ${edit ? `<button class="ag-btn mk-addfloor" data-mk="addfloor">${ic("plus", 18)}${M ? "" : "Stockwerk"}</button><button class="ag-iconbtn" aria-label="Stockwerk bearbeiten" title="Stockwerk bearbeiten">${ic("pencil", 20)}</button>` : ""}</div>`;
  const vstrip = () => `<div class="mk-vfloors">${[...FLOORS].reverse().map(([k, , s]) => `<button class="${k === floor ? "on" : ""}">${s}${badge[k] ? `<span class="mk-badge">${badge[k]}</span>` : ""}</button>`).join("")}</div>`;

  // ----- Kopf der Ansicht: der Schalter "Liste | Karten | Plan" -----
  const patchLayoutSeg = () => {
    const seg = r.querySelector('.ag-ov-tools [data-seg="layout"]');
    const html = host._segHtml("layout", [["list", "Liste", "groups"], ["cards", "Karten", "grid"], ["plan", "Plan", "area"]], "plan", "data-list-layout", "small");
    const holder = document.createElement("div");
    holder.innerHTML = html;
    const fresh = holder.firstElementChild;
    fresh.querySelector('[data-list-layout="plan"] svg').outerHTML = I.plan(20);
    if (seg) seg.replaceWith(fresh);
    else if (M) { // auf dem Handy fehlt der Schalter heute in der Zeile: er kommt als Symbolleiste neben "Ansicht"
      fresh.classList.add("ag-icons");
      fresh.querySelectorAll("span").forEach((s) => s.remove());
      r.querySelector('.ag-ov-tools [data-list="view"]')?.insertAdjacentElement("beforebegin", fresh);
    }
    r.querySelector('.ag-ov-tools [data-list="group"]')?.remove();
    host._segSync?.(true);
  };
  const scrollToTools = () => {
    const t = r.querySelector(".ag-ov-tools");
    const sc = [...r.querySelectorAll("*")].find((e) => e.scrollHeight > e.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(e).overflowY));
    const target = (sc || document.scrollingElement);
    const delta = t.getBoundingClientRect().top - (M ? 56 : 8);
    target.scrollTop += delta;
  };

  const listEl = r.querySelector(".ag-ov-list");
  const top = r.querySelector(".ag-ov-top");
  const tools = r.querySelector(".ag-ov-tools");
  const sideActive = () => `<div class="ag-card mk-card" style="padding:14px"><div class="mk-head"><b style="font-size:15px">Jetzt aktiv</b><span class="ag-t2">${o.alarm ? 1 : 2} Sensoren</span></div>
    ${[["bewegung_wohnzimmer", "Bewegung erkannt · vor 1 Min.", "Wohnzimmer"], ["garagentor", o.alarm ? "Hat den Alarm ausgelöst · seit 07:16" : "Offen · seit 12 Min.", "Garage"]].filter(([id]) => !(o.alarm && id !== "garagentor")).map(([id, t, room]) => `<div class="mk-row"><span class="ag-av ${o.alarm ? "missing" : "open"}">${ic(SENS[id][1], 18)}</span><span class="tx"><b>${SENS[id][0]}</b><small>${room} · ${t}</small></span><button class="ag-iconbtn" aria-label="Öffnen">${ic("chevRight", 18)}</button></div>`).join("")}
    <div class="ag-t2 ag-small" style="padding:6px 4px 0">Nicht überwacht im Modus "Abwesend": 2 Sensoren</div></div>`;

  // ----- Bildschirme -----
  if (o.screen === "view") {
    patchLayoutSeg();
    const alarmbar = o.alarm ? `<div class="mk-alarmbar">${ic("alert", 26)}<span><b>Alarm: Garagentor</b><small>Abwesend scharf seit 06:50 · Auslöser im Erdgeschoss, Garage</small></span><span style="flex:1"></span><button class="ag-btn" style="background:#fff;color:var(--ag-error);border-color:#fff">${ic("check", 18)}Quittieren</button></div>` : "";
    const main = `<div class="ag-card mk-card">
      <div class="mk-head" style="flex-wrap:nowrap">${o.variant === "B" ? `<span class="ag-oav on" style="flex:none;width:36px;height:36px;border-radius:12px">${I.layers(20)}</span><b style="font-size:16px">Erdgeschoss</b>` : strip(false)}<span class="ag-grow"></span>${M ? `<button class="ag-iconbtn" data-mk="edit" aria-label="Bearbeiten" title="Bearbeiten">${ic("pencil", 20)}</button>` : `<button class="ag-btn" data-mk="edit">${ic("pencil", 18)}Bearbeiten</button>`}</div>
      ${o.variant === "B" ? `<div class="mk-rail">${vstrip()}${stage(`${labels(P.rooms)}${markers()}`)}</div>` : stage(`${labels(P.rooms)}${markers((id) => (o.filter && !o.filter(id) ? "dim" : ""))}`)}
      ${legend}</div>`;
    listEl.innerHTML = M ? `<div class="mk-side" style="gap:12px">${alarmbar}${main}${sideActive()}</div>` : `${alarmbar ? `<div style="margin-bottom:12px">${alarmbar}</div>` : ""}<div class="mk-grid">${main}<div class="mk-side">${sideActive()}</div></div>`;
    tools.querySelector(".ag-list-count") && (tools.querySelector(".ag-list-count").textContent = "10 von 10 Sensoren");
    await new Promise((res) => setTimeout(res, 250));
    if (M) { const strip2 = r.querySelector(".mk-floors .ag-seg"); strip2 && (strip2.scrollLeft = 0); }
    host._segSync?.(true);
    scrollToTools();
    return 1;
  }

  // Bearbeiten: Desktop ersetzt Kacheln und Liste (das Bearbeiten braucht den Platz), Handy öffnet ein Vollbild-Blatt
  const tool = o.tool || "select";
  const toolbar = `<div class="ag-seg small mk-tools" data-seg="tool">${[["select", "Verschieben", I.cursor], ["sensor", "Sensor", (s) => ic("sensor", s)], ["rect", "Rechteck", I.rect], ["poly", "Vieleck", I.poly]].map(([k, n, f]) => `<button class="${k === tool ? "on" : ""}">${f(20)}${M ? "" : `<span>${n}</span>`}</button>`).join("")}</div>
    <button class="ag-iconbtn" aria-label="Rückgängig" title="Rückgängig">${ic("undo", 20)}</button><button class="ag-iconbtn" aria-label="Wiederholen" title="Wiederholen" style="opacity:.4"><span style="display:grid;transform:scaleX(-1)">${ic("undo", 20)}</span></button>`;
  const foot = (n) => `<div class="ag-foot"><span class="ag-t2">${n} Änderungen</span><span class="ag-grow"></span><button class="ag-btn">Abbrechen</button><button class="ag-btn primary">${ic("check", 18)}Speichern</button></div>`;
  const trayRows = [["bewegung_garage", false], ["rauchmelder_flur", false], ["fenster_bad", "Obergeschoss"], ["haustuer", true], ["bewegung_flur", true], ["garagentor", true], ["terrassentuer", true]]
    .map(([id, placed], i) => `<div class="mk-row ${placed ? "done" : ""} ${o.pick === id ? "pick" : ""}"><span class="ag-av ${st0(id)}">${ic(SENS[id][1], 18)}</span><span class="tx"><b>${SENS[id][0]}</b><small>${SENS[id][2]}${typeof placed === "string" ? ` · auf ${placed}` : placed ? " · platziert" : ""}</small></span>${placed ? `<span style="color:var(--ag-success)">${ic("check", 20)}</span>` : `<span style="color:var(--ag-text3)">${ic("grip", 20)}</span>`}</div>`).join("");
  function st0() { return ""; }
  const trayHtml = `<div class="ag-card mk-card" style="padding:14px"><div class="mk-head"><b style="font-size:15px">Sensoren</b><span class="ag-t2">2 nicht platziert</span></div>
    <label class="list-search">${ic("search", 18)}<input type="search" placeholder="Sensor suchen"></label>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="ag-chip on">Nicht platziert <span class="ag-t2">2</span></button><button class="ag-chip">Alle <span class="ag-t2">10</span></button></div>
    <div>${trayRows}</div></div>`;

  if (o.screen === "edit" || o.screen === "draw") {
    const draw = o.screen === "draw";
    const pts = [[40, 40], [480, 40], [480, 300], [400, 300], [400, 420]]; // fünf Punkte gesetzt, der sechste folgt am Fadenkreuz
    const cur = [40, 420];
    const handles = draw ? pts.map((p, i) => `<span class="mk-h ${i === 0 ? "first" : ""}" style="${pct(p)}"></span>`).join("") : "";
    const drawSvg = draw ? `<svg class="mk-ov" viewBox="0 0 1000 700" preserveAspectRatio="none"><polygon class="mk-room draw" points="${[...pts, cur].map((p) => p.join(",")).join(" ")}"/></svg>` : "";
    const cross = draw ? `<span class="mk-cx" style="left:${cur[0] / 10}%"></span><span class="mk-cy" style="top:${cur[1] / 7}%"></span><span class="mk-cc" style="${pct(cur)}"></span><span class="mk-coord" style="${pct(cur)}">Punkt 6 · x 4,0 % · y 60,0 %</span>` : "";
    const dpad = `<div class="mk-dpad" aria-label="Steuerkreuz"><span></span><button class="up" aria-label="Hoch">${ic("chevRight", 24)}</button><span></span><button aria-label="Links">${ic("chevLeft", 24)}</button><button class="mid" aria-label="Punkt setzen">${ic("check", 24)}</button><button aria-label="Rechts">${ic("chevRight", 24)}</button><span></span><button class="dn" aria-label="Runter">${ic("chevRight", 24)}</button><span></span></div>`;
    const selRoom = o.selRoom ?? -1;
    const selMark = o.selMark;
    const roomHandles = selRoom >= 0 ? PLAN[floor].rooms[selRoom][1].map((p, i) => `<span class="mk-h ${i === 2 ? "on" : ""}" style="${pct(p)}"></span>`).join("") : "";
    const inner = `${draw ? "" : labels(P.rooms)}${draw ? "" : markers((id) => `edit ${id === selMark ? "sel" : ""}`)}${draw ? markers(() => "dim") : ""}${drawSvg}${handles}${roomHandles}${cross}`;
    const stageHtml = stage(inner, !draw, selRoom);
    const drawSide = `<div class="ag-card mk-card" style="padding:14px"><div class="mk-head"><span class="ag-oav on" style="width:36px;height:36px;border-radius:12px">${I.poly(20)}</span><b style="font-size:15px">Neuer Raum</b></div>
      <div class="mk-field focus">Wohnzimmer</div>
      <div class="mk-hint">${I.cross(18)}<span>Auf den Plan tippen setzt den Fadenkreuz-Punkt. Mit dem <b>Steuerkreuz</b> feinjustieren, die Mitte setzt den Punkt. Den ersten Punkt (grün) antippen oder "Fertig" schliesst den Raum.</span></div>
      <div class="ag-t2 ag-small" style="margin-top:2px">Sensoren im Raum (Vorschlag nach Lage)</div>
      ${["fenster_wohnzimmer", "terrassentuer", "bewegung_wohnzimmer"].map((id) => `<div class="mk-row"><span class="ag-box on" style="width:24px;height:24px;margin:0">${ic("check", 16)}</span><span class="ag-av">${ic(SENS[id][1], 18)}</span><span class="tx"><b>${SENS[id][0]}</b></span></div>`).join("")}
      <div style="display:flex;gap:8px;justify-content:flex-end"><button class="ag-btn">${ic("undo", 18)}Punkt zurück</button><button class="ag-btn primary">${ic("check", 18)}Fertig</button></div></div>`;
    const roomsCard = `<div class="ag-card mk-card" style="padding:14px"><div class="mk-head"><b style="font-size:15px">Räume</b><span class="ag-t2">${P.rooms.length}</span></div>
      ${P.rooms.slice(0, 4).map(([n, , ids], i) => `<div class="mk-row ${i === selRoom ? "pick" : ""}"><span class="ag-av">${I.rect(18)}</span><span class="tx"><b>${n}</b><small>${ids.length} Sensoren</small></span><button class="ag-iconbtn" aria-label="Bearbeiten">${ic("pencil", 18)}</button><button class="ag-iconbtn" aria-label="Löschen">${ic("trash", 18)}</button></div>`).join("")}</div>`;
    const padRow = `<div class="mk-pad"><div class="col"><div class="mk-step"><b>1</b><b class="on">5</b><b>20</b></div>${o.selMark ? `<button class="ag-btn">${ic("trash", 18)}Vom Plan entfernen</button>` : `<button class="ag-btn">${ic("undo", 18)}Punkt zurück</button><button class="ag-btn primary">${ic("check", 18)}Fertig</button>`}</div>${dpad}</div>`;
    const dpadCard = `<div class="ag-card mk-card" style="padding:14px"><div class="mk-head"><span class="ag-oav on" style="width:36px;height:36px;border-radius:12px">${I.cross(20)}</span><div><b style="font-size:15px">Steuerkreuz</b><div class="ag-t2 ag-small">Die Pfeiltasten der Tastatur wirken ebenso</div></div></div>
      <div class="mk-pad"><div class="col"><div class="ag-t2 ag-small">Schritt (je Tipp)</div><div class="mk-step"><b>1</b><b class="on">5</b><b>20</b></div><button class="ag-chip on" style="align-self:flex-start;height:30px;font-size:12px">Raster</button></div>${dpad}</div></div>`;
    const titleHtml = `<div class="mk-head"><span class="ag-oav on" style="width:42px;height:42px;border-radius:14px">${ic("pencil", 22)}</span><div><b style="font-size:19px;font-weight:500">Plan bearbeiten</b><div class="ag-t2 ag-small">Änderungen gelten erst nach "Speichern"</div></div></div>`;
    const sensorSel = o.selMark ? `<div class="mk-hint" style="margin-top:2px">${I.cursor(18)}<span><b>${SENS[o.selMark][0]}</b> ist gewählt: mit dem Steuerkreuz verschieben oder auf den Plan ziehen.</span></div>` : "";
    if (!M) {
      top.style.display = "none"; tools.style.display = "none";
      listEl.innerHTML = `<div class="ag-card mk-card"><div class="mk-head">${titleHtml}<span class="ag-grow"></span>${toolbar}</div>${strip(true)}
        <div class="mk-grid"><div style="position:relative">${stageHtml}</div><div class="mk-side">${draw ? `${drawSide}${dpadCard}` : `${sensorSel}${o.selMark ? dpadCard : ""}${o.pick ? `<div class="mk-hint">${ic("info", 18)}<span><b>${SENS[o.pick][0]}</b> ist gewählt: auf den Plan klicken oder ziehen.</span></div>` : ""}${trayHtml}${roomsCard}`}</div></div></div>${foot(draw ? 5 : 3)}`;
    } else {
      const sheet = document.createElement("div");
      sheet.className = "mk-sheet";
      sheet.innerHTML = `<div class="mk-sheet-top"><span class="ag-oav on" style="width:38px;height:38px;border-radius:12px;flex:none">${ic("pencil", 20)}</span><h3>Plan bearbeiten</h3><button class="ag-dlg-x" style="position:static" aria-label="Schliessen">${ic("close", 20)}</button></div>
        <div class="mk-sheet-body">${strip(true)}<div style="display:flex;gap:6px;align-items:center;justify-content:space-between">${toolbar}</div>${stageHtml}
          ${draw ? `<div class="mk-field focus" style="height:40px">Wohnzimmer</div>${padRow}` : o.selMark ? `${sensorSel}${padRow}` : `${o.pick ? `<div class="mk-hint">${ic("info", 18)}<span><b>${SENS[o.pick][0]}</b> gewählt: auf den Plan tippen.</span></div>` : ""}${sensorSel}<div class="ag-t2 ag-small">Nicht platziert · antippen, dann auf den Plan tippen</div>
          <div class="ag-card" style="padding:4px 10px">${["bewegung_garage", "rauchmelder_flur"].map((id) => `<div class="mk-row ${o.pick === id ? "pick" : ""}"><span class="ag-av">${ic(SENS[id][1], 18)}</span><span class="tx"><b>${SENS[id][0]}</b><small>${SENS[id][2]}</small></span><span style="color:var(--ag-text3)">${ic("grip", 20)}</span></div>`).join("")}</div>`}
        </div>${foot(draw ? 5 : 3)}`;
      r.appendChild(sheet);
    }
    host._segSync?.(true);
    return 1;
  }

  if (o.screen === "floors" || o.screen === "addfloor") {
    patchLayoutSeg();
    const X = `<button type="button" class="ag-dlg-x" aria-label="Schliessen">${ic("close", 20)}</button>`;
    const d = document.createElement("dialog");
    d.id = "mk-dlg";
    d.className = "ag-dlg" + (M ? "" : " ag-wide");
    if (o.screen === "floors") {
      d.innerHTML = `<div class="ag-dlg-body">${X}${iconTitle("plan", "on", "Stockwerke")}
        <div class="ag-t2 ag-small">Reihenfolge wie im Haus: oben das höchste Stockwerk. Ein Plan ist freiwillig.</div>
        <div class="ag-rtsum" style="display:flex;gap:10px;align-items:center"><button class="ag-btn"><span style="display:inline-flex">${ic("plus", 18)}</span>Stockwerk hinzufügen</button></div>
        <div>${[["Obergeschoss", "OG", "1 Sensor · 4 Räume", "Plan 1,1 MB"], ["Erdgeschoss", "EG", "9 Sensoren · 6 Räume", "Plan 1,4 MB"], ["Keller", "KG", "0 Sensoren · 0 Räume", "Kein Plan"]].map(([n, s, a, b], i, all) => `<div class="mk-row" style="flex-wrap:wrap">${M ? "" : `<span style="color:var(--ag-text3)">${ic("grip", 20)}</span>`}<span class="ag-av">${I.layers(18)}</span><span class="tx" style="flex:1 1 150px"><b>${n} <span class="ag-t2" style="font-weight:400">· ${s}</span></b><small>${a} · ${b}</small></span>
          <span style="display:flex;gap:2px;margin-left:auto"><button class="ag-iconbtn" ${i === 0 ? "disabled" : ""} aria-label="Nach oben">${ic("arrowUp", 18)}</button><button class="ag-iconbtn" ${i === all.length - 1 ? "disabled" : ""} aria-label="Nach unten">${ic("arrowDown", 18)}</button><button class="ag-iconbtn" aria-label="Bearbeiten">${ic("pencil", 18)}</button><button class="ag-iconbtn" aria-label="Löschen">${ic("trash", 18)}</button></span></div>`).join("")}</div>
        <div class="ag-dlg-btns"><button class="ag-btn primary">Fertig</button></div></div>`;
    } else {
      d.innerHTML = `<div class="ag-dlg-body">${X}${iconTitle("plus", "on", "Stockwerk hinzufügen")}
        ${chapter("Name", `<div class="mk-field focus">Dachgeschoss</div><div class="mk-sug" style="margin-top:8px">${["Keller", "Erdgeschoss", "1. Obergeschoss", "Dachgeschoss", "Garage", "Aussen"].map((s) => `<button class="ag-chip ${s === "Dachgeschoss" ? "on" : ""}">${s}</button>`).join("")}</div>`)}
        ${chapter("Kurzname", `<div class="mk-field" style="max-width:140px">DG</div>`, "Erscheint in der schmalen Anzeige, höchstens 4 Zeichen.")}
        ${chapter("Plan", `<div class="mk-drop"><div class="thumb"><svg viewBox="0 0 1000 700" width="100%" height="100%">${planOG}</svg></div><div class="tx"><b>dachgeschoss.png</b><small>1840 × 1288 Pixel · 640 KB</small><small>Der Browser verkleinert grosse Bilder auf höchstens 2400 Pixel.</small></div></div>
          <div style="display:flex;gap:8px;margin-top:8px"><button class="ag-btn">${ic("upload", 18)}Anderes Bild wählen</button><button class="ag-btn">Ohne Plan</button></div>`, "PNG, JPG, WebP oder SVG. Ohne Bild zeichnest du die Räume auf ein Raster.")}
        <div class="ag-dlg-btns"><button class="ag-btn">Abbrechen</button><button class="ag-btn primary">${ic("plus", 18)}Hinzufügen</button></div></div>`;
    }
    r.appendChild(d);
    if (o.screen === "floors") d.querySelector(".ag-ttl-av").innerHTML = I.layers(24);
    d.showModal?.();
    host._segSync?.(true);
    return 1;
  }

  if (o.screen === "viewdlg") {
    r.querySelector('[data-list="view"]').click();
    await new Promise((res) => setTimeout(res, 400));
    const dlg = r.getElementById("ag-view");
    const seg = dlg.querySelector('[data-seg="view-layout"]');
    seg.insertAdjacentHTML("beforeend", `<button data-list="vset" data-key="layout" data-value="plan" class="on">${I.plan(20)}<span>Plan</span></button>`);
    seg.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.value === "plan"));
    const row = (t, s, on) => `<div class="ag-colrow"><span class="ag-settx"><b>${t}</b><small>${s}</small></span><button class="ag-toggle ${on ? "on" : ""}" role="switch" aria-checked="${on}"></button></div>`;
    const planChap = chapter("Plan", `<div class="ag-colist">${row("Namen an den Sensoren", "Zeigt den Namen unter jedem Symbol", false)}${row("Räume einfärben", "Orange bei Bewegung oder offener Tür, rot beim Alarm", true)}${row("Überwachung des Modus zeigen", "Sensoren, die der gewählte Modus nicht überwacht, bekommen einen gestrichelten Rand", true)}${row("Plan an das dunkle Design anpassen", "Dreht helle Pläne um, damit sie nicht blenden", true)}</div>`);
    const anchor = dlg.querySelector(".ag-dlg-btns");
    anchor.insertAdjacentHTML("beforebegin", planChap);
    // Gruppierung, Sortierung, Spalten und Angaben gelten nur für Liste und Karten: bei "Plan" fallen sie weg
    [...dlg.querySelectorAll("section.ag-chap")].forEach((s) => { const t = s.querySelector(".ag-chap-t")?.textContent || ""; if (/Gruppier|Sortier|Spalten|Angaben/i.test(t)) s.remove(); });
    return 1;
  }
  return 0;
}

const server = await startServer(PORT);
const browser = await launch();
const shots = [];
const SHOT = (o) => `return (${mock.toString()})(r, ${JSON.stringify(o)})`;
const SCREENS = [
  ["1a-ansicht-reiter", { screen: "view" }, [false, true]],
  ["1b-ansicht-reiter-alarm", { screen: "view", alarm: true }, [false, true]],
  ["2-ansicht-etagenwaehler", { screen: "view", variant: "B" }, [false, true]],
  ["3-bearbeiten-sensoren", { screen: "edit", pick: "bewegung_garage", selMark: null }, [false, true]],
  ["3b-bearbeiten-verschieben", { screen: "edit", selMark: "fenster_kueche", selRoom: -1 }, [false, true]],
  ["3c-bearbeiten-raum-ecken", { screen: "edit", selRoom: 1, tool: "select" }, [false, true]],
  ["4-raum-zeichnen-steuerkreuz", { screen: "draw", tool: "poly" }, [false, true]],
  ["5a-stockwerke", { screen: "floors" }, [false, true]],
  ["5b-stockwerk-hinzufuegen", { screen: "addfloor" }, [false, true]],
  ["6-ansicht-fenster", { screen: "viewdlg" }, [false, true]],
];
for (const [name, opts, devices] of SCREENS) {
  for (const mobile of devices) {
    const dark = false;
    const s = await open(browser, { lang: "de", tab: "overview", mobile, theme: dark ? "dark" : "light", size: mobile ? null : { width: 1400, height: opts.screen === "view" ? 1500 : opts.screen === "edit" || opts.screen === "draw" ? 1250 : 1000 } });
    await s.page.waitForTimeout(1300);
    await s.ev(SHOT({ ...opts, mobile }));
    await s.page.waitForTimeout(500);
    const file = `${name}-${mobile ? "handy" : "desktop"}`;
    await s.page.screenshot({ path: `${out}${file}.png` });
    shots.push(file);
    await s.ctx.close();
  }
}
// Dunkles Design: der Plan wird umgedreht (Handy, wie der Nutzer es nutzt)
{
  const s = await open(browser, { lang: "de", tab: "overview", mobile: true, theme: "dark" });
  await s.page.waitForTimeout(1300);
  await s.ev(SHOT({ screen: "view", mobile: true, alarm: false }));
  await s.page.waitForTimeout(500);
  await s.page.screenshot({ path: `${out}7-ansicht-dunkel-handy.png` });
  shots.push("7-ansicht-dunkel-handy");
  await s.ctx.close();
}
await browser.close();
server.close();
console.log(shots.join("\n"));
