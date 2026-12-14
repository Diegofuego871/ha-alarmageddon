// 1.146.0 (Ansatz und Entscheide des Nutzers 2026-12-05, Mockup wartung-ausschluss-v1, Variante B): Sensoren von einer Wartungsmeldung ausschliessen.
// Im Fenster der Meldung "Batterie schwach" (und "Sensor nicht erreichbar") steht das Kapitel "Ausnahmen" mit einer Zeile; sie öffnet das Fenster
// #ag-ntex mit einer einzigen Liste zum Ankreuzen (Suche, Pillen, die ausgeschlossenen oben). Geändert wird der Entwurf der Seite ("Übernehmen"),
// gespeichert auf der Seite. Ein ausgeschlossener Sensor zählt in der Statuskachel nicht mehr als Problem und trägt in der Sensoransicht eine Pille.
import { check, done, launch, open } from "../lib.mjs";

const J = JSON.stringify;
const BAD = "binary_sensor.fenster_bad"; // im Nachbau mit 19 % Batterie: "1 Batterie schwach" in der Statuskachel
const DOOR = "binary_sensor.haustuer";
const T = {
  de: { chapter: "Ausnahmen", edit: "Ausnahmen bearbeiten", title: "Ausnahmen: Batterie schwach", only: (n) => `Nur ausgeschlossene (${n})`, count: (n) => `${n} ausgeschlossen`, sum2: "2 Ausnahmen", sum0: "Keine Ausnahmen",
    headIn: "Ausgeschlossen", headRest: "Alle anderen Sensoren", pill: "Keine Meldung: Batterie schwach", pill2: "Keine Meldung: Sensor nicht erreichbar", saved: "Gespeichert", low: "Batterie schwach" },
  en: { chapter: "Exceptions", edit: "Edit exceptions", title: "Exceptions: Low battery", only: (n) => `Only excluded (${n})`, count: (n) => `${n} excluded`, sum2: "2 exceptions", sum0: "No exceptions",
    headIn: "Excluded", headRest: "All other sensors", pill: "No notification: Low battery", pill2: "No notification: Sensor unreachable", saved: "Saved", low: "battery" },
};
const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const t = T[lang];
    const s = await open(browser, { mobile, lang });
    await s.page.waitForTimeout(400);
    const tile = () => s.ev("return r.querySelector('.ag-status')?.innerText.replace(/\\n+/g, ' | ') || ''");
    const tileBefore = await tile();
    check(`${tag}: Ausgangslage: die Statuskachel zählt die schwache Batterie`, /1/.test(tileBefore) && tileBefore.toLowerCase().includes(t.low.toLowerCase()), tileBefore);

    await s.tap('[data-tab="config"]');
    await s.tap('[data-sub="notify"]');
    await s.waitFor("return !!r.querySelector('[data-nt=\"edit\"][data-kind=\"battery_low\"]')");
    check(`${tag}: Meldungen ohne Ausnahme haben kein Kapitel "${t.chapter}" (zum Beispiel der Selbsttest)`, await (async () => {
      await s.tap('[data-nt="edit"][data-kind="selftest"]');
      await s.waitFor("return r.getElementById('ag-ntkind').open");
      const none = await s.ev("return !r.querySelector('#ag-ntkind .ag-ntx-row')");
      await s.tap('#ag-ntkind [data-nt="kind-cancel"]');
      await s.waitFor("return !r.getElementById('ag-ntkind').open");
      return none;
    })());
    await s.tap('[data-nt="edit"][data-kind="battery_low"]');
    await s.waitFor("return r.getElementById('ag-ntkind').open && !!r.querySelector('#ag-ntkind .ag-ntx-row')");
    const row = () => s.ev(`const x=r.querySelector('#ag-ntkind .ag-ntx-row'); return { chapter: x.closest('section').querySelector('h4').textContent.trim(), count: x.querySelector('.ag-ntx-count')?.textContent.trim() || '', text: x.querySelector('small').textContent, btn: x.querySelector('[data-nt="ex-open"]').textContent.trim() }`);
    let rw = await row();
    check(`${tag}: Fenster "Batterie schwach": Kapitel "${t.chapter}" mit Knopf "${t.edit}", noch ohne Ausnahme`, rw.chapter === t.chapter && rw.btn === t.edit && rw.count === "", J(rw));
    const place = await s.ev("const d=r.getElementById('ag-ntkind'); const x=d.querySelector('.ag-ntx-sec').getBoundingClientRect(), tst=d.querySelector('.ag-ntk-test').getBoundingClientRect(); return x.bottom <= tst.top + 1");
    check(`${tag}: das Kapitel steht über "Testmeldung senden"`, place);
    // 1.146.1 (Wunsch des Nutzers 2026-12-05): "Ausnahmen bearbeiten" und "Testmeldung senden" sind gleich gross; am Handy stehen sie in einer Flucht
    const btns = await s.ev("const d=r.getElementById('ag-ntkind'); const q=(x) => { const b=x.getBoundingClientRect(); return { l: Math.round(b.left), w: Math.round(b.width), h: Math.round(b.height) }; }; return { ex: q(d.querySelector('[data-nt=\"ex-open\"]')), test: q(d.querySelector('.ag-ntk-test .ag-btn')), narrow: r.host.hasAttribute('narrow') }");
    check(`${tag}: "${t.edit}" und "Testmeldung senden" sind gleich breit und gleich hoch`, btns.ex.w === btns.test.w && btns.ex.h === btns.test.h, J(btns));
    if (btns.narrow) check(`${tag}: am Handy beginnen beide Knöpfe an derselben Stelle`, Math.abs(btns.ex.l - btns.test.l) <= 1, J(btns));

    // Das Fenster der Ausnahmen
    await s.tap('#ag-ntkind [data-nt="ex-open"]');
    await s.waitFor("return r.getElementById('ag-ntex').open && !!r.querySelector('#ag-ntex .ag-erow')");
    const win = () => s.ev(`const d=r.getElementById('ag-ntex'); const rows=[...d.querySelectorAll('.ag-erow')]; return { title: d.querySelector('h3.ag-ttl')?.textContent.trim(), tile: !!d.querySelector('h3.ag-ttl .ag-oav'),
      ids: rows.map((x) => x.dataset.ent), on: rows.filter((x) => x.getAttribute('aria-checked') === 'true').map((x) => x.dataset.ent), heads: [...d.querySelectorAll('.ag-ntx-head')].map((x) => x.textContent),
      chips: [...d.querySelectorAll('.ag-ntx-chips .ag-chip')].map((x) => x.textContent), search: !!d.querySelector('input[type=search][data-nt="ex-q"]'), side: rows.map((x) => x.querySelector('.ag-ntx-side')?.textContent || '') }`);
    let w = await win();
    check(`${tag}: Titel "${t.title}" mit Symbolkachel, Suchfeld, Pille "${t.only(0)}"`, w.title === t.title && w.tile && w.search && w.chips.includes(t.only(0)), J([w.title, w.chips]));
    check(`${tag}: nur Sensoren mit Batterie stehen in der Liste (8 von 10), je mit ihrem Wert; noch keine Überschrift`, w.ids.length === 8 && w.side.every((x) => /^\d+ %$/.test(x)) && !w.ids.includes("binary_sensor.garagentor") && w.heads.length === 0, J([w.ids, w.side]));
    check(`${tag}: der Sensor mit schwacher Batterie ist hervorgehoben`, await s.ev(`return r.querySelector('#ag-ntex .ag-erow[data-ent="${BAD}"] .ag-ntx-side').classList.contains('low')`));
    const order = w.ids;
    await s.tap(`#ag-ntex .ag-erow[data-ent="${BAD}"]`);
    await s.tap(`#ag-ntex .ag-erow[data-ent="${DOOR}"]`);
    w = await win();
    check(`${tag}: zwei Sensoren angekreuzt; die Zeilen bleiben an ihrem Platz, die Pille zählt mit`, J(w.on.sort()) === J([BAD, DOOR].sort()) && J(w.ids) === J(order) && w.chips.includes(t.only(2)), J([w.on, w.chips]));
    // Suche und Pille "Nur ausgeschlossene": nur die Liste wird neu gezeichnet, das Suchfeld behält den Fokus
    await s.ev("const i=r.querySelector('#ag-ntex [data-nt=\"ex-q\"]'); i.focus(); i.value='fenster'; i.dispatchEvent(new Event('input', { bubbles: true })); return 1");
    w = await win();
    check(`${tag}: Suche "fenster": nur die Fenster stehen da, der Fokus bleibt im Suchfeld`, w.ids.length > 0 && w.ids.every((id) => id.includes("fenster")) && (await s.ev("return r.activeElement?.dataset?.nt === 'ex-q'")), J(w.ids));
    await s.tap('#ag-ntex [data-nt="ex-q-clear"]');
    await s.ev(`[...r.querySelectorAll('#ag-ntex .ag-ntx-chips .ag-chip')].find((x) => x.dataset.filter === 'sel').click(); return 1`);
    w = await win();
    check(`${tag}: "${t.only(2)}": genau die zwei angekreuzten`, J(w.ids.sort()) === J([BAD, DOOR].sort()), J(w.ids));
    await s.ev(`[...r.querySelectorAll('#ag-ntex .ag-ntx-chips .ag-chip')].find((x) => x.dataset.filter === 'all').click(); return 1`);

    // Abbrechen mit geänderter Auswahl fragt nach; "Übernehmen" schreibt in den Entwurf der Seite
    await s.tap('#ag-ntex [data-nt="ex-cancel"]');
    check(`${tag}: "Abbrechen" mit geänderter Auswahl fragt nach`, await s.waitFor("return r.getElementById('ag-confirm').open", 3000));
    await s.tap('#ag-confirm [data-c="no"]');
    await s.waitFor("return !r.getElementById('ag-confirm').open");
    check(`${tag}: nach "Abbrechen" der Rückfrage ist das Fenster noch offen, die Auswahl steht`, await s.ev("return r.getElementById('ag-ntex').open && r.host.notify.exEdit.sel.size === 2"));
    await s.tap('#ag-ntex [data-nt="ex-apply"]');
    await s.waitFor("return !r.getElementById('ag-ntex').open");
    rw = await row();
    check(`${tag}: übernommen: die Zeile nennt "${t.count(2)}" und die Namen`, rw.count === t.count(2) && rw.text.includes("Fenster Bad") && rw.text.includes("Haustür"), J(rw));
    check(`${tag}: der Entwurf trägt die zwei Sensoren, gespeichert ist noch nichts`, J((await s.ev("return [...r.host.notify.draft.exclude.battery_low].sort()"))) === J([BAD, DOOR].sort()) && (await s.ev("return (r.host._data.notify.exclude?.battery_low || []).length")) === 0);

    // Erneut öffnen: die ausgeschlossenen stehen oben unter ihrer Überschrift
    await s.tap('#ag-ntkind [data-nt="ex-open"]');
    await s.waitFor("return r.getElementById('ag-ntex').open");
    w = await win();
    check(`${tag}: erneut geöffnet: "${t.headIn}" oben mit den zwei Sensoren, darunter "${t.headRest}"`, J(w.heads) === J([t.headIn, t.headRest]) && J(w.ids.slice(0, 2).sort()) === J([BAD, DOOR].sort()) && w.ids.length === 8, J([w.heads, w.ids]));
    await s.tap('#ag-ntex [data-nt="ex-cancel"]');
    await s.waitFor("return !r.getElementById('ag-ntex').open");

    // Übernehmen im Fenster der Meldung, Speichern auf der Seite
    await s.tap('#ag-ntkind [data-nt="kind-apply"]');
    await s.waitFor("return !r.getElementById('ag-ntkind').open");
    const card = await s.ev("const c=r.querySelector('.ag-ntk[data-ntk=\"battery_low\"]'); return c.innerText.replace(/\\n+/g, ' | ')");
    check(`${tag}: die Karte der Meldung nennt "${t.sum2}"`, card.includes(t.sum2), card);
    // 1.147.0 (Wunsch des Nutzers 2026-12-05): die Zahl der Ausnahmen steht als Pille auf den zwei Karten, auch "Keine"; ein Tipp öffnet die Ausnahmen
    const cardPills = await s.ev("return [...r.querySelectorAll('.ag-ntk')].map((c) => { const p=c.querySelector('.ag-ntk-ex'); const b=c.querySelector('[data-nt=\"test\"]'); return { kind: c.dataset.ntk, text: p ? p.textContent.trim() : null, has: !!p?.classList.contains('has'), left: p ? p.getBoundingClientRect().right <= b.getBoundingClientRect().left + 1 : null, row: p ? Math.abs((p.getBoundingClientRect().top + p.getBoundingClientRect().bottom) / 2 - (b.getBoundingClientRect().top + b.getBoundingClientRect().bottom) / 2) <= 2 : null }; })");
    const pb = cardPills.find((x) => x.kind === "battery_low"), pu = cardPills.find((x) => x.kind === "sensor_unavailable");
    check(`${tag}: Karte "Batterie schwach": Pille "${t.sum2}" (hervorgehoben) links von Play, auf derselben Höhe`, pb.text === t.sum2 && pb.has && pb.left && pb.row, J(pb));
    check(`${tag}: Karte "Sensor nicht erreichbar": Pille "${t.sum0}", nicht hervorgehoben`, pu.text === t.sum0 && !pu.has && pu.left && pu.row, J(pu));
    check(`${tag}: nur diese zwei Karten tragen die Pille`, cardPills.filter((x) => x.text !== null).length === 2, J(cardPills.map((x) => [x.kind, x.text])));
    await s.tap('.ag-ntk[data-ntk="sensor_unavailable"] .ag-ntk-ex');
    check(`${tag}: ein Tipp auf die Pille öffnet die Ausnahmen dieser Meldung`, await s.waitFor("return r.getElementById('ag-ntex').open && r.getElementById('ag-ntkind').open && r.host.notify.exEdit?.kind === 'sensor_unavailable'"));
    await s.tap('#ag-ntex [data-nt="ex-cancel"]');
    await s.waitFor("return !r.getElementById('ag-ntex').open");
    await s.tap('#ag-ntkind [data-nt="kind-cancel"]');
    await s.waitFor("return !r.getElementById('ag-ntkind').open");
    check(`${tag}: eine offene Änderung auf der Seite`, (await s.ev("return r.host.notify.dirtyCount()")) === 1);
    await s.tap('[data-nt="save"]');
    check(`${tag}: gespeichert`, await s.waitFor(`return r.querySelector('.ag-foot').innerText.includes(${J(t.saved)})`, 8000));
    const sent = await s.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/save_notify').at(-1).notify.exclude");
    check(`${tag}: der Server bekommt beide Listen, "Batterie schwach" mit den zwei Sensoren`, J([...sent.battery_low].sort()) === J([BAD, DOOR].sort()) && J(sent.sensor_unavailable) === "[]", J(sent));
    check(`${tag}: nach dem Speichern keine offene Änderung`, (await s.ev("return r.host.notify.dirtyCount()")) === 0);

    // Der Nachbau prüft wie der Server: nur Kennungen in fester Form, nur die zwei Meldungen
    const probe = await s.ev(`const h=r.host._hass; const one=(exclude) => h.callWS({ type: 'alarmageddon/save_notify', notify: { exclude } }).then(() => 'ok', (e) => e.code);
      return (async () => [await one({ battery_low: ['switch.licht'] }), await one({ battery_low: ['binary_sensor.x; color: red'] }), await one({ triggered: ['${BAD}'] }), await one({ battery_low: 'x' })])()`);
    check(`${tag}: Nachbau: fremde Kennungen, freier Text und andere Meldungen abgelehnt`, J(probe) === J(["invalid_format", "invalid_format", "invalid_format", "invalid_format"]), J(probe));

    // Statuskachel: der ausgeschlossene Sensor zählt nicht mehr
    await s.tap('[data-tab="overview"]');
    await s.page.waitForTimeout(400);
    const tileAfter = await tile();
    check(`${tag}: Statuskachel: die schwache Batterie des ausgeschlossenen Sensors zählt nicht mehr`, !tileAfter.toLowerCase().includes(t.low.toLowerCase()), tileAfter);
    check(`${tag}: in der Liste bleibt sein Zustand sichtbar (Batterie 19 %)`, await s.ev(`return r.host.list.rows().find((x) => x.id === "${BAD}").low === true`));

    // Sensoransicht: Pille, ein Tipp öffnet die Ausnahmen
    await s.waitFor(`return !!r.querySelector('[data-act="more"][data-entity="${BAD}"]')`);
    await s.tap(`[data-act="more"][data-entity="${BAD}"]`);
    await s.waitFor("return r.getElementById('ag-sensor').open && !!r.querySelector('#ag-sensor .ag-sv-meta')", 8000);
    const pills = await s.ev("return [...r.querySelectorAll('#ag-sensor .ag-sv-ex')].map((x) => x.textContent.trim())");
    check(`${tag}: Sensoransicht des ausgeschlossenen Sensors: Pille "${t.pill}"`, J(pills) === J([t.pill]), J(pills));
    const fits = await s.ev("const p=r.querySelector('#ag-sensor .ag-sv-ex').getBoundingClientRect(), d=r.getElementById('ag-sensor').getBoundingClientRect(); return p.right <= d.right + 1 && p.height < 34");
    check(`${tag}: die Pille passt in eine Zeile`, fits);
    await s.tap('#ag-sensor .ag-sv-ex');
    check(`${tag}: Tipp auf die Pille: Konfiguration › Meldungen mit dem Fenster der Meldung und den Ausnahmen`, await s.waitFor("return !r.getElementById('ag-sensor').open && r.host._tab === 'config' && r.host._sub === 'notify' && r.getElementById('ag-ntkind').open && r.getElementById('ag-ntex').open", 5000));
    await s.tap('#ag-ntex [data-nt="ex-cancel"]');
    await s.waitFor("return !r.getElementById('ag-ntex').open");
    await s.tap('#ag-ntkind [data-nt="kind-cancel"]');
    await s.waitFor("return !r.getElementById('ag-ntkind').open");
    check(`${tag}: nur ansehen hinterlässt keine offene Änderung`, (await s.ev("return r.host.notify.dirtyCount()")) === 0);

    // "Sensor nicht erreichbar": alle Sensoren stehen zur Wahl, eine eigene Liste
    await s.tap('[data-nt="edit"][data-kind="sensor_unavailable"]');
    await s.waitFor("return r.getElementById('ag-ntkind').open && !!r.querySelector('#ag-ntkind .ag-ntx-row')");
    await s.tap('#ag-ntkind [data-nt="ex-open"]');
    await s.waitFor("return r.getElementById('ag-ntex').open && !!r.querySelector('#ag-ntex .ag-erow')");
    w = await win();
    check(`${tag}: "Sensor nicht erreichbar": alle 10 Sensoren, nichts angekreuzt (eigene Liste)`, w.ids.length === 10 && w.on.length === 0, J([w.ids.length, w.on]));
    await s.tap('#ag-ntex [data-nt="ex-cancel"]');
    await s.waitFor("return !r.getElementById('ag-ntex').open");
    await s.tap('#ag-ntkind [data-nt="kind-cancel"]');
    await s.waitFor("return !r.getElementById('ag-ntkind').open");

    check(`${tag}: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
    await s.page.close();
  }
}
// 2.17.0 (beim Überarbeiten der Bilder gefunden): bei 1180 px Breite wurde die Kurzfassung der Karten mit der Pille der Ausnahmen auf einen Buchstaben je Zeile zerdrückt
for (const lang of ["de", "en"]) {
  const s = await open(browser, { lang, size: { width: 1180, height: 900 } });
  await s.tap('[data-tab="config"]');
  await s.tap('[data-sub="notify"]');
  await s.waitFor("return !!r.querySelector('.ag-ntk.has-ex')");
  const w = await s.ev("return [...r.querySelectorAll('.ag-ntk.has-ex')].map((c) => { const t=c.querySelector('.ag-wf-text'); const b=c.querySelector('.ag-wf-text b'); return { text: Math.round(t.getBoundingClientRect().width), line: b.getClientRects().length, out: c.querySelector('.ag-wf-btns').getBoundingClientRect().right <= c.getBoundingClientRect().right + 1 }; })");
  check(`${lang}/1180 px: Karten mit Ausnahmen behalten ihren Text breit (mindestens 150 px, Titel nicht zerdrückt), Knöpfe in der Karte`, w.length >= 2 && w.every((x) => x.text >= 150 && x.out), JSON.stringify(w));
  await s.page.close();
}
await browser.close();
done();
