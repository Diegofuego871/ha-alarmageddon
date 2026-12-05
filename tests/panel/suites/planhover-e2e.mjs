// 1.138.0: ein Sensor auf dem Plan wird unter der Maus leicht grösser (Wunsch des Nutzers 2026-12-04). Nur mit Maus, nur in der Ansicht; ein Klick
// öffnet weiter das Mini-Fenster. Auf Touch (Handy) und im Editor bleibt er gleich gross.
// 1.144.0 (Wunsch des Nutzers 2026-12-05): solange das Mini-Fenster eines Sensors offen ist, bleibt er vergrössert und umrandet (auch am Handy),
// die übrigen Sensoren treten zurück; nach dem Schliessen ist alles wie vorher.
import { check, done, launch, open } from "../lib.mjs";

const J = JSON.stringify;
const MARK = '.ag-pl-card .ag-pl-stage [data-pv="mark"][data-entity="binary_sensor.haustuer"]';
const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const s = await open(browser, { mobile, lang, query: "&plan=sample", ...(mobile ? {} : { size: { width: 1400, height: 950 } }) });
    await s.tap('[data-list-layout="plan"]');
    await s.waitFor(`return !!r.querySelector(${J(MARK)})`);
    await s.ev(`const b=[...r.querySelectorAll('[data-pv="floor"]')].find((x) => x.dataset.id === 'fl_aaaaaaaa0002'); if (b) b.click(); return 1`);
    await s.waitFor(`return !!r.querySelector(${J(MARK)})`);
    const size = () => s.ev(`const q=r.querySelector(${J(MARK)}).getBoundingClientRect(); return { w: q.width, x: q.left + q.width / 2, y: q.top + q.height / 2 }`);
    const before = await size();
    // Stand der Hervorhebung: der gewählte Sensor (Ring, Grösse) und die Deckkraft der übrigen
    const look = () => s.ev(`const m=r.querySelector(${J(MARK)}); const st=getComputedStyle(m); const others=[...r.querySelectorAll('.ag-pl-card .ag-pl-stage [data-pv="mark"]')].filter((x) => x !== m);
      return { w: m.getBoundingClientRect().width, picked: m.classList.contains('picked'), ring: st.outlineStyle !== 'none' && parseFloat(st.outlineWidth) >= 2, own: Number(st.opacity), n: others.length,
        faded: others.filter((x) => Number(getComputedStyle(x).opacity) < 0.6).length, stage: r.querySelector('.ag-pl-card .ag-pl-stage').classList.contains('has-tip') }`);
    const pickedOk = (q) => q.picked && q.ring && q.stage && q.own === 1 && q.w / before.w > 1.12 && q.w / before.w < 1.25 && q.n >= 2 && q.faded === q.n;
    const plainOk = (q) => !q.picked && !q.stage && q.faded === 0 && Math.abs(q.w - before.w) < 0.5;
    const frame = await s.ev("const f=window.frameElement?.getBoundingClientRect(); return f ? { x: f.left, y: f.top } : { x: 0, y: 0 }");
    if (!mobile) {
      await s.page.mouse.move(frame.x + before.x, frame.y + before.y, { steps: 4 });
      await s.page.waitForTimeout(350);
      const hover = await size();
      check(`${tag}: unter der Maus wird der Sensor leicht grösser`, hover.w / before.w > 1.12 && hover.w / before.w < 1.25, `${before.w} -> ${hover.w}`);
      check(`${tag}: er wächst um seinen Punkt, die Mitte bleibt`, Math.abs(hover.x - before.x) < 1.5 && Math.abs(hover.y - before.y) < 1.5, J({ before, hover }));
      await s.page.mouse.click(frame.x + before.x, frame.y + before.y);
      check(`${tag}: ein Klick öffnet das Mini-Fenster`, await s.waitFor("return !!r.querySelector('.ag-pl-tip')"));
      await s.page.mouse.move(frame.x + 5, frame.y + 5, { steps: 4 });
      await s.page.waitForTimeout(350);
      let q = await look();
      check(`${tag}: solange das Mini-Fenster offen ist, bleibt der Sensor vergrössert und umrandet, die übrigen treten zurück (auch ohne Maus)`, pickedOk(q), J(q));
      await s.ev("r.querySelector('.ag-pl-tip [data-pv=\"tip-close\"]')?.click(); return 1");
      await s.waitFor("return !r.querySelector('.ag-pl-tip')");
      await s.page.waitForTimeout(350);
      q = await look();
      check(`${tag}: nach dem Schliessen ist alles wie vorher (gleich gross, nichts abgeschwächt)`, plainOk(q), J(q));
      // Im Editor: keine Vergrösserung (dort wird gezogen)
      await s.tap('.ag-pl-card [data-pv="edit"]');
      await s.waitFor("return r.getElementById('ag-planedit').open");
      await s.page.waitForTimeout(400);
      const ed = '#ag-planedit .ag-pl-stage [data-pe-mark="binary_sensor.haustuer"]';
      const e0 = await s.ev(`const q=r.querySelector(${J(ed)}).getBoundingClientRect(); return { w: q.width, x: q.left + q.width / 2, y: q.top + q.height / 2 }`);
      await s.page.mouse.move(frame.x + e0.x, frame.y + e0.y, { steps: 4 });
      await s.page.waitForTimeout(350);
      const e1 = await s.ev(`return r.querySelector(${J(ed)}).getBoundingClientRect().width`);
      check(`${tag}: im Editor bleibt der Sensor unter der Maus gleich gross`, Math.abs(e1 - e0.w) < 0.5, `${e0.w} -> ${e1}`);
    } else {
      const hv = await s.ev(`return getComputedStyle(r.querySelector(${J(MARK)})).getPropertyValue('--pl-hv').trim()`);
      check(`${tag}: auf Touch gibt es keine Vergrösserung (kein Hover)`, hv === "" || hv === "1", hv);
      await s.tap(MARK);
      check(`${tag}: ein Tipp öffnet das Mini-Fenster`, await s.waitFor("return !!r.querySelector('.ag-pl-tip')"));
      let q = await look();
      check(`${tag}: nach dem Tipp bleibt der Sensor vergrössert und umrandet, solange das Mini-Fenster offen ist; die übrigen treten zurück`, pickedOk(q), J(q));
      await s.ev("r.querySelector('.ag-pl-tip [data-pv=\"tip-close\"]')?.click(); return 1");
      await s.waitFor("return !r.querySelector('.ag-pl-tip')");
      await s.page.waitForTimeout(350);
      q = await look();
      check(`${tag}: nach dem Schliessen ist alles wie vorher`, plainOk(q), J(q));
    }
    check(`${tag}: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
    await s.page.context().close();
  }
}
await browser.close();
done();
