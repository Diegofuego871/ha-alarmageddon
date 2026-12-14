// 1.114.0: Plan am Computer (Meldung des Nutzers 2026-12-01, 36-Zoll-Monitor): die Ansicht passt in die sichtbare Höhe, der Editor hat Werkzeugleiste,
// Zoom und Verschieben, ziehbaren Trenner, Seitenleiste mit Reitern, Suche und Pillen; das Raum-Fenster mit Suche, Pillen, allen nicht platzierten
// Sensoren und Raumname je Raum. Je Sprache, Computer in zwei Grössen und Handy, echte Mausereignisse.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
const SIZES = [{ width: 1400, height: 950 }, { width: 2560, height: 1300 }];

// 1.181.0 (Wunsch des Nutzers 2026-12-08): "Plan bearbeiten" am Computer so breit wie der Inhalt des Panels dahinter und bündig; die Fenster daraus so breit
// wie jedes Fenster (880 px), nicht mehr so breit wie der Editor
const FIT = `const d=r.getElementById('ag-planedit').getBoundingClientRect(); const c=r.host._content; const cr=c.getBoundingClientRect(); const cs=getComputedStyle(c);
  const left=cr.left+parseFloat(cs.paddingLeft), width=Math.min(cr.width-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight), innerWidth-32);
  return { d: [Math.round(d.left), Math.round(d.width)], c: [Math.round(Math.min(Math.max(16, left), innerWidth-16-width)), Math.round(width)], vw: innerWidth }`;
for (const lang of ["de", "en"]) {
  for (const size of SIZES) {
    const tag = `${lang}/${size.width}`;
    const s = await open(browser, { lang, query: "&plan=tall", size });
    const off = () => s.page.evaluate(() => { const b = document.getElementById("panel-frame").getBoundingClientRect(); return { x: b.left, y: b.top }; });
    const rect = (sel) => s.ev(`const e=r.querySelector(${JSON.stringify(sel)}); if(!e) return null; const b=e.getBoundingClientRect(); return {x:b.left,y:b.top,w:b.width,h:b.height,r:b.right,b:b.bottom}`);

    // ----- Ansicht: der hohe Plan passt in die sichtbare Höhe, die rechte Karte klebt -----
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-stage .ag-pl-img')");
    await s.ev("r.querySelector('.ag-pl-card').scrollIntoView({block:'start'}); return 1");
    await s.page.waitForTimeout(600);
    const vh = await s.ev("return innerHeight");
    const stage = await rect(".ag-pl-card .ag-pl-stage");
    check(`${tag}: Ansicht: der hohe Plan (Hochformat) liegt ganz im Fenster, kein Scrollen nötig`, stage.y >= 0 && stage.b <= vh + 1, JSON.stringify({ stage, vh }));
    const col = await rect(".ag-pl-card");
    check(`${tag}: Ansicht: der Plan ist schmaler als die Spalte (er folgt der Höhe, nicht der Breite)`, stage.w < col.w - 100, `${stage.w} < ${col.w}`);
    // Gemessen nach dem Scrollen (bis 2026-12-14 davor, das Kleben war so nie geprüft): die Karte des Plans geht mit, die Karten rechts kleben darunter
    const card0 = await rect(".ag-pl-card");
    await s.ev("r.querySelector('.ag-content, [data-content]')?.scrollBy?.(0, 80); window.scrollBy(0, 80); return 1");
    await s.page.waitForTimeout(300);
    const side1 = await rect(".ag-pl-side"), card1 = await rect(".ag-pl-card");
    check(`${tag}: Ansicht: die Karten rechts bleiben beim Scrollen im Bild (kleben)`, card1.y < card0.y - 20 && side1.y >= 0 && side1.y < vh && side1.y > card1.y + 20, JSON.stringify({ card0, card1, side1 }));
    // Echte Klicks: eine leere Stelle der Karte, ein Bereich, wieder die leere Stelle
    const spot = (pv) => s.ev(`const c=r.querySelector('.ag-pl-card').getBoundingClientRect(); for (let y=c.top+8; y<Math.min(c.bottom, innerHeight)-4; y+=12) for (let x=c.left+8; x<c.right-8; x+=12) { const e=r.elementFromPoint(x, y); if (!e || e.closest('button, a, input, select, [data-act], .ag-pl-mk')) continue; if (e.closest('[data-pv]')?.dataset.pv === ${JSON.stringify(pv)}) return { x, y }; } return null`);
    const clickAt = async (p) => { const o = await off(); await s.page.mouse.click(o.x + p.x, o.y + p.y); };
    const empty = await spot("card"), area = await spot("room");
    check(`${tag}: Ansicht: leere Stelle und Bereich zum Klicken gefunden`, !!empty && !!area, JSON.stringify({ empty, area }));
    if (empty && area) {
      await clickAt(empty);
      await s.page.waitForTimeout(200);
      check(`${tag}: Ansicht: ohne Raum gewählt ändert ein Klick auf die leere Stelle nichts`, await s.ev("return !r.querySelector('.ag-pl-room.pick') && !r.querySelector('.ag-pl-tip')"));
      await clickAt(area);
      check(`${tag}: Ansicht: ein Klick auf einen Bereich wählt ihn`, await s.waitFor("return !!r.querySelector('.ag-pl-room.pick')"));
      await clickAt((await spot("card")) || empty);
      check(`${tag}: Ansicht: ein Klick auf die leere Stelle hebt die Wahl auf`, await s.waitFor("return !r.querySelector('.ag-pl-room.pick')"));
    }

    // ----- Editor: Aufbau -----
    await s.tap('[data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-stage')");
    await s.page.waitForTimeout(500);
    // 1.163.0 (Variante C des Mockups stockwerk-plus-v1): "Stockwerk hinzufügen" ist der letzte Knopf der Stockwerk-Leiste, ein Kreis in der Akzentfarbe,
    // nie die Kapsel und nie Ziel beim Ziehen (data-seg-skip); den gestrichelten Knopf gibt es nicht mehr
    const add = await s.ev(`const st=r.querySelector('#ag-planedit .ag-pl-strip'); const b=st.querySelector(':scope > button[data-pe="floor-add"]'); const bs=[...st.querySelectorAll(':scope > button')];
      const c=b && getComputedStyle(b, '::before'); const tabs=bs.filter((x) => x !== b).map((x) => Math.round(x.getBoundingClientRect().width));
      return { last: bs.at(-1) === b, skip: !!b?.hasAttribute('data-seg-skip'), round: c?.borderRadius, bg: c?.backgroundColor, primary: getComputedStyle(r.host).getPropertyValue('--ag-primary').trim(),
        dashed: !!r.querySelector('#ag-planedit .ag-pl-addfloor'), w: b ? Math.round(b.getBoundingClientRect().width) : 0, tabs, on: !!b?.classList.contains('on') }`);
    check(`${tag}: Editor: "Stockwerk hinzufügen" als letzter Knopf der Stockwerk-Leiste (runder Kreis, schmal, nie gewählt), kein gestrichelter Knopf`,
      add.last && add.skip && add.round === "50%" && !add.dashed && add.w > 0 && add.w <= 60 && !add.on && add.bg !== "rgba(0, 0, 0, 0)", JSON.stringify(add));
    await s.tap('#ag-planedit [data-pe="floor-add"]');
    check(`${tag}: Editor: das Plus öffnet das Formular für ein neues Stockwerk`, await s.waitFor("return r.getElementById('ag-plfloor')?.open"));
    await s.ev("r.getElementById('ag-plfloor').close(); return 1");
    check(`${tag}: Editor: Werkzeugleiste links (drei Werkzeuge seit 1.166.0), Rückgängig und Wiederholen in der Fusszeile (seit 1.154.0), Fläche, Trenner, Seitenleiste`, await s.ev("const d=r.getElementById('ag-planedit'); return d.querySelectorAll('.ag-pl-rail [data-pe=tool]').length === 3 && !d.querySelector('.ag-pl-rail [data-pe=undo]') && !!d.querySelector('.ag-pl-foot [data-pe=undo]') && !!d.querySelector('.ag-pl-foot [data-pe=redo]') && !!d.querySelector('[data-pe-vp]') && !!d.querySelector('[data-pe-grip]') && !!d.querySelector('.ag-pl-work > .ag-pl-side') && !d.querySelector('.ag-pl-bar [data-pe=tool]')"));
    const vp = await rect("#ag-planedit [data-pe-vp]");
    const st = await rect("#ag-planedit .ag-pl-stage");
    // Am Computer tragen die Werkzeuge ihren Namen unter dem Symbol (1.164.1, Wunsch des Nutzers 2026-12-06), keiner abgeschnitten, alle gleich breit
    const rail = await s.ev("return [...r.querySelectorAll('#ag-planedit .ag-pl-rail [data-pe=tool]')].map((b)=>{ const q=b.getBoundingClientRect(); const i=b.querySelector('svg').getBoundingClientRect(); const t=b.querySelector('span'); const k=t?.getBoundingClientRect(); return { w: Math.round(q.width), text: t?.textContent || '', below: !!k && k.top >= i.bottom - 1, fits: !!t && t.scrollWidth <= t.clientWidth + 1 && k.left >= q.left - 0.5 && k.right <= q.right + 0.5 }; })");
    check(`${tag}: Editor: jedes Werkzeug zeigt seinen Namen unter dem Symbol, keiner abgeschnitten, alle gleich breit, keine Linie mehr am Ende der Leiste`, rail.length === 3 && rail.every((x) => x.text && x.below && x.fits && x.w === rail[0].w) && !(await s.ev("return !!r.querySelector('#ag-planedit .ag-pl-rail hr')")), JSON.stringify(rail));
    check(`${tag}: Editor: der ganze Plan passt in die Fläche (100 %)`, st.x >= vp.x - 1 && st.r <= vp.r + 1 && st.y >= vp.y - 1 && st.b <= vp.b + 1, JSON.stringify({ vp, st }));
    check(`${tag}: Editor: das Fenster ist nicht höher als der Bildschirm, die Fusszeile ist zu sehen`, await s.ev("const d=r.getElementById('ag-planedit').getBoundingClientRect(); const f=r.querySelector('#ag-planedit .ag-pl-foot').getBoundingClientRect(); return d.bottom <= innerHeight + 1 && f.bottom <= innerHeight + 1 && f.top >= 0"));
    const label = () => s.ev("return r.querySelector('[data-pe-part=zoomlabel]').value.trim()");
    check(`${tag}: Editor: Zoom zeigt 100 %`, (await label()).startsWith("100"));

    // ----- Zoom: Knopf, Mausrad, Einpassen -----
    const w0 = (await rect("#ag-planedit .ag-pl-stage")).w;
    await s.tap('#ag-planedit [data-pe="zoom-in"]');
    const w1 = (await rect("#ag-planedit .ag-pl-stage")).w;
    check(`${tag}: Zoom +: der Plan wird grösser (um 10 Prozentpunkte, seit 1.133.0), Anzeige 110`, Math.abs(w1 / w0 - 1.1) < 0.02 && (await label()) === "110", `${w1 / w0} ${await label()}`);
    await s.tap('#ag-planedit [data-pe="zoom-out"]');
    check(`${tag}: Zoom −: zurück auf 100 %`, Math.abs((await rect("#ag-planedit .ag-pl-stage")).w - w0) < 1 && (await label()).startsWith("100"));
    // Zoom als Zahl (1.133.0, Wunsch des Nutzers): eintippen und Enter, auch krumme Werte; + und − gehen zur nächsten Zehnerstufe
    const typeZoom = async (text) => {
      await s.tap('#ag-planedit [data-pe="zoom-value"]');
      await s.waitFor("const i=r.querySelector('#ag-planedit [data-pe=\"zoom-value\"]'); return i.matches(':focus') && i.selectionEnd - i.selectionStart === i.value.length");
      await s.page.keyboard.type(text);
      await s.page.keyboard.press("Enter");
    };
    await typeZoom("137");
    check(`${tag}: Zoom 137 eingetippt: der Plan ist 1,37-mal so gross, das Feld zeigt 137 und hat den Fokus abgegeben`, Math.abs((await rect("#ag-planedit .ag-pl-stage")).w / w0 - 1.37) < 0.02 && (await label()) === "137" && (await s.ev("return !r.querySelector('[data-pe=\"zoom-value\"]').matches(':focus')")), await label());
    await s.tap('#ag-planedit [data-pe="zoom-in"]');
    check(`${tag}: + von 137: nächste Zehnerstufe 140`, (await label()) === "140", await label());
    await typeZoom("137");
    await s.tap('#ag-planedit [data-pe="zoom-out"]');
    check(`${tag}: − von 137: Zehnerstufe 130`, (await label()) === "130", await label());
    await typeZoom("abc");
    check(`${tag}: keine Zahl eingetippt: der Zoom bleibt, das Feld zeigt wieder 130`, (await label()) === "130" && Math.abs((await rect("#ag-planedit .ag-pl-stage")).w / w0 - 1.3) < 0.02, await label());
    await typeZoom("99999");
    check(`${tag}: zu grosse Zahl: begrenzt auf 1000`, (await label()) === "1000", await label());
    await typeZoom("1");
    check(`${tag}: zu kleine Zahl: begrenzt auf 50`, (await label()) === "50", await label());
    await typeZoom("100");
    check(`${tag}: zurück auf 100`, (await label()) === "100" && Math.abs((await rect("#ag-planedit .ag-pl-stage")).w - w0) < 1.5, await label());
    // Mausrad um den Zeiger: der Punkt unter dem Zeiger bleibt stehen
    const o = await off();
    const vp2 = await rect("#ag-planedit [data-pe-vp]");
    const px = vp2.x + vp2.w * 0.3;
    const py = vp2.y + vp2.h * 0.3;
    const before = await rect("#ag-planedit .ag-pl-stage");
    const u = (px - before.x) / before.w;
    const v = (py - before.y) / before.h;
    await s.page.mouse.move(o.x + px, o.y + py);
    await s.page.mouse.wheel(0, -300);
    await s.page.waitForTimeout(300);
    const plain = await rect("#ag-planedit .ag-pl-stage");
    check(`${tag}: Mausrad ohne Taste: der Plan zoomt nie (die Seite scrollt wie überall)`, Math.abs(plain.w - before.w) < 1 && Math.abs(plain.x - before.x) < 1, `${plain.w} / ${before.w}`);
    await s.page.keyboard.down("Control");
    await s.page.mouse.wheel(0, -48);
    await s.page.keyboard.up("Control");
    await s.page.waitForTimeout(300);
    const after = await rect("#ag-planedit .ag-pl-stage");
    check(`${tag}: Strg + Mausrad: der Plan wird grösser`, after.w > before.w * 1.3, `${after.w} / ${before.w}`);
    check(`${tag}: Strg + Mausrad: der Punkt unter dem Zeiger bleibt, wo er ist (Zoom um den Zeiger)`, Math.abs(after.x + u * after.w - px) < 3 && Math.abs(after.y + v * after.h - py) < 3, `${after.x + u * after.w} vs ${px}`);
    // Verschieben: Ziehen auf dem Hintergrund neben dem Plan
    const bg = await rect("#ag-planedit [data-pe-vp]");
    const pre = await rect("#ag-planedit .ag-pl-stage");
    await s.page.mouse.move(o.x + bg.x + 8, o.y + bg.y + 40);
    await s.page.mouse.down();
    await s.page.mouse.move(o.x + bg.x + 68, o.y + bg.y + 80, { steps: 4 });
    await s.page.mouse.up();
    const post = await rect("#ag-planedit .ag-pl-stage");
    check(`${tag}: Verschieben: Ziehen auf dem Hintergrund bewegt den Plan (60 und 40 Pixel)`, Math.abs(post.x - pre.x - 60) < 2 && Math.abs(post.y - pre.y - 40) < 2, JSON.stringify({ dx: post.x - pre.x, dy: post.y - pre.y }));
    check(`${tag}: Verschieben ändert nichts am Plan (keine Änderung, nichts zum Speichern)`, await s.ev("return r.querySelector('#ag-planedit .ag-pl-foot .ag-pl-cnt')?.classList.contains('dirty') === false"));
    // Der Plan lässt sich nie ganz aus der Fläche schieben
    await s.page.mouse.move(o.x + bg.x + 8, o.y + bg.y + 40);
    await s.page.mouse.down();
    await s.page.mouse.move(o.x + bg.x + 8 + 6000, o.y + bg.y + 40, { steps: 3 });
    await s.page.mouse.up();
    const far = await rect("#ag-planedit .ag-pl-stage");
    const vp3 = await rect("#ag-planedit [data-pe-vp]");
    check(`${tag}: Verschieben: ein Rest des Plans bleibt immer in der Fläche`, far.x < vp3.r - 40, JSON.stringify({ far, vp3 }));
    await s.tap('#ag-planedit [data-pe="zoom-fit"]');
    const fit = await rect("#ag-planedit .ag-pl-stage");
    check(`${tag}: Einpassen: wieder der ganze Plan, 100 %`, Math.abs(fit.w - w0) < 1 && Math.abs(fit.x - st.x) < 1 && (await label()).startsWith("100"));
    // Zeichnen und Setzen gehen auch gezoomt (die Koordinaten folgen dem Zoom)
    await s.tap('#ag-planedit [data-pe="zoom-in"]');
    await s.tap('#ag-planedit [data-pe="zoom-in"]');
    await s.ev("r.host.planEdit.tool='select'; return 1");
    const zs = await rect("#ag-planedit .ag-pl-stage");
    const probe = await s.ev("const e=r.host.planEdit; const m=e.draft.floors.find((f)=>f.id===e.floor().id).marks[0]; return {x:m.x,y:m.y,h:e.floor().h}");
    const mk = await rect('#ag-planedit .ag-pl-mk');
    check(`${tag}: gezoomt: ein Sensor steht weiter an der richtigen Stelle (Prozent der Fläche)`, mk && Math.abs((mk.x + mk.w / 2 - zs.x) / zs.w * 1000 - probe.x) < 12, JSON.stringify({ probe, mk, zs }));
    await s.tap('#ag-planedit [data-pe="zoom-fit"]');

    // ----- Trenner -----
    const grip = await rect("#ag-planedit [data-pe-grip]");
    const sideA = (await rect("#ag-planedit .ag-pl-side")).w;
    await s.page.mouse.move(o.x + grip.x + grip.w / 2, o.y + grip.y + grip.h / 2);
    await s.page.mouse.down();
    await s.page.mouse.move(o.x + grip.x + grip.w / 2 - 120, o.y + grip.y + grip.h / 2, { steps: 4 });
    await s.page.mouse.up();
    const sideB = (await rect("#ag-planedit .ag-pl-side")).w;
    check(`${tag}: Trenner: nach links ziehen macht die Seitenleiste breiter (+120 px)`, Math.abs(sideB - sideA - 120) < 3, `${sideA} -> ${sideB}`);
    check(`${tag}: Trenner: die Breite bleibt im Browser gemerkt`, await s.ev("return Number(localStorage.getItem('alarmageddon.planSide')) >= 300"));
    const g2 = await rect("#ag-planedit [data-pe-grip]");
    await s.page.mouse.move(o.x + g2.x + g2.w / 2, o.y + g2.y + g2.h / 2);
    await s.page.mouse.down();
    await s.page.mouse.move(o.x + g2.x - 3000, o.y + g2.y + g2.h / 2, { steps: 3 });
    await s.page.mouse.up();
    check(`${tag}: Trenner: nie breiter als 640 px`, (await rect("#ag-planedit .ag-pl-side")).w <= 641);
    const g3 = await rect("#ag-planedit [data-pe-grip]");
    await s.page.mouse.move(o.x + g3.x + g3.w / 2, o.y + g3.y + g3.h / 2);
    await s.page.mouse.down();
    await s.page.mouse.move(o.x + g3.x + 3000, o.y + g3.y + g3.h / 2, { steps: 3 });
    await s.page.mouse.up();
    check(`${tag}: Trenner: nie schmaler als 300 px`, (await rect("#ag-planedit .ag-pl-side")).w >= 299);

    // ----- Seitenleiste: Reiter, Pillen, Suche -----
    check(`${tag}: Seitenleiste: Reiter Sensoren, Räume und Bild (das Stockwerk hat ein Bild), Sensoren zuerst`, await s.ev("const t=[...r.querySelectorAll('#ag-planedit [data-pe=side-tab]')]; return t.length === 3 && t[0].classList.contains('on') && !!r.querySelector('#ag-planedit [data-pe-tray]')"));
    await s.tap('#ag-planedit [data-pe="tray-filter"][data-v="all"]');
    const rows0 = await s.ev("return r.querySelectorAll('#ag-planedit [data-pe-part=trayrows] .ag-pl-row').length");
    // Seit 1.137.0 ein Plan je Anlage: nur die acht Sensoren von "Haus", nie die der Anlage "Garage"
    check(`${tag}: Seitenleiste: "Alle" zeigt alle acht Sensoren dieser Anlage`, rows0 === 8, String(rows0));
    check(`${tag}: Seitenleiste: kein Sensor einer anderen Anlage`, await s.ev("return !r.querySelector('#ag-planedit [data-pe=tray][data-id=\"binary_sensor.garagentor\"]') && !r.querySelector('#ag-planedit [data-pe=tray][data-id=\"binary_sensor.bewegung_garage\"]')"));
    check(`${tag}: Seitenleiste: Pillen nach Art (nur Arten, zu denen es Sensoren gibt)`, await s.ev("const k=[...r.querySelectorAll('#ag-planedit [data-pe=tray-kind]')].map((b)=>b.dataset.v); return k.includes('openings') && k.includes('motion') && !k.includes('temperature')"));
    await s.tap('#ag-planedit [data-pe="tray-kind"][data-v="motion"]');
    const rowsM = await s.ev("return [...r.querySelectorAll('#ag-planedit [data-pe-part=trayrows] .ag-pl-row b')].map((b)=>b.textContent)");
    check(`${tag}: Pille "Bewegung": nur Bewegungsmelder`, rowsM.length === 2 && rowsM.every((n) => /Bewegung|Motion/i.test(n)), JSON.stringify(rowsM));
    await s.tap('#ag-planedit [data-pe="tray-kind"][data-v="motion"]');
    await s.ev("const i=r.querySelector('#ag-planedit [data-pe=tray-search]'); i.value='flur'; i.dispatchEvent(new Event('input',{bubbles:true})); return 1");
    await s.waitFor("return r.querySelectorAll('#ag-planedit [data-pe-part=trayrows] .ag-pl-row').length > 0", 3000);
    const found = await s.ev("return [...r.querySelectorAll('#ag-planedit [data-pe-part=trayrows] .ag-pl-row')].map((b)=>(b.querySelector('b').textContent + ' ' + b.dataset.id).toLowerCase())");
    check(`${tag}: Suche: "flur" findet nur Sensoren mit diesem Wort`, found.length >= 1 && found.every((x) => x.includes("flur")), JSON.stringify(found));
    await s.ev("const i=r.querySelector('#ag-planedit [data-pe=tray-search]'); i.value=''; i.dispatchEvent(new Event('input',{bubbles:true})); return 1");
    await s.tap('#ag-planedit [data-pe="side-tab"][data-tab="rooms"]');
    check(`${tag}: Reiter "Räume": die Liste der Räume, die Sensorliste ist weg`, await s.ev("return r.querySelectorAll('#ag-planedit [data-pe=room-pick]').length === 4 && !r.querySelector('#ag-planedit [data-pe-tray]')"));
    check(`${tag}: Seitenleiste: lange Namen laufen auf zwei Zeilen statt abgeschnitten (kein Einzeiler mit Auslassung)`, await s.ev("const b=r.querySelector('#ag-planedit .ag-pl-row .tx b'); return getComputedStyle(b).whiteSpace === 'normal'"));

    // ----- Raum-Fenster: Breite, Sensoren, Suche, Pillen, Raumname -----
    // Ein nicht platzierter Sensor (Fenster Bad, vom Erdgeschoss entfernt); die Sensoren der Garage gehören zu einer anderen Anlage
    await s.ev("const e=r.host.planEdit; const g=e.draft.floors.find((f)=>f.name==='Erdgeschoss'); g.marks = g.marks.filter((m)=>m.e!=='binary_sensor.fenster_bad'); e.render(); return 1");
    await s.tap('#ag-planedit [data-pe="side-tab"][data-tab="rooms"]');
    await s.ev("const b=[...r.querySelectorAll('#ag-planedit [data-pe=room-edit]')][2]; b.click(); return 1");
    await s.waitFor("return r.getElementById('ag-plroom').open");
    await s.page.waitForTimeout(500);
    const rd = await rect("#ag-plroom");
    const pd = await rect("#ag-planedit");
    const pfit = await s.ev(FIT);
    check(`${tag}: "Plan bearbeiten" so breit wie das Panel dahinter und bündig`, Math.abs(pfit.d[0] - pfit.c[0]) <= 1 && Math.abs(pfit.d[1] - pfit.c[1]) <= 1, JSON.stringify(pfit));
    check(`${tag}: Raum-Fenster: so breit wie jedes Fenster (880 px), schmaler als "Plan bearbeiten"`, Math.abs(rd.w - Math.min(880, pfit.vw - 32)) < 3 && rd.w < pd.w, `${rd.w} vs ${pd.w}`);
    const names = () => s.ev("return [...r.querySelectorAll('#ag-plroom [data-pe-part=roomrows] .ag-pl-row b')].map((b)=>b.textContent)");
    const all = await names();
    check(`${tag}: Raum-Fenster: Sensoren dieses Stockwerks und alle nicht platzierten, keine von einem anderen Stockwerk`, all.length === 8 && all.some((n) => /Fenster Bad|Bathroom window/i.test(n)) && !all.some((n) => /Garage/i.test(n)) && !all.some((n) => /Wasser|Water/i.test(n)), JSON.stringify(all));
    check(`${tag}: Raum-Fenster: Suchfeld, Reiter (In der Zone, Nicht platziert, Alle; seit 1.173.0) und Arten`, await s.ev("const d=r.getElementById('ag-plroom'); const f=[...d.querySelectorAll('[data-pe=rm-filter]')].map((b)=>b.dataset.v); return !!d.querySelector('[data-pe=rm-search]') && f.join() === 'chosen,open,all' && d.querySelectorAll('[data-pe=rm-kind]').length >= 2"));
    await s.tap('#ag-plroom [data-pe="rm-filter"][data-v="open"]');
    const openOnly = await names();
    check(`${tag}: Pille "Nicht platziert": nur der Sensor, der nirgends steht`, openOnly.length === 1 && /Fenster Bad|Bathroom window/i.test(openOnly[0]), JSON.stringify(openOnly));
    await s.tap('#ag-plroom [data-pe="rm-filter"][data-v="chosen"]');
    check(`${tag}: Pille "Im Raum": nur die Sensoren des Raums (drei)`, (await names()).length === 3);
    await s.tap('#ag-plroom [data-pe="rm-filter"][data-v="all"]');
    // Das Feld hat den Fokus wie beim Tippen; gewartet wird auf die Zeilen des Raum-Fensters (bis 2026-12-14 auf die Seitenleiste, und der Fokus war nie geprüft)
    await s.ev("const i=r.querySelector('#ag-plroom [data-pe=rm-search]'); i.focus(); i.value='fenster'; i.dispatchEvent(new Event('input',{bubbles:true})); return 1");
    await s.waitFor("return r.querySelectorAll('#ag-plroom [data-pe-part=roomrows] .ag-pl-row').length === 3", 3000);
    check(`${tag}: Raum-Fenster: Suche "fenster" findet nur Fenster, das Feld behält den Fokus`, (await names()).length === 3 && await s.ev("const i=r.querySelector('#ag-plroom [data-pe=rm-search]'); return r.activeElement === i"));
    await s.ev("const i=r.querySelector('#ag-plroom [data-pe=rm-search]'); i.value=''; i.dispatchEvent(new Event('input',{bubbles:true})); return 1");
    // Auswahl bleibt über Filter hinweg erhalten
    await s.tap('#ag-plroom [data-pe="rm-sensor"][data-id="binary_sensor.fenster_bad"]');
    await s.tap('#ag-plroom [data-pe="rm-filter"][data-v="chosen"]');
    check(`${tag}: Raum-Fenster: ein dazugewählter, nicht platzierter Sensor steht unter "Im Raum" (vier)`, (await names()).length === 4);
    await s.tap('#ag-plroom [data-pe="rm-filter"][data-v="all"]');

    // Name auf dem Plan: seit 1.119.0 (Wunsch des Nutzers 2026-12-03) in der Seitenleiste der gewählten Form, damit man den Plan beim Verstellen sieht
    check(`${tag}: Fenster: keine Einstellungen zum Namen auf dem Plan mehr`, await s.ev("const d=r.getElementById('ag-plroom'); return !d.querySelector('[data-pe=rm-label-toggle]') && !d.querySelector('[data-pe=rm-label-pos]') && !d.querySelector('[data-pe=rm-label-size]')"));
    await s.tap('#ag-plroom [data-pe="room-ok"]');
    await s.waitFor("return !r.getElementById('ag-plroom').open");
    const draftRoom = () => s.ev("const e=r.host.planEdit; const f=e.draft.floors.find((x)=>x.id===e.floor().id); return JSON.parse(JSON.stringify(f.rooms[2]))");
    let room = await draftRoom();
    check(`${tag}: Fenster übernommen: der Sensor ist dazugekommen`, room.sensors.includes("binary_sensor.fenster_bad"), JSON.stringify(room));
    await s.ev("const e=r.host.planEdit; e.sel={kind:'room',id:e.floor().rooms[2].id,corner:null}; e.render(); return 1");
    const SIDE = "#ag-planedit [data-pe-part=sellabel]";
    check(`${tag}: gewählte Form: Kapitel "Name auf dem Plan" in der Seitenleiste, standardmässig an, Lage Mitte, vier Lagen (seit 1.141.0 Oben, Mitte, Unten, Manuell)`, await s.waitFor(`const d=r.querySelector(${JSON.stringify(SIDE)}); return !!d && d.querySelector('[data-pe=rm-label-toggle]').getAttribute('aria-checked') === 'true' && d.querySelector('[data-pe=rm-label-pos].on')?.dataset.v === 'center' && d.querySelectorAll('[data-pe=rm-label-pos]').length === 4`));
    const bars = await s.ev(`const d=r.querySelector(${JSON.stringify(SIDE)}); const a=d.querySelector('.ag-pl-lblpos').getBoundingClientRect(); const b=d.querySelector('.ag-pl-lblsize .ag-seg').getBoundingClientRect(); return {a:[a.left,a.width], b:[b.left,b.width]}`);
    check(`${tag}: die Leisten "Lage" und "Schriftgrösse" sind gleich breit und stehen in einer Flucht`, Math.abs(bars.a[0] - bars.b[0]) < 1.5 && Math.abs(bars.a[1] - bars.b[1]) < 1.5, JSON.stringify(bars));
    const undo0 = await s.ev("return r.host.planEdit.undoStack.length");
    await s.tap(`${SIDE} [data-pe="rm-label-pos"][data-v="top"]`);
    room = await draftRoom();
    check(`${tag}: Name oben: sofort im Entwurf (label "top"), ein Rückgängig-Schritt, das Fenster "Plan bearbeiten" bleibt offen`, room.label === "top" && (await s.ev("return r.host.planEdit.undoStack.length")) === undo0 + 1 && await s.ev("return r.getElementById('ag-planedit').open && !r.getElementById('ag-plroom').open"), JSON.stringify(room));
    const labY = (name) => s.ev(`const l=[...r.querySelectorAll('#ag-planedit .ag-pl-rlab')].find((x)=>x.textContent.trim()===${JSON.stringify(name)}); if(!l) return null; const st=r.querySelector('#ag-planedit .ag-pl-stage').getBoundingClientRect(); const b=l.getBoundingClientRect(); return {y:(b.top+b.height/2-st.top)/st.height, x:(b.left+b.width/2-st.left)/st.width}`);
    const wName = room.name;
    const top = await labY(wName);
    // Form 3 liegt zwischen y=40 und 460 (von 1450): oben = nahe der Oberkante
    check(`${tag}: Name oben steht in der oberen Hälfte der Form`, top && top.y < (40 + 460) / 2 / 1450, JSON.stringify(top));
    await s.tap(`${SIDE} [data-pe="rm-label-pos"][data-v="bottom"]`);
    const bottom = await labY(wName);
    check(`${tag}: Name unten steht unterhalb von "oben"`, bottom && top && bottom.y > top.y, JSON.stringify({ top, bottom }));
    await s.tap(`${SIDE} [data-pe="rm-label-toggle"]`);
    check(`${tag}: Name aus: Lage und Schriftgrösse sind weg`, await s.ev(`const d=r.querySelector(${JSON.stringify(SIDE)}); return d.querySelector('[data-pe=rm-label-toggle]').getAttribute('aria-checked') === 'false' && d.querySelectorAll('[data-pe=rm-label-pos], [data-pe=rm-label-size]').length === 0`));
    room = await draftRoom();
    check(`${tag}: Name aus: im Entwurf label "off", der Plan zeigt den Namen nicht`, room.label === "off" && (await labY(wName)) === null);
    await s.tap(`${SIDE} [data-pe="rm-label-toggle"]`);
    room = await draftRoom();
    check(`${tag}: Name wieder an: die Lage von vorher ("bottom") ist zurück`, room.label === "bottom", JSON.stringify(room));
    // Zurück auf Mitte: das Feld fehlt wieder (Standard wird nie gespeichert)
    await s.tap(`${SIDE} [data-pe="rm-label-pos"][data-v="center"]`);
    room = await draftRoom();
    check(`${tag}: Name Mitte: kein Feld "label" mehr`, !("label" in room), JSON.stringify(room));
    // Speichern: der Server bekommt die Lage erst mit "Speichern" des Editors
    await s.tap(`${SIDE} [data-pe="rm-label-pos"][data-v="bottom"]`);
    check(`${tag}: vor dem Speichern ist nichts beim Server`, (await s.sim("const f=window.__planGet().floors.find((x)=>x.name==='Erdgeschoss'||x.name==='Ground floor'); return f.rooms[2].label || ''")) === "");
    await s.tap('#ag-planedit [data-pe="save"]');
    await s.waitFor("return !r.getElementById('ag-planedit').open");
    const saved = await s.sim("const f=window.__planGet().floors.find((x)=>x.name==='Erdgeschoss'||x.name==='Ground floor'); return f.rooms[2].label");
    check(`${tag}: Speichern: der Server bekommt die Lage des Namens ("bottom")`, saved === "bottom", String(saved));
    // Die Ansicht zeigt den Namen unten im Raum (Form 3 liegt zwischen y=40 und 460 von 1450)
    check(`${tag}: Ansicht: der Raumname steht unten im Raum`, await s.waitFor(`const l=[...r.querySelectorAll('.ag-pl-card .ag-pl-rlab')].find((x)=>x.textContent.trim()===${JSON.stringify(wName)}); const st=r.querySelector('.ag-pl-card .ag-pl-stage')?.getBoundingClientRect(); if(!l||!st) return false; const b=l.getBoundingClientRect(); return (b.top+b.height/2-st.top)/st.height > (40 + 460) / 2 / 1450`));

    // ----- Fenster der Stockwerke: gleiche Breite -----
    await s.tap('[data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-stage')");
    await s.tap('#ag-planedit [data-pe="floors"]');
    await s.waitFor("return r.getElementById('ag-plfloors').open");
    const fd = await rect("#ag-plfloors");
    const pd2 = await rect("#ag-planedit");
    check(`${tag}: Fenster "Stockwerke": so breit wie jedes Fenster (880 px), schmaler als "Plan bearbeiten"`, Math.abs(fd.w - Math.min(880, size.width - 32)) < 3 && fd.w < pd2.w, `${fd.w} vs ${pd2.w}`);
    await s.page.context().close();
  }
}

// ----- Handy: Raum-Fenster mit Suche und Pillen, Ansicht und Editor wie bisher -----
for (const lang of ["de", "en"]) {
  const tag = `${lang}/Handy`;
  const s = await open(browser, { mobile: true, lang, query: "&plan=tall" });
  await s.tap('[data-list-layout="plan"]');
  await s.waitFor("return !!r.querySelector('.ag-pl-stage .ag-pl-img')");
  const view = await s.ev("const st=r.querySelector('.ag-pl-card .ag-pl-stage').getBoundingClientRect(); const c=r.querySelector('.ag-pl-card').getBoundingClientRect(); return {w:st.width, c:c.width}");
  check(`${tag}: Ansicht: auf dem Handy folgt der Plan weiter der Breite (Wunsch des Nutzers: dort stimmt die Grösse)`, view.w > view.c - 40, JSON.stringify(view));
  await s.tap('[data-pv="edit"]');
  await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-stage')");
  check(`${tag}: Editor: auf dem Handy das Raster untereinander, Werkzeuge in der Leiste oben, keine Werkzeugleiste am Rand (seit 1.116.0 mit Fläche und Zoom)`, await s.ev("const d=r.getElementById('ag-planedit'); return !!d.querySelector('.ag-pl-grid') && !!d.querySelector('[data-pe-vp]') && !d.querySelector('.ag-pl-rail') && !!d.querySelector('.ag-pl-bar [data-pe=tool]')"));
  check(`${tag}: Editor: auf dem Handy dieselben Reiter wie am Computer (seit 1.123.0), zuerst die Sensoren`, await s.ev("const d=r.getElementById('ag-planedit'); return !!d.querySelector('[data-pe-tray]') && !d.querySelector('[data-pe=room-edit]') && d.querySelectorAll('[data-pe=side-tab]').length >= 2"));
  await s.tap('#ag-planedit [data-pe="side-tab"][data-tab="rooms"]');
  await s.waitFor("return r.querySelectorAll('#ag-planedit [data-pe=room-edit]').length > 2");
  await s.ev("const b=[...r.querySelectorAll('#ag-planedit [data-pe=room-edit]')][2]; b.scrollIntoView({block:'center'}); b.click(); return 1");
  await s.waitFor("return r.getElementById('ag-plroom').open");
  await s.page.waitForTimeout(400);
  check(`${tag}: Raum-Fenster: Vollbild auf dem Handy, Suchfeld, Pillen und Auswahl Zone oder Bereich da`, await s.ev("const d=r.getElementById('ag-plroom'); const b=d.getBoundingClientRect(); return b.width >= innerWidth - 40 && !!d.querySelector('[data-pe=rm-search]') && d.querySelectorAll('[data-pe=rm-filter]').length === 3 && d.querySelectorAll('[data-pe=rm-mode]').length === 2"));
  await s.ev("const i=r.querySelector('#ag-plroom [data-pe=rm-search]'); i.value='fenster'; i.dispatchEvent(new Event('input',{bubbles:true})); return 1");
  await s.page.waitForTimeout(150);
  check(`${tag}: Raum-Fenster: Suche filtert auch auf dem Handy`, await s.ev("return r.querySelectorAll('#ag-plroom [data-pe-part=roomrows] .ag-pl-row').length === 3"));
  await s.page.context().close();
}
// Mittelgrosse Anzeige unter 1200 px (1.164.1): die Seitenleiste ist schmal, ihre Reiter stehen mit dem Symbol über dem Text und werden nie
// abgeschnitten; die Werkzeuge tragen ihren Namen
for (const lang of ["de", "en"]) {
  const s = await open(browser, { lang, query: "&plan=sample", size: { width: 1100, height: 900 } });
  await s.tap('[data-list-layout="plan"]');
  await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
  await s.tap('[data-pv="edit"]');
  await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-sidetabs')");
  await s.page.waitForTimeout(400);
  const tabs = await s.ev("const bar=r.querySelector('#ag-planedit .ag-pl-sidetabs'); return { stack: bar.classList.contains('ag-pl-stack'), tabs: [...bar.querySelectorAll('[data-pe=side-tab]')].map((b)=>{ const i=b.querySelector('svg').getBoundingClientRect(); const t=b.querySelector('span'); const k=t.getBoundingClientRect(); const q=b.getBoundingClientRect(); return { below: k.top >= i.bottom - 1, fits: t.scrollWidth <= t.clientWidth + 1 && t.scrollHeight <= t.clientHeight + 1 && k.left >= q.left - 0.5 && k.right <= q.right + 0.5 }; }) }");
  check(`${lang}/1100: Seitenleiste: Reiter mit Symbol über dem Text, kein Name abgeschnitten`, tabs.stack && tabs.tabs.length >= 2 && tabs.tabs.every((x) => x.below && x.fits), JSON.stringify(tabs));
  const tools = await s.ev("return [...r.querySelectorAll('#ag-planedit .ag-pl-rail [data-pe=tool] span')].map((t)=>t.scrollWidth <= t.clientWidth + 1)");
  check(`${lang}/1100: Werkzeuge mit Namen, keiner abgeschnitten`, tools.length === 3 && tools.every(Boolean), JSON.stringify(tools));
  check(`${lang}/1100: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}
// Grösse der Sensoren auf mittelgrossen Anzeigen (1.133.0, Meldung des Nutzers: am iPad 11" wirkten sie zu gross): bis 1366 px Breite 20 % kleiner,
// am grossen Bildschirm wie bisher 32 px; Messwerte gehen mit.
for (const [name, size, want] of [["Tablet quer 1194 × 834", { width: 1194, height: 834 }, 25.6], ["Tablet 1366 × 1024", { width: 1366, height: 1024 }, 25.6], ["Computer 1400 × 950", { width: 1400, height: 950 }, 32]]) {
  const s = await open(browser, { lang: "de", query: "&plan=sample", size });
  await s.waitFor("return !!r.querySelector('[data-list-layout=\"plan\"]')");
  await s.tap('[data-list-layout="plan"]');
  await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-mk')");
  const w = await s.ev("return r.querySelector('.ag-pl-card .ag-pl-mk:not(.val)').getBoundingClientRect().width");
  check(`${name}: Sensor auf dem Plan ${want} px breit`, Math.abs(w - want) < 0.6 && !(await s.ev("return r.host.hasAttribute('narrow')")), String(w));
  check(`${name}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}
await browser.close();
done();
