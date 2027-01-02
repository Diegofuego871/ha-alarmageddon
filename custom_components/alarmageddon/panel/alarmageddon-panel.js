// Seitenpanel von Alarmageddon (Vanilla Web Component ohne Build, wie ha-device-panel; läuft als eigenes Panel, vor Home Assistant
// 2026.9 als eingebautes iframe-Panel).
// Übersicht: oben die Steuerung der Anlagen und eine Kachel mit Warnungen, darunter die Liste der Sensoren (list.js) und
// die letzten Ereignisse. Konfiguration: Reiter Sensoren (sensors.js) und Anlage (system.js).
// Live-Zustände kommen aus hass.states, Konfiguration und Ereignisse über den WebSocket-Befehl alarmageddon/data.

// Gleicher Cache-Buster wie die Seite (?v=...), damit nie eine alte Datei zur neuen passt (LEARNINGS)
const V = new URL(import.meta.url).search;
// Alle Module zugleich laden statt eines nach dem anderen (1.58.0): jedes `await import` in Folge wartete auf das vorige, die Übersicht
// erschien erst nach einem Dutzend Anfragen hintereinander. panel.html meldet die Dateien zusätzlich vorab an (modulepreload).
const [
  { pickLang, pickLocale, translate, ensureLang, rememberedLang, rememberLang }, { CSS },
  { ic, esc, txt, fmtDur, fitCtl, keepAboveKeyboard, credibleBattery, MODE_ICON, MODE_KEY, ARMED, DC, GONE, POLL_MS, SOFT_MS, WS_TIMEOUT_MS, errText, isConnectionError, LOW_BATTERY, copyBtn, copyValue, chapter, iconTitle, dangerTitle, askHtml, bkAboutBody, accentColor, isCamera, motionColor, MOTION_FALLBACK, accentGrid, volumeClamp, volumePaint, relFormat },
  { ListUi }, { SensorsUi }, { SystemUi }, { ActionsUi }, { NotifyUi }, { LogUi }, { SensorView }, { loaderHtml, loaderStart }, { filePicked }, { SelfTestUi }, { HealthCheckUi }, { HealthLogView }, { WizardUi }, { GroupsUi }, { PlanUi }, { PlanEditUi }, { ReplayUi }, { installSeg }, { Plan3dEditUi }, { installWindows }, { CamerasUi }, { FilmUi }, { FullUi }, { RowSort }
] = await Promise.all(["strings", "styles", "common", "list", "sensors", "system", "actions", "notify", "log", "sensorview", "loader", "customsounds", "selftest", "healthcheck", "healthlog", "wizard", "groups", "plan", "planedit", "replay", "seg", "plan3dedit", "windows", "cameras", "camfilm", "camfull", "rowsort"].map((name) => import(`./${name}.js${V}`)));
/** Nach so langer Abwesenheit kehrt das Panel zur Standardansicht zurück, ausser sie ist "Letzte Seite merken" (Merkzettel für Reiter und Unterreiter) */
const AWAY_MS = 10 * 60 * 1000; // nach so langer Abwesenheit gilt die Standardansicht (1.131.0; bis 1.130.0 eine halbe Stunde, immer zur Übersicht)
const REKEEP_TRIES = 20; // so viele Abrufe bleibt eine Anlage, die kurz fehlt (Neuladen nach dem Speichern), gewählt (2.18.0)
const REKEEP_MS = 500; // Abstand dieser Abrufe: zusammen rund 10 s
// Hauptreiter in der Kopfleiste (2.1.0, Wunsch des Nutzers 2026-12-09, Mockup kopf-reiter-v1, Variante A "Einsaugen"): sobald die Reiter beim Scrollen
// die Leiste mit dem Menüknopf erreichen, werden sie Pixel für Pixel verkleinert hineingezogen. MINI_LEAD: so viele Pixel vor der Leiste beginnt es,
// MINI_SPAN: über diesen Anteil ihrer Höhe läuft es.
const MINI_LEAD = 6;
const MINI_SPAN = 0.95;
// Einsaugen (2.31.0): bis zu diesem Anteil des Wegs ist alles Waagrechte fertig (Leiste schmal, Symbol links neben dem Text). Erst danach kommen Symbol
// und Text auf gleiche Höhe (Verlauf v in _morphMini): die Teile berühren sich nie (Suite headtabs-e2e.mjs, jeder Scrollpixel).
const MINI_SIDE = 0.42;
const MINI_CHASE = 180; // so viele Bilder am Stück führt das Einsaugen einer noch gleitenden Kapsel der grossen Reiter höchstens nach (rund 3 s)
// Knopf des Einrichtungsassistenten im Kopf (1.71.0): der Zauberstab schwingt einmal, so lange nach dem Erscheinen (Wunsch des Nutzers: "nach 5 Sekunden")
const WAVE_MS = 5000; // erste Welle: so lange nach dem Erscheinen des Knopfes
const AL_WAVE_MS = 400; // erste Welle, wenn der rote Kreis nach einem Alarm erscheint (nicht erst nach 5 s)
const WAVE_PAUSE_MS = 30000; // Pause zwischen den Wellen (Wunsch des Nutzers 2026-11-20)
const WAVE_LEN_MS = 4200; // eine Welle: Schwung, Einsaugen der Sterne, Komet, Explosion, Sterne wieder da (3,9 s, WAVE in styles.js) mit etwas Luft
// Symbol "wand" (common.js) in Teilen: Stab und drei Sterne, damit sie sich einzeln bewegen
const WAND_STICK = "M13.34,12.78L15.78,10.34L13.66,8.22L11.22,10.66L13.34,12.78M14.37,7.29L16.71,9.63C17.1,10 17.1,10.65 16.71,11.04L5.04,22.71C4.65,23.1 4,23.1 3.63,22.71L1.29,20.37C0.9,20 0.9,19.35 1.29,18.96L12.96,7.29C13.35,6.9 14,6.9 14.37,7.29Z";
const WAND_STARS = ["M7.5,5.6L5,7L6.4,4.5L5,2L7.5,3.4L10,2L8.6,4.5L10,7L7.5,5.6Z", "M22,2L20.6,4.5L22,7L19.5,5.6L17,7L18.4,4.5L17,2L19.5,3.4L22,2Z",
  "M19.5,15.4L22,14L20.6,16.5L22,19L19.5,17.6L17,19L18.4,16.5L17,14L19.5,15.4Z"];
const SUBS = ["sensors", "actions", "notify", "system"];

// Pläne in der Antwort von "data" (1.141.0): Stockwerke, die fehlen, weil das Panel dieselbe Revision schon hatte, kommen aus dem gemerkten Stand der
// Frage (dasselbe Objekt). False, wenn etwas fehlt, das der gemerkte Stand nicht hat (dann alles neu holen, nie einen leeren Plan zeigen).
function mergePlans(known, plans) {
  for (const [id, p] of Object.entries(plans?.systems || {})) {
    if (Array.isArray(p?.floors)) continue;
    const had = known?.tag && known.tag === plans.tag ? known.systems?.[id] : null;
    if (!had || had.rev !== p?.rev || !Array.isArray(had.floors)) return false;
    plans.systems[id] = had;
  }
  return true;
}

// Knöpfe, die einen Dialog ohne Speichern schliessen (das X löst den ersten gefundenen aus)
const DLG_CANCEL = '[data-wf="close"],[data-sen="pick-close"],[data-sen="presets-cancel"],[data-sen="papply-cancel"],[data-sys="code-close"],[data-sys="rt-cancel"],[data-wf="mon-cancel-form"],[data-wf="mon-step-cancel"],[data-act="close-code"],[data-c="no"],[data-sen="close-detail"],[data-list="vdone"],[data-nt="kind-cancel"],[data-nt="ex-cancel"],[data-wz="mpick-close"],[data-pe="cancel"],[data-pe="floors-close"],[data-pe="floor-cancel"],[data-pe="room-cancel"],[data-rp="close"],[data-sen="alias-cancel"],[data-cam="close"],[data-cam="add-close"],[data-cam="cancel"],[data-cam="test-close"]';

class AlarmageddonPanel extends HTMLElement {
  constructor() {
    super();
    this._root = this.attachShadow({ mode: "open" });
    this._hass = null;
    // Eigenes Panel (seit 2.0.0, entry.js): eigener Menüknopf und eigene Abstände; im iframe-Panel zeichnet Home Assistant beides
    this._ownHead = !!globalThis.__agOwnHead;
    this._haNarrow = false;
    this._data = null;
    this._awayAtStart = this._awayLong(); // die Standardansicht gilt, sobald die Ansicht des Geräts bekannt ist (connectedCallback)
    this._tab = this._loadPref("tab", "overview");
    if (!["overview", "log", "config"].includes(this._tab)) this._tab = "overview";
    this._sub = this._loadPref("sub", "sensors");
    if (!SUBS.includes(this._sub)) this._sub = "sensors";
    this._sel = this._loadPref("system", null);
    this._fetchSeq = 0;
    this._sig = "";
    this._lastHtml = new WeakMap();
    this.rowSort = new RowSort(); // Zeilen am Greifer umordnen: vor den Teilen, die ihre Listen dort anmelden
    this.list = new ListUi(this);
    this.sensors = new SensorsUi(this);
    this.systemUi = new SystemUi(this);
    this.actions = new ActionsUi(this);
    this.notify = new NotifyUi(this);
    this.log = new LogUi(this);
    this.sensorView = new SensorView(this);
    this.selftest = new SelfTestUi(this);
    this.healthcheck = new HealthCheckUi(this);
    this.groups = new GroupsUi(this); // Empfängergruppen (1.100.0)
    this.hcLog = new HealthLogView(this); // Protokoll der HealthCheck-Dienste (1.68.0)
    this.wizard = new WizardUi(this); // Einrichtungsassistent (1.69.0)
    this.plan = new PlanUi(this); // Plan der Übersicht (1.112.0)
    this.planEdit = new PlanEditUi(this);
    this.plan3dEdit = new Plan3dEditUi(this); // Fenster "3D-Modell bearbeiten" (2.3.0)
    this.replay = new ReplayUi(this); // Alarm auf dem Plan abspielen (1.121.0)
    this.cameras = new CamerasUi(this); // Kameras (2.48.0)
    this.film = new FilmUi(this); // ihre Bilder im Protokoll
    this.full = new FullUi(this); // Bild oder Film im Vollbild (2.49.0)
  }

  // Ansicht des gewählten Reiters unter Konfiguration
  get _cfgUi() {
    return { sensors: this.sensors, system: this.systemUi, actions: this.actions, notify: this.notify }[this._sub];
  }

  // ----- Lebenszyklus -----

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    this._syncLang(!first);
    if (hass.themes !== this._themes) {
      // Design gewechselt (oder erster Aufruf): hell oder dunkel aus der Farbe, die wirklich gezeichnet wird
      this._themes = hass.themes;
      window.requestAnimationFrame(() => this._syncDark());
    }
    if (first) {
      this._init();
      return;
    }
    this._syncMenu();
    // Wird bei jeder Zustandsänderung in HA aufgerufen: nur günstige Arbeit (LEARNINGS)
    if (this.sensors.paint) return; // während des Ziehens nichts neu aufbauen
    const [hard, soft] = this._stateSigs();
    if (hard !== this._sig) {
      // Zustand einer Anlage oder eines Sensors (offen, zu, Bewegung): sofort
      this._sig = hard;
      this._softSig = soft;
      clearTimeout(this._softTimer);
      this._softTimer = 0;
      this._renderLive();
    } else if (soft !== this._softSig) {
      // Messwerte, Batterie und Empfang ändern sich laufend (eine Temperatur alle paar Sekunden): gesammelt, höchstens alle SOFT_MS neu
      // zeichnen. Bis 1.59.0 baute jede solche Änderung die ganze Liste neu auf, bis zu viermal je Sekunde (1.60.0).
      this._softSig = soft;
      if (!this._softTimer) {
        this._softTimer = setTimeout(() => {
          this._softTimer = 0;
          if (!this.sensors.paint) this._renderLive();
        }, SOFT_MS);
      }
    }
  }

  // Andere Sprache (Texte eben geladen oder in Home Assistant umgestellt): alles einmal neu zeichnen, Entwürfe bleiben
  // Sprache und Region: die im Panel gewählte (2.42.0, für alle Anlagen und Benutzer), sonst die von Home Assistant. Bis zur ersten Antwort des Servers
  // gilt die in diesem Browser zuletzt gewählte
  _syncLang(redraw = true) {
    const choice = this._data ? this._data.display?.language || "auto" : rememberedLang();
    const was = `${this._lang}|${this._locale}`;
    this._lang = pickLang(this._hass, choice);
    this._locale = pickLocale(this._hass, choice);
    // Texte einer weiteren Sprache kommen in einer eigenen Datei (2.41.0): bis sie da ist, steht Englisch
    if (ensureLang(this._lang, (this._onLang ||= () => this._relang())) && redraw && was !== `${this._lang}|${this._locale}`) this._relang();
  }

  _relang() {
    if (!this._content) return;
    this._labelMenu();
    this._render();
  }

  _labelMenu() {
    const menu = this._root.querySelector(".ag-menubtn");
    menu.setAttribute("aria-label", this._t("haMenu"));
    menu.title = this._t("haMenu");
  }

  get hass() {
    return this._hass;
  }

  // Eigenes Panel (2.0.0): Home Assistant setzt narrow (schmale Ansicht, dann zeigt es den Menüknopf), panel und route als Eigenschaften
  set narrow(value) {
    this._haNarrow = !!value;
    this._syncMenu();
  }

  get narrow() {
    return this._haNarrow;
  }

  // Home Assistant lädt entry.js über ein <script type="module">; dessen load-Ereignis kann vor dem Ende des await auf oberster Ebene kommen. Dann
  // setzt es hass, narrow, panel und route auf das Element, bevor die Klasse definiert ist: als eigene Werte, die die Setter verdecken. Beim Aufwerten
  // gehen sie darum einmal durch die Setter (Muster "upgrade property").
  connectedCallback() {
    for (const key of ["hass", "narrow", "panel", "route"]) {
      if (Object.prototype.hasOwnProperty.call(this, key)) {
        const value = this[key];
        delete this[key];
        this[key] = value;
      }
    }
  }

  // Menüknopf (2.0.0, Mockup eigenes-panel-v1, Variante D): wie bei Home Assistant nur in der schmalen Ansicht oder bei ausgeblendeter Seitenleiste,
  // nie im Kioskmodus und nie, wenn die App die Seitenleiste selbst zeigt (hasSidebar). Der Punkt zeigt offene Mitteilungen.
  _syncMenu() {
    const h = this._hass;
    const show = !!(this._ownHead && h && !h.kioskMode && h.auth?.external?.config?.hasSidebar !== true && (this._haNarrow || h.dockedSidebar === "always_hidden"));
    if (show !== this.hasAttribute("menu")) {
      this.toggleAttribute("menu", show);
      this._stickySync?.();
      this._syncMini?.(true);
    }
    if (show) this._watchNotes();
    else this._unwatchNotes();
  }

  _watchNotes() {
    const conn = this._hass?.connection;
    if (this._notesSub || !conn?.subscribeMessage) return;
    const notes = {};
    const paint = () => this._root.querySelector(".ag-menubtn")?.classList.toggle("has", Object.keys(notes).length > 0);
    try {
      this._notesSub = Promise.resolve(
        conn.subscribeMessage((msg) => {
          if (msg?.type === "removed") for (const id of Object.keys(msg.notifications || {})) delete notes[id];
          else Object.assign(notes, msg?.notifications || {});
          paint();
        }, { type: "persistent_notification/subscribe" }),
      ).catch(() => null);
    } catch {
      this._notesSub = null;
    }
  }

  _unwatchNotes() {
    const sub = this._notesSub;
    this._notesSub = null;
    if (sub) sub.then((unsub) => (typeof unsub === "function" ? unsub() : null)).catch(() => null);
    this._root.querySelector(".ag-menubtn")?.classList.remove("has");
  }

  // Der Menüknopf öffnet die Seitenleiste von Home Assistant: das Ereignis geht an das Element, Home Assistant leitet es aus dem iframe weiter
  _toggleMenu() {
    this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true }));
  }

  _init() {
    this._root.innerHTML = `<style>${CSS}</style><div class="ag-root"><div class="ag-menubar"><button type="button" class="ag-menubtn" data-act="ha-menu"><svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><path d="M3,6H21V8H3V6M3,11H21V13H3V11M3,16H21V18H3V16Z"/></svg><span class="ag-menudot"></span></button></div><div class="ag-content"></div><div class="ag-tabmini-wrap"><i class="ag-tabmini-bg" aria-hidden="true"></i><div class="ag-tabmini-slot"></div></div>
      <dialog class="ag-dlg" id="ag-code"></dialog><dialog class="ag-dlg" id="ag-rename"></dialog><dialog class="ag-dlg" id="ag-add"></dialog><dialog class="ag-dlg ag-wide" id="ag-accent"></dialog><dialog class="ag-dlg" id="ag-reset"></dialog><dialog class="ag-dlg" id="ag-delete"></dialog><dialog class="ag-dlg ag-cfdlg" id="ag-discard"></dialog><dialog class="ag-dlg" id="ag-view"></dialog>
      <dialog class="ag-dlg ag-wide" id="ag-presets"></dialog><dialog class="ag-dlg ag-wide" id="ag-papply"></dialog><dialog class="ag-dlg ag-wide" id="ag-rtlist"></dialog><dialog class="ag-dlg ag-wide" id="ag-bklist"></dialog><dialog class="ag-dlg ag-wide" id="ag-cslist"></dialog><dialog class="ag-dlg ag-wide ag-camdlg" id="ag-camlist"></dialog><dialog class="ag-dlg ag-wide ag-camdlg" id="ag-camadd"></dialog><dialog class="ag-dlg ag-wide ag-camdlg" id="ag-camedit"></dialog><dialog class="ag-dlg ag-wide ag-camdlg" id="ag-camlive"></dialog><dialog class="ag-dlg" id="ag-camtest"></dialog><dialog class="ag-camfull" id="ag-camfull"></dialog><dialog class="ag-dlg ag-wide" id="ag-codelist"></dialog><dialog class="ag-dlg ag-wide" id="ag-grouplist"></dialog><dialog class="ag-dlg ag-wide" id="ag-group"></dialog><dialog class="ag-dlg ag-wide ag-svdlg" id="ag-dlview"></dialog><dialog class="ag-dlg ag-sheetdlg" id="ag-sheet"></dialog>
      <dialog class="ag-dlg ag-wide" id="ag-ntex"></dialog><dialog class="ag-dlg ag-wide" id="ag-step"></dialog><dialog class="ag-dlg ag-wide" id="ag-xfer"></dialog><dialog class="ag-dlg ag-fulldlg" id="ag-testrun"></dialog><dialog class="ag-dlg ag-wide" id="ag-mon"></dialog><dialog class="ag-dlg ag-wide" id="ag-monstep"></dialog><dialog class="ag-dlg" id="ag-codes"></dialog><dialog class="ag-dlg ag-cfdlg" id="ag-confirm"></dialog><dialog class="ag-dlg ag-wide" id="ag-pick"></dialog><dialog class="ag-dlg ag-wide ag-svdlg" id="ag-sensor"></dialog><dialog class="ag-dlg ag-wide" id="ag-selftest"></dialog><dialog class="ag-dlg ag-wide" id="ag-stchecked"></dialog><dialog class="ag-dlg ag-wide" id="ag-hclist"></dialog><dialog class="ag-dlg ag-wide ag-svdlg" id="ag-hclog"></dialog><dialog class="ag-dlg ag-wide" id="ag-hcform"></dialog><dialog class="ag-dlg ag-cfdlg" id="ag-wzask"></dialog><dialog class="ag-dlg ag-wide" id="ag-ntkind"></dialog><dialog class="ag-dlg ag-wide" id="ag-wzpick"></dialog>
      <dialog class="ag-dlg ag-pl-dlg" id="ag-planedit"></dialog><dialog class="ag-dlg ag-pl-dlg" id="ag-pl3d"></dialog><dialog class="ag-dlg" id="ag-p3legend"></dialog><dialog class="ag-dlg ag-pl-dlg ag-rp-dlg" id="ag-replay"></dialog><dialog class="ag-dlg ag-wide" id="ag-plfloors"></dialog><dialog class="ag-dlg ag-wide" id="ag-plfloor"></dialog><dialog class="ag-dlg ag-wide" id="ag-plroom"></dialog><dialog class="ag-dlg" id="ag-plmark"></dialog><dialog class="ag-dlg" id="ag-senalias"></dialog></div>`;
    this._content = this._root.querySelector(".ag-content");
    this.toggleAttribute("own-head", this._ownHead);
    this._labelMenu();
    this._syncMenu();
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => { this._stickySync(); this._syncMini(true); }).observe(this._content);
    this._content.addEventListener("scroll", () => this._syncMini(), { passive: true });
    // Scrollt die Person selbst, gilt die Andockstelle eines Reiterwechsels nicht mehr (nie zurückspringen, _fitDockSpace)
    for (const type of ["touchstart", "wheel", "keydown", "pointerdown"]) this._content.addEventListener(type, () => (this._dockUntil = 0), { passive: true });
    // Angedockt bleibt angedockt (2.1.3): wird der Inhalt kürzer (anderer Unterreiter, weniger Einträge), kürzt der Browser die Scrollstelle. Noch vor
    // dem nächsten Bild (Mikroaufgabe nach dem Neuzeichnen oder dem Umschalten eines Bereichs, "hidden") bekommt der Inhalt unten Platz und die Stelle bleibt, wo die Reiter in der Leiste stecken.
    if (typeof MutationObserver !== "undefined") new MutationObserver(() => this._holdDock()).observe(this._content, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "class"] });
    // Gleitende Kapsel der Reiterleisten (seg.js, seit 1.171.0 gemeinsam mit der Karte fürs Dashboard)
    this._segHandle = installSeg(this, this._root);
    // Fenster am Computer verschieben und in der Grösse ändern (windows.js, 2.19.0, Wunsch des Nutzers 2026-12-15)
    this._winHandle = installWindows(this, this._root);
    // Wie auch immer der Code-Dialog schliesst (Abbrechen, Escape, Erfolg): Auswahl wieder nach dem echten Zustand
    this._root.getElementById("ag-code").addEventListener("close", () => this._renderTop(true));
    // Blatt von unten mit Escape oder Hintergrund geschlossen: Seitenblatt ebenfalls zu
    this._root.getElementById("ag-sheet").addEventListener("close", () => {
      if (this.sensors.detail && this.sensors.sheetAsDialog()) {
        this.sensors.detail = null;
        this.sensors.render();
      }
    });
    // Zuhörer an Fenster und Dokument enden mit dem Element (disconnectedCallback): sonst hielten sie ein entferntes Panel fest, und es fragte beim
    // Sichtbarwerden weiter den Server ab (Review 2026-12-14, PSHELL-5)
    this._life = new AbortController();
    const life = { signal: this._life.signal };
    // Beim Neuladen oder Schliessen der Seite mit offenen Änderungen warnt der Browser
    this.ownerDocument.defaultView.addEventListener("beforeunload", (ev) => {
      if ([this.sensors, this.systemUi, this.actions, this.notify].some((ui) => ui.dirtyCount() > 0) || this.planEdit.dirty()) {
        ev.preventDefault();
        ev.returnValue = "";
      }
    }, life);
    this._initDialogs();
    // Capture: Abbrechen und X fragen vor dem Verwerfen, bevor irgendein anderer Handler den Dialog schliesst
    this._root.addEventListener("click", (ev) => this._onDlgClick(ev), true);
    this._root.addEventListener("click", (ev) => this._onClick(ev));
    this._root.addEventListener("input", (ev) => this._onInput(ev));
    this._root.addEventListener("change", (ev) => this._onChange(ev));
    // Wählt man ein Feld mit Inhalt an, steht der Cursor nach dem letzten Zeichen (Vorgabe des Nutzers, 2026-11-16), nicht davor
    this._root.addEventListener("pointerdown", (ev) => { this._tapAt = Date.now(); this._tapEl = ev.target; }, true);
    this._root.addEventListener("focusin", (ev) => this._caretToEnd(ev.target));
    // Zoom-Feld unter dem Plan (Ansicht und Editor) am Handy über der Tastatur halten (1.187.1)
    this._root.addEventListener("focusin", (ev) => {
      const el = ev.target;
      if (el?.matches?.("[data-pv=zoom-value], [data-pe=zoom-value]")) keepAboveKeyboard(el, el.closest(".ag-pl-ctl"));
    });
    this._root.addEventListener("pointerdown", (ev) => {
      if (this.rowSort.onPointerDown(ev)) return; // Spalten im Fenster "Ansicht", Kameras
      this.planEdit.onPointerDown(ev);
      this.plan.onPointerDown(ev);
      this.sensors.onPointerDown(ev);
      if (this._tab === "config" && this._sub === "actions") this.actions.onPointerDown(ev);
    });
    this._root.addEventListener("keydown", (ev) => {
      // Im Fenster "3D-Modell bearbeiten" gelten nur seine Tasten, nie die des Plan-Editors darunter (Entf löschte sonst dort die Auswahl)
      if (ev.target?.closest?.("#ag-pl3d")) {
        this.plan3dEdit.onKeyDown(ev);
        return;
      }
      if (this.planEdit.onKeyDown(ev)) return;
      if (this.plan.onKeyDown(ev)) return;
      if (this.rowSort.onKeyDown(ev)) return;
      // Einrichtungsassistent: Escape fragt "Später?" (nur ohne offenes Fenster, das Escape selbst schliesst)
      if (ev.key === "Escape" && this.wizard.active && !this._root.querySelector("dialog[open]")) {
        ev.preventDefault();
        this.wizard.askLater();
        return;
      }
      // Ganze Fläche einer Kachel im Selbsttest ist ein Knopf (Wunsch des Nutzers 2026-11-30): Enter und Leertaste wie ein Tipp
      if ((ev.key === "Enter" || ev.key === " ") && ev.target?.classList?.contains("ag-st-tap")) {
        ev.preventDefault();
        ev.target.click();
        return;
      }
      if (this._tab === "config" && this._sub === "actions") this.actions.onKeyDown(ev);
    });
    this._root.addEventListener("keyup", (ev) => this.planEdit.onKeyUp(ev));
    this._root.addEventListener("pointerover", (ev) => this.plan.onPointerOver(ev));
    this._root.addEventListener("focusin", (ev) => this.actions.onFocus(ev.target, true));
    this._root.addEventListener("focusout", (ev) => this.actions.onFocus(ev.target, false));
    this._root.addEventListener("submit", (ev) => this._onSubmit(ev));
    const win = this.ownerDocument.defaultView;
    // Ziehen über mehrere Felder: Zuhörer am Fenster, nicht am Element (LEARNINGS)
    win.addEventListener("pointermove", (ev) => {
      this.rowSort.onPointerMove(ev);
      this.planEdit.onPointerMove(ev);
      this.plan.onPointerMove(ev);
      this.sensors.onPointerMove(ev);
      this.actions.onPointerMove(ev);
    }, life);
    const end = (ev) => {
      this.rowSort.onPointerEnd(ev);
      this.planEdit.onPointerEnd(ev);
      this.plan.onPointerEnd(ev);
      this.sensors.endPaint();
      this.actions.onPointerEnd();
    };
    win.addEventListener("pointerup", end, life);
    win.addEventListener("pointercancel", end, life);
    this.ownerDocument.addEventListener("visibilitychange", () => {
      if (this.ownerDocument.visibilityState === "visible") {
        this._backToOverviewIfAway();
        this._fetch();
        this.cameras.kick(); // Kamerabilder ruhen im Hintergrund (2.48.0)
        // Das Protokoll gleich mit (1.145.0): sein Takt stand, solange die App im Hintergrund war
        if (this._tab === "log") this.log.load();
        this._applyDeepLink();
      } else {
        this._markSeen();
      }
    }, life);
    // Das iframe wird beim Verlassen des Panels entfernt: dann gilt der letzte Zeitpunkt, an dem es sichtbar war
    win.addEventListener("pagehide", () => this._markSeen(), life);
    new ResizeObserver(() => {
      this._checkNarrow();
      this._checkSafeBottom();
      this._placePills(true);
    }).observe(this);
    this._checkNarrow(true);
    this._checkSafeBottom();
    this._homeAtStart();
    this._render();
    this._fetch();
    this._markSeen();
    this._poll = setInterval(() => {
      if (this.ownerDocument.visibilityState !== "hidden") {
        this._markSeen();
        this._fetch();
      }
    }, POLL_MS);
    this._tick = setInterval(() => this._updateCountdowns(), 1000);
    this.list.loadRemote(); // Spalten und Ansicht des Benutzers von Home Assistant
  }

  // Das Panel lebt so lange wie das iframe; wird es doch entfernt, laufen keine Zeitgeber und Beobachter weiter
  disconnectedCallback() {
    this._unwatchNotes();
    clearInterval(this._poll);
    clearInterval(this._tick);
    clearTimeout(this._toastTimer);
    clearTimeout(this._retryTimer);
    clearTimeout(this._softTimer);
    this._softTimer = 0;
    this.cameras.stop();
    // Home Assistant entfernt das Element in seinem Zuhörer an pagehide, bevor der des Panels läuft: "zuletzt gesehen" darum hier, bevor die
    // Zuhörer enden (Standardansicht nach AWAY_MS)
    this._markSeen();
    this._life?.abort();
    clearTimeout(this._wzWaveTimer);
    this._wzWaveTimer = null;
    window.cancelAnimationFrame(this._stickyRaf);
    this._stickyRO?.disconnect();
    this._segHandle?.stop();
    this._winHandle?.stop();
    this.log.stop();
  }

  // Unterer Sicherheitsabstand (1.189.1, Bildschirmfotos des Nutzers 2026-12-09: unter den Fusszeilen blieb am iPhone doppelt Platz frei). Im iframe-Panel
  // lassen neuere Versionen von Home Assistant das iframe über dem Home-Balken enden (hass-subpage: padding-bottom mit dem Abstand); dann hält das Panel den
  // Abstand nicht noch einmal frei (--ag-sb: 0px). Reicht das iframe bis an den unteren Rand (ältere Versionen, eigenes Fenster), bleibt
  // env(safe-area-inset-bottom). Nur Anzeige: jeder Fehler (anderes Fenster, kein Zugriff) lässt den Abstand, wie er ist. Der Umweg aus 1.189.2 (das iframe
  // über den Streifen verlängern) wirkte am iPhone nicht und ist seit 2.0.0 weg: das eigene Panel reicht offiziell bis an den Rand (handle_safe_area), seine
  // Abstände setzt das CSS aus --safe-area-inset-* (:host([own-head])).
  _checkSafeBottom() {
    if (this._ownHead) return;
    let held = false;
    try {
      const frame = window.frameElement;
      const top = window.parent;
      if (frame && top && top !== window) held = top.innerHeight - frame.getBoundingClientRect().bottom >= 1;
    } catch {
      held = false;
    }
    if (held) this.style.setProperty("--ag-sb", "0px");
    else this.style.removeProperty("--ag-sb");
  }

  _checkNarrow(initial = false) {
    const narrow = this.clientWidth > 0 && this.clientWidth < 600;
    // "medium" (1.26.0): Tablet im Querformat, Fenster mit Seitenleiste von HA. Die Optionen eines Sensors öffnen dort wie auf dem
    // Handy als Fenster mit eigenem Scrollen: neben der Tabelle (420 px) fehlt unter 1300 px der Platz, das Blatt läge über ihr.
    const medium = this.clientWidth > 0 && this.clientWidth < 1300;
    // "compact" (1.36.1): Handy und Tablet (iPad im Querformat, auch mit Seitenleiste): die Übersicht scrollt wie auf dem Handy, Kopfzeile und Karten
    // verschwinden, nur die Filter bleiben oben stehen. Ab etwa 14 Zoll (Panel 1200 px und breiter) bleibt alles wie am Computer.
    const compact = this.clientWidth > 0 && this.clientWidth < 1200;
    if (narrow === this.hasAttribute("narrow") && medium === this.hasAttribute("medium") && compact === this.hasAttribute("compact") && !initial) return;
    this.toggleAttribute("narrow", narrow);
    this.toggleAttribute("medium", medium);
    this.toggleAttribute("compact", compact);
    if (!initial) this._render();
  }

  _t(key, vars) {
    return translate(this._lang, key, vars);
  }

  _loadPref(key, fallback) {
    try {
      return localStorage.getItem(`alarmageddon.${key}`) || fallback;
    } catch {
      return fallback;
    }
  }

  // Wo der Benutzer zuletzt war (Reiter, Unterreiter, Auslöser der Aktionen) gilt nur AWAY_MS lang: wer danach zurückkommt, sieht die
  // Standardansicht (1.131.0). Gemerkt wird die Zeit, zu der das Panel zuletzt sichtbar war (Eigenschaft des Browsers, nicht des Servers).
  _awayLong() {
    const seen = Number(this._loadPref("seen", 0));
    return seen > 0 && Date.now() - seen > AWAY_MS;
  }

  _markSeen() {
    this._savePref("seen", String(Date.now()));
  }

  // Standardansicht (1.131.0, Wunsch des Nutzers 2026-12-03, Fenster "Ansicht"): war das Panel länger als AWAY_MS nicht zu sehen, kehrt es dorthin
  // zurück. "Letzte Seite merken" bleibt immer, wo es war. Ungespeicherte Änderungen, ein offenes Fenster und der Einrichtungsassistent gehen vor.
  _goHome(render) {
    const home = this.list.view.home || { mode: "keep", layout: "last" };
    if (home.mode === "keep") return;
    if ([this.sensors, this.systemUi, this.actions, this.notify].some((ui) => ui.dirtyCount() > 0)) return;
    if (this.wizard?.active || this._root.querySelector("dialog[open]")) return;
    const tab = home.mode === "log" ? "log" : "overview";
    let changed = this._tab !== tab || this._sub !== "sensors";
    this._tab = tab;
    this._sub = "sensors";
    this.actions.trigger = "away";
    for (const key of ["sub", "trigger"]) this._savePref(key, "");
    this._savePref("tab", tab);
    if (tab === "overview" && home.layout !== "last" && this.list.view.layout !== home.layout) {
      this.list.view.layout = home.layout;
      this.list._saveView();
      changed = true;
    }
    if (render && changed) this._render();
  }

  // Beim Start (das iframe wurde neu geladen): vor dem ersten Zeichnen
  _homeAtStart() {
    const away = this._awayAtStart;
    this._awayAtStart = false;
    if (away) this._goHome(false);
  }

  // Panel blieb offen (Handy im Hintergrund) und ist nach längerer Zeit wieder da
  _backToOverviewIfAway() {
    const away = this._awayLong();
    this._markSeen();
    if (away) this._goHome(true);
  }

  _savePref(key, value) {
    try {
      localStorage.setItem(`alarmageddon.${key}`, value);
    } catch {
      /* privater Modus: nur für diese Sitzung */
    }
  }

  // ----- Daten -----

  // Batterieprognose getrennt: der Verlauf kann dauern, die Liste soll nicht warten. Höchstens einmal pro Stunde.
  async _fetchForecast() {
    if (this._forecastAt && Date.now() - this._forecastAt < 3600e3) return;
    this._forecastAt = Date.now();
    try {
      const res = await this._hass.callWS({ type: "alarmageddon/battery_forecast" });
      this._forecast = res?.forecast || {};
      if (this._tab === "overview" && this._view) this._renderView(false);
    } catch {
      this._forecastAt = 0; // nächster Abruf versucht es wieder; ohne Prognose bleibt die Spalte leer
    }
  }

  // `full` (1.141.1): ohne die Revisionen der Pläne fragen, der Server schickt alle Stockwerke (die Wiederholung, wenn das Zusammensetzen scheiterte)
  async _fetch(full = false) {
    if (!this._hass) return;
    const seq = ++this._fetchSeq;
    let timer = 0;
    try {
      // Pläne, die das Panel schon hat (1.141.0): der Server schickt die Stockwerke einer Anlage nur, wenn sich ihre Revision geändert hat. Gemerkt
      // wird der Stand, mit dem gefragt wurde: nur er passt zu den Revisionen der Frage, auch wenn sich _data inzwischen ändert (Speichern des Plans)
      const known = !full && this._data?.plans?.tag ? this._data.plans : null;
      const planRevs = known ? Object.fromEntries(Object.entries(known.systems || {}).filter(([, p]) => Array.isArray(p?.floors)).map(([id, p]) => [id, p.rev])) : null;
      // Eine Abfrage kann auch nie antworten (LEARNINGS): nach WS_TIMEOUT_MS gilt sie als Verbindungsfehler
      const data = await Promise.race([
        this._hass.callWS({ type: "alarmageddon/data", ...(planRevs ? { plan_revs: planRevs, plan_tag: known.tag } : {}) }),
        new Promise((_ok, fail) => (timer = setTimeout(() => fail(new Error("timeout")), WS_TIMEOUT_MS))),
      ]);
      clearTimeout(timer);
      // Nie eine ältere Antwort über eine neuere legen (LEARNINGS)
      if (seq !== this._fetchSeq) return;
      // Fehlende Stockwerke aus dem gemerkten Stand derselben Revision; passt etwas nicht (kommt nur bei einem Fehler vor), gleich alles neu holen
      if (!mergePlans(known, data.plans)) {
        if (known && this._data?.plans === known) this._data.plans = { ...known, tag: null };
        // Die Wiederholung abwarten (1.141.1, Code-Review): wer _fetch abwartet (planEdit.reload, Speichern), rechnet danach mit den neuen Daten; bis
        // dahin kehrte _fetch sofort zurück und der Editor nahm den alten Plan als Grundlage (das nächste Speichern scheiterte wieder am Konflikt).
        // Nur einmal und ohne Revisionen: passt auch die ganze Antwort nicht, bleiben die bisherigen Daten (der Takt fragt wieder), nie eine Schleife
        if (!full) return this._fetch(true);
        return;
      }
      // Ein Abruf, der vor dem Speichern des Plans losging, kommt danach an: die Prüfung der Reihenfolge oben kennt das Speichern nicht. Ein Plan mit
      // älterer Revision ersetzt nie einen neueren (sonst sprang ein offener Editor auf den alten Stand zurück und verwarf, was danach geändert wurde)
      const cur = this._data?.plans;
      if (cur?.tag && cur.tag === data.plans?.tag) {
        for (const [id, p] of Object.entries(data.plans.systems || {})) {
          const had = cur.systems?.[id];
          if (had && Array.isArray(had.floors) && Number(had.rev) > Number(p?.rev)) data.plans.systems[id] = had;
        }
      }
      // Während HA eine Anlage neu lädt (nach dem Speichern), fehlt sie kurz in der Antwort: die letzten Daten behalten, Ladeanzeige,
      // nicht "Noch keine Alarmanlage" zeigen
      const old = this._data?.systems || [];
      // Ebenso die gewählte Anlage und die des Einrichtungsassistenten, auch ohne Warten auf das Neuladen (2.18.0, Meldung des Nutzers 2026-12-15):
      // nach "Code hinzufügen" lädt der Server die Anlage neu; bis dahin wählte das Panel die erste andere Anlage und der Assistent schloss sich.
      // Kurz (REKEEP_TRIES Abrufe), danach gilt sie als entfernt; nie nach "Anlage löschen" (_deleted)
      const keep = new Set([this._wait?.entryId, this._sel, this.wizard?.active ? this.wizard.entry : null].filter(Boolean));
      let missing = old.filter((o) => keep.has(o.entry_id) && !data.systems.some((s) => s.entry_id === o.entry_id));
      if (missing.length && !this._wait) {
        if (this._deleted || (this._keepTries = (this._keepTries || 0) + 1) > REKEEP_TRIES) missing = [];
        else setTimeout(() => this._fetch(), REKEEP_MS);
      } else if (!missing.length) this._keepTries = 0;
      if (missing.length) data.systems = [...data.systems, ...missing].sort((a, b) => a.title.toLowerCase().localeCompare(b.title.toLowerCase()));
      if (!data.systems.length && old.length && !this._deleted && (this._emptyTries = (this._emptyTries || 0) + 1) <= 30) {
        this._busy(true);
        setTimeout(() => this._fetch(), 1000);
        return;
      }
      this._emptyTries = 0;
      this._deleted = false;
      // Wieder verbunden: eine noch geplante Wiederholung ist überflüssig
      clearTimeout(this._retryTimer);
      this._retryTimer = 0;
      if (!this._wait) this._busy(false);
      // Entwürfe ohne Änderung des Nutzers, gemessen an den bisherigen Daten (1.91.0): bis 1.90.0 wurde nur mit den neuen Daten verglichen. Hatte
      // der Server etwas geändert (eigene Werte über die Voreinstellungen zurückgesetzt, ein anderes Gerät gespeichert), wich der unberührte Entwurf
      // davon ab, stand als "N Änderungen" da und hätte mit dem nächsten Speichern die alten Werte zurückgeschrieben.
      const drafts = [this.sensors, this.systemUi, this.actions, this.notify];
      const oldPlans = this._data?.plans;
      const untouched = new Set(drafts.filter((ui) => !ui.pinned?.() && !ui.dirtyCount()));
      // Stand der gewählten Anlage vor und nach dem Abruf: hat ihn der Server geändert (anderes Gerät, Zurücksetzen), gelten gemerkte Stände von
      // Rückgängig und Wiederholen ohne offenen Entwurf nicht mehr; "Wiederholen" holte sonst einen Entwurf vor der fremden Änderung zurück und
      // schriebe ihn beim Speichern darüber (Review 2026-12-14, PCONF-13)
      // Nur die gespeicherten Listen, aus denen die Entwürfe entstehen (Laufzeitfelder wie ein laufender Ablauf ändern sich bei fast jedem Abruf)
      const DRAFT_KEYS = ["workflows", "workflows_after", "workflows_armed", "workflows_arming", "workflows_disarmed", "workflows_entry", "workflows_report", "workflow_end", "event_notify", "monitors"];
      const sysSig = (d) => { const x = (d?.systems || []).find((y) => y.entry_id === this._sel); return JSON.stringify(x ? DRAFT_KEYS.map((k) => x[k] ?? null) : null); };
      const sysChanged = this._data && sysSig(this._data) !== sysSig(data);
      this._data = data;
      // "Ohne offenen Entwurf" heisst ohne Änderung: der Entwurf kann dem gespeicherten Stand gleichen (Rückgängig bis zum Anfang)
      if (sysChanged) for (const ui of [this.actions, this.actions?.mon]) if (ui && !(ui.dirtyCount ? ui.dirtyCount() : ui.draft)) ui._clearUndo?.();
      this.planEdit.onData(oldPlans); // ein offener Entwurf des Plans: unberührt folgt er dem Server, sonst meldet er den Konflikt (1.91.0)
      this._connError = false;
      this._fetchFails = 0;
      if (!this._systems().some((s) => s.entry_id === this._sel)) this._sel = this._systems()[0]?.entry_id || null;
      if (!this.systemUi?.accPick) this._applyAccent(); // die Farbe der Anlage kann sich auch an anderer Stelle geändert haben (nie über die offene Vorschau)
      for (const ui of drafts) if (!ui.pinned?.() && (untouched.has(ui) || !ui.dirtyCount())) ui.draft = null;
      [this._sig, this._softSig] = this._stateSigs();
      this._fetchForecast();
      this.selftest.render(); // offenes Fenster des Selbsttests mit den neuen Befunden
      this.healthcheck.renderList(); // und das Fenster der Lebenszeichen mit dem letzten Ergebnis
      this.groups.refresh(); // und das Fenster der Empfängergruppen
      this.groups.syncRun(); // und der offene Verlauf der Empfangsprüfung (auch bei einer Prüfung nach Zeitplan)
      rememberLang(data.display?.language);
      this._syncLang();
      // Erstes Laden: alles; danach nur die Ansicht, damit Suchfeld und Fokus bleiben
      if (!this._loaded || !this._view) {
        this._loaded = true;
        this._render();
        this._applyDeepLink();
      } else if (!this.sensors.paint) {
        this._renderView(false);
      }
      // Einrichtungsassistent (1.69.0): einmal je Anlage, für die er fällig ist
      this.wizard.maybeOpen();
    } catch (err) {
      clearTimeout(timer);
      if (seq !== this._fetchSeq) return;
      if (isConnectionError(err) || String(err?.message) === "timeout") {
        if (!this._connError) this._toast(this._t("errConnection"));
        this._connError = true;
        // Immer nur eine geplante Wiederholung (1.63.0, Code-Review). Bis 1.62.0 plante jede gescheiterte Abfrage eine eigene: ohne Verbindung
        // scheitert callWS sofort, und jede Abfrage des Takts (alle 30 s) und jeder Wechsel der Sichtbarkeit begann eine weitere Kette. Nach einer
        // Stunde Ausfall liefen so rund 120 Ketten, und bei der Rückkehr der Verbindung kamen alle Abfragen zugleich beim Server an.
        clearTimeout(this._retryTimer);
        this._retryTimer = setTimeout(() => {
          this._retryTimer = 0;
          this._fetch();
        }, 5000);
      } else if ((this._fetchFails = (this._fetchFails || 0) + 1) < 2) {
        // Ein einzelner unbekannter Fehler direkt nach dem Wiederöffnen der App (Verbindung noch im Aufbau) zeigt keine Meldung: einmal still
        // wiederholen, erst der zweite Fehler hintereinander wird gezeigt (1.95.0, Meldung des Nutzers 2026-11-28)
        clearTimeout(this._retryTimer);
        this._retryTimer = setTimeout(() => {
          this._retryTimer = 0;
          this._fetch();
        }, 3000);
      } else {
        this._toast(this._t("errGeneric", { message: errText(err) }));
      }
    }
  }

  // Tipp auf eine Alarmmeldung führt auf /alarmageddon?view=log: das Protokoll mit dem laufenden Alarm. Der Parameter wird danach
  // entfernt, damit die nächste Meldung wieder neu auslöst.
  _applyDeepLink() {
    try {
      const w = window.parent;
      const view = new URLSearchParams(w.location.search).get("view");
      if (!view) return;
      w.history.replaceState(w.history.state, "", w.location.pathname);
      // Meldung eines HealthCheck-Dienstes (1.68.0): die Liste der Dienste
      if (view === "healthcheck" && this._systems().length) return this.openPlace("healthcheck");
      if (view === "log" && this._systems().length) {
        this.log.touched = false;
        this.log.expandFirst = true; // der neueste Alarm ist aufgeklappt, auch wenn er inzwischen beendet ist
        this.log.reveal = "newest"; // und zu sehen, auch wenn er vor dem gewählten Zeitraum liegt (1.91.0)
        this._tab = "log";
        this._savePref("tab", "log");
        this._render();
      }
    } catch {
      /* ausserhalb von HA */
    }
  }

  // Ladeanzeige über dem gedimmten Inhalt (Device Panel): beim Neuladen einer Anlage nach dem Speichern
  _busy(on, blur = false) {
    const root = this._root.querySelector(".ag-root");
    if (!root || root.classList.contains("ag-ldwrap") === on) return;
    root.classList.toggle("ag-ldwrap", on);
    // Beim Scharf-/Deaktivieren verschwimmt der Hintergrund leicht, statt nur zu dimmen
    root.classList.toggle("ag-ldblur", on && blur);
    root.querySelector(":scope > .ag-ld")?.remove();
    if (on) {
      root.insertAdjacentHTML("beforeend", loaderHtml(this._t("loading")));
      loaderStart(this._root, this);
    }
  }

  // Nach dem Speichern lädt HA die Anlage neu. Bis die neue Kennung (instance) da ist, zeigt das Panel die Ladeanzeige und die alten Daten.
  async _reloadWait(entryId = this._sel) {
    const mine = { entryId, before: this._system(entryId)?.instance, until: Date.now() + 25000 };
    this._wait = mine;
    this._busy(true);
    while (this._wait === mine && Date.now() < mine.until) {
      await new Promise((ok) => setTimeout(ok, 700));
      if (this._wait !== mine) return;
      await this._fetch();
      const now = this._system(entryId)?.instance;
      if (now && now !== mine.before) break;
    }
    if (this._wait === mine) {
      this._wait = null;
      this._busy(false);
    }
  }

  _systems() {
    return this._data?.systems || [];
  }

  _system(entryId = this._sel) {
    return this._systems().find((s) => s.entry_id === entryId) || null;
  }

  _sensor(entityId) {
    return this._data?.sensors?.[entityId] || this._candidates?.[entityId] || { name: entityId, missing: true };
  }

  // Sensoren, die das Panel kennt: die der Anlagen (aus jeder Abfrage) und, sobald geholt, die Kandidaten für "Sensoren hinzufügen"
  _known() {
    if (this._knownFor?.[0] !== this._data || this._knownFor[1] !== this._candidates) {
      this._knownFor = [this._data, this._candidates];
      this._knownAll = { ...(this._candidates || {}), ...(this._data?.sensors || {}) };
    }
    return this._knownAll;
  }

  // Kandidaten für "Sensoren hinzufügen": erst auf Abruf (1.60.0). Die Übersicht braucht nur die gewählten Sensoren; die Liste aller
  // passenden Sensoren des Hauses ist gross (mit Überwachung jede Temperatur) und ging bis 1.59.0 mit jeder Abfrage mit.
  async _loadCandidates() {
    const res = await this._hass.callWS({ type: "alarmageddon/sensor_candidates" });
    this._candidates = res?.sensors || {};
    return this._candidates;
  }

  _state(entityId) {
    return this._hass?.states?.[entityId];
  }

  // Name eines Sensors überall gleich: der eigene Name der Entität vom Server (devices.display_name), ohne den Namen des Geräts davor;
  // nur ohne Angabe des Servers (Entität nicht in der Anlage, Daten noch nicht da) der Anzeigename von Home Assistant
  _name(entityId) {
    if (isCamera(entityId)) return this.cameras.name(entityId);
    const info = this._data?.sensors?.[entityId] || this._candidates?.[entityId];
    if (info && !info.missing && info.name) return info.name;
    return this._state(entityId)?.attributes?.friendly_name || entityId;
  }

  // Anzeigenamen (1.126.0): `_name` ist, was das Panel zeigt (der Server setzt dort mit eingeschaltetem Schalter den Anzeigenamen ein);
  // `_realName` ist immer der Name des Sensors (Titel, Vorbelegung), `_alias` der Anzeigename unabhängig vom Schalter (der Plan zeigt ihn immer)
  _realName(entityId) {
    if (isCamera(entityId)) return this.cameras.real(entityId);
    const info = this._data?.sensors?.[entityId] || this._candidates?.[entityId];
    return (info && !info.missing && info.sensor_name) || this._name(entityId);
  }

  _alias(entityId) {
    if (isCamera(entityId)) return this.cameras.alias(entityId);
    const info = this._data?.sensors?.[entityId] || this._candidates?.[entityId];
    return (info && info.alias) || "";
  }

  // Schwelle "Batterie schwach" aus den Benachrichtigungen (global), damit Liste, Kachel und Meldung übereinstimmen
  _lowBattery() {
    return this._data?.notify?.battery_threshold ?? LOW_BATTERY;
  }

  // Glaubwürdiger Stand (1.188.0): ein Messfehler färbt nichts orange, solange der Server ihn nicht bestätigt hat
  _battery(entityId) {
    const bat = this._sensor(entityId).battery;
    const v = credibleBattery(bat ? Number(this._state(bat)?.state) : NaN, Number(this._data?.battery_levels?.[bat] ?? NaN));
    return Number.isFinite(v) ? Math.round(v) : null;
  }

  // Die Sensoren, die eine Ansicht zeigt: die der Anlagen (Zonen, Liste der Konfiguration, eigene Werte, Überwachung) und die im Entwurf
  // der Konfiguration neu gewählten. Nicht die Kandidaten: die Antwort des Servers nennt jeden passenden Sensor des Hauses (für "Sensoren
  // hinzufügen"), mit eingeschalteter Überwachung auch jede Temperatur. Bis 1.59.0 löste jede Änderung eines solchen Sensors, der nirgends
  // zu sehen ist, einen Neuaufbau der Liste aus (1.60.0).
  _shownSensors() {
    const draft = this.sensors?.draft || null;
    const picked = draft ? (draft.sensors?.size || 0) + (draft.monitorSensors?.size || 0) + (draft.locks?.size || 0) : -1;
    if (this._shownFor?.[0] === this._data && this._shownFor[1] === draft && this._shownFor[2] === picked) return this._shown;
    const ids = new Set();
    for (const s of this._systems()) {
      for (const list of [...Object.values(s.zones || {}), s.sensors, s.monitor_sensors, s.locks, s.entry_sensors, Object.keys(s.sensor_options || {})]) for (const id of list || []) ids.add(id);
      for (const per of Object.values(s.sensor_modes || {})) for (const id of Object.keys(per || {})) ids.add(id);
      for (const active of Object.values(s.monitor_active || {})) if (active?.entity_id) ids.add(active.entity_id);
    }
    for (const id of draft?.sensors || []) ids.add(id);
    for (const id of draft?.monitorSensors || []) ids.add(id);
    for (const id of draft?.locks || []) ids.add(id);
    this._shownFor = [this._data, draft, picked];
    this._shown = [...ids];
    return this._shown;
  }

  // Was die Ansichten zeigen, in zwei Teilen: [Zustände der Anlagen und der Sensoren, Messwerte mit Batterie und Empfang]. Der erste Teil
  // wird sofort gezeichnet, der zweite gesammelt (set hass).
  _stateSigs() {
    const hard = [];
    const soft = [];
    for (const s of this._systems()) {
      const st = this._state(s.entity_id);
      hard.push(st ? `${st.state}|${st.attributes.changed_by}|${st.attributes.deadline}|${st.attributes.triggered_by}|${st.attributes.armed_at}|${st.attributes.armed_by}` : "-");
    }
    const sensors = this._data?.sensors || {};
    for (const id of this._shownSensors()) {
      const info = sensors[id] || {};
      const st = this._state(id);
      // Ein Messwert ist nur da oder nicht da (sofort); sein Wert gehört zum zweiten Teil
      if (info.kind === "value") {
        hard.push(st && !GONE.has(st.state) ? "+" : "-");
        soft.push(st?.state ?? "-");
      } else hard.push(st ? `${st.state}|${st.last_changed}` : "-");
      if (info.battery) soft.push(this._state(info.battery)?.state ?? "-");
      if (info.signal_live) soft.push(info.signal_live.value ?? "-");
      else if (info.signal) soft.push(this._state(info.signal)?.state ?? "-");
    }
    return [hard.join(","), soft.join(",")];
  }

  // ----- Darstellung -----

  // Nur ersetzen, wenn sich der Text geändert hat; nie mit innerHTML vergleichen (LEARNINGS)
  // Fenster (2.12.1, Meldung des Nutzers 2026-12-12): getippte Werte ändern nur das Feld, nie das gemerkte HTML. Wurde ein Fenster mit
  // demselben HTML wieder geöffnet (Aktion im Modus "Abwesend" geändert, dann dieselbe Aktion in "Anwesend" geöffnet), blieb der getippte
  // Wert des vorigen Öffnens im Feld stehen, obwohl der Entwurf etwas anderes hatte, und "Übernehmen" schrieb ihn in den falschen Modus.
  // Darum vergisst jedes Fenster beim Schliessen sein gemerktes HTML: geöffnet wird immer frisch gezeichnet.
  _setHtml(el, html) {
    if (el?.tagName === "DIALOG" && !el._agForget) {
      el._agForget = true;
      el.addEventListener("close", () => !el.open && this._lastHtml.delete(el)); // gleich wieder geöffnet: das neue HTML bleibt gemerkt
    }
    if (!el || this._lastHtml.get(el) === html) return;
    this._lastHtml.set(el, html);
    if (el.tagName === "DIALOG") {
      // Fenster neu zeichnen (Schalter, Auswahl): Scrollposition des Inhalts und der Listen darin bleibt
      const spots = [...el.querySelectorAll(".ag-dlg-body, .ag-elist, .ag-step-ed")].map((n, i) => [n.className, i, n.scrollTop]);
      el.innerHTML = html;
      for (const [cls, i, top] of spots) {
        const n = [...el.querySelectorAll(".ag-dlg-body, .ag-elist, .ag-step-ed")][i];
        if (n && n.className === cls) n.scrollTop = top;
      }
      return;
    }
    this._keepScroll(() => (el.innerHTML = html));
  }

  // Beim Neuzeichnen darf die Ansicht nie nach oben springen: Der Inhalt wird kurz leer, der Browser kürzt dabei die Scrollposition.
  // Darum die Position vorher merken und danach (und im nächsten Bild, wenn Schriften und Bilder gesetzt sind) wiederherstellen.
  // Nur innerhalb derselben Ansicht (Reiter, Unterreiter, Anlage); ein Wechsel beginnt oben.
  _keepScroll(fn) {
    const c = this._content;
    if (!c) return fn();
    const key = `${this._tab}|${this._sub}|${this._sel}|${this.wizard?.active ? this.wizard.step : ""}`;
    const same = key === this._scrollKey;
    this._scrollKey = key;
    const top = c.scrollTop;
    const result = fn();
    if (same && top) {
      c.scrollTop = top;
      window.requestAnimationFrame(() => {
        if (Math.abs(c.scrollTop - top) > 1 && c.scrollHeight - c.clientHeight >= top) c.scrollTop = top;
      });
    }
    return result;
  }

  // Einrichtungsassistent am Computer als Fenster (1.89.0, Wünsche des Nutzers 2026-11-25): deckt das ganze Panel ab, vom Panel ist dahinter nichts zu
  // sehen; auf grossen Bildschirmen wie das Panel mittig (dieselbe Breite, höchstens 1680 px). Das Fenster hat einen eigenen Scrollbereich; solange es
  // offen ist, ist dieser der Inhalt (_content), in den der Assistent wie bisher zeichnet. Der Inhalt des Panels dahinter ist leer und "inert": nichts
  // darin lässt sich mit der Tastatur erreichen, und kein Element steht doppelt im Dokument (dieselben Schalter und Felder wie im Assistenten).
  // Nach dem Schliessen zeichnet _render ihn neu.
  _wizardPopup(on) {
    const root = this._root.querySelector(".ag-root");
    const pop = root?.querySelector(":scope > .ag-wzpop");
    if (on && !pop) {
      root.insertAdjacentHTML("beforeend", `<div class="ag-wzpop" role="dialog" aria-modal="true" aria-label="${esc(this._t("wzTitle"))}"><div class="ag-content ag-wzc"></div></div>`);
      this._mainContent = this._content;
      this._lastHtml.delete(this._mainContent);
      this._mainContent.innerHTML = "";
      this._mainContent.inert = true;
      this._content = root.querySelector(":scope > .ag-wzpop > .ag-content");
      this._scrollKey = null;
      if (typeof ResizeObserver !== "undefined") {
        this._wzRO = new ResizeObserver(() => this._stickySync());
        this._wzRO.observe(this._content);
      }
    } else if (!on && pop) {
      this._wzRO?.disconnect(); // je Öffnen ein Beobachter: der alte endet mit dem Fenster
      this._wzRO = null;
      pop.remove();
      this._content = this._mainContent || root.querySelector(":scope > .ag-content");
      this._content.inert = false;
      this._mainContent = null;
      this._scrollKey = null;
    }
  }

  // `icon`: ein Symbol oder mehrere nebeneinander (Liste von Namen)
  _segHtml(name, items, current, attr = "data-act", cls = "") {
    return `<div class="ag-seg ${cls}" role="tablist" data-seg="${name}">${items
      .map(([key, label, icon]) => `<button role="tab" ${attr}="${key}" class="${current === key ? "on" : ""}" aria-selected="${current === key}">${icon ? [icon].flat().map((i) => ic(i, 20)).join("") : ""}<span>${esc(label)}</span></button>`)
      .join("")}</div>`;
  }

  // Akzentfarbe der gewählten Anlage (1.75.0): überschreibt --ag-primary am Panel; "ha" lässt die Farbe des Themes gelten
  // Die gewählte Anlage und ihre Akzentfarbe gehören zusammen (1.99.1, Meldungen des Nutzers 2026-11-29: nach dem Wechsel im Auswahlfeld und nach dem
  // Löschen einer Anlage blieb die Farbe der vorigen stehen, bis ein Neuzeichnen sie nachholte). Darum setzt jede Zuweisung von `_sel` die Farbe
  // mit, an jeder Stelle, nie von Hand je Fall.
  get _sel() {
    return this._selValue;
  }

  set _sel(value) {
    const changed = this._selValue !== value;
    this._selValue = value;
    if (changed) this._applyAccent();
  }

  _applyAccent(key = this._system()?.accent) {
    const hex = accentColor(key);
    if (hex) this.style.setProperty("--ag-primary", hex);
    else this.style.removeProperty("--ag-primary");
    // Bewegung auf dem Plan in der Akzentfarbe (1.136.0); die Farbe des Themes ist erst nach dem Zeichnen bekannt, darum über eine Probe gelesen
    try {
      const probe = document.createElement("span");
      probe.style.color = "var(--ag-primary)";
      probe.style.display = "none";
      this._root.appendChild(probe);
      const rgb = getComputedStyle(probe).color;
      probe.remove();
      this.style.setProperty("--ag-motion", motionColor(rgb));
    } catch (_e) {
      this.style.setProperty("--ag-motion", MOTION_FALLBACK);
    }
  }

  _render() {
    if (!this._content) return;
    this._applyAccent();
    // Am Computer als Fenster über dem Panel (1.89.0); auf dem Handy wie bisher an Stelle des Inhalts
    this._wizardPopup(this.wizard.active && !this.hasAttribute("narrow"));
    // Einrichtungsassistent (1.69.0): eigenes Gerüst statt Kopf und Reitern; die eingebetteten Ansichten zeichnen in seinen Platz (_view)
    this._content.classList.toggle("ag-wzc", this.wizard.active);
    if (!this._dockHold) this._dockTop = 0; // die Andockstelle gilt nur angedockt oder für den Wechsel über die Kopfreiter (_dockTo)
    this._renderMini();
    if (this.wizard.active) {
      this._lastHtml.delete(this._content);
      this._keepScroll(() => (this._content.innerHTML = this.wizard.frameHtml()));
      this._view = this._content.querySelector(".ag-wz-slot");
      this._renderView(true);
      return;
    }
    const narrow = this.hasAttribute("narrow");
    const tabs = this._segHtml("tabs", [
      // Symbol und Text auf jedem Gerät (1.13.1, Wunsch des Nutzers): am Computer links vom Text, auf dem Handy darüber (mit kurzem Text)
      ["overview", this._t(narrow ? "tabOverviewShort" : "tabOverview"), "shieldHome"],
      ["log", this._t(narrow ? "tabLogShort" : "tabLog"), "groups"],
      ["config", this._t(narrow ? "tabConfigShort" : "tabConfig"), "cog"],
    ], this._tab, "data-tab", "ag-tabs");
    this._lastHtml.delete(this._content);
    this._keepScroll(() => (this._content.innerHTML = `<div class="ag-head ag-head-cfg"><img class="ag-logo" src="/alarmageddon_icon.png" alt="" width="40" height="40" onerror="this.remove()"><div class="ag-headsys"></div>${tabs}</div><div class="ag-view"></div>`));
    this._view = this._content.querySelector(".ag-view");
    const logo = this._content.querySelector(".ag-logo");
    logo?.addEventListener("load", () => this._stickySync());
    // Easter Egg (1.20.0): dreimal rasch aufs Logo tippen, es zoomt in die Mitte und zeigt die Version
    let taps = 0, timer = 0;
    logo?.addEventListener("click", () => {
      clearTimeout(timer);
      if (++taps >= 3) { taps = 0; this._openEgg(logo); } else timer = setTimeout(() => (taps = 0), 600);
    });
    this._view.style.display = "contents";
    this._renderView(true);
  }

  // Stand eines Entwurfs als Text (Mengen sortiert): damit lässt sich "seit dem Speichern unverändert" erkennen
  _draftSig(ui) {
    return JSON.stringify(ui.draft ?? null, (_k, v) => (v instanceof Set ? [...v].sort() : v));
  }

  // Nach einem erfolgreichen Speichern rufen die Seiten das auf: der gespeicherte Stand gilt sofort als sauber, auch wenn die
  // neuen Daten erst nach dem Neuladen der Anlage ankommen. Jede weitere Änderung am Entwurf macht ihn wieder "ungespeichert".
  _markSaved(ui) {
    ui._savedSig = this._draftSig(ui);
    this._renderDots();
  }

  _isSaved(ui) {
    return ui._savedSig !== undefined && ui._savedSig === this._draftSig(ui);
  }

  // Oranger Punkt = ungespeicherte Änderung, überall gleich: am Reiter "Konfiguration", am Unterreiter und am Reiter des Modus.
  // Er verschwindet sofort mit dem Speichern (_markSaved) und kommt mit der nächsten Änderung zurück. Eigene Werte sind blau
  // markiert, nie orange.
  _renderDots() {
    const uis = { sensors: this.sensors, actions: this.actions, notify: this.notify, system: this.systemUi };
    let anyEdit = false;
    const marks = [];
    for (const [sub, ui] of Object.entries(uis)) {
      const edit = ui.dirtyCount() > 0 && !this._isSaved(ui);
      if (edit && sub === this._sub) for (const [attr, key] of ui.dirtyTabs?.() || []) marks.push(`[${attr}="${key}"]`);
      anyEdit ||= edit;
      const el = this._root.querySelector(`[data-sub="${sub}"]`);
      el?.classList.toggle("has-edit", edit);
      if (edit && el) el.title = this._t("unsavedTab");
      else el?.removeAttribute("title");
    }
    // Am grossen Reiter und an dem in der Kopfleiste (2.31.0: angedockt fehlte der Punkt, die grossen Reiter sind dann verborgen)
    let moved = false;
    for (const cfg of this._root.querySelectorAll('[data-tab="config"]')) {
      moved ||= cfg.classList.contains("has-dot") !== anyEdit;
      cfg.classList.toggle("has-dot", anyEdit);
      cfg.classList.toggle("has-edit", anyEdit);
    }
    // Erscheint der Punkt, während die Reiter halb in der Leiste stecken, setzt ihn erst das Einsaugen an die Ecke seines Felds (ohne Scrollen
    // stünde er sonst an seinem Platz in der Leiste, über den noch grossen Reitern). Nie angedockt (dort sitzt er schon richtig) und nie sofort:
    // _renderDots läuft mitten im Neuzeichnen, der Inhalt ist dann kurz leer und die Scrollstelle 0; das Einsaugen löste die angedockten Reiter
    if (moved && !this._dockHold && !this._dotSync && this._root.querySelector(".ag-tabmini-wrap.on")) {
      this._dotSync = requestAnimationFrame(() => {
        this._dotSync = 0;
        if (!this._dockHold) this._syncMini();
      });
    }
    // Reiter der Modi auf der offenen Seite: Punkt genau dort, wo etwas ungespeichert ist
    // Nur die Reiterleisten der Modi (die Unterreiter sind oben schon gesetzt und dürfen hier nicht wieder gelöscht werden)
    const modeTabs = '[data-seg="sen-mode"] > button, [data-seg="wf-trigger"] > button, [data-seg="nt-mode"] > button, [data-seg="sys-scope"] > button, [data-seg="sys-rascope"] > button';
    for (const el of this._view?.querySelectorAll(modeTabs) || []) el.classList.toggle("has-edit", marks.some((sel) => el.matches(sel)));
  }

  _renderView(full) {
    if (!this._view || !this._data) return this._placePills();
    this._fillHeadSys();
    if (!this._systems().length && this._tab !== "config") {
      this._setHtml(this._view, this._emptyHtml());
      return;
    }
    if (this._tab !== "log") this.log.stop();
    if (this.wizard.active) {
      this.wizard.render(full);
      this._placePills();
      this._renderDots();
      return;
    }
    if (this._tab === "config") this._renderConfig(full);
    else if (this._tab === "log") this._renderLogTab(full);
    else this._renderOverview(full);
    this._placePills();
    this._renderDots();
  }

  // Bei Zustandsänderungen in HA: nur die Teile, die Live-Werte zeigen
  _renderLive() {
    if (this.wizard.active) {
      this.wizard.renderLive();
      this._renderDots();
      return;
    }
    if (this._tab === "overview") {
      this._renderTop();
      this._renderList();
    } else if (this._tab === "log") {
      this.log.load(); // ein neuer Zustand (Alarm, Quittieren) gehört in die Zeitachse
    } else if (this._sub === "sensors") {
      this.sensors.render();
    }
    this._renderDots();
  }

  _emptyHtml() {
    return `<div class="ag-card ag-empty">${ic("shieldHome", 36)}<h2>${esc(this._t("emptyTitle"))}</h2><p class="ag-t2" style="margin:0">${esc(this._t("emptyText"))}</p>
      <button class="ag-btn primary" data-act="add">${ic("plus")}${esc(this._t("emptyButton"))}</button></div>`;
  }

  // Protokoll am Computer (1.133.0, Meldung des Nutzers): die drei Reiter darunter sind genau so breit wie die Hauptreiter darüber und liegen
  // Reiter für Reiter in ihrer Flucht. Beide Leisten sind Raster mit gleich breiten Spalten; es genügt, der unteren die Breite der oberen zu geben.
  // Am Handy füllen beide ohnehin die Zeile.
  _alignLogTabs() {
    const seg = this._root.querySelector(".ag-log-seg");
    if (!seg) return;
    const tabs = this._root.querySelector(".ag-tabs");
    const w = !this.hasAttribute("narrow") && tabs ? tabs.getBoundingClientRect().width : 0;
    seg.style.boxSizing = w ? "border-box" : "";
    seg.style.width = w ? `${w}px` : "";
  }

  // ----- Hauptreiter in der Kopfleiste (2.1.0) -----
  // Eine eigene Reiterleiste (data-seg "tabsmini") in der Leiste mit dem Menüknopf. Sie liegt im Gerüst nach dem Inhalt (die Suiten und jeder
  // querySelector finden zuerst die grossen Reiter) und darüber absolut an der Stelle der Leiste. Greifen und Ziehen der Kapsel bringt seg.js mit.
  _renderMini() {
    const slot = this._root?.querySelector(".ag-tabmini-slot");
    if (!slot) return;
    // Dieselben Namen wie die grossen Reiter (2.31.0): am Computer die langen, sonst wechselte der Text beim Einsaugen
    const narrow = this.hasAttribute("narrow");
    const html = this.wizard?.active ? "" : this._segHtml("tabsmini", [
      ["overview", this._t(narrow ? "tabOverviewShort" : "tabOverview"), "shieldHome"],
      ["log", this._t(narrow ? "tabLogShort" : "tabLog"), "groups"],
      ["config", this._t(narrow ? "tabConfigShort" : "tabConfig"), "cog"],
    ], this._tab, "data-tab", "ag-tabmini");
    // Mit dem zuletzt geschriebenen Text vergleichen, nie mit innerHTML (der Browser schreibt SVG anders zurück, der Vergleich griff nie); gemerkt
    // am Element selbst, damit ein neu aufgebautes Gerüst immer gefüllt wird
    if (slot._agHtml !== html) {
      slot._agHtml = html;
      slot.innerHTML = html;
    }
    this._miniNat = null;
  }

  _syncMini(reset = false) {
    try {
      this._morphMini(reset);
    } catch (_e) {
      // Nur Anzeige: ein Fehler lässt die grossen Reiter stehen
      const big = this._content?.querySelector(":scope > .ag-head > .ag-tabs");
      if (big) big.style.visibility = "";
    }
  }

  // Wie weit die grossen Reiter in der Leiste stecken (0 = unten im Inhalt, 1 = ganz in der Leiste)
  _miniProgress(big) {
    const r = big.getBoundingClientRect();
    const rel = r.top - this._content.getBoundingClientRect().top;
    return Math.max(0, Math.min(1, (MINI_LEAD - rel) / Math.max(1, r.height * MINI_SPAN)));
  }

  _morphMini(reset) {
    const wrap = this._root?.querySelector(".ag-tabmini-wrap");
    const mini = wrap?.querySelector(".ag-tabmini");
    const bg = wrap?.querySelector(".ag-tabmini-bg");
    const big = this._content?.querySelector(":scope > .ag-head > .ag-tabs");
    if (reset) this._miniNat = null;
    if (!wrap) return;
    const show = Boolean(mini && big && this.hasAttribute("menu") && !this.wizard?.active);
    let p = show ? this._miniProgress(big) : 0;
    // Angedockt und nur vom Browser gekürzt (Inhalt kürzer geworden, die Stelle steht ganz unten): wieder an die Andockstelle, nie herausfallen.
    // Scrollt die Person selbst nach oben, steht die Stelle nicht ganz unten: dann lösen sich die Reiter wie immer.
    if (p < 1 && this._dockHold) {
      const c = this._content;
      if (show && c.scrollTop >= c.scrollHeight - c.clientHeight - 1) {
        this._holdDock();
        p = this._miniProgress(big);
      }
      if (p < 1) this._dockHold = false;
    }
    const parts = (seg) => [...seg.querySelectorAll(":scope > button")].map((b) => [b.querySelector("svg"), b.querySelector("span")]);
    // Punkt "ungespeichert" eines kleinen Reiters (::after): er sitzt oben rechts im Reiterfeld und wandert unterwegs mit dessen Ecke (styles.js)
    const dotAt = (b, at) => {
      for (const [k, name, unit] of [[0, "--ag-dotx", "px"], [1, "--ag-doty", "px"], [2, "--ag-dots", ""]]) {
        if (at) b.style.setProperty(name, `${at[k]}${unit}`);
        else b.style.removeProperty(name);
      }
    };
    // Mitte des Punkts ab der Ecke seines Reiters (nach links, nach unten) und sein Durchmesser, null ohne Punkt
    const dotOff = (b) => {
      const cs = b.classList.contains("has-dot") || b.classList.contains("has-edit") ? getComputedStyle(b, "::after") : null;
      if (!cs || cs.content === "none") return null;
      const w = parseFloat(cs.width) || 8;
      return [(parseFloat(cs.right) || 0) + w / 2, (parseFloat(cs.top) || 0) + w / 2, w];
    };
    if (!(p > 0)) {
      if (big) big.style.visibility = "";
      if (wrap.classList.contains("on")) {
        wrap.classList.remove("on");
        for (const el of mini ? parts(mini).flat() : []) if (el) el.style.transform = "";
        for (const b of mini?.querySelectorAll(":scope > button") || []) dotAt(b, null);
        const small = mini?.querySelector(":scope > .ag-pill");
        if (small) small.style.borderRadius = "";
      }
      this._miniChaseN = 0;
      return;
    }
    big.style.visibility = "hidden";
    wrap.classList.add("on");
    const wr = wrap.getBoundingClientRect();
    const rel = (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left - wr.left, y: r.top - wr.top, w: r.width, h: r.height };
    };
    // Lage der kleinen Reiter ohne Verschiebung (einmal je Zeichnen oder Grössenänderung gemessen)
    if (!this._miniNat) {
      for (const el of parts(mini).flat()) if (el) el.style.transform = "";
      const smallPill = mini.querySelector(":scope > .ag-pill");
      if (smallPill) smallPill.style.borderRadius = "";
      this._miniNat = { box: rel(mini), pillRadius: (smallPill && parseFloat(getComputedStyle(smallPill).borderTopLeftRadius)) || 9, cells: [...mini.querySelectorAll(":scope > button")].map((b) => rel(b)), parts: parts(mini).map((pair) => pair.map((el) => (el ? rel(el) : null))), radius: parseFloat(getComputedStyle(mini).borderTopLeftRadius) || 14 };
    }
    const nat = this._miniNat;
    const e = p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2;
    // Verläufe aus demselben Fortschritt p (2.31.0, Wunsch des Nutzers 2026-12-17: "Mach den Effekt perfekt"), alle ohne Knick:
    // e  senkrecht: Lage und Höhe von Hintergrund, Reiterfeldern und Kapsel
    // h  waagrecht, eilt voraus (fertig bei MINI_SIDE): Lage und Breite derselben und das Umordnen im Reiterfeld (das Symbol rückt nach links, der
    //    Text nach rechts). Alles Waagrechte hängt an diesem einen Verlauf: jedes Teil wandert waagrecht in einer Richtung, nichts pendelt. Die
    //    Leiste ist so schon schmal, wenn sie auf die Höhe des Menüknopfs steigt, und fährt nie unter ihm durch
    // v  im Reiterfeld senkrecht: Symbol und Text schliessen auf eine Zeile, im Gleichschritt mit der Höhe der Leiste (aus e, anfangs verzögert):
    //    sie kommen auf gleiche Höhe, erst wenn sie nebeneinander stehen (das Symbol liegt nie auf seinem Text), und sind fertig, wenn die Leiste
    //    es ist (nie hängt ein Symbol noch über seinem Text, während die Leiste schon steht)
    // ks Grösse der Symbole: zwischen h und e, damit sie nicht schon klein sind, solange die Reiter noch hoch sind
    const smooth = (t) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
    const h = p >= 1 ? 1 : smooth(p / MINI_SIDE), v = e ** 1.5, ks = (h + e) / 2;
    const lerp = (a, b, t = e) => a + (b - a) * t;
    const from = rel(big);
    const bigRadius = parseFloat(getComputedStyle(big).borderTopLeftRadius) || nat.radius;
    Object.assign(bg.style, {
      transform: `translate(${lerp(from.x, nat.box.x, h)}px, ${lerp(from.y, nat.box.y)}px)`,
      width: `${lerp(from.w, nat.box.w, h)}px`,
      height: `${lerp(from.h, nat.box.h)}px`,
      borderRadius: `${lerp(bigRadius, nat.radius)}px`,
    });
    // Symbol und Text wandern mit dem Feld ihres eigenen Reiters (es gleitet vom grossen Reiter zum kleinen) und ordnen sich darin um: vom Platz
    // übereinander an den Platz nebeneinander. Gerechnet wird mit den Mitten, gemessen an beiden Enden: am Anfang liegt jedes Teil genau auf dem grossen
    // Reiter, am Ende genau an seinem Platz in der Leiste. Der Text behält seine Grösse (gleiche Schrift, --ag-tabfs), nur das Symbol schrumpft.
    const bigBtns = [...big.querySelectorAll(":scope > button")], miniBtns = [...mini.querySelectorAll(":scope > button")];
    const bigParts = parts(big);
    const mid = (r) => [r.x + r.w / 2, r.y + r.h / 2];
    parts(mini).forEach((pair, i) => {
      const nc = nat.cells[i];
      if (!nc || !bigBtns[i]) return;
      const bc = rel(bigBtns[i]);
      const [bcx, bcy] = mid(bc), [ncx, ncy] = mid(nc);
      const cx = lerp(bcx, ncx, h), cy = lerp(bcy, ncy);
      // Der Punkt ist im kleinen Reiter allenfalls kleiner und sitzt anders zur Ecke als im grossen (sehr schmale Handys): Mitte und Grösse gleiten
      const md = e >= 1 ? null : dotOff(miniBtns[i]), bd = (md && dotOff(bigBtns[i])) || md;
      dotAt(miniBtns[i], md ? [lerp(bc.x + bc.w, nc.x + nc.w, h) - (nc.x + nc.w) + (md[0] - bd[0]) * (1 - h), lerp(bc.y, nc.y) - nc.y + (bd[1] - md[1]) * (1 - h), lerp(bd[2] / md[2], 1, h)] : null);
      pair.forEach((el, j) => {
        const n = nat.parts[i]?.[j], b = bigParts[i]?.[j];
        if (!el || !n || !b || !n.h) return;
        if (e >= 1) {
          el.style.transform = "";
          return;
        }
        const br = rel(b);
        const k = lerp(br.h / n.h, 1, j ? h : ks);
        const [bx, by] = mid(br), [nx, ny] = mid(n);
        const x = cx + lerp(bx - bcx, nx - ncx, h) - (n.w * k) / 2, y = cy + lerp(by - bcy, ny - ncy, v) - (n.h * k) / 2;
        el.style.transform = `translate(${x - n.x}px, ${y - n.y}px) scale(${k})`;
      });
    });
    // Kapsel: unterwegs führt sie diese Funktion (data-seg-hold hält seg.js fern), angedockt wieder seg.js (Greifen und Ziehen)
    const pill = mini.querySelector(":scope > .ag-pill");
    const on = mini.querySelector(":scope > button.on");
    if (p < 1) {
      mini.setAttribute("data-seg-hold", "");
      const bp = big.querySelector(":scope > .ag-pill") || big.querySelector(":scope > button.on");
      if (pill && on && bp) {
        const a = rel(bp);
        const x0 = a.x - nat.box.x, y0 = a.y - nat.box.y;
        pill.style.transition = "none";
        pill.style.width = `${lerp(a.w, on.offsetWidth, h)}px`;
        pill.style.height = `${lerp(a.h, on.offsetHeight)}px`;
        pill.style.transform = `translate(${lerp(x0, on.offsetLeft, h)}px, ${lerp(y0, on.offsetTop)}px)`;
        // Auch die Rundung gleitet (gross 11 px, klein 9 px), sonst wechselt sie mit dem ersten Bild
        pill.style.borderRadius = `${lerp(parseFloat(getComputedStyle(bp).borderTopLeftRadius) || nat.pillRadius, nat.pillRadius)}px`;
        // Gleitet die Kapsel der grossen Reiter noch (nach dem Drehen des Geräts oder einem Wechsel), wird nachgeführt, bis sie steht: ohne Scrollen
        // bliebe die kleine sonst an einer Stelle unterwegs stehen
        // Erkannt an der laufenden Bewegung selbst (CSS-Übergang der Kapsel), nie an ihrer Lage: seg.js setzt sie auf ganze Pixel, der Reiter liegt
        // auf Bruchteilen, ein Vergleich der Lagen gälte beim zweiten und dritten Reiter immer als "gleitet". Gezählt werden nur die eigenen Bilder
        // einer Fahrt (höchstens MINI_CHASE), Scrollen zählt nicht mit.
        const gliding = typeof bp.getAnimations === "function" && bp.getAnimations().some((x) => x.playState === "running");
        if (!gliding) this._miniChaseN = 0;
        else if (!this._miniChase && (this._miniChaseN || 0) < MINI_CHASE) {
          this._miniChase = requestAnimationFrame(() => {
            this._miniChase = 0;
            this._miniChaseN = (this._miniChaseN || 0) + 1;
            this._syncMini();
          });
        }
      }
      return;
    }
    if (mini.hasAttribute("data-seg-hold")) {
      mini.removeAttribute("data-seg-hold");
      // Angedockt: die Kapsel steht sofort am gewählten Reiter (2.1.2, Bildschirmfotos des Nutzers). seg.js allein liesse sie stehen, wenn ihre Fahrt nach
      // einem Wechsel noch als laufend gilt: dann bliebe die Lage aus dem Einsaugen (ein dunkles Viereck unter der Leiste). Darum hier setzen und merken.
      if (pill) pill.style.borderRadius = "";
      if (pill && on) {
        const rect = { x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight };
        pill.style.transition = "none";
        pill.style.width = `${rect.w}px`;
        pill.style.height = `${rect.h}px`;
        pill.style.transform = `translate(${rect.x}px, ${rect.y}px)`;
        void pill.offsetWidth;
        pill.style.transition = "";
        this._segLast?.set(`page|${mini.dataset.seg}`, { ...rect, live: null, start: null, t: 0 });
      } else if (pill) pill.style.transition = "";
      this._segSync?.(true);
    }
    this._miniChaseN = 0;
    // Kein Nachfedern beim Andocken (2.1.1, Bildschirmaufnahme des Nutzers 2026-12-10: Hintergrund und Reiter federten um verschiedene Punkte und
    // verschoben sich kurz gegeneinander): angedockt steht alles still
    // Angedockt bleibt angedockt (2.1.3, Bildschirmaufnahme des Nutzers 2026-12-10: nach dem Wechsel eines Unterreiters fielen die Reiter heraus)
    if (!this._dockHold) {
      this._dockHold = true;
      this._dockTop = this._dockPoint();
      this._fitDockSpace();
    }
  }

  // Scrollstelle, an der die grossen Reiter ganz in der Leiste stecken
  _dockPoint() {
    const c = this._content;
    const big = c?.querySelector(":scope > .ag-head > .ag-tabs");
    if (!c || !big) return 0;
    const off = big.getBoundingClientRect().top - c.getBoundingClientRect().top + c.scrollTop;
    return Math.ceil(off - MINI_LEAD + big.offsetHeight * MINI_SPAN) + 1;
  }

  // Hält die Reiter angedockt: Platz unten auffüllen und eine gekürzte Scrollstelle zurücksetzen (nur angedockt und nur mit der Leiste)
  _holdDock() {
    const c = this._content;
    if (!this._dockHold || !c || !this.hasAttribute("menu") || this.wizard?.active) return;
    this._dockTop = this._dockPoint() || this._dockTop;
    if (!this._dockTop) return;
    this._fitDockSpace();
    if (c.scrollTop < this._dockTop) c.scrollTop = this._dockTop;
  }

  // Scrollstelle, an der die grossen Reiter ganz in der Leiste stecken; der Inhalt bekommt unten so viel Platz, dass sie erreichbar ist
  _dockTo() {
    const c = this._content;
    const big = c?.querySelector(":scope > .ag-head > .ag-tabs");
    if (!c || !big || !this.hasAttribute("menu")) return;
    this._dockTop = this._dockPoint();
    // Die neue Seite baut sich noch auf (Protokoll lädt, Kopf und Leisten messen nach): so lange setzt jedes Nachmessen die Stelle noch einmal
    this._dockUntil = Date.now() + 1200;
    const apply = () => {
      if (!this._dockTop) return;
      this._fitDockSpace();
      if (c.scrollTop < this._dockTop) c.scrollTop = this._dockTop;
      this._syncMini();
    };
    apply();
    window.requestAnimationFrame(apply);
  }

  _fitDockSpace() {
    const c = this._content;
    if (!c) return;
    let sp = c.querySelector(":scope > .ag-dockspace");
    if (!this._dockTop || !this.hasAttribute("menu")) {
      sp?.remove();
      return;
    }
    if (!sp) {
      sp = this.ownerDocument.createElement("div");
      sp.className = "ag-dockspace";
      sp.setAttribute("aria-hidden", "true");
      c.appendChild(sp);
    }
    // Ist der Inhalt kürzer als das Fenster, meldet der Browser als scrollHeight nur die Fensterhöhe: der Platz käme zu knapp heraus, die Andockstelle
    // wäre nicht erreichbar und die Reiter lösten sich (2.31.0: Handy von quer auf hoch gedreht, Reiter "Protokoll"). Darum nachmessen, bis er stimmt.
    for (let i = 0; i < 3; i++) {
      const need = this._dockTop + c.clientHeight - (c.scrollHeight - sp.offsetHeight);
      const h = `${Math.max(0, Math.ceil(need))}px`;
      if (sp.style.height === h) break;
      sp.style.height = h;
    }
    // Kurz nach einem Wechsel über die Leiste und solange die Reiter angedockt sind (2.1.3): ein Neuzeichnen leert den Inhalt kurz und nimmt den Platz
    // unten mit, der Browser kürzt dabei die Scrollstelle; mit dem Platz kommt sie zurück
    if ((this._dockHold || Date.now() < (this._dockUntil || 0)) && c.scrollTop < this._dockTop) c.scrollTop = this._dockTop;
  }

  _placePills(still = false) {
    try { this._alignLogTabs(); } catch (_e) { /* nur Anzeige */ }
    this._segSync?.(still);
    this._stickySync();
  }

  // Kopfzeile, Unterreiter, Werkzeugleiste und Tabellenkopf bleiben beim Scrollen stehen: nur die Liste scrollt.
  // Die Abstände (top) hängen von den Höhen ab (Umbruch auf schmalen Fenstern), darum werden sie gemessen und nach jedem Zeichnen und bei Grössenänderung gesetzt.
  _stickySync() {
    const c = this._content;
    if (!c) return;
    window.cancelAnimationFrame(this._stickyRaf);
    this._stickyRaf = window.requestAnimationFrame(() => {
      fitCtl(this._content); // Zeile unter dem Plan: Texte nur, wenn sie passen (1.185.0)
      // Übersicht: auch die Karten der Anlagen bleiben stehen, aber nur wenn das Fenster hoch genug ist (sonst bliebe zu wenig für die Liste)
      c.style.setProperty("--ag-ch", `${c.clientHeight}px`); // Höhe des Bereichs: das Blatt neben der Tabelle scrollt darin
      const tall = c.clientHeight >= 760 && !this.hasAttribute("compact") && !this.hasAttribute("narrow");
      const v = this._view;
      const stickyOverview = this._tab === "overview" && v?.querySelector(":scope > .ag-ov-tools");
      const narrowOv = (this.hasAttribute("narrow") || this.hasAttribute("compact")) && stickyOverview;
      const items = [
        // Übersicht auf dem Handy: Kopfzeile und Karten scrollen weg, Suche, Filter und Tabellenkopf stehen ganz oben (Vorgabe des Nutzers)
        // Mit der Kopfleiste (2.1.0) scrollt der Kopf weg: seine Reiter wandern in die Leiste
        narrowOv || this.hasAttribute("menu") ? null : c.querySelector(":scope > .ag-head"),
        v?.querySelector(":scope > .ag-cfg"),
        // Ausnahme "Plan": der Plan braucht die Höhe selbst, die Karten scrollen weg (sonst blieben bei 900 px Fensterhöhe rund 300 px für den Plan)
        stickyOverview && tall && !["plan", "cameras"].includes(this.list.layout) ? v.querySelector(":scope > .ag-ov-top") : null,
        // Handy (Sensoren, Aktionen): die Filter bzw. die Leiste mit dem Schalter scrollen weg, damit Kopfzeile und Tabellenkopf fest bleiben und genug Platz für die Zeilen bleibt
        this.hasAttribute("narrow") && !stickyOverview && this._tab === "config" && ["sensors", "actions"].includes(this._sub) ? null
          // Plan am Computer (1.114.0): auch die Filterzeile scrollt weg, damit der Plan die Höhe bekommt (Meldung des Nutzers 2026-12-01: "der Plan ist viel zu gross")
          : stickyOverview ? (["plan", "cameras"].includes(this.list.layout) && !narrowOv ? null : v.querySelector(":scope > .ag-ov-tools")) : v?.querySelector(".ag-pane .ag-tools:not(.ag-pick-chips), :scope > .ag-tools"),
        // Sensoren am Computer: Schalter und Reiter der Modi bleiben über der Tabelle stehen (auf dem Handy scrollen sie samt Erklärung weg)
        this._tab === "config" && this._sub === "sensors" && !this.hasAttribute("narrow") ? v?.querySelector(".ag-pmstick") : null,
      ].filter(Boolean);
      // Der Abstand zum nächsten Teil liegt im Teil selbst (Innenabstand statt Lücke, siehe CSS): so ist der Abstand fest und beim Scrollen gleich.
      // Am Computer hat der letzte feste Teil keinen, der Tabellenkopf und das Blatt der Optionen stehen direkt darunter.
      // Übersicht und Handy (Vorgabe des Nutzers, 1.10.0): auch unter dem letzten festen Teil bleibt der Abstand beim Scrollen, gleich gross
      // wie der darüber. Der Teil behält seinen Innenabstand in der Seitenfarbe: so scheinen die Zeilen nicht in der Lücke durch, und
      // Tabellenkopf oder Karten "schmelzen" nicht mit der Reiterleiste zusammen.
      const keepGap = Boolean(stickyOverview) || this.hasAttribute("narrow");
      // Mit der Leiste scrollt der Kopf weg (2.1.0): der erste feste Teil steht dann direkt unter ihr und bekommt oben denselben Abstand
      const firstGap = this.hasAttribute("menu") && !narrowOv && items[0] && items[0] !== c.querySelector(":scope > .ag-head");
      for (const el of c.querySelectorAll(".ag-stk-first")) if (!firstGap || el !== items[0]) el.classList.remove("ag-stk-first");
      if (firstGap) items[0].classList.add("ag-stk-first");
      items.forEach((el, i) => {
        el.classList.add("ag-stk");
        el.classList.toggle("ag-stk-last", i === items.length - 1 && !keepGap);
      });
      let top = 0;
      items.forEach((el, i) => {
        el.style.top = `${top}px`;
        el.style.zIndex = String(20 + i);
        top += el.getBoundingClientRect().height;
      });
      // Ändert sich die Höhe eines festen Teils später (Logo, Schrift, Umbruch der Filter), neu messen: sonst schieben sich die Teile übereinander
      if (typeof ResizeObserver !== "undefined") {
        this._stickyRO ||= new ResizeObserver(() => this._stickySync());
        // Nur neu beobachten, wenn sich die Liste geändert hat (Review 2026-12-14): ein neu beobachtetes Element meldet sich sofort, das rief
        // _stickySync erneut auf, und so lief im Ruhezustand eine Schleife mit jedem Bild (60 Aufrufe je Sekunde samt Messen der Leisten)
        const prev = this._stickyObs || [];
        if (prev.length !== items.length || prev.some((el, i) => el !== items[i])) {
          this._stickyRO.disconnect();
          items.forEach((el) => this._stickyRO.observe(el));
          this._stickyObs = items;
        }
      }
      // Mit Streifen darüber (keepGap) beginnt der feste Tabellenkopf 2 px unter dem Streifen statt bündig an seiner Kante: sonst blitzt beim
      // Scrollen zwischen beiden eine Pixelzeile der Tabellenzeilen auf (der Streifen liegt darüber und deckt die 2 px, der Abstand bleibt gleich)
      c.style.setProperty("--ag-th-top", `${top - (keepGap ? 2 : 0)}px`);
      this._fitDockSpace();
      this._syncMini();
      // Handy: passt die Tabelle nicht in die Breite (viele gewählte Spalten), scrollt sie seitwärts statt Spalten abzuschneiden; dann klebt der Kopf nicht
      if (this.hasAttribute("narrow")) {
        for (const wrap of c.querySelectorAll(".ag-table-wrap.ag-stickwrap")) {
          wrap.classList.remove("hscroll");
          if ((wrap.querySelector(".ag-table")?.scrollWidth || 0) > wrap.clientWidth + 1) wrap.classList.add("hscroll");
        }
      }
      // Nicht mehr feste Teile (Wechsel der Ansicht) wieder freigeben
      for (const el of c.querySelectorAll(".ag-stk")) if (!items.includes(el)) {
        el.classList.remove("ag-stk", "ag-stk-last", "ag-stk-first");
        el.style.top = "";
        el.style.zIndex = "";
      }
    });
  }

  // Die Marken des Selbsttests an den Karten der Aktionen folgen einem neuen Stand der Befunde (1.86.0)
  _refreshMarks() {
    if (this._tab === "config" && this._sub === "actions") this.actions.render();
  }

  // Fenster am Computer so breit wie der Inhalt des Panels dahinter und darüber ausgerichtet; auf dem Handy bleibt es, wie der Stil es setzt (nichts
  // gesetzt). Für "Voreinstellungen je Sensorart" (1.90.0) und "Plan bearbeiten" (1.181.0, Wunsch des Nutzers 2026-12-08: "gleich breit wie die Anlage dahinter")
  _fitToContent(dlg) {
    if (dlg._agWin) return; // die Person hat das Fenster verschoben oder vergrössert: die Automatik lässt es (windows.js)
    const reset = () => Object.assign(dlg.style, { width: "", maxWidth: "", marginLeft: "", marginRight: "" });
    const content = this.hasAttribute("narrow") ? null : this._content;
    const rect = content?.getBoundingClientRect();
    if (!rect?.width) return reset();
    // Innenfläche des Inhalts (ohne den Rand, auf breiten Bildschirmen die Polster, die ihn mittig halten)
    const cs = getComputedStyle(content);
    const inner = { left: rect.left + parseFloat(cs.paddingLeft), width: rect.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) };
    const width = Math.min(inner.width, window.innerWidth - 32);
    const left = Math.min(Math.max(16, inner.left), window.innerWidth - 16 - width);
    Object.assign(dlg.style, { width: `${width}px`, maxWidth: `${width}px`, marginLeft: `${left}px`, marginRight: "auto" });
  }

  // Meldung unten; mit `action` ({ label, run }) steht ein Knopf daneben (zum Beispiel "Rückgängig" nach dem Verschieben einer Aktion) und die Meldung bleibt länger
  _toast(text, action = null) {
    clearTimeout(this._toastTimer);
    this._toastKeep?.disconnect();
    this._root.querySelector(".ag-toast")?.remove();
    const el = document.createElement("div");
    el.className = "ag-toast";
    el.setAttribute("role", "status");
    const span = document.createElement("span");
    span.textContent = text;
    el.appendChild(span);
    if (action) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ag-toast-act";
      btn.textContent = action.label;
      btn.addEventListener("click", () => {
        el.remove();
        action.run();
      });
      el.appendChild(btn);
    }
    // Die feste Fusszeile der Seite (Speichern, Auswahlen) darf die Meldung und ihren Knopf nicht verdecken: die Meldung steht darüber.
    // Im Einrichtungsassistenten ist es seine Fusszeile (Zurück, Weiter); die der eingebetteten Ansicht ist dort ausgeblendet (Höhe 0)
    const foot = [this.wizard?.active ? this._content?.querySelector(".ag-wz-foot") : null, this._view?.querySelector(".ag-foot")]
      .find((x) => x && x.getBoundingClientRect().height > 0);
    if (foot) el.style.bottom = `${Math.ceil(foot.getBoundingClientRect().height) + 16}px`;
    // Ein offenes Fenster (<dialog>, oberste Ebene des Browsers) verdeckt alles im Panel, auch die Meldung (Meldung des Nutzers 2026-12-02:
    // "Ansicht fixieren" im Plan-Editor schien nichts zu tun, die Meldung stand unsichtbar dahinter). Darum steht sie im obersten offenen Fenster,
    // über dessen Fusszeile.
    const top = [...this._root.querySelectorAll("dialog[open]")].filter((d) => d.matches(":modal")).pop();
    if (top) {
      el.classList.add("ag-toast-top");
      // Auch die klebende Knopfleiste im Körper des Fensters (.ag-dlg-btns, etwa Codes, Töne, Routinen): bis 2.17.4 stand die Meldung darauf und
      // fing am Handy (320 px) den Tipp auf "Code hinzufügen" ab (Review 2026-12-14, S1-1). Nur eine Leiste, die im Bild steht, zählt.
      const dfoot = [...top.querySelectorAll(":scope > .ag-pl-foot, :scope > .ag-foot, :scope > .ag-dlg-foot, :scope > .ag-dlg-btns, :scope > .ag-dlg-body > .ag-dlg-btns")]
        .find((x) => { const q = x.getBoundingClientRect(); return q.height > 0 && q.top < innerHeight && q.bottom > 0; });
      el.style.bottom = `${dfoot ? Math.max(24, Math.ceil(innerHeight - dfoot.getBoundingClientRect().top) + 12) : 24}px`;
      const into = top.querySelector(":scope > [data-toasts]") || top; // das Vollbild (camfull.js) ist gedreht, und im echten Vollbild zählt nur sein Inhalt
      into.appendChild(el);
      // Viele Fenster zeichnen ihren Inhalt neu (innerHTML) und nähmen die Meldung dabei mit: sie kommt dann wieder ins Fenster
      const keep = new MutationObserver(() => {
        if (!el.isConnected && top.open) into.appendChild(el);
      });
      keep.observe(into, { childList: true });
      this._toastKeep?.disconnect();
      this._toastKeep = keep;
      this._toastTimer = setTimeout(() => {
        keep.disconnect();
        el.remove();
      }, action ? 10000 : 5000);
      return;
    }
    this._root.querySelector(".ag-root").appendChild(el);
    this._toastTimer = setTimeout(() => el.remove(), action ? 10000 : 5000);
  }

  _fmtTime(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const locale = this._locale;
    const now = new Date();
    const time = d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
    if (d.toDateString() === now.toDateString()) return time;
    const y = new Date(now.getTime() - 86400000);
    if (d.toDateString() === y.toDateString()) return `${this._t("yesterday")} ${time}`;
    return d.toLocaleDateString(locale, { day: "numeric", month: "short" });
  }

  // Auf die Minute gerundet, damit der Text nicht bei jeder Abfrage wechselt und Tipps verloren gehen (LEARNINGS)
  _fmtAgo(iso) {
    const ms = Date.now() - new Date(iso).getTime();
    if (!Number.isFinite(ms)) return "";
    const rtf = relFormat(this._locale);
    const min = Math.round(ms / 60000);
    if (min < 60) return rtf.format(-Math.max(min, 0), "minute");
    const hours = Math.round(min / 60);
    if (hours < 48) return rtf.format(-hours, "hour");
    return rtf.format(-Math.round(hours / 24), "day");
  }

  _fmtRemaining(iso) {
    const ms = new Date(iso).getTime() - Date.now();
    const s = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  _updateCountdowns() {
    for (const el of this._root.querySelectorAll("[data-countdown]")) {
      el.textContent = this._t("remaining", { time: this._fmtRemaining(el.dataset.countdown) });
    }
  }

  // ----- Übersicht -----

  _renderOverview(full) {
    // Der Tab "Kameras" kam dazu oder fiel weg (2.54.0), auch von einem anderen Gerät aus: die Leiste neu, sonst bleibt das Gerüst stehen
    const tabs = String(this.list.layouts().length);
    if (full || this._view.querySelector(".ag-ov-tools")?.dataset.tabs !== tabs) {
      this._lastHtml.delete(this._view);
      // Am Handy liegen die Auswahlfelder in einer eigenen Zeile unter dem festen Kopf (.ag-ov-sels): sie scrollen darunter weg (1.171.0)
      const sels = this.hasAttribute("narrow") ? `<div class="ag-ov-sels">${this.list.selectsHtml()}</div>` : "";
      this._keepScroll(() => (this._view.innerHTML = `<div class="ag-ov-top"></div><div class="ag-ov-tools" data-tabs="${tabs}">${this.list.toolsHtml()}</div>${sels}<div class="ag-ov-list"></div>`));
    }
    this._renderTop();
    this._renderList();
  }

  // Protokoll: Gerüst einmal, Inhalt vom Server; beim Öffnen neu laden
  _renderLogTab(full) {
    if (full || !this._view.querySelector(".ag-log-body")) {
      this._lastHtml.delete(this._view);
      this._keepScroll(() => (this._view.innerHTML = this.log.html()));
      this.log.render();
      this.log.load();
    }
  }

  _renderTop(force = false) {
    const top = this._view?.querySelector(".ag-ov-top");
    if (!top) return;
    if (force) this._lastHtml.delete(top);
    const systems = this._systems();
    const alarms = systems.filter((s) => this._state(s.entity_id)?.state === "triggered").map((s) => this._alarmBand(s)).join("");
    this._setHtml(top, `${alarms}<div class="ag-sysgrid">${systems.map((s) => this._sysCard(s)).join("")}${this._statusTile()}</div>`);
    this._placePills();
  }

  _renderList() {
    const toolsEl = this._view?.querySelector(".ag-ov-tools");
    const listEl = this._view?.querySelector(".ag-ov-list");
    if (!toolsEl || !listEl) return;
    if (this.plan?.typingZoom?.()) return; // das Zahlfeld des Zooms behält den Fokus
    if (this.plan?.holdsRender?.()) return; // ein Finger liegt auf dem Plan, das Wischen ist noch nicht erkannt (2.0.1): danach nachgeholt
    const rows = this.list.rows();
    toolsEl.dataset.layout = this.list.layout; // bei "Plan" fällt die Gruppierung weg (CSS)
    this._setHtml(toolsEl.querySelector(".ag-lchips"), this.list.chipsHtml(rows));
    const shown = rows.filter((r) => this.list._matches(r)).length;
    const count = toolsEl.querySelector(".ag-list-count");
    const cams = this.list.layout === "cameras"; // die Überschrift sagt, was darunter steht (2.48.0)
    const camN = cams ? this.cameras.all().length : 0;
    if (count) count.textContent = cams ? (camN ? this.cameras._n("camCount", camN) : "") : rows.length ? this._t("listCount", { shown, total: rows.length }) : "";
    const title = toolsEl.querySelector(".ag-list-head > .ag-h2");
    if (title) title.textContent = this._t(cams ? "camTitle" : "listTitle");
    const body = this.list.bodyHtml(rows, this.hasAttribute("narrow"));
    // Planbilder bleiben beim Neuzeichnen dieselben Elemente (1.188.2): nie kurz leer beim Wischen
    if (this.plan?.keepImages) this.plan.keepImages(listEl, () => this._setHtml(listEl, body));
    else this._setHtml(listEl, body);
    this.cameras.kick(); // Kacheln der Kameras (2.48.0): Bilder einsetzen und holen, nur solange sie zu sehen sind
    this.plan?.mount3d?.(listEl); // 3D-Ansicht des Plans (2.2.0): die bleibende Zeichenfläche an ihre Stelle hängen
    this._stickySync();
  }

  _look(st) {
    const state = st?.state;
    const mode = st?.attributes?.arm_mode;
    if (!st || GONE.has(state)) return { text: this._t("stateUnavailable"), color: "var(--ag-text3)", soft: "var(--ag-subtle)", icon: "shield" };
    if (state === "disarmed") return { text: this._t("stateDisarmed"), color: "var(--ag-success)", soft: "var(--ag-success-soft)", icon: "shieldOff" };
    if (ARMED[state]) {
      const key = { home: "stateArmedHome", away: "stateArmedAway", night: "stateArmedNight" }[ARMED[state]];
      // Scharf ist rot, in jedem Design und auf jedem Gerät sofort zu sehen (nicht nur als Farbverlauf der Kachel)
      return { text: this._t(key), color: "var(--ag-error)", soft: "var(--ag-error-soft)", icon: MODE_ICON[ARMED[state]] };
    }
    if (state === "arming") return { text: this._t("stateArming", { mode: this._t(MODE_KEY[mode] || "modeAway") }), color: "var(--ag-warning)", soft: "var(--ag-warning-soft)", icon: "timer" };
    if (state === "pending") return { text: this._t("statePending"), color: "var(--ag-warning)", soft: "var(--ag-warning-soft)", icon: "timer" };
    // Alarm: gefülltes rotes Symbol mit weissem Zeichen, damit er sich von "scharf" (rot auf hellem Grund) abhebt
    return { text: this._t("stateTriggered"), color: "var(--ag-error)", soft: "var(--ag-error-soft)", icon: "alert", solid: true };
  }

  _members(s, mode) {
    return s.zones?.[mode] || [];
  }

  // Wie der Server (controller.blocking_sensors): offene Sensoren der Zone, die nicht offen sein dürfen, verhindern das Scharfschalten; mit
  // Einstellungen je Modus zählt der Wert des Modus. "Umgehen" gibt es seit 1.92.0 nicht mehr.
  _blocking(s, mode) {
    return this._members(s, mode).filter((id) => this._state(id)?.state === "on" && !this._optionOf(s, id, "open_ok", mode));
  }

  // Wie controller.blocking_unreachable (1.87.0): nicht erreichbare Sensoren mit "Muss beim Scharfschalten erreichbar sein"
  _unreachable(s, mode) {
    return this._members(s, mode).filter((id) => { const st = this._state(id)?.state; return (st === undefined || GONE.has(st)) && this._optionOf(s, id, "reachable", mode); });
  }

  // Wirksamer Wert einer Sensor-Option wie controller.option(): eigener Wert des Modus (nur mit Schalter), eigener Wert des
  // Sensors, sonst die Voreinstellung seiner Sensorart. "Immer aktiv" hängt an keinem Modus (Bereich "always").
  _optionOf(s, id, key, mode = null) {
    if (s.per_mode_sensors) {
      const scope = key === "always" || !mode ? "always" : mode;
      const perMode = s.sensor_modes?.[scope]?.[id]?.[key];
      if (perMode !== undefined) return perMode;
    }
    const own = s.sensor_options?.[id]?.[key];
    if (own !== undefined) return own;
    return (this._data?.presets?.[this._sensor(id).type || "other"] || []).includes(key);
  }

  // Modi, in denen der Sensor erst nach der Eingangsverzögerung auslöst, wie controller.is_entry_sensor (je Modus seit 2.47.1)
  _entryModes(s, id) {
    return (s.modes || []).filter((m) => {
      if (!(s.zones?.[m] || []).includes(id)) return false;
      const own = s.per_mode_sensors ? s.sensor_modes?.[m]?.[id]?.entry : undefined;
      return typeof own === "boolean" ? own : (s.entry_sensors || []).includes(id);
    });
  }

  _sysCard(s) {
    const st = this._state(s.entity_id);
    const look = this._look(st);
    const attrs = st?.attributes || {};
    const state = st?.state;
    const sub = [];
    if ((state === "arming" || state === "pending" || state === "triggered") && attrs.deadline) {
      sub.push(`<span data-countdown="${esc(attrs.deadline)}">${esc(this._t("remaining", { time: this._fmtRemaining(attrs.deadline) }))}</span>`);
    } else if (attrs.state_since || st?.last_changed) {
      // `last_changed` springt bei jedem Neustart von Home Assistant auf dessen Zeit: die Anlage meldet ihre eigene Zeit
      sub.push(esc(this._t("since", { time: this._fmtTime(attrs.state_since || st.last_changed) })));
    }
    // Während Eingangsverzögerung und Alarm steht hier, was ausgelöst hat. Wer scharf geschaltet hat, steht in einer eigenen Zeile
    // darunter (1.11.0): vorher stand "Alarm · seit 07:16 · Leo", als hätte Leo den Alarm ausgelöst.
    const alarmish = state === "pending" || state === "triggered";
    if (alarmish && attrs.triggered_by) sub.push(esc(this._name(attrs.triggered_by)));
    else if (attrs.changed_by && (!alarmish || !attrs.arm_mode)) sub.push(esc(attrs.changed_by));
    const armedKey = alarmish ? { home: "stateArmedHome", away: "stateArmedAway", night: "stateArmedNight" }[attrs.arm_mode] : null;
    const armedLine = armedKey
      ? `<div class="ag-sys-sub ag-sys-armed">${ic(MODE_ICON[attrs.arm_mode], 14)}<span>${esc([`${this._t(armedKey)}${attrs.armed_at ? ` ${this._t("since", { time: this._fmtTime(attrs.armed_at) })}` : ""}`, attrs.armed_by || (attrs.armed_at ? "" : attrs.changed_by)].filter(Boolean).join(" · "))}</span></div>`
      : "";
    // Auswahl des Modus; während Verzögerung zählt der Zielmodus, bei Alarm ist nichts gewählt
    const current = state === "disarmed" ? "off" : ARMED[state] || (state === "arming" ? attrs.arm_mode : null);
    const modes = ["off", ...s.modes];
    const seg = `<div class="ag-seg" data-seg="mode-${esc(s.entry_id)}">${modes
      .map((m) => `<button data-act="mode" data-entry="${esc(s.entry_id)}" data-mode="${m}" class="${m === current ? "on" : ""}" ${st ? "" : "disabled"}>${ic(MODE_ICON[m], 16)}<span>${esc(this._t(MODE_KEY[m]))}</span></button>`)
      .join("")}</div>`;
    // "Bereit für" je Modus (Variante B: Text mit Häkchen oder Warnzeichen, verständlich auch ohne Farben)
    let ready = "";
    let blockers = "";
    if (state === "disarmed") {
      // Offen oder (seit 1.87.0) nicht erreichbar mit "Muss beim Scharfschalten erreichbar sein": beides verhindert das Scharfschalten
      const per = s.modes.map((m) => [m, this._blocking(s, m), this._unreachable(s, m)]);
      ready = `<div class="ag-ready"><span class="ag-t2">${esc(this._t("readyFor"))}</span>${per.map(([m, b, g]) => `<span class="ag-rchip ${b.length || g.length ? "no" : "ok"}">${ic(b.length || g.length ? "alert" : "check", 14)}${esc(this._t(MODE_KEY[m]))}</span>`).join("")}</div>`;
      const row = (id, key) => `<div class="ag-row"><span class="ag-mini warn">${ic((DC[this._sensor(id).device_class] || ["sensor"])[0], 16)}</span><span class="ag-grow">${esc(this._t(key, { name: this._name(id) }))}</span></div>`;
      const open = [...new Set(per.flatMap(([, b]) => b))];
      const gone = [...new Set(per.flatMap(([, , g]) => g))];
      blockers = open.map((id) => row(id, "isOpen")).join("") + gone.map((id) => row(id, "isUnreachable")).join("");
    }
    // Scharf: schwacher roter Verlauf von unten wie bei den Karten der Sensoren; je Modus dunkler (Anwesend hell, Nacht mittel, Abwesend dunkel). Deaktiviert: grün
    // Alarm: dieselbe rote Kachel wie "scharf", am kräftigsten (vorher verlor die Kachel im Alarm ihr Rot)
    const armedClass = ARMED[state] ? ` ag-armed ag-armed-${ARMED[state]}` : state === "triggered" ? " ag-armed ag-alarmed" : state === "disarmed" ? " ag-disarmed" : "";
    return `<div class="ag-card ag-sys${armedClass}" data-system="${esc(s.entry_id)}"><div class="ag-sys-top"><div class="ag-shield" style="background:${look.solid ? look.color : look.soft};color:${look.solid ? "#fff" : look.color}">${ic(look.icon, 28)}</div>
      <div style="flex:1;min-width:0"><h2>${esc(s.title)}</h2><div class="ag-sys-state" style="color:${look.color}">${esc(look.text)}</div><div class="ag-sys-sub">${sub.join(" · ")}</div>${armedLine}</div>
      <button class="ag-cbtn" data-act="more" data-entity="${esc(s.entity_id)}" aria-label="${esc(s.title)}">${ic("chevRight", 16)}</button></div>
      ${seg}${ready || blockers ? `<div class="ag-rows">${ready}${blockers}</div>` : ""}</div>`;
  }

  // Kachel mit Warnungen oder "Alles in Ordnung"; ein Tipp filtert die Liste darunter
  _statusTile() {
    const rows = this.list.rows();
    // Ausnahmen der Wartungsmeldungen (1.146.0, Entscheid des Nutzers 2026-12-05): ein ausgeschlossener Sensor zählt dafür nicht als Problem
    // (wie die Statusentität); in der Liste und auf dem Plan bleibt sein Zustand sichtbar
    const ex = this._data?.notify?.exclude || {};
    const noOffline = new Set(ex.sensor_unavailable || []);
    const noBattery = new Set(ex.battery_low || []);
    const offline = rows.filter((r) => r.gone && !noOffline.has(r.id)).length;
    const low = rows.filter((r) => r.low && !noBattery.has(r.id)).length;
    const alarms = this._systems().filter((s) => this._state(s.entity_id)?.state === "triggered");
    const items = [
      ...alarms.map((s) => `<div class="ag-row"><span class="ag-mini err">${ic("alert", 16)}</span><span class="ag-grow">${esc(this._t("warnAlarm", { name: s.title }))}</span></div>`),
      ...(offline ? [`<button class="ag-row ag-rowbtn" data-list="filter" data-filter="offline"><span class="ag-mini err">${ic("offline", 16)}</span><span class="ag-grow">${esc(this._t("warnOffline", { count: offline }))}</span><span class="ag-cbtn">${ic("chevRight", 16)}</span></button>`] : []),
      ...(low ? [`<button class="ag-row ag-rowbtn" data-list="filter" data-filter="battery"><span class="ag-mini warn">${ic("battery", 16)}</span><span class="ag-grow">${esc(this._t("warnBattery", { count: low }))}</span><span class="ag-cbtn">${ic("chevRight", 16)}</span></button>`] : []),
    ];
    items.push(...this.cameras.statusRows()); // Kameras ohne Bild (2.48.0)
    // Selbsttest (1.65.0, Wunsch des Nutzers): die Zeile steht immer da, mit der Zeit der letzten Prüfung; Befunde zählen mit ("N brauchen Aufmerksamkeit").
    // Sind HealthCheck-Dienste eingerichtet (1.68.0, Wunsch des Nutzers 2026-11-19, 18:36), ist sie in der Mitte geteilt: links der Selbsttest, rechts
    // die Dienste, je mit farbigem Symbol, gleich hoch wie bisher. Ohne Dienste wie bisher, ohne Einladung, einen einzurichten.
    const hcHalf = this.healthcheck.tileHalf();
    const stHalf = hcHalf ? this.selftest.tileHalf() : "";
    const st = hcHalf && stHalf ? `<div class="ag-row ag-split">${stHalf}${hcHalf}</div>` : this.selftest.tileRow();
    const stCount = this.selftest.problems().length;
    const count = items.length + (stCount ? 1 : 0);
    if (!count) {
      return `<div class="ag-card ag-sys ag-status ok"><div class="ag-sys-top"><div class="ag-shield" style="background:var(--ag-success-soft);color:var(--ag-success)">${ic("check", 28)}</div>
        <div><div class="ag-label">${esc(this._t("statusTitle"))}</div><h2>${esc(this._t("statusOk"))}</h2><div class="ag-sys-sub">${esc(this._t("statusOkText"))}</div></div></div>${st ? `<div class="ag-rows">${st}</div>` : ""}</div>`;
    }
    return `<div class="ag-card ag-sys ag-status warn"><div class="ag-sys-top"><div class="ag-shield" style="background:var(--ag-warning-soft);color:var(--ag-warning-text)">${ic("alert", 28)}</div>
      <div><div class="ag-label">${esc(this._t("statusTitle"))}</div><h2>${esc(this._t("warnTitle", { count }))}</h2></div></div><div class="ag-rows">${items.join("")}${st}</div></div>`;
  }

  _alarmBand(s) {
    const st = this._state(s.entity_id);
    const sensor = st?.attributes?.triggered_by;
    const text = sensor ? this._t("alarmBy", { sensor: this._name(sensor), time: this._fmtTime(st.attributes?.state_since || st.last_changed) }) : "";
    return `<div class="ag-alarm" role="alert">${ic("alert", 30)}<div><b>${esc(this._t("alarmTitle", { name: s.title }))}</b><div style="opacity:.9;font-size:13px;margin-top:2px">${esc(text)}</div></div>
      <div class="ag-alarm-btns"><button class="ag-btn" data-act="ack" data-entry="${esc(s.entry_id)}" title="${esc(this._t("ackHint"))}">${ic("check", 18)}${esc(this._t("ack"))}</button>
      <button class="ag-btn" data-act="mode" data-entry="${esc(s.entry_id)}" data-mode="off">${ic("shieldOff", 18)}${esc(this._t("disarm"))}</button></div></div>`;
  }

  _eventText(e) {
    const mode = this._t(MODE_KEY[e.mode] || "modeAway");
    const sensor = e.sensor ? this._name(e.sensor) : "";
    let text;
    if (e.kind === "sensor_offline") text = this._t("evOffline", { sensor });
    // 2.17.0 (Wunsch des Nutzers 2026-12-14): der gemeldete Ausfall ist vorbei, mit seiner Dauer
    else if (e.kind === "sensor_back") text = this._t("evBack", { sensor, dur: fmtDur(e.seconds ?? 0) });
    // 1.141.0 (Code-Review M4): in der Ausgangsverzögerung geöffnet, beim Scharfwerden noch offen
    else if (e.kind === "sensor_open_armed") text = this._t("evOpenArmed", { sensor });
    else if (e.kind === "sensor_report") text = this._t("evReported", { sensor });
    else if (e.kind === "acknowledged") text = this._t("evAcknowledged", { by: e.by || "?" });
    else if (e.kind === "silenced") text = this._t("evSilenced", { by: e.by || "?" });
    else if (e.kind === "unconfirmed") text = this._t("evUnconfirmed", { sensor });
    else if (e.kind === "schedule_skipped") {
      // Einträge bis 1.43 (Zeitplan)
      const action = e.action === "off" ? this._t("schOff") : this._t("schArm", { mode: this._t(MODE_KEY[e.action] || "modeAway") });
      text = this._t(e.reason === "alarm" ? "evScheduleSkippedAlarm" : "evScheduleSkipped", { action });
    }
    else if (e.kind === "routine_skipped") {
      const why = e.reason === "state" ? this._t("evRtWhyState", { state: this.systemUi.rt.stateName(e.at) })
        : e.reason === "armed_mode" ? this._t("evRtWhyArmedMode") : e.reason === "mode" ? this._t("evRtWhyMode") : this._t("evRtWhyAlarm");
      text = this._t("evRoutineSkipped", { routine: e.routine || "?", why });
    }
    else if (e.kind === "monitor_out" || e.kind === "monitor_ok") text = this._t(e.kind === "monitor_out" ? "evMonitorOut" : "evMonitorOk", { rule: e.monitor || "?" });
    else if (e.kind === "arm_failed") {
      // Nicht erreichbare Sensoren (1.87.0) in einem eigenen Satz
      const parts = [];
      if ((e.sensors || []).length || !(e.unreachable || []).length) parts.push(this._t("evArmFailed", { mode, sensors: (e.sensors || []).map((x) => this._name(x)).join(", ") }));
      if ((e.unreachable || []).length) parts.push(this._t("evArmFailedUnreachable", { mode, sensors: e.unreachable.map((x) => this._name(x)).join(", ") }));
      text = parts.join(" ");
    }
    // 1.87.0 (Code-Review): weiterer Sensor im Alarm, Nachalarm, Sensor nach Ausfall offen, falsche Codes und Sperre
    else if (e.kind === "sensor_again") text = this._t("evAgain", { sensor });
    else if (e.kind === "realarm") text = this._t("evRealarm", { n: e.count ?? 1 });
    else if (e.kind === "sensor_back_open") text = this._t(e.alarm ? "evBackOpenAlarm" : "evBackOpen", { sensor });
    else if (e.kind === "code_failed") text = this._t("evCodeFailed", { n: e.attempts ?? 1 });
    else if (e.kind === "code_locked") text = this._t("evCodeLocked", { minutes: Math.max(1, Math.round((e.seconds || 60) / 60)) });
    else if (ARMED[e.state]) text = this._t("evArmed", { mode });
    else if (e.state === "arming") text = this._t("evArming", { mode });
    else if (e.state === "disarmed") text = this._t("evDisarmed");
    else if (e.state === "pending") text = this._t("evPending", { sensor });
    else if (e.state === "triggered") text = sensor ? this._t("evTriggered", { sensor }) : this._t("evTriggeredManual");
    else text = e.state;
    return e.by && !e.kind ? `${text} · ${e.by}` : text;
  }

  // ----- Konfiguration -----

  _renderConfig(full) {
    const narrow = this.hasAttribute("narrow");
    if (full || !this._view.querySelector(".ag-cfg")) {
      const label = (key) => this._t(narrow ? `${key}Short` : key);
      const subs = this._segHtml("sub", [["sensors", label("subSensors"), "sensor"], ["actions", label("subActions"), "power"], ["notify", label("subNotify"), "bell"], ["system", label("subSystem"), "shield"]], this._sub, "data-sub", "small ag-subs");
      // (Symbole seit 1.13.3 auf jeder Ebene und jedem Gerät, links vom Text; "Aktionen" trägt das Symbol, das eine Aktion auch im Protokoll hat)
      const systems = this._systems();
      const body = !systems.length ? this._emptyHtml() : this._cfgUi.html();
      this._lastHtml.delete(this._view);
      // Die Seite gleitet von der Seite herein, wenn der Reiter wechselt (nicht bei jedem Neuaufbau)
      const slide = this._slide || "";
      this._slide = "";
      this._keepScroll(() => (this._view.innerHTML = `<div class="ag-cfg ag-head ${narrow ? "narrow" : ""}">${subs}</div><div class="ag-pane ${slide}">${body}</div>`));
    }
    if (!this._systems().length) return;
    // Nie neu aufbauen, während ein Eingabefeld den Fokus hat (Cursor bliebe nicht stehen)
    const focused = this._root.activeElement && this._view.contains(this._root.activeElement) && /INPUT|TEXTAREA/.test(this._root.activeElement.tagName);
    if (full || !focused || this._sub === "sensors") this._cfgUi.render();
  }

  // Kopfzeile in jedem Reiter gleich: Name der Anlage (bei mehreren ein Dropdown), Knöpfe für Alarm, Überwachung und Assistent (_sysBar)
  _fillHeadSys() {
    const slot = this._content?.querySelector(".ag-headsys");
    if (!slot) return;
    const systems = this._systems();
    const cur = this._system();
    this._setHtml(slot, systems.length && cur ? this._sysBar(systems, cur) : "");
    // Ein Reiterwechsel baut den ganzen Inhalt neu auf: läuft gerade eine Welle, setzt sie sich an der Stelle fort, wo sie war (nie abgebrochen, Wunsch des Nutzers 2026-11-23)
    if (this._waving) {
      const skip = Math.max(0, Math.round(performance.now() - this._waveAt));
      for (const btn of slot.querySelectorAll(".ag-wzbtn")) {
        btn.style.setProperty("--ag-wskip", `${skip}ms`);
        btn.classList.add("wave");
      }
    }
    this._waveLater();
  }

  // Roter Kreis im Kopf nach einem Alarm (1.82.0, Wunsch des Nutzers 2026-11-22): Alarmzeichen im Kreis, rundherum derselbe Komet mit demselben Aufblitzen wie beim
  // Zauberstab (ohne Stab). Er steht für die ganze Anlage, bis jemand ihn antippt oder den Alarm im Protokoll öffnet (`alarm_unseen` vom Server, `alarm_seen`). Nur
  // echte Alarme, wie das Protokoll sie aufzeichnet. Er ist ein Knopf des Zauberstab-Aufbaus (Klasse ag-wzbtn): die Welle läuft gemeinsam und gleichzeitig.
  _alarmBtn(cur) {
    const unseen = cur.alarm_unseen;
    if (!unseen) return "";
    const tip = this._t(unseen.running ? "alBtnRunning" : "alBtnNew");
    return `<button class="ag-wzbtn ag-albtn" data-act="alarm-open" title="${esc(tip)}" aria-label="${esc(tip)}"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">${ic("alert", 22).replace(/^<svg[^>]*>|<\/svg>$/g, "")}</svg><span class="ag-wzbtn-dot"></span></button>`;
  }

  // Oranger Kreis im Kopf nach einem Vorfall der Überwachung (1.130.0, Wunsch des Nutzers 2026-12-03): wie der rote Kreis des Alarms aufgebaut, aber
  // orange und mit dem Auge; er steht für die ganze Anlage, bis jemand ihn antippt oder den Vorfall im Protokoll öffnet (`incident_unseen`)
  _watchBtn(cur) {
    const unseen = cur.incident_unseen;
    if (!unseen) return "";
    const tip = this._t(unseen.running ? "wtBtnRunning" : "wtBtnNew");
    return `<button class="ag-wzbtn ag-albtn ag-wtbtn" data-act="watch-open" title="${esc(tip)}" aria-label="${esc(tip)}"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">${ic("eye", 22).replace(/^<svg[^>]*>|<\/svg>$/g, "")}</svg><span class="ag-wzbtn-dot"></span></button>`;
  }

  _openWatch() {
    const unseen = this._system()?.incident_unseen;
    this.log.watchOpen = new Set(unseen ? [unseen.id] : []);
    this.log.pane = "watch";
    if (unseen) this.log.range = "all"; // der Vorfall ist zu sehen, auch wenn er vor dem gewählten Zeitraum liegt (die gemerkte Wahl bleibt)
    this._tab = "log";
    this._savePref("tab", "log");
    this._render();
    if (unseen) this._markWatchSeen(this._sel, unseen.id);
  }

  async _markWatchSeen(entryId, incidentId, seen = true) {
    const sys = (this._data?.systems || []).find((s) => s.entry_id === entryId);
    try {
      await this._hass.callWS({ type: "alarmageddon/incident_seen", entry_id: entryId, incident: incidentId, seen });
      if (seen) {
        if (sys?.incident_unseen && String(sys.incident_unseen.id) <= String(incidentId)) sys.incident_unseen = null;
      } else if (sys && (!sys.incident_unseen || String(sys.incident_unseen.id) < String(incidentId))) {
        sys.incident_unseen = { id: incidentId, running: false };
      }
      this._fillHeadSys();
      return true;
    } catch {
      return false;
    }
  }

  // Tippen auf den Kreis: Protokoll › Alarme mit dem neuesten Alarm aufgeklappt; er gilt damit als gesehen
  _openAlarm() {
    const unseen = this._system()?.alarm_unseen;
    // Aufgeklappt wird der Alarm, den der Kreis meint (der neueste ungelesene)
    this.log.touched = Boolean(unseen);
    this.log.open = new Set(unseen ? [unseen.id] : []);
    this.log.expandFirst = !unseen;
    this.log.reveal = unseen ? String(unseen.id) : "newest"; // zu sehen, auch wenn er vor dem gewählten Zeitraum liegt (1.91.0)
    this.log.pane = "alarms";
    this._tab = "log";
    this._savePref("tab", "log");
    this._render();
    if (unseen) this._markAlarmSeen(this._sel, unseen.id);
  }

  // Einen Alarm als gesehen melden (Tippen auf den Kreis oder Öffnen des Alarms im Protokoll): der Server merkt es für die ganze Anlage
  async _markAlarmSeen(entryId, recordId, seen = true) {
    const sys = (this._data?.systems || []).find((s) => s.entry_id === entryId);
    try {
      await this._hass.callWS({ type: "alarmageddon/alarm_seen", entry_id: entryId, recording: recordId, seen });
      if (seen) {
        if (sys?.alarm_unseen && String(sys.alarm_unseen.id) <= String(recordId)) sys.alarm_unseen = null; // ein neuerer ungelesener Alarm lässt den Kreis stehen
      } else if (sys && (!sys.alarm_unseen || String(sys.alarm_unseen.id) < String(recordId))) {
        // Als ungelesen markiert (Wunsch des Nutzers): der Kreis erinnert wieder, er zeigt den neuesten ungelesenen Alarm
        sys.alarm_unseen = { id: recordId, running: false };
      }
      this._fillHeadSys();
      return true;
    } catch {
      return false; // der Kreis bleibt, wie er war, bis es klappt
    }
  }

  // Knopf des Einrichtungsassistenten im Kopf (1.71.0; Wunsch des Nutzers 2026-11-20, 11:38, Mockup assistent-knopf-v1; Entscheide 11:48: Variante A
  // "Schwung", nur solange der Assistent nicht fertig ist, Bewegung immer). Er erinnert daran, dass der Assistent noch da ist ("Später", "Nicht mehr
  // anzeigen", offen) und führt beim gemerkten Schritt weiter, wie "Fortsetzen" unter Konfiguration › Anlage (offene Änderungen fragen vorher).
  // Nach "Fertig" und nach "Nicht mehr anzeigen" gibt es ihn nicht mehr; "Von vorn" und "Fortsetzen" stehen dann nur unter Konfiguration › Anlage.
  _wizardBtn(cur) {
    const w = cur.wizard;
    // "Nicht mehr anzeigen" (hidden) blendet den Knopf aus (Wunsch des Nutzers 2026-11-23, ersetzt den Entscheid von 1.71.0); von Hand startet man den Assistenten unter Konfiguration › Anlage
    if (!w || w.state === "done" || w.state === "hidden") return "";
    const step = this.wizard.number(w.step) > 0 ? w.step : "welcome";
    const tip = step === "welcome" ? this._t("wzBtnStart") : this._t("wzBtnResume", { n: this.wizard.number(step), step: this._t(`wzS_${step}`) });
    // Der Zauberstab des Panels (Symbol "wand") in Teilen: der Stab schwingt um den Griff, die drei Sterne blitzen nacheinander auf
    const svg = `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><g class="ag-wzstick"><path fill="currentColor" d="${WAND_STICK}"/></g>${WAND_STARS.map((d, i) => `<g class="ag-wzstar s${i}"><path fill="currentColor" d="${d}"/></g>`).join("")}</svg>`;
    return `<button class="ag-wzbtn" data-wz="run" data-step="${esc(step)}" title="${esc(tip)}" aria-label="${esc(tip)}">${svg}<span class="ag-wzbtn-dot"></span></button>`;
  }

  // Der Zauberstab bewegt sich: WAVE_MS nachdem der Knopf zu sehen ist (nach dem Laden der Daten, oder später, wenn er erst dann erscheint, etwa nach
  // "Später" im Assistenten), dann nach jeweils WAVE_PAUSE_MS Pause wieder (seit 1.73.0, Wunsch des Nutzers 2026-11-20, 21:29): erst der Stab mit den
  // Sternen, dann die Sternschnuppe wie im Device Panel. Nie bei jedem Wechsel des Reiters ein Neustart: ein Zeitgeber läuft, bis der Knopf verschwindet
  // (Assistent fertig). "Bewegung reduzieren" gilt hier bewusst nicht (Entscheid des Nutzers 2026-11-20, 11:48: "immer animieren")
  // Seit 1.82.0 gehören auch der rote Kreis nach einem Alarm (.ag-albtn) dazu: alle Knöpfe des Kopfes tragen die Klasse ag-wzbtn und bekommen "wave" im selben Augenblick,
  // so fahren die Kometen gleichzeitig los und blitzen gleichzeitig auf. Erscheint der Kreis, während der Zauberstab in der Pause ist, beginnt die nächste Welle bald.
  _waveLater() {
    const buttons = this._content?.querySelectorAll(".ag-headsys .ag-wzbtn");
    const alarm = Boolean(this._content?.querySelector(".ag-headsys .ag-albtn"));
    if (!buttons?.length) return;
    if (alarm && !this._alShown && !this._waving) {
      this._alShown = true;
      clearTimeout(this._wzWaveTimer);
      this._wzWaveTimer = null;
      this._waveSchedule(AL_WAVE_MS);
      return;
    }
    if (!alarm) this._alShown = false;
    if (this._wzWaveTimer) return;
    this._waveSchedule(WAVE_MS);
  }

  _waveSchedule(delay) {
    this._wzWaveTimer = setTimeout(() => {
      const buttons = this._content?.querySelectorAll(".ag-headsys .ag-wzbtn");
      if (!buttons?.length) {
        this._wzWaveTimer = null; // kein Knopf mehr: `_waveLater` startet neu, wenn er wieder erscheint
        return;
      }
      this._wzWaved = true;
      this._waving = true;
      this._waveAt = performance.now();
      for (const btn of buttons) btn.classList.add("wave");
      this._wzWaveTimer = setTimeout(() => {
        this._waving = false;
        for (const btn of this._content?.querySelectorAll(".ag-headsys .ag-wzbtn") || []) btn.classList.remove("wave");
        this._waveSchedule(WAVE_PAUSE_MS);
      }, WAVE_LEN_MS);
    }, delay);
  }

  _sysBar(systems, cur) {
    const title = systems.length > 1
      ? `<select class="ag-select" data-act="system" aria-label="${esc(this._t("groupsSystem"))}">${systems.map((x) => `<option value="${esc(x.entry_id)}" ${x.entry_id === this._sel ? "selected" : ""}>${esc(x.title)}</option>`).join("")}</select>`
      : `<h2 class="ag-systitle">${esc(cur.title)}</h2>`;
    // Anlage hinzufügen (1.31.0): öffnet einen eigenen Dialog, nicht Home Assistant; am Computer mit Text, auf dem Handy nur das Plus.
    // Den Knopf "Integration in HA öffnen" gibt es seit 1.82.0 nicht mehr (Wunsch des Nutzers 2026-11-22)
    const add = this._t("addSystem");
    const text = this.hasAttribute("narrow") ? "" : esc(add);
    // Den Bleistift zum Umbenennen gibt es seit 1.94.0 nicht mehr (Wunsch des Nutzers 2026-11-28: selten gebraucht, aber ein fester Platz in jeder Ansicht):
    // "Umbenennen" steht unter Konfiguration › Anlage › Allgemein
    // Nur im Reiter "Konfig." (2.14.0, Wunsch des Nutzers 2026-12-13): eine Anlage anzulegen ist Einrichtung, in Übersicht und Protokoll nahm das Plus nur Platz
    const addBtn = this._tab === "config" ? `<button class="ag-btn ${text ? "" : "ag-btn-ic"}" data-act="add" aria-label="${esc(add)}" title="${esc(add)}">${ic("plus", 18)}${text}</button>` : "";
    return `${title}${this._alarmBtn(cur)}${this._watchBtn(cur)}${this._wizardBtn(cur)}<span class="ag-grow"></span>${addBtn}`;
  }

  // Easter Egg: das Logo zoomt aus seiner Lage in die Mitte; das Schild dreht sich, ein Lichtkegel kreist wie bei einer
  // Sirenenleuchte. Die Einstellung "Bewegung reduzieren" gilt hier bewusst nicht (Vorgabe des Nutzers, 2026-11-12).
  _openEgg(logo) {
    if (this._root.querySelector(".ag-egg")) return;
    // Schild als Körper: dieselbe Form in 22 Ebenen hintereinander (je 1,2 px), vorn und hinten mit Wulst und Glanz. Die Seitenwand
    // ist dunkler und aus demselben Farbverlauf; so entsteht die Dicke beim Drehen.
    const shape = (stroke, grow = 0, extra = "") => `<path d="M128 36 L204 64 V122 C204 170 172 204 128 222 C84 204 52 170 52 122 V64 Z" fill="none" stroke="${stroke}" stroke-width="${22 + grow}" stroke-linejoin="round" ${extra}/><path d="M94 164 L128 92 L162 164" fill="none" stroke="${stroke}" stroke-width="${18 + grow}" stroke-linecap="round" stroke-linejoin="round" ${extra}/><path d="M110 138 H146" fill="none" stroke="${stroke}" stroke-width="${16 + grow}" stroke-linecap="round" ${extra}/>`;
    const svg = (inner) => `<svg viewBox="22 22 212 212" aria-hidden="true">${inner}</svg>`;
    const defs = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
      <linearGradient id="ag-egg-g" x1="40" y1="24" x2="216" y2="232" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFB45E"/><stop offset=".5" stop-color="#FF6A3D"/><stop offset="1" stop-color="#E5304A"/></linearGradient>
      <linearGradient id="ag-egg-s" x1="40" y1="24" x2="216" y2="232" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#C8642B"/><stop offset=".5" stop-color="#A63A24"/><stop offset="1" stop-color="#7C1830"/></linearGradient>
      <linearGradient id="ag-egg-e" x1="40" y1="24" x2="216" y2="232" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#E08A3C"/><stop offset=".5" stop-color="#C9482B"/><stop offset="1" stop-color="#9A2036"/></linearGradient>
      <linearGradient id="ag-egg-hi" x1="40" y1="24" x2="216" y2="232" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity=".8"/><stop offset=".55" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <linearGradient id="ag-egg-sh" x1="20" y1="60" x2="240" y2="190" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".42" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".95"/><stop offset=".58" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    </defs></svg>`;
    // Vorder- und Rückseite: dunkle Kante, Farbfläche, heller Wulst in der Mitte (rund wie ein Rohr)
    const face = shape("url(#ag-egg-e)", 2) + shape("url(#ag-egg-g)", -3) + shape("url(#ag-egg-hi)", -14);
    const LAYERS = 22, DEPTH = 26;
    const z = (i) => -DEPTH / 2 + (i * DEPTH) / (LAYERS - 1);
    let body = "";
    for (let i = 1; i < LAYERS - 1; i += 1) body += `<div class="ag-egg-l side" data-z="${z(i)}">${svg(shape("url(#ag-egg-s)"))}</div>`;
    const layers = `<div class="ag-egg-l back" data-z="${-DEPTH / 2}" data-back="1">${svg(face)}</div>${body}<div class="ag-egg-l front" data-z="${DEPTH / 2}">${svg(face)}</div><div class="ag-egg-l shine" data-z="${DEPTH / 2 + 0.6}">${svg(shape("url(#ag-egg-sh)", -3))}</div>`;
    const egg = this.ownerDocument.createElement("div");
    egg.className = this.hasAttribute("narrow") ? "ag-egg full" : "ag-egg"; // auf dem Handy bildfüllend
    egg.setAttribute("role", "dialog");
    egg.setAttribute("aria-modal", "true");
    egg.setAttribute("aria-label", "Alarmageddon");
    const version = this._data?.version;
    egg.innerHTML = `${defs}<div class="ag-egg-scrim"></div><div class="ag-egg-pop" tabindex="-1"><div class="ag-egg-stage"><div class="ag-egg-beam"></div><div class="ag-egg-glow"></div><div class="ag-egg-tilt"><div class="ag-egg-logo">${layers}</div></div><div class="ag-egg-floor"></div></div><h2>Alarmageddon</h2>${version ? `<div class="ag-egg-v">${esc(this._t("eggVersion", { v: version }))}</div>` : ""}<span class="ag-egg-x">${esc(this._t("eggClose"))}</span></div>`;
    this._root.appendChild(egg);
    const pop = egg.querySelector(".ag-egg-pop");
    // Tiefe der Ebenen in Pixel, passend zur Grösse der Bühne (200 px = 1)
    const unit = (egg.querySelector(".ag-egg-stage").getBoundingClientRect().width || 200) / 200;
    for (const l of egg.querySelectorAll(".ag-egg-l")) l.style.transform = `translateZ(${Number(l.dataset.z) * unit}px)${l.dataset.back ? " rotateY(180deg)" : ""}`;
    const scrim = egg.querySelector(".ag-egg-scrim");
    const a = logo.getBoundingClientRect();
    const b = pop.getBoundingClientRect();
    const dx = a.left + a.width / 2 - (b.left + b.width / 2);
    const dy = a.top + a.height / 2 - (b.top + b.height / 2);
    const from = `translate(${dx}px, ${dy}px) scale(${a.width / b.width}) rotate(-200deg)`;
    pop.animate([{ opacity: 0, transform: from }, { opacity: 1, offset: 0.25 }, { opacity: 1, transform: "none" }], { duration: 700, easing: "cubic-bezier(.2,.9,.25,1.1)" });
    scrim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500 });
    pop.focus({ preventScroll: true });
    let closing = false;
    const close = () => {
      if (closing) return;
      closing = true;
      this.ownerDocument.removeEventListener("keydown", onKey, true);
      pop.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: from }], { duration: 380, easing: "ease-in", fill: "forwards" });
      scrim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, fill: "forwards" }).onfinish = () => egg.remove();
    };
    const onKey = (ev) => { if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); close(); } };
    this.ownerDocument.addEventListener("keydown", onKey, true);
    egg.addEventListener("click", close);
  }

  _openRename() {
    const s = this._system();
    if (!s) return;
    const dlg = this._root.getElementById("ag-rename");
    dlg.innerHTML = `<form class="ag-dlg-body" data-form="rename" data-entry="${esc(s.entry_id)}">
      ${iconTitle("pencil", "ag-tint ag-tint-name on", this._t("renameTitle"))}
      ${chapter(this._t("renameLabel"), `<input class="ag-input" id="ag-rename-input" type="text" maxlength="60" value="${esc(s.title)}" required style="width:100%;box-sizing:border-box" aria-label="${esc(this._t("renameLabel"))}">`)}
      <label class="ag-orow ag-rename-ids"><div class="ag-otx"><b>${esc(this._t("renameIds"))}</b><small>${txt(this._t("renameIdsHint"))}</small></div>
        <button type="button" class="ag-toggle" data-act="rename-ids" role="switch" aria-checked="false" aria-label="${esc(this._t("renameIds"))}"></button></label>
      <div class="ag-dlg-err" aria-live="polite"></div>
      <div class="ag-dlg-btns"><button type="button" class="ag-btn" data-act="close-rename">${ic("close", 18)}${esc(this._t("cancel"))}</button><button class="ag-btn primary" type="submit">${esc(this._t("renameSave"))}</button></div></form>`;
    dlg.showModal();
    const input = dlg.querySelector("input");
    input.focus();
    input.select();
  }

  async _rename(form) {
    const dlg = this._root.getElementById("ag-rename");
    const err = dlg.querySelector(".ag-dlg-err");
    const name = form.querySelector("input").value.trim();
    if (!name) { err.textContent = this._t("renameEmpty"); return; }
    const regen = form.querySelector('[data-act="rename-ids"]').classList.contains("on");
    try {
      await this._hass.callWS({ type: "alarmageddon/rename", entry_id: form.dataset.entry, name, regenerate_ids: regen });
    } catch (e) {
      err.textContent = e?.code === "name_taken" ? this._t("renameTaken") : e?.code === "name_required" ? this._t("renameEmpty") : this._t("errGeneric", { message: errText(e) });
      return;
    }
    this._closeDialog("ag-rename");
    await this._fetch();
    // Der Name steht in der Kopfzeile, die sonst nur beim Wechsel von Reiter oder Anlage neu aufgebaut wird
    if (this._tab === "config") this._renderView(true);
  }

  // Anlage löschen (1.32.0): Warnung mit dem, was verschwindet und was bleibt; der Knopf wird erst frei, wenn der Name der Anlage
  // eingetippt ist. Nur bei deaktivierter Anlage (der Server lehnt sonst ab). Eine Sicherung vorher ist ein Schalter, standardmässig an.
  _openDelete() {
    const s = this._system();
    if (!s) return;
    const dlg = this._root.getElementById("ag-delete");
    if (this._state(s.entity_id)?.state !== "disarmed") {
      this._toast(this._t("delNotDisarmed"));
      return;
    }
    const li = (key) => `<li>${esc(this._t(key))}</li>`;
    dlg.innerHTML = `<form class="ag-dlg-body" data-form="delete" data-entry="${esc(s.entry_id)}" data-name="${esc(s.title)}">
      ${dangerTitle("trash", this._t("delDialogTitle", { name: s.title }))}
      <div class="ag-delwarn">${esc(this._t("delIrreversible"))}</div>
      <div class="ag-delbox"><b>${esc(this._t("delGoes"))}</b><ul>${li("delGoes1")}${li("delGoes2")}${li("delGoes3")}${this._systems().length === 1 ? li("delGoes4") : ""}</ul>
        <b>${esc(this._t("delStays"))}</b><ul>${this._systems().length > 1 ? li("delStays1") : ""}${li("delStays2")}${li("delStays3")}${(Array.isArray(this._data?.healthchecks) ? this._data.healthchecks.length : 0) > 0 ? `<li>${esc(this._t("rsSChecks", { n: this._data.healthchecks.length }))}</li>` : ""}${(this._data?.recipient_groups?.own?.length || 0) > 0 ? `<li>${esc(this._t("rsSGroups", { n: this._data.recipient_groups.own.length }))}</li>` : ""}${(Array.isArray(this._data?.custom_sounds) ? this._data.custom_sounds.length : 0) > 0 ? `<li>${esc(this._t("rsSSounds", { n: this._data.custom_sounds.length }))}</li>` : ""}${li("delStays4")}</ul></div>
      <div class="ag-t2 ag-small">${txt(this._t("delOutside", { entity: s.entity_id }))}</div>
      <label class="ag-orow ag-rename-ids"><div class="ag-otx"><b>${esc(this._t("delBackup"))}</b><small>${txt(this._t("delBackupHint"))}</small></div>
        <button type="button" class="ag-toggle on" data-act="delete-backup" role="switch" aria-checked="true" aria-label="${esc(this._t("delBackup"))}"></button></label>
      <section class="ag-chap"><h3 class="ag-chap-t">${esc(this._t("delConfirmTitle"))}</h3><p class="ag-chap-h">${esc(this._t("delConfirmLabel"))} <b class="ag-delname">${esc(s.title)}</b></p>
        <input class="ag-input" id="ag-del-input" type="text" maxlength="60" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(this._t("delConfirmPlaceholder"))}" style="width:100%;box-sizing:border-box" aria-label="${esc(this._t("delConfirmTitle"))}"></section>
      <div class="ag-dlg-err" aria-live="polite"></div>
      <div class="ag-dlg-btns"><button type="button" class="ag-btn" data-act="close-delete">${ic("close", 18)}${esc(this._t("cancel"))}</button><button class="ag-btn danger" type="submit" disabled>${ic("trash", 18)}${esc(this._t("delConfirm"))}</button></div></form>`;
    dlg.showModal();
    this._focusEnd(dlg, dlg.querySelector("input"));
  }

  // Fenster mit dem Eingabefeld ganz unten (Löschen, Zurücksetzen; Meldung des Nutzers 2026-11-29: auf dem Handy öffnete sich das Fenster ganz
  // heruntergescrollt). Der Fokus auf das Feld öffnet auf dem Handy die Tastatur, und iOS scrollt dann zum Feld, `preventScroll` hilft dort nicht.
  // Darum: auf dem Handy kein Fokus (die Tastatur kommt beim Tippen aufs Feld), und das Fenster steht immer oben; am Computer bleibt der Fokus.
  _focusEnd(dlg, input) {
    const touch = this.hasAttribute("narrow") || !!window.matchMedia?.("(pointer: coarse)").matches;
    const top = () => {
      if (!dlg.open) return;
      for (const el of [dlg, dlg.querySelector(".ag-dlg-body")]) if (el && el.scrollTop) el.scrollTop = 0;
    };
    if (touch) {
      const a = this._root.activeElement;
      if (a && dlg.contains(a)) a.blur?.();
    } else input?.focus({ preventScroll: true });
    top();
    requestAnimationFrame(top);
    setTimeout(top, 250);
  }

  // Zurücksetzen auf Werkseinstellungen (1.93.0, Wunsch des Nutzers 2026-11-26): Warnung, auf Wunsch vorher ein Backup ("Vor Reset · Zeit"), dann der Server.
  // Wie beim Löschen muss man den Namen der Anlage eintippen, danach fragt _confirm noch einmal (1.98.0); die Anlage selbst bleibt, nur ihre
  // Einstellungen gehen, und ein Backup holt sie zurück.
  // "Was ist im Backup?" zum Aufklappen, im Fenster zum Zurücksetzen unter dem Schalter "Vorher ein Backup erstellen" (Wunsch des Nutzers 2026-11-28):
  // derselbe Text und dasselbe Element wie im Fenster "Backups anzeigen" (`systemUi._bkAbout`), hier ohne gemerkten Zustand (immer zu beim Öffnen)
  _bkAboutHtml() {
    return `<details class="ag-st-about ag-bk-about ag-rs-about"><summary>${ic("info", 16)}<span>${esc(this._t("bkAbout"))}</span></summary>${bkAboutBody(this._t("bkAboutText"))}</details>`;
  }

  _openReset() {
    const s = this._system();
    if (!s) return;
    if (this._state(s.entity_id)?.state !== "disarmed") {
      this._toast(this._t("rsNotDisarmed"));
      return;
    }
    const dlg = this._root.getElementById("ag-reset");
    dlg.innerHTML = `<form class="ag-dlg-body" data-form="reset" data-entry="${esc(s.entry_id)}" data-name="${esc(s.title)}">
      ${dangerTitle("restore", this._t("rsDialogTitle", { name: s.title }))}
      <div class="ag-resetplan"></div>
      <label class="ag-orow ag-rename-ids"><div class="ag-otx"><b>${esc(this._t("rsBackup"))}</b><small>${txt(this._t("rsBackupHint"))}</small></div>
        <button type="button" class="ag-toggle on" data-act="reset-backup" role="switch" aria-checked="true" aria-label="${esc(this._t("rsBackup"))}"></button></label>
      ${this._bkAboutHtml()}
      <label class="ag-orow ag-rename-ids"><div class="ag-otx"><b>${esc(this._t("rsClearLog"))}</b><small>${txt(this._t("rsClearLogHint"))}<strong class="ag-rsnote ag-rsnote-warn">${ic("alert", 16)}<span>${esc(this._t("rsClearLogNote"))}</span></strong></small></div>
        <button type="button" class="ag-toggle" data-act="reset-log" role="switch" aria-checked="false" aria-label="${esc(this._t("rsClearLog"))}"></button></label>
      <label class="ag-orow ag-rename-ids"><div class="ag-otx"><b>${esc(this._t("rsClearShared"))}</b><small>${txt(this._t("rsClearSharedHint"))}${this._systems().length === 1 ? "" : `<strong class="ag-rsnote ag-rsnote-no">${ic("close", 16)}<span>${esc(this._t("rsClearSharedOnlyLast"))}</span></strong>`}</small></div>
        <button type="button" class="ag-toggle" data-act="reset-shared" role="switch" aria-checked="false" aria-label="${esc(this._t("rsClearShared"))}"${this._systems().length === 1 ? "" : " disabled"}></button></label>
      <section class="ag-chap"><h3 class="ag-chap-t">${esc(this._t("delConfirmTitle"))}</h3><p class="ag-chap-h">${esc(this._t("delConfirmLabel"))} <b class="ag-delname">${esc(s.title)}</b></p>
        <input class="ag-input" id="ag-reset-input" type="text" maxlength="60" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(this._t("delConfirmPlaceholder"))}" style="width:100%;box-sizing:border-box" aria-label="${esc(this._t("delConfirmTitle"))}"></section>
      <div class="ag-dlg-err" aria-live="polite"></div>
      <div class="ag-dlg-btns"><button type="button" class="ag-btn" data-act="close-reset">${ic("close", 18)}${esc(this._t("cancel"))}</button><button class="ag-btn danger" type="submit" disabled>${ic("restore", 18)}${esc(this._t("rsConfirm"))}</button></div></form>`;
    this._resetPlan(dlg.querySelector("form"));
    dlg.showModal();
    // Wie beim Löschen: erst der Name der Anlage, dann ist der Knopf frei (Wunsch des Nutzers 2026-11-28)
    this._focusEnd(dlg, dlg.querySelector("#ag-reset-input"));
  }

  // Der Text oben zeigt genau, was mit den gewählten Schaltern passiert: Zahlen aus den Daten dieser Anlage, nur was es gibt (Wunsch des Nutzers 2026-11-28)
  _resetPlan(form) {
    const s = this._system(form.dataset.entry);
    const on = (act) => !!form.querySelector(`[data-act="${act}"]`)?.classList.contains("on");
    const single = this._systems().length === 1;
    const backup = on("reset-backup");
    const log = on("reset-log");
    const shared = single && on("reset-shared");
    const t = (k, v) => this._t(k, v);
    const count = (v) => (Array.isArray(v) ? v.length : 0);
    const steps = ["workflows", "workflows_after", "workflows_armed", "workflows_arming", "workflows_entry", "workflows_disarmed", "workflows_report"].reduce(
      (n, key) => n + Object.values(s?.[key] || {}).reduce((m, list) => m + count(list), 0),
      0,
    );
    const li = (key, n) => (n === undefined || n > 0 ? `<li>${esc(t(key, { n }))}</li>` : "");
    const goes = [
      li("rsGSensors", count(s?.sensors)), li("rsGCodes", count(s?.codes)), li("rsGSteps", steps), li("rsGRoutines", count(s?.routines)),
      li("rsGMonitors", count(s?.monitors) + count(s?.monitor_sensors)), li("rsGPlan", count(this._data?.plans?.systems?.[s?.entry_id]?.floors)), li("rsGSettings"),
      log ? li("rsGLog") : "",
      shared ? li("rsGPresets") + li("rsGChecks", count(this._data?.healthchecks)) + li("rsGGroups", count(this._data?.recipient_groups?.own)) + li("rsGSounds", count(this._data?.custom_sounds)) : "",
    ].join("");
    const stays = [
      li("rsSName"), li("rsSBackups"),
      log ? "" : li("rsSLog"),
      shared ? "" : li("rsSShared") + li("rsSChecks", count(this._data?.healthchecks)) + li("rsSGroups", count(this._data?.recipient_groups?.own)) + li("rsSSounds", count(this._data?.custom_sounds)),
    ].join("");
    form.querySelector(".ag-resetplan").innerHTML = `<div class="ag-delwarn">${esc(t(backup ? "rsWarnBackup" : "rsWarnNoBackup"))}</div>
      <div class="ag-delbox"><b>${esc(t("rsGoes"))}</b><ul>${goes}</ul><b>${esc(t("rsStays"))}</b><ul>${stays}</ul>
        <b>${esc(t("rsAfter"))}</b><ul>${li("rsAWizard")}</ul></div>`;
  }

  async _resetSystem(form) {
    const dlg = this._root.getElementById("ag-reset");
    const err = dlg.querySelector(".ag-dlg-err");
    const submit = form.querySelector('button[type="submit"]');
    if (submit.disabled) return;
    const on = (act) => !!form.querySelector(`[data-act="${act}"]`)?.classList.contains("on");
    const backup = on("reset-backup");
    // Zweite Warnung vor dem Zurücksetzen (Wunsch des Nutzers 2026-11-28): nennt, was gleich geschieht, und lässt sich abbrechen
    submit.disabled = true;
    const t = (k, v) => this._t(k, v);
    const sure = [t("rsSureText", { name: form.dataset.name }), t(backup ? "rsSureBackup" : "rsSureNoBackup"), on("reset-log") ? t("rsSureLog") : "", this._systems().length === 1 && on("reset-shared") ? t("rsSureShared") : ""].filter(Boolean).join(" ");
    const ok = await this._confirm(t("rsSureTitle", { name: form.dataset.name }), sure, t("rsConfirm"), true, "restore");
    submit.disabled = false;
    if (!ok) return;
    const time = new Date().toLocaleString(this._lang || "en", { dateStyle: "medium", timeStyle: "short" });
    submit.disabled = true;
    try {
      await this._hass.callWS({ type: "alarmageddon/reset_system", entry_id: form.dataset.entry, ...(backup ? { backup_name: this._t("rsBackupName", { time }).slice(0, 60) } : {}), ...(on("reset-log") ? { clear_log: true } : {}), ...(on("reset-shared") ? { clear_shared: true } : {}) });
    } catch (e) {
      err.textContent = e?.code === "not_disarmed" ? this._t("rsNotDisarmed") : this._t("rsFailed", { message: errText(e) });
      submit.disabled = false;
      return;
    }
    this._closeDialog("ag-reset");
    // Entwürfe sind gegenstandslos: die Anlage hat jetzt wieder die Werkseinstellungen
    this._resetConfig();
    this.systemUi.backups = null;
    await this._fetch();
    this._render();
    this._toast(this._t("rsDone", { name: form.dataset.name }));
  }

  // Frei erst, wenn der Name genau stimmt (Gross-/Kleinschreibung zählt, mehrere Leerzeichen nicht)
  _checkDelete(input) {
    const form = input.closest("form");
    const norm = (v) => v.split(/\s+/).filter(Boolean).join(" ");
    const ok = norm(input.value) === norm(form.dataset.name);
    form.querySelector('button[type="submit"]').disabled = !ok;
    form.querySelector(".ag-dlg-err").textContent = "";
  }

  async _deleteSystem(form) {
    const dlg = this._root.getElementById("ag-delete");
    const err = dlg.querySelector(".ag-dlg-err");
    const submit = form.querySelector('button[type="submit"]');
    if (submit.disabled) return;
    const name = form.querySelector("input").value;
    const backup = form.querySelector('[data-act="delete-backup"]').classList.contains("on");
    submit.disabled = true;
    try {
      await this._hass.callWS({ type: "alarmageddon/delete_system", entry_id: form.dataset.entry, name, ...(backup ? { backup_name: this._t("delBackupName", { name: form.dataset.name }).slice(0, 60) } : {}) });
    } catch (e) {
      err.textContent = e?.code === "not_disarmed" ? this._t("delNotDisarmed") : e?.code === "name_mismatch" ? this._t("delMismatch") : this._t("delFailed", { message: errText(e) });
      submit.disabled = false;
      return;
    }
    this._closeDialog("ag-delete");
    // Zur ersten übrigen Anlage (oder zur leeren Seite); Entwürfe der gelöschten Anlage sind gegenstandslos
    this._sel = null;
    this._resetConfig();
    this.systemUi.backups = null;
    // Die Anlage ist weg, nicht im Neuladen: eine leere Liste ist jetzt die richtige Antwort, kein Warten auf ihre Rückkehr
    this._deleted = true;
    await this._fetch();
    this._deleted = false;
    this._render();
  }

  // Anlage hinzufügen (1.31.0): Name, Vorschau der Identität (Gerät und Alarm-Entität, vom Server gerechnet), Anlegen. Kein Code und keine
  // Sensoren hier: das stellt man danach in der Konfiguration ein (der Code wird nie in einem Dialog beim Anlegen eingegeben).
  _openAdd() {
    const dlg = this._root.getElementById("ag-add");
    dlg.innerHTML = `<form class="ag-dlg-body" data-form="add">
      ${iconTitle("plus", "on", this._t("addTitle"))}
      <div class="ag-t2">${esc(this._t("addText"))}</div>
      ${chapter(this._t("addLabel"), `<input class="ag-input" id="ag-add-input" type="text" maxlength="60" required autocomplete="off" placeholder="${esc(this._t("addPlaceholder"))}" style="width:100%;box-sizing:border-box" aria-label="${esc(this._t("addLabel"))}">`)}
      <div class="ag-addprev" id="ag-addprev" aria-live="polite">${this._addPreviewHtml(null)}</div>
      ${chapter(this._t("accTitle"), accentGrid(this._addAccent = "ha", 'data-act="add-accent"', (k) => this._t(k)))}
      <div class="ag-dlg-err" aria-live="polite"></div>
      <div class="ag-dlg-btns"><button type="button" class="ag-btn" data-act="close-add">${ic("close", 18)}${esc(this._t("cancel"))}</button><button class="ag-btn primary" type="submit" disabled>${ic("plus", 18)}${esc(this._t("addCreate"))}</button></div></form>`;
    this._addSeq = (this._addSeq || 0) + 1;
    dlg.showModal();
    dlg.querySelector("input").focus({ preventScroll: true }); // kein Runterscrollen beim Fokus (1.73.0)
  }

  // Vorschau der Identität: Gerät und Alarm-Entität; ohne Name oder mit Fehler ein Hinweis statt der Werte. Hinter der Alarm-Entität ein Knopf zum
  // Kopieren (1.64.0, Wunsch des Nutzers): die ID braucht man für Automationen und Dashboards
  _addPreviewHtml(res) {
    const row = (label, value, mono) => `<div class="ag-addrow"><span class="ag-t2">${esc(label)}</span>${mono
      ? `<span class="ag-addval"><b class="ag-mono">${esc(value)}</b>${copyBtn(value, this._t("svCopy", { name: label }), 'data-act="copy"')}</span>`
      : `<b>${esc(value)}</b>`}</div>`;
    if (!res) return `<div class="ag-addhint ag-t2">${ic("shield", 16)}<span>${esc(this._t("addPreviewEmpty"))}</span></div>`;
    if (res.error) return `<div class="ag-addhint ag-warntext">${ic("alert", 16)}<span>${esc(this._t(res.error === "name_taken" ? "renameTaken" : "renameEmpty"))}</span></div>`;
    return `${row(this._t("addPrevDevice"), res.name)}${row(this._t("addPrevEntity"), res.alarm_entity_id, true)}<div class="ag-t2 ag-small">${txt(this._t("addPrevMore"))}</div>`;
  }

  // Überholte Antworten verwerfen (LEARNINGS): nur die letzte Eingabe zählt; kurz warten, damit nicht jede Taste den Server fragt
  _previewAdd(value) {
    const dlg = this._root.getElementById("ag-add");
    const prev = dlg?.querySelector("#ag-addprev");
    const submit = dlg?.querySelector('button[type="submit"]');
    if (!prev || !submit) return;
    const seq = (this._addSeq = (this._addSeq || 0) + 1);
    const err = dlg.querySelector(".ag-dlg-err");
    if (err) err.textContent = "";
    submit.disabled = true;
    clearTimeout(this._addTimer);
    if (!value.trim()) {
      prev.innerHTML = this._addPreviewHtml(null);
      return;
    }
    this._addTimer = setTimeout(async () => {
      let res = null;
      try {
        res = await this._hass.callWS({ type: "alarmageddon/preview_system", name: value });
      } catch {
        res = null;
      }
      if (seq !== this._addSeq || !dlg.open) return;
      prev.innerHTML = this._addPreviewHtml(res);
      submit.disabled = !res || !!res.error;
    }, 200);
  }

  async _createSystem(form) {
    const dlg = this._root.getElementById("ag-add");
    const err = dlg.querySelector(".ag-dlg-err");
    const submit = form.querySelector('button[type="submit"]');
    const name = form.querySelector("input").value.trim();
    if (!name || submit.disabled) return;
    submit.disabled = true;
    let entryId;
    try {
      entryId = (await this._hass.callWS({ type: "alarmageddon/create_system", name, ...(this._addAccent && this._addAccent !== "ha" ? { accent: this._addAccent } : {}) })).entry_id;
    } catch (e) {
      err.textContent = e?.code === "name_taken" ? this._t("renameTaken") : e?.code === "name_required" ? this._t("renameEmpty") : this._t("addFailed", { message: errText(e) });
      submit.disabled = false;
      return;
    }
    this._closeDialog("ag-add");
    // Der Assistent öffnet sich erst nach dem Wechsel zur neuen Anlage (unten), nie schon beim Abruf: ohne andere Anlage wäre sie dort schon
    // gewählt, und "Später" führte dann in die Übersicht statt zu Konfiguration › Sensoren
    this._creating = true;
    try {
      await this._fetch();
      // Die neue Anlage steht erst in den Daten, wenn sie geladen ist (1.99.1, Meldung des Nutzers 2026-11-29): der Server wartet darauf, doch
      // ein langsamer Start darf nie zu einer Seite ohne die Anlage führen. Ein paar Versuche, dann gilt, was da ist.
      for (let i = 0; i < 20 && !this._systems().some((s) => s.entry_id === entryId); i++) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        await this._fetch();
      }
    } finally {
      this._creating = false;
    }
    // Zur neuen Anlage wechseln und gleich die Sensoren wählen lassen; offene Änderungen an der bisherigen Anlage fragen vorher nach
    this._guard(() => {
      this._sel = entryId;
      this._savePref("system", entryId);
      this._resetConfig();
      this._tab = "config";
      this._sub = "sensors";
      this._savePref("tab", "config");
      this._savePref("sub", "sensors");
      this._render();
      this.wizard.maybeOpen(); // die neue Anlage bekommt den Einrichtungsassistenten (1.69.0)
    });
  }

  // Zu einer Regel der Überwachung (aus der Sensoransicht, 1.65.0, Wunsch des Nutzers): die Anlage der Regel (offene Änderungen an der bisherigen
  // fragen vorher nach), Konfiguration › Aktionen › Überwachung, die Regel aufgeklappt, im Bild unter den festen Leisten und kurz markiert.
  // Die Suche der Liste wird geleert, sonst könnte sie die Regel verbergen.
  openMonitorRule(entry, ruleId) {
    const go = () => {
      if (this._sel !== entry) {
        this._sel = entry;
        this._savePref("system", entry);
        this._resetConfig();
      }
      const mon = this.actions.mon;
      this.actions.trigger = "monitor";
      this._savePref("trigger", "monitor");
      mon.q = "";
      mon.opened.add(ruleId);
      this._tab = "config";
      this._sub = "actions";
      this._savePref("tab", "config");
      this._savePref("sub", "actions");
      this._render();
      // Erst wenn die Liste fertig ist (die Geräte der Überwachung laden beim ersten Öffnen nach und zeichnen die Liste neu) und die festen
      // Leisten gemessen sind: die Regel beginnt 12 px unter der untersten festen Leiste. scrollIntoView allein landete beim ersten Öffnen
      // unter den Leisten (ihre Höhe stand noch nicht fest).
      let tries = 0;
      let seen = 0;
      const reveal = () => {
        const el = this._view?.querySelector(`.ag-mon-rule[data-rule-id="${window.CSS.escape(ruleId)}"]`);
        if (!el || mon.loading || ++seen < 3) {
          if (++tries < 120) window.requestAnimationFrame(reveal);
          return;
        }
        const c = this._content;
        const top = c.getBoundingClientRect().top;
        const fixed = Math.max(top, ...[...c.querySelectorAll(".ag-stk")].map((s) => s.getBoundingClientRect().bottom));
        c.scrollTop += el.getBoundingClientRect().top - fixed - 12;
        el.classList.add("ag-flash");
        window.setTimeout(() => el.classList.remove("ag-flash"), 2000);
      };
      window.requestAnimationFrame(reveal);
    };
    if (this._sel !== entry) this._guard(go);
    else go();
  }

  // Zum laufenden Vorfall einer ausgelösten Regel (1.146.0, Wunsch des Nutzers 2026-12-05): Protokoll › Überwachung, der Vorfall aufgeklappt und im
  // Bild. Welcher Vorfall es ist, entscheidet das Protokoll erst mit frisch geladenen Daten (`revealWatch`): ein älterer Stand kennt ihn vielleicht
  // noch nicht. Die Anlage wechselt nicht (das Protokoll zeigt alle), Entwürfe bleiben.
  openIncident(entry, ruleId) {
    this.log.pane = "watch";
    this.log.revealWatch = { entry, rule: ruleId };
    this._tab = "log";
    this._savePref("tab", "log");
    this._render();
  }

  // Sprung aus der Sensoransicht zu den Ausnahmen einer Wartungsmeldung (1.146.0): die Sensoransicht schliesst, Konfiguration › Meldungen öffnet
  // das Fenster der Meldung und darüber das Fenster der Ausnahmen. Entwürfe bleiben (die Anlage wechselt nicht).
  openExclude(kind) {
    this._closeDialog("ag-sensor");
    this.openPlace("notify");
    window.requestAnimationFrame(() => {
      this.notify.openKind(kind);
      this.notify.openExclude(kind);
    });
  }

  // Sprung an eine Stelle der Konfiguration (Selbsttest, 1.65.0): Aktionen (mit Auslöser), Routinen (die Liste öffnet sich), Sensoren,
  // Benachrichtigungen. Bei einer anderen Anlage fragt das Panel wie überall zuerst nach ungespeicherten Änderungen.
  openPlace(kind, entry, trigger) {
    // Plan (1.155.0, Sprung aus "Weitere Funktionen" im Einrichtungsassistenten, Wunsch des Nutzers 2026-12-05): Übersicht als Plan, der Editor öffnet
    if (kind === "plan") {
      const goPlan = () => {
        if (entry && this._sel !== entry) {
          this._sel = entry;
          this._savePref("system", entry);
          this._resetConfig();
        }
        this.list.view.layout = "plan";
        this.list._saveView();
        this._tab = "overview";
        this._savePref("tab", "overview");
        this._render();
        window.requestAnimationFrame(() => this.planEdit.open());
      };
      if (entry && this._sel !== entry) this._guard(goPlan);
      else goPlan();
      return;
    }
    const sub = { actions: "actions", routines: "system", codes: "system", sounds: "system", healthcheck: "system", cameras: "system", sensors: "sensors", notify: "notify", groups: "notify" }[kind] || "sensors";
    const go = () => {
      if (entry && this._sel !== entry) {
        this._sel = entry;
        this._savePref("system", entry);
        this._resetConfig();
      }
      if (kind === "actions" && trigger) {
        this.actions.trigger = trigger;
        this._savePref("trigger", trigger);
      }
      this._tab = "config";
      this._sub = sub;
      this._savePref("tab", "config");
      this._savePref("sub", sub);
      this._render();
      if (kind === "routines") window.requestAnimationFrame(() => this.systemUi.rt?.openList());
      // HealthCheck (1.65.0): gilt für alle Anlagen, die Liste der Lebenszeichen öffnet über dem Reiter Anlage
      if (kind === "healthcheck") window.requestAnimationFrame(() => this.healthcheck.openList());
      // Codes pro Person und Eigene Töne (1.73.0, Sprung aus "Weitere Funktionen" im Einrichtungsassistenten)
      if (kind === "codes") window.requestAnimationFrame(() => this.systemUi.openCodeList());
      if (kind === "sounds") window.requestAnimationFrame(() => this.systemUi.openCsList());
      // Empfängergruppen (1.101.0, Sprung aus einem Befund des Selbsttests): Konfiguration › Meldungen, das Fenster mit der Liste
      if (kind === "groups") window.requestAnimationFrame(() => this.groups.open());
      if (kind === "cameras") window.requestAnimationFrame(() => this.cameras.openList()); // 2.48.0
    };
    if (entry && this._sel !== entry) this._guard(go);
    else go();
  }

  _resetConfig() {
    for (const ui of [this.sensors, this.systemUi, this.actions, this.notify]) ui.reset();
  }

  // Offene Änderungen der Konfiguration, in jedem Reiter des Panels (Review LOG-36): Übersicht und Protokoll behalten den Entwurf, erst eine andere Anlage
  // ersetzt ihn. Bis 2.39.1 galt er dort als leer und war beim Wechsel der Anlage ohne Rückfrage weg
  _dirty() {
    return [this.sensors, this.systemUi, this.actions, this.notify].some((ui) => ui.dirtyCount() > 0);
  }

  // Rückfrage vor dem Verlassen mit offenen Änderungen (Einheitlich speichern)
  _guard(action) {
    if (!this._dirty()) return action();
    this._pending = action;
    const dlg = this._root.getElementById("ag-discard");
    dlg.innerHTML = askHtml("alert", this._t("discardTitle"), this._t("discardText"),
      `<button class="ag-btn" data-act="discard">${esc(this._t("discard"))}</button><button class="ag-btn primary" data-act="keep">${esc(this._t("keepEditing"))}</button>`);
    dlg.showModal();
    dlg.querySelector('[data-act="keep"]').focus();
  }

  // Attribut "dark" am Panel, wenn der Hintergrund dunkel ist: Farbverläufe (Kachel der Anlage) brauchen dort mehr Farbe
  _syncDark() {
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(getComputedStyle(this).backgroundColor);
    if (m) this.toggleAttribute("dark", 0.299 * m[1] + 0.587 * m[2] + 0.114 * m[3] < 128);
  }

  // ----- Dialoge: X oben rechts (wie Device Panel), feste Knöpfe unten, Rückfrage vor dem Verwerfen -----

  _initDialogs() {
    const decorate = (dlg) => {
      if (dlg.classList.contains("ag-cfdlg") || dlg.querySelector(":scope > .ag-dlg-x") || !dlg.firstElementChild) return;
      dlg.insertAdjacentHTML("afterbegin", `<button type="button" class="ag-dlg-x" data-dlg-x title="${esc(this._t("close"))}" aria-label="${esc(this._t("close"))}">${ic("close", 18)}</button>`);
    };
    // Handy: jedes Fenster füllt den Bildschirm, die Leiste mit den Knöpfen steht ganz unten und scrollt nie mit. Dafür kommt sie
    // aus dem scrollenden Inhalt heraus direkt ins Fenster (nach jedem Neuzeichnen wieder). Ausnahme: ein Formular als Inhalt
    // (Umbenennen, Code): dort bleibt sie im Formular, damit "Speichern" es abschickt; diese Fenster scrollen nicht.
    const dock = (dlg) => {
      if (!this.hasAttribute("narrow") || dlg.classList.contains("ag-cfdlg")) return;
      const body = dlg.querySelector(":scope > .ag-dlg-body");
      const bar = body && body.tagName !== "FORM" ? body.querySelector(":scope > .ag-dlg-btns:last-child") : null;
      if (!bar) return;
      for (const old of dlg.querySelectorAll(":scope > .ag-dlg-btns")) old.remove();
      dlg.appendChild(bar);
    };
    for (const dlg of this._root.querySelectorAll("dialog.ag-dlg")) {
      new MutationObserver(() => {
        decorate(dlg);
        dock(dlg);
      }).observe(dlg, { childList: true, subtree: true });
      // Schliesst ein Dialog, gibt der Browser den Fokus zurück und scrollt dabei zum Auslöser (oft ganz oben): Position wie beim Öffnen
      const open = dlg.showModal.bind(dlg);
      // Der Browser setzt beim Öffnen den Fokus auf das erste Feld. Beginnt ein Fenster mit einem Suchfeld (Schritt-Editor:
      // Geräte, Medienplayer), klappte dadurch die Vorschlagsliste auf, und auf dem Handy kam die Tastatur (1.17.10).
      // Deshalb bekommt das Fenster selbst den Fokus. Fenster, die bewusst im Feld starten (Umbenennen, Code), setzen ihn
      // nach dem Öffnen ausdrücklich.
      dlg.tabIndex = -1;
      dlg.setAttribute("autofocus", "");
      dlg.showModal = () => {
        this._dlgScroll = this._content?.scrollTop ?? 0;
        open();
        const a = this._root.activeElement;
        if (a && a !== dlg && dlg.contains(a) && a.matches("input:not([type=range]):not([type=checkbox]), textarea, select")) dlg.focus({ preventScroll: true });
      };
      dlg.addEventListener("close", () => {
        // Ein getippter Code bleibt nie in einem geschlossenen Fenster stehen, egal wie es schloss (Sicherheitsregel: Alarmcode nirgends
        // liegen lassen). Beim nächsten Öffnen wird der Inhalt ohnehin neu aufgebaut.
        // Ein mit dem Auge eingeblendeter Code (1.63.0) steht danach wieder verdeckt da und ist ebenso geleert.
        for (const input of dlg.querySelectorAll('input[type="password"], input[data-secret]')) {
          input.value = "";
          if (input.hasAttribute("data-secret")) input.type = "password";
        }
        const c = this._content;
        const top = this._dlgScroll;
        if (!c || top === undefined || dlg.classList.contains("ag-cfdlg")) return;
        c.scrollTop = top;
        window.requestAnimationFrame(() => (c.scrollTop = top));
      });
      // Escape wie Abbrechen: mit offenen Änderungen erst fragen
      dlg.addEventListener("cancel", (ev) => {
        // Plan bearbeiten: Escape beendet zuerst das Zeichnen eines Raumes oder die Auswahl, erst dann das Fenster
        if (dlg.id === "ag-planedit" && this.planEdit.onEscape()) {
          ev.preventDefault();
          return;
        }
        if (dlg.classList.contains("ag-cfdlg") || !this._dlgDirty(dlg)) return;
        ev.preventDefault();
        this._dlgAskClose(dlg);
      });
    }
  }

  // Gibt es im Dialog ungeschriebene Eingaben? (Schritt-Editor, Sensorauswahl, Voreinstellungen, neuer Code)
  _dlgDirty(dlg) {
    if (dlg.id === "ag-step") {
      // Editor der Routinen (1.44.0) teilt sich das Fenster mit dem Schritt-Editor der Aktionen
      if (this.systemUi.rt.form) return this.systemUi.rt.dirty();
      const e = this.actions.edit;
      return Boolean(e?.form) && e.snap !== undefined && JSON.stringify(e.form) !== e.snap;
    }
    if (dlg.id === "ag-mon") return this.actions.mon.formDirty();
    // Plan bearbeiten (1.112.0): der Entwurf, das Formular eines Stockwerks und das eines Raumes
    if (dlg.id === "ag-planedit") return this.planEdit.dirty();
    if (dlg.id === "ag-pl3d") return this.plan3dEdit.dirty();
    if (dlg.id === "ag-plfloor") return this.planEdit.floorDirty();
    if (dlg.id === "ag-plroom") return this.planEdit.roomDirty();
    if (dlg.id === "ag-plmark") return this.planEdit.markDirty();
    if (dlg.id === "ag-senalias") return this.sensors.aliasDirty();
    if (dlg.id === "ag-camedit") return this.cameras.editDirty(); // Kamera (2.48.0)
    if (dlg.id === "ag-camlist") return this.cameras.setDirty(); // Einstellungen der Kameras (2.49.0), auch vom Reiter "Kameras" aus
    // Fenster einer Meldung unter Benachrichtigungen (1.69.0): Änderungen seit dem Öffnen, im Entwurf der Seite
    if (dlg.id === "ag-ntkind") return this.notify.kindDirty();
    // Ausnahmen einer Wartungsmeldung (1.146.0): eine geänderte Auswahl
    if (dlg.id === "ag-ntex") return this.notify.exDirty();
    // "Messwerte hinzufügen" im Assistenten (2026-11-20): eine Auswahl ist eine offene Änderung
    if (dlg.id === "ag-wzpick") return Boolean(this.wizard.pick?.sel?.size);
    if (dlg.id === "ag-monstep") return Boolean(this.actions.mon.step) && JSON.stringify(this.actions.mon.step.form) !== this.actions.mon.step.snap;
    if (dlg.id === "ag-pick") return Boolean(this.sensors.pick?.sel?.size);
    if (dlg.id === "ag-presets") return JSON.stringify(this.sensors.presetDraft) !== JSON.stringify(this.sensors.presets) || Boolean(this.sensors.applySel?.size);
    // "Voreinstellungen auf Sensoren anwenden" (1.91.0): eine geänderte Wahl ist eine offene Änderung
    if (dlg.id === "ag-papply") return this.sensors.applyDirty();
    // Code hinzufügen oder bearbeiten: geändert ist, was vom Stand beim Öffnen abweicht (Bearbeiten: Name und Benutzer stehen schon drin)
    if (dlg.id === "ag-codes") return [...dlg.querySelectorAll("[data-key]")].some((i) => i.value !== (i.dataset.init ?? "")) && Boolean(dlg.querySelector('[data-sys="code-save"]'));
    return false;
  }

  async _dlgAskClose(dlg) {
    if (!(await this._confirm(this._t("discardTitle"), this._t("dlgDiscardText"), this._t("discard")))) return;
    this._dlgConfirmed = true;
    this._dlgCloseNow(dlg);
    this._dlgConfirmed = false;
  }

  _dlgCloseNow(dlg) {
    const cancel = dlg.querySelector(DLG_CANCEL);
    if (cancel) cancel.click();
    else if (dlg.open) dlg.close();
  }

  _onDlgClick(ev) {
    if (this._dlgConfirmed) return;
    const dlg = ev.target.closest?.("dialog.ag-dlg");
    if (!dlg) return;
    // Rückfrage: ein Tipp neben das Fenster (auf den Hintergrund) wirkt wie "Abbrechen"
    if (dlg.classList.contains("ag-cfdlg")) {
      if (ev.target === dlg) dlg.querySelector('[data-c="no"], [data-act="keep"], [data-wz="ask-close"]')?.click();
      return;
    }
    const x = ev.target.closest("[data-dlg-x]");
    const cancel = ev.target.closest(DLG_CANCEL);
    if (!x && !cancel) return;
    if (this._dlgDirty(dlg)) {
      ev.stopPropagation();
      ev.preventDefault();
      this._dlgAskClose(dlg);
    } else if (x) {
      ev.stopPropagation();
      this._dlgCloseNow(dlg);
    }
  }

  // Einfache Rückfrage; löst mit true oder false auf
  _confirm(title, text, okLabel, danger = false, icon = "alert", note = "", red = false) {
    const dlg = this._root.getElementById("ag-confirm");
    return new Promise((resolve) => {
      // 1.157.0: überall dasselbe kleine Fenster in der Mitte (common.js askHtml); Löschen rot mit Papierkorb, Abbrechen links. `red`: die Warnung selbst in roter Schrift und das eigene Symbol statt des Papierkorbs ("Schritt deaktivieren", 2.43.0)
      const mark = danger && !red ? "trash" : icon;
      const ok = `<button class="ag-btn ${danger ? "danger" : "primary"}" data-c="yes">${danger ? ic(mark, 18) : ""}${esc(okLabel)}</button>`;
      dlg.innerHTML = askHtml(mark, title, text, `<button class="ag-btn" data-c="no">${esc(this._t("cancel"))}</button>${ok}`, { danger, note, red });
      let answer = false;
      dlg.onclick = (ev) => {
        const b = ev.target.closest("[data-c]");
        if (!b) return;
        answer = b.dataset.c === "yes";
        dlg.close();
      };
      dlg.onclose = () => resolve(answer);
      dlg.showModal();
      dlg.querySelector('[data-c="yes"]').focus();
    });
  }

  // ----- Scharfschalten -----

  // Alarm quittieren: beendet den Alarm, die Anlage bleibt scharf (der Knopf steht nur bei laufendem Alarm da)
  async _ack(entryId) {
    try {
      await this._hass.callWS({ type: "alarmageddon/acknowledge", entry_id: entryId });
      this._toast(this._t("ackDone"));
      this._fetch();
    } catch (err) {
      this._toast(this._t("errGeneric", { message: errText(err) }));
    }
  }

  async _arm(entryId, mode, code) {
    const s = this._system(entryId);
    if (!s) return;
    const msg = { type: "alarmageddon/arm", entry_id: entryId, mode };
    if (code) msg.code = code;
    // Der Knopf wechselt sofort (Kapsel); solange die Anlage arbeitet, liegt die Ladeanzeige über dem verschwommenen Bild und nichts lässt sich antippen
    const own = !this._root.querySelector(".ag-root")?.classList.contains("ag-ldwrap");
    if (own && !this._root.getElementById("ag-code").open) this._busy(true, true);
    try {
      await this._hass.callWS(msg);
      await this._waitArmed(s, mode);
      this._closeDialog("ag-code");
      this._fetch(); // Ereignisse nachladen; der Zustand kommt über hass
    } catch (err) {
      const key = err?.code;
      // Ohne Code versucht: erst jetzt fragen (ein Standardcode in HA braucht keine Eingabe)
      // Wechsel des Modus einer scharfen Anlage verlangt den Code (1.87.0): "code_mode_change"
      if (!code && (key === "invalid_code" || key === "code_arm_required" || key === "code_mode_change")) {
        this._openCode(s, mode);
        return;
      }
      const text = this._armError(s, mode, err);
      const codeDlg = this._root.getElementById("ag-code");
      // Nur die Fehlerzeile des Code-Dialogs (andere Dialoge behalten ihren Inhalt nach dem Schliessen)
      if (codeDlg.open && codeDlg.querySelector(".ag-dlg-err")) codeDlg.querySelector(".ag-dlg-err").textContent = text;
      else this._toast(text);
      // Die Kapsel wurde schon verschoben: neu aufbauen, auch wenn der Text gleich geblieben ist
      this._renderTop(true);
    } finally {
      if (own) this._busy(false);
    }
  }

  // Wartet, bis Home Assistant den neuen Zustand meldet (höchstens 4 Sekunden): die Ladeanzeige endet erst, wenn die Anlage wirklich so steht
  async _waitArmed(s, mode) {
    const want = (st) => (mode === "off" ? st === "disarmed" : st === "arming" || ARMED[st] === mode);
    for (let i = 0; i < 40 && !want(this._state(s.entity_id)?.state); i += 1) await new Promise((r) => setTimeout(r, 100));
  }

  _armError(s, mode, err) {
    switch (err?.code) {
      case "invalid_code": return this._t("errInvalidCode");
      case "code_locked": return this._t("errCodeLocked");
      case "code_arm_required": return this._t("errCodeRequired");
      case "disarm_first": return this._t("errDisarmFirst");
      case "service_not_supported": case "mode_not_enabled": return this._t("errNotSupported");
      case "open_sensors": {
        const open = this._blocking(s, mode).map((id) => this._name(id));
        return this._t("errOpenSensors", { sensors: open.join(", ") || "?" });
      }
      case "code_mode_change": return this._t("errCodeModeChange");
      case "sensors_not_ready": {
        const gone = this._unreachable(s, mode).map((id) => this._name(id));
        const open = this._blocking(s, mode).map((id) => this._name(id));
        return this._t(open.length ? "errNotReadyOpen" : "errNotReady", { sensors: gone.join(", ") || "?", open: open.join(", ") });
      }
      // Ein Gerät oder Dienst hat beim Schalten versagt: der Server nennt nur eine Kennung, nie den Text des Geräts (2.18.0, Review WS-10)
      case "failed": return errText(err) === "timeout" ? this._t("errDeviceTimeout") : this._t("errDeviceFailed", { message: errText(err) });
      default: return this._t("errGeneric", { message: errText(err) });
    }
  }

  _openCode(s, mode) {
    const dlg = this._root.getElementById("ag-code");
    const title = mode === "off" ? this._t("codeDisarm", { name: s.title }) : this._t("codeArm", { mode: this._t(MODE_KEY[mode]), name: s.title });
    dlg.innerHTML = `<form class="ag-dlg-body" data-form="code" data-entry="${esc(s.entry_id)}" data-mode="${mode}">
      ${iconTitle("hand", "ag-tint ag-tint-codes on", this._t("codeTitle"))}<div class="ag-t2">${esc(title)}</div>
      <input class="ag-code" id="ag-code-input" type="password" inputmode="numeric" autocomplete="one-time-code" aria-label="${esc(this._t("codeLabel"))}" required>
      <div class="ag-dlg-err" aria-live="polite"></div>
      <div class="ag-dlg-btns"><button type="button" class="ag-btn" data-act="close-code">${ic("close", 18)}${esc(this._t("cancel"))}</button><button class="ag-btn primary" type="submit">${esc(this._t("ok"))}</button></div></form>`;
    dlg.showModal();
    dlg.querySelector("input").focus({ preventScroll: true }); // kein Runterscrollen beim Fokus (1.73.0)
  }

  _closeDialog(id) {
    const dlg = this._root.getElementById(id);
    if (dlg?.open) dlg.close();
  }

  // ----- Ereignisse -----

  _onClick(ev) {
    if (ev.target.closest?.(".ag-menubtn")) return this._toggleMenu();
    // Einrichtungsassistent (1.69.0): eigene Knöpfe; die eingebetteten Ansichten laufen weiter über ihre Reiter (_tab/_sub stehen auf dem Schritt)
    const wz = ev.target.closest("[data-wz]");
    if (wz && this.wizard.onClick(wz)) return;
    // Plan der Übersicht (1.112.0): Ansicht (data-pv) und Bearbeiten (data-pe)
    const pv = ev.target.closest("[data-pv]");
    if (pv && this.plan.onClick(pv, ev)) return;
    const pe = ev.target.closest("[data-pe]");
    if (pe && this.planEdit.onClick(pe, ev)) return;
    // Fenster "3D-Modell bearbeiten" (2.3.0)
    const p3e = ev.target.closest("[data-p3]");
    if (p3e && this.plan3dEdit.onClick(p3e, ev)) return;
    // Alarm auf dem Plan abspielen (1.121.0)
    const rp = ev.target.closest("[data-rp]");
    if (rp && this.replay.onClick(rp)) return;
    // Kameras (2.48.0): Kapitel, Fenster, Kacheln der Übersicht, Statuskachel und Sensoransicht; der Film im Protokoll
    const cam = ev.target.closest("[data-cam]");
    if (cam && this.cameras.onClick(cam)) return;
    const film = ev.target.closest("[data-film-act]");
    if (film && this.film.onClick(film)) return;
    // Empfängergruppen (1.100.0): Kapitel, Zeile im Assistenten, Fenster mit Liste und Formular
    const grp = ev.target.closest("[data-grp]");
    if (grp && this.groups.onClick(grp)) return;
    // Protokoll der HealthCheck-Dienste (1.68.0): Bausteine der Sensoransicht in eigenem Fenster. Ein Tipp neben die offene Auswahl der Dienste
    // schliesst sie und tut trotzdem, was er soll (Kachel, Zeitraum, X)
    if (this.hcLog.menu && !ev.target.closest(".ag-hl-menu, #ag-hclog [data-sv='menu']")) this.hcLog.setMenu(false);
    const hl = ev.target.closest("#ag-hclog [data-sv]");
    if (hl && this.hcLog.onClick(hl)) return;
    // Verlauf der Empfangsprüfung (1.102.0): dieselben Bausteine, eigenes Fenster
    const dv = this.groups.view;
    if (dv.menu && !ev.target.closest(".ag-hl-menu, #ag-dlview [data-sv='menu']")) dv.setMenu(false);
    const dl = ev.target.closest("#ag-dlview [data-sv]");
    if (dl && dv.onClick(dl)) return;
    const sv = ev.target.closest("[data-sv]");
    if (sv && this.sensorView.onClick(sv)) return;
    // Selbsttest (1.65.0): Zeile der Statuskachel, Fenster, "Jetzt prüfen" (auch im Reiter Benachrichtigungen)
    const st = ev.target.closest("[data-st]");
    if (st && this.selftest.onClick(st)) return;
    // HealthCheck (1.65.0): Zeile im Kapitel, Fenster mit der Liste, Formular, Testknöpfe
    const hc = ev.target.closest("[data-hc]");
    if (hc && this.healthcheck.onClick(hc)) return;
    // Ganze Sensorzeile (und Karte) antippen öffnet die Optionen; Kästchen, Schalter und Knöpfe in der Zeile behalten ihre Aufgabe
    if (this._tab === "config" && this._sub === "sensors" && !this.wizard.active) {
      const row = ev.target.closest("[data-row]");
      if (row && !ev.target.closest("button, input, a, label, select, [data-box], .ag-toggle")) {
        const id = row.dataset.row;
        this.sensors.detail = this.sensors.detail === id && !this.sensors.sheetAsDialog() ? null : id;
        this.sensors.render();
        return;
      }
    }
    // Das Fenster "Anzeigename" öffnet auch die Sensoransicht (1.134.0), auf jeder Seite: seine Knöpfe gelten überall
    const aliasEl = ev.target.closest("#ag-senalias [data-sen]");
    if (aliasEl && !(this._tab === "config" && this._sub === "sensors") && this.sensors.onClick(aliasEl, ev)) return;
    // "Aktionen testen" (2.44.0) öffnet auch der Einrichtungsassistent: seine Knöpfe gelten überall
    const tp = ev.target.closest("#ag-testrun [data-wf]");
    if (tp && this.actions.testrun.onClick(tp)) return;
    if (this._tab === "config" && this._sub === "sensors" && this.sensors.onClick(ev.target.closest("[data-sen]"), ev)) {
      this.wizard.embedded(); // im Assistenten folgen die Schalter des Eingangs (Handy) der Zuordnung
      return;
    }
    if (this._tab === "config" && this._sub === "system" && this.systemUi.onClick(ev.target.closest("[data-sys], [data-scope]"))) {
      // Im Assistenten (Schritt "Code", 1.89.0) zeichnet die Seite Anlage nicht selbst: der Schritt folgt dem Entwurf
      if (this.wizard.active) this.wizard.render();
      return;
    }
    if (this._tab === "config" && this._sub === "actions" && this.actions.onClick(ev.target.closest("[data-wf], [data-trigger]"))) return;
    if (this._tab === "config" && this._sub === "notify" && this.notify.onClick(ev.target.closest("[data-nt]"))) return;
    if (this._tab === "log" && this.log.onClick(ev.target.closest("[data-log]"))) return;
    const listEl = ev.target.closest("[data-list], [data-list-layout]");
    if (listEl && this.list.onClick(listEl)) return;
    const tab = ev.target.closest("[data-tab]");
    // Reiterwechsel verwirft nie etwas: jeder Reiter behält seinen Entwurf, ein gelber Punkt zeigt, wo noch etwas offen ist.
    // Rückfrage nur dort, wo ein Entwurf wirklich ersetzt würde (andere Anlage) und beim Neuladen der Seite.
    if (tab && tab.dataset.tab !== this._tab) {
      const docked = Boolean(tab.closest(".ag-tabmini"));
      this._tab = tab.dataset.tab;
      this._savePref("tab", this._tab);
      this._render();
      // Aus der Kopfleiste gewählt (2.1.0, Wunsch des Nutzers): die Seite beginnt oben, aber gerade so weit gescrollt, dass die Reiter in der Leiste bleiben
      if (docked) this._dockTo();
      return;
    }
    const sub = ev.target.closest("[data-sub]");
    if (sub && sub.dataset.sub !== this._sub) {
      const order = SUBS;
      this._slide = order.indexOf(sub.dataset.sub) > order.indexOf(this._sub) ? "from-right" : "from-left";
      this._sub = sub.dataset.sub;
      this._savePref("sub", this._sub);
      this._renderView(true);
      return;
    }
    const el = ev.target.closest("[data-act]");
    if (!el) return;
    const act = el.dataset.act;
    if (act === "ack") {
      this._ack(el.dataset.entry);
    } else if (act === "mode") {
      // Der Modus, in dem die Anlage schon ruht (deaktiviert, scharf), ist kein Befehl (Review 2026-12-14, PSHELL-2: ein Tipp auf das gewählte "Aus"
      // fragte nach dem Code, ein falscher zählte zur Sperre). Gemessen am echten Zustand, nie an der Kapsel: Deaktivieren in Verzögerung oder Alarm
      // geht immer hinaus
      const live = this._state(this._system(el.dataset.entry)?.entity_id)?.state;
      if ((live === "disarmed" && el.dataset.mode === "off") || (ARMED[live] && ARMED[live] === el.dataset.mode)) return true;
      const seg = el.closest(".ag-seg");
      if (seg && !el.classList.contains("on")) {
        // Kapsel sofort zum gewählten Knopf: Rückmeldung ohne auf HA zu warten
        seg.querySelectorAll(":scope > button").forEach((b) => b.classList.toggle("on", b === el));
        this._placePills();
      }
      this._arm(el.dataset.entry, el.dataset.mode);
    } else if (act === "more") {
      // Sensor der Übersicht antippen öffnet die Sensoransicht (nach Home Assistant geht es dort mit "In HA öffnen");
      // der Pfeil an der Kachel der Anlage öffnet weiter die Alarm-Entität in Home Assistant
      if (el.dataset.entity.startsWith("binary_sensor.") || ["measure", "lock"].includes(this._sensor(el.dataset.entity).type)) this.sensorView.open(el.dataset.entity); // Messwerte (1.54.0) haben dieselbe Ansicht
      else this._moreInfo(el.dataset.entity);
    } else if (act === "mon-rule") {
      // Regel aus dem Mini-Fenster des Plans (1.140.0): direkt zur Regel unter Konfiguration › Aktionen › Überwachung
      this.openMonitorRule(el.dataset.entry, el.dataset.rule);
    } else if (act === "mon-incident") {
      // Ausgelöste Regel im Mini-Fenster des Plans (1.146.0, Wunsch des Nutzers 2026-12-05): zum laufenden Vorfall im Protokoll statt zu den Einstellungen
      this.openIncident(el.dataset.entry, el.dataset.rule);
    } else if (act === "more-rules") {
      // "+N weitere" im Mini-Fenster: die Sensoransicht mit dem Reiter "Regeln"
      this.sensorView.open(el.dataset.entity);
      this.sensorView.pane = "rules";
      this.sensorView.render();
    } else if (act === "add") {
      this._openAdd();
    } else if (act === "add-accent") {
      this._addAccent = el.dataset.key;
      for (const b of this._root.querySelectorAll('#ag-add [data-act="add-accent"]')) {
        b.classList.toggle("on", b === el);
        b.setAttribute("aria-checked", String(b === el));
      }
    } else if (act === "close-add") {
      this._closeDialog("ag-add");
    } else if (act === "copy") {
      copyValue(el, this._root.ownerDocument);
    } else if (act === "close-delete") {
      this._closeDialog("ag-delete");
    } else if (act === "close-reset") {
      this._closeDialog("ag-reset");
    } else if (act === "reset-backup" || act === "reset-log" || act === "reset-shared") {
      const on = !el.classList.contains("on");
      el.classList.toggle("on", on);
      el.setAttribute("aria-checked", String(on));
      this._resetPlan(el.closest("form"));
    } else if (act === "delete-backup") {
      const on = !el.classList.contains("on");
      el.classList.toggle("on", on);
      el.setAttribute("aria-checked", String(on));
    } else if (act === "alarm-open") {
      this._openAlarm();
    } else if (act === "watch-open") {
      this._openWatch();
    } else if (act === "rename-ids") {
      const on = !el.classList.contains("on");
      el.classList.toggle("on", on);
      el.setAttribute("aria-checked", String(on));
    } else if (act === "close-rename") {
      this._closeDialog("ag-rename");

    } else if (act === "close-code") {
      this._closeDialog("ag-code");
    } else if (act === "keep") {
      this._pending = null;
      this._closeDialog("ag-discard");
    } else if (act === "discard") {
      this._closeDialog("ag-discard");
      this._resetConfig();
      const action = this._pending;
      this._pending = null;
      action?.();
    }
  }

  // Cursor ans Ende, wenn ein Feld den Fokus bekommt. Auf dem Handy setzt das Antippen den Cursor erst nach dem Fokus (an die Stelle des Fingers):
  // darum zweimal, gleich und kurz danach. Nur solange nichts markiert ist; ein Wert wird nie verändert und löst kein "input" aus.
  // Zahlenfelder (type=number) kennen setSelectionRange nicht: dort rückt das erneute Setzen des Werts den Cursor ans Ende.
  _caretToEnd(el) {
    const kinds = ["text", "search", "tel", "url", "email", "password", "number", "textarea"];
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) || !kinds.includes(el.type) || el.readOnly || el.disabled) return;
    // Nur wenn der Fokus vom Antippen oder Klicken genau dieses Feldes kommt: setzt das Panel den Fokus selbst (zum Beispiel nach dem Einfügen einer Pille), bleibt dessen Cursor
    if (Date.now() - (this._tapAt || 0) > 600 || this._tapEl !== el) return;
    const place = () => {
      if (el.getRootNode().activeElement !== el || !el.value) return;
      try {
        if (el.type === "number") {
          const value = el.value;
          el.value = "";
          el.value = value;
        } else if (el.selectionStart === el.selectionEnd && el.selectionStart !== el.value.length) {
          el.setSelectionRange(el.value.length, el.value.length);
        }
      } catch {
        /* Feldart ohne Auswahl: der Cursor bleibt, wo der Browser ihn setzt */
      }
    };
    window.requestAnimationFrame(place);
    window.setTimeout(place, 80);
  }

  _onInput(ev) {
    const el = ev.target;
    if (el.dataset?.pv && this.plan?.onInput?.(el)) return;
    // Regler der Lautstärke (1.143.0): das Zahlfeld stellt den Regler und meldet sich über ihn (an ihm hängt die Behandlung der Seite); der Regler
    // stellt Spur, Symbol und Zahlfeld. Ein leeres oder unlesbares Feld ändert beim Tippen nichts (beim Verlassen zeigt es wieder den Wert).
    const vs = el.closest?.(".ag-vs");
    if (vs) {
      const range = vs.querySelector(".ag-vs-range");
      if (el.dataset.vs === "num") {
        if (el.value.trim() === "" || !Number.isFinite(Number(el.value))) return;
        range.value = String(volumeClamp(el.value));
        // Der Regler meldet sich gleich selbst (unten): das Zahlfeld bleibt dabei, wie es getippt wurde
        this._vsTyping = true;
        try {
          range.dispatchEvent(new Event("input", { bubbles: true }));
        } finally {
          this._vsTyping = false;
        }
        return;
      }
      if (el === range) volumePaint(vs, range.value, !this._vsTyping);
    }
    if (el.dataset?.rp && this.replay.onInput(el)) return;
    if (el.dataset?.cam && this.cameras.onInput(el)) return;
    if (el.dataset?.filmAct && this.film.onInput(el)) return;
    if (el.dataset?.pe && this.planEdit.onInput(el)) return;
    if (el.dataset?.p3 && this.plan3dEdit.onInput(el)) return;
    if (el.dataset?.wz && this.wizard.onInput(el)) return;
    if (el.dataset?.grp && this.groups.onInput(el)) return;
    if (el.dataset?.sv && el.closest("#ag-hclog") && this.hcLog.onInput(el)) return;
    if (el.dataset?.sv && el.closest("#ag-dlview") && this.groups.view.onInput(el)) return;
    if (el.dataset?.sv && this.sensorView.onInput(el)) return;
    if (el.dataset?.hc && this.healthcheck.onInput(el)) return;
    if (el.dataset?.st && this.selftest.onInput(el)) return;
    if (el.id === "ag-add-input") {
      this._previewAdd(el.value);
      return;
    }
    if (el.id === "ag-del-input" || el.id === "ag-reset-input") {
      this._checkDelete(el);
      return;
    }
    if (this.list.onInput(el)) return;
    if ((el.closest?.("#ag-senalias") || (this._tab === "config" && this._sub === "sensors")) && this.sensors.onInput(el)) return;
    if (this._tab === "config" && this._sub === "system") this.systemUi.onInput(el);
    if (this._tab === "config" && this._sub === "actions") this.actions.onInput(el);
    if (this._tab === "config" && this._sub === "notify") this.notify.onInput(el);
  }

  _onChange(ev) {
    // Zahlfeld der Lautstärke verlassen: es zeigt den geltenden Wert (0 bis 100), auch nach einer leeren oder zu grossen Eingabe
    if (ev.target.dataset?.vs === "num") {
      const box = ev.target.closest(".ag-vs");
      if (box) volumePaint(box, box.querySelector(".ag-vs-range").value);
      return;
    }
    const el = ev.target;
    if (el.dataset?.pe && this.planEdit.onChange(el)) return;
    if (el.dataset?.p3 && this.plan3dEdit.onChange(el)) return;
    if (el.dataset?.pv && this.plan.onChange(el)) return;
    if (el.dataset?.wz && this.wizard.onChange(el)) return;
    if (el.dataset?.grp && this.groups.onChange(el)) return;
    if (el.dataset?.cam && this.cameras.onChange(el)) return;
    // Eigene Töne: Datei gewählt (im Fenster eines Tonschritts oder im Fenster "Eigene Töne"); der Name steht sofort neben dem Knopf
    if (el.dataset?.cs === "file") return filePicked(el, el.closest("#ag-step") ? this.actions.edit?.upload : this.systemUi.cs?.upload);
    // Codefeld verlassen: erst jetzt warnt "zu kurz" (1.63.0)
    if (el.dataset?.sys === "cf") return this.systemUi.codeWarn();
    if (this.list.onChange(el)) return;
    if (this._tab === "log" && this.log.onChange(el)) return;
    if (this._tab === "config" && this._sub === "sensors" && this.sensors.onChange(el)) return;
    if (this._tab === "config" && this._sub === "actions" && this.actions.onChange(el)) return;
    if (el.dataset?.act !== "system") return;
    const value = el.value;
    el.value = this._sel;
    this._guard(() => {
      this._sel = value;
      this._savePref("system", value);
      this._resetConfig();
      this._renderView(true);
      this.wizard.maybeOpen();
    });
  }

  _onSubmit(ev) {
    const hform = ev.target.closest('[data-form="hc"]');
    if (hform) {
      ev.preventDefault();
      this.healthcheck.submit();
      return;
    }
    const bform = ev.target.closest('[data-form="backup"]');
    if (bform) {
      ev.preventDefault();
      this.systemUi.createBackup(bform.querySelector("input").value);
      return;
    }
    const rsform = ev.target.closest('[data-form="reset"]');
    if (rsform) {
      ev.preventDefault();
      this._resetSystem(rsform);
      return;
    }
    const dform = ev.target.closest('[data-form="delete"]');
    if (dform) {
      ev.preventDefault();
      this._deleteSystem(dform);
      return;
    }
    const aform = ev.target.closest('[data-form="add"]');
    if (aform) {
      ev.preventDefault();
      this._createSystem(aform);
      return;
    }
    const rform = ev.target.closest('[data-form="rename"]');
    if (rform) {
      ev.preventDefault();
      this._rename(rform);
      return;
    }
    const form = ev.target.closest('[data-form="code"]');
    if (!form) return;
    ev.preventDefault();
    const code = form.querySelector("input").value.trim();
    if (code) this._arm(form.dataset.entry, form.dataset.mode, code);
  }

  // ----- Home Assistant -----

  _moreInfo(entityId) {
    try {
      const ha = window.parent.document.querySelector("home-assistant");
      ha?.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }));
    } catch {
      /* ausserhalb von HA */
    }
  }

  // Wie ha-device-panel: Herkunft im Verlauf, damit der Zurück-Pfeil von HA hierher führt (LEARNINGS)
  _navigate(path) {
    try {
      const w = window.parent;
      w.history.pushState({ from: w.location.pathname }, "", path);
      w.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
    } catch {
      /* ausserhalb von HA */
    }
  }
}

customElements.define("alarmageddon-panel", AlarmageddonPanel);
