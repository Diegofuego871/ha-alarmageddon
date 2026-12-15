// Übersicht (Variante A): Karten je Anlage, Modus umschalten, Code, offene Sensoren, Alarm-Band, Ereignisse.
// Je Sprache auf Desktop und Handy, mit echten Klicks bzw. Taps.
import { check, done, launch, open, outDir } from "../lib.mjs";

const T = {
  de: { armedAway: "Abwesend scharf", disarmed: "Deaktiviert", away: "Abwesend", off: "Aus", readyFor: "Bereit für", battery: "1 Batterie schwach",
    garageOpen: "Garagentor ist offen", events: "Letzte Ereignisse", openErr: "Scharfschalten nicht möglich, offen: Garagentor.", wrongCode: "Falscher Code.", alarm: "Alarm: Haus", disarm: "Deaktivieren", armedHome: "Anwesend scharf" },
  en: { armedAway: "Armed away", disarmed: "Disarmed", away: "Away", off: "Off", readyFor: "Ready for", battery: "1 low battery",
    garageOpen: "Garagentor is open", events: "Recent events", openErr: "Cannot arm, open: Garagentor.", wrongCode: "Wrong code.", alarm: "Alarm: Haus", disarm: "Disarm", armedHome: "Armed home" },
};

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const t = T[lang];
    const s = await open(browser, { mobile, lang });
    const text = () => s.ev("return r.querySelector('.ag-view').innerText");
    const card = (id) => s.ev(`return r.querySelector('[data-system="${id}"]').innerText`, id);

    const haus = await card("e_haus");
    check(`${tag}: Haus zeigt Zustand`, haus.includes(t.armedAway), haus);
    const tile = await s.ev("return r.querySelector('.ag-status').innerText");
    check(`${tag}: Warnkachel Batterie`, tile.includes(t.battery), tile);
    const garage = await card("e_garage");
    check(`${tag}: Garage zeigt offenen Sensor`, garage.includes(t.disarmed) && garage.includes(t.readyFor) && garage.includes(t.garageOpen), garage);
    check(`${tag}: Garage nicht bereit`, await s.ev(`return r.querySelectorAll('[data-system="e_garage"] .ag-rchip.no').length === 2`));
    check(`${tag}: Ereignisse nur im Protokoll`, !(await text()).toLowerCase().includes(t.events.toLowerCase()));
    const nightOnlyHaus = await s.ev(`return [r.querySelectorAll('[data-system="e_haus"] [data-mode]').length, r.querySelectorAll('[data-system="e_garage"] [data-mode]').length]`);
    check(`${tag}: Nacht nur bei Haus`, nightOnlyHaus[0] === 4 && nightOnlyHaus[1] === 3, JSON.stringify(nightOnlyHaus));

    // Kapsel unter dem gewählten Modus (Design-Regel)
    const pill = await s.ev(`const seg=r.querySelector('[data-system="e_haus"] .ag-seg'); const p=seg.querySelector('.ag-pill').getBoundingClientRect(); const b=seg.querySelector('button.on').getBoundingClientRect(); return Math.abs(p.left-b.left) < 2 && Math.abs(p.width-b.width) < 2`);
    check(`${tag}: Kapsel unter gewähltem Modus`, pill);

    // "seit": die Zeit der Anlage (state_since), nicht last_changed von HA, das bei jedem Neustart von HA springt
    await s.page.evaluate(() => window.__setState("alarm_control_panel.haus", "disarmed", { state_since: new Date("2026-01-01T03:07:00").toISOString() }));
    check(`${tag}: "seit" zeigt state_since der Anlage`, await s.waitFor(`const x=r.querySelector('[data-system="e_haus"] .ag-sys-sub')?.textContent || ""; return /\\b1\\b|Jan/.test(x)`), await s.ev(`return r.querySelector('[data-system="e_haus"] .ag-sys-sub')?.textContent`));
    await s.page.evaluate(() => window.__setState("alarm_control_panel.haus", "armed_away", { arm_mode: "away", state_since: null }));

    // Scharfschalten mit offenem Sensor: verständlicher Fehler, Zustand bleibt
    await s.tap('[data-system="e_garage"] [data-mode="away"]');
    const toast = await s.waitFor(`return r.querySelector('.ag-toast')?.textContent === ${JSON.stringify(t.openErr)}`);
    check(`${tag}: Fehler bei offenem Sensor`, toast, await s.ev("return r.querySelector('.ag-toast')?.textContent"));
    check(`${tag}: Kapsel zurück auf Aus`, await s.waitFor(`return r.querySelector('[data-system="e_garage"] button.on')?.dataset.mode === "off"`));

    // Tor zu: jetzt klappt es ohne Code
    await s.sim(`window.__setState("binary_sensor.garagentor", "off")`);
    check(`${tag}: Garage jetzt bereit`, await s.waitFor(`return r.querySelectorAll('[data-system="e_garage"] .ag-rchip.ok').length === 2`));
    // Schalten: Kapsel sofort, danach Ladeanzeige über verschwommenem Bild, nichts antippbar, am Ende wieder frei
    await s.sim("window.__wsDelay = 700");
    await s.tap('[data-system="e_garage"] [data-mode="home"]');
    check(`${tag}: Kapsel wechselt sofort, Ladeanzeige über verschwommenem Bild`, await s.waitFor(`const root=r.querySelector('.ag-root'); return root.classList.contains('ag-ldwrap') && root.classList.contains('ag-ldblur') && !!root.querySelector(':scope > .ag-ld') && r.querySelector('[data-system="e_garage"] button.on')?.dataset.mode === "home" && getComputedStyle(r.querySelector('.ag-content')).pointerEvents === 'none' && getComputedStyle(r.querySelector('.ag-content')).filter.includes('blur')`, 600));
    check(`${tag}: danach wieder frei`, await s.waitFor(`const root=r.querySelector('.ag-root'); return !root.classList.contains('ag-ldwrap') && !root.classList.contains('ag-ldblur') && !root.querySelector(':scope > .ag-ld')`, 4000));
    await s.sim("window.__wsDelay = 0");
    check(`${tag}: Garage scharf`, await s.waitFor(`return r.querySelector('[data-system="e_garage"]').innerText.includes(${JSON.stringify(t.armedHome)})`));

    // Haus deaktivieren: braucht Code, Dialog erst nach dem Versuch ohne Code
    await s.tap('[data-system="e_haus"] [data-mode="off"]');
    check(`${tag}: Code-Dialog`, await s.waitFor(`return r.getElementById("ag-code").open`));
    await s.page.keyboard.type("9999");
    await s.page.keyboard.press("Enter");
    check(`${tag}: Falscher Code im Dialog`, await s.waitFor(`return r.querySelector(".ag-dlg-err").textContent === ${JSON.stringify(t.wrongCode)}`));
    await s.ev(`r.getElementById("ag-code-input").value = ""`);
    // Annas Code (seit 1.90.0 gibt es keinen Hauptcode mehr, auch nicht im Nachbau)
    await s.page.keyboard.type("2468");
    await s.page.keyboard.press("Enter");
    check(`${tag}: Richtiger Code schliesst Dialog`, await s.waitFor(`return !r.getElementById("ag-code").open`));
    check(`${tag}: der Code bleibt nach dem Schliessen nicht im Fenster stehen`, await s.waitFor(`return r.getElementById("ag-code-input").value === ""`));
    check(`${tag}: Haus deaktiviert`, await s.waitFor(`return r.querySelector('[data-system="e_haus"]').innerText.includes(${JSON.stringify(t.disarmed)})`));
    const calls = await s.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/arm')");
    check(`${tag}: Aufrufe`, JSON.stringify(calls.map((c) => [c.entry_id, c.mode, c.code || null])) === JSON.stringify([["e_garage", "away", null], ["e_garage", "home", null], ["e_haus", "off", null], ["e_haus", "off", "9999"], ["e_haus", "off", "2468"]]), JSON.stringify(calls));

    // Kachel der Anlage: scharf roter Verlauf von unten, mit dem Modus dunkler (Anwesend < Nacht < Abwesend); deaktiviert grüner Verlauf
    const tint = async (state, mode) => {
      await s.sim(`window.__setState("alarm_control_panel.haus", "${state}", { arm_mode: ${mode ? `"${mode}"` : "null"}, changed_by: "Leo", deadline: null })`);
      await s.page.waitForTimeout(300);
      return s.ev(`const c=r.querySelector('[data-system="e_haus"]'); const bg=getComputedStyle(c).backgroundImage; const m=bg.match(/color\\(srgb ([0-9. ]+) \\/ ([0-9.]+)\\)/); return bg.includes('gradient') && m ? { a: parseFloat(m[2]), rgb: m[1].split(' ').map(Number) } : null`);
    };
    const aHome = await tint("armed_home", "home"); const aNight = await tint("armed_night", "night"); const aAway = await tint("armed_away", "away"); const aOff = await tint("disarmed", null);
    check(`${tag}: Kachel scharf: roter Verlauf, dunkler je Modus (Anwesend < Nacht < Abwesend)`, !!aHome && !!aNight && !!aAway && aHome.a > 0.05 && aHome.a < aNight.a && aNight.a < aAway.a && aHome.rgb[0] > aHome.rgb[1], JSON.stringify([aHome, aNight, aAway]));
    // Vier Modi in einer Leiste: auf dem Handy das Symbol über dem Text (seit 1.143.0; Symbol und Text passen nicht nebeneinander in ein Viertel), nichts läuft ineinander, die Kapsel sitzt um den gewählten Modus
    const seg4 = `const g=r.querySelector('[data-system="e_haus"] .ag-seg'); const bs=[...g.querySelectorAll('button')]; const on=g.querySelector('button.on').getBoundingClientRect(); const pill=g.querySelector('.ag-pill')?.getBoundingClientRect(); const icons=bs.filter((b) => { const i=b.querySelector('svg'), x=b.querySelector('span'); if (!i || getComputedStyle(i).display === 'none') return false; const a=i.getBoundingClientRect(), c=x.getBoundingClientRect(); return ${mobile ? "a.bottom <= c.top + 1" : "a.right <= c.left + 1"}; }).length; return bs.length === 4 && bs.every((b) => b.scrollWidth <= b.clientWidth + 1) && icons === 4 && !!pill && Math.abs(pill.left - on.left) + Math.abs(pill.right - on.right) < 3`;
    check(`${tag}: vier Modi: keine Beschriftung läuft in die nächste (${mobile ? "auf dem Handy das Symbol über dem Text" : "Symbol neben dem Text"}), die Kapsel sitzt um den gewählten Modus`, await s.waitFor(seg4));
    check(`${tag}: Kachel deaktiviert: grüner Verlauf`, !!aOff && aOff.rgb[1] > aOff.rgb[0], JSON.stringify(aOff));
    await s.sim(`window.__setState("alarm_control_panel.haus", "disarmed", { arm_mode: null, changed_by: "Leo", deadline: null })`);

    // Alarm: rotes Band zuoberst mit Deaktivieren
    await s.sim(`window.__setState("alarm_control_panel.haus", "triggered", { arm_mode: "home", triggered_by: "binary_sensor.fenster_kueche" })`);
    check(`${tag}: Alarm-Band`, await s.waitFor(`const a=r.querySelector('.ag-alarm'); return a && a.innerText.includes(${JSON.stringify(t.alarm)}) && a.innerText.includes("Fenster Küche") && a.innerText.includes(${JSON.stringify(t.disarm)})`));
    check(`${tag}: Alarm-Band vor den Karten`, await s.ev(`return r.querySelector('.ag-ov-top').firstElementChild.classList.contains('ag-alarm')`));
    check(`${tag}: Alarm-Band mit Knopf "Quittieren" neben Deaktivieren`, await s.ev(`const b=r.querySelector('.ag-alarm [data-act="ack"]'); return !!b && !!r.querySelector('.ag-alarm [data-act="mode"][data-mode="off"]') && b.getBoundingClientRect().width > 40`));
    await s.tap('.ag-alarm [data-act="ack"]');
    check(`${tag}: Quittieren beendet den Alarm, die Anlage bleibt scharf (Band weg)`, await s.waitFor(`return !r.querySelector('.ag-alarm') && r.querySelector('[data-system="e_haus"] .ag-seg button.on')?.dataset.mode === 'home'`));
    check(`${tag}: Befehl gesendet`, await s.sim("return window.__calls.some((c) => c.type === 'alarmageddon/acknowledge' && c.entry_id === 'e_haus')"));
    check(`${tag}: Knopf nur bei Alarm (ohne Alarm kein Band)`, await s.ev(`return !r.querySelector('[data-act="ack"]')`));
    await s.sim(`window.__setState("alarm_control_panel.haus", "triggered", { arm_mode: "home", triggered_by: "binary_sensor.fenster_kueche" })`);
    await s.waitFor("return !!r.querySelector('.ag-alarm')");
    check(`${tag}: Alarm in der Warnkachel`, await s.waitFor(`return r.querySelector('.ag-status').innerText.includes("Haus")`));

    if (!mobile) {
      // Computer (1.13.1): die Hauptreiter tragen dasselbe Symbol wie auf dem Handy
      const dt = await s.ev(`const bs=[...r.querySelectorAll('.ag-tabs > button')]; const seg=r.querySelector('.ag-tabs').getBoundingClientRect(); return { n: bs.length, rows: bs.map((b) => { const i=b.querySelector('svg'), l=b.querySelector('span'); if (!i || !l) return null; const ib=i.getBoundingClientRect(), lb=l.getBoundingClientRect(), bb=b.getBoundingClientRect(); return { above: ib.bottom <= lb.top + 1, mid: Math.abs((ib.left + ib.right) / 2 - (lb.left + lb.right) / 2) < 2, size: Math.round(ib.width), fits: b.scrollWidth <= b.clientWidth + 1, h: Math.round(bb.height) }; }), segH: Math.round(seg.height), pill: (() => { const on=r.querySelector('.ag-tabs > button.on').getBoundingClientRect(), p=r.querySelector('.ag-tabs > .ag-pill')?.getBoundingClientRect(); return p ? Math.abs(p.left - on.left) + Math.abs(p.right - on.right) : -1; })() }`);
      // Seit 1.122.0 (Wunsch des Nutzers 2026-12-03): die Hauptnavigation ist höher als jede andere Reiterleiste, das Symbol steht über dem Text
      check(`${tag}: Hauptreiter am Computer: Symbol über dem Text, mittig, grösser und höher als die übrigen Leisten, nichts abgeschnitten`, dt.n === 3 && dt.rows.every((x) => x && x.above && x.mid && x.size === 24 && x.fits && x.h >= 56 && x.h <= 70) && dt.segH <= 76, JSON.stringify(dt));
      check(`${tag}: die Kapsel sitzt um den gewählten Reiter`, await s.waitFor(`const on=r.querySelector('.ag-tabs > button.on').getBoundingClientRect(), p=r.querySelector('.ag-tabs > .ag-pill')?.getBoundingClientRect(); return !!p && Math.abs(p.left - on.left) + Math.abs(p.right - on.right) < 3`));
    }
    if (mobile) {
      // Reiter mit Symbol und kurzem Text über die ganze Breite (Entscheid des Nutzers)
      const tabs = await s.ev(`const t=r.querySelector('.ag-tabs').getBoundingClientRect(); const c=r.querySelector('.ag-content').getBoundingClientRect(); return [t.width, c.width, r.querySelectorAll('.ag-tabs svg').length]`);
      check(`${tag}: Reiter volle Breite mit Symbol`, tabs[0] > tabs[1] - 40 && tabs[2] === 3, JSON.stringify(tabs));
      const overflow = await s.ev(`const c=r.querySelector('.ag-content'); return c.scrollWidth <= c.clientWidth`);
      check(`${tag}: kein seitliches Scrollen`, overflow);
    }
    await s.page.screenshot({ path: `${outDir}overview-${lang}-${mobile ? "mobile" : "desktop"}.png` });
    check(`${tag}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}

// Ohne Anlage: Hinweis mit Knopf
const s = await open(browser, { query: "&empty=1" });
check("leer: Hinweis", (await s.ev("return r.querySelector('.ag-empty')?.innerText || ''")).includes("Noch keine Alarmanlage"));
check("leer: Knopf zum Einrichten bleibt (einziger Weg, wenn es noch keine Anlage gibt)", await s.ev("return !!r.querySelector('.ag-empty [data-act=\"add\"]')"));
await s.ctx.close();
// 1.31.0 (ersetzt die Prüfung aus 1.30.0): Der Knopf zum Hinzufügen steht wieder in der Kopfzeile, öffnet aber einen eigenen Dialog im Panel
// (Suite addsystem-e2e); "Integration in HA öffnen" gibt es seit 1.82.0 nicht mehr
for (const mobile of [false, true]) {
  const m = await open(browser, { mobile });
  check(`${mobile ? "Handy" : "Desktop"}: kein Plus zum Hinzufügen in der Übersicht (nur unter Konfig., 2.14.0), kein Knopf "Integration in HA öffnen"`, await m.ev("return !!r.querySelector('.ag-headsys .ag-grow') && !r.querySelector('.ag-head [data-act=\"add\"]') && !r.querySelector('[data-act=\"open-ha\"]')"));
  await m.ctx.close();
}
// Review 2026-12-14 (PSHELL-2): ein Tipp auf den Modus, in dem die Anlage schon ruht, ist kein Befehl (bei "Aus" kein Code-Fenster, nichts zählt zur
// Sperre); Deaktivieren während der Eingangsverzögerung geht immer hinaus
for (const mobile of [false, true]) {
  const tag = `Modus antippen/${mobile ? "Handy" : "Computer"}`;
  const s = await open(browser, { mobile, lang: "de" });
  const arms = () => s.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/arm').length");
  await s.waitFor("return !!r.querySelector('[data-act=\"mode\"][data-entry=\"e_haus\"][data-mode=\"away\"].on')");
  const n0 = await arms();
  await s.ev("r.querySelector('[data-act=\"mode\"][data-entry=\"e_haus\"][data-mode=\"away\"]').click(); return 1");
  await s.ev("r.querySelector('[data-act=\"mode\"][data-entry=\"e_garage\"][data-mode=\"off\"]').click(); return 1");
  await s.page.waitForTimeout(400);
  check(`${tag}: scharf "Abwesend" und deaktiviert "Aus" angetippt: kein Aufruf, kein Code-Fenster`, (await arms()) === n0 && await s.ev("return !r.getElementById('ag-code').open"), String(await arms()));
  await s.sim("window.__setState('alarm_control_panel.haus', 'pending', { arm_mode: 'away', deadline: new Date(Date.now() + 30000).toISOString() }); return 1");
  await s.waitFor("return !!r.querySelector('[data-act=\"mode\"][data-entry=\"e_haus\"][data-mode=\"off\"]')");
  await s.page.waitForTimeout(300);
  await s.ev("r.querySelector('[data-act=\"mode\"][data-entry=\"e_haus\"][data-mode=\"off\"]').click(); return 1");
  check(`${tag}: Deaktivieren in der Eingangsverzögerung geht hinaus (Aufruf oder Code-Fenster)`, await s.waitFor(`return r.getElementById('ag-code').open || window.parent.__calls.filter((c) => c.type === 'alarmageddon/arm').length > ${n0}`, 4000));
  await s.ctx.close();
}
await browser.close();
done();
