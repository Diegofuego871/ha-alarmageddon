// Rückfragen "Korrekturen zurücksetzen" (3D-Fenster) und "Neu erkennen" (Plan-Editor): sie nennen alles, was wegfällt, auch Möbel und Treppen, und was
// bleibt (2.40.0, Review ALT-42; Regel 2.21.0 in docs/rules/plan-3d.md). Je Sprache, Desktop und Handy.
import { check, done, launch, open } from "../lib.mjs";

const J = JSON.stringify;
const EG = "fl_aaaaaaaa0002";
// Was beide Rückfragen nennen müssen, und was nur eine nennt ("Korrekturen zurücksetzen" lässt "Auch dünne Linien" stehen)
const LOST = {
  de: ["Möbel", "Treppen", "von Hand gesetzte Öffnungen", "Arten", "ausgeblendete", "gezeichnete Wände", "Höhen", "markierte Bereiche", "Anschlag", "Blöcke", "Ausschnitte", "Verknüpfungen", "Massstab"],
  en: ["furniture", "stairs", "openings set by hand", "kinds", "hidden", "drawn walls", "heights", "marked areas", "hinges", "blocks", "cut-outs", "links", "scale"],
};
const KEPT = { de: ["Wandhöhe", "Zuschnitt", "Blickwinkel"], en: ["wall height", "crop", "viewing angle"] };
const THIN = { de: "Auch dünne Linien", en: "Also thin lines" };
const browser = await launch(["--enable-unsafe-swiftshader"]); // WebGL ohne Grafikkarte

for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const s = await open(browser, { lang, mobile, query: "&plan=sample&plan3d=1", ...(mobile ? {} : { size: { width: 1400, height: 950 } }) });
    await s.tap('[data-list-layout="plan"]');
    await s.ev(`r.host.plan.pickFloor('${EG}'); r.host._renderList(); return 1`);
    await s.waitFor("return !!r.host.plan._d3", 15000);
    await s.tap("[data-pv=edit]");
    await s.waitFor("return !!r.querySelector('#ag-planedit[open]')");
    await s.ev("r.host.plan3dEdit.open(r.host.planEdit.floor().id); return 1");
    await s.waitFor("return r.host.plan3dEdit.geoState() === 'ready'", 15000);
    // Eine eingerichtete Wohnung: Möbel, Treppe, gezeichnete Wand, Massstab, dazu Einstellungen, die bleiben
    const furnish = () => s.ev("const w = r.host.plan3dEdit; w._edit((m) => { Object.assign(m, { ops: [[300, 300, 400, 360, 'desk'], [70, 510, 130, 530, 'stairup']], walls: [[300, 600, 500, 600, 10, 180]], scale: 15, thin: true, h: 280 }); }); return 1");
    const ask = async () => {
      await s.waitFor("return !!r.querySelector('#ag-confirm[open]')", 4000);
      await s.page.waitForTimeout(350); // die Einblendung ist vorbei
      return s.ev("const d = r.getElementById('ag-confirm'), q = d.getBoundingClientRect(); const btns = [...d.querySelectorAll('button')].map((b) => b.getBoundingClientRect()); return { open: d.open, text: d.innerText.replace(/\\s+/g, ' '), fit: q.left >= 0 && q.right <= innerWidth && q.top >= 0 && q.bottom <= innerHeight && d.scrollHeight <= d.clientHeight + 1 && d.scrollWidth <= d.clientWidth + 1, btns: btns.every((b) => b.top >= q.top && b.bottom <= q.bottom) }");
    };
    const misses = (text, list) => list.filter((word) => !text.toLowerCase().includes(word.toLowerCase()));

    await furnish();
    await s.waitFor("return r.host.plan3dEdit.geoState() === 'ready'", 15000);
    await s.ev("r.querySelector('#ag-pl3d [data-p3=\"reset\"]').scrollIntoView({ block: 'center' }); return 1");
    await s.tap('#ag-pl3d [data-p3="reset"]');
    const reset = await ask();
    check(`${tag}: "Korrekturen zurücksetzen" nennt alles, was wegfällt`, reset.open && misses(reset.text, LOST[lang]).length === 0, J(misses(reset.text, LOST[lang])));
    check(`${tag}: "Korrekturen zurücksetzen" nennt, was bleibt`, misses(reset.text, KEPT[lang]).length === 0, J(misses(reset.text, KEPT[lang])));
    check(`${tag}: "Korrekturen zurücksetzen": die Rückfrage passt ganz ins Bild`, reset.fit && reset.btns, J(reset));
    if (process.env.SHOTS) await s.page.screenshot({ path: `${process.env.SHOTS}/reset-${lang}-${mobile ? "handy" : "desktop"}.png` });
    await s.tap('#ag-confirm [data-c="yes"]');
    const left = await s.waitFor("const m = r.host.plan3dEdit.draft; return !m.ops && !m.walls && !m.scale", 3000);
    check(`${tag}: es löscht genau das, Wandhöhe und dünne Linien bleiben`, left && (await s.ev("const m = r.host.plan3dEdit.draft; return m.h === 280 && m.thin === true")));

    await furnish();
    await s.ev("r.host.plan3dEdit.apply(); const e = r.host.planEdit; e.sideTab = 'image'; e.render(); return 1");
    await s.waitFor("return r.querySelector('[data-pe=m3-redetect]')?.disabled === false", 15000);
    await s.ev("r.querySelector('[data-pe=\"m3-redetect\"]').scrollIntoView({ block: 'center' }); return 1");
    await s.tap('[data-pe="m3-redetect"]');
    const again = await ask();
    check(`${tag}: "Neu erkennen" nennt alles, was wegfällt, auch die dünnen Linien`, again.open && misses(again.text, [...LOST[lang], THIN[lang]]).length === 0, J(misses(again.text, [...LOST[lang], THIN[lang]])));
    check(`${tag}: "Neu erkennen" nennt, was bleibt`, misses(again.text, KEPT[lang]).length === 0, J(misses(again.text, KEPT[lang])));
    check(`${tag}: "Neu erkennen": die Rückfrage passt ganz ins Bild`, again.fit && again.btns, J(again));
    if (process.env.SHOTS) await s.page.screenshot({ path: `${process.env.SHOTS}/redetect-${lang}-${mobile ? "handy" : "desktop"}.png` });
    await s.tap('#ag-confirm [data-c="yes"]');
    check(`${tag}: "Neu erkennen" löscht die Korrekturen, die Wandhöhe bleibt`, await s.waitFor("const m = r.host.planEdit.floor().model; return !m.ops && !m.walls && !m.scale && !m.thin && m.h === 280", 3000));
    check(`${tag}: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
