// Empfangsprüfung (1.102.0, Wunsch und Entscheide des Nutzers 2026-11-29, Mockup docs/mockups/empfangspruefung-v1): das Fenster mit Verlauf, Bestätigungszeit
// und Geräten einer Gruppe, im Aufbau wie das Protokoll der HealthCheck-Dienste (Zeiträume 3 Std. bis 1 Jahr, Reiter, Suche, Sortierung nach jeder Spalte,
// Testknopf im Kopf). Am Computer ein Fenster, auf dem Handy Vollbild (wie jedes Fenster der Konfiguration).
//
// Die Daten kommen ausgewertet vom Server (delivery_log.py, `alarmageddon/delivery_history`); hier wird nur gezeichnet. Vier Farben in der Grafik: erreicht mit
// dem stillen Befehl (grün), erst mit einer späteren Stufe (orange), ausgefallen (rot), nicht prüfbar (grau). Im Reiter "Gerät" stehen nur der Name des Dienstes
// und seine Kennung zum Kopieren, nie die Adresse des Bildes oder ein Schlüssel (der Server kennt sie dem Panel gegenüber nicht).
const V = new URL(import.meta.url).search;
const { copyBtn, copyValue, errText, esc, ic, iconTitle, matchQuery, searchField } = await import(`./common.js${V}`);

const RANGES = [3, 12, 24, 168, 720, 4320, 8760];
const RANGE_LABEL = { 3: "svR3h", 12: "svR12h", 24: "svR1d", 168: "svR7d", 720: "svR30d", 4320: "svR6m", 8760: "svR1y" };
const TABS = ["history", "time", "device"];
const TAB_ICON = { history: "history", time: "timer", device: "cellphoneCheck" };
const COLOR = { ok: "#43a047", later: "#fb8c00", failed: "#e53935", na: "#9e9e9e" };
const CACHE_MS = 30000;
export const short = (service) => String(service || "").replace(/^notify\./, "");
// Farbe eines Punktes: erreicht mit Stufe 1 grün, mit Stufe 2 oder 3 orange, ausgefallen rot, nicht prüfbar grau
const kindOf = (result, stage) => (result === "failed" ? "failed" : result === "na" ? "na" : stage >= 2 ? "later" : "ok");

export class DeliveryView {
  constructor(host) {
    this.host = host;
    this.service = null;
    this.member = ""; // leer = alle Geräte der Gruppe
    this.tab = "history";
    this.range = 168;
    this.pane = "events";
    this.q = "";
    this.sort = { key: "time", dir: "desc" };
    this.data = null;
    this.error = null;
    this.loading = false;
    this.seq = 0;
    this.cache = new Map();
  }

  _t(key, vars) {
    return this.host._t(key, vars);
  }

  get dlg() {
    return this.host._root.getElementById("ag-dlview");
  }

  // Die Gruppe in den Daten des Panels (eigene oder von Home Assistant)
  group(service = this.service) {
    const d = this.host._data?.recipient_groups;
    return [...(d?.own || []), ...(d?.ha || [])].find((g) => g.service === service) || null;
  }

  open(service, member = "") {
    if (!this.group(service)) return;
    if (service !== this.service) {
      this.q = "";
      this.data = null;
    }
    Object.assign(this, { service, member, tab: member ? "device" : "history", error: null });
    if (!this._bound) {
      this._bound = true;
      this.dlg.addEventListener("close", () => {
        this.seq++;
        this.service = null;
      });
    }
    const cached = this._cached();
    if (cached) this.data = cached;
    this.render();
    if (!this.dlg.open) this.dlg.showModal();
    this.load();
  }

  close() {
    this.dlg?.close();
  }

  _cached() {
    const hit = this.cache.get(`${this.service}|${this.member}|${this.range}`);
    return hit && Date.now() - hit.at < CACHE_MS ? hit.data : null;
  }

  async load(force = true) {
    if (!this.service) return;
    const cached = force ? null : this._cached();
    if (cached) {
      this.data = cached;
      this.error = null;
      this.render();
      return;
    }
    const seq = ++this.seq;
    this.loading = true;
    this.error = null;
    this.render();
    try {
      const msg = { type: "alarmageddon/delivery_history", service: this.service, hours: this.range };
      if (this.member) msg.member = this.member;
      const res = await this.host._hass.callWS(msg);
      if (seq !== this.seq) return;
      this.data = res;
      this.cache.set(`${this.service}|${this.member}|${this.range}`, { at: Date.now(), data: res });
    } catch (err) {
      if (seq !== this.seq) return;
      this.data = null;
      this.error = errText(err);
    }
    this.loading = false;
    this.render();
  }

  // Nach dem Speichern oder einer Prüfung: neu holen, sobald das Fenster offen ist
  refresh() {
    if (!this.dlg?.open || !this.service) return;
    this.cache.clear();
    if (!this.group()) return this.close();
    this.load();
  }

  _fmt(ms) {
    return new Date(ms).toLocaleString(this.host._lang || "en", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  }

  _dur(seconds) {
    if (seconds === null || seconds === undefined) return "–";
    if (seconds < 60) return `${Math.round(seconds)} s`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)} min ${Math.round(seconds % 60)} s`;
    return `${Math.floor(seconds / 3600)} h ${Math.round((seconds % 3600) / 60)} min`;
  }

  // ----- Zeichnen -----

  render() {
    const dlg = this.dlg;
    if (!dlg || !this.service) return;
    const g = this.group();
    if (!g) return;
    const top = dlg.querySelector(".ag-sv-scroll")?.scrollTop || 0;
    const t = (k, v) => this._t(k, v);
    const d = g.delivery;
    const running = Boolean(d?.running);
    const members = d?.members || {};
    const options = [`<option value="">${esc(t("dlAllDevices"))}</option>`, ...g.members.map((m) => `<option value="${esc(m)}" ${m === this.member ? "selected" : ""}>${esc(short(m))}</option>`)].join("");
    const ranges = `<div class="ag-seg ag-sv-range" role="tablist">${RANGES.map((h) => `<button type="button" role="tab" class="${h === this.range ? "on" : ""}" data-grp="dl-range" data-hours="${h}" data-seg="${h}">${esc(t(RANGE_LABEL[h]))}</button>`).join("")}</div>`;
    const play = `<button type="button" class="ag-btn ${running ? "ag-running" : ""}" data-grp="dl-test" data-service="${esc(g.service)}" data-member="${esc(this.member)}" ${d?.config?.enabled ? "" : "disabled"} title="${esc(d?.config?.enabled ? t(running ? "dlStop" : "dlTest") : t("dlTestOff"))}">${ic(running ? "stop" : "play", 16)}${esc(t(running ? "dlStop" : "dlTest"))}</button>`;
    const counts = d?.counts || {};
    const tiles = TABS.map((k) => `<button type="button" class="ag-sv-tile ${this.tab === k ? "on" : ""}" data-grp="dl-tab" data-tab="${k}" role="tab" aria-selected="${this.tab === k}">${ic(TAB_ICON[k], 20)}<span>${esc(t(`dlTab_${k}`))}</span></button>`).join("");
    const total = (counts.ok || 0) + (counts.failed || 0) + (counts.pending || 0) + (counts.na || 0);
    const head = `<div class="ag-pop-head ag-dl-head">${iconTitle("signal", "ag-tint ag-tint-groups on", g.name)}<div class="ag-t2 ag-small ag-dl-svc">${esc(g.service)}${total ? ` · ${esc(t("dlDevices", { n: total }))}` : ""}</div>
      <div class="ag-dl-tools"><select class="ag-input ag-dl-device" data-grp="dl-member" aria-label="${esc(t("dlColDevice"))}">${options}</select>${play}</div>${ranges}</div>`;
    let body;
    if (this.error) body = `<div class="ag-card ag-popempty"><span class="ag-warntext">${esc(this.error)}</span></div>`;
    else if (!this.data) body = `<div class="ag-card ag-popempty"><span class="ag-t2">…</span></div>`;
    else if (this.tab === "history") body = this._historyHtml(g);
    else if (this.tab === "time") body = this._timeHtml();
    else body = this._deviceHtml(g, members);
    dlg.innerHTML = `<div class="ag-dlg-body ag-sv-body ag-dl-body">${head}<div class="ag-sv-tiles ag-dl-tabs" role="tablist">${tiles}</div>
      <div class="ag-sv-scroll ${this.loading ? "ag-dim" : ""}">${body}</div>
      <div class="ag-dlg-btns"><button class="ag-btn" data-grp="dl-close">${esc(t("close"))}</button></div></div>`;
    const again = dlg.querySelector(".ag-sv-scroll");
    if (again && top) again.scrollTop = top;
  }

  // Verlauf: die Grafik (ein Punkt je Prüfung und Gerät, vier Farben) und darunter die Liste
  _historyHtml(g) {
    const t = (k, v) => this._t(k, v);
    const s = this.data.summary || {};
    const kpi = (label, value) => `<div class="ag-kpi"><b>${esc(String(value))}</b><span>${esc(label)}</span></div>`;
    const kpis = `<div class="ag-kpis">${kpi(t("dlKpiChecks"), s.total ?? 0)}${kpi(t("dlKpiOk"), s.ok ?? 0)}${kpi(t("dlKpiLater"), s.later ?? 0)}${kpi(t("dlKpiFailed"), s.failed ?? 0)}</div>`;
    return `${kpis}${this._graphHtml(g)}${this._legendHtml()}${this._listHtml()}`;
  }

  _legendHtml() {
    const t = (k) => this._t(k);
    return `<div class="ag-dl-legend">${["ok", "later", "failed", "na"].map((k) => `<span><i style="background:${COLOR[k]}"></i>${esc(t(`dlLeg_${k}`))}</span>`).join("")}</div>`;
  }

  // Eine Zeile je Gerät, ein Punkt je Prüfung auf der Zeitachse des Zeitraums
  _graphHtml(g) {
    const points = this.data.points || [];
    const now = Date.now();
    const start = now - this.range * 3600000;
    const devices = [...new Set([...(this.member ? [this.member] : g.members), ...points.map((p) => p[1])])].filter((m) => !this.member || m === this.member);
    if (!points.length) return `<div class="ag-card ag-dl-graph ag-popempty"><span class="ag-t2">${esc(this._t("dlNone"))}</span></div>`;
    const rowH = 26;
    const labelW = 120;
    const W = 640;
    const H = devices.length * rowH + 28;
    const x = (ms) => labelW + ((ms - start) / (now - start)) * (W - labelW - 10);
    let svg = `<svg class="ag-dl-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(this._t("dlTab_history"))}">`;
    devices.forEach((m, i) => {
      const y = 14 + i * rowH;
      svg += `<line x1="${labelW}" x2="${W - 10}" y1="${y}" y2="${y}" stroke="currentColor" stroke-opacity=".12"/><text x="4" y="${y + 4}" font-size="11" fill="currentColor" fill-opacity=".7">${esc(short(m).slice(0, 18))}</text>`;
    });
    for (const [at, member, result, stage, by] of points) {
      const i = devices.indexOf(member);
      if (i < 0) continue;
      const ms = at * 1000;
      if (ms < start) continue;
      svg += `<circle cx="${x(ms).toFixed(1)}" cy="${14 + i * rowH}" r="5" fill="${COLOR[kindOf(result, stage)]}" ${by === "test" ? 'stroke="currentColor" stroke-width="1.5"' : ""}><title>${esc(`${short(member)} · ${this._fmt(ms)} · ${this._t(`dlRes_${result}`)}`)}</title></circle>`;
    }
    svg += `<text x="${labelW}" y="${H - 4}" font-size="10" fill="currentColor" fill-opacity=".6">${esc(this._fmt(start))}</text><text x="${W - 10}" y="${H - 4}" font-size="10" text-anchor="end" fill="currentColor" fill-opacity=".6">${esc(this._fmt(now))}</text></svg>`;
    return `<div class="ag-card ag-dl-graph">${svg}</div>`;
  }

  // Bestätigungszeit: wie lange die Geräte mit dem stillen Befehl brauchten (nur erreichte Prüfungen); Linie mit Punkten
  _timeHtml() {
    const rows = (this.data.calls || []).filter((c) => c.r === "ok" && c.d !== undefined).sort((a, b) => a.t - b.t);
    if (!rows.length) return `<div class="ag-card ag-dl-graph ag-popempty"><span class="ag-t2">${esc(this._t("dlNone"))}</span></div>`;
    const mean = this.data.summary?.stage1_mean;
    const max = Math.max(...rows.map((r) => r.d), 1);
    const W = 640;
    const H = 180;
    const x = (i) => 30 + (rows.length === 1 ? (W - 40) / 2 : (i / (rows.length - 1)) * (W - 40));
    const y = (v) => H - 24 - (v / max) * (H - 44);
    const line = rows.map((r, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(r.d).toFixed(1)}`).join(" ");
    const dots = rows.map((r, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(r.d).toFixed(1)}" r="4" fill="${COLOR[kindOf(r.r, r.s)]}"><title>${esc(`${short(r.m)} · ${this._fmt(r.t * 1000)} · ${this._dur(r.d)}`)}</title></circle>`).join("");
    const svg = `<svg class="ag-dl-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path d="${line}" fill="none" stroke="${COLOR.ok}" stroke-width="2"/>${dots}
      <text x="4" y="${y(max) + 4}" font-size="10" fill="currentColor" fill-opacity=".6">${esc(this._dur(max))}</text><text x="4" y="${H - 20}" font-size="10" fill="currentColor" fill-opacity=".6">0</text></svg>`;
    return `<div class="ag-kpis"><div class="ag-kpi"><b>${esc(mean === null || mean === undefined ? "–" : this._dur(mean))}</b><span>${esc(this._t("dlKpiMean"))}</span></div></div><div class="ag-card ag-dl-graph">${svg}</div>${this._legendHtml()}`;
  }

  // Gerät: Zustand je Gerät, Name des Dienstes und seine Kennung zum Kopieren (nie eine Adresse oder ein Schlüssel)
  _deviceHtml(g, members) {
    const t = (k, v) => this._t(k, v);
    const list = this.member ? [this.member] : g.members;
    if (!list.length) return `<div class="ag-card ag-popempty"><span class="ag-t2">${esc(t("groupNoMembersShort"))}</span></div>`;
    const rows = list.map((m) => {
      const st = members[m] || {};
      const state = st.state || "none";
      const kind = state === "ok" ? kindOf("ok", st.stage || 1) : state === "failed" ? "failed" : state === "na" ? "na" : "";
      const when = st.since ? this._fmt(new Date(st.since).getTime()) : "–";
      const last = st.last_ok ? this._fmt(new Date(st.last_ok).getTime()) : "–";
      return `<tr><td><b>${esc(short(m))}</b></td><td>${kind ? `<span class="ag-dl-state"><i style="background:${COLOR[kind]}"></i>${esc(t(`dlState_${state}`))}</span>` : `<span class="ag-t2">${esc(t("dlState_none"))}</span>`}</td>
        <td>${esc(when)}</td><td>${esc(last)}</td><td class="ag-acts">${copyBtn(short(m), t("dlCopyName"), 'data-grp="dl-copy"')}${copyBtn(m, t("dlCopyId"), 'data-grp="dl-copy"')}</td></tr>`;
    }).join("");
    const th = (label) => `<th>${esc(label)}</th>`;
    return `<div class="ag-card ag-codewrap"><table class="ag-table ag-codetable ag-dl-table"><tr>${th(t("dlColDevice"))}${th(t("dlColResult"))}${th(t("dlColSince"))}${th(t("dlColLastOk"))}<th></th></tr>${rows}</table></div>`;
  }

  // Liste unter der Grafik: "Ereignisse" (Prüfungen, bei denen etwas war) und "Alle Prüfungen", nach dem Zeitraum gefiltert, Zahl = Zahl der Liste
  _listHtml() {
    const t = (k, v) => this._t(k, v);
    const data = this.data;
    const key = this.pane;
    const all = key === "events" ? data.events || [] : data.calls || [];
    const total = key === "events" ? data.events_total : data.calls_total;
    const rows = all.filter((r) => matchQuery(this.q, short(r.m), t(`dlRes_${r.r}`), t(`dlBy_${r.b}`), this._fmt(r.t * 1000)));
    const dir = this.sort.dir === "desc" ? -1 : 1;
    const val = (r) => ({ time: r.t, device: short(r.m), result: r.r, stage: r.s, duration: r.d ?? -1, by: r.b }[this.sort.key]);
    rows.sort((a, b) => {
      const x = val(a);
      const y = val(b);
      return (typeof x === "string" ? x.localeCompare(y) : x - y) * dir;
    });
    const pane = (k, label, n) => `<button type="button" role="tab" class="${this.pane === k ? "on" : ""}" data-grp="dl-pane" data-pane="${k}" data-seg="${k}">${esc(label)} ${n}</button>`;
    const panes = `<div class="ag-seg" role="tablist">${pane("events", t("dlPaneEvents"), data.events_total ?? 0)}${pane("calls", t("dlPaneCalls"), data.calls_total ?? 0)}</div>`;
    const th = (k, label) => {
      const on = this.sort.key === k;
      return `<th aria-sort="${on ? (this.sort.dir === "desc" ? "descending" : "ascending") : "none"}"><button type="button" class="ag-sortbtn ${on ? "on" : ""}" data-grp="dl-sort" data-key="${k}">${esc(label)}${on ? ic(this.sort.dir === "desc" ? "arrowDown" : "arrowUp", 14) : ""}</button></th>`;
    };
    const lines = rows.map((r) => `<tr><td>${esc(this._fmt(r.t * 1000))}</td><td>${esc(short(r.m))}</td><td><span class="ag-dl-state"><i style="background:${COLOR[kindOf(r.r, r.s)]}"></i>${esc(t(`dlRes_${r.r}`))}</span></td><td>${r.s ? esc(t(`dlStage${r.s}`)) : "–"}</td><td>${esc(this._dur(r.d ?? null))}</td><td>${esc(t(`dlBy_${r.b}`))}</td></tr>`).join("");
    const table = rows.length
      ? `<div class="ag-card ag-codewrap"><table class="ag-table ag-codetable ag-dl-table"><tr>${th("time", t("dlColTime"))}${th("device", t("dlColDevice"))}${th("result", t("dlColResult"))}${th("stage", t("dlColStage"))}${th("duration", t("dlColDuration"))}${th("by", t("dlColBy"))}</tr>${lines}</table></div>`
      : `<div class="ag-card ag-popempty"><span class="ag-t2">${esc(t("dlNone"))}</span></div>`;
    const more = total > all.length ? `<p class="ag-t2 ag-small">${esc(t("dlTruncated", { n: all.length, total }))}</p>` : "";
    return `<div class="ag-dl-list"><div class="ag-tools ag-dl-listtools">${panes}${searchField("data-grp", "dl-search", this.q, t("dlSearch"), t("clearSearch"))}</div>${table}${more}</div>`;
  }

  // ----- Ereignisse -----

  onClick(el) {
    const act = el.dataset.grp;
    if (act === "dl-close") this.close();
    else if (act === "dl-range") {
      this.range = Number(el.dataset.hours);
      this.load(false);
    } else if (act === "dl-tab") {
      this.tab = el.dataset.tab;
      this.render();
    } else if (act === "dl-pane") {
      this.pane = el.dataset.pane;
      this.render();
    } else if (act === "dl-sort") {
      const key = el.dataset.key;
      this.sort = { key, dir: this.sort.key === key && this.sort.dir === "desc" ? "asc" : "desc" };
      this.render();
    } else if (act === "dl-search-clear") {
      this.q = "";
      this._rowsOnly();
      this.dlg.querySelector('[data-grp="dl-search"]')?.focus();
    } else if (act === "dl-copy") copyValue(el, this.host._root.ownerDocument);
    else return false;
    return true;
  }

  onInput(el) {
    if (el.dataset.grp !== "dl-search") return false;
    this.q = el.value;
    el.closest(".list-search")?.querySelector(".ag-clear")?.toggleAttribute("hidden", !el.value);
    this._rowsOnly();
    return true;
  }

  // Beim Tippen nur die Liste neu zeichnen: das Suchfeld behält Fokus und Text
  _rowsOnly() {
    const box = this.dlg?.querySelector(".ag-dl-list");
    if (!box || !this.data) return;
    const input = box.querySelector('[data-grp="dl-search"]');
    const caret = input?.selectionStart;
    box.outerHTML = this._listHtml();
    const next = this.dlg.querySelector('[data-grp="dl-search"]');
    if (next && this.q) {
      next.value = this.q;
      next.focus();
      if (caret !== undefined && caret !== null) next.setSelectionRange(caret, caret);
    }
  }

  onChange(el) {
    if (el.dataset.grp !== "dl-member") return false;
    this.member = el.value;
    this.tab = this.member && this.tab === "history" ? this.tab : this.tab;
    this.load(false);
    return true;
  }
}
