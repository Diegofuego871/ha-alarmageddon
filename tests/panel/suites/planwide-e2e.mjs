// 1.182.0 (Wunsch des Nutzers 2026-12-08, Bild eines Plans im Hochformat: "einfach die nutzbare Fläche erweitern, dass sie nicht durch die gestrichelte
// Linie limitiert ist"): am Computer reicht die Fläche der Ansicht über die ganze Breite der Karte. Der Rahmen behält die Form des Plans und bleibt die
// Grundlage jeder Ansicht; ungezoomt und gesperrt sieht alles aus wie bisher. Entsperrt umfasst die gestrichelte Linie die ganze Breite, man zieht auch
// auf der Fläche neben dem Rahmen, der Plan lässt sich bis an den Rand der Karte schieben und wird erst dort abgeschnitten; eine so gemerkte Ansicht
// springt nach dem Neuladen nicht zurück. Am Handy (Rahmen so breit wie die Karte) bleibt alles wie bisher. Kein Drehen in der Ansicht.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
const KEEP = 0.15;

for (const mobile of [false, true]) {
  const tag = mobile ? "Handy" : "Computer";
  const s = await open(browser, mobile ? { mobile: true, lang: "de", query: "&plan=tall" } : { lang: "de", query: "&plan=tall", size: { width: 1400, height: 980 } });
  await s.tap('[data-list-layout="plan"]');
  await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
  await s.ev("const b=[...r.querySelectorAll('.ag-pl-card .ag-pl-strip > button')].find((x)=>/Erdgeschoss|EG/.test(x.textContent)); b?.click(); return 1");
  await s.page.waitForTimeout(400);
  // Die Karte ganz ins Bild (sonst liegt die Mitte des Rahmens unter dem Rand des Fensters und elementFromPoint findet nichts)
  const show = async () => { await s.ev("r.querySelector('.ag-pl-card').scrollIntoView({ block: 'end' }); return 1"); await s.page.waitForTimeout(150); };
  const geo = () => s.ev(`const c=r.querySelector('.ag-pl-card'); const cs=getComputedStyle(c); const cb=c.getBoundingClientRect();
    const f=r.querySelector('.ag-pl-card [data-pv-view]').getBoundingClientRect(); const st=r.querySelector('.ag-pl-card [data-pv-view] > .ag-pl-stage').getBoundingClientRect();
    const vb=r.querySelector('.ag-pl-card .ag-pl-viewbox'); const a=getComputedStyle(vb, '::after'); const z=r.querySelector('.ag-pl-card .ag-pl-zoom')?.getBoundingClientRect();
    return { inL: cb.left + parseFloat(cs.paddingLeft), inR: cb.right - parseFloat(cs.paddingRight), f: { l: f.left, r: f.right, t: f.top, b: f.bottom, w: f.width },
      st: { l: st.left, r: st.right, w: st.width }, dash: a.content !== 'none' && a.borderLeftStyle === 'dashed' ? { l: f.left + parseFloat(a.left), r: f.right - parseFloat(a.right) } : null,
      zoomR: z ? z.right : null, zoomL: z ? z.left : null, zoomT: z ? z.top : null, viewB: vb.getBoundingClientRect().bottom }`);
  const hit = (x, y) => s.ev(`const e=r.elementFromPoint(${x}, ${y}); return e ? (e.closest('[data-pv-view]') ? 'frame' : e.closest('.ag-pl-card') ? 'card' : 'other') : 'none'`);

  // Gesperrt und ungezoomt: wie bisher, der Plan füllt genau den Rahmen
  await show();
  let g = await geo();
  const side = mobile ? 0 : (g.inR - g.inL - g.f.w) / 2;
  check(`${tag}: gesperrt, ungezoomt: der Plan füllt genau den Rahmen, keine gestrichelte Linie`, Math.abs(g.st.l - g.f.l) < 1 && Math.abs(g.st.w - g.f.w) < 1 && !g.dash, JSON.stringify(g));
  if (!mobile) check(`${tag}: der Rahmen hat die Form des Plans (Hochformat) und steht in der Mitte, daneben ist Platz`, side > 100 && Math.abs((g.f.l - g.inL) - (g.inR - g.f.r)) < 2, `${side}`);
  else check(`${tag}: der Rahmen ist so breit wie die Karte (wie bisher)`, Math.abs(g.f.l - g.inL) < 1.5 && Math.abs(g.inR - g.f.r) < 1.5, JSON.stringify(g));
  if (!mobile) check(`${tag}: gesperrt: die Fläche neben dem Rahmen gehört nicht zum Plan`, (await hit(g.f.r + side / 2, (g.f.t + g.f.b) / 2)) === "card");

  // Entsperrt: die gestrichelte Linie umfasst die ganze Breite; die Zoomleiste steht seit 1.185.0 links in der Zeile unter der Fläche (vorher unten rechts in ihr)
  await s.tap('.ag-pl-card [data-pv="lock"]');
  await s.page.waitForTimeout(500);
  await show();
  g = await geo();
  check(`${tag}: entsperrt: die gestrichelte Linie reicht von Rand zu Rand der Karte (4 px Abstand wie bisher)`, g.dash && Math.abs(g.dash.l - (g.inL - 4)) < 1.5 && Math.abs(g.dash.r - (g.inR + 4)) < 1.5, JSON.stringify(g));
  check(`${tag}: entsperrt: die Zoomleiste steht links in der Zeile unter der Fläche (nie auf dem Plan)`, g.zoomL !== null && Math.abs(g.zoomL - g.inL) < 1.5 && g.zoomT >= g.viewB, JSON.stringify(g));
  if (!mobile) check(`${tag}: entsperrt: auf der Fläche neben dem Rahmen greift man den Plan`, (await hit(g.f.r + side / 2, (g.f.t + g.f.b) / 2)) === "frame" && (await hit(g.f.l - side / 2, (g.f.t + g.f.b) / 2)) === "frame");

  // Herauszoomen und auf der Fläche rechts weit nach links ziehen: der Plan geht bis an den Rand der Karte, ein Teil bleibt sichtbar
  await s.tap('.ag-pl-card [data-pv="zoom-out"]');
  await s.page.waitForTimeout(200);
  const drag = (x0, dx) => s.ev(`const f=r.querySelector('.ag-pl-card [data-pv-view]'); const q=f.getBoundingClientRect(); const y=q.top + q.height / 2;
    const at=(t,x)=>new PointerEvent(t,{bubbles:true,composed:true,pointerId:7,pointerType:'mouse',isPrimary:true,button:0,buttons:t==='pointerup'?0:1,clientX:x,clientY:y});
    (r.elementFromPoint(${x0}, y) || f).dispatchEvent(at('pointerdown', ${x0})); for (let i=1;i<=12;i++) window.dispatchEvent(at('pointermove', ${x0} + ${dx} * i / 12));
    window.dispatchEvent(at('pointerup', ${x0} + ${dx})); return 1`);
  g = await geo();
  const x0 = mobile ? g.f.l + g.f.w * 0.8 : g.f.r + side / 2;
  await drag(x0, -2000);
  await s.page.waitForTimeout(200);
  await show();
  const v = await s.ev("const p=r.host.plan; const f=p.floors?.find?.((x)=>x.name==='Erdgeschoss') || p.floor(); return p.viewOf(f)");
  const share = side / g.f.w;
  check(`${tag}: ziehen nach links: der Plan geht bis an den Rand ${mobile ? "des Rahmens (wie bisher)" : "der Karte, weiter als der Rahmen"}, 15 % bleiben sichtbar`,
    Math.abs(v.x - (KEEP - share - v.z)) < 0.01 && (mobile || v.x < KEEP - v.z - 0.1), JSON.stringify({ v, share }));
  g = await geo();
  check(`${tag}: der Plan steht ${mobile ? "am Rand des Rahmens" : "neben dem Rahmen auf der Fläche der Karte"}, sichtbar bis zum Rand`, Math.abs(g.st.r - (g.inL + KEEP * g.f.w)) < 2, JSON.stringify(g));
  if (!mobile) {
    const left = await hit(g.inL + 3, (g.f.t + g.f.b) / 2);
    check(`${tag}: was vom Plan links vom Rahmen steht, ist zu sehen und zu treffen`, left === "frame", left);
    // Gemerkt (Diskette) und neu geladen: die Ansicht springt nicht zurück
    await s.tap('.ag-pl-card [data-pv="view-keep"]');
    await s.page.waitForTimeout(200);
    const again = await s.ev("const p=r.host.plan; const f=p.floors?.find?.((x)=>x.name==='Erdgeschoss') || p.floor(); const id=f.id; const l=p._loadViews(); return { saved: l[id], now: p.views[id], changed: p.viewChanged() }");
    check(`${tag}: gemerkt und neu gelesen: dieselbe Ansicht, nichts gilt als geändert`, again.saved && Math.abs(again.saved.x - v.x) < 1e-6 && !again.changed, JSON.stringify(again));
    // "Ansicht speichern" schliesst das Schloss selbst: der Plan bleibt auf der Fläche neben dem Rahmen sichtbar
    await s.waitFor("return !r.host.plan.unlocked");
    await s.page.waitForTimeout(500);
    await show();
    g = await geo();
    check(`${tag}: gesperrt mit gemerkter Ansicht: der Plan steht weiter neben dem Rahmen, ohne gestrichelte Linie`, Math.abs(g.st.r - (g.inL + KEEP * g.f.w)) < 2 && !g.dash, JSON.stringify(g));
  }
  check(`${tag}: keine Fehler in der Konsole`, !s.errors.length, s.errors.join(" | "));
  await s.ctx.close();
}
await browser.close();
done();
