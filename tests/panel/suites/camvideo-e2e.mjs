// 2.59.0 (Entscheid des Nutzers 2027-01-02: "ein vollwertiges Video ... und nur als Fallback auf Einzelbilder"): der Film eines Alarms und von PastVision
// im Live-Fenster als echtes Video, wo das Gerät es abspielt. Der Nachbau liefert dafür ein echtes kleines Video (sim/film.webm, 10 Sekunden), als zwei
// Stücke hintereinander; ein Format, das kein Browser abspielt; und eines, das abspielbar gemeldet ist, dessen Datei aber fehlt.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
const FILM = "const f=[...r.host.film.films.values()].find((x) => x.el.isConnected) || [...r.host.film.films.values()][0];";
const state = (s) => s.ev(`${FILM} return { cls: f.el.className, span: f.span, ms: Math.round(f.ms), seg: f.vseg?.ms ?? null, ok: f.vok, playing: f.playing, paused: f.vid ? f.vid.paused : null, t: f.vid ? Number(f.vid.currentTime.toFixed(2)) : null, rate: f.vid?.playbackRate, n: r.querySelector('.ag-film-n')?.textContent, at: r.querySelector('.ag-film-at')?.textContent, ph: r.querySelector('.ag-film-ph')?.textContent.trim(), range: Number(r.querySelector('.ag-film-range')?.value), max: r.querySelector('.ag-film-range')?.max, note: r.querySelector('.ag-film-note')?.textContent, noteHidden: r.querySelector('.ag-film-note')?.hidden, inDom: !!r.querySelector('.ag-film-img > .ag-film-vid') }`);
const sparse = "Array.from({ length: 34 }, (_x, i) => (-30 + i * 3) * 1000)"; // mit Video sind die Bilder die Vollbilder: eines alle 3 Sekunden
const calls = (s) => s.sim("return window.__camCalls.map((c) => c.type.split('/')[1])");

async function alarm(s, video, more = "") {
  await s.tap('[data-tab="log"]');
  await s.waitFor("return !!r.querySelector('.ag-inc .ag-tag.cam')");
  await s.sim(`window.__camVideo = { rec: { "camera.eingang": ${JSON.stringify(video)} } }; const id = Object.keys(window.__camStore)[0]; window.__camStore[id]["camera.eingang"] = ${sparse}; ${more} return 1`);
  await s.ev("return r.host.log.load()"); // der Server sagt jetzt, dass es ein Video gibt
  await s.tap('.ag-inc:has(.ag-tag.cam) .ag-inc-head');
  await s.waitFor("return !!r.querySelector('.ag-film .ag-film-range')");
}

for (const mobile of [false, true]) {
  const tag = mobile ? "Handy" : "Desktop";
  const s = await open(browser, { mobile, query: "&cams=1" });
  await alarm(s, [{ ms: -10000, len: 10000 }, { ms: 0, len: 10000 }]);
  check(`${tag}: das Gerät spielt das Format ab: im grossen Bild liegt ein Video, sichtbar, sobald es sein erstes Bild hat`, await s.waitFor("return r.querySelector('.ag-film').classList.contains('vready')") && await s.ev("const v=r.querySelector('.ag-film-img > .ag-film-vid'); return v.muted && v.playsInline && !v.controls && getComputedStyle(v).visibility === 'visible' && v.videoWidth > 0"));
  let now = await state(s);
  check(`${tag}: er beginnt im Moment des Alarms, mitten im Video; Schieber und Anzeige zählen die Zeit, nicht die Bilder`, now.ms === 0 && now.seg === 0 && now.t === 0 && now.max === "1000" && now.range === 500 && now.n === "Video · 0:10 von 0:20" && now.at.endsWith("+0 s"), JSON.stringify(now));
  check(`${tag}: der Schieber trägt die Farben der Phasen nach der Zeit`, await s.ev("const t=r.querySelector('.ag-film-range').style.getPropertyValue('--track'); return t.includes('--ag-film-past) 0.00% 50.00%') && t.includes('--ag-film-entry')"));
  check(`${tag}: die Vorschaubilder bleiben (die Vollbilder der Kamera), und der Film lässt sich herunterladen`, await s.ev(`return r.querySelectorAll('.ag-film-th').length === ${mobile ? 8 : 16} && [...r.querySelectorAll('.ag-film-btns .ag-btn')].map((b) => b.dataset.filmAct).join() === 'load,video,del'`));
  check(`${tag}: im Kopf des Alarms steht "Film" statt einer Zahl von Bildern, und der Reiter der Kamera nennt die Länge ihres Videos (die andere die Zahl ihrer Bilder)`, await s.ev("return r.querySelector('.ag-inc .ag-tag.cam').textContent.trim() === 'Film' && [...r.querySelectorAll('.ag-film-h [data-film-act=\"cam\"]')].map((b) => b.textContent.trim()).join() === 'Eingang · 0:20,Flur · 100'"), await s.ev("return r.querySelector('.ag-inc .ag-tag.cam').textContent + [...r.querySelectorAll('.ag-film-h [data-film-act=\"cam\"]')].map((b) => b.textContent.trim()).join()"));
  check(`${tag}: nichts ragt aus dem Bereich`, await s.ev("const f=r.querySelector('.ag-film'); const c=f.getBoundingClientRect(); return [...f.querySelectorAll('*')].every((e) => { const b=e.getBoundingClientRect(); return !b.width || (b.left >= c.left - 1 && b.right <= c.right + 1); })"));
  // Abspielen: von vorn, über die Grenze der beiden Stücke, bis zum Ende
  await s.tap('[data-film-act="speed"][data-v="4"]');
  await s.tap('[data-film-act="play"]');
  check(`${tag}: Abspielen beginnt von vorn, im ersten Stück, vierfach`, await s.waitFor(`${FILM} return f.playing && f.vseg?.ms === -10000 && !f.vid.paused && f.vid.playbackRate === 4 && f.ms > -9500 && f.ms < -3000`), JSON.stringify(await state(s)));
  now = await state(s);
  check(`${tag}: Zeit, Schieber und Phase folgen dem Video`, now.ph === "PastVision" && now.range > 20 && now.range < 400 && /^Video · 0:0\d von 0:20$/.test(now.n) && now.at.includes("−"), JSON.stringify(now));
  await s.ev("r.host.log.render(); return 1"); // das Protokoll zeichnet sich neu: das Video läuft weiter
  check(`${tag}: am Ende des ersten Stücks geht es im zweiten weiter, ohne Zutun`, await s.waitFor(`${FILM} return f.playing && f.vseg?.ms === 0 && f.vok && !f.vid.paused && f.ms > 500`), JSON.stringify(await state(s)));
  check(`${tag}: dabei ist es dasselbe Element geblieben, auch über das Neuzeichnen`, await s.ev(`${FILM} return f.vid === r.querySelector('.ag-film-img > .ag-film-vid') && r.querySelectorAll('.ag-film-vid').length === 1`));
  check(`${tag}: am Ende hält er an: Knopf wieder "Abspielen", "weiter" gesperrt`, await s.waitFor(`${FILM} return !f.playing && f.vid.paused && Math.round(f.ms) === 10000 && r.querySelector('[data-film-act="next"]').disabled && !r.querySelector('[data-film-act="play"]').classList.contains('ag-running')`), JSON.stringify(await state(s)));
  // Blättern und springen
  await s.tap('[data-film-act="prev"]');
  check(`${tag}: "zurück" geht im Video einen kleinen Schritt`, await s.waitFor(`${FILM} return Math.round(f.ms) === 9900 && Math.abs(f.vid.currentTime - 9.9) < 0.06`), JSON.stringify(await state(s)));
  await s.ev("const x=r.querySelector('.ag-film-range'); x.value='250'; x.dispatchEvent(new Event('input', { bubbles: true, composed: true })); return 1");
  check(`${tag}: der Schieber springt in das andere Stück, an den richtigen Moment`, await s.waitFor(`${FILM} return f.vseg?.ms === -10000 && f.vok && Math.abs(f.vid.currentTime - 5) < 0.06 && r.querySelector('.ag-film-at').textContent.endsWith('−5 s') && r.querySelector('.ag-film-ph').textContent.trim() === 'PastVision'`), JSON.stringify(await state(s)));
  await s.tap('.ag-film-th:last-child');
  check(`${tag}: ein Vorschaubild ausserhalb des Videos: das Ende`, await s.waitFor(`${FILM} return Math.round(f.ms) === 10000 && f.vseg?.ms === 0`), JSON.stringify(await state(s)));
  // Andere Kamera ohne Video, und zurück
  await s.ev("const x=r.querySelector('.ag-film-range'); x.value='250'; x.dispatchEvent(new Event('input', { bubbles: true, composed: true })); return 1");
  await s.waitFor(`${FILM} return f.vok && f.vseg?.ms === -10000`);
  await s.tap('[data-film-act="cam"]:not(.on)');
  now = await state(s);
  check(`${tag}: die andere Kamera hat kein Video: ihre Bilder, derselbe Moment, kein Video im Bild`, now.span === null && !now.inDom && !now.cls.includes("video") && now.n === "Bild 26 von 100" && now.at.endsWith("−5 s"), JSON.stringify(now));
  await s.tap('[data-film-act="cam"]:not(.on)');
  check(`${tag}: zurück: wieder das Video, am selben Moment`, await s.waitFor(`${FILM} return f.vok && f.el.classList.contains('vready') && Math.round(f.ms) === -5000 && Math.abs(f.vid.currentTime - 5) < 0.06`), JSON.stringify(await state(s)));
  // Vollbild: das Video läuft dort weiter und kommt zurück
  await s.tap('[data-film-act="play"]');
  await s.waitFor(`${FILM} return f.playing && !f.vid.paused`);
  await s.tap('[data-film-act="full"]');
  check(`${tag}: im Vollbild läuft das Video weiter`, await s.waitFor(`${FILM} const d=r.getElementById('ag-camfull'); return d.open && d.contains(f.el) && d.contains(f.vid) && f.playing && !f.vid.paused`), JSON.stringify(await state(s)));
  check(`${tag}: der Zoom gilt dem Video wie dem Bild`, await s.ev("const v=r.querySelector('#ag-camfull .ag-fs-pic .ag-cam > video'); return getComputedStyle(v).transformOrigin.startsWith('0px 0px')"));
  await s.tap('[data-cam="full-close"]');
  check(`${tag}: zurück im Protokoll läuft es weiter`, await s.waitFor(`${FILM} const d=r.getElementById('ag-camfull'); return !d.open && r.querySelector('.ag-filmslot').contains(f.vid) && f.playing && !f.vid.paused`), JSON.stringify(await state(s)));
  await s.tap('[data-film-act="play"]');
  check(`${tag}: Pause hält das Video an`, await s.waitFor(`${FILM} return !f.playing && f.vid.paused`));
  // Der Film wird fertig: aus zwei Stücken wird eine Datei. Das Panel fragt neu und bleibt am selben Moment
  const before = await state(s);
  await s.sim(`window.__camVideo = { rec: { "camera.eingang": [{ ms: -10000, len: 10000 }] } }; return 1`);
  await s.ev("r.host.log.load(); return 1");
  check(`${tag}: Pause: die Anzeige steht genau dort, wo das Video steht`, Math.abs(before.ms - (before.seg + before.t * 1000)) < 20, JSON.stringify(before));
  check(`${tag}: ändert sich das Video eines Alarms, fragt der Film neu, ohne dass sich die Zahl der Bilder ändert`, await s.waitFor(`${FILM} return f.span && f.span[1] === 0`, 8000) && (await state(s)).ms === Math.min(0, before.ms), `${before.ms} → ${JSON.stringify(await state(s))}`);
  check(`${tag}: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
  await s.page.close();
}

// Ein Format, das dieses Gerät nicht abspielt: Bilder, und der Server rechnet dichtere aus dem Video
{
  const s = await open(browser, { mobile: true, query: "&cams=1" });
  await alarm(s, [{ ms: -30000, len: 99000, kind: "noplay" }]);
  check("nicht abspielbar: der Film zeigt die Bilder, kein Video, und sagt, dass er welche berechnen lässt", await s.waitFor("const n=r.querySelector('.ag-film-note'); return !n.hidden && /Dieses Gerät spielt das Video der Kamera nicht ab\\. Daraus werden Bilder berechnet: \\d+ %/.test(n.textContent)") && await s.ev(`${FILM} return f.span === null && !r.querySelector('.ag-film-vid') && r.querySelector('.ag-film-n').textContent === 'Bild 11 von 34'`), JSON.stringify(await state(s)));
  check("nicht abspielbar: herunterladen lässt sich der Film trotzdem", await s.ev("return [...r.querySelectorAll('.ag-film-btns .ag-btn')].map((b) => b.dataset.filmAct).join() === 'load,video,del'"));
  check("nicht abspielbar: der Hinweis ragt nicht aus dem Bereich", await s.ev("const n=r.querySelector('.ag-film-note').getBoundingClientRect(); const c=r.querySelector('.ag-film').getBoundingClientRect(); return n.left >= c.left && n.right <= c.right + 1 && n.height > 10"));
  check("nicht abspielbar: sind die Bilder da, zeigt der Film sie, am selben Moment, und der Hinweis ist weg", await s.waitFor("return r.querySelector('.ag-film-n').textContent === 'Bild 61 von 199' && r.querySelector('.ag-film-note').hidden", 12000), JSON.stringify(await state(s)));
  const asked = await calls(s);
  check("nicht abspielbar: gefragt wurde, bis sie fertig waren, und dann einmal neu geladen", asked.filter((c) => c === "film_images").length === 3 && asked.at(-1) === "recording_images", asked.join());
  await s.tap('[data-film-act="cam"]:not(.on)');
  await s.tap('[data-film-act="cam"]:not(.on)');
  await s.page.waitForTimeout(400);
  check("nicht abspielbar: ein zweites Mal wird nichts berechnet", (await calls(s)).filter((c) => c === "film_images").length === 3);
  await s.page.close();
}

// Die Berechnung scheitert
{
  const s = await open(browser, { mobile: false, query: "&cams=1" });
  await alarm(s, [{ ms: -30000, len: 99000, kind: "noplay" }], "window.__camDense = { fail: true };");
  check("Berechnung gescheitert: der Film sagt es und bleibt bei den Bildern, die da sind", await s.waitFor("const n=r.querySelector('.ag-film-note'); return !n.hidden && n.textContent.includes('liessen sich nicht berechnen')") && (await state(s)).n === "Bild 11 von 34");
  await s.page.waitForTimeout(2500);
  check("Berechnung gescheitert: er fragt nicht endlos weiter", (await calls(s)).filter((c) => c === "film_images").length === 1);
  await s.page.close();
}

// Abspielbar gemeldet, aber die Datei lädt nicht: einmal neu fragen, dann Bilder
{
  const s = await open(browser, { mobile: false, query: "&cams=1" });
  await alarm(s, [{ ms: -30000, len: 99000, kind: "broken" }], "window.__camDense = { steps: 0 };");
  check("Video lädt nicht: der Film fällt auf die Bilder zurück und lässt dichtere berechnen", await s.waitFor(`${FILM} return f.novideo.has('camera.eingang') && f.span === null && !r.querySelector('.ag-film-vid') && r.querySelector('.ag-film-n').textContent === 'Bild 61 von 199'`, 12000), JSON.stringify(await state(s)));
  const asked = await calls(s);
  check("Video lädt nicht: zuerst wurde einmal neu gefragt (die Adressen gelten nur eine Stunde)", asked.slice(0, 3).join() === "recording_images,recording_images,film_images", asked.join());
  await s.page.close();
}

// PastVision im Live-Fenster: dasselbe Video, von vorn
for (const mobile of [false, true]) {
  const tag = mobile ? "Handy" : "Desktop";
  const s = await open(browser, { mobile, query: "&cams=1", prefs: { "@alarmageddon_view": JSON.stringify({ desktop: { layout: "cameras" }, mobile: { layout: "cameras" } }) } });
  await s.sim(`window.__camVideo = { held: { "camera.eingang": [{ ms: -10000, len: 10000 }], "camera.garten": [{ ms: -10000, len: 10000, kind: "noplay" }] } }; window.__camDense = { steps: 1 }; return 1`);
  if (!(await s.ev("return !!r.querySelector('.ag-camtile')"))) await s.tap('[data-list-layout="cameras"]');
  await s.tap('.ag-camtile[data-id="camera.eingang"]');
  await s.waitFor("return !r.querySelector('#ag-camlive .big [data-cam-ok].live').hidden");
  await s.tap('#ag-camlive [data-cam="past"]');
  check(`${tag} PastVision: der Film ist das Video, ganz vorn, und zählt bis zum Moment des Holens`, await s.waitFor(`${FILM} return f.record.held && f.vok && f.span && f.span[0] === -10000 && f.span[1] === 0 && Math.round(f.ms) === -10000 && r.querySelector('.ag-film-n').textContent === 'Video · 0:00 von 0:10'`), JSON.stringify(await state(s)));
  await s.tap('.ag-film [data-film-act="play"]');
  check(`${tag} PastVision: es spielt, und die kleinen Bilder der anderen Kameras folgen seinem Moment`, await s.waitFor(`${FILM} return f.playing && !f.vid.paused && f.ms > -9000`), JSON.stringify(await state(s)));
  await s.tap('.ag-film [data-film-act="play"]');
  await s.tap('.ag-film [data-film-act="film"]');
  check(`${tag} PastVision: "Film herunterladen" holt die Videodatei der Kamera, auch wenn nur wenige Bilder da sind`, await s.waitFor("return true") && await (async () => { for (let k = 0; k < 40; k += 1) { if (await s.sim("return (window.__camFilms || []).some((p) => p.endsWith('/0/film.mp4'))")) return true; await s.page.waitForTimeout(50); } return false; })());
  // Die Kamera daneben liefert ein Format, das dieses Gerät nicht abspielt: ihre Bilder, und der Server rechnet dichtere
  const other = await s.ev(`${FILM} return f.cams.findIndex((c) => c.camera === 'camera.garten')`);
  await s.tap('#ag-camlive .ag-camth[data-id="camera.garten"], #ag-camlive [data-cam="pick"][data-id="camera.garten"]');
  check(`${tag} PastVision: die andere Kamera spielt ihr Video hier nicht ab: Bilder, und dichtere werden berechnet`, await s.waitFor(`${FILM} return f.cam === 'camera.garten' && f.span === null && f.cams[${other}].images.length === 21`, 9000), JSON.stringify(await state(s)));
  check(`${tag} PastVision: gefragt wurde mit der Nummer der Kamera im Ausschnitt`, await s.sim(`return window.__camCalls.some((c) => c.type === 'alarmageddon/film_images' && c.camera === ${other} && typeof c.hold === 'string')`));
  await s.page.close();
}

await browser.close();
done();
