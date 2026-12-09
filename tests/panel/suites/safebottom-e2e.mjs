// 1.189.1 (Bildschirmfotos des Nutzers 2026-12-09: unter den Fusszeilen blieb am iPhone doppelt Platz frei). Neuere Versionen von Home Assistant lassen ein
// iframe-Panel über dem Home-Balken enden (hass-subpage hält den Bereich selbst frei, darunter steht der schwarze Streifen von HA). Dann setzt das Panel
// seinen eigenen unteren Sicherheitsabstand auf 0 (--ag-sb), sonst ginge der Platz zweimal verloren. Reicht das iframe bis an den unteren Rand, bleibt
// env(safe-area-inset-bottom). Geprüft wird im Nachbau: einmal mit iframe bis unten, einmal mit freigehaltenem Streifen wie in Home Assistant.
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
}
await browser.close();
done();
