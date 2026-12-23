// Protokoll während eines Alarms (2.40.0, Review PERF-09): der Server schickt nur den laufenden Alarm (`running`), das Panel setzt ihn vor die
// abgeschlossenen, die es schon hat. Zusammengesetzt ist es immer genau der ganze Stand; ein Server von vorher (nach einem Update, vor dem Neustart)
// bekommt das neue Feld nie zu sehen. Je Sprache, Desktop und Handy.
import { check, done, launch, open } from "../lib.mjs";

const J = JSON.stringify;
const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const s = await open(browser, { mobile, lang, tab: "log", query: "&alarm=open" });
    await s.waitFor("return !!r.host.log.systems && r.querySelectorAll('.ag-inc').length === 2", 8000);
    // Der Takt läuft bei einem laufenden Alarm jede Sekunde; hier fragt nur der Test
    const load = () => s.ev("return r.host.log.load().then(() => { clearTimeout(r.host.log._timer); return 1; })");
    const last = () => s.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/log').slice(-1)[0]");
    // Verglichen wird der Inhalt; die Reihenfolge der Teile einer Anlage hängt davon ab, welche davon neu kamen
    const same = () => s.ev("const flat = (list) => JSON.stringify(list.map((x) => Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)))); return r.host._hass.callWS({ type: 'alarmageddon/log' }).then((full) => flat(full.systems) === flat(r.host.log.systems))");
    const steps = () => s.ev("return r.querySelectorAll('.ag-inc')[0].querySelectorAll('.ag-seq-item').length");
    const more = (sensor) => s.sim("window.__runningMore = [...(window.__runningMore || []), { t: new Date().toISOString(), kind: 'sensor', sensor: arg, to: 'on' }]; return 1", sensor);
    // Was der Nachbau auf die nächste Frage des Panels antwortet
    const reply = () => s.ev("const l = r.host.log; const of = (k) => Object.fromEntries(l.systems.filter((x) => x[k]).map((x) => [x.entry_id, x[k]])); return r.host._hass.callWS({ type: 'alarmageddon/log', rev: l.rev, parts: of('parts'), done: of('done') }).then((x) => Object.keys(x.systems.find((y) => y.entry_id === 'e_haus')))");
    await load();
    check(`${tag}: das Panel nennt den Stand der abgeschlossenen Alarme`, !!(await last())?.done?.e_haus, J(await last()));
    const before = await steps();
    await more("binary_sensor.bewegung_garage");
    const keys = await reply();
    check(`${tag}: bei einem neuen Eintrag kommt nur der laufende Alarm`, keys.includes("running") && !keys.includes("recordings"), J(keys));
    await load();
    check(`${tag}: der neue Eintrag steht im laufenden Alarm, der ältere Alarm bleibt`, await s.waitFor(`return r.querySelectorAll('.ag-inc').length === 2 && r.querySelectorAll('.ag-inc')[0].querySelectorAll('.ag-seq-item').length === ${before + 1}`), `${before} -> ${await steps()}`);
    check(`${tag}: zusammengesetzt ist es genau der ganze Stand`, (await same()) === true);
    await more("binary_sensor.haustuer");
    await load();
    check(`${tag}: auch beim zweiten Eintrag, nichts steht doppelt da`, (await same()) === true && (await steps()) === before + 2 && (await s.ev("return r.host.log.systems.every((x) => !('running' in x)) && r.host.log.systems.find((x) => x.entry_id === 'e_haus').recordings.length === 2")));
    // Ein abgeschlossener Alarm ändert sich (von einem anderen Gerät gelesen oder gelöscht): dann kommt die ganze Liste
    await s.sim("window.__moreRecordings = [{ id: '2026-01-02T10:00:00+00:00', start: '2026-01-02T10:00:00+00:00', end: '2026-01-02T10:01:00+00:00', ended_by: 'Lena', mode: 'away', sensor: 'binary_sensor.haustuer', entries: [] }]; return 1");
    check(`${tag}: ändert sich ein abgeschlossener, kommt die ganze Liste`, (await reply()).includes("recordings"));
    await load();
    check(`${tag}: und das Panel zeigt sie`, (await same()) === true && (await s.ev("return r.host.log.systems.find((x) => x.entry_id === 'e_haus').recordings.length")) === 3);
    // Der laufende Alarm allein, aber dem Panel fehlen die abgeschlossenen (kommt nur bei einem Fehler vor): nie zusammensetzen, alles neu holen
    await s.ev("r.host.log.systems = r.host.log.systems.map(({ recordings, ...x }) => x); return 1");
    await s.sim("const real = window.__runningMore; window.__runningMore = [...real, { t: new Date().toISOString(), kind: 'sensor', sensor: 'binary_sensor.fenster_bad', to: 'on' }]; return 1");
    await load();
    check(`${tag}: ohne die abgeschlossenen wird nichts zusammengesetzt`, await s.ev("return r.host.log.rev === null && r.host.log.systems.every((x) => !x.recordings)"));
    await load();
    check(`${tag}: der nächste Abruf holt alles`, !("done" in (await last())) && (await same()) === true);
    check(`${tag}: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();

    // ----- Server von vorher: er kennt `done` nicht und lehnte es ab -----
    const o = await open(browser, { mobile, lang, tab: "overview", query: "&alarm=open" });
    await o.sim("window.__oldLog = true; return 1");
    await o.tap('[data-tab="log"]');
    await o.waitFor("return !!r.host.log.systems && r.querySelectorAll('.ag-inc').length === 2", 8000);
    await o.sim("window.__runningMore = [{ t: new Date().toISOString(), kind: 'sensor', sensor: 'binary_sensor.haustuer', to: 'on' }]; return 1");
    await o.ev("return r.host.log.load().then(() => 1)");
    const asked = await o.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/log')");
    check(`${tag}: ein Server ohne \`done\` bekommt das Feld nie, das Protokoll geht wie bisher`, asked.length >= 2 && asked.every((c) => !("done" in c)) && asked.slice(-1)[0].parts && (await o.ev("return r.host.log.error === null && !r.host.log.fails && r.host.log.systems.find((x) => x.entry_id === 'e_haus').recordings[0].entries.length === 6")), J(asked.map((c) => Object.keys(c))));
    check(`${tag}: keine Fehler der Seite (Server von vorher)`, o.errors.length === 0, o.errors.join(" | "));
    await o.ctx.close();
  }
}
await browser.close();
done();
