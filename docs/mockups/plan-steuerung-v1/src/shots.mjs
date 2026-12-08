// Mockups (kein Test): einheitliche Steuerung des Plans in allen drei Zuständen (Wunsch des Nutzers, 2026-12-08: "Unten rechts vom Plan ist ... immer
// die Zoom-Leiste links ... Rechts ist der Platz für den Button. Entweder ist dort der Button zum Bearbeiten des Plans oder wenn man im Bearbeitungsmodus
// bereits drin ist ... als Standardansicht speichern ... sobald man das Schloss öffnet, wird der Button, der früher oben links das Auge war, wandert an
// die Stelle ... Ansicht auf diesem Gerät speichern ... Das Schloss soll nach wie vor nicht vorhanden sein in der Editoransicht").
// Gezeichnet im echten Panel des Nachbaus (dunkles Theme, erfundener Plan): die Teile werden nur umgestellt, nichts am Panel geändert.
// Aufruf in tests/panel: node ../../docs/mockups/plan-steuerung-v1/src/shots.mjs
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open, PORT } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = await startServer(PORT);
const browser = await launch();

// Eine Zeile direkt unter dem Plan: links die Zoom-Leiste, rechts genau ein Knopf. Gleiche Lage, Grösse und Form in allen Zuständen.
const CSS = `
  .mk-ctl { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 12px 0 0; }
  .mk-ctl > .ag-pl-zoom { position: static !important; box-shadow: none !important; flex: none !important; width: auto !important; margin: 0 !important; padding: 4px !important; flex-wrap: nowrap !important; justify-content: flex-start !important; border: 1px solid var(--ag-divider) !important; background: var(--ag-card) !important; }
  .mk-ctl .ag-pl-zoomin { height: 34px !important; }
  .mk-ctl > .ag-pl-zoom.mk-off { opacity: .38; pointer-events: none; }
  .mk-ctl > .mk-gap { flex: 1; }
  .mk-ctl > .mk-btn { flex: none; height: 44px; min-height: 44px; white-space: nowrap; }
  .mk-ctl > .mk-btn > svg { width: 18px; height: 18px; }
  .mk-ctl > .mk-btn[disabled] { opacity: .5; }
  :host([narrow]) .mk-ctl > .ag-pl-zoom .ag-iconbtn { width: 32px; height: 32px; }
  :host([narrow]) .mk-ctl > .ag-pl-zoom .ag-pl-zoomin { padding: 0 6px; }
  :host([narrow]) .mk-ctl > .ag-pl-zoom .ag-pl-zoomin > input { width: 34px; }
  .mk-legend { margin-top: 12px; }
  .mk-ctl > .mk-btns { display: flex; gap: 10px; flex: none; }
  .mk-ctl .mk-btn { height: 44px; min-height: 44px; white-space: nowrap; }
  .mk-ctl .mk-btn > svg { width: 18px; height: 18px; }
  .mk-ctl > .mk-btns.mk-fill { flex: 1; min-width: 0; }
  .mk-ctl .mk-btn.mk-grow { flex: 1; min-width: 0; justify-content: center; padding: 0 10px; gap: 8px; }
  .mk-ctl .mk-btn.mk-icon { width: 44px; padding: 0; gap: 0; justify-content: center; }
  /* Editor: dieselbe Zeile (die Zoom-Knöpfe des Editors in derselben Leiste, derselbe Knopf rechts) */
  .ag-pl-zoomrow.mk-ed, .ag-pl-vpbar.mk-ed { display: block; }
  .mk-ed > .mk-ctl { margin-top: 10px; }
  .mk-ed > .ag-pl-vphint { position: static; display: block; padding: 8px 4px 0; border: 0; background: none; }
  :host([narrow]) .mk-ed > .ag-pl-vphint { display: none; }
`;

// Kurze Texte am Handy (der lange steht als Tooltip und für Screenreader), lange am Computer
const LABEL = {
  edit: ["Plan bearbeiten", "Bearbeiten"],
  keep: ["Ansicht auf diesem Gerät speichern", "Hier speichern"],
  all: ["Ansicht als Standard festlegen", "Als Standard"],
};

for (const mobile of [false, true]) {
  const dev = mobile ? "handy" : "computer";
  const L = (k) => LABEL[k][mobile ? 1 : 0];
  for (const variant of mobile ? ["heute", "a", "b", "c", "d"] : ["heute", "a", "b"]) {
    for (const state of ["zu", "offen", "editor"]) {
      const s = await open(browser, mobile ? { mobile: true, query: "&plan=sample", theme: "dark" } : { query: "&plan=sample", theme: "dark", size: { width: 1400, height: state === "editor" ? 950 : 1150 } });
      await s.tap('[data-list-layout="plan"]');
      await s.waitFor("return !!r.querySelector('.ag-pl-stage .ag-pl-img')");
      await s.ev(`const st = document.createElement('style'); st.textContent = arg; r.appendChild(st); return 1`, CSS);
      // Zoom-Leiste der Ansicht einmal holen (es gibt sie nur entsperrt)
      await s.tap('[data-pv="lock"]');
      await s.waitFor("return !!r.querySelector('.ag-pl-card .ag-pl-zoom')");
      let zoomHtml = await s.ev("return r.querySelector('.ag-pl-card .ag-pl-zoom').outerHTML");
      const keepIcon = await s.ev("return r.querySelector('.ag-pl-card .ag-pl-save svg').outerHTML");
      if (state === "offen") {
        await s.tap('[data-pv="zoom-in"]');
        await s.page.waitForTimeout(500);
        zoomHtml = (await s.ev("return r.querySelector('.ag-pl-card .ag-pl-zoom').outerHTML")).replace(/value="\d+"/, 'value="125"');
      } else {
        await s.tap('[data-pv="lock"]');
        await s.waitFor("return !r.querySelector('.ag-pl-card .ag-pl-zoom')");
      }
      if (state === "editor") {
        await s.tap('[data-pv="edit"]');
        await s.waitFor("return !!r.querySelector('[data-pe-zoom]')");
        await s.page.waitForTimeout(700);
        if (variant !== "heute") {
          await s.ev(`const [label, icon] = arg; const z = r.querySelector('[data-pe-zoom]'); const box = z.parentElement; box.classList.add('mk-ed');
            const ctl = z.querySelector('.ag-pl-zoomctl').innerHTML; const hint = box.querySelector('.ag-pl-vphint')?.outerHTML || '';
            box.innerHTML = '<div class="mk-ctl"><div class="ag-pl-zoom" data-pe-zoom role="group">' + ctl + '</div><button class="ag-btn ag-toolbtn mk-btn" title="Ansicht als Standard festlegen">' + icon + '<span>' + label + '</span></button></div>' + hint; return 1`, [L("all"), keepIcon]);
        }
        const box = await s.ev(`const d = r.querySelector('dialog.ag-pl-dlg'); const b = d.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]`);
        const fr = await (await s.page.$("#panel-frame")).boundingBox();
        await s.page.screenshot({ path: join(out, `${variant}-${state}-${dev}.png`), clip: { x: fr.x + box[0], y: fr.y + box[1], width: box[2], height: Math.min(box[3], mobile ? 844 : 950) } });
        await s.ctx.close();
        continue;
      }
      if (variant !== "heute") {
        const unlocked = state === "offen";
        await s.ev(`const [zoomHtml, keepIcon, unlocked, variant, labels] = arg; const card = r.querySelector('.ag-pl-card');
          r.host._renderList = () => {};
          card.querySelector('.ag-pl-save')?.remove();
          const edit = card.querySelector('.ag-pl-editbtn'); const pen = edit.querySelector('svg').outerHTML;
          const legend = card.querySelector('.ag-pl-legend');
          card.querySelector('.ag-pl-cardfoot')?.remove(); card.querySelector('.ag-pl-viewbox > .ag-pl-zoom')?.remove(); legend.remove();
          const row = document.createElement('div'); row.className = 'mk-ctl';
          let zoom = '';
          if (unlocked) zoom = zoomHtml; else if (variant !== 'b' && variant !== 'd') zoom = zoomHtml.replace('class="ag-pl-zoom"', 'class="ag-pl-zoom mk-off" aria-disabled="true"');
          else zoom = '<span class="mk-gap"></span>';
          const keepBtn = '<button class="ag-btn ag-toolbtn mk-btn" title="Ansicht auf diesem Gerät speichern">' + keepIcon + '<span>' + labels.keep + '</span></button>';
          const editBtn = '<button class="ag-btn ag-toolbtn mk-btn" title="Plan bearbeiten">' + pen + '<span>' + labels.edit + '</span></button>';
          const iconBtn = (icon, tip) => '<button class="ag-btn ag-toolbtn mk-btn mk-icon" title="' + tip + '" aria-label="' + tip + '">' + icon + '</button>';
          // Am Computer mit offenem Schloss beide Knöpfe (Wunsch des Nutzers: die Einschränkung gilt nur am Handy); C am Handy: beide als Symbol
          let btn = unlocked ? keepBtn : editBtn;
          if (unlocked && !labels.mobile) btn = '<span class="mk-btns">' + keepBtn + editBtn + '</span>';
          // D am Handy (Bild des Nutzers 2026-12-08): wie C, aber "Ansicht speichern" nutzt den freien Platz mit Text, Bearbeiten nur als Stift
          if (unlocked && variant === 'd') btn = '<span class="mk-btns mk-fill"><button class="ag-btn ag-toolbtn mk-btn mk-grow" title="Ansicht auf diesem Gerät speichern">' + keepIcon + '<span>Speichern</span></button>' + iconBtn(pen, 'Plan bearbeiten') + '</span>';
          if (unlocked && variant === 'c') btn = '<span class="mk-btns">' + iconBtn(keepIcon, 'Ansicht auf diesem Gerät speichern') + iconBtn(pen, 'Plan bearbeiten') + '</span>';
          row.innerHTML = zoom + btn;
          card.querySelector('.ag-pl-viewbox').after(row); legend.classList.add('mk-legend'); row.after(legend); return 1`, [zoomHtml, keepIcon, unlocked, variant, { edit: L("edit"), keep: L("keep"), mobile }]);
      }
      const h = await s.el(".ag-pl-card");
      await h.scrollIntoViewIfNeeded();
      await s.page.waitForTimeout(250);
      await h.screenshot({ path: join(out, `${variant}-${state}-${dev}.png`) });
      // Passt alles? (nichts ragt aus der Zeile, kein Text abgeschnitten)
      const fit = await s.ev(`const row = r.querySelector('.mk-ctl'); if (!row) return 'heute'; const rb = row.getBoundingClientRect(); return [...row.children].every((c) => { const b = c.getBoundingClientRect(); return b.left >= rb.left - 0.5 && b.right <= rb.right + 0.5 && c.scrollWidth <= c.clientWidth + 1; }) ? 'passt' : 'zu eng'`);
      console.log(dev, variant, state, fit);
      await s.ctx.close();
    }
  }
}
await browser.close();
server.close();

// Übersicht je Gerät: Zeilen = Zustände, Spalten = heute, A, B
{
  const b2 = await launch();
  const p = await (await b2.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
  const COLS = [["heute", "Heute"], ["a", "A: Zoom immer da, mit Schloss gesperrt"], ["b", "B: Zoom nur, wenn er wirkt"], ["c", "C: wie A, Schloss offen: beide Knöpfe als Symbol"], ["d", "D: wie B; Schloss offen: Speichern breit mit Text, Bearbeiten als Stift"]];
  const rows = [["zu", "Ansicht, Schloss zu"], ["offen", "Ansicht, Schloss offen"], ["editor", "Plan bearbeiten"]];
  for (const dev of ["handy", "computer"]) {
    const cols = dev === "handy" ? COLS : COLS.slice(0, 3);
    const w = dev === "handy" ? 300 : 520;
    const html = `<!doctype html><meta charset="utf-8"><style>body{margin:0;padding:24px;background:#101112;color:#e6e6e6;font:15px system-ui,sans-serif}
      table{border-collapse:separate;border-spacing:18px 10px}th{text-align:left;font-size:16px;padding:0 0 4px}td{vertical-align:top}td.l{font-weight:600;width:110px;padding-top:8px}
      img{width:${w}px;display:block;border-radius:14px}</style>
      <table><tr><th></th>${cols.map(([, t]) => `<th>${t}</th>`).join("")}</tr>
      ${rows.map(([k, t]) => `<tr><td class="l">${t}</td>${cols.map(([c]) => `<td><img src="../${c}-${k}-${dev}.png"></td>`).join("")}</tr>`).join("")}</table>`;
    const file = join(out, "src", `uebersicht-${dev}.html`);
    writeFileSync(file, html);
    await p.goto(`file://${file}`, { waitUntil: "load" });
    await p.screenshot({ path: join(out, `uebersicht-${dev}.png`), fullPage: true });
  }
  await b2.close();
}
