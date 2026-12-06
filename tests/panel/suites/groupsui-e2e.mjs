// 1.100.0 (Wunsch des Nutzers 2026-11-29): Empfängergruppen. Kapitel ganz oben unter Konfiguration › Meldungen (Zusammenfassung, "Gruppe hinzufügen",
// "Gruppen anzeigen" wie bei Routinen, Tönen und Codes), Fenster mit Suche, Filterpillen und Tabelle (Gruppen von Home Assistant nur lesbar, mit Marke
// und ohne Knöpfe), Formular (Name mit Vorschau des Dienstnamens, Mitglieder), Entfernen mit Rückfrage; im Einrichtungsassistenten (Schritt
// "Meldungen") eine Zeile, die dasselbe Fenster öffnet. Je Sprache, Desktop und Handy.
import { check, done, launch, open } from "../lib.mjs";

const T = {
  de: { title: "Empfängergruppen", none: "Noch keine Gruppen", many: "3 Gruppen", ha: "und 1 weitere von Home Assistant", add: "Gruppe hinzufügen", show: "Gruppen anzeigen", manage: "Gruppen verwalten", recipients: "Standard-Empfänger", filterOwn: "Von Alarmageddon 3", filterHa: "Von Home Assistant 1", badge: "Home Assistant", edit: "Gruppe bearbeiten", rm: "Gruppe entfernen", empty: "Noch keine Gruppen. Lege eine an, um Meldungen an mehrere Handys zugleich zu senden.", taken: "Einen Dienst mit diesem Namen gibt es in Home Assistant schon", noMatch: "Keine Gruppe passt zur Suche.", noMembers: "Keine Mitglieder: diese Gruppe sendet an niemanden." },
  en: { title: "Recipient groups", none: "No groups yet", many: "3 groups", ha: "and 1 more from Home Assistant", add: "Add group", show: "Show groups", manage: "Manage groups", recipients: "Standard recipients", filterOwn: "From Alarmageddon 3", filterHa: "From Home Assistant 1", badge: "Home Assistant", edit: "Edit group", rm: "Remove group", empty: "No groups yet. Create one to send messages to several phones at once.", taken: "A service with this name already exists in Home Assistant", noMatch: "No group matches the search.", noMembers: "No members: this group sends to nobody." },
};
const PEOPLE = "M16 17V19H2V17S2 13 9 13 16 17 16 17";

const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Desktop"}`;
    const t = T[lang];

    // ----- ohne Gruppen: Kapitel ganz oben -----
    let s = await open(browser, { mobile, lang, tab: "config", prefs: { sub: "notify" } });
    check(`${tag}: Konfiguration › Meldungen: das Kapitel "${t.title}" steht ganz oben, vor "${t.recipients}"`, await s.waitFor(`const c=[...r.querySelectorAll('.ag-nt .ag-chap')].map((x) => x.querySelector('.ag-chap-t').textContent.trim()); return c[0] === ${JSON.stringify(t.title)} && c[1] === ${JSON.stringify(t.recipients)}`));
    check(`${tag}: ohne Gruppen: "${t.none}", beide Knöpfe, Symbol der Personengruppe in der Kachel`, await s.ev(`const row=r.querySelector('.ag-groups .ag-rtsum'); const b=[...row.querySelectorAll('.ag-btn')].map((x) => x.innerText.trim()); return row.querySelector('.ag-settx b').textContent.trim() === ${JSON.stringify(t.none)} && b.join('|') === ${JSON.stringify(`${t.add}|${t.show}`)} && row.querySelector('.ag-oav svg path').getAttribute('d').startsWith(${JSON.stringify(PEOPLE)})`));
    check(`${tag}: die zwei Knöpfe gelten wie bei den Routinen (gleiche Klasse, gleiche Breite, gleiche Anordnung)${mobile ? ", auf dem Handy gleich breit (flex 1)" : ""}`, await s.ev(`const row=r.querySelector('.ag-groups .ag-rtsum .ag-btnrow'); const b=[...row.querySelectorAll('.ag-btn')]; const same = row.closest('.ag-card').classList.contains('ag-rt') && row.parentElement.classList.contains('ag-rtsum'); ${mobile ? "return same && b.every((x) => getComputedStyle(x).flexGrow === '1') && Math.abs(b[0].getBoundingClientRect().width - b[1].getBoundingClientRect().width) < 2" : "return same && b[0].getBoundingClientRect().top === b[1].getBoundingClientRect().top"}`));
    await s.tap('[data-grp="open"]');
    check(`${tag}: leeres Fenster: Titel mit Symbolkachel, Hinweis und "${t.add}" in der Mitte`, await s.waitFor(`const d=r.getElementById('ag-grouplist'); return d.open && d.querySelector('h3.ag-ttl')?.innerText.trim() === ${JSON.stringify(t.title)} && !!d.querySelector('.ag-ttl-av svg') && d.innerText.includes(${JSON.stringify(t.empty)}) && !d.querySelector('.ag-pop-tools') && !!d.querySelector('.ag-rtempty [data-grp="add"]')`));
    // Zeile und Fenster zeigen dasselbe Symbol in derselben Farbe (wie die übrigen Fenster, Suite dlgicons-e2e)
    check(`${tag}: Titel des Fensters wie die Zeile des Kapitels (Symbol, Farbe, Grund), die Kachel ist eingefärbt`, await s.ev(`const read=(e) => { const svg=e.querySelector('svg'); const cs=getComputedStyle(e); return [[...svg.querySelectorAll('path')].map((p) => p.getAttribute('d')).join('|'), getComputedStyle(svg).color, cs.backgroundColor].join('#'); }; const row=read(r.querySelector('.ag-groups .ag-rtsum > .ag-oav')); const title=read(r.querySelector('#ag-grouplist .ag-ttl-av')); return row === title && !/rgba\(0, 0, 0, 0\)$/.test(row.split('#')[2])`));
    await s.ctx.close();

    // ----- mit Gruppen -----
    s = await open(browser, { mobile, lang, tab: "config", prefs: { sub: "notify" }, query: "&groups=sample" });
    check(`${tag}: mit Gruppen: "${t.many}" und "${t.ha}"`, await s.waitFor(`const row=r.querySelector('.ag-groups .ag-rtsum'); return row?.querySelector('.ag-settx b').textContent.trim() === ${JSON.stringify(t.many)} && row.querySelector('.ag-settx small').textContent.trim() === ${JSON.stringify(t.ha)}`));
    await s.tap('[data-grp="open"]');
    check(`${tag}: Fenster: Suche, Pillen "Alle 4", "${t.filterOwn}", "${t.filterHa}", vier Zeilen`, await s.waitFor(`const d=r.getElementById('ag-grouplist'); const chips=[...d.querySelectorAll('.ag-pop-tools .ag-chip')].map((c) => c.innerText.trim()); return d.open && !!d.querySelector('.ag-pop-tools input[type=search]') && chips.join('|').endsWith(${JSON.stringify(`${t.filterOwn}|${t.filterHa}`)}) && chips[0].endsWith('4') && d.querySelectorAll('tr[data-group]').length === 4`));
    check(`${tag}: Gruppe von Home Assistant: Marke "${t.badge}", ohne Knöpfe; eigene Gruppe: Stift und Papierkorb; kein Dienstname (notify.) in der Zeile, die Mitglieder stehen da`, await s.ev(`const d=r.getElementById('ag-grouplist'); const ha=d.querySelector('tr.ag-grp-ha'); const own=d.querySelector('tr[data-group="g_familie"]'); return !!ha.querySelector('.ag-grp-badge') && ha.querySelector('.ag-grp-badge').innerText.includes(${JSON.stringify(t.badge)}) && !ha.querySelector('[data-grp="del"]') && !!ha.querySelector('[data-grp="edit"]') && own.querySelectorAll('.ag-iconbtn').length === 4 && !/notify\\./.test(own.innerText) && (${mobile} ? own.querySelector('.ag-grp-count').innerText.trim() === ${JSON.stringify(lang === 'de' ? '2 Mitglieder' : '2 members')} : own.innerText.includes('mobile_app_diego') && own.innerText.includes('mobile_app_partnerin'))`));
    check(`${tag}: eine eigene Gruppe, deren Name schon als Dienst vergeben ist, trägt die Marke "Nicht aktiv"`, await s.ev("return !!r.querySelector('#ag-grouplist tr[data-group=\"g_wartung\"] .ag-grp-badge.warn')"));
    if (mobile) check(`${tag}: Handy: Stift und Papierkorb liegen in einer Zeile, der Papierkorb rechts vom Stift und am rechten Rand; die Zeile umbricht nicht auf zwei Zeilen`, await s.ev("const d=r.getElementById('ag-grouplist'); const row=d.querySelector('tr[data-group=\"g_familie\"]'); const [e,t]=[...row.querySelectorAll('[data-grp=\"edit\"], [data-grp=\"del\"]')].map((b) => b.getBoundingClientRect()); const rr=row.getBoundingClientRect(); return Math.abs(e.top - t.top) < 2 && t.left > e.right && rr.right - t.right < 24 && getComputedStyle(row).display === 'flex'"));
    if (mobile) {
      // Schmales Handy (320 px): reicht der Platz neben dem Text nicht, beginnen die Knöpfe eine Zeile darunter, bleiben aber nebeneinander
      await s.page.setViewportSize({ width: 320, height: 700 });
      await s.page.waitForTimeout(400);
      check(`${tag}: schmales Handy (320 px): Stift und Papierkorb bleiben nebeneinander, auch wenn sie eine Zeile tiefer stehen; nichts ragt über den Rand`, await s.ev("const d=r.getElementById('ag-grouplist'); const row=d.querySelector('tr[data-group=\"g_familie\"]'); const [e,t]=[...row.querySelectorAll('[data-grp=\"edit\"], [data-grp=\"del\"]')].map((b) => b.getBoundingClientRect()); const rr=row.getBoundingClientRect(); return Math.abs(e.top - t.top) < 2 && t.left > e.right && t.right <= rr.right + 1 && d.scrollWidth <= d.clientWidth + 1"));
      await s.page.setViewportSize({ width: 390, height: 844 });
      await s.page.waitForTimeout(400);
    }
    // Seit 1.160.0 (Entscheid des Nutzers 2026-12-06, Mockup listen-tabelle-v1): am Handy die Zahl der Mitglieder statt der Pillen, in der Spalte "Mitglieder"
    if (mobile) check(`${tag}: Handy: die Spalte "Mitglieder" zeigt die Zahl statt der Pillen, nichts ragt hinaus`, await s.ev("const d=r.getElementById('ag-grouplist'); const own=d.querySelector('tr[data-group=\"g_familie\"]'); const col=own.querySelector('.ag-grp-memcol'); return getComputedStyle(col).display !== 'none' && getComputedStyle(own.querySelector('.ag-grp-count')).display !== 'none' && [...col.querySelectorAll('.ag-grp-mem')].every((p) => p.getBoundingClientRect().height === 0) && !own.querySelector('.ag-grp-under') && d.scrollWidth <= d.clientWidth + 1"));
    // Filter und Suche
    await s.tap('#ag-grouplist [data-filter="ha"]');
    check(`${tag}: Pille "${t.filterHa}": nur die Gruppe von Home Assistant`, await s.waitFor("const d=r.getElementById('ag-grouplist'); return d.querySelectorAll('tr[data-group]').length === 1 && !!d.querySelector('tr.ag-grp-ha')"));
    await s.tap('#ag-grouplist [data-filter="own"]');
    check(`${tag}: Pille "${t.filterOwn}": die drei eigenen`, await s.waitFor("return r.getElementById('ag-grouplist').querySelectorAll('tr[data-group]').length === 3"));
    await s.tap('#ag-grouplist [data-filter="all"]');
    await (await s.el('#ag-grouplist input[type=search]')).fill("tablet");
    check(`${tag}: Suche nach einem Mitglied ("tablet") findet die Gruppen, die es enthalten; das Feld behält den Fokus`, await s.waitFor("const d=r.getElementById('ag-grouplist'); const ids=[...d.querySelectorAll('tr[data-group]')].map((x) => x.dataset.group); return ids.length === 2 && ids.includes('g_gaeste') && d.getRootNode().activeElement === d.querySelector('input[type=search]')"));
    await (await s.el('#ag-grouplist input[type=search]')).fill("zzz");
    check(`${tag}: Suche ohne Treffer: "${t.noMatch}"`, await s.waitFor(`return r.getElementById('ag-grouplist').innerText.includes(${JSON.stringify(t.noMatch)})`));
    // Grundregel (Meldung des Nutzers 2026-11-29): jedes Suchfeld zeigt mit der Eingabe den X-Knopf, er leert das Feld und verschwindet wieder
    check(`${tag}: Suche: der Knopf zum Leeren (X) erscheint beim Tippen`, await s.ev("const b=r.querySelector('#ag-grouplist [data-grp=\"search-clear\"]'); return !!b && !b.hidden && b.getBoundingClientRect().width > 0"));
    await s.tap('#ag-grouplist [data-grp="search-clear"]');
    check(`${tag}: Suche: der X-Knopf leert das Feld, zeigt alle Gruppen und verschwindet`, await s.ev("const d=r.getElementById('ag-grouplist'); const b=d.querySelector('[data-grp=\"search-clear\"]'); return d.querySelector('input[type=search]').value === '' && b.hidden && d.querySelectorAll('tr[data-group]').length >= 4"));
    await (await s.el('#ag-grouplist input[type=search]')).fill("");
    // Sortieren nach Mitgliedern
    if (!mobile) {
      await s.tap('#ag-grouplist [data-grp="sort"][data-key="members"]');
      check(`${tag}: Sortierung nach Mitgliedern: aufsteigend, die Gruppe mit einem Mitglied zuerst`, await s.waitFor("const rows=[...r.getElementById('ag-grouplist').querySelectorAll('tr[data-group]')]; return rows[0].dataset.group === 'g_gaeste' || rows[0].dataset.group === 'g_wartung'"));
    }

    // ----- Hinzufügen -----
    await s.tap('#ag-grouplist .ag-dlg-btns [data-grp="add"]');
    check(`${tag}: "${t.add}": Formular über der Liste, Titel mit Symbol, Kapitel Name, Mitglieder und Empfangsprüfung, Speichern gesperrt`, await s.waitFor(`const d=r.getElementById('ag-group'); const ch=[...d.querySelectorAll('.ag-chap-t')].map((x) => x.textContent.trim()); return d.open && d.querySelector('h3.ag-ttl').innerText.trim() === ${JSON.stringify(t.add)} && ch.length === 3 && d.querySelector('[data-grp="save"]').disabled`));
    await (await s.el('#ag-group [data-key="name"]')).fill("Gäste Nord");
    check(`${tag}: der Dienstname erscheint als Vorschau (notify.gaste_nord), Speichern frei`, await s.waitFor("const d=r.getElementById('ag-group'); return d.querySelector('.ag-grp-pre').innerText.includes('notify.gaste_nord') && !d.querySelector('[data-grp=\"save\"]').disabled"));
    await (await s.el('#ag-group [data-key="name"]')).fill("familie");
    check(`${tag}: ein Name, den es als Dienst schon gibt, zeigt die Warnung und sperrt Speichern`, await s.waitFor(`const d=r.getElementById('ag-group'); return d.querySelector('.ag-grp-pre').innerText.includes(${JSON.stringify(t.taken)}) && d.querySelector('[data-grp="save"]').disabled`));
    await (await s.el('#ag-group [data-key="name"]')).fill("Gäste Nord");
    check(`${tag}: ohne Mitglieder: Hinweis "${t.noMembers}"`, await s.waitFor(`return r.getElementById('ag-group').innerText.includes(${JSON.stringify(t.noMembers)})`));
    await (await s.el('#ag-group select[data-grp="member-add"]')).selectOption("notify.mobile_app_tablet");
    await (await s.el('#ag-group select[data-grp="member-add"]')).selectOption("notify.mobile_app_diego");
    check(`${tag}: zwei Mitglieder als Pillen mit x; die Auswahl bietet keine Gruppe von Alarmageddon und nichts doppelt an`, await s.ev("const d=r.getElementById('ag-group'); const pills=[...d.querySelectorAll('.ag-rpill')].map((p) => p.innerText.trim()); const opts=[...d.querySelectorAll('select option')].map((o) => o.value); return pills.length === 2 && pills.some((p) => p.includes('mobile_app_tablet')) && d.querySelectorAll('.ag-rx').length === 2 && !opts.includes('notify.familie') && !opts.includes('notify.mobile_app_tablet') && !opts.includes('notify.mobile_app_diego')"));
    await s.tap('#ag-group .ag-rx');
    check(`${tag}: das x entfernt ein Mitglied`, await s.ev("return r.getElementById('ag-group').querySelectorAll('.ag-rpill').length === 1"));
    await (await s.el('#ag-group select[data-grp="member-add"]')).selectOption("notify.mobile_app_partnerin");
    await s.tap('#ag-group [data-grp="save"]');
    check(`${tag}: Speichern sendet add_group (Name, Mitglieder), schliesst das Formular, die Liste zeigt die neue Gruppe, das Kapitel zählt 4`, await s.waitFor("const d=r.getElementById('ag-grouplist'); return !r.getElementById('ag-group').open && d.open && d.querySelectorAll('tr[data-group]').length === 5 && d.innerText.includes('Gäste Nord') && !d.innerText.includes('notify.gaste_nord')") && await s.sim("const c=window.__calls.filter((x) => x.type === 'alarmageddon/add_group').at(-1); return c && c.name === 'Gäste Nord' && c.members.length === 2 && c.members.includes('notify.mobile_app_partnerin')"));
    check(`${tag}: die neue Gruppe steht als Empfänger zur Wahl (Dienst in der Liste der Benachrichtigungsdienste)`, await s.ev("return (r.host._data.notify_services || []).includes('notify.gaste_nord')"));

    // ----- Gruppe von Home Assistant als Mitglied: wird in ihre Handys aufgelöst (Entscheid des Nutzers 2026-11-29, "Ok b") -----
    await s.tap('#ag-grouplist .ag-dlg-btns [data-grp="add"]');
    await s.waitFor("return r.getElementById('ag-group').open");
    await (await s.el('#ag-group [data-key="name"]')).fill("Alle Handys");
    check(`${tag}: die Auswahl nennt die Gruppe von Home Assistant mit ihrer Mitgliederzahl (3)`, await s.ev("return [...r.querySelectorAll('#ag-group select[data-grp=\"member-add\"] option')].some((o) => o.value === 'notify.alle_handys' && o.textContent.includes('3'))"));
    await (await s.el('#ag-group select[data-grp="member-add"]')).selectOption("notify.alle_handys");
    check(`${tag}: die Gruppe von Home Assistant steht nicht als Mitglied da, ihre drei Handys einzeln, dazu der orange Hinweis`, await s.ev(`const d=r.getElementById('ag-group'); const pills=[...d.querySelectorAll('.ag-rpill span:not(.ag-rx)')].map((x) => x.textContent); const note=d.querySelector('.ag-grp-note');
      return pills.length === 3 && !pills.includes('alle_handys') && ['mobile_app_diego','mobile_app_partnerin','mobile_app_tablet'].every((m) => pills.includes(m)) && !!note && note.innerText.includes('alle_handys') && getComputedStyle(note).color !== getComputedStyle(d).color`));
    await (await s.el('#ag-group select[data-grp="member-add"]')).selectOption("notify.alle_handys");
    check(`${tag}: ein zweites Hinzufügen doppelt nichts (weiter drei Mitglieder), der Hinweis nennt, dass alle schon dabei waren`, await s.ev("const d=r.getElementById('ag-group'); return d.querySelectorAll('.ag-rpill').length === 3 && !!d.querySelector('.ag-grp-note')"));
    await s.tap('#ag-group .ag-rx');
    check(`${tag}: jedes aufgelöste Mitglied lässt sich einzeln entfernen`, await s.ev("return r.getElementById('ag-group').querySelectorAll('.ag-rpill').length === 2"));
    await (await s.el('#ag-group select[data-grp="member-add"]')).selectOption("notify.mobile_app_diego");
    check(`${tag}: ein gewöhnlicher Dienst als Mitglied blendet den Hinweis wieder aus`, await s.ev("return !r.getElementById('ag-group').querySelector('.ag-grp-note')"));
    await s.tap('#ag-group [data-grp="form-close"]');

    // ----- Bearbeiten -----
    await s.tap('#ag-grouplist tr[data-group="g_familie"] [data-grp="edit"]');
    check(`${tag}: Bearbeiten: Titel "${t.edit}", der Name steht gesperrt da (er ist der Dienstname), die Mitglieder sind als Pillen gewählt`, await s.waitFor(`const d=r.getElementById('ag-group'); const n=d.querySelector('[data-key="name"]'); return d.open && d.querySelector('h3.ag-ttl').innerText.trim() === ${JSON.stringify(t.edit)} && n.disabled && n.value === 'Familie' && d.querySelectorAll('.ag-rpill').length === 2 && d.innerText.includes('notify.familie')`));
    await s.tap('#ag-group .ag-rx');
    await s.tap('#ag-group [data-grp="save"]');
    check(`${tag}: Bearbeiten sendet update_group mit den Mitgliedern`, await s.waitFor("return !r.getElementById('ag-group').open") && await s.sim("const c=window.__calls.filter((x) => x.type === 'alarmageddon/update_group').at(-1); return c && c.group_id === 'g_familie' && c.members.length === 1 && !('name' in c)"));

    // ----- Entfernen -----
    await s.tap('#ag-grouplist tr[data-group="g_gaeste"] [data-grp="del"]');
    // 1.157.0: die einheitliche Rückfrage (kleines Fenster in der Mitte, roter Kreis)
    check(`${tag}: Löschen fragt mit dem Namen der Gruppe und ihrem Dienst; die Rückfrage trägt den roten Kreis`, await s.waitFor("const d=r.getElementById('ag-confirm'); return d.open && d.querySelector('.ag-cf-ic.danger') && d.innerText.includes('Gäste') && d.innerText.includes('notify.gaste')"));
    await s.tap('#ag-confirm [data-c="no"]');
    check(`${tag}: Abbrechen löscht nichts`, await s.waitFor("return !r.getElementById('ag-confirm').open") && await s.ev("return !!r.querySelector('#ag-grouplist tr[data-group=\"g_gaeste\"]')"));
    await s.tap('#ag-grouplist tr[data-group="g_gaeste"] [data-grp="del"]');
    await s.waitFor("return r.getElementById('ag-confirm').open");
    await s.tap('#ag-confirm [data-c="yes"]');
    check(`${tag}: Löschen entfernt die Gruppe und ihren Dienst; die Liste folgt`, await s.waitFor("const d=r.getElementById('ag-grouplist'); return !r.getElementById('ag-confirm').open && !d.querySelector('tr[data-group=\"g_gaeste\"]')") && await s.ev("return !(r.host._data.notify_services || []).includes('notify.gaste')"));
    check(`${tag}: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();

    // ----- Einrichtungsassistent, Schritt "Meldungen" -----
    s = await open(browser, { mobile, lang, query: "&wizard=open&wzstep=notify&groups=sample" });
    check(`${tag}: Assistent, Schritt Meldungen: oben eine Zeile "${t.title}" mit dem Knopf "${t.manage}" (nur ein Knopf), noch vor den Empfängern`, await s.waitFor(`const row=r.querySelector('.ag-wz-groups'); const rec=r.querySelector('.ag-wz-slot .ag-chap, .ag-wz .ag-chap'); return !!row && row.querySelectorAll('.ag-btn').length === 1 && row.innerText.includes(${JSON.stringify(t.manage)}) && row.innerText.includes(${JSON.stringify(t.title)}) && (!rec || row.compareDocumentPosition(rec) & Node.DOCUMENT_POSITION_FOLLOWING)`));
    await s.tap('.ag-wz-groups [data-grp="open"]');
    check(`${tag}: der Knopf öffnet dasselbe Fenster wie die Konfiguration (gleiche Liste, vier Zeilen); der Assistent bleibt dahinter`, await s.waitFor("const d=r.getElementById('ag-grouplist'); return d.open && d.querySelectorAll('tr[data-group]').length === 4 && !!r.querySelector('.ag-wz')"));
    await s.tap('#ag-grouplist [data-grp="list-close"]');
    check(`${tag}: Schliessen führt zum Schritt zurück`, await s.waitFor("return !r.getElementById('ag-grouplist').open && !!r.querySelector('.ag-wz-groups')"));
    await s.ctx.close();
  }
}
await browser.close();
done();
