// Mockups (kein Test): von Hand ausgeschlossene Sensoren einer Zone beim Verschieben nicht wieder aufnehmen (Frage des Nutzers, 2026-12-08:
// "Wie wird eigentlich verhindert, dass Sensoren beim Verschieben des Raumes erneut zur Zone hinzugefügt werden, wenn sie mal extra ausgeschlossen
// wurden? ... Merkt sich das Panel das?"). Heute nicht: jede Form nimmt beim Verschieben, Vergrössern und Neu zeichnen alle Sensoren auf, die in ihr
// liegen (planedit._adoptInto), auch solche, die man vorher im Fenster der Zone abgewählt hat.
// Beispiel: Zone "Wohnzimmer" im Nachbau (?plan=sample), "Terrassentür" liegt in der Zone, wurde aber von Hand abgewählt (sie gehört zur Terrasse).
// Gezeichnet im echten Panel des Nachbaus (dunkles Theme, grüne Akzentfarbe); nur die gezeigten Teile werden ergänzt.
// Aufruf in tests/panel: node ../../docs/mockups/zone-ausschluss-v1/src/shots.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open, PORT, R } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = await startServer(PORT);
const browser = await launch();
const ROOM = "rm_aaaaaaaa0023";
const OUT = "binary_sensor.terrassentuer";

const CSS = `
  .mk-outhead { display: flex; align-items: center; gap: 6px; width: 100%; margin: 10px 0 2px; font-size: 12px; letter-spacing: .04em; text-transform: uppercase; color: var(--ag-text2); }
  .mk-outhead .ag-ic { color: var(--ag-text3); }
  .ag-chip.mk-out { border-style: dashed; color: var(--ag-text2); gap: 6px; }
  .ag-chip.mk-out .ag-ic { color: var(--ag-text3); }
  .mk-outnote { width: 100%; margin: 4px 0 0; font-size: 12.5px; color: var(--ag-text2); line-height: 1.35; }
  .ag-pl-mk.mk-outmark { outline: 2px dashed color-mix(in srgb, var(--ag-text) 55%, transparent); outline-offset: 4px; opacity: .7; }
  .mk-pill { display: inline-flex; align-self: flex-start; align-items: center; gap: 4px; flex: none; margin-top: 4px; padding: 2px 9px; border-radius: 11px; font-size: 12px; font-weight: 600;
    background: var(--ag-divider); color: var(--ag-text2); white-space: nowrap; }
  .mk-pill .ag-ic { width: 14px; height: 14px; }
  .ag-chip.mk-new { border-color: var(--ag-primary); color: var(--ag-primary); }
  .ag-chip.mk-new b { font-size: 11px; margin-left: 4px; padding: 0 6px; border-radius: 8px; background: var(--ag-primary); color: #fff; }
  .mk-info { display: flex; gap: 8px; align-items: flex-start; margin: 8px 0 2px; padding: 8px 10px; border-radius: 12px; background: var(--ag-primary-soft); font-size: 13px; line-height: 1.35; }
  .mk-info .ag-ic { flex: none; color: var(--ag-primary); }
  .mk-auto { display: flex; align-items: flex-start; gap: 12px; }
  .mk-auto .ag-otx { flex: 1 1 auto; }
  .mk-auto .ag-toggle { flex: none; margin-top: 8px; }
`;

const SHOTS = [["heute", false], ["heute", true], ["a", false], ["a", true], ["b", false], ["b", true], ["c", false], ["c", true]];

for (const [variant, mobile] of SHOTS) {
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
  // Zustand: Erdgeschoss, Zone "Wohnzimmer" gewählt; heute ist die Terrassentür nach dem Verschieben wieder drin, in A und C bleibt sie draussen,
  // in B ist sie drin und die Meldung bietet "Nicht aufnehmen"
  await s.ev(`const e=r.host.planEdit; const f=e.draft.floors.find((x)=>x.name==='Erdgeschoss'); e.floorId=f.id; if (e.floor) {} e.sel={kind:'room', id:'${ROOM}', corner:null};
    e.sideTab='rooms'; const room=f.rooms.find((x)=>x.id==='${ROOM}'); if (${JSON.stringify(variant)} === 'a' || ${JSON.stringify(variant)} === 'c') room.sensors=room.sensors.filter((x)=>x!=='${OUT}');
    e.render(); return 1`);
  await s.page.waitForTimeout(500);
  await s.frame.evaluate(async ([R, variant, OUT]) => {
    const r = eval(R);
    const url = performance.getEntriesByType("resource").map((e) => e.name).find((n) => n.includes("/common.js"));
    const { ic, rowIcon } = await import(url);
    const host = r.host;
    const d = r.getElementById("ag-planedit");
    const sens = d.querySelector("[data-pe-part=selsensors] .ag-pl-selsens");
    const mark = d.querySelector(`[data-pe-mark="${OUT}"]`);
    if (variant === "a") {
      sens.insertAdjacentHTML("beforeend", `<div class="mk-outhead">${ic("eyeOff", 16)}<span>Ausgeschlossen</span></div>
        <span class="ag-chip mk-out">${ic("eyeOff", 16)}Terrassentür</span>
        <p class="mk-outnote">Liegt in der Zone, gehört aber nicht dazu. Beim Verschieben oder Vergrössern wird sie nicht aufgenommen. Im Fenster der Zone wieder ankreuzen, dann gehört sie wieder dazu.</p>`);
      mark?.classList.add("mk-outmark");
    }
    if (variant === "b") {
      const chip = [...sens.querySelectorAll(".ag-chip")].find((c) => c.textContent.includes("Terrassentür"));
      if (chip) { chip.classList.add("mk-new"); chip.insertAdjacentHTML("beforeend", "<b>neu</b>"); }
      host._toast("Wohnzimmer hat 1 Sensor aufgenommen: Terrassentür", { label: "Nicht aufnehmen", run: () => {} });
    }
    if (variant === "c") {
      const chap = d.querySelector("[data-pe-part=selsensors]");
      chap.insertAdjacentHTML("beforebegin", `<section class="ag-chap ag-pl-chap"><h3 class="ag-chap-t">Automatisch aufnehmen</h3><div class="ag-card ag-pl-box">
        <label class="ag-orow mk-auto">${rowIcon("wand", false)}<button type="button" class="ag-toggle" role="switch" aria-checked="false"></button><div class="ag-otx"><b>Sensoren automatisch aufnehmen</b>
        <small>Aus: Verschieben, Vergrössern und Neu zeichnen ändern nie, welche Sensoren zu dieser Zone gehören. Sensoren wählst du dann nur im Fenster der Zone.</small></div></label></div></section>`);
    }
  }, [R, variant, OUT]);
  await s.page.waitForTimeout(700);
  // Koordinaten aus dem Panel gelten im Rahmen des Nachbaus, der Ausschnitt auf der Seite: Versatz des Rahmens dazurechnen
  const fr = await s.page.evaluate(() => { const b = document.getElementById("panel-frame").getBoundingClientRect(); return { x: b.left, y: b.top }; });
  const name = (part) => `${variant}-${part}-${mobile ? "handy" : "computer"}.png`;
  if (!mobile) {
    await s.page.screenshot({ path: join(out, name("editor")) });
    console.log(name("editor"), s.errors.join(" | "));
  } else {
    // Am Handy: der Plan und darunter die Seitenleiste der gewählten Zone bis zu ihren Sensoren
    const box = await s.ev(`const d=r.getElementById('ag-planedit'); const a=d.querySelector('.ag-pl-stage').getBoundingClientRect(); const b=d.querySelector('[data-pe-part=selsensors]').getBoundingClientRect();
      return { x: 0, y: a.top, w: innerWidth, h: b.bottom - a.top }`);
    await s.page.screenshot({ path: join(out, name("editor")), clip: { x: 0, y: Math.max(0, fr.y + box.y - 10), width: box.w, height: box.h + 20 } });
    console.log(name("editor"), JSON.stringify(box), s.errors.join(" | "));
    // Fenster der Zone (A und C ändern es)
    if (variant === "a" || variant === "c") {
      await s.ev(`r.querySelector('#ag-planedit [data-pe="room-edit"][data-id="${ROOM}"]').click(); return 1`);
      await s.waitFor("return r.getElementById('ag-plroom')?.open");
      // Suche "Wohnzimmer": zeigt die drei Sensoren, die in der Zone liegen (auch die ausgeschlossene Terrassentür)
      await s.ev("const i=r.querySelector('#ag-plroom [data-pe=rm-search]'); i.value='Wohnzimmer'; i.dispatchEvent(new Event('input',{bubbles:true})); i.blur(); return 1");
      await s.page.waitForTimeout(500);
      await s.frame.evaluate(async ([R, variant, OUT]) => {
        const r = eval(R);
        const url = performance.getEntriesByType("resource").map((e) => e.name).find((n) => n.includes("/common.js"));
        const { ic, rowIcon } = await import(url);
        const d = r.getElementById("ag-plroom");
        const filters = d.querySelector("[data-pe-part=roomchips]");
        if (variant === "a") {
          const row = d.querySelector(`[data-pe="rm-sensor"][data-id="${OUT}"]`);
          row.querySelector("small").textContent = "Wohnzimmer · liegt in der Zone";
          row.querySelector(".tx").insertAdjacentHTML("beforeend", `<span class="mk-pill">${ic("eyeOff", 14)}Ausgeschlossen</span>`);
          filters.insertAdjacentHTML("afterend", `<div class="mk-info">${ic("info", 18)}<span>Ein Sensor, den du hier abwählst, obwohl er in der Zone liegt, ist ausgeschlossen: Verschieben und Vergrössern nehmen ihn nicht wieder auf.</span></div>`);
        }
        if (variant === "c") {
          const chap = d.querySelector("[data-pe-part=roomchips]").closest(".ag-chap");
          chap.insertAdjacentHTML("beforebegin", `<section class="ag-chap"><h3 class="ag-chap-t">Automatisch aufnehmen</h3><div class="ag-card ag-pl-box">
            <label class="ag-orow mk-auto">${rowIcon("wand", false)}<button type="button" class="ag-toggle" role="switch" aria-checked="false"></button><div class="ag-otx"><b>Sensoren automatisch aufnehmen</b>
            <small>Aus: Verschieben, Vergrössern und Neu zeichnen ändern nie, welche Sensoren zu dieser Zone gehören.</small></div></label></div></section>`);
        }
        // Liste ganz zeigen (sonst scrollt sie in ihrem Kasten)
        const pick = d.querySelector(".ag-pl-sensorpick");
        if (pick) { pick.style.maxHeight = "none"; pick.style.overflow = "visible"; }
      }, [R, variant, OUT]);
      await s.page.waitForTimeout(400);
      const wbox = await s.ev(`const d=r.getElementById('ag-plroom'); const chaps=[...d.querySelectorAll('.ag-chap')]; const first=chaps.find((c)=>/Sensoren|Automatisch/.test(c.querySelector('.ag-chap-t')?.textContent||''));
        const pick=d.querySelector('.ag-pl-sensorpick'); first.scrollIntoView({block:'start'}); const a=first.getBoundingClientRect(); const b=pick.getBoundingClientRect(); return { y: a.top, h: b.bottom - a.top }`);
      await s.page.waitForTimeout(300);
      const wb = await s.ev(`const d=r.getElementById('ag-plroom'); const chaps=[...d.querySelectorAll('.ag-chap')]; const first=chaps.find((c)=>/Sensoren|Automatisch/.test(c.querySelector('.ag-chap-t')?.textContent||''));
        const rows=[...d.querySelectorAll('.ag-pl-sensorpick .ag-pl-row')]; const a=first.getBoundingClientRect(); const b=rows.at(-1).getBoundingClientRect(); return { y: a.top, h: b.bottom - a.top + 8 }`);
      await s.page.screenshot({ path: join(out, name("fenster")), clip: { x: 0, y: Math.max(0, fr.y + wb.y - 12), width: 390, height: wb.h + 24 } });
      console.log(name("fenster"), JSON.stringify(wbox), s.errors.join(" | "));
    }
  }
  await s.ctx.close();
}
await browser.close();
server.close();
