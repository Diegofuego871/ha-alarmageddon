// 1.73.0: Alle kleinen Fenster mit einem Namensfeld sehen gleich aus wie "Code hinzufügen" (Wunsch des Nutzers 2026-11-21: "es soll überall gleich aussehen"):
// Backup erstellen, Anlage hinzufügen, umbenennen und löschen tragen den Feldtitel als Kapitel (fetter Titel mit Strich davor) statt einer kleinen grauen
// Beschriftung. Je Sprache, Desktop und Handy.
import { check, done, launch, open } from "../lib.mjs";

const DIALOGS = [
  { name: "Backup erstellen", open: "r.host.systemUi.openCreateBackup(); return 1", id: "ag-codes", title: { de: "Name", en: "Name" } },
  { name: "Anlage hinzufügen", open: "r.host._openAdd(); return 1", id: "ag-add", tile: true, title: { de: "Name", en: "Name" } },
  { name: "Anlage umbenennen", open: "r.host._openRename(); return 1", id: "ag-rename", tile: true, title: { de: "Name", en: "Name" } },
  { name: "Anlage löschen", open: "r.host._openDelete(); return 1", id: "ag-delete", title: { de: "Bestätigung", en: "Confirmation" } },
  // "Code hinzufügen" selbst (das Vorbild, erstes Feld der Benutzer); von 1.89.0 bis 1.89.x stand hier das Fenster des Hauptcodes, den es seit 1.90.0 nicht mehr gibt
  { name: "Code hinzufügen", open: "r.host.systemUi.openCodeForm(); return 1", id: "ag-codes", title: { de: "Benutzer in Home Assistant", en: "Home Assistant user" } },
];

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const s = await open(browser, { mobile, lang, theme: "dark", tab: "config", prefs: { sub: "system" } });
    await s.waitFor("return !!r.querySelector('[data-sys=\"bk-open\"], .ag-sys')", 15000);
    await s.sim(`window.__setState("alarm_control_panel.haus", "disarmed", { arm_mode: null, changed_by: null, deadline: null }); return 1`); // das Löschen gibt es nur bei deaktivierter Anlage
    for (const d of DIALOGS) {
      await s.ev(d.open);
      const ok = await s.waitFor(`const d=r.getElementById('${d.id}'); return d && d.open && d.querySelector('.ag-chap > h3.ag-chap-t')`, 8000);
      const info = await s.ev(`const d=r.getElementById('${d.id}'); const h=d.querySelector('.ag-chap > h3.ag-chap-t'); const c=h && getComputedStyle(h); return { title: h?.textContent, weight: c ? parseInt(c.fontWeight) : 0, size: c ? parseFloat(c.fontSize) : 0, bar: h ? getComputedStyle(h, '::before').width : '', small: !!d.querySelector('label.ag-t2.ag-small'), input: d.querySelector('.ag-chap input.ag-input')?.getBoundingClientRect().width || 0 }`);
      check(`${tag}: ${d.name}: Feldtitel "${d.title[lang]}" als Kapitel (fett, Strich davor), keine kleine Beschriftung, Feld in voller Breite`,
        ok && info.title === d.title[lang] && info.weight >= 600 && info.bar === "4px" && !info.small && info.input > 150, JSON.stringify(info));
      // Der Titel trägt die Symbolkachel und die Schrift der übrigen Fenster (h3.ag-ttl wie bei "Akzentfarbe"), nicht schlichten Text (Meldung des Nutzers 2026-11-28)
      if (d.tile) {
        const t = await s.ev(`const d=r.getElementById('${d.id}'); const h=d.querySelector('h3.ag-ttl'); const av=h?.querySelector('.ag-ttl-av'); return { svg: !!av?.querySelector('svg'), tile: av ? Math.round(av.getBoundingClientRect().width) : 0, hasPlain: !!d.querySelector(':scope > form > h3:not(.ag-ttl), :scope > .ag-dlg-body > h3:not(.ag-ttl)') }`);
        check(`${tag}: ${d.name}: Titel mit Symbolkachel (h3.ag-ttl), kein schlichter Titel`, t.svg && t.tile >= 34 && !t.hasPlain, JSON.stringify(t));
      }
      await s.ev(`r.getElementById('${d.id}').close(); return 1`);
    }
    // Rückfragen und kleine Fenster: Titel mit Symbolkachel (1.99.0, Meldung des Nutzers 2026-11-29), nicht schlichter Text
    const TILES = [
      { name: "Rückfrage (_confirm)", id: "ag-confirm", open: "r.host._confirm('Titel', 'Text', 'OK'); return 1", cls: "ag-tint-exit" },
      { name: "Zweite Warnung (_confirm, rot)", id: "ag-confirm", open: "r.host._confirm('Titel', 'Text', 'OK', true, 'restore'); return 1", cls: "ag-oav-danger" },
      { name: "Änderungen verwerfen", id: "ag-discard", open: "r.host._dirty = () => true; r.host._guard(() => 1); return 1", cls: "ag-tint-exit" },
      { name: "Backup löschen", id: "ag-codes", open: "r.host.systemUi.backups = [{ id: 'b1', name: 'Test', created: new Date().toISOString() }]; r.host.systemUi.openDeleteBackup('b1'); return 1", cls: "ag-oav-danger" },
      { name: "Code entfernen", id: "ag-codes", open: "r.host.systemUi.system = r.host.systemUi.system || {}; r.host.systemUi.system.codes = [{ id: 'c1', name: 'Test' }]; r.host.systemUi.openRemoveCode('c1'); return 1", cls: "ag-oav-danger" },
      { name: "Code eingeben", id: "ag-code", open: "r.host._openCode(r.host._system(), 'off'); return 1", cls: "ag-tint-codes" },
    ];
    for (const d of TILES) {
      await s.ev(d.open);
      const t = await s.ev(`const d=r.getElementById('${d.id}'); const h=d.querySelector('h3.ag-ttl'); const av=h?.querySelector('.ag-ttl-av'); return { open: d.open, svg: !!av?.querySelector('svg'), tile: av ? Math.round(av.getBoundingClientRect().width) : 0, cls: !!av?.classList.contains('${d.cls}'), plain: !!d.querySelector('h3:not(.ag-ttl)') }`);
      check(`${tag}: ${d.name}: Titel mit Symbolkachel (h3.ag-ttl, Klasse ${d.cls}), kein schlichter Titel`, t.open && t.svg && t.tile >= 34 && t.cls && !t.plain, JSON.stringify(t));
      await s.ev(`const d=r.getElementById('${d.id}'); d.close(); return 1`);
    }
    check(`${tag}: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
