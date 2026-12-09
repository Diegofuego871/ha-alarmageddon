// Mockup "Eigenes Panel" (v1): Variante C in hell und dunkel, Handy und Computer (Wunsch des Nutzers 2026-12-09).
// Gezeichnet im echten Panel des Nachbaus mit erfundenen Daten; nachgestellt sind Statusleiste und Home-Balken. Aufruf in tests/panel:
//   node ../../docs/mockups/eigenes-panel-v1/src/shots-c.mjs
import { launch, open } from "../../../../tests/panel/lib.mjs";

const OUT = new URL("../", import.meta.url).pathname;
const MENU = `<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M3,6H21V8H3V6M3,11H21V13H3V11M3,16H21V18H3V16Z"/></svg>`;
const SB = 47;
const HB = 34;

const frame = (phone, dark) => `(() => {
  const bg = getComputedStyle(document.documentElement).getPropertyValue("--primary-background-color").trim() || "${dark ? "#111" : "#f4f6f9"}";
  const fg = "${dark ? "#fff" : "#000"}";
  const st = document.createElement("style");
  st.textContent = \`
    body { background: \${bg}; }
    home-assistant { box-sizing: border-box; padding-top: ${phone ? SB : 0}px; background: \${bg}; }
    .hahead { display: none !important; }
    #mk-sb { position: fixed; top: 0; left: 0; right: 0; height: ${SB}px; display: ${phone ? "flex" : "none"}; align-items: center; justify-content: space-between; padding: 6px 30px 0 44px; box-sizing: border-box; font: 600 17px -apple-system, system-ui, sans-serif; color: \${fg}; z-index: 20; background: \${bg}; }
    #mk-sb i { display: inline-block; width: 26px; height: 12px; border: 1.5px solid \${fg}; border-radius: 4px; margin-left: 6px; position: relative; }
    #mk-sb i::after { content: ""; position: absolute; inset: 2px 6px 2px 2px; background: \${fg}; border-radius: 1px; }
    #mk-hb { position: fixed; left: 50%; bottom: 8px; width: 134px; height: 5px; margin-left: -67px; border-radius: 3px; background: \${fg}; z-index: 20; display: ${phone ? "block" : "none"}; }
  \`;
  document.head.appendChild(st);
  document.body.insertAdjacentHTML("beforeend", '<div id="mk-sb"><span>18:53</span><span>5G<i></i></span></div><div id="mk-hb"></div>');
  return 1;
})()`;

const FLOAT = process.env.MK_FLOAT === "1"; // Variante F: Menüknopf schwebt fest oben links
const browser = await launch();
const shots = [];
for (const dark of [true, false]) {
  for (const phone of FLOAT ? [true] : [true, false]) {
    for (const where of ["oben", "plan"]) {
      const theme = dark ? "dark" : "light";
      const s = await open(browser, phone ? { mobile: true, lang: "de", theme, query: "&plan=sample" } : { lang: "de", theme, query: "&plan=sample", size: { width: 1440, height: 900 } });
      await s.sim(`return ${frame(phone, dark)}`);
      await s.ev(`r.host._checkSafeBottom = () => {}; r.host._fetch = () => {}; r.host.style.setProperty('--ag-sb', '${phone ? HB : 0}px'); return 1`);
      if (phone) {
        // Menüknopf vor dem Logo (am Computer nur bei ausgeblendeter Seitenleiste, darum hier nicht)
        if (FLOAT) {
          // Platz in der ersten Zeile freihalten, der Knopf selbst steht fest über dem Inhalt
          await s.ev(`const h=r.querySelector('.ag-head'); const hs=h.querySelector('.ag-headsys'); if (hs) hs.style.flex='1 1 calc(100% - 116px)'; h.insertAdjacentHTML('afterbegin', '<span style="width:44px;height:44px;flex:none"></span>'); r.querySelector('.ag-content').insertAdjacentHTML('beforebegin', '<button style="position:absolute;z-index:60;top:12px;left:12px;width:44px;height:44px;border-radius:50%;display:grid;place-items:center;color:var(--ag-text);background:var(--ag-bg);border:1px solid var(--ag-divider);box-shadow:0 2px 8px rgba(0,0,0,.25)" aria-label="Menü">${MENU}</button>'); return 1`);
        } else {
          await s.ev(`const h=r.querySelector('.ag-head'); const hs=h.querySelector('.ag-headsys'); if (hs) hs.style.flex='1 1 calc(100% - 116px)'; h.insertAdjacentHTML('afterbegin', '<button class="ag-iconbtn" style="width:44px;height:44px;border-radius:50%;flex:none;display:grid;place-items:center;color:var(--ag-text);background:transparent;border:0" aria-label="Menü">${MENU}</button>'); return 1`);
        }
      }
      if (where === "plan") {
        await s.tap('[data-list-layout="plan"]');
        await s.page.waitForTimeout(700);
        await s.ev(`const c=r.querySelector('.ag-content'); const k=r.querySelector('.ag-pl-card'); c.scrollTop += k.getBoundingClientRect().top - ${phone ? 250 : 160}; return 1`);
      }
      await s.page.waitForTimeout(500);
      const name = `${FLOAT ? "f" : "c"}-${where}-${phone ? "handy" : "computer"}-${dark ? "dunkel" : "hell"}.png`;
      await s.page.screenshot({ path: OUT + name });
      shots.push(name);
      await s.ctx.close();
    }
  }
}
await browser.close();
console.log(shots.join("\n"));
