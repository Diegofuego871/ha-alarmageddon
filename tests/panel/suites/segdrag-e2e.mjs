// Kapsel greifen und ziehen (1.163.0, Wunsch des Nutzers 2026-12-06: "überall, wo wir so eine Tab-Bar haben, möchte ich den aktiven Tab mit dem Touch
// greifen und rüber sliden ... an der richtigen Stelle loslassen, mit dem gleichen Nachfedereffekt"). Jede Reiterleiste mit Kapsel (.ag-seg) nutzt
// denselben Mechanismus im Panel (_segGrab, _segMove, _segDrop): geprüft an den Hauptreitern, den Reitern der Konfiguration, der Darstellung der
// Übersicht, einer Leiste in einem Fenster und der Stockwerk-Leiste des Plan-Editors (das Plus ist nie Ziel). Mitten in der Geste folgt die Kapsel dem
// Finger und der Reiter unter ihr leuchtet; Loslassen wählt ihn wie ein Tipp, die Kapsel federt an ihren Platz. Kurze, senkrechte und Maus-Gesten
// wählen nichts. Je Sprache, Computer und Handy (Fingergesten als Pointer-Ereignisse).
import { check, done, launch, open } from "../lib.mjs";

const J = JSON.stringify;
const browser = await launch();

// Geste vom gewählten Reiter der Leiste `bar` zum Reiter `to` (oder um dx/dy Pixel); keep = nicht loslassen
const gesture = (s, bar, { to = null, dx = 0, dy = 0, type = "touch", keep = false }) => s.ev(`
  const b=r.querySelector(${J(bar)} + ' > button.on'); const q=b.getBoundingClientRect(); const x0=q.left+q.width/2, y0=q.top+q.height/2;
  let W=${dx}, H=${dy};
  ${to ? `const t=r.querySelector(${J(to)}).getBoundingClientRect(); W=t.left+t.width/2-x0; H=t.top+t.height/2-y0;` : ""}
  const o=(x, y) => ({ bubbles: true, composed: true, pointerId: 21, pointerType: ${J(type)}, isPrimary: true, button: 0, clientX: x, clientY: y });
  b.dispatchEvent(new PointerEvent('pointerdown', o(x0, y0)));
  window.__sg={ o, x0, y0, W, H };
  for (let i=1; i<=8; i++) window.dispatchEvent(new PointerEvent('pointermove', o(x0 + W*i/8, y0 + H*i/8)));
  if (!${keep}) window.dispatchEvent(new PointerEvent('pointerup', o(x0 + W, y0 + H)));
  return 1`);
const release = (s) => s.ev("const g=window.__sg; window.dispatchEvent(new PointerEvent('pointerup', g.o(g.x0 + g.W, g.y0 + g.H))); return 1");
// Die Kapsel steht (nach dem Nachfedern) beim gewählten Reiter
const pillAtOn = (s, bar) => s.waitFor(`const b=r.querySelector(${J(bar)}); const p=b?.querySelector(':scope > .ag-pill'); const on=b?.querySelector(':scope > button.on');
  if (!p || !on || b.hasAttribute('data-seg-hold')) return false; const m=new DOMMatrixReadOnly(getComputedStyle(p).transform); return Math.abs(m.m41 - on.offsetLeft) < 1.5 && Math.abs(p.offsetWidth - on.offsetWidth) < 1.5 && !p.getAnimations().length`, 4000);

for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const s = await open(browser, mobile ? { mobile: true, lang, query: "&plan=sample" } : { lang, query: "&plan=sample", size: { width: 1400, height: 950 } });
    const TABS = '[data-seg="tabs"]';
    await s.waitFor(`return !!r.querySelector('${TABS} > button.on[data-tab="overview"]')`);

    // ----- Hauptreiter: mitten in der Geste -----
    const p0 = await s.ev(`return new DOMMatrixReadOnly(getComputedStyle(r.querySelector('${TABS} > .ag-pill')).transform).m41`);
    await gesture(s, TABS, { to: `${TABS} > button[data-tab="log"]`, keep: true });
    const mid = await s.ev(`const b=r.querySelector('${TABS}'); const p=b.querySelector(':scope > .ag-pill'); const log=b.querySelector('[data-tab="log"]');
      return { hold: b.hasAttribute('data-seg-hold'), drag: b.classList.contains('ag-seg-drag'), near: b.querySelector('.ag-seg-near')?.dataset.tab || '', x: new DOMMatrixReadOnly(getComputedStyle(p).transform).m41, to: log.offsetLeft, tab: r.host._tab }`);
    check(`${tag}: Hauptreiter: die gegriffene Kapsel folgt dem Finger, der Reiter darunter leuchtet, gewählt ist noch nichts`, mid.hold && mid.drag && mid.near === "log" && mid.x > p0 + 20 && Math.abs(mid.x - mid.to) < 30 && mid.tab === "overview", J({ ...mid, p0 }));
    await release(s);
    check(`${tag}: Hauptreiter: losgelassen über "Protokoll": Protokoll gewählt`, await s.waitFor("return r.host._tab === 'log'"), await s.ev("return r.host._tab"));
    check(`${tag}: Hauptreiter: die Kapsel federt an den neuen Reiter, nichts bleibt gehalten`, await pillAtOn(s, TABS));

    // Ganz nach rechts gezogen: der letzte Reiter
    await gesture(s, TABS, { dx: 600 });
    check(`${tag}: Hauptreiter: weit über das Ende gezogen: der letzte Reiter (Konfiguration), die Kapsel bleibt in der Leiste`, await s.waitFor("return r.host._tab === 'config'"), await s.ev("return r.host._tab"));
    await pillAtOn(s, TABS);

    // ----- Nicht zu empfindlich -----
    await gesture(s, TABS, { dx: -5 });
    await s.page.waitForTimeout(150);
    check(`${tag}: ein kurzes Zucken (5 px) ist ein Tipp, kein Ziehen`, (await s.ev("return r.host._tab")) === "config" && !(await s.ev(`return r.querySelector('${TABS}').hasAttribute('data-seg-hold')`)));
    await gesture(s, TABS, { dx: -60, dy: 0, type: "mouse" });
    await s.page.waitForTimeout(150);
    check(`${tag}: mit der Maus zieht nichts (dort genügt der Klick)`, (await s.ev("return r.host._tab")) === "config");
    await gesture(s, TABS, { dx: -12, dy: -60 });
    await s.page.waitForTimeout(150);
    check(`${tag}: zuerst senkrecht (Scrollen): kein Wechsel`, (await s.ev("return r.host._tab")) === "config");
    // Hin und zurück: bleibt
    await gesture(s, TABS, { dx: -200, keep: true });
    await s.ev("const g=window.__sg; for (let i=1; i<=8; i++) window.dispatchEvent(new PointerEvent('pointermove', g.o(g.x0 - 200 + 200*i/8, g.y0))); g.W=0; return 1");
    await release(s);
    check(`${tag}: hin und zurück gezogen: der Reiter bleibt, die Kapsel kehrt an ihren Platz`, (await s.ev("return r.host._tab")) === "config" && await pillAtOn(s, TABS));

    // ----- Reiter der Konfiguration -----
    const SUB = '[data-seg="sub"]';
    await s.waitFor(`return !!r.querySelector('${SUB} > button.on')`);
    await s.ev(`r.querySelector('${SUB} > button[data-sub="sensors"]').click(); return 1`);
    await s.waitFor(`return !!r.querySelector('${SUB} > button.on[data-sub="sensors"]')`);
    await pillAtOn(s, SUB);
    await gesture(s, SUB, { to: `${SUB} > button[data-sub="system"]` });
    check(`${tag}: Reiter der Konfiguration: von "Sensoren" nach "Anlage" gezogen`, await s.waitFor(`return r.host._sub === 'system' && !!r.querySelector('${SUB} > button.on[data-sub="system"]')`), await s.ev("return r.host._sub"));
    check(`${tag}: Reiter der Konfiguration: die Kapsel steht danach bei "Anlage"`, await pillAtOn(s, SUB));

    // ----- Darstellung der Übersicht -----
    await s.ev(`r.querySelector('${TABS} > button[data-tab="overview"]').click(); return 1`);
    const LAY = '[data-seg="layout"]';
    await s.waitFor(`return !!r.querySelector('${LAY} > button.on')`);
    const lay0 = await s.ev(`return r.querySelector('${LAY} > button.on').dataset.listLayout`);
    const layTo = lay0 === "cards" ? "list" : "cards";
    await gesture(s, LAY, { to: `${LAY} > button[data-list-layout="${layTo}"]` });
    check(`${tag}: Darstellung der Übersicht: gezogen von "${lay0}" nach "${layTo}"`, await s.waitFor(`return r.host.list.view.layout === ${J(layTo)}`), await s.ev("return r.host.list.view.layout"));

    // ----- Leiste in einem Fenster ("Ansicht", Standardansicht) -----
    // Gleich nach der Geste ein Tipp ausserhalb der Leiste: er wirkt sofort (nur der Klick in der gezogenen Leiste gehört zur Geste)
    await s.tap('[data-list="view"]');
    check(`${tag}: ein Tipp gleich nach dem Ziehen ausserhalb der Leiste wirkt sofort ("Ansicht" öffnet sich)`, await s.waitFor("return r.getElementById('ag-view').open && !!r.querySelector('#ag-view [data-seg=\"view-home\"] > button.on')"));
    const HOME = '#ag-view [data-seg="view-home"]';
    await s.ev(`r.querySelector('${HOME} > button.on').scrollIntoView({ block: 'center' }); return 1`);
    await s.page.waitForTimeout(300);
    const home0 = await s.ev(`return r.querySelector('${HOME} > button.on').dataset.value`);
    await gesture(s, HOME, { to: `${HOME} > button[data-value="log"]` });
    check(`${tag}: Fenster "Ansicht": auch dort lässt sich die Kapsel ziehen (Standardansicht "${home0}" → "log")`, await s.waitFor(`return !!r.querySelector('${HOME} > button.on[data-value="log"]')`));
    await s.ev("r.getElementById('ag-view').close(); return 1");

    // ----- Mehrzeilige Leiste (1.164.1, Meldung des Nutzers 2026-12-06: "nur links und rechts, nicht herunter oder diagonal"): die Modi der Aktionen -----
    {
      const m = await open(browser, mobile ? { mobile: true, lang, tab: "config", query: "&monitor=1" } : { lang, tab: "config", query: "&monitor=1", size: { width: 1400, height: 950 } });
      await m.tap('[data-sub="actions"]');
      const WF = '[data-seg="wf-trigger"]';
      await m.waitFor(`return !!r.querySelector('${WF} > button.on')`, 8000);
      const rows = await m.ev(`const b=r.querySelector('${WF}'); const on=b.querySelector(':scope > button.on'); const bs=[...b.querySelectorAll(':scope > button')];
        const other=bs.filter((x) => x.offsetTop !== on.offsetTop); const diag=other.find((x) => x.offsetLeft !== on.offsetLeft) || null; const below=other.find((x) => x.offsetLeft === on.offsetLeft) || null;
        return { rows: b.hasAttribute('data-seg-rows'), multi: new Set(bs.map((x) => x.offsetTop)).size > 1, touch: getComputedStyle(on).touchAction, diag: diag?.dataset.trigger || '', below: below?.dataset.trigger || '' }`);
      check(`${tag}: Modi der Aktionen: eine Leiste in mehreren Zeilen trägt data-seg-rows, dort gehört der gewählte Reiter dem Finger in jede Richtung`, rows.rows === rows.multi && (!rows.multi || rows.touch === "none"), J(rows));
      if (rows.multi && rows.diag) {
        await gesture(m, WF, { to: `${WF} > button[data-trigger="${rows.diag}"]`, keep: true });
        const midM = await m.ev(`const b=r.querySelector('${WF}'); const p=b.querySelector(':scope > .ag-pill'); const on=b.querySelector(':scope > button.on');
          return { near: b.querySelector('.ag-seg-near')?.dataset.trigger || '', hold: b.hasAttribute('data-seg-hold'), y: new DOMMatrixReadOnly(getComputedStyle(p).transform).m42, on: on.offsetTop, w: p.offsetWidth, ow: on.offsetWidth }`);
        // Unterwegs über die Mitte (dort liegt am Handy der breite Reiter "Überwachung") behält die Kapsel ihre Grösse und bleibt nie stecken
        check(`${tag}: Modi: schräg gezogen folgt die Kapsel auch nach unten, behält ihre Grösse, der Reiter darunter leuchtet`, midM.hold && midM.near === rows.diag && Math.abs(midM.y - midM.on) > 10 && Math.abs(midM.w - midM.ow) < 1.5, J(midM));
        await release(m);
        check(`${tag}: Modi: schräg losgelassen ist der Modus in der anderen Zeile gewählt`, await m.waitFor(`return r.host.actions.trigger === ${J(rows.diag)}`), await m.ev("return r.host.actions.trigger"));
        await pillAtOn(m, WF);
        const back = await m.ev(`const b=r.querySelector('${WF}'); const on=b.querySelector(':scope > button.on'); const x=[...b.querySelectorAll(':scope > button')].find((q) => q.offsetLeft === on.offsetLeft && q.offsetTop !== on.offsetTop); return x?.dataset.trigger || ''`);
        if (back) {
          await gesture(m, WF, { to: `${WF} > button[data-trigger="${back}"]` });
          check(`${tag}: Modi: rein senkrecht gezogen ist der Reiter darüber oder darunter gewählt`, await m.waitFor(`return r.host.actions.trigger === ${J(back)}`), await m.ev("return r.host.actions.trigger"));
        }
      }
      check(`${tag}: Modi: keine Fehler der Seite`, m.errors.length === 0, m.errors.join(" | "));
      await m.ctx.close();
    }

    // ----- Stockwerk-Leiste im Plan-Editor: das Plus ist nie Ziel -----
    await s.ev("r.querySelector('[data-list-layout=\"plan\"]').click(); return 1");
    await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
    await s.ev("r.querySelector('[data-pv=\"edit\"]').click(); return 1");
    await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-strip > button.on')");
    const STRIP = "#ag-planedit .ag-pl-strip";
    await s.ev(`r.querySelector('${STRIP} > button[data-pe="floor"]').click(); return 1`);
    await pillAtOn(s, STRIP);
    await gesture(s, STRIP, { dx: 900 });
    const last = await s.ev(`const f=[...r.querySelectorAll('${STRIP} > button[data-pe="floor"]')]; return { on: r.querySelector('${STRIP} > button.on')?.dataset.id, last: f.at(-1).dataset.id, form: !!r.getElementById('ag-plfloor')?.open }`);
    check(`${tag}: Plan-Editor: ganz nach rechts gezogen landet die Kapsel beim letzten Stockwerk, nie beim Plus (kein Formular)`, last.on === last.last && !last.form, J(last));
    check(`${tag}: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
