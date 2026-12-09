// 1.185.0 (Mockup plan-steuerung-v1, Entscheide des Nutzers 2026-12-08): eine Zeile direkt unter dem Plan, in der Übersicht und im Editor. Links die
// Zoom-Leiste nur, wo sie wirkt; rechts die Knöpfe: Schloss zu "Plan bearbeiten", Schloss offen "Ansicht auf diesem Gerät speichern" und "Plan bearbeiten"
// (Computer beide mit Text; Handy "Speichern" mit Text, Stift allein), Editor "Ansicht als Standard festlegen". Passt ein Text nicht: nur Symbole, gleich breit.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
const SIZES = [["Computer", { size: { width: 1400, height: 1000 } }], ["Handy", { mobile: true }], ["schmales Handy", { size: { width: 330, height: 760 }, context: { isMobile: true, hasTouch: true } }]];
for (const [dev, opt] of SIZES) {
  for (const lang of ["de", "en"]) {
    const tag = `${lang}/${dev}`;
    const s = await open(browser, { ...opt, lang, query: "&plan=sample" });
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-stage .ag-pl-img')");
    // Lage und Inhalt der Zeile (nach dem Messen der Breite)
    const row = (scope) => s.ev(`const c = r.querySelector(arg); if (!c) return null; const v = c.previousElementSibling; const q = (e) => e && e.getBoundingClientRect();
      const b = q(c), z = q(c.querySelector('.ag-pl-zoom:not(.ag-pl-zoomghost)')), g = q(c.querySelector('.ag-pl-zoomghost')), btns = [...c.querySelectorAll('.ag-pl-ctlbtn')].map((x) => ({ act: x.dataset.pv || x.dataset.pe, text: x.querySelector('span') && getComputedStyle(x.querySelector('span')).display !== 'none' ? x.querySelector('span').textContent : '', w: Math.round(x.getBoundingClientRect().width), l: x.getBoundingClientRect().left, r: x.getBoundingClientRect().right, cut: x.scrollWidth > x.clientWidth + 1 || (x.querySelector('span')?.scrollWidth || 0) > (x.querySelector('span')?.clientWidth || 0) + 1 }));
      return { tight: c.classList.contains('tight'), zoom: !!z, ghost: g ? { l: g.left, r: g.right, w: g.width, vis: getComputedStyle(c.querySelector('.ag-pl-zoomghost')).visibility } : null, zl: z && z.left, zr: z && z.right, left: b.left, right: b.right, below: v ? Math.round(b.top - q(v).bottom) : null, btns }`, scope);
    const settle = () => s.page.waitForTimeout(350);
    await settle();
    let x = await row(".ag-pl-card .ag-pl-ctl");
    check(`${tag}: Zeile direkt unter dem Plan`, x && x.below >= 0 && x.below <= 20, JSON.stringify(x));
    check(`${tag}: Schloss zu: keine Zoom-Leiste, rechts nur "Plan bearbeiten" mit Text`, x && !x.zoom && x.btns.length === 1 && x.btns[0].act === "edit" && /plan/i.test(x.btns[0].text) && Math.abs(x.btns[0].r - x.right) < 2, JSON.stringify(x));
    const closed = x;
    // 1.187.1 (Wunsch des Nutzers 2026-12-09, nur am Handy): bei geschlossenem Schloss hält eine unsichtbare Zoom-Leiste ihren Platz frei, "Plan bearbeiten"
    // beginnt dort, wo bei offenem Schloss "Speichern" beginnt (Schablone); am Computer bleibt der Knopf so breit wie sein Text
    if (dev === "Computer") check(`${tag}: Computer: kein Platzhalter, der Knopf so breit wie sein Text`, !x.ghost && x.btns[0].l > x.left + 300, JSON.stringify(x));
    else if (dev === "Handy") check(`${tag}: Handy: unsichtbarer Platzhalter links, "Plan bearbeiten" füllt den Rest bis zum Rand`, x.ghost && x.ghost.vis === "hidden" && Math.abs(x.ghost.l - x.left) < 2 && x.btns[0].l > x.ghost.r && x.btns[0].l - x.ghost.r < 12, JSON.stringify(x));
    else check(`${tag}: schmales Handy: der Text hat Vorrang: passt er neben dem Platzhalter nicht, fällt der Platzhalter weg (nie nur der Stift)`, !x.tight && /plan/i.test(x.btns[0].text) && (x.ghost === null || (x.btns[0].l > x.ghost.r)), JSON.stringify(x));
    if (dev !== "Computer") check(`${tag}: der Platzhalter ist nicht antippbar und nicht erreichbar`, await s.ev("const g=r.querySelector('.ag-pl-zoomghost'); return g.inert && g.getAttribute('aria-hidden') === 'true' && !g.querySelector('[data-pv]') && getComputedStyle(g).pointerEvents === 'none'"));
    check(`${tag}: kein Knopf der Ansicht neben den Stockwerken, keine Zoom-Leiste im Plan`, await s.ev("return !r.querySelector('.ag-pl-floors [data-pv=view-keep], .ag-pl-viewbox .ag-pl-zoom')"));
    await s.tap('[data-pv="lock"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-ctl .ag-pl-zoom')");
    await s.tap('[data-pv="zoom-in"]');
    await settle();
    x = await row(".ag-pl-card .ag-pl-ctl");
    const keep = x.btns.find((b) => b.act === "view-keep"), edit = x.btns.find((b) => b.act === "edit");
    check(`${tag}: Schloss offen: Zoom links, Speichern und Bearbeiten rechts`, x.zoom && Math.abs(x.zl - x.left) < 2 && keep && edit && keep.r <= edit.l && Math.abs(edit.r - x.right) < 2, JSON.stringify(x));
    if (dev === "Handy") check(`${tag}: Handy: Schablone: die echte Zoom-Leiste steht wie der Platzhalter, "Speichern" beginnt, wo "Plan bearbeiten" bei geschlossenem Schloss begann`, !x.ghost && Math.abs(x.zl - closed.ghost.l) < 1 && Math.abs(x.zr - closed.ghost.r) < 1 && Math.abs(keep.l - closed.btns[0].l) < 1, JSON.stringify({ closed, x }));
    check(`${tag}: Speichern ist frei, sobald die Ansicht geändert ist`, await s.ev("return !r.querySelector('.ag-pl-ctl [data-pv=view-keep]').disabled"));
    check(`${tag}: nichts abgeschnitten, nichts ragt aus der Zeile`, x.btns.every((b) => !b.cut && b.r <= x.right + 1) && x.zr <= keep.l, JSON.stringify(x));
    if (dev === "Computer") {
      check(`${tag}: Computer: beide Knöpfe mit dem langen Text`, !x.tight && keep.text === (lang === "de" ? "Ansicht auf diesem Gerät speichern" : "Save this view on this device") && /plan/i.test(edit.text), JSON.stringify(x));
    } else if (dev === "Handy") {
      check(`${tag}: Handy (390 px): "Speichern" mit Text, Bearbeiten nur der Stift`, !x.tight && keep.text === (lang === "de" ? "Speichern" : "Save") && edit.text === "" && edit.w === 44, JSON.stringify(x));
    } else {
      check(`${tag}: schmales Handy: nur Symbole, beide gleich breit`, x.tight && keep.text === "" && edit.text === "" && Math.abs(keep.w - edit.w) <= 1, JSON.stringify(x));
    }
    check(`${tag}: der ganze Text steht als Tooltip`, await s.ev("return r.querySelector('.ag-pl-ctl [data-pv=view-keep]').title.length > 10 && !!r.querySelector('.ag-pl-ctl [data-pv=edit]').title"));
    // Speichern merkt die Ansicht und schliesst das Schloss: wieder nur "Plan bearbeiten"
    await s.tap('.ag-pl-ctl [data-pv="view-keep"]');
    await s.waitFor("return !r.querySelector('.ag-pl-ctl .ag-pl-zoom')");
    await settle();
    x = await row(".ag-pl-card .ag-pl-ctl");
    check(`${tag}: nach Speichern Schloss zu, nur "Plan bearbeiten"`, !x.zoom && x.btns.length === 1 && x.btns[0].act === "edit", JSON.stringify(x));
    // Editor: dieselbe Zeile, ohne Schloss
    await s.tap('.ag-pl-ctl [data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('dialog[open] .ag-pl-ctl')");
    await s.page.waitForTimeout(600);
    x = await row("dialog[open] .ag-pl-ctl");
    const std = x.btns.find((b) => b.act === "view-keep");
    check(`${tag}: Editor: Zoom links, "Ansicht als Standard festlegen" rechts`, x.zoom && Math.abs(x.zl - x.left) < 2 && std && Math.abs(std.r - x.right) < 2 && !std.cut, JSON.stringify(x));
    check(`${tag}: Editor: Text ${dev === "Computer" ? "lang" : "kurz oder nur Symbol"}`, dev === "Computer" ? std.text === (lang === "de" ? "Ansicht als Standard festlegen" : "Set view as default") : std.text === (lang === "de" ? "Als Standard" : "As default") || (x.tight && std.text === ""), JSON.stringify(x));
    // 1.185.1 (Meldung des Nutzers 2026-12-08): "Ansicht als Standard festlegen" ist erst frei, wenn der Ausschnitt von der festgelegten Ansicht abweicht
    check(`${tag}: Editor: "Ansicht als Standard festlegen" gesperrt, solange nichts verschoben ist`, await s.waitFor("return r.querySelector('dialog[open] [data-pe=view-keep]').disabled"));
    await s.tap('dialog[open] [data-pe="zoom-in"]');
    check(`${tag}: Editor: nach dem Zoomen frei`, await s.waitFor("return !r.querySelector('dialog[open] [data-pe=view-keep]').disabled"));
    await s.tap('dialog[open] [data-pe="view-keep"]');
    check(`${tag}: Editor: nach dem Festlegen wieder gesperrt`, await s.waitFor("return r.querySelector('dialog[open] [data-pe=view-keep]').disabled"));
    check(`${tag}: Editor ohne Schloss`, await s.ev("return !r.querySelector('dialog[open] [data-pv=lock]')"));
    check(`${tag}: keine Fehler`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
