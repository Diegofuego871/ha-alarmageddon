// 1.119.0 (Wünsche und Entscheide des Nutzers 2026-12-03): Bereiche (mit einem Bereich von Home Assistant verknüpft) und Zonen (eigener Name) statt
// Räumen; eine Zone in beide Richtungen umstellbar; "Sensoren dieses Bereichs übernehmen"; ein Sensor gehört zu jeder Form, in der er liegt, die
// kleinere leuchtet voll, die grössere schwach; Name auf dem Plan in der Seitenleiste; Symbol je Stockwerk; "Ansicht fixieren" im Editor gilt für alle.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
const W = "rm_aaaaaaaa0023"; // Wohnzimmer
const K = "rm_aaaaaaaa0022"; // Küche
const T = {
  de: { zone: "Zone", area: "Bereich", editZone: "Zone bearbeiten", editArea: "Bereich bearbeiten", choose: "Bitte einen Bereich wählen.", inArea: "Im Bereich", inZone: "In der Zone", floor: "Auf diesem Stockwerk", tab: "Bereiche & Zonen", size: "Standard-Schriftgrösse Bereiche & Zonen", old: /Raum|Räume/, kept: "alle Geräte" },
  en: { zone: "Zone", area: "Area", editZone: "Edit zone", editArea: "Edit area", choose: "Please choose an area.", inArea: "In the area", inZone: "In the zone", floor: "On this floor", tab: "Areas & zones", size: "Default font size of areas & zones", old: /\broom/i, kept: "all devices" },
};

for (const mobile of [false, true]) {
  for (const lang of ["de", "en"]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const t = T[lang];
    const s = await open(browser, mobile ? { mobile: true, lang, query: "&plan=sample" } : { lang, query: "&plan=sample", size: { width: 1400, height: 950 } });
    const room = (id) => s.ev(`return JSON.parse(JSON.stringify(r.host.planEdit.floor().rooms.find((x) => x.id === ${JSON.stringify(id)}) || null))`);
    const text = (sel) => s.ev(`return r.querySelector(${JSON.stringify(sel)})?.innerText || ''`);
    if (!mobile) {
      // Wunsch des Nutzers 2026-12-03: die Reiter Liste/Karten/Plan springen nicht, wenn das Gruppieren-Dropdown im Plan fehlt
      const segX = () => s.ev("return r.querySelector('.ag-tools [data-seg=layout], .ag-tools .ag-seg')?.getBoundingClientRect().left");
      const x0 = await segX();
      check(`${tag}: Übersicht: das Gruppieren-Dropdown steht zwischen den Reitern der Ansicht und dem Knopf "Ansicht"`, await s.ev("const x=(e) => e.getBoundingClientRect().left; const seg=r.querySelector('[data-list-layout]').closest('.ag-seg'); const g=r.querySelector('.ag-tools [data-list=group]'); const v=r.querySelector('.ag-tools [data-list=view]'); return x(seg) < x(g) && x(g) < x(v)"));
      await s.tap('[data-list-layout="plan"]');
      await s.waitFor("return !!r.querySelector('.ag-pl-stage .ag-pl-img')");
      const x1 = await segX();
      check(`${tag}: Wechsel zum Plan: die Reiter bleiben an ihrer Stelle`, Math.abs(x1 - x0) < 1, `${x0} -> ${x1}`);
      await s.tap('.ag-pl-card [data-pv="lock"]');
      const info = await s.ev("const k=r.querySelector('.ag-pl-card [data-pv=view-keep]').getBoundingClientRect(); const b=r.querySelector('.ag-pl-card [data-pv=lock-info]'); const i=b.getBoundingClientRect(); const c=getComputedStyle(b); const probe=document.createElement('span'); probe.style.color='var(--ag-primary)'; r.querySelector('.ag-pl-card').appendChild(probe); const want=getComputedStyle(probe).color; probe.remove(); return { gap: i.left - k.right, same: Math.abs((i.top + i.height / 2) - (k.top + k.height / 2)) < 3, accent: c.color === want }");
      check(`${tag}: Schloss offen: der Info-Knopf steht direkt neben "Ansicht fixieren", in der Akzentfarbe`, info.gap >= 4 && info.gap <= 24 && info.same && info.accent, JSON.stringify(info));
      await s.tap('.ag-pl-card [data-pv="lock"]');
      check(`${tag}: Schloss zu: kein Info-Knopf`, await s.ev("return !r.querySelector('.ag-pl-card [data-pv=lock-info]')"));
    }
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor("return !!r.querySelector('.ag-pl-stage .ag-pl-img')");
    await s.tap('.ag-pl-card [data-pv="edit"]');
    await s.waitFor("return r.getElementById('ag-planedit').open");
    await s.page.waitForTimeout(300);

    // ----- Begriffe: kein "Raum" mehr -----
    check(`${tag}: Editor: kein "Raum" mehr in den Texten`, !t.old.test(await text("#ag-planedit")), (await text("#ag-planedit")).match(t.old)?.[0]);
    if (!mobile) {
      const tabs = await s.ev("return [...r.querySelectorAll('#ag-planedit [data-pe=side-tab]')].map((b) => ({ text: b.textContent.trim(), icon: !!b.querySelector('svg'), w: b.scrollWidth <= b.clientWidth + 1 }))");
      check(`${tag}: Seitenleiste: jeder Reiter trägt ein Symbol, "${t.tab}" ohne Zahl, nichts abgeschnitten`, tabs.length === 3 && tabs.every((x) => x.icon && x.w) && tabs[1].text === t.tab, JSON.stringify(tabs));
      await s.tap('#ag-planedit [data-pe="side-tab"][data-tab="rooms"]');
    }
    check(`${tag}: Liste: jede Form nennt ihre Art, alle vier sind Zonen`, await s.waitFor(`const l=[...r.querySelectorAll('#ag-planedit [data-pe=room-pick]')]; return l.length === 4 && l.every((x) => x.dataset.kind === 'zone' && x.querySelector('small').textContent.startsWith(${JSON.stringify(t.zone)}))`));

    // ----- Zone zu Bereich -----
    await s.ev(`r.host.planEdit.openRoomForm(${JSON.stringify(W)}); return 1`);
    await s.waitFor("return r.getElementById('ag-plroom').open");
    check(`${tag}: Fenster: Titel "${t.editZone}", Auswahl Zone/Bereich mit Kapsel auf "Zone", Namensfeld, kein "Raum" in den Texten`, (await text("#ag-plroom .ag-ttl, #ag-plroom h3")).includes(t.editZone) && await s.ev("const d=r.getElementById('ag-plroom'); return d.querySelector('[data-pe=rm-mode].on')?.dataset.v === 'zone' && !!d.querySelector('.ag-seg[data-seg=plmode]') && !!d.querySelector('[data-pe=rm-name]') && !d.querySelector('[data-pe=rm-area]')") && !t.old.test(await text("#ag-plroom")));
    check(`${tag}: Pillen: "${t.inZone}" und "${t.floor}"`, await s.ev(`const c=[...r.querySelectorAll('#ag-plroom [data-pe=rm-filter]')].map((b) => b.textContent.trim()); return c.some((x) => x.startsWith(${JSON.stringify(t.inZone)})) && c.some((x) => x.startsWith(${JSON.stringify(t.floor)}))`));
    // 1.120.0 (Wunsch des Nutzers 2026-12-03): der Titel nennt die Form, auch beim Umstellen und live beim Tippen
    const ttl = () => text("#ag-plroom .ag-ttl");
    check(`${tag}: Titel nennt die Zone ("${t.editZone}: Wohnzimmer")`, (await ttl()).trim() === `${t.editZone}: Wohnzimmer`, await ttl());
    await s.ev("const i=r.querySelector('#ag-plroom [data-pe=rm-name]'); i.focus(); i.value='Stube'; i.dispatchEvent(new Event('input',{bubbles:true})); return 1");
    check(`${tag}: der Titel schreibt beim Tippen mit, das Feld behält den Fokus`, (await ttl()).trim() === `${t.editZone}: Stube` && await s.ev("return r.activeElement?.dataset?.pe === 'rm-name'"), await ttl());
    await s.ev("const i=r.querySelector('#ag-plroom [data-pe=rm-name]'); i.value='Wohnzimmer'; i.dispatchEvent(new Event('input',{bubbles:true})); return 1");
    await s.tap('#ag-plroom [data-pe="rm-mode"][data-v="area"]');
    check(`${tag}: auf "Bereich" gestellt, noch keiner gewählt: der Titel nennt weiter die Form ("${t.editArea}: Wohnzimmer")`, (await ttl()).trim() === `${t.editArea}: Wohnzimmer`, await ttl());
    check(`${tag}: auf "Bereich" gestellt: Titel "${t.editArea}", Auswahl der Bereiche von Home Assistant statt des Namensfelds, Pille "${t.inArea}"`, (await text("#ag-plroom .ag-ttl, #ag-plroom h3")).includes(t.editArea) && await s.ev(`const d=r.getElementById('ag-plroom'); const o=[...d.querySelectorAll('[data-pe=rm-area] option')].map((x) => x.value); return !d.querySelector('[data-pe=rm-name]') && o[0] === '' && ['bad','buro','flur','kuche','wohnzimmer'].every((k) => o.includes(k)) && [...d.querySelectorAll('[data-pe=rm-filter]')].some((b) => b.textContent.trim().startsWith(${JSON.stringify(t.inArea)}))`));
    check(`${tag}: ohne gewählten Bereich ist "Sensoren dieses Bereichs übernehmen" gesperrt`, await s.ev("return r.querySelector('#ag-plroom [data-pe=rm-area-sensors]').disabled"));
    await s.tap('#ag-plroom [data-pe="room-ok"]');
    check(`${tag}: ohne Bereich wird nicht übernommen: "${t.choose}"`, await s.waitFor(`const d=r.getElementById('ag-plroom'); return d.open && (d.querySelector('[role=alert]')?.textContent || '').includes(${JSON.stringify(t.choose)})`));
    // Bereich "Flur": seine Sensoren stehen auf diesem Stockwerk, sind aber nicht gewählt
    await s.ev("const e=r.querySelector('#ag-plroom [data-pe=rm-area]'); e.value='flur'; e.dispatchEvent(new Event('change',{bubbles:true})); return 1");
    check(`${tag}: Bereich "Flur" gewählt: der Titel nennt ihn`, await s.waitFor(`return (r.querySelector('#ag-plroom .ag-ttl')?.innerText || '').trim() === ${JSON.stringify(`${t.editArea}: Flur`)}`));
    check(`${tag}: Bereich gewählt: der Knopf ist frei und nennt drei noch nicht gewählte Sensoren`, await s.waitFor("const d=r.getElementById('ag-plroom'); return !d.querySelector('[data-pe=rm-area-sensors]').disabled && /3/.test(d.querySelector('[data-pe-part=areafits]').textContent)"));
    const look = await s.ev("const d=r.getElementById('ag-plroom'); const b=d.querySelector('[data-pe=rm-area-sensors]'); const h=d.querySelector('[data-pe-part=areafits]'); const probe=document.createElement('span'); probe.style.color='var(--ag-primary)'; d.appendChild(probe); const want=getComputedStyle(probe).color; probe.remove(); return { primary: b.classList.contains('primary'), hint: getComputedStyle(h).color === want, size: parseFloat(getComputedStyle(h).fontSize) }");
    check(`${tag}: Sensoren verfügbar: der Knopf ist in der Akzentfarbe, der Hinweis ebenfalls und gut lesbar (mindestens 14 Pixel)`, look.primary && look.hint && look.size >= 14, JSON.stringify(look));
    const before = await s.ev("return r.host.planEdit.roomForm.sensors.size");
    await s.tap('#ag-plroom [data-pe="rm-area-sensors"]');
    check(`${tag}: "Sensoren dieses Bereichs übernehmen": die drei sind gewählt (nur im Fenster), der Knopf ist wieder gesperrt, nichts ist im Entwurf`, await s.waitFor(`const f=r.host.planEdit.roomForm; return f.sensors.size === ${before} + 3 && f.sensors.has('binary_sensor.haustuer') && r.querySelector('#ag-plroom [data-pe=rm-area-sensors]').disabled && !r.querySelector('#ag-plroom [data-pe=rm-area-sensors]').classList.contains('primary')`) && (await room(W)).sensors.length === before);
    await s.ev("r.querySelector('.ag-toast')?.remove(); const e=r.querySelector('#ag-plroom [data-pe=rm-area]'); e.value='wohnzimmer'; e.dispatchEvent(new Event('change',{bubbles:true})); return 1");
    await s.tap('#ag-plroom [data-pe="room-ok"]');
    await s.waitFor("return !r.getElementById('ag-plroom').open");
    let w = await room(W);
    check(`${tag}: übernommen: die Form ist ein Bereich ("wohnzimmer"), heisst wie in Home Assistant, Form und Kennung bleiben`, w.area === "wohnzimmer" && w.name === "Wohnzimmer" && w.pts.length === 6, JSON.stringify(w));
    // Derselbe Bereich für eine zweite Form: erlaubt, beide heissen gleich
    await s.ev(`r.host.planEdit.openRoomForm(${JSON.stringify(K)}); return 1`);
    await s.waitFor("return r.getElementById('ag-plroom').open");
    await s.tap('#ag-plroom [data-pe="rm-mode"][data-v="area"]');
    await s.ev("const e=r.querySelector('#ag-plroom [data-pe=rm-area]'); e.value='wohnzimmer'; e.dispatchEvent(new Event('change',{bubbles:true})); return 1");
    await s.tap('#ag-plroom [data-pe="room-ok"]');
    check(`${tag}: derselbe Bereich für eine zweite Form: angenommen, beide heissen "Wohnzimmer"`, await s.waitFor("return !r.getElementById('ag-plroom').open") && (await room(K)).name === "Wohnzimmer" && (await room(K)).area === "wohnzimmer");
    // Bereich zurück zur Zone: der getippte Name gilt wieder
    await s.ev(`r.host.planEdit.openRoomForm(${JSON.stringify(K)}); return 1`);
    await s.waitFor("return r.getElementById('ag-plroom').open");
    await s.tap('#ag-plroom [data-pe="rm-mode"][data-v="zone"]');
    await s.ev("const i=r.querySelector('#ag-plroom [data-pe=rm-name]'); i.value='Kochnische'; i.dispatchEvent(new Event('input',{bubbles:true})); return 1");
    await s.tap('#ag-plroom [data-pe="room-ok"]');
    await s.waitFor("return !r.getElementById('ag-plroom').open");
    const k = await room(K);
    check(`${tag}: Bereich zurück zur Zone: eigener Name, keine Verknüpfung mehr`, k.name === "Kochnische" && !("area" in k), JSON.stringify(k));

    // ----- Zone im Bereich: der Sensor gehört zu beiden -----
    await s.ev("const e=r.host.planEdit; e._edit(() => e.floor().rooms.push({ id: 'rm_bbbbbbbb0001', name: 'Sofa', pts: [[700, 60], [900, 60], [900, 220], [700, 220]], sensors: [] })); e.sel={kind:'mark',e:'binary_sensor.bewegung_wohnzimmer'}; e.render(); return 1");
    // Steuerkreuz: ein Schritt bewegt den Sensor (780/130 liegt in Sofa und Wohnzimmer)
    await s.ev("const e=r.host.planEdit; const f=e.floor(); const m=f.marks.find((x) => x.e === 'binary_sensor.bewegung_wohnzimmer'); e._edit(() => { m.x += 1; e._adopt(f, m.e); }); e.render(); return 1");
    const both = await s.ev("return r.host.planEdit.floor().rooms.filter((x) => x.sensors.includes('binary_sensor.bewegung_wohnzimmer')).map((x) => x.id).sort().join()");
    check(`${tag}: ein Sensor in der Zone im Bereich gehört zu beiden Formen`, both === ["rm_bbbbbbbb0001", W].sort().join(), both);
    const order = await s.ev("return [...r.querySelectorAll('#ag-planedit .ag-pl-stage polygon.ag-pl-room')].map((p) => p.dataset.peRoom)");
    check(`${tag}: die kleine Zone liegt über dem grossen Bereich (anklickbar)`, order.indexOf("rm_bbbbbbbb0001") > order.indexOf(W), order.join());

    // ----- Symbol und Schriftgrösse des Stockwerks -----
    await s.ev("r.host.planEdit.openFloorForm('fl_aaaaaaaa0002'); return 1");
    await s.waitFor("return r.getElementById('ag-plfloor').open");
    check(`${tag}: Stockwerk-Fenster: Kapitel "${t.size}", Auswahl der Symbole mit "kein Symbol" zuerst (gewählt)`, (await text("#ag-plfloor")).includes(t.size) && await s.ev("const b=[...r.querySelectorAll('#ag-plfloor [data-pe=fl-icon]')]; return b.length === 15 && b[0].dataset.v === '' && b[0].getAttribute('aria-checked') === 'true' && b.every((x) => x.querySelector('svg'))"));
    const gap = await s.ev("const d=r.getElementById('ag-plfloor'); const last=[...d.querySelectorAll('.ag-dlg-body > .ag-chap')].pop(); for (let e=last; e; e=e.parentElement) e.scrollTop = e.scrollHeight; const c=last.getBoundingClientRect(); const b=d.querySelector('.ag-dlg-btns').getBoundingClientRect(); return b.top - c.bottom");
    check(`${tag}: Stockwerk-Fenster: unter dem letzten Kapitel bleibt Luft bis zu den Knöpfen (mindestens 20 Pixel)`, gap >= 20, String(gap));
    await s.tap('#ag-plfloor [data-pe="fl-icon"][data-v="stairs"]');
    await s.tap('#ag-plfloor [data-pe="floor-ok"]');
    await s.waitFor("return !r.getElementById('ag-plfloor').open");
    check(`${tag}: Symbol gewählt: im Entwurf "stairs", die Leiste der Stockwerke zeigt es nur an diesem Stockwerk`, await s.ev("const b=[...r.querySelectorAll('#ag-planedit [data-pe=floor]')]; return r.host.planEdit.floor().icon === 'stairs' && b.filter((x) => x.querySelector('svg')).map((x) => x.dataset.id).join() === 'fl_aaaaaaaa0002'"));

    // ----- "Ansicht fixieren" im Editor gilt für alle, nach dem Speichern -----
    await s.sim("localStorage.setItem('alarmageddon.planview', JSON.stringify({ fl_aaaaaaaa0002: { z: 3, x: -1, y: -1 } })); return 1").catch(() => 0);
    await s.ev("localStorage.setItem('alarmageddon.planview', JSON.stringify({ fl_aaaaaaaa0002: { z: 3, x: -1, y: -1 } })); r.host.plan.views = r.host.plan._loadViews(); return 1");
    await s.tap('#ag-planedit [data-pe="zoom-fit"]');
    await s.tap('#ag-planedit [data-pe="zoom-in"]');
    await s.tap('#ag-planedit [data-pe="view-keep"]');
    const kept = await s.ev("const f=r.host.planEdit.floor(); return JSON.stringify({ view: f.view || null, own: JSON.parse(localStorage.getItem('alarmageddon.planview') || '{}')[f.id] || null, toast: r.querySelector('.ag-toast')?.textContent || '' })");
    const kv = JSON.parse(kept);
    check(`${tag}: "Ansicht fixieren": der Ausschnitt steht im Entwurf (ganze Zahlen, Zoom über 100 %), die eigene Ansicht dieses Geräts fällt weg, die Meldung nennt "${t.kept}"`, kv.view && Number.isInteger(kv.view.z) && kv.view.z > 1000 && Number.isInteger(kv.view.x) && kv.own === null && kv.toast.includes(t.kept), kept);
    await s.ev("r.querySelector('.ag-toast')?.remove(); return 1");
    check(`${tag}: vor dem Speichern ist beim Server nichts`, (await s.sim("const f=window.__planGet().floors.find((x) => x.id === 'fl_aaaaaaaa0002'); return !f.view && !f.icon && !f.rooms.some((x) => x.area)")) === true);
    await s.tap('#ag-planedit [data-pe="save"]');
    await s.waitFor("return !r.getElementById('ag-planedit').open");
    const srv = JSON.parse(await s.sim("const f=window.__planGet().floors.find((x) => x.id === 'fl_aaaaaaaa0002'); return JSON.stringify({ view: f.view, icon: f.icon, w: f.rooms.find((x) => x.id === 'rm_aaaaaaaa0023'), sofa: f.rooms.find((x) => x.id === 'rm_bbbbbbbb0001') })"));
    check(`${tag}: Speichern: der Server hat Ansicht, Symbol, den Bereich und die Zone samt Sensor`, JSON.stringify(srv.view) === JSON.stringify(kv.view) && srv.icon === "stairs" && srv.w.area === "wohnzimmer" && srv.sofa.sensors.includes("binary_sensor.bewegung_wohnzimmer"), JSON.stringify(srv));
    await s.waitFor(`const st=r.querySelector('.ag-pl-card .ag-pl-view > .ag-pl-stage')?.getBoundingClientRect(); const f=r.querySelector('.ag-pl-card [data-pv-view]')?.getBoundingClientRect(); return !!st && Math.abs(st.width / f.width - ${kv.view.z / 1000}) < 0.01`);
    const shown = await s.ev("const st=r.querySelector('.ag-pl-card .ag-pl-view > .ag-pl-stage').getBoundingClientRect(); const f=r.querySelector('.ag-pl-card [data-pv-view]').getBoundingClientRect(); return st.width / f.width");
    check(`${tag}: Ansicht: zeigt den festgelegten Ausschnitt (wie im Plan), nichts steht dafür im Browser`, Math.abs(shown - kv.view.z / 1000) < 0.01 && await s.ev("return !JSON.parse(localStorage.getItem('alarmageddon.planview') || '{}').fl_aaaaaaaa0002"), String(shown));
    check(`${tag}: Ansicht: die Leiste der Stockwerke zeigt das Symbol`, await s.ev("return [...r.querySelectorAll('.ag-pl-card [data-pv=floor]')].filter((x) => x.querySelector('svg:not(.ag-badge svg)')).map((x) => x.dataset.id).join() === 'fl_aaaaaaaa0002'"));
    // Das Schloss merkt weiter nur auf diesem Gerät; eine neue Ansicht im Plan gilt danach wieder für alle
    await s.tap('.ag-pl-card [data-pv="lock"]');
    await s.tap('.ag-pl-card [data-pv="zoom-in"]');
    await s.tap('.ag-pl-card [data-pv="view-keep"]');
    await s.ev("r.querySelector('.ag-toast')?.remove(); return 1");
    const own = await s.ev("const st=r.querySelector('.ag-pl-card .ag-pl-view > .ag-pl-stage').getBoundingClientRect(); const f=r.querySelector('.ag-pl-card [data-pv-view]').getBoundingClientRect(); return st.width / f.width");
    check(`${tag}: Schloss und "Ansicht fixieren" in der Ansicht: dieses Gerät zeigt seinen eigenen Ausschnitt`, own > kv.view.z / 1000 + 0.05 && await s.ev("return !!JSON.parse(localStorage.getItem('alarmageddon.planview') || '{}').fl_aaaaaaaa0002"), String(own));
    await s.sim("const p=window.__planGet(); p.floors.find((x) => x.id === 'fl_aaaaaaaa0002').view = { z: 900, x: 50, y: 50 }; window.__setPlans(p.floors); return 1");
    await s.ev("r.host._fetch(); return 1");
    check(`${tag}: eine neue Ansicht im Plan (anderes Gerät) gilt wieder, die ältere eigene tritt zurück`, await s.waitFor("const st=r.querySelector('.ag-pl-card .ag-pl-view > .ag-pl-stage')?.getBoundingClientRect(); const f=r.querySelector('.ag-pl-card [data-pv-view]')?.getBoundingClientRect(); return !!st && Math.abs(st.width / f.width - 0.9) < 0.01"));

    // ----- Leuchten: die Zone voll, der Bereich darum schwach -----
    await s.sim("window.__setState('binary_sensor.bewegung_wohnzimmer', 'on'); return 1");
    check(`${tag}: Bewegung in der Zone: die Zone leuchtet voll, der Bereich nur schwach, andere Formen bleiben ruhig`, await s.waitFor(`const p=(id) => r.querySelector('.ag-pl-card polygon[data-id="' + id + '"]'); const z=p('rm_bbbbbbbb0001'), a=p(${JSON.stringify(W)}), b=p('rm_aaaaaaaa0024'); return !!z && z.classList.contains('warn') && !z.classList.contains('soft') && a.classList.contains('warn') && a.classList.contains('soft') && !b.classList.contains('warn')`));
    const fills = await s.ev(`const o=(id) => { const m=getComputedStyle(r.querySelector('.ag-pl-card polygon[data-id="' + id + '"]')).fill.match(/[\\d.]+/g) || []; return m.length > 3 ? Number(m[m.length - 1]) : 1; }; return [o('rm_bbbbbbbb0001'), o(${JSON.stringify(W)})]`);
    check(`${tag}: die Füllung der Zone ist deutlich kräftiger als die des Bereichs`, fills[0] > fills[1] * 2, JSON.stringify(fills));
    await s.sim("window.__setState('binary_sensor.bewegung_wohnzimmer', 'off'); window.__setState('binary_sensor.terrassentuer', 'on'); return 1");
    check(`${tag}: etwas Offenes nur im Bereich (nicht in der Zone): der Bereich leuchtet voll`, await s.waitFor(`const a=r.querySelector('.ag-pl-card polygon[data-id="' + ${JSON.stringify(W)} + '"]'); return a.classList.contains('warn') && !a.classList.contains('soft')`));
    await s.sim("window.__setState('binary_sensor.terrassentuer', 'off'); return 1");

    // ----- Home Assistant benennt den Bereich um und löscht ihn -----
    await s.sim("window.__setArea('wohnzimmer', 'Stube'); return 1");
    await s.ev("r.host._fetch(); return 1");
    check(`${tag}: Bereich in Home Assistant umbenannt: die Form heisst jetzt "Stube"`, await s.waitFor(`return r.host._data.plans.floors[1].rooms.find((x) => x.id === ${JSON.stringify(W)}).name === 'Stube' && [...r.querySelectorAll('.ag-pl-card .ag-pl-rlab')].some((x) => x.textContent === 'Stube')`));
    await s.sim("window.__setArea('wohnzimmer', null); return 1");
    await s.ev("r.host._fetch(); return 1");
    check(`${tag}: Bereich in Home Assistant gelöscht: die Form ist eine Zone mit dem letzten Namen, Form und Sensoren bleiben`, await s.waitFor(`const x=r.host._data.plans.floors[1].rooms.find((y) => y.id === ${JSON.stringify(W)}); return x.name === 'Stube' && !('area' in x) && x.pts.length === 6 && x.sensors.length >= 3`));
    await s.page.context().close();
  }
}
await browser.close();
done();
