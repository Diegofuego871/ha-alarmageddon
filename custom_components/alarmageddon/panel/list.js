// Liste der Sensoren auf der Übersicht (Vorlage: Liste von ha-device-panel): Suche, Filter, Spalten, Gruppierung,
// Sortierung; zeigt Zustand, Batterie, Empfang, Firmware und mehr. Ansicht pro Browser gemerkt (localStorage).

const V = new URL(import.meta.url).search;
const { ic, esc, txt, DC, GONE, TYPES, chapter, iconTitle, PLAN_GLOWS, lockView, rowIcon, errText } = await import(`./common.js${V}`);

const COLUMNS = ["area", "systems", "state", "battery", "forecast", "signal", "firmware", "model", "integration", "changed"];
// Ansicht je Gerätetyp (wie Device Panel): Desktop und Handy haben eigene Spalten (Liste), Angaben (Karten), Gruppierung und Sortierung.
// Gespeichert pro Benutzer bei Home Assistant (frontend/set_user_data) mit lokaler Kopie; die Liste ist die Standardansicht, Karten sind optional.
const VIEW_KEY = "alarmageddon_view";
const SAVE_DELAY_MS = 400;
const COL_ON = {
  desktop: ["area", "systems", "state", "battery", "forecast", "signal", "firmware", "changed"],
  mobile: ["state", "battery", "signal"],
};
const FIELD_ON = {
  desktop: ["systems", "battery", "forecast", "signal", "firmware", "changed"],
  mobile: ["systems", "battery", "signal", "firmware", "changed"],
};
// Gruppierung der Sensorliste (Liste und Karten): nach Bereich, nach Sensorart, nach Anlage oder gar nicht
const GROUPS = ["area", "type", "system", "none"];
const GROUP_LABEL = { area: "groupedArea", type: "groupedType", system: "groupedSystem", none: "groupedNone" };
// Optionen der Ansicht "Plan" (1.112.0): Namen an den Sensoren, Räume einfärben, Plan an das dunkle Design anpassen, Nachleuchten der Bewegung (Sekunden)
const sanitizePlan = (raw) => {
  const r = raw && typeof raw === "object" ? raw : {};
  return { names: r.names === true, rooms: r.rooms !== false, dark: r.dark !== false, glow: PLAN_GLOWS.includes(r.glow) ? r.glow : 60 };
};
// Standardansicht (1.131.0, Wunsch des Nutzers 2026-12-03): wohin das Panel nach längerer Abwesenheit zurückkehrt. "keep" = letzte Seite merken
// (bleibt immer, wo es war), "overview" mit der Darstellung ("last" = zuletzt gewählte) oder "log". Nur diese Schlüssel, nie ein freier Wert.
export const HOME_MODES = ["keep", "overview", "log"];
export const HOME_LAYOUTS = ["last", "list", "cards", "plan", "cameras"];
// Darstellungen der Übersicht; "Kameras" (2.48.0) nur, solange eine Anlage eine Kamera hat
const LAYOUTS = [["list", "layoutList", "groups"], ["cards", "layoutCards", "grid"], ["plan", "layoutPlan", "plan"], ["cameras", "layoutCameras", "cctv"]];
const sanitizeHome = (raw) => {
  const r = raw && typeof raw === "object" ? raw : {};
  return { mode: HOME_MODES.includes(r.mode) ? r.mode : "keep", layout: HOME_LAYOUTS.includes(r.layout) ? r.layout : "last" };
};
const defaultView = (kind) => ({
  layout: "list", group: "area", sort: "name", dir: "asc", plan: sanitizePlan(null), home: sanitizeHome(null),
  cols: COLUMNS.map((k) => [k, COL_ON[kind].includes(k)]),
  fields: COLUMNS.filter((k) => k !== "state").map((k) => [k, FIELD_ON[kind].includes(k)]),
});
// Gespeicherte Ansicht bereinigen: Unbekanntes fällt weg, neue Spalten kommen mit ihrem Standard ans Ende
function sanitizeView(raw, kind) {
  const d = defaultView(kind);
  if (!raw || typeof raw !== "object") return d;
  const order = (saved, defs) => {
    const known = new Set(defs.map(([k]) => k));
    const out = [];
    for (const item of Array.isArray(saved) ? saved : []) {
      if (Array.isArray(item) && known.has(item[0]) && !out.some(([k]) => k === item[0])) out.push([item[0], Boolean(item[1])]);
    }
    for (const [k, on] of defs) if (!out.some(([x]) => x === k)) out.push([k, on]);
    return out;
  };
  return {
    layout: ["cards", "plan", "cameras"].includes(raw.layout) ? raw.layout : "list",
    plan: sanitizePlan(raw.plan),
    home: sanitizeHome(raw.home),
    group: GROUPS.includes(raw.group) ? raw.group : d.group,
    sort: ["name", ...COLUMNS].includes(raw.sort) ? raw.sort : d.sort,
    dir: raw.dir === "desc" ? "desc" : "asc",
    cols: order(raw.cols, d.cols),
    fields: order(raw.fields, d.fields),
  };
}
const sanitizeViews = (raw) => {
  const r = raw && typeof raw === "object" ? raw : {};
  return { desktop: sanitizeView(r.desktop, "desktop"), mobile: sanitizeView(r.mobile, "mobile"), updated: Number(r.updated) || 0 };
};
const COL_LABEL = { area: "colArea", systems: "colSystems", state: "colState", battery: "colBattery", forecast: "colForecast", signal: "colSignal", firmware: "colFirmware", model: "colModel", integration: "colIntegration", changed: "colChanged" };
const MOTION_CLASSES = new Set(["motion", "occupancy", "presence", "moving"]);
const ZONE_SHORT = { home: "modeHome", away: "modeAway", night: "modeNight" };

export class ListUi {
  constructor(host) {
    this.host = host;
    this.q = "";
    this.filter = "all";
    this.sys = "";
    this.area = "";
    this.type = ""; // Filter nach Sensorart (Tür, Fenster, Bewegung …)
    // Erst auf 0, dann laden: _loadViews setzt den Zeitstempel der lokalen Kopie (Review 2026-12-14, PSHELL-3: in umgekehrter Reihenfolge war er immer 0,
    // und eine ältere Ansicht von Home Assistant überschrieb eine neuere lokale)
    this.viewUpdated = 0;
    this.views = this._loadViews();
  }

  _t(key, vars) {
    return this.host._t(key, vars);
  }

  // Die Ansicht für dieses Gerät: Handy oder Desktop (schmales Panel = Handy)
  get kind() {
    return this.host.hasAttribute("narrow") ? "mobile" : "desktop";
  }

  get view() {
    return this.views[this.kind];
  }

  // Die Darstellung, die gerade gilt: "Kameras" ohne Kamera ist die Liste (die Wahl bleibt gespeichert, falls wieder eine dazukommt)
  get layout() {
    return this.view.layout === "cameras" && !this.host.cameras?.any() ? "list" : this.view.layout;
  }

  _layouts() {
    return LAYOUTS.filter(([k]) => k !== "cameras" || this.host.cameras?.any());
  }

  set view(v) {
    this.views[this.kind] = v;
  }

  colsOn() {
    return this.view.cols.filter(([, on]) => on).map(([k]) => k);
  }

  fieldsOn() {
    return this.view.fields.filter(([, on]) => on).map(([k]) => k);
  }

  _loadViews() {
    try {
      const raw = JSON.parse(localStorage.getItem(VIEW_KEY) || "null");
      if (raw) {
        this.viewUpdated = Number(raw.updated) || 0;
        return sanitizeViews(raw);
      }
      // Frühere Ansicht (nur Spaltenschlüssel, ein Satz für alles) übernehmen: sie galt für den Desktop
      const old = JSON.parse(localStorage.getItem("alarmageddon.view") || "null");
      if (old && Array.isArray(old.cols)) {
        const v = sanitizeViews({ desktop: { layout: old.layout, group: old.group, sort: old.sort, cols: COLUMNS.map((k) => [k, old.cols.includes(k)]) } });
        return v;
      }
    } catch {
      /* privater Modus oder ungültig: Standard */
    }
    return sanitizeViews(null);
  }

  _data() {
    return { desktop: this.views.desktop, mobile: this.views.mobile, updated: this.viewUpdated };
  }

  // Nach jeder Änderung: lokal sofort, bei Home Assistant verzögert und gebündelt
  _saveView() {
    this.viewUpdated = Date.now();
    this.viewDirty = true;
    try {
      localStorage.setItem(VIEW_KEY, JSON.stringify(this._data()));
    } catch {
      /* nur für diese Sitzung */
    }
    clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => this._saveRemote(), SAVE_DELAY_MS);
  }

  async _saveRemote() {
    if (!this.host._hass || !this.remoteLoaded) return;
    try {
      await this.host._hass.callWS({ type: "frontend/set_user_data", key: VIEW_KEY, value: this._data() });
      this.viewDirty = false;
    } catch {
      /* die lokale Kopie bleibt */
    }
  }

  // Stand von Home Assistant holen: er gilt, wenn er mindestens so neu ist wie die lokale Kopie und hier nichts ungespeichert ist;
  // sonst geht die lokale Kopie an Home Assistant. So folgen die Spalten dem Benutzer auf jedes Gerät.
  async loadRemote() {
    if (this.remoteLoaded || !this.host._hass) return;
    let value = null;
    try {
      const res = await this.host._hass.callWS({ type: "frontend/get_user_data", key: VIEW_KEY });
      value = res ? res.value : null;
    } catch {
      return; // ohne Speicher bei Home Assistant bleibt es bei der lokalen Kopie
    }
    this.remoteLoaded = true;
    if (value && !this.viewDirty && (Number(value.updated) || 0) >= this.viewUpdated) {
      const v = sanitizeViews(value);
      this.views = { desktop: v.desktop, mobile: v.mobile };
      this.viewUpdated = v.updated;
      try {
        localStorage.setItem(VIEW_KEY, JSON.stringify(this._data()));
      } catch {
        /* siehe _saveView */
      }
      this.host._renderList?.();
    } else {
      // Nichts bei Home Assistant, ungespeichert oder die lokale Kopie ist neuer: sie geht an Home Assistant (wie oben beschrieben)
      this._saveRemote();
    }
  }

  // Alle Sensoren, die einer Anlage zugeordnet sind (Zonen oder "immer aktiv"), mit ihren Zonen je Anlage
  members() {
    const out = new Map();
    for (const s of this.host._systems()) {
      const ids = new Set(s.modes.flatMap((m) => s.zones?.[m] || []));
      // "Immer aktiv" wie controller.always_sensors: alle Sensoren der Anlage (Liste der Konfiguration, Zonen, eigene Werte), bei denen
      // die Option wirkt, also mit eigenem Wert (je Modus: Reiter "Immer aktiv") oder sonst der Voreinstellung der Sensorart
      const alwaysOn = s.always_enabled !== false; // "Immer aktiv" insgesamt aus: kein Sensor ist immer aktiv
      const known = new Set(alwaysOn ? [...ids, ...(s.sensors || []), ...Object.keys(s.sensor_options || {})] : []);
      if (alwaysOn && s.per_mode_sensors) for (const per of Object.values(s.sensor_modes || {})) for (const id of Object.keys(per || {})) known.add(id);
      const presets = this.host._data?.presets || {};
      const always = new Set(); // Sensoren, für die "Immer aktiv" in dieser Anlage wirkt (die Sensoransicht nennt es, 1.63.0)
      for (const id of known) {
        const own = (s.per_mode_sensors ? s.sensor_modes?.always?.[id]?.always : undefined) ?? s.sensor_options?.[id]?.always;
        const on = own !== undefined ? own : (presets[this.host._sensor(id).type || "other"] || []).includes("always");
        if (on) {
          ids.add(id);
          always.add(id);
        }
      }
      // Messwert-Sensoren der Überwachung (Temperatur, Luftfeuchtigkeit, CO2): nur bei eingeschalteter Überwachung, nie in den Zonen
      const watched = new Set(s.monitor_enabled === true ? s.monitor_sensors || [] : []);
      for (const id of watched) ids.add(id);
      // Schlösser (1.149.0): eigene Liste, reine Anzeige, immer zu sehen (unabhängig von der Überwachung), nie in den Zonen
      const locks = new Set(s.locks || []);
      for (const id of locks) ids.add(id);
      for (const id of ids) {
        if (!out.has(id)) out.set(id, []);
        out.get(id).push({ entry: s.entry_id, title: s.title, modes: s.modes.filter((m) => (s.zones?.[m] || []).includes(id)), monitor: watched.has(id), lock: locks.has(id), always: always.has(id) });
      }
    }
    return out;
  }

  rows() {
    const h = this.host;
    return [...this.members()].map(([id, systems]) => {
      const info = h._sensor(id);
      const st = h._state(id);
      const gone = !st || GONE.has(st.state) || info.missing;
      const battery = h._battery(id);
      // ZHA und Bluetooth (1.41.0): der Server liefert den Wert (der stärkste Empfänger, geglättet); sonst der Sensor des Geräts
      const live = info.signal_live;
      const sigState = !live && info.signal ? h._state(info.signal) : null;
      const sigVal = live ? (live.value ?? NaN) : sigState ? Number(sigState.state) : NaN;
      const measure = info.type === "measure";
      // Schloss (1.149.0): entriegelt und offen zählen wie ein offener Sensor, "klemmt" ist eine Störung
      const lock = info.type === "lock" ? lockView(st?.state) : null;
      // Eine Regel der Überwachung ist für diesen Sensor gerade "ausserhalb": sie läuft, bis der Wert wieder in Ordnung ist
      const alarm = measure && h._systems().some((sys) => Object.values(sys.monitor_active || {}).some((a) => a?.entity_id === id));
      return {
        id, info, systems, gone, battery, measure, alarm, lock, jammed: Boolean(lock?.fault) && !gone,
        value: measure && !gone && Number.isFinite(Number(st?.state)) ? Number(st.state) : null,
        unit: measure ? info.unit || st?.attributes?.unit_of_measurement || "" : "",
        name: h._name(id),
        area: info.area || this._t("noArea"),
        state: st?.state,
        // "Offen" gilt nur für Türen, Fenster und Ähnliches; Bewegung, Belegung und Anwesenheit haben den eigenen Filter "Belegung"
        occupied: !lock && st?.state === "on" && MOTION_CLASSES.has(info.device_class),
        open: lock ? lock.open && !gone : st?.state === "on" && !MOTION_CLASSES.has(info.device_class),
        low: battery !== null && battery < h._lowBattery(),
        signal: Number.isFinite(sigVal) ? { value: sigVal, unit: live ? (live.kind === "dbm" ? "dBm" : "LQI") : sigState.attributes.unit_of_measurement || "" } : null,
        // Letzte echte Änderung (offen <-> zu) vom Server; HA setzt last_changed bei jedem Neustart zurück, das gilt hier nicht
        changed: h._data?.last_changes?.[id] || null,
      };
    });
  }

  // filter: der gewählte Filter oder (für die Zähler der Pillen) ein anderer; Suche und Auswahlfelder gelten immer
  _matches(r, filter = this.filter) {
    if (this.sys && !r.systems.some((s) => s.entry === this.sys)) return false;
    if (this.area && r.area !== this.area) return false;
    if (this.type && (r.info.type || "other") !== this.type) return false;
    if (filter === "problems" && !(r.gone || r.low || r.alarm || r.jammed)) return false;
    if (filter === "open" && !r.open) return false;
    if (filter === "occupied" && !r.occupied) return false;
    if (filter === "battery" && !r.low) return false;
    if (filter === "offline" && !r.gone) return false;
    const q = this.q.trim().toLowerCase();
    if (!q) return true;
    return [r.name, r.id, r.area, r.info.integration, r.info.manufacturer, r.info.model, r.info.sw_version]
      .some((v) => String(v || "").toLowerCase().includes(q));
  }

  // Sortierwert je Spalte: Zahlen als Zahl, Texte als Text; leere Werte stehen immer am Ende, auch absteigend
  _sortKey(col, r) {
    switch (col) {
      case "area": return r.area;
      case "systems": return r.systems.map((s) => s.title).join(" ");
      // Erst nach Rang (nicht erreichbar, offen, in Ordnung), dann nach dem angezeigten Text: "ruhig" und "zu" stehen je beieinander
      case "state": return `${r.gone || r.jammed ? 0 : r.open || r.occupied || r.alarm ? 1 : 2}|${this._stateLabel(r)}`;
      case "battery": return r.battery;
      case "forecast": {
        const d = r.info.battery ? this.host._forecast?.[r.info.battery] : null;
        return Number.isFinite(Number(d)) && d !== null ? Number(d) : null;
      }
      case "signal": return r.signal ? r.signal.value : null;
      case "firmware": return r.info.sw_version || null;
      case "model": return [r.info.manufacturer, r.info.model].filter(Boolean).join(" ") || null;
      case "integration": return r.info.integration || null;
      case "changed": return r.changed ? Date.parse(r.changed) || null : null;
      default: return r.name;
    }
  }

  _sorted(rows) {
    const col = this.view.sort;
    const sign = this.view.dir === "desc" ? -1 : 1;
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
    return rows.sort((a, b) => {
      const x = this._sortKey(col, a);
      const y = this._sortKey(col, b);
      const nx = x === null || x === undefined || x === "";
      const ny = y === null || y === undefined || y === "";
      if (nx !== ny) return nx ? 1 : -1;
      const c = nx ? 0 : typeof x === "number" && typeof y === "number" ? x - y : collator.compare(String(x), String(y));
      return c * sign || collator.compare(a.name, b.name);
    });
  }

  // ----- Darstellung -----

  // Auswahl nach Anlage, Bereich und Art. Am Handy stehen sie unter dem festen Kopf in einer eigenen Zeile, die beim Scrollen darunter verschwindet
  // (selectsHtml, seit 1.171.0, Wunsch des Nutzers 2026-12-07: "mehr Platz für den Plan"); Leiste, Suche und Pillen bleiben stehen.
  _selects() {
    const systems = this.host._systems();
    const areas = [...new Set(this.rows().map((r) => r.area))].sort((a, b) => a.localeCompare(b));
    const sysSel = systems.length > 1
      ? `<select class="ag-select" data-list="sys" aria-label="${esc(this._t("allSystems"))}"><option value="">${esc(this._t("allSystems"))}</option>${systems.map((s) => `<option value="${esc(s.entry_id)}" ${this.sys === s.entry_id ? "selected" : ""}>${esc(s.title)}</option>`).join("")}</select>`
      : "";
    const areaSel = `<select class="ag-select" data-list="area" aria-label="${esc(this._t("allAreas"))}"><option value="">${esc(this._t("allAreas"))}</option>${areas.map((a) => `<option ${this.area === a ? "selected" : ""}>${esc(a)}</option>`).join("")}</select>`;
    const typeSel = `<select class="ag-select" data-list="type" aria-label="${esc(this._t("allTypes"))}"><option value="">${esc(this._t("allTypes"))}</option>${TYPES.map(([k, , label]) => `<option value="${k}" ${this.type === k ? "selected" : ""}>${esc(this._t(label))}</option>`).join("")}${this.rows().some((r) => r.measure) ? `<option value="measure" ${this.type === "measure" ? "selected" : ""}>${esc(this._t("filterMeasure"))}</option>` : ""}${this.rows().some((r) => r.lock) ? `<option value="lock" ${this.type === "lock" ? "selected" : ""}>${esc(this._t("filterLocks"))}</option>` : ""}</select>`;
    return `${sysSel}${areaSel}${typeSel}`;
  }

  selectsHtml() {
    return `<div class="ag-tools ag-ov-selrow">${this._selects()}</div>`;
  }

  toolsHtml() {
    // Am Handy stehen die Auswahlfelder ausserhalb des festen Kopfs (selectsHtml); sonst in der Werkzeugzeile wie bisher
    const selects = this.host.hasAttribute("narrow") ? "" : this._selects();
    return `<div class="ag-list-head"><h2 class="ag-h2">${esc(this._t("listTitle"))}</h2><span class="ag-t2 ag-list-count"></span></div>
      <div class="ag-tools">
        <label class="list-search">${ic("search", 18)}<input type="search" data-list="search" placeholder="${esc(this._t("search"))}" value="${esc(this.q)}" aria-label="${esc(this._t("search"))}">
          <button class="ag-clear" data-list="clear" aria-label="${esc(this._t("clearSearch"))}" ${this.q ? "" : "hidden"}>${ic("close", 16)}</button></label>
        <span class="ag-lchips"></span>${selects}
        ${this.host._segHtml("layout", this._layouts().map(([k, label, icon]) => [k, this._t(label), icon]), this.layout, "data-list-layout", "small ag-layoutseg")}
        ${this.host.hasAttribute("narrow") ? "" : `<select class="ag-select" data-list="group" aria-label="${esc(this._t("viewGroup"))}">${GROUPS.map((g) => `<option value="${g}" ${this.view.group === g ? "selected" : ""}>${esc(this._t(GROUP_LABEL[g]))}</option>`).join("")}</select>`}
        <button class="ag-btn ag-toolbtn" data-list="view" title="${esc(this._t("view"))}" aria-label="${esc(this._t("view"))}">${ic("viewOptions", 20)}${esc(this._t("view"))}</button></div>`;
  }

  chipsHtml(rows) {
    const n = (f) => rows.filter((r) => this._matches(r, f)).length;
    return [["all", "filterAll"], ["problems", "filterProblems"], ["open", "filterOpen"], ["occupied", "filterOccupied"], ["battery", "filterLowBattery"], ["offline", "filterOffline"]]
      .map(([k, label]) => {
        const count = n(k);
        return `<button class="ag-chip ${this.filter === k ? "on" : ""} ${count || k === "all" ? "" : "zero"}" data-list="filter" data-filter="${k}">${esc(this._t(label))} <span class="ag-t2">${count}</span></button>`;
      }).join("");
  }

  bodyHtml(rows, narrow) {
    if (this.layout === "cameras") return this.host.cameras.tilesHtml(narrow); // Kameras (2.48.0): auch ohne Sensoren der Anlage
    if (!this.members().size) return `<div class="ag-card ag-empty"><span class="ag-t2">${esc(this._t("noMembers"))}</span></div>`;
    // Plan (1.112.0): die Filter blenden Sensoren auf dem Plan nur aus, sie leeren ihn nie
    if (this.layout === "plan") return this.host.plan.bodyHtml(rows, narrow);
    const shown = this._sorted(rows.filter((r) => this._matches(r)));
    if (!shown.length) return `<div class="ag-card ag-empty"><span class="ag-t2">${esc(this._t("noSensors"))}</span></div>`;
    const groups = this._groups(shown);
    return this.layout === "cards" ? this._cards(groups, narrow) : this._table(groups);
  }

  // Gruppen der Ansicht als [Titel, Zeilen, Symbol]: nach Bereich und Anlage alphabetisch, nach Sensorart in der Reihenfolge des
  // Filters "Alle Arten" (Türen, Fenster, Bewegung, …). Ein Sensor mehrerer Anlagen steht bei "Anlage" in jeder seiner Gruppen.
  _groups(rows) {
    const by = this.view.group;
    if (by === "none") return [[null, rows]];
    const known = new Set(TYPES.map(([k]) => k));
    const map = new Map();
    for (const r of rows) {
      const keys = by === "system" ? r.systems.map((s) => s.title) : by === "type" ? [known.has(r.info.type) || r.info.type === "measure" || r.info.type === "lock" ? r.info.type : "other"] : [r.area];
      for (const k of keys) {
        if (!map.has(k)) map.set(k, []);
        map.get(k).push(r);
      }
    }
    if (by === "type") return [...TYPES.filter(([k]) => map.has(k)).map(([k, icon, label]) => [this._t(label), map.get(k), icon]), ...(map.has("measure") ? [[this._t("filterMeasure"), map.get("measure"), "thermo"]] : []), ...(map.has("lock") ? [[this._t("filterLocks"), map.get("lock"), "lockShut"]] : [])];
    return [...map].sort((a, b) => a[0].localeCompare(b[0]));
  }

  _cell(col, r) {
    const h = this.host;
    switch (col) {
      case "area": return esc(r.area);
      case "systems": return r.systems.map((s) => `<span class="ag-ztag" title="${esc(s.title)}">${h._systems().length > 1 ? `${esc(s.title)}: ` : ""}${s.modes.length ? s.modes.map((m) => esc(this._t(ZONE_SHORT[m]))).join(" · ") : esc(this._t(s.monitor ? "wfMonitor" : s.lock ? "lockDisplayOnly" : "optAlways"))}</span>`).join(" ");
      case "state": return this._stateHtml(r);
      case "battery": return this._batteryHtml(r);
      case "forecast": return this._forecastHtml(r) || `<span class="ag-t2">–</span>`;
      case "signal": return this._signalHtml(r);
      case "firmware": return esc(r.info.sw_version || "–");
      case "model": return `${esc(r.info.manufacturer || "–")}<div class="ag-t2 ag-small">${txt(r.info.model || "")}</div>`;
      case "integration": return esc(r.info.integration || "–");
      case "changed": return r.changed ? `<span title="${esc(h._fmtTime(r.changed))}">${esc(h._fmtAgo(r.changed))}</span>` : "–";
    }
    return "";
  }

  // Messwert: der Wert mit Einheit (eine Nachkommastelle, ohne überflüssige Null), nie ein Zustandswort
  _valueText(r) {
    if (r.value === null) return "–";
    const num = r.value.toLocaleString(this.host._locale, { maximumFractionDigits: Math.abs(r.value) >= 100 ? 0 : 1 });
    return `${num}${r.unit ? ` ${r.unit}` : ""}`;
  }

  _stateLabel(r) {
    if (r.gone) return this._t("stUnavailable");
    if (r.measure) return this._valueText(r);
    if (r.lock) return this._t(r.lock.text);
    const motion = MOTION_CLASSES.has(r.info.device_class);
    if (r.open || r.occupied || r.alarm) return this._t(motion ? "stDetected" : "stOpen");
    return this._t(motion ? "stClear" : "stClosed");
  }

  _stateHtml(r) {
    return `<span class="ag-tag ${r.gone || r.jammed ? "err" : r.open || r.occupied || r.alarm ? "warn" : r.measure ? "none" : "ok"}">${esc(this._stateLabel(r))}</span>`;
  }

  // Prognose aus alarmageddon/battery_forecast (kommt nach der Liste); ohne genug Verlauf nichts
  _forecastHtml(r) {
    const days = r.info.battery ? this.host._forecast?.[r.info.battery] : null;
    if (days === null || days === undefined) return "";
    let text;
    if (days < 1) text = this._t("fcNow");
    else if (days < 60) text = this._t("fcDays", { count: Math.round(days) });
    else if (days < 365) text = this._t("fcMonths", { count: Math.round(days / 30) });
    else text = this._t("fcYear");
    return `<span class="ag-fc ${days < 30 ? "warn" : ""}" title="${esc(this._t("fcHint"))}">${ic("timer", 14)} ${esc(text)}</span>`;
  }

  _batteryHtml(r) {
    if (r.battery === null) return `<span class="ag-t2">${r.info.battery ? "–" : esc(this._t("mains"))}</span>`;
    const w = Math.max(4, Math.min(100, r.battery));
    return `<span class="ag-bat ${r.low ? "low" : ""}"><i><s style="width:${w}%"></s></i>${r.battery} %</span>`;
  }

  // Empfang je nach Integration als dBm oder LQI; Stufe aus dem Wert (wie ha-device-panel)
  _signalHtml(r) {
    if (!r.signal) return `<span class="ag-t2">–</span>`;
    const { value, unit } = r.signal;
    const dbm = /dbm/i.test(unit) || value < 0;
    const level = dbm ? (value >= -60 ? 4 : value >= -70 ? 3 : value >= -80 ? 2 : 1) : (value >= 150 ? 4 : value >= 100 ? 3 : value >= 60 ? 2 : 1);
    const bars = [1, 2, 3, 4].map((i) => `<i class="${i <= level ? "on" : ""}" style="height:${3 + i * 3}px"></i>`).join("");
    return `<span class="ag-sig l${level}"><span class="ag-bars">${bars}</span>${esc(dbm ? `${value} dBm` : `LQI ${value}`)}</span>`;
  }

  _table(groups) {
    const cols = this.colsOn();
    // Spaltenköpfe sortieren (Klick wechselt Richtung); Pfeil an der gewählten Spalte
    const th = (key, label) => {
      const on = this.view.sort === key;
      return `<th aria-sort="${on ? (this.view.dir === "desc" ? "descending" : "ascending") : "none"}"><button type="button" class="ag-sortbtn ${on ? "on" : ""}" data-list="sort" data-key="${key}" title="${esc(this._t("sortBy", { column: label }))}">${esc(label)}<span class="ag-sortic">${on ? ic(this.view.dir === "desc" ? "arrowDown" : "arrowUp", 14) : ""}</span></button></th>`;
    };
    const head = `<tr>${th("name", this._t("colName"))}${cols.map((c) => th(c, this._t(COL_LABEL[c]))).join("")}<th></th></tr>`;
    const body = groups.map(([g, rows]) => `${g !== null ? `<tr class="grp"><td colspan="${cols.length + 2}">${esc(g)} · ${rows.length}</td></tr>` : ""}${rows.map((r) => {
      const icon = this._icon(r);
      return `<tr class="ag-lrow ${r.gone ? "bad" : ""} ${!r.gone && (r.open || r.occupied || r.alarm) ? "act" : ""}" data-act="more" data-entity="${esc(r.id)}"><td><div class="ag-nm"><span class="ag-av ${r.gone ? "missing" : r.open || r.occupied || r.alarm ? "open" : ""}">${ic(r.gone ? "offline" : icon, 18)}</span><div>${esc(r.name)}<small>${txt(this._typeLabel(r))}</small></div></div></td>
        ${cols.map((c) => `<td>${this._cell(c, r)}</td>`).join("")}<td style="width:40px"><span class="ag-cbtn">${ic("chevRight", 16)}</span></td></tr>`;
    }).join("")}`).join("");
    return `<div class="ag-card ag-table-wrap ag-stickwrap"><table class="ag-table ag-ltable">${head}${body}</table></div>`;
  }

  // Karten: eine je Sensor mit allen Angaben der gewählten Spalten; auf dem Desktop als Raster, auf dem Handy untereinander
  _cards(groups, narrow = false) {
    const fields = this.fieldsOn();
    const on = (c) => fields.includes(c);
    return `<div class="ag-mcards ${narrow ? "" : "grid"}">${groups.map(([g, rows, gi]) => `${g !== null ? `<div class="ag-group-label ag-group-head">${gi ? ic(gi, 18) : ""}<b>${esc(g)}</b><span class="ag-t2">${rows.length}</span></div>` : ""}${rows.map((r) => {
      const icon = this._icon(r);
      const meta = [this._batteryHtml(r), on("forecast") ? this._forecastHtml(r) : "", on("signal") ? this._signalHtml(r) : "",
        r.info.sw_version && on("firmware") ? `<span class="ag-t2">${ic("chip", 14)} ${esc(r.info.sw_version)}</span>` : ""].filter(Boolean).join("");
      const metaCount = 1 + ["forecast", "signal", "firmware"].filter(on).length;
      // Feste Zeilen (1.29.0): jede eingeschaltete Angabe steht immer da, fehlende als "–", damit alle Karten gleich hoch sind
      const facts = [
        on("model") ? [this._t("colModel"), [r.info.manufacturer, r.info.model].filter(Boolean).join(" ")] : null,
        on("integration") ? [this._t("colIntegration"), r.info.integration] : null,
        on("changed") ? [this._t("colChanged"), r.changed ? this.host._fmtAgo(r.changed) : ""] : null,
      ].filter(Boolean).map(([k, v]) => `<div><span class="ag-t2">${esc(k)}</span><b title="${esc(v || "")}">${esc(v || "–")}</b></div>`).join("");
      return `<div class="ag-card ag-mcard ag-lcard ${!r.gone && (r.open || r.occupied || r.alarm) ? "act" : ""}" data-act="more" data-entity="${esc(r.id)}"><div class="ag-mcard-top"><span class="ag-av ${r.gone ? "missing" : r.open || r.occupied || r.alarm ? "open" : ""}">${ic(r.gone ? "offline" : icon, 18)}</span>
        <div style="flex:1;min-width:0"><div class="ag-lname" title="${esc(r.name)}">${esc(r.name)}</div><div class="ag-t2 ag-small ag-lsub">${txt(this._typeLabel(r))} · ${esc(r.area)}</div></div>${this._stateHtml(r)}</div>
        ${on("systems") ? `<div class="ag-lz">${this._cell("systems", r)}</div>` : ""}<div class="ag-lmeta ${metaCount > 2 ? "two" : ""}">${meta}</div>${facts ? `<div class="ag-lfacts">${facts}</div>` : ""}</div>`;
    }).join("")}`).join("")}</div>`;
  }

  // Symbol der Zeile: bei einem Schloss (1.149.0) je Zustand das geschlossene oder offene Schloss
  _icon(r) {
    if (r.lock) return r.lock.icon;
    return (DC[r.info.device_class] || ["sensor"])[0];
  }

  _typeLabel(r) {
    if (r.lock) return this._t("typeLock");
    const [, label] = DC[r.info.device_class] || ["sensor", "dcOther"];
    return this._t(label);
  }

  viewDialogHtml() {
    const seg = (key, items) => `<div class="ag-seg small" data-seg="view-${key}">${items.map(([v, label, icon]) => `<button data-list="vset" data-key="${key}" data-value="${v}" class="${(key === "layout" ? this.layout : this.view[key]) === v ? "on" : ""}">${icon ? ic(icon, 20) : ""}<span>${esc(this._t(label))}</span></button>`).join("")}</div>`;
    // Spalten und Angaben: Schalter links, rechts der Greifer zum Umordnen (1.132.0, Wunsch des Nutzers 2026-12-03: ziehen statt Pfeile; mit der
    // Tastatur die Pfeiltasten am Greifer). Je Gerät (Handy, Desktop) eigene Einstellung
    const rows = (set) => this.view[set].map(([k, on]) => `<div class="ag-colrow" data-col-row data-set="${set}" data-key="${k}"><span>${esc(this._t(COL_LABEL[k]))}</span>
        <button type="button" class="ag-iconbtn ag-colgrip" data-list="grip" data-set="${set}" data-key="${k}" aria-label="${esc(this._t("colGrip", { name: this._t(COL_LABEL[k]) }))}" title="${esc(this._t("colGripTitle"))}">${ic("grip", 20)}</button>
        <button class="ag-toggle ${on ? "on" : ""}" data-list="col" data-set="${set}" data-key="${k}" role="switch" aria-checked="${on}" aria-label="${esc(this._t(COL_LABEL[k]))}"></button></div>`).join("");
    return `<div class="ag-dlg-body">${iconTitle("viewOptions", "on", this._t("viewTitle"))}
      <div class="ag-t2 ag-small">${txt(this._t(this.kind === "mobile" ? "viewForMobile" : "viewForDesktop"))}</div>
      ${chapter(this._t("viewLayout"), seg("layout", this._layouts()))}
      ${this.layout === "plan" ? this._planHtml() : this.layout === "cameras" ? "" : `${chapter(this._t("viewGroup"), seg("group", [["area", "groupArea", "area"], ["type", "groupType", "sensor"], ["system", "groupSystem", "shield"], ["none", "groupNone", "minus"]]))}
      ${chapter(this._t("viewSort"), `<select class="ag-input" data-list="vsort" aria-label="${esc(this._t("viewSort"))}">${["name", ...COLUMNS].map((k) => `<option value="${k}" ${this.view.sort === k ? "selected" : ""}>${esc(this._t(k === "name" ? "colName" : COL_LABEL[k]))}</option>`).join("")}</select>
      <div style="margin-top:8px">${seg("dir", [["asc", "dirAsc", "orderUp"], ["desc", "dirDesc", "orderDown"]])}</div>`)}
      ${/* Nur, was zur gewählten Darstellung gehört (2.1.3, Wunsch des Nutzers 2026-12-10): Spalten bei der Liste, Angaben bei den Karten */ ""}
      ${this.layout === "cards" ? "" : chapter(this._t("viewColumns"), `<div class="ag-colist">${rows("cols")}</div>`)}
      ${this.layout === "cards" ? chapter(this._t("viewFields"), `<div class="ag-colist">${rows("fields")}</div>`) : ""}`}
      ${this._namesHtml()}
      ${this._homeHtml()}
      <div class="ag-dlg-btns"><button class="ag-btn" data-list="vreset" style="margin-right:auto">${esc(this._t("viewReset"))}</button><button class="ag-btn primary" data-list="vdone">${esc(this._t("done"))}</button></div></div>`;
  }

  // Optionen der Ansicht "Plan" (1.112.0): gelten je Gerät wie der Rest der Ansicht; Gruppierung, Sortierung, Spalten und Angaben gehören nur zu Liste und Karten
  _planHtml() {
    const p = this.view.plan;
    const row = (key, label, hint) => `<div class="ag-colrow ag-namesrow"><span class="ag-settx"><b>${esc(this._t(label))}</b><small>${txt(this._t(hint))}</small></span>
        <button class="ag-toggle ${p[key] ? "on" : ""}" data-list="vplan" data-key="${key}" role="switch" aria-checked="${p[key]}" aria-label="${esc(this._t(label))}"></button></div>`;
    const glow = `<div class="ag-seg small" data-seg="view-glow">${PLAN_GLOWS.map((v) => `<button data-list="vplan" data-key="glow" data-value="${v}" class="${p.glow === v ? "on" : ""}"><span>${esc(this._t(`plGlow_${v}`))}</span></button>`).join("")}</div>`;
    return `${chapter(this._t("viewPlan"), `<div class="ag-colist">${row("names", "plOptNames", "plOptNamesHint")}${row("rooms", "plOptRooms", "plOptRoomsHint")}${row("dark", "plOptDark", "plOptDarkHint")}</div>`)}
      ${chapter(this._t("plOptGlow"), glow, this._t("plOptGlowHint"))}`;
  }

  // Namen der Sensoren (1.12.0): "Gerät - Sensor" (an, Standard) oder nur der Name des Sensors. Anders als der Rest der Ansicht gilt das
  // für alle Geräte und auch für die Meldungen: gespeichert wird auf dem Server, die Namen kommen danach neu von dort.
  _withDevice() {
    return this.host._data?.display?.names_with_device !== false;
  }

  _useAlias() {
    return this.host._data?.display?.use_display_names !== false;
  }

  // Zwei Schalter (1.126.0, Entscheid des Nutzers): "Anzeigenamen verwenden" und, für Sensoren ohne Anzeigenamen, "Gerätename vor dem Sensornamen".
  // Seit 1.163.0 (Wunsch des Nutzers 2026-12-06) wie jede Einstellungszeile mit Symbol links vor dem Schalter: das Etikett des Anzeigenamens
  // (wie im Sensorblatt) und der Chip des Geräts (wie der Reiter "Gerät"), in der Akzentfarbe, solange der Schalter an ist
  _namesHtml() {
    const on = this._withDevice();
    const alias = this._useAlias();
    const busy = this.namesBusy ? "disabled" : "";
    return chapter(this._t("viewNames"), `<div class="ag-colist"><div class="ag-colrow ag-namesrow">${rowIcon("label", alias)}<span class="ag-settx"><b>${esc(this._t("viewNamesAlias"))}</b><small>${txt(this._t(alias ? "viewNamesAliasOn" : "viewNamesAliasOff"))}</small></span>
        <button class="ag-toggle ${alias ? "on" : ""}" data-list="alias" role="switch" aria-checked="${alias}" aria-label="${esc(this._t("viewNamesAlias"))}" ${busy}></button></div>
      <div class="ag-colrow ag-namesrow">${rowIcon("chip", on)}<span class="ag-settx"><b>${esc(this._t("viewNamesDevice"))}</b><small>${txt(this._t(on ? "viewNamesOn" : "viewNamesOff"))}</small></span>
        <button class="ag-toggle ${on ? "on" : ""}" data-list="names" role="switch" aria-checked="${on}" aria-label="${esc(this._t("viewNamesDevice"))}" ${busy}></button></div></div>
      <div class="ag-t2 ag-small ag-namesnote">${txt(this._t("viewNamesAll"))}</div>`);
  }

  // Kapitel "Standardansicht" (1.131.0): ganz unten im Fenster; die Erklärung steht in der aufklappbaren Zeile unter dem Titel (seit 1.132.1)
  _homeHtml() {
    const home = this.view.home;
    const t = (k) => esc(this._t(k));
    const seg = (name, key, items, cur) => `<div class="ag-seg small" data-seg="view-${name}">${items.map(([v, label, icon]) => `<button data-list="vhome" data-key="${key}" data-value="${v}" class="${cur === v ? "on" : ""}" aria-pressed="${cur === v}">${icon ? ic(icon, 20) : ""}<span>${t(label)}</span></button>`).join("")}</div>`;
    // Dieselbe aufklappbare Zeile wie "Was ist im Backup?" (1.132.1, Wunsch des Nutzers), über der Auswahl (seit 1.133.0), nie daneben
    const info = `<details class="ag-st-about ag-home-about" ${this.homeInfo ? "open" : ""}><summary data-list="vhome-info">${ic("info", 16)}<span>${t("homeInfoLabel")}</span></summary><p data-home-text>${t("homeInfoText")}</p></details>`;
    const layouts = home.mode === "overview"
      ? `<div class="ag-home-sub"><div class="ag-t2 ag-small">${t("homeLayout")}</div>${seg("homelayout", "layout", [["last", "homeLast", "history"], ...this._layouts()], this._layouts().some(([k]) => k === home.layout) ? home.layout : "last")}</div>` : "";
    return chapter(this._t("homeTitle"), `${info}<div class="ag-home-row">${seg("home", "mode", [["keep", "homeKeep", "restore"], ["overview", "tabOverview", "shieldHome"], ["log", "tabLog", "groups"]], home.mode)}</div>${layouts}`);
  }

  // Was im Kapitel "Standardansicht" neu erscheint (Darstellung der Übersicht, Erklärung), steht ganz unten im Fenster und läge sonst unter
  // dem Rand: das Fenster rollt so weit, dass es ganz zu sehen ist (1.132.1, Wunsch des Nutzers). Nie zurück nach oben.
  _revealHome(selector) {
    const dlg = this.host._root.getElementById("ag-view");
    const el = dlg?.querySelector(selector);
    const box = el?.closest(".ag-dlg-body");
    if (!el || !box) return;
    // Die Fusszeile klebt im Rollbereich unten (Handy): sichtbar ist nur, was über ihr liegt
    const foot = dlg.querySelector(".ag-dlg-btns");
    const limit = Math.min(box.getBoundingClientRect().bottom, foot ? foot.getBoundingClientRect().top : Infinity);
    const over = el.getBoundingClientRect().bottom + 12 - limit;
    if (over > 0) box.scrollTo({ top: box.scrollTop + over, behavior: "smooth" });
  }

  _redrawView() {
    const dlg = this.host._root.getElementById("ag-view");
    if (!dlg?.open) return;
    this.host._setHtml(dlg, this.viewDialogHtml());
    this.host._placePills();
  }

  async _setNames(on, key = "names_with_device") {
    const h = this.host;
    if (this.namesBusy || !h._data) return;
    const before = h._data.display;
    this.namesBusy = true;
    h._data.display = { ...(before || {}), [key]: on };
    this._redrawView();
    try {
      await h._hass.callWS({ type: "alarmageddon/save_display", [key]: on });
      await h._fetch(); // die Namen kommen vom Server: Liste, Karten und Kacheln zeichnen danach neu
    } catch (err) {
      if (h._data) h._data.display = before;
      h._toast(h._t("saveFailed", { message: errText(err) })); // wie überall (PSHELL-14: ein Objekt ohne message zeigte "[object Object]")
    } finally {
      this.namesBusy = false;
      this._redrawView();
    }
  }

  // ----- Ereignisse; true = erledigt -----

  onClick(el) {
    if (el.dataset.listLayout) {
      this.view.layout = el.dataset.listLayout;
      this._saveView();
      el.closest(".ag-seg")?.querySelectorAll(":scope > button").forEach((b) => b.classList.toggle("on", b === el));
      this.host._placePills();
      this.host._renderList();
      return true;
    }
    const act = el.dataset.list;
    if (!act) return false;
    if (act === "filter") {
      this.filter = this.filter === el.dataset.filter && el.dataset.filter !== "all" ? "all" : el.dataset.filter;
      this.host._renderList();
    } else if (act === "clear") {
      const input = this.host._root.querySelector('[data-list="search"]');
      input.value = "";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.focus();
    } else if (act === "view") {
      const dlg = this.host._root.getElementById("ag-view");
      this.host._setHtml(dlg, this.viewDialogHtml());
      dlg.showModal();
      this.host._placePills();
    } else if (act === "sort") {
      const key = el.dataset.key;
      this.view.dir = this.view.sort === key && this.view.dir === "asc" ? "desc" : "asc";
      this.view.sort = key;
      this._saveView();
      this.host._renderList();
    } else if (act === "vset") {
      this.view[el.dataset.key] = el.dataset.value;
      this._applyView();
    } else if (act === "vplan") {
      const plan = { ...this.view.plan };
      if (el.dataset.key === "glow") plan.glow = Number(el.dataset.value);
      else plan[el.dataset.key] = !plan[el.dataset.key];
      this.view.plan = sanitizePlan(plan);
      this._applyView();
    } else if (act === "alias") {
      this._setNames(!this._useAlias(), "use_display_names");
    } else if (act === "names") {
      this._setNames(!this._withDevice());
    } else if (act === "col") {
      const set = el.dataset.set;
      this.view[set] = this.view[set].map(([k, on]) => [k, k === el.dataset.key ? !on : on]);
      this._applyView();
    } else if (act === "grip") {
      return true; // der Greifer wird gezogen (onPointerDown) oder mit den Pfeiltasten bedient (onKeyDown); ein Klick tut nichts
    } else if (act === "vhome") {
      const key = el.dataset.key === "layout" ? "layout" : "mode";
      const allowed = key === "layout" ? HOME_LAYOUTS : HOME_MODES;
      if (!allowed.includes(el.dataset.value)) return true;
      this.view.home = { ...this.view.home, [key]: el.dataset.value };
      this._saveView();
      this._redrawView();
      if (key === "mode" && el.dataset.value === "overview") {
        this._revealHome(".ag-home-sub");
        // Das Fenster ändert nach dem Neuzeichnen noch seine Höhe (Fusszeile, Schriften): nach kurzer Zeit noch einmal prüfen
        setTimeout(() => this._revealHome(".ag-home-sub"), 350);
      }
    } else if (act === "vhome-info") {
      // Das <details> klappt selbst auf und zu (wie "Was ist im Backup?"); hier nur merken und das Aufgeklappte ins Bild rollen
      this.homeInfo = !el.closest("details")?.open;
      if (this.homeInfo) requestAnimationFrame(() => this._revealHome("[data-home-text]"));
    } else if (act === "vreset") {
      this.view = defaultView(this.kind);
      this._applyView();
    } else if (act === "vdone") {
      this.host._closeDialog("ag-view");
    } else {
      return false;
    }
    return true;
  }

  // ----- Spalten und Angaben umordnen (1.132.0): am Greifer ziehen. Während des Ziehens wird nichts neu gezeichnet (nichts flackert): die Zeile
  // ist hervorgehoben, eine Linie in der Akzentfarbe zeigt die Stelle; erst beim Loslassen wird umgeordnet. Zeiger-Ereignisse am Fenster (LEARNINGS). -----

  _move(set, from, slot) {
    const list = [...this.view[set]];
    if (from < 0 || from >= list.length || slot === from || slot === from + 1) return false;
    const [item] = list.splice(from, 1);
    list.splice(slot > from ? slot - 1 : slot, 0, item);
    this.view[set] = list;
    return true;
  }

  onPointerDown(ev) {
    const grip = ev.target?.closest?.('#ag-view [data-list="grip"]');
    if (!grip || this.drag || (ev.pointerType === "mouse" && ev.button !== 0)) return false;
    const row = grip.closest(".ag-colrow");
    const box = row?.parentElement;
    if (!box) return false;
    ev.preventDefault(); // kein Markieren von Text, kein Scrollen der Seite
    const line = box.ownerDocument.createElement("i");
    line.className = "ag-col-drop";
    line.hidden = true;
    line.setAttribute("aria-hidden", "true");
    box.appendChild(line);
    row.classList.add("drag");
    box.classList.add("sorting");
    try {
      grip.setPointerCapture(ev.pointerId);
    } catch {
      /* ohne Zeigerfang: die Zuhörer am Fenster reichen */
    }
    this.drag = { set: grip.dataset.set, key: grip.dataset.key, row, box, line, grip, id: ev.pointerId, y: ev.clientY, slot: null, raf: 0 };
    this._dragPlace();
    return true;
  }

  onPointerMove(ev) {
    const d = this.drag;
    if (!d || ev.pointerId !== d.id) return;
    d.y = ev.clientY;
    this._dragPlace();
    this._dragScroll();
  }

  // Die Stelle unter dem Zeiger: vor welcher Zeile eingefügt würde (0 bis Anzahl); an der eigenen Stelle gibt es keine Linie
  _dragPlace() {
    const d = this.drag;
    const rows = [...d.box.querySelectorAll(":scope > .ag-colrow")];
    const from = rows.indexOf(d.row);
    let slot = 0;
    for (const r of rows) {
      const b = r.getBoundingClientRect();
      if (d.y > b.top + b.height / 2) slot += 1;
    }
    d.from = from;
    if (slot === from || slot === from + 1) {
      d.slot = null;
      d.line.hidden = true;
      return;
    }
    d.slot = slot;
    const at = slot < rows.length ? rows[slot].offsetTop : rows[rows.length - 1].offsetTop + rows[rows.length - 1].offsetHeight;
    d.line.style.top = `${at}px`;
    d.line.hidden = false;
  }

  // Am Rand des Fensters rollt die Liste mit, solange gezogen wird
  _dragScroll() {
    const d = this.drag;
    if (!d || d.raf) return;
    const body = d.box.closest(".ag-dlg-body");
    if (!body) return;
    const step = () => {
      d.raf = 0;
      if (this.drag !== d) return;
      const b = body.getBoundingClientRect();
      const edge = 56;
      const speed = d.y < b.top + edge ? -Math.ceil((b.top + edge - d.y) / 6) : d.y > b.bottom - edge ? Math.ceil((d.y - (b.bottom - edge)) / 6) : 0;
      if (!speed) return;
      const before = body.scrollTop;
      body.scrollTop = before + Math.max(-18, Math.min(18, speed));
      if (body.scrollTop === before) return;
      this._dragPlace();
      d.raf = window.requestAnimationFrame(step);
    };
    d.raf = window.requestAnimationFrame(step);
  }

  onPointerEnd(ev) {
    const d = this.drag;
    if (!d || (ev && ev.pointerId !== undefined && ev.pointerId !== d.id)) return;
    this.drag = null;
    window.cancelAnimationFrame(d.raf);
    try {
      d.grip.releasePointerCapture(d.id);
    } catch {
      /* schon frei */
    }
    d.line.remove();
    d.row.classList.remove("drag");
    d.box.classList.remove("sorting");
    if (ev?.type === "pointercancel" || d.slot === null) return;
    if (this._move(d.set, d.from, d.slot)) {
      this._applyView();
      this._focusGrip(d.set, d.key);
    }
  }

  _focusGrip(set, key) {
    this.host._root.querySelector(`#ag-view [data-list="grip"][data-set="${set}"][data-key="${key}"]`)?.focus({ preventScroll: true });
  }

  // Tastatur-Ersatz: Pfeil hoch und runter am Greifer verschieben die Zeile um eine Stelle
  onKeyDown(ev) {
    const grip = ev.target?.closest?.('#ag-view [data-list="grip"]');
    if (!grip || !["ArrowUp", "ArrowDown"].includes(ev.key)) return false;
    ev.preventDefault();
    const set = grip.dataset.set;
    const from = this.view[set].findIndex(([k]) => k === grip.dataset.key);
    if (this._move(set, from, ev.key === "ArrowUp" ? from - 1 : from + 2)) {
      this._applyView();
      this._focusGrip(set, grip.dataset.key);
    }
    return true;
  }

  _applyView() {
    this._saveView();
    const dlg = this.host._root.getElementById("ag-view");
    // Über _setHtml: das Fenster behält seine Scrollposition (sonst springt es bei jedem Klick nach oben)
    this.host._setHtml(dlg, this.viewDialogHtml());
    this.host._placePills();
    this.host._renderList();
  }

  onInput(el) {
    if (el.dataset.list !== "search") return false;
    this.q = el.value;
    this.host._root.querySelector('[data-list="clear"]').hidden = !this.q;
    this.host._renderList();
    return true;
  }

  onChange(el) {
    if (el.dataset.list === "sys") this.sys = el.value;
    else if (el.dataset.list === "area") this.area = el.value;
    else if (el.dataset.list === "type") this.type = el.value;
    else if (el.dataset.list === "group") {
      // Gruppierung direkt aus der Werkzeugleiste (dieselbe Einstellung wie in "Ansicht", je Gerät gemerkt)
      this.view.group = GROUPS.includes(el.value) ? el.value : "area";
      this._applyView();
      return true;
    } else if (el.dataset.list === "vsort") {
      this.view.sort = el.value;
      this._applyView();
      return true;
    } else return false;
    this.host._renderList();
    return true;
  }
}

