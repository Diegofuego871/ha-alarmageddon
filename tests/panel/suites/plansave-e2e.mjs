// Speichern im Plan-Editor und im Fenster "3D-Modell bearbeiten", während die Antwort des Servers noch aussteht oder ausbleibt (2.40.0, Review LOG-49,
// LOG-50, LOG-51): was man nach dem Tipp auf "Speichern" noch ändert, bleibt eine offene Änderung und geht nie still verloren; scheitert das Speichern,
// steht im Plan-Editor nichts aus dem 3D-Fenster. Je Sprache, Desktop und Handy.
import { check, done, launch, open } from "../lib.mjs";

const J = JSON.stringify;
const EG = "fl_aaaaaaaa0002";
const WAIT = 900; // so lange lässt die Antwort des Servers auf sich warten
const OPEN = { de: "Gespeichert. Deine letzten Änderungen seither sind noch offen.", en: "Saved. The changes you made since then are still open." };
const SAVED = { de: "Plan gespeichert", en: "Plan saved" };
const browser = await launch(["--enable-unsafe-swiftshader"]); // WebGL ohne Grafikkarte

for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const editor = async () => {
      const s = await open(browser, { lang, mobile, query: "&plan=sample&plan3d=1", ...(mobile ? {} : { size: { width: 1400, height: 950 } }) });
      await s.tap('[data-list-layout="plan"]');
      await s.ev(`r.host.plan.pickFloor('${EG}'); r.host._renderList(); return 1`);
      await s.waitFor("return !!r.host.plan._d3", 15000);
      await s.tap("[data-pv=edit]");
      await s.waitFor("return !!r.querySelector('#ag-planedit[open]')");
      return s;
    };
    // Ein Sensor in der Mitte des Stockwerks rückt um `dx`: ein Schritt für "Rückgängig" wie nach einer Geste
    const move = (s, dx) => s.ev("const e = r.host.planEdit; e._edit(() => { e.floor().marks[0].x += arg; }); e.render(); return e.floor().marks[0].x", dx);
    const server = (s) => s.sim(`return window.__planGet().floors.find((f) => f.id === '${EG}')`);
    const toast = (s) => s.ev("return r.querySelector('.ag-toast')?.textContent || ''");
    const slow = (s, ms) => s.sim("window.__delay = arg ? { 'alarmageddon/save_plans': arg } : {}; return 1", ms);

    // ----- LOG-50: im Plan-Editor weiterarbeiten, während gespeichert wird -----
    {
      const s = await editor();
      const first = await move(s, 7);
      await slow(s, WAIT);
      await s.tap('#ag-planedit [data-pe="save"]');
      await s.waitFor("return r.host.planEdit.busy === true");
      const second = await move(s, 9);
      await s.waitFor("return r.host.planEdit.busy === false", 5000);
      await s.page.waitForTimeout(150);
      const sent = (await server(s)).marks[0].x;
      const st = await s.ev(`const e = r.host.planEdit; return { open: !!r.querySelector('#ag-planedit[open]'), active: e.active, dirty: e.active && e.dirty(), n: e.changes?.(), x: e.floor()?.marks[0].x, save: r.querySelector('#ag-planedit [data-pe="save"]')?.disabled, conflict: e.conflict, undo: e.undoStack.length }`);
      check(`${tag}: Plan-Editor: gesendet ist der Stand beim Tippen auf "Speichern"`, sent === first && second === first + 9, J([first, second, sent]));
      check(`${tag}: Plan-Editor: eine Änderung während des Speicherns: er bleibt offen, genau diese eine Änderung ist offen, "Speichern" ist frei`, st.open && st.active && st.dirty && st.n === 1 && st.x === second && st.save === false && !st.conflict, J(st));
      check(`${tag}: Plan-Editor: die Meldung sagt es`, (await toast(s)) === OPEN[lang], await toast(s));
      check(`${tag}: Plan-Editor: die Fusszeile nennt "1"`, /1/.test(await s.ev("return r.querySelector('#ag-planedit [data-pe-part=foot] .ag-pl-cnt.dirty')?.textContent || ''")));
      const fit = await s.ev("const q = r.querySelector('.ag-toast')?.getBoundingClientRect(); return !!q && q.left >= 0 && q.right <= innerWidth && q.top >= 0 && q.bottom <= innerHeight");
      check(`${tag}: Plan-Editor: die Meldung steht ganz im Bild`, fit === true);
      await slow(s, 0);
      // Die offene Änderung geht mit dem nächsten Speichern hinaus (gleiche Revision wie die Antwort, kein falscher Konflikt), dann schliesst er
      await s.tap('#ag-planedit [data-pe="save"]');
      const closed = await s.waitFor("return !r.querySelector('#ag-planedit[open]') && !r.host.planEdit.active", 5000);
      check(`${tag}: Plan-Editor: das nächste Speichern nimmt sie mit und schliesst`, closed && (await server(s)).marks[0].x === second && (await toast(s)) === SAVED[lang], J([closed, (await server(s)).marks[0].x, await toast(s)]));
      check(`${tag}: Plan-Editor: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
      await s.ctx.close();
    }

    // ----- LOG-50: zurücknehmen, ein offenes Formular, ein Abruf dazwischen, schliessen während des Speicherns -----
    {
      const s = await editor();
      const x0 = (await server(s)).marks[0].x;
      const x1 = await move(s, 7);
      await slow(s, WAIT);
      await s.ev("r.host.planEdit.save(); return 1");
      // Rückgängig während des Speicherns, dazu ein Abruf mit der schon neuen Revision: der Entwurf bleibt der des Nutzers
      await s.ev("const e = r.host.planEdit, h = r.host; e.undo(); const d = JSON.parse(JSON.stringify(h._data.plans)); d.systems[e.entry].rev += 1; const own = h._data.plans; h._data.plans = d; e.onData(); h._data.plans = own; return 1");
      await s.waitFor("return r.host.planEdit.busy === false", 5000);
      const back = await s.ev("const e = r.host.planEdit; return { active: e.active, x: e.floor()?.marks[0].x, dirty: e.active && e.dirty(), n: e.active ? e.changes() : 0, redo: e.redoStack.length }");
      check(`${tag}: Plan-Editor: "Rückgängig" während des Speicherns bleibt eine offene Änderung, "Wiederholen" geht weiter`, back.active && back.x === x0 && back.dirty && back.n === 1 && back.redo === 1 && (await server(s)).marks[0].x === x1, J([x0, x1, back]));
      await s.ev("r.host.planEdit.redo(); return 1");
      check(`${tag}: Plan-Editor: "Wiederholen" führt genau zum gespeicherten Stand`, await s.ev("return !r.host.planEdit.dirty()"));
      // Ein Formular mit Eingaben, das während des Speicherns aufging: der Editor schliesst nicht darüber
      await move(s, 3);
      await s.ev("const e = r.host.planEdit; e.save(); e.openFloorForm(null); return 1");
      await s.waitFor("return !!r.querySelector('#ag-plfloor[open] [data-pe=fl-name]')");
      await s.ev("const i = r.querySelector('#ag-plfloor [data-pe=fl-name]'); i.value = 'Estrich'; i.dispatchEvent(new Event('input', { bubbles: true, composed: true })); return 1");
      const typed = await s.ev("return r.host.planEdit.floorDirty()");
      await s.waitFor("return r.host.planEdit.busy === false", 5000);
      await s.page.waitForTimeout(150);
      const form = await s.ev("return { ed: !!r.querySelector('#ag-planedit[open]'), form: !!r.querySelector('#ag-plfloor[open]'), name: r.querySelector('#ag-plfloor [data-pe=fl-name]')?.value, dirty: r.host.planEdit.active && r.host.planEdit.dirty() }");
      check(`${tag}: Plan-Editor: ein ausgefülltes Formular bleibt offen, der Plan selbst ist gespeichert`, typed && form.ed && form.form && form.name === "Estrich" && form.dirty === false, J([typed, form]));
      await s.ev("r.host._closeDialog('ag-plfloor'); r.host.planEdit.form = null; return 1");
      // Geschlossen und wieder geöffnet, bevor die Antwort da ist: der neue Editor zeigt den gespeicherten Plan, nichts gilt als geändert
      const x2 = await move(s, 5);
      await s.ev("const e = r.host.planEdit; e.save(); e.close(); return 1");
      await s.waitFor("return !r.host.planEdit.active");
      await s.ev("r.host.planEdit.open(); return 1");
      await s.page.waitForTimeout(WAIT + 400);
      const re = await s.ev("const e = r.host.planEdit; return { active: e.active, dirty: e.dirty(), x: e.floor().marks[0].x, error: e.error, conflict: e.conflict }");
      check(`${tag}: Plan-Editor: während des Speicherns geschlossen und wieder geöffnet: er zeigt den gespeicherten Plan ohne offene Änderung`, re.active && !re.dirty && re.x === x2 && !re.error && !re.conflict, J([x2, re]));
      check(`${tag}: Plan-Editor (Rennen): keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
      await s.ctx.close();
    }

    // ----- LOG-49: im 3D-Fenster weiterarbeiten, während gespeichert wird -----
    const ops = (s) => s.ev("return r.host.plan3dEdit.draft.ops?.length || 0");
    const add = (s, x) => s.ev("const w = r.host.plan3dEdit; w._edit((m) => { m.ops = [...(m.ops || []), [arg, 300, arg + 40, 340, 'chair']]; }); return w.undo.length", x);
    const window3d = async (s) => {
      await s.ev("r.host.plan3dEdit.open(r.host.planEdit.floor().id); return 1");
      await s.waitFor("return r.host.plan3dEdit.geoState() === 'ready'", 15000);
    };
    const foot = (s) => s.ev("const q = (k) => r.querySelector(`#ag-pl3d [data-p3=${k}]`)?.disabled; return { dirty: r.host.plan3dEdit.dirty(), txt: r.querySelector('#ag-pl3d [data-p3-part=foot] .ag-pl-cnt.dirty')?.textContent.trim() || '', save: q('save'), apply: q('apply'), undo: q('undo') }");
    {
      const s = await editor();
      await window3d(s);
      await add(s, 300);
      await slow(s, WAIT);
      await s.tap('#ag-pl3d [data-p3="save"]');
      await s.waitFor("return r.host.plan3dEdit.saving === true");
      await add(s, 500);
      await s.waitFor("return r.host.plan3dEdit.saving === false", 5000);
      const f = await foot(s);
      check(`${tag}: 3D-Fenster: eine Änderung während des Speicherns bleibt offen: gezählt, "Speichern" und "Übernehmen" frei`, f.dirty && /1/.test(f.txt) && f.save === false && f.apply === false && f.undo === false, J(f));
      check(`${tag}: 3D-Fenster: gespeichert ist der Stand beim Tippen`, (await server(s)).model.ops?.length === 1 && (await ops(s)) === 2, J([(await server(s)).model.ops, await ops(s)]));
      check(`${tag}: 3D-Fenster: die Meldung sagt es`, (await toast(s)) === OPEN[lang], await toast(s));
      // Zurück bis vor den gespeicherten Stand gibt es nicht: ein Rückgängig führt genau dorthin
      await s.ev("r.host.plan3dEdit._undo(-1); return 1");
      const u = await foot(s);
      check(`${tag}: 3D-Fenster: ein "Rückgängig" führt genau zum gespeicherten Stand`, !u.dirty && u.txt === "" && u.undo === true && (await ops(s)) === 1, J(u));
      await s.ev("r.host.plan3dEdit._undo(1); return 1");
      // Während des Speicherns zurückgenommen: das ist ebenso eine offene Änderung
      await s.ev("const w = r.host.plan3dEdit; w.save(); w._undo(-1); return 1");
      await s.waitFor("return r.host.plan3dEdit.saving === false", 5000);
      const b = await foot(s);
      check(`${tag}: 3D-Fenster: während des Speicherns zurückgenommen: gilt als eine offene Änderung`, b.dirty && /1/.test(b.txt) && b.save === false && (await server(s)).model.ops?.length === 2, J([b, (await server(s)).model.ops]));
      // Schliessen fragt nach, wie bei jeder offenen Änderung
      await s.tap('#ag-pl3d [data-p3="cancel"]');
      check(`${tag}: 3D-Fenster: "Abbrechen" fragt vor dem Verwerfen`, await s.waitFor("return !!r.querySelector('#ag-confirm[open]')", 2000));
      await s.tap('#ag-confirm [data-c="no"]').catch(() => {});
      check(`${tag}: 3D-Fenster: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
      await s.ctx.close();
    }

    // ----- LOG-51: das Speichern scheitert -----
    {
      const s = await editor();
      // Zwei eigene Schritte des Plan-Editors, einer davon zurückgenommen: beide Stapel müssen danach unverändert sein
      await move(s, 7);
      await move(s, 9);
      await s.ev("r.host.planEdit.undo(); return 1");
      const pe = () => s.ev("const e = r.host.planEdit; return JSON.stringify([e.draft.floors, e.undoStack, e.redoStack])");
      const before = await pe();
      await window3d(s);
      await add(s, 300);
      // Nur das nächste Speichern des Plans scheitert (nie ein anderer Aufruf, der gerade dazwischenkommt)
      const fail = () => s.sim("const real = window.__savePlans; window.__savePlans = () => { window.__savePlans = real; throw { code: 'unknown_error', message: 'Fehler im Test' }; }; return 1");
      await fail();
      await s.tap('#ag-pl3d [data-p3="save"]');
      await s.waitFor("return r.host.plan3dEdit.saving === false && !!r.querySelector('.ag-toast')", 5000);
      check(`${tag}: Speichern gescheitert: im Plan-Editor steht nichts vom 3D-Fenster, seine eigenen Schritte bleiben`, (await pe()) === before);
      const f = await foot(s);
      check(`${tag}: Speichern gescheitert: im 3D-Fenster ist alles noch da und offen`, f.dirty && (await ops(s)) === 1 && f.save === false && f.apply === false, J(f));
      await s.tap('#ag-pl3d [data-p3="cancel"]');
      await s.waitFor("return !!r.querySelector('#ag-confirm[open]')", 2000);
      await s.tap('#ag-confirm [data-c="yes"]');
      await s.waitFor("return !r.querySelector('#ag-pl3d[open]')", 3000);
      check(`${tag}: danach "Verwerfen": die Korrektur ist wirklich weg`, (await pe()) === before && (await s.ev("return !r.host.planEdit.floor().model.ops")));
      // "Übernehmen", während das Speichern noch läuft und dann scheitert: übernommen bleibt übernommen
      await window3d(s);
      await add(s, 300);
      await slow(s, WAIT);
      await fail();
      await s.ev("const w = r.host.plan3dEdit; w.save(); w.apply(); return 1");
      await s.waitFor("return r.host.planEdit.busy === false && r.host.plan3dEdit.saving === false", 5000);
      check(`${tag}: "Übernehmen" vor der Antwort, das Speichern scheitert: die Änderung bleibt im Plan-Editor`, await s.ev("const e = r.host.planEdit; return e.active && e.dirty() && e.floor().model.ops?.length === 1"));
      await slow(s, 0);
      // Das nächste Versuchen aus dem 3D-Fenster gelingt: gespeichert ist alles, der Plan-Editor hat nichts mehr offen
      await window3d(s);
      await fail();
      await s.ev("return r.host.plan3dEdit.save().then(() => 1)");
      await s.tap('#ag-pl3d [data-p3="save"]');
      const again = await s.waitFor("const w = r.host.plan3dEdit; return !w.saving && !w.dirty() && !r.host.planEdit.dirty()", 5000);
      check(`${tag}: nach dem gescheiterten Speichern gelingt der nächste Versuch mit demselben Knopf`, again && (await server(s)).model.ops?.length === 1);
      // Während des Speicherns verworfen und das Fenster wieder geöffnet, dann scheitert es: auch dort steht nichts mehr davon
      await add(s, 600);
      await slow(s, WAIT);
      await fail();
      await s.ev("const w = r.host.plan3dEdit; w.save(); w.close(); return 1");
      await s.waitFor("return !r.querySelector('#ag-pl3d[open]')");
      await s.ev("r.host.plan3dEdit.open(r.host.planEdit.floor().id); return 1");
      await s.waitFor("return r.host.planEdit.busy === false && r.host.plan3dEdit.saving === false", 5000);
      check(`${tag}: während des Speicherns verworfen und wieder geöffnet, das Speichern scheitert: das Fenster zeigt den Stand des Plan-Editors`, await s.ev("const w = r.host.plan3dEdit, e = r.host.planEdit; return w.active && !w.dirty() && !e.dirty() && w.draft.ops.length === 1 && e.floor().model.ops.length === 1"));
      check(`${tag}: Speichern gescheitert: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
      await s.ctx.close();
    }
  }
}
await browser.close();
done();
