// 2.48.0 (Wunsch des Nutzers 2027-01-01: "eine Art stockendes Video", Mockup kameras-v1, Variante B): die Kamerabilder eines Alarms als Film im
// Protokoll, mit den Sekunden vor dem Alarm (PastVision). Kopf des Alarms mit Zahl der Bilder, Abspielen, Schieber, Vorschau, Laden und Löschen.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
const at = (s) => s.ev("return Number(r.querySelector('.ag-film-range').value)");

for (const mobile of [false, true]) {
  const tag = mobile ? "Handy" : "Desktop";
  const s = await open(browser, { mobile, query: "&cams=1" });
  await s.tap('[data-tab="log"]');
  await s.waitFor("return !!r.querySelector('.ag-inc .ag-tag.cam')");
  check(`${tag}: der Kopf des Alarms nennt die Zahl der Bilder, neben dem Ende`, await s.ev("const h=r.querySelector('.ag-inc:has(.ag-tag.cam) .ag-inc-head'); const [c, e]=[h.querySelector('.ag-tag.cam'), h.querySelector('.ag-tag.ok')].map((x) => x.getBoundingClientRect()); return h.querySelector('.ag-tag.cam').textContent.trim() === '200' && (c.right <= e.left || c.bottom <= e.top)"));
  check(`${tag}: zugeklappt lädt nichts`, (await s.sim("return window.__camCalls.length")) === 0);
  await s.tap('.ag-inc:has(.ag-tag.cam) .ag-inc-head');
  check(`${tag}: aufgeklappt: Bereich "Film der Kameras" mit beiden Kameras und ihrer Zahl`, await s.waitFor("const f=r.querySelector('.ag-film'); return f?.querySelector('.ag-film-h b')?.textContent === 'Film der Kameras' && !!f?.querySelector('.ag-film-range') && [...f.querySelectorAll('.ag-film-h [data-film-act=\"cam\"]')].map((b) => b.textContent.trim()).join() === 'Eingang · 100,Flur · 100'"));
  check(`${tag}: er beginnt mit dem Bild im Moment des Alarms, die Sekunden davor sind da`, (await at(s)) === 30 && await s.ev("return r.querySelector('.ag-film-at').textContent.endsWith('+0 s') && r.querySelector('.ag-film-n').textContent === 'Bild 31 von 100'"));
  check(`${tag}: ${mobile ? 8 : 16} Vorschaubilder, das gewählte umrandet`, await s.ev(`return r.querySelectorAll('.ag-film-th').length === ${mobile ? 8 : 16} && r.querySelectorAll('.ag-film-th.on').length === 1 && r.querySelector('.ag-film-th.on').textContent.trim() === '+0 s'`));
  check(`${tag}: der Schieber trägt die Farben der Phasen, mit PastVision`, await s.ev("const t=r.querySelector('.ag-film-range').style.getPropertyValue('--track'); return ['past','entry','main'].every((p) => t.includes('--ag-film-' + p)) && t.indexOf('past') < t.indexOf('entry') && t.indexOf('entry') < t.indexOf('main')"));
  check(`${tag}: nichts ragt aus dem Bereich`, await s.ev("const f=r.querySelector('.ag-film'); const c=f.getBoundingClientRect(); return [...f.querySelectorAll('*')].every((e) => { const b=e.getBoundingClientRect(); return !b.width || (b.left >= c.left - 1 && b.right <= c.right + 1); })"));
  // Blättern
  await s.tap('[data-film-act="prev"]');
  check(`${tag}: ein Bild zurück: "−1 s", Marke PastVision`, (await at(s)) === 29 && await s.ev("return r.querySelector('.ag-film-at').textContent.endsWith('−1 s') && r.querySelector('.ag-film-ph').textContent.trim() === 'PastVision'"));
  await s.tap('.ag-film-th:last-child');
  check(`${tag}: letzte Vorschau: letztes Bild, "weiter" gesperrt, Marke Alarm`, (await at(s)) === 99 && await s.ev("return r.querySelector('[data-film-act=\"next\"]').disabled && r.querySelector('.ag-film-ph').textContent.trim() === 'Alarm'"));
  // Abspielen: am Ende beginnt er von vorn; der Knopf ist rot, solange er läuft; das Neuzeichnen des Protokolls stört nicht
  await s.tap('[data-film-act="speed"][data-v="4"]');
  await s.ev("r.__img = r.querySelector('.ag-film-img > img'); return 1");
  await s.tap('[data-film-act="play"]');
  check(`${tag}: Abspielen beginnt von vorn, Knopf rot mit Pause (nicht Stopp)`, await s.waitFor("const v=Number(r.querySelector('.ag-film-range').value); const b=r.querySelector('[data-film-act=\"play\"]'); return v >= 1 && v < 20 && b.classList.contains('ag-running') && b.querySelector('path').getAttribute('d') === 'M14,19H18V5H14M6,19H10V5H6V19Z' && /^(Anhalten|Pause)$/.test(b.getAttribute('aria-label'))"));
  const from = await at(s);
  for (let k = 0; k < 3; k += 1) {
    await s.ev("r.host.log.render()");
    await s.page.waitForTimeout(500);
  }
  const to = await at(s);
  check(`${tag}: 4×: in 1,5 s rund sechs Bilder, auch wenn sich das Protokoll neu zeichnet`, to - from >= 4 && to - from <= 9, `${from} → ${to}`);
  check(`${tag}: dabei bleibt es dasselbe Bild-Element (nie leer)`, await s.ev("return r.__img === r.querySelector('.ag-film-img > img') && r.__img.complete && r.__img.naturalWidth > 0"));
  await s.tap('[data-film-act="play"]');
  const stop = await at(s);
  await s.page.waitForTimeout(700);
  check(`${tag}: Pause hält genau dort an`, (await at(s)) === stop && await s.ev("return !r.querySelector('[data-film-act=\"play\"]').classList.contains('ag-running')"));
  // Andere Kamera: gleicher Zeitpunkt
  await s.tap('[data-film-act="cam"]:not(.on)');
  check(`${tag}: die andere Kamera steht beim selben Zeitpunkt`, (await at(s)) === stop && await s.ev("return r.querySelector('.ag-film-h .on').textContent.includes('Flur')"));
  // Reiter wechseln: nichts läuft weiter
  await s.tap('[data-film-act="play"]');
  await s.tap('[data-tab="overview"]');
  check(`${tag}: ausserhalb des Protokolls läuft kein Film weiter`, await s.ev("return r.host.film.films.size === 0"));
  await s.tap('[data-tab="log"]');
  await s.waitFor("return !!r.querySelector('.ag-inc .ag-tag.cam')");
  if (!(await s.ev("return !!r.querySelector('.ag-film')"))) await s.tap('.ag-inc:has(.ag-tag.cam) .ag-inc-head');
  await s.waitFor("return !!r.querySelector('.ag-film-range')");
  // Laden
  const [file] = await Promise.all([s.page.waitForEvent("download", { timeout: 5000 }).catch(() => null), s.tap('[data-film-act="load"]')]);
  check(`${tag}: "Bild herunterladen" legt eine Datei mit Kamera und Zeitpunkt ab`, /\.(jpg|jpeg|png|webp|svg)$/.test(file?.suggestedFilename() || ""), file?.suggestedFilename());
  // Löschen: fragt, danach bleibt der Alarm ohne Bilder
  await s.tap('[data-film-act="del"]');
  check(`${tag}: Löschen fragt zuerst`, await s.waitFor("return !!r.querySelector('#ag-confirm')?.open"));
  check(`${tag}: bis dahin ist nichts gelöscht`, (await s.sim("return window.__camCalls.filter((c) => c.type.endsWith('delete_recording_images')).length")) === 0);
  await s.tap('#ag-confirm [data-c="yes"]');
  check(`${tag}: danach ist der Bereich weg, der Alarm bleibt`, await s.waitFor("return !r.querySelector('.ag-film') && !r.querySelector('.ag-tag.cam') && !!r.querySelector('.ag-inc')", 8000));
  check(`${tag}: keine Fehler`, !s.errors.length, s.errors.join(" | "));
  await s.page.close();
}

// Reiter in der Reihenfolge der Kameras (2.52.0, camsort-e2e.mjs). Zuerst zu sehen ist die vorderste der Kameras, die als erste aufnahmen: die des
// auslösenden Sensors, nicht eine, die erst später dazukam. Eine entfernte Kamera steht am Schluss
for (const [late, known, tabs, shown] of [[0, ["camera.flur", "camera.eingang"], "Flur,Eingang", "Flur"], [45, ["camera.flur", "camera.eingang"], "Flur,Eingang", "Eingang"], [0, ["camera.flur"], "Flur,Eingang", "Flur"]]) {
  const s = await open(browser, { query: "&cams=1" });
  await s.ev(`const sys=r.host._system(); sys.cameras = ${JSON.stringify(known)}.map((id) => sys.cameras.find((c) => c.entity_id === id)); return 1`);
  await s.tap('[data-tab="log"]');
  await s.waitFor("return !!r.querySelector('.ag-inc .ag-tag.cam')");
  await s.sim(`for (const store of Object.values(window.__camStore)) store['camera.flur'] = store['camera.flur'].slice(${late}); return 1`);
  await s.tap('.ag-inc:has(.ag-tag.cam) .ag-inc-head');
  await s.waitFor("return !!r.querySelector('.ag-film-range')");
  const got = await s.ev("const b=[...r.querySelectorAll('.ag-film-h [data-film-act=\"cam\"]')]; const name=(x) => x.textContent.split('·')[0].trim(); return [b.map(name).join(), name(b.find((x) => x.classList.contains('on')))]");
  check(`Reiter des Films in der eigenen Reihenfolge (${known.length} Kameras, Flur ${late} s später): ${tabs}, zuerst ${shown}`, got[0] === tabs && got[1] === shown, JSON.stringify(got));
  await s.page.close();
}

// Die Bilder kommen nicht: ein Satz und "Nochmals"; Ereignisse im Protokoll
{
  const s = await open(browser, { query: "&cams=1" });
  await s.sim("window.__camImagesFail = true");
  await s.tap('[data-tab="log"]');
  await s.waitFor("return !!r.querySelector('.ag-inc .ag-tag.cam')");
  await s.tap('.ag-inc:has(.ag-tag.cam) .ag-inc-head');
  check("Fehler: ein Satz und ein Knopf, kein ewiges Laden", await s.waitFor("return !!r.querySelector('.ag-film [data-film-act=\"retry\"]')"));
  await s.sim("window.__camImagesFail = false");
  await s.tap('[data-film-act="retry"]');
  check("Fehler: der Knopf holt sie nochmals", await s.waitFor("return !!r.querySelector('.ag-film-range')"));
  check("Ablauf: die Bilder aufs Handy stehen als ein Eintrag", await s.ev("return [...r.querySelectorAll('.ag-inc-body .ag-seq-item, .ag-inc-body li')].filter((x) => x.textContent.includes('je 3 Bilder')).length === 1"));
  check("keine Fehler (Ausfall)", !s.errors.length, s.errors.join(" | "));
  await s.page.close();
}

// Rechtzeitig deaktiviert, und der Film bleibt trotzdem (2.57.0, Wunsch des Nutzers 2027-01-02: "bereits bei einem Voralarm … dort möchte ich das PastVision
// auch schon haben"): das Ereignis "Kein Alarm, rechtzeitig deaktiviert" trägt seinen Film, mit der Zeit davor und der Eingangsverzögerung, ohne Phase "Alarm"
{
  const s = await open(browser, { mobile: true, query: "&cams=1" });
  await s.sim(`const start = Date.now() - 20 * 60e3, at = (x) => new Date(start + x * 1000).toISOString(), id = at(0);
    window.__camStore[id] = { "camera.eingang": Array.from({ length: 43 }, (_x, i) => (i - 30) * 1000), "camera.flur": Array.from({ length: 43 }, (_x, i) => (i - 30) * 1000) };
    window.__moreRecordings = [{ id, start: at(0), end: at(12), ended_by: "Leo", mode: "away", sensor: "binary_sensor.haustuer", entries: [
      { t: at(0), kind: "sensor", sensor: "binary_sensor.haustuer", to: "on" }, { t: at(0.2), kind: "state", state: "pending", sensor: "binary_sensor.haustuer" }, { t: at(12), kind: "state", state: "disarmed", by: "Leo" }] }];
    window.__entryOnly = id; return 1`);
  await s.tap('[data-tab="log"]');
  const INC = ".ag-inc:has(.ag-tag.cam)";
  await s.waitFor(`return [...r.querySelectorAll('${INC}')].some((x) => x.textContent.includes('Kein Alarm, rechtzeitig deaktiviert'))`);
  const nth = await s.ev(`return [...r.querySelectorAll('.ag-inc')].findIndex((x) => x.textContent.includes('Kein Alarm, rechtzeitig deaktiviert') && x.querySelector('.ag-tag.cam'))`);
  check("Voralarm: das Ereignis \"Kein Alarm, rechtzeitig deaktiviert\" nennt die Zahl seiner Bilder", nth >= 0 && await s.ev(`return r.querySelectorAll('.ag-inc')[${nth}].querySelector('.ag-tag.cam').textContent.trim() === '86'`));
  await s.ev(`r.querySelectorAll('.ag-inc')[${nth}].querySelector('.ag-inc-head').click(); return 1`);
  const F = `r.querySelectorAll('.ag-inc')[${nth}].querySelector('.ag-film')`;
  check("Voralarm: aufgeklappt läuft der Film, er beginnt mit dem Anfang der Eingangsverzögerung, die Zeit davor ist da", await s.waitFor(`const f=${F}; return !!f?.querySelector('.ag-film-range') && Number(f.querySelector('.ag-film-range').value) === 30 && f.querySelector('.ag-film-at').textContent.endsWith('+0 s') && f.querySelector('.ag-film-n').textContent === 'Bild 31 von 43'`));
  check("Voralarm: der Schieber trägt PastVision und die Eingangsverzögerung, nie die Farbe des Alarms", await s.ev(`const t=${F}.querySelector('.ag-film-range').style.getPropertyValue('--track'); return t.includes('--ag-film-past') && t.includes('--ag-film-entry') && !t.includes('--ag-film-main') && t.indexOf('past') < t.indexOf('entry')`));
  await s.ev(`${F}.querySelector('.ag-film-th:last-child').click(); return 1`);
  await s.waitFor(`return Number(${F}.querySelector('.ag-film-range').value) === 42`);
  await s.ev(`${F}.querySelector('[data-film-act="prev"]').click(); return 1`);
  check("Voralarm: ein Bild kurz vor dem Deaktivieren trägt die Marke der Eingangsverzögerung", await s.waitFor(`const f=${F}; return Number(f.querySelector('.ag-film-range').value) === 41 && f.querySelector('.ag-film-ph').textContent.trim() === 'Eingangsverzögerung'`), await s.ev(`return ${F}.querySelector('.ag-film-ph').textContent.trim()`));
  check("Voralarm: keine Fehler", !s.errors.length, s.errors.join(" | "));
  await s.page.close();
}

await browser.close();
done();
