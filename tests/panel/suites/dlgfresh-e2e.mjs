// 2.12.1 (Meldung des Nutzers 2026-12-12): Ein Fenster, das mit demselben HTML wieder geöffnet wird, zeigt immer den Stand des Entwurfs, nie einen
// Wert, der beim vorigen Öffnen getippt wurde. Fall des Nutzers: Deaktivierungston in "Abwesend" auf 6 s geändert, dann dieselbe Aktion in
// "Anwesend" (4 s) geöffnet: das Feld zeigte 6 s, weil _setHtml das unveränderte HTML nicht neu schrieb.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const s = await open(browser, { mobile, lang, tab: "config" });
    await s.tap('[data-sub="actions"]');
    await s.waitFor("return !!r.querySelector('.ag-wf-main')");
    await s.page.waitForTimeout(500);
    await s.ev("const a=r.host.actions; const d=a.ensureDraft(); d.perMode=true; const st=() => [{ type: 'dechime', players: ['media_player.sonos_kueche'], sound: 'off_fall', duration: 4, volume: 0.4, restore: true }]; d.disarmed={ ...(d.disarmed || {}), home: st(), away: st() }; a.trigger='away'; a.render(); return 1");
    await s.page.waitForTimeout(300);
    // Filter "Phase" auf "Anlage deaktiviert" wie beim Nutzer
    const idx = await s.ev("return [...r.querySelectorAll('.ag-foot select[data-wf=\"phase\"] option')].findIndex((o) => o.value === 'disarmed')");
    if (idx > 0) await (await s.el('.ag-foot select[data-wf="phase"]')).selectOption({ index: idx });
    const field = () => s.ev("return r.querySelector('#ag-step input[data-key=\"playSeconds\"]').value");
    const openEdit = async () => {
      await s.ev("r.querySelector('.ag-wf-disarmed [data-wf=\"edit\"]').scrollIntoView({ block: 'center' }); return 1");
      await s.tap('.ag-wf-disarmed [data-wf="edit"]');
      await s.waitFor("return r.getElementById('ag-step').open");
    };
    const tab = async (t) => {
      await s.ev(`r.querySelector('[data-trigger="${t}"]').scrollIntoView({ block: 'center' }); return 1`);
      await s.tap(`[data-trigger="${t}"]`);
      await s.page.waitForTimeout(300);
    };

    // Abwesend: 6 s tippen und übernehmen
    await openEdit();
    await (await s.el('#ag-step input[data-key="playSeconds"]')).fill("6");
    await s.tap('#ag-step [data-wf="apply"]');
    await s.waitFor("return !r.getElementById('ag-step').open");
    const away = await s.ev("return r.host.actions.draft.disarmed.away[0].duration");
    check(`${tag}: in "Abwesend" übernommen: 6 s`, away === 6, String(away));

    // Anwesend: Karte und Fenster zeigen 4 s
    await tab("home");
    const card = await s.ev("return r.querySelector('.ag-wf-disarmed .ag-wf-step .ag-small')?.textContent || ''");
    await openEdit();
    const f1 = await field();
    check(`${tag}: "Anwesend" geöffnet: Karte und Feld zeigen 4 s (nie den Wert aus "Abwesend")`, /4\s?s/.test(card) && f1 === "4", `${card} | ${f1}`);
    await s.tap('#ag-step [data-wf="apply"]');
    await s.waitFor("return !r.getElementById('ag-step').open");
    const both = await s.ev("const d=r.host.actions.draft.disarmed; return [d.home[0].duration, d.away[0].duration]");
    check(`${tag}: "Übernehmen" in "Anwesend" ändert nur "Anwesend" (4 s), "Abwesend" bleibt 6 s`, both[0] === 4 && both[1] === 6, JSON.stringify(both));

    // Abbrechen: getippter Wert ist beim nächsten Öffnen weg
    await openEdit();
    await (await s.el('#ag-step input[data-key="playSeconds"]')).fill("9");
    await s.tap('#ag-step [data-wf="close"]');
    if (await s.waitFor("return r.getElementById('ag-confirm')?.open", 1500)) await s.tap('#ag-confirm [data-c="yes"]');
    await s.waitFor("return !r.getElementById('ag-step').open");
    await openEdit();
    const f2 = await field();
    check(`${tag}: nach "Abbrechen" zeigt das Fenster wieder 4 s, nicht den verworfenen Wert`, f2 === "4", f2);
    await s.tap('#ag-step [data-wf="close"]');

    // Zurück nach Abwesend: 6 s
    await s.waitFor("return !r.getElementById('ag-step').open");
    await tab("away");
    await openEdit();
    const f3 = await field();
    check(`${tag}: wieder "Abwesend": das Feld zeigt 6 s`, f3 === "6", f3);
    await s.tap('#ag-step [data-wf="close"]');
    check(`${tag}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
