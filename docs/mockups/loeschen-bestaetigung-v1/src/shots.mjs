// Mockups (kein Test): eine einheitliche Rückfrage beim Löschen (Wunsch des Nutzers, 2026-12-06).
// Kleines Fenster in der Mitte, der Hintergrund bleibt sichtbar. Gezeichnet im echten Panel des Nachbaus (echte Stile und Symbole), nur erfundene Daten.
// Aufruf im Verzeichnis tests/panel: node ../../docs/mockups/loeschen-bestaetigung-v1/src/shots.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, open, PORT } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = await startServer(PORT);
const browser = await launch();

// Gemeinsam: kleines Fenster in der Mitte, Hintergrund abgedunkelt und leicht unscharf, aber erkennbar
const BASE = `
  dialog.mk-del { position: fixed; inset: 0; margin: auto !important; height: fit-content !important; max-height: 80vh; border-radius: 22px !important; padding: 0 !important;
    width: min(360px, calc(100vw - 48px)) !important; box-shadow: 0 24px 60px rgba(0,0,0,.45); border: 1px solid var(--ag-divider) !important; }
  dialog.mk-del::backdrop { background: rgba(0,0,0,.42); backdrop-filter: none; -webkit-backdrop-filter: none; }
  dialog.mk-del .mk-body { padding: 22px 22px 18px; }
  dialog.mk-del .mk-text { color: var(--ag-text2); font-size: 14px; line-height: 1.45; margin-top: 8px; }
  dialog.mk-del .mk-name { color: var(--ag-text); font-weight: 600; }
  dialog.mk-del .mk-btns { display: flex; gap: 10px; margin-top: 20px; }
  dialog.mk-del .mk-btns > .ag-btn { flex: 1 1 0; justify-content: center; min-height: 44px; }
  dialog.mk-del .mk-btns > .ag-btn.danger { background: var(--ag-error); border-color: var(--ag-error); color: #fff; }
`;

// Variante A: Symbol und Titel nebeneinander (wie die Titel aller Fenster), Knöpfe nebeneinander gleich breit
const A = `
  dialog.mk-del .mk-head { display: flex; align-items: center; gap: 12px; }
  dialog.mk-del .mk-head .mk-ic { flex: none; width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; background: var(--ag-error-soft); color: var(--ag-error); }
  dialog.mk-del .mk-head h3 { margin: 0; font-size: 18px; font-weight: 600; color: var(--ag-text); }
`;
// Variante B: Symbol im Kreis oben, alles mittig, Knöpfe nebeneinander gleich breit (wie eine Rückfrage des Systems)
const B = `
  dialog.mk-del .mk-body { text-align: center; padding-top: 26px; }
  dialog.mk-del .mk-head { display: flex; flex-direction: column; align-items: center; gap: 12px; }
  dialog.mk-del .mk-head .mk-ic { width: 56px; height: 56px; border-radius: 50%; display: grid; place-items: center; background: var(--ag-error-soft); color: var(--ag-error); }
  dialog.mk-del .mk-head h3 { margin: 0; font-size: 18px; font-weight: 600; color: var(--ag-text); }
`;
// Variante C: wie B, die Knöpfe untereinander (Löschen oben, rot über die ganze Breite)
const C = B + `
  dialog.mk-del .mk-btns { flex-direction: column-reverse; }
  dialog.mk-del .mk-btns > .ag-btn { flex: none; width: 100%; }
`;

// Erfundene Beispiele, je eine Art, wie sie heute vorkommen
const CASES = {
  action: { tab: "config", sub: "actions", title: "Aktion löschen?", name: "Aktivierungston", text: "wird aus der Liste entfernt. Weg ist sie erst mit \"Speichern\".", ok: "Löschen" },
  backup: { tab: "config", sub: "system", title: "Alarmageddon-Backup löschen?", name: "Backup vom 05.12.2026, 23:24", text: "wird endgültig gelöscht. Das lässt sich nicht rückgängig machen.", ok: "Löschen" },
};

const SHOW = (style, c) => `
  let st = r.getElementById('mk-style'); if (!st) { st = document.createElement('style'); st.id = 'mk-style'; r.appendChild(st); } st.textContent = ${JSON.stringify(BASE + style)};
  const u = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('common.js'));
  return import(u).then(({ ic, esc }) => {
    let d = r.getElementById('mk-del'); if (!d) { d = document.createElement('dialog'); d.id = 'mk-del'; d.className = 'ag-dlg mk-del'; r.appendChild(d); }
    d.innerHTML = '<div class="mk-body"><div class="mk-head"><span class="mk-ic">' + ic('trash', 24) + '</span><h3>' + esc(${JSON.stringify(c.title)}) + '</h3></div>'
      + '<div class="mk-text"><span class="mk-name">"' + esc(${JSON.stringify(c.name)}) + '"</span> ' + esc(${JSON.stringify(c.text)}) + '</div>'
      + '<div class="mk-btns"><button class="ag-btn">Abbrechen</button><button class="ag-btn danger">' + ic('trash', 18) + esc(${JSON.stringify(c.ok)}) + '</button></div></div>';
    if (!d.open) d.showModal();
    d.querySelector('.ag-btn').blur();
    return 1;
  });`;

for (const [variant, style] of Object.entries({ a: A, b: B, c: C })) {
  for (const mobile of [true, false]) {
    for (const [key, c] of Object.entries(CASES)) {
      if (key === "backup" && variant !== "b") continue;
      const s = await open(browser, { mobile, theme: "dark", tab: c.tab, size: mobile ? null : { width: 1280, height: 800 } });
      await s.tap(`[data-sub="${c.sub}"]`);
      await s.page.waitForTimeout(900);
      if (key === "action") await s.ev("r.querySelector('.ag-wf-step')?.scrollIntoView({ block: 'center' }); return 1");
      await s.ev(SHOW(style, c));
      await s.page.waitForTimeout(300);
      const file = `${variant}-${key}-${mobile ? "handy" : "computer"}.png`;
      await s.page.screenshot({ path: join(out, file) });
      console.log(file);
      await s.ctx.close();
    }
  }
}
await browser.close();
server.close?.();
process.exit(0);
