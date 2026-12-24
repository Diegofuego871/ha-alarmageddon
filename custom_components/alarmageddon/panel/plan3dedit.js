// Fenster "3D-Modell bearbeiten" (2.3.0, Wünsche und Entscheide des Nutzers 2026-12-10, Mockup plan-3d-v2, Variante A). Am Computer Werkzeuge links,
// die flache Karte gross in der Mitte, rechts die Vorschau in 3D, die Auswahl und die Erkennung; am Handy Vollbild mit "Karte | 3D" und den Werkzeugen
// unten. Korrigiert wird auf der flachen Karte, nie im gedrehten Modell. Das Fenster ändert nur seinen eigenen Entwurf des Modells (Rückgängig und
// Wiederholen darin); "Übernehmen" legt ihn als einen Schritt in den Entwurf des Plan-Editors, gespeichert wird wie bisher mit dem Plan. Gerechnet wird
// im Browser (plan3d.js), der Server prüft nur, was gespeichert wird (plans._floor_model). Das Modell zeigt nur an: nie hängt der Alarm daran.
const V = new URL(import.meta.url).search;
const { ic, esc, txt, rowIcon, iconTitle, steadyText, chapter, stepsSince } = await import(`./common.js${V}`);

const UNDO_MAX = 100;
const TAP_PX = 6; // ab dieser Bewegung (Bildschirmpunkte) ist ein Tippen ein Ziehen
const CROP_MIN = 60; // kleinste Seite des Zuschnitts in Planeinheiten (wie plans.MODEL_CROP_MIN)
const GRIP_OFF_PX = 9; // Abstand des Griffs für die Dicke von der Seite der Wand (Bildschirmpunkte, 2.17.0)
const CROP_HIT_PX = 22; // Trefferfläche eines Griffs am Finger (Bildschirmpunkte, bei jedem Zoom gleich)
const HOLD_MS = 450; // so lange gedrückt halten, dann markiert Ziehen in jedem Werkzeug einen Bereich (2.4.0)
const SNAP_PX = 12; // Enden einer neuen Wand rasten so nah an Wänden ein (Bildschirmpunkte, bei jedem Zoom gleich)
const AXIS_DEG = 6; // eine fast gerade Wand wird genau waagrecht oder senkrecht
const HIT_PX = 10; // Toleranz beim Antippen (Bildschirmpunkte)
// Pfeiltasten (2.38.0, Wunsch des Nutzers 2026-12-21: "in den kleinst möglichen Schritten"): ein Schritt ist eine Planeinheit (die Lage ist eine ganze
// Zahl, feiner geht es nicht), mit Umschalt NUDGE_BIG; Schritte kurz hintereinander am selben Teil sind ein Schritt für "Rückgängig"
const NUDGE_BIG = 10;
const NUDGE_MERGE_MS = 1200;
const DUP_GAP_M = 0.1; // Abstand der Kopie beim Duplizieren (Meter)
const MARK_PX = 14;
const ZOOM = [1, 10];
const LIMIT = 200; // wie MAX_PLAN_MODEL_FIXES auf dem Server (je Liste)
const KIND_ICON = { door: "door", window: "window", pass: "doorOpen", wall: "cube", slide: "flowSide", garage: "garage", none: "eyeOff", block: "block", stair: "stairs", stairup: "stairs", stairdown: "stairs", balcony: "doorGlass", windowfull: "windowFull", sofa: "sofa", sofal: "sofal", table: "table", bed: "bed", dresser: "dresser", wardrobe: "wardrobe", sideboard: "sideboard", desk: "desk", kitchen: "kitchen", toilet: "toilet", basin: "basin", dining: "dining", shower: "shower", bathtub: "bathtub", fridge: "fridge", chair: "chair", tv: "tv", plant: "plant", shelf: "shelf", island: "island", tvset: "tvset" };
// Symbole der Kategorien der Möbel (2.30.0)
const CAT_ICON = { living: "sofa", sleeping: "bed", kitchen: "kitchen", bath: "bathtub" };
// Farben der Öffnungen auf der Karte. Türen braun wie Holz (seit 2.16.0, Wunsch des Nutzers 2026-12-14: das frühere Grün war bei der Akzentfarbe
// Grün nicht von den Wänden zu unterscheiden, die in der Akzentfarbe stehen); Braun kommt in keiner Akzentfarbe vor (common.js ACCENTS)
export const MAP_COL = { door: "#9a5b2c", window: "#0097b2", pass: "#8a5cd6", slide: "#a1887f", garage: "#b26a00", block: "#e8c98f", stair: "#546e7a", fabric: "#8e9ab0", ceramic: "#f4f6f8", balcony: "#00796b", windowfull: "#0097b2", leaf: "#6a9a52" }; // Blätter der Pflanze (2.37.0) // Block: heller Holzton (2026-12-15); Treppe Schiefergrau (2.22.0); Stoff von Sofa und Bett (2.23.0)
// Möbel auf der Karte (2.23.0): Holz oder Stoff, mit dunklerem Rand
const FURN_FILL = { sofa: "fabric", sofal: "fabric", bed: "fabric", table: "block", dresser: "block", wardrobe: "block", sideboard: "block", desk: "block", kitchen: "block", toilet: "ceramic", basin: "ceramic", dining: "block", shower: "ceramic", bathtub: "ceramic", fridge: "ceramic", chair: "fabric", tv: "block", plant: "leaf", shelf: "block", island: "block", tvset: "block" };
const FURN_EDGE = { fabric: "#56627a", block: "#7a5a36", ceramic: "#7d8899", leaf: "#3d6633" };
// Symbole der Sensoren auf der Karte (2.22.0, Mockup karte-oeffnungen-v1, Variante B): Pfade im Raster 24 × 24, nur feste Werte
const MARK_GLYPH = { door: "M7 3h10v18H7z M14 12h.5", window: "M5 4h14v16H5z M12 4v16 M5 12h14", lock: "M7 11h10v9H7z M9 11V8a3 3 0 0 1 6 0v3" };
const MARK_COL = { door: "#9a5b2c", window: "#0097b2", lock: "#7c4dff" };
// Symbole der Legende (2.22.0): feste Markup-Bausteine mit den Farben aus MAP_COL; die Wand in der Akzentfarbe
const W_SVG = '<rect x="0" y="8" width="5" height="6" fill="var(--ag-primary)"/><rect x="27" y="8" width="5" height="6" fill="var(--ag-primary)"/>';
const LEGEND_SVG = {
  door: `<rect x="0" y="9" width="5" height="6" fill="var(--ag-primary)"/><rect x="17" y="9" width="15" height="6" fill="var(--ag-primary)"/><path d="M17 12A12 12 0 0 0 5 0" fill="none" stroke="${MAP_COL.door}" stroke-width="1" stroke-dasharray="2 1.5"/><line x1="5" y1="12" x2="5" y2="0.5" stroke="${MAP_COL.door}" stroke-width="2.2"/><circle cx="5" cy="12" r="1.8" fill="${MAP_COL.door}"/>`,
  window: `${W_SVG}<line x1="5" y1="10" x2="27" y2="10" stroke="${MAP_COL.window}" stroke-width="1.2"/><line x1="5" y1="12" x2="27" y2="12" stroke="${MAP_COL.window}" stroke-width="1.2"/><line x1="5" y1="8" x2="27" y2="8" stroke="${MAP_COL.window}" stroke-width=".7"/><line x1="5" y1="14" x2="27" y2="14" stroke="${MAP_COL.window}" stroke-width=".7"/>`,
  slide: `${W_SVG}<rect x="5" y="8.6" width="13" height="2" fill="${MAP_COL.slide}"/><rect x="14" y="11.4" width="13" height="2" fill="${MAP_COL.slide}"/><path d="M10 4h12M10 4l2-1.6M10 4l2 1.6M22 4l-2-1.6M22 4l-2 1.6" stroke="${MAP_COL.slide}" stroke-width="1" fill="none"/>`,
  pass: `${W_SVG}<line x1="5" y1="8" x2="27" y2="8" stroke="${MAP_COL.pass}" stroke-width="1.2" stroke-dasharray="3 2"/><line x1="5" y1="14" x2="27" y2="14" stroke="${MAP_COL.pass}" stroke-width="1.2" stroke-dasharray="3 2"/>`,
  garage: `${W_SVG}<rect x="5" y="9.5" width="22" height="3" fill="${MAP_COL.garage}"/><rect x="6.5" y="14" width="19" height="5" fill="none" stroke="${MAP_COL.garage}" stroke-width=".9" stroke-dasharray="2 1.5"/>`,
  balcony: `<rect x="0" y="9" width="5" height="6" fill="var(--ag-primary)"/><rect x="17" y="9" width="15" height="6" fill="var(--ag-primary)"/><line x1="5" y1="11" x2="17" y2="11" stroke="${MAP_COL.balcony}" stroke-width=".8"/><line x1="5" y1="13" x2="17" y2="13" stroke="${MAP_COL.balcony}" stroke-width=".8"/><path d="M17 12A12 12 0 0 0 5 0" fill="none" stroke="${MAP_COL.balcony}" stroke-width="1" stroke-dasharray="2 1.5"/><rect x="3.8" y="0.5" width="2.4" height="11.5" fill="${MAP_COL.window}55" stroke="${MAP_COL.balcony}" stroke-width=".9"/>`,
  furn: `<rect x="3" y="4" width="26" height="12" rx="2" fill="${MAP_COL.fabric}8c" stroke="#56627a" stroke-width="1.2"/><rect x="3" y="4" width="26" height="3.5" fill="${MAP_COL.fabric}cc" stroke="#56627a" stroke-width=".8"/><rect x="3" y="4" width="4" height="12" fill="${MAP_COL.fabric}cc" stroke="#56627a" stroke-width=".8"/><rect x="25" y="4" width="4" height="12" fill="${MAP_COL.fabric}cc" stroke="#56627a" stroke-width=".8"/>`,
  stair: `<rect x="2" y="3" width="28" height="14" fill="${MAP_COL.stair}26" stroke="${MAP_COL.stair}" stroke-width="1.2"/><path d="M8 3v14M13 3v14M18 3v14M23 3v14" stroke="${MAP_COL.stair}" stroke-width=".7"/><path d="M5 10h20l-3-2.5M25 10l-3 2.5" stroke="${MAP_COL.stair}" stroke-width="1.2" fill="none"/>`,
  sensor: `<line x1="18" y1="10" x2="31" y2="10" stroke="${MAP_COL.door}" stroke-width="1.2" stroke-dasharray="1.5 1.8"/><circle cx="10" cy="10" r="8" fill="#fff" stroke="${MAP_COL.door}" stroke-width="1.8"/><path d="M7.2 5.5h5.6v9H7.2z" fill="none" stroke="${MAP_COL.door}" stroke-width="1.3"/>`,
};
// Reiter der Art einer von Hand gesetzten Öffnung: beide Treppen stehen unter einem Reiter "Treppe", die Richtung wählt man darunter
const OP_TABS = ["door", "balcony", "window", "pass", "slide", "garage", "stair"];
// Reiter der Art einer erkannten Öffnung (2.24.0 mit Balkontür; "Fenster" steht für beide Fenster, bodentief ist ein Schalter darunter)
const FOUND_TABS = ["door", "balcony", "window", "pass", "wall", "slide", "garage"];
// Farbiger Punkt oben rechts im Reiter einer Art (2.17.0, Vorschlag des Nutzers 2026-12-14): dieselbe Farbe wie auf der Karte, "Wand" in der Akzentfarbe.
// Nur Werte aus MAP_COL, nie ein Text von aussen
const kindDot = (k) => `<i class="ag-p3-kdot" aria-hidden="true" style="background:${MAP_COL[k] || "var(--ag-primary)"}"></i>`;
const FIX_KEYS = ["hide", "kinds", "heights", "walls", "links", "areas", "ops", "flips", "cuts", "blocks"]; // Listen der Korrekturen (leer fallen sie weg, wie auf dem Server)
const OP_SNAP_PX = 18; // eine verschobene Öffnung rastet so nah (Bildschirmpunkte) in die Mitte einer Wand ein (2.27.0)
const OP_LEN_MIN = 12; // eine von Hand gesetzte Öffnung ist entlang der Wand mindestens so lang (Planeinheiten)

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const json = (v) => JSON.stringify(v);

export class Plan3dEditUi {
  constructor(host) {
    this.host = host;
    this.active = false;
  }

  _t(key, vars) {
    return this.host._t(key, vars);
  }

  get dlg() {
    return this.host._root.getElementById("ag-pl3d");
  }

  get p3() {
    return this.host.plan.p3;
  }

  get narrow() {
    return this.host.hasAttribute("narrow");
  }

  floor() {
    return this.host.planEdit.draft?.floors.find((f) => f.id === this.floorId) || null;
  }

  // Das Stockwerk mit dem Entwurf dieses Fensters (für die Erkennung: "Auch dünne Linien" rechnet ein eigenes Modell)
  _floorDraft() {
    const f = this.floor();
    return f ? { ...f, model: this.draft } : null;
  }

  open(floorId) {
    const f = this.host.planEdit.draft?.floors.find((x) => x.id === floorId);
    if (!f?.image || !f.model?.on || !this.p3) return false;
    this._run = (this._run || 0) + 1; // dieses Öffnen: die Antwort auf ein Speichern von vorher gehört nicht dazu
    this.floorId = floorId;
    this.base = json(f.model);
    this.draft = JSON.parse(this.base);
    this.undo = [];
    this.redo = [];
    this.tool = "select";
    this.sel = null;
    this.linking = null;
    this.placing = null; // "op" = Öffnung einsetzen, "scale" = Massstab messen (2.9.0)
    this.scaleDraft = null;
    this.placeLive = null;
    this.live = null;
    this.drawing = null;
    this.box = null;
    this.pane = "map";
    this.view = { z: 1, cx: 500, cy: f.h / 2 };
    this._fitted = false; // der erste Ausschnitt zeigt das Modell, nicht das ganze Bild (2.3.1)
    this._vpH = 0;
    this.wallT = "in";
    this.cam = this.p3.clampCam(f.model.cam || this.p3.CAM_DEFAULT);
    this.active = true;
    const dlg = this.dlg;
    if (!dlg.__agClose) {
      dlg.__agClose = true;
      dlg.addEventListener("close", () => {
        if (dlg.open) return; // das Ereignis kommt verspätet: inzwischen wieder geöffnet, sonst reagierte das Fenster auf nichts mehr (wie im Plan-Editor)
        this.active = false;
        this.drawing = null;
      });
    }
    this.render();
    dlg.showModal();
    // Am Computer so breit wie das Fenster "Plan bearbeiten" dahinter (Wunsch des Nutzers 2026-12-12): beide folgen dem Inhalt des Panels
    this.host._fitToContent(dlg);
    if (!dlg._p3Fit) {
      dlg._p3Fit = true;
      window.addEventListener("resize", () => { if (dlg.open) { this.host._fitToContent(dlg); this._fitted = false; this._drawMap(); } }, { signal: this.host._life?.signal });
    }
    return true;
  }

  dirty() {
    return Boolean(this.active && this.draft && json(this.draft) !== this.base);
  }

  close() {
    this.active = false;
    this.host._closeDialog("ag-pl3d");
  }

  // ----- Modell -----

  geo() {
    const f = this._floorDraft();
    return f ? this.host.plan.geo(f) : null;
  }

  geoState() {
    const f = this._floorDraft();
    return f ? this.host.plan.geoState(f) : "none";
  }

  model() {
    const g = this.geo();
    // Beim Ziehen eines Wandendes gilt der lebende Stand (this.live), der Entwurf ändert erst beim Loslassen
    return g ? this.p3.applyFixes(g, this.live || this.draft) : null;
  }

  // Eine Änderung am Entwurf: ein Schritt für "Rückgängig"; leere Listen und "thin" aus fallen weg (wie der Server)
  _edit(fn, render = true) {
    this._nudged = null; // jede andere Änderung beendet eine Folge von Pfeiltasten
    const before = json(this.draft);
    fn(this.draft);
    this._tidy();
    if (json(this.draft) === before) return false;
    this.undo.push(before);
    if (this.undo.length > UNDO_MAX) this.undo.shift();
    this.redo = [];
    if (render) this.render();
    // Rückgabe: hat sich der Entwurf geändert? Wer nur bei unverändertem Entwurf selbst zeichnen muss, zeichnet so nie doppelt
    return true;
  }

  _tidy() {
    const m = this.draft;
    for (const key of FIX_KEYS) if (Array.isArray(m[key]) && !m[key].length) delete m[key];
    if (m.thin !== true) delete m.thin;
  }

  _undo(dir) {
    const from = dir < 0 ? this.undo : this.redo, to = dir < 0 ? this.redo : this.undo;
    if (!from.length) return;
    to.push(json(this.draft));
    this.draft = JSON.parse(from.pop());
    this._nudged = null;
    this.sel = null;
    this.linking = null;
    this.render();
  }

  // Den Entwurf dieses Fensters als einen Schritt in den Plan-Editor legen (nichts gespeichert)
  _handOver() {
    const f = this.floor();
    if (!f || !this.dirty()) return;
    const next = JSON.parse(json(this.draft));
    this.host.planEdit._m3edit(f, (m) => {
      for (const key of Object.keys(m)) delete m[key];
      Object.assign(m, next);
    });
    this.host.planEdit.render();
  }

  apply() {
    if (!this.floor()) return this.close();
    this._handed = null; // übernommen bleibt übernommen, auch wenn ein Speichern, das noch läuft, scheitert
    this._handOver();
    this.close();
  }

  // Zwischenspeichern (2.20.0, Wunsch des Nutzers 2026-12-15): wie "Übernehmen" und dann "Speichern" des Plan-Editors, aber das Fenster bleibt offen
  // und arbeitet auf dem gespeicherten Stand weiter. Gespeichert ist der Stand beim Tippen (2.40.0, Review LOG-49): was man danach noch ändert, bleibt
  // eine offene Änderung. Scheitert das Speichern, steht im Plan-Editor wieder genau, was vorher dort stand (Review LOG-51): sonst verwarf "Verwerfen" hier
  // nur das Fenster, und das nächste Speichern des Plans nahm die Korrekturen doch mit
  async save() {
    const pe = this.host.planEdit;
    if (this.saving || !this.floor()) return;
    const run = this._run;
    const sent = json(this.draft);
    this.saving = true;
    this._nudged = null; // ein Pfeil danach ist ein eigener Schritt: "Rückgängig" führt so genau zum gesendeten Stand
    this._paintFoot();
    try {
      const before = pe.stand();
      this._handOver();
      const handed = (this._handed = { before, after: pe.stand() });
      const ok = await pe.save({ stay: true, changed: () => this._run === run && this.active && json(this.draft) !== sent });
      if (!ok && this._handed === handed && pe.backTo(handed.before, handed.after)) this._follow(run);
      this._handed = null;
      if (ok && this._run !== run) return; // inzwischen geschlossen und wieder geöffnet: das neue Öffnen hat seinen eigenen Stand
      if (ok) {
        this.base = sent;
        [this.undo, this.redo] = stepsSince(sent, json(this.draft), this.undo, this.redo);
      } else if (pe.error || pe.conflict) this.host._toast(pe.conflict ? this._t("plConflictTitle") : pe.error);
    } finally {
      this.saving = false;
      // Mitten in einer Geste oder am Regler nur die Fusszeile: ein neues Fenster risse sie ab
      if (this._g || this._hBefore != null) this._paintFoot();
      else this.render();
    }
  }

  // Während des gescheiterten Speicherns geschlossen und wieder geöffnet: auch dieses Öffnen beginnt beim zurückgenommenen Stand
  _follow(run) {
    const f = this.floor();
    if (this._run === run || !this.active || !f?.model) return;
    const clean = !this.dirty();
    this.base = json(f.model);
    if (clean) this.draft = JSON.parse(this.base);
  }

  _paintFoot() {
    const foot = this.dlg?.querySelector('[data-p3-part="foot"]');
    // Das nächste ganze Zeichnen muss wirklich zeichnen: sein HTML gleicht oft dem letzten, die Fusszeile aber nicht mehr ("Speichern" blieb nach einem
    // gescheiterten Speichern gesperrt)
    this.host._lastHtml.delete(this.dlg);
    if (foot) foot.innerHTML = this._footHtml();
  }

  async cancel() {
    if (this.dirty() && !(await this.host._confirm(this._t("p3DiscardTitle"), this._t("p3DiscardText"), this._t("p3Discard"), true, "alert"))) return;
    this.close();
  }

  // ----- Darstellung -----

  render() {
    if (!this.active) return;
    const dlg = this.dlg;
    const f = this.floor();
    if (!dlg || !f) return;
    const t = (k, v) => esc(this._t(k, v));
    const M = this.model();
    const state = this.geoState();
    // "Öffnung einsetzen" (2.17.0 als "Tür einsetzen", Meldung des Nutzers 2026-12-14: der Knopf stand nur in der leeren Karte "Auswahl" und wurde nicht gefunden) ist ein eigenes
    // Werkzeug: es setzt eine Öffnung wie bisher (placing "op") im Werkzeug "Auswählen"
    const tools = [["select", "move", "p3ToolSelect"], ["draw", "wallDraw", "p3ToolDraw"], ["op", "door", "p3ToolOp"], ["erase", "eraser", "p3ToolErase"], ["crop", "crop", "p3ToolCrop"]];
    const toolOn = (k) => (k === "op" ? this.placing === "op" : this.tool === k && this.placing !== "op");
    // Hinweise (seit 2.30.0, Wunsch des Nutzers 2026-12-17: "Text minimieren, in ein Info i verpacken, auch Desktop"): die Anleitung des Werkzeugs steht im
    // Fenster hinter "i" (_openInfo). Sichtbar bleibt nur, was gerade eine Handlung verlangt (Verknüpfen, Massstab messen), und die Anleitung beim
    // Zuschneiden (2.6.1: sofort zu sehen, am Handy mit "Zurücksetzen")
    const prompt = Boolean(this.linking) || this.placing === "scale";
    const crop = this.tool === "crop" && !this.linking;
    const hint = prompt || crop ? `<div class="ag-p3-hint${crop ? " crop" : ""}" role="status">${t(this._hintKey())}</div>` : "";
    const spinner = state === "ready" ? "" : state === "error" ? `<div class="ag-pl-note warn">${ic("alert", 18)}<span>${t("pl3dFail")}</span></div>` : `<span class="ag-pl-load ag-p3-wait" aria-hidden="true">${ic("refresh", 22)}</span>`;
    const zoom = `<div class="ag-p3-zoom"><button class="ag-btn ag-iconbtn" data-p3="zoom" data-v="-1" title="${t("plZoomOut")}" aria-label="${t("plZoomOut")}">${ic("minus", 18)}</button>
      <b data-p3-part="zoom">${Math.round(this.view.z * 100)} %</b><button class="ag-btn ag-iconbtn" data-p3="zoom" data-v="1" title="${t("plZoomIn")}" aria-label="${t("plZoomIn")}">${ic("plus", 18)}</button>
      <button class="ag-btn ag-iconbtn" data-p3="fit" title="${t("p3Fit")}" aria-label="${t("p3Fit")}">${ic("fit", 18)}</button>
      <button class="ag-btn ag-iconbtn" data-p3="info" title="${t("p3Info")}" aria-label="${t("p3Info")}">${ic("info", 18)}</button></div>`;
    // Am Handy steht der Hinweis unter der Karte (er deckte sonst ein Drittel davon ab)
    // Am Handy folgt die Höhe der Karte der Form des Modells (_fitHeight); sie steht schon im HTML, sonst sprünge sie bei jedem Zeichnen
    const vpH = this.narrow && this._vpH ? `;height:${this._vpH}px;aspect-ratio:auto;max-height:none` : "";
    const mapBox = this.narrow
      ? `<div class="ag-p3-vp" data-p3-vp style="--p3h:${f.h}${vpH}"><div data-p3-slot="map"></div>${spinner}</div><div class="ag-p3-underrow">${zoom}</div>${crop ? this._cropCallout() : prompt ? `<p class="ag-t2 ag-small ag-p3-under" role="status">${t(this._hintKey())}</p>` : ""}`
      : `<div class="ag-p3-vp" data-p3-vp style="--p3h:${f.h}"><div data-p3-slot="map"></div>${spinner}${hint}${zoom}</div>`;
    const prevBox = `<div class="ag-p3-prev" data-p3-prev style="aspect-ratio: 1000 / ${f.h}"><div data-p3-slot="prev"></div><span class="ag-p3-tag">${t("p3PrevTag")}</span></div>`;
    // Die Legende steht seit 2.30.0 (Wunsch des Nutzers 2026-12-17: "Lass die Legende ganz weg oder auch Info i, aber dafür mit mehr Struktur") nicht
    // mehr unter den Kapiteln, sondern mit dem Hinweis des Werkzeugs in einem eigenen Fenster hinter dem Knopf "i" neben dem Zoom (_openInfo)
    const side = `${this._selHtml(M)}${this._detectHtml(M)}`;
    // Am Handy das Stockwerk in einer eigenen Zeile (2.17.1, Wunsch des Nutzers 2026-12-14: sonst hing der Punkt am Zeilenende)
    const head = this.narrow ? iconTitle("cube", "on", this._t("p3Open"), f.name) : iconTitle("cube", "on", this._t("p3Title", { floor: f.name }));
    let body;
    if (!this.narrow) {
      const rail = `<div class="ag-pl-rail ag-p3-rail" role="toolbar">${tools.map(([k, icon, label]) => `<button class="ag-iconbtn ${toolOn(k) ? "on" : ""}" data-p3="tool" data-v="${k}" aria-pressed="${toolOn(k)}" title="${t(label)}" aria-label="${t(label)}">${ic(icon, 22)}<span>${t(label)}</span></button>`).join("")}</div>`;
      // Beschriftung "Werkzeuge" (2.22.0, Wunsch des Nutzers 2026-12-17: man erkennt sonst nicht, was die Leiste ist)
      body = `<div class="ag-p3-work"><div class="ag-p3-railbox"><p class="ag-p3-raillab">${t("p3Tools")}</p>${rail}</div>${mapBox}<div class="ag-p3-side" data-p3-part="side">${chapter(this._t("p3Preview"), prevBox)}${side}</div></div>`;
    } else {
      const seg = `<div class="ag-seg small ag-p3-pane" role="tablist" data-seg="p3pane"><button role="tab" data-p3="pane" data-v="map" class="${this.pane === "map" ? "on" : ""}" aria-selected="${this.pane === "map"}">${ic("map2d", 18)}<span>${t("p3Map")}</span></button><button role="tab" data-p3="pane" data-v="3d" class="${this.pane === "3d" ? "on" : ""}" aria-selected="${this.pane === "3d"}">${ic("cube", 18)}<span>${t("p3View3d")}</span></button></div>`;
      body = `${seg}${this.pane === "map" ? mapBox : prevBox}<div class="ag-p3-side" data-p3-part="side">${side}</div>`;
    }
    const tbar = this.narrow ? `<div class="ag-p3-tbar" role="toolbar">${tools.map(([k, icon, label]) => `<button class="${toolOn(k) ? "on" : ""}" data-p3="tool" data-v="${k}" aria-pressed="${toolOn(k)}">${ic(icon, 22)}<span>${t(label === "p3ToolDraw" ? "p3ToolDrawShort" : label === "p3ToolOp" ? "p3ToolOpShort" : label)}</span></button>`).join("")}</div>` : "";
    const sideEl = dlg.querySelector("[data-p3-part=side]");
    const sideTop = sideEl?.scrollTop || 0, bodyTop = dlg.querySelector(".ag-dlg-body")?.scrollTop || 0;
    // Hatte die Karte den Fokus (2.38.0: Pfeiltasten, Strg+D, Entf), behält sie ihn: das neue HTML nimmt sie kurz aus der Seite, der Fokus ginge verloren
    const act = this.host._root.activeElement;
    // Ebenso nach einem Knopf im Fenster (Duplizieren, Drehen): er verschwindet mit dem neuen HTML, der Fokus fiele aus dem Fenster und Pfeiltasten oder
    // Strg+D gingen an den Browser; am Computer übernimmt dann die Karte
    const keepFocus = Boolean(this.cv) && (act === this.cv || (!this.narrow && Boolean(act) && dlg.contains(act) && act.tagName === "BUTTON"));
    this.host._setHtml(dlg, `<div class="ag-dlg-body ag-p3">${head}${this.narrow ? "" : `<div class="ag-pl-sub">${t("p3Sub")}</div>`}${body}</div>${tbar}<div class="ag-pl-foot ag-p3-foot" data-p3-part="foot">${this._footHtml()}</div>`);
    // Die Seitenleiste und der Inhalt behalten ihre Stelle (wie im Plan-Editor seit 2.2.1)
    const s2 = dlg.querySelector("[data-p3-part=side]");
    if (s2 && sideTop) s2.scrollTop = sideTop;
    const b2 = dlg.querySelector(".ag-dlg-body");
    if (b2 && bodyTop) b2.scrollTop = bodyTop;
    this._mount();
    if (keepFocus && this.cv.isConnected && (act === this.cv || !act.isConnected) && this.host._root.activeElement !== this.cv) this.cv.focus({ preventScroll: true });
  }

  // Zuschneiden am Handy: Anleitung und "Zurücksetzen" direkt unter der Karte, nie unterhalb des sichtbaren Bereichs (2.6.1)
  _cropCallout() {
    const t = (k, v) => esc(this._t(k, v));
    return `<div class="ag-p3-callout" role="status" data-p3-part="crop-callout">${ic("crop", 22)}<span>${t("p3Hint_crop")}</span>
      <button class="ag-btn ag-iconbtn" data-p3="crop-reset" title="${t("p3CropReset")}" aria-label="${t("p3CropReset")}" ${this.draft.crop ? "" : "disabled"}>${ic("reset", 18)}</button></div>`;
  }

  // Welcher Hinweis gilt gerade? Verknüpfen, Öffnung einsetzen und Massstab messen gehen dem Werkzeug vor
  _hintKey() {
    return this.linking ? "p3HintLink" : this.placing === "op" ? (this.p3.isFurniture(this._placeKind()) ? "p3HintFurn" : this._placeKind() === "stair" ? "p3HintStair" : "p3HintOp") : this.placing === "scale" ? "p3HintScale" : `p3Hint_${this.tool}`;
  }

  _footHtml() {
    const t = (k, v) => esc(this._t(k, v));
    // Ohne Schritt und doch geändert: während des Speicherns zurückgenommen (2.40.0)
    const n = this.undo.length || (this.dirty() ? 1 : 0);
    const left = steadyText(n ? `<span class="ag-pl-cnt dirty">${t(n === 1 ? "plChanges1" : "plChangesN", { count: n })}</span>` : `<span class="ag-pl-cnt ag-t2">${t("plNoChanges")}</span>`,
      [["ag-pl-cnt ag-t2", this._t("plNoChanges")], ["ag-pl-cnt dirty", this._t("plChanges1")], ["ag-pl-cnt dirty", this._t("plChangesN", { count: 88 })]]);
    const undo = `<button class="ag-btn ag-undobtn" data-p3="undo" title="${t("plUndo")}" aria-label="${t("plUndo")}" ${this.undo.length ? "" : "disabled"}>${ic("undo", 18)}${this.narrow ? "" : t("plUndo")}</button>
      <button class="ag-btn ag-undobtn" data-p3="redo" title="${t("plRedo")}" aria-label="${t("plRedo")}" ${this.redo.length ? "" : "disabled"}><span style="display:grid;transform:scaleX(-1)">${ic("undo", 18)}</span>${this.narrow ? "" : t("plRedo")}</button>`;
    // "Speichern" (2.20.0): speichert den Plan mit den Änderungen hier, das Fenster bleibt offen; frei, sobald hier oder im Plan-Editor etwas offen ist
    const pending = this.dirty() || this.host.planEdit.dirty();
    return `${left}${undo}<span class="ag-grow"></span><span class="ag-pl-fbtns"><button class="ag-btn" data-p3="save" title="${t("save")}" aria-label="${t("save")}" ${pending && !this.saving && !this.host.planEdit.conflict ? "" : "disabled"}>${ic("floppy", 18)}${this.narrow ? "" : t("save")}</button>
      <button class="ag-btn" data-p3="cancel">${ic("close", 18)}${t(this.dirty() ? "cancel" : "close")}</button>
      <button class="ag-btn primary" data-p3="apply" ${this.dirty() ? "" : "disabled"}>${ic("check", 18)}${t("p3Apply")}</button></span>`;
  }

  // Länge in Metern, nur auf Englisch mit Punkt statt Komma
  _m(v) {
    return v.toFixed(v < 10 ? 2 : 1).replace(".", this.host._lang === "en" ? "." : ",");
  }

  _heightHtml(cm, wallCm) {
    const t = (k, v) => esc(this._t(k, v));
    const own = Number.isFinite(cm);
    const [lo, hi] = this.p3.PIECE_H;
    const val = ((own ? cm : wallCm) / 100).toFixed(2);
    const seg = `<div class="ag-seg small" role="tablist" data-seg="p3h"><button role="tab" data-p3="h-mode" data-v="room" class="${own ? "" : "on"}" aria-selected="${!own}">${ic("home", 18)}<span>${t("p3HRoom")}<small class="ag-p3-hval"> ${this._m(wallCm / 100)} m</small></span></button><button role="tab" data-p3="h-mode" data-v="own" class="${own ? "on" : ""}" aria-selected="${own}">${ic("height", 18)}<span>${t("p3HOwn")}</span></button></div>`;
    const slider = own ? `<div class="ag-pl-m3row"><input type="range" class="ag-pl-imgrange" data-p3="h-val" min="${lo / 100}" max="${hi / 100}" step="0.05" value="${val}" aria-label="${t("p3Height")}">
      <span class="ag-pl-imgnum"><input type="number" inputmode="decimal" data-p3="h-val" min="${lo / 100}" max="${hi / 100}" step="0.05" value="${val}" aria-label="${t("p3Height")}"><small aria-hidden="true">m</small></span></div>` : "";
    return `<div class="ag-p3-row"><span class="ag-p3-lab">${t("p3Height")}</span>${seg}</div>${slider}`;
  }

  // Eigene Höhe eines Möbels (2.31.0, Wunsch des Nutzers 2026-12-17): "Standard" (FURN_H_DEF, nie über die Decke) oder "Eigene" mit Regler und Zahl,
  // von 30 cm bis zur Wandhöhe; gespeichert als sechster Wert des Eintrags in `ops`
  _furnHeightHtml(op) {
    const t = (k, v) => esc(this._t(k, v));
    const own = Number.isInteger(op.hcm);
    const hi = this._furnHMax();
    const std = Math.min(this.p3.FURN_H_DEF[op.kind], hi);
    const val = ((own ? Math.min(op.hcm, hi) : std) / 100).toFixed(2);
    const seg = `<div class="ag-seg small" role="tablist" data-seg="p3fh"><button role="tab" data-p3="fh-mode" data-v="std" class="${own ? "" : "on"}" aria-selected="${!own}">${ic(KIND_ICON[op.kind], 18)}<span>${t("p3FurnHStd", { h: this._m(std / 100) })}</span></button><button role="tab" data-p3="fh-mode" data-v="own" class="${own ? "on" : ""}" aria-selected="${own}">${ic("height", 18)}<span>${t("p3HOwn")}</span></button></div>`;
    const slider = own ? `<div class="ag-pl-m3row"><input type="range" class="ag-pl-imgrange" data-p3="fh-val" min="${this.p3.PIECE_H[0] / 100}" max="${hi / 100}" step="0.01" value="${val}" aria-label="${t("p3Height")}">
      <span class="ag-pl-imgnum"><input type="number" inputmode="decimal" data-p3="fh-val" min="${this.p3.PIECE_H[0] / 100}" max="${hi / 100}" step="0.01" value="${val}" aria-label="${t("p3Height")}"><small aria-hidden="true">m</small></span></div>` : "";
    return `<div class="ag-p3-row"><span class="ag-p3-lab">${t("p3Height")}</span>${seg}</div>${slider}`;
  }

  // Türblatt einer Tür ohne Sensor (2.34.0, Wunsch des Nutzers 2026-12-18): geschlossen, angelehnt oder offen, je Tür gewählt (in `flips` Bit 8 und 16). Eine Tür
  // mit Sensor folgt ihm und hat nichts zu wählen
  _leafHtml(op, linked) {
    const t = (k, v) => esc(this._t(k, v));
    if (linked) return `<p class="ag-t2 ag-small">${t("p3LeafLinked")}</p>`;
    const cur = this.p3.leafOf(op.flip);
    const icon = { closed: "door", ajar: "doorAjar", open: "doorOpen" };
    return `<div class="ag-p3-row"><span class="ag-p3-lab">${t("p3Leaf")}</span></div>
      <div class="ag-seg small ag-pl-stack ag-p3-leaf" role="tablist" data-seg="p3leaf">${this.p3.LEAF_KEYS.map((k, i) => `<button role="tab" data-p3="leaf" data-v="${i}" class="${cur === i ? "on" : ""}" aria-selected="${cur === i}">${ic(icon[k], 18)}<span>${t(`p3Leaf_${k}`)}</span></button>`).join("")}</div>`;
  }

  // Geländer einer Treppe (2.32.0, Wunsch des Nutzers 2026-12-18): Art als Reiterleiste (keines, Glas, normal, Mauer) und darunter die Seiten rund um ein
  // kleines Bild der Treppe, gesehen in Gehrichtung vom Anfang (unten) zum Ende (oben); jede Seite lässt sich an- und abwählen. Nach oben nur links und
  // rechts (oben endet die Treppe auf dem nächsten Stockwerk)
  _railHtml(op) {
    const t = (k, v) => esc(this._t(k, v));
    const { type, sides } = this.p3.railOf(op);
    const avail = this.p3.RAIL_SIDES_OF[op.kind] || [];
    const types = ["none", "glass", "bars", "wall"].map((k) => {
      const v = this.p3.RAIL_TYPES.indexOf(k);
      return `<button role="tab" data-p3="rail-type" data-v="${v}" class="${type === v ? "on" : ""}" aria-selected="${type === v}">${ic(`rail${k[0].toUpperCase()}${k.slice(1)}`, 18)}<span>${t(`p3RailType_${k}`)}</span></button>`;
    }).join("");
    const side = (s) => (avail.includes(s) ? `<button type="button" class="ag-p3-rside ag-rs-${s} ${sides.includes(s) && type ? "on" : ""}" data-p3="rail-side" data-v="${s}" aria-pressed="${sides.includes(s) && type > 0}" ${type ? "" : "disabled"}>${t(`p3RailSide_${s}`)}</button>` : "");
    const svg = `<svg class="ag-p3-rsvg" viewBox="0 0 64 76" aria-hidden="true"><rect x="8" y="4" width="48" height="68" rx="3" fill="none" stroke="currentColor" stroke-width="2"/>${[16, 28, 40, 52].map((y) => `<line x1="8" x2="56" y1="${y}" y2="${y}" stroke="currentColor" stroke-width="1.4" opacity=".5"/>`).join("")}<path d="M32,62V16M25,24L32,15L39,24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    return `<div class="ag-p3-row"><span class="ag-p3-lab">${t("p3Rail")}</span></div>
      <div class="ag-seg small ag-pl-stack ag-p3-railtypes" role="tablist" data-seg="p3rail">${types}</div>
      <div class="ag-p3-row"><span class="ag-p3-lab">${t("p3RailSides")}</span></div>
      <div class="ag-p3-rail">${side("end")}${side("left")}${svg}${side("right")}${side("start")}</div>
      <p class="ag-t2 ag-small">${t("p3RailHint")}</p>`;
  }

  // Höchste eigene Höhe eines Möbels: die Wandhöhe (cm), nie über PIECE_H
  _furnHMax() {
    return Math.min(this.p3.PIECE_H[1], this.draft.h || this.p3.WALL_H_DEFAULT);
  }

  // Art eines Stücks oder einer gezeichneten Wand (2026-12-15): Wand oder Block; on = "wall", "block" oder null (gemischt: kein Reiter gewählt)
  _pieceKindHtml(on) {
    const t = (k, v) => esc(this._t(k, v));
    const tab = (k) => `<button role="tab" data-p3="pkind" data-v="${k}" class="${on === k ? "on" : ""}" aria-selected="${on === k}">${kindDot(k)}${ic(KIND_ICON[k], 18)}<span>${t(`pl3dKind_${k}`)}</span></button>`;
    return `<div class="ag-p3-row"><span class="ag-p3-lab">${t("p3PieceKind")}</span><div class="ag-seg small" role="tablist" data-seg="p3pk">${["wall", "block"].map(tab).join("")}</div></div>`;
  }

  // Höhe eines Blocks: immer ein eigener Wert (ohne Angabe BLOCK_CM), darum nur Regler und Zahl, keine Wahl "Raumhöhe"
  _blockHeightHtml(cm) {
    const t = (k, v) => esc(this._t(k, v));
    const [lo, hi] = this.p3.PIECE_H;
    const val = ((Number.isFinite(cm) ? cm : this.p3.BLOCK_CM) / 100).toFixed(2);
    return `<div class="ag-p3-row"><span class="ag-p3-lab">${t("p3Height")}</span></div><div class="ag-pl-m3row"><input type="range" class="ag-pl-imgrange" data-p3="h-val" min="${lo / 100}" max="${hi / 100}" step="0.05" value="${val}" aria-label="${t("p3Height")}">
      <span class="ag-pl-imgnum"><input type="number" inputmode="decimal" data-p3="h-val" min="${lo / 100}" max="${hi / 100}" step="0.05" value="${val}" aria-label="${t("p3Height")}"><small aria-hidden="true">m</small></span></div>
      <p class="ag-t2 ag-small">${t("p3BlockHint")}</p>`;
  }

  _selHtml(M) {
    const t = (k, v) => esc(this._t(k, v));
    const s = this.sel;
    const wallCm = this.draft.h || this.p3.WALL_H_DEFAULT;
    let inner = "";
    if (this.tool === "crop") {
      // Zuschneiden (2.6.0): Grösse des Zuschnitts in Metern, "Zuschnitt zurücksetzen" nimmt ihn weg
      const b = this._cropBox();
      const size = M ? `${this._m((b[2] - b[0]) * M.mpu)} × ${this._m((b[3] - b[1]) * M.mpu)} m` : "";
      inner = `<div class="ag-p3-row ag-p3-title"><b>${ic("crop", 18)}${t("p3CropTitle")}</b>${size ? `<span class="ag-p3-pill">${size}</span>` : ""}</div>
        <p class="ag-t2 ag-small">${t(this.draft.crop ? "p3CropOn" : this.floor()?.image && Array.isArray(this.floor()?.crop) ? "p3CropFloor" : "p3CropOff")}</p>
        <div class="ag-p3-btns"><button class="ag-btn" data-p3="crop-reset" ${this.draft.crop ? "" : "disabled"}>${ic("reset", 18)}${t("p3CropReset")}</button></div>`;
    } else if (this.scaleDraft && M) {
      // Massstab (2.9.0): die gemessene Strecke und ihre wirkliche Länge
      const d = this.scaleDraft;
      const guess = Math.hypot(d.p1[0] - d.p0[0], d.p1[1] - d.p0[1]) * M.mpu;
      inner = `<div class="ag-p3-row ag-p3-title"><b>${ic("height", 18)}${t("p3ScaleTitle")}</b></div>
        <p class="ag-t2 ag-small">${t("p3ScaleAsk")}</p>
        <div class="ag-p3-row"><span class="ag-num"><input type="number" min="0.1" max="100" step="0.01" inputmode="decimal" data-p3="scale-m" value="${guess.toFixed(2)}" aria-label="${t("p3ScaleTitle")}"><span class="ag-t2">m</span></span></div>
        <div class="ag-p3-btns"><button class="ag-btn" data-p3="scale-cancel">${ic("close", 18)}${t("cancel")}</button><button class="ag-btn primary" data-p3="scale-apply">${ic("check", 18)}${t("apply")}</button></div>`;
    } else if (M && this.placing === "op") {
      // Was einsetzen (2.22.0: Öffnung in der Wand oder Treppe; seit 2.23.0, Wunsch des Nutzers 2026-12-17, darüber die Möbel). Zwei Leisten, ein
      // gewählter Reiter in einer von beiden; die andere zeigt keine Kapsel
      const pk = this._placeKind();
      const tab = (k, icon, label) => `<button role="tab" data-p3="place-kind" data-v="${k}" class="${pk === k ? "on" : ""}" aria-selected="${pk === k}">${ic(icon, 18)}<span>${t(label)}</span></button>`;
      const hint = this.p3.isFurniture(pk) ? "p3HintFurn" : pk === "stair" ? "p3HintStair" : "p3HintOp";
      // Kategorien (2.30.0): eine Reiterleiste darüber, darunter nur die Möbel der gewählten Kategorie
      const cat = this._furnCat("place", pk);
      inner = `<div class="ag-p3-row"><span class="ag-p3-lab">${t("p3Furniture")}</span></div>
        ${this._catBar(cat)}
        <div class="ag-seg small ag-pl-stack ag-p3-kinds" role="tablist" data-seg="p3furn" data-seg-rows>${this.p3.FURN_CATS[cat].map((k) => tab(k, KIND_ICON[k], `pl3dKind_${k}`)).join("")}</div>
        <div class="ag-p3-row"><span class="ag-p3-lab">${t("p3Openings")}</span></div>
        <div class="ag-seg small" role="tablist" data-seg="p3place">${tab("wall", "door", "p3PlaceWall")}${tab("stair", "stairs", "p3PlaceStair")}</div>
        <p class="ag-t2 ag-small">${t(hint)}</p>`;
    } else if (!M || !s) {
      // "Auch den Boden ausschneiden" (2.17.0, Entscheid des Nutzers 2026-12-14): nur im Werkzeug "Entfernen", gilt für das nächste Rechteck, Standard aus, nie gespeichert
      const floorRow = M && this.tool === "erase" ? `<div class="ag-setrow ag-p3-cutfloor">${rowIcon("stairs", this.cutFloor)}<button type="button" class="ag-toggle ${this.cutFloor ? "on" : ""}" data-p3="cut-floor" role="switch" aria-checked="${Boolean(this.cutFloor)}" aria-label="${t("p3CutFloor")}"></button>
        <div class="ag-settx"><b>${t("p3CutFloor")}</b><small>${txt(this._t("p3CutFloorTip"))}</small></div></div>` : "";
      // Das Einsetzen einer Öffnung steht seit 2.17.0 als Werkzeug in der Leiste, nicht mehr hier (der Knopf wurde nicht gefunden)
      inner = `<p class="ag-t2 ag-small ag-p3-none">${t(`p3None_${this.tool}`)}</p>${floorRow}`;
    }
    else if (s.type === "piece" && M.pieces[s.i]) {
      const chain = this.p3.chainOf(M, s.i);
      const list = s.whole ? chain : [s.i];
      const hidden = list.every((i) => M.pieces[i].hidden);
      const p = M.pieces[s.i];
      const title = s.whole && chain.length > 1 ? t("p3Chain") : t("p3Piece");
      const info = s.whole && chain.length > 1 ? t("p3ChainInfo", { n: chain.length, m: this._m(this.p3.chainLength(M, chain)) }) : t("p3PieceInfo", { m: this._m(Math.max(p.x1 - p.x0, p.y1 - p.y0) * M.mpu) });
      const scope = chain.length > 1 ? `<button class="ag-btn" data-p3="sel-scope">${ic(s.whole ? "rect" : "link", 18)}${t(s.whole ? "p3OnlyPiece" : "p3WholeChain")}</button>` : "";
      const blocks = list.filter((i) => M.pieces[i].block).length;
      const kindOn = blocks === list.length ? "block" : blocks ? null : "wall";
      inner = `<div class="ag-p3-row ag-p3-title"><b>${ic(s.whole && chain.length > 1 ? "link" : "rect", 18)}${title}</b><span class="ag-p3-pill">${info}</span></div>
        ${hidden ? `<p class="ag-t2 ag-small">${t("p3IsHidden")}</p>` : `${this._pieceKindHtml(kindOn)}${p.block ? this._blockHeightHtml(p.hcm) : this._heightHtml(p.hcm, wallCm)}`}
        <div class="ag-p3-btns">${scope}<button class="ag-btn ${hidden ? "" : "ag-p3-danger"}" data-p3="sel-hide">${ic(hidden ? "eye" : "eyeOff", 18)}${t(hidden ? "p3Show" : "p3Remove")}</button></div>`;
    } else if (s.type === "multi") {
      const ps = s.pieces.filter((i) => M.pieces[i]), ws = s.walls.filter((i) => M.drawn?.[i]), os = (s.openings || []).filter((i) => M.openings[i]);
      const n = ps.length + ws.length + os.length;
      const allHidden = ps.length > 0 && !ws.length && ps.every((i) => M.pieces[i].hidden);
      const shown = [...ps.filter((i) => !M.pieces[i].hidden).map((i) => M.pieces[i].hcm), ...ws.map((i) => M.drawn[i].hcm)];
      const own = shown.length > 0 && shown.every(Number.isFinite);
      const hidden = ps.filter((i) => M.pieces[i].hidden).length;
      const parts = [ps.length && t(ps.length === 1 ? "p3MarkedPiece1" : "p3MarkedPieces", { count: ps.length }), ws.length && t(ws.length === 1 ? "p3MarkedWall1" : "p3MarkedWalls", { count: ws.length }), os.length && t(os.length === 1 ? "p3MarkedOpening1" : "p3MarkedOpenings", { count: os.length })].filter(Boolean);
      // Art der Öffnungen: der Reiter ist gewählt, wenn alle dieselbe haben
      const kinds = new Set(os.map((i) => M.openings[i].kind));
      const one = kinds.size === 1 ? [...kinds][0] : null;
      const kindBar = os.length ? `<div class="ag-p3-row"><span class="ag-p3-lab">${t("p3Openings")}</span></div><div class="ag-seg small ${this.narrow ? "ag-pl-stack" : ""}" role="tablist" data-seg="p3kindm">${["door", "window", "pass", "wall"].map((k) => `<button role="tab" data-p3="kind" data-v="${k}" class="${one === k ? "on" : ""}" aria-selected="${one === k}">${kindDot(k)}${ic(KIND_ICON[k], 18)}<span>${t(`pl3dKind_${k}`)}</span></button>`).join("")}</div>
        <div class="ag-p3-btns"><button class="ag-btn" data-p3="kind-auto" ${os.some((i) => M.openings[i].fixed) ? "" : "disabled"}>${ic("refresh", 18)}${t("p3KindAuto")}</button></div>` : "";
      const tk = new Set(ws.map((i) => this._thickKind(M.drawn[i].t, M)));
      const thickBar = ws.length ? `<div class="ag-p3-row"><span class="ag-p3-lab">${t("p3Thick")}</span><div class="ag-seg small" role="tablist" data-seg="p3tm">${["in", "out"].map((k) => `<button role="tab" data-p3="w-thick" data-v="${k}" class="${tk.size === 1 && tk.has(k) ? "on" : ""}" aria-selected="${tk.size === 1 && tk.has(k)}">${ic(k === "in" ? "wallDraw" : "cube", 18)}<span>${t(k === "in" ? "p3Inner" : "p3Outer")}</span></button>`).join("")}</div></div>` : "";
      const walls = ps.length || ws.length;
      // Art (Wand oder Block) aller markierten Stücke und gezeichneten Wände; ein Reiter ist gewählt, wenn alle dieselbe haben
      const items = [...ps.filter((i) => !M.pieces[i].hidden).map((i) => M.pieces[i]), ...ws.map((i) => M.drawn[i])];
      const nBlock = items.filter((x) => x.block).length;
      const allBlock = items.length > 0 && nBlock === items.length;
      const kindOn = allBlock ? "block" : nBlock ? null : "wall";
      inner = `<div class="ag-p3-row ag-p3-title"><b>${ic("selectArea", 18)}${t("p3Marked")}</b><span class="ag-p3-pill">${t(n === 1 ? "p3MarkedN1" : "p3MarkedN", { count: n })}</span></div>
        <p class="ag-t2 ag-small" data-p3-part="parts">${parts.join(" · ")}${hidden && !allHidden ? ` · ${t("p3MarkedHidden", { count: hidden })}` : ""}</p>
        ${!walls ? "" : allHidden ? `<p class="ag-t2 ag-small">${t("p3IsHidden")}</p>` : `${this._pieceKindHtml(kindOn)}${allBlock ? this._blockHeightHtml(own ? shown[0] : NaN) : this._heightHtml(own ? shown[0] : NaN, wallCm)}`}
        ${thickBar}${kindBar}
        ${walls ? `<div class="ag-p3-btns"><button class="ag-btn ${allHidden ? "" : "ag-p3-danger"}" data-p3="sel-hide">${ic(allHidden ? "eye" : "eyeOff", 18)}${t(allHidden ? "p3Show" : "p3Remove")}</button></div>` : ""}`;
    } else if (s.type === "drawn" && M.drawn?.[s.i]) {
      const w = M.drawn[s.i];
      const len = Math.hypot(w.x1 - w.x0, w.y1 - w.y0) * M.mpu;
      inner = `<div class="ag-p3-row ag-p3-title"><b>${ic("wallDraw", 18)}${t("p3Drawn")}</b><span class="ag-p3-pill">${t("p3PieceInfo", { m: this._m(len) })}</span></div>
        <div class="ag-p3-row"><span class="ag-p3-lab">${t("p3Thick")}<small class="ag-p3-tval" data-p3-part="tval">${t("p3PieceInfo", { m: this._m(w.t * M.mpu) })}</small></span><div class="ag-seg small" role="tablist" data-seg="p3t">${["in", "out"].map((k) => `<button role="tab" data-p3="w-thick" data-v="${k}" class="${this._thickKind(w.t, M) === k ? "on" : ""}" aria-selected="${this._thickKind(w.t, M) === k}">${ic(k === "in" ? "wallDraw" : "cube", 18)}<span>${t(k === "in" ? "p3Inner" : "p3Outer")}</span></button>`).join("")}</div></div>
        ${this._pieceKindHtml(w.block ? "block" : "wall")}${w.block ? this._blockHeightHtml(w.hcm) : this._heightHtml(w.hcm, wallCm)}
        <p class="ag-t2 ag-small">${t("p3DrawnEnds")}</p>
        <div class="ag-p3-btns"><button class="ag-btn ag-p3-danger" data-p3="sel-del">${ic("trash", 18)}${t("p3Delete")}</button></div>`;
    } else if (s.type === "opening" && M.openings[s.i]) {
      const op = M.openings[s.i];
      const manual = Number.isInteger(op.manual);
      const stair = this.p3.isStair(op.kind), furn = this.p3.isFurniture(op.kind);
      const isOn = (k) => (k === "stair" ? stair : k === "window" ? this.p3.isWindow(op.kind) : op.kind === k);
      const kindTab = (k) => `<button role="tab" data-p3="kind" data-v="${k}" class="${isOn(k) ? "on" : ""}" aria-selected="${isOn(k)}">${kindDot(k)}${ic(KIND_ICON[k], 18)}<span>${t(`pl3dKind_${k}`)}</span></button>`;
      // Grösse und Ziehen (2.22.0): Breite entlang der Wand (bei einer Treppe die Länge), Tiefe quer dazu
      const wl = (op.horiz ? op.x1 - op.x0 : op.y1 - op.y0) * M.mpu, dp = (op.horiz ? op.y1 - op.y0 : op.x1 - op.x0) * M.mpu;
      const drag = this.p3.OP_KINDS.includes(op.kind) ? `<p class="ag-t2 ag-small ag-p3-opdrag">${t(furn ? "p3FurnDrag" : stair ? "p3StairDrag" : "p3OpDrag")}</p>` : "";
      const dir = stair ? `<div class="ag-p3-row"><span class="ag-p3-lab">${t("p3StairDir")}</span><div class="ag-seg small" role="tablist" data-seg="p3stair">${["stairup", "stairdown"].map((k) => `<button role="tab" data-p3="stair-dir" data-v="${k}" class="${op.kind === k ? "on" : ""}" aria-selected="${op.kind === k}">${ic(k === "stairup" ? "arrowUp" : "arrowDown", 18)}<span>${t(k === "stairup" ? "p3StairUp" : "p3StairDown")}</span></button>`).join("")}</div></div>` : "";
      const links = this._links(M);
      const who = [...links.entries()].filter(([, i]) => i === s.i).map(([e]) => this.host._name?.(e) || e); // maskiert wird einmal, im Text (t); Review 2026-12-14, P3D-9
      // Fenster bodentief (2.24.0): ein Schalter unter den Reitern, nur bei einem Fenster
      const full = this.p3.isWindow(op.kind) ? `<div class="ag-setrow ag-p3-floorlen">${rowIcon("windowFull", op.kind === "windowfull")}<button type="button" class="ag-toggle ${op.kind === "windowfull" ? "on" : ""}" data-p3="floorlen" role="switch" aria-checked="${op.kind === "windowfull"}" aria-label="${t("p3FloorLen")}"></button>
        <div class="ag-settx"><b>${t("p3FloorLen")}</b><small>${txt(this._t("p3FloorLenHint"))}</small></div></div>` : "";
      // Möbel (2.23.0): Art unter den Möbeln, drehen um 90° oder 180°, löschen
      const fcat = furn ? this._furnCat(`sel:${s.i}`, op.kind) : "living";
      const furnTabs = `${this._catBar(fcat)}<div class="ag-seg small ag-pl-stack ag-p3-kinds" role="tablist" data-seg="p3kind" data-seg-rows>${this.p3.FURN_CATS[fcat].map((k) => `<button role="tab" data-p3="kind" data-v="${k}" class="${op.kind === k ? "on" : ""}" aria-selected="${op.kind === k}">${ic(KIND_ICON[k], 18)}<span>${t(`pl3dKind_${k}`)}</span></button>`).join("")}</div>${this.p3.FURN_H.includes(op.kind) ? this._furnHeightHtml(op) : ""}
        ${op.kind === "plant" ? "" : `<div class="ag-p3-btns"><button class="ag-btn" data-p3="turn" data-v="90">${ic("rotateRight", 18)}${t("p3Turn90")}</button>${op.kind === "tvset" ? "" : `<button class="ag-btn" data-p3="flip" data-v="3">${ic("repeat", 18)}${t("p3Turn180")}</button>`}${op.kind === "sofal" ? `<button class="ag-btn" data-p3="flip" data-v="1">${ic("flowSide", 18)}${t("p3SofaSide")}</button>` : ""}</div>`}${op.kind === "tvset" ? `<p class="ag-t2 ag-small">${t("p3TvsetHint")}</p>` : ""}`;
      inner = `<div class="ag-p3-row ag-p3-title"><b>${ic(KIND_ICON[op.kind], 18)}${t(furn ? `pl3dKind_${op.kind}` : stair ? "pl3dKind_stair" : "p3Opening")}</b><span class="ag-p3-pill" data-p3-part="opsize">${t("p3OpSize", { w: this._m(wl), d: this._m(dp) })}</span></div>
        ${furn ? furnTabs : `<div class="ag-seg small ag-pl-stack ag-p3-kinds" role="tablist" data-seg="p3kind" data-seg-rows>${(manual ? OP_TABS : FOUND_TABS).map(kindTab).join("")}</div>${dir}${full}`}
        <p class="ag-t2 ag-small">${manual ? t("p3OpManual") : t("pl3dKindAuto", { kind: this._t(`pl3dKind_${op.auto}`) })}${who.length ? ` · ${t("p3LinkedWith", { names: who.join(", ") })}` : ""}</p>
        ${op.kind === this.p3.NONE ? `<p class="ag-t2 ag-small ag-p3-removed">${t("p3OpRemoved")}</p>` : ""}
        ${["door", "slide", "garage", "window", "windowfull", "balcony"].includes(op.kind) ? `<div class="ag-p3-btns">${this.p3.isWindow(op.kind) ? "" : `<button class="ag-btn" data-p3="flip" data-v="1">${ic("flowSide", 18)}${t("p3FlipHinge")}</button>`}<button class="ag-btn" data-p3="flip" data-v="2">${ic("repeat", 18)}${t("p3FlipSide")}</button></div>` : ""}
        ${["door", "slide", "garage", "window", "windowfull", "balcony", "pass"].includes(op.kind) ? `<div class="ag-p3-btns"><button class="ag-btn" data-p3="turn" data-v="90">${ic("rotateRight", 18)}${t("p3Turn90")}</button></div>` : ""}
        ${op.kind === "door" ? this._leafHtml(op, who.length > 0) : ""}
        ${stair ? `<div class="ag-p3-btns"><button class="ag-btn" data-p3="turn" data-v="90">${ic("rotateRight", 18)}${t("p3Turn90")}</button><button class="ag-btn" data-p3="flip" data-v="1">${ic("flowSide", 18)}${t("p3StairFlip")}</button></div>${this._railHtml(op)}` : ""}${drag}
        ${manual ? `<div class="ag-p3-btns">${furn || stair ? `<button class="ag-btn" data-p3="dup">${ic("copy", 18)}${t("p3Duplicate")}</button>` : ""}<button class="ag-btn ag-p3-danger" data-p3="sel-del">${ic("trash", 18)}${t("p3Delete")}</button></div>` : ""}`;
    } else if (s.type === "mark") {
      const links = this._links(M);
      const manual = (this.draft.links || []).find((l) => l[0] === s.e);
      const idx = links.get(s.e);
      const op = idx !== undefined ? M.openings[idx] : null;
      const status = op ? t(manual ? "p3LinkManual" : "p3LinkAuto", { op: this._t(`pl3dKind_${op.kind}`) }) : t("p3LinkNone");
      inner = `<div class="ag-p3-row ag-p3-title"><b>${ic("link", 18)}${esc(this.host._name?.(s.e) || s.e)}</b></div>
        <p class="ag-t2 ag-small">${status}</p>
        <div class="ag-p3-btns"><button class="ag-btn ${this.linking ? "on" : ""}" data-p3="link-pick">${ic("crosshairs", 18)}${t("p3LinkPick")}</button><button class="ag-btn" data-p3="link-none" ${manual && manual.length === 1 ? "disabled" : ""}>${ic("close", 18)}${t("p3LinkClear")}</button>
        <button class="ag-btn" data-p3="link-auto" ${manual ? "" : "disabled"}>${ic("refresh", 18)}${t("p3LinkReset")}</button></div>`;
    }
    return chapter(this._t("p3Sel"), `<div class="ag-card ag-p3-card" data-p3-part="sel">${inner}</div>`);
  }

  _detectHtml(M) {
    const t = (k, v) => esc(this._t(k, v));
    // Ohne Wahl "Nur dicke | Auch dünne Linien" und ohne Kennzahlen (seit 2.30.0, Wunsch des Nutzers 2026-12-17: "Das muss automatisch funktionieren,
    // streich es raus"): die Erkennung nimmt den Standard; ein früher gespeichertes `thin` gilt weiter, bis "Neu erkennen" es löscht
    const fixes = FIX_KEYS.reduce((n, k) => n + (this.draft[k]?.length || 0), 0);
    return chapter(this._t("p3Detect"), `<div class="ag-card ag-p3-card">
      ${M ? this.p3.quality(M).map((code) => `<div class="ag-pl-note warn ag-p3-q" data-q="${code}">${ic("alert", 18)}<span>${t(`p3Q_${code}`)}</span></div>`).join("") : ""}
      ${M ? `<div class="ag-p3-row"><span class="ag-p3-lab">${t("p3ScaleTitle")}</span></div>
      <p class="ag-t2 ag-small" data-p3-part="scale">${t(M.scaled ? "p3ScaleManual" : M.doors ? "p3ScaleDoor" : "p3ScaleGuess", { m: this._m(1000 * M.mpu) })}</p>
      <div class="ag-p3-btns"><button class="ag-btn ${this.placing === "scale" ? "on" : ""}" data-p3="scale-pick" aria-pressed="${this.placing === "scale"}">${ic("height", 18)}${t("p3ScalePick")}</button><button class="ag-btn" data-p3="scale-reset" ${this.draft.scale ? "" : "disabled"}>${ic("reset", 18)}${t("p3ScaleReset")}</button></div>` : ""}
      <div class="ag-p3-btns"><button class="ag-btn" data-p3="reset" ${fixes || this.draft.scale ? "" : "disabled"}>${ic("reset", 18)}${t("pl3dReset")}</button></div></div>`);
  }

  // Legende (seit 2.30.0 ein Fenster mit Kapiteln: Wände, Öffnungen, Treppe und Möbel, Sensoren; je Zeile Symbol und Text). Seit 2.22.0 (Mockup
  // karte-oeffnungen-v1, Variante B) dieselben Symbole wie auf der Karte; nur feste Werte (LEGEND_SVG, Klassen der Farbfelder)
  _legendHtml() {
    const t = (k) => esc(this._t(k));
    const sym = (k) => `<svg class="ag-p3-lgs" viewBox="0 0 32 20" aria-hidden="true">${LEGEND_SVG[k]}</svg>`;
    const sw = (c) => `<span class="ag-p3-lgsw" aria-hidden="true"><i class="${c}"></i></span>`;
    const row = (s, label) => `<div class="ag-p3-legrow">${s}<span>${label}</span></div>`;
    const card = (rows) => `<div class="ag-card ag-pl-m3legend">${rows.join("")}</div>`;
    return `${chapter(this._t("p3LegWalls"), card([row(sw("w"), t("pl3dKind_wall")), row(sw("o"), t("p3OwnHeight")), row(sw("g"), t("p3DrawnLegend")), row(sw("b"), t("pl3dKind_block")), row(sw("h"), t("pl3dHiddenLegend"))]))}
      ${chapter(this._t("p3Openings"), card(["door", "balcony", "window", "slide", "pass", "garage"].map((k) => row(sym(k), t(k === "door" ? "p3LegendDoor" : `pl3dKind_${k}`)))))}
      ${chapter(this._t("p3LegPlaced"), card([row(sym("stair"), t("pl3dKind_stair")), row(sym("furn"), t("p3LegendFurn"))]))}
      ${chapter(this._t("p3LegSensors"), card([row(sym("sensor"), t("p3LegendSensor"))]))}`;
  }

  // Fenster "Hinweise und Legende" (2.30.0): oben die Anleitung des gewählten Werkzeugs (oder des laufenden Schritts), darunter die Legende
  _openInfo() {
    const dlg = this.host._root.getElementById("ag-p3legend");
    if (!dlg) return;
    const label = { select: "p3ToolSelect", draw: "p3ToolDraw", erase: "p3ToolErase", crop: "p3ToolCrop" };
    const now = this.linking ? "p3InfoLink" : this.placing === "op" ? "p3ToolOp" : this.placing === "scale" ? "p3ScalePick" : label[this.tool] || "p3ToolSelect";
    // Tasten und rechte Maustaste (2.38.0) nur am Computer und nur beim Auswählen
    const keys = !this.narrow && this.tool === "select" && !this.linking && !this.placing ? `<p>${txt(this._t("p3HintKeys"))}</p>` : "";
    const how = chapter(this._t(now), `<div class="ag-card ag-p3-infocard"><p>${txt(this._t(this._hintKey()))}</p>${keys}</div>`);
    this.host._setHtml(dlg, `<div class="ag-dlg-body ag-p3-legdlg">${iconTitle("info", "on", this._t("p3Info"))}${how}${this._legendHtml()}
      <div class="ag-dlg-btns"><button class="ag-btn primary" data-dlg-x>${ic("close", 18)}${esc(this._t("close"))}</button></div></div>`);
    if (!dlg.open) dlg.showModal();
  }

  // Griffe für die Dicke einer gezeichneten Wand [x0, y0, x1, y1, Dicke(, cm)]: die Mitte jeder Längsseite, mit der Richtung nach aussen (`n`, `side`)
  // `off`: der Griff steht so weit ausserhalb der Seite (Planeinheiten); ohne Angabe der Abstand für die Anzeige (GRIP_OFF_PX, bei jedem Zoom gleich)
  _sideGrips(w, off = this._gripOff()) {
    const vx = w[2] - w[0], vy = w[3] - w[1], l = Math.hypot(vx, vy);
    if (!(l > 0)) return [];
    const nx = -vy / l, ny = vx / l, mx = (w[0] + w[2]) / 2, my = (w[1] + w[3]) / 2, half = w[4] / 2;
    return [1, -1].map((side) => ({ side, nx: nx * side, ny: ny * side, x: mx + nx * side * (half + off), y: my + ny * side * (half + off) }));
  }

  // Der Griff steht knapp ausserhalb der Wand: ein Finger auf der Wand selbst verschiebt sie (2.17.0; am Handy fing ein Griff auf der Kante sonst jedes
  // Ziehen einer schmalen Wand ab)
  _gripOff() {
    return GRIP_OFF_PX / (this._xf()?.s || 1);
  }

  // Dicke ziehen: die gegriffene Seite wandert um die Bewegung des Zeigers seit dem Greifen (pt0; nie ein Sprung beim Greifen), die andere bleibt stehen;
  // die Dicke bleibt in WALL_T, die Wand im Plan. Null: kein neuer Stand
  _thickWall(w, side, pt, pt0) {
    const h = this._sideGrips(w, 0).find((q) => q.side === side);
    if (!h) return null;
    const [lo, hi] = this.p3.WALL_T;
    const tt = clamp(Math.round(w[4] + (pt[0] - pt0[0]) * h.nx + (pt[1] - pt0[1]) * h.ny), lo, hi);
    const dx = Math.round(h.nx * (tt - w[4]) / 2), dy = Math.round(h.ny * (tt - w[4]) / 2);
    const nw = [w[0] + dx, w[1] + dy, w[2] + dx, w[3] + dy, tt, ...w.slice(5)];
    const H = this.floor()?.h || 750;
    if ([nw[0], nw[2]].some((x) => x < 0 || x > 1000) || [nw[1], nw[3]].some((y) => y < 0 || y > H)) return null;
    return nw;
  }

  // Dicke einer neuen Wand: Innenwand 12 cm, Aussenwand wie die erkannten dicken Wände (mindestens 25 cm), in Planeinheiten des Bildes
  _thick(kind, M) {
    const [lo, hi] = this.p3.WALL_T;
    const inner = clamp(Math.round(0.12 / M.mpu), lo, hi);
    return kind === "out" ? clamp(Math.max(inner + 2, Math.round(0.25 / M.mpu), M.thick || 0), lo, hi) : inner;
  }

  _thickKind(tt, M) {
    return Math.abs(tt - this._thick("out", M)) < Math.abs(tt - this._thick("in", M)) ? "out" : "in";
  }

  // Sensoren dieses Stockwerks, die eine Öffnung haben können (Tür, Fenster, Schloss)
  _marks() {
    const f = this.floor();
    const plan = this.host.plan;
    let rows = this._rows;
    if (!rows || this._rowsAt !== this.host._data) {
      rows = this._rows = new Map(this.host.list.rows().map((r) => [r.id, r]));
      this._rowsAt = this.host._data;
    }
    return (f?.marks || []).map((mk) => ({ e: mk.e, x: mk.x, y: mk.y, kind: plan._kind3d(rows.get(mk.e)) })).filter((mk) => ["door", "window", "lock"].includes(mk.kind));
  }

  _links(M) {
    return this.p3.linkMap(M, this._marks(), this.draft.links);
  }

  // ----- Karte -----

  _mount() {
    const dlg = this.dlg;
    const slot = dlg?.querySelector("[data-p3-slot=map]");
    if (slot) {
      if (!this.cv) {
        this.cv = document.createElement("canvas");
        this.cv.className = "ag-p3-map";
        this.cv.dataset.p3 = "map";
        this.cv.addEventListener("pointerdown", (e) => this._down(e));
        this.cv.addEventListener("pointermove", (e) => this._move(e));
        this.cv.addEventListener("pointerup", (e) => this._up(e));
        this.cv.addEventListener("pointercancel", (e) => this._up(e, true));
        this.cv.addEventListener("wheel", (e) => this._wheel(e), { passive: false });
        this.cv.addEventListener("contextmenu", (e) => e.preventDefault());
        // Fokus auf der Karte (2.38.0): die Tasten (Pfeile, Entf, Strg+D) kommen nur an, wenn der Fokus im Fenster liegt; ein Klick auf eine Zeichenfläche
        // ohne tabindex gäbe ihn an die Seite ab
        this.cv.tabIndex = 0;
      }
      slot.replaceWith(this.cv);
    }
    const pslot = dlg?.querySelector("[data-p3-slot=prev]");
    if (pslot && this.p3.webglOk()) {
      if (!this.scene) {
        this.scene = new this.p3.Scene3D();
        // Kontext wieder da (Review 2026-12-14, P3D-1): Modell und Boden neu (der Zeichner hat seine Signaturen geleert); verloren bleibt die Vorschau leer
        this.scene.onChange = () => { if (this.active && this.dlg?.open) this._drawPrev(true); };
        const c = this.scene.canvas;
        // Drehen wie in der Übersicht (plan3d.Orbit, 2.6.0)
        this._orbit = new this.p3.Orbit({
          get: () => this.cam,
          set: (cam) => { this.cam = this.p3.clampCam(cam); this._drawPrev(true); },
          size: () => { const r = c.getBoundingClientRect(); return [r.width, r.height]; },
          box: () => { const f = this.floor(); const H = f?.h || 750; return this.p3.viewBox(f?.tf, H, this._crop()) || [-500, -H / 2, 500, H / 2]; },
        });
        c.addEventListener("pointerdown", (e) => {
          if (e.pointerType === "mouse" && e.button > 2) return;
          cancelAnimationFrame(this._lookRaf || 0); // eine Geste hält die Drehung zur Auswahl an
          this._lookRaf = 0;
          this._orbit.down(e);
          try { c.setPointerCapture(e.pointerId); } catch { /* ohne Festhalten */ }
        });
        c.addEventListener("contextmenu", (e) => e.preventDefault()); // die rechte Maustaste verschiebt (2.10.0)
        c.addEventListener("pointermove", (e) => this._orbit.move(e));
        c.addEventListener("pointerup", (e) => this._orbit.up(e));
        c.addEventListener("pointercancel", (e) => this._orbit.up(e));
        c.addEventListener("wheel", (e) => {
          e.preventDefault();
          this.cam = this.p3.clampCam({ ...this.cam, z: this.cam.z * Math.exp(-e.deltaY * 0.0016) });
          this._drawPrev();
        }, { passive: false });
      }
      pslot.replaceWith(this.scene.canvas);
    }
    requestAnimationFrame(() => {
      this._drawMap();
      this._drawPrev(true);
    });
  }

  // Ausschnitt mit allem, was zum Modell gehört (Wände, Öffnungen, gezeichnete Wände, Sensoren mit Öffnung); ohne Inhalt das ganze Bild
  _contentBox(M) {
    const H = this.floor()?.h || 750;
    if (this.tool === "crop") return [0, 0, 1000, H]; // Beim Zuschneiden zeigt die Karte immer den ganzen Plan mit Rahmen (2.6.1)
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const add = (a, b, c, d) => {
      x0 = Math.min(x0, a, c); y0 = Math.min(y0, b, d);
      x1 = Math.max(x1, a, c); y1 = Math.max(y1, b, d);
    };
    for (const p of M?.pieces || []) add(p.x0, p.y0, p.x1, p.y1);
    for (const op of M?.openings || []) add(op.x0, op.y0, op.x1, op.y1);
    for (const w of M?.drawn || []) add(w.x0, w.y0, w.x1, w.y1);
    for (const mk of this._marks()) add(mk.x, mk.y, mk.x, mk.y);
    if (!(x1 - x0 > 20 && y1 - y0 > 20)) return [0, 0, 1000, H];
    const pad = Math.max(12, 0.04 * Math.max(x1 - x0, y1 - y0));
    return [Math.max(0, x0 - pad), Math.max(0, y0 - pad), Math.min(1000, x1 + pad), Math.min(H, y1 + pad)];
  }

  // Am Handy: so hoch, wie das Modell bei voller Breite braucht, höchstens bis zur Werkzeugleiste (ohne Rollen sichtbar), mindestens 260 px
  _fitHeight(M) {
    if (!this.narrow) return false;
    const vp = this.dlg?.querySelector("[data-p3-vp]");
    const body = this.dlg?.querySelector(".ag-dlg-body");
    const w = vp?.clientWidth || 0;
    if (!w || !body) return false;
    const [x0, y0, x1, y1] = this._contentBox(M);
    const top = vp.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop;
    // Beim Zuschneiden bleibt Platz für Zoomleiste und Hinweis unter der Karte, damit man sofort sieht, was zu tun ist (2.6.1)
    // Unter der Karte bleibt am Handy immer die Zoomleiste sichtbar. Die kleine 3D-Vorschau daneben (2.11.0) gibt es seit 2.12.1 nicht mehr
    // (Wunsch des Nutzers 2026-12-12: "kann schon oben via Reiter gemacht werden")
    const room = body.clientHeight - top - 10 - (this.tool === "crop" ? 215 : 64);
    const want = Math.round(clamp(w * ((y1 - y0) / (x1 - x0)) * 1.04, 260, Math.max(260, room)));
    if (Math.abs(want - this._vpH) <= 2) return false; // nie eine Schleife, auch wenn der Platz fehlt
    this._vpH = want;
    Object.assign(vp.style, { height: `${want}px`, aspectRatio: "auto", maxHeight: "none" });
    return true;
  }

  // Ausschnitt auf das Modell (Knopf "Einpassen" und beim Öffnen)
  _fitView(M) {
    const cv = this.cv;
    const H = this.floor()?.h || 750;
    const w = cv?.clientWidth || 0, h = cv?.clientHeight || 0;
    if (!w || !h) return false;
    const [x0, y0, x1, y1] = this._contentBox(M);
    const k = this._baseK();
    const bs = Math.min(w / 1000, h / H) * k;
    const z = clamp((Math.min(w / (x1 - x0), h / (y1 - y0)) * k) / bs, ZOOM[0], ZOOM[1]);
    this.view = { z, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
    this._paintZoom();
    return true;
  }

  // Rand um den Plan: beim Zuschneiden grösser, damit die Griffe am Bildrand ganz im Bild liegen (2.6.1)
  _baseK() {
    return this.tool === "crop" ? 0.84 : 0.96;
  }

  // Lage der Karte: Planeinheit -> Bildschirmpunkt der Zeichenfläche
  _xf() {
    const cv = this.cv;
    const f = this.floor();
    const w = cv?.clientWidth || 1, h = cv?.clientHeight || 1;
    const bs = Math.min(w / 1000, h / (f?.h || 750)) * this._baseK();
    const s = bs * this.view.z;
    return { s, ox: w / 2 - this.view.cx * s, oy: h / 2 - this.view.cy * s, w, h };
  }

  _toPlan(e) {
    const r = this.cv.getBoundingClientRect();
    const { s, ox, oy } = this._xf();
    return [(e.clientX - r.left - ox) / s, (e.clientY - r.top - oy) / s];
  }

  _drawMap() {
    const cv = this.cv;
    const f = this.floor();
    if (!cv?.isConnected || !f) return;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    const { s, ox, oy, w, h } = this._xf();
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    const g = cv.getContext("2d");
    if (!this._fitted) {
      const M0 = this.model();
      if (M0 && this._fitHeight(M0)) return requestAnimationFrame(() => this._drawMap());
      if (M0 && this._fitView(M0)) {
        this._fitted = true;
        return this._drawMap();
      }
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.fillStyle = this._css("--ag-card", "#fff");
    g.fillRect(0, 0, w, h);
    g.translate(ox, oy);
    g.scale(s, s);
    const url = this.host.plan.img(f.image);
    if (url && url !== "loading" && url !== "error") {
      let im = this._img;
      if (!im || im.src !== url) {
        im = this._img = new Image();
        im.src = url;
        im.decode().then(() => this._drawMap()).catch(() => {});
      }
      if (im.complete && im.naturalWidth) {
        g.fillStyle = "#fbfaf6";
        g.fillRect(0, 0, 1000, f.h);
        g.globalAlpha = 0.32;
        g.drawImage(im, 0, 0, 1000, f.h);
        g.globalAlpha = 1;
      }
    }
    const M = this.model();
    const acc = this._css("--ag-primary", "rgb(30, 136, 229)");
    const px = 1 / s;
    if (!M) {
      this._drawCrop(g, acc, px);
      return;
    }
    const dark = "#0d47a1";
    const sel = this.sel;
    const { pieces: selPieces, walls: selWalls, openings: selOps } = this._selSets(M);
    // Schraffur je Akzentfarbe einmal gezeichnet (nicht bei jedem Bild einer Geste)
    if (this._hatch?.acc !== acc) {
      const c = document.createElement("canvas");
      c.width = c.height = 8;
      const x = c.getContext("2d");
      x.fillStyle = "rgba(255,255,255,.55)";
      x.fillRect(0, 0, 8, 8);
      x.strokeStyle = acc;
      x.lineWidth = 3;
      x.beginPath();
      x.moveTo(-2, 10); x.lineTo(10, -2);
      x.stroke();
      this._hatch = { acc, c };
    }
    const hatch = g.createPattern(this._hatch.c, "repeat");
    for (const [i, p] of M.pieces.entries()) {
      // Ausgeschnitten (2.17.0): nur die Teile, die übrig bleiben
      for (const q of p.parts || [p]) {
      const r = [q.x0, q.y0, Math.max(px, q.x1 - q.x0), Math.max(px, q.y1 - q.y0)];
      if (p.hidden) {
        g.fillStyle = "rgba(140, 146, 156, .3)";
        g.fillRect(...r);
        g.setLineDash([3 * px, 2 * px]);
        g.strokeStyle = "#8a9099";
        g.lineWidth = px;
        g.strokeRect(...r);
        g.setLineDash([]);
      } else {
        // Ein Block (2026-12-15) steht im Holzton, nie in der Farbe der Wände
        g.fillStyle = p.block ? MAP_COL.block : Number.isFinite(p.hcm) ? hatch : acc;
        g.globalAlpha = selPieces.has(i) ? 1 : 0.82;
        g.fillRect(...r);
        g.globalAlpha = 1;
        if (Number.isFinite(p.hcm) || p.block) {
          g.strokeStyle = p.block ? MAP_COL.door : acc;
          g.lineWidth = px;
          g.strokeRect(...r);
        }
      }
      if (selPieces.has(i)) {
        g.strokeStyle = dark;
        g.lineWidth = 2 * px;
        g.strokeRect(r[0] - px, r[1] - px, r[2] + 2 * px, r[3] + 2 * px);
      }
      }
    }
    // Was auf einem Möbel stehen kann, zuletzt (2.38.0 Pflanze, 2.39.0 TV-Gerät): es liegt auf der Karte über dem Möbel, wie in 3D; dazu, wohin ein
    // TV-Gerät schaut und ob es steht oder hängt (plan3d.topInfo, dieselbe Rechnung wie in 3D)
    const tops = this.p3.topInfo(M, this.draft.h || this.p3.WALL_H_DEFAULT);
    this._topOf = new Map([...tops].map(([i, v]) => [M.openings[i], v]));
    const topper = (op) => this.p3.TOPPERS.includes(op.kind);
    M.openings.map((op, i) => [op, i]).sort((a, b) => topper(a[0]) - topper(b[0])).forEach(([op, i]) => {
      const r = [op.x0, op.y0, Math.max(2 * px, op.x1 - op.x0), Math.max(2 * px, op.y1 - op.y0)];
      if (op.kind === this.p3.NONE) {
        // Entfernt (2.17.0): wie ein ausgeblendetes Stück, ein zweiter Tipp mit "Entfernen" holt die Öffnung zurück
        g.fillStyle = "rgba(140, 146, 156, .3)";
        g.fillRect(...r);
        g.setLineDash([3 * px, 2 * px]);
        g.strokeStyle = "#8a9099";
        g.lineWidth = px;
        g.strokeRect(...r);
        g.setLineDash([]);
      } else if (op.kind === "wall" || (!MAP_COL[this.p3.isStair(op.kind) ? "stair" : op.kind] && !this.p3.isFurniture(op.kind))) {
        g.fillStyle = acc;
        g.fillRect(...r);
      } else this._symbol(g, op, px, M.mpu);
      if (selOps.has(i) || (this.linking && op.kind !== "wall")) {
        g.strokeStyle = selOps.has(i) ? "#111" : acc;
        g.setLineDash(this.linking ? [4 * px, 3 * px] : []);
        g.lineWidth = 2 * px;
        g.strokeRect(op.x0 - 4 * px, op.y0 - 4 * px, op.x1 - op.x0 + 8 * px, op.y1 - op.y0 + 8 * px);
        g.setLineDash([]);
      }
    });
    const poly = (corners, fill, stroke) => {
      g.beginPath();
      corners.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.fillStyle = fill;
      g.fill();
      g.strokeStyle = stroke;
      g.lineWidth = 1.5 * px;
      g.stroke();
    };
    for (const [i, wl] of (M.drawn || []).entries()) {
      const on = selWalls.has(i);
      poly(wl.corners, wl.block ? MAP_COL.block : Number.isFinite(wl.hcm) ? hatch : acc, on ? dark : wl.block ? MAP_COL.door : "#01579b");
      // Dicke ziehen (2.17.0, Wunsch des Nutzers 2026-12-14): an der gewählten Wand je Längsseite ein eckiger Griff in der Mitte
      const dw = (this.live || this.draft).walls?.[i];
      if (dw && this.tool === "select" && this.sel?.type === "drawn" && this.sel.i === i) {
        for (const h of this._sideGrips(dw)) {
          const r = 6 * px;
          g.fillStyle = "#fff";
          g.fillRect(h.x - r, h.y - r, 2 * r, 2 * r);
          g.strokeStyle = "#01579b";
          g.lineWidth = 2 * px;
          g.strokeRect(h.x - r, h.y - r, 2 * r, 2 * r);
        }
      }
      for (const [x, y] of [[wl.x0, wl.y0], [wl.x1, wl.y1]]) {
        g.beginPath();
        // Im Werkzeug "Auswählen" sind die Enden Griffe: grösser, damit man sieht, wo man zieht
        g.arc(x, y, (on ? 8 : this.tool === "select" ? 6 : 4) * px, 0, 2 * Math.PI);
        g.fillStyle = "#fff";
        g.fill();
        g.strokeStyle = "#01579b";
        g.lineWidth = 2 * px;
        g.stroke();
      }
    }
    // Ausgeschnittene Rechtecke (2.17.0): gestrichelt rot, ein Tipp mit "Entfernen" hinein holt sie zurück
    for (const c of (this.live || this.draft).cuts || []) {
      if (c[4] === 1) {
        // Loch im Boden: dunkel wie in 3D
        g.fillStyle = "rgba(47, 52, 60, .55)";
        g.fillRect(c[0], c[1], c[2] - c[0], c[3] - c[1]);
      }
      g.setLineDash([6 * px, 4 * px]);
      g.strokeStyle = "#e5484d";
      g.lineWidth = 1.5 * px;
      g.strokeRect(c[0], c[1], c[2] - c[0], c[3] - c[1]);
      g.setLineDash([]);
    }
    // Bereiche (2.5.0): gestrichelter Rahmen, grau zum Ausblenden, in der Akzentfarbe mit Höhe
    for (const ar of this.draft.areas || []) {
      g.setLineDash([6 * px, 4 * px]);
      g.strokeStyle = ar.length === 5 ? acc : "#8a9099";
      g.lineWidth = 1.5 * px;
      g.strokeRect(ar[0], ar[1], ar[2] - ar[0], ar[3] - ar[1]);
      g.setLineDash([]);
    }
    // Sensoren mit Öffnung: Punkt, gestrichelte Linie zu ihrer Öffnung
    const links = this._links(M);
    for (const mk of this._marks()) {
      const idx = links.get(mk.e);
      // Verbindung zur Öffnung (2.22.0, Mockup karte-oeffnungen-v1): feine Linie in der Farbe der Öffnung, ein Punkt in ihrer Mitte
      if (idx !== undefined) {
        const op = M.openings[idx];
        const cx = (op.x0 + op.x1) / 2, cy = (op.y0 + op.y1) / 2;
        g.strokeStyle = MAP_COL[op.kind] || "#6b7280";
        g.globalAlpha = 0.75;
        g.setLineDash([2 * px, 3 * px]);
        g.lineWidth = 1.6 * px;
        g.beginPath();
        g.moveTo(mk.x, mk.y);
        g.lineTo(cx, cy);
        g.stroke();
        g.setLineDash([]);
        g.globalAlpha = 1;
        g.fillStyle = MAP_COL[op.kind] || "#6b7280";
        g.beginPath();
        g.arc(cx, cy, 2.6 * px, 0, 2 * Math.PI);
        g.fill();
      }
      this._markKnob(g, mk, px, sel?.type === "mark" && sel.e === mk.e, dark);
    }
    // Gewählte Öffnung (2.22.0): Griffe zum Ziehen, beim Ziehen die Grösse in Metern
    const so = sel?.type === "opening" ? M.openings[sel.i] : null;
    if (so && this.tool === "select" && !this.linking && !this.placing && this.p3.OP_KINDS.includes(so.kind)) {
      for (const q of this._opGrips(so)) {
        g.fillStyle = "#fff";
        g.strokeStyle = "#111";
        g.lineWidth = 2 * px;
        g.beginPath();
        if (q.type === "end") g.arc(q.x, q.y, 7 * px, 0, 2 * Math.PI);
        else g.rect(q.x - 6 * px, q.y - 6 * px, 12 * px, 12 * px);
        g.fill();
        g.stroke();
      }
    }
    const ob = this._g?.op?.box;
    if (ob && this._g.moved) {
      const horiz = this._g.op.M0.openings[this._g.op.i]?.horiz;
      const wl = (horiz ? ob[2] - ob[0] : ob[3] - ob[1]) * M.mpu, dp = (horiz ? ob[3] - ob[1] : ob[2] - ob[0]) * M.mpu;
      this._pill(g, this._t("p3OpSize", { w: this._m(wl), d: this._m(dp) }), (ob[0] + ob[2]) / 2, Math.min(ob[1], ob[3]) - 22 * px, px, dark);
    }
    // Neue Wand beim Zeichnen: gestrichelt mit Länge
    const d = this.drawing;
    if (d?.p0) {
      const p1 = d.p1 || d.p0;
      // Die Wand, wie sie wird (2.12.0, Meldung des Nutzers 2026-12-12: der Strich war vorn rund, Wände sind eckig): ein Rechteck in ihrer Dicke mit
      // geraden Enden genau an den beiden Punkten, halb durchsichtig mit gestricheltem Rand
      const th = Math.max(this._thick(this.wallT, M), 4 * px) / 2;
      const ll = Math.hypot(p1[0] - d.p0[0], p1[1] - d.p0[1]);
      if (ll > 0.5) {
        const nx = (-(p1[1] - d.p0[1]) / ll) * th, ny = ((p1[0] - d.p0[0]) / ll) * th;
        g.beginPath();
        g.moveTo(d.p0[0] - nx, d.p0[1] - ny);
        g.lineTo(p1[0] - nx, p1[1] - ny);
        g.lineTo(p1[0] + nx, p1[1] + ny);
        g.lineTo(d.p0[0] + nx, d.p0[1] + ny);
        g.closePath();
        g.fillStyle = acc;
        g.globalAlpha = 0.5;
        g.fill();
        g.globalAlpha = 1;
        g.setLineDash([8 * px, 5 * px]);
        g.strokeStyle = dark;
        g.lineWidth = 1.5 * px;
        g.stroke();
        g.setLineDash([]);
      }
      for (const [pt, snapped] of [[d.p0, d.s0], [p1, d.s1]]) {
        g.beginPath();
        g.arc(pt[0], pt[1], (snapped ? 8 : 5) * px, 0, 2 * Math.PI);
        g.fillStyle = snapped ? acc : "#fff";
        g.fill();
        g.strokeStyle = "#01579b";
        g.lineWidth = 2 * px;
        g.stroke();
      }
      const len = Math.hypot(p1[0] - d.p0[0], p1[1] - d.p0[1]) * M.mpu;
      if (len > 0.05) {
        this._pill(g, `${this._m(len)} m`, (d.p0[0] + p1[0]) / 2, (d.p0[1] + p1[1]) / 2 + 20 * px, px, dark);
      }
    }
    this._drawPlace(g, px);
    this._drawCrop(g, acc, px);
    // Gedrückt gehalten: ein Ring zeigt, dass Ziehen jetzt markiert
    if (this._g?.hold && !this.box) {
      g.beginPath();
      g.arc(this._g.pt[0], this._g.pt[1], 16 * px, 0, 2 * Math.PI);
      g.fillStyle = "rgba(30, 136, 229, .16)";
      g.fill();
      g.setLineDash([5 * px, 4 * px]);
      g.strokeStyle = acc;
      g.lineWidth = 2 * px;
      g.stroke();
      g.setLineDash([]);
    }
    // Rechteck: rot zum Entfernen, in der Akzentfarbe zum Markieren
    if (this.box) {
      const [x0, y0, x1, y1] = this.box;
      const red = !this.boxMark;
      g.fillStyle = red ? "rgba(229, 72, 77, .08)" : "rgba(30, 136, 229, .08)";
      g.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
      g.setLineDash([8 * px, 6 * px]);
      g.strokeStyle = red ? "#e5484d" : acc;
      g.lineWidth = 2 * px;
      g.strokeRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
      g.setLineDash([]);
    }
  }

  // Symbol einer Öffnung auf der Karte (2.22.0, Meldung des Nutzers 2026-12-17: "man erkennt nicht, in welche Richtung die Türe öffnet"; Mockup
  // karte-oeffnungen-v1, Variante B): wie im Bauplan, in der Farbe der Art. Anschlag und Seite aus plan3d.hingeOf, dieselben wie beim Flügel in 3D.
  // Striche in Bildschirmpunkten (px), damit sie bei jedem Zoom gleich kräftig sind
  _symbol(g, op, px, mpu) {
    if (this.p3.isFurniture(op.kind)) return this._furniture(g, op, px, mpu);
    const stair = this.p3.isStair(op.kind);
    const c = MAP_COL[stair ? "stair" : op.kind];
    // (Fenster bodentief nimmt die Farbe des Fensters: MAP_COL.windowfull)
    const { x0, y0, x1, y1, horiz } = op;
    const L = horiz ? x1 - x0 : y1 - y0, D = horiz ? y1 - y0 : x1 - x0;
    const [a0, a1] = horiz ? [x0, x1] : [y0, y1];
    const mid = horiz ? (y0 + y1) / 2 : (x0 + x1) / 2;
    const P = (a, off) => (horiz ? [a, mid + off] : [mid + off, a]);
    const h = this.p3.hingeOf(op);
    const line = (p, q, w, dash = []) => {
      g.setLineDash(dash);
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(...p);
      g.lineTo(...q);
      g.stroke();
      g.setLineDash([]);
    };
    const arrow = (p, q, size) => {
      const ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
      line(p, q, 1.6 * px);
      g.beginPath();
      g.moveTo(...q);
      g.lineTo(q[0] - size * Math.cos(ang - 0.45), q[1] - size * Math.sin(ang - 0.45));
      g.lineTo(q[0] - size * Math.cos(ang + 0.45), q[1] - size * Math.sin(ang + 0.45));
      g.closePath();
      g.fill();
    };
    // Die Lücke: Boden der Karte, leicht in der Farbe der Art
    g.fillStyle = "#fbfaf6";
    g.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.fillStyle = stair && op.kind === "stairdown" ? "rgba(47, 52, 60, .55)" : `${c}26`;
    g.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.strokeStyle = c;
    g.fillStyle = c;
    g.lineCap = "butt";
    if (stair) {
      // Treppe: Umriss, Stufen quer, Pfeil vom Anfang zum Ende; nach unten gestrichelt mit Dreieck nach unten
      const n = this.p3.stairSteps(this.draft.h || this.p3.WALL_H_DEFAULT);
      g.setLineDash(op.kind === "stairdown" ? [6 * px, 4 * px] : []);
      g.lineWidth = 1.6 * px;
      g.strokeRect(x0, y0, x1 - x0, y1 - y0);
      g.setLineDash([]);
      const fwd = h.ux + h.uy > 0;
      for (let k = 1; k < n; k += 1) {
        const a = fwd ? a0 + (k * L) / n : a1 - (k * L) / n;
        line(P(a, -D / 2), P(a, D / 2), 1 * px);
      }
      const s0 = fwd ? a0 + 0.12 * L : a1 - 0.12 * L, s1 = fwd ? a1 - 0.08 * L : a0 + 0.08 * L;
      g.beginPath();
      g.arc(...P(s0, 0), 3 * px, 0, 2 * Math.PI);
      g.fill();
      arrow(P(s0, 0), P(s1, 0), 9 * px);
      // Kennzeichen oben oder unten: Kreis mit Dreieck neben dem Ende
      const [bx, by] = P(fwd ? a1 - 0.3 * L : a0 + 0.3 * L, 0);
      g.fillStyle = "#fff";
      g.beginPath();
      g.arc(bx, by, 8 * px, 0, 2 * Math.PI);
      g.fill();
      g.lineWidth = 1.6 * px;
      g.stroke();
      g.fillStyle = c;
      const up = op.kind === "stairup" ? -1 : 1;
      g.beginPath();
      g.moveTo(bx, by + up * 4.5 * px);
      g.lineTo(bx - 4.5 * px, by - up * 3 * px);
      g.lineTo(bx + 4.5 * px, by - up * 3 * px);
      g.closePath();
      g.fill();
      return;
    }
    // Laibungen an beiden Enden
    line(P(a0, -D / 2), P(a0, D / 2), 2 * px);
    line(P(a1, -D / 2), P(a1, D / 2), 2 * px);
    if (op.kind === "balcony") {
      // Balkontür (2.24.0): Glas in der Lücke und ein Flügel aus Glas (hohl), gestrichelter Bogen wie bei der Tür
      const off = Math.max(1.5 * px, D * 0.16);
      line(P(a0, -off), P(a1, -off), 1.2 * px);
      line(P(a0, off), P(a1, off), 1.2 * px);
      const ex = h.x + h.nx * h.r, ey = h.y + h.ny * h.r;
      g.setLineDash([5 * px, 4 * px]);
      g.lineWidth = 1.4 * px;
      g.beginPath();
      g.arc(h.x, h.y, h.r, Math.atan2(h.uy, h.ux), Math.atan2(h.ny, h.nx), h.ux * h.ny - h.uy * h.nx < 0);
      g.stroke();
      g.setLineDash([]);
      const q = 2.2 * px, ux = h.ny, uy = -h.nx; // quer zum Flügel
      g.beginPath();
      g.moveTo(h.x + ux * q, h.y + uy * q);
      g.lineTo(ex + ux * q, ey + uy * q);
      g.lineTo(ex - ux * q, ey - uy * q);
      g.lineTo(h.x - ux * q, h.y - uy * q);
      g.closePath();
      g.fillStyle = `${MAP_COL.window}55`;
      g.fill();
      g.lineWidth = 1.4 * px;
      g.stroke();
      g.fillStyle = c;
      g.beginPath();
      g.arc(h.x, h.y, 3 * px, 0, 2 * Math.PI);
      g.fill();
    } else if (op.kind === "door") {
      // Flügel am Anschlag, gestrichelter Viertelkreis bis zur geschlossenen Lage: so geht sie auf
      const ex = h.x + h.nx * h.r, ey = h.y + h.ny * h.r;
      g.setLineDash([5 * px, 4 * px]);
      g.lineWidth = 1.4 * px;
      g.beginPath();
      g.arc(h.x, h.y, h.r, Math.atan2(h.uy, h.ux), Math.atan2(h.ny, h.nx), h.ux * h.ny - h.uy * h.nx < 0);
      g.stroke();
      g.setLineDash([]);
      g.lineCap = "round";
      line([h.x, h.y], [ex, ey], 3.2 * px);
      g.lineCap = "butt";
      g.beginPath();
      g.arc(h.x, h.y, 3 * px, 0, 2 * Math.PI);
      g.fill();
    } else if (this.p3.isWindow(op.kind)) {
      // Glas: zwei feine Linien in der Mitte der Wand, dazu die Kanten der Wand; bodentief (2.24.0) eine dritte Linie und kurze Striche bis zum Boden
      const off = Math.max(1.5 * px, D * 0.16);
      line(P(a0, -off), P(a1, -off), 1.5 * px);
      line(P(a0, off), P(a1, off), 1.5 * px);
      if (op.kind === "windowfull") {
        line(P(a0, 0), P(a1, 0), 1.5 * px);
        for (const a of [a0 + L * 0.25, a0 + L * 0.5, a0 + L * 0.75]) line(P(a, -D / 2), P(a, D / 2), 1 * px);
      }
      line(P(a0, -D / 2), P(a1, -D / 2), 1 * px);
      line(P(a0, D / 2), P(a1, D / 2), 1 * px);
    } else if (op.kind === "slide") {
      // Zwei versetzte Flügel, Doppelpfeil in Schieberichtung auf der Seite, zu der sie aufgeht
      const w = 0.6 * L, off = 2.4 * px, t = 3 * px;
      const r1 = horiz ? [a0, mid - off - t / 2, w, t] : [mid - off - t / 2, a0, t, w];
      const r2 = horiz ? [a1 - w, mid + off - t / 2, w, t] : [mid + off - t / 2, a1 - w, t, w];
      g.fillRect(...r1);
      g.fillRect(...r2);
      const side = (horiz ? h.ny : h.nx) || 1;
      const q = D / 2 + 9 * px;
      const pA = P(a0 + 0.3 * L, side * q), pB = P(a0 + 0.7 * L, side * q);
      arrow(pA, pB, 6 * px);
      arrow(pB, pA, 6 * px);
    } else if (op.kind === "pass") {
      // Durchgang ohne Tür: gestrichelt an beiden Seiten der Wand, wie ein Sturz im Bauplan
      line(P(a0, -D / 2), P(a1, -D / 2), 1.5 * px, [6 * px, 4 * px]);
      line(P(a0, D / 2), P(a1, D / 2), 1.5 * px, [6 * px, 4 * px]);
    } else if (op.kind === "garage") {
      // Tor als Balken, innen gestrichelt der Weg unter die Decke
      const t = 4 * px;
      g.fillRect(...(horiz ? [a0, mid - t / 2, L, t] : [mid - t / 2, a0, t, L]));
      const side = (horiz ? h.ny : h.nx) || 1, depth = 0.45 * L;
      const near = D / 2, far = D / 2 + depth;
      const [ra, rb] = side > 0 ? [near, far] : [-far, -near];
      g.setLineDash([6 * px, 4 * px]);
      g.lineWidth = 1.3 * px;
      if (horiz) g.strokeRect(a0 + 3 * px, mid + ra, L - 6 * px, rb - ra);
      else g.strokeRect(mid + ra, a0 + 3 * px, rb - ra, L - 6 * px);
      g.setLineDash([]);
    }
  }

  // Möbel auf der Karte (2.23.0, Wunsch des Nutzers 2026-12-17): wie im Einrichtungsplan, Holz oder Stoff. Vorn (Sitzseite, Front) zeigt wie der Flügel
  // einer Tür (hingeOf `n`), das Kopfende eines Betts liegt am Anfang (`u`); dieselbe Lage wie in 3D (plan3d.furnitureBoxes)
  _furniture(g, op, px, mpu) {
    const fill = MAP_COL[FURN_FILL[op.kind]], edge = FURN_EDGE[FURN_FILL[op.kind]];
    const { x0, y0, x1, y1 } = op;
    // Esstisch (2.30.0): Stühle immer an den langen Kanten, wie in 3D (plan3d.diningHoriz)
    const horiz = op.kind === "dining" ? this.p3.diningHoriz(op) : op.horiz;
    const [a0, a1] = horiz ? [x0, x1] : [y0, y1], [c0, c1] = horiz ? [y0, y1] : [x0, x1];
    const L = a1 - a0, D = c1 - c0;
    const h = this.p3.hingeOf(op);
    const top = this._topOf?.get(op);
    const front = typeof top?.face === "boolean" ? top.face : (horiz ? h.ny : h.nx) >= 0;
    const headStart = h.ux + h.uy > 0;
    const rect = (p0, p1, q0, q1) => (horiz ? [p0, q0, p1 - p0, q1 - q0] : [q0, p0, q1 - q0, p1 - p0]);
    const box = (p0, p1, q0, q1, f, w = 1.2 * px) => {
      const r = rect(p0, p1, q0, q1);
      if (f) { g.fillStyle = f; g.fillRect(...r); }
      g.lineWidth = w;
      g.strokeRect(...r);
    };
    const line = (p0, q0, p1, q1, w = 1 * px) => {
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(...(horiz ? [p0, q0] : [q0, p0]));
      g.lineTo(...(horiz ? [p1, q1] : [q1, p1]));
      g.stroke();
    };
    g.strokeStyle = edge;
    g.setLineDash([]);
    // Der Esstisch belegt nur einen Teil seines Platzes: dort nur ein feiner gestrichelter Umriss
    if (op.kind === "dining" || op.kind === "sofal" || op.kind === "plant" || op.kind === "tvset") {
      g.setLineDash([4 * px, 3 * px]);
      box(a0, a1, c0, c1, null, 1 * px);
      g.setLineDash([]);
    } else box(a0, a1, c0, c1, `${fill}8c`, 1.6 * px);
    const u = 1 / (mpu || 0.015); // Planeinheiten je Meter; der Massstab kommt von _drawMap (Review PERF-32), nie das ganze Modell je Möbel
    if (op.kind === "sofa") {
      // Rücken hinten, Armlehnen an den Enden, Polster dazwischen
      const bt = Math.min(D * 0.35, 0.22 * u), arm = Math.min(L * 0.2, 0.2 * u);
      const [b0, b1] = front ? [c0, c0 + bt] : [c1 - bt, c1];
      box(a0, a1, b0, b1, `${fill}cc`);
      box(a0, a0 + arm, c0, c1, `${fill}cc`);
      box(a1 - arm, a1, c0, c1, `${fill}cc`);
      const n = Math.max(1, Math.min(4, Math.round((L - 2 * arm) / (0.65 * u))));
      for (let k = 1; k < n; k += 1) {
        const a = a0 + arm + (k * (L - 2 * arm)) / n;
        line(a, front ? b1 : c0, a, front ? c1 : b0);
      }
    } else if (op.kind === "sofal") {
      // L-Sofa: Sitz und Rücken über die ganze Länge, die Liege am anderen Ende bis nach vorn (wie 3D, plan3d.furnitureBoxes); p vom Kopfende, q von hinten
      const bt = Math.min(D * 0.2, 0.2 * u), arm = Math.min(L * 0.1, 0.2 * u), ds = Math.min(0.95 * u, D * 0.6), cw = Math.min(0.95 * u, L * 0.38);
      const P = (p0, p1) => (headStart ? [a0 + p0, a0 + p1] : [a1 - p1, a1 - p0]), Q = (q0, q1) => (front ? [c0 + q0, c0 + q1] : [c1 - q1, c1 - q0]);
      box(...P(0, L), ...Q(0, ds), `${fill}8c`, 1.6 * px);
      box(...P(L - cw, L), ...Q(ds, D), `${fill}8c`, 1.6 * px);
      box(...P(arm, L - arm), ...Q(0, bt), `${fill}cc`);
      box(...P(0, arm), ...Q(0, ds), `${fill}cc`);
      box(...P(L - arm, L), ...Q(0, D), `${fill}cc`);
      const n = Math.max(1, Math.min(4, Math.round((L - cw - arm) / (0.65 * u))));
      for (let k = 1; k < n; k += 1) {
        const p = arm + (k * (L - cw - arm)) / n, [l0, l1] = P(p, p), [m0, m1] = Q(bt, ds);
        line(l0, m0, l1, m1);
      }
      { const [l0, l1] = P(L - cw, L - cw), [m0, m1] = Q(bt, ds); line(l0, m0, l1, m1); }
    } else if (op.kind === "table") {
      const ins = Math.min(L, D) * 0.12;
      box(a0 + ins, a1 - ins, c0 + ins, c1 - ins, null, 1 * px);
    } else if (op.kind === "bed") {
      // Kopfteil, Kissen, umgeschlagene Decke
      const hb = Math.min(L * 0.1, 0.08 * u);
      const [h0, h1] = headStart ? [a0, a0 + hb] : [a1 - hb, a1];
      g.fillStyle = MAP_COL.block;
      g.fillRect(...rect(h0, h1, c0, c1));
      g.strokeRect(...rect(h0, h1, c0, c1));
      const pl = Math.min(L * 0.16, 0.35 * u), gap = 0.06 * u;
      const pa = headStart ? [h1 + gap, h1 + gap + pl] : [h0 - gap - pl, h0 - gap];
      const two = D > 1.2 * u;
      const w = two ? (D - 3 * gap) / 2 : D - 2 * gap;
      for (let k = 0; k < (two ? 2 : 1); k += 1) box(pa[0], pa[1], c0 + gap + k * (w + gap), c0 + gap + k * (w + gap) + w, "#ffffffcc", 1 * px);
      const fold = headStart ? a0 + L * 0.36 : a1 - L * 0.36;
      line(fold, c0, fold, c1, 1.2 * px);
    } else if (op.kind === "shower") {
      // Dusche (2.26.0): Wanne mit Kreuz zum Abfluss in der Mitte, Glaswand vorn und am Anfang
      const ca = (a0 + a1) / 2, cc = (c0 + c1) / 2;
      line(a0, c0, a1, c1, 0.9 * px);
      line(a0, c1, a1, c0, 0.9 * px);
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.arc(...(horiz ? [ca, cc] : [cc, ca]), Math.min(L, D) * 0.08, 0, 2 * Math.PI);
      g.fill();
      g.lineWidth = 1 * px;
      g.stroke();
      g.strokeStyle = MAP_COL.window;
      const fq = front ? c1 : c0, ha = headStart ? a0 : a1;
      line(a0, fq, a1, fq, 2.2 * px);
      line(ha, c0, ha, c1, 2.2 * px);
      g.strokeStyle = edge;
    } else if (op.kind === "chair") {
      // Stuhl (2.28.0): Sitz, hinten die Lehne
      const bk = Math.min(D * 0.2, 0.06 * u);
      box(a0, a1, ...(front ? [c0, c0 + bk] : [c1 - bk, c1]), MAP_COL.block, 1 * px);
    } else if (op.kind === "tv") {
      // Fernseher (2.37.0): das Lowboard, darauf der Bildschirm als dunkler Balken, der nach vorn schaut, und sein Fuss
      const w = Math.min(L * 0.9, 1.45 * u), t = Math.max(1.5 * px, Math.min(D * 0.14, 0.06 * u)), qm = front ? c0 + D * 0.45 : c1 - D * 0.45;
      g.fillStyle = "#2a3140";
      g.fillRect(...rect(a0 + (L - w) / 2, a0 + (L + w) / 2, qm - t / 2, qm + t / 2));
      box(a0 + L / 2 - Math.min(w * 0.18, 0.18 * u), a0 + L / 2 + Math.min(w * 0.18, 0.18 * u), qm - Math.min(D * 0.25, 0.1 * u), qm + Math.min(D * 0.25, 0.1 * u), null, 1 * px);
    } else if (op.kind === "tvset") {
      // TV-Gerät (2.39.0): der Bildschirm als dunkler Balken, der nach vorn schaut; auf einem Möbel mit Fuss in der Mitte, an der Wand hinten mit Halterung
      const w = L * 0.96, t = Math.max(1.5 * px, Math.min(D * 0.3, 0.045 * u));
      const stand = top && top.under >= 0, gap = Math.min(0.03 * u, D * 0.2);
      const qm = stand ? (front ? c0 + D * 0.45 : c1 - D * 0.45) : front ? c0 + gap + t / 2 : c1 - gap - t / 2;
      g.fillStyle = "#2a3140";
      g.fillRect(...rect(a0 + (L - w) / 2, a0 + (L + w) / 2, qm - t / 2, qm + t / 2));
      if (stand) box(a0 + L / 2 - Math.min(w * 0.18, 0.18 * u), a0 + L / 2 + Math.min(w * 0.18, 0.18 * u), qm - Math.min(D * 0.4, 0.11 * u), qm + Math.min(D * 0.4, 0.11 * u), null, 1 * px);
      else box(a0 + L / 2 - Math.min(0.15 * u, w / 4), a0 + L / 2 + Math.min(0.15 * u, w / 4), front ? c0 : c1 - gap, front ? c0 + gap : c1, "#8a9099", 1 * px);
    } else if (op.kind === "plant") {
      // Pflanze (2.37.0): runder Topf, darüber Blätter als Kreise in Grün
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, r = Math.min(x1 - x0, y1 - y0) / 2;
      g.fillStyle = "#b86848";
      g.beginPath();
      g.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = fill;
      for (let k = 0; k < 6; k += 1) {
        const a = (k * Math.PI) / 3;
        g.beginPath();
        g.arc(cx + Math.cos(a) * r * 0.42, cy + Math.sin(a) * r * 0.42, r * 0.42, 0, Math.PI * 2);
        g.fill();
      }
      g.lineWidth = 1 * px;
      g.beginPath();
      g.arc(cx, cy, r * 0.3, 0, Math.PI * 2);
      g.fillStyle = "#4a7a3e";
      g.fill();
      g.stroke();
    } else if (op.kind === "fridge") {
      // Kühlschrank (2.27.0): Front mit Tür, oben das Gefrierfach, Griff
      const fq = front ? c1 - D * 0.1 : c0 + D * 0.1;
      line(a0, fq, a1, fq, 1.4 * px);
      const sp = headStart ? a0 + L * 0.3 : a1 - L * 0.3;
      line(sp, c0, sp, fq, 1 * px);
      g.fillStyle = edge;
      const hq = front ? fq + D * 0.04 : fq - D * 0.04;
      g.fillRect(...rect(a0 + L * 0.4, a0 + L * 0.85, hq - 1.2 * px, hq + 1.2 * px));
    } else if (op.kind === "bathtub") {
      // Badewanne (2.26.0): Rand, darin die gerundete Wanne, Abfluss am Fussende
      const ins = Math.min(L, D) * 0.12;
      const r = rect(a0 + ins, a1 - ins, c0 + ins, c1 - ins);
      g.fillStyle = "#ffffff";
      g.beginPath();
      if (g.roundRect) g.roundRect(...r, Math.min(r[2], r[3]) * 0.35);
      else g.rect(...r);
      g.fill();
      g.lineWidth = 1.2 * px;
      g.stroke();
      const da = headStart ? a1 - ins * 2.2 : a0 + ins * 2.2, dc = (c0 + c1) / 2;
      g.beginPath();
      g.arc(...(horiz ? [da, dc] : [dc, da]), Math.min(L, D) * 0.05, 0, 2 * Math.PI);
      g.stroke();
    } else if (op.kind === "dining") {
      // Esstisch mit sechs Stühlen (2.25.0): der Umriss ist der ganze Platz; Tisch in der Mitte, Stühle mit Lehne aussen
      const { table, chairs } = this.p3.diningParts(a0, a1, c0, c1, (v) => v * u);
      for (const [p0, p1, q0, q1, outer] of chairs) {
        box(p0, p1, q0, q1, `${MAP_COL.fabric}aa`, 1 * px);
        const bk = Math.min((q1 - q0) * 0.25, 0.06 * u);
        box(p0, p1, outer < 0 ? q0 : q1 - bk, outer < 0 ? q0 + bk : q1, edge, 1 * px);
      }
      box(a0, a1, table[0], table[1], MAP_COL.block, 1.4 * px);
    } else if (op.kind === "sideboard") {
      // Front mit Türen, Griffe in der Mitte jeder Tür
      const fq = front ? c1 - D * 0.12 : c0 + D * 0.12;
      line(a0, fq, a1, fq);
      const n = Math.max(2, Math.min(5, Math.round(L / (0.6 * u))));
      for (let k = 1; k < n; k += 1) line(a0 + (k * L) / n, c0, a0 + (k * L) / n, c1);
      g.fillStyle = edge;
      for (let k = 0; k < n; k += 1) {
        const a = a0 + ((k + 0.5) * L) / n;
        g.fillRect(...rect(a - 1.2 * px, a + 1.2 * px, (c0 + c1) / 2 - 3 * px, (c0 + c1) / 2 + 3 * px));
      }
    } else if (op.kind === "desk") {
      // Platte, vorn gestrichelt der Platz für die Beine
      const fq = front ? c1 - D * 0.15 : c0 + D * 0.15;
      g.setLineDash([4 * px, 3 * px]);
      line(a0 + L * 0.06, fq, a1 - L * 0.06, fq);
      g.setLineDash([]);
    } else if (op.kind === "shelf") {
      // Gestell (2.38.0): die Leitern an den Enden und zwischen den Feldern als Querstriche, die Pfosten als Quadrate, die Tablare dazwischen
      const bays = Math.max(1, Math.round(L / (0.85 * u))), s = Math.min(0.045 * u, L / 8, D / 4);
      g.lineWidth = 1 * px;
      for (let k = 0; k <= bays; k += 1) {
        const p = k === 0 ? a0 : k === bays ? a1 - s : a0 + (k * L) / bays - s / 2;
        g.fillStyle = "#7a5a36";
        g.fillRect(...rect(p, p + s, c0, c0 + s));
        g.fillRect(...rect(p, p + s, c1 - s, c1));
        line(p + s / 2, c0 + s, p + s / 2, c1 - s);
      }
    } else if (op.kind === "island") {
      // Kücheninsel (2.38.0): Arbeitsplatte mit der Kante der Fronten und dem Überstand hinten
      const fq = front ? c1 - D * 0.06 : c0 + D * 0.06, oq = front ? c0 + Math.min(0.25 * u, D * 0.28) : c1 - Math.min(0.25 * u, D * 0.28);
      line(a0, fq, a1, fq);
      g.setLineDash([4 * px, 3 * px]);
      line(a0, oq, a1, oq);
      g.setLineDash([]);
    } else if (op.kind === "kitchen") {
      // Arbeitsplatte mit Spüle und vier Kochstellen
      const fq = front ? c1 - D * 0.08 : c0 + D * 0.08;
      line(a0, fq, a1, fq);
      const cy = (c0 + c1) / 2, r0 = Math.min(D * 0.3, L * 0.1);
      const sink = rect(a0 + L * 0.18, a0 + L * 0.18 + 2.2 * r0, cy - r0, cy + r0);
      g.fillStyle = "#ffffffcc";
      g.beginPath();
      if (g.roundRect) g.roundRect(...sink, 3 * px);
      else g.rect(...sink);
      g.fill();
      g.lineWidth = 1 * px;
      g.stroke();
      const hob = a0 + L * 0.72, rr = Math.min(D * 0.12, L * 0.04);
      for (const [da, dc] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const [x, y] = horiz ? [hob + da * rr * 1.3, cy + dc * rr * 1.3] : [cy + dc * rr * 1.3, hob + da * rr * 1.3];
        g.beginPath();
        g.arc(x, y, rr, 0, 2 * Math.PI);
        g.stroke();
      }
    } else if (op.kind === "toilet") {
      // Spülkasten hinten, ovale Schüssel davor
      const tk = Math.min(D * 0.3, 0.18 * u);
      const [t0, t1] = front ? [c0, c0 + tk] : [c1 - tk, c1];
      box(a0, a1, t0, t1, "#ffffff", 1.2 * px);
      const ba = (a0 + a1) / 2, bc = front ? (t1 + c1) / 2 : (c0 + t0) / 2, ra = L * 0.38, rc = (D - tk) * 0.46;
      g.beginPath();
      g.ellipse(...(horiz ? [ba, bc, ra, rc] : [bc, ba, rc, ra]), 0, 0, 2 * Math.PI);
      g.fillStyle = "#ffffff";
      g.fill();
      g.lineWidth = 1.2 * px;
      g.stroke();
    } else if (op.kind === "basin") {
      // Becken als Oval, hinten der Hahn
      const ba = (a0 + a1) / 2, bc = (c0 + c1) / 2 + (front ? D * 0.06 : -D * 0.06);
      g.beginPath();
      g.ellipse(...(horiz ? [ba, bc, L * 0.34, D * 0.3] : [bc, ba, D * 0.3, L * 0.34]), 0, 0, 2 * Math.PI);
      g.fillStyle = "#ffffff";
      g.fill();
      g.lineWidth = 1.2 * px;
      g.stroke();
      const tc = front ? c0 + D * 0.12 : c1 - D * 0.12;
      g.fillStyle = edge;
      g.beginPath();
      g.arc(...(horiz ? [ba, tc] : [tc, ba]), 2.2 * px, 0, 2 * Math.PI);
      g.fill();
    } else if (op.kind === "dresser") {
      // Front mit Schubladen und Griffen
      const fq = front ? c1 - D * 0.12 : c0 + D * 0.12;
      line(a0, fq, a1, fq);
      const n = Math.max(2, Math.min(4, Math.round(L / (0.45 * u))));
      for (let k = 1; k < n; k += 1) line(a0 + (k * L) / n, c0, a0 + (k * L) / n, c1);
      g.fillStyle = edge;
      for (let k = 0; k < n; k += 1) {
        const a = a0 + ((k + 0.5) * L) / n;
        g.fillRect(...rect(a - 2 * px, a + 2 * px, fq - 1.2 * px, fq + 1.2 * px));
      }
    } else {
      // Schrank: Front, Türen, gestrichelt die Kleiderstange
      const fq = front ? c1 - D * 0.1 : c0 + D * 0.1;
      line(a0, fq, a1, fq);
      const n = Math.max(1, Math.min(6, Math.round(L / (0.5 * u))));
      for (let k = 1; k < n; k += 1) line(a0 + (k * L) / n, c0, a0 + (k * L) / n, c1);
      g.setLineDash([5 * px, 4 * px]);
      line(a0 + L * 0.04, (c0 + c1) / 2, a1 - L * 0.04, (c0 + c1) / 2);
      g.setLineDash([]);
    }
  }

  // Sensor auf der Karte (2.22.0): runder Knopf mit dem Symbol seiner Art, gewählt dunkel gefüllt
  _markKnob(g, mk, px, on, dark) {
    const c = MARK_COL[mk.kind] || MARK_COL.door;
    // Am Handy kleiner: der Knopf deckte bei kleinem Zoom das Symbol der Tür daneben zu
    const r = (on ? 12 : this.narrow ? 8 : 11) * px;
    g.fillStyle = "rgba(0, 0, 0, .14)";
    g.beginPath();
    g.arc(mk.x, mk.y + px, r + 1.5 * px, 0, 2 * Math.PI);
    g.fill();
    g.fillStyle = on ? dark : "#fff";
    g.beginPath();
    g.arc(mk.x, mk.y, r, 0, 2 * Math.PI);
    g.fill();
    g.strokeStyle = c;
    g.lineWidth = 2.5 * px;
    g.stroke();
    const glyph = MARK_GLYPH[mk.kind] || MARK_GLYPH.door;
    if (typeof Path2D !== "function") return;
    const k = (r * 1.25) / 24;
    g.save();
    g.translate(mk.x - 12 * k, mk.y - 12 * k);
    g.scale(k, k);
    g.strokeStyle = on ? "#fff" : c;
    g.lineWidth = 2.2;
    g.lineJoin = "round";
    g.stroke(new Path2D(glyph));
    g.restore();
  }

  // Art einer von Hand gesetzten Öffnung ändern (2.22.0): wird sie zur Treppe, wächst sie quer auf STAIR.WIDTH_M zur Seite, zu der sie aufgeht (eine Treppe
  // steht im Raum, nie nur in der Wand); wird eine Treppe wieder zur Öffnung in der Wand, schrumpft sie auf die Dicke der Wand um ihre Mitte
  _opKind(ops, op, kind, M) {
    const k = op.manual;
    const q = (ops || [])[k];
    if (!q) return ops;
    const H = this.floor()?.h || 750;
    let [x0, y0, x1, y1] = q;
    const horiz = x1 - x0 >= y1 - y0;
    const [c0, c1] = horiz ? [y0, y1] : [x0, x1];
    const len = horiz ? x1 - x0 : y1 - y0;
    let lo = c0, hi = c1;
    if (this.p3.isStair(kind) && !this.p3.isStair(op.kind)) {
      const want = Math.min(len, Math.round(this.p3.STAIR.WIDTH_M / M.mpu));
      const side = (horiz ? this.p3.hingeOf(op).ny : this.p3.hingeOf(op).nx) || 1;
      const max = horiz ? H : 1000;
      if (side > 0) { hi = Math.min(max, lo + Math.max(want, c1 - c0)); lo = Math.max(0, hi - Math.max(want, c1 - c0)); }
      else { lo = Math.max(0, hi - Math.max(want, c1 - c0)); hi = Math.min(max, lo + Math.max(want, c1 - c0)); }
    } else if (!this.p3.isStair(kind) && this.p3.isStair(op.kind)) {
      const t = Math.max(this.p3.OP_MIN, Math.min(c1 - c0, Math.round(M.thick || 8))), m = (c0 + c1) / 2;
      lo = Math.round(m - t / 2);
      hi = lo + t;
    }
    [x0, y0, x1, y1] = horiz ? [x0, lo, x1, hi] : [lo, y0, hi, y1];
    return ops.map((r, i) => (i === k ? [x0, y0, x1, y1, kind] : r));
  }

  // Öffnung quer in die Mitte einer nahen Wand gleicher Richtung legen (2.27.0); ohne Wand in der Nähe bleibt sie, wo sie ist
  _snapIntoWall(M, b, horiz) {
    const H = this.floor()?.h || 750;
    const tol = OP_SNAP_PX / (this._xf()?.s || 1);
    const ca = horiz ? (b[0] + b[2]) / 2 : (b[1] + b[3]) / 2, cc = horiz ? (b[1] + b[3]) / 2 : (b[0] + b[2]) / 2;
    let best = null;
    for (const p of M.pieces) {
      // Die Richtung eines Stücks ist die seines Zugs (Erkennung 2, 2.36.0: ein kurzer Stumpf neben einer Öffnung ist höher als lang), sonst die seiner Form
      if (p.hidden || p.block || (p.horiz ?? p.x1 - p.x0 >= p.y1 - p.y0) !== horiz) continue;
      const [p0, p1] = horiz ? [p.x0, p.x1] : [p.y0, p.y1], [q0, q1] = horiz ? [p.y0, p.y1] : [p.x0, p.x1];
      if (ca < p0 - tol || ca > p1 + tol) continue;
      const d = Math.abs((q0 + q1) / 2 - cc);
      if (d <= tol + (q1 - q0) / 2 && (!best || d < best.d)) best = { d, mid: (q0 + q1) / 2 };
    }
    if (!best) return b;
    const shift = best.mid - cc;
    const nb = horiz ? [b[0], b[1] + shift, b[2], b[3] + shift] : [b[0] + shift, b[1], b[2] + shift, b[3]];
    return nb[0] < 0 || nb[1] < 0 || nb[2] > 1000 || nb[3] > H ? b : nb;
  }

  // Lässt sich die Öffnung ziehen, ohne eine Liste über die Grenze des Servers zu bringen? Eine erkannte braucht je einen Eintrag in `ops` und `kinds`
  _opFits(op) {
    const n = (k) => (this.draft[k] || []).length;
    return Number.isInteger(op.manual) || (n("ops") < LIMIT && n("kinds") < LIMIT);
  }

  // Grösse beim Ziehen: dunkle Pille mit weisser Schrift
  _pill(g, text, x, y, px, dark) {
    g.font = `700 ${13 * px}px system-ui, sans-serif`;
    const tw = g.measureText(text).width;
    g.fillStyle = dark;
    g.beginPath();
    if (g.roundRect) g.roundRect(x - tw / 2 - 9 * px, y - 12 * px, tw + 18 * px, 24 * px, 12 * px);
    else g.rect(x - tw / 2 - 9 * px, y - 12 * px, tw + 18 * px, 24 * px);
    g.fill();
    g.fillStyle = "#fff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, x, y);
  }

  // Griffe einer Öffnung (2.22.0): rund an den Enden (Breite), eckig an den Längsseiten (Tiefe), knapp ausserhalb
  _opGrips(op) {
    const off = this._gripOff();
    const mx = (op.x0 + op.x1) / 2, my = (op.y0 + op.y1) / 2;
    return op.horiz
      ? [{ type: "end", end: 0, x: op.x0 - off, y: my }, { type: "end", end: 1, x: op.x1 + off, y: my }, { type: "side", side: 0, x: mx, y: op.y0 - off }, { type: "side", side: 1, x: mx, y: op.y1 + off }]
      : [{ type: "end", end: 0, x: mx, y: op.y0 - off }, { type: "end", end: 1, x: mx, y: op.y1 + off }, { type: "side", side: 0, x: op.x0 - off, y: my }, { type: "side", side: 1, x: op.x1 + off, y: my }];
  }

  // Wie tief eine Öffnung in der Wand werden darf (2.22.0): quer höchstens so weit wie die Wandstücke gleicher Richtung, die an ihre Enden stossen;
  // ohne solche Stücke die erkannte Wanddicke um ihre Mitte. Eine Treppe steht im Raum: nur der Plan begrenzt sie
  _opRange(M, op) {
    const H = this.floor()?.h || 750;
    if (this.p3.isFree(op.kind)) return op.horiz ? [0, H] : [0, 1000];
    const [a0, a1] = op.horiz ? [op.x0, op.x1] : [op.y0, op.y1];
    const [c0, c1] = op.horiz ? [op.y0, op.y1] : [op.x0, op.x1];
    let lo = c0, hi = c1;
    for (const p of M.pieces) {
      if (p.hidden || (p.horiz ?? p.x1 - p.x0 >= p.y1 - p.y0) !== Boolean(op.horiz)) continue;
      const [p0, p1] = op.horiz ? [p.x0, p.x1] : [p.y0, p.y1];
      const [q0, q1] = op.horiz ? [p.y0, p.y1] : [p.x0, p.x1];
      if (p1 >= a0 - 4 && p0 <= a1 + 4 && q1 > c0 - 2 && q0 < c1 + 2) { lo = Math.min(lo, q0); hi = Math.max(hi, q1); }
    }
    if (lo === c0 && hi === c1) {
      const t = Math.max(M.thick || 8, c1 - c0), m = (c0 + c1) / 2;
      lo = Math.min(c0, m - t / 2);
      hi = Math.max(c1, m + t / 2);
    }
    return [lo, hi];
  }

  // Neues Rechteck beim Ziehen einer Öffnung: Mitte verschiebt (in der Wand nur entlang, eine Treppe frei), ein Ende ändert die Breite, eine Seite die
  // Tiefe; nie kleiner als OP_MIN, nie quer länger als lang, nie aus dem Plan
  _opBox(o, pt) {
    const op = o.M0.openings[o.i];
    if (!op) return null;
    const H = this.floor()?.h || 750;
    const horiz = Boolean(op.horiz);
    let [x0, y0, x1, y1] = o.b0;
    const dx = pt[0] - o.pt0[0], dy = pt[1] - o.pt0[1];
    const da = horiz ? dx : dy, dc = horiz ? dy : dx;
    const MIN = this.p3.OP_MIN;
    if (o.grip.type === "move") {
      // Seit 2.27.0 (Wunsch des Nutzers 2026-12-17: "Türen frei platzieren") verschiebt sich jede Öffnung in beide Richtungen; nahe einer Wand gleicher
      // Richtung rastet sie quer in deren Mitte ein (`OP_SNAP_PX`), so kommt eine Tür sauber auf eine andere Wand
      const mx = clamp(dx, -x0, 1000 - x1);
      const my = clamp(dy, -y0, H - y1);
      let b = [x0 + mx, y0 + my, x1 + mx, y1 + my];
      if (!this.p3.isFree(op.kind)) b = this._snapIntoWall(o.M0, b, horiz);
      return b.map(Math.round);
    }
    let [a0, a1] = horiz ? [x0, x1] : [y0, y1];
    let [c0, c1] = horiz ? [y0, y1] : [x0, x1];
    const limit = horiz ? 1000 : H;
    // Seit 2.28.0 hängt die Richtung nie an der Form (Bit 4 beim Umdrehen, plan3d.reshapeOp): ein Möbel lässt sich wieder ganz frei ziehen, ohne sich zu
    // drehen (2.27.0 war es höchstens so tief wie lang, ein senkrecht stehendes kippte trotzdem, sobald es quadratisch wurde). Eine Öffnung in der Wand
    // und eine Treppe bleiben länger als tief
    const furn = this.p3.isFurniture(op.kind);
    if (o.grip.type === "end") {
      if (o.grip.end === 0) a0 = clamp(a0 + da, 0, a1 - (furn ? MIN : Math.max(MIN, c1 - c0)));
      else a1 = clamp(a1 + da, a0 + (furn ? MIN : Math.max(MIN, c1 - c0)), limit);
    } else {
      const [lo, hi] = o.range;
      if (o.grip.side === 0) c0 = clamp(c0 + dc, furn ? lo : Math.max(lo, c1 - (a1 - a0)), c1 - MIN);
      else c1 = clamp(c1 + dc, c0 + MIN, furn ? hi : Math.min(hi, c0 + (a1 - a0)));
    }
    return (horiz ? [a0, c0, a1, c1] : [c0, a0, c1, a1]).map(Math.round);
  }

  _css(name, fallback) {
    return this.host.plan._css(name, fallback);
  }

  // ----- Gesten auf der Karte -----

  _down(e) {
    // Maus: links wirkt das Werkzeug, mittlere und rechte Taste verschieben die Karte (Ziehen mit links markiert einen Bereich)
    if (e.pointerType === "mouse" && ![0, 1, 2].includes(e.button)) return;
    if (e.pointerType === "mouse" && e.button === 1) e.preventDefault();
    this._pts = this._pts || new Map();
    // Ein erster Finger beginnt immer eine neue Geste: kam das Loslassen eines früheren nie an, gälte der Tipp sonst als zweiter Finger (Zoom)
    if (e.isPrimary) {
      this._pts.clear();
      this._pinch = null;
    }
    this._pts.set(e.pointerId, [e.clientX, e.clientY]);
    try { this.cv.setPointerCapture(e.pointerId); } catch { /* ohne Festhalten über das Fenster */ }
    if (this._pts.size === 2) {
      // Zwei Finger: zoomen und verschieben, nie zeichnen oder entfernen
      const [a, b] = [...this._pts.values()];
      this._pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: this.view.z, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], cx: this.view.cx, cy: this.view.cy };
      this._g = null;
      this.box = null;
      this.placeLive = null;
      this.live = null;
      if (this.cropLive) { this.cropLive = null; this._drawMap(); }
      if (this.drawing && !this.drawing.fixed) this.drawing = null;
      return;
    }
    const pt = this._toPlan(e);
    const pan = e.pointerType === "mouse" && e.button !== 0;
    this.boxMark = false;
    if (e.pointerType !== "touch") this.cv.focus({ preventScroll: true });
    this._g = { id: e.pointerId, x: e.clientX, y: e.clientY, pt, moved: false, cx: this.view.cx, cy: this.view.cy, shift: e.shiftKey, pan, btn: e.button };
    if (pan) return;
    // Zuschneiden: an einem Griff ziehen, im Rahmen verschieben, ausserhalb einen neuen aufziehen
    if (this.tool === "crop") {
      this._g.crop = { h: this._cropHit(pt, e.pointerType === "mouse"), box0: [...this._cropBox()], pt0: pt };
      this._g.moved = true;
      return;
    }
    // Öffnung einsetzen oder Massstab messen (2.9.0): eine Strecke ziehen
    if (this.placing) {
      this._g.place = { type: this.placing, p0: pt };
      this._g.moved = true;
      this.placeLive = { type: this.placing, p0: pt, p1: pt };
      return;
    }
    // Ende einer gewählten gezeichneten Wand ziehen (2.9.0)
    // Seit 2.12.0 (Meldung des Nutzers 2026-12-12: "kann Wände weder länger ziehen noch verschieben") bei jeder gezeichneten Wand, auch ohne sie vorher zu
    // wählen: am Ende ziehen verlängert oder dreht sie, in der Mitte ziehen verschiebt sie. Ein Tipp ohne Ziehen wählt wie bisher
    if (this.tool === "select" && !this.linking) {
      const walls = this.draft.walls || [];
      const tol = (e.pointerType === "mouse" ? CROP_HIT_PX * 0.6 : CROP_HIT_PX) / this._xf().s;
      // Öffnung ziehen (2.22.0, Wünsche des Nutzers 2026-12-17): an einem Griff der gewählten Öffnung die Breite oder Tiefe
      const M0 = this.model();
      const so = this.sel?.type === "opening" ? M0?.openings[this.sel.i] : null;
      if (so && this.p3.OP_KINDS.includes(so.kind) && this._opFits(so)) {
        // Nur ausserhalb der Öffnung (wie bei gezeichneten Wänden): wer in ihr ansetzt, verschiebt sie; am Handy ist die Trefferfläche eines Griffs sonst
        // grösser als eine kleine Öffnung
        const inside = pt[0] > so.x0 && pt[0] < so.x1 && pt[1] > so.y0 && pt[1] < so.y1;
        const grip = inside ? null : this._opGrips(so).map((q) => ({ ...q, d: Math.hypot(pt[0] - q.x, pt[1] - q.y) })).filter((q) => q.d <= tol).sort((a, b) => a.d - b.d)[0];
        if (grip) {
          this._g.op = { i: this.sel.i, grip, b0: [so.x0, so.y0, so.x1, so.y1], pt0: pt, M0, range: this._opRange(M0, so) };
          this._g.moved = true;
          return;
        }
      }
      // Seitengriff der gewählten Wand (2.17.0): vor den Enden, er steht nur an der gewählten Wand
      const sw = this.sel?.type === "drawn" ? walls[this.sel.i] : null;
      if (sw) {
        // Nur ausserhalb der Wand: wer auf der Wand selbst ansetzt, verschiebt sie
        const mx = (sw[0] + sw[2]) / 2, my = (sw[1] + sw[3]) / 2;
        const grip = this._sideGrips(sw).map((h) => ({ ...h, d: Math.hypot(pt[0] - h.x, pt[1] - h.y), out: (pt[0] - mx) * h.nx + (pt[1] - my) * h.ny - sw[4] / 2 }))
          .filter((h) => h.d <= tol && h.out >= 0).sort((a, b) => a.d - b.d)[0];
        if (grip) {
          this._g.wthick = { i: this.sel.i, side: grip.side, w0: [...sw], pt0: pt };
          this._g.moved = true;
          return;
        }
      }
      let best = null;
      walls.forEach((w, i) => {
        for (const end of [0, 1]) {
          const d = Math.hypot(pt[0] - w[end ? 2 : 0], pt[1] - w[end ? 3 : 1]);
          // Die schon gewählte Wand hat Vorrang, sonst das nächste Ende
          const rank = d - (this.sel?.type === "drawn" && this.sel.i === i ? tol : 0);
          if (d <= tol && (!best || rank < best.rank)) best = { i, end, rank };
        }
      });
      if (best) {
        this.sel = { type: "drawn", i: best.i };
        this._g.wend = { i: best.i, end: best.end };
        this._g.moved = true;
        return;
      }
      const body = walls.findIndex((w) => {
        const vx = w[2] - w[0], vy = w[3] - w[1], l2 = vx * vx + vy * vy || 1;
        const k = Math.max(0, Math.min(1, ((pt[0] - w[0]) * vx + (pt[1] - w[1]) * vy) / l2));
        return Math.hypot(pt[0] - (w[0] + k * vx), pt[1] - (w[1] + k * vy)) <= Math.max(w[4] / 2, tol * 0.5);
      });
      if (body >= 0) {
        this._g.wmove = { i: body, w0: [...walls[body]], pt0: pt };
        return;
      }
      // In einer Öffnung ansetzen und ziehen verschiebt sie; ein Tipp wählt sie wie bisher. Die kleinste Öffnung unter dem Finger gewinnt
      const pad = tol * 0.3;
      let oi = -1, area = Infinity;
      (M0?.openings || []).forEach((op, i) => {
        if (!this.p3.OP_KINDS.includes(op.kind) || pt[0] < op.x0 - pad || pt[0] > op.x1 + pad || pt[1] < op.y0 - pad || pt[1] > op.y1 + pad) return;
        const a = (op.x1 - op.x0) * (op.y1 - op.y0);
        if (a < area) { oi = i; area = a; }
      });
      if (oi >= 0 && this._opFits(M0.openings[oi])) {
        const op = M0.openings[oi];
        this._g.op = { i: oi, grip: { type: "move" }, b0: [op.x0, op.y0, op.x1, op.y1], pt0: pt, M0, range: this._opRange(M0, op) };
        return;
      }
    }
    // Gedrückt halten: danach markiert Ziehen einen Bereich, auch beim Zeichnen und Entfernen
    const g = this._g;
    g.timer = setTimeout(() => {
      if (this._g !== g || g.moved) return;
      g.hold = true;
      this.drawing = null;
      try { navigator.vibrate?.(12); } catch { /* ohne Rückmeldung */ }
      this._drawMap();
    }, HOLD_MS);
    if (this.tool === "draw" && !this.drawing?.p0) {
      const sn = this._snap(pt);
      this.drawing = { p0: sn.pt, s0: sn.hit, p1: null };
    }
  }

  _move(e) {
    if (this._pts?.has(e.pointerId)) this._pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (this._pinch && this._pts?.size >= 2) {
      const [a, b] = [...this._pts.values()];
      const p = this._pinch;
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
      this.view.z = clamp(p.z * (d / p.d), ZOOM[0], ZOOM[1]);
      const { s } = this._xf();
      this.view.cx = p.cx - ((a[0] + b[0]) / 2 - p.mid[0]) / s;
      this.view.cy = p.cy - ((a[1] + b[1]) / 2 - p.mid[1]) / s;
      this._paintZoom();
      this._drawMap();
      return;
    }
    const g = this._g;
    const pt = this._toPlan(e);
    if (g?.crop && g.id === e.pointerId) {
      this._cropDrag(g, pt);
      return;
    }
    if (g?.place && g.id === e.pointerId) {
      this.placeLive = { type: g.place.type, p0: g.place.p0, p1: pt };
      this._drawMap();
      return;
    }
    if (g?.wmove && g.id === e.pointerId) {
      if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) <= TAP_PX) return;
      g.moved = true;
      const H = this.floor()?.h || 750;
      const w = g.wmove.w0;
      // Die ganze Wand wandert mit, bleibt aber im Plan (Länge und Richtung ändern nie)
      const dx = clamp(Math.round(pt[0] - g.wmove.pt0[0]), -Math.min(w[0], w[2]), 1000 - Math.max(w[0], w[2]));
      const dy = clamp(Math.round(pt[1] - g.wmove.pt0[1]), -Math.min(w[1], w[3]), H - Math.max(w[1], w[3]));
      const nw = [w[0] + dx, w[1] + dy, w[2] + dx, w[3] + dy, ...w.slice(4)];
      this.sel = { type: "drawn", i: g.wmove.i };
      this.live = { ...this.draft, walls: (this.draft.walls || []).map((q, i) => (i === g.wmove.i ? nw : q)) };
      this._drawMap();
      this._drawPrev(true);
      return;
    }
    if (g?.op && g.id === e.pointerId) {
      if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) <= TAP_PX) return;
      g.moved = true;
      const box = this._opBox(g.op, pt);
      const res = box && this._reshape(g.op.M0, g.op.i, box);
      if (!res) return;
      g.op.box = box;
      g.op.res = res;
      this.live = { ...this.draft, kinds: res.kinds, ops: res.ops, flips: res.flips, links: res.links };
      this._drawMap();
      this._drawPrev(true);
      return;
    }
    if (g?.wthick && g.id === e.pointerId) {
      const nw = this._thickWall(g.wthick.w0, g.wthick.side, pt, g.wthick.pt0);
      if (!nw) return;
      this.live = { ...this.draft, walls: (this.draft.walls || []).map((q, i) => (i === g.wthick.i ? nw : q)) };
      this._drawMap();
      this._drawPrev(true);
      // Die Dicke in der Karte der Wand läuft mit (sonst erst nach dem Loslassen)
      const tv = this.dlg?.querySelector('[data-p3-part="tval"]');
      const M = this.model();
      if (tv && M?.mpu) tv.textContent = this._t("p3PieceInfo", { m: this._m(nw[4] * M.mpu) });
      return;
    }
    if (g?.wend && g.id === e.pointerId) {
      const walls = this.draft.walls || [];
      const w = walls[g.wend.i];
      if (!w) return;
      const other = g.wend.end ? [w[0], w[1]] : [w[2], w[3]];
      const sn = this._snap(pt, other, e.shiftKey, g.wend.i);
      if (sn.pt[0] === other[0] && sn.pt[1] === other[1]) return; // nie eine Wand ohne Länge
      const nw = g.wend.end ? [w[0], w[1], ...sn.pt, ...w.slice(4)] : [...sn.pt, w[2], w[3], ...w.slice(4)];
      this.live = { ...this.draft, walls: walls.map((q, i) => (i === g.wend.i ? nw : q)) };
      this._drawMap();
      this._drawPrev(true);
      return;
    }
    if (g && !g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) > TAP_PX) clearTimeout(g.timer);
    if (this.tool === "draw" && this.drawing?.p0 && !g?.pan && !g?.hold && (!g || g.id === e.pointerId || e.pointerType === "mouse")) {
      const sn = this._snap(pt, this.drawing.p0, e.shiftKey);
      this.drawing.p1 = sn.pt;
      this.drawing.s1 = sn.hit;
      if (g && Math.hypot(e.clientX - g.x, e.clientY - g.y) > TAP_PX) g.moved = true;
      this._drawMap();
      return;
    }
    if (!g || g.id !== e.pointerId) return;
    if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) > TAP_PX) g.moved = true;
    if (!g.moved) return;
    if (!g.pan && (g.hold || this.tool === "erase" || this.tool === "select")) {
      // Ziehen markiert einen Bereich (Auswählen oder nach Gedrückthalten: zum Bearbeiten; Entfernen: alles darin weg)
      this.box = [g.pt[0], g.pt[1], pt[0], pt[1]];
      this.boxMark = Boolean(g.hold || this.tool !== "erase");
    } else {
      // Mittlere oder rechte Maustaste verschiebt die Karte (am Handy zwei Finger)
      const { s } = this._xf();
      this.view.cx = g.cx - (e.clientX - g.x) / s;
      this.view.cy = g.cy - (e.clientY - g.y) / s;
    }
    this._drawMap();
  }

  _up(e, cancel = false) {
    this._pts?.delete(e.pointerId);
    if (this._pinch) {
      if (!this._pts?.size) this._pinch = null;
      return;
    }
    const g = this._g;
    if (!g || g.id !== e.pointerId) return;
    clearTimeout(g.timer);
    this._g = null;
    if (g.crop) return this._cropEnd(cancel);
    if (g.place) return this._placeEnd(cancel);
    if (g.wmove && !g.moved && !cancel) return this._tap(this._toPlan(e));
    if (g.op) {
      const res = g.op.res;
      this.live = null;
      if (!g.moved && !cancel) return this._tap(this._toPlan(e));
      if (cancel || !res) return this.render();
      // Ein Schritt für "Rückgängig"; danach bleibt die Öffnung an ihrem neuen Ort gewählt
      this._edit((m) => { m.kinds = res.kinds; m.ops = res.ops; m.flips = res.flips; m.links = res.links; }, false);
      const M = this.model();
      const i = M ? M.openings.findIndex((op) => op.manual === res.k) : -1;
      this.sel = i >= 0 ? { type: "opening", i } : null;
      return this.render();
    }
    if (g.wend || g.wmove || g.wthick) {
      const live = this.live;
      this.live = null;
      if (cancel || !live) return this.render();
      if (!this._edit((m) => { m.walls = live.walls; })) this.render();
      return;
    }
    if (cancel) {
      this.box = null;
      if (this.drawing && !this.drawing.p1) this.drawing = null;
      this._drawMap();
      return;
    }
    if (g.pan) {
      // Rechte Maustaste ohne Ziehen (2.38.0, nur am Computer): das Menü mit Duplizieren und Löschen; mit Ziehen verschiebt sie die Karte wie bisher
      if (!g.moved && g.btn === 2 && e.pointerType === "mouse" && !this.narrow) this._ctxAt(e);
      return;
    }
    const pt = this._toPlan(e);
    if (g.hold) {
      const b = this.box;
      this.box = null;
      return b && g.moved ? this._markBox(b) : this._drawMap();
    }
    if (this.tool === "draw") return this._drawEnd(pt, g.moved, e.shiftKey);
    if (this.tool === "erase") {
      if (g.moved && this.box) {
        const b = this.box;
        this.box = null;
        return this._eraseBox(b);
      }
      return this._eraseAt(pt);
    }
    if (g.moved && this.box) {
      const b = this.box;
      this.box = null;
      return this._markBox(b);
    }
    if (!g.moved) this._tap(pt);
  }

  // Bereich markieren (2.4.0): alles im Rechteck ist gewählt; ein einzelnes Stück, ein ganzer Zug oder eine gezeichnete Wand wird wie mit einem Tipp gewählt
  _markBox(b) {
    const M = this.model();
    if (!M) return this._drawMap();
    const got = this.p3.pickBox(M, ...b);
    const groups = this.p3.groupsOf(M, got.pieces);
    const np = got.pieces.length, nw = got.walls.length, no = got.openings.length;
    if (!np && !nw && !no) this.sel = null;
    else if (groups.length === 1 && !nw && !no) this.sel = { type: "piece", i: groups[0][0], whole: groups[0][1] };
    else if (!np && nw === 1 && !no) this.sel = { type: "drawn", i: got.walls[0] };
    else if (!np && !nw && no === 1) this.sel = { type: "opening", i: got.openings[0] };
    else this.sel = { type: "multi", pieces: got.pieces, walls: got.walls, openings: got.openings, box: this.p3.areaBox(b, this.floor()?.h || 750) };
    this.linking = null;
    this.render();
  }

  // ----- Öffnung einsetzen und Massstab messen (2.9.0, Wunsch des Nutzers 2026-12-12) -----

  // Rechteck einer Öffnung aus einer gezogenen Strecke: entlang der Wand so lang wie gezogen, quer so dick wie die Wand am Anfang der Strecke.
  // null, wenn dort keine Wand liegt oder die Strecke zu kurz ist
  _opRect(p0, p1) {
    const M = this.model();
    const f = this.floor();
    if (!M || !f) return null;
    const { s } = this._xf();
    const hit = this.p3.pickAt({ ...M, openings: [] }, p0[0], p0[1], HIT_PX / s);
    if (!hit) return null;
    const horiz = Math.abs(p1[0] - p0[0]) >= Math.abs(p1[1] - p0[1]);
    const th = Math.max(this.p3.OP_MIN, M.thick || 8);
    let lo, hi;
    if (hit.type === "piece") {
      const P = M.pieces[hit.index];
      const [a, b] = horiz ? [P.y0, P.y1] : [P.x0, P.x1];
      [lo, hi] = b - a <= Math.max(3 * th, 30) ? [a, b] : [(horiz ? p0[1] : p0[0]) - th / 2, (horiz ? p0[1] : p0[0]) + th / 2];
    } else {
      const w = M.drawn[hit.index];
      if (w.x0 !== w.x1 && w.y0 !== w.y1) return null; // schräge Wand: dort lässt sich keine Öffnung schneiden
      const c = horiz ? w.y0 : w.x0;
      [lo, hi] = [c - w.t / 2, c + w.t / 2];
    }
    if (hi - lo < this.p3.OP_MIN) { const m = (lo + hi) / 2; lo = m - this.p3.OP_MIN / 2; hi = m + this.p3.OP_MIN / 2; }
    const [a0, a1] = horiz ? [Math.min(p0[0], p1[0]), Math.max(p0[0], p1[0])] : [Math.min(p0[1], p1[1]), Math.max(p0[1], p1[1])];
    if (a1 - a0 < OP_LEN_MIN) return null;
    const r = horiz ? [a0, lo, a1, hi] : [lo, a0, hi, a1];
    const c = (v, max) => clamp(Math.round(v), 0, max);
    return [c(r[0], 1000), c(r[1], f.h), c(r[2], 1000), c(r[3], f.h)];
  }

  // Kategorie der Möbel (2.30.0): die gewählte gilt für das Einsetzen ("place") oder das gewählte Möbel ("sel:i"); sonst die Kategorie der Art
  _furnCat(ctx, kind) {
    if (this.fcat?.ctx === ctx && this.p3.FURN_CATS[this.fcat.v]) return this.fcat.v;
    return this.p3.isFurniture(kind) ? this.p3.furnCat(kind) : "living";
  }

  _catBar(cat) {
    const t = (k) => this._t(k);
    return `<div class="ag-seg small ${this.narrow ? "ag-pl-stack" : ""} ag-p3-cats" role="tablist" data-seg="p3fcat">${Object.keys(this.p3.FURN_CATS).map((c) => `<button role="tab" data-p3="fcat" data-v="${c}" class="${cat === c ? "on" : ""}" aria-selected="${cat === c}">${ic(CAT_ICON[c], 18)}<span>${t(`p3Cat_${c}`)}</span></button>`).join("")}</div>`;
  }

  // Was "Einsetzen" setzt: "wall" (Öffnung in der Wand), "stair" oder ein Möbel
  _placeKind() {
    return this.placeKind === "stair" || this.p3.isFurniture(this.placeKind) ? this.placeKind : "wall";
  }

  // Möbel setzen (2.23.0): ein Tipp stellt es in seiner Standardgrösse (FURN_SIZE) um den Punkt, ein gezogenes Rechteck gibt die Grösse vor; immer im
  // Plan, nie kleiner als OP_MIN
  _furnRect(kind, p0, p1) {
    const M = this.model();
    const f = this.floor();
    if (!M || !f) return null;
    const { s } = this._xf();
    const H = f.h;
    let r;
    if (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) * s < 12) {
      const [wm, dm] = this.p3.FURN_SIZE[kind];
      const w = Math.min(1000, wm / M.mpu), d = Math.min(H, dm / M.mpu);
      const x0 = clamp(p0[0] - w / 2, 0, 1000 - w), y0 = clamp(p0[1] - d / 2, 0, H - d);
      r = [x0, y0, x0 + w, y0 + d];
    } else r = [Math.min(p0[0], p1[0]), Math.min(p0[1], p1[1]), Math.max(p0[0], p1[0]), Math.max(p0[1], p1[1])];
    r = [clamp(Math.round(r[0]), 0, 1000), clamp(Math.round(r[1]), 0, H), clamp(Math.round(r[2]), 0, 1000), clamp(Math.round(r[3]), 0, H)];
    return r[2] - r[0] >= this.p3.OP_MIN && r[3] - r[1] >= this.p3.OP_MIN ? r : null;
  }

  // Treppe aufziehen (2.22.0): die gezogene Strecke ist die Laufrichtung vom Anfang zum Ende, quer STAIR.WIDTH_M breit um die Strecke; überall im
  // Plan, auch ohne Wand. Null, wenn sie zu kurz ist
  _stairRect(p0, p1) {
    const M = this.model();
    const f = this.floor();
    if (!M || !f) return null;
    const horiz = Math.abs(p1[0] - p0[0]) >= Math.abs(p1[1] - p0[1]);
    const [a0, a1] = horiz ? [Math.min(p0[0], p1[0]), Math.max(p0[0], p1[0])] : [Math.min(p0[1], p1[1]), Math.max(p0[1], p1[1])];
    const w = Math.max(this.p3.OP_MIN, Math.min(a1 - a0, Math.round(this.p3.STAIR.WIDTH_M / M.mpu)));
    if (a1 - a0 < Math.max(OP_LEN_MIN, w)) return null;
    const c = horiz ? p0[1] : p0[0];
    const r = horiz ? [a0, c - w / 2, a1, c + w / 2] : [c - w / 2, a0, c + w / 2, a1];
    const cl = (v, max) => clamp(Math.round(v), 0, max);
    return [cl(r[0], 1000), cl(r[1], f.h), cl(r[2], 1000), cl(r[3], f.h)];
  }

  _placeEnd(cancel) {
    const live = this.placeLive;
    this.placeLive = null;
    if (cancel || !live) return this._drawMap();
    if (live.type === "scale") {
      const p0 = live.p0.map(Math.round), p1 = live.p1.map(Math.round);
      const f = this.floor();
      const inside = (q) => q[0] >= 0 && q[0] <= 1000 && q[1] >= 0 && q[1] <= (f?.h || 750);
      if (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < this.p3.SCALE_MIN || !inside(p0) || !inside(p1)) {
        this.host._toast(this._t("p3ScaleShort"));
        return this._drawMap();
      }
      this.placing = null;
      this.sel = null;
      this.scaleDraft = { p0, p1 };
      return this.render();
    }
    const pk = this._placeKind();
    const stair = pk === "stair", furn = this.p3.isFurniture(pk);
    const r = furn ? this._furnRect(pk, live.p0, live.p1) : stair ? this._stairRect(live.p0, live.p1) : this._opRect(live.p0, live.p1);
    if (!r || r[2] - r[0] < this.p3.OP_MIN || r[3] - r[1] < this.p3.OP_MIN) {
      this.host._toast(this._t(furn ? "p3FurnSmall" : stair ? "p3StairShort" : "p3OpNoWall"));
      return this._drawMap();
    }
    if ((this.draft.ops || []).length >= LIMIT) {
      this.host._toast(this._t("p3Limit", { n: LIMIT }));
      return this._drawMap();
    }
    this.placing = null;
    // Eine Treppe beginnt dort, wo man angesetzt hat: gegen die Richtung gezogen, liegt ihr Anfang am anderen Ende (Umdrehen, Bit 1)
    const back = stair && (Math.abs(live.p1[0] - live.p0[0]) >= Math.abs(live.p1[1] - live.p0[1]) ? live.p1[0] < live.p0[0] : live.p1[1] < live.p0[1]);
    this._edit((m) => {
      m.ops = this.p3.addOp(m.ops, ...r, furn ? pk : stair ? "stairup" : "door");
      if (back) m.flips = this.p3.setFlip(m.flips, { x0: r[0], y0: r[1], x1: r[2], y1: r[3] }, 1);
    }, false);
    const M = this.model();
    const i = M ? M.openings.findIndex((op) => op.manual === (this.draft.ops || []).length - 1) : -1;
    this.sel = i >= 0 ? { type: "opening", i } : null;
    this.render();
  }

  // Massstab-Strecke und die Strecke, die gerade gezogen wird
  _drawPlace(g, px) {
    const M = this.model();
    const line = (p0, p1, label) => {
      g.strokeStyle = "#e65100";
      g.lineWidth = 2.5 * px;
      g.setLineDash([]);
      g.beginPath();
      g.moveTo(...p0);
      g.lineTo(...p1);
      g.stroke();
      for (const q of [p0, p1]) {
        g.beginPath();
        g.arc(q[0], q[1], 5 * px, 0, 2 * Math.PI);
        g.fillStyle = "#fff";
        g.fill();
        g.stroke();
      }
      if (label) {
        g.font = `${12 * px}px sans-serif`;
        g.fillStyle = "#e65100";
        g.textAlign = "center";
        g.fillText(label, (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2 - 8 * px);
      }
    };
    const sc = this.scaleDraft ? null : this.draft.scale;
    if (sc && (this.tool === "select" || this.placing === "scale")) line([sc[0], sc[1]], [sc[2], sc[3]], `${(sc[4] / 100).toFixed(2)} m`);
    if (this.scaleDraft) line(this.scaleDraft.p0, this.scaleDraft.p1, "");
    const live = this.placeLive;
    if (!live) return;
    if (live.type === "scale") line(live.p0, live.p1, M ? `${this._m(Math.hypot(live.p1[0] - live.p0[0], live.p1[1] - live.p0[1]) * M.mpu)} m` : "");
    else {
      const pk = this._placeKind();
      const stair = pk === "stair", furn = this.p3.isFurniture(pk);
      const r = furn ? this._furnRect(pk, live.p0, live.p1) : stair ? this._stairRect(live.p0, live.p1) : this._opRect(live.p0, live.p1);
      if (r) {
        g.fillStyle = furn ? MAP_COL[FURN_FILL[pk]] : stair ? MAP_COL.stair : MAP_COL.door;
        g.globalAlpha = 0.85;
        g.fillRect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
        g.globalAlpha = 1;
      } else {
        g.setLineDash([5 * px, 4 * px]);
        g.strokeStyle = "#8a9099";
        g.lineWidth = 2 * px;
        g.beginPath();
        g.moveTo(...live.p0);
        g.lineTo(...live.p1);
        g.stroke();
        g.setLineDash([]);
      }
    }
  }

  // ----- Zuschneiden (2.6.0, Wunsch des Nutzers 2026-12-11) -----

  // Grenze des Zuschnitts (2.13.0): der Zuschnitt des Planbilds ist führend, das Modell bleibt darin; ohne ihn der ganze Plan
  _outer() {
    const f = this.floor();
    return f?.image && Array.isArray(f.crop) ? f.crop : [0, 0, 1000, f?.h || 750];
  }

  // Zuschnitt, der für das Modell gilt: der eigene, sonst der des Planbilds (null = ganzer Plan)
  _crop() {
    const f = this.floor();
    return this.draft.crop || (f?.image && Array.isArray(f.crop) ? f.crop : null);
  }

  // Der Zuschnitt, wie er gerade gezeigt wird: beim Ziehen der lebende, sonst der gespeicherte, sonst die Grenze
  _cropBox() {
    return this.cropLive || this._crop() || this._outer();
  }

  // Welcher Griff liegt unter dem Punkt? "nw" ... "w", "move" im Rahmen, sonst "new" (neuen aufziehen)
  _cropHit(pt, mouse = false) {
    const [x0, y0, x1, y1] = this._cropBox();
    const { s } = this._xf();
    const tol = (mouse ? CROP_HIT_PX * 0.6 : CROP_HIT_PX) / s;
    const near = (a, b) => Math.abs(a - b) <= tol;
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    const cand = [["nw", x0, y0], ["ne", x1, y0], ["se", x1, y1], ["sw", x0, y1], ["n", mx, y0], ["s", mx, y1], ["w", x0, my], ["e", x1, my]];
    let best = null, bd = Infinity;
    for (const [h, x, y] of cand) {
      if (!near(pt[0], x) || !near(pt[1], y)) continue;
      const d = Math.hypot(pt[0] - x, pt[1] - y);
      if (d < bd) { bd = d; best = h; }
    }
    if (best) return best;
    // Eine Kante ausserhalb der Griffe zieht ebenfalls (nur diese Seite)
    if (pt[0] > x0 - tol && pt[0] < x1 + tol && near(pt[1], y0)) return "n";
    if (pt[0] > x0 - tol && pt[0] < x1 + tol && near(pt[1], y1)) return "s";
    if (pt[1] > y0 - tol && pt[1] < y1 + tol && near(pt[0], x0)) return "w";
    if (pt[1] > y0 - tol && pt[1] < y1 + tol && near(pt[0], x1)) return "e";
    return pt[0] > x0 && pt[0] < x1 && pt[1] > y0 && pt[1] < y1 ? "move" : "new";
  }

  _cropDrag(g, pt) {
    // Nie über den Zuschnitt des Planbilds hinaus (2.13.0); ohne ihn der ganze Plan
    const [L, T, R, B] = this._outer();
    const { h, box0, pt0 } = g.crop;
    let b = [...box0];
    const dx = pt[0] - pt0[0], dy = pt[1] - pt0[1];
    if (h === "move") {
      const w = b[2] - b[0], d = b[3] - b[1];
      const x0 = clamp(b[0] + dx, L, R - w), y0 = clamp(b[1] + dy, T, B - d);
      b = [x0, y0, x0 + w, y0 + d];
    } else if (h === "new") {
      const a = [clamp(pt0[0], L, R), clamp(pt0[1], T, B)], c = [clamp(pt[0], L, R), clamp(pt[1], T, B)];
      b = [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[0], c[0]), Math.max(a[1], c[1])];
      if (b[2] - b[0] < CROP_MIN) { if (b[0] + CROP_MIN <= R) b[2] = b[0] + CROP_MIN; else b[0] = b[2] - CROP_MIN; }
      if (b[3] - b[1] < CROP_MIN) { if (b[1] + CROP_MIN <= B) b[3] = b[1] + CROP_MIN; else b[1] = b[3] - CROP_MIN; }
    } else {
      if (h.includes("w")) b[0] = clamp(b[0] + dx, L, b[2] - CROP_MIN);
      if (h.includes("e")) b[2] = clamp(b[2] + dx, b[0] + CROP_MIN, R);
      if (h.includes("n")) b[1] = clamp(b[1] + dy, T, b[3] - CROP_MIN);
      if (h.includes("s")) b[3] = clamp(b[3] + dy, b[1] + CROP_MIN, B);
    }
    this.cropLive = b.map((v) => Math.round(v));
    this._drawMap();
  }

  // Loslassen: der Zuschnitt wird im Entwurf gesetzt (ein Schritt für "Rückgängig"); der ganze Plan ist kein Zuschnitt. Abbrechen lässt alles, wie es war
  _cropEnd(cancel) {
    const box = this.cropLive;
    this.cropLive = null;
    const f = this.floor();
    if (cancel || !box || !f) return this._drawMap();
    const o = this._outer();
    const full = box[0] <= o[0] && box[1] <= o[1] && box[2] >= o[2] && box[3] >= o[3]; // die Grenze selbst ist kein eigener Zuschnitt
    const same = full ? !this.draft.crop : JSON.stringify(this.draft.crop) === JSON.stringify(box);
    if (same) return this._drawMap();
    this.sel = null;
    this._edit((m) => { if (full) delete m.crop; else m.crop = box; });
  }

  // Raster und Rahmen des Zuschnitts auf der Karte: ausserhalb abgedunkelt, der Rahmen gestrichelt, im Werkzeug mit Griffen
  _drawCrop(g, acc, px) {
    const editing = this.tool === "crop";
    const box = this.cropLive || this._crop();
    if (!box && !editing) return;
    const [x0, y0, x1, y1] = box || this._outer();
    if (box) {
      g.save();
      g.beginPath();
      g.rect(-5000, -5000, 11000, 11000);
      g.rect(x0, y0, x1 - x0, y1 - y0);
      g.fillStyle = "rgba(20, 24, 30, .42)";
      g.fill("evenodd");
      g.restore();
    }
    g.setLineDash([9 * px, 6 * px]);
    g.strokeStyle = acc;
    g.lineWidth = 2.5 * px;
    g.strokeRect(x0, y0, x1 - x0, y1 - y0);
    g.setLineDash([]);
    if (!editing) return;
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, r = (this.narrow ? 11 : 8) * px;
    for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [mx, y0], [mx, y1], [x0, my], [x1, my]]) {
      g.fillStyle = "#fff";
      g.fillRect(x - r, y - r, 2 * r, 2 * r);
      g.strokeStyle = acc;
      g.lineWidth = 2.5 * px;
      g.strokeRect(x - r, y - r, 2 * r, 2 * r);
    }
  }

  // Die Erkennung rechnet nach einer Änderung des Zuschnitts neu; ist sie fertig, zeichnet das Fenster neu
  on3d() {
    if (this.active) this.render();
  }

  // Wandstücke und gezeichnete Wände der Auswahl (für Hervorheben und Vorschau)
  _selSets(M) {
    const s = this.sel;
    const none = new Set();
    if (s?.type === "multi") return { pieces: new Set(s.pieces), walls: new Set(s.walls), openings: new Set(s.openings || []) };
    if (s?.type === "piece") return { pieces: new Set(s.whole ? this.p3.chainOf(M, s.i) : [s.i]), walls: none, openings: none };
    if (s?.type === "drawn") return { pieces: none, walls: new Set([s.i]), openings: none };
    if (s?.type === "opening") return { pieces: none, walls: none, openings: new Set([s.i]) };
    return { pieces: none, walls: none, openings: none };
  }

  _wheel(e) {
    e.preventDefault();
    const r = this.cv.getBoundingClientRect();
    const before = this._toPlan(e);
    this.view.z = clamp(this.view.z * Math.exp(-e.deltaY * 0.0016), ZOOM[0], ZOOM[1]);
    const { s } = this._xf();
    // Um den Zeiger zoomen: der Punkt unter dem Zeiger bleibt stehen
    this.view.cx = before[0] - (e.clientX - r.left - this.cv.clientWidth / 2) / s;
    this.view.cy = before[1] - (e.clientY - r.top - this.cv.clientHeight / 2) / s;
    this._paintZoom();
    this._drawMap();
  }

  _paintZoom() {
    const b = this.dlg?.querySelector("[data-p3-part=zoom]");
    if (b) b.textContent = `${Math.round(this.view.z * 100)} %`;
  }

  // Ende einer neuen Wand: rastet an Wänden und Ecken ein, fast gerade wird gerade (Umschalt: immer gerade)
  _snap(pt, from = null, shift = false, skipWall = -1) {
    const M = this.model();
    const { s } = this._xf();
    const tol = SNAP_PX / s;
    let best = null, bd = tol;
    const cand = (x, y) => {
      const d = Math.hypot(x - pt[0], y - pt[1]);
      if (d < bd) { bd = d; best = [x, y]; }
    };
    if (M) {
      for (const p of M.pieces) {
        if (p.hidden) continue;
        // Ecken und der nächste Punkt auf der Mittellinie des Stücks
        for (const [x, y] of [[p.x0, p.y0], [p.x1, p.y0], [p.x1, p.y1], [p.x0, p.y1]]) cand(x, y);
        const horiz = p.x1 - p.x0 >= p.y1 - p.y0;
        if (horiz) cand(clamp(pt[0], p.x0, p.x1), (p.y0 + p.y1) / 2);
        else cand((p.x0 + p.x1) / 2, clamp(pt[1], p.y0, p.y1));
      }
      for (const w of M.drawn || []) if (w.i !== skipWall) { cand(w.x0, w.y0); cand(w.x1, w.y1); }
    }
    let out = best || [...pt];
    if (from && !best) {
      const dx = out[0] - from[0], dy = out[1] - from[1];
      const ang = (Math.atan2(Math.abs(dy), Math.abs(dx)) * 180) / Math.PI;
      if (shift || ang < AXIS_DEG) out = [out[0], from[1]];
      else if (shift || ang > 90 - AXIS_DEG) out = [from[0], out[1]];
    }
    const f = this.floor();
    out = [clamp(Math.round(out[0]), 0, 1000), clamp(Math.round(out[1]), 0, f?.h || 750)];
    return { pt: out, hit: Boolean(best) };
  }

  _drawEnd(pt, moved, shift) {
    const d = this.drawing;
    if (!d?.p0) return;
    // Erst Anfang antippen, dann Ende antippen; oder in einem Zug ziehen
    if (!moved && !d.fixed) {
      d.fixed = true;
      this._drawMap();
      return;
    }
    const sn = this._snap(pt, d.p0, shift);
    const p1 = sn.pt;
    const M = this.model();
    if (!M || Math.hypot(p1[0] - d.p0[0], p1[1] - d.p0[1]) * M.mpu < 0.1) {
      if (moved) this.drawing = null;
      this._drawMap();
      return;
    }
    if ((this.draft.walls || []).length >= LIMIT) {
      this.drawing = null;
      this.host._toast(this._t("p3Limit", { n: LIMIT }));
      return this.render();
    }
    const tt = this._thick(this.wallT, M);
    this.drawing = null;
    this._edit((m) => { m.walls = this.p3.addWall(m.walls, d.p0[0], d.p0[1], p1[0], p1[1], tt); }, false);
    this.sel = { type: "drawn", i: (this.draft.walls || []).length - 1 };
    this.render();
  }

  // Auswählen: Sensor vor Öffnung vor Wand. Ein Tipp wählt das Stück, ein zweiter Tipp darauf den ganzen Zug (seit 2.30.0)
  _tap(pt) {
    const M = this.model();
    if (!M) return;
    const { s } = this._xf();
    if (this.linking) {
      const hit = this.p3.pickAt(M, pt[0], pt[1], HIT_PX / s);
      if (hit?.type === "opening" && M.openings[hit.index].kind !== "wall") {
        const e = this.linking;
        const links = this.p3.setLink(this.draft.links, e, M.openings[hit.index]);
        if (links.length > LIMIT) this.host._toast(this._t("p3Limit", { n: LIMIT })); // P3D-5
        else this._edit((m) => { m.links = links; }, false);
      }
      this.linking = null;
      return this.render();
    }
    const mark = this._marks().map((mk) => [mk, Math.hypot(mk.x - pt[0], mk.y - pt[1])]).filter(([, d]) => d <= MARK_PX / s).sort((a, b) => a[1] - b[1])[0];
    if (mark) {
      this.sel = { type: "mark", e: mark[0].e };
      return this.render();
    }
    const hit = this.p3.pickAt(M, pt[0], pt[1], HIT_PX / s);
    if (!hit) this.sel = null;
    else if (hit.type === "piece") {
      // Seit 2.30.0 (Wunsch des Nutzers 2026-12-17: "Markiere default immer nur dieses Stück, genau umgekehrt als heute") wählt ein Tipp das Stück, ein
      // zweiter Tipp auf dasselbe Stück den ganzen Wandzug (ebenso "Ganzer Zug" in der Auswahl); bis 2.29.x zuerst den Zug, dann das Stück
      const chain = this.p3.chainOf(M, hit.index);
      const prev = this.sel;
      const again = prev?.type === "piece" && prev.i === hit.index && chain.length > 1;
      this.sel = { type: "piece", i: hit.index, whole: again ? !prev.whole : false };
    } else this.sel = { type: hit.type, i: hit.index };
    this.render();
    this._lookAtSel();
  }

  // Die Vorschau dreht sich zur Auswahl (2.11.0): sie liegt danach hinten, die Wände davor zeichnet der Wandmodus blass. Nur wenn sie sonst vorn läge
  // (mehr als 75 Grad daneben); eine Geste in der Vorschau hält die Drehung an
  _lookAtSel() {
    const M = this.model();
    const f = this.floor();
    const s = this.sel;
    if (!M || !f || !s || !this.scene?.ok) return;
    const r = s.type === "piece" ? M.pieces[s.i] : s.type === "opening" ? M.openings[s.i] : s.type === "drawn" ? M.drawn?.[s.i] : null;
    if (!r) return;
    const { fwd } = this.p3.tfFwd(f.tf, f.h);
    const [sx, sy] = fwd((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2);
    const box = this.p3.viewBox(f.tf, f.h, this._crop()) || [-500, -f.h / 2, 500, f.h / 2];
    const want = this.p3.faceAngle((box[0] + box[2]) / 2 + 500, (box[1] + box[3]) / 2 + f.h / 2, sx, sy);
    if (want === null) return;
    const turn = this.p3.turnTo(this.cam.a, want);
    if (Math.abs(turn) < 75) return;
    cancelAnimationFrame(this._lookRaf || 0);
    this._orbit?.stop();
    const from = this.cam.a, t0 = performance.now();
    const step = () => {
      const p = Math.min(1, (performance.now() - t0) / 450);
      const e = p * p * (3 - 2 * p);
      this.cam = this.p3.clampCam({ ...this.cam, a: from + turn * e });
      this._drawPrev(true);
      this._lookRaf = p < 1 ? requestAnimationFrame(step) : 0;
    };
    this._lookRaf = requestAnimationFrame(step);
  }

  // Entfernen per Tipp: ein Stück wird ausgeblendet, ein ausgeblendetes kommt zurück, eine gezeichnete Wand oder eine Öffnung wird entfernt
  _eraseAt(pt) {
    const M = this.model();
    if (!M) return;
    const { s } = this._xf();
    const hit = this.p3.pickAt(M, pt[0], pt[1], HIT_PX / s);
    const ck = this.p3.cutAt(this.draft.cuts, pt[0], pt[1]);
    if (ck >= 0) {
      // In einen ausgeschnittenen Bereich getippt (2.17.0): er kommt zurück, mit den Öffnungen, die das Rechteck geleert hatte; geht allem anderen vor
      const c = this.draft.cuts[ck];
      const back = M.openings.map((op, i) => (op.kind === this.p3.NONE && !Number.isInteger(op.manual) && (op.x0 + op.x1) / 2 >= c[0] && (op.x0 + op.x1) / 2 <= c[2] && (op.y0 + op.y1) / 2 >= c[1] && (op.y0 + op.y1) / 2 <= c[3] ? i : -1)).filter((i) => i >= 0);
      const opFix = back.length ? this._openingFix(M, back) : () => {};
      if (!opFix) return;
      this._edit((m) => { m.cuts = this.p3.removeCut(m.cuts, ck); opFix(m); }, false);
      this.sel = null;
      this.host._toast(this._t("p3CutBack"));
    } else if (hit?.type === "drawn") {
      this._edit((m) => { m.walls = this.p3.removeWall(m.walls, hit.index); }, false);
      this.sel = null;
    } else if (hit?.type === "opening") {
      // Öffnung entfernen (2.17.0, Meldung und Entscheid des Nutzers 2026-12-14 "ganz leer"): bis dahin tat ein Tipp auf eine Öffnung nichts
      if (!this._eraseOpenings(M, [hit.index])) return;
      this.sel = null;
    } else if (hit?.type === "piece") {
      // Seit 2.31.0 (Meldung des Nutzers 2026-12-17: "beim Entfernen von Wandabschnitten wird oft immer noch zu viel gelöscht") blendet ein Tipp nur das
      // Stück aus, wie "Auswählen" es wählt (2.30.0); bis 2.30.x den ganzen Wandzug. Ein Tipp auf ein ausgeblendetes Stück holt es zurück; war es mit
      // seinem ganzen Zug ausgeblendet (ein Punkt mit Zug, auch aus früheren Versionen), kommt der Zug zurück
      const G = this.geo();
      if (M.pieces[hit.index].hidden) {
        this._edit((m) => {
          this._show(m, [hit.index], false);
          if (this.p3.applyFixes(G, m).pieces[hit.index]?.hidden) this._show(m, [hit.index], true);
        }, false);
      } else {
        if ((this.draft.hide || []).length >= LIMIT) {
          this.host._toast(this._t("p3Limit", { n: LIMIT }));
          return;
        }
        this._edit((m) => { m.hide = this.p3.toggleHide(m.hide, G, hit.index, false); }, false);
      }
      this.sel = null;
    }
    this.render();
  }

  // Öffnungen entfernen oder zurückholen: eine von Hand gesetzte fällt ganz weg, eine erkannte wird leer ("none", weder Wand noch Sturz), eine leere
  // bekommt ihre erkannte Art zurück. False: Grenze der Korrekturen erreicht, nichts geändert
  _eraseOpenings(M, list) {
    const fix = this._openingFix(M, list);
    if (!fix) return false;
    this._edit((m) => fix(m), false);
    return true;
  }

  // Die Änderung an den Korrekturen für diese Öffnungen als Funktion auf den Entwurf (für einen Rückgängig-Schritt zusammen mit Wänden); null bei der Grenze
  _openingFix(M, list) {
    const found = M.openings.filter((o) => !Number.isInteger(o.manual));
    let kinds = this.draft.kinds;
    const manual = [];
    for (const i of list) {
      const op = M.openings[i];
      if (!op) continue;
      if (Number.isInteger(op.manual)) manual.push(op.manual);
      else kinds = this.p3.setKind(kinds, op, op.kind === this.p3.NONE ? op.auto : this.p3.NONE, found);
    }
    if ((kinds || []).length > LIMIT) {
      this.host._toast(this._t("p3Limit", { n: LIMIT }));
      return null;
    }
    return (m) => {
      m.kinds = kinds;
      for (const k of manual.sort((a, b) => b - a)) m.ops = this.p3.removeOp(m.ops, k);
    };
  }

  // Wieder zeigen: Punkte, die die Stücke treffen, und Bereiche, die sie enthalten, fallen weg (whole: der ganze Zug des ersten Stücks)
  _show(m, pieces, whole = false) {
    const G = this.geo();
    const list = whole && pieces.length === 1 ? this.p3.chainOf(G, pieces[0]) : pieces;
    m.hide = this.p3.hideMany(m.hide, G, list, false);
    m.areas = this.p3.showAreas(m.areas, G, list);
  }

  // Mehr als ein Stück oder Zug wird als ein Bereich gespeichert (ein Eintrag), sonst als Punkt wie ein Tipp
  _asArea(M, pieces) {
    return this.p3.groupsOf(M, pieces).length > 1;
  }

  // Entfernen per Rechteck (2.17.0, Wunsch des Nutzers 2026-12-14: "alles ausschneiden in der Markierung, nicht andere Objekte komplett, welche nur gestreift
  // werden"): das Rechteck wird ausgeschnitten (`cuts`): Wandstücke, die hineinragen, werden zugeschnitten; gezeichnete Wände ganz darin fallen weg; Öffnungen
  // mit der Mitte darin werden leer. Ein Rückgängig-Schritt. Bis 2.16.0 verschwanden Stücke mit der Mitte darin ganz, die übrigen blieben ganz
  _eraseBox(b) {
    const M = this.model();
    if (!M) return this._drawMap();
    const box = this.p3.areaBox(b, this.floor()?.h || 750);
    if (!box) return this._drawMap();
    const [x0, y0, x1, y1] = box;
    const inside = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
    const touches = (r) => r.x0 < x1 && r.x1 > x0 && r.y0 < y1 && r.y1 > y0;
    const pieces = M.pieces.filter((p) => !p.hidden && (p.parts || [p]).some(touches)).length;
    const walls = (M.drawn || []).filter((w) => inside(w.x0, w.y0) && inside(w.x1, w.y1)).map((w) => w.i);
    const straight = (M.drawn || []).filter((w) => !walls.includes(w.i) && (w.x0 === w.x1 || w.y0 === w.y1) && w.corners.some(([x, y]) => inside(x, y))).length;
    const opsIn = M.openings.map((op, i) => (op.kind !== this.p3.NONE && inside((op.x0 + op.x1) / 2, (op.y0 + op.y1) / 2) ? i : -1)).filter((i) => i >= 0);
    const floor = Boolean(this.cutFloor);
    if (!floor && !pieces && !walls.length && !straight && !opsIn.length) return this._drawMap();
    if ((this.draft.cuts || []).length >= LIMIT) {
      this.host._toast(this._t("p3Limit", { n: LIMIT }));
      return this._drawMap();
    }
    const opFix = opsIn.length ? this._openingFix(M, opsIn) : () => {};
    if (!opFix) return this._drawMap();
    this._edit((m) => {
      if (floor || pieces || straight) m.cuts = this.p3.addCut(m.cuts, box, floor);
      for (const i of [...walls].sort((a, c) => c - a)) m.walls = this.p3.removeWall(m.walls, i);
      opFix(m);
    }, false);
    this.sel = null;
    this.render();
    this.host._toast(this._t(floor ? "p3CutFloorDone" : "p3CutDone"));
  }

  // ----- Vorschau in 3D -----

  _drawPrev(instant = false) {
    const sc = this.scene;
    const f = this.floor();
    if (!sc?.ok || !sc.canvas.isConnected || !f) return;
    const M = this.model();
    if (!M) return;
    const p3 = this.p3;
    const wallCm = this.draft.h || p3.WALL_H_DEFAULT;
    const list = p3.boxes(M, wallCm);
    // Gewählte Wände in der Akzentfarbe: dieselben Quader, als "sel" gezeichnet
    const sel = this.sel;
    const { pieces: pieceSel, walls: wallSel } = this._selSets(M);
    // Die Herkunft jedes Quaders steht in seinem neunten Feld (ein aufgeschnittenes Stück ergibt mehrere)
    list.forEach((b, k) => { if (pieceSel.has(b[8]?.p) || wallSel.has(b[8]?.w)) list[k] = [...b.slice(0, 6), "sel", b[7]]; });
    const hs = p3.heights(M, wallCm);
    const { k } = p3.tfFwd(f.tf, f.h);
    const box = p3.viewBox(f.tf, f.h, this._crop());
    // Die Signatur folgt dem Stand, aus dem die Quader stammen (Review 2026-12-14, P3D-2): beim Ziehen einer Wand (this.live) lief die Vorschau sonst nicht mit
    sc.setModel(list, f.tf, f.h, json([f.image, f.h, f.tf || null, this.live || this.draft, sel]), box);
    const url = this.host.plan.img(f.image);
    const im = this._img && this._img.src === url && this._img.complete && this._img.naturalWidth ? this._img : null;
    // Der Schatten im Boden hängt nur am Grundriss: Höhen, Arten und Verknüpfungen malen ihn nicht neu (der Regler der Höhe bleibt flüssig)
    // und nicht beim Ziehen eines Wandendes (this.live): erst der Entwurf nach dem Loslassen
    const { heights: _h, links: _l, h: _wh, cam: _c, std: _s, flips: _f, scale: _sc, ops, walls, areas, ...foot } = this.draft;
    // Eigene Höhen stehen auch in ops (nur FURN_H: bei einer Treppe ist der sechste Wert das Geländer), walls und areas (Review PERF-31). Wer dort ein
    // Feld ergänzt, das den Grundriss ändert, nimmt es hier auf
    const flat = [(ops || []).map((q) => (p3.FURN_H.includes(q[4]) ? q.slice(0, 5) : q)), (walls || []).map((w) => [...w.slice(0, 5), w[6]]), (areas || []).filter((a) => a.length === 4)];
    const floorSig = json([f.image, Boolean(im), f.tf || null, foot, flat]);
    if (floorSig !== sc.texSig) sc.setFloor(p3.floorCanvas({ img: im, H: f.h, tf: f.tf, paper: "#fbfaf6", shade: list }), floorSig);
    const acc = this._css("--ag-primary", "rgb(30, 136, 229)");
    sc.draw({ cam: this.cam, grow: 1, walls: "front", cap: 0, top: hs.wall * k, box, instant, stems: [],
      colors: { side: "rgb(238, 241, 245)", top: "rgb(74, 80, 89)", edge: "rgb(143, 152, 164)", glass: "rgb(30, 136, 229)", stem: "rgb(120, 120, 120)", sel: acc, selTop: "rgb(13, 71, 161)" } });
    if (!im && url && url !== "loading" && url !== "error" && !this._imgWait) {
      this._imgWait = true;
      const img = this._img && this._img.src === url ? this._img : (this._img = Object.assign(new Image(), { src: url }));
      img.decode().then(() => { this._imgWait = false; this._drawPrev(true); this._drawMap(); }).catch(() => { this._imgWait = false; });
    }
  }

  // ----- Ereignisse -----

  onClick(el) {
    if (!this.active || !el.closest("#ag-pl3d")) return false;
    const act = el.dataset.p3;
    if (this._ctxEl) this._ctxClose(Boolean(el.closest(".ag-p3-ctx")));
    const M = this.model();
    const G = this.geo();
    const s = this.sel;
    switch (act) {
      case "fcat":
        if (!this.p3.FURN_CATS[el.dataset.v]) return true;
        this.fcat = { ctx: this.placing === "op" ? "place" : `sel:${this.sel?.i}`, v: el.dataset.v };
        this.render();
        return true;
      case "place-kind":
        this.placeKind = el.dataset.v === "stair" || this.p3.isFurniture(el.dataset.v) ? el.dataset.v : null;
        this.render();
        return true;
      case "tool": {
        const was = this.tool;
        const op = el.dataset.v === "op";
        this.tool = op ? "select" : el.dataset.v;
        if ((was === "crop") !== (this.tool === "crop")) {
          // Beim Wechsel zum oder vom Zuschneiden passt sich der Ausschnitt neu an (ganzer Plan bzw. Modell)
          this._fitted = false;
          this._vpH = 0;
          this.view = { z: 1, cx: 500, cy: (this.floor()?.h || 750) / 2 };
        }
        this.drawing = null;
        this.box = null;
        this.linking = null;
        this.placing = op ? "op" : null;
        this.scaleDraft = null;
        this.placeLive = null;
        if (op) this.sel = null;
        if (this.tool !== "select") this.sel = this.tool === "draw" && s?.type === "drawn" ? s : null;
        this.cropLive = null;
        this.render();
        return true;
      }
      case "pane":
        this.pane = el.dataset.v === "3d" ? "3d" : "map";
        this.render();
        return true;
      case "zoom":
        this.view.z = clamp(this.view.z * (Number(el.dataset.v) > 0 ? 1.25 : 0.8), ZOOM[0], ZOOM[1]);
        this._paintZoom();
        this._drawMap();
        return true;
      case "info":
        this._openInfo();
        return true;
      case "fit":
        if (!this._fitView(this.model())) this.view = { z: 1, cx: 500, cy: (this.floor()?.h || 750) / 2 };
        this._paintZoom();
        this._drawMap();
        return true;
      case "undo":
        this._undo(-1);
        return true;
      case "redo":
        this._undo(1);
        return true;
      case "cancel":
        this.cancel();
        return true;
      case "apply":
        this.apply();
        return true;
      case "save":
        this.save();
        return true;
      case "sel-scope":
        if (s?.type === "piece") this.sel = { ...s, whole: !s.whole };
        this.render();
        return true;
      case "sel-hide":
        if (s?.type === "multi" && G && M) {
          const ps = s.pieces.filter((i) => M.pieces[i]);
          const allHidden = ps.length > 0 && !s.walls.length && ps.every((i) => M.pieces[i].hidden);
          const area = !allHidden && s.box && this._asArea(M, ps);
          const hide = allHidden || area ? this.draft.hide : this.p3.hideMany(this.draft.hide, G, ps, true);
          if ((hide || []).length > LIMIT || (area && (this.draft.areas || []).length >= LIMIT)) {
            this.host._toast(this._t("p3Limit", { n: LIMIT }));
            return true;
          }
          const n = allHidden ? ps.length : ps.filter((i) => !M.pieces[i].hidden).length + s.walls.length;
          // Gezeichnete Wände werden gelöscht (wie beim Entfernen per Rechteck), die Auswahl bleibt auf den Stücken
          if (s.walls.length && !allHidden) this.sel = ps.length || s.openings?.length ? { ...s, pieces: ps, walls: [] } : null;
          this._edit((m) => {
            if (allHidden) this._show(m, ps);
            else if (area) m.areas = this.p3.addHideArea(m.areas, s.box);
            else m.hide = hide;
            if (!allHidden) for (const i of [...s.walls].sort((a, c) => c - a)) m.walls = this.p3.removeWall(m.walls, i);
          });
          this.host._toast(this._t(allHidden ? "p3Shown" : "p3Erased", { count: n }));
          return true;
        }
        if (s?.type === "piece" && G) {
          if (M?.pieces[s.i]?.hidden) {
            this._edit((m) => this._show(m, [s.i], s.whole));
            return true;
          }
          if ((this.draft.hide || []).length >= LIMIT) {
            this.host._toast(this._t("p3Limit", { n: LIMIT }));
            return true;
          }
          this._edit((m) => { m.hide = this.p3.toggleHide(m.hide, G, s.i, s.whole); });
        }
        return true;
      case "dup": {
        // Möbel oder Treppe duplizieren (2.38.0, Wunsch des Nutzers 2026-12-21): gleich gross, gleiche Richtung, Höhe und Geländer, direkt daneben;
        // danach ist die Kopie gewählt (ziehen oder mit den Pfeiltasten an ihren Platz)
        const op = s?.type === "opening" ? M?.openings[s.i] : null;
        if (!op || !Number.isInteger(op.manual) || !this.p3.isFree(op.kind)) return true;
        if ((this.draft.ops || []).length >= LIMIT || (op.flip && (this.draft.flips || []).length >= LIMIT)) {
          this.host._toast(this._t("p3Limit", { n: LIMIT }));
          return true;
        }
        const box = this._dupBox(M, op);
        const res = box && this.p3.copyOp(this.draft, M, s.i, box, this.floor()?.h || 750);
        if (!res) {
          this.host._toast(this._t("p3DupNoRoom"));
          return true;
        }
        this._edit((m) => { m.ops = res.ops; m.flips = res.flips; }, false);
        const i = this.model()?.openings.findIndex((o) => o.manual === res.k) ?? -1;
        this.sel = i >= 0 ? { type: "opening", i } : null;
        this.render();
        return true;
      }
      case "sel-del":
        if (s?.type === "drawn") {
          this.sel = null;
          this._edit((m) => { m.walls = this.p3.removeWall(m.walls, s.i); });
        } else if (s?.type === "opening" && Number.isInteger(M?.openings[s.i]?.manual)) {
          // Eine von Hand gesetzte Öffnung: weg damit, samt ihrem Umdrehen
          const op = M.openings[s.i];
          this.sel = null;
          this._edit((m) => { m.flips = this.p3.dropFlips(m.flips, M, s.i); m.ops = this.p3.removeOp(m.ops, op.manual); }); // nur ihre eigenen Punkte (2.38.0)
        }
        return true;
      case "cut-floor":
        this.cutFloor = !this.cutFloor;
        this.render();
        return true;
      case "scale-pick":
        this.placing = this.placing === "scale" ? null : "scale";
        this.scaleDraft = null;
        this.sel = null;
        if (this.tool !== "select") {
          // Gemessen wird auf der Karte des Werkzeugs "Auswählen" (im Zuschneiden gehört jede Geste dem Rahmen)
          if (this.tool === "crop") { this._fitted = false; this._vpH = 0; }
          this.tool = "select";
          this.drawing = null;
        }
        if (this.narrow && this.placing) this.dlg.querySelector(".ag-dlg-body")?.scrollTo({ top: 0, behavior: "smooth" });
        this.render();
        return true;
      case "scale-cancel":
        this.scaleDraft = null;
        this.render();
        return true;
      case "scale-reset":
        this.scaleDraft = null;
        this._edit((m) => { delete m.scale; });
        return true;
      case "scale-apply": {
        const d = this.scaleDraft;
        const cm = Math.round(Number(String(this.dlg.querySelector("[data-p3=scale-m]")?.value || "").replace(",", ".")) * 100);
        const [lo, hi] = this.p3.SCALE_CM;
        if (!d || !Number.isFinite(cm) || cm < lo || cm > hi || this.p3.scaleOf([...d.p0, ...d.p1, cm]) === null) {
          this.host._toast(this._t("p3ScaleBad"));
          return true;
        }
        this.scaleDraft = null;
        this._edit((m) => { m.scale = [...d.p0, ...d.p1, cm]; });
        this.render();
        return true;
      }
      case "flip": {
        const op = s?.type === "opening" ? M?.openings[s.i] : null;
        if (!op) return true;
        if ((this.draft.flips || []).length >= LIMIT && !op.flip) {
          this.host._toast(this._t("p3Limit", { n: LIMIT }));
          return true;
        }
        const n = (op.flip || 0) ^ Number(el.dataset.v);
        this._edit((m) => { m.flips = this.p3.setFlip(m.flips, op, n); });
        return true;
      }
      case "leaf": {
        // Türblatt (2.34.0): geschlossen, angelehnt, offen; die Bits 1 und 2 (Anschlag, Seite) bleiben
        const op = s?.type === "opening" ? M?.openings[s.i] : null;
        if (!op || op.kind !== "door") return true;
        const cur = op.flip || 0;
        const n = (cur & 7) | (Math.min(2, Math.max(0, Number(el.dataset.v))) << 3);
        if (n === cur) return true;
        if ((this.draft.flips || []).length >= LIMIT && !cur) {
          this.host._toast(this._t("p3Limit", { n: LIMIT }));
          return true;
        }
        this._edit((m) => { m.flips = this.p3.setFlip(m.flips, op, n); });
        return true;
      }
      case "fh-mode": {
        const op = s?.type === "opening" ? M?.openings[s.i] : null;
        if (!op || !Number.isInteger(op.manual) || !this.p3.FURN_H.includes(op.kind)) return true;
        const cm = el.dataset.v === "own" ? Math.min(this.p3.FURN_H_DEF[op.kind], this._furnHMax()) : null;
        this._edit((m) => { m.ops = this.p3.setOpHeight(m.ops, op.manual, cm); });
        return true;
      }
      case "h-mode": {
        const own = el.dataset.v === "own";
        const wallCm = this.draft.h || this.p3.WALL_H_DEFAULT;
        if (s?.type === "multi" && G) {
          const cm = own ? Math.min(wallCm, 100) : null;
          const draft = JSON.parse(JSON.stringify(this.draft));
          this._multiHeight(draft, s, cm);
          if ((draft.heights || []).length > LIMIT || (draft.areas || []).length > LIMIT) {
            this.host._toast(this._t("p3Limit", { n: LIMIT }));
            return true;
          }
          this._edit((m) => this._multiHeight(m, s, cm));
        } else if (s?.type === "piece" && G) {
          if (own && (this.draft.heights || []).length >= LIMIT) {
            this.host._toast(this._t("p3Limit", { n: LIMIT }));
            return true;
          }
          this._edit((m) => { m.heights = this.p3.setHeight(m.heights, G, s.i, s.whole, own ? Math.min(wallCm, 100) : null); });
        } else if (s?.type === "drawn") this._edit((m) => { m.walls = this.p3.setWallHeight(m.walls, s.i, own ? Math.min(wallCm, 100) : null); });
        return true;
      }
      case "pkind": {
        // Wand oder Block (2026-12-15): erkannte Stücke über die Liste blocks (eine Markierung als ein Rechteck), gezeichnete Wände über ihre Art
        const on = el.dataset.v === "block";
        if (el.dataset.v !== "block" && el.dataset.v !== "wall") return true;
        let blocks = this.draft.blocks, walls = this.draft.walls;
        if (s?.type === "piece" && M) blocks = this.p3.setBlocks(blocks, M, s.whole ? this.p3.chainOf(M, s.i) : [s.i], on);
        else if (s?.type === "drawn") walls = this.p3.setWallKind(walls, s.i, el.dataset.v);
        else if (s?.type === "multi" && M) {
          // Mehrere Gruppen werden wie Höhe und Ausblenden ein Rechteck (setBlocks, _asArea), nie ein Punkt je Stück
          const ps = s.pieces.filter((i) => M.pieces[i] && !M.pieces[i].hidden);
          blocks = this.p3.setBlocks(blocks, M, ps, on, s.box);
          for (const i of s.walls) walls = this.p3.setWallKind(walls, i, el.dataset.v);
        } else return true;
        if ((blocks || []).length > LIMIT) {
          this.host._toast(this._t("p3Limit", { n: LIMIT }));
          return true;
        }
        this._edit((m) => { m.blocks = blocks; if (walls) m.walls = walls; });
        return true;
      }
      case "w-thick":
        if (s?.type === "multi" && M && s.walls.length) {
          const tt = this._thick(el.dataset.v, M);
          this.wallT = el.dataset.v;
          const set = new Set(s.walls);
          this._edit((m) => { m.walls = m.walls.map((w, k) => (set.has(k) ? [w[0], w[1], w[2], w[3], tt, ...w.slice(5)] : w)); });
        } else if (s?.type === "drawn" && M) {
          const tt = this._thick(el.dataset.v, M);
          this.wallT = el.dataset.v;
          this._edit((m) => { m.walls = m.walls.map((w, k) => (k === s.i ? [w[0], w[1], w[2], w[3], tt, ...w.slice(5)] : w)); });
        }
        return true;
      case "turn": {
        // Möbel um 90° drehen (2.23.0), seit 2.27.0 auch Treppen (Meldung des Nutzers 2026-12-17): Länge und Tiefe tauschen um die Mitte, im Plan gehalten
        const op = s?.type === "opening" ? M?.openings[s.i] : null;
        if (!op || !this.p3.OP_KINDS.includes(op.kind) || !this._opFits(op)) return true;
        const H = this.floor()?.h || 750;
        const w = op.y1 - op.y0, d = op.x1 - op.x0, cx = (op.x0 + op.x1) / 2, cy = (op.y0 + op.y1) / 2;
        const x0 = clamp(cx - w / 2, 0, 1000 - w), y0 = clamp(cy - d / 2, 0, H - d);
        // Eine Öffnung in der Wand rastet nach dem Drehen in eine Wand der neuen Richtung ein, wenn eine da ist
        let nb = [x0, y0, x0 + w, y0 + d];
        if (!this.p3.isFree(op.kind)) nb = this._snapIntoWall(M, nb, w >= d);
        const res = this.p3.reshapeOp(this.draft, M, s.i, nb.map(Math.round), H, { turn: true });
        if (!res) return true;
        this._edit((m) => { m.kinds = res.kinds; m.ops = res.ops; m.flips = res.flips; m.links = res.links; }, false);
        const i = this.model()?.openings.findIndex((o) => o.manual === res.k) ?? -1;
        this.sel = i >= 0 ? { type: "opening", i } : null;
        this.render();
        return true;
      }
      case "rail-type":
      case "rail-side": {
        // Geländer einer Treppe (2.32.0): Art wählen oder eine Seite an- und abwählen; ohne Seite gilt "keines", von "keines" aus die üblichen Seiten
        const op = s?.type === "opening" ? M?.openings[s.i] : null;
        if (!op || !Number.isInteger(op.manual) || !this.p3.isStair(op.kind)) return true;
        const avail = this.p3.RAIL_SIDES_OF[op.kind];
        const cur = this.p3.railOf(op);
        let type = cur.type, sides = cur.sides.filter((x) => avail.includes(x));
        if (el.dataset.p3 === "rail-type") {
          type = Number(el.dataset.v);
          if (type && !sides.length) sides = avail.filter((x) => x === "left" || x === "right" || (x === "end" && op.kind === "stairdown"));
        } else sides = avail.filter((x) => (x === el.dataset.v ? !sides.includes(x) : sides.includes(x)));
        const code = type && sides.length ? this.p3.railCode(type, sides) : 0;
        this._edit((m) => { m.ops = this.p3.setOpRail(m.ops, op.manual, code); });
        return true;
      }
      case "stair-dir":
        if (s?.type === "opening" && this.p3.isStair(M?.openings[s.i]?.kind)) this._edit((m) => { m.ops = this.p3.setOpKind(m.ops, M.openings[s.i].manual, el.dataset.v); });
        return true;
      case "floorlen": {
        // Fenster bodentief oder mit Brüstung (2.24.0, Wunsch des Nutzers 2026-12-17)
        const op = s?.type === "opening" ? M?.openings[s.i] : null;
        if (!op || !this.p3.isWindow(op.kind)) return true;
        return this.onClick({ dataset: { p3: "kind", v: op.kind === "windowfull" ? "window" : "windowfull", raw: "1" }, closest: () => true });
      }
      case "kind":
        if (s?.type === "opening" && Number.isInteger(M?.openings[s.i]?.manual)) {
          const op = M.openings[s.i];
          // "Fenster" behält bodentief, "Treppe" ihre Richtung
          const want = el.dataset.v === "stair" ? (this.p3.isStair(op.kind) ? op.kind : "stairup") : el.dataset.v === "window" && !el.dataset.raw && this.p3.isWindow(op.kind) ? op.kind : el.dataset.v;
          this._edit((m) => { m.ops = this._opKind(m.ops, op, want, M); });
        }
        else if (s?.type === "opening" && M?.openings[s.i]) {
          const op0 = M.openings[s.i];
          const want = el.dataset.v === "window" && !el.dataset.raw && this.p3.isWindow(op0.kind) ? op0.kind : el.dataset.v;
          // Grenze je Liste wie überall im Fenster (Review 2026-12-14, P3D-5): sonst lehnte der Server später das Speichern des ganzen Plans ab
          const kinds = this.p3.setKind(this.draft.kinds, op0, want, M.openings.filter((o) => !Number.isInteger(o.manual)));
          if ((kinds || []).length > LIMIT) {
            this.host._toast(this._t("p3Limit", { n: LIMIT }));
            return true;
          }
          this._edit((m) => { m.kinds = kinds; });
        }
        else if (s?.type === "multi" && M) {
          const os = (s.openings || []).filter((i) => M.openings[i]);
          let kinds = this.draft.kinds;
          // Von Hand gesetzte Öffnungen tragen ihre Art selbst (nie "Wand"): kein toter Punkt in den Korrekturen der erkannten
          const found = M.openings.filter((o) => !Number.isInteger(o.manual));
          let ops = this.draft.ops;
          for (const i of os) {
            const op = M.openings[i];
            if (Number.isInteger(op.manual)) ops = this.p3.setOpKind(ops, op.manual, el.dataset.v);
            else kinds = this.p3.setKind(kinds, op, el.dataset.v, found);
          }
          if ((kinds || []).length > LIMIT) {
            this.host._toast(this._t("p3Limit", { n: LIMIT }));
            return true;
          }
          this._edit((m) => { m.kinds = kinds; if (ops) m.ops = ops; });
        }
        return true;
      case "crop-reset":
        if (this.draft.crop) {
          this.sel = null;
          this._edit((m) => { delete m.crop; });
        }
        return true;
      case "kind-auto":
        if (s?.type === "multi" && M) {
          let kinds = this.draft.kinds;
          // Nur erkannte Öffnungen, gerechnet gegen die erkannten (wie applyFixes; Review 2026-12-14, P3D-4): eine von Hand gesetzte Öffnung über dem
          // Punkt liess ihn sonst stehen, die erkannte behielt die geänderte Art
          const found = M.openings.filter((o) => !Number.isInteger(o.manual));
          for (const i of (s.openings || []).filter((j) => M.openings[j] && !Number.isInteger(M.openings[j].manual))) kinds = this.p3.setKind(kinds, M.openings[i], M.openings[i].auto, found);
          this._edit((m) => { m.kinds = kinds; });
        }
        return true;
      case "link-pick":
        if (s?.type === "mark") {
          this.linking = this.linking ? null : s.e;
          this.render();
        }
        return true;
      case "link-none":
        if (s?.type === "mark") {
          const links = this.p3.setLink(this.draft.links, s.e, null);
          if (links.length > LIMIT) this.host._toast(this._t("p3Limit", { n: LIMIT })); // P3D-5
          else this._edit((m) => { m.links = links; });
        }
        return true;
      case "link-auto":
        if (s?.type === "mark") this._edit((m) => { m.links = this.p3.setLink(m.links, s.e, undefined); });
        return true;
      case "reset":
        this.host._confirm(this._t("p3ResetTitle"), this._t("p3ResetText"), this._t("p3ResetOk"), true, "reset").then((ok) => {
          if (!ok) return;
          this.sel = null;
          this._edit((m) => { for (const key of [...FIX_KEYS, "scale"]) delete m[key]; });
        });
        return true;
      default:
        return false;
    }
  }

  // Höhe mit Regler oder Zahl: sofort sichtbar, ein Schritt für "Rückgängig" erst beim Loslassen (onChange)
  onInput(el) {
    if (this.active && el.dataset.p3 === "fh-val") return this._furnHeightInput(el);
    if (!this.active || el.dataset.p3 !== "h-val") return false;
    const cm = Math.round(Number(String(el.value).replace(",", ".")) * 100);
    const [lo, hi] = this.p3.PIECE_H;
    if (!Number.isFinite(cm) || cm < lo || cm > hi) return true;
    if (this._hBefore == null) this._hBefore = json(this.draft);
    this._setHeight(cm);
    for (const other of this.dlg.querySelectorAll("[data-p3=h-val]")) if (other !== el) other.value = (cm / 100).toFixed(2);
    this._drawMap();
    this._drawPrev(true);
    return true;
  }

  // Höhe eines Möbels mit Regler oder Zahl (2.31.0): sofort sichtbar, ein Schritt für "Rückgängig" erst beim Loslassen (onChange)
  _furnHeightInput(el) {
    const M = this.model();
    const op = this.sel?.type === "opening" ? M?.openings[this.sel.i] : null;
    const cm = Math.round(Number(String(el.value).replace(",", ".")) * 100);
    if (!op || !Number.isInteger(op.manual) || !Number.isFinite(cm) || cm < this.p3.PIECE_H[0] || cm > this._furnHMax()) return true;
    if (this._hBefore == null) this._hBefore = json(this.draft);
    this.draft.ops = this.p3.setOpHeight(this.draft.ops, op.manual, cm);
    for (const other of this.dlg.querySelectorAll("[data-p3=fh-val]")) if (other !== el) other.value = (cm / 100).toFixed(2);
    this._drawMap();
    this._drawPrev(true);
    return true;
  }

  onChange(el) {
    if (!this.active || (el.dataset.p3 !== "h-val" && el.dataset.p3 !== "fh-val")) return false;
    const before = this._hBefore;
    this._hBefore = null;
    if (before && before !== json(this.draft)) {
      this.undo.push(before);
      this.redo = [];
    }
    this.render();
    return true;
  }

  _setHeight(cm) {
    const s = this.sel;
    const G = this.geo();
    if (s?.type === "piece" && G) this.draft.heights = this.p3.setHeight(this.draft.heights, G, s.i, s.whole, cm);
    else if (s?.type === "drawn") this.draft.walls = this.p3.setWallHeight(this.draft.walls, s.i, cm);
    else if (s?.type === "multi" && G) this._multiHeight(this.draft, s, cm);
    this._tidy();
  }

  // Höhe für eine Markierung: mehrere Stücke als Bereich mit Höhe (eigene Höhen der Stücke darin fallen weg, damit der Bereich gilt), sonst Punkte;
  // null nimmt Höhenbereiche und Punkte der markierten Stücke weg
  _multiHeight(m, s, cm) {
    const G = this.geo();
    const M = this.model();
    const ps = s.pieces.filter((i) => G.pieces[i]);
    if (s.box && M && this._asArea(M, ps)) {
      m.areas = this.p3.setAreaHeight(m.areas, G, s.box, ps, cm);
      m.heights = this.p3.setHeights(m.heights, G, ps, null);
    } else {
      if (cm == null) m.areas = this.p3.setAreaHeight(m.areas, G, s.box || [0, 0, 0, 0], ps, null);
      m.heights = this.p3.setHeights(m.heights, G, ps, cm);
    }
    for (const i of s.walls) m.walls = this.p3.setWallHeight(m.walls, i, cm);
    this._tidy();
  }

  onKeyDown(ev) {
    if (!this.active || !ev.target?.closest?.("#ag-pl3d")) return false;
    // Offenes Menü der rechten Maustaste: Escape schliesst es (das Fenster bleibt), Pfeile wandern durch die Einträge
    if (this._ctxEl) {
      if (ev.key === "Escape") {
        ev.preventDefault();
        this._ctxClose(true);
        return true;
      }
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        const items = [...this._ctxEl.querySelectorAll("button")];
        const at = items.indexOf(this._ctxEl.querySelector("button:focus"));
        items[(at + (ev.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus({ preventScroll: true });
        return true;
      }
    }
    const typing = /input|textarea|select/i.test(ev.target.tagName);
    // Pfeiltasten verschieben die Auswahl um eine Planeinheit, mit Umschalt um NUDGE_BIG (2.38.0)
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (arrows[ev.key] && !typing && !ev.altKey && !ev.ctrlKey && !ev.metaKey && !this.drawing && !this.placing && !this.linking && !this._g) {
      const k = ev.shiftKey ? NUDGE_BIG : 1;
      if (this._nudge(arrows[ev.key][0] * k, arrows[ev.key][1] * k)) {
        ev.preventDefault();
        return true;
      }
    }
    // Strg+D (am Mac Befehl+D): duplizieren wie der Knopf
    if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && !ev.shiftKey && ev.key.toLowerCase() === "d" && !typing && this.dlg?.querySelector('[data-p3-part="side"] [data-p3="dup"]')) {
      ev.preventDefault();
      return this._key("dup");
    }
    if (ev.key === "Escape" && (this.drawing || this.box || this.linking || this.placing || this.scaleDraft)) {
      ev.preventDefault();
      this.placing = null;
      this.scaleDraft = null;
      this.placeLive = null;
      this.drawing = null;
      this.box = null;
      this.linking = null;
      this.render();
      return true;
    }
    if ((ev.key === "Delete" || ev.key === "Backspace") && !/input|textarea/i.test(ev.target.tagName)) {
      const s = this.sel;
      if (s?.type === "drawn" || (s?.type === "opening" && Number.isInteger(this.model()?.openings[s.i]?.manual))) return this._key("sel-del");
      if (s?.type === "piece" || s?.type === "multi") return this._key("sel-hide");
    }
    return false;
  }

  // Auswahl um dx, dy Planeinheiten verschieben (2.38.0): eine Öffnung, Treppe oder ein Möbel wie beim Ziehen in der Mitte (eine Öffnung in der Wand nur
  // entlang, sie rastet quer wieder ein), eine gezeichnete Wand als Ganzes; nie aus dem Plan. Rückgabe: war die Taste für die Auswahl (auch am Rand)
  _nudge(dx, dy) {
    const M = this.model();
    const s = this.sel;
    if (!M || !s) return false;
    const H = this.floor()?.h || 750;
    let key = null, fn = null, res = null;
    if (s.type === "opening") {
      const op = M.openings[s.i];
      if (!op || !this.p3.OP_KINDS.includes(op.kind) || !this._opFits(op)) return false;
      const b0 = [op.x0, op.y0, op.x1, op.y1];
      const box = this._opBox({ M0: M, i: s.i, grip: { type: "move" }, b0, pt0: [0, 0] }, [dx, dy]);
      if (!box || box.every((v, j) => v === b0[j])) return true;
      res = this._reshape(M, s.i, box);
      if (!res) return true;
      key = Number.isInteger(op.manual) ? `op:${op.manual}` : null;
      fn = (m) => { m.kinds = res.kinds; m.ops = res.ops; m.flips = res.flips; m.links = res.links; };
    } else if (s.type === "drawn") {
      const w = this.draft.walls?.[s.i];
      if (!w) return false;
      const mx = clamp(dx, -Math.min(w[0], w[2]), 1000 - Math.max(w[0], w[2]));
      const my = clamp(dy, -Math.min(w[1], w[3]), H - Math.max(w[1], w[3]));
      if (!mx && !my) return true;
      key = `wall:${s.i}`;
      fn = (m) => { m.walls = m.walls.map((q, i) => (i === s.i ? [q[0] + mx, q[1] + my, q[2] + mx, q[3] + my, ...q.slice(4)] : q)); };
    } else return false;
    const now = performance.now();
    if (key && this._nudged?.key === key && now - this._nudged.t < NUDGE_MERGE_MS && this.undo.length) {
      fn(this.draft);
      this._tidy();
      this.redo = [];
    } else this._edit(fn, false);
    if (res) {
      // Eine erkannte Öffnung wird beim ersten Schritt eine gesetzte (reshapeOp): die Auswahl folgt ihr
      const i = this.model()?.openings.findIndex((o) => o.manual === res.k) ?? -1;
      this.sel = i >= 0 ? { type: "opening", i } : null;
      key = `op:${res.k}`;
    }
    this._nudged = { key, t: now };
    this.render();
    return true;
  }

  // Öffnung, Treppe oder Möbel an ein neues Rechteck (reshapeOp); wird ein Möbel nur verschoben, wandern die Pflanzen darauf mit (2.38.0, carryPlants).
  // Für Ziehen und Pfeiltasten; Drehen nimmt sie nicht mit
  _reshape(M, i, box) {
    const H = this.floor()?.h || 750;
    const res = this.p3.reshapeOp(this.draft, M, i, box, H);
    if (res) res.ops = this.p3.carryPlants(res.ops, M, i, box, this.draft.h || this.p3.WALL_H_DEFAULT, H);
    return res;
  }

  // Platz der Kopie beim Duplizieren (2.38.0): direkt daneben mit DUP_GAP_M Abstand, zuerst in Richtung der längeren Seite (Stühle, Schränke und
  // Küchenteile reihen sich so), dann quer, dann auf der anderen Seite; nie über eine andere Öffnung oder ein Möbel, wenn es anders geht; null ohne Platz
  _dupBox(M, op) {
    const H = this.floor()?.h || 750;
    const w = op.x1 - op.x0, d = op.y1 - op.y0;
    const gap = Math.max(4, Math.round(DUP_GAP_M / (M.mpu || 0.015)));
    const right = [op.x1 + gap, op.y0], below = [op.x0, op.y1 + gap], left = [op.x0 - gap - w, op.y0], above = [op.x0, op.y0 - gap - d];
    const cands = (w >= d ? [right, left, below, above] : [below, above, right, left])
      .map(([x, y]) => [x, y, x + w, y + d])
      .filter((b) => b[0] >= 0 && b[1] >= 0 && b[2] <= 1000 && b[3] <= H);
    const free = (b) => !M.openings.some((o) => o !== op && o.kind !== this.p3.NONE && b[0] < o.x1 && o.x0 < b[2] && b[1] < o.y1 && o.y0 < b[3]);
    return cands.find(free) || cands[0] || null;
  }

  // Menü der rechten Maustaste (2.38.0, Wunsch des Nutzers 2026-12-21: "zusätzlich zu den Buttons, nur Desktop"): wählt, was unter dem Zeiger liegt
  // (die Auswahl bleibt, wenn es schon gewählt ist; ein Stück wird nie zum ganzen Zug), und zeigt genau die Knöpfe Duplizieren, Löschen und Entfernen
  // der Karte "Auswahl" als Einträge; ein Eintrag löst denselben Knopf aus. Nur im Werkzeug "Auswählen"
  _ctxAt(e) {
    if (this.tool !== "select" || this.linking || this.placing || this.drawing) return;
    const M = this.model();
    if (!M) return;
    const pt = this._toPlan(e);
    const hit = this.p3.pickAt(M, pt[0], pt[1], HIT_PX / this._xf().s);
    if (!hit) return;
    const cur = this.sel;
    if (!(cur && cur.type === hit.type && cur.i === hit.index)) {
      this.sel = hit.type === "piece" ? { type: "piece", i: hit.index, whole: false } : { type: hit.type, i: hit.index };
      this.render();
      this._lookAtSel();
    }
    const acts = ["dup", "sel-del", "sel-hide"].map((a) => this.dlg?.querySelector(`[data-p3-part="side"] [data-p3="${a}"]`)).filter(Boolean);
    if (acts.length) this._ctxOpen(e.clientX, e.clientY, acts);
  }

  _ctxOpen(x, y, acts) {
    this._ctxClose();
    const el = document.createElement("div");
    el.className = "ag-p3-ctx";
    el.setAttribute("role", "menu");
    // Einträge aus den Knöpfen der Auswahl (dasselbe Symbol, derselbe Text, die rote Farbe beim Löschen); nie eigener Text
    el.innerHTML = acts.map((b) => `<button type="button" role="menuitem" class="ag-p3-ctxitem${b.classList.contains("ag-p3-danger") ? " ag-p3-danger" : ""}" data-p3="${esc(b.dataset.p3)}">${b.innerHTML}</button>`).join("");
    el.addEventListener("contextmenu", (ev) => ev.preventDefault());
    this.dlg.appendChild(el);
    const r = el.getBoundingClientRect();
    el.style.left = `${Math.round(clamp(x, 8, Math.max(8, innerWidth - r.width - 8)))}px`;
    el.style.top = `${Math.round(clamp(y, 8, Math.max(8, innerHeight - r.height - 8)))}px`;
    el.classList.add("on");
    this._ctxEl = el;
    // Ein Klick oder Tipp irgendwo anders im Fenster schliesst es (auch eine neue rechte Maustaste: sie öffnet beim Loslassen ein neues)
    this._ctxOff = (ev) => { if (!el.contains(ev.target)) this._ctxClose(); };
    this.dlg.addEventListener("pointerdown", this._ctxOff, true);
    this.dlg.addEventListener("close", this._ctxOff);
    el.querySelector("button")?.focus({ preventScroll: true });
  }

  // refocus: der Fokus geht zurück auf die Karte (nach Escape oder einem Eintrag), damit die Pfeiltasten gleich weiter wirken
  _ctxClose(refocus = false) {
    const el = this._ctxEl;
    if (!el) return;
    this._ctxEl = null;
    el.remove();
    this.dlg?.removeEventListener("pointerdown", this._ctxOff, true);
    this.dlg?.removeEventListener("close", this._ctxOff);
    this._ctxOff = null;
    if (refocus && this.dlg?.open) this.cv?.focus({ preventScroll: true });
  }

  _key(act) {
    const b = this.dlg?.querySelector(`[data-p3="${act}"]`);
    if (!b) return false;
    b.click();
    return true;
  }
}
