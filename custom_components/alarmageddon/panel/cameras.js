// Kameras (2.48.0, Issue 6, Entscheide des Nutzers 2027-01-01, Mockup `kameras-v1`): Kapitel unter Konfiguration › Anlage mit seinen Fenstern, der vierte
// Reiter der Übersicht und das Live-Bild. Die Bilder eines Alarms im Protokoll zeigt camfilm.js.
//
// Woher die Bilder kommen: `/api/alarmageddon/camera_live/<Kamera>` mit der Anmeldung (fetchWithAuth, Adresse `blob:`), nur für Kameras einer Anlage. Ein
// Live-Bild fragt mit `after` immer nach dem nächsten (der Server antwortet, sobald es eines gibt); Kacheln und Vorschauen fragen in Abständen mit `once`,
// damit eine Kamera mit Batterie nicht wach bleibt. Geholt wird nur, was gerade zu sehen ist.
//
// Zeichnen: Das HTML der Ansichten nennt nur, welche Kamera wohin gehört (`data-cam-box`). Bild, Alter, "Kein Bild" und Farben setzt `paint()` danach an den
// Elementen: so schreibt ein neues Bild nie die Ansicht neu, und ein Bild verschwindet nie kurz.

const V = new URL(import.meta.url).search;
const { ic, esc, txt, iconTitle, chapter, rowIcon, searchField, matchQuery, stickHead, relFormat, sensorArt, errText, GONE } = await import(`./common.js${V}`);
const { loaderHtml, loaderStart } = await import(`./loader.js${V}`);

const TICK_MS = 500;
const TILE_MS = 3000; // Kachel einer Kamera, deren Rad sich ohnehin dreht (PastVision)
const STILL_MS = 10000; // andere Kamera am Strom
const SLEEPY_MS = 60000; // Kamera ohne Überwachung und ohne PastVision (Batterie): sie soll schlafen
const SRC_KEEP_MS = 4000; // so lange bleibt das vorige Bild abrufbar, bis das neue gezeichnet ist
const AVERAGE = 90 * 1024; // mittleres Bild, solange noch keines gespeichert ist (gemessen: 1080p)
const MAX_CAMERAS = 20;
const LIVE_URL = "/api/alarmageddon/camera_live/";

// Auswahl je Einstellung, dieselben Werte wie CAMERA_CHOICES auf dem Server (const.py); alles andere lehnt er ab
export const CAM_CHOICES = {
  push_count: [1, 3], push_gap: [3, 5], every: [0.5, 1, 2, 5, 10], past_seconds: [10, 30, 60], seconds: [30, 60, 120, 300, 600], keep_days: [7, 14, 30, 90, 365],
  check_minutes: [15, 30, 60, 180, 360, 720, 1440], fails: [1, 2, 3, 5, 10],
};
// Was zusammen eine Zeile der Seite ist, zählt als eine Änderung
export const CAM_GROUPS = [["push", "push_count", "push_gap"], ["save", "every", "seconds", "keep_days"], ["past", "past_seconds", "past_always"], ["from_entry"], ["check", "check_minutes", "fails"]];
export const CAM_TINT = "ag-tint ag-tint-cams on";

export class CamerasUi {
  constructor(host) {
    this.host = host;
    this.shots = new Map(); // Kamera → {src, at, error, fails, busy, due}
    this.q = ""; // Suche im Fenster "Kameras hinzufügen"
    this.add = null; // {entry, sel: Set, q, busy}
    this.edit = null; // {entry, id, all, sensors: Set, check, past, snap, q, busy}
    this.live = null; // Kamera im grossen Fenster
    this._timer = 0;
  }

  _t(key, vars) {
    return this.host._t(key, vars);
  }

  _dlg(id) {
    return this.host._root.getElementById(id);
  }

  // ----- Kameras der Anlagen -----

  list(entry) {
    return this.host._system(entry)?.cameras || [];
  }

  // Alle Kameras, je Kamera einmal: gehört sie zu mehreren Anlagen, zählen die Sensoren aller
  all() {
    const out = new Map();
    for (const s of this.host._systems()) {
      for (const c of s.cameras || []) {
        const have = out.get(c.entity_id) || { id: c.entity_id, all: false, sensors: [], entries: [] };
        have.all = have.all || c.all;
        have.sensors = [...new Set([...have.sensors, ...(c.sensors || [])])];
        have.entries.push(s.entry_id);
        out.set(c.entity_id, have);
      }
    }
    return [...out.values()];
  }

  any() {
    return this.host._systems().some((s) => s.cameras?.length);
  }

  // Die Kameras eines Sensors in einer Anlage
  ofSensor(entry, sensor) {
    return this.list(entry).filter((c) => c.all || c.sensors.includes(sensor));
  }

  _status(id) {
    const list = this.host._systems().map((s) => s.camera_status?.[id]).filter(Boolean);
    return list.find((st) => st.problem) || list.find((st) => st.past) || list[0] || {};
  }

  // Zahlformen: "1 Kamera" hat im Deutschen und Englischen einen eigenen Text
  _n(key, count, vars = {}) {
    return this._t(count === 1 ? `${key}One` : key, { count, ...vars });
  }

  // "Kamera Einfahrt", aber nie "Kamera Kamera Garten"
  label(id) {
    const name = this.name(id);
    return /camera|kamera|cam\b|cámara|caméra|телекамера|камера/i.test(name) ? name : this._t("camNamed", { name });
  }

  name(id) {
    return this._status(id).name || this.host._state(id)?.attributes?.friendly_name || id;
  }

  // Stand einer Kamera: ausgeschaltet (Privatsphäre, kein Fehler), ohne Bild, oder in Ordnung
  info(id) {
    const st = this._status(id);
    const ha = this.host._state(id);
    const shot = this.shots.get(id);
    const gone = !ha || GONE.has(ha.state);
    const off = !gone && (Boolean(st.off) || shot?.error === "off");
    const failed = Boolean(shot?.error) && shot.fails > 1 && shot.error !== "off";
    return { off, bad: !off && (gone || Boolean(st.problem) || failed), gone, since: (st.problem && st.since) || (gone && ha?.last_changed) || null, last: shot?.at ? new Date(shot.at).toISOString() : st.last || null,
      at: shot?.at || (st.last ? new Date(st.last).getTime() : 0), past: Boolean(st.past), st };
  }

  // Kameras ohne Bild, die die Überwachung meldet (Statuskachel, Zeile der Anlage)
  problems(entry = null) {
    const ids = entry ? this.list(entry).map((c) => c.entity_id) : this.all().map((c) => c.id);
    return ids.filter((id) => (entry ? [this.host._system(entry)] : this.host._systems()).some((s) => s?.camera_status?.[id]?.problem));
  }

  // ----- Zeiten in Worten -----

  _unit(value, unit, display = "short") {
    return new Intl.NumberFormat(this.host._locale, { style: "unit", unit, unitDisplay: display }).format(value);
  }

  _span(iso) {
    const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (!Number.isFinite(min)) return "";
    if (min < 60) return this._unit(Math.max(1, min), "minute");
    return min < 2880 ? this._unit(Math.round(min / 60), "hour") : this._unit(Math.round(min / 1440), "day", "long");
  }

  _ago(at) {
    const s = Math.max(0, Math.round((Date.now() - at) / 1000));
    return s < 60 ? relFormat(this.host._locale).format(-s, "second") : this.host._fmtAgo(new Date(at).toISOString());
  }

  _clock(at, seconds = true) {
    return new Date(at).toLocaleTimeString(this.host._locale, { hour: "2-digit", minute: "2-digit", ...(seconds ? { second: "2-digit" } : {}) });
  }

  // ----- Bilder -----

  // Ein Bild: `live` fragt nach jedem neuen, sonst in Abständen. `corner`: Alter oben links; `over`: eigene Zeichen darüber
  box(id, { live = false, corner = false, cls = "", over = "" } = {}) {
    return `<span class="ag-cam ${cls}" data-cam-box="${esc(id)}" ${live ? "data-cam-live" : ""}><img alt="${esc(this.name(id))}" draggable="false" hidden>${corner ? '<span class="ag-cam-b tl" data-cam-age hidden></span>' : ""}${over}<span class="ag-cam-msg" hidden></span></span>`;
  }

  // Was in `data-cam-line` unter dem Namen steht: "Bild vor 2 s" oder orange "Kein Bild seit 3 Std."
  _line(id) {
    const i = this.info(id);
    if (i.off) return [this._t("camOff"), ""];
    if (i.bad) return [i.since ? this._t("camNoneSince", { time: this._span(i.since) }) : this._t("camNone"), "warn"];
    return [i.at ? this._t("camAgo", { ago: this._ago(i.at) }) : this._t("loading"), ""];
  }

  // Bilder, Alter und Zustände an die Elemente schreiben
  paint() {
    const root = this.host._root;
    for (const box of root.querySelectorAll("[data-cam-box]")) this._paintBox(box);
    for (const el of root.querySelectorAll("[data-cam-line]")) {
      const [text, tone] = this._line(el.dataset.camLine);
      if (el.textContent !== text) el.textContent = text;
      el.classList.toggle("warn", tone === "warn");
    }
    if (this.live) this._paintLive();
  }

  _paintBox(box) {
    const id = box.dataset.camBox;
    const i = this.info(id);
    const shot = this.shots.get(id);
    const img = box.firstElementChild;
    const src = shot?.src || (img.getAttribute("src") ? null : i.st.last_url);
    if (src && img.getAttribute("src") !== src) {
      img.onerror = () => { img.hidden = true; };
      img.onload = () => {
        img.hidden = false;
        box.querySelector(":scope > .ag-ld")?.remove();
        const size = box.querySelector("[data-cam-size]");
        if (size) {
          size.hidden = !img.naturalWidth;
          size.textContent = `${img.naturalWidth} × ${img.naturalHeight}`;
        }
      };
      img.src = src;
    }
    const gone = i.bad || i.off;
    box.classList.toggle("gone", gone);
    box.classList.toggle("off", i.off);
    box.closest(".ag-camtile")?.classList.toggle("warn", i.bad);
    const wait = box.querySelector(":scope > .ag-ld");
    if (!gone && img.hidden && !wait) {
      box.insertAdjacentHTML("beforeend", loaderHtml(this._t("loading")));
      loaderStart(this.host._root, this.host);
    } else if (gone && wait) wait.remove();
    const msg = box.querySelector(":scope > .ag-cam-msg");
    const text = !gone ? "" : i.off ? `${ic("cctvOff", 26)}<b>${esc(this._t("camOff"))}</b>` : `${ic("cctvOff", 26)}<b>${esc(this._t("camNone"))}</b>${i.since ? `<small>${esc(this._t("camSince", { time: this._span(i.since) }))}</small>` : ""}`;
    if (msg.dataset.now !== text) {
      msg.dataset.now = text;
      msg.innerHTML = text;
    }
    msg.hidden = !gone;
    const age = box.querySelector("[data-cam-age]");
    if (age) {
      age.hidden = gone || !i.at || img.hidden;
      const now = i.at ? this._ago(i.at) : "";
      if (age.textContent !== now) age.textContent = now;
    }
    for (const el of box.querySelectorAll("[data-cam-ok]")) el.hidden = gone || img.hidden;
    const clock = box.querySelector("[data-cam-clock]");
    if (clock) {
      clock.hidden = gone || !shot?.at;
      clock.textContent = shot?.at ? this._clock(shot.at) : "";
    }
  }

  // Welche Kameras gerade zu sehen sind: Kamera → live? Liegt ein Fenster offen, zählt nur, was in Fenstern steht
  _seen() {
    const root = this.host._root;
    const out = new Map();
    const boxes = [...root.querySelectorAll("[data-cam-box]")];
    const open = root.querySelector("dialog[open]");
    const top = this.live && this._dlg("ag-camlive");
    for (const box of boxes) {
      if (top ? !top.contains(box) : open && !box.closest("dialog[open]")) continue;
      const r = box.getBoundingClientRect();
      if (!r.width || r.bottom < 0 || r.top > window.innerHeight) continue;
      const id = box.dataset.camBox;
      out.set(id, out.get(id) || box.hasAttribute("data-cam-live"));
    }
    return { any: boxes.length > 0, seen: out };
  }

  // Nach jedem Zeichnen: Bilder einsetzen und dafür sorgen, dass neue geholt werden
  kick() {
    this.paint();
    if (!this._timer) this._turn();
  }

  _turn() {
    clearTimeout(this._timer);
    this._timer = 0;
    const { any, seen } = this._seen();
    if (!any || !this.host.isConnected) return;
    if (this.host.ownerDocument.visibilityState !== "hidden") {
      for (const [id, live] of seen) {
        const shot = this._shot(id);
        if (live && !shot.live) shot.due = 0;
        shot.live = live;
        if (!shot.busy && Date.now() >= shot.due && this.host._state(id) && !GONE.has(this.host._state(id).state)) this._load(id, live);
      }
      this.paint();
    }
    this._timer = setTimeout(() => this._turn(), TICK_MS);
  }

  stop() {
    clearTimeout(this._timer);
    this._timer = 0;
    for (const shot of this.shots.values()) if (shot.src) URL.revokeObjectURL(shot.src);
    this.shots.clear();
  }

  _shot(id) {
    if (!this.shots.has(id)) this.shots.set(id, { src: "", at: 0, error: "", fails: 0, busy: false, due: 0, live: false });
    return this.shots.get(id);
  }

  _gap(id, shot) {
    if (shot.error) return shot.error === "off" ? STILL_MS : Math.min(30000, 3000 * shot.fails);
    if (shot.live) return 0;
    if (this._status(id).past) return TILE_MS;
    const cams = this.host._systems().flatMap((s) => s.cameras || []).filter((c) => c.entity_id === id);
    return cams.some((c) => c.check !== false || c.past !== false) ? STILL_MS : SLEEPY_MS;
  }

  async _load(id, live) {
    const shot = this._shot(id);
    shot.busy = true;
    try {
      const res = await this.host._hass.fetchWithAuth(`${LIVE_URL}${encodeURIComponent(id)}?${live ? `after=${Math.round(shot.at)}` : "once"}`);
      if (!res.ok) throw { code: (await res.json().catch(() => ({}))).error || "failed" };
      const at = Number(res.headers.get("X-Image-Time")) || Date.now();
      const src = URL.createObjectURL(await res.blob());
      const old = shot.src;
      Object.assign(shot, { src, at, error: "", fails: 0 });
      if (old) setTimeout(() => URL.revokeObjectURL(old), SRC_KEEP_MS);
    } catch (err) {
      shot.error = err?.code || "failed";
      shot.fails += 1;
    } finally {
      shot.busy = false;
      shot.due = Date.now() + this._gap(id, shot);
      if (this.shots.get(id) === shot) this.paint();
      else if (shot.src) URL.revokeObjectURL(shot.src); // das Panel ist inzwischen zu
      // Das Live-Bild fragt gleich nach dem nächsten, nicht erst beim nächsten Takt
      if (shot.live && !shot.error && this._timer) this._turn();
    }
  }

  // ----- Pillen der Sensoren -----

  _pills(cam, max = 4) {
    if (cam.all) return `<span class="ag-campill">${ic("checkAll", 14)}${esc(this._t("camAllSensors"))}</span>`;
    const list = cam.sensors || [];
    const more = list.length > max ? `<span class="ag-campill">+${list.length - max + 1}</span>` : "";
    return list.slice(0, more ? max - 1 : max).map((id) => `<span class="ag-campill">${ic(sensorArt(this.host._sensor(id))[0], 14)}${esc(this.host._name(id))}</span>`).join("") + more;
  }

  _count(cam) {
    return cam.all ? this._t("camAllSensors") : this._n("camSensors", cam.sensors.length);
  }

  // ----- Kapitel unter Konfiguration › Anlage -----

  chapterHtml(d) {
    const t = (k, v) => this._t(k, v);
    const s = this.host._system();
    const list = this.list(s?.entry_id);
    const bad = this.problems(s?.entry_id);
    const sub = bad.length === 1 ? t("camRowBad", { name: this.label(bad[0]) }) : bad.length ? t("camRowBadMany", { count: bad.length }) : "";
    const row = `<div class="ag-setrow ag-rtsum ag-camsum"><span class="ag-oav ${CAM_TINT}">${ic("cctv", 20)}</span>
      <div class="ag-settx"><b>${esc(list.length ? this._n("camCount", list.length) : t("camEmpty"))}</b>${sub ? `<small class="ag-camwarn">${txt(sub)}</small>` : ""}</div>
      <div class="ag-btnrow"><button class="ag-btn" data-cam="add" ${list.length >= MAX_CAMERAS ? "disabled" : ""}>${ic("plus", 18)}${esc(t("camAdd"))}</button>
        ${list.length ? `<button class="ag-btn" data-cam="open">${ic("cctv", 18)}${esc(t("camShow"))}</button>` : ""}</div></div>`;
    return chapter(t("camTitle"), `<div class="ag-card ag-setlist ag-codes ag-cams">${row}${list.length ? this._settingsHtml(d.cam) : ""}</div>`, t("camHint"));
  }

  _settingsHtml(c) {
    const t = (k, v) => this._t(k, v);
    const tog = (key, title) => `<button class="ag-toggle ${c[key] ? "on" : ""}" data-cam="tog" data-key="${key}" role="switch" aria-checked="${Boolean(c[key])}" aria-label="${esc(title)}"></button>`;
    const seg = (key, label, items) => `<div class="ag-camopt"><span>${esc(label)}</span>${this.host._segHtml(`cam-${key}`, items.map(([v, text, icon]) => [String(v), text, icon]), String(c[key]), `data-cam="set" data-key="${key}" data-v`, "small")}</div>`;
    const sel = (key, label, text) => `<label class="ag-camopt"><span>${esc(label)}</span><select class="ag-input" data-cam="sel" data-key="${key}">${CAM_CHOICES[key].map((v) => `<option value="${v}" ${v === c[key] ? "selected" : ""}>${esc(text(v))}</option>`).join("")}</select></label>`;
    const row = (key, icon, title, hint, opts = "", note = "", cls = "") => `<div class="ag-setrow ag-camrow" data-cam-row="${key}">${rowIcon(icon, c[key], cls)}${tog(key, title)}<div class="ag-settx"><b>${esc(title)}</b><small>${txt(hint)}</small>${
      c[key] && opts ? `<div class="ag-camopts">${opts}</div>` : ""}${c[key] && note ? `<div class="ag-camnote">${ic(note[0], 18)}<span>${txt(note[1])}</span></div>` : ""}</div></div>`;
    const sec = (v) => `${new Intl.NumberFormat(this.host._locale).format(v)} s`;
    const long = (v, unit) => this._unit(v, unit, "long");
    const usage = this.host._data?.camera_usage || {};
    const size = usage.average || AVERAGE;
    const mb = (bytes) => `${Math.max(1, Math.round(bytes / 1048576))} MB`;
    const back = c.past ? c.past_seconds : 0;
    const count = Math.round((c.seconds + back) / c.every);
    return row("push", "send", t("camPush"), t("camPushHint"), seg("push_count", t("camNumber"), CAM_CHOICES.push_count.map((v) => [v, this._n("camImages", v), v > 1 ? "imgs" : "img"])) + (c.push_count > 1 ? seg("push_gap", t("camGap"), CAM_CHOICES.push_gap.map((v) => [v, sec(v)])) : ""))
      + row("save", "imgs", t("camSave"), t("camSaveHint"), seg("every", t("camEvery"), CAM_CHOICES.every.map((v) => [v, sec(v)])) + sel("seconds", t("camMax"), (v) => (v < 60 ? long(v, "second") : long(v / 60, "minute"))) + sel("keep_days", t("camKeep"), (v) => (v === 365 ? long(1, "year") : long(v, "day"))),
        ["disk", t("camNote", { count, size: mb(count * size), used: usage.bytes ? mb(usage.bytes) : "0 MB", max: mb(usage.max || 524288000) })])
      + row("past", "history", "PastVision", t("camPastHint"), seg("past_seconds", t("camPastBack"), CAM_CHOICES.past_seconds.map((v) => [v, sec(v)])) + seg("past_always", t("camPastWhen"), [[true, t("camPastAlways"), "clock"], [false, t("camPastArmed"), "shield"]]),
        ["chip", t("camPastNote", { size: mb((c.past_seconds / c.every) * size) })], CAM_TINT)
      + (c.save ? row("from_entry", "timer", t("camEntry"), t("camEntryHint"), "", "", "ag-camwarnic") : "")
      + row("check", "stethoscope", t("camCheck"), t("camCheckHint"), sel("check_minutes", t("camCheckEvery"), (v) => (v < 60 ? long(v, "minute") : long(v / 60, "hour"))) + sel("fails", t("camFails"), (v) => this._n("camFailsN", v)), "", "ag-camokic");
  }

  // Eine Einstellung ändern: im Entwurf der Seite, gespeichert mit ihrer Fusszeile
  _set(key, value) {
    const ui = this.host.systemUi;
    const d = ui.ensureDraft();
    if (!d) return;
    d.cam = { ...d.cam, [key]: value };
    ui.saveState = null;
    ui.render();
  }

  // ----- Speichern der Kameras (sofort) -----

  async _save(entry, cameras) {
    const h = this.host;
    const res = await h._hass.callWS({ type: "alarmageddon/save_cameras", entry_id: entry, cameras });
    const s = h._system(entry);
    if (s) s.cameras = cameras;
    // Das Neuladen der Anlage zeigt die Ladeanzeige des Panels; nur wer seine Daten braucht, wartet darauf
    return { ready: res.reload !== false ? h._reloadWait(entry) : h._fetch() };
  }

  _clean(list) {
    return list.map((c) => ({ entity_id: c.entity_id, all: c.all, sensors: c.all ? [] : c.sensors, ...(typeof c.check === "boolean" ? { check: c.check } : {}), ...(typeof c.past === "boolean" ? { past: c.past } : {}) }));
  }

  _failed(err) {
    this.host._toast(err?.code === "unknown_camera" ? this._t("camUnknown") : this._t("saveFailed", { message: errText(err) }));
  }

  // ----- Fenster "Kameras" -----

  openList() {
    const dlg = this._dlg("ag-camlist");
    if (!dlg || !this.host._system()) return;
    this.refreshList(true);
    if (!dlg.open) dlg.showModal();
    this.kick();
  }

  refreshList(force = false) {
    const dlg = this._dlg("ag-camlist");
    if (!dlg || (!dlg.open && !force)) return;
    const t = (k, v) => this._t(k, v);
    const s = this.host._system();
    const list = this.list(s?.entry_id);
    const add = (cls) => `<button class="ag-btn ${cls}" data-cam="add" ${list.length >= MAX_CAMERAS ? "disabled" : ""}>${ic("plus", 18)}${esc(t("camAdd"))}</button>`;
    const btn = (act, icon, label, id) => `<button type="button" class="ag-iconbtn" data-cam="${act}" data-id="${esc(id)}" title="${esc(label)}" aria-label="${esc(`${label}: ${this.name(id)}`)}">${ic(icon, 20)}</button>`;
    const rows = list.map((c) => `<div class="ag-camli">${this.box(c.entity_id)}<div class="ag-camli-tx"><b>${esc(this.name(c.entity_id))}</b><small data-cam-line="${esc(c.entity_id)}"></small><div class="ag-campills">${this._pills(c)}</div></div>
      <div class="ag-wf-btns">${btn("live", "play", t("camLive"), c.entity_id)}${btn("edit", "pencil", t("camEdit"), c.entity_id)}${btn("del", "trash", t("camRemove"), c.entity_id)}</div></div>`).join("");
    // "Hinzufügen" steht am Computer im Kopf, am Handy in der Fusszeile unter dem Daumen (Mockup kameras-v1)
    const narrow = this.host.hasAttribute("narrow");
    const title = iconTitle("cctv", CAM_TINT, t("camTitle"));
    this.host._setHtml(dlg, `<div class="ag-dlg-body"><div class="ag-pop-head">${narrow || !rows ? title : `<div class="ag-camheadrow">${title}${add("")}</div>`}</div>
      ${rows ? `<div class="ag-camlis">${rows}</div>` : `<div class="ag-card ag-rtempty"><span class="ag-t2">${esc(t("camEmptyHint"))}</span>${add("primary")}</div>`}
      <div class="ag-dlg-btns">${rows && narrow ? add("") : ""}<button class="ag-btn" data-cam="close">${ic("close", 18)}${esc(t("close"))}</button></div></div>`);
    this.kick();
  }

  async _remove(id) {
    const s = this.host._system();
    const entry = s?.entry_id;
    if (!entry || !(await this.host._confirm(this._t("camRemoveTitle"), this._t("camRemoveText", { name: this.name(id) }), this._t("camRemove"), true))) return;
    try {
      await this._save(entry, this._clean(this.list(entry).filter((c) => c.entity_id !== id)));
    } catch (err) {
      this._failed(err);
    }
    this.refreshList();
  }

  // ----- Fenster "Kameras hinzufügen" -----

  // Kameras von Home Assistant, die diese Anlage noch nicht hat, mit Bereich (aus den Registern, die Home Assistant dem Panel gibt)
  _candidates() {
    const hass = this.host._hass;
    const have = new Set(this.list(this.add.entry).map((c) => c.entity_id));
    return Object.keys(hass?.states || {}).filter((id) => id.startsWith("camera.") && !have.has(id)).map((id) => {
      const reg = hass.entities?.[id];
      const area = hass.areas?.[reg?.area_id || hass.devices?.[reg?.device_id]?.area_id]?.name || "";
      return { id, name: this.name(id), area, picture: GONE.has(hass.states[id].state) ? "" : hass.states[id].attributes?.entity_picture || "" };
    }).sort((a, b) => a.name.localeCompare(b.name, this.host._locale));
  }

  openAdd() {
    const s = this.host._system();
    const dlg = this._dlg("ag-camadd");
    if (!s || !dlg) return;
    this.add = { entry: s.entry_id, sel: new Set(), q: "", busy: false };
    this._renderAdd();
    if (!dlg.open) dlg.showModal();
  }

  // Vorschau mit dem Bild, das Home Assistant selbst für die Karte einer Kamera nimmt: diese Kameras gehören noch zu keiner Anlage
  _addRows() {
    const list = this._candidates().filter((c) => matchQuery(this.add.q, c.name, c.area, c.id));
    if (!list.length) return `<div class="ag-t2 ag-camnone">${esc(this._t(this.add.q ? "camSearchNone" : "camFoundNone"))}</div>`;
    return list.map((c) => {
      const on = this.add.sel.has(c.id);
      return `<button type="button" class="ag-campk ${on ? "on" : ""}" data-cam="pick" data-id="${esc(c.id)}" role="checkbox" aria-checked="${on}"><span class="ag-cam">${c.picture ? `<img src="${esc(c.picture)}" alt="" loading="lazy" draggable="false">` : `<span class="ag-cam-msg">${ic("cctvOff", 24)}</span>`}</span>
        <span class="ag-box ${on ? "on" : ""}">${on ? ic("check", 18) : ""}</span><span class="ag-campk-tx"><b>${esc(c.name)}</b><small class="ag-t2">${txt(c.area || this._t("noArea"))}</small></span></button>`;
    }).join("");
  }

  _renderAdd() {
    const dlg = this._dlg("ag-camadd");
    const t = (k, v) => this._t(k, v);
    const n = this._candidates().length;
    this.host._setHtml(dlg, `<div class="ag-dlg-body"><div class="ag-pop-head">${iconTitle("cctv", CAM_TINT, t("camAddTitle"))}${n ? `<div class="ag-tools ag-pop-tools">${searchField("data-cam", "add-q", this.add.q, t("camSearch"), t("clearSearch"))}</div>` : ""}</div>
      <div class="ag-t2 ag-small">${esc(n ? this._n("camFound", n) : t("camFoundNone"))}</div>
      ${n ? `<div class="ag-campks">${this._addRows()}</div>` : ""}
      <div class="ag-dlg-btns"><button class="ag-btn" data-cam="add-close">${ic("close", 18)}${esc(t("cancel"))}</button><button class="ag-btn primary" data-cam="add-go" disabled>${ic("plus", 18)}<span>${esc(t("camAddGo"))}</span></button></div></div>`);
    stickHead(dlg);
    this._addFoot();
  }

  _addFoot() {
    const btn = this._dlg("ag-camadd")?.querySelector('[data-cam="add-go"]');
    if (!btn) return;
    const n = this.add.sel.size;
    btn.disabled = !n || this.add.busy || n + this.list(this.add.entry).length > MAX_CAMERAS;
    btn.lastElementChild.textContent = n ? this._t("camAddN", { count: n }) : this._t("camAddGo");
  }

  _pick(el) {
    const id = el.dataset.id;
    const on = !this.add.sel.has(id);
    this.add.sel[on ? "add" : "delete"](id);
    el.classList.toggle("on", on);
    el.setAttribute("aria-checked", String(on));
    const box = el.querySelector(".ag-box");
    box.classList.toggle("on", on);
    box.innerHTML = on ? ic("check", 18) : "";
    this._addFoot();
  }

  async _addGo() {
    const add = this.add;
    if (!add?.sel.size || add.busy) return;
    add.busy = true;
    this._addFoot();
    const ids = [...add.sel];
    try {
      const { ready } = await this._save(add.entry, this._clean([...this.list(add.entry), ...ids.map((id) => ({ entity_id: id, all: true, sensors: [] }))]));
      if (ids.length === 1) await ready; // ob sie eine Batterie hat (dann ohne Überwachung und PastVision), weiss erst der Server
      this.host._closeDialog("ag-camadd");
      this.add = null;
      // Eine einzelne: gleich wählen, zu welchen Sensoren sie gehört; mehrere stehen in der Liste
      if (ids.length === 1) this.openEdit(ids[0]);
      else this.openList();
    } catch (err) {
      add.busy = false;
      this._addFoot();
      this._failed(err);
    }
  }

  // ----- Fenster einer Kamera -----

  openEdit(id) {
    const s = this.host._system();
    const cam = this.list(s?.entry_id).find((c) => c.entity_id === id);
    const dlg = this._dlg("ag-camedit");
    if (!cam || !dlg) return;
    this.edit = { entry: s.entry_id, id, all: cam.all, sensors: new Set(cam.sensors), check: cam.check !== false, past: cam.past !== false, q: "", busy: false, testing: false };
    this.edit.snap = this._editKey();
    this._renderEdit();
    if (!dlg.open) dlg.showModal();
    this.host._placePills();
    this.kick();
  }

  _editKey() {
    const e = this.edit;
    return JSON.stringify([e.all, e.all ? [] : [...e.sensors].sort(), e.check, e.past]);
  }

  editDirty() {
    return Boolean(this.edit) && this.edit.snap !== this._editKey();
  }

  // Sensoren, die einen Alarm auslösen können (binary_sensor der Anlage), nach Bereich; ein gewählter, der nicht mehr dazugehört, bleibt sichtbar
  _sensorRows() {
    const e = this.edit;
    const members = [...this.host.list.members()].filter(([id, list]) => id.startsWith("binary_sensor.") && list.some((m) => m.entry === e.entry)).map(([id]) => id);
    const others = this.list(e.entry).filter((c) => c.entity_id !== e.id);
    return [...new Set([...members, ...e.sensors])].map((id) => {
      const info = this.host._sensor(id);
      return { id, name: this.host._name(id), area: info.area || "", icon: sensorArt(info)[0], cams: others.filter((c) => !c.all && c.sensors.includes(id)).map((c) => this.name(c.entity_id)) };
    }).filter((r) => matchQuery(e.q, r.name, r.area, r.id)).sort((a, b) => Number(!a.area) - Number(!b.area) || a.area.localeCompare(b.area) || a.name.localeCompare(b.name));
  }

  _sensorList() {
    const rows = this._sensorRows();
    if (!rows.length) return `<div class="ag-t2 ag-camnone">${esc(this._t(this.edit.q ? "camSearchNone" : "camNoSensors"))}</div>`;
    let area = null;
    return rows.map((r) => {
      const on = this.edit.sensors.has(r.id);
      const head = r.area !== area ? `<div class="ag-camarea">${esc((area = r.area) || this._t("noArea"))}</div>` : "";
      return `${head}<button type="button" class="ag-erow ag-camsen ${on ? "on" : ""}" data-cam="sensor" data-id="${esc(r.id)}" role="checkbox" aria-checked="${on}"><span class="ag-box ${on ? "on" : ""}">${on ? ic("check", 18) : ""}</span>${ic(r.icon, 20)}<span class="ag-grow">${esc(r.name)}</span>${
        r.cams.map((n) => `<span class="ag-campill cam">${ic("cctv", 14)}${esc(n)}</span>`).join("")}</button>`;
    }).join("");
  }

  _renderEdit() {
    const e = this.edit;
    const t = (k, v) => this._t(k, v);
    const sw = (key, icon, cls, title, hint) => `<div class="ag-setrow" data-cam-row="${key}">${rowIcon(icon, e[key], cls)}<button type="button" class="ag-toggle ${e[key] ? "on" : ""}" data-cam="edit-tog" data-key="${key}" role="switch" aria-checked="${e[key]}" aria-label="${esc(title)}"></button><div class="ag-settx"><b>${esc(title)}</b><small>${txt(hint)}</small></div></div>`;
    const st = this._status(e.id);
    const checked = st.checked ? t(st.ok ? "camCheckedOk" : "camCheckedBad", { ago: this.host._fmtAgo(st.checked) }) : t("camCheckedNever");
    const ready = e.all || e.sensors.size > 0;
    this.host._setHtml(this._dlg("ag-camedit"), `<div class="ag-dlg-body">${iconTitle("cctv", CAM_TINT, this.name(e.id))}<div class="ag-camtwo"><div>
        ${this.box(e.id, { live: true, over: `<span class="ag-cam-b tl live" data-cam-ok hidden>${esc(t("camLiveBadge"))}</span><span class="ag-cam-b br" data-cam-ok data-cam-size hidden></span>` })}
        <div class="ag-btnrow ag-cambtns"><button type="button" class="ag-btn" data-cam="test" ${e.testing ? "disabled" : ""}>${ic("send", 18)}${esc(t("camTest"))}</button><button type="button" class="ag-btn" data-cam="live" data-id="${esc(e.id)}">${ic("fit", 18)}${esc(t("camBig"))}</button></div>
        <div class="ag-setlist ag-camsws">${sw("check", "stethoscope", "ag-camokic", t("camThisCheck"), `${checked} ${t("camBattery")}`)}${sw("past", "history", CAM_TINT, "PastVision", t("camThisPast"))}</div></div>
      <div>${chapter(t("camBelongs"), `${this.host._segHtml("cam-all", [["all", t("camAllSensors"), "checkAll"], ["some", t("camSome"), "sensor"]], e.all ? "all" : "some", 'data-cam="edit-all" data-v', "ag-camall")}
        <p class="ag-t2 ag-small ag-cambel">${esc(t(e.all ? "camAllHint" : "camSomeHint"))}</p>
        ${e.all ? "" : `<div class="ag-tools">${searchField("data-cam", "edit-q", e.q, t("camSensorSearch"), t("clearSearch"))}</div><div class="ag-elist ag-camsens">${this._sensorList()}</div>`}`)}</div></div>
      <div class="ag-dlg-btns"><button class="ag-btn" data-cam="cancel">${ic("close", 18)}${esc(t("cancel"))}</button><button class="ag-btn primary" data-cam="save" ${ready && !e.busy ? "" : "disabled"}>${ic("floppy", 18)}${esc(t("save"))}</button></div></div>`);
    this.host._placePills();
    this.kick();
  }

  // Ein Sensor an oder ab, ohne das Fenster neu zu zeichnen (Suche und Stelle der Liste bleiben)
  _toggleSensor(el) {
    const e = this.edit;
    const id = el.dataset.id;
    const on = !e.sensors.has(id);
    e.sensors[on ? "add" : "delete"](id);
    el.classList.toggle("on", on);
    el.setAttribute("aria-checked", String(on));
    const box = el.querySelector(".ag-box");
    box.classList.toggle("on", on);
    box.innerHTML = on ? ic("check", 18) : "";
    const save = this._dlg("ag-camedit").querySelector('[data-cam="save"]');
    if (save) save.disabled = e.busy || (!e.all && !e.sensors.size);
  }

  async _editSave() {
    const e = this.edit;
    if (!e || e.busy || (!e.all && !e.sensors.size)) return;
    if (!this.editDirty()) return this._editClose();
    e.busy = true;
    this._renderEdit();
    try {
      const cameras = this.list(e.entry).map((c) => (c.entity_id === e.id ? { ...c, all: e.all, sensors: [...e.sensors], check: e.check, past: e.past } : c));
      await this._save(e.entry, this._clean(cameras));
      if (this.edit === e) this._editClose();
      this.refreshList();
    } catch (err) {
      e.busy = false;
      if (this.edit === e) this._renderEdit();
      this._failed(err);
    }
    return undefined;
  }

  _editClose() {
    this.edit = null;
    this.host._closeDialog("ag-camedit");
  }

  async _test() {
    const e = this.edit;
    if (!e || e.testing) return;
    e.testing = true;
    this._renderEdit();
    try {
      const res = await this.host._hass.callWS({ type: "alarmageddon/test_camera", entry_id: e.entry, camera: e.id });
      this.host._toast(this._n("camTestSent", res.count));
    } catch (err) {
      const key = { no_recipients: "camTestNobody", camera_off: "camTestOff" }[err?.code] || (String(err?.code || "").startsWith("camera_") ? "camTestNone" : "");
      this.host._toast(key ? this._t(key) : this._t("errGeneric", { message: errText(err) }));
    } finally {
      e.testing = false;
      if (this.edit === e) this._renderEdit();
    }
  }

  // ----- Sensoransicht: zu welchen Kameras der Sensor gehört -----

  sensorHtml(sensor) {
    if (!sensor.startsWith("binary_sensor.")) return "";
    const mine = new Set((this.host.list.members().get(sensor) || []).map((m) => m.entry));
    const systems = this.host._systems().filter((s) => mine.has(s.entry_id) && s.cameras?.length);
    const many = this.host._systems().length > 1;
    return systems.flatMap((s) => s.cameras.map((c) => {
      const on = c.all || c.sensors.includes(sensor);
      const last = !c.all && on && c.sensors.length === 1;
      const name = this.name(c.entity_id);
      const hint = this._t(c.all ? "camSenAll" : last ? "camSenLast" : on ? "camSenOn" : "camSenOff");
      return `<div class="ag-setrow ag-sv-mrow" data-cam-row="${esc(c.entity_id)}">${rowIcon("cctv", on, CAM_TINT.replace(" on", ""))}<button type="button" class="ag-toggle ${on ? "on" : ""}" data-cam="sen-tog" data-entry="${esc(s.entry_id)}" data-id="${esc(c.entity_id)}" data-sensor="${esc(sensor)}" role="switch" aria-checked="${on}" aria-label="${esc(name)}" ${c.all || last || this.senBusy ? "disabled" : ""}></button>
        <div class="ag-settx"><b>${esc(many ? `${name} (${s.title})` : name)}</b><small class="ag-t2">${txt(hint)}</small></div></div>`;
    })).join("");
  }

  async _sensorToggle(el) {
    if (this.senBusy) return;
    const { entry, id, sensor } = el.dataset;
    this.senBusy = true;
    this.host.sensorView.render();
    try {
      const cameras = this.list(entry).map((c) => (c.entity_id === id ? { ...c, sensors: c.sensors.includes(sensor) ? c.sensors.filter((x) => x !== sensor) : [...c.sensors, sensor] } : c));
      await this._save(entry, this._clean(cameras));
    } catch (err) {
      this._failed(err);
    } finally {
      this.senBusy = false;
      this.host.sensorView.render();
    }
  }

  // ----- Übersicht, Reiter "Kameras" -----

  tilesHtml(narrow) {
    return `<div class="ag-camtiles ${narrow ? "a" : "b"}">${this.all().map((c) => `<button type="button" class="ag-camtile" data-cam="live" data-id="${esc(c.id)}" aria-label="${esc(`${this._t("camLive")}: ${this.name(c.id)}`)}">
      ${this.box(c.id, { corner: true, over: narrow ? `<span class="ag-cam-b br ico" data-cam-ok hidden>${ic("fit", 18)}</span>` : "" })}
      <span class="ag-camtile-tx"><b>${esc(this.name(c.id))}</b>${narrow ? `<span class="ag-campills">${this._pills(c)}</span>` : `<small class="ag-t2" data-cam-sub="${esc(c.id)}">${esc(this._count(c))}</small>`}</span></button>`).join("")}</div>`;
  }

  // Zeile der Statuskachel
  statusRows() {
    return this.problems().map((id) => `<button class="ag-row ag-rowbtn" data-cam="live" data-id="${esc(id)}"><span class="ag-mini warn">${ic("cctvOff", 16)}</span><span class="ag-grow">${esc(this._t("camWarn", { name: this.label(id) }))}</span><span class="ag-cbtn">${ic("chevRight", 16)}</span></button>`);
  }

  // ----- Live-Fenster -----

  openLive(id) {
    const dlg = this._dlg("ag-camlive");
    if (!dlg) return;
    this.live = id;
    if (!dlg.__agCams) {
      dlg.__agCams = true;
      dlg.addEventListener("close", () => {
        this.live = null;
        this.kick();
      });
    }
    this._renderLive();
    if (!dlg.open) dlg.showModal();
    this.kick();
  }

  _renderLive() {
    const t = (k, v) => this._t(k, v);
    const cams = this.all();
    const strip = cams.length > 1 ? `<div class="ag-label">${esc(t("camAllCams"))}</div><div class="ag-camstrip">${cams.map((c) => `<button type="button" class="ag-camth ${c.id === this.live ? "on" : ""}" data-cam="live" data-id="${esc(c.id)}" aria-pressed="${c.id === this.live}">${this.box(c.id, { over: `<span class="ag-camth-n">${esc(this.name(c.id))}</span>` })}</button>`).join("")}</div>` : "";
    this.host._setHtml(this._dlg("ag-camlive"), `<div class="ag-dlg-body">${iconTitle("cctv", CAM_TINT, this.name(this.live))}
      ${this.box(this.live, { live: true, cls: "big", over: `<span class="ag-cam-b tl live" data-cam-ok hidden>${esc(t("camLiveBadge"))}</span><span class="ag-cam-b br" data-cam-ok data-cam-clock hidden></span>` })}
      <div class="ag-campills" data-cam-states></div>${strip}</div>`);
  }

  // Zustand der zugehörigen Sensoren als Pillen: offen oder Bewegung rot, sonst grün, nicht erreichbar orange. Bei "Alle Sensoren" nur, was gerade anspricht
  _paintLive() {
    const el = this._dlg("ag-camlive")?.querySelector("[data-cam-states]");
    const cam = this.all().find((c) => c.id === this.live);
    if (!el || !cam) return;
    const rows = this.host.list.rows().filter((r) => r.id.startsWith("binary_sensor.") && (cam.all ? r.systems.some((m) => cam.entries.includes(m.entry)) && (r.open || r.occupied) : cam.sensors.includes(r.id)));
    const html = rows.slice(0, 8).map((r) => `<span class="ag-campill ${r.gone ? "warn" : r.open || r.occupied || r.alarm ? "err" : "ok"}">${ic(sensorArt(r.info)[0], 14)}${esc(`${r.name} ${this.host.list._stateLabel(r)}`)}</span>`).join("") || this._pills(cam);
    if (el.dataset.now === html) return;
    el.dataset.now = html;
    el.innerHTML = html;
  }

  // ----- Ereignisse; true = erledigt -----

  onClick(el) {
    const act = el.dataset.cam;
    const id = el.dataset.id;
    const run = {
      add: () => this.openAdd(), open: () => this.openList(), close: () => this.host._closeDialog("ag-camlist"), live: () => this.openLive(id), edit: () => this.openEdit(id), del: () => this._remove(id),
      pick: () => this._pick(el), "add-go": () => this._addGo(), "add-close": () => this.host._closeDialog("ag-camadd"), cancel: () => this._editClose(), save: () => this._editSave(), test: () => this._test(),
      sensor: () => this._toggleSensor(el), "sen-tog": () => this._sensorToggle(el),
      tog: () => this._set(el.dataset.key, !this.host.systemUi.ensureDraft()?.cam[el.dataset.key]),
      set: () => this._set(el.dataset.key, JSON.parse(el.dataset.v)),
      "edit-tog": () => {
        this.edit[el.dataset.key] = !this.edit[el.dataset.key];
        this._renderEdit();
      },
      "edit-all": () => {
        this.edit.all = el.dataset.v === "all";
        this._renderEdit();
      },
      "add-q-clear": () => this._search("add-q", ""), "edit-q-clear": () => this._search("edit-q", ""),
    }[act];
    if (!run) return false;
    run();
    return true;
  }

  _search(name, q) {
    const dlg = this._dlg(name === "add-q" ? "ag-camadd" : "ag-camedit");
    const input = dlg.querySelector(`[data-cam="${name}"]`);
    if (input.value !== q) {
      input.value = q;
      input.focus();
    }
    input.parentElement.querySelector(".ag-clear").hidden = !q;
    if (name === "add-q") {
      this.add.q = q;
      dlg.querySelector(".ag-campks").innerHTML = this._addRows();
    } else {
      this.edit.q = q;
      dlg.querySelector(".ag-camsens").innerHTML = this._sensorList();
    }
    this.host._lastHtml.delete(dlg);
  }

  onInput(el) {
    if (!["add-q", "edit-q"].includes(el.dataset.cam)) return el.dataset.cam === "sel";
    this._search(el.dataset.cam, el.value);
    return true;
  }

  onChange(el) {
    if (el.dataset.cam !== "sel") return true;
    this._set(el.dataset.key, Number(el.value));
    return true;
  }
}
