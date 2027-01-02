// Bilder der README aus dem HA-Nachbau erzeugen (kein Test): `CHROMIUM_PATH=... node readme-shots.mjs`, danach
// `python3 ../../scripts/optimize_images.py` (verkleinert die PNG). Ausgabe: docs/img/<ansicht>-<sprache>.png.
// Nur erfundene Daten (CLAUDE.md): echte Namen aus dem Nachbau werden vor der Aufnahme ersetzt.
// Einzelne Bilder neu aufnehmen (seit 1.58.0): `ONLY=step-wizard,actions node readme-shots.mjs` (die Karten des Dashboards entstehen immer).
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { launch, R } from "./lib.mjs";
import { startServer } from "./server.mjs";

const PORT = 8961;
const out = fileURLToPath(new URL("../../docs/img/", import.meta.url));
mkdirSync(out, { recursive: true });
const server = await startServer(PORT);
// Ohne GPU hat Chromium WebGL nur mit SwiftShader (lib.mjs); sonst entstünden die Bilder plan-3d* still in 2D (Review 2026-12-14, S2-15)
const browser = await launch(["--enable-unsafe-swiftshader"]);

// Ein Ablauf, wie ihn die README beschreibt: Meldung, Sirene ein, drei Minuten warten, Sirene aus
// (Schritte laufen seit 1.10.0 standardmässig weiter: "wait": false; ohne die Angabe zeigte die Karte die Pille "Wartet …")
const FLOW = [
  { type: "notify" },
  { type: "prealarm", players: ["media_player.sonos_kueche"], sound: "pre_beep", volume: 0.3, duration: 20, wait: true },
  { type: "action", action: "siren.turn_on", target: ["siren.flur"], data: {}, restore: true, wait: false },
  { type: "wait", seconds: 180 },
  { type: "action", action: "siren.turn_off", target: ["siren.flur"], data: {}, wait: false },
];
// Aktionen beim Scharfschalten (1.14.0): ein kurzer Aktivierungston
const ARMED = [{ type: "chime", players: ["media_player.sonos_kueche"], sound: "tone_rise", duration: 3, volume: null, wait: false }];
// Aktionen beim Deaktivieren (1.27.0): ein kurzer Deaktivierungston
const DISARMED = [{ type: "dechime", players: ["media_player.sonos_kueche"], sound: "off_fall", duration: 3, volume: null, wait: false }];
// Aktionen nach dem Quittieren: das Licht im Flur wieder aus
const AFTER = [{ type: "action", action: "light.turn_off", target: ["light.flur"], data: {}, restore: false, wait: false }];

async function shot(lang, name, opts = {}) { if (!process.env.ONLY || process.env.ONLY.split(",").includes(name)) return shotNow(lang, name, opts); }
async function shotNow(lang, name, { mobile = false, tab = "overview", prepare, height = 760, scrollTo = null, query = "" } = {}) {
  const ctx = await browser.newContext(mobile
    ? { viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
    : { viewport: { width: 1180, height }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.addInitScript((t) => localStorage.setItem("alarmageddon.tab", t), tab);
  await page.goto(`http://127.0.0.1:${PORT}/ha-sim.html?lang=${lang}&theme=light${query}`);
  const frameEl = await page.waitForSelector("#panel-frame");
  const frame = await frameEl.contentFrame();
  await frame.waitForFunction(new Function(`const r=${R}; return r && r.querySelector(".ag-view")`), null, { timeout: 10000 });
  // Der Ablauf der README
  await page.evaluate(([flow, after, armed, disarmed]) => {
    for (const s of window.__systems) {
      s.workflows = { home: flow, away: flow };
      s.workflows_after = { home: after, away: after };
      s.workflows_armed = { home: armed, away: armed };
      s.workflows_disarmed = { home: disarmed, away: disarmed };
    }
  }, [FLOW, AFTER, ARMED, DISARMED]);
  await frame.evaluate(() => document.querySelector("alarmageddon-panel")._fetch());
  await page.waitForTimeout(400);
  if (prepare) await prepare({ page, frame });
  await page.waitForTimeout(600);
  // Auf den Inhalt rollen, um den es im Bild geht (der feste Kopf des Panels bleibt sichtbar)
  if (scrollTo) await frame.evaluate((sel) => {
    const el = document.querySelector("alarmageddon-panel").shadowRoot.querySelector(sel);
    if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 190);
  }, scrollTo);
  await page.waitForTimeout(300);
  await frame.evaluate((lang) => {
    const root = document.querySelector("alarmageddon-panel").shadowRoot;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    // Keine Herstellernamen im Bild (CLAUDE.md, "Neutrale Texte"): der Lautsprecher des Nachbaus heisst neutral
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeValue.includes("Sonos")) node.nodeValue = node.nodeValue.replaceAll("Sonos", lang === "de" ? "Lautsprecher" : "Speaker");
      // Integrationen nennt die Liste des Einrichtungsassistenten; ein Hersteller steht dort neutral als Technik
      if (node.nodeValue.includes("Shelly")) node.nodeValue = node.nodeValue.replaceAll("Shelly", lang === "de" ? "WLAN" : "Wi-Fi");
    }
  }, lang);
  await frameEl.screenshot({ path: `${out}${name}-${lang}.png` });
  console.log(`${name}-${lang}.png`);
  await ctx.close();
}

// Ein Element knapp unter die feste Leiste rollen (index: das wievielte Element mit diesem Selektor)
const toElement = (frame, selector, index = 0, gap = 12) => frame.evaluate(([sel, i, space]) => {
  const r = document.querySelector("alarmageddon-panel").shadowRoot;
  const el = r.querySelectorAll(sel)[i];
  // Unter der Leiste der Konfiguration klebt auf dem Desktop auch die Karte "Einstellungen pro Modus": die untere der beiden zählt
  // (mehrmals: erst nach dem Rollen steht fest, wo die klebenden Leisten liegen)
  for (let pass = 0; pass < 4; pass++) {
    const bottom = Math.max(...[".ag-cfg", ".ag-wf-head .ag-tools"].map((b) => r.querySelector(b)?.getBoundingClientRect().bottom ?? 0));
    r.host._content.scrollTop += el.getBoundingClientRect().top - (bottom + space);
  }
}, [selector, index, gap]);
// Die Übersicht so rollen, dass die klebende Leiste (Suche, Filter, Schalter) oben steht und der Plan gleich darunter beginnt
const toTools = (frame) => frame.evaluate(() => {
  const r = document.querySelector("alarmageddon-panel").shadowRoot;
  for (let pass = 0; pass < 3; pass++) r.host._content.scrollTop += r.querySelector(".ag-ov-tools").getBoundingClientRect().top;
});
const click = (sel) => ({ frame }) => frame.evaluate((s) => document.querySelector("alarmageddon-panel").shadowRoot.querySelector(s)?.click(), sel);
for (const lang of ["en", "de"]) {
  await shot(lang, "overview");
  // Plan (1.112.0): Ansicht mit gefärbten Räumen, Bearbeiten mit gewähltem Raum und Steuerkreuz, Ansicht auf dem Handy. Die Namen des Beispielplans sind
  // deutsch; im englischen Bild stehen englische (der Nachbau ändert den Plan wie ein anderes Gerät: `__setPlans`).
  const planNames = (l) => async ({ page, frame }) => {
    // Nur Sensoren, die der Nachbau kennt (sonst stünde auf dem Plan ein Symbol "nicht mehr in einer Anlage"); englische Namen im englischen Bild
    const known = await frame.evaluate(() => [...document.querySelector("alarmageddon-panel").list.members().keys()]);
    const names = { fl_aaaaaaaa0001: ["Basement", "B"], fl_aaaaaaaa0002: ["Ground floor", "GF"], fl_aaaaaaaa0003: ["Garage", "GA"] };
    const rooms = { Heizraum: "Boiler room", Flur: "Hall", "Küche": "Kitchen", Wohnzimmer: "Living room", Bad: "Bathroom" };
    await page.evaluate(([n, r, k, en]) => {
      const have = new Set(k);
      const floors = window.__planGet().floors.map((f) => ({ ...f, name: en ? n[f.id][0] : f.name, short: en ? n[f.id][1] : f.short,
        marks: f.marks.filter((m) => have.has(m.e)), rooms: f.rooms.map((x) => ({ ...x, name: en ? r[x.name] || x.name : x.name, sensors: x.sensors.filter((e) => have.has(e)) })) }));
      window.__setPlans(floors);
    }, [names, rooms, known, l !== "de"]);
  };
  const planOpen = (l, edit) => async (ctx) => {
    await planNames(l)(ctx);
    await ctx.frame.evaluate(() => { const p = document.querySelector("alarmageddon-panel"); p._fetch(); p.shadowRoot.querySelector('[data-list-layout="plan"]')?.click(); });
    await ctx.page.waitForTimeout(900);
    if (!edit) return;
    await ctx.frame.evaluate(() => document.querySelector("alarmageddon-panel").shadowRoot.querySelector('[data-pv="edit"]')?.click());
    await ctx.page.waitForTimeout(700);
    // Den Raum "Küche" wählen: wie ein Tipp darauf (Zustand des Entwurfs, dann neu zeichnen)
    await ctx.frame.evaluate(() => { const ed = document.querySelector("alarmageddon-panel").planEdit; const room = ed.draft.floors.find((f) => f.id === ed.floorId).rooms.find((x) => x.id === "rm_aaaaaaaa0022"); ed.sel = { kind: "room", id: room.id, corner: null }; ed.render(); });
    await ctx.page.waitForTimeout(500);
  };
  await shot(lang, "plan", { height: 900, query: "&plan=sample", prepare: async (ctx) => { await planOpen(lang, false)(ctx); await toTools(ctx.frame); } });
  await shot(lang, "plan-edit", { height: 1000, query: "&plan=sample", prepare: planOpen(lang, true) });
  await shot(lang, "plan-mobile", { mobile: true, query: "&plan=sample", prepare: async (ctx) => { await planOpen(lang, false)(ctx); await toTools(ctx.frame); } });
  // 2.17.0 (Wunsch des Nutzers 2026-12-14: das Handbuch mit allen Bildern überarbeiten): das 3D-Modell in der Übersicht und das Fenster "3D-Modell bearbeiten"
  await shot(lang, "plan-3d", { height: 900, query: "&plan=sample&plan3d=1", prepare: async (ctx) => {
    await planOpen(lang, false)(ctx);
    await toTools(ctx.frame);
    await ctx.page.waitForTimeout(2500);
    if (!(await ctx.frame.evaluate(() => document.querySelector("alarmageddon-panel").plan.scene?.ok === true))) throw new Error("plan-3d: kein WebGL, das Bild wäre 2D");
  } });
  await shot(lang, "plan-3d-edit", { height: 1000, query: "&plan=sample&plan3d=1", prepare: async (ctx) => {
    await planOpen(lang, true)(ctx);
    await ctx.frame.evaluate(() => { const p = document.querySelector("alarmageddon-panel"); const f = p.planEdit.draft.floors.find((x) => x.model?.on) || p.planEdit.floor(); p.planEdit.sel = null; p.plan3dEdit.open(f.id); });
    await ctx.page.waitForTimeout(2500);
    // Kein Fokusrahmen im Bild (das Fenster setzt den Fokus beim Öffnen auf das erste Werkzeug)
    await ctx.frame.evaluate(() => document.querySelector("alarmageddon-panel").shadowRoot.activeElement?.blur());
  } });
  await shot(lang, "sensors", { tab: "config" });
  // Der Ablauf des Alarms (seit 1.58.0 nur das Kapitel "Bei einem Alarm": die README ist kurz, das Bild auch)
  await shot(lang, "actions", { tab: "config", height: 1280, prepare: async ({ page, frame }) => {
    await click('[data-sub="actions"]')({ frame });
    await page.waitForTimeout(800);
    await toElement(frame, ".ag-wf-line.ag-wf-main"); // ab "Alarm beginnt": die Schritte des Alarms
  } });
  // Aktions-Gruppe (1.59.0): eine Gruppe "bis deaktiviert" im Ablauf des Alarms, mit einem Blinklicht (Handbuch)
  await shot(lang, "group", { tab: "config", height: 1520, prepare: async ({ page, frame }) => {
    await click('[data-sub="actions"]')({ frame });
    await page.waitForTimeout(800);
    await frame.evaluate((name) => {
      const a = document.querySelector("alarmageddon-panel").actions;
      a.ensureDraft();
      const light = (action) => ({ type: "action", action: `light.${action}`, target: ["light.flur"], data: {}, restore: action === "turn_on", wait: false });
      a._setSteps([{ type: "notify" }, { type: "group", name, mode: "until_disarmed", count: 2, seconds: 60, wait: false, steps: [light("turn_on"), { type: "wait", seconds: 2 }, light("turn_off"), { type: "wait", seconds: 2 }] }], "main");
      a.render();
    }, lang === "de" ? "Licht blinken" : "Flash the light");
    await page.waitForTimeout(400);
    await toElement(frame, ".ag-wf-line.ag-wf-main");
  } });
  // Blinken mit Farbe und die Auswahl vor dem Test (2.43.0, Handbuch)
  await shot(lang, "blink", { tab: "config", height: 1080, query: "&rgb=1", prepare: async ({ page, frame }) => {
    await click('[data-sub="actions"]')({ frame });
    await page.waitForTimeout(800);
    await frame.evaluate(() => {
      const a = document.querySelector("alarmageddon-panel").actions;
      a.ensureDraft();
      a._setSteps([{ type: "action", action: "light.turn_on", target: ["light.flur"], data: { rgb_color: [255, 0, 0] }, restore: true, wait: false, blink: { every: 2, seconds: 0 } }], "main");
      a.render();
    });
    await click('.ag-wf-main > .ag-wf-step [data-wf="edit"]')({ frame });
    await page.waitForTimeout(500);
    await frame.evaluate(() => { const r = document.querySelector("alarmageddon-panel").shadowRoot; r.querySelector('#ag-step [data-value="blink"]').scrollIntoView({ block: "start" }); r.activeElement?.blur(); });
    await page.waitForTimeout(400);
  } });
  await shot(lang, "test-pick", { tab: "config", height: 860, prepare: async ({ page, frame }) => {
    await click('[data-sub="actions"]')({ frame });
    await page.waitForTimeout(800);
    await click('.ag-foot [data-wf="test"]')({ frame });
    await page.waitForTimeout(400);
    await click('#ag-testrun [data-phase="alarm"] .ag-tr-row:last-of-type')({ frame });
    await frame.evaluate(() => document.querySelector("alarmageddon-panel").shadowRoot.activeElement?.blur());
    await page.waitForTimeout(400);
  } });
  // Kapitel "Bei einem stillen Alarm" (1.62.0) mit der festen Meldung und einer Aktion, darüber die feste Meldung "Scharf geschaltet" (Handbuch)
  await shot(lang, "silent", { tab: "config", height: 1240, prepare: async ({ page, frame }) => {
    await click('[data-sub="actions"]')({ frame });
    await page.waitForTimeout(800);
    await frame.evaluate(() => {
      const a = document.querySelector("alarmageddon-panel").actions;
      const d = a.ensureDraft();
      a._setSteps([{ type: "action", action: "light.turn_on", target: ["light.flur"], data: {}, restore: false, wait: false }], "report");
      d.notices[a.trigger].armed = { ...d.notices[a.trigger].armed, enabled: true };
      a.render();
    });
    await page.waitForTimeout(400);
    await toElement(frame, ".ag-wf-line.ag-wf-armed");
  } });
  // Die drei Schritte der README (1.58.0), alle auf dem Handy und gleich hoch: Sensoren wählen, Alarm festlegen, scharf schalten ("mobile")
  // Seit 1.69.0 zeigt der erste Schritt den Einrichtungsassistenten (Schritt "Sensoren"); dazu das Bild des Rundgangs am Computer beim Schritt
  // "Zuordnung und Eingang" mit der Schrittliste
  await shot(lang, "step-wizard", { mobile: true, query: "&wizard=open&wzstep=sensors" });
  await shot(lang, "wizard", { height: 860, query: "&wizard=open&wzstep=zones" });
  await shot(lang, "step-actions", { mobile: true, tab: "config", prepare: async ({ page, frame }) => {
    await click('[data-sub="actions"]')({ frame });
    await page.waitForTimeout(800);
    await toElement(frame, ".ag-wf-line.ag-wf-main", 0, 0); // ab "Alarm beginnt": die Schritte des Alarms
  } });
  // Das Kapitel "Beim Deaktivieren" liegt ganz unten: eigenes Bild, bis ans Ende der Seite gerollt
  // Seit 1.62.0 ist das Kapitel länger (feste Meldung "Deaktiviert"): höher, damit Überschrift und Liste ganz unter die festen Leisten passen
  await shot(lang, "actions-disarm", { tab: "config", height: 1000, prepare: async ({ page, frame }) => {
    await click('[data-sub="actions"]')({ frame });
    await page.waitForTimeout(800);
    // Die Überschrift des letzten Kapitels knapp unter die feste Leiste rollen (sonst verdeckt sie die Leiste)
    await frame.evaluate(() => {
      const r = document.querySelector("alarmageddon-panel").shadowRoot;
      const chap = [...r.querySelectorAll(".ag-wf-chap")].pop();
      // Beide festen Leisten zählen: die der Konfiguration und die mit "Einstellungen pro Modus" (sonst liegt die Überschrift darunter)
      const bottom = Math.max(...[".ag-cfg", ".ag-wf-head"].map((b) => r.querySelector(b)?.getBoundingClientRect().bottom ?? 0));
      r.host._content.scrollTop += chap.getBoundingClientRect().top - (bottom + 12);
    });
    await page.waitForTimeout(300);
    const where = await frame.evaluate(() => {
      const r = document.querySelector("alarmageddon-panel").shadowRoot;
      const chap = [...r.querySelectorAll(".ag-wf-chap")].pop().getBoundingClientRect().top;
      const bottom = Math.max(...[".ag-cfg", ".ag-wf-head"].map((b) => r.querySelector(b)?.getBoundingClientRect().bottom ?? 0));
      return { chap: Math.round(chap), bottom: Math.round(bottom) };
    });
    if (where.chap < where.bottom) throw new Error(`actions-disarm: die Überschrift liegt unter der festen Leiste ${JSON.stringify(where)}`);
  } });
  // Eigene Töne (1.39.0): das Kapitel in Konfiguration › Anlage, mit einem hochgeladenen Ton
  await shot(lang, "sounds", { tab: "config", height: 800, query: "&sounds=1", prepare: async ({ page, frame }) => {
    await click('[data-sub="system"]')({ frame });
    await page.waitForTimeout(800);
    // Die Überschrift des Kapitels knapp unter die feste Leiste rollen
    await frame.evaluate(() => {
      const r = document.querySelector("alarmageddon-panel").shadowRoot;
      const chap = r.querySelector('[data-sys="cs-open"]').closest(".ag-chap"); // seit 1.56.0 Zusammenfassung mit Knöpfen, die Liste liegt im Fenster
      const bar = r.querySelector(".ag-cfg");
      r.host._content.scrollTop += chap.getBoundingClientRect().top - (bar.getBoundingClientRect().bottom + 12);
    });
  } });
  // Routinen (1.44.0): das Kapitel in Konfiguration › Anlage mit den Routinen des Nachbaus (Zeit und Gerät, Und/Oder)
  await shot(lang, "routines", { tab: "config", height: 800, prepare: async ({ page, frame }) => {
    await click('[data-sub="system"]')({ frame });
    await page.waitForTimeout(800);
    await frame.evaluate(() => {
      const r = document.querySelector("alarmageddon-panel").shadowRoot;
      const chap = r.querySelector(".ag-rt").closest(".ag-chap");
      const bar = r.querySelector(".ag-cfg");
      r.host._content.scrollTop += chap.getBoundingClientRect().top - (bar.getBoundingClientRect().bottom + 12);
    });
    // Die Liste der Routinen liegt seit 1.55.0 im Fenster: fürs Bild öffnen
    await click('[data-sys="rt-open"]')({ frame });
    await page.waitForTimeout(500);
  } });
  // Überwachung (1.48.0): der Reiter mit den Regeln (Nachbau mit ?monitor=1: Kühlschrank zu warm, Tür offen)
  await shot(lang, "monitor", { tab: "config", height: 1250, query: "&monitor=1", prepare: async ({ page, frame }) => {
    await click('[data-sub="actions"]')({ frame });
    await page.waitForTimeout(600);
    await click('[data-trigger="monitor"]')({ frame });
    await page.waitForTimeout(800);
  } });
  // Beendete Alarme sind zugeklappt (1.17.9): fürs Bild den neuesten aufklappen
  // Alarm mit zwei Phasen (2.46.0): Voralarm in der Eingangsverzögerung, danach der Alarm; neutraler Name des Medienplayers
  await shot(lang, "log", { tab: "log", height: 1060, prepare: async ({ page, frame }) => {
    await page.evaluate(() => {
      window.__setState("media_player.sonos_kueche", "idle", { friendly_name: "Lautsprecher Küche" });
      const t0 = Date.now() - 26 * 60e3;
      const at = (s) => new Date(t0 + s * 1000).toISOString();
      const door = "binary_sensor.haustuer", hall = "binary_sensor.bewegung_flur", player = ["media_player.sonos_kueche"];
      window.__moreRecordings = [{ id: at(0), start: at(0), end: at(126), ended_by: "Leo", mode: "away", sensor: door, entries: [
        { t: at(0), kind: "sensor", sensor: door, to: "on" }, { t: at(0), kind: "state", state: "pending", sensor: door },
        { t: at(0.1), kind: "step", step: "prealarm", sound: "warning", targets: player, test: false }, { t: at(12), kind: "sensor", sensor: hall, to: "on" },
        { t: at(45), kind: "state", state: "triggered", sensor: door }, { t: at(45), kind: "notified", type: "triggered" },
        { t: at(45.2), kind: "step", step: "sound", sound: "siren", targets: player, test: false }, { t: at(46), kind: "step", step: "action", action: "light.turn_on", targets: ["light.flur"], test: false },
        { t: at(58), kind: "sensor", sensor: hall, to: "off" }, { t: at(95), kind: "sensor", sensor: door, to: "off" }, { t: at(126), kind: "state", state: "disarmed", by: "Leo" }] }];
    });
    await frame.evaluate(() => document.querySelector("alarmageddon-panel").log.load());
    await click('[data-alarm="true"] .ag-inc-head')({ frame });
  } });
  // Kameras (2.48.0): Reiter der Übersicht, Kapitel und Film im Protokoll; gezeichnete, erfundene Bilder
  await shot(lang, "cameras", { height: 345, query: "&cams=1", prepare: async ({ page, frame }) => {
    await click('[data-list-layout="cameras"]')({ frame });
    await page.waitForTimeout(1500);
    await toTools(frame);
    await page.waitForTimeout(700);
  } });
  await shot(lang, "cameras-config", { tab: "config", height: 1150, query: "&cams=1", prepare: async ({ page, frame }) => {
    // Alle Kameras mit Videostrom: der Takt für einzelne Bilder (2.60.0) ist der Sonderfall, nicht das Bild für die README
    await frame.evaluate(() => { for (const s of Object.values(document.querySelector("alarmageddon-panel").hass?.states || document.querySelector("alarmageddon-panel")._hass.states)) if (s.entity_id.startsWith("camera.")) s.attributes.supported_features = 2; });
    await click('[data-sub="system"]')({ frame });
    await page.waitForTimeout(500);
    await click('.ag-cams [data-cam="open"]')({ frame });
    await click('#ag-camlist [data-cam="tab"][data-v="set"]')({ frame });
    await page.waitForTimeout(900);
  } });
  // Aktion "Kamerabilder ans Handy" (2.51.0): das Fenster mit Kameras, Anzahl, Abstand und Empfängern
  await shot(lang, "camera-action", { mobile: true, tab: "config", query: "&cams=1", prepare: async ({ page, frame }) => {
    await click('[data-sub="actions"]')({ frame });
    await page.waitForTimeout(800);
    await click('.ag-wf-main > .ag-wf-plus .ag-wf-add')({ frame });
    await page.waitForTimeout(300);
    await click('#ag-step [data-kind="camera"]')({ frame });
    await frame.evaluate(() => document.querySelector("alarmageddon-panel").shadowRoot.activeElement?.blur());
    await page.waitForTimeout(900);
  } });
  // PastVision im Live-Fenster (2.50.0; seit 2.60.0 statt des Live-Bilds): oben die kleinen Bilder aller Kameras, darunter der Film der letzten 30 Sekunden
  await shot(lang, "camera-pastvision", { mobile: true, tab: "config", query: "&cams=1", prepare: async ({ page, frame }) => {
    await click('[data-sub="system"]')({ frame });
    await page.waitForTimeout(500);
    await click('.ag-cams [data-cam="open"]')({ frame });
    await click('#ag-camlist [data-cam="live"]')({ frame });
    await page.waitForTimeout(1200);
    await click('#ag-camlive [data-cam="past"]')({ frame });
    await page.waitForTimeout(1000);
    for (let i = 0; i < 12; i += 1) await click('#ag-camlive [data-film-act="next"]')({ frame });
    await page.waitForTimeout(900);
  } });
  await shot(lang, "camera-film", { tab: "log", height: 1150, query: "&cams=1", prepare: async ({ page, frame }) => {
    await page.waitForTimeout(600);
    await click('.ag-inc:has(.ag-tag.cam) .ag-inc-head')({ frame });
    await page.waitForTimeout(1200);
    await click('[data-film-act="prev"]')({ frame });
    await toElement(frame, ".ag-film", 0, 345); // Kopf und Filter des Protokolls kleben darüber
    await page.waitForTimeout(700);
  } });
  await shot(lang, "mobile", { mobile: true });
  // Sensoransicht einer Tür über 7 Tage (1.9.0)
  await shot(lang, "sensor", { height: 900, prepare: async ({ page, frame }) => {
    await frame.evaluate(() => document.querySelector("alarmageddon-panel").sensorView.open("binary_sensor.haustuer"));
    await page.waitForTimeout(500);
    await frame.evaluate(() => document.querySelector("alarmageddon-panel").shadowRoot.querySelector('#ag-sensor .ag-sv-range [data-hours="168"]')?.click());
    await page.waitForTimeout(500);
  } });
  // Selbsttest (1.65.0): das Fenster mit den Befunden des Nachbaus (?selftest=problems), der erste aufgeklappt
  await shot(lang, "selftest", { height: 900, query: "&selftest=problems", prepare: async ({ page, frame }) => {
    await click('.ag-status [data-st="open"]')({ frame });
    await page.waitForTimeout(500);
  } });
  // HealthCheck (1.65.0): das Kapitel in Konfiguration › Anlage (Selbsttest, Abstand, drei Dienste) und das Fenster mit der Liste. Erfundene
  // Adressen des Nachbaus (?hc=sample), alle Lebenszeichen in Ordnung (wie es zum Selbsttest ohne Probleme passt)
  const hcPrepare = (list) => async ({ page, frame }) => {
    await page.evaluate(() => { for (const h of window.__healthchecks) h.status = { at: h.status?.at || new Date(Date.now() - 4 * 60e3).toISOString(), sent: "ok", result: "ok", code: 200, test: false }; });
    await frame.evaluate(() => document.querySelector("alarmageddon-panel")._fetch());
    await click('[data-sub="system"]')({ frame });
    await page.waitForTimeout(800);
    await toElement(frame, ".ag-chap:has(.ag-health)", 0, 18);
    if (list) {
      await click('.ag-hcsum [data-hc="open"]')({ frame });
      await page.waitForTimeout(600);
    }
  };
  await shot(lang, "healthcheck", { tab: "config", height: 720, query: "&hc=sample", prepare: hcPrepare(false) });
  await shot(lang, "healthcheck-list", { tab: "config", height: 760, query: "&hc=sample", prepare: hcPrepare(true) });
  // Protokoll eines Dienstes (1.68.0): über der Liste, "1 Tag" mit Herzschlag, Band und Ereignissen (erfundener Verlauf des Nachbaus)
  await shot(lang, "healthcheck-log", { tab: "config", height: 860, query: "&hc=sample", prepare: async (ctx) => {
    await hcPrepare(true)(ctx);
    await click('#ag-hclist [data-hc-row="a1b2c3d4e5f6"] [data-hc="log"]')(ctx);
    await ctx.page.waitForTimeout(900);
  } });
  // Einstellungen eines Sensors (1.87.0): "Muss beim Scharfschalten geschlossen sein" (1.89.0 bis 1.91.x mit "Umgehen" eingerückt darunter), "Muss
  // beim Scharfschalten erreichbar sein", seit 1.92.0 "Eigene Eingangsverzögerung" mit dem Text in der Flucht der übrigen Zeilen (Handbuch)
  await shot(lang, "sensor-options", { tab: "config", height: 900, prepare: async ({ page, frame }) => {
    await click('[data-sub="sensors"]')({ frame });
    await page.waitForTimeout(600);
    await click('[data-sen="detail"][data-ent="binary_sensor.haustuer"]')({ frame });
    await page.waitForTimeout(600);
  } });
  // Voreinstellungen auf Sensoren anwenden (1.91.0, Handbuch): sieben Sensoren mit abweichenden eigenen Werten in zwei Anlagen (erfundene Daten wie
  // in der Suite presetapply-e2e), Fenster Bad abgewählt (die Art "Fenster" halb gewählt)
  await shot(lang, "presets-apply", { tab: "config", height: 1000, prepare: async ({ page, frame }) => {
    await page.evaluate(() => {
      const [H, G] = window.__systems;
      H.sensor_options = { "binary_sensor.haustuer": { arm_on_close: false, entry_delay: 45 }, "binary_sensor.terrassentuer": { offline_alarm: true },
        "binary_sensor.fenster_kueche": { open_ok: true }, "binary_sensor.fenster_bad": { confirm: true }, "binary_sensor.bewegung_flur": { confirm: true },
        "binary_sensor.rauchmelder_flur": { always: true }, "binary_sensor.wasser_keller": { report_only: true } };
      H.sensor_modes = { away: { "binary_sensor.fenster_kueche": { reachable: false } } };
      G.sensor_options = { "binary_sensor.bewegung_garage": { reachable: false } };
    });
    await frame.evaluate(() => document.querySelector("alarmageddon-panel")._fetch());
    await click('[data-sub="sensors"]')({ frame });
    await page.waitForTimeout(600);
    await click('[data-sen="presets"]')({ frame });
    await page.waitForTimeout(500);
    await click('#ag-presets [data-sen="papply-open"]')({ frame });
    await page.waitForTimeout(500);
    await click('#ag-papply [data-sen="papply-toggle"][data-key="e_haus|binary_sensor.fenster_bad"]')({ frame });
  } });
  // Störungsmeldungen (1.87.0): mit "Weiterer Sensor während eines Alarms" und "Codes nach Fehleingaben gesperrt" (Handbuch)
  await shot(lang, "notifications", { tab: "config", height: 900, prepare: async ({ page, frame }) => {
    await click('[data-sub="notify"]')({ frame });
    await page.waitForTimeout(800);
    await toElement(frame, ".ag-chap:has(.ag-ntk)", 0, 18);
  } });
  // Kapitel "Nach einem Alarm" (1.87.0) mit eingeschaltetem Nachalarm (Handbuch); seit 1.89.0 mit "Einstellungen pro Modus" und den Reitern
  await shot(lang, "after-alarm", { tab: "config", height: 800, prepare: async ({ page, frame }) => {
    // Gespeichert eingeschaltet (nicht als Entwurf: sonst zeigte das Bild "Noch nicht gespeichert")
    await page.evaluate(() => {
      for (const s of window.__systems) {
        Object.assign(s, { realarm_enabled: true, realarm_count: 3, realarm_per_mode: true,
          realarm_scopes: { home: { enabled: true, count: 3 }, away: { enabled: true, count: 3 }, night: { enabled: false, count: 3 }, always: { enabled: true, count: 2 } } });
      }
    });
    await frame.evaluate(() => document.querySelector("alarmageddon-panel")._fetch());
    await page.waitForTimeout(400);
    await click('[data-sub="system"]')({ frame });
    await page.waitForTimeout(800);
    await toElement(frame, '.ag-chap:has([data-sys="realarm"])', 0, 18);
  } });
  // Kapitel "Codes" (1.88.0): Zusammenfassung, "Scharfschalten", "Moduswechsel" und "Quittieren verlangt den Code" (Handbuch); seit 1.90.0 ohne
  // Hauptcode, mit drei Codes pro Person und den Symbolen oben links
  await shot(lang, "codes", { tab: "config", height: 750, prepare: async ({ page, frame }) => {
    await page.evaluate(() => {
      const sys = window.__systems[0];
      sys.codes.push({ id: "c_marco", name: "Marco", user_id: "u_leo" }, { id: "c_lena", name: "Lena", user_id: null });
      Object.assign(sys.pcodes, { c_marco: "5791", c_lena: "8642" });
    });
    await frame.evaluate(() => document.querySelector("alarmageddon-panel")._fetch());
    await click('[data-sub="system"]')({ frame });
    await page.waitForTimeout(800);
    await toElement(frame, '.ag-chap:has([data-sys="modecode"])', 0, 18);
  } });
  // Konfiguration › Anlage (1.94.0): Kapitel "Allgemein" (Name, Akzentfarbe, Plan, Sprache) mit der Karte des Einrichtungsassistenten ("Fortsetzen", "Nicht mehr anzeigen").
  // Die übrigen Kapitel sind ausgeblendet, damit die feste Fusszeile nichts Halbes abschneidet; "verschoben bis" steht auf morgen (ein erfundener Zeitpunkt, den die Karte so zeigt)
  const tomorrow = new Date(Date.now() + 86400e3).toISOString().slice(0, 10);
  await shot(lang, "general", { tab: "config", height: 860, query: `&wizard=later&wzstep=notify&wzuntil=${tomorrow}`, prepare: async ({ page, frame }) => {
    await click('[data-sub="system"]')({ frame });
    await page.waitForTimeout(800);
    await frame.evaluate(() => {
      const r = document.querySelector("alarmageddon-panel").shadowRoot;
      for (const c of r.querySelectorAll(".ag-chap")) c.hidden = !(c.querySelector(".ag-namerow") || c.querySelector(".ag-wzrow"));
      r.host._content.scrollTop = 0;
    });
  } });
  // Danger Zone (1.93.0): "Zurücksetzen" und "Anlage löschen" in einem roten Rahmen; die deaktivierte Anlage "Garage", sonst sind beide Knöpfe gesperrt
  await shot(lang, "danger-zone", { tab: "config", height: 590, prepare: async ({ page, frame }) => {
    await frame.evaluate(() => {
      const sel = document.querySelector("alarmageddon-panel").shadowRoot.querySelector('select[data-act="system"]');
      sel.value = "e_garage";
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await page.waitForTimeout(500);
    await click('[data-sub="system"]')({ frame });
    await page.waitForTimeout(800);
    await frame.evaluate(() => {
      const r = document.querySelector("alarmageddon-panel").shadowRoot;
      for (const c of r.querySelectorAll(".ag-chap")) c.hidden = !c.classList.contains("ag-chap-danger");
      r.host._content.scrollTop = 0;
    });
  } });
  // Alarm auf dem Handy: rotes Band, Kachel mit Auslöser und "scharf seit … von …" (1.11.0)
  await shot(lang, "alarm", { mobile: true, prepare: async ({ page }) => {
    await page.evaluate(() => window.__setState("alarm_control_panel.haus", "triggered", { arm_mode: "away", changed_by: "Leo", armed_by: "Leo", armed_at: new Date(Date.now() - 95 * 60e3).toISOString(), triggered_by: "binary_sensor.haustuer", deadline: null }));
  } });
}
// Dashboard-Karten (1.34.0): Bedienteil und Status nebeneinander in einem Dashboard (sim/card-sim.html)
for (const lang of ["en", "de"]) {
  const ctx = await browser.newContext({ viewport: { width: 780, height: 300 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${PORT}/card-sim.html?lang=${lang}&theme=light&status=warn`);
  await page.waitForFunction(() => window.__ready);
  // Seit 1.89.0 stimmig: die Statuskarte nennt "Fenster Bad" nicht erreichbar, also ist die Anlage dafür nicht bereit (Fenster: "Muss beim
  // Scharfschalten erreichbar sein", seit 1.87.0). Bis 1.88.0 zeigte das Bild "Bereit für" mit zwei Häkchen daneben
  await page.evaluate(() => {
    for (const m of ["home", "away"]) window.__setState(`binary_sensor.wohnung_ready_to_arm_${m}`, "off", { blocking_sensors: [], unreachable_sensors: ["binary_sensor.fenster_bad"] });
  });
  await page.waitForTimeout(500);
  await (await page.$("#dash")).screenshot({ path: `${out}cards-${lang}.png` });
  console.log(`cards-${lang}.png`);
  await ctx.close();
}
await browser.close();
server.close();
