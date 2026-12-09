// Mockup "Eigenes Panel" (v1, für 2.0.0): gezeichnet im echten Panel des Nachbaus (dunkles Theme, erfundene Daten). Nur der Rahmen von Home Assistant
// (Statusleiste, Kopf, unterer Streifen, Home-Balken) wird nachgestellt und je Variante umgebaut. Aufruf in tests/panel:
//   node ../../docs/mockups/eigenes-panel-v1/src/shots.mjs
import { launch, open } from "../../../../tests/panel/lib.mjs";

const OUT = new URL("../", import.meta.url).pathname;
const MENU = `<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M3,6H21V8H3V6M3,11H21V13H3V11M3,16H21V18H3V16Z"/></svg>`;
const SB = 47; // Statusleiste iPhone
const HB = 34; // Home-Balken

// Rahmen nachstellen: v = heute | a | b | c
const frame = (v, phone) => `(() => {
  const st = document.createElement("style");
  st.textContent = \`
    body { background: #111; }
    home-assistant { box-sizing: border-box; padding-top: ${phone ? SB : 0}px; padding-bottom: ${phone && v === "heute" ? HB : 0}px; background: ${["c", "d", "e"].includes(v) ? "#111" : "#1c1c1c"}; }
    home-assistant::after { content: ""; display: ${phone && v === "heute" ? "block" : "none"}; position: fixed; left: 0; right: 0; bottom: 0; height: ${HB}px; background: #111; }
    .hahead { gap: 24px; color: #e6e6e6; background: #1c1c1c; border-bottom: 1px solid rgba(255,255,255,.08); }
    .hahead svg { flex: none; }
    #mk-sb { position: fixed; top: 0; left: 0; right: 0; height: ${SB}px; display: ${phone ? "flex" : "none"}; align-items: center; justify-content: space-between; padding: 6px 30px 0 44px; box-sizing: border-box; font: 600 17px -apple-system, system-ui, sans-serif; color: #fff; z-index: 20; background: ${["c", "d", "e"].includes(v) ? "#111" : "transparent"}; }
    #mk-sb i { display: inline-block; width: 26px; height: 12px; border: 1.5px solid #fff; border-radius: 4px; margin-left: 6px; position: relative; }
    #mk-sb i::after { content: ""; position: absolute; inset: 2px 6px 2px 2px; background: #fff; border-radius: 1px; }
    #mk-hb { position: fixed; left: 50%; bottom: 8px; width: 134px; height: 5px; margin-left: -67px; border-radius: 3px; background: #fff; z-index: 20; display: ${phone ? "block" : "none"}; }
  \`;
  document.head.appendChild(st);
  document.body.insertAdjacentHTML("beforeend", '<div id="mk-sb"><span>18:53</span><span>5G<i></i></span></div><div id="mk-hb"></div>');
  const h = document.querySelector(".hahead");
  if (${JSON.stringify(v)} === "d") {
    // D: schwarze Leiste nur mit dem Menüknopf (44 pt), fest oben
    h.style.cssText = "height:44px;background:#111;border:0;padding:0 10px;";
    h.innerHTML = '${MENU}';
  } else if (${JSON.stringify(v)} === "e") {
    // E: die erste Zeile des Panels (Menü, Logo, Anlage, Plus) fest oben, schwarz
    h.style.cssText = "height:60px;background:#111;border:0;padding:0 14px 0 10px;gap:12px;display:flex;align-items:center;";
    h.innerHTML = '${MENU}<img src="/alarmageddon_icon.png" width="40" height="40" style="flex:none"><div style="flex:1;min-width:0;height:44px;border:2px solid #03a9f4;border-radius:24px;display:flex;align-items:center;justify-content:space-between;padding:0 18px 0 22px;box-sizing:border-box;color:#03a9f4;background:rgba(3,169,244,.12);font:500 22px system-ui"><span>Haus</span><span style="font-size:14px">&#9660;</span></div><div style="flex:none;width:44px;height:44px;border-radius:50%;border:1px solid rgba(255,255,255,.15);display:grid;place-items:center;font:300 26px system-ui;color:#e6e6e6">+</div>';
  } else if (${JSON.stringify(v)} === "c" || (${!phone} && (${JSON.stringify(v)} === "b"))) h.style.display = "none";
  else {
    const small = ${JSON.stringify(v)} === "b";
    h.style.height = small ? "40px" : "56px";
    h.style.fontSize = small ? "18px" : "20px";
    h.innerHTML = (${phone} ? '${MENU}' : '') + '<span>Alarmageddon</span>';
  }
  return 1;
})()`;

const browser = await launch();
const shots = [];
for (const phone of [true, false]) {
  for (const v of ["heute", "a", "b", "c", "d", "e"]) {
    if (!phone && ["c", "d", "e"].includes(v)) continue; // am Computer wie B
    for (const where of phone ? ["oben", "plan"] : ["plan"]) {
      const s = await open(browser, phone ? { mobile: true, lang: "de", theme: "dark", query: "&plan=sample" } : { lang: "de", theme: "dark", query: "&plan=sample", size: { width: 1440, height: 900 } });
      await s.sim(`return ${frame(v, phone)}`);
      // Abstand unten: heute hält Home Assistant ihn frei, sonst das Panel selbst
      await s.ev(`r.host._checkSafeBottom = () => {}; r.host._fetch = () => {}; r.host.style.setProperty('--ag-sb', '${phone && v !== "heute" ? HB : 0}px'); return 1`);
      if (v === "c" && phone) {
        await s.ev(`const h=r.querySelector('.ag-head'); const hs=h.querySelector('.ag-headsys'); if (hs) hs.style.flex='1 1 calc(100% - 116px)'; h.insertAdjacentHTML('afterbegin', '<button class="ag-iconbtn" style="width:44px;height:44px;border-radius:50%;flex:none;display:grid;place-items:center;color:var(--ag-text);background:transparent;border:0" aria-label="Menü">${MENU}</button>'); return 1`);
      }
      if (v === "e" && phone) {
        await s.ev(`const h=r.querySelector('.ag-head'); for (const x of h.querySelectorAll(':scope > .ag-logo, :scope > .ag-headsys, :scope > .ag-iconbtn, :scope > button:not([data-tab])')) x.style.display='none'; return 1`);
      }
      if (where === "plan") {
        await s.tap('[data-list-layout="plan"]');
        await s.page.waitForTimeout(700);
        if (phone) await s.ev("const c=r.querySelector('.ag-content'); const k=r.querySelector('.ag-pl-card'); c.scrollTop += k.getBoundingClientRect().top - 250; return 1");
      }
      await s.page.waitForTimeout(500);
      const name = `${v}-${where}-${phone ? "handy" : "computer"}.png`;
      await s.page.screenshot({ path: OUT + name });
      shots.push(name);
      await s.ctx.close();
    }
  }
}
await browser.close();
console.log(shots.join("\n"));
