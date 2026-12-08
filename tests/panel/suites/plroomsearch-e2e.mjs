// 1.176.0 (Wunsch des Nutzers 2026-12-08, Bildschirmfoto am Handy: "Hier gleich wie bei den Sensoren noch eine Suche einbauen"): die Liste "Bereiche und
// Zonen" im Plan-Editor hat ein Suchfeld wie die Sensorliste. Gesucht wird in allem, was die Zeile zeigt (Name, "Bereich"/"Zone"); beim Tippen werden nur
// Zeilen und Zahl neu gezeichnet (das Feld behält den Fokus), die Zahl im Titel heisst beim Suchen "N von M", das X leert das Feld.
import { check, done, launch, open } from "../lib.mjs";

const T = {
  de: { search: "Bereiche und Zonen suchen", none: "Kein Bereich und keine Zone passt zur Suche.", of: (n, m) => `${n} von ${m}`, area: "Bereich", zone: "Zone" },
  en: { search: "Search areas and zones", none: "No area or zone matches the search.", of: (n, m) => `${n} of ${m}`, area: "Area", zone: "Zone" },
};
const J = JSON.stringify;
const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const t = T[lang];
    const s = await open(browser, { lang, query: "&plan=sample", ...(mobile ? { mobile: true } : { size: { width: 1400, height: 950 } }) });
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage .ag-pl-img')");
    await s.tap('[data-pv="edit"]');
    await s.waitFor("return !!r.querySelector('#ag-planedit [data-pe=side-tab]')");
    await s.ev("const e=r.host.planEdit; e.floorId=e.draft.floors.find((x)=>x.name==='Erdgeschoss').id; e.render(); return 1");
    await s.tap('#ag-planedit [data-pe="side-tab"][data-tab="rooms"]');
    await s.page.waitForTimeout(300);
    const D = "#ag-planedit";
    const st = () => s.ev(`const d=r.querySelector('${D}'); return { names: [...d.querySelectorAll('[data-pe-part=roomlist] .ag-pl-row .tx b')].map((b)=>b.textContent), count: d.querySelector('[data-pe-part=roomscount]')?.textContent || '',
      none: d.querySelector('[data-pe-part=roomlist] .ag-pl-none')?.textContent || '', focus: r.activeElement?.dataset?.pe || '', clear: !d.querySelector('[data-pe=room-search-clear]')?.hidden }`);
    const type = (v) => s.ev(`const i=r.querySelector('${D} [data-pe=room-search]'); i.focus(); i.value=${J(v)}; i.dispatchEvent(new Event('input',{bubbles:true})); return 1`);
    const rooms = await s.ev("return r.host.planEdit.floor().rooms.map((x)=>({ name: x.name, area: !!x.area }))");
    const field = await s.ev(`const i=r.querySelector('${D} [data-pe-rooms] .list-search input[type=search][data-pe=room-search]'); return i ? { ph: i.placeholder, lupe: !!i.closest('.list-search').querySelector('svg') } : null`);
    check(`${tag}: Suchfeld mit Lupe über der Liste "Bereiche und Zonen" ("${t.search}")`, !!field && field.ph === t.search && field.lupe, J(field));
    let v = await st();
    check(`${tag}: ohne Suche alle ${rooms.length} Formen, Zahl im Titel ${rooms.length}, ohne X`, rooms.length >= 3 && v.names.length === rooms.length && v.count === String(rooms.length) && !v.clear, J(v));
    const pick = rooms[0].name;
    await type(pick.slice(0, 4).toLowerCase());
    v = await st();
    const want = rooms.filter((x) => x.name.toLowerCase().includes(pick.slice(0, 4).toLowerCase()) || (x.area ? t.area : t.zone).toLowerCase().includes(pick.slice(0, 4).toLowerCase()));
    check(`${tag}: Suche "${pick.slice(0, 4).toLowerCase()}": nur die passenden Zeilen, Zahl "${t.of(want.length, rooms.length)}", das Feld behält den Fokus, X sichtbar`,
      J(v.names) === J(want.map((x) => x.name)) && v.count === t.of(want.length, rooms.length) && v.focus === "room-search" && v.clear, J(v));
    const zones = rooms.filter((x) => !x.area), areas = rooms.filter((x) => x.area);
    await type(t.zone.toLowerCase());
    v = await st();
    check(`${tag}: Suche "${t.zone.toLowerCase()}" findet die Zonen (die Art steht in der Zeile)`, zones.every((x) => v.names.includes(x.name)) && v.names.length >= zones.length, J({ v, zones }));
    if (areas.length) {
      await type(t.area.toLowerCase());
      v = await st();
      check(`${tag}: Suche "${t.area.toLowerCase()}" findet die Bereiche`, areas.every((x) => v.names.includes(x.name)), J({ v, areas }));
    }
    await type("xyzqq");
    v = await st();
    check(`${tag}: nichts passt: Hinweis "${t.none}", Zahl "${t.of(0, rooms.length)}"`, !v.names.length && v.none === t.none && v.count === t.of(0, rooms.length), J(v));
    await s.ev(`r.querySelector('${D} [data-pe=room-search-clear]').click(); return 1`);
    await s.page.waitForTimeout(150);
    v = await st();
    check(`${tag}: das X leert das Feld, alle Zeilen sind zurück, der Fokus bleibt im Feld`, v.names.length === rooms.length && v.count === String(rooms.length) && !v.clear && v.focus === "room-search"
      && await s.ev(`return r.querySelector('${D} [data-pe=room-search]').value === ''`), J(v));
    // Eine Zeile wählen: die Suche bleibt, die Form ist gewählt
    await type(pick);
    await s.tap(`${D} [data-pe-part=roomlist] .ag-pl-row[data-pe=room-pick]`);
    await s.page.waitForTimeout(300);
    v = await st();
    check(`${tag}: eine gefundene Form wählen: sie ist gewählt, die Suche bleibt stehen`, await s.ev(`return r.host.planEdit.sel?.kind === 'room'`) && await s.ev(`return r.querySelector('${D} [data-pe=room-search]')?.value === ${J(pick)}`) && v.names.includes(pick), J(v));
    // Die Seite ragt nicht seitlich hinaus
    check(`${tag}: nichts ragt seitlich hinaus`, await s.ev(`const d=r.querySelector('${D}'); const b=d.querySelector('[data-pe-rooms]').getBoundingClientRect(); const i=d.querySelector('[data-pe=room-search]').getBoundingClientRect(); return i.right <= b.right + 0.5 && i.left >= b.left - 0.5`));
    check(`${tag}: keine Fehler in der Konsole`, !s.errors.length, s.errors.join(" | "));
    await s.page.close();
  }
}
await browser.close();
done();
