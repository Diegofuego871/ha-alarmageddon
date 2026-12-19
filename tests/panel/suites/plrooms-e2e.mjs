// 1.180.0 (Wunsch des Nutzers 2026-12-08, Mockup "raeume-erkennen-v1", Variante A): "Räume erkennen" schlägt die Räume des Planbilds nummeriert vor,
// angelegt werden die angekreuzten erst mit "Übernehmen" (ein Rückgängig-Schritt) als Zonen "Raum N". Bedingung des Nutzers: die Erkennung läuft auch
// über einen Plan mit gezeichneten Formen; was schon gezeichnet ist, bleibt und wird nie noch einmal vorgeschlagen.
// Teil 1 prüft den Rechenkern (planrooms.js, ohne Browser) an nachgebauten Plänen, Teil 2 den Ablauf im Editor am Beispielplan des Nachbaus.
import { check, done, launch, open } from "../lib.mjs";
import { detectRooms, labelPoint, roomGrid, ROOMS, wallGrid } from "../../../custom_components/alarmageddon/panel/planrooms.js";
import * as P from "../roomplans.mjs";

const J = JSON.stringify;
const inPoly = (x, y, pts) => {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const a = pts[i], b = pts[j];
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};
const box = (pts) => [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
const near = (a, b, tol) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= tol);

// ----- Teil 1: Rechenkern -----
// Seit 2.36.1 dazu: `stairLines` (eine frei stehende Treppe aus Strichen teilte den Raum in zwei), `architect`, `framed` (ein Blattrahmen: bisher war
// das ganze Blatt der einzige "Raum"), `islands` (Treppe und Tisch frei im Raum, daneben ein schmales Zimmer)
for (const name of ["userLike", "lineDrawing", "cadDouble", "smallScale", "patio", "corridor", "lineArcs", "userDoors", "stairLines", "architect", "framed", "islands"]) {
  const p = P[name](2);
  const t0 = performance.now();
  const res = detectRooms(p.img, p.W, p.H);
  const ms = Math.round(performance.now() - t0);
  check(`Kern ${name}: ${p.expect} Räume gefunden (${res.rooms.length}), keiner übersprungen, jede Form mit ganzen Zahlen im Plan`, res.rooms.length === p.expect && res.skipped === 0
    && res.rooms.every((r) => r.pts.length >= 3 && r.pts.every(([x, y]) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x <= p.W && y >= 0 && y <= p.H)), `${ms} ms ${J(res.rooms.map((r) => r.pts))}`);
}
{
  // 2.36.1 (Wunsch des Nutzers 2026-12-19, "Ja gerne" zu den drei Schwächen der Zonenerkennung): Inseln, blasse Striche, Blattrahmen
  const rooms = (p) => detectRooms(p.img, p.W, p.H).rooms;
  const area = (list) => list.reduce((s, r) => s + r.area, 0);
  const arch = P.architect(2), flat = rooms(arch);
  for (const deg of [0.3, -0.3]) {
    const got = rooms(P.turned(arch, deg, 20, 7));
    check(`Kern Architektenplan um ${deg}° gedreht und verrauscht: dieselben fünf Räume wie gerade, jeder reicht bis an seine Wände (Fläche wie gerade, auf 3 %); die Küchenzeile aus dünnen Strichen teilt keinen Raum ab`,
      got.length === 5 && got.every((r, k) => Math.abs(r.area - flat[k].area) <= 0.03 * flat[k].area) && J(got.map((r) => r.pts.length)) === J(flat.map((r) => r.pts.length)) && box(got[1].pts)[1] <= 112, J(got.map((r, k) => [Math.round(r.area), Math.round(flat[k].area), r.pts.length])));
  }
  const st = P.stairLines(2), plain = wallGrid(st.img, st.W, st.H), zone = roomGrid(st.img, st.W, st.H);
  const count = (g, b) => { let n = 0; for (let y = b[1] / 2; y < b[3] / 2; y += 1) for (let x = b[0] / 2; x < b[2] / 2; x += 1) n += g.wall[y * g.gw + x]; return n; };
  check("Kern Treppe aus Strichen: im Raster der Räume fehlt die frei stehende Treppe (eine Insel), die Wände ringsum bleiben; das Wandraster für das 3D-Modell behält sie", count(plain, [390, 290, 610, 510]) > 500 && count(zone, [390, 290, 610, 510]) === 0
    && count(zone, [90, 90, 910, 130]) === count(plain, [90, 90, 910, 130]) && J(Array.from(wallGrid(st.img, st.W, st.H).wall)) === J(Array.from(plain.wall)), J([count(plain, [390, 290, 610, 510]), count(zone, [390, 290, 610, 510])]));
  const one = rooms(st)[0];
  check("Kern Treppe aus Strichen: ein Raum, ein Rechteck über die ganze Fläche (bisher zwei, an den schmalen Stellen neben der Treppe getrennt)", rooms(st).length === 1 && one.pts.length === 4 && near(box(one.pts), [108, 108, 892, 692], 10), J(one.pts));
  const isl = rooms(P.islands(2));
  check("Kern Inseln: der grosse Raum ist ein Rechteck mit Treppe und Tisch darin, das schmale Zimmer daneben bleibt ein eigener Raum (es fiel sonst als Türtasche weg, sobald der grosse Raum ganz war)",
    isl.length === 2 && isl[0].pts.length === 4 && near(box(isl[0].pts), [60, 100, 780, 700], 6) && near(box(isl[1].pts), [780, 100, 940, 700], 6), J(isl.map((r) => r.pts)));
  check("Kern Blattrahmen: dieselben fünf Räume, Form für Form, wie ohne Rahmen (bisher ein einziger Raum: das ganze Blatt)", J(rooms(P.framed(2)).map((r) => r.pts)) === J(rooms(P.lineDrawing(2)).map((r) => r.pts)) && rooms(P.framed(1)).length === 5);
  // Das Haus im Rahmen steht nahe am Rahmen (wie eine Trennwand); auch ohne diese Nähe ist es keine Insel: es ist zu gross (ISLAND)
  const fr = P.framed(2);
  check("Kern Blattrahmen: das Haus ist zu gross für eine Insel, auch wenn es weit vom Rahmen stünde (mit DIVIDE 10 gerechnet): fünf Räume", detectRooms(fr.img, fr.W, fr.H, [], { ...ROOMS, DIVIDE: 10, GAP: 10 }).rooms.length >= 4 && detectRooms(fr.img, fr.W, fr.H, [], { ...ROOMS, DIVIDE: 10 }).rooms.length === 5,
    J([detectRooms(fr.img, fr.W, fr.H, [], { ...ROOMS, DIVIDE: 10 }).rooms.length]));
  const sc = rooms(P.scanned(2)), ul = rooms(P.userLike(2));
  // Der gescannte Plan bleibt eine Grenze (Regeln: "Nicht geprüft: Fotos, Scans"): das Möbelstück teilt den Wohnraum nicht mehr, die Schraffur der Treppe
  // verengt den Flur aber weiter (fünf statt sechs Räume, gerade wären es vier)
  check("Kern gescannter Plan (0,7° gedreht, verrauscht): das Möbelstück aus dünnen Strichen teilt den Wohnraum nicht mehr (fünf Räume statt sechs; die Schraffur der Treppe verengt den Flur weiter), die Fläche ist auf 5 % die des geraden Plans",
    sc.length === 5 && Math.abs(area(sc) - area(ul)) <= 0.05 * area(ul) && !sc.some((r) => { const b = box(r.pts); return b[1] > 600 && b[3] - b[1] < 160; }), J([sc.map((r) => [r.pts.length, Math.round(r.area), box(r.pts)]), Math.round(area(ul))]));
  // Wo die neuen Regeln still bleiben müssen (alt gegen neu geprobt 2026-12-19): blasse Wände und Trennwände. Fingerabdruck der Formen von vor 2.36.1
  const fnv = (t) => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i += 1) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); };
  const PALE = { userDoors: ["c15df8ed", "3e8ca941"], architect: ["1967774b", "1967774b"], corridor: ["79657ef3", "79657ef3"] };
  for (const [name, base] of [["userDoors", P.userDoors], ["architect", P.architect], ["corridor", P.corridor]]) {
    const want = rooms(base(2));
    for (const step of [2, 3]) {
      const got = rooms(P.paleWalls(base, 2, step));
      check(`Kern ${name} mit ${step === 2 ? "gerasterten" : "schraffierten"} Wänden (jeder ${step}. Bildpunkt dunkel): dieselben ${want.length} Räume, Form für Form wie vor 2.36.1 (blass sind hier die Wände selbst; mit einer festen Schwelle der Tinte fand die Erkennung keinen Raum)`,
        got.length === want.length && fnv(J(got.map((r) => r.pts))) === PALE[name][step - 2], J([got.length, fnv(J(got.map((r) => r.pts)))]));
    }
  }
  const div = [false, true].flatMap((thick) => [70, 100, 150, 220].map((gap) => rooms(P.divider(thick, gap)).map((r) => r.pts)));
  check("Kern Trennwand mitten im Raum (Strich und dick) mit Durchgängen von 70 bis 220 an beiden Enden: je zwei Räume, Form für Form wie vor 2.36.1; sie hängt an keiner Wand, ist aber keine Insel",
    div.every((list) => list.length === 2) && fnv(J(div)) === "f8226a5d", J([div.map((list) => list.length), fnv(J(div))]));
  // Gerade, saubere Pläne: nichts ändert sich. Fingerabdruck (FNV-1a) der Formen in Auflösung 2 und 1, gerechnet mit dem Stand vor 2.36.1
  const OLD = { userLike: "ca4b0abd", lineDrawing: "34e54a19", cadDouble: "1e6a75e5", smallScale: "0a7d4ca5", patio: "f554608d", corridor: "7b090a15", lineArcs: "34e54a19", userDoors: "e9c8fabd", garden: "933793bd", architect: "aab38c95" };
  const changed = Object.keys(OLD).filter((name) => fnv(J([1, 2].map((nat) => rooms(P[name](nat)).map((r) => r.pts)))) !== OLD[name]);
  check("Kern: an den zehn geraden, sauberen Plänen findet die Erkennung Form für Form dieselben Räume wie vor 2.36.1 (Fingerabdruck)", changed.length === 0, J(changed));
}
{
  // Strichzeichnung: die Kanten liegen genau auf den Linien (Innenwände in der Mitte), die Räume teilen sich die Linie
  const p = P.lineDrawing(2);
  const boxes = detectRooms(p.img, p.W, p.H).rooms.map((r) => box(r.pts));
  check("Kern Strichzeichnung: Räume genau zwischen den Linien (500, 700, 400, 450)", near(boxes[0], [98, 98, 500, 400], 2) && near(boxes[1], [500, 98, 700, 450], 2)
    && near(boxes[2], [700, 98, 902, 450], 2) && near(boxes[3], [98, 400, 500, 702], 2) && near(boxes[4], [500, 450, 902, 702], 2), J(boxes));
}
{
  // Graue Wände wie im Plan des Nutzers: Türbögen, Treppe und Fenster stören nicht, der Anbau reicht durch die Aussenwand (Kontakte darauf gehören dazu)
  const p = P.userLike(2);
  const rooms = detectRooms(p.img, p.W, p.H).rooms;
  check("Kern graue Wände: Anbau durch die Aussenwand (640 bis 880, 60 bis 336, Mitte der Wand zum Flur)", near(box(rooms[0].pts), [640, 60, 880, 336], 2), J(rooms[0].pts));
  check("Kern graue Wände: Zimmer teilen sich die Mitte der Wand (476)", near(box(rooms[1].pts), [300, 446, 476, 760], 2) && near(box(rooms[2].pts), [476, 446, 634, 760], 2), J(rooms.map((r) => r.pts)));
  // Bedingung des Nutzers: was schon gezeichnet ist, wird nicht noch einmal vorgeschlagen
  const again = detectRooms(p.img, p.W, p.H, [rooms[0].pts, rooms[2].pts]);
  check("Kern: zwei Räume schon gezeichnet -> nur die übrigen zwei vorgeschlagen, zwei übersprungen", again.rooms.length === 2 && again.skipped === 2
    && J(again.rooms.map((r) => r.pts)) === J([rooms[1].pts, rooms[3].pts]), J(again));
  // Eine grob von Hand gezeichnete Form genügt (sie deckt die Hälfte des Raums)
  const rough = detectRooms(p.img, p.W, p.H, [[[650, 70], [870, 70], [870, 250], [650, 250]]]);
  check("Kern: eine grob gezeichnete Form über dem Anbau genügt, er wird nicht vorgeschlagen", rough.rooms.length === 3 && rough.skipped === 1 && !rough.rooms.some((r) => near(box(r.pts), [640, 60, 880, 336], 4)), J(rough));
}
{
  // 2.1.3 (Meldung des Nutzers 2026-12-10, Bildschirmfotos): Türflügel und Türbögen sind nie Wand. Die Schwenkfläche wird nie ein eigener Raum und nie ein
  // Keil in einem Raum; mit Bögen kommen genau dieselben Räume heraus wie ohne
  const plain = detectRooms(P.lineDrawing(2).img, 1000, 800).rooms.map((r) => r.pts);
  for (const nat of [2, 1]) {
    const p = P.lineArcs(nat);
    const res = detectRooms(p.img, p.W, p.H).rooms.map((r) => r.pts);
    const g = wallGrid(p.img, p.W, p.H);
    check(`Kern Strichzeichnung mit Türbögen (${nat}): dieselben Räume wie ohne Bögen, ${p.doors} Türen erkannt`, J(res) === J(plain) && g.doors.length === p.doors, `${J(res)} ${J(g.doors)}`);
  }
  // Wie die Bilder des Nutzers: dicke graue Wände, Flügel als schmales Rechteck, viele dünne Linien; Tür in der Ecke und Doppeltür
  for (const nat of [2, 1]) {
    const p = P.userDoors(nat);
    const boxes = detectRooms(p.img, p.W, p.H).rooms.map((r) => box(r.pts));
    const want = [[100, 100, 506, 406], [506, 100, 900, 406], [100, 406, 506, 700], [506, 406, 900, 700]];
    check(`Kern Türen wie im Plan des Nutzers (${nat}): genau die vier Räume als Rechtecke (keine Schwenkfläche, kein Möbelstück als Raum)`, boxes.length === 4 && want.every((w, i) => near(boxes[i], w, 2)), J(boxes));
    const g = wallGrid(p.img, p.W, p.H);
    const at = (x, y) => g.doors.some((d) => Math.abs(d.x - x) <= 4 && Math.abs(d.y - y) <= 4);
    check(`Kern Türen wie im Plan des Nutzers (${nat}): ${p.doors} Türen, auch in der Ecke und beide Flügel der Doppeltür`, g.doors.length === p.doors && at(112, 400) && at(640, 412) && at(800, 412), J(g.doors));
    check(`Kern Türen (${nat}): Halbmesser gleich der Türbreite, Richtung in den Raum, in den die Tür aufgeht`, g.doors.every((d) => d.r >= 76 && d.r <= 86) && g.doors.some((d) => at(112, 400) && d.ny === -1 && d.ux === 1), J(g.doors));
  }
  // Ohne Bögen wird nie eine Tür erfunden (Schraffur, Möbel, Lücken ohne Bogen)
  for (const name of ["lineDrawing", "patio", "corridor"]) check(`Kern ${name}: keine Tür ohne Bogen`, wallGrid(P[name](2).img, 1000, 800).doors.length === 0);
  check("Kern verkleinerter Plan mit schraffierter Treppe: genau die fünf Türen, keine in der Schraffur", [2, 1].every((nat) => wallGrid(P.smallScale(nat).img, 1000, 800).doors.length === 5));
}
{
  // Flur zwischen Zimmern mit Wänden auf gleicher Höhe: der Flur bleibt ein Raum
  const p = P.corridor(2);
  const rooms = detectRooms(p.img, p.W, p.H).rooms;
  check("Kern Flur: der Flur ist ein Raum über die ganze Höhe (die Wände der Zimmer schliessen ihn nicht)", rooms.some((r) => near(box(r.pts), [425, 100, 565, 700], 2)), J(rooms.map((r) => box(r.pts))));
}
{
  // Ein leeres oder einfarbiges Bild ergibt nichts, nie einen Fehler
  const blank = { data: new Uint8Array(400 * 300).fill(255), w: 400, h: 300, s: 0.4 };
  const res = detectRooms(blank, 1000, 750);
  check("Kern: ein leeres Bild ergibt keine Räume und keinen Fehler", res.rooms.length === 0 && res.skipped === 0, J(res));
  check("Kern: ohne Bild keine Räume", J(detectRooms(null, 1000, 750)) === J({ rooms: [], skipped: 0 }));
}
{
  // Die Nummer steht im Raum, bei einer L-Form im breiten Teil
  const L = [[560, 36], [964, 36], [964, 460], [740, 460], [740, 300], [560, 300]];
  const at = labelPoint(L);
  check("Kern: Nummer einer L-Form im Raum und im breiten Teil", inPoly(at[0], at[1], L) && at[0] > 740, J(at));
}

// ----- Teil 2: Ablauf im Editor (Beispielplan des Nachbaus: Erdgeschoss mit Planbild, Keller ohne) -----
const T = {
  de: { btn: "Räume erkennen", ok: (n) => `${n} übernehmen`, room: (n) => `Raum ${n}`, made: "4 Zonen angelegt", made1: "1 Zone angelegt", more: "Keine weiteren Räume gefunden: 5 schon gezeichnet.", noImage: "Zuerst ein Planbild wählen", found: "Vorschläge" },
  en: { btn: "Detect rooms", ok: (n) => `Take over ${n}`, room: (n) => `Room ${n}`, made: "4 zones created", made1: "1 zone created", more: "No further rooms found: 5 already drawn.", noImage: "Choose a plan image first", found: "Suggestions" },
};
// Die von Hand gezeichneten Räume des Beispielplans (Wandmitten); die Erkennung reicht aussen bis zur Aussenseite der Wand (etwa 4 Einheiten)
const HAND = { Flur: [40, 40, 300, 360], "Küche": [300, 40, 560, 300], Wohnzimmer: [560, 40, 960, 460], Bad: [40, 360, 300, 648] };
const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const t = T[lang];
    const s = await open(browser, { lang, query: "&plan=sample", ...(mobile ? { mobile: true } : { size: { width: 1400, height: 950 } }) });
    // Das Erdgeschoss ohne Formen (wie im Bild des Nutzers: "Noch keine Bereiche oder Zonen")
    await s.sim("const fl = window.__planGet().floors; fl[1].rooms = []; window.__setPlans(fl); return 1");
    await s.ev("r.host._fetch(); return 1");
    await s.page.waitForTimeout(400);
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage .ag-pl-img')");
    await s.tap('[data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-stage .ag-pl-img')");
    const go = (name) => s.ev(`const e=r.host.planEdit; const f=e.draft.floors.find((x)=>x.name===${J(name)}); e.floorId=f.id; e.sel=null; e.sideTab='rooms'; e.render(); return 1`);
    const st = () => s.ev(`const e=r.host.planEdit; const d=r.getElementById('ag-planedit'); const f=e.floor();
      return { rooms: f.rooms.map((x)=>({ name: x.name, pts: x.pts, shape: x.shape || '', sensors: x.sensors })), undo: e.undoStack.length,
        found: e.found ? e.found.items.map((x)=>({ num: x.num, on: x.on, name: x.name })) : null, skipped: e.found?.skipped ?? null,
        polys: d.querySelectorAll('[data-pe-found]').length, off: d.querySelectorAll('[data-pe-found].off').length, nums: [...d.querySelectorAll('.ag-pl-fnum')].map((x)=>x.textContent.trim()),
        rows: [...d.querySelectorAll('[data-pe-found-card] .ag-pl-frow')].map((x)=>x.getAttribute('aria-checked')), okText: d.querySelector('[data-pe=found-ok]')?.textContent.trim() || '',
        oks: d.querySelectorAll('[data-pe=found-ok]').length, bar: !!d.querySelector('.ag-pl-foundbar'), detect: [...d.querySelectorAll('[data-pe=rooms-detect]')].map((x)=>({ dis: x.disabled, text: x.textContent.trim(), title: x.title })),
        chap: d.querySelector('[data-pe-rooms]')?.closest('.ag-chap')?.querySelector('.ag-chap-t')?.textContent.trim() || '', toast: r.querySelector('.ag-toast')?.textContent || '' }`);
    const press = async (sel) => { await s.ev(`r.querySelector('#ag-planedit ${sel}').click(); return 1`); await s.page.waitForTimeout(350); };
    const detect = async () => {
      await press('[data-pe="rooms-detect"]');
      return s.waitFor("const e=r.host.planEdit; return !e._finding", 10000);
    };
    // Keller: Planbild fehlt -> Knopf gesperrt mit Grund
    await go("Keller");
    await s.page.waitForTimeout(250);
    let v = await st();
    check(`${tag}: Keller ohne Planbild: "${t.btn}" unter der Liste gesperrt mit Grund`, v.detect.length === 1 && v.detect[0].dis && v.detect[0].text === t.btn && v.detect[0].title.startsWith(t.noImage), J(v.detect));
    // Erdgeschoss leer: Knopf in der leeren Liste
    await go("Erdgeschoss");
    await s.page.waitForTimeout(250);
    v = await st();
    check(`${tag}: leere Liste mit "${t.btn}" (frei)`, v.rooms.length === 0 && v.detect.length === 1 && !v.detect[0].dis && v.detect[0].text === t.btn, J(v.detect));
    // Erkennen
    check(`${tag}: die Erkennung endet`, await detect());
    await s.waitFor("return !!r.querySelector('#ag-planedit [data-pe-found-card]')", 5000);
    v = await st();
    check(`${tag}: 5 Vorschläge nummeriert 1 bis 5, alle angekreuzt, gestrichelt auf dem Plan; Karte "${t.found}"`, J(v.found?.map((x) => x.num)) === J([1, 2, 3, 4, 5]) && v.found.every((x) => x.on)
      && v.polys === 5 && v.off === 0 && J(v.nums) === J(["1", "2", "3", "4", "5"]) && v.rows.every((x) => x === "true") && v.rows.length === 5 && v.chap.startsWith(t.found), J(v));
    check(`${tag}: noch nichts angelegt, nichts zum Rückgängigmachen`, v.rooms.length === 0 && v.undo === 0, J(v));
    check(`${tag}: "${t.ok(5)}" genau einmal${mobile ? ", direkt unter dem Plan" : ", in der Karte"}`, v.oks === 1 && v.okText === t.ok(5) && v.bar === mobile, J(v));
    const found = await s.ev("return r.host.planEdit.found.items.map((x)=>x.pts)");
    const okShapes = Object.values(HAND).every((h) => found.some((pts) => near(box(pts), h, 7)));
    check(`${tag}: die vier von Hand gezeichneten Räume des Beispielplans werden getroffen (auf wenige Einheiten), dazu die Fläche unten rechts`, okShapes && found.length === 5, J(found.map(box)));
    // Abwählen in der Liste und über die Nummer auf dem Plan
    await press('[data-pe-found-card] .ag-pl-frow[data-i="4"]');
    v = await st();
    check(`${tag}: Zeile 5 abgewählt: grau auf dem Plan, Knopf "${t.ok(4)}"`, v.found[4].on === false && v.off === 1 && v.rows[4] === "false" && v.okText === t.ok(4), J(v));
    await press('.ag-pl-fnum[data-i="4"]');
    v = await st();
    check(`${tag}: Tipp auf die Nummer 5 auf dem Plan wählt sie wieder an`, v.found[4].on === true && v.off === 0 && v.okText === t.ok(5), J(v));
    await press('.ag-pl-fnum[data-i="4"]');
    // Verwerfen
    await press('[data-pe="found-no"]');
    v = await st();
    check(`${tag}: "Verwerfen" lässt alles, wie es war`, v.found === null && v.polys === 0 && v.rooms.length === 0 && v.undo === 0, J(v));
    // Noch einmal, 5 abwählen, übernehmen
    await detect();
    await press('[data-pe-found-card] .ag-pl-frow[data-i="4"]');
    await press('[data-pe="found-ok"]');
    v = await st();
    const names = v.rooms.map((x) => x.name);
    check(`${tag}: übernommen: 4 Zonen "${t.room(1)}" bis "${t.room(4)}", ein Rückgängig-Schritt, Meldung "${t.made}"`, J(names) === J([1, 2, 3, 4].map(t.room)) && v.undo === 1 && v.toast.includes(t.made) && v.found === null, J(v));
    const r1 = v.rooms[0], r3 = v.rooms[2];
    check(`${tag}: die neuen Zonen nehmen die Sensoren auf, die in ihnen liegen (Flur: Haustür, Bewegung, Rauchmelder)`, ["binary_sensor.haustuer", "binary_sensor.bewegung_flur", "binary_sensor.rauchmelder_flur"].every((e) => r1.sensors.includes(e))
      && r3.sensors.includes("binary_sensor.bewegung_wohnzimmer"), J(v.rooms.map((x) => x.sensors)));
    check(`${tag}: Rechtecke als "rect", die L-Form als "free"`, v.rooms[0].shape === "rect" && v.rooms[2].shape === "free", J(v.rooms.map((x) => x.shape)));
    // Rückgängig nimmt die vier Zonen in einem Schritt wieder weg, Wiederholen bringt sie zurück
    await s.ev("r.host.planEdit.undo(); return 1");
    v = await st();
    check(`${tag}: Rückgängig: alle vier Zonen in einem Schritt weg`, v.rooms.length === 0 && v.undo === 0, J(v.rooms));
    await s.ev("r.host.planEdit.redo(); return 1");
    v = await st();
    check(`${tag}: Wiederholen: die vier Zonen sind wieder da`, J(v.rooms.map((x) => x.name)) === J([1, 2, 3, 4].map(t.room)) && v.undo === 1, J(v.rooms));
    // Bedingung des Nutzers: nochmals erkennen über die gezeichneten Formen -> nur die fehlende, mit der nächsten freien Nummer
    await detect();
    await s.waitFor("return !!r.querySelector('#ag-planedit [data-pe-found-card]')", 5000);
    v = await st();
    check(`${tag}: nochmals erkennen: nur der fehlende Raum, Nummer 5 ("${t.room(5)}"), 4 schon gezeichnete übersprungen`, J(v.found) === J([{ num: 5, on: true, name: t.room(5) }]) && v.skipped === 4 && v.rooms.length === 4, J(v));
    await press('[data-pe="found-ok"]');
    v = await st();
    check(`${tag}: übernommen als "${t.room(5)}", Meldung "${t.made1}"`, v.rooms.length === 5 && v.rooms[4].name === t.room(5) && v.toast.includes(t.made1) && v.undo === 2, J(v));
    // Alles gezeichnet: keine weiteren
    await detect();
    v = await st();
    check(`${tag}: alles gezeichnet: Meldung "${t.more}", keine Vorschläge`, v.found === null && v.toast.includes(t.more), J(v));
    // Eine Änderung an einer Form verwirft die Vorschläge
    await s.ev("const e=r.host.planEdit; e.floor().rooms.splice(4, 1); e.render(); return 1");
    await detect();
    await s.waitFor("return !!r.querySelector('#ag-planedit [data-pe-found-card]')", 5000);
    await s.ev("const e=r.host.planEdit; e._edit(() => { e.floor().rooms[0].pts[0][0] += 2; }); e.render(); return 1");
    v = await st();
    check(`${tag}: eine Form wird geändert -> die Vorschläge fallen weg`, v.found === null && v.polys === 0, J(v));
    // Speichern: der Server nimmt die erkannten Zonen an
    await press('[data-pe="save"]');
    const saved = await s.waitFor("return !r.getElementById('ag-planedit')?.open", 8000);
    const server = await s.sim("const f = window.__planGet().floors.find((x) => x.name === 'Erdgeschoss'); return f.rooms.map((x) => x.name)");
    check(`${tag}: gespeichert, der Plan trägt die Zonen "${t.room(1)}" bis "${t.room(4)}"`, saved && J(server) === J([1, 2, 3, 4].map(t.room)), J(server));
    check(`${tag}: keine Fehler auf der Seite`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
