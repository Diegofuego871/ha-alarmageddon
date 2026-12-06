// 1.160.0 (Wunsch und Entscheide des Nutzers 2026-12-06, Mockup listen-tabelle-v1): jedes Fenster mit einer Liste ist eine sortierbare Tabelle, oben die
// Suche, die runden Knöpfe wie bisher. Seit 1.160.1 (Wunsch des Nutzers 2026-12-06) wieder so breit wie vor 1.160.0 (880 px, wie jedes Fenster), die Routinen
// mit "Gilt in" klein unter "Dann" (Variante A). Geprüft: am Computer alle sechs Fenster 880 px breit, Routinen und Töne als Tabelle mit ihren Spalten
// (Computer alle, Handy die wichtigsten, der Rest klein unter dem Namen), Sortieren über die Spaltenköpfe, die Knöpfe wirken auch sortiert auf die
// richtige Zeile, am Handy stehen die Knöpfe in einer eigenen Zeile, der Kopf klebt beim Rollen unter Titel und Suche, nichts ragt seitlich hinaus;
// Empfängergruppen am Handy mit der Zahl der Mitglieder statt der Pillen. Je Sprache, Computer und Handy, echte Klicks und Taps.
import { check, done, launch, open } from "../lib.mjs";

const J = JSON.stringify;
const visibleKeys = (id, attr) => `return [...r.querySelectorAll('#${id} th [${attr}]')].filter((b) => b.getBoundingClientRect().width > 0).map((b) => b.dataset.key)`;
const browser = await launch();
for (const lang of ["de", "en"]) {
  for (const mobile of [false, true]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const s = await open(browser, { mobile, lang, tab: "config", query: "&sounds=1&hc=sample&groups=sample", size: mobile ? null : { width: 1400, height: 820 } });
    await s.sim("for (const [n, sec, size] of [['Gong sanft', 2.1, 180000], ['Hund bellt', 8, 690000], ['Glocke', 1.2, 104000], ['Ansage Nacht', 5.5, 472000], ['Sirene kurz', 3, 260000], ['Pfiff', 0.8, 70000], ['Trommel', 6.2, 540000], ['Horn', 4.4, 380000]]) window.__customSounds.push({ id: 'custom_' + n.replace(/[^a-z]/gi, '').toLowerCase().padEnd(12, 'x').slice(0, 12), name: n, seconds: sec, size, url: '/alarmageddon_custom/' + n.length + '.wav' }); return 1");
    await s.ev("return r.host._fetch().then(() => 1)");
    await s.tap('[data-sub="system"]');
    await s.waitFor("return !!r.querySelector('[data-sys=\"rt-open\"]')");

    // ----- Am Computer: alle Fenster mit Listen gleich breit -----
    if (!mobile) {
      const widths = {};
      for (const [id, opener, sub] of [["ag-rtlist", '[data-sys="rt-open"]'], ["ag-cslist", '[data-sys="cs-open"]'], ["ag-codelist", '[data-sys="code-open"]'], ["ag-bklist", '[data-sys="bk-open"]'], ["ag-hclist", '[data-hc="open"]'], ["ag-grouplist", '[data-grp="open"]', "notify"]]) {
        if (sub) await s.tap(`[data-sub="${sub}"]`);
        await s.waitFor(`return !!r.querySelector(${J(opener)})`, 6000);
        await s.ev(`r.querySelector(${J(opener)}).click(); return 1`);
        await s.waitFor(`return r.getElementById(${J(id)}).open`);
        widths[id] = await s.ev(`return Math.round(r.getElementById(${J(id)}).getBoundingClientRect().width)`);
        await s.ev(`r.getElementById(${J(id)}).close(); return 1`);
        if (sub) await s.tap('[data-sub="system"]');
      }
      check(`${tag}: alle sechs Fenster mit Listen sind 880 px breit (wie vor 1.160.0)`, Object.values(widths).every((w) => w === 880), J(widths));
    }

    // ----- Routinen -----
    await s.tap('[data-sys="rt-open"]');
    await s.waitFor("return r.getElementById('ag-rtlist').open && r.querySelectorAll('#ag-rtlist tr.ag-rtrow').length === 3");
    const rtNames = () => s.ev("return [...r.querySelectorAll('#ag-rtlist tr.ag-rtrow .ag-settx > b')].map((b) => b.textContent)");
    const keys = await s.ev(visibleKeys("ag-rtlist", "data-sys=rt-sort"));
    check(`${tag}: Routinen: Tabelle mit den Spalten ${mobile ? "Aktiv, Name" : "Aktiv, Name, Wann, Dann"}`, J(keys) === J(mobile ? ["on", "name"] : ["on", "name", "when", "then"]), J(keys));
    if (!mobile) {
      // "Gilt in" klein unter "Dann"; nichts in einer Zelle ragt in die Nachbarzelle (Marken, lange Auslöser, "Ausgangsverzögerung")
      const sub = await s.ev("return [...r.querySelectorAll('#ag-rtlist tr.ag-rtrow td.ag-rt-then .ag-rt-sub')].map((x) => x.getBoundingClientRect().height > 0 ? x.textContent : '')");
      check(`${tag}: Routinen: "${lang === "de" ? "Gilt in" : "Applies in"}" steht klein unter "Dann"`, sub.length === 3 && sub.every((x) => x) && sub.some((x) => x.startsWith(lang === "de" ? "Gilt in: " : "Applies in: ")), J(sub));
      const spill = await s.ev("const out=[]; for (const td of r.querySelectorAll('#ag-rtlist tr.ag-rtrow td')) { const b=td.getBoundingClientRect(); for (const e of td.querySelectorAll('*')) { const q=e.getBoundingClientRect(); if (q.width && (q.right > b.right + 1 || q.left < b.left - 1)) out.push(td.className + ': ' + (e.textContent || e.className).slice(0, 30)); } } return out");
      check(`${tag}: Routinen: nichts ragt aus seiner Zelle`, spill.length === 0, J(spill));
    }
    const small = await s.ev("const m=r.querySelector('#ag-rtlist tr.ag-rtrow .ag-rt-m'); return m.getBoundingClientRect().height > 0");
    check(`${tag}: Routinen: Wann und Dann klein unter dem Namen ${mobile ? "nur am Handy" : "nicht am Computer"}`, small === mobile, String(small));
    const n0 = await rtNames();
    const sorted = [...n0].sort((a, b) => a.localeCompare(b, lang, { sensitivity: "base", numeric: true }));
    check(`${tag}: Routinen: ohne Wahl nach Name sortiert`, J(n0) === J(sorted), J(n0));
    await s.tap('#ag-rtlist [data-sys="rt-sort"][data-key="name"]');
    const n1 = await rtNames();
    check(`${tag}: Routinen: Kopf "Name" kehrt die Reihenfolge um`, J(n1) === J([...n0].reverse()) && !!(await s.ev("return r.querySelector('#ag-rtlist th[aria-sort=descending] [data-key=name]')")), J(n1));
    // Der Schalter der ersten (sortierten) Zeile schaltet genau diese Routine
    const first = n1[0];
    await s.tap('#ag-rtlist tr.ag-rtrow [data-sys="rt-on"]');
    const st = await s.ev(`const d=r.host.systemUi.rt.draft.routines; return d.map((x) => [x.name, x.enabled !== false])`);
    check(`${tag}: Routinen: sortiert wirkt der Schalter auf die Routine seiner Zeile ("${first}")`, st.filter(([, on]) => !on).length === 1 && st.find(([name]) => name === first)[1] === false, J(st));
    await s.tap('#ag-rtlist tr.ag-rtrow [data-sys="rt-on"]');
    if (mobile) {
      const below = await s.ev("const row=r.querySelector('#ag-rtlist tr.ag-rtrow'); const n=row.querySelector('.ag-rt-name').getBoundingClientRect(), a=row.querySelector('td.ag-acts').getBoundingClientRect(), b=row.querySelectorAll('td.ag-acts .ag-iconbtn'); return { below: a.top >= n.bottom - 1, n: b.length, round: [...b].every((x) => Math.round(x.getBoundingClientRect().width) === 44) }");
      check(`${tag}: Routinen: die vier runden Knöpfe (44 px) stehen in einer Zeile unter dem Namen`, below.below && below.n === 4 && below.round, J(below));
    }
    // Mehr Routinen (Duplizieren), damit das Fenster rollt: der Kopf klebt unter Titel und Suche
    for (let i = 0; i < 5; i++) await s.ev("r.querySelector('#ag-rtlist tr.ag-rtrow [data-sys=\"rt-dup\"]').click(); return 1");
    await s.waitFor("return r.querySelectorAll('#ag-rtlist tr.ag-rtrow').length === 8");
    const stick = (id) => s.ev(`const d=r.getElementById(${J(id)}); const body=d.querySelector('.ag-dlg-body'); body.scrollTop = 0; body.scrollTop = 700; return new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => { const head=d.querySelector('.ag-pop-head').getBoundingClientRect(); const tr=d.querySelector('table th').getBoundingClientRect(); res({ scrolled: body.scrollTop > 40, gap: Math.round(tr.top - head.bottom), over: body.scrollWidth - body.clientWidth }); })))`);
    if (!mobile) await s.page.setViewportSize({ width: 1400, height: 560 });
    const rs = await stick("ag-rtlist");
    check(`${tag}: Routinen: der Tabellenkopf klebt beim Rollen unter Titel und Suche, nichts ragt seitlich hinaus`, rs.scrolled && Math.abs(rs.gap) <= 2 && rs.over <= 1, J(rs));
    await s.ev("r.getElementById('ag-rtlist').close(); return 1");
    await s.tap('[data-sys="cancel"]');
    await s.waitFor("return r.host.systemUi.rt.draft.routines.length === 3", 4000);

    // ----- Eigene Töne -----
    await s.tap('[data-sys="cs-open"]');
    await s.waitFor("return r.getElementById('ag-cslist').open && r.querySelectorAll('#ag-cslist tr.ag-csrow[data-sound]').length === 9");
    const csKeys = await s.ev(visibleKeys("ag-cslist", "data-sys=cs-sort"));
    check(`${tag}: Töne: Tabelle mit den Spalten ${mobile ? "Ton, Grösse" : "Ton, Länge, Grösse, Verwendet"}`, J(csKeys) === J(mobile ? ["name", "size"] : ["name", "len", "size", "used"]), J(csKeys));
    const sizes = () => s.ev("const n=(t) => { const m=t.trim().match(/([0-9.]+)\\s*(KB|MB)$/); return m ? parseFloat(m[1]) * (m[2] === 'MB' ? 1024 : 1) : NaN; }; return [...r.querySelectorAll('#ag-cslist tr.ag-csrow[data-sound] td.ag-cs-size')].map((c) => n(c.textContent))");
    check(`${tag}: Töne: die Grösse steht in ihrer eigenen Spalte`, (await sizes()).every((x) => x > 0), J(await sizes()));
    await s.tap('#ag-cslist [data-sys="cs-sort"][data-key="size"]');
    const sz = await sizes();
    check(`${tag}: Töne: Kopf "Grösse" sortiert nach der Grösse`, sz.length === 9 && sz.every((x, i) => i === 0 || sz[i - 1] <= x), J(sz));
    // Umbenennen in der sortierten Tabelle: die Zeile des gewählten Tons wird zum Feld
    const target = await s.ev("return r.querySelector('#ag-cslist tr.ag-csrow[data-sound] .ag-settx > b').textContent");
    await s.tap('#ag-cslist tr.ag-csrow[data-sound] [data-sys="cs-rename"]');
    check(`${tag}: Töne: Umbenennen öffnet das Feld mit dem Namen des Tons dieser Zeile ("${target}")`, await s.waitFor(`return r.querySelector('#ag-cslist [data-sys="cs-name-edit"]')?.value === ${J(target)}`));
    await s.tap('#ag-cslist [data-sys="cs-rename-cancel"]');
    if (mobile) {
      const play = await s.ev("const row=r.querySelector('#ag-cslist tr.ag-csrow[data-sound]'); const n=row.querySelector('.ag-cs-name').getBoundingClientRect(), a=row.querySelector('td.ag-acts').getBoundingClientRect(); return { below: a.top >= n.bottom - 1, n: row.querySelectorAll('td.ag-acts .ag-iconbtn').length, m: row.querySelector('.ag-cs-m').getBoundingClientRect().height > 0 }");
      check(`${tag}: Töne: Länge und Nutzung unter dem Namen, die drei Knöpfe in einer Zeile darunter`, play.below && play.n === 3 && play.m, J(play));
    }
    const cs = await stick("ag-cslist");
    check(`${tag}: Töne: der Tabellenkopf klebt beim Rollen unter Titel und Suche, nichts ragt seitlich hinaus`, cs.scrolled && Math.abs(cs.gap) <= 2 && cs.over <= 1, J(cs));
    await s.ev("r.getElementById('ag-cslist').close(); return 1");
    if (!mobile) await s.page.setViewportSize({ width: 1400, height: 820 });

    // ----- Empfängergruppen: am Handy die Zahl statt der Pillen -----
    await s.tap('[data-sub="notify"]');
    await s.waitFor("return !!r.querySelector('[data-grp=\"open\"]')", 6000);
    await s.ev("r.querySelector('[data-grp=\"open\"]').click(); return 1");
    await s.waitFor("return r.getElementById('ag-grouplist').open && !!r.querySelector('#ag-grouplist tr[data-group=\"g_familie\"]')");
    const grp = await s.ev("const row=r.querySelector('#ag-grouplist tr[data-group=\"g_familie\"]'); const vis=(e) => !!e && e.getBoundingClientRect().height > 0; return { pills: vis(row.querySelector('.ag-grp-memcol .ag-grp-mem')), count: vis(row.querySelector('.ag-grp-count')) ? row.querySelector('.ag-grp-count').textContent : '', over: r.getElementById('ag-grouplist').scrollWidth - r.getElementById('ag-grouplist').clientWidth }");
    if (mobile) check(`${tag}: Gruppen: am Handy die Zahl der Mitglieder ("${lang === "de" ? "2 Mitglieder" : "2 members"}") statt der Pillen`, !grp.pills && grp.count === (lang === "de" ? "2 Mitglieder" : "2 members") && grp.over <= 1, J(grp));
    else check(`${tag}: Gruppen: am Computer die Pillen, keine Zahl`, grp.pills && grp.count === "", J(grp));
    await s.ev("r.getElementById('ag-grouplist').close(); return 1");

    check(`${tag}: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
    await s.ctx.close();
  }
}
await browser.close();
done();
