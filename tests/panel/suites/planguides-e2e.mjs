// 1.183.0 (Wunsch und Entscheid des Nutzers 2026-12-08, Mockup "hilfslinien-v1", Variante B, "so wie in PowerPoint", "das gleich auch bei anderen Elementen wie
// wenn man den Raumnamen manuell platziert"): zieht man im Plan-Editor einen Sensor oder einen frei gesetzten Namen nahe an die Flucht eines anderen Sensors
// oder Namens, rastet er dort ein (waagrecht und senkrecht für sich) und eine gestrichelte Linie läuft über den ganzen Plan; die Sensoren in der Flucht
// tragen einen Ring. Nur während des Ziehens; Alt beim Ziehen und der Schalter "Hilfslinien" schalten es ab. Gerechnet wird in der Lage, wie man sie sieht
// (auch bei gedrehtem Planbild). Computer und Handy.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
const MOVE = "binary_sensor.bewegung_wohnzimmer"; // steht bei (780, 130)
const KX = "binary_sensor.fenster_kueche"; // (430, 40)
const FY = "binary_sensor.bewegung_flur"; // (170, 150)

for (const mobile of [false, true]) {
  const tag = mobile ? "Handy" : "Computer";
  const type = mobile ? "touch" : "mouse";
  const s = await open(browser, { lang: "de", query: "&plan=sample", mobile, ...(mobile ? {} : { size: { width: 1400, height: 1000 } }) });
  await s.tap('[data-list-layout="plan"]');
  await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
  await s.tap('[data-pv="edit"]');
  await s.waitFor("return !!r.querySelector('#ag-planedit [data-pe-stage]')");
  await s.ev("const e=r.host.planEdit; e.floorId=e.draft.floors.find((x)=>x.name==='Erdgeschoss').id; e.render(); return 1");
  await s.page.waitForTimeout(300);
  // Ziehen in Planeinheiten: vom Element (Mitte) zu einem Punkt des Plans, mit oder ohne Alt; "hold" lässt am Ende nicht los
  const drag = (sel, to, { alt = false, hold = false } = {}) => s.ev(`const e=r.host.planEdit; const f=e.floor(); const tf=r.host.plan.constructor.tfMap(f.tf, f.h);
    r.getElementById('ag-planedit').querySelector('${sel}').scrollIntoView({ block: 'center' });
    const st=r.getElementById('ag-planedit').querySelector('[data-pe-stage]').getBoundingClientRect(); const el=r.getElementById('ag-planedit').querySelector('${sel}'); const b=el.getBoundingClientRect();
    const [dx, dy]=tf.fwd(${JSON.stringify(to)}); const tx=st.left + dx / 1000 * st.width, ty=st.top + dy / f.h * st.height; const x0=b.left + b.width / 2, y0=b.top + b.height / 2;
    const at=(t,x,y)=>new PointerEvent(t,{bubbles:true,composed:true,pointerId:9,pointerType:'${type}',isPrimary:true,button:0,buttons:t==='pointerup'?0:1,clientX:x,clientY:y,altKey:${alt}});
    el.dispatchEvent(at('pointerdown', x0, y0)); for (let i=1;i<=8;i++) window.dispatchEvent(at('pointermove', x0 + (tx - x0) * i / 8, y0 + (ty - y0) * i / 8));
    ${hold ? "" : "window.dispatchEvent(at('pointerup', tx, ty));"} return 1`);
  const up = () => s.ev("window.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,composed:true,pointerId:9,pointerType:'" + type + "',isPrimary:true,button:0,buttons:0})); return 1");
  const mark = (e) => s.ev(`const m=r.host.planEdit.floor().marks.find((x)=>x.e==='${e}'); return [m.x, m.y]`);
  const shown = () => s.ev(`const d=r.getElementById('ag-planedit'); return { lines: d.querySelectorAll('[data-pe-stage] .ag-pl-guide').length, rings: [...d.querySelectorAll('.ag-pl-mk.guided')].map((x)=>x.dataset.peMark).sort(),
    gl: r.host.planEdit.guideLines ? { x: r.host.planEdit.guideLines.x, y: r.host.planEdit.guideLines.y } : null }`);
  await s.page.waitForTimeout(100);
  // 3 Einheiten neben der Flucht des Küchenfensters (x 430) und 2 neben der des Bewegungsmelders im Flur (y 150): rastet ein, zwei Linien, zwei Ringe
  await drag(`[data-pe-mark="${MOVE}"]`, [433, 152], { hold: true });
  await s.page.waitForTimeout(150);
  let v = await shown();
  check(`${tag}: nahe an zwei Fluchten: der Sensor rastet bei (430, 150) ein`, JSON.stringify(await mark(MOVE)) === "[430,150]", JSON.stringify(await mark(MOVE)));
  check(`${tag}: zwei gestrichelte Linien über den Plan, die Sensoren in der Flucht mit Ring`, v.lines === 2 && v.gl?.x === 430 && v.gl?.y === 150 && v.rings.includes(KX) && v.rings.includes(FY), JSON.stringify(v));
  await up();
  await s.page.waitForTimeout(150);
  v = await shown();
  check(`${tag}: losgelassen: keine Linien und Ringe mehr, der Sensor bleibt eingerastet`, v.lines === 0 && !v.rings.length && !v.gl && JSON.stringify(await mark(MOVE)) === "[430,150]", JSON.stringify(v));
  check(`${tag}: das Ziehen ist ein Schritt im Entwurf (Rückgängig)`, await s.ev("return r.host.planEdit.undoStack.length >= 1"));
  // Weit weg von jeder Flucht: nichts rastet, keine Linie
  await drag(`[data-pe-mark="${MOVE}"]`, [655, 560], { hold: true });
  await s.page.waitForTimeout(150);
  v = await shown();
  const near = (a, b) => Math.abs(a[0] - b[0]) <= 2 && Math.abs(a[1] - b[1]) <= 2; // am Handy ist eine Einheit weniger als ein Bildpunkt
  check(`${tag}: fern jeder Flucht: keine Linie, der Sensor folgt dem Zeiger`, v.lines === 0 && near(await mark(MOVE), [655, 560]), JSON.stringify({ v, at: await mark(MOVE) }));
  await up();
  if (!mobile) {
    // Alt beim Ziehen: ohne Hilfslinien und ohne Einrasten
    await drag(`[data-pe-mark="${MOVE}"]`, [433, 152], { alt: true, hold: true });
    await s.page.waitForTimeout(150);
    v = await shown();
    check(`${tag}: mit Alt: kein Einrasten, keine Linie`, v.lines === 0 && near(await mark(MOVE), [433, 152]) && JSON.stringify(await mark(MOVE)) !== "[430,150]", JSON.stringify({ v, at: await mark(MOVE) }));
    await up();
    check(`${tag}: der Hinweis unter der Fläche nennt Alt`, await s.ev("return /Alt beim Ziehen: ohne Hilfslinien/.test(r.getElementById('ag-planedit').querySelector('.ag-pl-vphint')?.textContent || '')"));
  }
  // Schalter "Hilfslinien" neben "Raster": an, ausschalten schaltet das Einrasten ab
  await s.page.waitForTimeout(150);
  const btn = await s.ev("const b=r.getElementById('ag-planedit').querySelector('[data-pe=guides]'); const g=r.getElementById('ag-planedit').querySelector('[data-pe=grid]'); return b ? { pressed: b.getAttribute('aria-pressed'), text: b.textContent.trim(), tool: b.classList.contains('ag-toolbtn'), nextToGrid: g?.nextElementSibling === b } : null");
  check(`${tag}: Schalter "Hilfslinien" eckig direkt nach "Raster", gedrückt`, btn && btn.pressed === "true" && btn.text === "Hilfslinien" && btn.tool && btn.nextToGrid, JSON.stringify(btn));
  await s.tap('#ag-planedit [data-pe="guides"]');
  await drag(`[data-pe-mark="${MOVE}"]`, [433, 152], { hold: true });
  await s.page.waitForTimeout(150);
  v = await shown();
  check(`${tag}: Hilfslinien aus: kein Einrasten, keine Linie`, v.lines === 0 && near(await mark(MOVE), [433, 152]) && JSON.stringify(await mark(MOVE)) !== "[430,150]", JSON.stringify({ v, at: await mark(MOVE) }));
  await up();
  await s.tap('#ag-planedit [data-pe="guides"]');
  // Ein frei gesetzter Name rastet an der Flucht eines Sensors ein (Name "Flur" frei an (260, 330), gezogen bis nahe senkrecht unter den Bewegungsmelder bei x 170;
  // weit genug, damit es auch am Handy ein Ziehen ist und kein Tippen)
  await s.ev("const e=r.host.planEdit; const room=e.floor().rooms.find((x)=>x.name==='Flur'); Object.assign(room, { label: 'manual', lx: 260, ly: 330 }); e.sel={ kind: 'room', id: room.id, corner: null }; e.render(); return 1");
  await s.page.waitForTimeout(200);
  await drag('[data-pe-label="rm_aaaaaaaa0021"]', [173, 255], { hold: true });
  await s.page.waitForTimeout(150);
  v = await shown();
  const lab = await s.ev("const room=r.host.planEdit.floor().rooms.find((x)=>x.name==='Flur'); return [room.lx, room.ly]");
  check(`${tag}: ein frei gesetzter Name rastet senkrecht unter einem Sensor ein (x 170), mit Linie`, lab[0] === 170 && v.gl?.x === 170 && v.lines >= 1 && v.rings.includes(FY), JSON.stringify({ lab, v }));
  await up();
  // Gedrehtes Planbild (30°): gerechnet in der Lage, wie man sie sieht
  await s.ev("const e=r.host.planEdit; const f=e.floor(); f.tf={ r: 300 }; e.sel=null; e.render(); return 1");
  await s.page.waitForTimeout(250);
  const ref = await s.ev(`const f=r.host.planEdit.floor(); const tf=r.host.plan.constructor.tfMap(f.tf, f.h); const m=f.marks.find((x)=>x.e==='${KX}'); return tf.fwd([m.x, m.y])`);
  const target = await s.ev(`const f=r.host.planEdit.floor(); const tf=r.host.plan.constructor.tfMap(f.tf, f.h); return tf.inv([${ref[0]} + 3, 500])`);
  await drag(`[data-pe-mark="${MOVE}"]`, target, { hold: true });
  await s.page.waitForTimeout(150);
  const rot = await s.ev(`const f=r.host.planEdit.floor(); const tf=r.host.plan.constructor.tfMap(f.tf, f.h); const m=f.marks.find((x)=>x.e==='${MOVE}'); return { d: tf.fwd([m.x, m.y]), gl: r.host.planEdit.guideLines?.x }`);
  check(`${tag}: gedrehtes Planbild: der Sensor steht auf dem Bildschirm senkrecht unter dem anderen (höchstens 1 Einheit daneben)`, Math.abs(rot.d[0] - ref[0]) < 1 && Math.abs(rot.gl - ref[0]) < 0.01, JSON.stringify({ rot, ref }));
  await up();
  check(`${tag}: keine Fehler in der Konsole`, !s.errors.length, s.errors.join(" | "));
  await s.ctx.close();
}
await browser.close();
done();
