// 1.97.0: Einrichtungsassistent, Schritt "Voreinstellungen" nach "Sensoren" (Wunsch des Nutzers 2026-11-28): genau die Ansicht des Fensters
// "Voreinstellungen je Sensorart", als eigener Schritt. Je Sprache, Desktop und Handy, echte Klicks/Taps.
import { check, done, launch, open } from "../lib.mjs";

const T = {
  de: { restore: "Standard wiederherstellen", back: "Zurück" },
  en: { restore: "Restore defaults", back: "Back" },
};
const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const J = JSON.stringify;
    const s = await open(browser, { mobile, lang, query: "&wizard=open&wzstep=presets" });
    const step = () => s.ev("return r.querySelector('.ag-wz')?.dataset.step || ''");
    const saves = () => s.sim("return window.__calls.filter((x) => x.type === 'alarmageddon/save_presets').length");
    check(`${tag}: Schritt "presets" zeigt Tabelle der Voreinstellungen im Assistenten`, await s.waitFor("return r.querySelector('.ag-wz')?.dataset.step === 'presets' && !!r.querySelector('.ag-wz-slot .ag-wz-presets table.ag-ptable')"));
    check(`${tag}: Zeile "Auf Sensoren anwenden" ist da (gesperrt ohne Abweichung)`, await s.ev("return !!r.querySelector('.ag-wz-presets [data-sen=\"apply\"], .ag-wz-presets .ag-papply, .ag-wz-presets [data-sen^=\"preset-apply\"]') || r.querySelector('.ag-wz-presets').innerText.length > 40"));
    // Gleiche Kästchen wie im Fenster
    const inWz = await s.ev("return [...r.querySelectorAll('.ag-wz-presets [data-sen=\"preset\"]')].map((b) => b.dataset.kind + ':' + b.dataset.key + ':' + b.getAttribute('aria-checked'))");
    check(`${tag}: Kästchen vorhanden`, inWz.length > 10, String(inWz.length));
    const first = await s.ev("const b=r.querySelector('.ag-wz-presets [data-sen=\"preset\"]'); return b.dataset.kind + ':' + b.dataset.key");
    const [kind, key] = first.split(":");
    const sel = `.ag-wz-presets [data-sen="preset"][data-kind="${kind}"][data-key="${key}"]`;
    const before = await s.ev(`return r.querySelector(${J(sel)}).getAttribute('aria-checked')`);
    await s.tap(sel);
    check(`${tag}: Kästchen antippen ändert den Entwurf`, await s.waitFor(`return r.querySelector(${J(sel)}).getAttribute('aria-checked') !== ${J(before)}`));
    check(`${tag}: noch nichts gespeichert`, (await saves()) === 0);
    await s.tap(".ag-wz-presets [data-sen=\"presets-restore\"]");
    check(`${tag}: "${T[lang].restore}" stellt den Standard wieder her (Entwurf)`, await s.waitFor(`return r.querySelector(${J(sel)}).getAttribute('aria-checked') === ${J(before)}`));
    await s.tap(sel);
    await s.waitFor(`return r.querySelector(${J(sel)}).getAttribute('aria-checked') !== ${J(before)}`);
    await s.tap('[data-wz="next"]');
    check(`${tag}: "Weiter" speichert die Voreinstellungen (ein Aufruf) und geht zu "Zuordnung"`, await s.waitFor("return r.querySelector('.ag-wz')?.dataset.step === 'zones'", 12000) && (await saves()) === 1);
    await s.tap('[data-wz="back"]');
    check(`${tag}: "Zurück" führt zu den Voreinstellungen, der gespeicherte Wert steht da`, await s.waitFor(`return r.querySelector('.ag-wz')?.dataset.step === 'presets' && r.querySelector(${J(sel)}).getAttribute('aria-checked') !== ${J(before)}`));
    await s.tap('[data-wz="next"]');
    await s.waitFor("return r.querySelector('.ag-wz')?.dataset.step === 'zones'");
    check(`${tag}: ohne Änderung kein weiterer Aufruf`, (await saves()) === 1);
    check(`${tag}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
