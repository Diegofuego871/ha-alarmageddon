// 2.41.0 (Wunsch des Nutzers 2026-12-24): Französisch, Italienisch, Spanisch und Russisch. Je Sprache eine eigene Datei (strings-<Sprache>.js), die nur
// lädt, wer sie braucht. Geprüft: die Texte sind da, ein gescheitertes Laden lässt das Panel auf Englisch laufen, die Sprache lässt sich im Betrieb
// wechseln, die Dashboard-Karten folgen, und kein Text ragt aus seinem Knopf oder aus dem Bildschirm, wo es auf Deutsch passt.
// LANGS=fr,it prüft nur diese Sprachen; SHOTS=1 legt je Ansicht ein Bild ab; VERBOSE=1 nennt auch gekürzte Texte (…);
// FONT="DejaVu Sans" misst mit einer breiteren Schrift.
import { launch, open, check, done, outDir, PORT } from "../lib.mjs";

const J = JSON.stringify;
const LANGS = (process.env.LANGS || "es,fr,it,ru").split(",");
const browser = await launch();

// Texte, die nicht passen: ein Knopf, Reiter, Titel oder eine Marke, deren Inhalt breiter ist als das Feld, und alles, was seitlich aus dem Bildschirm ragt
const MISFIT = `const out=[]; const W=innerWidth;
  const id=(e) => { const p=[]; for (let x=e; x && x !== r && p.length < 3; x=x.parentElement) { const d=x.dataset ? Object.entries(x.dataset).filter(([k]) => !/^(e|id|seg)$/.test(k)).map(([k, v]) => k + '=' + v).join(',') : '';
    p.push(x.tagName.toLowerCase() + '.' + [...x.classList].slice(0, 3).join('.') + (d ? '[' + d.slice(0, 40) + ']' : '')); } return p.join(' < '); };
  const scrolls=(e) => { for (let x=e.parentElement; x; x=x.parentElement) { const o=getComputedStyle(x).overflowX; if ((o === 'auto' || o === 'scroll') && x.scrollWidth > x.clientWidth + 1 && !x.matches('.ag-content')) return true; } return false; };
  const top=[...r.querySelectorAll('dialog[open]')].pop() || r;
  for (const e of top.querySelectorAll('button, .ag-seg button span, h1, h2, h3, h4, th, label, .ag-btn, .ag-pill, .ag-chip, .ag-badge, summary, option, p, td, span')) {
    if (e.tagName === 'OPTION' || !e.checkVisibility?.({ opacityProperty: true, visibilityProperty: true })) continue;
    const text=(e.innerText || '').trim(); if (!text) continue;
    const b=e.getBoundingClientRect(); if (!b.width || !b.height) continue; const cs=getComputedStyle(e);
    if (b.right > W + 1 && b.left < W && !scrolls(e) && cs.position !== 'fixed') out.push(['draussen', id(e), text.slice(0, 60)]);
    const cut=e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && cs.display !== 'inline';
    if (cut && cs.overflowX !== 'visible') out.push([cs.textOverflow === 'ellipsis' ? 'gekürzt' : 'abgeschnitten', id(e), text.slice(0, 60)]);
    if (e.tagName === 'BUTTON' && !scrolls(e)) {
      const range=document.createRange(); range.selectNodeContents(e);
      const t=[...e.querySelectorAll('span, b, small')].filter((x) => x.checkVisibility?.({ visibilityProperty: true }) && x.innerText?.trim() && getComputedStyle(x).position !== 'absolute').map((x) => x.getBoundingClientRect()).concat([...range.getClientRects()].filter((x) => x.width));
      if (t.some((x) => x.right > b.right + 1 || x.left < b.left - 1)) out.push(['über den Rand', id(e), text.slice(0, 60)]);
    }
  }
  const c=r.querySelector('.ag-content'); if (c && c.scrollWidth > c.clientWidth + 1) out.push(['Seite breiter als der Bildschirm', '.ag-content', String(c.scrollWidth - c.clientWidth)]);
  return out`;

// Ansichten: Name, Öffnen (tab, query) und was danach zu tippen ist (als Klick im Panel, damit jede Sprache denselben Weg geht)
const click = (sel) => `r.querySelector(${J(sel)})?.click(); return 1`;
const VIEWS = [
  ["Übersicht", {}, []],
  ["Karten", { prefs: { "@alarmageddon_view": J({ layout: "cards" }) } }, []],
  ["Ansicht", {}, ['[data-list="view"]']],
  ["Selbsttest", { query: "&selftest=1" }, ['[data-st="open"]']],
  ["Protokoll", { tab: "log" }, [".ag-inc-head"]],
  ["Ereignisse", { tab: "log" }, ['[data-log="pane"][data-pane="events"]']],
  ["Sensoren", { tab: "config" }, []],
  ["Sensor wählen", { tab: "config" }, ['[data-sen="add"]']],
  ["Aktionen", { tab: "config" }, ['[data-sub="actions"]']],
  ["Schritt deaktivieren", { tab: "config" }, ['[data-sub="actions"]', '.ag-wf-main > .ag-wf-step[data-index="1"] [data-wf="edit"]', '#ag-step [data-wf="step-off"]']],
  ["Aktionen testen", { tab: "config" }, ['[data-sub="actions"]', '.ag-foot [data-wf="test"]']],
  ["Aktionen testen: Phase offen", { tab: "config" }, ['[data-sub="actions"]', '.ag-foot [data-wf="test"]', '#ag-testrun [data-wf="tp-open"][data-phase="alarm"]', '#ag-testrun [data-wf="tp-mode"][data-value="real"]']],
  ["Testlauf", { tab: "config" }, ['[data-sub="actions"]', '.ag-foot [data-wf="test"]', '#ag-testrun [data-wf="tp-mode"][data-value="real"]', '#ag-testrun [data-wf="tp-go"]']],
  ["Testergebnis", { tab: "config" }, ['[data-sub="actions"]', '.ag-foot [data-wf="test"]', '#ag-testrun [data-wf="tp-go"]', "#ag-testrun .ag-tr-sum"]],
  ["Überwachung", { tab: "config", query: "&monitor=1" }, ['[data-sub="actions"]', '[data-trigger="monitor"]']],
  ["Benachrichtigungen", { tab: "config" }, ['[data-sub="notify"]']],
  ["Anlage", { tab: "config" }, ['[data-sub="system"]']],
  ["Routinen", { tab: "config" }, ['[data-sub="system"]', '[data-sys="rt-open"]']],
  ["Assistent", { query: "&wizard=open&wzstep=sensors" }, []],
  ["Assistent Zonen", { query: "&wizard=open&wzstep=zones" }, []],
  ["Plan", { query: "&plan=sample" }, ['[data-list-layout="plan"]']],
  ["Plan-Editor", { query: "&plan=sample" }, ['[data-list-layout="plan"]', '[data-pv="edit"]']],
];
async function visit(lang, mobile, [name, opts, steps]) {
  const s = await open(browser, { lang, mobile, ...opts });
  // Zuerst warten, bis die Texte der Sprache da sind: sonst misst ein langsamer Lauf das englische Panel
  let shown = await s.waitFor(`return r.host._lang === '${lang}' && (${["de", "en"].includes(lang)} || r.host._t('save') !== 'Save')`, 15000);
  await s.page.waitForTimeout(250);
  for (const sel of steps) {
    shown &&= await s.waitFor(`return !!r.querySelector(${J(sel)})`, 15000);
    await s.ev(click(sel));
    await s.page.waitForTimeout(450);
  }
  // FONT="DejaVu Sans": wie viel Luft bleibt mit einer breiteren Schrift? Die Schrift hängt vom Gerät ab, auf GitHub ist sie eine andere als lokal
  if (process.env.FONT) { await s.ev("r.host.style.setProperty('--ha-font-family-body', arg); return 1", process.env.FONT); await s.page.waitForTimeout(150); }
  const bad = await s.ev(MISFIT);
  if (process.env.SHOTS) await s.page.screenshot({ path: `${outDir}lang-${lang}-${mobile ? "handy" : "pc"}-${name.replace(/\W+/g, "_")}.png` });
  const errors = s.errors.slice();
  await s.ctx.close();
  return { bad, errors, shown };
}
for (const mobile of [true, false]) {
  for (const view of VIEWS) {
    // Alle Sprachen einer Ansicht zugleich (fast alles ist Warten): die ganze Suite sonst über vier Minuten
    const [base, ...seen] = await Promise.all(["de", ...LANGS].map((lang) => visit(lang, mobile, view)));
    const known = new Set(base.bad.map(([kind, where]) => `${kind} ${where}`));
    for (const [i, lang] of LANGS.entries()) {
      const tag = `${lang}/${mobile ? "Handy" : "Desktop"}: ${view[0]}`;
      const { bad, errors, shown } = seen[i];
      // Ist die Tabelle schon auf Deutsch breiter als das Fenster (alle Spalten an, breite Schrift), zählt nicht, welche Zelle dabei draussen liegt
      const wide = base.bad.some(([kind, where]) => kind === "draussen" && /^t[hd]\./.test(where));
      const fresh = bad.filter(([kind, where]) => !known.has(`${kind} ${where}`) && !(wide && kind === "draussen" && /\btd\./.test(where)));
      const hard = fresh.filter(([kind]) => kind !== "gekürzt");
      check(`${tag}: jeder Text passt, wo er auf Deutsch passt`, shown && hard.length === 0, shown ? hard.map((x) => x.join(" | ")).join("\n     ") : "Ansicht nicht gefunden");
      if (process.env.VERBOSE) for (const x of fresh.filter(([kind]) => kind === "gekürzt")) console.log(`     gekürzt: ${tag}: ${x[1]} | ${x[2]}`);
      if (errors.length) check(`${tag}: keine Fehler in der Konsole`, false, errors.join(" | "));
    }
  }
}

const TAB = "return r.querySelector('.ag-tabs [data-tab=\"config\"]').innerText.trim() + '|' + r.querySelector('.ag-tabs [data-tab=\"log\"]').innerText.trim()";
const words = {};
for (const lang of ["en", "de", ...LANGS]) {
  const s = await open(browser, { lang });
  const own = !["en", "de"].includes(lang);
  check(`${lang}: die Sprache ist geladen, sobald das Panel steht`, await s.waitFor(`return r.host._lang === '${lang}' && r.host._t('save') !== 'save'`));
  words[lang] = await s.ev(TAB);
  if (own) check(`${lang}: das Panel zeigt sie (nicht Englisch)`, words[lang] !== words.en, words[lang]);
  // Nur die eigene Sprache kommt über die Leitung
  const files = await s.frame.evaluate(() => performance.getEntriesByType("resource").map((e) => e.name).filter((n) => /strings-\w+\.js/.test(n)).map((n) => n.match(/strings-(\w+)/)[1]));
  check(`${lang}: ${own ? "nur die eigene Sprachdatei lädt" : "keine weitere Sprachdatei lädt"}`, J([...new Set(files)]) === J(own ? [lang] : []), J(files));
  await s.ctx.close();
}

// Scheitert das Laden der Sprache, läuft das Panel auf Englisch; danach fragt es nicht bei jedem Zustand neu
{
  const lang = LANGS[0];
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 950 } });
  const page = await ctx.newPage();
  let asked = 0;
  await page.route(/strings-\w+\.js/, (route) => { asked += 1; return route.abort(); });
  await page.goto(`http://127.0.0.1:${PORT}/ha-sim.html?lang=${lang}`);
  const frame = await (await page.waitForSelector("#panel-frame")).contentFrame();
  const R0 = "document.querySelector('alarmageddon-panel')?.shadowRoot";
  const up = await frame.waitForFunction(`!!${R0}?.querySelector('.ag-tabs [data-tab="config"]') && !!${R0}.querySelector('.ag-sys')`, null, { timeout: 8000 }).then(() => true, () => false);
  const text = up && await frame.evaluate(`(() => { const r=${R0}; ${TAB} })()`);
  check(`${lang}: ohne Sprachdatei erscheint das Panel auf Englisch`, up && text === words.en, String(text));
  await frame.evaluate(`(() => { const p=${R0}.host; for (let i=0; i < 50; i++) p.hass = { ...p.hass }; })()`);
  await page.waitForTimeout(400);
  check(`${lang}: nach dem Fehler fragt es nicht bei jedem Zustand neu`, asked === 1, String(asked));
  // Nach der Wartezeit ein neuer Versuch unter eigener Adresse (manche Browser merken sich ein gescheitertes import())
  await page.unroute(/strings-\w+\.js/);
  const again = page.waitForRequest(/strings-\w+\.js.*[?&]r=1/, { timeout: 40000 }).then(() => true, () => false);
  const poke = setInterval(() => frame.evaluate(`(() => { const p=${R0}.host; p.hass = { ...p.hass }; })()`).catch(() => {}), 1000);
  const came = await again;
  const shown = came && await frame.waitForFunction(`(() => { const r=${R0}; ${TAB} })() === ${J(words[lang])}`, null, { timeout: 5000 }).then(() => true, () => false);
  clearInterval(poke);
  check(`${lang}: nach einer halben Minute lädt sie doch noch, und das Panel zeichnet sich neu`, shown, J([came, shown]));
  await ctx.close();
}

// Sprache in Home Assistant im Betrieb gewechselt: das Panel folgt ohne Neuladen, auch zurück
{
  const s = await open(browser, { lang: "de", tab: "config" });
  const set = (lang) => s.ev("const p=r.host; p.hass = { ...p.hass, language: arg, locale: { ...p.hass.locale, language: arg } }; return 1", lang);
  // Der Nachbau setzt sein hass laufend neu: für diese Prüfung bleibt die gewählte Sprache
  await s.sim("const ha=document.querySelector('home-assistant'); window.__setLang=(l) => { ha.hass = { ...ha.hass, language: l, locale: { ...ha.hass.locale, language: l } }; }; return 1");
  for (const lang of [...LANGS, "en", "de"]) {
    await s.sim("window.__setLang(arg); return 1", lang);
    await set(lang);
    check(`de → ${lang}: das Panel wechselt im Betrieb`, await s.waitFor(`${TAB.replace("return ", "return (").concat(`) === ${J(words[lang])}`)}`), await s.ev(TAB));
  }
  await s.ctx.close();
}

// Dashboard-Karten: Texte und die Namen in der Auswahl der Karten
for (const lang of LANGS) {
  const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${PORT}/card-sim.html?lang=${lang}`);
  const text = "document.querySelector('alarmageddon-card')?.shadowRoot?.querySelector('[data-mode=\"off\"]')?.innerText.trim()";
  const ok = await page.waitForFunction(`(${text} || "Off") !== "Off"`, null, { timeout: 8000 }).then(() => true, () => false);
  check(`${lang}: die Karte "Bedienteil" spricht die Sprache`, ok, String(await page.evaluate(text)));
  const names = await page.waitForFunction("window.customCards?.length >= 3 && window.customCards.map((c) => c.name)", null, { timeout: 8000 }).then((h) => h.jsonValue(), () => []);
  const english = await page.evaluate(async () => { const m = await import("/alarmageddon_panel/strings.js"); return ["cardPickControl", "cardPickStatus", "cardPickPlan"].map((k) => [m.STRINGS.en[k], m.translate("en", k)][0]); });
  check(`${lang}: die Auswahl der Karten auch`, names.length === 3 && names.some((n) => !english.includes(n)), J(names));
  check(`${lang}: Karten ohne Fehler`, errors.length === 0, errors.join(" | "));
  await page.close();
}
await browser.close();
done();
