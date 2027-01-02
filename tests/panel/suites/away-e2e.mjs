// 1.131.0 (ersetzt 1.34.5): Standardansicht. War das Panel länger als 10 Minuten nicht zu sehen, kehrt es zur gewählten Standardansicht zurück:
// "Letzte Seite merken" (Standard) bleibt immer genau dort, "Übersicht" mit Darstellung (zuletzt gewählt, Liste, Karten, Plan, Kameras) oder "Protokoll".
// Beim Start (iframe neu geladen) und wenn das Panel offen blieb (Handy im Hintergrund). Ungespeicherte Änderungen und offene Fenster gehen vor.
import { check, done, launch, open, outDir } from "../lib.mjs";

const J = JSON.stringify;
const T = {
  de: { title: "Standardansicht", keep: "Letzte Seite merken", ov: "Übersicht", log: "Protokoll", last: "Zuletzt gewählt", ten: "10 Minuten" },
  en: { title: "Default view", keep: "Remember last page", ov: "Overview", log: "Log", last: "Last used", ten: "10 minutes" },
};
const browser = await launch();
const where = (s) => s.ev("return [r.host._tab, r.host._sub, r.host.actions.trigger]");
const view = (home, layout = "list") => J({ desktop: { layout, home }, mobile: { layout, home }, updated: Date.now() + 1e9 });
const back = (s, min) => s.sim(`localStorage.setItem('alarmageddon.seen', String(Date.now() - ${min} * 60000)); return 1`)
  .then(() => s.ev("const d=r.host.ownerDocument; Object.defineProperty(d, 'visibilityState', { configurable: true, get: () => 'visible' }); d.dispatchEvent(new Event('visibilitychange')); return 1"));

for (const lang of ["de", "en"]) {
  for (const mobile of [true, false]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const t = T[lang];
    const cfg = (min, home, layout) => ({ sub: "system", trigger: "home", seen: `ago:${min}`, ...(home ? { "@alarmageddon_view": view(home, layout) } : {}) });
    {
      // Standard "Letzte Seite merken": bleibt immer, auch nach Stunden und in der Konfiguration
      const s = await open(browser, { mobile, lang, tab: "config", prefs: cfg(600) });
      check(`${tag}: Standard "${t.keep}": nach 10 Stunden noch in Konfiguration › Anlage › Anwesend`, J(await where(s)) === J(["config", "system", "home"]), J(await where(s)));
      await back(s, 600);
      await s.page.waitForTimeout(300);
      check(`${tag}: auch wenn das Panel offen blieb: es bleibt dort`, J(await where(s)) === J(["config", "system", "home"]), J(await where(s)));
      await s.ctx.close();
    }
    {
      const s = await open(browser, { mobile, lang, tab: "config", prefs: cfg(9, { mode: "overview", layout: "last" }) });
      check(`${tag}: Übersicht als Standard, nach 9 Minuten: noch dort, wo man war`, J(await where(s)) === J(["config", "system", "home"]), J(await where(s)));
      await s.ctx.close();
    }
    {
      const s = await open(browser, { mobile, lang, tab: "config", prefs: cfg(11, { mode: "overview", layout: "last" }, "cards") });
      check(`${tag}: Übersicht als Standard, nach 11 Minuten: Übersicht, Darstellung wie zuletzt (Karten)`, J(await where(s)) === J(["overview", "sensors", "away"]) && (await s.ev("return r.host.list.view.layout")) === "cards" && (await s.ev("return !!r.querySelector('.ag-sys') && !r.querySelector('.ag-cfg')")), J(await where(s)));
      await s.ctx.close();
    }
    {
      const s = await open(browser, { mobile, lang, tab: "config", query: "&plan=sample", prefs: cfg(11, { mode: "overview", layout: "plan" }, "list") });
      check(`${tag}: Übersicht mit "Plan" als Standard: nach 11 Minuten steht der Plan da`, J(await where(s)) === J(["overview", "sensors", "away"]) && (await s.ev("return r.host.list.view.layout")) === "plan" && (await s.waitFor("return !!r.querySelector('.ag-pl-stage')")), J(await where(s)));
      await s.ctx.close();
    }
    {
      const s = await open(browser, { mobile, lang, tab: "config", prefs: cfg(11, { mode: "log", layout: "last" }) });
      check(`${tag}: Protokoll als Standard: nach 11 Minuten das Protokoll`, (await where(s))[0] === "log" && (await s.waitFor("return !!r.querySelector('.ag-log-seg')")), J(await where(s)));
      await s.ctx.close();
    }
    {
      // Panel blieb offen: Handy im Hintergrund, nach 11 Minuten wieder da
      const s = await open(browser, { mobile, lang, tab: "config", prefs: cfg(1, { mode: "overview", layout: "last" }) });
      await back(s, 11);
      check(`${tag}: Panel offen geblieben, nach 11 Minuten wieder sichtbar: Übersicht`, await s.waitFor("return r.host._tab === 'overview' && r.host._sub === 'sensors' && !!r.querySelector('.ag-sys')"), J(await where(s)));
      await s.ctx.close();
    }
    {
      // Offene Änderungen gehen vor: wer mitten in einer Bearbeitung war, bleibt dort
      const s = await open(browser, { mobile, lang, tab: "config", prefs: cfg(1, { mode: "overview", layout: "last" }) });
      await s.ev("r.host.systemUi.dirtyCount = () => 1; return 1");
      await back(s, 11);
      await s.page.waitForTimeout(400);
      check(`${tag}: mit ungespeicherter Änderung bleibt das Panel dort`, (await where(s)).slice(0, 2).join() === "config,system", J(await where(s)));
      await s.ctx.close();
    }
    {
      const s = await open(browser, { mobile, lang, tab: "config", prefs: { sub: "system" } });
      check(`${tag}: ohne gemerkte Zeit (erster Start): bleibt, wo der Benutzer war`, J(await where(s)) === J(["config", "system", "away"]), J(await where(s)));
      await s.ctx.close();
    }
    {
      // ----- Kapitel im Fenster "Ansicht" -----
      const s = await open(browser, { mobile, lang, tab: "overview" });
      check(`${tag}: Zeit der letzten Sichtbarkeit ist gemerkt`, await s.sim("return Math.abs(Date.now() - Number(localStorage.getItem('alarmageddon.seen'))) < 20000"));
      await s.tap('[data-list="view"]');
      await s.waitFor("return r.getElementById('ag-view').open && !!r.querySelector('#ag-view [data-seg=\"view-home\"]')");
      const chap = await s.ev("const d=r.getElementById('ag-view'); const seg=d.querySelector('[data-seg=\"view-home\"]'); const titles=[...d.querySelectorAll('.ag-chap-t')].map((x) => x.textContent.trim()); const b=[...seg.querySelectorAll('button')]; return { last: titles.at(-1), labels: b.map((x) => x.textContent.trim()), on: b.find((x) => x.classList.contains('on'))?.dataset.value, sub: !!d.querySelector('[data-seg=\"view-homelayout\"]'), text: !!d.querySelector('details.ag-home-about')?.open, info: !!d.querySelector('details.ag-st-about.ag-home-about > summary[data-list=\"vhome-info\"]') && d.querySelector('.ag-home-about').getBoundingClientRect().bottom <= seg.getBoundingClientRect().top && Math.abs(d.querySelector('.ag-home-about').getBoundingClientRect().left - seg.getBoundingClientRect().left) <= 1, below: seg.getBoundingClientRect().top > d.querySelector('[data-list=\"alias\"]').getBoundingClientRect().bottom, fits: seg.scrollWidth <= seg.clientWidth + 1 && b.every((x) => x.scrollWidth <= x.clientWidth + 1 && x.getBoundingClientRect().right <= seg.getBoundingClientRect().right + 1) }");
      check(`${tag}: Ansicht: "${t.title}" ist das letzte Kapitel, unter den Namen, mit "${t.keep}" (gewählt), "${t.ov}", "${t.log}"`, chap.last === t.title && J(chap.labels) === J([t.keep, t.ov, t.log]) && chap.on === "keep" && !chap.sub && !chap.text && chap.info && chap.below && chap.fits, J(chap));
      await s.ev("r.querySelector('#ag-view [data-list=\"vhome-info\"]').click(); return 1");
      check(`${tag}: der Info-Knopf klappt die kurze Erklärung auf (nennt die 10 Minuten)`, await s.waitFor(`return r.querySelector('#ag-view details.ag-home-about').open && (r.querySelector('#ag-view [data-home-text]')?.textContent || '').includes(${J(t.ten)})`));
      check(`${tag}: das Fenster rollt, bis die Erklärung ganz zu sehen ist (1.132.1)`, await s.waitFor("const g=r.querySelector('#ag-view [data-home-text]'); const box=g.closest('.ag-dlg-body').getBoundingClientRect(); const foot=r.querySelector('#ag-view .ag-dlg-btns').getBoundingClientRect(); const b=g.getBoundingClientRect(); return b.height > 0 && b.top >= box.top - 1 && b.bottom <= Math.min(box.bottom, foot.top) + 1"));
      await s.ev("r.querySelector('#ag-view [data-seg=\"view-home\"] [data-value=\"overview\"]').click(); return 1");
      await s.waitFor("return !!r.querySelector('#ag-view [data-seg=\"view-homelayout\"]')");
      check(`${tag}: das Fenster rollt von selbst, bis die neue Unterwahl ganz zu sehen ist (1.132.1)`, await s.waitFor("const g=r.querySelector('#ag-view [data-seg=\"view-homelayout\"]'); const box=g.closest('.ag-dlg-body').getBoundingClientRect(); const foot=r.querySelector('#ag-view .ag-dlg-btns').getBoundingClientRect(); const b=g.getBoundingClientRect(); return b.height > 0 && b.top >= box.top - 1 && b.bottom <= Math.min(box.bottom, foot.top) + 1"));
      const sub = await s.ev("const g=r.querySelector('#ag-view [data-seg=\"view-homelayout\"]'); const b=[...g.querySelectorAll('button')]; return { values: b.map((x) => x.dataset.value), first: b[0].textContent.trim(), on: b.find((x) => x.classList.contains('on'))?.dataset.value, fits: g.scrollWidth <= g.clientWidth + 1 }");
      check(`${tag}: "${t.ov}" zeigt die Unterwahl: ${t.last} (gewählt), Liste, Karten, Plan, Kameras (immer, seit 2.54.0); nichts läuft über`, J(sub.values) === J(["last", "list", "cards", "plan", "cameras"]) && sub.first === t.last && sub.on === "last" && sub.fits, J(sub));
      check(`${tag}: kein Text der Unterwahl ragt aus seinem Reiter, am Handy steht "${t.last}" allein in der ersten Zeile (2.54.0, vorher liefen sie mit fünf Reitern ineinander)`, await s.ev("const b=[...r.querySelectorAll('#ag-view [data-seg=\"view-homelayout\"] > button')]; const rect=(x) => x.getBoundingClientRect(); const inside=b.every((x) => { const g=document.createRange(); g.selectNodeContents(x); const c=g.getBoundingClientRect(); return c.left >= rect(x).left - 1 && c.right <= rect(x).right + 1; }); const rows=new Set(b.map((x) => Math.round(rect(x).top))).size; return inside && rows === " + (mobile ? 2 : 1)));
      await s.ev("r.querySelector('#ag-view [data-seg=\"view-homelayout\"] [data-value=\"plan\"]').click(); return 1");
      await s.waitFor("return r.querySelector('#ag-view [data-seg=\"view-homelayout\"] .on')?.dataset.value === 'plan'");
      await s.page.screenshot({ path: `${outDir}home-${lang}-${mobile ? "mobile" : "desktop"}.png` });
      const stored = await s.sim("return JSON.parse(localStorage.getItem('alarmageddon_view'))");
      const kind = mobile ? "mobile" : "desktop";
      check(`${tag}: die Wahl ist für dieses Gerät gespeichert, die Darstellung von jetzt bleibt`, J(stored[kind].home) === J({ mode: "overview", layout: "plan" }) && stored[kind].layout === "list", J(stored[kind].home));
      check(`${tag}: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
      await s.ctx.close();
    }
  }
}
await browser.close();
done();
