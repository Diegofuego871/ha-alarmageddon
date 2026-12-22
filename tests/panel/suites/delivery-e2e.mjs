// 1.102.0 (Wunsch des Nutzers 2026-11-29): Empfangsprüfung im Panel. Liste der Gruppen (Status, Testknopf, Verlauf, Stift auch bei Gruppen von Home
// Assistant, Kontrollkästchen "Nicht verwendete Gruppen anzeigen"), Formular (Schalter, Rhythmus, Stufen, Frist, Wiederholung mit Grenzen), Fenster mit
// Verlauf, Bestätigungszeit und Gerät. Je Sprache, Desktop und Handy.
import { readFileSync } from "node:fs";
import { check, done, launch, open } from "../lib.mjs";

// Symbole aus dem Panel selbst, nie von Hand abgeschrieben: Häkchen (Test), Play (gibt es hier nicht mehr)
const ICONS = readFileSync(new URL("../../../custom_components/alarmageddon/panel/common.js", import.meta.url), "utf8");
const PATH_CHECK = ICONS.match(/^  check: "([^"]+)"/m)[1];
const PATH_PLAY = ICONS.match(/^  play: "([^"]+)"/m)[1];

const T = {
  de: { off: "Empfangsprüfung aus", ok: "1 erreicht", failed: "1 ausgefallen", nextRun: "Nächste Prüfung:", unused: "Nicht verwendete Gruppen anzeigen", title: "Empfangsprüfung", test: "Jetzt prüfen", tabs: ["Verlauf", "Bestätigungszeit", "Gerät"], all: "Alle Geräte", auto: "automatisch", about: "Was ist die Empfangsprüfung?", notable: "Nur Auffälliges", repeat: "Bei fehlender Antwort erneut versuchen", noAgain: "Keine Wiederholung", selftest: "Selbsttest", expert: "Expertenmodus", max: "Höchstens", times: "Mal" },
  en: { off: "Reception check off", ok: "1 reached", failed: "1 failed", nextRun: "Next check:", unused: "Show unused groups", title: "Reception check", test: "Check now", tabs: ["History", "Confirmation time", "Device"], all: "All devices", auto: "automatic", about: "What is the reception check?", notable: "Only notable", repeat: "Try again if there is no answer", noAgain: "No repeat", selftest: "Self-test", expert: "Expert mode", max: "At most", times: "times" },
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
    check(`${tag}: Knöpfe der Zeilen: bei Gruppen von Home Assistant steht der Papierkorb gesperrt da (seit 1.157.0, Wunsch des Nutzers 2026-12-06), Verlauf, Test und Stift stehen in jeder Zeile genau an derselben Stelle (übereinander, Wunsch des Nutzers 2026-11-30)`, await s.ev(`const d=r.getElementById('ag-grouplist'); const rows=[...d.querySelectorAll('tr[data-group]')]; const pos=(tr)=>[...tr.querySelectorAll('.ag-codebtns > *')].map((e)=>{const b=e.getBoundingClientRect(); return [Math.round(b.left),Math.round(b.width),Math.round(b.height)].join(',')}); const own=rows.find((x)=>!x.classList.contains('ag-grp-ha')); const ha=rows.filter((x)=>x.classList.contains('ag-grp-ha')); if (!own || !ha.length) return false; const o=pos(own); return o.length===4 && ha.every((x)=>{const h=pos(x); return h.length===4 && h.every((v,k)=>v===o[k]) && x.querySelector('.ag-grp-nodel')?.disabled && !x.querySelector('[data-grp=del]')})`));

    // ----- "Was ist die Empfangsprüfung?" zum Aufklappen (wie "Was ist im Backup?") -----
    check(`${tag}: unter der Liste steht "${t.about}" zum Aufklappen, zu; aufgeklappt: kurz (unter 900 Zeichen): Zwischentitel, drei Stufen und der Zusammenhang mit Selbsttest und HealthCheck`, await s.ev(`const d=r.getElementById('ag-grouplist').querySelector('.ag-dl-about'); if (!d || d.open || !d.querySelector('summary').innerText.includes(${JSON.stringify(t.about)})) return false; d.open = true; const text=d.innerText; return d.querySelectorAll('.ag-bk-sub').length >= 4 && d.querySelectorAll('li').length >= 6 && d.querySelectorAll('li').length <= 8 && text.length < 900 && /HealthCheck/.test(text) && /${t.selftest}/.test(text)`));

    // ----- Knöpfe je Zeile -----
    check(`${tag}: Reihenfolge der Knöpfe wie beim HealthCheck: Verlauf ganz links, dann der Test mit dem grünen Häkchen (kein Play-Symbol), dann Stift; in jeder Zeile mit Prüfung`, await s.ev(`const d=r.getElementById('ag-grouplist'); const rows=[...d.querySelectorAll('tr[data-group]')].filter((x) => x.querySelector('[data-grp=dl-test]')); if (rows.length < 3) return false; return rows.every((tr) => { const b=[...tr.querySelectorAll('.ag-codebtns > .ag-iconbtn')]; const key=b.map((x) => x.dataset.grp).join(','); const test=tr.querySelector('[data-grp=dl-test]'); const d1=test.querySelector('path').getAttribute('d'); return key.startsWith('dl-open,dl-test,edit') && d1 === ${JSON.stringify(PATH_CHECK)} && d1 !== ${JSON.stringify(PATH_PLAY)} && (test.disabled || getComputedStyle(test).color !== getComputedStyle(b[0]).color); })`));
    check(`${tag}: Stift auch bei der Gruppe von Home Assistant, Papierkorb nur bei eigenen; Testknopf bei Gruppen ohne Prüfung gesperrt`, await s.ev(`const d=r.getElementById('ag-grouplist'); const ha=d.querySelector('tr.ag-grp-ha'); const own=d.querySelector('tr[data-group="g_gaeste"]'); const f=d.querySelector('tr[data-group="g_familie"]'); return !!ha.querySelector('[data-grp="edit"]') && !ha.querySelector('[data-grp="del"]') && own.querySelector('[data-grp="dl-test"]').disabled && !f.querySelector('[data-grp="dl-test"]').disabled`));
    if (mobile) check(`${tag}: Handy: alle Knöpfe einer Zeile stehen auf einer Linie, nichts ragt über den Rand`, await s.ev(`const d=r.getElementById('ag-grouplist'); const row=d.querySelector('tr[data-group="g_familie"]'); const b=[...row.querySelectorAll('.ag-iconbtn')].map((x) => x.getBoundingClientRect()); return b.length === 4 && b.every((x) => Math.abs(x.top - b[0].top) < 2) && b.at(-1).right <= row.getBoundingClientRect().right + 1 && d.scrollWidth <= d.clientWidth + 1`));

    // ----- Testknopf -----
    await s.tap('#ag-grouplist tr[data-group="g_familie"] [data-grp="dl-test"]');
    check(`${tag}: Testknopf: sendet test_delivery, der Knopf wird rot (Stopp), während die Prüfung läuft`, await s.waitFor(`const b=r.querySelector('#ag-grouplist tr[data-group="g_familie"] [data-grp="dl-test"]'); return b.classList.contains('ag-running')`) && await s.sim("return window.__dl.calls.some((c) => c.type === 'alarmageddon/test_delivery' && c.service === 'notify.familie')"));
    check(`${tag}: danach ist die Prüfung durch: Knopf wieder Play, beide Geräte erreicht`, await s.waitFor(`const b=r.querySelector('#ag-grouplist tr[data-group="g_familie"] [data-grp="dl-test"]'); return !b.classList.contains('ag-running') && r.querySelector('#ag-grouplist tr[data-group="g_familie"] .ag-dl-line').innerText.includes('2')`, 12000));

    // ----- Formular einer Gruppe von Home Assistant -----
    await s.tap('#ag-grouplist tr.ag-grp-ha [data-grp="edit"]');
    if (!mobile) check(`${tag}: Desktop: das Formular ist so breit wie das Fenster dahinter (die Liste der Gruppen)`, await s.ev("const w=(id) => Math.round(r.getElementById(id).getBoundingClientRect().width); return w('ag-group') > 600 && w('ag-group') === w('ag-grouplist')"));
    check(`${tag}: Gruppe von Home Assistant bearbeiten: unter dem Titel stehen nur der Name und der Hinweis, nie der Dienstname (notify.…)`, await s.waitFor("const sub=r.querySelector('#ag-group .ag-codeform > .ag-t2.ag-small'); return !!sub && !/notify\\./.test(sub.innerText) && sub.innerText.split(' · ').length === 2"));
    check(`${tag}: Gruppe von Home Assistant bearbeiten: nur das Kapitel "${t.title}", kein Name- oder Mitgliederfeld`, await s.waitFor(`const d=r.getElementById('ag-group'); const ch=[...d.querySelectorAll('.ag-chap-t')].map((x) => x.textContent.trim()); return d.open && ch.length === 1 && ch[0] === ${JSON.stringify(t.title)} && !d.querySelector('[data-key="name"]') && !d.querySelector('[data-grp="member-add"]')`));
    check(`${tag}: Prüfung aus: die Felder sind verborgen`, await s.ev("return r.querySelector('#ag-group .ag-dl-fields').hidden"));
    check(`${tag}: Prüfung aus: nur die Umrandung, kein Trennstrich unter dem Schalter`, await s.ev("const row=r.querySelector('#ag-group .ag-dl-form.off > .ag-setrow'); return !!row && parseFloat(getComputedStyle(row).borderBottomWidth) === 0"));
    await s.tap('#ag-group [data-grp="dl-enabled"]');
    check(`${tag}: Schalter an: Rhythmus, Wochentag, Uhrzeit, drei Stufen, Frist und Wiederholung (ohne Anzahl) stehen da; Standard monatlich, Sonntag, 10:00, Frist 3 Stunden`, await s.ev(`const d=r.getElementById('ag-group'); const f=d.querySelector('.ag-dl-fields'); return !f.hidden && f.querySelector('[data-grp="dl-rhythm"]').value === 'monthly' && f.querySelector('[data-grp="dl-weekday"]').value === '6' && f.querySelector('[data-grp="dl-time"]').value === '10:00' && f.querySelectorAll('[data-grp="dl-stage"]').length === 3 && f.querySelector('[data-which="fail"]').value === '3' && f.querySelector('select[data-which="fail"]').value === 'hours' && f.querySelector('[data-grp="dl-repeat"]').getAttribute('aria-checked') === 'true' && !f.querySelector('[data-grp="dl-count"]') && !f.querySelector('[data-which="retry"]')`));
    check(`${tag}: die Uhrzeit ist ein schmales Feld, genau so breit wie das Zahlfeld der Tage (72 px, Wunsch des Nutzers 2026-11-30), nicht so breit wie die Auswahlen, gleich hoch wie die anderen Felder; auf dem Handy zeigt ein normales Feld "10:00" links und mittig, das echte Zeitfeld liegt unsichtbar genau darüber (iOS zentriert sein Zeitfeld von sich aus, Meldung des Nutzers 2026-11-30)`, await s.ev(`const d=r.getElementById('ag-group'); const t=d.querySelector('.ag-dl-time'); const i=t.querySelector('input[type=time]'); const v=t.querySelector('.ag-dl-timev'); const sel=d.querySelector('select[data-grp=dl-rhythm]'); const bt=t.getBoundingClientRect(), bi=i.getBoundingClientRect(), bs=sel.getBoundingClientRect(), bv=v.getBoundingClientRect(); const coarse=matchMedia('(pointer: coarse)').matches; const num=d.querySelector('input.ag-input.small'); const same=!!num && Math.abs(bt.width-num.getBoundingClientRect().width)<1 && Math.abs(bt.width-72)<1 && Math.abs(bt.height-bs.height)<1 && Math.abs(bi.width-bt.width)<1 && Math.abs(bi.height-bt.height)<1; if (!coarse) return same && getComputedStyle(v).display==='none' && getComputedStyle(i).opacity==='1'; const range=document.createRange(); range.selectNodeContents(v); const tx=range.getBoundingClientRect(); return same && getComputedStyle(v).display==='flex' && v.textContent.trim()==='10:00' && Math.abs(bv.left-bi.left)<1 && Math.abs(bv.height-bi.height)<1 && getComputedStyle(i).opacity==='0' && tx.left - bv.left < 20 && Math.abs((tx.top + tx.height/2) - (bv.top + bv.height/2)) < 3`));
    check(`${tag}: ändert man die Uhrzeit, folgt das sichtbare Feld ("07:30") und die Zeitleiste`, await (async () => {
      await s.ev("const i=r.getElementById('ag-group').querySelector('input[type=time]'); i.value='07:30'; i.dispatchEvent(new Event('input', { bubbles: true, composed: true })); return true");
      const ok = await s.ev("const d=r.getElementById('ag-group'); return d.querySelector('.ag-dl-timev').textContent.trim() === '07:30' && /07:30/.test(d.querySelector('.ag-dl-flow-box').innerText)");
      await s.ev("const i=r.getElementById('ag-group').querySelector('input[type=time]'); i.value='10:00'; i.dispatchEvent(new Event('input', { bubbles: true, composed: true })); return true");
      return ok;
    })());
    // ----- Anordnung (1.105.0, Wunsch des Nutzers 2026-11-30, Variante B des Mockups empfangspruefung-felder-v1): Beschriftung rechtsbündig dicht vor dem Feld, alle Felder gleich breit
    // und rechtsbündig, die Zahlfelder (Abstand, Frist, Anzahl) gleich klein und genau übereinander -----
    const geo = () => s.ev("const d=r.getElementById('ag-group'); const w=(e) => e.getBoundingClientRect(); const rows=[...d.querySelectorAll('.ag-dl-frow')].map((row) => { const f=row.querySelector('.ag-dl-fc'); const l=row.querySelector('.ag-dl-lab'); return { lab: (l.textContent || '').trim(), left: w(f).left, right: w(f).right, width: w(f).width, labRight: w(l).right, small: [...row.querySelectorAll('.ag-input.small')].map((x) => ({ left: w(x).left, width: w(x).width })) }; }); return { rows, box: w(d.querySelector('.ag-dl-fields')).right }");
    {
      const m = await geo();
      const sel = m.rows.filter((x) => /Rhythmus|Rhythm|Wochentag|Weekday|Uhrzeit|Time/.test(x.lab));
      check(`${tag}: Rhythmus, Wochentag und Uhrzeit: gleich breite Felder (176 px), alle am selben rechten Rand, die Beschriftung endet dicht davor`, sel.length === 3 && sel.every((x) => Math.abs(x.width - 176) < 1.5 && Math.abs(x.right - sel[0].right) < 1 && x.left - x.labRight >= 6 && x.left - x.labRight <= 16), JSON.stringify(m.rows));
      const small = m.rows.flatMap((x) => x.small);
      check(`${tag}: das Zahlfeld der Frist ist 72 px breit (die Anzahl der Wiederholungen gibt es nur im Expertenmodus)`, small.length === 1 && small.every((x) => Math.abs(x.width - 72) < 1.5 && Math.abs(x.left - small[0].left) < 1), JSON.stringify(small));
      check(`${tag}: kein Feld ragt über den rechten Rand des Formulars`, m.rows.every((x) => x.right <= m.box + 0.5), JSON.stringify({ box: m.box, rights: m.rows.map((x) => x.right) }));
      if (mobile) {
        // Auch auf einem schmalen Handy (320 px) bleiben die Felder in ihrer Breite und laufen nicht über den Rand, egal wie breit der Browser ein Zeitfeld von sich aus zeichnet
        await s.page.setViewportSize({ width: 320, height: 700 });
        const n = await geo();
        check(`${tag}: schmales Handy (320 px): Felder weiter gleich breit und innerhalb des Formulars`, n.rows.every((x) => Math.abs(x.width - 176) < 1.5 && x.right <= n.box + 0.5), JSON.stringify(n.rows));
        await s.page.setViewportSize({ width: 390, height: 844 });
      }
    }

    const arrows = () => s.ev("return [...r.getElementById('ag-group').querySelectorAll('.ag-dl-then small')].map((x) => x.textContent.trim())");
    const before = await arrows();
    check(`${tag}: die Pfeile nennen die Wartezeit der Stufe davor (25 % einer Runde), nicht mehr nur "keine Antwort"`, before.length === 2 && before.every((x) => /\d+ ?(h|min|s)/.test(x)), JSON.stringify(before));
    await (await s.el('#ag-group input[data-which="fail"]')).fill("4");
    const after = await arrows();
    check(`${tag}: ändert man die Frist, ändert sich die Wartezeit an den Pfeilen beim Tippen`, JSON.stringify(after) !== JSON.stringify(before), JSON.stringify([before, after]));
    await (await s.el('#ag-group input[data-which="fail"]')).fill("3");
    check(`${tag}: zwischen den Stufen steht ein Pfeil "von oben nach unten" (zwei Pfeile, drei Stufen)`, await s.ev("const d=r.getElementById('ag-group'); return d.querySelectorAll('.ag-dl-then').length === 2 && d.querySelectorAll('.ag-dl-stages .ag-dl-stage').length === 3 && !!d.querySelector('.ag-dl-then .ag-dl-thenln')"));
    check(`${tag}: der Pfeil ist eine Linie mit Pfeilspitze genau unter der Kachel (Mitte auf Mitte), kein runder Knopf, kein Rahmen, nicht anklickbar`, await s.ev("const d=r.getElementById('ag-group'); const th=d.querySelector('.ag-dl-then'); const ln=th.querySelector('.ag-dl-thenln'); const tile=d.querySelector('.ag-dl-stages .ag-dl-stage .ag-oav'); const a=ln.getBoundingClientRect(); const b=tile.getBoundingClientRect(); const cs=getComputedStyle(th); return !th.querySelector('svg') && !th.querySelector('button') && cs.pointerEvents === 'none' && getComputedStyle(ln).borderTopWidth === '0px' && Math.abs((a.left + a.right) / 2 - (b.left + b.right) / 2) < 1.5 && a.height >= 24"));
    check(`${tag}: das Symbol steht immer vor dem Schalter, auf derselben Zeile (Schalter der Prüfung, drei Stufen, erneut versuchen)`, await s.ev("const d=r.getElementById('ag-group'); const rows=[...d.querySelectorAll('.ag-dl-form > .ag-setrow, .ag-dl-stage')]; return rows.length === 5 && rows.every((row) => { const ic=row.querySelector('.ag-oav'); const sw=row.querySelector('.ag-toggle'); if (!ic || !sw) return false; const a=ic.getBoundingClientRect(); const b=sw.getBoundingClientRect(); return a.right <= b.left + 1 && Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2) < a.height; })"));
    // ----- Rhythmus (Wunsch des Nutzers 2026-11-30): minütlich und stündlich: nur "Alle [Zahl] Minuten/Stunden"; täglich: "Alle [Zahl] Tage" und die Uhrzeit; wöchentlich und länger: Wochentag und Uhrzeit -----
    check(`${tag}: Auswahl "Rhythmus": minütlich, stündlich, täglich, wöchentlich, monatlich, alle 3 Monate; kein "Eigener Abstand", kein "alle 6 Monate", kein "jährlich"`, await s.ev("const o=[...r.querySelectorAll('#ag-group select[data-grp=dl-rhythm] option')].map((x) => x.value); return o.join() === 'minutely,hourly,daily,weekly,monthly,quarterly'"));
    const rows = () => s.ev("const d=r.getElementById('ag-group'); const lab=[...d.querySelectorAll('.ag-dl-frow .ag-dl-lab')].map((x) => x.textContent.trim()); return { n: lab.length, weekday: !!d.querySelector('select[data-grp=dl-weekday]'), time: !!d.querySelector('input[data-grp=dl-time]'), every: d.querySelector('input[data-which=every]')?.value ?? null, unit: d.querySelector('.ag-dl-unitw')?.textContent.trim() ?? null, flow: d.querySelector('.ag-dl-fl.start')?.innerText.trim() ?? '', save: !d.querySelector('[data-grp=save]').disabled, rhythm: d.querySelector('select[data-grp=dl-rhythm]').value }");
    let st = await rows();
    check(`${tag}: monatlich: Wochentag und Uhrzeit stehen da, keine Zeile "Alle"`, st.weekday && st.time && st.every === null);
    await (await s.el('#ag-group select[data-grp="dl-rhythm"]')).selectOption("minutely");
    st = await rows();
    check(`${tag}: minütlich: Wochentag und Uhrzeit sind weg, dafür "Alle [1] Minuten"; die Zeitleiste sagt "Minütlich"`, !st.weekday && !st.time && st.every === "1" && /Minuten|minutes/i.test(st.unit) && /Minütlich|Minutely/.test(st.flow), JSON.stringify(st));
    await (await s.el('#ag-group input[data-which="every"]')).fill("5");
    st = await rows();
    check(`${tag}: minütlich, alle 5 Minuten: die Auswahl bleibt, die Zeitleiste sagt "Alle 5 Minuten", Speichern frei`, st.rhythm === "minutely" && /5 (Minuten|minutes)/.test(st.flow) && st.save, JSON.stringify(st));
    await (await s.el('#ag-group select[data-grp="dl-rhythm"]')).selectOption("hourly");
    await (await s.el('#ag-group input[data-which="every"]')).fill("10");
    st = await rows();
    check(`${tag}: stündlich, alle 10 Stunden: keine Uhrzeit, kein Wochentag, Einheit "Stunden", Zeitleiste "Alle 10 Stunden"`, !st.weekday && !st.time && st.every === "10" && /Stunden|hours/i.test(st.unit) && /10 (Stunden|hours)/.test(st.flow), JSON.stringify(st));
    await (await s.el('#ag-group select[data-grp="dl-rhythm"]')).selectOption("daily");
    st = await rows();
    check(`${tag}: täglich: nur der Wochentag fehlt, die Uhrzeit bleibt; die Zahl bleibt beim Wechsel (10); Einheit "Tage"`, !st.weekday && st.time && st.every === "10" && /Tage|days/i.test(st.unit) && /10:00/.test(st.flow), JSON.stringify(st));
    await (await s.el('#ag-group input[data-which="every"]')).fill("3");
    st = await rows();
    check(`${tag}: täglich, alle 3 Tage um 10:00 (Zeitleiste "Alle 3 Tage um 10:00")`, st.every === "3" && /3 (Tage|days)/.test(st.flow) && /10:00/.test(st.flow), JSON.stringify(st));
    await (await s.el('#ag-group input[data-which="every"]')).fill("0");
    check(`${tag}: Abstand 0: Feld rot, Speichern gesperrt (der Server prüft 1 Minute bis 365 Tage)`, await s.ev("const d=r.getElementById('ag-group'); return d.querySelector('input[data-which=every]').closest('.ag-dl-fc').classList.contains('bad') && d.querySelector('[data-grp=save]').disabled"));
    await (await s.el('#ag-group input[data-which="every"]')).fill("1");
    await (await s.el('#ag-group select[data-grp="dl-rhythm"]')).selectOption("weekly");
    st = await rows();
    check(`${tag}: wöchentlich: Wochentag und Uhrzeit wieder da, keine Zeile "Alle"`, st.weekday && st.time && st.every === null, JSON.stringify(st));
    await (await s.el('#ag-group select[data-grp="dl-rhythm"]')).selectOption("monthly");
    await (await s.el('#ag-group input[data-which="fail"]')).fill("0");
    check(`${tag}: Frist 0: Feld rot, Speichern gesperrt`, await s.ev("const d=r.getElementById('ag-group'); return d.querySelector('input[data-which=\"fail\"]').closest('.ag-dl-pair').classList.contains('bad') && d.querySelector('[data-grp=\"save\"]').disabled"));
    // Seit 1.189.0 (Bildschirmfoto des Nutzers 2026-12-09: 30 Tage nur rot, ohne Grund): Frist bis 365 Tage; unter dem Feld steht rot der erlaubte Bereich, orange ein Hinweis, wenn die
    // Frist länger ist als der Abstand der Prüfungen (Speichern bleibt dann möglich)
    const note = () => s.ev("const n=r.querySelector('#ag-group .ag-dl-failnote'); const bad=n?.querySelector('.ag-dl-failbad'); const gap=n?.querySelector('.ag-dl-failgap'); const vis=(e) => !!e && e.getBoundingClientRect().height > 0; return { bad: vis(bad) ? bad.innerText.trim() : '', gap: vis(gap) ? gap.innerText.trim() : '', save: !r.querySelector('#ag-group [data-grp=\"save\"]').disabled }");
    let n0 = await note();
    check(`${tag}: Frist 0: darunter rot der erlaubte Bereich (1 Minute bis 365 Tage)`, /365/.test(n0.bad) && !n0.gap && !n0.save, JSON.stringify(n0));
    await (await s.el('#ag-group select[data-which="fail"]')).selectOption("days");
    await (await s.el('#ag-group input[data-which="fail"]')).fill("366");
    n0 = await note();
    check(`${tag}: Frist 366 Tage: ungültig, rot der erlaubte Bereich, Speichern gesperrt`, /365/.test(n0.bad) && !n0.save, JSON.stringify(n0));
    await (await s.el('#ag-group input[data-which="fail"]')).fill("30");
    n0 = await note();
    check(`${tag}: Frist 30 Tage bei "monatlich": gültig, Speichern frei, kein roter Text, aber der orange Hinweis nennt den Abstand (28 Tage) und die Frist (30 Tage) und sagt, was ohne Antwort geschieht (2.14.1)`, n0.save && !n0.bad && /28/.test(n0.gap) && /30/.test(n0.gap) && /(antwortet|answer)/i.test(n0.gap), JSON.stringify(n0));
    // Lange Fristen (1.189.0): die Zeiten der Zeitleiste stehen in höchstens zwei Einheiten ("1 T 10 h" statt "34 h 17 min 9 s") und ragen nie über ihre Spalte in die Symbole
    const flow = await s.ev("const els=[...r.querySelectorAll('#ag-group .ag-dl-flt')].filter((e) => e.innerText.trim()); return { texts: els.map((e) => e.innerText.trim()), fit: els.every((e) => e.scrollWidth <= e.clientWidth + 1) }");
    check(`${tag}: Frist 30 Tage: die Zeiten der Zeitleiste sind kurz (Tage und Stunden) und passen in ihre Spalte`, flow.fit && flow.texts.length >= 3 && flow.texts.every((x) => !/\bs$/.test(x) && x.split(" ").length <= 4) && flow.texts.some((x) => /\b(T|d)\b/.test(x)), JSON.stringify(flow));
    await (await s.el('#ag-group input[data-which="fail"]')).fill("15");
    n0 = await note();
    check(`${tag}: Frist 15 Tage bei "monatlich": gültig (bis 1.188.2 ungültig), kein Hinweis`, n0.save && !n0.bad && !n0.gap, JSON.stringify(n0));
    await (await s.el('#ag-group input[data-which="fail"]')).fill("2");
    n0 = await note();
    check(`${tag}: Frist 2 Tage: gültig, Speichern frei, kein Hinweis`, n0.save && !n0.bad && !n0.gap, JSON.stringify(n0));
    // ----- Expertenmodus (1.108.0, Wunsch des Nutzers 2026-11-30): Schalter unten links in der Fusszeile; eigene Wartezeiten ersetzen den Text zwischen den Stufen; Fehler rot, nie still gekürzt -----
    // Stand hier: Frist 2 Tage, erneut versuchen an (3 Mal), Stufen 1, 2 und 3 -> automatisch Runde 12 h, Wartezeiten 3 h, 3 h, 6 h
    const ex = (js) => s.ev(`const d=r.getElementById('ag-group'); ${js}`);
    check(`${tag}: ohne Expertenmodus gibt es keine Zeile "Anzahl Wiederholungen"; es gelten immer 20 Wiederholungen, gleichmässig über die Frist verteilt (Zeitleiste nennt 20, 2 Tage / 21)`, await s.ev("const d=r.getElementById('ag-group'); const a=d.querySelector('.ag-dl-fl.again').innerText; return !d.querySelector('input[data-grp=dl-count]') && /20/.test(a) && /2 h 17 min|2 h 18 min|2 h 17/.test(a)"));
    check(`${tag}: Expertenmodus: der Schalter steht in der festen Fusszeile ganz links vor "${t.expert}" (nie im Formular), aus; noch keine Felder zwischen den Stufen`, await ex(`const f=d.querySelector('.ag-dlg-btns .ag-dl-expfoot'); const sw=f && f.querySelector('[data-grp=dl-expert]'); const cancel=d.querySelector('.ag-dlg-btns [data-grp=form-close]'); return !!sw && sw.getAttribute('aria-checked') === 'false' && f.innerText.includes(${JSON.stringify(t.expert)}) && sw.getBoundingClientRect().right <= f.querySelector('span').getBoundingClientRect().left && (f.getBoundingClientRect().right <= cancel.getBoundingClientRect().left || f.getBoundingClientRect().bottom <= cancel.getBoundingClientRect().top) && !d.querySelector('.ag-dl-fields [data-grp=dl-expert]') && !d.querySelector('.ag-dl-then.ex') && !d.querySelector('.ag-dl-restart')`));
    await s.tap('#ag-group [data-grp="dl-expert"]');
    check(`${tag}: Expertenmodus an: zwei Felder in den Pfeilen (nach Stufe 1 und 2) und eines "von vorne beginnen" unter den Stufen, mit Pfeil nach oben; vorbelegt mit dem, was die Automatik tat (20 Wiederholungen: 34 min, 34 min, 69 min); die Zeile "Anzahl Wiederholungen" (20) erscheint`, await ex(`const v=(k) => d.querySelector('input[data-which="w'+k+'"]').value + ' ' + d.querySelector('select[data-which="w'+k+'"]').value; return d.querySelectorAll('.ag-dl-then.ex').length === 2 && !!d.querySelector('.ag-dl-restart .ag-dl-loop svg') && v(1) === '34 minutes' && v(2) === '34 minutes' && v(3) === '69 minutes' && d.querySelector('input[data-grp=dl-count]').value === '20' && !d.querySelector('[data-grp=save]').disabled`));
    check(`${tag}: Expertenmodus: ohne Problem ist von der roten Meldung nichts zu sehen (auch kein Warnsymbol ohne Text)`, await ex("const p=d.querySelector('.ag-dl-problem'); return p.hidden && getComputedStyle(p).display === 'none'"));
    check(`${tag}: Expertenmodus: die Zeile der Wiederholungen liest sich "${t.max} [20] ${t.times}": die Beschriftung steht auch auf dem Handy rechtsbündig neben dem Feld (nie darüber), nichts ist abgeschnitten, das Feld beginnt am selben linken Rand wie das der Frist`, await ex(`const row=d.querySelector('input[data-grp=dl-count]').closest('.ag-dl-frow'); const l=row.querySelector('.ag-dl-lab'), i=row.querySelector('input'), u=row.querySelector('.ag-dl-unitw'), f=d.querySelector('input[data-which=fail]'); const b=(e) => e.getBoundingClientRect(); const mid=(e) => b(e).top + b(e).height / 2; return l.innerText.trim() === ${JSON.stringify(t.max)} && u.innerText.trim() === ${JSON.stringify(t.times)} && b(l).right <= b(i).left && l.scrollWidth <= l.clientWidth + 1 && Math.abs(mid(l) - mid(i)) < 8 && Math.abs(mid(u) - mid(i)) < 8 && b(u).left >= b(i).right && Math.abs(b(i).left - b(f).left) < 1`));
    for (const [k, hours] of [[1, 3], [2, 3], [3, 6]]) {
      await (await s.el(`#ag-group select[data-which="w${k}"]`)).selectOption("hours");
      await (await s.el(`#ag-group input[data-which="w${k}"]`)).fill(String(hours));
    }
    await (await s.el('#ag-group input[data-grp="dl-count"]')).fill("3");
    check(`${tag}: Expertenmodus: die Felder sind ausgerichtet wie die übrigen (176 px, rechter Rand wie die Frist, Zahlfeld 72 px, gleicher linker Rand wie das Zahlfeld der Frist)`, await ex(`const w=(e) => e.getBoundingClientRect(); const fail=d.querySelector('input[data-which="fail"]'); return [1,2,3].every((k) => { const i=d.querySelector('input[data-which="w'+k+'"]'); const fc=i.closest('.ag-dl-fc'); return Math.abs(w(fc).width-176) < 1.5 && Math.abs(w(fc).right-w(fail.closest('.ag-dl-fc')).right) < 1 && Math.abs(w(i).width-72) < 1.5 && Math.abs(w(i).left-w(fail).left) < 1; })`));
    check(`${tag}: Expertenmodus: die Zeitleiste rechnet mit den eigenen Zeiten (Stufe 2 nach 3 h, Stufe 3 nach 6 h)`, await ex("const t=[...d.querySelectorAll('.ag-dl-fl .ag-dl-flt')].map((x) => x.innerText.trim()).join('|'); return /3 h/.test(t) && /6 h/.test(t)"));
    await (await s.el('#ag-group select[data-which="w1"]')).selectOption("days");
    await (await s.el('#ag-group input[data-which="w1"]')).fill("3");
    check(`${tag}: Expertenmodus: Stufe 1 wartet 3 Tage bei 2 Tagen Frist: rote Meldung (Stufe 2 begänne nach der Frist), Speichern gesperrt, nichts wird still gekürzt`, await ex("const p=d.querySelector('.ag-dl-problem'); return !p.hidden && p.innerText.trim().length > 20 && d.querySelector('[data-grp=save]').disabled"));
    check(`${tag}: Expertenmodus: zur roten Meldung gehört eine Pille mit dem berechneten Maximum für die Wartezeit nach Stufe 1 (3 h und 45 h passen nicht, Stufe 2 und 3 brauchen zusammen 3 h: 44 h 59 min)`, await ex("const f=d.querySelector('.ag-dl-problem .ag-dl-fix'); return !!f && f.classList.contains('ag-chip') && /44 h 59/.test(f.innerText)"));
    await s.tap('#ag-group .ag-dl-fix');
    check(`${tag}: ein Klick auf die Pille übernimmt das Maximum: Feld 2699 Minuten, die Meldung über zu lange Wartezeiten ist weg (es bleibt höchstens die über die Wiederholungen: ein Durchlauf dauert jetzt 54 h)`, await ex("const p=d.querySelector('.ag-dl-problem'); return d.querySelector('input[data-which=w1]').value === '2699' && d.querySelector('select[data-which=w1]').value === 'minutes' && !/Wartezeiten sind länger|waits are longer/.test(p.innerText)"));
    await (await s.el('#ag-group select[data-which="w1"]')).selectOption("hours");
    await (await s.el('#ag-group input[data-which="w1"]')).fill("3");
    check(`${tag}: Expertenmodus: wieder 3 Stunden: Meldung weg, Speichern frei`, await ex("return d.querySelector('.ag-dl-problem').hidden && !d.querySelector('[data-grp=save]').disabled"));
    await (await s.el('#ag-group input[data-grp="dl-count"]')).fill("5");
    check(`${tag}: Expertenmodus: 5 Wiederholungen zu 12 Stunden passen nicht in 2 Tage: rote Meldung, Speichern gesperrt`, await ex("const p=d.querySelector('.ag-dl-problem'); return !p.hidden && /5/.test(p.innerText) && d.querySelector('[data-grp=save]').disabled"));
    check(`${tag}: Expertenmodus: die Pille nennt das Maximum der Wiederholungen (3: 3 x 12 h = 36 h, 4 x 12 h wären 48 h), ein Klick setzt es, die Meldung verschwindet`, await ex("const f=d.querySelector('.ag-dl-problem .ag-dl-fix'); return !!f && /3/.test(f.innerText)") && (await s.tap('#ag-group .ag-dl-fix'), await ex("return d.querySelector('input[data-grp=dl-count]').value === '3' && d.querySelector('.ag-dl-problem').hidden && !d.querySelector('[data-grp=save]').disabled")));
    await (await s.el('#ag-group input[data-grp="dl-count"]')).fill("3");
    await (await s.el('#ag-group input[data-which="w2"]')).fill("0");
    check(`${tag}: Expertenmodus: Zeit 0: Feld rot, Speichern gesperrt`, await ex("return d.querySelector('input[data-which=w2]').closest('.ag-dl-fc').classList.contains('bad') && d.querySelector('[data-grp=save]').disabled"));
    await (await s.el('#ag-group input[data-which="w2"]')).fill("3");
    await s.tap('#ag-group [data-grp="dl-repeat"]');
    check(`${tag}: Expertenmodus ohne "erneut versuchen": das Feld "von vorne beginnen" entfällt, die beiden Felder zwischen den Stufen bleiben`, await ex("return !d.querySelector('.ag-dl-restart') && d.querySelectorAll('.ag-dl-then.ex').length === 2"));
    await s.tap('#ag-group [data-grp="dl-repeat"]');
    await s.tap('#ag-group [data-grp="dl-stage"][data-stage="2"]');
    check(`${tag}: Expertenmodus mit Stufen 1 und 3: ein Feld zwischen den Stufen und das Feld "von vorne beginnen"`, await ex("return d.querySelectorAll('.ag-dl-then.ex').length === 1 && !!d.querySelector('.ag-dl-restart') && d.querySelectorAll('.ag-dl-fields input[data-which^=w]').length === 2"));
    await s.tap('#ag-group [data-grp="dl-stage"][data-stage="2"]');
    await s.tap('#ag-group [data-grp="dl-expert"]');
    check(`${tag}: Expertenmodus aus: keine Felder mehr, der Text "Keine Antwort nach … Dann weiter mit" ist zurück, Speichern frei`, await ex("return !d.querySelector('.ag-dl-then.ex') && !d.querySelector('.ag-dl-restart') && d.querySelectorAll('.ag-dl-then small').length === 2 && !d.querySelector('[data-grp=save]').disabled"));
    await s.tap('#ag-group [data-grp="dl-expert"]');
    check(`${tag}: Expertenmodus wieder an: die zuletzt eingestellten Zeiten sind noch da (3 Stunden, 3 Stunden, 6 Stunden)`, await ex("const v=(k) => d.querySelector('input[data-which=\"w'+k+'\"]').value + ' ' + d.querySelector('select[data-which=\"w'+k+'\"]').value; return v(1) === '3 hours' && v(2) === '3 hours' && v(3) === '6 hours'"));
    // Erneut versuchen (1.104.0, Wunsch des Nutzers 2026-11-29): Schalter und Anzahl, die Anzahl steht allein in einer eigenen Zeile; der Abstand ist immer automatisch
    check(`${tag}: "${t.repeat}": Schalter links an, die Anzahl 3 ist so gross wie das Zahlfeld der Frist (72 px) und steht genau darunter (gleicher linker Rand); keine Einheit`, await s.ev("const d=r.getElementById('ag-group'); const sw=d.querySelector('[data-grp=dl-repeat]'); const n=d.querySelector('input[data-grp=dl-count]'); const f=d.querySelector('input[data-which=fail]'); const b=(e) => e.getBoundingClientRect(); const tx=d.querySelector('.ag-dl-rep .ag-dl-sttx'); return sw.classList.contains('on') && b(sw).right <= b(tx).left && Math.abs(b(n).width - 72) < 1.5 && Math.abs(b(n).width - b(f).width) < 1.5 && Math.abs(b(n).left - b(f).left) < 1 && !d.querySelector('.ag-dl-rep select')"));
    await (await s.el('#ag-group input[data-grp="dl-count"]')).fill("0");
    check(`${tag}: Anzahl 0: Feld rot, Speichern gesperrt; 501 ebenso`, await s.ev("const d=r.getElementById('ag-group'); return d.querySelector('input[data-grp=dl-count]').closest('.ag-dl-pair').classList.contains('bad') && d.querySelector('[data-grp=save]').disabled") && (await (await s.el('#ag-group input[data-grp="dl-count"]')).fill("501"), await s.ev("return r.querySelector('#ag-group [data-grp=save]').disabled")));
    await (await s.el('#ag-group input[data-grp="dl-count"]')).fill("2");
    check(`${tag}: Anzahl 2 (nur im Expertenmodus): gültig; die Zeitleiste nennt "bis zu 2 Mal"`, await s.ev("const d=r.getElementById('ag-group'); return !d.querySelector('[data-grp=save]').disabled && /2/.test(d.querySelector('.ag-dl-fl.again').innerText)"));
    const spread = await s.ev("const d=r.getElementById('ag-group'); return { text: d.querySelector('.ag-dl-fl.again').innerText, times: [...d.querySelectorAll('.ag-dl-fl .ag-dl-flt')].map((x) => x.innerText.trim()).join('|') }");
    check(`${tag}: Expertenmodus: ein Durchlauf dauert 12 Stunden (3 h + 3 h + 6 h), die Zeitleiste sagt "alle 12 h" und Stufe 2 beginnt nach 3 h, Stufe 3 nach 6 h`, / 12 h/.test(spread.text) && /3 h\|.*6 h/.test(spread.times), JSON.stringify(spread));
    await s.tap('#ag-group [data-grp="dl-repeat"]');
    check(`${tag}: Schalter aus: die Anzahl verschwindet, die Zeitleiste sagt "${t.noAgain}", Speichern bleibt frei`, await s.ev("const d=r.getElementById('ag-group'); return !d.querySelector('input[data-grp=dl-count]') && !d.querySelector('[data-grp=save]').disabled && d.querySelector('.ag-dl-fl.again').innerText.trim().length > 0 && !/\\d+ (Mal|times)/.test(d.querySelector('.ag-dl-fl.again').innerText)"));
    await s.tap('#ag-group [data-grp="dl-stage"][data-stage="3"]');
    // ----- Stufe 1 bis zur nächsten Stufe erneut senden (2.14.0, Wunsch des Nutzers 2026-12-13): Schalter unter der Wartezeit nach Stufe 1, erst an der Abstand -----
    // Stand hier: Expertenmodus, Stufen 1 und 2, Wartezeit nach Stufe 1: 3 Stunden, Frist 2 Tage, erneut versuchen aus
    check(`${tag}: 2.14.0: unter der Wartezeit nach Stufe 1 steht der Schalter "Stufe 1 bis dahin wiederholen" (aus, links vor dem Text), noch ohne Abstand`, await ex("const sw=d.querySelector('.ag-dl-then.ex .ag-dl-thencol [data-grp=dl-again]'); const w1=d.querySelector('input[data-which=w1]'); const tx=sw && sw.closest('.ag-dl-again').querySelector('.ag-dl-sttx'); return !!sw && sw.getAttribute('aria-checked') === 'false' && !d.querySelector('input[data-which=again]') && w1.getBoundingClientRect().bottom <= sw.getBoundingClientRect().top + 1 && sw.getBoundingClientRect().right <= tx.getBoundingClientRect().left"));
    await s.tap('#ag-group [data-grp="dl-again"]');
    check(`${tag}: 2.14.0: an: der Abstand erscheint (1 Tag); er ist nicht kürzer als die Wartezeit (3 h): rote Meldung ohne Vorschlag, Speichern gesperrt`, await ex("const p=d.querySelector('.ag-dl-problem'); return d.querySelector('input[data-which=again]').value === '1' && d.querySelector('select[data-which=again]').value === 'days' && !p.hidden && !p.querySelector('.ag-dl-fix') && d.querySelector('[data-grp=save]').disabled"));
    await (await s.el('#ag-group select[data-which="again"]')).selectOption("hours");
    check(`${tag}: 2.14.0: alle 1 Stunde bei 3 Stunden Wartezeit: Meldung weg, Speichern frei, die Zeitleiste nennt "alle 1 h, noch 2 Mal" direkt nach Stufe 1`, await ex("const rows=[...d.querySelectorAll('.ag-dl-fl')]; const i=rows.findIndex((x) => x.classList.contains('again1')); return d.querySelector('.ag-dl-problem').hidden && !d.querySelector('[data-grp=save]').disabled && i > 0 && rows[i - 1].classList.contains('s1') && /1 h/.test(rows[i].innerText) && /\\b2\\b/.test(rows[i].innerText)"));
    await (await s.el('#ag-group select[data-which="again"]')).selectOption("minutes");
    await (await s.el('#ag-group input[data-which="again"]')).fill("30");
    check(`${tag}: 2.14.0: alle 30 Minuten (unter 1 Stunde): Feld rot, Speichern gesperrt; darunter rot der erlaubte Bereich (2.15.0: 1 Stunde bis 365 Tage)`, await ex("const f=d.querySelector('input[data-which=again]'); const n=f.closest('.ag-dl-frow').nextElementSibling; return f.closest('.ag-dl-fc').classList.contains('bad') && d.querySelector('[data-grp=save]').disabled && n.classList.contains('ag-dl-range') && !n.hidden && /365/.test(n.innerText) && /(1 Stunde|1 hour)/.test(n.innerText)"));
    await (await s.el('#ag-group input[data-which="again"]')).fill("60");
    // Täglich und Frist 2 Tage: die Frist ist länger als der Abstand, der orange Hinweis erscheint
    await (await s.el('#ag-group select[data-grp="dl-rhythm"]')).selectOption("daily");
    check(`${tag}: 2.15.0: der orange Hinweis nennt Frist (2 Tage) und Abstand (1 Tag) und verweist auf "So läuft es ab"; der rote Bereichshinweis ist weg (60 Minuten gültig)`, await ex("const g=d.querySelector('.ag-dl-failgap'); const n=d.querySelector('input[data-which=again]').closest('.ag-dl-frow').nextElementSibling; return !!g && /2 (Tage|days)/.test(g.innerText) && /1 (Tag|day)/.test(g.innerText) && /(So läuft es ab|How it works)/.test(g.innerText) && n.hidden"));
    await (await s.el('#ag-group select[data-grp="dl-rhythm"]')).selectOption("monthly");
    check(`${tag}: 2.14.0: alle 60 Minuten: gültig`, await ex("return !d.querySelector('input[data-which=again]').closest('.ag-dl-fc').classList.contains('bad') && !d.querySelector('[data-grp=save]').disabled"));
    await s.tap('#ag-group [data-grp="dl-stage"][data-stage="2"]');
    check(`${tag}: 2.15.0: nur Stufe 1 gewählt: der Schalter bleibt und heisst "bis zum Ausfall", die Zeitleiste wiederholt bis zum Ausfall und hat keine Zeile "nur noch warten"`, await ex("const sw=d.querySelector('[data-grp=dl-again][data-stage=\"1\"]'); const t=sw && sw.closest('.ag-dl-again').innerText; const row=d.querySelector('.ag-dl-fl.again1'); return !!sw && /(Ausfall|failed)/.test(t) && !!row && /(Ausfall|failed)/.test(row.innerText) && !d.querySelector('.ag-dl-fl.idle') && !d.querySelector('[data-grp=save]').disabled"));
    await s.tap('#ag-group [data-grp="dl-stage"][data-stage="2"]');
    check(`${tag}: 2.14.0: Stufe 2 wieder an: der Schalter von Stufe 1 heisst wieder "bis zur nächsten Stufe", noch an, mit 60 Minuten`, await ex("const sw=d.querySelector('[data-grp=dl-again][data-stage=\"1\"]'); return !!sw && sw.getAttribute('aria-checked') === 'true' && /(nächsten Stufe|next stage)/.test(sw.closest('.ag-dl-again').innerText) && d.querySelector('input[data-which=again]').value === '60'"));
    // ----- Stufe 2 wiederholen (2.15.0, Wunsch des Nutzers 2026-12-14): Stufe 2 ist die letzte, ohne Neubeginn: bis zum Ausfall -----
    check(`${tag}: 2.15.0: unter den Stufen steht der Schalter "Stufe 2 bis zum Ausfall wiederholen" (aus), mit dem Hinweis, dass die Meldung die vorige ersetzt`, await ex("const sw=d.querySelector('.ag-dl-tail [data-grp=dl-again][data-stage=\"2\"]'); return !!sw && sw.getAttribute('aria-checked') === 'false' && /(Ausfall|failed)/.test(sw.closest('.ag-dl-again').innerText) && /(ersetzt|replaces)/.test(sw.closest('.ag-dl-again').innerText)"));
    // 2.16.0 (Wunsch des Nutzers 2026-12-14): drei Abschnitte mit Titel; "Ausfall gilt nach" im eigenen Abschnitt, nie in der Spalte einer Stufe; die Wiederholung
    // von Stufe 2 steht direkt unter Stufe 2 (vor der ausgeschalteten Push-Aktion), ihre Linie ohne Pfeilspitze
    check(`${tag}: 2.16.0: drei Abschnitte (${lang === "de" ? "Zeitplan, Stufen, Ausfall" : "Schedule, Stages, Failure"}); "Ausfall gilt nach" steht unter dem Titel "${lang === "de" ? "Ausfall" : "Failure"}" nach "erneut versuchen", nicht eingerückt`, await ex(`const h=[...d.querySelectorAll('.ag-dl-fields > .ag-dl-sect')]; const f=d.querySelector('input[data-which=fail]'); const rep=d.querySelector('[data-grp=dl-repeat]'); const b=(e) => e.getBoundingClientRect();
      const rows=[...d.querySelectorAll('.ag-dl-fields > .ag-dl-frow')]; const fr=f.closest('.ag-dl-frow');
      return h.map((x) => x.textContent.trim()).join('|') === ${JSON.stringify(lang === "de" ? "Zeitplan|Stufen|Ausfall" : "Schedule|Stages|Failure")} && b(h[2]).bottom <= b(f).top && b(rep).bottom <= b(h[2]).top && !f.closest('.ag-dl-thencol') && rows.includes(fr) && Math.abs(b(fr).left - b(rows[0]).left) < 1`));
    check(`${tag}: 2.16.0: "Stufe 2 bis zum Ausfall wiederholen" steht direkt unter Stufe 2 und über der Push-Aktion; die Linie hat keine Pfeilspitze`, await ex(`const tl=d.querySelector('.ag-dl-stages .ag-dl-tail'); const st=[...d.querySelectorAll('.ag-dl-stages > .ag-dl-stage')]; const b=(e) => e.getBoundingClientRect();
      return !!tl && !!tl.querySelector('[data-grp=dl-again][data-stage="2"]') && b(st[1]).bottom <= b(tl).top + 1 && b(tl).bottom <= b(st[2]).top + 1 && getComputedStyle(tl.querySelector('.ag-dl-thenln'), '::after').display === 'none'`));
    await s.tap('#ag-group [data-grp="dl-again"][data-stage="2"]');
    await (await s.el('#ag-group select[data-which="again2"]')).selectOption("days");
    await (await s.el('#ag-group input[data-which="again2"]')).fill("2");
    check(`${tag}: 2.15.0: Stufe 2 alle 2 Tage bei 2 Tagen Frist: rote Meldung nennt Stufe 2, den Abstand und die Zeit bis zum Ausfall (1 T 21 h), ohne Vorschlag; Speichern gesperrt`, await ex("const p=d.querySelector('.ag-dl-problem'); return !p.hidden && /2/.test(p.innerText) && /(Ausfall|failed)/.test(p.innerText) && /1 (T|d) 21 h/.test(p.innerText) && !p.querySelector('.ag-dl-fix') && d.querySelector('[data-grp=save]').disabled"));
    await (await s.el('#ag-group select[data-which="again2"]')).selectOption("hours");
    await (await s.el('#ag-group input[data-which="again2"]')).fill("6");
    check(`${tag}: 2.15.0: Stufe 2 alle 6 Stunden: gültig; die Zeitleiste sagt nach Stufe 2 "alle 6 h erneut bis zum Ausfall: noch 7 Mal" und hat keine Zeile "nur noch warten"`, await ex("const rows=[...d.querySelectorAll('.ag-dl-fl')]; const i=rows.findIndex((x) => x.classList.contains('s2')); const row=rows[i + 1]; return d.querySelector('.ag-dl-problem').hidden && !d.querySelector('[data-grp=save]').disabled && !!row && row.classList.contains('again1') && /6 h/.test(row.innerText) && /\\b7\\b/.test(row.innerText) && /(Ausfall|failed)/.test(row.innerText) && !d.querySelector('.ag-dl-fl.idle')"));
    await s.tap('#ag-group [data-grp="save"]');
    check(`${tag}: 2.14.0: Speichern sendet "again" mit Schalter und Abstand (60 Minuten) und "again2" (6 Stunden)`, await s.waitFor("return !r.getElementById('ag-group').open") && await s.sim("const c=window.__dl.calls.filter((x) => x.type === 'alarmageddon/save_delivery').at(-1); return JSON.stringify(c.config.again) === JSON.stringify({ enabled: true, every: { value: 60, unit: 'minutes' } }) && JSON.stringify(c.config.again2) === JSON.stringify({ enabled: true, every: { value: 6, unit: 'hours' } })"));
    check(`${tag}: Speichern sendet save_delivery nur mit der Prüfung (kein update_group), Frist 2 Tage, erneut versuchen aus (Anzahl 2), Expertenmodus mit nur der Zeit nach Stufe 1 (3 Stunden), Stufen 1 und 2`, await s.waitFor("return !r.getElementById('ag-group').open") && await s.sim("const c=window.__dl.calls.filter((x) => x.type === 'alarmageddon/save_delivery').at(-1); return c && c.service === 'notify.alle_handys' && c.config.enabled && c.config.fail_after.value === 2 && c.config.fail_after.unit === 'days' && c.config.repeat.enabled === false && c.config.repeat.count === 2 && c.config.expert === true && JSON.stringify(c.config.wait_after) === JSON.stringify({ 1: { value: 3, unit: 'hours' } }) && !('retry' in c.config) && c.config.stages.join() === '1,2'"));

    // ----- Verlauf: Bausteine der Sensoransicht wie das Protokoll der HealthCheck-Dienste -----
    await s.tap('#ag-grouplist tr[data-group=\"g_familie\"] [data-grp=\"dl-open\"]');
    check(`${tag}: Verlauf: Kopf mit Gruppenname und Auswahl, Zustand, Play und Stift, drei Kacheln (${t.tabs.join(", ")}), sieben Zeiträume`, await s.waitFor(`const d=r.getElementById('ag-dlview'); const tabs=[...d.querySelectorAll('.ag-sv-tiles .ag-sv-tile small')].map((x) => x.textContent.trim()); return d.open && !!d.querySelector('.ag-sv-head .ag-hl-pick') && d.querySelector('.ag-sv-head').innerText.includes('Familie') && !!d.querySelector('.ag-sv-pill') && !!d.querySelector('[data-sv=\"dl-test\"]') && !!d.querySelector('[data-sv=\"dl-edit\"]') && tabs.join('|') === ${JSON.stringify(t.tabs.join("|"))} && d.querySelectorAll('.ag-sv-range button').length === 7`));
    check(`${tag}: Verlauf: oben rechts trägt der Test dasselbe grüne Häkchen wie in der Liste, kein Play-Symbol, davor nichts, danach der Stift`, await s.ev(`const d=r.getElementById('ag-dlview'); const b=[...d.querySelectorAll('.ag-hl-acts > .ag-iconbtn')]; const p=b[0]?.querySelector('path')?.getAttribute('d'); return b.length === 2 && b[0].dataset.sv === 'dl-test' && b[1].dataset.sv === 'dl-edit' && p === ${JSON.stringify(PATH_CHECK)} && p !== ${JSON.stringify(PATH_PLAY)} && !d.querySelector('.ag-hl-acts [d=${JSON.stringify(PATH_PLAY)}]')`));
    check(`${tag}: Verlauf: rechts neben dem Zustand steht "${t.nextRun}" mit Wochentag, Datum und Uhrzeit; eine Zeile hoch, innerhalb des Fensters, auf dem Handy unter dem Zustand und den runden Knöpfen`, await s.ev(`const d=r.getElementById('ag-dlview'); const n=d.querySelector('.ag-dl-nextrun'); const p=d.querySelector('.ag-sv-head .ag-sv-pill'); if (!n || !p) return false; const a=n.getBoundingClientRect(), b=p.getBoundingClientRect(), w=d.getBoundingClientRect(), k=d.querySelector('.ag-hl-acts').getBoundingClientRect(); return n.innerText.startsWith(${JSON.stringify(t.nextRun)}) && /\\d{1,2}:\\d{2}/.test(n.innerText) && a.height < 24 && a.left >= 0 && a.right <= w.right && (a.left >= b.right - 1 || a.top >= b.bottom - 1) && (a.right <= k.left + 1 || a.top >= k.bottom - 1)`));
    // Prüfung nach Zeitplan (Meldung des Nutzers 2026-11-30): ohne Knopfdruck ändert sich der Zustand auf dem Server; der offene Verlauf folgt beim nächsten Abruf, Kopf und Knopf mit
    await s.sim("window.__dl.running['notify.familie'] = true");
    await s.ev("return r.host._fetch().then(() => true)");
    check(`${tag}: Prüfung nach Zeitplan beginnt: der Kopf des offenen Verlaufs zeigt "Wird geprüft" und der Knopf ist rot (Stopp), ohne dass jemand etwas drückt`, await s.waitFor("const d=r.getElementById('ag-dlview'); return /Wird geprüft|Checking/.test(d.querySelector('.ag-sv-pill').innerText) && d.querySelector('[data-sv=\"dl-test\"]').classList.contains('ag-running')"));
    await s.sim("window.__dl.running['notify.familie'] = false; window.__dl.last['notify.familie'] = new Date().toISOString()");
    check(`${tag}: Prüfung nach Zeitplan endet: der Kopf folgt von selbst (alle 3 Sekunden, solange sie lief), die Marke "Wird geprüft" ist weg, der Knopf wieder das Häkchen`, await s.waitFor("const d=r.getElementById('ag-dlview'); return !/Wird geprüft|Checking/.test(d.querySelector('.ag-sv-pill').innerText) && !d.querySelector('[data-sv=\"dl-test\"]').classList.contains('ag-running')", 9000));
    check(`${tag}: Verlauf: Kennzahlen, Raster mit einer Zeile je Gerät und fünf Einträge in der Legende (kein "Test")`, await s.waitFor("const d=r.getElementById('ag-dlview'); return d.querySelectorAll('.ag-sv-kpi').length >= 3 && d.querySelectorAll('.ag-sv-chart .ag-dl-c').length >= 14 && d.querySelectorAll('.ag-sv-legend i').length === 5 && !/Test/.test(d.querySelector('.ag-sv-legend').innerText)"));
    check(`${tag}: das Raster zeigt die Stufen in ihren Farben (grün, blau, orange, rot; ein Test hat nie eine eigene Farbe) und kein Name ist abgeschnitten`, await s.ev("const d=r.getElementById('ag-dlview'); const fills=new Set([...d.querySelectorAll('.ag-sv-chart .ag-dl-c')].map((c) => c.getAttribute('class').split(' ')[1])); const labels=[...d.querySelectorAll('.ag-sv-chart text')].map((x) => x.textContent); return ['s1','s2','s3','fail'].every((k) => fills.has(k)) && !fills.has('test') && labels.includes('leo') && labels.includes('partnerin')"));
    // Tabs und Zeitraum gleiten (Kapsel am gewählten Knopf, wie überall)
    check(`${tag}: die Reiter und der Zeitraum sind Reiterleisten mit gleitender Kapsel (data-seg), der gewählte Knopf trägt "on"`, await s.ev("const d=r.getElementById('ag-dlview'); return ['sv-tabs','sv-range'].every((k) => !!d.querySelector('[data-seg=' + k + ']')) && !d.querySelector('[data-seg=sv-panes]') && d.querySelector('.ag-sv-range .on').dataset.hours === '168'"));
    await s.tap('#ag-dlview [data-sv=\"range\"][data-hours=\"720\"]');
    check(`${tag}: Zeitraum 30 Tage: mehr Zellen, die Zahl neben "${t.notable}" folgt dem Zeitraum (26 Prüfungen in der Liste)`, await s.waitFor("const d=r.getElementById('ag-dlview'); const n=d.querySelector('.ag-sv-chips .ag-sv-n'); return d.querySelectorAll('.ag-sv-chart .ag-dl-c').length >= 60 && n && n.innerText.trim() === '26' && d.querySelectorAll('.ag-sv-table tbody tr:not(.day)').length === 26"));
    // Die Liste scrollt, der Kopf bleibt stehen (Vorgabe: nur die Zeilen scrollen)
    // Feines Raster wie beim HealthCheck (1.105.0, Wunsch des Nutzers 2026-11-30): je Zeitraum mehr Zellen, damit auch minütliche Prüfungen zu sehen sind (zwei Geräte, also je zweimal so viele Rechtecke)
    for (const [hours, cells] of [[3, 36], [12, 48], [24, 48], [168, 168], [720, 120]]) {
      await s.tap(`#ag-dlview [data-sv=\"range\"][data-hours=\"${hours}\"]`);
      check(`${tag}: Raster ${hours} Stunden: ${cells} Zellen je Gerät`, await s.waitFor(`const d=r.getElementById('ag-dlview'); return d.querySelectorAll('.ag-sv-chart .ag-dl-c').length === ${cells * 2}`));
    }
    check(`${tag}: die Zelle nennt bei 30 Tagen Tag und Uhrzeit (die Zellen sind kürzer als ein Tag)`, await s.ev("const d=r.getElementById('ag-dlview'); return /\\d{1,2}[:.]\\d{2}/.test(d.querySelector('.ag-sv-chart .ag-dl-c title').textContent)"));
    // Eine Liste statt zwei Reiter (1.104.0): die Pille blendet normale Prüfungen aus; ein Test ist nie auffällig, nur weil er ein Test ist
    check(`${tag}: keine Reiter "Ereignisse"/"Alle Prüfungen" mehr, dafür die Pille "${t.notable}" (aus) und keine Spalte "Auslöser" und nie ein Wort "Test" in der Liste`, await s.ev("const d=r.getElementById('ag-dlview'); const pill=d.querySelector('[data-sv=\"notable\"]'); return !d.querySelector('[data-sv=\"pane\"]') && pill && !pill.classList.contains('on') && !/Auslöser|Trigger/.test(d.querySelector('.ag-sv-table thead').innerText) && !/\\bTest\\b/.test(d.querySelector('.ag-sv-table').innerText)"));
    await s.tap('#ag-dlview [data-sv=\"notable\"]');
    check(`${tag}: "${t.notable}": nur ausgefallene und mit Stufe 2 oder 3 bestätigte Prüfungen (7), die Zahl folgt; nochmal tippen zeigt wieder alle 26`, await s.waitFor("const d=r.getElementById('ag-dlview'); const rows=[...d.querySelectorAll('.ag-sv-table tbody tr:not(.day)')]; return rows.length === 7 && d.querySelector('.ag-sv-chips .ag-sv-n').innerText.trim() === '7' && d.querySelector('[data-sv=\"notable\"]').classList.contains('on') && rows.every((x) => /fail|s2|s3/.test(x.dataset.kind))"));
    // Review 2026-12-14 (PMISC-2): ist die Liste gekürzt (der Server schickt höchstens 300 neueste), zählt "Nur Auffälliges" trotzdem alle auffälligen
    // im Zeitraum (notable_total) und sagt, dass ältere fehlen
    await s.sim("window.__dlCallsMax = 6; return 1");
    await s.ev("return r.host.groups.view.load().then(() => 1)");
    const cut = await s.ev("const d=r.getElementById('ag-dlview'); return { n: d.querySelector('.ag-sv-chips .ag-sv-n').innerText.trim(), rows: d.querySelectorAll('.ag-sv-table tbody tr:not(.day)').length, note: [...d.querySelectorAll('.ag-sv-note')].map((x) => x.innerText).join('|') }");
    check(`${tag}: "${t.notable}" bei gekürzter Liste: die Zahl nennt alle 7 auffälligen, der Hinweis sagt, wie viele gezeigt sind`, cut.n === "7" && cut.rows < 7 && /7/.test(cut.note), JSON.stringify(cut));
    await s.sim("window.__dlCallsMax = 0; return 1");
    await s.ev("return r.host.groups.view.load().then(() => 1)");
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
    check(`${tag}: Reiter "${t.tabs[2]}": je Gerät eine Karte mit Name und Dienst zum Kopieren; nie eine Adresse oder ein Schlüssel`, await s.ev(`const d=r.getElementById('ag-dlview'); const text=d.innerText; return d.querySelectorAll('.ag-sv-dcard').length === 2 && d.querySelectorAll('.ag-copy').length === 4 && !/https?:|probe|token/i.test(text) && [...d.querySelectorAll('.ag-copy')].some((b) => b.dataset.value === 'notify.mobile_app_leo')`));
    await s.tap('#ag-dlview [data-sv=\"menu\"]');
    check(`${tag}: Auswahl im Kopf: "${t.all}" und beide Geräte`, await s.ev("const m=r.getElementById('ag-dlview').querySelector('.ag-hl-menu'); return !m.hidden && m.querySelectorAll('.ag-hl-mi').length === 3"));
    await s.tap('#ag-dlview .ag-hl-mi[data-member=\"notify.mobile_app_leo\"]');
    check(`${tag}: ein Gerät gewählt: Titel zeigt es, nur eine Karte im Reiter Gerät`, await s.waitFor("const d=r.getElementById('ag-dlview'); return d.querySelector('.ag-sv-head .ag-hl-pick b').textContent.includes('leo') && d.querySelectorAll('.ag-sv-dcard').length === 1"));
    // Review LOG-32: schnell das andere Gerät und zurück, bevor die Antwort da ist: die späte Antwort des anderen gilt nicht mehr
    await s.waitFor("return r.host.groups.view.loading === false");
    await s.sim("window.__delay = { 'alarmageddon/delivery_history': 600 }; return 1");
    const pick = async (member) => {
      await s.tap('#ag-dlview [data-sv="menu"]');
      await s.tap(`#ag-dlview .ag-hl-mi[data-member="${member}"]`);
    };
    await pick("notify.mobile_app_partnerin");
    await pick("notify.mobile_app_leo");
    await s.page.waitForTimeout(900);
    const late = await s.ev("const v = r.host.groups.view; return { member: v.member, shown: [...new Set((v.data?.calls || []).map((c) => c.m))], busy: v.loading }");
    check(`${tag}: schneller Wechsel zurück: gezeigt werden die Prüfungen des gewählten Geräts, nicht die späte Antwort des anderen`, late.member === "notify.mobile_app_leo" && late.shown.join() === "notify.mobile_app_leo" && late.busy === false, JSON.stringify(late));
    await s.sim("window.__delay = null; return 1");
    if (mobile) check(`${tag}: Handy: das Fenster füllt die Breite, nichts läuft seitlich über`, await s.ev("const d=r.getElementById('ag-dlview'); return d.getBoundingClientRect().width >= 380 && d.scrollWidth <= d.clientWidth + 1"));
    await s.tap("#ag-dlview .ag-dlg-x");
    check(`${tag}: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
// Review 2026-12-14 (PMISC-3): die Zeitleiste rechnet die Wartezeit der letzten Stufe wie der Server (delivery_schedule.wait_after_seconds): eine eigene
// Wartezeit gilt nur, wo ihr Feld zu sehen ist; sonst der automatische Anteil (Stufen 1 und 3, Frist 38 Tage, ohne Wiederholung: Stufe 3 wartet 19 Tage)
{
  const s = await open(browser, { lang: "de" });
  const w = await s.ev(`const g=r.host.groups; const day=86400;
    const c={ enabled: true, rhythm: "monthly", weekday: 6, time: "10:00", stages: [1, 3], fail_after: { value: 38, unit: "days" }, repeat: { enabled: false, count: 3 }, every: { value: 1, unit: "days" }, expert: true,
      wait_after: { 1: { value: 2, unit: "days" }, 3: { value: 33, unit: "days" } }, again: { enabled: false, every: { value: 1, unit: "days" } }, again2: { enabled: false, every: { value: 1, unit: "days" } } };
    const a=g._stageWaits(c); const rep=g._stageWaits({ ...c, repeat: { enabled: true, count: 3 } });
    return { s1: a[1] / day, s3: a[3] / day, r1: rep[1] / day, r3: rep[3] / day }`);
  check("Zeitleiste wie der Server: eigene Wartezeit nur für Stufen mit sichtbarem Feld, sonst der automatische Anteil", w.s1 === 2 && w.s3 === 19 && w.r1 === 2 && w.r3 === 33, JSON.stringify(w));
  await s.ctx.close();
}
await browser.close();
done();
