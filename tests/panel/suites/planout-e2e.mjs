// 1.174.0 (Frage und Entscheide des Nutzers 2026-12-08, Mockups "zone-ausschluss-v1"/"-v2", Variante A1): eine Form merkt Sensoren, die in ihr liegen,
// aber im Fenster abgewählt wurden (`room.out`). Verschieben der Form und Ziehen des Sensors nehmen sie nicht wieder auf; der runde Plus-Knopf in der
// Seitenleiste nimmt einen wieder auf; liegt einer ausserhalb, fällt er aus der Liste. Echte Mausgesten am Computer, Aufbau am Handy, je Sprache.
import { check, done, launch, open } from "../lib.mjs";

const T = {
  de: { excluded: "Ausgeschlossen", inside: "liegt darin", readded: "Bewegung Wohnzimmer gehört wieder zu Wohnzimmer", readd: "Wieder aufnehmen" },
  en: { excluded: "Excluded", inside: "lies inside", readded: "Bewegung Wohnzimmer belongs to Wohnzimmer again", readd: "Add again" },
};
const ROOM = "rm_aaaaaaaa0023";
// Der Bewegungsmelder liegt mitten in der Zone (Terrassentür und Fenster stehen im Beispiel genau auf der Wand und zählen nicht als "darin")
const DOOR = "binary_sensor.bewegung_wohnzimmer";
const WIN = "binary_sensor.fenster_wohnzimmer";
const browser = await launch();

for (const lang of ["de", "en"]) {
  const t = T[lang];
  // ----- Computer: Gesten -----
  {
    const tag = `${lang}/Computer`;
    const s = await open(browser, { lang, query: "&plan=sample", size: { width: 1400, height: 950 } });
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
    await s.tap('[data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-stage')");
    await s.ev("const e=r.host.planEdit; e.floorId=e.draft.floors.find((x)=>x.name==='Erdgeschoss').id; e.render(); return 1");
    await s.page.waitForTimeout(400);
    const room = () => s.ev(`const e=r.host.planEdit; return JSON.parse(JSON.stringify(e.floor().rooms.find((x)=>x.id==='${ROOM}')))`);
    // Punkt des Plans auf der Seite (ohne Lage des Planbilds: das Beispiel hat keine)
    const at = async (px, py) => {
      const fr = await s.page.evaluate(() => { const b = document.getElementById("panel-frame").getBoundingClientRect(); return { x: b.left, y: b.top }; });
      const b = await s.ev("const st=r.querySelector('#ag-planedit [data-pe-stage]'); const b=st.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, H: r.host.planEdit.floor().h }");
      return [fr.x + b.x + (px / 1000) * b.w, fr.y + b.y + (py / b.H) * b.h];
    };
    const drag = async ([x0, y0], [x1, y1]) => {
      await s.page.mouse.move(x0, y0);
      await s.page.mouse.down();
      await s.page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 4 });
      await s.page.mouse.move(x1, y1, { steps: 4 });
      await s.page.mouse.up();
      await s.page.waitForTimeout(250);
    };
    const markAt = async (e) => {
      const fr = await s.page.evaluate(() => { const b = document.getElementById("panel-frame").getBoundingClientRect(); return { x: b.left, y: b.top }; });
      const b = await s.ev(`const m=r.querySelector('#ag-planedit [data-pe-mark="${e}"]').getBoundingClientRect(); return { x: m.left + m.width / 2, y: m.top + m.height / 2 }`);
      return [fr.x + b.x, fr.y + b.y];
    };

    // Zone wählen und im Fenster die Terrassentür abwählen
    const [cx, cy] = await at(650, 150);
    await s.page.mouse.click(cx, cy);
    await s.page.waitForTimeout(250);
    // Knöpfe der gewählten Form (Meldung des Nutzers 2026-12-08: "nicht schön gleich gross"): gleich breit in zwei Spalten, kein Text abgeschnitten
    const acts = () => s.ev("return [...r.querySelectorAll('#ag-planedit .ag-pl-acts > .ag-btn')].map((x) => { const b=x.getBoundingClientRect(); return { w: Math.round(b.width), x: Math.round(b.left), y: Math.round(b.top), over: x.scrollWidth > x.clientWidth + 1, label: x.getAttribute('aria-label'), text: x.textContent.trim() }; })");
    const a0 = await acts();
    check(`${tag}: Knöpfe der Zone: vier (seit 1.175.0 mit "Auto-Ausrichten"), gleich breit, zwei Spalten, nichts abgeschnitten`, a0.length === 4 && new Set(a0.map((x) => x.w)).size === 1 && a0[0].y === a0[1].y && a0[2].y === a0[3].y && a0[2].y > a0[0].y && a0[2].x === a0[0].x && a0.every((x) => !x.over), JSON.stringify(a0));
    check(`${tag}: Zone "Wohnzimmer" gewählt, ohne Ausgeschlossene kein Abschnitt`, await s.ev(`const e=r.host.planEdit; return e.sel?.id === '${ROOM}' && !r.querySelector('#ag-planedit .ag-pl-outhead')`));
    await s.ev(`r.querySelector('#ag-planedit [data-pe="room-edit"][data-id="${ROOM}"]').click(); return 1`);
    await s.waitFor("return r.getElementById('ag-plroom')?.open");
    check(`${tag}: Fenster: Hinweis zum Ausschliessen, der Melder "${t.inside}" ohne Marke`, await s.ev(`const d=r.getElementById('ag-plroom'); const row=d.querySelector('[data-pe="rm-sensor"][data-id="${DOOR}"]');
      return !!d.querySelector('.ag-pl-outinfo') && row.querySelector('small').textContent.includes(${JSON.stringify(t.inside)}) && !row.querySelector('.ag-pl-outpill')`));
    await s.ev(`r.querySelector('#ag-plroom [data-pe="rm-sensor"][data-id="${DOOR}"]').click(); return 1`);
    await s.page.waitForTimeout(150);
    check(`${tag}: Fenster: abgewählt trägt die Zeile die Marke "${t.excluded}"`, await s.ev(`const row=r.querySelector('#ag-plroom [data-pe="rm-sensor"][data-id="${DOOR}"]'); return row.getAttribute('aria-checked') === 'false' && row.querySelector('.ag-pl-outpill')?.textContent.trim() === ${JSON.stringify(t.excluded)}`));
    await s.ev(`r.querySelector('#ag-plroom [data-pe="rm-sensor"][data-id="${DOOR}"]').click(); return 1`);
    await s.page.waitForTimeout(150);
    check(`${tag}: Fenster: wieder angekreuzt verschwindet die Marke`, await s.ev(`return !r.querySelector('#ag-plroom [data-pe="rm-sensor"][data-id="${DOOR}"] .ag-pl-outpill')`));
    await s.ev(`r.querySelector('#ag-plroom [data-pe="rm-sensor"][data-id="${DOOR}"]').click(); return 1`);
    await s.ev("r.querySelector('#ag-plroom [data-pe=room-ok]').click(); return 1");
    await s.waitFor("return !r.getElementById('ag-plroom').open");
    let rm = await room();
    check(`${tag}: übernommen: der Melder gehört nicht mehr dazu und ist ausgeschlossen`, !rm.sensors.includes(DOOR) && JSON.stringify(rm.out) === JSON.stringify([DOOR]), JSON.stringify(rm));
    check(`${tag}: Seitenleiste: Abschnitt "${t.excluded}" mit Zahl 1, Zeile mit rundem Plus-Knopf; auf dem Plan ein Ring`, await s.ev(`const d=r.getElementById('ag-planedit'); const b=d.querySelector('[data-pe="room-readd"][data-e="${DOOR}"]');
      return d.querySelector('.ag-pl-outhead')?.textContent.includes(${JSON.stringify(t.excluded)}) && d.querySelector('.ag-pl-outn')?.textContent === '1' && !!b && b.closest('.ag-wf-btns') && b.getAttribute('title') === ${JSON.stringify(t.readd)}
        && d.querySelector('[data-pe-mark="${DOOR}"]').classList.contains('out')`));

    // Zone verschieben: der Melder bleibt draussen
    await drag(await at(650, 150), await at(665, 150));
    rm = await room();
    check(`${tag}: Zone verschoben (+15): der Melder wird nicht wieder aufgenommen`, rm.pts[0][0] > 560 && !rm.sensors.includes(DOOR) && rm.out?.[0] === DOOR, JSON.stringify(rm));
    // Den Melder selbst in der Zone ziehen: sie bleibt draussen (Entscheid des Nutzers)
    const m0 = await markAt(DOOR);
    await drag(m0, [m0[0] - 20, m0[1]]);
    rm = await room();
    check(`${tag}: Melder selbst in der Zone gezogen: bleibt ausgeschlossen`, !rm.sensors.includes(DOOR) && rm.out?.[0] === DOOR, JSON.stringify(rm));
    // Wieder aufnehmen (das Ziehen des Melders hat ihn gewählt: zuerst wieder die Zone wählen)
    const [qx, qy] = await at(665, 150);
    await s.page.mouse.click(qx, qy);
    await s.page.waitForTimeout(250);
    await s.ev(`r.querySelector('#ag-planedit [data-pe="room-readd"][data-e="${DOOR}"]').click(); return 1`);
    await s.page.waitForTimeout(250);
    rm = await room();
    check(`${tag}: Plus-Knopf: der Melder gehört wieder dazu, der Abschnitt und der Ring sind weg, Meldung "${t.readded}"`, rm.sensors.includes(DOOR) && !rm.out
      && await s.ev(`const d=r.getElementById('ag-planedit'); return !d.querySelector('.ag-pl-outhead') && !d.querySelector('[data-pe-mark="${DOOR}"]').classList.contains('out') && (r.querySelector('.ag-toast')?.textContent || '').includes(${JSON.stringify(t.readded)})`), JSON.stringify(rm));
    // Rückgängig nimmt das Wiederaufnehmen zurück
    await s.ev("r.querySelector('#ag-planedit [data-pe=undo]').click(); return 1");
    await s.page.waitForTimeout(250);
    rm = await room();
    check(`${tag}: Rückgängig: der Melder ist wieder ausgeschlossen`, !rm.sensors.includes(DOOR) && rm.out?.[0] === DOOR, JSON.stringify(rm));
    // Melder aus der Zone ziehen: sie fällt aus der Liste; zurück in die Zone: wird aufgenommen
    const m1 = await markAt(DOOR);
    await drag(m1, await at(470, 560));
    rm = await room();
    check(`${tag}: Melder aus der Zone gezogen: nicht mehr ausgeschlossen`, !rm.out && !rm.sensors.includes(DOOR), JSON.stringify(rm));
    await drag(await markAt(DOOR), await at(900, 380));
    rm = await room();
    check(`${tag}: Melder wieder hineingezogen: die Zone nimmt sie auf`, rm.sensors.includes(DOOR) && !rm.out, JSON.stringify(rm));
    // Ausschliessen und speichern: der Plan trägt die Liste (zuerst wieder die Zone wählen)
    const [zx, zy] = await at(665, 150);
    await s.page.mouse.click(zx, zy);
    await s.page.waitForTimeout(250);
    await s.ev(`r.querySelector('#ag-planedit [data-pe="room-edit"][data-id="${ROOM}"]').click(); return 1`);
    await s.waitFor("return r.getElementById('ag-plroom')?.open");
    await s.ev(`r.querySelector('#ag-plroom [data-pe="rm-sensor"][data-id="${DOOR}"]').click(); r.querySelector('#ag-plroom [data-pe=room-ok]').click(); return 1`);
    await s.waitFor("return !r.getElementById('ag-plroom').open");
    await s.ev("r.querySelector('#ag-planedit [data-pe=save]').click(); return 1");
    await s.page.waitForTimeout(600);
    const saved = await s.sim(`const p=window.__planPayload(); const f=p.systems.e_haus.floors.find((x)=>x.name==='Erdgeschoss'); return { by: window.__planSaved, room: f.rooms.find((x)=>x.id==='${ROOM}') }`);
    check(`${tag}: gespeichert: der Plan trägt den ausgeschlossenen Melder`, saved.by === "e_haus" && JSON.stringify(saved.room?.out) === JSON.stringify([DOOR]) && !saved.room.sensors.includes(DOOR), JSON.stringify(saved));
    check(`${tag}: keine Fehler in der Konsole`, !s.errors.length, s.errors.join(" | "));
    await s.ctx.close();
  }
  // ----- Handy: Aufbau der Seitenleiste -----
  {
    const tag = `${lang}/Handy`;
    const s = await open(browser, { lang, query: "&plan=sample", mobile: true });
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
    await s.tap('[data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-stage')");
    await s.ev(`const e=r.host.planEdit; const f=e.draft.floors.find((x)=>x.name==='Erdgeschoss'); e.floorId=f.id; const rm=f.rooms.find((x)=>x.id==='${ROOM}');
      f.marks.find((m)=>m.e==='${WIN}').x=900; rm.sensors=rm.sensors.filter((x)=>x!=='${DOOR}' && x!=='${WIN}'); rm.out=['${WIN}','${DOOR}']; e.sel={kind:'room', id:'${ROOM}', corner:null}; e.sideTab='rooms'; e.render(); return 1`);
    await s.page.waitForTimeout(400);
    const am = await s.ev("return [...r.querySelectorAll('#ag-planedit .ag-pl-acts > .ag-btn')].map((x) => { const b=x.getBoundingClientRect(); return { w: Math.round(b.width), y: Math.round(b.top), over: x.scrollWidth > x.clientWidth + 1, long: (x.getAttribute('aria-label') || '').length > x.textContent.trim().length || x.getAttribute('aria-label') === x.textContent.trim() }; })");
    check(`${tag}: Knöpfe der Zone am Handy: gleich breit in zwei Spalten, kurze Texte mit dem langen als aria-label, nichts abgeschnitten`, am.length === 4 && new Set(am.map((x) => x.w)).size === 1 && am[0].y === am[1].y && am[2].y === am[3].y && am.every((x) => !x.over && x.long), JSON.stringify(am));
    const lay = await s.ev(`const rows=[...r.querySelectorAll('#ag-planedit .ag-pl-outrows .ag-pl-row')]; return rows.map((x) => { const b=x.querySelector('[data-pe=room-readd]').getBoundingClientRect(); const n=x.querySelector('.tx b');
      return { w: Math.round(b.width), name: n.scrollWidth <= n.clientWidth + 1, inside: b.right <= x.getBoundingClientRect().right + 1 }; })`);
    check(`${tag}: zwei Zeilen, runder Knopf 40 px wie die übrigen im Editor, Namen ungekürzt, nichts ragt hinaus`, lay.length === 2 && lay.every((x) => x.w === 40 && x.name && x.inside), JSON.stringify(lay));
    check(`${tag}: keine Fehler in der Konsole`, !s.errors.length, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
