// 1.153.0: Knopf "Rückgängig" in der Fusszeile der Aktionen (Wunsch des Nutzers 2026-12-05): nimmt Schritt für Schritt zurück, was am Entwurf
// geändert wurde, bis zum gespeicherten Stand; nach "Speichern" und "Abbrechen" ist nichts mehr zurückzunehmen. Je Sprache, Computer und Handy.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const s = await open(browser, { mobile, lang, tab: "config" });
    await s.tap('[data-sub="actions"]');
    await s.waitFor("return !!r.querySelector('.ag-wf-step') && !!r.querySelector('.ag-foot [data-wf=\"draft-undo\"]')");
    const steps = () => s.ev("return JSON.stringify(r.host.actions.steps())");
    const btn = () => s.ev("const b=r.querySelector('.ag-foot [data-wf=\"draft-undo\"]'); const f=r.querySelector('.ag-foot').getBoundingClientRect(), x=b.getBoundingClientRect(); return { off: b.disabled, label: b.getAttribute('aria-label'), inside: x.left >= f.left - 1 && x.right <= f.right + 1, text: b.textContent.trim(), x: Math.round(x.left - f.left) + ',' + Math.round(r.querySelector('.ag-foot [data-wf=\"draft-redo\"]').getBoundingClientRect().left - f.left) }");
    const start = await steps();
    const b0 = await btn();
    check(`${tag}: Knopf "Rückgängig" in der Fusszeile, gesperrt ohne Änderung, ganz sichtbar`, b0.off && b0.label === (lang === "de" ? "Rückgängig" : "Undo") && b0.inside && (mobile ? b0.text === "" : b0.text === b0.label), JSON.stringify(b0));
    // 1. Duplizieren, 2. Löschen (mit Rückfrage)
    await s.tap('.ag-wf-step[data-index="0"] [data-wf="duplicate"]');
    await s.waitFor("return !r.querySelector('.ag-foot [data-wf=\"draft-undo\"]').disabled");
    const afterDup = await steps();
    // 1.156.1 (Wunsch des Nutzers 2026-12-05): Rückgängig und Wiederholen springen nie, ob "Keine Änderungen" oder "1 Änderung" daneben steht
    const b1 = await btn();
    check(`${tag}: Rückgängig und Wiederholen stehen mit und ohne Änderungen an derselben Stelle`, b1.x === b0.x && !(await s.ev("return r.querySelector('.ag-foot').textContent")).includes("88"), `${b0.x} / ${b1.x}`);
    // Die Anzahl der Änderungen bleibt sichtbar (Wunsch des Nutzers): nichts überdeckt sie, am Handy Abbrechen und Speichern gleich breit in eigener Zeile
    const lay = await s.ev("const f=r.querySelector('.ag-foot'); const c=f.querySelector('.ag-steady > span.ag-t2:not([data-steady])').getBoundingClientRect(); const others=[...f.querySelectorAll('.ag-btn, .ag-footsels')].map((e)=>e.getBoundingClientRect()); const hit=others.some((o)=>o.left < c.right && o.right > c.left && o.top < c.bottom && o.bottom > c.top); const ca=f.querySelector('[data-wf=\"cancel\"]').getBoundingClientRect(), sa=f.querySelector('[data-wf=\"save\"]').getBoundingClientRect(); return { text: f.querySelector('.ag-steady > span.ag-t2:not([data-steady])').textContent.trim(), hit, full: c.width > 20, same: Math.abs(ca.width - sa.width) < 2 && Math.abs(ca.top - sa.top) < 2, inside: others.every((o)=>o.right <= f.getBoundingClientRect().right + 1) }");
    check(`${tag}: Fusszeile: "${lang === "de" ? "1 Änderung" : "1 change"}" sichtbar und von nichts überdeckt, alles in der Breite`, lay.text === (lang === "de" ? "1 Änderung" : "1 change") && !lay.hit && lay.full && lay.inside && (!mobile || lay.same), JSON.stringify(lay));
    await s.tap('.ag-wf-step[data-index="1"] [data-wf="delete"]');
    await s.waitFor("return r.getElementById('ag-confirm').open");
    await s.tap('#ag-confirm [data-c="yes"]');
    await s.waitFor(`return JSON.stringify(r.host.actions.steps()) !== ${JSON.stringify(afterDup)}`);
    await s.tap('.ag-foot [data-wf="draft-undo"]');
    check(`${tag}: einmal Rückgängig: das Löschen ist zurück, das Duplizieren bleibt`, await s.waitFor(`return JSON.stringify(r.host.actions.steps()) === ${JSON.stringify(afterDup)}`));
    await s.tap('.ag-foot [data-wf="draft-undo"]');
    // Wiederholen (1.155.0): bringt beide Schritte zurück, eine neue Änderung leert es
    await s.tap('.ag-foot [data-wf="draft-redo"]');
    check(`${tag}: Wiederholen bringt das Duplizieren zurück`, await s.waitFor(`return JSON.stringify(r.host.actions.steps()) === ${JSON.stringify(afterDup)}`));
    await s.tap('.ag-foot [data-wf="draft-undo"]');
    check(`${tag}: zweimal Rückgängig: gespeicherter Stand, "Keine Änderungen", Knopf gesperrt`, await s.waitFor(`return JSON.stringify(r.host.actions.steps()) === ${JSON.stringify(start)} && r.querySelector('.ag-foot [data-wf="draft-undo"]').disabled && r.querySelector('.ag-foot [data-wf="save"]').disabled`));
    // Review 2026-12-14 (PCONF-13): ändert der Server die Anlage, während kein Entwurf offen ist, gilt "Wiederholen" nicht mehr (es holte einen
    // Entwurf vor der fremden Änderung zurück)
    check(`${tag}: ohne Entwurf ist Wiederholen noch möglich`, await s.ev("return !r.querySelector('.ag-foot [data-wf=\"draft-redo\"]').disabled"));
    await s.sim("const x=window.__systems[0]; window.__evBefore = JSON.stringify(x.workflows_disarmed ?? null); x.workflows_disarmed = { ...(x.workflows_disarmed || {}), zz: [] }; return 1");
    await s.ev("return r.host._fetch().then(() => 1)");
    check(`${tag}: nach einer Änderung auf dem Server ist Wiederholen gesperrt`, await s.waitFor("return r.querySelector('.ag-foot [data-wf=\"draft-redo\"]').disabled && !r.host.actions.redoStack.length"));
    await s.sim("const x=window.__systems[0]; const b=JSON.parse(window.__evBefore); if (b === null) delete x.workflows_disarmed; else x.workflows_disarmed = b; return 1");
    await s.ev("return r.host._fetch().then(() => 1)");
    // Nach "Abbrechen" und nach "Speichern" nichts mehr zurückzunehmen
    await s.tap('.ag-wf-step[data-index="0"] [data-wf="duplicate"]');
    await s.waitFor("return !r.querySelector('.ag-foot [data-wf=\"draft-undo\"]').disabled");
    await s.tap('.ag-foot [data-wf="cancel"]');
    check(`${tag}: nach "Abbrechen" ist Rückgängig gesperrt`, await s.waitFor(`return r.querySelector('.ag-foot [data-wf="draft-undo"]').disabled && JSON.stringify(r.host.actions.steps()) === ${JSON.stringify(start)}`));
    await s.tap('.ag-wf-step[data-index="0"] [data-wf="duplicate"]');
    await s.waitFor("return !r.querySelector('.ag-foot [data-wf=\"draft-undo\"]').disabled");
    await s.tap('.ag-foot [data-wf="save"]');
    check(`${tag}: nach "Speichern" ist Rückgängig gesperrt`, await s.waitFor("return r.querySelector('.ag-foot [data-wf=\"draft-undo\"]')?.disabled === true && r.querySelector('.ag-foot [data-wf=\"save\"]').disabled", 8000));
    check(`${tag}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
// 1.154.0: dasselbe in der Überwachung (Wunsch des Nutzers 2026-12-05): Regel duplizieren und löschen, zweimal zurück, gespeicherter Stand
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"} Überwachung`;
    const s = await open(browser, { mobile, lang, tab: "config", query: "&monitor=1" });
    await s.tap('[data-sub="actions"]');
    await s.waitFor("return !!r.querySelector('[data-trigger=\"monitor\"]')");
    await s.tap('[data-trigger="monitor"]');
    await s.waitFor("return !!r.querySelector('[data-wf=\"mon-dup\"]') && !!r.querySelector('.ag-foot [data-wf=\"mon-draft-undo\"]')");
    const rules = () => s.ev("return JSON.stringify((r.host.actions.mon.draft?.monitors || r.host.actions.mon.system.monitors).map((m) => m.name))");
    const start = await rules();
    check(`${tag}: Knopf "Rückgängig" in der Fusszeile, gesperrt ohne Änderung`, await s.ev("return r.querySelector('.ag-foot [data-wf=\"mon-draft-undo\"]').disabled"));
    const monX = "const f=r.querySelector('.ag-foot').getBoundingClientRect().left; return ['mon-draft-undo','mon-draft-redo'].map((k)=>Math.round(r.querySelector(`.ag-foot [data-wf=${k}]`).getBoundingClientRect().left - f)).join()";
    const mx0 = await s.ev(monX);
    await s.tap('[data-wf="mon-dup"][data-rule="0"]');
    await s.waitFor(`return JSON.stringify(r.host.actions.mon.draft.monitors.map((m) => m.name)) !== ${JSON.stringify(start)}`);
    const mx1 = await s.ev(monX);
    check(`${tag}: Rückgängig und Wiederholen stehen mit und ohne Änderungen an derselben Stelle`, mx0 === mx1, `${mx0} / ${mx1}`);
    const dup = await rules();
    await s.tap('[data-wf="mon-del"][data-rule="0"]');
    await s.waitFor("return r.getElementById('ag-confirm').open");
    await s.tap('#ag-confirm [data-c="yes"]');
    await s.waitFor(`return JSON.stringify(r.host.actions.mon.draft.monitors.map((m) => m.name)) !== ${JSON.stringify(dup)}`);
    const lay = await s.ev("const f=r.querySelector('.ag-foot'); const c=f.querySelector('.ag-steady > span.ag-t2:not([data-steady])').getBoundingClientRect(); return !([...f.querySelectorAll('.ag-btn')].some((o)=>{const b=o.getBoundingClientRect(); return b.left < c.right && b.right > c.left && b.top < c.bottom && b.bottom > c.top;}))");
    check(`${tag}: Anzahl der Änderungen von nichts überdeckt`, lay);
    await s.tap('.ag-foot [data-wf="mon-draft-undo"]');
    check(`${tag}: einmal Rückgängig: das Löschen ist zurück`, await s.waitFor(`return JSON.stringify(r.host.actions.mon.draft.monitors.map((m) => m.name)) === ${JSON.stringify(dup)}`));
    await s.tap('.ag-foot [data-wf="mon-draft-undo"]');
    await s.tap('.ag-foot [data-wf="mon-draft-redo"]');
    check(`${tag}: Wiederholen bringt die Kopie zurück`, await s.waitFor(`return JSON.stringify(r.host.actions.mon.draft.monitors.map((m) => m.name)) === ${JSON.stringify(dup)}`));
    await s.tap('.ag-foot [data-wf="mon-draft-undo"]');
    check(`${tag}: zweimal Rückgängig: gespeicherter Stand, Speichern und Rückgängig gesperrt`, await s.waitFor(`return JSON.stringify(r.host.actions.mon.draft.monitors.map((m) => m.name)) === ${JSON.stringify(start)} && r.querySelector('.ag-foot [data-wf="mon-draft-undo"]').disabled && r.querySelector('.ag-foot [data-wf="mon-save"]').disabled`));
    await s.tap('[data-wf="mon-dup"][data-rule="0"]');
    await s.waitFor("return !r.querySelector('.ag-foot [data-wf=\"mon-draft-undo\"]').disabled");
    await s.tap('.ag-foot [data-wf="mon-cancel"]');
    check(`${tag}: nach "Abbrechen" ist Rückgängig gesperrt`, await s.waitFor("return r.querySelector('.ag-foot [data-wf=\"mon-draft-undo\"]').disabled"));
    check(`${tag}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
