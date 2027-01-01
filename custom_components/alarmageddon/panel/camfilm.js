// Protokoll › Alarme: die Kamerabilder eines Alarms als Film (2.48.0, Entscheide des Nutzers 2027-01-01, Mockup `kameras-v1`, Variante B; der Wunsch dazu:
// "eine Art stockendes Video"). Grosses Bild mit Abspielen, Schieber in den Farben der Phasen und Vorschaubilder; was vor dem Alarm liegt, kommt von
// PastVision und steht mit "−12 s" da.
//
// Das Protokoll zeichnet sich während eines Alarms jede Sekunde neu. Der Film ist darum ein eigenes, bleibendes Element je Alarm: das Protokoll schreibt nur
// eine leere Stelle (`slot`), `mount` hängt ihn danach wieder hinein. So läuft er weiter, und das Bild verschwindet nie.
//
// Derselbe Film zeigt, was PastVision im Live-Fenster geholt hat (`held`, 2.50.0, alle Kameras zugleich seit 2.53.0): gezählt wird bis zum Moment des Holens, er
// beginnt ganz vorn. Das Fenster gehört cameras.js: dort wählen die kleinen Bilder die Kamera und zeigen denselben Moment (`pastAt`). Zum Herunterladen macht der
// Server aus der gewählten eine Videodatei.

const V = new URL(import.meta.url).search;
const { ic, esc, errText, inOrder } = await import(`./common.js${V}`);
const { loaderHtml, loaderStart } = await import(`./loader.js${V}`);

const SPEEDS = [1, 2, 4];
const AHEAD = 6; // so viele Bilder lädt das Abspielen voraus
const STEP_MIN = 40; // ms: schneller wechselt kein Bild
const STEP_MAX = 2500; // ms: eine Lücke in der Aufnahme hält den Film höchstens so lange an
const WAIT_MAX = 4000; // ms: so lange wartet er auf ein Bild, das noch lädt
const FRESH_MS = 3000; // laufender Alarm: höchstens so oft fragt er nach neuen Bildern
const URLS_MS = 50 * 60000; // danach holt ein Fehler neue Adressen (sie gelten eine Stunde)
const THUMBS = [8, 16]; // Vorschaubilder am Handy und am Computer
const HELD_URL = "/api/alarmageddon/camera_held/";
export const fullBtn = (label, attrs) => `<button type="button" class="ag-cam-full" ${attrs} title="${esc(label)}" aria-label="${esc(label)}">${ic("fit", 22)}</button>`;
const PHASE_ICON = { past: "pastVision", entry: "timer", main: "alert", disarmed: "shieldOff", after: "check" };

export class FilmUi {
  constructor(host) {
    this.host = host;
    this.films = new Map(); // Kennung des Alarms → Film
    this.speed = 1;
  }

  _t(key, vars) {
    return this.host._t(key, vars);
  }

  // Die Stelle im Alarm; ohne Bilder nichts
  slot(record) {
    return record.images ? `<div class="ag-filmslot" data-film="${esc(record.id)}"></div>` : "";
  }

  // Nach jedem Zeichnen des Protokolls: Filme an ihre Stelle, was nicht mehr da ist, hält an
  mount(view, records, phasesOf) {
    const used = new Set();
    for (const slot of view.querySelectorAll(".ag-filmslot")) {
      const record = records.find((r) => r.id === slot.dataset.film);
      if (!record) continue;
      used.add(record.id);
      const film = this._film(record);
      film.record = record;
      film.phases = phasesOf(record);
      if (film.el.parentElement !== slot && this.host.full.film !== record.id) slot.appendChild(film.el); // im Vollbild bleibt er dort
      this._refresh(film);
    }
    for (const [id, film] of this.films) {
      if (used.has(id) || film.record.held) continue;
      if (this.host.full.film === id) this.host.full.close(); // der Alarm ist weg, während sein Film im Vollbild lief
      this._pause(film);
      this.films.delete(id);
    }
    if (used.size) this.host._placePills();
  }

  stop() {
    for (const [id, film] of this.films) if (!film.record.held) this.drop(id);
  }

  drop(id) {
    const film = this.films.get(id);
    if (!film) return;
    this._pause(film);
    this.films.delete(id);
  }

  // Was PastVision im Live-Fenster geholt hat, mit der dort gewählten Kamera; gibt sein Element zurück. Zuerst steht das älteste Bild da: so weit ist zurückgedreht
  held(held, camera) {
    const fresh = !this.films.has(held.hold);
    const film = this._film({ id: held.hold, start: held.end, end: held.end, held: true });
    if (fresh) {
      Object.assign(film, { cams: held.cameras, cam: camera, loaded: Date.now(), ms: Math.min(...held.cameras.map((c) => c.images[0].ms)) });
      film.el.classList.add("held");
      this._render(film);
    } else if (film.cam !== camera) this._switch(film, camera);
    return film.el;
  }

  // Eine andere Kamera zum selben Zeitpunkt; läuft der Film, läuft er dort weiter
  _switch(film, camera) {
    film.cam = camera;
    film.i = this._near(film, film.ms);
    this._render(film);
    if (film.playing) this._step(film);
  }

  _film(record) {
    if (!this.films.has(record.id)) {
      const el = this.host.ownerDocument.createElement("section");
      el.className = "ag-film";
      el.dataset.film = record.id;
      this.films.set(record.id, { record, phases: [], el, cams: null, cam: "", i: 0, ms: 0, loaded: 0, at: 0, count: -1, busy: false, error: "", touched: false, playing: false, timer: 0, ready: new Map(), saving: new Set() });
    }
    return this.films.get(record.id);
  }

  // ----- Laden -----

  async _refresh(film) {
    const { record } = film;
    if (film.busy || (film.cams && film.count === record.images && !film.stale)) return;
    if (film.cams && Date.now() - film.at < FRESH_MS) return;
    film.busy = true;
    film.at = Date.now();
    const count = record.images;
    if (!film.cams) this._render(film);
    try {
      const res = await this.host._hass.callWS({ type: "alarmageddon/recording_images", entry_id: record.entry_id, recording: record.id });
      const first = !film.cams;
      const before = film.cams && this._shots(film)[film.i];
      film.cams = this._sorted(res.cameras.filter((c) => c.images.length));
      film.count = count;
      film.stale = false;
      film.loaded = Date.now();
      film.error = "";
      if (!film.cams.some((c) => c.camera === film.cam)) film.cam = this._start(film.cams);
      // Zuerst steht das Bild im Moment des Alarms da (nicht das erste von PastVision); danach bleibt das gewählte stehen, auch wenn neue dazukommen
      film.i = first ? Math.max(0, this._shots(film).findIndex((s) => s.ms >= 0)) : this._near(film, before?.ms ?? 0);
    } catch (err) {
      film.error = errText(err);
      film.count = count;
    } finally {
      film.busy = false;
    }
    if (this.films.get(record.id) === film) this._render(film);
  }

  // Reiter in der Reihenfolge der Kameras (2.52.0); eine, die es nicht mehr gibt, steht am Schluss
  _sorted(cams) {
    return inOrder(cams, this.host.cameras.all().map((c) => c.id), (c) => c.camera);
  }

  // Zuerst zu sehen: unter den Kameras, die als erste aufnahmen (die des auslösenden Sensors), die vorderste
  _start(cams) {
    const first = Math.min(...cams.map((c) => c.images[0].ms));
    return cams.find((c) => c.images[0].ms <= first + 3000)?.camera || "";
  }

  _shots(film) {
    return film.cams?.find((c) => c.camera === film.cam)?.images || [];
  }

  _near(film, ms) {
    let best = 0;
    this._shots(film).forEach((s, i, all) => {
      if (Math.abs(s.ms - ms) < Math.abs(all[best].ms - ms)) best = i;
    });
    return best;
  }

  // ----- Zeichnen -----

  _phase(film, ms) {
    if (ms < 0 || film.record.held) return "past";
    const at = new Date(film.record.start).getTime() + ms;
    const hit = film.phases.filter((p) => new Date(p.start).getTime() <= at).at(-1);
    return hit ? hit.phase : film.phases[0]?.phase || "main";
  }

  _phaseName(film, phase) {
    return phase === "past" ? "PastVision" : this._t(`zone_${phase}`);
  }

  _off(ms, held = false) {
    const s = Math.round(Math.abs(ms) / 100) / 10;
    const text = s < 60 ? `${new Intl.NumberFormat(this.host._locale, { maximumFractionDigits: s < 10 ? 1 : 0 }).format(s)} s` : this.host.log._dur(Math.abs(ms));
    return `${ms < 0 ? "−" : ms || !held ? "+" : ""}${text}`; // im Live-Fenster ist "0 s" der Moment des Holens, im Alarm "+0 s" sein Beginn
  }

  // Der Schieber zeigt die Phasen nach Zahl der Bilder: so steht der Griff immer genau auf seinem
  _track(film) {
    const shots = this._shots(film);
    const n = Math.max(1, shots.length - 1);
    const stops = [];
    let from = 0;
    let phase = shots.length ? this._phase(film, shots[0].ms) : "main";
    shots.forEach((s, i) => {
      const now = this._phase(film, s.ms);
      if (now === phase && i < shots.length - 1) return;
      const to = i === shots.length - 1 ? 100 : ((i - 0.5) / n) * 100;
      stops.push(`var(--ag-film-${phase}) ${from.toFixed(2)}% ${to.toFixed(2)}%`);
      from = to;
      phase = now;
    });
    return stops.length ? `linear-gradient(90deg, ${stops.join(", ")})` : "none";
  }

  _thumbs(film) {
    const shots = this._shots(film);
    const max = THUMBS[this.host.hasAttribute("narrow") ? 0 : 1];
    if (shots.length <= max) return shots.map((_, i) => i);
    const list = Array.from({ length: max }, (_, k) => Math.round((k * (shots.length - 1)) / (max - 1)));
    // Der Moment, mit dem der Alarm beginnt, ist immer dabei: mit ihm öffnet der Film
    const zero = shots.findIndex((s) => s.ms >= 0);
    const k = list.reduce((a, _b, i) => (Math.abs(list[i] - zero) < Math.abs(list[a] - zero) ? i : a), 0);
    if (zero > 0 && k > 0 && k < max - 1) list[k] = zero;
    return list;
  }

  _render(film) {
    const t = (k, v) => this._t(k, v);
    const { held } = film.record;
    const title = held ? "" : `<div class="ag-film-h">${ic("imgs", 22)}<b>${esc(t("camImagesTitle"))}</b>${film.cams?.length ? this.host._segHtml(`film-${film.record.id}`, film.cams.map((c) => [c.camera, `${this.host.cameras.nameThen(c.camera, c.name)} · ${c.images.length}`, "cctv"]), film.cam, `data-film-act="cam" data-v`, "small ag-filmcams") : ""}</div>`;
    const shots = this._shots(film);
    const btn = (act, icon, label, off = false) => `<button type="button" class="ag-btn" data-film-act="${act}" ${off ? "disabled" : ""}>${ic(icon, 18)}${esc(label)}</button>`;
    const heldBtns = held ? btn("again", "refresh", t("camPastAgain")) + btn("close", "close", t("close")) : "";
    if (!shots.length && held) {
      // Diese Kamera hat keine Bilder (PastVision ist für sie aus), die anderen schon: der Ausschnitt bleibt, ein Tipp auf eine andere zeigt ihn wieder
      film.el.innerHTML = `<div class="ag-cam ag-film-void"><span class="ag-cam-msg">${ic("cctvOff", 26)}<span>${esc(this.host.cameras.pastNone())}</span></span></div><div class="ag-btnrow ag-film-btns">${heldBtns}</div>`;
      this.host.cameras.pastAt(film.ms);
      return;
    }
    if (!shots.length) {
      if (!film.cams && !film.error) loaderStart(this.host._root, this.host);
      film.el.innerHTML = `${title}<div class="ag-film-none">${film.error ? `<span class="ag-t2">${esc(t("camImagesError", { message: film.error }))}</span><button type="button" class="ag-btn" data-film-act="retry">${ic("refresh", 18)}${esc(t("camRetry"))}</button>`
        : film.cams ? `<span class="ag-t2">${esc(t("camImagesNone"))}</span>` : loaderHtml(t("loading"))}</div>`;
      return;
    }
    const act = (name, icon, label, cls = "") => `<button type="button" class="ag-iconbtn ag-film-b ${cls}" data-film-act="${name}" title="${esc(label)}" aria-label="${esc(label)}">${ic(icon, name === "play" ? 26 : 22)}</button>`;
    const thumbs = this._thumbs(film).map((i) => `<button type="button" class="ag-film-th" data-film-act="go" data-i="${i}" data-phase="${this._phase(film, shots[i].ms)}" aria-label="${esc(this._off(shots[i].ms, held))}"><img src="${esc(shots[i].url)}" alt="" loading="lazy" decoding="async" draggable="false"><span>${esc(this._off(shots[i].ms, held))}</span></button>`).join("");
    // Im Live-Fenster stehen die Knöpfe gleich unter dem Schieber, im Protokoll unter den Vorschaubildern
    const saving = film.saving.has(film.cam);
    const btns = `<div class="ag-btnrow ag-film-btns">${btn("load", "download", t("camLoad"))}${
          held ? btn("film", "download", t(saving ? "camFilmBusy" : "camFilmLoad"), shots.length < 2 || saving) + heldBtns : film.record.end ? `<button type="button" class="ag-btn ag-inc-del" data-film-act="del">${ic("trash", 18)}${esc(t("camImagesDelete"))}</button>` : ""}</div>`;
    const speeds = this.host._segHtml(`filmspeed-${film.record.id}`, SPEEDS.map((v) => [String(v), `${v}×`]), String(this.speed), 'data-film-act="speed" data-v', "small ag-filmspeed");
    film.el.innerHTML = `${title}<div class="ag-film-main"><div class="ag-film-l">
        <div class="ag-cam ag-film-img"><img alt="" draggable="false"><span class="ag-film-ph"></span><span class="ag-cam-b bl ag-film-at"></span>${fullBtn(t("camFull"), 'data-film-act="full"')}</div>
        <div class="ag-film-ctl">${act("prev", "prev", t("camPrev"))}${act("play", film.playing ? "pause" : "play", t(film.playing ? "rpPause" : "rpPlay"), `ag-film-play ${film.playing ? "ag-running" : ""}`)}${act("next", "next", t("camNext"))}
          <span class="ag-film-scrub"><input type="range" class="ag-film-range" data-film-act="range" min="0" max="${shots.length - 1}" step="1" value="${film.i}" style="--track:${this._track(film)}" aria-label="${esc(t("camScrub"))}"></span></div></div>
      <div class="ag-film-r">${held ? btns : ""}<div class="ag-film-top"><span class="ag-t2 ag-small ag-film-n"></span>${speeds}</div><div class="ag-film-ths">${thumbs}</div>${held ? "" : btns}</div></div>`;
    this.host._placePills();
    this._paint(film);
  }

  // Nur das gezeigte Bild, seine Angaben und die Marken
  _paint(film) {
    const shots = this._shots(film);
    const shot = shots[film.i];
    const el = film.el;
    const img = el.querySelector(".ag-film-img > img");
    if (!shot || !img) return;
    film.ms = shot.ms;
    if (img.getAttribute("src") !== shot.url) {
      img.onerror = () => this._broken(film);
      img.src = shot.url;
    }
    const at = new Date(new Date(film.record.start).getTime() + shot.ms);
    const phase = this._phase(film, shot.ms);
    const badge = el.querySelector(".ag-film-ph");
    if (badge.dataset.phase !== phase) {
      badge.dataset.phase = phase;
      badge.innerHTML = `${ic(PHASE_ICON[phase] || "alert", 15)}${esc(this._phaseName(film, phase))}`;
    }
    el.querySelector(".ag-film-at").textContent = `${this.host.log._clock(at.toISOString())} · ${this._off(shot.ms, film.record.held)}`;
    el.querySelector(".ag-film-n").textContent = this._t("camImageOf", { n: film.i + 1, count: shots.length });
    img.alt = `${this.host.cameras.nameThen(film.cam, film.cams.find((c) => c.camera === film.cam)?.name)}, ${this._off(shot.ms, film.record.held)}`;
    const range = el.querySelector(".ag-film-range");
    range.value = String(film.i);
    range.setAttribute("aria-valuetext", this._off(shot.ms, film.record.held));
    const list = this._thumbs(film);
    const near = list.reduce((a, b) => (Math.abs(b - film.i) < Math.abs(a - film.i) ? b : a), list[0]);
    for (const b of el.querySelectorAll(".ag-film-th")) b.classList.toggle("on", Number(b.dataset.i) === near);
    el.querySelector('[data-film-act="prev"]').disabled = film.i === 0;
    el.querySelector('[data-film-act="next"]').disabled = film.i === shots.length - 1;
    if (film.record.held) this.host.cameras.pastAt(shot.ms);
  }

  _broken(film) {
    if (film.record.held) return void this._heldGone(film);
    if (Date.now() - film.loaded < URLS_MS || film.busy) return;
    film.stale = true;
    film.at = 0;
    this._refresh(film);
  }

  // Ein festgehaltenes Bild fehlt: hat es der Server nicht mehr (zehn Minuten ohne Zugriff, Neustart), ist der Film weg
  async _heldGone(film) {
    const url = this._shots(film)[film.i]?.url;
    const res = await fetch(url).catch(() => null);
    if (res && res.status === 404 && this.films.get(film.record.id) === film) this.host.cameras.pastClose(true);
  }

  // ----- Abspielen -----

  // Ein Bild vorausladen; liefert, ob es da ist
  _preload(film, i) {
    const url = this._shots(film)[i]?.url;
    if (!url) return Promise.resolve(false);
    if (!film.ready.has(url)) {
      const img = new Image();
      film.ready.set(url, new Promise((ok) => {
        img.onload = () => ok(true);
        img.onerror = () => ok(false);
        img.src = url;
      }));
      if (film.ready.size > 40) film.ready.delete(film.ready.keys().next().value);
    }
    return film.ready.get(url);
  }

  _play(film) {
    const shots = this._shots(film);
    if (shots.length < 2) return;
    // Das erste Mal von vorn: der Film beginnt mit den Sekunden vor dem Alarm. Am Ende ebenso.
    if (!film.touched || film.i >= shots.length - 1) film.i = 0;
    film.touched = true;
    film.playing = true;
    this._playBtn(film);
    this._paint(film);
    this._step(film);
  }

  _step(film) {
    clearTimeout(film.timer);
    const shots = this._shots(film);
    if (!film.playing) return;
    if (film.i >= shots.length - 1) {
      // Läuft der Alarm noch, wartet der Film am Ende auf das nächste Bild
      if (film.record.end) this._pause(film);
      else film.timer = setTimeout(() => this._step(film), 500);
      return;
    }
    for (let k = 1; k <= AHEAD; k += 1) this._preload(film, film.i + k);
    const next = film.i + 1;
    const gap = Math.min(STEP_MAX, Math.max(STEP_MIN, (shots[next].ms - shots[film.i].ms) / this.speed));
    const started = Date.now();
    film.timer = setTimeout(async () => {
      const mine = film.timer;
      await Promise.race([this._preload(film, next), new Promise((ok) => setTimeout(ok, Math.max(0, WAIT_MAX - (Date.now() - started))))]);
      if (!film.playing || film.timer !== mine) return;
      film.i = Math.min(next, this._shots(film).length - 1);
      this._paint(film);
      this._step(film);
    }, gap);
  }

  _pause(film) {
    clearTimeout(film.timer);
    film.timer = 0;
    if (!film.playing) return;
    film.playing = false;
    this._playBtn(film);
  }

  _playBtn(film) {
    const b = film.el.querySelector('[data-film-act="play"]');
    if (!b) return;
    const label = this._t(film.playing ? "rpPause" : "rpPlay");
    b.classList.toggle("ag-running", film.playing);
    b.innerHTML = ic(film.playing ? "pause" : "play", 26); // Pause, nicht Stopp: der Film bleibt beim Bild stehen und läuft dort weiter
    b.title = label;
    b.setAttribute("aria-label", label);
  }

  _go(film, i) {
    film.touched = true;
    this._pause(film);
    film.i = Math.max(0, Math.min(this._shots(film).length - 1, i));
    this._paint(film);
    for (const k of [film.i + 1, film.i - 1]) this._preload(film, k);
  }

  // ----- Ereignisse; true = erledigt -----

  onClick(el) {
    const film = this.films.get(el.closest(".ag-film")?.dataset.film);
    if (!film) return false;
    const act = el.dataset.filmAct;
    if (act === "play") {
      if (film.playing) this._pause(film);
      else this._play(film);
    } else if (act === "prev" || act === "next") this._go(film, film.i + (act === "next" ? 1 : -1));
    else if (act === "go") this._go(film, Number(el.dataset.i));
    else if (act === "speed") {
      this.speed = SPEEDS.includes(Number(el.dataset.v)) ? Number(el.dataset.v) : 1;
      for (const f of this.films.values()) {
        for (const b of f.el.querySelectorAll('[data-film-act="speed"]')) {
          b.classList.toggle("on", Number(b.dataset.v) === this.speed);
          b.setAttribute("aria-selected", String(Number(b.dataset.v) === this.speed));
        }
        if (f.playing) this._step(f);
      }
      this.host._placePills();
    } else if (act === "cam") this._switch(film, el.dataset.v);
    else if (act === "retry") {
      film.at = 0;
      film.error = "";
      film.count = -1;
      this._refresh(film);
    } else if (act === "load") this._save(film);
    else if (act === "film") this._saveFilm(film);
    else if (act === "again") this.host.cameras.pastGet();
    else if (act === "close") this.host.cameras.pastClose();
    else if (act === "full") this.host.full.show(film.record.id);
    else if (act === "del") this._delete(film);
    return true;
  }

  onInput(el) {
    const film = this.films.get(el.closest(".ag-film")?.dataset.film);
    if (!film || el.dataset.filmAct !== "range") return false;
    this._go(film, Number(el.value));
    return true;
  }

  // Der Schieber im Vollbild (camfull.js); `part`: 0 bis 1
  scrub(id, part) {
    const film = this.films.get(id);
    if (!film) return;
    const i = Math.round(part * (this._shots(film).length - 1));
    if (i !== film.i || film.playing) this._go(film, i);
  }

  nameOf(id) {
    const film = this.films.get(id);
    return film ? this.host.cameras.nameThen(film.cam, film.cams?.find((c) => c.camera === film.cam)?.name) : "";
  }

  // Aus dem Vollbild zurück an seine Stelle (Protokoll oder Live-Fenster); gibt es sie nicht mehr, hält der Film an
  home(id) {
    const film = this.films.get(id);
    const slot = [...this.host._root.querySelectorAll(".ag-filmslot[data-film]")].find((x) => x.dataset.film === id);
    if (film && slot) slot.appendChild(film.el);
    else this.drop(id);
  }

  _save(film) {
    const shot = this._shots(film)[film.i];
    return this.saveImage(film.cam, shot.url, new Date(new Date(film.record.start).getTime() + shot.ms));
  }

  // Name einer Datei: Kamera und Zeitpunkt
  _file(camera, at) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${camera.slice(7)}-${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}-${pad(at.getHours())}${pad(at.getMinutes())}${pad(at.getSeconds())}`;
  }

  // Die Videodatei zu PastVision im Live-Fenster, von der gewählten Kamera: der Server erstellt sie erst jetzt, das dauert je nach Rechner und Länge. Wer
  // inzwischen eine andere ansieht, bekommt trotzdem die, bei der er getippt hat
  async _saveFilm(film) {
    const { cam } = film;
    if (film.saving.has(cam)) return;
    const first = new Date(new Date(film.record.start).getTime() + this._shots(film)[0].ms);
    film.saving.add(cam);
    this._render(film);
    try {
      const res = await this.host._hass.fetchWithAuth(`${HELD_URL}${film.record.id}/${film.cams.findIndex((c) => c.camera === cam)}/film.mp4`);
      if (!res.ok) throw { code: (await res.json().catch(() => ({}))).error || "failed" };
      this.host.log._download(`${this._file(cam, first)}.mp4`, await res.blob(), "video/mp4");
    } catch (err) {
      if (err?.code === "gone") {
        if (this.films.get(film.record.id) === film) this.host.cameras.pastClose(true);
      } else this.host._toast(this._t("camFilmFail"));
    } finally {
      film.saving.delete(cam);
      if (this.films.get(film.record.id) === film) this._render(film);
    }
  }

  async saveImage(camera, url, at) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      this.host.log._download(`${this._file(camera, at)}.${{ "image/png": "png", "image/webp": "webp", "image/gif": "gif" }[blob.type] || "jpg"}`, blob, blob.type);
    } catch (err) {
      this.host._toast(this._t("errGeneric", { message: errText(err) }));
    }
  }

  async _delete(film) {
    this._pause(film);
    const { record } = film;
    if (!(await this.host._confirm(this._t("camImagesDelete"), this._t("camImagesDeleteText"), this._t("camImagesDelete"), true))) return;
    try {
      await this.host._hass.callWS({ type: "alarmageddon/delete_recording_images", entry_id: record.entry_id, recording: record.id });
      this.films.delete(record.id);
      await this.host.log.load();
      this.host._fetch(); // belegter Platz unter Konfiguration › Anlage
    } catch (err) {
      this.host._toast(err?.code === "alarm_running" ? this._t("camImagesRunning") : this._t("errGeneric", { message: errText(err) }));
    }
  }
}
