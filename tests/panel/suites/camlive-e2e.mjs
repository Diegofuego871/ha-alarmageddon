// Live-Fenster der Kameras: PastVision als eigener Knopf ("jederzeit die eingestellte Zeit zurückdrehen", 2.50.0, in 2.49.0 hinter "Pause"), Bild in Bild und Zoom im
// Vollbild (2.50.0), "Testbild senden" mit Wahl der Empfänger und der Anzeigename einer Kamera (2.49.0). Wünsche des Nutzers 2027-01-01.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
const LIVE = "#ag-camlive";
const toast = (s, text) => s.waitFor(`return [...r.querySelectorAll('.ag-toast')].some((t) => t.textContent.includes(${JSON.stringify(text)}))`);
const calls = (s, type) => s.sim(`return window.__camCalls.filter((c) => c.type === "alarmageddon/${type}")`);
const at = (s) => s.ev(`return Number(r.querySelector('${LIVE} .ag-film-range')?.value ?? -1)`);
const live = (s) => s.waitFor(`const d=r.querySelector('${LIVE}'); return d.open && !d.querySelector('.ag-film') && !d.querySelector('.big [data-cam-ok].live').hidden`);
const past = async (s) => { await s.tap(`${LIVE} [data-cam="past"]`); return s.waitFor(`return !!r.querySelector('${LIVE} .ag-campast .ag-film.held')`); };
const download = async (s, sel) => (await Promise.all([s.page.waitForEvent("download", { timeout: 6000 }).catch(() => null), s.tap(sel)]))[0]?.suggestedFilename() || "";

await Promise.all([false, true].map(async (mobile) => {
  const tag = mobile ? "Handy" : "Desktop";
  const s = await open(browser, { mobile, query: "&cams=1", prefs: { "@alarmageddon_view": JSON.stringify({ desktop: { layout: "cameras" }, mobile: { layout: "cameras" } }) } });
  if (!(await s.ev("return !!r.querySelector('.ag-camtile')"))) await s.tap('[data-list-layout="cameras"]');

  // ----- PastVision -----
  await s.tap('.ag-camtile[data-id="camera.eingang"]');
  await live(s);
  check(`${tag}: unter dem Live-Bild steht "Bild herunterladen"${mobile ? ' und "Bild in Bild"' : ", am Computer ohne \"Bild in Bild\""}, nirgends "Pause"`, await s.ev(`const d=r.querySelector('${LIVE}'); return [...d.querySelectorAll('.ag-camctl button')].map((b) => b.textContent.trim()).join() === ${JSON.stringify(mobile ? "Bild herunterladen,Bild in Bild" : "Bild herunterladen")} && !/Pause|Angehalten/.test(d.innerHTML)`));
  check(`${tag}: unter den Kameras der Knopf "PastVision" mit der eingestellten Zeit, ganz zu sehen ohne zu scrollen`, await s.ev(`const b=r.querySelector('${LIVE} [data-cam="past"]'); const q=b.getBoundingClientRect(); return b.innerText.replace(/\\s+/g,' ').trim() === 'PastVision 30 Sekunden zurückdrehen, bei allen Kameras zugleich, und hier als Film ansehen.' && q.top >= r.querySelector('${LIVE} .ag-camstrip').getBoundingClientRect().bottom && q.bottom <= innerHeight && q.height >= 44`), await s.ev(`return r.querySelector('${LIVE} [data-cam="past"]')?.innerText + ' ' + r.querySelector('${LIVE} [data-cam="past"]').getBoundingClientRect().bottom`));
  const first = await download(s, `${LIVE} [data-cam="live-save"]`);
  check(`${tag}: "Bild herunterladen" im Live-Bild`, first.startsWith("eingang-"), first);
  check(`${tag}: ein Tippen holt den Film, er beginnt 30 Sekunden zurück`, (await past(s)) && await s.waitFor(`const f=r.querySelector('${LIVE} .ag-film.held'); return f.querySelector('.ag-film-range').value === '0' && f.querySelector('.ag-film-ph').textContent.trim() === 'PastVision' && f.querySelector('.ag-film-at').textContent.endsWith('· −30 s')`));
  check(`${tag}: die Knöpfe zum Abspielen und Herunterladen sind zu sehen, ohne zu scrollen`, await s.waitFor(`return ['play', 'load', 'film'].every((a) => { const q=r.querySelector('${LIVE} [data-film-act="' + a + '"]').getBoundingClientRect(); return q.height > 0 && q.top >= 0 && q.bottom <= innerHeight; })`));
  // Entweder live oder PastVision (2.60.0, Vorgabe des Nutzers 2027-01-02: "das Live-Bild bitte in diesem Moment entfernen, das ist nur verwirrend")
  check(`${tag}: das Live-Bild und seine Knöpfe sind weg, der Titel heisst "PastVision" und nennt die Kamera`, await s.ev(`const d=r.querySelector('${LIVE}'); return !d.querySelector('.ag-cam.big') && !d.querySelector('[data-cam="live-save"], [data-cam="pip"], [data-cam="past"]') && !/Live/.test(d.querySelector('.ag-film.held').textContent) && d.querySelector('h3').innerText.replace(/\\s+/g,' ').trim() === 'PastVision Eingang'`));
  check(`${tag}: zuoberst die kleinen Kameras, darunter der Film, alles vom Anfang des Fensters an`, await s.ev(`const d=r.querySelector('${LIVE}'); const y=(x) => d.querySelector(x).getBoundingClientRect(); return d.querySelector('.ag-dlg-body').scrollTop === 0 && y('h3').bottom <= y('.ag-camstrip').top && y('.ag-camstrip').bottom <= y('.ag-film-img').top && y('.ag-camstrip').height < y('.ag-film-img').height`));
  check(`${tag}: "Zum Live-Bild" steht über den kleinen Bildern, rechts, ohne sie oder den Knopf zum Schliessen zu berühren`, await s.ev(`const d=r.querySelector('${LIVE}'); const b=d.querySelector('[data-cam="past-close"]'), q=b.getBoundingClientRect(), x=d.querySelector('.ag-dlg-x button, button.ag-dlg-x, .ag-dlg-x').getBoundingClientRect(), g=d.querySelector('.ag-camstrip').getBoundingClientRect(); return b.textContent.trim() === 'Zum Live-Bild' && q.bottom <= g.top && Math.abs(q.right - g.right) <= 1 && (q.top >= x.bottom || q.right <= x.left)`));
  await s.sim("window.__camFetches = []");
  check(`${tag}: solange der Film da ist, holt niemand ein Live-Bild (der Rechner muss dafür nichts dekodieren)`, await s.page.waitForTimeout(2000).then(() => s.sim("return window.__camFetches.length")) === 0);
  check(`${tag}: kein Löschen und keine Kamerawahl`, await s.ev(`return !r.querySelector('${LIVE} [data-film-act="del"]') && !r.querySelector('${LIVE} [data-film-act="cam"]')`));
  for (let k = 0; k < 2; k += 1) await s.tap(`${LIVE} [data-film-act="next"]`);
  check(`${tag}: zweimal vor: zwei Sekunden später`, (await at(s)) === 2 && await s.ev(`return r.querySelector('${LIVE} .ag-film-at').textContent.endsWith('−28 s')`));
  await s.tap(`${LIVE} .ag-film-th:last-child`);
  check(`${tag}: letzte Vorschau: der Moment des Antippens`, (await at(s)) === 30 && await s.ev(`return r.querySelector('${LIVE} .ag-film-at').textContent.endsWith('· 0 s')`));
  await s.tap(`${LIVE} [data-film-act="speed"][data-v="4"]`);
  await s.tap(`${LIVE} [data-film-act="play"]`);
  check(`${tag}: Abspielen läuft, am Ende beginnt es von vorn`, await s.waitFor(`const v=Number(r.querySelector('${LIVE} .ag-film-range').value); return v >= 3 && v < 20`));
  await s.ev("return r.host._fetch()"); // neue Daten im Hintergrund stören den Film nicht
  check(`${tag}: neue Daten vom Server lassen den Film stehen`, await s.ev(`return !!r.querySelector('${LIVE} .ag-film.held .ag-film-img > img').src && r.querySelector('${LIVE} [data-film-act="play"]').classList.contains('ag-running')`));
  await s.tap(`${LIVE} [data-film-act="play"]`);
  check(`${tag}: das gezeigte Bild herunterladen`, (await download(s, `${LIVE} [data-film-act="load"]`)).startsWith("eingang-"));
  const film = await download(s, `${LIVE} [data-film-act="film"]`);
  check(`${tag}: der Film kommt als mp4`, /^eingang-.*\.mp4$/.test(film) && (await s.sim("return window.__camFilms.length")) === 1, film);
  await s.sim('window.__camFilmError = "no_film"');
  await s.tap(`${LIVE} [data-film-act="film"]`);
  check(`${tag}: lässt er sich nicht erstellen, steht es da, der Film bleibt`, (await toast(s, "Der Film liess sich nicht erstellen")) && await s.ev(`return !!r.querySelector('${LIVE} .ag-film.held') && !r.querySelector('${LIVE} [data-film-act="film"]').disabled`));
  await s.sim("window.__camFilmError = null");
  // Jederzeit nochmals, bis jetzt
  await s.tap(`${LIVE} [data-film-act="again"]`);
  check(`${tag}: "Neu holen": ein neuer Film bis jetzt, der alte ist freigegeben`, await s.waitFor(`return Number(r.querySelector('${LIVE} .ag-film-range')?.value) === 0`) && (await calls(s, "hold_cameras")).length === 2 && (await calls(s, "release_camera")).map((c) => c.hold).join() === "hold1");
  await s.tap(`${LIVE} [data-cam="past-close"]`);
  check(`${tag}: "Zum Live-Bild": das Live-Bild läuft wieder, mit Namen und Stift im Titel`, (await live(s)) && await s.ev(`const d=r.querySelector('${LIVE}'); return d.querySelector('h3').innerText.trim() === 'Eingang' && !!d.querySelector('[data-cam="alias"]') && !!d.querySelector('[data-cam="live-save"]') && !d.querySelector('[data-cam="past-close"]')`));
  check(`${tag}: der Knopf "PastVision" steht wieder da, der Server gibt die Bilder frei`, (await live(s)) && !!(await s.el(`${LIVE} [data-cam="past"]`)) && (await calls(s, "release_camera")).length === 2 && (await s.ev("return ![...r.host.film.films.values()].some((f) => f.record.held)")));
  // Schliessen gibt ebenso frei; eine andere Kamera nicht (alle Kameras sind im Ausschnitt, seit 2.53.0: campast-e2e.mjs)
  await past(s);
  await s.ev(`r.querySelector('${LIVE}').close()`);
  check(`${tag}: Fenster zu: freigegeben`, await s.waitFor("return !r.host.cameras.past") && (await calls(s, "release_camera")).length === 3);
  // Der Server hat die Bilder nicht mehr (zehn Minuten vorbei)
  await s.tap('.ag-camtile[data-id="camera.eingang"]');
  await live(s);
  await past(s);
  await s.sim('window.__camFilmError = "gone"');
  await s.tap(`${LIVE} [data-film-act="film"]`);
  check(`${tag}: sind sie nicht mehr da, steht es da, und der Knopf kommt wieder`, (await toast(s, "Dieser Film ist nicht mehr da.")) && await live(s));
  await s.sim('window.__camFilmError = null; window.__camHold = "camera_empty"');
  await s.tap(`${LIVE} [data-cam="past"]`);
  check(`${tag}: ohne ein Bild: ein klarer Satz`, (await toast(s, "Es gibt noch kein Bild.")) && await live(s));
  // Der eingestellte Takt: 0,5 s heisst 0,5 s (Meldung des Nutzers 2027-01-01)
  // Kommt der Rechner mit dem Videostrom nicht nach (2.58.0, Meldung des Nutzers 2027-01-02 auf einem Raspberry Pi), steht der Grund beim Knopf
  await s.sim("window.__camHold = null; window.__camStatus = { ...window.__camStatus, 'camera.eingang': { behind: true, gap: 3 } }");
  await s.ev("return r.host._fetch()");
  check(`${tag}: kommt der Rechner mit dem Videostrom nicht nach, sagt es das Live-Fenster, mit dem, was hilft`, await s.waitFor(`const e=r.querySelector('${LIVE} .ag-camslow'); return !!e && e.textContent.startsWith('Home Assistant kommt mit dem Videostrom dieser Kamera nicht nach: die Bilder kommen verspätet und mit Lücken.') && e.textContent.includes('kleinere Auflösung') && e.getBoundingClientRect().right <= r.querySelector('${LIVE}').getBoundingClientRect().right`), await s.ev(`return r.querySelector('${LIVE} .ag-camslow')?.textContent || ''`));
  // Lässt sich das Video der Kamera nicht mitschneiden (2.59.0), steht der Grund zuerst da; kein Videostrom ist der Normalfall und kein Hinweis
  await s.sim("window.__camHold = null; window.__systems.find((x) => x.entry_id === 'e_haus').camera_settings.every = 0.5; window.__camStatus = { ...window.__camStatus, 'camera.eingang': { video_off: 'timeout', gap: 3 } }");
  await s.ev("return r.host._fetch()");
  check(`${tag}: wird das Video der Kamera nicht mitgeschnitten, nennt das Live-Fenster den Grund, vor dem langsamen Takt`, await s.waitFor(`const e=r.querySelector('${LIVE} .ag-camslow'); return e?.textContent === 'Das Video dieser Kamera wird nicht mitgeschnitten: ihr Videostrom antwortet nicht. Sie nimmt einzelne Bilder auf. Diese Kamera liefert zurzeit nur alle 3 s ein Bild, eingestellt sind 0,5 s.' && e.getBoundingClientRect().right <= r.querySelector('${LIVE}').getBoundingClientRect().right`), await s.ev(`return r.querySelector('${LIVE} .ag-camslow')?.textContent`));
  await s.sim("window.__camStatus = { ...window.__camStatus, 'camera.eingang': { video_off: 'etwas_neues' } }");
  await s.ev("return r.host._fetch()");
  check(`${tag}: ein Grund, den das Panel nicht kennt, wird zu einem allgemeinen Satz, nie zu einem leeren`, await s.waitFor(`return r.querySelector('${LIVE} .ag-camslow')?.textContent === 'Das Video dieser Kamera wird nicht mitgeschnitten: die Verbindung zu ihrem Videostrom kommt nicht zustande. Sie nimmt einzelne Bilder auf.'`), await s.ev(`return r.querySelector('${LIVE} .ag-camslow')?.textContent`));
  await s.sim("window.__camStatus = { ...window.__camStatus, 'camera.eingang': { video_off: 'source' } }");
  await s.ev("return r.host._fetch()");
  check(`${tag}: eine Kamera ohne Videostrom bekommt keinen Hinweis`, await s.waitFor(`return !r.querySelector('${LIVE} .ag-camslow')?.textContent`), await s.ev(`return r.querySelector('${LIVE} .ag-camslow')?.textContent`));
  await s.sim("window.__camHold = null; window.__systems.find((x) => x.entry_id === 'e_haus').camera_settings.every = 0.5; window.__camStatus = { ...window.__camStatus, 'camera.eingang': { gap: 3 } }");
  await s.ev("return r.host._fetch()");
  check(`${tag}: liefert die Kamera selbst langsamer als eingestellt, steht es beim Knopf, mit dem echten Abstand`, await s.waitFor(`return r.querySelector('${LIVE} .ag-camslow')?.textContent === 'Diese Kamera liefert zurzeit nur alle 3 s ein Bild, eingestellt sind 0,5 s.'`), await s.ev(`return r.querySelector('${LIVE} [data-cam="past"]').innerText`));
  await s.sim("window.__camStatus = { ...window.__camStatus, 'camera.eingang': { past: false } }");
  await s.ev("return r.host._fetch()");
  check(`${tag}: läuft PastVision für diese Kamera nicht, ist der Knopf gesperrt und sagt, wo es sich einstellen lässt`, await s.waitFor(`const b=r.querySelector('${LIVE} [data-cam="past"]'); return b.disabled && b.textContent.includes('Konfiguration › Anlage › Kameras') && !r.querySelector('${LIVE} .ag-camslow')`));
  await s.sim("delete window.__camStatus['camera.eingang']");
  await s.ev("return r.host._fetch()");
  await s.waitFor(`return !r.querySelector('${LIVE} [data-cam="past"]').disabled`);
  await past(s);
  check(`${tag}: im Takt von 0,5 s: 61 Bilder für 30 Sekunden`, await s.waitFor(`return r.querySelector('${LIVE} .ag-film-n').textContent === 'Bild 1 von 61'`), await s.ev(`return r.querySelector('${LIVE} .ag-film-n').textContent`));
  await s.sim("window.__systems.find((x) => x.entry_id === 'e_haus').camera_settings.every = 1");
  await s.ev("return r.host._fetch()");
  await s.tap(`${LIVE} [data-film-act="again"]`);
  await s.waitFor(`return r.querySelector('${LIVE} .ag-film-n')?.textContent === 'Bild 1 von 31'`);
  await s.tap(`${LIVE} [data-cam="past-close"]`);
  await live(s);

  // ----- Vollbild im Querformat -----
  const F = "#ag-camfull";
  const wide = () => s.ev(`const e=r.querySelector('${F} .ag-fs'); const q=e.getBoundingClientRect(); return { fills: Math.abs(q.left) < 1 && Math.abs(q.top) < 1 && Math.abs(q.width - innerWidth) < 1 && Math.abs(q.height - innerHeight) < 1, across: e.offsetWidth > e.offsetHeight, turned: getComputedStyle(e).transform !== 'none', native: !!r.fullscreenElement }`);
  const inside = () => s.ev(`return [...r.querySelectorAll('${F} button')].filter((b) => b.offsetWidth).every((b) => { const q=b.getBoundingClientRect(); return q.left >= 0 && q.top >= 0 && q.right <= innerWidth && q.bottom <= innerHeight && Math.min(q.width, q.height) >= 44; })`);
  const seen = () => s.ev(`return [...r.querySelectorAll('${F} button')].filter((b) => b.offsetWidth && getComputedStyle(b).visibility !== 'hidden').map((b) => b.title).join()`);
  check(`${tag}: der Knopf "Vollbild" liegt unten rechts im Bild, 44 px gross`, await s.ev(`const b=r.querySelector('${LIVE} .ag-cam.big [data-cam="full"]').getBoundingClientRect(); const c=r.querySelector('${LIVE} .ag-cam.big').getBoundingClientRect(); return b.width === 44 && b.height === 44 && c.right - b.right < 12 && c.bottom - b.bottom < 12`));
  await s.tap(`${LIVE} .ag-cam.big [data-cam="full"]`);
  await s.waitFor(`return !!r.querySelector('${F} [data-cam-ok].live:not([hidden])')`);
  if (!mobile) await s.waitFor("return !!r.fullscreenElement");
  let w = await wide();
  check(`${tag}: das Live-Bild füllt den Bildschirm im Querformat${mobile ? ", um 90 Grad gedreht" : ", als echtes Vollbild des Browsers"}`, w.fills && w.across && w.turned === mobile && w.native === !mobile && await s.ev(`return !r.querySelector('${F} .ag-film')`), JSON.stringify(w));
  check(`${tag}: im Vollbild nur "Vollbild beenden", ganz im Bild`, (await inside()) && (await seen()) === "Vollbild beenden", await seen());
  await s.sim("window.__camFetches = []");
  check(`${tag}: es kommen weiter neue Live-Bilder, nur für dieses`, await s.page.waitForTimeout(2600).then(() => s.sim("return window.__camFetches.length > 0 && window.__camFetches.every((f) => f.id === 'camera.eingang')")), JSON.stringify(await s.sim("return window.__camFetches.slice(0, 3)")));

  // ----- Zoom im Vollbild (2.50.0) -----
  const zoom = () => s.ev(`const e=r.querySelector('${F} .ag-fs'); const g=(n) => parseFloat(getComputedStyle(e).getPropertyValue(n)); return { k: g('--fz'), x: g('--fx'), y: g('--fy'), pill: e.querySelector('.ag-fs-zoom').offsetWidth ? e.querySelector('.ag-fs-zoom').textContent.trim() : '' }`);
  const full = { width: mobile ? 390 : 1400, height: mobile ? 844 : 950 };
  // Welche Stelle des Bilds (0 bis 1, entlang der langen und der kurzen Seite) liegt unter diesem Punkt des Bildschirms?
  const under = (x, y) => s.ev(`const e=r.querySelector('${F} .ag-fs'); const i=e.querySelector('.ag-fs-pic .ag-cam > img').getBoundingClientRect(); return ${mobile} ? [(arg[1] - i.top) / i.height, (i.right - arg[0]) / i.width] : [(arg[0] - i.left) / i.width, (arg[1] - i.top) / i.height]`, [x, y]);
  const near = (a, b, d = 0.012) => a.every((v, i) => Math.abs(v - b[i]) < d);
  const edges = () => s.ev(`const i=r.querySelector('${F} .ag-fs-pic .ag-cam > img').getBoundingClientRect(); return i.left <= 1 && i.top <= 1 && i.right >= innerWidth - 1 && i.bottom >= innerHeight - 1`);
  // Am Computer auf halber Höhe: dort hat das Bild oben und unten einen Rand, bis es ihn füllt, bleibt es in der Höhe in der Mitte
  const spotZ = [full.width * 0.4, full.height * (mobile ? 0.3 : 0.5)];
  const was = await under(...spotZ);
  if (mobile) {
    const cdp = await s.ctx.newCDPSession(s.page);
    const fingers = (type, ...points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    await fingers("touchStart", [spotZ[0] - 20, spotZ[1]], [spotZ[0] + 20, spotZ[1]]);
    for (let i = 1; i <= 6; i += 1) await fingers("touchMove", [spotZ[0] - 20 - i * 5, spotZ[1]], [spotZ[0] + 20 + i * 5, spotZ[1]]);
    await s.page.waitForTimeout(60);
    let z = await zoom();
    check(`${tag}: zwei Finger auseinander: 2,5-fach, um die Stelle zwischen ihnen, auch gedreht`, Math.abs(z.k - 2.5) < 0.06 && z.pill === "2,5×" && near(await under(...spotZ), was), JSON.stringify([z, was, await under(...spotZ)]));
    await fingers("touchEnd");
    const a = await under(200, 400);
    await fingers("touchStart", [200, 400]);
    for (let i = 1; i <= 5; i += 1) await fingers("touchMove", [200 + i * 6, 400 + i * 10]);
    await fingers("touchEnd");
    check(`${tag}: ein Finger schiebt das Bild, es klebt am Finger`, near(await under(230, 450), a), JSON.stringify([a, await under(230, 450)]));
    for (let k = 0; k < 4; k += 1) {
      await fingers("touchStart", [60, 200]);
      for (let i = 1; i <= 4; i += 1) await fingers("touchMove", [60 + i * 80, 200 + i * 140]);
      await fingers("touchEnd");
    }
    check(`${tag}: weiter als bis zum Rand geht es nicht, nie eine leere Fläche`, await edges());
    check(`${tag}: nach dem Schieben sind die Knöpfe noch da (kein Tippen)`, (await seen()).includes("Vollbild beenden"));
    await fingers("touchStart", [100, 400], [300, 400]);
    for (let i = 1; i <= 6; i += 1) await fingers("touchMove", [100 + i * 15, 400], [300 - i * 15, 400]);
    await fingers("touchEnd");
    z = await zoom();
    check(`${tag}: Finger zusammen: wieder das ganze Bild`, z.k === 1 && z.x === 0 && z.y === 0 && !z.pill, JSON.stringify(z));
    await s.page.touchscreen.tap(...spotZ);
    await s.page.touchscreen.tap(...spotZ);
    await s.page.waitForTimeout(450);
    z = await zoom();
    check(`${tag}: zweimal tippen: dort vergrössert, die Knöpfe bleiben`, z.k === 2.5 && near(await under(...spotZ), was) && (await seen()).includes("Vollbild beenden"), JSON.stringify(z));
  } else {
    await s.page.mouse.move(...spotZ);
    for (let i = 0; i < 5; i += 1) await s.page.mouse.wheel(0, -100);
    await s.page.waitForTimeout(60);
    let z = await zoom();
    check(`${tag}: Mausrad: vergrössert um die Stelle unter der Maus`, z.k > 2.5 && z.k < 3.5 && /^\d,\d×$/.test(z.pill) && near(await under(...spotZ), was), JSON.stringify([z, was, await under(...spotZ)]));
    await s.page.mouse.down();
    await s.page.mouse.move(spotZ[0] + 120, spotZ[1] + 60, { steps: 5 });
    await s.page.mouse.up();
    check(`${tag}: Ziehen schiebt das Bild, es klebt an der Maus`, near(await under(spotZ[0] + 120, spotZ[1] + 60), was));
    await s.page.mouse.down();
    await s.page.mouse.move(spotZ[0] + 1300, spotZ[1] + 900, { steps: 5 });
    await s.page.mouse.up();
    check(`${tag}: weiter als bis zum Rand geht es nicht, nie eine leere Fläche`, await edges());
    check(`${tag}: nach dem Ziehen sind die Knöpfe noch da (kein Klick)`, await s.page.waitForTimeout(400).then(seen).then((x) => x.includes("Vollbild beenden")));
    await s.page.mouse.move(...spotZ);
    for (let i = 0; i < 30; i += 1) await s.page.mouse.wheel(0, -200);
    await s.page.waitForTimeout(60);
    z = await zoom();
    check(`${tag}: höchstens 6-fach`, z.k === 6, JSON.stringify(z));
  }
  check(`${tag}: neue Live-Bilder behalten den Ausschnitt`, await (async () => { const a = JSON.stringify(await zoom()); await s.page.waitForTimeout(1500); return a === JSON.stringify(await zoom()); })());
  await s.tap(`${F} [data-cam="zoom-out"]`);
  check(`${tag}: der Knopf mit der Vergrösserung zeigt wieder das ganze Bild und verschwindet`, await s.waitFor(`return getComputedStyle(r.querySelector('${F} .ag-fs')).getPropertyValue('--fz').trim().startsWith('1.0') && !r.querySelector('${F} .ag-fs-zoom').offsetWidth`), JSON.stringify(await zoom()));
  await s.tap(`${F} [data-cam="full-close"]`);
  await s.waitFor(`return !r.querySelector('${F}').open && !r.fullscreenElement`);

  // Der Film von PastVision im Vollbild
  await past(s);
  await s.tap(`${LIVE} [data-film-act="full"]`);
  check(`${tag}: der Film von PastVision im Vollbild, mit Abspielen und Schieber, ohne Live-Bild`, await s.waitFor(`return !!r.querySelector('${F} .ag-film.held .ag-film-img > img')?.src`) && (await inside()) && await s.ev(`return !r.querySelector('${F} [data-cam-ok].live') && !r.querySelector('${LIVE} .ag-cam.big')`));
  if (!mobile) await s.waitFor("return !!r.fullscreenElement");
  const bar = await s.ev(`const q=r.querySelector('${F} .ag-film-scrub').getBoundingClientRect(); return [q.left, q.top, q.width, q.height]`);
  const at2 = () => s.ev(`return Number(r.querySelector('${F} .ag-film-range').value)`);
  const spot = (part) => (mobile ? [bar[0] + bar[2] / 2, bar[1] + 11 + (bar[3] - 22) * part] : [bar[0] + 11 + (bar[2] - 22) * part, bar[1] + bar[3] / 2]);
  await s.page.mouse.move(...spot(0));
  await s.page.mouse.down();
  await s.page.mouse.move(...spot(0.5), { steps: 4 });
  check(`${tag}: der Schieber folgt dem Finger${mobile ? " auch gedreht" : ""}: halber Weg, Bild 15 von 30`, (await at2()) === 15, String(await at2()));
  await s.page.mouse.move(...spot(0), { steps: 4 });
  await s.page.mouse.up();
  check(`${tag}: ganz zurück: das erste Bild, der Schieber vergrössert nichts`, (await at2()) === 0 && (await zoom()).k === 1, String(await at2()));
  await s.tap(`${F} [data-film-act="play"]`);
  check(`${tag}: Abspielen im Vollbild`, await s.waitFor(`return Number(r.querySelector('${F} .ag-film-range').value) >= 2`));
  await s.tap(`${F} .ag-fs-pic`);
  check(`${tag}: ein Tippen auf das Bild blendet die Knöpfe aus, der Film läuft weiter`, await s.waitFor(`return getComputedStyle(r.querySelector('${F} .ag-fs-bar')).visibility === 'hidden' && getComputedStyle(r.querySelector('${F} .ag-film-ctl')).visibility === 'hidden' && [...r.host.film.films.values()].some((f) => f.playing)`));
  await s.tap(`${F} .ag-fs-pic`);
  await s.waitFor(`return getComputedStyle(r.querySelector('${F} .ag-fs-bar')).visibility !== 'hidden'`);
  await s.ev("r.host._toast('Hinweis im Vollbild')");
  check(`${tag}: eine Meldung steht im Vollbild, nicht auf dem Schieber`, await s.ev(`const q=r.querySelector('${F} .ag-fs > .ag-toast').getBoundingClientRect(); const b=r.querySelector('${F} .ag-film-scrub').getBoundingClientRect(); return q.width > 0 && (q.right < b.left || q.left > b.right || q.bottom < b.top || q.top > b.bottom)`));
  await s.tap(`${F} [data-cam="full-close"]`);
  check(`${tag}: beendet: der Film steht wieder im Live-Fenster, am selben Bild`, await s.waitFor(`return !r.querySelector('${F}').open && !r.fullscreenElement && !!r.querySelector('${LIVE} .ag-campast .ag-film.held') && Number(r.querySelector('${LIVE} .ag-film-range').value) >= 2`));
  await s.tap(`${LIVE} [data-cam="past-close"]`);
  await live(s);
  await s.tap(`${LIVE} .ag-cam.big [data-cam="full"]`);
  await s.waitFor(`return r.querySelector('${F}').open`);
  if (mobile) {
    await s.page.setViewportSize({ width: 844, height: 390 });
    w = await wide();
    check(`${tag}: das Handy gedreht: das Bild steht aufrecht, ohne Drehung`, w.fills && w.across && !w.turned && (await inside()), JSON.stringify(w));
    await s.page.setViewportSize({ width: 390, height: 844 });
  }
  await s.page.keyboard.press("Escape");
  if (!mobile) await s.ev("r.fullscreenElement && document.exitFullscreen(); return 1"); // der echte Browser beendet sein Vollbild mit Escape selbst
  check(`${tag}: Escape beendet nur das Vollbild`, await s.waitFor(`return !r.querySelector('${F}').open && r.querySelector('${LIVE}').open && !r.querySelector('${LIVE} .big [data-cam-ok].live').hidden`));

  await s.tap(`${LIVE} .ag-cam.big [data-cam="full"]`);
  await s.ev(`r.querySelector('${LIVE}').close(); return 1`);
  check(`${tag}: schliesst das Live-Fenster dahinter, endet auch das Vollbild`, await s.waitFor(`return !r.querySelector('${F}').open`));

  // ----- Bild in Bild (2.50.0), mit einem echten Videostream (WebRTC) ----- nur am Handy (seit 2.56.0, Vorgabe des Nutzers 2027-01-02: "Bild in Bild auf Desktop ausblenden")
  if (mobile) {
    const label = () => s.ev(`return r.querySelector('${LIVE} [data-cam="pip"]')?.textContent.trim() || ''`);
    const small = () => s.ev("const d=r.host.ownerDocument; return { on: !!d.pictureInPictureElement, videos: d.querySelectorAll('video.alarmageddon-pip').length }");
    await s.tap('.ag-camtile[data-id="camera.einfahrt"]');
    await s.waitFor(`return r.querySelector('${LIVE}').open`);
    check(`${tag}: eine Kamera ohne Videostream hat keinen Knopf "Bild in Bild"`, (await label()) === "");
    await s.tap(`${LIVE} .ag-camth[data-id="camera.eingang"]`);
    await live(s);
    await s.tap(`${LIVE} [data-cam="pip"]`);
    check(`${tag}: Bild in Bild: das kleine Fenster öffnet sich, stumm`, await s.waitFor("const v=r.host.ownerDocument.pictureInPictureElement; return v && v.muted && v.videoWidth > 0", 8000), JSON.stringify(await small()));
    check(`${tag}: der Knopf beendet es jetzt, das Live-Bild im Fenster ruht so lange`, (await label()) === "Bild in Bild beenden" && await s.waitFor(`return r.querySelector('${LIVE} .ag-cam.big').textContent.includes('Läuft im kleinen Fenster')`));
    await s.ev(`r.querySelector('${LIVE}').close()`);
    await s.page.waitForTimeout(600);
    check(`${tag}: das Live-Fenster zu: das kleine Fenster läuft weiter`, (await small()).on);
    await s.tap('.ag-camtile[data-id="camera.eingang"]');
    await s.waitFor(`return r.querySelector('${LIVE}').open`);
    await s.tap(`${LIVE} [data-cam="pip"]`);
    check(`${tag}: beendet: kein Video bleibt zurück, die Kamera ist getrennt, das Live-Bild läuft wieder`, await s.waitFor("const d=r.host.ownerDocument; return !d.pictureInPictureElement && !d.querySelector('video.alarmageddon-pip')") && (await s.sim("return window.__camRtc.length === 1 && window.__camRtc[0].done")) && (await live(s)) && (await label()) === "Bild in Bild");
    // Der Stream braucht länger, als ein Tippen gilt: der echte Browser lehnt dann ab, ein zweites Tippen öffnet
    await s.sim("window.__camStream = { delay: 6000 }");
    await s.tap(`${LIVE} [data-cam="pip"]`);
    check(`${tag}: während der Stream kommt, sagt der Knopf es und ist gesperrt`, await s.ev(`const b=r.querySelector('${LIVE} [data-cam="pip"]'); return b.disabled && b.textContent.trim() === 'Wird geöffnet …' && r.querySelector('${LIVE} .ag-camctl small').textContent.startsWith('Das Video der Kamera braucht ein paar Sekunden')`));
    check(`${tag}: zu lange gedauert: "Kleines Fenster öffnen" wartet auf ein zweites Tippen`, await s.waitFor(`const b=r.querySelector('${LIVE} [data-cam="pip"]'); return !b.disabled && b.textContent.trim() === 'Kleines Fenster öffnen' && b.classList.contains('primary')`, 12000) && !(await small()).on, await label());
    await s.tap(`${LIVE} [data-cam="pip"]`);
    check(`${tag}: das zweite Tippen öffnet es sofort`, await s.waitFor("return !!r.host.ownerDocument.pictureInPictureElement", 1500));
    // Im kleinen Fenster geschlossen
    await s.ev("return r.host.ownerDocument.exitPictureInPicture()");
    check(`${tag}: im kleinen Fenster geschlossen: alles beendet`, await s.waitFor("return !r.host.ownerDocument.querySelector('video.alarmageddon-pip')") && (await s.sim("return window.__camRtc.every((x) => x.done)")) && (await label()) === "Bild in Bild");
    // Wer das Fenster schliesst, bevor es so weit ist, bekommt kein Video mehr
    await s.sim("window.__camStream = { delay: 1500 }");
    await s.tap(`${LIVE} [data-cam="pip"]`);
    await s.ev(`r.querySelector('${LIVE}').close()`);
    await s.page.waitForTimeout(2200);
    check(`${tag}: Fenster zu, bevor der Stream da ist: nichts öffnet sich mehr, die Kamera ist getrennt`, JSON.stringify(await small()) === '{"on":false,"videos":0}' && (await s.sim("return window.__camRtc.every((x) => x.done)")), JSON.stringify(await small()));
    // Kein Stream
    await s.sim("window.__camStream = { fail: true }");
    await s.tap('.ag-camtile[data-id="camera.eingang"]');
    await live(s);
    await s.tap(`${LIVE} [data-cam="pip"]`);
    check(`${tag}: kommt kein Video: ein klarer Satz, alles wie vorher`, (await toast(s, "Diese Kamera liefert kein Video, das dieser Browser abspielen kann.")) && (await label()) === "Bild in Bild" && (await small()).videos === 0);
    // Die Verbindung bricht ab: lieber kein Bild als ein eingefrorenes
    await s.sim("window.__camStream = null");
    await s.tap(`${LIVE} [data-cam="pip"]`);
    await s.waitFor("return !!r.host.ownerDocument.pictureInPictureElement", 8000);
    await s.sim("window.__camRtc.at(-1).end()");
    check(`${tag}: kommt kein Bild mehr, schliesst sich das kleine Fenster und sagt es`, await s.waitFor("return !r.host.ownerDocument.pictureInPictureElement && [...r.querySelectorAll('.ag-toast')].some((t) => t.textContent.includes('es kam kein Bild mehr an'))", 45000));
  } else {
    await s.tap('.ag-camtile[data-id="camera.eingang"]');
    await live(s);
    check(`${tag}: am Computer steht kein Knopf "Bild in Bild", auch nicht bei einer Kamera mit Videostream`, await s.ev(`const d=r.querySelector('${LIVE}'); return !d.querySelector('[data-cam="pip"]') && !!d.querySelector('[data-cam="live-save"]')`));
    // Das Fenster nutzt den Bildschirm (2.56.0, Wunsch des Nutzers 2027-01-02: "mach das Fenster auf dem Desktop grösser"; bis 2.55.0 höchstens 1180 × 900 px)
    const size = s.page.viewportSize();
    for (const [width, height] of [[1700, 1340], [1920, 950]]) {
      await s.page.setViewportSize({ width, height });
      await s.page.waitForTimeout(300);
      const m = await s.ev(`const d=r.querySelector('${LIVE}'), b=d.getBoundingClientRect(), i=d.querySelector('.ag-cam.big').getBoundingClientRect(), y=d.querySelector('.ag-dlg-body'), p=d.querySelector('[data-cam="past"]').getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), img: Math.round(i.width), in: b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight, noscroll: y.scrollHeight <= y.clientHeight + 1, past: p.bottom <= b.bottom }`);
      const want = Math.round(Math.min(1960, width - 32, (height - 400) * 16 / 9));
      check(`${tag}: bei ${width} × ${height} ist das Live-Fenster so gross, wie der Bildschirm es zulässt (${want} px breit), alles ohne Scrollen sichtbar`, Math.abs(m.w - want) <= 4 && m.img >= want - 60 && m.in && m.noscroll && m.past, JSON.stringify(m));
    }
    await s.page.setViewportSize(size);
  }

  // ----- Anzeigename -----
  await s.tap(`${LIVE} [data-cam="alias"]`);
  check(`${tag}: der Stift am Titel öffnet das Fenster "Anzeigename" wie bei den Sensoren, vorausgefüllt`, await s.waitFor("const d=r.querySelector('#ag-senalias'); return d.open && d.querySelector('input').value === 'Eingang' && d.textContent.includes('Ein Name je Kamera')"));
  // Eigener Fokusrahmen (Meldung des Nutzers 2027-01-01, blaue Striche über und unter dem Feld): nie der des Browsers, bei keinem Textfeld
  check(`${tag}: das Feld trägt den Rahmen des Panels in der Akzentfarbe, ganz im Fenster`, await s.ev("const i=r.querySelector('#ag-senalias [data-sen=\"alias-name\"]'); i.focus(); const c=getComputedStyle(i); const probe=document.createElement('i'); probe.style.color='var(--ag-primary)'; i.parentElement.append(probe); const want=getComputedStyle(probe).color; probe.remove(); return c.outlineStyle === 'solid' && c.outlineColor === want && parseFloat(c.outlineOffset) < 0"));
  check(`${tag}: dasselbe bei jeder Art von Textfeld`, (await s.ev("const box=r.querySelector('#ag-senalias .ag-dlg-body'); return [['input','ag-input'],['textarea','ag-input'],['input','ag-code'],['input','ag-input ag-time'],['input','ag-input ag-unit'],['select','ag-input'],['select','ag-select']].filter(([t,c]) => { const e=document.createElement(t); e.className=c; box.append(e); e.focus({ focusVisible: true }); const o=getComputedStyle(e).outlineStyle; e.remove(); return o === 'auto'; }).map((x) => x.join('.')).join()")) === "");
  await (await s.el('#ag-senalias [data-sen="alias-name"]')).fill("Haustür aussen");
  await s.tap('#ag-senalias [data-sen="alias-save"]');
  check(`${tag}: gespeichert: der Server bekommt ihn`, await s.waitFor("return !r.querySelector('#ag-senalias').open") && JSON.stringify(await s.sim("return window.__aliasCalls")) === JSON.stringify([{ entity_id: "camera.eingang", name: "Haustür aussen" }]));
  check(`${tag}: das offene Fenster trägt ihn als Titel, der Name von Home Assistant klein darunter`, await s.waitFor(`const h=r.querySelector('${LIVE} h3'); return h.querySelector('.ag-camttl-n > span').textContent === 'Haustür aussen' && h.querySelector('.ag-sv-real').textContent === 'Eingang'`));
  check(`${tag}: im Streifen und in den Kacheln steht er auch`, await s.ev(`return r.querySelector('${LIVE} .ag-camth[data-id="camera.eingang"]').textContent.includes('Haustür aussen') && r.querySelector('.ag-camtile[data-id="camera.eingang"] b').textContent === 'Haustür aussen'`));
  await s.ev(`r.querySelector('${LIVE}').close()`);
  await s.tap('[data-tab="log"]');
  await s.waitFor("return !!r.querySelector('.ag-inc .ag-tag.cam')");
  await s.tap('.ag-inc:has(.ag-tag.cam) .ag-inc-head');
  check(`${tag}: das Protokoll nennt ihn bei den Bildern und im Ablauf`, await s.waitFor("const i=r.querySelector('.ag-inc:has(.ag-film)'); return i && i.querySelector('.ag-filmcams').textContent.includes('Haustür aussen') && i.textContent.includes('Haustür aussen und Flur') && !/Eingang und Flur/.test(i.textContent)"), await s.ev("return r.querySelector('.ag-inc:has(.ag-film)')?.innerText.slice(0, 900)"));
  await s.tap('.ag-inc .ag-film [data-film-act="full"]');
  w = await wide();
  check(`${tag}: der Film eines Alarms im Vollbild, mit Phase und Anzeigename, ohne Live-Bild`, w.fills && w.across && (await inside()) && await s.ev(`return r.querySelector('${F} .ag-film-ph').textContent.trim() === 'Eingangsverzögerung' && r.querySelector('${F} .ag-fs-name').textContent === 'Haustür aussen' && !r.querySelector('${F} [data-cam-ok].live')`), JSON.stringify(w));
  await s.ev("return r.host._fetch()"); // das Protokoll zeichnet sich dahinter neu
  check(`${tag}: neue Daten holen den Film nicht aus dem Vollbild`, await s.ev(`return !!r.querySelector('${F} .ag-film') && !r.querySelector('.ag-inc .ag-film')`));
  await s.tap(`${F} [data-film-act="next"]`);
  const shown = await s.ev(`return r.querySelector('${F} .ag-film-range').value`);
  await s.tap(`${F} [data-cam="full-close"]`);
  check(`${tag}: danach steht er wieder im Protokoll, am selben Bild`, await s.waitFor("return !!r.querySelector('.ag-inc .ag-filmslot > .ag-film')") && (await s.ev("return r.querySelector('.ag-inc .ag-film-range').value")) === shown);
  // Schalter "Anzeigenamen verwenden" aus: überall wieder der Name von Home Assistant, der Anzeigename in "" darunter
  await s.sim("window.__useAliases = false");
  await s.ev("return r.host._fetch()");
  await s.tap('[data-tab="config"]');
  await s.tap('[data-sub="system"]');
  await s.tap('.ag-cams [data-cam="open"]');
  check(`${tag}: ohne "Anzeigenamen verwenden" heisst sie in der Liste wieder wie in Home Assistant`, await s.waitFor("return r.querySelector('.ag-camli b')?.textContent === 'Eingang'"));
  await s.tap('[data-cam="edit"][data-id="camera.eingang"]');
  check(`${tag}: im Fenster der Kamera steht er dann in "" darunter`, await s.waitFor("const h=r.querySelector('#ag-camedit h3'); return h?.querySelector('.ag-camttl-n > span').textContent === 'Eingang' && h.querySelector('.ag-alias').textContent === '\"Haustür aussen\"'"));
  await s.sim("window.__useAliases = true");

  // ----- Testbild -----
  await s.tap('#ag-camedit [data-cam="test"]');
  const rows = () => s.ev("return [...r.querySelectorAll('#ag-camtest [data-cam=\"test-pick\"]')].map((b) => `${b.querySelector('.ag-grow').textContent}:${b.getAttribute('aria-checked')}:${!!b.querySelector('.ag-campill')}`).join()");
  check(`${tag}: Testbild: alle Geräte zur Wahl, vorgewählt und markiert ist, wer im Alarm das Bild bekommt`, (await rows()) === "leo:true:true,partnerin:true:true,tablet:false:false", await rows());
  await s.tap('#ag-camtest [data-cam="test-pick"][data-id$="_leo"]');
  await s.tap('#ag-camtest [data-cam="test-pick"][data-id$="_partnerin"]');
  check(`${tag}: ohne Empfänger ist "Senden" gesperrt`, await s.ev("return r.querySelector('[data-cam=\"test-go\"]').disabled"));
  await s.tap('#ag-camtest [data-cam="test-pick"][data-id$="tablet"]');
  await s.tap('#ag-camtest [data-cam="test-go"]');
  check(`${tag}: gesendet nur an das gewählte Gerät, die Rückmeldung nennt es`, (await toast(s, "Testbild gesendet an tablet")) && JSON.stringify((await calls(s, "test_camera")).at(-1).targets.map((x) => x.replace(/^notify\.(mobile_app_)?/, ""))) === '["tablet"]', JSON.stringify((await calls(s, "test_camera")).at(-1)));
  check(`${tag}: das Fenster der Kamera bleibt offen`, await s.ev("return r.querySelector('#ag-camedit').open && !r.querySelector('#ag-camtest').open"));
  // Beim nächsten Mal gilt wieder, was im Alarm gilt: die Wahl ist nirgends gespeichert
  await s.tap('#ag-camedit [data-cam="test"]');
  check(`${tag}: die Wahl galt nur für diesen Test`, (await rows()) === "leo:true:true,partnerin:true:true,tablet:false:false", await rows());
  await s.sim('window.__camTest = "no_recipients"');
  await s.tap('#ag-camtest [data-cam="test-go"]');
  check(`${tag}: niemand erreichbar: ein klarer Satz`, await toast(s, "Keiner der gewählten Empfänger ist erreichbar."));
  await s.tap('#ag-camtest [data-cam="test-close"]');
  if (mobile) {
    check(`${tag}: das Suchfeld der Sensoren füllt die Zeile`, await s.ev("const f=r.querySelector('#ag-camedit .list-search').getBoundingClientRect(); const l=r.querySelector('#ag-camedit .ag-camsens').getBoundingClientRect(); return Math.abs(f.width - l.width) <= 2"));
    const half = "const g=r.querySelector(SEL); const b=[...g.querySelectorAll('.ag-btn')].map((x) => x.getBoundingClientRect().width); return b.length === 2 && Math.abs(b[0] - b[1]) <= 1";
    check(`${tag}: die zwei Knöpfe der Fussleiste sind genau mittig geteilt`, await s.ev(half.replace("SEL", "'#ag-camedit .ag-dlg-btns'")));
  }
  check(`${tag}: keine Fehler`, !s.errors.length, s.errors.join(" | "));
  await s.page.close();
}));

await browser.close();
done();
