// 2.0.0 (Wunsch des Nutzers 2026-12-09, Mockup eigenes-panel-v1, Variante D): ab Home Assistant 2026.9 ist Alarmageddon ein eigenes Panel (panel_custom mit
// embed_iframe und handle_safe_area). Home Assistant zeichnet dann keinen Kopf und hält keine Abstände frei; es schreibt sie als --safe-area-inset-* in das
// Dokument des Panels. Das Panel reicht bis an den unteren Rand, hält oben die Statusleiste in der Hintergrundfarbe frei und zeigt eine unsichtbare Leiste
// mit dem Menüknopf (44 px, nur wenn Home Assistant den Knopf auch zeigen würde), der die Seitenleiste von Home Assistant öffnet und offene Mitteilungen
// mit einem Punkt zeigt. Feste Leisten kleben unter dieser Leiste, nichts wird verdeckt; Scrollen und Wischen bleiben wie bisher (echte Fingergesten).
import { launch, open, check, done } from "../lib.mjs";

const J = JSON.stringify;
const ST = 47; // Statusleiste iPhone
const HB = 34; // Home-Balken
const browser = await launch();

for (const lang of ["de", "en"]) {
  // ----- Handy mit Statusleiste und Home-Balken, offene Mitteilung -----
  const s = await open(browser, { mobile: true, lang, theme: "dark", query: `&plan=sample&inset=${ST},${HB}&notes=1` });
  const m = await s.ev(`const b=r.querySelector('.ag-menubar').getBoundingClientRect(); const k=r.querySelector('.ag-menubtn'); const kb=k.getBoundingClientRect(); const c=r.querySelector('.ag-content').getBoundingClientRect();
    return { own: r.host.hasAttribute('own-head'), menu: r.host.hasAttribute('menu'), top: b.top, h: b.height, btnW: kb.width, btnH: kb.height, contentTop: c.top, label: k.getAttribute('aria-label'),
      sb: getComputedStyle(r.host).getPropertyValue('--ag-sb').trim(), bg: getComputedStyle(r.querySelector('.ag-menubar')).backgroundColor, host: getComputedStyle(r.host).backgroundColor }`);
  check(`${lang}: eigenes Panel: Merkmal gesetzt, Leiste mit Menüknopf sichtbar`, m.own && m.menu, J(m));
  check(`${lang}: die Leiste beginnt unter der Statusleiste (${ST} px) und ist klein (50 px: Knopf 44 × 44, darunter etwas Luft, seit 2.1.1), der Knopf 44 × 44`, Math.abs(m.top - ST) < 1 && Math.abs(m.h - 50) < 1 && m.btnW === 44 && m.btnH === 44, J(m));
  check(`${lang}: die Leiste ist unsichtbar (Hintergrundfarbe des Panels), der Inhalt beginnt direkt darunter`, m.bg === m.host && Math.abs(m.contentTop - ST - 50) < 1, J(m));
  check(`${lang}: der Knopf ist beschriftet`, m.label === (lang === "de" ? "Seitenleiste von Home Assistant anzeigen" : "Show the sidebar of Home Assistant"), m.label);
  check(`${lang}: unten hält das Panel den Home-Balken selbst frei (--ag-sb = ${HB} px)`, m.sb === `${HB}px`, m.sb);
  check(`${lang}: Punkt für offene Mitteilungen am Menüknopf`, await s.waitFor("return r.querySelector('.ag-menubtn').classList.contains('has') && getComputedStyle(r.querySelector('.ag-menudot')).display === 'block'", 3000));
  await s.sim("window.__unnote('n1'); return 1");
  check(`${lang}: Mitteilung erledigt: der Punkt verschwindet`, await s.waitFor("return !r.querySelector('.ag-menubtn').classList.contains('has')", 3000));
  await s.sim("window.__note('n2'); return 1");
  check(`${lang}: neue Mitteilung: der Punkt erscheint wieder`, await s.waitFor("return r.querySelector('.ag-menubtn').classList.contains('has')", 3000));
  await s.tap(".ag-menubtn");
  check(`${lang}: Tipp auf den Menüknopf öffnet die Seitenleiste von Home Assistant (hass-toggle-menu ans Element)`, (await s.sim("return window.__menuToggles")) === 1, String(await s.sim("return window.__menuToggles")));
  check(`${lang}: kein Hover-Kreis nach dem Tipp am Handy`, await s.ev("const c=getComputedStyle(r.querySelector('.ag-menubtn')).backgroundColor; return c === 'rgba(0, 0, 0, 0)' || c === 'transparent'"));

  // Inhalt bis an den unteren Rand: ganz nach unten gerollt endet er am Rand, mit Rand und Home-Balken als Abstand
  const bottom = await s.ev("const c=r.querySelector('.ag-content'); c.scrollTop = 1e6; const b=c.getBoundingClientRect(); return { bottom: b.bottom, ih: innerHeight, pad: getComputedStyle(c).paddingBottom }");
  check(`${lang}: der Inhalt reicht bis an den unteren Rand (unten 24 + ${HB} px Abstand)`, Math.abs(bottom.bottom - bottom.ih) < 1 && bottom.pad === `${24 + HB}px`, J(bottom));

  // Feste Leisten kleben unter der Leiste mit dem Menüknopf, nie darunter verdeckt (Übersicht: Liste/Karten/Plan, Suche, Filter)
  await s.ev("r.querySelector('.ag-content').scrollTop = 0; return 1");
  await s.tap('[data-list-layout="list"]');
  await s.page.waitForTimeout(300);
  const stick = await s.ev("const c=r.querySelector('.ag-content'); c.scrollTop = 1e6; const t=r.querySelector('.ag-ov-tools').getBoundingClientRect(); const b=r.querySelector('.ag-menubar').getBoundingClientRect(); const k=r.querySelector('.ag-menubtn').getBoundingClientRect(); return { toolsTop: t.top, barBottom: b.bottom, btnBottom: k.bottom }");
  check(`${lang}: gescrollt: die festen Leisten kleben unter der Leiste, der Menüknopf verdeckt nichts`, stick.toolsTop >= stick.barBottom - 0.5 && stick.btnBottom <= stick.toolsTop + 0.5, J(stick));

  // Fenster am Handy beginnen unter der Statusleiste; ihre Fusszeile hält den Home-Balken frei
  await s.ev("r.querySelector('.ag-content').scrollTop = 0; return 1");
  await s.tap('[data-list="view"]');
  await s.waitFor("return !!r.querySelector('dialog[open] .ag-dlg-btns')", 3000);
  const dlg = await s.ev("const d=r.querySelector('dialog[open]'); const b=d.getBoundingClientRect(); const cs=getComputedStyle(d); return { top: b.top, bottom: b.bottom, ih: innerHeight, foot: getComputedStyle(d.querySelector('.ag-dlg-btns')).paddingBottom, rt: cs.borderTopLeftRadius, rb: cs.borderBottomLeftRadius, back: getComputedStyle(d, '::backdrop').backgroundColor, bg: getComputedStyle(r.host).getPropertyValue('--ag-bg').trim(), hostBg: getComputedStyle(r.querySelector('.ag-root')).backgroundColor }");
  // Seit 2.1.2 (Wunsch des Nutzers 2026-12-10): 18 px Luft unter der Statusleiste in der Farbe des Seitengrunds, oben gerundet
  check(`${lang}: Fenster am Handy: 18 px unter der Statusleiste, oben gerundet, unten bis an den Rand, Fusszeile 12 + ${HB} px`, Math.abs(dlg.top - ST - 18) < 1 && dlg.rt === "18px" && dlg.rb === "0px" && Math.abs(dlg.bottom - dlg.ih) < 1 && dlg.foot === `${12 + HB}px`, J(dlg));
  check(`${lang}: Fenster am Handy: der Streifen darüber ist deckend in der Farbe des Seitengrunds (wie der Kopf)`, !/rgba\(.*,\s*0?\.\d+\)$/.test(dlg.back) && dlg.back !== "rgba(0, 0, 0, 0)", J(dlg));
  await s.ev("r.querySelector('dialog[open]').close(); return 1");

  // Drehen: Home Assistant schreibt andere Abstände, das Panel folgt ohne Neuladen
  await s.sim("window.__insets(0, 21); return 1");
  await s.page.waitForTimeout(200);
  const rot = await s.ev("return { sb: getComputedStyle(r.host).getPropertyValue('--ag-sb').trim(), top: r.querySelector('.ag-menubar').getBoundingClientRect().top }");
  check(`${lang}: andere Abstände (gedreht): unten 21 px, oben keiner`, rot.sb === "21px" && Math.abs(rot.top) < 1, J(rot));
  await s.sim(`window.__insets(${ST}, ${HB}); return 1`);

  // Echte Fingergesten: Scrollen und Wischen zwischen Stockwerken bleiben wie bisher, auch ganz unten
  const cdp = await s.ctx.newCDPSession(s.page);
  const fingers = async (x1, y1, x2, y2, steps = 8) => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x1, y: y1 }] });
    for (let i = 1; i <= steps; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x1 + ((x2 - x1) * i) / steps, y: y1 + ((y2 - y1) * i) / steps }] });
      await s.page.waitForTimeout(16);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await s.page.waitForTimeout(600);
  };
  const ih = await s.ev("return innerHeight");
  await s.ev("r.querySelector('.ag-content').scrollTop = 0; return 1");
  await fingers(195, ih - 60, 195, ih - 360);
  check(`${lang}: Finger unten nach oben: das Panel rollt`, (await s.ev("return r.querySelector('.ag-content').scrollTop")) > 100, String(await s.ev("return r.querySelector('.ag-content').scrollTop")));
  await s.ev("r.querySelector('.ag-content').scrollTop = 0; return 1");
  await s.tap('[data-list-layout="plan"]');
  await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
  const floors = await s.ev("return r.host.plan.floors.map((f) => f.id)");
  await s.ev(`r.host.plan.pickFloor(${J(floors[0])}); r.host._renderList(); return 1`);
  // Die Übersicht zeichnet laufend neu: scrollen, bis der untere Rand des Plans knapp über dem Rand des Bildschirms steht
  let pv = null;
  for (let i = 0; i < 6; i++) {
    await s.ev("const v=r.querySelector('.ag-pl-card [data-pv-view]'); const c=r.querySelector('.ag-content'); c.scrollTop += v.getBoundingClientRect().bottom - innerHeight + 40; return 1");
    await s.page.waitForTimeout(300);
    pv = await s.ev("const b=r.querySelector('.ag-pl-card [data-pv-view]').getBoundingClientRect(); return {l: b.left, w: b.width, b: b.bottom}");
    if (pv.b < ih - 20 && pv.b > ih - 120) break;
  }
  await fingers(pv.l + pv.w * 0.8, pv.b - 20, pv.l + pv.w * 0.25, pv.b - 20, 10);
  await s.waitFor("return !r.host.plan._swOn()", 4000);
  check(`${lang}: Wischen mit dem Finger am unteren Rand des Plans wechselt das Stockwerk`, (await s.ev("return r.host.plan.current().id")) === floors[1], J({ cur: await s.ev("return r.host.plan.current().id"), floors, pv }));
  check(`${lang}: Handy: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();

  // ----- Kioskmodus: kein Menüknopf -----
  const k = await open(browser, { mobile: true, lang, query: "&kiosk=1" });
  check(`${lang}: Kioskmodus: keine Leiste mit Menüknopf`, await k.ev("return !r.host.hasAttribute('menu') && r.querySelector('.ag-menubar').getBoundingClientRect().height === 0"));
  await k.ctx.close();

  // ----- Computer mit sichtbarer Seitenleiste: keine Leiste, keine Anmeldung bei den Mitteilungen -----
  const d = await open(browser, { lang, query: "&notes=1", size: { width: 1440, height: 900 } });
  const dm = await d.ev("return { own: r.host.hasAttribute('own-head'), menu: r.host.hasAttribute('menu'), h: r.querySelector('.ag-menubar').getBoundingClientRect().height, sb: getComputedStyle(r.host).getPropertyValue('--ag-sb').trim() }");
  check(`${lang}: Computer, Seitenleiste sichtbar: keine Leiste (wie Home Assistant), unten kein Abstand`, dm.own && !dm.menu && dm.h === 0 && dm.sb === "0px", J(dm));
  check(`${lang}: Computer, Seitenleiste sichtbar: keine Anmeldung bei den Mitteilungen`, (await d.sim("return window.__noteSubs.length")) === 0);
  check(`${lang}: Computer: keine Fehler der Seite`, d.errors.length === 0, d.errors.join(" | "));
  await d.ctx.close();

  // ----- Computer mit ausgeblendeter Seitenleiste: der Knopf erscheint, wie bei Home Assistant -----
  const dh = await open(browser, { lang, query: "&sidebar=always_hidden", size: { width: 1440, height: 900 } });
  const dhm = await dh.ev("const k=r.querySelector('.ag-menubtn').getBoundingClientRect(); const lg=r.querySelector('.ag-logo')?.getBoundingClientRect(); return { menu: r.host.hasAttribute('menu'), h: r.querySelector('.ag-menubar').getBoundingClientRect().height, iconLeft: k.left + 10, logoLeft: lg ? lg.left : null }");
  check(`${lang}: Computer, Seitenleiste ausgeblendet: Leiste mit Menüknopf, das Symbol in der Flucht des Logos`, dhm.menu && dhm.h === 50 && Math.abs(dhm.iconLeft - dhm.logoLeft) < 2, J(dhm));
  await dh.tap(".ag-menubtn");
  check(`${lang}: Computer: Klick öffnet die Seitenleiste`, (await dh.sim("return window.__menuToggles")) === 1);
  await dh.ctx.close();

  // ----- Element vor dem Modul (Home Assistant: load kommt vor dem Ende des await): hass und narrow gehen beim Aufwerten durch die Setter -----
  const e = await open(browser, { mobile: true, lang, query: "&early=1" });
  check(`${lang}: Element vor dem Modul angelegt: das Panel zeichnet trotzdem, mit eigenem Kopf und Menüknopf`, await e.ev("return r.host.hasAttribute('own-head') && r.host.hasAttribute('menu') && !!r.querySelector('.ag-sys') && !Object.prototype.hasOwnProperty.call(r.host, 'hass')"));
  check(`${lang}: früh angelegt: keine Fehler der Seite`, e.errors.length === 0, e.errors.join(" | "));
  await e.ctx.close();

  // ----- Entferntes Element (Review 2026-12-14, PSHELL-5): Zuhörer an Fenster und Dokument enden mit ihm -----
  // Home Assistant entfernt das Element beim Verlassen des iframes und legt bei der Rückkehr ein neues an; das alte fragte beim Sichtbarwerden weiter ab
  const g = await open(browser, { lang });
  const asked = (code) => g.frame.evaluate(new Function(`${code}; return new Promise((ok) => setTimeout(() => ok(parent.__calls.filter((c) => c.type === "alarmageddon/data").length), 600))`));
  const before = await asked("parent.__calls.length = 0; document.dispatchEvent(new Event('visibilitychange'))");
  check(`${lang}: Gegenprobe: eingehängt fragt das Panel beim Sichtbarwerden den Server ab`, before >= 1, String(before));
  // Wie Home Assistant: dessen Zuhörer an pagehide (vor dem des Panels angemeldet) entfernt das Element zuerst; das Panel merkt trotzdem, wann es
  // zuletzt zu sehen war (bis 2.17.3 tat das sein eigener Zuhörer an pagehide)
  const seen = await g.frame.evaluate(() => {
    localStorage.setItem("alarmageddon.seen", "1");
    const p = document.querySelector("alarmageddon-panel");
    p.remove();
    window.dispatchEvent(new Event("pagehide"));
    return { gone: !p.isConnected, fresh: Number(localStorage.getItem("alarmageddon.seen")) > Date.now() - 5000 };
  });
  check(`${lang}: beim Verlassen entfernt: der Zeitpunkt "zuletzt gesehen" ist gemerkt`, seen.gone && seen.fresh, JSON.stringify(seen));
  const after = await asked("parent.__calls.length = 0; document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('resize'))");
  check(`${lang}: entfernt: kein Abruf mehr beim Sichtbarwerden`, after === 0, String(after));
  check(`${lang}: entfernt: keine Fehler der Seite`, g.errors.length === 0, g.errors.join(" | "));
  await g.ctx.close();
}
await browser.close();
done();
