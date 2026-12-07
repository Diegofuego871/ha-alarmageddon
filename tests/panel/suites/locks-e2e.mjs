// 1.149.0 (Entscheid des Nutzers 2026-12-05): Schlösser (Domain lock) als reine Anzeige. Pille "Schlösser" im Fenster "Sensoren hinzufügen",
// eigene Liste der Anlage, Zeile in der Sensortabelle (ausgegraut, ohne Optionen des Alarms), Übersicht mit Zustand, Plan (platzieren, das
// gezeichnete Schloss mit beweglichem Bügel, Mini-Fenster), Sensoransicht, Knopf "Schloss" im Editor einer Regel der Überwachung (nur die
// Schlösser der Anlage), Anzeigename. Je Sprache, Computer und Handy, echte Klicks und Taps.
import { check, done, launch, open, outDir } from "../lib.mjs";

const J = JSON.stringify;
const LOCK = "lock.haustuer";
const CELLAR = "lock.keller";
const T = {
  de: { pill: "Schlösser", type: "Schloss", locked: "verriegelt", unlocked: "entriegelt", open: "offen", jammed: "klemmt", only: "Nur Anzeige", never: "löst nie einen Alarm aus", add: (n) => `Hinzufügen (${n})`,
    btn: "Schloss", pick: "Schlösser wählen", none: "noch kein Schloss", ev: "Entriegelt", evLocked: "Verriegelt", kpi: "entriegelt", saved: "Gespeichert", display: "Nur Anzeige", name: "Haustür Schloss", cellar: "Kellertür Schloss" },
  en: { pill: "Locks", type: "Lock", locked: "locked", unlocked: "unlocked", open: "open", jammed: "jammed", only: "Display only", never: "never triggers an alarm", add: (n) => `Add (${n})`,
    btn: "Lock", pick: "Choose locks", none: "No lock has been added", ev: "Unlocked", evLocked: "Locked", kpi: "unlocked", saved: "Saved", display: "Display only", name: "Haustür Schloss", cellar: "Kellertür Schloss" },
};

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    if (process.env.ONLY && !tag.includes(process.env.ONLY)) continue; // zum Eingrenzen: ONLY="de/Handy"
    const t = T[lang];
    const shot = (s, name) => s.page.screenshot({ path: `${outDir}locks-${name}-${lang}-${mobile ? "mobile" : "desktop"}.png` });

    // Werkzeug je Gerät: Maus am Computer, Finger (CDP-Berührung) am Handy (wie plan-e2e)
    const session = async (opts) => {
      const s = await open(browser, { mobile, lang, ...opts });
      const cdp = mobile ? await s.page.context().newCDPSession(s.page) : null;
      const off = () => s.page.evaluate(() => { const b = document.getElementById("panel-frame").getBoundingClientRect(); return { x: b.left, y: b.top }; });
      const centre = async (sel) => {
        const f = await off();
        for (let i = 0; i < 12; i++) {
          const ok = await s.ev(`const e=r.querySelector(${J(sel)}); if(!e) return null; e.scrollIntoView({block:'center'}); return true`);
          if (!ok) throw new Error(`nicht gefunden: ${sel}`);
          await s.page.waitForTimeout(160);
          const m = () => s.ev(`const b=r.querySelector(${J(sel)}).getBoundingClientRect(); return {x:Math.round(b.left+b.width/2),y:Math.round(b.top+b.height/2),vh:innerHeight,vw:innerWidth}`);
          const a = await m();
          await s.page.waitForTimeout(120);
          const b = await m();
          if (a.x === b.x && a.y === b.y && b.y > 0 && b.y < b.vh && b.x > 0 && b.x < b.vw) return { x: b.x + f.x, y: b.y + f.y };
        }
        throw new Error(`nicht erreichbar: ${sel}`);
      };
      const touch = async (x, y) => { await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }); await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await s.page.waitForTimeout(350); };
      return {
        ...s,
        click: async (sel) => { if (!mobile) return s.tap(sel); const c = await centre(sel); await touch(c.x, c.y); },
        pressAt: async (x, y) => (mobile ? touch(x, y) : s.page.mouse.click(x, y)),
        at: async (ux, uy) => {
          await s.ev(`r.querySelector('#ag-planedit [data-pe-stage]').scrollIntoView({block:'center'})`);
          await s.page.waitForTimeout(150);
          const b = await s.ev(`const e=r.querySelector('#ag-planedit [data-pe-stage]'); const b=e.getBoundingClientRect(); return {x:b.left,y:b.top,w:b.width,h:b.height,H:Number(e.style.getPropertyValue('--plh'))}`);
          const f = await off();
          return [f.x + b.x + (ux / 1000) * b.w, f.y + b.y + (uy / b.H) * b.h];
        },
        wait: (ms) => s.page.waitForTimeout(ms),
      };
    };
    const setLock = (s, id, value) => s.sim(`window.__setState(${J(id)}, ${J(value)})`);

    // ===== A: Konfiguration › Sensoren: Pille, Hinzufügen, Speichern, Zeile, Blatt, Anzeigename =====
    {
      const s = await session({ tab: "config", query: "&monitor=1" });
      await s.tap('[data-sub="sensors"]');
      await s.waitFor("return !!r.querySelector('.ag-tools [data-sen=\"add\"]')");
      check(`${tag}: ohne gewähltes Schloss steht keines in der Sensortabelle`, await s.ev(`return !r.querySelector('tr[data-row^="lock."]')`));
      await s.tap('.ag-tools [data-sen="add"]');
      await s.waitFor(`const d=r.getElementById('ag-pick'); return d.open && !!d.querySelector('[data-sen="pick-toggle"][data-ent="${LOCK}"]')`);
      const pills = await s.ev("return [...r.querySelectorAll('#ag-pick [data-sen=\"pick-filter\"]')].map((b) => [b.dataset.filter, b.textContent.trim()])");
      check(`${tag}: Fenster "Sensoren hinzufügen" hat die Pille "${t.pill}"`, pills.some(([k, label]) => k === "locks" && label === t.pill), J(pills));
      await s.tap('#ag-pick [data-sen="pick-filter"][data-filter="locks"]');
      check(`${tag}: die Pille zeigt nur die zwei Schlösser`, await s.waitFor(`const l=[...r.querySelectorAll('#ag-pick [data-sen="pick-toggle"]')].map((b) => b.dataset.ent).sort(); return JSON.stringify(l) === ${J(J([LOCK, CELLAR]))}`));
      const row = await s.ev(`const b=r.querySelector('#ag-pick [data-sen="pick-toggle"][data-ent="${LOCK}"]'); return { text: b.textContent.replace(/\\s+/g, ' ').trim(), drawn: !!b.querySelector('.ag-av svg.ag-lk .ag-lk-sh') && !!b.querySelector('.ag-av svg.ag-lk .ag-lk-bd') }`);
      check(`${tag}: die Zeile nennt Name und Art "${t.type}" und trägt das gezeichnete Schloss`, row.text.includes(t.name) && row.text.includes(t.type) && row.drawn, J(row));
      await shot(s, "pick");
      await s.tap(`#ag-pick [data-sen="pick-toggle"][data-ent="${LOCK}"]`);
      check(`${tag}: angekreuzt: "${t.add(1)}"`, await s.waitFor(`return r.querySelector('#ag-pick [data-sen="pick-add"]').textContent.trim() === ${J(t.add(1))}`));
      await s.tap('#ag-pick [data-sen="pick-add"]');
      await s.waitFor(`return !r.getElementById('ag-pick').open && !!r.querySelector('tr[data-row="${LOCK}"]')`);
      const tr = await s.ev(`const x=r.querySelector('tr[data-row="${LOCK}"]'); return { sub: x.querySelector('small')?.textContent || '', boxes: x.querySelectorAll('[data-box]').length, off: x.querySelectorAll('.ag-box.dis').length,
        changed: x.classList.contains('changed'), toggles: [...x.querySelectorAll('.ag-toggle')].every((b) => b.disabled), pen: !!x.querySelector('[data-sen="detail"]') }`);
      check(`${tag}: Zeile in der Sensortabelle: "${t.type} · ${t.locked}", Kästchen der Modi ausgegraut, nichts bedienbar`, tr.sub === `${t.type} · ${t.locked}` && tr.boxes === 0 && tr.off >= 3 && tr.toggles && tr.pen && tr.changed, J(tr));
      // "Alle" eines Modus nimmt das Schloss nie in eine Zone
      await s.tap('[data-sen="all"][data-mode="away"]');
      check(`${tag}: "Alle" eines Modus lässt das Schloss aus (nie in einer Zone)`, await s.ev(`const d=r.host.sensors.draft; return !['home','away','night'].some((m) => d.zones[m].has('${LOCK}')) && d.locks.has('${LOCK}') && !d.sensors.has('${LOCK}')`));
      await s.tap('[data-sen="all"][data-mode="away"]');
      await s.tap('.ag-foot [data-sen="save"]');
      check(`${tag}: gespeichert: der Server bekommt das Schloss in "locks", nie in "sensors" oder einer Zone`, await s.waitFor("return (window.parent.__zoneSaves || []).length > 0", 8000)
        && await s.sim(`const m=window.__zoneSaves.at(-1); return JSON.stringify(m.locks) === ${J(J([LOCK]))} && !m.sensors.includes('${LOCK}') && !Object.values(m.zones).flat().includes('${LOCK}') && !('${LOCK}' in (m.sensor_options || {}))`),
        J(await s.sim("return window.__zoneSaves?.at(-1)?.locks")));
      check(`${tag}: nach dem Neuladen steht die Zeile ohne Markierung da`, await s.waitFor(`const x=r.querySelector('tr[data-row="${LOCK}"]'); return !!x && !x.classList.contains('changed') && !r.host._wait && (r.host._system().locks || []).includes('${LOCK}')`, 30000));

      // Blatt des Schlosses: nur Anzeigename, Zustand und der Hinweis
      await s.tap(`[data-sen="detail"][data-ent="${LOCK}"]`);
      const sheetSel = mobile ? "#ag-sheet" : ".ag-side .ag-sheet";
      await s.waitFor(`return !!r.querySelector('${sheetSel} [data-lock-hint]')`);
      const sheet = await s.ev(`const x=r.querySelector('${sheetSel}'); return { title: x.querySelector('h3').textContent, state: x.querySelector('[data-lock-state]').textContent.trim(), hint: x.querySelector('[data-lock-hint]').textContent,
        switches: x.querySelectorAll('.ag-toggle').length, alias: !!x.querySelector('[data-sen="alias"]'), chips: x.querySelector('.ag-sv-meta').textContent, drawn: !!x.querySelector('.ag-side-head svg.ag-lk') }`);
      check(`${tag}: Blatt: Zustand "${t.locked}", Hinweis "${t.only}: ${t.never}", Anzeigename, keine Schalter des Alarms`, sheet.title === t.name && sheet.state === t.locked && sheet.hint.includes(t.only) && sheet.hint.includes(t.never) && sheet.switches === 0 && sheet.alias && sheet.chips.includes(t.type) && sheet.drawn, J(sheet));
      await shot(s, "sheet");
      // Anzeigename
      await s.tap(`${sheetSel} [data-sen="alias"]`);
      await s.waitFor("return r.getElementById('ag-senalias').open && !!r.querySelector('#ag-senalias [data-sen=\"alias-name\"]')");
      await s.ev(`const i=r.querySelector('#ag-senalias [data-sen="alias-name"]'); i.value='Schloss vorne'; i.dispatchEvent(new Event('input', { bubbles: true })); return 1`);
      await s.tap('#ag-senalias [data-sen="alias-save"]');
      check(`${tag}: Anzeigename eines Schlosses: der Server bekommt ihn, Tabelle und Blatt zeigen ihn`, await s.waitFor(`return !r.getElementById('ag-senalias').open && (r.querySelector('tr[data-row="${LOCK}"]')?.textContent || '').includes('Schloss vorne')`, 8000)
        && await s.sim(`return JSON.stringify(window.__aliasCalls) === ${J(J([{ entity_id: LOCK, name: "Schloss vorne" }]))}`), J(await s.sim("return window.__aliasCalls")));

      // Regel-Editor: der Knopf "Schloss" bietet nur das Schloss der Anlage an
      if (mobile) await s.ev("r.querySelector('#ag-sheet [data-sen=\"close-detail\"]')?.click(); return 1");
      await s.waitFor("return !r.getElementById('ag-sheet').open");
      await s.tap('[data-sub="actions"]');
      await s.waitFor("return !!r.querySelector('[data-trigger=\"monitor\"]')");
      await s.tap('[data-trigger="monitor"]');
      await s.waitFor("return !!r.querySelector('[data-wf=\"mon-add\"]') && !r.host._wait && !r.querySelector('.ag-ldwrap')", 10000);
      await s.tap('[data-wf="mon-add"]');
      await s.waitFor("return r.getElementById('ag-mon').open");
      const btns = await s.ev("return [...r.querySelectorAll('#ag-mon .ag-rtadd [data-wf=\"mon-add-leaf\"]')].map((b) => [b.dataset.kind, b.textContent.trim(), !!b.querySelector('svg.ag-lk')])");
      check(`${tag}: Regel-Editor: Knopf "${t.btn}" zwischen "Gerätezustand" und "Anlage scharf", mit dem gezeichneten Schloss`, J(btns.map((b) => b[0])) === J(["value", "state", "lock", "armed", "time"]) && btns[2][1] === t.btn && btns[2][2], J(btns));
      const rows = () => s.ev("return [...r.querySelectorAll('#ag-mon .ag-rtlist .ag-rtent')].map((x) => x.dataset.id)");
      const leaves = () => s.ev("return r.host.actions.mon.form.tree.items.map((i) => [i.kind, i.entity_id, i.state || ''])");
      await s.tap('#ag-mon [data-wf="mon-add-leaf"][data-kind="lock"][data-path=""]');
      await s.waitFor("return !!r.querySelector('#ag-mon .ag-rtlist .ag-rtent, #ag-mon .ag-rtnone')");
      const lp = await s.ev("const d=r.getElementById('ag-mon'); return { title: d.querySelector('.ag-ttl')?.textContent.trim(), multi: !!d.querySelector('[data-wf=\"mon-pick-apply\"]'), check: [...d.querySelectorAll('.ag-rtlist .ag-rtent')].every((x) => x.dataset.wf === 'mon-check') }");
      check(`${tag}: "${t.pick}": nur das Schloss der Anlage (das andere Schloss des Hauses fehlt), zum Ankreuzen`, lp.title === t.pick && lp.multi && lp.check && J(await rows()) === J([LOCK]), J([lp, await rows()]));
      await shot(s, "rulepick");
      await s.tap(`#ag-mon .ag-rtent[data-id="${LOCK}"]`);
      await s.tap('#ag-mon [data-wf="mon-pick-apply"]');
      await s.waitFor("return !r.querySelector('#ag-mon .ag-rtlist')");
      check(`${tag}: übernommen: eine Bedingung "Gerätezustand" für das Schloss, beginnt mit "${t.unlocked}"`, J(await leaves()) === J([["state", LOCK, "unlocked"]]), J(await leaves()));
      const leaf = await s.ev("const x=r.querySelector('#ag-mon .ag-rtleaf'); return { drawn: !!x.querySelector('.ag-rtdev svg.ag-lk'), lock: x.querySelector('.ag-rtdev').hasAttribute('data-lock'), opts: [...x.querySelectorAll('select option')].map((o) => o.textContent), name: x.querySelector('.ag-rtdev b').textContent }");
      check(`${tag}: die Bedingung trägt das Schloss-Symbol und die Zustände des Schlosses`, leaf.drawn && leaf.lock && leaf.opts.includes(t.locked) && leaf.opts.includes(t.unlocked) && leaf.opts.includes(t.jammed), J(leaf));
      // Unter "Gerätezustand" und "Messwert" stehen keine Schlösser
      await s.tap('#ag-mon [data-wf="mon-add-leaf"][data-kind="state"][data-path=""]');
      await s.waitFor("return r.querySelectorAll('#ag-mon .ag-rtlist .ag-rtent').length > 0");
      const dev = await rows();
      check(`${tag}: unter "Gerätezustand" werden keine Schlösser mehr angeboten`, dev.length > 0 && !dev.some((id) => id.startsWith("lock.")), J(dev));
      await s.tap('#ag-mon [data-wf="mon-pick-back"]');
      await s.tap('#ag-mon [data-wf="mon-add-leaf"][data-kind="value"][data-path=""]');
      await s.waitFor("return r.querySelectorAll('#ag-mon .ag-rtlist .ag-rtent').length > 0");
      const val = await rows();
      check(`${tag}: unter "Messwert" erscheinen Schlösser nie`, val.length > 0 && !val.some((id) => id.startsWith("lock.")), J(val));
      await s.tap('#ag-mon [data-wf="mon-pick-back"]');
      // Das Schloss der bestehenden Bedingung antippen: wieder nur Schlösser der Anlage, ein Tipp tauscht
      await s.tap('#ag-mon .ag-rtleaf .ag-rtdev[data-lock]');
      await s.waitFor("return !!r.querySelector('#ag-mon .ag-rtlist .ag-rtent')");
      check(`${tag}: eine Bedingung mit Schloss tauscht mit einem Tipp, wieder nur aus den Schlössern der Anlage`, J(await rows()) === J([LOCK]) && await s.ev("return r.querySelector('#ag-mon .ag-rtlist .ag-rtent').dataset.wf === 'mon-choose'"));
      check(`${tag}: A: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
      await s.page.context().close();
    }

    // ===== B: ohne Schloss der Anlage: der Knopf "Schloss" erklärt, wo man eines hinzufügt; eine bestehende Regel bleibt bearbeitbar =====
    {
      const s = await session({ tab: "config", query: "&monitor=1" });
      // Bestehende Regel mit einem Schloss als Gerätezustand (von früher), das der Anlage nicht hinzugefügt ist
      await s.sim(`window.__systems[0].monitors.push({ id: "m_schloss", name: "Schloss offen", enabled: true, tree: { op: "and", items: [{ kind: "state", entity_id: "${CELLAR}", state: "unlocked" }] }, hold: 0, margin: 0, remind: 0, steps_out: [{ type: "notify" }], steps_ok: [] })`);
      await s.frame.evaluate(() => document.querySelector("alarmageddon-panel")._fetch());
      await s.tap('[data-sub="actions"]');
      await s.waitFor("return !!r.querySelector('[data-trigger=\"monitor\"]')");
      await s.tap('[data-trigger="monitor"]');
      await s.waitFor("return !!r.querySelector('[data-wf=\"mon-add\"]') && !r.host._wait && !r.querySelector('.ag-ldwrap')", 10000);
      await s.tap('[data-wf="mon-add"]');
      await s.waitFor("return r.getElementById('ag-mon').open");
      await s.tap('#ag-mon [data-wf="mon-add-leaf"][data-kind="lock"][data-path=""]');
      check(`${tag}: ohne Schloss der Anlage: keine Zeile, Hinweis "${t.none} ..."`, await s.waitFor(`const d=r.getElementById('ag-mon'); return !d.querySelector('.ag-rtlist .ag-rtent') && (d.querySelector('.ag-rtnone')?.textContent || '').includes(${J(t.none)})`), await s.ev("return r.querySelector('#ag-mon .ag-rtlist')?.textContent"));
      await s.tap('#ag-mon [data-wf="mon-pick-back"]');
      await s.tap('#ag-mon [data-wf="mon-cancel-form"]');
      if (await s.waitFor("return r.getElementById('ag-confirm')?.open", 800)) await s.tap('#ag-confirm [data-c="yes"]');
      await s.waitFor("return !r.getElementById('ag-mon').open");
      await s.wait(300); // das Ereignis "close" des Fensters kommt verzögert und räumt das Formular ab
      const idx = await s.ev("return r.host.actions.mon.ensureDraft ? r.host.actions.mon.ensureDraft().monitors.findIndex((m) => m.id === 'm_schloss') : r.host._system().monitors.findIndex((m) => m.id === 'm_schloss')");
      await s.ev(`r.host.actions.mon.open(${idx}); return 1`);
      await s.waitFor("return r.getElementById('ag-mon').open && !!r.querySelector('#ag-mon .ag-rtleaf select')");
      const old = await s.ev("const x=r.querySelector('#ag-mon .ag-rtleaf'); const m=r.host.actions.mon; return { name: x.querySelector('.ag-rtdev b').textContent, state: x.querySelector('select').value, problems: m.problems(), tree: m.form.tree.items.map((i) => [i.kind, i.entity_id, i.state]) }");
      check(`${tag}: eine bestehende Regel mit einem Schloss als Gerätezustand bleibt gültig und bearbeitbar`, old.name === t.cellar && old.state === "unlocked" && old.problems.length === 0 && J(old.tree) === J([["state", CELLAR, "unlocked"]]), J(old));
      await s.tap('#ag-mon .ag-rtleaf .ag-rtdev');
      await s.waitFor("return r.querySelectorAll('#ag-mon .ag-rtlist .ag-rtent').length > 0");
      const again = await s.ev("return [...r.querySelectorAll('#ag-mon .ag-rtlist .ag-rtent')].map((x) => x.dataset.id).filter((id) => id.startsWith('lock.'))");
      check(`${tag}: ihre Auswahl "Gerätezustand" zeigt von den Schlössern nur das eigene`, J(again) === J([CELLAR]), J(again));
      check(`${tag}: B: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
      await s.page.context().close();
    }

    // ===== C: Übersicht (Liste und Karten), Plan, Mini-Fenster, Sensoransicht, Editor des Plans =====
    {
      const s = await session({ query: "&locks=1&plan=sample&monitor=1", ...(mobile ? {} : { size: { width: 1400, height: 950 } }), prefs: { "@alarmageddon_view": "" } });
      const layout = async (name) => { await s.tap(`[data-list-layout="${name}"]`); await s.wait(150); };
      const item = (id) => s.ev(`const x=r.querySelector('[data-act="more"][data-entity="${id}"]'); if(!x) return null; const tagEl=x.querySelector('.ag-tag'); return { text: x.textContent.replace(/\\s+/g, ' ').trim(), tag: tagEl?.textContent.trim() || '', cls: tagEl?.className || '',
        drawn: !!x.querySelector('.ag-av svg.ag-lk'), open: !!x.querySelector('.ag-av svg.ag-lkg.open'), go: !!x.querySelector('svg.ag-lkg.go'), h: Math.round(x.getBoundingClientRect().height), act: x.classList.contains('act') }`);

      // ----- Karten -----
      await layout("cards");
      await s.waitFor(`return !!r.querySelector('.ag-lcard[data-entity="${LOCK}"]')`);
      const c0 = await item(LOCK);
      check(`${tag}: Karte des Schlosses: Zustand "${t.locked}" (ruhig), Art "${t.type}", gezeichnetes Schloss geschlossen`, c0.tag === t.locked && c0.cls.includes("ok") && c0.text.includes(t.type) && c0.drawn && !c0.open && !c0.act, J(c0));
      const heights = await s.ev("return [...new Set([...r.querySelectorAll('.ag-lcard')].map((x) => Math.round(x.getBoundingClientRect().height)))]");
      check(`${tag}: die Karten der Übersicht bleiben gleich hoch`, heights.length === 1, J(heights));
      await setLock(s, LOCK, "unlocked");
      check(`${tag}: entriegelt: "${t.unlocked}" in der Farbe eines offenen Sensors, der Bügel offen, ohne Bewegung`, await s.waitFor(`const x=r.querySelector('.ag-lcard[data-entity="${LOCK}"]'); return x?.querySelector('.ag-tag')?.textContent.trim() === ${J(t.unlocked)}`)
        && (await item(LOCK)).cls.includes("warn") && (await item(LOCK)).open && !(await item(LOCK)).go && (await item(LOCK)).act, J(await item(LOCK)));
      await shot(s, "cards");
      await setLock(s, LOCK, "open");
      check(`${tag}: offen: "${t.open}"`, await s.waitFor(`return r.querySelector('.ag-lcard[data-entity="${LOCK}"] .ag-tag')?.textContent.trim() === ${J(t.open)}`));
      await setLock(s, LOCK, "jammed");
      check(`${tag}: klemmt: "${t.jammed}" als Störung (rot), zählt unter "Probleme"`, await s.waitFor(`return r.querySelector('.ag-lcard[data-entity="${LOCK}"] .ag-tag')?.textContent.trim() === ${J(t.jammed)}`) && (await item(LOCK)).cls.includes("err")
        && await s.ev(`return r.host.list.rows().filter((x) => r.host.list._matches(x, 'problems')).some((x) => x.id === '${LOCK}')`), J(await item(LOCK)));
      await setLock(s, LOCK, "locked");
      await s.waitFor(`return r.querySelector('.ag-lcard[data-entity="${LOCK}"] .ag-tag')?.textContent.trim() === ${J(t.locked)}`);

      // ----- Liste (am Handy sind Karten und Liste dieselbe Darstellung) -----
      await layout("list");
      await s.waitFor(`return !!r.querySelector('[data-act="more"][data-entity="${LOCK}"]')`);
      const l0 = await item(LOCK);
      check(`${tag}: Liste: Zeile des Schlosses mit Zustand "${t.locked}" und dem gezeichneten Schloss`, l0.text.includes(t.name) && l0.text.includes(t.locked) && l0.drawn, J(l0));
      if (!mobile) {
        const zone = await s.ev(`return [...r.querySelectorAll('tr.ag-lrow[data-entity="${LOCK}"] .ag-ztag')].map((x) => x.textContent.trim())`);
        check(`${tag}: Spalte "Anlagen": "${t.display}" statt einer Zone`, zone.length === 1 && zone[0].endsWith(t.display), J(zone));
        check(`${tag}: der Tabellenkopf klebt weiter`, await s.ev("const th=r.querySelector('.ag-ltable th'); return getComputedStyle(th).position === 'sticky' || getComputedStyle(th.parentElement).position === 'sticky'"));
      }

      // ----- Plan -----
      await layout("plan");
      await s.waitFor("return !!r.querySelector('.ag-pl-stage .ag-pl-mk')");
      if (!(await s.ev(`return !!r.querySelector('.ag-pl-stage [data-pv="mark"][data-entity="${LOCK}"]')`))) await s.ev("const b=[...r.querySelectorAll('[data-pv=\"floor\"]')].find((x) => x.dataset.id === 'fl_aaaaaaaa0002'); if (b) b.click(); return 1");
      await s.waitFor(`return !!r.querySelector('.ag-pl-stage [data-pv="mark"][data-entity="${LOCK}"]')`);
      const mark = () => s.ev(`const b=r.querySelector('.ag-pl-stage [data-pv="mark"][data-entity="${LOCK}"]'); const g=b.querySelector('svg.ag-lkg'); const sh=g?.querySelector('.ag-lk-sh'); const bd=g?.querySelector('.ag-lk-bd');
        return { cls: b.className, label: b.getAttribute('aria-label'), drawn: !!g, open: !!g?.classList.contains('open'), go: !!g?.classList.contains('go'), delay: g?.style.getPropertyValue('--lk-d') || '',
          anim: sh ? getComputedStyle(sh).animationName : '', body: bd ? getComputedStyle(bd).animationName : '', tf: sh ? getComputedStyle(sh).transform : '', flt: !!b.querySelector('.ag-pl-flt') }`);
      const m0 = await mark();
      check(`${tag}: Plan: das Schloss steht als gezeichnetes Schloss da, geschlossen und ruhig; beim Laden bewegt sich nichts`, m0.drawn && !m0.open && !m0.go && m0.anim === "none" && !/\bwarn\b/.test(m0.cls) && m0.label.includes(t.locked), J(m0));
      await shot(s, "plan");
      // Neuzeichnen ohne Wechsel (ein anderer Sensor ändert sich): keine Bewegung
      await s.sim("window.__setState('binary_sensor.fenster_kueche', 'on')");
      await s.wait(300);
      check(`${tag}: ein Neuzeichnen ohne Wechsel des Schlosses bewegt den Bügel nicht`, !(await mark()).go, J(await mark()));
      await s.sim("window.__setState('binary_sensor.fenster_kueche', 'off')");
      // Echter Wechsel: Bügel klappt auf, Farbe eines offenen Sensors
      await setLock(s, LOCK, "unlocked");
      await s.waitFor(`return !!r.querySelector('.ag-pl-stage [data-pv="mark"][data-entity="${LOCK}"] svg.ag-lkg.open')`);
      const m1 = await mark();
      check(`${tag}: entriegelt: Akzentfarbe wie ein offener Sensor (Klasse warn), der Bügel klappt auf (Bewegung ag-lk-open, Körper nickt)`, /\bwarn\b/.test(m1.cls) && m1.open && m1.go && m1.anim === "ag-lk-open" && m1.body === "ag-lk-nod" && /^-\d+ms$/.test(m1.delay) && m1.label.includes(t.unlocked), J(m1));
      // Während der Bewegung neu gezeichnet: sie läuft weiter (negative Verzögerung wächst), danach steht der Bügel offen und still
      await s.wait(120);
      await s.sim("window.__setState('binary_sensor.fenster_kueche', 'on')");
      await s.wait(120);
      const m2 = await mark();
      check(`${tag}: ein Neuzeichnen mitten in der Bewegung setzt sie fort statt neu zu beginnen`, !m2.go || Number(m2.delay.replace(/[^\d]/g, "")) > Number(m1.delay.replace(/[^\d]/g, "")), J([m1.delay, m2.delay]));
      await s.wait(600);
      await s.sim("window.__setState('binary_sensor.fenster_kueche', 'off')");
      await s.wait(300);
      const m3 = await mark();
      check(`${tag}: nach der Bewegung steht der Bügel offen und still (auch nach weiterem Neuzeichnen)`, m3.open && !m3.go && m3.anim === "none" && m3.tf !== "none", J(m3));
      await shot(s, "plan-unlocked");
      // Mini-Fenster
      await s.tap(`.ag-pl-stage [data-pv="mark"][data-entity="${LOCK}"]`);
      await s.waitFor("return !!r.querySelector('.ag-pl-tip')");
      const tip = await s.ev("const x=r.querySelector('.ag-pl-tip'); return { name: x.querySelector('b').textContent, lines: [...x.querySelectorAll('.ag-pl-tipline')].map((l) => l.textContent.replace(/\\s+/g, ' ').trim()), drawn: !!x.querySelector('.ag-pl-tiphead svg.ag-lk'), open: !!x.querySelector('[data-pv-tipopen]') }");
      check(`${tag}: Mini-Fenster: Zustand "${t.unlocked}", Batterie, letzte Änderung, "Öffnen"`, tip.name === t.name && tip.lines.some((l) => l.endsWith(t.unlocked)) && tip.lines.some((l) => l.includes("64 %")) && tip.lines.length >= 3 && tip.drawn && tip.open, J(tip));
      await shot(s, "tip");
      // Sensoransicht über "Öffnen"
      await s.tap(".ag-pl-tip [data-pv-tipopen]");
      await s.waitFor("return r.getElementById('ag-sensor').open && !!r.querySelector('#ag-sensor .ag-sv-kpis, #ag-sensor .ag-sv-chart svg')", 8000);
      const sv = await s.ev(`const d=r.getElementById('ag-sensor'); return { title: d.querySelector('.ag-sv-name b').textContent, pill: d.querySelector('.ag-sv-pill').textContent.trim(), pillCls: d.querySelector('.ag-sv-pill').className, chips: d.querySelector('.ag-sv-meta')?.textContent || '',
        tabs: [...d.querySelectorAll('.ag-sv-tile')].map((b) => b.dataset.tab), tile: d.querySelector('.ag-sv-tile[data-tab="state"] b').textContent, text: d.textContent, drawn: !!d.querySelector('.ag-sv-head .ag-av svg.ag-lkg.open'), flavor: d.querySelector('.ag-sv').dataset.flavor }`);
      check(`${tag}: Sensoransicht: Titel, Zustand "${t.unlocked}", Art "${t.type}", Reiter Verlauf, Batterie, Gerät`, sv.title === t.name && sv.pill === t.unlocked && sv.pillCls.includes("act") && sv.chips.includes(t.type) && sv.tabs.includes("state") && sv.tabs.includes("battery") && sv.tabs.includes("device") && !sv.tabs.includes("value") && sv.tile.startsWith(t.unlocked) && sv.drawn, J({ ...sv, text: "" }));
      check(`${tag}: Sensoransicht: Ereignisse heissen "${t.ev}" und "${t.evLocked}" (je Wechsel eine Zeile, seit 1.170.0), die Kennzahlen "${t.kpi}"`, sv.text.includes(t.ev) && sv.text.includes(t.evLocked) && sv.text.includes(t.kpi), sv.text.slice(0, 400));
      await shot(s, "sensorview");
      await s.ev("r.getElementById('ag-sensor').close(); return 1");
      // Klemmt: Störung wie "nicht erreichbar"
      await setLock(s, LOCK, "jammed");
      check(`${tag}: klemmt: Störung auf dem Plan (gestrichelt mit rotem "!"), nie die Farbe eines offenen Sensors`, await s.waitFor(`const b=r.querySelector('.ag-pl-stage [data-pv="mark"][data-entity="${LOCK}"]'); return /\\bgone\\b/.test(b.className) && !/\\bwarn\\b/.test(b.className) && !!b.querySelector('.ag-pl-flt') && b.getAttribute('aria-label').includes(${J(t.jammed)})`), J(await mark()));
      await setLock(s, LOCK, "unavailable");
      check(`${tag}: nicht erreichbar: wie jeder Sensor (Symbol "offline")`, await s.waitFor(`const b=r.querySelector('.ag-pl-stage [data-pv="mark"][data-entity="${LOCK}"]'); return /\\bgone\\b/.test(b.className) && !b.querySelector('svg.ag-lkg')`));
      await setLock(s, LOCK, "locked");
      await s.waitFor(`return !!r.querySelector('.ag-pl-stage [data-pv="mark"][data-entity="${LOCK}"] svg.ag-lkg:not(.open)')`);
      check(`${tag}: zurück aus "nicht erreichbar": keine Bewegung (kein echter Wechsel)`, !(await mark()).go, J(await mark()));
      check(`${tag}: das Schloss "Ansicht sperren" des Plans ist unverändert (eigener Knopf, eigenes Schloss)`, await s.ev("const b=r.querySelector('.ag-pl-card [data-pv=lock]'); return !!b.querySelector('svg.ag-lk .ag-lk-sh') && !b.querySelector('svg.ag-lkg')"));

      // ----- Editor des Plans: das zweite Schloss platzieren und speichern -----
      await s.click('.ag-pl-card [data-pv="edit"]');
      await s.waitFor("return r.getElementById('ag-planedit').open && !!r.querySelector('#ag-planedit [data-pe-stage]')");
      const ed = await s.ev(`const d=r.getElementById('ag-planedit'); const mk=d.querySelector('[data-pe-mark="${LOCK}"]'); return { mark: !!mk, drawn: !!mk?.querySelector('svg.ag-lk'), go: !!mk?.querySelector('svg.go') }`);
      check(`${tag}: Editor: das platzierte Schloss steht mit seinem Symbol auf der Fläche, ohne Bewegung`, ed.mark && ed.drawn && !ed.go, J(ed));
      // Reiter "Sensoren" der Seitenleiste, dort die Ablage
      await s.ev("const b=[...r.querySelectorAll('#ag-planedit .ag-pl-sidetabs button')].find((x) => /sensor/i.test(x.dataset.tab || x.dataset.id || x.dataset.side || x.textContent)); if (b && !b.classList.contains('on')) b.click(); return 1");
      await s.waitFor(`return !!r.querySelector('#ag-planedit [data-pe="tray"][data-id="${CELLAR}"]')`, 5000);
      const tray = await s.ev(`const x=r.querySelector('#ag-planedit [data-pe="tray"][data-id="${CELLAR}"]'); return x ? { text: x.textContent.replace(/\\s+/g, ' ').trim(), drawn: !!x.querySelector('.ag-av svg.ag-lk') } : null`);
      check(`${tag}: Editor: das noch nicht platzierte Schloss steht in der Liste der Sensoren`, tray && tray.text.includes(t.cellar) && tray.drawn, J(tray));
      await s.click(`#ag-planedit [data-pe="tray"][data-id="${CELLAR}"]`);
      await s.wait(900);
      const [x, y] = await s.at(300, 520);
      await s.pressAt(x, y);
      await s.wait(300);
      const placed = await s.ev(`const f=r.host.planEdit.draft.floors.find((fl) => fl.marks.some((m) => m.e === '${CELLAR}')); const m=f?.marks.find((q) => q.e === '${CELLAR}'); return m ? { x: m.x, y: m.y } : null`);
      check(`${tag}: Editor: Tippen auf die Fläche platziert das Schloss wie jeden Sensor`, placed && Math.abs(placed.x - 300) <= 8 && Math.abs(placed.y - 520) <= 8, J(placed));
      await s.click('#ag-planedit [data-pe="save"]');
      check(`${tag}: gespeichert: der Plan des Servers trägt das Schloss`, await s.waitFor("return true", 100) && await (async () => { for (let i = 0; i < 40; i++) { if (await s.sim(`return window.__planGet().floors.some((f) => f.marks.some((m) => m.e === '${CELLAR}'))`)) return true; await s.wait(150); } return false; })());
      check(`${tag}: C: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
      await s.page.context().close();
    }
  }
}
await browser.close();
done();
