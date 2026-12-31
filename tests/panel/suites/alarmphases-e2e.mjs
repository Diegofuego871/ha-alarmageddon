// 2.46.0 (Wunsch des Nutzers 2026-12-31, Mockup alarm-ansicht-v1, Variante A): die Alarmansicht im Protokoll zeigt die Phasen mit Namen (Band über der Grafik,
// eine Spalte je Phase), der Kopf sagt "Alarm" oder "Kein Alarm, rechtzeitig deaktiviert", Töne heissen nach Art und Klang, Ansprechen und Ruhe sind ein Eintrag.
import { check, done, launch, open, outDir } from "../lib.mjs";

const J = JSON.stringify;
const T = {
  de: { entry: "Eingangsverzögerung", main: "Alarm", report: "Stiller Alarm", early: "Kein Alarm, rechtzeitig deaktiviert", noEarly: "Kein Alarm", off: "Deaktiviert von Leo", offPlain: "Deaktiviert", ack: "Quittiert von Lena", ended: "Beendet",
    pre: "Voralarm (Warnung)", siren: "Alarmton (Sirene)", gone: "Alarmton · Eigener Ton gelöscht", sent: "Meldung gesendet", open: "1 min 35 s offen", lang: "29 s lang angesprochen", end: "angesprochen bis zum Ende", cover: "Öffnen", noAlarm: "es gab keinen Alarm", took: "dauerte 30 s", since: "läuft seit", csv: "Aktion: Voralarm (Warnung) auf", hand: "Alarm von Hand ausgelöst", start: "Beginn" },
  en: { entry: "Entry delay", main: "Alarm", report: "Silent alarm", early: "No alarm, disarmed in time", noEarly: "No alarm", off: "Disarmed by Leo", offPlain: "Disarmed", ack: "Acknowledged by Lena", ended: "Ended",
    pre: "Pre-alarm (Warning)", siren: "Alarm sound (Siren)", gone: "Alarm sound · Own sound deleted", sent: "Notification sent", open: "open for 1 min 35 s", lang: "active for 29 s", end: "active until the end", cover: "Open", noAlarm: "there was no alarm", took: "lasted 30 s", since: "running for", csv: "Action: Pre-alarm (Warning) on", hand: "Alarm triggered manually", start: "start" },
};
const DOOR = "binary_sensor.haustuer";
const HALL = "binary_sensor.bewegung_flur";
const LIVING = "binary_sensor.bewegung_wohnzimmer";
const SPEAKER = ["media_player.wohnzimmer"];
const rec = (min, len, sensor, entries, more = {}) => {
  const t0 = Date.now() - min * 60e3;
  const at = (s) => new Date(t0 + s * 1000).toISOString();
  return { id: at(0), start: at(0), end: len === null ? null : at(len), ended_by: len === null ? null : "Leo", mode: "away", sensor, entries: entries.map(([s, e]) => ({ t: at(s), ...e })), ...more };
};
const on = (sensor) => ({ kind: "sensor", sensor, to: "on" });
const off = (sensor) => ({ kind: "sensor", sensor, to: "off" });
const state = (name, more = {}) => ({ kind: "state", state: name, ...more });
const step = (name, more) => ({ kind: "step", step: name, test: false, ...more });
const pre = step("prealarm", { targets: SPEAKER, sound: "warning", phase: "pending" });
const RECORDS = () => [
  // Der gemeldete Fall: Voralarm in der Eingangsverzögerung, rechtzeitig deaktiviert
  rec(10, 24, LIVING, [[-0.3, on(LIVING)], [0, state("pending", { sensor: LIVING })], [0, { kind: "notified", type: "pending" }], [0.1, pre], [3, on(HALL)], [24, state("disarmed", { by: "Leo" })]]),
  // Ein ganzer Alarm; ein Schritt eines Stillen Alarms läuft noch in die Eingangsverzögerung hinein
  rec(20, 192, DOOR, [[0, on(DOOR)], [0, state("pending", { sensor: DOOR })], [0.2, pre], [1, step("action", { action: "light.turn_on", targets: ["light.flur"], phase: "report" })], [12, on(HALL)],
    [30, state("triggered", { sensor: DOOR })], [30, { kind: "notified", type: "triggered" }], [30.1, step("sound", { targets: SPEAKER, sound: "siren" })], [31, step("action", { action: "cover.open_cover", targets: ["cover.wohnzimmer"] })],
    [32, step("sound", { targets: SPEAKER, sound: "custom_aaaaaaaaaaaa" })], [41, off(HALL)], [52, on(LIVING)], [78, off(LIVING)], [95, off(DOOR)], [110, on(LIVING)], [131, off(LIVING)], [192, state("disarmed", { by: "Leo" })]]),
  // Sehr kurze Eingangsverzögerung vor einem langen Alarm: im Band ist kein Platz, auch nicht für das Symbol
  rec(30, 300, DOOR, [[0, on(DOOR)], [0, state("pending", { sensor: DOOR })], [6, state("triggered", { sensor: DOOR })], [300, state("disarmed", { by: "Leo" })]]),
  // Quittiert (die Anlage wird wieder scharf), von Hand ausgelöst
  rec(40, 20, null, [[0, state("triggered")], [20, state("armed_away")]], { ended_by: "Lena", reason: "acknowledged" }),
  // Ohne Deaktivieren beendet, und eine unvollständige Aufzeichnung ohne letzten Wechsel (der Sensor kommt nie zurück: keine erfundene Dauer)
  rec(50, 20, DOOR, [[0, on(DOOR)], [0, state("pending", { sensor: DOOR })], [20, state("armed_away")]], { ended_by: null, reason: "ended" }),
  rec(60, 20, HALL, [[0, on(HALL)], [0, state("triggered", { sensor: HALL })]], { ended_by: null, truncated: true }),
  // Dicht aufeinander folgende kurze Balken, und ein Sensor, der schon vor dem Beginn offen war
  rec(70, 300, HALL, [[0, on(HALL)], [0, state("triggered", { sensor: HALL })], [4, off(HALL)], [12, on(HALL)], [15, off(HALL)], [20, off(DOOR)], [22, on(HALL)], [25, off(HALL)], [290, on(HALL)], [296, off(HALL)], [300, state("disarmed", { by: "Leo" })]]),
];

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const t = T[lang];
    const s = await open(browser, { mobile, lang });
    await s.tap('[data-tab="log"]');
    await s.waitFor("return !!r.querySelector('.ag-inc')");
    await s.sim("window.__moreRecordings = arg; return 1", RECORDS());
    await s.ev("return r.host.log.load().then(() => 1)");
    await s.waitFor("return r.querySelectorAll('.ag-log-pane[data-pane=\"alarms\"] .ag-inc').length >= 5");
    const ids = RECORDS().length;
    for (let i = 0; i < ids; i++) { await s.ev(`const b=r.querySelectorAll('.ag-log-pane[data-pane="alarms"] [data-log=toggle]')[${i}]; if (b.getAttribute('aria-expanded') === 'false') b.click(); return 1`); await s.waitFor(`return r.querySelectorAll('.ag-inc')[${i}].querySelector('.ag-inc-body')`); }
    await s.waitFor(`return r.querySelectorAll('.ag-inc-body').length >= ${ids}`);
    const cards = await s.ev(`return [...r.querySelectorAll('.ag-log-pane[data-pane="alarms"] .ag-inc')].slice(0, ${ids}).map((c) => ({
      alarm: c.dataset.alarm, title: c.querySelector('.ag-inc-text b').textContent.trim(), sub: c.querySelector('.ag-inc-text .ag-t2').textContent, tag: c.querySelector('.ag-tag').textContent.trim(),
      band: [...c.querySelectorAll('.ag-lg-ph')].map((x) => ({ text: x.textContent, title: x.title, l: parseFloat(x.style.left), w: parseFloat(x.style.width) })),
      cols: [...c.querySelectorAll('.ag-seq-ph')].map((p) => { const b = p.getBoundingClientRect(); return { phase: p.dataset.phase, title: p.querySelector('.ag-seq-h b').textContent, sub: p.querySelector('.ag-seq-h small').textContent, l: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width),
        items: [...p.querySelectorAll('.ag-seq-item')].map((i) => ({ title: i.querySelector('b').textContent, sub: i.querySelector('.ag-seq-text small')?.textContent || '', pill: i.querySelector('.ag-zone')?.textContent || '' })) }; }) }))`);
    const [early, full, , acked, ended, cut] = cards;
    check(`${tag}: in der Eingangsverzögerung deaktiviert: der Kopf sagt "${t.early}", nicht "Alarm"`, early.title === t.early && early.alarm === "false" && early.tag === t.off, J([early.title, early.tag]));
    check(`${tag}: ein Alarm heisst "${t.main}"`, full.title === t.main && full.alarm === "true", full.title);
    check(`${tag}: die Phase steht mit Name über ihren Einträgen, danach das Ende mit der Person`, J(early.cols.map((c) => c.title)) === J([t.entry, t.off]) && J(full.cols.map((c) => c.title)) === J([t.entry, t.main, t.off]), J(full.cols.map((c) => c.title)));
    check(`${tag}: das Ende sagt, dass es keinen Alarm gab; die Phase nennt ihre Dauer`, early.cols[1].sub.includes(t.noAlarm) && full.cols[0].sub.includes(t.took), J([early.cols[1].sub, full.cols[0].sub]));
    const tones = early.cols[0].items.map((i) => i.title);
    check(`${tag}: der Voralarm heisst "${t.pre}", nie Alarmton (Meldung des Nutzers)`, tones.includes(t.pre) && !tones.some((x) => x.includes(t.siren.split(" (")[0])), J(tones));
    const main = full.cols[1].items;
    check(`${tag}: im Alarm stehen Alarmton mit Klang, gelöschter eigener Ton und die Aktion in Worten`, main.some((i) => i.title === t.siren) && main.some((i) => i.title.startsWith(t.gone)) && main.some((i) => i.title === t.cover), J(main));
    check(`${tag}: Meldung und Art getrennt`, main[0].title === t.sent && main[0].sub.length > 2, J(main[0]));
    const all = full.cols.flatMap((c) => c.items);
    check(`${tag}: Ansprechen und Ruhe sind ein Eintrag mit Dauer (Tür offen, Bewegung angesprochen)`, all.some((i) => i.sub === t.open) && all.some((i) => i.sub === t.lang) && all.length === 10 && early.cols[0].items.filter((i) => i.sub === t.end).length === 2, J(all));
    check(`${tag}: ein Schritt eines Stillen Alarms nennt seine eigene Phase`, full.cols[0].items.filter((i) => i.pill).map((i) => i.pill).join() === t.report, J(full.cols[0].items));
    check(`${tag}: das Band zeigt beide Phasen lückenlos, der volle Text steht im Tooltip`, full.band.length === 2 && full.band[0].title.startsWith(t.entry) && full.band[1].title.startsWith(t.main) && Math.abs(full.band[0].l + full.band[0].w - full.band[1].l) < 0.2 && Math.abs(full.band[1].l + full.band[1].w - 100) < 0.2, J(full.band));
    check(`${tag}: quittiert: "${t.ack}"; von Hand ausgelöst steht bei der Phase`, acked.tag === t.ack && acked.cols.at(-1).title === t.ack && acked.cols[0].sub.includes(t.hand), J(acked));
    check(`${tag}: ohne Deaktivieren beendet: "${t.noEarly}" und "${t.ended}"`, ended.title === t.noEarly && ended.tag === t.ended, J([ended.title, ended.tag]));
    check(`${tag}: unvollständige Aufzeichnung: sichtbares Ende, aber keine Aussage "bis zum Ende"`, cut.cols.length === 2 && cut.cols[1].title === t.offPlain && cut.cols[0].items[0].sub !== t.end, J(cut));
    if (mobile) check(`${tag}: Phasen untereinander`, full.cols[1].y > full.cols[0].y && full.cols[1].l === full.cols[0].l, J(full.cols.map((c) => [c.l, c.y])));
    else check(`${tag}: Phasen nebeneinander, gleich breit, über die ganze Karte`, full.cols.every((c) => c.y === full.cols[0].y && Math.abs(c.w - full.cols[0].w) <= 1) && full.cols[2].l > full.cols[1].l, J(full.cols.map((c) => [c.l, c.y, c.w])));
    const fit = await s.ev(`const bad=[]; for (const p of r.querySelectorAll('.ag-lg-ph')) { const b=p.getBoundingClientRect(); for (const x of p.querySelectorAll('svg, b')) { const c=x.getBoundingClientRect(); if (c.top < b.bottom - 2 && c.right > b.right + 1) bad.push(x.tagName + x.textContent); } }
      for (const a of r.querySelectorAll('.ag-lg-axis')) { const b=[...a.children].map((x) => x.getBoundingClientRect()).filter((x) => x.width); for (let i=1; i<b.length; i++) if (b[i].left < b[i-1].right + 4) bad.push('axis'); }
      for (const x of r.querySelectorAll('.ag-inc-head, .ag-inc-body, .ag-seq-ph, .ag-seq-item, .ag-inc-foot')) if (x.scrollWidth > x.clientWidth + 1) bad.push(x.className); return bad`);
    check(`${tag}: nichts abgeschnitten, kein Überlauf (Text im Band ganz oder gar nicht)`, fit.length === 0 && await s.ev("return document.documentElement.scrollWidth <= window.innerWidth"), J(fit));
    // 2.47.0: der Abstand zum Beginn steht am Balken, im Balken oder daneben, nie über einem anderen Balken und nie abgeschnitten
    const bars = await s.ev(`return [...r.querySelectorAll('.ag-inc')].slice(0, ${ids}).map((c) => [...c.querySelectorAll('.ag-lg-plot')].map((p) => { const P=p.getBoundingClientRect(); const B=[...p.querySelectorAll('.ag-lg-bar')];
      return B.map((b) => { const x=b.querySelector('b'); if (!x || !x.getClientRects().length) return null; const t=x.getBoundingClientRect(), k=b.getBoundingClientRect(); const inside=t.left >= k.left && t.right <= k.right;
        const hits=B.some((o) => { const q=o.getBoundingClientRect(); return (o !== b || !inside) && t.left < q.right - 0.5 && t.right > q.left + 0.5; }) || [...p.querySelectorAll('.ag-lg-bar b')].some((o) => { const q=o.getBoundingClientRect(); return o !== x && q.width && t.left < q.right && t.right > q.left; });
        return { text: x.textContent, inside, ok: !hits && t.left >= P.left - 1 && t.right <= P.right + 1 }; }); }))`);
    check(`${tag}: Zeit am Balken wie in der Liste ("${t.start}", "+3 s")`, bars[0][0][0].text === t.start && bars[0][1][0].text === "+3 s" && bars[0][1][0].inside, J(bars[0]));
    check(`${tag}: Zeit an jedem Balken eines ganzen Alarms, kurze Balken daneben`, bars[1].flat().every(Boolean) && bars[1].flat().some((b) => !b.inside) === mobile && bars[1][2][1].text === (mobile ? "+1:50" : "+1 min 50 s"), J(bars[1]));
    check(`${tag}: keine Zeit über einem Balken, einer anderen Zeit oder dem Rand`, bars.flat(2).filter(Boolean).every((b) => b.ok), J(bars.flat(2).filter((b) => b && !b.ok)));
    const packed = bars[bars.length - 1];
    check(`${tag}: dichte kurze Balken: überdecken nichts; war der Sensor schon offen, steht keine Zeit`, packed[0].length === 4 && packed[1][0] === null, J(packed));
    const head = await s.ev("const h=r.querySelector('.ag-inc-head'); const a=h.querySelector('.ag-inc-text').getBoundingClientRect(), b=h.querySelector('.ag-tag').getBoundingClientRect(); return [Math.round(a.width / h.clientWidth * 100), Math.round(b.top - a.bottom)]");
    check(`${tag}: der Titel im Kopf hat Platz${mobile ? ", das Schild steht darunter" : ""}`, head[0] > 60 && (mobile ? head[1] >= 0 : head[1] < 0), J(head));
    const foot = await s.ev("const c=[...r.querySelectorAll('.ag-inc')].find((x) => x.querySelector('.ag-inc-replay')); if (!c) return null; const f=c.querySelector('.ag-inc-foot'); return [...f.children].map((b) => { const x=b.getBoundingClientRect(); return [b.className.includes('replay'), Math.round(x.left), Math.round(x.top), Math.round(x.width)]; })");
    if (foot) check(`${tag}: "Auf dem Plan abspielen" steht unten links, am Handy über die ganze Breite`, foot[0][0] && (mobile ? foot[0][2] < foot[1][2] && foot[0][3] > foot[1][3] * 1.8 : foot[0][2] === foot[1][2] && foot[0][1] < foot[1][1]), J(foot));
    await s.page.screenshot({ path: `${outDir}alarmphases-${lang}-${mobile ? "mobile" : "desktop"}.png`, fullPage: true });
    await s.ev("r.querySelector('.ag-inc').scrollIntoView(); return 1");
    for (const [i, name] of [[0, "early"], [1, "full"]]) await (await s.page.frames().at(-1).$$(".ag-inc"))[i]?.screenshot({ path: `${outDir}alarmphases-${name}-${lang}-${mobile ? "mobile" : "desktop"}.png` });
    // Laufende Eingangsverzögerung: noch kein Alarm
    await s.sim("window.__moreRecordings = arg; return 1", [rec(0.05, null, DOOR, [[0, on(DOOR)], [0, state("pending", { sensor: DOOR })], [0.1, pre]])]);
    await s.ev("return r.host.log.load().then(() => 1)");
    await s.waitFor("return !!r.querySelector('.ag-inc-head .ag-tag.warn')");
    const run = await s.ev("const c=r.querySelector('.ag-inc'); if (!c.querySelector('.ag-inc-body')) c.querySelector('.ag-inc-head').click(); return new Promise((res) => setTimeout(() => { const d=r.querySelector('.ag-inc'); res({ title: d.querySelector('.ag-inc-text b').textContent.trim(), cols: [...d.querySelectorAll('.ag-seq-h')].map((x) => x.textContent) }); }, 200))");
    check(`${tag}: läuft erst die Eingangsverzögerung, heisst der Kopf so, ohne Ende`, run.title === t.entry && run.cols.length === 1 && run.cols[0].includes(t.since), J(run));
    // Der CSV-Export nennt den Ton ebenfalls richtig
    const text = await s.ev("const l=r.host.log; const e={ kind:'step', step:'prealarm', sound:'warning', targets:['media_player.wohnzimmer'], test:false }; return l._text(e, {})");
    check(`${tag}: auch im Export und in der Wiedergabe: "${t.csv} …"`, text.startsWith(t.csv), text);
    check(`${tag}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
