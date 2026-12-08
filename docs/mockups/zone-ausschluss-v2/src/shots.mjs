// Mockups (kein Test): Variante A aus zone-ausschluss-v1 (Entscheid des Nutzers, 2026-12-08: "A, aber bei den ausgeschlossenen, könnte man doch
// direkt hinzufügen anbieten auf der Liste darunter? Mach nochmals Mockup"; ein ausgeschlossener Sensor, den man selbst in die Zone zieht, bleibt
// draussen). Hier nur die Seitenleiste der gewählten Zone: wie nimmt man einen ausgeschlossenen Sensor direkt wieder auf?
// Beispiel: Zone "Wohnzimmer" im Nachbau (?plan=sample), "Terrassentür" und "Fenster Wohnzimmer" liegen in der Zone und sind ausgeschlossen.
// Gezeichnet im echten Panel des Nachbaus (dunkles Theme, grüne Akzentfarbe); nur die Seitenleiste der Zone wird ergänzt.
// Aufruf in tests/panel: node ../../docs/mockups/zone-ausschluss-v2/src/shots.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open, PORT, R } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = await startServer(PORT);
const browser = await launch();
const ROOM = "rm_aaaaaaaa0023";
const OUT = ["binary_sensor.fenster_wohnzimmer", "binary_sensor.terrassentuer"];

const CSS = `
  .mk-outhead { display: flex; align-items: center; gap: 6px; width: 100%; margin: 12px 0 0; font-size: 12px; letter-spacing: .04em; text-transform: uppercase; color: var(--ag-text2); }
  .mk-outhead .ag-ic { color: var(--ag-text3); }
  .mk-outhead .mk-n { margin-left: 2px; padding: 0 6px; border-radius: 9px; background: var(--ag-divider); font-weight: 600; letter-spacing: 0; }
  .mk-rows { width: 100%; display: flex; flex-direction: column; }
  .mk-rows .ag-pl-row { cursor: default; }
  .mk-rows .ag-pl-row .tx small { color: var(--ag-text2); }
  .mk-rows .ag-av { opacity: .75; }
  .mk-outnote { width: 100%; margin: 6px 0 0; font-size: 12.5px; color: var(--ag-text2); line-height: 1.35; }
  .ag-pl-mk.mk-outmark { outline: 2px dashed color-mix(in srgb, var(--ag-text) 55%, transparent); outline-offset: 4px; opacity: .7; }
  .mk-rows .ag-btn.ag-toolbtn { flex: none; }
  .mk-pill { display: inline-flex; align-self: flex-start; align-items: center; gap: 4px; margin-top: 4px; padding: 2px 9px; border-radius: 11px; font-size: 12px;
    font-weight: 600; background: var(--ag-divider); color: var(--ag-text2); white-space: nowrap; }
  .mk-pill .ag-ic { width: 14px; height: 14px; }
  .mk-rows .ag-box { margin: 0; flex: none; width: 24px; height: 24px; }
  .mk-rows.check .ag-pl-row { cursor: pointer; }
`;

// Variante, Zustand: "vor" = zwei ausgeschlossen; "nach" = Terrassentür wieder aufgenommen (nur A1)
const SHOTS = [["a1", "vor"], ["a2", "vor"], ["a3", "vor"], ["a1", "nach"]];

for (const [variant, state] of SHOTS) {
  for (const mobile of [false, true]) {
    const s = await open(browser, mobile
      ? { mobile: true, lang: "de", theme: "dark", query: "&plan=sample", context: { viewport: { width: 390, height: 2400 } } }
      : { lang: "de", theme: "dark", query: "&plan=sample", size: { width: 1400, height: 980 }, context: { deviceScaleFactor: 2 } });
    await s.sim("window.__systems.forEach((x) => { x.accent = 'green'; }); return 1");
    await s.ev("r.host._fetch(); return 1");
    await s.page.waitForTimeout(400);
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
    await s.tap('[data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-stage')");
    await s.ev(`const st=document.createElement('style'); st.textContent=${JSON.stringify(CSS)}; r.appendChild(st); return 1`);
    const out1 = state === "nach" ? OUT.slice(0, 1) : OUT;
    await s.ev(`const e=r.host.planEdit; const f=e.draft.floors.find((x)=>x.name==='Erdgeschoss'); e.floorId=f.id; e.sel={kind:'room', id:'${ROOM}', corner:null};
      e.sideTab='rooms'; const room=f.rooms.find((x)=>x.id==='${ROOM}'); room.sensors=room.sensors.filter((x)=>!${JSON.stringify(out1)}.includes(x)); e.render(); return 1`);
    await s.page.waitForTimeout(500);
    await s.frame.evaluate(async ([R, variant, state, out1]) => {
      const r = eval(R);
      const url = performance.getEntriesByType("resource").map((e) => e.name).find((n) => n.includes("/common.js"));
      const { ic, esc, sensorArt } = await import(url);
      const host = r.host;
      const d = r.getElementById("ag-planedit");
      const sens = d.querySelector("[data-pe-part=selsensors] .ag-pl-selsens");
      const name = (e) => host.planEdit._name(e);
      const icon = (e) => sensorArt(host._sensor(e))[0];
      const head = `<div class="mk-outhead">${ic("eyeOff", 16)}<span>Ausgeschlossen</span><span class="mk-n">${out1.length}</span></div>`;
      const note = `<p class="mk-outnote">Liegen in der Zone, gehören aber nicht dazu. Verschieben und Vergrössern nehmen sie nicht auf.</p>`;
      const sub = "Wohnzimmer · liegt in der Zone";
      const ordered = [...out1].sort((a, b) => name(a).localeCompare(name(b)));
      if (variant === "a1") {
        sens.insertAdjacentHTML("beforeend", `${head}<div class="mk-rows">${ordered.map((e) => `<div class="ag-pl-row"><span class="ag-av">${ic(icon(e), 18)}</span>
          <span class="tx"><b>${esc(name(e))}</b><small>${esc(sub)}</small></span><span class="ag-wf-btns"><button type="button" class="ag-iconbtn" title="Wieder aufnehmen" aria-label="Wieder aufnehmen">${ic("plus", 20)}</button></span></div>`).join("")}</div>${note}`);
      }
      if (variant === "a2") {
        sens.insertAdjacentHTML("beforeend", `${head}<div class="mk-rows">${ordered.map((e) => `<div class="ag-pl-row"><span class="ag-av">${ic(icon(e), 18)}</span>
          <span class="tx"><b>${esc(name(e))}</b><small>${esc(sub)}</small></span><button type="button" class="ag-btn ag-toolbtn">${ic("plus", 18)}Aufnehmen</button></div>`).join("")}</div>${note}`);
      }
      if (variant === "a3") {
        // Die ganze Liste der Zone zum Ankreuzen: dazugehörende angekreuzt, ausgeschlossene nicht, mit Marke
        const room = host.planEdit.floor().rooms.find((x) => x.id === "rm_aaaaaaaa0023");
        const all = [...room.sensors.map((e) => [e, true]), ...out1.map((e) => [e, false])].sort((a, b) => name(a[0]).localeCompare(name(b[0])));
        sens.innerHTML = `<div class="mk-rows check">${all.map(([e, on]) => `<div class="ag-pl-row" role="checkbox" aria-checked="${on}"><span class="ag-box ${on ? "on" : ""}">${on ? ic("check", 16) : ""}</span>
          <span class="ag-av">${ic(icon(e), 18)}</span><span class="tx"><b>${esc(name(e))}</b><small>Wohnzimmer</small>${on ? "" : `<span class="mk-pill">${ic("eyeOff", 14)}Ausgeschlossen</span>`}</span></div>`).join("")}</div>
          <p class="mk-outnote">Ankreuzen nimmt einen Sensor auf; abgewählt bleibt er ausgeschlossen, auch wenn die Zone über ihn geschoben wird.</p>`;
        const t = d.querySelector("[data-pe-part=selsensors] .ag-chap-t .ag-t2");
        if (t) t.textContent = `${room.sensors.length} von ${all.length}`;
      }
      if (state === "nach") host._toast("Terrassentür gehört wieder zu Wohnzimmer");
      for (const e of out1) d.querySelector(`[data-pe-mark="${e}"]`)?.classList.add("mk-outmark");
    }, [R, variant, state, out1]);
    await s.page.waitForTimeout(700);
    const fr = await s.page.evaluate(() => { const b = document.getElementById("panel-frame").getBoundingClientRect(); return { x: b.left, y: b.top }; });
    const file = `${variant}${state === "nach" ? "-nachher" : ""}-${mobile ? "handy" : "computer"}.png`;
    if (!mobile) {
      await s.page.screenshot({ path: join(out, file) });
    } else {
      // Am Handy: der Plan und darunter die Seitenleiste der gewählten Zone bis zu ihren Sensoren
      const box = await s.ev(`const d=r.getElementById('ag-planedit'); const a=d.querySelector('.ag-pl-stage').getBoundingClientRect(); const b=d.querySelector('[data-pe-part=selsensors]').getBoundingClientRect();
        return { y: a.top, h: b.bottom - a.top }`);
      await s.page.screenshot({ path: join(out, file), clip: { x: 0, y: Math.max(0, fr.y + box.y - 10), width: 390, height: box.h + 20 } });
    }
    console.log(file, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
server.close();
