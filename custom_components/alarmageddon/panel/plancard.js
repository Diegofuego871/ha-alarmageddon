// Dashboard-Karte "Plan" (1.151.0, Wunsch und Entscheide des Nutzers vom 2026-12-05): der Plan einer Anlage als reine Ansicht, für jedes Dashboard
// und auch für Benutzer ohne Administratorrechte (Wand-Tablet), wenn die Anlage ihn freigegeben hat. Die Karte gehört zu genau einer Anlage.
//
// Sie zeichnet nichts selbst: Fläche, Stockwerke, Schloss und Mini-Fenster kommen von PlanUi (plan.js), die Zeilen der Sensoren von ListUi
// (list.js). Die Karte ist für beide der "host" und bietet genau die Felder und Methoden, die sie vom Panel erwarten; `viewer` sagt PlanUi, dass
// alles wegfällt, was ins Panel führt oder etwas ändert. Den Plan holt sie mit `alarmageddon/plan_view` (der Server entscheidet, wer ihn sieht),
// Zustände liest sie aus hass.states, Bilder mit der Anmeldung von Home Assistant als blob-Adresse. Sie ruft nie einen Dienst auf.
//
// plan.js und list.js lädt sie erst, wenn ein Dashboard sie zeigt: card.js läuft auf jeder Seite von Home Assistant.

const V = new URL(import.meta.url).search;
const { pickLang, pickLocale, translate, ensureLang } = await import(`./strings.js${V}`);
const { CSS } = await import(`./styles.js${V}`);
const { ic, esc, fitCtl, keepAboveKeyboard, credibleBattery, LOW_BATTERY, fmtStamp, accentColor, motionColor, MOTION_FALLBACK, isConnectionError } = await import(`./common.js${V}`);
const { installSeg } = await import(`./seg.js${V}`);

const KEY = "card"; // Kennung der Anlage innerhalb der Karte (die echte kennt ein Benutzer ohne Administratorrechte nicht)
const RELOAD_MS = 5 * 60000; // so oft fragt die Karte nach, ob sich der Plan geändert hat
const RETRY_FAST = 5000; // nach einem Verbindungsfehler
const RETRY_MS = 60000; // nach einem anderen Fehler
const NARROW_PX = 560; // schmaler ist die Karte "Handy" (Kurznamen der Stockwerke, Mini-Fenster mittig)
const GLOW_SECONDS = 60; // Bewegung leuchtet nach wie im Panel ohne eigene Wahl
// Grösse im Raster der Abschnitte (Zeile 56 px, Abstand 8 px): Standard 7 Zeilen (440 px), nie unter 5 (312 px), damit der Plan erkennbar bleibt
const GRID = { columns: 12, min_columns: 6, rows: 7, min_rows: 5 };
const MIN_PLAN_PX = 140; // kleinste Höhe der Fläche, auf die die Karte den Plan einpasst

// Eigene Stile: das Panel ist eine ganze Seite, die Karte ein Stück eines Dashboards. Die Fläche füllt die Karte; der Plan folgt der Höhe, die das
// Dashboard gibt (Abschnitte: feste Zeilen, Attribut "fill"), sonst der Breite, nie höher als der grösste Teil des Bildschirms.
const PLAN_CARD_CSS = `
:host { display: block; height: auto; background: transparent; font-size: 14px; }
:host([fill]) { height: 100%; }
.ag-plc { display: flex; flex-direction: column; gap: 8px; box-sizing: border-box; min-height: 260px; }
:host([fill]) .ag-plc { height: 100%; min-height: 0; }
.ag-plc > .ag-card { flex: 1 1 auto; min-height: 0; margin: 0; box-sizing: border-box; }
.ag-plc-title { margin: 0; font-size: 16px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
:host(:not([narrow])) .ag-plc .ag-pl-card, :host([narrow]) .ag-plc .ag-pl-card { --pl-vh: var(--plc-vh, 72vh); }
:host(:not([narrow])) .ag-plc .ag-pl-card .ag-pl-viewbox, :host([narrow]) .ag-plc .ag-pl-card .ag-pl-viewbox { width: min(100%, calc(var(--pl-vh) * 1000 / var(--plh, 700))); margin: 0 auto; }
:host([fill]) .ag-plc .ag-pl-card { overflow: hidden; }
.ag-plc-msg { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 24px 20px; text-align: center; color: var(--ag-text2); line-height: 1.4; }
.ag-plc-msg > .ag-oav { width: 48px; height: 48px; border-radius: 16px; }
.ag-plc-wait > svg { animation: ag-plc-spin 1.1s linear infinite; color: var(--ag-text3); }
@keyframes ag-plc-spin { to { transform: rotate(360deg); } }
.ag-plc > .ag-pl-note { flex: none; }
.ag-toast { position: fixed; }
`;

let modules = null;
let attempt = 0;
const loadModules = () => {
  if (modules) return modules;
  // Ein gescheitertes Laden nie merken (Review PERF-28). Viele Browser merken es sich selbst je Adresse (Chrome 153: der zweite import() derselben
  // Adresse scheitert ohne Anfrage), darum bekommt jeder weitere Versuch eine eigene; plan.js und list.js geben sie an ihre Module weiter
  const again = attempt ? `${V ? "&" : "?"}r=${attempt}` : "";
  modules = Promise.all([import(`./plan.js${V}${again}`), import(`./list.js${V}${again}`)]).then(([plan, list]) => ({ PlanUi: plan.PlanUi, ListUi: list.ListUi }), (err) => {
    modules = null;
    attempt += 1;
    throw err;
  });
  return modules;
};

class AlarmageddonPlanCard extends HTMLElement {
  constructor() {
    super();
    this._root = this.attachShadow({ mode: "open" });
    this._config = null;
    this._hass = null;
    this._lang = "en";
    this._view = null; // Antwort des Servers (Plan, Sensoren); null, solange nichts geladen ist
    this._data = null; // dieselben Daten in der Form, die PlanUi vom Panel kennt
    this._denied = false;
    this._failed = false;
    this._fails = 0;
    this._sig = "";
    this._last = null;
    // Was PlanUi vom Panel erwartet (siehe oben): reine Ansicht, immer die Übersicht im Layout "Plan", ohne Editor, Wiedergabe und Assistent
    this.viewer = true;
    this.planLegend = true;
    this._sel = KEY;
    this._tab = "overview";
    this.plan = null;
    this.list = null;
    this._root.innerHTML = `<style>${CSS}${PLAN_CARD_CSS}</style><div class="ag-plc"></div>`;
    this._wrap = this._root.querySelector(".ag-plc");
    this._root.addEventListener("click", (ev) => this._onClick(ev));
    this._root.addEventListener("change", (ev) => {
      if (ev.target.dataset?.pv) this.plan?.onChange(ev.target);
    });
    this._root.addEventListener("input", (ev) => {
      if (ev.target.dataset?.pv) this.plan?.onInput(ev.target);
    });
    this._root.addEventListener("keydown", (ev) => this.plan?.onKeyDown(ev));
    this._root.addEventListener("focusin", (ev) => {
      const el = ev.target;
      if (el?.matches?.("[data-pv=zoom-value]")) keepAboveKeyboard(el, el.closest(".ag-pl-ctl"));
    });
    this._root.addEventListener("pointerdown", (ev) => this.plan?.onPointerDown(ev));
    this._root.addEventListener("pointerover", (ev) => this.plan?.onPointerOver(ev));
    this._onMove = (ev) => this.plan?.onPointerMove(ev);
    this._onEnd = (ev) => this.plan?.onPointerEnd(ev);
    this._onVisible = () => {
      if (this.ownerDocument.visibilityState === "visible") this._load();
    };
  }

  // ----- Schnittstelle der Karten von Home Assistant -----

  static getStubConfig(hass) {
    const id = Object.values(hass?.entities || {}).find((e) => e.platform === "alarmageddon" && e.entity_id.startsWith("alarm_control_panel."))?.entity_id
      || Object.keys(hass?.states || {}).find((e) => e.startsWith("alarm_control_panel."));
    return { entity: id || "", show_names: false, show_legend: true };
  }

  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { domain: "alarm_control_panel", integration: "alarmageddon" } } },
        { name: "title", selector: { text: {} } },
        { name: "show_names", selector: { boolean: {} } },
        { name: "show_legend", selector: { boolean: {} } },
      ],
      computeLabel: (schema) => translate(docLang(), `cardOpt_${schema.name}`),
    };
  }

  setConfig(config) {
    if (!config?.entity) throw new Error("entity is required");
    const other = this._config && this._config.entity !== config.entity;
    this._config = { ...config };
    this.planLegend = config.show_legend !== false;
    if (other) {
      // Andere Anlage: nichts vom bisherigen Plan bleibt stehen, auch nicht die gemerkte Ansicht
      this._view = null;
      this._data = null;
      this._denied = false;
      this.plan = null;
      this.list = null;
    }
    if (this.list) this.list.view.plan.names = config.show_names === true;
    this._last = null;
    if (this.isConnected) this._load();
    this._render();
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    // Im Panel gewählte Sprache (2.42.0): sie steht als Attribut an der Alarmanlage; ist diese gerade nicht erreichbar, bleibt die letzte
    const alarm = hass.states?.[this._config?.entity];
    if (alarm && alarm.state !== "unavailable") this._langChoice = alarm.attributes?.language || "auto";
    this._lang = pickLang(hass, this._langChoice);
    this._locale = pickLocale(hass, this._langChoice);
    ensureLang(this._lang, (this._onLang ||= () => this._render()));
    this.toggleAttribute("dark", Boolean(hass.themes?.darkMode));
    if (first && this.isConnected) this._load();
    const sig = this._signature();
    if (first || sig !== this._sig) {
      this._sig = sig;
      this._render();
    }
  }

  get hass() {
    return this._hass;
  }

  // Home Assistant nennt der Karte ihre Umgebung: im Raster der Abschnitte ("grid") gibt das Dashboard die Höhe vor, die Karte füllt sie
  set layout(value) {
    this._layout = value;
    this.toggleAttribute("fill", value === "grid");
    this._fit();
  }

  get layout() {
    return this._layout;
  }

  getCardSize() {
    return 8;
  }

  getGridOptions() {
    return { ...GRID };
  }

  connectedCallback() {
    const win = this.ownerDocument.defaultView;
    win.addEventListener("pointermove", this._onMove);
    win.addEventListener("pointerup", this._onEnd);
    win.addEventListener("pointercancel", this._onEnd);
    this.ownerDocument.addEventListener("visibilitychange", this._onVisible);
    // Gleitende Kapsel der Stockwerke wie im Panel (seg.js, seit 1.171.0, Wunsch des Nutzers 2026-12-07): sie gleitet beim Wechsel, wandert beim
    // Wischen mit und lässt sich mit dem Finger greifen. Nur solange die Karte auf der Seite steht.
    this._seg?.stop();
    this._seg = installSeg(this, this._root);
    this._ro = new ResizeObserver(() => {
      const narrow = this.offsetWidth > 0 && this.offsetWidth < NARROW_PX;
      if (narrow !== this.hasAttribute("narrow")) {
        this.toggleAttribute("narrow", narrow);
        this._last = null; // schmal stehen die Kurznamen der Stockwerke da
        this._render();
      }
      this._fit();
    });
    this._ro.observe(this);
    this._timer = setInterval(() => {
      if (this.ownerDocument.visibilityState === "visible") this._load();
    }, RELOAD_MS);
    this._load();
    this._render();
  }

  disconnectedCallback() {
    const win = this.ownerDocument.defaultView;
    win.removeEventListener("pointermove", this._onMove);
    win.removeEventListener("pointerup", this._onEnd);
    win.removeEventListener("pointercancel", this._onEnd);
    this.ownerDocument.removeEventListener("visibilitychange", this._onVisible);
    this._seg?.stop();
    this._seg = null;
    this._ro?.disconnect();
    clearInterval(this._timer);
    clearTimeout(this._retry);
  }

  // ----- Was PlanUi und ListUi vom Panel erwarten -----

  _t(key, vars) {
    return translate(this._lang || "en", key, vars);
  }

  // Merkzettel je Gerät und je Anlage (gemerkte Ansicht, gewähltes Stockwerk): eigene Schlüssel, getrennt von denen des Panels
  _prefKey(key) {
    return `alarmageddon.plancard.${this._config?.entity || ""}.${key}`;
  }

  _loadPref(key, fallback) {
    try {
      return localStorage.getItem(this._prefKey(key)) || fallback;
    } catch {
      return fallback;
    }
  }

  _savePref(key, value) {
    try {
      localStorage.setItem(this._prefKey(key), value);
    } catch {
      /* privater Modus: nur für diese Sitzung */
    }
  }

  _state(id) {
    return this._hass?.states?.[id];
  }

  _systems() {
    return [{ entry_id: KEY, entity_id: this._config?.entity, title: this._view?.name || "" }];
  }

  // Art aus der Kennung: der Server nennt je Sensor nur Name, Geräteklasse, Einheit und Batterie
  _sensor(id) {
    const info = this._view?.sensors?.[id];
    if (!info) return { name: id, missing: true };
    const type = String(id).startsWith("sensor.") ? "measure" : String(id).startsWith("lock.") ? "lock" : "other";
    return { ...info, type, kind: type === "measure" ? "value" : "state" };
  }

  _name(id) {
    return this._sensor(id).name || id;
  }

  // Glaubwürdiger Stand wie im Panel (1.188.0)
  _battery(id) {
    const bat = this._sensor(id).battery;
    const v = credibleBattery(bat ? Number(this._state(bat)?.state) : NaN, Number(this._view?.battery_levels?.[bat] ?? NaN));
    return Number.isFinite(v) ? Math.round(v) : null;
  }

  _lowBattery() {
    const n = Number(this._view?.battery_threshold);
    return Number.isFinite(n) ? n : LOW_BATTERY;
  }

  _fmtTime(iso) {
    return fmtStamp(iso, this._locale);
  }

  _toast(text) {
    this._root.querySelector(".ag-toast")?.remove();
    const el = this.ownerDocument.createElement("div");
    el.className = "ag-toast";
    el.setAttribute("role", "status");
    el.textContent = text;
    this._root.appendChild(el);
    setTimeout(() => el.remove(), 4000);
  }

  _renderList() {
    this._render();
  }

  // ----- Laden -----

  // Beim Einbinden, beim Sichtbarwerden und im Takt. Ein Verbindungsfehler ersetzt nie, was schon geladen ist (er fragt bald wieder); ein anderer
  // Fehler wird erst beim zweiten Mal hintereinander gezeigt, und nur, solange nichts geladen ist. "Nicht gefunden" ist eine Antwort des Servers
  // (nicht freigegeben oder keine Anlage): dann verschwindet der Plan sofort, auch ein schon geladener.
  async _load() {
    const hass = this._hass;
    const entity = this._config?.entity;
    // Eine entfernte Karte fragt nie weiter nach (Review 2026-12-14): der Fehlerzweig einer laufenden Anfrage setzte sonst einen neuen Zeitgeber
    if (!hass?.callWS || !entity || this._loading || !this.isConnected) return;
    this._loading = true;
    clearTimeout(this._retry);
    try {
      const [view, mods] = await Promise.all([hass.callWS({ type: "alarmageddon/plan_view", entity_id: entity }), loadModules()]);
      if (entity !== this._config?.entity) return;
      this._fails = 0;
      this._failed = false;
      this._denied = false;
      this._apply(view, mods);
    } catch (err) {
      if (entity !== this._config?.entity) return;
      if (err?.code === "not_found") {
        this._denied = true;
        this._view = null;
        this._data = null;
        this.plan?.gc?.();
      } else if (isConnectionError(err)) {
        this._retry = setTimeout(() => this._load(), RETRY_FAST);
      } else {
        this._fails += 1;
        if (this._fails >= 2 && !this._view) this._failed = true;
        this._retry = setTimeout(() => this._load(), this._fails < 2 ? RETRY_FAST : RETRY_MS);
      }
    } finally {
      this._loading = false;
      // Inzwischen eine andere Anlage gewählt (Editor der Karte): deren Plan holen
      if (entity !== this._config?.entity) queueMicrotask(() => this._load());
    }
    this._sig = this._signature();
    this._render();
  }

  _apply(view, { PlanUi, ListUi }) {
    const same = this._view && JSON.stringify(view) === JSON.stringify(this._view);
    if (!this.plan) {
      // Zeilen der Sensoren wie in der Übersicht des Panels (ListUi.rows und seine Texte), ohne dessen Filter, Spalten und gespeicherte Ansicht
      const L = ListUi.prototype;
      this.list = {
        host: this,
        _t: (key, vars) => this._t(key, vars),
        view: { layout: "plan", plan: { names: this._config?.show_names === true, rooms: true, dark: true, glow: GLOW_SECONDS } },
        members: () => new Map(Object.keys(this._view?.sensors || {}).map((id) => [id, [{ entry: KEY, title: this._view?.name || "" }]])),
        rows: L.rows,
        _icon: L._icon,
        _stateLabel: L._stateLabel,
        _valueText: L._valueText,
        _batteryHtml: L._batteryHtml,
        _signalHtml: L._signalHtml,
        _matches: () => true,
      };
      this.plan = new PlanUi(this);
    }
    if (same) return;
    this._view = view;
    this._data = { plans: { systems: { [KEY]: { rev: view.rev, floors: Array.isArray(view.floors) ? view.floors : [] } }, images: view.images || {}, limits: {} } };
    this._applyAccent(view.accent);
    this._last = null;
  }

  // Akzentfarbe der Anlage: nur der Schlüssel kommt vom Server, die Farbe steht hier (common.js ACCENTS); "ha" und alles Unbekannte = Farbe des Themes
  _applyAccent(key) {
    const hex = accentColor(key);
    if (hex) this.style.setProperty("--ag-primary", hex);
    else this.style.removeProperty("--ag-primary");
    try {
      const probe = this.ownerDocument.createElement("span");
      probe.style.color = "var(--ag-primary)";
      probe.style.display = "none";
      this._root.appendChild(probe);
      const rgb = getComputedStyle(probe).color;
      probe.remove();
      this.style.setProperty("--ag-motion", motionColor(rgb));
    } catch {
      this.style.setProperty("--ag-motion", MOTION_FALLBACK);
    }
  }

  // ----- Zeichnen -----

  // Nur neu zeichnen, wenn sich etwas ändert, das die Karte zeigt (Home Assistant gibt hass bei jeder Zustandsänderung im ganzen Haus)
  _signature() {
    const hass = this._hass;
    if (!hass || !this._config) return "";
    const alarm = hass.states[this._config.entity];
    const parts = [`${alarm?.state}|${alarm?.attributes?.triggered_by}`, this._lang, this._locale, hass.themes?.darkMode, hass.user?.is_admin];
    for (const [id, info] of Object.entries(this._view?.sensors || {})) {
      const st = hass.states[id];
      parts.push(st ? `${st.state}${this.plan?.tip === id ? `|${st.last_reported || st.last_updated || ""}` : ""}` : "-");
      if (info.battery) parts.push(hass.states[info.battery]?.state ?? "-");
    }
    return parts.join(",");
  }

  _message(text, cls = "") {
    return `<div class="ag-card ag-plc-msg ${cls}"><span class="ag-oav" aria-hidden="true">${ic("plan", 26)}</span><span>${esc(text)}</span></div>`;
  }

  _html() {
    if (!this._config || !this._hass) return "";
    if (this._denied) return this._message(this._t("cardPlanHidden"), "ag-plc-hidden");
    if (!this._view || !this.plan) {
      if (this._failed) return this._message(this._t("cardPlanError"), "ag-plc-error");
      return `<div class="ag-card ag-plc-msg ag-plc-wait" role="status" aria-label="${esc(this._t("cardPlanLoading"))}">${ic("refresh", 26)}</div>`;
    }
    const title = String(this._config.title || "").trim();
    const head = title ? `<h2 class="ag-plc-title">${esc(title)}</h2>` : "";
    const floors = this.plan.floors;
    if (!floors.length) return `${head}${this._message(this._t("cardPlanEmpty"), "ag-plc-empty")}`;
    const body = this.plan.bodyHtml(this.list.rows(), this.hasAttribute("narrow"));
    const admin = this._view.shared !== true && this._hass.user?.is_admin
      ? `<div class="ag-pl-note ag-plc-admin">${ic("info", 18)}<span>${esc(this._t("cardPlanAdminOnly"))}</span></div>` : "";
    return `${head}${body}${admin}`;
  }

  _render() {
    if (this.plan?.typingZoom?.()) return; // das Zahlfeld des Zooms behält den Fokus
    if (this.plan?.holdsRender?.()) return; // ein Finger liegt auf dem Plan, das Wischen ist noch nicht erkannt (2.0.1): danach nachgeholt
    let html;
    try {
      html = this._html();
    } catch {
      // Der Plan zeigt nur an: ein Fehler beim Zeichnen lässt stehen, was da ist (nie eine Meldung in der Konsole des Dashboards)
      return;
    }
    if (html === this._last) return;
    this._last = html;
    // Planbilder bleiben beim Neuzeichnen dieselben Elemente (1.188.2, wie im Panel): nie kurz leer beim Wischen
    if (this.plan?.keepImages) this.plan.keepImages(this._wrap, () => (this._wrap.innerHTML = html));
    else this._wrap.innerHTML = html;
    this._fit();
    fitCtl(this._wrap); // Zeile unter dem Plan wie im Panel (1.185.0)
  }

  // Im Raster der Abschnitte gibt das Dashboard die Höhe vor: der Plan bekommt, was Kopf, Legende und Ränder der Karte übrig lassen
  _fit() {
    const card = this._wrap.querySelector(".ag-pl-card");
    if (!card) return;
    if (!this.hasAttribute("fill")) {
      card.style.removeProperty("--plc-vh");
      return;
    }
    const box = card.querySelector(".ag-pl-viewbox");
    if (!box || !card.clientHeight) return;
    const cs = getComputedStyle(card);
    const kids = [...card.children];
    const others = kids.filter((k) => k !== box).reduce((n, k) => n + k.offsetHeight, 0);
    const free = card.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0) - (parseFloat(cs.rowGap) || 0) * (kids.length - 1) - others;
    card.style.setProperty("--plc-vh", `${Math.max(MIN_PLAN_PX, Math.floor(free))}px`);
  }

  _onClick(ev) {
    const pv = ev.target.closest?.("[data-pv]");
    if (pv && this.plan) this.plan.onClick(pv, ev);
  }
}

// Sprache für Texte, die Home Assistant ohne hass anfragt (Auswahl der Karten, Editor)
function docLang() {
  const ha = document.querySelector("home-assistant");
  return pickLang(ha?.hass || { language: document.documentElement.lang });
}

if (!customElements.get("alarmageddon-plan-card")) customElements.define("alarmageddon-plan-card", AlarmageddonPlanCard);
window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === "alarmageddon-plan-card")) {
  const card = { type: "alarmageddon-plan-card", preview: true, documentationURL: "https://github.com/Diegofuego871/ha-alarmageddon" };
  const label = () => Object.assign(card, { name: translate(docLang(), "cardPickPlan"), description: translate(docLang(), "cardPickPlanText") });
  label();
  ensureLang(docLang(), label); // die Texte einer weiteren Sprache kommen kurz danach
  window.customCards.push(card);
}
