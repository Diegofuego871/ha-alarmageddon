// 1.1.0: Eigene Eingangsverzögerung pro Sensor im Seitenblatt. Je Sprache, Desktop und Handy.
import { check, done, launch, open, outDir } from "../lib.mjs";

const DOOR = "binary_sensor.haustuer";
const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const s = await open(browser, { mobile, lang, tab: "config" });
    const sheet = mobile ? "#ag-sheet" : ".ag-side";
    const delaySel = `${sheet} [data-sen="delay"]`;
    const saved = lang === "de" ? "Gespeichert" : "Saved";

    await s.tap(`[data-sen="detail"][data-ent="${DOOR}"]`);
    check(`${tag}: Eingangssensor zeigt das Feld`, await s.waitFor(`return !!r.querySelector('${delaySel}')`));
    check(`${tag}: ohne eigenen Wert der Wert der Anlage (30 s) mit Herkunft`, await s.ev(`const i=r.querySelector('${delaySel}'); return i.value === '30' && /30 s/.test(i.closest('.ag-orow').innerText) && !i.closest('.ag-orow').querySelector('button.ag-origin')`));
    // Kein Eingangssensor: kein Feld
    await s.tap(`${sheet} [data-sen="entry"]`);
    check(`${tag}: ohne Eingangsverzögerung kein Feld`, await s.ev(`return !r.querySelector('${delaySel}')`));
    await s.tap(`${sheet} [data-sen="entry"]`);

    const input = await s.el(delaySel);
    await input.fill("5");
    check(`${tag}: Eingabe behält den Fokus (Blatt nicht neu aufgebaut)`, await s.ev(`return r.activeElement === r.querySelector('${delaySel}')`));
    check(`${tag}: Änderung gezählt`, await s.waitFor(`return !r.querySelector('[data-sen="save"]').disabled`));
    await input.dispatchEvent("change");
    check(`${tag}: Herkunft "Eigener Wert" mit Zurücksetzen`, await s.waitFor(`return !!r.querySelector('${sheet} button.ag-origin.own[data-sen="delay-reset"]') && r.querySelector('${delaySel}').value === '5'`));
    await (await s.el(delaySel)).fill("99999");
    check(`${tag}: ungültiger Wert markiert`, await s.ev(`return r.querySelector('${delaySel}').closest('.ag-num').classList.contains('bad')`));
    await (await s.el(delaySel)).dispatchEvent("change");
    check(`${tag}: ungültiger Wert springt auf den letzten gültigen zurück`, await s.waitFor(`return r.querySelector('${delaySel}').value === '5'`));
    if (mobile) await s.tap('#ag-sheet .ag-dlg-btns [data-sen="close-detail"]');
    await s.tap('[data-sen="save"]');
    check(`${tag}: gespeichert`, await s.waitFor(`return r.querySelector('.ag-foot').innerText.includes('${saved}')`));
    const call = await s.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/save_zones').at(-1)");
    check(`${tag}: entry_delay gesendet`, call?.sensor_options?.[DOOR]?.entry_delay === 5, JSON.stringify(call?.sensor_options));

    // Zurücksetzen
    if (mobile) await s.tap(`[data-sen="detail"][data-ent="${DOOR}"]`); // auf dem Desktop bleibt das Blatt nach dem Speichern offen
    await s.waitFor(`return !!r.querySelector('${sheet} [data-sen="delay-reset"]')`);
    await s.tap(`${sheet} [data-sen="delay-reset"]`);
    check(`${tag}: zurück zum Wert der Anlage`, await s.waitFor(`return r.querySelector('${delaySel}').value === '30' && !r.querySelector('${sheet} [data-sen="delay-reset"]')`));
    if (mobile) await s.tap('#ag-sheet .ag-dlg-btns [data-sen="close-detail"]');
    await s.tap('[data-sen="save"]');
    await s.waitFor(`return r.querySelector('.ag-foot').innerText.includes('${saved}')`);
    const after = await s.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/save_zones').at(-1)");
    check(`${tag}: nach dem Zurücksetzen kein eigener Wert gesendet`, after?.sensor_options?.[DOOR]?.entry_delay === undefined, JSON.stringify(after?.sensor_options));

    // Je Modus: Reiter wählen, eigener Wert nur für diesen Modus
    await s.tap('[data-sen="permode"]');
    if (mobile) await s.tap(`[data-sen="detail"][data-ent="${DOOR}"]`);
    await s.waitFor(`return !!r.querySelector('${delaySel}')`);
    const mi = await s.el(delaySel);
    await mi.fill("12");
    await mi.dispatchEvent("change");
    check(`${tag}: Herkunft "Eigener Wert für <Modus>"`, await s.waitFor(`const b=r.querySelector('${sheet} [data-sen="delay-reset"][data-mode]'); return !!b && b.dataset.mode === '${"home"}'`) || await s.ev(`return !!r.querySelector('${sheet} [data-sen="delay-reset"][data-mode]')`));
    if (mobile) await s.tap('#ag-sheet .ag-dlg-btns [data-sen="close-detail"]');
    await s.tap('[data-sen="save"]');
    await s.waitFor(`return r.querySelector('.ag-foot').innerText.includes('${saved}')`);
    const pm = await s.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/save_zones').at(-1)");
    const modes = Object.keys(pm?.sensor_modes || {});
    check(`${tag}: Wert steht nur im Modus-Bereich`, modes.length === 1 && pm.sensor_modes[modes[0]][DOOR]?.entry_delay === 12 && pm.sensor_options?.[DOOR]?.entry_delay === undefined, JSON.stringify(pm));

    // Schalter "Eingangsverzögerung" je Modus (2.47.1, Issue 5): im Reiter "Anwesend" aus, in "Abwesend" bleibt er an, auch nach dem Speichern
    const entrySel = `${sheet} [data-sen="entry"]`;
    const on = () => s.ev(`return r.querySelector('${entrySel}').getAttribute('aria-checked')`);
    const openSheet = async () => { if (mobile) await s.tap(`[data-sen="detail"][data-ent="${DOOR}"]`); await s.waitFor(`return !!r.querySelector('${entrySel}')`); };
    const closeSheet = async () => { if (mobile) await s.tap('#ag-sheet .ag-dlg-btns [data-sen="close-detail"]'); };
    const tabTo = async (m) => { await closeSheet(); await s.tap(`[data-sen="mt:${m}"]`); await openSheet(); };
    await openSheet();
    await tabTo("home");
    const origin = () => s.ev(`const o = r.querySelector('${entrySel}').closest('.ag-orow').querySelector('.ag-origin'); return o ? [o.tagName, o.innerText.trim()] : null`);
    check(`${tag}: Schalter in "Anwesend" an, Herkunft "Grundwert"`, (await on()) === "true" && (await origin())?.[0] === "SPAN", JSON.stringify(await origin()));
    await s.tap(entrySel);
    check(`${tag}: in "Anwesend" aus, eigener Wert mit Zurücksetzen, kein Feld der Zeit`, (await on()) === "false" && (await origin())?.[0] === "BUTTON" && await s.ev(`return !r.querySelector('${delaySel}')`), JSON.stringify(await origin()));
    await tabTo("away");
    check(`${tag}: in "Abwesend" weiter an`, (await on()) === "true" && (await origin())?.[0] === "SPAN");
    await closeSheet();
    await s.tap('[data-sen="save"]');
    await s.waitFor(`return r.querySelector('.ag-foot').innerText.includes('${saved}')`);
    const sw = await s.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/save_zones').at(-1)");
    check(`${tag}: nur der Modus gespeichert, der Wert für alle bleibt`, sw.sensor_modes.home?.[DOOR]?.entry === false && sw.sensor_modes.away?.[DOOR]?.entry === undefined && sw.entry_sensors.includes(DOOR), JSON.stringify(sw.sensor_modes));
    await s.page.waitForTimeout(1500); // Anlage lädt neu
    await openSheet();
    await tabTo("home");
    check(`${tag}: nach dem Neuladen in "Anwesend" aus`, (await on()) === "false");
    await tabTo("away");
    check(`${tag}: nach dem Neuladen in "Abwesend" an`, (await on()) === "true");
    if (!mobile) {
      const cell = (m) => s.ev(`r.querySelector('[data-sen="mt:${m}"]').click(); const t = r.querySelector('tr[data-row="${DOOR}"] [data-sen="entry"]'); return [t.getAttribute('aria-checked'), t.disabled]`);
      check(`${tag}: Spalte der Tabelle folgt dem Reiter, in "Immer aktiv" gesperrt`, JSON.stringify([await cell("home"), await cell("away"), await cell("always")]) === '[["false",false],["true",false],["false",true]]');
      await s.ev(`r.querySelector('[data-sen="mt:home"]').click(); return 1`);
    } else await tabTo("home");
    await s.tap(`${sheet} [data-sen="reset-mopt"][data-key="entry"]`);
    check(`${tag}: zurück zum Grundwert: wieder an`, (await on()) === "true" && (await origin())?.[0] === "SPAN");
    await s.tap(entrySel);
    await s.page.screenshot({ path: `${outDir}entrymode-${lang}-${mobile ? "mobile" : "desktop"}.png` });
    await closeSheet();
    check(`${tag}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
