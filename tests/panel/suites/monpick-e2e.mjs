// 1.146.0 (Wunsch des Nutzers 2026-12-05): im Editor einer Regel der Überwachung lassen sich im Fenster "Messwerte wählen" mehrere Sensoren
// ankreuzen und auf einmal hinzufügen, jeder als eigene Bedingung. Ebenso die Geräte ("Gerätezustand"). Eine Bedingung, die schon ein Gerät hat,
// tauscht wie bisher nur dieses aus. Je Sprache, Computer und Handy, echte Klicks und Taps.
import { check, done, launch, open, outDir } from "../lib.mjs";

const J = JSON.stringify;
const T = {
  de: { values: "Messwerte wählen", value: "Messwert wählen", devices: "Geräte wählen", add: (n) => `Hinzufügen (${n})`, many: "Mehrere ankreuzen", full: "höchstens 10 Bedingungen" },
  en: { values: "Choose measured values", value: "Choose measured value", devices: "Choose devices", add: (n) => `Add (${n})`, many: "Tick several", full: "at most 10 conditions" },
};

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const t = T[lang];
    const s = await open(browser, { mobile, lang, tab: "config", query: "&monitor=1" });
    await s.tap('[data-sub="actions"]');
    await s.waitFor("return !!r.querySelector('[data-trigger=\"monitor\"]')");
    await s.tap('[data-trigger="monitor"]');
    await s.waitFor("return !!r.querySelector('[data-wf=\"mon-add\"]') && !r.host._wait && !r.querySelector('.ag-ldwrap')", 10000);
    await s.tap('[data-wf="mon-add"]');
    await s.waitFor("return r.getElementById('ag-mon').open");
    await (await s.el('#ag-mon [data-wf="mon-name"]')).fill("Mehrere");
    const pick = () => s.ev(`const d=r.getElementById('ag-mon'); const b=d.querySelector('[data-wf="mon-pick-apply"]'); const f=d.querySelector('.ag-rtfull');
      return { title: d.querySelector('.ag-ttl')?.textContent.trim() || '', hint: d.querySelector('.ag-rtmany')?.textContent || '', apply: b ? b.textContent.trim() : null, off: b ? b.disabled : null,
        full: f ? !f.hidden : null, fullText: f ? f.textContent : '',
        rows: [...d.querySelectorAll('.ag-rtlist .ag-rtent')].map((x) => ({ id: x.dataset.id, wf: x.dataset.wf, role: x.getAttribute('role'), on: x.getAttribute('aria-checked'), box: !!x.querySelector('.ag-box'), tick: !!x.querySelector('.ag-box svg'), dis: x.disabled })) }`);
    const leaves = () => s.ev("const m=r.host.actions.mon; return m.form.tree.items.map((i) => i.items ? { group: i.items.map((l) => [l.kind, l.entity_id, l.op || l.state || '']) } : [i.kind, i.entity_id, i.op || i.state || '', i.limit ?? null])");

    // ----- Neue Bedingung "Messwert": Liste zum Ankreuzen -----
    await s.tap('#ag-mon [data-wf="mon-add-leaf"][data-kind="value"][data-path=""]');
    await s.waitFor("return r.querySelectorAll('#ag-mon .ag-rtlist .ag-rtent').length === 2");
    const p0 = await pick();
    check(`${tag}: "${t.values}": jede Zeile ist ein Kontrollkästchen, nichts angekreuzt, "${t.add(0)}" gesperrt, Hinweis "${t.many} ..."`,
      p0.title === t.values && p0.rows.length === 2 && p0.rows.every((x) => x.wf === "mon-check" && x.role === "checkbox" && x.on === "false" && x.box && !x.tick && !x.dis) && p0.apply === t.add(0) && p0.off === true && p0.hint.startsWith(t.many) && p0.full === false, J(p0));
    // Ein Tipp kreuzt an, das Fenster bleibt offen (bis 1.145.0 wählte der erste Tipp und schloss die Auswahl)
    await s.tap(`#ag-mon .ag-rtent[data-id="${p0.rows[1].id}"]`);
    const p1 = await pick();
    check(`${tag}: ein Tipp kreuzt an und lässt die Auswahl offen: "${t.add(1)}"`, p1.title === t.values && p1.rows[1].on === "true" && p1.rows[1].tick && p1.rows[0].on === "false" && p1.apply === t.add(1) && p1.off === false, J(p1));
    // Die Suche behält das Angekreuzte und den Fokus
    await (await s.el('#ag-mon [data-wf="mon-q"]')).fill("zzz");
    check(`${tag}: die Suche ohne Treffer zeigt keine Zeile, der Knopf zählt weiter`, await s.waitFor(`const d=r.getElementById('ag-mon'); return !d.querySelector('.ag-rtlist .ag-rtent') && d.querySelector('[data-wf="mon-pick-apply"]').textContent.trim() === ${J(t.add(1))} && r.activeElement?.dataset.wf === 'mon-q'`));
    await (await s.el('#ag-mon [data-wf="mon-q"]')).fill("");
    await s.waitFor("return r.querySelectorAll('#ag-mon .ag-rtlist .ag-rtent').length === 2");
    check(`${tag}: nach der Suche ist das Angekreuzte noch angekreuzt`, (await pick()).rows[1].on === "true");
    await s.tap(`#ag-mon .ag-rtent[data-id="${p0.rows[0].id}"]`);
    const p2 = await pick();
    check(`${tag}: zwei angekreuzt: "${t.add(2)}"`, p2.rows.every((x) => x.on === "true") && p2.apply === t.add(2), J(p2));
    if (lang === "de") await s.page.screenshot({ path: `${outDir}monpick-${mobile ? "mobile" : "desktop"}.png` });
    // Abwählen und wieder ankreuzen
    await s.tap(`#ag-mon .ag-rtent[data-id="${p0.rows[0].id}"]`);
    check(`${tag}: ein zweiter Tipp nimmt das Häkchen wieder weg`, (await pick()).apply === t.add(1));
    await s.tap(`#ag-mon .ag-rtent[data-id="${p0.rows[0].id}"]`);
    await s.tap('#ag-mon [data-wf="mon-pick-apply"]');
    await s.waitFor("return !r.host.actions.mon.pick");
    const l1 = await leaves();
    check(`${tag}: "${t.add(2)}" legt zwei Bedingungen an, in der Reihenfolge des Ankreuzens, je mit "über" und leerer Grenze`,
      l1.length === 2 && l1[0][1] === p0.rows[1].id && l1[1][1] === p0.rows[0].id && l1.every((x) => x[0] === "value" && x[2] === "above" && x[3] === ""), J(l1));
    check(`${tag}: im Editor stehen zwei Zeilen mit Feld für die Grenze`, await s.ev("return r.querySelectorAll('#ag-mon .ag-rtleaf input[data-field=\"limit\"]').length === 2"));

    // ----- Eine Bedingung mit Gerät tauscht wie bisher nur dieses aus -----
    await s.tap('#ag-mon .ag-rtleaf [data-wf="mon-pick"][data-path="0"]');
    await s.waitFor("return !!r.querySelector('#ag-mon .ag-rtlist .ag-rtent')");
    const single = await pick();
    check(`${tag}: der Sensor einer bestehenden Bedingung: "${t.value}", ein Tipp wählt, kein Knopf "Hinzufügen"`, single.title === t.value && single.rows.every((x) => x.wf === "mon-choose" && !x.box) && single.apply === null && single.hint === "", J(single));
    await s.tap(`#ag-mon .ag-rtent[data-id="${p0.rows[0].id}"]`);
    await s.waitFor("return !r.host.actions.mon.pick");
    const l2 = await leaves();
    check(`${tag}: der Tipp ersetzt nur diesen Sensor, die zweite Bedingung bleibt`, l2.length === 2 && l2[0][1] === p0.rows[0].id && l2[1][1] === p0.rows[0].id, J(l2));

    // ----- "Zurück" ohne Wahl lässt die leere Bedingung; ihr Knopf öffnet wieder die Liste zum Ankreuzen -----
    await s.tap('#ag-mon [data-wf="mon-add-leaf"][data-kind="value"][data-path=""]');
    await s.waitFor("return !!r.querySelector('#ag-mon [data-wf=\"mon-pick-back\"]')");
    await s.tap('#ag-mon [data-wf="mon-pick-back"]');
    await s.waitFor("return !r.host.actions.mon.pick");
    check(`${tag}: "Zurück" ohne Wahl: die leere Bedingung bleibt wie bisher`, (await leaves()).length === 3 && (await leaves())[2][1] === "");
    await s.tap('#ag-mon .ag-rtleaf [data-wf="mon-pick"][data-path="2"]');
    await s.waitFor("return !!r.querySelector('#ag-mon .ag-rtlist .ag-rtent')");
    check(`${tag}: eine Bedingung ohne Sensor öffnet wieder die Liste zum Ankreuzen`, (await pick()).title === t.values && (await pick()).rows.every((x) => x.wf === "mon-check"));
    await s.tap('#ag-mon [data-wf="mon-pick-back"]');
    await s.ev("const m=r.host.actions.mon; m.form.tree.items.splice(1, 2); m.renderDlg(); return 1");

    // ----- In einer Gruppe: die Bedingungen landen in der Gruppe -----
    await s.tap('#ag-mon [data-wf="mon-add-group"]');
    await s.tap('#ag-mon [data-wf="mon-add-leaf"][data-kind="value"][data-path="1"]');
    await s.waitFor("return r.querySelectorAll('#ag-mon .ag-rtlist .ag-rtent').length === 2");
    for (const row of p0.rows) await s.tap(`#ag-mon .ag-rtent[data-id="${row.id}"]`);
    await s.tap('#ag-mon [data-wf="mon-pick-apply"]');
    await s.waitFor("return !r.host.actions.mon.pick");
    const l3 = await leaves();
    check(`${tag}: in einer Gruppe angekreuzt: beide Bedingungen stehen in der Gruppe`, l3.length === 2 && l3[1].group?.length === 2 && l3[1].group[0][1] === p0.rows[0].id && l3[1].group[1][1] === p0.rows[1].id, J(l3));

    // ----- Geräte ("Gerätezustand"): ebenso, je mit einem gültigen Zustand -----
    await s.tap('#ag-mon [data-wf="mon-add-leaf"][data-kind="state"][data-path=""]');
    await s.waitFor("return r.querySelectorAll('#ag-mon .ag-rtlist .ag-rtent').length >= 2", 8000);
    const d0 = await pick();
    check(`${tag}: "${t.devices}": Liste zum Ankreuzen`, d0.title === t.devices && d0.rows.every((x) => x.wf === "mon-check") && d0.apply === t.add(0), J({ title: d0.title, apply: d0.apply, n: d0.rows.length }));
    await s.tap(`#ag-mon .ag-rtent[data-id="${d0.rows[0].id}"]`);
    await s.tap(`#ag-mon .ag-rtent[data-id="${d0.rows[1].id}"]`);
    await s.tap('#ag-mon [data-wf="mon-pick-apply"]');
    await s.waitFor("return !r.host.actions.mon.pick");
    const l4 = await leaves();
    check(`${tag}: zwei Geräte: zwei Bedingungen "Gerätezustand", je mit einem Zustand`, l4.length === 4 && l4[2][0] === "state" && l4[3][0] === "state" && l4[2][1] === d0.rows[0].id && l4[3][1] === d0.rows[1].id && l4[2][2] !== "" && l4[3][2] !== "", J(l4));

    // ----- Höchstens 10 Bedingungen je Regel: mehr lassen sich nicht ankreuzen -----
    await s.ev(`const m=r.host.actions.mon; m.form.tree.items = Array.from({ length: 8 }, () => ({ kind: "value", entity_id: ${J(p0.rows[0].id)}, op: "above", limit: "5", upper: "" })); m.renderDlg(); return 1`);
    await s.tap('#ag-mon [data-wf="mon-add-leaf"][data-kind="state"][data-path=""]');
    await s.waitFor("return r.querySelectorAll('#ag-mon .ag-rtlist .ag-rtent').length >= 3", 8000);
    await s.tap(`#ag-mon .ag-rtent[data-id="${d0.rows[0].id}"]`);
    const c1 = await pick();
    check(`${tag}: neun Bedingungen, eine angekreuzt: noch Platz für eine, kein Hinweis`, c1.full === false && c1.rows.every((x) => !x.dis), J({ full: c1.full, dis: c1.rows.filter((x) => x.dis).length }));
    await s.tap(`#ag-mon .ag-rtent[data-id="${d0.rows[1].id}"]`);
    const c2 = await pick();
    check(`${tag}: voll bei 10: der Hinweis erscheint, die übrigen Zeilen sind gesperrt, die angekreuzten nicht`, c2.full === true && c2.fullText.toLowerCase().includes(t.full.toLowerCase()) && c2.apply === t.add(2) && c2.rows.filter((x) => x.on === "true").every((x) => !x.dis) && c2.rows.filter((x) => x.on === "false").every((x) => x.dis), J({ full: c2.full, text: c2.fullText, apply: c2.apply }));
    await s.ev(`r.querySelector('#ag-mon .ag-rtent[data-id="${d0.rows[2].id}"]').click(); return 1`);
    check(`${tag}: ein Klick auf eine gesperrte Zeile kreuzt nichts an`, (await pick()).apply === t.add(2));
    await s.tap(`#ag-mon .ag-rtent[data-id="${d0.rows[1].id}"]`);
    const c3 = await pick();
    check(`${tag}: ein Häkchen weniger: wieder alle wählbar, Hinweis weg`, c3.full === false && c3.rows.every((x) => !x.dis) && c3.apply === t.add(1), J({ full: c3.full, apply: c3.apply }));
    await s.tap(`#ag-mon .ag-rtent[data-id="${d0.rows[1].id}"]`);
    await s.tap('#ag-mon [data-wf="mon-pick-apply"]');
    await s.waitFor("return !r.host.actions.mon.pick");
    check(`${tag}: danach hat die Regel genau 10 Bedingungen, die Knöpfe zum Hinzufügen sind gesperrt, "Übernehmen" ist möglich`, await s.ev("const d=r.getElementById('ag-mon'); return r.host.actions.mon.form.tree.items.length === 10 && [...d.querySelectorAll('[data-wf=\"mon-add-leaf\"]')].every((b) => b.disabled) && !d.querySelector('[data-wf=\"mon-save-form\"]').disabled"));
    check(`${tag}: ohne Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}

// Review 2026-12-14 (PVIEW-2): scheitert der erste Abruf der Geräte, trägt keine Bedingung "Gerät nicht mehr vorhanden", und das nächste Öffnen
// des Editors fragt wieder (bis 2.17.4 nie mehr bis zum Neuladen der Seite)
for (const mobile of [false, true]) {
  const tag = `Abruf gescheitert/${mobile ? "Handy" : "Computer"}`;
  const s = await open(browser, { mobile, lang: "de", tab: "config", query: "&monitor=1" });
  await s.sim("window.__failMonEnts = 5; return 1");
  await s.tap('[data-sub="actions"]');
  await s.waitFor("return !!r.querySelector('[data-trigger=\"monitor\"]')");
  await s.tap('[data-trigger="monitor"]');
  await s.waitFor("return !!r.querySelector('[data-wf=\"mon-edit\"][data-rule=\"0\"]') && !r.host._wait && !r.querySelector('.ag-ldwrap')", 10000);
  await s.page.waitForTimeout(500);
  await s.tap('[data-wf="mon-edit"][data-rule="0"]');
  await s.waitFor("return r.getElementById('ag-mon').open");
  await s.page.waitForTimeout(500);
  check(`${tag}: nach dem gescheiterten Abruf trägt keine Bedingung "Gerät nicht mehr vorhanden"`, await s.ev("return !!r.host.actions.mon.ents?.failed && r.getElementById('ag-mon').querySelectorAll('.ag-rtleaf').length > 0 && !r.getElementById('ag-mon').innerText.includes('Dieses Gerät gibt es in Home Assistant nicht mehr')"));
  const before = await s.sim("window.__failMonEnts = 0; return window.__calls.filter((c) => c.type === 'alarmageddon/monitor_entities').length");
  await s.ev("r.getElementById('ag-mon').close(); return 1");
  await s.page.waitForTimeout(200);
  await s.tap('[data-wf="mon-edit"][data-rule="0"]');
  check(`${tag}: das nächste Öffnen holt die Geräte wieder`, await s.waitFor("const e=r.host.actions.mon.ents; return !!e && !e.failed && e.list.length > 0", 5000));
  const calls = await s.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/monitor_entities').length");
  check(`${tag}: genau ein neuer Abruf`, calls === before + 1, `${before} → ${calls}`);
  await s.ctx.close();
}
// Review 2026-12-14 (PVIEW-13): "Duplizieren" einer Regel mit langem Namen erzeugt nie einen zu langen Namen, auch ab der zehnten Kopie
{
  const s = await open(browser, { lang: "de", tab: "config", query: "&monitor=1" });
  await s.tap('[data-sub="actions"]');
  await s.waitFor("return !!r.querySelector('[data-trigger=\"monitor\"]')");
  await s.tap('[data-trigger="monitor"]');
  await s.waitFor("return !!r.querySelector('[data-wf=\"mon-dup\"][data-rule=\"0\"]') && !r.host._wait && !r.querySelector('.ag-ldwrap')", 10000);
  await s.ev("const d=r.host.actions.mon.draft; d.monitors.splice(1); d.monitors[0].name = 'Temperatur im Weinkeller unter dem Haus Ost'.padEnd(45, 'x'); r.host.actions.render(); return 1");
  for (let i = 0; i < 12; i += 1) {
    await s.waitFor("return !!r.querySelector('[data-wf=\"mon-dup\"][data-rule=\"0\"]')");
    await s.ev("r.querySelector('[data-wf=\"mon-dup\"][data-rule=\"0\"]').click(); return 1");
  }
  const names = await s.ev("return r.host.actions.mon.draft.monitors.map((m) => m.name)");
  const keys = new Set(names.map((n) => n.trim().toLowerCase()));
  check("Duplizieren: 13 Regeln, jeder Name höchstens 45 Zeichen und verschieden", names.length === 13 && names.every((n) => n.length <= 45) && keys.size === 13, JSON.stringify(names.map((n) => [n.length, n.slice(-6)])));
  await s.ctx.close();
}
await browser.close();
done();
