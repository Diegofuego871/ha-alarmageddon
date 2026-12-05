// 1.128.0: Messwerte auf dem Plan. Ein Messwert der Überwachung steht als Wert im Rahmen auf dem Plan (kein Symbol), ein Tipp öffnet das
// Mini-Fenster mit Wert und "Aktualisiert"; orange, solange eine Regel der Überwachung für ihn ausgelöst ist; im Editor wie jeder Sensor.
import { check, done, launch, open, outDir } from "../lib.mjs";

const HUM = "sensor.keller_luftfeuchtigkeit";
const TEMP = "sensor.kuehlschrank_temperatur";
const J = JSON.stringify;
const T = { de: { value: "Wert", updated: "Aktualisiert", gone: "nicht erreichbar", limit: "Grenzwert", limits: "Grenzwerte", out: "ausgelöst", ok: "in Ordnung", off: "aus", above: "über 8 °C", more: "+1 weitere" },
  en: { value: "Value", updated: "Updated", gone: "unavailable", limit: "Limit", limits: "Limits", out: "triggered", ok: "OK", off: "off", above: "above 8 °C", more: "+1 more" } };

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const t = T[lang];
    const s = await open(browser, { mobile, lang, query: "&plan=sample&monitor=1&planmeasure=1", ...(mobile ? {} : { size: { width: 1400, height: 950 } }) });
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-stage .ag-pl-mk')");
    const floorOf = async (id) => { await s.ev(`const b=[...r.querySelectorAll('[data-pv="floor"], [data-pl-floor]')].find((x) => x.dataset.id === ${J(id)}); if (b) b.click(); return 1`); };
    const mark = (id) => s.ev(`const b=r.querySelector('.ag-pl-stage [data-pv="mark"][data-entity="${id}"]'); if(!b) return null; const c=getComputedStyle(b); const q=b.getBoundingClientRect(); return { text: b.querySelector('[data-pl-val]')?.textContent || '', svg: !!b.querySelector('svg'), cls: b.className, w: Math.round(q.width), h: Math.round(q.height), border: c.borderTopWidth !== '0px' && c.borderTopStyle !== 'none', label: b.getAttribute('aria-label') }`);

    // ----- Erdgeschoss: Temperatur des Kühlschranks -----
    await s.waitFor(`return !!r.querySelector('.ag-pl-stage [data-pv="mark"][data-entity="${TEMP}"]') || !!r.querySelector('.ag-pl-floors, [data-pv="floor"]')`);
    if (!(await mark(TEMP))) await floorOf("fl_aaaaaaaa0002");
    await s.waitFor(`return !!r.querySelector('.ag-pl-stage [data-pv="mark"][data-entity="${TEMP}"]')`);
    const m1 = await mark(TEMP);
    check(`${tag}: der Messwert steht als Wert im Rahmen auf dem Plan, ohne Symbol`, /^5[.,]4 °C$/.test(m1.text) && !m1.svg && m1.border && m1.cls.includes("val") && m1.w > m1.h && m1.label.includes("5"), J(m1));
    await s.page.screenshot({ path: `${outDir}planmeasure-${lang}-${mobile ? "mobile" : "desktop"}.png` });
    check(`${tag}: ohne Tipp ist kein Mini-Fenster da`, await s.ev("return !r.querySelector('.ag-pl-tip')"));
    await s.tap(`.ag-pl-stage [data-pv="mark"][data-entity="${TEMP}"]`);
    await s.waitFor("return !!r.querySelector('.ag-pl-tip')");
    const tip = await s.ev("const x=r.querySelector('.ag-pl-tip'); return { name: x.querySelector('b').textContent, lines: [...x.querySelectorAll('.ag-pl-tipline')].map((l) => l.textContent.replace(/\\s+/g, ' ').trim()), val: x.querySelector('[data-pl-tipval]')?.textContent || '', upd: x.querySelector('[data-pl-tipupd]')?.textContent || '', open: !!x.querySelector('[data-act=\"more\"]') }");
    check(`${tag}: das Mini-Fenster nennt den aktuellen Wert und wann er aktualisiert wurde, mit "Öffnen"`, tip.name.includes("Kühlschrank") && /^5[.,]4 °C$/.test(tip.val) && tip.upd.length > 0 && tip.lines.some((l) => l.startsWith(t.value)) && tip.lines.some((l) => l.startsWith(t.updated)) && tip.open, J(tip));
    await s.page.screenshot({ path: `${outDir}planmeasure-tip-${lang}-${mobile ? "mobile" : "desktop"}.png` });

    // ----- Neuer Wert: Rahmen und Fenster folgen -----
    await s.sim(`window.__setState("${TEMP}", "6.8", { device_class: "temperature", unit_of_measurement: "°C", friendly_name: "Kühlschrank Temperatur" })`);
    check(`${tag}: ein neuer Wert erscheint im Rahmen`, await s.waitFor(`return /^6[.,]8 °C$/.test(r.querySelector('.ag-pl-stage [data-pv="mark"][data-entity="${TEMP}"] [data-pl-val]')?.textContent || '')`, 8000), J(await mark(TEMP)));
    await s.ev("r.querySelector('.ag-pl-tip [data-pv=\"tip-close\"]')?.click(); return 1");

    // ----- Regel der Überwachung ausgelöst: orange, nie rot -----
    // Grenzwert im Mini-Fenster (1.140.0, Wunsch des Nutzers 2026-12-04): die Regel mit ihrer Grenze für diesen Sensor und ihrem Zustand
    const tipRules = () => s.ev("const x=r.querySelector('.ag-pl-tip [data-pl-tiprules]'); if(!x) return null; return { head: x.querySelector('.ag-pl-tiprhd').textContent, rows: [...x.querySelectorAll('.ag-pl-tiprule')].map((b) => ({ name: b.querySelector('b').textContent, tag: b.querySelector('.ag-tag').textContent, lim: b.querySelector('.ag-pl-tiprlim').textContent, rule: b.dataset.rule })), more: x.querySelector('.ag-pl-tipmore')?.textContent || '' }");
    await s.tap(`.ag-pl-stage [data-pv="mark"][data-entity="${TEMP}"]`);
    await s.waitFor("return !!r.querySelector('.ag-pl-tip')");
    const one = await tipRules();
    check(`${tag}: eine Regel: "${t.limit}" mit Name, Grenze "${t.above}" und Zustand "${t.ok}"`, one && one.head === t.limit && one.rows.length === 1 && one.rows[0].name === "Kühlschrank zu warm" && one.rows[0].lim === t.above && one.rows[0].tag === t.ok && !one.more, J(one));
    await s.ev("r.querySelector('.ag-pl-tip [data-pv=\"tip-close\"]')?.click(); return 1");
    check(`${tag}: ein Sensor ohne Regel hat keinen Abschnitt Grenzwert, ein Ja/Nein-Sensor in einer Regel zeigt die Bedingung`, await s.ev(`const p=r.host.plan; return p._tipRulesHtml(${J(HUM)}) === '' && p.tipRules('binary_sensor.garagentor')[0]?.limit.length > 3`));
    await s.sim(`window.__systems[0].monitor_active = { ...(window.__systems[0].monitor_active || {}), m_kuehl: { since: new Date().toISOString(), entity_id: "${TEMP}" } }`);
    await s.frame.evaluate(() => document.querySelector("alarmageddon-panel")._fetch());
    check(`${tag}: mit ausgelöster Regel ist der Rahmen orange wie die Überwachung (seit 1.135.0 Klasse rule, nie die Farbe der Bewegung, nie rot)`, await s.waitFor(`const c=r.querySelector('.ag-pl-stage [data-pv="mark"][data-entity="${TEMP}"]')?.className || ''; return / rule /.test(' ' + c + ' ') && !/ warn /.test(' ' + c + ' ') && !/ alarm /.test(' ' + c + ' ')`), J(await mark(TEMP)));
    await s.tap(`.ag-pl-stage [data-pv="mark"][data-entity="${TEMP}"]`);
    await s.waitFor("return !!r.querySelector('.ag-pl-tip')");
    const fired = await tipRules();
    check(`${tag}: ausgelöste Regel: Zustand "${t.out}", orange hinterlegt`, fired && fired.rows[0].tag === t.out && await s.ev("return r.querySelector('.ag-pl-tip .ag-pl-tiprule').classList.contains('out')"), J(fired));
    // ----- Ausgelöste Regel antippen (1.146.0, Wunsch des Nutzers 2026-12-05): zum laufenden Vorfall im Protokoll statt zu den Einstellungen -----
    const backToPlan = async () => {
      await s.ev("r.host._tab = 'overview'; r.host._render(); return 1");
      await s.waitFor(`return !!r.querySelector('.ag-pl-stage [data-pv="mark"][data-entity="${TEMP}"]')`);
    };
    const openTip = async () => {
      await s.ev("r.querySelector('.ag-pl-tip [data-pv=\"tip-close\"]')?.click(); return 1");
      await s.tap(`.ag-pl-stage [data-pv="mark"][data-entity="${TEMP}"]`);
      await s.waitFor("return !!r.querySelector('.ag-pl-tip .ag-pl-tiprule')");
    };
    const rowAct = () => s.ev("const b=r.querySelector('.ag-pl-tip .ag-pl-tiprule[data-rule=\"m_kuehl\"]'); return { act: b.dataset.act, title: b.title }");
    const go = t.out === "ausgelöst" ? ["Diesen Vorfall im Protokoll zeigen", "Zu dieser Regel gibt es keinen laufenden Vorfall.", "Regel öffnen"] : ["Show this incident in the log", "There is no running incident for this rule.", "Open rule"];
    const act1 = await rowAct();
    check(`${tag}: die Zeile einer ausgelösten Regel führt zum Vorfall ("${go[0]}")`, act1.act === "mon-incident" && act1.title === go[0], J(act1));
    // Ohne Vorfall (die Regel lief schon vor 1.130.0): nie ein Sprung ins Leere, eine Meldung nennt den Weg zur Regel
    await s.tap('.ag-pl-tip .ag-pl-tiprule[data-rule="m_kuehl"]');
    check(`${tag}: ohne laufenden Vorfall: Protokoll › Überwachung mit der Meldung "${go[1]}" und dem Knopf "${go[2]}"`, await s.waitFor(`const x=r.querySelector('.ag-toast'); return r.host._tab === 'log' && r.host.log.pane === 'watch' && !!x && x.querySelector('span').textContent === ${J(go[1])} && x.querySelector('.ag-toast-act')?.textContent === ${J(go[2])}`, 8000), await s.ev("return r.querySelector('.ag-toast')?.textContent || ''"));
    await s.tap(".ag-toast .ag-toast-act");
    check(`${tag}: "${go[2]}" öffnet die Regel in der Überwachung`, await s.waitFor("return r.host._tab === 'config' && r.host._sub === 'actions' && r.host.actions.trigger === 'monitor' && r.host.actions.mon.opened.has('m_kuehl')"));
    await backToPlan();
    // Mit Vorfall: aufgeklappt, im Bild, markiert, gesehen; ein Zeitraum, der ihn ausblendet, gilt diesmal nicht (die gemerkte Wahl bleibt)
    const incId = await s.sim(`const at=(min) => new Date(Date.now() - min * 60e3).toISOString();
      const old=Array.from({ length: 14 }, (_, i) => ({ id: at(600 + i * 90), rule_id: "m_keller", rule: "Keller feucht", entity_id: "${HUM}", sensor: "Keller Luftfeuchtigkeit", kind: "value", unit: "%", limit: "70", start: at(600 + i * 90), end: at(560 + i * 90), reason: "ok", value: "71", value_end: "66", high: 78, low: 66, samples: [[at(600 + i * 90), 71], [at(560 + i * 90), 66]], seen: true }));
      const own={ id: at(700), rule_id: "m_kuehl", rule: "Kühlschrank zu warm", entity_id: "${TEMP}", sensor: "Kühlschrank Temperatur", kind: "value", unit: "°C", limit: "8", start: at(700), end: null, reason: null, value: "8.6", value_end: "", high: 9.4, low: 8.6, samples: [[at(700), 8.6], [at(5), 9.4]], seen: false };
      window.__watch = [...old, own]; window.__watchCalls = []; window.__watchRev = (window.__watchRev || 0) + 1; return own.id`);
    await s.ev("const d=new Date(Date.now() - 40 * 86400e3); const p=(n) => String(n).padStart(2, '0'); r.host.log.range = 'day'; r.host.log.from = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; r.host.log.shownWatch = 3; return 1");
    await openTip();
    await s.tap('.ag-pl-tip .ag-pl-tiprule[data-rule="m_kuehl"]');
    check(`${tag}: mit laufendem Vorfall: Protokoll › Überwachung, der Vorfall ist aufgeklappt`, await s.waitFor(`return r.host._tab === 'log' && r.host.log.pane === 'watch' && r.host.log.watchOpen.has(${J(incId)}) && !!r.querySelector('.ag-wt.open[data-wt="${incId}"] .ag-inc-body')`, 8000), await s.ev("return { tab: r.host._tab, pane: r.host.log.pane, open: [...r.host.log.watchOpen], cards: r.querySelectorAll('.ag-wt').length }").then(J));
    await s.page.waitForTimeout(600);
    const seenAt = await s.ev(`const el=r.querySelector('.ag-wt[data-wt="${incId}"]'); const c=r.host._content.getBoundingClientRect(); const q=el.getBoundingClientRect(); const fixed=Math.max(c.top, ...[...r.host._content.querySelectorAll('.ag-stk')].map((x) => x.getBoundingClientRect().bottom));
      return { top: Math.round(q.top), fixed: Math.round(fixed), bottom: Math.round(c.bottom), flash: el.classList.contains('ag-flash'), range: r.host.log.range, pref: r.host._loadPref('logRange', 'none'), select: r.querySelector('[data-log="range"]')?.value || '' }`);
    check(`${tag}: der Vorfall steht im Bild unter den festen Leisten und ist kurz markiert`, seenAt.top >= seenAt.fixed - 1 && seenAt.top < seenAt.bottom - 60 && seenAt.flash, J(seenAt));
    check(`${tag}: ein einzelner Tag vor 40 Tagen hätte ihn ausgeblendet: diesmal gilt "Alle", die gemerkte Wahl bleibt`, seenAt.range === "all" && seenAt.pref !== "all", J(seenAt));
    check(`${tag}: der Vorfall gilt damit als gesehen`, await s.page.waitForFunction((id) => (window.__watchCalls || []).some((c) => c.type === "incident_seen" && c.incident === id && c.seen === true), incId, { timeout: 5000 }).then(() => true, () => false), J(await s.sim("return window.__watchCalls")));
    await s.page.screenshot({ path: `${outDir}planmeasure-incident-${lang}-${mobile ? "mobile" : "desktop"}.png` });
    check(`${tag}: die Markierung endet von selbst`, await s.waitFor(`return !r.querySelector('.ag-wt.ag-flash')`, 5000));
    await backToPlan();
    // Eine Regel, die keinen Vorfall festhält ("Als Vorfall festhalten" aus), öffnet wie bisher die Regel
    await s.sim(`const sys=window.__systems[0]; sys.monitors = sys.monitors.map((m) => m.id === "m_kuehl" ? { ...m, incident: false } : m); return 1`);
    await s.frame.evaluate(() => document.querySelector("alarmageddon-panel")._fetch());
    await s.page.waitForTimeout(300);
    await openTip();
    const act2 = await rowAct();
    check(`${tag}: eine ausgelöste Regel ohne "Als Vorfall festhalten" öffnet weiter die Regel`, act2.act === "mon-rule", J(act2));
    await s.sim(`const sys=window.__systems[0]; sys.monitors = sys.monitors.map((m) => { if (m.id !== "m_kuehl") return m; const { incident, ...rest } = m; return rest; }); window.__watch = []; window.__watchRev = (window.__watchRev || 0) + 1; return 1`);
    await s.ev("r.host.log.range = r.host._loadPref('logRange', '7d'); return 1");
    await s.frame.evaluate(() => document.querySelector("alarmageddon-panel")._fetch());
    await s.page.waitForTimeout(300);
    await s.ev("r.querySelector('.ag-pl-tip [data-pv=\"tip-close\"]')?.click(); return 1");
    // Farbe der Regel (1.144.0, Wunsch des Nutzers 2026-12-05): die Zeile trägt die Farbe der Regel mit Verlauf wie ihre Karte; ohne Farbe wie bisher,
    // ein freier Text als Farbe kommt nie als CSS ins Panel
    const tint = async (color) => {
      await s.sim(`const sys=window.__systems[0]; sys.monitors = sys.monitors.map((m) => m.id === "m_kuehl" ? { ...m, color: ${J(color)} } : m)`);
      await s.frame.evaluate(() => document.querySelector("alarmageddon-panel")._fetch());
      await s.page.waitForTimeout(300);
      await s.ev("r.querySelector('.ag-pl-tip [data-pv=\"tip-close\"]')?.click(); return 1");
      await s.tap(`.ag-pl-stage [data-pv="mark"][data-entity="${TEMP}"]`);
      await s.waitFor("return !!r.querySelector('.ag-pl-tip .ag-pl-tiprule')");
      const got = await s.ev("const b=r.querySelector('.ag-pl-tip .ag-pl-tiprule[data-rule=\"m_kuehl\"]'); const st=getComputedStyle(b); return { cls: b.classList.contains('coloured'), mc: b.style.getPropertyValue('--mc'), bg: st.backgroundImage, style: b.getAttribute('style') || '' }");
      await s.ev("r.querySelector('.ag-pl-tip [data-pv=\"tip-close\"]')?.click(); return 1");
      return got;
    };
    const blue = await tint("#29b6f6");
    check(`${tag}: eine Regel mit Farbe: ihre Zeile im Mini-Fenster trägt die Farbe mit Verlauf`, blue.cls && blue.mc === "#29b6f6" && blue.bg.includes("radial-gradient"), J(blue));
    const evil = await tint("red;position:fixed");
    check(`${tag}: ein freier Text als Farbe kommt nie ins Panel (Zeile ohne Farbe)`, !evil.cls && evil.mc === "" && !evil.style.includes("position") && !evil.bg.includes("gradient"), J(evil));
    const plain = await tint("");
    check(`${tag}: eine Regel ohne Farbe bleibt wie bisher`, !plain.cls && plain.mc === "" && !plain.bg.includes("gradient"), J(plain));
    // Mehrere Regeln am selben Messwert: ausgelöste zuerst, dann laufende, dann ausgeschaltete; höchstens drei, der Rest über "+N weitere"
    await s.sim(`const sys=window.__systems[0]; const leaf=(op, limit) => ({ op: "and", items: [{ kind: "value", entity_id: "${TEMP}", op, limit }] });
      sys.monitors = [...sys.monitors, { id: "m_frost", name: "Frost", enabled: true, hold: 0, margin: 0, remind: 0, tree: leaf("below", 1), steps_out: [], steps_ok: [] },
        { id: "m_aus", name: "Abgeschaltet", enabled: false, hold: 0, margin: 0, remind: 0, tree: leaf("above", 20), steps_out: [], steps_ok: [] },
        { id: "m_warm", name: "Sehr warm", enabled: true, hold: 0, margin: 0, remind: 0, tree: leaf("above", 12), steps_out: [], steps_ok: [] }]; return 1`);
    await s.frame.evaluate(() => document.querySelector("alarmageddon-panel")._fetch());
    await s.page.waitForTimeout(400);
    await s.tap(`.ag-pl-stage [data-pv="mark"][data-entity="${TEMP}"]`);
    await s.waitFor("return !!r.querySelector('.ag-pl-tip [data-pl-tiprules]')");
    const many = await tipRules();
    check(`${tag}: mehrere Regeln: "${t.limits}", ausgelöste zuerst, höchstens drei, ausgeschaltete fallen unter "${t.more}"`, many.head === t.limits && many.rows.length === 3 && many.rows[0].rule === "m_kuehl" && many.rows.every((x) => x.rule !== "m_aus") && many.more === t.more, J(many));
    // "+N weitere" öffnet die Sensoransicht mit dem Reiter "Regeln"
    await s.tap(".ag-pl-tip .ag-pl-tipmore");
    check(`${tag}: "${t.more}" öffnet die Sensoransicht im Reiter Regeln`, await s.waitFor(`return r.host.sensorView.id === ${J(TEMP)} && r.host.sensorView.pane === 'rules'`));
    await s.ev("r.host._closeDialog?.('ag-sensorview'); r.host.sensorView.close?.(); return 1");
    await s.page.keyboard.press("Escape");
    await s.page.waitForTimeout(300);
    // Ein Tipp auf eine Regel führt zur Regel unter Konfiguration › Aktionen › Überwachung
    await s.ev("r.querySelector('.ag-pl-tip [data-pv=\"tip-close\"]')?.click(); return 1");
    await s.tap(`.ag-pl-stage [data-pv="mark"][data-entity="${TEMP}"]`);
    await s.waitFor("return !!r.querySelector('.ag-pl-tip .ag-pl-tiprule')");
    await s.tap('.ag-pl-tip .ag-pl-tiprule[data-rule="m_frost"]');
    check(`${tag}: ein Tipp auf eine Regel öffnet sie in der Überwachung`, await s.waitFor("return r.host._tab === 'config' && r.host._sub === 'actions' && r.host.actions.trigger === 'monitor' && r.host.actions.mon.opened.has('m_frost')"));
    await s.sim(`const sys=window.__systems[0]; sys.monitors = sys.monitors.filter((m) => !['m_frost', 'm_aus', 'm_warm'].includes(m.id)); return 1`);
    await s.ev("r.host._tab = 'overview'; r.host._render(); return 1");
    await s.waitFor(`return !!r.querySelector('.ag-pl-stage [data-pv="mark"][data-entity="${TEMP}"]')`);

    // ----- Nicht erreichbar: grau gestrichelt, kein Wert -----
    await s.sim(`window.__setState("${TEMP}", "unavailable", { device_class: "temperature", unit_of_measurement: "°C", friendly_name: "Kühlschrank Temperatur" })`);
    check(`${tag}: nicht erreichbar: gestrichelt, statt eines Werts ein Strich`, await s.waitFor(`const b=r.querySelector('.ag-pl-stage [data-pv="mark"][data-entity="${TEMP}"]'); return !!b && / gone /.test(' ' + b.className + ' ') && b.querySelector('[data-pl-val]').textContent === '–'`, 8000), J(await mark(TEMP)));
    await s.sim(`window.__setState("${TEMP}", "5.4", { device_class: "temperature", unit_of_measurement: "°C", friendly_name: "Kühlschrank Temperatur" })`);

    // ----- Editor: Messwerte wie Sensoren (Liste, Marke, Form) -----
    if (!mobile) {
      await s.tap('[data-pv="edit"], [data-act="plan-edit"]');
      await s.waitFor("return r.getElementById('ag-planedit').open");
      const ed = await s.ev(`const d=r.getElementById('ag-planedit'); const mk=d.querySelector('[data-pe-mark="${TEMP}"]'); return { mark: !!mk, val: mk?.querySelector('[data-pl-val]')?.textContent || '', text: d.textContent.includes('Kühlschrank') }`);
      check(`${tag}: im Editor steht der Messwert auf dem Plan (als Wert) und in der Liste der Sensoren`, ed.mark && /°C$/.test(ed.val), J(ed));
    }
    check(`${tag}: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
    await s.page.context().close();

    // ----- Zeitpunkt im Mini-Fenster (1.151.0, Wunsch des Nutzers 2026-12-05): von heute nur die Uhrzeit, sonst Datum und Uhrzeit, aus einem
    // früheren Jahr mit Jahr; Sprache wie Home Assistant. Feste Uhrzeit des Browsers: Samstag, 5. Dezember 2026, 17:30 -----
    {
      const w = await open(browser, { mobile, lang, query: "&plan=sample&monitor=1&planmeasure=1", fixedTime: new Date("2026-12-05T17:30:00"), ...(mobile ? {} : { size: { width: 1400, height: 950 } }) });
      await w.tap('[data-list-layout="plan"]');
      await w.waitFor("return !!r.querySelector('.ag-pl-stage .ag-pl-mk')");
      await w.ev(`const b=[...r.querySelectorAll('[data-pv="floor"]')].find((x) => x.dataset.id === "fl_aaaaaaaa0002"); if (b) b.click(); return 1`);
      await w.waitFor(`return !!r.querySelector('.ag-pl-stage [data-pv="mark"][data-entity="${TEMP}"]')`);
      const month = lang === "de" ? "Dez" : "Dec";
      const time = lang === "de" ? "17:15" : "05:15 PM";
      const stamp = async (when) => {
        await w.sim(`window.__setState("${TEMP}", "5.4", { device_class: "temperature", unit_of_measurement: "°C", friendly_name: "Kühlschrank Temperatur" }, new Date(${J(when)}).getTime())`);
        await w.ev("r.host.plan.tip = null; r.host._renderList(); return 1");
        await w.tap(`.ag-pl-stage [data-pv="mark"][data-entity="${TEMP}"]`);
        await w.waitFor("return !!r.querySelector('.ag-pl-tip [data-pl-tipupd]')");
        return w.ev("return r.querySelector('.ag-pl-tip [data-pl-tipupd]').textContent");
      };
      const today = await stamp("2026-12-05T17:15:00");
      check(`${tag}: "Aktualisiert" von heute zeigt nur die Uhrzeit`, today === time, today);
      const yesterday = await stamp("2026-12-04T17:15:00");
      check(`${tag}: "Aktualisiert" von gestern zeigt Datum und Uhrzeit, ohne Jahr`, yesterday.includes("4") && yesterday.includes(month) && yesterday.endsWith(`, ${time}`) && !yesterday.includes("202"), yesterday);
      const lastYear = await stamp("2025-12-03T17:15:00");
      check(`${tag}: "Aktualisiert" aus dem letzten Jahr zeigt Datum mit Jahr und Uhrzeit`, lastYear.includes("3") && lastYear.includes(month) && lastYear.includes("2025") && lastYear.endsWith(`, ${time}`), lastYear);
      // "Letzte Änderung" eines Ja/Nein-Sensors: dieselbe Form (der Nachbau nennt für die Haustür eine Änderung vor fünf Tagen, um 17:30)
      await w.ev("r.host.plan.tip = null; r.host._renderList(); return 1");
      await w.tap('.ag-pl-stage [data-pv="mark"][data-entity="binary_sensor.haustuer"]');
      await w.waitFor("return !!r.querySelector('.ag-pl-tip [data-pl-tipchg]')");
      const changed = await w.ev("return r.querySelector('.ag-pl-tip [data-pl-tipchg]').textContent");
      check(`${tag}: "Letzte Änderung" vor fünf Tagen zeigt Datum und Uhrzeit`, changed.includes("30") && changed.includes("Nov") && changed.endsWith(lang === "de" ? ", 17:30" : ", 05:30 PM"), changed);
      check(`${tag}: Zeitpunkte: keine Fehler in der Konsole`, w.errors.length === 0, w.errors.join(" | "));
      await w.page.context().close();
    }
  }
}
await browser.close();
done();
