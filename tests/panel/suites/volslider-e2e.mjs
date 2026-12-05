// 1.143.0 (Wunsch und Entscheide des Nutzers 2026-12-05, Mockup lautstaerke-regler-v1, Variante E): der Regler der Lautstärke ist eine Spur in der Höhe eines Schalters
// mit Füllung und Symbol je Pegel, rechts daneben ein Zahlfeld. Spur, Symbol, Zahlfeld und Entwurf zeigen immer denselben Wert; ein leeres oder zu
// grosses Zahlfeld ändert nichts Falsches. Geprüft am Alarmton (Editor der Aktionen), je Sprache auf Desktop und Handy.
import { check, done, launch, open } from "../lib.mjs";

const J = JSON.stringify;
const SOUND = { type: "sound", players: ["media_player.sonos_wohnzimmer"], sound: "siren", volume: 0.7, duration: 120, restore: true, wait: false };

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const s = await open(browser, { mobile, lang, tab: "config" });
    await s.page.waitForTimeout(500);
    await s.tap('[data-sub="actions"]');
    await s.waitFor("return !!r.querySelector('.ag-wf-main')");
    await s.ev(`const a=r.host.actions; a.ensureDraft(); a._setSteps(arg, "main"); a.saveState=null; a.render(); return 1`, [SOUND]);
    await s.page.waitForTimeout(150);
    await s.tap('.ag-wf-main > .ag-wf-step[data-index="0"] [data-wf="edit"]');
    await s.waitFor("return r.getElementById('ag-step').open && !!r.querySelector('#ag-step .ag-vs')");
    await s.page.waitForTimeout(250);
    // Stand des Reglers: Wert des echten Reglers, Füllung, Symbol, Zahlfeld, Entwurf
    const state = () => s.ev(`const b=r.querySelector('#ag-step .ag-vs'); const tr=b.querySelector('.ag-vs-track'); return { range: b.querySelector('.ag-vs-range').value, vs: tr.style.getPropertyValue('--vs'),
      zero: tr.classList.contains('zero'), icon: b.querySelector('.ag-vs-ic').dataset.icon, num: b.querySelector('[data-vs="num"]').value, form: Math.round(r.host.actions.edit.form.volume * 100) }`);
    const same = (st, v, icon) => st.range === String(v) && st.vs === `${v}%` && st.num === String(v) && st.form === v && st.icon === icon && st.zero === (v === 0);

    let st = await state();
    check(`${tag}: der Regler beginnt beim Wert des Schritts (70 %): Regler, Füllung, Zahlfeld und Symbol "laut"`, same(st, 70, "volHigh"), J(st));
    const box = await s.ev(`const b=r.querySelector('#ag-step .ag-vs'); const tr=b.querySelector('.ag-vs-track').getBoundingClientRect(), fill=b.querySelector('.ag-vs-track > i').getBoundingClientRect(), rg=b.querySelector('.ag-vs-range'),
      n=b.querySelector('[data-vs="num"]').getBoundingClientRect(), d=r.getElementById('ag-step').getBoundingClientRect(), g=rg.getBoundingClientRect();
      const sw=r.querySelector('#ag-step .ag-toggle').getBoundingClientRect();
      return { h: Math.round(tr.height), sw: Math.round(sw.height), hit: Math.round(g.height), fill: fill.width / tr.width, right: n.left >= tr.right, mid: Math.abs((n.top + n.bottom) / 2 - (tr.top + tr.bottom) / 2), inside: n.right <= d.right + 1 && tr.left >= d.left - 1,
        covers: Math.abs(g.left - tr.left) < 1 && Math.abs(g.width - tr.width) < 1 && g.top <= tr.top && g.bottom >= tr.bottom, hidden: getComputedStyle(rg).opacity === '0', type: rg.type, nh: Math.round(n.height) }`);
    check(`${tag}: die Spur ist genau so hoch wie ein Schalter (22 px), zu 70 % gefüllt, das Zahlfeld steht rechts daneben auf gleicher Mitte, nichts läuft über`, box.h === box.sw && box.h === 22 && Math.abs(box.fill - 0.7) < 0.02 && box.right && box.mid < 1.5 && box.inside, J(box));
    check(`${tag}: über der Spur liegt ein echtes input[type=range] (unsichtbar), mit einer Trefferfläche von mindestens 40 px Höhe`, box.type === "range" && box.covers && box.hidden && box.hit >= 40, J(box));

    // Ziehen (hier: der Regler meldet einen neuen Wert): alles folgt, ohne Neuaufbau des Fensters
    await s.ev("const d=r.getElementById('ag-step'); d.__mark = d.querySelector('.ag-vs'); return 1");
    const setRange = (v) => s.ev(`const i=r.querySelector('#ag-step .ag-vs-range'); i.value=${J(String(v))}; i.dispatchEvent(new Event('input', { bubbles: true })); return 1`);
    for (const [v, icon] of [[50, "volMid"], [20, "volLow"], [0, "volOff"], [100, "volHigh"]]) {
      await setRange(v);
      st = await state();
      check(`${tag}: Regler auf ${v} %: Füllung, Zahlfeld, Symbol "${icon}" und Entwurf folgen`, same(st, v, icon), J(st));
    }
    check(`${tag}: dabei wird das Fenster nicht neu aufgebaut`, await s.ev("const d=r.getElementById('ag-step'); return d.__mark === d.querySelector('.ag-vs')"));
    await setRange(5);
    check(`${tag}: bei kleinen Werten bleibt die Füllung so breit wie das Symbol`, await s.ev("const b=r.querySelector('#ag-step .ag-vs'); const f=b.querySelector('.ag-vs-track > i').getBoundingClientRect(), i=b.querySelector('.ag-vs-ic').getBoundingClientRect(); return f.right >= i.right + 4"));

    // Zahlfeld: genauer Wert, begrenzt auf 0 bis 100; leer ändert nichts, beim Verlassen steht wieder der Wert da
    const type = async (text) => {
      await s.ev(`const n=r.querySelector('#ag-step [data-vs="num"]'); n.focus(); n.value=${J(text)}; n.dispatchEvent(new Event('input', { bubbles: true })); return 1`);
      return state();
    };
    st = await type("37");
    check(`${tag}: Zahlfeld "37": Regler, Füllung und Entwurf stehen auf 37 % (genauer Wert)`, same(st, 37, "volMid"), J(st));
    st = await type("250");
    check(`${tag}: Zahlfeld "250": begrenzt auf 100 % (das Feld bleibt beim Tippen, wie es ist)`, st.range === "100" && st.vs === "100%" && st.form === 100 && st.num === "250", J(st));
    await s.ev(`const n=r.querySelector('#ag-step [data-vs="num"]'); n.dispatchEvent(new Event('change', { bubbles: true })); return 1`);
    st = await state();
    check(`${tag}: beim Verlassen zeigt das Zahlfeld den geltenden Wert (100)`, same(st, 100, "volHigh"), J(st));
    await setRange(40);
    st = await type("");
    check(`${tag}: leeres Zahlfeld ändert nichts (40 % bleibt)`, st.range === "40" && st.form === 40 && st.vs === "40%", J(st));
    await s.ev(`const n=r.querySelector('#ag-step [data-vs="num"]'); n.dispatchEvent(new Event('change', { bubbles: true })); return 1`);
    st = await state();
    check(`${tag}: beim Verlassen steht wieder 40 im Feld`, same(st, 40, "volMid"), J(st));
    st = await type("-5");
    check(`${tag}: Zahlfeld "-5": begrenzt auf 0 % (stumm, graue Füllung)`, st.range === "0" && st.form === 0 && st.zero && st.icon === "volOff", J(st));

    // Tastatur am Regler: Pfeiltasten ändern den Wert
    await setRange(40);
    await s.ev("r.querySelector('#ag-step .ag-vs-range').focus(); return 1");
    await s.page.keyboard.press("ArrowRight");
    st = await state();
    check(`${tag}: Pfeil rechts am Regler: 41 %, alles folgt`, same(st, 41, "volMid"), J(st));

    // Übernehmen: der Schritt trägt den Wert
    await s.tap('#ag-step [data-wf="apply"]');
    await s.waitFor("return !r.getElementById('ag-step').open");
    const saved = await s.ev("return r.host.actions.steps('main')[0].volume");
    check(`${tag}: übernommen wird 0.41`, Math.abs(saved - 0.41) < 1e-9, J(saved));
    check(`${tag}: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
    await s.page.close();
  }
}
await browser.close();
done();
