// 2.49.0 (Wünsche des Nutzers 2027-01-01): Pause im Live-Bild ("wie bei einem Alarm festgehalten, zurückspringen, abspielen, herunterladen"), "Testbild senden" mit
// Wahl der Empfänger ("nicht klar, wo die hingeht") und der Anzeigename einer Kamera ("gleiches Prinzip wie bei den Sensoren, gilt überall").
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
const LIVE = "#ag-camlive";
const toast = (s, text) => s.waitFor(`return [...r.querySelectorAll('.ag-toast')].some((t) => t.textContent.includes(${JSON.stringify(text)}))`);
const calls = (s, type) => s.sim(`return window.__camCalls.filter((c) => c.type === "alarmageddon/${type}")`);
const at = (s) => s.ev(`return Number(r.querySelector('${LIVE} .ag-film-range')?.value ?? -1)`);
const live = (s) => s.waitFor(`const d=r.querySelector('${LIVE}'); return d.open && !d.querySelector('.ag-film') && !d.querySelector('.big [data-cam-ok].live').hidden`);
const download = async (s, sel) => (await Promise.all([s.page.waitForEvent("download", { timeout: 6000 }).catch(() => null), s.tap(sel)]))[0]?.suggestedFilename() || "";

await Promise.all([false, true].map(async (mobile) => {
  const tag = mobile ? "Handy" : "Desktop";
  const s = await open(browser, { mobile, query: "&cams=1", prefs: { "@alarmageddon_view": JSON.stringify({ desktop: { layout: "cameras" }, mobile: { layout: "cameras" } }) } });
  if (!(await s.ev("return !!r.querySelector('.ag-camtile')"))) await s.tap('[data-list-layout="cameras"]');

  // ----- Pause -----
  await s.tap('.ag-camtile[data-id="camera.eingang"]');
  await live(s);
  const box = () => s.ev(`const b=r.querySelector('${LIVE} .ag-cam').getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)].join()`);
  const before = await box();
  check(`${tag}: unter dem Live-Bild stehen "Pause" und "Bild herunterladen" und ein Satz, wie weit es zurückgeht`, await s.ev(`const c=r.querySelector('${LIVE} .ag-camctl'); return [...c.querySelectorAll('button')].map((b) => b.textContent.trim()).join() === 'Pause,Bild herunterladen' && c.querySelector('small').textContent.includes('bis 30 Sekunden zurück')`));
  const first = await download(s, `${LIVE} [data-cam="live-save"]`);
  check(`${tag}: "Bild herunterladen" im Live-Bild`, first.startsWith("eingang-"), first);
  await s.tap(`${LIVE} [data-cam="hold"]`);
  check(`${tag}: Pause: der Film steht beim neusten Bild, Marke "Angehalten", "0 s"`, await s.waitFor(`const f=r.querySelector('${LIVE} .ag-film.held'); return f && Number(f.querySelector('.ag-film-range').value) === 30 && f.querySelector('.ag-film-ph').textContent.trim() === 'Angehalten' && f.querySelector('.ag-film-at').textContent.endsWith('· 0 s')`));
  check(`${tag}: das Bild bleibt an seiner Stelle und gleich gross`, (await box()) === before, `${before} → ${await box()}`);
  check(`${tag}: "Zurück zu Live" ist zu sehen, ohne zu scrollen`, await s.ev(`const b=r.querySelector('${LIVE} [data-film-act="live"]').getBoundingClientRect(); return b.height > 0 && b.bottom <= window.innerHeight`));
  check(`${tag}: kein Löschen und keine Kamerawahl im angehaltenen Bild`, await s.ev(`return !r.querySelector('${LIVE} [data-film-act="del"]') && !r.querySelector('${LIVE} [data-film-act="cam"]')`));
  await s.sim("window.__camFetches = []");
  await s.page.waitForTimeout(1500);
  check(`${tag}: angehalten fragt niemand nach neuen Live-Bildern dieser Kamera`, (await s.sim("return window.__camFetches.filter((f) => f.query.startsWith('?after=')).length")) === 0);
  for (let k = 0; k < 2; k += 1) await s.tap(`${LIVE} [data-film-act="prev"]`);
  check(`${tag}: zweimal zurück: zwei Sekunden früher`, (await at(s)) === 28 && await s.ev(`return r.querySelector('${LIVE} .ag-film-at').textContent.endsWith('−2 s')`));
  await s.tap(`${LIVE} .ag-film-th:first-child`);
  check(`${tag}: erste Vorschau: 30 Sekunden zurück`, (await at(s)) === 0 && await s.ev(`return r.querySelector('${LIVE} .ag-film-at').textContent.endsWith('−30 s')`));
  await s.tap(`${LIVE} [data-film-act="speed"][data-v="4"]`);
  await s.tap(`${LIVE} [data-film-act="play"]`);
  check(`${tag}: Abspielen läuft`, await s.waitFor(`return Number(r.querySelector('${LIVE} .ag-film-range').value) >= 3`));
  await s.ev("return r.host._fetch()"); // neue Daten im Hintergrund stören den Film nicht
  check(`${tag}: neue Daten vom Server lassen das angehaltene Bild stehen`, await s.ev(`return !!r.querySelector('${LIVE} .ag-film.held .ag-film-img > img').src && r.querySelector('${LIVE} [data-film-act="play"]').classList.contains('ag-running')`));
  await s.tap(`${LIVE} [data-film-act="play"]`);
  check(`${tag}: das gezeigte Bild herunterladen`, (await download(s, `${LIVE} [data-film-act="load"]`)).startsWith("eingang-"));
  const film = await download(s, `${LIVE} [data-film-act="film"]`);
  check(`${tag}: der Film kommt als mp4`, /^eingang-.*\.mp4$/.test(film) && (await s.sim("return window.__camFilms.length")) === 1, film);
  await s.sim('window.__camFilmError = "no_film"');
  await s.tap(`${LIVE} [data-film-act="film"]`);
  check(`${tag}: lässt er sich nicht erstellen, steht es da, das Angehaltene bleibt`, (await toast(s, "Der Film liess sich nicht erstellen")) && await s.ev(`return !!r.querySelector('${LIVE} .ag-film.held') && !r.querySelector('${LIVE} [data-film-act="film"]').disabled`));
  await s.sim("window.__camFilmError = null");
  await s.tap(`${LIVE} [data-film-act="live"]`);
  check(`${tag}: zurück zu Live, der Server gibt die Bilder frei`, (await live(s)) && (await calls(s, "release_camera")).length === 1 && (await s.ev("return ![...r.host.film.films.values()].some((f) => f.record.held)")));
  // Schliessen und eine andere Kamera geben ebenso frei
  await s.tap(`${LIVE} [data-cam="hold"]`);
  await s.waitFor(`return !!r.querySelector('${LIVE} .ag-film.held')`);
  await s.tap(`${LIVE} .ag-camth[data-id="camera.garten"]`);
  check(`${tag}: eine andere Kamera: wieder live, freigegeben`, (await live(s)) && (await calls(s, "release_camera")).length === 2 && await s.ev(`return r.querySelector('${LIVE} h3').textContent.trim() === 'Garten'`));
  await s.tap(`${LIVE} [data-cam="hold"]`);
  await s.waitFor(`return !!r.querySelector('${LIVE} .ag-film.held')`);
  await s.ev(`r.querySelector('${LIVE}').close()`);
  check(`${tag}: geschlossen: freigegeben`, await s.waitFor("return !r.host.cameras.held") && (await calls(s, "release_camera")).length === 3);
  // Der Server hat die Bilder nicht mehr (zehn Minuten vorbei)
  await s.tap('.ag-camtile[data-id="camera.eingang"]');
  await live(s);
  await s.tap(`${LIVE} [data-cam="hold"]`);
  await s.waitFor(`return !!r.querySelector('${LIVE} .ag-film.held')`);
  await s.sim('window.__camFilmError = "gone"');
  await s.tap(`${LIVE} [data-film-act="film"]`);
  check(`${tag}: sind sie nicht mehr da, geht es zurück zu Live mit einem Satz dazu`, (await toast(s, "Die angehaltenen Bilder sind nicht mehr da.")) && await live(s));
  await s.sim('window.__camFilmError = null; window.__camHold = "camera_empty"');
  await s.tap(`${LIVE} [data-cam="hold"]`);
  check(`${tag}: ohne ein Bild: ein klarer Satz, das Live-Bild bleibt`, (await toast(s, "Es gibt noch kein Bild.")) && await live(s));
  await s.sim("window.__camHold = null");

  // ----- Vollbild im Querformat -----
  const F = "#ag-camfull";
  const wide = () => s.ev(`const e=r.querySelector('${F} .ag-fs'); const q=e.getBoundingClientRect(); return { fills: Math.abs(q.left) < 1 && Math.abs(q.top) < 1 && Math.abs(q.width - innerWidth) < 1 && Math.abs(q.height - innerHeight) < 1, across: e.offsetWidth > e.offsetHeight, turned: getComputedStyle(e).transform !== 'none', native: !!r.fullscreenElement }`);
  const inside = () => s.ev(`return [...r.querySelectorAll('${F} button')].filter((b) => b.offsetWidth).every((b) => { const q=b.getBoundingClientRect(); return q.left >= 0 && q.top >= 0 && q.right <= innerWidth && q.bottom <= innerHeight && Math.min(q.width, q.height) >= 44; })`);
  check(`${tag}: der Knopf "Vollbild" liegt unten rechts im Bild, 44 px gross`, await s.ev(`const b=r.querySelector('${LIVE} .ag-cam.big [data-cam="full"]').getBoundingClientRect(); const c=r.querySelector('${LIVE} .ag-cam.big').getBoundingClientRect(); return b.width === 44 && b.height === 44 && c.right - b.right < 12 && c.bottom - b.bottom < 12`));
  await s.tap(`${LIVE} [data-cam="full"]`);
  await s.waitFor(`return !!r.querySelector('${F} [data-cam-ok].live:not([hidden])')`);
  if (!mobile) await s.waitFor("return !!r.fullscreenElement");
  let w = await wide();
  check(`${tag}: das Live-Bild füllt den Bildschirm im Querformat${mobile ? ", um 90 Grad gedreht" : ", als echtes Vollbild des Browsers"}`, w.fills && w.across && w.turned === mobile && w.native === !mobile, JSON.stringify(w));
  check(`${tag}: im Vollbild nur "Pause" und "Vollbild beenden", ganz im Bild`, (await inside()) && await s.ev(`return [...r.querySelectorAll('${F} button')].map((b) => b.title).join() === 'Pause,Vollbild beenden'`));
  await s.sim("window.__camFetches = []");
  check(`${tag}: es kommen weiter neue Live-Bilder, nur für dieses`, await s.page.waitForTimeout(2600).then(() => s.sim("return window.__camFetches.length > 0 && window.__camFetches.every((f) => f.id === 'camera.eingang')")), JSON.stringify(await s.sim("return window.__camFetches.slice(0, 3)")));
  await s.tap(`${F} [data-cam="hold"]`);
  check(`${tag}: Pause im Vollbild: der Film steht dort, mit "Zurück zu Live"`, await s.waitFor(`return !!r.querySelector('${F} .ag-film.held .ag-film-img > img')?.src && !!r.querySelector('${F} [data-cam="back-live"]')`) && (await inside()));
  const bar = await s.ev(`const q=r.querySelector('${F} .ag-film-scrub').getBoundingClientRect(); return [q.left, q.top, q.width, q.height]`);
  const at2 = () => s.ev(`return Number(r.querySelector('${F} .ag-film-range').value)`);
  const spot = (part) => (mobile ? [bar[0] + bar[2] / 2, bar[1] + 11 + (bar[3] - 22) * part] : [bar[0] + 11 + (bar[2] - 22) * part, bar[1] + bar[3] / 2]);
  await s.page.mouse.move(...spot(1));
  await s.page.mouse.down();
  await s.page.mouse.move(...spot(0.5), { steps: 4 });
  check(`${tag}: der Schieber folgt dem Finger${mobile ? " auch gedreht" : ""}: halber Weg, Bild 15 von 30`, (await at2()) === 15, String(await at2()));
  await s.page.mouse.move(...spot(0), { steps: 4 });
  await s.page.mouse.up();
  check(`${tag}: ganz zurück: das erste Bild`, (await at2()) === 0, String(await at2()));
  await s.tap(`${F} [data-film-act="play"]`);
  check(`${tag}: Abspielen im Vollbild`, await s.waitFor(`return Number(r.querySelector('${F} .ag-film-range').value) >= 2`));
  await s.tap(`${F} .ag-fs-pic`);
  check(`${tag}: ein Tippen auf das Bild blendet die Knöpfe aus, der Film läuft weiter`, await s.ev(`return getComputedStyle(r.querySelector('${F} .ag-fs-bar')).visibility === 'hidden' && getComputedStyle(r.querySelector('${F} .ag-film-ctl')).visibility === 'hidden' && [...r.host.film.films.values()].some((f) => f.playing)`));
  await s.tap(`${F} .ag-fs-pic`);
  await s.ev("r.host._toast('Hinweis im Vollbild')");
  check(`${tag}: eine Meldung steht im Vollbild, nicht auf dem Schieber`, await s.ev(`const q=r.querySelector('${F} .ag-fs > .ag-toast').getBoundingClientRect(); const b=r.querySelector('${F} .ag-film-scrub').getBoundingClientRect(); return q.width > 0 && (q.right < b.left || q.left > b.right || q.bottom < b.top || q.top > b.bottom)`));
  await s.tap(`${F} [data-cam="full-close"]`);
  check(`${tag}: beendet: das Angehaltene steht wieder im Live-Fenster, am selben Bild`, await s.waitFor(`return !r.querySelector('${F}').open && !r.fullscreenElement && !!r.querySelector('${LIVE} .ag-film.held') && Number(r.querySelector('${LIVE} .ag-film-range').value) >= 2`));
  await s.tap(`${LIVE} [data-film-act="full"]`);
  await s.tap(`${F} [data-cam="back-live"]`);
  check(`${tag}: im Vollbild zurück zu Live`, await s.waitFor(`return !r.querySelector('${F} .ag-film') && !r.querySelector('${F} [data-cam-ok].live')?.hidden && !r.host.cameras.held`));
  if (mobile) {
    await s.page.setViewportSize({ width: 844, height: 390 });
    w = await wide();
    check(`${tag}: das Handy gedreht: das Bild steht aufrecht, ohne Drehung`, w.fills && w.across && !w.turned && (await inside()), JSON.stringify(w));
    await s.page.setViewportSize({ width: 390, height: 844 });
  }
  await s.page.keyboard.press("Escape");
  if (!mobile) await s.ev("r.fullscreenElement && document.exitFullscreen(); return 1"); // der echte Browser beendet sein Vollbild mit Escape selbst
  check(`${tag}: Escape beendet nur das Vollbild`, await s.waitFor(`return !r.querySelector('${F}').open && r.querySelector('${LIVE}').open && !r.querySelector('${LIVE} .big [data-cam-ok].live').hidden`));

  await s.tap(`${LIVE} [data-cam="full"]`);
  await s.ev(`r.querySelector('${LIVE}').close(); return 1`);
  check(`${tag}: schliesst das Live-Fenster dahinter, endet auch das Vollbild`, await s.waitFor(`return !r.querySelector('${F}').open`));
  await s.tap('.ag-camtile[data-id="camera.eingang"]');
  await live(s);

  // ----- Anzeigename -----
  await s.tap(`${LIVE} [data-cam="alias"]`);
  check(`${tag}: der Stift am Titel öffnet das Fenster "Anzeigename" wie bei den Sensoren, vorausgefüllt`, await s.waitFor("const d=r.querySelector('#ag-senalias'); return d.open && d.querySelector('input').value === 'Eingang' && d.textContent.includes('Ein Name je Kamera')"));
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
  check(`${tag}: der Film eines Alarms im Vollbild, mit Phase und Anzeigename, ohne "Zurück zu Live"`, w.fills && w.across && (await inside()) && await s.ev(`return r.querySelector('${F} .ag-film-ph').textContent.trim() === 'Eingangsverzögerung' && r.querySelector('${F} .ag-fs-name').textContent === 'Haustür aussen' && !r.querySelector('${F} [data-cam="back-live"]')`), JSON.stringify(w));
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
