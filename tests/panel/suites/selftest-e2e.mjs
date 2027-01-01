// 1.65.0: Selbsttest (Wunsch des Nutzers 2026-11-18). Statuskachel der Übersicht: eine Zeile mit der letzten Prüfung (immer), Befunde zählen
// mit. Fenster: Befunde je Anlage und für alle Anlagen, je Befund Hilfe (Was ist los, Wo, Was das bedeutet, Ursachen, So behebst du es),
// "Öffnen" springt an die Stelle, "Erledigt" nur bei Befunden der Laufzeit, "Jetzt prüfen". Benachrichtigungen: eigene Meldungsart. Seit der dritten
// Fassung von 1.65.0 stehen Abstand und "Jetzt prüfen" im Kapitel HealthCheck (Konfiguration › Anlage), der Abstand als Entwurf der Seite.
// Je Sprache, Desktop und Handy, echte Klicks/Taps.
import { readFileSync } from "node:fs";
import { check, done, launch, open } from "../lib.mjs";

const T = {
  de: { none: "Selbsttest: noch nicht gelaufen", ok: "Selbsttest: keine Probleme", four: "Selbsttest: 4 Probleme", three: "Selbsttest: 3 Probleme", ago: "geprüft vor",
    secs: ["Was ist los?", "Wo", "Was das bedeutet", "Mögliche Ursachen", "So behebst du es"], all: "Alle Anlagen", done: "Erledigt", run: "Jetzt prüfen", okTitle: "Keine Probleme gefunden",
    kind: "Selbsttest", every: "Selbsttest alle", checked: "Geprüft", sensors: "Sensoren der Anlagen", recipients: "Empfänger", chapter: "HealthCheck", ping: 'Lebenszeichen "Healthchecks Haus" gescheitert', http: "HTTP 404",
    armedNow: "eine Anlage ist scharf", every1: "jede Stunde", every6: "alle 6 Stunden" },
  en: { none: "Self-test: not run yet", ok: "Self-test: no problems", four: "Self-test: 4 problems", three: "Self-test: 3 problems", ago: "checked",
    secs: ["What is wrong?", "Where", "What it means", "Possible causes", "How to fix it"], all: "All alarm systems", done: "Done", run: "Check now", okTitle: "No problems found",
    kind: "Self-test", every: "Self-test every", checked: "Checked", sensors: "Sensors of the alarm systems", recipients: "Recipients", chapter: "HealthCheck", ping: 'Health check "Healthchecks Haus" failed', http: "HTTP 404",
    armedNow: "an alarm system is armed", every1: "every hour", every6: "every 6 hours" },
};

// Jeder Befund, jede Rolle, jede Art von Fundstelle: alle Texte müssen da sein (kein Schlüssel, kein offener Platzhalter)
const ALL = [
  ...["sensor", "output", "player", "trigger", "watch"].flatMap((role) => ["deleted", "disabled", "no_state"].map((reason) => ({ code: "entity_missing", role, reason, entity_id: "switch.x", subject: `switch.${role}${reason}` }))),
  ...["sensor", "output", "player", "trigger", "watch"].map((role) => ({ code: "entity_unavailable", role, entity_id: "switch.y", since: new Date().toISOString(), subject: `y${role}` })),
  { code: "service_missing", service: "script.weg", subject: "script.weg" }, { code: "recipient_missing", service: "notify.weg", subject: "notify.weg" }, { code: "no_recipients", subject: "" },
  { code: "sound_missing", sound: "custom_0123456789ab", subject: "custom_0123456789ab" }, { code: "no_url", subject: "" }, { code: "rule_damaged", name: "Kaputt", subject: "routine:r1" }, { code: "monitor_siren", name: "Kühlschrank", subject: "monitor:m1:out:1" },
  { code: "system_not_loaded", name: "Garage", subject: "e_x", entry_id: null },
  ...["error", "timeout"].map((reason) => ({ code: "step_failed", kind: "runtime", reason, service: "switch.turn_on", targets: ["switch.a"], subject: `s|${reason}` })),
  { code: "step_hung", kind: "runtime", label: "prepare", subject: "prepare" }, { code: "notify_failed", kind: "runtime", service: "notify.x", reason: "error", subject: "notify.x", entry_id: null },
  ...["stats", "reception", "events", "recordings", "workflow", "monitor", "maintenance", "auto_backup"].map((part) => ({ code: "start_failed", kind: "runtime", part, subject: part })),
  { code: "backup_failed", kind: "runtime", subject: "auto", entry_id: null },
  // HealthCheck (1.65.0): Lebenszeichen gescheitert, je Grund; Teil "healthcheck" startete nicht
  ...["http", "timeout", "error"].map((reason) => ({ code: "ping_failed", kind: "runtime", reason, service: "hc-ping.com", name: "Haus", label: reason === "http" ? "404" : "", subject: `hc${reason}`, entry_id: null })),
  { code: "start_failed", kind: "runtime", part: "healthcheck", subject: "healthcheck" },
  // Seit 2026-12-14 auch die Befunde, die bis dahin fehlten (gleiche Felder wie selftest.py): HealthCheck-Aktion, Empfängergruppen, Empfangsprüfung
  ...["missing", "suffix"].map((reason) => ({ code: "healthcheck_missing", reason, subject: `a1b2c3d4e5f${reason === "missing" ? 6 : 7}` })),
  { code: "group_member_missing", service: "notify.mobile_app_weg", role: "own", subject: "notify.mobile_app_weg", entry_id: null },
  ...["no_members", "all_missing"].map((reason) => ({ code: "group_empty", name: "Familie", service: "notify.familie", role: "own", reason, subject: `grp_${reason}`, entry_id: null })),
  ...["own", "ha"].map((role) => ({ code: "delivery_failed", name: "Familie", service: `notify.mobile_app_${role}`, since: new Date().toISOString(), role, subject: `notify.mobile_app_${role}`, entry_id: null })),
  // Kameras (2.48.0): eine Kamera liefert kein Bild, oder es gibt sie nicht mehr
  { code: "camera_failed", role: "camera", entity_id: "camera.einfahrt", since: new Date().toISOString(), subject: "camera.einfahrt" },
  { code: "camera_gone", reason: "none", subject: "", places: [{ area: "workflow", list: "entry", trigger: "home", step: 0 }] },
  { code: "camera_gone", role: "camera", reason: "gone", entity_id: "camera.garten", subject: "camera.garten", places: [{ area: "workflow", list: "alarm", trigger: "away", step: 1 }] },
  ...["deleted", "disabled", "no_state"].map((reason) => ({ code: "entity_missing", role: "camera", reason, entity_id: "camera.einfahrt", subject: `camera.${reason}` })),
  { code: "delivery_overdue", name: "Familie", role: "ha", subject: "notify.familie", entry_id: null },
].map((p, i) => ({ kind: "config", entry_id: "e_haus", first: new Date(Date.now() - 3600e3).toISOString(), last: new Date().toISOString(), count: 2, ...p, key: `k${i}`,
  places: [
    { area: "workflow", list: ["alarm", "after", "armed", "arming", "entry", "disarmed", "report"][i % 7], trigger: ["home", "away", "night", "always"][i % 4], step: 2, ...(i % 2 ? { sub: 1 } : {}) },
    { area: "end", trigger: "away" }, { area: "event", trigger: "home", kind: "armed" }, { area: "monitor", id: "m1", name: "Kühlschrank", flow: i % 2 ? "out" : "ok", step: 1, test: i % 3 === 0 },
    { area: "routine", id: "r1", name: "Abends" }, { area: "sensors", monitor: i % 2 === 0 }, { area: "notify", group: i % 2 ? "alarm" : "maintenance" }, { area: "notify", type: "battery_low", mode: "home" },
    { area: "run", list: "alarm", trigger: "away", test: true }, { area: "healthcheck", id: "a1b2c3d4e5f6" }, { area: "recipient_group", id: "g1", name: "Familie" }, { area: "cameras" },
  ] }));
// Jeder Befund des Servers steht in ALL: die Liste ist von Hand gepflegt, ein neuer Code ohne Eintrag hiesse ungeprüfte Texte (CLAUDE.md: "prüft alle")
{
  const py = readFileSync(new URL("../../../custom_components/alarmageddon/selftest.py", import.meta.url), "utf8");
  const codes = ["CONFIG_CODES", "RUNTIME_CODES"].flatMap((name) => [...(py.match(new RegExp(`^${name} = \\(([^)]*)\\)`, "m"))?.[1] || "").matchAll(/"([a-z_]+)"/g)].map((m) => m[1]));
  const missing = codes.filter((c) => !ALL.some((p) => p.code === c));
  check(`Liste ALL: jeder Befund aus CONFIG_CODES und RUNTIME_CODES (${codes.length}) ist dabei`, codes.length >= 20 && !missing.length, JSON.stringify({ count: codes.length, missing }));
}

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const t = T[lang];
    // Noch nie geprüft
    let s = await open(browser, { mobile, lang, query: "&selftest=none" });
    check(`${tag}: Statuskachel zeigt "${t.none}"`, await s.waitFor(`return r.querySelector('.ag-status [data-st="open"]')?.innerText.includes(${JSON.stringify(t.none)})`));
    await s.ctx.close();

    // Ohne Befunde: die Zeile steht da (mit der Zeit), zählt aber nicht
    s = await open(browser, { mobile, lang });
    const tile = () => s.ev("const b=r.querySelector('.ag-status'); return { text: b.innerText, h2: b.querySelector('h2').textContent, row: b.querySelector('[data-st=\"open\"]')?.innerText || '', tone: b.querySelector('[data-st=\"open\"] .ag-mini')?.className || '' }");
    let x = await tile();
    check(`${tag}: ohne Befunde: Zeile "${t.ok}" mit "${t.ago} ..." in der Kachel, grün`, x.row.includes(t.ok) && x.row.includes(t.ago) && /\bok\b/.test(x.tone), JSON.stringify(x));
    const before = x.h2;
    await s.tap('[data-st="open"]');
    // "Haus" ist im Nachbau scharf: der Abstand bei scharfer Anlage gilt (1 Stunde), der Kopf sagt warum
    check(`${tag}: Fenster: "${t.okTitle}", Kopf mit letzter und nächster Prüfung und dem Abstand bei scharfer Anlage ("${t.every1} (${t.armedNow})")`, await s.waitFor(`const m=r.querySelector('.ag-st-meta')?.textContent || ''; return r.getElementById('ag-selftest').open && r.querySelector('.ag-st-ok')?.innerText.includes(${JSON.stringify(t.okTitle)}) && m.includes(${JSON.stringify(`${t.every1} (${t.armedNow})`)})`),
      await s.ev("return r.querySelector('.ag-st-meta')?.textContent"));
    // Liste "Geprüft" (Wunsch des Nutzers 2026-11-19): runder Pfeil in der Karte "Keine Probleme", Fenster darüber mit allem Geprüften, grün
    check(`${tag}: runder Pfeil in der Karte "${t.okTitle}" mit der Anzahl des Geprüften`, await s.ev("const c=r.querySelector('#ag-selftest .ag-st-ok'); const b=c?.querySelector('.ag-cbtn[data-st=\"checked-open\"]'); return !!b && /13/.test(c.innerText)"));
    await s.tap('#ag-selftest .ag-st-ok [data-st="checked-open"]');
    check(`${tag}: Fenster "${t.checked}" über dem Selbsttest (beide offen), vom Server auf Abruf`, await s.waitFor(`return r.getElementById('ag-stchecked').open && r.getElementById('ag-selftest').open && r.querySelector('#ag-stchecked .ag-pop-head h3')?.textContent === ${JSON.stringify(t.checked)} && r.querySelectorAll('#ag-stchecked .ag-st-chk').length === 13`)
      && (await s.sim("return window.__selftestCheckedCalls")) === 1);
    const chk = await s.ev("const d=r.getElementById('ag-stchecked'); return { groups: [...d.querySelectorAll('.ag-st-group')].map((g) => g.textContent.trim()), green: d.querySelectorAll('.ag-st-chk.ok .ag-mini.ok').length, names: [...d.querySelectorAll('.ag-st-chk b')].map((b) => b.textContent), foot: [...d.querySelectorAll('.ag-dlg-btns button')].map((b) => b.dataset.st) }");
    check(`${tag}: Gruppen (${t.sensors} zuerst, ${t.recipients} zuletzt), Namen, alles grün, unten "Schliessen"`, chk.groups[0].startsWith(t.sensors) && chk.groups[chk.groups.length - 1].startsWith(t.recipients) && chk.green === 13 && chk.names.includes("Haustür") && JSON.stringify(chk.foot) === '["checked-close"]', JSON.stringify(chk));
    await (await s.el('#ag-stchecked input[type="search"]')).type("küche");
    check(`${tag}: Suche "küche": nur die passenden Einträge, Fokus bleibt`, await s.waitFor("return r.querySelectorAll('#ag-stchecked .ag-st-chk').length === 3 && r.activeElement?.dataset.st === 'checked-search'"));
    await s.tap('#ag-stchecked [data-st="checked-close"]');
    check(`${tag}: "Schliessen" schliesst nur die Liste, der Selbsttest bleibt offen`, await s.waitFor("return !r.getElementById('ag-stchecked').open && r.getElementById('ag-selftest').open"));
    // "Jetzt prüfen": der Server prüft, danach Befunde
    await s.sim(`window.__selftestAfterRun = [{ key: "e_haus|entity_missing|siren.flur", kind: "config", code: "entity_missing", entry_id: "e_haus", subject: "siren.flur", entity_id: "siren.flur", role: "output", reason: "deleted", places: [{ area: "workflow", list: "alarm", trigger: "away", step: 4 }] }]; return 1`);
    await s.tap('#ag-selftest [data-st="run"]');
    check(`${tag}: "${t.run}" ruft den Server und zeigt den Befund`, await s.waitFor("return r.querySelectorAll('#ag-selftest .ag-st-item').length === 1") && (await s.sim("return window.__selftestRuns")) === 1);
    x = await tile();
    check(`${tag}: der Befund zählt jetzt in der Kachel mit ("N brauchen Aufmerksamkeit" um eins höher)`, Number((x.h2.match(/\d+/) || [0])[0]) === Number((before.match(/\d+/) || [0])[0]) + 1, `${before} -> ${x.h2}`);
    await s.tap('#ag-selftest [data-st="close"]');
    // Alle Anlagen deaktiviert: der Abstand bei nicht scharfer Anlage (6 Stunden), ohne den Hinweis
    await s.sim('window.__setState("alarm_control_panel.haus", "disarmed", { arm_mode: null, changed_by: "Leo" }); return 1');
    await s.ev("return r.host._fetch().then(() => 1)");
    await s.tap('[data-st="open"]');
    check(`${tag}: deaktiviert: Kopf "${t.every6}" ohne "${t.armedNow}"`, await s.waitFor(`const m=r.querySelector('.ag-st-meta')?.textContent || ''; return r.getElementById('ag-selftest').open && m.includes(${JSON.stringify(t.every6)}) && !m.includes(${JSON.stringify(t.armedNow)})`),
      await s.ev("return r.querySelector('.ag-st-meta')?.textContent"));
    await s.tap('#ag-selftest [data-st="close"]');
    await s.ctx.close();

    // Mit Befunden (Konfiguration, Laufzeit, für alle Anlagen)
    s = await open(browser, { mobile, lang, query: "&selftest=problems" });
    x = await tile();
    check(`${tag}: Zeile "${t.four}", rot (ein Befund betrifft den Alarm)`, x.row.includes(t.four) && /\berr\b/.test(x.tone), JSON.stringify(x));
    await s.tap('[data-st="open"]');
    await s.waitFor("return r.getElementById('ag-selftest').open");
    const pop = () => s.ev("const d=r.getElementById('ag-selftest'); return { items: d.querySelectorAll('.ag-st-item').length, open: d.querySelectorAll('.ag-st-item.open').length, groups: [...d.querySelectorAll('.ag-st-group')].map((g) => g.textContent.trim()), dismiss: [...d.querySelectorAll('[data-st=\"dismiss\"]')].map((b) => b.dataset.key) }");
    let p = await pop();
    check(`${tag}: vier Befunde, der erste aufgeklappt, Gruppen "Haus" und "${t.all}"`, p.items === 4 && p.open === 1 && JSON.stringify(p.groups) === JSON.stringify(["Haus", t.all]), JSON.stringify(p));
    const secs = await s.ev("return [...r.querySelectorAll('#ag-selftest .ag-st-item.open .ag-st-sect')].map((e) => e.textContent.trim())");
    check(`${tag}: Hilfe mit allen Abschnitten (${t.secs.join(", ")})`, JSON.stringify(secs) === JSON.stringify(t.secs), JSON.stringify(secs));
    check(`${tag}: Befund der Konfiguration ohne "${t.done}"`, (await s.ev("return !r.querySelector('#ag-selftest .ag-st-item.open [data-st=\"dismiss\"]')")));
    // Mit Befunden: eigene Karte "N Einträge geprüft" mit Pfeil; die fehlende Sirene steht nicht grün
    await s.ev("r.querySelector('#ag-selftest .ag-st-checkedrow [data-st=\"checked-open\"]').scrollIntoView(); return 1");
    await s.tap('#ag-selftest .ag-st-checkedrow [data-st="checked-open"]');
    await s.waitFor("return r.getElementById('ag-stchecked').open && !!r.querySelector('#ag-stchecked .ag-st-chk')");
    const bad = await s.ev("return [...r.querySelectorAll('#ag-stchecked .ag-st-chk.bad')].map((x) => x.dataset.chk)");
    check(`${tag}: mit Befunden: Sirene und alter Empfänger nicht grün (Warnzeichen), der Rest grün`, JSON.stringify(bad.sort()) === JSON.stringify(["entity|siren.flur", "recipient|notify.mobile_app_altes_handy"]), JSON.stringify(bad));
    await s.tap('#ag-stchecked [data-st="checked-close"]');
    // Aufklappen per Klick
    await s.tap('#ag-selftest [data-st-key*="step_failed"] [data-st="toggle"]');
    p = await pop();
    check(`${tag}: Klick klappt den Befund der Laufzeit auf; nur er hat "${t.done}"`, p.open === 2 && p.dismiss.length === 1 && p.dismiss[0].includes("step_failed"), JSON.stringify(p));
    const runtime = await s.ev("return r.querySelector('#ag-selftest [data-st-key*=\"step_failed\"]').innerText");
    check(`${tag}: Laufzeit: erstmals, Anzahl, Geräte, Fundstelle "Test"`, /3/.test(runtime) && /Rollladen Küche/.test(runtime) && /Test|test/.test(runtime), runtime.slice(0, 300));
    await s.tap('#ag-selftest [data-st="dismiss"]');
    check(`${tag}: "${t.done}": der Server entfernt ihn, Fenster und Kachel zeigen 3`, await s.waitFor(`return r.querySelectorAll('#ag-selftest .ag-st-item').length === 3 && r.querySelector('.ag-status [data-st="open"]').innerText.includes(${JSON.stringify(t.three)})`)
      && (await s.sim("return window.__selftest.problems.length")) === 3);
    // Öffnen: springt an die Stelle (Aktionen der Anlage, Auslöser Abwesend)
    await s.tap('#ag-selftest [data-st-key*="entity_missing"] [data-st="go"]');
    check(`${tag}: "Öffnen" schliesst das Fenster und zeigt Konfiguration › Aktionen › Abwesend`, await s.waitFor("return !r.getElementById('ag-selftest').open && r.host._tab === 'config' && r.host._sub === 'actions' && r.host.actions.trigger === 'away' && !!r.querySelector('.ag-cfg')"));
    // Empfänger für alle Anlagen: zu den Benachrichtigungen
    await s.ev("r.host._tab = 'overview'; r.host._render(); return 1");
    await s.waitFor("return !!r.querySelector('.ag-status [data-st=\"open\"]')");
    await s.tap('.ag-status [data-st="open"]');
    await s.waitFor("return r.getElementById('ag-selftest').open");
    await s.tap('#ag-selftest [data-st-key*="recipient_missing"] [data-st="toggle"]');
    await s.tap('#ag-selftest [data-st-key*="recipient_missing"] [data-st="go"]');
    check(`${tag}: Empfänger: "Öffnen" zeigt Konfiguration › Benachrichtigungen`, await s.waitFor("return !r.getElementById('ag-selftest').open && r.host._sub === 'notify' && !!r.querySelector('.ag-nt [data-kind=\"selftest\"]')"));
    if (mobile) {
      await s.ev("r.host._tab = 'overview'; r.host._render(); return 1");
      await s.waitFor("return !!r.querySelector('.ag-status [data-st=\"open\"]')");
      await s.tap('.ag-status [data-st="open"]');
      await s.waitFor("return r.getElementById('ag-selftest').open");
      check(`${tag}: Handy: Fenster füllt den Bildschirm, Knöpfe unten fest`, await s.ev("const d=r.getElementById('ag-selftest'); const b=d.querySelector(':scope > .ag-dlg-btns'); return d.getBoundingClientRect().width >= 385 && !!b && b.getBoundingClientRect().bottom >= innerHeight - 2"));
      await s.tap('#ag-selftest [data-st="close"]');
    }

    // Alle Texte: jeder Befund, jede Rolle, jede Fundstelle
    await s.sim(`window.__selftest = { ...window.__selftest, problems: ${JSON.stringify(ALL)} }; return 1`);
    await s.ev("return r.host._fetch().then(() => 1)");
    await s.ev("r.host._tab = 'overview'; r.host._render(); return 1");
    await s.waitFor("return !!r.querySelector('.ag-status [data-st=\"open\"]')");
    await s.tap('.ag-status [data-st="open"]');
    await s.ev("r.host.selftest.opened = new Set(r.host.selftest.problems().map((p) => p.key)); r.host.selftest.render(); return 1");
    const text = await s.ev("return r.getElementById('ag-selftest').innerText");
    const raw = text.match(/\b(st[A-Z][A-Za-z]*_[a-z_]+|stP_[a-z]+|ntT_[a-z_]+|undefined|NaN)\b|\{[a-z]+\}/g);
    check(`${tag}: alle ${ALL.length} Befunde mit Text, ohne Schlüssel oder offene Platzhalter`, !raw && (await s.ev("return r.querySelectorAll('#ag-selftest .ag-st-item.open').length")) === ALL.length, JSON.stringify(raw?.slice(0, 5)));
    await s.tap('#ag-selftest [data-st="close"]');

    // Lebenszeichen gescheitert (HealthCheck): Grund, Host (nie die Adresse), "Öffnen" führt zur Liste der Dienste
    const pingProblem = { key: "*|ping_failed|a1b2c3d4e5f6", kind: "runtime", code: "ping_failed", entry_id: null, subject: "a1b2c3d4e5f6", service: "hc-ping.com", reason: "http", label: "404", name: "Healthchecks Haus",
      first: new Date(Date.now() - 600e3).toISOString(), last: new Date().toISOString(), count: 2, places: [{ area: "healthcheck", id: "a1b2c3d4e5f6" }] };
    await s.sim(`window.__selftest = { ...window.__selftest, problems: [${JSON.stringify(pingProblem)}] }; window.__healthchecks = [{ id: "a1b2c3d4e5f6", name: "Healthchecks Haus", url: "https://hc-ping.com/5b2f3c1e-8d4a-4f6b-9c7e-2a1d0e9f8b3c", fail_suffix: "/fail", interval: 300, status: { at: new Date().toISOString(), sent: "ok", result: "http", code: 404, test: false } }]; return 1`);
    await s.ev("return r.host._fetch().then(() => 1)");
    await s.ev("r.host._tab = 'overview'; r.host._render(); return 1");
    await s.waitFor("return !!r.querySelector('.ag-status [data-st=\"open\"]')");
    await s.tap('.ag-status [data-st="open"]');
    await s.waitFor("return r.getElementById('ag-selftest').open && !!r.querySelector('#ag-selftest .ag-st-item.open')");
    const ping = await s.ev("return r.querySelector('#ag-selftest .ag-st-item.open').innerText");
    check(`${tag}: Lebenszeichen: "${t.ping}", Grund "${t.http}", nur der Host (nie die Adresse)`, ping.includes(t.ping) && ping.includes(t.http) && !ping.includes("5b2f3c1e"), ping.slice(0, 300));
    await s.tap('#ag-selftest [data-st="go"]');
    check(`${tag}: Lebenszeichen: "Öffnen" zeigt Konfiguration › Anlage mit der Liste der Dienste`, await s.waitFor("return !r.getElementById('ag-selftest').open && r.host._tab === 'config' && r.host._sub === 'system' && r.getElementById('ag-hclist').open && r.querySelectorAll('#ag-hclist [data-hc-row]').length === 1"));
    await s.tap('#ag-hclist [data-hc="close"]');

    // Benachrichtigungen: eigene Meldungsart (der Abstand steht nicht mehr hier)
    await s.ev("r.host.openPlace('notify'); return 1");
    await s.waitFor("return !!r.querySelector('.ag-nt [data-kind=\"selftest\"]')");
    check(`${tag}: Meldungsart "${t.kind}" unter den Wartungsmeldungen (an, wie die anderen)`, await s.ev(`const m=r.querySelector('.ag-ntk[data-ntk="selftest"]'); return !!m && m.classList.contains('maint') && !!m.closest('.ag-chap') && [...r.querySelectorAll('.ag-nt .ag-chap:not(.ag-grpchap)')].indexOf(m.closest('.ag-chap')) === 2 && m.querySelector('.ag-wf-text b')?.textContent === ${JSON.stringify(t.kind)} && m.querySelector('[data-nt="enabled"][data-kind="selftest"]')?.getAttribute('aria-checked') === 'true'`));
    check(`${tag}: Benachrichtigungen ohne Abstand und ohne "${t.run}" (beides im Kapitel ${t.chapter})`, await s.ev("return !r.querySelector('.ag-nt [data-sys=\"st-value\"]') && !r.querySelector('.ag-nt [data-key^=\"selftest_\"]') && !r.querySelector('.ag-nt [data-st=\"run\"]')"));
    // Ein Entwurf der Benachrichtigungen sendet den Abstand nie mit (sonst überschriebe er einen neueren Wert)
    await s.tap('[data-nt="enabled"][data-kind="selftest"]');
    await s.sim("window.__notify.selftest_minutes = 540; return 1");
    await s.tap('[data-nt="save"]');
    check(`${tag}: Speichern der Benachrichtigungen lässt den Abstand unberührt`, await s.waitFor("return /Gespeichert|Saved/.test(r.querySelector('.ag-foot').innerText)", 8000)
      && (await s.sim("const c = window.__calls.filter((m) => m.type === 'alarmageddon/save_notify').pop(); return window.__notify.selftest_minutes === 540 && c && !Object.keys(c.notify).some((k) => k.startsWith('selftest_'))")));
    await s.sim("window.__notify.selftest_minutes = 360; window.__notify.types.selftest.enabled = true; return 1");
    await s.ev("return r.host._fetch().then(() => 1)");

    // Kapitel HealthCheck (Konfiguration › Anlage): Selbsttest mit "Jetzt prüfen", Abstand als Entwurf der Seite
    await s.ev("r.host._tab = 'config'; r.host._sub = 'system'; r.host._render(); return 1");
    await s.waitFor("return !!r.querySelector('.ag-health')");
    const chap = await s.ev("const c=r.querySelector('.ag-selftestcard').closest('.ag-chap'); return { title: c.querySelector('.ag-chap-t').textContent, text: c.innerText }");
    check(`${tag}: Kapitel "${t.kind}" (eigenes Kapitel, getrennt vom HealthCheck) mit "${t.every}" und "${t.run}"`, chap.title === t.kind && chap.text.includes(t.every) && chap.text.includes(t.run), JSON.stringify(chap).slice(0, 200));
    // Zwei Abstände (seit 1.67.0, Wunsch des Nutzers 2026-11-19): auf Computer und Handy untereinander unter dem Text, je Zahl und Einheit (Minuten
    // oder Stunden); Standard 6 Stunden und 1 Stunde; 5 Minuten bis 24 Stunden; gespeichert in Minuten
    const OFF = '[data-sys="st-value"][data-st-which="stOff"]', ON = '[data-sys="st-value"][data-st-which="stOn"]';
    const UOFF = '[data-sys="st-unit"][data-st-which="stOff"]', UON = '[data-sys="st-unit"][data-st-which="stOn"]';
    // 1.73.0 (Wunsch des Nutzers 2026-11-21): nur die Symbole vor "Nicht scharf" und "Scharf" sind gefärbt, grün und rot wie auf der Karte der Anlage, die Schrift bleibt neutral
    check(`${tag}: Symbol "Nicht scharf" grün, Symbol "Scharf" rot (wie die Karte), Beschriftung neutral`, await s.ev("const g=(c) => getComputedStyle(r.querySelector(c)).color; const lab=r.querySelector('.ag-sthf-l'); const root=getComputedStyle(r.host); const rgb=(x) => x.match(/[\\d.]+/g).slice(0, 3).map((n) => Math.round(Number(n))).join(','); const probe=(v) => { const e=document.createElement('i'); e.style.color=`var(${v})`; r.querySelector('.ag-sthfs').appendChild(e); const c=getComputedStyle(e).color; e.remove(); return rgb(c); }; return rgb(g('.ag-sthf-ic.disarmed')) === probe('--ag-success') && rgb(g('.ag-sthf-ic.armed')) === probe('--ag-error') && rgb(getComputedStyle(lab).color) !== probe('--ag-success') && rgb(getComputedStyle(lab).color) !== probe('--ag-error')"));
    const fields = () => s.ev(`const q=(x) => r.querySelector(x); return { off: [q(${JSON.stringify(OFF)}).value, q(${JSON.stringify(UOFF)}).value, q(${JSON.stringify(OFF)}).max], on: [q(${JSON.stringify(ON)}).value, q(${JSON.stringify(UON)}).value, q(${JSON.stringify(ON)}).max] }`);
    let fv = await fields();
    check(`${tag}: zwei Abstände: nicht scharf 6 Stunden, scharf 1 Stunde`, JSON.stringify(fv) === JSON.stringify({ off: ["6", "h", "24"], on: ["1", "h", "24"] }), JSON.stringify(fv));
    const lay = await s.ev(`const b=(x) => r.querySelector(x).getBoundingClientRect(); const i=b(${JSON.stringify(OFF)}), a=b(${JSON.stringify(ON)}), ui=b(${JSON.stringify(UOFF)}), ua=b(${JSON.stringify(UON)}), tx=r.querySelector('.ag-sthours .ag-settx').getBoundingClientRect(), card=r.querySelector('.ag-health').getBoundingClientRect();
      return { aligned: Math.abs(i.left - a.left) <= 1 && Math.abs(ui.left - ua.left) <= 1, stacked: a.top > i.bottom, belowText: i.top >= tx.bottom - 1, unitRight: ui.left > i.right && Math.abs((ui.top + ui.bottom) / 2 - (i.top + i.bottom) / 2) <= 2, inside: ua.right <= card.right + 1 && ui.right <= card.right + 1 }`);
    check(`${tag}: beide Abstände untereinander unter dem Text (auch am Computer), bündig, Einheit rechts neben dem Feld, in der Karte`, lay.aligned && lay.stacked && lay.belowText && lay.unitRight && lay.inside, JSON.stringify(lay));
    // Einheit wechseln rechnet um, wo es aufgeht (1 Stunde -> 60 Minuten)
    await s.ev(`const u=r.querySelector(${JSON.stringify(UON)}); u.value='min'; u.dispatchEvent(new Event('input', { bubbles: true })); u.dispatchEvent(new Event('change', { bubbles: true })); return 1`);
    fv = await fields();
    check(`${tag}: scharf auf Minuten: 1 Stunde wird 60 Minuten (bis 1440), keine Änderung (gleicher Abstand)`, JSON.stringify(fv.on) === JSON.stringify(["60", "min", "1440"]) && /^(Keine Änderungen|No changes)/.test(await s.ev("return r.querySelector('.ag-foot').innerText.trim()")), JSON.stringify(fv));
    await (await s.el(ON)).fill("4");
    check(`${tag}: scharf 4 Minuten ist zu kurz: rot, "Speichern" gesperrt, Hinweis "5 Minuten bis 24 Stunden"`, await s.waitFor(`return r.querySelector(${JSON.stringify(ON)}).closest('.ag-num').classList.contains('bad') && r.querySelector('[data-sys="save"]').disabled && /(5 Minuten bis 24 Stunden|5 minutes to 24 hours)/.test(r.querySelector('.ag-foot .ag-err')?.textContent || '')`));
    await (await s.el(ON)).fill("5");
    await (await s.el(OFF)).fill("25");
    check(`${tag}: nicht scharf 25 Stunden ist zu lang: rot, "Speichern" gesperrt`, await s.waitFor(`return r.querySelector(${JSON.stringify(OFF)}).closest('.ag-num').classList.contains('bad') && r.querySelector('[data-sys="save"]').disabled && !!r.querySelector('.ag-foot .ag-err')`));
    await (await s.el(OFF)).fill("12");
    check(`${tag}: 12 Stunden und 5 Minuten: zwei Änderungen, "Speichern" frei`, await s.waitFor("return !r.querySelector('[data-sys=\"save\"]').disabled && /2/.test(r.querySelector('.ag-foot').innerText)"));
    await s.tap('[data-sys="save"]');
    check(`${tag}: gespeichert in Minuten (720 und 5, nur diese Werte der Benachrichtigungen)`, await s.waitFor("return /Gespeichert|Saved/.test(r.querySelector('.ag-foot').innerText)", 8000)
      && (await s.sim("const c = window.__calls.filter((m) => m.type === 'alarmageddon/save_notify').pop(); return window.__notify.selftest_minutes === 720 && window.__notify.selftest_minutes_armed === 5 && JSON.stringify(Object.keys(c.notify).sort()) === '[\"selftest_minutes\",\"selftest_minutes_armed\"]'")));
    // Speichern lädt die Anlage neu (Ladeanzeige); danach zeigt die Zeile die nächste Prüfung nach dem neuen Abstand (scharf: 5 Minuten)
    check(`${tag}: nach dem Neuladen gilt der neue Abstand bei scharfer Anlage (5 Minuten, "Haus" ist scharf)`, await s.waitFor("const d=r.host._data?.selftest; return !r.querySelector('.ag-root.ag-ldwrap') && d?.armed === true && d?.minutes === 5 && new Date(d.next) - new Date(d.last) === 5 * 60e3", 8000));
    await s.waitFor(`return r.querySelector(${JSON.stringify(ON)})?.value === '5'`);
    fv = await fields();
    check(`${tag}: danach: nicht scharf 12 Stunden, scharf 5 Minuten`, JSON.stringify(fv) === JSON.stringify({ off: ["12", "h", "24"], on: ["5", "min", "1440"] }), JSON.stringify(fv));
    await s.tap('.ag-stsum [data-st="open"]');
    check(`${tag}: Fenster des Selbsttests: "${lang === "de" ? "alle 5 Minuten" : "every 5 minutes"}"`, await s.waitFor(`return (r.querySelector('.ag-st-meta')?.textContent || '').includes(${JSON.stringify(lang === "de" ? "alle 5 Minuten" : "every 5 minutes")})`));
    await s.ev("r.getElementById('ag-selftest').close(); return 1");
    const runs = await s.sim("return window.__selftestRuns || 0");
    await s.tap('.ag-selftestcard [data-st="run"]');
    const ran = await s.page.waitForFunction((n) => (window.__selftestRuns || 0) === n + 1, runs, { timeout: 5000 }).then(() => true, () => false);
    check(`${tag}: "${t.run}" im Kapitel ${t.chapter} prüft sofort`, ran);
    await s.tap('.ag-selftestcard [data-st="open"]');
    check(`${tag}: "Probleme anzeigen" öffnet das Fenster des Selbsttests`, await s.waitFor("return r.getElementById('ag-selftest').open"));
    const stFoot = await s.ev("const f=r.querySelector('#ag-selftest .ag-dlg-btns'); const c=f.querySelector('[data-st=\"close\"]').getBoundingClientRect(); const run=f.querySelector('[data-st=\"run\"]').getBoundingClientRect(); return { gap: Math.round(run.left - c.right), right: Math.round(f.getBoundingClientRect().right - run.right) }");
    check(`${tag}: Fenster des Selbsttests: "Schliessen" direkt neben "${t.run}", rechts`, stFoot.gap >= 0 && stFoot.gap <= 12 && stFoot.right <= 30, JSON.stringify(stFoot));
    await s.tap('#ag-selftest [data-st="close"]');
    check(`${tag}: keine Fehler im Browser`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
// Review 2026-12-14 (PMISC-10): vor der ersten Prüfung ist das Symbol der Zeile grau, nie grün ("noch nicht geprüft" ist kein "in Ordnung")
for (const mobile of [false, true]) {
  const s = await open(browser, { mobile, lang: "de", query: "&selftest=none" });
  await s.waitFor("return !!r.querySelector('.ag-status .ag-st-row .ag-mini')", 8000);
  const cls = await s.ev("return [...r.querySelectorAll('.ag-status .ag-st-row .ag-mini')].map((x) => x.className)");
  check(`vor der ersten Prüfung/${mobile ? "Handy" : "Computer"}: Symbol grau, nicht grün`, cls.length > 0 && cls.every((c) => !/\b(ok|warn|err)\b/.test(c)), JSON.stringify(cls));
  await s.ctx.close();
}
await browser.close();
done();
