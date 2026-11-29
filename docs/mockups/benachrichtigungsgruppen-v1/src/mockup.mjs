// Mockup "Empfängergruppen" (v1, 2026-11-29). Wunsch des Nutzers: unter Konfiguration › Meldungen ganz oben ein Kapitel mit kurzem Text, Anzahl
// und zwei Knöpfen (wie bei den Routinen: "hinzufügen", "anzeigen", mittig geteilt); die Gruppen stehen in einem Fenster wie die Codes (Titel mit Symbol,
// Suche, Filterpillen, Tabelle); im Einrichtungsassistenten (Schritt 6) öffnet ein Knopf oben dasselbe Fenster. Gruppen aus der YAML-Konfiguration von
// Home Assistant stehen mit in der Liste, nur lesbar.
// Gebaut aus dem echten Panel im Nachbau: das Kapitel und die Fenster werden im Browser mit den echten Klassen des Panels eingesetzt, mit erfundenen Daten.
// Aufruf im Wurzelverzeichnis: node docs/mockups/benachrichtigungsgruppen-v1/src/mockup.mjs
import { launch, open } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";
import { PORT } from "../../../../tests/panel/lib.mjs";
import { fileURLToPath } from "node:url";

const out = fileURLToPath(new URL("../", import.meta.url));

// Alles, was im Browser läuft: Bausteine mit den echten Hilfen des Panels (common.js) und erfundene Daten
const SETUP = `return import(new URL('/alarmageddon_panel/common.js', location.href).href).then(({ ic, iconTitle, searchField, chapter }) => {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const TINT = 'ag-tint ag-tint-groups on';
  const GROUP_D = 'M16 17V19H2V17S2 13 9 13 16 17 16 17M12.5 7.5A3.5 3.5 0 1 0 9 11A3.5 3.5 0 0 0 12.5 7.5M15.94 13A5.32 5.32 0 0 1 18 17V19H22V17S22 13.37 15.94 13M15 4A3.39 3.39 0 0 0 13.07 4.59A5 5 0 0 1 13.07 10.41A3.39 3.39 0 0 0 15 11A3.5 3.5 0 0 0 15 4Z';
  const icg = (size) => ic('bell', size).replace(/ d="[^"]*"/, ' d="' + GROUP_D + '"');
  const GT = (text) => iconTitle('bell', TINT, text).replace(/ d="[^"]*"/, ' d="' + GROUP_D + '"');
  const narrow = window.innerWidth < 500;
  const css = document.createElement('style');
  css.textContent = \`
    .ag-tint-groups { --ag-tint: #00897b; }
    :host([dark]) .ag-tint-groups { --ag-tint: #4db6ac; }
    .mk-badge { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 999px; font-size: 12px; font-weight: 600; background: color-mix(in srgb, var(--ag-text) 8%, transparent); color: var(--ag-text-2, var(--ag-text)); white-space: nowrap; }
    .mk-badge svg { width: 13px; height: 13px; }
    .mk-ha td { opacity: .78; }
    .mk-mem { display: flex; flex-wrap: wrap; gap: 6px; }
    .mk-mem .ag-rpill { font-size: 13px; }
    .mk-svc { white-space: nowrap; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; opacity: .8; overflow-wrap: anywhere; }
    .mk-cards { display: grid; gap: 12px; margin: 0 0 12px; }
    .mk-card { display: grid; grid-template-columns: auto 1fr auto; gap: 4px 12px; align-items: start; padding: 14px; }
    .mk-card > .ag-oav { grid-row: 1 / span 3; }
    .mk-card .mk-mem { grid-column: 2 / span 2; margin-top: 6px; }
    .mk-sech { margin: 18px 4px 8px; font-weight: 600; display: flex; gap: 8px; align-items: center; }
    .mk-sech svg { width: 18px; height: 18px; opacity: .7; }
    .mk-note { margin: 4px 4px 0; display: flex; gap: 8px; align-items: flex-start; font-size: 13px; opacity: .8; }
    .mk-note svg { flex: none; width: 16px; height: 16px; margin-top: 1px; }
    .mk-pre { margin: 6px 4px 0; display: flex; gap: 8px; align-items: center; font-size: 13px; }
    .mk-pre svg { width: 16px; height: 16px; color: var(--ag-primary); flex: none; }
    .mk-wzrow { margin: 14px 0 0; }
    :host([narrow]) .mk-chap .ag-btnrow, :host([narrow]) .mk-wzrow .ag-btnrow { flex-wrap: nowrap; }
    :host([narrow]) .mk-chap .ag-btnrow > .ag-btn, :host([narrow]) .mk-wzrow .ag-btnrow > .ag-btn { min-width: 0; padding-left: 8px; padding-right: 8px; font-size: 13.5px; gap: 4px; }
  \`;
  r.appendChild(css);

  const SV = ['notify.mobile_app_diegos_iphone', 'notify.mobile_app_sandras_iphone', 'notify.mobile_app_ipad_wohnzimmer', 'notify.mobile_app_gastzimmer', 'notify.telegram_familie'];
  const short = (s) => s.replace('notify.', '');
  const GROUPS = [
    { name: 'Familie', svc: 'notify.familie', members: [SV[0], SV[1]], yaml: false },
    { name: 'Gäste', svc: 'notify.gaeste', members: [SV[2], SV[3]], yaml: false },
    { name: 'Wartung', svc: 'notify.wartung', members: [SV[0]], yaml: false },
    { name: 'alle_handys', svc: 'notify.alle_handys', members: [SV[0], SV[1], SV[3]], yaml: true },
    { name: 'telegram_alarm', svc: 'notify.telegram_alarm', members: [SV[4]], yaml: true },
  ];
  const pills = (g, x = false) => '<div class="mk-mem">' + g.members.map((m) => '<span class="ag-rpill">' + ic('bell', 14) + '<span>' + esc(short(m)) + '</span>' + (x ? '<button type="button" class="ag-rx" aria-label="x">' + ic('close', 14) + '</button>' : '') + '</span>').join('') + '</div>';
  const yamlBadge = '<span class="mk-badge" title="Von Home Assistant, hier nur lesbar">' + ic('lockClosed', 13) + 'Home Assistant</span>';
  const btns = (g) => g.yaml ? '' : '<div class="ag-wf-btns"><button class="ag-iconbtn" aria-label="Bearbeiten">' + ic('pencil', 18) + '</button><button class="ag-iconbtn" aria-label="Entfernen">' + ic('trash', 18) + '</button></div>';

  const pop = (id, wide, body) => {
    r.getElementById(id)?.remove();
    const d = document.createElement('dialog');
    d.id = id; d.className = 'ag-dlg' + (wide ? ' ag-wide' : '');
    d.innerHTML = body;
    r.appendChild(d);
    return d;
  };
  const filters = '<button type="button" class="ag-chip on">Alle 5</button><button type="button" class="ag-chip">' + ic('bell', 16) + 'Von Alarmageddon 3</button><button type="button" class="ag-chip">' + ic('lockClosed', 16) + 'Von Home Assistant 2</button>';
  const head = () => '<div class="ag-pop-head">' + GT('Empfängergruppen') + '<div class="ag-tools ag-pop-tools">' + searchField('data-x', 'q', '', 'Gruppe suchen', 'Leeren') + filters + '</div></div>';
  const foot = '<div class="ag-dlg-btns"><button class="ag-btn">Schliessen</button><button class="ag-btn primary">' + ic('plus', 18) + 'Gruppe hinzufügen</button></div>';

  window.__mk = {
    // Kapitel ganz oben unter Meldungen
    chapter() {
      r.querySelector('.mk-chap')?.remove();
      const first = r.querySelector('.ag-view .ag-chap, .ag-chap');
      const html = chapter('Empfängergruppen', '<div class="ag-card ag-setlist ag-codes ag-rt"><div class="ag-setrow ag-rtsum"><span class="ag-oav ' + TINT + '">' + icg(20) + '</span>'
        + '<div class="ag-settx"><b>3 Gruppen</b><small>und 2 weitere von Home Assistant</small></div><div class="ag-btnrow"><button class="ag-btn">' + ic('plus', 18) + 'Gruppe hinzufügen</button>'
        + '<button class="ag-btn">' + icg(18) + 'Gruppen anzeigen</button></div></div></div>',
        'Mehrere Handys oder Dienste unter einem Namen. Eine Gruppe steht in ganz Home Assistant als Dienst bereit (zum Beispiel notify.familie), auch für eigene Automationen, und lässt sich unten als Empfänger wählen. Gruppen, die Home Assistant selbst mitbringt, stehen mit in der Liste, nur lesbar.');
      first.insertAdjacentHTML('beforebegin', html);
      first.previousElementSibling.classList.add('mk-chap');
    },
    // Variante A: Tabelle wie bei den Codes; Gruppen aus YAML in derselben Liste, mit Marke und ohne Knöpfe
    listA() {
      const rows = GROUPS.map((g) => narrow
        ? '<tr class="' + (g.yaml ? 'mk-ha' : '') + '"><td class="ag-codename" style="padding-top:10px;padding-bottom:10px"><b>' + esc(g.name) + '</b>' + (g.yaml ? ' ' + yamlBadge : '') + '<div class="mk-svc">' + esc(g.svc) + '</div><div style="margin-top:6px">' + pills(g) + '</div></td><td class="ag-acts">' + btns(g).replace('class="ag-wf-btns"', 'class="ag-wf-btns" style="flex-direction:column"') + '</td></tr>'
        : '<tr class="' + (g.yaml ? 'mk-ha' : '') + '"><td class="ag-codename"><b>' + esc(g.name) + '</b>' + (g.yaml ? ' ' + yamlBadge : '') + '<div class="mk-svc">' + esc(g.svc) + '</div></td><td>' + pills(g) + '</td><td class="ag-acts">' + btns(g) + '</td></tr>').join('');
      const head2 = narrow ? '<tr><th><button type="button" class="ag-sortbtn on">Name</button></th><th class="ag-codeacts"></th></tr>' : '<tr><th><button type="button" class="ag-sortbtn on">Name</button></th><th><button type="button" class="ag-sortbtn">Mitglieder</button></th><th class="ag-codeacts"></th></tr>';
      const table = '<div class="ag-card ag-codewrap"><table class="ag-table ag-codetable">' + head2 + rows + '</table></div>';
      return pop('mk-list', true, '<div class="ag-dlg-body ag-code-pop">' + head() + '<div class="ag-codebody">' + table + '</div>' + foot + '</div>');
    },
    // Variante B: Karten; Gruppen aus YAML in eigenem Abschnitt darunter
    listB() {
      const card = (g) => '<div class="ag-card mk-card"><span class="ag-oav ' + (g.yaml ? 'ag-tint-neutral' : TINT) + '">' + (g.yaml ? ic('lockClosed', 20) : icg(20)) + '</span><div><b>' + esc(g.name) + '</b>' + (g.yaml ? ' ' + yamlBadge : '') + '<div class="mk-svc">' + esc(g.svc) + '</div></div>' + (g.yaml ? '<span></span>' : btns(g)) + pills(g) + '</div>';
      const own = GROUPS.filter((g) => !g.yaml).map(card).join('');
      const yaml = GROUPS.filter((g) => g.yaml).map(card).join('');
      const body = '<div class="mk-cards">' + own + '</div><div class="mk-sech">' + ic('lockClosed', 18) + 'Von Home Assistant · nur lesbar</div><div class="mk-cards">' + yaml + '</div>';
      const h = '<div class="ag-pop-head">' + GT('Empfängergruppen') + '<div class="ag-tools ag-pop-tools">' + searchField('data-x', 'q', '', 'Gruppe suchen', 'Leeren') + '</div></div>';
      return pop('mk-list', true, '<div class="ag-dlg-body ag-code-pop">' + h + body + foot + '</div>');
    },
    // Formular: Hinzufügen und Bearbeiten
    form() {
      const sel = '<select class="ag-input ag-rsel"><option>Mitglied hinzufügen …</option>' + SV.slice(2).map((s) => '<option>' + esc(short(s)) + '</option>').join('') + '</select>';
      const body = '<div class="ag-dlg-body ag-codeform">' + GT('Gruppe hinzufügen')
        + chapter('Name', '<input class="ag-input" value="Familie" maxlength="40" style="width:100%;box-sizing:border-box" aria-label="Name"><div class="mk-pre">' + ic('check', 16) + '<span>Danach in Home Assistant als <b class="mk-svc" style="opacity:1">notify.familie</b> verfügbar.</span></div>')
        + chapter('Mitglieder', sel + '<div style="margin-top:10px">' + pills(GROUPS[0], true) + '</div><div class="mk-note">' + ic('info', 16) + '<span>Handys und andere Benachrichtigungsdienste. Eine Gruppe kann keine andere Gruppe enthalten.</span></div>')
        + '<div class="ag-dlg-err" aria-live="polite"></div><div class="ag-dlg-btns"><button class="ag-btn">Abbrechen</button><button class="ag-btn primary">' + ic('check', 18) + 'Speichern</button></div></div>';
      return pop('mk-form', false, body);
    },
    // Einrichtungsassistent, Schritt 6: Zeile oben, öffnet dasselbe Fenster wie die Konfiguration
    wizard() {
      r.querySelector('.mk-wzrow')?.remove();
      const anchor = r.querySelector('.ag-wz-lead, .ag-wz-head p, .ag-wz-slot') || r.querySelector('.ag-wz h2');
      const row = '<div class="ag-card ag-setlist mk-wzrow"><div class="ag-setrow ag-rtsum"><span class="ag-oav ' + TINT + '">' + icg(20) + '</span><div class="ag-settx"><b>Empfängergruppen</b><small>3 Gruppen · fassen mehrere Handys zusammen</small></div>'
        + '<div class="ag-btnrow"><button class="ag-btn">' + icg(18) + 'Gruppen verwalten</button></div></div></div>';
      anchor.insertAdjacentHTML('afterend', row);
    },
    show(id) { const d = r.getElementById(id); d.showModal(); },
    close() { r.querySelectorAll('dialog[id^=mk-]').forEach((d) => d.open && d.close()); r.querySelectorAll('dialog[id^=mk-]').forEach((d) => d.remove()); },
  };
  return 1;
});`;

const server = await startServer(PORT);
const browser = await launch();
const shots = [];

async function shot(s, name, { full = true, padding = 120 } = {}) {
  if (full) {
    const h = await s.ev("const c=r.host._content; return c ? c.scrollHeight : document.documentElement.scrollHeight");
    const mobile = (await s.page.viewportSize()).width < 500;
    await s.page.setViewportSize({ width: mobile ? 390 : 1400, height: Math.min(h + padding, 6000) });
    await s.page.waitForTimeout(500);
  }
  await s.page.screenshot({ path: `${out}${name}.png`, fullPage: false });
  shots.push(name);
}

for (const mobile of [false, true]) {
  const dev = mobile ? "handy" : "desktop";
  const mk = () => open(browser, { lang: "de", tab: "config", prefs: { sub: "notify" }, mobile, size: mobile ? null : { width: 1400, height: 900 } });

  // 1. Meldungen mit dem neuen Kapitel ganz oben
  let s = await mk();
  await s.page.waitForTimeout(1200);
  await s.ev(SETUP);
  await s.ev("window.__mk.chapter(); return 1");
  await shot(s, `1-meldungen-${dev}`);
  await s.ctx.close();

  // 2. Fenster, Variante A (Tabelle) und B (Karten)
  for (const v of ["A"]) {
    s = await mk();
    await s.page.waitForTimeout(1000);
    await s.ev(SETUP);
    await s.ev(`window.__mk.list${v}(); window.__mk.show('mk-list'); return 1`);
    await s.page.waitForTimeout(500);
    await shot(s, `2${v}-liste-${dev}`, { full: false });
    await s.ctx.close();
  }

  // 3. Formular
  s = await mk();
  await s.page.waitForTimeout(1000);
  await s.ev(SETUP);
  await s.ev("window.__mk.form(); window.__mk.show('mk-form'); return 1");
  await s.page.waitForTimeout(500);
  await shot(s, `3-formular-${dev}`, { full: false });
  await s.ctx.close();

  // 4. Einrichtungsassistent, Schritt 6 (Meldungen)
  s = await mk();
  await s.page.waitForTimeout(1000);
  await s.ev(SETUP);
  await s.ev("r.host.wizard.open(r.host._sel, 'notify'); return 1");
  await s.page.waitForTimeout(900);
  await s.ev("window.__mk.wizard(); return 1");
  await shot(s, `4-assistent-${dev}`, { padding: 60 });
  await s.ctx.close();
}

await browser.close();
server.close();
console.log("Bilder:", shots.join(", "));
