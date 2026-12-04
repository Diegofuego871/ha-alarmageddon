// 1.137.0: ein Plan je Anlage (Wunsch des Nutzers 2026-12-04). Die Übersicht zeigt den Plan der Anlage, die im Kopf gewählt ist; der Editor bearbeitet
// genau diese Anlage, bietet nur ihre Sensoren an und speichert mit ihrer Kennung. Der Plan einer anderen Anlage bleibt unberührt.
import { check, done, launch, open } from "../lib.mjs";

const J = JSON.stringify;
const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const s = await open(browser, { mobile, lang, query: "&plan=sample", ...(mobile ? {} : { size: { width: 1400, height: 950 } }) });
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-stage .ag-pl-mk')");
    const choose = async (entry) => {
      await s.ev(`const x=r.querySelector('select[data-act="system"]'); x.value=${J(entry)}; x.dispatchEvent(new Event('change',{bubbles:true})); return 1`);
      await s.waitFor(`return r.host._sel === ${J(entry)}`);
    };
    check(`${tag}: "Haus" zeigt seinen Plan`, await s.ev("return r.host._sel === 'e_haus' && !!r.querySelector('.ag-pl-stage .ag-pl-mk') && !r.querySelector('.ag-pl-empty')"));

    // ----- Die Garage hat noch keinen Plan: Einladung statt des Plans von "Haus" -----
    await choose("e_garage");
    check(`${tag}: die Garage zeigt nicht den Plan von "Haus", sondern die Einladung`, await s.waitFor("return !!r.querySelector('.ag-pl-empty') && !r.querySelector('.ag-pl-stage .ag-pl-mk')"));
    check(`${tag}: die Einladung sagt, dass jede Anlage ihren eigenen Plan hat`, await s.ev(`return /${lang === "de" ? "Jede Anlage" : "Each alarm system"}/.test(r.querySelector('.ag-pl-empty').textContent)`));

    // ----- Editor der Garage: nur ihre Sensoren, Speichern mit ihrer Kennung -----
    await s.tap('.ag-pl-empty [data-pv="edit"]');
    await s.waitFor("return r.getElementById('ag-planedit').open");
    // Ein leerer Plan öffnet gleich "Stockwerk anlegen": hier legt der Test das Stockwerk selbst an
    await s.page.waitForTimeout(300);
    await s.ev("r.host._closeDialog('ag-plfloor'); return 1");
    check(`${tag}: der Editor bearbeitet die Garage`, await s.ev("return r.host.planEdit.entry === 'e_garage' && r.host.planEdit.draft.floors.length === 0"));
    await s.ev("const e=r.host.planEdit; e.draft.floors.push({ id: 'fl_cccccccc0001', name: 'Garage', short: 'GA', image: null, h: 750, marks: [], rooms: [] }); e.floorId='fl_cccccccc0001'; e.render(); return 1");
    const tray = await s.ev("return r.host.planEdit._sensors().sort()");
    const members = await s.ev("return [...r.host.list.members()].filter(([, sys]) => sys.some((m) => m.entry === 'e_garage')).map(([id]) => id).filter((id) => /^(binary_sensor|sensor)\\./.test(id)).sort()");
    check(`${tag}: der Editor bietet genau die Sensoren der Garage an, nie die von "Haus"`, J(tray) === J(members) && tray.includes("binary_sensor.garagentor") && !tray.includes("binary_sensor.haustuer"), `${J(tray)} / ${J(members)}`);
    await s.ev("const e=r.host.planEdit; e.draft.floors[0].marks.push({ e: 'binary_sensor.garagentor', x: 500, y: 300 }); e.render(); return 1");
    await s.tap('#ag-planedit [data-pe="save"]');
    await s.waitFor("return !r.getElementById('ag-planedit').open");
    const after = await s.sim("const p=window.__planPayload(); return { saved: window.__planSaved, garage: p.systems.e_garage?.floors?.map((f) => f.name), haus: p.systems.e_haus.floors.map((f) => f.name) }");
    check(`${tag}: gespeichert mit der Kennung der Garage, der Plan von "Haus" bleibt`, after.saved === "e_garage" && J(after.garage) === J(["Garage"]) && after.haus.length === 3, J(after));
    check(`${tag}: die Garage zeigt jetzt ihren Plan mit dem Garagentor`, await s.waitFor("return !!r.querySelector('.ag-pl-stage [data-pv=\"mark\"][data-entity=\"binary_sensor.garagentor\"]') && !r.querySelector('.ag-pl-empty')"));

    // ----- Zurück zu "Haus": sein Plan ist unverändert da -----
    await choose("e_haus");
    check(`${tag}: zurück bei "Haus" steht sein Plan wieder da`, await s.waitFor("return !!r.querySelector('.ag-pl-stage [data-pv=\"mark\"]') && r.host.plan.floors.length === 3"));
    check(`${tag}: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
    await s.page.context().close();
  }
}
await browser.close();
done();
