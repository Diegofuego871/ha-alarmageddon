// 1.58.0: Sensoransicht über die Zeitumstellung hinweg. Am Tag der Umstellung im Herbst hat der Tag 25 Stunden: die Tageszeilen über 7 und
// 30 Tage liefen dann in eine Endlosschleife ("Invalid string length"), solange dieser Tag im Zeitraum lag. Die Suiten laufen sonst in UTC
// (CI), wo es keine Umstellung gibt: hier mit fester Zeitzone und fester Uhrzeit, je einmal nach der Umstellung im Herbst und im Frühling.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
for (const [season, time] of [["Herbst (Tag mit 25 Stunden)", "2026-11-03T09:00:00Z"], ["Frühling (Tag mit 23 Stunden)", "2027-04-06T09:00:00Z"]]) {
  for (const mobile of [false, true]) {
    const tag = `${season}/${mobile ? "Handy" : "Desktop"}`;
    const s = await open(browser, { mobile, lang: "de", context: { timezoneId: "Europe/Zurich" }, fixedTime: new Date(time) });
    await s.ev("r.host.sensorView.open('binary_sensor.haustuer'); return 1");
    await s.waitFor("return r.getElementById('ag-sensor').open");
    for (const [hours, rows] of [[168, 7], [720, 30]]) {
      const start = Date.now();
      await s.ev(`r.getElementById('ag-sensor').querySelector('.ag-sv-range [data-hours="${hours}"]').click(); return 1`);
      const ok = await s.waitFor(`return r.getElementById('ag-sensor').querySelectorAll('.ag-sv-chart .sv-track').length === ${rows}`, 8000);
      check(`${tag}: ${rows} Tage: ${rows} Zeilen, die Grafik steht ohne Verzug (${Date.now() - start} ms)`, ok && Date.now() - start < 5000);
      const inside = await s.ev("const d=r.getElementById('ag-sensor'); const t=d.querySelector('.ag-sv-chart .sv-track').getBoundingClientRect(); return [...d.querySelectorAll('.ag-sv-chart rect.sv-on, .ag-sv-chart rect.sv-armed, .ag-sv-chart rect.sv-gone')].every((x) => { const b=x.getBoundingClientRect(); return b.left >= t.left - 1 && b.right <= t.right + 1; })");
      check(`${tag}: ${rows} Tage: kein Balken ragt über die Tageszeile hinaus`, inside);
    }
    check(`${tag}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}

// Review 2026-12-14 (PVIEW-4, -5, -6): Protokoll "Gestern" (auch der Zeitraum der CSV-Ausfuhr), Marken der Zeitachsen (Vorfall-Grafik über 7 Tage,
// Sensoransicht über 24 Stunden) und "Gestern" der Sensoransicht über den Kalender, in Zürich an den Tagen nach der Zeitumstellung
// Das Modul common.js aus dem Panel (gleicher Cache-Buster wie das Panel: dieselbe Instanz)
const COMMON = "const l=[...document.querySelectorAll('link[rel=modulepreload]')].map((e) => e.href).find((n) => n.includes('/common.js')); const u=l || performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/common.js')); return import(u)";
for (const [season, time, hours] of [["Herbst", "2026-10-26T09:00:00Z", 25], ["Frühling", "2026-03-30T09:00:00Z", 23]]) {
  const s = await open(browser, { lang: "de", context: { timezoneId: "Europe/Zurich" }, fixedTime: new Date(time) });
  const y = await s.ev("r.host.log.range = 'yesterday'; const [lo, hi] = r.host.log.window(); const a=new Date(lo), b=new Date(hi); return { h: (hi - lo) / 36e5, lo: [a.getDate(), a.getHours()], hi: [b.getDate(), b.getHours()] }");
  check(`${season}: Protokoll "Gestern" ist der ganze Sonntag (${hours} Stunden, 00:00 bis 00:00)`, y.h === hours && y.lo[1] === 0 && y.hi[1] === 0 && y.hi[0] - y.lo[0] === 1, JSON.stringify(y));
  check(`${season}: der Text des Zeitraums nennt einen einzigen Tag`, await s.ev("return !/–/.test(r.host.log._rangeText())"), await s.ev("return r.host.log._rangeText()"));
  const days = await s.ev(`return (async () => { const m = await (async () => { ${COMMON} })(); const t1 = Date.now(); const t0 = t1 - 7 * 864e5; return m.localTicks(t0, t1, 864e5).map((t) => { const d = new Date(t); return [d.getDate(), d.getHours(), d.getMinutes()]; }); })()`);
  check(`${season}: Tagesmarken über 7 Tage: je Tag eine, alle um 00:00, kein Tag doppelt`, days.length === 7 && days.every((d) => d[1] === 0 && d[2] === 0) && new Set(days.map((d) => d[0])).size === 7, JSON.stringify(days));
  const two = await s.ev(`return (async () => { const m = await (async () => { ${COMMON} })(); const t1 = Date.now(); const t0 = t1 - 2 * 864e5; return m.localTicks(t0, t1, 2 * 36e5).map((t) => new Date(t).getHours()); })()`);
  check(`${season}: Marken alle 2 Stunden liegen auch nach der Umstellung auf geraden Stunden`, two.length >= 20 && two.every((h) => h % 2 === 0), JSON.stringify(two));
  await s.ev("r.host.sensorView.open('binary_sensor.haustuer'); return 1");
  await s.waitFor("return r.getElementById('ag-sensor').open && !!r.getElementById('ag-sensor').querySelector('.ag-sv-chart line.sv-tick')", 8000);
  const ticks = await s.ev("return [...r.getElementById('ag-sensor').querySelectorAll('.ag-sv-chart text')].map((t) => t.textContent).filter((t) => /^\\d\\d:\\d\\d$/.test(t))");
  check(`${season}: Sensoransicht 24 Stunden: Marken auf runden Ortszeiten (alle 3 Stunden)`, ticks.length >= 6 && ticks.every((t) => Number(t.slice(0, 2)) % 3 === 0 && t.endsWith(":00")), JSON.stringify(ticks));
  check(`${season}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}
await browser.close();
done();
