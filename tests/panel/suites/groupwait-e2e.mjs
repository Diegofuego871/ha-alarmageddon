// 1.141.1 (Befund des Nutzers 2026-12-04: Sirene mit "Ausschalten nach 2 min" in einer Gruppe "bis deaktiviert" mit einer Runde von 30 s heulte ohne
// Pause). Zwei Teile: (1) "Gerät schalten" mit "Nach einer Zeit rückgängig machen" wählt in einer Reiterleiste mit Kapsel, worauf der Ablauf wartet
// (Gleichzeitig, Bis eingeschaltet, Bis ausgeschaltet = wait_undo); ohne Rückgängig zwei Reiter (seit 1.143.0, vorher ein Schalter). (2) In einer Aktions-Gruppe trägt jede Aktion,
// die nebenher länger läuft als die kürzeste Runde, einen orangen Hinweis mit dem Knopf "Auf das Ende warten".
import { check, done, launch, open } from "../lib.mjs";

const T = {
  de: {
    seg: ["Gleichzeitig", "Bis eingeschaltet", "Bis ausgeschaltet"], segOff: ["Gleichzeitig", "Bis ausgeschaltet", "Bis eingeschaltet"], segCover: ["Gleichzeitig", "Bis geöffnet", "Bis geschlossen"],
    hintSide: "Gleichzeitig: der nächste Schritt startet sofort, das Ausschalten nach 2 min folgt von selbst.",
    hintDone: "Bis eingeschaltet: der nächste Schritt startet nach dem Einschalten (spätestens nach 10 Sekunden). Auf das Ausschalten nach 2 min wartet der Ablauf nicht.",
    hintUndo: "Bis ausgeschaltet: der nächste Schritt startet erst nach dem Ausschalten (2 min).",
    hintUndo90: "Bis ausgeschaltet: der nächste Schritt startet erst nach dem Ausschalten (1 min 30 s).",
    pillUndo: "Wartet, bis ausgeschaltet (2 min)", pillDone: "Wartet, bis eingeschaltet",
    hintSidePlain: "Gleichzeitig: der nächste Schritt startet sofort, dieser läuft weiter.",
    pillCover: "Wartet, bis geschlossen (1 min)", pillToggle: "Wartet, bis zurückgeschaltet (1 min)", pillToggleDone: "Wartet, bis ausgeführt",
    devLoop: "Die Runde ist kürzer als 2 min: jede Runde schiebt das Ausschalten hinaus, das Gerät bleibt an, bis die Gruppe endet.",
    devCount: "Die Runde ist kürzer als 2 min: jede Runde schiebt das Ausschalten hinaus, das Gerät bleibt an bis 2 min nach der letzten Runde.",
    toneLoop: "Der Ton läuft länger als eine Runde: er wiederholt sich lückenlos, nie zweimal gleichzeitig.",
    fast: "In dieser Gruppe wartet nichts: sie wiederholt ihre Aktionen jede Sekunde.",
    fastMsg: "In dieser Gruppe wartet nichts: sie wiederholt ihre Aktionen jede Sekunde, auch die Meldung geht jede Sekunde hinaus.",
    short: "Eine Runde dauert länger (30 s) als die eingestellte Dauer (20 s): die Gruppe läuft einmal ganz durch.",
    addWait: "Warten hinzufügen", move: "Gewartet wird, bis das Gerät den Befehl angenommen hat, nicht bis es am Ziel ist",
    toneCount: "Die nächste Runde wartet, bis der Ton fertig ist (jede Runde dauert dadurch mindestens 2 min).",
    endless: "Spielt einmal bis zum Deaktivieren.", fix: "Auf das Ende warten", undo: "Rückgängig", saved: "Gespeichert",
  },
  en: {
    seg: ["In parallel", "Until switched on", "Until switched off"], segOff: ["In parallel", "Until switched off", "Until switched on"], segCover: ["In parallel", "Until opened", "Until closed"],
    hintSide: "In parallel: the next step starts right away; switching off after 2 min follows by itself.",
    hintDone: "Until switched on: the next step starts after switching on (10 seconds at the latest). The flow does not wait for switching off after 2 min.",
    hintUndo: "Until switched off: the next step starts only after switching off (2 min).",
    hintUndo90: "Until switched off: the next step starts only after switching off (1 min 30 s).",
    pillUndo: "Waits until switched off (2 min)", pillDone: "Waits until switched on",
    hintSidePlain: "In parallel: the next step starts right away, this one keeps running.",
    pillCover: "Waits until closed (1 min)", pillToggle: "Waits until switched back (1 min)", pillToggleDone: "Waits until done",
    devLoop: "The round is shorter than 2 min: every round postpones switching off, the device stays on until the group ends.",
    devCount: "The round is shorter than 2 min: every round postpones switching off, the device stays on until 2 min after the last round.",
    toneLoop: "The sound runs longer than a round: it repeats back to back, never twice at once.",
    fast: "Nothing in this group waits: it repeats its actions every second.",
    fastMsg: "Nothing in this group waits: it repeats its actions every second, and the notification goes out every second too.",
    short: "A round takes longer (30 s) than the set duration (20 s): the group runs through once in full.",
    addWait: "Add a wait", move: "The flow waits until the device has accepted the command, not until it has reached its end position",
    toneCount: "The next round waits until the sound has finished (each round thus takes at least 2 min).",
    endless: "Plays once until disarmed.", fix: "Wait for the end", undo: "Undo", saved: "Saved",
  },
};
const J = JSON.stringify;
const SIREN = { type: "action", action: "siren.turn_on", target: ["siren.flur"], data: {}, restore: true, wait: false };
const SOUND = { type: "sound", players: ["media_player.sonos_wohnzimmer"], sound: "siren", volume: 0.7, duration: 120, restore: true, wait: false };
const WAIT30 = { type: "wait", seconds: 30 };
const group = (mode, steps, extra = {}) => ({ type: "group", name: "Sirene", mode, count: 3, seconds: 60, wait: false, steps, ...extra });
// Das Beispiel des Nutzers: Alarmton 2 min nebenher, Sirene ein mit "Ausschalten nach 2 min" und "wait", Warten 30 s
const EXAMPLE = [SOUND, { ...SIREN, undo_after: 120, wait: true }, WAIT30];

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const t = T[lang];
    const s = await open(browser, { mobile, lang, tab: "config" });
    await s.page.waitForTimeout(500);
    await s.tap('[data-sub="actions"]');
    await s.waitFor("return !!r.querySelector('.ag-wf-main')");
    const draft = (zone = "main") => s.ev(`return JSON.parse(JSON.stringify(r.host.actions.steps(${J(zone)})))`);
    const setSteps = async (steps, zone = "main") => {
      await s.ev(`const a=r.host.actions; a.ensureDraft(); a._setSteps(arg, ${J(zone)}); a.saveState=null; a.render(); return 1`, steps);
      await s.page.waitForTimeout(150);
    };
    const segTexts = () => s.ev("return [...r.querySelectorAll('#ag-step [data-seg=\"waitmode\"] > button')].map((b) => b.textContent.trim())");
    const segOn = () => s.ev("return r.querySelector('#ag-step [data-seg=\"waitmode\"] > button.on')?.dataset.value || ''");
    const hint = () => s.ev("return r.querySelector('#ag-step [data-wf-hint]')?.textContent.trim() || ''");
    const pill = (sel) => s.ev(`return r.querySelector(${J(sel)})?.querySelector('.ag-waitpill')?.textContent.trim() || ''`);
    const editCard = async (sel) => {
      await s.tap(`${sel} [data-wf="edit"]`);
      await s.waitFor("return r.getElementById('ag-step').open");
      await s.page.waitForTimeout(250);
    };
    const apply = async () => {
      await s.tap('#ag-step [data-wf="apply"]');
      await s.waitFor("return !r.getElementById('ag-step').open");
      await s.page.waitForTimeout(150);
    };
    // Lage der Kapsel gegenüber dem gewählten Knopf (nach dem Gleiten)
    const pillFits = async () => {
      await s.page.waitForTimeout(650);
      return s.ev(`const bar=r.querySelector('#ag-step [data-seg="waitmode"]'); const p=bar?.querySelector(':scope > .ag-pill'); const on=bar?.querySelector(':scope > button.on');
        if (!p || !on) return false; const a=p.getBoundingClientRect(), b=on.getBoundingClientRect(); return Math.abs(a.left-b.left) < 2 && Math.abs(a.width-b.width) < 2 && Math.abs(a.top-b.top) < 2`);
    };
    const card0 = '.ag-wf-main > .ag-wf-step[data-index="0"]';

    // ----- Teil 1: Reiterleiste nur mit Rückgängig -----
    await setSteps([{ ...SIREN }]);
    await editCard(card0);
    check(`${tag}: ohne Rückgängig: Reiterleiste mit zwei Knöpfen (${t.seg.slice(0, 2).join(", ")}), kein Schalter "Warten" mehr (1.143.0)`, J(await segTexts()) === J(t.seg.slice(0, 2)) && (await segOn()) === "side" && (await hint()) === t.hintSidePlain && await s.ev("return !r.querySelector('#ag-step [data-wf=\"waitend\"]')"), `${J(await segTexts())} | ${await hint()}`);
    await s.tap('#ag-step [data-wf="undo"]');
    await s.tap('#ag-step [data-wf="undosecs"][data-value="120"]');
    await s.waitFor("return !!r.querySelector('#ag-step [data-seg=\"waitmode\"]')");
    check(`${tag}: mit Rückgängig: Reiterleiste mit drei Knöpfen (${t.seg.join(", ")}), der Schalter ist weg`, J(await segTexts()) === J(t.seg) && await s.ev("return !r.querySelector('#ag-step [data-wf=\"waitend\"]') && r.querySelector('#ag-step [data-seg=\"waitmode\"]').classList.contains('ag-seg')"), J(await segTexts()));
    check(`${tag}: "${t.seg[0]}" gewählt (der Schritt lief nebenher), mit Kapsel und Erklärung`, (await segOn()) === "side" && await pillFits() && (await hint()) === t.hintSide, `${await segOn()} | ${await hint()}`);
    // Symbole (1.142.1): je Reiter eines, auf dem Handy über dem Text, am Computer daneben; kein Text ist abgeschnitten
    const segLook = (name) => s.ev(`return [...r.querySelectorAll('#ag-step [data-seg="${name}"] > button')].map((b) => { const i=b.querySelector('svg.ag-ic'), x=b.querySelector('span'); if (!i || !x) return null;
      const a=i.getBoundingClientRect(), c=x.getBoundingClientRect(); return { above: a.bottom <= c.top + 1, beside: a.right <= c.left + 1, fits: b.scrollWidth <= b.clientWidth + 1 && c.left >= b.getBoundingClientRect().left - 1 && c.right <= b.getBoundingClientRect().right + 1, mark: i.innerHTML.length }; })`);
    const segIcons = await segLook("waitmode");
    check(`${tag}: jeder Reiter trägt ein Symbol (${mobile ? "über" : "neben"} dem Text), drei verschiedene, nichts abgeschnitten`, segIcons.length === 3 && segIcons.every((x) => x && x.fits && (mobile ? x.above : x.beside)) && new Set(segIcons.map((x) => x.mark)).size === 3, J(segIcons));
    check(`${tag}: die Reiterleiste steht unter "Nach einer Zeit rückgängig machen"`, await s.ev("const d=r.getElementById('ag-step'); const u=d.querySelector('[data-wf=\"undo\"]'), w=d.querySelector('[data-seg=\"waitmode\"]'); return !!(u.compareDocumentPosition(w) & Node.DOCUMENT_POSITION_FOLLOWING)"));
    await s.tap('#ag-step [data-wf="waitmode"][data-value="done"]');
    check(`${tag}: "${t.seg[1]}": Kapsel gleitet dorthin, Erklärung nennt das Ausschalten, auf das nicht gewartet wird`, (await segOn()) === "done" && await pillFits() && (await hint()) === t.hintDone, await hint());
    await s.tap('#ag-step [data-wf="waitmode"][data-value="undo"]');
    check(`${tag}: "${t.seg[2]}": Erklärung "${t.hintUndo}"`, (await segOn()) === "undo" && await pillFits() && (await hint()) === t.hintUndo, await hint());
    // Die Zeit im Feld ändert die Erklärung sofort, ohne dass das Feld den Fokus verliert
    await s.ev("const i=r.querySelector('#ag-step [data-key=\"undoSeconds\"]'); i.focus(); i.value='90'; i.dispatchEvent(new Event('input',{bubbles:true})); return 1");
    check(`${tag}: neue Zeit im Feld: die Erklärung folgt, das Feld behält den Fokus`, (await hint()) === t.hintUndo90 && await s.ev("return r.activeElement?.dataset?.key === 'undoSeconds'"), await hint());
    await s.tap('#ag-step [data-wf="undosecs"][data-value="120"]');
    // Ausschalten statt Einschalten: die Wörter drehen sich um
    await s.tap('#ag-step [data-wf="action"][data-value="off"]');
    check(`${tag}: Aktion "Ausschalten": die Knöpfe heissen ${t.segOff.join(", ")}`, J(await segTexts()) === J(t.segOff), J(await segTexts()));
    await s.tap('#ag-step [data-wf="action"][data-value="on"]');
    await apply();
    let st = (await draft())[0];
    check(`${tag}: Übernehmen: wait und wait_undo an, undo_after 120`, st.wait === true && st.wait_undo === true && st.undo_after === 120, J(st));
    check(`${tag}: Pille "${t.pillUndo}"`, (await pill(card0)) === t.pillUndo, await pill(card0));

    // Rückgängig aus: wait_undo fällt weg, der Schalter kommt zurück und bleibt an
    await editCard(card0);
    check(`${tag}: das Fenster zeigt wieder "${t.seg[2]}"`, (await segOn()) === "undo");
    await s.tap('#ag-step [data-wf="undo"]');
    check(`${tag}: Rückgängig aus: zwei Reiter, "${t.seg[1]}" gewählt (das Warten bleibt an)`, await s.waitFor("const b=[...r.querySelectorAll('#ag-step [data-seg=\"waitmode\"] > button')]; return b.length === 2 && b.find((x) => x.classList.contains('on'))?.dataset.value === 'done'") && await s.ev("return r.host.actions.edit.form.waitUndo === false"));
    await apply();
    st = (await draft())[0];
    check(`${tag}: ohne Rückgängig: wait an, kein wait_undo, kein undo_after; Pille "${t.pillDone}"`, st.wait === true && !("wait_undo" in st) && !("undo_after" in st) && (await pill(card0)) === t.pillDone, J(st));
    await editCard(card0);
    await s.tap('#ag-step [data-wf="undo"]');
    check(`${tag}: Rückgängig wieder an: "${t.seg[1]}" gewählt (wait an, nie heimlich "${t.seg[2]}")`, await s.waitFor("return r.querySelector('#ag-step [data-seg=\"waitmode\"] > button.on')?.dataset.value === 'done'"));
    await apply();
    st = (await draft())[0];
    check(`${tag}: "${t.seg[1]}": wait an, wait_undo fehlt; Pille "${t.pillDone}"`, st.wait === true && !("wait_undo" in st) && st.undo_after === 60 && (await pill(card0)) === t.pillDone, J(st));

    // Wörter je Aktion: Abdeckung, Umschalten
    await setSteps([{ type: "action", action: "cover.open_cover", target: ["cover.rollladen_wohnzimmer"], data: {}, restore: false, undo_after: 60, wait: true, wait_undo: true },
      { type: "action", action: "switch.toggle", target: ["switch.steckdose_flur"], data: {}, restore: false, undo_after: 60, wait: true, wait_undo: true },
      { type: "action", action: "switch.toggle", target: ["switch.steckdose_flur"], data: {}, restore: false, undo_after: 60, wait: true }]);
    check(`${tag}: Pillen folgen der Aktion: "${t.pillCover}", "${t.pillToggle}", "${t.pillToggleDone}"`, (await pill(card0)) === t.pillCover && (await pill('.ag-wf-main > .ag-wf-step[data-index="1"]')) === t.pillToggle && (await pill('.ag-wf-main > .ag-wf-step[data-index="2"]')) === t.pillToggleDone,
      J([await pill(card0), await pill('.ag-wf-main > .ag-wf-step[data-index="1"]'), await pill('.ag-wf-main > .ag-wf-step[data-index="2"]')]));
    await editCard(card0);
    check(`${tag}: Abdeckung: ${t.segCover.join(", ")}`, J(await segTexts()) === J(t.segCover), J(await segTexts()));
    // 1.145.0: "Bis geöffnet" wartet auf die Annahme des Befehls, nicht auf das Ende der Bewegung; das sagt der Hinweis (nur dort, wo sich etwas bewegt)
    await s.tap('#ag-step [data-wf="waitmode"][data-value="done"]');
    check(`${tag}: Abdeckung, "${t.segCover[1]}": der Hinweis sagt, dass nur auf die Annahme des Befehls gewartet wird`, (await hint()).includes(t.move), await hint());
    await s.tap('#ag-step [data-wf="waitmode"][data-value="side"]');
    const sideHint = await hint();
    await s.tap('#ag-step [data-wf="waitmode"][data-value="undo"]'); // wieder wie beim Öffnen: das Fenster schliesst ohne Rückfrage
    check(`${tag}: Abdeckung, "${t.segCover[0]}" und "${t.segCover[2]}": ohne diesen Zusatz`, !sideHint.includes(t.move) && !(await hint()).includes(t.move), J([sideHint, await hint()]));
    await s.tap('#ag-step [data-wf="close"]');
    await s.waitFor("return !r.getElementById('ag-step').open");

    // Speichern schickt wait_undo nur, wenn an
    await setSteps([{ ...SIREN, undo_after: 120, wait: true, wait_undo: true }, { ...SIREN, target: ["switch.steckdose_flur"], action: "switch.turn_on", undo_after: 60, wait: true }, { ...SIREN, target: ["switch.steckdose_flur"], action: "switch.turn_on", undo_after: 30 },
      group("until_disarmed", [SOUND, { ...SIREN, undo_after: 120, wait: true, wait_undo: true }, WAIT30])]);
    await s.tap('[data-wf="save"]');
    check(`${tag}: gespeichert`, await s.waitFor(`return r.querySelector('.ag-foot').innerText.includes(${J(t.saved)})`, 8000));
    const saved = await s.sim("return window.__calls.filter((c) => c.type === 'alarmageddon/save_workflows').at(-1)");
    const away = saved?.workflows?.away || [];
    check(`${tag}: gesendet: "${t.seg[2]}" mit wait und wait_undo, "${t.seg[1]}" und "${t.seg[0]}" ohne wait_undo, in der Gruppe ebenso`,
      away[0]?.wait === true && away[0].wait_undo === true && away[1]?.wait === true && !("wait_undo" in away[1]) && away[2]?.wait === false && !("wait_undo" in away[2]) && away[3]?.steps?.[1]?.wait_undo === true && away[3].steps[1].wait === true, J(away));
    check(`${tag}: nach dem Neuladen keine offene Änderung`, await s.waitFor("return r.host.actions.flowDirty() === 0", 8000));
    // Der Nachbau prüft wie der Server (schemas.valid_step): wait_undo ist ja/nein und gehört nur zu "action"; ohne wait und undo_after bedeutet
    // es nichts und entfällt beim Speichern (auch in einer Gruppe). In der zweiten Anlage, damit der Entwurf hier unberührt bleibt
    const probe = await s.ev(`const h=r.host._hass; const one=(step) => h.callWS({ type: 'alarmageddon/save_workflows', entry_id: 'e_garage', workflows: { away: [step] } }).then(() => 'ok', (e) => e.code);
      return (async () => [await one(${J({ ...SOUND, wait: true, wait_undo: true })}), await one(${J({ ...SIREN, undo_after: 60, wait: true, wait_undo: "ja" })}), await one(${J({ ...SIREN, undo_after: 60, wait: true, wait_undo: true })})])()`);
    const kept = await s.sim("return window.__systems.find((x) => x.entry_id === 'e_garage').workflows.away[0]");
    const stripped = [];
    for (const step of [{ ...SIREN, undo_after: 60, wait_undo: true }, { ...SIREN, wait: true, wait_undo: true }, { ...SIREN, undo_after: 60, wait: true, wait_undo: false }, group("count", [{ ...SIREN, undo_after: 60, wait: false, wait_undo: true }])]) {
      const res = await s.ev(`return r.host._hass.callWS({ type: 'alarmageddon/save_workflows', entry_id: 'e_garage', workflows: { away: [arg] } }).then(() => 'ok', (e) => e.code)`, step);
      const st = await s.sim("return window.__systems.find((x) => x.entry_id === 'e_garage').workflows.away[0]");
      stripped.push(res === "ok" && !("wait_undo" in (st.type === "group" ? st.steps[0] : st)));
    }
    check(`${tag}: Nachbau: wait_undo an einem Ton und als Text abgelehnt, mit wait und undo_after gespeichert`, J(probe) === J(["invalid_format", "invalid_format", "ok"]) && kept?.wait_undo === true, J([probe, kept]));
    check(`${tag}: Nachbau: ohne wait, ohne undo_after, "false" und in einer Gruppe ohne wait fällt wait_undo weg`, stripped.every(Boolean), J(stripped));
    await s.ev("r.host.actions.reset(); r.host.actions.render(); return 1");
    await s.page.waitForTimeout(300);

    // ----- Teil 2: Hinweise in der Gruppe -----
    const note = (j) => s.ev(`const c=r.querySelector('.ag-wf-glist[data-zone="main:0"] > .ag-wf-step[data-index="${j}"]'); const n=c?.querySelector(':scope > .ag-wf-gnote'); return n ? { text: n.querySelector('.ag-wf-gnote-t').textContent.trim(), fix: !!n.querySelector('[data-wf="gfix"]') } : null`);
    const notes = () => s.ev("return r.querySelectorAll('.ag-wf-gnote').length");
    await setSteps([group("until_disarmed", EXAMPLE)]);
    let siren = await note(1);
    let sound = await note(0);
    check(`${tag}: Beispiel des Nutzers: an der Sirene "${t.devLoop}" mit Knopf "${t.fix}"`, siren?.text === t.devLoop && siren.fix, J(siren));
    check(`${tag}: am Alarmton (2 min nebenher, Runde 30 s): "${t.toneLoop}" mit Knopf`, sound?.text === t.toneLoop && sound.fix, J(sound));
    check(`${tag}: "Warten" trägt keinen Hinweis`, (await note(2)) === null);
    const look = await s.ev(`const n=r.querySelector('.ag-wf-gnote'); const st=getComputedStyle(n); const b=n.querySelector('[data-wf="gfix"]'); return { bg: st.backgroundColor, color: st.color, warn: getComputedStyle(r.host).getPropertyValue('--ag-warning').trim(), btn: b?.textContent.trim(), inCard: !!n.closest('.ag-wf-step:not(.ag-wf-group)'), w: n.getBoundingClientRect().width, cw: n.closest('.ag-wf-step').getBoundingClientRect().width }`);
    check(`${tag}: der Hinweis ist orange, steht in der Karte und ist breit (auf dem Handy über die ganze Karte)`, look.btn === t.fix && look.inCard && look.color !== "rgb(0, 0, 0)" && look.w > (mobile ? 0.8 : 0.5) * look.cw, J(look));
    if (mobile) check(`${tag}: Handy: der Hinweis steht vor den Knöpfen der Karte`, await s.ev("const c=r.querySelector('.ag-wf-glist[data-zone=\"main:0\"] > .ag-wf-step[data-index=\"1\"]'); return c.querySelector(':scope > .ag-wf-gnote').getBoundingClientRect().bottom <= c.querySelector(':scope > .ag-wf-btns').getBoundingClientRect().top + 1"));
    else check(`${tag}: Computer: der Hinweis beginnt in der Flucht des Textes`, await s.ev("const c=r.querySelector('.ag-wf-glist[data-zone=\"main:0\"] > .ag-wf-step[data-index=\"1\"]'); return Math.abs(c.querySelector(':scope > .ag-wf-gnote').getBoundingClientRect().left - c.querySelector('.ag-wf-text').getBoundingClientRect().left) < 3"));

    // Der Knopf stellt richtig: die Sirene wartet bis zum Ausschalten, ein Schritt im Entwurf mit "Rückgängig"
    await s.tap('.ag-wf-glist[data-zone="main:0"] > .ag-wf-step[data-index="1"] [data-wf="gfix"]');
    await s.page.waitForTimeout(250);
    let g = (await draft())[0];
    check(`${tag}: "${t.fix}" an der Sirene: wait und wait_undo an, undo_after bleibt`, g.steps[1].wait === true && g.steps[1].wait_undo === true && g.steps[1].undo_after === 120 && g.steps.length === 3, J(g.steps[1]));
    check(`${tag}: danach kein Hinweis mehr: die Runde dauert jetzt 2 min 30 s, auch der Alarmton passt hinein`, (await notes()) === 0, J([await note(0), await note(1)]));
    check(`${tag}: Pille an der Sirene "${t.pillUndo}"`, (await pill('.ag-wf-glist[data-zone="main:0"] > .ag-wf-step[data-index="1"]')) === t.pillUndo);
    check(`${tag}: die Meldung bietet "${t.undo}" an`, await s.waitFor(`return r.querySelector('.ag-toast .ag-toast-act')?.textContent === ${J(t.undo)}`, 3000));
    await s.tap(".ag-toast .ag-toast-act");
    await s.page.waitForTimeout(250);
    g = (await draft())[0];
    check(`${tag}: "${t.undo}" stellt den Stand davor wieder her, die Hinweise sind zurück`, !("wait_undo" in g.steps[1]) && g.steps[1].wait === true && (await notes()) === 2, J(g.steps[1]));

    // Anzahl Durchläufe: die nächste Runde wartet auf den Ton; die Sirene geht erst 2 min nach der letzten Runde aus
    await setSteps([group("count", EXAMPLE)]);
    siren = await note(1);
    sound = await note(0);
    check(`${tag}: Anzahl: an der Sirene "${t.devCount}"`, siren?.text === t.devCount && siren.fix, J(siren));
    check(`${tag}: Anzahl: am Alarmton "${t.toneCount}"`, sound?.text === t.toneCount && sound.fix, J(sound));
    await s.tap('.ag-wf-glist[data-zone="main:0"] > .ag-wf-step[data-index="0"] [data-wf="gfix"]');
    await s.page.waitForTimeout(250);
    g = (await draft())[0];
    check(`${tag}: "${t.fix}" am Ton: er wartet (wait an); die Runde dauert jetzt 2 min 30 s, kein Hinweis mehr`, g.steps[0].wait === true && !("wait_undo" in g.steps[0]) && (await notes()) === 0, J(g.steps[0]));

    // Ein Ton "bis zum Deaktivieren" spielt einmal: Hinweis ohne Knopf
    await setSteps([group("until_disarmed", [{ ...SOUND, duration: 0 }, WAIT30])]);
    sound = await note(0);
    check(`${tag}: Ton bis zum Deaktivieren: "${t.endless}" ohne Knopf`, sound?.text === t.endless && !sound.fix, J(sound));

    // Kein Hinweis, wenn alles in die Runde passt, nur eine Runde läuft oder die Dauer keine zweite Runde zulässt
    await setSteps([group("until_disarmed", [{ ...SIREN, undo_after: 20, wait: true }, { ...SOUND, duration: 25 }, WAIT30])]);
    check(`${tag}: alles passt in die Runde (20 s und 25 s bei 30 s): kein Hinweis`, (await notes()) === 0);
    await setSteps([group("count", EXAMPLE, { count: 1 })]);
    check(`${tag}: ein einziger Durchlauf: kein Hinweis`, (await notes()) === 0);
    await setSteps([group("duration", EXAMPLE, { seconds: 50 })]);
    check(`${tag}: Dauer 50 s bei einer Runde von 30 s (nur eine Runde): kein Hinweis`, (await notes()) === 0);
    await setSteps([group("duration", EXAMPLE, { seconds: 600 })]);
    check(`${tag}: Dauer 10 min: Hinweise wie bei "bis deaktiviert"`, (await note(1))?.text === t.devLoop && (await note(0))?.text === t.toneLoop);
    // Ausserhalb einer Gruppe nie ein Hinweis
    await setSteps(EXAMPLE);
    check(`${tag}: dieselben Aktionen ausserhalb einer Gruppe: kein Hinweis`, (await notes()) === 0);
    // Die Hinweise folgen jeder Änderung im Entwurf: Bearbeiten im Fenster und Übernehmen
    await setSteps([group("until_disarmed", EXAMPLE)]);
    await editCard('.ag-wf-glist[data-zone="main:0"] > .ag-wf-step[data-index="1"]');
    await s.tap('#ag-step [data-wf="waitmode"][data-value="undo"]');
    await apply();
    check(`${tag}: im Fenster "${t.seg[2]}" gewählt: die Hinweise verschwinden nach "Übernehmen"`, (await notes()) === 0 && (await draft("main:0"))[1].wait_undo === true);

    // ----- Teil 3 (1.145.0, Durchsicht des Ablaufs, Entscheide des Nutzers 2026-12-05): Hinweise an der Gruppe selbst -----
    const own = () => s.ev(`return [...r.querySelectorAll('.ag-wf-group > .ag-wf-gnote.ag-wf-gown')].map((n) => ({ key: n.dataset.gnote, text: n.querySelector('.ag-wf-gnote-t').textContent.trim(), fix: n.querySelector('[data-wf="gwait"]')?.textContent.trim() || '' }))`);
    await s.ev("r.host.actions.reset(); r.host.actions.render(); return 1");
    await setSteps([group("until_disarmed", [SIREN])]);
    let o = await own();
    check(`${tag}: Gruppe "bis deaktiviert", in der nichts wartet: "${t.fast}" mit Knopf "${t.addWait}"`, o.length === 1 && o[0].key === "fast" && o[0].text === t.fast && o[0].fix === t.addWait, J(o));
    const place = await s.ev(`const g=r.querySelector('.ag-wf-group'); const n=g.querySelector(':scope > .ag-wf-gown').getBoundingClientRect(), h=g.querySelector('.ag-wf-ghead').getBoundingClientRect(), l=g.querySelector('.ag-wf-glist').getBoundingClientRect(), b=g.getBoundingClientRect();
      return { below: n.top >= h.bottom, above: n.bottom <= l.top + 1, inside: n.left >= b.left && n.right <= b.right + 1, wide: n.width / b.width, warn: getComputedStyle(g.querySelector(':scope > .ag-wf-gown')).borderTopColor }`);
    check(`${tag}: der Hinweis steht in der Gruppe zwischen Kopfzeile und Liste, über die ganze Breite`, place.below && place.above && place.inside && place.wide > 0.8, J(place));
    await s.tap('.ag-wf-group > .ag-wf-gown [data-wf="gwait"]');
    await s.page.waitForTimeout(250);
    let gw = (await draft())[0];
    check(`${tag}: "${t.addWait}": ein Schritt "Warten 5 s" am Ende der Gruppe, der Hinweis ist weg`, gw.steps.length === 2 && gw.steps[1].type === "wait" && gw.steps[1].seconds === 5 && (await own()).length === 0, J(gw.steps));
    check(`${tag}: die Meldung bietet "${t.undo}" an, und es stellt den Stand davor wieder her`, await s.waitFor(`return r.querySelector('.ag-toast .ag-toast-act')?.textContent === ${J(t.undo)}`, 3000));
    await s.tap(".ag-toast .ag-toast-act");
    await s.page.waitForTimeout(250);
    gw = (await draft())[0];
    check(`${tag}: nach "${t.undo}" ist die Gruppe wie vorher, der Hinweis ist zurück`, gw.steps.length === 1 && (await own()).length === 1, J(gw.steps));
    await setSteps([group("count", [{ type: "notify" }, SIREN], { count: 3 })]);
    o = await own();
    check(`${tag}: mit einer Meldung darin: "${t.fastMsg}"`, o.length === 1 && o[0].text === t.fastMsg, J(o));
    await setSteps([group("count", [{ ...SIREN, wait: true }], { count: 3 })]);
    check(`${tag}: ein Gerät, das nur auf den Aufruf wartet, zählt nicht als Warten: der Hinweis steht da`, (await own())[0]?.key === "fast", J(await own()));
    await setSteps([group("count", [SIREN], { count: 1 })]);
    check(`${tag}: ein einziger Durchlauf wiederholt nichts: kein Hinweis`, (await own()).length === 0, J(await own()));
    await setSteps([group("until_disarmed", [SIREN, WAIT30])]);
    check(`${tag}: mit einem Schritt "Warten": kein Hinweis`, (await own()).length === 0, J(await own()));
    await setSteps([group("until_disarmed", [])]);
    check(`${tag}: leere Gruppe: kein Hinweis`, (await own()).length === 0, J(await own()));
    await setSteps([group("duration", [{ ...SOUND, duration: 30, wait: true }], { seconds: 20 })]);
    o = await own();
    check(`${tag}: Dauer 20 s, darin ein Ton von 30 s, auf den gewartet wird: "${t.short}" ohne Knopf`, o.length === 1 && o[0].key === "short" && o[0].text === t.short && !o[0].fix, J(o));
    await setSteps([group("duration", [{ ...SOUND, duration: 30, wait: true }], { seconds: 30 })]);
    check(`${tag}: Dauer gleich lang wie die Runde: kein Hinweis`, (await own()).length === 0, J(await own()));
    await s.ev("r.host.actions.reset(); r.host.actions.render(); return 1");

    check(`${tag}: keine Fehler in der Konsole`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
