// 0.14.0: Sensoren für die Konfiguration über "+" auswählen und wieder entfernen. Je Sprache, Desktop und Handy.
import { check, done, launch, open, outDir } from "../lib.mjs";

const T = { de: { saved: "Gespeichert" }, en: { saved: "Saved" } };
const ent = (id) => `[data-sen="detail"][data-ent="${id}"]`;

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const t = T[lang];
    const s = await open(browser, { mobile, lang, tab: "config", query: "&sensors=few" });
    await s.tap('[data-sub="sensors"]');
    const zoned = await s.sim("const x=window.__systems[0]; return [...new Set([...Object.values(x.zones).flat(), ...Object.keys(x.sensor_options)])]");
    check(`${tag}: nur Sensoren aus Zonen in der Liste`, await s.waitFor(`return r.querySelectorAll('[data-sen="detail"]').length === ${zoned.length}`), String(zoned.length));
    check(`${tag}: Bewegung Garage (nicht gewählt) fehlt`, await s.ev(`return !r.querySelector('${ent("binary_sensor.bewegung_garage")}')`));
    // Knöpfe je Zeile (seit 1.66.1, Wunsch des Nutzers 2026-11-19): rund wie überall; Stift zum Bearbeiten statt Pfeil; Papierkorb nur am Computer
    const acts = await s.ev("const tds=[...r.querySelectorAll('tr[data-row] td.ag-acts')]; return { rows: tds.length, pens: tds.filter((td) => { const b=td.querySelector('.ag-wf-btns [data-sen=\"detail\"]'); return b && Math.round(b.getBoundingClientRect().width) === 44 && getComputedStyle(b).borderTopStyle === 'solid'; }).length, trash: tds.filter((td) => td.querySelector('[data-sen=\"remove\"]')).length, arrows: r.querySelectorAll('tr[data-row] .ag-cbtn').length }");
    check(`${tag}: je Zeile ein runder Stift (44 px), kein Pfeil; Papierkorb ${mobile ? "nicht auf dem Handy" : "rund daneben"}`, acts.rows > 0 && acts.pens === acts.rows && acts.arrows === 0 && acts.trash === (mobile ? 0 : acts.rows), JSON.stringify(acts));
    check(`${tag}: Knopf Hinzufügen`, await s.ev("return !!r.querySelector('.ag-tools [data-sen=\"add\"]')"));

    await s.tap('.ag-tools [data-sen="add"]');
    check(`${tag}: Fenster mit allen erkannten, noch nicht gewählten`, await s.waitFor("const d=r.getElementById('ag-pick'); return d.open && !!d.querySelector('[data-sen=\"pick-toggle\"][data-ent=\"binary_sensor.bewegung_garage\"]') && !!d.querySelector('[data-sen=\"pick-toggle\"][data-ent=\"binary_sensor.wasser_keller\"]')"));
    check(`${tag}: schon gewählte nicht angeboten`, await s.ev(`return !r.querySelector('#ag-pick [data-ent="${zoned[0]}"]')`));
    check(`${tag}: Hinzufügen gesperrt ohne Auswahl`, await s.ev("return r.querySelector('#ag-pick [data-sen=\"pick-add\"]').disabled"));
    // Pillen nur für vorhandene Arten (seit 1.72.0); Wasser mit eigener Pille (Wunsch des Nutzers 2026-11-20, 14:45), "Weitere" fehlt hier (nichts dafür)
    const pickPills = await s.ev("return [...r.querySelectorAll('#ag-pick [data-sen=\"pick-filter\"]')].map((b) => b.dataset.filter).join()");
    // Schlösser (1.149.0) sind immer wählbar und haben eine eigene Pille
    check(`${tag}: Filterpillen nur für vorhandene Arten: Alle, Türen & Fenster, Bewegung, Wasser, Schlösser`, pickPills === 'all,openings,motion,water,locks', pickPills);
    await s.tap('#ag-pick [data-sen="pick-filter"][data-filter="water"]');
    check(`${tag}: Filter Wasser zeigt nur den Wassermelder`, await s.waitFor("const l=[...r.querySelectorAll('#ag-pick [data-sen=\"pick-toggle\"]')]; return l.length === 1 && l[0].dataset.ent === 'binary_sensor.wasser_keller'"));
    await s.tap('#ag-pick [data-sen="pick-filter"][data-filter="motion"]');
    check(`${tag}: Filter Bewegung zeigt nur Bewegungsmelder`, await s.waitFor("const l=[...r.querySelectorAll('#ag-pick [data-sen=\"pick-toggle\"]')]; return l.length === 1 && l[0].dataset.ent === 'binary_sensor.bewegung_garage'"));
    await s.tap('#ag-pick [data-sen="pick-filter"][data-filter="all"]');
    check(`${tag}: Suchfeld hoch genug`, await s.ev("return r.querySelector('#ag-pick .list-search').getBoundingClientRect().height >= 44"));
    await s.tap('#ag-pick [data-sen="pick-q"]');
    await s.page.keyboard.type("wasser");
    check(`${tag}: Suche filtert, Fokus bleibt`, await s.waitFor("const l=r.querySelectorAll('#ag-pick [data-sen=\"pick-toggle\"]'); return l.length === 1 && l[0].dataset.ent === 'binary_sensor.wasser_keller' && r.activeElement === r.querySelector('#ag-pick [data-sen=\"pick-q\"]')"));
    await s.tap('#ag-pick [data-sen="pick-toggle"][data-ent="binary_sensor.wasser_keller"]');
    await s.tap('#ag-pick [data-sen="pick-clear"]');
    check(`${tag}: X leert, Auswahl bleibt`, await s.waitFor("const d=r.getElementById('ag-pick'); return d.querySelector('[data-sen=\"pick-q\"]').value === '' && d.querySelectorAll('[data-sen=\"pick-toggle\"]').length > 1 && d.querySelector('[data-ent=\"binary_sensor.wasser_keller\"]').getAttribute('aria-checked') === 'true'"));
    await s.tap('#ag-pick [data-sen="pick-toggle"][data-ent="binary_sensor.bewegung_garage"]');
    check(`${tag}: Zähler im Knopf`, await s.ev("const b=r.querySelector('#ag-pick [data-sen=\"pick-add\"]'); return !b.disabled && b.textContent.includes('2')"));
    await s.page.screenshot({ path: `${outDir}pick-${lang}-${mobile ? "mobile" : "desktop"}.png` });
    await s.tap('#ag-pick [data-sen="pick-add"]');
    check(`${tag}: beide in der Liste`, await s.waitFor(`return !r.getElementById('ag-pick').open && r.querySelectorAll('[data-sen="detail"]').length === ${zoned.length + 2} && !!r.querySelector('${ent("binary_sensor.wasser_keller")}')`));
    check(`${tag}: Entwurf mit Änderungen`, await s.ev("return !r.querySelector('[data-sen=\"save\"]').disabled"));

    // Entfernen: Fenster Bad (in Zonen) verschwindet samt Zonen
    // Handy: der Papierkorb steht im Blatt des Sensors (die Tabelle ist kompakt)
    // Seit 1.160.1 (Wunsch des Nutzers 2026-12-06) mit der einheitlichen Rückfrage, aber "Entfernen", nie "Löschen" (der Sensor bleibt in Home Assistant);
    // im Blatt steht der Knopf linksbündig und nur so breit wie sein Text
    const removeBtn = mobile ? '#ag-sheet [data-sen="remove"][data-ent="binary_sensor.fenster_bad"]' : '[data-sen="remove"][data-ent="binary_sensor.fenster_bad"]';
    if (mobile) {
      await s.tap('[data-sen="detail"][data-ent="binary_sensor.fenster_bad"]');
      await s.waitFor("return r.getElementById('ag-sheet').open");
      const btn = await s.ev("const b=r.querySelector('#ag-sheet [data-sen=\"remove\"]'); const body=b.parentElement.getBoundingClientRect(); const q=b.getBoundingClientRect(); return { left: Math.round(q.left - body.left), w: Math.round(q.width), body: Math.round(body.width), lines: Math.round(q.height) }");
      check(`${tag}: Knopf "${lang === "de" ? "Aus der Liste entfernen" : "Remove from list"}" linksbündig, nicht über die ganze Breite, einzeilig`, btn.left <= 20 && btn.w < btn.body - 60 && btn.lines <= 48, JSON.stringify(btn));
    }
    await s.tap(removeBtn);
    const ask = await s.waitFor(`const d=r.getElementById('ag-confirm'); const ok=d.querySelector('[data-c="yes"]').innerText.trim(); return d.open && d.classList.contains('ag-cfdlg') && !!d.querySelector('.ag-cf-ic.danger') && d.innerText.includes(${JSON.stringify(lang === "de" ? "Sensor entfernen?" : "Remove sensor?")}) && ok === ${JSON.stringify(lang === "de" ? "Entfernen" : "Remove")} && !/L\u00f6schen|Delete/.test(d.innerText)`);
    check(`${tag}: Entfernen fragt nach ("${lang === "de" ? "Sensor entfernen?" : "Remove sensor?"}", roter Knopf "${lang === "de" ? "Entfernen" : "Remove"}", nirgends "${lang === "de" ? "Löschen" : "Delete"}")`, ask);
    await s.tap('#ag-confirm [data-c="no"]');
    check(`${tag}: Abbrechen lässt den Sensor in der Liste`, await s.waitFor(`return !r.getElementById('ag-confirm').open && !!r.querySelector('${ent("binary_sensor.fenster_bad")}') && r.querySelectorAll('[data-sen="detail"]').length === ${zoned.length + 2}`));
    await s.tap(removeBtn);
    await s.waitFor("return r.getElementById('ag-confirm').open");
    await s.tap('#ag-confirm [data-c="yes"]');
    check(`${tag}: entfernt`, await s.waitFor(`return !r.querySelector('${ent("binary_sensor.fenster_bad")}') && r.querySelectorAll('[data-sen="detail"]').length === ${zoned.length + 1}`));
    await s.sim("window.__reloadMs = 1600");
    await s.tap('[data-sen="save"]');
    // HA lädt die Anlage neu: sie fehlt kurz. Das Panel zeigt die Ladeanzeige über den gedimmten Daten und vergisst die Anlage nicht
    check(`${tag}: Ladeanzeige beim Neuladen`, await s.waitFor("return !!r.querySelector('.ag-root.ag-ldwrap .ag-ld') && r.querySelectorAll('.ag-ld s').length === 3", 2000));
    let forgot = false;
    for (let i = 0; i < 10; i += 1) {
      if (await s.ev("return !!r.querySelector('.ag-empty h2')")) forgot = true;
      await s.page.waitForTimeout(160);
    }
    check(`${tag}: Anlage wird beim Neuladen nicht vergessen`, !forgot);
    check(`${tag}: Ladeanzeige verschwindet nach dem Neuladen`, await s.waitFor("return !r.querySelector('.ag-ld') && !r.querySelector('.ag-root.ag-ldwrap')", 8000));
    check(`${tag}: gespeichert`, await s.waitFor(`return r.querySelector('.ag-foot').innerText.includes('${t.saved}')`));
    const msg = await s.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/save_zones').at(-1)");
    const all = Object.values(msg?.zones || {}).flat();
    check(`${tag}: gewählte Sensoren gesendet`, msg?.sensors?.includes("binary_sensor.wasser_keller") && msg.sensors.includes("binary_sensor.bewegung_garage") && !msg.sensors.includes("binary_sensor.fenster_bad"), JSON.stringify(msg?.sensors));
    check(`${tag}: entfernter Sensor aus den Zonen`, !all.includes("binary_sensor.fenster_bad") && all.includes("binary_sensor.haustuer"), JSON.stringify(msg?.zones));
    check(`${tag}: Liste bleibt nach dem Speichern`, await s.waitFor(`return !!r.querySelector('${ent("binary_sensor.bewegung_garage")}') && !r.querySelector('${ent("binary_sensor.fenster_bad")}')`));
    // Entfernter Sensor wieder wählbar
    await s.tap('.ag-tools [data-sen="add"]');
    check(`${tag}: entfernter Sensor wieder im Fenster`, await s.waitFor("return !!r.querySelector('#ag-pick [data-ent=\"binary_sensor.fenster_bad\"]')"));
    await s.tap('#ag-pick [data-sen="pick-close"]');
    check(`${tag}: kein Überlauf`, await s.ev("return document.documentElement.scrollWidth <= window.innerWidth"));
    check(`${tag}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
// Review 2026-12-14 (PVIEW-16): tippt man schon, während die Kandidaten noch unterwegs sind, behält das Suchfeld beim Eintreffen Fokus, Text und
// Schreibmarke (bis 2.17.4 ersetzte das neue Fenster-HTML das Feld)
for (const mobile of [false, true]) {
  const s = await open(browser, { mobile, lang: "de", tab: "config", query: "&sensors=few" });
  await s.tap('[data-sub="sensors"]');
  await s.waitFor("return !!r.querySelector('.ag-tools [data-sen=\"add\"]')");
  await s.sim("window.__delay = { 'alarmageddon/sensor_candidates': 1200 }; return 1");
  await s.tap('.ag-tools [data-sen="add"]');
  await s.waitFor("return r.getElementById('ag-pick').open");
  await s.ev("r.querySelector('#ag-pick [data-sen=\"pick-q\"]').focus(); return 1");
  await s.page.keyboard.type("fen");
  check(`Suche beim Laden/${mobile ? "Handy" : "Computer"}: die Kandidaten sind noch unterwegs`, await s.ev("return !r.host._candidates || r.host.sensors.pick?.loading === true"));
  await s.waitFor("return r.host.sensors.pick && r.host.sensors.pick.loading === false", 5000);
  await s.page.waitForTimeout(200);
  const f = await s.ev("const i=r.querySelector('#ag-pick [data-sen=\"pick-q\"]'); return { focus: r.activeElement === i, value: i.value, caret: i.selectionStart, rows: r.querySelectorAll('#ag-pick [data-sen=\"pick-toggle\"]').length, all: [...r.querySelectorAll('#ag-pick [data-sen=\"pick-toggle\"]')].every((b) => /fen/i.test(b.innerText)) }");
  check(`Suche beim Laden/${mobile ? "Handy" : "Computer"}: Fokus, Text und Schreibmarke bleiben, die Liste ist gefiltert`, f.focus && f.value === "fen" && f.caret === 3 && f.rows > 0 && f.all, JSON.stringify(f));
  await s.page.keyboard.type("ster");
  check(`Suche beim Laden/${mobile ? "Handy" : "Computer"}: weiter tippen geht ins selbe Feld`, await s.ev("return r.querySelector('#ag-pick [data-sen=\"pick-q\"]').value === 'fenster'"));
  check(`Suche beim Laden/${mobile ? "Handy" : "Computer"}: keine Fehler`, s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}
await browser.close();
done();
