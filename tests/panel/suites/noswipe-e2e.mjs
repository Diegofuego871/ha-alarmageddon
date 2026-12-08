// 1.185.0 (Meldung des Nutzers 2026-12-08 mit Bildschirmfotos vom iPhone): ein Wischen nach links oder rechts zieht nie das ganze Panel mit, weder
// in der Liste, den Karten und dem Plan der Übersicht noch im Plan-Editor; nur auf dem Plan war das schon so. Auf dem iPhone ist der Inhalt dabei
// breiter als die Fläche; der Nachbau macht ihn dafür künstlich breiter. Waagrechte Rollbereiche (Filterpillen) wischen weiter, senkrecht scrollt alles.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
for (const lang of ["de", "en"]) {
  const s = await open(browser, { mobile: true, lang, query: "&plan=sample", theme: "dark" });
  const cdp = await s.ctx.newCDPSession(s.page);
  const frame = await (await s.page.$("#panel-frame")).boundingBox();
  // Echte Berührung: Finger auf die Mitte des Elements, dann in kleinen Schritten zur Seite (oder nach oben)
  const swipe = async (sel, dx, dy = 0) => {
    const b = await s.ev(`const e = r.querySelector(arg); if (!e) return null; e.scrollIntoView({ block: "center" }); for (const c of r.querySelectorAll(".ag-content, dialog[open] .ag-dlg-body")) c.scrollLeft = 0; const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]`, sel);
    if (!b) throw new Error(`nicht gefunden: ${sel}`);
    const at = (i) => [{ x: Math.round(frame.x + b[0] + (dx * i) / 12), y: Math.round(frame.y + b[1] + (dy * i) / 12), id: 1 }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(0) });
    for (let i = 1; i <= 12; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(i) });
      await s.page.waitForTimeout(16);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await s.page.waitForTimeout(250);
  };
  const widen = (box) => s.ev(`const c = r.querySelector(arg); if (!c.querySelector(".mk-wide")) { const w = document.createElement("div"); w.className = "mk-wide"; w.style.cssText = "width: 900px; height: 4px; flex: none"; c.appendChild(w); } return c.scrollWidth > c.clientWidth`, box);
  const left = (box) => s.ev("return r.querySelector(arg).scrollLeft", box);

  for (const layout of ["list", "cards", "plan"]) {
    await s.tap(`[data-list-layout="${layout}"]`);
    await s.page.waitForTimeout(500);
    if (layout === "plan") await s.waitFor("return !!r.querySelector('.ag-pl-stage .ag-pl-img')");
    check(`${lang}/${layout}: Inhalt künstlich breiter als die Fläche`, await widen(".ag-content"));
    const spots = { list: ["input[type=search]", ".ag-ltable tbody tr, .ag-lrow, .ag-ov-sels"], cards: ["input[type=search]", ".ag-mcard"], plan: ["input[type=search]", ".ag-pl-legend", ".ag-pl-editbtn", ".ag-pl-view"] }[layout];
    for (const spot of spots) {
      const sel = await s.ev("return [...arg.split(', ')].find((x) => r.querySelector(x)) || null", spot);
      if (!sel) {
        check(`${lang}/${layout}: Stelle zum Wischen vorhanden (${spot})`, false);
        continue;
      }
      await swipe(sel, -200);
      const x = await left(".ag-content");
      check(`${lang}/${layout}: Wischen nach links auf ${sel} verschiebt das Panel nicht`, x === 0, `scrollLeft ${x}`);
      await swipe(sel, 200);
      check(`${lang}/${layout}: Wischen nach rechts auf ${sel} verschiebt das Panel nicht`, (await left(".ag-content")) === 0);
    }
  }
  // Die Filterpillen wischen weiter seitlich, ohne das Panel mitzunehmen
  await s.ev("r.querySelector('.ag-lchips').scrollLeft = 0; return 1");
  await swipe(".ag-lchips .ag-chip", -200);
  const chips = await left(".ag-lchips");
  check(`${lang}: die Filterpillen wischen seitlich`, chips > 50, `scrollLeft ${chips}`);
  check(`${lang}: dabei bleibt das Panel stehen`, (await left(".ag-content")) === 0);
  // Senkrecht scrollt es wie bisher
  await s.ev("r.querySelector('.ag-content').scrollTop = 0; return 1");
  await swipe(".ag-pl-legend", 0, -250);
  const top = await s.ev("return r.querySelector('.ag-content').scrollTop");
  check(`${lang}: senkrecht scrollt das Panel weiter`, top > 50, `scrollTop ${top}`);

  // Plan-Editor: ebenso über und unter dem Plan
  await s.ev("r.querySelector('.mk-wide')?.remove(); return 1");
  await s.tap('[data-pv="edit"]');
  await s.waitFor("return !!r.querySelector('[data-pe-zoom]')");
  await s.page.waitForTimeout(500);
  check(`${lang}/Editor: Inhalt künstlich breiter als das Fenster`, await widen("dialog[open] .ag-dlg-body"));
  for (const sel of ["[data-pe-zoom]", "dialog[open] .ag-pl-strip"]) {
    await swipe(sel, -200);
    const x = await left("dialog[open] .ag-dlg-body");
    check(`${lang}/Editor: Wischen nach links auf ${sel} verschiebt das Fenster nicht`, x === 0, `scrollLeft ${x}`);
  }
  check(`${lang}: keine Fehler`, s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}
await browser.close();
done();
