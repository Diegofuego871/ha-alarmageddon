// 2.1.0 (Wunsch des Nutzers 2026-12-09, Mockup kopf-reiter-v1, Variante A "Einsaugen"; 2.1.1 ohne Nachfedern, Leiste 50 px): wo die Leiste mit dem Menüknopf steht, werden die drei
// Hauptreiter beim Scrollen Pixel für Pixel verkleinert in die Leiste gezogen und bleiben dort. Ein Wechsel über die Leiste beginnt die neue Seite
// oben, gerade so weit gescrollt, dass die Reiter in der Leiste bleiben. Die Kapsel lässt sich greifen und ziehen wie in jeder Reiterleiste.
// Geprüft mit echten Fingergesten (CDP), je Sprache; dazu Computer mit sichtbarer Seitenleiste, Kioskmodus und das alte iframe-Panel (keine Leiste).
import { launch, open, check, done } from "../lib.mjs";

const J = JSON.stringify;
const browser = await launch();
const ST = 47;
// Schriftgrösse der grossen und der angedockten Reiter und ob jeder angedockte Reiter seinen Inhalt fasst (0 = passt, sonst die fehlenden Pixel)
const FONTS = `const big=[...r.querySelectorAll('.ag-content > .ag-head > .ag-tabs > button')], mini=[...r.querySelectorAll('.ag-tabmini > button')];
  const px=(e) => parseFloat(getComputedStyle(e).fontSize);
  return { big: big.map(px), mini: mini.map(px), right: Math.round(r.querySelector('.ag-tabmini').getBoundingClientRect().right),
    fit: mini.map((b) => { const br=b.getBoundingClientRect(), i=b.querySelector('svg').getBoundingClientRect(), sp=b.querySelector('span'), t=sp.getBoundingClientRect();
      return Math.max(0, Math.ceil(br.left - i.left), Math.ceil(t.right - br.right), b.scrollWidth - b.clientWidth, sp.scrollWidth - Math.ceil(t.width)); }) }`;

for (const lang of ["de", "en"]) {
  const s = await open(browser, { mobile: true, lang, theme: "dark", query: `&inset=${ST},34` });
  const state = () => s.ev(`const c=r.querySelector('.ag-content'); const big=c.querySelector(':scope > .ag-head > .ag-tabs'); const w=r.querySelector('.ag-tabmini-wrap');
    const m=w.querySelector('.ag-tabmini'); const on=m && m.querySelector(':scope > button.on'); const pill=m && m.querySelector(':scope > .ag-pill');
    const wr=w.getBoundingClientRect(); const mr=m ? m.getBoundingClientRect() : null; const pr=pill ? pill.getBoundingClientRect() : null; const orr=on ? on.getBoundingClientRect() : null;
    return { st: c.scrollTop, tab: r.host._tab, on: w.classList.contains('on'), bigVis: big ? big.style.visibility : 'none', hold: !!m && m.hasAttribute('data-seg-hold'),
      wrapTop: Math.round(wr.top), wrapH: Math.round(wr.height), miniTop: mr && Math.round(mr.top), miniBottom: mr && Math.round(mr.bottom), miniLeft: mr && Math.round(mr.left),
      menuRight: Math.round(r.querySelector('.ag-menubtn').getBoundingClientRect().right), contentTop: Math.round(c.getBoundingClientRect().top),
      pillOk: !!(pr && orr) && Math.abs(pr.left - orr.left) < 1.5 && Math.abs(pr.width - orr.width) < 1.5 && Math.abs(pr.top - orr.top) < 1.5 && Math.abs(pr.height - orr.height) < 1.5, p: big ? r.host._miniProgress(big) : -1,
      transforms: m ? [...m.querySelectorAll(':scope > button > svg, :scope > button > span')].map((x) => x.style.transform).filter(Boolean).length : -1, dock: r.host._dockTop || 0 }`);
  // Echter Finger (CDP) statt Playwright: dessen Tippen scrollt ein klebendes Element erst ins Bild und damit die Seite nach oben
  const finger = async (sel) => {
    const [x, y] = await s.ev(`const b=r.querySelector('${sel}').getBoundingClientRect(); const o=frameElement ? frameElement.getBoundingClientRect() : { left: 0, top: 0 }; return [b.left + o.left + b.width / 2, b.top + o.top + b.height / 2]`);
    const cdp = await s.ctx.newCDPSession(s.page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();
  };
  const scrollTo = async (y) => {
    await s.ev(`const c=r.querySelector('.ag-content'); c.dispatchEvent(new Event('touchstart')); c.scrollTop = ${y}; return 1`); // wie ein Finger: zuerst berühren, dann scrollen
    await s.page.waitForTimeout(250);
  };

  // ----- Oben: grosse Reiter, nichts in der Leiste -----
  await scrollTo(0);
  let a = await state();
  check(`${lang}: oben stehen die grossen Reiter, die Leiste zeigt nur den Menüknopf`, !a.on && a.bigVis === "" && a.p === 0, J(a));
  check(`${lang}: jeder Selektor auf einen Reiter findet zuerst die grossen Reiter (Suiten, Tastatur)`, await s.ev(`return !!r.querySelector('[data-tab="log"]').closest('.ag-head')`));
  check(`${lang}: mit der Leiste klebt der Kopf nicht mehr (er scrollt weg, die Reiter wandern in die Leiste)`, await s.ev("return !r.querySelector('.ag-content > .ag-head').classList.contains('ag-stk')"));

  // ----- Unterwegs: halb eingesogen -----
  const off = await s.ev("const c=r.querySelector('.ag-content'); const b=c.querySelector(':scope > .ag-head > .ag-tabs'); return Math.round(b.getBoundingClientRect().top - c.getBoundingClientRect().top + c.scrollTop)");
  const h = await s.ev("return r.querySelector('.ag-content > .ag-head > .ag-tabs').offsetHeight");
  await scrollTo(off + Math.round(h * 0.4));
  a = await state();
  check(`${lang}: halb gescrollt: die Reiter stecken halb in der Leiste, die grossen sind verborgen, die Kapsel führt das Panel`, a.on && a.bigVis === "hidden" && a.p > 0.2 && a.p < 0.8 && a.hold && a.transforms > 0, J(a));

  // Unterwegs liegt kein Symbol über seinem Text (2.1.1, Bildschirmaufnahme des Nutzers: das Symbol lag kurz über dem "Ü")
  const overlaps = [], scales = [];
  for (const k of [0.15, 0.3, 0.45, 0.6, 0.75, 0.9]) {
    await scrollTo(off + Math.round(h * k));
    overlaps.push(await s.ev(`return [...r.querySelectorAll('.ag-tabmini > button')].map((b) => { const i=b.querySelector('svg').getBoundingClientRect(), t=b.querySelector('span').getBoundingClientRect();
      const ox=Math.min(i.right, t.right) - Math.max(i.left, t.left), oy=Math.min(i.bottom, t.bottom) - Math.max(i.top, t.top); return ox > 3 && oy > 3 ? Math.round(ox) + 'x' + Math.round(oy) : 0; })`));
    scales.push(await s.ev(`return [...r.querySelectorAll('.ag-tabmini > button > span')].map((t) => Math.round(new DOMMatrix(getComputedStyle(t).transform).a * 1000) / 1000)`));
  }
  check(`${lang}: beim Einsaugen liegt nie ein Symbol über seinem Text`, overlaps.flat().every((v) => v === 0), J(overlaps));
  // 2.31.0 (Meldung des Nutzers 2026-12-17: beim Einsaugen wurde die Schrift minim kleiner): der Text behält unterwegs seine Grösse, nur das Symbol schrumpft
  check(`${lang}: beim Einsaugen wird der Text nie kleiner oder grösser`, scales.flat().length === 18 && scales.flat().every((v) => Math.abs(v - 1) < 0.005), J(scales));

  // ----- Ganz eingesogen: klein in der Leiste, angedockt -----
  await s.ev(`const c=r.querySelector('.ag-content'); c.dispatchEvent(new Event('touchstart')); c.scrollTop = ${off + h + 200}; return 1`);
  await s.page.waitForTimeout(80);
  check(`${lang}: gleich nach dem Andocken federt nichts (2.1.1: Hintergrund und Reiter verschoben sich sonst kurz gegeneinander)`, await s.ev("const w=r.querySelector('.ag-tabmini-wrap'); return [w, ...w.querySelectorAll('*')].every((e) => e.getAnimations().filter((a) => !(a instanceof CSSTransition)).length === 0)"));
  await s.page.waitForTimeout(500);
  a = await state();
  check(`${lang}: weit unten: die Reiter stehen klein in der Leiste (rechts vom Menüknopf, auf der Höhe des Knopfs), darunter bleibt Luft bis zum Inhalt (2.1.1)`, a.on && a.p === 1 && a.miniTop >= ST - 1 && a.miniBottom <= ST + 44 + 1 && a.contentTop - a.miniBottom >= 8 && a.miniLeft >= a.menuRight, J(a));
  check(`${lang}: angedockt: keine Verschiebung mehr, die Kapsel sitzt am gewählten Reiter und gehört wieder seg.js`, !a.hold && a.transforms === 0 && a.pillOk, J(a));
  let f = await s.ev(FONTS);
  check(`${lang}: angedockt ist die Schrift so gross wie in den grossen Reitern (2.31.0)`, f.big.length === 3 && f.mini.length === 3 && f.big.every((v) => v === f.big[0] && v >= 13) && f.mini.every((v) => v === f.big[0]), J(f));
  check(`${lang}: angedockt hat jeder Reiter Platz: kein Text abgeschnitten, Symbol und Text innerhalb des Reiters, die Leiste innerhalb des Bildschirms`, f.fit.every((v) => v === 0) && f.right <= 390, J(f));

  // ----- Wechsel über die Leiste: neue Seite oben, gerade so weit gescrollt, dass die Reiter in der Leiste bleiben -----
  await s.tap('.ag-tabmini [data-tab="log"]');
  await s.page.waitForTimeout(900);
  a = await state();
  check(`${lang}: Tipp auf "Protokoll" in der Leiste: Reiter gewechselt, die Seite steht an der Andockstelle, die Reiter bleiben in der Leiste`, a.tab === "log" && a.dock > 0 && a.st === a.dock && a.p === 1 && a.on, J(a));
  const top = await s.ev("const c=r.querySelector('.ag-content'); return c.querySelector('.ag-log-seg').getBoundingClientRect().top - c.getBoundingClientRect().top");
  check(`${lang}: die Seite beginnt oben: der erste Inhalt unter den Reitern steht direkt unter der Leiste`, top > -2 && top < 40, String(top));

  // ----- Angedockt bleibt angedockt (2.1.3, Bildschirmaufnahme des Nutzers 2026-12-10): ein kürzerer Inhalt zieht die Reiter nie aus der Leiste -----
  await finger('[data-log="pane"][data-pane="events"]');
  await s.page.waitForTimeout(500);
  const deep = await s.ev("const c=r.querySelector('.ag-content'); return c.scrollHeight - c.clientHeight");
  await s.ev(`const c=r.querySelector('.ag-content'); c.dispatchEvent(new Event('touchstart')); c.scrollTop = ${deep}; return 1`);
  await s.page.waitForTimeout(300);
  for (const pane of ["watch", "alarms"]) {
    // Bild für Bild nach dem Tipp: kein einziges Bild ohne angedockte Reiter
    await s.ev(`window.__dockFrames = []; const c=r.querySelector('.ag-content'); const big=c.querySelector(':scope > .ag-head > .ag-tabs');
      const tick = () => { window.__dockFrames.push(Math.round(r.host._miniProgress(big) * 100)); if (window.__dockFrames.length < 30) requestAnimationFrame(tick); }; requestAnimationFrame(tick); return 1`);
    await finger(`[data-log="pane"][data-pane="${pane}"]`);
    await s.page.waitForTimeout(700);
    a = await state();
    const frames = await s.ev("return window.__dockFrames");
    check(`${lang}: weit unten in "Alle Ereignisse", dann Unterreiter "${pane}" (kürzer): die Reiter bleiben in der Leiste, in jedem Bild`, a.p === 1 && a.on && a.st >= a.dock && a.dock > 0 && frames.every((v) => v === 100), J({ a, frames }));
    await finger('[data-log="pane"][data-pane="events"]');
    await s.page.waitForTimeout(400);
    await s.ev(`const c=r.querySelector('.ag-content'); c.dispatchEvent(new Event('touchstart')); c.scrollTop = c.scrollHeight - c.clientHeight; return 1`);
    await s.page.waitForTimeout(300);
  }
  // Ein Neuzeichnen mit kürzerem Inhalt (der Inhalt wird kurz leer) zieht sie ebenso nie heraus
  await s.ev("r.host._render(); return 1");
  await s.page.waitForTimeout(500);
  a = await state();
  check(`${lang}: Neuzeichnen der Seite, angedockt: die Reiter bleiben in der Leiste`, a.p === 1 && a.on && a.st >= a.dock, J(a));
  // Scrollt die Person selbst nach oben, lösen sich die Reiter wie immer
  await finger('[data-log="pane"][data-pane="watch"]');
  await s.page.waitForTimeout(500);
  const d0 = await s.ev("return r.host._dockTop");
  await scrollTo(d0 - Math.round(h * 0.5));
  a = await state();
  check(`${lang}: selbst nach oben gescrollt: die Reiter kommen wieder heraus, nichts zieht zurück`, a.p < 1 && a.st === d0 - Math.round(h * 0.5), J(a));
  await scrollTo(d0 + 2);
  await s.page.waitForTimeout(200);

  // Wechsel über die Leiste, während die Kapsel noch gleitet und die Reiter kurz nicht ganz angedockt sind (2.1.2, Bildschirmfotos des Nutzers: ein schwarzes
  // Viereck unter der Leiste blieb stehen, die Kapsel stand nicht beim gewählten Reiter): danach sitzt die Kapsel genau am gewählten Reiter
  for (const [from, to] of [["log", "overview"], ["overview", "log"]]) {
    await s.tap(`.ag-tabmini [data-tab="${from}"]`);
    await s.page.waitForTimeout(700);
    await s.tap(`.ag-tabmini [data-tab="${to}"]`);
    const d = await s.ev("return r.host._dockTop");
    await s.ev(`const c=r.querySelector('.ag-content'); c.dispatchEvent(new Event('touchstart')); c.scrollTop = ${d} - 30; return 1`);
    await s.page.waitForTimeout(40);
    await s.ev(`const c=r.querySelector('.ag-content'); c.scrollTop = ${d} + 5; return 1`);
    await s.page.waitForTimeout(600);
    const st = await state();
    check(`${lang}: Wechsel ${from} → ${to} über die Leiste mitten in der Gleitfahrt: die Kapsel sitzt danach am gewählten Reiter, nichts bleibt stehen`, st.tab === to && st.p === 1 && !st.hold && st.pillOk, J(st));
  }
  await s.tap('.ag-tabmini [data-tab="log"]');
  await s.page.waitForTimeout(800);

  // ----- Kapsel greifen und ziehen (echter Finger): von "Protokoll" nach "Konfig." -----
  const cdp = await s.ctx.newCDPSession(s.page);
  const pos = async (key) => s.ev(`const b=r.querySelector('.ag-tabmini [data-tab="${key}"]').getBoundingClientRect(); const o=frameElement ? frameElement.getBoundingClientRect() : { left: 0, top: 0 }; return [b.left + o.left + b.width / 2, b.top + o.top + b.height / 2]`);
  const [x0, y0] = await pos("log"), [x1] = await pos("config");
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x0, y: y0 }] });
  for (let i = 1; i <= 12; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 + ((x1 - x0) * i) / 12, y: y0 }] });
    await s.page.waitForTimeout(16);
  }
  const mid = await s.ev("const m=r.querySelector('.ag-tabmini'); return { drag: m.classList.contains('ag-seg-drag'), near: m.querySelector('.ag-seg-near')?.dataset.tab || '' }");
  check(`${lang}: die Kapsel in der Leiste folgt dem Finger, "Konfig." leuchtet als Ziel`, mid.drag && mid.near === "config", J(mid));
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await s.page.waitForTimeout(900);
  a = await state();
  check(`${lang}: Loslassen wählt "Konfig.", die Seite steht wieder an der Andockstelle`, a.tab === "config" && a.st === a.dock && a.p === 1 && a.on && a.pillOk, J(a));

  // Unterreiter der Konfiguration, weit unten gewählt (2.1.3): die Reiter bleiben in der Leiste, die neue Seite beginnt an der Andockstelle
  await s.ev(`const c=r.querySelector('.ag-content'); c.dispatchEvent(new Event('touchstart')); c.scrollTop = c.scrollHeight; return 1`);
  await s.page.waitForTimeout(300);
  for (const sub of ["system", "sensors"]) {
    await finger(`[data-sub="${sub}"]`);
    await s.page.waitForTimeout(700);
    a = await state();
    check(`${lang}: Unterreiter "${sub}" der Konfiguration weit unten gewählt: die Reiter bleiben in der Leiste`, a.p === 1 && a.on && a.st >= a.dock && a.dock > 0, J(a));
  }

  // ----- Zurück nach oben: die Reiter kommen wieder heraus -----
  await scrollTo(0);
  await s.page.waitForTimeout(300);
  a = await state();
  check(`${lang}: zurück nach oben: grosse Reiter wieder da, die Leiste leer`, !a.on && a.bigVis === "", J(a));
  // Wechsel über die grossen Reiter: wie bisher oben
  await s.tap('.ag-head [data-tab="overview"]');
  await s.page.waitForTimeout(500);
  a = await state();
  check(`${lang}: Wechsel über die grossen Reiter: die Seite beginnt ganz oben wie bisher`, a.tab === "overview" && a.st === 0 && !a.on && !a.dock, J(a));
  check(`${lang}: Handy: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();

  // ----- Gleiche Schrift auch am Computer mit verborgener Seitenleiste und am schmalen Handy, mit jedem der drei Reiter gewählt (der gewählte ist
  // fetter und damit breiter; 2.31.0) -----
  for (const [name, opts, max] of [["Handy (390 px)", { mobile: true, lang, query: `&inset=${ST},34` }, 390], ["schmales Handy (360 px)", { mobile: true, lang, size: { width: 360, height: 740 } }, 360],
    ["Computer mit verborgener Seitenleiste", { lang, size: { width: 1440, height: 900 }, query: "&sidebar=always_hidden" }, 1440]]) {
    const d = await open(browser, opts);
    await d.ev("const c=r.querySelector('.ag-content'); c.dispatchEvent(new Event('touchstart')); c.scrollTop = 900; return 1");
    await d.page.waitForTimeout(500);
    const got = [];
    for (const key of ["overview", "log", "config"]) {
      if (key !== "overview") {
        await d.tap(`.ag-tabmini [data-tab="${key}"]`);
        await d.page.waitForTimeout(900);
      }
      const g = await d.ev(FONTS);
      got.push({ key, tab: await d.ev("return r.host._tab"), docked: await d.ev("return r.querySelector('.ag-tabmini-wrap').classList.contains('on') && r.querySelector('.ag-tabmini > button.on')?.dataset.tab"), ...g });
    }
    check(`${lang}: ${name}: angedockt ist die Schrift so gross wie in den grossen Reitern und hat Platz, mit jedem Reiter gewählt`,
      got.length === 3 && got.every((g) => g.tab === g.key && g.docked === g.key && g.mini.length === 3 && g.mini.every((v) => v === g.big[0]) && g.fit.every((v) => v === 0) && g.right <= max), J(got));
    check(`${lang}: ${name}: keine Fehler der Seite`, d.errors.length === 0, d.errors.join(" | "));
    await d.ctx.close();
  }

  // ----- Ohne Leiste: Computer mit sichtbarer Seitenleiste, Kioskmodus, altes iframe-Panel -----
  for (const [name, opts] of [["Computer mit Seitenleiste", { lang, size: { width: 1440, height: 900 } }], ["Kioskmodus", { mobile: true, lang, query: "&kiosk=1" }], ["iframe-Panel", { mobile: true, lang, query: "&iframe=1" }]]) {
    const d = await open(browser, opts);
    await d.ev("r.querySelector('.ag-content').scrollTop = 600; return 1");
    await d.page.waitForTimeout(300);
    const st = await d.ev("const w=r.querySelector('.ag-tabmini-wrap'); return { shown: getComputedStyle(w).display !== 'none', on: w.classList.contains('on'), big: r.querySelector('.ag-content > .ag-head > .ag-tabs')?.style.visibility ?? '' }");
    check(`${lang}: ${name}: keine Reiter in einer Leiste, die grossen Reiter bleiben`, !st.shown && !st.on && st.big === "", J(st));
    check(`${lang}: ${name}: keine Fehler der Seite`, d.errors.length === 0, d.errors.join(" | "));
    await d.ctx.close();
  }
}
await browser.close();
done();
