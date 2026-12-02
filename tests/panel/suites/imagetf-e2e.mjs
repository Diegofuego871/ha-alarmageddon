// 1.115.0: Planbild ausrichten (Wunsch des Nutzers 2026-12-01): verschieben, zoomen, drehen, stufenlos, nur im Bearbeitungsmodus; die Ansicht
// zeigt das Ergebnis fest. Je Sprache, Computer und Handy; Regler und Zahlenfelder, Rückgängig, Zurücksetzen, Speichern.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
const IMG = "#ag-planedit .ag-pl-img";

for (const mobile of [false, true]) {
  for (const lang of ["de", "en"]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const s = await open(browser, mobile ? { mobile: true, lang, query: "&plan=sample" } : { lang, query: "&plan=sample", size: { width: 1400, height: 950 } });
    const tfOf = () => s.ev("return JSON.stringify(window.parent.__planPayload().floors.map((f) => f.tf || null))");
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-stage .ag-pl-img')");
    check(`${tag}: Ansicht: ohne gespeicherte Lage hat das Bild keine Verschiebung`, await s.ev("return !r.querySelector('.ag-pl-card .ag-pl-img').style.transform"));
    check(`${tag}: Ansicht: kein Regler und kein Zahlenfeld für das Bild (nur im Editor)`, await s.ev("return !r.querySelector('.ag-pl-card [data-pe=tf]')"));
    await s.tap('[data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-img')");
    if (!mobile) {
      check(`${tag}: Editor: ein dritter Reiter "Bild" neben Sensoren und Räumen`, await s.ev("const t=[...r.querySelectorAll('#ag-planedit [data-pe=side-tab]')]; return t.length === 3 && t[2].dataset.tab === 'image'"));
      await s.tap('#ag-planedit [data-pe="side-tab"][data-tab="image"]');
    }
    check(`${tag}: Karte "Bild": Zoom, Drehung, zwei Verschiebungen als Regler und Zahlenfeld`, await s.ev("const d=r.getElementById('ag-planedit'); return ['s','r','x','y'].every((k) => d.querySelectorAll(`[data-pe=tf][data-k=${k}]`).length === 2)"));
    check(`${tag}: Zurücksetzen ist ohne Änderung gesperrt`, await s.ev("return r.querySelector('#ag-planedit [data-pe=tf-reset]').disabled"));
    const set = (k, v, type) => s.ev(`const i=r.querySelector('#ag-planedit input[type=${type}][data-k=${k}]'); i.value=${JSON.stringify(String(v))}; i.dispatchEvent(new Event('input',{bubbles:true})); return 1`);
    const commit = (k, type) => s.ev(`r.querySelector('#ag-planedit input[type=${type}][data-k=${k}]').dispatchEvent(new Event('change',{bubbles:true})); return 1`);

    // Regler: stufenlos, sofort sichtbar, ein Rückgängig-Schritt je Geste
    await set("r", 12.3, "range");
    await set("r", 12.7, "range");
    check(`${tag}: Regler Drehung: das Bild dreht sofort (12,7°) und das Zahlenfeld folgt`, await s.ev("const i=r.querySelector('#ag-planedit .ag-pl-img'); return i.style.transform.includes('rotate(12.7deg)') && r.querySelector('#ag-planedit input[type=number][data-k=r]').value === '12.7'"));
    await commit("r", "range");
    await set("s", 150.5, "number");
    await commit("s", "number");
    check(`${tag}: Zahlenfeld Zoom: 150,5 % (stufenlos, nie nur grobe Stufen)`, await s.ev("return r.querySelector('#ag-planedit .ag-pl-img').style.transform.includes('scale(1.505)')"));
    await set("x", -85, "number");
    await commit("x", "number");
    await set("y", 40, "range");
    await commit("y", "range");
    check(`${tag}: Verschieben seitlich und hoch/runter wirkt (translate)`, await s.ev("const t=r.querySelector('#ag-planedit .ag-pl-img').style.transform; return t.includes('translate(-8.5%') && /, 5\\.\\d+%\\)/.test(t)"));
    check(`${tag}: Räume und Sensoren bleiben an ihrer Stelle (nur das Bild bewegt sich)`, await s.ev("const m=r.querySelector('#ag-planedit [data-pe-mark]'); return m.style.left && !m.style.transform"));
    check(`${tag}: der Zähler der Änderungen zeigt Änderungen, Zurücksetzen ist frei`, await s.ev("return !r.querySelector('#ag-planedit [data-pe=tf-reset]').disabled && !r.querySelector('#ag-planedit [data-pe=save]').disabled"));

    // Rückgängig: je Geste ein Schritt (vier Gesten), danach ist das Bild wieder am Standardplatz
    for (let i = 0; i < 3; i += 1) await s.tap('#ag-planedit [data-pe=undo]');
    check(`${tag}: Rückgängig nimmt die Gesten einzeln zurück (Drehung bleibt)`, await s.ev("const t=r.querySelector('#ag-planedit .ag-pl-img').style.transform; return t.includes('rotate(12.7deg)') && !t.includes('scale(1.505)') && !t.includes('translate(-8.5%')"));
    await s.tap('#ag-planedit [data-pe=redo]');
    check(`${tag}: Wiederholen holt den Zoom zurück`, await s.ev("return r.querySelector('#ag-planedit .ag-pl-img').style.transform.includes('scale(1.505)')"));

    // 90° und Grenzen
    await s.tap('#ag-planedit [data-pe=tf-turn][data-v="900"]');
    check(`${tag}: "90° nach rechts" addiert 90° (12,7 + 90 = 102,7)`, await s.ev("return r.querySelector('#ag-planedit .ag-pl-img').style.transform.includes('rotate(102.7deg)')"));
    await set("s", 99999, "number");
    await commit("s", "number");
    check(`${tag}: ein Zoom über der Grenze wird auf 500 % begrenzt (Server: 5000 Promille)`, await s.ev("return r.querySelector('#ag-planedit .ag-pl-img').style.transform.includes('scale(5)')"));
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
    check(`${tag}: Ansicht: das Bild ist gedreht und verschoben, ohne Bedienelemente`, await s.ev("const i=r.querySelector('.ag-pl-card .ag-pl-img'); return i.style.transform.includes('rotate(102.7deg)') && !r.querySelector('.ag-pl-card [data-pe=tf]')"));

    // Zurücksetzen
    await s.tap('[data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-img')");
    if (!mobile) await s.tap('#ag-planedit [data-pe="side-tab"][data-tab="image"]');
    await s.tap('#ag-planedit [data-pe=tf-reset]');
    check(`${tag}: Zurücksetzen stellt das Bild auf den Standard (keine Lage mehr)`, await s.ev("return !r.querySelector('#ag-planedit .ag-pl-img').style.transform && r.querySelector('#ag-planedit [data-pe=tf-reset]').disabled"));
    await s.page.context().close();
  }
}
await browser.close();
done();
