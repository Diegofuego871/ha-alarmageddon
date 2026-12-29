/* Auswahllisten (2.44.0, Wunsch des Nutzers): lange Namen und Entitäts-IDs brechen um, die Liste rollt nur nach unten und nie seitlich */
import { check, done, launch, open, outDir } from "../lib.mjs";

const LONG = "hue_motion_waschkuche_bewegungssensor_aktiviert";
const ID = `binary_sensor.${LONG}_fenster_erdgeschoss_links`;
const ROWS = {
  "ag-elist": `<button class="ag-erow"><span class="ag-box"></span><span class="ag-av"></span><span style="flex:1;min-width:0"><b>${ID}</b><small class="ag-t2">${ID}</small></span></button>`,
  "ag-elist ag-rtlist": `<button class="ag-rtent"><span class="ag-oav"></span><span class="ag-grow"><b>${ID}</b><small>${ID}</small></span></button>`,
};
const STATE = `const l=r.querySelector(arg); const b=l.getBoundingClientRect(); const k=[...l.children].map((c) => c.getBoundingClientRect());
  return { rows: k.length, wide: l.scrollWidth - l.clientWidth, x: getComputedStyle(l).overflowX, tall: l.scrollHeight > l.clientHeight + 1,
    out: [...l.querySelectorAll('span, small, b')].some((e) => e.getBoundingClientRect().right > b.right + 1), squeezed: [...l.children].some((c) => c.scrollHeight > c.clientHeight + 2), overlap: k.some((c, i) => i && c.top < k[i - 1].bottom - 1) }`;
const fits = (g) => g.rows > 0 && g.wide <= 0 && g.x === "hidden" && !g.out && !g.squeezed && !g.overlap;

const browser = await launch();
for (const mobile of [true, false]) {
  const tag = mobile ? "Handy" : "Computer";
  const s = await open(browser, { mobile, lang: "de", tab: "config", theme: "dark" });
  await s.ev(`for (const d of ['switch', 'light', 'media_player', 'fan', 'siren']) for (const w of ['a', 'b']) { const id=d + '.${LONG}_' + w; r.host.hass.states[id]={ entity_id: id, state: 'off', attributes: { friendly_name: 'Hue Motion Waschküche Bewegungssensor aktiviert ' + w } }; } return 1`);
  await s.tap('[data-sub="actions"]');
  await s.waitFor("return !!r.querySelector('.ag-wf-main .ag-wf-step')");
  await s.ev("const a=r.host.actions; a.edit={ insert: 0, index: null, form: null, q: 'waschk', error: '', open: true, zone: 'main' }; a.openEditor({ kind: 'device', targets: [], volumes: {}, data: {}, action: 'on', domain: '', service: '' }); return 1");
  await s.waitFor("return r.getElementById('ag-step').open && r.querySelectorAll('#ag-step .ag-combo-item').length > 4");
  await s.page.waitForTimeout(400);
  const sel = "#ag-step .ag-combo-list";
  const g = await s.ev(STATE, sel);
  check(`${tag}: "Gerät schalten": lange Namen brechen um, nichts ragt hinaus oder überlappt`, fits(g) && g.tall, JSON.stringify(g));
  // Mit dem Rad (am Handy wischt der Finger gleich) nach rechts und nach unten
  const at = await s.ev("const b=r.querySelector(arg).getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]", sel);
  await s.page.mouse.move(at[0], at[1]);
  await s.page.mouse.wheel(150, 0);
  await s.page.waitForTimeout(250);
  await s.page.mouse.wheel(0, 60);
  await s.page.waitForTimeout(250);
  const pos = await s.ev("const l=r.querySelector(arg); return [l.scrollLeft, l.scrollTop]", sel);
  check(`${tag}: sie rollt nach unten, nie zur Seite`, pos[0] === 0 && pos[1] > 0, JSON.stringify(pos));
  await s.page.screenshot({ path: `${outDir}lists-${mobile ? "handy" : "desktop"}.png` });
  for (const [cls, row] of Object.entries(ROWS)) {
    await s.ev(`r.querySelector('#t-list')?.remove(); const d=document.createElement('div'); d.id='t-list'; d.className='${cls}'; d.style.width='300px'; d.innerHTML=arg.repeat(8); r.querySelector('#ag-step .ag-dlg-body, #ag-step').append(d); return 1`, row);
    const e = await s.ev(STATE, "#t-list");
    check(`${tag}: Liste "${cls}" ebenso`, fits(e), JSON.stringify(e));
  }
  check(`${tag}: keine Fehler`, s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}
await browser.close();
done();
