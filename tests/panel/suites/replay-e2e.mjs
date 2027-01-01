// 1.121.0 (Wunsch und Entscheide des Nutzers vom 2026-12-03, Mockup `alarm-wiedergabe-v1`, Variante B): einen aufgezeichneten Alarm auf dem Plan
// abspielen. Knopf am Alarm im Protokoll, grosses Fenster (Handy Vollbild) mit dem Plan von damals, Zeitleiste, Abspielen, vorigem und nächstem
// Ereignis, Tempo, "Mitgehen" über die Stockwerke, Reihenfolge als Zahlen mit gepunkteter Linie, Vorlauf vor dem Auslöser; Alarme ohne Abbild
// mit dem heutigen Plan und Hinweis.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
const T = {
  de: { btn: "Auf dem Plan abspielen", then: "Plan von damals", today: "heutigen Plan", before: "vor dem Auslöser", off: "Nicht auf dem Plan", lead: "Vorlauf", nolead: "Kein Vorlauf", err: "konnte nicht geladen werden" },
  en: { btn: "Play on the plan", then: "plan of that time", today: "today's plan", before: "before the trigger", off: "Not on the plan", lead: "Lead-in", nolead: "No lead-in", err: "could not be loaded" },
};
const TERR = "binary_sensor.terrassentuer", WOHN = "binary_sensor.bewegung_wohnzimmer", FLUR = "binary_sensor.bewegung_flur", TUER = "binary_sensor.haustuer", KUECHE = "binary_sensor.fenster_kueche";

for (const mobile of [false, true]) {
  for (const lang of ["de", "en"]) {
    const tag = `${lang}/${mobile ? "Handy" : "Computer"}`;
    const t = T[lang];
    const q = "&plan=sample&replay=sample&view=log";
    const s = await open(browser, mobile ? { mobile: true, lang, query: q } : { lang, query: q, size: { width: 1400, height: 950 } });
    const errors = [];
    s.page.on("pageerror", (e) => errors.push(e.message));
    const expand = () => s.ev("r.querySelectorAll('[data-log=toggle]').forEach((b) => b.getAttribute('aria-expanded') === 'false' && b.click()); return 1");
    const dlgText = () => s.ev("return r.getElementById('ag-replay').innerText");
    const mark = (e) => s.ev(`const m=r.querySelector('#ag-replay [data-rp-mark="${e}"]'); return m ? { cls: m.className, n: m.querySelector('.ag-rp-n')?.textContent || '', left: m.style.left } : null`);
    const seek = (expr) => s.ev(`const u=r.host.replay; const i=r.querySelector('#ag-replay [data-rp=seek]'); i.value=String((${expr}) - u.s.t0); i.dispatchEvent(new Event('input',{bubbles:true})); return 1`);
    await s.waitFor("return r.querySelectorAll('[data-log=toggle]').length === 2");
    await expand();
    await s.waitFor("return r.querySelectorAll('[data-log=replay]').length === 2");
    const btn = await s.ev("const b=[...r.querySelectorAll('[data-log=replay]')]; const c=b[0].closest('.ag-inc'); return { text: b[0].textContent.trim(), icon: !!b[0].querySelector('svg'), below: b[0].getBoundingClientRect().top >= c.querySelector('.ag-seq-cols').getBoundingClientRect().bottom - 1 }");
    check(`${tag}: jeder Alarm trägt unten in der Karte den Knopf (2.46.0) "${t.btn}" mit Symbol`, btn.text === t.btn && btn.icon && btn.below, JSON.stringify(btn));

    // ----- Alarm mit Abbild und Vorlauf -----
    await s.ev("[...r.querySelectorAll('[data-log=replay]')].pop().click(); return 1");
    check(`${tag}: das Fenster öffnet sich, der Titel trägt eine Symbolkachel`, await s.waitFor("const d=r.getElementById('ag-replay'); return d.open && !!d.querySelector('.ag-ttl .ag-oav svg') && !!d.querySelector('[data-rp-mark]')"));
    check(`${tag}: Abbild und Vorlauf kommen einmal auf Abruf vom Server`, (await s.sim("return (window.__replayCalls || []).length")) === 1);
    check(`${tag}: Untertitel nennt den Plan von damals`, (await dlgText()).includes(t.then) && !(await dlgText()).includes(t.today));
    const floors = await s.ev("return [...r.querySelectorAll('#ag-replay [data-rp=floor]')].map((b) => ({ on: b.classList.contains('on'), dot: b.querySelector('.ag-rp-dot')?.textContent || '', red: !!b.querySelector('.ag-rp-dot.r') }))");
    check(`${tag}: drei Stockwerke, gewählt ist das des Auslösers, mit roter Marke 4; die Garage trägt 1`, floors.length === 3 && floors[1].on && floors[1].dot === "4" && floors[1].red && floors[2].dot === "1" && !floors[2].red && !floors[0].dot, JSON.stringify(floors));
    const end = { a: await mark(TERR), b: await mark(WOHN), c: await mark(FLUR), d: await mark(TUER) };
    check(`${tag}: am Ende: Auslöser rot mit 1, Bewegung Wohnzimmer "vorher aktiv" mit 2, Bewegung Flur aktiv mit 3, Haustür "vorher aktiv" ohne Zahl`,
      /\balarm\b/.test(end.a.cls) && end.a.n === "1" && /\bpast\b/.test(end.b.cls) && end.b.n === "2" && /\bwarn\b/.test(end.c.cls) && end.c.n === "3" && /\bpast\b/.test(end.d.cls) && end.d.n === "", JSON.stringify(end));
    check(`${tag}: der Sensor steht, wo er damals lag (Abbild), nicht wo er heute liegt`, end.c.left === "20%", end.c.left);
    check(`${tag}: gepunktete Linie durch die Zahlen (drei Strecken auf diesem Stockwerk)`, await s.ev("const p=r.querySelector('#ag-replay .ag-rp-trail'); return !!p && (p.getAttribute('d').match(/M/g) || []).length === 3 && getComputedStyle(p).strokeDasharray !== 'none'"));
    const rooms = await s.ev("return [...r.querySelectorAll('#ag-replay .ag-pl-room')].map((p) => [p.querySelector('title').textContent, [...p.classList].filter((c) => ['alarm','warn','past','soft'].includes(c)).join(' ')])");
    check(`${tag}: Formen: Wohnzimmer rot, Flur und Küche aktiv, Bad aktiv (sein Fenster ist nicht platziert, liegt aber im verknüpften Bereich)`, (({ Wohnzimmer, Flur, Bad, ...rest }) => Wohnzimmer === "alarm" && Flur === "warn" && rest["Küche"] === "warn" && Bad === "warn")(Object.fromEntries(rooms)), JSON.stringify(rooms));
    const list = await s.ev("return [...r.querySelectorAll('#ag-replay .ag-rp-ev')].map((b) => ({ pre: b.classList.contains('pre'), cur: b.classList.contains('cur'), fut: b.classList.contains('fut'), n: b.querySelector('.ag-rp-n')?.textContent || '' }))");
    check(`${tag}: Ablauf: zwölf Einträge, drei aus dem Vorlauf, Zahlen 1 bis 6 in der Reihenfolge, der letzte ist der laufende`, list.length === 12 && list.filter((x) => x.pre).length === 3 && list.map((x) => x.n).join("") === "123456" && list[11].cur && !list.some((x) => x.fut), JSON.stringify(list));
    // Hinweise: eine Zeile, zugeklappt (Wunsch des Nutzers 2026-12-03); aufgeklappt eine Liste
    const notes = await s.ev("const n=r.querySelector('#ag-replay .ag-rp-notes'); const b=n.querySelector('[data-rp=notes]'); return { one: r.querySelectorAll('#ag-replay .ag-rp-notes').length === 1, closed: b.getAttribute('aria-expanded') === 'false' && !n.querySelector('ul'), h: n.getBoundingClientRect().height }");
    check(`${tag}: Hinweise stehen als eine zugeklappte Zeile da (höchstens 44 px hoch)`, notes.one && notes.closed && notes.h <= 44 && !(await dlgText()).includes(t.off), JSON.stringify(notes));
    await s.tap('#ag-replay [data-rp="notes"]');
    check(`${tag}: aufgeklappt: Liste mit den Hinweisen (ein Sensor liegt nicht auf dem Plan, einer steht in seiner Form)`, await s.waitFor("return r.querySelectorAll('#ag-replay .ag-rp-notes li').length === 2") && (await dlgText()).includes(t.off));
    await seek("u.s.trig + 1000");
    check(`${tag}: die Hinweise bleiben beim Wechsel der Zeit aufgeklappt`, await s.ev("return !!r.querySelector('#ag-replay .ag-rp-notes ul')"));
    await s.tap('#ag-replay [data-rp="notes"]');
    await seek("u.s.t1");
    // Review PERF-34: beim Springen über mehrere Ereignisse bleibt das Planbild dasselbe Element (ein neues dekodiert neu und ist kurz leer)
    await s.waitFor("return !!r.querySelector('#ag-replay .ag-pl-img')");
    const pics = await s.ev(`const u = r.host.replay, i = r.querySelector('#ag-replay [data-rp=seek]'), seen = new Set(), src = new Set();
      for (let n = 0; n <= 12; n++) { i.value = String(((u.s.t1 - u.s.trig) * n) / 12 + u.s.trig - u.s.t0); i.dispatchEvent(new Event('input', { bubbles: true })); const im = r.querySelector('#ag-replay .ag-pl-img'); if (im) { seen.add(im); src.add(im.getAttribute('src')); } }
      return { elements: seen.size, addresses: src.size }`);
    check(`${tag}: über mehrere Ereignisse gesprungen: das Planbild wird nicht neu eingesetzt`, pics.elements === pics.addresses && pics.elements >= 1, JSON.stringify(pics));
    // Ein anderes Stockwerk zeigt sein eigenes Bild, nie das übernommene des vorigen: die Garage bekommt dafür eines
    const pic = () => s.ev("return r.querySelector('#ag-replay .ag-pl-img')?.getAttribute('src') || ''");
    const own = await pic();
    const garage = await s.ev(`const u = r.host.replay; r.host.plan.setBlob("plan_probe", new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="750"><rect width="1000" height="750" fill="#dde"/></svg>'], { type: "image/svg+xml" }));
      u.s.floors.find((f) => f.id === "fl_aaaaaaaa0003").image = "plan_probe"; return r.host.plan.img("plan_probe")`);
    await s.tap('#ag-replay [data-rp="floor"][data-id="fl_aaaaaaaa0003"]');
    const there = await pic();
    await s.tap('#ag-replay [data-rp="floor"][data-id="fl_aaaaaaaa0002"]');
    check(`${tag}: Wechsel des Stockwerks: jedes zeigt sein eigenes Planbild`, own.startsWith("blob:") && garage.startsWith("blob:") && own !== garage && there === garage && (await pic()) === own, JSON.stringify([own, garage, there]));
    await s.ev("r.host.replay.s.floors.find((f) => f.id === 'fl_aaaaaaaa0003').image = null; return 1");
    await seek("u.s.t1");
    // 1.123.0 (Wunsch des Nutzers 2026-12-03): ein Sensor des Alarms ohne eigenen Platz steht gestrichelt in seiner Form (hier über den Bereich von Home Assistant)
    const ghost = await s.ev("const g=r.querySelector('#ag-replay [data-rp-ghost]'); if (!g) return null; const b=g.getBoundingClientRect(); const room=[...r.querySelectorAll('#ag-replay .ag-pl-room')].find((p) => p.querySelector('title').textContent === 'Bad').getBoundingClientRect(); return { e: g.dataset.rpMark, n: g.querySelector('.ag-rp-n')?.textContent || '', dashed: getComputedStyle(g).borderStyle === 'dashed', warn: g.classList.contains('warn'), inside: b.left >= room.left && b.right <= room.right && b.top >= room.top && b.bottom <= room.bottom }");
    check(`${tag}: nicht platzierter Sensor: gestricheltes Symbol in seiner Form, aktiv, mit der Zahl 4`, ghost && ghost.e === "binary_sensor.fenster_bad" && ghost.n === "4" && ghost.dashed && ghost.warn && ghost.inside, JSON.stringify(ghost));
    check(`${tag}: Zeitleiste: Vorlauf schraffiert bis zum Alarm, Marken für die Ereignisse`, await s.ev("const d=r.getElementById('ag-replay'); const l=d.querySelector('.ag-rp-lead'); return !!l && parseFloat(l.style.width) > 60 && d.querySelectorAll('.ag-rp-tick').length >= 6 && !!d.querySelector('.ag-rp-tick.r') && !!d.querySelector('.ag-rp-tick.g')"));
    const follow = await s.ev("const f=r.querySelector('#ag-replay .ag-rp-follow'); const a=f.querySelector('.ag-toggle').getBoundingClientRect(); const b=f.querySelector('b').getBoundingClientRect(); return { left: a.right <= b.left, near: b.left - a.right < 30 }");
    check(`${tag}: "Mitgehen": Schalter links, Text rechts und nahe dabei`, follow.left && follow.near, JSON.stringify(follow));

    // ----- Zeit wählen -----
    await seek("u.s.trig + 5000");
    const five = { a: await mark(TERR), b: await mark(WOHN), c: await mark(FLUR) };
    check(`${tag}: 5 s nach dem Auslöser: 1 und 2 stehen da, Bewegung Wohnzimmer ist aktiv, Flur noch ruhig`, five.a.n === "1" && /\bwarn\b/.test(five.b.cls) && five.b.n === "2" && five.c.n === "" && !/warn|past|alarm/.test(five.c.cls), JSON.stringify(five));
    check(`${tag}: die Uhr nennt die Zeit seit dem Auslöser`, /\+5 s/.test(await s.ev("return r.querySelector('#ag-replay [data-rp-part=now]').textContent")));
    check(`${tag}: der Ablauf hebt das laufende Ereignis hervor, spätere sind abgeblendet`, await s.ev("const l=[...r.querySelectorAll('#ag-replay .ag-rp-ev')]; return l.filter((b) => b.classList.contains('cur')).length === 1 && l[5].classList.contains('cur') && l[6].classList.contains('fut')"));
    await seek("u.s.trig - 28000");
    const pre = { a: await mark(TERR), d: await mark(TUER), k: await mark(KUECHE) };
    check(`${tag}: im Vorlauf: Haustür aktiv, Küchenfenster war schon offen, kein Rot und keine Zahl`, /\bwarn\b/.test(pre.d.cls) && /\bwarn\b/.test(pre.k.cls) && !/alarm/.test(pre.a.cls) && await s.ev("return !r.querySelector('#ag-replay .ag-pl-stage .ag-rp-n') && !r.querySelector('#ag-replay .ag-pl-room.alarm') && !r.querySelector('#ag-replay .ag-rp-trail')"), JSON.stringify(pre));
    check(`${tag}: die Uhr sagt "${t.before}"`, (await s.ev("return r.querySelector('#ag-replay [data-rp-part=now]').textContent")).includes(t.before));

    // ----- Voriges und nächstes Ereignis, Abspielen -----
    await s.tap('#ag-replay [data-rp="next"]');
    check(`${tag}: "Nächstes Ereignis" springt genau auf das nächste (Haustür wieder ruhig)`, await s.ev("const u=r.host.replay; return Math.abs(u.s.T - (u.s.start - 25000)) < 100 && /past/.test(r.querySelector('#ag-replay [data-rp-mark=\"binary_sensor.haustuer\"]').className)"));
    await s.tap('#ag-replay [data-rp="prev"]');
    check(`${tag}: "Voriges Ereignis" springt zurück`, await s.ev("const u=r.host.replay; return u.s.T < u.s.trig - 29000 && /warn/.test(r.querySelector('#ag-replay [data-rp-mark=\"binary_sensor.haustuer\"]').className)"));
    await s.tap('#ag-replay [data-rp="speed"][data-v="4"]');
    check(`${tag}: Tempo 4× ist gewählt`, await s.ev("const b=[...r.querySelectorAll('#ag-replay [data-rp=speed]')]; return b.filter((x) => x.classList.contains('on')).length === 1 && b[3].classList.contains('on') && r.host.replay.speed === 4"));
    const t1 = await s.ev("return r.host.replay.s.T");
    await s.tap('#ag-replay [data-rp="play"]');
    check(`${tag}: Abspielen: der Knopf wird rot mit dem Pause-Symbol (nicht Stopp)`, await s.waitFor("const b=r.querySelector('#ag-replay [data-rp=play]'); return b.classList.contains('ag-running') && b.getAttribute('aria-pressed') === 'true' && b.querySelector('path').getAttribute('d') === 'M14,19H18V5H14M6,19H10V5H6V19Z' && /^(Anhalten|Pause)$/.test(b.getAttribute('aria-label'))"));
    await s.page.waitForTimeout(500);
    const t2 = await s.ev("return r.host.replay.s.T");
    check(`${tag}: die Zeit läuft (4× schneller als die Uhr), Griff und Füllung gehen mit`, t2 - t1 > 1000 && t2 - t1 < 6000 && await s.ev("const u=r.host.replay; const f=r.querySelector('#ag-replay [data-rp-fill]'); return Math.abs(parseFloat(f.style.width) - u._pct(u.s.T)) < 3"), String(t2 - t1));
    await s.tap('#ag-replay [data-rp="play"]');
    const t3 = await s.ev("return r.host.replay.s.T");
    await s.page.waitForTimeout(250);
    check(`${tag}: Pause hält an, der Knopf ist wieder Play`, (await s.ev("return r.host.replay.s.T")) === t3 && await s.ev("const b=r.querySelector('#ag-replay [data-rp=play]'); return !b.classList.contains('ag-running') && r.host.replay._timer === null"));

    // ----- Mitgehen über die Stockwerke -----
    await s.ev("const u=r.host.replay; u._seek(u.s.trig + 17500); return 1");
    await s.tap('#ag-replay [data-rp="play"]');
    check(`${tag}: Mitgehen: beim Ereignis in der Garage wechselt das Stockwerk von selbst`, await s.waitFor("const u=r.host.replay; return u.s.floorId === 'fl_aaaaaaaa0003' && r.querySelector('#ag-replay [data-rp=floor].on')?.dataset.id === 'fl_aaaaaaaa0003' && /warn/.test(r.querySelector('#ag-replay [data-rp-mark=\"binary_sensor.bewegung_garage\"]')?.className || '')", 4000));
    check(`${tag}: am Ende hält die Wiedergabe von selbst an`, await s.waitFor("const u=r.host.replay; return !u.s.playing && u._timer === null && u.s.T === u.s.t1 && !r.querySelector('#ag-replay [data-rp=play]').classList.contains('ag-running')", 6000));
    await s.tap('#ag-replay [data-rp="floor"][data-id="fl_aaaaaaaa0002"]');
    await s.tap('#ag-replay [data-rp="follow"]');
    await s.ev("const u=r.host.replay; u._seek(u.s.trig + 17500); return 1");
    await s.tap('#ag-replay [data-rp="play"]');
    await s.waitFor("return !r.host.replay.s.playing", 6000);
    check(`${tag}: ohne "Mitgehen" bleibt das gewählte Stockwerk`, await s.ev("return r.host.replay.s.floorId === 'fl_aaaaaaaa0002' && r.host.replay.follow === false"));
    await s.tap('#ag-replay [data-rp="follow"]');
    await s.tap('#ag-replay [data-rp="play"]');
    check(`${tag}: Abspielen am Ende beginnt von vorn`, await s.waitFor("const u=r.host.replay; return u.s.playing && u.s.T < u.s.t0 + 20000"));
    await s.tap('#ag-replay [data-rp="play"]');
    // Ein Eintrag des Ablaufs springt dorthin, auch auf ein anderes Stockwerk
    await s.ev("r.querySelectorAll('#ag-replay .ag-rp-ev')[9].click(); return 1");
    check(`${tag}: Tipp auf einen Eintrag des Ablaufs springt zu Zeit und Stockwerk`, await s.waitFor("const u=r.host.replay; return u.s.floorId === 'fl_aaaaaaaa0003' && Math.abs(u.s.T - (u.s.start + 19000)) < 100 && r.querySelectorAll('#ag-replay .ag-rp-ev')[9].classList.contains('cur')"));

    // ----- Fenster -----
    const box = await s.ev("const d=r.getElementById('ag-replay').getBoundingClientRect(); const b=r.querySelector('#ag-replay .ag-rp-body'); return { w: d.width, vw: innerWidth, h: d.height, vh: innerHeight, over: b.scrollWidth - b.clientWidth }");
    check(`${tag}: ${mobile ? "Vollbild (seit 2.1.2 18 px unter der Statusleiste)" : "grosses Fenster"}, nichts ragt seitlich hinaus`, (mobile ? box.w >= box.vw - 1 && box.h >= box.vh - 18 - 1 : box.w > 1100) && box.over <= 1, JSON.stringify(box));
    if (mobile) check(`${tag}: die vier Tempi stehen in einer Zeile`, await s.ev("const y=[...r.querySelectorAll('#ag-replay [data-rp=speed]')].map((b) => Math.round(b.getBoundingClientRect().top)); return new Set(y).size === 1"));
    await s.tap('#ag-replay [data-rp="play"]');
    await s.tap('#ag-replay [data-rp="close"]');
    check(`${tag}: Schliessen beendet auch die Wiedergabe`, await s.waitFor("return !r.getElementById('ag-replay').open && r.host.replay._timer === null && r.host.replay.s === null"));

    // ----- Alarm ohne Abbild: heutiger Plan mit Hinweis -----
    await s.ev("r.querySelectorAll('[data-log=replay]')[0].click(); return 1");
    await s.waitFor("const d=r.getElementById('ag-replay'); return d.open && !!d.querySelector('[data-rp-mark]') && !r.host.replay.s.loading");
    await s.tap('#ag-replay [data-rp="notes"]');
    const old = await dlgText();
    check(`${tag}: Alarm ohne eigenes Abbild: heutiger Plan mit Hinweis, kein Vorlauf (auch das steht da)`, old.includes(t.today) && old.includes(t.nolead) && !old.includes(t.then), old.slice(0, 300));
    const bad = await mark("binary_sensor.fenster_bad");
    check(`${tag}: der Auslöser (Fenster Bad) ist rot mit 1, die Bewegung im Flur trägt 2 an ihrer heutigen Stelle`, /alarm/.test(bad.cls) && bad.n === "1" && (await mark(FLUR)).n === "2" && (await mark(FLUR)).left === "17%", JSON.stringify(bad));
    check(`${tag}: ohne Vorlauf beginnt die Zeitleiste beim Auslöser (nichts schraffiert)`, await s.ev("return !r.querySelector('#ag-replay .ag-rp-lead')"));
    await s.tap("#ag-replay [data-dlg-x]");
    check(`${tag}: das X schliesst`, await s.waitFor("return !r.getElementById('ag-replay').open"));
    check(`${tag}: keine Fehler im Browser`, errors.length === 0, errors.join(" | "));
    await s.ctx.close();
  }
}

// Der Abruf scheitert: heutiger Plan, Hinweis; ohne Plan und ohne Abbild gibt es den Knopf nicht
for (const lang of ["de", "en"]) {
  const t = T[lang];
  const s = await open(browser, { lang, query: "&plan=sample&replay=fail&view=log", size: { width: 1400, height: 950 } });
  await s.waitFor("return r.querySelectorAll('[data-log=toggle]').length === 2");
  await s.ev("r.querySelectorAll('[data-log=toggle]').forEach((b) => b.getAttribute('aria-expanded') === 'false' && b.click()); return 1");
  await s.ev("[...r.querySelectorAll('[data-log=replay]')].pop().click(); return 1");
  await s.waitFor("return r.getElementById('ag-replay').open && r.host.replay.s && !r.host.replay.s.loading");
  check(`${lang}: der Abruf scheitert: die Zeile der Hinweise ist orange`, await s.ev("return r.querySelector('#ag-replay .ag-rp-notes').classList.contains('warn')"));
  await s.tap('#ag-replay [data-rp="notes"]');
  const text = await s.ev("return r.getElementById('ag-replay').innerText");
  check(`${lang}: der Abruf scheitert: Hinweis, der heutige Plan trägt die Wiedergabe trotzdem`, text.includes(t.err) && text.includes(t.today) && await s.ev("return !!r.querySelector('#ag-replay [data-rp-mark=\"binary_sensor.terrassentuer\"].alarm')"), text.slice(0, 200));
  await s.ctx.close();
  const n = await open(browser, { lang, query: "&replay=sample&view=log", size: { width: 1400, height: 950 } });
  await n.waitFor("return r.querySelectorAll('[data-log=toggle]').length === 2");
  await n.ev("r.querySelectorAll('[data-log=toggle]').forEach((b) => b.getAttribute('aria-expanded') === 'false' && b.click()); return 1");
  await n.page.waitForTimeout(200);
  check(`${lang}: ohne Plan: nur der Alarm mit eigenem Abbild trägt den Knopf`, await n.ev("const b=[...r.querySelectorAll('[data-log=replay]')]; return b.length === 1"));
  await n.ctx.close();
}

// Backup mit Protokoll und Alarmen: das Wiederherstellen fragt mit einem Schalter (Standard an) und nennt die Zahlen
for (const [lang, word] of [["de", "Protokoll, Alarme und Verlauf"], ["en", "the log, the alarms and the history"]]) {
  const s = await open(browser, { lang, tab: "config", query: "&backuplog=1", size: { width: 1400, height: 950 } });
  await s.tap('[data-sub="system"]');
  await s.sim("window.__backups = [{ id: 'bk1', name: 'Test', created: new Date().toISOString(), auto: false, data: null }]; return 1");
  const data = await s.ev("return r.host._hass.callWS({ type: 'alarmageddon/export' })");
  await s.sim("window.__backups[0].data = arg; return 1", data);
  await s.ev("r.host.systemUi.askRestore({ backup_id: 'bk1' }); return 1");
  await s.waitFor("return !!r.querySelector('#ag-codes [data-sys=rl]')");
  const sw = await s.ev("const b=r.querySelector('#ag-codes [data-sys=rl]'); const row=b.closest('label'); const tx=row.querySelector('b').getBoundingClientRect(); return { on: b.getAttribute('aria-checked') === 'true', text: row.textContent, left: b.getBoundingClientRect().right <= tx.left }");
  check(`${lang}: Wiederherstellen: Schalter für Protokoll und Alarme, an, links vom Text, mit den Zahlen des Backups`, sw.on && sw.left && sw.text.toLowerCase().includes(word.toLowerCase()) && /\b2\b/.test(sw.text), JSON.stringify(sw));
  await s.tap('#ag-codes [data-sys="rl"]');
  await s.tap('#ag-codes [data-sys="import-go"]');
  check(`${lang}: ausgeschaltet geht "ohne Protokoll" an den Server`, await s.waitFor("return !r.getElementById('ag-codes').open") && await s.sim("return (window.__importCalls || []).length === 1 && window.__importCalls[0].restore_log === false"));
  await s.ctx.close();
}

await browser.close();
done();
