// 2.51.0 (Vorgabe des Nutzers 2027-01-01): "Kamerabilder ans Handy" ist eine Aktion, keine Einstellung der Kameras mehr. In der Auswahl steht sie unter der
// Überschrift "Kameraaktionen", nur mit einer Kamera in der Anlage, in jeder Phase und in Gruppen; Kameras, Anzahl, Abstand, "Jedes Bild behalten" und
// Empfänger sind wählbar. Dazu der Hinweis im Kapitel "Kameras", das Testbild, der Testlauf, das Protokoll und der Selbsttest. Desktop und Handy.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
const J = JSON.stringify;
const ZONES = ["main", "after", "armed", "arming", "entry", "disarmed", "report"];
const KINDS = "return [...r.querySelectorAll('#ag-step [data-kind]')].map((b) => b.dataset.kind)";

async function actions(s) {
  await s.tap('[data-tab="config"]');
  await s.tap('[data-sub="actions"]');
  await s.waitFor("return !!r.querySelector('.ag-wf-main')");
}
// Alle Befehle mitschreiben, die das Panel schickt
const record = (s) => s.ev("window.__ws = []; const h=r.host._hass; const c=h.callWS.bind(h); h.callWS = (m) => { window.__ws.push(JSON.parse(JSON.stringify(m))); return c(m); }; return 1");
const idle = (s) => s.waitFor("return !r.querySelector('.ag-root').classList.contains('ag-ldwrap')", 8000);
const inside = (s, sel) => s.ev(`const c=r.querySelector('#ag-step').getBoundingClientRect(); return [...r.querySelectorAll('${sel}')].every((e) => { const b=e.getBoundingClientRect(); return !b.width || (b.left >= c.left - 1 && b.right <= c.right + 1); })`);

const runs = [false, true].map(async (mobile) => {
  const tag = mobile ? "Handy" : "Desktop";

  // ----- Ohne Kamera: nichts davon zu sehen -----
  {
    const s = await open(browser, { mobile, query: "&cams=new" });
    await actions(s);
    await s.tap(".ag-wf-main > .ag-wf-plus .ag-wf-add");
    await s.waitFor("return r.getElementById('ag-step').open");
    const kinds = await s.ev(KINDS);
    check(`${tag}: ohne Kamera gibt es die Aktion und ihre Überschrift nicht`, kinds.length > 5 && !kinds.includes("camera") && await s.ev("return !r.querySelector('#ag-step .ag-kindcams')"), J(kinds));
    await s.ev("r.getElementById('ag-step').close(); return 1");
    await s.tap('[data-sub="system"]');
    await s.waitFor("return !!r.querySelector('.ag-cams')");
    check(`${tag}: ohne Kamera steht im Kapitel "Kameras" kein Hinweis auf die Aktion`, await s.ev("return !r.querySelector('.ag-camsilent')"));
    // Die erste Kamera: sie schickt von selbst nichts, der Hinweis führt zu den Aktionen
    await s.tap('.ag-cams [data-cam="add"]');
    for (const id of ["camera.eingang", "camera.garten"]) await s.tap(`[data-cam="pick"][data-id="${id}"]`);
    await s.tap('[data-cam="add-go"]');
    await s.waitFor("return r.querySelector('#ag-camlist').open && r.querySelectorAll('.ag-camli').length === 2");
    await idle(s);
    // Testbild ohne Aktion: die Empfänger der Alarmmeldung sind ein Vorschlag, kein "Im Alarm"
    await s.tap('[data-cam="edit"][data-id="camera.garten"]');
    await s.tap('#ag-camedit [data-cam="test"]');
    check(`${tag}: Testbild ohne Aktion: der Text sagt es, niemand trägt die Pille "Im Alarm"`, await s.waitFor("const d=r.querySelector('#ag-camtest'); return d.open && d.textContent.includes('Noch schickt keine Aktion Bilder ans Handy') && !d.querySelector('.ag-campill') && d.querySelectorAll('.ag-camsen.on').length === 2"));
    await s.ev("for (const id of ['ag-camtest', 'ag-camedit', 'ag-camlist']) r.getElementById(id).close(); return 1");
    check(`${tag}: mit Kamera, aber ohne Aktion: Hinweis im Kapitel, nichts ragt hinaus`, await s.waitFor("const n=r.querySelector('.ag-cams .ag-camsilent'); if (!n) return false; const c=r.querySelector('.ag-cams').getBoundingClientRect(), b=n.getBoundingClientRect(); return n.innerText.includes('Noch schickt keine Aktion Bilder ans Handy.') && b.left >= c.left && b.right <= c.right && b.bottom <= c.bottom"));
    await s.tap('.ag-camsilent [data-cam="to-actions"]');
    check(`${tag}: der Hinweis führt zu den Aktionen`, await s.waitFor("return !!r.querySelector('.ag-wf-main') && r.querySelector('[data-sub=\"actions\"]').classList.contains('on')"));
    await s.tap(".ag-wf-main > .ag-wf-plus .ag-wf-add");
    check(`${tag}: jetzt bietet die Auswahl die Aktion an`, await s.waitFor("return !!r.querySelector('#ag-step .ag-kindcams [data-kind=\"camera\"]')"));
    check(`${tag}: keine Fehler (ohne Kamera)`, !s.errors.length, s.errors.join(" | "));
    await s.ctx.close();
  }

  const s = await open(browser, { mobile, query: "&cams=1" });
  await actions(s);
  await record(s);

  // ----- Nach dem Update steht sie hinter der Alarmmeldung -----
  check(`${tag}: Karte mit Name und Kurzfassung`, await s.ev("const c=r.querySelectorAll('.ag-wf-main > .ag-wf-step')[1]; return c.querySelector('.ag-wf-text b').textContent === 'Kamerabilder ans Handy' && c.querySelector('.ag-t2').textContent === 'Kameras des Sensors · 3 Bilder alle 3 s' && !c.querySelector('.ag-waitpill')"),
    await s.ev("return r.querySelectorAll('.ag-wf-main > .ag-wf-step')[1]?.innerText"));

  // ----- Auswahl: in jeder Liste unter "Kameraaktionen" -----
  for (const zone of ZONES) {
    await s.ev(`r.host.actions.openPicker(0, ${J(zone)}); return 1`);
    const ok = await s.ev("const d=r.getElementById('ag-step'); const c=d.querySelector('.ag-kindcams'); return !!c && c.querySelector('.ag-sec-t').textContent === 'Kameraaktionen' && [...c.querySelectorAll('[data-kind]')].map((b) => b.dataset.kind).join() === 'camera' && d.querySelectorAll('[data-kind=\"camera\"]').length === 1 && d.querySelector('.ag-kinds').nextElementSibling === c");
    await s.tap('#ag-step [data-kind="camera"]');
    const hint = await s.ev("return r.querySelector('#ag-step .ag-camspan').textContent");
    const want = { main: "Löst im Alarm ein weiterer Sensor aus", entry: "die zum auslösenden Sensor gehören.", report: "die zum auslösenden Sensor gehören." }[zone] || "von allen Kameras dieser Anlage";
    check(`${tag}: ${zone}: die Aktion steht unter "Kameraaktionen", "Automatisch" erklärt, welche Kameras es sind`, ok && hint.includes(want), hint);
    await s.tap('#ag-step [data-wf="apply"]');
    await s.waitFor("return !r.getElementById('ag-step').open");
  }
  // "Immer aktiv" kennt nur den stillen Alarm und den Alarm selbst; in einer Gruppe gilt dasselbe
  await s.ev("const a=r.host.actions; a._setSteps([{ type: 'group', mode: 'count', count: 2, seconds: 60, wait: false, steps: [] }, ...a.steps('main')], 'main'); a.render(); a.openPicker(0, 'main:0'); return 1");
  check(`${tag}: in einer Gruppe steht sie auch`, (await s.ev(KINDS)).includes("camera"));
  await s.ev("r.getElementById('ag-step').close(); const a=r.host.actions; a._setSteps(a.steps('main').slice(1), 'main'); a.render(); return 1");
  check(`${tag}: nach dem Ziehen gilt sie in jeder Phase`, await s.ev(`return ${J(ZONES)}.every((z) => r.host.actions.zoneKinds(z).includes('camera'))`));

  // ----- Fenster -----
  await s.tap('.ag-wf-main > .ag-wf-step [data-wf="edit"][data-index="2"]');
  await s.waitFor("return r.getElementById('ag-step').open");
  const q = (sel) => s.ev(`const e=r.querySelector('#ag-step ${sel}'); return e ? e.textContent.trim() : null`);
  check(`${tag}: drei Kapitel: Kameras, Bilder pro Kamera, Empfänger`, (await s.ev("return [...r.querySelectorAll('#ag-step .ag-sec-t')].map((h) => h.textContent).join()")) === "Kameras,Bilder pro Kamera,Empfänger");
  check(`${tag}: das letzte von 3 Bildern im Abstand von 3 s kommt nach 6 s`, (await q(".ag-camstep .ag-camspan")) === "Das letzte Bild kommt nach rund 6 s.");
  check(`${tag}: Anzahl und Abstand stehen in je einer Zeile`, await s.ev("return [...r.querySelectorAll('#ag-step .ag-camstep .ag-seg')].every((g) => new Set([...g.children].map((b) => Math.round(b.getBoundingClientRect().top))).size === 1)"));
  check(`${tag}: Empfänger sind die der Alarmmeldung dieses Ablaufs`, (await q(".ag-rpills")) === "leo" && (await s.ev("return r.querySelector('#ag-step').textContent.includes('Empfänger der Alarmmeldung:')")));
  await s.tap('#ag-step [data-key="camImages"][data-value="1"]');
  check(`${tag}: ein einziges Bild: kein Abstand`, await s.ev("return !r.querySelector('#ag-step [data-key=\"camGap\"]') && !r.querySelector('#ag-step .ag-camstep .ag-camspan')"));
  await s.tap('#ag-step [data-key="camImages"][data-value="10"]');
  await s.tap('#ag-step [data-key="camGap"][data-value="30"]');
  check(`${tag}: 10 Bilder alle 30 s: das letzte nach 4,5 Minuten`, /nach rund 4 min 30 s/.test(await q(".ag-camstep .ag-camspan")), await q(".ag-camstep .ag-camspan"));
  await s.tap('#ag-step [data-wf="cam-which"][data-value="pick"]');
  check(`${tag}: "Auswahl": die vier Kameras der Anlage, keine gewählt`, await s.ev("const l=[...r.querySelectorAll('#ag-step [data-wf=\"cam-pick\"]')]; return l.map((b) => b.dataset.id).join() === 'camera.eingang,camera.garten,camera.einfahrt,camera.flur' && l.every((b) => b.getAttribute('aria-checked') === 'false')"));
  await s.tap('#ag-step [data-wf="apply"]');
  check(`${tag}: ohne gewählte Kamera geht es nicht weiter`, (await q(".ag-dlg-err")) === "Wähle mindestens eine Kamera." && await s.ev("return r.getElementById('ag-step').open"));
  for (const id of ["camera.garten", "camera.eingang", "camera.flur", "camera.flur"]) await s.tap(`#ag-step [data-wf="cam-pick"][data-id="${id}"]`);
  await s.tap('#ag-step [data-wf="cam-keep"]');
  await s.tap('#ag-step [data-wf="nt-tgt-own"]');
  await s.ev("const e=r.querySelector('#ag-step [data-wf=\"nt-tgt-add\"]'); e.value='notify.mobile_app_partnerin'; e.dispatchEvent(new Event('input', { bubbles: true })); return 1");
  await s.tap('#ag-step [data-wf="nt-tgt-del"][data-target="notify.mobile_app_leo"]');
  check(`${tag}: nichts ragt aus dem Fenster`, await inside(s, "#ag-step .ag-step-ed *"));
  await s.tap('#ag-step [data-wf="apply"]');
  await s.waitFor("return !r.getElementById('ag-step').open");
  check(`${tag}: die Karte nennt Kameras, Zahl, Abstand und dass jedes Bild bleibt`, await s.ev("return r.querySelectorAll('.ag-wf-main > .ag-wf-step')[2].querySelector('.ag-t2').textContent === 'Garten, Eingang · 10 Bilder alle 30 s · jedes bleibt stehen'"),
    await s.ev("return r.querySelectorAll('.ag-wf-main > .ag-wf-step')[2].querySelector('.ag-t2').textContent"));

  // ----- Speichern: genau das Format des Servers, danach gilt nichts als geändert -----
  await s.tap('[data-wf="save"]');
  check(`${tag}: gespeichert`, await s.waitFor("return window.__ws.some((m) => m.type === 'alarmageddon/save_workflows')"));
  const sent = await s.ev("return window.__ws.find((m) => m.type === 'alarmageddon/save_workflows')");
  const plain = { type: "camera", cameras: [], images: 3, gap: 3, keep: false };
  check(`${tag}: der Server bekommt die Aktion mit allen Angaben`, J(sent.workflows.away[2]) === J({ type: "camera", cameras: ["camera.garten", "camera.eingang"], images: 10, gap: 30, keep: true, targets: ["notify.mobile_app_partnerin"] }), J(sent.workflows.away[2]));
  check(`${tag}: in den anderen Phasen steht sie mit den Vorgaben`, ["after", "armed", "arming", "entry", "disarmed", "report"].every((z) => J(sent[`workflows_${z}`].away[0]) === J(plain)), J(sent.workflows_entry));
  await idle(s);
  check(`${tag}: nach dem Laden ist nichts offen`, await s.waitFor("return r.host.actions.dirtyCount() === 0 && r.querySelectorAll('.ag-wf-main > .ag-wf-step')[2]?.querySelector('.ag-t2').textContent.startsWith('Garten, Eingang')", 8000));

  // ----- Eine gewählte Kamera gehört nicht mehr zur Anlage -----
  await s.sim("const c=window.__systems.find((x) => x.entry_id === 'e_haus'); c.cameras = c.cameras.filter((x) => x.entity_id !== 'camera.garten'); return 1");
  await s.ev("r.host._fetch(); return 1");
  await s.waitFor("return r.host.cameras.list('e_haus').length === 3");
  await s.tap('.ag-wf-main > .ag-wf-step [data-wf="edit"][data-index="2"]');
  await s.waitFor("return r.getElementById('ag-step').open");
  check(`${tag}: eine entfernte Kamera steht weiter da, mit Hinweis, und lässt sich abwählen`, (await s.ev("const b=r.querySelector('#ag-step [data-id=\"camera.garten\"]'); return b?.querySelector('.ag-campill.warn')?.textContent")) === "Nicht mehr in der Anlage");
  await s.tap('#ag-step [data-wf="cam-pick"][data-id="camera.garten"]');
  check(`${tag}: abgewählt ist sie weg`, await s.ev("return !r.querySelector('#ag-step [data-id=\"camera.garten\"]') && r.host.actions.edit.form.cams.join() === 'camera.eingang'"));
  await s.ev("r.getElementById('ag-step').close(); return 1");

  // ----- Testlauf: was eine Kamera nicht lieferte, steht am Schritt -----
  await s.sim("window.__trfail = { 'alarm:1': { reason: 'camera', entity: 'camera.eingang' }, 'alarm:2': { reason: 'no_camera', entity: null } }; window.__trms = 20; return 1");
  await s.tap('[data-wf="test"]');
  await s.waitFor("return r.getElementById('ag-testrun').open");
  await s.tap('#ag-testrun [data-wf="tp-go"]');
  check(`${tag}: Testlauf: "Kamera Eingang: Kein Bild erhalten"`, await s.waitFor("return r.getElementById('ag-testrun').textContent.includes('Kamera Eingang: Kein Bild erhalten')", 15000));
  check(`${tag}: Testlauf: ohne passende Kamera steht das da`, await s.waitFor("return r.getElementById('ag-testrun').textContent.includes('Keine passende Kamera in dieser Anlage')", 15000));
  await s.ev("r.getElementById('ag-testrun').close(); return 1");

  // ----- Protokoll -----
  await s.tap('[data-tab="log"]');
  await s.waitFor("return !!r.querySelector('.ag-inc .ag-tag.cam')");
  await s.tap(".ag-inc:has(.ag-tag.cam) .ag-inc-head");
  check(`${tag}: im Ablauf eines Alarms steht die Aktion mit ihren Angaben`, await s.waitFor("return [...r.querySelectorAll('.ag-seq-item')].some((li) => /Kamerabilder ans Handy/.test(li.textContent) && /Kameras des Sensors · 3 Bilder alle 3 s/.test(li.textContent))"));

  // ----- Selbsttest -----
  const place = { area: "workflow", list: "alarm", trigger: "away", step: 2 };
  await s.sim("window.__selftest = { ...window.__selftest, problems: [" +
    `{ key: 'a', code: 'camera_gone', entry_id: 'e_haus', entity_id: 'camera.garten', role: 'camera', reason: 'gone', subject: 'camera.garten', kind: 'config', places: [${J(place)}] },` +
    `{ key: 'b', code: 'camera_gone', entry_id: 'e_garage', reason: 'none', subject: '', kind: 'config', places: [${J({ ...place, trigger: "home" })}] }] }; return 1`);
  await s.ev("r.host._fetch(); return 1");
  await s.waitFor("return r.host.selftest.data?.problems?.length === 2");
  await s.ev("const t=r.host.selftest; t.opened = new Set(['a', 'b']); t.open(); return 1");
  const st = await s.ev("return [...r.querySelectorAll('dialog[open] .ag-st-item')].map((x) => x.innerText.replace(/\\s+/g, ' '))");
  check(`${tag}: Selbsttest: die fehlende Kamera mit Name und Stelle, gelb (der Alarm ist nicht betroffen)`, st.some((x) => x.includes("Eine Aktion findet ihre Kamera nicht") && x.includes("Es fehlt: Kamera Garten (camera.garten).") && x.includes("Schritt 2")) && await s.ev("return !r.querySelector('dialog[open] .ag-st-item.err')"), J(st));
  check(`${tag}: Selbsttest: eine Anlage ganz ohne Kamera hat ihren eigenen Satz`, st.some((x) => x.includes("Die Anlage hat gar keine Kamera.")), J(st));
  check(`${tag}: keine Fehler`, !s.errors.length, s.errors.join(" | "));
  await s.ctx.close();
});
await Promise.all(runs);
await browser.close();
done();
