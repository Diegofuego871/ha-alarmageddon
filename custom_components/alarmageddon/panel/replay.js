// Protokoll › Alarme: einen aufgezeichneten Alarm auf dem Plan abspielen (1.121.0, Wunsch und Entscheide des Nutzers vom 2026-12-03, Mockup
// `alarm-wiedergabe-v1`, Variante B). Der Knopf "Auf dem Plan abspielen" am Alarm öffnet ein grosses Fenster (auf dem Handy Vollbild): der Plan
// mit den Zuständen von damals, darunter die Zeitleiste mit einer Marke je Ereignis, Abspielen, voriges und nächstes Ereignis und das Tempo, daneben
// der Ablauf. Es ist kein Video: die Aufzeichnung trägt jeden Wechsel jedes Sensors der Anlage mit Zeit, das Fenster zeichnet daraus.
//
// Woher die Daten kommen: die Einträge des Alarms aus dem Protokoll (schon im Panel), dazu auf Abruf (`recording_replay`) das Abbild des Plans von
// damals und der Vorlauf (was die Sensoren in der Minute vor dem Auslöser taten). Fehlt das Abbild (Alarm aus einer früheren Version), gilt der
// heutige Plan, mit Hinweis. Das Fenster liest nur: nichts darin ändert die Anlage, den Plan oder die Aufzeichnung.
//
// Farben: gerade aktiv kräftig orange, vorher aktiv schwach und gestrichelt, der Auslöser rot (ab dem Auslösen), nicht erreichbar grau gestrichelt.
// Reihenfolge: jeder Sensor bekommt beim ersten Ansprechen ab dem Auslöser eine Zahl (1 = Auslöser); eine gepunktete Linie verbindet die Zahlen auf
// demselben Stockwerk in dieser Reihenfolge. Der Vorlauf trägt keine Zahlen.

const V = new URL(import.meta.url).search;
const { ic, esc, txt, iconTitle, errText } = await import(`./common.js${V}`);
const { polyArea, labelPoint, floorIcon } = await import(`./plan.js${V}`);

const SPEEDS = [0.5, 1, 2, 4];
const TICK_MS = 60; // Takt der Wiedergabe
const MIN_SPAN = 5000; // kürzeste Zeitleiste (ein Alarm, der sofort quittiert wurde)

export class ReplayUi {
  constructor(host) {
    this.host = host;
    this.s = null; // Stand des offenen Fensters, siehe open()
    this.speed = 1;
    this.follow = true; // "Mitgehen": beim Abspielen zum Stockwerk wechseln, auf dem gerade etwas geschieht
    this._timer = null;
  }

  _t(key, vars) {
    return this.host._t(key, vars);
  }

  dlg() {
    return this.host._root.getElementById("ag-replay");
  }

  // Gibt es etwas zu zeigen? Ein Abbild im Alarm oder ein heutiger Plan
  available(record) {
    return Boolean(record?.replay?.plan || this.host.plan.floors.length);
  }

  async open(record) {
    const dlg = this.dlg();
    if (!dlg || !record) return;
    this._stop();
    this.notesOpen = false; // die Hinweise beginnen zugeklappt
    const s = { record, loading: true, error: "", floors: [], own: false, pre: null, ev: [], t0: 0, t1: 1, start: 0, trig: 0, T: 0, playing: false, floorId: null, order: new Map(), small: new Map(), where: new Map(), ghost: new Map() };
    this.s = s;
    this._build();
    this.render();
    if (!dlg.__agReplay) {
      dlg.__agReplay = true;
      dlg.addEventListener("close", () => {
        this._stop();
        this.s = null;
      });
    }
    if (!dlg.open) dlg.showModal();
    let extra = null;
    try {
      extra = await this.host._hass.callWS({ type: "alarmageddon/recording_replay", entry_id: record.entry_id, recording: record.id });
    } catch (err) {
      s.error = errText(err);
    }
    if (this.s !== s) return; // inzwischen geschlossen oder ein anderer Alarm
    s.loading = false;
    const floors = extra?.plan?.floors;
    s.own = Array.isArray(floors) && floors.length > 0;
    s.floors = (s.own ? floors : this.host.plan.floors).filter((f) => f && Array.isArray(f.marks) && Array.isArray(f.rooms));
    s.pre = extra?.pre && Array.isArray(extra.pre.entries) ? extra.pre : null;
    this._build();
    this.render();
  }

  close() {
    const dlg = this.dlg();
    if (dlg?.open) dlg.close();
  }

  // Ein Planbild ist fertig geladen
  onImage() {
    if (this.s && this.dlg()?.open) this._paintStage();
  }

  // ----- Zeitleiste aufbauen -----

  _build() {
    const s = this.s;
    const rec = s.record;
    const ms = (iso) => new Date(iso).getTime();
    const start = ms(rec.start);
    const end = rec.end ? ms(rec.end) : Date.now();
    const ev = [];
    for (const e of s.pre?.entries || []) {
      const t = ms(e.t);
      if (Number.isFinite(t) && typeof e.sensor === "string") ev.push({ t, kind: "sensor", sensor: e.sensor, to: e.to, pre: true, init: e.init === true, e: { t: e.t, kind: "sensor", sensor: e.sensor, to: e.to } });
    }
    for (const e of rec.entries || []) {
      const t = ms(e.t);
      if (Number.isFinite(t)) ev.push({ t, kind: e.kind, sensor: e.kind === "sensor" ? e.sensor : null, to: e.to, pre: false, e });
    }
    ev.sort((a, b) => a.t - b.t);
    // Der Auslöser: sein erstes Ansprechen in der Aufzeichnung (liegt kurz vor dem Beginn des Alarms), sonst der Beginn
    const first = ev.find((x) => !x.pre && x.kind === "sensor" && x.sensor === rec.sensor && x.to === "on");
    s.trig = first ? Math.min(first.t, start) : start;
    s.start = start;
    const preFrom = s.pre ? ms(s.pre.from) : NaN;
    s.t0 = Math.min(s.trig, ev.length ? ev[0].t : start, Number.isFinite(preFrom) ? preFrom : start);
    s.t1 = Math.max(end, ev.length ? ev[ev.length - 1].t : end, s.t0 + MIN_SPAN);
    s.ev = ev;
    // Reihenfolge: erstes Ansprechen je Sensor ab dem Auslöser
    s.order = new Map();
    for (const x of ev) {
      if (x.kind !== "sensor" || x.to !== "on" || x.t < s.trig || s.order.has(x.sensor)) continue;
      s.order.set(x.sensor, { n: s.order.size + 1, t: x.t });
    }
    // Wo liegt ein Sensor (Stockwerk und Stelle), und welche Form ist die kleinste, die ihn nennt (sie leuchtet voll, grössere schwach)
    s.where = new Map();
    s.small = new Map();
    for (const f of s.floors) {
      for (const mk of f.marks) s.where.set(mk.e, { floor: f.id, x: mk.x, y: mk.y });
      for (const room of [...f.rooms].sort((a, b) => polyArea(a.pts) - polyArea(b.pts))) {
        for (const e of room.sensors || []) if (!s.small.has(e)) s.small.set(e, room.id);
      }
    }
    // Sensoren des Alarms ohne eigenen Platz auf dem Plan (1.123.0, Wunsch des Nutzers 2026-12-03): gehört einer zu einer Form (in ihrer Liste,
    // oder die Form ist mit dem Bereich von Home Assistant verknüpft, in dem der Sensor liegt), leuchtet diese Form, und er steht als
    // gestricheltes Symbol in ihrer Mitte. Die kleinste passende Form zählt; mehrere solche Sensoren stehen nebeneinander.
    s.ghost = new Map();
    const perRoom = new Map();
    const unplaced = [...new Set(ev.filter((x) => x.kind === "sensor" && !s.where.has(x.sensor)).map((x) => x.sensor))];
    for (const e of unplaced) {
      const area = this.host._sensor(e)?.area_id || null;
      let best = null;
      for (const f of s.floors) {
        for (const room of f.rooms) {
          if (!(room.sensors || []).includes(e) && !(area && room.area === area)) continue;
          const size = polyArea(room.pts);
          if (!best || size < best.size) best = { floor: f, room, size };
        }
      }
      if (!best) continue;
      const n = perRoom.get(best.room.id) || 0;
      perRoom.set(best.room.id, n + 1);
      const [cx, cy] = labelPoint(best.room.pts);
      const H = best.floor.h || 750;
      const spot = { floor: best.floor.id, x: Math.min(985, Math.max(15, Math.round(cx + n * 46))), y: Math.min(H - 15, Math.max(15, Math.round(cy + 34))), room: best.room.id };
      s.where.set(e, spot);
      s.ghost.set(e, spot);
      if (!s.small.has(e)) s.small.set(e, best.room.id);
    }
    if (!s.floors.some((f) => f.id === s.floorId)) {
      const home = s.where.get(rec.sensor)?.floor;
      s.floorId = home || s.floors.find((f) => f.marks.length)?.id || s.floors[0]?.id || null;
    }
    // Zu Beginn steht das ganze Bild da (Ende des Alarms): alle Zahlen und der Weg; "Abspielen" beginnt dann von vorn
    s.T = s.t1;
  }

  // Zustand aller Sensoren zum Zeitpunkt T: { to, ever } (ever: war bis T einmal aktiv)
  _stateAt(T) {
    const out = new Map();
    for (const x of this.s.ev) {
      if (x.t > T) break;
      if (x.kind !== "sensor") continue;
      const st = out.get(x.sensor) || { to: "off", ever: false };
      st.to = x.to;
      if (x.to === "on") st.ever = true;
      out.set(x.sensor, st);
    }
    return out;
  }

  _kind(e, st, T) {
    const s = this.s;
    const v = st.get(e);
    if (v?.to === "gone") return "gone";
    if (e === s.record.sensor && T >= s.trig) return "alarm";
    if (v?.to === "on") return "warn";
    return v?.ever ? "past" : "";
  }

  _floor() {
    return this.s.floors.find((f) => f.id === this.s.floorId) || null;
  }

  // Index des letzten Ereignisses bis T (-1: noch keines)
  _index(T = this.s.T) {
    const ev = this.s.ev;
    let i = -1;
    while (i + 1 < ev.length && ev[i + 1].t <= T) i += 1;
    return i;
  }

  // ----- Zeichnen -----

  _stageHtml() {
    const s = this.s;
    const f = this._floor();
    if (!f) return "";
    const T = s.T;
    const st = this._stateAt(T);
    const kinds = new Map(f.marks.map((mk) => [mk.e, this._kind(mk.e, st, T)]));
    const rank = { alarm: 3, warn: 2, past: 1, gone: 0, "": 0 };
    const room = (r) => {
      let best = "";
      let soft = true;
      const members = [...(r.sensors || []), ...[...s.ghost].filter(([e, g]) => g.room === r.id && !(r.sensors || []).includes(e)).map(([e]) => e)];
      for (const e of members) {
        const k = kinds.get(e) ?? this._kind(e, st, T);
        if (k === "gone" || !k) continue;
        if (rank[k] > rank[best]) {
          best = k;
          soft = s.small.get(e) !== r.id;
        } else if (rank[k] === rank[best] && s.small.get(e) === r.id) soft = false;
      }
      return best ? `${best} ${soft && best !== "past" ? "soft" : ""}` : "";
    };
    const label = (e) => {
      const k = kinds.get(e);
      const n = s.order.get(e);
      const parts = [];
      if (n && T >= n.t) parts.push(this._t("rpOrderN", { n: n.n }));
      if (k) parts.push(this._t({ alarm: "rpStateTrigger", warn: "rpStateOn", past: "rpStatePast", gone: "rpStateGone" }[k]));
      return parts.join(", ");
    };
    const badge = (e) => {
      const n = s.order.get(e);
      return n && T >= n.t ? `<span class="ag-rp-n" aria-hidden="true">${n.n}</span>` : "";
    };
    // Weg: die Zahlen in ihrer Reihenfolge, verbunden, wo zwei aufeinanderfolgende auf diesem Stockwerk liegen
    const reached = [...s.order].filter(([, o]) => T >= o.t).sort((a, b) => a[1].n - b[1].n).map(([e]) => s.where.get(e));
    let trail = "";
    for (let i = 1; i < reached.length; i += 1) {
      const a = reached[i - 1], b = reached[i];
      if (a?.floor === f.id && b?.floor === f.id) trail += `M${Number(a.x) || 0},${Number(a.y) || 0}L${Number(b.x) || 0},${Number(b.y) || 0}`;
    }
    const svgExtra = trail ? `<path class="ag-rp-trail" d="${trail}" vector-effect="non-scaling-stroke"/>` : "";
    // Sensoren ohne eigenen Platz: gestricheltes Symbol in ihrer Form, mit Zustand und Zahl wie die platzierten
    const H = f.h || 750;
    const ghosts = [...s.ghost].filter(([, g]) => g.floor === f.id).map(([e, g]) => {
      const k = this._kind(e, st, T);
      kinds.set(e, k);
      const text = [this.host._name(e), this._t("rpGhost"), label(e)].filter(Boolean).join(", ");
      return `<span class="ag-pl-mk ag-rp-ghost ${k}" style="left:${g.x / 10}%;top:${(g.y / H) * 100}%" data-rp-mark="${esc(e)}" data-rp-ghost role="img" aria-label="${esc(text)}" title="${esc(text)}">${ic(this.host.plan.markIcon(e, k === "gone"), 18)}${badge(e)}</span>`;
    }).join("");
    return this.host.plan.stageHtml(f, { replay: { room, mark: (e) => kinds.get(e) || "", label, badge }, svgExtra, extra: ghosts });
  }

  _floorsHtml() {
    const s = this.s;
    if (s.floors.length < 2) return "";
    const narrow = this.host.hasAttribute("narrow");
    const tabs = s.floors.map((f) => {
      const here = [...s.order].filter(([e, o]) => s.T >= o.t && s.where.get(e)?.floor === f.id);
      const red = here.some(([e]) => e === s.record.sensor);
      const dot = here.length ? `<i class="ag-rp-dot ${red ? "r" : ""}" title="${esc(this._t("rpFloorCount", { n: here.length }))}">${here.length}</i>` : "";
      const on = f.id === s.floorId;
      return `<button type="button" role="tab" data-rp="floor" data-id="${esc(f.id)}" class="${on ? "on" : ""}" aria-selected="${on}" title="${esc(f.name)}">${floorIcon(f)}<span>${esc(narrow ? f.short || f.name : f.name)}</span>${dot}</button>`;
    }).join("");
    return `<div class="ag-seg small ag-rp-floors" role="tablist" data-seg="rpfloor" aria-label="${esc(this._t("rpFloors"))}">${tabs}</div>`;
  }

  _pct(t) {
    const s = this.s;
    return Math.min(100, Math.max(0, ((t - s.t0) / (s.t1 - s.t0)) * 100));
  }

  _timelineHtml() {
    const s = this.s;
    const ticks = s.ev.map((x) => {
      if (x.init) return "";
      let cls = "";
      if (x.kind === "sensor") {
        if (x.to !== "on") return "";
        cls = !x.pre && x.sensor === s.record.sensor && x.t === s.order.get(x.sensor)?.t ? "r" : x.pre ? "p" : "";
      } else if (x.kind === "state") cls = x.e.state === "disarmed" ? "g" : x.e.state === "triggered" ? "r" : "s";
      else return "";
      return `<i class="ag-rp-tick ${cls}" style="left:${this._pct(x.t).toFixed(3)}%"></i>`;
    }).join("");
    const lead = s.start > s.t0 + 500 ? `<span class="ag-rp-lead" style="width:${this._pct(s.start).toFixed(3)}%" title="${esc(this._t("rpLeadIn"))}"></span>` : "";
    const clock = (t) => esc(this.host.log._clock(new Date(t).toISOString()));
    const span = s.t1 - s.t0;
    return `<div class="ag-rp-bar">${lead}<div class="ag-rp-track"></div><div class="ag-rp-fill" data-rp-fill style="width:${this._pct(s.T)}%"></div>${ticks}
      <input type="range" class="ag-rp-range" data-rp="seek" min="0" max="${span}" step="${Math.max(50, Math.round(span / 2000))}" value="${s.T - s.t0}" aria-label="${esc(this._t("rpSeek"))}"></div>
      <div class="ag-rp-times"><span>${clock(s.t0)}</span>${lead ? `<span class="ag-rp-leadlab" style="left:${this._pct(s.start).toFixed(3)}%">${esc(this._t("rpAlarmStart"))}</span>` : ""}<span>${clock(s.t1)}</span></div>`;
  }

  _nowText() {
    const s = this.s;
    const log = this.host.log;
    const clock = log._clock(new Date(s.T).toISOString());
    const rel = s.T < s.trig ? this._t("rpBefore", { time: log._dur(s.trig - s.T) }) : this._t("rpAfter", { time: log._dur(s.T - s.trig), total: log._dur(s.t1 - s.trig) });
    return `<b>${esc(clock)}</b><span class="ag-t2"> · ${esc(rel)}</span>`;
  }

  _playBtn() {
    const on = this.s.playing;
    const label = this._t(on ? "rpPause" : "rpPlay");
    // Wie jeder Play-Knopf im Panel rot, solange etwas läuft, aber mit Pause statt Stopp (seit 2.52.0): die Zeit bleibt stehen und läuft dort weiter
    return `<button type="button" class="ag-iconbtn ag-rp-play ${on ? "ag-running" : ""}" data-rp="play" aria-pressed="${on}" aria-label="${esc(label)}" title="${esc(label)}">${ic(on ? "pause" : "play", 24)}</button>`;
  }

  _controlsHtml() {
    const t = (k) => esc(this._t(k));
    const speeds = SPEEDS.map((v) => `<button type="button" role="tab" data-rp="speed" data-v="${v}" class="${this.speed === v ? "on" : ""}" aria-selected="${this.speed === v}"><span>${String(v).replace(".", this.host._lang === "en" ? "." : ",")}×</span></button>`).join("");
    return `<div class="ag-rp-ctl"><div class="ag-rp-btns"><button type="button" class="ag-iconbtn" data-rp="prev" aria-label="${t("rpPrev")}" title="${t("rpPrev")}">${ic("chevLeft", 22)}</button>
      <span data-rp-part="play">${this._playBtn()}</span>
      <button type="button" class="ag-iconbtn" data-rp="next" aria-label="${t("rpNext")}" title="${t("rpNext")}">${ic("chevRight", 22)}</button></div>
      <span class="ag-rp-now" data-rp-part="now" aria-live="off">${this._nowText()}</span><span class="ag-grow"></span>
      <div class="ag-seg small ag-rp-speed" role="tablist" data-seg="rpspeed" aria-label="${t("rpSpeed")}">${speeds}</div></div>`;
  }

  _listHtml() {
    const s = this.s;
    const log = this.host.log;
    const cur = this._index();
    const items = s.ev.map((x, i) => {
      const icon = x.kind === "sensor" ? log._icon(x.sensor) : x.e.state === "disarmed" ? "shieldOff" : x.kind === "restart" ? "refresh" : x.kind === "notified" ? "bell" : x.kind === "step" ? "power" : "alert";
      const text = x.init ? this._t(x.to === "gone" ? "rpInitGone" : "rpInitOn", { sensor: this.host._name(x.sensor) }) : log._text(x.e, s.record);
      const n = x.kind === "sensor" && x.to === "on" && s.order.get(x.sensor)?.t === x.t ? `<span class="ag-rp-n in" aria-hidden="true">${s.order.get(x.sensor).n}</span>` : "";
      const rel = x.t < s.trig ? `−${log._dur(s.trig - x.t)}` : x.t - s.trig < 500 ? this._t("rpAtTrigger") : `+${log._dur(x.t - s.trig)}`;
      const sub = x.pre ? this._t("rpLeadIn") : x.kind === "sensor" && x.sensor === s.record.sensor && n ? this._t("rpStateTrigger") : "";
      return `<li><button type="button" class="ag-rp-ev ${i === cur ? "cur" : i > cur ? "fut" : ""} ${x.pre ? "pre" : ""}" data-rp="jump" data-i="${i}" ${i === cur ? 'aria-current="true"' : ""}>
        <span class="ag-mini ${log._tone(x.e)}">${ic(icon, 16)}</span><span class="ag-rp-evt"><b>${esc(text)}</b>${sub ? `<small>${txt(sub)}</small>` : ""}</span>${n}<time>${esc(rel)}</time></button></li>`;
    }).join("");
    return items || `<li class="ag-t2 ag-small">${txt(this._t("rpNoEvents"))}</li>`;
  }

  _hintsHtml() {
    const s = this.s;
    const out = [];
    if (s.error) out.push(["warn", this._t("rpLoadError", { message: s.error })]);
    if (!s.loading && s.floors.length && !s.own) out.push(["info", this._t("rpToday")]);
    const f = this._floor();
    if (f?.image && this.host.plan.img(f.image) === "error") out.push(["info", this._t("rpNoImage")]);
    const off = [...new Set(s.ev.filter((x) => x.kind === "sensor" && !s.where.has(x.sensor)).map((x) => x.sensor))];
    if (!s.loading && s.floors.length && off.length) out.push(["info", this._t("rpNotOnPlan", { sensors: off.map((e) => this.host._name(e)).join(", ") })]);
    if (!s.loading && s.ghost.size) out.push(["info", this._t("rpGhostNote", { sensors: [...s.ghost.keys()].map((e) => this.host._name(e)).join(", ") })]);
    if (!s.loading && !s.pre && !s.error) out.push(["info", this._t("rpNoLeadIn")]);
    if (!out.length) return "";
    // Alle Hinweise in einer Zeile, zugeklappt (Wunsch des Nutzers 2026-12-03: sie nahmen dem Plan den Platz); ein Fehler färbt die Zeile orange
    const warn = out.some(([tone]) => tone === "warn");
    const open = this.notesOpen === true;
    return `<div class="ag-rp-notes ${warn ? "warn" : ""} ${open ? "open" : ""}"><button type="button" class="ag-rp-notesbtn" data-rp="notes" aria-expanded="${open}">${ic("info", 16)}<span>${esc(this._t(out.length === 1 ? "rpNotesOne" : "rpNotes", { n: out.length }))}</span><span class="ag-cbtn" aria-hidden="true">${ic("chevRight", 16)}</span></button>
      ${open ? `<ul>${out.map(([tone, text]) => `<li class="${tone}">${esc(text)}</li>`).join("")}</ul>` : ""}</div>`;
  }

  _legendHtml() {
    const t = (k) => esc(this._t(k));
    return `<div class="ag-rp-legend"><span><i class="l1"></i>${t("rpLegendOn")}</span><span><i class="l2"></i>${t("rpLegendPast")}</span><span><i class="l3"></i>${t("rpLegendTrigger")}</span><span><i class="l4"></i>${t("plLegendGone")}</span><span><b class="ag-rp-n in" aria-hidden="true">1</b>${t("rpLegendOrder")}</span></div>`;
  }

  render() {
    const dlg = this.dlg();
    const s = this.s;
    if (!dlg || !s) return;
    const h = this.host;
    const t = (k, v) => esc(this._t(k, v));
    const rec = s.record;
    const title = this._t("rpTitle", { time: h.log._day(rec.start) });
    const sub = [rec.system, s.loading ? this._t("rpLoading") : s.own ? this._t("rpSubOwn") : "", s.floors.length > 1 ? this._t("rpSubFloors", { n: s.floors.length }) : ""].filter(Boolean).join(" · ");
    const follow = s.floors.length > 1
      ? `<label class="ag-rp-follow"><button type="button" class="ag-toggle ${this.follow ? "on" : ""}" data-rp="follow" role="switch" aria-checked="${this.follow}" aria-label="${t("rpFollow")}"></button><span><b>${t("rpFollow")}</b><small class="ag-t2">${t("rpFollowHint")}</small></span></label>`
      : "";
    const body = s.floors.length
      ? `<div class="ag-rp-cols"><div class="ag-rp-main"><div class="ag-rp-top" data-rp-part="floors">${this._floorsHtml()}</div><div data-rp-part="hints">${this._hintsHtml()}</div>
          <div class="ag-rp-stage" data-rp-part="stage">${this._stageHtml()}</div>
          <div class="ag-rp-tl" data-rp-part="tl">${this._timelineHtml()}</div>${this._controlsHtml()}${follow}${this._legendHtml()}</div>
          <div class="ag-rp-side"><h4 class="ag-rp-sidet">${t("rpSequence")}</h4><ol class="ag-rp-list ag-elist" data-rp-part="list">${this._listHtml()}</ol></div></div>`
      : s.loading
        ? `<p class="ag-t2 ag-rp-wait">${t("rpLoading")}</p>`
        : `<div class="ag-rp-empty"><span class="ag-oav on" aria-hidden="true">${ic("plan", 28)}</span><p>${t("rpNoPlan")}</p>${s.error ? `<p class="ag-rp-hint warn">${ic("info", 16)}<span>${t("rpLoadError", { message: s.error })}</span></p>` : ""}</div>`;
    h._setHtml(dlg, `<div class="ag-rp"><div class="ag-rp-head">${iconTitle("plan", "on", title)}<p class="ag-t2 ag-rp-sub">${esc(sub)}</p></div>
      <div class="ag-rp-body ag-dlg-body">${body}</div>
      <div class="ag-rp-foot"><span class="ag-grow"></span><button type="button" class="ag-btn" data-rp="close">${ic("close", 18)}${t("close")}</button></div></div>`);
    h._segSync?.(true);
  }

  _part(name) {
    return this.dlg()?.querySelector(`[data-rp-part="${name}"]`) || null;
  }

  _paintStage() {
    const part = this._part("stage");
    // Das Planbild bleibt dasselbe Element (Review PERF-34): ein neues dekodierte bei jedem Ereignis neu und wäre kurz leer
    if (part) this.host.plan.keepImages(part, () => { part.innerHTML = this._stageHtml(); });
    const hints = this._part("hints");
    if (hints) hints.innerHTML = this._hintsHtml();
  }

  // Nach einer Änderung der Zeit: Griff, Füllung und Uhr immer; Plan, Stockwerke und Ablauf nur, wenn ein Ereignis überschritten wurde
  _paintTime(force = false) {
    const s = this.s;
    const dlg = this.dlg();
    if (!s || !dlg) return;
    const range = dlg.querySelector('[data-rp="seek"]');
    if (range && this.host._root.activeElement !== range) range.value = String(s.T - s.t0);
    const fill = dlg.querySelector("[data-rp-fill]");
    if (fill) fill.style.width = `${this._pct(s.T)}%`;
    const now = this._part("now");
    if (now) now.innerHTML = this._nowText();
    const i = this._index();
    if (!force && i === s.shown) return;
    s.shown = i;
    this._paintStage();
    const floors = this._part("floors");
    if (floors) {
      floors.innerHTML = this._floorsHtml();
      this.host._segSync?.(true);
    }
    const list = this._part("list");
    if (list) {
      list.innerHTML = this._listHtml();
      // Das laufende Ereignis bleibt im Blick: nur die Liste rollt, nie das Fenster
      const cur = list.querySelector(".cur");
      if (cur) {
        const top = cur.offsetTop - list.offsetTop;
        if (top < list.scrollTop || top + cur.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = Math.max(0, top - list.clientHeight / 3);
      }
    }
  }

  _paintPlay() {
    const part = this._part("play");
    if (part) part.innerHTML = this._playBtn();
  }

  // ----- Bedienen -----

  _seek(T, auto = false) {
    const s = this.s;
    if (!s) return;
    const before = this._index();
    s.T = Math.min(s.t1, Math.max(s.t0, T));
    let force = false;
    if (auto && this.follow) {
      // Mitgehen: das Stockwerk des Ereignisses, das gerade überschritten wurde
      const i = this._index();
      for (let k = i; k > before; k -= 1) {
        const x = s.ev[k];
        const floor = x.kind === "sensor" && x.to === "on" ? s.where.get(x.sensor)?.floor : null;
        if (floor) {
          if (floor !== s.floorId) {
            s.floorId = floor;
            force = true;
          }
          break;
        }
      }
    }
    this._paintTime(force);
  }

  _stop() {
    if (this._timer) window.clearInterval(this._timer);
    this._timer = null;
    if (this.s) this.s.playing = false;
  }

  play() {
    const s = this.s;
    if (!s || !s.floors.length) return;
    if (s.playing) {
      this._stop();
      this._paintPlay();
      return;
    }
    if (s.T >= s.t1 - 1) this._seek(s.t0); // am Ende: von vorn
    s.playing = true;
    let last = performance.now();
    this._timer = window.setInterval(() => {
      const cur = this.s;
      if (cur !== s || !this.dlg()?.open) return this._stop();
      const now = performance.now();
      const next = s.T + (now - last) * this.speed;
      last = now;
      this._seek(next, true);
      if (next >= s.t1) {
        this._stop();
        this._paintPlay();
      }
      return undefined;
    }, TICK_MS);
    this._paintPlay();
  }

  // Zum vorigen oder nächsten Ereignis (ohne den Stand zu Beginn des Vorlaufs: er ist kein Ereignis)
  _step(dir) {
    const s = this.s;
    const times = [...new Set(s.ev.filter((x) => !x.init).map((x) => x.t))];
    const target = dir > 0 ? times.find((t) => t > s.T + 1) : [...times].reverse().find((t) => t < s.T - 1);
    if (target === undefined) return this._seek(dir > 0 ? s.t1 : s.t0, true);
    return this._seek(target, true);
  }

  onClick(el) {
    const s = this.s;
    const act = el.dataset.rp;
    if (act === "close") return this.close(), true;
    if (!s) return false;
    if (act === "play") this.play();
    else if (act === "prev" || act === "next") {
      this._stop();
      this._paintPlay();
      this._step(act === "next" ? 1 : -1);
    } else if (act === "speed") {
      this.speed = SPEEDS.includes(Number(el.dataset.v)) ? Number(el.dataset.v) : 1;
      for (const b of this.dlg().querySelectorAll('[data-rp="speed"]')) {
        const on = Number(b.dataset.v) === this.speed;
        b.classList.toggle("on", on);
        b.setAttribute("aria-selected", String(on));
      }
      this.host._segSync?.();
    } else if (act === "floor") {
      if (s.floors.some((f) => f.id === el.dataset.id)) s.floorId = el.dataset.id;
      this._paintTime(true);
    } else if (act === "notes") {
      this.notesOpen = !this.notesOpen;
      const hints = this._part("hints");
      if (hints) hints.innerHTML = this._hintsHtml();
    } else if (act === "follow") {
      this.follow = !this.follow;
      el.classList.toggle("on", this.follow);
      el.setAttribute("aria-checked", String(this.follow));
    } else if (act === "jump") {
      const x = s.ev[Number(el.dataset.i)];
      if (!x) return true;
      this._stop();
      this._paintPlay();
      const floor = x.kind === "sensor" ? s.where.get(x.sensor)?.floor : null;
      if (floor) s.floorId = floor;
      s.T = x.t;
      this._paintTime(true);
    } else if (act !== "seek") return false;
    return true;
  }

  onInput(el) {
    const s = this.s;
    if (!s || el.dataset.rp !== "seek") return false;
    this._stop();
    this._paintPlay();
    s.T = Math.min(s.t1, Math.max(s.t0, s.t0 + Number(el.value || 0)));
    this._paintTime();
    return true;
  }
}
