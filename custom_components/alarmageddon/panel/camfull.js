// Vollbild im Querformat (2.49.0, Wunsch des Nutzers 2027-01-01: "Bau noch ein Fullscreen ein (Querformat)"): das Live-Bild, ein angehaltenes oder der Film eines
// Alarms über den ganzen Bildschirm. Am Handy im Hochformat um 90° gedreht: Safari und die Companion App lassen eine Seite weder ins Vollbild noch drehen,
// und viele haben die Drehung gesperrt. Wer das Handy dreht und die Drehung erlaubt, sieht das Bild ohnehin aufrecht (CSS `orientation`).
// Am Computer das echte Vollbild des Browsers, sonst das ganze Fenster. Ein eigenes Fenster (Top-Layer) statt `position: fixed` im Protokoll:
// so schneidet es keine Karte und kein Kleben ab.
const V = new URL(import.meta.url).search;
const { ic, esc } = await import(`./common.js${V}`);
const THUMB = 11; // halber Griff des Schiebers: so weit vom Rand steht seine Mitte an den Enden

export class FullUi {
  constructor(host) {
    this.host = host;
    this.film = null; // Kennung des gezeigten Films; null: das Live-Fenster
    this.shown = "";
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

  // `film`: der Film eines Alarms im Protokoll; ohne ihn das, was das Live-Fenster gerade zeigt (live oder angehalten)
  show(film = null) {
    const { dlg } = this;
    if (!dlg || dlg.open) return;
    if (!dlg.__agFull) this._wire(dlg);
    this.film = film;
    this.shown = "";
    dlg.querySelector(".ag-fs").classList.remove("bare");
    dlg.showModal();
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
    // Ein Tippen auf das Bild blendet die Knöpfe aus und wieder ein
    fs.addEventListener("click", (ev) => {
      if (!ev.target.closest("button, .ag-fs-bar, .ag-film-ctl")) fs.classList.toggle("bare");
    });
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

  close() {
    if (this.open) this.dlg.close();
  }

  _closed() {
    this._leave();
    const { film } = this;
    this.film = null;
    this.shown = "";
    // Der Film geht an seine Stelle zurück, erst danach leert sich das Vollbild
    if (film) this.host.film.home(film);
    else this.host.cameras.fullClosed();
    this.dlg.querySelector(".ag-fs").innerHTML = "";
    this.host.cameras.kick();
  }

  // Was gerade zu sehen sein soll: nach "Pause", "Zurück zu Live" und dem Neuzeichnen des Live-Fensters
  sync() {
    if (!this.open) return;
    const { cameras, film: films } = this.host;
    const held = !this.film && cameras.held;
    const id = this.film || (held ? held.hold : "");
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
        <div class="ag-fs-bar">${this.film ? "" : held ? btn("back-live", "cctv", t("camBackLive")) : btn("hold", "pause", t("camPause"))}${btn("full-close", "fitOut", t("camFullOff"))}</div>`;
      fs.classList.toggle("film", Boolean(id));
    }
    if (el && el.parentElement !== fs.firstElementChild) fs.firstElementChild.appendChild(el);
    cameras.kick();
  }
}
