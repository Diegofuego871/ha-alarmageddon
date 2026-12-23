// Konfiguration › Anlage › Routinen (1.44.0, ersetzen den Zeitplan): eine Routine schaltet die Anlage zu einer Zeit (Auslöser "Zeitplan") oder
// wenn Geräte von Home Assistant etwas tun (Auslöser "Gerät": Bedingungsbaum mit Und/Oder und einer Ebene Gruppen wie bei Magic Push im
// Device Panel). Je Routine wählt man die Zustände der Anlage, in denen sie gelten darf.
// Die Liste ist Teil des Entwurfs der Seite "Anlage" (Speichern unten); der Editor ist ein Fenster, das den Entwurf erst mit "Speichern" ändert.
// Dieselben Regeln wie routines.check_routines und schemas.py: der Server prüft alles noch einmal.

const V = new URL(import.meta.url).search;
const { ic, esc, txt, fmtDur, MODE_KEY, MODE_ICON, chapter, iconTitle, matchQuery, searchField, stickHead, nameKey } = await import(`./common.js${V}`);
const { loaderHtml, loaderStart } = await import(`./loader.js${V}`);

const ALL_MODES = ["home", "away", "night"];
// Tönung der Zeile im Kapitel Routinen, auch im Titel der Fenster (1.66.2)
const RT_TINT = "ag-tint ag-tint-routines on";
const CLOCK_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_ROUTINES = 20;
const MAX_TIMES = 8;
const MAX_LEAVES = 10;
const MAX_GROUPS = 3;
const HOLD_MAX = 3600;
const NAME_MAX = 45;

// Zustände der Anlage, in denen eine Routine gelten kann (Reihenfolge wie im Ablauf)
const STATES = [
  ["arming", "rtStArming", "rtStArmingHint", "timer"],
  ["armed", "rtStArmed", "rtStArmedHint", "shield"],
  ["pending", "rtStPending", "rtStPendingHint", "alert"],
  ["triggered", "rtStTriggered", "rtStTriggeredHint", "alert"],
  ["disarmed", "rtStDisarmed", "rtStDisarmedHint", "shieldOff"],
];
const ALARM_STATES = ["pending", "triggered"];
// Jeder Zustand ausser "Anlage deaktiviert" braucht zuerst die Bestätigung unter "Sicherheit" (Entscheid des Nutzers, 2026-11-16; der Server prüft dasselbe)
const needsConfirm = (states) => (states || []).some((s) => s !== "disarmed");
const DEVICE_ICON = { lock: "lockClosed", binary_sensor: "sensor", switch: "toggle", input_boolean: "toggle", light: "bulb", cover: "blinds", person: "person", device_tracker: "person", event: "flash" };
// Filter der Geräteauswahl: Art des Geräts
const FILTERS = [
  ["all", "rtFilterAll", null],
  ["lock", "rtFilterLock", ["lock"]],
  ["sensor", "rtFilterSensor", ["binary_sensor"]],
  ["switch", "rtFilterSwitch", ["switch", "input_boolean", "light"]],
  ["cover", "rtFilterCover", ["cover"]],
  ["button", "rtFilterButton", ["event"]],
  ["person", "rtFilterPerson", ["person", "device_tracker"]],
];
const OPENING_CLASSES = ["door", "window", "opening", "garage_door"];
const MOTION_CLASSES = ["motion", "occupancy", "presence"];

const clone = (x) => JSON.parse(JSON.stringify(x));
const newId = () => Math.random().toString(36).slice(2, 10);

// Der Server ergänzt Vorgaben (enabled, unsafe, armed_modes, hold, Tage) und ordnet die Schlüssel anders. Für den Vergleich "geändert oder nicht"
// (orange Punkt) werden beide Seiten in dieselbe Form gebracht, sonst blieb der Punkt nach dem Speichern stehen.
const normLeaf = (l) => (l.kind === "time" ? { ...l, days: [...(l.days || [])] } : { ...l });
export const normRoutines = (list) => (list || []).map((r) => {
  const trigger = clone(r.trigger);
  if (trigger.type === "device") {
    trigger.hold = Number(trigger.hold) || 0;
    trigger.tree.items = trigger.tree.items.map((i) => (i.items ? { ...i, items: i.items.map(normLeaf) } : normLeaf(i)));
  }
  return { id: r.id, name: r.name, enabled: r.enabled !== false, action: r.action, states: [...(r.states || [])], unsafe: Boolean(r.unsafe), armed_modes: [...(r.armed_modes || [])], trigger };
});
export const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((key) => [key, x[key]])) : x));

export class RoutinesUi {
  constructor(ui) {
    this.ui = ui;
    this.form = null; // Routine im Editor (Kopie), null = Fenster zu
    this.snap = "";
    this.index = -1; // Platz in der Liste; -1 = neue Routine
    this.pick = null; // Geräteauswahl: { path, q, filter, area }
    this.q = ""; // Suche im Fenster "Routinen": alles, was die Zeile zeigt, dazu die Entitäts-IDs der Geräte
    this.sort = { key: "name", dir: "asc" }; // Spalte der Tabelle im Fenster "Routinen" (1.160.0)
    this.viewing = null; // Vorschau einer Routine im Fenster "Routinen" (1.62.0): ihre Stelle im Entwurf, null = die Liste
    this.ents = null; // Geräte vom Server { list, byId }, null = noch nicht geladen
    this.loading = false;
  }

  get host() {
    return this.ui.host;
  }

  _t(key, vars) {
    return this.host._t(key, vars);
  }

  get draft() {
    return this.ui.ensureDraft();
  }

  get dlg() {
    return this.host._root.getElementById("ag-step");
  }

  // ----- Geräte vom Server -----

  async load() {
    if (this.loading) return;
    this.loading = true;
    try {
      const res = await this.host._hass.callWS({ type: "alarmageddon/routine_entities" });
      const list = res?.entities || [];
      this.ents = { list, byId: Object.fromEntries(list.map((e) => [e.entity_id, e])) };
    } catch {
      // Ein früherer guter Stand bleibt; ohne ihn gilt die Liste als gescheitert (jedes Öffnen fragt wieder)
      this.ents = this.ents && !this.ents.failed ? this.ents : { list: [], byId: {}, failed: true };
    } finally {
      this.loading = false;
    }
    if (this.form) this.renderDlg();
    else this.ui.render();
  }

  // Name eines Geräts: vom Server, sonst der Name in Home Assistant; nie die Entitäts-ID als Anzeige ausser als letzter Ausweg
  deviceName(id) {
    return this.ents?.byId[id]?.name || this.host._hass?.states?.[id]?.attributes?.friendly_name || id;
  }

  // ----- Texte -----

  stateText(id, state) {
    const e = this.ents?.byId[id];
    const domain = id.split(".")[0];
    const dc = e?.device_class || this.host._hass?.states?.[id]?.attributes?.device_class || "";
    let kind = "";
    if (domain === "binary_sensor") kind = OPENING_CLASSES.includes(dc) ? "opening" : MOTION_CLASSES.includes(dc) ? "motion" : "";
    const key = domain === "event" ? `rtEv_${state}` : kind ? `rtSt_${state}_${kind}` : `rtSt_${state}`;
    const text = this._t(key);
    return text === key ? state : text;
  }

  daysText(days) {
    const names = this._t("schDays").split(",");
    const d = [...(days || [])].sort((a, b) => a - b);
    if (d.length === 7 || !d.length) return this._t("rtEveryDay");
    if (d.join() === "0,1,2,3,4") return `${names[0]}–${names[4]}`;
    if (d.join() === "5,6") return `${names[5]}, ${names[6]}`;
    return d.map((x) => names[x]).join(", ");
  }

  leafText(leaf) {
    if (leaf.kind === "time") {
      const days = leaf.days?.length && leaf.days.length < 7 ? ` (${this.daysText(leaf.days)})` : "";
      return this._t("rtLeafTime", { from: leaf.from, to: leaf.to }) + days;
    }
    if (leaf.kind === "event") return this._t("rtLeafEvent", { device: this.deviceName(leaf.entity_id), event: this.stateText(leaf.entity_id, leaf.event_type) });
    return this._t("rtLeafState", { device: this.deviceName(leaf.entity_id), state: this.stateText(leaf.entity_id, leaf.state) });
  }

  treeText(tree) {
    const join = ` ${this._t(tree.op === "or" ? "rtOr" : "rtAnd")} `;
    return tree.items
      .map((item) => (item.items ? `(${item.items.map((l) => this.leafText(l)).join(` ${this._t(item.op === "or" ? "rtOr" : "rtAnd")} `)})` : this.leafText(item)))
      .join(join);
  }

  whenText(r) {
    if (r.trigger.type === "schedule") return r.trigger.times.map((t) => this._t("rtAtTime", { days: this.daysText(t.days), time: t.time })).join(", ");
    const hold = r.trigger.hold ? ` · ${this._t("rtHoldShort", { seconds: fmtDur(r.trigger.hold) })}` : "";
    return `${this._t("rtWhen")} ${this.treeText(r.trigger.tree)}${hold}`;
  }

  thenText(r) {
    return r.action === "off" ? this._t("rtThenOff") : this._t("rtThenArm", { mode: this._t(MODE_KEY[r.action]) });
  }

  stateName(key) {
    return this._t(STATES.find((s) => s[0] === key)?.[1] || "rtStDisarmed");
  }

  // ----- Liste (Kapitel auf der Seite "Anlage") -----

  // Seite "Anlage": nur eine Zeile mit der Zahl der Routinen und dem Knopf zum Popup (seit 1.55.0); die Liste steht im Popup
  html(modes) {
    const d = this.draft;
    this._modes = modes;
    if (this.ents === null && !this.loading && d.routines.some((r) => r.trigger.type === "device")) this.load();
    const active = d.routines.filter((r) => r.enabled !== false).length;
    const summary = d.routines.length ? this._t(d.routines.length === 1 ? "rtSummaryOne" : "rtSummary", { count: d.routines.length, active }) : this._t("rtNone");
    // Routine direkt von der Seite anlegen (1.58.0, Wunsch des Nutzers): nicht blau, der blaue Knopf der Seite bleibt "Speichern". Eine Routine
    // gehört zum Entwurf der Seite: solange sie nicht gespeichert ist, steht ein dezenter orange Hinweis in der Zeile.
    const full = d.routines.length >= MAX_ROUTINES;
    const pending = this.unsaved().any ? `<small class="ag-unsaved">${txt(this._t("unsavedChanges"))}</small>` : "";
    return chapter(this._t("rtTitle"), `<div class="ag-card ag-setlist ag-codes ag-rt"><div class="ag-setrow ag-rtsum"><span class="ag-oav ag-tint ag-tint-routines on">${ic("flash", 20)}</span>
      <div class="ag-settx"><b>${esc(summary)}</b>${pending}</div><div class="ag-btnrow"><button class="ag-btn" data-sys="rt-add-page" ${full ? "disabled" : ""}>${ic("plus", 18)}${esc(this._t("rtAdd"))}</button>
        <button class="ag-btn" data-sys="rt-open">${ic("groups", 18)}${esc(this._t("rtShow"))}</button></div></div></div>`, this._t("rtHint"));
  }

  // Was an den Routinen noch nicht gespeichert ist: die Kennungen neuer oder geänderter Routinen und ob überhaupt etwas offen ist (auch
  // Gelöschtes oder eine andere Reihenfolge). Verglichen wird wie beim Zählen der Änderungen der Seite (canon, normRoutines).
  unsaved() {
    const saved = normRoutines(this.host._system()?.routines);
    const mine = normRoutines(this.draft?.routines);
    const before = new Map(saved.map((r) => [r.id, canon(r)]));
    return { ids: new Set(mine.filter((r) => before.get(r.id) !== canon(r)).map((r) => r.id)), any: canon(saved) !== canon(mine) };
  }

  get listDlg() {
    return this.host._root.getElementById("ag-rtlist");
  }

  // Popup mit allen Routinen (Handy: ganzer Bildschirm): Übersicht im Design der Zeilen, neue Routine hier; leer: Knopf in der Mitte, sonst in der Fusszeile
  listHtml() {
    const d = this.draft;
    if (this.viewing !== null && d.routines[this.viewing]) return this._viewHtml(this.viewing);
    this.viewing = null;
    const rows = d.routines.length > 0;
    const full = d.routines.length >= MAX_ROUTINES;
    const add = (cls) => `<button class="ag-btn ${cls}" data-sys="rt-add" ${full ? "disabled" : ""}>${ic("plus", 18)}${esc(this._t("rtAdd"))}</button>`;
    // Suchfeld über der Liste (1.60.0, Wunsch des Nutzers); beim Tippen wird nur die Liste darunter neu gezeichnet, das Feld behält den Fokus
    // Titel und Suchfeld stehen in einem Kopf, der beim Scrollen oben kleben bleibt (1.63.0, Wunsch des Nutzers; .ag-pop-head)
    const tools = rows ? `<div class="ag-tools ag-pop-tools">${searchField("data-sys", "rt-search", this.q, this._t("rtFilter"), this._t("clearSearch"))}</div>` : "";
    const body = rows
      ? `<div class="ag-rtrows">${this._rowsHtml()}</div><p class="ag-chap-h ag-rtfoot">${esc(this._t("rtFootHint"))}</p>`
      : `<div class="ag-card ag-rtempty"><span class="ag-t2">${esc(this._t("rtEmpty"))}</span>${add("primary")}</div>`;
    return `<div class="ag-dlg-body ag-rt-pop"><div class="ag-pop-head">${iconTitle("flash", RT_TINT, this._t("rtTitle"))}${tools}</div>${body}
      <div class="ag-dlg-btns"><button class="ag-btn" data-sys="rt-close">${ic("close", 18)}${esc(this._t("close"))}</button>${rows ? add("primary") : ""}</div></div>`;
  }

  // Vorschau einer Routine (1.62.0, Wunsch des Nutzers): dieselbe Grafik wie am Ende des Editors, nur zum Lesen, im selben Fenster anstelle
  // der Liste (Handy: ganzer Bildschirm wie die Liste). "Schliessen" führt zur Liste zurück, "Bearbeiten" öffnet den Editor.
  _viewHtml(index) {
    const r = this.draft.routines[index];
    const on = r.enabled !== false;
    const tags = [...(on ? [] : [["none", this._t("rtViewOff")]]), ...this._tags(r, this._modes || [])];
    return `<div class="ag-dlg-body ag-rt-pop ag-rt-view" data-view="${index}">${iconTitle("flash", RT_TINT, r.name)}
      <div class="ag-rttags">${tags.map(([cls, text, warn]) => `<span class="ag-tag ${cls}">${warn ? ic("alert", 13) : ""}${esc(text)}</span>`).join("")}</div>
      ${chapter(this._t("rtFlowTitle"), this.flowHtml(this._formOf(index)))}
      <div class="ag-dlg-btns"><button class="ag-btn" data-sys="rt-view-close">${ic("close", 18)}${esc(this._t("close"))}</button>
        <button class="ag-btn primary" data-sys="rt-view-edit" data-index="${index}">${ic("pencil", 18)}${esc(this._t("rtViewEdit"))}</button></div></div>`;
  }

  // Die Zeilen, die zur Suche passen, als sortierbare Tabelle (seit 1.160.0, Wunsch des Nutzers 2026-12-06, Mockup `listen-tabelle-v1`): jede Zeile
  // behält ihre Stelle im Entwurf (`data-index`), die Knöpfe wirken auf die richtige Routine, auch sortiert und gefiltert
  _rowsHtml() {
    const d = this.draft;
    const modes = this._modes || [];
    const pending = this.unsaved().ids;
    const lang = this.ui.host?._lang || "en";
    const cmp = (a, b) => (typeof a === "number" ? a - b : String(a).localeCompare(String(b), lang, { sensitivity: "base", numeric: true }));
    const val = { on: (r) => (r.enabled !== false ? 0 : 1), name: (r) => r.name, when: (r) => this.whenText(r), then: (r) => this.thenText(r) }[this.sort.key] || ((r) => r.name);
    const list = d.routines.map((r, i) => [r, i]).filter(([r]) => this._matches(r, modes, pending.has(r.id)))
      .sort(([a], [b]) => cmp(val(a), val(b)) * (this.sort.dir === "desc" ? -1 : 1) || cmp(a.name, b.name));
    if (!list.length) return `<div class="ag-card ag-popempty"><span class="ag-t2">${esc(this._t("rtNoMatch"))}</span></div>`;
    const th = (k, label, cls) => {
      const on = this.sort.key === k;
      return `<th class="${cls}" aria-sort="${on ? (this.sort.dir === "desc" ? "descending" : "ascending") : "none"}"><button type="button" class="ag-sortbtn ${on ? "on" : ""}" data-sys="rt-sort" data-key="${k}" title="${esc(this._t("sortBy", { column: label }))}">${esc(label)}<span class="ag-sortic">${on ? ic(this.sort.dir === "desc" ? "arrowDown" : "arrowUp", 14) : ""}</span></button></th>`;
    };
    const head = `<tr>${th("on", this._t("rtActive"), "ag-rt-on")}${th("name", this._t("rtColName"), "ag-rt-name")}${th("when", this._t("rtColWhen"), "ag-rt-when")}${th("then", this._t("rtColThen"), "ag-rt-then")}<th class="ag-rt-acts"></th></tr>`;
    return `<div class="ag-card ag-codewrap ag-ltwrap ag-rt"><table class="ag-table ag-poptable ag-rttable">${head}${list.map(([r, i]) => this._row(r, i, modes, pending.has(r.id))).join("")}</table></div>`;
  }

  // Passt die Routine zur Suche? Alles, was die Zeile zeigt (Name, Auslöser und Wirkung in Worten, die Marken), dazu die Entitäts-IDs der
  // Geräte im Auslöser (die Zeile zeigt nur ihre Namen)
  _matches(r, modes, pending) {
    if (!this.q.trim()) return true;
    const leaves = r.trigger.type === "device" ? r.trigger.tree.items.flatMap((item) => (item.items ? item.items : [item])) : [];
    return matchQuery(this.q, r.name, this.whenText(r), this.thenText(r), this._tags(r, modes).map((tag) => tag[1]), leaves.map((leaf) => leaf.entity_id),
      pending ? this._t("unsavedOne") : "");
  }

  openList() {
    const dlg = this.listDlg;
    if (!dlg.open) Object.assign(this, { q: "", viewing: null });
    this.refreshList(true);
    if (!dlg.open) dlg.showModal();
  }

  // Nach jeder Änderung am Entwurf: das offene Popup folgt (Scrollstand bleibt)
  refreshList(force = false) {
    const dlg = this.listDlg;
    if (!dlg || (!dlg.open && !force)) return;
    const body = dlg.querySelector(".ag-dlg-body");
    const top = body?.scrollTop || 0;
    dlg.innerHTML = this.listHtml();
    stickHead(dlg);
    const again = dlg.querySelector(".ag-dlg-body");
    if (again && top) again.scrollTop = top;
  }

  // Die Marken einer Zeile: [Klasse, Text, mit Warnsymbol]
  _tags(r, modes) {
    const tags = [];
    if (r.action === "off" && needsConfirm(r.states)) {
      tags.push(["err", this._t("rtBypass"), true]);
    }
    if (needsConfirm(r.states) && !r.unsafe) tags.push(["warn", this._t("rtNeedConfirmTag"), true]);
    if (r.states.some((s) => ALARM_STATES.includes(s)) && r.action === "off") tags.push(["err", this._t("rtInAlarmTag"), true]);
    const names = STATES.filter((s) => r.states.includes(s[0]));
    if (r.states.length === 1 && r.states[0] === "disarmed") tags.push(["none", this._t("rtOnlyDisarmed")]);
    else if (r.states.length === 1 && r.states[0] === "armed") tags.push(["none", this._armedLabel(r) === this._t("rtStArmed") ? this._t("rtOnlyArmed") : this._t("rtIn", { states: this._armedLabel(r) })]);
    else {
      // Vierter Wert: der Text für die Spalte "Gilt in" der Tabelle, ohne "In:" (die Spalte ist seine Beschriftung)
      const states = names.map((s) => (s[0] === "armed" ? this._armedLabel(r) : this._t(s[1]))).join(", ");
      tags.push(["none", this._t("rtIn", { states }), false, states]);
    }
    if (r.action !== "off" && !modes.includes(r.action)) tags.push(["warn", this._t("rtModeOff"), true]);
    return tags;
  }

  // Eine Zeile der Tabelle: Aktiv (Schalter in der Zelle, die Spalte ist seine Beschriftung), Name mit den Warnungen, Wann, Dann mit "Gilt in" klein
  // darunter, Knöpfe. Seit 1.160.1 hat "Gilt in" keine eigene Spalte (Fenster wieder 880 px, Variante A, Entscheid des Nutzers 2026-12-06).
  // Am Handy stehen Wann und Dann klein unter dem Namen, "Gilt in" nur in der Vorschau
  _row(r, i, modes, pending = false) {
    const on = r.enabled !== false;
    const tags = this._tags(r, modes);
    const warn = tags.filter(([cls]) => cls !== "none");
    const scope = tags.filter(([cls]) => cls === "none").map((tag) => (tag[3] ? this._t("rtScopeLine", { states: tag[3] }) : tag[1])).join(", ");
    const when = this.whenText(r), then = this.thenText(r);
    return `<tr class="ag-rtrow ${on ? "" : "dim"}" data-index="${i}"><td class="ag-rt-on"><button class="ag-toggle ${on ? "on" : ""}" data-sys="rt-on" data-index="${i}" role="switch" aria-checked="${on}" aria-label="${esc(`${this._t("rtActive")}: ${r.name}`)}"></button></td>
      <td class="ag-rt-name"><div class="ag-settx"><b>${esc(r.name)}</b><small class="ag-rt-m" title="${esc(when)}">${txt(when)}</small><small class="ag-rt-m">→ ${esc(then)}</small>
        ${warn.length ? `<div class="ag-rttags">${warn.map(([cls, text]) => `<span class="ag-tag ${cls}">${ic("alert", 13)}${esc(text)}</span>`).join("")}</div>` : ""}${pending ? `<small class="ag-unsaved">${txt(this._t("unsavedOne"))}</small>` : ""}</div></td>
      <td class="ag-rt-when"><span class="ag-rt-clamp" title="${esc(when)}">${esc(when)}</span></td><td class="ag-rt-then">${esc(then)}<small class="ag-rt-sub ag-t2">${txt(scope)}</small></td>
      <td class="ag-acts"><div class="ag-wf-btns"><button class="ag-iconbtn" data-sys="rt-view" data-index="${i}" aria-label="${esc(this._t("rtView"))}" title="${esc(this._t("rtView"))}">${ic("eye", 18)}</button>
        <button class="ag-iconbtn" data-sys="rt-edit" data-index="${i}" aria-label="${esc(this._t("rtEdit"))}" title="${esc(this._t("rtEdit"))}">${ic("pencil", 18)}</button>
        <button class="ag-iconbtn" data-sys="rt-dup" data-index="${i}" aria-label="${esc(this._t("rtDuplicate"))}" title="${esc(this._t("rtDuplicate"))}" ${this.draft.routines.length >= MAX_ROUTINES ? "disabled" : ""}>${ic("copy", 18)}</button>
        <button class="ag-iconbtn" data-sys="rt-del" data-index="${i}" aria-label="${esc(this._t("rtDelete"))}">${ic("trash", 18)}</button></div></td></tr>`;
  }

  // ----- Editor -----

  blank() {
    const modes = ALL_MODES.filter((m) => this.draft.modes[m]);
    return {
      id: newId(),
      name: "",
      enabled: true,
      action: ["away", "home", "night"].find((m) => modes.includes(m)) || "away",
      states: ["disarmed"],
      trigger: { type: "device", tree: { op: "and", items: [] }, hold: 0 },
      unsafe: false,
      armed_modes: [],
      // Nur im Editor: die Zeiten des Auslösers Zeitplan (beim Wechsel des Auslösers bleiben beide Entwürfe erhalten)
      _times: [{ time: "08:00", days: [0, 1, 2, 3, 4] }],
      _device: { tree: { op: "and", items: [] }, hold: 0 },
    };
  }

  // Formular einer Routine: eine Kopie mit den Entwürfen beider Auslöser (Editor und Vorschau im Fenster "Routinen"); -1: eine neue
  _formOf(index) {
    const base = index >= 0 ? clone(this.draft.routines[index]) : this.blank();
    if (index >= 0) {
      base._times = base.trigger.type === "schedule" ? clone(base.trigger.times) : [{ time: "08:00", days: [0, 1, 2, 3, 4] }];
      base._device = base.trigger.type === "device" ? { tree: clone(base.trigger.tree), hold: base.trigger.hold || 0 } : { tree: { op: "and", items: [] }, hold: 0 };
    }
    base.trigger = { type: base.trigger.type };
    return base;
  }

  open(index) {
    this.form = this._formOf(index);
    this.index = index;
    this.pick = null;
    this.snap = JSON.stringify(this.form);
    this.renderDlg();
    const dlg = this.dlg;
    if (!this._bound) {
      // Schliesst das Fenster auf anderem Weg (Escape, X), ist der Editor zu: sonst zeichnete eine späte Antwort in ein fremdes Fenster
      dlg.addEventListener("close", () => {
        this.form = null;
        this.pick = null;
      });
      this._bound = true;
    }
    if (!dlg.open) dlg.showModal();
    this.load();
  }

  dirty() {
    return Boolean(this.form) && JSON.stringify(this.form) !== this.snap;
  }

  close() {
    this.form = null;
    this.pick = null;
    const dlg = this.dlg;
    if (dlg?.open) dlg.close();
  }

  // Ein Blatt oder eine Gruppe über den Pfad "2" oder "2.1" (Gruppe.Blatt)
  _list(path) {
    const tree = this.form._device.tree;
    if (path === "" || path === undefined) return tree.items;
    return tree.items[Number(path)].items;
  }

  _node(path) {
    const parts = String(path).split(".").map(Number);
    let node = this.form._device.tree.items[parts[0]];
    if (parts.length > 1) node = node.items[parts[1]];
    return node;
  }

  // Modi, in denen "Anlage scharf" gilt: eine leere Liste heisst in jedem Modus der Anlage (die eingeschalteten)
  _enabledModes() {
    return ALL_MODES.filter((m) => this.draft.modes[m]);
  }

  _armedModes(r = this.form) {
    const all = this._enabledModes();
    const own = (r.armed_modes || []).filter((m) => all.includes(m));
    return own.length ? own : all;
  }

  _armedLabel(r) {
    const all = this._enabledModes();
    const own = (r.armed_modes || []).filter((m) => all.includes(m));
    return own.length && own.length < all.length ? `${this._t("rtStArmed")} (${own.map((m) => this._t(MODE_KEY[m])).join(", ")})` : this._t("rtStArmed");
  }

  // Tasten gelten nur im Augenblick des Drückens: eine Haltezeit ergibt dort keinen Sinn
  _hasEvent(f = this.form) {
    return this._leaves(f).some((l) => l.kind === "event");
  }

  _leaves(f = this.form) {
    return f._device.tree.items.flatMap((i) => (i.items ? i.items : [i]));
  }

  // Probleme in der Reihenfolge, in der sie im Fenster stehen; leer = speicherbar
  problems() {
    const f = this.form;
    const bad = [];
    const name = f.name.trim();
    if (!name || name.length > NAME_MAX) bad.push("name");
    // Wie der Server (check_routines: strip, casefold), auch scharfes S und "ss" sind derselbe Name (PCONF-4)
    else if (this.draft.routines.some((r, i) => i !== this.index && nameKey(r.name) === nameKey(name))) bad.push("nameTaken");
    if (f.trigger.type === "schedule") {
      if (!f._times.length || f._times.some((t) => !CLOCK_RE.test(t.time || "") || !t.days.length)) bad.push("times");
    } else {
      const tree = f._device.tree;
      const leaves = this._leaves();
      const groups = tree.items.filter((i) => i.items);
      const dev = leaves.filter((l) => l.kind !== "time");
      if (!dev.length || dev.some((l) => !l.entity_id || !(l.kind === "event" ? l.event_type : l.state))) bad.push("noDevice");
      if (groups.some((g) => !g.items.length)) bad.push("emptyGroup");
      if (leaves.some((l) => l.kind === "time" && (!CLOCK_RE.test(l.from) || !CLOCK_RE.test(l.to) || l.from === l.to))) bad.push("window");
      if (leaves.length > MAX_LEAVES || groups.length > MAX_GROUPS) bad.push("tooMany");
      const hold = Number(f._device.hold);
      if (!this._hasEvent() && (!Number.isInteger(hold) || hold < 0 || hold > HOLD_MAX)) bad.push("hold");
    }
    if (!f.states.length) bad.push("states");
    if (f.states.includes("armed") && !this._armedModes().length) bad.push("armedModes");
    if (needsConfirm(f.states) && !f.unsafe) bad.push("unsafe");
    return bad;
  }

  // Die Routine, wie der Server sie bekommt (ohne die Hilfsfelder des Editors)
  build() {
    const f = this.form;
    const out = { id: f.id, name: f.name.trim(), enabled: f.enabled !== false, action: f.action, states: STATES.map((s) => s[0]).filter((s) => f.states.includes(s)), unsafe: Boolean(f.unsafe), armed_modes: f.states.includes("armed") && this._armedModes().length < this._enabledModes().length ? this._armedModes() : [] };
    if (f.trigger.type === "schedule") out.trigger = { type: "schedule", times: f._times.map((t) => ({ time: t.time, days: [...t.days].sort((a, b) => a - b) })) };
    else {
      const leaf = (l) => (l.kind === "time" ? { kind: "time", from: l.from, to: l.to, days: [...(l.days || [])].sort((a, b) => a - b) }
        : l.kind === "event" ? { kind: "event", entity_id: l.entity_id, event_type: l.event_type } : { kind: "state", entity_id: l.entity_id, state: l.state });
      const tree = f._device.tree;
      out.trigger = { type: "device", hold: this._hasEvent() ? 0 : Number(f._device.hold) || 0, tree: { op: tree.op, items: tree.items.map((i) => (i.items ? { op: i.op, items: i.items.map(leaf) } : leaf(i))) } };
    }
    return out;
  }

  save() {
    if (!this.form || this.problems().length) return;
    const routine = this.build();
    const d = this.draft;
    if (this.index >= 0) d.routines[this.index] = routine;
    else d.routines.push(routine);
    this.ui.saveState = null;
    this.close();
    this.ui.render();
  }

  // Auswahlknöpfe als Reiterleiste mit gleitender Kapsel (Design-Regel); die Kapsel setzt _placePills
  _seg(name, items, current, small = true) {
    return `<div class="ag-seg ${small ? "small" : ""}" role="tablist" data-seg="${name}">${items
      .map(([key, label, icon]) => `<button role="tab" data-sys="rt-seg" data-key="${name}" data-value="${key}" class="${current === key ? "on" : ""}" aria-selected="${current === key}">${icon ? ic(icon, 18) : ""}<span>${esc(label)}</span></button>`)
      .join("")}</div>`;
  }

  _opSeg(path, op) {
    return `<div class="ag-seg small ag-rtop ag-stackseg" role="tablist" data-seg="op-${path || "root"}">${[["and", "rtOpAnd", "checkAll"], ["or", "rtOpOr", "check"]]
      .map(([k, label, icon]) => `<button role="tab" data-sys="rt-op" data-path="${path}" data-value="${k}" class="${op === k ? "on" : ""}" aria-selected="${op === k}">${ic(icon, 18)}<span>${esc(this._t(label))}</span></button>`)
      .join("")}</div>`;
  }

  _leafRow(leaf, path, bad) {
    if (leaf.kind === "time") {
      const off = bad.has("window") && (!CLOCK_RE.test(leaf.from) || !CLOCK_RE.test(leaf.to) || leaf.from === leaf.to);
      const names = this._t("schDays").split(",");
      return `<div class="ag-rtleaf ag-rttime">
        <span class="ag-rtdev static">${ic("clock", 18)}<b>${esc(this._t("rtTimeWindow"))}</b></span>
        <span class="ag-t2">${esc(this._t("rtFrom"))}</span><input type="time" class="ag-input ag-time ${off ? "bad" : ""}" data-sys="rt-from" data-path="${path}" value="${esc(leaf.from)}" aria-label="${esc(this._t("rtFrom"))}">
        <span class="ag-t2">${esc(this._t("rtTo"))}</span><input type="time" class="ag-input ag-time ${off ? "bad" : ""}" data-sys="rt-to" data-path="${path}" value="${esc(leaf.to)}" aria-label="${esc(this._t("rtTo"))}">
        <button class="ag-iconbtn" data-sys="rt-del-leaf" data-path="${path}" aria-label="${esc(this._t("rtRemove"))}">${ic("trash", 18)}</button>
        <div class="ag-days ag-rtdays">${names.map((label, k) => `<button class="ag-day ${(leaf.days || []).includes(k) ? "on" : ""}" data-sys="rt-lday" data-path="${path}" data-day="${k}" aria-pressed="${(leaf.days || []).includes(k)}">${esc(label)}</button>`).join("")}</div>
        <small class="ag-t2 ag-rtnote">${txt(this._t("rtDaysAll"))}</small></div>`;
    }
    const domain = (leaf.entity_id || "").split(".")[0];
    const isEvent = leaf.kind === "event";
    const value = isEvent ? leaf.event_type : leaf.state;
    const options = this.ents?.byId[leaf.entity_id]?.states || (leaf.entity_id ? [value] : []);
    // Nur mit einer geladenen Liste: scheiterte der Abruf, ist kein Gerät "verschwunden" (Review 2026-12-14, PVIEW-2)
    const missing = leaf.entity_id && this.ents && !this.ents.failed && !this.ents.byId[leaf.entity_id];
    return `<div class="ag-rtleaf">
      <button class="ag-rtdev" data-sys="rt-pick" data-path="${path}" aria-label="${esc(this._t("rtChooseDevice"))}">${ic(DEVICE_ICON[domain] || "sensor", 18)}<b>${esc(leaf.entity_id ? this.deviceName(leaf.entity_id) : this._t("rtChooseDevice"))}</b></button>
      <span class="ag-t2">${esc(this._t(isEvent ? "rtOnButton" : "rtIs"))}</span>
      <select class="ag-input" data-sys="rt-state" data-path="${path}" aria-label="${esc(this._t("rtState"))}" ${leaf.entity_id ? "" : "disabled"}>${options.map((s) => `<option value="${esc(s)}" ${s === value ? "selected" : ""}>${esc(this.stateText(leaf.entity_id, s))}</option>`).join("")}</select>
      <button class="ag-iconbtn" data-sys="rt-del-leaf" data-path="${path}" aria-label="${esc(this._t("rtRemove"))}">${ic("trash", 18)}</button>
      ${missing ? `<small class="ag-warntext ag-rtnote">${ic("alert", 14)} ${esc(this._t("rtDeviceGone"))}</small>` : ""}</div>`;
  }

  _treeHtml(bad) {
    const tree = this.form._device.tree;
    const leaves = this._leaves();
    const groups = tree.items.filter((i) => i.items);
    const canLeaf = leaves.length < MAX_LEAVES;
    const addBtns = (path) => `<div class="ag-rtadd"><button class="ag-btn" data-sys="rt-add-dev" data-path="${path}" ${canLeaf ? "" : "disabled"}>${ic("plus", 18)}${esc(this._t("rtAddDevice"))}</button>
        <button class="ag-btn" data-sys="rt-add-time" data-path="${path}" ${canLeaf ? "" : "disabled"}>${ic("clock", 18)}${esc(this._t("rtAddTime"))}</button>${path === "" ? `<button class="ag-btn" data-sys="rt-add-group" ${groups.length < MAX_GROUPS ? "" : "disabled"}>${ic("plus", 18)}${esc(this._t("rtAddGroup"))}</button>` : ""}</div>`;
    const items = tree.items.map((item, i) => {
      if (!item.items) return this._leafRow(item, String(i), bad);
      return `<div class="ag-rtgroup"><div class="ag-rtghead"><b>${esc(this._t("rtGroup"))}</b>${this._opSeg(String(i), item.op)}
          <button class="ag-iconbtn" data-sys="rt-del-leaf" data-path="${i}" aria-label="${esc(this._t("rtRemove"))}">${ic("trash", 18)}</button></div>
        ${item.items.map((l, j) => this._leafRow(l, `${i}.${j}`, bad)).join("")}
        ${item.items.length ? "" : `<small class="ag-err">${txt(this._t("rtEmptyGroup"))}</small>`}${addBtns(String(i))}</div>`;
    }).join("");
    const hold = this.form._device.hold;
    return `<div class="ag-card ag-rttree">
      <div class="ag-rtghead">${this._opSeg("", tree.op)}</div>
      ${items || `<div class="ag-t2 ag-rtnone">${esc(this._t("rtTreeEmpty"))}</div>`}${addBtns("")}
      ${this._hasEvent() ? `<p class="ag-chap-h ag-rtedge">${esc(this._t("rtHoldEvent"))}</p>` : ""}
      <div class="ag-setrow ag-rthold" ${this._hasEvent() ? "hidden" : ""}><div class="ag-settx"><b>${esc(this._t("rtHold"))}</b><small>${txt(this._t("rtHoldHint"))}</small></div>
        <span class="ag-num ${bad.has("hold") ? "bad" : ""}"><input type="number" min="0" max="${HOLD_MAX}" step="1" inputmode="numeric" data-sys="rt-hold" value="${esc(hold)}" aria-label="${esc(this._t("rtHold"))}"><span class="ag-t2">${esc(this._t("seconds"))}</span></span></div></div>
      <p class="ag-chap-h ag-rtedge">${esc(this._t("rtEdgeHint"))}</p>`;
  }

  _timesHtml(bad) {
    const names = this._t("schDays").split(",");
    const rows = this.form._times.map((t, i) => `<div class="ag-schrow ag-rttimerow"><input type="time" class="ag-input ag-time ${bad.has("times") && !CLOCK_RE.test(t.time || "") ? "bad" : ""}" data-sys="rt-time" data-index="${i}" value="${esc(t.time)}" aria-label="${esc(this._t("schTime"))}">
        <div class="ag-days">${names.map((label, k) => `<button class="ag-day ${t.days.includes(k) ? "on" : ""}" data-sys="rt-day" data-index="${i}" data-day="${k}" aria-pressed="${t.days.includes(k)}">${esc(label)}</button>`).join("")}</div>
        ${this.form._times.length > 1 ? `<button class="ag-iconbtn" data-sys="rt-del-time" data-index="${i}" aria-label="${esc(this._t("schDelete"))}">${ic("trash", 18)}</button>` : ""}</div>`).join("");
    return `<div class="ag-card ag-setlist ag-codes">${rows}<div class="ag-setrow"><div class="ag-settx"><small>${txt(this._t("rtScheduleHint"))}</small></div>
      <button class="ag-btn" data-sys="rt-add-timerow" ${this.form._times.length >= MAX_TIMES ? "disabled" : ""}>${ic("plus", 18)}${esc(this._t("schAdd"))}</button></div></div>`;
  }

  _statesHtml() {
    const f = this.form;
    const arm = f.action !== "off";
    const rows = STATES.map(([key, label, hint, icon]) => {
      const never = arm && ALARM_STATES.includes(key);
      const on = f.states.includes(key) && !never;
      // Ausser "Anlage deaktiviert" lässt sich ein Zustand erst einschalten, wenn die Bestätigung unter "Sicherheit" an ist (ausschalten geht immer)
      const gated = key !== "disarmed" && !f.unsafe && !on;
      const locked = never || gated;
      const row = `<div class="ag-setrow ${locked ? "dim" : ""}"><button class="ag-toggle ${on ? "on" : ""}" data-sys="rt-st" data-value="${key}" role="switch" aria-checked="${on}" aria-label="${esc(this._t(label))}" ${locked ? "disabled" : ""}></button>
        <span class="ag-oav ${on ? "on" : ""}">${ic(icon, 20)}</span><div class="ag-settx"><b>${esc(this._t(label))}</b><small>${txt(never ? this._t("rtStNever") : gated ? this._t("rtStNeedsConfirm") : this._t(hint))}</small></div></div>`;
      // "Anlage scharf": darunter ein Schalter je Modus der Anlage (in welchen Modi sie scharf sein muss)
      if (key !== "armed" || !on) return row;
      const picked = this._armedModes();
      return row + this._enabledModes().map((m) => `<div class="ag-setrow ag-rtsub"><button class="ag-toggle ${picked.includes(m) ? "on" : ""}" data-sys="rt-am" data-value="${m}" role="switch" aria-checked="${picked.includes(m)}" aria-label="${esc(this._t(MODE_KEY[m]))}"></button>
        <span class="ag-oav ${picked.includes(m) ? "on" : ""}">${ic(MODE_ICON[m], 20)}</span><div class="ag-settx"><b>${esc(this._t(MODE_KEY[m]))}</b><small>${txt(this._t("rtArmedModeHint", { mode: this._t(MODE_KEY[m]) }))}</small></div></div>`).join("");
    }).join("");
    const warn = !arm && f.states.some((s) => ALARM_STATES.includes(s))
      ? `<p class="ag-chap-h ag-rtred">${ic("alert", 14)} ${esc(this._t("rtAlarmWarn"))}</p>` : "";
    return chapter(this._t("rtStatesTitle"), `<div class="ag-card ag-setlist">${rows}</div>${warn}`, this._t("rtStatesHint"));
  }

  _safetyHtml() {
    const f = this.form;
    const off = f.action === "off";
    return chapter(this._t("rtSafetyTitle"), `<div class="ag-card ag-rtsafety"><div class="ag-rtsafehead">${ic("alert", 22)}<div><b>${esc(this._t(off ? "rtSafetyHead" : "rtSafetyHeadArm"))}</b>
        <div class="ag-t2">${esc(this._t(off ? "rtSafetyText" : "rtSafetyTextArm"))}</div></div></div>
      <div class="ag-setrow"><button class="ag-toggle ${f.unsafe ? "on" : ""}" data-sys="rt-unsafe" role="switch" aria-checked="${Boolean(f.unsafe)}" aria-label="${esc(this._t("rtUnderstood"))}"></button>
        <div class="ag-settx"><b>${esc(this._t("rtUnderstood"))}</b></div></div></div>`);
  }

  // ----- Vorschau des Ablaufs (Grafik am Ende des Editors, reine Anzeige, folgt dem Entwurf) -----

  _flowLeaf(l) {
    const icon = l.kind === "time" ? "clock" : DEVICE_ICON[(l.entity_id || "").split(".")[0]] || "sensor";
    return `<span class="ag-fl-leaf">${ic(icon, 16)}<span>${esc(l.kind === "time" || l.entity_id ? this.leafText(l) : this._t("rtChooseDevice"))}</span></span>`;
  }

  _flowTree(tree) {
    if (!tree.items.length) return `<div class="ag-fl-s">${esc(this._t("rtTreeEmpty"))}</div>`;
    const word = (op) => `<span class="ag-fl-or">${esc(this._t(op === "or" ? "rtOr" : "rtAnd").toUpperCase())}</span>`;
    const parts = tree.items.map((item) => (item.items
      ? `<div class="ag-fl-grp">${item.items.length ? item.items.map((l) => this._flowLeaf(l)).join(word(item.op)) : `<span class="ag-fl-s">${esc(this._t("rtEmptyGroup"))}</span>`}</div>`
      : this._flowLeaf(item)));
    return `<div class="ag-fl-tree">${parts.join(word(tree.op))}</div>`;
  }

  flowHtml(f = this.form) {
    const arm = f.action !== "off";
    const trigger = f.trigger.type === "schedule"
      ? `<div class="ag-fl-t">${esc(this._t("rtFlowWhenTime"))}</div><div class="ag-fl-tree">${f._times.map((t) => `<span class="ag-fl-leaf">${ic("clock", 16)}<span>${esc(this._t("rtAtTime", { days: this.daysText(t.days), time: t.time || "–" }))}</span></span>`).join("")}</div>`
      : `<div class="ag-fl-t">${esc(this._t("rtFlowWhenDevice"))}</div>${this._flowTree(f._device.tree)}`
        + `<div class="ag-fl-s">${esc(this._hasEvent(f) ? this._t("rtFlowEventNote") : this._t("rtFlowEdgeNote"))}${!this._hasEvent(f) && Number(f._device.hold) > 0 ? ` ${esc(this._t("rtFlowHold", { seconds: fmtDur(f._device.hold) }))}` : ""}</div>`;
    const band = STATES.map(([key, label]) => `<div class="${f.states.includes(key) && !(arm && ALARM_STATES.includes(key)) ? "on" : ""}">${esc(key === "armed" ? this._armedLabel({ armed_modes: this._armedModes(f) }) : this._t(label))}</div>`).join("");
    const actionText = f.action === "off" ? this._t("rtThenOff") : this._t("rtThenArm", { mode: this._t(MODE_KEY[f.action]) });
    const step = (n, cls, node) => `<div class="ag-fl-step ${cls}"><div class="ag-fl-rail"><span class="ag-fl-num">${n}</span><span class="ag-fl-line"></span></div>${node}</div>`;
    return `<div class="ag-fl">
      ${step(1, "", `<div class="ag-fl-node"><span class="ag-fl-ico">${ic("flash", 20)}</span><div class="ag-fl-body"><div class="ag-fl-k">${esc(this._t("rtTrigger"))}</div>${trigger}</div></div>`)}
      ${step(2, "", `<div class="ag-fl-node"><span class="ag-fl-ico">${ic("tune", 20)}</span><div class="ag-fl-body"><div class="ag-fl-k">${esc(this._t("rtFlowCheck"))}</div><div class="ag-fl-t">${esc(this._t("rtFlowCheckQ"))}</div><div class="ag-fl-band">${band}</div></div></div>`)}
      ${step(3, arm ? "arm" : "off", `<div class="ag-fl-node ${arm ? "arm" : "off"}"><span class="ag-fl-ico">${ic(arm ? MODE_ICON[f.action] : "shieldOff", 20)}</span><div class="ag-fl-body"><div class="ag-fl-k">${esc(this._t("rtFlowAction"))}</div><div class="ag-fl-t">${esc(actionText)}</div>
        ${f.action === "off" && needsConfirm(f.states) ? `<span class="ag-tag err" style="margin-top:6px">${ic("alert", 13)}${esc(this._t("rtBypass"))}</span>` : ""}</div></div>`)}
      <div class="ag-fl-skip">${ic("info", 16)}<span>${esc(this._t("rtFlowSkipNote"))}</span></div></div>`;
  }

  editorHtml() {
    const f = this.form;
    const bad = new Set(this.problems());
    const modes = ALL_MODES.filter((m) => this.draft.modes[m]);
    const actions = [...ALL_MODES.filter((m) => modes.includes(m) || f.action === m).map((m) => [m, this._t(MODE_KEY[m]), MODE_ICON[m]]), ["off", this._t("rtDo_off"), "shieldOff"]];
    // Ein neues Formular beginnt ruhig (Wunsch des Nutzers 2026-11-21): der Rand des Namens ist erst rot, wenn man den Namen angefasst hat, und die Meldung
    // steht erst da, wenn man im Formular etwas geändert hat. "Speichern" bleibt von Anfang an gesperrt, solange etwas fehlt (`problems`).
    const quiet = !f._touched;
    const nameBad = bad.has("name") && Boolean(f._nameTouched);
    const message = quiet ? "" : bad.has("name") ? this._t("rtErrName") : bad.has("nameTaken") ? this._t("rtErrNameTaken") : bad.has("times") ? this._t("rtErrTimes")
      : bad.has("noDevice") ? this._t("rtErrNoDevice") : bad.has("emptyGroup") ? this._t("rtEmptyGroup") : bad.has("window") ? this._t("rtErrWindow")
      : bad.has("tooMany") ? this._t("rtErrTooMany") : bad.has("hold") ? this._t("invalidNumber", { min: 0, max: HOLD_MAX }) : bad.has("states") ? this._t("rtErrStates")
      : bad.has("armedModes") ? this._t("rtErrArmedModes") : bad.has("unsafe") ? this._t("rtErrUnsafe") : "";
    const nameField = `<input class="ag-input ag-rtname ${nameBad || bad.has("nameTaken") ? "bad" : ""}" data-sys="rt-name" maxlength="${NAME_MAX}" value="${esc(f.name)}" placeholder="${esc(this._t("rtNamePh"))}" aria-label="${esc(this._t("rtName"))}">`;
    const when = f.trigger.type === "schedule" ? chapter(this._t("rtWhenTitle"), this._timesHtml(bad)) : chapter(this._t("rtIfTitle"), this._treeHtml(bad));
    return `<div class="ag-dlg-body ag-rt-ed">${iconTitle("flash", RT_TINT, this._t(this.index >= 0 ? "rtEditTitle" : "rtNewTitle"))}
      ${chapter(this._t("rtName"), nameField)}
      ${chapter(this._t("rtTrigger"), this._seg("trigger", [["schedule", this._t("rtTrigSchedule"), "clock"], ["device", this._t("rtTrigDevice"), "sensor"]], f.trigger.type))}
      ${when}
      ${chapter(this._t("rtThenTitle"), this._seg("action", actions, f.action))}
      ${this._safetyHtml()}
      ${this._statesHtml()}
      ${chapter(this._t("rtFlowTitle"), this.flowHtml())}
      <div class="ag-dlg-err ${message ? "show" : ""}" aria-live="polite">${esc(message)}</div>
      <div class="ag-dlg-btns"><button class="ag-btn" data-sys="rt-cancel">${ic("close", 18)}${esc(this._t("cancel"))}</button>
        <button class="ag-btn primary" data-sys="rt-save" ${this.problems().length ? "disabled" : ""}>${ic("floppy", 18)}${esc(this._t("save"))}</button></div></div>`;
  }

  // ----- Geräteauswahl (ersetzt den Inhalt des Fensters, bis ein Gerät gewählt ist) -----

  pickHtml() {
    const p = this.pick;
    const areas = [...new Set((this.ents?.list || []).map((e) => e.area).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const chips = FILTERS.map(([key, label]) => `<button class="ag-chip ${p.filter === key ? "on" : ""}" data-sys="rt-filter" data-value="${key}">${esc(this._t(label))}</button>`).join("");
    const areaSel = areas.length ? `<select class="ag-input ag-rtarea" data-sys="rt-area" aria-label="${esc(this._t("rtArea"))}"><option value="">${esc(this._t("rtAllAreas"))}</option>${areas.map((a) => `<option value="${esc(a)}" ${p.area === a ? "selected" : ""}>${esc(a)}</option>`).join("")}</select>` : "";
    return `<div class="ag-dlg-body ag-rt-pick">${iconTitle("plus", RT_TINT, this._t("rtPickTitle"))}
      <div class="ag-t2">${esc(this._t("rtPickHint"))}</div>
      <label class="list-search" style="margin-top:12px">${ic("search", 18)}<input type="search" data-sys="rt-q" value="${esc(p.q)}" placeholder="${esc(this._t("rtSearch"))}" aria-label="${esc(this._t("rtSearch"))}" autocomplete="off">
        <button type="button" class="ag-clear" data-sys="rt-q-clear" aria-label="${esc(this._t("clearSearch"))}" ${p.q ? "" : "hidden"}>${ic("close", 16)}</button></label>
      <div class="ag-tools ag-pick-chips">${chips}${areaSel}</div>
      <div class="ag-elist ag-rtlist" data-sys-list style="margin-top:10px;max-height:min(46vh,380px)">${this.pickList()}</div>
      <div class="ag-dlg-btns"><button class="ag-btn" data-sys="rt-pick-back">${esc(this._t("rtBack"))}</button></div></div>`;
  }

  // Die Liste einzeln neu zeichnen, damit der Cursor im Suchfeld bleibt. Gesucht wird in Name, Bereich und Entitäts-ID; angezeigt wird die ID nie.
  pickList() {
    // Die Geräte sind unterwegs: dieselbe Ladeanzeige wie überall (drei Punkte, kein Text; 1.63.0, Code-Review, vorher "Geräte werden geladen ...")
    if (!this.ents) {
      loaderStart(this.host._root, this.host);
      return `<div class="ag-pick-wait" style="position:relative;min-height:120px">${loaderHtml(this._t("loading"))}</div>`;
    }
    const p = this.pick;
    const group = FILTERS.find((f) => f[0] === p.filter)?.[2];
    const q = p.q.trim().toLowerCase();
    const list = this.ents.list.filter((e) => (!group || group.includes(e.domain)) && (!p.area || e.area === p.area)
      && (!q || `${e.name} ${e.area} ${e.entity_id}`.toLowerCase().includes(q)));
    if (!list.length) return `<div class="ag-t2 ag-rtnone">${esc(this._t(this.ents.failed ? "rtLoadFailed" : "rtNoDevices"))}</div>`;
    return list.slice(0, 200).map((e) => `<button class="ag-rtent" data-sys="rt-choose" data-id="${esc(e.entity_id)}"><span class="ag-oav">${ic(DEVICE_ICON[e.domain] || "sensor", 20)}</span>
      <span class="ag-grow"><b>${esc(e.name)}</b><small class="ag-t2">${txt([e.area, this.stateText(e.entity_id, e.state)].filter(Boolean).join(" · "))}</small></span></button>`).join("")
      + (list.length > 200 ? `<div class="ag-t2 ag-rtnone">${esc(this._t("rtMore", { count: list.length - 200 }))}</div>` : "");
  }

  renderDlg() {
    const h = this.host;
    if (!this.form) return;
    // Beim Tippen werden Teile des Fensters einzeln geändert (Liste, Meldung): der Vergleich mit dem zuletzt gesetzten Text wäre dann falsch
    h._lastHtml.delete(this.dlg);
    h._setHtml(this.dlg, this.pick ? this.pickHtml() : this.editorHtml());
    h._placePills();
  }

  // ----- Bedienung -----

  onClick(el) {
    const act = el.dataset.sys;
    const d = this.draft;
    const i = Number(el.dataset.index);
    const f = this.form;
    if (act === "rt-open") this.openList();
    else if (act === "rt-close") this.listDlg.close();
    else if (act === "rt-view" || act === "rt-view-close") {
      // Vorschau im selben Fenster anstelle der Liste; "Schliessen" führt zur Liste zurück (die Suche bleibt)
      const body = () => this.listDlg.querySelector(".ag-dlg-body");
      if (act === "rt-view") this._listTop = body()?.scrollTop || 0; // die Liste steht nach "Schliessen" wieder an derselben Stelle
      this.viewing = act === "rt-view" ? i : null;
      this.refreshList();
      if (body()) body().scrollTop = act === "rt-view" ? 0 : this._listTop || 0;
    } else if (act === "rt-view-edit") {
      this.viewing = null;
      this.refreshList();
      this.open(i);
    } else if (act === "rt-search-clear") {
      const input = this.listDlg.querySelector('[data-sys="rt-search"]');
      input.value = "";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.focus();
    }
    else if (act === "rt-sort") {
      const key = el.dataset.key;
      this.sort = this.sort.key === key ? { key, dir: this.sort.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" };
      const rows = this.listDlg.querySelector(".ag-rtrows");
      if (rows) rows.innerHTML = this._rowsHtml();
    }
    else if (act === "rt-add" || act === "rt-add-page") this.open(-1);
    else if (act === "rt-edit") this.open(i);
    else if (act === "rt-dup") {
      // Kopie gleich hinter dem Original, ausgeschaltet (sie soll nicht doppelt schalten, bis sie angepasst ist); sie gilt erst nach dem Speichern der Seite
      const copy = clone(d.routines[i]);
      const taken = new Set(d.routines.map((r) => nameKey(r.name)));
      const suffix = ` (${this._t("rtCopySuffix")})`;
      const base = `${copy.name.slice(0, NAME_MAX - suffix.length - 4)}`;
      let name = `${base}${suffix}`;
      for (let n = 2; taken.has(nameKey(name)); n += 1) name = `${base} (${this._t("rtCopySuffix")} ${n})`;
      Object.assign(copy, { id: newId(), name, enabled: false });
      d.routines.splice(i + 1, 0, copy);
      this.ui.saveState = null;
      this.ui.render();
    } else if (act === "rt-del") {
      // Löschen fragt immer nach (Regel 1.157.0: kleines Fenster, roter Knopf "Löschen"); entfernt wird nur aus dem Entwurf und nur die Routine,
      // nach der gefragt wurde (die Liste kann bis zur Antwort sortiert, gefiltert oder nach einem Abruf neu aufgebaut werden, darum über die
      // Kennung, nie über den Index oder das Objekt)
      const routine = d.routines[i];
      if (!routine) return true;
      const entry = d.entry; // die gewählte Anlage kann bis zur Antwort anderswo entfernt sein, dann ist die nächste gewählt
      this.host._confirm(this._t("rtDelTitle"), this._t("rtDelText", { name: routine.name || this._t("rtDelete") }), this._t("deleteOk"), true).then((ok) => {
        const at = this.draft?.routines?.findIndex((x) => x.id === routine.id) ?? -1;
        if (!ok || at < 0 || this.draft.entry !== entry) return;
        this.draft.routines.splice(at, 1);
        this.ui.saveState = null;
        this.ui.render();
      });
    } else if (act === "rt-on") {
      d.routines[i].enabled = d.routines[i].enabled === false;
      this.ui.saveState = null;
      this.ui.render();
    } else if (act === "rt-cancel") this.close();
    else if (act === "rt-save") this.save();
    else if (!f) return false;
    else if (act === "rt-seg") {
      if (el.dataset.key === "trigger") f.trigger.type = el.dataset.value;
      else this._setAction(el.dataset.value);
      this.renderDlg();
    } else if (act === "rt-op") {
      (el.dataset.path === "" ? f._device.tree : f._device.tree.items[Number(el.dataset.path)]).op = el.dataset.value;
      this.renderDlg();
    } else if (act === "rt-add-dev") {
      this.pick = { path: el.dataset.path, add: true, q: "", filter: "all", area: "" };
      this.renderDlg();
      this.load();
    } else if (act === "rt-pick") {
      this.pick = { path: el.dataset.path, add: false, q: "", filter: "all", area: "" };
      this.renderDlg();
      this.load();
    } else if (act === "rt-add-time") {
      this._list(el.dataset.path).push({ kind: "time", from: "22:00", to: "06:00", days: [] });
      this.renderDlg();
    } else if (act === "rt-add-group") {
      f._device.tree.items.push({ op: "and", items: [] });
      this.renderDlg();
    } else if (act === "rt-del-leaf") {
      const parts = el.dataset.path.split(".").map(Number);
      if (parts.length === 1) f._device.tree.items.splice(parts[0], 1);
      else f._device.tree.items[parts[0]].items.splice(parts[1], 1);
      this.renderDlg();
    } else if (act === "rt-lday") {
      const leaf = this._node(el.dataset.path);
      const day = Number(el.dataset.day);
      leaf.days = leaf.days.includes(day) ? leaf.days.filter((x) => x !== day) : [...leaf.days, day].sort((a, b) => a - b);
      this.renderDlg();
    } else if (act === "rt-day") {
      const t = f._times[i];
      const day = Number(el.dataset.day);
      t.days = t.days.includes(day) ? t.days.filter((x) => x !== day) : [...t.days, day].sort((a, b) => a - b);
      this.renderDlg();
    } else if (act === "rt-add-timerow") {
      f._times.push({ time: "08:00", days: [0, 1, 2, 3, 4] });
      this.renderDlg();
    } else if (act === "rt-del-time") {
      f._times.splice(i, 1);
      this.renderDlg();
    } else if (act === "rt-st") {
      const s = el.dataset.value;
      f.states = f.states.includes(s) ? f.states.filter((x) => x !== s) : [...f.states, s];
      this.renderDlg();
    } else if (act === "rt-am") {
      const m = el.dataset.value;
      const cur = this._armedModes();
      f.armed_modes = cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m];
      this.renderDlg();
    } else if (act === "rt-unsafe") {
      f.unsafe = !f.unsafe;
      // Ohne Bestätigung bleibt nur "Anlage deaktiviert" (Entscheid des Nutzers)
      if (!f.unsafe) f.states = ["disarmed"];
      this.renderDlg();
    } else if (act === "rt-filter") {
      this.pick.filter = el.dataset.value;
      this.renderDlg();
    } else if (act === "rt-q-clear") {
      this.pick.q = "";
      this.renderDlg();
      this.dlg.querySelector('[data-sys="rt-q"]')?.focus();
    } else if (act === "rt-pick-back") {
      this.pick = null;
      this.renderDlg();
    } else if (act === "rt-choose") this._choose(el.dataset.id);
    else return false;
    return true;
  }

  // Wechsel des Ziels: Scharfschalten gilt nie in der Eingangsverzögerung und im Alarm
  _setAction(action) {
    const f = this.form;
    f.action = action;
    if (action !== "off") {
      f.states = f.states.filter((s) => !ALARM_STATES.includes(s));
    }
  }

  _choose(id) {
    const e = this.ents?.byId[id];
    const states = e?.states || [];
    const list = this.pick.add ? this._list(this.pick.path) : null;
    const event = id.startsWith("event.");
    const fresh = event ? { kind: "event", entity_id: id, event_type: states[0] || "" } : { kind: "state", entity_id: id, state: states[0] || "" };
    if (list) list.push(fresh);
    else {
      // Gerät gewechselt (auch von Zustand zu Taste): Art und Wert passen sich an
      const leaf = this._node(this.pick.path);
      const keep = (leaf.kind === "event" ? leaf.event_type : leaf.state);
      for (const k of ["state", "event_type"]) delete leaf[k];
      Object.assign(leaf, fresh);
      if (states.includes(keep) && leaf.kind === (event ? "event" : "state")) leaf[event ? "event_type" : "state"] = keep;
    }
    this.pick = null;
    this.renderDlg();
  }

  onInput(el) {
    const act = el.dataset.sys;
    const f = this.form;
    if (act === "rt-search") {
      // Nur die Zeilen neu zeichnen: das Suchfeld behält Fokus und Schreibmarke
      this.q = el.value;
      const dlg = this.listDlg;
      dlg.querySelector('[data-sys="rt-search-clear"]').hidden = !this.q;
      dlg.querySelector(".ag-rtrows").innerHTML = this._rowsHtml();
      return true;
    }
    if (!f || !act?.startsWith("rt-")) return false;
    if (act === "rt-q") {
      this.pick.q = el.value;
      this.dlg.querySelector("[data-sys-list]").innerHTML = this.pickList();
      this.dlg.querySelector('[data-sys="rt-q-clear"]').hidden = !el.value;
    } else if (act === "rt-area") {
      this.pick.area = el.value;
      this.dlg.querySelector("[data-sys-list]").innerHTML = this.pickList();
    } else if (act === "rt-name") {
      f.name = el.value;
      f._nameTouched = true;
      this._refresh();
    } else if (act === "rt-time") {
      f._times[Number(el.dataset.index)].time = el.value;
      this._refresh();
    } else if (act === "rt-from" || act === "rt-to") {
      this._node(el.dataset.path)[act === "rt-from" ? "from" : "to"] = el.value;
      this._refresh();
    } else if (act === "rt-state") {
      const node = this._node(el.dataset.path);
      node[node.kind === "event" ? "event_type" : "state"] = el.value;
      this._refresh(); // die Vorschau des Ablaufs folgt der Wahl wie bei jedem anderen Feld (Review 2026-12-14, PCONF-7)
    } else if (act === "rt-hold") {
      f._device.hold = el.value === "" ? NaN : Number(el.value);
      this._refresh();
    } else return false;
    return true;
  }

  // Beim Tippen nicht neu aufbauen (der Cursor bliebe nicht stehen): nur Meldung und Speichern-Knopf nachführen
  _refresh() {
    const dlg = this.dlg;
    if (this.form) this.form._touched = true; // ab der ersten Änderung zeigt das Formular, was noch fehlt
    const html = this.editorHtml();
    const tmp = document.createElement("div");
    tmp.innerHTML = html;
    const err = dlg.querySelector(".ag-dlg-err");
    const fresh = tmp.querySelector(".ag-dlg-err");
    if (err && fresh) {
      err.textContent = fresh.textContent;
      err.classList.toggle("show", fresh.classList.contains("show"));
    }
    // Die Vorschau folgt dem Tippen (Name der Zeit, Haltezeit)
    const flow = dlg.querySelector(".ag-fl"), freshFlow = tmp.querySelector(".ag-fl");
    if (flow && freshFlow) flow.innerHTML = freshFlow.innerHTML;
    const save = dlg.querySelector('[data-sys="rt-save"]');
    if (save) save.disabled = this.problems().length > 0;
    // Rahmen der Felder: ungültig rot
    dlg.querySelectorAll("input.ag-time, input.ag-rtname").forEach((n, k) => {
      const freshNode = tmp.querySelectorAll("input.ag-time, input.ag-rtname")[k];
      if (freshNode) n.classList.toggle("bad", freshNode.classList.contains("bad"));
    });
    const num = dlg.querySelector(".ag-rthold .ag-num");
    if (num) num.classList.toggle("bad", this.problems().includes("hold"));
  }
}
