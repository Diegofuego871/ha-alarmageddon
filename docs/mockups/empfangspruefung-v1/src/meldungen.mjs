// Mockup "Empfangsprüfung": die Meldungen, so wie sie auf dem Handy erscheinen würden (Stufe 2, Stufe 3, Meldung bei Misserfolg) und der zeitliche Ablauf.
// Statisches HTML, mit Playwright zu einem Bild gerendert (kein Nachbau des Panels nötig). Die Darstellung ist an iOS angelehnt, nicht pixelgenau.
// Aufruf im Wurzelverzeichnis: node docs/mockups/empfangspruefung-v1/src/meldungen.mjs
import { launch } from "../../../../tests/panel/lib.mjs";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const out = fileURLToPath(new URL("../", import.meta.url));
const icon = readFileSync(fileURLToPath(new URL("../../../../custom_components/alarmageddon/brand/icon.png", import.meta.url))).toString("base64");

const css = `
  * { box-sizing: border-box; }
  body { margin: 0; width: 390px; font-family: -apple-system, "SF Pro Text", Inter, Roboto, sans-serif; background: linear-gradient(#cfd8e6, #aebbd0); color: #111; padding: 18px 14px 26px; }
  h2 { font-size: 15px; margin: 22px 4px 6px; color: #1d2733; }
  h2:first-child { margin-top: 0; }
  .cap { font-size: 13px; line-height: 1.35; color: #34414f; margin: 0 4px 8px; }
  .n { background: rgba(255,255,255,.82); border-radius: 20px; padding: 11px 13px; display: grid; grid-template-columns: 34px 1fr auto; gap: 2px 10px; box-shadow: 0 1px 6px rgba(0,0,0,.08); }
  .n .ic { width: 34px; height: 34px; border-radius: 8px; background: #03a9f4; display: grid; place-items: center; grid-row: 1 / span 3; }
  .n .ic svg { width: 22px; height: 22px; fill: #fff; }
  .n .app { font-size: 12px; letter-spacing: .02em; color: #555; text-transform: uppercase; display: flex; justify-content: space-between; grid-column: 2 / span 2; }
  .n .t { font-weight: 600; font-size: 15px; grid-column: 2; }
  .n .b { font-size: 14.5px; line-height: 1.3; grid-column: 2; color: #1b1b1b; }
  .n .th { grid-column: 3; grid-row: 2 / span 2; width: 44px; height: 44px; border-radius: 9px; background: center / cover url(data:image/png;base64,${icon}); align-self: center; }
  .quiet { opacity: .92; }
  .act { margin: 6px 0 0 44px; background: rgba(255,255,255,.82); border-radius: 14px; padding: 12px; text-align: center; font-weight: 600; color: #0a84ff; font-size: 15px; box-shadow: 0 1px 6px rgba(0,0,0,.08); }
  .tag { display: inline-block; font-size: 12px; font-weight: 600; padding: 2px 9px; border-radius: 999px; margin-left: 4px; }
  .tag.q { background: #e0f2f1; color: #00695c; } .tag.s { background: #fff3e0; color: #e65100; } .tag.e { background: #ffebee; color: #c62828; }
  .none { background: rgba(255,255,255,.5); border: 2px dashed rgba(0,0,0,.2); border-radius: 16px; padding: 12px 14px; font-size: 14px; color: #34414f; }
  .tl { background: rgba(255,255,255,.82); border-radius: 18px; padding: 12px 14px; display: grid; gap: 9px; font-size: 14px; }
  .tl div { display: grid; grid-template-columns: 62px 1fr; gap: 8px; align-items: start; }
  .tl b { color: #1d2733; }
  .dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 6px; }
`;
const house = '<svg viewBox="0 0 24 24"><path d="M21.8,13H20V21H13V17.67L15.79,14.88L16.5,15C17.66,15 18.6,14.06 18.6,12.9C18.6,11.74 17.66,10.8 16.5,10.8A2.1,2.1 0 0,0 14.4,12.9L14.5,13.61L13,15.13V9.65C13.66,9.29 14.1,8.6 14.1,7.8A2.1,2.1 0 0,0 12,5.7A2.1,2.1 0 0,0 9.9,7.8C9.9,8.6 10.34,9.29 11,9.65V15.13L9.5,13.61L9.6,12.9A2.1,2.1 0 0,0 7.5,10.8A2.1,2.1 0 0,0 5.4,12.9A2.1,2.1 0 0,0 7.5,15L8.21,14.88L11,17.67V21H4V13H2.25C1.83,13 1.42,13 1.14,12.7C0.5,12.14 0.5,11.19 1.14,10.63L10.5,2.3C11.34,1.54 12.66,1.54 13.5,2.3L22.86,10.63C23.5,11.19 23.5,12.14 22.86,12.7C22.58,13 22.17,13 21.8,13Z"/></svg>';
const card = (title, body, { thumb = false, cls = "" } = {}) => `<div class="n ${cls}"><span class="ic">${house}</span><div class="app"><span>Home Assistant</span><span>jetzt</span></div><div class="t">${title}</div><div class="b">${body}</div>${thumb ? '<span class="th"></span>' : ""}</div>`;

const html = `<!doctype html><meta charset="utf-8"><style>${css}</style><body>
<h2>Stufe 1 · Stiller Befehl <span class="tag q">unsichtbar</span></h2>
<p class="cap">Eine stille Hintergrund-Nachricht an die App (keine Meldung): Das Handy meldet sich von selbst. Es gibt keine Anzeige, keinen Ton und kein Licht. Antwortet es innerhalb von 1 Minute, ist die Prüfung hier zu Ende. Auf iOS kann das System solche Nachrichten drosseln; dann greift die nächste Stufe.</p>
<div class="none">Auf dem Handy ist nichts zu sehen.</div>

<h2>Stufe 2 · Bild-Abruf <span class="tag s">sichtbar, aber leise</span></h2>
<p class="cap"><b>Keine stille Nachricht:</b> Es ist eine echte Meldung, die in der Mitteilungszentrale erscheint (Auslöser ist das Bild, das das Handy dazu lädt). Geplant ist die leise Form: ohne Ton, ohne Vibration, ohne den Bildschirm zu wecken, und sie verschwindet von selbst, sobald das Bild geladen ist. <b>Noch nicht am iPhone geprüft.</b> Ohne diese Einstellung erscheint sie wie jede Meldung, mit Banner und Ton, so wie bei deinem Test 3. Wer das nicht will, schaltet Stufe 2 ab.</p>
${card("Empfangsprüfung", "Dieses Handy wird gerade geprüft (Gruppe Familie). Du musst nichts tun.", { thumb: true, cls: "quiet" })}

<h2>Stufe 3 · Push-Aktion <span class="tag s">fragt nach</span></h2>
<p class="cap">Nur wenn auch Stufe 2 ohne Antwort blieb (nach 3 Minuten). Eine gewöhnliche Meldung mit Ton. Sie bleibt stehen, bis jemand die Push-Aktion wählt (Meldung lange drücken oder nach unten ziehen). Danach verschwindet sie. Wartezeiten werden auf die Restfrist gekürzt; antwortet niemand bis zum Ende der Frist, gilt das Handy als nicht erreicht.</p>
${card("Empfangsprüfung · Familie", "Bitte bestätige, dass diese Meldung bei dir angekommen ist.")}
<div class="act">Habe ich erhalten</div>

<h2>Wenn alles ohne Antwort bleibt <span class="tag e">an die Wartung</span></h2>
<p class="cap">Geht nie an das betroffene Handy, sondern an die Wartungs-Empfänger (die bestehende Meldung "Selbsttest", einmal je Befund, nicht kritisch). Sie geht erst hinaus, wenn das Gerät bis zum Ende der Frist ("Ausfall gilt nach") nicht bestätigt hat.</p>
${card("⚠️ Selbsttest: 1 Problem", "Empfang: mobile_app_gastzimmer in der Gruppe Familie hat bei der letzten Prüfung nicht bestätigt (1. Nov., 10:00).")}

<h2>Zeitlicher Ablauf einer Prüfung</h2>
<div class="tl">
  <div><b>0 s</b><span><i class="dot" style="background:#43a047"></i>Stufe 1: stiller Befehl</span></div>
  <div><b>1 min</b><span><i class="dot" style="background:#26a69a"></i>Stufe 2: leise Meldung mit Bild</span></div>
  <div><b>4 min</b><span><i class="dot" style="background:#fb8c00"></i>Stufe 3: Meldung mit der Push-Aktion</span></div>
  <div><b>alle 15 min</b><span><i class="dot" style="background:#26a69a"></i>Stufe 1 und 2 wiederholen (einstellbar, 0 = nie)</span></div>
  <div><b>3 Std.</b><span><i class="dot" style="background:#e53935"></i>Frist abgelaufen (einstellbar): Befund und Meldung an die Wartung</span></div>
</div>
</body>`;

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.setContent(html);
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}8-meldungen-handy.png`, fullPage: true });
await browser.close();
console.log("Bild: 8-meldungen-handy");
