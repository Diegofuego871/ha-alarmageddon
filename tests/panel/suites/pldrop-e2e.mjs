// 1.178.0 (Wunsch des Nutzers 2026-12-08: "files auf dem PC in den grünen Bereich ... reinziehen vom Explorer her"): ein Planbild lässt sich in die Fläche
// des Stockwerk-Fensters ziehen. Beim Darüberziehen wird die Fläche kräftiger, losgelassen wird das Bild wie mit "Bild wählen" vorbereitet und hochgeladen;
// eine Datei, die daneben losgelassen wird, öffnet der Browser nie selbst (sonst verliesse er Home Assistant). Ein Klick auf die Fläche öffnet die Dateiwahl.
import { check, done, launch, open } from "../lib.mjs";

const T = { de: { hint: "Ein Bild vom Computer hierher ziehen oder klicken." }, en: { hint: "Drag an image here from your computer or click." } };
const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const s = await open(browser, { lang, query: "&plan=sample", ...(mobile ? { mobile: true } : { size: { width: 1400, height: 950 } }) });
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage .ag-pl-img')");
    await s.tap('[data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit [data-pe=side-tab]')");
    await s.ev("const e=r.host.planEdit; const f=e.draft.floors.find((x)=>x.name==='Keller'); e.openFloorForm(f.id); return 1");
    await s.waitFor("return !!r.getElementById('ag-plfloor')?.open && !!r.querySelector('#ag-plfloor .ag-pl-drop')");
    const hint = await s.ev("return r.querySelector('#ag-plfloor .ag-pl-drophint')?.textContent || ''");
    check(`${tag}: Hinweis zum Hineinziehen ${mobile ? "fehlt am Handy (dort gibt es kein Ziehen)" : `steht in der Fläche ("${T[lang].hint}")`}`, mobile ? hint === "" : hint === T[lang].hint, hint);
    if (!mobile) {
      // Ein echtes PNG im Browser erzeugen und als gezogene Datei anbieten
      const fire = (type, sel, related) => s.ev(`return (async () => { const c=document.createElement('canvas'); c.width=240; c.height=150; const g=c.getContext('2d'); g.fillStyle='#ddd'; g.fillRect(0,0,240,150); g.fillStyle='#333'; g.fillRect(20,20,200,8);
        const blob = await new Promise((ok)=>c.toBlob(ok,'image/png')); const dt=new DataTransfer(); dt.items.add(new File([blob],'grundriss.png',{type:'image/png'}));
        const el=r.querySelector(${JSON.stringify(sel)}); const ev=new DragEvent(${JSON.stringify(type)}, { bubbles:true, composed:true, cancelable:true, dataTransfer: dt${related ? ", relatedTarget: r.querySelector('#ag-plfloor [data-pe=fl-name]')" : ""} }); el.dispatchEvent(ev);
        return { prevented: ev.defaultPrevented, over: !!r.querySelector('#ag-plfloor .ag-pl-drop.over'), effect: dt.dropEffect }; })()`);
      let v = await fire("dragover", "#ag-plfloor .ag-pl-drop .tx");
      check(`${tag}: Datei über der Fläche: angenommen, die Fläche ist hervorgehoben`, v.prevented && v.over, JSON.stringify(v));
      v = await fire("dragleave", "#ag-plfloor .ag-pl-drop", true);
      check(`${tag}: Datei verlässt die Fläche: nicht mehr hervorgehoben`, !v.over, JSON.stringify(v));
      v = await fire("dragover", "#ag-plfloor [data-pe=fl-name]");
      check(`${tag}: Datei über einem anderen Teil des Fensters: abgefangen (der Browser öffnet sie nicht), Fläche nicht hervorgehoben`, v.prevented && !v.over, JSON.stringify(v));
      v = await fire("drop", "#ag-plfloor [data-pe=fl-name]");
      await s.page.waitForTimeout(400);
      check(`${tag}: daneben losgelassen: der Browser öffnet die Datei nicht, es wird nichts hochgeladen`, v.prevented && await s.ev("return !r.host.planEdit.form.image && !r.host.planEdit.form.busy"), JSON.stringify(v));
      v = await fire("drop", "#ag-plfloor .ag-pl-drop .thumb");
      check(`${tag}: auf der Fläche losgelassen: das Bild wird vorbereitet, hochgeladen und gezeigt`, v.prevented && await s.waitFor("const f=r.host.planEdit.form; return !!f.image && !f.busy && !!r.querySelector('#ag-plfloor .ag-pl-drop .thumb img') && !r.querySelector('#ag-plfloor .ag-err')", 8000), JSON.stringify(v));
      // 1.178.0 (Wunsch des Nutzers 2026-12-08: "Auflösung bei SVG-Import erhöhen, gestochen scharf"): ein kleines SVG wird mit 4096 Pixeln an der langen Seite gerastert
      const svg = await s.ev(`return (async () => { const txt='<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300"><rect width="400" height="300" fill="#fff"/><path d="M20 20H380V280H20Z" fill="none" stroke="#333" stroke-width="2"/></svg>';
        const dt=new DataTransfer(); dt.items.add(new File([txt],'plan.svg',{type:'image/svg+xml'}));
        const el=r.querySelector('#ag-plfloor .ag-pl-drop .tx'); el.dispatchEvent(new DragEvent('drop', { bubbles:true, composed:true, cancelable:true, dataTransfer: dt })); return 1; })()`);
      check(`${tag}: ein SVG von 400 × 300 wird scharf gerastert: 4000 × 3000 (lange Seite bis 4096, höchstens 12 Millionen Bildpunkte wie der Server)`, svg && await s.waitFor("const e=r.host.planEdit; const f=e.form; const i=f.image && e.imgInfo(f.image); return !!i && !f.busy && i.w === 4000 && i.h === 3000", 8000), JSON.stringify(await s.ev("const e=r.host.planEdit; const f=e.form; return f.image && e.imgInfo(f.image)")));
      // Klick auf die Fläche öffnet die Dateiwahl
      const chooser = s.page.waitForEvent("filechooser", { timeout: 3000 }).then(() => true).catch(() => false);
      await s.ev("r.querySelector('#ag-plfloor .ag-pl-drop .tx').click(); return 1");
      check(`${tag}: ein Klick auf die Fläche öffnet die Dateiwahl`, await chooser);
    }
    check(`${tag}: keine Fehler in der Konsole`, !s.errors.length, s.errors.join(" | "));
    await s.page.close();
  }
}
await browser.close();
done();
