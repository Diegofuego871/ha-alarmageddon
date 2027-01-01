// Zeilen einer Liste am Greifer umordnen (1.132.0 für die Spalten im Fenster "Ansicht", seit 2.52.0 auch für die Kameras). Während des Ziehens wird nichts
// neu gezeichnet (nichts flackert): die Zeile ist hervorgehoben, eine Linie in der Akzentfarbe zeigt die Stelle; erst beim Loslassen wird umgeordnet.
// Tastatur: Pfeil hoch und runter am Greifer. Die Zuhörer für das Bewegen und Loslassen hängen am Fenster (LEARNINGS), siehe alarmageddon-panel.js.

const EDGE = 56; // so nah am Rand des Fensters rollt die Liste beim Ziehen mit

export class RowSort {
  constructor() {
    this.lists = [];
    this.drag = null;
  }

  // Eine Liste anmelden. `grip` und `row`: Selektoren von Greifer und Zeile (die Zeilen sind Geschwister). `move(grip, from, slot, row)` ordnet um: die Zeile
  // `from` kommt vor die Zeile `slot` (0 bis Anzahl), nie an ihre eigene Stelle. `end()`: nach jedem Ziehen, auch nach einem ohne Wirkung
  add(list) {
    this.lists.push(list);
  }

  _find(ev) {
    for (const list of this.lists) {
      const grip = ev.target?.closest?.(list.grip);
      const row = grip?.closest(list.row);
      if (row?.parentElement) return { list, grip, row, box: row.parentElement };
    }
    return null;
  }

  _rows(d) {
    return [...d.box.querySelectorAll(`:scope > ${d.list.row}`)];
  }

  onPointerDown(ev) {
    if (this.drag || (ev.pointerType === "mouse" && ev.button !== 0)) return false;
    const d = this._find(ev);
    if (!d) return false;
    ev.preventDefault(); // kein Markieren von Text, kein Scrollen der Seite
    const line = d.box.ownerDocument.createElement("i");
    line.className = "ag-col-drop";
    line.hidden = true;
    line.setAttribute("aria-hidden", "true");
    d.box.appendChild(line);
    d.row.classList.add("drag");
    d.box.classList.add("sorting");
    try {
      d.grip.setPointerCapture(ev.pointerId);
    } catch {
      /* ohne Zeigerfang: die Zuhörer am Fenster reichen */
    }
    this.drag = { ...d, line, id: ev.pointerId, y: ev.clientY, from: -1, slot: null, raf: 0 };
    this._place();
    return true;
  }

  onPointerMove(ev) {
    const d = this.drag;
    if (!d || ev.pointerId !== d.id) return;
    d.y = ev.clientY;
    this._place();
    this._scroll();
  }

  // Die Stelle unter dem Zeiger: vor welcher Zeile eingefügt würde (0 bis Anzahl); an der eigenen Stelle gibt es keine Linie
  _place() {
    const d = this.drag;
    const rows = this._rows(d);
    const from = rows.indexOf(d.row);
    let slot = 0;
    for (const r of rows) {
      const b = r.getBoundingClientRect();
      if (d.y > b.top + b.height / 2) slot += 1;
    }
    d.from = from;
    if (slot === from || slot === from + 1) {
      d.slot = null;
      d.line.hidden = true;
      return;
    }
    d.slot = slot;
    const at = slot < rows.length ? rows[slot].offsetTop : rows[rows.length - 1].offsetTop + rows[rows.length - 1].offsetHeight;
    d.line.style.top = `${at}px`;
    d.line.hidden = false;
  }

  // Am Rand des Fensters rollt die Liste mit, solange gezogen wird
  _scroll() {
    const d = this.drag;
    if (!d || d.raf) return;
    const body = d.box.closest(".ag-dlg-body");
    if (!body) return;
    const step = () => {
      d.raf = 0;
      if (this.drag !== d) return;
      const b = body.getBoundingClientRect();
      const speed = d.y < b.top + EDGE ? -Math.ceil((b.top + EDGE - d.y) / 6) : d.y > b.bottom - EDGE ? Math.ceil((d.y - (b.bottom - EDGE)) / 6) : 0;
      if (!speed) return;
      const before = body.scrollTop;
      body.scrollTop = before + Math.max(-18, Math.min(18, speed));
      if (body.scrollTop === before) return;
      this._place();
      d.raf = window.requestAnimationFrame(step);
    };
    d.raf = window.requestAnimationFrame(step);
  }

  onPointerEnd(ev) {
    const d = this.drag;
    if (!d || (ev && ev.pointerId !== undefined && ev.pointerId !== d.id)) return;
    this.drag = null;
    window.cancelAnimationFrame(d.raf);
    try {
      d.grip.releasePointerCapture(d.id);
    } catch {
      /* schon frei */
    }
    d.line.remove();
    d.row.classList.remove("drag");
    d.box.classList.remove("sorting");
    if (ev?.type !== "pointercancel" && d.slot !== null && d.from >= 0) d.list.move(d.grip, d.from, d.slot, d.row);
    d.list.end?.();
  }

  // Tastatur-Ersatz: die Zeile um eine Stelle nach oben oder unten; an den Enden geschieht nichts
  onKeyDown(ev) {
    if (!["ArrowUp", "ArrowDown"].includes(ev.key)) return false;
    const d = this._find(ev);
    if (!d) return false;
    ev.preventDefault();
    const rows = this._rows(d);
    const from = rows.indexOf(d.row);
    const slot = ev.key === "ArrowUp" ? from - 1 : from + 2;
    if (slot >= 0 && slot <= rows.length) d.list.move(d.grip, from, slot, d.row);
    return true;
  }
}
