// Konfiguration › Sensoren: Raster (Zonen je Modus, Eingangsverzögerung) mit Ziehen über Felder, Seitenblatt mit den
// Optionen pro Sensor (Herkunft: Voreinstellung der Sensorart oder eigener Wert) und Fenster "Voreinstellungen".
// Änderungen sind ein Entwurf mit "Abbrechen" und "Speichern" (Regel aus ha-device-panel).

const V = new URL(import.meta.url).search;
const { ic, esc, txt, fmtDur, isCamera, DC, MODE_KEY, MODE_ICON, OPTIONS, TYPES, DEFAULT_PRESETS, errText, sensorKind, sensorFilters, sensorArt, lockView, optionShown, perModeIcon, matchQuery, searchField, iconTitle, chapter } = await import(`./common.js${V}`);
const { loaderHtml, loaderStart } = await import(`./loader.js${V}`);

const ALL_MODES = ["home", "away", "night"];
const ALIAS_MAX = 80; // wie der Server (MAX_DISPLAY_NAME)
const SCOPES = [...ALL_MODES, "always"]; // Bereiche mit eigenen Werten: die Modi und der Reiter "Immer aktiv" (deaktivierter Zustand)
// "Immer aktiv" selbst hängt nie an einem Modus: sein Wert steht immer im Bereich "always"
// Schalter "Immer aktiv ignorieren" (1.4.0): nur für Sensoren mit "Immer aktiv", die zugleich in der Zone des scharfen Modus stehen; Standard aus.
// Keine Voreinstellung der Sensorart, darum nicht in OPTIONS (die auch die Voreinstellungen füllt)
// Schalter "Scharf in <Modus>: nur <Modus> zählt"; Name und Erklärung entstehen im Blatt (sie nennen den Modus und die Stellung)
const ALWAYS_OFF = { key: "always_off", icon: "shieldOff" };
// Voreinstellungen je Sensorart ohne "Immer aktiv" (seit 1.93.0, Wunsch des Nutzers 2026-11-26): das ist ein Modus und wird beim Sensor gewählt (Reiter
// "Immer aktiv"), nicht je Art. Ein vorhandener Wert der Voreinstellung (Rauch, Wasser, Gas) bleibt unverändert bestehen und gilt weiter (auch "Auf Sensoren anwenden" vergleicht eigene Werte damit).
const PRESET_OPTIONS = OPTIONS.filter((o) => o.key !== "always");
const scopeOf = (key, mode) => (key === "always" ? "always" : mode);

export class SensorsUi {
  constructor(host) {
    this.host = host;
    this.q = "";
    this.filter = "all";
    this.draft = null;
    this.saveState = null;
    this.saving = false;
    this.detail = null; // Sensor im Seitenblatt
    this.paint = null;
    this.skipClick = false;
    this.presetDraft = null;
    this.mtab = "home"; // Ansicht: gewählter Modus (nur mit eingeschaltetem Schalter)
  }

  _t(key, vars) {
    return this.host._t(key, vars);
  }

  get system() {
    return this.host._system();
  }

  get presets() {
    return this.host._data?.presets || DEFAULT_PRESETS;
  }

  modes(s = this.system) {
    return s?.modes || ["home", "away"];
  }

  // ----- Entwurf -----

  ensureDraft() {
    const s = this.system;
    if (!s) return null;
    if (!this.draft || this.draft.entry !== s.entry_id) {
      this.draft = {
        entry: s.entry_id,
        // Abgeschaltete Modi mit ihrem gespeicherten Stand (zones_off): sie gehen beim Speichern unverändert mit (Review LOG-31)
        zones: Object.fromEntries(ALL_MODES.map((m) => [m, new Set(s.zones?.[m] || s.zones_off?.[m] || [])])),
        entrySensors: new Set(s.entry_sensors || []),
        // Liste der Konfiguration: Auswahl des Nutzers plus alles, was schon in einer Zone steht oder eigene Werte hat
        sensors: new Set(this.baseSensors(s)),
        // Messwert-Sensoren der Überwachung (1.48.0): eigene Liste, ohne Zonen und Optionen des Alarms
        monitorSensors: new Set(s.monitor_sensors || []),
        // Schlösser (1.149.0): eigene Liste, reine Anzeige, ohne Zonen und Optionen des Alarms
        locks: new Set(s.locks || []),
        opts: JSON.parse(JSON.stringify(s.sensor_options || {})),
        // Einstellungen pro Modus: Schalter und eigene Werte je Modus (nur Abweichungen von den Werten für alle Modi)
        perMode: Boolean(s.per_mode_sensors),
        modeOpts: JSON.parse(JSON.stringify(s.sensor_modes || {})),
      };
    }
    return this.draft;
  }

  baseSensors(s) {
    return [...new Set([...(s.sensors || []), ...Object.values(s.zones || {}).flat(), ...Object.keys(s.sensor_options || {}), ...Object.values(s.sensor_modes || {}).flatMap((m) => Object.keys(m))])];
  }

  reset() {
    this.draft = null;
    this.pick = null;
    this.saveState = null;
    this.detail = null;
  }

  changedIds() {
    const s = this.system;
    const d = this.draft;
    if (!s || !d || d.entry !== s.entry_id) return new Set();
    const out = new Set();
    for (const m of this.modes(s)) {
      const base = new Set(s.zones?.[m] || []);
      for (const id of d.zones[m]) if (!base.has(id)) out.add(id);
      for (const id of base) if (!d.zones[m].has(id)) out.add(id);
    }
    const baseList = new Set(this.baseSensors(s));
    for (const id of d.sensors) if (!baseList.has(id)) out.add(id);
    for (const id of baseList) if (!d.sensors.has(id)) out.add(id);
    const baseEntry = new Set(s.entry_sensors || []);
    for (const id of d.entrySensors) if (!baseEntry.has(id)) out.add(id);
    for (const id of baseEntry) if (!d.entrySensors.has(id)) out.add(id);
    const baseMon = new Set(s.monitor_sensors || []);
    for (const id of d.monitorSensors) if (!baseMon.has(id)) out.add(id);
    for (const id of baseMon) if (!d.monitorSensors.has(id)) out.add(id);
    const baseLocks = new Set(s.locks || []);
    for (const id of d.locks) if (!baseLocks.has(id)) out.add(id);
    for (const id of baseLocks) if (!d.locks.has(id)) out.add(id);
    const baseOpts = s.sensor_options || {};
    for (const id of new Set([...Object.keys(baseOpts), ...Object.keys(d.opts)])) {
      if (JSON.stringify(sortKeys(baseOpts[id] || {})) !== JSON.stringify(sortKeys(d.opts[id] || {}))) out.add(id);
    }
    const baseModes = s.sensor_modes || {};
    for (const m of SCOPES) {
      for (const id of new Set([...Object.keys(baseModes[m] || {}), ...Object.keys(d.modeOpts[m] || {})])) {
        if (JSON.stringify(sortKeys((baseModes[m] || {})[id] || {})) !== JSON.stringify(sortKeys((d.modeOpts[m] || {})[id] || {}))) out.add(id);
      }
    }
    return out;
  }

  dirtyCount() {
    const s = this.system;
    const d = this.draft;
    const n = this.changedIds().size;
    // Der Schalter "Einstellungen pro Modus" zählt als eigene Änderung
    return n + (s && d && d.entry === s.entry_id && d.perMode !== Boolean(s.per_mode_sensors) ? 1 : 0);
  }

  // "Überwachung" insgesamt an (Anlage › Modi, Standard aus): nur dann stehen die Messwert-Sensoren in der Liste und im Fenster "+"
  get monitorOn() {
    return this.system?.monitor_enabled === true;
  }

  // "Immer aktiv" insgesamt an (Anlage › Modi): sonst entfallen Reiter, Spalte und Option in der Ansicht, die Werte bleiben gespeichert
  get alwaysOn() {
    return this.system?.always_enabled !== false;
  }

  // Modus der Ansicht: nur mit eingeschaltetem Schalter (der gewählte Reiter), sonst gelten die Werte für alle Modi
  activeMode() {
    return this.draft?.perMode ? this.mtab : null;
  }

  // Bereich der Werte im Blatt eines Sensors: der gewählte Reiter. Ist der Sensor "Immer aktiv" und steht nicht in der Zone dieses Modus,
  // hätten Werte des Modus keine Wirkung: dann gilt der Bereich "Immer aktiv" (in jedem Zustand der Anlage)
  sheetMode(id) {
    const m = this.activeMode();
    if (!m || m === "always") return m;
    return this.alwaysOn && this.eff(id, "always", "always") && !this.draft.zones[m]?.has(id) ? "always" : m;
  }

  preset(id) {
    return this.presets[this.host._sensor(id).type || "other"] || [];
  }

  // Wirksamer Wert: eigener Wert, sonst Voreinstellung der Sensorart
  eff(id, key, mode = null) {
    if (mode) {
      const m = this.draft?.modeOpts[scopeOf(key, mode)]?.[id]?.[key];
      if (m !== undefined) return m;
    }
    // Schalter "Eingangsverzögerung" (je Modus seit 2.47.1): der Wert für alle Modi steht in der Liste der Eingangssensoren, nie in den Optionen
    if (key === "entry") return Boolean(this.draft?.entrySensors.has(id));
    const own = this.draft?.opts[id]?.[key];
    // "Scharf: nur der Modus zählt" ist ohne eigenen Wert an (wie der Server, controller.only_mode); alles andere folgt der Sensorart
    return own !== undefined ? own : key === "always_off" ? true : this.preset(id).includes(key);
  }

  own(id, key, mode = null) {
    return mode ? this.draft?.modeOpts[scopeOf(key, mode)]?.[id]?.[key] !== undefined : this.draft?.opts[id]?.[key] !== undefined;
  }

  // Eigenen Wert eines Modus setzen; entspricht er dem Wert für alle Modi, entfällt er (der Modus folgt dann späteren Änderungen mit)
  setModeOption(mode, id, key, value) {
    mode = scopeOf(key, mode);
    const d = this.ensureDraft();
    const per = { ...(d.modeOpts[mode] || {}) };
    const opts = { ...(per[id] || {}) };
    if (value === this.eff(id, key)) delete opts[key];
    else opts[key] = value;
    if (Object.keys(opts).length) per[id] = opts;
    else delete per[id];
    if (Object.keys(per).length) d.modeOpts[mode] = per;
    else delete d.modeOpts[mode];
    this.saveState = null;
  }

  resetModeOption(mode, id, key) {
    mode = scopeOf(key, mode);
    const d = this.ensureDraft();
    const opts = d.modeOpts[mode]?.[id];
    if (!opts) return;
    delete opts[key];
    if (!Object.keys(opts).length) delete d.modeOpts[mode][id];
    if (!Object.keys(d.modeOpts[mode]).length) delete d.modeOpts[mode];
    this.saveState = null;
  }

  inActive(id) {
    const d = this.draft;
    return this.modes().some((m) => d.zones[m].has(id));
  }

  setZone(id, mode, value) {
    const d = this.ensureDraft();
    if (!d) return;
    if (value) d.zones[mode].add(id);
    else d.zones[mode].delete(id);
    // Wer in keiner aktiven Zone mehr ist, verliert die Eingangsverzögerung (sonst lehnt der Server ab)
    if (!this.inActive(id)) d.entrySensors.delete(id);
    this.saveState = null;
  }

  // Eigene Eingangsverzögerung (Zahl, kein Schalter): wirksam ist der Wert des Modus (Reiter), dann der des Sensors, sonst der Wert der Anlage
  delayValue(id, mode = null) {
    const own = (mode ? this.draft?.modeOpts[mode]?.[id]?.entry_delay : undefined) ?? this.draft?.opts[id]?.entry_delay;
    if (own !== undefined) return own;
    const ms = this.system?.mode_settings || {};
    const m = mode || this.modes().find((x) => ms[x]) || "home";
    return ms[m]?.entry_delay ?? 30;
  }

  // value null: eigener Wert entfällt; mit Modus gilt er nur für diesen Modus (Reiter)
  setDelay(id, mode, value) {
    const d = this.ensureDraft();
    const per = mode ? { ...(d.modeOpts[mode] || {}) } : d.opts;
    const opts = { ...(per[id] || {}) };
    if (value === null) delete opts.entry_delay;
    else opts.entry_delay = value;
    if (Object.keys(opts).length) per[id] = opts;
    else delete per[id];
    if (mode) {
      if (Object.keys(per).length) d.modeOpts[mode] = per;
      else delete d.modeOpts[mode];
    }
    this.saveState = null;
  }

  // Assistent: dort gibt es keine Reiter der Modi, der Schalter gilt für alle; eigene Werte je Modus fallen weg, sonst bliebe er ohne Wirkung
  entryAny(id) {
    return this.draft?.perMode ? this.modes().some((m) => this.entryOn(id, m)) : this.eff(id, "entry");
  }

  setEntryAll(id, value) {
    const d = this.ensureDraft();
    if (value) d.entrySensors.add(id);
    else d.entrySensors.delete(id);
    if (d.perMode) for (const m of ALL_MODES) this.resetModeOption(m, id, "entry");
    this.saveState = null;
  }

  setOption(id, key, value) {
    const d = this.ensureDraft();
    const opts = { ...(d.opts[id] || {}) };
    // Gleich wie die Voreinstellung: kein eigener Wert (bleibt so bei geänderter Voreinstellung mit).
    // "Scharf: nur der Modus zählt" hat keine Voreinstellung der Sensorart, sein Standard ist an
    if (value === (key === "always_off" ? true : this.preset(id).includes(key))) delete opts[key];
    else opts[key] = value;
    if (Object.keys(opts).length) d.opts[id] = opts;
    else delete d.opts[id];
    this.saveState = null;
  }

  resetOption(id, key) {
    const d = this.ensureDraft();
    if (!d.opts[id]) return;
    delete d.opts[id][key];
    if (!Object.keys(d.opts[id]).length) delete d.opts[id];
    this.saveState = null;
  }

  // ----- Zeilen -----

  // Nur Sensoren, die der Nutzer für diese Anlage gewählt hat (Plus); sonst wäre alles drin, was HA kennt.
  // Messwerte stehen nur bei eingeschalteter Überwachung in der Liste (ihre Wahl bleibt sonst gespeichert).
  _chosen() {
    const d = this.ensureDraft();
    if (!d) return [];
    return Object.entries(this.host._known()).filter(([id, info]) => (info.kind === "value" ? this.monitorOn && d.monitorSensors.has(id) : info.type === "lock" ? d.locks.has(id) : d.sensors.has(id)));
  }

  // Pillen der Liste: nur Arten, die in der Liste vorkommen; fällt die gewählte weg, gilt "Alle"
  _filters() {
    const shown = sensorFilters(this._chosen().map(([, info]) => info));
    if (!shown.some(([k]) => k === this.filter)) this.filter = "all";
    return shown.map(([k, label]) => `<button class="ag-chip ${this.filter === k ? "on" : ""}" data-sen="filter" data-filter="${k}">${esc(this._t(label))}</button>`).join("");
  }

  rows() {
    const h = this.host;
    const q = this.q.trim().toLowerCase();
    // Im Schritt "Zuordnung" des Assistenten fehlen die Schlösser (1.163.0): sie gehören zu keinem Modus, gesperrte Kästchen würden nur verwirren
    const zonesStep = Boolean(h.wizard?.active && h.wizard.step === "zones");
    return this._chosen()
      .filter(([id, info]) => {
        if (zonesStep && info.type === "lock") return false;
        if (this.filter !== "all" && sensorKind(info) !== this.filter) return false;
        if (!q) return true;
        return [h._name(id), id, info.area, info.integration].some((v) => String(v || "").toLowerCase().includes(q));
      })
      .map(([id, info]) => ({ id, info, name: h._name(id), area: info.area || this._t("noArea") }))
      // "Ohne Bereich" ans Ende, sonst alphabetisch nach Bereich und Name
      .sort((a, b) => Number(!a.info.area) - Number(!b.info.area) || a.area.localeCompare(b.area) || a.name.localeCompare(b.name));
  }

  // ----- Darstellung -----

  html() {
    const narrow = this.host.hasAttribute("narrow");
    // Die Pillen zeichnet render() nach (.ag-senfilters): neue Sensoren bringen neue Arten mit
    const filters = `<span class="ag-senfilters">${this._filters()}</span>`;
    return `<div class="ag-tools">
        <label class="list-search">${ic("search", 18)}<input type="search" data-sen="search" placeholder="${esc(this._t("search"))}" value="${esc(this.q)}" aria-label="${esc(this._t("search"))}">
          <button class="ag-clear" data-sen="clear" aria-label="${esc(this._t("clearSearch"))}" ${this.q ? "" : "hidden"}>${ic("close", 16)}</button></label>
        ${filters}<span class="ag-grow"></span>${narrow ? "" : `<span class="ag-hint">${ic("hand", 16)}${esc(this._t("dragHint"))}</span>`}
        <button class="ag-btn primary" data-sen="add">${ic("plus", 18)}${esc(this._t("addSensors"))}</button>
        <button class="ag-btn ag-toolbtn" data-sen="presets">${ic("tune", 18)}${esc(this._t("presets"))}</button></div>
      <div class="ag-pmstick"><div class="ag-pmbar"></div></div>
      <div class="ag-sen-layout"><div class="ag-gbody"></div><div class="ag-side"></div></div><div class="ag-foot"></div>`;
  }

  render() {
    const view = this.host._view;
    const body = view?.querySelector(".ag-gbody");
    if (!body || !this.ensureDraft()) return;
    const pills = view.querySelector(".ag-senfilters");
    if (pills) this.host._setHtml(pills, this._filters());
    const rows = this.rows();
    // Nach dem Speichern sofort ohne Markierung (die neuen Daten kommen erst mit dem Neuladen der Anlage)
    const changed = this.host._isSaved(this) ? new Set() : this.changedIds();
    this.renderModeBar();
    if (!rows.length) {
      const none = !this.draft.sensors.size && !this.draft.locks.size && !(this.monitorOn && this.draft.monitorSensors.size);
      this.host._setHtml(body, `<div class="ag-card ag-empty"><span class="ag-t2">${esc(this._t(none ? "noSensorsChosen" : "noSensors"))}</span>${none ? `<button class="ag-btn primary" data-sen="add">${ic("plus", 18)}${esc(this._t("addSensors"))}</button>` : ""}</div>`);
    }
    else this.host._setHtml(body, this._table(rows, changed));
    this.renderSide();
    this.renderFoot();
    this.host._stickySync();
  }

  // Schalter "Einstellungen pro Modus"; nur wenn er an ist, erscheinen die Reiter der Modi (der erste ist gewählt)
  renderModeBar() {
    const h = this.host;
    const bar = h._view?.querySelector(".ag-pmbar");
    const d = this.draft;
    if (!bar || !d) return;
    const modes = this.modes().filter((m) => ALL_MODES.includes(m));
    if (d.perMode && !modes.includes(this.mtab) && !(this.mtab === "always" && this.alwaysOn)) this.mtab = modes[0] || "home";
    // Reiter der Modi und "Immer aktiv" (Rauch, Wasser, Gas: gilt auch bei deaktivierter Anlage), jeder mit allen Einstellungen für sich
    const tabs = d.perMode ? h._segHtml("sen-mode", [...modes.map((m) => [`mt:${m}`, this._t(MODE_KEY[m]), MODE_ICON[m]]), ...(this.alwaysOn ? [["mt:always", this._t("wfAlways"), "flash"]] : [])], `mt:${this.mtab}`, "data-sen", "small ag-modeseg") : "";
    h._setHtml(bar, `<div class="ag-pmsw">${perModeIcon(d.perMode)}<button class="ag-toggle ${d.perMode ? "on" : ""}" data-sen="permode" role="switch" aria-checked="${d.perMode}" aria-label="${esc(this._t("senPerMode"))}"></button>
      <div class="ag-settx"><b>${esc(this._t("senPerMode"))}</b><small>${txt(this._t(d.perMode ? "senPerModeOn" : "senPerModeHint"))}</small></div></div>${tabs}
      ${d.perMode ? `<div class="ag-pmscope" style="flex-basis:100%;margin:0">${ic(this.mtab === "always" ? "flash" : MODE_ICON[this.mtab], 18)}${esc(this._t(this.mtab === "always" ? "pmScopeAlways" : "pmScope", { mode: this._t(MODE_KEY[this.mtab] || "wfAlways") }))}</div>` : ""}`);
    h._placePills();
  }

  _bits(r) {
    const h = this.host;
    const st = h._state(r.id)?.state;
    const [icon, label] = DC[r.info.device_class] || [r.info.kind === "value" ? "gauge" : "sensor", "dcOther"];
    const cls = r.info.missing ? "missing" : st === "on" ? "open" : "";
    if (r.info.type === "lock") {
      // Schloss (1.149.0): Art und Zustand; keine Optionen des Alarms
      const lv = lockView(st);
      const b = h._battery(r.id);
      const batt = b === null ? `<span class="ag-batt">${r.info.battery ? "–" : esc(this._t("mains"))}</span>` : `<span class="ag-batt ${b < this.host._lowBattery() ? "low" : ""}">${b} %</span>`;
      return { av: `<span class="ag-av ${r.info.missing ? "missing" : lv.open ? "open" : ""}">${ic(r.info.missing ? "offline" : lv.icon, 18)}</span>`, sub: r.info.missing ? this._t("missing") : [this._t("typeLock"), this._t(lv.text)].join(" · "), batt, ownDot: "" };
    }
    if (r.info.kind === "value") {
      // Messwert: Art und aktueller Wert; keine Optionen des Alarms
      const unit = h._state(r.id)?.attributes?.unit_of_measurement || r.info.unit || "";
      const now = st === undefined || ["unavailable", "unknown"].includes(st) ? "–" : `${st} ${unit}`.trim();
      const b = h._battery(r.id);
      const batt = b === null ? `<span class="ag-batt">${r.info.battery ? "–" : esc(this._t("mains"))}</span>` : `<span class="ag-batt ${b < this.host._lowBattery() ? "low" : ""}">${b} %</span>`;
      return { av: `<span class="ag-av ${r.info.missing ? "missing" : ""}">${ic(r.info.missing ? "offline" : icon, 18)}</span>`, sub: r.info.missing ? this._t("missing") : [this._t(label), now].join(" · "), batt, ownDot: "" };
    }
    // Im Reiter eines Modus zeigt die Zeile die dort wirksamen Werte (wie das Blatt), sonst die Werte für alle Modi
    const mode = this.activeMode();
    const active = [
      ...(this.entryOn(r.id, mode) ? [this._t("optEntryShort")] : []),
      ...OPTIONS.filter((o) => o.short && this.eff(r.id, o.key, mode) && optionShown(o, r.info.type, (k) => this.eff(r.id, k, mode))).map((o) => this._t(o.short)),
    ];
    const sub = r.info.missing ? this._t("missing") : [this._t(label), ...active].join(" · ");
    const b = h._battery(r.id);
    const batt = b === null ? `<span class="ag-batt">${r.info.battery ? "–" : esc(this._t("mains"))}</span>` : `<span class="ag-batt ${b < this.host._lowBattery() ? "low" : ""}">${b} %</span>`;
    const ownDot = this.draft.opts[r.id] ? `<span class="ag-owndot" title="${esc(this._t("originOwn"))}"></span>` : "";
    return { av: `<span class="ag-av ${cls}">${ic(r.info.missing ? "offline" : icon, 18)}</span>`, sub, batt, ownDot };
  }

  _table(rows, changed) {
    const d = this.draft;
    const modes = this.modes();
    const cur = this.activeMode(); // gewählter Modus (nur mit Schalter): seine Spalten sind hervorgehoben
    // Handy: dieselbe Tabelle mit den Kästchen, kompakt (Symbole statt Namen in der Kopfzeile; Eingangsverzögerung und Entfernen stehen im Blatt)
    const nar = this.host.hasAttribute("narrow");
    const colHead = (m) => (nar ? `<span title="${esc(this._t(MODE_KEY[m]))}" aria-label="${esc(this._t(MODE_KEY[m]))}">${ic(MODE_ICON[m], 20)}</span>` : esc(this._t(MODE_KEY[m])));
    const head = `<tr><th>${esc(this._t("colSensor"))}</th>${modes.map((m) => `<th class="z ${m === cur ? "cur" : ""}">${colHead(m)}<button class="ag-allbtn" data-sen="all" data-mode="${m}">${esc(this._t("all"))}</button></th>`).join("")}
      ${this.alwaysOn ? `<th class="z ${cur === "always" ? "cur" : ""}">${nar ? `<span title="${esc(this._t("optAlways"))}" aria-label="${esc(this._t("optAlways"))}">${ic("flash", 20)}</span>` : esc(this._t("optAlways"))}</th>` : ""}${nar ? "" : `<th class="z">${esc(this._t("colEntry"))}</th>`}<th></th></tr>`;
    let area = null;
    const body = [];
    for (const r of rows) {
      if (r.area !== area) {
        area = r.area;
        body.push(`<tr class="grp"><td colspan="${modes.length + (nar ? 3 : 4) - (this.alwaysOn ? 0 : 1)}">${esc(area)} · ${rows.filter((x) => x.area === area).length}</td></tr>`);
      }
      const bits = this._bits(r);
      body.push(`<tr class="ag-clickrow ${changed.has(r.id) ? "changed" : ""} ${this.detail === r.id ? "sel" : ""}" data-row="${esc(r.id)}"><td><div class="ag-nm">${nar ? "" : bits.av}<div>${esc(r.name)}${bits.ownDot}<small>${txt(bits.sub)}</small></div></div></td>
        ${modes.map((m) => {
          if (this._passive(r.info)) return `<td class="z ${m === cur ? "cur" : ""}">${this._offBox(r.info)}</td>`;
          const on = d.zones[m].has(r.id);
          return `<td class="z ${m === cur ? "cur" : ""}"><button class="ag-box ${on ? "on" : ""}" data-box data-mode="${m}" data-ent="${esc(r.id)}" role="checkbox" aria-checked="${on}" aria-label="${esc(`${r.name}: ${this._t(MODE_KEY[m])}`)}">${on ? ic("check", 18) : ""}</button></td>`;
        }).join("")}
        ${this.alwaysOn ? `<td class="z ${cur === "always" ? "cur" : ""}">${this._passive(r.info) ? this._offBox(r.info) : this._alwaysBox(r)}</td>` : ""}${nar ? "" : `<td class="z">${this._passive(r.info) ? this._offToggle(r.info) : this._entryToggle(r)}</td>`}
        <td class="ag-acts"><div class="ag-wf-btns ag-senbtns">${nar ? "" : `<button class="ag-iconbtn" data-sen="remove" data-ent="${esc(r.id)}" aria-label="${esc(`${r.name}: ${this._t("removeSensor")}`)}" title="${esc(this._t("removeSensor"))}">${ic("trash", 18)}</button>`}<button class="ag-iconbtn" data-sen="detail" data-ent="${esc(r.id)}" aria-label="${esc(`${r.name}: ${this._t("editSensor")}`)}" title="${esc(this._t("editSensor"))}">${ic("pencil", 18)}</button></div></td></tr>`);
    }
    return `<div class="ag-card ag-table-wrap ag-stickwrap"><table class="ag-table">${head}${body.join("")}</table></div>`;
  }

  // Messwerte gehören nie in eine Zone, sind nie "Immer aktiv" und haben keine Eingangsverzögerung: ausgegraut, nicht bedienbar (Vorgabe des Nutzers, 2026-11-16)
  // Dasselbe gilt für Schlösser (1.149.0): reine Anzeige
  _passive(info) {
    return info?.kind === "value" || info?.type === "lock";
  }

  _offBox(info) {
    return `<span class="ag-box dis" aria-disabled="true" role="presentation" title="${esc(this._t(info?.type === "lock" ? "lockOnlyHint" : "measureOnlyHint"))}"></span>`;
  }

  _offToggle(info) {
    return `<button class="ag-toggle" disabled aria-disabled="true" tabindex="-1" aria-label="${esc(this._t("colEntry"))}" title="${esc(this._t(info?.type === "lock" ? "lockOnlyHint" : "measureOnlyHint"))}"></button>`;
  }

  // "Immer aktiv" (Rauch, Wasser, Gas lösen auch bei deaktivierter Anlage aus) als Kästchen in der Übersicht: wirksamer Wert, eigener Wert ist ein Punkt
  _alwaysBox(r) {
    const mode = this.activeMode() ? "always" : null;
    const on = this.eff(r.id, "always", mode);
    const own = mode ? this.own(r.id, "always", mode) : false;
    return `<button class="ag-box ${on ? "on" : ""} ${own ? "own" : ""}" data-sen="${mode ? "mopt" : "opt"}" ${mode ? `data-mode="${mode}"` : ""} data-key="always" data-ent="${esc(r.id)}" role="checkbox" aria-checked="${on}" aria-label="${esc(`${r.name}: ${this._t("optAlways")}`)}" title="${esc(this._t("optAlwaysHint"))}">${on ? ic("check", 18) : ""}</button>`;
  }

  // Eingangsverzögerung im gewählten Reiter (ohne Reiter: für alle Modi): im Modus nur, wenn der Sensor in dessen Zone steht; "Immer aktiv" löst sofort aus
  entryCan(id, mode = null) {
    return mode === "always" ? false : mode ? Boolean(this.draft?.zones[mode]?.has(id)) : this.inActive(id);
  }

  entryOn(id, mode = null) {
    return mode ? this.entryCan(id, mode) && this.eff(id, "entry", mode) : this.eff(id, "entry");
  }

  _entryHint(id, mode) {
    return this._t(mode === "always" ? "entryHintAlways" : mode ? "entryHintMode" : "entryHint", mode ? { mode: this._t(MODE_KEY[mode] || "wfAlways") } : undefined);
  }

  _entryToggle(r, mode = this.activeMode()) {
    const on = this.entryOn(r.id, mode);
    return `<button class="ag-toggle ${on ? "on" : ""}" data-sen="entry" ${mode ? `data-mode="${mode}"` : ""} data-ent="${esc(r.id)}" role="switch" aria-checked="${on}" aria-label="${esc(`${r.name}: ${this._t("colEntry")}`)}" ${this.entryCan(r.id, mode) ? "" : `disabled title="${esc(this._entryHint(r.id, mode))}"`}></button>`;
  }

  // Rahmen "Diese Einstellungen gelten …": sagt für diesen Sensor genau, wann die gezeigten Einstellungen greifen.
  // Bereich "Immer aktiv": deaktiviert und scharf in allen Modi, ausser dort, wo der Sensor in der Zone steht und nur der Modus zählt.
  // Bereich eines Modus: scharf in diesem Modus. Ohne "Einstellungen pro Modus": überall, wo der Sensor gilt.
  _scopeBanner(id, mode) {
    const d = this.draft;
    const pm = Boolean(d?.perMode);
    const modes = this.modes();
    const name = (m) => this._t(MODE_KEY[m]);
    const list = (ms) => ms.map(name).reduce((out, n, i) => out + (i === 0 ? "" : i === ms.length - 1 ? this._t("listAnd") : ", ") + n, "");
    const always = this.alwaysOn && this.eff(id, "always", pm ? "always" : null);
    const inZone = modes.filter((m) => d.zones[m].has(id));
    const only = (m) => this.eff(id, "always_off", pm ? m : null);
    let icon = "flash";
    let big;
    const notes = [];
    if (pm && mode && mode !== "always") {
      icon = MODE_ICON[mode];
      big = this._t("scopeArmedIn", { modes: name(mode) });
      if (always) notes.push(this._t(only(mode) ? "scopeNoteAlwaysElse" : "scopeNoteAlwaysToo"));
    } else if (always) {
      const excluded = inZone.filter(only);
      const both = inZone.filter((m) => !only(m));
      const applies = modes.filter((m) => !excluded.includes(m));
      if (!excluded.length) big = this._t("pmBannerAlwaysB");
      else if (applies.length) big = this._t("scopeDisarmedAnd", { modes: list(applies) });
      else big = this._t("scopeDisarmedOnly");
      // Mit "Einstellungen pro Modus" stehen die Werte des Modus in dessen Reiter; ohne gelten dieselben Werte überall
      if (excluded.length) notes.push(this._t(pm ? "scopeNoteExcluded" : "scopeNoteExcludedAll", { modes: list(excluded) }));
      if (both.length) notes.push(this._t("scopeNoteBoth", { modes: list(both) }));
    } else {
      icon = inZone.length === 1 ? MODE_ICON[inZone[0]] : "shield";
      big = inZone.length ? this._t("scopeArmedIn", { modes: list(inZone) }) : this._t("scopeNever");
    }
    return `<div class="ag-pmbanner">${ic(icon, 24)}<div><small>${txt(this._t("pmBannerAlways"))}</small><b>${esc(big)}</b>${notes.map((n) => `<span class="ag-pmnote">${esc(n)}</span>`).join("")}</div></div>`;
  }

  // Reiter der Modi mit ungespeicherten Änderungen (für den Punkt am Reiter)
  dirtyTabs() {
    const s = this.system;
    const d = this.draft;
    if (!s || !d || d.entry !== s.entry_id) return [];
    const norm = (o) => JSON.stringify(Object.keys(o || {}).sort().map((k) => [k, Object.keys(o[k] || {}).sort().map((x) => [x, o[k][x]])]));
    const out = [];
    for (const m of [...this.modes(), "always"]) {
      const zone = m !== "always" && JSON.stringify([...(d.zones[m] || [])].sort()) !== JSON.stringify([...((s.zones || {})[m] || [])].sort());
      if (zone || norm((s.sensor_modes || {})[m]) !== norm(d.modeOpts[m])) out.push(["data-sen", `mt:${m}`]);
    }
    return out;
  }

  // Seitenblatt (Desktop rechts neben der Tabelle, Handy als Blatt von unten)
  sideHtml(id) {
    const h = this.host;
    const info = h._sensor(id);
    const [icon, label] = DC[info.device_class] || ["sensor", "dcOther"];
    const typeLabel = this._t((TYPES.find(([k]) => k === (info.type || "other")) || TYPES[5])[2]);
    const d = this.draft;
    const r = { id, name: h._name(id) };
    // Anzeigename (1.126.0): der Kopf nennt immer den Sensor, der Anzeigename steht in "" dahinter; die Zeile darunter öffnet das Fenster dazu
    const real = h._realName(id);
    const alias = h._alias(id);
    // Kopf wie die Sensoransicht (1.129.0, Variante A): Anzeigename als Titel, Name des Sensors klein darunter, Angaben als Marken
    const useAlias = Boolean(alias) && h._data?.display?.use_display_names !== false;
    const headTitle = useAlias ? alias : real;
    const headSecond = !alias ? "" : useAlias ? `<span class="ag-sv-real" data-real title="${esc(real)}">${esc(real)}</span>` : `<span class="ag-alias ag-sv-alias" data-alias>${esc(this._t("aliasQuoted", { name: alias }))}</span>`;
    const headChips = `<div class="ag-sv-meta">${[this._t(label), info.area, info.integration].filter(Boolean).map((p) => `<span class="ag-sv-mchip">${esc(p)}</span>`).join('<i aria-hidden="true"> · </i>')}</div>`;
    const aliasRow = `<div class="ag-orow ag-aliasrow"><span class="ag-oav ${alias ? "on" : ""}">${ic("label", 20)}</span><span class="ag-tgap" aria-hidden="true"></span><div class="ag-otx"><b>${esc(this._t("aliasTitle"))}</b><small data-alias-value>${txt(alias ? this._t("aliasQuoted", { name: alias }) : this._t("aliasNone"))}</small></div>
      <button type="button" class="ag-iconbtn ag-pl-round ag-aliasbtn" data-sen="alias" data-ent="${esc(id)}" title="${esc(this._t("aliasEdit"))}" aria-label="${esc(this._t("aliasEdit"))}">${ic("pencil", 18)}</button></div>`;
    if (info.type === "lock") {
      // Schloss (1.149.0): nur Anzeigename, Zustand und der Hinweis "Nur Anzeige"; keine Optionen des Alarms
      const lv = lockView(h._state(id)?.state);
      const chips = `<div class="ag-sv-meta">${[this._t("typeLock"), info.area, info.integration].filter(Boolean).map((p) => `<span class="ag-sv-mchip">${esc(p)}</span>`).join('<i aria-hidden="true"> · </i>')}</div>`;
      return `<div class="ag-side-head"><span class="ag-shield" style="width:46px;height:46px;border-radius:14px;background:var(--ag-primary-soft);color:var(--ag-primary)">${ic(lv.icon, 24)}</span>
        <div style="flex:1;min-width:0"><h3>${esc(headTitle)}</h3>${headSecond}${chips}</div>
        <button class="ag-iconbtn" data-sen="close-detail" aria-label="${esc(this._t("cancel"))}">${ic("close", 22)}</button></div>
        <div class="ag-side-body">${aliasRow}<div class="ag-label" style="margin-top:14px">${esc(this._t("lockNow"))}</div><div class="ag-measure" data-lock-state><b>${esc(info.missing ? this._t("missing") : this._t(lv.text))}</b></div>
          <div class="ag-t2 ag-small" style="margin-top:8px" data-lock-hint>${esc(this._t("lockSheetHint"))}</div>
          <button class="ag-btn ag-senremove" data-sen="remove" data-ent="${esc(id)}" style="margin-top:16px">${ic("trash", 18)}${esc(this._t("removeSensor"))}</button></div>`;
    }
    if (info.kind === "value") {
      const unit = h._state(id)?.attributes?.unit_of_measurement || info.unit || "";
      const st = h._state(id)?.state;
      const now = st === undefined || ["unavailable", "unknown"].includes(st) ? "–" : `${st} ${unit}`.trim();
      return `<div class="ag-side-head"><span class="ag-shield" style="width:46px;height:46px;border-radius:14px;background:var(--ag-primary-soft);color:var(--ag-primary)">${ic(icon === "sensor" ? "gauge" : icon, 24)}</span>
        <div style="flex:1;min-width:0"><h3>${esc(headTitle)}</h3>${headSecond}${headChips}</div>
        <button class="ag-iconbtn" data-sen="close-detail" aria-label="${esc(this._t("cancel"))}">${ic("close", 22)}</button></div>
        <div class="ag-side-body">${aliasRow}<div class="ag-label" style="margin-top:14px">${esc(this._t("measureNow"))}</div><div class="ag-measure"><b>${esc(now)}</b></div>
          <div class="ag-t2 ag-small" style="margin-top:8px">${esc(this._t("measureSheetHint"))}</div>
          <button class="ag-btn ag-senremove" data-sen="remove" data-ent="${esc(id)}" style="margin-top:16px">${ic("trash", 18)}${esc(this._t("removeSensor"))}</button></div>`;
    }
    const mode = this.sheetMode(id);
    const modeName = mode === "always" ? this._t("wfAlways") : mode ? this._t(MODE_KEY[mode]) : "";
    // Im Reiter eines Modus gilt der Schalter nur dort (2.47.1, Issue 5: bis 2.47.0 änderte er alle Modi), mit Herkunft wie die übrigen Zeilen
    const entryOn = this.entryOn(id, mode);
    const entryOrigin = !mode || !this.entryCan(id, mode) ? "" : this.own(id, "entry", mode)
      ? `<button class="ag-origin own" data-sen="reset-mopt" data-mode="${mode}" data-ent="${esc(id)}" data-key="entry">${ic("undo", 14)} ${esc(this._t("originModeOwn", { mode: modeName }))} · ${esc(this._t("resetToAll"))}</button>`
      : `<span class="ag-origin">${esc(this._t("originModeAll"))}</span>`;
    const entryRow = `<div class="ag-orow"><span class="ag-oav ${entryOn ? "on" : ""}">${ic("timer", 20)}</span><div class="ag-otx"><b>${esc(this._t("colEntry"))}</b><small>${txt(mode && !this.entryCan(id, mode) ? this._entryHint(id, mode) : this._t("optEntryHint"))}</small>${entryOrigin}</div>${this._entryToggle(r, mode)}</div>`;
    const delayRow = entryOn ? this._delayRow(id, mode) : "";
    // In den Reitern der Modi gibt es "Immer aktiv" nicht (es gilt unabhängig vom Modus und steht im Reiter "Immer aktiv")
    const alwaysOn = this.alwaysOn && this.eff(id, "always", mode);
    const showOff = alwaysOn && mode !== "always" && (mode ? d.zones[mode]?.has(id) : this.inActive(id));
    const optRow = (o) => {
      const title = o.label ?? this._t(o.name); // der Schalter "nur der Modus zählt" bringt Name und Erklärung fertig mit
      // "invert" (1.87.0): der Schalter zeigt das Gegenteil des gespeicherten Werts ("Muss geschlossen sein" = nicht "darf offen sein")
      const on = o.invert ? !this.eff(id, o.key, mode) : this.eff(id, o.key, mode);
      const own = this.own(id, o.key, mode);
      // Im Reiter eines Modus: Herkunft ist "eigener Wert für den Modus" oder der Wert für alle Modi; sonst wie bisher die Voreinstellung der Art
      const origin = mode
        ? (own
          ? `<button class="ag-origin own" data-sen="reset-mopt" data-mode="${mode}" data-ent="${esc(id)}" data-key="${o.key}">${ic("undo", 14)} ${esc(this._t("originModeOwn", { mode: modeName }))} · ${esc(this._t("resetToAll"))}</button>`
          : `<span class="ag-origin">${esc(this._t("originModeAll"))}</span>`)
        : (own
          ? `<button class="ag-origin own" data-sen="reset-opt" data-ent="${esc(id)}" data-key="${o.key}">${ic("undo", 14)} ${esc(this._t("originOwn"))} · ${esc(this._t("resetToPreset"))}</button>`
          : `<span class="ag-origin">${esc(o.key === "always_off" ? this._t("originDefaultOn") : this._t("originPreset", { type: typeLabel }))}</span>`);
      // Abhängiger Schalter (under, 1.89.0): eingerückt unter dem übergeordneten, erscheint nur, solange dieser an ist
      return `<div class="ag-orow ${o.under ? "ag-osub" : ""}"><span class="ag-oav ${on ? "on" : ""}">${ic(o.icon, 20)}</span><div class="ag-otx"><b>${esc(title)}</b><small>${txt(o.text ?? this._t(o.hint))}</small>${origin}</div>
        <button class="ag-toggle ${on ? "on" : ""}" data-sen="${mode ? "mopt" : "opt"}" ${mode ? `data-mode="${mode}"` : ""} data-ent="${esc(id)}" data-key="${o.key}" role="switch" aria-checked="${on}" aria-label="${esc(`${r.name}: ${title}`)}"></button></div>`;
    };
    // "Immer aktiv" ist eine Pille bei den Modi, darum keine eigene Zeile mehr in der Liste der Optionen
    const opts = OPTIONS.filter((o) => o.key !== "always" && optionShown(o, info.type, (k) => this.eff(id, k, mode))).map(optRow).join("");
    // Schalter "Scharf in <Modus>: nur <Modus> zählt" (Standard an): nur für einen Sensor, der "Immer aktiv" ist und in der Zone steht.
    // Name und Erklärung nennen den Modus und sagen je Stellung, was dann gilt (Einstellungen und Aktionen).
    let offBlock = "";
    if (showOff) {
      const on = this.eff(id, "always_off", mode);
      offBlock = optRow({ ...ALWAYS_OFF,
        label: mode ? this._t("optOnlyMode", { mode: modeName }) : this._t("optOnlyModeAll"),
        text: mode ? this._t(on ? "optOnlyModeOn" : "optOnlyModeOff", { mode: modeName }) : this._t(on ? "optOnlyModeAllOn" : "optOnlyModeAllOff") });
    }
    const banner = this._scopeBanner(id, mode);
    return `<div class="ag-side-head"><span class="ag-shield" style="width:46px;height:46px;border-radius:14px;background:var(--ag-primary-soft);color:var(--ag-primary)">${ic(icon, 24)}</span>
        <div style="flex:1;min-width:0"><h3>${esc(headTitle)}</h3>${headSecond}${headChips}</div>
        <button class="ag-iconbtn" data-sen="close-detail" aria-label="${esc(this._t("cancel"))}">${ic("close", 22)}</button></div>
      <div class="ag-side-body">${aliasRow}<div class="ag-label" style="margin-top:14px">${esc(this._t("behaviour"))}</div>${banner}${offBlock}${entryRow}${delayRow}${opts}
        <button class="ag-btn ag-senremove" data-sen="remove" data-ent="${esc(id)}" style="margin-top:16px">${ic("trash", 18)}${esc(this._t("removeSensor"))}</button>
        <div class="ag-t2 ag-small" style="margin-top:6px">${esc(this._t("removeSensorHint"))}</div></div>`;
  }

  // Eigene Eingangsverzögerung dieses Sensors; ohne eigenen Wert gilt die der Anlage (für den Modus)
  _delayRow(id, mode) {
    const d = this.draft;
    const ownMode = mode ? d.modeOpts[mode]?.[id]?.entry_delay !== undefined : false;
    const ownSensor = d.opts[id]?.entry_delay !== undefined;
    const val = this.delayValue(id, mode);
    const modeName = mode ? this._t(MODE_KEY[mode]) : "";
    let origin;
    if (mode && ownMode) origin = `<button class="ag-origin own" data-sen="delay-reset" data-mode="${mode}" data-ent="${esc(id)}">${ic("undo", 14)} ${esc(this._t("originModeOwn", { mode: modeName }))} · ${esc(this._t("resetToAll"))}</button>`;
    else if (ownSensor) origin = `<button class="ag-origin own" data-sen="delay-reset" data-ent="${esc(id)}">${ic("undo", 14)} ${esc(this._t("originOwn"))} · ${esc(this._t("resetToSystem"))}</button>`;
    else origin = `<span class="ag-origin">${esc(this._t("originSystem", { n: fmtDur(val) }))}</span>`;
    const own = ownMode || ownSensor;
    // Ohne Schalter: Leerraum an seiner Stelle, damit der Text in der Flucht der Zeilen mit Schalter steht (1.92.0, .ag-tgap)
    return `<div class="ag-orow"><span class="ag-oav ${own ? "on" : ""}">${ic("timer", 20)}</span><span class="ag-tgap" aria-hidden="true"></span><div class="ag-otx"><b>${esc(this._t("senDelay"))}</b><small>${txt(this._t("senDelayHint"))}</small>${origin}</div>
      <span class="ag-num"><input type="number" min="0" max="3600" step="1" inputmode="numeric" data-sen="delay" ${mode ? `data-mode="${mode}"` : ""} data-ent="${esc(id)}" value="${esc(val)}" aria-label="${esc(`${this.host._name(id)}: ${this._t("senDelay")}`)}"><span class="ag-t2">${esc(this._t("seconds"))}</span></span></div>`;
  }

  // Handy und Tablet (schmaler als 1300 px): das Blatt ist ein Fenster; breit: Blatt neben der Tabelle. Eine Stelle für alle, die es wissen müssen
  // (Review 2026-12-14, PVIEW-1: der Zuhörer "close" fragte nur "narrow", nach Escape bei mittlerer Breite sprang das Fenster wieder auf)
  sheetAsDialog() {
    return this.host.hasAttribute("narrow") || this.host.hasAttribute("medium");
  }

  renderSide() {
    const h = this.host;
    const side = h._view?.querySelector(".ag-side");
    const layout = h._view?.querySelector(".ag-sen-layout");
    const narrow = this.sheetAsDialog();
    const dlg = h._root.getElementById("ag-sheet");
    if (!side) return;
    if (!this.detail) {
      layout?.classList.remove("open");
      h._setHtml(side, "");
      if (dlg.open) dlg.close();
      return;
    }
    if (narrow) {
      h._setHtml(side, "");
      layout?.classList.remove("open");
      h._setHtml(dlg, `<div class="ag-grab"></div>${this.sideHtml(this.detail)}<div class="ag-dlg-btns" style="padding:12px 18px calc(12px + var(--ag-sbf))"><button class="ag-btn primary" data-sen="close-detail">${esc(this._t("done"))}</button></div>`);
      if (!dlg.open) dlg.showModal();
    } else {
      layout?.classList.add("open");
      h._setHtml(side, `<div class="ag-card ag-sheet">${this.sideHtml(this.detail)}</div>`);
    }
  }

  renderFoot() {
    const h = this.host;
    h._renderDots?.(); // Punkt "ungespeichert" an den Reitern
    const foot = h._view?.querySelector(".ag-foot");
    if (!foot) return;
    const n = this.dirtyCount();
    let status;
    if (this.saveState === "saved" && !n) status = `<span class="ag-saved">${ic("check", 16)} ${esc(this._t("saved"))}</span>`;
    else if (this.saveState && this.saveState !== "saved") status = `<span class="ag-err">${esc(this.saveState)}</span>`;
    else status = `<span class="ag-t2">${esc(n === 0 ? this._t("noChanges") : n === 1 ? this._t("change") : this._t("changes", { count: n }))}</span>`;
    h._setHtml(foot, `${status}<span class="ag-grow"></span><button class="ag-btn" data-sen="cancel" ${n ? "" : "disabled"}>${ic("close", 18)}${esc(this._t("cancel"))}</button>
      <button class="ag-btn primary" data-sen="save" ${n && !this.saving ? "" : "disabled"}>${ic("floppy", 18)}${esc(this._t("save"))}</button>`);
  }

  async save() {
    const h = this.host;
    const s = this.system;
    const d = this.draft;
    if (!s || !d || this.saving) return;
    // Bisherige Reihenfolge behalten, neue Sensoren hinten anfügen
    const order = (m) => {
      const base = s.zones?.[m] || s.zones_off?.[m] || [];
      return [...base.filter((id) => d.zones[m].has(id)), ...[...d.zones[m]].filter((id) => !base.includes(id)).sort()];
    };
    const zones = Object.fromEntries(ALL_MODES.map((m) => [m, order(m)]));
    this.saving = true;
    this.renderFoot();
    try {
      const saved = await h._hass.callWS({ type: "alarmageddon/save_zones", entry_id: s.entry_id, zones, entry_sensors: [...d.entrySensors].sort(), sensor_options: d.opts, sensors: [...d.sensors].sort(), monitor_sensors: [...d.monitorSensors].sort(), locks: [...d.locks].sort(), per_mode_sensors: d.perMode, sensor_modes: d.modeOpts });
      // Sofort als gespeichert zeigen; die Anlage lädt neu, die Daten kommen gleich nach
      const active = this.modes(s);
      s.zones = Object.fromEntries(active.map((m) => [m, zones[m]]));
      s.zones_off = Object.fromEntries(ALL_MODES.filter((m) => !active.includes(m)).map((m) => [m, zones[m]]));
      s.entry_sensors = [...d.entrySensors].sort();
      s.sensor_options = JSON.parse(JSON.stringify(d.opts));
      s.per_mode_sensors = d.perMode;
      s.sensor_modes = JSON.parse(JSON.stringify(d.modeOpts));
      s.sensors = [...d.sensors].sort();
      s.monitor_sensors = [...d.monitorSensors].sort();
      s.locks = [...d.locks].sort();
      this.draft = null;
      this.saveState = "saved";
      this.host._markSaved(this); // Punkte "ungespeichert" verschwinden sofort
      // Nur warten, wenn die Anlage wirklich neu lädt (sonst drehte die Ladeanzeige 25 Sekunden)
      if (saved?.reload !== false) h._reloadWait(s.entry_id);
      else h._fetch();
    } catch (err) {
      this.saveState = this._t("saveFailed", { message: errText(err) });
    } finally {
      this.saving = false;
      this.render();
    }
  }

  // ----- Sensoren auswählen ("+") und entfernen -----

  // Rückfrage vor dem Entfernen (1.160.1, Wunsch des Nutzers 2026-12-06): dasselbe kleine Fenster wie jede Rückfrage (Regel 1.157.0), aber
  // "Entfernen", nie "Löschen": der Sensor bleibt in Home Assistant, er kommt nur aus der Liste der Anlage (mit seinen Zonen und eigenen Werten).
  // Gilt für den Papierkorb der Tabelle und den Knopf im Sensor-Blatt; der Assistent ruft removeSensor direkt (dort ist es ein Haken in einer Auswahl)
  askRemove(id) {
    const h = this.host;
    return h._confirm(this._t("senRemoveTitle"), this._t("senRemoveText", { name: h._name(id) || id }), this._t("remove"), true, "trash").then((ok) => {
      if (ok) this.removeSensor(id);
      return ok;
    });
  }

  removeSensor(id) {
    const d = this.ensureDraft();
    d.sensors.delete(id);
    d.monitorSensors.delete(id);
    d.locks.delete(id);
    for (const m of ALL_MODES) d.zones[m].delete(id);
    d.entrySensors.delete(id);
    delete d.opts[id];
    for (const m of SCOPES) {
      if (d.modeOpts[m]) delete d.modeOpts[m][id];
      if (d.modeOpts[m] && !Object.keys(d.modeOpts[m]).length) delete d.modeOpts[m];
    }
    if (this.detail === id) this.detail = null;
    this.saveState = null;
    this.render();
  }

  // Alle Sensoren, die Alarmageddon erkennt und die noch nicht in der Liste stehen
  pickCandidates() {
    const h = this.host;
    const q = (this.pick?.q || "").trim().toLowerCase();
    const f = this.pick?.filter || "all";
    return this._pickPool()
      .filter(([id, info]) => (f === "all" || sensorKind(info) === f) && (!q || [h._name(id), id, info.area, info.integration].some((v) => String(v || "").toLowerCase().includes(q))))
      .map(([id, info]) => ({ id, info, name: h._name(id), area: info.area || this._t("noArea") }))
      .sort((a, b) => Number(!a.info.area) - Number(!b.info.area) || a.area.localeCompare(b.area) || a.name.localeCompare(b.name));
  }

  // Alles, was das Fenster anbieten kann: erkannt und noch nicht in der Liste; Messwerte nur bei eingeschalteter Überwachung (eigene Liste)
  _pickPool() {
    return Object.entries(this.host._known())
      .filter(([id, info]) => !info.missing && !this.draft.sensors.has(id) && !this.draft.monitorSensors.has(id) && !this.draft.locks.has(id) && (info.kind !== "value" || this.monitorOn));
  }

  // Pillen des Fensters: nur Arten, die es anbieten kann (gewählt oder nicht, ohne Suche); fällt die gewählte weg, gilt "Alle"
  _pickChips() {
    const shown = sensorFilters(this._pickPool().map(([, info]) => info));
    if (!shown.some(([k]) => k === this.pick.filter)) this.pick.filter = "all";
    return shown.map(([k, label]) => `<button class="ag-chip ${this.pick.filter === k ? "on" : ""}" data-sen="pick-filter" data-filter="${k}">${esc(this._t(label))}</button>`).join("");
  }

  // Das Fenster öffnet sofort (mit den Kandidaten vom letzten Mal, beim ersten Mal mit der Ladeanzeige); die Liste aller Sensoren des
  // Hauses kommt erst jetzt vom Server (1.60.0) und ersetzt sie, sobald sie da ist
  async openPick() {
    if (!this.ensureDraft()) return;
    const pick = { q: "", filter: "all", sel: new Set(), loading: true };
    this.pick = pick;
    this.renderPick();
    const dlg = this.host._root.getElementById("ag-pick");
    if (!dlg.open) dlg.showModal();
    try {
      await this.host._loadCandidates();
    } catch (err) {
      if (this.pick === pick) this.host._toast(this._t("errGeneric", { message: errText(err) }));
    }
    if (this.pick !== pick) return; // inzwischen geschlossen
    pick.loading = false;
    // Nur Pillen, Liste und Fusszeile neu (Review 2026-12-14, PVIEW-16): wer schon tippt, behält Fokus und Schreibmarke im Suchfeld (ein neues
    // Fenster-HTML ersetzte das Feld). Das gemerkte HTML des Fensters gilt danach nicht mehr.
    const dlg2 = this.host._root.getElementById("ag-pick");
    const chips = dlg2?.querySelector(".ag-pick-chips");
    if (chips && dlg2.querySelector(".ag-pick-list")) {
      chips.innerHTML = this._pickChips();
      this.renderPickList();
      this.host._lastHtml.delete(dlg2);
    } else this.renderPick();
  }

  _pickListHtml() {
    const rows = this.pickCandidates();
    // Erstes Öffnen: die Kandidaten sind unterwegs (Ladeanzeige nach der Regel: drei Punkte, kein Text)
    if (this.pick.loading && !this.host._candidates) {
      loaderStart(this.host._root, this.host);
      return `<div class="ag-pick-wait" style="position:relative;min-height:120px">${loaderHtml(this._t("loading"))}</div>`;
    }
    if (!rows.length) return `<div class="ag-t2 ag-small" style="padding:14px">${esc(this._t("pickNone"))}</div>`;
    let area = null;
    return rows.map((r) => {
      const on = this.pick.sel.has(r.id);
      // Ein Schloss (1.149.0) trägt immer das Schloss-Symbol und die Art "Schloss", unabhängig von einer Geräteklasse
      const [icon, label] = sensorArt(r.info);
      const head = r.area !== area ? `<div class="ag-group-label" style="padding:8px 10px 2px">${esc((area = r.area))}</div>` : "";
      return `${head}<button class="ag-erow ${on ? "on" : ""}" data-sen="pick-toggle" data-ent="${esc(r.id)}" role="checkbox" aria-checked="${on}">
        <span class="ag-box ${on ? "on" : ""}">${on ? ic("check", 18) : ""}</span><span class="ag-av">${ic(icon, 18)}</span>
        <span style="flex:1;min-width:0"><b style="font-weight:500">${esc(r.name)}</b><small class="ag-t2">${txt([this._t(label), r.info.integration].filter(Boolean).join(" · "))}</small></span></button>`;
    }).join("");
  }

  // Nur die Liste neu; die Scrollposition der Liste bleibt (sonst sprang sie bei jedem Antippen nach oben)
  renderPickList() {
    const list = this.host._root.querySelector("#ag-pick .ag-elist");
    if (list) {
      const top = list.scrollTop;
      list.innerHTML = this._pickListHtml();
      list.scrollTop = top;
    }
    this._pickFoot();
  }

  // Einen Sensor an- oder abwählen, ohne etwas neu zu zeichnen: Zeile, Kästchen und Zähler im Knopf
  togglePick(id) {
    if (this.pick.sel.has(id)) this.pick.sel.delete(id);
    else this.pick.sel.add(id);
    const on = this.pick.sel.has(id);
    const row = [...this.host._root.querySelectorAll('#ag-pick [data-sen="pick-toggle"]')].find((b) => b.dataset.ent === id);
    if (row) {
      row.classList.toggle("on", on);
      row.setAttribute("aria-checked", String(on));
      const box = row.querySelector(".ag-box");
      box.classList.toggle("on", on);
      box.innerHTML = on ? ic("check", 18) : "";
    }
    this._pickFoot();
  }

  _pickFoot() {
    const btn = this.host._root.querySelector('#ag-pick [data-sen="pick-add"]');
    if (!btn) return;
    btn.disabled = !this.pick.sel.size;
    btn.lastChild.textContent = this._t("pickAdd", { count: this.pick.sel.size });
  }

  renderPick() {
    const dlg = this.host._root.getElementById("ag-pick");
    this.host._setHtml(dlg, `<div class="ag-dlg-body">${iconTitle("plus", "on", this._t("pickTitle"))}<div class="ag-t2">${esc(this._t("pickHint"))}</div>
      <label class="list-search" style="margin-top:12px">${ic("search", 18)}<input type="search" data-sen="pick-q" placeholder="${esc(this._t("search"))}" value="${esc(this.pick.q)}" aria-label="${esc(this._t("search"))}">
        <button class="ag-clear" data-sen="pick-clear" aria-label="${esc(this._t("clearSearch"))}" ${this.pick.q ? "" : "hidden"}>${ic("close", 16)}</button></label>
      <div class="ag-tools ag-pick-chips">${this._pickChips()}</div>
      <div class="ag-elist ag-pick-list">${this._pickListHtml()}</div>
      <div class="ag-dlg-btns"><button class="ag-btn" data-sen="pick-close">${ic("close", 18)}${esc(this._t("cancel"))}</button>
        <button class="ag-btn primary" data-sen="pick-add" ${this.pick.sel.size ? "" : "disabled"}>${ic("plus", 18)}${esc(this._t("pickAdd", { count: this.pick.sel.size }))}</button></div></div>`);
  }

  addPicked() {
    const d = this.ensureDraft();
    for (const id of this.pick.sel) {
      const info = this.host._sensor(id);
      (info.kind === "value" ? d.monitorSensors : info.type === "lock" ? d.locks : d.sensors).add(id);
    }
    this.pick = null;
    this.saveState = null;
    this.host._closeDialog("ag-pick");
    this.render();
  }

  // ----- Voreinstellungen je Sensorart -----

  // wizard: derselbe Inhalt als Schritt "Voreinstellungen" im Einrichtungsassistenten (1.97.0, Wunsch des Nutzers 2026-11-28: genau die Ansicht des
  // Fensters, ohne eigene Oberfläche), ohne Titel und ohne die Knöpfe des Fensters (gespeichert wird mit "Weiter")
  presetsHtml(wizard = false) {
    const p = this.presetDraft;
    const rows = TYPES.map(([kind, icon, label]) => `<tr><td><div class="ag-nm"><span class="ag-av">${ic(icon, 18)}</span>${esc(this._t(label))}</div></td>
      ${PRESET_OPTIONS.map((o) => {
        // Gilt nicht für diese Art (Bewegungsmelder: "Muss geschlossen sein"): kein Kästchen, die Voreinstellung bleibt, wie sie ist; ebenso ein
        // abhängiger Schalter (under), dessen übergeordneter für diese Art aus ist
        if (!optionShown(o, kind, (k) => (p[kind] || []).includes(k))) return `<td class="z"><span class="ag-t2" aria-hidden="true">–</span></td>`;
        const on = o.invert ? !(p[kind] || []).includes(o.key) : (p[kind] || []).includes(o.key);
        return `<td class="z"><button class="ag-box ${on ? "on" : ""}" data-sen="preset" data-kind="${kind}" data-key="${o.key}" role="checkbox" aria-checked="${on}" aria-label="${esc(`${this._t(label)}: ${this._t(o.name)}`)}">${on ? ic("check", 18) : ""}</button></td>`;
      }).join("")}</tr>`).join("");
    // Tabelle, Zeile "Auf Sensoren anwenden" und Fehlerzeile: gemeinsam für das Fenster und den Schritt des Assistenten (1.97.0)
    const table = `<div class="ag-table-wrap"><table class="ag-table ag-ptable"><tr><th>${esc(this._t("colType"))}</th>${PRESET_OPTIONS.map((o) => `<th class="z">${esc(this._t(o.name))}</th>`).join("")}</tr>${rows}</table></div>
      ${this._applyRowHtml()}
      <div class="ag-dlg-err" aria-live="polite"></div>`;
    if (wizard) return `<div class="ag-wz-presets"><div class="ag-t2">${esc(this._t("presetsText"))}</div>${table}
      <div class="ag-btnrow"><button class="ag-btn" data-sen="presets-restore">${ic("restore", 18)}${esc(this._t("presetsRestore"))}</button></div></div>`;
    return `<div class="ag-dlg-body">${iconTitle("tune", "on", this._t("presetsTitle"))}<div class="ag-t2">${esc(this._t("presetsText"))}</div>
      ${table}
      <div class="ag-dlg-btns"><button class="ag-btn" data-sen="presets-restore" style="margin-right:auto">${esc(this._t("presetsRestore"))}</button>
        <button class="ag-btn" data-sen="presets-cancel">${ic("close", 18)}${esc(this._t("cancel"))}</button><button class="ag-btn primary" data-sen="presets-save">${ic("floppy", 18)}${esc(this._t("save"))}</button></div></div>`;
  }

  // Steht die Ansicht im Assistenten (Schritt "Voreinstellungen"), wird dort neu gezeichnet, sonst das Fenster
  _inWizard() {
    const w = this.host.wizard;
    return Boolean(w?.active && w.step === "presets");
  }

  _repaintPresets() {
    if (this._inWizard()) this.host.wizard.render(false);
    else this.host._setHtml(this.host._root.getElementById("ag-presets"), this.presetsHtml());
  }

  openPresets() {
    this.presetDraft = JSON.parse(JSON.stringify(this.presets));
    this.applySel = null;
    const dlg = this.host._root.getElementById("ag-presets");
    dlg.innerHTML = this.presetsHtml();
    dlg.showModal();
    this._fitPresets(dlg);
    if (!this._fitBound) {
      this._fitBound = true;
      window.addEventListener("resize", () => { if (dlg.open) this._fitPresets(dlg); }, { signal: this.host._life?.signal });
    }
  }

  // Am Computer so breit wie der Inhalt des Panels dahinter und darüber ausgerichtet (1.90.0, Wunsch des Nutzers 2026-11-25: "gleich breit wie
  // das Panel dahinter"): die Tabelle hat sechs Spalten und lief in der Breite der übrigen Fenster (880 px) seitlich über. Auf dem Handy bleibt
  // es der ganze Bildschirm (Stil der Fenster, nichts gesetzt).
  _fitPresets(dlg) {
    this.host._fitToContent(dlg);
  }

  // wizard: im Schritt "Voreinstellungen" des Assistenten (1.97.0): kein Fenster zu schliessen und keine Meldung, ein Fehler steht in presetError;
  // gibt zurück, ob gespeichert wurde
  async savePresets({ wizard = false } = {}) {
    const h = this.host;
    const dlg = wizard ? null : h._root.getElementById("ag-presets");
    this.presetError = "";
    try {
      const msg = { type: "alarmageddon/save_presets", presets: this.presetDraft };
      // Gewählte Sensoren übernehmen die Voreinstellungen (1.91.0): ihre eigenen Werte werden gelöscht, je Anlage genannt
      const chosen = this.applyDiffs().filter((r) => this.applySel?.has(r.key));
      if (chosen.length) {
        msg.reset_entities = {};
        for (const r of chosen) (msg.reset_entities[r.entry] ||= []).push(r.id);
      }
      const res = await h._hass.callWS(msg);
      if (h._data) h._data.presets = JSON.parse(JSON.stringify(this.presetDraft));
      // Sofort wie der Server: die Optionen der Anlagen ohne die gelöschten Werte, und der (saubere) Entwurf der Seite neu daraus. Sonst hielte die
      // Seite die alten eigenen Werte für eine ungespeicherte Änderung und schriebe sie mit dem nächsten Speichern zurück (bis 1.90.0 so beim Schalter
      // "Auf alle Sensoren anwenden"). Gewählt werden kann nur ohne offene Änderungen der Seite (_applyRowHtml).
      if (chosen.length) {
        for (const r of chosen) this._dropOwn(h._system(r.entry), r.id);
        this.draft = null;
      }
      this.applySel = null;
      if (wizard) {
        this.render();
        await h._fetch();
        return true;
      }
      dlg.close();
      h._toast(chosen.length ? this._t(res?.reset === 1 ? "presetsSavedOne" : "presetsSavedApplied", { count: res?.reset ?? chosen.length }) : this._t("presetsSaved"));
      this.render();
      h._fetch();
      return true;
    } catch (err) {
      const text = this._t("saveFailed", { message: errText(err) });
      if (dlg) dlg.querySelector(".ag-dlg-err").textContent = text;
      else this.presetError = text;
      return false;
    }
  }

  // ----- Voreinstellungen gezielt auf Sensoren anwenden (1.91.0, Wunsch des Nutzers 2026-11-25, Mockup voreinstellungen-anwenden-v1, Variante A) -----
  // Bis 1.90.0 ein Schalter "Auf alle Sensoren anwenden", der beim Speichern die eigenen Werte aller Sensoren löschte, ohne zu zeigen, was sich
  // ändert. Jetzt: ein Knopf öffnet ein Fenster mit den Sensoren, deren eigene Werte von den Voreinstellungen im Fenster abweichen, je mit "bisher → neu";
  // alle vorgewählt, wählbar je Sensor und je Sensorart. Gelöscht wird erst mit "Speichern" der Voreinstellungen.

  // Abweichungen: je Sensor jeder Anlage die eigenen Werte (gemeinsam und je Modus), die sich von der Voreinstellung seiner Art unterscheiden. Ein eigener
  // Wert gleich der Voreinstellung zählt nicht (es ändert sich nichts). Optionen, die es für die Art nicht gibt (notFor), auch nicht.
  applyDiffs() {
    const h = this.host;
    const p = this.presetDraft || this.presets;
    const out = [];
    for (const s of h._systems()) {
      const own = s.sensor_options || {};
      const modes = s.sensor_modes || {};
      const ids = new Set([...Object.keys(own), ...SCOPES.flatMap((m) => Object.keys(modes[m] || {}))]);
      for (const id of ids) {
        const info = h._sensor(id);
        const kind = info.type || "other";
        const preset = p[kind] || [];
        const changes = [];
        const keep = [];
        for (const scope of [null, ...SCOPES]) {
          const values = scope ? modes[scope]?.[id] : own[id];
          if (!values || typeof values !== "object") continue;
          for (const o of OPTIONS) {
            // Ein eigenes "Immer aktiv" bleibt (Review 2026-12-14, PVIEW-12): es ist seit 1.93.0 ein Modus, gewählt beim Sensor, keine Voreinstellung
            if (o.key === "always" || o.notFor?.includes(kind) || values[o.key] === undefined || values[o.key] === preset.includes(o.key)) continue;
            const shown = (v) => (o.invert ? !v : Boolean(v));
            changes.push({ scope, key: o.key, icon: o.icon, name: o.name, from: shown(values[o.key]), to: shown(preset.includes(o.key)) });
          }
          if (Number.isInteger(values.entry_delay)) keep.push({ scope, seconds: values.entry_delay });
          if (values.always === true) keep.push({ scope, always: true });
        }
        if (!changes.length) continue;
        out.push({ key: `${s.entry_id}|${id}`, entry: s.entry_id, id, kind, info, system: s.title, name: h._name(id), changes, keep });
      }
    }
    const order = TYPES.map(([k]) => k);
    return out.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.name.localeCompare(b.name) || a.system.localeCompare(b.system));
  }

  // Wie der Server (websocket_api.ws_save_presets): die eigenen Werte fallen weg, eigene Eingangsverzögerung, "Immer aktiv ignorieren" und ein eigenes
  // "Immer aktiv" bleiben
  _dropOwn(s, id) {
    if (!s) return;
    const keep = (o) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => k === "entry" || k === "entry_delay" || k === "always_off" || k === "always"));
    const tidy = (map) => {
      if (!map?.[id]) return;
      const rest = keep(map[id]);
      if (Object.keys(rest).length) map[id] = rest;
      else delete map[id];
    };
    tidy(s.sensor_options);
    for (const m of Object.keys(s.sensor_modes || {})) {
      tidy(s.sensor_modes[m]);
      if (!Object.keys(s.sensor_modes[m]).length) delete s.sensor_modes[m];
    }
  }

  // Gewählt bleibt nur, was noch abweicht (eine geänderte Voreinstellung kann eine Abweichung aufheben); nichts mehr gewählt: zurück zum Knopf
  _applyChosen(diffs = this.applyDiffs()) {
    if (!this.applySel) return [];
    const keys = new Set(diffs.map((r) => r.key));
    for (const k of [...this.applySel]) if (!keys.has(k)) this.applySel.delete(k);
    if (!this.applySel.size) this.applySel = null;
    return diffs.filter((r) => this.applySel?.has(r.key));
  }

  // Namen für einen Satz: höchstens fünf, dann "und N weitere"
  _nameList(rows) {
    const names = rows.slice(0, 5).map((r) => r.name);
    const rest = rows.length - names.length;
    if (rest > 0) return `${names.join(", ")} ${this._t("presetsApplyMore", { count: rest })}`;
    return names.length > 1 ? `${names.slice(0, -1).join(", ")}${this._t("listAnd")}${names.at(-1)}` : names[0] || "";
  }

  // Zeile unter der Tabelle: der Knopf, nach "Übernehmen" die Wahl mit "Verwerfen" und "Auswahl ändern". Seit 1.91.1 (Bildschirmfoto des Nutzers
  // 2026-11-25, 22:27: "Hier fehlt der Button") steht sie immer da: ohne Abweichung mit gesperrtem Knopf und dem Hinweis, dass alle Sensoren den
  // Voreinstellungen folgen (in 1.91.0 fehlte die Zeile dann, und die Funktion schien verschwunden)
  _applyRowHtml() {
    const diffs = this.applyDiffs();
    const chosen = this._applyChosen(diffs);
    if (chosen.length) {
      const rest = diffs.filter((r) => !this.applySel.has(r.key));
      const one = chosen.length === 1;
      const text = `${this._t(one ? "presetsApplyLoseOne" : "presetsApplyLose", { names: this._nameList(chosen) })}${rest.length ? ` ${this._t(rest.length === 1 ? "presetsApplyKeepOne" : "presetsApplyKeep", { names: this._nameList(rest) })}` : ""}`;
      return `<div class="ag-papplyrow chosen"><span class="ag-oav on">${ic("download", 20)}</span><div class="ag-settx"><b>${esc(this._t(one ? "presetsApplyChosenOne" : "presetsApplyChosen", { n: chosen.length, total: diffs.length }))}</b>
        <small>${txt(text)}</small><small class="ag-unsaved">${txt(this._t("unsavedOne"))}</small></div>
        <div class="ag-btnrow"><button class="ag-btn" data-sen="papply-discard">${ic("close", 18)}${esc(this._t("presetsApplyDiscard"))}</button><button class="ag-btn" data-sen="papply-open">${ic("pencil", 18)}${esc(this._t("presetsApplyChange"))}</button></div></div>`;
    }
    // Offene Änderungen der Seite Sensoren: erst speichern oder verwerfen (ihr Entwurf trägt die eigenen Werte und schriebe sie sonst zurück)
    const busy = this.dirtyCount() > 0;
    const hint = busy ? this._t("presetsApplyBusy") : !diffs.length ? this._t("presetsApplyNone")
      : this._t(diffs.length === 1 ? "presetsApplyHintOne" : "presetsApplyHint", { count: diffs.length });
    return `<div class="ag-papplyrow ${diffs.length ? "" : "none"}"><span class="ag-oav">${ic("download", 20)}</span><div class="ag-settx"><b>${esc(this._t("presetsApplyTitle"))}</b><small class="${busy ? "ag-warntext" : ""}">${txt(hint)}</small></div>
      <div class="ag-btnrow"><button class="ag-btn" data-sen="papply-open" ${busy || !diffs.length ? "disabled" : ""}>${ic("download", 18)}${esc(this._t("presetsApplyBtn", { count: diffs.length }))}</button></div></div>`;
  }

  _refreshApplyRow() {
    const box = this._inWizard() ? this.host._content?.querySelector(".ag-wz-presets") : this.host._root.getElementById("ag-presets");
    const row = box?.querySelector(".ag-papplyrow");
    // Die Zeile steht immer da (seit 1.91.1, _applyRowHtml liefert immer HTML). Gerechnet wird auch ohne Zeile: _applyChosen räumt dabei die Wahl auf
    const html = this._applyRowHtml();
    if (row) row.outerHTML = html;
  }

  // Fenster öffnen: alle vorgewählt, ausser es gibt schon eine Wahl ("Auswahl ändern")
  openApply() {
    const diffs = this.applyDiffs();
    if (!diffs.length || (this.dirtyCount() > 0 && !this.applySel)) return;
    const sel = new Set(this.applySel ? [...this.applySel] : diffs.map((r) => r.key));
    this.applyPick = { q: "", filter: "all", sel, init: [...sel].sort().join() };
    const dlg = this.host._root.getElementById("ag-papply");
    this.host._setHtml(dlg, this._applyDlgHtml());
    if (!dlg.open) dlg.showModal();
    dlg.querySelector(".ag-papply-list")?.scrollTo(0, 0);
  }

  _applyShown() {
    const a = this.applyPick;
    const diffs = this.applyDiffs();
    return diffs.filter((r) => (a.filter === "all" || sensorKind(r.info) === a.filter)
      && matchQuery(a.q, r.name, r.id, r.info.area, r.system, this._t(TYPES.find(([k]) => k === r.kind)?.[2] || "typeOther"), r.changes.map((c) => this._t(c.name))));
  }

  _box(state) {
    return `<span class="ag-box ${state === "on" ? "on" : state === "mixed" ? "mixed" : ""}" aria-hidden="true">${state === "on" ? ic("check", 18) : state === "mixed" ? ic("minus", 18) : ""}</span>`;
  }

  _applyListHtml() {
    const a = this.applyPick;
    const diffs = this.applyDiffs();
    const shown = this._applyShown();
    if (!shown.length) return `<div class="ag-t2 ag-small" style="padding:14px">${esc(this._t("papplyNone"))}</div>`;
    const state = (rows) => { const n = rows.filter((r) => a.sel.has(r.key)).length; return n === rows.length ? "on" : n ? "mixed" : ""; };
    const head = shown.length === diffs.length ? this._t(diffs.length === 1 ? "papplyAllOne" : "papplyAll", { count: diffs.length }) : this._t("papplyFiltered", { shown: shown.length, count: diffs.length });
    let html = `<div class="ag-papply-all"><button class="ag-papply-hit" data-sen="papply-all" role="checkbox" aria-checked="${state(shown) === "on"}">${this._box(state(shown))}<b>${esc(head)}</b></button><span class="ag-grow"></span>
      <button class="ag-papply-link" data-sen="papply-allon">${esc(this._t("papplySelectAll"))}</button><button class="ag-papply-link" data-sen="papply-none">${esc(this._t("papplySelectNone"))}</button></div>`;
    const modeName = (scope) => this._t(scope === "always" ? "wfAlways" : MODE_KEY[scope]);
    const onOff = (v) => this._t(v ? "papplyOn" : "papplyOff");
    for (const [kind, icon, label] of TYPES) {
      const rows = shown.filter((r) => r.kind === kind);
      if (!rows.length) continue;
      const n = rows.filter((r) => a.sel.has(r.key)).length;
      html += `<div class="ag-papply-grp"><button class="ag-papply-hit" data-sen="papply-group" data-kind="${kind}" role="checkbox" aria-checked="${n === rows.length}">${this._box(state(rows))}<span class="ag-av">${ic(icon, 16)}</span>
        <span><b>${esc(this._t(label))}</b> <small>· ${esc(this._t("papplyChosen", { n, m: rows.length }))}</small></span></button></div>`;
      for (const r of rows) {
        const on = a.sel.has(r.key);
        const [dcIcon] = DC[r.info.device_class] || [icon];
        const chg = r.changes.map((c) => `<div class="ag-papply-chg">${ic(c.icon, 16)}${c.scope ? `<span class="ag-papply-mode">${esc(modeName(c.scope))}</span>` : ""}<span class="ag-papply-opt">${esc(this._t(c.name))}</span>
          <span class="ag-papply-val"><span class="ag-papply-old">${esc(onOff(c.from))}</span>${ic("chevRight", 14)}<span class="ag-papply-new">${esc(onOff(c.to))}</span></span></div>`).join("")
          + r.keep.map((k) => `<div class="ag-papply-keep">${ic("check", 14)}${k.scope ? `<span class="ag-papply-mode">${esc(modeName(k.scope))}</span>` : ""}${esc(k.always ? this._t("papplyKeepAlways") : this._t("papplyKeepDelay", { seconds: k.seconds }))}</div>`).join("");
        html += `<div class="ag-papply-row ${on ? "" : "off"}" data-key="${esc(r.key)}"><button class="ag-papply-hit" data-sen="papply-toggle" data-key="${esc(r.key)}" role="checkbox" aria-checked="${on}" aria-label="${esc(`${r.name} (${r.system})`)}">${this._box(on ? "on" : "")}<span class="ag-av">${ic(dcIcon, 18)}</span>
          <span class="ag-papply-name"><b>${esc(r.name)}</b><small>${txt(`${r.info.area || this._t("noArea")} · ${r.system}`)}</small></span></button><div class="ag-papply-chgs">${chg}</div></div>`;
      }
    }
    return html;
  }

  _applyFootHtml() {
    const a = this.applyPick;
    const total = this.applyDiffs().length;
    return `<span class="ag-papply-count">${esc(this._t("papplyChosen", { n: a.sel.size, m: total }))}</span>
      <button class="ag-btn" data-sen="papply-cancel">${ic("close", 18)}${esc(this._t("cancel"))}</button><button class="ag-btn primary" data-sen="papply-ok">${ic("check", 18)}${esc(this._t("papplyOk", { count: a.sel.size }))}</button>`;
  }

  _applyDlgHtml() {
    const a = this.applyPick;
    const kinds = sensorFilters(this.applyDiffs().map((r) => r.info));
    if (!kinds.some(([k]) => k === a.filter)) a.filter = "all";
    const chips = kinds.map(([k, label]) => `<button class="ag-chip ${a.filter === k ? "on" : ""}" data-sen="papply-filter" data-filter="${k}">${esc(this._t(label))}</button>`).join("");
    return `<div class="ag-dlg-body ag-papply"><div class="ag-papply-head"><span class="ag-oav on">${ic("download", 20)}</span><h3>${esc(this._t("papplyTitle"))}</h3></div>
      <div class="ag-t2">${esc(this._t("papplyText"))}</div>
      <div class="ag-papply-search">${searchField("data-sen", "papply-q", a.q, this._t("papplySearch"), this._t("clearSearch"))}</div>
      <div class="ag-tools ag-pick-chips">${chips}</div>
      <div class="ag-elist ag-papply-list">${this._applyListHtml()}</div>
      <div class="ag-dlg-btns">${this._applyFootHtml()}</div></div>`;
  }

  // Nur Liste und Fusszeile neu (Suche behält den Fokus, die Liste ihren Rollstand)
  _renderApplyList() {
    const dlg = this.host._root.getElementById("ag-papply");
    const list = dlg?.querySelector(".ag-papply-list");
    if (!list) return;
    const top = list.scrollTop;
    list.innerHTML = this._applyListHtml();
    list.scrollTop = top;
    dlg.querySelector(".ag-dlg-btns").innerHTML = this._applyFootHtml();
  }

  applyDirty() {
    return Boolean(this.applyPick) && [...this.applyPick.sel].sort().join() !== this.applyPick.init;
  }

  _onApply(act, el) {
    const a = this.applyPick;
    const dlg = this.host._root.getElementById("ag-papply");
    if (act === "papply-open") return this.openApply();
    if (act === "papply-discard") {
      this.applySel = null;
      return this._refreshApplyRow();
    }
    if (!a) return;
    if (act === "papply-cancel") {
      this.applyPick = null;
      return this.host._closeDialog("ag-papply");
    }
    if (act === "papply-ok") {
      this.applySel = a.sel.size ? new Set(a.sel) : null;
      this.applyPick = null;
      this.host._closeDialog("ag-papply");
      return this._refreshApplyRow();
    }
    const shown = this._applyShown();
    if (act === "papply-toggle") {
      if (a.sel.has(el.dataset.key)) a.sel.delete(el.dataset.key);
      else a.sel.add(el.dataset.key);
    } else if (act === "papply-group") {
      const rows = shown.filter((r) => r.kind === el.dataset.kind);
      const all = rows.every((r) => a.sel.has(r.key));
      for (const r of rows) all ? a.sel.delete(r.key) : a.sel.add(r.key);
    } else if (act === "papply-all") {
      const all = shown.every((r) => a.sel.has(r.key));
      for (const r of shown) all ? a.sel.delete(r.key) : a.sel.add(r.key);
    } else if (act === "papply-allon") {
      for (const r of shown) a.sel.add(r.key);
    } else if (act === "papply-none") {
      for (const r of shown) a.sel.delete(r.key);
    } else if (act === "papply-filter") {
      a.filter = el.dataset.filter;
      dlg.querySelectorAll('[data-sen="papply-filter"]').forEach((b) => b.classList.toggle("on", b === el));
    } else if (act === "papply-q-clear") {
      const input = dlg.querySelector('[data-sen="papply-q"]');
      input.value = "";
      a.q = "";
      el.hidden = true;
      input.focus();
    } else if (act === "papply-q") {
      return;
    }
    this._renderApplyList();
  }

  // ----- Anzeigename eines Sensors (1.126.0): ein Name für das ganze Panel und den Plan, sofort gespeichert (kein Entwurf der Seite) -----

  openAlias(id) {
    const h = this.host;
    const alias = h._alias(id);
    const start = alias || this._aliasDefault(id);
    this.aliasForm = { id, name: start, start, error: "", busy: false };
    this.renderAlias();
    const dlg = h._root.getElementById("ag-senalias");
    if (!dlg.open) dlg.showModal();
    const input = dlg.querySelector('[data-sen="alias-name"]');
    input?.focus({ preventScroll: true });
    input?.select();
  }

  // Vorbelegung: der Name des Sensors, so lang ein Anzeigename sein darf
  _aliasDefault(id) {
    return String(this.host._realName(id) || "").replace(/\s+/g, " ").trim().slice(0, ALIAS_MAX).trim();
  }

  aliasDirty() {
    const f = this.aliasForm;
    return Boolean(f) && f.name.replace(/\s+/g, " ").trim() !== f.start;
  }

  renderAlias() {
    const h = this.host;
    const f = this.aliasForm;
    const dlg = h._root.getElementById("ag-senalias");
    if (!dlg || !f) return;
    const t = (k, v) => esc(this._t(k, v));
    const real = h._realName(f.id);
    h._setHtml(dlg, `<div class="ag-dlg-body">${iconTitle("label", "on", `${this._t("aliasTitle")}: ${real}`)}
      ${chapter(this._t("aliasTitle"), `<label class="ag-pl-field"><input class="ag-input" data-sen="alias-name" maxlength="${ALIAS_MAX}" value="${esc(f.name)}" placeholder="${esc(real)}" autocomplete="off" aria-label="${t("aliasTitle")}"><button type="button" class="ag-clear" data-sen="alias-clear" aria-label="${t("plClearField")}" title="${t("plClearField")}" ${f.name ? "" : "hidden"}>${ic("close", 16)}</button></label>${f.error ? `<div class="ag-err ag-small" role="alert">${t(f.error)}</div>` : ""}`, this._t(isCamera(f.id) ? "camAliasHint" : "aliasHint"))}
      <div class="ag-dlg-btns"><button class="ag-btn" data-sen="alias-cancel">${ic("close", 18)}${t("cancel")}</button><button class="ag-btn primary" data-sen="alias-save" ${f.busy ? "disabled" : ""}>${ic("floppy", 18)}${t("save")}</button></div></div>`);
  }

  async saveAlias() {
    const h = this.host;
    const f = this.aliasForm;
    if (!f || f.busy) return;
    const input = h._root.querySelector('#ag-senalias [data-sen="alias-name"]');
    if (input) f.name = input.value;
    let name = f.name.replace(/\s+/g, " ").trim();
    // Der Name des Sensors selbst ist kein Anzeigename (unverändert vorausgefüllt oder zurückgestellt)
    if (name === this._aliasDefault(f.id)) name = "";
    if (name === h._alias(f.id)) {
      this.aliasForm = null;
      h._closeDialog("ag-senalias");
      return;
    }
    f.busy = true;
    this.renderAlias();
    try {
      await h._hass.callWS({ type: "alarmageddon/set_display_name", entity_id: f.id, name });
      this.aliasForm = null;
      h._closeDialog("ag-senalias");
      await h._fetch(); // Namen und Plan kommen vom Server: Liste, Karten und Blatt zeichnen danach neu
      // Die Sensoransicht (Stift neben dem Titel, 1.134.0) zeigt den neuen Namen sofort
      if (h.sensorView?.id === f.id && h.sensorView.dlg?.open) h.sensorView.render();
      if (isCamera(f.id)) h.cameras.renamed();
      h._toast(this._t(name ? "aliasSaved" : "aliasRemoved"));
    } catch (err) {
      f.busy = false;
      f.error = err?.code === "name_invalid" ? "plNameEmpty" : "aliasFailed";
      this.renderAlias();
    }
  }

  // ----- Ereignisse; true = erledigt -----

  onClick(el, ev) {
    if (ev.target.closest("[data-box]") && !el?.dataset.sen) {
      // Tastatur (Enter, Leertaste) löst nur click aus; Maus und Finger laufen über pointerdown, ihr click wird darum verworfen. Ein click der
      // Tastatur (ev.detail 0) gilt immer (1.63.0, Code-Review): nach dem Ziehen über mehrere Kästchen ging der click an ein umgebendes
      // Element, skipClick blieb stehen und verschluckte den nächsten Tastendruck.
      const skip = this.skipClick && ev.detail !== 0;
      this.skipClick = false;
      if (skip) return true;
      const box = ev.target.closest("[data-box]");
      this.setZone(box.dataset.ent, box.dataset.mode, !box.classList.contains("on"));
      this.render();
      return true;
    }
    const act = el?.dataset.sen;
    if (!act) return false;
    const id = el.dataset.ent;
    if (act === "filter") {
      this.filter = el.dataset.filter;
      this.host._view.querySelectorAll('[data-sen="filter"]').forEach((b) => b.classList.toggle("on", b === el));
      this.render();
    } else if (act === "clear") {
      ev.preventDefault();
      const input = this.host._view.querySelector('[data-sen="search"]');
      input.value = "";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.focus();
    } else if (act === "all") {
      const rows = this.rows().filter((r) => !this._passive(r.info)); // Messwerte und Schlösser gehören in keine Zone
      const mode = el.dataset.mode;
      const value = !rows.every((r) => this.draft.zones[mode].has(r.id));
      rows.forEach((r) => this.setZone(r.id, mode, value));
      this.render();
    } else if (act === "entry" && el.dataset.mode) {
      this.setModeOption(el.dataset.mode, id, "entry", !this.eff(id, "entry", el.dataset.mode));
      this.render();
    } else if (act === "entry") {
      const d = this.ensureDraft();
      if (d.entrySensors.has(id)) d.entrySensors.delete(id);
      else d.entrySensors.add(id);
      this.saveState = null;
      this.render();
    } else if (act === "permode") {
      const d = this.ensureDraft();
      d.perMode = !d.perMode;
      if (d.perMode) this.mtab = this.modes().find((m) => ALL_MODES.includes(m)) || "home"; // der erste Modus ist gewählt
      this.saveState = null;
      this.render();
    } else if (act.startsWith("mt:")) {
      this.mtab = act.slice(3);
      this.render();
    } else if (act === "mopt") {
      const mode = el.dataset.mode;
      this.setModeOption(mode, id, el.dataset.key, !this.eff(id, el.dataset.key, mode));
      this.render();
    } else if (act === "reset-mopt") {
      this.resetModeOption(el.dataset.mode, id, el.dataset.key);
      this.render();
    } else if (act === "opt") {
      this.setOption(id, el.dataset.key, !this.eff(id, el.dataset.key));
      this.render();
    } else if (act === "delay-reset") {
      this.setDelay(id, el.dataset.mode || null, null);
      this.render();
    } else if (act === "reset-opt") {
      this.resetOption(id, el.dataset.key);
      this.render();
    } else if (act === "detail") {
      this.detail = this.detail === id && !this.host.hasAttribute("narrow") && !this.host.hasAttribute("medium") ? null : id;
      this.render();
    } else if (act === "alias") {
      this.openAlias(id);
    } else if (act === "alias-save") {
      this.saveAlias();
    } else if (act === "alias-cancel") {
      this.aliasForm = null;
      this.host._closeDialog("ag-senalias");
    } else if (act === "alias-clear") {
      const input = this.host._root.querySelector('#ag-senalias [data-sen="alias-name"]');
      if (input && this.aliasForm) {
        input.value = "";
        this.aliasForm.name = "";
        el.hidden = true;
        input.focus({ preventScroll: true });
      }
    } else if (act === "close-detail") {
      this.detail = null;
      this.render();
    } else if (act === "cancel") {
      this.draft = null;
      this.saveState = null;
      this.render();
    } else if (act === "save") {
      this.save();
    } else if (act === "add") {
      this.openPick();
    } else if (act === "remove") {
      this.askRemove(id);
    } else if (act === "pick-toggle") {
      this.togglePick(id);
    } else if (act === "pick-filter") {
      this.pick.filter = el.dataset.filter;
      this.host._root.querySelectorAll('#ag-pick [data-sen="pick-filter"]').forEach((b) => b.classList.toggle("on", b === el));
      this.renderPickList();
    } else if (act === "pick-clear") {
      const input = this.host._root.querySelector('[data-sen="pick-q"]');
      input.value = "";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.focus();
    } else if (act === "pick-close") {
      this.pick = null;
      this.host._closeDialog("ag-pick");
    } else if (act === "pick-add") {
      this.addPicked();
    } else if (act === "presets") {
      this.openPresets();
    } else if (act === "preset") {
      const list = new Set(this.presetDraft[el.dataset.kind] || []);
      if (list.has(el.dataset.key)) list.delete(el.dataset.key);
      else list.add(el.dataset.key);
      this.presetDraft[el.dataset.kind] = OPTIONS.map((o) => o.key).filter((k) => list.has(k));
      this._repaintPresets();
    } else if (act?.startsWith("papply-")) {
      this._onApply(act, el);
    } else if (act === "presets-restore") {
      this.presetDraft = JSON.parse(JSON.stringify(DEFAULT_PRESETS));
      this._repaintPresets();
    } else if (act === "presets-cancel") {
      this.host._closeDialog("ag-presets");
    } else if (act === "presets-save") {
      this.savePresets();
    } else {
      return false;
    }
    return true;
  }

  onInput(el) {
    if (el.dataset.sen === "alias-name" && this.aliasForm) {
      this.aliasForm.name = el.value;
      const clear = this.host._root.querySelector('#ag-senalias [data-sen="alias-clear"]');
      if (clear) clear.hidden = !el.value;
      return true;
    }
    if (el.dataset.sen === "papply-q" && this.applyPick) {
      this.applyPick.q = el.value;
      const clear = this.host._root.querySelector('#ag-papply [data-sen="papply-q-clear"]');
      if (clear) clear.hidden = !el.value;
      this._renderApplyList(); // nur die Liste, das Suchfeld behält den Fokus
      return true;
    }
    if (el.dataset.sen === "pick-q" && this.pick) {
      this.pick.q = el.value;
      this.host._root.querySelector('[data-sen="pick-clear"]').hidden = !el.value;
      this.renderPickList(); // nur die Liste, das Suchfeld behält den Fokus
      return true;
    }
    if (el.dataset.sen === "delay") {
      // Während der Eingabe nur den Entwurf und den Fuss nachführen: ein Neuaufbau des Blatts nähme den Fokus
      const n = el.value.trim() === "" ? null : Number(el.value);
      const ok = n === null || (Number.isInteger(n) && n >= 0 && n <= 3600);
      el.closest(".ag-num").classList.toggle("bad", !ok);
      if (ok) this.setDelay(el.dataset.ent, el.dataset.mode || null, n);
      this.renderFoot();
      return true;
    }
    if (el.dataset.sen !== "search") return false;
    this.q = el.value;
    this.host._view.querySelector('[data-sen="clear"]').hidden = !this.q;
    // Nur die Liste neu, Suchfeld behält Fokus und Cursor (LEARNINGS)
    this.render();
    return true;
  }

  // Eingabe beendet: Blatt neu aufbauen (ungültiger Text springt auf den letzten gültigen Wert, die Herkunft wird nachgeführt)
  onChange(el) {
    if (el.dataset.sen !== "delay") return false;
    // Das Blatt wird nur neu gezeichnet, wenn sich sein HTML ändert: den Text im Feld darum von Hand auf den Entwurf setzen
    el.value = this.delayValue(el.dataset.ent, el.dataset.mode || null);
    el.closest(".ag-num")?.classList.remove("bad");
    this.render();
    return true;
  }

  // Ziehen über mehrere Kästchen derselben Spalte setzt alle auf den Wert des ersten
  onPointerDown(ev) {
    const box = ev.target.closest("[data-box]");
    if (!box || ev.button > 0 || !this.host._view?.contains(box)) return;
    ev.preventDefault();
    const value = !box.classList.contains("on");
    this.paint = { mode: box.dataset.mode, value, touched: new Set([box.dataset.ent]) };
    this.setZone(box.dataset.ent, box.dataset.mode, value);
    paintBox(box, value);
    this.skipClick = true;
  }

  onPointerMove(ev) {
    if (!this.paint) return;
    const el = this.host._root.elementFromPoint(ev.clientX, ev.clientY)?.closest?.("[data-box]");
    if (!el || el.dataset.mode !== this.paint.mode || this.paint.touched.has(el.dataset.ent)) return;
    this.paint.touched.add(el.dataset.ent);
    this.setZone(el.dataset.ent, el.dataset.mode, this.paint.value);
    paintBox(el, this.paint.value);
  }

  endPaint() {
    if (!this.paint) return;
    this.paint = null;
    this.render();
  }
}

// Während des Ziehens nur das Kästchen ändern, erst beim Loslassen neu aufbauen (LEARNINGS)
function paintBox(box, value) {
  box.classList.toggle("on", value);
  box.setAttribute("aria-checked", String(value));
  box.innerHTML = value ? ic("check", 18) : "";
}

function sortKeys(o) {
  return Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
}
