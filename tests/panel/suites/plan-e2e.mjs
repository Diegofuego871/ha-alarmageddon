// 1.112.0: Plan der Übersicht. Dritte Ansicht neben Liste und Karten, Bearbeiten (Stockwerke, Bild, Sensoren, Räume, Steuerkreuz), Speichern mit
// Konflikt, Abbrechen, Farben der Räume. Je Sprache, Desktop und Handy (Finger über CDP: Zeiger-Ereignisse wie am Gerät).
import zlib from "node:zlib";
import { check, done, launch, open } from "../lib.mjs";

// Ein gültiges PNG (einfarbig mit Muster) ohne Bibliothek, damit der Test echte Bilder hochladen kann
const CRC = Array.from({ length: 256 }, (_x, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]); const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body)); return Buffer.concat([len, body, crc]); };
function png(w, h) {
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  const rows = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3; const line = x % 50 < 2 || y % 50 < 2; rows[o] = rows[o + 1] = rows[o + 2] = line ? 150 : 246; }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}

const T = {
  de: { floor: "Erdgeschoss", fshort: "EG", sug0: "KG", saved: "Plan gespeichert", empty: "Bitte einen Namen eingeben.", taken: "Dieser Name ist schon vergeben.", room1: "Zone 1", create: "Anlegen", changes: "Änderung", pdf: "PDF-Dateien werden nicht unterstützt", unreadable: "Dein Browser konnte dieses Bild nicht lesen.", small: "Das Bild ist zu klein", server: "Der Server konnte das Bild nicht speichern.", network: "Es besteht keine Verbindung zu Home Assistant.", conflict: "Der Plan wurde inzwischen geändert", delTitle: "Stockwerk löschen?" },
  en: { floor: "Ground floor", fshort: "GF", sug0: "B", saved: "Plan saved", empty: "Please enter a name.", taken: "This name is already used.", room1: "Zone 1", create: "Create", changes: "change", pdf: "PDF files are not supported", unreadable: "Your browser could not read this image.", small: "The image is too small", server: "The server could not store the image.", network: "There is no connection to Home Assistant.", conflict: "The plan has changed in the meantime", delTitle: "Delete floor?" },
};

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    if (process.env.ONLY && !tag.includes(process.env.ONLY)) continue; // zum Eingrenzen: ONLY="de/Handy"
    const t = T[lang];

    // Werkzeug je Gerät: Maus am Computer, Finger (CDP-Berührung) am Handy
    const session = async (query) => {
      const s = await open(browser, { mobile, lang, query });
      const cdp = mobile ? await s.page.context().newCDPSession(s.page) : null;
      const off = () => s.page.evaluate(() => { const b = document.getElementById("panel-frame").getBoundingClientRect(); return { x: b.left, y: b.top }; });
      const centre = async (sel) => {
        const f = await off();
        // Das Element in die Mitte rollen und warten, bis es dort ruht und sichtbar ist (die Ansicht kann nach dem Zeichnen noch rollen)
        for (let i = 0; i < 12; i++) {
          const ok = await s.ev(`const e=r.querySelector(${JSON.stringify(sel)}); if(!e) return null; e.scrollIntoView({block:'center'}); return true`);
          if (!ok) throw new Error(`nicht gefunden: ${sel}`);
          await s.page.waitForTimeout(160);
          const m = () => s.ev(`const b=r.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return {x:Math.round(b.left+b.width/2),y:Math.round(b.top+b.height/2),vh:innerHeight,vw:innerWidth}`);
          const a = await m();
          await s.page.waitForTimeout(120);
          const b = await m();
          if (a.x === b.x && a.y === b.y && b.y > 0 && b.y < b.vh && b.x > 0 && b.x < b.vw) return { x: b.x + f.x, y: b.y + f.y };
        }
        throw new Error(`nicht erreichbar: ${sel}`);
      };
      const touch = async (x, y) => { await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }); await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await s.page.waitForTimeout(350); };
      const api = {
        ...s,
        click: async (sel) => { if (!mobile) return s.tap(sel); const c = await centre(sel); await touch(c.x, c.y); },
        pressAt: async (x, y) => (mobile ? touch(x, y) : s.page.mouse.click(x, y)),
        drag: async (x1, y1, x2, y2) => {
          if (!mobile) { await s.page.mouse.move(x1, y1); await s.page.mouse.down(); await s.page.mouse.move((x1 + x2) / 2, (y1 + y2) / 2, { steps: 3 }); await s.page.mouse.move(x2, y2, { steps: 3 }); await s.page.mouse.up(); return; }
          await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x1, y: y1 }] });
          for (let i = 1; i <= 5; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x1 + ((x2 - x1) * i) / 5, y: y1 + ((y2 - y1) * i) / 5 }] });
          await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
          await s.page.waitForTimeout(350); // wie ein Mensch: der nächste Tipp zählt nicht als Doppeltipp
        },
        // Stelle auf der Fläche in Seitenkoordinaten (Einheiten 0..1000 und 0..h)
        at: async (ux, uy) => {
          await s.ev(`r.querySelector('#ag-planedit [data-pe-stage]').scrollIntoView({block:'center'})`);
          await s.page.waitForTimeout(150);
          const b = await s.ev(`const e=r.querySelector('#ag-planedit [data-pe-stage]'); const b=e.getBoundingClientRect(); return {x:b.left,y:b.top,w:b.width,h:b.height,H:Number(e.style.getPropertyValue('--plh'))}`);
          const f = await off();
          return [f.x + b.x + (ux / 1000) * b.w, f.y + b.y + (uy / b.H) * b.h];
        },
        floors: () => s.sim("return window.__planGet().floors"),
        draft: () => s.ev("return JSON.parse(JSON.stringify(r.host.planEdit.draft?.floors ?? null))"),
        foot: () => s.ev("return r.querySelector('#ag-planedit .ag-pl-foot')?.textContent.replace(/\\s+/g,' ').trim() ?? ''"),
        saveBtn: () => s.ev("return r.querySelector('#ag-planedit [data-pe=save]')?.disabled"),
        setName: (sel, v) => s.ev(`const i=r.querySelector(${JSON.stringify(sel)}); i.value=${JSON.stringify(v)}; i.dispatchEvent(new Event('input',{bubbles:true}))`),
        nudge: async (dx, dy) => { await s.ev(`const b=r.querySelector('#ag-planedit [data-pe=nudge][data-dx="${dx}"][data-dy="${dy}"]'); b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true,pointerType:'touch',pointerId:9})); window.dispatchEvent(new PointerEvent('pointerup',{pointerId:9}))`); await s.page.waitForTimeout(60); },
        wait: (ms) => s.page.waitForTimeout(ms),
      };
      return api;
    };

    // ===== A: leerer Plan einrichten =====
    {
      const s = await session("");
      const layouts = await s.ev("return [...r.querySelectorAll('[data-seg=\"layout\"] button')].map((b) => b.dataset.listLayout)");
      check(`${tag}: vier Ansichten: Liste, Karten, Plan, Kameras (seit 2.54.0 immer)`, JSON.stringify(layouts) === '["list","cards","plan","cameras"]', JSON.stringify(layouts));
      await s.click('[data-list-layout="plan"]');
      check(`${tag}: ohne Plan lädt die Ansicht zum Einrichten ein`, await s.waitFor("return !!r.querySelector('.ag-pl-empty [data-pv=edit]')"));
      await s.click('.ag-pl-empty [data-pv="edit"]');
      check(`${tag}: ohne Stockwerk öffnet sich zuerst das Formular`, await s.waitFor("return r.getElementById('ag-plfloor').open"));
      await s.click('#ag-plfloor [data-pe="floor-ok"]');
      check(`${tag}: leerer Name: Hinweis, Formular bleibt offen`, await s.waitFor(`return r.getElementById('ag-plfloor').open && r.querySelector('#ag-plfloor [role=alert]')?.textContent.includes(${JSON.stringify(t.empty)})`));
      await s.click('#ag-plfloor [data-pe="fl-sug"][data-i="0"]');
      check(`${tag}: Vorschlag "Keller" füllt Name und Kurzname (${t.sug0})`, await s.waitFor(`const d=r.getElementById('ag-plfloor'); return d.querySelector('[data-pe=fl-name]').value.length > 0 && d.querySelector('[data-pe=fl-short]').value === ${JSON.stringify(t.sug0)}`));
      await s.setName("#ag-plfloor [data-pe=fl-name]", t.floor);
      check(`${tag}: Kurzname folgt dem Namen (${t.fshort}), solange man ihn nicht anfasst`, await s.ev("return r.querySelector('#ag-plfloor [data-pe=fl-short]').value") === t.fshort);
      await s.click('#ag-plfloor [data-pe="floor-ok"]');
      check(`${tag}: Stockwerk angelegt, Fläche mit Raster, eine Änderung`, await s.waitFor(`const d=r.getElementById('ag-plfloor'); return !d.open && !!r.querySelector('#ag-planedit [data-pe-stage].noimg') && r.querySelector('#ag-planedit .ag-pl-foot').textContent.includes('1 ${t.changes}')`));
      check(`${tag}: ungespeicherte Änderung: oranger Punkt, "Speichern" frei`, await s.ev("const c=r.querySelector('#ag-planedit .ag-pl-cnt.dirty'); return !!c && getComputedStyle(c, '::before').backgroundColor !== 'rgba(0, 0, 0, 0)'") && (await s.saveBtn()) === false);
      check(`${tag}: nichts ist gespeichert, bevor man speichert`, (await s.floors()).length === 0);
      // 1.165.0 (Meldung des Nutzers 2026-12-06, "Löschen fragt immer"): auch ein leeres Stockwerk fragt, der Text nennt es
      await s.click('#ag-planedit [data-pe="floors"]');
      await s.waitFor("return r.getElementById('ag-plfloors').open");
      const emptyId = (await s.draft())[0].id;
      await s.click(`#ag-plfloors [data-pe="floor-del"][data-id="${emptyId}"]`);
      check(`${tag}: leeres Stockwerk löschen fragt ebenso ("${t.delTitle}", Name in "")`, await s.waitFor(`const c=r.getElementById('ag-confirm'); return !!c && c.open && c.textContent.includes(${JSON.stringify(t.delTitle)}) && c.textContent.includes(${JSON.stringify(`"${t.floor}"`)})`));
      await s.ev("r.querySelector('#ag-confirm [data-c=no]')?.click(); return 1");
      await s.wait(150);
      check(`${tag}: "Abbrechen" behält das leere Stockwerk`, (await s.draft()).length === 1);
      await s.click('#ag-plfloors [data-pe="floors-close"]');
      await s.waitFor("return !r.getElementById('ag-plfloors').open");

      // Sensor setzen: Zeile antippen, dann auf die Fläche
      await s.click('#ag-planedit [data-pe="tray"][data-id="binary_sensor.haustuer"]');
      await s.wait(900);
      check(`${tag}: Zeile antippen wählt das Werkzeug "Sensor" und zeigt den Hinweis`, await s.ev("return r.querySelector('#ag-planedit [data-pe=tool].on')?.dataset.tool") === "sensor" && (await s.ev("return r.querySelector('#ag-planedit .ag-pl-note')?.textContent.includes('Haustür')")));
      let [x, y] = await s.at(200, 200);
      await s.pressAt(x, y);
      await s.wait(250);
      let draft = await s.draft();
      const mk = draft[0].marks[0];
      check(`${tag}: Tippen auf die Fläche setzt den Sensor dorthin`, draft[0].marks.length === 1 && mk.e === "binary_sensor.haustuer" && Math.abs(mk.x - 200) <= 6 && Math.abs(mk.y - 200) <= 6, JSON.stringify(mk));
      check(`${tag}: danach wieder "Verschieben", der Sensor ist gewählt`, await s.ev("return r.querySelector('#ag-planedit [data-pe=tool].on')?.dataset.tool") === "select" && await s.ev("return !!r.querySelector('#ag-planedit .ag-pl-mk.sel')"));
      // Werkzeug "Sensor" direkt antippen (Meldung des Nutzers 2026-12-01: am Handy geschah nichts, die Ablage liegt dort unter der Fläche)
      await s.click('#ag-planedit [data-pe="tool"][data-tool="sensor"]');
      await s.wait(700);
      check(`${tag}: Werkzeug "Sensor" ohne gewählten Sensor: ein Hinweis sagt, was zu tun ist (nie stilles Umschalten)`, await s.ev("const n=r.querySelector('#ag-planedit .ag-pl-toolhint'); return !!n && n.innerText.trim().length > 20 && r.querySelector('#ag-planedit [data-pe=tool].on')?.dataset.tool === 'sensor'"));
      const trayInView = () => s.ev("const b=r.querySelector('#ag-planedit .ag-pl-side').getBoundingClientRect(); return b.top < innerHeight - 120 && b.bottom > 120");
      if (mobile) {
        check(`${tag}: Handy: der Knopf "Ablage zeigen" ist da und die Ablage der Sensoren kommt beim Antippen des Werkzeugs in den Blick`, (await s.ev("return !!r.querySelector('#ag-planedit [data-pe=show-tray]')")) && (await trayInView()));
        [x, y] = await s.at(500, 500);
        await s.wait(500);
        await s.pressAt(x, y);
        await s.wait(900);
        check(`${tag}: Handy: Tippen auf die Fläche ohne gewählten Sensor führt zur Ablage statt nichts zu tun, und setzt nichts`, (await trayInView()) && (await s.draft())[0].marks.length === 1);
        await s.ev("r.querySelector('#ag-planedit [data-pe-stage]').scrollIntoView({block:'center'})");
        await s.wait(400);
        await s.click('#ag-planedit [data-pe="show-tray"]');
        await s.wait(900);
        check(`${tag}: Handy: "Ablage zeigen" holt die Ablage in den Blick`, await trayInView());
      } else {
        check(`${tag}: Computer: kein Knopf "Ablage zeigen" (die Ablage steht neben der Fläche)`, await s.ev("return !r.querySelector('#ag-planedit [data-pe=show-tray]')"));
        [x, y] = await s.at(500, 500);
        await s.pressAt(x, y);
        await s.wait(250);
        check(`${tag}: Computer: Tippen auf die Fläche ohne gewählten Sensor setzt nichts`, (await s.draft())[0].marks.length === 1);
      }
      await s.click('#ag-planedit [data-pe="tool"][data-tool="select"]');
      check(`${tag}: zurück auf "Verschieben": der Hinweis ist weg`, await s.waitFor("return !r.querySelector('#ag-planedit .ag-pl-toolhint')"));
      check(`${tag}: Liste: platzierte Sensoren stehen nicht mehr unter "Nicht platziert"`, await s.ev("return !r.querySelector('#ag-planedit [data-pe=tray][data-id=\"binary_sensor.haustuer\"]')"));

      // Steuerkreuz
      const x0 = (await s.draft())[0].marks[0].x;
      await s.nudge(1, 0);
      check(`${tag}: Steuerkreuz: ein Schritt nach rechts = 5 Einheiten`, (await s.draft())[0].marks[0].x === x0 + 5, String((await s.draft())[0].marks[0].x));
      await s.click('#ag-planedit [data-pe="step"][data-step="20"]');
      await s.nudge(0, 1);
      check(`${tag}: Schritt 20 bewegt nach unten um 20 Einheiten`, (await s.draft())[0].marks[0].y === mk.y + 20, String((await s.draft())[0].marks[0].y));
      await s.click('#ag-planedit [data-pe="step"][data-step="5"]');
      if (!mobile) {
        await s.page.keyboard.press("ArrowLeft");
        await s.wait(120);
        check(`${tag}: Pfeiltaste der Tastatur wirkt wie das Steuerkreuz`, (await s.draft())[0].marks[0].x === x0, String((await s.draft())[0].marks[0].x));
        await s.page.keyboard.press("ArrowRight");
        await s.wait(80);
      }
      check(`${tag}: mehrere Schritte hintereinander sind ein Schritt für "Rückgängig"`, /(^|\D)[23] /.test((await s.foot()).split(t.changes)[0] + " ") && (await s.foot()).includes(t.changes), await s.foot());
      const before = JSON.stringify((await s.draft())[0].marks[0]);
      await s.click('#ag-planedit [data-pe="undo"]');
      check(`${tag}: Rückgängig stellt den Sensor zurück`, JSON.stringify((await s.draft())[0].marks[0]) !== before);
      await s.click('#ag-planedit [data-pe="redo"]');
      check(`${tag}: Wiederholen stellt die Änderung wieder her`, JSON.stringify((await s.draft())[0].marks[0]) === before);

      // Sensor mit dem Finger oder der Maus ziehen
      [x, y] = await s.at((await s.draft())[0].marks[0].x, (await s.draft())[0].marks[0].y);
      const [tx, ty] = await s.at(600, 400);
      await s.drag(x, y, tx, ty);
      await s.wait(200);
      const moved = (await s.draft())[0].marks[0];
      check(`${tag}: Ziehen verschiebt den Sensor (Ziel 600 / 400)`, Math.abs(moved.x - 600) <= 8 && Math.abs(moved.y - 400) <= 8, JSON.stringify(moved));
      check(`${tag}: nach dem Ziehen ist die Geste zu Ende (nichts hängt)`, await s.ev("return r.host.planEdit.g === null"));

      // Rechteck ziehen -> Raum (seit 1.166.0 über "Zeichnen", das mit dem Rechteck beginnt)
      await s.click('#ag-planedit [data-pe="tool"][data-tool="draw"]');
      check(`${tag}: "Zeichnen" beginnt mit dem Rechteck, die zweite Leiste zeigt "Rechteck" und "Freie Form"`, await s.ev("return r.host.planEdit.tool === 'rect' && !!r.querySelector('#ag-planedit [data-pe=tool][data-tool=rect].on') && !!r.querySelector('#ag-planedit [data-pe=tool][data-tool=poly]')"));
      const [ax, ay] = await s.at(450, 250); const [bx, by] = await s.at(850, 550);
      await s.drag(ax, ay, bx, by);
      await s.wait(250);
      check(`${tag}: Rechteck ziehen: "${t.create}" ist frei`, (await s.ev("return r.querySelector('#ag-planedit [data-pe=draw-done]')?.disabled")) === false);
      // 1.168.1 (Wunsch des Nutzers 2026-12-07): statt "Fertig" Diskette und "Anlegen", der Hinweis der freien Form nennt denselben Knopf
      check(`${tag}: eine neue Form schliesst "${t.create}" mit der Diskette ab (nie mehr "Fertig" mit Haken)`, await s.ev(`const b=r.querySelector('#ag-planedit [data-pe=draw-done]'); return b.textContent.trim() === ${JSON.stringify(t.create)} && !!b.querySelector('svg path')?.getAttribute('d').startsWith('M15,9H5V5H15')`));
      await s.click('#ag-planedit [data-pe="draw-done"]');
      check(`${tag}: Raum-Dialog: Name "${t.room1}", Sensor im Raum ist vorgewählt`, await s.waitFor(`const d=r.getElementById('ag-plroom'); return d.open && d.querySelector('[data-pe=rm-name]').value === ${JSON.stringify(t.room1)} && d.querySelector('[data-pe=rm-sensor][data-id=\"binary_sensor.haustuer\"]').getAttribute('aria-checked') === 'true'`));
      await s.click('#ag-plroom [data-pe="rm-sensor"][data-id="binary_sensor.haustuer"]');
      check(`${tag}: Sensor im Raum lässt sich abwählen`, await s.ev("return r.querySelector('#ag-plroom [data-pe=rm-sensor]').getAttribute('aria-checked')") === "false");
      await s.click('#ag-plroom [data-pe="rm-sensor"][data-id="binary_sensor.haustuer"]');
      await s.click('#ag-plroom [data-pe="room-ok"]');
      draft = await s.draft();
      check(`${tag}: Raum hinzugefügt (4 Ecken, Sensor, ausgewählt)`, draft[0].rooms.length === 1 && draft[0].rooms[0].pts.length === 4 && draft[0].rooms[0].sensors.join() === "binary_sensor.haustuer" && (await s.ev("return r.host.planEdit.sel?.kind === 'room'")), JSON.stringify(draft[0].rooms));
      // 1.166.0: ein gezeichnetes Rechteck öffnet mit dem Rahmen (acht Griffe); "Freie Form" zeigt die Ecken und die Punkte auf den Kanten
      check(`${tag}: Rechteck gewählt: Rahmen mit acht Griffen, keine einzelnen Ecken`, await s.ev("return r.querySelectorAll('#ag-planedit [data-pe-frame]').length === 8 && r.querySelectorAll('#ag-planedit [data-pe-handle]').length === 0"));
      await s.click('#ag-planedit [data-pe="shape-mode"][data-v="free"]');
      check(`${tag}: als freie Form: Griffe an den Ecken und Mitten der Kanten`, await s.ev("return r.querySelectorAll('#ag-planedit [data-pe-handle]').length === 4 && r.querySelectorAll('#ag-planedit [data-pe-mid]').length === 4"));

      // Ecke ziehen, Kante teilen, Ecke löschen
      const room = draft[0].rooms[0];
      [x, y] = await s.at(room.pts[2][0], room.pts[2][1]);
      const [cx, cy] = await s.at(room.pts[2][0] + 40, room.pts[2][1] + 30);
      await s.drag(x, y, cx, cy);
      await s.wait(200);
      const corner = (await s.draft())[0].rooms[0].pts[2];
      check(`${tag}: Ecke ziehen verschiebt nur diese Ecke`, Math.abs(corner[0] - (room.pts[2][0] + 40)) <= 8 && Math.abs(corner[1] - (room.pts[2][1] + 30)) <= 8, JSON.stringify(corner));
      [x, y] = await s.at((room.pts[0][0] + room.pts[1][0]) / 2, room.pts[0][1]);
      await s.pressAt(x, y);
      await s.wait(200);
      check(`${tag}: Punkt auf der Kante teilt sie (5 Ecken, die neue ist gewählt)`, (await s.draft())[0].rooms[0].pts.length === 5 && (await s.ev("return r.host.planEdit.sel.corner")) === 1);
      await s.click('#ag-planedit [data-pe="corner-del"]');
      check(`${tag}: Ecke entfernen (zurück auf 4)`, (await s.draft())[0].rooms[0].pts.length === 4);
      await s.ev("r.host.planEdit.sel.corner = 0; r.host.planEdit.render()");
      await s.nudge(-1, 0);
      check(`${tag}: gewählte Ecke bewegt das Steuerkreuz (nicht der ganze Raum)`, (await s.draft())[0].rooms[0].pts[0][0] === room.pts[0][0] - 5 && (await s.draft())[0].rooms[0].pts[1][0] === room.pts[1][0]);

      // Freie Form: mit der Maus ein Klick je Punkt, mit dem Finger Fadenkreuz und Punkt setzen
      await s.click('#ag-planedit [data-pe="tool"][data-tool="draw"]');
      await s.click('#ag-planedit [data-pe="tool"][data-tool="poly"]');
      const pts = [[100, 450], [380, 450], [380, 700], [100, 650]];
      for (const [px, py] of pts) {
        const [ux, uy] = await s.at(px, py);
        await s.pressAt(ux, uy);
        await s.wait(120);
        if (mobile) { await s.click('#ag-planedit [data-pe="point"]'); await s.wait(80); }
      }
      check(`${tag}: freie Form: der Hinweis nennt "${t.create}"`, await s.ev(`return r.querySelector('#ag-planedit .ag-pl-box .ag-pl-note')?.textContent.includes(${JSON.stringify(`"${t.create}"`)})`));
      check(`${tag}: Vieleck: vier Punkte gesetzt, "${t.create}" frei`, (await s.ev("return r.host.planEdit.drawing?.pts.length")) === 4 && (await s.ev("return r.querySelector('#ag-planedit [data-pe=draw-done]').disabled")) === false, String(await s.ev("return r.host.planEdit.drawing?.pts.length")));
      await s.click('#ag-planedit [data-pe="draw-back"]');
      check(`${tag}: "Punkt zurück" nimmt den letzten Punkt weg`, (await s.ev("return r.host.planEdit.drawing?.pts.length")) === 3);
      await s.click('#ag-planedit [data-pe="draw-done"]');
      check(`${tag}: Vieleck abschliessen öffnet den Dialog, Name "Raum 2"/"Room 2"`, await s.waitFor("const d=r.getElementById('ag-plroom'); return d.open && /2$/.test(d.querySelector('[data-pe=rm-name]').value)"));
      await s.setName("#ag-plroom [data-pe=rm-name]", t.room1);
      await s.click('#ag-plroom [data-pe="room-ok"]');
      check(`${tag}: doppelter Raumname wird abgelehnt`, await s.waitFor(`const d=r.getElementById('ag-plroom'); return d.open && d.querySelector('[role=alert]')?.textContent.includes(${JSON.stringify(t.taken)})`));
      await s.setName("#ag-plroom [data-pe=rm-name]", lang === "de" ? "Küche" : "Kitchen");
      await s.click('#ag-plroom [data-pe="room-ok"]');
      check(`${tag}: zwei Räume im Entwurf`, (await s.draft())[0].rooms.length === 2);

      // Speichern
      const nBefore = await s.sim("return window.__planGet().rev");
      await s.click('#ag-planedit [data-pe="save"]');
      check(`${tag}: Speichern schliesst das Fenster und meldet es`, await s.waitFor(`return !r.getElementById('ag-planedit').open && [...r.querySelectorAll('.ag-toast')].some((x) => x.textContent.includes(${JSON.stringify(t.saved)}))`));
      const saved = await s.floors();
      check(`${tag}: Server hat Stockwerk, Sensor und zwei Räume`, saved.length === 1 && saved[0].marks.length === 1 && saved[0].rooms.length === 2 && (await s.sim("return window.__planGet().rev")) === nBefore + 1, JSON.stringify(saved).slice(0, 200));
      check(`${tag}: Ansicht zeigt den gespeicherten Plan (Sensor, Räume)`, await s.waitFor("return r.querySelectorAll('.ag-pl-stage:not(.edit) .ag-pl-mk').length === 1 && r.querySelectorAll('.ag-pl-stage:not(.edit) .ag-pl-room').length === 2"));
      check(`${tag}: keine Fehler in der Konsole`, s.errors.length === 0, JSON.stringify(s.errors));
      await s.ctx.close();
    }

    // ===== B: Beispielplan: Ansicht, Farben, Stockwerke, Bild, Konflikt, Verwerfen =====
    {
      const s = await session("&plan=sample");
      await s.click('[data-list-layout="plan"]');
      check(`${tag}: Ansicht zeigt das Stockwerk mit Aktivität (Erdgeschoss), Badges an den Stockwerken`, await s.waitFor("const on=r.querySelector('.ag-pl-strip button.on'); return !!on && on.dataset.id === 'fl_aaaaaaaa0002' && r.querySelectorAll('.ag-pl-strip .ag-pl-badge').length === 2"));
      check(`${tag}: Bild des Plans geladen (mit Anmeldung, als blob)`, await s.waitFor("const i=r.querySelector('.ag-pl-stage .ag-pl-img'); return !!i && i.complete && i.naturalWidth > 0 && i.src.startsWith('blob:')"));
      const kinds = () => s.ev("const o={}; for (const p of r.querySelectorAll('.ag-pl-stage:not(.edit) .ag-pl-room')) o[p.querySelector('title').textContent] = ['warn','alarm','gone'].find((c) => p.classList.contains(c)) || ''; return o");
      let k = await kinds();
      check(`${tag}: Flur (Bewegung) und Küche (Fenster offen) sind aktiv, Wohnzimmer nicht`, k["Flur"] === "warn" && (k["Küche"] || k["Kitchen"]) === "warn" && k["Wohnzimmer"] === "", JSON.stringify(k));
      // Farben (1.135.0, Entscheid des Nutzers 2026-12-04, Mockup plan-wartung-v2 Variante B): Bewegung und offen blau, Wartung (Batterie) orange, Alarm rot
      const colors = await s.ev(`const v=(n) => { const p=document.createElement('span'); p.style.color='var(' + n + ')'; r.querySelector('.ag-pl-card').appendChild(p); const c=getComputedStyle(p).color; p.remove(); return c; };
        const room=[...r.querySelectorAll('.ag-pl-stage:not(.edit) .ag-pl-room')].find((p) => p.querySelector('title').textContent === 'Flur'); const mk=r.querySelector('.ag-pl-stage [data-entity="binary_sensor.bewegung_flur"]'); const bat=r.querySelector('.ag-pl-stage .ag-pl-bat'); const badge=r.querySelector('.ag-pl-strip .ag-pl-badge');
        return { motion: v('--ag-motion'), primary: v('--ag-primary'), warning: v('--ag-warning'), room: getComputedStyle(room).stroke, mark: getComputedStyle(mk).borderTopColor, bat: bat ? getComputedStyle(bat).backgroundColor : '', batW: bat ? bat.getBoundingClientRect().width : 0, batH: bat ? bat.getBoundingClientRect().height : 0, batSvg: !!bat?.querySelector('svg.ag-pl-batic'), legSvg: !!r.querySelector('.ag-pl-legend .l4 svg.ag-pl-batic'), badge: getComputedStyle(badge).backgroundColor, legend: [...r.querySelectorAll('.ag-pl-legend i')].map((i) => i.className).join() }`);
      check(`${tag}: Bewegung in der Akzentfarbe (seit 1.136.0; Raum, Sensor, Zähler am Stockwerk), die schwache Batterie orange wie jede Wartung`, colors.motion === colors.primary && colors.room === colors.motion && colors.mark === colors.motion && colors.badge === colors.motion && colors.bat === colors.warning && colors.warning !== colors.motion && colors.legend === "l0,l1,l2,l4,l3", JSON.stringify(colors));
      // 1.140.1 (Mockup plan-marken-v1, Variante A): die Batterie-Marke ist eine Kapsel mit liegender Batterie, breiter als hoch, nie wieder der runde Punkt; die Legende zeigt dieselbe Marke
      check(`${tag}: Batterie schwach als orange Kapsel mit liegender Batterie, auch in der Legende`, colors.batSvg && colors.legSvg && colors.batW > colors.batH + 4, JSON.stringify(colors));
      await s.sim(`window.__setState("alarm_control_panel.haus", "triggered", { triggered_by: "binary_sensor.haustuer", arm_mode: "away" })`);
      check(`${tag}: Auslöser des Alarms: sein Raum ist rot`, await s.waitFor("const f=[...r.querySelectorAll('.ag-pl-stage:not(.edit) .ag-pl-room')].find((p) => p.querySelector('title').textContent === 'Flur'); return !!f && f.classList.contains('alarm')"));
      await s.sim(`window.__setState("alarm_control_panel.haus", "armed_away", { triggered_by: null, arm_mode: "away" })`);
      await s.sim(`window.__setState("binary_sensor.rauchmelder_flur", "on")`);
      check(`${tag}: Rauchmelder an: Raum rot (Gefahr, unabhängig vom Alarm)`, await s.waitFor("const f=[...r.querySelectorAll('.ag-pl-stage:not(.edit) .ag-pl-room')].find((p) => p.querySelector('title').textContent === 'Flur'); return !!f && f.classList.contains('alarm')"));
      await s.sim(`window.__setState("binary_sensor.rauchmelder_flur", "off")`);
      await s.sim(`window.__setState("binary_sensor.fenster_bad", "unavailable")`);
      check(`${tag}: nicht erreichbarer Sensor (Störung): rot gestrichelt mit rotem "!", statt des Batterie-Punkts`, await s.waitFor(`const m=r.querySelector('.ag-pl-stage [data-entity="binary_sensor.fenster_bad"]'); const p=document.createElement('span'); p.style.color='var(--ag-error)'; r.querySelector('.ag-pl-card').appendChild(p); const red=getComputedStyle(p).color; p.remove(); const f=m?.querySelector('.ag-pl-flt'); return !!m && m.classList.contains('gone') && getComputedStyle(m).borderTopStyle === 'dashed' && getComputedStyle(m).borderTopColor === red && !!f && f.textContent === '!' && getComputedStyle(f).backgroundColor === red && !m.querySelector('.ag-pl-bat')`));
      // 1.158.0 (Wunsch des Nutzers 2026-12-06): ist der Sensor von "Sensor nicht erreichbar" ausgenommen, bleibt die Marke rot, aber gedämpft
      const flt = () => s.ev(`const m=r.querySelector('.ag-pl-stage [data-entity="binary_sensor.fenster_bad"]'); const f=m?.querySelector('.ag-pl-flt'); return { quiet: !!m?.classList.contains('quiet'), border: m ? getComputedStyle(m).borderTopColor : '', dot: f ? getComputedStyle(f).backgroundColor : '' }`);
      const loud = await flt();
      await s.sim(`window.__notify.exclude = { battery_low: [], sensor_unavailable: ["binary_sensor.fenster_bad"] }`);
      await s.ev("r.host._fetch(); return 1");
      await s.waitFor(`return !!r.querySelector('.ag-pl-stage [data-entity="binary_sensor.fenster_bad"].quiet')`);
      const soft = await flt();
      // Farben kommen als rgb(…) oder, gemischt, als color(srgb r g b) mit Werten von 0 bis 1
      const red = (c) => { const a = /rgba?\(([\d.]+), ([\d.]+), ([\d.]+)/.exec(c); const b = /color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/.exec(c); const v = a ? a.slice(1).map(Number) : b ? b.slice(1).map((x) => Number(x) * 255) : [0, 0, 0]; return v[0] > v[1] + 30 && v[0] > v[2] + 30; };
      check(`${tag}: ausgenommen von "Sensor nicht erreichbar": Marke und "!" gedämpft, aber weiter rötlich`, !loud.quiet && soft.quiet && soft.border !== loud.border && soft.dot !== loud.dot && red(soft.border) && red(soft.dot), JSON.stringify({ loud, soft }));
      await s.sim(`window.__notify.exclude = { battery_low: [], sensor_unavailable: [] }`);
      await s.ev("r.host._fetch(); return 1");
      check(`${tag}: ohne Ausnahme wieder in voller Stärke`, await s.waitFor(`const m=r.querySelector('.ag-pl-stage [data-entity="binary_sensor.fenster_bad"]'); return !!m && !m.classList.contains('quiet')`));
      check(`${tag}: nicht erreichbarer Sensor: Raum grau (nie farbig)`, await s.waitFor("const f=[...r.querySelectorAll('.ag-pl-stage:not(.edit) .ag-pl-room')].find((p) => p.querySelector('title').textContent === 'Bad'); return !!f && f.classList.contains('gone')"));
      await s.sim(`window.__setState("binary_sensor.fenster_bad", "off")`);
      // Nachleuchten der Bewegung
      await s.sim(`window.__setState("binary_sensor.bewegung_flur", "off")`);
      check(`${tag}: Bewegung vorbei: der Raum bleibt noch blau (Nachleuchten 1 Minute)`, await s.waitFor("const f=[...r.querySelectorAll('.ag-pl-stage:not(.edit) .ag-pl-room')].find((p) => p.querySelector('title').textContent === 'Flur'); return !!f && f.classList.contains('warn')"));
      // Raum antippen zeigt seine Sensoren
      await s.click('.ag-pl-stage:not(.edit) .ag-pl-room[data-id="rm_aaaaaaaa0022"]');
      check(`${tag}: Raum antippen: Karte mit seinen Sensoren`, await s.waitFor("return r.querySelectorAll('.ag-pl-side .ag-pl-row').length >= 1 && !!r.querySelector('.ag-pl-room.pick')"));
      // Leere Stelle abwählen (Wunsch des Nutzers 2026-12-01: in der Ansicht liess sich ein Raum nicht mehr abwählen)
      await s.click('.ag-pl-legend');
      check(`${tag}: Klick auf eine leere Stelle der Karte (Legende) hebt die Raumauswahl auf`, await s.waitFor("return !r.querySelector('.ag-pl-room.pick') && !r.querySelector('.ag-pl-side .ag-pl-boxhead [data-pv=room-close]')"));
      await s.click('.ag-pl-stage:not(.edit) .ag-pl-room[data-id="rm_aaaaaaaa0022"]');
      await s.waitFor("return !!r.querySelector('.ag-pl-room.pick')");
      const corner = await s.ev("const b=r.querySelector('.ag-pl-stage:not(.edit)').getBoundingClientRect(); return {x:b.left+4,y:b.top+4}");
      const frame = await s.page.evaluate(() => { const b = document.getElementById("panel-frame").getBoundingClientRect(); return { x: b.left, y: b.top }; });
      await s.page.mouse.click(frame.x + corner.x, frame.y + corner.y);
      check(`${tag}: Klick auf die leere Planfläche (ausserhalb der Räume) hebt die Raumauswahl auf`, await s.waitFor("return !r.querySelector('.ag-pl-room.pick')"));
      await s.click('.ag-pl-stage:not(.edit) .ag-pl-room[data-id="rm_aaaaaaaa0022"]');
      await s.waitFor("return !!r.querySelector('.ag-pl-room.pick')");
      // Ein Marker behält sein Verhalten: öffnet die Sensoransicht und lässt die Auswahl in Ruhe
      // Marker öffnet die Sensoransicht
      await s.click('.ag-pl-stage:not(.edit) .ag-pl-mk[data-entity="binary_sensor.fenster_kueche"]');
      // Seit 1.116.0: zuerst das Mini-Fenster auf dem Plan, "Öffnen" führt zur Sensoransicht
      await s.waitFor("return !!r.querySelector('.ag-pl-tip')");
      await s.click(".ag-pl-tip [data-pv-tipopen]");
      check(`${tag}: Sensor antippen zeigt das Mini-Fenster, "Öffnen" seine Ansicht`, await s.waitFor("return !!r.querySelector('dialog[open]')"));
      await s.ev("r.querySelector('dialog[open] [data-dlg-x]')?.click()");
      await s.wait(200);

      // Die Filter der Übersicht blenden Symbole nur ab: der Plan bleibt voll, passende Symbole bleiben hell
      await s.click('[data-list="filter"][data-filter="open"]');
      check(`${tag}: Filter "Offen" blendet nicht passende Symbole ab, der Plan bleibt voll`, await s.waitFor("const mk=[...r.querySelectorAll('.ag-pl-stage:not(.edit) .ag-pl-mk')]; return mk.length >= 5 && mk.some((m) => m.classList.contains('dim')) && mk.some((m) => !m.classList.contains('dim'))"));
      await s.click('[data-list="filter"][data-filter="all"]');
      check(`${tag}: Filter "Alle": nichts ist mehr abgeblendet`, await s.waitFor("return ![...r.querySelectorAll('.ag-pl-stage:not(.edit) .ag-pl-mk')].some((m) => m.classList.contains('dim'))"));

      // Hohes Fenster am Computer: in der Liste bleiben die Karten der Anlagen fest, im Plan nicht (der Plan braucht die Höhe selbst)
      if (!mobile) {
        const pos = () => s.ev("const t=r.querySelector('.ag-ov-top'); return r.host._content.clientHeight >= 760 ? getComputedStyle(t).position : 'zu niedrig'");
        check(`${tag}: im Plan scrollen die Karten der Anlagen weg (nicht fest)`, (await pos()) === "static");
        await s.click('[data-list-layout="list"]');
        await s.wait(300);
        check(`${tag}: in der Liste bleiben die Karten der Anlagen fest`, (await pos()) === "sticky");
        await s.click('[data-list-layout="plan"]');
        await s.wait(300);
        check(`${tag}: zurück im Plan scrollen die Karten wieder weg`, (await pos()) === "static");
      }

      // Bearbeiten: Fenster, Räume wählen, verschieben
      await s.click('[data-pv="edit"]');
      check(`${tag}: Bearbeiten öffnet mit dem gleichen Stockwerk und keinen Änderungen`, await s.waitFor("return r.getElementById('ag-planedit').open && r.host.planEdit.floorId === 'fl_aaaaaaaa0002'") && (await s.foot()).includes(lang === "de" ? "Keine Änderungen" : "No changes") && (await s.saveBtn()) === true);
      check(`${tag}: im Bearbeiten ist alles neutral (keine Farben, kein Zustand)`, await s.ev("return !r.querySelector('#ag-planedit .ag-pl-room.warn, #ag-planedit .ag-pl-room.alarm, #ag-planedit .ag-pl-mk.warn, #ag-planedit .ag-pl-mk.alarm')"));
      // Seit 1.164.0 steht "Stockwerk hinzufügen" als letzter Knopf in der Leiste: drei Stockwerke und das Plus passen, nichts ist abgeschnitten
      if (mobile) check(`${tag}: Editor: drei Stockwerke und das Plus passen in die Zeile, keines ist abgeschnitten`, await s.ev("const st=r.querySelector('#ag-planedit .ag-pl-strip'); return st.querySelectorAll(':scope > button[data-pe=\"floor\"]').length === 3 && !!st.querySelector(':scope > button[data-pe=\"floor-add\"]') && st.scrollWidth <= st.clientWidth + 1"));
      const room0 = (await s.draft())[1].rooms[1];
      let [rx, ry] = await s.at(430, 160);
      await s.pressAt(rx, ry);
      check(`${tag}: Raum antippen wählt ihn (Griffe)`, await s.waitFor(`return r.host.planEdit.sel?.id === ${JSON.stringify(room0.id)}`));
      const room1 = JSON.parse(JSON.stringify((await s.draft())[1].rooms[1]));
      await s.nudge(1, 0);
      await s.nudge(1, 0);
      const room2 = (await s.draft())[1].rooms[1];
      check(`${tag}: Steuerkreuz verschiebt den ganzen Raum (2 Schritte = 10 Einheiten)`, room2.pts.every(([px, py], i) => px === room1.pts[i][0] + 10 && py === room1.pts[i][1]), JSON.stringify(room2.pts));

      // Konflikt: ein anderes Gerät speichert, während der Entwurf Änderungen trägt
      const serverFloors = await s.floors();
      await s.sim(`window.__setPlans(${JSON.stringify(serverFloors.map((f) => ({ ...f, name: f.id === "fl_aaaaaaaa0003" ? "Nebengebäude" : f.name })))})`);
      await s.ev("r.host._fetch()");
      check(`${tag}: Konflikt: Hinweis in der Fusszeile, "Speichern" gesperrt`, await s.waitFor(`return r.querySelector('#ag-planedit .ag-pl-foot')?.textContent.includes(${JSON.stringify(t.conflict)})`) && (await s.saveBtn()) === true);
      await s.click('#ag-planedit [data-pe="reload"]');
      check(`${tag}: "Neu laden" übernimmt den Stand des Servers und verwirft den Entwurf`, await s.waitFor("return r.host.planEdit.draft?.floors?.[2]?.name === 'Nebengebäude'") && (await s.draft())[2].name === "Nebengebäude" && JSON.stringify((await s.draft())[1].rooms[1].pts) === JSON.stringify(room1.pts) && (await s.foot()).includes(lang === "de" ? "Keine Änderungen" : "No changes"));
      // Ein unberührter Entwurf folgt dem Server ohne Meldung
      await s.sim(`window.__setPlans(${JSON.stringify(serverFloors)})`);
      await s.ev("r.host._fetch()");
      check(`${tag}: unberührter Entwurf folgt dem Server ohne Konflikt`, await s.waitFor("return r.host.planEdit.draft?.floors[2]?.name === 'Garage' && !r.host.planEdit.conflict"));

      // Stockwerke verwalten
      await s.click('#ag-planedit [data-pe="floors"]');
      // 1.177.0 (Meldung des Nutzers 2026-12-08): die Liste steht in der Reihenfolge der Leiste, die oberste Zeile ist dort ganz links
      check(`${tag}: Stockwerke: Liste in der Reihenfolge der Leiste (oberste Zeile = ganz links)`, await s.waitFor("const d=r.getElementById('ag-plfloors'); const bar=[...r.querySelectorAll('#ag-planedit [data-pe=floor]')].map((b)=>b.dataset.id); return d.open && [...d.querySelectorAll('[data-pe=floor-edit]')].map((b) => b.dataset.id).join() === 'fl_aaaaaaaa0001,fl_aaaaaaaa0002,fl_aaaaaaaa0003' && (!bar.length || bar.join() === 'fl_aaaaaaaa0001,fl_aaaaaaaa0002,fl_aaaaaaaa0003')"));
      const one = lang === "de" ? "1 Sensor · 1 Zone" : "1 sensor · 1 zone";
      check(`${tag}: Stockwerke: Einzahl bei einem Sensor und einem Raum ("${one}")`, await s.ev(`return [...r.querySelectorAll('#ag-plfloors .ag-pl-floorrow small')].some((e) => e.textContent.startsWith(${JSON.stringify(one)}))`));
      await s.click('#ag-plfloors [data-pe="floor-down"][data-id="fl_aaaaaaaa0001"]');
      check(`${tag}: Stockwerk nach unten: in der Leiste eine Stelle nach rechts`, (await s.draft()).map((f) => f.id).join() === "fl_aaaaaaaa0002,fl_aaaaaaaa0001,fl_aaaaaaaa0003");
      await s.click('#ag-plfloors [data-pe="floor-up"][data-id="fl_aaaaaaaa0001"]');
      check(`${tag}: Stockwerk nach oben: in der Leiste wieder eine Stelle nach links`, (await s.draft()).map((f) => f.id).join() === "fl_aaaaaaaa0001,fl_aaaaaaaa0002,fl_aaaaaaaa0003");
      if (!mobile) {
        // Am Greifer ziehen: die Linie zeigt die Stelle, die Reihenfolge ändert erst beim Loslassen, ein Rückgängig-Schritt; Pfeiltasten am Greifer
        const fb = await (await s.page.$("#panel-frame")).boundingBox();
        const box = (id) => s.ev(`const b=[...r.querySelectorAll('#ag-plfloors [data-pe=floor-grip]')].find((x)=>x.dataset.id===${JSON.stringify(id)}).getBoundingClientRect(); const row=b; return { x: b.left + b.width / 2, y: b.top + b.height / 2 }`);
        const rowTop = (id) => s.ev(`return r.querySelector('#ag-plfloors .ag-pl-floorrow[data-id=${id}]').getBoundingClientRect().top`);
        const g3 = await box("fl_aaaaaaaa0003");
        const top1 = await rowTop("fl_aaaaaaaa0001");
        const undoBefore = await s.ev("return r.host.planEdit.undoStack.length");
        await s.page.mouse.move(fb.x + g3.x, fb.y + g3.y);
        await s.page.mouse.down();
        await s.page.mouse.move(fb.x + g3.x, fb.y + (g3.y + top1) / 2, { steps: 6 });
        await s.page.mouse.move(fb.x + g3.x, fb.y + top1 + 3, { steps: 6 });
        const during = await s.ev("const b=r.querySelector('#ag-plfloors .ag-pl-floorlist'); const l=b.querySelector('.ag-col-drop'); return { line: !!l && !l.hidden, drag: b.querySelector('.ag-pl-floorrow.drag')?.dataset.id, order: r.host.planEdit.draft.floors.map((f)=>f.id).join() }");
        check(`${tag}: Stockwerk am Greifer ziehen: Linie an der Einfügestelle, Zeile hervorgehoben, Reihenfolge noch unverändert`, during.line && during.drag === "fl_aaaaaaaa0003" && during.order === "fl_aaaaaaaa0001,fl_aaaaaaaa0002,fl_aaaaaaaa0003", JSON.stringify(during));
        await s.page.mouse.up();
        await s.wait(200);
        const after = await s.ev("return { order: r.host.planEdit.draft.floors.map((f)=>f.id).join(), list: [...r.querySelectorAll('#ag-plfloors [data-pe=floor-edit]')].map((b)=>b.dataset.id).join(), bar: [...r.querySelectorAll('#ag-planedit [data-pe=floor]')].map((b)=>b.dataset.id).join(), undo: r.host.planEdit.undoStack.length, left: !!r.querySelector('#ag-plfloors .ag-col-drop') }");
        check(`${tag}: losgelassen: das Stockwerk steht zuoberst und in der Leiste ganz links, ein Rückgängig-Schritt, keine Linie mehr`, after.order === "fl_aaaaaaaa0003,fl_aaaaaaaa0001,fl_aaaaaaaa0002" && after.list === after.order && (!after.bar || after.bar === after.order) && after.undo === undoBefore + 1 && !after.left, JSON.stringify(after));
        await s.ev("[...r.querySelectorAll('#ag-plfloors [data-pe=floor-grip]')].find((x)=>x.dataset.id==='fl_aaaaaaaa0003').focus(); return 1");
        await s.page.keyboard.press("ArrowDown");
        await s.wait(150);
        check(`${tag}: Pfeil nach unten am Greifer: eine Stelle weiter, der Greifer behält den Fokus`, (await s.draft()).map((f) => f.id).join() === "fl_aaaaaaaa0001,fl_aaaaaaaa0003,fl_aaaaaaaa0002" && await s.ev("return r.activeElement?.dataset?.pe === 'floor-grip' && r.activeElement.dataset.id === 'fl_aaaaaaaa0003'"));
        // Das Fenster "Stockwerke" liegt über dem Editor; Rückgängig gilt dort wie mit dem Knopf in der Fusszeile
        await s.ev("r.host.planEdit.undo(); r.host.planEdit.undo(); return 1");
        await s.wait(150);
        check(`${tag}: zweimal Rückgängig: die alte Reihenfolge`, (await s.draft()).map((f) => f.id).join() === "fl_aaaaaaaa0001,fl_aaaaaaaa0002,fl_aaaaaaaa0003");
      }
      await s.click('#ag-plfloors [data-pe="floor-del"][data-id="fl_aaaaaaaa0003"]');
      check(`${tag}: Stockwerk mit Inhalt löschen fragt nach`, await s.waitFor(`const c=r.getElementById('ag-confirm'); return !!c && c.open && c.textContent.includes(${JSON.stringify(t.delTitle)})`));
      await s.ev("r.querySelector('#ag-confirm [data-c=no]')?.click()");
      await s.wait(150);
      check(`${tag}: "Abbrechen" behält das Stockwerk`, (await s.draft()).length === 3);
      await s.click('#ag-plfloors [data-pe="floor-del"][data-id="fl_aaaaaaaa0003"]');
      await s.waitFor("return !!r.getElementById('ag-confirm')?.open");
      await s.ev("r.querySelector('#ag-confirm [data-c=yes]')?.click()");
      await s.wait(250);
      check(`${tag}: bestätigt: Stockwerk samt Räumen und Sensoren ist weg`, (await s.draft()).length === 2 && !(await s.draft()).some((f) => f.id === "fl_aaaaaaaa0003"));
      await s.click('#ag-plfloors [data-pe="floors-close"]');

      // Planbild hochladen (echtes PNG, 400 x 200 -> Höhe 500)
      await s.click('#ag-planedit [data-pe="floors"]');
      await s.click('#ag-plfloors [data-pe="floor-edit"][data-id="fl_aaaaaaaa0001"]');
      check(`${tag}: Stockwerk bearbeiten: Formular mit Name, Kurzname, Bild`, await s.waitFor("const d=r.getElementById('ag-plfloor'); return d.open && d.querySelector('[data-pe=fl-name]').value === 'Keller' && d.querySelector('[data-pe=fl-short]').value === 'KG'"));
      const input = await s.el("#ag-plfloor [data-pe=fl-file]");
      await input.setInputFiles({ name: "keller.png", mimeType: "image/png", buffer: png(400, 200) });
      check(`${tag}: Bild hochgeladen: Vorschau, Masse in der Zeile`, await s.waitFor("const d=r.getElementById('ag-plfloor'); return !!d.querySelector('.ag-pl-drop .thumb img') && /400/.test(d.querySelector('.ag-pl-drop .tx').textContent)", 8000));
      const up = await s.sim("return window.__planUploads");
      check(`${tag}: ans Server ging ein PNG (nicht grösser als das Original)`, up.length === 1 && up[0].type === "image/png", JSON.stringify(up));
      await s.click('#ag-plfloor [data-pe="floor-ok"]');
      const fl = (await s.draft()).find((f) => f.id === "fl_aaaaaaaa0001");
      check(`${tag}: Stockwerk trägt das Bild; Höhe folgt dem Seitenverhältnis (500), Sensor und Raum bleiben im Verhältnis`, !!fl.image && fl.h === 500 && fl.marks[0].y === Math.round((300 * 500) / 750) && fl.rooms[0].pts[2][1] === Math.round((500 * 500) / 750), JSON.stringify([fl.image, fl.h, fl.marks[0], fl.rooms[0].pts[2]]));
      // Fehler beim Bild
      await s.click('#ag-plfloors [data-pe="floor-edit"][data-id="fl_aaaaaaaa0001"]');
      const upload = async (file) => (await s.el("#ag-plfloor [data-pe=fl-file]")).setInputFiles(file);
      await upload({ name: "plan.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 test") });
      check(`${tag}: PDF wird abgelehnt mit klarem Hinweis`, await s.waitFor(`return r.querySelector('#ag-plfloor [role=alert]')?.textContent.includes(${JSON.stringify(t.pdf)})`));
      await upload({ name: "kaputt.png", mimeType: "image/png", buffer: Buffer.from("das ist kein bild, aber lang genug") });
      check(`${tag}: kaputte Datei: der Browser kann sie nicht lesen`, await s.waitFor(`return r.querySelector('#ag-plfloor [role=alert]')?.textContent.includes(${JSON.stringify(t.unreadable)})`));
      await upload({ name: "klein.png", mimeType: "image/png", buffer: png(32, 32) });
      check(`${tag}: zu kleines Bild wird abgelehnt`, await s.waitFor(`return r.querySelector('#ag-plfloor [role=alert]')?.textContent.includes(${JSON.stringify(t.small)})`));
      await s.sim("window.__planUploadFail = { status: 500 }");
      await upload({ name: "a.png", mimeType: "image/png", buffer: png(120, 90) });
      check(`${tag}: Serverfehler beim Hochladen: lesbarer Text`, await s.waitFor(`return r.querySelector('#ag-plfloor [role=alert]')?.textContent.includes(${JSON.stringify(t.server)})`));
      await s.sim("window.__planUploadFail = { network: true }");
      await upload({ name: "b.png", mimeType: "image/png", buffer: png(120, 90) });
      check(`${tag}: keine Verbindung beim Hochladen: lesbarer Text`, await s.waitFor(`return r.querySelector('#ag-plfloor [role=alert]')?.textContent.includes(${JSON.stringify(t.network)})`));
      check(`${tag}: nach einem Fehler bleibt das Bild des Stockwerks unverändert`, (await s.draft()).find((f) => f.id === "fl_aaaaaaaa0001").image === fl.image);
      await s.click('#ag-plfloor [data-pe="floor-cancel"]');
      await s.click('#ag-plfloors [data-pe="floors-close"]');
      // Werkzeugwechsel zeichnet das Fenster neu: das grosse Planbild darf dabei nicht neu aufgebaut werden (Meldung "Hänger" des Nutzers 2026-12-01)
      check(`${tag}: Planbild im Editor geladen`, await s.waitFor("const i=r.querySelector('#ag-planedit .ag-pl-img'); if(!i||!i.complete) return false; window.__plImg=i; return true"));
      await s.click('#ag-planedit [data-pe="tool"][data-tool="sensor"]');
      await s.wait(300);
      check(`${tag}: Werkzeugwechsel baut das Planbild nicht neu auf (kein Hänger bei grossen Bildern)`, await s.ev("const i=r.querySelector('#ag-planedit .ag-pl-img'); return !!i && i === window.__plImg"));
      await s.click('#ag-planedit [data-pe="tool"][data-tool="select"]');

      // Speichern mit Bild
      await s.click('#ag-planedit [data-pe="save"]');
      check(`${tag}: Speichern mit Bild: Server kennt es jetzt`, await s.waitFor("return !r.getElementById('ag-planedit').open") && Object.keys(await s.sim("return window.__planPayload().images")).length === 2);
      await s.wait(500);
      await s.click('.ag-pl-strip button[data-id="fl_aaaaaaaa0001"]');
      check(`${tag}: Ansicht zeigt das neue Bild (blob)`, await s.waitFor("const i=r.querySelector('.ag-pl-stage .ag-pl-img'); return !!i && i.complete && i.naturalWidth === 400"));

      // Verwerfen
      await s.click('[data-pv="edit"]');
      await s.waitFor("return r.getElementById('ag-planedit').open");
      await s.click('#ag-planedit [data-pe="tool"][data-tool="sensor"]');
      await s.click('#ag-planedit [data-pe="floors"]');
      await s.click('#ag-plfloors [data-pe="floor-del"][data-id="fl_aaaaaaaa0001"]');
      await s.waitFor("return !!r.getElementById('ag-confirm')?.open");
      await s.ev("r.querySelector('#ag-confirm [data-c=yes]')?.click()");
      await s.wait(350);
      await s.click('#ag-plfloors [data-pe="floors-close"]');
      check(`${tag}: Änderung im Entwurf`, (await s.saveBtn()) === false);
      await s.click('#ag-planedit [data-pe="cancel"]');
      check(`${tag}: "Abbrechen" mit Änderungen fragt nach (nichts geht still verloren)`, await s.waitFor("const d=r.getElementById('ag-confirm'); return !!d && d.open"));
      await s.ev("r.querySelector('#ag-confirm [data-c=no]')?.click()");
      check(`${tag}: "Abbrechen" in der Rückfrage lässt das Fenster mit dem Entwurf offen`, await s.waitFor("return r.getElementById('ag-planedit').open && !r.getElementById('ag-confirm').open") && (await s.saveBtn()) === false);
      await s.click('#ag-planedit [data-dlg-x]');
      check(`${tag}: auch das X fragt bei offenen Änderungen`, await s.waitFor("return !!r.getElementById('ag-confirm')?.open"));
      await s.ev("r.querySelector('#ag-confirm [data-c=yes]')?.click()");
      check(`${tag}: Verwerfen schliesst; der Server-Stand bleibt unberührt`, await s.waitFor("return !r.getElementById('ag-planedit').open") && (await s.floors()).length === 2);
      await s.click('[data-pv="edit"]');
      await s.waitFor("return r.getElementById('ag-planedit').open");
      check(`${tag}: erneut geöffnet: wieder der Stand des Servers, keine Änderungen`, (await s.draft()).length === 2 && (await s.saveBtn()) === true);
      await s.page.keyboard.press("Escape");
      check(`${tag}: Escape ohne Änderungen schliesst ohne Rückfrage`, await s.waitFor("return !r.getElementById('ag-planedit').open && !r.getElementById('ag-confirm').open"));
      check(`${tag}: keine Fehler in der Konsole`, s.errors.length === 0, JSON.stringify(s.errors));
      await s.ctx.close();
    }
  }
}
await browser.close();
done();
