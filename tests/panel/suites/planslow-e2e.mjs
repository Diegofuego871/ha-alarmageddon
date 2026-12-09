// 2.0.1 (Meldung des Nutzers 2026-12-09: Wischen über den Plan "teilweise etwas buggy, dann plötzlich wieder perfekt; langsam eher betroffen, schnell
// geht immer gut"): bis das Wischen erkannt ist, hält das Panel den Finger nicht fest (ein Tipp auf einen Sensor muss als Klick ankommen). Zeichnete
// die Übersicht in dieser Zeit neu (ein Sensor ändert seinen Zustand), lag der Finger auf einem entfernten Element: die Geste ging verloren und sperrte
// jede weitere bis SWIPE_STALE. Geprüft mit echten Fingergesten (CDP), langsam, mit Neuzeichnen kurz nach dem Aufsetzen; Gegenprobe ohne die Korrektur.
import { launch, open, check, done } from "../lib.mjs";

const J = JSON.stringify;
const browser = await launch();
for (const lang of ["de", "en"]) {
  const s = await open(browser, { mobile: true, lang, query: "&plan=sample" });
  await s.tap('[data-list-layout="plan"]');
  await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')");
  const floors = await s.ev("return r.host.plan.floors.map((f) => f.id)");
  const cdp = await s.ctx.newCDPSession(s.page);
  const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  const reset = async () => {
    await s.ev(`r.host.plan.pickFloor(${J(floors[0])}); r.host._renderList(); return 1`);
    await s.page.waitForTimeout(500);
    for (let i = 0; i < 6; i++) {
      await s.ev("const v=r.querySelector('.ag-pl-card [data-pv-view]'); r.querySelector('.ag-content').scrollTop += v.getBoundingClientRect().top - 120; return 1");
      await s.page.waitForTimeout(250);
    }
    const [L, T, W, H] = await s.ev("const b=r.querySelector('.ag-pl-card [data-pv-view]').getBoundingClientRect(); const o=frameElement ? frameElement.getBoundingClientRect() : { left: 0, top: 0 }; return [b.left + o.left, b.top + o.top, b.width, b.height]");
    return { x0: L + W * 0.8, y: T + H * 0.5, W };
  };
  await reset(); // erstes Stockwerk: dessen Sensor ändert unten seinen Zustand
  const ent = await s.ev("return r.querySelector('.ag-pl-card [data-pv=\"mark\"]')?.dataset.entity || ''");
  const flip = () => s.ev(`const st=r.host.hass.states[${J(ent)}]?.state; top.__setState(${J(ent)}, st === 'on' ? 'off' : 'on'); return 1`);
  const replace = () => s.ev("const st=r.querySelector('.ag-pl-card .ag-pl-stage'); st.replaceWith(st.cloneNode(true)); return 1");
  // Langsam: 1 Pixel je Bild, nach 3 Pixeln (vor dem Erkennen) zeichnet etwas neu; danach weiter bis über die Schwelle
  const slow = async (during) => {
    const { x0, y, W } = await reset();
    await touch("touchStart", x0, y);
    for (let i = 1; i <= 0.45 * W; i += i < 40 ? 1 : 4) {
      await touch("touchMove", x0 - i, y);
      if (i === 3) await during();
      await s.page.waitForTimeout(16);
    }
    await touch("touchEnd");
    await s.waitFor("return !r.host.plan._swOn()", 4000);
    await s.page.waitForTimeout(300);
    return s.ev("return { cur: r.host.plan.current().id, stuck: !!r.host.plan._sw }");
  };

  const plain = await slow(async () => {});
  check(`${lang}: langsam gewischt ohne Neuzeichnen: nächstes Stockwerk`, plain.cur === floors[1] && !plain.stuck, J(plain));
  const st0 = await s.ev(`return r.host.hass.states[${J(ent)}]?.state`);
  const a = await slow(flip);
  check(`${lang}: langsam gewischt, ein Sensor ändert kurz nach dem Aufsetzen seinen Zustand: das Stockwerk wechselt trotzdem, nichts bleibt hängen`, a.cur === floors[1] && !a.stuck, J(a));
  await s.ev(`r.host.plan.pickFloor(${J(floors[0])}); r.host._renderList(); return 1`);
  await s.page.waitForTimeout(400);
  const drawn = await s.ev(`const m=r.querySelector('.ag-pl-card [data-pv="mark"][data-entity=${J(ent)}]'); return { st: r.host.hass.states[${J(ent)}]?.state, cls: m?.className?.baseVal ?? m?.className ?? '' }`);
  check(`${lang}: der zurückgehaltene Zustand ist danach gezeichnet`, drawn.st !== st0 && (await s.ev(`return r.host._lastHtml.get(r.querySelector('.ag-ov-list')) === r.host.list.bodyHtml(r.host.list.rows(), r.host.hasAttribute('narrow'))`)), J({ st0, drawn }));
  const b = await slow(replace);
  check(`${lang}: langsam gewischt, das Element unter dem Finger wird ersetzt: das Stockwerk wechselt trotzdem, nichts bleibt hängen`, b.cur === floors[1] && !b.stuck, J(b));
  const again = await slow(async () => {});
  check(`${lang}: direkt danach wischt es wieder (keine Sperre)`, again.cur === floors[1] && !again.stuck, J(again));

  // Gegenprobe: ohne die beiden Sicherungen geht die Geste verloren und bleibt hängen (so stand es bis 2.0.0)
  await s.ev("const p=r.host.plan; p.__hr=p.holdsRender; p.__sw=p._swWatch; p.holdsRender=() => false; p._swWatch=() => {}; return 1");
  const red = await slow(flip);
  check(`${lang}: Gegenprobe ohne Korrektur: die Geste geht verloren und bleibt hängen`, red.cur === floors[0] && red.stuck, J(red));
  await s.ev("const p=r.host.plan; p.holdsRender=p.__hr; p._swWatch=p.__sw; p._sw=null; return 1");

  // Ein Tipp auf einen Sensor öffnet weiter das Mini-Fenster, auch wenn er dabei seinen Zustand ändert
  await reset();
  const mk = await s.ev(`const m=r.querySelector('.ag-pl-card [data-pv="mark"][data-entity=${J(ent)}]'); const b=m.getBoundingClientRect(); const o=frameElement ? frameElement.getBoundingClientRect() : { left: 0, top: 0 }; return [b.left + o.left + b.width / 2, b.top + o.top + b.height / 2]`);
  await touch("touchStart", mk[0], mk[1]);
  await flip();
  await s.page.waitForTimeout(80);
  await touch("touchEnd");
  await s.page.waitForTimeout(500);
  check(`${lang}: Tipp auf einen Sensor, der dabei seinen Zustand ändert: das Mini-Fenster geht auf`, (await s.ev("return r.host.plan.tip")) === ent, J(await s.ev("return r.host.plan.tip")));
  check(`${lang}: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}
await browser.close();
done();
