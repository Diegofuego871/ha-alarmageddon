// 1.115.0: Planbild ausrichten (Wunsch des Nutzers 2026-12-01): verschieben, zoomen, drehen, stufenlos, nur im Bearbeitungsmodus; die Ansicht
// zeigt das Ergebnis fest. Je Sprache, Computer und Handy; Regler und Zahlenfelder, Rückgängig, Zurücksetzen, Speichern.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
const IMG = "#ag-planedit .ag-pl-img";

for (const mobile of [false, true]) {
  for (const lang of ["de", "en"]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const s = await open(browser, mobile ? { mobile: true, lang, query: "&plan=sample" } : { lang, query: "&plan=sample", size: { width: 1400, height: 950 } });
    const tfOf = () => s.ev("return JSON.stringify(window.parent.__planPayload().systems.e_haus.floors.map((f) => f.tf || null))");
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-stage .ag-pl-img')");
    check(`${tag}: Ansicht: ohne gespeicherte Lage hat das Bild keine Verschiebung`, await s.ev("return !r.querySelector('.ag-pl-card [data-pl-layer]').style.transform"));
    check(`${tag}: Ansicht: kein Regler und kein Zahlenfeld für das Bild (nur im Editor)`, await s.ev("return !r.querySelector('.ag-pl-card [data-pe=tf]')"));
    await s.tap('[data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-img')");
    {  // seit 1.123.0 auch am Handy: Reiter statt aller Karten untereinander
      check(`${tag}: Editor: ein dritter Reiter "Bild" neben Sensoren und Räumen`, await s.ev("const t=[...r.querySelectorAll('#ag-planedit [data-pe=side-tab]')]; return t.length === 3 && t[2].dataset.tab === 'image'"));
      await s.tap('#ag-planedit [data-pe="side-tab"][data-tab="image"]');
    }
    check(`${tag}: Karte "Bild": Zoom, Drehung, zwei Verschiebungen als Regler und Zahlenfeld`, await s.ev("const d=r.getElementById('ag-planedit'); return ['s','r','x','y'].every((k) => d.querySelectorAll(`[data-pe=tf][data-k=${k}]`).length === 2)"));
    check(`${tag}: Zurücksetzen ist ohne Änderung gesperrt`, await s.ev("return r.querySelector('#ag-planedit [data-pe=tf-reset]').disabled"));
    // 1.121.0 (Wunsch des Nutzers 2026-12-03): die vier Zahlfelder stehen links und rechts in einer Flucht, mit und ohne Einheit
    const cols = await s.ev("return [...r.querySelectorAll('#ag-planedit .ag-pl-imgnum input')].map((i) => { const b=i.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.right)]; })");
    check(`${tag}: Zahlfelder beim Planbild bündig (links und rechts gleich)`, cols.length === 4 && new Set(cols.map((c) => c[0])).size === 1 && new Set(cols.map((c) => c[1])).size === 1, JSON.stringify(cols));
    const set = (k, v, type) => s.ev(`const i=r.querySelector('#ag-planedit input[type=${type}][data-k=${k}]'); i.value=${JSON.stringify(String(v))}; i.dispatchEvent(new Event('input',{bubbles:true})); return 1`);
    const commit = (k, type) => s.ev(`r.querySelector('#ag-planedit input[type=${type}][data-k=${k}]').dispatchEvent(new Event('change',{bubbles:true})); return 1`);

    const rel0 = JSON.parse(await s.ev("const d=r.getElementById('ag-planedit'); const c=(e)=>{const b=e.getBoundingClientRect(); return [b.left+b.width/2, b.top+b.height/2]}; const ic=c(d.querySelector('.ag-pl-img')); const mk=c(d.querySelector('[data-pe-mark]')); const rm=c(d.querySelector('.ag-pl-room')); const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]); const mb=d.querySelector('[data-pe-mark]').getBoundingClientRect(); return JSON.stringify({ mk: dist(mk, ic), rm: dist(rm, ic), size: Math.round(mb.width) })"));
    // Regler: stufenlos, sofort sichtbar, ein Rückgängig-Schritt je Geste
    await set("r", 12.3, "range");
    await set("r", 12.7, "range");
    check(`${tag}: Regler Drehung: das Bild dreht sofort (12,7°) und das Zahlenfeld folgt`, await s.ev("const i=r.querySelector('#ag-planedit [data-pl-layer]'); return i.style.transform.includes('rotate(12.7deg)') && r.querySelector('#ag-planedit input[type=number][data-k=r]').value === '12.7'"));
    await commit("r", "range");
    await set("s", 150.5, "number");
    await commit("s", "number");
    check(`${tag}: Zahlenfeld Zoom: 150,5 % (stufenlos, nie nur grobe Stufen)`, await s.ev("return r.querySelector('#ag-planedit [data-pl-layer]').style.transform.includes('scale(1.505)')"));
    await set("x", -85, "number");
    await commit("x", "number");
    await set("y", 40, "range");
    await commit("y", "range");
    check(`${tag}: Verschieben seitlich und hoch/runter wirkt (translate)`, await s.ev("const t=r.querySelector('#ag-planedit [data-pl-layer]').style.transform; return t.includes('translate(-8.5%') && /, 5\\.\\d+%\\)/.test(t)"));
    // Seit 1.117.0 (Wunsch des Nutzers 2026-12-02): Räume und Sensoren gehen mit dem Bild mit (verschieben, zoomen, drehen), genau wie das Bild
    const rel = () => s.ev("const d=r.getElementById('ag-planedit'); const im=d.querySelector('.ag-pl-img').getBoundingClientRect(); const c=(e)=>{const b=e.getBoundingClientRect(); return [b.left+b.width/2, b.top+b.height/2]}; const ic=c(d.querySelector('.ag-pl-img')); const mk=c(d.querySelector('[data-pe-mark]')); const rm=c(d.querySelector('.ag-pl-room')); const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]); const mb=d.querySelector('[data-pe-mark]').getBoundingClientRect(); return JSON.stringify({ mk: dist(mk, ic), rm: dist(rm, ic), size: Math.round(mb.width), up: Math.round(mb.width) === Math.round(mb.height) })");
    // Auf dem Runner der CI stand die Fläche einmal noch nicht (en/Handy, 1.118.0: Verhältnis 1,22 statt 1,505): warten, bis die Lage steht
    let moved = JSON.parse(await rel());
    for (let i = 0; i < 20 && Math.abs(moved.mk / rel0.mk - 1.505) >= 0.03; i += 1) {
      await s.page.waitForTimeout(150);
      moved = JSON.parse(await rel());
    }
    check(`${tag}: Sensoren und Räume gehen mit dem Bild mit: ihr Abstand zur Bildmitte wächst mit dem Zoom (150,5 %)`, Math.abs(moved.mk / rel0.mk - 1.505) < 0.03 && Math.abs(moved.rm / rel0.rm - 1.505) < 0.03, JSON.stringify({ rel0, moved }));
    check(`${tag}: die Symbole der Sensoren bleiben gleich gross und aufrecht (sie zoomen und drehen nicht mit)`, Math.abs(moved.size - rel0.size) <= 1 && moved.up, JSON.stringify({ rel0, moved }));
    check(`${tag}: der Zähler der Änderungen zeigt Änderungen, Zurücksetzen ist frei`, await s.ev("return !r.querySelector('#ag-planedit [data-pe=tf-reset]').disabled && !r.querySelector('#ag-planedit [data-pe=save]').disabled"));

    if (!mobile) {
      // Mit verschobenem, gezoomtem und gedrehtem Inhalt landet ein gezogener Sensor genau unter dem Zeiger (Umrechnung Fläche -> Plan)
      const o = await s.page.evaluate(() => { const b = document.getElementById("panel-frame").getBoundingClientRect(); return { x: b.left, y: b.top }; });
      const from = await s.ev("const b=r.querySelector('#ag-planedit [data-pe-mark=\"binary_sensor.bewegung_wohnzimmer\"]').getBoundingClientRect(); return {x:b.left+b.width/2,y:b.top+b.height/2}");
      const to = { x: from.x + 70, y: from.y + 45 };
      await s.page.mouse.move(o.x + from.x, o.y + from.y);
      await s.page.mouse.down();
      await s.page.mouse.move(o.x + to.x, o.y + to.y, { steps: 6 });
      await s.page.mouse.up();
      await s.page.waitForTimeout(250);
      const got = await s.ev("const b=r.querySelector('#ag-planedit [data-pe-mark=\"binary_sensor.bewegung_wohnzimmer\"]').getBoundingClientRect(); return {x:b.left+b.width/2,y:b.top+b.height/2}");
      const mkData = await s.ev("return JSON.stringify(r.host.planEdit.floor().marks.find((m) => m.e === 'binary_sensor.bewegung_wohnzimmer'))");
      check(`${tag}: mit gedrehtem und gezoomtem Inhalt: ein gezogener Sensor landet unter dem Zeiger (der Sensor selbst wurde verschoben, nicht die Fläche)`, Math.abs(got.x - to.x) < 4 && Math.abs(got.y - to.y) < 4 && mkData !== JSON.stringify({ e: "binary_sensor.bewegung_wohnzimmer", x: 780, y: 130 }) && await s.ev("return r.host.planEdit.view.x === 0 && r.host.planEdit.view.y === 0"), JSON.stringify({ to, got, mkData }));
      await s.tap('#ag-planedit [data-pe=undo]');
      // Seit 1.123.0 holt ein gewählter Sensor den Reiter "Sensoren" nach vorn; zurück zum Planbild (das hebt die Auswahl auf)
      check(`${tag}: der gezogene Sensor ist gewählt, der Reiter steht auf "Sensoren"`, await s.ev("return r.querySelector('#ag-planedit [data-pe=side-tab].on')?.dataset.tab === 'sensors'"));
      await s.tap('#ag-planedit [data-pe="side-tab"][data-tab="image"]');
    }
    // Rückgängig: je Geste ein Schritt (vier Gesten), danach ist das Bild wieder am Standardplatz
    for (let i = 0; i < 3; i += 1) await s.tap('#ag-planedit [data-pe=undo]');
    check(`${tag}: Rückgängig nimmt die Gesten einzeln zurück (Drehung bleibt)`, await s.ev("const t=r.querySelector('#ag-planedit [data-pl-layer]').style.transform; return t.includes('rotate(12.7deg)') && !t.includes('scale(1.505)') && !t.includes('translate(-8.5%')"));
    await s.tap('#ag-planedit [data-pe=redo]');
    check(`${tag}: Wiederholen holt den Zoom zurück`, await s.ev("return r.querySelector('#ag-planedit [data-pl-layer]').style.transform.includes('scale(1.505)')"));

    // 90° und Grenzen
    await s.tap('#ag-planedit [data-pe=tf-turn][data-v="900"]');
    check(`${tag}: "90° nach rechts" addiert 90° (12,7 + 90 = 102,7)`, await s.ev("return r.querySelector('#ag-planedit [data-pl-layer]').style.transform.includes('rotate(102.7deg)')"));
    await set("s", 99999, "number");
    await commit("s", "number");
    check(`${tag}: ein Zoom über der Grenze wird auf 500 % begrenzt (Server: 5000 Promille)`, await s.ev("return r.querySelector('#ag-planedit [data-pl-layer]').style.transform.includes('scale(5)')"));
    await set("s", 100, "number");
    await commit("s", "number");

    // Speichern: Lage kommt am Server an, Ansicht zeigt sie fest
    await s.tap('#ag-planedit [data-pe=save]');
    await s.waitFor("return !r.getElementById('ag-planedit')?.open || !!r.querySelector('#ag-planedit [data-pe=save][disabled]')");
    await s.page.waitForTimeout(500);
    const saved = await tfOf();
    check(`${tag}: gespeichert: das Erdgeschoss trägt die Lage (Drehung 1027 Zehntelgrad, Zoom zurück auf 100 %)`, saved && JSON.parse(saved).some((tf) => tf && tf.r === 1027 && tf.s === 1000 && tf.x === 0), saved);
    if (await s.ev("return !!r.getElementById('ag-planedit')?.open")) await s.tap('#ag-planedit [data-pe=cancel]');
    await s.waitFor("return !r.getElementById('ag-planedit')?.open");
    await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-img')");
    check(`${tag}: Ansicht: das Bild ist gedreht und verschoben, ohne Bedienelemente`, await s.ev("const i=r.querySelector('.ag-pl-card [data-pl-layer]'); return i.style.transform.includes('rotate(102.7deg)') && !r.querySelector('.ag-pl-card [data-pe=tf]')"));

    // Zurücksetzen
    await s.tap('[data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-img')");
    await s.tap('#ag-planedit [data-pe="side-tab"][data-tab="image"]');
    await s.tap('#ag-planedit [data-pe=tf-reset]');
    check(`${tag}: Zurücksetzen stellt das Bild auf den Standard (keine Lage mehr)`, await s.ev("return !r.querySelector('#ag-planedit [data-pl-layer]').style.transform && r.querySelector('#ag-planedit [data-pe=tf-reset]').disabled"));
    check(`${tag}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
    await s.page.context().close();
  }
}
await browser.close();
done();
