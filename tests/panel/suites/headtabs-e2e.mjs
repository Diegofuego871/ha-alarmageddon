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

// ----- Einsaugen an jedem Scrollpixel (2.31.0, Wunsch des Nutzers 2026-12-17: "Mach den Effekt perfekt") -----
// Ein Schritt: wie ein Finger an diese Stelle scrollen und die Lage aller Teile messen (Symbol und Text je Reiter, Hintergrund, Kapsel, Punkt
// "ungespeichert", Menüknopf). Solange die grossen Reiter stehen, gelten ihre Teile.
const MOVE = `const c0=r.querySelector('.ag-content'); c0.dispatchEvent(new Event('touchstart')); c0.scrollTop = arg; r.host._syncMini();`;
// Nur messen, ohne zu scrollen und ohne das Einsaugen anzustossen (was steht, wenn niemand scrollt)
const LOOK = `const c=r.querySelector('.ag-content');
  const big=c.querySelector(':scope > .ag-head > .ag-tabs'); const w=r.querySelector('.ag-tabmini-wrap'); const on=w.classList.contains('on');
  const q=(v) => Math.round(v * 100) / 100; const box=(e) => { const b=e.getBoundingClientRect(); return [q(b.left), q(b.top), q(b.right), q(b.bottom)]; };
  const seg=on ? w.querySelector('.ag-tabmini') : big; const btns=[...seg.querySelectorAll(':scope > button')];
  const dots=btns.map((b) => { const cs=getComputedStyle(b, '::after'); if (!cs.content || cs.content === 'none') return null;
    const t=(cs.translate && cs.translate !== 'none' ? cs.translate : '0px 0px').split(' ').map(parseFloat); const br=b.getBoundingClientRect();
    const R=parseFloat(cs.right), T=parseFloat(cs.top), W=parseFloat(cs.width), k=cs.scale && cs.scale !== 'none' ? parseFloat(cs.scale) : 1;
    const mx=br.right - R - W / 2 + t[0], my=br.top + T + W / 2 + (t[1] || 0), half=W * k / 2; return [q(mx - half), q(my - half), q(mx + half), q(my + half), q(half + parseFloat(cs.boxShadow.split('px').at(-2)) * k || half)]; });
  return { y: c.scrollTop, p: r.host._miniProgress(big), on, sel: btns.findIndex((b) => b.classList.contains('on')), parts: btns.map((b) => [box(b.querySelector('svg')), box(b.querySelector('span'))]),
    text: btns.map((b) => b.querySelector('span').textContent), scale: btns.map((b) => q(new DOMMatrix(getComputedStyle(b.querySelector('span')).transform).a * 10) / 10), dots,
    bg: box(on ? w.querySelector('.ag-tabmini-bg') : big), pill: box(seg.querySelector(':scope > .ag-pill')), menu: box(r.querySelector('.ag-menubtn svg')),
    radius: parseFloat(getComputedStyle(seg.querySelector(':scope > .ag-pill')).borderTopRightRadius) || 0 }`;
const STEP = MOVE + LOOK;
const scan = async (s, from, to) => {
  const rows = [];
  for (let y = from; y !== to + Math.sign(to - from); y += Math.sign(to - from)) rows.push(await s.ev(STEP, y));
  return rows;
};
// Was an keinem Scrollpixel sein darf. Zurück kommt je Regel die Liste der Verstösse (leer = gut) und der kleinste Abstand des Inhalts zum Rand seines Felds.
const judge = (rows) => {
  const cut = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0.05 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0.05;
  const r1 = (v) => Math.round(v * 10) / 10;
  const bad = { overlap: [], outside: [], pill: [], menu: [], scale: [], jump: [], swing: [], text: [], dot: [], late: [] };
  const docked = rows.find((q) => q.on && q.p >= 1);
  const lift = (q, i) => (q.parts[i][1][1] + q.parts[i][1][3]) / 2 - (q.parts[i][0][1] + q.parts[i][0][3]) / 2; // so weit steht die Mitte des Symbols über der des Texts
  let slack = 99, moving = 0;
  const names = rows[0].text.join("|");
  rows.forEach((q, n) => {
    if (q.text.join("|") !== names) bad.text.push([q.y, q.text.join("|")]);
    if (q.scale.some((v) => Math.abs(v - 1) > 0.005)) bad.scale.push([q.y, q.scale]);
    if (q.on && q.p > 0 && q.p < 1) {
      moving++;
      const third = (q.bg[2] - q.bg[0]) / 3;
      q.parts.forEach(([ic, tx], i) => {
        if (cut(ic, tx)) bad.overlap.push([q.y, i]);
        const all = [Math.min(ic[0], tx[0]), Math.min(ic[1], tx[1]), Math.max(ic[2], tx[2]), Math.max(ic[3], tx[3])];
        const m = Math.min(all[0] - (q.bg[0] + i * third), q.bg[0] + (i + 1) * third - all[2], all[1] - q.bg[1], q.bg[3] - all[3]);
        slack = Math.min(slack, m);
        if (m < -0.3) bad.outside.push([q.y, i, r1(m)]);
        if (i === q.sel && Math.min(all[0] - q.pill[0], q.pill[2] - all[2], all[1] - q.pill[1], q.pill[3] - all[3]) < -0.3) bad.pill.push([q.y, i]);
        // Gleichschritt: steht die Leiste (höchstens 1 px von ihrem Platz), stehen auch Symbol und Text auf einer Zeile (höchstens 2 px versetzt)
        if (docked && q.bg.every((b, k) => Math.abs(b - docked.bg[k]) <= 1) && Math.abs(lift(q, i) - lift(docked, i)) > 2) bad.late.push([q.y, i, r1(lift(q, i))]);
      });
      // Striche des Menüknopfs: das Symbol misst 24 px, gezeichnet ist es von 3 bis 21 waagrecht und von 6 bis 18 senkrecht
      if (cut(q.bg, [q.menu[0] + 3, q.menu[1] + 6, q.menu[2] - 3, q.menu[3] - 6])) bad.menu.push([q.y, q.bg]);
    }
    if (q.on && q.p > 0) q.parts.forEach(([ic, tx], i) => {
      const dot = q.dots[i];
      if (!dot) return;
      // der Punkt bleibt im Hintergrund und liegt nie auf Symbol oder Text seines Reiters, unterwegs und angedockt
      if (dot[0] < q.bg[0] || dot[2] > q.bg[2] + 0.3 || dot[1] < q.bg[1] - 0.3 || dot[3] > q.bg[3] || cut(dot, ic) || cut(dot, tx)) bad.dot.push([q.y, i, dot]);
      // im gewählten Reiter ragt er nicht über die runde Ecke der Kapsel hinaus (der Kreis des Punkts liegt im Eckbogen)
      const mx = (dot[0] + dot[2]) / 2, my = (dot[1] + dot[3]) / 2, ax = q.pill[2] - q.radius, ay = q.pill[1] + q.radius;
      if (i === q.sel && mx > ax && my < ay && Math.hypot(mx - ax, my - ay) + dot[4] > q.radius + 0.3) bad.dot.push([q.y, i, "Ecke", r1(Math.hypot(mx - ax, my - ay) + dot[4])]);
    });
    const prev = rows[n - 1];
    if (prev) {
      // kein Sprung von einem Scrollpixel zum nächsten, auch nicht beim Übergang zwischen grossen und kleinen Reitern
      const d = (a, b) => (a && b ? Math.max(...a.map((v, k) => Math.abs(v - b[k]))) : a || b ? 99 : 0);
      const worst = Math.max(d(q.bg, prev.bg), d(q.pill, prev.pill), ...q.parts.flatMap((pair, i) => pair.map((b, j) => d(b, prev.parts[i][j]))), ...q.dots.map((b, i) => d(b && b.slice(0, 4), prev.dots[i] && prev.dots[i].slice(0, 4))));
      // die Rundung der Kapsel gleitet (gross 11 px, klein 9 px), kein Wechsel von einem Bild zum nächsten
      if (Math.abs(q.radius - prev.radius) > 0.5) bad.jump.push([q.y, "Rundung", q.radius, prev.radius]);
      if (worst > 5) bad.jump.push([q.y, r1(worst)]);
    }
  });
  // waagrecht wandert jedes Teil in einer Richtung, nichts pendelt
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    const xs = rows.map((q) => (q.parts[i][j][0] + q.parts[i][j][2]) / 2);
    const dir = Math.sign(xs.at(-1) - xs[0]) || 1;
    const back = Math.max(0, ...xs.slice(1).map((x, k) => (xs[k] - x) * dir));
    if (back > 0.3) bad.swing.push([i, j, r1(back)]);
  }
  return { bad, slack: r1(slack), moving, clean: Object.values(bad).every((list) => list.length === 0) };
};
const short = (res) => J({ moving: res.moving, slack: res.slack, ...Object.fromEntries(Object.entries(res.bad).filter(([, list]) => list.length).map(([k, list]) => [k, [list.length, ...list.slice(0, 3)]])) });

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

  // Unterwegs liegt kein Symbol über seinem Text (2.1.1, Bildschirmaufnahme des Nutzers: das Symbol lag kurz über dem "Ü"). Seit 2.31.0 an jedem
  // Scrollpixel geprüft statt an sechs Stellen (dazwischen lag es wieder darauf), samt allem, was "perfekt" heisst
  const way = judge(await scan(s, Math.max(0, off - 12), off + h + 12));
  check(`${lang}: Einsaugen, jeder Scrollpixel: nie liegt ein Symbol auf seinem Text`, way.moving > 40 && way.bad.overlap.length === 0, short(way));
  check(`${lang}: Einsaugen, jeder Scrollpixel: der Text wird nie kleiner oder grösser und wechselt nie (2.31.0)`, way.bad.scale.length === 0 && way.bad.text.length === 0, short(way));
  check(`${lang}: Einsaugen, jeder Scrollpixel: Symbol und Text bleiben im Feld ihres Reiters, der gewählte in seiner Kapsel, mit Luft zum Rand`, way.bad.outside.length === 0 && way.bad.pill.length === 0 && way.slack >= 3, short(way));
  check(`${lang}: Einsaugen, jeder Scrollpixel: die Leiste fährt nie unter den Strichen des Menüknopfs durch`, way.bad.menu.length === 0, short(way));
  check(`${lang}: Einsaugen, jeder Scrollpixel: kein Sprung (auch nicht beim Übergang gross/klein), waagrecht pendelt nichts`, way.bad.jump.length === 0 && way.bad.swing.length === 0, short(way));
  check(`${lang}: Einsaugen, jeder Scrollpixel: steht die Leiste an ihrem Platz, stehen auch Symbol und Text auf einer Zeile (Gleichschritt)`, way.bad.late.length === 0, short(way));
  await scrollTo(off + Math.round(h * 0.4));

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
  for (const [name, opts, max, minSlack] of [["Handy (390 px)", { mobile: true, lang, query: `&inset=${ST},34` }, 390, 3], ["schmales Handy (360 px)", { mobile: true, lang, size: { width: 360, height: 740 } }, 360, 3],
    ["sehr schmales Handy (320 px)", { mobile: true, lang, size: { width: 320, height: 640 } }, 320, 1],
    ["Computer mit verborgener Seitenleiste", { lang, size: { width: 1440, height: 900 }, query: "&sidebar=always_hidden" }, 1440, 3]]) {
    const d = await open(browser, opts);
    await d.ev("const c=r.querySelector('.ag-content'); c.dispatchEvent(new Event('touchstart')); c.scrollTop = 900; return 1");
    await d.page.waitForTimeout(500);
    const got = [], ways = [];
    for (const key of ["overview", "log", "config"]) {
      if (key !== "overview") {
        await d.tap(`.ag-tabmini [data-tab="${key}"]`);
        await d.page.waitForTimeout(900);
      }
      const g = await d.ev(FONTS);
      got.push({ key, tab: await d.ev("return r.host._tab"), docked: await d.ev("return r.querySelector('.ag-tabmini-wrap').classList.contains('on') && r.querySelector('.ag-tabmini > button.on')?.dataset.tab"), ...g });
      // Mit diesem Reiter gewählt von der Andockstelle zurück durch das ganze Einsaugen, mit dem Punkt "ungespeichert" an "Konfiguration"
      await d.ev("const h=r.host; h.systemUi.dirtyCount = () => 1; h._isSaved = () => false; h._renderDots(); return 1");
      const dots = await d.ev("return [...r.querySelectorAll('[data-tab=\"config\"]')].map((b) => b.classList.contains('has-dot') && getComputedStyle(b, '::after').content !== 'none')");
      const top = await d.ev("return r.host._dockTop || r.host._dockPoint()");
      const bigH = await d.ev("return r.querySelector('.ag-content > .ag-head > .ag-tabs').offsetHeight");
      const res = judge(await scan(d, top + 6, Math.max(0, top - bigH - 14)));
      // Der Punkt erscheint, während die Reiter halb in der Leiste stecken, und niemand scrollt: er steht sofort im Hintergrund seines Reiters
      await d.ev("const h=r.host; delete h.systemUi.dirtyCount; delete h._isSaved; h._renderDots(); return 1");
      await d.ev(MOVE + "return 1", top - Math.round(bigH * 0.55));
      await d.ev("const h=r.host; h.systemUi.dirtyCount = () => 1; h._isSaved = () => false; h._renderDots(); return 1");
      await d.page.waitForTimeout(120); // er wird im nächsten Bild gesetzt, nie mitten im Neuzeichnen
      const mid = await d.ev(LOOK);
      const midDot = mid.dots[2];
      const midOk = mid.on && mid.p > 0.2 && mid.p < 0.8 && !!midDot && midDot[0] >= mid.bg[0] && midDot[2] <= mid.bg[2] + 0.3 && midDot[1] >= mid.bg[1] - 0.3 && midDot[3] <= mid.bg[3];
      ways.push({ key, dots, clean: res.clean && res.moving > 40 && dots.length === 2 && dots.every(Boolean) && midOk, slack: res.slack, res: short(res), mid: midOk ? 1 : { p: mid.p, dot: midDot, bg: mid.bg } });
      await d.ev(`const h=r.host; delete h.systemUi.dirtyCount; delete h._isSaved; h._renderDots(); const c=r.querySelector('.ag-content'); c.dispatchEvent(new Event('touchstart')); c.scrollTop = arg; h._syncMini(); return 1`, top + 6);
      await d.page.waitForTimeout(300);
    }
    check(`${lang}: ${name}: angedockt ist die Schrift so gross wie in den grossen Reitern und hat Platz, mit jedem Reiter gewählt`,
      got.length === 3 && got.every((g) => g.tab === g.key && g.docked === g.key && g.mini.length === 3 && g.mini.every((v) => v === g.big[0]) && g.fit.every((v) => v === 0) && g.right <= max), J(got));
    check(`${lang}: ${name}: Einsaugen an jedem Scrollpixel mit jedem Reiter gewählt und dem Punkt "ungespeichert": nichts überlappt, ragt hinaus, springt oder pendelt`,
      ways.length === 3 && ways.every((w) => w.clean && w.slack >= minSlack), J(ways));
    check(`${lang}: ${name}: keine Fehler der Seite`, d.errors.length === 0, d.errors.join(" | "));
    await d.ctx.close();
  }

  // ----- Gerät gedreht, während die Reiter halb in der Leiste stecken (2.31.0): die Kapsel steht danach ohne Scrollen am gewählten Reiter (vorher
  // blieb sie an einer Stelle unterwegs stehen, weil die Kapsel der grossen Reiter nach dem Neuzeichnen noch glitt) -----
  {
    const d = await open(browser, { mobile: true, lang, tab: "config", query: `&inset=${ST},34` });
    const top = await d.ev("return r.host._dockPoint()");
    const bigH = await d.ev("return r.querySelector('.ag-content > .ag-head > .ag-tabs').offsetHeight");
    for (let n = 0; n < 2; n++) {
      await scan(d, top + 6, Math.max(0, top - bigH - 14));
      await scan(d, Math.max(0, top - bigH - 14), top + 6);
    }
    await d.ev(MOVE + "return 1", top - Math.round(bigH * 0.6));
    // In Ruhe läuft nichts nach: das Einsaugen wird ohne Scrollen nicht Bild für Bild neu gerechnet
    await d.ev("const h=r.host; h._agCalls = 0; const f=h._morphMini.bind(h); h._morphMini = (...a) => { h._agCalls++; return f(...a); }; return 1");
    await d.page.waitForTimeout(800);
    const idle = await d.ev("return r.host._agCalls");
    await d.page.setViewportSize({ width: 844, height: 390 });
    await d.page.waitForTimeout(1500);
    const busy = await d.ev("const n=r.host._agCalls; r.host._agCalls = 0; return n");
    await d.page.waitForTimeout(800);
    const after = await d.ev("return r.host._agCalls");
    check(`${lang}: Nachführen der Kapsel: in Ruhe rechnet das Einsaugen nicht weiter, nach dem Drehen nur, bis die Kapsel steht`, idle <= 2 && busy > 2 && busy < 200 && after <= 2, J({ idle, busy, after }));
    const q = await d.ev(LOOK);
    const [ic, tx] = q.parts[q.sel] || [[0, 0, 0, 0], [0, 0, 0, 0]];
    const inside = Math.min(Math.min(ic[0], tx[0]) - q.pill[0], q.pill[2] - Math.max(ic[2], tx[2]), Math.min(ic[1], tx[1]) - q.pill[1], q.pill[3] - Math.max(ic[3], tx[3]));
    check(`${lang}: Handy halb eingesogen quer gedreht: ohne Scrollen sitzt die Kapsel am gewählten Reiter und in der Leiste`,
      q.sel === 2 && (!q.on || (inside >= -0.3 && q.pill[0] >= q.bg[0] - 0.3 && q.pill[2] <= q.bg[2] + 0.3)), J({ on: q.on, p: q.p, pill: q.pill, bg: q.bg, inside }));
    check(`${lang}: gedreht: keine Fehler der Seite`, d.errors.length === 0, d.errors.join(" | "));
    await d.ctx.close();
  }

  // ----- Angedockt bleibt angedockt, auch mit dem Punkt "ungespeichert" (2.31.0): Neuzeichnen und Drehen in beide Richtungen ziehen die Reiter nie
  // heraus (der Punkt stösst das Einsaugen nie mitten im Neuzeichnen an: der Inhalt ist dann kurz leer, die Scrollstelle 0) -----
  for (const [name, a, b] of [["hoch nach quer", { width: 390, height: 844 }, { width: 844, height: 390 }], ["quer nach hoch", { width: 844, height: 390 }, { width: 390, height: 844 }]]) {
    const d = await open(browser, { mobile: true, lang, tab: "config", size: a });
    await d.ev("const h=r.host; h.systemUi.dirtyCount = () => 1; h._isSaved = () => false; h._renderDots(); return 1");
    await d.ev(MOVE + "return 1", 900);
    await d.page.waitForTimeout(400);
    const st = () => d.ev("const b=r.querySelector('.ag-content > .ag-head > .ag-tabs'); return { p: b ? r.host._miniProgress(b) : -1, on: r.querySelector('.ag-tabmini-wrap').classList.contains('on'), hold: !!r.host._dockHold, dot: !!r.querySelector('.ag-tabmini [data-tab=\"config\"]')?.classList.contains('has-dot') }");
    const before = await st();
    await d.ev("r.host._render(); return 1");
    await d.page.waitForTimeout(600);
    const drawn = await st();
    await d.page.setViewportSize(b);
    await d.page.waitForTimeout(1200);
    const turned = await st();
    check(`${lang}: angedockt mit dem Punkt "ungespeichert", ${name}: nach Neuzeichnen und nach dem Drehen stecken die Reiter weiter in der Leiste`,
      [before, drawn, turned].every((q) => q.p === 1 && q.on && q.hold && q.dot), J({ before, drawn, turned }));
    check(`${lang}: angedockt mit Punkt, ${name}: keine Fehler der Seite`, d.errors.length === 0, d.errors.join(" | "));
    await d.ctx.close();
  }

  // ----- Angedockt auf einer kurzen Seite ("Protokoll", 2.31.0): Handy von quer auf hoch gedreht, die Seite ist dann kürzer als das Fenster. Der Platz
  // unten muss trotzdem bis zur Andockstelle reichen (der Browser meldet als Höhe dann nur die Fensterhöhe); bis 2.31.0 fielen die Reiter heraus -----
  for (const [name, a, b, inset] of [["844 × 390 nach 390 × 844", { width: 844, height: 390 }, { width: 390, height: 844 }, "&inset=47,34"], ["852 × 393 nach 393 × 852", { width: 852, height: 393 }, { width: 393, height: 852 }, "&inset=59,34"], ["ohne Abstand oben", { width: 844, height: 390 }, { width: 390, height: 844 }, ""]]) {
    const d = await open(browser, { mobile: true, lang, size: a, query: inset });
    await d.page.waitForTimeout(500);
    await d.ev(MOVE + "return 1", 900);
    await d.page.waitForTimeout(300);
    await d.tap('.ag-tabmini [data-tab="log"]');
    await d.page.waitForTimeout(1100);
    const st = () => d.ev("const b=r.querySelector('.ag-content > .ag-head > .ag-tabs'); return { tab: r.host._tab, p: b ? r.host._miniProgress(b) : -1, on: r.querySelector('.ag-tabmini-wrap').classList.contains('on'), hold: !!r.host._dockHold, top: r.querySelector('.ag-content').scrollTop }");
    const before = await st();
    await d.page.setViewportSize(b);
    await d.page.waitForTimeout(1500);
    const after = await st();
    await d.page.setViewportSize(a);
    await d.page.waitForTimeout(1500);
    const back = await st();
    check(`${lang}: "Protokoll" angedockt, ${name} und zurück gedreht: die Reiter bleiben in der Leiste, die Seite springt nicht nach oben`,
      [before, after, back].every((q) => q.tab === "log" && q.p === 1 && q.on && q.hold && q.top > 0), J({ before, after, back }));
    check(`${lang}: "Protokoll" gedreht, ${name}: keine Fehler der Seite`, d.errors.length === 0, d.errors.join(" | "));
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
