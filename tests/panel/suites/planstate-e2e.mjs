// Review 2026-12-22 (Stand 2.39.0): Plan-Editor und Fenster "3D-Modell bearbeiten". Rennen zwischen Speichern und Abruf, Rückgängig nach Pfeiltasten,
// Aufräumen beim Schliessen, und wie oft der Boden und das Modell neu gerechnet werden (die Regler müssen flüssig bleiben). Am Computer, deutsch:
// geprüft wird der Ablauf, die Bedienung selbst sichern plan-e2e und plan3d-e2e.
import { check, done, launch, open } from "../lib.mjs";

const J = JSON.stringify;
const EG = "fl_aaaaaaaa0002";
const browser = await launch(["--enable-unsafe-swiftshader"]); // WebGL ohne Grafikkarte

// Übersicht im Plan, Erdgeschoss mit 3D-Modell gewählt, Editor offen; `model`: das Modell um diese Felder ergänzt
const editor = async (query = "", model = null) => {
  const s = await open(browser, { query: `&plan=sample&plan3d=1${query}`, size: { width: 1400, height: 950 } });
  await s.tap('[data-list-layout="plan"]');
  await s.ev(`r.host.plan.pickFloor('${EG}'); r.host._renderList(); return 1`);
  await s.waitFor("return !!r.host.plan._d3", 15000);
  if (model) await s.ev("const f = r.host.plan.current(); f.model = { ...f.model, ...arg }; r.host._renderList(); return 1", model);
  await s.tap("[data-pv=edit]");
  await s.waitFor("return !!r.querySelector('#ag-planedit[open]')");
  return s;
};

// ----- LOG-60: Rückgängig direkt nach Pfeiltasten -----
{
  const s = await editor();
  const steps = await s.ev(`const e = r.host.planEdit; const m = () => e.floor().marks[0]; const id = m().e;
    e._edit(() => { m().label = "off"; }); e.sel = { kind: "mark", e: id };
    e._nudge(1, 0); const one = e.undoStack.length; e._nudge(1, 0); const held = e.undoStack.length;
    e.undo(); const back = e.undoStack.length;
    e._nudge(0, 1); const next = e.undoStack.length, redo = e.redoStack.length;
    e.undo(); const kept = m().label;
    e.redo(); const again = e.undoStack.length; e._nudge(0, 1); const afterRedo = e.undoStack.length;
    while (e.undoStack.length) e.undo();
    return { one, held, back, next, redo, kept, again, afterRedo }`);
  check("Pfeiltasten: gehaltene Pfeile bleiben ein Schritt", steps.held === steps.one, J(steps));
  check("Pfeil direkt nach Rückgängig: ein eigener Schritt, Wiederholen ist leer, ein weiteres Rückgängig lässt die frühere Änderung stehen", steps.next === steps.back + 1 && steps.redo === 0 && steps.kept === "off", J(steps));
  check("Pfeil direkt nach Wiederholen: ebenso ein eigener Schritt", steps.afterRedo === steps.again + 1, J(steps));
  check("Pfeiltasten: keine Fehler in der Konsole", s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}

// ----- LOG-56: ein Abruf trifft ein, während das 3D-Fenster zwischenspeichert -----
{
  const s = await editor();
  await s.ev("r.host.plan3dEdit.open(r.host.planEdit.floor().id); return 1");
  await s.waitFor("return r.host.plan3dEdit.geoState() === 'ready'", 15000);
  await s.ev(`const h = r.host, w = h.plan3dEdit, hs = h._hass, real = hs.callWS;
    w._edit((m) => { m.ops = [...(m.ops || []), [300, 300, 400, 360, "desk"]]; });
    // Der Server hat die neue Revision schon, die Antwort auf das Speichern ist noch unterwegs: der Abruf kommt zuerst an
    hs.callWS = async (msg) => { const res = await real.call(hs, msg); if (msg.type !== "alarmageddon/save_plans") return res; const kept = JSON.parse(JSON.stringify(res)); await h._fetch(); return kept; };
    return w.save().then(() => { hs.callWS = real; w._edit((m) => { m.ops = [...m.ops, [500, 300, 560, 360, "chair"]]; }); return 1; })`);
  const after = await s.ev("return { conflict: r.host.planEdit.conflict, blocked: r.querySelector('#ag-pl3d [data-p3=save]').disabled }");
  check("Zwischenspeichern mit einem Abruf vor der Antwort: kein falscher Konflikt, die nächste Änderung lässt sich speichern", after.conflict === false && after.blocked === false, J(after));
  const foreign = await s.ev(`const e = r.host.planEdit, h = r.host; h.plan3dEdit.apply(); const d = JSON.parse(JSON.stringify(h._data.plans)); d.systems[e.entry].rev += 1; h._data.plans = d; e.onData(); return e.conflict`);
  check("eine fremde Änderung danach meldet den Konflikt weiter", foreign === true);
  check("Zwischenspeichern: keine Fehler in der Konsole", s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}

// ----- PERF-39: nach dem Schliessen hält der Editor nichts Grosses fest -----
{
  const s = await editor();
  const before = await s.ev(`const e = r.host.planEdit;
    e._edit(() => { e.floor().marks[0].label = "off"; }); e._edit(() => { e.floor().marks[0].label = "on"; }); e.undo(); const n = [e.undoStack.length, e.redoStack.length];
    Object.assign(e, { _gray: { key: "x", img: { data: new Uint8Array(10) } }, found: [{}], align: {} }); e.close(); return n`);
  await s.waitFor("return r.host.planEdit.active === false");
  const left = await s.ev("const e = r.host.planEdit; return [e._gray, e.found, e.align, e.undoStack.length, e.redoStack.length]");
  check("Editor geschlossen: Graubild, gefundene Räume, Ausrichtung und beide Stapel sind leer", J(before) === "[1,1]" && J(left) === "[null,null,null,0,0]", J([before, left]));
  await s.tap("[data-pv=edit]");
  check("danach öffnet er sich wieder", await s.waitFor("return !!r.querySelector('#ag-planedit[open]') && r.host.planEdit.active === true"));
  check("Schliessen: keine Fehler in der Konsole", s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}

// Zählt, wie oft der Boden neu gemalt wird, während ein Regler diese Werte durchläuft; `stale`: Werte, bei denen der gezeigte Boden nicht der ist, der
// mit diesem Stand frisch gemalt entstünde (nie ein veralteter Boden, nur weil seltener gemalt wird)
const floorPaints = (s, where, sel, values) => s.ev(`const [where, sel, values] = arg; const p3 = r.host.plan.p3; const ed = r.host[where]; const main = where === "planEdit";
  const sc = main ? ed._m3scene : ed.scene; const el = r.querySelector(sel); if (!el) return null;
  const paint = () => { const f = ed.floor(), m = main ? f.model : ed.draft, im = main ? ed._m3img : ed._img; const M = p3.applyFixes(r.host.plan.geo({ ...f, model: m }), m);
    return p3.floorCanvas({ img: im?.complete && im.naturalWidth ? im : null, H: f.h, tf: f.tf, paper: "#fbfaf6", shade: p3.boxes(M, m.h || p3.WALL_H_DEFAULT) }).toDataURL(); };
  let n = 0, shown = paint(); const own = sc.setFloor; sc.setFloor = function (c, sig) { n += 1; shown = c.toDataURL(); return own.call(this, c, sig); };
  const stale = []; for (const v of values) { el.value = String(v); el.dispatchEvent(new Event("input", { bubbles: true, composed: true })); if (paint() !== shown) stale.push(v); }
  sc.setFloor = own; return { n, stale }`, [where, sel, values]);

// ----- PERF-30: Regler der Wandhöhe im Editor -----
{
  const s = await editor("", { ops: [[70, 510, 130, 530, "stairdown"], [300, 300, 400, 360, "desk"]] });
  await s.ev("const e = r.host.planEdit; e.sideTab = 'image'; e.render(); return 1");
  await s.waitFor("return !!r.host.planEdit._m3scene?.texSig && !!r.querySelector('#ag-planedit input[type=range][data-pe=m3-h]') && r.host.planEdit._m3img?.complete", 15000);
  await s.page.waitForTimeout(500);
  const sel = "#ag-planedit input[type=range][data-pe=m3-h]";
  const same = await floorPaints(s, "planEdit", sel, [2.45, 2.5, 2.45, 2.5, 2.45, 2.5]);
  check("Regler der Wandhöhe, gleiche Zahl der Stufen: der Boden wird höchstens einmal gemalt und ist richtig", same && same.n <= 1 && same.stale.length === 0, J(same));
  const other = await floorPaints(s, "planEdit", sel, [2.2, 3.2, 4]);
  check("andere Zahl der Stufen (Treppe nach unten): der Boden wird neu gemalt, nie ein veralteter", other && other.n >= 2 && other.stale.length === 0, J(other));
  check("Wandhöhe: keine Fehler in der Konsole", s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}
await browser.close();
done();
