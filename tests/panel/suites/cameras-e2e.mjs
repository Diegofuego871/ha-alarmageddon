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

// Ohne Kamera (seit 2.54.0, Wunsch des Nutzers 2027-01-02): der Reiter steht trotzdem da, die Ansicht sagt, was Kameras bringen, wie "Plan" ohne Plan;
// der Knopf öffnet die Auswahl gleich in der Übersicht, danach stehen dort die Kacheln
for (const mobile of [false, true]) {
  const tag = `ohne Kamera/${mobile ? "Handy" : "Desktop"}`;
  const s = await open(browser, { mobile, query: "&cams=new&plan=none" });
  check(`${tag}: vier Reiter in einer Zeile, "Kameras" zuletzt, nichts läuft über`, await s.ev("const b=[...r.querySelectorAll('.ag-layoutseg > button')]; return b.map((x) => x.dataset.listLayout).join() === 'list,cards,plan,cameras' && new Set(b.map((x) => Math.round(x.getBoundingClientRect().top))).size === 1 && b.every((x) => x.scrollWidth <= x.clientWidth + 1)"));
  const look = "const e=r.querySelector('.ag-ov-list .ag-pl-empty'); if (!e) return null; const q=(x) => { const b=e.querySelector(x).getBoundingClientRect(); return [Math.round(b.left + b.width / 2), Math.round(b.height)]; }; return { h: e.querySelector('h2').textContent, icon: q('.ag-oav'), btn: q(e.querySelector('.ag-btnrow') ? '.ag-btnrow' : '.ag-btn.primary'), cx: Math.round(e.getBoundingClientRect().left + e.getBoundingClientRect().width / 2) }";
  await s.tap('[data-list-layout="plan"]');
  await s.waitFor("return !!r.querySelector('.ag-ov-list .ag-pl-empty')");
  const plan = await s.ev(look);
  await s.tap('[data-list-layout="cameras"]');
  await s.waitFor("return !!r.querySelector('[data-cam-none]')");
  const cams = await s.ev(look);
  check(`${tag}: "Diese Anlage hat noch keine Kameras", gleich gebaut wie beim Plan (Symbol und Knöpfe mittig, gleich hoch)`, cams.h === "Diese Anlage hat noch keine Kameras" && JSON.stringify(cams.icon) === JSON.stringify(plan.icon) && JSON.stringify(cams.btn) === JSON.stringify(plan.btn) && cams.icon[0] === cams.cx, JSON.stringify({ plan, cams }));
  check(`${tag}: die Überschrift heisst "Kameras", ohne Anzahl`, await s.ev("return r.querySelector('.ag-list-head > .ag-h2').textContent === 'Kameras' && r.querySelector('.ag-list-count').textContent === ''"));
  check(`${tag}: Suche, Filter und Auswahl der Sensoren stehen hier nicht, auch nicht am Handy (bis 2.53.0 blieben dort drei Auswahlfelder ohne Wirkung)`, await s.ev("return ![...r.querySelectorAll('.ag-ov-tools [data-list], .ag-ov-sels [data-list]')].some((x) => x.getBoundingClientRect().width > 0)"));
  await s.tap('[data-cam-none] [data-cam="add"]');
  check(`${tag}: der Knopf öffnet die Auswahl, ohne die Übersicht zu verlassen`, await s.waitFor("return r.querySelector('#ag-camadd').open && r.host._tab === 'overview' && r.querySelectorAll('#ag-camadd .ag-campk').length === 6"));
  for (const id of ["camera.eingang", "camera.garten"]) await s.tap(`[data-cam="pick"][data-id="${id}"]`);
  await s.tap('[data-cam="add-go"]');
  await s.waitFor("return !r.querySelector('#ag-camadd').open && r.querySelector('#ag-camlist').open");
  await s.tap('#ag-camlist [data-cam="close"]');
  check(`${tag}: danach stehen die Kacheln in der Übersicht, mit Anzahl`, await s.waitFor("return !r.querySelector('dialog[open]') && !r.querySelector('[data-cam-none]') && r.querySelectorAll('.ag-camtile').length === 2 && r.querySelector('.ag-list-count').textContent === '2 Kameras'", 8000));
  check(`${tag}: keine Fehler`, !s.errors.length, s.errors.join(" | "));
  await s.page.close();
}

// "Tab ausblenden" neben "Kameras hinzufügen" (2.55.0, Wunsch des Nutzers 2027-01-02): sofort, für alle Anlagen, mit dem Ort des Schalters und "Rückgängig"
for (const [lang, mobile, width] of [["de", true, 390], ["de", false, 0], ["it", true, 320], ["fr", true, 320], ["ru", true, 320], ["es", true, 320], ["en", true, 390]]) {
  const tag = `Tab ausblenden/${lang}/${width || "Desktop"}`;
  const s = await open(browser, { mobile, lang, ...(width ? { size: { width, height: 700 } } : {}), query: "&cams=new", prefs: { "@alarmageddon_view": JSON.stringify({ desktop: { layout: "cameras" }, mobile: { layout: "cameras" } }) } });
  check(`${tag}: zwei Knöpfe nebeneinander, gleich hoch, kein Text läuft über, der zweite nicht in der Hauptfarbe`, await s.ev("const b=[...r.querySelectorAll('[data-cam-none] .ag-btn')], q=b.map((x) => x.getBoundingClientRect()); return b.map((x) => x.dataset.cam).join() === 'add,tab-hide' && q[0].top === q[1].top && q[0].height === q[1].height && q[0].right < q[1].left && q[1].right <= innerWidth && !b[1].classList.contains('primary') && b.every((x) => x.scrollWidth <= x.clientWidth + 1 && x.scrollHeight <= x.clientHeight + 1)"));
  const tabs = "[...r.querySelectorAll('.ag-layoutseg > button')].map((x) => x.dataset.listLayout).join()";
  const before = await s.sim("return JSON.stringify(window.__systems.map((x) => [x.instance, x.camera_settings]))");
  await s.tap('[data-cam="tab-hide"]');
  check(`${tag}: der Tab ist weg, es gilt die Liste`, await s.waitFor(`return ${tabs} === 'list,cards,plan' && !r.querySelector('[data-cam-none]') && r.querySelector('[data-list-layout="list"]').classList.contains('on')`));
  check(`${tag}: nur der Tab geht zum Server, keine Anlage lädt neu`, JSON.stringify(await s.sim("return window.__displayCalls.map(({ type, camera_tab, ...x }) => [type, camera_tab, Object.keys(x).filter((k) => k !== 'id').length])")) === '[["alarmageddon/save_display",false,0]]' && (await s.sim("return JSON.stringify(window.__systems.map((x) => [x.instance, x.camera_settings]))")) === before && !(await s.sim("return !!window.__reload")));
  const toast = await s.ev("const e=r.querySelector('.ag-toast'), b=e.getBoundingClientRect(); return { text: e.querySelector('span').textContent, undo: !!e.querySelector('.ag-toast-act'), fits: b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight }");
  check(`${tag}: die Meldung nennt den Ort des Schalters und trägt "Rückgängig"`, toast.undo && toast.fits && (toast.text.match(/›/g) || []).length === 3 && !/[{}]/.test(toast.text) && (lang !== "de" || toast.text === 'Tab "Kameras" ausgeblendet. Wieder einblenden: Konfiguration › Anlage › Kameras › Einstellungen.'), JSON.stringify(toast));
  await s.tap(".ag-toast-act");
  check(`${tag}: "Rückgängig" bringt den Tab zurück, mit der leeren Ansicht`, await s.waitFor(`return ${tabs} === 'list,cards,plan,cameras' && !!r.querySelector('[data-cam-none]') && !r.querySelector('.ag-toast')`) && (await s.sim("return window.__cameraTab === true && window.__displayCalls.length === 2")));
  if (lang === "de" && mobile) {
    await s.sim("window.__failDisplay = true; return 1");
    await s.tap('[data-cam="tab-hide"]');
    check(`${tag}: lehnt der Server ab, bleibt alles stehen, mit Fehlermeldung ohne "Rückgängig"`, await s.waitFor(`return !!r.querySelector('.ag-toast') && !r.querySelector('.ag-toast-act') && ${tabs} === 'list,cards,plan,cameras' && !!r.querySelector('[data-cam-none]')`));
    await s.sim("window.__failDisplay = false; return 1");
    await s.tap('[data-cam="tab-hide"]');
    check(`${tag}: danach geht der Knopf wieder`, await s.waitFor(`return ${tabs} === 'list,cards,plan'`));
  }
  check(`${tag}: keine Fehler`, !s.errors.length, s.errors.join(" | "));
  await s.page.close();
}

// Vier Ansichten kosten keine Zeile mehr (2.54.0): "Ansicht" fiel bei gängigen Breiten allein in eine neue, weil "Alle Arten" so breit war wie ihr längster
// Eintrag. Am kleinsten Handy bleibt jeder Text in seinem Reiter ("Telecamere")
for (const [width, rows] of [[1024, 3], [1180, 2], [1280, 2]]) {
  const s = await open(browser, { size: { width, height: 800 }, query: "&plan=sample" });
  await s.tap('[data-list-layout="plan"]');
  await s.waitFor("return !!r.querySelector('.ag-pl-stage')");
  const got = await s.ev("const y=[]; for (const x of r.querySelector('.ag-ov-tools .ag-tools').children) { const b=x.getBoundingClientRect(); if (b.width && !y.some((v) => Math.abs(v - b.top - b.height / 2) < 14)) y.push(b.top + b.height / 2); } return y.length");
  check(`Werkzeugzeile bei ${width} px: mit "Kameras" gleich viele Zeilen wie vorher (${rows})`, got === rows, got);
  await s.page.close();
}
{
  const s = await open(browser, { mobile: true, lang: "it", size: { width: 320, height: 640 } });
  check("320 px, Italienisch: kein Text ragt aus seinem Reiter, die Leiste passt", await s.ev("const g=r.querySelector('.ag-layoutseg'); return g.getBoundingClientRect().right <= innerWidth && [...g.querySelectorAll('button')].every((x) => { const t=document.createRange(); t.selectNodeContents(x); const c=t.getBoundingClientRect(), b=x.getBoundingClientRect(); return c.left >= b.left && c.right <= b.right; })"));
  await s.page.close();
}

// "Kamera-Tab anzeigen" (2.54.0, Wunsch des Nutzers 2027-01-02): Standard ein, zuoberst in den Einstellungen, ausschaltbar mit und ohne Kamera. Nur der Tab
// verschwindet; gespeichert wird er gemeinsam für alle Anlagen, und die Anlage lädt dafür nicht neu
for (const [cams, mobile] of [["new", true], ["1", true], ["1", false]]) {
  const tag = `Kamera-Tab/${cams === "1" ? "vier Kameras" : "ohne Kamera"}/${mobile ? "Handy" : "Desktop"}`;
  const s = await open(browser, { mobile, query: `&cams=${cams}`, prefs: { "@alarmageddon_view": JSON.stringify({ desktop: { layout: "cameras" }, mobile: { layout: "cameras" } }) } });
  const tabs = () => s.ev("return [...r.querySelectorAll('.ag-layoutseg > button')].map((x) => x.dataset.listLayout).join()");
  const settings = async () => {
    await config(s);
    await s.tap('.ag-cams [data-cam="open"]');
    await s.waitFor("return r.querySelector('#ag-camlist').open");
    if (cams === "1") await s.tap('#ag-camlist [data-cam="tab"][data-v="set"]');
  };
  const TOG = '#ag-camlist [data-cam="tog"][data-key="show_tab"]';
  check(`${tag}: Standard ein`, (await tabs()) === "list,cards,plan,cameras");
  await settings();
  check(`${tag}: der Schalter steht zuoberst, im eigenen Kapitel "Übersicht"${cams === "1" ? ", über PastVision" : "; ohne Kamera steht nichts anderes da"}`, (await s.ev("const d=r.querySelector('#ag-camlist'); return [d.querySelector('[data-cam=\"tog\"]').dataset.key, d.querySelector('[data-cam=\"tog\"]').getAttribute('aria-checked'), ...[...d.querySelectorAll('.ag-chap-t')].map((x) => x.textContent)].join('|')")) === (cams === "1" ? "show_tab|true|Übersicht|PastVision|Überwachung" : "show_tab|true|Übersicht"), await s.ev("return [...r.querySelectorAll('#ag-camlist .ag-chap-t')].map((x) => x.textContent).join('|')"));
  check(`${tag}: Titel und Erklärung, mit mehreren Anlagen "Gilt für alle Anlagen."`, await s.ev("const x=r.querySelector('#ag-camlist [data-cam-row=\"show_tab\"]'); return x.querySelector('b').textContent === 'Kamera-Tab anzeigen' && x.querySelector('small').textContent.endsWith('nur der Tab fehlt. Gilt für alle Anlagen.') && r.querySelector('#ag-camlist [data-cam=\"set-save\"]').disabled"));
  const before = await s.sim("return JSON.stringify(window.__systems.map((x) => [x.instance, x.camera_settings]))");
  await s.tap(TOG);
  check(`${tag}: erst "Speichern" gilt`, await s.ev("return !r.querySelector('#ag-camlist [data-cam=\"set-save\"]').disabled") && !(await s.sim("return !!window.__displayCalls")));
  await s.tap('#ag-camlist [data-cam="set-save"]');
  await closed(s, "ag-camlist");
  check(`${tag}: nur der Tab geht zum Server, die Anlage lädt nicht neu`, JSON.stringify(await s.sim("return window.__displayCalls.map(({ type, camera_tab, ...x }) => [type, camera_tab, Object.keys(x).filter((k) => k !== 'id').length])")) === '[["alarmageddon/save_display",false,0]]' && (await s.sim("return JSON.stringify(window.__systems.map((x) => [x.instance, x.camera_settings]))")) === before && !(await s.sim("return !!window.__reload")));
  await s.tap('[data-tab="overview"]');
  check(`${tag}: der Tab ist weg, es gilt die Liste`, await s.waitFor("return [...r.querySelectorAll('.ag-layoutseg > button')].map((x) => x.dataset.listLayout).join() === 'list,cards,plan' && r.querySelector('[data-list-layout=\"list\"]').classList.contains('on') && !r.querySelector('[data-cam-none]') && !r.querySelector('.ag-camtile') && r.querySelector('.ag-list-head > .ag-h2').textContent !== 'Kameras'"));
  await s.tap('[data-list="view"]');
  await s.waitFor("return r.getElementById('ag-view').open");
  await s.ev("r.querySelector('#ag-view [data-list=\"vhome\"][data-value=\"overview\"]').click(); return 1");
  check(`${tag}: auch die Standardansicht bietet "Kameras" nicht mehr an`, await s.ev("return [...r.querySelectorAll('#ag-view [data-seg=\"view-homelayout\"] > button')].map((x) => x.dataset.value).join() === 'last,list,cards,plan'"));
  await s.ev("r.getElementById('ag-view').close(); return 1");
  // Von einem anderen Gerät wieder eingeschaltet: die Leiste folgt beim nächsten Abruf, und die gemerkte Wahl gilt wieder
  await s.sim("window.__cameraTab = true; return 1");
  await s.ev("r.host._fetch(); return 1");
  check(`${tag}: woanders wieder eingeschaltet: der Tab kommt beim nächsten Abruf zurück, mit der gemerkten Wahl`, await s.waitFor("return [...r.querySelectorAll('.ag-layoutseg > button')].map((x) => x.dataset.listLayout).join() === 'list,cards,plan,cameras' && r.querySelector('[data-list-layout=\"cameras\"]').classList.contains('on')"));
  if (cams === "1" && !mobile) {
    await settings();
    await s.tap(TOG);
    await s.tap('#ag-camlist [data-cam="tog"][data-key="check"]');
    await s.tap('#ag-camlist [data-cam="set-save"]');
    await closed(s, "ag-camlist");
    check(`${tag}: mit einer Einstellung der Anlage zusammen: beides ist gespeichert, der Tab steht nicht bei der Anlage`, await s.sim("const c=window.__systems.find((x) => x.entry_id === 'e_haus').camera_settings; return window.__cameraTab === false && c.check === false && !('show_tab' in c)"));
  }
  check(`${tag}: keine Fehler`, !s.errors.length, s.errors.join(" | "));
  await s.page.close();
}

// Ohne Kamera: im Kapitel die Zeile mit "Hinzufügen" und (seit 2.54.0) "Einstellungen"
{
  const s = await open(browser, { query: "&cams=new", prefs: { "@alarmageddon_view": JSON.stringify({ desktop: { layout: "cameras" } }) } });
  check("ohne Kamera: wer zuletzt \"Kameras\" gewählt hatte, sieht die leere Ansicht, nicht die Liste", await s.ev("return !!r.querySelector('[data-cam-none]') && !r.querySelector('.ag-ltable') && r.querySelector('[data-list-layout=\"cameras\"]').classList.contains('on')"));
  await config(s);
  check("ohne Kamera: eine Zeile mit \"Hinzufügen\" und \"Einstellungen\"", await s.ev("const c=r.querySelector('.ag-cams'); return c.querySelectorAll('.ag-setrow').length === 1 && !!c.querySelector('[data-cam=\"add\"]') && !!c.querySelector('[data-cam=\"open\"]')"));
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
  await s.sim('window.__setState("binary_sensor.haustuer", "on")');
  await s.page.waitForTimeout(900);
  check(`${tag}: keine Pillen der Sensoren im Live-Fenster, auch nicht von einer offenen Tür (Wunsch des Nutzers 2027-01-01)`, await s.ev("const d=r.querySelector('#ag-camlive'); return !d.querySelector('.ag-campill, .ag-campills') && !d.textContent.includes('Haustür')"));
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
  check(`${tag}: drei Kapitel mit Strich davor, zuerst der Tab der Übersicht (2.54.0), dann PastVision; "Bild aufs Handy" ist seit 2.51.0 eine Aktion`, await s.waitFor("const c=[...r.querySelectorAll('#ag-camlist .ag-chap-t')]; return c.map((x) => x.textContent.trim()).join() === 'Übersicht,PastVision,Überwachung' && c.every((x) => getComputedStyle(x, '::before').width === '4px')"));
  check(`${tag}: sechs Schalter, alle an ausser "Film behalten …" (seit 2.57.0), keiner zum Speichern im Alarm`, await s.ev("const t=[...r.querySelectorAll('#ag-camlist [data-cam=\"tog\"]')]; return t.map((x) => x.dataset.key).join() === 'show_tab,past,video,from_entry,keep_entry,check' && t.every((x) => x.getAttribute('aria-checked') === String(x.dataset.key !== 'keep_entry'))"));
  // "Film behalten, wenn rechtzeitig deaktiviert wird" (2.57.0, Wunsch und Entscheide des Nutzers 2027-01-02): Standard aus, gleich unter "Schon ab der
  // Eingangsverzögerung", nur solange von dort an Bilder kommen
  const row = (key) => s.ev(`const x=r.querySelector('#ag-camlist [data-cam-row="${key}"]'); return x ? [x.querySelector('b').textContent, x.querySelector('small').textContent, x.querySelector('[data-cam="tog"]').getAttribute('aria-checked')].join('|') : ''`);
  check(`${tag}: der neue Schalter steht gleich unter "Schon ab der Eingangsverzögerung", gleich gebaut, und sagt, was er speichert und was zuerst wegfällt`, (await row("keep_entry")) === "Film behalten, wenn rechtzeitig deaktiviert wird|Der Film bleibt dann auch ohne Alarm im Protokoll: die Zeit davor und die Eingangsverzögerung. So wird jedes Heimkommen mit Eingangsverzögerung gespeichert. Ist der Speicherplatz voll, fallen diese Filme zuerst weg.|false" && await s.ev("const a=r.querySelector('#ag-camlist [data-cam-row=\"from_entry\"]'), b=r.querySelector('#ag-camlist [data-cam-row=\"keep_entry\"]'); return a.nextElementSibling === b && a.className === b.className && a.getBoundingClientRect().left === b.getBoundingClientRect().left"), await row("keep_entry"));
  check(`${tag}: solange er aus ist, sagt die Zeile darüber, dass die Aufnahme sofort gelöscht wird`, (await row("from_entry")) === "Schon ab der Eingangsverzögerung|Zeigt, wer hereinkommt. Wird rechtzeitig deaktiviert, wird diese Aufnahme sofort gelöscht.|true", await row("from_entry"));
  await s.tap(`${L} [data-cam="tog"][data-key="keep_entry"]`);
  check(`${tag}: eingeschaltet: der Satz vom Löschen ist weg, und "Wie lang wird der Film?" nennt es`, (await row("from_entry")) === "Schon ab der Eingangsverzögerung|Zeigt, wer hereinkommt.|true" && (await row("keep_entry")).endsWith("|true") && await s.ev("return r.querySelector('#ag-camlist .ag-camfilm').textContent.includes('Wird rechtzeitig deaktiviert, bleibt der Film trotzdem und endet dort.')"));
  await s.tap(`${L} [data-cam="tog"][data-key="from_entry"]`);
  check(`${tag}: ohne Bilder ab der Eingangsverzögerung gibt es den Schalter nicht`, (await row("keep_entry")) === "" && !(await s.ev("return r.querySelector('#ag-camlist .ag-camfilm').textContent.includes('bleibt der Film trotzdem')")));
  await s.tap(`${L} [data-cam="tog"][data-key="from_entry"]`);
  check(`${tag}: wieder ein: er steht da wie gewählt`, (await row("keep_entry")).endsWith("|true"));
  await s.tap(`${L} [data-cam="tog"][data-key="keep_entry"]`);
  const inPast = "const p=r.querySelector('#ag-camlist [data-cam-row=\"past\"]');";
  check(`${tag}: bei PastVision stehen Zeiten, "Ein Bild alle", "Läuft", Eingangsverzögerung, Aufbewahren und Speicherplatz`, await s.ev(`${inPast} return ['past_seconds','seconds','every','past_always','from_entry','keep_days','max_mb'].every((k) => p.querySelector('[data-key="' + k + '"]'))`));
  check(`${tag}: "Ein Bild alle" bietet sechs Stufen in einer Zeile, ab 0,25 s (4 Bilder pro Sekunde, seit 2.58.0), keine abgeschnitten`, await s.ev(`${inPast} const g=p.querySelector('[data-seg="cam-every"]'), b=[...g.querySelectorAll('button')]; return b.map((x) => x.textContent.trim()).join('|') === '0,25 s|0,5 s|1 s|2 s|5 s|10 s' && new Set(b.map((x) => Math.round(x.getBoundingClientRect().top))).size === 1 && b.every((x) => x.scrollWidth <= x.clientWidth + 1) && g.getBoundingClientRect().right <= r.querySelector('#ag-camlist').getBoundingClientRect().right + 1`));
  // Der Takt gilt nur für einzelne Bilder (2.60.0, Meldung des Nutzers 2027-01-02): mit Video steht er nur da, wenn eine Kamera keines hat, und nennt sie
  check(`${tag}: "Ein Bild alle" steht unter "Als Video aufnehmen" und sagt, für welche Kamera es gilt`, await s.ev(`${inPast} const v=p.querySelector('[data-cam-row="video"]'), g=p.querySelector('[data-seg="cam-every"]'), n=p.querySelector('.ag-campace'); return !!(v.compareDocumentPosition(g) & 4) && n.textContent === 'Gilt nur für Kameras ohne Video: Einfahrt' && n.getBoundingClientRect().top >= g.getBoundingClientRect().bottom`));
  const wire = async (code) => { await s.sim(code); await s.ev("return r.host._fetch()"); await s.ev("r.host.cameras.refreshList(); return 1"); };
  await s.ev("r.host._hass.states['camera.einfahrt'].attributes.supported_features = 2; return 1");
  await wire("return 1");
  check(`${tag}: haben alle Kameras Video, gibt es keinen Takt`, await s.waitFor(`${inPast} return !p.querySelector('[data-seg="cam-every"]') && !p.querySelector('.ag-campace')`));
  await wire("window.__camStatus = { ...window.__camStatus, 'camera.garten': { video_off: 'timeout' } }; return 1");
  check(`${tag}: lässt sich eine nicht mitschneiden, gilt er für sie`, await s.waitFor(`${inPast} return p.querySelector('.ag-campace')?.textContent === 'Gilt nur für Kameras ohne Video: Garten'`));
  await s.ev("r.host._hass.states['camera.einfahrt'].attributes.supported_features = 0; return 1");
  await wire("delete window.__camStatus['camera.garten']; return 1");
  check(`${tag}: die Grafik "Vor dem Alarm / Ab dem Alarm" ist immer zu sehen, mit den gewählten Zeiten`, await s.ev(`${inPast} const l=p.querySelector('.ag-camline'); return !l.closest('details') && l.offsetHeight > 20 && [...l.querySelectorAll('label')].map((x) => x.querySelector('small').textContent + ': ' + x.querySelector('select').selectedOptions[0].textContent).join() === 'Vor dem Alarm: 30 Sekunden,Ab dem Alarm: 2 Minuten'`));
  // Seit 2.52.0 (Wünsche des Nutzers 2027-01-01): die beiden Auswahlfelder gleich unter dem Strich, auf gleicher Höhe und gleich breit; nur dort
  const look = await s.ev(`${inPast} const box=(x) => { const b=x.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(Math.round); }; const l=p.querySelector('.ag-camline'); const [a, b]=[...l.querySelectorAll('select')].map(box); const c=box(l); return { a, b, c, n: p.querySelectorAll('[data-key="past_seconds"], [data-key="seconds"]').length, cut: [...l.querySelectorAll('small')].some((x) => x.scrollWidth > x.clientWidth || x.offsetHeight > 24) }`);
  check(`${tag}: beide Auswahlfelder stehen unter dem Strich, auf gleicher Höhe, gleich breit, 8 Pixel Abstand, und nur dort`, look.n === 2 && look.a[1] === look.b[1] && look.a[3] === look.b[3] && Math.abs(look.a[2] - look.b[2]) <= 1 && Math.abs(look.b[0] - look.a[0] - look.a[2] - 8) <= 1 && look.a[0] === look.c[0] && Math.abs(look.b[0] + look.b[2] - look.c[0] - look.c[2]) <= 1 && look.a[1] - look.c[1] < 60 && !look.cut, JSON.stringify(look));
  const block = await s.ev(`${inPast} const body=p.querySelector('.ag-settx'); const all=[...body.querySelectorAll('*')]; return { last: body.lastElementChild.className, lines: all.filter((x) => !x.matches('select, button, .ag-seg, .ag-seg *') && ['Top', 'Bottom'].some((e) => parseFloat(getComputedStyle(x)['border' + e + 'Width']) > 0)).map((x) => x.className), titles: [...body.querySelectorAll('b')].filter((x) => !x.closest('.ag-camfilm')).map((x) => x.textContent) }`);
  check(`${tag}: alles zu PastVision ist ein Block ohne Trennstrich und Zwischentitel, "Wie lang wird der Film?" steht zuletzt`, block.last.includes("ag-camfilm") && !block.lines.length && block.titles.join() === "Ein Film von jedem Alarm,Als Video aufnehmen,Schon ab der Eingangsverzögerung,Film behalten, wenn rechtzeitig deaktiviert wird", JSON.stringify(block));
  const tint = await s.ev(`${inPast} const css=(v) => { const i=document.createElement('i'); i.style.color='var(' + v + ')'; p.append(i); const c=getComputedStyle(i).color; i.remove(); return c; }; const g=css('--ag-success'), e=css('--ag-error'); return [...p.querySelectorAll('[data-key="past_always"]')].map((b) => [...b.querySelectorAll('svg')].map((x) => ({ [g]: 'grün', [e]: 'rot' })[getComputedStyle(x).color] || getComputedStyle(x).color).join('+')).join()`);
  check(`${tag}: "Immer" hat das grüne und das rote Schild, "Nur scharf" nur das rote`, tint === "grün+rot,rot", tint);
  check(`${tag}: PastVision reicht bis 5 Minuten zurück, oder beginnt erst mit dem Alarm`, await s.ev("return [...r.querySelector('#ag-camlist select[data-key=\"past_seconds\"]').options].map((o) => o.textContent).join() === 'nichts,10 Sekunden,30 Sekunden,1 Minute,2 Minuten,3 Minuten,5 Minuten'"));
  check(`${tag}: der Speicherplatz ist wählbar, 250 MB bis 10 GB`, await s.ev("return [...r.querySelector('#ag-camlist select[data-key=\"max_mb\"]').options].map((o) => o.textContent).join() === '250 MB,500 MB,1 GB,2 GB,5 GB,10 GB'"));
  const notes = () => s.ev(`${inPast} return [...p.querySelectorAll('.ag-camnote')].map((x) => x.innerText.trim())`);
  const note = async (i) => (await notes())[i] || "";
  check(`${tag}: nichts geändert: Speichern ist gesperrt, kein Punkt am Reiter`, await s.ev("return r.querySelector('[data-cam=\"set-save\"]').disabled && !r.querySelector('#ag-camlist .has-edit')"));
  // "Als Video aufnehmen" (2.59.0, Entscheid des Nutzers 2027-01-02): Standard ein, zuoberst im Block von PastVision. Der Platz zählt dann nach dem, was die
  // Kamera sendet (hier noch nichts gemessen: 300 KB je Sekunde), nicht nach Bildern
  {
    const PAST = "const p=r.querySelector('#ag-camlist [data-cam-row=\"past\"]');";
    const notes = () => s.ev(`${PAST} return [...p.querySelectorAll('.ag-camnote')].map((x) => x.innerText.trim())`);
    check(`${tag}: "Als Video aufnehmen" steht über "Schon ab der Eingangsverzögerung" und sagt, was es heisst und was Geräte ohne das Format bekommen`, await s.ev(`${PAST} const rows=[...p.querySelectorAll('.ag-camsub')]; const row=p.querySelector('[data-cam-row="video"]'); return rows[0] === row && row.querySelector('b').textContent === 'Als Video aufnehmen' && /unverändert mitgeschnitten/.test(row.innerText) && /bekommen stattdessen Bilder/.test(row.innerText) && /Kameras ohne Videostrom/.test(row.innerText)`));
    check(`${tag}: mit Video nennt die Notiz den Platz für das Video, und der Arbeitsspeicher rechnet damit`, (await notes())[0] === "Rund 44 MB Video je Kamera und Alarm. Belegt: 24 MB von höchstens 500 MB." && (await notes())[1].startsWith("Braucht höchstens 9 MB Arbeitsspeicher je Kamera."), (await notes()).join(" | "));
    await s.sim("window.__camRate = 600 * 1024; return 1");
    await s.ev("r.host._fetch(); return 1");
    check(`${tag}: hat der Server gemessen, was die Kameras senden, zählt das`, await s.waitFor(`${PAST} return p.querySelector('.ag-camnote')?.innerText.trim().startsWith('Rund 88 MB Video')`), (await notes()).join(" | "));
    await s.sim("window.__camRate = 0; return 1");
    await s.tap(`${L} [data-cam="tog"][data-key="video"]`);
    check(`${tag}: ausgeschaltet: einzelne Bilder wie bis 2.58.0, alles Weitere rechnet wieder mit Bildern`, await s.waitFor(`${PAST} return p.querySelector('[data-cam="tog"][data-key="video"]').getAttribute('aria-checked') === 'false' && p.querySelector('.ag-camnote').innerText.trim().startsWith('Rund 150 Bilder')`), (await notes()).join(" | "));
  }
  check(`${tag}: die Notiz rechnet mit dem Takt und der Zeit davor (150 Bilder) und nennt den belegten Platz`, (await note(0)) === "Rund 150 Bilder oder 29 MB je Kamera und Alarm. Belegt: 24 MB von höchstens 500 MB.", await note(0));
  check(`${tag}: der Arbeitsspeicher steht darunter`, (await note(1)).startsWith("Braucht höchstens 10 MB Arbeitsspeicher je Kamera."), await note(1));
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
  await s.tap(`${L} [data-cam="tog"][data-key="keep_entry"]`);
  await s.ev("window.__saves = []; const h=r.host._hass; const c=h.callWS.bind(h); h.callWS = (m) => { if (m.type === 'alarmageddon/save_system') window.__saves.push(Object.keys(m).sort().join()); return c(m); }; return 1");
  await s.tap(`${L} [data-cam="set-save"]`);
  check(`${tag}: gespeichert, das Fenster schliesst`, await closed(s, "ag-camlist"));
  check(`${tag}: alle Werte sind angekommen`, await s.waitFor("const c=r.host._system('e_haus')?.camera_settings; return c?.every === 0.5 && c.check === false && c.past === true && c.past_seconds === 300 && c.seconds === 600 && c.max_mb === 2048 && c.from_entry === true && c.keep_entry === true && c.video === false && !('save' in c)", 8000));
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
