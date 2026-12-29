// Fenster am Computer verschieben und in der Grösse ändern (2.19.0, Wunsch des Nutzers 2026-12-15: "wie man es von Windows kennt"). Nur mit der
// Maus, nie mit Finger oder Stift, nie am Handy (dort sind die Fenster Vollbild): am Titel greifen und ziehen, an den Rändern und Ecken die Grösse
// ändern. Jedes Fenster öffnet in seiner Standardgrösse; nach dem Schliessen gilt sie wieder, nichts wird gemerkt (Entscheid des Nutzers). Nie über den
// Bildschirmrand hinaus, nie kleiner als MIN. Ein Fenster, das die Person verändert hat, trägt `_agWin`: die Automatik (_fitToContent) lässt es dann.
// Ein Baustein für alle <dialog> des Panels, am host wie seg.js; kein Import.

export const EDGE = 7; // Griffzone an Rand und Ecke in Pixeln
export const MIN = { w: 320, h: 240 }; // kleiner wird kein Fenster
export const MARGIN = 8; // Abstand zum Bildschirmrand

// Was sich als Titel greifen lässt: der Titel mit Kachel (iconTitle), die Kopfzeile der Schritt-Editoren (.ag-sys-top), des Sensor-Blatts, der Listen
// mit Suche, der Sensoransicht und der Protokolle (.ag-sv-head), der Wiedergabe und von "Voreinstellungen anwenden"
const GRAB = "h3.ag-ttl, .ag-dlg-body > h3, .ag-dlg-body > .ag-sys-top, .ag-papply-head, .ag-pop-head, .ag-side-head, .ag-sv-head, .ag-rp-head";
const NOT_GRAB = "button, a, input, select, textarea, label, .ag-seg, [contenteditable]";

// Rand oder Ecke unter dem Zeiger, sonst "" (n, s, e, w, ne, nw, se, sw)
export function edgeAt(rect, x, y, edge = EDGE) {
  const inside = x >= rect.left - edge && x <= rect.right + edge && y >= rect.top - edge && y <= rect.bottom + edge;
  if (!inside) return "";
  const v = y <= rect.top + edge ? "n" : y >= rect.bottom - edge ? "s" : "";
  const h = x <= rect.left + edge ? "w" : x >= rect.right - edge ? "e" : "";
  return v + h;
}

// Neue Lage und Grösse nach dem Ziehen um dx/dy, begrenzt auf den Bildschirm (vw/vh) und auf MIN
export function resized(start, edge, dx, dy, vw, vh, min = MIN) {
  let { left, top, width, height } = start;
  if (edge.includes("e")) width = Math.max(min.w, Math.min(vw - MARGIN - left, width + dx));
  if (edge.includes("s")) height = Math.max(min.h, Math.min(vh - MARGIN - top, height + dy));
  if (edge.includes("w")) {
    const right = left + width;
    left = Math.max(MARGIN, Math.min(right - min.w, left + dx));
    width = right - left;
  }
  if (edge.includes("n")) {
    const bottom = top + height;
    top = Math.max(MARGIN, Math.min(bottom - min.h, top + dy));
    height = bottom - top;
  }
  return { left, top, width, height };
}

export function moved(start, dx, dy, vw, vh) {
  const left = Math.max(MARGIN, Math.min(vw - MARGIN - start.width, start.left + dx));
  const top = Math.max(MARGIN, Math.min(vh - MARGIN - start.height, start.top + dy));
  return { ...start, left, top };
}

const CURSOR = { n: "ns-resize", s: "ns-resize", e: "ew-resize", w: "ew-resize", ne: "nesw-resize", sw: "nesw-resize", nw: "nwse-resize", se: "nwse-resize" };

export function installWindows(host, root) {
  const win = host.ownerDocument.defaultView;
  let drag = null;
  const topDialog = () => {
    const open = [...root.querySelectorAll("dialog.ag-dlg[open]")];
    const dlg = open[open.length - 1] || null;
    return dlg?.classList.contains("ag-fulldlg") ? null : dlg; // Vollbild (2.44.0): weder verschieben noch in der Grösse ändern
  };
  const active = () => !host.hasAttribute("narrow");
  // Die Bildlaufleiste eines Rollbereichs liegt am rechten Rand: dort wird gescrollt, nicht die Grösse geändert
  const onScrollbar = (el, x) => {
    for (let n = el; n && n !== root; n = n.parentElement) {
      if (n.scrollHeight > n.clientHeight && n.offsetWidth > n.clientWidth) {
        const r = n.getBoundingClientRect();
        if (x >= r.right - (n.offsetWidth - n.clientWidth) - 1) return true;
      }
    }
    return false;
  };
  // Was im Fenster nach seiner Grösse zeichnet (Karte des 3D-Fensters, Grafiken), hört auf "resize" des Fensters: nach jeder Änderung der Grösse
  // einmal je Bild auslösen (Meldung des Nutzers 2026-12-15: die Karte blieb verzerrt, bis man scrollte oder zoomte)
  let sizeRaf = 0;
  const announce = () => {
    if (sizeRaf) return;
    sizeRaf = win.requestAnimationFrame(() => { sizeRaf = 0; win.dispatchEvent(new win.Event("resize")); });
  };
  const apply = (dlg, box, sized) => {
    Object.assign(dlg.style, { margin: "0", left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, maxWidth: `${box.width}px`,
      height: `${box.height}px`, maxHeight: `${box.height}px` });
    dlg._agWin = true;
    if (sized) announce();
  };
  const onDown = (ev) => {
    if (ev.pointerType !== "mouse" || ev.button !== 0 || !active()) return;
    const dlg = topDialog();
    if (!dlg) return;
    const path = ev.composedPath();
    if (!path.includes(dlg)) return;
    const rect = dlg.getBoundingClientRect();
    const edge = edgeAt(rect, ev.clientX, ev.clientY);
    const target = path.find((n) => n instanceof win.Element) || null;
    let mode = null;
    if (edge && !onScrollbar(target, ev.clientX)) mode = edge;
    else if (target?.closest?.(GRAB) && !target.closest(NOT_GRAB)) mode = "move";
    if (!mode) return;
    // Beim ersten Griff an einem Fenster gilt seine jetzige Lage (die Automatik hat sie gesetzt)
    const start = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    drag = { dlg, mode, start, x: ev.clientX, y: ev.clientY, id: ev.pointerId, began: false };
    ev.preventDefault();
  };
  const onMove = (ev) => {
    if (drag) {
      if (ev.pointerId !== drag.id) return;
      const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (!drag.began && Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
      if (!drag.began) {
        drag.began = true;
        drag.dlg.classList.add("ag-winmoving");
        host.ownerDocument.body.style.userSelect = "none";
      }
      const box = drag.mode === "move" ? moved(drag.start, dx, dy, win.innerWidth, win.innerHeight) : resized(drag.start, drag.mode, dx, dy, win.innerWidth, win.innerHeight);
      apply(drag.dlg, box, drag.mode !== "move");
      return;
    }
    if (ev.pointerType !== "mouse" || !active()) return;
    const dlg = topDialog();
    if (!dlg) return;
    const edge = edgeAt(dlg.getBoundingClientRect(), ev.clientX, ev.clientY);
    const target = ev.composedPath().find((n) => n instanceof win.Element) || null;
    const cursor = edge && !onScrollbar(target, ev.clientX) ? CURSOR[edge] : (target?.closest?.(GRAB) && !target.closest(NOT_GRAB) && ev.composedPath().includes(dlg) ? "move" : "");
    if (dlg.style.cursor !== cursor) dlg.style.cursor = cursor;
  };
  const onUp = (ev) => {
    if (!drag || ev.pointerId !== drag.id) return;
    drag.dlg.classList.remove("ag-winmoving");
    host.ownerDocument.body.style.userSelect = "";
    if (drag.began && drag.mode !== "move") announce();
    drag = null;
  };
  // Nach dem Schliessen gilt wieder die Standardgrösse (nichts wird gemerkt)
  const onClose = (ev) => {
    const dlg = ev.target;
    if (!(dlg instanceof win.HTMLDialogElement)) return;
    dlg._agWin = false;
    for (const k of ["margin", "left", "top", "width", "maxWidth", "height", "maxHeight", "cursor"]) dlg.style[k] = "";
  };
  root.addEventListener("pointerdown", onDown, true);
  win.addEventListener("pointermove", onMove);
  win.addEventListener("pointerup", onUp);
  win.addEventListener("pointercancel", onUp);
  root.addEventListener("close", onClose, true);
  return {
    stop() {
      root.removeEventListener("pointerdown", onDown, true);
      win.removeEventListener("pointermove", onMove);
      win.removeEventListener("pointerup", onUp);
      win.removeEventListener("pointercancel", onUp);
      root.removeEventListener("close", onClose, true);
      win.cancelAnimationFrame(sizeRaf);
      drag = null;
    },
  };
}
