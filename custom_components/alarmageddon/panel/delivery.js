// Empfangsprüfung (1.102.0, Wunsch und Entscheide des Nutzers 2026-11-29, Mockup docs/mockups/empfangspruefung-v1): das Fenster mit Verlauf, Bestätigungszeit
// und Gerät einer Gruppe. "Genau gleich wie das Protokoll der HealthCheck-Dienste": darum eine Unterklasse der Sensoransicht (`SensorView`, wie
// `HealthLogView`) mit denselben Bausteinen: Kopf mit Auswahl und runden Knöpfen, drei Kacheln als Reiter mit gleitender Kapsel, Zeitraum, Kennzahlen, Grafik,
// Legende und darunter die Liste mit Reitern, Suche und Sortierung. Am Computer ein Fenster, auf dem Handy Vollbild; die Liste scrollt, der Kopf bleibt stehen.
//
// Die Daten kommen ausgewertet vom Server (`alarmageddon/delivery_history`, delivery_log.py); hier wird nur gezeichnet. Farben der Grafik (Wunsch des Nutzers):
// Stufe 1 (grün), Stufe 2 (türkis), Stufe 3 (orange), nicht erreicht (rot), dazu "Test" (blau) und "keine Prüfung" (grau). Im Reiter "Gerät" stehen nur der Name
// des Dienstes und seine Kennung zum Kopieren, nie die Adresse des Bildes oder ein Schlüssel (das Panel bekommt sie nie).
const V = new URL(import.meta.url).search;
const { copyBtn, errText, esc, txt, ic, searchField } = await import(`./common.js${V}`);
const { loaderStart } = await import(`./loader.js${V}`);
const { SensorView } = await import(`./sensorview.js${V}`);

const RANGES = [3, 12, 24, 168, 720, 4320, 8760];
const RANGE_LABEL = { 3: "svR3h", 12: "svR12h", 24: "svR1d", 168: "svR7d", 720: "svR30d", 4320: "svR6m", 8760: "svR1y" };
const TABS = ["history", "time", "device"];
const TAB_ICON = { history: "history", time: "timer", device: "cellphoneCheck" };
const SORT_DEFAULT = { calls: { key: "time", dir: "desc" } };
// Rang einer Zelle der Grafik: der schlechteste Ausgang eines Abschnitts gewinnt
const RANK = { na: 0, s1: 2, s2: 3, s3: 4, fail: 5 };
const CACHE_MS = 30000;
const HOUR = 3600000;
const DAY = 24 * HOUR;
const short = (service) => String(service || "").replace(/^notify\./, "");
// Art eines Ausgangs: nicht erreicht, nicht prüfbar, sonst die Stufe, mit der es geklappt hat. Ein Test sieht aus wie jede Prüfung (Wunsch des Nutzers 2026-11-29: man will in der Grafik sehen, welche Stufe getestet wurde)
const kindOf = (result, stage) => (result === "failed" ? "fail" : result === "na" ? "na" : `s${Math.min(3, Math.max(1, stage || 1))}`);
// Auffällig: nicht erreicht oder erst mit einer späteren Stufe (2 oder 3) bestätigt
const notable = (e) => e.r === "failed" || (e.r === "ok" && e.s >= 2);

export class DeliveryView extends SensorView {
  constructor(host) {
    super(host);
    this.service = null;
    this.member = ""; // leer = alle Geräte der Gruppe
    this.tab = "history";
    this.range = 168;
    this.menu = false;
    this.cache = new Map();
  }

  resetList() {
    this.pane = "calls";
    this.onlyNotable = false;
    this.lq = { calls: "" };
    this.lsort = { calls: { ...SORT_DEFAULT.calls } };
  }

  get dlg() {
    return this.host._root.getElementById("ag-dlview");
  }

  tabs() {
    return TABS;
  }

  withPanes() {
    return true;
  }

  // Die Gruppe in den Daten des Panels (eigene oder von Home Assistant)
  group(service = this.service) {
    const d = this.host._data?.recipient_groups;
    return [...(d?.own || []), ...(d?.ha || [])].find((g) => g.service === service) || null;
  }

  open(service, member = "") {
    if (!this.group(service)) return;
    if (service !== this.service) {
      this.resetList();
      this.data = null;
    }
    Object.assign(this, { service, member, tab: member ? "device" : "history", error: null, menu: false });
    if (!this._bound) {
      this._bound = true;
      this.dlg.addEventListener("close", () => {
        this.seq++;
        this.service = null;
        this.menu = false;
      });
    }
    this.data = this._cached() || (service === this.data?.service ? this.data : null);
    this.render();
    if (!this.dlg.open) this.dlg.showModal();
    this.load();
  }

  close() {
    this.dlg?.close();
  }

  _cached(hours = this.range) {
    const hit = this.cache.get(`${this.service}|${this.member}|${hours}`);
    return hit && Date.now() - hit.at < CACHE_MS ? hit.data : null;
  }

  async load(force = true) {
    if (!this.service) return;
    const seq = ++this.seq; // vor dem Zwischenspeicher (Review LOG-32): eine noch laufende Antwort gilt nach jedem Wechsel als überholt
    const cached = force ? null : this._cached();
    if (cached) {
      this.data = cached;
      this.loading = false;
      this.error = null;
      this.render();
      return;
    }
    this.loading = true;
    this.error = null;
    this.render();
    try {
      const msg = { type: "alarmageddon/delivery_history", service: this.service, hours: this.range };
      if (this.member) msg.member = this.member;
      const res = await this.host._hass.callWS(msg);
      if (seq !== this.seq) return;
      this.data = { ...res, service: this.service, member: this.member, at: Date.now() };
      this.cache.set(`${this.service}|${this.member}|${this.range}`, { at: Date.now(), data: this.data });
    } catch (err) {
      if (seq !== this.seq) return;
      this.data = null;
      this.error = errText(err);
    }
    this.loading = false;
    this.render();
  }

  // Nach einer Änderung der Gruppe oder einer Prüfung: neu holen, sobald das Fenster offen ist; eine entfernte Gruppe schliesst es
  refresh() {
    if (!this.dlg?.open || !this.service) return;
    this.cache.clear();
    if (!this.group()) {
      this.close();
      return;
    }
    this.load();
  }

  setMenu(open) {
    this.menu = open;
    const menu = this.dlg?.querySelector(".ag-hl-menu");
    if (menu) menu.hidden = !open;
    this.dlg?.querySelector('[data-sv="menu"]')?.setAttribute("aria-expanded", String(open));
    this.host._lastHtml?.delete(this.dlg);
  }

  // ----- Formate -----

  _stateOf(g) {
    const d = g?.delivery;
    if (!d) return { text: this._t("dlState_none"), cls: "off" };
    const m = this.member ? { [this.member]: d.members?.[this.member] || {} } : d.members || {};
    const states = Object.values(m).map((x) => x.state);
    if (d.running) return { text: this._t("dlState_pending"), cls: "act" };
    if (states.includes("failed")) return { text: this._t(this.member ? "dlState_failed" : "dlCount_failed", { n: states.filter((s) => s === "failed").length }), cls: "err" };
    if (states.includes("ok")) return { text: this._t("dlState_ok"), cls: "" };
    return { text: this._t("dlState_none"), cls: "off" };
  }

  _eventText(e) {
    if (e.r === "failed") return this._t("dlEv_failed");
    if (e.r === "na") return this._t("dlEv_na");
    return this._t(`dlEv_ok${Math.min(3, Math.max(1, e.s || 1))}`);
  }

  _fmtDur(seconds) {
    return seconds === null || seconds === undefined ? "–" : this._dur(seconds);
  }

  // ----- Rahmen -----

  render() {
    const dlg = this.dlg;
    if (!dlg || !this.service) return;
    const g = this.group();
    if (!g) {
      this.close();
      return;
    }
    const t = (k, v) => this._t(k, v);
    const d = this.data?.service === this.service && this.data?.member === this.member ? this.data : null;
    const cfg = g.delivery?.config;
    const running = Boolean(g.delivery?.running);
    const state = this._stateOf(g);
    const members = g.members || [];
    const sub = [g.service, t(members.length === 1 ? "dlDevicesOne" : "dlDevices", { n: members.length })].join(" · ");
    const s = d?.summary || {};
    const tileValue = {
      history: s.total ? `${Math.round((s.ok / s.total) * 100)} %` : "–",
      time: s.stage1_mean === null || s.stage1_mean === undefined ? "–" : this._fmtDur(s.stage1_mean),
      device: this.member ? short(this.member) : t(members.length === 1 ? "dlDevicesOne" : "dlDevices", { n: members.length }),
    };
    const tiles = TABS.map((tab) => `<button type="button" class="ag-sv-tile ${tab === this.tab ? "on" : ""}" data-sv="tab" data-tab="${tab}" role="tab" aria-selected="${tab === this.tab}">
        <span class="ag-sv-ti">${ic(TAB_ICON[tab], 22)}</span><span class="ag-sv-tx"><small>${txt(t(`dlTab_${tab}`))}</small><b>${esc(tileValue[tab])}</b></span></button>`).join("");
    const several = members.length > 1;
    const dot = (m) => {
      const st = g.delivery?.members?.[m]?.state;
      return `<span class="ag-sv-dot ${st === "ok" ? "ok" : st === "failed" ? "fail" : "none"}"></span>`;
    };
    const menu = !several ? "" : [["", t("dlAllDevices"), ""], ...members.map((m) => [m, short(m), g.delivery?.members?.[m]?.state ? t(`dlState_${g.delivery.members[m].state}`) : t("dlState_none")])].map(([m, name, note]) => {
      const on = m === this.member;
      return `<button type="button" class="ag-hl-mi ${on ? "on" : ""}" role="option" aria-selected="${on}" data-sv="pick" data-member="${esc(m)}">${m ? dot(m) : `<span class="ag-sv-dot none"></span>`}
        <span class="ag-hl-mt"><b>${esc(name)}</b>${note ? `<small>${txt(note)}</small>` : ""}</span>${on ? ic("check", 20) : ""}</button>`;
    }).join("");
    const title = this.member ? short(this.member) : g.name;
    const play = `<button type="button" class="ag-iconbtn ${running ? "ag-running" : ""}" data-sv="dl-test" data-service="${esc(g.service)}" data-member="${esc(this.member)}" ${cfg?.enabled ? "" : "disabled"}
      title="${esc(cfg?.enabled ? t(running ? "dlStop" : "dlTest") : t("dlTestOff"))}" aria-label="${esc(cfg?.enabled ? t(running ? "dlStop" : "dlTest") : t("dlTestOff"))}">${ic(running ? "stop" : "check", 18)}</button>`;
    const edit = `<button type="button" class="ag-iconbtn" data-sv="dl-edit" title="${esc(t("groupEdit"))}" aria-label="${esc(t("groupEdit"))}">${ic("pencil", 18)}</button>`;
    const body = this.tab === "device" ? this._deviceHtml(g) : this._chartHtml(g);
    this.host._setHtml(dlg, `<div class="ag-sv ag-hl ag-dl" data-tab="${this.tab}" ${body.busy ? "data-busy" : ""}>
      <div class="ag-sv-fix">
        <div class="ag-sv-head"><span class="ag-oav ag-tint ag-tint-groups on">${ic("signal", 24)}</span>
          <div class="ag-sv-ttl">${several ? `<button type="button" class="ag-hl-pick" data-sv="menu" aria-haspopup="listbox" aria-expanded="${this.menu}" title="${esc(t("dlSwitchDevice"))}"><b>${esc(title)}</b>${ic("arrowDown", 18)}</button>` : `<span class="ag-hl-pick one"><b>${esc(title)}</b></span>`}<small>${txt(this.member ? `${g.name} · ${short(g.service)}` : sub)}</small></div>
          <span class="ag-dl-state"><span class="ag-sv-pill ${state.cls}">${esc(state.text)}</span>${this._nextHtml(g)}</span>
          <div class="ag-wf-btns ag-hcbtns ag-sv-ha ag-hl-acts">${play}${edit}</div>
          ${several ? `<div class="ag-hl-menu" role="listbox" aria-label="${esc(t("dlSwitchDevice"))}" ${this.menu ? "" : "hidden"}>${menu}</div>` : ""}</div>
        <div class="ag-seg ag-sv-tiles n3" data-seg="sv-tabs" role="tablist">${tiles}</div>
        ${body.fix}
      </div>
      <div class="ag-sv-list">${body.list}</div></div>`);
    if (body.busy) loaderStart(this.host._root, this.host);
    this.host._placePills?.();
  }

  // Wann die nächste Prüfung geplant ist (Wunsch des Nutzers 2026-11-30), rechts neben dem Zustand: "Heute, 10:00", "Morgen, 10:00", sonst Wochentag und Datum; nur bei eingeschalteter Prüfung
  _nextHtml(g) {
    const next = g.delivery?.config?.enabled ? g.delivery.next_run : null;
    const at = next ? new Date(next) : null;
    if (!at || Number.isNaN(at.getTime())) return "";
    const locale = this.host._hass?.locale?.language || this.host._lang || "en";
    const time = at.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
    const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const days = Math.round((midnight(at) - midnight(new Date())) / 86400000);
    const day = days === 0 ? this._t("svToday") : days === 1 ? this._t("dlTomorrow") : at.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
    return `<span class="ag-t2 ag-small ag-dl-nextrun">${txt(this._t("dlNextRun", { when: `${day}, ${time}` }))}</span>`;
  }

  _rangeSeg() {
    return `<div class="ag-seg ag-sv-range" data-seg="sv-range" role="group">${RANGES.map((h) => `<button type="button" data-sv="range" data-hours="${h}" class="${h === this.range ? "on" : ""}" aria-pressed="${h === this.range}">${esc(this._t(RANGE_LABEL[h]))}</button>`).join("")}</div>`;
  }

  // Verlauf und Bestätigungszeit: Zeitraum, Kennzahlen, Grafik, Legende; darunter die Liste. Mit alten Daten bleibt alles gedimmt stehen, die Ladeanzeige liegt
  // über der Grafik (Design-Regel "Ladeanzeige bei Grafiken"); beim ersten Laden steht sie in einer leeren Fläche.
  _chartHtml(g) {
    const seg = this._rangeSeg();
    const t = (k, v) => this._t(k, v);
    if (this.error) return { fix: `${seg}<div class="ag-sv-msg">${esc(t("svError"))} <span class="ag-t2">${esc(this.error)}</span><br><button type="button" class="ag-btn" data-sv="retry">${esc(t("svRetry"))}</button></div>`, list: "" };
    const d = this.data?.service === this.service && this.data?.member === this.member ? this.data : null;
    if (!d) return { fix: `${seg}<div class="ag-sv-chart ag-sv-wait">${this._loader()}</div>`, list: "", busy: true };
    const busy = d.hours !== this.range;
    const s = d.summary || {};
    const W = this.narrow ? 358 : 832;
    let kpis;
    let chart;
    let legend;
    if (this.tab === "time") {
      const times = (d.calls || []).filter((c) => c.r === "ok" && c.d !== undefined && c.d !== null).map((c) => c.d);
      kpis = [[this._fmtDur(s.stage1_mean), t("dlKpiMean")], [this._fmtDur(times.length ? Math.max(...times) : null), t("dlKpiLongest")], [String(s.ok ?? 0), t("dlKpiOk")], !this.narrow && [String(s.later ?? 0), t("dlKpiLater")]];
      chart = this._timeChart(d, W);
      legend = this._legend([["ag-dl-i s1", t("dlLegS1")], ["ag-dl-i s2", t("dlLegS2")], ["ag-dl-i s3", t("dlLegS3")]]);
    } else {
      kpis = [[s.total ? `${Math.round((s.ok / s.total) * 100)} %` : "–", t("dlKpiRate")], [String(s.total ?? 0), t("dlKpiChecks")], [String(s.later ?? 0), t("dlKpiLater")], !this.narrow && [String(s.failed ?? 0), t("dlKpiFailed")]];
      chart = this._raster(d, g, W);
      legend = this._legend([["ag-dl-i s1", t("dlLegS1")], ["ag-dl-i s2", t("dlLegS2")], ["ag-dl-i s3", t("dlLegS3")], ["ag-dl-i fail", t("dlLegFailed")], ["ag-dl-i none", t("dlLegNone")]]);
    }
    return { fix: `${seg}${this._kpis(kpis)}<div class="ag-sv-chart">${chart}${busy ? this._loader() : ""}</div>${legend}`, list: this._listArea(this._paneSpec(d)), busy };
  }

  // ----- Grafiken -----

  // Abschnitte des Zeitraums, fein wie beim HealthCheck-Protokoll (Wunsch des Nutzers 2026-11-30: minütliche Prüfungen sollen man sehen): 5 Minuten (3 Std., 36 Zellen), 15 Minuten
  // (12 Std., 48), 30 Minuten (1 Tag, 48), Stunden (7 Tage, 168), 6 Stunden (30 Tage, 120), Wochen (6 Monate), Kalendermonate (1 Jahr)
  _edges(hours, now) {
    const end = now;
    if (hours >= 8760) {
      const out = [];
      const first = new Date(end);
      first.setDate(1);
      first.setHours(0, 0, 0, 0);
      for (let i = 11; i >= 0; i--) {
        const a = new Date(first.getFullYear(), first.getMonth() - i, 1).getTime();
        const b = new Date(first.getFullYear(), first.getMonth() - i + 1, 1).getTime();
        out.push([a, b]);
      }
      return out;
    }
    const step = hours <= 3 ? HOUR / 12 : hours <= 12 ? HOUR / 4 : hours <= 24 ? HOUR / 2 : hours <= 168 ? HOUR : hours <= 720 ? 6 * HOUR : 7 * DAY;
    let last = end;
    if (step >= DAY && hours < 4320) {
      const mid = new Date(end);
      mid.setHours(24, 0, 0, 0);
      last = mid.getTime(); // Tage enden um Mitternacht, der letzte ist der heutige
    } else if (step < DAY) last = Math.ceil(end / step) * step;
    const n = Math.round((hours * HOUR) / step);
    return Array.from({ length: n }, (_v, i) => [last - (n - i) * step, last - (n - i - 1) * step]);
  }

  // Beschriftung eines Abschnitts: Uhrzeit bis 1 Tag; bei 7 und 30 Tagen Tag und Uhrzeit (die Zellen sind kürzer als ein Tag)
  _cellLabel(ms, hours) {
    return hours > 24 && hours <= 720 ? `${this._edgeLabel(ms, hours)} ${this._clock(ms)}` : this._edgeLabel(ms, hours);
  }

  _edgeLabel(ms, hours) {
    const loc = this._locale();
    if (hours <= 24) return this._clock(ms);
    if (hours >= 8760) return new Date(ms).toLocaleDateString(loc, { month: "short" });
    return new Date(ms).toLocaleDateString(loc, { day: "numeric", month: "short" });
  }

  // Raster: eine Zeile je Gerät (nur ein Gerät gewählt: eine hohe Zeile), eine Zelle je Abschnitt in der Farbe des schlechtesten Ausgangs darin;
  // Abschnitte ohne Prüfung grau. Wie im Mockup "Monate × Mitglied".
  _raster(d, g, W) {
    const t = (k) => this._t(k);
    if (!d.points?.length) return `<div class="ag-sv-msg ag-t2">${esc(t("dlNone"))}</div>`;
    const now = Date.now();
    const edges = this._edges(d.hours, now);
    const members = this.member ? [this.member] : [...new Set([...(g.members || []), ...d.points.map((p) => p[1])])];
    const L = this.narrow ? 94 : 150;
    const R = W - 4;
    const single = members.length === 1;
    const rowH = single ? 84 : 22;
    const gapY = single ? 0 : 6;
    const top = 6;
    const H = top + members.length * (rowH + gapY) + 22;
    const cw = (R - L) / edges.length;
    const cell = new Map();
    for (const [at, m, result, stage, by] of d.points) {
      const ms = at * 1000;
      const i = edges.findIndex(([a, b]) => ms >= a && ms < b);
      if (i < 0) continue;
      const key = `${m}|${i}`;
      const kind = kindOf(result, stage, by);
      const cur = cell.get(key);
      if (!cur || RANK[kind] > RANK[cur.kind]) cell.set(key, { kind, n: (cur?.n || 0) + 1 });
      else cur.n += 1;
    }
    let s = "";
    members.forEach((m, r) => {
      const y = top + r * (rowH + gapY);
      s += this._txt(L - 8, y + rowH / 2 + 4, short(m).replace(/^mobile_app_/, "").slice(0, this.narrow ? 13 : 22), "end");
      edges.forEach(([a, b], i) => {
        const c = cell.get(`${m}|${i}`);
        const x = L + i * cw;
        const w = Math.max(1, cw - (cw > 6 ? 2 : 0.6));
        const tip = `${short(m)} · ${this._cellLabel(a, d.hours)}${c ? ` · ${t(c.kind === "fail" ? "dlRes_failed" : c.kind === "na" ? "dlRes_na" : `dlLegS${c.kind.slice(1)}`)}` : ""}`;
        s += `<rect class="ag-dl-c ${c ? c.kind : "none"}" x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="${rowH}" rx="${cw > 6 ? 3 : 1}"><title>${esc(tip)}</title></rect>`;
      });
    });
    const axis = H - 6;
    for (const [i, anchor] of [[0, "start"], [Math.floor(edges.length / 2), "middle"], [edges.length - 1, "end"]]) {
      const x = anchor === "start" ? L : anchor === "end" ? R : L + (i + 0.5) * cw;
      s += this._txt(x, axis, this._edgeLabel(edges[i][0], d.hours), anchor);
    }
    return this._svg(W, H, s, this._t("dlTab_history"));
  }

  // Bestätigungszeit: Linie mit Punkten, ein Punkt je erreichter Prüfung in der Farbe der Stufe; Achse in Sekunden oder Minuten
  _timeChart(d, W) {
    const rows = (d.calls || []).filter((c) => c.r === "ok" && c.d !== undefined && c.d !== null).sort((a, b) => a.t - b.t);
    if (!rows.length) return `<div class="ag-sv-msg ag-t2">${esc(this._t("dlNone"))}</div>`;
    const now = Date.now();
    const start = now - d.hours * HOUR;
    const H = 170;
    const L = 52;
    const R = W - 8;
    const top = 12;
    const bottom = H - 24;
    const maxRaw = Math.max(...rows.map((r) => r.d), 10);
    const nice = [10, 30, 60, 120, 300, 600, 1800, 3600, 7200, 21600, 86400];
    const max = nice.find((v) => v >= maxRaw) || Math.ceil(maxRaw / 3600) * 3600;
    const x = (ms) => L + ((ms - start) / (now - start)) * (R - L);
    const y = (v) => bottom - (Math.min(max, v) / max) * (bottom - top);
    let s = "";
    for (const v of [0, max / 2, max]) s += `<line class="sv-grid" x1="${L}" y1="${y(v).toFixed(1)}" x2="${R}" y2="${y(v).toFixed(1)}"/>${this._txt(L - 6, y(v) + 4, v ? this._dur(v) : "0", "end")}`;
    const pts = rows.map((r) => [x(r.t * 1000), y(r.d), r]);
    if (pts.length > 1) s += `<path class="sv-line" d="${pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`).join(" ")}"/>`;
    for (const [px, py, r] of pts) s += `<circle class="ag-dl-pt ${kindOf(r.r, r.s, r.b)}" cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4.5"><title>${esc(`${short(r.m)} · ${this._edgeLabel(r.t * 1000, 24)} · ${this._dur(r.d)}`)}</title></circle>`;
    for (const [ms, anchor, px] of [[start, "start", L], [(start + now) / 2, "middle", (L + R) / 2], [now, "end", R]]) s += this._txt(px, H - 6, this._edgeLabel(ms, d.hours), anchor);
    return this._svg(W, H, s, this._t("dlTab_time"));
  }

  // ----- Liste: Ereignisse und alle Prüfungen -----

  _paneSpec(d) {
    return this._callsSpec(d);
  }

  _rows(list) {
    return list.map((e) => {
      const tt = e.t * 1000;
      const what = this._eventText(e);
      const dur = this._fmtDur(e.d ?? null);
      const dev = short(e.m);
      const dotc = kindOf(e.r, e.s);
      const dot = `<span class="ag-dl-dot ${dotc}"></span>`;
      return {
        t: tt,
        sort: { time: tt, device: dev, event: what, duration: e.d ?? Infinity },
        hay: [dev, what, dur, this._dayLabel(new Date(tt)), this._clock(tt), this._clockSec(tt)],
        wide: (when) => `<tr data-kind="${dotc}"><td>${esc(when)}</td><td>${esc(dev)}</td><td><span class="ag-sv-ev">${dot}${esc(what)}</span></td><td>${esc(dur)}</td></tr>`,
        narrow: (when) => `<tr data-kind="${dotc}"><td>${esc(when)}</td><td><span class="ag-sv-ev">${dot}<span>${esc(what)}<small>${txt(e.d === undefined || e.d === null ? dev : `${dev} · ${dur}`)}</small></span></span></td></tr>`,
      };
    });
  }

  _cols() {
    return {
      cols: [["time", "dlColTime", "c1"], ["device", "dlColDevice", ""], ["event", "dlColEvent", ""], ["duration", "dlColDuration", "c5"]],
      ncols: [["time", "dlColTime", ""], ["event", "dlColEvent", ""]],
    };
  }

  _callsSpec(d) {
    const all = d.calls || [];
    const total = Number.isInteger(d.calls_total) ? d.calls_total : all.length;
    const notes = [];
    if (all.length < total) notes.push(this._t("svListTruncated", { shown: all.length, total }));
    const shown = this.onlyNotable ? all.filter(notable) : all;
    // "Nur Auffälliges" zählt alle auffälligen Prüfungen im Zeitraum, nicht nur die unter den neuesten (Review 2026-12-14, PMISC-2: der Server
    // schickt notable_total, das Panel las es nie); fehlen ältere in der Liste, sagt es der Hinweis
    if (this.onlyNotable) {
      const notableTotal = Number.isInteger(d.notable_total) ? Math.max(d.notable_total, shown.length) : shown.length;
      const notableNotes = shown.length < notableTotal ? [this._t("dlNotableTruncated", { shown: shown.length, total: notableTotal })] : [];
      return { rows: this._rows(shown), total: notableTotal, notes: notableNotes, seconds: true, ...this._cols(), empty: `<div class="ag-sv-msg ag-t2">${esc(this._t("dlNone"))}</div>` };
    }
    return { rows: this._rows(shown), total, notes, seconds: true, ...this._cols(), empty: `<div class="ag-sv-msg ag-t2">${esc(this._t("dlNone"))}</div>` };
  }

  // Eine Liste aller Prüfungen (Wunsch des Nutzers 2026-11-29, ersetzt die Reiter "Ereignisse" und "Alle Prüfungen", die fast immer dasselbe zeigten);
  // die Pille "Nur Auffälliges" blendet normale Prüfungen aus, die mit dem stillen Befehl geklappt haben
  _listArea(spec) {
    const note = (n) => `<p class="ag-sv-note">${esc(n)}</p>`;
    const search = searchField("data-sv", "lq", this.lq.calls, this._t("dlSearch"), this._t("clearSearch"));
    const pill = `<button type="button" class="ag-chip ${this.onlyNotable ? "on" : ""}" data-sv="notable" aria-pressed="${this.onlyNotable}">${ic("alert", 16)}<span>${esc(this._t("dlOnlyNotable"))}</span></button>`;
    return `<div class="ag-sv-lbar"><div class="ag-sv-chips">${pill}<span class="ag-sv-n ag-t2">${spec.total}</span></div>${search}</div><div class="ag-sv-rows">${this._rowsHtml(spec, true)}</div>${spec.notes.map(note).join("")}`;
  }

  // ----- Gerät: nur zur Ansicht, Name und Dienst zum Kopieren (nie Adresse oder Schlüssel) -----

  _deviceHtml(g) {
    const t = (k, v) => this._t(k, v);
    const list = this.member ? [this.member] : g.members || [];
    if (!list.length) return { fix: "", list: `<div class="ag-sv-msg ag-t2">${esc(t("groupNoMembersShort"))}</div>` };
    const row = (label, value, copy = "") => (value ? `<div class="ag-sv-drow"><span class="ag-t2">${esc(label)}</span><b>${esc(value)}</b>${copy ? copyBtn(copy, t("svCopy", { name: label }), 'data-sv="copy"', "ag-sv-copy") : ""}</div>` : "");
    const cards = list.map((m) => {
      const st = g.delivery?.members?.[m] || {};
      const stateText = st.state ? t(`dlState_${st.state}`) : t("dlState_none");
      const since = st.since ? this.host._fmtTime(st.since) : "";
      const last = st.last_ok ? this.host._fmtTime(st.last_ok) : "";
      const stage = st.state === "ok" && st.stage ? t(`dlStage${st.stage}`) : "";
      return `<div class="ag-label">${esc(short(m))}</div><div class="ag-card ag-sv-dcard">${row(t("dlColDevice"), short(m), short(m))}${row(t("dlRowService"), m, m)}${row(t("dlColResult"), stateText)}${row(t("dlColStage"), stage)}${row(t("dlColSince"), since)}${row(t("dlColLastOk"), last)}</div>`;
    }).join("");
    return { fix: "", list: `<div class="ag-sv-device">${cards}</div>` };
  }

  // ----- Ereignisse -----

  onClick(el) {
    const act = el.dataset.sv;
    if (act === "menu") {
      this.setMenu(!this.menu);
      return true;
    }
    if (this.menu) this.setMenu(false);
    if (act === "pick") {
      if ((el.dataset.member || "") !== this.member) {
        this.member = el.dataset.member || "";
        this.data = this._cached() || null;
        if (this.member) this.tab = this.tab === "history" || this.tab === "time" ? this.tab : "device";
        this.render();
        this.load(false);
      }
    } else if (act === "tab") {
      if (el.dataset.tab === this.tab) return true;
      this.tab = el.dataset.tab;
      this.render();
    } else if (act === "range") {
      const hours = Number(el.dataset.hours);
      if (hours === this.range && this.data?.hours === hours) return true;
      this.range = hours;
      this.load(false);
    } else if (act === "dl-test") this.host.groups._dlTest(el);
    else if (act === "dl-edit") {
      const g = this.group();
      if (g) this.host.groups.openForm(g.id || "", g.id ? "" : g.service);
    } else if (act === "retry") this.load();
    else if (act === "notable") {
      this.onlyNotable = !this.onlyNotable;
      this.render();
    } else if (["copy", "lsort", "lq-clear"].includes(act)) return super.onClick(el);
    else return false;
    return true;
  }
}
