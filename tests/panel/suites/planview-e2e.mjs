// 1.116.0 (Wünsche des Nutzers 2026-12-02): Plan-Ansicht mit Schloss (Zoom und Verschieben, je Gerät gemerkt), Mini-Fenster je Sensor (nur per
// Klick), Raumname ohne Ausweichen; Editor am Handy: Fläche mit Zoom, Wischen scrollt die Seite, Fusszeile in einer Zeile ohne Spalt.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
const MARK = '.ag-pl-card [data-pv="mark"][data-entity="binary_sensor.bewegung_wohnzimmer"]';

for (const mobile of [false, true]) {
  for (const lang of ["de", "en"]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const s = await open(browser, mobile ? { mobile: true, lang, query: "&plan=sample" } : { lang, query: "&plan=sample", size: { width: 1400, height: 950 } });
    // Lage von Raum und Sensor im Verhältnis zum Planbild: sie darf sich durch Zoom und Verschieben nie ändern (höchstens Rundung auf Bildpunkte)
    const same = (a, b) => { const x = JSON.parse(a), y = JSON.parse(b); return [...x.room, ...x.mark].every((v, i) => Math.abs(v - [...y.room, ...y.mark][i]) <= 0.002); };
    const relIn = (sel) => s.ev(`const SEL=${JSON.stringify(sel)}; const st=r.querySelector(SEL+' .ag-pl-img').getBoundingClientRect(); const rel=(e)=>{const b=e.getBoundingClientRect(); return [(b.left-st.left)/st.width,(b.top-st.top)/st.height,b.width/st.width,b.height/st.height].map((v)=>Math.round(v*2000)/2000)}; const root=r.querySelector(SEL); return JSON.stringify({room:rel(root.querySelector('.ag-pl-room')), mark:(()=>{const b=root.querySelector('.ag-pl-mk').getBoundingClientRect(); return [Math.round(((b.left+b.width/2-st.left)/st.width)*2000)/2000, Math.round(((b.top+b.height/2-st.top)/st.height)*2000)/2000]})()})`);
    const rect = (sel) => s.ev(`const e=r.querySelector(${JSON.stringify(sel)}); if(!e) return null; const b=e.getBoundingClientRect(); return {x:b.left,y:b.top,w:b.width,h:b.height,r:b.right,b:b.bottom}`);
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-stage .ag-pl-img')");

    // ----- Mini-Fenster je Sensor -----
    check(`${tag}: ohne Klick ist kein Mini-Fenster da (nie beim Überfahren)`, await s.ev("return !r.querySelector('.ag-pl-tip')"));
    if (!mobile) {
      await s.page.hover("iframe"); // Maus über dem Panel
      await s.ev(`r.querySelector(${JSON.stringify(MARK)}).dispatchEvent(new PointerEvent('pointerover',{bubbles:true})); r.querySelector(${JSON.stringify(MARK)}).dispatchEvent(new MouseEvent('mouseover',{bubbles:true})); return 1`);
      await s.page.waitForTimeout(200);
      check(`${tag}: Überfahren mit der Maus öffnet nichts`, await s.ev("return !r.querySelector('.ag-pl-tip')"));
    }
    await s.tap(MARK);
    await s.waitFor("return !!r.querySelector('.ag-pl-tip')");
    check(`${tag}: Klick auf einen Sensor öffnet das Mini-Fenster mit Namen, Zustand und "Öffnen", nicht die Sensoransicht`, await s.ev("const t=r.querySelector('.ag-pl-tip'); return t.querySelector('b').textContent.includes('Wohnzimmer') && t.querySelectorAll('.ag-pl-tipline').length >= 2 && !!t.querySelector('[data-act=more][data-entity=\"binary_sensor.bewegung_wohnzimmer\"]') && !r.querySelector('#ag-sensor[open], dialog.ag-sv[open]')"));
    check(`${tag}: Empfang steht da (der Sensor hat einen Wert), keine Grafik`, await s.ev("const t=r.querySelector('.ag-pl-tip'); return /dBm|LQI|%/.test(t.textContent) && !t.querySelector('svg.ag-sv-chart, canvas')"));
    const tip = await rect(".ag-pl-tip");
    const card = await rect(".ag-pl-card");
    check(`${tag}: das Mini-Fenster liegt ganz in der Karte und ist lesbar breit`, tip.x >= card.x - 1 && tip.r <= card.r + 1 && tip.w >= 180, JSON.stringify({ tip, card }));
    await s.tap('.ag-pl-tip [data-pv="tip-close"]');
    check(`${tag}: das X schliesst das Mini-Fenster`, await s.waitFor("return !r.querySelector('.ag-pl-tip')"));
    // 1.122.0 (Wunsch des Nutzers 2026-12-03): das Mini-Fenster nennt den Anzeigenamen des Plans, den Namen des Sensors klein darunter
    const tipE = await s.ev("const m=r.host.plan.current().marks[0]; m.name='Kurzname'; r.host._renderList(); return m.e");
    await s.ev(`r.querySelector('.ag-pl-card [data-pv=mark][data-entity="${tipE}"]').click(); return 1`);
    check(`${tag}: Mini-Fenster: nur der Anzeigename als Titel, kein Name des Sensors darunter (1.136.0)`, await s.waitFor(`const t=r.querySelector('.ag-pl-tip'); return !!t && t.querySelector('.ag-pl-tipname b').textContent === 'Kurzname' && !t.querySelector('.ag-pl-tipname small')`));
    await s.ev("delete r.host.plan.current().marks[0].name; r.host.plan.tip = null; r.host._renderList(); return 1");
    await s.waitFor("return !r.querySelector('.ag-pl-tip')");
    await s.tap(MARK);
    await s.waitFor("return !!r.querySelector('.ag-pl-tip')");
    await s.tap(".ag-pl-tip [data-pv-tipopen]");
    check(`${tag}: "Öffnen" führt zur Sensoransicht`, await s.waitFor("return !!r.querySelector('dialog[open]')"));
    await s.ev("r.querySelector('dialog[open]').close(); return 1");
    // Ein Sensor ohne Batterie zeigt keine Batteriezeile; einer mit Batterie zeigt sie
    const out = {};
    for (const e of await s.ev("return [...r.querySelectorAll('.ag-pl-card [data-pv=mark]')].map((b) => b.dataset.entity)")) {
      await s.ev(`r.querySelector('.ag-pl-card [data-pv=mark][data-entity="${e}"]').click(); return 1`);
      await s.waitFor(`return r.querySelector('.ag-pl-card [data-pv=mark][data-entity="${e}"]')?.getAttribute('aria-expanded') === 'true' && !!r.querySelector('.ag-pl-tip')`);
      out[e] = await s.ev("return [...r.querySelectorAll('.ag-pl-tip .ag-pl-tipline > span:first-child')].map((x) => x.textContent).join('|')");
      await s.ev("r.querySelector('.ag-pl-tip [data-pv=tip-close]').click(); return 1");
      await s.waitFor("return !r.querySelector('.ag-pl-tip')");
    }
    const lines = JSON.stringify(out);
    const counts = Object.values(out).map((x) => x.split("|").length);
    check(`${tag}: Batterie und Empfang nur, wo das Gerät sie hat (die Zeilenzahl ist je Sensor verschieden)`, new Set(counts).size > 1 && Math.min(...counts) >= 2, lines);

    // ----- Schloss: Zoom und Verschieben nur entsperrt, je Gerät gemerkt -----
    const st0 = await rect(".ag-pl-card .ag-pl-view > .ag-pl-stage");
    const fr = await rect(".ag-pl-card [data-pv-view]");
    check(`${tag}: gesperrt: die Fläche füllt den Rahmen genau (ganzer Plan), keine Zoomknöpfe`, Math.abs(st0.w - fr.w) < 1 && Math.abs(st0.x - fr.x) < 1 && await s.ev("return !r.querySelector('.ag-pl-card [data-pv-zoom]')"), JSON.stringify({ st0, fr }));
    const o = await s.page.evaluate(() => { const b = document.getElementById("panel-frame").getBoundingClientRect(); return { x: b.left, y: b.top }; });
    if (!mobile) {
      await s.page.mouse.move(o.x + fr.x + fr.w / 2, o.y + fr.y + fr.h / 2);
      await s.page.mouse.wheel(0, -200);
      await s.page.waitForTimeout(200);
      const st = await rect(".ag-pl-card .ag-pl-view > .ag-pl-stage");
      check(`${tag}: gesperrt: das Mausrad zoomt den Plan nie`, Math.abs(st.w - st0.w) < 1 || Math.abs(st.w / (await rect(".ag-pl-card [data-pv-view]")).w - 1) < 0.01, `${st.w}`);
      await s.ev("r.querySelector('.ag-pl-card').scrollIntoView({block:'start'}); return 1");
    }
    const relView0 = await relIn(".ag-pl-card");
    await s.tap('.ag-pl-card [data-pv="lock"]');
    check(`${tag}: entsperrt: Hinweis, Zoomknöpfe und gedrückter Schloss-Knopf`, await s.ev("return !!r.querySelector('.ag-pl-card [data-pv-zoom]') && r.querySelector('.ag-pl-card [data-pv=lock]').getAttribute('aria-pressed') === 'true' && !!r.querySelector('.ag-pl-card .ag-pl-view.free')"));
    // 1.121.0 (Wunsch des Nutzers 2026-12-03): auch bei offenem Schloss öffnet ein Tipp auf einen Sensor das Mini-Fenster
    await s.tap('.ag-pl-card [data-pv="mark"]');
    check(`${tag}: entsperrt: ein Tipp auf einen Sensor öffnet das Mini-Fenster`, await s.waitFor("return !!r.querySelector('.ag-pl-tip')"));
    await s.page.waitForTimeout(450);
    check(`${tag}: entsperrt: das Mini-Fenster bleibt offen (der Klick danach schliesst es nicht wieder)`, await s.ev("return !!r.querySelector('.ag-pl-tip')"));
    await s.ev("r.querySelector('.ag-pl-tip [data-pv=tip-close]').click(); return 1");
    await s.waitFor("return !r.querySelector('.ag-pl-tip')");
    // Die Maus vom Sensor weg: seit 1.138.0 wird er darunter leicht grösser, gemessen wird hier nur der Zoom
    const away = async () => { if (!mobile) { await s.page.mouse.move(2, 2); await s.page.waitForTimeout(300); } };
    await away();
    const mk0 = await rect(".ag-pl-card .ag-pl-stage .ag-pl-mk");
    await s.tap('.ag-pl-card [data-pv="zoom-in"]');
    await s.tap('.ag-pl-card [data-pv="zoom-in"]');
    // Seit 1.129.0 (Meldung des Nutzers 2026-12-03): beim Hineinzoomen wachsen die Sensoren gedämpft mit, weniger stark als der Plan
    await away();
    const mk1 = await rect(".ag-pl-card .ag-pl-stage .ag-pl-mk");
    check(`${tag}: hineingezoomt (156 %): die Sensoren wachsen mit, aber weniger als der Plan`, mk1.w / mk0.w > 1.15 && mk1.w / mk0.w < 1.45 && Math.abs(mk1.w / mk0.w - mk1.h / mk0.h) < 0.02, `${mk0.w} -> ${mk1.w}`);
    const fr1 = await rect(".ag-pl-card [data-pv-view]");
    const st1 = await rect(".ag-pl-card .ag-pl-view > .ag-pl-stage");
    check(`${tag}: "+" vergrössert die Fläche im Rahmen (156 %), der Rahmen bleibt gleich gross`, Math.abs(st1.w / fr1.w - 1.5625) < 0.01 && Math.abs(fr1.w - fr.w) < 2, `${st1.w / fr1.w}`);
    check(`${tag}: Ansicht gezoomt: Räume, Bild und Sensoren bleiben zueinander genau, wo sie waren (nichts verschiebt sich gegen das Bild)`, same(await relIn(".ag-pl-card"), relView0), `${relView0} / ${await relIn(".ag-pl-card")}`);
    check(`${tag}: der Rahmen bleibt immer ganz gefüllt (kein leerer Rand)`, st1.x <= fr1.x + 1 && st1.r >= fr1.r - 1 && st1.y <= fr1.y + 1 && st1.b >= fr1.b - 1, JSON.stringify({ st1, fr1 }));
    // Ziehen verschiebt
    const o2 = await s.page.evaluate(() => { const b = document.getElementById("panel-frame").getBoundingClientRect(); return { x: b.left, y: b.top }; });
    if (!mobile) {
      await s.page.mouse.move(o2.x + fr1.x + fr1.w / 2, o2.y + fr1.y + fr1.h / 2);
      await s.page.mouse.down();
      await s.page.mouse.move(o2.x + fr1.x + fr1.w / 2 + 50, o2.y + fr1.y + fr1.h / 2 + 30, { steps: 5 });
      await s.page.mouse.up();
      const st2 = await rect(".ag-pl-card .ag-pl-view > .ag-pl-stage");
      check(`${tag}: Ziehen verschiebt den Ausschnitt (50 und 30 Pixel)`, Math.abs(st2.x - st1.x - 50) < 3 && Math.abs(st2.y - st1.y - 30) < 3, JSON.stringify({ dx: st2.x - st1.x, dy: st2.y - st1.y }));
      check(`${tag}: nach dem Ziehen öffnet sich kein Mini-Fenster und kein Raum`, await s.ev("return !r.querySelector('.ag-pl-tip') && !r.querySelector('.ag-pl-room.pick')"));
      await s.page.mouse.move(o2.x + fr1.x + fr1.w / 2, o2.y + fr1.y + fr1.h / 2);
      await s.page.mouse.wheel(0, -200);
      await s.page.waitForTimeout(200);
      const st3 = await rect(".ag-pl-card .ag-pl-view > .ag-pl-stage");
      check(`${tag}: entsperrt: das Mausrad zoomt`, st3.w > st2.w * 1.1, `${st3.w} / ${st2.w}`);
    }
    // Seit 1.117.0: das Schloss allein merkt nichts, nur "Ansicht fixieren"
    check(`${tag}: entsperrt und verändert: die Diskette ist da und frei, gemerkt ist noch nichts`, await s.ev("const b=r.querySelector('.ag-pl-card [data-pv=view-keep]'); return !!b && !b.disabled && !localStorage.getItem('alarmageddon.planview')"));
    // Seit 1.172.0: wählbar trägt die Kachel die Akzentfarbe, gesperrt ist sie grau (wie jeder gesperrte .ag-toolbtn)
    const tint = () => s.ev("const k=r.querySelector('.ag-pl-card [data-pv=view-keep] > svg'); return [getComputedStyle(k).backgroundColor, getComputedStyle(k).color].join()");
    const tintOn = await tint();
    await s.tap('.ag-pl-card [data-pv="lock"]');
    check(`${tag}: Schloss ohne Speichern geschlossen: der ganze Plan ist wieder da, nichts ist gemerkt`, await s.ev("const st=r.querySelector('.ag-pl-card .ag-pl-view > .ag-pl-stage').getBoundingClientRect(); const f=r.querySelector('.ag-pl-card [data-pv-view]').getBoundingClientRect(); return Math.abs(st.width / f.width - 1) < 0.01 && !localStorage.getItem('alarmageddon.planview') && !r.querySelector('.ag-pl-card [data-pv=view-keep]')"));
    await s.tap('.ag-pl-card [data-pv="lock"]');
    check(`${tag}: frisch entsperrt, nichts verändert: die Diskette ist gesperrt`, await s.ev("return r.querySelector('.ag-pl-card [data-pv=view-keep]').disabled"));
    const tintOff = await tint();
    check(`${tag}: gesperrt sieht die Kachel anders aus als wählbar`, tintOff !== tintOn, `${tintOn} / ${tintOff}`);
    // 1.139.0 (Wunsch des Nutzers 2026-12-04): kein Info-Knopf und kein "Fixieren" mehr, nur ein Knopf zum Merken direkt rechts neben den
    // Stockwerken, weit weg vom Schloss; überall gleich (Computer, Tablet, Handy). Seit 1.172.0 (Mockup diskette-auge-v1, Variante E, Entscheid des
    // Nutzers 2026-12-07) eckig mit Kachel wie "Ansicht": Ecken 12 px, Symbol Auge mit Diskette in der Kachel, ohne Text
    const row = await s.ev(`const h=r.querySelector('.ag-pl-card .ag-pl-head'); const k=h.querySelector('[data-pv=view-keep]'); const strip=h.querySelector('.ag-pl-strip'); const lock=h.querySelector('[data-pv=lock]');
      const kb=k.getBoundingClientRect(), sb=strip.getBoundingClientRect(), lb=lock.getBoundingClientRect();
      return { inFloors: !!k.closest('.ag-pl-floors'), tile: k.classList.contains('ag-toolbtn') && Math.abs(kb.width - kb.height) < 1.5 && parseFloat(getComputedStyle(k).borderTopLeftRadius) === 12, tint: getComputedStyle(k.querySelector(':scope > svg')).backgroundColor, disk: !!k.querySelector(':scope > svg mask#ag-vs') && !k.textContent.trim(),
        nextToFloors: Math.abs(kb.left - sb.right) < 16 && Math.abs((kb.top + kb.height / 2) - (sb.top + sb.height / 2)) < 3, farFromLock: lb.top >= kb.bottom + 8 ? 999 : lb.left - kb.right, info: !!h.querySelector('[data-pv=lock-info]'), hint: !!r.querySelector('.ag-pl-card [data-pv-lockhint]'),
        btns: [...h.querySelectorAll('.ag-pl-headbtns > *')].map((x) => x.dataset.pv).join(), label: k.getAttribute('aria-label'), size: [kb.width, kb.height, lb.width, lb.height].map(Math.round).join() }`);
    // 1.156.2 (Wunsch des Nutzers 2026-12-05): der Knopf ist so gross wie das Schloss (44 px)
    check(`${tag}: der Knopf "Ansicht speichern" ist gleich gross wie das Schloss (44 px)`, row.size === "44,44,44,44", row.size);
    check(`${tag}: entsperrt: nur der eckige Knopf mit Kachel (Auge mit Diskette) direkt neben den Stockwerken, ohne Text, kein Info-Knopf, oben rechts nur das Schloss (seit 1.168.0)`, row.inFloors && row.tile && row.disk && row.nextToFloors && !row.info && !row.hint && row.btns === "lock" && row.label === (lang === "de" ? "Ansicht auf diesem Gerät speichern" : "Save this view on this device"), JSON.stringify(row));
    // Seit 1.168.0 steht oben rechts nur noch das Schloss: bei drei Stockwerken passt am Handy alles in eine Zeile; es gilt derselbe Abstand wie bei zwei (30 px)
    check(`${tag}: die Diskette hat deutlich Abstand zum Schloss (gleiche Zeile mindestens 30 px, sonst eine eigene Zeile darunter)`, row.farFromLock >= 30, String(row.farFromLock));
    // 1.168.0 (Mockup plan-bearbeiten-knopf-v1, Entscheid des Nutzers 2026-12-07: A am Computer, B am Handy): "Plan bearbeiten" unten rechts in der Karte,
    // eckig mit Text; am Computer in der Zeile der Legende, am Handy darunter in einer eigenen Zeile mit Trennlinie (seit 1.183.0 halb so breit, rechtsbündig)
    const editFoot = await s.ev(`const c=r.querySelector('.ag-pl-card'); const b=c.querySelector('.ag-pl-cardfoot [data-pv=edit]'); const l=c.querySelector('.ag-pl-cardfoot .ag-pl-legend'); if (!b || !l) return null;
      const bb=b.getBoundingClientRect(), lb=l.getBoundingClientRect(), cb=c.getBoundingClientRect(), row=c.querySelector('.ag-pl-editrow');
      return { tool: b.classList.contains('ag-toolbtn'), radius: parseFloat(getComputedStyle(b).borderRadius), text: b.textContent.trim(), fits: b.scrollWidth <= b.clientWidth + 1, h: Math.round(bb.height),
        sameRow: bb.top < lb.bottom && bb.bottom > lb.top, rightOfLegend: bb.left >= lb.right - 1, below: bb.top >= lb.bottom, rightGap: Math.round(cb.right - bb.right), wide: bb.width / (cb.width - 2 * (bb.left - cb.left)),
        half: Math.round(bb.width / row.getBoundingClientRect().width * 1000) / 1000, flushRight: Math.abs(row.getBoundingClientRect().right - bb.right) < 1, line: getComputedStyle(row).borderTopStyle, last: c.lastElementChild === c.querySelector('.ag-pl-cardfoot'), flush: Math.abs(lb.left - c.querySelector('.ag-pl-head').getBoundingClientRect().left) < 2 }`);
    check(`${tag}: "Plan bearbeiten" steht in der Fusszeile der Karte, eckig, mit Text, ganz lesbar; die Legende beginnt bündig mit dem Kopf der Karte`, editFoot && editFoot.tool && editFoot.radius === 12 && editFoot.flush && editFoot.text === (lang === "de" ? "Plan bearbeiten" : "Edit plan") && editFoot.fits && editFoot.last, JSON.stringify(editFoot));
    // Seit 1.183.0 (Wunsch des Nutzers 2026-12-08: "den Button nur bis zur Mitte, rechtsbündig") halb so breit wie die Zeile, rechts
    if (mobile) check(`${tag}: am Handy eine eigene Zeile unter der Legende mit Trennlinie, der Knopf halb so breit, rechtsbündig, mindestens 44 px hoch`, editFoot && editFoot.below && editFoot.line === "solid" && Math.abs(editFoot.half - 0.5) < 0.01 && editFoot.flushRight && editFoot.h >= 44, JSON.stringify(editFoot));
    else check(`${tag}: am Computer Legende links, der Knopf rechts in derselben Zeile`, editFoot && editFoot.sameRow && editFoot.rightOfLegend && editFoot.line === "none" && editFoot.rightGap < 40, JSON.stringify(editFoot));
    if (mobile) {
      // Zwei Stockwerke wie beim Nutzer: alles auf einer Zeile, und die Diskette steht trotzdem weit weg vom Schloss
      await s.sim("const f=window.__planGet().floors; window.__setPlans(f.slice(0, 2)); return 1");
      await s.ev("r.host._fetch(); return 1");
      await s.waitFor("return r.querySelectorAll('.ag-pl-card [data-pv=floor]').length === 2");
      const two = await s.ev("const h=r.querySelector('.ag-pl-card .ag-pl-head'); const k=h.querySelector('[data-pv=view-keep]').getBoundingClientRect(); const l=h.querySelector('[data-pv=lock]').getBoundingClientRect(); return { same: Math.abs(k.top - l.top) < 4, gap: l.left - k.right }");
      check(`${tag}: zwei Stockwerke: Diskette und Schloss auf einer Zeile, mit mindestens 30 px Abstand`, two.same && two.gap >= 30, JSON.stringify(two));
      // 1.155.0 (Wunsch des Nutzers 2026-12-05): das Schloss wie jeder runde Knopf 44 px; seit 1.168.0 steht es allein oben rechts
      const lockSize = await s.ev("const b=r.querySelector('.ag-pl-card .ag-pl-head [data-pv=lock]').getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)].join()");
      check(`${tag}: das Schloss ist 44 px gross und steht allein oben rechts`, lockSize === "44,44" && !(await s.ev("return !!r.querySelector('.ag-pl-card .ag-pl-head [data-pv=edit]')")), lockSize);
      await s.sim("window.__setPlans(window.__sampleFloors()); return 1");
      await s.ev("r.host._fetch(); return 1");
      await s.waitFor("return r.querySelectorAll('.ag-pl-card [data-pv=floor]').length === 3");
    }
    // Schloss-Animation (1.135.0, Variante A): Bügel und Körper als eigene Teile, nach dem Tipp läuft die Animation
    check(`${tag}: das Schloss hat einen eigenen Bügel und ist offen gedreht`, await s.ev("const b=r.querySelector('.ag-pl-card [data-pv=lock]'); const sh=b.querySelector('.ag-lk-sh'); return !!sh && !!b.querySelector('.ag-lk-bd') && b.classList.contains('on') && getComputedStyle(sh).transform !== 'none'"));
    await s.tap('.ag-pl-card [data-pv="zoom-in"]');
    await s.tap('.ag-pl-card [data-pv="zoom-in"]');
    await s.tap('.ag-pl-card [data-pv="view-keep"]');
    const saved = await s.ev("return localStorage.getItem('alarmageddon.planview')");
    const st4 = await rect(".ag-pl-card .ag-pl-view > .ag-pl-stage");
    const fr4 = await rect(".ag-pl-card [data-pv-view]");
    check(`${tag}: "Ansicht fixieren": das Schloss schliesst, der Ausschnitt bleibt genau so stehen und ist im Browser gemerkt`, st4.w / fr4.w > 1.5 && saved && Object.values(JSON.parse(saved))[0].z > 1.5 && await s.ev("return !r.querySelector('.ag-pl-card [data-pv-zoom]')"), saved);
    check(`${tag}: der Server bekommt davon nichts (kein Speichern des Plans, keine Lage des Bildes)`, await s.ev("return !window.parent.__planSaves && window.parent.__planPayload().systems.e_haus.floors.every((f) => !f.tf)"));
    // Bleibt über ein Neuzeichnen und je Stockwerk
    await s.tap('.ag-pl-card [data-pv="floor"]:first-child');
    const other = await s.ev("const st=r.querySelector('.ag-pl-card .ag-pl-view > .ag-pl-stage').getBoundingClientRect(); const f=r.querySelector('.ag-pl-card [data-pv-view]').getBoundingClientRect(); return st.width / f.width");
    check(`${tag}: ein anderes Stockwerk hat seinen eigenen Ausschnitt (hier der ganze Plan)`, Math.abs(other - 1) < 0.01, `${other}`);
    await s.tap('.ag-pl-card [data-pv="floor"]:nth-child(2)');
    const back = await s.ev("const st=r.querySelector('.ag-pl-card .ag-pl-view > .ag-pl-stage').getBoundingClientRect(); const f=r.querySelector('.ag-pl-card [data-pv-view]').getBoundingClientRect(); return st.width / f.width");
    check(`${tag}: zurück auf dem Stockwerk gilt wieder der gemerkte Ausschnitt`, back > 1.5, `${back}`);
    // "Ganzen Plan einpassen" löscht den Ausschnitt
    await s.tap('.ag-pl-card [data-pv="lock"]');
    await s.tap('.ag-pl-card [data-pv="zoom-fit"]');
    await s.tap('.ag-pl-card [data-pv="view-keep"]');
    check(`${tag}: "Ganzen Plan einpassen" stellt den ganzen Plan wieder her`, await s.ev("const st=r.querySelector('.ag-pl-card .ag-pl-view > .ag-pl-stage').getBoundingClientRect(); const f=r.querySelector('.ag-pl-card [data-pv-view]').getBoundingClientRect(); return Math.abs(st.width / f.width - 1) < 0.01 && localStorage.getItem('alarmageddon.planview') === '{}'"));

    // ----- Raumname: genau an seiner Lage, kein Ausweichen vor Sensoren -----
    const lab = await s.ev("const l=[...r.querySelectorAll('.ag-pl-card .ag-pl-rlab')].find((x) => x.textContent === 'Flur'); return l ? { left: parseFloat(l.style.left), top: parseFloat(l.style.top) } : null");
    check(`${tag}: der Raumname "Flur" steht in der Mitte seines Raums, auch wenn dort ein Sensor liegt`, lab && Math.abs(lab.left - 17) < 3 && Math.abs(lab.top - (200 / 688) * 100) < 6, JSON.stringify(lab));

    // ----- Design wie die übrigen Einstellungen: runde Knöpfe mit Rand -----
    check(`${tag}: Schloss (und am Handy der Stift) sind runde Knöpfe mit Rand wie überall`, await s.ev("const b=r.querySelector('.ag-pl-card [data-pv=lock]'); const c=getComputedStyle(b); return b.parentElement.classList.contains('ag-wf-btns') && parseFloat(c.borderTopWidth) >= 1 && c.borderRadius.includes('50%')"));
    // ----- Editor -----
    await s.tap('[data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-stage')");
    await s.page.waitForTimeout(500);
    const relEd0 = await relIn("#ag-planedit");
    await s.tap('#ag-planedit [data-pe="zoom-in"]');
    await s.tap('#ag-planedit [data-pe="zoom-in"]');
    check(`${tag}: Editor gezoomt: Räume, Bild und Sensoren bleiben zueinander genau, wo sie waren`, same(await relIn("#ag-planedit"), relEd0), `${relEd0} / ${await relIn("#ag-planedit")}`);
    await s.tap('#ag-planedit [data-pe="zoom-fit"]');
    check(`${tag}: Editor: die Karten der Seitenleiste sind Kapitel mit Titel und Strich (wie in den Einstellungen)`, await s.ev("const d=r.getElementById('ag-planedit'); const t=[...d.querySelectorAll('.ag-pl-chap > .ag-chap-t')]; return t.length >= 1 && t.every((x) => getComputedStyle(x, '::before').width === '4px')"));
    // Schriftgrösse der Raumnamen je Stockwerk, der Raum überschreibt; Felder mit X
    await s.tap('#ag-planedit [data-pe="floors"]');
    await s.waitFor("return r.getElementById('ag-plfloors').open");
    check(`${tag}: Stockwerke: Stift, Papierkorb und Pfeile sind runde Knöpfe mit Rand`, await s.ev("const b=r.querySelector('#ag-plfloors [data-pe=floor-edit]'); return parseFloat(getComputedStyle(b).borderTopWidth) >= 1"));
    await s.tap('#ag-plfloors [data-pe="floor-edit"][data-id="fl_aaaaaaaa0002"]');
    await s.waitFor("return r.getElementById('ag-plfloor').open");
    check(`${tag}: Stockwerk-Fenster: Name und Kurzname haben ein X zum Leeren, die Schriftgrösse steht auf "Normal"`, await s.ev("const d=r.getElementById('ag-plfloor'); return d.querySelectorAll('.ag-pl-field > [data-pe=field-clear]:not([hidden])').length === 2 && d.querySelector('[data-pe=fl-size].on')?.dataset.v === 'm'"));
    await s.tap('#ag-plfloor [data-pe="field-clear"][data-for="fl-short"]');
    check(`${tag}: das X leert das Feld, behält den Fokus und verschwindet`, await s.ev("const d=r.getElementById('ag-plfloor'); const i=d.querySelector('[data-pe=fl-short]'); return i.value === '' && r.activeElement === i && d.querySelector('[data-pe=field-clear][data-for=fl-short]').hidden"));
    await s.ev("const i=r.querySelector('#ag-plfloor [data-pe=fl-short]'); i.value='EG'; i.dispatchEvent(new Event('input',{bubbles:true})); return 1");
    const fz0 = await s.ev("return parseFloat(getComputedStyle([...r.querySelectorAll('#ag-planedit .ag-pl-rlab')].find((x) => x.textContent === 'Küche')).fontSize)");
    await s.tap('#ag-plfloor [data-pe="fl-size"][data-v="l"]');
    await s.tap('#ag-plfloor [data-pe="floor-ok"]');
    await s.waitFor("return !r.getElementById('ag-plfloor').open");
    await s.ev("r.querySelector('#ag-plfloors [data-pe=floors-close]').click(); return 1");
    await s.waitFor("return !r.getElementById('ag-plfloors').open");
    const fz1 = await s.ev("const f=r.host.planEdit.floor(); const l=[...r.querySelectorAll('#ag-planedit .ag-pl-rlab')]; return { all: l.every((x) => x.classList.contains('z-l')), px: parseFloat(getComputedStyle(l.find((x) => x.textContent === 'Küche')).fontSize), size: f.size, rooms: f.rooms.some((x) => 'size' in x) }");
    check(`${tag}: Schriftgrösse des Stockwerks "Gross": alle Raumnamen sind grösser, die Räume selbst tragen keinen eigenen Wert`, fz1.all && fz1.px > fz0 * 1.15 && fz1.size === "l" && !fz1.rooms, JSON.stringify({ fz0, fz1 }));
    await s.ev("r.host.planEdit.openRoomForm('rm_aaaaaaaa0022'); return 1");
    await s.waitFor("return r.getElementById('ag-plroom').open");
    check(`${tag}: Fenster der Zone: der Name hat ein X`, await s.ev("const d=r.getElementById('ag-plroom'); return !!d.querySelector('.ag-pl-field > [data-pe=field-clear][data-for=rm-name]:not([hidden])')"));
    await s.ev("r.querySelector('#ag-plroom [data-pe=room-cancel]').click(); return 1");
    await s.waitFor("return !r.getElementById('ag-plroom').open");
    // Seit 1.119.0 steht die Schriftgrösse in der Seitenleiste der gewählten Form
    await s.ev("const e=r.host.planEdit; e.sel={kind:'room',id:'rm_aaaaaaaa0022',corner:null}; e.render(); return 1");
    check(`${tag}: gewählte Form: "Standard" ist gewählt (sie folgt dem Stockwerk), fünf Stufen`, await s.waitFor("const d=r.querySelector('#ag-planedit [data-pe-part=sellabel]'); return !!d && d.querySelector('[data-pe=rm-label-size].on')?.dataset.v === '' && d.querySelectorAll('[data-pe=rm-label-size]').length === 5"));
    await s.tap('#ag-planedit [data-pe-part=sellabel] [data-pe="rm-label-size"][data-v="s"]');
    await s.ev("const e=r.host.planEdit; e.sel=null; e.render(); return 1");
    check(`${tag}: der eigene Wert des Raums ("Klein") überschreibt die Schriftgrösse des Stockwerks, die anderen Räume bleiben gross`, await s.ev("const l=[...r.querySelectorAll('#ag-planedit .ag-pl-rlab')]; const k=l.find((x) => x.textContent === 'Küche'); return k.classList.contains('z-s') && !k.classList.contains('z-l') && l.filter((x) => x !== k).every((x) => x.classList.contains('z-l'))"));
    // 1.118.0 (Wunsch des Nutzers 2026-12-02): Schriftgrösse des Stockwerks für alle Räume übernehmen
    await s.ev("r.host.planEdit.openFloorForm('fl_aaaaaaaa0002'); return 1");
    await s.waitFor("return r.getElementById('ag-plfloor').open");
    // Seit 1.119.0 (Meldung des Nutzers 2026-12-03) erscheint der Schalter auch ohne Verstellen, sobald eine Form eine abweichende eigene Grösse hat
    check(`${tag}: Stockwerk-Fenster: eine Form hat eine eigene Grösse: der Schalter steht schon da, aus`, await s.ev("return r.querySelector('#ag-plfloor [data-pe=fl-size-all]')?.getAttribute('aria-checked') === 'false'"));
    // Seit 1.120.0 zählt jede eigene Grösse, auch eine gleiche (sie folgte späteren Änderungen sonst nicht)
    await s.tap('#ag-plfloor [data-pe="fl-size"][data-v="s"]');
    check(`${tag}: Stockwerk auf dieselbe Grösse wie die Form gestellt: der Schalter bleibt (die Form hat weiter eine eigene Grösse)`, await s.ev("return !!r.querySelector('#ag-plfloor [data-pe=fl-size-all]')"));
    await s.tap('#ag-plfloor [data-pe="fl-size"][data-v="xl"]');
    const all = await s.ev("const b=r.querySelector('#ag-plfloor [data-pe=fl-size-all]'); if (!b) return null; const row=b.closest('.ag-orow'); const x=b.getBoundingClientRect(); const tx=row.querySelector('.ag-otx').getBoundingClientRect(); return { on: b.getAttribute('aria-checked'), left: x.right <= tx.left + 1, text: row.textContent }");
    check(`${tag}: Schriftgrösse verstellt und ein Raum hat eine eigene: der Schalter erscheint, aus, links vom Text, und nennt die Zahl der Räume`, all && all.on === "false" && all.left && /1 /.test(all.text), JSON.stringify(all));
    await s.tap('#ag-plfloor [data-pe="fl-size-all"]');
    check(`${tag}: der Schalter lässt sich einschalten`, await s.ev("return r.querySelector('#ag-plfloor [data-pe=fl-size-all]').getAttribute('aria-checked') === 'true'"));
    await s.tap('#ag-plfloor [data-pe="fl-size-all"]');
    check(`${tag}: und wieder ausschalten`, await s.ev("return r.querySelector('#ag-plfloor [data-pe=fl-size-all]').getAttribute('aria-checked') === 'false'"));
    await s.tap('#ag-plfloor [data-pe="fl-size"][data-v="xl"]');
    await s.tap('#ag-plfloor [data-pe="floor-ok"]');
    await s.waitFor("return !r.getElementById('ag-plfloor').open");
    check(`${tag}: ohne den Schalter behält der Raum seine eigene Grösse`, await s.ev("const f=r.host.planEdit.floor(); return f.size === 'xl' && f.rooms.find((x) => x.id === 'rm_aaaaaaaa0022').size === 's'"));
    await s.ev("r.querySelector('#ag-planedit [data-pe=undo]').click(); return 1");
    await s.ev("r.host.planEdit.openFloorForm('fl_aaaaaaaa0002'); return 1");
    await s.waitFor("return r.getElementById('ag-plfloor').open");
    await s.tap('#ag-plfloor [data-pe="fl-size"][data-v="xl"]');
    await s.tap('#ag-plfloor [data-pe="fl-size-all"]');
    await s.tap('#ag-plfloor [data-pe="floor-ok"]');
    await s.waitFor("return !r.getElementById('ag-plfloor').open");
    check(`${tag}: mit dem Schalter folgen alle Räume dem Stockwerk ("Sehr gross"), gespeichert ist noch nichts`, await s.ev("const f=r.host.planEdit.floor(); const l=[...r.querySelectorAll('#ag-planedit .ag-pl-rlab')]; return f.size === 'xl' && f.rooms.every((x) => !('size' in x)) && l.every((x) => x.classList.contains('z-xl')) && !window.parent.__planSaves"));
    const undoX = "const f=r.querySelector('#ag-planedit .ag-pl-foot'); return ['undo','redo'].map((k)=>Math.round(f.querySelector(`[data-pe=${k}]`).getBoundingClientRect().left)).join()";
    const xDirty = await s.ev(undoX);
    await s.ev("r.querySelector('#ag-planedit [data-pe=undo]').click(); return 1");
    check(`${tag}: "Rückgängig" stellt die eigene Grösse des Raums wieder her (ein Schritt)`, await s.ev("const f=r.host.planEdit.floor(); return f.size === 'l' && f.rooms.find((x) => x.id === 'rm_aaaaaaaa0022').size === 's'"));
    for (let i = 0; i < 2; i += 1) await s.ev("r.querySelector('#ag-planedit [data-pe=undo]').click(); return 1");
    await s.page.waitForTimeout(200);
    // 1.156.1 (Wunsch des Nutzers 2026-12-05): Rückgängig und Wiederholen springen nie, ob "Keine Änderungen" oder "1 Änderung" daneben steht
    const xClean = await s.ev(undoX);
    check(`${tag}: Editor: Rückgängig und Wiederholen stehen mit und ohne Änderungen an derselben Stelle`, xClean === xDirty && !(await s.ev("return r.querySelector('#ag-planedit .ag-pl-foot').textContent")).includes("88"), `${xDirty} / ${xClean}`);
    const dlg = await rect("#ag-planedit");
    const foot = await rect("#ag-planedit > .ag-pl-foot");
    const vh = await s.ev("return innerHeight");
    check(`${tag}: Editor: die Fusszeile ist ein eigenes Kind des Fensters und schliesst unten bündig ab (kein Spalt)`, foot && Math.abs(foot.b - dlg.b) < 1.5, JSON.stringify({ foot, dlg }));
    if (mobile) {
      check(`${tag}: Editor: das Fenster füllt den Bildschirm bis ganz unten (kein Streifen mit dem Hintergrund)`, Math.abs(dlg.b - vh) < 1.5 && dlg.y <= 1, JSON.stringify({ dlg, vh }));
      const btn = await rect("#ag-planedit .ag-pl-foot [data-pe=save]");
      const cnt = await rect("#ag-planedit .ag-pl-foot .ag-pl-cnt");
      // Seit 1.154.0 (Wunsch des Nutzers 2026-12-05): Zähler, Rückgängig und Wiederholen oben, Abbrechen und Speichern gleich breit darunter
      check(`${tag}: Editor: Zähler ganz sichtbar über den Knöpfen, die Fusszeile höchstens 110 Pixel hoch`, cnt.y + cnt.h <= btn.y + 1 && cnt.w > 40 && foot.h <= 110, JSON.stringify({ foot, btn, cnt }));
      check(`${tag}: Editor: Fläche mit Zoomknöpfen (−, +, einpassen) auch auf dem Handy`, await s.ev("const d=r.getElementById('ag-planedit'); return !!d.querySelector('[data-pe-vp]') && ['zoom-in','zoom-out','zoom-fit'].every((k) => d.querySelector(`[data-pe=${k}]`))"));
      const vp = await rect("#ag-planedit [data-pe-vp]");
      const st = await rect("#ag-planedit .ag-pl-stage");
      check(`${tag}: Editor: bei 100 % passt der ganze Plan in die Fläche und nutzt die Breite`, st.x >= vp.x - 1 && st.r <= vp.r + 1 && st.b <= vp.b + 1 && st.w > vp.w - 12, JSON.stringify({ vp, st }));
      check(`${tag}: Editor: Werkzeug "Verschieben" ohne Zoom: ein Wischen auf dem Plan scrollt die Seite (touch-action pan-y), Sensoren bleiben ziehbar`, await s.ev("const d=r.getElementById('ag-planedit'); const vp=d.querySelector('[data-pe-vp]'); return vp.classList.contains('scrolly') && getComputedStyle(vp).touchAction === 'pan-y' && getComputedStyle(d.querySelector('.ag-pl-stage')).touchAction === 'pan-y' && getComputedStyle(d.querySelector('[data-pe-mark]')).touchAction === 'none'"));
      await s.tap('#ag-planedit [data-pe="zoom-in"]');
      check(`${tag}: Editor: gezoomt hält die Fläche das Wischen selbst (verschiebt den Plan)`, await s.ev("const vp=r.querySelector('#ag-planedit [data-pe-vp]'); return !vp.classList.contains('scrolly') && getComputedStyle(vp).touchAction === 'none'"));
      const z = await rect("#ag-planedit .ag-pl-stage");
      check(`${tag}: Editor: "+" vergrössert den Plan`, z.w > st.w * 1.08, `${z.w} / ${st.w}`);
      await s.tap('#ag-planedit [data-pe="zoom-fit"]');
      await s.tap('#ag-planedit [data-pe="tool"][data-tool="draw"]');
      check(`${tag}: Editor: beim Zeichnen (Rechteck) bleibt die Fläche fest`, await s.ev("const vp=r.querySelector('#ag-planedit [data-pe-vp]'); return !vp.classList.contains('scrolly') && getComputedStyle(r.querySelector('#ag-planedit .ag-pl-stage')).touchAction === 'none'"));
      await s.tap('#ag-planedit [data-pe="tool"][data-tool="select"]');
      // Raum-Fenster am Handy (Meldung des Nutzers 2026-12-02): volle Breite, Abstand zwischen Suche, Pillen und Liste, Lage und Grösse je in einer Zeile
      await s.ev("const b=r.querySelector('#ag-planedit [data-pe=room-edit]'); b.scrollIntoView({block:'center'}); b.click(); return 1");
      await s.waitFor("return r.getElementById('ag-plroom').open");
      await s.page.waitForTimeout(300);
      const rw = await rect("#ag-plroom");
      check(`${tag}: Raum-Fenster: füllt am Handy die ganze Breite`, Math.abs(rw.w - (await s.ev("return innerWidth"))) < 1.5, JSON.stringify(rw));
      const srch = await rect("#ag-plroom .ag-search, #ag-plroom [data-pe=rm-search]");
      const chips = await rect("#ag-plroom .ag-pl-roomchips");
      const list = await rect("#ag-plroom .ag-pl-sensorpick");
      check(`${tag}: Raum-Fenster: die Pillen berühren das Suchfeld nicht (mindestens 8 Pixel Abstand), die Liste nicht die Pillen`, chips.y - srch.b >= 6 && list.y - chips.b >= 8, JSON.stringify({ srch, chips, list }));
      check(`${tag}: Raum-Fenster: die vier Knöpfe unten stehen in zwei gleich breiten Spalten`, await s.ev("const b=[...r.querySelectorAll('#ag-plroom .ag-pl-roombtns > .ag-btn')].map((x)=>x.getBoundingClientRect()); return b.length === 4 && Math.abs(b[0].width - b[1].width) < 2 && Math.abs(b[0].top - b[1].top) < 2 && b[2].top > b[0].top + 20"));
      await s.ev("r.querySelector('#ag-plroom [data-pe=room-cancel]').click(); return 1");
      await s.waitFor("return !r.getElementById('ag-plroom').open");
      // Tippen auf einen Raum wählt ihn (beim Loslassen)
      await s.ev("const p=r.querySelector('#ag-planedit [data-pe-room=\"rm_aaaaaaaa0024\"]'); const b=p.getBoundingClientRect(); const o={bubbles:true,composed:true,pointerId:7,pointerType:'touch',clientX:b.left+b.width/2,clientY:b.top+b.height*0.8,button:0}; p.dispatchEvent(new PointerEvent('pointerdown',o)); return 1");
      check(`${tag}: Editor: beim Aufsetzen des Fingers ist der Raum noch nicht gewählt (ein Wischen wählt nichts)`, await s.ev("return !r.querySelector('#ag-planedit .ag-pl-room.sel')"));
      await s.ev("const p=r.querySelector('#ag-planedit [data-pe-room=\"rm_aaaaaaaa0024\"]'); const b=p.getBoundingClientRect(); window.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerId:7,pointerType:'touch',clientX:b.left+b.width/2,clientY:b.top+b.height*0.8})); return 1");
      check(`${tag}: Editor: übernimmt der Browser die Geste (Scrollen), bleibt nichts gewählt`, await s.ev("return !r.querySelector('#ag-planedit .ag-pl-room.sel')"));
      await s.ev("const p=r.querySelector('#ag-planedit [data-pe-room=\"rm_aaaaaaaa0024\"]'); const b=p.getBoundingClientRect(); const o={bubbles:true,composed:true,pointerId:8,pointerType:'touch',clientX:b.left+b.width/2,clientY:b.top+b.height*0.8,button:0}; p.dispatchEvent(new PointerEvent('pointerdown',o)); window.dispatchEvent(new PointerEvent('pointerup',o)); return 1");
      check(`${tag}: Editor: Antippen wählt den Raum`, await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-room.sel')"));
    } else {
      // Reiter "Bild": Ziehen im Plan bewegt das Bild
      await s.tap('#ag-planedit [data-pe="side-tab"][data-tab="image"]');
      const st = await rect("#ag-planedit .ag-pl-stage");
      const o3 = await s.page.evaluate(() => { const b = document.getElementById("panel-frame").getBoundingClientRect(); return { x: b.left, y: b.top }; });
      const px = o3.x + st.x + st.w * 0.6;
      const py = o3.y + st.y + st.h * 0.75;
      await s.page.mouse.move(px, py);
      await s.page.mouse.down();
      await s.page.mouse.move(px + st.w * 0.1, py + 0, { steps: 6 });
      await s.page.mouse.up();
      check(`${tag}: Editor, Reiter "Bild": Ziehen im Plan verschiebt das Bild (rund 100 Einheiten), die Zahlenfelder folgen, ein Rückgängig-Schritt`, await s.ev("const d=r.getElementById('ag-planedit'); const v=Number(d.querySelector('input[type=number][data-k=x]').value); return v > 85 && v < 115 && d.querySelector('[data-pl-layer]').style.transform.includes('translate(') && !d.querySelector('[data-pe=undo]').disabled"));
      await s.tap('#ag-planedit [data-pe=undo]');
      check(`${tag}: Editor: Rückgängig stellt das Bild zurück`, await s.ev("return !r.querySelector('#ag-planedit [data-pl-layer]').style.transform"));
      // ----- Raum neu zeichnen und löschen (Wunsch des Nutzers 2026-12-02) -----
      const roomOf = () => s.ev("const f=r.host.planEdit.floor(); return JSON.stringify(f.rooms.find((x) => x.id === 'rm_aaaaaaaa0024'))");
      const before = JSON.parse(await roomOf());
      await s.tap('#ag-planedit [data-pe="side-tab"][data-tab="rooms"]');
      await s.tap('#ag-planedit [data-pe="room-pick"][data-id="rm_aaaaaaaa0024"]');
      check(`${tag}: gewählter Raum: Knöpfe "Raum bearbeiten", "Neu zeichnen" und "Raum löschen"`, await s.ev("const d=r.getElementById('ag-planedit'); return ['room-edit','room-redraw','room-del'].every((k) => d.querySelector(`.ag-pl-box [data-pe=${k}][data-id=rm_aaaaaaaa0024]`))"));
      await s.tap('#ag-planedit .ag-pl-box [data-pe="room-redraw"]');
      check(`${tag}: "Neu zeichnen": Hinweis mit dem Namen der Form, das Rechteck ist gewählt (seit 1.120.0), die Form ist noch da`, await s.ev("const d=r.getElementById('ag-planedit'); return !!d.querySelector('[data-pe-part=redraw]') && d.querySelector('[data-pe-part=redraw]').textContent.includes('Bad') && r.host.planEdit.tool === 'rect' && r.host.planEdit.floor().rooms.length === 4"));
      // 1.118.0 (Wunsch des Nutzers 2026-12-02): die alte Form ist beim Neuzeichnen ausgeblendet, die Sensoren wandern mit
      const shapes = () => s.ev("return r.querySelectorAll('#ag-planedit [data-pe-part=stage] .ag-pl-rlab').length");
      check(`${tag}: beim Neuzeichnen ist die alte Form des Raums ausgeblendet (drei Namen statt vier), im Entwurf bleibt er`, (await shapes()) === 3, String(await shapes()));
      const marksOf = () => s.ev("const f=r.host.planEdit.floor(); const own=new Set(f.rooms.find((x) => x.id === 'rm_aaaaaaaa0024').sensors); return JSON.stringify(f.marks.filter((m) => own.has(m.e)).map((m) => [m.e, m.x, m.y]))");
      const marksBefore = JSON.parse(await marksOf());
      await s.tap('#ag-planedit [data-pe="tool"][data-tool="rect"]');
      const sr = await rect("#ag-planedit .ag-pl-stage");
      const o4 = await s.page.evaluate(() => { const b = document.getElementById("panel-frame").getBoundingClientRect(); return { x: b.left, y: b.top }; });
      const at = (x, y) => [o4.x + sr.x + (x / 1000) * sr.w, o4.y + sr.y + (y / 688) * sr.h];
      const [ax, ay] = at(60, 400);
      const [bx, by] = at(260, 600);
      await s.page.mouse.move(ax, ay);
      await s.page.mouse.down();
      await s.page.mouse.move(bx, by, { steps: 6 });
      await s.page.mouse.up();
      await s.page.waitForTimeout(250);
      const apply = lang === "de" ? "Übernehmen" : "Apply";
      check(`${tag}: "Neu zeichnen" schliesst mit Diskette und "${apply}" ab (seit 1.168.1)`, await s.ev(`const b=r.querySelector('#ag-planedit [data-pe=draw-done]'); return b.textContent.trim() === ${JSON.stringify(apply)} && !!b.querySelector('svg path')?.getAttribute('d').startsWith('M15,9H5V5H15')`));
      await s.tap('#ag-planedit [data-pe="draw-done"]');
      await s.page.waitForTimeout(250);
      const after = JSON.parse(await roomOf());
      const xs = after.pts.map((p) => p[0]);
      check(`${tag}: neu gezeichnet: der Raum hat die neue Form (rund 60 bis 260), kein Fenster für einen neuen Raum`, Math.abs(Math.min(...xs) - 60) <= 12 && Math.abs(Math.max(...xs) - 260) <= 12 && !(await s.ev("return r.getElementById('ag-plroom').open")), JSON.stringify(after.pts));
      check(`${tag}: neu gezeichnet: Name, Kennung und Sensoren des Raums sind geblieben, es gibt weiter vier Räume`, after.name === before.name && after.id === before.id && JSON.stringify(after.sensors) === JSON.stringify(before.sensors) && await s.ev("return r.host.planEdit.floor().rooms.length === 4 && r.host.planEdit.redraw === null && r.host.planEdit.tool === 'select'"));
      const marksAfter = JSON.parse(await marksOf());
      check(`${tag}: neu gezeichnet: die Form ist wieder zu sehen (vier Namen), die Sensoren des Raums liegen in der neuen Form`, (await shapes()) === 4 && marksBefore.length > 0 && marksAfter.every(([, x, y]) => x >= 48 && x <= 272 && y >= 388 && y <= 612) && JSON.stringify(marksAfter) !== JSON.stringify(marksBefore), JSON.stringify([marksBefore, marksAfter]));
      await s.tap('#ag-planedit [data-pe=undo]');
      check(`${tag}: Rückgängig stellt die alte Form wieder her (ein Schritt)`, JSON.stringify(JSON.parse(await roomOf()).pts) === JSON.stringify(before.pts));
      check(`${tag}: derselbe Rückgängig-Schritt stellt auch die Sensoren zurück`, (await marksOf()) === JSON.stringify(marksBefore));
      // Abbrechen des Neuzeichnens lässt den Raum, wie er war
      await s.tap('#ag-planedit [data-pe="room-pick"][data-id="rm_aaaaaaaa0024"]');
      await s.tap('#ag-planedit .ag-pl-box [data-pe="room-redraw"]');
      await s.tap('#ag-planedit [data-pe-part="redraw"] [data-pe="draw-cancel"]');
      check(`${tag}: Abbrechen beim Neuzeichnen: der Raum bleibt unverändert, Werkzeug wieder "Verschieben"`, JSON.stringify(JSON.parse(await roomOf()).pts) === JSON.stringify(before.pts) && await s.ev("return r.host.planEdit.redraw === null && r.host.planEdit.tool === 'select'"));
      check(`${tag}: nach dem Abbrechen ist die alte Form wieder da, die Sensoren liegen wie vorher`, (await shapes()) === 4 && (await marksOf()) === JSON.stringify(marksBefore));
      // 1.118.0 (Wunsch des Nutzers 2026-12-02): ein Sensor, der in einen Raum gesetzt wird, gehört zu diesem Raum
      const owner = () => s.ev("const f=r.host.planEdit.floor(); return f.rooms.filter((x) => x.sensors.includes('binary_sensor.fenster_kueche')).map((x) => x.name).join(',')");
      const dragMark = async (x, y) => {
        const m = await rect('#ag-planedit [data-pe-mark="binary_sensor.fenster_kueche"]');
        const [tx, ty] = at(x, y);
        await s.page.mouse.move(o4.x + m.x + m.w / 2, o4.y + m.y + m.h / 2);
        await s.page.mouse.down();
        await s.page.mouse.move(tx, ty, { steps: 6 });
        await s.page.mouse.up();
        await s.page.waitForTimeout(250);
      };
      await s.ev("r.host.planEdit.sel = null; r.host.planEdit.render(); return 1");
      check(`${tag}: Ausgangslage: der Sensor gehört zur Küche`, (await owner()) === "Küche", await owner());
      await dragMark(860, 600);
      check(`${tag}: Sensor neben alle Räume gezogen: die Zuordnung bleibt, wie sie war`, (await owner()) === "Küche", await owner());
      await dragMark(170, 500);
      check(`${tag}: Sensor in einen anderen Raum gezogen: er gehört nur noch zu diesem ("Bad")`, (await owner()) === "Bad", await owner());
      await s.tap('#ag-planedit [data-pe=undo]');
      check(`${tag}: ein Rückgängig-Schritt stellt Lage und Zuordnung zurück`, (await owner()) === "Küche" && await s.ev("const m=r.host.planEdit.floor().marks.find((x) => x.e === 'binary_sensor.fenster_kueche'); return m.y > 500"), await owner());
      await s.tap('#ag-planedit [data-pe=undo]');
      await s.ev("r.host.planEdit.sel = null; r.host.planEdit.render(); return 1");
      // Schriftgrösse des Raumnamens je Raum
      await s.ev("const e=r.host.planEdit; e.sel={kind:'room',id:'rm_aaaaaaaa0022',corner:null}; e.render(); return 1");
      check(`${tag}: gewählte Form: Schriftgrösse mit "Standard" und vier Stufen, "Standard" ist gewählt, Lagen und Grössen je in einer Zeile`, await s.waitFor("const row=(sel)=>new Set([...r.querySelectorAll(sel)].map((b)=>Math.round(b.getBoundingClientRect().top))).size; const b=[...r.querySelectorAll('#ag-planedit [data-pe-part=sellabel] [data-pe=rm-label-size]')]; return b.length === 5 && b.find((x) => x.classList.contains('on'))?.dataset.v === '' && row('#ag-planedit [data-pe-part=sellabel] [data-pe=rm-label-pos]') === 1 && row('#ag-planedit [data-pe-part=sellabel] [data-pe=rm-label-size]') === 1"));
      const f0 = await s.ev("return parseFloat(getComputedStyle([...r.querySelectorAll('#ag-planedit .ag-pl-rlab')].find((x) => x.textContent === 'Küche')).fontSize)");
      await s.tap('#ag-planedit [data-pe-part=sellabel] [data-pe="rm-label-size"][data-v="xl"]');
      const f1 = await s.ev("const l=[...r.querySelectorAll('#ag-planedit .ag-pl-rlab')].find((x) => x.textContent === 'Küche'); return { px: parseFloat(getComputedStyle(l).fontSize), cls: l.classList.contains('z-xl') }");
      check(`${tag}: "Sehr gross": der Raumname auf dem Plan ist deutlich grösser, im Entwurf steht size "xl"`, f1.cls && f1.px >= f0 * 1.4 && await s.ev("return r.host.planEdit.floor().rooms.find((x) => x.id === 'rm_aaaaaaaa0022').size === 'xl'"), JSON.stringify({ f0, f1 }));
      await s.tap('#ag-planedit [data-pe-part=sellabel] [data-pe="rm-label-size"][data-v=""]');
      check(`${tag}: zurück auf "Standard": das Feld fehlt wieder im Entwurf (der Raum folgt dem Stockwerk)`, await s.ev("return !('size' in r.host.planEdit.floor().rooms.find((x) => x.id === 'rm_aaaaaaaa0022'))"));
      // Im Raum-Fenster: "Neu zeichnen" und "Raum löschen"
      await s.tap('#ag-planedit [data-pe="room-edit"][data-id="rm_aaaaaaaa0024"]');
      await s.waitFor("return r.getElementById('ag-plroom').open");
      check(`${tag}: Raum-Fenster: Knöpfe "Neu zeichnen" und "Raum löschen" in der Fusszeile`, await s.ev("const d=r.getElementById('ag-plroom'); return !!d.querySelector('.ag-dlg-btns [data-pe=room-redraw]') && !!d.querySelector('.ag-dlg-btns [data-pe=room-del-form]')"));
      // 1.165.0 (Meldung des Nutzers 2026-12-06): jeder Papierkorb des Plan-Editors fragt zuerst, wie überall (rot, Name in "", Abbrechen behält)
      const ask = () => s.ev("const c=r.getElementById('ag-confirm'); return c?.open ? { title: c.querySelector('h3')?.textContent || '', text: c.textContent, red: !!c.querySelector('[data-c=yes].danger') } : null");
      const answer = async (yes) => { await s.ev(`r.querySelector('#ag-confirm [data-c=${yes ? "yes" : "no"}]').click(); return 1`); await s.page.waitForTimeout(250); };
      const zoneTitle = lang === "de" ? "Zone löschen?" : "Delete zone?";
      await s.tap('#ag-plroom [data-pe="room-del-form"]');
      await s.waitFor("return !!r.getElementById('ag-confirm')?.open");
      const q1 = await ask();
      check(`${tag}: "Löschen" im Fenster der Form fragt zuerst ("${zoneTitle}", roter Knopf, Name in "")`, q1 && q1.title === zoneTitle && q1.red && q1.text.includes('"Bad"'), JSON.stringify(q1));
      await answer(false);
      check(`${tag}: Abbrechen: die Zone bleibt, das Fenster der Form bleibt offen`, await s.ev("return r.getElementById('ag-plroom').open && r.host.planEdit.floor().rooms.length === 4"));
      await s.tap('#ag-plroom [data-pe="room-del-form"]');
      await s.waitFor("return !!r.getElementById('ag-confirm')?.open");
      await answer(true);
      check(`${tag}: "Raum löschen" im Fenster: das Fenster schliesst, der Raum ist weg, die Sensoren bleiben auf dem Plan`, await s.waitFor("return !r.getElementById('ag-plroom').open && r.host.planEdit.floor().rooms.length === 3 && r.host.planEdit.floor().marks.some((m) => m.e === 'binary_sensor.fenster_bad')"));
      await s.tap('#ag-planedit [data-pe=undo]');
      check(`${tag}: Rückgängig holt den gelöschten Raum zurück`, await s.ev("return r.host.planEdit.floor().rooms.length === 4"));
      // Papierkorb in der Liste "Bereiche & Zonen" (Bildschirmfoto des Nutzers) und in der Karte der gewählten Form
      await s.tap('#ag-planedit [data-pe="side-tab"][data-tab="rooms"]');
      const listDel = '#ag-planedit .ag-pl-row [data-pe="room-del"][data-id="rm_aaaaaaaa0024"]';
      await s.ev(`r.querySelector('${listDel}').scrollIntoView({ block: "center" }); return 1`);
      await s.tap(listDel);
      const q2 = await s.waitFor("return !!r.getElementById('ag-confirm')?.open") && await ask();
      check(`${tag}: Papierkorb in der Liste der Formen fragt zuerst ("${zoneTitle}"), nichts ist gelöscht`, q2 && q2.title === zoneTitle && q2.red && await s.ev("return r.host.planEdit.floor().rooms.length === 4"), JSON.stringify(q2));
      await answer(false);
      check(`${tag}: Abbrechen in der Liste: die Zone bleibt`, await s.ev("return r.host.planEdit.floor().rooms.length === 4 && !r.getElementById('ag-confirm').open"));
      await s.tap(listDel);
      await s.waitFor("return !!r.getElementById('ag-confirm')?.open");
      await answer(true);
      check(`${tag}: Löschen in der Liste: die Zone ist weg (ein Rückgängig-Schritt)`, await s.ev("return r.host.planEdit.floor().rooms.length === 3"));
      await s.tap('#ag-planedit [data-pe=undo]');
      await s.tap('#ag-planedit [data-pe="room-pick"][data-id="rm_aaaaaaaa0024"]');
      await s.tap('#ag-planedit .ag-pl-box [data-pe="room-del"][data-id="rm_aaaaaaaa0024"]');
      const q3 = await s.waitFor("return !!r.getElementById('ag-confirm')?.open") && await ask();
      check(`${tag}: "Löschen" in der Karte der gewählten Form fragt ebenso`, q3 && q3.title === zoneTitle && await s.ev("return r.host.planEdit.floor().rooms.length === 4"), JSON.stringify(q3));
      await answer(false);
      // Sensor vom Plan entfernen: Knopf in der Karte des gewählten Sensors und die Entf-Taste
      const marks0 = await s.ev("return r.host.planEdit.floor().marks.length");
      await s.ev("const p=r.host.planEdit; p.sel={ kind: 'mark', e: 'binary_sensor.fenster_bad' }; p.render(); return 1");
      await s.tap('#ag-planedit [data-pe="mark-remove"]');
      const q4 = await s.waitFor("return !!r.getElementById('ag-confirm')?.open") && await ask();
      const markTitle = lang === "de" ? "Vom Plan entfernen?" : "Remove from plan?";
      check(`${tag}: "Vom Plan entfernen" fragt zuerst ("${markTitle}", roter Knopf "${lang === "de" ? "Entfernen" : "Remove"}")`, q4 && q4.title === markTitle && q4.red && await s.ev(`return r.querySelector('#ag-confirm [data-c=yes]').textContent.trim() === ${JSON.stringify(lang === "de" ? "Entfernen" : "Remove")} && r.host.planEdit.floor().marks.length === ${marks0}`), JSON.stringify(q4));
      await answer(false);
      check(`${tag}: Abbrechen: der Sensor bleibt auf dem Plan`, await s.ev(`return r.host.planEdit.floor().marks.length === ${marks0}`));
      if (!mobile) {
        await s.ev("r.getElementById('ag-planedit').focus(); return 1");
        await s.page.keyboard.press("Delete");
        check(`${tag}: Entf-Taste bei gewähltem Sensor fragt ebenso`, await s.waitFor("return !!r.getElementById('ag-confirm')?.open") && (await ask())?.title === markTitle);
        await answer(true);
        check(`${tag}: bestätigt: der Sensor ist vom Plan, Rückgängig holt ihn zurück`, await s.ev(`return r.host.planEdit.floor().marks.length === ${marks0 - 1}`));
        await s.tap('#ag-planedit [data-pe=undo]');
      }
      // Fenster "Stockwerke verwalten" mit Kapitel
      await s.tap('#ag-planedit [data-pe="floors"]');
      await s.waitFor("return r.getElementById('ag-plfloors').open");
      check(`${tag}: Fenster "Stockwerke": die Liste steht in einem Kapitel wie in den übrigen Fenstern`, await s.ev("const d=r.getElementById('ag-plfloors'); return !!d.querySelector('.ag-chap, .ag-chapter, [class*=chap]') && d.querySelectorAll('.ag-pl-floorrow').length === 3"));
    }
    // ----- Editor: "Ansicht fixieren" merkt den Ausschnitt des Editors als Ansicht dieses Geräts; die Ansicht kann auch kleiner als 100 % -----
    await s.ev("for (const id of ['ag-plfloors','ag-plfloor','ag-plroom']) { const d=r.getElementById(id); if (d?.open) d.close(); } return 1");
    await s.tap('#ag-planedit [data-pe="zoom-fit"]');
    await s.tap('#ag-planedit [data-pe="zoom-out"]');
    await s.tap('#ag-planedit [data-pe="zoom-out"]'); // seit 1.133.0 je 10 Prozentpunkte: zweimal bis 80 %
    check(`${tag}: Editor: der Knopf "Ansicht fixieren" steht bei den Zoomknöpfen`, await s.ev("return !!r.querySelector('#ag-planedit [data-pe-zoom] [data-pe=view-keep]')"));
    await s.tap('#ag-planedit [data-pe="view-keep"]');
    // 1.117.1 (Meldung des Nutzers 2026-12-02: "löst nicht ein Speichern aus"): die Bestätigung stand hinter dem Fenster, also unsichtbar
    const seen = await s.ev(`const m=r.querySelector('.ag-toast'); if (!m) return null; const b=m.getBoundingClientRect(); const f=r.querySelector('#ag-planedit > .ag-pl-foot').getBoundingClientRect();
      const hit=r.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return { text: m.textContent, top: !!hit?.closest('.ag-toast'), in: !!m.closest('#ag-planedit'), above: b.bottom <= f.top, inside: b.left >= 0 && b.right <= innerWidth }`);
    check(`${tag}: Editor: "Ansicht fixieren" bestätigt sichtbar im Fenster, über der Fusszeile`, seen && seen.text.includes(lang === "de" ? "alle Geräte" : "all devices") && seen.top && seen.in && seen.above && seen.inside, JSON.stringify(seen));
    const frame = await s.ev(`const b=r.querySelector('#ag-planedit [data-pe=view-keep]'); const z=b.closest('.ag-pl-zoom'); const w=(e) => parseFloat(getComputedStyle(e).borderTopWidth) || 0; return { btn: w(b), box: w(z) }`);
    check(`${tag}: Editor: der Knopf "Ansicht fixieren" steht nie mit eigenem Rahmen in einem Rahmen`, !(frame.btn > 0 && frame.box > 0), JSON.stringify(frame));
    await s.ev("r.querySelector('.ag-toast')?.remove(); return 1");
    // Seit 1.119.0 (Wunsch des Nutzers 2026-12-03): der Ausschnitt gilt für alle Geräte. Er steht im Entwurf des Plans (ein Rückgängig-Schritt,
    // gespeichert erst mit "Speichern"); was dieses Gerät selbst gemerkt hatte, fällt für dieses Stockwerk weg
    const kept = await s.ev("const e=r.host.planEdit; const f=e.floor(); return JSON.stringify({ view: f.view || null, own: JSON.parse(localStorage.getItem('alarmageddon.planview') || '{}')[f.id] || null, saves: window.parent.__planSaves || 0, id: f.id })");
    const k = JSON.parse(kept);
    check(`${tag}: Editor: "Ansicht fixieren" legt den Ausschnitt (80 %) im Entwurf des Stockwerks fest, nichts Eigenes bleibt im Browser, gespeichert ist noch nichts`, k.view && k.view.z === 800 && k.own === null && k.saves === 0, kept);
    await s.tap('#ag-planedit [data-pe=undo]');
    check(`${tag}: Editor: "Rückgängig" nimmt die Ansicht wieder aus dem Entwurf`, await s.ev("return !r.host.planEdit.floor().view"));
    await s.ev("r.host.planEdit.draft = null; r.host.planEdit.undoStack = []; return 1").catch(() => 0);
    await s.ev("const d=r.getElementById('ag-planedit'); d.close(); return 1");
    await s.page.waitForTimeout(400);
    await s.ev("r.querySelector('dialog[open] [data-confirm=ok], dialog[open] .ag-btn.danger')?.click(); return 1");
    await s.waitFor("return !r.getElementById('ag-planedit')?.open");
    // Der Plan des Servers trägt die Ansicht (wie nach "Speichern" auf einem anderen Gerät): dieses Gerät zeigt sie ohne eigenes Zutun
    await s.sim(`const p=window.__planGet(); const f=p.floors.find((x) => x.id === ${JSON.stringify(k.id)}); f.view = { z: 800, x: 100, y: 100 }; window.__setPlans(p.floors); return 1`);
    await s.ev("r.host._fetch(); return 1");
    await s.waitFor(`return r.host.plan.floors.find((x) => x.id === ${JSON.stringify(k.id)})?.view?.z === 800`);
    await s.ev("r.host._renderList(); return 1");
    const small = await s.ev("const st=r.querySelector('.ag-pl-card .ag-pl-view > .ag-pl-stage').getBoundingClientRect(); const f=r.querySelector('.ag-pl-card [data-pv-view]').getBoundingClientRect(); return { k: st.width / f.width, cx: (st.left + st.width / 2 - f.left) / f.width }");
    check(`${tag}: Ansicht: zeigt den im Plan festgelegten Ausschnitt (80 %, mittig) ohne etwas im Browser, also auch kleiner als 100 %`, Math.abs(small.k - 0.8) < 0.01 && Math.abs(small.cx - 0.5) < 0.02, JSON.stringify(small));
    await s.tap('.ag-pl-card [data-pv="lock"]');
    await s.tap('.ag-pl-card [data-pv="zoom-out"]');
    await s.tap('.ag-pl-card [data-pv="zoom-out"]');
    await s.tap('.ag-pl-card [data-pv="zoom-out"]');
    await s.tap('.ag-pl-card [data-pv="zoom-out"]');
    const min = await s.ev("const st=r.querySelector('.ag-pl-card .ag-pl-view > .ag-pl-stage').getBoundingClientRect(); const f=r.querySelector('.ag-pl-card [data-pv-view]').getBoundingClientRect(); return st.width / f.width");
    check(`${tag}: Ansicht entsperrt: herauszoomen geht bis 50 % und nicht weiter (wie im Editor)`, Math.abs(min - 0.5) < 0.01, `${min}`);
    await s.page.context().close();
  }
}
// Schloss auch bei "Bewegung reduzieren" animiert (1.135.0, Wunsch des Nutzers 2026-12-04)
{
  const s = await open(browser, { lang: "de", query: "&plan=sample", size: { width: 1400, height: 950 }, context: { reducedMotion: "reduce" } });
  await s.waitFor("return !!r.querySelector('[data-list-layout=\"plan\"]')");
  await s.tap('[data-list-layout="plan"]');
  await s.waitFor("return !!r.querySelector('.ag-pl-card [data-pv=lock]')");
  check("Bewegung reduzieren: der Browser meldet es", await s.page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches));
  await s.tap('.ag-pl-card [data-pv="lock"]');
  const run = await s.ev("const b=r.querySelector('.ag-pl-card [data-pv=lock]'); const sh=b.querySelector('.ag-lk-sh'); const bd=b.querySelector('.ag-lk-bd'); return { go: b.classList.contains('go'), name: getComputedStyle(sh).animationName, body: getComputedStyle(bd).animationName, anims: sh.getAnimations().length + bd.getAnimations().length }");
  check("Bewegung reduzieren: das Schloss klappt trotzdem animiert auf (Bügel und Körper)", run.go && run.name === "ag-lk-open" && run.body === "ag-lk-nod" && run.anims >= 2, JSON.stringify(run));
  check("keine Fehler in der Konsole", s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}
await browser.close();
done();
