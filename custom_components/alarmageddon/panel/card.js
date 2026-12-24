// Dashboard-Karten von Alarmageddon (1.34.0): "Bedienteil" und "Status", dieselben Kacheln wie die Übersicht des Panels, für jedes Dashboard.
// Die Karten laufen in der Oberfläche von Home Assistant, nicht im Panel: sie lesen nur Entitäten (jeder Nutzer sieht sie) und steuern
// über die Dienste von HA (alarm_control_panel.alarm_arm_*, alarm_disarm, alarmageddon.acknowledge). Das Panel braucht Administratorrechte,
// die Karten nicht; ob ein Code nötig ist, entscheidet die Alarmanlage (HA prüft ihn), nie die Karte.

const V = new URL(import.meta.url).search;
// Zugleich laden wie das Panel (Review PERF-20): nacheinander wartete jedes Modul eine ganze Anfrage auf das vorige
const [{ pickLang, pickLocale, translate, ensureLang }, { CSS }, { ic, esc, txt, MODE_ICON, MODE_KEY, ARMED, GONE, relFormat }, { installSeg }] = await Promise.all(
  ["strings", "styles", "common", "seg"].map((name) => import(`./${name}.js${V}`)),
);

const FEATURE = { home: 1, away: 2, night: 4 }; // AlarmControlPanelEntityFeature
const ARM_SERVICE = { home: "alarm_arm_home", away: "alarm_arm_away", night: "alarm_arm_night" };
// Entitäten derselben Anlage (dasselbe Gerät) über die Registrierung, die Home Assistant dem Frontend gibt. Gemerkt je Stand der Registrierung
// (Code-Review 1.63.0): Home Assistant gibt der Karte bei jeder Zustandsänderung im ganzen Haus ein neues hass, die Registrierung bleibt dabei
// dasselbe Objekt und wird bei einer Änderung ersetzt. Bis 1.62.0 lief die Suche über alle Entitäten des Hauses bei jedem Aufruf, zweimal je Update.
const memo = new WeakMap();
const deviceEntities = (hass, alarmId) => {
  const entities = hass.entities;
  if (!entities) return [];
  let byAlarm = memo.get(entities);
  if (!byAlarm) memo.set(entities, (byAlarm = new Map()));
  if (!byAlarm.has(alarmId)) {
    const device = entities[alarmId]?.device_id;
    byAlarm.set(alarmId, device ? Object.values(entities).filter((e) => e.device_id === device && e.platform === "alarmageddon") : []);
  }
  return byAlarm.get(alarmId);
};
const ready = (hass, alarmId) => {
  const all = deviceEntities(hass, alarmId);
  const byKey = (key) => all.find((e) => e.translation_key === key)?.entity_id;
  return { ready: ["home", "away", "night"].map((m) => [m, byKey(`ready_${m}`)]).filter(([, id]) => id && hass.states[id]), status: byKey("status") };
};

// Eigene Stile der Karte: das Panel ist eine ganze Seite, die Karte nur ein Stück davon (Fläche und Höhe gehören dem Dashboard)
const CARD_CSS = `
:host { display: block; height: auto; background: transparent; font-size: 14px; }
.ag-card-wrap { display: grid; gap: 12px; }
.ag-sys { margin: 0; }
.ag-toast { position: fixed; }
.ag-missing { padding: 16px; color: var(--ag-text2); }
dialog.ag-dlg { margin: auto; }
`;

class AlarmageddonCardBase extends HTMLElement {
  constructor() {
    super();
    this._root = this.attachShadow({ mode: "open" });
    this._config = null;
    this._hass = null;
    this._sig = "";
    this._segCtl = null;
    this._root.innerHTML = `<style>${CSS}${CARD_CSS}</style><div class="ag-card-wrap"></div>`;
    this._wrap = this._root.querySelector(".ag-card-wrap");
    this._root.addEventListener("click", (ev) => this._onClick(ev));
    this._root.addEventListener("submit", (ev) => this._onSubmit(ev));
  }

  setConfig(config) {
    if (!config?.entity) throw new Error("entity is required");
    this._config = { ...config };
    this._sig = "";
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
    // Das Stylesheet des Panels kennt dunkel nur über das Attribut (Alarmband); Home Assistant meldet es im Thema
    this.toggleAttribute("dark", Boolean(hass.themes?.darkMode));
    const sig = this._signature(hass);
    if (first || sig !== this._sig) {
      this._sig = sig;
      this._render();
    }
  }

  get hass() {
    return this._hass;
  }

  connectedCallback() {
    this._tick = setInterval(() => this._countdowns(), 1000);
    // Kapsel der Modusleiste wie im Panel und in der Plan-Karte (seg.js, 2.18.0, Entscheid des Nutzers 2026-12-15, Review PSHELL-12): sie gleitet,
    // lässt sich mit dem Finger greifen und federt nach; nie eine zweite Fassung. Der Baustein folgt jeder Grössenänderung selbst
    this._segCtl?.stop();
    this._segCtl = installSeg(this, this._root);
    // Erst jetzt hat die Karte eine Grösse: neu zeichnen (die Kapsel braucht die Breite der Knöpfe)
    this._last = "";
    if (this._hass) this._render();
    this._segSync(true);
  }

  disconnectedCallback() {
    clearInterval(this._tick);
    this._segCtl?.stop();
    this._segCtl = null;
  }

  getCardSize() {
    return 4;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 4, rows: "auto" };
  }

  _t(key, vars) {
    return translate(this._lang || "en", key, vars);
  }

  // Nur neu zeichnen, wenn sich etwas ändert, das die Karte zeigt (Home Assistant ruft hass bei jeder Zustandsänderung irgendwo auf)
  _signature(hass) {
    const id = this._config?.entity;
    if (!id) return "";
    const rel = ready(hass, id);
    const ids = [id, ...rel.ready.map(([, e]) => e), rel.status].filter(Boolean);
    return ids.map((e) => `${e}:${hass.states[e]?.last_updated}:${hass.states[e]?.state}`).join("|") + `|${hass.entities?.[id]?.device_id}|${hass.locale?.language}|${hass.user?.is_admin}|${hass.themes?.darkMode}`;
  }

  _fmtTime(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const locale = this._locale;
    const now = new Date();
    const time = d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
    if (d.toDateString() === now.toDateString()) return time;
    if (d.toDateString() === new Date(now.getTime() - 86400000).toDateString()) return `${this._t("yesterday")} ${time}`;
    return d.toLocaleDateString(locale, { day: "numeric", month: "short" });
  }

  _fmtRemaining(iso) {
    const s = Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  _countdowns() {
    for (const el of this._root.querySelectorAll("[data-countdown]")) el.textContent = this._t("remaining", { time: this._fmtRemaining(el.dataset.countdown) });
  }

  _name(id) {
    return this._hass?.states?.[id]?.attributes?.friendly_name || id;
  }

  _title(st) {
    return this._config?.name || st?.attributes?.friendly_name || this._config?.entity;
  }

  _set(html) {
    if (this._last === html) return;
    this._last = html;
    this._wrap.innerHTML = html;
    this._segSync?.();
  }

  // ----- Code abfragen (wie im Panel: ein Fenster, die Prüfung macht Home Assistant) -----

  _askCode(title, run) {
    let dlg = this._root.querySelector("dialog.ag-dlg");
    if (!dlg) {
      dlg = this.ownerDocument.createElement("dialog");
      dlg.className = "ag-dlg";
      this._root.appendChild(dlg);
      // Ein getippter Code bleibt nie im Fenster stehen, egal wie es schliesst
      dlg.addEventListener("close", () => this._wipe(dlg));
    }
    this._run = run;
    dlg.innerHTML = `<form class="ag-dlg-body" data-form="code"><h3>${esc(this._t("codeTitle"))}</h3><div class="ag-t2">${esc(title)}</div>
      <input class="ag-code" type="password" inputmode="numeric" autocomplete="one-time-code" aria-label="${esc(this._t("codeLabel"))}" required>
      <div class="ag-dlg-err" aria-live="polite"></div>
      <div class="ag-dlg-btns"><button type="button" class="ag-btn" data-act="close-code">${ic("close", 18)}${esc(this._t("cancel"))}</button><button class="ag-btn primary" type="submit">${esc(this._t("ok"))}</button></div></form>`;
    dlg.showModal();
    dlg.querySelector("input").focus();
  }

  _wipe(dlg) {
    for (const input of dlg.querySelectorAll('input[type="password"]')) input.value = "";
    dlg.innerHTML = "";
  }

  async _onSubmit(ev) {
    const form = ev.target.closest('[data-form="code"]');
    if (!form) return;
    ev.preventDefault();
    const dlg = form.closest("dialog");
    const code = form.querySelector("input").value;
    try {
      await this._run(code);
      dlg.close();
      this._wipe(dlg); // nicht erst auf das Ereignis "close" warten
    } catch (err) {
      // Home Assistant liefert den Fehler in der Sprache des Nutzers ("Wrong code.")
      form.querySelector(".ag-dlg-err").textContent = err?.message || this._t("errInvalidCode");
    }
  }

  _toast(text) {
    const el = this.ownerDocument.createElement("div");
    el.className = "ag-toast";
    el.textContent = text;
    this._root.appendChild(el);
    setTimeout(() => el.remove(), 4000);
  }

  _openPanel() {
    this.ownerDocument.defaultView.history.pushState(null, "", "/alarmageddon");
    this.ownerDocument.defaultView.dispatchEvent(new CustomEvent("location-changed", { bubbles: true, composed: true }));
  }

  _onClick(ev) {
    const el = ev.target.closest("[data-act]");
    if (!el) return;
    const act = el.dataset.act;
    if (act === "close-code") el.closest("dialog").close();
    else this._act(act, el);
  }
}

// ----- Bedienteil -----

class AlarmageddonCard extends AlarmageddonCardBase {
  static getStubConfig(hass) {
    const id = Object.values(hass?.entities || {}).find((e) => e.platform === "alarmageddon" && e.entity_id.startsWith("alarm_control_panel."))?.entity_id
      || Object.keys(hass?.states || {}).find((e) => e.startsWith("alarm_control_panel."));
    return { entity: id || "", show_ready: true, show_alarm_band: true, open_panel: true };
  }

  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { domain: "alarm_control_panel", integration: "alarmageddon" } } },
        { name: "name", selector: { text: {} } },
        { name: "show_ready", selector: { boolean: {} } },
        { name: "show_alarm_band", selector: { boolean: {} } },
        { name: "open_panel", selector: { boolean: {} } },
      ],
      computeLabel: (schema) => translate(docLang(), `cardOpt_${schema.name}`),
    };
  }

  _look(st) {
    const state = st?.state;
    const mode = st?.attributes?.arm_mode;
    if (!st || GONE.has(state)) return { text: this._t("stateUnavailable"), color: "var(--ag-text3)", soft: "var(--ag-subtle)", icon: "shield" };
    if (state === "disarmed") return { text: this._t("stateDisarmed"), color: "var(--ag-success)", soft: "var(--ag-success-soft)", icon: "shieldOff" };
    if (ARMED[state]) {
      const key = { home: "stateArmedHome", away: "stateArmedAway", night: "stateArmedNight" }[ARMED[state]];
      return { text: this._t(key), color: "var(--ag-error)", soft: "var(--ag-error-soft)", icon: MODE_ICON[ARMED[state]] };
    }
    if (state === "arming") return { text: this._t("stateArming", { mode: this._t(MODE_KEY[mode] || "modeAway") }), color: "var(--ag-warning)", soft: "var(--ag-warning-soft)", icon: "timer" };
    if (state === "pending") return { text: this._t("statePending"), color: "var(--ag-warning)", soft: "var(--ag-warning-soft)", icon: "timer" };
    return { text: this._t("stateTriggered"), color: "var(--ag-error)", soft: "var(--ag-error-soft)", icon: "alert", solid: true };
  }

  _modes(st) {
    const features = Number(st?.attributes?.supported_features) || 0;
    return ["home", "away", "night"].filter((m) => features & FEATURE[m]);
  }

  _render() {
    const hass = this._hass;
    if (!hass || !this._config) return;
    const id = this._config.entity;
    const st = hass.states[id];
    if (!st) {
      this._set(`<div class="ag-card ag-missing">${esc(this._t("cardMissing", { entity: id }))}</div>`);
      return;
    }
    const attrs = st.attributes || {};
    const state = st.state;
    const look = this._look(st);
    const title = this._title(st);
    const sub = [];
    if ((state === "arming" || state === "pending" || state === "triggered") && attrs.deadline) {
      sub.push(`<span data-countdown="${esc(attrs.deadline)}">${esc(this._t("remaining", { time: this._fmtRemaining(attrs.deadline) }))}</span>`);
    } else if (attrs.state_since || st.last_changed) {
      // `last_changed` springt bei jedem Neustart von Home Assistant auf dessen Zeit: die Anlage meldet ihre eigene Zeit
      sub.push(esc(this._t("since", { time: this._fmtTime(attrs.state_since || st.last_changed) })));
    }
    const alarmish = state === "pending" || state === "triggered";
    if (alarmish && attrs.triggered_by) sub.push(esc(this._name(attrs.triggered_by)));
    else if (attrs.changed_by && (!alarmish || !attrs.arm_mode)) sub.push(esc(attrs.changed_by));
    const armedKey = alarmish ? { home: "stateArmedHome", away: "stateArmedAway", night: "stateArmedNight" }[attrs.arm_mode] : null;
    const armedLine = armedKey
      ? `<div class="ag-sys-sub ag-sys-armed">${ic(MODE_ICON[attrs.arm_mode], 14)}<span>${esc([`${this._t(armedKey)}${attrs.armed_at ? ` ${this._t("since", { time: this._fmtTime(attrs.armed_at) })}` : ""}`, attrs.armed_by || ""].filter(Boolean).join(" · "))}</span></div>`
      : "";
    const current = state === "disarmed" ? "off" : ARMED[state] || (state === "arming" ? attrs.arm_mode : null);
    const modes = ["off", ...this._modes(st)];
    const seg = `<div class="ag-seg" data-seg="mode" role="tablist">${modes
      .map((m) => `<button role="tab" data-act="mode" data-mode="${m}" class="${m === current ? "on" : ""}" aria-selected="${m === current}" ${GONE.has(state) ? "disabled" : ""}>${ic(MODE_ICON[m], 16)}<span>${esc(this._t(MODE_KEY[m]))}</span></button>`)
      .join("")}</div>`;
    // "Bereit für" je Modus aus den Bereit-Entitäten der Anlage; offene Sensoren aus deren Attribut
    let rows = "";
    const rel = ready(hass, id);
    if (state === "disarmed" && this._config.show_ready !== false && rel.ready.length) {
      const chips = rel.ready.filter(([m]) => modes.includes(m)).map(([m, eid]) => {
        const blocked = hass.states[eid].state !== "on";
        return [m, blocked, hass.states[eid].attributes?.blocking_sensors || [], hass.states[eid].attributes?.unreachable_sensors || []];
      });
      const open = [...new Set(chips.flatMap(([, , b]) => b))];
      // Nicht erreichbar mit "Muss beim Scharfschalten erreichbar sein" (1.87.0, Attribut unreachable_sensors der Bereit-Entität)
      const gone = [...new Set(chips.flatMap(([, , , g]) => g))];
      const line = (sid, key) => `<div class="ag-row"><span class="ag-mini warn">${ic("alert", 16)}</span><span class="ag-grow">${esc(this._t(key, { name: this._name(sid) }))}</span></div>`;
      rows = `<div class="ag-rows"><div class="ag-ready"><span class="ag-t2">${esc(this._t("readyFor"))}</span>${chips
        .map(([m, blocked]) => `<span class="ag-rchip ${blocked ? "no" : "ok"}">${ic(blocked ? "alert" : "check", 14)}${esc(this._t(MODE_KEY[m]))}</span>`).join("")}</div>
        ${open.map((sid) => line(sid, "isOpen")).join("")}${gone.map((sid) => line(sid, "isUnreachable")).join("")}</div>`;
    }
    const armedClass = ARMED[state] ? ` ag-armed ag-armed-${ARMED[state]}` : state === "triggered" ? " ag-armed ag-alarmed" : state === "disarmed" ? " ag-disarmed" : "";
    const band = state === "triggered" && this._config.show_alarm_band !== false
      ? `<div class="ag-alarm" role="alert">${ic("alert", 30)}<div><b>${esc(this._t("alarmTitle", { name: title }))}</b><div style="opacity:.9;font-size:13px;margin-top:2px">${esc(attrs.triggered_by ? this._t("alarmBy", { sensor: this._name(attrs.triggered_by), time: this._fmtTime(attrs.state_since || st.last_changed) }) : "")}</div></div>
        <div class="ag-alarm-btns"><button class="ag-btn" data-act="ack" title="${esc(this._t("ackHint"))}">${ic("check", 18)}${esc(this._t("ack"))}</button>
        <button class="ag-btn" data-act="mode" data-mode="off">${ic("shieldOff", 18)}${esc(this._t("disarm"))}</button></div></div>`
      : "";
    const more = this._config.open_panel !== false && hass.user?.is_admin
      ? `<button class="ag-cbtn" data-act="panel" aria-label="${esc(title)}">${ic("chevRight", 16)}</button>` : "";
    this._set(`${band}<div class="ag-card ag-sys${armedClass}"><div class="ag-sys-top"><div class="ag-shield" style="background:${look.solid ? look.color : look.soft};color:${look.solid ? "#fff" : look.color}">${ic(look.icon, 28)}</div>
      <div style="flex:1;min-width:0"><h2>${esc(title)}</h2><div class="ag-sys-state" style="color:${look.color}">${esc(look.text)}</div><div class="ag-sys-sub">${sub.join(" · ")}</div>${armedLine}</div>${more}</div>
      ${seg}${rows}</div>`);
  }

  async _act(act, el) {
    const hass = this._hass;
    const id = this._config.entity;
    const st = hass.states[id];
    if (act === "panel") return this._openPanel();
    if (!st) return;
    const attrs = st.attributes || {};
    if (act === "ack") {
      const call = (code) => hass.callService("alarmageddon", "acknowledge", { entity_id: id, ...(code ? { code } : {}) });
      if (attrs.code_ack_required) this._askCode(this._t("codeAck", { name: this._title(st) }), call);
      else await call().catch((err) => this._toast(err?.message || String(err)));
      return;
    }
    if (act !== "mode") return;
    const mode = el.dataset.mode;
    // Wie im Panel (Review 2026-12-14, PSHELL-2): der Modus, in dem die Anlage schon ruht, ist kein Befehl (kein Code-Fenster für "Aus" bei
    // deaktivierter Anlage); Deaktivieren in Verzögerung oder Alarm geht immer hinaus
    if ((st.state === "disarmed" && mode === "off") || st.state === `armed_${mode}`) return;
    const service = mode === "off" ? "alarm_disarm" : ARM_SERVICE[mode];
    const call = (code) => hass.callService("alarm_control_panel", service, { entity_id: id, ...(code ? { code } : {}) });
    // Wechsel des Modus einer scharfen (oder scharf werdenden) Anlage verlangt den Code (1.87.0, wie controller.async_arm), abschaltbar seit
    // 1.88.0 (Attribut code_mode_required; fehlt es, gilt wie in 1.87.0 "an")
    const armed = st.state === "arming" || String(st.state).startsWith("armed_");
    const needsCode = Boolean(attrs.code_format) && (mode === "off" || attrs.code_arm_required || (armed && attrs.code_mode_required !== false));
    if (needsCode) {
      this._askCode(mode === "off" ? this._t("codeDisarm", { name: this._title(st) }) : this._t("codeArm", { mode: this._t(MODE_KEY[mode]), name: this._title(st) }), call);
      return;
    }
    // Die Kapsel wechselt sofort; scheitert der Aufruf, steht sie danach wieder nach dem echten Zustand
    for (const b of this._root.querySelectorAll(".ag-seg > button")) b.classList.toggle("on", b === el);
    this._segSync?.();
    try {
      await call();
    } catch (err) {
      this._toast(err?.message || String(err));
      this._last = "";
      this._render();
    }
  }
}

// ----- Status -----

class AlarmageddonStatusCard extends AlarmageddonCardBase {
  static getStubConfig(hass) {
    return AlarmageddonCard.getStubConfig(hass);
  }

  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { domain: "alarm_control_panel", integration: "alarmageddon" } } },
      ],
      computeLabel: (schema) => translate(docLang(), `cardOpt_${schema.name}`),
    };
  }

  getCardSize() {
    return 2;
  }

  _render() {
    const hass = this._hass;
    if (!hass || !this._config) return;
    const id = this._config.entity;
    if (!hass.states[id]) {
      this._set(`<div class="ag-card ag-missing">${esc(this._t("cardMissing", { entity: id }))}</div>`);
      return;
    }
    const sid = ready(hass, id).status;
    const st = sid ? hass.states[sid] : null;
    if (!st) {
      this._set(`<div class="ag-card ag-missing">${esc(this._t("cardNoStatus"))}</div>`);
      return;
    }
    const a = st.attributes || {};
    const names = (list) => list.map((x) => this._name(typeof x === "string" ? x : x.entity_id)).join(", ");
    const items = [
      ...(a.alarm ? [`<div class="ag-row"><span class="ag-mini err">${ic("alert", 16)}</span><span class="ag-grow">${esc(this._t("warnAlarm", { name: this._title(hass.states[id]) }))}</span></div>`] : []),
      ...((a.offline || []).length ? [`<div class="ag-row"><span class="ag-mini err">${ic("offline", 16)}</span><span class="ag-grow">${esc(this._t("warnOffline", { count: a.offline.length }))}<small class="ag-t2" style="display:block">${txt(names(a.offline))}</small></span></div>`] : []),
      ...((a.low_battery || []).length ? [`<div class="ag-row"><span class="ag-mini warn">${ic("battery", 16)}</span><span class="ag-grow">${esc(this._t("warnBattery", { count: a.low_battery.length }))}<small class="ag-t2" style="display:block">${txt(names(a.low_battery))}</small></span></div>`] : []),
    ];
    // Selbsttest (1.65.0): Befunde zählen mit (Entscheid des Nutzers); die Zeile steht immer da, mit der Zeit der letzten Prüfung
    const n = Number(a.selftest) || 0;
    const when = a.selftest_last ? this._ago(a.selftest_last) : "";
    const label = !a.selftest_last && !n ? this._t("stRowNone") : n === 0 ? this._t("stRowOk") : n === 1 ? this._t("stRowProblem1") : this._t("stRowProblems", { count: n });
    const single = `<div class="ag-row ag-st-row"><span class="ag-mini ${n ? "warn" : "ok"}">${ic("stethoscope", 16)}</span><span class="ag-grow">${esc(label)}${when ? `<small class="ag-t2" style="display:block">${txt(this._t("stRowAgo", { ago: when }))}</small>` : ""}</span></div>`;
    const stRow = a.selftest === undefined ? "" : Number(a.healthcheck) > 0 ? this._splitRow(a, n, label, when) : single;
    if (n) items.push(stRow);
    if (!items.length) {
      this._set(`<div class="ag-card ag-sys ag-status ok"><div class="ag-sys-top"><div class="ag-shield" style="background:var(--ag-success-soft);color:var(--ag-success)">${ic("check", 28)}</div>
        <div><div class="ag-label">${esc(this._t("statusTitle"))}</div><h2>${esc(this._t("statusOk"))}</h2><div class="ag-sys-sub">${esc(this._t("statusOkText"))}</div></div></div>${stRow ? `<div class="ag-rows">${stRow}</div>` : ""}</div>`);
      return;
    }
    this._set(`<div class="ag-card ag-sys ag-status warn"><div class="ag-sys-top"><div class="ag-shield" style="background:var(--ag-warning-soft);color:var(--ag-warning-text)">${ic("alert", 28)}</div>
      <div><div class="ag-label">${esc(this._t("statusTitle"))}</div><h2>${esc(this._t("warnTitle", { count: items.length }))}</h2></div></div><div class="ag-rows">${items.join("")}${n ? "" : stRow}</div></div>`);
  }

  // Sind HealthCheck-Dienste eingerichtet (1.72.0, Wunsch des Nutzers 2026-11-20, 14:01: "bei der Dashboard-Karte den HealthCheck nachziehen"), ist die
  // Zeile geteilt wie in der Statuskachel des Panels (selftest.js und healthcheck.js tileHalf): links der Selbsttest, rechts die Dienste. Die Karte
  // öffnet keine Fenster des Panels, darum ohne Pfeil; die Zeit der letzten Prüfung steht im Tooltip. Die Zahlen kommen aus der Statusentität.
  _splitRow(a, n, label, when) {
    const stState = !a.selftest_last && !n ? this._t("stHalfNone") : n === 0 ? this._t("stHalfOk") : n === 1 ? this._t("stHalfProblem1") : this._t("stHalfProblems", { count: n });
    const stTone = n ? "warn" : a.selftest_last ? "ok" : "";
    const stTip = [label, when ? this._t("stRowAgo", { ago: when }) : ""].filter(Boolean).join(" · ");
    const count = Number(a.healthcheck) || 0;
    const fail = Number(a.healthcheck_fail) || 0;
    const report = Number(a.healthcheck_report) || 0;
    const none = !fail && !report && !(Number(a.healthcheck_ok) || 0);
    const hcTone = fail ? "err" : report ? "warn" : none ? "" : "ok";
    const hcText = fail ? this._t(fail === 1 ? "hcHalfFail1" : "hcHalfFail", { count: fail }) : report ? this._t("hcHalfReport") : none ? this._t("hcHalfNone")
      : this._t(count === 1 ? "hcHalfOk1" : "hcHalfOk");
    const half = (cls, tone, icon, title, text, tip) => `<div class="ag-row ag-half ${cls}" title="${esc(tip)}"><span class="ag-mini ${tone}">${ic(icon, 16)}</span>
      <span class="ag-grow"><span class="ag-half-t">${esc(title)}</span><small class="ag-t2 ag-block">${txt(text)}</small></span></div>`;
    return `<div class="ag-row ag-split">${half("ag-st-row", stTone, "stethoscope", this._t("stHalfTitle"), stState, stTip)}${half("ag-hc-half", hcTone, "heartPulse", this._t("hcTitle"), hcText, `${this._t("hcListTitle")}: ${hcText}`)}</div>`;
  }

  // Wie das Panel (_fmtAgo): auf die Minute gerundet, damit sich der Text nicht bei jeder Änderung von hass ändert
  _ago(iso) {
    const ms = Date.now() - new Date(iso).getTime();
    if (!Number.isFinite(ms)) return "";
    const rtf = relFormat(this._locale);
    const min = Math.round(ms / 60000);
    if (min < 60) return rtf.format(-Math.max(min, 0), "minute");
    const hours = Math.round(min / 60);
    return hours < 48 ? rtf.format(-hours, "hour") : rtf.format(-Math.round(hours / 24), "day");
  }

  _act() {}
}

// Sprache für Texte, die Home Assistant ohne hass anfragt (Auswahl der Karten, Editor)
function docLang() {
  const ha = document.querySelector("home-assistant");
  return pickLang(ha?.hass || { language: document.documentElement.lang });
}

if (!customElements.get("alarmageddon-card")) {
  customElements.define("alarmageddon-card", AlarmageddonCard);
  customElements.define("alarmageddon-status-card", AlarmageddonStatusCard);
}
window.customCards = window.customCards || [];
for (const [type, name, description] of [
  ["alarmageddon-card", "cardPickControl", "cardPickControlText"],
  ["alarmageddon-status-card", "cardPickStatus", "cardPickStatusText"],
]) {
  if (!window.customCards.some((c) => c.type === type)) {
    const card = { type, preview: true, documentationURL: "https://github.com/Diegofuego871/ha-alarmageddon" };
    const label = () => Object.assign(card, { name: translate(docLang(), name), description: translate(docLang(), description) });
    label();
    ensureLang(docLang(), label); // die Texte einer weiteren Sprache kommen kurz danach
    window.customCards.push(card);
  }
}

// Karte "Plan" (1.151.0): eigenes Modul; es holt den Zeichner des Plans erst, wenn ein Dashboard die Karte zeigt. Ein Fehler darin lässt
// "Bedienteil" und "Status" unberührt.
try {
  await import(`./plancard.js${V}`);
} catch (err) {
  console.warn("Alarmageddon: the plan card could not be loaded", err);
}
