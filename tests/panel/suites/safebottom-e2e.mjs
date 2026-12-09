// 1.189.1 (Bildschirmfotos des Nutzers 2026-12-09: unter den Fusszeilen blieb am iPhone doppelt Platz frei). Neuere Versionen von Home Assistant lassen ein
// iframe-Panel über dem Home-Balken enden (hass-subpage hält den Bereich selbst frei, darunter steht der schwarze Streifen von HA). Dann setzt das Panel
// seinen eigenen unteren Sicherheitsabstand auf 0 (--ag-sb), sonst ginge der Platz zweimal verloren. Reicht das iframe bis an den unteren Rand, bleibt
// env(safe-area-inset-bottom). Geprüft wird im Nachbau: einmal mit iframe bis unten, einmal mit freigehaltenem Streifen wie in Home Assistant.
// Seit 1.189.2 zusätzlich mit dem Aufbau von Home Assistant (?subpage=34): das iframe wird über den Streifen verlängert.
import { launch, open, check, done } from "../lib.mjs";

const browser = await launch();
for (const lang of ["de", "en"]) {
  const s = await open(browser, { mobile: true, lang });
  const sb = () => s.ev("return { inline: r.host.style.getPropertyValue('--ag-sb').trim(), used: getComputedStyle(r.host).getPropertyValue('--ag-sb').trim() }");
  let v = await sb();
  check(`${lang}: iframe bis an den unteren Rand: der eigene Abstand bleibt beim Home-Balken (env), nichts überschrieben`, v.inline === "", JSON.stringify(v));
  // Wie Home Assistant: unter dem iframe bleibt ein Streifen frei (hass-subpage, padding-bottom)
  await s.sim("document.querySelector('home-assistant').style.paddingBottom = '34px'; document.querySelector('home-assistant').style.boxSizing = 'border-box'; return 1");
  check(`${lang}: Home Assistant hält den Streifen frei: das Panel setzt seinen eigenen Abstand auf 0`, await s.waitFor("return r.host.style.getPropertyValue('--ag-sb').trim() === '0px'", 3000), JSON.stringify(await sb()));
  // Eine Fusszeile im Fenster nimmt dann nur ihren eigenen Rand, nie den Abstand des Home-Balkens dazu
  await s.tap('[data-list="view"]');
  await s.waitFor("return !!r.querySelector('dialog[open] .ag-dlg-btns')", 3000);
  const pad = await s.ev("const d=r.querySelector('dialog[open] .ag-dlg-btns'); return d ? getComputedStyle(d).paddingBottom : ''");
  check(`${lang}: Fusszeile des Fensters "Ansicht": unten nur der eigene Rand (12 px)`, pad === "12px", pad);
  await s.sim("document.querySelector('home-assistant').style.paddingBottom = '0px'; return 1");
  check(`${lang}: iframe wieder bis unten: der Abstand beim Home-Balken gilt wieder`, await s.waitFor("return r.host.style.getPropertyValue('--ag-sb').trim() === ''", 3000), JSON.stringify(await sb()));
  check(`${lang}: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();

  // 1.189.2 (Wunsch des Nutzers 2026-12-09: "Sie darf auch bis ganz nach unten"): im Aufbau von Home Assistant (iframe in hass-subpage, die den Home-Balken
  // freihält) verlängert das Panel sein iframe über den Streifen und hält den Abstand selbst frei: Inhalt bis an den Rand, Fusszeilen über dem Home-Balken.
  const h = await open(browser, { mobile: true, lang, query: "&subpage=34&plan=sample" });
  const geo = () => h.sim("const f=document.getElementById('panel-frame'); const c=f.assignedSlot.parentElement; return {bottom: f.getBoundingClientRect().bottom, ih: innerHeight, sh: c.scrollHeight, ch: c.clientHeight}");
  await h.waitFor("return r.host.style.getPropertyValue('--ag-sb').trim() === '34px'", 3000);
  let g = await geo();
  check(`${lang}: hass-subpage: das iframe reicht bis an den unteren Rand, die Fläche von Home Assistant rollt nicht`, Math.abs(g.bottom - g.ih) < 1 && g.sh <= g.ch, JSON.stringify(g));
  check(`${lang}: hass-subpage: das Panel hält den Abstand von Home Assistant selbst frei (34 px)`, (await h.ev("return r.host.style.getPropertyValue('--ag-sb').trim()")) === "34px");
  const content = await h.ev("const c=r.querySelector('.ag-content'); c.scrollTop = 1e6; return {pad: getComputedStyle(c).paddingBottom, bottom: c.getBoundingClientRect().bottom, ih: innerHeight}");
  check(`${lang}: hass-subpage: der Inhalt rollt bis an den Rand und endet mit Rand und Abstand (24 + 34 px am Handy)`, content.pad === "58px" && Math.abs(content.bottom - content.ih) < 1, JSON.stringify(content));
  await h.tap('[data-list="view"]');
  await h.waitFor("return !!r.querySelector('dialog[open] .ag-dlg-btns')", 3000);
  const foot = await h.ev("const d=r.querySelector('dialog[open] .ag-dlg-btns'); return getComputedStyle(d).paddingBottom");
  check(`${lang}: hass-subpage: Fusszeile des Fensters "Ansicht": eigener Rand plus Home-Balken (12 + 34 px)`, foot === "46px", foot);
  await h.ev("r.querySelector('dialog[open]').close(); return 1");
  // Scrollen und Wischen bleiben unberührt (Vorgabe des Nutzers 2026-12-09): echte Fingergesten über das Protokoll des Browsers
  const cdp = await h.ctx.newCDPSession(h.page);
  const off = await h.sim("const b=document.getElementById('panel-frame').getBoundingClientRect(); return {x: b.left, y: b.top, ih: innerHeight}");
  const fingers = async (x1, y1, x2, y2, steps = 8) => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x1, y: y1 }] });
    for (let i = 1; i <= steps; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x1 + ((x2 - x1) * i) / steps, y: y1 + ((y2 - y1) * i) / steps }] });
      await h.page.waitForTimeout(16);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await h.page.waitForTimeout(600);
  };
  const haScroll = () => h.sim("const c=document.getElementById('panel-frame').assignedSlot.parentElement; return c.scrollTop + document.scrollingElement.scrollTop");
  await h.ev("r.querySelector('.ag-content').scrollTop = 0; return 1");
  // Der Finger setzt im früher schwarzen Streifen auf (unterste 20 px) und zieht nach oben: das Panel rollt, Home Assistant nie
  await fingers(195, off.ih - 12, 195, off.ih - 312);
  const up = await h.ev("return r.querySelector('.ag-content').scrollTop");
  check(`${lang}: hass-subpage: Finger im untersten Streifen nach oben: das Panel rollt, Home Assistant nicht`, up > 100 && (await haScroll()) === 0, JSON.stringify({ up, ha: await haScroll() }));
  await fingers(195, 300, 195, 650);
  const down = await h.ev("return r.querySelector('.ag-content').scrollTop");
  check(`${lang}: hass-subpage: nach unten zurück rollt das Panel ebenso`, down < up && (await haScroll()) === 0, JSON.stringify({ up, down }));
  // Am Ende weiterziehen zieht nie Home Assistant mit
  await h.ev("r.querySelector('.ag-content').scrollTop = 1e6; return 1");
  await fingers(195, off.ih - 12, 195, off.ih - 400);
  check(`${lang}: hass-subpage: am Ende weiterziehen: Home Assistant rollt nicht mit`, (await haScroll()) === 0, String(await haScroll()));
  // Wischen zwischen Stockwerken mit dem Finger, der Plan steht dabei ganz unten am Rand
  await h.tap('[data-list-layout="plan"]');
  await h.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
  const floors = await h.ev("return r.host.plan.floors.map((f) => f.id)");
  await h.ev(`r.host.plan.pickFloor(${JSON.stringify(floors[0])}); r.host._renderList(); return 1`);
  await h.ev("const v=r.querySelector('.ag-pl-card [data-pv-view]'); const c=r.querySelector('.ag-content'); c.scrollTop += v.getBoundingClientRect().bottom - innerHeight + 4; return 1");
  await h.page.waitForTimeout(300);
  const pv = await h.ev("const b=r.querySelector('.ag-pl-card [data-pv-view]').getBoundingClientRect(); return {l: b.left, w: b.width, t: b.top, b: b.bottom}");
  const sy = off.y + Math.min(pv.b - 10, off.ih - off.y - 10);
  await fingers(off.x + pv.l + pv.w * 0.8, sy, off.x + pv.l + pv.w * 0.25, sy, 10);
  await h.waitFor("return !r.host.plan._swOn()", 4000);
  check(`${lang}: hass-subpage: Wischen mit dem Finger am unteren Rand des Plans wechselt das Stockwerk`, (await h.ev("return r.host.plan.current().id")) === floors[1], JSON.stringify({ cur: await h.ev("return r.host.plan.current().id"), floors, pv, sy }));
  check(`${lang}: hass-subpage: beim Wischen rollt Home Assistant nicht`, (await haScroll()) === 0);

  // Drehen: der Abstand von Home Assistant ändert sich, das Panel folgt
  await h.sim("document.documentElement.style.setProperty('--safe-area-inset-bottom', '21px'); return 1");
  check(`${lang}: hass-subpage: anderer Abstand (gedreht): das Panel folgt (21 px), das iframe endet weiter am Rand`, await h.waitFor("return r.host.style.getPropertyValue('--ag-sb').trim() === '21px'", 3000), JSON.stringify(await geo()));
  g = await geo();
  check(`${lang}: hass-subpage gedreht: iframe am Rand, kein Rollen`, Math.abs(g.bottom - g.ih) < 1 && g.sh <= g.ch, JSON.stringify(g));
  // Ohne Abstand (Computer, kein Home-Balken): nichts verlängert, env gilt
  await h.sim("document.documentElement.style.setProperty('--safe-area-inset-bottom', '0px'); return 1");
  check(`${lang}: hass-subpage ohne Abstand: das iframe bleibt, wie Home Assistant es setzt`, await h.waitFor("return r.host.style.getPropertyValue('--ag-sb').trim() === ''", 3000) && (await h.sim("return !document.getElementById('panel-frame').dataset.agStretch")), JSON.stringify(await geo()));
  // Liegt unter hass-subpage noch etwas, endet das verlängerte iframe nicht am Rand: zurück zum Verhalten von 1.189.1 (Abstand 0, nichts verlängert)
  await h.sim("document.documentElement.style.setProperty('--safe-area-inset-bottom', '34px'); const ha=document.querySelector('home-assistant'); ha.style.paddingBottom='30px'; ha.style.boxSizing='border-box'; return 1");
  check(`${lang}: etwas unter hass-subpage: kein Verlängern, Abstand 0 wie bisher`, await h.waitFor("return r.host.style.getPropertyValue('--ag-sb').trim() === '0px'", 3000) && (await h.sim("return !document.getElementById('panel-frame').dataset.agStretch")), JSON.stringify(await geo()));
  check(`${lang}: hass-subpage: keine Fehler der Seite`, h.errors.length === 0, h.errors.join(" | "));
  await h.ctx.close();
}
await browser.close();
done();
