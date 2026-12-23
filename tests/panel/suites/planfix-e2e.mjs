// Review 2026-12-14, Runde 2 (Plan-Editor): das X im Suchfeld des Fensters einer Form (PPLAN-1), Fusszeile nach Pfeiltasten (PPLAN-2), "Neu zeichnen"
// überlebt das Schliessen nicht (PPLAN-3), Vorschau eines eben hochgeladenen Bildes bleibt (PPLAN-5), ein anderes Planbild nimmt die Korrekturen des
// 3D-Modells weg (PPLAN-6), Höhe wie der Server (PPLAN-7), das Planbild bleibt beim Ziehen dasselbe Element (PPLAN-10), Grenze der Sensoren je Form im
// Fenster (PPLAN-11), Namen wie der Server verglichen (PPLAN-12). Je Sprache, Computer und Handy (390 x 844).
import zlib from "node:zlib";
import { check, done, launch, open } from "../lib.mjs";

// Ein gültiges PNG ohne Bibliothek (Muster aus Linien), damit der Test echte Bilder hochlädt
const CRC = Array.from({ length: 256 }, (_x, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]); const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body)); return Buffer.concat([len, body, crc]); };
function png(w, h) {
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  const rows = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3; const line = x % 50 < 2 || y % 50 < 2; rows[o] = rows[o + 1] = rows[o + 2] = line ? 150 : 246; }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}
const BIG = png(2400, 1806); // so liefert prepareImage ein Bild mit langer Seite 2400: Server 752 (halbe Werte zur geraden Zahl), Math.round 753

const T = {
  de: { taken: "Dieser Name ist schon vergeben.", most: "höchstens 1 Sensoren", fixes: "Korrekturen des 3D-Modells", changes: "1 Änderung" },
  en: { taken: "This name is already used.", most: "at most 1 sensors", fixes: "corrections of the 3D model", changes: "1 change" },
};
const FLOOR = "fl_aaaaaaaa0002"; // Erdgeschoss des Beispiels
const ROOM = "rm_aaaaaaaa0023"; // Zone "Wohnzimmer"
const SENSOR = "binary_sensor.bewegung_wohnzimmer";
const browser = await launch();

for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    if (process.env.ONLY && !tag.includes(process.env.ONLY)) continue;
    const t = T[lang];
    const s = await open(browser, { lang, mobile, query: "&plan=sample" });
    const openEditor = async () => {
      await s.tap('[data-pv="edit"]');
      await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-stage') && r.getElementById('ag-planedit').open");
      await s.ev(`const e=r.host.planEdit; e.floorId='${FLOOR}'; e.render(); return 1`);
      await s.page.waitForTimeout(300);
    };
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
    await openEditor();

    // ----- PPLAN-1: das X im Suchfeld des Fensters einer Form leert die Suche -----
    await s.ev(`r.host.planEdit.openRoomForm('${ROOM}'); return 1`);
    await s.waitFor("return r.getElementById('ag-plroom')?.open");
    const rows = () => s.ev("return r.querySelectorAll('#ag-plroom [data-pe=\"rm-sensor\"]').length");
    const all = await rows();
    await s.ev("const i=r.querySelector('#ag-plroom [data-pe=rm-search]'); i.value='zzz'; i.dispatchEvent(new Event('input',{bubbles:true})); return 1");
    await s.page.waitForTimeout(150);
    const before = await s.ev("return { rows: r.querySelectorAll('#ag-plroom [data-pe=\"rm-sensor\"]').length, x: !r.querySelector('#ag-plroom [data-pe=rm-search-clear]').hidden }");
    await s.tap("#ag-plroom [data-pe=rm-search-clear]");
    await s.page.waitForTimeout(200);
    const after = await s.ev("const i=r.querySelector('#ag-plroom [data-pe=rm-search]'); return { value: i.value, q: r.host.planEdit.roomForm.q, x: r.querySelector('#ag-plroom [data-pe=rm-search-clear]').hidden }");
    check(`${tag}: PPLAN-1: X im Suchfeld der Zone leert die Suche, alle Zeilen wieder da`, all > 0 && before.rows === 0 && before.x && after.value === "" && after.q === "" && after.x && (await rows()) === all, JSON.stringify({ all, before, after }));

    // ----- PPLAN-11: Grenze der Sensoren je Form im Fenster, nie erst beim Speichern -----
    await s.ev(`const e=r.host.planEdit; Object.defineProperty(e, 'limits', { configurable: true, get: () => ({ ...e.data.limits, room_sensors: 1 }) }); e.roomForm.sensors = new Set(['${SENSOR}', 'binary_sensor.fenster_wohnzimmer']); e.renderRoom(); return 1`);
    await s.tap("#ag-plroom [data-pe=room-ok]");
    await s.page.waitForTimeout(200);
    const limit = await s.ev("return { open: r.getElementById('ag-plroom').open, err: r.querySelector('#ag-plroom [role=alert]')?.textContent || '' }");
    check(`${tag}: PPLAN-11: zu viele Sensoren: Meldung im Fenster mit der Grenze, das Fenster bleibt offen`, limit.open && limit.err.includes(t.most), JSON.stringify(limit));
    await s.ev("delete r.host.planEdit.limits; return 1");

    // ----- PPLAN-12: Namen wie der Server (casefold): ein Name mit scharfem S (\u00df) und derselbe in Grossbuchstaben sind gleich -----
    await s.ev(`const e=r.host.planEdit; e.floor().rooms.find((x)=>x.id==='${ROOM}').name='STRASSE'; e.openRoomForm('rm_aaaaaaaa0021'); return 1`);
    await s.waitFor("return r.host.planEdit.roomForm?.id === 'rm_aaaaaaaa0021'");
    await s.ev("const e=r.host.planEdit; e.roomForm.mode='zone'; e.renderRoom(); const i=r.querySelector('#ag-plroom [data-pe=rm-name]'); i.value='Stra\\u00dfe'; i.dispatchEvent(new Event('input',{bubbles:true})); return 1");
    await s.tap("#ag-plroom [data-pe=room-ok]");
    await s.page.waitForTimeout(200);
    const taken = await s.ev("return { open: r.getElementById('ag-plroom').open, err: r.querySelector('#ag-plroom [role=alert]')?.textContent || '' }");
    check(`${tag}: PPLAN-12: Name mit scharfem S gilt wie beim Server als vergeben`, taken.open && taken.err.includes(t.taken), JSON.stringify(taken));
    await s.ev("r.host.planEdit.roomForm = null; r.host._closeDialog('ag-plroom'); return 1");
    await s.tap('#ag-planedit [data-pe="cancel"]');
    await s.page.waitForTimeout(250);
    await s.ev("r.querySelector('#ag-confirm [data-c=yes]')?.click(); return 1");
    await s.waitFor("return !r.getElementById('ag-planedit').open");

    // ----- PPLAN-3: "Neu zeichnen" überlebt das Schliessen nicht -----
    await openEditor();
    await s.ev(`r.host.planEdit.sel = { kind: 'room', id: '${ROOM}', corner: null }; r.host.planEdit.render(); return 1`);
    await s.ev(`r.querySelector('#ag-planedit [data-pe="room-redraw"]').click(); return 1`);
    await s.page.waitForTimeout(150);
    const during = await s.ev("return r.host.planEdit.redraw");
    await s.tap('#ag-planedit [data-pe="cancel"]');
    await s.waitFor("return !r.getElementById('ag-planedit').open");
    await openEditor();
    const shown = await s.ev("const e=r.host.planEdit; return { redraw: e.redraw, tool: e.tool, draft: e.floor().rooms.length, shown: new Set([...r.querySelectorAll('#ag-planedit [data-pe-room]')].map((x) => x.dataset.peRoom)).size }");
    check(`${tag}: PPLAN-3: nach "Neu zeichnen", Schliessen und Öffnen ist jede Form zu sehen, kein Neuzeichnen offen`, during === ROOM && shown.redraw === null && shown.tool === "select" && shown.shown === shown.draft, JSON.stringify({ during, shown }));

    // ----- PPLAN-10: das Planbild bleibt beim Neuzeichnen der Fläche dasselbe Element -----
    const same = await s.ev("const a=r.querySelector('#ag-planedit .ag-pl-img'); r.host.planEdit.renderStage(); const b=r.querySelector('#ag-planedit .ag-pl-img'); return !!a && a === b && b.isConnected");
    check(`${tag}: PPLAN-10: renderStage baut das Planbild nicht neu auf`, same);

    // ----- PPLAN-2: Pfeiltasten führen Zähler, Rückgängig und Speichern nach (nur am Computer: Tastatur) -----
    if (!mobile) {
      await s.ev(`const e=r.host.planEdit; e.sel = { kind: 'mark', e: '${SENSOR}' }; e.render(); r.querySelector('#ag-planedit [data-pe="tool"]').focus(); return 1`);
      const img0 = await s.ev("window.__plImg = r.querySelector('#ag-planedit .ag-pl-img'); return !!window.__plImg");
      for (let i = 0; i < 3; i++) await s.page.keyboard.press("ArrowRight");
      await s.page.waitForTimeout(250);
      const foot = await s.ev("return { save: r.querySelector('#ag-planedit [data-pe=save]').disabled, undo: r.querySelector('#ag-planedit [data-pe=undo]').disabled, text: r.querySelector('#ag-planedit .ag-pl-foot').textContent, changes: r.host.planEdit.changes(), img: r.querySelector('#ag-planedit .ag-pl-img') === window.__plImg }");
      check(`${tag}: PPLAN-2: nach Pfeiltasten: Speichern und Rückgängig frei, Zähler stimmt`, img0 && foot.changes >= 1 && !foot.save && !foot.undo && foot.text.includes(t.changes.split(" ")[1]), JSON.stringify(foot));
      check(`${tag}: PPLAN-10: Planbild nach den Pfeiltasten dasselbe Element`, foot.img);
      // Mit dem Fokus auf "Rückgängig" wieder Pfeil: die Fusszeile wird neu gezeichnet, der Fokus bleibt im Fenster, die nächste Taste wirkt
      await s.ev("r.querySelector('#ag-planedit [data-pe=undo]').focus(); return 1");
      const x0 = await s.ev(`return r.host.planEdit.floor().marks.find((m)=>m.e==='${SENSOR}').x`);
      await s.page.keyboard.press("ArrowRight");
      await s.page.waitForTimeout(150);
      await s.page.keyboard.press("ArrowRight");
      await s.page.waitForTimeout(150);
      const x1 = await s.ev(`return { x: r.host.planEdit.floor().marks.find((m)=>m.e==='${SENSOR}').x, inside: r.getElementById('ag-planedit').contains(r.activeElement) }`);
      check(`${tag}: PPLAN-2: Fokus auf "Rückgängig": der Fokus bleibt im Fenster, jeder Pfeil verschiebt`, x1.x === x0 + 2 * (await s.ev("return r.host.planEdit.step")) && x1.inside, JSON.stringify({ x0, x1 }));
    }

    // ----- PPLAN-5, -6, -7: Bild tauschen auf einem Stockwerk mit 3D-Korrekturen -----
    await s.ev(`const e=r.host.planEdit; const f=e.draft.floors.find((x)=>x.id==='${FLOOR}'); f.model = { on: true, h: 280, cam: { a: 10, t: 40, z: 1200 }, hide: [[50, f.h - 10]], kinds: [[200, 300, 'door']], links: [['${SENSOR}', 200, 300], ['binary_sensor.fenster_wohnzimmer']] }; e.openFloorForm('${FLOOR}'); return 1`);
    await s.waitFor("return r.getElementById('ag-plfloor')?.open");
    check(`${tag}: PPLAN-6: ohne neues Bild kein Hinweis auf die Korrekturen`, await s.ev("return !r.querySelector('#ag-plfloor [data-pe-part=fixesgone]')"));
    await (await s.el("#ag-plfloor [data-pe=fl-file]")).setInputFiles({ name: "gross.png", mimeType: "image/png", buffer: BIG });
    check(`${tag}: PPLAN-5: Bild hochgeladen, Vorschau da`, await s.waitFor("return !!r.querySelector('#ag-plfloor .ag-pl-drop .thumb img') && !r.host.planEdit.form.busy", 15000));
    const id = await s.ev("return r.host.planEdit.form.image");
    // Eine Änderung im Haus zeichnet die Übersicht neu (gc), dann eine Änderung im Formular: die Vorschau bleibt, kein zweiter Abruf
    await s.ev("r.host._renderList(); r.host.planEdit.renderForm(); return 1");
    await s.page.waitForTimeout(300);
    const kept = await s.ev(`const v=r.host.plan.blobs.get('${id}'); return { blob: typeof v === 'string' && v.startsWith('blob:'), thumb: !!r.querySelector('#ag-plfloor .ag-pl-drop .thumb img') }`);
    check(`${tag}: PPLAN-5: Vorschau bleibt nach Neuzeichnen der Übersicht`, kept.blob && kept.thumb, JSON.stringify(kept));
    const note = await s.ev("return r.querySelector('#ag-plfloor [data-pe-part=fixesgone]')?.textContent || ''");
    check(`${tag}: PPLAN-6: Hinweis: die Korrekturen des 3D-Modells fallen mit dem neuen Bild weg`, note.includes(t.fixes), note);
    await s.tap('#ag-plfloor [data-pe="floor-ok"]');
    await s.page.waitForTimeout(250);
    const fl = await s.ev(`return JSON.parse(JSON.stringify(r.host.planEdit.draft.floors.find((x)=>x.id==='${FLOOR}')))`);
    check(`${tag}: PPLAN-7: Höhe wie der Server (2400 x 1806 -> 752)`, fl.h === 752, String(fl.h));
    check(`${tag}: PPLAN-6: Korrekturen weg, Schalter, Wandhöhe, Blickwinkel und Verknüpfung ohne Punkt bleiben`,
      JSON.stringify(fl.model) === JSON.stringify({ on: true, h: 280, cam: { a: 10, t: 40, z: 1200 }, links: [["binary_sensor.fenster_wohnzimmer"]] }), JSON.stringify(fl.model));
    // Speichern geht durch (der Nachbau prüft die Höhe wie der Server)
    await s.tap('#ag-planedit [data-pe="save"]');
    await s.page.waitForTimeout(1500);
    const why = await s.ev("const e=r.host.planEdit; return { open: r.getElementById('ag-planedit').open, error: e.error, foot: r.querySelector('#ag-planedit .ag-pl-foot')?.textContent.trim() }");
    check(`${tag}: gespeichert, Höhe auf dem Server 752`, await s.waitFor("return !r.getElementById('ag-planedit').open", 8000) && (await s.sim(`return window.__planGet().floors.find((x)=>x.id==='${FLOOR}').h`)) === 752, JSON.stringify(why));
    check(`${tag}: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}

// ----- Review ALT-58: der Nachbau lehnt beim Speichern ab, was der Server ablehnt (Ecken, Marken, Grenzen, Sensoren je Form); sonst bestünde eine Suite
// mit einem Plan, den Home Assistant nie annimmt -----
{
  const s = await open(browser, { query: "&plan=sample" });
  const codes = await s.sim(`const base = window.__planGet().floors; const hex = (i) => i.toString(16).padStart(12, "0");
    const room = (i) => ({ id: "rm_" + hex(i), name: "Zone " + i, pts: [[10, 10], [60, 10], [60, 60]], sensors: [] });
    const run = (change) => { const floors = JSON.parse(JSON.stringify(base)); change(floors[1], floors); try { window.__savePlans({ entry_id: "e_haus", base_rev: window.__planGet().rev, floors }); return "ok"; } catch (e) { return e.code; } };
    const marks = (n) => Array.from({ length: n }, (_v, i) => ({ e: "binary_sensor.probe_" + i, x: 10, y: 10 }));
    return {
      cornerFraction: run((f) => { f.rooms = [{ ...room(1), pts: [[10.5, 10], [60, 10], [60, 60]] }]; }),
      markFraction: run((f) => { f.marks[0].y = 20.25; }),
      sixtyRooms: run((f) => { f.rooms = Array.from({ length: 60 }, (_v, i) => room(i + 1)); }),
      tooManyRooms: run((f) => { f.rooms = Array.from({ length: 61 }, (_v, i) => room(i + 1)); }),
      tooManyMarks: run((f, all) => { all[0].marks = marks(200); f.marks = marks(201).map((m) => ({ ...m, e: m.e + "_b" })); all[2].marks = []; }),
      sensorTwice: run((f) => { f.rooms = [{ ...room(1), sensors: ["binary_sensor.a", "binary_sensor.a"] }]; }),
      tooManySensors: run((f) => { f.rooms = [{ ...room(1), sensors: marks(101).map((m) => m.e) }]; }),
      outForeign: run((f) => { f.rooms = [{ ...room(1), out: ["light.kueche"] }]; }),
      outNoList: run((f) => { f.rooms = [{ ...room(1), out: "binary_sensor.a" }]; }),
      sensorsNull: run((f) => { f.rooms = [{ ...room(1), sensors: null }]; }),
      outNull: run((f) => { f.rooms = [{ ...room(1), out: null }]; }),
      sensorsMissing: run((f) => { const { sensors: _s, ...rest } = room(1); f.rooms = [rest]; }),
      plain: run(() => {}),
    };`);
  const want = { cornerFraction: "invalid_room", markFraction: "invalid_plan", sixtyRooms: "ok", tooManyRooms: "limit_reached", tooManyMarks: "limit_reached", sensorTwice: "invalid_plan", tooManySensors: "invalid_plan", outForeign: "invalid_plan", outNoList: "invalid_plan", sensorsNull: "invalid_plan", outNull: "invalid_plan", sensorsMissing: "ok", plain: "ok" };
  for (const [key, code] of Object.entries(want)) check(`Nachbau speichert wie der Server: ${key} ergibt "${code}"`, codes[key] === code, codes[key]);
  await s.ctx.close();
}
await browser.close();
done();
