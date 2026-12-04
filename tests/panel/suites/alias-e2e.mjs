// 1.126.0: Anzeigename eines Sensors. Ein Name je Sensor für das ganze Panel und den Plan, bearbeitbar in den Sensor-Einstellungen (und im Plan);
// in der Ansicht schaltbar ("Anzeigenamen verwenden"), der Plan zeigt ihn immer. Der Kopf der Sensoransicht nennt den Sensor und den Anzeigenamen in "".
import { check, done, launch, open, outDir } from "../lib.mjs";

const T = {
  de: { title: "Anzeigename", none: "Keiner", sw: "Anzeigenamen verwenden", dev: "Gerätename vor dem Sensornamen", saved: "Anzeigename gespeichert", removed: "Anzeigename entfernt" },
  en: { title: "Display name", none: "None", sw: "Use display names", dev: "Device name before the sensor name", saved: "Display name saved", removed: "Display name removed" },
};
const WIN = "binary_sensor.fenster_kueche";
const REAL = "Fenster Küche";
const ALIAS = "Küche links";
const Q = `"${ALIAS}"`;
const J = JSON.stringify;

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const t = T[lang];
    const s = await open(browser, { mobile, lang, tab: "config", prefs: { sub: "sensors" }, query: "&plan=sample" });
    const SHEET = mobile ? "#ag-sheet" : ".ag-side";
    const calls = () => s.sim("return (window.__aliasCalls || []).map((c) => c.name)");
    const openSheet = async () => {
      await s.waitFor(`return !!r.querySelector('[data-sen="detail"][data-ent="${WIN}"]')`);
      // Am Computer bleibt das Blatt neben der Tabelle offen; ein zweiter Klick schlösse es
      if (!(await s.ev(`const el=r.querySelector('${SHEET} .ag-aliasrow'); return !!el && el.getBoundingClientRect().width > 0`))) await s.tap(`[data-sen="detail"][data-ent="${WIN}"]`);
      await s.waitFor(`const el=r.querySelector('${SHEET} .ag-aliasrow'); return !!el && el.getBoundingClientRect().width > 0`);
    };
    const sheet = () => s.ev(`const el=r.querySelector('${SHEET}'); const row=el.querySelector('.ag-aliasrow'); const h=el.querySelector('.ag-side-head h3'); const kids=[...row.children].map((c) => c.getBoundingClientRect().left);
      return { head: h.textContent.trim(), tag: el.querySelector('.ag-side-head [data-real]')?.textContent || '', chips: [...el.querySelectorAll('.ag-side-head .ag-sv-mchip')].map((c) => c.textContent), label: row.querySelector('b').textContent, value: row.querySelector('[data-alias-value]').textContent, iconFirst: kids[0] < kids[2], btn: !!row.querySelector('[data-sen="alias"]') }`);
    const openDlg = async () => {
      await s.tap(`${SHEET} [data-sen="alias"]`);
      await s.waitFor("return r.getElementById('ag-senalias').open && !!r.querySelector('#ag-senalias [data-sen=\"alias-name\"]')");
    };
    const type = (v) => s.ev(`const i=r.querySelector('#ag-senalias [data-sen="alias-name"]'); i.value=${J(v)}; i.dispatchEvent(new Event('input', { bubbles: true })); return 1`);

    // ----- Sensor-Blatt: Zeile "Anzeigename" -----
    await openSheet();
    const first = await sheet();
    check(`${tag}: das Blatt hat die Zeile "${t.title}" mit Stift, ohne Anzeigenamen steht "${t.none}" da`, first.label === t.title && first.value.startsWith(t.none) && first.btn && first.iconFirst && first.head === REAL && !first.tag && first.chips.length >= 2, J(first));
    await openDlg();
    const dlg = await s.ev("const d=r.getElementById('ag-senalias'); const i=d.querySelector('[data-sen=\"alias-name\"]'); return { value: i.value, title: d.querySelector('h3')?.textContent || '', kachel: !!d.querySelector('h3 .ag-oav, h3 .ag-av, h3 svg'), chapter: !!d.querySelector('.ag-chapter, .ag-chap, [class*=chap]'), x: !d.querySelector('[data-sen=\"alias-clear\"]').hidden }");
    check(`${tag}: das Fenster ist mit dem Namen des Sensors vorausgefüllt, der Titel nennt den Sensor, das Feld hat ein X`, dlg.value === REAL && dlg.title.includes(REAL) && dlg.title.includes(t.title) && dlg.kachel && dlg.x, J(dlg));
    await s.page.screenshot({ path: `${outDir}alias-dialog-${lang}-${mobile ? "mobile" : "desktop"}.png` });
    await s.ev("r.querySelector('#ag-senalias [data-sen=\"alias-save\"]').click(); return 1");
    check(`${tag}: unverändert gespeichert: nichts geht an den Server, das Fenster schliesst`, await s.waitFor("return !r.getElementById('ag-senalias').open") && (await calls()).length === 0, J(await calls()));

    // ----- Setzen -----
    await openDlg();
    await type(`  ${ALIAS}  `);
    await s.ev("r.querySelector('#ag-senalias [data-sen=\"alias-save\"]').click(); return 1");
    check(`${tag}: gespeichert: der Server bekommt den Namen, die Meldung erscheint`, await s.waitFor(`return !r.getElementById('ag-senalias').open && (r.querySelector('.ag-toast')?.textContent || '').includes(${J(t.saved)})`) && J(await calls()) === J([ALIAS]), J(await calls()));
    await s.waitFor(`return (r.querySelector('${SHEET} [data-alias-value]')?.textContent || '') === ${J(Q)}`);
    const set = await sheet();
    check(`${tag}: der Kopf des Blatts trägt den Anzeigenamen als Titel, den Namen des Sensors klein darunter und die Angaben als Marken`, set.head === ALIAS && set.tag === REAL && set.value === Q && set.chips.length >= 2, J(set));
    check(`${tag}: die Tabelle der Sensoren zeigt den Anzeigenamen`, await s.waitFor(`return [...r.querySelectorAll('[data-sen="detail"][data-ent="${WIN}"]')].some((b) => (b.closest('tr, .ag-senrow, [data-row]')?.innerText || '').includes(${J(ALIAS)}))`));
    const mark = () => s.sim(`const p=window.__planPayload().systems.e_haus; const m=p.floors.flatMap((f) => f.marks).find((m) => m.e === "${WIN}"); return { name: m?.name || null, rev: p.rev }`);
    const m1 = await mark();
    check(`${tag}: die Marke des Sensors auf dem Plan trägt denselben Namen`, m1.name === ALIAS, J(m1));
    await s.page.screenshot({ path: `${outDir}alias-sheet-${lang}-${mobile ? "mobile" : "desktop"}.png` });

    // ----- Fenster: mit dem Anzeigenamen vorausgefüllt; Abbrechen mit Änderung fragt nach -----
    await openDlg();
    check(`${tag}: erneut geöffnet: das Feld zeigt den Anzeigenamen`, (await s.ev("return r.querySelector('#ag-senalias [data-sen=\"alias-name\"]').value")) === ALIAS);
    await s.ev("r.querySelector('#ag-senalias [data-sen=\"alias-cancel\"]').click(); return 1");
    await s.waitFor("return !r.getElementById('ag-senalias').open");
    if (mobile) await s.tap('#ag-sheet .ag-dlg-btns [data-sen="close-detail"]');

    // ----- Übersicht und Sensoransicht -----
    await s.tap('[data-tab="overview"]');
    check(`${tag}: die Übersicht nennt den Sensor mit dem Anzeigenamen`, await s.waitFor(`return (r.querySelector('[data-act="more"][data-entity="${WIN}"]')?.innerText || '').includes(${J(ALIAS)})`), await s.ev(`return r.querySelector('[data-act="more"][data-entity="${WIN}"]')?.innerText || ''`));
    await s.tap(`[data-act="more"][data-entity="${WIN}"]`);
    await s.waitFor("return r.getElementById('ag-sensor').open && !!r.querySelector('#ag-sensor .ag-sv-ttl b')");
    const sv = await s.ev("const tt=r.querySelector('#ag-sensor .ag-sv-ttl'); const b=tt.querySelector('b').getBoundingClientRect(); const a=tt.querySelector('[data-real]'); const ch=[...tt.querySelectorAll('.ag-sv-mchip')]; const fw=Number(getComputedStyle(tt.querySelector('b')).fontWeight), aw=a ? Number(getComputedStyle(a).fontWeight) : 0; return { b: tt.querySelector('b').textContent, a: a?.textContent || '', below: a ? a.getBoundingClientRect().top >= b.bottom - 1 : false, chips: ch.map((c) => c.textContent), chipsBelow: ch.length && a ? ch[0].getBoundingClientRect().top >= a.getBoundingClientRect().bottom - 1 : false, bold: fw >= 600 && aw < fw, fits: tt.getBoundingClientRect().right <= r.getElementById('ag-sensor').getBoundingClientRect().right + 1 }");
    check(`${tag}: Kopf der Sensoransicht: Anzeigename fett als Titel, Name des Sensors klein darunter, Art, Bereich und Integration als Marken`, sv.b === ALIAS && sv.a === REAL && sv.below && sv.chips.length === 3 && sv.chipsBelow && sv.bold && sv.fits, J(sv));
    await s.page.screenshot({ path: `${outDir}alias-sensorview-${lang}-${mobile ? "mobile" : "desktop"}.png` });
    await s.ev("r.querySelector('#ag-sensor > .ag-dlg-x').click(); return 1");
    await s.waitFor("return !r.getElementById('ag-sensor').open");

    // ----- Ansicht: zwei Schalter -----
    await s.tap('[data-list="view"]');
    await s.waitFor("return r.getElementById('ag-view').open && !!r.querySelector('#ag-view [data-list=\"alias\"]')");
    const sw = await s.ev("const d=r.getElementById('ag-view'); const a=d.querySelector('[data-list=\"alias\"]'); const n=d.querySelector('[data-list=\"names\"]'); const row=a.closest('.ag-colrow'); return { label: row.querySelector('b').textContent, on: a.getAttribute('aria-checked'), above: a.getBoundingClientRect().top < n.getBoundingClientRect().top, left: a.getBoundingClientRect().left < row.querySelector('b').getBoundingClientRect().left, dev: n.closest('.ag-colrow').querySelector('b').textContent }");
    check(`${tag}: Ansicht: "${t.sw}" (an) steht über "${t.dev}", Schalter links vom Text`, sw.label === t.sw && sw.on === "true" && sw.above && sw.left && sw.dev === t.dev, J(sw));
    await s.page.screenshot({ path: `${outDir}alias-view-${lang}-${mobile ? "mobile" : "desktop"}.png` });
    await s.ev("r.querySelector('#ag-view [data-list=\"alias\"]').click(); return 1");
    check(`${tag}: ausgeschaltet: gespeichert, die Übersicht nennt wieder den Sensor`, await s.waitFor(`const t=r.querySelector('[data-act="more"][data-entity="${WIN}"]')?.innerText || ''; return t.includes(${J(REAL)}) && !t.includes(${J(ALIAS)}) && r.querySelector('#ag-view [data-list="alias"]').getAttribute('aria-checked') === 'false'`), J(await s.sim("return window.__displayCalls")));
    await s.ev("r.querySelector('#ag-view [data-list=\"vdone\"]').click(); return 1");
    await s.waitFor("return !r.getElementById('ag-view').open");
    await s.tap(`[data-act="more"][data-entity="${WIN}"]`);
    await s.waitFor("return r.getElementById('ag-sensor').open && !!r.querySelector('#ag-sensor .ag-sv-ttl b')");
    const off = await s.ev("const tt=r.querySelector('#ag-sensor .ag-sv-ttl'); return { b: tt.querySelector('b').textContent, a: tt.querySelector('[data-alias]')?.textContent || '', real: !!tt.querySelector('[data-real]') }");
    check(`${tag}: Schalter aus: der Sensor ist der Titel, der Anzeigename steht in "" darunter`, off.b === REAL && off.a === Q && !off.real, J(off));
    await s.ev("r.querySelector('#ag-sensor > .ag-dlg-x').click(); return 1");
    await s.waitFor("return !r.getElementById('ag-sensor').open");
    await s.tap('[data-list="view"]');
    await s.waitFor("return r.getElementById('ag-view').open && !!r.querySelector('#ag-view [data-list=\"alias\"]')");
    check(`${tag}: nur dieser Schalter ging an den Server`, J(await s.sim("return window.__displayCalls")) === J([{ type: "alarmageddon/save_display", use_display_names: false }].map((c) => c)) || (await s.sim("return window.__displayCalls.every((c) => c.use_display_names === false && !('names_with_device' in c))")));
    const m2 = await mark();
    check(`${tag}: der Plan behält den Anzeigenamen (er zeigt ihn immer)`, m2.name === ALIAS && m2.rev === m1.rev, J(m2));
    await s.ev("r.querySelector('#ag-view [data-list=\"alias\"]').click(); return 1");
    await s.waitFor(`return (r.querySelector('[data-act="more"][data-entity="${WIN}"]')?.innerText || '').includes(${J(ALIAS)})`);
    await s.ev("r.querySelector('#ag-view [data-list=\"vdone\"]').click(); return 1");
    await s.waitFor("return !r.getElementById('ag-view').open");

    // ----- Fehler beim Speichern und Entfernen -----
    await s.tap('[data-tab="config"]');
    await openSheet();
    await openDlg();
    await s.sim("window.__failAlias = true");
    await type("Anders");
    await s.ev("r.querySelector('#ag-senalias [data-sen=\"alias-save\"]').click(); return 1");
    check(`${tag}: Speichern scheitert: das Fenster bleibt offen mit einer Meldung, der Name bleibt`, await s.waitFor("return r.getElementById('ag-senalias').open && !!r.querySelector('#ag-senalias .ag-err') && !r.querySelector('#ag-senalias [data-sen=\"alias-save\"]').disabled") && (await mark()).name === ALIAS);
    await s.sim("window.__failAlias = false");
    await s.ev("r.querySelector('#ag-senalias [data-sen=\"alias-clear\"]').click(); return 1");
    check(`${tag}: das X leert das Feld und verschwindet`, await s.ev("const d=r.getElementById('ag-senalias'); return d.querySelector('[data-sen=\"alias-name\"]').value === '' && d.querySelector('[data-sen=\"alias-clear\"]').hidden"));
    await s.ev("r.querySelector('#ag-senalias [data-sen=\"alias-save\"]').click(); return 1");
    check(`${tag}: leer gespeichert: der Anzeigename ist entfernt, Blatt und Plan nennen wieder den Sensor`, await s.waitFor(`return !r.getElementById('ag-senalias').open && (r.querySelector('${SHEET} [data-alias-value]')?.textContent || '').startsWith(${J(t.none)}) && !r.querySelector('${SHEET} .ag-side-head [data-real]') && r.querySelector('${SHEET} .ag-side-head h3').textContent.trim() === ${J(REAL)}`) && (await mark()).name === null, J(await mark()));
    check(`${tag}: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
    await s.page.context().close();
  }
}
// Stift neben dem Titel der Sensoransicht (1.134.0, Wunsch des Nutzers): auf der Übersicht, also ausserhalb von Konfiguration › Sensoren. Er öffnet
// dasselbe Fenster, speichert sofort, und der Titel zeigt den neuen Namen ohne Neuöffnen. Auf dem Handy steht er direkt hinter dem Namen.
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"} Sensoransicht`;
    const s = await open(browser, { mobile, lang });
    await s.ev(`r.host.sensorView.open(${J(WIN)}); return 1`);
    await s.waitFor("const d=r.getElementById('ag-sensor'); return d.open && !!d.querySelector('[data-sv=\"alias\"]')");
    const head = await s.ev(`const d=r.getElementById('ag-sensor'); const b=d.querySelector('.ag-sv-name > b').getBoundingClientRect(); const e=d.querySelector('[data-sv="alias"]').getBoundingClientRect(); const x=d.querySelector('.ag-dlg-x, [data-close]')?.getBoundingClientRect(); const box=d.getBoundingClientRect();
      return { title: d.querySelector('.ag-sv-name > b').textContent, after: e.left >= b.right - 1 && e.left - b.right <= 8, mid: Math.abs((e.top + e.height / 2) - (b.top + b.height / 2)) <= 3, size: Math.round(e.width), inside: e.right <= box.right, clearX: !x || e.right <= x.left || e.bottom <= x.top }`);
    check(`${tag}: der Stift steht direkt hinter dem Namen, auf seiner Höhe, im Fenster und nicht unter dem X`, head.title === REAL && head.after && head.mid && head.size >= 28 && head.inside && head.clearX, J(head));
    await s.page.screenshot({ path: `${outDir}alias-view-${lang}-${mobile ? "mobile" : "desktop"}.png` });
    await s.tap('#ag-sensor [data-sv="alias"]');
    await s.waitFor("return r.getElementById('ag-senalias').open && !!r.querySelector('#ag-senalias [data-sen=\"alias-name\"]')");
    check(`${tag}: das Fenster "Anzeigename" liegt über der Sensoransicht, vorausgefüllt mit dem Namen`, await s.ev(`const d=r.getElementById('ag-senalias'); const i=d.querySelector('[data-sen="alias-name"]'); const b=i.getBoundingClientRect(); return i.value === ${J(REAL)} && !!r.elementFromPoint(b.left + 20, b.top + b.height / 2)?.closest('#ag-senalias')`));
    await s.ev(`const i=r.querySelector('#ag-senalias [data-sen="alias-name"]'); i.value=${J(ALIAS)}; i.dispatchEvent(new Event('input', { bubbles: true })); return 1`);
    await s.ev("r.querySelector('#ag-senalias [data-sen=\"alias-save\"]').click(); return 1");
    check(`${tag}: gespeichert (auch ausserhalb der Konfiguration): Titel "${ALIAS}", der Sensorname steht klein darunter, die Ansicht bleibt offen`, await s.waitFor(`const d=r.getElementById('ag-sensor'); return !r.getElementById('ag-senalias').open && d.open && d.querySelector('.ag-sv-name > b')?.textContent === ${J(ALIAS)} && d.querySelector('[data-real]')?.textContent === ${J(REAL)}`), J(await s.ev("return r.getElementById('ag-sensor').querySelector('.ag-sv-ttl')?.textContent")));
    check(`${tag}: genau ein Aufruf mit dem neuen Namen`, J(await s.sim("return (window.__aliasCalls || []).map((c) => c.name)")) === J([ALIAS]));
    await s.tap('#ag-sensor [data-sv="alias"]');
    await s.waitFor("return r.getElementById('ag-senalias').open");
    await s.ev("r.querySelector('#ag-senalias [data-sen=\"alias-cancel\"]').click(); return 1");
    check(`${tag}: Abbrechen schliesst nur das kleine Fenster`, await s.waitFor("return !r.getElementById('ag-senalias').open && r.getElementById('ag-sensor').open"));
    check(`${tag}: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
    await s.page.context().close();
  }
}
await browser.close();
done();
