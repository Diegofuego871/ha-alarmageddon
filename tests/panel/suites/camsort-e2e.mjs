// 2.52.0 (Wunsch des Nutzers 2027-01-01: "Ich möchte die Kameras sortieren können. Die gilt dann auch auf dem Dashboard"): Kameras im Fenster "Kameras" am
// Greifer umordnen. Die Reihenfolge gilt sofort und überall: Übersicht, Live-Streifen, Auswahl in Aktionen, Reiter des Films im Protokoll.
import { check, done, launch, open, outDir } from "../lib.mjs";

const J = JSON.stringify;
const browser = await launch();
const START = ["camera.eingang", "camera.garten", "camera.einfahrt", "camera.flur"];
const GRIP = '#ag-camlist [data-cam="grip"]';

for (const mobile of [false, true]) {
  const tag = mobile ? "Handy" : "Desktop";
  const s = await open(browser, { mobile, query: "&cams=1" });
  const rows = () => s.ev(`return [...r.querySelectorAll('${GRIP}')].map((x) => x.dataset.id)`);
  const sent = () => s.sim('return window.__camCalls.filter((c) => c.type === "alarmageddon/save_cameras").map((c) => c.cameras)');
  const tiles = () => s.ev("return [...r.querySelectorAll('.ag-camtile')].map((x) => x.dataset.id)");
  const mid = (sel) => s.ev(`const b=r.querySelector(${J(sel)}).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, top: b.top, bottom: b.bottom }`);
  const grip = (id) => `${GRIP}[data-id="${id}"]`;
  const fire = (id, type, y) => s.ev(`const g=r.querySelector(${J(grip(id))}); g.dispatchEvent(new PointerEvent(${J(type)}, { bubbles: true, composed: true, cancelable: true, pointerId: 7, pointerType: ${J(mobile ? "touch" : "mouse")}, button: 0, clientX: 300, clientY: ${y} })); return 1`);
  const drag = async (id, to, end = "pointerup") => {
    await fire(id, "pointerdown", (await mid(grip(id))).y);
    await fire(id, "pointermove", to);
    await fire(id, end, to);
  };
  const row = (id) => s.ev(`const b=r.querySelector(${J(grip(id))}).closest('.ag-camli').getBoundingClientRect(); return { top: b.top, bottom: b.bottom }`);

  await s.tap('[data-list-layout="cameras"]');
  await s.waitFor("return r.querySelectorAll('.ag-camtile').length === 4");
  check(`${tag}: am Anfang wie gespeichert`, J(await tiles()) === J(START), J(await tiles()));
  await s.tap('[data-tab="config"]');
  await s.tap('[data-sub="system"]');
  await s.waitFor("return !!r.querySelector('.ag-cams')");
  await s.tap('.ag-cams [data-cam="open"]');
  await s.waitFor("return r.getElementById('ag-camlist').open && r.querySelectorAll('#ag-camlist .ag-camli img').length === 4");
  check(`${tag}: jede Zeile hat ganz rechts einen Greifer mit grosser Trefferfläche, neben dem Namen`, await s.ev(`return [...r.querySelectorAll('${GRIP}')].every((g) => { const b=g.getBoundingClientRect(), w=g.closest('.ag-camli').getBoundingClientRect(), range=document.createRange(); range.selectNodeContents(g.closest('.ag-camli').querySelector('b')); const n=range.getBoundingClientRect(); return b.width >= 44 && b.height >= 44 && Math.abs(b.right - w.right) <= 1 && n.width > 20 && n.right <= b.left + 1 && ${mobile ? "b.top - w.top < 20 && b.top < n.bottom" : "Math.abs(b.top + b.height / 2 - w.top - w.height / 2) < 4"} && getComputedStyle(g).touchAction === 'none' && g.getAttribute('aria-label').includes(' verschieben: '); })`));
  check(`${tag}: darunter steht, wie es geht und wo es gilt`, await s.ev("return r.querySelector('#ag-camlist .ag-camsort').textContent === 'Ziehen, um die Reihenfolge zu ändern. Sie gilt überall, auch in der Übersicht.'"));
  check(`${tag}: nichts läuft seitlich über`, await s.ev("const b=r.querySelector('#ag-camlist .ag-dlg-body'); return b.scrollWidth <= b.clientWidth"));

  // ----- Ziehen: die letzte Kamera an die erste Stelle -----
  await s.ev("r.__imgs = [...r.querySelectorAll('#ag-camlist .ag-camli img')]; r.__load = r.host._loading; return 1");
  await fire("camera.flur", "pointerdown", (await mid(grip("camera.flur"))).y);
  const to = (await row("camera.eingang")).top + 6;
  await fire("camera.flur", "pointermove", to);
  await s.ev("r.host.cameras.refreshList(); return 1"); // ein neuer Stand während des Ziehens zeichnet nichts neu
  const during = await s.ev("const box=r.querySelector('.ag-camlis'); const line=box.querySelector('.ag-col-drop'); const d=box.querySelector('.ag-camli.drag'); return { line: !!line && !line.hidden, top: line && Math.abs(line.getBoundingClientRect().top - box.querySelector('.ag-camli').getBoundingClientRect().top) < 4, drag: d?.querySelector('[data-cam=\"grip\"]').dataset.id }");
  check(`${tag}: beim Ziehen ist die Zeile hervorgehoben, eine Linie zeigt die Stelle, die Reihenfolge ist noch die alte`, during.line && during.top && during.drag === "camera.flur" && J(await rows()) === J(START), J(during));
  await s.page.screenshot({ path: `${outDir}camsort-${mobile ? "mobile" : "desktop"}.png` });
  await fire("camera.flur", "pointerup", to);
  const first = ["camera.flur", "camera.eingang", "camera.garten", "camera.einfahrt"];
  check(`${tag}: losgelassen: die Kamera steht an erster Stelle`, J(await rows()) === J(first), J(await rows()));
  check(`${tag}: der Server bekommt die ganze Liste in der neuen Reihenfolge, sonst unverändert`, await (async () => { const [c] = await sent(); return J(c.map((x) => x.entity_id)) === J(first) && c.find((x) => x.entity_id === "camera.eingang").sensors.length > 0 && c.every((x) => "check" in x && "past" in x && "all" in x); })(), J(await sent()));
  await s.waitFor("return r.host.cameras.order === null");
  check(`${tag}: kein Bild wurde neu aufgebaut, nichts lädt neu, der Greifer hat den Fokus`, J(await rows()) === J(first) && await s.ev("const now=[...r.querySelectorAll('#ag-camlist .ag-camli img')]; return now.length === 4 && now.every((x) => r.__imgs.includes(x)) && !r.querySelector('#ag-camlist .drag, #ag-camlist .sorting, #ag-camlist .ag-col-drop') && r.activeElement?.dataset.id === 'camera.flur'"));

  // ----- Tastatur: eine Stelle nach unten, am oberen Ende geschieht nichts -----
  await s.ev(`r.querySelector(${J(grip("camera.flur"))}).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, composed: true, cancelable: true })); return 1`);
  check(`${tag}: Pfeil hoch an der ersten Stelle ändert und speichert nichts`, J(await rows()) === J(first) && (await sent()).length === 1);
  await s.ev(`r.querySelector(${J(grip("camera.flur"))}).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, composed: true, cancelable: true })); return 1`);
  const second = ["camera.eingang", "camera.flur", "camera.garten", "camera.einfahrt"];
  check(`${tag}: Pfeil runter schiebt sie eine Stelle tiefer, der Fokus bleibt`, J(await rows()) === J(second) && await s.ev("return r.activeElement?.dataset.id === 'camera.flur'"), J(await rows()));
  await s.waitFor("return r.host.cameras.order === null");

  // ----- Abbruch und eigene Stelle: nichts ändert sich -----
  await drag("camera.garten", (await row("camera.eingang")).top + 4, "pointercancel");
  await drag("camera.garten", (await mid(grip("camera.garten"))).y + 5);
  check(`${tag}: ein abgebrochenes Ziehen und eines an die eigene Stelle ändern nichts`, J(await rows()) === J(second) && (await sent()).length === 2 && await s.ev("return !r.querySelector('#ag-camlist .drag, #ag-camlist .ag-col-drop')"));

  // ----- Speichern scheitert: die alte Reihenfolge steht wieder da, mit Meldung -----
  await s.ev("const h=r.host._hass; r.__ws = h.callWS; h.callWS = (m) => (m.type === 'alarmageddon/save_cameras' ? Promise.reject({ code: 'x', message: 'kaputt' }) : r.__ws.call(h, m)); r.__hass = h; return 1");
  await drag("camera.einfahrt", (await row("camera.eingang")).top + 4);
  check(`${tag}: lässt es sich nicht speichern, steht die alte Reihenfolge wieder da`, await s.waitFor(`return ${J(second)}.join() === [...r.querySelectorAll('${GRIP}')].map((x) => x.dataset.id).join() && r.host.cameras.order === null`), J(await rows()));
  await s.ev("r.__hass.callWS = r.__ws; r.host._hass.callWS = r.__ws; return 1");
  // Gleich zweimal: es zählt die letzte
  await drag("camera.einfahrt", (await row("camera.eingang")).top + 4);
  await drag("camera.garten", (await row("camera.einfahrt")).top + 4);
  const last = ["camera.garten", "camera.einfahrt", "camera.eingang", "camera.flur"];
  check(`${tag}: zweimal rasch nacheinander: es gilt die letzte`, await s.waitFor("return r.host.cameras.order === null") && J(await rows()) === J(last), J(await rows()));
  await s.tap('#ag-camlist .ag-dlg-x, #ag-camlist [data-cam="close"]');

  // ----- Überall dieselbe Reihenfolge -----
  await s.tap('[data-tab="overview"]');
  check(`${tag}: die Übersicht zeigt die Kameras in der neuen Reihenfolge`, await s.waitFor(`return ${J(last)}.join() === [...r.querySelectorAll('.ag-camtile')].map((x) => x.dataset.id).join()`), J(await tiles()));
  await s.tap('.ag-camtile[data-id="camera.eingang"]');
  check(`${tag}: im Live-Fenster ebenso`, await s.waitFor(`const ids=[...r.querySelectorAll('#ag-camlive .ag-camstrip > button')].map((x) => x.dataset.id); return ids.length > 1 && ids.join() === ${J(last)}.filter((x) => ids.includes(x)).join()`), await s.ev("return r.querySelector('#ag-camlive').innerHTML.replace(/src=\"[^\"]*\"/g, '').slice(-900)"));
  await s.ev("r.host._closeDialog('ag-camlive'); return 1");
  // Auswahl der Kameras in der Aktion "Kamerabilder ans Handy"
  await s.tap('[data-tab="config"]');
  await s.tap('[data-sub="actions"]');
  const index = await s.ev("return r.host._system('e_haus').workflows.away.findIndex((x) => x.type === 'camera')");
  await s.waitFor("return !!r.querySelector('.ag-wf-main > .ag-wf-step [data-wf=\"edit\"]')");
  await s.tap(`.ag-wf-main > .ag-wf-step [data-wf="edit"][data-index="${index}"]`);
  await s.waitFor("return r.getElementById('ag-step').open && !!r.querySelector('#ag-step [data-wf=\"cam-which\"]')");
  await s.tap('#ag-step [data-wf="cam-which"][data-value="pick"]');
  check(`${tag}: in der Auswahl der Aktion ebenso`, await s.waitFor(`return ${J(last)}.join() === [...r.querySelectorAll('#ag-step [data-wf="cam-pick"]')].map((x) => x.dataset.id).join()`), await s.ev("return [...r.querySelectorAll('#ag-step [data-wf=\"cam-pick\"]')].map((x) => x.dataset.id).join()"));
  check(`${tag}: keine Fehler`, !s.errors.length, s.errors.join(" | "));
  await s.page.close();
}

// Nur eine Kamera: nichts zu sortieren, kein Greifer und kein Hinweis
{
  const s = await open(browser, { query: "&cams=1" });
  await s.ev("r.host._system().cameras = r.host._system().cameras.slice(0, 1); r.host.cameras.openList(); return 1").catch(() => {});
  check("eine Kamera: kein Greifer, kein Hinweis", await s.waitFor("return r.getElementById('ag-camlist').open && r.querySelectorAll('#ag-camlist .ag-camli').length === 1 && !r.querySelector('#ag-camlist [data-cam=\"grip\"], #ag-camlist .ag-camsort')"));
  await s.page.close();
}

await browser.close();
done();
