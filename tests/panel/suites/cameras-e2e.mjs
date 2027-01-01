// 2.48.0 (Entscheide des Nutzers 2027-01-01, Mockup kameras-v1 und PastVision): Kapitel "Kameras" unter Konfiguration › Anlage, Fenster "Kameras",
// "Kameras hinzufügen" und das einer Kamera, Reiter "Kameras" der Übersicht, Live-Fenster, Statuskachel und Sensoransicht. Der Film im Protokoll: camfilm-e2e.mjs.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
const IDS = ["camera.eingang", "camera.garten", "camera.einfahrt", "camera.flur"];

async function config(s) {
  await s.tap('[data-tab="config"]');
  await s.tap('[data-sub="system"]');
  await s.waitFor("return !!r.querySelector('.ag-cams')");
}
const calls = (s, type) => s.sim(`return window.__camCalls.filter((c) => c.type === "alarmageddon/${type}")`);
const closed = (s, id) => s.waitFor(`return !r.querySelector('#${id}').open`);

// Ohne Kamera: kein Reiter, im Kapitel nur die Zeile mit "Hinzufügen", keine Einstellung
{
  const s = await open(browser, { query: "&cams=new", prefs: { "@alarmageddon_view": JSON.stringify({ desktop: { layout: "cameras" } }) } });
  check("ohne Kamera: drei Darstellungen, kein Reiter \"Kameras\", die Liste ist zu sehen", await s.ev("return r.querySelectorAll('[data-seg=\"layout\"] > button[data-list-layout]').length === 3 && !r.querySelector('[data-list-layout=\"cameras\"]') && !!r.querySelector('.ag-ltable')"));
  await config(s);
  check("ohne Kamera: nur die Zeile mit \"Hinzufügen\", keine Einstellungen", await s.ev("const c=r.querySelector('.ag-cams'); return c.querySelectorAll('.ag-setrow').length === 1 && !!c.querySelector('[data-cam=\"add\"]') && !c.querySelector('[data-cam=\"open\"]')"));
  await s.tap('.ag-cams [data-cam="add"]');
  check("Hinzufügen: alle sechs Kameras von Home Assistant mit Bild, Name und Bereich", await s.ev("const k=[...r.querySelectorAll('#ag-camadd .ag-campk')]; return k.length === 6 && k.every((b) => b.querySelector('img') && b.querySelector('b').textContent && b.querySelector('small').textContent)"));
  check("Hinzufügen: ohne Auswahl ist der Knopf gesperrt", await s.ev("return r.querySelector('[data-cam=\"add-go\"]').disabled"));
  await (await s.el('[data-cam="add-q"]')).fill("gar");
  check("Hinzufügen: die Suche filtert nach Name und Bereich", await s.ev("return [...r.querySelectorAll('#ag-camadd .ag-campk b')].map((b) => b.textContent).join() === 'Garage,Garten' || [...r.querySelectorAll('#ag-camadd .ag-campk b')].map((b) => b.textContent).sort().join() === 'Einfahrt,Garage,Garten'"));
  await s.tap('[data-cam="add-q-clear"]');
  for (const id of ["camera.eingang", "camera.garten"]) await s.tap(`[data-cam="pick"][data-id="${id}"]`);
  check("Hinzufügen: der Knopf nennt die Zahl", await s.ev("const b=r.querySelector('[data-cam=\"add-go\"]'); return !b.disabled && b.textContent.trim() === '2 hinzufügen'"));
  await s.tap('[data-cam="add-go"]');
  check("Hinzufügen: danach steht die Liste der Kameras offen", await s.waitFor("return !r.querySelector('#ag-camadd').open && r.querySelector('#ag-camlist').open && r.querySelectorAll('.ag-camli').length === 2"));
  const sent = (await calls(s, "save_cameras"))[0];
  check("Hinzufügen: der Server bekommt beide für alle Sensoren, ohne die Schalter (er entscheidet nach der Batterie)", JSON.stringify(sent.cameras) === JSON.stringify([{ entity_id: "camera.eingang", all: true, sensors: [] }, { entity_id: "camera.garten", all: true, sensors: [] }]), JSON.stringify(sent.cameras));
  check("keine Fehler (neu)", !s.errors.length, s.errors.join(" | "));
  await s.page.close();
}

// Eine einzelne Kamera mit Batterie: ihr Fenster öffnet gleich, Überwachung und PastVision sind aus (der Server hat entschieden)
{
  const s = await open(browser, { mobile: true, query: "&cams=new" });
  await s.sim('window.__camBattery = ["camera.garten"]');
  await config(s);
  await s.tap('.ag-cams [data-cam="add"]');
  await s.tap('[data-cam="pick"][data-id="camera.garten"]');
  await s.tap('[data-cam="add-go"]');
  check("eine Kamera mit Batterie: ihr Fenster öffnet, Überwachung und PastVision sind aus", await s.waitFor("const d=r.querySelector('#ag-camedit'); return d.open && [...d.querySelectorAll('[data-cam=\"edit-tog\"]')].map((b) => b.getAttribute('aria-checked')).join() === 'false,false'", 8000));
  check("keine Fehler (Batterie)", !s.errors.length, s.errors.join(" | "));
  await s.page.close();
}

for (const mobile of [false, true]) {
  const tag = mobile ? "Handy" : "Desktop";
  const s = await open(browser, { mobile, query: "&cams=1" });
  // ----- Übersicht -----
  check(`${tag}: Statuskachel nennt die Kamera ohne Bild`, await s.ev("return [...r.querySelectorAll('.ag-rowbtn[data-cam=\"live\"]')].map((b) => b.textContent.trim()).join() === 'Kamera Einfahrt: kein Bild'"));
  await s.tap('[data-list-layout="cameras"]');
  check(`${tag}: vier Kacheln, ${mobile ? "eine" : "vier"} je Zeile`, await s.waitFor(`const t=[...r.querySelectorAll('.ag-camtile')]; return t.length === 4 && new Set(t.map((x) => Math.round(x.getBoundingClientRect().top))).size === ${mobile ? 4 : 1}`));
  check(`${tag}: Überschrift "Kameras", 4 Kameras (am Handy steht wie immer keine)`, await s.ev("return r.querySelector('.ag-list-head > .ag-h2').textContent === 'Kameras' && r.querySelector('.ag-list-count').textContent === '4 Kameras'"));
  check(`${tag}: Suche, Filter und "Ansicht" gehören zu den Sensoren und sind weg, die vier Reiter bleiben`, await s.ev("const v=(q) => { const e=r.querySelector('.ag-ov-tools '+q); return !!e && e.getBoundingClientRect().height > 0; }; return !v('.list-search') && !v('.ag-lchips') && !v('[data-list=\"view\"]') && r.querySelectorAll('.ag-layoutseg > button').length >= 4 && v('.ag-layoutseg')"));
  check(`${tag}: die Reiter stehen in einer Zeile und laufen nicht über`, await s.ev("const b=[...r.querySelectorAll('.ag-layoutseg > button')]; return new Set(b.map((x) => Math.round(x.getBoundingClientRect().top))).size === 1 && b.every((x) => x.scrollWidth <= x.clientWidth + 1)"));
  check(`${tag}: Bilder kommen mit Anmeldung (Blob), mit Alter`, await s.waitFor("const b=r.querySelector('.ag-camtile[data-id=\"camera.eingang\"] .ag-cam'); return b.querySelector('img').src.startsWith('blob:') && !b.querySelector('img').hidden && /vor|jetzt/.test(b.querySelector('[data-cam-age]').textContent)"));
  check(`${tag}: die Kamera ohne Bild ist orange umrandet und sagt, seit wann`, await s.ev("const t=r.querySelector('.ag-camtile[data-id=\"camera.einfahrt\"]'); return t.classList.contains('warn') && t.querySelector('.ag-cam-msg').innerText.replace(/\\s+/g,' ').trim() === 'Kein Bild seit 3 Std.'"));
  if (!mobile) check(`${tag}: kompakt: Zahl der Sensoren statt Pillen`, await s.ev("return [...r.querySelectorAll('.ag-camtile small[data-cam-sub]')].map((x) => x.textContent).join() === '2 Sensoren,2 Sensoren,1 Sensor,Alle Sensoren' && !r.querySelector('.ag-camtile .ag-campill')"));
  else check(`${tag}: gross: Pillen der Sensoren und Zeichen zum Vergrössern`, await s.ev("return r.querySelectorAll('.ag-camtile .ag-campill').length === 6 && !!r.querySelector('.ag-camtile .ag-cam-b.ico')"));
  // Nur sichtbare Kacheln holen Bilder
  if (mobile) {
    await s.ev("r.querySelector('.ag-content').scrollTop = 0");
    await s.page.waitForTimeout(900);
    await s.sim("window.__camFetches = []");
    await s.page.waitForTimeout(3600);
    check(`${tag}: was nicht zu sehen ist, holt keine Bilder`, (await s.sim("return window.__camFetches.length")) === 0);
  }
  // Im Hintergrund ruht alles
  await s.sim("window.__camFetches = []");
  await s.ev("Object.defineProperty(r.host.ownerDocument, 'visibilityState', { value: 'hidden', configurable: true }); r.host.ownerDocument.dispatchEvent(new Event('visibilitychange'))");
  await s.page.waitForTimeout(600);
  await s.sim("window.__camFetches = []");
  await s.page.waitForTimeout(3600);
  check(`${tag}: im Hintergrund holt das Panel keine Bilder`, (await s.sim("return window.__camFetches.length")) === 0);
  await s.ev("delete r.host.ownerDocument.visibilityState; r.host.ownerDocument.dispatchEvent(new Event('visibilitychange'))");

  // ----- Live-Fenster -----
  await s.sim("window.__camFetches = []");
  await s.tap('.ag-camtile[data-id="camera.eingang"]');
  check(`${tag}: Live-Fenster mit Zeichen, Uhrzeit und Bild`, await s.waitFor("const d=r.querySelector('#ag-camlive'); return d.open && !d.querySelector('.big [data-cam-ok].live').hidden && /^\\d{2}:\\d{2}:\\d{2}$/.test(d.querySelector('[data-cam-clock]').textContent)"));
  await s.page.waitForTimeout(1800);
  const live = await s.sim("return window.__camFetches.filter((f) => f.query.startsWith('?after='))");
  check(`${tag}: das Live-Bild fragt nach jedem neuen (?after=), nur für diese Kamera`, live.length >= 3 && live.every((f) => f.id === "camera.eingang"), JSON.stringify(live.slice(0, 5)));
  check(`${tag}: dahinter ruhen die Kacheln der Übersicht`, (await s.ev("return [...r.host.cameras._seen().seen.keys()].length")) <= 4);
  check(`${tag}: Zustand der zugehörigen Sensoren`, await s.ev("return [...r.querySelectorAll('#ag-camlive [data-cam-states] .ag-campill')].map((p) => p.textContent.trim()).join() === 'Haustür zu,Fenster Bad zu'"));
  await s.sim('window.__setState("binary_sensor.haustuer", "on")');
  check(`${tag}: geht die Tür auf, wird ihre Pille rot`, await s.waitFor("const p=r.querySelector('#ag-camlive [data-cam-states] .ag-campill'); return p.classList.contains('err') && p.textContent.trim() === 'Haustür offen'"));
  await s.tap('#ag-camlive .ag-camth[data-id="camera.garten"]');
  check(`${tag}: eine andere Kamera im Streifen wählen`, await s.waitFor("const d=r.querySelector('#ag-camlive'); return d.querySelector('h3').textContent.trim() === 'Garten' && d.querySelector('.ag-camth.on').dataset.id === 'camera.garten' && d.querySelectorAll('.ag-camth').length === 4"));
  await s.ev("r.querySelector('#ag-camlive').close()");
  await s.page.waitForTimeout(300);
  await s.sim("window.__camFetches = []");
  await s.page.waitForTimeout(1500);
  check(`${tag}: geschlossen fragt niemand mehr nach Live-Bildern`, (await s.sim("return window.__camFetches.filter((f) => f.query.startsWith('?after=')).length")) === 0);

  // ----- Kapitel -----
  await config(s);
  check(`${tag}: Kapitel zwischen "Eigene Töne" und "Selbsttest"`, await s.ev("const h=[...r.querySelectorAll('.ag-sys-form .ag-chap-t')].map((x) => x.textContent.trim()); const i=h.indexOf('Kameras'); return i > 0 && h[i-1] === 'Eigene Töne' && /Selbsttest|HealthCheck/.test(h[i+1])"), await s.ev("return [...r.querySelectorAll('.ag-sys-form .ag-chap-t')].map((x) => x.textContent.trim()).join(' | ')"));
  check(`${tag}: Zeile mit Zahl und Hinweis auf die Kamera ohne Bild`, await s.ev("const t=r.querySelector('.ag-camsum .ag-settx'); return t.innerText.replace(/\\s+/g,' ').trim() === '4 Kameras Kamera Einfahrt liefert kein Bild'"));
  check(`${tag}: die Karte hat nur die zwei Knöpfe "Hinzufügen" und "Einstellungen", keine Einstellung`, await s.ev("const c=r.querySelector('.ag-cams'); return [...c.querySelectorAll('button')].map((b) => b.textContent.trim()).join() === 'Hinzufügen,Einstellungen' && !c.querySelector('.ag-toggle, select')"));
  check(`${tag}: kein Element ragt aus der Karte`, await s.ev("const c=r.querySelector('.ag-cams').getBoundingClientRect(); return [...r.querySelectorAll('.ag-cams *')].every((e) => { const b=e.getBoundingClientRect(); return !b.width || (b.left >= c.left - 1 && b.right <= c.right + 1); })"));

  // ----- Fenster mit zwei Reitern: Einstellungen (2.49.0) -----
  const L = "#ag-camlist";
  await s.tap('.ag-cams [data-cam="open"]');
  check(`${tag}: das Fenster hat zwei gleich breite Reiter "Kameras" und "Einstellungen" und beginnt mit den Kameras`, await s.waitFor("const b=[...r.querySelectorAll('#ag-camlist .ag-camtabs > button')]; return b.map((x) => x.textContent.trim()).join() === 'Kameras,Einstellungen' && b[0].classList.contains('on') && Math.abs(b[0].offsetWidth - b[1].offsetWidth) <= 2 && !r.querySelector('#ag-camlist [data-cam=\"set-save\"]')"));
  await s.tap(`${L} [data-cam="tab"][data-v="set"]`);
  // Kapitel mit Titel und Strich (2.50.0, Vorgabe des Nutzers 2027-01-01): alles zum Film eines Alarms gehört zu PastVision, mit einem einzigen Schalter
  check(`${tag}: zwei Kapitel mit Strich davor, PastVision zuerst; "Bild aufs Handy" ist seit 2.51.0 eine Aktion`, await s.waitFor("const c=[...r.querySelectorAll('#ag-camlist .ag-chap-t')]; return c.map((x) => x.textContent.trim()).join() === 'PastVision,Überwachung' && c.every((x) => getComputedStyle(x, '::before').width === '4px')"));
  check(`${tag}: drei Schalter, alle an, keiner zum Speichern im Alarm`, await s.ev("const t=[...r.querySelectorAll('#ag-camlist [data-cam=\"tog\"]')]; return t.map((x) => x.dataset.key).join() === 'past,from_entry,check' && t.every((x) => x.getAttribute('aria-checked') === 'true')"));
  const inPast = "const p=r.querySelector('#ag-camlist [data-cam-row=\"past\"]');";
  check(`${tag}: bei PastVision stehen Zeiten, "Ein Bild alle", "Läuft", Eingangsverzögerung, Aufbewahren und Speicherplatz`, await s.ev(`${inPast} return ['past_seconds','seconds','every','past_always','from_entry','keep_days','max_mb'].every((k) => p.querySelector('[data-key="' + k + '"]'))`));
  check(`${tag}: die Grafik "Vor dem Alarm / Ab dem Alarm" ist immer zu sehen, mit den gewählten Zeiten`, await s.ev(`${inPast} const l=p.querySelector('.ag-camline'); return !l.closest('details') && l.offsetHeight > 20 && [...l.querySelectorAll('label')].map((x) => x.querySelector('small').textContent + ': ' + x.querySelector('select').selectedOptions[0].textContent).join() === 'Vor dem Alarm: 30 Sekunden,Ab dem Alarm: 2 Minuten'`));
  // Seit 2.52.0 (Wünsche des Nutzers 2027-01-01): die beiden Auswahlfelder gleich unter dem Strich, auf gleicher Höhe und gleich breit; nur dort
  const look = await s.ev(`${inPast} const box=(x) => { const b=x.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(Math.round); }; const l=p.querySelector('.ag-camline'); const [a, b]=[...l.querySelectorAll('select')].map(box); const c=box(l); return { a, b, c, n: p.querySelectorAll('[data-key="past_seconds"], [data-key="seconds"]').length, cut: [...l.querySelectorAll('small')].some((x) => x.scrollWidth > x.clientWidth || x.offsetHeight > 24) }`);
  check(`${tag}: beide Auswahlfelder stehen unter dem Strich, auf gleicher Höhe, gleich breit, 8 Pixel Abstand, und nur dort`, look.n === 2 && look.a[1] === look.b[1] && look.a[3] === look.b[3] && Math.abs(look.a[2] - look.b[2]) <= 1 && Math.abs(look.b[0] - look.a[0] - look.a[2] - 8) <= 1 && look.a[0] === look.c[0] && Math.abs(look.b[0] + look.b[2] - look.c[0] - look.c[2]) <= 1 && look.a[1] - look.c[1] < 60 && !look.cut, JSON.stringify(look));
  const block = await s.ev(`${inPast} const body=p.querySelector('.ag-settx'); const all=[...body.querySelectorAll('*')]; return { last: body.lastElementChild.className, lines: all.filter((x) => !x.matches('select, button, .ag-seg, .ag-seg *') && ['Top', 'Bottom'].some((e) => parseFloat(getComputedStyle(x)['border' + e + 'Width']) > 0)).map((x) => x.className), titles: [...body.querySelectorAll('b')].filter((x) => !x.closest('.ag-camfilm')).map((x) => x.textContent) }`);
  check(`${tag}: alles zu PastVision ist ein Block ohne Trennstrich und Zwischentitel, "Wie lang wird der Film?" steht zuletzt`, block.last.includes("ag-camfilm") && !block.lines.length && block.titles.length === 2, JSON.stringify(block));
  const tint = await s.ev(`${inPast} const css=(v) => { const i=document.createElement('i'); i.style.color='var(' + v + ')'; p.append(i); const c=getComputedStyle(i).color; i.remove(); return c; }; const g=css('--ag-success'), e=css('--ag-error'); return [...p.querySelectorAll('[data-key="past_always"]')].map((b) => [...b.querySelectorAll('svg')].map((x) => ({ [g]: 'grün', [e]: 'rot' })[getComputedStyle(x).color] || getComputedStyle(x).color).join('+')).join()`);
  check(`${tag}: "Immer" hat das grüne und das rote Schild, "Nur scharf" nur das rote`, tint === "grün+rot,rot", tint);
  check(`${tag}: PastVision reicht bis 5 Minuten zurück, oder beginnt erst mit dem Alarm`, await s.ev("return [...r.querySelector('#ag-camlist select[data-key=\"past_seconds\"]').options].map((o) => o.textContent).join() === 'nichts,10 Sekunden,30 Sekunden,1 Minute,2 Minuten,3 Minuten,5 Minuten'"));
  check(`${tag}: der Speicherplatz ist wählbar, 250 MB bis 10 GB`, await s.ev("return [...r.querySelector('#ag-camlist select[data-key=\"max_mb\"]').options].map((o) => o.textContent).join() === '250 MB,500 MB,1 GB,2 GB,5 GB,10 GB'"));
  const notes = () => s.ev(`${inPast} return [...p.querySelectorAll('.ag-camnote')].map((x) => x.innerText.trim())`);
  const note = async (i) => (await notes())[i] || "";
  check(`${tag}: die Notiz rechnet mit dem Takt und der Zeit davor (150 Bilder) und nennt den belegten Platz`, (await note(0)) === "Rund 150 Bilder oder 29 MB je Kamera und Alarm. Belegt: 24 MB von höchstens 500 MB.", await note(0));
  check(`${tag}: der Arbeitsspeicher steht darunter`, (await note(1)).startsWith("Braucht höchstens 10 MB Arbeitsspeicher je Kamera."), await note(1));
  check(`${tag}: nichts geändert: Speichern ist gesperrt, kein Punkt am Reiter`, await s.ev("return r.querySelector('[data-cam=\"set-save\"]').disabled && !r.querySelector('#ag-camlist .has-edit')"));
  // Info zum Aufklappen: nur der Text
  check(`${tag}: die Erklärung "Wie lang wird der Film?" ist zugeklappt`, await s.ev("return !r.querySelector('#ag-camlist .ag-camfilm').open"));
  await s.tap(`${L} [data-cam="film-about"]`);
  check(`${tag}: aufgeklappt: der Text zu beiden Zeiten, mehreren Alarmen und dem Platz, ohne zweite Grafik`, await s.waitFor("const d=r.querySelector('#ag-camlist .ag-camfilm'); const x=d.innerText; return d.open && !d.querySelector('.ag-camline') && ['Vor dem Alarm', 'Eingangsverzögerung', 'Ab dem Alarm', 'Jeder Alarm hat seinen eigenen Film', 'höchstens 500 MB'].every((v) => x.includes(v))"), await s.ev("return r.querySelector('#ag-camlist .ag-camfilm').innerText"));
  await s.tap(`${L} [data-cam="set"][data-key="every"][data-v="0.5"]`);
  check(`${tag}: halbe Sekunde gewählt: die Notiz rechnet neu, die Erklärung bleibt offen, Punkt am Reiter`, (await s.waitFor("return r.querySelector('#ag-camlist .ag-camfilm').open && !!r.querySelector('#ag-camlist .has-edit')")) && (await note(0)).startsWith("Rund 300 Bilder"), await note(0));
  const pick = async (key, v) => { await (await s.el(`${L} select[data-key="${key}"]`)).selectOption(String(v)); await s.page.waitForTimeout(150); };
  const line = () => s.ev("return [...r.querySelectorAll('#ag-camlist .ag-camline select')].map((x) => x.selectedOptions[0].textContent).join()");
  await pick("past_seconds", 300);
  check(`${tag}: 5 Minuten zurück: die Grafik folgt, der Takt bleibt, bei grossen Bildern sinkt die Bildqualität`, (await line()) === "5 Minuten,2 Minuten" && (await note(1)).startsWith("Braucht höchstens 64 MB Arbeitsspeicher je Kamera.") && (await note(1)).endsWith("sinkt die Bildqualität leicht, damit der Takt bleibt."), `${await line()} ${await note(1)}`);
  await pick("past_seconds", 0);
  check(`${tag}: nichts davor: der Film beginnt mit dem Alarm, keine laufende Aufnahme, kein Arbeitsspeicher`, (await line()) === "nichts,2 Minuten" && (await notes()).length === 1 && await s.ev("return !r.querySelector('#ag-camlist [data-key=\"past_always\"]')"), await line());
  await pick("past_seconds", 300);
  await pick("seconds", 600);
  await pick("max_mb", 250);
  check(`${tag}: reicht der Platz nicht für einen Film, steht es da`, (await note(0)).endsWith("höchstens 250 MB. Das reicht nicht für einen ganzen Film: er würde früher enden."), await note(0));
  await pick("max_mb", 2048);
  check(`${tag}: mit 2 GB reicht er, in GB geschrieben`, (await note(0)).endsWith("Belegt: 24 MB von höchstens 2 GB."), await note(0));
  await s.tap(`${L} [data-cam="tog"][data-key="past"]`);
  check(`${tag}: ohne PastVision gibt es keine Aufnahme und keine ihrer Einstellungen`, await s.waitFor("const p=r.querySelector('#ag-camlist [data-cam-row=\"past\"]'); return !p.querySelector('select, .ag-camline, .ag-camnote') && p.querySelectorAll('button').length === 1"));
  await s.tap(`${L} [data-cam="tog"][data-key="past"]`);
  await s.tap(`${L} [data-cam="tog"][data-key="check"]`);
  check(`${tag}: ohne Überwachung fallen ihre Auswahlfelder weg`, await s.waitFor("return !r.querySelector('[data-cam-row=\"check\"] select')"));
  check(`${tag}: nichts ragt aus dem Fenster`, await s.ev("const c=r.querySelector('#ag-camlist').getBoundingClientRect(); return [...r.querySelectorAll('#ag-camlist .ag-camset *')].every((e) => { const b=e.getBoundingClientRect(); return !b.width || (b.left >= c.left - 1 && b.right <= c.right + 1); })"));
  // Der Entwurf überlebt den anderen Reiter; Schliessen fragt nach
  await s.tap(`${L} [data-cam="tab"][data-v="cams"]`);
  check(`${tag}: im Reiter "Kameras" bleibt der Punkt, die Änderung ist noch da`, await s.ev("return r.querySelector('#ag-camlist [data-v=\"set\"]').classList.contains('has-edit') && r.host._dlgDirty(r.querySelector('#ag-camlist'))"));
  await s.tap(`${L} [data-cam="close"]`);
  check(`${tag}: Schliessen mit einer Änderung fragt nach`, await s.waitFor("return !!r.querySelector('#ag-confirm')?.open"));
  await s.tap('#ag-confirm [data-c="no"]');
  await s.tap(`${L} [data-cam="tab"][data-v="set"]`);
  await s.ev("window.__saves = []; const h=r.host._hass; const c=h.callWS.bind(h); h.callWS = (m) => { if (m.type === 'alarmageddon/save_system') window.__saves.push(Object.keys(m).sort().join()); return c(m); }; return 1");
  await s.tap(`${L} [data-cam="set-save"]`);
  check(`${tag}: gespeichert, das Fenster schliesst`, await closed(s, "ag-camlist"));
  check(`${tag}: alle Werte sind angekommen`, await s.waitFor("const c=r.host._system('e_haus')?.camera_settings; return c?.every === 0.5 && c.check === false && c.past === true && c.past_seconds === 300 && c.seconds === 600 && c.max_mb === 2048 && !('save' in c)", 8000));
  check(`${tag}: geschickt wurden nur die Einstellungen der Kameras, nichts von der Seite dahinter`, JSON.stringify(await s.ev("return window.__saves")) === '["camera_settings,entry_id,type"]', JSON.stringify(await s.ev("return window.__saves")));
  await s.waitFor("return !r.querySelector('.ag-root').classList.contains('ag-ldwrap')", 8000);

  // ----- Fenster "Kameras" und einer Kamera -----
  await s.tap('.ag-cams [data-cam="open"]');
  check(`${tag}: Liste mit vier Kameras, Bild, Sensoren und drei runden Knöpfen`, await s.waitFor("const l=[...r.querySelectorAll('.ag-camli')]; return l.length === 4 && l.every((x) => x.querySelectorAll('.ag-wf-btns > .ag-iconbtn').length === 3 && x.querySelector('.ag-campill')) && l[0].querySelector('.ag-iconbtn').getBoundingClientRect().width === 44"));
  check(`${tag}: "Kein Bild seit 3 Std." in Orange`, await s.ev("const l=r.querySelector('[data-cam-line=\"camera.einfahrt\"]'); return l.textContent === 'Kein Bild seit 3 Std.' && l.classList.contains('warn')"));
  await s.tap('[data-cam="edit"][data-id="camera.eingang"]');
  check(`${tag}: Fenster der Kamera: Live-Bild mit Grösse`, await s.waitFor("const d=r.querySelector('#ag-camedit'); return d.open && d.querySelector('[data-cam-size]').textContent === '1920 × 1080'"));
  check(`${tag}: nur die eigenen Sensoren sind gewählt, die Kameras der anderen stehen dabei`, await s.ev("const on=[...r.querySelectorAll('.ag-camsen.on')].map((x) => x.dataset.id).sort().join(); return on === 'binary_sensor.fenster_bad,binary_sensor.haustuer' && r.querySelector('.ag-camsen[data-id=\"binary_sensor.fenster_kueche\"] .ag-campill.cam').textContent.trim() === 'Garten'"));
  check(`${tag}: nur Sensoren, die einen Alarm auslösen (keine Messwerte)`, await s.ev("return [...r.querySelectorAll('.ag-camsen')].every((x) => x.dataset.id.startsWith('binary_sensor.'))"));
  await s.tap('.ag-camsen[data-id="binary_sensor.haustuer"]');
  await s.tap('.ag-camsen[data-id="binary_sensor.fenster_bad"]');
  check(`${tag}: ohne einen Sensor lässt sich nicht speichern`, await s.ev("return r.querySelector('#ag-camedit [data-cam=\"save\"]').disabled"));
  await s.tap('.ag-camsen[data-id="binary_sensor.terrassentuer"]');
  // Ungespeichertes: das X fragt nach
  check(`${tag}: das Fenster weiss, dass etwas geändert ist`, await s.ev("return r.host._dlgDirty(r.querySelector('#ag-camedit'))"));
  await s.tap('#ag-camedit [data-cam="save"]');
  check(`${tag}: gespeichert, das Fenster schliesst`, await closed(s, "ag-camedit"));
  const saved = (await calls(s, "save_cameras")).at(-1);
  check(`${tag}: der Server bekommt alle Kameras, die geänderte mit ihrem Sensor und ihren Schaltern`, saved.cameras.map((c) => c.entity_id).join() === IDS.join() && JSON.stringify(saved.cameras[0]) === JSON.stringify({ entity_id: "camera.eingang", all: false, sensors: ["binary_sensor.terrassentuer"], check: true, past: true }), JSON.stringify(saved.cameras[0]));
  await s.waitFor("return !r.querySelector('.ag-root').classList.contains('ag-ldwrap')", 8000);
  // Testbild
  await s.tap('[data-cam="edit"][data-id="camera.garten"]');
  await s.tap('#ag-camedit [data-cam="test"]');
  await s.tap('#ag-camtest [data-cam="test-go"]');
  check(`${tag}: Testbild: die Rückmeldung nennt, an wen es ging`, await s.waitFor("return [...r.querySelectorAll('.ag-toast')].some((t) => t.textContent.includes('Testbild gesendet an leo, partnerin'))"));
  await s.sim('window.__camTest = "camera_timeout"');
  await closed(s, "ag-camtest");
  await s.tap('#ag-camedit [data-cam="test"]');
  await s.tap('#ag-camtest [data-cam="test-go"]');
  check(`${tag}: Testbild ohne Antwort der Kamera: ein klarer Satz`, await s.waitFor("return [...r.querySelectorAll('.ag-toast')].some((t) => t.textContent.includes('Die Kamera hat kein Bild geliefert.'))"));
  check(`${tag}: danach bleibt das Fenster offen, für einen zweiten Versuch`, await s.ev("return r.querySelector('#ag-camtest').open && !r.querySelector('[data-cam=\"test-go\"]').disabled"));
  await s.tap('#ag-camtest [data-cam="test-close"]');
  await closed(s, "ag-camtest");
  await s.tap('#ag-camedit [data-cam="edit-all"][data-v="all"]');
  check(`${tag}: "Alle Sensoren": die Liste fällt weg`, await s.waitFor("return !r.querySelector('#ag-camedit .ag-camsens')"));
  await s.tap('#ag-camedit [data-cam="cancel"]');
  check(`${tag}: Abbrechen mit einer Änderung fragt nach`, await s.waitFor("return !!r.querySelector('#ag-confirm')?.open"));
  await s.tap('#ag-confirm [data-c="yes"]');
  check(`${tag}: verworfen, das Fenster schliesst`, await closed(s, "ag-camedit"));
  // Entfernen fragt nach
  await s.tap('[data-cam="del"][data-id="camera.garten"]');
  check(`${tag}: Entfernen fragt zuerst`, await s.waitFor("const d=r.querySelector('#ag-confirm'); return d?.open && d.textContent.includes('In Home Assistant bleibt sie')"));
  await s.tap('#ag-confirm [data-c="yes"]');
  check(`${tag}: danach drei Kameras`, await s.waitFor("return r.querySelectorAll('.ag-camli').length === 3", 8000));
  await s.tap('#ag-camlist [data-cam="close"]');
  await closed(s, "ag-camlist");
  await s.waitFor("return !r.querySelector('.ag-root').classList.contains('ag-ldwrap')", 8000);

  // ----- Sensoransicht -----
  await s.ev('r.host.sensorView.open("binary_sensor.fenster_bad")');
  await s.tap('.ag-sv-tile[data-tab="device"]');
  check(`${tag}: Sensoransicht: jede Kamera der Anlage mit Schalter, "Alle Sensoren" fest`, await s.waitFor("const t=[...r.querySelectorAll('.ag-sv-cams [data-cam=\"sen-tog\"]')]; return t.length === 3 && t.find((x) => x.dataset.id === 'camera.flur').disabled && !t.find((x) => x.dataset.id === 'camera.eingang').disabled"));
  await s.tap('.ag-sv-cams [data-cam="sen-tog"][data-id="camera.eingang"]');
  check(`${tag}: Sensoransicht: eingeschaltet gehört der Sensor zur Kamera`, await s.waitFor("return r.host._system('e_haus')?.cameras.find((c) => c.entity_id === 'camera.eingang').sensors.join() === 'binary_sensor.terrassentuer,binary_sensor.fenster_bad'", 8000));
  check(`${tag}: ein Messwert hat keine Kameras (er löst keinen Alarm aus)`, await s.ev("return r.host.cameras.sensorHtml('sensor.kuehlschrank_temperatur') === ''"));
  check(`${tag}: keine Fehler`, !s.errors.length, s.errors.join(" | "));
  await s.page.close();
}

// Ausgeschaltet (Privatsphäre) ist kein Fehler; ein fremder Name ist nie HTML
{
  const s = await open(browser, { query: "&cams=1", prefs: { "@alarmageddon_view": JSON.stringify({ desktop: { layout: "cameras" } }) } });
  await s.sim('window.__camError = { "camera.flur": "off" }; window.__camStatus = { "camera.flur": { off: true } }; window.__aliases = { "camera.garten": "<img src=x onerror=window.__xss=1>" }');
  await s.ev("return r.host._fetch()");
  check("ausgeschaltet: die Kachel sagt es, ohne Orange und ohne Meldung in der Statuskachel", await s.waitFor("const t=r.querySelector('.ag-camtile[data-id=\"camera.flur\"]'); return t && !t.classList.contains('warn') && t.querySelector('.ag-cam-msg').textContent === 'Ausgeschaltet' && !r.querySelector('.ag-rowbtn[data-cam=\"live\"]')", 8000));
  check("der Name einer Kamera ist Text, nie HTML", (await s.ev("return [...r.querySelectorAll('.ag-camtile-tx > b')].some((b) => b.textContent.startsWith('<img')) && !r.querySelector('.ag-camtile-tx img')")) && !(await s.ev("return !!window.__xss")));
  await s.page.close();
}

await browser.close();
done();
