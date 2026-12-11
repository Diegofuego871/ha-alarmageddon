// 1.189.1 (Bildschirmfotos des Nutzers 2026-12-09: unter den Fusszeilen blieb am iPhone doppelt Platz frei). Im iframe-Panel (Home Assistant vor 2026.9,
// Nachbau ?iframe=1) lassen neuere Versionen von Home Assistant das iframe über dem Home-Balken enden (hass-subpage hält den Bereich selbst frei). Dann setzt
// das Panel seinen eigenen unteren Sicherheitsabstand auf 0 (--ag-sb), sonst ginge der Platz zweimal verloren. Reicht das iframe bis an den unteren Rand,
// bleibt env(safe-area-inset-bottom). Seit 2.0.0 gibt es den Umweg aus 1.189.2 (das iframe über den Streifen verlängern) nicht mehr: er wirkte am iPhone
// nicht. Das eigene Panel (ab Home Assistant 2026.9) reicht offiziell bis an den Rand, geprüft in ownpanel-e2e.mjs.
import { launch, open, check, done } from "../lib.mjs";

const browser = await launch();
for (const lang of ["de", "en"]) {
  const s = await open(browser, { mobile: true, lang, query: "&iframe=1" });
  const sb = () => s.ev("return { inline: r.host.style.getPropertyValue('--ag-sb').trim(), used: getComputedStyle(r.host).getPropertyValue('--ag-sb').trim() }");
  check(`${lang}: iframe-Panel: kein eigener Kopf, keine Leiste mit Menüknopf (den zeichnet Home Assistant)`, await s.ev("return !r.host.hasAttribute('own-head') && !r.host.hasAttribute('menu') && r.querySelector('.ag-menubar').getBoundingClientRect().height === 0"));
  let v = await sb();
  check(`${lang}: iframe bis an den unteren Rand: der eigene Abstand bleibt beim Home-Balken (env), nichts überschrieben`, v.inline === "", JSON.stringify(v));
  // Wie Home Assistant: unter dem iframe bleibt ein Streifen frei (hass-subpage, padding-bottom)
  await s.sim("document.querySelector('home-assistant').style.paddingBottom = '34px'; document.querySelector('home-assistant').style.boxSizing = 'border-box'; return 1");
  check(`${lang}: Home Assistant hält den Streifen frei: das Panel setzt seinen eigenen Abstand auf 0`, await s.waitFor("return r.host.style.getPropertyValue('--ag-sb').trim() === '0px'", 3000), JSON.stringify(await sb()));
  // Eine Fusszeile im Fenster nimmt dann nur ihren eigenen Rand, nie den Abstand des Home-Balkens dazu
  await s.tap('[data-list="view"]');
  await s.waitFor("return !!r.querySelector('dialog[open] .ag-dlg-btns')", 3000);
  const pad = await s.ev("const d=r.querySelector('dialog[open] .ag-dlg-btns'); return d ? getComputedStyle(d).paddingBottom : ''");
  // 2.7.0 (Meldung des Nutzers 2026-12-11: der Knopf "Fertig" sass am iPhone direkt am Rand und wurde von der Rundung abgeschnitten): am Handy bleiben mindestens 18 px
  // unter den Knöpfen (--ag-sbf), nie der Abstand des Home-Balkens dazu (12 px eigener Rand + 18 px, nicht + 34 px)
  check(`${lang}: Fusszeile des Fensters "Ansicht": unten der eigene Rand (12 px) plus mindestens 18 px Abstand zum Bildschirmrand`, pad === "30px", pad);
  await s.ev("r.querySelector('dialog[open]').close(); return 1");
  await s.sim("document.querySelector('home-assistant').style.paddingBottom = '0px'; return 1");
  check(`${lang}: iframe wieder bis unten: der Abstand beim Home-Balken gilt wieder`, await s.waitFor("return r.host.style.getPropertyValue('--ag-sb').trim() === ''", 3000), JSON.stringify(await sb()));
  check(`${lang}: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();

  // Aufbau von Home Assistant 2026.8 (?subpage=34: iframe in hass-subpage, die den Home-Balken freihält): seit 2.0.0 nie mehr verlängert, Abstand 0 wie 1.189.1
  const h = await open(browser, { mobile: true, lang, query: "&subpage=34" });
  await h.waitFor("return r.host.style.getPropertyValue('--ag-sb').trim() === '0px'", 3000);
  const g = await h.sim("const f=document.getElementById('panel-frame'); return {bottom: f.getBoundingClientRect().bottom, ih: innerHeight, stretched: !!f.dataset.agStretch, style: f.getAttribute('style')}");
  check(`${lang}: hass-subpage: das iframe bleibt, wie Home Assistant es setzt (kein Verlängern mehr), Abstand 0`, !g.stretched && g.bottom <= g.ih - 33 && (await h.ev("return r.host.style.getPropertyValue('--ag-sb').trim()")) === "0px", JSON.stringify(g));
  check(`${lang}: hass-subpage: keine Fehler der Seite`, h.errors.length === 0, h.errors.join(" | "));
  await h.ctx.close();
}
await browser.close();
done();
