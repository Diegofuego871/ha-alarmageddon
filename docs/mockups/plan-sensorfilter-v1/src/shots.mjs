// Mockups (kein Test): Filter der Sensorliste im Plan-Editor (Wunsch des Nutzers, 2026-12-07: "Hier ist nicht ganz klar wie die Filter
// zusammenhängen. Wie kann ich was kombinieren? Zb nicht platziert / alle ... Was auch schön wäre, sofort dynamisch zu sehen, welche zb nicht
// platziert sind mit Hilfe der Anzahl ... Oder wir machen oben einen Tabswitch mit Zahlen und die Filter unten").
// Gezeichnet im echten Panel des Nachbaus (dunkles Theme, grüne Akzentfarbe), die Liste mit erfundenen Daten in der Grösse eines Hauses
// (47 Sensoren, 2 nicht platziert). Nur das Kapitel "Sensoren" wird ersetzt, alles andere ist das Panel von heute.
// Aufruf in tests/panel: node ../../docs/mockups/plan-sensorfilter-v1/src/shots.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open, PORT, R } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = await startServer(PORT);
const browser = await launch();

// Erfundene Sensoren: [Name, Art, Bereich, Stockwerk] (EG = das Stockwerk im Editor, "" = nicht platziert)
const S = [
  ["Haustür", "openings", "Flur", "EG"], ["Terrassentür", "openings", "Wohnzimmer", "EG"], ["Fenster Küche", "openings", "Küche", "EG"],
  ["Fenster Bad", "openings", "Bad", "OG"], ["Fenster Wohnzimmer links", "openings", "Wohnzimmer", "EG"], ["Fenster Wohnzimmer rechts", "openings", "Wohnzimmer", "EG"],
  ["Fenster Schlafzimmer", "openings", "Schlafzimmer", "OG"], ["Fenster Kinderzimmer", "openings", "Kinderzimmer", "OG"], ["Fenster Büro", "openings", "Büro", "OG"],
  ["Fenster Gästezimmer", "openings", "Gästezimmer", ""], ["Kellertür", "openings", "Keller", "UG"], ["Garagentor", "openings", "Garage", "EG"],
  ["Dachfenster", "openings", "Estrich", "OG"], ["Balkontür", "openings", "Schlafzimmer", "OG"],
  ["Bewegung Flur", "motion", "Flur", "EG"], ["Bewegung Treppe", "motion", "Treppe", "EG"], ["Bewegung Wohnzimmer", "motion", "Wohnzimmer", "EG"],
  ["Bewegung Keller", "motion", "Keller", "UG"], ["Bewegung Garage", "motion", "Garage", "EG"], ["Bewegung Büro", "motion", "Büro", "OG"], ["Bewegung Eingang", "motion", "Flur", "EG"],
  ["Wassermelder Bad", "water", "Bad", "OG"], ["Wassermelder Waschküche", "water", "Waschküche", "UG"], ["Wassermelder Küche", "water", "Küche", "EG"],
  ["Kühlschrank Küche Temperatur", "temperature", "Küche", "EG"], ["Gefriertruhe Keller Temperatur", "temperature", "Keller", ""], ["Wohnzimmer Temperatur", "temperature", "Wohnzimmer", "EG"],
  ["Schlafzimmer Temperatur", "temperature", "Schlafzimmer", "OG"], ["Bad Temperatur", "temperature", "Bad", "OG"], ["Büro Temperatur", "temperature", "Büro", "OG"],
  ["Wohnzimmer Luftfeuchtigkeit", "humidity", "Wohnzimmer", "EG"], ["Schlafzimmer Luftfeuchtigkeit", "humidity", "Schlafzimmer", "OG"], ["Bad Luftfeuchtigkeit", "humidity", "Bad", "OG"],
  ["Keller Luftfeuchtigkeit", "humidity", "Keller", "UG"], ["Küche Luftfeuchtigkeit", "humidity", "Küche", "EG"], ["Büro Luftfeuchtigkeit", "humidity", "Büro", "OG"],
  ["Wohnzimmer CO2", "air", "Wohnzimmer", "EG"], ["Schlafzimmer CO2", "air", "Schlafzimmer", "OG"], ["Kinderzimmer CO2", "air", "Kinderzimmer", "OG"], ["Büro CO2", "air", "Büro", "OG"],
  ["Küche Luftqualität", "air", "Küche", "EG"], ["Haustür Schloss", "locks", "Flur", "EG"], ["Kellertür Schloss", "locks", "Keller", "UG"],
  ["Rauchmelder Flur", "other", "Flur", "EG"], ["Rauchmelder Keller", "other", "Keller", "UG"], ["Glasbruch Wohnzimmer", "other", "Wohnzimmer", "EG"], ["Sabotage Zentrale", "other", "Technik", "UG"],
];

// Zustand je Bild: Platzierung ("open", "placed", "all") und Art ("all" oder eine Art)
const SHOTS = [
  ["heute", "a", { place: "all", kind: "temperature" }],
  ["a", "a", { place: "open", kind: "all" }], ["a", "b", { place: "all", kind: "temperature" }],
  ["b", "a", { place: "open", kind: "all" }], ["b", "b", { place: "all", kind: "temperature" }],
  ["c", "a", { place: "all", kind: "all" }], ["c", "b", { place: "all", kind: "temperature" }],
];

const CSS = `
  .mk-n { display: inline-block; min-width: 18px; padding: 0 6px; margin-left: 6px; border-radius: 10px; font-size: 12px; line-height: 18px; text-align: center;
    background: var(--ag-divider); color: var(--ag-text2); font-weight: 600; }
  .ag-seg > button.on .mk-n { background: var(--ag-primary); color: #fff; }
  .mk-seg { margin: 12px 0 4px; }
  .mk-lbl { margin: 12px 2px 6px; }
  .mk-sum { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin: 10px 2px 2px; font-size: 13px; }
  .mk-sum a { color: var(--ag-primary); cursor: pointer; }
  .ag-chip.mk-zero { opacity: .45; }
  .mk-sw { display: flex; align-items: center; justify-content: flex-start; gap: 12px; margin: 12px 2px 4px; }
  .mk-sw > .ag-toggle { margin: 0; flex: none; order: 0; }
  .mk-sw > span { flex: 1 1 auto; text-align: left; }
  .mk-sec { display: flex; align-items: center; gap: 8px; margin: 14px 2px 4px; font-size: 13px; font-weight: 600; color: var(--ag-text2); text-transform: uppercase; letter-spacing: .04em; }
  .mk-sec .ag-ic { color: var(--ag-text3); }
  .mk-sec.open .ag-ic { color: var(--ag-primary); }
  .mk-off small { color: var(--ag-primary); }
  :host([narrow]) .ag-seg.mk-seg > button { font-size: 13px; }
  .mk-top { display: inline-flex; align-items: center; gap: 2px; }
  .mk-top .mk-n { margin-left: 2px; }
`;

for (const [variant, step, state] of SHOTS) {
  for (const mobile of step === "a" ? [false, true] : [true]) {
    const s = await open(browser, mobile
      ? { mobile: true, lang: "de", theme: "dark", query: "&plan=sample", context: { viewport: { width: 390, height: 2200 } } }
      : { lang: "de", theme: "dark", query: "&plan=sample", size: { width: 1400, height: 1500 }, context: { deviceScaleFactor: 2 } });
    await s.sim("window.__systems.forEach((x) => { x.accent = 'green'; }); return 1");
    await s.ev("r.host._fetch(); return 1");
    await s.page.waitForTimeout(400);
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
    await s.tap('[data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit')");
    await s.ev(`const st=document.createElement('style'); st.textContent=${JSON.stringify(CSS)}; r.appendChild(st); return 1`);
    await s.frame.evaluate(async ([R, S, variant, state]) => {
      const r = eval(R);
      const url = performance.getEntriesByType("resource").map((e) => e.name).find((n) => n.includes("/common.js"));
      const { ic, esc, searchField } = await import(url);
      const host = r.host;
      const ed = host.planEdit;
      const t = (k) => host._t(k);
      const LABEL = { openings: t("filterOpenings"), motion: t("filterMotion"), water: t("dcMoisture"), temperature: t("dcTemperature"), humidity: t("dcHumidity"),
        air: t("dcAqi"), locks: t("filterLocks"), other: t("filterOther") };
      const ICON = { openings: "window", motion: "motion", water: "water", temperature: "thermo", humidity: "humidity", air: "gauge", locks: "lockClosed", other: "smoke" };
      const KINDS = Object.keys(LABEL);
      const rows = S.map(([name, kind, area, floor]) => ({ name, kind, area, floor }));
      const inPlace = (x, p) => (p === "all" ? true : p === "open" ? !x.floor : Boolean(x.floor));
      const count = (p, k) => rows.filter((x) => inPlace(x, p) && (k === "all" || x.kind === k)).length;
      const row = (x) => {
        const here = x.floor === "EG";
        const sub = [x.area, here ? t("plPlaced") : x.floor ? `auf ${x.floor === "OG" ? "Obergeschoss" : "Untergeschoss"}` : variant === "heute" ? "" : "nicht platziert"].filter(Boolean).join(" · ");
        return `<div class="ag-pl-row hit ${here ? "done" : ""} ${x.floor ? "" : "mk-off"}"><span class="ag-av">${ic(ICON[x.kind], 18)}</span><span class="tx"><b>${esc(x.name)}</b><small>${esc(sub)}</small></span>
          ${x.floor ? `<span class="ag-pl-placed" style="color:var(--ag-success)" aria-hidden="true">${here ? ic("check", 20) : ""}</span><span class="ag-wf-btns"><button type="button" class="ag-iconbtn">${ic("pencil", 18)}</button></span>` : ""}</div>`;
      };
      const list = (p, k) => rows.filter((x) => inPlace(x, p) && (k === "all" || x.kind === k)).sort((a, b) => Number(Boolean(a.floor)) - Number(Boolean(b.floor)) || a.name.localeCompare(b.name));
      const narrow = host.hasAttribute("narrow");
      const head = `<section class="ag-chap ag-pl-chap"><h3 class="ag-chap-t">${esc(t("plTray"))}<span class="ag-t2">2 nicht platziert</span></h3><p class="ag-chap-h">${esc(t("plTrayTap"))}</p><div class="ag-card ag-pl-box">
        ${searchField("data-mk", "q", "", t("plSearch"), t("clearSearch"))}`;
      const chip = (on, label, n, zero = false) => `<button class="ag-chip ${on ? "on" : ""} ${zero ? "mk-zero" : ""}">${esc(label)} <span class="ag-t2">${n}</span></button>`;
      const kindChips = (p, k, hideZero) => [chip(k === "all", "Alle Arten", count(p, "all")), ...KINDS.map((kk) => [kk, count(p, kk)])
        .filter(([kk, n]) => !hideZero || n || kk === k).map(([kk, n]) => chip(k === kk, LABEL[kk], n, !n))].join("");
      let body = "";
      if (variant === "heute") {
        body = `<div class="ag-pl-btns">${chip(state.place === "open", t("plNotPlaced"), count("open", "all"))}${chip(state.place === "all", t("plAll"), count("all", "all"))}${KINDS.map((kk) => `<button class="ag-chip ${state.kind === kk ? "on" : ""}">${esc(LABEL[kk])}</button>`).join("")}</div>
          <div class="ag-pl-trayrows">${list(state.place, state.kind).map(row).join("")}</div>`;
      } else if (variant === "a") {
        // Symbol mit Zahl oben, Text darunter (wie die Werkzeuge im Editor): "Nicht platziert" mit Zahl passt sonst nicht in ein Drittel der Seitenleiste
        const tab = (key, label, icon) => `<button role="tab" class="${state.place === key ? "on" : ""}" aria-selected="${state.place === key}"><span class="mk-top">${ic(icon, 20)}<span class="mk-n">${count(key, "all")}</span></span><span>${esc(label)}</span></button>`;
        body = `<div class="ag-seg small mk-seg ag-pl-stack" role="tablist" data-seg="mkplace">${tab("open", "Nicht platziert", "crosshairs")}${tab("placed", "Platziert", "check")}${tab("all", "Alle", "groups")}</div>
          <div class="ag-label mk-lbl">Art</div><div class="ag-pl-btns">${kindChips(state.place, state.kind, true)}</div>
          <div class="mk-sum ag-t2"><span>${list(state.place, state.kind).length} von ${rows.length} Sensoren</span>${state.kind !== "all" ? "<a>Art zurücksetzen</a>" : ""}</div>
          <div class="ag-pl-trayrows">${list(state.place, state.kind).map(row).join("")}</div>`;
      } else if (variant === "b") {
        const only = state.place === "open";
        body = `<div class="mk-sw"><button type="button" class="ag-toggle ${only ? "on" : ""}" role="switch" aria-checked="${only}"></button><span>Nur nicht platzierte <span class="ag-t2">(${count("open", "all")})</span></span></div>
          <div class="ag-pl-btns">${kindChips(only ? "open" : "all", state.kind, false)}</div>
          <div class="mk-sum ag-t2"><span>${list(only ? "open" : "all", state.kind).length} von ${rows.length} Sensoren</span></div>
          <div class="ag-pl-trayrows">${list(only ? "open" : "all", state.kind).map(row).join("")}</div>`;
      } else {
        const k = state.kind;
        const sec = (cls, icon, label, items) => (items.length ? `<div class="mk-sec ${cls}">${ic(icon, 18)}<span>${esc(label)}</span><span class="mk-n">${items.length}</span></div>${items.map(row).join("")}` : "");
        const pick = (f) => rows.filter((x) => f(x) && (k === "all" || x.kind === k)).sort((a, b) => a.name.localeCompare(b.name));
        body = `<div class="ag-pl-btns">${[chip(k === "all", "Alle", rows.length), ...KINDS.map((kk) => chip(k === kk, LABEL[kk], count("all", kk)))].join("")}</div>
          <div class="ag-pl-trayrows">${sec("open", "crosshairs", "Nicht platziert", pick((x) => !x.floor))}${sec("", "check", "Auf diesem Stockwerk", pick((x) => x.floor === "EG"))}${sec("", "layers", "Auf anderen Stockwerken", pick((x) => x.floor && x.floor !== "EG"))}</div>`;
      }
      const html = `${head}${body}</div></section>`;
      ed.sideTab = "sensors";
      ed._trayCard = () => html;
      ed.render();
    }, [R, S, variant, state]);
    await s.page.waitForTimeout(900);
    // Ausschnitt: das Kapitel "Sensoren" (am Computer die Seitenleiste mit den Reitern)
    const box = await s.ev(`const sec=[...r.querySelectorAll('#ag-planedit .ag-pl-chap')].find((x)=>x.querySelector('.ag-pl-box')); const tabs=r.querySelector('#ag-planedit .ag-pl-sidetabs');
      const a=(tabs||sec).getBoundingClientRect(), b=sec.getBoundingClientRect(); const list=sec.querySelector('.ag-pl-trayrows'); const rows=[...list.children].slice(0, 9);
      const end=rows.length ? rows[rows.length-1].getBoundingClientRect().bottom : b.bottom; return { x: Math.min(a.left, b.left), y: a.top, w: Math.max(a.width, b.width), h: Math.min(b.bottom, end) - a.top }`);
    const name = `${variant}${step === "b" ? "-2" : ""}-${mobile ? "handy" : "computer"}.png`;
    await s.page.screenshot({ path: join(out, name), clip: { x: Math.max(0, box.x - 10), y: Math.max(0, box.y - 10), width: box.w + 20, height: box.h + 20 } });
    console.log(name, JSON.stringify(box), s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
server.close();
