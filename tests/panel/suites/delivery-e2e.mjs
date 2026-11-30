// 1.102.0 (Wunsch des Nutzers 2026-11-29): Empfangsprüfung im Panel. Liste der Gruppen (Status, Testknopf, Verlauf, Stift auch bei Gruppen von Home
// Assistant, Kontrollkästchen "Nicht verwendete Gruppen anzeigen"), Formular (Schalter, Rhythmus, Stufen, Frist, Wiederholung mit Grenzen), Fenster mit
// Verlauf, Bestätigungszeit und Gerät. Je Sprache, Desktop und Handy.
import { check, done, launch, open } from "../lib.mjs";

const T = {
  de: { off: "Empfangsprüfung aus", ok: "1 erreicht", failed: "1 ausgefallen", unused: "Nicht verwendete Gruppen anzeigen", title: "Empfangsprüfung", test: "Jetzt prüfen", tabs: ["Verlauf", "Bestätigungszeit", "Gerät"], all: "Alle Geräte", auto: "automatisch", about: "Was ist die Empfangsprüfung?", notable: "Nur Auffälliges", repeat: "Bei fehlender Antwort erneut versuchen", noAgain: "Keine Wiederholung", selftest: "Selbsttest" },
  en: { off: "Reception check off", ok: "1 reached", failed: "1 failed", unused: "Show unused groups", title: "Reception check", test: "Check now", tabs: ["History", "Confirmation time", "Device"], all: "All devices", auto: "automatic", about: "What is the reception check?", notable: "Only notable", repeat: "Try again if there is no answer", noAgain: "No repeat", selftest: "Self-test" },
};
const Q = "&groups=unused&dl=sample";

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const t = T[lang];
    let s = await open(browser, { mobile, lang, tab: "config", prefs: { sub: "notify" }, query: Q });
    await s.tap('[data-grp="open"]');
    await s.waitFor("return r.getElementById('ag-grouplist').open && r.getElementById('ag-grouplist').querySelectorAll('tr[data-group]').length > 0");

    // ----- Liste: Status, Kontrollkästchen -----
    check(`${tag}: Familie zeigt "${t.ok}" und "${t.failed}", Gäste "${t.off}"`, await s.ev(`const d=r.getElementById('ag-grouplist'); const f=d.querySelector('tr[data-group="g_familie"] .ag-dl-line').innerText; const g=d.querySelector('tr[data-group="g_gaeste"] .ag-dl-line').innerText; return f.includes(${JSON.stringify(t.ok)}) && f.includes(${JSON.stringify(t.failed)}) && g.includes(${JSON.stringify(t.off)})`));
    check(`${tag}: Gruppen von Home Assistant ohne Verwendung sind ausgeblendet (4 Zeilen); der Schalter "${t.unused}" steht links vor dem Text, mit Zähler (1), aus, gross genug zum Tippen`, await s.ev(`const d=r.getElementById('ag-grouplist'); const c=d.querySelector('[data-grp="unused"]'); const row=c.closest('.ag-dl-unused'); const b=c.getBoundingClientRect(); return d.querySelectorAll('tr[data-group]').length === 4 && !d.querySelector('tr.ag-grp-ha[data-group="ha:reserve"]') && c.classList.contains('ag-toggle') && c.getAttribute('aria-checked') === 'false' && !c.disabled && row.innerText.includes(${JSON.stringify(t.unused)}) && row.innerText.includes('(1)') && b.width >= 38 && b.height >= 22 && b.right <= row.querySelector('span').getBoundingClientRect().left`));
    await s.tap('#ag-grouplist [data-grp="unused"]');
    check(`${tag}: der Schalter zeigt die unbenutzte Gruppe (5 Zeilen), er steht an, die Zähler der Pillen folgen (Alle 5, Home Assistant 2)`, await s.waitFor(`const d=r.getElementById('ag-grouplist'); const chips=[...d.querySelectorAll('.ag-pop-tools .ag-chip')].map((c) => c.innerText.trim()); return d.querySelectorAll('tr[data-group]').length === 5 && chips[0].endsWith('5') && chips.at(-1).endsWith('2') && d.querySelector('[data-grp="unused"]').getAttribute('aria-checked') === 'true'`));
    await s.tap('#ag-grouplist [data-grp="unused"]');
    check(`${tag}: Schalter wieder aus: 4 Zeilen`, await s.waitFor("return r.getElementById('ag-grouplist').querySelectorAll('tr[data-group]').length === 4"));

    // ----- "Was ist die Empfangsprüfung?" zum Aufklappen (wie "Was ist im Backup?") -----
    check(`${tag}: unter der Liste steht "${t.about}" zum Aufklappen, zu; aufgeklappt: kurz (unter 900 Zeichen): Zwischentitel, drei Stufen und der Zusammenhang mit Selbsttest und HealthCheck`, await s.ev(`const d=r.getElementById('ag-grouplist').querySelector('.ag-dl-about'); if (!d || d.open || !d.querySelector('summary').innerText.includes(${JSON.stringify(t.about)})) return false; d.open = true; const text=d.innerText; return d.querySelectorAll('.ag-bk-sub').length >= 4 && d.querySelectorAll('li').length >= 6 && d.querySelectorAll('li').length <= 8 && text.length < 900 && /HealthCheck/.test(text) && /${t.selftest}/.test(text)`));

    // ----- Knöpfe je Zeile -----
    check(`${tag}: Stift auch bei der Gruppe von Home Assistant, Papierkorb nur bei eigenen; Testknopf bei Gruppen ohne Prüfung gesperrt`, await s.ev(`const d=r.getElementById('ag-grouplist'); const ha=d.querySelector('tr.ag-grp-ha'); const own=d.querySelector('tr[data-group="g_gaeste"]'); const f=d.querySelector('tr[data-group="g_familie"]'); return !!ha.querySelector('[data-grp="edit"]') && !ha.querySelector('[data-grp="del"]') && own.querySelector('[data-grp="dl-test"]').disabled && !f.querySelector('[data-grp="dl-test"]').disabled`));
    if (mobile) check(`${tag}: Handy: alle Knöpfe einer Zeile stehen auf einer Linie, nichts ragt über den Rand`, await s.ev(`const d=r.getElementById('ag-grouplist'); const row=d.querySelector('tr[data-group="g_familie"]'); const b=[...row.querySelectorAll('.ag-iconbtn')].map((x) => x.getBoundingClientRect()); return b.length === 4 && b.every((x) => Math.abs(x.top - b[0].top) < 2) && b.at(-1).right <= row.getBoundingClientRect().right + 1 && d.scrollWidth <= d.clientWidth + 1`));

    // ----- Testknopf -----
    await s.tap('#ag-grouplist tr[data-group="g_familie"] [data-grp="dl-test"]');
    check(`${tag}: Testknopf: sendet test_delivery, der Knopf wird rot (Stopp), während die Prüfung läuft`, await s.waitFor(`const b=r.querySelector('#ag-grouplist tr[data-group="g_familie"] [data-grp="dl-test"]'); return b.classList.contains('ag-running')`) && await s.sim("return window.__dl.calls.some((c) => c.type === 'alarmageddon/test_delivery' && c.service === 'notify.familie')"));
    check(`${tag}: danach ist die Prüfung durch: Knopf wieder Play, beide Geräte erreicht`, await s.waitFor(`const b=r.querySelector('#ag-grouplist tr[data-group="g_familie"] [data-grp="dl-test"]'); return !b.classList.contains('ag-running') && r.querySelector('#ag-grouplist tr[data-group="g_familie"] .ag-dl-line').innerText.includes('2')`, 12000));

    // ----- Formular einer Gruppe von Home Assistant -----
    await s.tap('#ag-grouplist tr.ag-grp-ha [data-grp="edit"]');
    check(`${tag}: Gruppe von Home Assistant bearbeiten: unter dem Titel stehen nur der Name und der Hinweis, nie der Dienstname (notify.…)`, await s.waitFor("const sub=r.querySelector('#ag-group .ag-codeform > .ag-t2.ag-small'); return !!sub && !/notify\\./.test(sub.innerText) && sub.innerText.split(' · ').length === 2"));
    check(`${tag}: Gruppe von Home Assistant bearbeiten: nur das Kapitel "${t.title}", kein Name- oder Mitgliederfeld`, await s.waitFor(`const d=r.getElementById('ag-group'); const ch=[...d.querySelectorAll('.ag-chap-t')].map((x) => x.textContent.trim()); return d.open && ch.length === 1 && ch[0] === ${JSON.stringify(t.title)} && !d.querySelector('[data-key="name"]') && !d.querySelector('[data-grp="member-add"]')`));
    check(`${tag}: Prüfung aus: die Felder sind verborgen`, await s.ev("return r.querySelector('#ag-group .ag-dl-fields').hidden"));
    check(`${tag}: Prüfung aus: nur die Umrandung, kein Trennstrich unter dem Schalter`, await s.ev("const row=r.querySelector('#ag-group .ag-dl-form.off > .ag-setrow'); return !!row && parseFloat(getComputedStyle(row).borderBottomWidth) === 0"));
    await s.tap('#ag-group [data-grp="dl-enabled"]');
    check(`${tag}: Schalter an: Rhythmus, Wochentag, Uhrzeit, drei Stufen, Frist und Wiederholung stehen da; Standard monatlich, Sonntag, 10:00, Frist 3 Stunden`, await s.ev(`const d=r.getElementById('ag-group'); const f=d.querySelector('.ag-dl-fields'); return !f.hidden && f.querySelector('[data-grp="dl-rhythm"]').value === 'monthly' && f.querySelector('[data-grp="dl-weekday"]').value === '6' && f.querySelector('[data-grp="dl-time"]').value === '10:00' && f.querySelectorAll('[data-grp="dl-stage"]').length === 3 && f.querySelector('[data-which="fail"]').value === '3' && f.querySelector('select[data-which="fail"]').value === 'hours' && f.querySelector('[data-grp="dl-repeat"]').getAttribute('aria-checked') === 'true' && f.querySelector('[data-grp="dl-count"]').value === '3' && !f.querySelector('[data-which="retry"]')`));
    // ----- Anordnung (1.104.0, Wunsch des Nutzers 2026-11-29): gleich breite Hälften, Rhythmus allein, darunter Tag und Uhrzeit; Rhythmus "Eigener Abstand" -----
    {
      // Zahlen im Fehlertext (die CI-Umgebung hat einen anderen Browser als die lokale: bei einem Fehler sieht man sofort, welche Breite abweicht)
      const m = await s.ev("const d=r.getElementById('ag-group'); const w=(e) => e.getBoundingClientRect(); const rh=d.querySelector('select[data-grp=dl-rhythm]'); const wd=d.querySelector('select[data-grp=dl-weekday]'); const tm=d.querySelector('input[data-grp=dl-time]'); return { rh: w(rh).width, wd: w(wd).width, tm: w(tm).width, wdTop: w(wd).top, tmTop: w(tm).top, rhBottom: w(rh).bottom }");
      check(`${tag}: Rhythmus steht allein in der ersten Zeile (volle Breite), darunter Wochentag und Uhrzeit nebeneinander in zwei genau gleich breiten Hälften`, m.rh > m.wd * 1.8 && Math.abs(m.wd - m.tm) < 1.5 && Math.abs(m.wdTop - m.tmTop) < 2 && m.wdTop > m.rhBottom, JSON.stringify(m));
      if (mobile) {
        // Auch auf einem schmalen Handy (320 px) bleiben die Hälften gleich breit, egal wie breit der Browser ein Zeitfeld von sich aus zeichnet
        await s.page.setViewportSize({ width: 320, height: 700 });
        const n = await s.ev("const d=r.getElementById('ag-group'); const w=(e) => e.getBoundingClientRect(); const wd=d.querySelector('select[data-grp=dl-weekday]'); const tm=d.querySelector('input[data-grp=dl-time]'); return { wd: w(wd).width, tm: w(tm).width, left: w(wd).left, right: w(tm).right, box: w(d.querySelector('.ag-dl-fields')).right }");
        check(`${tag}: schmales Handy (320 px): Wochentag und Uhrzeit sind weiter gleich breit und laufen nicht über den Rand`, Math.abs(n.wd - n.tm) < 1.5 && n.right <= n.box + 1, JSON.stringify(n));
        await s.page.setViewportSize({ width: 390, height: 844 });
      }
    }
    check(`${tag}: Zahl und Einheit der Frist sind genau gleich breit und liegen genau mittig`, await s.ev("const d=r.getElementById('ag-group'); return ['fail'].every((k) => { const n=d.querySelector('input[data-which=' + k + ']').getBoundingClientRect(); const u=d.querySelector('select[data-which=' + k + ']').getBoundingClientRect(); return Math.abs(n.width - u.width) < 1.5 && Math.abs(n.top - u.top) < 2; })"));
    check(`${tag}: zwischen den Stufen steht ein Pfeil "von oben nach unten" (zwei Pfeile, drei Stufen)`, await s.ev("const d=r.getElementById('ag-group'); return d.querySelectorAll('.ag-dl-then').length === 2 && d.querySelectorAll('.ag-dl-stages .ag-dl-stage').length === 3 && !!d.querySelector('.ag-dl-then .ag-dl-thenln')"));
    check(`${tag}: der Pfeil ist eine Linie mit Pfeilspitze genau unter der Kachel (Mitte auf Mitte), kein runder Knopf, kein Rahmen, nicht anklickbar`, await s.ev("const d=r.getElementById('ag-group'); const th=d.querySelector('.ag-dl-then'); const ln=th.querySelector('.ag-dl-thenln'); const tile=d.querySelector('.ag-dl-stages .ag-dl-stage .ag-oav'); const a=ln.getBoundingClientRect(); const b=tile.getBoundingClientRect(); const cs=getComputedStyle(th); return !th.querySelector('svg') && !th.querySelector('button') && cs.pointerEvents === 'none' && getComputedStyle(ln).borderTopWidth === '0px' && Math.abs((a.left + a.right) / 2 - (b.left + b.right) / 2) < 1.5 && a.height >= 24"));
    check(`${tag}: das Symbol steht immer vor dem Schalter, auf derselben Zeile (Schalter der Prüfung, drei Stufen, erneut versuchen)`, await s.ev("const d=r.getElementById('ag-group'); const rows=[...d.querySelectorAll('.ag-dl-form > .ag-setrow, .ag-dl-stage')]; return rows.length === 5 && rows.every((row) => { const ic=row.querySelector('.ag-oav'); const sw=row.querySelector('.ag-toggle'); if (!ic || !sw) return false; const a=ic.getBoundingClientRect(); const b=sw.getBoundingClientRect(); return a.right <= b.left + 1 && Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2) < a.height; })"));
    check(`${tag}: Auswahl "Rhythmus": minütlich, stündlich, täglich, eigener Abstand, wöchentlich, monatlich, alle 3 Monate; kein "alle 6 Monate", kein "jährlich"`, await s.ev("const o=[...r.querySelectorAll('#ag-group select[data-grp=dl-rhythm] option')].map((x) => x.value); return o.join() === 'minutely,hourly,daily,interval,weekly,monthly,quarterly'"));
    const grey = (which) => s.ev(`const d=r.getElementById('ag-group'); const w=d.querySelector('select[data-grp=dl-weekday]'); const t=d.querySelector('input[data-grp=dl-time]'); const off=(e) => e.disabled && parseFloat(getComputedStyle(e.closest('label')).opacity) < 0.6; return ${which}`);
    check(`${tag}: monatlich: Wochentag und Uhrzeit sind frei`, await grey("!w.disabled && !t.disabled"));
    await (await s.el('#ag-group select[data-grp="dl-rhythm"]')).selectOption("minutely");
    check(`${tag}: "Jede Minute": Wochentag und Uhrzeit bleiben stehen, sind aber ausgegraut (nichts davon wirkt), keine Zeile für Zahl und Einheit, die Zeitleiste beginnt mit "Jede Minute"`, await grey("off(w) && off(t) && !d.querySelector('input[data-which=every]') && /Jede Minute|Every minute/.test(d.querySelector('.ag-dl-fl.start').innerText)"));
    await (await s.el('#ag-group select[data-grp="dl-rhythm"]')).selectOption("hourly");
    check(`${tag}: "Stündlich": Wochentag und Uhrzeit ausgegraut`, await grey("off(w) && off(t) && /Stündlich|Hourly/.test(d.querySelector('.ag-dl-fl.start').innerText)"));
    await (await s.el('#ag-group select[data-grp="dl-rhythm"]')).selectOption("daily");
    check(`${tag}: "Täglich": nur der Wochentag ist ausgegraut, die Uhrzeit ist frei; Zeitleiste "Täglich um 10:00"`, await grey("off(w) && !t.disabled && /10:00/.test(d.querySelector('.ag-dl-fl.start').innerText)"));
    await (await s.el('#ag-group select[data-grp="dl-rhythm"]')).selectOption("interval");
    check(`${tag}: "Eigener Abstand": Zahl und Einheit stehen da (Standard 5 Minuten), Wochentag und Uhrzeit ausgegraut; Zeitleiste "Alle 5 min"`, await grey("off(w) && off(t) && d.querySelector('input[data-which=every]').value === '5' && d.querySelector('select[data-which=every]').value === 'minutes' && /5 min/.test(d.querySelector('.ag-dl-fl.start').innerText)"));
    await (await s.el('#ag-group select[data-which="every"]')).selectOption("days");
    check(`${tag}: eigener Abstand in Tagen: die Uhrzeit wird frei, der Wochentag bleibt ausgegraut`, await grey("off(w) && !t.disabled && /10:00/.test(d.querySelector('.ag-dl-fl.start').innerText)"));
    await (await s.el('#ag-group select[data-which="every"]')).selectOption("minutes");
    await (await s.el('#ag-group input[data-which="every"]')).fill("1");
    check(`${tag}: tippt man 1 in "Eigener Abstand", springt die Auswahl nicht auf "Jede Minute" um; Speichern frei`, await s.ev("const d=r.getElementById('ag-group'); return d.querySelector('select[data-grp=dl-rhythm]').value === 'interval' && !!d.querySelector('input[data-which=every]') && !d.querySelector('[data-grp=save]').disabled"));
    await (await s.el('#ag-group input[data-which="every"]')).fill("0");
    check(`${tag}: Abstand 0: Feld rot, Speichern gesperrt (der Server prüft 1 Minute bis 365 Tage)`, await s.ev("const d=r.getElementById('ag-group'); return d.querySelector('input[data-which=every]').closest('.ag-dl-pair').classList.contains('bad') && d.querySelector('[data-grp=save]').disabled"));
    await (await s.el('#ag-group input[data-which="every"]')).fill("1");
    await (await s.el('#ag-group select[data-grp="dl-rhythm"]')).selectOption("weekly");
    check(`${tag}: wöchentlich: Wochentag und Uhrzeit wieder frei`, await grey("!w.disabled && !t.disabled"));
    await (await s.el('#ag-group select[data-grp="dl-rhythm"]')).selectOption("monthly");
    await (await s.el('#ag-group input[data-which="fail"]')).fill("0");
    check(`${tag}: Frist 0: Feld rot, Speichern gesperrt`, await s.ev("const d=r.getElementById('ag-group'); return d.querySelector('input[data-which=\"fail\"]').closest('.ag-dl-pair').classList.contains('bad') && d.querySelector('[data-grp=\"save\"]').disabled"));
    await (await s.el('#ag-group select[data-which="fail"]')).selectOption("days");
    await (await s.el('#ag-group input[data-which="fail"]')).fill("15");
    check(`${tag}: Frist 15 Tage (über 14): ungültig`, await s.ev("return r.querySelector('#ag-group [data-grp=\"save\"]').disabled"));
    await (await s.el('#ag-group input[data-which="fail"]')).fill("2");
    check(`${tag}: Frist 2 Tage: gültig, Speichern frei`, await s.ev("return !r.querySelector('#ag-group [data-grp=\"save\"]').disabled"));
    // Erneut versuchen (1.104.0, Wunsch des Nutzers 2026-11-29): Schalter und Anzahl, die Anzahl steht allein in einer eigenen Zeile; der Abstand ist immer automatisch
    check(`${tag}: "${t.repeat}": Schalter links an, Anzahl 3 allein in einer Zeile (volle Breite, so breit wie die Frist-Zeile), keine Einheit und keine Zahl "Wiederholen alle"`, await s.ev("const d=r.getElementById('ag-group'); const sw=d.querySelector('[data-grp=dl-repeat]'); const n=d.querySelector('input[data-grp=dl-count]'); const rh=d.querySelector('select[data-grp=dl-rhythm]'); const b=(e) => e.getBoundingClientRect(); const tx=d.querySelector('.ag-dl-rep .ag-dl-sttx'); return sw.classList.contains('on') && b(sw).right <= b(tx).left && Math.abs(b(n).width - b(rh).width) < 1.5 && !d.querySelector('.ag-dl-rep select')"));
    await (await s.el('#ag-group input[data-grp="dl-count"]')).fill("0");
    check(`${tag}: Anzahl 0: Feld rot, Speichern gesperrt; 21 ebenso`, await s.ev("const d=r.getElementById('ag-group'); return d.querySelector('input[data-grp=dl-count]').closest('.ag-dl-pair').classList.contains('bad') && d.querySelector('[data-grp=save]').disabled") && (await (await s.el('#ag-group input[data-grp="dl-count"]')).fill("21"), await s.ev("return r.querySelector('#ag-group [data-grp=save]').disabled")));
    await (await s.el('#ag-group input[data-grp="dl-count"]')).fill("5");
    check(`${tag}: Anzahl 5: gültig; die Zeitleiste nennt "bis zu 5 Mal"`, await s.ev("const d=r.getElementById('ag-group'); return !d.querySelector('[data-grp=save]').disabled && /5/.test(d.querySelector('.ag-dl-fl.again').innerText)"));
    await s.tap('#ag-group [data-grp="dl-repeat"]');
    check(`${tag}: Schalter aus: die Anzahl verschwindet, die Zeitleiste sagt "${t.noAgain}", Speichern bleibt frei`, await s.ev("const d=r.getElementById('ag-group'); return !d.querySelector('input[data-grp=dl-count]') && !d.querySelector('[data-grp=save]').disabled && d.querySelector('.ag-dl-fl.again').innerText.trim().length > 0 && !/\\d+ (Mal|times)/.test(d.querySelector('.ag-dl-fl.again').innerText)"));
    await s.tap('#ag-group [data-grp="dl-stage"][data-stage="3"]');
    await s.tap('#ag-group [data-grp="save"]');
    check(`${tag}: Speichern sendet save_delivery nur mit der Prüfung (kein update_group), Frist 2 Tage, erneut versuchen aus (Anzahl 5), Stufen 1 und 2`, await s.waitFor("return !r.getElementById('ag-group').open") && await s.sim("const c=window.__dl.calls.filter((x) => x.type === 'alarmageddon/save_delivery').at(-1); return c && c.service === 'notify.alle_handys' && c.config.enabled && c.config.fail_after.value === 2 && c.config.fail_after.unit === 'days' && c.config.repeat.enabled === false && c.config.repeat.count === 5 && !('retry' in c.config) && c.config.stages.join() === '1,2'"));

    // ----- Verlauf: Bausteine der Sensoransicht wie das Protokoll der HealthCheck-Dienste -----
    await s.tap('#ag-grouplist tr[data-group=\"g_familie\"] [data-grp=\"dl-open\"]');
    check(`${tag}: Verlauf: Kopf mit Gruppenname und Auswahl, Zustand, Play und Stift, drei Kacheln (${t.tabs.join(", ")}), sieben Zeiträume`, await s.waitFor(`const d=r.getElementById('ag-dlview'); const tabs=[...d.querySelectorAll('.ag-sv-tiles .ag-sv-tile small')].map((x) => x.textContent.trim()); return d.open && !!d.querySelector('.ag-sv-head .ag-hl-pick') && d.querySelector('.ag-sv-head').innerText.includes('Familie') && !!d.querySelector('.ag-sv-pill') && !!d.querySelector('[data-sv=\"dl-test\"]') && !!d.querySelector('[data-sv=\"dl-edit\"]') && tabs.join('|') === ${JSON.stringify(t.tabs.join("|"))} && d.querySelectorAll('.ag-sv-range button').length === 7`));
    check(`${tag}: Verlauf: Kennzahlen, Raster mit einer Zeile je Gerät und fünf Einträge in der Legende (kein "Test")`, await s.waitFor("const d=r.getElementById('ag-dlview'); return d.querySelectorAll('.ag-sv-kpi').length >= 3 && d.querySelectorAll('.ag-sv-chart .ag-dl-c').length >= 14 && d.querySelectorAll('.ag-sv-legend i').length === 5 && !/Test/.test(d.querySelector('.ag-sv-legend').innerText)"));
    check(`${tag}: das Raster zeigt die Stufen in ihren Farben (grün, blau, orange, rot; ein Test hat nie eine eigene Farbe) und kein Name ist abgeschnitten`, await s.ev("const d=r.getElementById('ag-dlview'); const fills=new Set([...d.querySelectorAll('.ag-sv-chart .ag-dl-c')].map((c) => c.getAttribute('class').split(' ')[1])); const labels=[...d.querySelectorAll('.ag-sv-chart text')].map((x) => x.textContent); return ['s1','s2','s3','fail'].every((k) => fills.has(k)) && !fills.has('test') && labels.includes('diego') && labels.includes('partnerin')"));
    // Tabs und Zeitraum gleiten (Kapsel am gewählten Knopf, wie überall)
    check(`${tag}: die Reiter und der Zeitraum sind Reiterleisten mit gleitender Kapsel (data-seg), der gewählte Knopf trägt "on"`, await s.ev("const d=r.getElementById('ag-dlview'); return ['sv-tabs','sv-range'].every((k) => !!d.querySelector('[data-seg=' + k + ']')) && !d.querySelector('[data-seg=sv-panes]') && d.querySelector('.ag-sv-range .on').dataset.hours === '168'"));
    await s.tap('#ag-dlview [data-sv=\"range\"][data-hours=\"720\"]');
    check(`${tag}: Zeitraum 30 Tage: mehr Zellen, die Zahl neben "${t.notable}" folgt dem Zeitraum (26 Prüfungen in der Liste)`, await s.waitFor("const d=r.getElementById('ag-dlview'); const n=d.querySelector('.ag-sv-chips .ag-sv-n'); return d.querySelectorAll('.ag-sv-chart .ag-dl-c').length >= 60 && n && n.innerText.trim() === '26' && d.querySelectorAll('.ag-sv-table tbody tr:not(.day)').length === 26"));
    // Die Liste scrollt, der Kopf bleibt stehen (Vorgabe: nur die Zeilen scrollen)
    // Eine Liste statt zwei Reiter (1.104.0): die Pille blendet normale Prüfungen aus; ein Test ist nie auffällig, nur weil er ein Test ist
    check(`${tag}: keine Reiter "Ereignisse"/"Alle Prüfungen" mehr, dafür die Pille "${t.notable}" (aus) und keine Spalte "Auslöser" und nie ein Wort "Test" in der Liste`, await s.ev("const d=r.getElementById('ag-dlview'); const pill=d.querySelector('[data-sv=\"notable\"]'); return !d.querySelector('[data-sv=\"pane\"]') && pill && !pill.classList.contains('on') && !/Auslöser|Trigger/.test(d.querySelector('.ag-sv-table thead').innerText) && !/\\bTest\\b/.test(d.querySelector('.ag-sv-table').innerText)"));
    await s.tap('#ag-dlview [data-sv=\"notable\"]');
    check(`${tag}: "${t.notable}": nur ausgefallene und mit Stufe 2 oder 3 bestätigte Prüfungen (7), die Zahl folgt; nochmal tippen zeigt wieder alle 26`, await s.waitFor("const d=r.getElementById('ag-dlview'); const rows=[...d.querySelectorAll('.ag-sv-table tbody tr:not(.day)')]; return rows.length === 7 && d.querySelector('.ag-sv-chips .ag-sv-n').innerText.trim() === '7' && d.querySelector('[data-sv=\"notable\"]').classList.contains('on') && rows.every((x) => /fail|s2|s3/.test(x.dataset.kind))"));
    await s.tap('#ag-dlview [data-sv=\"notable\"]');
    check(`${tag}: Pille wieder aus: alle 26 Prüfungen`, await s.waitFor("const d=r.getElementById('ag-dlview'); return d.querySelectorAll('.ag-sv-table tbody tr:not(.day)').length === 26 && !d.querySelector('[data-sv=\"notable\"]').classList.contains('on')"));
    check(`${tag}: die Liste scrollt, der Kopf mit Reitern und Zeitraum bleibt stehen`, await s.waitFor("const d=r.getElementById('ag-dlview'); const list=d.querySelector('.ag-sv-list'); const fix=d.querySelector('.ag-sv-fix'); if (!list || list.scrollHeight <= list.clientHeight + 4) return false; const top=fix.getBoundingClientRect().top; list.scrollTop = 400; return Math.abs(fix.getBoundingClientRect().top - top) < 1 && list.scrollTop > 0"));
    await (await s.el('#ag-dlview input[type=search]')).fill("partnerin");
    check(`${tag}: Suche nach "partnerin": nur dieses Gerät (13 Zeilen), das Feld behält den Fokus, der X-Knopf erscheint`, await s.waitFor("const d=r.getElementById('ag-dlview'); const rows=[...d.querySelectorAll('.ag-sv-table tbody tr:not(.day)')]; const x=d.querySelector('[data-sv=\"lq-clear\"]'); return rows.length === 13 && rows.every((x) => x.innerText.includes('partnerin')) && x && !x.hidden && d.getRootNode().activeElement === d.querySelector('input[type=search]')"));
    await s.tap('#ag-dlview [data-sv=\"lq-clear\"]');
    check(`${tag}: das X leert die Suche (alle 26 Zeilen)`, await s.waitFor("const d=r.getElementById('ag-dlview'); return d.querySelector('input[type=search]').value === '' && d.querySelectorAll('.ag-sv-table tbody tr:not(.day)').length === 26"));
    await s.tap('#ag-dlview [data-sv=\"tab\"][data-tab=\"time\"]');
    check(`${tag}: Reiter "${t.tabs[1]}": Linie mit Punkten in den Farben der Stufen, Kennzahlen mit der mittleren Zeit`, await s.waitFor("const d=r.getElementById('ag-dlview'); return d.querySelectorAll('.ag-sv-chart .ag-dl-pt').length > 5 && d.querySelectorAll('.ag-sv-kpi').length >= 3 && !!d.querySelector('.ag-sv-chart .sv-line')"));
    await s.tap('#ag-dlview [data-sv=\"tab\"][data-tab=\"device\"]');
    check(`${tag}: Reiter "${t.tabs[2]}": je Gerät eine Karte mit Name und Dienst zum Kopieren; nie eine Adresse oder ein Schlüssel`, await s.ev(`const d=r.getElementById('ag-dlview'); const text=d.innerText; return d.querySelectorAll('.ag-sv-dcard').length === 2 && d.querySelectorAll('.ag-copy').length === 4 && !/https?:|probe|token/i.test(text) && [...d.querySelectorAll('.ag-copy')].some((b) => b.dataset.value === 'notify.mobile_app_diego')`));
    await s.tap('#ag-dlview [data-sv=\"menu\"]');
    check(`${tag}: Auswahl im Kopf: "${t.all}" und beide Geräte`, await s.ev("const m=r.getElementById('ag-dlview').querySelector('.ag-hl-menu'); return !m.hidden && m.querySelectorAll('.ag-hl-mi').length === 3"));
    await s.tap('#ag-dlview .ag-hl-mi[data-member=\"notify.mobile_app_diego\"]');
    check(`${tag}: ein Gerät gewählt: Titel zeigt es, nur eine Karte im Reiter Gerät`, await s.waitFor("const d=r.getElementById('ag-dlview'); return d.querySelector('.ag-sv-head .ag-hl-pick b').textContent.includes('diego') && d.querySelectorAll('.ag-sv-dcard').length === 1"));
    if (mobile) check(`${tag}: Handy: das Fenster füllt die Breite, nichts läuft seitlich über`, await s.ev("const d=r.getElementById('ag-dlview'); return d.getBoundingClientRect().width >= 380 && d.scrollWidth <= d.clientWidth + 1"));
    await s.tap("#ag-dlview .ag-dlg-x");
    check(`${tag}: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
