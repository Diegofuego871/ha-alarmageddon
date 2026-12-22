// 1.151.0: Dashboard-Karte "Plan" (panel/plancard.js) im Nachbau eines Dashboards (ha-sim.html?dash=plancard). Der Plan einer Anlage als reine
// Ansicht, auch für Benutzer ohne Administratorrechte (?admin=0), wenn die Anlage ihn freigegeben hat (?plancard=1). Je Sprache, Computer und Handy,
// echte Klicks und Taps: Stockwerke, Schloss, Zoomen und Verschieben, Ansicht merken, Mini-Fenster ohne Sprünge ins Panel, Mindestgrösse,
// nicht freigegeben, Nachladen.
import { check, done, launch, outDir, PORT } from "../lib.mjs";

const J = JSON.stringify;
const C = 'document.querySelector("alarmageddon-plan-card")';
const T = {
  de: { floors: ["Keller", "Erdgeschoss", "Garage"], state: "Zustand", battery: "Batterie", value: "Wert", updated: "Aktualisiert", changed: "Geändert", open: "Öffnen", locked: "verriegelt", unlocked: "entriegelt",
    hidden: "nicht freigegeben", empty: "noch keinen Plan", adminOnly: "nur Administratoren", kept: "Ansicht auf diesem Gerät gemerkt", pick: "Alarmageddon: Plan", legend: "Ruhig" },
  en: { floors: ["Keller", "Erdgeschoss", "Garage"], state: "State", battery: "Battery", value: "Value", updated: "Updated", changed: "Changed", open: "Open", locked: "locked", unlocked: "unlocked",
    hidden: "not shared", empty: "no floor plan yet", adminOnly: "only administrators", kept: "View saved on this device", pick: "Alarmageddon: Plan", legend: "Calm" },
};
const PREF = "alarmageddon.plancard.alarm_control_panel.haus.planview";

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const t = T[lang];
    const size = mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1400, height: 950 } };
    // Ein Browser-Kontext je Fall; `again` lädt die Seite im selben Kontext neu (die gemerkte Ansicht bleibt)
    const open = async (query = "", ctx = null) => {
      ctx ||= await browser.newContext(size);
      const page = ctx.pages()[0] || (await ctx.newPage());
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
      await page.goto(`http://127.0.0.1:${PORT}/ha-sim.html?lang=${lang}&plan=sample&dash=plancard${query}`);
      await page.waitForFunction(() => window.__ready, null, { timeout: 10000 });
      const ev = (code, arg) => page.evaluate(new Function("arg", `const c=${C}; const r=c.shadowRoot; ${code}`), arg);
      const waitFor = (code, timeout = 5000) => page.waitForFunction(new Function(`const c=${C}; const r=c.shadowRoot; ${code}`), null, { timeout }).then(() => true, () => false);
      const tap = async (sel) => {
        const h = (await page.evaluateHandle(new Function(`return ${C}.shadowRoot.querySelector(${J(sel)})`))).asElement();
        if (!h) throw new Error(`nicht gefunden: ${sel}`);
        if (mobile) await h.tap(); else await h.click();
      };
      return { ctx, page, errors, ev, waitFor, tap };
    };
    const drawn = "return !!r.querySelector('.ag-pl-stage .ag-pl-mk')";
    const viewOf = (s) => s.ev("const st=r.querySelector('[data-pv-view] > .ag-pl-stage'); const f=r.querySelector('[data-pv-view]').getBoundingClientRect(); const q=st.getBoundingClientRect(); return { z: q.width / f.width, x: (q.left - f.left) / f.width, y: (q.top - f.top) / f.height }");

    // ----- Benutzer ohne Administratorrechte, Plan freigegeben: die Karte zeichnet den Plan, ohne etwas, das ins Panel führt -----
    {
      const s = await open("&admin=0&plancard=1");
      check(`${tag}: die Karte ist für den Karten-Dialog angemeldet, neben "Bedienteil" und "Status"`, await s.ev(`const x=window.customCards.find((k) => k.type === 'alarmageddon-plan-card'); return window.customCards.length === 3 && !!x && x.name === ${J(t.pick)} && x.description.length > 20 && x.preview === true`));
      check(`${tag}: Benutzer ohne Administratorrechte: der freigegebene Plan wird gezeichnet`, await s.waitFor(drawn), J(s.errors));
      const calls = await s.page.evaluate(() => window.__calls.map((c) => c.type));
      check(`${tag}: die Karte fragt nur plan_view, nie einen Befehl des Panels`, calls.length >= 1 && calls.every((c) => c === "alarmageddon/plan_view"), J(calls));
      check(`${tag}: das Planbild kommt mit der Anmeldung als blob-Adresse`, await s.ev("const b=[...r.querySelectorAll('[data-pv=\"floor\"]')].find((x) => x.dataset.id === 'fl_aaaaaaaa0002'); if (!b.classList.contains('on')) b.click(); return 1") && await s.waitFor("return (r.querySelector('.ag-pl-stage img.ag-pl-img')?.src || '').startsWith('blob:')"));
      const strip = await s.ev("return [...r.querySelectorAll('.ag-pl-strip [data-pv=\"floor\"]')].map((b) => ({ text: b.querySelector('span').textContent, title: b.title, on: b.classList.contains('on') }))");
      check(`${tag}: die Leiste der Stockwerke wie im Panel (${mobile ? "Kurznamen" : "Namen"})`, strip.length === 3 && strip.map((b) => b.title).join() === t.floors.join() && strip.map((b) => b.text).join() === (mobile ? "KG,EG,GA" : t.floors.join()) && strip.filter((b) => b.on).length === 1, J(strip));
      const clean = await s.ev("return { edit: r.querySelectorAll('[data-pv=\"edit\"]').length, act: r.querySelectorAll('[data-act]').length, links: r.querySelectorAll('a[href]').length, side: r.querySelectorAll('.ag-pl-side, .ag-pl-box, .ag-pl-grid').length, inputs: r.querySelectorAll('input, select, textarea').length, admin: r.querySelectorAll('.ag-plc-admin').length, legend: r.querySelector('.ag-pl-legend')?.textContent || '' }");
      check(`${tag}: reine Ansicht: kein Bearbeiten, kein Sprung ins Panel, keine Felder; die Legende steht da`, clean.edit === 0 && clean.act === 0 && clean.links === 0 && clean.side === 0 && clean.inputs === 0 && clean.admin === 0 && clean.legend.includes(t.legend), J(clean));
      // Farben wie im Panel: Bewegung im Flur und offenes Küchenfenster färben Sensor und Bereich in der Akzentfarbe, die schwache Batterie ist orange
      const colours = await s.ev("const k=(id) => r.querySelector(`[data-pv=\"mark\"][data-entity=\"${id}\"]`).className; return { motion: k('binary_sensor.bewegung_flur'), window: k('binary_sensor.fenster_kueche'), door: k('binary_sensor.haustuer'), rooms: [...r.querySelectorAll('.ag-pl-room.warn')].length, bat: r.querySelectorAll('.ag-pl-bat').length }");
      check(`${tag}: Zustände aus hass.states: Bewegung und offenes Fenster in der Akzentfarbe, ihre Bereiche gefärbt, Batterie-Marke orange`, / warn /.test(colours.motion) && / warn /.test(colours.window) && !/ warn | alarm /.test(colours.door) && colours.rooms === 2 && colours.bat >= 1, J(colours));
      await s.page.screenshot({ path: `${outDir}plancard-${lang}-${mobile ? "mobile" : "desktop"}.png` });

      // Mini-Fenster: Name, Zustand, Batterie; ohne "Öffnen", ohne "Geändert", ohne Regeln
      check(`${tag}: ohne Tipp ist kein Mini-Fenster da`, await s.ev("return !r.querySelector('.ag-pl-tip')"));
      await s.tap('[data-pv="mark"][data-entity="binary_sensor.haustuer"]');
      await s.waitFor("return !!r.querySelector('.ag-pl-tip')");
      const tip = await s.ev("const x=r.querySelector('.ag-pl-tip'); return { name: x.querySelector('b').textContent, lines: [...x.querySelectorAll('.ag-pl-tipline')].map((l) => l.textContent.replace(/\\s+/g, ' ').trim()), btns: x.querySelectorAll('.ag-btn, a, [data-act], .ag-pl-tiprule, .ag-pl-tipmore').length, close: !!x.querySelector('[data-pv=\"tip-close\"]'), text: x.textContent, picked: r.querySelector('[data-pv=\"mark\"][data-entity=\"binary_sensor.haustuer\"]').classList.contains('picked') }");
      check(`${tag}: Mini-Fenster: Name, Zustand und Batterie`, tip.name === "Haustür" && tip.lines.length === 2 && tip.lines[0].startsWith(t.state) && tip.lines[1].startsWith(t.battery) && tip.lines[1].includes("72") && tip.picked, J(tip));
      check(`${tag}: Mini-Fenster ohne "Öffnen", ohne Regeln, ohne Zeitangabe "geändert": nur das X`, tip.btns === 0 && tip.close && !tip.text.includes(t.open) && !tip.text.includes(t.changed), J(tip));
      await s.page.screenshot({ path: `${outDir}plancard-tip-${lang}-${mobile ? "mobile" : "desktop"}.png` });
      const inside = await s.ev("const x=r.querySelector('.ag-pl-tip').getBoundingClientRect(); return x.left >= 0 && x.right <= window.innerWidth + 1 && x.width > 150");
      check(`${tag}: das Mini-Fenster steht ganz im Bild`, inside);
      // Ein Tipp auf einen Bereich wählt nichts (seine Karte führte ins Panel) und schliesst nur das Mini-Fenster
      await s.ev("r.querySelector('[data-pv=\"room\"][data-id=\"rm_aaaaaaaa0024\"]').dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true })); return 1");
      check(`${tag}: ein Tipp auf einen Bereich schliesst das Mini-Fenster und wählt nichts`, await s.waitFor("return !r.querySelector('.ag-pl-tip') && !r.querySelector('.ag-pl-room.pick') && !r.querySelector('.ag-pl-box')"));
      await s.tap('[data-pv="mark"][data-entity="binary_sensor.haustuer"]');
      await s.waitFor("return !!r.querySelector('.ag-pl-tip')");
      await s.tap('.ag-pl-tip [data-pv="tip-close"]');
      check(`${tag}: das X schliesst das Mini-Fenster`, await s.waitFor("return !r.querySelector('.ag-pl-tip')"));

      // Neuer Zustand: die Karte folgt ohne Abruf beim Server
      const before = await s.page.evaluate(() => window.__calls.length);
      await s.page.evaluate(() => window.__setState("binary_sensor.haustuer", "on", { device_class: "door" }));
      check(`${tag}: ein neuer Zustand färbt den Sensor sofort, ohne Abruf beim Server`, await s.waitFor("return / warn /.test(r.querySelector('[data-pv=\"mark\"][data-entity=\"binary_sensor.haustuer\"]').className)") && (await s.page.evaluate(() => window.__calls.length)) === before);
      // Alarm: der Auslöser steht rot da (Zustand und Auslöser aus der Entität der Alarmanlage)
      await s.page.evaluate(() => window.__setState("alarm_control_panel.haus", "triggered", { arm_mode: "away", triggered_by: "binary_sensor.haustuer" }));
      check(`${tag}: Alarm: der auslösende Sensor und sein Bereich sind rot`, await s.waitFor("return / alarm /.test(r.querySelector('[data-pv=\"mark\"][data-entity=\"binary_sensor.haustuer\"]').className) && !!r.querySelector('.ag-pl-room.alarm')"));
      await s.page.evaluate(() => { window.__setState("alarm_control_panel.haus", "armed_away", { arm_mode: "away", triggered_by: null }); window.__setState("binary_sensor.haustuer", "off", { device_class: "door" }); });
      await s.page.evaluate(() => window.__setState("binary_sensor.fenster_bad", "unavailable", { device_class: "window" }));
      check(`${tag}: nicht erreichbar: gestrichelt mit rotem Ausrufezeichen`, await s.waitFor("const b=r.querySelector('[data-pv=\"mark\"][data-entity=\"binary_sensor.fenster_bad\"]'); return / gone /.test(b.className) && !!b.querySelector('.ag-pl-flt')"));

      // Stockwerk wechseln
      await s.tap('.ag-pl-strip [data-pv="floor"][data-id="fl_aaaaaaaa0003"]');
      check(`${tag}: Tipp auf "Garage" zeigt die Garage`, await s.waitFor("return r.querySelector('.ag-pl-strip [data-pv=\"floor\"].on')?.dataset.id === 'fl_aaaaaaaa0003' && !!r.querySelector('[data-pv=\"mark\"][data-entity=\"binary_sensor.garagentor\"]') && !r.querySelector('[data-pv=\"mark\"][data-entity=\"binary_sensor.haustuer\"]')"));
      await s.tap('.ag-pl-strip [data-pv="floor"][data-id="fl_aaaaaaaa0002"]');
      await s.waitFor("return !!r.querySelector('[data-pv=\"mark\"][data-entity=\"binary_sensor.haustuer\"]')");

      // Schloss: gesperrt bewegt sich nichts, entsperrt zoomt und verschiebt die Ansicht
      const v0 = await viewOf(s);
      check(`${tag}: gesperrt: der ganze Plan, kein Knopf zum Merken, keine Zoom-Knöpfe`, Math.abs(v0.z - 1) < 0.01 && await s.ev("return !r.querySelector('[data-pv=\"view-keep\"]') && !r.querySelector('[data-pv-zoom]') && !r.querySelector('.ag-pl-view.free') && r.querySelector('[data-pv=\"lock\"]').getAttribute('aria-pressed') === 'false'"), J(v0));
      await s.tap('[data-pv="lock"]');
      check(`${tag}: Schloss offen: Rahmen frei, Zoom-Knöpfe und der Knopf zum Merken in der Zeile unter dem Plan (noch gesperrt, seit 1.185.0)`, await s.waitFor("const k=r.querySelector('.ag-pl-ctl [data-pv=\"view-keep\"]'); return !!r.querySelector('.ag-pl-view.free') && !!r.querySelector('[data-pv-zoom]') && !!k && k.disabled && r.querySelector('[data-pv=\"lock\"]').getAttribute('aria-pressed') === 'true'"));
      // 1.172.0 (Mockup diskette-auge-v1, Variante E, Entscheid des Nutzers 2026-12-07): der Knopf zum Merken ist in der Karte derselbe wie im Panel,
      // eckig mit Kachel wie "Ansicht" (44 × 44 px, Ecken 12 px), Symbol Auge mit Diskette, ohne Text; gesperrt eine graue Kachel
      const keepBtn = await s.ev(`const k=r.querySelector('.ag-pl-ctl [data-pv="view-keep"]'); const b=k.getBoundingClientRect(); const svg=k.querySelector(':scope > svg');
        return { tool: k.classList.contains('ag-toolbtn'), size: [b.width, b.height].map(Math.round).join(), radius: parseFloat(getComputedStyle(k).borderTopLeftRadius), icon: !!svg?.querySelector('mask#ag-vs'), text: k.textContent.trim(), tile: getComputedStyle(svg).backgroundColor }`);
      // Seit 1.185.0 in der Zeile unter dem Plan wie im Panel, 44 px hoch, mit Text, wo er passt
      check(`${tag}: der Knopf zum Merken ist eckig mit Kachel wie im Panel (Auge mit Diskette, 44 px hoch)`, keepBtn.tool && keepBtn.size.endsWith(",44") && keepBtn.radius === 12 && keepBtn.icon && keepBtn.tile !== "rgba(0, 0, 0, 0)", JSON.stringify(keepBtn));
      // Ein Sensor lässt sich auch bei offenem Schloss antippen
      await s.tap('[data-pv="mark"][data-entity="binary_sensor.bewegung_wohnzimmer"]');
      check(`${tag}: ein Tipp auf einen Sensor öffnet das Mini-Fenster auch bei offenem Schloss`, await s.waitFor("return !!r.querySelector('.ag-pl-tip')"));
      await s.tap('.ag-pl-tip [data-pv="tip-close"]');
      await s.waitFor("return !r.querySelector('.ag-pl-tip')");
      await s.tap('[data-pv="zoom-in"]');
      await s.tap('[data-pv="zoom-in"]');
      const v1 = await viewOf(s);
      check(`${tag}: "Vergrössern" zoomt um die Mitte (zweimal: rund 156 %)`, Math.abs(v1.z - 1.5625) < 0.02 && v1.x < -0.2 && await s.ev("return r.querySelector('[data-pv-part=zoomlabel]').value.trim() === '156'"), J(v1));
      // Verschieben: am Computer mit der Maus und dem Mausrad, am Handy mit dem Finger (Zeiger-Ereignisse wie vom Browser)
      const fr = await s.ev("const q=r.querySelector('[data-pv-view]').getBoundingClientRect(); return { x: q.left, y: q.top, w: q.width, h: q.height }");
      if (!mobile) {
        await s.page.mouse.move(fr.x + fr.w * 0.6, fr.y + fr.h * 0.6);
        await s.page.mouse.down();
        await s.page.mouse.move(fr.x + fr.w * 0.6 + 60, fr.y + fr.h * 0.6 + 40, { steps: 6 });
        await s.page.mouse.up();
      } else {
        await s.ev("const f=r.querySelector('[data-pv-view]'); const q=f.getBoundingClientRect(); const at=(dx, dy) => ({ bubbles: true, composed: true, pointerId: 11, pointerType: 'touch', isPrimary: true, button: 0, clientX: q.left + q.width * 0.6 + dx, clientY: q.top + q.height * 0.6 + dy }); r.querySelector('[data-pv-view] > .ag-pl-stage').dispatchEvent(new PointerEvent('pointerdown', at(0, 0))); for (const i of [1, 2, 3, 4, 5, 6]) window.dispatchEvent(new PointerEvent('pointermove', at(i * 10, i * 40 / 6))); window.dispatchEvent(new PointerEvent('pointerup', at(60, 40))); return 1");
      }
      const v2 = await viewOf(s);
      check(`${tag}: Ziehen verschiebt den Ausschnitt (60 px nach rechts, 40 px nach unten)`, Math.abs((v2.x - v1.x) * fr.w - 60) < 4 && Math.abs((v2.y - v1.y) * fr.h - 40) < 4 && Math.abs(v2.z - v1.z) < 0.01, J([v1, v2]));
      if (!mobile) {
        await s.page.mouse.move(fr.x + fr.w / 2, fr.y + fr.h / 2);
        await s.page.mouse.wheel(0, -200);
        await s.page.waitForTimeout(150);
        const v3 = await viewOf(s);
        check(`${tag}: das Mausrad zoomt bei offenem Schloss`, v3.z > v2.z + 0.1, J([v2, v3]));
      } else {
        // Zwei Finger: der Abstand verdoppelt sich, der Plan wird doppelt so gross
        await s.ev("const q=r.querySelector('[data-pv-view]').getBoundingClientRect(); const cx=q.left + q.width / 2, cy=q.top + q.height / 2; const at=(id, dx) => ({ bubbles: true, composed: true, pointerId: id, pointerType: 'touch', isPrimary: id === 21, button: 0, clientX: cx + dx, clientY: cy }); const st=r.querySelector('[data-pv-view] > .ag-pl-stage'); st.dispatchEvent(new PointerEvent('pointerdown', at(21, -30))); st.dispatchEvent(new PointerEvent('pointerdown', at(22, 30))); window.dispatchEvent(new PointerEvent('pointermove', at(21, -60))); window.dispatchEvent(new PointerEvent('pointermove', at(22, 60))); window.dispatchEvent(new PointerEvent('pointerup', at(21, -60))); window.dispatchEvent(new PointerEvent('pointerup', at(22, 60))); return 1");
        const v3 = await viewOf(s);
        check(`${tag}: zwei Finger auseinander zoomen den Plan (doppelter Abstand, doppelte Grösse)`, Math.abs(v3.z / v2.z - 2) < 0.1, J([v2, v3]));
      }
      const kept = await viewOf(s);
      check(`${tag}: nach der Änderung ist die Diskette frei, gemerkt ist noch nichts`, await s.ev("return !r.querySelector('[data-pv=\"view-keep\"]').disabled") && (await s.page.evaluate((k) => localStorage.getItem(k), PREF)) === null);
      await s.tap('[data-pv="view-keep"]');
      check(`${tag}: die Diskette merkt die Ansicht, sperrt wieder und meldet es`, await s.waitFor(`return !r.querySelector('.ag-pl-view.free') && !r.querySelector('[data-pv="view-keep"]') && (r.querySelector('.ag-toast')?.textContent || '') === ${J(t.kept)}`));
      const stored = await s.page.evaluate((k) => ({ own: localStorage.getItem(k), panel: localStorage.getItem("alarmageddon.planview"), keys: Object.keys(localStorage).filter((x) => x.startsWith("alarmageddon")) }), PREF);
      check(`${tag}: gemerkt je Gerät unter dem eigenen Schlüssel der Karte und Anlage, nie unter dem des Panels`, !!stored.own && Object.keys(JSON.parse(stored.own)).join() === "fl_aaaaaaaa0002" && stored.panel === null && stored.keys.every((k) => k.startsWith("alarmageddon.plancard.alarm_control_panel.haus.")), J(stored));
      check(`${tag}: der Server erfährt davon nichts (nur plan_view)`, (await s.page.evaluate(() => window.__calls.map((c) => c.type))).every((c) => c === "alarmageddon/plan_view"));
      const after = await viewOf(s);
      check(`${tag}: gesperrt bleibt der gemerkte Ausschnitt stehen`, Math.abs(after.z - kept.z) < 0.01 && Math.abs(after.x - kept.x) < 0.01 && Math.abs(after.y - kept.y) < 0.01, J([kept, after]));
      check(`${tag}: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));

      // Neu laden: Stockwerk und Ansicht sind wieder da
      const again = await open("&admin=0&plancard=1", s.ctx);
      await again.waitFor(drawn);
      const back = await viewOf(again);
      check(`${tag}: nach dem Neuladen steht die gemerkte Ansicht wieder da, auf demselben Stockwerk`, Math.abs(back.z - kept.z) < 0.01 && Math.abs(back.x - kept.x) < 0.01 && Math.abs(back.y - kept.y) < 0.01 && await again.ev("return r.querySelector('.ag-pl-strip [data-pv=\"floor\"].on').dataset.id === 'fl_aaaaaaaa0002'"), J([kept, back]));
      // Nur umherfahren und wieder schliessen merkt nichts: das Schloss stellt die gemerkte Ansicht wieder her
      await again.tap('[data-pv="lock"]');
      await again.waitFor("return !!r.querySelector('[data-pv=\"zoom-fit\"]')");
      await again.tap('[data-pv="zoom-fit"]');
      check(`${tag}: "Ganzen Plan einpassen" zeigt wieder alles`, Math.abs((await viewOf(again)).z - 1) < 0.01);
      await again.tap('[data-pv="lock"]');
      await again.waitFor("return !r.querySelector('.ag-pl-view.free')");
      const restored = await viewOf(again);
      check(`${tag}: das Schloss allein merkt nichts: die gemerkte Ansicht steht wieder da`, Math.abs(restored.z - kept.z) < 0.01, J(restored));
      check(`${tag}: nach dem Neuladen keine Fehler in der Konsole`, again.errors.length === 0, again.errors.join(" | "));
      await s.ctx.close();
    }

    // ----- Mindestgrösse und Lage: frei (die Karte bestimmt die Höhe) und im Raster der Abschnitte (das Dashboard gibt sie vor) -----
    {
      const s = await open("&admin=0&plancard=1");
      await s.waitFor(drawn);
      const grid = await s.ev("return { grid: c.getGridOptions(), size: c.getCardSize() }");
      check(`${tag}: Grösse für das Dashboard: 12 Spalten und 7 Zeilen, nie unter 6 Spalten und 5 Zeilen; Kartenhöhe 8`, J(grid.grid) === J({ columns: 12, min_columns: 6, rows: 7, min_rows: 5 }) && grid.size === 8, J(grid));
      const free = await s.ev("const v=r.querySelector('.ag-pl-viewbox').getBoundingClientRect(); const k=r.querySelector('.ag-pl-card').getBoundingClientRect(); return { card: c.offsetHeight, min: getComputedStyle(r.querySelector('.ag-plc')).minHeight, vw: v.width, vh: v.height, in: v.left >= k.left - 1 && v.right <= k.right + 1 && v.bottom <= k.bottom + 1, ratio: v.width / v.height, over: document.documentElement.scrollWidth <= window.innerWidth + 1, max: window.innerHeight * 0.72 }");
      check(`${tag}: frei: Mindesthöhe 260 px, der Plan füllt die Breite (höchstens 72 % der Bildschirmhöhe) im Seitenverhältnis des Stockwerks`, free.min === "260px" && free.card >= 260 && free.vh >= 140 && free.vh <= free.max + 1 && free.in && Math.abs(free.ratio - 1000 / 688) < 0.02 && free.over, J(free));
      await s.ctx.close();

      const g = await open("&admin=0&plancard=1&dashgrid=1");
      await g.waitFor(drawn);
      await g.page.waitForTimeout(200);
      const fill = await g.ev("const v=r.querySelector('.ag-pl-viewbox').getBoundingClientRect(); const k=r.querySelector('.ag-pl-card'); const q=k.getBoundingClientRect(); const lg=r.querySelector('.ag-pl-legend').getBoundingClientRect(); return { fill: c.hasAttribute('fill'), card: c.offsetHeight, inner: Math.round(q.height), vh: v.height, ratio: v.width / v.height, fits: v.top >= q.top && lg.bottom <= q.bottom + 1 && k.scrollHeight <= k.clientHeight + 1, over: document.documentElement.scrollWidth <= window.innerWidth + 1 }");
      check(`${tag}: im Raster (440 px hoch): die Karte füllt die Höhe, der Plan passt mit Kopf und Legende hinein, im Seitenverhältnis`, fill.fill && fill.card === 440 && fill.inner === 440 && fill.vh >= 140 && fill.fits && Math.abs(fill.ratio - 1000 / 688) < 0.03 && fill.over, J(fill));
      await g.page.screenshot({ path: `${outDir}plancard-grid-${lang}-${mobile ? "mobile" : "desktop"}.png` });
      check(`${tag}: im Raster keine Fehler in der Konsole`, g.errors.length === 0, g.errors.join(" | "));
      await g.ctx.close();
    }

    // ----- Nicht freigegeben: ruhige Meldung, kein Plan, kein Bild, kein Fehler -----
    {
      const s = await open("&admin=0");
      check(`${tag}: nicht freigegeben: eine ruhige Meldung statt des Plans`, await s.waitFor(`const m=r.querySelector('.ag-plc-hidden'); return !!m && m.textContent.includes(${J(t.hidden)}) && !r.querySelector('.ag-pl-stage') && !r.querySelector('.ag-pl-strip')`));
      const quiet = await s.page.evaluate(() => ({ images: window.__planImageFetches || 0, calls: window.__calls.map((c) => c.type) }));
      check(`${tag}: nicht freigegeben: kein Bild wird geholt, kein Fehler in der Konsole, Mindesthöhe bleibt`, quiet.images === 0 && quiet.calls.every((c) => c === "alarmageddon/plan_view") && s.errors.length === 0 && await s.ev("return c.offsetHeight >= 260"), J([quiet, s.errors]));
      await s.page.screenshot({ path: `${outDir}plancard-hidden-${lang}-${mobile ? "mobile" : "desktop"}.png` });
      // Dieselbe Meldung für eine Entität, die es nicht gibt
      const other = await open("&admin=0&plancard=1&dashentity=alarm_control_panel.gibt_es_nicht");
      check(`${tag}: unbekannte Anlage: dieselbe Meldung`, await other.waitFor("return !!r.querySelector('.ag-plc-hidden')") && (await other.ev("return r.querySelector('.ag-plc-hidden').textContent")) === (await s.ev("return r.querySelector('.ag-plc-hidden').textContent")) && other.errors.length === 0);
      await other.ctx.close();
      // Die Anlage gibt den Plan frei: beim nächsten Nachladen (Sichtbarwerden) steht er da; nimmt sie die Freigabe zurück, verschwindet er wieder
      await s.page.evaluate(() => { window.__sharePlan(true); document.dispatchEvent(new Event("visibilitychange")); });
      check(`${tag}: freigegeben: beim Nachladen erscheint der Plan`, await s.waitFor(drawn));
      await s.page.evaluate(() => { window.__sharePlan(false); document.dispatchEvent(new Event("visibilitychange")); });
      check(`${tag}: Freigabe zurückgenommen: beim Nachladen verschwindet der Plan sofort`, await s.waitFor("return !!r.querySelector('.ag-plc-hidden') && !r.querySelector('.ag-pl-stage')"));
      check(`${tag}: dabei keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
      await s.ctx.close();
    }

    // ----- Administrator: sieht den Plan immer; ohne Freigabe mit Hinweis. Schloss, Messwert, Namen, Titel, ohne Legende -----
    {
      const s = await open("&locks=1&planmeasure=1&monitor=1&dashnames=1&dashlegend=0&dashtitle=Wohnung%20oben");
      await s.waitFor(drawn);
      check(`${tag}: Administrator ohne Freigabe: Plan und Hinweis, dass nur Administratoren ihn sehen`, await s.ev(`return !!r.querySelector('.ag-pl-stage') && (r.querySelector('.ag-plc-admin')?.textContent || '').toLowerCase().includes(${J(t.adminOnly.toLowerCase())})`));
      check(`${tag}: Einstellungen der Karte: Titel, Namen an den Sensoren, ohne Legende`, await s.ev("return r.querySelector('.ag-plc-title').textContent === 'Wohnung oben' && r.querySelectorAll('.ag-pl-mlab').length > 0 && !r.querySelector('.ag-pl-legend')"));
      await s.ev("const b=[...r.querySelectorAll('[data-pv=\"floor\"]')].find((x) => x.dataset.id === 'fl_aaaaaaaa0002'); if (!b.classList.contains('on')) b.click(); return 1");
      await s.waitFor("return !!r.querySelector('[data-pv=\"mark\"][data-entity=\"lock.haustuer\"]')");
      await s.tap('[data-pv="mark"][data-entity="lock.haustuer"]');
      await s.waitFor("return !!r.querySelector('.ag-pl-tip')");
      const lockTip = await s.ev("const x=r.querySelector('.ag-pl-tip'); return { lines: [...x.querySelectorAll('.ag-pl-tipline')].map((l) => l.textContent.replace(/\\s+/g, ' ').trim()), btns: x.querySelectorAll('.ag-btn, [data-act]').length, icon: !!r.querySelector('[data-pv=\"mark\"][data-entity=\"lock.haustuer\"] .ag-lk') }");
      check(`${tag}: Schloss: das gezeichnete Schloss, im Mini-Fenster der Zustand "${t.locked}" und die Batterie`, lockTip.icon && lockTip.lines[0].startsWith(t.state) && lockTip.lines[0].includes(t.locked) && lockTip.lines.some((l) => l.startsWith(t.battery) && l.includes("64")) && lockTip.btns === 0, J(lockTip));
      await s.page.evaluate(() => window.__setState("lock.haustuer", "unlocked"));
      check(`${tag}: entriegelt: das Mini-Fenster und die Farbe folgen`, await s.waitFor(`return r.querySelector('.ag-pl-tip .ag-pl-tipline').textContent.includes(${J(t.unlocked)}) && / warn /.test(r.querySelector('[data-pv="mark"][data-entity="lock.haustuer"]').className)`));
      await s.ev("r.querySelector('.ag-pl-tip [data-pv=\"tip-close\"]').click(); return 1");
      await s.tap('[data-pv="mark"][data-entity="sensor.kuehlschrank_temperatur"]');
      await s.waitFor("return !!r.querySelector('.ag-pl-tip [data-pl-tipval]')");
      const val = await s.ev("const x=r.querySelector('.ag-pl-tip'); return { mark: r.querySelector('[data-pv=\"mark\"][data-entity=\"sensor.kuehlschrank_temperatur\"] [data-pl-val]').textContent, val: x.querySelector('[data-pl-tipval]').textContent, lines: [...x.querySelectorAll('.ag-pl-tipline')].map((l) => l.textContent.replace(/\\s+/g, ' ').trim()), rules: x.querySelectorAll('.ag-pl-tiprules, .ag-pl-tiprule, .ag-btn, [data-act]').length }");
      check(`${tag}: Messwert: der Wert im Rahmen, im Mini-Fenster Wert und "Aktualisiert", keine Regeln der Überwachung`, /^5[.,]4 °C$/.test(val.mark) && /^5[.,]4 °C$/.test(val.val) && val.lines[0].startsWith(t.value) && val.lines.some((l) => l.startsWith(t.updated)) && val.rules === 0, J(val));
      check(`${tag}: Administrator: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
      await s.ctx.close();
    }

    // ----- Stockwerk mit 3D-Modell (Review SEC-20): die Karte bekommt davon nur, was sie braucht, und eine gemerkte Ansicht bleibt gültig -----
    {
      const s = await open("&admin=0&plancard=1");
      await s.waitFor(drawn);
      const base = "|2d|10,40,1000"; // plan.js viewSig: Darstellung und Blickwinkel des Modells
      await s.page.evaluate(([key, b]) => {
        localStorage.setItem(key, JSON.stringify({ fl_aaaaaaaa0002: { z: 1.5, x: -0.2, y: -0.2, b } }));
        const f = window.__sampleFloors();
        f[1].model = { on: true, std: "2d", cam: { a: 10, t: 40, z: 1000 }, links: [["binary_sensor.weg", 100, 100]], scale: [0, 0, 500, 0, 600] };
        window.__setPlans(f);
      }, [PREF, base]);
      // Neue Karte auf derselben Seite: sie liest die gemerkte Ansicht beim ersten Laden
      await s.page.evaluate(() => { const c = document.querySelector("alarmageddon-plan-card"); const n = document.createElement("alarmageddon-plan-card"); n.setConfig(c._config); n.hass = c._hass; c.replaceWith(n); });
      await s.waitFor(drawn);
      await s.ev("const b=[...r.querySelectorAll('[data-pv=\"floor\"]')].find((x) => x.dataset.id === 'fl_aaaaaaaa0002'); if (!b.classList.contains('on')) b.click(); return 1");
      await s.waitFor("return r.querySelector('.ag-pl-strip [data-pv=\"floor\"].on')?.dataset.id === 'fl_aaaaaaaa0002'");
      const model = await s.ev("return c._view.floors[1].model");
      check(`${tag}: 3D-Modell: die Karte bekommt nur Schalter, Darstellung und Blickwinkel, nie Verknüpfungen oder Korrekturen`, J(model) === J({ on: true, std: "2d", cam: { a: 10, t: 40, z: 1000 } }), J(model));
      const seen = await viewOf(s);
      check(`${tag}: 3D-Modell: eine auf diesem Gerät gemerkte Ansicht gilt weiter`, Math.abs(seen.z - 1.5) < 0.02, J(seen));
      check(`${tag}: 3D-Modell: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
      await s.ctx.close();
    }

    // ----- Nachladen und Verbindung: ein Fehler ersetzt nie, was schon geladen ist; ein geänderter Plan erscheint -----
    {
      const s = await open("&admin=0&plancard=1");
      await s.waitFor(drawn);
      const reload = () => s.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      const n0 = await s.page.evaluate(() => window.__calls.length);
      await s.page.evaluate(() => { window.__planViewFail = { keep: true, error: 3 }; });
      await reload();
      await s.page.waitForFunction((n) => window.__calls.length > n, n0);
      await s.page.waitForTimeout(150);
      check(`${tag}: Verbindung weg: der Plan bleibt stehen, keine Meldung`, await s.ev("return !!r.querySelector('.ag-pl-stage .ag-pl-mk') && !r.querySelector('.ag-plc-error, .ag-plc-hidden, .ag-toast')"));
      await s.page.evaluate(() => { window.__planViewFail = { keep: true, error: Object.assign(new Error("kaputt"), { code: "unknown_error" }) }; });
      await reload();
      await s.page.waitForTimeout(250);
      check(`${tag}: anderer Fehler beim Nachladen: der Plan bleibt stehen`, await s.ev("return !!r.querySelector('.ag-pl-stage .ag-pl-mk') && !r.querySelector('.ag-plc-error, .ag-plc-hidden')"));
      // Der Plan ändert sich (im Panel umbenannt): beim nächsten Nachladen steht der neue Name da
      await s.page.evaluate(() => { window.__planViewFail = null; const f = window.__sampleFloors(); f[2].name = "Carport"; window.__setPlans(f); });
      await reload();
      check(`${tag}: geänderter Plan: beim Nachladen erscheint das umbenannte Stockwerk`, await s.waitFor("return [...r.querySelectorAll('.ag-pl-strip [data-pv=\"floor\"]')].some((b) => b.title === 'Carport')"));
      // Ohne Plan: neutrale Meldung
      await s.page.evaluate(() => window.__setPlans([]));
      await reload();
      check(`${tag}: Anlage ohne Plan: neutrale Meldung`, await s.waitFor(`const m=r.querySelector('.ag-plc-empty'); return !!m && m.textContent.includes(${J(t.empty)}) && !r.querySelector('.ag-pl-stage')`));
      check(`${tag}: beim Nachladen keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
      await s.ctx.close();

      // Review PERF-28: scheitert das Laden eines Moduls einmal (Netz weg, Home Assistant startet neu), lädt der nächste Versuch es neu
      {
        const ctx = await browser.newContext(size);
        const page = await ctx.newPage();
        let blocked = true;
        await page.route(/\/plan\.js/, (route) => (blocked ? route.abort() : route.continue()));
        const o = await open("&admin=0&plancard=1", ctx);
        await o.waitFor("return c._fails >= 1");
        blocked = false;
        await o.ev("return c._load().then(() => 1)");
        check(`${tag}: ein einmal gescheitertes Laden der Module: der nächste Versuch zeichnet den Plan, ohne Fehlermeldung`, await o.waitFor(`${drawn} && !r.querySelector('.ag-plc-error')`), J(await o.ev("return { fails: c._fails, error: !!r.querySelector('.ag-plc-error') }")));
        await ctx.close();
      }

      // Beim ersten Laden ohne Verbindung: die Ladeanzeige (nie eine Fehlermeldung), danach der Plan
      const ctx = await browser.newContext(size);
      const page = await ctx.newPage();
      await page.addInitScript(() => { window.__planViewFail = { keep: true, error: 3 }; });
      const first = await open("&admin=0&plancard=1", ctx);
      await first.page.waitForTimeout(300);
      check(`${tag}: erstes Laden ohne Verbindung: nur die Ladeanzeige, kein Text "Lädt", keine Fehlermeldung`, await first.ev("const w=r.querySelector('.ag-plc-wait'); return !!w && w.textContent.trim() === '' && !!w.getAttribute('aria-label') && !r.querySelector('.ag-plc-error, .ag-plc-hidden')"));
      await first.page.evaluate(() => { window.__planViewFail = null; });
      check(`${tag}: die Verbindung ist zurück: die Karte fragt von selbst wieder und zeichnet den Plan`, await first.waitFor(drawn, 9000));
      await ctx.close();
    }
  }
}
await browser.close();
done();
