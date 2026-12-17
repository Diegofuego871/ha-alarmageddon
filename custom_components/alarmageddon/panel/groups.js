// Empfängergruppen (1.100.0, Wunsch des Nutzers 2026-11-29, Mockup docs/mockups/benachrichtigungsgruppen-v1): mehrere Benachrichtigungsdienste (zum Beispiel die
// Handys einer Familie) unter einem Namen. Eine Gruppe ist ein eigener Dienst notify.<name> (Server: recipient_groups.py) und lässt sich bei den
// Standard-Empfängern wie jeder andere Dienst wählen. Gruppen, die Home Assistant selbst mitbringt, stehen nur lesbar mit in der Liste.
//
// Aufbau wie die Codes pro Person: ein Kapitel ganz oben unter Konfiguration › Meldungen (Zusammenfassung, "Gruppe hinzufügen", "Gruppen anzeigen"),
// ein Fenster mit Suche, Filterpillen und Tabelle, ein zweites für Hinzufügen und Bearbeiten. Der Einrichtungsassistent (Schritt "Meldungen") hat nur
// eine Zeile mit einem Knopf, der dasselbe Fenster öffnet: es gibt keine zweite Ansicht, die mitgepflegt werden muss.
//
// Gespeichert wird sofort auf dem Server (anders als die Meldungen der Seite hat eine Gruppe keinen Entwurf mit "Speichern" der Seite: sie ist ein
// eigener Dienst, den Automationen nutzen). Ein Knopf, der etwas an den Server schickt, nimmt bis zur Antwort keinen zweiten Druck an.
// Mit dem Cache-Buster der Seite laden wie alle Module (LEARNINGS): ein gewöhnlicher `import ... from "./common.js"` holte eine zweite, unversionierte
// Kopie, die die App bis zu 31 Tage zwischenspeichert; war sie älter, fehlten Symbole (leere Stelle statt Home-Assistant-Logo, Meldung des Nutzers 2026-11-29)
const V = new URL(import.meta.url).search;
const { bkAboutBody, chapter, dangerTitle, errText, esc, txt, fmtDur, iconTitle, ic, matchQuery, rowIcon, searchField, stickHead } = await import(`./common.js${V}`);
const { DeliveryView } = await import(`./delivery.js${V}`);

const TINT = "ag-tint ag-tint-groups on";
const SERVER_ERRORS = ["name_taken", "name_required", "too_many", "invalid_member", "group_member", "unknown_member", "not_found"];
// Empfangsprüfung (1.102.0): Standard wie der Server (const.py DELIVERY_DEFAULT); die Einheiten und Grenzen prüft der Server
const DL_DEFAULT = { enabled: false, rhythm: "monthly", weekday: 6, time: "10:00", stages: [1, 2, 3], fail_after: { value: 3, unit: "hours" }, repeat: { enabled: true, count: 3 }, every: { value: 1, unit: "days" }, expert: false, wait_after: {}, again: { enabled: false, every: { value: 1, unit: "days" } }, again2: { enabled: false, every: { value: 1, unit: "days" } } };
// Auswahl "Rhythmus" (Wunsch des Nutzers 2026-11-30): minütlich, stündlich und täglich sind Abstände (Server: Rhythmus "interval" mit Zahl und Einheit): "Alle 5 Minuten",
// "Alle 10 Stunden", "Alle 3 Tage" (nur täglich mit Uhrzeit); wöchentlich, monatlich und alle 3 Monate haben Wochentag und Uhrzeit. "Alle 6 Monate", "jährlich" und
// "Eigener Abstand" gibt es nicht mehr (die Zahl steckt in jedem Abstand)
const DL_RHYTHMS = ["minutely", "hourly", "daily", "weekly", "monthly", "quarterly"];
const DL_UNIT_OF = { minutely: "minutes", hourly: "hours", daily: "days" };
const DL_KEY_OF = { minutes: "minutely", hours: "hourly", days: "daily" };
const dlRhythmKey = (c) => (c.rhythm === "interval" ? DL_KEY_OF[c.every.unit] || "daily" : c.rhythm);
const DL_UNITS = { minutes: 60, hours: 3600, days: 86400 };
const DL_ERRORS = ["off", "running", "unknown_group", "unknown_member", "invalid_delivery"];
const dlClone = (cfg) => ({ ...DL_DEFAULT, ...(cfg || {}), stages: [...(cfg?.stages || DL_DEFAULT.stages)], fail_after: { ...(cfg?.fail_after || DL_DEFAULT.fail_after) }, repeat: { ...DL_DEFAULT.repeat, ...(cfg?.repeat || {}) }, every: { ...(cfg?.every || DL_DEFAULT.every) }, expert: cfg?.expert === true, wait_after: Object.fromEntries(Object.entries(cfg?.wait_after || {}).map(([k, v]) => [k, { ...v }])), again: { enabled: cfg?.again?.enabled === true, every: { ...(cfg?.again?.every || DL_DEFAULT.again.every) } }, again2: { enabled: cfg?.again2?.enabled === true, every: { ...(cfg?.again2?.every || DL_DEFAULT.again2.every) } } });
// Sekunden einer Angabe (Zahl und Einheit); NaN bei einer ungültigen Zahl
const dlSeconds = (f) => (Number.isInteger(f?.value) && DL_UNITS[f.unit] ? f.value * DL_UNITS[f.unit] : NaN);
// Grenzen wie der Server (DELIVERY_FAIL_MIN, DELIVERY_FAIL_MAX): Frist 1 Minute bis 365 Tage (bis 1.188.2: 14 Tage; Wunsch des Nutzers 2026-12-09)
const DL_FAIL_MAX = 365 * 86400;
const dlFailOk = (f) => dlSeconds(f) >= 60 && dlSeconds(f) <= DL_FAIL_MAX;
// Kürzester Abstand zweier Prüfzeiten (1.189.0): ein eigener Abstand genau, wöchentlich 7 Tage, monatlich 28 Tage, alle 3 Monate 84 Tage (der Wochentag kann den Abstand
// so weit verkürzen). Ist die Frist länger, fallen Prüfzeiten aus, solange eine Prüfung läuft (der Server startet nie eine zweite).
const DL_GAPS = { weekly: 7 * 86400, monthly: 28 * 86400, quarterly: 84 * 86400 };
const dlGap = (c) => (c.rhythm === "interval" ? dlSeconds(c.every) : DL_GAPS[c.rhythm] ?? NaN);
// Eigener Abstand (1.104.0): 1 Minute bis 365 Tage, wie der Server (DELIVERY_EVERY_MIN/MAX)
const dlEveryOk = (f) => dlSeconds(f) >= 60 && dlSeconds(f) <= 365 * 86400;
// Erneut versuchen (1.104.0): Schalter und Anzahl 1 bis 20 (der Abstand ist immer automatisch); bei ausgeschaltetem Schalter zählt die Anzahl nicht
// Expertenmodus (1.108.0): eigene Wartezeit nach einer Stufe, 1 Minute bis 365 Tage wie die Frist (Server: DELIVERY_WAIT_MIN, DELIVERY_FAIL_MAX)
const dlWaitOk = (f) => dlSeconds(f) >= 60 && dlSeconds(f) <= DL_FAIL_MAX;
// Eine leise Stufe während ihrer Wartezeit erneut senden (2.14.0 Stufe 1, 2.15.0 Stufe 2, Wünsche des Nutzers 2026-12-13/14): Abstand 1 Stunde bis 365 Tage wie der Server
// (DELIVERY_AGAIN_MIN); nur im Expertenmodus, nie die Push-Aktion (`stage_again`, `again_window`)
const AGAIN_KEY = { 1: "again", 2: "again2" };
const dlAgainOk = (f) => dlSeconds(f) >= 3600 && dlSeconds(f) <= DL_FAIL_MAX;
const dlAgainShown = (c, n) => c.expert && Boolean(AGAIN_KEY[n]) && c.stages.includes(n);
const dlAgainOn = (c, n) => dlAgainShown(c, n) && c[AGAIN_KEY[n]].enabled;
// Sekunden als Zahl und grösste Einheit, die genau aufgeht (Tage, Stunden, sonst auf ganze Minuten gerundet, mindestens 1)
const dlSplit = (sec) => (sec >= 86400 && sec % 86400 === 0 ? { value: sec / 86400, unit: "days" } : sec >= 3600 && sec % 3600 === 0 ? { value: sec / 3600, unit: "hours" } : { value: Math.max(1, Math.round(sec / 60)), unit: "minutes" });
// Die Anzahl der Wiederholungen gilt nur im Expertenmodus; sonst immer 20 (Wunsch des Nutzers 2026-11-30, Server: `repeat_count`)
const DL_AUTO_COUNT = 20;
const dlCountFine = (c) => !c.repeat.enabled || !c.expert || dlCountOk(c.repeat);
const dlCountOk = (r) => !r.enabled || (Number.isInteger(r.count) && r.count >= 1 && r.count <= 500);
const short = (service) => String(service || "").replace(/^notify\./, "");

export class GroupsUi {
  constructor(host) {
    this.host = host;
    this.q = "";
    this.filter = "all";
    this.sort = { key: "name", dir: "asc" };
    this.edit = null; // Formular: { id, name, members, current, service, error }
    this._sending = new Set();
    this._seq = 0;
    this.showUnused = false; // Gruppen von Home Assistant, die nirgends Empfänger sind (1.102.0, Wunsch des Nutzers 2026-11-29): Standard ausgeblendet
    this.view = new DeliveryView(host); // Fenster mit Verlauf, Bestätigungszeit und Geräten
  }

  _t(key, vars) {
    return this.host._t(key, vars);
  }

  get data() {
    const d = this.host._data?.recipient_groups;
    return { own: d?.own || [], ha: d?.ha || [], max: d?.max || 20, name_max: d?.name_max || 40, max_members: d?.max_members || 20 };
  }

  // Alle Zeilen der Liste: erst die eigenen, dann die von Home Assistant (nur lesbar)
  rows() {
    const d = this.data;
    return [
      ...d.own.map((g) => ({ ...g, ha: false })),
      ...d.ha.filter((g) => this.showUnused || g.used).map((g) => ({ ...g, id: "", ha: true, registered: true })),
    ];
  }

  _dlg() {
    return this.host._root.getElementById("ag-grouplist");
  }

  _formDlg() {
    return this.host._root.getElementById("ag-group");
  }

  // ----- Kapitel und Zeile -----

  // Zusammenfassung: "3 Gruppen" und, wenn es welche gibt, "und 2 weitere von Home Assistant"
  _summary() {
    const d = this.data;
    const n = d.own.length;
    const title = n === 0 ? this._t("groupsNone") : n === 1 ? this._t("groupsOne") : this._t("groupsMany", { n });
    return { title, sub: d.ha.length ? this._t(n ? "groupsHaMore" : "groupsHaOnly", { n: d.ha.length }) : "" };
  }

  _sumRow(extraClass = "") {
    const { title, sub } = this._summary();
    const full = this.data.own.length >= this.data.max;
    return `<div class="ag-setrow ag-rtsum ${extraClass}"><span class="ag-oav ${TINT}" aria-hidden="true">${ic("peopleGroup", 20)}</span>
      <div class="ag-settx"><b>${esc(title)}</b>${sub ? `<small>${txt(sub)}</small>` : ""}</div>
      <div class="ag-btnrow"><button class="ag-btn" data-grp="add" ${full ? "disabled" : ""}>${ic("plus", 18)}${esc(this._t("groupAdd"))}</button>
        <button class="ag-btn" data-grp="open">${ic("peopleGroup", 18)}${esc(this._t("groupsShow"))}</button></div></div>`;
  }

  // Kapitel ganz oben unter Konfiguration › Meldungen
  chapterHtml() {
    return chapter(this._t("groupsTitle"), `<div class="ag-card ag-setlist ag-codes ag-rt ag-groups">${this._sumRow()}</div>`, this._t("groupsHint"), "ag-grpchap");
  }

  // Einrichtungsassistent, Schritt "Meldungen": nur die Zeile mit Zusammenfassung und einem Knopf, der dasselbe Fenster öffnet
  wizardRowHtml() {
    const { title, sub } = this._summary();
    return `<div class="ag-card ag-setlist ag-wz-groups"><div class="ag-setrow ag-rtsum"><span class="ag-oav ${TINT}" aria-hidden="true">${ic("peopleGroup", 20)}</span>
      <div class="ag-settx"><b>${esc(this._t("groupsTitle"))}</b><small>${txt([title, sub].filter(Boolean).join(" · "))}</small></div>
      <div class="ag-btnrow"><button class="ag-btn" data-grp="open">${ic("peopleGroup", 18)}${esc(this._t("groupsManage"))}</button></div></div></div>`;
  }

  // ----- Fenster mit der Liste -----

  _pills(members) {
    const services = new Set(this.host._data?.notify_services || []);
    return `<div class="ag-grp-mem">${members.length
      ? members.map((m) => `<span class="ag-rpill ${services.has(m) ? "" : "gone"}">${ic("bell", 14)}<span>${esc(short(m))}</span></span>`).join("")
      : `<span class="ag-t2 ag-small">${txt(this._t("groupNoMembersShort"))}</span>`}</div>`;
  }

  _table() {
    const t = (k, v) => this._t(k, v);
    const all = this.rows();
    const shown = all.filter((g) => (this.filter === "own" ? !g.ha : this.filter === "ha" ? g.ha : true) && matchQuery(this.q, g.name, g.service, ...g.members.map(short)));
    if (!shown.length) return `<div class="ag-card ag-popempty"><span class="ag-t2">${esc(t("groupNoMatch"))}</span></div>`;
    const cmp = (a, b) => String(a).localeCompare(String(b), this.host._lang || "en", { sensitivity: "base", numeric: true });
    const list = [...shown].sort((a, b) => {
      const by = this.sort.key === "members" ? a.members.length - b.members.length : cmp(a.name, b.name);
      return (by || cmp(a.name, b.name)) * (this.sort.dir === "desc" ? -1 : 1);
    });
    const btn = (act, icon, label, id) => `<button class="ag-iconbtn" data-grp="${act}" data-id="${esc(id)}" title="${esc(label)}" aria-label="${esc(label)}">${ic(icon, 18)}</button>`;
    const rows = list.map((g) => {
      const badge = g.ha
        ? `<span class="ag-grp-badge" title="${esc(t("groupHaTip"))}">${ic("homeAssistant", 13)}${esc(t("groupHaBadge"))}</span><span class="ag-grp-lock-ic" title="${esc(t("groupHaTip"))}">${ic("lockClosed", 13)}</span>`
        : g.registered === false
          ? `<span class="ag-grp-badge warn" title="${esc(t("groupInactiveTip"))}">${ic("alert", 13)}${esc(t("groupInactive"))}</span>`
          : "";
      const dl = g.delivery;
      const on = Boolean(dl?.config?.enabled);
      const running = Boolean(dl?.running);
      const play = `<button class="ag-iconbtn ${running ? "ag-running" : ""}" data-grp="dl-test" data-service="${esc(g.service)}" ${on ? "" : "disabled"} title="${esc(on ? t(running ? "dlStop" : "dlTest") : t("dlTestOff"))}" aria-label="${esc(`${t(running ? "dlStop" : "dlTest")}: ${g.name}`)}">${ic(running ? "stop" : "check", 18)}</button>`;
      const hist = `<button class="ag-iconbtn" data-grp="dl-open" data-service="${esc(g.service)}" ${on || dl?.last_run ? "" : "disabled"} title="${esc(t("dlHistory"))}" aria-label="${esc(`${t("dlHistory")}: ${g.name}`)}">${ic("chartBox", 18)}</button>`;
      const edit = g.ha ? `<button class="ag-iconbtn" data-grp="edit" data-service="${esc(g.service)}" title="${esc(`${t("groupEdit")}: ${g.name}`)}" aria-label="${esc(`${t("groupEdit")}: ${g.name}`)}">${ic("pencil", 18)}</button>` : btn("edit", "pencil", `${t("groupEdit")}: ${g.name}`, g.id);
      const acts = `<div class="ag-wf-btns ag-codebtns">${dl ? hist + play : ""}${edit}${g.ha ? `<button class="ag-iconbtn ag-grp-nodel" disabled title="${esc(t("groupHaNoDelete"))}" aria-label="${esc(`${t("groupHaNoDelete")}: ${g.name}`)}">${ic("trash", 18)}</button>` : btn("del", "trash", `${t("deleteOk")}: ${g.name}`, g.id)}</div>`; // Reihenfolge wie beim HealthCheck (Wunsch des Nutzers 2026-11-30): Verlauf, Test (grünes Häkchen, beim Lauf der rote Stopp), Stift, Papierkorb; eine Gruppe von Home Assistant lässt den Platz des Papierkorbs leer: alle Knöpfe stehen in jeder Zeile an derselben Stelle (Wunsch des Nutzers 2026-11-30)
      // Am Handy statt der Pillen die Zahl der Mitglieder in der Spalte (1.160.0, Entscheid des Nutzers 2026-12-06): die Pillen machten die Zeilen sehr hoch
      const count = g.members.length === 1 ? t("groupMemberCount1") : t("groupMemberCount", { n: g.members.length });
      return `<tr data-group="${esc(g.id || `ha:${g.name}`)}" class="${g.ha ? "ag-grp-ha" : ""}"><td class="ag-codename ag-grp-name"><div class="ag-grp-title"><b>${esc(g.name)}</b>${badge ? `<span class="ag-grp-tags">${badge}</span>` : ""}</div>${this._statusHtml(g)}</td>
        <td class="ag-grp-memcol">${this._pills(g.members)}<span class="ag-grp-count ag-t2">${esc(count)}</span></td><td class="ag-acts">${acts}</td></tr>`;
    }).join("");
    const th = (k, label) => {
      const on = this.sort.key === k;
      return `<th class="ag-grp-th-${k}" aria-sort="${on ? (this.sort.dir === "desc" ? "descending" : "ascending") : "none"}"><button type="button" class="ag-sortbtn ${on ? "on" : ""}" data-grp="sort" data-key="${k}" title="${esc(t("sortBy", { column: label }))}">${esc(label)}${on ? ic(this.sort.dir === "desc" ? "arrowDown" : "arrowUp", 14) : ""}</button></th>`;
    };
    return `<div class="ag-card ag-codewrap"><table class="ag-table ag-codetable ag-grptable"><tr>${th("name", t("groupColName"))}${th("members", t("groupColMembers"))}<th class="ag-codeacts"></th></tr>${rows}</table></div>`;
  }

  _chips() {
    const rows = this.rows();
    const n = { all: rows.length, own: rows.filter((g) => !g.ha).length, ha: rows.filter((g) => g.ha).length };
    const chip = (k, icon, label) => `<button type="button" class="ag-chip ${this.filter === k ? "on" : ""}" data-grp="filter" data-filter="${k}" aria-pressed="${this.filter === k}">${icon ? ic(icon, 16) : ""}${esc(label)} ${n[k]}</button>`;
    return chip("all", "", this._t("groupFilterAll")) + chip("own", "shield", this._t("groupFilterOwn")) + (n.ha ? chip("ha", "homeAssistant", this._t("groupFilterHa")) : "");
  }

  // Status der Empfangsprüfung unter dem Namen: aus, oder die Zahl der Geräte je Zustand (nur was es gibt)
  _statusHtml(g) {
    const dl = g.delivery;
    const t = (k, v) => this._t(k, v);
    if (!dl) return "";
    if (!dl.config?.enabled) return `<div class="ag-dl-line off">${ic("signal", 14)}<span>${esc(t("dlOffLine"))}</span></div>`;
    const c = dl.counts || {};
    const parts = [["ok", c.ok], ["failed", c.failed], ["pending", c.pending], ["na", c.na]].filter(([, n]) => n > 0).map(([k, n]) => `<span class="ag-dl-pill ${k}" title="${esc(t(`dlCount_${k}`, { n }))}"><i></i>${esc(t(`dlCount_${k}`, { n }))}</span>`);
    const next = dl.next_run ? `<span class="ag-t2 ag-small">${txt(t("dlNext", { when: new Date(dl.next_run).toLocaleString(this.host._lang || "en", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) }))}</span>` : "";
    return `<div class="ag-dl-line">${parts.join("") || `<span class="ag-t2 ag-small">${txt(t("dlNoResult"))}</span>`}${next}</div>`;
  }

  // Gruppen von Home Assistant, die nirgends Empfänger sind, sind ausgeblendet; das Kontrollkästchen zeigt sie (eigene Gruppen immer)
  _unusedHtml() {
    const hidden = this.data.ha.filter((g) => !g.used).length;
    if (!this.data.ha.length) return "";
    // Ein Schalter links, Text rechts (Grundregel). Gibt es keine nicht verwendete Gruppe, ist er aus und gesperrt und sagt es: nie ein Schalter ohne Wirkung
    const none = hidden === 0;
    return `<div class="ag-dl-unused ${none ? "off" : ""}"><button type="button" class="ag-toggle ${this.showUnused && !none ? "on" : ""}" data-grp="unused" role="switch" aria-checked="${this.showUnused && !none}" aria-label="${esc(this._t("dlShowUnused"))}" ${none ? "disabled" : ""}></button>
      <span>${esc(this._t("dlShowUnused"))} <b>(${hidden})</b>${none ? `<small>${txt(this._t("dlUnusedNone"))}</small>` : ""}</span></div>`;
  }

  // "Was ist die Empfangsprüfung?" zum Aufklappen, wie "Was ist im Backup?" (Wunsch des Nutzers 2026-11-29): was sie tut, die Stufen, der Ablauf und der
  // Zusammenhang mit Selbsttest und HealthCheck. Steht unter der Liste und im Formular.
  _aboutHtml() {
    return `<details class="ag-st-about ag-bk-about ag-dl-about"><summary>${ic("info", 16)}<span>${esc(this._t("dlAbout"))}</span></summary>${bkAboutBody(this._t("dlAboutText"))}</details>`;
  }

  listHtml() {
    const t = (k, v) => this._t(k, v);
    const rows = this.rows();
    const add = (cls) => `<button class="ag-btn ${cls}" data-grp="add" ${this.data.own.length >= this.data.max ? "disabled" : ""}>${ic("plus", 18)}${esc(t("groupAdd"))}</button>`;
    const tools = rows.length || this.data.ha.length ? `<div class="ag-tools ag-pop-tools">${searchField("data-grp", "search", this.q, t("groupFilter"), t("clearSearch"))}${this._chips()}${this._unusedHtml()}</div>` : "";
    const body = rows.length ? `<div class="ag-grpbody">${this._table()}</div>` : `<div class="ag-card ag-rtempty"><span class="ag-t2">${esc(t("groupsEmpty"))}</span>${add("primary")}</div>`;
    // Hinweis (1.101.0, Wunsch des Nutzers 2026-11-29): nur wenn es Gruppen von Home Assistant gibt, unter der Liste
    const tip = this.data.ha.length ? `<p class="ag-t2 ag-small ag-grp-tip">${ic("info", 14)} <span>${esc(t("groupsTip"))}</span></p>` : "";
    return `<div class="ag-dlg-body ag-code-pop"><div class="ag-pop-head">${iconTitle("peopleGroup", TINT, t("groupsTitle"))}${tools}</div>${body}${rows.length ? tip : ""}${this._aboutHtml()}
      <div class="ag-dlg-btns"><button class="ag-btn" data-grp="list-close">${ic("close", 18)}${esc(t("close"))}</button>${rows.length ? add("primary") : ""}</div></div>`;
  }

  open() {
    const dlg = this._dlg();
    if (!dlg.open) Object.assign(this, { q: "", filter: "all" });
    this.refresh(true);
    if (!dlg.open) dlg.showModal();
  }

  // Nach jeder Änderung folgt das offene Fenster. Steht die Tabelle schon da, wird nur sie neu gezeichnet: das Suchfeld behält Text und Fokus.
  refresh(force = false) {
    const dlg = this._dlg();
    if (!dlg || (!dlg.open && !force)) return;
    const body = dlg.querySelector(".ag-grpbody");
    if (!force && body && this.rows().length) {
      body.innerHTML = this._table();
      const chips = dlg.querySelector(".ag-pop-tools");
      if (chips) {
        chips.querySelectorAll(".ag-chip").forEach((c) => c.remove());
        chips.insertAdjacentHTML("beforeend", this._chips());
      }
      const add = dlg.querySelector('[data-grp="add"]');
      if (add) add.disabled = this.data.own.length >= this.data.max;
      stickHead(dlg); // die Pillen können umbrechen: der Kopf der Tabelle klebt unter der neuen Höhe
      return;
    }
    const top = dlg.querySelector(".ag-dlg-body")?.scrollTop || 0;
    dlg.innerHTML = this.listHtml();
    // Der Tabellenkopf klebt unter Titel und Suche (Regel "Tabellenkopf klebt immer", Review 2026-12-14, S2-6)
    stickHead(dlg);
    const again = dlg.querySelector(".ag-dlg-body");
    if (again && top) again.scrollTop = top;
  }

  // Nach einer Änderung auf dem Server: Daten neu holen, offenes Fenster und die Seite (Kapitel, Empfänger) nachziehen
  async _changed() {
    await this.host._fetch();
    this.refresh();
    this.view.refresh();
    this.host._renderView(true);
  }

  // ----- Formular: Hinzufügen und Bearbeiten -----

  _services() {
    const own = new Set(this.data.own.map((g) => g.service));
    return (this.host._data?.notify_services || []).filter((s) => !own.has(s));
  }

  // Eine Gruppe von Home Assistant trägt in der Auswahl ihre Mitgliederzahl: sie wird beim Hinzufügen aufgelöst
  _optionLabel(service) {
    const g = this.data.ha.find((x) => x.service === service);
    return g ? this._t("groupOptHa", { name: short(service), count: g.members.length }) : short(service);
  }

  _membersHtml() {
    const e = this.edit;
    const services = this._services();
    const free = services.filter((s) => !e.members.includes(s));
    const pills = e.members.map((m) => `<span class="ag-rpill ${services.includes(m) ? "" : "gone"}">${ic("bell", 14)}<span>${esc(short(m))}</span><button type="button" class="ag-rx" data-grp="member-del" data-member="${esc(m)}" aria-label="${esc(this._t("ntRemove", { name: short(m) }))}">${ic("close", 14)}</button></span>`).join("");
    const select = services.length
      ? `<select class="ag-input ag-rsel" data-grp="member-add" aria-label="${esc(this._t("groupAddMember"))}" ${free.length && e.members.length < this.data.max_members ? "" : "disabled"}>
          <option value="">${esc(this._t(free.length ? "groupAddMember" : "groupAllChosen"))}</option>${free.map((s) => `<option value="${esc(s)}">${esc(this._optionLabel(s))}</option>`).join("")}</select>`
      : `<div class="ag-t2 ag-small">${txt(this._t("ntNoServices"))}</div>`;
    const none = !e.members.length && services.length ? `<small class="ag-warntext">${ic("alert", 14)} ${esc(this._t("groupNoMembers"))}</small>` : "";
    return `${select}${pills ? `<div class="ag-rpills">${pills}</div>` : ""}${none}${this._noteHtml()}`;
  }

  _previewHtml() {
    const e = this.edit;
    if (e.id) return "";
    if (e.error === "name_taken") return `<span class="ag-warntext">${ic("alert", 14)} ${esc(this._t("groupServiceTaken", { service: e.service }))}</span>`;
    if (e.service && !e.error) return `<span class="ag-grp-ok">${ic("check", 14)} ${esc(this._t("groupServiceAs", { service: e.service }))}</span>`;
    return "";
  }

  _canSave() {
    const e = this.edit;
    if (!e) return false;
    if (!dlFailOk(e.dl.fail_after) || !dlCountFine(e.dl) || (e.dl.rhythm === "interval" && !dlEveryOk(e.dl.every)) || !e.dl.stages.length || this._expertBlock(e.dl)) return false;
    return e.ha || e.id ? true : Boolean(e.name.trim()) && Boolean(e.service) && !e.error;
  }

  // ----- Formular: Empfangsprüfung -----

  _dlChanged() {
    const e = this.edit;
    return JSON.stringify(e.dl) !== JSON.stringify(e.dlStart);
  }

  // Expertenmodus (1.108.0): die Stufen mit eigener Wartezeit. Jede gewählte Stufe ausser der letzten wartet bis zur nächsten; nach der letzten steht die Zeit bis zum Neustart,
  // aber nur mit "Erneut versuchen" (sonst läuft nach der letzten Stufe nur die Frist ab)
  _waitKeys(c) {
    const st = [...c.stages].sort();
    return st.slice(0, -1).concat(c.repeat.enabled && dlCountFine(c) && st.some((n) => n < 3) ? st.slice(-1) : []);
  }

  // Rot sperrt "Speichern" (nie still kürzen): eine Stufe nach dem Ende der Frist, eine Wiederholung einer Stufe, die nie stattfände, oder Wiederholungen, die nicht mehr in die
  // Frist passen; gerechnet wie der Server (`expert_problem`). Zurück kommt der Schlüssel des Textes, die Zahlen dazu liefert `_problemArgs`.
  _expertProblem(c) {
    if (!c.expert) return "";
    const fail = dlSeconds(c.fail_after);
    if (!Number.isFinite(fail) || fail < 60) return "";
    const w = this._stageWaits(c);
    const st = [...c.stages].sort();
    if (!w || !this._waitKeys(c).every((n) => dlWaitOk(c.wait_after[n]))) return "";
    if (st.slice(0, -1).reduce((a, n) => a + w[n], 0) >= fail) return "dlExpertWaits";
    if (this._againProblem(c)) return "dlExpertAgain";
    if (this._repeating(c) && st.some((n) => n < 3) && this._count(c) * this._cycle(c) >= fail) return "dlExpertRepeats";
    return "";
  }

  // Die erste wiederholte Stufe, deren Abstand nicht kürzer ist als ihr Fenster (sie käme nie ein zweites Mal), sonst 0
  _againProblem(c) {
    for (const n of [1, 2]) {
      const a = c[AGAIN_KEY[n]];
      const win = this._againWin(c, n);
      if (dlAgainOn(c, n) && dlAgainOk(a.every) && win && dlSeconds(a.every) >= win.sec) return n;
    }
    return 0;
  }

  // Zahlen zu den roten Texten (2.15.0, Wunsch des Nutzers 2026-12-14: "die Texte sollen sehr klar sein"): welche Stufe, wann, wie lange
  _problemArgs(c, problem) {
    const fail = dlSeconds(c.fail_after);
    const w = this._stageWaits(c) || {};
    const st = [...c.stages].sort();
    if (problem === "dlExpertWaits") {
      let at = 0;
      for (const n of st) {
        if (at >= fail) return { n, at: this._days(at), fail: this._days(fail) };
        at += w[n];
      }
      return { n: st[st.length - 1], at: this._days(at), fail: this._days(fail) };
    }
    if (problem === "dlExpertAgain") {
      const n = this._againProblem(c);
      const win = this._againWin(c, n);
      return { n, every: this._days(dlSeconds(c[AGAIN_KEY[n]].every)), window: this._days(win.sec), until: this._t(`dlAgainUntil_${win.end}`) };
    }
    return { count: this._count(c), cycle: this._days(this._cycle(c)), last: this._days(this._count(c) * this._cycle(c)), fail: this._days(fail) };
  }

  _repeating(c) {
    return c.repeat.enabled && dlCountFine(c);
  }

  // Bis wann eine wiederholte Stufe erneut gesendet wird, wie der Server (`again_window`): bis zur nächsten Stufe; die letzte bis zum Neubeginn der Runde, ohne Neubeginn bis zum Ausfall
  _againWin(c, n) {
    const w = this._stageWaits(c);
    if (!w) return null;
    const st = [...c.stages].sort();
    if (n !== st[st.length - 1]) return { sec: w[n], end: "next" };
    if (this._repeating(c)) return { sec: w[n], end: "restart" };
    return { sec: dlSeconds(c.fail_after) - st.filter((m) => m < n).reduce((a, m) => a + w[m], 0), end: "fail" };
  }

  _count(c) {
    return c.expert ? Number(c.repeat.count) : DL_AUTO_COUNT;
  }

  // Vorschlag zur roten Meldung (Wunsch des Nutzers 2026-11-30): immer das berechnete Maximum, das gerade noch passt; ein Klick übernimmt es
  // Wiederholungen: grösste Anzahl, deren letzte Runde noch vor dem Ende der Frist beginnt; Wartezeiten: die späteste Zeit vor der letzten Stufe, die allein noch passt
  _expertFix(c) {
    const problem = this._expertProblem(c);
    const fail = dlSeconds(c.fail_after);
    if (!problem || !Number.isFinite(fail)) return null;
    if (problem === "dlExpertAgain") return null; // den Abstand wählt der Nutzer, ein Vorschlag wäre geraten
    if (problem === "dlExpertRepeats") {
      const count = Math.ceil(fail / this._cycle(c)) - 1;
      return count >= 1 ? { kind: "count", count } : null;
    }
    const w = this._stageWaits(c);
    const st = [...c.stages].sort().slice(0, -1);
    if (!w || !st.length) return null;
    // Von der letzten Zeit zur ersten: die erste, die mit einem Wert von mindestens 1 Minute noch passt, bekommt das Maximum (die anderen bleiben, wie sie sind)
    for (const key of [...st].reverse()) {
      const others = st.filter((n) => n !== key).reduce((a, n) => a + w[n], 0);
      const seconds = Math.floor((fail - others - 1) / 60) * 60;
      if (seconds >= 60) return { kind: "wait", key, seconds };
    }
    return null;
  }

  // Inhalt der roten Meldung: Symbol, Text und, wenn es ein Maximum gibt, die Pille mit dem Vorschlag
  _problemInner(c) {
    const problem = this._expertProblem(c);
    if (!problem) return "";
    const fix = this._expertFix(c);
    const label = !fix ? "" : fix.kind === "count" ? this._t("dlFixCount", { count: fix.count }) : this._t("dlFixWait", { n: fix.key, time: fmtDur(fix.seconds) });
    return `${ic("alert", 14)} <span>${esc(this._t(problem, this._problemArgs(c, problem)))}</span>${label ? `<button type="button" class="ag-chip ag-dl-fix" data-grp="dl-fix">${esc(label)}</button>` : ""}`;
  }

  _expertBlock(c) {
    return c.expert && (!this._waitKeys(c).every((n) => dlWaitOk(c.wait_after[n])) || [1, 2].some((n) => dlAgainOn(c, n) && !dlAgainOk(c[AGAIN_KEY[n]].every)) || Boolean(this._expertProblem(c)));
  }

  // Länge eines Durchlaufs im Expertenmodus: alle Wartezeiten der gewählten Stufen zusammen (`retry_interval`)
  _cycle(c) {
    const w = this._stageWaits(c);
    return Math.max(30, w ? c.stages.reduce((a, n) => a + w[n], 0) : 0);
  }

  // Beim Einschalten, Wählen einer Stufe oder dem Einschalten der Wiederholung bekommt jede angezeigte Zeit ohne Wert den Wert der Automatik (nie leer, nie ein Sprung der Zeitleiste)
  _fillWaits() {
    const c = this.edit.dl;
    const auto = this._stageWaits({ ...c, expert: false });
    if (!auto) return;
    for (const n of [1, 2, 3]) if (!dlWaitOk(c.wait_after[n])) c.wait_after[n] = dlSplit(auto[n]);
  }

  // Schalter "Expertenmodus" unten links in der festen Fusszeile des Formulars (Wunsch des Nutzers 2026-11-30), nur bei eingeschalteter Prüfung
  _expertFoot() {
    const c = this.edit?.dl;
    return `<label class="ag-dl-expfoot" ${c?.enabled ? "" : "hidden"} title="${esc(this._t("dlExpertTip"))}"><button type="button" class="ag-toggle ${c?.expert ? "on" : ""}" data-grp="dl-expert" role="switch" aria-checked="${Boolean(c?.expert)}" aria-label="${esc(this._t("dlExpert"))}"></button><span>${esc(this._t("dlExpert"))}</span></label>`;
  }

  // Zahl und Einheit der Frist (Zahl links, Einheit rechts); die Zeile mit Beschriftung baut `_frow`
  _numUnit(which, value, unit, ariaKey) {
    return `<input class="ag-input small" type="number" min="0" step="1" inputmode="numeric" data-grp="dl-num" data-which="${which}" value="${esc(Number.isFinite(value) ? value : "")}" aria-label="${esc(this._t(ariaKey))}">
      <select class="ag-input rest ag-unit" data-grp="dl-unit" data-which="${which}" aria-label="${esc(`${this._t(ariaKey)}: ${this._t("hcUnit")}`)}">${Object.keys(DL_UNITS).map((u) => `<option value="${u}" ${u === unit ? "selected" : ""}>${esc(this._t(`dlUnit_${u}`))}</option>`).join("")}</select>`;
  }

  // Eine Zeile des Formulars (Variante B des Mockups empfangspruefung-felder-v1, Wunsch des Nutzers 2026-11-30): Beschriftung rechtsbündig dicht vor dem Feld,
  // alle Felder gleich breit und rechtsbündig; Zahlfelder sind alle gleich klein und stehen genau übereinander
  // `range` (2.15.0): unter einem roten Feld steht, was erlaubt ist (vorher war es nur rot, ohne Grund); `_setNum` blendet ihn beim Tippen ein und aus
  _frow(label, inner, bad = false, range = "") {
    const note = range ? `<small class="ag-dl-range ag-dl-failbad" ${bad ? "" : "hidden"}>${ic("alert", 14)}<span>${esc(range)}</span></small>` : "";
    return `<label class="ag-dl-frow"><span class="ag-dl-lab">${esc(label)}</span><span class="ag-dl-fc ag-dl-pair ${bad ? "bad" : ""}">${inner}</span></label>${note}`;
  }

  // Die Einstellungen der Prüfung: Schalter, Rhythmus (Wochentag, Uhrzeit), Stufen, Frist, Wiederholung. Kurz gehalten: die Erklärung steht im Handbuch.
  _dlHtml() {
    const e = this.edit;
    const c = e.dl;
    const t = (k, v) => this._t(k, v);
    const locale = this.host._lang || "en";
    const days = [0, 1, 2, 3, 4, 5, 6].map((i) => `<option value="${i}" ${c.weekday === i ? "selected" : ""}>${esc(new Date(2024, 0, 1 + i).toLocaleDateString(locale, { weekday: "long" }))}</option>`).join("");
    const rhythmKey = dlRhythmKey(c);
    const rhythms = DL_RHYTHMS.map((r) => `<option value="${r}" ${rhythmKey === r ? "selected" : ""}>${esc(t(`dlRhythm_${r}`))}</option>`).join("");
    // Symbol immer vor dem Schalter, auf derselben Zeile (Grundregel [Symbol][Schalter][Text], Vorgabe des Nutzers; auch hier die Kachel `rowIcon`)
    const stage = (n, icon) => `<div class="ag-dl-stage">${rowIcon(icon, c.stages.includes(n))}<button type="button" class="ag-toggle ${c.stages.includes(n) ? "on" : ""}" data-grp="dl-stage" data-stage="${n}" role="switch" aria-checked="${c.stages.includes(n)}" aria-label="${esc(t(`dlStage${n}`))}"></button>
      <div class="ag-dl-sttx"><b>${esc(t(`dlStage${n}`))}</b><small>${txt(t(`dlStage${n}Tip`))}</small></div></div>`;
    // Pfeil zwischen den Stufen (Wunsch des Nutzers 2026-11-29): die Stufen laufen von oben nach unten, die nächste nur ohne Antwort. Linie mit Pfeilspitze unter der Kachel, nie ein runder Knopf
    // mit Winkel (er sah aus wie ein Aufklapp-Knopf, Meldung des Nutzers 2026-11-30; Mockup `empfangspruefung-stufen-v1`, Variante A)
    // Die Wartezeit steht dabei (Wunsch des Nutzers 2026-11-30): "Keine Antwort nach 7 min 30 s? Dann weiter mit:", gerechnet wie der Server (`_stageWaits`); ist die Stufe davor aus oder die Frist ungültig, steht der Text ohne Zeit
    const waits = this._stageWaits(c);
    const wkeys = c.expert ? this._waitKeys(c) : [];
    const stSorted = [...c.stages].sort();
    const waitRow = (n, key) => this._frow(t(n === stSorted[stSorted.length - 1] ? "dlWaitRestart" : "dlWaitNext"), this._numUnit(`w${n}`, c.wait_after[n]?.value, c.wait_after[n]?.unit || "minutes", key), !dlWaitOk(c.wait_after[n]), t("dlRangeWait"));
    const againOf = (n) => (dlAgainShown(c, n) ? this._againHtml(c, n) : "");
    const lastStage = stSorted[stSorted.length - 1];
    // Die Wiederholung der letzten leisen Stufe ohne Neubeginn steht direkt unter ihr (2.16.0, Wunsch des Nutzers 2026-12-14: unter der ausgeschalteten Push-Aktion sah sie aus,
    // als gehöre sie dazu); die Linie endet ohne Pfeilspitze, danach kommt nichts mehr
    const tail = (n) => n === lastStage && c.expert && !wkeys.includes(n) && dlAgainShown(c, n);
    const then = (n) => tail(n) ? `<div class="ag-dl-then ex ag-dl-tail"><span class="ag-dl-thenln"></span><div class="ag-dl-thencol">${againOf(n)}</div></div>`
      : c.expert && wkeys.includes(n) && n !== lastStage ? `<div class="ag-dl-then ex"><span class="ag-dl-thenln"></span><div class="ag-dl-thencol">${waitRow(n, "dlWaitNext")}${againOf(n)}</div></div>` : c.expert ? `<div class="ag-dl-then" aria-hidden="true"><span class="ag-dl-thenln"></span><small>${txt(t("dlThen"))}</small></div>` : `<div class="ag-dl-then" aria-hidden="true"><span class="ag-dl-thenln"></span><small>${txt(waits && c.stages.includes(n) ? t("dlThenIn", { time: this._dur(waits[n]) }) : t("dlThen"))}</small></div>`;
    const failBad = !dlFailOk(c.fail_after);
    // Erneut versuchen (Wunsch des Nutzers 2026-11-29): Schalter links, Text rechts; die Anzahl steht allein in einer eigenen Zeile und nur bei eingeschaltetem Schalter
    const countBad = !dlCountFine(c);
    const repeat = `<div class="ag-dl-rep"><div class="ag-dl-stage">${rowIcon("history", c.repeat.enabled)}<button type="button" class="ag-toggle ${c.repeat.enabled ? "on" : ""}" data-grp="dl-repeat" role="switch" aria-checked="${c.repeat.enabled}" aria-label="${esc(t("dlRepeat"))}"></button>
      <div class="ag-dl-sttx"><b>${esc(t("dlRepeat"))}</b><small>${txt(t(c.expert ? "dlRepeatTipExpert" : "dlRepeatTip"))}</small></div></div>
      ${c.repeat.enabled && c.expert ? this._frow(t("dlRepeatMax"), `<input class="ag-input small" type="number" min="1" max="500" step="1" inputmode="numeric" data-grp="dl-count" value="${esc(Number.isNaN(c.repeat.count) ? "" : c.repeat.count)}" aria-label="${esc(t("dlRepeatCount"))}"><span class="ag-dl-unitw">${esc(t("dlRepeatTimes"))}</span>`, countBad, t("dlRangeCount")) : ""}</div>`;
    // Zeilen je nach Rhythmus (Wunsch des Nutzers 2026-11-30): minütlich und stündlich: nur "Alle [Zahl] Minuten/Stunden", kein Wochentag, keine Uhrzeit; täglich: "Alle [Zahl] Tage" und die
    // Uhrzeit, kein Wochentag; wöchentlich, monatlich, alle 3 Monate: Wochentag und Uhrzeit
    const everyBad = !dlEveryOk(c.every);
    const isInterval = c.rhythm === "interval";
    const rows = [this._frow(t("dlRhythm"), `<select class="ag-input" data-grp="dl-rhythm">${rhythms}</select>`)];
    if (isInterval) rows.push(this._frow(t("dlEvery"), `<input class="ag-input small" type="number" min="1" step="1" inputmode="numeric" data-grp="dl-num" data-which="every" value="${esc(Number.isNaN(c.every.value) ? "" : c.every.value)}" aria-label="${esc(t("dlEvery"))}"><span class="ag-dl-unitw">${esc(t(`dlUnit_${c.every.unit}`))}</span>`, everyBad, t("dlRangeWait")));
    else rows.push(this._frow(t("dlWeekday"), `<select class="ag-input" data-grp="dl-weekday">${days}</select>`));
    if (!isInterval || c.every.unit === "days") rows.push(this._frow(t("dlTime"), `<span class="ag-dl-time"><span class="ag-input ag-dl-timev" aria-hidden="true">${esc(c.time)}</span><input class="ag-input" type="time" data-grp="dl-time" value="${esc(c.time)}"></span>`));
    // Nach der letzten Stufe mit Neubeginn: die Zeit bis dahin und darunter ihre Wiederholung (ohne Neubeginn steht die Wiederholung unter der Stufe, `tail`)
    const restart = c.expert && wkeys.includes(lastStage) ? `<div class="ag-dl-restart"><span class="ag-dl-loop" aria-hidden="true">${ic("arrowUp", 18)}</span><div class="ag-dl-thencol">${waitRow(lastStage, "dlWaitRestart")}${againOf(lastStage)}</div></div>` : "";
    const problem = this._expertProblem(c);
    const expert = `<div class="ag-dl-rep"><small class="ag-warntext ag-dl-problem" ${problem ? "" : "hidden"}>${this._problemInner(c)}</small></div>`;
    // Drei Abschnitte mit Titel (2.16.0, Wunsch des Nutzers 2026-12-14: "Ausfall gilt nach" stand eingerückt unter der Wiederholung einer Stufe, als gehöre es dazu):
    // wann geprüft wird, die Stufen samt Neubeginn, und die Frist für die ganze Prüfung
    const sect = (key) => `<div class="ag-dl-sect" role="heading" aria-level="4">${esc(t(key))}</div>`;
    const fields = `<div class="ag-dl-fields" ${c.enabled ? "" : "hidden"}>
      ${sect("dlSecWhen")}
      ${rows.join("")}
      ${sect("dlSecStages")}
      <div class="ag-dl-stages">${stage(1, "eyeOff")}${then(1)}${stage(2, "eye")}${then(2)}${stage(3, "bell")}</div>
      ${restart}
      ${repeat}
      ${sect("dlSecFail")}
      ${this._frow(t("dlFailAfter"), this._numUnit("fail", c.fail_after.value, c.fail_after.unit, "dlFailAfter"), failBad)}
      <div class="ag-dl-failnote">${this._failNote(c)}</div>
      ${expert}</div>`;
    const flow = `<div class="ag-dl-flowwrap" ${c.enabled ? "" : "hidden"}><div class="ag-dl-flowt">${esc(t("dlFlow"))}</div><div class="ag-dl-flow-box">${this._flowHtml()}</div></div>`;
    const on = `<div class="ag-setrow">${rowIcon("cellphoneCheck", c.enabled)}<button type="button" class="ag-toggle ${c.enabled ? "on" : ""}" data-grp="dl-enabled" role="switch" aria-checked="${c.enabled}" aria-label="${esc(t("dlSwitch"))}"></button>
      <div class="ag-settx"><b>${esc(t("dlSwitch"))}</b></div></div>`;
    return `<div class="ag-card ag-setlist ag-dl-form ${c.enabled ? "" : "off"}">${on}${fields}${flow}</div>`;
  }

  // Eine leise Stufe erneut senden (2.14.0 Stufe 1, 2.15.0 Stufe 2): Schalter unter ihrer Wartezeit, erst an erscheint der Abstand (Zahl und Einheit). Der Titel sagt, bis wann:
  // bis zur nächsten Stufe, bis zum Neubeginn oder bis zum Ausfall (`_againWin`)
  _againHtml(c, n) {
    const t = (k, v) => this._t(k, v);
    const key = AGAIN_KEY[n];
    const a = c[key];
    const on = a.enabled;
    const label = t(`dlAgain_${this._againWin(c, n)?.end || "next"}`, { n });
    return `<div class="ag-dl-stage ag-dl-again">${rowIcon("history", on)}<button type="button" class="ag-toggle ${on ? "on" : ""}" data-grp="dl-again" data-stage="${n}" role="switch" aria-checked="${on}" aria-label="${esc(label)}"></button>
      <div class="ag-dl-sttx"><b>${esc(label)}</b><small>${txt(t(`dlAgainTip${n}`))}</small></div></div>
      ${on ? this._frow(t("dlAgainEvery"), this._numUnit(key, a.every.value, a.every.unit, "dlAgainEvery"), !dlAgainOk(a.every), t("dlRangeAgain")) : ""}`;
  }

  // "So läuft es ab" (neu gefasst in 2.15.0, Wunsch des Nutzers 2026-12-14: "soll sehr klar darstellen, was genau passiert"): je Zeile, wann was hinausgeht und was eine Antwort
  // bewirkt. Gerechnet wie der Server (delivery.py `_check_member`): jede Stufe wartet ihre Zeit, höchstens bis zum Ende der Frist; eine wiederholte Stufe sendet in ihrem
  // Fenster erneut (`again_window`); mit "erneut versuchen" beginnt Runde k k Abstände nach dem Start, nur die leisen Stufen, nie nach dem Ende der Frist; ohne Antwort bis
  // zum Ende der Frist ist das Handy ausgefallen.
  _flowHtml() {
    const c = this.edit.dl;
    const t = (k, v) => this._t(k, v);
    const fail = dlSeconds(c.fail_after);
    if (!Number.isFinite(fail) || fail < 60) return `<p class="ag-t2 ag-small">${txt(t("dlFlowInvalid"))}</p>`;
    const repeating = this._repeating(c);
    const round = this._round(c, fail);
    const waits = this._stageWaits(c);
    const icons = { 1: "eyeOff", 2: "eye", 3: "bell" };
    const rows = [];
    const locale = this.host._lang || "en";
    const day = new Date(2024, 0, 1 + c.weekday).toLocaleDateString(locale, { weekday: "long" });
    const every = `${c.every.value} ${t(`dlUnit_${c.every.unit}`)}`; // "5 Minuten", "10 Stunden", "3 Tage" (nie "72 h")
    const key = dlRhythmKey(c);
    const startTitle = c.rhythm !== "interval" ? t("dlFlowStart", { rhythm: t(`dlRhythm_${c.rhythm}`), day, time: c.time })
      : c.every.value === 1 ? (key === "daily" ? t("dlFlowDaily", { time: c.time }) : t(`dlRhythm_${key}`)) : c.every.unit === "days" ? t("dlFlowEveryAt", { every, time: c.time }) : t("dlFlowEvery", { every });
    rows.push({ at: null, cls: "start", icon: "calendar", title: startTitle, note: t("dlFlowStartNote") });
    const st = [...c.stages].sort();
    let elapsed = 0;
    let untilFail = false; // die letzte Stufe wird bis zum Ausfall wiederholt: danach gibt es keine Zeile "nur noch warten"
    st.forEach((n, i) => {
      if (elapsed >= fail) {
        rows.push({ at: null, cls: "skip", icon: icons[n], title: t(`dlStage${n}`), note: t("dlFlowSkipped") });
        return;
      }
      rows.push({ at: elapsed, cls: `s${n}`, icon: icons[n], title: t(`dlFlowStep${n}`), note: t(i ? "dlFlowIfNot" : "dlFlowIfAnswered") });
      let span = Math.min(waits[n], fail - elapsed);
      const a = dlAgainOn(c, n) && dlAgainOk(c[AGAIN_KEY[n]].every) ? dlSeconds(c[AGAIN_KEY[n]].every) : 0;
      const win = a ? this._againWin(c, n) : null;
      if (win) {
        const sec = Math.min(win.sec, fail - elapsed);
        if (win.end === "fail") { span = sec; untilFail = true; }
        if (a < sec) rows.push({ at: null, cls: "again1", icon: "history", title: t(`dlFlowAgainTo_${win.end}`, { every: this._days(a), count: Math.ceil(sec / a) - 1 }), note: t(`dlFlowAgainNote${n}`) });
      }
      elapsed += span;
    });
    const quiet = st.filter((n) => n < 3);
    if (quiet.length && repeating && round < fail) {
      // Runde k beginnt k Abstände nach dem Start; es zählt nur, was vor dem Ende der Frist beginnt
      const count = Math.min(this._count(c), Math.ceil(fail / round) - 1);
      rows.push({ at: round, cls: "again", icon: "history", title: t("dlFlowRounds", { every: this._days(round), count, steps: quiet.map((n) => t(`dlStageShort${n}`)).join(" + ") }), note: st.includes(3) ? t("dlFlowRoundsNote") : "" });
    } else if (!untilFail && elapsed < fail) {
      rows.push({ at: elapsed, cls: "again idle", icon: "history", title: t("dlFlowIdle"), note: "" });
    }
    rows.push({ at: fail, cls: "fail", icon: "alert", title: t("dlFlowEnd"), note: t("dlFlowEndNote") });
    const line = (r) => `<li class="ag-dl-fl ${r.cls}"><span class="ag-dl-flt">${r.at === null ? "" : r.at === 0 ? esc(t("dlFlowNow")) : esc(this._dur(r.at))}</span><span class="ag-dl-fld">${r.icon ? ic(r.icon, 14) : ""}</span>
      <span class="ag-dl-flx"><b>${esc(r.title)}</b>${r.note ? `<small>${txt(r.note)}</small>` : ""}</span></li>`;
    return `<ol class="ag-dl-fl-list">${rows.map(line).join("")}</ol>`;
  }

  // Dauer in der Zeitleiste und an den Pfeilen (1.189.0, Frist bis 365 Tage): höchstens zwei Einheiten, ab einem Tag in Tagen und Stunden ("4 T 18 h" statt
  // "114 h 17 min 9 s", das in der Zeitleiste über die Symbole ragte); unter einer Stunde genau wie jede Dauer
  _dur(seconds) {
    const n = Math.max(0, Math.round(Number(seconds) || 0));
    if (n < 3600) return fmtDur(n);
    if (n < 86400) {
      const m = Math.round(n / 60);
      const h = Math.floor(m / 60);
      return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
    }
    const hours = Math.round(n / 3600);
    const d = Math.floor(hours / 24);
    return this._t("dlDurDays", { d }) + (hours % 24 ? ` ${hours % 24} h` : "");
  }

  // Ganze Tage in Tagen ("28 Tage", nicht "672 h"), sonst wie jede Dauer im Formular
  _days(sec) {
    const days = sec % 86400 === 0 ? sec / 86400 : 0;
    return days === 1 ? this._t("dlGapDay") : days ? this._t("dlGapDays", { n: days }) : this._dur(sec);
  }

  // Länge einer Runde wie der Server (`round_seconds`): Frist / (Anzahl + 1), nie unter 30 Sekunden; ohne Wiederholung die ganze Frist
  _round(c, fail) {
    if (c.expert && c.repeat.enabled && dlCountFine(c)) return this._cycle(c);
    return c.repeat.enabled && dlCountFine(c) ? Math.max(30, fail / (this._count(c) + 1)) : fail;
  }

  // Wartezeit je Stufe in Sekunden (Anteile einer Runde, `stage_waits`); null bei ungültiger Frist
  _stageWaits(c) {
    const fail = dlSeconds(c.fail_after);
    if (!Number.isFinite(fail) || fail < 60) return null;
    // Wie der Server (delivery_schedule.wait_after_seconds, _auto_round): eine eigene Wartezeit gilt nur für eine Stufe, deren Feld zu sehen ist und
    // gesendet wird (_waitKeys); sonst der automatische Anteil einer Runde mit der Anzahl der Wiederholungen, die gilt (im Expertenmodus die eigene).
    // Bis 2.17.4 nahm die Zeitleiste auch die unsichtbare Wartezeit der letzten Stufe (Review 2026-12-14, PMISC-3).
    const round = c.repeat.enabled && dlCountFine(c) ? Math.max(30, fail / (this._count(c) + 1)) : fail;
    const keys = c.expert ? this._waitKeys(c) : [];
    const own = (n) => (keys.includes(n) && dlWaitOk(c.wait_after[n]) ? dlSeconds(c.wait_after[n]) : null);
    return { 1: own(1) ?? round * 0.25, 2: own(2) ?? round * 0.25, 3: own(3) ?? round * 0.5 };
  }

  // Unter "Ausfall gilt nach" (1.189.0, Bildschirmfoto des Nutzers 2026-12-09: das Feld war nur rot, ohne Grund): rot der erlaubte Bereich bei einer ungültigen Frist,
  // orange, wenn die Frist länger ist als der Abstand der Prüfungen (Speichern bleibt möglich: es ist eine Entscheidung, kein Fehler)
  _failNote(c) {
    if (!c.enabled) return "";
    if (!dlFailOk(c.fail_after)) return `<small class="ag-dl-failbad">${ic("alert", 14)}<span>${esc(this._t("dlFailRange"))}</span></small>`;
    const gap = dlGap(c);
    if (Number.isFinite(gap) && dlSeconds(c.fail_after) > gap) {
      // 2.15.0 (Wunsch des Nutzers 2026-12-14): ein Satz, was die längere Frist bewirkt; was in der Zeit hinausgeht, zeigt die Zeitleiste darunter
      const text = this._t("dlFailGap", { gap: this._days(gap), fail: this._days(dlSeconds(c.fail_after)) });
      return `<small class="ag-warntext ag-dl-failgap">${ic("alert", 14)}<span>${esc(text)}</span></small>`;
    }
    return "";
  }

  // Der Bereichshinweis unter einem Feld folgt beim Tippen (ohne das Formular neu zu zeichnen: das Feld behält den Fokus)
  _rangeNote(el, okay) {
    const note = el.closest(".ag-dl-frow")?.nextElementSibling;
    if (note?.classList.contains("ag-dl-range")) note.hidden = okay;
  }

  _redrawFlow() {
    const box = this._formDlg()?.querySelector(".ag-dl-flow-box");
    if (box && this.edit) box.innerHTML = this._flowHtml();
    const note = this._formDlg()?.querySelector(".ag-dl-failnote");
    if (note && this.edit) note.innerHTML = this._failNote(this.edit.dl);
    // Die Wartezeit an den Pfeilen zwischen den Stufen folgt beim Tippen (Frist und Anzahl ändern nur die Zeitleiste, nicht das ganze Formular)
    const c = this.edit?.dl;
    if (!c) return;
    const waits = this._stageWaits(c);
    const problem = this._expertProblem(c);
    const pe = this._formDlg().querySelector(".ag-dl-problem");
    if (pe) {
      pe.hidden = !problem;
      pe.innerHTML = this._problemInner(c);
    }
    if (c.expert) return;
    this._formDlg().querySelectorAll(".ag-dl-then small").forEach((el, i) => {
      el.textContent = waits && c.stages.includes(i + 1) ? this._t("dlThenIn", { time: this._dur(waits[i + 1]) }) : this._t("dlThen");
    });
  }

  _redrawDl() {
    const box = this._formDlg().querySelector(".ag-dl-box");
    if (box) box.innerHTML = this._dlHtml();
    const save = this._formDlg().querySelector('[data-grp="save"]');
    if (save) save.disabled = !this._canSave();
    const foot = this._formDlg().querySelector(".ag-dl-expfoot");
    if (foot) foot.outerHTML = this._expertFoot();
  }

  // `haService`: eine Gruppe von Home Assistant (nur die Prüfung lässt sich einstellen, Name und Mitglieder bleiben dort)
  openForm(id = "", haService = "") {
    const ha = haService ? this.data.ha.find((x) => x.service === haService) : null;
    const g = id ? this.data.own.find((x) => x.id === id) : ha || null;
    if ((id || haService) && !g) return;
    const dl = dlClone(g?.delivery?.config);
    this.edit = { id, ha: Boolean(ha), name: g?.name || "", members: [...(g?.members || [])], current: new Set(g?.members || []), service: g?.service || "", error: "", dl, dlStart: dlClone(dl) };
    const t = (k, v) => this._t(k, v);
    const dlChapter = `<div class="ag-dl-box">${this._dlHtml()}</div>`;
    if (ha) {
      const dlg = this._formDlg();
      dlg.classList.add("ag-wide"); // Formular so breit wie die Fenster dahinter (Liste, Verlauf), Wunsch des Nutzers 2026-11-30; die Rückfrage zum Entfernen bleibt schmal
      dlg.innerHTML = `<div class="ag-dlg-body ag-codeform">${iconTitle("peopleGroup", TINT, t("groupEdit"))}
        <div class="ag-t2 ag-small">${txt(g.name)} · ${esc(t("groupHaTip"))}</div>
        ${chapter(t("dlTitle"), dlChapter)}${this._aboutHtml()}
        <div class="ag-dlg-err" aria-live="polite"></div>
        <div class="ag-dlg-btns">${this._expertFoot()}<button type="button" class="ag-btn" data-grp="form-close">${ic("close", 18)}${esc(t("cancel"))}</button><button class="ag-btn primary" data-grp="save" ${this._canSave() ? "" : "disabled"}>${ic("floppy", 18)}${esc(t("save"))}</button></div></div>`;
      dlg.showModal();
      return;
    }
    const name = g
      ? `<input class="ag-input" data-grp="name" data-key="name" value="${esc(g.name)}" disabled aria-label="${esc(t("groupName"))}"><small class="ag-chap-h ag-grp-lock">${txt(t("groupNameLocked", { service: g.service }))}</small>`
      : `<input class="ag-input" data-grp="name" data-key="name" maxlength="${this.data.name_max}" autocomplete="off" aria-label="${esc(t("groupName"))}"><div class="ag-grp-pre" aria-live="polite"></div>`;
    const dlg = this._formDlg();
    dlg.classList.add("ag-wide"); // Formular so breit wie die Fenster dahinter (Liste, Verlauf), Wunsch des Nutzers 2026-11-30; die Rückfrage zum Entfernen bleibt schmal
      dlg.innerHTML = `<div class="ag-dlg-body ag-codeform">${iconTitle("peopleGroup", TINT, t(g ? "groupEdit" : "groupAdd"))}
      ${chapter(t("groupName"), name)}
      ${chapter(t("groupMembers"), `<div class="ag-grp-members">${this._membersHtml()}</div>`, t("groupMembersHint"))}
      ${chapter(t("dlTitle"), dlChapter)}${this._aboutHtml()}
      <div class="ag-dlg-err" aria-live="polite"></div>
      <div class="ag-dlg-btns">${this._expertFoot()}<button type="button" class="ag-btn" data-grp="form-close">${ic("close", 18)}${esc(t("cancel"))}</button><button class="ag-btn primary" data-grp="save" ${this._canSave() ? "" : "disabled"}>${ic("floppy", 18)}${esc(t("save"))}</button></div></div>`;
    dlg.showModal();
    this.host.systemUi._focusName(dlg, "name");
  }

  _formError(text) {
    const box = this._formDlg().querySelector(".ag-dlg-err");
    if (box) box.textContent = text;
  }

  _redrawMembers() {
    const box = this._formDlg().querySelector(".ag-grp-members");
    if (box) box.innerHTML = this._membersHtml();
  }

  // Vorschau des Dienstnamens beim Tippen (der Server rechnet, wie er den Namen zum Dienst macht und ob es ihn schon gibt)
  _preview(value) {
    const e = this.edit;
    const dlg = this._formDlg();
    e.name = value;
    e.service = "";
    e.error = "";
    const seq = (this._seq += 1);
    clearTimeout(this._timer);
    const draw = () => {
      const pre = dlg.querySelector(".ag-grp-pre");
      if (pre) pre.innerHTML = this._previewHtml();
      const save = dlg.querySelector('[data-grp="save"]');
      if (save) save.disabled = !this._canSave();
    };
    this._formError("");
    draw();
    if (!value.trim()) return;
    this._timer = setTimeout(async () => {
      let res = null;
      try {
        res = await this.host._hass.callWS({ type: "alarmageddon/preview_group", name: value });
      } catch {
        res = null;
      }
      if (seq !== this._seq || !dlg.open || !this.edit) return;
      e.service = res?.service || "";
      e.error = res?.error || (res ? "" : "name_required");
      draw();
    }, 200);
  }

  async _sendOnce(key, button, work) {
    if (this._sending.has(key)) return;
    this._sending.add(key);
    if (button) button.disabled = true;
    try {
      await work();
    } finally {
      this._sending.delete(key);
      if (button?.isConnected) button.disabled = false;
    }
  }

  _errText(err) {
    if (DL_ERRORS.includes(err?.code)) return this._t(`dlErr_${err.code}`);
    return SERVER_ERRORS.includes(err?.code) ? this._t(`groupErr_${err.code}`) : this._t("errGeneric", { message: errText(err) });
  }

  // Testknopf einer Gruppe: startet die Prüfung (alle Geräte, im Hintergrund) oder bricht die laufende ab. Der Stand folgt, solange etwas läuft.
  async _dlTest(el) {
    const service = el.dataset.service;
    const g = [...this.data.own, ...this.data.ha].find((x) => x.service === service);
    const running = Boolean(g?.delivery?.running);
    await this._sendOnce(`dl:${service}`, el, async () => {
      try {
        const member = el.dataset.member || "";
        await this.host._hass.callWS(running ? { type: "alarmageddon/stop_delivery", service } : { type: "alarmageddon/test_delivery", service, ...(member ? { member } : {}) });
      } catch (err) {
        this.host._toast?.(this._errText(err));
      }
      await this._changed();
      this._followRun();
    });
  }

  // Automatische Prüfung (Zeitplan, Meldung des Nutzers 2026-11-30: der Kopf des Verlaufs aktualisierte sich nicht): jeder Abruf der Daten (alle 30 Sekunden) zieht auch den offenen Verlauf nach,
  // wenn sich Lauf oder letzte Prüfung geändert haben (Zustand, Knopf Test/Stopp, Grafik und Liste); läuft eine Prüfung, wird der Stand alle 3 Sekunden geholt (`_followRun`)
  syncRun() {
    const open = Boolean(this.view.dlg?.open && this.view.service);
    const g = open ? this.view.group() : null;
    const sig = g ? `${g.delivery?.running ? 1 : 0}|${g.delivery?.last_run || ""}` : null;
    const prev = this._viewSig;
    this._viewSig = sig;
    if (g && prev !== undefined && prev !== null && prev !== sig) this.view.refresh();
    else if (g && prev == null) this.view.render();
    this._followRun();
  }

  // Solange eine Prüfung läuft, den Stand alle 3 Sekunden holen (Fenster der Liste oder des Verlaufs offen), danach einmal zum Schluss
  _followRun() {
    clearTimeout(this._follow);
    const running = [...this.data.own, ...this.data.ha].some((g) => g.delivery?.running);
    const open = this._dlg()?.open || this.view.dlg?.open;
    if (!running || !open) return;
    this._follow = setTimeout(async () => {
      await this.host._fetch(); // zieht Liste und Verlauf über `refresh` und `syncRun` nach
      this._followRun();
    }, 3000);
  }

  // Was der Server bekommt: im Expertenmodus nur gültige Zeiten der angezeigten Stufen; ausserhalb davon gelten sie nicht und gehen nie mit
  _dlPayload() {
    const c = this.edit.dl;
    const keys = c.expert ? this._waitKeys(c) : [];
    // Stufe 1 und 2 erneut (2.14.0, 2.15.0): ein ungültiger Abstand geht nie mit (bei eingeschaltetem Schalter sperrt er "Speichern"), dann der Standard
    const again = (a) => ({ enabled: a.enabled, every: dlAgainOk(a.every) ? { value: a.every.value, unit: a.every.unit } : { ...DL_DEFAULT.again.every } });
    return { ...c, again: again(c.again), again2: again(c.again2), wait_after: Object.fromEntries(keys.filter((n) => dlWaitOk(c.wait_after[n])).map((n) => [String(n), { value: c.wait_after[n].value, unit: c.wait_after[n].unit }])) };
  }

  async save() {
    const e = this.edit;
    if (!e || !this._canSave()) return;
    const dlg = this._formDlg();
    await this._sendOnce("save", dlg.querySelector('[data-grp="save"]'), async () => {
      try {
        let service = e.service;
        if (!e.ha) {
          const msg = e.id
            ? { type: "alarmageddon/update_group", group_id: e.id, members: e.members }
            : { type: "alarmageddon/add_group", name: e.name.trim(), members: e.members };
          const res = await this.host._hass.callWS(msg);
          service = res?.service || service;
        }
        // Die Prüfung: nur senden, was sich geändert hat (oder bei einer neuen Gruppe eingeschaltet ist)
        if (service && (this._dlChanged() || (!e.id && !e.ha && e.dl.enabled))) await this.host._hass.callWS({ type: "alarmageddon/save_delivery", service, config: this._dlPayload() });
      } catch (err) {
        this._formError(this._errText(err));
        return;
      }
      dlg.close();
      this.edit = null;
      await this._changed();
    });
  }

  // ----- Entfernen -----

  // Steht der Dienst der Gruppe noch bei den Empfängern (Alarme, Wartung, einzelne Meldungen), sagt die Rückfrage es dazu
  _isRecipient(service) {
    try {
      return JSON.stringify(this.host._data?.notify || {}).includes(`"${service}"`);
    } catch {
      return false;
    }
  }

  // Rückfrage wie überall (1.157.0, host._confirm); der Hinweis "noch als Empfänger gewählt" steht darunter
  async openRemove(id) {
    const g = this.data.own.find((x) => x.id === id);
    if (!g) return;
    const note = this._isRecipient(g.service) ? this._t("groupRemoveUsed") : "";
    if (await this.host._confirm(this._t("groupRemoveTitle"), this._t("groupRemoveText", { name: g.name, service: g.service }), this._t("deleteOk"), true, "trash", note)) await this.remove(id);
  }

  async remove(id) {
    if (this._removing) return;
    this._removing = true;
    try {
      await this.host._hass.callWS({ type: "alarmageddon/remove_group", group_id: id });
      await this._changed();
    } catch (err) {
      this.host._toast(this._errText(err));
    } finally {
      this._removing = false;
    }
  }

  // ----- Ereignisse -----

  onClick(el) {
    const act = el.dataset.grp;
    if (act === "search") return true; // ein Klick ins Suchfeld löst nichts aus
    if (act === "search-clear") {
      const input = el.closest(".list-search").querySelector("input");
      input.value = "";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.focus();
      return true;
    }
    if (act === "unused") {
      if (!el.disabled) {
        this.showUnused = !this.showUnused;
        this.refresh(true);
      }
    } else if (act === "dl-test") this._dlTest(el);
    else if (act === "dl-open") this.view.open(el.dataset.service);
    else if (act === "dl-enabled") {
      this.edit.dl.enabled = !this.edit.dl.enabled;
      this._redrawDl();
    } else if (act === "dl-repeat") {
      this.edit.dl.repeat = { ...this.edit.dl.repeat, enabled: !this.edit.dl.repeat.enabled };
      if (this.edit.dl.expert) this._fillWaits();
      this._redrawDl();
    } else if (act === "dl-again") {
      const k = AGAIN_KEY[el.dataset.stage] || "again";
      this.edit.dl[k] = { ...this.edit.dl[k], enabled: !this.edit.dl[k].enabled };
      this._redrawDl();
    } else if (act === "dl-fix") {
      const fix = this._expertFix(this.edit.dl);
      if (fix?.kind === "count") this.edit.dl.repeat = { ...this.edit.dl.repeat, count: fix.count };
      else if (fix?.kind === "wait") this.edit.dl.wait_after[fix.key] = dlSplit(fix.seconds);
      this._redrawDl();
    } else if (act === "dl-expert") {
      this.edit.dl.expert = !this.edit.dl.expert;
      // Beim Einschalten gilt zuerst, was die Automatik tat: 20 Wiederholungen und deren Wartezeiten; erst danach ändert der Nutzer etwas
      if (this.edit.dl.expert) {
        this.edit.dl.repeat = { ...this.edit.dl.repeat, count: DL_AUTO_COUNT };
        this._fillWaits();
      }
      this._redrawDl();
    } else if (act === "dl-stage") {
      const n = Number(el.dataset.stage);
      const on = this.edit.dl.stages.includes(n);
      if (!(on && this.edit.dl.stages.length === 1)) this.edit.dl.stages = (on ? this.edit.dl.stages.filter((x) => x !== n) : [...this.edit.dl.stages, n]).sort();
      if (this.edit.dl.expert) this._fillWaits();
      this._redrawDl();
    } else if (act === "open") this.open();
    else if (act === "add") this.openForm();
    else if (act === "edit") this.openForm(el.dataset.id, el.dataset.service || "");
    else if (act === "del") this.openRemove(el.dataset.id);
    else if (act === "list-close") this._dlg().close();
    else if (act === "form-close") {
      this.edit = null;
      this._formDlg().close();
    } else if (act === "save") this.save();
    else if (act === "filter") {
      this.filter = el.dataset.filter;
      this.refresh();
    } else if (act === "sort") {
      this.sort = { key: el.dataset.key, dir: this.sort.key === el.dataset.key && this.sort.dir === "asc" ? "desc" : "asc" };
      this.refresh();
    } else if (act === "member-del") {
      this.edit.members = this.edit.members.filter((m) => m !== el.dataset.member);
      this._redrawMembers();
    } else return false;
    return true;
  }

  onInput(el) {
    if (el.dataset.grp === "dl-num" && this.edit) {
      this._setNum(el);
      return true;
    }
    if (el.dataset.grp === "dl-count" && this.edit) {
      const raw = el.value.trim();
      this.edit.dl.repeat = { ...this.edit.dl.repeat, count: /^\d+$/.test(raw) ? Number(raw) : NaN };
      el.closest(".ag-dl-fc")?.classList.toggle("bad", !dlCountFine(this.edit.dl));
      this._rangeNote(el, dlCountFine(this.edit.dl));
      const save = this._formDlg().querySelector('[data-grp="save"]');
      if (save) save.disabled = !this._canSave();
      this._redrawFlow();
      return true;
    }
    if (el.dataset.grp === "dl-time" && this.edit) {
      if (/^([01]\d|2[0-3]):[0-5]\d$/.test(el.value)) this.edit.dl.time = el.value;
      const shown = el.closest(".ag-dl-time")?.querySelector(".ag-dl-timev");
      if (shown) shown.textContent = el.value;
      this._redrawFlow();
      return true;
    }
    if (el.dataset.grp === "search") {
      this.q = el.value;
      el.closest(".list-search")?.querySelector(".ag-clear")?.toggleAttribute("hidden", !el.value); // der X-Knopf erscheint mit der Eingabe (Grundregel)
      this.refresh();
      return true;
    }
    if (el.dataset.grp === "name" && this.edit && !this.edit.id) {
      this._preview(el.value);
      return true;
    }
    return false;
  }

  // Zahl und Einheit von Frist und Abstand: eine ungültige Zahl färbt das Feld rot und sperrt "Speichern" (der Server prüft dieselben Grenzen)
  _setNum(el) {
    const e = this.edit;
    const which = el.dataset.which;
    const raw = el.value.trim();
    const wait = /^w[123]$/.test(which) ? which.slice(1) : "";
    const ag = which === "again" || which === "again2";
    const unit = wait ? e.dl.wait_after[wait]?.unit || "minutes" : which === "fail" ? e.dl.fail_after.unit : ag ? e.dl[which].every.unit : e.dl.every.unit;
    const value = raw === "" ? null : /^\d+$/.test(raw) ? Number(raw) : NaN;
    const num = Number.isNaN(value) || value === null ? NaN : value;
    if (wait) e.dl.wait_after[wait] = { value: num, unit };
    else if (which === "fail") e.dl.fail_after = { value: num, unit };
    else if (ag) e.dl[which] = { ...e.dl[which], every: { value: num, unit } };
    else e.dl.every = { value: num, unit };
    const okay = wait ? dlWaitOk(e.dl.wait_after[wait]) : which === "fail" ? dlFailOk(e.dl.fail_after) : ag ? dlAgainOk(e.dl[which].every) : dlEveryOk(e.dl.every);
    el.closest(".ag-dl-fc")?.classList.toggle("bad", !okay);
    this._rangeNote(el, okay);
    const save = this._formDlg().querySelector('[data-grp="save"]');
    if (save) save.disabled = !this._canSave();
    this._redrawFlow();
  }

  onChange(el) {
    if (this.edit && ["dl-rhythm", "dl-weekday", "dl-unit"].includes(el.dataset.grp)) {
      const e = this.edit;
      if (el.dataset.grp === "dl-rhythm") {
        if (DL_UNIT_OF[el.value]) {
          // Abstand: die Zahl bleibt, wenn man zwischen minütlich, stündlich und täglich wechselt (sonst 1)
          const keep = e.dl.rhythm === "interval" && Number.isFinite(e.dl.every.value) ? e.dl.every.value : 1;
          e.dl.rhythm = "interval";
          e.dl.every = { value: keep, unit: DL_UNIT_OF[el.value] };
        } else e.dl.rhythm = el.value;
      } else if (el.dataset.grp === "dl-weekday") e.dl.weekday = Number(el.value);
      else if (/^w[123]$/.test(el.dataset.which || "")) e.dl.wait_after[el.dataset.which.slice(1)] = { ...e.dl.wait_after[el.dataset.which.slice(1)], unit: el.value };
      else if (el.dataset.which === "again" || el.dataset.which === "again2") e.dl[el.dataset.which] = { ...e.dl[el.dataset.which], every: { ...e.dl[el.dataset.which].every, unit: el.value } };
      else e.dl.fail_after = { ...e.dl.fail_after, unit: el.value };
      this._redrawDl();
      return true;
    }
    if (el.dataset.grp !== "member-add") return false;
    if (el.value && this.edit) {
      this._addMember(el.value);
      this._formError("");
    }
    this._redrawMembers();
    return true;
  }

  // Eine Gruppe von Home Assistant wird nicht als Mitglied angelegt, sondern in ihre Dienste aufgelöst (Entscheid des Nutzers 2026-11-29, "Ok b"): die
  // Mitglieder stehen einzeln da (Stand von jetzt), jedes lässt sich einzeln prüfen und entfernen. Verschachtelte Gruppen werden mit einer Menge
  // schon besuchter Dienste aufgelöst, eine Schleife endet. Nur was es als Dienst gibt und keine Gruppe von Alarmageddon ist, wird übernommen.
  _addMember(service) {
    const e = this.edit;
    const ha = new Map(this.data.ha.map((g) => [g.service, g]));
    if (!ha.has(service)) {
      if (!e.members.includes(service)) e.members.push(service);
      e.note = null;
      return;
    }
    const usable = new Set(this._services());
    const seen = new Set([service]);
    const found = [];
    const walk = (svc) => {
      for (const m of ha.get(svc).members) {
        if (seen.has(m)) continue;
        seen.add(m);
        if (ha.has(m)) walk(m);
        else if (usable.has(m)) found.push(m);
      }
    };
    walk(service);
    const fresh = found.filter((m) => !e.members.includes(m));
    const room = Math.max(0, this.data.max_members - e.members.length);
    const added = fresh.slice(0, room);
    e.members.push(...added);
    e.note = { name: short(service), added: added.length, present: found.length - fresh.length, cut: fresh.length - added.length, max: this.data.max_members };
  }

  _noteHtml() {
    const n = this.edit?.note;
    if (!n) return "";
    const t = (k, v) => this._t(k, v);
    const text = n.added ? t("groupExpanded", { name: n.name, count: n.added }) : t("groupExpandedNone", { name: n.name });
    const more = (n.present ? ` ${t("groupExpandedPresent", { count: n.present })}` : "") + (n.cut ? ` ${t("groupExpandedCut", { count: n.cut, max: n.max })}` : "");
    return `<small class="ag-warntext ag-grp-note">${ic("alert", 14)} ${esc(text + more)}</small>`;
  }
}
