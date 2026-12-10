// 1.132.0: Spalten und Angaben im Fenster "Ansicht" am Greifer umordnen (ziehen statt Pfeile). Während des Ziehens wird nichts neu gezeichnet:
// die Zeile ist hervorgehoben, eine Linie in der Akzentfarbe zeigt die Stelle; erst beim Loslassen ändert sich die Reihenfolge. Tastatur: Pfeiltasten.
import { check, done, launch, open, outDir } from "../lib.mjs";

const J = JSON.stringify;
const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const s = await open(browser, { mobile, lang });
    await s.tap('[data-list="view"]');
    await s.waitFor("return r.getElementById('ag-view').open && !!r.querySelector('#ag-view [data-list=\"grip\"]')");
    const order = (set) => s.ev(`return [...r.querySelectorAll('#ag-view [data-col-row][data-set="${set}"]')].map((x) => x.dataset.key)`);
    const row = await s.ev("const x=r.querySelector('#ag-view [data-col-row][data-set=\"cols\"]'); const g=x.querySelector('[data-list=\"grip\"]'), t=x.querySelector('.ag-toggle'), l=x.querySelector(':scope > span'); const q=(e)=>e.getBoundingClientRect(); return { arrows: r.querySelectorAll('#ag-view [data-list=\"mv\"]').length, gripRight: q(g).left > q(l).left && q(g).right >= q(x).right - 4, toggleLeft: q(t).right <= q(l).left + 1, w: Math.round(q(g).width), h: Math.round(q(g).height), touch: getComputedStyle(g).touchAction, label: g.getAttribute('aria-label') }");
    check(`${tag}: jede Zeile hat rechts einen Greifer statt der Pfeile, der Schalter bleibt links, grosse Trefferfläche`, row.arrows === 0 && row.gripRight && row.toggleLeft && row.w >= 40 && row.h >= 36 && row.touch === "none" && row.label.length > 5, J(row));

    // ----- Ziehen: "Batterie" an die erste Stelle der Spalten -----
    const before = await order("cols");
    const key = before[3];
    await s.ev(`r.querySelector('#ag-view [data-list="grip"][data-set="cols"][data-key="${key}"]').scrollIntoView({ block: 'center' }); return 1`);
    await s.page.waitForTimeout(150);
    const frameBox = await (await s.page.$("#panel-frame")).boundingBox();
    const at = async (sel) => { const b = await s.ev(`const q=r.querySelector(${J(sel)}).getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2, top: q.top, bottom: q.bottom }`); return { ...b, px: frameBox.x + b.x, py: frameBox.y + b.y }; };
    const grip = await at(`#ag-view [data-list="grip"][data-set="cols"][data-key="${key}"]`);
    const first = await at(`#ag-view [data-col-row][data-set="cols"][data-key="${before[0]}"]`);
    const fire = (type, x, y) => s.ev(`const g=r.querySelector('#ag-view [data-list="grip"][data-set="cols"][data-key="${key}"]'); const o={ bubbles: true, composed: true, cancelable: true, pointerId: 7, pointerType: ${J(mobile ? "touch" : "mouse")}, button: 0, clientX: ${x}, clientY: ${y} }; (${J(type)} === 'pointerdown' ? g : r.host.ownerDocument.defaultView).dispatchEvent(new PointerEvent(${J(type)}, o)); return 1`);
    const html0 = await s.ev("return r.querySelector('#ag-view .ag-dlg-body').innerHTML.length");
    await fire("pointerdown", grip.x, grip.y);
    const mid = (grip.y + first.top) / 2;
    await fire("pointermove", grip.x, mid);
    await fire("pointermove", grip.x, first.top + 4);
    const during = await s.ev(`const box=r.querySelector('#ag-view [data-col-row][data-set="cols"]').parentElement; const line=box.querySelector('.ag-col-drop'); const dr=box.querySelector('.ag-colrow.drag'); const firstRow=box.querySelector('.ag-colrow'); const c=getComputedStyle(line); const prim=getComputedStyle(r.host).getPropertyValue('--ag-primary').trim(); const probe=document.createElement('i'); probe.style.color='var(--ag-primary)'; r.host.shadowRoot.appendChild(probe); const want=getComputedStyle(probe).color; probe.remove(); return { line: !!line && !line.hidden, color: c.backgroundColor, want, atTop: line ? Math.abs(line.getBoundingClientRect().top - firstRow.getBoundingClientRect().top) <= 4 : false, drag: dr?.dataset.key, order: [...box.querySelectorAll(':scope > .ag-colrow')].map((x) => x.dataset.key), lines: box.querySelectorAll('.ag-col-drop').length }`);
    check(`${tag}: beim Ziehen: die Zeile ist hervorgehoben, eine Linie in der Akzentfarbe steht an der Einfügestelle, die Reihenfolge ist noch unverändert`, during.line && during.color === during.want && during.atTop && during.drag === key && J(during.order) === J(before) && during.lines === 1, J(during));
    await s.page.screenshot({ path: `${outDir}colsort-${lang}-${mobile ? "mobile" : "desktop"}.png` });
    await fire("pointerup", grip.x, first.top + 4);
    const after = await order("cols");
    check(`${tag}: losgelassen: die Zeile steht an erster Stelle, die übrigen behalten ihre Reihenfolge, Linie und Hervorhebung sind weg`, after[0] === key && J(after.slice(1)) === J(before.filter((k) => k !== key)) && (await s.ev("return !r.querySelector('#ag-view .ag-col-drop') && !r.querySelector('#ag-view .ag-colrow.drag') && !r.querySelector('#ag-view .ag-colist.sorting')")), J(after));
    check(`${tag}: gespeichert für dieses Gerät`, await s.sim(`const v=JSON.parse(localStorage.getItem('alarmageddon_view')); return v.${mobile ? "mobile" : "desktop"}.cols[0][0] === ${J(key)}`));

    // ----- An der eigenen Stelle loslassen und Abbruch: nichts ändert sich -----
    const g2 = await at(`#ag-view [data-list="grip"][data-set="cols"][data-key="${after[2]}"]`);
    const keyB = after[2];
    const fireB = (type, y) => s.ev(`const g=r.querySelector('#ag-view [data-list="grip"][data-set="cols"][data-key="${keyB}"]'); const o={ bubbles: true, composed: true, cancelable: true, pointerId: 9, pointerType: 'mouse', button: 0, clientX: ${g2.x}, clientY: ${"${y}"} }; return 1`.replace("${y}", String(y)) && `const g=r.querySelector('#ag-view [data-list="grip"][data-set="cols"][data-key="${keyB}"]'); const o={ bubbles: true, composed: true, cancelable: true, pointerId: 9, pointerType: 'mouse', button: 0, clientX: ${g2.x}, clientY: ${y} }; (${J(type)} === 'pointerdown' ? g : r.host.ownerDocument.defaultView).dispatchEvent(new PointerEvent(${J(type)}, o)); return 1`);
    await fireB("pointerdown", g2.y);
    await fireB("pointermove", g2.y + 3);
    const noLine = await s.ev("const l=r.querySelector('#ag-view .ag-col-drop'); return !!l && l.hidden");
    await fireB("pointerup", g2.y + 3);
    check(`${tag}: an der eigenen Stelle gibt es keine Linie, Loslassen ändert nichts`, noLine && J(await order("cols")) === J(after), J(await order("cols")));
    await fireB("pointerdown", g2.y);
    await fireB("pointermove", g2.y + 120);
    await fireB("pointercancel", g2.y + 120);
    check(`${tag}: ein abgebrochenes Ziehen ändert nichts und räumt auf`, J(await order("cols")) === J(after) && (await s.ev("return !r.querySelector('#ag-view .ag-col-drop') && !r.querySelector('#ag-view .ag-colrow.drag')")), J(await order("cols")));

    // ----- Nur, was zur Darstellung gehört (2.1.3, Wunsch des Nutzers): bei der Liste die Spalten, bei den Karten die Angaben -----
    const chaps = () => s.ev("return { cols: !!r.querySelector('#ag-view [data-set=\"cols\"]'), fields: !!r.querySelector('#ag-view [data-set=\"fields\"]') }");
    await s.ev("r.querySelector('#ag-view [data-list=\"vset\"][data-key=\"layout\"][data-value=\"list\"]').click(); return 1");
    await s.page.waitForTimeout(200);
    let ch = await chaps();
    check(`${tag}: Darstellung "Liste": nur die Spalten, keine Angaben der Karten`, ch.cols && !ch.fields, J(ch));
    await s.ev("r.querySelector('#ag-view [data-list=\"vset\"][data-key=\"layout\"][data-value=\"cards\"]').click(); return 1");
    await s.page.waitForTimeout(200);
    ch = await chaps();
    check(`${tag}: Darstellung "Karten": nur die Angaben auf den Karten, keine Spalten`, !ch.cols && ch.fields, J(ch));

    // ----- Tastatur: Pfeiltasten am Greifer; der Fokus bleibt auf der Zeile -----
    const f0 = await order("fields");
    const fk = f0[1];
    await s.ev(`const g=r.querySelector('#ag-view [data-list="grip"][data-set="fields"][data-key="${fk}"]'); g.focus(); g.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, composed: true })); return 1`);
    const f1 = await order("fields");
    check(`${tag}: Pfeil runter am Greifer verschiebt die Angabe um eine Stelle, der Fokus bleibt auf ihr`, f1[2] === fk && f1[1] === f0[2] && (await s.ev(`return r.activeElement?.dataset.key === ${J(fk)} && r.activeElement?.dataset.list === 'grip'`)), J(f1));
    await s.ev(`const g=r.querySelector('#ag-view [data-list="grip"][data-set="fields"][data-key="${fk}"]'); g.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, composed: true })); g.click(); return 1`);
    check(`${tag}: Pfeil hoch stellt sie zurück; ein Klick auf den Greifer tut nichts`, J(await order("fields")) === J(f0) && (await s.ev("return r.getElementById('ag-view').open")));
    if (!mobile) {
      // ----- Echte Maus (nicht nachgebaute Ereignisse): die vierte Angabe an die zweite Stelle ziehen -----
      const fo = await order("fields");
      const moved = fo[3];
      await s.ev(`r.querySelector('#ag-view [data-col-row][data-set="fields"][data-key="${fo[2]}"]').scrollIntoView({ block: 'center' }); return 1`);
      await s.page.waitForTimeout(200);
      const fb = await (await s.page.$("#panel-frame")).boundingBox();
      const pos = (sel) => s.ev("const q=r.querySelector(arg).getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2, top: q.top }", sel);
      const from = await pos(`#ag-view [data-list="grip"][data-set="fields"][data-key="${moved}"]`);
      const to = await pos(`#ag-view [data-col-row][data-set="fields"][data-key="${fo[1]}"]`);
      await s.page.mouse.move(fb.x + from.x, fb.y + from.y);
      await s.page.mouse.down();
      await s.page.mouse.move(fb.x + from.x, fb.y + (from.y + to.y) / 2, { steps: 6 });
      await s.page.mouse.move(fb.x + from.x, fb.y + to.top + 3, { steps: 6 });
      const shown = await s.ev("const l=r.querySelector('#ag-view .ag-col-drop'); return !!l && !l.hidden");
      await s.page.mouse.up();
      const fa = await order("fields");
      check(`${tag}: mit der echten Maus gezogen: Linie zu sehen, die Angabe steht danach an zweiter Stelle`, shown && fa[1] === moved && fa[0] === fo[0] && fa[2] === fo[1] && fa.length === fo.length, J(fa));
    }
    check(`${tag}: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
    await s.page.context().close();
  }
}
await browser.close();
done();
