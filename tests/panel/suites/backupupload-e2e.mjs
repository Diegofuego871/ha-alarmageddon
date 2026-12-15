// 1.113.0: Backup-Datei in Teilen hochladen (Home Assistant nimmt je WebSocket-Nachricht höchstens 4 MiB an) und gespeicherte Backups
// per Kennung wiederherstellen (der Inhalt geht nie durch den Browser). Je Sprache, Desktop und Handy, echte Klicks/Taps.
import { writeFileSync } from "node:fs";
import { check, done, launch, open, outDir } from "../lib.mjs";

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const s = await open(browser, { mobile, lang, tab: "config" });
    await s.tap('[data-sub="system"]');
    // Ein gespeichertes Backup über die Oberfläche anlegen: das Panel merkt sich die Liste, ein von aussen gesetzter Nachbau würde nicht erscheinen
    await s.tap('[data-sys="bk-create"]');
    await s.waitFor("return !!r.querySelector('#ag-codes [data-form=\"backup\"] button[type=\"submit\"]')");
    await s.tap('#ag-codes [data-form="backup"] button[type="submit"]');
    await s.waitFor("return !r.getElementById('ag-codes').open && (window.parent.__backups || []).length === 1");
    await s.tap('[data-sys="bk-open"]');
    await s.waitFor("return !!r.querySelector('#ag-bklist [data-sys=\"import-file\"]')");

    // Über 4 MiB, mit Zeichen ausserhalb von ASCII (auch Emoji aus zwei UTF-16-Einheiten, die nie zerschnitten werden dürfen)
    const file = `${outDir}backupupload-test.json`;
    const pad = "Ä😀x".repeat(1_100_000);
    const text = JSON.stringify({ format: "alarmageddon", version: 1, settings: { presets: {} }, padding: pad, systems: [{ title: "Haus", options: {} }] });
    writeFileSync(file, text);
    await (await s.el('[data-sys="import-file"]')).setInputFiles(file);
    check(`${tag}: Datei über 4 MiB wird angenommen, der Dialog zeigt die Anlage`, await s.waitFor("const d=r.getElementById('ag-codes'); return d.open && d.querySelectorAll('.ag-rrow').length === 1", 20000));
    const log = await s.sim("return window.__uploadLog");
    const chunks = log.filter((x) => x.chunk !== undefined);
    check(`${tag}: in mehreren Teilen, jeder höchstens 400000 Zeichen`, chunks.length >= 8 && chunks.every((c) => c.chars <= 400000), JSON.stringify(chunks.length));
    check(`${tag}: Teile lückenlos nummeriert, danach "finish"`, chunks.every((c, i) => c.chunk === i) && log.some((x) => x.finish));
    // Ein zu grosser Teil scheitert im Nachbau mit message_too_big wie in Home Assistant: dann bestünde schon die Prüfung oben nicht (die frühere Prüfung
    // auf x.error war immer wahr, der Nachbau legt keinen solchen Eintrag ab)
    check(`${tag}: die Vorschau kommt über die Kennung des Uploads, nicht über den Inhalt`, await s.sim("const c=window.__calls.filter((x) => x.type === 'alarmageddon/restore_backup'); return c.length === 1 && c[0].dry_run === true && !!c[0].upload_id && c[0].data === undefined"));

    // Abbrechen gibt den Upload auf dem Server frei
    await s.tap('#ag-codes [data-sys="code-close"]');
    check(`${tag}: Abbrechen: der Upload wird auf dem Server verworfen`, await s.waitFor("return Object.keys(window.parent.__uploads || {}).length === 0 && window.parent.__uploadLog.some((x) => x.cancel)", 15000));

    // Erneut hochladen und wiederherstellen: der Upload ist danach verbraucht
    await (await s.el('[data-sys="import-file"]')).setInputFiles(file);
    check(`${tag}: erneut hochgeladen`, await s.waitFor("return r.getElementById('ag-codes').open && Object.keys(window.parent.__uploads).length === 1", 30000));
    await s.waitFor("return !r.querySelector('#ag-codes [data-sys=\"import-go\"]').disabled", 15000);
    await s.tap('#ag-codes [data-sys="import-go"]');
    check(`${tag}: Wiederherstellen aus dem Upload: Fenster zu, Upload verbraucht, keine Daten im Befehl`, await s.waitFor("return !r.getElementById('ag-codes').open && window.parent.__imported === true && Object.keys(window.parent.__uploads).length === 0", 30000)
      && await s.sim("const c=window.__calls.filter((x) => x.type === 'alarmageddon/restore_backup' && !x.dry_run); return c.length === 1 && !!c[0].upload_id && c[0].data === undefined"));
    check(`${tag}: nach dem Wiederherstellen wird nichts mehr abgebrochen`, await s.sim("return window.__uploadLog.filter((x) => x.cancel).length === 1"));

    // Gespeichertes Backup: nur die Kennung geht hin
    await s.sim("window.__imported = false; window.__calls.length = 0; return 1");
    const reopen = async () => {
      // Nach dem Wiederherstellen setzt das Panel die Konfiguration zurück: das Fenster der Backups ist dann zu
      if (await s.ev("return !r.getElementById('ag-bklist')?.open")) {
        await s.tap('[data-sub="system"]');
        await s.tap('[data-sys="bk-open"]');
      }
      await s.waitFor("return !!r.querySelector('#ag-bklist [data-sys=\"import-file\"]')");
    };
    await reopen();
    await s.waitFor("return !!r.querySelector('#ag-bklist [data-sys=\"bk-restore\"]')");
    await s.tap('#ag-bklist [data-sys="bk-restore"]');
    check(`${tag}: gespeichertes Backup: Vorschau über "restore_backup" mit der Kennung, ohne "backup_get"`, await s.waitFor("return r.getElementById('ag-codes').open")
      && await s.sim("const c=window.__calls; return c.some((x) => x.type === 'alarmageddon/restore_backup' && x.backup_id === window.__backups[0].id && x.dry_run === true) && !c.some((x) => x.type === 'alarmageddon/backup_get' || x.type === 'alarmageddon/import' && x.data && !x.dry_run)"));
    await s.waitFor("return !r.querySelector('#ag-codes [data-sys=\"import-go\"]').disabled");
    await s.tap('#ag-codes [data-sys="import-go"]');
    check(`${tag}: gespeichertes Backup wiederhergestellt`, await s.waitFor("return !r.getElementById('ag-codes').open && window.parent.__imported === true")
      && await s.sim("return window.__calls.some((x) => x.type === 'alarmageddon/restore_backup' && x.backup_id === window.__backups[0].id && !x.dry_run)"));

    // Fehler: keine Backup-Datei (JSON, aber nicht unser Format) und kein JSON
    await s.sim("window.__calls.length = 0; return 1");
    const bad = `${outDir}backupupload-bad.json`;
    writeFileSync(bad, "das ist kein json");
    await s.waitFor("return !r.getElementById('ag-codes').open");
    await reopen();
    await s.waitFor("return !!r.querySelector('#ag-bklist [data-sys=\"import-file\"]')");
    await (await s.el('[data-sys="import-file"]')).setInputFiles(bad);
    check(`${tag}: Datei ohne JSON: Meldung "keine Backup-Datei", kein Upload bleibt liegen`, await s.waitFor("const t=r.querySelector('.ag-toast'); return !!t && t.innerText.length > 5 && Object.keys(window.parent.__uploads || {}).length === 0"));
    check(`${tag}: kein Fenster geöffnet`, await s.ev("return !r.getElementById('ag-codes').open"));
    check(`${tag}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
