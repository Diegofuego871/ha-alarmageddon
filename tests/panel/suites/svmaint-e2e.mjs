// 2.33.0 (Wunsch des Nutzers 2026-12-18): Sensoransicht, Reiter "Gerät": Kapitel "Sensor-Konfiguration" mit einem breiten Knopf (Funktion wie bisher) und
// darunter "Wartungsmeldungen" mit zwei Schaltern, standardmässig an. Ausschalten trägt den Sensor gleich in die Ausnahmen der Meldung ein (gespeichert wird
// nur diese Liste), Einschalten nimmt ihn heraus; ein offener Entwurf der Seite bekommt dieselbe Änderung.
import { check, done, launch, open } from "../lib.mjs";

const J = JSON.stringify;
const DOOR = "binary_sensor.haustuer"; // mit Batterie
const GARAGE = "binary_sensor.garagentor"; // ohne Batterie
const T = {
  de: { cfg: "Sensor-Konfiguration", maint: "Wartungsmeldungen", btn: "In der Konfiguration zeigen", bat: "Batterie schwach", off: "Sensor nicht erreichbar", pill: "Keine Meldung: Batterie schwach", noBat: "Dieser Sensor meldet keine Batterie." },
  en: { cfg: "Sensor configuration", maint: "Maintenance notices", btn: "Show in the configuration", bat: "Low battery", off: "Sensor unreachable", pill: "No notification: Low battery", noBat: "This sensor reports no battery." },
};
const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const t = T[lang];
    const s = await open(browser, { mobile, lang, tab: "overview" });
    const openSensor = async (id) => {
      await s.waitFor(`return !!r.querySelector('[data-act="more"][data-entity="${id}"]')`, 8000);
      await s.tap(`[data-act="more"][data-entity="${id}"]`);
      await s.waitFor("const d=r.getElementById('ag-sensor'); return d.open && !!d.querySelector('.ag-sv-chart svg')", 8000);
      await s.tap('#ag-sensor [data-sv="tab"][data-tab="device"]');
      await s.waitFor("return !!r.querySelector('#ag-sensor [data-sv=\"mnt\"]')", 8000);
    };
    const state = () => s.ev(`const d=r.getElementById('ag-sensor'); const lab=[...d.querySelectorAll('.ag-sv-device > .ag-label')].map((x) => x.textContent.trim());
      const cfg=d.querySelector('[data-sv="config"]'); const cr=cfg?.getBoundingClientRect(), dr=d.querySelector('.ag-sv-device').getBoundingClientRect();
      const sw=[...d.querySelectorAll('[data-sv="mnt"]')].map((b) => ({ kind: b.dataset.kind, on: b.classList.contains('on'), aria: b.getAttribute('aria-checked'), dis: b.disabled, title: b.closest('.ag-setrow').querySelector('b').textContent.trim(), hint: b.closest('.ag-setrow').querySelector('small').textContent.trim() }));
      const order=[...d.querySelectorAll('.ag-sv-device > *')].map((x) => x.matches('.ag-label') ? 'L:' + x.textContent.trim() : x.matches('[data-sv=config]') ? 'BTN' : x.classList.contains('ag-sv-mnt') ? 'MNT' : 'card');
      return { lab, order, sw, btn: cfg ? { text: cfg.querySelector('b').textContent.trim(), chev: !!cfg.querySelector(':scope > svg'), tile: !!cfg.querySelector('.ag-oav svg'), full: Math.abs(cr.width - (dr.width - 2 * parseFloat(getComputedStyle(d.querySelector('.ag-sv-device')).paddingLeft))) < 2, radius: parseFloat(getComputedStyle(cfg).borderTopLeftRadius) } : null,
        saved: { bat: r.host._data.notify.exclude.battery_low.slice(), off: r.host._data.notify.exclude.sensor_unavailable.slice() }, pills: [...d.querySelectorAll('.ag-sv-ex')].map((x) => x.textContent.trim()) }`);

    await openSensor(DOOR);
    let st = await state();
    check(`${tag}: Reiter "Gerät": Kapitel "${t.cfg}" (Knopf) und darunter "${t.maint}" (zwei Schalter), nach "Gerät" und "Überwacht in"`,
      J(st.lab.slice(-2)) === J([t.cfg, t.maint]) && st.order.slice(-4).join(",") === `L:${t.cfg},BTN,L:${t.maint},MNT` && st.sw.length === 2, J(st));
    check(`${tag}: der Knopf ist breit mit Symbolkachel, Text "${t.btn}" und Pfeil, rund 16 px`, st.btn && st.btn.text === t.btn && st.btn.chev && st.btn.tile && st.btn.full && st.btn.radius === 16, J(st.btn));
    check(`${tag}: beide Schalter an (Standard), mit dem Namen der Meldung, nichts ausgenommen`, st.sw.every((x) => x.on && x.aria === "true" && !x.dis) && J(st.sw.map((x) => x.title)) === J([t.bat, t.off]) && st.saved.bat.length === 0 && st.saved.off.length === 0 && st.pills.length === 0, J(st));
    // Ausschalten: gleich gespeichert, nur diese Liste
    await s.tap('#ag-sensor [data-sv="mnt"][data-kind="battery_low"]');
    await s.waitFor(`return r.host._data.notify.exclude.battery_low.includes(${J(DOOR)})`, 4000);
    st = await state();
    check(`${tag}: "${t.bat}" ausgeschaltet: der Sensor steht gleich in den Ausnahmen (gespeichert), die andere Liste bleibt leer, die Pille erscheint`,
      J(st.saved) === J({ bat: [DOOR], off: [] }) && st.sw[0].on === false && st.sw[0].aria === "false" && st.sw[1].on && st.pills.includes(t.pill), J(st));
    check(`${tag}: ausgeschaltet nennt der Hinweis die Ausnahmen der Meldung`, /[Aa]usnahmen|exception/.test(st.sw[0].hint), st.sw[0].hint);
    await s.tap('#ag-sensor [data-sv="mnt"][data-kind="sensor_unavailable"]');
    await s.waitFor(`return r.host._data.notify.exclude.sensor_unavailable.includes(${J(DOOR)})`, 4000);
    st = await state();
    check(`${tag}: auch "${t.off}" ausgeschaltet: beide Listen enthalten den Sensor`, J(st.saved) === J({ bat: [DOOR], off: [DOOR] }) && st.sw.every((x) => !x.on), J(st));
    // Die Seite Meldungen zeigt dieselbe Liste und gilt als ungeändert (kein "ungespeichert")
    const page = await s.ev(`const n=r.host.notify; const d=n.ensureDraft(); const ok=d.exclude.battery_low.includes(${J(DOOR)}) && d.exclude.sensor_unavailable.includes(${J(DOOR)}); const dirty=n.dirtyCount(); n.draft=null; return { ok, dirty }`);
    check(`${tag}: der Entwurf der Seite Meldungen enthält den Sensor und zählt keine Änderung`, page.ok && page.dirty === 0, J(page));
    // Wieder einschalten
    await s.tap('#ag-sensor [data-sv="mnt"][data-kind="battery_low"]');
    await s.waitFor(`return !r.host._data.notify.exclude.battery_low.includes(${J(DOOR)})`, 4000);
    st = await state();
    check(`${tag}: wieder eingeschaltet: der Sensor ist aus der Liste, die Pille "${t.pill}" ist weg`, J(st.saved) === J({ bat: [], off: [DOOR] }) && st.sw[0].on && !st.pills.includes(t.pill), J(st));
    await s.tap('#ag-sensor [data-sv="mnt"][data-kind="sensor_unavailable"]');
    await s.waitFor(`return r.host._data.notify.exclude.sensor_unavailable.length === 0`, 4000);
    // Ein offener Entwurf der Seite bekommt dieselbe Änderung, seine anderen Änderungen bleiben
    await s.ev(`const n=r.host.notify; const d=n.ensureDraft(); d.battery_threshold = 33; return 1`);
    await s.tap('#ag-sensor [data-sv="mnt"][data-kind="battery_low"]');
    await s.waitFor(`return r.host._data.notify.exclude.battery_low.includes(${J(DOOR)})`, 4000);
    const dr = await s.ev(`const n=r.host.notify; const out={ th: n.draft.battery_threshold, ex: n.draft.exclude.battery_low.slice(), dirty: n.dirtyCount() }; n.draft=null; return out`);
    check(`${tag}: ein offener Entwurf behält seine Änderung (Schwelle 33) und bekommt die Ausnahme dazu; nur die Schwelle zählt als Änderung`, dr.th === 33 && J(dr.ex) === J([DOOR]) && dr.dirty === 1, J(dr));
    await s.tap('#ag-sensor [data-sv="mnt"][data-kind="battery_low"]');
    await s.waitFor(`return r.host._data.notify.exclude.battery_low.length === 0`, 4000);

    // Der Knopf tut, was er tat: zeigt den Sensor in Konfiguration › Sensoren
    await s.tap('#ag-sensor [data-sv="config"]');
    await s.waitFor("return !r.getElementById('ag-sensor').open", 4000);
    const where = await s.ev("return { tab: r.host._tab, sub: r.host._sub }");
    check(`${tag}: der Knopf "${t.btn}" führt nach Konfiguration › Sensoren und schliesst die Sensoransicht`, where.tab === "config" && where.sub === "sensors", J(where));
    // Das Blatt des Sensors in der Konfiguration schliesst, dann zurück zur Übersicht
    await s.waitFor("return !!r.getElementById('ag-sheet')?.open", 6000);
    await s.ev("const d=r.getElementById('ag-sheet'); if (d?.open) d.close(); return 1");
    await s.tap('[data-tab="overview"]');

    // Sensor ohne Batterie: der Schalter "Batterie" ist gesperrt und sagt es
    await openSensor(GARAGE);
    st = await state();
    check(`${tag}: ein Sensor ohne Batterie: "${t.bat}" gesperrt mit Hinweis, "${t.off}" frei`, st.sw[0].dis && st.sw[0].hint === t.noBat && !st.sw[1].dis, J(st.sw));
    check(`${tag}: Sensoransicht: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
