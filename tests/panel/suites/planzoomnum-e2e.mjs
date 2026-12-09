// 1.184.0 (Wunsch des Nutzers 2026-12-08, Bildschirmfoto am Handy): der Zoom der Plan-Ansicht ist wie im Editor ein Zahlfeld, und das Feld ist in
// Ansicht und Editor etwas grösser (höher, breiter) als bis 1.183.x. Die Ansicht zeichnet nie neu, solange das Feld den Fokus hat.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();

for (const mobile of [false, true]) {
  for (const lang of ["de", "en"]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const s = await open(browser, mobile ? { mobile: true, lang, query: "&plan=sample" } : { lang, query: "&plan=sample", size: { width: 1400, height: 950 } });
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-stage .ag-pl-img')");
    const field = '.ag-pl-card [data-pv="zoom-value"]';
    const value = () => s.ev(`return r.querySelector(${JSON.stringify(field)}).value.trim()`);
    const stageW = () => s.ev("return r.querySelector('.ag-pl-card [data-pv-view] > .ag-pl-stage').getBoundingClientRect().width");

    check(`${tag}: gesperrt: kein Zahlfeld (Zoom gibt es nur bei offenem Schloss)`, await s.ev(`return !r.querySelector(${JSON.stringify(field)})`));
    await s.tap('.ag-pl-card [data-pv="lock"]');
    await s.waitFor(`return !!r.querySelector(${JSON.stringify(field)})`);
    check(`${tag}: entsperrt: Zahlfeld statt Text, zeigt 100`, (await value()) === "100");
    const box = await s.ev(`const i=r.querySelector(${JSON.stringify(field)}); const l=i.closest('label').getBoundingClientRect(); const b=r.querySelector('.ag-pl-card [data-pv=zoom-in]').getBoundingClientRect(); return {h:l.height, w:i.getBoundingClientRect().width, bh:b.height, fs:parseFloat(getComputedStyle(i).fontSize), inputmode:i.inputMode}`);
    check(`${tag}: das Feld ist so hoch wie die Zoom-Knöpfe (34 px), breit genug für vier Ziffern, am Handy 16 px Schrift (kein Zoomen der Seite durch iOS)`, box.h >= 33.5 && Math.abs(box.h - box.bh) <= 0.5 && box.w >= 41 && box.inputmode === "numeric" && (!mobile || box.fs >= 16), JSON.stringify(box));

    const w0 = await stageW();
    const type = async (text) => {
      await s.tap(field);
      await s.waitFor(`const i=r.querySelector(${JSON.stringify(field)}); return i.matches(':focus') && i.selectionEnd - i.selectionStart === i.value.length`);
      await s.page.keyboard.type(text);
      await s.page.keyboard.press("Enter");
    };
    await type("150");
    check(`${tag}: 150 eingetippt: der Plan ist 1,5-mal so gross, das Feld zeigt 150 und hat den Fokus abgegeben`, Math.abs((await stageW()) / w0 - 1.5) < 0.02 && (await value()) === "150" && (await s.ev(`return !r.querySelector(${JSON.stringify(field)}).matches(':focus')`)), `${(await stageW()) / w0} ${await value()}`);
    await type("abc");
    check(`${tag}: keine Zahl: der Zoom bleibt, das Feld zeigt wieder 150`, (await value()) === "150" && Math.abs((await stageW()) / w0 - 1.5) < 0.02);
    await type("99999");
    check(`${tag}: zu grosse Zahl: begrenzt auf 800`, (await value()) === "800", await value());
    await type("1");
    check(`${tag}: zu kleine Zahl: begrenzt auf 50`, (await value()) === "50", await value());
    await s.tap('.ag-pl-card [data-pv="zoom-fit"]');
    check(`${tag}: Einpassen: wieder 100`, (await value()) === "100", await value());

    // Beim Tippen zeichnet die Ansicht nie neu: ein neuer Zustand eines Sensors lässt Fokus und halbe Eingabe stehen
    await s.tap(field);
    await s.page.keyboard.type("2");
    await s.sim("window.__setState('binary_sensor.bewegung_wohnzimmer', 'on')");
    await s.page.waitForTimeout(700);
    check(`${tag}: während des Tippens bleiben Fokus und Eingabe, auch wenn sich ein Sensor ändert`, await s.ev(`const i=r.querySelector(${JSON.stringify(field)}); return i && i.matches(':focus') && i.value === '2'`), await value());
    await s.page.keyboard.press("Enter");

    // Sicherer Fokus (1.186.0): auf dem iPhone bleibt ein Feld nach einem Tipp anderswo oft fokussiert. Ein Tipp auf den Plan und das Schliessen des Schlosses
    // lösen den Fokus selbst; nie bleibt das Neuzeichnen hängen (bis 1.185.1 konnte ein hängender Fokus es für immer aufhalten)
    await s.tap(field);
    await s.waitFor(`return r.querySelector(${JSON.stringify(field)}).matches(':focus')`);
    await s.ev("r.querySelector('.ag-pl-card [data-pv-view]').dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, composed: true, pointerType: 'touch'})); return true");
    check(`${tag}: ein Tipp auf den Plan löst den Fokus des Zahlfelds`, await s.ev(`return !r.querySelector(${JSON.stringify(field)}).matches(':focus') && !r.host.plan.typingZoom()`));
    await s.tap(field);
    await s.waitFor(`return r.querySelector(${JSON.stringify(field)}).matches(':focus')`);
    await s.ev("r.querySelector('.ag-pl-card [data-pv=lock]').click(); return true");
    await s.page.waitForTimeout(300);
    check(`${tag}: Schloss schliessen mit fokussiertem Feld: das Schloss ist zu, die Ansicht neu gezeichnet (kein Zahlfeld mehr)`, await s.ev(`return !r.host.plan.unlocked && !r.querySelector(${JSON.stringify(field)}) && !r.host.plan.typingZoom()`));
    await s.tap('.ag-pl-card [data-pv="lock"]');
    await s.waitFor(`return !!r.querySelector(${JSON.stringify(field)})`);

    // 1.189.2 (Meldung des Nutzers 2026-12-09): eine getippte Zahl gilt erst beim Verlassen des Feldes. Solange die Tastatur offen war, blieb "Speichern"
    // gesperrt und ein Tipp darauf ohne Wirkung; danach schloss man das Schloss und bekam den alten Ausschnitt zurück. Jetzt ist "Speichern" beim Tippen
    // frei und übernimmt die getippte Zahl, auch wenn das Feld den Fokus behält (am iPhone geben Knöpfe ihn nicht ab: Klick ohne Zeiger nachgestellt).
    const keep = '.ag-pl-card [data-pv="view-keep"]';
    for (const how of ["tap", "click"]) {
      await s.ev(`r.host._savePref("planview", ""); r.host.plan.views = {}; r.host._renderList(); return 1`);
      await s.waitFor(`return !!r.querySelector(${JSON.stringify(field)})`);
      await s.tap(field);
      await s.page.keyboard.type(how === "tap" ? "70" : "130");
      const want = how === "tap" ? 0.7 : 1.3;
      check(`${tag} (${how}): Zahl getippt, Feld hat den Fokus: "Speichern" ist frei`, await s.ev(`return r.querySelector(${JSON.stringify(field)}).matches(':focus') && !r.querySelector(${JSON.stringify(keep)}).disabled`));
      if (how === "tap") await s.tap(keep);
      else await s.ev(`r.querySelector(${JSON.stringify(keep)}).click(); return 1`);
      await s.page.waitForTimeout(300);
      const res = await s.ev(`const p=r.host.plan; const sv=JSON.parse(r.host._loadPref("planview","") || "{}")[p.current().id]; return {unl:p.unlocked, z:p.viewOf(p.current()).z, saved: sv && sv.z, w: r.querySelector('.ag-pl-card [data-pv-view] > .ag-pl-stage').style.width}`);
      check(`${tag} (${how}): "Speichern" übernimmt die getippte Zahl, merkt sie und schliesst das Schloss; gesperrt gilt dieselbe Ansicht`, !res.unl && Math.abs(res.z - want) < 0.001 && Math.abs(res.saved - want) < 0.001 && Math.abs(parseFloat(res.w) - want * 100) < 0.01, JSON.stringify(res));
      await s.tap('.ag-pl-card [data-pv="lock"]');
      await s.waitFor(`return !!r.querySelector(${JSON.stringify(field)})`);
    }
    await s.ev(`r.host._savePref("planview", ""); r.host.plan.views = {}; r.host._renderList(); return 1`);
    await s.tap(field);
    await s.page.keyboard.type("100");
    check(`${tag}: getippt wird der Stand von jetzt (100): "Speichern" bleibt gesperrt`, await s.ev(`return r.querySelector(${JSON.stringify(keep)}).disabled`));
    await s.page.keyboard.press("Enter");

    // Editor: das Feld ist ebenso gross
    await s.tap('.ag-pl-card [data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit [data-pe=\"zoom-value\"]')");
    const ed = await s.ev("const i=r.querySelector('#ag-planedit [data-pe=\"zoom-value\"]'); const l=i.closest('label').getBoundingClientRect(); return {h:l.height, w:i.getBoundingClientRect().width, fs:parseFloat(getComputedStyle(i).fontSize)}");
    check(`${tag}: Editor: das Feld ist 36 px hoch (am Handy wie in der Ansicht 34 px, seit 1.185.0) und breit genug, am Handy 16 px Schrift`, ed.h >= (mobile ? 33.5 : 35.5) && ed.w >= 41 && (!mobile || ed.fs >= 16), JSON.stringify(ed));
    check(`${tag}: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
