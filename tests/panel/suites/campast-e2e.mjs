// PastVision im Live-Fenster mit allen Kameras zugleich (2.53.0, Wunsch des Nutzers 2027-01-01: "Wenn man hier PastVision aktiviert, sollen alle Kameras gespeichert
// werden. Im grossen Bild ist die jeweils gewählte Kamera zu sehen, klein läuft es aber parallel auch bei den anderen Kameras mit. Exportiert wird immer die gerade
// gewählte Kamera"). Die übrige Bedienung des Films prüft camlive-e2e.mjs.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
const J = JSON.stringify;
const LIVE = "#ag-camlive";
const calls = (s, type) => s.sim(`return window.__camCalls.filter((c) => c.type === "alarmageddon/${type}")`);
const download = async (s, sel) => (await Promise.all([s.page.waitForEvent("download", { timeout: 6000 }).catch(() => null), s.tap(sel)]))[0]?.suggestedFilename() || "";
// Was jedes kleine Bild zeigt, in Millisekunden vor dem Holen (null: "Kein Bild"), und der Moment des grossen
const tiles = (s) => s.ev(`const c=r.host.cameras; const f=[...r.host.film.films.values()].find((x) => x.record.held); return { big: f?.ms, cam: f?.cam, small: Object.fromEntries([...r.querySelectorAll('${LIVE} [data-past-box]')].map((b) => {
  const shot = c.past?.cameras.find((x) => x.camera === b.dataset.pastBox)?.images.find((i) => i.url === b.firstElementChild.getAttribute('src'));
  return [b.dataset.pastBox.slice(7), b.querySelector('.ag-cam-msg').hidden ? shot?.ms ?? 'nichts' : null]; })) }`);
const same = (t, names) => names.every((n) => t.small[n] === t.big);
const settled = async (s, names) => { for (let k = 0; k < 40; k += 1) { const t = await tiles(s); if (same(t, names)) return t; await s.page.waitForTimeout(50); } return tiles(s); };
const ALL = ["eingang", "garten", "einfahrt", "flur"];

await Promise.all([false, true].map(async (mobile) => {
  const tag = mobile ? "Handy" : "Desktop";
  const s = await open(browser, { mobile, query: "&cams=1", prefs: { "@alarmageddon_view": J({ desktop: { layout: "cameras" }, mobile: { layout: "cameras" } }) } });
  if (!(await s.ev("return !!r.querySelector('.ag-camtile')"))) await s.tap('[data-list-layout="cameras"]');
  await s.tap('.ag-camtile[data-id="camera.eingang"]');
  await s.waitFor(`return !r.querySelector('${LIVE} .big [data-cam-ok].live').hidden`);
  check(`${tag}: vorher zeigen die kleinen Bilder das von jetzt, ohne Zeichen von PastVision`, await s.ev(`const d=r.querySelector('${LIVE}'); return d.querySelectorAll('.ag-camth [data-cam-box]').length === 4 && !d.querySelector('[data-past-box], .past')`));

  check(`${tag}: zwischen "Alle Kameras" und den kleinen Bildern ist Luft`, await s.ev(`const d=r.querySelector('${LIVE} [data-cam-strip]'); return d.children[1].getBoundingClientRect().top - d.children[0].getBoundingClientRect().bottom >= 10`));

  // ----- Alle zugleich -----
  await s.tap(`${LIVE} [data-cam="past"]`);
  await s.waitFor(`return !!r.querySelector('${LIVE} .ag-film.held')`);
  let t = await settled(s, ALL);
  check(`${tag}: ein Tipp holt alle vier Kameras mit einem einzigen Aufruf, jede steht 30 Sekunden zurück`, (await calls(s, "hold_cameras")).length === 1 && t.big === -30000 && same(t, ALL), J(t));
  check(`${tag}: jedes kleine Bild trägt das Zeichen von PastVision, keines gilt als Bild von jetzt`, await s.ev(`const d=r.querySelector('${LIVE}'); return d.querySelectorAll('.ag-camth .ag-cam-b.past svg').length === 4 && !d.querySelector('.ag-camth [data-cam-box]')`));
  check(`${tag}: kleine Bilder, grosses Bild und Knöpfe zum Herunterladen sind zusammen zu sehen, ohne zu scrollen`, await s.waitFor(`const d=r.querySelector('${LIVE}'); return ['.ag-camstrip', '.ag-film-img', '[data-film-act="play"]', '[data-film-act="film"]'].every((x) => { const q=d.querySelector(x).getBoundingClientRect(); return q.height > 0 && q.top >= 0 && q.bottom <= innerHeight; })`));
  check(`${tag}: der Knopf zum Schliessen des Fensters verdeckt kein kleines Bild`, await s.waitFor(`const d=r.querySelector('${LIVE}'); const x=d.querySelector('.ag-dlg-x button, button.ag-dlg-x, .ag-dlg-x').getBoundingClientRect(); return [...d.querySelectorAll('.ag-camth')].every((b) => { const q=b.getBoundingClientRect(); return q.right <= x.left || q.left >= x.right || q.bottom <= x.top || q.top >= x.bottom; })`));
  check(`${tag}: über dem Film steht, welche Kamera er zeigt`, await s.ev(`return r.querySelector('${LIVE} .ag-campast-n').textContent === 'Eingang'`));
  await s.sim("window.__camFetches = []");
  for (let k = 0; k < 3; k += 1) await s.tap(`${LIVE} [data-film-act="next"]`);
  t = await settled(s, ALL);
  check(`${tag}: blättern: alle gehen mit`, t.big === -27000 && same(t, ALL), J(t));
  await s.ev(`const e=r.querySelector('${LIVE} .ag-film-range'); e.value = 20; e.dispatchEvent(new Event('input', { bubbles: true }))`);
  t = await settled(s, ALL);
  check(`${tag}: am Schieber ziehen: alle gehen mit`, t.big === -10000 && same(t, ALL), J(t));

  // ----- Abspielen und wechseln -----
  await s.tap(`${LIVE} .ag-film-th[data-i="0"]`);
  await s.tap(`${LIVE} [data-film-act="speed"][data-v="2"]`);
  await s.tap(`${LIVE} [data-film-act="play"]`);
  await s.page.waitForTimeout(1700);
  t = await tiles(s);
  check(`${tag}: beim Abspielen laufen die kleinen mit, höchstens ein Bild hinter dem grossen`, t.big > -30000 && t.big < -20000 && ALL.every((n) => t.big - t.small[n] >= 0 && t.big - t.small[n] <= 1000), J(t));
  await s.ev(`r.querySelector('${LIVE} [data-cam-strip]').scrollIntoView({ block: 'center', behavior: 'instant' })`); // sonst holt das Antippen selbst es ins Bild
  await s.page.waitForTimeout(150);
  const spot = () => s.ev(`return Math.round(r.querySelector('${LIVE} .ag-camth[data-id="camera.garten"]').getBoundingClientRect().top)`);
  await s.ev(`window.__strip = r.querySelector('${LIVE} .ag-camstrip')`);
  const [y, before] = [await spot(), (await tiles(s)).big];
  await s.tap(`${LIVE} .ag-camth[data-id="camera.garten"]`);
  t = await tiles(s);
  check(`${tag}: eine andere antippen: das grosse Bild zeigt sie, zum selben Zeitpunkt, und läuft weiter`, t.cam === "camera.garten" && t.big >= before && t.big - before <= 2000 && await s.ev(`const d=r.querySelector('${LIVE}'); return d.querySelector('[data-film-act="play"]').classList.contains('ag-running') && d.querySelector('.ag-campast-n').textContent === 'Garten' && d.querySelector('.ag-camth.on').dataset.id === 'camera.garten' && d.querySelectorAll('.ag-camth.on').length === 1`), J([before, t]));
  check(`${tag}: auch das Live-Bild und der Titel wechseln`, await s.ev(`const d=r.querySelector('${LIVE}'); return d.querySelector('h3').textContent.trim() === 'Garten' && d.querySelector('.big').dataset.camBox === 'camera.garten'`));
  check(`${tag}: nichts springt, die kleinen Bilder bleiben dieselben (kein Blitzen)`, Math.abs((await spot()) - y) <= 1 && await s.ev(`return window.__strip === r.querySelector('${LIVE} .ag-camstrip')`), `${y} → ${await spot()}`);
  check(`${tag}: der Ausschnitt bleibt: kein zweites Holen, nichts freigegeben`, (await calls(s, "hold_cameras")).length === 1 && !(await calls(s, "release_camera")).length);
  await s.page.waitForTimeout(700);
  check(`${tag}: danach läuft er wirklich weiter`, (await tiles(s)).big > t.big);
  await s.tap(`${LIVE} [data-film-act="play"]`);
  check(`${tag}: solange der Film da ist, fragt niemand nach den kleinen Bildern von jetzt, das grosse läuft weiter`, await s.sim("return window.__camFetches.length > 0 && window.__camFetches.every((f) => f.query.startsWith('?after='))"), J((await s.sim("return window.__camFetches")).slice(0, 4)));

  // ----- Herunterladen: immer die gewählte -----
  await s.sim("window.__camFilms = []");
  const image = await download(s, `${LIVE} [data-film-act="load"]`);
  const film = await download(s, `${LIVE} [data-film-act="film"]`);
  check(`${tag}: Bild und Film sind von der gewählten Kamera`, image.startsWith("garten-") && /^garten-.*\.mp4$/.test(film) && J(await s.sim("return window.__camFilms")) === J(["/api/alarmageddon/camera_held/hold1/1/film.mp4"]), `${image} ${film} ${J(await s.sim("return window.__camFilms"))}`);
  const late = s.page.waitForEvent("download", { timeout: 6000 }).catch(() => null);
  await s.tap(`${LIVE} [data-film-act="film"]`);
  await s.tap(`${LIVE} .ag-camth[data-id="camera.flur"]`);
  check(`${tag}: während ein Film entsteht, lässt sich der einer anderen Kamera holen`, await s.ev(`const b=r.querySelector('${LIVE} [data-film-act="film"]'); return !b.disabled && b.textContent.trim() === 'Film herunterladen'`));
  check(`${tag}: der angefangene kommt trotzdem von der Kamera, bei der getippt wurde`, ((await late)?.suggestedFilename() || "").startsWith("garten-"));

  // ----- Nicht jede Kamera hat alles -----
  await s.sim("window.__camLate = { 'camera.garten': 12 }; window.__camStatus = { ...window.__camStatus, 'camera.einfahrt': { past: false } }");
  await s.ev("return r.host._fetch()");
  await s.tap(`${LIVE} [data-film-act="again"]`);
  await s.waitFor(`return r.host.cameras.past.hold === 'hold2' && r.querySelector('${LIVE} .ag-film-range').value === '0'`);
  t = await settled(s, ["eingang", "flur"]);
  check(`${tag}: "Neu holen" mit allen; wer damals noch nicht lief oder kein PastVision hat, zeigt "Kein Bild", nie ein anderes`, same(t, ["eingang", "flur"]) && t.small.garten === null && t.small.einfahrt === null && await s.ev(`return [...r.querySelectorAll('${LIVE} .ag-cam.none .ag-cam-msg')].every((m) => m.textContent.trim() === 'Kein Bild') && getComputedStyle(r.querySelector('${LIVE} .ag-cam.none > img')).visibility === 'hidden'`), J(t));
  await s.ev(`const e=r.querySelector('${LIVE} .ag-film-range'); e.value = 21; e.dispatchEvent(new Event('input', { bubbles: true }))`);
  t = await settled(s, ["eingang", "garten", "flur"]);
  check(`${tag}: sobald sie lief, ist ihr Bild da`, t.big === -9000 && same(t, ["eingang", "garten", "flur"]) && t.small.einfahrt === null, J(t));
  await s.tap(`${LIVE} .ag-camth[data-id="camera.einfahrt"]`);
  check(`${tag}: eine Kamera ohne PastVision: es steht da, warum, und "Neu holen" und "Schliessen" bleiben`, await s.ev(`const d=r.querySelector('${LIVE}'); return d.querySelector('.ag-film.held').textContent.includes('Merkt sich gerade nichts von dieser Kamera.') && [...d.querySelectorAll('.ag-film.held button')].map((b) => b.dataset.filmAct).join() === 'again,close' && !d.querySelector('.ag-film-img')`));
  check(`${tag}: die anderen bleiben, wo sie sind`, same(t = await settled(s, ["eingang", "garten", "flur"]), ["eingang", "garten", "flur"]) && t.big === -9000, J(t));
  await s.tap(`${LIVE} .ag-camth[data-id="camera.garten"]`);
  check(`${tag}: zurück zu einer mit Film: derselbe Zeitpunkt`, (await tiles(s)).big === -9000 && await s.ev(`return r.querySelector('${LIVE} .ag-film-at').textContent.endsWith('−9 s')`));
  // Die kleinen Bilder nehmen dem grossen nie die Leitung
  check(`${tag}: höchstens zwei kleine Bilder laden zugleich`, (await s.ev(`r.host.cameras.pastAt(-4000); return [...r.querySelectorAll('${LIVE} [data-past-box]')].filter((b) => b.__load).length`)) === 2);

  // ----- Zu -----
  await s.tap(`${LIVE} [data-film-act="close"]`);
  check(`${tag}: geschlossen: die kleinen Bilder sind wieder die von jetzt, alles ist freigegeben`, await s.waitFor(`const d=r.querySelector('${LIVE}'); return d.querySelectorAll('.ag-camth [data-cam-box] > img:not([hidden])').length === 4 && !d.querySelector('[data-past-box]')`) && (await calls(s, "release_camera")).map((c) => c.hold).join() === "hold1,hold2");
  // Beim Holen die Kamera gewechselt: der Ausschnitt gilt trotzdem, mit der neuen Kamera
  await s.ev(`r.host.cameras.pastGet(); r.host.cameras.openLive('camera.flur'); return 1`);
  check(`${tag}: während des Holens eine andere gewählt: der Film zeigt sie`, await s.waitFor(`return r.querySelector('${LIVE} .ag-campast-n')?.textContent === 'Flur'`) && (await tiles(s)).cam === "camera.flur");
  await s.ev(`r.querySelector('${LIVE}').close()`);
  check(`${tag}: Fenster zu: freigegeben`, await s.waitFor("return !r.host.cameras.past") && (await calls(s, "release_camera")).length === 3);
  check(`${tag}: keine Fehler`, !s.errors.length, s.errors.join("\n"));
  await s.close?.();
}));
await browser.close();
done();
