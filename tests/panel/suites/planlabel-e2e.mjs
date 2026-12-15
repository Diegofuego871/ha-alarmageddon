// 1.141.0 (Wunsch des Nutzers 2026-12-04): Lage des Namens einer Form im Plan-Editor. Die Leiste hat Oben, Mitte, Unten (in einer Linie) und
// "Manuell"; "Links" und "Rechts" gibt es nicht mehr. "Manuell" beginnt dort, wo der Name stand (kein Sprung), die Form leuchtet auf, der Name
// lässt sich ziehen wie ein Sensor und mit dem Steuerkreuz bewegen; jede Geste ist ein Rückgängig-Schritt, gespeichert wird mit "Speichern".
// Ein alter Plan mit "left" steht nach der Umrechnung des Servers (plans._legacy_label) als "Manuell" an derselben Stelle.
// 1.141.1 (Code-Review): ein Planbild mit anderem Seitenverhältnis rechnet den manuellen Punkt mit um wie Sensoren und Formen (auch den gemerkten
// eines ausgeschalteten Namens); vorher stand der Name neben seiner Form, und bei einem kürzeren Bild lehnte der Server das Speichern ab.
import zlib from "node:zlib";
import { check, done, launch, open } from "../lib.mjs";

// Ein gültiges PNG ohne Bibliothek (wie in plan-e2e.mjs), damit der Test ein echtes Bild mit anderem Seitenverhältnis hochladen kann
const CRC = Array.from({ length: 256 }, (_x, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]); const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body)); return Buffer.concat([len, body, crc]); };
function png(w, h) {
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  const rows = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3; rows[o] = rows[o + 1] = rows[o + 2] = x % 50 < 2 || y % 50 < 2 ? 150 : 246; }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}

const browser = await launch();
const KUECHE = "rm_aaaaaaaa0022";
const FLUR = "rm_aaaaaaaa0021";
// Umrechnung des Servers für "Flur" mit "left" (Schrift "m"): tests/test_plans.py -k manual_label prüft dieselben Zahlen
const FLUR_LEFT = { lx: 67, ly: 170 };
const T = {
  de: { pos: ["Oben", "Mitte", "Unten", "Manuell"], hint: "das Steuerkreuz bewegt den Namen" },
  en: { pos: ["Top", "Centre", "Bottom", "Manual"], hint: "the arrow pad moves the name" },
};

for (const mobile of [false, true]) {
  for (const lang of ["de", "en"]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const s = await open(browser, mobile ? { mobile: true, lang, query: "&plan=sample" } : { lang, query: "&plan=sample", size: { width: 1400, height: 950 } });
    const cdp = mobile ? await s.page.context().newCDPSession(s.page) : null;
    const off = () => s.page.evaluate(() => { const b = document.getElementById("panel-frame").getBoundingClientRect(); return { x: b.left, y: b.top }; });
    // Mitte des Namens auf der Fläche in Planeinheiten (und auf dem Bildschirm)
    const label = (root, name) => s.ev(`const st=r.querySelector(${JSON.stringify(root)} + ' .ag-pl-stage'); const l=[...st.querySelectorAll('.ag-pl-rlab')].find((x)=>x.textContent.trim()===${JSON.stringify(name)}); if(!l) return null; const a=st.getBoundingClientRect(); const H=Number(st.style.getPropertyValue('--plh')); const b=l.getBoundingClientRect(); return {x:(b.left+b.width/2-a.left)/a.width*1000, y:(b.top+b.height/2-a.top)/a.height*H, left:(b.left-a.left)/a.width*1000, w:b.width/a.width*1000, sx:b.left+b.width/2, sy:b.top+b.height/2, px:a.width/1000, cls:l.className}`);
    const draftRoom = (id) => s.ev(`const e=r.host.planEdit; for (const f of e.draft.floors) { const x=f.rooms.find((q)=>q.id===${JSON.stringify(id)}); if (x) return JSON.parse(JSON.stringify(x)); } return null`);
    const drag = async (x1, y1, x2, y2) => {
      const f = await off();
      [x1, y1, x2, y2] = [x1 + f.x, y1 + f.y, x2 + f.x, y2 + f.y];
      if (!mobile) {
        await s.page.mouse.move(x1, y1);
        await s.page.mouse.down();
        await s.page.mouse.move((x1 + x2) / 2, (y1 + y2) / 2, { steps: 4 });
        await s.page.mouse.move(x2, y2, { steps: 4 });
        await s.page.mouse.up();
      } else {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x1, y: y1 }] });
        for (let i = 1; i <= 6; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x1 + ((x2 - x1) * i) / 6, y: y1 + ((y2 - y1) * i) / 6 }] });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      }
      await s.page.waitForTimeout(300);
    };
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage .ag-pl-img')");
    await s.ev("const b=r.querySelector('.ag-pl-card [data-pv=floor][data-id=\"fl_aaaaaaaa0002\"], .ag-pl-card [data-floor=\"fl_aaaaaaaa0002\"]'); b?.click(); return 1");
    await s.waitFor("return [...r.querySelectorAll('.ag-pl-card .ag-pl-rlab')].some((l)=>l.textContent.trim()==='Flur')");

    // ----- Alter Plan: "left" (bis 1.141.x) und die Umrechnung des Servers sehen gleich aus -----
    await s.sim("const f=window.__sampleFloors(); f[1].rooms[0].label='left'; window.__setPlans(f); return 1");
    await s.ev("r.host._fetch(); return 1");
    check(`${tag}: alter Plan mit "left" steht im Nachbau wie bis 1.141.x (Text beginnt am Punkt)`, await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-rlab.a-start')"));
    const before = await label(".ag-pl-card", "Flur");
    await s.sim(`const f=window.__sampleFloors(); Object.assign(f[1].rooms[0], { label: 'manual', lx: ${FLUR_LEFT.lx}, ly: ${FLUR_LEFT.ly} }); window.__setPlans(f); return 1`);
    await s.ev("r.host._fetch(); return 1");
    await s.waitFor("return !r.querySelector('.ag-pl-card .ag-pl-rlab.a-start')");
    const after = await label(".ag-pl-card", "Flur");
    const dx = after.x - before.x;
    const dyU = after.y - before.y;
    console.log(`INFO ${tag}: alter Name "left" -> manuell: Mitte um ${dx.toFixed(1)} Planeinheiten (${(dx * after.px).toFixed(1)} px) verschoben, Höhe ${dyU.toFixed(1)}, Breite ${after.w.toFixed(0)} Einheiten`);
    check(`${tag}: alter Plan mit "left": der manuelle Name steht auf gleicher Höhe und mittig, nicht mehr am Rand ausgerichtet`, Math.abs(dyU) < 1.5 && !/a-start|a-end/.test(after.cls), JSON.stringify({ before, after }));
    // Am Computer (Übersicht rund 800 px breit) auf wenige Bildpunkte gleich; am Handy wächst der Name anders als der Plan (Restabweichung)
    check(`${tag}: alter Plan mit "left": die Mitte des Namens bleibt ${mobile ? "innerhalb seiner Breite" : "auf höchstens 8 px"} an derselben Stelle`,
      mobile ? Math.abs(dx) < after.w : Math.abs(dx * after.px) <= 8, `${dx.toFixed(1)} Einheiten, ${(dx * after.px).toFixed(1)} px`);
    await s.sim("window.__setPlans(window.__sampleFloors()); return 1");
    await s.ev("r.host._fetch(); return 1");
    await s.waitFor("return !r.querySelector('.ag-pl-card .ag-pl-rlab.a-start') && ![...r.querySelectorAll('.ag-pl-card .ag-pl-rlab')].some((l)=>l.className.includes('mv'))");

    // ----- Editor: Leiste "Lage" -----
    await s.tap('[data-pv="edit"]');
    await s.waitFor("return r.host.planEdit.active && !!r.host.planEdit.draft && !!r.querySelector('#ag-planedit .ag-pl-stage')");
    await s.ev("const b=r.querySelector('#ag-planedit [data-pe=floor][data-id=\"fl_aaaaaaaa0002\"]'); b.click(); return 1");
    await s.waitFor("return r.host.planEdit.floor()?.id === 'fl_aaaaaaaa0002'");
    await s.ev(`const e=r.host.planEdit; e.sel={kind:'room',id:${JSON.stringify(KUECHE)},corner:null}; e.render(); return 1`);
    const SIDE = "#ag-planedit [data-pe-part=sellabel]";
    await s.waitFor(`return !!r.querySelector(${JSON.stringify(SIDE)})`);
    const bar = await s.ev(`const b=[...r.querySelectorAll(${JSON.stringify(SIDE)} + ' [data-pe=rm-label-pos]')]; return {v:b.map((x)=>x.dataset.v), t:b.map((x)=>x.textContent.trim()), rows:new Set(b.map((x)=>Math.round(x.getBoundingClientRect().top))).size, on:b.find((x)=>x.classList.contains('on'))?.dataset.v}`);
    check(`${tag}: Leiste "Lage": genau Oben, Mitte, Unten, Manuell in dieser Reihenfolge, in einer Zeile, "Mitte" gewählt`,
      JSON.stringify(bar.v) === '["top","center","bottom","manual"]' && JSON.stringify(bar.t) === JSON.stringify(T[lang].pos) && bar.rows === 1 && bar.on === "center", JSON.stringify(bar));
    check(`${tag}: kein "Links" und kein "Rechts" mehr`, !(await s.ev("return !!r.querySelector('#ag-planedit [data-pe=rm-label-pos][data-v=left], #ag-planedit [data-pe=rm-label-pos][data-v=right]')")));

    // ----- "Manuell": kein Sprung, die Form leuchtet, der Name ist greifbar -----
    // Von "Unten" nach "Mitte" (am Handy decken oben das Küchenfenster und unten der Griff der Kante den Namen zu: dort ziehe man die Ecke)
    await s.tap(`${SIDE} [data-pe="rm-label-pos"][data-v="bottom"]`);
    await s.tap(`${SIDE} [data-pe="rm-label-pos"][data-v="center"]`);
    const topSpot = await label("#ag-planedit", "Küche");
    const undo0 = await s.ev("return r.host.planEdit.undoStack.length");
    await s.tap(`${SIDE} [data-pe="rm-label-pos"][data-v="manual"]`);
    let room = await draftRoom(KUECHE);
    const manSpot = await label("#ag-planedit", "Küche");
    check(`${tag}: "Manuell": im Entwurf label "manual" mit ganzzahligem Punkt, ein Rückgängig-Schritt`,
      room.label === "manual" && Number.isInteger(room.lx) && Number.isInteger(room.ly) && (await s.ev("return r.host.planEdit.undoStack.length")) === undo0 + 1, JSON.stringify(room));
    check(`${tag}: "Manuell" beginnt dort, wo der Name stand (kein Sprung, höchstens 1,5 px)`, Math.hypot(manSpot.sx - topSpot.sx, manSpot.sy - topSpot.sy) <= 1.5, JSON.stringify({ topSpot, manSpot }));
    check(`${tag}: die Form leuchtet auf, der Name ist hervorgehoben und greifbar`, await s.ev(`const st=r.querySelector('#ag-planedit .ag-pl-stage'); const l=[...st.querySelectorAll('.ag-pl-rlab')].find((x)=>x.textContent.trim()==='Küche'); return !!st.querySelector('.ag-pl-room.sel[data-pe-room=${KUECHE}]') && l.classList.contains('mv') && l.classList.contains('sel') && getComputedStyle(l).pointerEvents === 'auto' && l.dataset.peLabel === '${KUECHE}'`));
    check(`${tag}: andere Namen (nicht manuell) bleiben ungreifbar`, await s.ev("const l=[...r.querySelectorAll('#ag-planedit .ag-pl-rlab')].find((x)=>x.textContent.trim()==='Flur'); return !l.classList.contains('mv') && getComputedStyle(l).pointerEvents === 'none'"));
    check(`${tag}: Hinweis: ohne gewählte Ecke bewegt das Steuerkreuz den Namen`, await s.ev(`return r.querySelector('#ag-planedit .ag-pl-side').textContent.includes(${JSON.stringify(T[lang].hint)})`));

    // ----- Ziehen -----
    // Ohne Hilfslinien (1.183.0): hier zählt die Lage genau unter dem Finger; das Einrasten an einer Flucht prüft planguides-e2e.mjs
    await s.ev("r.host.planEdit.guides = false; const st=r.querySelector('#ag-planedit [data-pe-stage]'); st.scrollIntoView({block:'center'}); return 1");
    await s.page.waitForTimeout(250);
    const g0 = await label("#ag-planedit", "Küche");
    const lab0 = await draftRoom(KUECHE);
    const undo1 = await s.ev("return r.host.planEdit.undoStack.length");
    await drag(g0.sx, g0.sy, g0.sx - 60, g0.sy + 45);
    room = await draftRoom(KUECHE);
    const g1 = await label("#ag-planedit", "Küche");
    const expX = lab0.lx - 60 / g0.px;
    check(`${tag}: Ziehen verschiebt den Namen (Entwurf und Anzeige), ein Rückgängig-Schritt`,
      Math.abs(room.lx - expX) <= 12 && room.ly > lab0.ly && Math.abs(room.ly - (lab0.ly + 45 / g0.px * 1)) <= 40 && Math.abs(g1.sx - (g0.sx - 60)) <= 8 && Math.abs(g1.sy - (g0.sy + 45)) <= 8 && (await s.ev("return r.host.planEdit.undoStack.length")) === undo1 + 1,
      JSON.stringify({ lab0, room, expX, g0, g1 }));
    check(`${tag}: nach dem Ziehen bleibt die Form gewählt (Seitenleiste mit "Name auf dem Plan")`, await s.ev(`return r.host.planEdit.sel?.id === ${JSON.stringify(KUECHE)} && !!r.querySelector(${JSON.stringify(SIDE)})`));
    await s.ev("const b=[...r.querySelectorAll('#ag-planedit [data-pe=undo]')].find((x)=>x.offsetParent!==null); b.click(); return 1");
    room = await draftRoom(KUECHE);
    check(`${tag}: Rückgängig stellt den Punkt vor dem Ziehen wieder her`, room.lx === lab0.lx && room.ly === lab0.ly, JSON.stringify({ lab0, room }));
    // Nie ausserhalb der Planfläche
    await s.ev(`const e=r.host.planEdit; e.sel={kind:'room',id:${JSON.stringify(KUECHE)},corner:null}; e.render(); return 1`);
    const g2 = await label("#ag-planedit", "Küche");
    await drag(g2.sx, g2.sy, g2.sx, g2.sy - 400);
    room = await draftRoom(KUECHE);
    check(`${tag}: der Name bleibt auf der Planfläche (oben höchstens bis 0)`, room.ly >= 0 && room.ly <= 5, JSON.stringify(room));
    await s.ev("const b=[...r.querySelectorAll('#ag-planedit [data-pe=undo]')].find((x)=>x.offsetParent!==null); b.click(); return 1");

    // ----- Steuerkreuz -----
    await s.ev(`const e=r.host.planEdit; e.sel={kind:'room',id:${JSON.stringify(KUECHE)},corner:null}; e.render(); return 1`);
    const pts0 = JSON.stringify((await draftRoom(KUECHE)).pts);
    const step = await s.ev("return r.host.planEdit.step");
    const undo2 = await s.ev("return r.host.planEdit.undoStack.length");
    await s.ev("const b=r.querySelector('#ag-planedit [data-pe=nudge][data-dx=\"1\"][data-dy=\"0\"]'); b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true,pointerType:'touch',pointerId:9})); window.dispatchEvent(new PointerEvent('pointerup',{pointerId:9})); return 1");
    await s.page.waitForTimeout(120);
    room = await draftRoom(KUECHE);
    check(`${tag}: Steuerkreuz: der Name rückt um einen Schritt nach rechts, die Form bleibt, ein Rückgängig-Schritt`,
      room.lx === lab0.lx + step && room.ly === lab0.ly && JSON.stringify(room.pts) === pts0 && (await s.ev("return r.host.planEdit.undoStack.length")) === undo2 + 1, JSON.stringify({ step, lab0, room }));

    // ----- Die Form ziehen: der Name geht mit -----
    const before2 = await draftRoom(KUECHE);
    const roomPt = await s.ev(`const st=r.querySelector('#ag-planedit [data-pe-stage]'); const a=st.getBoundingClientRect(); const H=Number(st.style.getPropertyValue('--plh')); return {x:a.left+(420/1000)*a.width, y:a.top+(230/H)*a.height}`);
    await drag(roomPt.x, roomPt.y, roomPt.x + 30, roomPt.y);
    room = await draftRoom(KUECHE);
    const moved = room.pts[0][0] - before2.pts[0][0];
    check(`${tag}: die Form ziehen nimmt den manuellen Namen mit`, moved > 0 && room.lx - before2.lx === moved && room.ly === before2.ly, JSON.stringify({ before2, room }));
    await s.ev("const b=[...r.querySelectorAll('#ag-planedit [data-pe=undo]')].find((x)=>x.offsetParent!==null); b.click(); return 1");

    // ----- Speichern -----
    const want = await draftRoom(KUECHE);
    await s.tap('#ag-planedit [data-pe="save"]');
    await s.waitFor("return !r.getElementById('ag-planedit').open");
    const saved = await s.sim(`for (const f of window.__planGet().floors) { const x=f.rooms.find((q)=>q.id===${JSON.stringify(KUECHE)}); if (x) return x; } return null`);
    check(`${tag}: Speichern schickt "manual" mit dem Punkt`, saved?.label === "manual" && saved.lx === want.lx && saved.ly === want.ly, JSON.stringify(saved));

    // ----- Ansicht: der Name steht an seiner Stelle, nicht greifbar -----
    await s.waitFor("return [...r.querySelectorAll('.ag-pl-card .ag-pl-rlab')].some((l)=>l.textContent.trim()==='Küche')");
    // Die Übersicht zeichnet nach dem Speichern neu: höchstens 5 s warten, bis der Name dort steht (bleibt er alt, scheitert die Prüfung unten)
    let view = null;
    for (let k = 0; k < 25; k++) {
      view = await label(".ag-pl-card", "Küche");
      if (view && Math.abs(view.x - want.lx) * view.px <= 2 && Math.abs(view.y - want.ly) * view.px <= 2) break;
      await s.page.waitForTimeout(200);
    }
    check(`${tag}: Ansicht: der Name steht mittig auf seinem Punkt (auf 2 px)`, Math.abs(view.x - want.lx) * view.px <= 2 && Math.abs(view.y - want.ly) * view.px <= 2, JSON.stringify({ view, want }));
    check(`${tag}: Ansicht: der Name ist nicht greifbar`, await s.ev("const l=[...r.querySelectorAll('.ag-pl-card .ag-pl-rlab')].find((x)=>x.textContent.trim()==='Küche'); return !l.classList.contains('mv') && getComputedStyle(l).pointerEvents === 'none'"));

    // ----- Wieder "Oben": der Punkt fällt weg; Name aus und wieder an: der manuelle Punkt kommt zurück -----
    // Jeder Schritt wartet sicher (die CI ist langsamer): scheitert einer, steht der Zustand des Editors in der Meldung
    const state = () => s.ev(`const e=r.host.planEdit; return JSON.stringify({open:r.getElementById('ag-planedit')?.open, active:e.active, fl:e.floorId, sel:e.sel, side:!!r.querySelector(${JSON.stringify(SIDE)}), tab:r.querySelector('#ag-planedit .ag-pl-sidetabs .on')?.dataset.v})`);
    const must = async (code, what, ms = 10000) => { if (!(await s.waitFor(code, ms))) throw new Error(`${tag}: ${what} – ${await state()}`); };
    await must("return !r.getElementById('ag-planedit').open", "Editor nach dem Speichern zu");
    await s.ev("r.querySelector('[data-pv=\"edit\"]').click(); return 1");
    await must("return r.host.planEdit.active && !!r.host.planEdit.draft && !!r.querySelector('#ag-planedit .ag-pl-stage') && r.getElementById('ag-planedit').open", "Editor wieder offen");
    await s.ev("const b=r.querySelector('#ag-planedit [data-pe=floor][data-id=\"fl_aaaaaaaa0002\"]'); b.click(); return 1");
    await must("return r.host.planEdit.floor()?.id === 'fl_aaaaaaaa0002'", "Erdgeschoss gewählt");
    let sideOk = false;
    for (let k = 0; k < 4 && !sideOk; k++) {
      await s.ev(`const e=r.host.planEdit; e.sel={kind:'room',id:${JSON.stringify(KUECHE)},corner:null}; e.render(); return 1`);
      sideOk = await s.waitFor(`return !!r.querySelector(${JSON.stringify(SIDE)} + ' [data-pe="rm-label-toggle"]')`, 2500);
    }
    if (!sideOk) throw new Error(`${tag}: Schalter "Name anzeigen" fehlt – ${await state()}`);
    await s.tap(`${SIDE} [data-pe="rm-label-toggle"]`);
    room = await draftRoom(KUECHE);
    check(`${tag}: Name aus: label "off" ohne Punkt`, room.label === "off" && !("lx" in room) && !("ly" in room), JSON.stringify(room));
    await s.tap(`${SIDE} [data-pe="rm-label-toggle"]`);
    room = await draftRoom(KUECHE);
    check(`${tag}: Name wieder an: "Manuell" am selben Punkt`, room.label === "manual" && room.lx === want.lx && room.ly === want.ly, JSON.stringify(room));
    await s.tap(`${SIDE} [data-pe="rm-label-pos"][data-v="top"]`);
    room = await draftRoom(KUECHE);
    check(`${tag}: "Oben": der Punkt fällt weg`, room.label === "top" && !("lx" in room), JSON.stringify(room));

    // ----- Planbild mit anderem Seitenverhältnis (1.141.1): der manuelle Punkt geht mit, Speichern klappt -----
    // "Bad" mit manuellem Namen weit unten (y 620 von 688), "Flur" mit manuellem Namen, der ausgeschaltet ist (der Punkt ist nur gemerkt).
    // Ein Bild 400 x 200 macht das Erdgeschoss 500 hoch: ohne Umrechnung läge der Name des Bades ausserhalb des Plans.
    const BAD = "rm_aaaaaaaa0024";
    await s.ev(`const e=r.host.planEdit; const f=e.floor(); e._edit(()=>{ Object.assign(f.rooms.find((q)=>q.id===${JSON.stringify(BAD)}), {label:'manual',lx:170,ly:620}); Object.assign(f.rooms.find((q)=>q.id===${JSON.stringify(FLUR)}), {label:'manual',lx:170,ly:340}); }); e.sel={kind:'room',id:${JSON.stringify(FLUR)},corner:null}; e.render(); return 1`);
    await must(`return !!r.querySelector(${JSON.stringify(SIDE)} + ' [data-pe="rm-label-toggle"]')`, "Seitenleiste des Flurs");
    await s.tap(`${SIDE} [data-pe="rm-label-toggle"]`);
    check(`${tag}: Flur: Name aus, der Punkt ist nur gemerkt`, (await draftRoom(FLUR)).label === "off", JSON.stringify(await draftRoom(FLUR)));
    const oldH = await s.ev("return r.host.planEdit.floor().h");
    const bad0 = await draftRoom(BAD);
    await s.ev("r.querySelector('#ag-planedit [data-pe=\"floors\"]').click(); return 1");
    await must("return !!r.getElementById('ag-plfloors')?.open", "Stockwerke offen");
    await s.ev("r.querySelector('#ag-plfloors [data-pe=\"floor-edit\"][data-id=\"fl_aaaaaaaa0002\"]').click(); return 1");
    await must("return !!r.getElementById('ag-plfloor')?.open", "Formular des Stockwerks offen");
    await (await s.el("#ag-plfloor [data-pe=fl-file]")).setInputFiles({ name: "eg.png", mimeType: "image/png", buffer: png(400, 200) });
    // Das Stockwerk hat schon ein Bild: warten, bis das neue hochgeladen und im Formular ist (nicht nur die Vorschau des alten)
    await must("const f=r.host.planEdit.form; return !!f && !f.busy && !!f.image && f.image !== 'plan_aaaaaaaa0001' && !r.querySelector('#ag-plfloor [data-pe=\"floor-ok\"]').disabled", "Bild hochgeladen", 8000);
    await s.ev("r.querySelector('#ag-plfloor [data-pe=\"floor-ok\"]').click(); return 1");
    await must("return !r.getElementById('ag-plfloor')?.open", "Formular des Stockwerks zu");
    await s.ev("r.querySelector('#ag-plfloors [data-pe=\"floors-close\"]')?.click(); return 1");
    const newH = await s.ev("return r.host.planEdit.floor().h");
    const bad1 = await draftRoom(BAD);
    const k = newH / oldH;
    check(`${tag}: anderes Seitenverhältnis: das Stockwerk ist 500 hoch, die Form des Bades im Verhältnis umgerechnet`, newH === 500 && bad1.pts[2][1] === Math.round(bad0.pts[2][1] * k), JSON.stringify({ oldH, newH, bad0, bad1 }));
    check(`${tag}: der manuelle Punkt des Namens geht mit (y im Verhältnis, x bleibt) und liegt auf dem Plan`,
      bad1.label === "manual" && bad1.lx === 170 && bad1.ly === Math.round(620 * k) && bad1.ly <= newH, JSON.stringify(bad1));
    const box = (pts) => ({ top: Math.min(...pts.map((p) => p[1])), bottom: Math.max(...pts.map((p) => p[1])) });
    check(`${tag}: der Name steht weiter in seiner Form`, bad1.ly >= box(bad1.pts).top && bad1.ly <= box(bad1.pts).bottom, JSON.stringify(bad1));
    await s.ev(`const e=r.host.planEdit; e.sel={kind:'room',id:${JSON.stringify(FLUR)},corner:null}; e.render(); return 1`);
    await must(`return !!r.querySelector(${JSON.stringify(SIDE)} + ' [data-pe="rm-label-toggle"]')`, "Seitenleiste des Flurs (wieder)");
    await s.tap(`${SIDE} [data-pe="rm-label-toggle"]`);
    const flur = await draftRoom(FLUR);
    check(`${tag}: ein ausgeschalteter manueller Name kommt nach dem Bildwechsel an der umgerechneten Stelle zurück`,
      flur.label === "manual" && flur.lx === 170 && flur.ly === Math.round(340 * k) && flur.ly >= box(flur.pts).top && flur.ly <= box(flur.pts).bottom, JSON.stringify(flur));
    await s.tap('#ag-planedit [data-pe="save"]');
    const closed = await s.waitFor("return !r.getElementById('ag-planedit').open", 8000);
    const err = closed ? "" : await s.ev("return r.querySelector('#ag-planedit [data-pe-part=foot]')?.textContent.trim() || ''");
    check(`${tag}: Speichern nach dem Bildwechsel klappt (der Server lehnt nichts ab)`, closed, err);
    const kept = await s.sim(`for (const f of window.__planGet().floors) { const x=f.rooms.find((q)=>q.id===${JSON.stringify(BAD)}); if (x) return { ly: x.ly, h: f.h }; } return null`);
    check(`${tag}: gespeichert ist der umgerechnete Punkt`, kept?.h === 500 && kept.ly === bad1.ly, JSON.stringify(kept));
    check(`${tag}: keine Fehler auf der Seite`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
