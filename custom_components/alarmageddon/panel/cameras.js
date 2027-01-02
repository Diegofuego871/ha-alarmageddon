// Kameras (2.48.0, Issue 6, Entscheide des Nutzers 2027-01-01, Mockup `kameras-v1`): Kapitel unter Konfiguration › Anlage mit seinen Fenstern, der vierte
// Reiter der Übersicht und das Live-Bild. Die Bilder eines Alarms im Protokoll zeigt camfilm.js.
//
// Woher die Bilder kommen: `/api/alarmageddon/camera_live/<Kamera>` mit der Anmeldung (fetchWithAuth, Adresse `blob:`), nur für Kameras einer Anlage. Ein
// Live-Bild fragt mit `after` immer nach dem nächsten (der Server antwortet, sobald es eines gibt); Kacheln und Vorschauen fragen in Abständen mit `once`,
// damit eine Kamera mit Batterie nicht wach bleibt. Geholt wird nur, was gerade zu sehen ist.
//
// Einstellungen (2.49.0, Wunsch des Nutzers 2027-01-01: "Einstellungen mit 2 Slider, damit das Menü nicht unnötig lang wird"): im Kapitel stehen nur zwei
// Knöpfe, alles andere im Fenster mit den Reitern "Kameras" und "Einstellungen". Der zweite hat seinen eigenen Entwurf (`this.set`) und speichert für sich;
// mit dem Entwurf der Seite hat er nichts zu tun.
//
// Zeichnen: Das HTML der Ansichten nennt nur, welche Kamera wohin gehört (`data-cam-box`). Bild, Alter, "Kein Bild" und Farben setzt `paint()` danach an den
// Elementen: so schreibt ein neues Bild nie die Ansicht neu, und ein Bild verschwindet nie kurz.

const V = new URL(import.meta.url).search;
const { ic, esc, txt, iconTitle, chapter, rowIcon, searchField, matchQuery, stickHead, relFormat, sensorArt, errText, bkAboutBody, inOrder, GONE } = await import(`./common.js${V}`);
const { fullBtn } = await import(`./camfilm.js${V}`);
const { pip } = await import(`./campip.js${V}`);
const { loaderHtml, loaderStart } = await import(`./loader.js${V}`);

const TICK_MS = 500;
const TILE_MS = 3000; // Kachel einer Kamera, deren Rad sich ohnehin dreht (PastVision)
const STILL_MS = 10000; // andere Kamera am Strom
const SLEEPY_MS = 60000; // Kamera ohne Überwachung und ohne PastVision (Batterie): sie soll schlafen
const TILES_AT_ONCE = 2; // so viele kleine Bilder von PastVision laden zugleich
const SRC_KEEP_MS = 4000; // so lange bleibt das vorige Bild abrufbar, bis das neue gezeichnet ist
const AVERAGE = 90 * 1024; // mittleres Bild, solange noch keines gespeichert ist (gemessen: 1080p)
const STREAM = 2; // CameraEntityFeature.STREAM von Home Assistant: nur solche Kameras haben einen Videostrom
const VIDEO_OFF = ["ffmpeg", "codec", "keyframes", "image", "timeout", "failed"]; // Gründe des Servers, warum eine Kamera nicht mitgeschnitten wird
const VIDEO_RATE = 300 * 1024; // Bytes je Sekunde Video, solange der Server noch keines gemessen hat (rund 2,4 Mbit/s)
const MAX_CAMERAS = 20;
const RING = 192 * 1048576; // Arbeitsspeicher von PastVision je Kamera (CAMERA_RING_MAX)
const LARGE = 350 * 1024, SMALL = 55 * 1024; // grösstes und kleinstes Bild (gemessen: 1080p nachts mit viel Rauschen, mit schwächster und stärkster Kompression)
const LIVE_URL = "/api/alarmageddon/camera_live/";
const shortService = (x) => x.replace(/^notify\.(mobile_app_)?/, "");

// Auswahl je Einstellung, dieselben Werte wie CAMERA_CHOICES auf dem Server (const.py); alles andere lehnt er ab
export const CAM_CHOICES = {
  every: [0.25, 0.5, 1, 2, 5, 10], past_seconds: [0, 10, 30, 60, 120, 180, 300], seconds: [30, 60, 120, 300, 600], keep_days: [7, 14, 30, 90, 365], max_mb: [250, 500, 1024, 2048, 5120, 10240],
  check_minutes: [15, 30, 60, 180, 360, 720, 1440], fails: [1, 2, 3, 5, 10],
};
// Die Listen der Aktionen in den Daten einer Anlage
const FLOWS = ["workflows", "workflows_after", "workflows_armed", "workflows_arming", "workflows_disarmed", "workflows_entry", "workflows_report"];
export const CAM_TINT = "ag-tint ag-tint-cams on";

export class CamerasUi {
  constructor(host) {
    this.host = host;
    this.shots = new Map(); // Kamera → {src, at, error, fails, busy, due}
    this.q = ""; // Suche im Fenster "Kameras hinzufügen"
    this.add = null; // {entry, sel: Set, q, busy}
    this.edit = null; // {entry, id, all, sensors: Set, check, past, snap, q, busy}
    this.tab = "cams"; // Reiter des Fensters "Kameras": "cams" oder "set"
    this.set = null; // Entwurf der Einstellungen: {entry, cam, snap, busy}
    this.test = null; // Fenster "Testbild senden": {entry, id, real: Set, sel: Set, busy}
    this.live = null; // Kamera im grossen Fenster
    this.order = null; // eben umsortiert: {entry, ids}, bis der Server es bestätigt hat
    host.rowSort.add({ grip: '#ag-camlist [data-cam="grip"]', row: ".ag-camli", move: (_grip, _from, slot, row) => void this._sort(row, slot), end: () => this._late && this.refreshList() });
    this.past = null; // dort mit PastVision geholt, alle Kameras: die Antwort des Servers {hold, end, cameras: [{camera, name, images}]}
    this._moment = 0; // so weit (ms, negativ) ist der Film dort gerade: diesen Moment zeigen auch die kleinen Bilder
    this._timer = 0;
  }

  _t(key, vars) {
    return this.host._t(key, vars);
  }

  _dlg(id) {
    return this.host._root.getElementById(id);
  }

  // ----- Kameras der Anlagen -----

  // In der eigenen Reihenfolge (2.52.0, Wunsch des Nutzers 2027-01-01): sie ist die der gespeicherten Liste und gilt überall
  list(entry) {
    const cams = this.host._system(entry)?.cameras || [];
    return this.order?.entry === entry ? inOrder(cams, this.order.ids, (c) => c.entity_id) : cams;
  }

  // Alle Kameras, je Kamera einmal: gehört sie zu mehreren Anlagen, zählen die Sensoren aller
  all() {
    const out = new Map();
    for (const s of this.host._systems()) {
      for (const c of this.list(s.entry_id)) {
        const have = out.get(c.entity_id) || { id: c.entity_id, all: false, sensors: [], entries: [] };
        have.all = have.all || c.all;
        have.sensors = [...new Set([...have.sensors, ...(c.sensors || [])])];
        have.entries.push(s.entry_id);
        out.set(c.entity_id, have);
      }
    }
    return [...out.values()];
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

  // Namen wie bei den Sensoren (2.49.0, Wunsch des Nutzers: "einen Anzeigenamen … gleiches Prinzip wie bei den Sensoren, gilt überall"): `name` ist, was
  // überall steht (der Server setzt mit "Anzeigenamen verwenden" den Anzeigenamen ein), `real` der Name in Home Assistant, `alias` der Anzeigename
  name(id) {
    return this.host._data?.camera_names?.[id]?.name || this.host._state(id)?.attributes?.friendly_name || id;
  }

  real(id) {
    return this.host._data?.camera_names?.[id]?.real || this.host._state(id)?.attributes?.friendly_name || id;
  }

  alias(id) {
    return this.host._data?.camera_names?.[id]?.alias || "";
  }

  // Name im Protokoll: der heutige; eine Kamera, die es nicht mehr gibt, behält den von damals
  nameThen(id, then) {
    return this.host._data?.camera_names?.[id]?.name || then || this.name(id);
  }

  // Titel eines Fensters zu einer Kamera: Name mit Stift, mit Anzeigenamen der Name in Home Assistant klein darunter (wie in der Sensoransicht)
  _title(id) {
    return `<h3 class="ag-ttl ag-camttl">${this._titleIn(id)}</h3>`;
  }

  _titleIn(id) {
    const [name, real, alias] = [this.name(id), this.real(id), this.alias(id)];
    const edit = this._t("aliasEdit");
    return `<span class="ag-oav ag-ttl-av ${CAM_TINT}" aria-hidden="true">${ic("cctv", 24)}</span><span class="ag-camttl-tx"><span class="ag-camttl-n"><span title="${esc(name)}">${esc(name)}</span><button type="button" class="ag-iconbtn ag-sv-edit" data-cam="alias" data-id="${esc(id)}" title="${esc(edit)}" aria-label="${esc(edit)}">${ic("pencil", 16)}</button></span>${
      alias ? (name === alias ? `<small class="ag-sv-real" title="${esc(real)}">${esc(real)}</small>` : `<small class="ag-alias">${esc(this._t("aliasQuoted", { name: alias }))}</small>`) : ""}</span>`;
  }

  // Ein neuer Anzeigename steht gleich in jedem offenen Fenster (das Neuzeichnen der Seite lässt Fenster in Ruhe)
  renamed() {
    if (this.edit) this._renderEdit();
    if (this.live) this._renderLive();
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
    if (!this.live) return;
    if (this.past) this._tiles(); // ein kleines Bild, das eben ins Bild gescrollt ist
    else this._paintPast(); // ob PastVision läuft und wie schnell die Kamera liefert, kommt mit den Daten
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
    // Läuft diese Kamera im kleinen Fenster, ruht das grosse Bild hier: zweimal dasselbe kostet nur Daten und Akku
    const small = !gone && box.hasAttribute("data-cam-live") && pip.state(id) === "on";
    box.classList.toggle("pip", small);
    const text = small ? `${ic("pip", 30)}<b>${esc(this._t("camPipHere"))}</b>` : !gone ? "" : i.off ? `${ic("cctvOff", 26)}<b>${esc(this._t("camOff"))}</b>` : `${ic("cctvOff", 26)}<b>${esc(this._t("camNone"))}</b>${i.since ? `<small>${esc(this._t("camSince", { time: this._span(i.since) }))}</small>` : ""}`;
    if (msg.dataset.now !== text) {
      msg.dataset.now = text;
      msg.innerHTML = text;
    }
    msg.hidden = !gone && !small;
    const age = box.querySelector("[data-cam-age]");
    if (age) {
      age.hidden = gone || !i.at || img.hidden;
      const now = i.at ? this._ago(i.at) : "";
      if (age.textContent !== now) age.textContent = now;
    }
    for (const el of box.querySelectorAll("[data-cam-ok]")) el.hidden = gone || small || img.hidden || !shot?.src; // "Live" erst mit dem ersten Bild von jetzt, nicht auf dem letzten der Überwachung
    const clock = box.querySelector("[data-cam-clock]");
    if (clock) {
      clock.hidden = gone || small || !shot?.at;
      clock.textContent = shot?.at ? this._clock(shot.at) : "";
    }
  }

  // Welche Kameras gerade zu sehen sind: Kamera → live? Liegt ein Fenster offen, zählt nur, was in Fenstern steht
  _seen() {
    const root = this.host._root;
    const out = new Map();
    const boxes = [...root.querySelectorAll("[data-cam-box]")];
    const open = root.querySelector("dialog[open]");
    const top = this.host.full.open ? this.host.full.dlg : this.live && this._dlg("ag-camlive");
    for (const box of boxes) {
      if (top ? !top.contains(box) : open && !box.closest("dialog[open]")) continue;
      const r = box.getBoundingClientRect();
      if (!r.width || r.bottom < 0 || r.top > window.innerHeight) continue;
      const id = box.dataset.camBox;
      const live = box.hasAttribute("data-cam-live");
      if (live && pip.state(id) === "on") continue;
      out.set(id, out.get(id) || live);
    }
    return { any: boxes.length > 0, seen: out };
  }

  // Nach jedem Zeichnen: Bilder einsetzen und dafür sorgen, dass neue geholt werden
  kick() {
    pip.ui = this; // nach einem Wechsel der Seite gibt es ein neues Panel, das Video läuft weiter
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
    this.host.full.close();
    this._pastDrop();
    pip.cancel();
    if (pip.ui === this) pip.ui = null;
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

  // Zwei Knöpfe; "Einstellungen" gibt es seit 2.54.0 auch ohne Kamera (dort schaltet man den Tab der Übersicht aus), bis 2.53.0 erst mit der ersten
  chapterHtml() {
    const t = (k, v) => this._t(k, v);
    const s = this.host._system();
    const list = this.list(s?.entry_id);
    const bad = this.problems(s?.entry_id);
    const sub = bad.length === 1 ? t("camRowBad", { name: this.label(bad[0]) }) : bad.length ? t("camRowBadMany", { count: bad.length }) : "";
    const row = `<div class="ag-setrow ag-rtsum ag-camsum"><span class="ag-oav ${CAM_TINT}">${ic("cctv", 20)}</span>
      <div class="ag-settx"><b>${esc(list.length ? this._n("camCount", list.length) : t("camEmpty"))}</b>${sub ? `<small class="ag-camwarn">${txt(sub)}</small>` : ""}</div>
      <div class="ag-btnrow"><button class="ag-btn" data-cam="add" ${list.length >= MAX_CAMERAS ? "disabled" : ""}>${ic("plus", 18)}${esc(t("camAdd"))}</button>
        <button class="ag-btn" data-cam="open">${ic("cog", 18)}${esc(t("camSettings"))}</button></div></div>`;
    // Bilder ans Handy schickt seit 2.51.0 eine Aktion: eine Kamera allein schickt nichts, das soll man hier sehen
    const silent = list.length && !this.sends(s) ? `<div class="ag-camnote ag-camsilent">${ic("imgs", 18)}<span>${txt(t("camSilent"))} <button type="button" class="ag-link" data-cam="to-actions">${esc(t("camToActions"))}</button></span></div>` : "";
    return chapter(t("camTitle"), `<div class="ag-card ag-setlist ag-codes ag-cams">${row}${silent}</div>`, t("camHint"));
  }

  // Schickt irgendeine (nicht deaktivierte) Aktion der Anlage Kamerabilder? Gespeicherter Stand, nicht der Entwurf
  sends(s) {
    const any = (steps) => (Array.isArray(steps) ? steps : []).some((x) => x && !x.off && (x.type === "camera" || (x.type === "group" && any(x.steps))));
    return FLOWS.some((key) => Object.values(s?.[key] || {}).some(any));
  }

  // Zeitstrahl "Vor dem Alarm / Ab dem Alarm": seit 2.50.0 immer zu sehen (Wunsch des Nutzers 2027-01-01, "die Grafik sagt schon sehr vieles aus"), seit
  // 2.52.0 mit den beiden Auswahlfeldern gleich darunter, auf gleicher Höhe (Wunsch des Nutzers)
  _lineHtml(c, select) {
    const part = (cls, key, label) => `<label class="${cls}"><small>${esc(this._t(label))}</small>${select(key, (v) => this._secs(v))}</label>`;
    return `<div class="ag-camline">${part(c.past_seconds ? "past" : "past none", "past_seconds", "camPastBack")}<span class="ag-camline-bell" aria-hidden="true">${ic("bell", 14)}</span>${part("main", "seconds", "camMax")}</div>`;
  }

  // "Wie lang wird der Film?": nur der Text dazu, zum Aufklappen; offen bleibt es auch beim Neuzeichnen. `films`: so viele passen in die Obergrenze
  _filmHtml(c, films, max) {
    const t = (k, v) => this._t(k, v);
    const text = [c.past_seconds && t("camFilmBefore"), c.past_seconds && c.from_entry && `${t("camFilmEntry")}${c.keep_entry ? ` ${t("camFilmKept")}` : ""}`, t("camFilmAfter"), t("camFilmSpace", { max, films: this._n("camFilms", Math.max(1, films)) })].filter(Boolean).join("\n");
    return `<details class="ag-st-about ag-camfilm" ${this.filmOpen ? "open" : ""}><summary data-cam="film-about">${ic("info", 16)}<span>${esc(t("camFilmAbout"))}</span></summary>${bkAboutBody(text)}</details>`;
  }

  // Eine eingestellte Zeit in Worten; 0: nichts
  _secs(v) {
    return !v ? this._t("camNothing") : v < 60 ? this._unit(v, "second", "long") : this._unit(v / 60, "minute", "long");
  }

  // Kapitel mit Titel und Strich (Wunsch des Nutzers 2027-01-01). PastVision hat alles, was zum Film eines Alarms gehört, mit einem einzigen Schalter: ist es
  // an, wird jeder Alarm gespeichert
  _settingsHtml(c) {
    const t = (k, v) => this._t(k, v);
    const tog = (key, title) => `<button class="ag-toggle ${c[key] ? "on" : ""}" data-cam="tog" data-key="${key}" role="switch" aria-checked="${Boolean(c[key])}" aria-label="${esc(title)}"></button>`;
    const seg = (key, label, items) => `<div class="ag-camopt"><span>${esc(label)}</span>${this.host._segHtml(`cam-${key}`, items.map(([v, text, icon]) => [String(v), text, icon]), String(c[key]), `data-cam="set" data-key="${key}" data-v`, "small")}</div>`;
    const select = (key, text) => `<select class="ag-input" data-cam="sel" data-key="${key}">${CAM_CHOICES[key].map((v) => `<option value="${v}" ${v === c[key] ? "selected" : ""}>${esc(text(v))}</option>`).join("")}</select>`;
    const sel = (key, label, text) => `<label class="ag-camopt"><span>${esc(label)}</span>${select(key, text)}</label>`;
    const note = (icon, text) => `<div class="ag-camnote">${ic(icon, 18)}<span>${txt(text)}</span></div>`;
    const row = (key, icon, title, hint, body = "", cls = "") => `<div class="ag-setrow ag-camrow" data-cam-row="${key}">${rowIcon(icon, c[key], cls)}${tog(key, title)}<div class="ag-settx"><b>${esc(title)}</b><small>${txt(hint)}</small>${c[key] ? body : ""}</div></div>`;
    const opts = (...items) => `<div class="ag-camopts">${items.filter(Boolean).join("")}</div>`;
    const sec = (v) => `${new Intl.NumberFormat(this.host._locale).format(v)} s`;
    const long = (v, unit) => this._unit(v, unit, "long");
    const usage = this.host._data?.camera_usage || {};
    const size = usage.average || AVERAGE;
    const mb = (bytes) => (bytes < 1073741824 ? `${Math.max(1, Math.round(bytes / 1048576))} MB` : `${new Intl.NumberFormat(this.host._locale, { maximumFractionDigits: 1 }).format(bytes / 1073741824)} GB`);
    const count = Math.round((c.seconds + c.past_seconds) / c.every);
    const max = (c.max_mb || 500) * 1048576;
    // Mit Video (2.59.0) zählt, was die Kamera sendet: gemessen an den Filmen, die es gibt, sonst an den laufenden Mitschnitten
    const rate = usage.video || VIDEO_RATE;
    const film = c.video ? (c.seconds + c.past_seconds) * rate : count * size;
    const films = Math.floor(max / film); // so viele Filme einer Kamera haben Platz
    const used = this.host._system(this.set?.entry)?.camera_used || 0;
    // Arbeitsspeicher: höchstens, was die Zeit mit grossen Bildern braucht, und nie mehr, als der Server je Kamera und für alle zusammen nimmt. Wird es knapp,
    // komprimiert er die Bilder stärker (past_vision._tune), erst wenn auch das nicht reicht, fehlen von früher welche
    const images = c.past_seconds / c.every;
    const room = Math.min(usage.ring || RING, (usage.memory || RING) / Math.max(1, this.list(this.set?.entry).filter((x) => x.past !== false).length));
    const tight = c.video ? (c.past_seconds * rate > room ? "camPastShort" : "") : images * SMALL > room ? "camPastThin" : images * LARGE > room ? "camPastLess" : "";
    // So weit reicht der Arbeitsspeicher mit Video zurück: unter einer Minute auf 10 Sekunden, darüber auf halbe Minuten abgerundet
    const reach = room / rate;
    const reachText = reach < 60 ? this._unit(Math.max(10, Math.floor(reach / 10) * 10), "second", "long") : this._unit(Math.floor(reach / 30) / 2, "minute", "long");
    const memory = c.video ? Math.min(c.past_seconds * rate, room) : Math.min(images * LARGE, room);
    // Alles zu PastVision ist ein Block ohne Striche und Zwischentitel, die Erklärung zuletzt (2.52.0, Wunsch des Nutzers 2027-01-01: "all diese
    // Einstellungen gehören zusammen"; 2.50.0 und 2.51.0 waren es zwei Teile, "Aufnahme" und "Speicher")
    // Der Takt gilt nur für einzelne Bilder (2.60.0, Meldung des Nutzers 2027-01-02: "ist doch alles auf Video umgestellt"): mit Video steht er nur da, wenn
    // eine Kamera keines hat, und nennt sie; ohne Video immer. Darum steht er unter dem Schalter, der darüber entscheidet
    const plain = c.video ? this.list(this.set?.entry).filter((x) => this._noVideo(x.entity_id)).map((x) => this.name(x.entity_id)) : [];
    const pace = !c.video || plain.length ? opts(seg("every", t("camEvery"), CAM_CHOICES.every.map((v) => [v, sec(v)])))
      + (plain.length ? `<small class="ag-t2 ag-campace">${esc(t("camEveryOnly", { names: plain.join(", ") }))}</small>` : "") : "";
    const past = this._lineHtml(c, select) + opts(c.past_seconds && seg("past_always", t("camPastWhen"), [[true, t("camPastAlways"), ["shieldOff", "shield"]], [false, t("camPastArmed"), "shield"]]))
      // Echtes Video (2.59.0, Entscheid des Nutzers 2027-01-02, Standard ein): der Film ist der unveränderte Mitschnitt der Kamera
      + `<div class="ag-camsub" data-cam-row="video">${tog("video", t("camVideo"))}<div><b>${esc(t("camVideo"))}</b><small>${txt(t("camVideoHint"))}</small></div></div>${pace}`
      + `<div class="ag-camsub" data-cam-row="from_entry">${tog("from_entry", t("camEntry"))}<div><b>${esc(t("camEntry"))}</b><small>${txt(`${t("camEntryHint")}${c.keep_entry ? "" : ` ${t("camEntryGone")}`}`)}</small></div></div>`
      // Auch behalten, wenn rechtzeitig deaktiviert wird (2.57.0, Wunsch und Entscheid des Nutzers 2027-01-02, Standard aus): nur mit Bildern ab der Eingangsverzögerung
      + (c.from_entry ? `<div class="ag-camsub" data-cam-row="keep_entry">${tog("keep_entry", t("camKeepEntry"))}<div><b>${esc(t("camKeepEntry"))}</b><small>${txt(t("camKeepEntryHint"))}</small></div></div>` : "")
      + opts(sel("keep_days", t("camKeep"), (v) => (v === 365 ? long(1, "year") : long(v, "day"))), sel("max_mb", t("camSpace"), (v) => mb(v * 1048576)))
      + note(films < 1 ? "alert" : "disk", `${t(c.video ? "camNoteVideo" : "camNote", { count, size: mb(film), used: used ? mb(used) : "0 MB", max: mb(max) })}${films < 1 ? ` ${t("camNoteFull")}` : ""}`)
      + (c.past_seconds ? note("chip", `${t("camPastNote", { size: mb(memory) })}${tight ? ` ${t(tight, { time: reachText })}` : ""}`) : "")
      + this._filmHtml(c, films, mb(max));
    const chap = (title, body) => chapter(title, `<div class="ag-setlist ag-camset">${body}</div>`);
    // Zuoberst der Tab der Übersicht (2.54.0, Wunsch des Nutzers 2027-01-02). Ohne Kamera steht nur er da: alles andere hätte noch keine Wirkung
    const tabHint = `${t("camTabHint")}${this.host._systems().length > 1 ? ` ${t("camTabAll")}` : ""}`;
    const view = chap(t("tabOverview"), row("show_tab", "cctv", t("camTab"), tabHint, "", CAM_TINT));
    if (!this.list(this.set?.entry).length) return view;
    return view + chap("PastVision", row("past", "pastVision", t("camPastTitle"), t("camPastHint"), past, CAM_TINT))
      + chap(t("wtTab"), row("check", "stethoscope", t("camCheck"), t("camCheckHint"), opts(sel("check_minutes", t("camCheckEvery"), (v) => (v < 60 ? long(v, "minute") : long(v / 60, "hour"))), sel("fails", t("camFails"), (v) => this._n("camFailsN", v))), "ag-camokic"));
  }

  // Eine Einstellung ändern: im Entwurf des Fensters, gespeichert mit seiner Fusszeile
  _set(key, value) {
    if (!this.set || this.set.busy) return;
    this.set.cam = { ...this.set.cam, [key]: value };
    this.refreshList();
  }

  setDirty() {
    return Boolean(this.set) && JSON.stringify(this.set.cam) !== this.set.snap;
  }

  // Tab "Kameras" der Übersicht: eine gemeinsame Einstellung (`display.camera_tab`), es gibt ihn nur einmal für alle Anlagen
  get tabOn() {
    return this.host._data?.display?.camera_tab !== false;
  }

  async _saveTab(on) {
    const { display } = await this.host._hass.callWS({ type: "alarmageddon/save_display", camera_tab: on });
    if (this.host._data) this.host._data.display = display;
  }

  // "Tab ausblenden" in der leeren Ansicht (2.55.0): wirkt sofort, ohne Rückfrage, weil nichts verloren geht. Die Meldung nennt den Ort des Schalters und
  // trägt "Rückgängig": der Knopf verschwindet mit dem Tab, und wer ihn versehentlich trifft, fände ihn sonst nicht wieder
  async _showTab(on) {
    const h = this.host;
    if (this.tabBusy) return;
    this.tabBusy = true;
    try {
      await this._saveTab(on);
      await h._fetch();
      if (!on) h._toast(this._t("camTabHidden", { where: `${this._t("wzWhere_cams")} › ${this._t("camSettings")}` }), { label: this._t("xfUndo"), run: () => void this._showTab(true) });
    } catch (err) {
      h._toast(this._t("saveFailed", { message: errText(err) }));
    } finally {
      this.tabBusy = false;
    }
  }

  // Was im Reiter "Einstellungen" steht, wie es gespeichert ist: die Werte der Anlage und dazu der gemeinsame Schalter des Tabs
  _stored(s) {
    return { ...(s?.camera_settings || {}), show_tab: this.tabOn };
  }

  // Nur diese Einstellungen gehen hinaus: der Entwurf der Seite Anlage bleibt, wie er ist. Der Tab allein lädt die Anlage nicht neu (PastVision verlöre
  // sonst die Bilder, die es bereithält)
  async _setSave() {
    const d = this.set;
    if (!d || d.busy) return;
    if (!this.setDirty()) return void this._listClose();
    d.busy = true;
    this.refreshList();
    try {
      const { show_tab: tab, ...cam } = d.cam;
      const { show_tab: tabWas, ...camWas } = JSON.parse(d.snap);
      if (tab !== tabWas) {
        await this._saveTab(tab);
      }
      let res = { reload: false };
      if (JSON.stringify(cam) !== JSON.stringify(camWas)) {
        res = await this.host._hass.callWS({ type: "alarmageddon/save_system", entry_id: d.entry, camera_settings: cam });
        const s = this.host._system(d.entry);
        if (s) s.camera_settings = cam;
      }
      if (this.set === d) this._listClose();
      if (res?.reload !== false) this.host._reloadWait(d.entry);
      else this.host._fetch();
    } catch (err) {
      d.busy = false;
      this.refreshList();
      this.host._toast(this._t("saveFailed", { message: errText(err) }));
    }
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

  // ----- Fenster mit den Reitern "Kameras" und "Einstellungen" -----

  openList(tab = "cams") {
    const dlg = this._dlg("ag-camlist");
    const s = this.host._system();
    if (!dlg || !s) return;
    if (!dlg.__agCams) {
      dlg.__agCams = true;
      dlg.addEventListener("close", () => {
        if (!dlg.open) this.set = null;
      });
    }
    this.tab = tab;
    if (!dlg.open) this.set = { entry: s.entry_id, cam: {}, snap: "{}", busy: false };
    this.refreshList(true);
    if (!dlg.open) dlg.showModal();
    this.host._placePills();
    this.kick();
  }

  _listClose() {
    this.set = null;
    this.host._closeDialog("ag-camlist");
  }

  // `drawn`: die Zeilen stehen schon richtig da (gezogen), nichts neu zeichnen, damit kein Bild verschwindet
  refreshList(force = false, drawn = false) {
    const dlg = this._dlg("ag-camlist");
    if (!dlg || (!dlg.open && !force)) return;
    this._late = Boolean(this.host.rowSort.drag?.box.closest("#ag-camlist")); // gerade wird gezogen: danach
    if (this._late) return;
    const t = (k, v) => this._t(k, v);
    const s = this.host._system();
    const list = this.list(s?.entry_id);
    const d = this.set;
    // Ohne offene Änderung folgt der Entwurf dem gespeicherten Stand
    if (d && !d.busy && !this.setDirty()) Object.assign(d, { cam: this._stored(s), snap: JSON.stringify(this._stored(s)) });
    const settings = Boolean(d) && this.tab === "set";
    const add = (cls) => `<button class="ag-btn ${cls}" data-cam="add" ${list.length >= MAX_CAMERAS ? "disabled" : ""}>${ic("plus", 18)}${esc(t("camAdd"))}</button>`;
    const btn = (act, icon, label, id) => `<button type="button" class="ag-iconbtn" data-cam="${act}" data-id="${esc(id)}" title="${esc(label)}" aria-label="${esc(`${label}: ${this.name(id)}`)}">${ic(icon, 20)}</button>`;
    const many = list.length > 1;
    const rows = list.map((c) => `<div class="ag-camli">${this.box(c.entity_id)}<div class="ag-camli-tx"><b>${esc(this.name(c.entity_id))}</b><small data-cam-line="${esc(c.entity_id)}"></small><div class="ag-campills">${this._pills(c)}</div></div>
      <div class="ag-wf-btns">${btn("live", "play", t("camLive"), c.entity_id)}${btn("edit", "pencil", t("camEdit"), c.entity_id)}${btn("del", "trash", t("camRemove"), c.entity_id)}</div>${
      many ? `<button type="button" class="ag-iconbtn ag-colgrip" data-cam="grip" data-id="${esc(c.entity_id)}" title="${esc(t("colGripTitle"))}" aria-label="${esc(t("colGrip", { name: this.name(c.entity_id) }))}">${ic("grip", 20)}</button>` : ""}</div>`).join("");
    // "Hinzufügen" steht am Computer im Kopf, am Handy in der Fusszeile unter dem Daumen (Mockup kameras-v1)
    const narrow = this.host.hasAttribute("narrow");
    const title = iconTitle("cctv", CAM_TINT, t("camTitle"));
    const html = `<div class="ag-dlg-body"><div class="ag-pop-head">${narrow || !rows || settings ? title : `<div class="ag-camheadrow">${title}${add("")}</div>`}${
      this.host._segHtml("cam-tabs", [["cams", t("camTitle"), "cctv"], ["set", t("camSettings"), "cog"]], settings ? "set" : "cams", 'data-cam="tab" data-v', "ag-camall ag-camtabs")}</div>
      ${settings ? `${this._settingsHtml(d.cam)}` : rows ? `<div class="ag-camlis ${many ? "sort" : ""}">${rows}</div>${many ? `<p class="ag-t2 ag-small ag-camsort">${ic("grip", 16)}<span>${esc(t("camSort"))}</span></p>` : ""}` : `<div class="ag-card ag-rtempty"><span class="ag-t2">${esc(t("camEmptyHint"))}</span>${add("primary")}</div>`}
      <div class="ag-dlg-btns">${rows && narrow && !settings ? add("") : ""}<button class="ag-btn" data-cam="close">${ic("close", 18)}${esc(t(settings ? "cancel" : "close"))}</button>${
        settings ? `<button class="ag-btn primary" data-cam="set-save" ${this.setDirty() && !d.busy ? "" : "disabled"}>${ic("floppy", 18)}${esc(t("save"))}</button>` : ""}</div></div>`;
    if (drawn) this.host._lastHtml.set(dlg, html);
    else this.host._setHtml(dlg, html);
    // Der Punkt am Reiter: dort ist etwas noch nicht gespeichert
    dlg.querySelector('[data-cam="tab"][data-v="set"]')?.classList.toggle("has-edit", this.setDirty());
    this.host._placePills();
    this.kick();
  }

  // Umsortieren: gilt sofort und überall. Nur die Reihenfolge zu ändern lädt die Anlage nicht neu (websocket_api.ws_save_cameras). Zieht man gleich noch
  // einmal, zählt die letzte; geht das Speichern schief, steht wieder die alte da. Es zählt, was der Nutzer sieht: die Zeilen im Fenster
  async _sort(row, slot) {
    const entry = this.host._system()?.entry_id;
    const rows = () => [...this._dlg("ag-camlist").querySelectorAll(".ag-camli")];
    const all = rows();
    if (all[slot]) all[slot].before(row);
    else all[all.length - 1].after(row);
    const order = (this.order = { entry, ids: rows().map((r) => r.querySelector('[data-cam="grip"]').dataset.id) });
    const list = this.list(entry);
    this.refreshList(false, list.map((c) => c.entity_id).join() === order.ids.join());
    row.querySelector('[data-cam="grip"]').focus({ preventScroll: true });
    try {
      await (await this._save(entry, this._clean(list))).ready;
    } catch (err) {
      if (this.order === order) this._failed(err);
    }
    if (this.order !== order) return;
    this.order = null;
    this.refreshList();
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
    this.edit = { entry: s.entry_id, id, all: cam.all, sensors: new Set(cam.sensors), check: cam.check !== false, past: cam.past !== false, q: "", busy: false };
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
    this.host._setHtml(this._dlg("ag-camedit"), `<div class="ag-dlg-body">${this._title(e.id)}<div class="ag-camtwo"><div>
        ${this.box(e.id, { live: true, over: `<span class="ag-cam-b tl live" data-cam-ok hidden>${esc(t("camLiveBadge"))}</span><span class="ag-cam-b br" data-cam-ok data-cam-size hidden></span>` })}
        <div class="ag-btnrow ag-cambtns"><button type="button" class="ag-btn" data-cam="test">${ic("send", 18)}${esc(t("camTest"))}</button><button type="button" class="ag-btn" data-cam="live" data-id="${esc(e.id)}">${ic("fit", 18)}${esc(t("camBig"))}</button></div>
        <div class="ag-setlist ag-camsws">${sw("check", "stethoscope", "ag-camokic", t("camThisCheck"), `${checked} ${t("camBattery")}`)}${sw("past", "pastVision", CAM_TINT, "PastVision", t("camThisPast"))}</div></div>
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

  // ----- Fenster "Testbild senden" (2.49.0, Rückmeldung des Nutzers: "nicht klar, wo die hingeht … eine Auswahl, wo man die Push-Meldung hinsenden soll") -----

  // Vorgewählt ist, wer im Alarm das Bild bekommt; die Wahl gilt nur für diesen Test und wird nirgends gespeichert
  openTest() {
    const e = this.edit;
    const dlg = this._dlg("ag-camtest");
    if (!e || !dlg) return;
    const services = this.host._data?.notify_services || [];
    const real = new Set(this.host._system(e.entry)?.camera_targets || []);
    this.test = { entry: e.entry, id: e.id, real, sel: new Set(services.filter((x) => real.has(x))), busy: false };
    this._renderTest();
    if (!dlg.open) dlg.showModal();
  }

  _renderTest() {
    const d = this.test;
    const t = (k, v) => this._t(k, v);
    const live = this.sends(this.host._system(d.entry)); // ohne Aktion, die Bilder schickt, sind die Empfänger der Alarmmeldung nur ein Vorschlag
    const services = [...(this.host._data?.notify_services || [])].sort((a, b) => Number(d.real.has(b)) - Number(d.real.has(a)) || shortService(a).localeCompare(shortService(b), this.host._locale));
    const rows = services.map((x) => {
      const on = d.sel.has(x);
      return `<button type="button" class="ag-erow ag-camsen ${on ? "on" : ""}" data-cam="test-pick" data-id="${esc(x)}" role="checkbox" aria-checked="${on}"><span class="ag-box ${on ? "on" : ""}">${on ? ic("check", 18) : ""}</span>${ic("bell", 20)}<span class="ag-grow">${esc(shortService(x))}</span>${
        live && d.real.has(x) ? `<span class="ag-campill cam">${esc(t("camTestReal"))}</span>` : ""}</button>`;
    }).join("");
    this.host._setHtml(this._dlg("ag-camtest"), `<div class="ag-dlg-body">${iconTitle("send", CAM_TINT, t("camTest"))}
      <p class="ag-t2 ag-camtest-h"><b>${esc(t("camTestTo"))}</b> ${esc(t(!d.real.size ? "camTestNobody" : live ? "camTestToHint" : "camTestToNone"))}</p>
      ${rows ? `<div class="ag-elist ag-camsens">${rows}</div>` : `<div class="ag-t2 ag-camnone">${txt(t("ntNoServices"))}</div>`}
      <div class="ag-dlg-btns"><button class="ag-btn" data-cam="test-close">${ic("close", 18)}${esc(t("cancel"))}</button><button class="ag-btn primary" data-cam="test-go" ${d.sel.size && !d.busy ? "" : "disabled"}>${ic("send", 18)}${esc(t("camTestGo"))}</button></div></div>`);
  }

  _testPick(el) {
    const d = this.test;
    d.sel[d.sel.has(el.dataset.id) ? "delete" : "add"](el.dataset.id);
    this._renderTest();
  }

  async _testGo() {
    const d = this.test;
    if (!d || d.busy || !d.sel.size) return;
    d.busy = true;
    this._renderTest();
    try {
      const res = await this.host._hass.callWS({ type: "alarmageddon/test_camera", entry_id: d.entry, camera: d.id, targets: [...d.sel] });
      this.host._toast(this._t("camTestSent", { names: res.targets.map(shortService).join(", ") }));
      if (this.test === d) this._testClose();
    } catch (err) {
      const key = { no_recipients: "camTestGone", camera_off: "camTestOff" }[err?.code] || (String(err?.code || "").startsWith("camera_") ? "camTestNone" : "");
      this.host._toast(key ? this._t(key) : this._t("errGeneric", { message: errText(err) }));
      d.busy = false;
      if (this.test === d) this._renderTest();
    }
  }

  _testClose() {
    this.test = null;
    this.host._closeDialog("ag-camtest");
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
    const cams = this.all();
    if (!cams.length) return this._noneHtml();
    return `<div class="ag-camtiles ${narrow ? "a" : "b"}">${cams.map((c) => `<button type="button" class="ag-camtile" data-cam="live" data-id="${esc(c.id)}" aria-label="${esc(`${this._t("camLive")}: ${this.name(c.id)}`)}">
      ${this.box(c.id, { corner: true, over: narrow ? `<span class="ag-cam-b br ico" data-cam-ok hidden>${ic("fit", 18)}</span>` : "" })}
      <span class="ag-camtile-tx"><b>${esc(this.name(c.id))}</b>${narrow ? `<span class="ag-campills">${this._pills(c)}</span>` : `<small class="ag-t2" data-cam-sub="${esc(c.id)}">${esc(this._count(c))}</small>`}</span></button>`).join("")}</div>`;
  }

  // Noch keine Kamera (2.54.0, Wunsch des Nutzers 2027-01-02: "wie beim Plan … so weisen wir den User etwas stärker darauf hin"): gleich gebaut wie
  // `plan._emptyHtml`; der Knopf öffnet die Auswahl gleich hier. Daneben "Tab ausblenden" (2.55.0, Wunsch des Nutzers 2027-01-02) für alle ohne Kameras
  _noneHtml() {
    const t = (k) => esc(this._t(k));
    return `<div class="ag-card ag-pl-empty" data-cam-none><span class="ag-oav on" style="width:56px;height:56px;border-radius:18px" aria-hidden="true">${ic("cctv", 30)}</span><h2>${t("camNoneTitle")}</h2>
      <p class="ag-t2">${t("camNoneText")}</p><div class="ag-btnrow"><button class="ag-btn primary" data-cam="add">${ic("plus", 18)}${t("camAddTitle")}</button><button class="ag-btn" data-cam="tab-hide">${ic("eyeOff", 18)}${t("camTabHide")}</button></div></div>`;
  }

  // Zeile der Statuskachel
  statusRows() {
    return this.problems().map((id) => `<button class="ag-row ag-rowbtn" data-cam="live" data-id="${esc(id)}"><span class="ag-mini warn">${ic("cctvOff", 16)}</span><span class="ag-grow">${esc(this._t("camWarn", { name: this.label(id) }))}</span><span class="ag-cbtn">${ic("chevRight", 16)}</span></button>`);
  }

  // ----- Live-Fenster -----

  openLive(id) {
    const dlg = this._dlg("ag-camlive");
    if (!dlg) return;
    if (id !== this.live) pip.cancel(); // der Film von PastVision bleibt: er hat alle Kameras und wechselt mit
    this.live = id;
    if (!dlg.__agCams) {
      dlg.__agCams = true;
      dlg.addEventListener("close", () => {
        this.live = null;
        this._pastDrop(); // beim nächsten Öffnen steht wieder das Live-Bild da
        pip.cancel();
        this.host.full.sync(); // ohne Live-Fenster gibt es auch sein Vollbild nicht mehr
        this.kick();
      });
    }
    this._renderLive();
    if (!dlg.open) dlg.showModal();
    this.kick();
  }

  _renderLive() {
    const t = (k, v) => this._t(k, v);
    const dlg = this._dlg("ag-camlive");
    // Ein festes Gerüst: beim Wechsel der Kamera bleiben die kleinen Bilder und der Film stehen, und die Seite springt nicht
    this.host._setHtml(dlg, '<div class="ag-dlg-body"><h3 class="ag-ttl ag-camttl" data-cam-title></h3><div data-cam-big></div><div class="ag-camctl" data-cam-ctl></div><div class="ag-camothers" data-cam-strip></div><div data-cam-past></div></div>');
    const body = dlg.querySelector(".ag-dlg-body");
    const strip = body.querySelector("[data-cam-strip]");
    const top = dlg.open && body.scrollTop > 0 ? strip.getBoundingClientRect().top : null;
    // Entweder live oder PastVision, nie beides (2.60.0, Vorgabe des Nutzers 2027-01-02: "das Live-Bild bitte in diesem Moment entfernen, das ist nur
    // verwirrend"; 2.50.0 bis 2.59.0 lief es über dem Film weiter). Mit PastVision stehen zuoberst die kleinen Bilder zum Umschalten, darunter der Film
    this._part("title", this.past ? this._titlePast() : this._titleIn(this.live));
    this._part("big", this.past ? "" : this.box(this.live, { live: true, cls: "big", over: `<span class="ag-cam-b tl live" data-cam-ok hidden>${esc(t("camLiveBadge"))}</span><span class="ag-cam-b bl" data-cam-ok data-cam-clock hidden></span>${fullBtn(t("camFull"), 'data-cam="full"')}` }));
    this._paintCtl();
    this._paintStrip();
    this._paintPast();
    // Ein Titel mit Anzeigenamen ist eine Zeile höher: das angetippte kleine Bild bleibt trotzdem unter dem Finger
    if (top !== null) body.scrollTop += strip.getBoundingClientRect().top - top;
    this.host.full.sync();
  }

  _titlePast() {
    return `<span class="ag-oav ag-ttl-av ${CAM_TINT}" aria-hidden="true">${ic("pastVision", 24)}</span><span class="ag-camttl-tx"><span class="ag-camttl-n"><span>PastVision</span></span><small>${esc(this.name(this.live))}</small></span>`;
  }

  // "Alle Kameras": kleine Bilder von jetzt. Ist darunter der Film von PastVision, zeigen sie denselben Moment wie er (2.53.0, Wunsch des Nutzers 2027-01-01:
  // "klein läuft es aber parallel auch bei den anderen Kameras mit") und tragen sein Zeichen: niemand hält sie für das Bild von jetzt
  _paintStrip() {
    const cams = this.all();
    const name = (c) => `<span class="ag-camth-n">${esc(this.name(c.id))}</span>`;
    const then = (c) => `<span class="ag-cam" data-past-box="${esc(c.id)}"><img alt="" hidden><span class="ag-cam-b tl past" title="PastVision">${ic("pastVision", 15)}</span>${name(c)}<span class="ag-cam-msg" hidden>${ic("cctvOff", 26)}<b>${esc(this._t("camNone"))}</b></span></span>`;
    // Mit PastVision steht in der Zeile darüber der Weg zurück zum Live-Bild: dort sucht ihn, wer ihn braucht, nicht unter dem Film
    const back = this.past ? `<button type="button" class="ag-btn" data-cam="past-close">${ic("cctv", 18)}${esc(this._t("camPastLive"))}</button>` : "";
    const head = back ? `<div class="ag-camstrip-h">${cams.length < 2 ? "" : `<div class="ag-label">${esc(this._t("camAllCams"))}</div>`}${back}</div>` : `<div class="ag-label">${esc(this._t("camAllCams"))}</div>`;
    const el = this._part("strip", cams.length < 2 ? back && head : `${head}<div class="ag-camstrip">${cams.map((c) => `<button type="button" class="ag-camth" data-cam="live" data-id="${esc(c.id)}">${this.past ? then(c) : this.box(c.id, { over: name(c) })}</button>`).join("")}</div>`);
    for (const b of el?.querySelectorAll(".ag-camth") || []) {
      b.classList.toggle("on", b.dataset.id === this.live);
      b.setAttribute("aria-pressed", String(b.dataset.id === this.live));
    }
  }

  // Ein Teil des Fensters, den ein Wechsel allein neu schreibt: das Live-Bild darüber bleibt stehen
  _part(name, html) {
    const el = this._dlg("ag-camlive")?.querySelector(`[data-cam-${name}]`);
    if (!el || el.__agHtml === html) return el;
    el.__agHtml = html;
    el.innerHTML = html;
    return el;
  }

  // Knöpfe unter dem Live-Bild
  _paintCtl() {
    if (this.past) return void this._part("ctl", "");
    const t = (k) => this._t(k);
    const state = pip.state(this.live);
    const [label, hint] = { wait: ["camPipWait", "camPipWaitHint"], ready: ["camPipGo", "camPipReady"], on: ["camPipOff", "camPipOn"] }[state] || ["camPip", ""];
    // Nur am Handy (2.56.0, Vorgabe des Nutzers 2027-01-02: "Bild in Bild auf Desktop ausblenden"): am Computer steht das Fenster selbst neben allem anderen.
    // Ein laufendes kleines Fenster behält seinen Knopf, sonst liesse es sich hier nicht mehr beenden
    const can = state || (this.host.hasAttribute("narrow") && pip.can(this.host.ownerDocument, this.host._state(this.live)));
    this._part("ctl", `<div class="ag-btnrow"><button type="button" class="ag-btn" data-cam="live-save">${ic("download", 18)}${esc(t("camLoad"))}</button>${
      can ? `<button type="button" class="ag-btn ${state === "ready" ? "primary" : ""}" data-cam="pip" ${state === "wait" ? "disabled" : ""}>${ic("pip", 18)}${esc(t(label))}</button>` : ""}</div>${hint ? `<small class="ag-t2" role="status">${esc(t(hint))}</small>` : ""}`);
  }

  // Das Live-Bild im Vollbild (camfull.js); danach steht wieder alles im Live-Fenster
  fullBox() {
    return this.box(this.live, { live: true, cls: "big", over: `<span class="ag-cam-b tl live" data-cam-ok hidden>${esc(this._t("camLiveBadge"))}</span><span class="ag-cam-b bl" data-cam-ok data-cam-clock hidden></span>` });
  }

  fullClosed() {
    if (this.live) this._renderLive();
  }

  // ----- Bild in Bild (2.50.0, campip.js) -----

  _pip() {
    const id = this.live;
    const state = pip.state(id);
    if (state === "on") return void pip.stop();
    if (state === "ready") return void pip.enter();
    if (state) return;
    pip.ui = this;
    pip.start(this.host._hass, id, this.host.ownerDocument, this._dlg("ag-camlive").querySelector(".ag-cam.big").getBoundingClientRect());
  }

  pipChanged() {
    if (this.live) this._paintCtl();
    this.kick();
  }

  pipEnded(why) {
    this.host._toast(this._t(why === "none" ? "camPipNone" : "camPipLost"));
  }

  // ----- PastVision im Live-Fenster (2.50.0, Vorgabe des Nutzers 2027-01-01: ein Knopf "PastVision", der "die eingestellte Zeit zurückdreht"; der Film lässt
  // sich herunterladen). Seit 2.60.0 tritt er an die Stelle des Live-Bilds. In 2.49.0 steckte das hinter "Pause": das sucht dort niemand -----

  // Nimmt diese Kamera einzelne Bilder auf, auch wenn Video eingestellt ist? Sie hat keinen Videostrom, oder der Server kann ihn nicht mitschneiden
  _noVideo(id) {
    const ha = this.host._state(id);
    return Boolean(this._status(id).video_off) || (Boolean(ha) && !GONE.has(ha.state) && !(ha.attributes?.supported_features & STREAM));
  }

  // So weit geht es zurück: die grösste eingestellte Zeit der Anlagen dieser Kamera
  _pastTime() {
    const back = Math.max(...this.host._systems().filter((s) => s.cameras?.some((c) => c.entity_id === this.live)).map((s) => s.camera_settings?.past_seconds || 0));
    return this._secs(back);
  }

  // Liefert die Kamera selbst langsamer als eingestellt, steht es hier mit dem echten Abstand: daran kann Alarmageddon nichts ändern
  _slowText() {
    // Kommt der Rechner mit dem Videostrom nicht nach (2.58.0), ist das der Grund für späte Bilder und Lücken: das steht zuerst da
    // Lässt sich das Video dieser Kamera nicht mitschneiden (2.59.0), steht der Grund zuerst da: sonst fiele sie still auf einzelne Bilder zurück, und niemand
    // wüsste, warum der Film kein Video ist. Kein Videostrom ("source") ist der Normalfall vieler Kameras und kein Hinweis
    const status = this._status(this.live);
    const why = status.video_off && status.video_off !== "source" ? (VIDEO_OFF.includes(status.video_off) ? status.video_off : "failed") : "";
    const off = why ? this._t("camVideoOff", { reason: this._t(`camVideoOff_${why}`) }) : "";
    // Mit dem Mitschnitt trifft ein Rückstand nur das Live-Bild: der Film ist vollständig
    if (status.behind) return [off, this._t(status.video ? "camBehindLive" : "camBehind")].filter(Boolean).join(" ");
    const { gap } = status;
    const every = Math.min(...this.host._systems().filter((s) => s.cameras?.some((c) => c.entity_id === this.live)).map((s) => s.camera_settings?.every || 1));
    if (!gap || gap < every * 1.5 + 0.3) return off;
    const sec = (v) => `${new Intl.NumberFormat(this.host._locale, { maximumFractionDigits: v < 0.5 ? 2 : 1 }).format(v)} s`;
    return [off, this._t("camSlow", { gap: sec(gap), every: sec(every) })].filter(Boolean).join(" ");
  }

  _paintPast() {
    const t = (k, v) => this._t(k, v);
    const { past } = this;
    const on = this._status(this.live).past;
    const many = this.all().length > 1;
    const el = this._part("past", past ? `<section class="ag-campast"><div class="ag-filmslot" data-film="${esc(past.hold)}"></div></section>`
      : `<button type="button" class="ag-campast ag-campastgo" data-cam="past" ${on && !this.pasting ? "" : "disabled"}><span class="ag-oav ${CAM_TINT}" aria-hidden="true">${ic("pastVision", 24)}</span><span class="ag-grow"><b>PastVision</b><small class="ag-t2">${esc(on ? t(many ? "camPastTextAll" : "camPastText", { time: this._pastTime() }) : t("camPastOff"))}</small>${on && this._slowText() ? `<small class="ag-camslow">${esc(this._slowText())}</small>` : ""}</span></button>`);
    const film = past && el && this.host.film.held(past, this.live);
    const slot = film && el.querySelector(".ag-filmslot");
    if (!slot || this.host.full.film === past.hold) return; // im Vollbild bleibt er dort
    if (film.parentElement !== slot) slot.appendChild(film);
    this.host._placePills();
  }

  // Warum es von der gewählten Kamera keinen Film gibt, während die anderen einen haben
  pastNone() {
    return this._t(this._status(this.live).past ? "camHoldNone" : "camPastOff");
  }

  // Der Server hält fest, was PastVision gerade hat, von allen Kameras zugleich (2.53.0); gezeigt wird es im Film des Protokolls (camfilm.js). `again`: dasselbe
  // bis jetzt
  async pastGet() {
    if (!this.live || this.pasting) return;
    const entering = !this.past;
    this.pasting = true;
    this._paintPast();
    try {
      const held = await this.host._hass.callWS({ type: "alarmageddon/hold_cameras" });
      if (!this.live) return void this._release(held.hold); // inzwischen geschlossen; eine andere Kamera stört nicht, der Ausschnitt hat alle
      this._pastDrop();
      this.past = held;
      pip.cancel(); // ein kleines Fenster, das erst noch kommt, braucht seinen Knopf unter dem Live-Bild; ein laufendes bleibt
    } catch (err) {
      this.host._toast(err?.code === "camera_empty" ? this._t("camHoldNone") : this._t("errGeneric", { message: errText(err) }));
    } finally {
      this.pasting = false;
      if (this.live) this._renderLive();
    }
    if (entering && this.past && this.live) this._toTop();
  }

  // Live und PastVision sind zwei Ansichten desselben Fensters: jede beginnt oben
  _toTop() {
    this._dlg("ag-camlive").querySelector(".ag-dlg-body").scrollTop = 0;
  }

  // ----- Die kleinen Bilder zum Film -----

  // Der Film zeigt jetzt diesen Moment (camfilm.js)
  pastAt(ms) {
    this._moment = ms;
    this._tiles();
  }

  // Das Bild einer Kamera zu einem Moment: das neueste davor, wie im Film. Lief sie da noch nicht oder nicht mehr, keines: nie ein Bild von einer anderen Zeit
  _pastShot(id, ms) {
    const shots = this.past.cameras.find((c) => c.camera === id)?.images || [];
    if (!shots.length) return null;
    const [first, last] = [shots[0].ms, shots.at(-1).ms];
    const gap = (last - first) / Math.max(1, shots.length - 1);
    if (ms < first - Math.max(3000, 2 * gap) || ms > last + Math.max(10000, 3 * gap)) return null;
    let at = 0;
    for (let lo = 0, hi = shots.length - 1; lo <= hi;) {
      const mid = (lo + hi) >> 1;
      if (shots[mid].ms <= ms) [at, lo] = [mid, mid + 1];
      else hi = mid - 1;
    }
    return shots[at];
  }

  // Jedes zu sehende kleine Bild auf den Moment des Films bringen. Höchstens zwei laden zugleich, das grosse geht vor; kommt das Netz nicht nach, lassen die kleinen
  // Bilder aus. Der Film wartet nie auf sie
  _tiles() {
    if (!this.past || this.host.full.open) return;
    const boxes = [...this._dlg("ag-camlive").querySelectorAll("[data-past-box]")];
    for (const box of boxes) {
      const shot = this._pastShot(box.dataset.pastBox, this._moment);
      box.__want = shot?.url || "";
      box.querySelector(".ag-cam-msg").hidden = Boolean(shot);
      box.classList.toggle("none", !shot);
    }
    const due = boxes.filter((b) => b.__want && b.__want !== b.__shown && !b.__load).sort((a, b) => (a.__turn || 0) - (b.__turn || 0)); // wer am längsten wartet, zuerst
    for (const box of due) {
      if (boxes.filter((b) => b.__load).length >= TILES_AT_ONCE) return;
      const r = box.getBoundingClientRect();
      if (r.bottom > 0 && r.top < window.innerHeight) this._tileLoad(box);
    }
  }

  _tileLoad(box) {
    const img = new Image();
    const url = box.__want;
    const done = (ok) => {
      box.__load = null;
      box.__shown = url; // auch nach einem Fehler: nie dasselbe Bild ohne Ende
      if (ok) box.firstElementChild.replaceWith(img); // fertig geladen getauscht: kein Blitzen dazwischen
      this._tiles();
    };
    box.__load = img;
    box.__turn = Date.now();
    img.alt = "";
    img.draggable = false;
    img.fetchPriority = "low";
    img.onload = () => done(true);
    img.onerror = () => done(false);
    img.src = url;
  }

  _release(hold) {
    this.host._hass?.callWS({ type: "alarmageddon/release_camera", hold }).catch(() => {}); // sonst räumt der Server nach zehn Minuten auf
  }

  // Die Bilder freigeben
  _pastDrop() {
    const { past } = this;
    if (!past) return;
    this.past = null;
    this.host.film.drop(past.hold);
    this._release(past.hold);
  }

  pastClose(gone = false) {
    this._pastDrop();
    this.host.full.sync(); // lief er gerade im Vollbild, geht es zu
    if (gone) this.host._toast(this._t("camPastGone"));
    if (!this.live) return;
    this._renderLive();
    this._toTop();
    this.kick();
  }

  _liveSave() {
    const shot = this.shots.get(this.live);
    if (shot?.src) this.host.film.saveImage(this.live, shot.src, new Date(shot.at));
    else this.host._toast(this._t("camHoldNone"));
  }

  // ----- Ereignisse; true = erledigt -----

  onClick(el) {
    const act = el.dataset.cam;
    // Der Browser klappt auf oder zu, hier nur merken (der Klick kommt vor dem Umschalten)
    if (act === "film-about") {
      this.filmOpen = !el.closest("details")?.open;
      return;
    }
    const id = el.dataset.id;
    const run = {
      "to-actions": () => this.host.openPlace("actions", this.host._system()?.entry_id), add: () => this.openAdd(), // "Einstellungen" ohne Kamera: gleich dorthin, "Hinzufügen" steht daneben
      open: () => this.openList(this.list(this.host._system()?.entry_id).length ? "cams" : "set"), close: () => this._listClose(), "set-save": () => this._setSave(), live: () => this.openLive(id), edit: () => this.openEdit(id), del: () => this._remove(id),
      grip: () => {}, pick: () => this._pick(el), "add-go": () => this._addGo(), "add-close": () => this.host._closeDialog("ag-camadd"), cancel: () => this._editClose(), save: () => this._editSave(), test: () => this.openTest(),
      "test-pick": () => this._testPick(el), "test-go": () => this._testGo(), "test-close": () => this._testClose(), alias: () => this.host.sensors.openAlias(id), past: () => this.pastGet(), "past-close": () => this.pastClose(), pip: () => this._pip(), full: () => this.host.full.show(), "full-close": () => this.host.full.close(), "zoom-out": () => this.host.full.zoomOut(), "live-save": () => this._liveSave(),
      sensor: () => this._toggleSensor(el), "sen-tog": () => this._sensorToggle(el),
      "tab-hide": () => void this._showTab(false),
      tab: () => {
        this.tab = el.dataset.v;
        this.refreshList();
      },
      tog: () => this._set(el.dataset.key, !this.set?.cam[el.dataset.key]),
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
