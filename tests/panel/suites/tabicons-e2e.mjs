// 1.143.0 (Wunsch des Nutzers 2026-12-05: "überall, wo wir eine Reiterleiste haben, ist auch ein Symbol da"): die Suite geht durch das Panel und
// prüft jede sichtbare Reiterleiste (`.ag-seg`): jeder Reiter trägt ein Symbol, kein Reiter ist abgeschnitten, keine Leiste ragt aus ihrem Fenster.
// Ausgenommen sind nur Leisten, deren Reiter reine Zahlen oder Zeitwerte sind, die Kacheln der Sensoransicht (Kacheln mit Wert) und die Leisten der
// Stockwerke (das Symbol wählt der Nutzer je Stockwerk, auch "Kein Symbol"). Eine neue Leiste ohne Symbol lässt die Suite scheitern.
import { check, done, launch, open } from "../lib.mjs";

const J = JSON.stringify;
// data-seg (ganz oder als Anfang) → warum ohne Pflicht zum Symbol
const EXEMPT = [
  ["sv-range", "Zeitraum: reine Zeitwerte"], ["view-glow", "Sekunden"], ["plstep", "Schrittweite 1/5/20"], ["rpspeed", "Tempo"],
  ["sv-tabs", "Kacheln mit Wert"], ["planfloor", "Symbol je Stockwerk wählt der Nutzer"], ["plfloor", "Symbol je Stockwerk wählt der Nutzer"], ["rpfloor", "Symbol je Stockwerk wählt der Nutzer"],
  ["cam-camImages", "Anzahl"], ["cam-camGap", "Sekunden"], ["cam-every", "Sekunden"], ["cam-past_seconds", "Sekunden"], ["filmspeed", "Tempo"],
];
// Leisten, die diese Suite mindestens gesehen haben muss (sonst prüft sie zu wenig)
const MUST = ["tabs", "mode-", "layout", "view-layout", "view-group", "view-dir", "view-home", "log-pane", "sub", "wf-trigger", "sys-scope", "accprev", "trigger", "action", "op-root",
  "mon-op-root", "mon-opx", "mon-kind", "pltool", "plside", "plmode", "sv-panes", "waitmode", "gmode", "pltray", "plroomf", "p3pk", "cam-tabs", "cam-which", "cam-camImages", "cam-past_always", "cam-all", "film-"];

const SCAN = `const EXEMPT=${J(EXEMPT.map(([k]) => k))}; const out=[];
  for (const bar of r.querySelectorAll('.ag-seg')) {
    const box=bar.getBoundingClientRect(); if (!(box.width > 0 && box.height > 0)) continue;
    const name=bar.dataset.seg || (bar.classList.contains('ag-accprev-seg') ? 'accprev' : '?');
    const btns=[...bar.querySelectorAll(':scope > button')];
    const frame=(bar.closest('dialog') || r.host).getBoundingClientRect();
    const scrolls=/auto|scroll/.test(getComputedStyle(bar).overflowX);
    out.push({ name, exempt: EXEMPT.some((p) => name === p || name.startsWith(p)), n: btns.length,
      noIcon: btns.filter((b) => { const i=b.querySelector(':scope > svg'); return !i || !i.innerHTML.trim() || i.innerHTML.includes('undefined') || !(i.getBoundingClientRect().width > 0); }).map((b) => b.textContent.trim()),
      clipped: scrolls ? [] : btns.filter((b) => b.scrollWidth > b.clientWidth + 1 || [...b.querySelectorAll(':scope > span')].some((x) => x.scrollWidth > x.clientWidth + 1)).map((b) => b.textContent.trim()),
      over: !scrolls && (box.left < frame.left - 1 || box.right > frame.right + 1) });
  }
  return out;`;

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const seen = new Map();
    const scan = async (s, where) => {
      await s.page.waitForTimeout(250);
      const bars = await s.ev(SCAN);
      for (const b of bars) {
        const first = !seen.has(b.name);
        seen.set(b.name, true);
        if (b.exempt) continue;
        const ok = b.noIcon.length === 0 && b.clipped.length === 0 && !b.over && b.n >= 2;
        // Je Leiste eine Zeile beim ersten Mal; später nur noch, wenn etwas nicht stimmt
        if (first || !ok) check(`${tag}: ${where}: Leiste "${b.name}" (${b.n} Reiter): jeder mit Symbol, nichts abgeschnitten, im Fenster`, ok, J(b));
      }
      return bars;
    };
    const closeAll = (s) => s.ev("r.querySelectorAll('dialog[open]').forEach((d) => d.close()); return 1");

    // ----- Übersicht, Fenster "Ansicht", Sensoransicht -----
    let s = await open(browser, { mobile, lang, query: "&monitor=1&plan=sample&replay=sample" });
    await scan(s, "Übersicht");
    await s.tap('[data-list="view"]');
    await s.waitFor("return r.getElementById('ag-view').open");
    await scan(s, "Ansicht");
    await s.ev("r.querySelector('#ag-view [data-list=\"vhome\"][data-value=\"overview\"]').click(); return 1");
    await scan(s, "Ansicht, Standardansicht Übersicht");
    await s.ev("r.querySelector('#ag-view [data-list=\"vset\"][data-key=\"layout\"][data-value=\"plan\"]').click(); return 1");
    await scan(s, "Ansicht, Plan");
    await s.ev("r.querySelector('#ag-view [data-list=\"vset\"][data-key=\"layout\"][data-value=\"list\"]').click(); return 1");
    await s.ev("r.querySelector('#ag-view [data-list=\"vdone\"]').click(); return 1");
    await s.waitFor("return !r.getElementById('ag-view').open");
    await s.ev("r.querySelector('[data-act=\"more\"][data-entity=\"sensor.kuehlschrank_temperatur\"]').click(); return 1");
    await s.waitFor("return r.getElementById('ag-sensor').open && !!r.querySelector('#ag-sensor [data-seg=\"sv-panes\"]')");
    await scan(s, "Sensoransicht");
    await closeAll(s);

    // ----- Plan und Plan-Editor -----
    await s.ev("r.querySelector('[data-list-layout=\"plan\"]').click(); return 1");
    await s.waitFor("return !!r.querySelector('.ag-pl-stage')");
    await scan(s, "Plan");
    await s.ev("r.querySelector('[data-pv=\"edit\"]').click(); return 1");
    await s.waitFor("return r.getElementById('ag-planedit')?.open && !!r.querySelector('#ag-planedit [data-seg=\"pltool\"]')");
    await scan(s, "Plan-Editor");
    // 1.163.0 (Wunsch des Nutzers 2026-12-06): am Handy tragen die Werkzeuge ihren Namen, das Symbol steht darüber
    if (mobile) check(`${tag}: Plan-Editor am Handy: jedes Werkzeug mit Namen, das Symbol über dem Namen`, await s.ev(`const b=[...r.querySelectorAll('#ag-planedit [data-seg="pltool"] > button')];
      return b.length === 3 && b.every((x) => { const i=x.querySelector(':scope > svg').getBoundingClientRect(); const t=x.querySelector(':scope > span'); const q=t.getBoundingClientRect(); return t.textContent.trim().length > 0 && q.width > 0 && q.top >= i.bottom - 1; })`));
    for (const tab of await s.ev("return [...r.querySelectorAll('#ag-planedit [data-pe=\"side-tab\"]')].map((b) => b.dataset.tab)")) {
      await s.ev(`r.querySelector('#ag-planedit [data-pe="side-tab"][data-tab="${tab}"]').click(); return 1`);
      await scan(s, `Plan-Editor, Reiter ${tab}`);
    }
    // Fenster einer Form (Bereich oder Zone), eines Stockwerks und eines Sensors
    for (const [act, dlg] of [["room-edit", "ag-plroom"], ["floor-edit", "ag-plfloor"], ["mark-edit", "ag-plmark"]]) {
      // Die Seitenleiste zeichnet bei jedem Reiterwechsel neu: jeden Reiter frisch suchen
      let has = false;
      for (const tab of await s.ev("return [...r.querySelectorAll('#ag-planedit [data-pe=\"side-tab\"]')].map((b) => b.dataset.tab)")) {
        await s.ev(`r.querySelector('#ag-planedit [data-pe="side-tab"][data-tab="${tab}"]').click(); return 1`);
        await s.page.waitForTimeout(120);
        has = await s.ev(`const b=r.querySelector('#ag-planedit [data-pe="${act}"]'); if (b) b.click(); return !!b`);
        if (has) break;
      }
      if (!has) continue;
      await s.page.waitForTimeout(350);
      await scan(s, `Plan-Editor, Fenster ${dlg}`);
      await s.ev(`const d=[...r.querySelectorAll('dialog[open]')].filter((x) => x.id !== 'ag-planedit'); d.forEach((x) => x.close()); return 1`);
      await s.page.waitForTimeout(150);
    }
    check(`${tag}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();

    // ----- Fenster "3D-Modell bearbeiten": Art eines Stücks oder einer gezeichneten Wand (Wand | Block, 2026-12-15) -----
    s = await open(browser, { mobile, lang, query: "&plan=sample&plan3d=1" });
    await s.ev("r.querySelector('[data-list-layout=\"plan\"]').click(); return 1");
    await s.waitFor("return !!r.querySelector('.ag-pl-stage, [data-pl-3d]')");
    await s.ev("r.querySelector('[data-pv=\"edit\"]').click(); return 1");
    await s.waitFor("return r.getElementById('ag-planedit')?.open");
    await s.ev("r.host.plan3dEdit.open('fl_aaaaaaaa0002'); return 1");
    if (await s.waitFor("return !!r.querySelector('#ag-pl3d[open]') && r.host.plan3dEdit.geoState()==='ready'", 10000)) {
      await s.ev("const p=r.host.plan3dEdit; p.draft.walls=[[100, 100, 400, 100, 150, 90, 'block']]; p.sel={type:'drawn', i:0}; p.render(); return 1");
      await scan(s, "3D-Modell, gezeichneter Block");
      await s.ev("const p=r.host.plan3dEdit; const M=p.model(); p.sel={type:'piece', i:M.pieces.findIndex((q)=>!q.hidden), whole:false}; p.render(); return 1");
      await scan(s, "3D-Modell, Wandstück");
      // Kategorien der Möbel (2.30.0): beim Einsetzen und am gewählten Möbel
      await s.ev("const p=r.host.plan3dEdit; p.sel=null; p.tool='select'; p.placing='op'; p.placeKind='sofa'; p.render(); return 1");
      await scan(s, "3D-Modell, Einsetzen mit Kategorien");
      await s.ev("const p=r.host.plan3dEdit; p.placing=null; p.placeKind=null; p.draft.ops=[[300, 300, 400, 350, 'sofa']]; const M=p.model(); p.sel={type:'opening', i:M.openings.findIndex((o)=>o.kind==='sofa')}; p.render(); return 1");
      await scan(s, "3D-Modell, gewähltes Möbel");
    } else check(`${tag}: Fenster "3D-Modell bearbeiten" offen`, false);
    check(`${tag}: keine Fehler im Browser (3D-Modell)`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();

    // ----- Protokoll und Wiedergabe -----
    s = await open(browser, { mobile, lang, tab: "log", query: "&plan=sample&replay=sample" });
    await scan(s, "Protokoll");
    await s.ev("r.querySelectorAll('[data-log=toggle]').forEach((b) => b.getAttribute('aria-expanded') === 'false' && b.click()); return 1");
    await s.waitFor("return r.querySelectorAll('[data-log=replay]').length >= 1");
    await s.ev("[...r.querySelectorAll('[data-log=replay]')].pop().click(); return 1");
    await s.waitFor("const d=r.getElementById('ag-replay'); return d && d.open && !!d.querySelector('[data-rp-mark]')");
    await scan(s, "Wiedergabe");
    // Die Leiste der Stockwerke zeigt in der Wiedergabe das gewählte Symbol des Stockwerks (wie in der Ansicht des Plans)
    const rp = await s.ev("const u=r.host.replay; const f=u.s.floors[0]; const before=u._floorsHtml().includes('<svg'); f.icon='home'; const h=u._floorsHtml(); delete f.icon; return { before, withIcon: /data-id=\"[^\"]*\"[^>]*><svg/.test(h) }");
    check(`${tag}: Wiedergabe: ein Stockwerk mit gewähltem Symbol zeigt es in der Leiste, ohne Wahl keines`, rp.withIcon && !rp.before, J(rp));
    check(`${tag}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();

    // ----- Konfiguration: Sensoren, Aktionen (mit Überwachung), Meldungen, Anlage -----
    s = await open(browser, { mobile, lang, tab: "config", query: "&monitor=1" });
    await s.page.waitForTimeout(400);
    await scan(s, "Konfiguration › Sensoren");
    await s.tap('[data-sub="actions"]');
    await s.waitFor("return !!r.querySelector('.ag-wf-main')");
    await scan(s, "Konfiguration › Aktionen");
    // Editor eines Schritts "Gerät schalten" mit Rückgängig und einer Gruppe (Leisten "waitmode", "gmode")
    await s.ev(`const a=r.host.actions; a.ensureDraft(); a._setSteps(arg, "main"); a.saveState=null; a.render(); return 1`, [
      { type: "action", action: "siren.turn_on", target: ["siren.flur"], data: {}, restore: true, wait: false, undo_after: 120 },
      { type: "group", name: "Sirene", mode: "count", count: 3, seconds: 60, wait: false, steps: [{ type: "wait", seconds: 30 }] }]);
    await s.page.waitForTimeout(200);
    await s.ev("r.querySelector('.ag-wf-main > .ag-wf-step[data-index=\"0\"] [data-wf=\"edit\"]').click(); return 1");
    await s.waitFor("return r.getElementById('ag-step').open");
    await scan(s, "Schritt Gerät schalten");
    await closeAll(s);
    await s.ev("r.querySelector('.ag-wf-main > [data-index=\"1\"] [data-wf=\"edit\"]').click(); return 1");
    await s.waitFor("return r.getElementById('ag-step').open && !!r.querySelector('#ag-step [data-seg=\"gmode\"]')");
    await scan(s, "Aktions-Gruppe");
    await closeAll(s);
    await s.ev("r.querySelector('[data-wf=\"cancel\"]')?.click(); return 1");
    await s.page.waitForTimeout(200);
    await s.ev("r.querySelector('#ag-confirm [data-c=yes]')?.click(); return 1");
    // Überwachung: Regel mit Messwert (über, unter, ausserhalb), Verknüpfung, Arten der Schritte
    await s.ev("r.querySelector('[data-trigger=\"monitor\"]').click(); return 1");
    await s.waitFor("return !!r.querySelector('[data-wf=\"mon-add\"]')");
    await s.ev("r.querySelector('[data-wf=\"mon-add\"]').click(); return 1");
    await s.waitFor("return !!r.querySelector('dialog[open] [data-wf=\"mon-add-leaf\"]')");
    await s.ev("r.querySelector('dialog[open] [data-wf=\"mon-add-leaf\"][data-kind=\"value\"]').click(); return 1");
    await s.page.waitForTimeout(250);
    // Die Auswahl des Sensors steht im selben Fenster: den ersten Messwert nehmen, dann steht die Zeile der Bedingung da
    await s.waitFor("return !!r.querySelector('dialog[open] [data-wf=\"mon-check\"]')");
    await s.ev("r.querySelector('dialog[open] [data-wf=\"mon-check\"]').click(); r.querySelector('dialog[open] [data-wf=\"mon-pick-apply\"]').click(); return 1");
    await s.waitFor("return !!r.querySelector('dialog[open] [data-seg^=\"mon-opx\"]')");
    await scan(s, "Regel der Überwachung");
    await s.ev("r.querySelector('dialog[open] [data-wf=\"mon-leaf-op\"][data-value=\"outside\"]').click(); return 1");
    await scan(s, "Regel der Überwachung, ausserhalb");
    await closeAll(s);
    await s.ev("r.querySelector('#ag-confirm [data-c=yes]')?.click(); return 1");
    await s.page.waitForTimeout(200);
    // Die Schritte einer Regel stehen in der aufgeklappten Karte
    await s.ev("if (!r.querySelector('[data-wf=\"mon-step-add\"]')) r.querySelector('[data-wf=\"mon-fold\"]')?.click(); return 1");
    await s.page.waitForTimeout(250);
    const stepAdd = await s.ev("const b=r.querySelector('[data-wf=\"mon-step-add\"]'); if (b) b.click(); return !!b");
    if (stepAdd) {
      await s.waitFor("return !!r.querySelector('dialog[open] [data-seg=\"mon-kind\"]')");
      await scan(s, "Schritt der Überwachung");
      await closeAll(s);
      await s.ev("r.querySelector('#ag-confirm [data-c=yes]')?.click(); return 1");
    }
    check(`${tag}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();

    s = await open(browser, { mobile, lang, tab: "config", prefs: { sub: "notify" } });
    await s.page.waitForTimeout(400);
    await scan(s, "Konfiguration › Meldungen");
    await s.tap('[data-sub="system"]');
    await s.waitFor("return !!r.querySelector('[data-sys=\"permode\"]')");
    if (!(await s.ev("return r.querySelector('[data-sys=\"permode\"]').getAttribute('aria-checked') === 'true'"))) await s.ev("r.querySelector('[data-sys=\"permode\"]').click(); return 1");
    await scan(s, "Konfiguration › Anlage");
    await s.ev("r.querySelector('[data-sys=\"acc-open\"]').click(); return 1");
    await s.waitFor("return r.getElementById('ag-accent').open");
    await scan(s, "Akzentfarbe");
    await closeAll(s);
    // Routine: Auslöser, Aktion, Verknüpfung der Bedingungen
    await s.ev("r.querySelector('[data-sys=\"rt-add-page\"]').click(); return 1");
    await s.waitFor("return r.getElementById('ag-step').open && !!r.querySelector('#ag-step [data-seg=\"trigger\"]')");
    await scan(s, "Routine, nach Zeit");
    await s.ev("r.querySelector('#ag-step [data-sys=\"rt-seg\"][data-key=\"trigger\"][data-value=\"device\"]').click(); return 1");
    await s.waitFor("return !!r.querySelector('#ag-step [data-seg=\"op-root\"]')");
    await scan(s, "Routine, nach Gerät");
    check(`${tag}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();

    // ----- Kameras (2.48.0): Reiter der Übersicht, Kapitel, Fenster einer Kamera, Film im Protokoll -----
    s = await open(browser, { mobile, lang, query: "&cams=1" });
    await scan(s, "Übersicht mit Kameras");
    await s.tap('[data-tab="log"]');
    await s.waitFor("return !!r.querySelector('.ag-inc .ag-tag.cam')");
    await s.tap('.ag-inc:has(.ag-tag.cam) .ag-inc-head');
    await s.waitFor("return !!r.querySelector('.ag-film-range')");
    await scan(s, "Film im Protokoll");
    await s.tap('[data-tab="config"]');
    await s.tap('[data-sub="system"]');
    await s.waitFor("return !!r.querySelector('.ag-cams')");
    await s.tap('.ag-cams [data-cam="open"]');
    await s.tap('#ag-camlist [data-cam="tab"][data-v="set"]');
    await s.waitFor("return !!r.querySelector('#ag-camlist [data-seg=\"cam-past_always\"]')");
    await scan(s, "Fenster Kameras, Einstellungen");
    await s.ev("r.querySelector('#ag-camlist').close(); return 1");
    await s.ev("r.host.cameras.openEdit('camera.eingang'); return 1");
    await s.waitFor("return !!r.querySelector('#ag-camedit [data-seg=\"cam-all\"]')");
    await scan(s, "Fenster einer Kamera");
    await s.ev("r.querySelector('#ag-camedit').close(); return 1");
    await s.tap('[data-sub="actions"]');
    await s.waitFor("return !!r.querySelector('.ag-wf-step .k-camera')");
    await s.tap(".ag-wf-step:has(.k-camera) [data-wf='edit']");
    await s.waitFor("return !!r.querySelector('#ag-step [data-seg=\"cam-which\"]')");
    await scan(s, "Aktion Kamerabilder ans Handy");
    check(`${tag}: keine Fehler im Browser (Kameras)`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();

    // Die Werkzeuge des Plan-Editors sind nur auf dem Handy eine Reiterleiste (am Computer eine Schiene mit runden Knöpfen)
    const missing = MUST.filter((m) => (mobile || m !== "pltool") && ![...seen.keys()].some((k) => k === m || k.startsWith(m)));
    check(`${tag}: die Suite hat alle erwarteten Leisten gesehen (${seen.size})`, missing.length === 0, `fehlt: ${missing.join(", ")} | gesehen: ${[...seen.keys()].join(", ")}`);
    check(`${tag}: keine Leiste ohne Namen (data-seg)`, !seen.has("?"));
  }
}
await browser.close();
done();
