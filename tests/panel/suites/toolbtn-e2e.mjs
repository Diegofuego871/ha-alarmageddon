// Knöpfe neben Filter-Pillen (1.92.0, Wunsch des Nutzers 2026-11-26: "wie dieser Button sich etwas mehr von den Pillen unterscheiden könnte? ohne grösser
// zu werden. inkl mobile", Mockup docs/mockups/voreinstellungen-knopf-v1, Entscheid "mach A", "Ansicht" am Computer auch). "Voreinstellungen" (Sensoren)
// und "Ansicht" (Übersicht, am Computer) sind eckig (12 px statt runder Enden) mit dem Symbol in einer Kachel; Höhe wie jeder Knopf, nicht breiter als
// mit der früheren Form. Die Pillen bleiben rund. Auf dem Handy bleibt "Ansicht" nur das Symbol neben der Suche, seit 1.93.0 eckig mit Kachel wie am Computer. Je Sprache,
// Desktop und Handy.
import { check, done, launch, open } from "../lib.mjs";

const J = JSON.stringify;
// Misst den Knopf, dann denselben Knopf ohne die Klasse (frühere Form), und die erste Pille daneben
const MEASURE = (sel) => `const b = r.querySelector('${sel}'); if (!b) return null;
  const box = (x) => { const q = x.getBoundingClientRect(); return [Math.round(q.width), Math.round(q.height)]; };
  const cs = getComputedStyle(b), svg = b.querySelector(':scope > svg'), ss = getComputedStyle(svg);
  const out = { cls: b.classList.contains('ag-toolbtn'), size: box(b), radius: parseFloat(cs.borderRadius), tile: box(svg), tileBg: ss.backgroundColor, tileRadius: parseFloat(ss.borderRadius) };
  b.classList.remove('ag-toolbtn'); out.before = box(b); b.classList.add('ag-toolbtn');
  const chip = r.querySelector('.ag-chip'); out.chipRadius = chip ? parseFloat(getComputedStyle(chip).borderRadius) : null;
  return out;`;
// Knopf "Stockwerke verwalten" im Plan-Editor (1.167.0): Form, Text, Lage zur Leiste und Symbol (verglichen mit dem Stift, der den Editor öffnet)
const FLOORS_BTN = `const b=r.querySelector('#ag-planedit [data-pe="floors"]'); const strip=r.querySelector('#ag-planedit .ag-pl-strip'); const q=b.getBoundingClientRect(), sq=strip.getBoundingClientRect();
  return { tool: b.classList.contains('ag-toolbtn'), radius: parseFloat(getComputedStyle(b).borderRadius), text: b.textContent.trim(), fits: b.scrollWidth <= b.clientWidth + 1,
    h: Math.round(q.height), stripH: Math.round(sq.height), sameRow: Math.abs((q.top + q.height / 2) - (sq.top + sq.height / 2)) < 2, below: q.top >= sq.bottom, left: Math.round(q.left - sq.left),
    tile: !!r.querySelector('#ag-planedit .ag-pl-floors > .ag-oav'), icon: b.querySelector('svg')?.innerHTML, pencil: r.querySelector('.ag-pl-card [data-pv=edit] svg')?.innerHTML };`;
const FLOORS_TEXT = { de: ["Stockwerke verwalten", "Stockwerke"], en: ["Manage floors", "Floors"] };
const transparent = (c) => c === "rgba(0, 0, 0, 0)" || c === "transparent";

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;

    // ----- Konfiguration › Sensoren: "Voreinstellungen" -----
    {
      const s = await open(browser, { mobile, lang, tab: "config", prefs: { sub: "sensors" } });
      await s.waitFor("return !!r.querySelector('[data-sen=\"presets\"]')", 8000);
      const m = await s.ev(MEASURE('[data-sen="presets"]'));
      check(`${tag}: "Voreinstellungen" eckig (12 px) mit Symbolkachel, die Pillen rund`,
        m && m.cls && m.radius === 12 && m.chipRadius >= 17 && m.tile[0] === 26 && m.tile[1] === 26 && !transparent(m.tileBg) && m.tileRadius === 8, J(m));
      check(`${tag}: "Voreinstellungen" nicht grösser (38 px hoch, nicht breiter als mit runden Enden)`, m && m.size[1] === 38 && m.size[0] <= m.before[0] && m.before[1] === 38, J(m));
      // Der Knopf öffnet weiter die Voreinstellungen
      await s.tap('[data-sen="presets"]');
      check(`${tag}: "Voreinstellungen" öffnet das Fenster`, await s.waitFor("return r.getElementById('ag-presets').open"));
      await s.tap('[data-sen="presets-cancel"]');
      check(`${tag}: Sensoren: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
      await s.ctx.close();
    }

    // ----- Übersicht: "Ansicht" -----
    {
      const s = await open(browser, { mobile, lang, tab: "overview" });
      await s.waitFor("return !!r.querySelector('[data-list=\"view\"]')", 8000);
      const m = await s.ev(MEASURE('[data-list="view"]'));
      if (!mobile) {
        check(`${tag}: "Ansicht" eckig (12 px) mit Symbolkachel, die Pillen rund`,
          m && m.cls && m.radius === 12 && m.chipRadius >= 17 && m.tile[1] === 28 && !transparent(m.tileBg) && m.tileRadius === 8, J(m));
        check(`${tag}: "Ansicht" nicht grösser (38 px hoch, nicht breiter als mit runden Enden)`, m && m.size[1] === 38 && m.size[0] <= m.before[0], J(m));
      } else {
        check(`${tag}: "Ansicht" bleibt nur das Symbol neben der Suche, aber eckig (12 px) mit Kachel wie am Computer`,
          m && m.radius === 12 && m.size[0] === 44 && m.size[1] === 38 && !transparent(m.tileBg) && m.tileRadius === 8 && m.tile[1] === 28, J(m));
      }
      await s.tap('[data-list="view"]');
      check(`${tag}: "Ansicht" öffnet das Fenster`, await s.waitFor("return r.getElementById('ag-view').open"));
      check(`${tag}: Übersicht: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
      await s.ctx.close();
    }

    // ----- Überwachung: "Alle aufklappen"/"Alle zuklappen" (1.163.0, Wunsch des Nutzers 2026-12-06: sah aus wie eine Filterpille) -----
    {
      const s = await open(browser, { mobile, lang, tab: "config", query: "&monitor=1" });
      await s.tap('[data-sub="actions"]');
      await s.waitFor("return !!r.querySelector('[data-trigger=\"monitor\"]')", 8000);
      await s.tap('[data-trigger="monitor"]');
      await s.waitFor("return !!r.querySelector('[data-wf=\"mon-fold-all\"]')", 8000);
      const m = await s.ev(MEASURE('[data-wf="mon-fold-all"]'));
      check(`${tag}: "Alle aufklappen" eckig (12 px) mit Symbolkachel, nicht rund wie eine Pille`, m && m.cls && m.radius === 12 && !transparent(m.tileBg) && m.tileRadius === 8 && m.size[1] === 38, J(m));
      const icon = () => s.ev("const b=r.querySelector('[data-wf=\"mon-fold-all\"]'); return { d: b.querySelector('svg path').getAttribute('d').slice(0, 12), exp: b.getAttribute('aria-expanded') }");
      const closed = await icon();
      await s.tap('[data-wf="mon-fold-all"]');
      await s.waitFor("return [...r.querySelectorAll('.ag-mon-rule')].every((x) => !x.classList.contains('folded'))");
      const opened = await icon();
      check(`${tag}: das Symbol folgt dem Zustand (Pfeile auseinander zum Aufklappen, zueinander zum Zuklappen)`, closed.exp === "false" && opened.exp === "true" && closed.d.startsWith("M12,18.17") && opened.d.startsWith("M16.59,5.41"), J({ closed, opened }));
      check(`${tag}: Überwachung: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
      await s.ctx.close();
    }

    // ----- Sensoransicht, Reiter "Gerät": "In der Konfiguration zeigen" wie "Voreinstellungen" (Wunsch des Nutzers 2026-11-28) -----
    {
      const s = await open(browser, { mobile, lang, tab: "overview" });
      await s.waitFor("return !!r.querySelector('[data-act=\"more\"][data-entity=\"binary_sensor.haustuer\"]')", 8000);
      await s.tap('[data-act="more"][data-entity="binary_sensor.haustuer"]');
      await s.waitFor("const d=r.getElementById('ag-sensor'); return d.open && !!d.querySelector('.ag-sv-chart svg')", 8000);
      await s.tap('#ag-sensor [data-sv="tab"][data-tab="device"]');
      await s.waitFor("return !!r.querySelector('#ag-sensor [data-sv=\"config\"]')", 8000);
      // Seit 2.33.0 (Wunsch des Nutzers 2026-12-18: "ein schönerer Button") im Kapitel "Sensor-Konfiguration" ein breiter Knopf (16 px) mit Symbolkachel, Text und Pfeil
      const m = await s.ev("const b=document.querySelector('x'); const c=r.querySelector('#ag-sensor [data-sv=\"config\"]'); const t=c.querySelector('.ag-oav'); const cs=getComputedStyle(c); return { radius: parseFloat(cs.borderTopLeftRadius), tile: !!t && t.getBoundingClientRect().width, tileBg: getComputedStyle(t).backgroundColor, cls: c.className, chev: !!c.querySelector(':scope > svg'), h: c.getBoundingClientRect().height }");
      check(`${tag}: "In der Konfiguration zeigen" als breiter Knopf (16 px) mit Symbolkachel und Pfeil, nicht rund`,
        m && m.radius === 16 && m.tile >= 28 && !transparent(m.tileBg) && m.chev && m.h >= 52 && m.cls.includes("ag-sv-cfgbtn"), J(m));
      check(`${tag}: Sensoransicht: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
      await s.ctx.close();
    }

    // ----- Plan-Editor: Steuerknöpfe des Planbilds und "Raster" (1.165.0, Wunsch des Nutzers 2026-12-06: "eher eckig, nicht wie eine Filterpille") -----
    {
      const s = await open(browser, mobile ? { mobile, lang, query: "&plan=sample" } : { lang, query: "&plan=sample", size: { width: 1400, height: 950 } });
      await s.tap('[data-list-layout="plan"]');
      await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')", 8000);
      await s.tap('[data-pv="edit"]');
      await s.waitFor("return !!r.querySelector('#ag-planedit .ag-pl-stage')", 8000);
      // "Stockwerke verwalten" (1.167.0, Mockup stockwerke-knopf-v1, Variante B, Entscheid des Nutzers 2026-12-07): eckig mit Text und dem Symbol der
      // Stockwerke, kein zweiter Stift im Editor (man kam mit dem Stift hinein); die Kachel mit den Ebenen vor der Leiste fällt weg
      const fb = await s.ev(FLOORS_BTN);
      check(`${tag}: Plan-Editor: "Stockwerke verwalten" eckig (12 px) mit Text "${FLOORS_TEXT[lang][mobile ? 1 : 0]}", ganz lesbar, keine Ebenen-Kachel mehr vor der Leiste`,
        fb.tool && fb.radius === 12 && fb.text === FLOORS_TEXT[lang][mobile ? 1 : 0] && fb.fits && !fb.tile, J(fb));
      check(`${tag}: Plan-Editor: der Knopf trägt das Symbol der Stockwerke (wie der Titel seines Fensters), nie den Stift des Editors`, fb.icon && fb.icon !== fb.pencil, J({ icon: fb.icon?.slice(0, 60), pencil: fb.pencil?.slice(0, 60) }));
      if (mobile) check(`${tag}: drei Stockwerke am Handy: der Knopf steht in einer eigenen Zeile links unter der Leiste, mindestens 44 px hoch`, fb.below && fb.left === 0 && fb.h >= 44, J(fb));
      else check(`${tag}: am Computer steht der Knopf neben der Leiste, gleich hoch wie sie`, fb.sameRow && fb.h === fb.stripH, J(fb));
      await s.tap('#ag-planedit [data-pe="floors"]');
      check(`${tag}: der Knopf öffnet "Stockwerke verwalten", sein Symbol ist das des Fensters`, await s.waitFor(`const d=r.getElementById('ag-plfloors'); return d.open && d.querySelector('.ag-ttl svg, h3 svg')?.innerHTML === ${J(fb.icon)}`));
      await s.ev("r.querySelector('#ag-plfloors [data-pe=floors-close]').click(); return 1");
      await s.tap('#ag-planedit [data-pe="side-tab"][data-tab="image"]');
      await s.waitFor("return !!r.querySelector('#ag-planedit [data-pe=tf-reset]')", 8000);
      for (const [sel, name] of [['#ag-planedit [data-pe="tf-turn"][data-v="-900"]', "90° links"], ['#ag-planedit [data-pe="tf-turn"][data-v="900"]', "90° rechts"], ['#ag-planedit [data-pe="tf-reset"]', "Zurücksetzen"], ['#ag-planedit [data-pe="crop-tool"]', "Zuschneiden"]]) {
        const m = await s.ev(MEASURE(sel));
        check(`${tag}: Planbild "${name}" eckig (12 px) mit Symbolkachel, keine Pille`, m && m.cls && m.radius === 12 && m.tile[0] === 26 && m.tileRadius === 8 && m.size[1] === 38, J(m));
      }
      if (mobile) {
        // 1.165.1 (Wunsch des Nutzers 2026-12-06): die beiden Drehungen nebeneinander, "Zurücksetzen" darunter in der linken Hälfte; kurzer Text, der lange als Tooltip
        const b = await s.ev("return [...r.querySelectorAll('#ag-planedit .ag-pl-imgbtns > .ag-btn')].map((x) => { const q=x.getBoundingClientRect(); return { l: Math.round(q.left), t: Math.round(q.top), w: Math.round(q.width), fits: x.scrollWidth <= x.clientWidth + 1, text: x.textContent.trim(), title: x.title }; })");
        const short = lang === "de" ? ["90° links", "90° rechts"] : ["90° left", "90° right"];
        const long = lang === "de" ? ["90° nach links", "90° nach rechts"] : ["Turn 90° left", "Turn 90° right"];
        check(`${tag}: am Handy die Drehungen nebeneinander ("${short.join('", "')}"), "Zurücksetzen" halb so breit darunter links, rechts daneben "Zuschneiden" (2.13.0), nichts abgeschnitten`,
          b.length === 4 && b[0].t === b[1].t && b[1].l > b[0].l && b.every((x) => x.w === b[0].w && x.fits) && b[2].l === b[0].l && b[2].t > b[0].t && b[3].t === b[2].t && b[3].l === b[1].l
          && b[0].text === short[0] && b[1].text === short[1] && b[0].title === long[0] && b[1].title === long[1], J(b));
      }
      await s.tap('#ag-planedit [data-pe="side-tab"][data-tab="sensors"]');
      await s.ev("const p=r.host.planEdit; p.sel={ kind: 'mark', e: 'binary_sensor.fenster_bad' }; p.render(); return 1");
      await s.waitFor("return !!r.querySelector('#ag-planedit [data-pe=grid]')", 8000);
      const g = await s.ev(MEASURE('#ag-planedit [data-pe="grid"]'));
      const off = await s.ev("const b=r.querySelector('#ag-planedit [data-pe=grid]'); return { pressed: b.getAttribute('aria-pressed'), chip: b.classList.contains('ag-chip'), tile: getComputedStyle(b.querySelector('svg')).backgroundColor }");
      check(`${tag}: "Raster" eckig (12 px) mit Symbolkachel, keine Pille`, g && g.cls && g.radius === 12 && g.tile[0] === 26 && g.size[1] === 38 && !off.chip && off.pressed === "false", J({ g, off }));
      await s.tap('#ag-planedit [data-pe="grid"]');
      const on = await s.ev("const b=r.querySelector('#ag-planedit [data-pe=grid]'); const st=getComputedStyle(b); return { pressed: b.getAttribute('aria-pressed'), border: st.borderColor, tile: getComputedStyle(b.querySelector('svg')).backgroundColor, grid: r.host.planEdit.grid }");
      check(`${tag}: "Raster" an: gedrückt, Rahmen und Kachel in der Akzentfarbe`, on.pressed === "true" && on.grid === true && on.tile !== off.tile && on.border === on.tile, J({ on, off }));
      check(`${tag}: Plan-Editor: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
      await s.ctx.close();
    }
    // Zwei Stockwerke am Handy wie beim Nutzer: der Knopf passt neben die Leiste, gleich hoch wie sie
    if (mobile) {
      const s = await open(browser, { mobile, lang, query: "&plan=sample" });
      await s.sim("const f=window.__planGet().floors; window.__setPlans(f.slice(0, 2)); return 1");
      await s.ev("r.host._fetch(); return 1");
      await s.tap('[data-list-layout="plan"]');
      await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-stage')", 8000);
      await s.tap('[data-pv="edit"]');
      await s.waitFor("return r.querySelectorAll('#ag-planedit [data-pe=floor]').length === 2", 8000);
      const fb = await s.ev(FLOORS_BTN);
      check(`${tag}: zwei Stockwerke am Handy: "${FLOORS_TEXT[lang][1]}" steht neben der Leiste, gleich hoch, ganz lesbar`, fb.sameRow && fb.h === fb.stripH && fb.fits && fb.text === FLOORS_TEXT[lang][1], J(fb));
      check(`${tag}: zwei Stockwerke: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
      await s.ctx.close();
    }
  }
}
await browser.close();
done();
