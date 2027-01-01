// Konfiguration › Aktionen: Fenster "Aktionen testen" (2.44.0, Wunsch des Nutzers 2026-12-29, Mockup `aktionen-testen-v1`). Vollbild am Computer und am Handy.
// Alle Phasen des Ablaufs mit ihrer festen Meldung und ihren Schritten, vorab ganz angewählt; eine Phase, eine Gruppe oder ein einzelner Schritt lässt sich für
// diesen Test abwählen. Gespeichert und gemerkt wird davon nie etwas, ein echter Alarm läuft immer ganz. Ein deaktivierter Schritt steht blass da und läuft nie.
// Den Test führt der Server (testrun.py); das Fenster fragt nur den Stand je Schritt ab und zeigt ihn. Es schliessen beendet einen laufenden Test.

const V = new URL(import.meta.url).search;
const { ic, esc, txt, iconTitle, MODE_KEY } = await import(`./common.js${V}`);

export const POLL_MS = 700;
// Symbol und Farbe je Phase, wie im Mockup; der Server ordnet sie gleich (testrun.PHASES)
const LOOK = { arming: ["timer", "#f59e0b"], armed: ["shield", "#ff8a80"], report: ["bellOff", "#607d8b"], entry: ["timer", "#ef6c00"], alarm: ["alert", "#e5484d"], end: ["check", "#66bb6a"], disarmed: ["shieldOff", "#2e9d4a"] };
const NOTICE = { armed: "armed", report: "sensor_report", entry: "pending", end: "end", disarmed: "disarmed" };
const RIGHT = ["alarm", "end", "disarmed"]; // rechte Spalte am Computer
const REASONS = ["unavailable", "error", "timeout", "recipient", "no_recipient", "healthcheck", "camera", "no_camera", "no_service", "wait", "acknowledge", "time", "off"];
const OVER = ["ok", "bad", "skip"];

export class TestRunUi {
  constructor(actions) {
    this.a = actions;
    this.s = null; // offenes Fenster: { phases, sel, open, mode, view: "pick" | "run" | "done", res, state, after }
  }

  get host() {
    return this.a.host;
  }

  _t(key, params) {
    return this.a._t(key, params);
  }

  _n(key, n) {
    return this._t(n === 1 ? `${key}One` : key, { n });
  }

  dlg() {
    const dlg = this.host._root.getElementById("ag-testrun");
    if (dlg && !dlg._agRunClose) {
      dlg._agRunClose = true;
      dlg.addEventListener("close", () => !dlg.open && this._closed());
    }
    return dlg;
  }

  // Die Phasen des gewählten Reiters mit allem, was es dort zu testen gibt; leere fallen weg. Eine ausgeschaltete feste Meldung geht nie hinaus und fehlt
  _phases() {
    const a = this.a;
    return a.xfPhases(a.trigger).map(([key, zone, label]) => {
      const rows = [];
      const notice = NOTICE[key] && a.noticeState(NOTICE[key]);
      if (notice?.on) rows.push({ ref: `${key}:n`, notice: true, name: this._t(`ntc_${NOTICE[key]}`), sub: notice.text });
      JSON.parse(JSON.stringify(a.steps(zone))).forEach((step, i) => {
        const ref = `${key}:${i}`;
        if (step.type !== "group") rows.push({ ref, step, off: Boolean(step.off) });
        else if (step.steps?.length) rows.push({ ref, step, off: Boolean(step.off), inner: step.steps.map((x, j) => ({ ref: `${ref}:${j}`, step: x, off: Boolean(step.off || x.off) })) });
      });
      return { key, label, rows, leaves: rows.flatMap((r) => r.inner || [r]).filter((r) => !r.off) };
    }).filter((p) => p.rows.length);
  }

  // Gibt es überhaupt etwas zu testen? (Knopf unten und im Einrichtungsassistenten)
  any() {
    return this._phases().some((p) => p.leaves.length);
  }

  // `after`: läuft nach dem Schliessen und bei jedem Wechsel des Laufs (der Assistent zeichnet seinen Knopf selbst neu)
  open(after = null) {
    const phases = this._phases();
    if (!phases.some((p) => p.leaves.length)) return;
    this.a.edit = null;
    const wide = !this.host.hasAttribute("narrow");
    this.s = { phases, entry: this.a.system.entry_id, trigger: this.a.trigger, sel: new Set(phases.flatMap((p) => p.leaves.map((r) => r.ref))), open: new Set(wide ? phases.map((p) => p.key) : []), mode: "step", view: "pick", res: {}, state: "", after };
    this.render();
    const dlg = this.dlg();
    if (!dlg.open) dlg.showModal();
  }

  _closed() {
    const s = this.s;
    this.s = null;
    clearTimeout(this._timer);
    // Schliessen beendet den Test: die Geräte kehren zurück. Ein Test, der anderswo läuft, bleibt unberührt
    if (s?.view === "run") {
      this._call("stop_workflow", {}, s.entry).catch(() => {});
      this._flag(false, s);
    }
    s?.after?.();
  }

  _call(command, data = {}, entry = this.s.entry) {
    return this.host._hass.callWS({ type: `alarmageddon/${command}`, entry_id: entry, ...data });
  }

  // Der Knopf unten und der im Assistenten folgen sofort, nicht erst mit der nächsten Abfrage der Daten
  _flag(on, s = this.s) {
    const sys = this.a.system;
    if (sys?.entry_id !== s.entry || (!on && !sys.workflow_test)) return;
    sys.workflow_running = on ? s.trigger : null;
    sys.workflow_test = on;
    this.a.testSource = on ? { kind: "all" } : null;
    if (this.host._tab === "config" && this.host._sub === "actions" && !this.host.wizard?.active) this.a.render();
  }

  // ----- Auswahl -----

  _tri(refs) {
    const n = refs.filter((ref) => this.s.sel.has(ref)).length;
    return n === 0 ? "" : n === refs.length ? "on" : "mixed";
  }

  _flip(refs) {
    const on = this._tri(refs) === "on";
    for (const ref of refs) on ? this.s.sel.delete(ref) : this.s.sel.add(ref);
  }

  _refs(row) {
    return (row.inner || [row]).filter((r) => !r.off).map((r) => r.ref);
  }

  _all() {
    return this.s.phases.flatMap((p) => p.leaves.map((r) => r.ref));
  }

  _chosen() {
    return this._all().filter((ref) => this.s.sel.has(ref));
  }

  // Was der Server bekommt: je Phase die gewählten Schritte (eine Gruppe mit ihren gewählten) und je Schritt seine Kennung. `only`: genau diese ("Nochmal")
  _payload(only = this.s.sel) {
    const out = [];
    for (const p of this.s.phases) {
      const phase = { phase: p.key, steps: [], refs: [] };
      for (const row of p.rows) {
        const refs = this._refs(row).filter((ref) => only.has(ref));
        if (!refs.length) continue;
        if (row.notice) phase.notice = row.ref;
        else {
          phase.steps.push(row.inner ? { ...row.step, steps: row.inner.filter((r) => refs.includes(r.ref)).map((r) => r.step) } : row.step);
          phase.refs.push(...refs);
        }
      }
      if (phase.notice || phase.refs.length) out.push(phase);
    }
    return out;
  }

  // ----- Lauf -----

  async _start(only = null) {
    const s = this.s;
    if (s.busy) return;
    s.busy = true;
    try {
      const run = await this._call("test_run", { trigger: s.trigger, mode: only ? "step" : s.mode, phases: this._payload(only || undefined), ...(only ? { again: true } : {}) });
      if (this.s !== s) {
        this._call("stop_workflow", {}, s.entry).catch(() => {}); // währenddessen geschlossen
        return;
      }
      Object.assign(s, { view: "run", id: run.id, again: Boolean(only), auto: null });
      if (!only && this.host.hasAttribute("narrow")) s.open.clear();
      this._flag(true);
      this._take(run);
    } catch (err) {
      const code = err?.code;
      this.host._toast(code === "busy" ? this._t("trBusy") : this._t("errGeneric", { message: err?.message || String(code || err) }));
      if (this.s === s) this.render();
    } finally {
      s.busy = false;
    }
  }

  // Einen Stand übernehmen; läuft der Test noch, in POLL_MS wieder fragen
  _take(run) {
    const s = this.s;
    if (!s || s.view !== "run") return;
    // Kein Stand oder ein fremder: die Anlage wurde neu geladen, oder ein anderes Fenster hat einen neuen Test begonnen
    if (!run || run.id !== s.id) run = { state: "aborted", items: Object.fromEntries(Object.entries(s.res).map(([ref, r]) => [ref, OVER.includes(r.state) ? r : { state: "skip" }])) };
    s.res = run.items || {};
    s.state = run.state;
    if (run.state !== "run") return this._finish();
    const now = s.phases.find((p) => p.leaves.some((r) => s.res[r.ref]?.state === "run"));
    if (now && s.auto !== now.key) {
      if (s.auto && this.host.hasAttribute("narrow") && !s.again) s.open.delete(s.auto);
      s.open.add(now.key);
      s.auto = now.key;
    }
    this.render();
    this._follow();
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this._poll(s), POLL_MS);
  }

  async _poll(s) {
    let run;
    try {
      run = await this._call("test_run_status", {}, s.entry);
    } catch {
      if (this.s === s) this._timer = setTimeout(() => this._poll(s), POLL_MS * 3); // Verbindung kurz weg: der Test läuft auf dem Server weiter
      return;
    }
    if (this.s === s) this._take(run);
  }

  _finish() {
    const s = this.s;
    clearTimeout(this._timer);
    s.view = "done";
    this._flag(false);
    if (!s.again) {
      const bad = s.phases.filter((p) => p.leaves.some((r) => s.res[r.ref]?.state === "bad")).map((p) => p.key);
      if (this.host.hasAttribute("narrow") || bad.length) s.open = new Set(bad);
    }
    this.render();
    if (!s.again) this.dlg().querySelector(".ag-dlg-body")?.scrollTo?.({ top: 0 });
    s.after?.();
  }

  // Der laufende Schritt bleibt im Bild, ohne bei jeder Abfrage zu springen
  _follow() {
    const s = this.s;
    const body = this.dlg().querySelector(".ag-dlg-body");
    const row = this.dlg().querySelector(".ag-tr-row.run");
    if (!body || !row || row.dataset.ref === s.seen) return;
    s.seen = row.dataset.ref;
    const box = body.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    if (r.top < box.top + 60 || r.bottom > box.bottom - 80) body.scrollTop += r.top - box.top - box.height / 3;
  }

  async _send(command) {
    const s = this.s;
    if (s.busy) return;
    s.busy = true;
    try {
      await this._call(command);
      const run = await this._call("test_run_status");
      if (this.s === s) this._take(run);
    } catch (err) {
      this.host._toast(this._t("errGeneric", { message: err?.message || String(err?.code || err) }));
    } finally {
      s.busy = false;
    }
  }

  // ----- Zeichnen -----

  _boxHtml(state) {
    return `<span class="ag-box ${state}">${state ? ic(state === "on" ? "check" : "minus", 18) : ""}</span>`;
  }

  _statusHtml(state) {
    if (state === "run") return `<span class="ag-tr-st"><i class="ag-tr-spin"></i></span>`;
    const icon = { ok: "check", bad: "alert", skip: "minus" }[state];
    return `<span class="ag-tr-st ${state || ""}">${icon ? ic(icon, 22) : ""}</span>`;
  }

  // Ein Zustand auch als Wort, für Vorleseprogramme
  _word(state) {
    const key = { run: "trRun", ok: "trOk", bad: "trBad", skip: "trSkip" }[state];
    return key ? `<span class="ag-sr">${esc(this._t(key))}</span>` : "";
  }

  _reason(r) {
    if (!r || !["bad", "skip"].includes(r.state)) return "";
    const known = REASONS.includes(r.reason);
    const text = known ? this._t(`trR_${r.reason}`) : this._t(r.state === "bad" ? "trR_error" : "trSkip");
    const who = r.entity ? `${r.entity.startsWith("notify.") ? r.entity.slice(7) : r.entity.startsWith("camera.") ? this.host.cameras.label(r.entity) : this.host._name(r.entity)}: ` : "";
    return `<small class="${r.state === "bad" ? "ag-tr-bad" : ""}">${txt(who + text)}</small>`;
  }

  _rowHtml(row, sub = false) {
    const s = this.s;
    const a = this.a;
    const pick = s.view === "pick";
    const refs = this._refs(row);
    const state = this._tri(refs);
    const kind = row.notice ? "notify" : a.xfKind(row.step);
    const name = row.notice ? row.name : a.xfName(row.step);
    const text = row.notice ? row.sub : row.inner ? a.xfGroupSummary(row.step) : a.stepSummary(row.step);
    const res = row.inner ? null : s.res[row.ref];
    const cls = `ag-tr-row ${sub ? "sub" : ""} ${row.off ? "off" : state ? "" : "un"} ${!pick && res?.state === "run" ? "run" : ""}`;
    const main = `<span class="ag-wf-icon k-${kind}">${ic(row.notice ? "bell" : a.xfIcon(row.step), 20)}</span><span class="ag-tr-tx"><b>${esc(name)}</b><small>${txt(text)}</small>${row.off ? a._offPill() : ""}${pick ? "" : this._reason(res)}</span>`;
    if (row.off) return `<div class="${cls}">${pick ? this._boxHtml("") : this._statusHtml("")}${main}</div>`;
    if (pick) return `<button type="button" class="${cls}" data-wf="tp-toggle" data-refs="${refs.join(" ")}" data-fk="r-${row.ref}" role="checkbox" aria-checked="${state === "mixed" ? "mixed" : state === "on"}">${this._boxHtml(state)}${main}</button>`;
    const again = s.view === "done" && !row.inner && state && s.state !== "aborted" && !["wait", "acknowledge"].includes(row.step?.type) ? `<button type="button" class="ag-iconbtn" data-wf="tp-again" data-ref="${row.ref}" data-fk="a-${row.ref}" aria-label="${esc(this._t("trAgain", { name }))}" title="${esc(this._t("trAgainShort"))}">${ic("play", 18)}</button>` : "";
    return `<div class="${cls}" data-ref="${row.ref}">${this._statusHtml(state ? res?.state : "")}${main}${state ? this._word(res?.state) : `<span class="ag-tr-chip">${esc(this._t("trNotPicked"))}</span>`}${again}</div>`;
  }

  _phaseHtml(p) {
    const s = this.s;
    const refs = p.leaves.map((r) => r.ref);
    const mine = refs.filter((ref) => s.sel.has(ref));
    const [icon, colour] = LOOK[p.key];
    const open = s.open.has(p.key);
    const name = this._t(p.label);
    let lead;
    let info;
    let bad = 0;
    let run = false;
    if (s.view === "pick") {
      const state = this._tri(refs);
      lead = refs.length ? `<button type="button" class="ag-tr-ck" data-wf="tp-toggle" data-refs="${refs.join(" ")}" data-fk="p-${p.key}" role="checkbox" aria-checked="${state === "mixed" ? "mixed" : state === "on"}" aria-label="${esc(name)}">${this._boxHtml(state)}</button>` : `<span class="ag-tr-ck off">${this._boxHtml("")}</span>`;
      info = mine.length === refs.length ? this._n("trSteps", refs.length) : this._t("trStepsOf", { n: mine.length, total: refs.length });
    } else {
      const states = mine.map((ref) => s.res[ref]?.state);
      const done = states.filter((x) => OVER.includes(x)).length;
      bad = states.filter((x) => x === "bad").length;
      run = states.includes("run");
      const all = mine.length && done === mine.length;
      lead = `<span class="ag-tr-ck">${this._statusHtml(run ? "run" : all ? (bad ? "bad" : states.includes("ok") ? "ok" : "skip") : "")}</span>`;
      info = mine.length ? this._t("trDoneOf", { n: done, total: mine.length }) + (bad ? ` · ${this._n("trErrors", bad)}` : "") : this._t("trNotPicked");
    }
    const rows = open ? p.rows.map((r) => this._rowHtml(r) + (r.inner || []).map((x) => this._rowHtml(x, true)).join("")).join("") : "";
    return `<section class="ag-tr-ph ${open ? "open" : ""} ${run ? "now" : ""}" data-phase="${p.key}" style="--c:${colour}"><div class="ag-tr-phh">${lead}<button type="button" class="ag-tr-ex" data-wf="tp-open" data-phase="${p.key}" data-fk="x-${p.key}" aria-expanded="${open}"><span class="ag-tr-ic">${ic(icon, 20)}</span><span class="ag-tr-tx"><b>${esc(name)}</b><small class="${bad ? "ag-tr-bad" : ""}">${esc(info)}</small></span><span class="ag-tr-chev">${ic("chevRight", 16)}</span></button></div>${rows}</section>`;
  }

  // Die Überschrift des Ergebnisses sagt nie mehr, als geschehen ist: übersprungen, vom Nutzer beendet und abgebrochen sind kein "ohne Fehler ausgeführt"
  _sumHtml() {
    const s = this.s;
    const states = this._chosen().map((ref) => s.res[ref]?.state);
    const [ok, bad, skip] = OVER.map((x) => states.filter((y) => y === x).length);
    const title = s.state === "aborted" ? this._t("trAborted") : bad ? this._n("trErrTitle", bad) : s.state === "stopped" ? this._t("trStopped") : !ok ? this._t("trNothing") : skip ? this._t("trNoErr") : this._t("trAllOk");
    const tone = bad ? "bad" : s.state === "done" && ok ? "ok" : "warn";
    const count = [this._t("trCountOk", { n: ok }), bad ? this._n("trErrors", bad) : "", skip ? this._t("trCountSkip", { n: skip }) : ""].filter(Boolean).join(" · ");
    const more = s.state === "aborted" ? this._t("trAbortedText") : `${this._t("trBack")} ${this._t("trAccepted")}`;
    return `<div class="ag-tr-sum ${tone}" role="status"><span class="ag-tr-ic">${ic(tone === "ok" ? "check" : tone === "bad" ? "alert" : "info", 22)}</span><div><b>${esc(title)}</b><span>${esc(count)}</span><span>${txt(more)}</span></div></div>`;
  }

  render() {
    const s = this.s;
    if (!s) return;
    const dlg = this.dlg();
    const focus = this.host._root.activeElement?.dataset?.fk;
    const all = this._all();
    const chosen = this._chosen();
    const pick = s.view === "pick";
    const state = this._tri(all);
    const allOpen = s.phases.every((p) => s.open.has(p.key));
    const mode = (key, icon) => `<button type="button" role="tab" data-wf="tp-mode" data-value="${key}" data-fk="m-${key}" class="${s.mode === key ? "on" : ""}" aria-selected="${s.mode === key}">${ic(icon, 20)}<span>${esc(this._t(key === "step" ? "trModeStep" : "trModeReal"))}</span></button>`;
    const title = this._t(pick ? "testPickTitle" : s.view === "run" ? "trRunning" : "trResult");
    const scope = this.a.draft?.perMode ? `${this._t(s.trigger === "always" ? "wfAlways" : MODE_KEY[s.trigger])} · ` : "";
    const head = `<div class="ag-tr-head">${iconTitle(pick || s.view === "run" ? "play" : "check", "on", title)}<div class="ag-t2">${esc(scope + this._t("trNoAlarm"))}</div></div>`;
    const top = pick
      ? `<div class="ag-tr-opt"><div class="ag-seg ag-wseg" role="tablist" data-seg="testmode">${mode("step", "checkAll")}${mode("real", "alert")}</div><div class="ag-t2">${esc(this._t(s.mode === "step" ? "trHintStep" : "trHintReal"))} ${esc(this._t("trHintAll"))}</div></div>`
      : s.view === "done" ? this._sumHtml() : "";
    const bar = `<div class="ag-tr-all">${pick ? `<button type="button" class="ag-tr-allck" data-wf="tp-toggle" data-refs="${all.join(" ")}" data-fk="all" role="checkbox" aria-checked="${state === "mixed" ? "mixed" : state === "on"}">${this._boxHtml(state)}<b>${esc(this._t("trAllPhases"))}</b></button>` : "<span></span>"}<button type="button" class="ag-link" data-wf="tp-expand" data-fk="expand">${esc(this._t(allOpen ? "trFold" : "trUnfold"))}</button></div>`;
    const cols = [s.phases.filter((p) => !RIGHT.includes(p.key)), s.phases.filter((p) => RIGHT.includes(p.key))].filter((c) => c.length);
    const list = `<div class="ag-tr-cols n${cols.length}">${cols.map((c) => `<div class="ag-tr-col">${c.map((p) => this._phaseHtml(p)).join("")}</div>`).join("")}</div>`;
    const btn = (act, icon, text, cls = "", attrs = "") => `<button type="button" class="ag-btn ${cls}" data-wf="${act}" data-fk="${act}" ${attrs}>${ic(icon, 18)}${esc(text)}</button>`;
    let foot;
    if (pick) foot = `<span class="ag-tr-count ag-t2" aria-live="polite">${esc(this._t("trPicked", { n: chosen.length, total: all.length }))}</span>${btn("tp-close", "close", this._t("cancel"))}${btn("tp-go", "play", this._t("trStart"), "primary", chosen.length ? "" : "disabled")}`;
    else if (s.view === "run") {
      const done = chosen.filter((ref) => OVER.includes(s.res[ref]?.state)).length;
      const running = chosen.filter((ref) => s.res[ref]?.state === "run").length;
      foot = `<span class="ag-tr-prog" aria-hidden="true"><i style="width:${Math.round((done / Math.max(1, chosen.length)) * 100)}%"></i></span><span class="ag-tr-count ag-t2">${esc(this._t("trStepOf", { n: Math.min(chosen.length, done + (running ? 1 : 0)), total: chosen.length }))}</span>${btn("tp-skip", "chevRight", this._t(s.mode === "step" || s.again ? "trSkipBtn" : "trNextPhase"))}${btn("tp-stop", "stop", this._t("wfTestStop"), "ag-tr-stop")}`;
    } else foot = `${btn("tp-back", "undo", this._t("trNew"))}${btn("tp-close", "check", this._t("trDone"), "primary")}`;
    this.host._setHtml(dlg, `<div class="ag-dlg-body ag-tr">${head}${top}${bar}${list}<div class="ag-dlg-btns ag-tr-foot">${foot}</div></div>`);
    if (focus) dlg.querySelector(`[data-fk="${focus}"]`)?.focus({ preventScroll: true });
  }

  // ----- Bedienen -----

  onClick(el) {
    const s = this.s;
    const act = el?.dataset?.wf || "";
    if (!s || !act.startsWith("tp-")) return false;
    if (act === "tp-close") this.dlg().close();
    else if (act === "tp-go") this._start();
    else if (act === "tp-again") this._start(new Set([el.dataset.ref]));
    else if (act === "tp-skip") this._send("test_run_skip");
    else if (act === "tp-stop") this._send("stop_workflow");
    else {
      if (act === "tp-toggle") this._flip(el.dataset.refs.split(" ").filter(Boolean));
      else if (act === "tp-mode") s.mode = el.dataset.value;
      else if (act === "tp-open") s.open.has(el.dataset.phase) ? s.open.delete(el.dataset.phase) : s.open.add(el.dataset.phase);
      else if (act === "tp-expand") {
        if (s.phases.every((p) => s.open.has(p.key))) s.open.clear();
        else for (const p of s.phases) s.open.add(p.key);
      } else if (act === "tp-back") Object.assign(s, { view: "pick", res: {}, state: "", again: false, seen: "" });
      this.render();
    }
    return true;
  }
}
