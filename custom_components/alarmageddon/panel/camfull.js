// Vollbild im Querformat (2.49.0, Wunsch des Nutzers 2027-01-01: "Bau noch ein Fullscreen ein (Querformat)"): das Live-Bild, der Film von PastVision oder der eines
// Alarms über den ganzen Bildschirm. Am Handy im Hochformat um 90° gedreht: Safari und die Companion App lassen eine Seite weder ins Vollbild noch drehen,
// und viele haben die Drehung gesperrt. Wer das Handy dreht und die Drehung erlaubt, sieht das Bild ohnehin aufrecht (CSS `orientation`).
// Am Computer das echte Vollbild des Browsers, sonst das ganze Fenster. Ein eigenes Fenster (Top-Layer) statt `position: fixed` im Protokoll:
// so schneidet es keine Karte und kein Kleben ab.
//
// Zoom (2.50.0, Wunsch des Nutzers 2027-01-01: "hineinzoomen mit Pinch to Zoom"): zwei Finger vergrössern um die Stelle zwischen ihnen, ein Finger schiebt,
// zweimal tippen vergrössert dort und geht wieder zurück, am Computer das Mausrad. Vergrössert wird nur das Bild (`--fz`, `--fx`, `--fy`), nie die Marken und
// Knöpfe. Gerechnet wird in den Koordinaten des gedrehten Rahmens, sonst läuft das Bild dem Finger quer davon.
const V = new URL(import.meta.url).search;
const { ic, esc } = await import(`./common.js${V}`);
const ZOOM_MAX = 6;
const ZOOM_TAP = 2.5; // zweimal tippen
const TAP_MS = 280; // so lange kann ein zweites Tippen folgen; erst danach blendet das erste die Knöpfe aus
const DRAG = 8; // ab so vielen Pixeln ist es Schieben, kein Tippen
const THUMB = 11; // halber Griff des Schiebers: so weit vom Rand steht seine Mitte an den Enden

export class FullUi {
  constructor(host) {
    this.host = host;
    this.film = null; // Kennung des gezeigten Films; null: das Live-Fenster
    this.shown = "";
    this.z = { k: 1, x: 0, y: 0 };
    this._fingers = new Map(); // Zeiger → Stelle im Rahmen
    this._grip = null; // Stand beim Aufsetzen: {k, x, y, mid, dist}
    this._dragged = false;
    this._tap = null; // das letzte Tippen: {at, p, timer}
  }

  get dlg() {
    return this.host._root?.getElementById("ag-camfull");
  }

  // Im echten Vollbild des Browsers; ältere Browser nennen nur am Dokument, was gerade gross ist
  _native() {
    return this.host._root.fullscreenElement || this.host.ownerDocument.fullscreenElement;
  }

  _leave() {
    if (this._native()) this.host.ownerDocument.exitFullscreen?.().catch(() => {});
  }

  get open() {
    return Boolean(this.dlg?.open);
  }

  // `film`: der Film eines Alarms im Protokoll; ohne ihn das Live-Bild
  show(film = null) {
    const { dlg } = this;
    if (!dlg || dlg.open) return;
    if (!dlg.__agFull) this._wire(dlg);
    this.film = film;
    this.shown = "";
    dlg.querySelector(".ag-fs").classList.remove("bare");
    dlg.showModal();
    this._zoom({ k: 1, x: 0, y: 0 });
    this.sync();
    // Nur mit Maus: am Handy gäbe es das Vollbild, wenn überhaupt, nur ohne Querformat
    if (window.matchMedia("(pointer: fine)").matches) dlg.querySelector(".ag-fs").requestFullscreen?.().catch(() => {}); // ohne Erlaubnis bleibt es beim ganzen Fenster
  }

  _wire(dlg) {
    dlg.__agFull = true;
    dlg.innerHTML = '<div class="ag-fs" data-toasts></div>';
    dlg.addEventListener("close", () => this._closed());
    const fs = dlg.firstElementChild;
    fs.addEventListener("fullscreenchange", () => {
      if (!this._native() && dlg.open) dlg.close(); // Escape beendet das Vollbild des Browsers
      else if (!dlg.open) this._leave(); // schon wieder geschlossen, bevor der Browser so weit war: sonst bliebe ein leeres Vollbild
    });
    this._wireZoom(fs);
    // Der Schieber von Hand: ein gedrehter läuft dem Finger sonst in der falschen Richtung nach
    const scrub = (ev) => {
      const el = ev.target.closest(".ag-film-scrub");
      if (!el || (ev.type === "pointermove" && !ev.buttons)) return;
      if (ev.type === "pointerdown") el.setPointerCapture(ev.pointerId);
      ev.preventDefault();
      const r = el.getBoundingClientRect();
      const [pos, size] = r.height > r.width ? [ev.clientY - r.top, r.height] : [ev.clientX - r.left, r.width];
      this.host.film.scrub(el.closest(".ag-film")?.dataset.film, Math.max(0, Math.min(1, (pos - THUMB) / (size - 2 * THUMB))));
    };
    fs.addEventListener("pointerdown", scrub);
    fs.addEventListener("pointermove", scrub);
  }

  // ----- Zoom -----

  _wireZoom(fs) {
    const free = (ev) => !ev.target.closest("button, .ag-fs-bar, .ag-film-ctl");
    const grip = () => {
      const [a, b] = this._fingers.values();
      this._grip = a ? { ...this.z, mid: b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a, dist: b ? Math.hypot(a.x - b.x, a.y - b.y) : 0 } : null;
    };
    fs.addEventListener("pointerdown", (ev) => {
      if (!free(ev) || (ev.pointerType === "mouse" && ev.button)) return;
      if (!this._fingers.size) this._dragged = false;
      if (this._fingers.size >= 2) return;
      this._fingers.set(ev.pointerId, this._spot(fs, ev));
      if (this._fingers.size === 2) this._dragged = true; // zwei Finger sind nie ein Tippen
      fs.setPointerCapture(ev.pointerId);
      grip();
    });
    fs.addEventListener("pointermove", (ev) => {
      if (!this._fingers.has(ev.pointerId)) return;
      this._fingers.set(ev.pointerId, this._spot(fs, ev));
      const [a, b] = this._fingers.values();
      const g = this._grip;
      const mid = b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a;
      if (!this._dragged && Math.hypot(mid.x - g.mid.x, mid.y - g.mid.y) < DRAG) return;
      this._dragged = true;
      const k = b ? Math.max(1, Math.min(ZOOM_MAX, (g.k * Math.hypot(a.x - b.x, a.y - b.y)) / Math.max(20, g.dist))) : g.k;
      this._zoom({ k, x: mid.x - ((g.mid.x - g.x) * k) / g.k, y: mid.y - ((g.mid.y - g.y) * k) / g.k });
    });
    const up = (ev) => {
      if (this._fingers.delete(ev.pointerId)) grip(); // der zweite Finger schiebt von dort weiter
    };
    fs.addEventListener("pointerup", up);
    fs.addEventListener("pointercancel", up);
    fs.addEventListener("wheel", (ev) => {
      if (!free(ev)) return;
      ev.preventDefault();
      // Auf dem Trackpad kommen zwei Finger als Rad mit Ctrl und kleinen Schritten an
      const k = this.z.k * Math.exp(-ev.deltaY * (ev.deltaMode ? 16 : 1) * (ev.ctrlKey ? 0.012 : 0.0022));
      this._zoomAt(this._spot(fs, ev), k);
    }, { passive: false });
    // Ein Tippen blendet die Knöpfe aus und wieder ein, ein zweites gleich danach vergrössert
    fs.addEventListener("click", (ev) => {
      if (!free(ev) || this._dragged) return;
      const p = this._spot(fs, ev);
      const last = this._tap;
      clearTimeout(last?.timer);
      if (last && ev.timeStamp - last.at < TAP_MS && Math.hypot(p.x - last.p.x, p.y - last.p.y) < 40) {
        this._tap = null;
        this._zoomAt(p, this.z.k > 1 ? 1 : ZOOM_TAP, true);
      } else this._tap = { at: ev.timeStamp, p, timer: setTimeout(() => fs.classList.toggle("bare"), TAP_MS) };
    });
    new ResizeObserver(() => this._zoom(this.z)).observe(fs); // Handy gedreht, Fenster grösser
  }

  // Stelle im Rahmen, wie er vor dem Drehen liegt
  _spot(fs, ev) {
    const r = fs.getBoundingClientRect();
    return getComputedStyle(fs).transform === "none" ? { x: ev.clientX - r.left, y: ev.clientY - r.top } : { x: ev.clientY - r.top, y: r.right - ev.clientX };
  }

  _zoomAt(p, k, ease = false) {
    const to = Math.max(1, Math.min(ZOOM_MAX, k));
    const { z } = this;
    this._zoom({ k: to, x: p.x - ((p.x - z.x) * to) / z.k, y: p.y - ((p.y - z.y) * to) / z.k }, ease);
  }

  zoomOut() {
    this._zoom({ k: 1, x: 0, y: 0 }, true);
  }

  // Setzen; das Bild verlässt den Bildschirm nie: ist es grösser, bleibt kein leerer Rand, sonst steht es in der Mitte
  _zoom({ k, x, y }, ease = false) {
    const fs = this.dlg?.querySelector(".ag-fs");
    if (!fs) return;
    const img = fs.querySelector(".ag-fs-pic .ag-cam > img");
    const vid = fs.querySelector(".ag-fs-pic .ag-cam > video"); // ein Film als Video (2.59.0): dann gilt sein Seitenverhältnis
    const size = [fs.offsetWidth, fs.offsetHeight];
    const ratio = vid?.videoWidth ? vid.videoWidth / vid.videoHeight : img?.naturalWidth ? img.naturalWidth / img.naturalHeight : 16 / 9;
    const pic = [Math.min(size[0], size[1] * ratio), Math.min(size[1], size[0] / ratio)]; // `object-fit: contain`
    const hold = (v, i) => {
      const gap = (size[i] - pic[i]) / 2;
      if (k * pic[i] <= size[i]) return (size[i] - k * size[i]) / 2;
      return Math.min(-k * gap, Math.max(size[i] - k * (gap + pic[i]), v));
    };
    this.z = k <= 1.01 ? { k: 1, x: 0, y: 0 } : { k, x: hold(x, 0), y: hold(y, 1) };
    fs.classList.toggle("ease", ease);
    fs.style.setProperty("--fz", this.z.k.toFixed(4));
    fs.style.setProperty("--fx", `${this.z.x.toFixed(1)}px`);
    fs.style.setProperty("--fy", `${this.z.y.toFixed(1)}px`);
    fs.classList.toggle("zoomed", this.z.k > 1);
    const pill = fs.querySelector(".ag-fs-zoom > span");
    if (pill) pill.textContent = `${new Intl.NumberFormat(this.host._locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(this.z.k)}×`;
  }

  // Das Video eines Films kennt jetzt seine Grösse: der Zoom rechnet damit neu
  sized() {
    if (this.open) this._zoom(this.z);
  }

  close() {
    if (this.open) this.dlg.close();
  }

  _closed() {
    this._leave();
    clearTimeout(this._tap?.timer);
    this._tap = null;
    this._fingers.clear();
    const { film } = this;
    this.film = null;
    this.shown = "";
    // Der Film geht an seine Stelle zurück, erst danach leert sich das Vollbild
    if (film) this.host.film.home(film);
    else this.host.cameras.fullClosed();
    this.dlg.querySelector(".ag-fs").innerHTML = "";
    this.host.cameras.kick();
  }

  // Was gerade zu sehen sein soll, auch nach dem Neuzeichnen des Live-Fensters
  sync() {
    if (!this.open) return;
    const { cameras, film: films } = this.host;
    const id = this.film || "";
    const el = id ? films.films.get(id)?.el : null;
    if (id ? !el : !cameras.live) return void this.close();
    const fs = this.dlg.querySelector(".ag-fs");
    const key = id || `live:${cameras.live}`;
    if (this.shown !== key) {
      this.shown = key;
      const t = (k) => this.host._t(k);
      const btn = (act, icon, label) => `<button type="button" class="ag-fs-b" data-cam="${act}" title="${esc(label)}" aria-label="${esc(label)}">${ic(icon, 24)}</button>`;
      const name = id ? films.nameOf(id) : cameras.name(cameras.live);
      fs.innerHTML = `<div class="ag-fs-pic">${id ? "" : cameras.fullBox()}</div><b class="ag-fs-name">${esc(name)}</b>
        <button type="button" class="ag-fs-zoom" data-cam="zoom-out" title="${esc(t("camZoomOut"))}" aria-label="${esc(t("camZoomOut"))}">${ic("fit", 18)}<span></span></button>
        <div class="ag-fs-bar">${btn("full-close", "fitOut", t("camFullOff"))}</div>`;
      fs.classList.toggle("film", Boolean(id));
      this._zoom(this.z);
    }
    if (el && el.parentElement !== fs.firstElementChild) {
      fs.firstElementChild.appendChild(el);
      films.moved(id);
    }
    cameras.kick();
  }
}
