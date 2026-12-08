// 1.173.0 (Mockup "plan-sensorfilter-v1", Variante A, Entscheid des Nutzers 2026-12-07): die Sensorliste im Plan-Editor und das Fenster eines Bereichs
// oder einer Zone filtern mit zwei Bedienelementen: "wo?" als Reiterleiste mit Zahl je Reiter, "welche Art?" als Pillen mit "Alle Arten" vorne, je mit
// Zahl, darunter "N von M Sensoren" und, mit gewählter Art, "Art zurücksetzen". Die Zahl eines Reiters zählt mit der Suche über alle Arten, die Zahl
// einer Art nur im gewählten Reiter. Die Suite prüft jede Zahl gegen die Zeilen, die nach dem Tippen wirklich da sind, je Sprache, Computer und Handy.
import { check, done, launch, open } from "../lib.mjs";

const T = {
  de: { open: "Nicht platziert", placed: "Platziert", all: "Alle", kinds: "Alle Arten", inZone: "In der Zone", inArea: "Im Bereich", reset: "Art zurücksetzen", of: (n, m) => `${n} von ${m} Sensoren` },
  en: { open: "Not placed", placed: "Placed", all: "All", kinds: "All types", inZone: "In the zone", inArea: "In the area", reset: "Reset type", of: (n, m) => `${n} of ${m} sensors` },
};
const browser = await launch();

for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const t = T[lang];
    const s = await open(browser, { lang, query: "&plan=tall", mobile });
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-stage .ag-pl-img')");
    await s.tap('[data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit [data-seg=pltray]')");
    // Ein nicht platzierter Sensor: "Fenster Bad" vom Erdgeschoss entfernen (Entwurf)
    await s.ev("const e=r.host.planEdit; const g=e.draft.floors.find((f)=>f.name==='Erdgeschoss'); g.marks = g.marks.filter((m)=>m.e!=='binary_sensor.fenster_bad'); e.render(); return 1");
    await s.page.waitForTimeout(300);

    const D = "#ag-planedit";
    const tabs = (root, attr) => s.ev(`return [...r.querySelectorAll('${root} [data-pe=${attr}]')].filter((b) => b.closest('.ag-seg')).map((b) => ({ v: b.dataset.v, n: Number(b.querySelector('.ag-pl-tabn')?.textContent), tx: b.querySelector('.ag-pl-tabtx')?.textContent.trim(), on: b.classList.contains('on'), icon: !!b.querySelector(':scope > svg'), h: b.offsetHeight }))`);
    const kinds = (root, attr) => s.ev(`return [...r.querySelectorAll('${root} .ag-pl-kinds [data-pe=${attr}]')].map((b) => ({ v: b.dataset.v, n: Number(b.querySelector('.ag-t2')?.textContent), on: b.classList.contains('on') }))`);
    const shown = (root) => s.ev(`const e=r.querySelector('${root} .ag-pl-shown'); return { text: e?.querySelector('span')?.textContent.trim() || '', reset: !!e?.querySelector('.ag-link') }`);
    // 1.181.1 (Mockup "reiter-zahl-v1", Variante A): Symbol und Text mittig untereinander, die Zahl als Pille oben rechts im Reiter, nie über Symbol oder Text
    const corner = (seg) => s.ev(`return [...r.querySelectorAll('${seg} > button')].map((b) => { const B=b.getBoundingClientRect(); const n=b.querySelector('.ag-pl-tabn').getBoundingClientRect();
      const i=b.querySelector(':scope > svg').getBoundingClientRect(); const g=document.createRange(); g.selectNodeContents(b.querySelector('.ag-pl-tabtx > span')); const t=g.getBoundingClientRect();
      const mid=B.left + B.width / 2; return { v: b.dataset.v, right: Math.round(B.right - n.right), top: Math.round(n.top - B.top), h: Math.round(n.height),
        clearIcon: n.left >= i.right, aboveText: n.bottom <= t.top + 1, inside: n.left >= B.left && n.right <= B.right && n.top >= B.top,
        icon: Math.round(Math.abs(i.left + i.width / 2 - mid)), text: Math.round(Math.abs(t.left + t.width / 2 - mid)) }; })`);
    const cornerOk = (c) => c.every((x) => x.inside && x.right >= 2 && x.right <= 10 && x.top >= 2 && x.top <= 8 && x.h <= 20 && x.clearIcon && x.aboveText && x.icon <= 2 && x.text <= 3);
    const rows = (sel) => s.ev(`return r.querySelectorAll('${sel} .ag-pl-row').length`);
    const tap = async (sel) => { await s.tap(sel); await s.page.waitForTimeout(120); };

    // ----- Sensorliste -----
    let tb = await tabs(D, "tray-filter");
    check(`${tag}: Liste: drei Reiter "${t.open} / ${t.placed} / ${t.all}" mit Symbol, "${t.open}" gewählt`, tb.map((x) => x.v).join() === "open,placed,all" && tb.map((x) => x.tx).join() === [t.open, t.placed, t.all].join() && tb.every((x) => x.icon) && tb[0].on, JSON.stringify(tb));
    check(`${tag}: Liste: Zahlen 1 / 7 / 8 (ein Sensor nicht platziert)`, tb.map((x) => x.n).join() === "1,7,8", JSON.stringify(tb.map((x) => x.n)));
    check(`${tag}: Liste: "${t.of(1, 8)}", ohne "${t.reset}"`, (await shown(D)).text === t.of(1, 8) && !(await shown(D)).reset, JSON.stringify(await shown(D)));
    check(`${tag}: Liste: Zahl als Pille oben rechts in jedem Reiter, Symbol und Text mittig, nichts überdeckt`, cornerOk(await corner(`${D} .ag-seg[data-seg=pltray]`)), JSON.stringify(await corner(`${D} .ag-seg[data-seg=pltray]`)));
    // Jeder Reiter: die Zahl ist genau die Zahl der Zeilen; die Leiste bleibt gleich hoch
    const heights = new Set();
    for (const x of tb) {
      await tap(`${D} [data-pe="tray-filter"][data-v="${x.v}"]`);
      const now = await tabs(D, "tray-filter");
      heights.add(now.map((y) => y.h).join());
      const n = await rows(`${D} [data-pe-part=trayrows]`);
      const k = await kinds(D, "tray-kind");
      check(`${tag}: Reiter "${x.v}": ${x.n} Zeilen, "${t.kinds}" zählt ebenso, die Arten zusammen auch`, n === x.n && k[0].v === "all" && k[0].n === n && k.slice(1).reduce((a, b) => a + b.n, 0) === n && k.slice(1).every((y) => y.n > 0), JSON.stringify({ n, k }));
      check(`${tag}: Reiter "${x.v}": "${t.of(n, 8)}"`, (await shown(D)).text === t.of(n, 8));
    }
    check(`${tag}: Liste: alle Reiter gleich hoch, in jedem Zustand gleich (kein Springen, wenn der fette Text umbricht)`, heights.size === 1 && [...heights][0].split(",").every((h, i, a) => h === a[0]), JSON.stringify([...heights]));
    // Jede Art im Reiter "Alle": die Zahl ist die Zahl der Zeilen; die Reiter zählen weiter über alle Arten
    for (const k of (await kinds(D, "tray-kind")).slice(1)) {
      await tap(`${D} [data-pe="tray-kind"][data-v="${k.v}"]`);
      const n = await rows(`${D} [data-pe-part=trayrows]`);
      const sh = await shown(D);
      check(`${tag}: Art "${k.v}": ${k.n} Zeilen, "${t.of(k.n, 8)}" mit "${t.reset}", Reiter weiter 1 / 7 / 8`, n === k.n && sh.text === t.of(k.n, 8) && sh.reset && (await tabs(D, "tray-filter")).map((x) => x.n).join() === "1,7,8", JSON.stringify({ n, sh }));
    }
    // Gewählte Art ohne Treffer im Reiter bleibt stehen (mit 0), die übrigen Arten ohne Treffer fallen weg
    await tap(`${D} [data-pe="tray-kind"][data-v="motion"]`);
    await tap(`${D} [data-pe="tray-filter"][data-v="open"]`);
    let k = await kinds(D, "tray-kind");
    check(`${tag}: "${t.open}" mit Art "Bewegung": die gewählte Art bleibt mit 0, sonst nur Arten mit Treffern`, k.find((x) => x.v === "motion")?.n === 0 && k.find((x) => x.v === "motion")?.on && k.filter((x) => x.v !== "all" && x.v !== "motion").every((x) => x.n > 0) && (await rows(`${D} [data-pe-part=trayrows]`)) === 0 && await s.ev(`return !!r.querySelector('${D} [data-pe-part=trayrows] .ag-pl-none')`), JSON.stringify(k));
    await tap(`${D} .ag-pl-shown .ag-link`);
    k = await kinds(D, "tray-kind");
    check(`${tag}: "${t.reset}" wählt "${t.kinds}", der Link verschwindet`, k[0].on && !(await shown(D)).reset && (await rows(`${D} [data-pe-part=trayrows]`)) === 1);
    // Suche: die Zahlen folgen ihr
    await s.ev(`const i=r.querySelector('${D} [data-pe=tray-search]'); i.focus(); i.value='fenster'; i.dispatchEvent(new Event('input',{bubbles:true})); return 1`);
    await s.page.waitForTimeout(150);
    tb = await tabs(D, "tray-filter");
    const fen = await s.ev("return r.host.planEdit._trayItems().filter((x) => /fenster/i.test(x.name + ' ' + x.id))");
    check(`${tag}: Suche "fenster": Zahlen der Reiter zählen nur die Treffer, das Feld behält den Fokus`, tb.map((x) => x.n).join() === [fen.filter((x) => !x.at).length, fen.filter((x) => x.at).length, fen.length].join() && await s.ev("return r.activeElement?.dataset?.pe === 'tray-search'"), JSON.stringify({ tb, fen: fen.length }));
    check(`${tag}: Suche: "${t.of(fen.filter((x) => !x.at).length, 8)}" (gezählt wird gegen alle Sensoren)`, (await shown(D)).text === t.of(fen.filter((x) => !x.at).length, 8));
    await s.ev(`const i=r.querySelector('${D} [data-pe=tray-search]'); i.value=''; i.dispatchEvent(new Event('input',{bubbles:true})); return 1`);

    // ----- Fenster einer Zone -----
    await s.tap(`${D} [data-pe="side-tab"][data-tab="rooms"]`);
    await s.ev(`const b=[...r.querySelectorAll('${D} [data-pe=room-edit]')][2]; b.click(); return 1`);
    await s.waitFor("return r.getElementById('ag-plroom').open");
    await s.page.waitForTimeout(400);
    const R = "#ag-plroom";
    tb = await tabs(R, "rm-filter");
    check(`${tag}: Zone: Reiter "${t.inZone} / ${t.open} / ${t.all}" mit Symbol, "${t.all}" gewählt`, tb.map((x) => x.v).join() === "chosen,open,all" && tb.map((x) => x.tx).join() === [t.inZone, t.open, t.all].join() && tb.every((x) => x.icon) && tb[2].on, JSON.stringify(tb));
    check(`${tag}: Zone: die Leiste passt in eine Zeile, nichts abgeschnitten`, await s.ev(`const b=[...r.querySelectorAll('${R} .ag-seg[data-seg=plroomf] > button')]; const y=new Set(b.map((x) => Math.round(x.getBoundingClientRect().top))); return y.size === 1 && b.every((x) => x.scrollWidth <= x.clientWidth + 1)`));
    check(`${tag}: Zone: Zahl als Pille oben rechts in jedem Reiter, Symbol und Text mittig, nichts überdeckt`, cornerOk(await corner(`${R} .ag-seg[data-seg=plroomf]`)), JSON.stringify(await corner(`${R} .ag-seg[data-seg=plroomf]`)));
    for (const x of tb) {
      await tap(`${R} [data-pe="rm-filter"][data-v="${x.v}"]`);
      const n = await rows(`${R} [data-pe-part=roomrows]`);
      const kk = await kinds(R, "rm-kind");
      check(`${tag}: Zone, Reiter "${x.v}": ${x.n} Zeilen, die Arten zählen ebenso`, n === x.n && kk[0].n === n && kk.slice(1).reduce((a, b) => a + b.n, 0) === n, JSON.stringify({ n, kk }));
    }
    await tap(`${R} [data-pe="rm-filter"][data-v="all"]`);
    const kk = await kinds(R, "rm-kind");
    await tap(`${R} [data-pe="rm-kind"][data-v="${kk[1].v}"]`);
    check(`${tag}: Zone: Art "${kk[1].v}" zeigt ${kk[1].n} Zeilen und "${t.reset}"`, (await rows(`${R} [data-pe-part=roomrows]`)) === kk[1].n && (await shown(R)).reset && (await shown(R)).text.startsWith(String(kk[1].n)));
    await tap(`${R} .ag-pl-shown .ag-link`);
    check(`${tag}: Zone: "${t.reset}" zeigt wieder alle`, (await kinds(R, "rm-kind"))[0].on && (await rows(`${R} [data-pe-part=roomrows]`)) === tb[2].n);
    // Ein gewählter Sensor zählt sofort in "In der Zone"
    const before = (await tabs(R, "rm-filter"))[0].n;
    await tap(`${R} [data-pe="rm-sensor"][data-id="binary_sensor.fenster_bad"]`);
    check(`${tag}: Zone: ein dazugewählter Sensor zählt sofort unter "${t.inZone}"`, (await tabs(R, "rm-filter"))[0].n === before + 1);
    await tap(`${R} [data-pe="rm-mode"][data-v="area"]`);
    tb = await tabs(R, "rm-filter");
    check(`${tag}: als Bereich heisst der erste Reiter "${t.inArea}"`, tb[0].tx === t.inArea, JSON.stringify(tb));
    await s.ev(`r.querySelector('${R} [data-pe=room-cancel]').click(); return 1`);
    check(`${tag}: keine Fehler in der Konsole`, !s.errors.length, s.errors.join(" | "));
    await s.page.close();
  }
}
await browser.close();
done();
