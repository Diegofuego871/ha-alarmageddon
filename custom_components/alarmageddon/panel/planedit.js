// Plan bearbeiten (1.112.0): Stockwerke anlegen und ordnen, ein Planbild hochladen, Sensoren setzen, Bereiche und Zonen als Rechteck oder freie Form zeichnen.
// Das Fenster (#ag-planedit) arbeitet an einem Entwurf: erst "Speichern" schickt den ganzen Plan an den Server (alarmageddon/save_plans), der ihn
// vollständig prüft. Abbrechen und Escape fragen bei offenen Änderungen. Neben dem Zeigen und Ziehen gibt es das Steuerkreuz: Pfeile, die den
// gewählten Sensor, die gewählte Ecke oder das Fadenkreuz in kleinen Schritten bewegen (Handy: Finger verdecken die Stelle, die man trifft).
// Das Bild bereitet der Browser vor (Format, Grösse) und lädt es mit der Anmeldung von Home Assistant hoch; erst der gespeicherte Plan nennt es.

const V = new URL(import.meta.url).search;
const { ic, esc, txt, fitCtl, iconTitle, steadyText, chapter, matchQuery, searchField, sensorKind, sensorArt, SENSOR_FILTERS, rowIcon, stepsSince } = await import(`./common.js${V}`);
const { inPoly, labelSpot, FLOOR_ICONS, floorIcon } = await import(`./plan.js${V}`);

const W = 1000; // Breite jedes Plans in Einheiten (wie auf dem Server)
const DEFAULT_H = 750;
const STEPS = [1, 5, 20];
// Lage des Planbilds (seit 1.115.0, Grenzen wie auf dem Server: plans.IMAGE_TF_RANGES); Regler enger als die Zahlenfelder
const TF_DEFAULT = { x: 0, y: 0, s: 1000, r: 0 };
const TF_RANGE = { x: [-2000, 2000], y: [-2000, 2000], s: [200, 5000], r: [-1800, 1800] };
const TF_SLIDER = { x: [-1000, 1000], y: [-1000, 1000], s: [200, 3000], r: [-1800, 1800] };
const TF_SCALE = { x: 1, y: 1, s: 10, r: 10 }; // Anzeige = gespeicherter Wert / Faktor (Prozent, Grad, Planeinheiten)
const SNAP = 10; // Raster in Einheiten (1 % der Breite)
// Hilfslinien (1.183.0): so nah (Bildschirmpunkte, bei jedem Zoom gleich) an der Flucht eines anderen Sensors oder Namens rastet das Gezogene ein
const GUIDE_PX = 8;
const UNDO_MAX = 100;
const TAP_PX = 6; // Bewegung auf dem Bildschirm, ab der ein Tippen ein Ziehen ist
const COALESCE_MS = 900; // Pfeile hintereinander am selben Ziel sind ein Schritt für "Rückgängig"
const HOLD_MS = 350; // Pfeil gedrückt halten: nach dieser Zeit wiederholt er
const REPEAT_MS = 60;
const ZOOM_MIN = 0.5; // Zoom der Fläche am Computer (1.114.0): 100 % = der ganze Plan passt in die Fläche
const ZOOM_MAX = 10;
const ZOOM_STEP = 10; // Prozentpunkte je Druck auf + oder −
const SIDE_MIN = 300; // Breite der Seitenleiste am Computer, mit der Maus ziehbar
const SIDE_MAX = 640;
const SIDE_DEFAULT = 420;
const SIDE_KEY = "alarmageddon.planSide";
const MARK_LABELS = ["on", "off"]; // Name eines Sensors auf dem Plan: immer oder nie (wie auf dem Server: plans.MARK_LABELS); ohne Angabe gilt die Ansicht
const LABEL_SIZES = ["s", "m", "l", "xl"]; // Schriftgrösse des Raumnamens (wie auf dem Server: plans.ROOM_SIZES); "m" = Standard
// Symbole der Reiter (1.121.0, Wunsch des Nutzers 2026-12-03): je Schriftgrösse ein "A", das wächst, je Lage der Balken an seiner Stelle im Rahmen
const SIZE_ICON = { s: "sizeS", m: "sizeM", l: "sizeL", xl: "sizeXL" };
const POS_ICON = { center: "posCenter", top: "posTop", bottom: "posBottom", manual: "posManual" };
// Lage des Raumnamens auf dem Plan (wie auf dem Server: plans.ROOM_LABELS); "off" = kein Name. Seit 1.141.0 (Wunsch des Nutzers 2026-12-04) Oben,
// Mitte und Unten in einer Linie, dazu "Manuell": der Name steht an einem frei gezogenen Punkt; "Links" und "Rechts" gibt es nicht mehr
const LABEL_POS = ["top", "center", "bottom", "manual"];
const MAX_SIDE = 2400; // der Browser verkleinert grosse Bilder darauf (Server: höchstens 4096)
// Ein SVG ist gezeichnet, nicht fotografiert: es wird in der Grösse gerastert, die der Server höchstens annimmt (seit 1.178.0, Wunsch des Nutzers
// 2026-12-08: "gestochen scharf"; bis 1.177.0 in seiner eigenen, oft kleinen Grösse). Wird das PNG zu gross, erst kleinere PNG, nie zuerst JPEG (verwischt Linien)
const SVG_SIDES = [4096, 3200, 2400];
const MAX_PIXELS = 12_000_000; // wie MAX_PLAN_PIXELS des Servers
const MAX_BYTES = 3 * 1024 * 1024;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// Namen vergleichen wie der Server (casefold; Review 2026-12-14, PPLAN-12): gross und wieder klein schreibt das scharfe S als "ss", sonst galt
// ein Name im Fenster als frei, den der Server beim Speichern als vergeben ablehnte
const fold = (s) => String(s).toUpperCase().toLowerCase();
// Korrekturen des 3D-Modells: Punkte und Strecken auf dem Bild (Review 2026-12-14, PPLAN-6). Mit einem anderen Planbild passen sie nicht mehr (und
// lagen bei einem flacheren Bild ausserhalb, der Server lehnte das Speichern ab); Schalter, Wandhöhe, Standard, Blickwinkel und "dünne Linien" bleiben.
// Eine Verknüpfung ohne Punkt ("keine Öffnung") hängt nicht am Bild und bleibt
const MODEL_FIXES = ["hide", "kinds", "heights", "walls", "areas", "ops", "flips", "cuts", "scale", "blocks"];
export const hasModelFixes = (model) => Boolean(model && (MODEL_FIXES.some((k) => model[k]) || (model.links || []).some((l) => l.length >= 3)));
export const dropModelFixes = (model) => {
  for (const k of MODEL_FIXES) delete model[k];
  const links = (model.links || []).filter((l) => l.length < 3);
  if (links.length) model.links = links;
  else delete model.links;
};
// Höhe eines Stockwerks aus den Massen des Bildes, genau wie der Server (Python round: halbe Werte zur geraden Zahl, ohne Klemmen; Review 2026-12-14,
// PPLAN-7: Math.round gab bei 2400 × 1806 eine Einheit mehr, ein Sensor auf der untersten Zeile liess das Speichern scheitern)
export const heightOf = (w, h) => {
  const x = (W * h) / w;
  const r = Math.round(x);
  return r - x === 0.5 && r % 2 ? r - 1 : r;
};
// Reiter "wo?" der Sensorliste (1.173.0): Schlüssel, Symbol, Text
const TRAY_PLACES = [["open", "crosshairs", "plNotPlaced"], ["placed", "check", "plPlacedTab"], ["all", "groups", "plAll"]];
const inPlace = (at, place) => place === "all" || (place === "open" ? !at : Boolean(at));
const kindCounts = (items) => items.reduce((m, r) => m.set(r.kind, (m.get(r.kind) || 0) + 1), new Map());
// Ausgeschlossene Sensoren einer Form (1.174.0): liegen darin, gehören aber nicht dazu; ohne Eintrag fehlt das Feld (wie auf dem Server)
const outOf = (room) => (Array.isArray(room?.out) ? room.out : []);
const insideOf = (f, pts) => new Set((f?.marks || []).filter((m) => pts && inPoly([m.x, m.y], pts)).map((m) => m.e));
const setOut = (room, list) => {
  if (list.length) room.out = list;
  else delete room.out;
};
const dropOut = (room, e) => {
  if (outOf(room).includes(e)) setOut(room, outOf(room).filter((x) => x !== e));
};
const pruneOut = (f, room) => {
  if (!room.out) return;
  const inside = insideOf(f, room.pts);
  setOut(room, outOf(room).filter((e) => inside.has(e) && !room.sensors.includes(e)));
};
const clone = (x) => JSON.parse(JSON.stringify(x));
const snapOf = (floors) => JSON.stringify(floors);
const newId = (kind) => `${kind}_${[...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
const rectPts = ([ax, ay], [bx, by]) => [[Math.min(ax, bx), Math.min(ay, by)], [Math.max(ax, bx), Math.min(ay, by)], [Math.max(ax, bx), Math.max(ay, by)], [Math.min(ax, bx), Math.max(ay, by)]];
const areaOf = (pts) => Math.abs(pts.reduce((s, p, i) => s + p[0] * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * p[1], 0));
// Rahmen um die Punkte einer Form
const boxOf = (pts) => {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
};
// Ein gerades Viereck: vier Ecken, die Kanten abwechselnd waagrecht und senkrecht (so erkennt der Editor ein Rechteck aus Plänen bis 1.165.x)
const axisRect = (pts) => {
  if (!Array.isArray(pts) || pts.length !== 4) return false;
  const edge = (i) => {
    const [a, b] = [pts[i], pts[(i + 1) % 4]];
    return a[1] === b[1] && a[0] !== b[0] ? "h" : a[0] === b[0] && a[1] !== b[1] ? "v" : "";
  };
  const e = [0, 1, 2, 3].map(edge);
  return e.every(Boolean) && e[0] !== e[1] && e[1] !== e[2] && e[2] !== e[3];
};
// Die acht Griffe des Rahmens (1.166.0): oben links, oben, oben rechts, rechts, unten rechts, unten, unten links, links; je Griff die Seiten, die er zieht
const FRAME_SIDES = [["l", "t"], ["t"], ["r", "t"], ["r"], ["r", "b"], ["b"], ["l", "b"], ["l"]];
const framePoints = ({ x0, y0, x1, y1 }) => {
  const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
  return [[x0, y0], [mx, y0], [x1, y0], [x1, my], [x1, y1], [mx, y1], [x0, y1], [x0, my]];
};
const CROP_MIN = 60; // Zuschnitt des Planbilds (2.13.0): kleinste Seite, wie MODEL_CROP_MIN im Server
const CROP_HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"]; // in der Reihenfolge von framePoints
const FRAME_MIN = 10; // ein Rahmen wird nie schmaler oder niedriger (Planeinheiten) und klappt nie um
const PLACEABLE = /^(?:binary_sensor|sensor|lock)\./; // seit 1.128.0 auch Messwerte der Anlagen (Wunsch des Nutzers 2026-12-03), seit 1.149.0 Schlösser (reine Anzeige)

// ----- Bild vorbereiten (im Browser) -----

const toBlob = (canvas, type, quality) => new Promise((ok) => canvas.toBlob(ok, type, quality));

async function decode(file) {
  try {
    return await createImageBitmap(file);
  } catch {
    /* SVG und manches andere kennt createImageBitmap nicht: über ein Bild-Element, das nie Skripte ausführt */
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) throw new Error("size");
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// SVG gross rastern: lange Seite der Reihe nach SVG_SIDES (nie über MAX_PIXELS), als PNG; erst wenn keines unter MAX_BYTES bleibt, JPEG
async function svgImage(img, w, h) {
  if (!w || !h) throw { code: "unreadable" };
  const canvas = document.createElement("canvas");
  let last = null;
  for (const side of SVG_SIDES) {
    const scale = Math.min(side / Math.max(w, h), Math.sqrt(MAX_PIXELS / (w * h)));
    const tw = Math.max(64, Math.round(w * scale)), th = Math.max(64, Math.round(h * scale));
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; // transparente Stellen werden weiss (ein Plan ist Papier)
    ctx.fillRect(0, 0, tw, th);
    ctx.drawImage(img, 0, 0, tw, th);
    const blob = await toBlob(canvas, "image/png");
    if (blob && blob.size <= MAX_BYTES) return { blob, w: tw, h: th };
    last = { tw, th };
  }
  const blob = last && (await toBlob(canvas, "image/jpeg", 0.85));
  if (!blob) throw { code: "unreadable" };
  if (blob.size > MAX_BYTES) throw { code: "too_big" };
  return { blob, w: last.tw, h: last.th };
}

// Ergebnis: { blob, w, h }. Wirft { code } mit dem Schlüssel des Fehlertextes (plErr_<code>).
export async function prepareImage(file) {
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name || "")) throw { code: "is_document" };
  let bmp;
  try {
    bmp = await decode(file);
  } catch {
    throw { code: "unreadable" };
  }
  try {
    const w = bmp.width || bmp.naturalWidth;
    const h = bmp.height || bmp.naturalHeight;
    const svg = file.type === "image/svg+xml" || /\.svg$/i.test(file.name || "");
    if (svg) return await svgImage(bmp, w, h);
    if (Math.min(w, h) < 64) throw { code: "too_small" };
    const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
    // PNG und WebP in Ordnung bleiben unverändert; JPEG immer neu (die Drehung aus den Angaben der Kamera wird so eingerechnet: der Server liest die Masse
    // des Rohbildes, der Browser zeigt es gedreht), alles andere (SVG, GIF, BMP) wird PNG
    if ((file.type === "image/png" || file.type === "image/webp") && scale === 1 && file.size <= MAX_BYTES) return { blob: file, w, h };
    let tw = Math.round(w * scale);
    let th = Math.round(h * scale);
    const canvas = document.createElement("canvas");
    const draw = () => {
      canvas.width = tw;
      canvas.height = th;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff"; // transparente Stellen werden weiss (ein Plan ist Papier)
      ctx.fillRect(0, 0, tw, th);
      ctx.drawImage(bmp, 0, 0, tw, th);
    };
    draw();
    const png = file.type !== "image/jpeg" && file.type !== "image/webp";
    let blob = await toBlob(canvas, png ? "image/png" : "image/jpeg", 0.9);
    for (const q of [0.85, 0.75, 0.65]) {
      if (blob && blob.size <= MAX_BYTES) break;
      blob = await toBlob(canvas, "image/jpeg", q);
    }
    while (blob && blob.size > MAX_BYTES && Math.max(tw, th) > 1000) {
      tw = Math.round(tw * 0.8);
      th = Math.round(th * 0.8);
      draw();
      blob = await toBlob(canvas, "image/jpeg", 0.75);
    }
    if (!blob) throw { code: "unreadable" };
    if (blob.size > MAX_BYTES) throw { code: "too_big" };
    return { blob, w: tw, h: th };
  } finally {
    bmp.close?.(); // ImageBitmap sofort freigeben, nicht erst bei der Speicherbereinigung (ein Bild-Element hat kein close)
  }
}

export class PlanEditUi {
  constructor(host) {
    this.host = host;
    this.active = false;
    this.draft = null; // { floors }
    this.base = ""; // Stand des Servers beim Öffnen (Text)
    this.baseRev = 0;
    this.imgs = {}; // hochgeladene Bilder, die noch kein gespeicherter Plan nennt: Kennung -> { w, h, size, url }
    this.floorId = "";
    this.tool = "select";
    this.drawShape = "rect"; // zuletzt gewählte Form beim Zeichnen (1.166.0): "Zeichnen" beginnt wieder mit ihr
    this.modeFor = null; // { id, mode }: von Hand gewählte Art, die gewählte Form zu bearbeiten (1.166.0); gilt nur, solange diese Form gewählt bleibt
    this.sel = null; // { kind: "mark", e } | { kind: "room", id, corner, frame }
    this.pick = null; // Sensor aus der Liste, der mit dem nächsten Tipp gesetzt wird
    this.step = 5;
    this.grid = false;
    this.guides = true; // Hilfslinien beim Ziehen von Sensoren und Namen (1.183.0), Standard an
    this.guideLines = null; // { x, y, refs }: Fluchten in der Lage, wie man sie sieht, solange gezogen wird
    this.drawing = null; // { rect, pts, cur, a }
    this.fdrag = null; // Stockwerk am Greifer ziehen (Fenster "Stockwerke")
    this.undoStack = [];
    this.redoStack = [];
    this.q = "";
    this.rq = ""; // Suche in der Liste "Bereiche und Zonen" (seit 1.176.0, Wunsch des Nutzers 2026-12-08: "gleich wie bei den Sensoren")
    this.place = "open"; // Liste: Reiter "Nicht platziert" (open), "Platziert" (placed) oder "Alle" (all)
    this.align = null; // Vorschlag von "Automatisch ausrichten": { id, pts, base, found, edges }, gilt nur für die gewählte, unveränderte Form
    this._gray = null; // Planbild als Graustufen, je Bild einmal gelesen
    this.found = null; // Vorschläge von "Räume erkennen" (1.180.0): { floorId, image, base, items: [{ pts, at, on, num, name, sensors }], skipped }
    this._finding = false;
    this.kind = "all"; // Liste: nur diese Art (Pillen wie in "Sensoren hinzufügen")
    this._lastPos = new Map(); // Form -> Lage des Namens, bevor er ausgeschaltet wurde
    this.redraw = null; // Raum, dessen Form gerade neu gezeichnet wird (Name und Sensoren bleiben)
    this.cropping = false; // Werkzeug "Zuschneiden" des Planbilds offen (2.13.0)
    this.d3 = false; // Fläche in 3D (2.13.0): Blickwinkel als Standard festlegen wie die Ansicht in 2D
    this._touch = new Map(); // Finger auf der Fläche (Zwei-Finger-Zoom)
    this._pinch = null;
    this.sideTab = "sensors"; // Seitenleiste am Computer: "sensors" | "rooms"
    this.busy = false;
    this.error = "";
    this.conflict = false;
    this.form = null; // Stockwerk anlegen oder ändern
    this.roomForm = null; // Raum anlegen oder ändern
    this.markForm = null; // Anzeigename und Name eines Sensors auf dem Plan
    this.g = null; // laufende Geste (Ziehen)
    this.view = { z: 1, x: 0, y: 0 }; // Ansicht der Fläche am Computer: Zoom und Verschiebung in Pixeln (nie im Plan gespeichert)
    this._viewFloor = "";
    this._space = false; // Leertaste gehalten: Ziehen verschiebt die Fläche
    this._ro = null;
    this.sideW = this._loadSide();
    this._rep = null;
    this._raf = 0;
  }

  // Einzahl und Mehrzahl: "1 Sensor", "3 Sensoren", "1 Raum", "2 Räume"
  _nSensors(n) {
    return this._t(n === 1 ? "plActive1" : "plRoomSensors", { count: n });
  }

  // "2 Bereiche, 3 Zonen" (seit 1.119.0); ohne Formen "0 Zonen"
  _nRooms(rooms) {
    const areas = rooms.filter((r) => r.area).length;
    const zones = rooms.length - areas;
    const parts = [];
    if (areas) parts.push(this._t(areas === 1 ? "plAreas1" : "plAreasN", { count: areas }));
    if (zones || !areas) parts.push(this._t(zones === 1 ? "plZones1" : "plZonesN", { count: zones }));
    return parts.join(", ");
  }

  // Bereiche von Home Assistant zur Auswahl (Kennung und Name, vom Server nach Name sortiert)
  get areas() {
    return this.host._data?.plans?.areas || [];
  }

  _areaName(id) {
    return this.areas.find((a) => a.id === id)?.name || "";
  }

  _t(key, vars) {
    return this.host._t(key, vars);
  }

  get dlg() {
    return this.host._root.getElementById("ag-planedit");
  }

  get plan() {
    return this.host.plan;
  }

  get limits() {
    return this.data.limits || {};
  }

  floor() {
    return this.draft?.floors.find((f) => f.id === this.floorId) || this.draft?.floors[0] || null;
  }

  imgInfo(id) {
    return this.imgs[id] || this.data.images?.[id] || null;
  }

  dirty() {
    return this.active && Boolean(this.draft) && snapOf(this.draft.floors) !== this.base;
  }

  // Zahl der Änderungen: die Schritte seit dem Öffnen, die "Rückgängig" kennt (ein Pfeil, den man hält, ist ein Schritt)
  changes() {
    return this.dirty() ? Math.max(1, this.undoStack.length) : 0;
  }

  // ----- Öffnen, Schliessen -----

  // Der Plan der Anlage, die der Editor bearbeitet (seit 1.137.0 je Anlage; beim Öffnen gemerkt)
  get data() {
    return this.plan.dataOf(this.entry ?? this.host._sel);
  }

  open() {
    this._keepBaseFor = null; // "Ansicht als Standard festlegen" beginnt ausgegraut (_paintKeep)
    this.entry = this.host._sel;
    const data = this.data;
    this.draft = { floors: clone(data.floors) };
    this.base = snapOf(this.draft.floors);
    this.baseRev = data.rev;
    this.imgs = {};
    this.floorId = this.plan.current()?.id || this.draft.floors[0]?.id || "";
    this.tool = "select";
    this.sel = null;
    this.pick = null;
    this.drawing = null;
    // "Neu zeichnen" und die Art des Bearbeitens gehören zum vorigen Öffnen (Review 2026-12-14, PPLAN-3): sonst fehlte die Form nach dem Wiederöffnen,
    // und ein neues Zeichnen ersetzte sie
    this.redraw = null;
    this.modeFor = null;
    this.cropping = false;
    this.d3 = false;
    this.undoStack = [];
    this.redoStack = [];
    this.q = "";
    this.rq = "";
    this.place = "open";
    this.kind = "all";
    this.align = null;
    this._gray = null;
    this.found = null;
    this._finding = false;
    this.sideTab = "sensors";
    this.busy = false;
    this.error = "";
    this.conflict = false;
    this.form = null;
    this.roomForm = null;
    this.active = true;
    const dlg = this.dlg;
    if (!dlg._plBound) {
      dlg._plBound = true;
      dlg.addEventListener("close", () => this._closed());
    }
    this.host._lastHtml.delete(dlg);
    this.render();
    dlg.showModal();
    // Am Computer so breit wie der Inhalt des Panels dahinter (1.181.0, Wunsch des Nutzers 2026-12-08); folgt der Fenstergrösse
    this.host._fitToContent(dlg);
    if (!dlg._plFit) {
      dlg._plFit = true;
      window.addEventListener("resize", () => { if (dlg.open) this.host._fitToContent(dlg); }, { signal: this.host._life?.signal });
    }
    if (!this.draft.floors.length) this.openFloorForm(null);
  }

  close() {
    for (const id of ["ag-plroom", "ag-plfloor", "ag-plfloors", "ag-plmark"]) this.host._closeDialog(id);
    this.host._closeDialog("ag-planedit");
  }

  _closed() {
    // Der Browser schickt "close" erst nach dem Schliessen: wurde das Fenster inzwischen wieder geöffnet (Bearbeiten gleich nach dem Speichern),
    // gehört das Ereignis zum vorigen Öffnen und darf den neuen Editor nicht abschalten (sonst war er offen, reagierte aber auf nichts mehr)
    if (this.dlg?.open) return;
    this._stopRepeat();
    cancelAnimationFrame(this._raf);
    this.active = false;
    this.draft = null;
    this.g = null;
    this.drawing = null;
    this.sel = null;
    this.pick = null;
    this.imgs = {};
    // Nichts Grosses festhalten, bis man den Editor wieder öffnet (Review PERF-39): Graubild, Vorschläge und die Schnappschüsse für "Rückgängig"
    this._gray = null;
    this.found = null;
    this.align = null;
    this.undoStack = [];
    this.redoStack = [];
    this.host._lastHtml.delete(this.dlg);
    this.plan.gc();
    this.host._renderList?.();
  }

  // Escape: zuerst das Zeichnen eines Raumes oder die Auswahl beenden, dann erst das Fenster (true = verbraucht)
  onEscape() {
    if (this.drawing) {
      this.drawing = null;
      this.render();
      return true;
    }
    if (this.sel || this.pick) {
      this.sel = null;
      this.pick = null;
      this.render();
      return true;
    }
    return false;
  }

  // Neue Daten vom Server (1.91.0): ein unberührter Entwurf folgt ihnen, ein veränderter meldet den Konflikt (der Server lehnt das Speichern ohnehin ab)
  onData() {
    // Während des Speicherns warten (2.40.0): die neue Revision ist meist die eigene, und ein inzwischen zurückgenommener Entwurf gälte als unberührt
    if (!this.active || this.busy) return;
    const now = this.data;
    if (now.rev === this.baseRev) return;
    if (!this.dirty()) {
      this._rebase();
      this.render();
    } else if (!this.conflict) {
      this.conflict = true;
      this.renderFoot();
    }
  }

  _rebase() {
    const now = this.data;
    this.draft = { floors: clone(now.floors) };
    this.base = snapOf(this.draft.floors);
    this.baseRev = now.rev;
    this.undoStack = [];
    this.redoStack = [];
    this.conflict = false;
    this._fixSel();
  }

  _fixSel() {
    const f = this.floor();
    if (f && this.floorId !== f.id) this.floorId = f.id;
    if (!f) this.floorId = "";
    if (this.sel?.kind === "mark" && !f?.marks.some((m) => m.e === this.sel.e)) this.sel = null;
    if (this.sel?.kind === "room") {
      const room = f?.rooms.find((r) => r.id === this.sel.id);
      if (!room) this.sel = null;
      else if (this.sel.corner !== null && this.sel.corner >= room.pts.length) this.sel.corner = null;
    }
  }

  // ----- Änderungen am Entwurf -----

  _pushUndo(before) {
    if (before === snapOf(this.draft.floors)) return;
    this.undoStack.push(before);
    if (this.undoStack.length > UNDO_MAX) this.undoStack.shift();
    this.redoStack = [];
  }

  // Stand des Entwurfs mit seinen Schritten, und zurück dorthin (2.40.0, Review LOG-51: das 3D-Fenster nimmt seinen Schritt zurück, wenn das Speichern
  // scheitert). Nur, wenn seither nichts anderes dazukam: nie fällt eine fremde Änderung mit
  stand() {
    return { draft: this.draft, floors: snapOf(this.draft.floors), undo: [...this.undoStack], redo: [...this.redoStack] };
  }

  backTo(before, after) {
    if (!this.draft || this.draft !== after.draft || before.floors === after.floors || snapOf(this.draft.floors) !== after.floors) return false;
    this.draft.floors = JSON.parse(before.floors);
    this.undoStack = before.undo;
    this.redoStack = before.redo;
    this._fixSel();
    this.render();
    return true;
  }

  // ----- Zuschnitt des Planbilds (2.13.0, Wunsch und Entscheide des Nutzers 2026-12-12) -----
  // Der Zuschnitt liegt auf dem Bild (wie der des 3D-Modells); die Ansicht zeigt nur ihn, der Editor immer den ganzen Plan, ausserhalb abgedunkelt.

  // Der Zuschnitt des Stockwerks, sonst der ganze Plan
  _cropOf(f) {
    return f?.image && Array.isArray(f.crop) ? f.crop : [0, 0, W, f?.h || DEFAULT_H];
  }

  // Ziehen: dieselben Regeln wie im Fenster "3D-Modell bearbeiten" (nie kleiner als CROP_MIN, nie über den Plan hinaus, nie umgeklappt)
  _cropDrag(g, pt) {
    const f = this.floor();
    if (!f) return;
    const H = f.h;
    const { h, box0, pt0 } = g.crop;
    let b = [...box0];
    const dx = pt[0] - pt0[0], dy = pt[1] - pt0[1];
    if (h === "move") {
      const w = b[2] - b[0], d = b[3] - b[1];
      const x0 = clamp(b[0] + dx, 0, W - w), y0 = clamp(b[1] + dy, 0, H - d);
      b = [x0, y0, x0 + w, y0 + d];
    } else if (h === "new") {
      const a = [clamp(pt0[0], 0, W), clamp(pt0[1], 0, H)], c = [clamp(pt[0], 0, W), clamp(pt[1], 0, H)];
      b = [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[0], c[0]), Math.max(a[1], c[1])];
      if (b[2] - b[0] < CROP_MIN) { if (b[0] + CROP_MIN <= W) b[2] = b[0] + CROP_MIN; else b[0] = b[2] - CROP_MIN; }
      if (b[3] - b[1] < CROP_MIN) { if (b[1] + CROP_MIN <= H) b[3] = b[1] + CROP_MIN; else b[1] = b[3] - CROP_MIN; }
    } else {
      if (h.includes("w")) b[0] = clamp(b[0] + dx, 0, b[2] - CROP_MIN);
      if (h.includes("e")) b[2] = clamp(b[2] + dx, b[0] + CROP_MIN, W);
      if (h.includes("n")) b[1] = clamp(b[1] + dy, 0, b[3] - CROP_MIN);
      if (h.includes("s")) b[3] = clamp(b[3] + dy, b[1] + CROP_MIN, H);
    }
    f.crop = b.map((v) => Math.round(v));
    this.renderStage();
  }

  // Loslassen: ein Schritt für "Rückgängig"; Abbrechen stellt den Stand vor der Geste wieder her
  _cropEnd(g, cancel) {
    if (cancel) {
      this.draft.floors = JSON.parse(g.before);
      this.render();
      return;
    }
    const f = this.floor();
    if (f) this._normCrop(f, JSON.parse(g.before).find((x) => x.id === f.id)?.crop || null);
    this._pushUndo(g.before);
    this.render();
  }

  // Stand nach einer Änderung: der ganze Plan ist kein Zuschnitt; das 3D-Modell bleibt darin (wie plans.fit_model_crop im Server); ein neuer
  // Rahmen macht die Standardansicht ungültig (sie bezieht sich auf den Rahmen), gemerkte Ansichten der Geräte fallen über viewSig weg
  _normCrop(f, before) {
    const c = f.crop;
    if (!f.image || !Array.isArray(c) || (c[0] <= 0 && c[1] <= 0 && c[2] >= W && c[3] >= f.h)) delete f.crop;
    const mc = f.model?.crop;
    if (mc && f.crop) {
      const b = [Math.max(mc[0], f.crop[0]), Math.max(mc[1], f.crop[1]), Math.min(mc[2], f.crop[2]), Math.min(mc[3], f.crop[3])];
      if (b[2] - b[0] < CROP_MIN || b[3] - b[1] < CROP_MIN || JSON.stringify(b) === JSON.stringify(f.crop)) delete f.model.crop;
      else f.model.crop = b;
    }
    if (JSON.stringify(f.crop || null) !== JSON.stringify(before || null)) delete f.view;
  }

  // Sensoren auf dem Stockwerk, die ausserhalb des Zuschnitts liegen: die Ansicht zeigt sie nicht (sie bleiben gespeichert)
  _cropOutside(f) {
    if (!f?.image || !Array.isArray(f.crop)) return [];
    const [x0, y0, x1, y1] = f.crop;
    return f.marks.filter((m) => m.x < x0 || m.x > x1 || m.y < y0 || m.y > y1);
  }

  // Eine Änderung mit einem Schritt für "Rückgängig"
  _edit(fn) {
    const before = snapOf(this.draft.floors);
    fn();
    this._pushUndo(before);
    this._fixSel();
  }

  undo() {
    if (!this.undoStack.length) return;
    this._nudgeKey = null; // der nächste Pfeil ist ein eigener Schritt (Review LOG-60): seiner ist gerade zurückgenommen
    this.redoStack.push(snapOf(this.draft.floors));
    this.draft.floors = JSON.parse(this.undoStack.pop());
    this._fixSel();
    this.render();
  }

  redo() {
    if (!this.redoStack.length) return;
    this._nudgeKey = null;
    this.undoStack.push(snapOf(this.draft.floors));
    this.draft.floors = JSON.parse(this.redoStack.pop());
    this._fixSel();
    this.render();
  }

  _placed(e) {
    for (const f of this.draft.floors) if (f.marks.some((m) => m.e === e)) return f;
    return null;
  }

  _markCount() {
    return this.draft.floors.reduce((n, f) => n + f.marks.length, 0);
  }

  // Sensor auf dieses Stockwerk setzen; stand er woanders, zieht er um (jeder Sensor steht höchstens einmal auf dem Plan)
  _placeMark(e, x, y) {
    const f = this.floor();
    if (!this._placed(e) && this._markCount() >= (this.limits.marks || 400)) {
      this.host._toast(this._t("plErr_limit_reached"));
      return false;
    }
    for (const fl of this.draft.floors) fl.marks = fl.marks.filter((m) => m.e !== e);
    // Ein Sensor mit Anzeigenamen bringt ihn auf den Plan mit (1.126.0): es ist überall derselbe
    const alias = this.host._alias(e);
    f.marks.push({ e, x: clamp(x, 0, W), y: clamp(y, 0, f.h), ...(alias ? { name: alias } : {}) });
    return true;
  }

  // Ein Sensor, der in einer Form steht, gehört zu ihr (seit 1.118.0, Wunsch des Nutzers 2026-12-02): beim Platzieren und Verschieben,
  // gleich ob Sensor oder Form zuerst da war. Seit 1.119.0 (Entscheid des Nutzers 2026-12-03) gehört er zu jeder Form, in der er liegt
  // (eine Zone im Bereich: zu beiden; welche heller leuchtet, entscheidet die Ansicht); aus Formen, in denen er nicht liegt, fällt er weg.
  // Steht er in keiner Form, bleibt seine Zuordnung, wie sie ist (von Hand im Fenster gewählt).
  _adopt(f, e) {
    const m = f?.marks.find((x) => x.e === e);
    if (!m) return;
    const inside = new Set(f.rooms.filter((r) => inPoly([m.x, m.y], r.pts)));
    // Liegt er nirgends mehr darin, zählt er auch nirgends mehr als ausgeschlossen (1.174.0)
    for (const fl of this.draft.floors) for (const r of fl.rooms) if (!inside.has(r)) dropOut(r, e);
    if (!inside.size) return;
    // Ein ausgeschlossener Sensor bleibt draussen, auch wenn man ihn selbst hineinzieht (Entscheid des Nutzers 2026-12-08); zurück nur von Hand
    for (const room of inside) if (!outOf(room).includes(e) && !room.sensors.includes(e) && room.sensors.length < (this.limits.room_sensors || 100)) room.sensors.push(e);
    for (const fl of this.draft.floors) for (const r of fl.rooms) if (!inside.has(r)) r.sensors = r.sensors.filter((x) => x !== e);
  }

  // Eine Form, die über Sensoren gezogen, vergrössert oder neu gezeichnet wird, nimmt sie auf (seit 1.120.0, Wunsch des Nutzers 2026-12-03:
  // "sollte die Sensoren automatisch in dieser Zone erscheinen"): im selben Rückgängig-Schritt, schon im Entwurf zu sehen. Sensoren, die
  // danach ausserhalb liegen, bleiben zugeordnet (sie können von Hand gewählt sein)
  // Seit 1.174.0 (Frage und Entscheid des Nutzers 2026-12-08, Mockups "zone-ausschluss-v1"/"-v2"): von Hand ausgeschlossene Sensoren (`room.out`)
  // nimmt sie nie wieder auf; einer, der danach ausserhalb liegt, fällt aus der Liste (wie auf dem Server, plans.validate_floors)
  _adoptInto(f, room) {
    if (!f || !room) return;
    const out = outOf(room);
    for (const m of f.marks) {
      if (room.sensors.includes(m.e) || out.includes(m.e) || !inPoly([m.x, m.y], room.pts)) continue;
      if (room.sensors.length >= (this.limits.room_sensors || 100)) break;
      room.sensors.push(m.e);
    }
    pruneOut(f, room);
  }

  // Rückfrage wie überall beim Löschen und Entfernen (1.165.0, Meldung des Nutzers 2026-12-06: im Plan-Editor fehlte sie); weg ist er erst mit "Speichern"
  async _askRemoveMark(e) {
    const ok = await this.host._confirm(this._t("plRemoveMarkTitle"), this._t("plRemoveMarkText", { name: this._name(e) || e }), this._t("remove"), true);
    if (ok) this._removeMark(e);
  }

  _removeMark(e) {
    this._edit(() => {
      for (const fl of this.draft.floors) {
        fl.marks = fl.marks.filter((m) => m.e !== e);
        for (const r of fl.rooms) dropOut(r, e);
      }
    });
    this.sel = null;
    this.render();
  }

  // ----- Ansicht der Fläche am Computer (1.114.0): Zoom und Verschieben, nie im Plan gespeichert -----

  _loadSide() {
    try {
      const v = Number(localStorage.getItem(SIDE_KEY));
      return Number.isFinite(v) && v >= SIDE_MIN && v <= SIDE_MAX ? Math.round(v) : SIDE_DEFAULT;
    } catch {
      return SIDE_DEFAULT; // ohne Speicher des Browsers bleibt es beim Standard
    }
  }

  _saveSide() {
    try {
      localStorage.setItem(SIDE_KEY, String(this.sideW));
    } catch {
      /* nur eine Annehmlichkeit */
    }
  }

  // Dieselbe Zeile wie unter dem Plan der Übersicht (1.185.0, Mockup plan-steuerung-v1): links die Zoom-Leiste, rechts "Ansicht als Standard festlegen"
  // (am Handy kurz; passt auch das nicht, nur das Symbol, fitCtl). Das Schloss gibt es hier nicht.
  _zoomHtml() {
    const t = (k) => esc(this._t(k));
    const short = this.host.hasAttribute("narrow");
    const f = this.floor();
    const target = this._keepTarget(f);
    const here = [this.view.z, this.view.x, this.view.y].map((n) => Math.round(n * 100)).join();
    const off = target === undefined || this._keepBaseFor !== f?.id || here === this._keepBase || JSON.stringify(f?.view || null) === JSON.stringify(target);
    // 2D | 3D (2.13.0, Wunsch des Nutzers 2026-12-12: "den Blickwinkel ausserhalb des 3D-Editors festlegen ... genau gleich wie beim 2D-Plan an gleicher
    // Stelle"): in 3D steht statt der Zoom-Leiste nur der Knopf; er legt Blickwinkel und Zoom als Standard des Stockwerks fest
    const dim = this._can3d(f)
      ? `<div class="ag-pl-ctl3d"><div class="ag-seg small ag-pl-dim" role="tablist" data-seg="pedim" aria-label="${t("pl3dMode")}">${[["2d", "map2d", "pl2d"], ["3d", "cube", "pl3d"]].map(([v, icon, label]) => `<button role="tab" data-pe="dim" data-v="${v}" class="${(v === "3d") === this.d3 ? "on" : ""}" aria-selected="${(v === "3d") === this.d3}">${ic(icon, 18)}<span>${t(label)}</span></button>`).join("")}</div></div>`
      : "";
    if (this.d3 && this._can3d(f)) {
      return `${dim}<div class="ag-pl-ctl"><span class="ag-grow"></span><span class="ag-pl-ctlbtns"><button class="ag-btn ag-toolbtn ag-pl-ctlbtn ag-pl-keep" data-pe="view-keep3d" data-fit title="${t("pl3dKeepTip")}" aria-label="${t("plViewKeepAll")}"${this._keep3dOff(f) ? " disabled" : ""}>${ic("viewSave", 18)}<span>${t(short ? "plViewKeepAllShort" : "plViewKeepAll")}</span></button></span></div><div class="ag-pl-vphint">${t("pl3dKeepHint")}</div>`;
    }
    return `${dim}<div class="ag-pl-ctl"><div class="ag-pl-zoom" data-pe-zoom role="group" aria-label="${t("plZoom")}"><span class="ag-pl-zoomctl"><button class="ag-iconbtn" data-pe="zoom-out" title="${t("plZoomOut")}" aria-label="${t("plZoomOut")}">${ic("minus", 20)}</button>
      <label class="ag-pl-zoomin" title="${t("plZoomValue")}"><input type="text" inputmode="numeric" maxlength="4" autocomplete="off" data-pe="zoom-value" data-pe-part="zoomlabel" value="${Math.round(this.view.z * 100)}" aria-label="${t("plZoomValue")}"><span>%</span></label><button class="ag-iconbtn" data-pe="zoom-in" title="${t("plZoomIn")}" aria-label="${t("plZoomIn")}">${ic("plus", 20)}</button>
      <button class="ag-iconbtn" data-pe="zoom-fit" title="${t("plZoomFit")}" aria-label="${t("plZoomFit")}">${ic("fit", 20)}</button></span></div>
      <span class="ag-pl-ctlbtns"><button class="ag-btn ag-toolbtn ag-pl-ctlbtn ag-pl-keep" data-pe="view-keep" data-fit title="${t("plViewKeepAllTip")}" aria-label="${t("plViewKeepAll")}"${off ? " disabled" : ""}>${ic("viewSave", 18)}<span>${t(short ? "plViewKeepAllShort" : "plViewKeepAll")}</span></button></span></div><div class="ag-pl-vphint">${t("plZoomHint")}</div>`;
  }

  // Die Grösse und Lage der Fläche in der Ansicht: 100 % = der ganze Plan passt hinein; das Bild und alles darauf folgt (alles steht in Prozent)
  _applyView() {
    const vp = this.dlg?.querySelector("[data-pe-vp]");
    const stage = vp?.querySelector("[data-pe-stage]");
    const f = this.floor();
    if (!vp || !stage || !f) return;
    if (this._viewFloor !== f.id) {
      this.view = { z: 1, x: 0, y: 0 };
      this._viewFloor = f.id;
      // Der Editor beginnt mit dem Ausschnitt der Ansicht (des Plans oder auf diesem Gerät gemerkt); er zeigt immer den ganzen Plan, ein Zuschnitt
      // des Planbilds (2.13.0) wird umgerechnet
      const start = this.plan.constructor.viewFromCrop(f, this.plan.viewOf(f));
      this._viewInit = this.plan.constructor.viewIsDefault(start) ? null : start;
    }
    // Ändert sich die Grösse der Fläche (Fenster, Trenner), neu einpassen
    if (typeof ResizeObserver !== "undefined" && this._roEl !== vp) {
      this._ro?.disconnect();
      this._ro = new ResizeObserver(() => {
        this._applyView();
        fitCtl(this.dlg); // Zeile unter der Fläche: Text nur, wenn er passt (1.185.0)
      });
      this._ro.observe(vp);
      this._roEl = vp;
    }
    // Mausrad auf der Fläche: Zoom. Der Zuhörer hängt am Element selbst und ist nicht passiv (am Shadow-Root erkennt ihn der Browser nicht
    // zuverlässig als Handler, und die Seite würde mitrollen)
    if (!vp.__agWheel) {
      vp.__agWheel = true;
      vp.addEventListener("wheel", (ev) => this.onWheel(ev), { passive: false });
    }
    const vw = vp.clientWidth;
    const vh = vp.clientHeight;
    if (!vw || !vh) return;
    const narrow = this.host.hasAttribute("narrow");
    const pad = narrow ? 3 : 16;
    // Auf dem Handy (seit 1.116.0, Meldung des Nutzers 2026-12-02: "ich kann nicht scrollen, wenn ich auf den Plan tippe"): mit dem Werkzeug
    // "Verschieben" und ohne Zoom scrollt ein Wischen auf dem Plan die Seite; Sensoren, Griffe und der gewählte Raum bleiben ziehbar (CSS)
    vp.classList.toggle("scrolly", narrow && this.tool === "select" && !this.drawing && !this.cropping && this.view.z <= 1.001); // beim Zuschneiden gehört der Finger dem Rahmen
    const fit = Math.max(60, Math.min(vw - pad * 2, ((vh - pad * 2) * W) / f.h));
    this._fit = fit;
    if (this._viewInit) {
      const i = this._viewInit;
      this._viewInit = null;
      this.view = { z: clamp(i.z, ZOOM_MIN, ZOOM_MAX), x: (i.x + i.z / 2 - 0.5) * fit, y: ((i.y + i.z / 2 - 0.5) * fit * f.h) / W };
    }
    const w = fit * this.view.z;
    const h = (w * f.h) / W;
    // Der Plan bleibt immer zum Teil sichtbar: er lässt sich nie ganz aus der Fläche schieben
    const lim = (size, room) => Math.max(0, (size + room) / 2 - 80);
    this.view.x = clamp(this.view.x, -lim(w, vw), lim(w, vw));
    this.view.y = clamp(this.view.y, -lim(h, vh), lim(h, vh));
    stage.style.setProperty("width", `${w}px`);
    stage.style.setProperty("height", `${h}px`);
    stage.style.setProperty("left", `${(vw - w) / 2 + this.view.x}px`);
    stage.style.setProperty("top", `${(vh - h) / 2 + this.view.y}px`);
    stage.style.setProperty("--pl-mz", this.plan.constructor.markZoom(this.view.z).toFixed(4)); // Sensoren wachsen gedämpft mit, wie in der Ansicht
    const label = this.dlg.querySelector("[data-pe-part=zoomlabel]");
    // Solange jemand im Feld tippt, bleibt stehen, was er tippt
    if (label && !label.matches(":focus")) label.value = String(Math.round(this.view.z * 100));
    this._paintKeep();
  }

  // Zoom als Zahl (1.133.0, Wunsch des Nutzers): das Feld nimmt ganze Prozent an, alles andere stellt den Stand von jetzt wieder her
  _zoomTo(percent) {
    const p = Number(percent);
    if (Number.isFinite(p) && p > 0) this._zoomAt(clamp(Math.round(p) / 100, ZOOM_MIN, ZOOM_MAX) / this.view.z);
    const label = this.dlg?.querySelector("[data-pe-part=zoomlabel]");
    if (label) label.value = String(Math.round(this.view.z * 100));
  }

  // + und −: zur nächsten Zehnerstufe (56 % → 60 % → 70 %; bis 1.132.x je 25 %, das war zu grob)
  _zoomStep(dir) {
    const p = Math.round(this.view.z * 100);
    this._zoomTo(dir > 0 ? (Math.floor(p / ZOOM_STEP) + 1) * ZOOM_STEP : (Math.ceil(p / ZOOM_STEP) - 1) * ZOOM_STEP);
  }

  // Zoom um einen Punkt (Mauszeiger oder Mitte der Fläche): der Punkt unter dem Zeiger bleibt, wo er ist
  _zoomAt(factor, cx, cy) {
    const vp = this.dlg?.querySelector("[data-pe-vp]");
    const stage = vp?.querySelector("[data-pe-stage]");
    if (!vp || !stage) return;
    const r = vp.getBoundingClientRect();
    const sr = stage.getBoundingClientRect();
    const px = (cx ?? r.left + r.width / 2) - r.left;
    const py = (cy ?? r.top + r.height / 2) - r.top;
    const z0 = this.view.z;
    const z1 = clamp(z0 * factor, ZOOM_MIN, ZOOM_MAX);
    if (z1 === z0) return;
    const k = z1 / z0;
    const u = (px - (sr.left - r.left)) / sr.width;
    const v = (py - (sr.top - r.top)) / sr.height;
    const w1 = sr.width * k;
    const h1 = sr.height * k;
    this.view.z = z1;
    this.view.x = px - u * w1 - (r.width - w1) / 2;
    this.view.y = py - v * h1 - (r.height - h1) / 2;
    this._applyView();
  }

  // Der Ausschnitt der Fläche als Ansicht des Stockwerks (in Tausendsteln, wie gespeichert); null = der ganze Plan
  _keepTarget(f) {
    const fit = this._fit;
    if (!f || !fit) return undefined;
    const z = this.view.z;
    // Gespeichert wird im Rahmen der Ansicht: mit Zuschnitt des Planbilds (2.13.0) umgerechnet
    const v = this.plan._clampView(this.plan.constructor.viewToCrop(f, { z, x: 0.5 - z / 2 + this.view.x / fit, y: 0.5 - z / 2 + this.view.y / ((fit * f.h) / W) }));
    const view = { z: Math.round(v.z * 1000), x: Math.round(v.x * 1000), y: Math.round(v.y * 1000) };
    return view.z === 1000 && view.x === 0 && view.y === 0 ? null : view;
  }

  // "Ansicht als Standard festlegen" ist ausgegraut, bis man den Plan im Editor verschiebt oder zoomt (1.185.1, Wunsch des Nutzers 2026-12-08: "ausgrauen bis
  // zum Zeitpunkt, wo man es schiebt, und dann beginnt sie drückbar zu werden", wie "Ansicht auf diesem Gerät speichern" in der Übersicht); gemalt bei jedem
  // Zoomen und Verschieben
  _paintKeep() {
    const btn = this.dlg?.querySelector("[data-pe=view-keep]");
    if (!btn) return;
    const f = this.floor();
    const target = this._keepTarget(f);
    if (target === undefined) return;
    // Ausgangspunkt: der Ausschnitt beim Öffnen des Editors, beim Wechsel des Stockwerks und nach dem Festlegen (auch eine auf diesem Gerät gemerkte Ansicht)
    // (gemessen am Ausschnitt selbst, nicht an seinem Wert im Plan: eine andere Grösse des Fensters verschiebt nichts)
    const here = [this.view.z, this.view.x, this.view.y].map((n) => Math.round(n * 100)).join();
    if (this._keepBaseFor !== f.id) {
      this._keepBaseFor = f.id;
      this._keepBase = here;
    }
    const off = here === this._keepBase || JSON.stringify(f.view || null) === JSON.stringify(target);
    if (btn.disabled !== off) btn.disabled = off;
  }

  // "Ansicht fixieren" im Editor: der Ausschnitt, den man hier mit Zoom und Verschieben eingestellt hat, wird zur Ansicht dieses Stockwerks.
  // Seit 1.119.0 (Wunsch des Nutzers 2026-12-03) für alle Geräte und Nutzer: er steht im Plan (`view`, Promille), ist ein Schritt des Entwurfs
  // (Rückgängig, zählt als Änderung) und gilt nach "Speichern". Was dieses Gerät mit dem Schloss selbst gemerkt hatte, fällt weg.
  keepView() {
    const f = this.floor();
    const target = this._keepTarget(f);
    if (target === undefined) return;
    const plain = target === null;
    const view = target;
    if (JSON.stringify(f.view || null) !== JSON.stringify(plain ? null : view)) {
      this._edit(() => {
        if (plain) delete f.view;
        else f.view = view;
      });
    }
    delete this.plan.views[f.id];
    this.plan._saveViews();
    this._keepBaseFor = f.id;
    this._keepBase = [this.view.z, this.view.x, this.view.y].map((n) => Math.round(n * 100)).join();
    this.render();
    this.host._toast(this._t("plViewKeptAll"));
  }

  _zoomFit() {
    this.view = { z: 1, x: 0, y: 0 };
    this._applyView();
  }

  onWheel(ev) {
    if (!this.active || !this.dlg?.open || !ev.target?.closest?.("[data-pe-vp]")) return;
    // Zoom nur mit Strg (oder Cmd, oder Pinch am Trackpad, der als Strg ankommt): ein Mausrad ohne Taste scrollt wie überall die Seite
    // (Meldung des Nutzers 2026-12-02: beim Runterscrollen zoomte der Plan ungewollt)
    if (!ev.ctrlKey && !ev.metaKey) return;
    ev.preventDefault();
    this._zoomAt(Math.exp(-ev.deltaY * (ev.deltaMode === 1 ? 0.05 : 0.01)), ev.clientX, ev.clientY);
  }

  // ----- Koordinaten -----

  // Die Fläche wird beim Zeichnen neu aufgebaut (die Seitenleiste ändert sich): immer die aktuelle fragen, nie das Element vom Beginn der Geste
  _at(ev) {
    const stage = this.dlg.querySelector("[data-pe-stage]");
    const r = stage.getBoundingClientRect();
    const f = this.floor();
    // Stelle der Fläche -> Stelle des Plans: der Inhalt kann verschoben, gezoomt und gedreht sein (Lage des Planbilds, 1.117.0)
    const [x, y] = this.host.plan.constructor.tfMap(f.tf, f.h).inv([((ev.clientX - r.left) / r.width) * W, ((ev.clientY - r.top) / r.height) * f.h]);
    return [clamp(Math.round(x), 0, W), clamp(Math.round(y), 0, f.h)];
  }

  _snap([x, y]) {
    if (!this.grid) return [x, y];
    const f = this.floor();
    return [clamp(Math.round(x / SNAP) * SNAP, 0, W), clamp(Math.round(y / SNAP) * SNAP, 0, f.h)];
  }

  // Hilfslinien (1.183.0, Wunsch und Entscheid des Nutzers 2026-12-08, Mockup `hilfslinien-v1`, Variante B: "so wie in PowerPoint", "das gleich auch bei
  // anderen Elementen wie wenn man den Raumnamen manuell platziert"): liegt die Mitte eines gezogenen Sensors oder Namens waagrecht oder senkrecht nahe
  // (GUIDE_PX) an der Mitte eines anderen Sensors oder Namens dieses Stockwerks, rastet sie dort ein; beide Richtungen für sich. Gerechnet wird in der
  // Lage, wie man sie sieht (auch bei gedrehtem Planbild), das Raster gilt für die Richtung ohne Flucht. Alt beim Ziehen (Mac: Wahltaste) oder der
  // Schalter "Hilfslinien" schalten es ab. Gibt den Punkt im Plan zurück, ganze Zahlen wie immer; merkt die Linien für die Zeichnung (guideLines).
  _guided(f, p, self, ev) {
    this.guideLines = null;
    const pg = this._snap(p);
    const stage = this.dlg?.querySelector("[data-pe-stage]");
    const sw = stage?.getBoundingClientRect().width;
    if (!this.guides || ev?.altKey || !sw) return pg;
    const tf = this.plan.constructor.tfMap(f.tf, f.h);
    const tol = (GUIDE_PX * W) / sw;
    const [dx, dy] = tf.fwd(p);
    const refs = [];
    for (const m of f.marks) if (m.e !== self.e) refs.push({ at: tf.fwd([m.x, m.y]), e: m.e });
    for (const r of f.rooms) {
      if (r.label === "off" || r.id === self.room || r.id === this.redraw) continue;
      const [x, y, anchor] = labelSpot(r.pts, r.label || "center", r);
      if (anchor === "mid") refs.push({ at: tf.fwd([x, y]) });
    }
    let bx = null;
    let by = null;
    for (const ref of refs) {
      if (Math.abs(ref.at[0] - dx) <= tol && (bx === null || Math.abs(ref.at[0] - dx) < Math.abs(bx - dx))) bx = ref.at[0];
      if (Math.abs(ref.at[1] - dy) <= tol && (by === null || Math.abs(ref.at[1] - dy) < Math.abs(by - dy))) by = ref.at[1];
    }
    if (bx === null && by === null) return pg;
    const g = tf.fwd(pg);
    const [x, y] = tf.inv([bx ?? g[0], by ?? g[1]]);
    const near = (a, b) => b !== null && Math.abs(a - b) < 0.5;
    this.guideLines = { x: bx, y: by, refs: new Set(refs.filter((r) => r.e && (near(r.at[0], bx) || near(r.at[1], by))).map((r) => r.e)) };
    return [clamp(Math.round(x), 0, W), clamp(Math.round(y), 0, f.h)];
  }

  // Die Linien quer über den ganzen Plan (Variante B), gestrichelt in der Akzentfarbe; gezeichnet in der Ebene des Plans, darum mit der Umkehrung der Lage
  _guidesSvg(f) {
    const gl = this.guideLines;
    if (!gl) return "";
    const inv = this.plan.constructor.tfMap(f.tf, f.h).inv;
    const line = ([a, b]) => `<line class="ag-pl-guide" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`;
    return [gl.x !== null ? line([inv([gl.x, 0]), inv([gl.x, f.h])]) : "", gl.y !== null ? line([inv([0, gl.y]), inv([W, gl.y])]) : ""].join("");
  }

  // ----- Zeigen und Ziehen -----

  onPointerDown(ev) {
    if (!this.active) return;
    if (this._floorGrab(ev)) return;
    // Die Nummer eines Vorschlags von "Räume erkennen" ist ein Knopf: der Klick wählt ihn an oder ab, die Fläche bleibt, wie sie ist
    if (ev.target.closest?.("[data-pe=found-toggle]")) return;
    // Ein Vorschlag von "Automatisch ausrichten" gilt nur, solange nichts anderes geschieht: ein Griff auf die Fläche verwirft ihn
    if (this.align && ev.target.closest?.("[data-pe-stage]")) {
      this.align = null;
      this.render();
      return;
    }
    // Zwei Finger auf der Fläche: Zoom (die laufende Geste wird verworfen, nichts bleibt halb verschoben)
    // Die Fläche in 3D (2.13.0) dreht und zoomt selbst (plan3d.Orbit): keine Geste des Editors darüber
    if (ev.target.closest?.(".ag-pl-m3main")) return;
    if (ev.pointerType === "touch" && ev.target.closest?.("[data-pe-vp]") && !ev.target.closest("[data-pe-zoom]")) {
      this._touch.set(ev.pointerId, [ev.clientX, ev.clientY]);
      if (this._touch.size === 2) {
        const g = this.g;
        if (g?.before && g.before !== snapOf(this.draft.floors)) this.draft.floors = JSON.parse(g.before);
        this.g = null;
        this.dlg?.querySelector("[data-pe-vp]")?.classList.remove("panning");
        const [a, b] = [...this._touch.values()];
        this._pinch = { d: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])) };
        this._fixSel();
        this.renderStage();
        ev.preventDefault();
        return;
      }
      if (this._touch.size > 2) return;
    }
    const rep = ev.target.closest?.('[data-pe="nudge"]');
    if (rep && (ev.pointerType !== "mouse" || ev.button === 0)) {
      this._startRepeat(Number(rep.dataset.dx), Number(rep.dataset.dy));
      return;
    }
    // Trenner ziehen: Breite der Seitenleiste
    const grip = ev.target.closest?.("[data-pe-grip]");
    if (grip && !this.g && (ev.pointerType !== "mouse" || ev.button === 0)) {
      this.g = { id: ev.pointerId, kind: "grip", sx: ev.clientX, w0: this.sideW, moved: true };
      ev.preventDefault();
      try {
        this.dlg.setPointerCapture(ev.pointerId);
      } catch {
        /* ohne Festhalten läuft es über das Fenster des Browsers weiter */
      }
      return;
    }
    // Zuschneiden (2.13.0): jeder Druck auf die Fläche (auch knapp daneben: die Griffe am Rand des Bildes sind halb abgeschnitten) gehört dem Rahmen.
    // Ein Griff (nach Abstand in Bildschirmpunkten) zieht seine Seite oder Ecke, im Rahmen verschiebt, ausserhalb zieht einen neuen auf.
    // Verschoben wird die Fläche weiter mit der mittleren Maustaste, der Leertaste oder zwei Fingern
    if (this.cropping && !this.g && ev.target.closest?.("[data-pe-vp]") && !ev.target.closest("[data-pe-zoom]") && ev.button !== 1 && !this._space && (ev.pointerType !== "mouse" || ev.button === 0)) {
      const f = this.floor();
      const stage = this.dlg.querySelector("[data-pe-stage]");
      if (f && stage) {
        const raw = this._at(ev);
        const c = this._cropOf(f);
        // Gemessen an den Griffen, wie sie stehen (am Rand des Bildes rückt das CSS sie etwas nach innen)
        const tol = ev.pointerType === "mouse" ? 14 : 26;
        let h = null, bd = Infinity;
        for (const el of stage.querySelectorAll("[data-pe-crop]")) {
          const b = el.getBoundingClientRect();
          const dd = Math.hypot(ev.clientX - (b.left + b.width / 2), ev.clientY - (b.top + b.height / 2));
          if (dd <= tol && dd < bd) { bd = dd; h = CROP_HANDLES[Number(el.dataset.peCrop)]; }
        }
        if (!h) h = raw[0] > c[0] && raw[0] < c[2] && raw[1] > c[1] && raw[1] < c[3] ? "move" : "new";
        this.g = { id: ev.pointerId, kind: "crop", crop: { h, box0: [...c], pt0: raw }, sx: ev.clientX, sy: ev.clientY, moved: true, before: snapOf(this.draft.floors) };
        ev.preventDefault();
        try {
          this.dlg.setPointerCapture(ev.pointerId);
        } catch {
          /* ohne Festhalten läuft es über das Fenster des Browsers weiter */
        }
        return;
      }
    }
    // Fläche verschieben: mittlere Maustaste, Leertaste gehalten oder Ziehen auf dem Hintergrund neben dem Plan
    const vp = ev.target.closest?.("[data-pe-vp]");
    if (vp && !this.g && !ev.target.closest("[data-pe-zoom]") && (!ev.target.closest("[data-pe-stage]") || ev.button === 1 || this._space)) {
      this.g = { id: ev.pointerId, kind: "pan", sx: ev.clientX, sy: ev.clientY, x0: this.view.x, y0: this.view.y, moved: true };
      ev.preventDefault();
      vp.classList.add("panning");
      try {
        this.dlg.setPointerCapture(ev.pointerId);
      } catch {
        /* ohne Festhalten läuft es über das Fenster des Browsers weiter */
      }
      return;
    }
    const stage = ev.target.closest?.("[data-pe-stage]");
    if (!stage || (ev.pointerType === "mouse" && ev.button !== 0) || this.g) return;
    const f = this.floor();
    if (!f) return;
    const raw = this._at(ev);
    const p = this._snap(raw);
    const mark = ev.target.closest("[data-pe-mark]");
    const handle = ev.target.closest("[data-pe-handle]");
    const mid = ev.target.closest("[data-pe-mid]");
    const roomEl = ev.target.closest("[data-pe-room]");
    const g = { id: ev.pointerId, stage, raw, sx: ev.clientX, sy: ev.clientY, moved: false, before: snapOf(this.draft.floors), kind: "tap" };
    this.g = g;
    ev.preventDefault();
    // Das Fenster hält den Zeiger fest: die Fläche und das Ziel der Geste werden beim Zeichnen neu aufgebaut, ein Finger meldet sein Ende sonst an
    // das entfernte Element, und die Geste bliebe offen
    try {
      this.dlg.setPointerCapture(ev.pointerId);
    } catch {
      /* ohne Festhalten läuft es über das Fenster des Browsers weiter */
    }
    const d = this.drawing;
    if (d) {
      if (d.rect) {
        if (d.a === null) {
          d.a = p;
          d.cur = p;
          g.kind = "rect";
        } else {
          d.cur = p;
          g.kind = "rect";
        }
      } else if (handle && handle.dataset.peHandle === "0" && d.pts.length >= 3) {
        g.kind = "close";
      } else {
        d.cur = p;
        g.kind = "cross";
      }
      this._soon();
      return;
    }
    if (this.tool === "rect" || this.tool === "poly") {
      this.sel = null;
      this.pick = null;
      this.drawing = { rect: this.tool === "rect", pts: [], cur: p, a: this.tool === "rect" ? p : null };
      g.kind = this.tool === "rect" ? "rect" : "cross";
      this.render();
      return;
    }
    const frame = ev.target.closest("[data-pe-frame]");
    const frameRoom = frame && this.sel?.kind === "room" ? f.rooms.find((r) => r.id === this.sel.id) : null;
    if (frameRoom) {
      this.sel.frame = Number(frame.dataset.peFrame);
      this.sel.corner = null;
      g.kind = "frame";
      g.idx = this.sel.frame;
      g.orig = clone(frameRoom.pts);
      g.lab = frameRoom.label === "manual" ? [frameRoom.lx, frameRoom.ly] : null;
      this._soon();
      return;
    }
    if (handle && this.sel?.kind === "room") {
      this.sel.corner = Number(handle.dataset.peHandle);
      this.sel.frame = null;
      g.kind = "corner";
      this._soon();
      return;
    }
    if (mid && this.sel?.kind === "room") {
      g.kind = "mid";
      g.index = Number(mid.dataset.peMid);
      return;
    }
    if (mark) {
      const m = f.marks.find((x) => x.e === mark.dataset.peMark);
      if (m) {
        this.sel = { kind: "mark", e: m.e };
        this.pick = null;
        g.kind = "mark";
        g.off = [raw[0] - m.x, raw[1] - m.y];
        this._soon();
        return;
      }
    }
    if (this.tool === "sensor" && this.pick) {
      const e = this.pick;
      if (this._placeMark(e, p[0], p[1])) {
        this.pick = null;
        this.sel = { kind: "mark", e };
        const m = this.floor().marks.find((x) => x.e === e);
        g.kind = "mark";
        g.off = [raw[0] - m.x, raw[1] - m.y];
        this.tool = "select";
        this.render();
      }
      return;
    }
    if (this.tool === "sensor") {
      this._showTray(); // noch kein Sensor gewählt: zur Ablage führen statt nichts zu tun
      return;
    }
    // Manueller Name einer Form (seit 1.141.0): ziehen wie einen Sensor; das Antippen wählt die Form (sie leuchtet auf, die Seitenleiste zeigt
    // ihren Namen und das Steuerkreuz bewegt ihn)
    const lab = ev.target.closest("[data-pe-label]");
    const labRoom = lab && f.rooms.find((r) => r.id === lab.dataset.peLabel && r.label === "manual");
    if (labRoom) {
      const fresh = !(this.sel?.kind === "room" && this.sel.id === labRoom.id && this.sel.corner === null);
      this.sel = { kind: "room", id: labRoom.id, corner: null };
      this.pick = null;
      g.kind = "label";
      g.off = [raw[0] - labRoom.lx, raw[1] - labRoom.ly];
      if (fresh) this.render();
      else this._soon();
      return;
    }
    if (roomEl) {
      const id = roomEl.dataset.peRoom;
      if (this.sel?.kind === "room" && this.sel.id === id) {
        g.kind = "room";
        const room = f.rooms.find((r) => r.id === id);
        g.orig = clone(room.pts);
        g.lab = room.label === "manual" ? [room.lx, room.ly] : null; // ein manueller Name geht mit der Form mit
      } else {
        // Gewählt wird erst beim Loslassen ohne Bewegung: ein Wischen (Seite scrollen, Fläche verschieben) wählt nichts
        g.kind = "pick-room";
        g.room = id;
      }
      return;
    }
    g.kind = "empty";
  }

  onPointerMove(ev) {
    if (this.fdrag) {
      if (ev.pointerId === this.fdrag.id) {
        this.fdrag.y = ev.clientY;
        this._floorPlace();
      }
      return;
    }
    if (this.active && this._touch.has(ev.pointerId)) {
      this._touch.set(ev.pointerId, [ev.clientX, ev.clientY]);
      if (this._pinch && this._touch.size === 2) {
        const [a, b] = [...this._touch.values()];
        const d = Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1]));
        this._zoomAt(d / this._pinch.d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        this._pinch.d = d;
        return;
      }
    }
    const g = this.g;
    if (!this.active || !g || ev.pointerId !== g.id) return;
    if (g.kind === "pan") {
      this.view.x = g.x0 + (ev.clientX - g.sx);
      this.view.y = g.y0 + (ev.clientY - g.sy);
      this._applyView();
      return;
    }
    if (g.kind === "crop") {
      this._cropDrag(g, this._at(ev));
      return;
    }
    if (g.kind === "grip") {
      this.sideW = clamp(Math.round(g.w0 - (ev.clientX - g.sx)), SIDE_MIN, SIDE_MAX);
      this.dlg.querySelector(".ag-pl-work")?.style.setProperty("--pl-side", `${this.sideW}px`);
      return;
    }
    if (!g.moved && Math.hypot(ev.clientX - g.sx, ev.clientY - g.sy) > TAP_PX) g.moved = true;
    if (!g.moved) return;
    const f = this.floor();
    if (g.kind === "pick-room" || g.kind === "empty") {
      // Reiter "Bild" am Computer: Ziehen bewegt das Bild; sonst die Fläche
      if (f?.image && this.sideTab === "image" && !this.host.hasAttribute("narrow") && this.tool === "select") {
        g.kind = "img";
        g.tf0 = { ...TF_DEFAULT, ...(f.tf || {}) };
      } else {
        g.kind = "pan";
        g.sx = ev.clientX;
        g.sy = ev.clientY;
        g.x0 = this.view.x;
        g.y0 = this.view.y;
        this.dlg?.querySelector("[data-pe-vp]")?.classList.add("panning");
        return;
      }
    }
    if (g.kind === "img") {
      const r = this.dlg.querySelector("[data-pe-stage]").getBoundingClientRect();
      const dx = Math.round(((ev.clientX - g.sx) / r.width) * W);
      const dy = Math.round(((ev.clientY - g.sy) / r.height) * f.h);
      this._tfSet(f, "x", clamp(g.tf0.x + dx, TF_RANGE.x[0], TF_RANGE.x[1]));
      this._tfSet(f, "y", clamp(g.tf0.y + dy, TF_RANGE.y[0], TF_RANGE.y[1]));
      this._applyTf(f);
      for (const k of ["x", "y"]) for (const el of this.dlg.querySelectorAll(`[data-pe=tf][data-k="${k}"]`)) el.value = String((f.tf?.[k] ?? 0) / TF_SCALE[k]);
      return;
    }
    const raw = this._at(ev);
    const p = this._snap(raw);
    const d = this.drawing;
    if (g.kind === "cross" && d) d.cur = p;
    else if (g.kind === "rect" && d) d.cur = p;
    else if (g.kind === "mark") {
      const m = f.marks.find((x) => x.e === this.sel?.e);
      if (m) [m.x, m.y] = this._guided(f, [clamp(raw[0] - g.off[0], 0, W), clamp(raw[1] - g.off[1], 0, f.h)], { e: m.e }, ev);
    } else if (g.kind === "label") {
      // Wie ein Sensor: nur innerhalb der Planfläche (Grenzen wie auf dem Server)
      const room = f.rooms.find((r) => r.id === this.sel?.id);
      if (room?.label === "manual") [room.lx, room.ly] = this._guided(f, [clamp(raw[0] - g.off[0], 0, W), clamp(raw[1] - g.off[1], 0, f.h)], { room: room.id }, ev);
    } else if (g.kind === "frame") {
      const room = f.rooms.find((r) => r.id === this.sel?.id);
      if (room) this._scaleRoom(room, g.orig, g.lab, g.idx, raw[0] - g.raw[0], raw[1] - g.raw[1], f.h);
    } else if (g.kind === "corner") {
      const room = f.rooms.find((r) => r.id === this.sel?.id);
      if (room && this.sel.corner !== null) room.pts[this.sel.corner] = p;
    } else if (g.kind === "room") {
      const room = f.rooms.find((r) => r.id === this.sel?.id);
      if (room) {
        const dx = this._clampDelta(g.orig, raw[0] - g.raw[0], raw[1] - g.raw[1], f.h);
        room.pts = g.orig.map(([x, y]) => this._snap([x + dx[0], y + dx[1]]));
        if (g.lab && room.label === "manual") [room.lx, room.ly] = [clamp(g.lab[0] + room.pts[0][0] - g.orig[0][0], 0, W), clamp(g.lab[1] + room.pts[0][1] - g.orig[0][1], 0, f.h)];
      }
    } else return;
    this._soon();
  }

  // Am Rahmen ziehen (1.166.0, Wunsch des Nutzers 2026-12-06: "im Rechteck-Mode muss sich auch eine freie Form grösser und kleiner ziehen lassen,
  // als ob es ein Rechteck wäre"): die Seiten des Griffs wandern um (dx, dy), die gegenüberliegenden bleiben stehen; alle Punkte und ein manueller
  // Name werden im selben Verhältnis gestreckt, die Kanten bleiben parallel. Nie über den Plan hinaus, nie schmaler als FRAME_MIN, nie umgeklappt.
  // Die Sensoren bleiben, wo sie sind (wie beim Verschieben der Form); was die Form neu überdeckt, nimmt sie beim Loslassen auf.
  _scaleRoom(room, orig, lab, idx, dx, dy, h) {
    const b = boxOf(orig);
    const n = { ...b };
    const sides = FRAME_SIDES[idx] || [];
    const sx = (v) => this._snap([v, 0])[0];
    const sy = (v) => this._snap([0, v])[1];
    if (sides.includes("l")) n.x0 = clamp(Math.round(sx(b.x0 + dx)), 0, Math.max(0, b.x1 - FRAME_MIN));
    if (sides.includes("r")) n.x1 = clamp(Math.round(sx(b.x1 + dx)), Math.min(W, b.x0 + FRAME_MIN), W);
    if (sides.includes("t")) n.y0 = clamp(Math.round(sy(b.y0 + dy)), 0, Math.max(0, b.y1 - FRAME_MIN));
    if (sides.includes("b")) n.y1 = clamp(Math.round(sy(b.y1 + dy)), Math.min(h, b.y0 + FRAME_MIN), h);
    const map = (x, y) => [
      clamp(Math.round(b.x1 > b.x0 ? n.x0 + ((x - b.x0) * (n.x1 - n.x0)) / (b.x1 - b.x0) : x), 0, W),
      clamp(Math.round(b.y1 > b.y0 ? n.y0 + ((y - b.y0) * (n.y1 - n.y0)) / (b.y1 - b.y0) : y), 0, h),
    ];
    room.pts = orig.map(([x, y]) => map(x, y));
    if (lab && room.label === "manual") [room.lx, room.ly] = map(lab[0], lab[1]);
  }

  // Wie die Form zuletzt gezeichnet wurde (room.shape, 1.166.0); ohne Angabe (Pläne bis 1.165.x) gilt ein gerades Viereck als Rechteck.
  // "Neu zeichnen" beginnt mit dieser Form.
  _shapeOf(room) {
    if (room?.shape === "rect" || room?.shape === "free") return room.shape;
    return axisRect(room?.pts) ? "rect" : "free";
  }

  // Wie eine Form bearbeitet wird (1.166.0, Wunsch des Nutzers 2026-12-06): "rect" am Rahmen (die ganze Form wird grösser oder kleiner, auch eine
  // freie Form) oder "free" an den einzelnen Ecken. Jede gewählte Form beginnt als Rechteck, egal wie sie gezeichnet wurde (seit 1.169.0, Wunsch des
  // Nutzers 2026-12-07: verschieben und grösser ziehen ist viel häufiger als einzelne Ecken); "Freie Form" gilt, bis eine andere oder keine Form
  // gewählt ist. Umschalten ändert nur die Art des Bearbeitens, nie die gespeicherte Form.
  _editMode(room) {
    return room && this.modeFor?.id === room.id ? this.modeFor.mode : "rect";
  }

  _clampDelta(pts, dx, dy, h) {
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    return [clamp(dx, -Math.min(...xs), W - Math.max(...xs)), clamp(dy, -Math.min(...ys), h - Math.max(...ys))];
  }

  onPointerEnd(ev) {
    if (this.fdrag) {
      this._floorDrop(ev);
      return;
    }
    this.guideLines = null; // Hilfslinien gibt es nur während des Ziehens
    this._stopRepeat();
    if (ev?.pointerId !== undefined && this._touch.delete(ev.pointerId) && this._pinch) {
      if (this._touch.size < 2) this._pinch = null;
      return;
    }
    const g = this.g;
    if (!this.active || !g || (ev?.pointerId !== undefined && ev.pointerId !== g.id)) return;
    this.g = null;
    if (g.kind === "pan") {
      this.dlg?.querySelector("[data-pe-vp]")?.classList.remove("panning");
      return;
    }
    if (g.kind === "grip") {
      this._saveSide();
      return;
    }
    if (g.kind === "crop") {
      this._cropEnd(g, ev?.type === "pointercancel");
      return;
    }
    const f = this.floor();
    // Der Browser hat die Geste übernommen (die Seite scrollt): nichts wählen, nichts abwählen
    if (ev?.type === "pointercancel" && (g.kind === "pick-room" || g.kind === "empty")) return;
    if (g.kind === "pick-room" && !g.moved && f?.rooms.some((r) => r.id === g.room)) this.sel = { kind: "room", id: g.room, corner: null };
    if (g.kind === "close" && !g.moved) {
      this.finishDrawing();
      return;
    }
    // Vieleck mit der Maus: ein Klick (oder das Loslassen nach dem Ziehen des Fadenkreuzes) setzt den Punkt sofort, die Maus trifft genau;
    // beim Finger bleibt es beim Fadenkreuz, das das Steuerkreuz feinjustiert (der Finger verdeckt die Stelle), die Mitte setzt den Punkt
    if (g.kind === "cross" && ev?.pointerType === "mouse" && this.drawing && !this.drawing.rect) {
      this._centre();
      return;
    }
    if (g.kind === "mid" && !g.moved && f) {
      const room = f.rooms.find((r) => r.id === this.sel?.id);
      if (room && room.pts.length < (this.limits.points || 64)) {
        this._edit(() => {
          const a = room.pts[g.index];
          const b = room.pts[(g.index + 1) % room.pts.length];
          room.pts.splice(g.index + 1, 0, [Math.round((a[0] + b[0]) / 2), Math.round((a[1] + b[1]) / 2)]);
        });
        this.sel.corner = g.index + 1;
      }
    }
    if (g.kind === "empty" && !g.moved && this.tool === "select") {
      this.sel = null;
    }
    if (g.kind === "mark" && f && this.sel?.kind === "mark") this._adopt(f, this.sel.e);
    if ((g.kind === "corner" || g.kind === "room" || g.kind === "frame") && g.moved && f) this._adoptInto(f, this._selRoom());
    this._pushUndo(g.before);
    this.render();
  }

  _soon() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => {
      this._raf = 0;
      this.renderStage();
    });
  }

  // ----- Pfeile (Steuerkreuz) -----

  _startRepeat(dx, dy) {
    this._stopRepeat();
    this._nudge(dx, dy);
    this._rep = { t: setTimeout(() => (this._rep.i = setInterval(() => this._nudge(dx, dy), REPEAT_MS)), HOLD_MS) };
  }

  _stopRepeat() {
    if (!this._rep) return;
    clearTimeout(this._rep.t);
    clearInterval(this._rep.i);
    this._rep = null;
    if (this.active) this.render(); // Seitenleiste und Fusszeile erst am Ende neu zeichnen (nicht bei jedem Schritt)
  }

  _nudge(dx, dy) {
    const f = this.floor();
    if (!f || !this.active) return;
    const s = this.step;
    const q = ((Math.round((f.tf?.r || 0) / 900) % 4) + 4) % 4;
    for (let i = 0; i < q; i++) [dx, dy] = [dy, -dx];
    const d = this.drawing;
    if (d) {
      d.cur ||= [Math.round(W / 2), Math.round(f.h / 2)];
      d.cur = [clamp(d.cur[0] + dx * s, 0, W), clamp(d.cur[1] + dy * s, 0, f.h)];
      this._soon();
      return;
    }
    if (!this.sel) return;
    const before = snapOf(this.draft.floors);
    if (this.sel.kind === "mark") {
      const m = f.marks.find((x) => x.e === this.sel.e);
      if (!m) return;
      m.x = clamp(m.x + dx * s, 0, W);
      m.y = clamp(m.y + dy * s, 0, f.h);
      this._adopt(f, m.e);
    } else {
      const room = f.rooms.find((r) => r.id === this.sel.id);
      if (!room) return;
      if ((this.sel.frame ?? null) !== null && this._editMode(room) === "rect") {
        this._scaleRoom(room, clone(room.pts), room.label === "manual" ? [room.lx, room.ly] : null, this.sel.frame, dx * s, dy * s, f.h);
      } else if (this.sel.corner !== null) {
        const c = room.pts[this.sel.corner];
        room.pts[this.sel.corner] = [clamp(c[0] + dx * s, 0, W), clamp(c[1] + dy * s, 0, f.h)];
      } else if (room.label === "manual") {
        // Manueller Name (seit 1.141.0): ohne gewählte Ecke bewegt das Steuerkreuz den Namen, die Form zieht man mit Maus oder Finger
        room.lx = clamp(room.lx + dx * s, 0, W);
        room.ly = clamp(room.ly + dy * s, 0, f.h);
        const key = JSON.stringify(this.sel);
        const now = Date.now();
        if (!(this._nudgeKey === key && now - this._nudgeAt < COALESCE_MS && this.undoStack.length)) this._pushUndo(before);
        this._nudgeKey = key;
        this._nudgeAt = now;
        this._soon();
        return;
      } else {
        const delta = this._clampDelta(room.pts, dx * s, dy * s, f.h);
        room.pts = room.pts.map(([x, y]) => [x + delta[0], y + delta[1]]);
      }
      this._adoptInto(f, room);
    }
    const key = JSON.stringify(this.sel);
    const now = Date.now();
    if (!(this._nudgeKey === key && now - this._nudgeAt < COALESCE_MS && this.undoStack.length)) this._pushUndo(before);
    this._nudgeKey = key;
    this._nudgeAt = now;
    this._soon();
  }

  // Die Mitte des Steuerkreuzes: beim Zeichnen den Punkt setzen, sonst die Auswahl beenden
  _centre() {
    const d = this.drawing;
    if (!d) {
      this.sel = null;
      this.pick = null;
      this.render();
      return;
    }
    if (!d.cur) return;
    if (d.rect) {
      if (d.a === null) d.a = d.cur;
    } else if (d.pts.length < (this.limits.points || 64) && !(d.pts.length && d.pts[d.pts.length - 1].join() === d.cur.join())) {
      d.pts.push([...d.cur]);
    }
    this.render();
  }

  // ----- Tastatur -----

  onKeyUp(ev) {
    if (ev.key === " " && this._space) {
      this._space = false;
      this.dlg?.querySelector("[data-pe-vp]")?.classList.remove("space");
    }
  }

  onKeyDown(ev) {
    if (!this.active || !this.dlg?.open) return false;
    const target = ev.target;
    // Tastatur-Ersatz für das Ziehen: Pfeil hoch und runter am Greifer verschieben das Stockwerk um eine Stelle
    const grip = target?.closest?.('#ag-plfloors [data-pe="floor-grip"]');
    if (grip && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) {
      ev.preventDefault();
      this._moveFloor(grip.dataset.id, ev.key === "ArrowUp" ? -1 : 1);
      this._focusFloorGrip(grip.dataset.id);
      return true;
    }
    const inName = target?.matches?.("input[data-pe]");
    if (ev.key === "Enter" && inName) {
      if (target.dataset.pe === "zoom-value") {
        ev.preventDefault();
        target.blur(); // übernimmt den Wert (onChange)
        return true;
      }
      if (target.closest("#ag-plfloor")) {
        ev.preventDefault();
        this.floorOk();
        return true;
      }
      if (target.closest("#ag-plroom")) {
        ev.preventDefault();
        this.roomOk();
        return true;
      }
      if (target.closest("#ag-plmark")) {
        ev.preventDefault();
        this.markOk();
        return true;
      }
    }
    if (!target?.closest?.("#ag-planedit") || target.closest("#ag-plfloor, #ag-plroom, #ag-plfloors, #ag-plmark, #ag-confirm")) return false;
    if (target.matches?.("input, textarea, select")) return false;
    const k = ev.key;
    // Leertaste gehalten: Ziehen verschiebt die Fläche (nicht, wenn sie einen Knopf bedient)
    if (k === " " && !target.closest("button, a, [role=button]")) {
      this._space = true;
      this.dlg?.querySelector("[data-pe-vp]")?.classList.add("space");
      ev.preventDefault();
      return true;
    }
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (arrows[k] && (this.drawing || this.sel)) {
      ev.preventDefault();
      this._nudge(...arrows[k]);
      // Zähler, Rückgängig und Speichern folgen dem Entwurf (die Fläche zeichnet _nudge); Review 2026-12-14, PPLAN-2: bis dahin blieben sie stehen
      this.renderFoot();
      return true;
    }
    if (k === "Enter" && this.drawing && !target.closest("button")) {
      ev.preventDefault();
      this._centre();
      return true;
    }
    if ((k === "Delete" || k === "Backspace") && this.sel && !this.drawing && !target.closest("button")) {
      ev.preventDefault();
      if (this.sel.kind === "mark") this._askRemoveMark(this.sel.e);
      else if (this.sel.corner !== null) this._deleteCorner(); // eine Ecke ändert nur die Form, Rückgängig genügt
      return true;
    }
    if ((ev.ctrlKey || ev.metaKey) && k.toLowerCase() === "z") {
      ev.preventDefault();
      if (ev.shiftKey) this.redo();
      else this.undo();
      return true;
    }
    if ((ev.ctrlKey || ev.metaKey) && k.toLowerCase() === "y") {
      ev.preventDefault();
      this.redo();
      return true;
    }
    return false;
  }

  // ----- Räume -----

  _deleteCorner() {
    const f = this.floor();
    const room = f?.rooms.find((r) => r.id === this.sel?.id);
    if (!room || this.sel.corner === null || room.pts.length <= 3) return;
    this._edit(() => room.pts.splice(this.sel.corner, 1));
    this.sel.corner = null;
    this.render();
  }

  _drawPoints() {
    const d = this.drawing;
    if (!d) return [];
    return d.rect ? (d.a && d.cur ? rectPts(d.a, d.cur) : []) : d.pts;
  }

  _canFinish() {
    const pts = this._drawPoints();
    return pts.length >= 3 && areaOf(pts) > 0;
  }

  // Raum abschliessen: Name und Sensoren im Fenster abfragen
  finishDrawing() {
    if (!this._canFinish()) return;
    const f = this.floor();
    // Raum neu zeichnen (seit 1.116.0, Wunsch des Nutzers 2026-12-02): nur die Form wird ersetzt, Name, Sensoren und Lage des Namens bleiben
    const again = this.redraw && f.rooms.find((r) => r.id === this.redraw);
    if (again) {
      const shape = this._drawPoints().map(([x, y]) => [x, y]);
      // Die Sensoren des Raums wandern mit (seit 1.118.0, Wunsch des Nutzers 2026-12-02): ihre Lage im Rechteck um die alte Form
      // gilt im Rechteck um die neue (verschoben und in der Grösse angepasst), im selben Rückgängig-Schritt
      const box = (pts) => {
        const xs = pts.map((q) => q[0]);
        const ys = pts.map((q) => q[1]);
        return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
      };
      const a = box(again.pts);
      const b = box(shape);
      const own = new Set(again.sensors);
      this._edit(() => {
        for (const m of f.marks) {
          if (!own.has(m.e)) continue;
          m.x = clamp(Math.round(a.w > 0 ? b.x + ((m.x - a.x) / a.w) * b.w : m.x + b.x - a.x), 0, W);
          m.y = clamp(Math.round(a.h > 0 ? b.y + ((m.y - a.y) / a.h) * b.h : m.y + b.y - a.y), 0, f.h);
        }
        // Ein manueller Name wandert ebenso mit (seit 1.141.0)
        if (again.label === "manual") {
          again.lx = clamp(Math.round(a.w > 0 ? b.x + ((again.lx - a.x) / a.w) * b.w : again.lx + b.x - a.x), 0, W);
          again.ly = clamp(Math.round(a.h > 0 ? b.y + ((again.ly - a.y) / a.h) * b.h : again.ly + b.y - a.y), 0, f.h);
        }
        again.pts = shape;
        again.shape = this.drawing.rect ? "rect" : "free"; // wie zuletzt gezeichnet (1.166.0)
        this._adoptInto(f, again);
      });
      this.drawing = null;
      this.redraw = null;
      this.tool = "select";
      this.modeFor = null;
      this.sel = { kind: "room", id: again.id, corner: null };
      this.render();
      this.host._toast(this._t("plRedrawDone", { name: again.name }));
      return;
    }
    this.redraw = null;
    if (f.rooms.length >= (this.limits.rooms || 60)) {
      this.host._toast(this._t("plErr_limit_reached"));
      return;
    }
    const pts = this._drawPoints().map(([x, y]) => [x, y]);
    const names = new Set(f.rooms.filter((r) => !r.area).map((r) => fold(r.name)));
    let n = f.rooms.filter((r) => !r.area).length + 1;
    while (names.has(fold(this._t("plRoomNameDefault", { n })))) n++;
    const inside = new Set(f.marks.filter((m) => inPoly([m.x, m.y], pts)).map((m) => m.e));
    this.roomForm = { id: null, mode: "zone", area: "", name: this._t("plRoomNameDefault", { n }), sensors: inside, pts, shape: this.drawing?.rect ? "rect" : "free", snap: "", error: "", q: "", filter: "all", kind: "all" };
    this.roomForm.snap = this._roomSnap();
    this.renderRoom();
    this.host._root.getElementById("ag-plroom").showModal();
    this._focus("#ag-plroom [data-pe=rm-name]", true);
  }

  openRoomForm(id) {
    const f = this.floor();
    const room = f?.rooms.find((r) => r.id === id);
    if (!room) return;
    this.roomForm = { id, mode: room.area ? "area" : "zone", area: room.area || "", name: room.name, sensors: new Set(room.sensors), pts: null, snap: "", error: "", q: "", filter: "all", kind: "all" };
    this.roomForm.snap = this._roomSnap();
    this.renderRoom();
    this.host._root.getElementById("ag-plroom").showModal();
    this._focus("#ag-plroom [data-pe=rm-name]", true);
  }

  _roomSnap() {
    const r = this.roomForm;
    return r ? JSON.stringify([r.mode, r.mode === "area" ? r.area : r.name, [...r.sensors].sort()]) : "";
  }

  roomDirty() {
    return Boolean(this.roomForm) && this._roomSnap() !== this.roomForm.snap;
  }

  roomOk() {
    const r = this.roomForm;
    const f = this.floor();
    if (!r || !f) return;
    const dlg = this.host._root.getElementById("ag-plroom");
    const input = dlg.querySelector("[data-pe=rm-name]");
    if (input) r.name = input.value;
    const area = r.mode === "area";
    // Bereich: der Name kommt von Home Assistant (der Server setzt ihn beim Speichern noch einmal); mehrere Formen dürfen denselben Bereich
    // tragen. Zone: eigener Name, unter den Zonen des Stockwerks nur einmal
    const name = area ? this._areaName(r.area).slice(0, this.limits.name || 40).trim() : r.name.replace(/\s+/g, " ").trim();
    const problem = area
      ? (name ? "" : "plAreaMissing")
      : !name || name.length > (this.limits.name || 40) ? "plNameEmpty" : f.rooms.some((x) => x.id !== r.id && !x.area && fold(x.name) === fold(name)) ? "plNameTaken" : "";
    if (problem) {
      r.error = problem;
      this.renderRoom();
      this._focus(area ? "#ag-plroom [data-pe=rm-area]" : "#ag-plroom [data-pe=rm-name]");
      return;
    }
    const sensors = [...r.sensors];
    // Was in der Form liegt und hier nicht angekreuzt ist, ist ausgeschlossen (1.174.0): Verschieben und Vergrössern nehmen es nicht wieder auf
    const out = [...insideOf(f, this._formPts())].filter((e) => !r.sensors.has(e));
    // Grenze des Servers je Form (MAX_PLAN_ROOM_SENSORS), für Sensoren und Ausgeschlossene: hier mit Meldung, sonst lehnte der Server später den ganzen
    // Plan ab, ohne zu sagen warum (Review 2026-12-14, PPLAN-11)
    const most = this.limits.room_sensors || 100;
    const over = sensors.length > most ? "plRoomTooMany" : out.length > most ? "plRoomTooManyOut" : "";
    if (over) {
      r.error = over;
      r.errorArgs = { n: most };
      this.renderRoom();
      return;
    }
    r.errorArgs = null;
    if (r.id) {
      this._edit(() => {
        const room = f.rooms.find((x) => x.id === r.id);
        room.name = name;
        if (area) room.area = r.area;
        else delete room.area;
        room.sensors = sensors;
        setOut(room, out);
      });
    } else {
      const id = newId("rm");
      this._edit(() => f.rooms.push({ id, name, pts: r.pts, sensors, ...(r.shape ? { shape: r.shape } : {}), ...(area ? { area: r.area } : {}), ...(out.length ? { out } : {}) }));
      this.drawing = null;
      this.tool = "select";
      this.sel = { kind: "room", id, corner: null };
    }
    this.roomForm = null;
    this.host._closeDialog("ag-plroom");
    this.render();
  }

  // Knopf der gewählten Form oder des gewählten Sensors (1.174.0, Meldung des Nutzers 2026-12-08): alle gleich breit in zwei Spalten. Am Handy passt
  // der lange Text nicht in eine halbe Karte: dort steht ein kurzer (die Karte nennt die Form schon), der lange bleibt als Tooltip und aria-label
  _act(act, icon, key, shortKey = "", attrs = "", tipKey = "") {
    const long = this._t(tipKey || key);
    const text = shortKey && this.host.hasAttribute("narrow") ? this._t(shortKey) : this._t(key);
    return `<button class="ag-btn" data-pe="${act}" ${attrs} title="${esc(long)}" aria-label="${esc(long)}">${ic(icon, 18)}${esc(text)}</button>`;
  }

  // ----- Automatisch ausrichten (1.175.0, Wunsch des Nutzers 2026-12-08): Kanten der gewählten Form an die Linien des Planbilds legen -----
  // Gerechnet wird im Browser (planalign.js, das Bild liegt als blob-Adresse vor); der Server dekodiert weiterhin nie ein Bild. Das Ergebnis ist
  // ein Vorschlag: gestrichelt auf dem Plan, übernommen erst mit "Übernehmen" (ein Rückgängig-Schritt). Er gilt nur für die gewählte Form, solange
  // sie unverändert ist; alles andere verwirft ihn.
  _alignFor(f) {
    const al = this.align;
    if (!al) return null;
    const room = this.sel?.kind === "room" && this.sel.id === al.id && !this.drawing && !this.redraw ? f?.rooms.find((r) => r.id === al.id) : null;
    if (!room || JSON.stringify(room.pts) !== al.base) {
      this.align = null;
      return null;
    }
    return al;
  }

  _alignBtns() {
    const t = (k) => esc(this._t(k));
    return `<div class="ag-pl-btns ag-pl-acts"><button class="ag-btn primary" data-pe="align-ok">${ic("check", 18)}${t("plAlignOk")}</button><button class="ag-btn" data-pe="align-no">${ic("close", 18)}${t("plAlignNo")}</button></div>`;
  }

  // Am Handy steht die Karte der Form unter dem Plan ausserhalb des Bildes: dort stehen die beiden Knöpfe direkt unter dem Plan
  _alignBarHtml(f) {
    const narrow = this.host.hasAttribute("narrow");
    const al = narrow ? this._alignFor(f) : null;
    if (al) return `<div class="ag-pl-alignbar"><span class="ag-pl-alignsum">${ic("alignWall", 18)}<span>${esc(this._t(al.straight ? "plAlignSumStraight" : "plAlignSum", { found: al.found, edges: al.edges, straight: al.straight }))}</span></span>${this._alignBtns()}</div>`;
    // Ebenso die Vorschläge von "Räume erkennen" (1.180.0): Zahl und die beiden Knöpfe direkt unter dem Plan, die Liste steht in der Karte darunter
    const fd = narrow && !this.drawing ? this._foundFor(f) : null;
    return fd ? `<div class="ag-pl-alignbar ag-pl-foundbar"><span class="ag-pl-alignsum">${ic("roomsFind", 18)}<span>${esc(this._t("plFoundSum", { n: fd.items.length, k: fd.items.filter((x) => x.on).length }))}</span></span>${this._foundBtns(fd)}</div>` : "";
  }

  // ----- Räume erkennen (1.180.0, Wunsch des Nutzers 2026-12-08; Mockup "raeume-erkennen-v1", Variante A, Entscheid des Nutzers 2026-12-08) -----
  // Gerechnet wird im Browser (planrooms.js auf dem Graustufenbild von planalign.grayOf); der Server dekodiert weiterhin nie ein Bild. Das Ergebnis ist
  // ein Vorschlag: nummeriert und gestrichelt auf dem Plan, angelegt erst mit "Übernehmen" (ein Rückgängig-Schritt), als Zonen "Raum N"; Namen, Zone
  // oder Bereich gibt man danach mit dem Stift. Die Erkennung läuft auch über einen Plan mit gezeichneten Formen (Bedingung des Nutzers): was schon
  // gezeichnet ist, bleibt, wie es ist, und wird nie noch einmal vorgeschlagen. Die Vorschläge gelten für dieses Stockwerk, solange seine Formen
  // unverändert sind; jede Änderung an einer Form verwirft sie.
  _roomsSig(f) {
    return JSON.stringify(f.rooms.map((r) => r.pts));
  }

  _foundFor(f) {
    const fd = this.found;
    if (!fd) return null;
    if (!f || f.id !== fd.floorId || f.image !== fd.image || this.redraw || this._roomsSig(f) !== fd.base) {
      this.found = null;
      return null;
    }
    return fd;
  }

  _detectable(f) {
    return Boolean(f?.image) && typeof this.plan.blobs.get(f.image) === "string";
  }

  _detectBtn(f) {
    const ok = this._detectable(f);
    const tip = this._t(ok ? "plDetectTip" : "plDetectNoImage");
    return `<button type="button" class="ag-btn ag-toolbtn" data-pe="rooms-detect" ${ok && !this._finding ? "" : "disabled"} title="${esc(tip)}" aria-label="${esc(`${this._t("plDetect")}: ${tip}`)}">${ic("roomsFind", 18)}${esc(this._t(this._finding ? "plDetectBusy" : "plDetect"))}</button>`;
  }

  _foundBtns(fd) {
    const k = fd.items.filter((x) => x.on).length;
    return `<div class="ag-pl-btns ag-pl-acts"><button type="button" class="ag-btn primary" data-pe="found-ok" ${k ? "" : "disabled"}>${ic("check", 18)}${esc(this._t("plFoundOk", { n: k }))}</button><button type="button" class="ag-btn" data-pe="found-no">${ic("close", 18)}${esc(this._t("plFoundNo"))}</button></div>`;
  }

  _foundCard(f, fd) {
    const t = (k, v) => esc(this._t(k, v));
    const k = fd.items.filter((x) => x.on).length;
    const hint = `${this._t(fd.items.length === 1 ? "plFoundHint1" : "plFoundHint", { n: fd.items.length, name: fd.items[0].name })}${fd.skipped ? ` ${this._t("plFoundSkipped", { n: fd.skipped })}` : ""}`;
    const rows = fd.items.map((x, i) => `<button type="button" class="ag-pl-row ag-pl-frow ${x.on ? "" : "off"}" data-pe="found-toggle" data-i="${i}" role="checkbox" aria-checked="${x.on}">
      <span class="ag-box ${x.on ? "on" : ""}">${x.on ? ic("check", 16) : ""}</span><span class="ag-pl-fbadge ${x.on ? "" : "off"}">${x.num}</span>
      <span class="tx"><b>${esc(x.name)}</b><small>${txt(`${this._t("plKindZone")} · ${this._nSensors(x.sensors)}`)}</small></span></button>`).join("");
    return `<section class="ag-chap ag-pl-chap"><h3 class="ag-chap-t">${t("plFound")}<span class="ag-t2" data-pe-part="roomscount">${t("plOf", { n: k, total: fd.items.length })}</span></h3><div class="ag-card ag-pl-box" data-pe-rooms data-pe-found-card>
      <div class="ag-pl-note">${ic("roomsFind", 18)}<span>${esc(hint)}</span></div><div class="ag-pl-frows">${rows}</div>${this.host.hasAttribute("narrow") ? "" : this._foundBtns(fd)}</div></section>`;
  }

  async _detectRooms() {
    const f = this.floor();
    const url = f?.image ? this.plan.blobs.get(f.image) : null;
    if (!f || typeof url !== "string" || this._finding) return;
    this._finding = true;
    this.render();
    try {
      const [{ grayOf }, { detectRooms, labelPoint }] = await Promise.all([import(`./planalign.js${V}`), import(`./planrooms.js${V}`)]);
      const key = `${f.image}:${f.h}`;
      if (this._gray?.key !== key) this._gray = { key, img: await grayOf(url, W, f.h) };
      // Das Lesen des Bildes dauert einen Augenblick: gerechnet wird mit dem Stockwerk von jetzt
      const now = this.floor();
      if (!this.active || now?.id !== f.id || now.image !== f.image || this._gray?.key !== key) return;
      const res = detectRooms(this._gray.img, W, now.h, now.rooms.map((r) => r.pts));
      if (!res.rooms.length) {
        this.host._toast(res.skipped ? this._t("plDetectNoMore", { n: res.skipped }) : this._t("plDetectNone"));
        return;
      }
      // Jeder Vorschlag bekommt seine Nummer gleich: "Raum 3" auf dem Plan wird als "Raum 3" angelegt (Nummern, die eine Zone schon trägt, fallen aus)
      const names = new Set(now.rooms.filter((r) => !r.area).map((r) => fold(r.name)));
      let n = 1;
      const items = res.rooms.map((r) => {
        while (names.has(fold(this._t("plRoomN", { n })))) n += 1;
        const num = n;
        n += 1;
        return { pts: r.pts, at: labelPoint(r.pts), on: true, num, name: this._t("plRoomN", { n: num }), sensors: now.marks.filter((m) => inPoly([m.x, m.y], r.pts)).length };
      });
      this.found = { floorId: now.id, image: now.image, base: this._roomsSig(now), items, skipped: res.skipped };
      this.sel = null;
      this.sideTab = "rooms";
      this._finding = false;
      this.render();
      this._showStage();
    } catch {
      this.host._toast(this._t("plDetectFailed"));
    } finally {
      if (this._finding) {
        this._finding = false;
        this.render();
      }
    }
  }

  _foundToggle(i, focus) {
    const fd = this._foundFor(this.floor());
    const x = fd?.items[i];
    if (!x) return;
    x.on = !x.on;
    this.render();
    if (focus) this.dlg?.querySelector(`[data-pe-found-card] [data-pe=found-toggle][data-i="${i}"]`)?.focus({ preventScroll: true });
  }

  _foundApply() {
    const f = this.floor();
    const fd = this._foundFor(f);
    if (!fd) return;
    const pick = fd.items.filter((x) => x.on);
    const free = Math.max(0, (this.limits.rooms || 60) - f.rooms.length);
    const use = pick.slice(0, free);
    this.found = null;
    if (use.length) {
      this._edit(() => {
        // Zonen brauchen auf dem Stockwerk verschiedene Namen: ist eine Nummer inzwischen vergeben (umbenannt), nimmt der Raum die nächste freie
        const names = new Set(f.rooms.filter((r) => !r.area).map((r) => fold(r.name)));
        let n = 1;
        for (const x of use) {
          let name = x.name;
          if (names.has(fold(name))) {
            while (names.has(fold(this._t("plRoomN", { n })))) n += 1;
            name = this._t("plRoomN", { n });
          }
          names.add(fold(name));
          const room = { id: newId("rm"), name, pts: x.pts.map((p) => [p[0], p[1]]), sensors: [], shape: axisRect(x.pts) ? "rect" : "free" };
          f.rooms.push(room);
          // Wie beim Zeichnen: die neue Zone nimmt die Sensoren auf, die in ihr liegen
          this._adoptInto(f, room);
        }
      });
      this.host._toast(use.length === 1 ? this._t("plFoundMade1") : this._t("plFoundMade", { n: use.length }));
    }
    if (pick.length > use.length) this.host._toast(this._t("plFoundLimit", { n: free }));
    this.render();
  }

  // Kanten der anderen Bereiche und Zonen des Stockwerks: an ihnen richtet sich eine Form ebenso aus wie an den Linien des Planbilds (seit 1.176.0)
  _alignGuides(f, id) {
    return f.rooms.filter((r) => r.id !== id).flatMap((r) => r.pts.map((p, i) => [p, r.pts[(i + 1) % r.pts.length]]));
  }

  // Ausrichten geht mit einem Planbild oder mit einer anderen Form auf dem Stockwerk
  _alignable(f) {
    return typeof this.plan.blobs.get(f.image) === "string" || f.rooms.length > 1;
  }

  async _alignRoom(id) {
    const f = this.floor();
    const url = f?.image ? this.plan.blobs.get(f.image) : null;
    if (!f?.rooms.some((r) => r.id === id) || !this._alignable(f) || this._aligning) return;
    this._aligning = true;
    try {
      const { alignShape, grayOf } = await import(`./planalign.js${V}`);
      const key = `${f.image}:${f.h}`;
      if (typeof url === "string" && this._gray?.key !== key) this._gray = { key, img: await grayOf(url, W, f.h) };
      // Das Lesen des Bildes dauert einen Augenblick: gerechnet wird mit der Form von jetzt, und nur, wenn sie noch gewählt ist
      const now = this.floor();
      const room = now?.id === f.id && this.sel?.kind === "room" && this.sel.id === id ? now.rooms.find((r) => r.id === id) : null;
      if (!room || !this.active) return;
      const img = typeof url === "string" && this._gray?.key === key ? this._gray.img : null;
      const res = alignShape(img, room.pts, W, now.h, undefined, this._alignGuides(now, id));
      if (!res.pts) {
        this.host._toast(this._t(res.found ? "plAlignAlready" : "plAlignNone"));
        return;
      }
      this.align = { id, pts: res.pts, base: JSON.stringify(room.pts), found: res.found, edges: room.pts.length, straight: res.straightened || 0 };
      this.render();
      this._showStage();
    } catch {
      this.host._toast(this._t("plAlignFailed"));
    } finally {
      this._aligning = false;
    }
  }

  _alignApply() {
    const f = this.floor();
    const al = this._alignFor(f);
    const room = al && f.rooms.find((r) => r.id === al.id);
    this.align = null;
    if (room) {
      // Wie beim Verschieben und Vergrössern: die Sensoren bleiben an ihrem Platz, die Form nimmt auf, was neu in ihr liegt (nie Ausgeschlossene)
      this._edit(() => {
        room.pts = al.pts.map((p) => [p[0], p[1]]);
        this._adoptInto(f, room);
      });
    }
    this.render();
  }

  // Ausgeschlossene Sensoren der gewählten Form (1.174.0, Mockup "zone-ausschluss-v2", Variante A1, Entscheid des Nutzers 2026-12-08): je Sensor eine
  // Zeile mit rundem Plus-Knopf, der ihn wieder aufnimmt; nur, was noch in der Form liegt (wie auf dem Server)
  _outHtml(f, room) {
    const t = (k, v) => esc(this._t(k, v));
    const inside = insideOf(f, room.pts);
    const list = outOf(room).filter((e) => inside.has(e)).sort((a, b) => this._name(a).localeCompare(this._name(b)));
    if (!list.length) return "";
    const area = (e) => this.host._sensor(e).area || "";
    return `<div class="ag-pl-outhead">${ic("eyeOff", 16)}<span>${t("plExcluded")}</span><span class="ag-pl-outn">${list.length}</span></div><div class="ag-pl-outrows">${list.map((e) => {
      const [icon] = sensorArt(this.host._sensor(e));
      const sub = [area(e), this._t("plRowInside")].filter(Boolean).join(" · ");
      return `<div class="ag-pl-row" data-out="${esc(e)}"><span class="ag-av">${ic(icon, 18)}</span><span class="tx"><b title="${esc(this._name(e))}">${esc(this._name(e))}</b><small>${txt(sub)}</small></span>
        <span class="ag-wf-btns"><button type="button" class="ag-iconbtn" data-pe="room-readd" data-id="${esc(room.id)}" data-e="${esc(e)}" title="${t("plReadd")}" aria-label="${esc(this._t("plReaddFor", { name: this._name(e) }))}">${ic("plus", 20)}</button></span></div>`;
    }).join("")}</div><p class="ag-pl-outnote">${t("plExcludedNote")}</p>`;
  }

  // Umriss der Form im Fenster: eine neue Form bringt ihre Punkte mit, eine bestehende hat sie im Entwurf
  _formPts() {
    const r = this.roomForm;
    return r?.pts || this.floor()?.rooms.find((x) => x.id === r?.id)?.pts || null;
  }

  // Rückfrage vor dem Löschen eines Bereichs oder einer Zone (1.165.0, Meldung des Nutzers 2026-12-06): aus der Liste, der Seitenleiste und
  // dem Fenster der Form; der Bereich in Home Assistant und die Sensoren bleiben
  async _askDeleteRoom(id) {
    const room = this.floor()?.rooms.find((r) => r.id === id);
    if (!room) return false;
    const key = room.area ? "plAreaDel" : "plZoneDel";
    const ok = await this.host._confirm(this._t(`${key}Title`), this._t(`${key}Text`, { name: room.name || "" }), this._t("deleteOk"), true);
    if (ok) this._deleteRoom(id);
    return ok;
  }

  _deleteRoom(id) {
    this._edit(() => {
      const f = this.floor();
      f.rooms = f.rooms.filter((r) => r.id !== id);
    });
    if (this.sel?.kind === "room" && this.sel.id === id) this.sel = null;
    this.render();
  }

  // ----- Stockwerke -----

  _suggest() {
    return this._t("plSuggest").split("|");
  }

  // Kurznamen zu den Vorschlägen (gleiche Reihenfolge, je Sprache: KG, EG, OG … / B, GF, 1F …)
  _shorts() {
    return this._t("plSuggestShort").split("|");
  }

  // Kurzname zu einem Namen: bei einem der Vorschläge sein fester Kurzname (KG, EG, OG …), sonst die ersten zwei Buchstaben
  _shortOf(name) {
    const n = name.replace(/\s+/g, " ").trim();
    const i = this._suggest().findIndex((x) => x.toLowerCase() === n.toLowerCase());
    return (i >= 0 ? this._shorts()[i] : n.slice(0, 2).toUpperCase()).slice(0, this.limits.short || 4);
  }

  openFloorsDialog() {
    this.renderFloors();
    this.host._root.getElementById("ag-plfloors").showModal();
  }

  openFloorForm(id) {
    const f = id ? this.draft.floors.find((x) => x.id === id) : null;
    this.form = { id, name: f?.name || "", short: f?.short || "", shortTouched: Boolean(f), image: f?.image || null, size: LABEL_SIZES.includes(f?.size) ? f.size : "m", icon: FLOOR_ICONS.includes(f?.icon) ? f.icon : "", sizeAll: false, busy: false, error: "", problem: "", snap: "" };
    this.form.snap = this._formSnap();
    this.renderForm();
    this._dropInit(this.host._root.getElementById("ag-plfloor"));
    this.host._root.getElementById("ag-plfloor").showModal();
    this._focus("#ag-plfloor [data-pe=fl-name]", true);
  }

  // Räume des Stockwerks im Formular mit eigener Schriftgrösse, die von der gewählten des Stockwerks abweicht. Der Schalter "Für alle Räume
  // übernehmen" erscheint nur, wenn die Grösse verstellt wurde und es solche Räume gibt (Wunsch des Nutzers 2026-12-02)
  _ownSizes(form) {
    // Seit 1.119.0 (Meldung des Nutzers 2026-12-03) auch ohne Verstellen: jede Form mit einer eigenen, abweichenden Grösse zählt
    if (!form?.id) return 0;
    const fl = this.draft.floors.find((x) => x.id === form.id);
    return fl ? fl.rooms.filter((room) => room.size).length : 0;
  }

  _sizeAllHtml(f) {
    const n = this._ownSizes(f);
    const t = (k, v) => esc(this._t(k, v));
    // Ohne eigene Grössen sagt eine Zeile, dass alle folgen (Meldung des Nutzers 2026-12-03: es war nicht zu sehen, ob etwas zu vererben ist)
    if (!n) return f.id ? `<div class="ag-t2 ag-small ag-pl-sizeall" data-pe-part="sizenote">${t("plFloorSizeAllNone")}</div>` : "";
    return `<label class="ag-orow ag-pl-sizeall"><div class="ag-otx"><b>${t("plFloorSizeAll")}</b><small>${n === 1 ? t("plFloorSizeAllHint1") : t("plFloorSizeAllHint", { count: n })}</small></div>
      <button type="button" class="ag-toggle ${f.sizeAll ? "on" : ""}" data-pe="fl-size-all" role="switch" aria-checked="${Boolean(f.sizeAll)}" aria-label="${t("plFloorSizeAll")}"></button></label>`;
  }

  _formSnap() {
    const f = this.form;
    return f ? JSON.stringify([f.name.trim(), f.short.trim(), f.image, f.size, Boolean(f.sizeAll), f.icon]) : "";
  }

  // ----- Sensor auf dem Plan: Anzeigename und "Name anzeigen" (seit 1.120.0, Wunsch des Nutzers 2026-12-03) -----

  _markOf(e) {
    for (const f of this.draft?.floors || []) {
      const m = f.marks.find((x) => x.e === e);
      if (m) return m;
    }
    return null;
  }

  openMarkForm(e) {
    const m = this._markOf(e);
    if (!m) return;
    // Ohne eigenen Anzeigenamen steht der Name des Sensors schon im Feld (1.122.0, Wunsch des Nutzers 2026-12-03: so lässt er sich einfach
    // anpassen statt neu tippen). Bleibt er unverändert, wird kein Anzeigename gespeichert (markOk): der Plan folgt weiter dem Sensor.
    this.markForm = { e, name: m.name || this._markDefault(e), label: MARK_LABELS.includes(m.label) ? m.label : "", error: "", snap: "" };
    this.markForm.snap = this._markSnap();
    this.renderMark();
    this.host._root.getElementById("ag-plmark").showModal();
    this._focus("#ag-plmark [data-pe=mk-name]", true);
  }

  // Der Name des Sensors, wie er ins Feld passt (höchstens so lang wie ein Anzeigename sein darf)
  _markDefault(e) {
    return String(this.host._realName(e) || "").replace(/\s+/g, " ").trim().slice(0, this.limits.alias || 80).trim();
  }

  _markSnap() {
    const f = this.markForm;
    return f ? JSON.stringify([f.name.replace(/\s+/g, " ").trim(), f.label]) : "";
  }

  markDirty() {
    return Boolean(this.markForm) && this._markSnap() !== this.markForm.snap;
  }

  renderMark() {
    const dlg = this.host._root.getElementById("ag-plmark");
    if (dlg && this.markForm) this.host._setHtml(dlg, this._markHtml());
  }

  _markHtml() {
    const t = (k, v) => esc(this._t(k, v));
    const f = this.markForm;
    const real = this.host._realName(f.e);
    const problem = f.error ? `<div class="ag-err ag-small" role="alert">${t(f.error)}</div>` : "";
    const opts = [["", "plMarkLabel_auto", "viewOptions"], ["on", "plMarkLabel_on", "eye"], ["off", "plMarkLabel_off", "eyeOff"]];
    return `<div class="ag-dlg-body">${iconTitle("pencil", "on", `${this._t("plMarkTitle")}: ${real}`)}
      ${chapter(this._t("plMarkAlias"), `<label class="ag-pl-field"><input class="ag-input" data-pe="mk-name" maxlength="${this.limits.alias || 80}" value="${esc(f.name)}" placeholder="${esc(real)}" autocomplete="off" aria-label="${t("plMarkAlias")}"><button type="button" class="ag-clear" data-pe="field-clear" data-for="mk-name" aria-label="${t("plClearField")}" title="${t("plClearField")}" ${f.name ? "" : "hidden"}>${ic("close", 16)}</button></label>${problem}`, this._t("plMarkAliasHint"))}
      ${chapter(this._t("plMarkLabel"), `<div class="ag-seg small ag-pl-marklabel ag-pl-stack" role="tablist" data-seg="plmarklabel" aria-label="${t("plMarkLabel")}">${opts.map(([k, label, icon]) => `<button type="button" role="tab" data-pe="mk-label" data-v="${k}" class="${f.label === k ? "on" : ""}" aria-selected="${f.label === k}">${ic(icon, 20)}<span>${t(label)}</span></button>`).join("")}</div>`, this._t("plMarkLabelHint"))}
      <div class="ag-dlg-btns"><button class="ag-btn" data-pe="mark-cancel">${ic("close", 18)}${t("cancel")}</button><button class="ag-btn primary" data-pe="mark-ok">${ic("check", 18)}${t("apply")}</button></div></div>`;
  }

  markOk() {
    const f = this.markForm;
    const m = f && this._markOf(f.e);
    if (!f || !m) return;
    const input = this.host._root.querySelector("#ag-plmark [data-pe=mk-name]");
    if (input) f.name = input.value;
    let name = f.name.replace(/\s+/g, " ").trim();
    if (name === this._markDefault(f.e)) name = ""; // unverändert vorausgefüllt: kein eigener Anzeigename
    if (name.length > (this.limits.alias || 80)) {
      f.error = "plNameEmpty";
      this.renderMark();
      return;
    }
    if ((m.name || "") !== name || (m.label || "") !== f.label) {
      this._edit(() => {
        if (name) m.name = name;
        else delete m.name;
        if (f.label) m.label = f.label;
        else delete m.label;
      });
    }
    this.markForm = null;
    this.host._closeDialog("ag-plmark");
    this.render();
  }

  floorDirty() {
    return Boolean(this.form) && this._formSnap() !== this.form.snap;
  }

  floorOk() {
    const form = this.form;
    if (!form || form.busy) return;
    const dlg = this.host._root.getElementById("ag-plfloor");
    form.name = dlg.querySelector("[data-pe=fl-name]")?.value ?? form.name;
    form.short = dlg.querySelector("[data-pe=fl-short]")?.value ?? form.short;
    const name = form.name.replace(/\s+/g, " ").trim();
    const taken = this.draft.floors.some((x) => x.id !== form.id && fold(x.name) === fold(name));
    form.problem = !name || name.length > (this.limits.name || 40) ? "plNameEmpty" : taken ? "plNameTaken" : "";
    if (form.problem) {
      this.renderForm();
      this._focus("#ag-plfloor [data-pe=fl-name]");
      return;
    }
    if (!form.id && this.draft.floors.length >= (this.limits.floors || 12)) {
      form.problem = "plFloorLimit";
      this.renderForm();
      return;
    }
    const short = (form.short.replace(/\s+/g, " ").trim() || this._shortOf(name)).slice(0, this.limits.short || 4);
    const info = form.image ? this.imgInfo(form.image) : null;
    let createdId = form.id;
    this._edit(() => {
      let fl = form.id ? this.draft.floors.find((x) => x.id === form.id) : null;
      if (!fl) {
        createdId = newId("fl");
        fl = { id: createdId, name, short, image: null, h: DEFAULT_H, marks: [], rooms: [] };
        this.draft.floors.push(fl);
      }
      fl.name = name;
      fl.short = short;
      if (form.size === "m") delete fl.size;
      else fl.size = form.size;
      if (form.icon) fl.icon = form.icon;
      else delete fl.icon;
      // "Für alle Räume übernehmen" (1.118.0): die Räume verlieren ihre eigene Grösse und folgen wieder dem Stockwerk
      if (form.sizeAll && this._ownSizes(form) > 0) for (const room of fl.rooms) delete room.size;
      const oldH = fl.h;
      // Ein anderes Planbild (oder keines): der Zuschnitt beider Ansichten gehörte zum alten Bild (2.13.0)
      if (fl.image !== form.image) {
        if (fl.crop) delete fl.view;
        delete fl.crop;
        if (fl.model?.crop) delete fl.model.crop;
        if (fl.model) dropModelFixes(fl.model);
      }
      fl.image = form.image;
      if (info) fl.h = heightOf(info.w, info.h);
      // Anderes Seitenverhältnis: Sensoren und Räume bleiben im Verhältnis zum Bild an ihrem Platz
      if (fl.h !== oldH && oldH > 0) {
        const k = fl.h / oldH;
        const scaleY = (y) => clamp(Math.round(y * k), 0, fl.h);
        for (const m of fl.marks) m.y = scaleY(m.y);
        for (const room of fl.rooms) {
          room.pts = room.pts.map(([x, y]) => [x, scaleY(y)]);
          // Der manuelle Punkt des Namens (seit 1.141.0) gehört zur Form und geht mit (1.141.1, Code-Review): sonst stand der Name neben ihr, und
          // bei einem kürzeren Bild lag er ausserhalb des Plans, der Server lehnte das Speichern ab, ohne dass man sah warum. Ebenso der gemerkte
          // Punkt eines ausgeschalteten Namens (er kommt beim Einschalten zurück); er steht nicht im Entwurf, darum hier und nicht im Rückgängig
          if (room.label === "manual" && Number.isFinite(room.ly)) room.ly = scaleY(room.ly);
          const last = this._lastPos.get(room.id);
          if (last?.at) last.at = [last.at[0], scaleY(last.at[1])];
        }
      }
    });
    this.floorId = createdId;
    this.sel = null;
    this.drawing = null;
    this.form = null;
    this.host._closeDialog("ag-plfloor");
    this.render();
    this.renderFloors();
  }

  async _deleteFloor(id) {
    const fl = this.draft.floors.find((x) => x.id === id);
    if (!fl) return;
    // Immer fragen, auch bei einem leeren Stockwerk (1.165.0: "Löschen fragt immer"); der Text nennt den Namen
    const text = fl.marks.length || fl.rooms.length
      ? this._t("plDeleteText", { name: fl.name, rooms: this._nRooms(fl.rooms), sensors: this._nSensors(fl.marks.length) })
      : this._t("plDeleteTextEmpty", { name: fl.name });
    if (!(await this.host._confirm(this._t("plDeleteTitle"), text, this._t("deleteOk"), true))) return;
    if (!this.draft.floors.some((x) => x.id === id)) return;
    this._edit(() => (this.draft.floors = this.draft.floors.filter((x) => x.id !== id)));
    this.drawing = null;
    this.sel = null;
    this._fixSel();
    this.render();
    this.renderFloors();
  }

  // Stockwerk am Greifer ziehen (seit 1.177.0, Meldung des Nutzers 2026-12-08: der Greifer tat nichts). Wie die Spalten im Fenster "Ansicht": während des
  // Ziehens wird nichts neu gezeichnet, nur die Linie wandert; die Reihenfolge ändert erst beim Loslassen, als ein Rückgängig-Schritt
  _floorGrab(ev) {
    const grip = ev.target?.closest?.('#ag-plfloors [data-pe="floor-grip"]');
    if (!grip || this.fdrag || (ev.pointerType === "mouse" && ev.button !== 0)) return false;
    const row = grip.closest(".ag-pl-floorrow");
    const box = row?.parentElement;
    if (!box) return false;
    ev.preventDefault();
    const line = box.ownerDocument.createElement("i");
    line.className = "ag-col-drop";
    line.hidden = true;
    line.setAttribute("aria-hidden", "true");
    box.appendChild(line);
    row.classList.add("drag");
    box.classList.add("sorting");
    try {
      grip.setPointerCapture(ev.pointerId);
    } catch {
      /* ohne Zeigerfang: die Zuhörer am Fenster reichen */
    }
    this.fdrag = { id: ev.pointerId, floor: row.dataset.id, row, box, line, grip, y: ev.clientY, slot: null, from: -1 };
    this._floorPlace();
    return true;
  }

  // Vor welcher Zeile eingefügt würde (0 bis Anzahl); an der eigenen Stelle gibt es keine Linie
  _floorPlace() {
    const d = this.fdrag;
    const rows = [...d.box.querySelectorAll(":scope > .ag-pl-floorrow")];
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

  _floorDrop(ev) {
    const d = this.fdrag;
    if (ev && ev.pointerId !== undefined && ev.pointerId !== d.id) return;
    this.fdrag = null;
    try {
      d.grip.releasePointerCapture(d.id);
    } catch {
      /* schon frei */
    }
    d.line.remove();
    d.row.classList.remove("drag");
    d.box.classList.remove("sorting");
    if (ev?.type === "pointercancel" || d.slot === null) return;
    const list = this.draft.floors;
    const from = list.findIndex((x) => x.id === d.floor);
    if (from < 0) return;
    const to = d.slot > from ? d.slot - 1 : d.slot;
    this._edit(() => {
      const [floor] = list.splice(from, 1);
      list.splice(to, 0, floor);
    });
    this.render();
    this.renderFloors();
    this._focusFloorGrip(d.floor);
  }

  _focusFloorGrip(id) {
    [...(this.host._root.querySelectorAll('#ag-plfloors [data-pe="floor-grip"]') || [])].find((b) => b.dataset.id === id)?.focus({ preventScroll: true });
  }

  _moveFloor(id, dir) {
    const list = this.draft.floors;
    const i = list.findIndex((x) => x.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    this._edit(() => [list[i], list[j]] = [list[j], list[i]]);
    this.render();
    this.renderFloors();
  }

  // Bild für das Formular: vorbereiten, hochladen, merken
  async pickImage(file) {
    const form = this.form;
    if (!form || !file) return;
    form.busy = true;
    form.error = "";
    this.renderForm();
    try {
      const prep = await prepareImage(file);
      const body = new FormData();
      body.append("file", prep.blob, prep.blob.type === "image/jpeg" ? "plan.jpg" : prep.blob.type === "image/webp" ? "plan.webp" : "plan.png");
      let res;
      try {
        res = await this.host._hass.fetchWithAuth("/api/alarmageddon/plan_images", { method: "POST", body });
      } catch {
        throw { code: "network" };
      }
      let json = null;
      try {
        json = await res.json();
      } catch {
        /* keine lesbare Antwort */
      }
      if (!res.ok || !json?.image) throw { code: res.status === 401 ? "unauthorized" : json?.error || "server" };
      const img = json.image;
      this.imgs[img.id] = { w: img.w, h: img.h, size: img.size, url: img.url };
      this.plan.setBlob(img.id, prep.blob);
      form.image = img.id;
      form.fileName = file.name || "";
    } catch (err) {
      form.error = err?.code || "unreadable";
    } finally {
      form.busy = false;
      if (this.form === form) this.renderForm();
    }
  }

  // ----- Speichern -----

  // Gespeichert ist genau der Stand beim Tippen auf "Speichern" (2.40.0, Review LOG-50): gearbeitet werden darf weiter, während die Antwort aussteht.
  // Was seither dazukam, ist danach eine offene Änderung und der Editor bleibt offen; bis 2.39.1 galt es als gespeichert und war weg
  async save({ stay = false, changed = null } = {}) {
    if (this.busy || !this.dirty()) return false;
    const h = this.host;
    const draft = this.draft;
    const sent = snapOf(draft.floors);
    const drawing = this.drawing;
    this.busy = true;
    this.error = "";
    this._nudgeKey = null; // ein Pfeil danach ist ein eigener Schritt, auch wenn man die Taste hält: "Rückgängig" führt so genau zum gesendeten Stand
    this.renderFoot();
    try {
      // Eine eigene Kopie: ist die Verbindung gerade unterbrochen, verschickt Home Assistant das Objekt erst später
      const res = await h._hass.callWS({ type: "alarmageddon/save_plans", entry_id: this.entry, floors: JSON.parse(sent), base_rev: this.baseRev });
      h._data.plans = res.plans;
      if (this.draft !== draft) {
        // Inzwischen geschlossen (und vielleicht wieder geöffnet): ein neuer Entwurf folgt den Daten wie nach jedem Abruf
        h._toast(this._t("plSaved"));
        this.onData();
        return true;
      }
      this.busy = false;
      this.base = sent;
      this.baseRev = res.plans?.systems?.[this.entry]?.rev ?? this.baseRev;
      this.conflict = false; // ein Abruf zwischen Speichern und Antwort sah die eigene neue Revision als fremde (Review LOG-56)
      const now = snapOf(draft.floors);
      [this.undoStack, this.redoStack] = stepsSince(sent, now, this.undoStack, this.redoStack);
      // Auch Eingaben in einem Fenster darüber und eine eben begonnene Form gingen beim Schliessen verloren
      const above = ["ag-plfloor", "ag-plroom", "ag-plmark", ...(stay ? [] : ["ag-pl3d"])].map((id) => h._root.getElementById(id));
      const open = now !== sent || Boolean(changed?.()) || above.some((dlg) => dlg?.open && h._dlgDirty(dlg)) || Boolean(this.drawing && this.drawing !== drawing);
      // Zwischenspeichern aus dem 3D-Fenster (2.20.0, Wunsch des Nutzers 2026-12-15): der Editor bleibt offen, der gespeicherte Stand ist die neue Grundlage
      if (stay) this.render();
      else if (open || h.plan3dEdit?.active) this.renderFoot(); // nur die Fusszeile: vielleicht zieht der Finger gerade etwas
      else this.close();
      h._toast(this._t(open ? "plSavedOpen" : "plSaved"));
      return true;
    } catch (err) {
      if (this.draft !== draft) return false;
      this.busy = false;
      if (err?.code === "rev_conflict") this.conflict = true;
      else {
        const key = `plErr_${err?.code}`;
        const text = this._t(key);
        this.error = text !== key ? text : this._t("plSaveFailed", { message: String(err?.message || err?.code || err) });
      }
      this.onData(); // neue Daten, die während des Speicherns kamen (dort warten sie)
      this.renderFoot();
      return false;
    }
  }

  async reload() {
    await this.host._fetch();
    this._rebase();
    this.error = "";
    this.render();
  }

  // ----- Darstellung -----

  // Der Fokus bleibt auf dem Knopf, den man gerade benutzt hat (das Fenster wird neu gezeichnet): sonst gingen die Pfeiltasten ins Leere
  _focusKey(el) {
    if (!el?.dataset?.pe) return "";
    const d = el.dataset;
    return `[data-pe="${d.pe}"]${["id", "tool", "step", "dx", "dy", "v", "i"].filter((k) => d[k] !== undefined).map((k) => `[data-${k}="${CSS.escape(d[k])}"]`).join("")}`;
  }

  render() {
    if (!this.active) return;
    const dlg = this.dlg;
    if (!dlg) return;
    const had = this.host._root.activeElement;
    const key = had && dlg.contains(had) ? this._focusKey(had) : "";
    // Das grosse Planbild nicht bei jedem Neuzeichnen neu aufbauen (Hänger beim Werkzeugwechsel): das alte Element kommt an die Stelle des neuen
    const oldImg = dlg.querySelector(".ag-pl-img");
    // Die Seitenleiste ist am Computer ein eigener Rollbereich: ohne das sprang sie bei jedem Neuzeichnen nach oben (Meldung des Nutzers 2026-12-10,
    // eine Korrektur unter "Erkannte Wände" holte die Liste jedes Mal an den Anfang)
    const sideTop = dlg.querySelector("[data-pe-part=side]")?.scrollTop || 0;
    this.host._setHtml(dlg, this._html());
    const side = dlg.querySelector("[data-pe-part=side]");
    if (side && sideTop) {
      side.scrollTop = sideTop;
      // Vorschau und Karte füllen sich erst nach dem Zeichnen: im nächsten Bild noch einmal, falls der Browser die Stelle gekürzt hat
      requestAnimationFrame(() => { if (side.isConnected && side.scrollTop !== sideTop) side.scrollTop = sideTop; });
    }
    try {
      const fresh = dlg.querySelector(".ag-pl-img");
      if (oldImg && fresh && oldImg !== fresh && oldImg.getAttribute("src") === fresh.getAttribute("src")) {
        oldImg.style.cssText = fresh.style.cssText; // die Lage des Bildes kann sich geändert haben (Rückgängig, Zurücksetzen)
        fresh.replaceWith(oldImg);
      }
    } catch { /* nur Zugabe: bleibt das neue Bild, ist nur der Aufbau langsamer */ }
    this.host._placePills?.(true);
    this._applyView();
    this._mount3d();
    if (key && !dlg.contains(this.host._root.activeElement)) dlg.querySelector(key)?.focus({ preventScroll: true });
  }

  // Nur die Fläche (beim Ziehen und mit den Pfeilen): nie das ganze Fenster, sonst reisst eine Geste ab
  renderStage() {
    const part = this.dlg?.querySelector("[data-pe-part=stage]");
    const f = this.floor();
    if (!part || !f) return;
    this.host._lastHtml.delete(this.dlg);
    // Das Planbild bleibt dasselbe Element (Review 2026-12-14, PPLAN-10): ein neues <img> dekodiert neu und ist am iPhone kurz leer, bei jedem Bild einer Geste
    this.plan.keepImages(part, () => { part.innerHTML = this._mainHtml(f); });
    if (this.d3) this._mount3d();
    const bar = this.dlg.querySelector("[data-pe-part=alignbar]");
    if (bar) bar.innerHTML = this._alignBarHtml(f);
    this._applyView();
  }

  renderFoot() {
    const foot = this.dlg?.querySelector("[data-pe-part=foot]");
    if (!foot) return;
    this.host._lastHtml.delete(this.dlg);
    const html = this._footHtml();
    if (foot._agHtml === html) return;
    // Ein Knopf der Fusszeile mit dem Fokus behält ihn (Pfeiltasten nach "Rückgängig" zeichnen sie neu; ohne Fokus im Fenster wirkten sie nicht mehr)
    const had = this.host._root.activeElement;
    const key = had && foot.contains(had) ? had.dataset?.pe : null;
    foot.innerHTML = html;
    foot._agHtml = html;
    if (key) foot.querySelector(`[data-pe="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }

  // Nur Filter und Zeilen (beim Tippen in der Suche): das Suchfeld behält den Fokus; die Zahlen folgen der Suche
  renderTray() {
    const rows = this.dlg?.querySelector("[data-pe-part=trayrows]");
    if (!rows) return;
    this.host._lastHtml.delete(this.dlg);
    const filters = this.dlg.querySelector("[data-pe-part=trayfilter]");
    if (filters) filters.innerHTML = this._trayFilterHtml();
    rows.innerHTML = this._trayRows();
  }

  // Nur Zahl und Zeilen der Liste "Bereiche und Zonen" (beim Tippen in der Suche): das Suchfeld behält den Fokus
  renderRooms() {
    const rows = this.dlg?.querySelector("[data-pe-part=roomlist]");
    if (!rows) return;
    this.host._lastHtml.delete(this.dlg);
    const f = this.floor();
    const count = this.dlg.querySelector("[data-pe-part=roomscount]");
    if (count) count.textContent = this._roomsCount(f);
    rows.innerHTML = this._roomListRows(f);
  }

  renderFloors() {
    const dlg = this.host._root.getElementById("ag-plfloors");
    if (dlg) this.host._setHtml(dlg, this._floorsHtml());
  }

  // Planbild aus dem Explorer in die grüne Fläche ziehen (seit 1.177.0, Wunsch des Nutzers 2026-12-08). Die Zuhörer hängen einmal am Fenster, das bleibt,
  // während sein Inhalt neu gezeichnet wird. Jede gezogene Datei im Fenster wird abgefangen: ohne preventDefault öffnet der Browser die Datei selbst und
  // verlässt Home Assistant. Genommen wird nur, was auf der Fläche losgelassen wird, und nur die erste Datei; geprüft wird wie bei "Bild wählen"
  _dropInit(dlg) {
    if (!dlg || dlg._agDrop) return;
    dlg._agDrop = true;
    const zone = (target) => target?.closest?.(".ag-pl-drop") || null;
    const files = (ev) => [...(ev.dataTransfer?.types || [])].includes("Files");
    const free = () => Boolean(this.form) && !this.form.busy;
    dlg.addEventListener("dragover", (ev) => {
      if (!files(ev)) return;
      ev.preventDefault();
      const ok = Boolean(zone(ev.target)) && free();
      ev.dataTransfer.dropEffect = ok ? "copy" : "none";
      this._dropOver(dlg, ok);
    });
    dlg.addEventListener("dragleave", (ev) => {
      if (!zone(ev.relatedTarget)) this._dropOver(dlg, false);
    });
    dlg.addEventListener("drop", (ev) => {
      if (!files(ev)) return;
      ev.preventDefault();
      this._dropOver(dlg, false);
      if (!zone(ev.target) || !free()) return;
      const file = ev.dataTransfer.files?.[0];
      if (file) this.pickImage(file);
    });
  }

  _dropOver(dlg, on) {
    dlg.querySelector(".ag-pl-drop")?.classList.toggle("over", on);
  }

  renderForm() {
    const dlg = this.host._root.getElementById("ag-plfloor");
    if (dlg && this.form) this.host._setHtml(dlg, this._formHtml());
  }

  // Nur Filter und Zeilen (beim Tippen und Filtern): das Suchfeld behält den Fokus, ein offenes Formular seinen Inhalt
  _renderRoomList(withRows = true) {
    const dlg = this.host._root.getElementById("ag-plroom");
    if (!dlg || !this.roomForm) return;
    this.host._lastHtml.delete(dlg);
    const chips = dlg.querySelector("[data-pe-part=roomchips]");
    const rows = dlg.querySelector("[data-pe-part=roomrows]");
    if (chips) chips.innerHTML = this._roomChips();
    if (rows && withRows) rows.innerHTML = this._roomRows();
  }

  _selRoom() {
    return this.sel?.kind === "room" ? this.floor()?.rooms.find((r) => r.id === this.sel.id) || null : null;
  }

  renderRoom() {
    const dlg = this.host._root.getElementById("ag-plroom");
    if (dlg && this.roomForm) this.host._setHtml(dlg, this._roomHtml());
  }

  // Auf dem Handy liegt die Liste unter der Fläche: nach der Wahl eines Sensors die Fläche in den Blick holen (dort wird getippt)
  _showStage() {
    if (!this.host.hasAttribute("narrow")) return;
    requestAnimationFrame(() => this.dlg?.querySelector("[data-pe-stage]")?.scrollIntoView({ block: "center", behavior: "smooth" }));
  }

  // Die Ablage steht im Reiter "Sensoren": "Platzieren" holt ihn nach vorn (seit 1.168.1, Wunsch des Nutzers 2026-12-07); eine gewählte Form fällt
  // dabei weg wie bei jedem Wechsel auf diesen Reiter (1.123.0). Gibt zurück, ob sich etwas geändert hat.
  _sensorsTab() {
    if (this.sideTab === "sensors") return false;
    this.sideTab = "sensors";
    if (this.sel?.kind === "room") this.sel = null;
    return true;
  }

  // Auf dem Handy die Ablage der Sensoren in den Blick holen (sie liegt unter der Fläche)
  _showTray() {
    if (this._sensorsTab()) this.render();
    if (!this.host.hasAttribute("narrow")) return;
    requestAnimationFrame(() => this.dlg?.querySelector("[data-pe-part=side]")?.scrollIntoView({ block: "start", behavior: "smooth" }));
  }

  _focus(selector, select = false) {
    requestAnimationFrame(() => {
      const el = this.host._root.querySelector(selector);
      if (!el) return;
      el.focus({ preventScroll: true });
      if (select) el.select?.();
    });
  }

  _name(id) {
    return this.host._name(id);
  }

  _fmtPct(v, base) {
    return ((v / base) * 100).toLocaleString(this.host._hass?.locale?.language || this.host._lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  }

  _html() {
    const t = (k, v) => esc(this._t(k, v));
    const f = this.floor();
    // Drei Werkzeuge (1.166.0, Wunsch und Entscheide des Nutzers 2026-12-06, Mockups werkzeuge-plan-v1 bis -v4): Verschieben, Platzieren, Zeichnen.
    // Was zu einem Werkzeug gehört, steht nur dann, wenn es gebraucht wird, in einer zweiten Leiste darunter (linksbündig, mit Abstand): beim Zeichnen
    // die Form, bei einer gewählten Form die Art, sie zu bearbeiten; beides "Rechteck" oder "Freie Form"
    const drawingTool = this.tool === "rect" || this.tool === "poly";
    const tools = [["select", "plToolSelect", "move"], ["sensor", "plToolPlace", "sensor"], ["draw", "plToolDraw", "poly"]];
    const toolOn = (k) => (k === "draw" ? drawingTool : this.tool === k);
    const selRoom = this.tool === "select" && this.sel?.kind === "room" ? f?.rooms.find((r) => r.id === this.sel.id) : null;
    // Die von Hand gewählte Art gilt nur für die gewählte Form: wird sie abgewählt oder eine andere gewählt, beginnt die nächste wieder als Rechteck
    if (this.modeFor && this.modeFor.id !== (this.sel?.kind === "room" ? this.sel.id : null)) this.modeFor = null;
    const mode = selRoom ? this._editMode(selRoom) : "";
    const sub = drawingTool
      ? { kind: "tool", label: t("plShapeBar"), items: [["rect", "plShapeRect", "rect", this.tool === "rect"], ["poly", "plShapeFree", "poly", this.tool === "poly"]] }
      : selRoom ? { kind: "mode", label: t("plEditAs"), items: [["rect", "plShapeRect", "rect", mode === "rect"], ["free", "plShapeFree", "poly", mode === "free"]] } : null;
    const subAttrs = (v) => (sub.kind === "tool" ? `data-pe="tool" data-tool="${v}"` : `data-pe="shape-mode" data-v="${v}"`);
    // Am Handy gestapelt: Symbol oben, Name darunter (1.163.0, Wunsch des Nutzers 2026-12-06: die Werkzeuge waren ohne Beschriftung)
    const toolbar = `<div class="ag-seg small ag-pl-tools ${this.host.hasAttribute("narrow") ? "ag-pl-stack" : ""}" role="tablist" data-seg="pltool">${tools.map(([k, label, icon]) => `<button role="tab" data-pe="tool" data-tool="${k}" class="${toolOn(k) ? "on" : ""}" aria-selected="${toolOn(k)}" title="${t(label)}" aria-label="${t(label)}">${ic(icon, 20)}<span>${t(label)}</span></button>`).join("")}</div>`;
    const subbar = sub ? `<div class="ag-seg small ag-pl-subbar" role="tablist" aria-label="${sub.label}" data-seg="plsub" data-sub="${sub.kind}">${sub.items.map(([v, label, icon, on]) => `<button role="tab" ${subAttrs(v)} class="${on ? "on" : ""}" aria-selected="${on}">${ic(icon, 18)}<span>${t(label)}</span></button>`).join("")}</div>` : "";
    // Rückgängig und Wiederholen stehen seit 1.154.0 in der Fusszeile (Wunsch des Nutzers 2026-12-05, wie bei Aktionen und Überwachung)
    const bar = `<div class="ag-pl-bar ag-pl-toolbar">${toolbar}${subbar}</div>`;
    // "Stockwerk hinzufügen" ist der letzte Knopf der Leiste (1.163.0, Variante C des Mockups stockwerk-plus-v1, Entscheid des Nutzers 2026-12-06):
    // nach einem feinen Trennstrich ein grüner Kreis mit weissem Plus. Eine Aktion, kein Stockwerk: nie die Kapsel, nie Ziel beim Ziehen (data-seg-skip);
    // die Stockwerke bleiben gleich breit, das Plus nimmt nur seinen Platz
    // "Stockwerke verwalten" ist ein eckiger Knopf mit Text und dem Symbol der Stockwerke (1.167.0, Mockup stockwerke-knopf-v1, Variante B, Entscheid des
    // Nutzers 2026-12-07): kein zweiter Stift im Editor, man kam mit einem Stift hinein; die Kachel mit den Ebenen vor der Leiste fällt dafür weg
    const floors = this.draft.floors;
    const strip = `<div class="ag-pl-bar"><div class="ag-pl-floors">
      <div class="ag-seg small ag-pl-strip" role="tablist" data-seg="plfloor" style="grid-template-columns: repeat(${floors.length}, minmax(0, 1fr)) auto">${floors.map((x) => `<button role="tab" data-pe="floor" data-id="${esc(x.id)}" class="${f && x.id === f.id ? "on" : ""}" aria-selected="${Boolean(f && x.id === f.id)}" title="${esc(x.name)}">${floorIcon(x)}<span>${esc(this.host.hasAttribute("narrow") ? x.short : x.name)}</span></button>`).join("")}<button type="button" role="button" class="ag-pl-add" data-pe="floor-add" data-seg-skip title="${t("plAddFloorTip")}" aria-label="${t("plAddFloorTip")}">${ic("plus", 20)}</button></div>
      <button class="ag-btn ag-toolbtn ag-pl-floorsbtn" data-pe="floors" title="${t("plManageFloors")}" aria-label="${t("plManageFloors")}">${ic("layers", 18)}<span>${t(this.host.hasAttribute("narrow") ? "plFloorsTitle" : "plManageFloors")}</span></button></div></div>`;
    // Werkzeug "Sensor" ohne gewählten Sensor (Meldung des Nutzers 2026-12-01: "geht am Handy nicht"): nie still bleiben, sondern sagen, was zu tun ist; auf dem Handy liegt die Ablage unter der Fläche
    const toolHint = f && this.tool === "sensor" && !this.pick
      ? `<div class="ag-pl-note ag-pl-toolhint" role="status">${ic("info", 18)}<span>${t("plToolSensorHint")}</span>${this.host.hasAttribute("narrow") ? `<button class="ag-btn" data-pe="show-tray">${t("plShowTray")}</button>` : ""}</div>`
      : "";
    const wide = !this.host.hasAttribute("narrow");
    // Am Computer (1.114.0, Variante A des Mockups "Plan bearbeiten"): Werkzeuge links, die Fläche in fester Höhe mit Zoom, ziehbarer Trenner, rechts die Seitenleiste
    // Hinweis und Zoomleiste stehen unter der Fläche, nie auf dem Plan (seit 1.168.1, Meldung des Nutzers 2026-12-07: sie deckten Griffe und die Grösse ab)
    // Am Computer stehen die Wahlen der zweiten Leiste eingerückt unter ihrem Werkzeug
    const railBtn = (attrs, on, icon, label) => `<button class="ag-iconbtn ${on ? "on" : ""}" ${attrs} title="${t(label)}" aria-label="${t(label)}" aria-pressed="${on}">${ic(icon, 22)}<span>${t(label)}</span></button>`;
    const railSub = (k) => (sub && ((k === "draw" && sub.kind === "tool") || (k === "select" && sub.kind === "mode"))
      ? `<div class="ag-pl-railsub" role="group" aria-label="${sub.label}" data-sub="${sub.kind}">${sub.items.map(([v, label, icon, on]) => railBtn(subAttrs(v), on, icon, label)).join("")}</div>`
      : "");
    const rail = `<div class="ag-pl-rail" role="toolbar">${tools.map(([k, label, icon]) => railBtn(`data-pe="tool" data-tool="${k}"`, toolOn(k), icon, label) + railSub(k)).join("")}</div>`;
    const body = f
      ? (wide
        ? `<div class="ag-pl-work" style="--pl-side:${this.sideW}px">${rail}<div class="ag-pl-vpcol"><div class="ag-pl-vp" data-pe-vp><div class="ag-pl-main" data-pe-part="stage">${this._mainHtml(f)}</div></div><div class="ag-pl-vpbar">${this._zoomHtml()}</div></div>
          <div class="ag-pl-grip" data-pe-grip role="separator" aria-orientation="vertical" tabindex="0" title="${t("plGripTip")}" aria-label="${t("plGripTip")}"></div><div class="ag-pl-side" data-pe-part="side">${this._sideHtml(f)}</div></div>`
        : `<div class="ag-pl-grid"><div class="ag-pl-vpwrap"><div class="ag-pl-vp" data-pe-vp style="--plh:${f.h}"><div class="ag-pl-main" data-pe-part="stage">${this._mainHtml(f)}</div></div><div class="ag-pl-zoomrow">${this._zoomHtml()}</div><div data-pe-part="alignbar">${this._alignBarHtml(f)}</div></div><div class="ag-pl-side" data-pe-part="side">${this._sideHtml(f)}</div></div>`)
      : `<div class="ag-card ag-pl-empty"><span class="ag-oav on" style="width:56px;height:56px;border-radius:18px" aria-hidden="true">${ic("layers", 30)}</span><h2>${t("plNoPlanTitle")}</h2><p class="ag-t2">${t("plNoPlanText")}</p>
        <button class="ag-btn primary" data-pe="floor-add">${ic("plus", 18)}${t("plAddFloor")}</button></div>`;
    return `<div class="ag-dlg-body ag-pl-ed">${iconTitle("pencil", "on", this._t("plEditTitle"))}<div class="ag-pl-sub">${t("plEditHint")}</div>
      ${f && !wide ? bar : ""}${toolHint}${strip}${body}</div><div class="ag-pl-foot" data-pe-part="foot">${this._footHtml()}</div>`;
  }

  _footHtml() {
    const t = (k, v) => esc(this._t(k, v));
    const n = this.changes();
    const left = steadyText(n ? `<span class="ag-pl-cnt dirty">${t(n === 1 ? "plChanges1" : "plChangesN", { count: n })}</span>` : `<span class="ag-pl-cnt ag-t2">${t("plNoChanges")}</span>`,
      [["ag-pl-cnt ag-t2", this._t("plNoChanges")], ["ag-pl-cnt dirty", this._t("plChanges1")], ["ag-pl-cnt dirty", this._t("plChangesN", { count: 88 })]]);
    const note = this.conflict
      ? `<span class="ag-err"><b>${t("plConflictTitle")}</b> ${t("plConflictText")} <button class="ag-btn" data-pe="reload">${ic("refresh", 18)}${t("plReload")}</button></span>`
      : this.error ? `<span class="ag-err">${esc(this.error)}</span>` : "";
    const narrow = this.host.hasAttribute("narrow");
    const undo = `<button class="ag-btn ag-undobtn" data-pe="undo" title="${t("plUndo")}" aria-label="${t("plUndo")}" ${this.undoStack.length ? "" : "disabled"}>${ic("undo", 18)}${narrow ? "" : t("plUndo")}</button>
      <button class="ag-btn ag-undobtn" data-pe="redo" title="${t("plRedo")}" aria-label="${t("plRedo")}" ${this.redoStack.length ? "" : "disabled"}><span style="display:grid;transform:scaleX(-1)">${ic("undo", 18)}</span>${narrow ? "" : t("plRedo")}</button>`;
    return `${note}${left}${undo}<span class="ag-grow"></span><span class="ag-pl-fbtns"><button class="ag-btn" data-pe="cancel">${ic("close", 18)}${t(n ? "cancel" : "close")}</button>
      <button class="ag-btn primary" data-pe="save" ${n && !this.busy && !this.conflict ? "" : "disabled"}>${ic("floppy", 18)}${t("save")}</button></span>`;
  }

  // Kann das Stockwerk im Editor in 3D gezeigt werden? (Modell an, WebGL)
  _can3d(f) {
    const p3 = this.host.plan.p3;
    // Auch nicht, solange der Kontext der Vorschau verloren ist oder ihre Programme nicht laufen (Review 2026-12-14, P3D-1, P3D-11)
    return Boolean(f?.image && f.model?.on && p3?.webglOk?.() && this._m3scene?.ok !== false);
  }

  // Hauptfläche: der flache Plan oder, in 3D (2.13.0), dieselbe Zeichenfläche wie die Vorschau des Kapitels, gross
  _mainHtml(f) {
    if (this.d3 && this._can3d(f)) {
      const wait = this.host.plan.geoState(f) !== "ready" ? `<span class="ag-pl-load" aria-hidden="true">${ic("refresh", 22)}</span>` : "";
      return `<div class="ag-pl-m3main" data-pe-m3prev>${wait}</div>`;
    }
    return this._stageHtml(f);
  }

  // Blickwinkel der Fläche in 3D, wie er als Standard gespeichert würde (ganze Zahlen; Standardwerte und 0 nie)
  _cam3dTarget(f) {
    const c = this._m3cam;
    const p3 = this.host.plan.p3;
    if (!c || !p3) return undefined;
    const px = Math.round(c.px || 0), py = Math.round(c.py || 0);
    const cam = { a: Math.round(c.a), t: Math.round(c.t), z: Math.round(c.z), ...(px ? { px } : {}), ...(py ? { py } : {}) };
    const d = p3.CAM_DEFAULT;
    return cam.a === d.a && cam.t === d.t && cam.z === d.z && !px && !py ? null : cam;
  }

  // "Ansicht als Standard festlegen" in 3D: frei, sobald der Blickwinkel vom gespeicherten abweicht (oder ein altes "startet in 2D" besteht)
  _keep3dOff(f) {
    const target = this._cam3dTarget(f);
    if (target === undefined) return true;
    return JSON.stringify(target) === JSON.stringify(f?.model?.cam || null) && f?.model?.std !== "2d";
  }

  _paintKeep3d() {
    const btn = this.dlg?.querySelector("[data-pe=view-keep3d]");
    const off = this._keep3dOff(this.floor());
    if (btn && btn.disabled !== off) btn.disabled = off;
  }

  _stageHtml(f) {
    const H = f.h;
    const pct = ([x, y]) => `left:${x / 10}%;top:${(y / H) * 100}%`;
    const d = this.drawing;
    let svg = "";
    let extra = "";
    if (d) {
      const pts = this._drawPoints();
      const poly = d.rect ? pts : d.cur ? [...d.pts, d.cur] : d.pts;
      const attr = poly.map((p) => p.join(",")).join(" ");
      if (poly.length >= 3) svg += `<polygon class="ag-pl-draw" points="${attr}"/>`;
      else if (poly.length === 2) svg += `<polyline class="ag-pl-draw" style="fill:none" points="${attr}"/>`;
      if (!d.rect) extra += d.pts.map((p, i) => `<span class="ag-pl-h ${i === 0 ? "first" : ""}" data-pe-handle="${i}" style="${pct(p)}"></span>`).join("");
      else if (d.a) extra += `<span class="ag-pl-h on" style="${pct(d.a)}"></span>`;
      if (d.cur) extra += this._cross(d.cur, H, this._t("plCoord", { n: d.rect ? (d.a ? 2 : 1) : d.pts.length + 1, x: this._fmtPct(d.cur[0], W), y: this._fmtPct(d.cur[1], H) }));
    } else if (this._alignFor(f)) {
      // Vorschlag von "Automatisch ausrichten": gestrichelt über der Form, die bis "Übernehmen" bleibt, wie sie ist (keine Griffe)
      svg += `<polygon class="ag-pl-draw ag-pl-alignprev" data-pe-align points="${this.align.pts.map((p) => p.join(",")).join(" ")}"/>`;
    } else if (this.sel?.kind === "room") {
      const room = f.rooms.find((r) => r.id === this.sel.id);
      if (room && this._editMode(room) === "rect") {
        // Rechteck (1.166.0): ein gestrichelter Rahmen um die ganze Form mit acht eckigen Griffen; keine Ecken einzeln, kein Punkt zum Einfügen
        const b = boxOf(room.pts);
        const fr = this.sel.frame ?? null;
        extra += `<span class="ag-pl-frame" style="left:${b.x0 / 10}%;top:${(b.y0 / H) * 100}%;width:${(b.x1 - b.x0) / 10}%;height:${((b.y1 - b.y0) / H) * 100}%"></span>`;
        extra += framePoints(b).map((p, i) => `<span class="ag-pl-h sq ${fr === i ? "on" : ""}" data-pe-frame="${i}" style="${pct(p)}"></span>`).join("");
        if (fr !== null) extra += this._chip(framePoints(b)[fr], H, this._t("plFrameSize", { w: this._fmtPct(b.x1 - b.x0, W), h: this._fmtPct(b.y1 - b.y0, H) }));
      } else if (room) {
        extra += room.pts.map((p, i) => `<span class="ag-pl-h ${this.sel.corner === i ? "on" : ""}" data-pe-handle="${i}" style="${pct(p)}"></span>`).join("");
        // Freie Form: ein Plus zwischen zwei Ecken fügt einen Punkt ein
        extra += room.pts.map((p, i) => {
          const q = room.pts[(i + 1) % room.pts.length];
          return `<span class="ag-pl-h mid" data-pe-mid="${i}" style="${pct([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2])}"></span>`;
        }).join("");
        if (this.sel.corner !== null) {
          const c = room.pts[this.sel.corner];
          extra += this._chip(c, H, this._t("plCoord", { n: this.sel.corner + 1, x: this._fmtPct(c[0], W), y: this._fmtPct(c[1], H) }));
        }
      }
    }
    // Zuschnitt des Planbilds (2.13.0): ausserhalb abgedunkelt, im Werkzeug mit Rahmen und acht Griffen
    if (f.image && (this.cropping || Array.isArray(f.crop))) {
      const [x0, y0, x1, y1] = this._cropOf(f);
      svg += `<path class="ag-pl-cropdim" fill-rule="evenodd" d="M-2000,-2000H3000V${H + 2000}H-2000Z M${x0},${y0}V${y1}H${x1}V${y0}Z"/>`;
      if (this.cropping) {
        const b = { x0, y0, x1, y1 };
        extra += `<span class="ag-pl-frame ag-pl-cropframe" data-pe-cropframe style="left:${x0 / 10}%;top:${(y0 / H) * 100}%;width:${(x1 - x0) / 10}%;height:${((y1 - y0) / H) * 100}%"></span>`;
        extra += framePoints(b).map((p, i) => `<span class="ag-pl-h sq" data-pe-crop="${i}" style="${pct(p)}"></span>`).join("");
      }
    }
    // Vorschläge von "Räume erkennen" (1.180.0): gestrichelt mit Nummer, abgewählte grau; nur Anzeige, angelegt wird erst mit "Übernehmen"
    const fd = d ? null : this._foundFor(f);
    if (fd) {
      svg += fd.items.map((x) => `<polygon class="ag-pl-draw ag-pl-found ${x.on ? "" : "off"}" data-pe-found points="${x.pts.map((p) => p.join(",")).join(" ")}"/>`).join("");
      extra += fd.items.map((x, i) => `<button type="button" class="ag-pl-fnum ${x.on ? "" : "off"}" data-pe="found-toggle" data-i="${i}" style="${pct(x.at)}" aria-pressed="${x.on}"
        title="${esc(x.name)}" aria-label="${esc(x.name)}">${x.num}</button>`).join("");
    }
    // Beim Neuzeichnen ist die alte Form schon weg (seit 1.118.0, Wunsch des Nutzers 2026-12-02): nur in der Anzeige, der Entwurf
    // behält den Raum bis "Übernehmen" (bis 1.168.0 "Fertig"); "Abbrechen" zeigt ihn wieder
    const shown = this.redraw ? { ...f, rooms: f.rooms.filter((r) => r.id !== this.redraw) } : f;
    // Ausgeschlossene Sensoren der gewählten Form tragen einen gestrichelten Ring (1.174.0)
    const selOut = new Set(this.sel?.kind === "room" ? outOf(f.rooms.find((r) => r.id === this.sel.id)) : []);
    return this.plan.stageHtml(shown, {
      edit: true, tool: this.tool, drawing: Boolean(d), grid: this.grid, svgExtra: svg + this._guidesSvg(f), extra,
      markCls: (e) => `${d ? "dim" : ""} ${this.sel?.kind === "mark" && this.sel.e === e ? "sel" : ""} ${selOut.has(e) ? "out" : ""} ${this.guideLines?.refs.has(e) ? "guided" : ""}`,
      roomCls: (id) => (this.sel?.kind === "room" && this.sel.id === id ? "sel" : ""),
      labelCls: (room) => (this.sel?.kind === "room" && this.sel.id === room.id ? "sel" : ""),
    });
  }

  // Die Angabe neben dem Punkt: reicht rechts der Platz nicht (Breite des Textes im Verhältnis zur Fläche), steht sie links, unten darüber
  _chip([x, y], H, text) {
    const width = this.dlg?.querySelector("[data-pe-stage]")?.getBoundingClientRect().width || 700;
    const units = ((text.length * 6.8 + 28) / width) * W;
    const flip = `${x + units + 20 > W ? "flip-x" : ""} ${y > H - 70 ? "flip-y" : ""}`;
    return `<span class="ag-pl-coord ${flip}" style="left:${x / 10}%;top:${(y / H) * 100}%">${esc(text)}</span>`;
  }

  _cross(cur, H, text) {
    return `<span class="ag-pl-cx" style="left:${cur[0] / 10}%"></span><span class="ag-pl-cy" style="top:${(cur[1] / H) * 100}%"></span><span class="ag-pl-cc" style="left:${cur[0] / 10}%;top:${(cur[1] / H) * 100}%"></span>${this._chip(cur, H, text)}`;
  }

  _sideHtml(f) {
    // Eine neue Auswahl holt ihren Reiter nach vorn (nur am Computer, am Handy gibt es keine Reiter): Form -> "Bereiche & Zonen", Sensor -> "Sensoren"
    const selKey = this.sel ? `${this.sel.kind}:${this.sel.kind === "room" ? this.sel.id : this.sel.e}` : "";
    if (selKey && selKey !== this._selTabKey) this.sideTab = this.sel.kind === "room" ? "rooms" : "sensors";
    this._selTabKey = selKey;
    const t = (k, v) => esc(this._t(k, v));
    const parts = [];
    const d = this.drawing;
    if (d) {
      const n = d.rect ? (d.a ? 1 : 0) : d.pts.length;
      // Abschliessen mit Diskette (seit 1.168.1, Wunsch des Nutzers 2026-12-07): eine neue Form wird angelegt, eine neu gezeichnete übernommen
      const done = this._redrawName() ? "apply" : "plCreate";
      parts.push(`<div class="ag-card ag-pl-box"><div class="ag-pl-boxhead"><span class="ag-oav on" aria-hidden="true">${ic(d.rect ? "rect" : "poly", 20)}</span><b>${this._redrawName() ? t("plRedrawTitle", { name: this._redrawName() }) : t("plNewShape")}</b></div>
        <div class="ag-pl-note">${ic("crosshairs", 18)}<span>${t(d.rect ? "plRectHint" : "plDrawHint", { done: this._t(done) })}</span></div>
        <div class="ag-pl-btns"><button class="ag-btn" data-pe="draw-back" ${n ? "" : "disabled"}>${ic("undo", 18)}${t("plPointBack")}</button><button class="ag-btn" data-pe="draw-cancel">${ic("close", 18)}${t(this._redrawName() ? "cancel" : "plCancelDraw")}</button>
        <button class="ag-btn primary" data-pe="draw-done" ${this._canFinish() ? "" : "disabled"}>${ic("floppy", 18)}${t(done)}</button></div></div>`);
      parts.push(this._padCard(true));
      return parts.join("");
    }
    if (this._redrawName()) {
      parts.push(`<div class="ag-card ag-pl-box" data-pe-part="redraw"><div class="ag-pl-boxhead"><span class="ag-oav on" aria-hidden="true">${ic("poly", 20)}</span><b>${t("plRedrawTitle", { name: this._redrawName() })}</b></div>
        <div class="ag-pl-note">${ic("crosshairs", 18)}<span>${t("plRedrawHint")}</span></div><div class="ag-pl-btns"><button class="ag-btn" data-pe="draw-cancel">${ic("close", 18)}${t("cancel")}</button></div></div>`);
    }
    if (this.pick) parts.push(`<div class="ag-pl-note">${ic("info", 18)}<span>${t("plPickHint", { name: this._name(this.pick) })}</span></div>`);
    if (this.sel?.kind === "mark") {
      const e = this.sel.e;
      const [icon] = sensorArt(this.host._sensor(e));
      // Der Anzeigename des Plans steht gleich unter dem Namen des Sensors (1.125.0, Wunsch des Nutzers 2026-12-03: beide Namen auf einen Blick)
      const alias = this._markOf(e)?.name || "";
      parts.push(`<div class="ag-card ag-pl-box"><div class="ag-pl-boxhead"><span class="ag-av">${ic(icon, 18)}</span><span class="ag-pl-boxname"><b title="${esc(this.host._realName(e))}">${esc(this.host._realName(e))}</b>${alias ? `<small class="ag-t2" data-pe-alias title="${esc(alias)}">${t("plMarkAliasLine", { name: alias })}</small>` : ""}</span></div>
        <div class="ag-pl-note">${ic("move", 18)}<span>${t("plMarkSelected", { name: this._name(e) })}</span></div>
        <div class="ag-pl-btns ag-pl-acts">${this._act("mark-edit", "pencil", "plMarkEdit", "", `data-id="${esc(e)}"`)}${this._act("mark-remove", "trash", "plRemoveMark", "remove")}</div></div>`);
      parts.push(this._padCard(false));
    } else if (this.sel?.kind === "room") {
      const room = f.rooms.find((r) => r.id === this.sel.id);
      if (room) {
        const c = this.sel.corner;
        const al = this._alignFor(f);
        parts.push(`<div class="ag-card ag-pl-box"><div class="ag-pl-boxhead"><span class="ag-oav on" aria-hidden="true">${ic(room.area ? "area" : "rect", 20)}</span><b title="${esc(room.name)}">${esc(room.name)}</b><span class="ag-pl-kind">${t(room.area ? "plKindArea" : "plKindZone")}</span></div>
          ${al ? `<div class="ag-pl-note ag-pl-alignnote">${ic("alignWall", 18)}<span>${t(al.straight ? "plAlignHintStraight" : "plAlignHint", { found: al.found, edges: al.edges, straight: al.straight })}</span></div>
          ${this.host.hasAttribute("narrow") ? "" : this._alignBtns()}</div>` : `<div class="ag-pl-note">${ic("move", 18)}<span>${this._editMode(room) === "rect" ? `${t("plFrameHint")} ${(this.sel.frame ?? null) !== null ? t("plFrameSelHint") : room.label === "manual" ? t("plFrameLabelHint") : t("plFrameMoveHint")}` : c !== null ? t("plCornerHint", { n: c + 1 }) : room.label === "manual" ? t("plLabelMoveHint") : t("plRoomMoveHint")}</span></div>
          <div class="ag-pl-btns ag-pl-acts">${this._act("room-edit", "pencil", room.area ? "plAreaEdit" : "plZoneEdit", "plActEdit", `data-id="${esc(room.id)}"`)}
          ${this._act("room-redraw", "poly", "plRedraw", "", `data-id="${esc(room.id)}"`)}
          ${this._act("room-align", "alignWall", "plAlign", "plAlignShort", `data-id="${esc(room.id)}" ${this._alignable(f) ? "" : "disabled"}`, this._alignable(f) || f.image ? "plAlignTip" : "plAlignNoImage")}
          ${c !== null && room.pts.length > 3 ? this._act("corner-del", "minus", "plCornerDel") : ""}
          ${this._act("room-del", "trash", room.area ? "plAreaDelete" : "plZoneDelete", "deleteOk", `data-id="${esc(room.id)}"`)}</div></div>`}`);
        // Welche Sensoren zur Form gehören, steht schon im Entwurf da (vor dem Speichern)
        const own = room.sensors.map((e) => this._name(e)).sort((a, b) => a.localeCompare(b));
        parts.push(`<section class="ag-chap ag-pl-chap" data-pe-part="selsensors"><h3 class="ag-chap-t">${t(room.area ? "plAreaSensorsTitle" : "plZoneSensorsTitle")}<span class="ag-t2">${own.length}</span></h3><div class="ag-card ag-pl-box ag-pl-selsens">${own.length ? own.map((n) => `<span class="ag-chip" title="${esc(n)}">${esc(n)}</span>`).join("") : `<span class="ag-t2 ag-small">${t("plRoomNone")}</span>`}${this._outHtml(f, room)}</div></section>`);
        parts.push(`<section class="ag-chap ag-pl-chap" data-pe-part="sellabel"><h3 class="ag-chap-t">${t("plLabelTitle")}</h3><div class="ag-card ag-pl-box ag-pl-sellabel">${this._roomLabelHtml(room)}</div></section>`);
        parts.push(this._padCard(false));
      }
    }
    {
      // Reiter Sensoren / Bereiche & Zonen / Planbild statt der Karten untereinander: am Computer seit 1.114.0, am Handy seit 1.123.0 (Wunsch des
      // Nutzers 2026-12-03: die Liste unter dem Plan war zu lang); dort stehen sie direkt unter dem Plan, mit dem Symbol über dem Text
      // Auch auf mittelgrossen Anzeigen (unter 1200 px) Symbol über dem Text: die Seitenleiste ist dort nur 340 px breit, nebeneinander wurden
      // die Namen abgeschnitten (1.164.1)
      const stack = this.host.hasAttribute("narrow") || this.host.hasAttribute("compact");
      const tab = this.sideTab === "rooms" ? "rooms" : this.sideTab === "image" && f.image ? "image" : "sensors";
      // Je Reiter ein Symbol, bei den Bereichen und Zonen keine Zahl mehr (seit 1.119.0, Wunsch des Nutzers 2026-12-03)
      const tabs = [["sensors", t("plTray"), "sensor"], ["rooms", t("plRoomsTab"), "poly"], ...(f.image ? [["image", t("plImgTab"), "plan"]] : [])];
      // Die Reiter stehen immer zuoberst und bleiben beim Rollen stehen (1.122.0, Wunsch des Nutzers 2026-12-03: mit einer gewählten Form oder
      // einem gewählten Sensor rutschten sie unter deren Karten und sprangen umher)
      // Abzeichen "3D" in der Ecke des Reiters "Planbild" (2.35.0, Wunsch des Nutzers 2026-12-19: "dass klar ist, dass man dort die 3D-Einstellungen findet"), nur
      // wenn das Stockwerk ein 3D-Modell hat. Als ::after aus einem Attribut: kein eigener Knopf, der Text des Reiters bleibt "Planbild"
      const badge = (k) => (k === "image" && f.model?.on ? ` data-badge="${t("pl3d")}" title="${t("pl3dTitle")}"` : "");
      parts.unshift(`<div class="ag-seg small ag-pl-sidetabs ${stack ? "ag-pl-stack" : ""}" role="tablist" data-seg="plside">${tabs.map(([k, label, icon]) => `<button role="tab" data-pe="side-tab" data-tab="${k}" class="${tab === k ? "on" : ""}" aria-selected="${tab === k}"${badge(k)}>${ic(icon, 16)}<span>${label}</span></button>`).join("")}</div>`);
      parts.push(tab === "rooms" ? this._roomsCard(f) : tab === "image" ? this._imageCard(f) : this._trayCard(f));
    }
    return parts.join("");
  }

  // Lage des Bildes: nur im Bearbeitungsmodus; die Ansicht zeigt das Ergebnis fest (Sensoren und Räume bleiben, wo sie sind)
  _imageCard(f) {
    const t = (k, v) => esc(this._t(k, v));
    const tf = { ...TF_DEFAULT, ...(f.tf || {}) };
    const rows = [["s", "plImgZoom", "%"], ["r", "plImgRotate", "°"], ["x", "plImgX", ""], ["y", "plImgY", ""]].map(([k, label, unit]) => {
      const sc = TF_SCALE[k];
      const val = tf[k] / sc;
      const [lo, hi] = TF_SLIDER[k];
      const [nlo, nhi] = TF_RANGE[k];
      return `<div class="ag-pl-imgrow"><label class="ag-pl-imglab" for="ag-pl-tf-${k}">${t(label)}</label>
        <input type="range" class="ag-pl-imgrange" data-pe="tf" data-k="${k}" min="${lo / sc}" max="${hi / sc}" step="${1 / sc}" value="${val}" aria-label="${t(label)}">
        <span class="ag-pl-imgnum"><input id="ag-pl-tf-${k}" type="number" inputmode="decimal" data-pe="tf" data-k="${k}" min="${nlo / sc}" max="${nhi / sc}" step="${1 / sc}" value="${val}" aria-label="${t(label)}"><small aria-hidden="true">${unit}</small></span></div>`;
    }).join("");
    const moved = JSON.stringify({ ...TF_DEFAULT, ...(f.tf || {}) }) !== JSON.stringify(TF_DEFAULT);
    // Am Handy stehen die Drehungen nebeneinander in zwei Spalten (1.165.1): dort der kurze Text, der lange als Tooltip und für Screenreader
    const turn = (v, icon, key) => `<button class="ag-btn ag-toolbtn" data-pe="tf-turn" data-v="${v}" title="${t(key)}" aria-label="${t(key)}">${ic(icon, 18)}${t(this.host.hasAttribute("narrow") ? `${key}Short` : key)}</button>`;
    return `<section class="ag-chap ag-pl-chap"><h3 class="ag-chap-t">${t("plImgTab")}</h3><p class="ag-chap-h">${t("plImgHint")}</p><div class="ag-card ag-pl-box" data-pe-part="image">
      ${rows}
      <div class="ag-pl-btns ag-pl-imgbtns">${turn("-900", "rotateLeft", "plImgTurnL")}${turn("900", "rotateRight", "plImgTurnR")}
        <button class="ag-btn ag-toolbtn" data-pe="tf-reset" ${moved ? "" : "disabled"}>${ic("reset", 18)}${t("plImgReset")}</button>
        <button class="ag-btn ag-toolbtn ${this.cropping ? "on" : ""}" data-pe="crop-tool" aria-pressed="${Boolean(this.cropping)}">${ic("crop", 18)}${t("plCrop")}</button></div>
      ${this._cropCardHtml(f)}</div></section>${this._model3dHtml(f)}`;
  }

  // Zuschneiden (2.13.0): Anleitung im Werkzeug, Stand, Sensoren ausserhalb, "Fertig" und "Zuschnitt aufheben"
  _cropCardHtml(f) {
    const t = (k, v) => esc(this._t(k, v));
    const on = Array.isArray(f.crop);
    const out = this._cropOutside(f);
    const outNote = out.length
      ? `<div class="ag-pl-note warn ag-pl-cropout" data-pe-part="cropout">${ic("alert", 18)}<span>${t("plCropOutside", { n: out.length })} ${out.map((m) => `"${esc(m.name || this.host._name(m.e))}"`).join(", ")}</span></div>`
      : "";
    if (!this.cropping) return on ? `<p class="ag-t2 ag-small ag-pl-cropstate">${t("plCropOn")}</p>${outNote}` : outNote;
    return `<div class="ag-pl-cropcard" data-pe-part="cropcard"><p class="ag-t2 ag-small">${t("plCropHint")}</p>${outNote}
      <div class="ag-pl-btns ag-pl-imgbtns"><button class="ag-btn ag-toolbtn" data-pe="crop-reset" ${on ? "" : "disabled"}>${ic("reset", 18)}${t("plCropReset")}</button>
        <button class="ag-btn primary" data-pe="crop-done">${ic("check", 18)}${t("apply")}</button></div></div>`;
  }

  // ----- Kapitel "3D-Modell" (2.2.0, Wunsch und Entscheide des Nutzers 2026-12-10, Mockup plan-3d-v1) -----
  // Je Stockwerk: Schalter, Wandhöhe und eine Vorschau zum Drehen; Wände und Öffnungen korrigiert seit 2.3.0 ein eigenes Fenster (plan3dedit.js), auf
  // seiner flachen Karte, nie im gedrehten Modell. Alles ist Entwurf und ein Schritt für "Rückgängig"; gespeichert wird mit dem Plan. Gerechnet wird
  // im Browser (plan.geo).
  _model3dHtml(f) {
    if (!f?.image) return "";
    const t = (k, v) => esc(this._t(k, v));
    const plan = this.host.plan;
    const p3 = plan.p3;
    const m = f.model || { on: false };
    // Pille "Beta" (2.17.0, Wunsch des Nutzers 2026-12-14): die Funktion ist noch in Entwicklung; sichtbar, wo man sie bewusst einschaltet
    const head = `<label class="ag-orow ag-pl-m3on">${rowIcon("cube", m.on)}<div class="ag-otx"><b>${t("pl3dOn")}<span class="ag-beta" title="${t("pl3dBetaHint")}">${t("pl3dBeta")}</span></b><small>${t("pl3dOnHint")}</small></div>
      <button type="button" class="ag-toggle ${m.on ? "on" : ""}" data-pe="m3-on" role="switch" aria-checked="${Boolean(m.on)}" aria-label="${t("pl3dOn")}"></button></label>`;
    let body = "";
    if (m.on && p3) {
      const state = plan.geoState(f);
      if (!p3.webglOk() || this._m3scene?.ok === false) body = `<div class="ag-pl-note warn">${ic("alert", 18)}<span>${t("pl3dNoGl")}</span></div>`;
      else if (state === "error") body = `<div class="ag-pl-note warn">${ic("alert", 18)}<span>${t("pl3dFail")}</span></div>`;
      else if (state !== "ready") body = `<div class="ag-pl-m3wait" aria-hidden="true">${ic("refresh", 22)}</div>`;
      else {
        const geo = p3.applyFixes(plan.geo(f), m);
        // Keine Kennzahlen mehr (seit 2.31.0, Wunsch des Nutzers 2026-12-17: "Diese Angaben braucht es nicht"; im Fenster seit 2.30.0)
        const wallM = ((m.h || p3.WALL_H_DEFAULT) / 100).toFixed(2);
        body = `<div class="ag-pl-m3row"><span class="ag-pl-m3lab">${t("pl3dWallH")}</span>
            <input type="range" class="ag-pl-imgrange" data-pe="m3-h" min="${p3.WALL_H_MIN / 100}" max="${p3.WALL_H_MAX / 100}" step="0.05" value="${wallM}" aria-label="${t("pl3dWallH")}">
            <span class="ag-pl-imgnum"><input type="number" inputmode="decimal" data-pe="m3-h" min="${p3.WALL_H_MIN / 100}" max="${p3.WALL_H_MAX / 100}" step="0.05" value="${wallM}" aria-label="${t("pl3dWallH")}"><small aria-hidden="true">m</small></span></div>
          <p class="ag-t2 ag-small ag-pl-m3scale">${t(geo.scaled ? "pl3dScaleManual" : geo.doors ? "pl3dScale" : "pl3dScaleNone", { m: (1000 * geo.mpu).toFixed(1).replace(".", this.host._lang === "de" ? "," : ".") })}</p>
          ${this._upgradeHtml(f)}<div class="ag-p3-open"><div class="ag-p3-openrow">${this._redetectBtn(m)}<button class="ag-btn primary ag-p3-openbtn" data-pe="m3-open" title="${t("p3Open")}" aria-label="${t("p3Open")}">${ic("pencil", 18)}${t(this.host.hasAttribute("narrow") ? "p3OpenShort" : "p3Open")}</button></div><p class="ag-t2 ag-small">${t("p3OpenHint")}</p></div>
          ${/* "3D-Modell bearbeiten" steht über der Vorschau (2.17.0, Wunsch des Nutzers 2026-12-14: unter der Vorschau ging er unter) */ ""}${this.d3 ? "" : chapter(this._t("pl3dPreview"), `<div class="ag-pl-m3prev" data-pe-m3prev></div>`, this._t("pl3dStdHint"))}`;
      }
    }
    return `<section class="ag-chap ag-pl-chap" data-pe-part="model3d"><h3 class="ag-chap-t">${t("pl3dTitle")}</h3><p class="ag-chap-h">${t("pl3dHint")}</p>
      <div class="ag-card ag-pl-box">${head}${body}</div></section>`;
  }

  // "Neu erkennen" (2.21.0, Wunsch des Nutzers 2026-12-16): links neben "Bearbeiten", gleich breit; ohne Korrektur gesperrt mit Grund
  _redetectBtn(m) {
    const t = (k) => esc(this._t(k));
    const any = (this.host.plan.p3?.FIX_KEYS || []).some((k) => k in m);
    const tip = any ? t("p3Redetect") : t("p3RedetectNone");
    return `<button class="ag-btn ag-p3-redetect" data-pe="m3-redetect" title="${tip}" aria-label="${t("p3Redetect")}"${any ? "" : " disabled"}>${ic("refresh", 18)}${t("p3RedetectShort")}</button>`;
  }

  // Neue Erkennung (2.36.0, Wunsch des Nutzers 2026-12-19: Wände als durchgehende Züge): ein Modell aus einer früheren Version rechnet weiter mit der
  // alten Zerlegung, bis der Nutzer hier umstellt (seine Korrekturen sind Punkte auf den alten Stücken, plan3d.upgradeFix rechnet sie um). Der Hinweis
  // steht nur an solchen Modellen; der Knopf geht, sobald auch das neue Modell gerechnet ist
  _upgFloor(f) {
    return { ...f, model: { ...(f.model || {}), det: 2 } };
  }

  _upgradeHtml(f) {
    const plan = this.host.plan;
    if (!f?.model?.on || f.model.det === 2 || !plan.p3?.upgradeFix) return "";
    const t = (k) => esc(this._t(k));
    const state = plan.geoState(this._upgFloor(f));
    if (state === "error") return "";
    return `<div class="ag-pl-note ag-p3-upg" data-pe-part="m3-upg">${ic("cubeScan", 18)}<span><b>${t("p3UpgTitle")}</b> ${t("p3UpgText")}</span>
      <button class="ag-btn" data-pe="m3-upgrade"${state === "ready" ? "" : " disabled"}>${t("p3UpgBtn")}</button></div>`;
  }

  // Umstellen: ein Schritt für "Rückgängig", gespeichert erst mit "Speichern". Die Meldung nennt, was nicht mehr passte
  _upgrade(f) {
    const plan = this.host.plan, p3 = plan.p3;
    if (!f?.model?.on || f.model.det === 2 || !p3?.upgradeFix) return;
    const oldModel = plan.geo(f), newModel = plan.geo(this._upgFloor(f));
    if (!oldModel || !newModel) return;
    const res = p3.upgradeFix(oldModel, newModel, f.model, this.limits.fixes || 200);
    this._m3edit(f, (m) => {
      for (const k of Object.keys(m)) delete m[k];
      Object.assign(m, res.model);
    });
    this._m3cam = null;
    this.render();
    this.host._toast(res.lost ? this._t("p3UpgLost", { n: res.lost }) : this._t("p3UpgDone"));
  }

  // Das Modell wieder ganz automatisch: alle Korrekturen weg (ein Schritt für "Rückgängig", gespeichert erst mit "Speichern"); Schalter,
  // Wandhöhe, Zuschnitt und Blickwinkel bleiben. Vorher eine Rückfrage, die genau sagt, was verloren geht
  async _redetect(f) {
    const fixes = this.host.plan.p3?.FIX_KEYS || [];
    if (!f?.model?.on || !fixes.some((k) => k in f.model)) return;
    const ok = await this.host._confirm(this._t("p3RedetectTitle"), this._t("p3RedetectText"), this._t("p3RedetectOk"), true, "refresh");
    if (!ok || !this.active) return;
    const g = this.floor();
    if (!g || g.id !== f.id) return;
    // Ohne Korrekturen gibt es nichts umzurechnen: das Modell rechnet ab jetzt mit der neuen Erkennung (2.36.0)
    this._m3edit(g, (m) => { for (const k of fixes) delete m[k]; m.det = 2; });
    this.host.plan.forgetGeo?.(g);
    this.render();
  }

  // Nach dem Zeichnen: Vorschau (bleibende Zeichenfläche)
  _mount3d() {
    try {
      const f = this.floor();
      const plan = this.host.plan;
      const p3 = plan.p3;
      // Anderes Stockwerk: Auswahl und Blickwinkel der Vorschau beginnen neu
      if (f && this._m3floor !== f.id) {
        this._m3floor = f.id;
        this._m3cam = null;
      }
      const prev = this.dlg?.querySelector("[data-pe-m3prev]");
      if (!prev || !f?.model?.on || !p3 || plan.geoState(f) !== "ready") return;
      const geo = p3.applyFixes(plan.geo(f), f.model);
      const wallCm = f.model.h || p3.WALL_H_DEFAULT;
      if (!this._m3scene) {
        this._m3scene = new p3.Scene3D();
        // Verlust und Wiederherstellung des Kontexts: neu zeichnen (2D oder wieder 3D); läuft der Zeichner gar nicht, gleich einmal
        this._m3scene.onChange = () => { if (this.active) this.render(); };
        if (!this._m3scene.ok) {
          this.render();
          return;
        }
      }
      const sc = this._m3scene;
      if (!sc.ok) return;
      if (sc.canvas.parentNode !== prev) prev.prepend(sc.canvas);
      const hs = p3.heights(geo, wallCm);
      const { k } = p3.tfFwd(f.tf, f.h);
      this._m3top = hs.wall * k;
      this._m3box = p3.viewBox(f.tf, f.h, plan.constructor.crop3d(f));
      const m3boxes = p3.boxes(geo, wallCm);
      sc.setModel(m3boxes, f.tf, f.h, JSON.stringify([f.image, f.h, f.tf || null, f.model]), this._m3box);
      const url = plan.img(f.image);
      let im = this._m3img;
      if (url && url !== "loading" && url !== "error" && im?.src !== url) {
        im = this._m3img = new Image();
        im.src = url;
        im.decode().then(() => this._mount3d()).catch(() => {});
      }
      const ready = im && im.complete && im.naturalWidth ? im : null;
      // Der Boden hängt am Grundriss und an der Zahl der Stufen einer Treppe nach unten, nicht an Höhe, Kamera und Standard (Review PERF-30): der Regler
      // der Wandhöhe malte ihn sonst bei jeder Eingabe neu (wie plan3dedit _drawPrev)
      const { h: _h, cam: _c, std: _s, heights: _hh, links: _l, ...foot } = f.model;
      const floorSig = JSON.stringify([f.image, Boolean(ready), f.tf || null, foot, p3.stairSteps((hs.wall / hs.u) * 100)]);
      if (floorSig !== sc.texSig) sc.setFloor(p3.floorCanvas({ img: ready, H: f.h, tf: f.tf, paper: "#fbfaf6", shade: m3boxes }), floorSig);
      if (!this._m3cam) this._m3cam = p3.clampCam(f.model.cam || p3.CAM_DEFAULT);
      if (!prev.__agOrbit) {
        prev.__agOrbit = true;
        // Drehen wie in der Übersicht (plan3d.Orbit, 2.6.0): Schwung, Zweifinger-Zoom, Achsenhilfe
        const orbit = new p3.Orbit({
          get: () => this._m3cam,
          set: (c) => { this._m3cam = p3.clampCam(c); this._m3draw(); },
          size: () => { const r = prev.getBoundingClientRect(); return [r.width, r.height]; },
          box: () => { const H = this.floor()?.h || 750; return this._m3box || [-500, -H / 2, 500, H / 2]; },
        });
        prev.addEventListener("pointerdown", (e) => {
          if (e.pointerType === "mouse" && e.button > 2) return;
          orbit.down(e);
          try { prev.setPointerCapture(e.pointerId); } catch { /* ohne Festhalten geht es über das Fenster weiter */ }
        });
        prev.addEventListener("contextmenu", (e) => e.preventDefault()); // die rechte Maustaste verschiebt (2.10.0)
        prev.addEventListener("pointermove", (e) => orbit.move(e));
        prev.addEventListener("pointerup", (e) => orbit.up(e));
        prev.addEventListener("pointercancel", (e) => orbit.up(e));
        prev.addEventListener("wheel", (e) => {
          e.preventDefault();
          this._m3cam = p3.clampCam({ ...this._m3cam, z: this._m3cam.z * Math.exp(-e.deltaY * 0.0016) });
          this._m3draw();
        }, { passive: false });
      }
      this._m3draw();
    } catch {
      /* nur Anzeige: ohne Vorschau bleiben Schalter und Karte bedienbar */
    }
  }

  _m3draw() {
    const sc = this._m3scene;
    if (!sc?.ok || !sc.canvas.isConnected) return;
    const busy = sc.draw({ cam: this._m3cam, grow: 1, walls: "front", cap: 0, top: this._m3top || 0, box: this._m3box, colors: { side: "rgb(238, 241, 245)", top: "rgb(74, 80, 89)", edge: "rgb(143, 152, 164)", glass: "rgb(30, 136, 229)", stem: "rgb(120, 120, 120)" }, stems: [] });
    if (busy && !this._m3raf) this._m3raf = requestAnimationFrame(() => { this._m3raf = 0; this._m3draw(); });
    this._paintKeep3d();
  }

  // Das Modell ist fertig gerechnet (plan.geo): neu zeichnen, wenn das Fenster offen ist
  on3d() {
    if (this.active) this.render();
  }

  _m3edit(f, fn) {
    this._edit(() => {
      f.model = { ...(f.model || { on: false }) };
      fn(f.model);
      for (const key of ["hide", "kinds"]) if (Array.isArray(f.model[key]) && !f.model[key].length) delete f.model[key];
      if (f.model.on === false && Object.keys(f.model).length === 1) delete f.model;
    });
  }

  // Ein Regler oder ein Zahlenfeld wurde bewegt: sofort am Entwurf und an der Fläche zeigen; ein Schritt für "Rückgängig" erst beim Loslassen (onChange)
  _tfInput(el) {
    const f = this.floor();
    const k = el.dataset.k;
    if (!f?.image || !(k in TF_DEFAULT)) return;
    const raw = Number(el.value);
    if (el.value === "" || !Number.isFinite(raw)) return;
    const [lo, hi] = TF_RANGE[k];
    const v = clamp(Math.round(raw * TF_SCALE[k]), lo, hi);
    if (this._tfBefore == null) this._tfBefore = snapOf(this.draft.floors);
    this._tfSet(f, k, v);
    for (const other of this.dlg?.querySelectorAll(`[data-pe=tf][data-k="${k}"]`) || []) {
      if (other !== el) other.value = String(v / TF_SCALE[k]);
    }
    this._applyTf(f);
  }

  // Die Lage sofort an der Ebene zeigen (Bild, Räume und Sensoren gemeinsam), ohne die Fläche neu aufzubauen
  _applyTf(f) {
    const layer = this.dlg?.querySelector("[data-pe-stage] [data-pl-layer]");
    if (!layer) return;
    const P = this.host.plan.constructor;
    layer.style.cssText = P.layerStyle(f.tf, f.h);
    layer.classList.toggle("tf", Boolean(P.tfStyle(f.tf, f.h)));
  }

  _tfSet(f, k, v) {
    const tf = { ...TF_DEFAULT, ...(f.tf || {}), [k]: v };
    if (JSON.stringify(tf) === JSON.stringify(TF_DEFAULT)) delete f.tf;
    else f.tf = tf;
  }

  _redrawName() {
    return (this.redraw && this.floor()?.rooms.find((r) => r.id === this.redraw)?.name) || "";
  }

  // Steuerkreuz: vier Pfeile, die Mitte setzt den Punkt (beim Zeichnen) oder beendet die Auswahl; darüber der Schritt und das Raster
  _padCard(drawing) {
    const t = (k, v) => esc(this._t(k, v));
    const can = !drawing || Boolean(this.drawing?.cur);
    const arrow = (cls, dx, dy, label) => `<button class="${cls}" data-pe="nudge" data-dx="${dx}" data-dy="${dy}" title="${t(label)}" aria-label="${t(label)}">${ic("chevRight", 24)}</button>`;
    return `<section class="ag-chap ag-pl-chap"><h3 class="ag-chap-t">${t("plPad")}</h3><p class="ag-chap-h">${t("plPadHint")}</p><div class="ag-card ag-pl-box" data-pe-pad>
      <div class="ag-pl-pad"><div class="col"><div class="ag-t2 ag-small">${t("plStep")}</div>
        <div class="ag-seg small" role="tablist" data-seg="plstep">${STEPS.map((s) => `<button role="tab" data-pe="step" data-step="${s}" class="${this.step === s ? "on" : ""}" aria-selected="${this.step === s}"><span>${s}</span></button>`).join("")}</div>
        <button class="ag-btn ag-toolbtn ag-pl-gridbtn ${this.grid ? "on" : ""}" data-pe="grid" aria-pressed="${this.grid}">${ic("snapGrid", 18)}${t("plGrid")}</button>
        <button class="ag-btn ag-toolbtn ag-pl-gridbtn ${this.guides ? "on" : ""}" data-pe="guides" aria-pressed="${this.guides}" title="${t("plGuidesTip")}">${ic("guides", 18)}${t("plGuides")}</button></div>
        <div class="ag-pl-dpad" role="group" aria-label="${t("plPad")}"><span></span>${arrow("up", 0, -1, "plUp")}<span></span>${arrow("lf", -1, 0, "plLeft")}
          <button class="mid" data-pe="point" ${can ? "" : "disabled"} title="${t(drawing ? "plSetPoint" : "done")}" aria-label="${t(drawing ? "plSetPoint" : "done")}">${ic("check", 24)}</button>${arrow("rt", 1, 0, "plRight")}<span></span>${arrow("dn", 0, 1, "plDown")}<span></span></div></div></div></section>`;
  }

  // Sensoren der Anlage dieses Plans (seit 1.137.0 nur ihre, nie die anderer Anlagen): Ja/Nein-Sensoren und (seit 1.128.0) die Messwerte der Überwachung
  _sensors() {
    return [...this.host.list.members()].filter(([id, systems]) => PLACEABLE.test(id) && systems.some((m) => m.entry === this.entry)).map(([id]) => id);
  }

  // Filter der Sensorliste (1.173.0, Mockup "plan-sensorfilter-v1", Variante A, Entscheid des Nutzers 2026-12-07): bis 1.172.x standen
  // "Nicht platziert", "Alle" und die Arten als gleich aussehende Pillen in einer Reihe, ohne zu zeigen, wie sie zusammenhängen. Jetzt zwei Fragen,
  // zwei Bedienelemente: "wo?" als Reiterleiste (eine Wahl), "welche Art?" als Pillen mit "Alle Arten" vorne, beide mit Zahlen. Die Zahl eines
  // Reiters zählt mit der Suche über alle Arten, die Zahl einer Art nur im gewählten Reiter; Arten ohne Treffer fallen weg, die gewählte bleibt.
  _trayItems() {
    const info = (id) => this.host._sensor(id);
    return this._sensors().map((id) => ({ id, name: this._name(id), area: info(id).area || "", at: this._placed(id), kind: sensorKind(info(id)) }));
  }

  _trayRows() {
    const t = (k, v) => esc(this._t(k, v));
    const cur = this.floor();
    const items = this._trayItems();
    if (!items.length) return `<div class="ag-pl-none ag-t2">${t("plTrayNone")}</div>`;
    const info = (id) => this.host._sensor(id);
    const rows = items.filter((r) => inPlace(r.at, this.place) && (this.kind === "all" || r.kind === this.kind) && matchQuery(this.q, r.name, r.id, r.area))
      .sort((a, b) => Number(Boolean(a.at)) - Number(Boolean(b.at)) || a.name.localeCompare(b.name));
    if (!rows.length) return `<div class="ag-pl-none ag-t2">${t(!this.q && this.place === "open" && this.kind === "all" ? "plTrayEmpty" : "noSensors")}</div>`;
    return rows.map((r) => {
      const here = r.at && r.at.id === cur.id;
      const sub = [r.area, here ? this._t("plPlaced") : r.at ? this._t("plPlacedOn", { floor: r.at.name }) : ""].filter(Boolean).join(" · ");
      const [icon] = sensorArt(info(r.id));
      const sel = this.pick === r.id || (this.sel?.kind === "mark" && this.sel.e === r.id);
      return `<div class="ag-pl-row hit ${sel ? "pick" : ""} ${here ? "done" : ""}" data-pe="tray" data-id="${esc(r.id)}" role="button" tabindex="0"><span class="ag-av">${ic(icon, 18)}</span>
        <span class="tx"><b title="${esc(r.name)}">${esc(r.name)}</b><small>${txt(sub)}</small></span>${r.at ? `<span class="ag-pl-placed" style="color:var(--ag-success)" aria-hidden="true">${here ? ic("check", 20) : ""}</span><span class="ag-wf-btns"><button type="button" class="ag-iconbtn" data-pe="mark-edit" data-id="${esc(r.id)}" title="${t("plMarkEdit")}" aria-label="${t("plMarkEdit")}">${ic("pencil", 18)}</button></span>` : ""}</div>`;
    }).join("");
  }

  // Zahlen der Filter: Reiter mit der Suche über alle Arten, Arten im gewählten Reiter
  _trayFacets() {
    const items = this._trayItems();
    if (this.kind !== "all" && !items.some((r) => r.kind === this.kind)) this.kind = "all"; // die Art gibt es nicht mehr
    const found = items.filter((r) => matchQuery(this.q, r.name, r.id, r.area));
    const inTab = found.filter((r) => inPlace(r.at, this.place));
    return { total: items.length, tabs: Object.fromEntries(TRAY_PLACES.map(([k]) => [k, found.filter((r) => inPlace(r.at, k)).length])), kinds: kindCounts(inTab),
      inTab: inTab.length, shown: inTab.filter((r) => this.kind === "all" || r.kind === this.kind).length };
  }

  _trayFilterHtml() {
    const fc = this._trayFacets();
    return `${this._placeBar("pltray", "tray-filter", TRAY_PLACES.map(([k, icon, label]) => [k, icon, this._t(label), fc.tabs[k]]), this.place)}
      ${this._kindsHtml("tray-kind", this.kind, fc.kinds, fc.inTab)}
      <div class="ag-pl-shown ag-t2" data-pe-part="trayshown"><span>${esc(this._t("plShownOf", { n: fc.shown, total: fc.total }))}</span>${this.kind !== "all" ? `<button type="button" class="ag-link" data-pe="tray-kind" data-v="all">${esc(this._t("plKindReset"))}</button>` : ""}</div>`;
  }

  // Reiterleiste "wo?" (Liste und Fenster eines Bereichs oder einer Zone): Symbol mit Zahl oben, Text darunter, damit "Nicht platziert" mit Zahl
  // auch am Handy in einen Reiter passt (wie die Werkzeuge im Editor)
  _placeBar(name, attr, tabs, cur) {
    return `<div class="ag-seg small ag-pl-stack ag-pl-place" role="tablist" data-seg="${name}" aria-label="${esc(this._t("plPlaceLabel"))}">${tabs.map(([k, icon, label, n]) => `<button type="button" role="tab" data-pe="${attr}" data-v="${k}" class="${cur === k ? "on" : ""}" aria-selected="${cur === k}">${ic(icon, 20)}<span class="ag-pl-tabn">${n}</span><span class="ag-pl-tabtx" data-t="${esc(label)}"><span>${esc(label)}</span></span></button>`).join("")}</div>`;
  }

  // Pillen "welche Art?": "Alle Arten" vorne, danach die Arten mit Treffern (die gewählte auch ohne), je mit Zahl
  _kindsHtml(attr, cur, counts, inTab) {
    const chip = (k, label, n) => `<button type="button" class="ag-chip ${cur === k ? "on" : ""}" data-pe="${attr}" data-v="${k}" aria-pressed="${cur === k}">${esc(label)} <span class="ag-t2">${n}</span></button>`;
    return `<div class="ag-label ag-pl-kindlbl">${esc(this._t("plKindLabel"))}</div><div class="ag-pl-btns ag-pl-kinds">${[chip("all", this._t("plAllKinds"), inTab),
      ...SENSOR_FILTERS.filter(([k]) => k !== "all" && (counts.get(k) || cur === k)).map(([k, label]) => chip(k, this._t(label), counts.get(k) || 0))].join("")}</div>`;
  }

  _trayCard() {
    const t = (k, v) => esc(this._t(k, v));
    const open = this._sensors().filter((id) => !this._placed(id)).length;
    return `<section class="ag-chap ag-pl-chap"><h3 class="ag-chap-t">${t("plTray")}<span class="ag-t2">${t("plTrayCount", { count: open })}</span></h3><p class="ag-chap-h">${t("plTrayTap")}</p><div class="ag-card ag-pl-box" data-pe-tray>
      ${searchField("data-pe", "tray-search", this.q, this._t("plSearch"), this._t("clearSearch"))}
      <div class="ag-pl-filters" data-pe-part="trayfilter">${this._trayFilterHtml()}</div>
      <div class="ag-pl-trayrows" data-pe-part="trayrows">${this._trayRows()}</div></div></section>`;
  }

  // Gesucht wird in allem, was die Zeile zeigt: Name, Art ("Bereich"/"Zone") und die Kennung des Bereichs
  _roomListRows(f) {
    const t = (k, v) => esc(this._t(k, v));
    if (!f.rooms.length) {
      return `<div class="ag-pl-detect"><p class="ag-t2">${t("plRoomsNone")}</p>${this._detectBtn(f)}<p class="ag-t2">${t(this._detectable(f) ? "plDetectTip" : "plDetectNoImage")}</p>
        <small class="ag-t2">${t("plDetectOrDraw")}</small></div>`;
    }
    const rows = f.rooms.filter((r) => matchQuery(this.rq, r.name, this._t(r.area ? "plKindArea" : "plKindZone"), r.area || ""));
    if (!rows.length) return `<div class="ag-pl-none ag-t2">${t("plRoomsNoMatch")}</div>`;
    return rows.map((r) => `<div class="ag-pl-row hit ${this.sel?.kind === "room" && this.sel.id === r.id ? "pick" : ""}" data-pe="room-pick" data-id="${esc(r.id)}" data-kind="${r.area ? "area" : "zone"}"><span class="ag-av">${ic(r.area ? "area" : "rect", 18)}</span>
      <span class="tx"><b title="${esc(r.name)}">${esc(r.name)}</b><small>${txt(`${this._t(r.area ? "plKindArea" : "plKindZone")} · ${this._nSensors(r.sensors.length)}`)}</small></span>
      <span class="ag-wf-btns"><button class="ag-iconbtn" data-pe="room-edit" data-id="${esc(r.id)}" title="${t(r.area ? "plAreaEdit" : "plZoneEdit")}" aria-label="${t(r.area ? "plAreaEdit" : "plZoneEdit")}">${ic("pencil", 18)}</button>
      <button class="ag-iconbtn" data-pe="room-del" data-id="${esc(r.id)}" title="${t(r.area ? "plAreaDelete" : "plZoneDelete")}" aria-label="${t(r.area ? "plAreaDelete" : "plZoneDelete")}">${ic("trash", 18)}</button></span></div>`).join("");
  }

  // Zahl im Titel: alle, beim Suchen "N von M" (wie "N von M Sensoren" der Sensorliste)
  _roomsCount(f) {
    if (!this.rq.trim()) return String(f.rooms.length);
    const n = f.rooms.filter((r) => matchQuery(this.rq, r.name, this._t(r.area ? "plKindArea" : "plKindZone"), r.area || "")).length;
    return this._t("plOf", { n, total: f.rooms.length });
  }

  _roomsCard(f) {
    const t = (k, v) => esc(this._t(k, v));
    const fd = this._foundFor(f);
    if (fd) return this._foundCard(f, fd);
    const search = f.rooms.length ? searchField("data-pe", "room-search", this.rq, this._t("plRoomsSearch"), this._t("clearSearch")) : "";
    // "Räume erkennen" gibt es immer, auch unter einer Liste mit gezeichneten Formen (1.180.0); in der leeren Liste steht der Knopf mit Erklärung
    const detect = f.rooms.length ? `<div class="ag-pl-detectrow">${this._detectBtn(f)}</div>` : "";
    return `<section class="ag-chap ag-pl-chap"><h3 class="ag-chap-t">${t("plRooms")}<span class="ag-t2" data-pe-part="roomscount">${esc(this._roomsCount(f))}</span></h3><div class="ag-card ag-pl-box" data-pe-rooms>
      ${search}<div class="ag-pl-roomlist" data-pe-part="roomlist">${this._roomListRows(f)}</div>${detect}</div></section>`;
  }

  _floorsHtml() {
    const t = (k, v) => esc(this._t(k, v));
    // Reihenfolge wie in der Leiste der Stockwerke: die oberste Zeile steht dort ganz links (seit 1.177.0, Meldung des Nutzers 2026-12-08; bis 1.176.0
    // stand das höchste Stockwerk oben und damit ganz rechts in der Leiste)
    const list = this.draft.floors;
    const size = (n) => (n >= 1048576 ? `${(n / 1048576).toLocaleString(undefined, { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
    const rows = list.map((f, i) => {
      const info = f.image ? this.imgInfo(f.image) : null;
      const sub = [this._t("plFloorCounts", { sensors: this._nSensors(f.marks.length), rooms: this._nRooms(f.rooms) }), info ? this._t("plFloorImage", { size: size(info.size || 0) }) : this._t("plFloorNoImage")].join(" · ");
      return `<div class="ag-pl-floorrow" data-id="${esc(f.id)}">${this.host.hasAttribute("narrow") ? "" : `<button type="button" class="ag-iconbtn ag-pl-floorgrip" data-pe="floor-grip" data-id="${esc(f.id)}" aria-label="${esc(this._t("plFloorGrip", { name: f.name }))}" title="${esc(this._t("plFloorGripTitle"))}">${ic("grip", 20)}</button>`}<span class="ag-av">${ic("layers", 18)}</span>
        <span class="tx"><b>${esc(f.name)} <span class="ag-t2" style="font-weight:400">· ${esc(f.short)}</span></b><small>${txt(sub)}</small></span>
        <span class="acts ag-wf-btns"><button class="ag-iconbtn" data-pe="floor-up" data-id="${esc(f.id)}" ${i === 0 ? "disabled" : ""} title="${esc(this._t("stepUp"))}" aria-label="${esc(this._t("stepUp"))}">${ic("arrowUp", 18)}</button>
        <button class="ag-iconbtn" data-pe="floor-down" data-id="${esc(f.id)}" ${i === list.length - 1 ? "disabled" : ""} title="${esc(this._t("stepDown"))}" aria-label="${esc(this._t("stepDown"))}">${ic("arrowDown", 18)}</button>
        <button class="ag-iconbtn" data-pe="floor-edit" data-id="${esc(f.id)}" title="${t("plFloorEdit")}" aria-label="${t("plFloorEdit")}">${ic("pencil", 18)}</button>
        <button class="ag-iconbtn" data-pe="floor-del" data-id="${esc(f.id)}" title="${t("plFloorDelete")}" aria-label="${t("plFloorDelete")}">${ic("trash", 18)}</button></span></div>`;
    }).join("");
    return `<div class="ag-dlg-body">${iconTitle("layers", "on", this._t("plFloorsTitle"))}<div class="ag-t2 ag-small">${t("plFloorsHint")}</div>
      <div class="ag-rtsum"><button class="ag-btn" data-pe="floor-add">${ic("plus", 18)}${t("plAddFloorTip")}</button></div>${chapter(this._t("plFloorsList"), `<div class="ag-pl-floorlist">${rows || `<div class="ag-pl-none ag-t2">${t("plFloorsNone")}</div>`}</div>`)}
      <div class="ag-dlg-btns"><button class="ag-btn primary" data-pe="floors-close">${t("done")}</button></div></div>`;
  }

  // Hinweis im Fenster des Stockwerks: ein anderes Planbild nimmt die Korrekturen des 3D-Modells weg (PPLAN-6)
  _fixesGoneHtml(form) {
    const fl = form.id ? this.draft?.floors.find((x) => x.id === form.id) : null;
    if (!fl || fl.image === form.image || !hasModelFixes(fl.model)) return "";
    return `<div class="ag-pl-note warn" data-pe-part="fixesgone" style="margin-top:8px">${ic("alert", 18)}<span>${esc(this._t("plImage3dFixesGone"))}</span></div>`;
  }

  _formHtml() {
    const t = (k, v) => esc(this._t(k, v));
    const f = this.form;
    const adding = !f.id;
    const info = f.image ? this.imgInfo(f.image) : null;
    const url = f.image ? this.plan.img(f.image, info) : null;
    const thumb = url && url !== "loading" && url !== "error" ? `<img src="${esc(url)}" alt="">` : ic("plan", 28);
    const size = info ? (info.size >= 1048576 ? `${(info.size / 1048576).toLocaleString(undefined, { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(info.size / 1024))} KB`) : "";
    const problem = f.problem ? `<div class="ag-err ag-small" role="alert">${t(f.problem, { max: this.limits.floors || 12 })}</div>` : "";
    const imgError = f.error ? `<div class="ag-err ag-small" role="alert">${esc(this._t(`plErr_${f.error}`) === `plErr_${f.error}` ? this._t("plErr_server") : this._t(`plErr_${f.error}`))}</div>` : "";
    const drop = `<div class="ag-pl-drop" data-pe="fl-zone" title="${t("plPickImage")}"><div class="thumb">${thumb}</div><div class="tx">${f.busy ? `<b>${t("plUploading")}</b>` : info ? `<b>${esc(f.fileName || this._t("plImage"))}</b><small>${t("plImageInfo", { w: info.w, h: info.h, size })}</small>` : `<b>${t("plNoImage")}</b>`}
      ${this.host.hasAttribute("narrow") ? "" : `<small class="ag-pl-drophint">${t("plDropHint")}</small>`}<small>${t("plImageShrunk")}</small>${info && !adding ? `<small>${t("plImageKeep")}</small>` : ""}</div></div>
      <div class="ag-pl-btns" style="margin-top:8px"><button class="ag-btn" data-pe="fl-pick" ${f.busy ? "disabled" : ""}>${ic("fileIn", 18)}${t(info ? "plChangeImage" : "plPickImage")}</button>${info ? `<button class="ag-btn" data-pe="fl-noimg" ${f.busy ? "disabled" : ""}>${t("plRemoveImage")}</button>` : ""}</div>
      <input type="file" hidden data-pe="fl-file" accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif,image/*">${imgError}${this._fixesGoneHtml(f)}`;
    const sug = adding ? `<div class="ag-pl-sug">${this._suggest().map((s, i) => `<button class="ag-chip" data-pe="fl-sug" data-i="${i}">${esc(s)}</button>`).join("")}</div>` : "";
    return `<div class="ag-dlg-body">${iconTitle(adding ? "plus" : "pencil", "on", this._t(adding ? "plFloorAddTitle" : "plFloorEditTitle"))}
      ${chapter(this._t("plName"), `<label class="ag-pl-field"><input class="ag-input" data-pe="fl-name" maxlength="${this.limits.name || 40}" value="${esc(f.name)}" autocomplete="off" aria-label="${t("plName")}"><button type="button" class="ag-clear" data-pe="field-clear" data-for="fl-name" aria-label="${t("plClearField")}" title="${t("plClearField")}" ${f.name ? "" : "hidden"}>${ic("close", 16)}</button></label>${sug}${problem}`)}
      ${chapter(this._t("plShort"), `<label class="ag-pl-field"><input class="ag-input" data-pe="fl-short" maxlength="${this.limits.short || 4}" value="${esc(f.short)}" autocomplete="off" aria-label="${t("plShort")}"><button type="button" class="ag-clear" data-pe="field-clear" data-for="fl-short" aria-label="${t("plClearField")}" title="${t("plClearField")}" ${f.short ? "" : "hidden"}>${ic("close", 16)}</button></label>`, this._t("plShortHint"))}
      ${chapter(this._t("plFloorIcon"), `<div class="ag-pl-icons" role="radiogroup" aria-label="${t("plFloorIcon")}">${["", ...FLOOR_ICONS].map((k) => `<button type="button" class="ag-iconbtn ag-pl-round ${f.icon === k ? "on" : ""}" role="radio" aria-checked="${f.icon === k}" data-pe="fl-icon" data-v="${k}" title="${k ? "" : t("plFloorIconNone")}" aria-label="${k ? esc(k) : t("plFloorIconNone")}">${ic(k || "close", 20)}</button>`).join("")}</div>`, this._t("plFloorIconHint"))}
      ${chapter(this._t("plImage"), drop, this._t("plImageHint"))}
      ${chapter(this._t("plFloorSize"), `<div class="ag-seg small ag-pl-flsize ag-pl-stack" role="tablist" data-seg="plfloorsize" aria-label="${t("plFloorSize")}">${LABEL_SIZES.map((k) => `<button type="button" role="tab" data-pe="fl-size" data-v="${k}" class="${f.size === k ? "on" : ""}" aria-selected="${f.size === k}">${ic(SIZE_ICON[k], 20)}<span>${t(`plLabelSize_${k}`)}</span></button>`).join("")}</div>${this._sizeAllHtml(f)}`, this._t("plFloorSizeHint"))}
      <div class="ag-dlg-btns"><button class="ag-btn" data-pe="floor-cancel">${ic("close", 18)}${t("cancel")}</button><button class="ag-btn primary" data-pe="floor-ok" ${f.busy ? "disabled" : ""}>${ic(adding ? "plus" : "check", 18)}${t(adding ? "plAddBtn" : "apply")}</button></div></div>`;
  }

  // Sensoren, die in einem Raum zur Wahl stehen (1.114.0, Entscheid des Nutzers 2026-12-01): die auf diesem Stockwerk gesetzten, alle noch nicht
  // platzierten (egal, wo sie später stehen) und die, die der Raum schon nennt; ein Sensor auf einem anderen Stockwerk erscheint nicht
  _roomChoices() {
    const f = this.floor();
    const r = this.roomForm;
    const here = new Set(f.marks.map((m) => m.e));
    const ids = new Set([...here, ...this._sensors().filter((id) => !this._placed(id)), ...r.sensors]);
    return [...ids].map((id) => ({ id, name: this._name(id), area: this.host._sensor(id).area || "", here: here.has(id) })).sort((a, b) => a.name.localeCompare(b.name));
  }

  // Sensoren der Anlagen, die in Home Assistant zu diesem Bereich gehören und im Fenster zur Wahl stehen (nie die eines anderen Stockwerks)
  _areaSensors(area) {
    return area ? this._roomChoices().map((c) => c.id).filter((id) => this.host._sensor(id).area_id === area) : [];
  }

  // Reiter "wo?" im Fenster eines Bereichs oder einer Zone (1.173.0, dasselbe Muster wie die Sensorliste): Im Bereich / In der Zone, Nicht platziert,
  // Alle. Die Pille "Auf diesem Stockwerk" (bis 1.172.x) fällt weg: zur Wahl stehen ohnehin nur die Sensoren dieses Stockwerks und die nicht
  // platzierten, sie war also "Alle" ohne "Nicht platziert"; mit vier Reitern bricht die Leiste am Handy um
  _roomTabs() {
    const r = this.roomForm;
    return [["chosen", r.mode === "area" ? "area" : "rect", r.mode === "area" ? "plChosenArea" : "plChosenZone", (c) => r.sensors.has(c.id)],
      ["open", "crosshairs", "plNotPlaced", (c) => !c.here && !c.at], ["all", "groups", "plAll", () => true]];
  }

  _roomItems() {
    return this._roomChoices().map((c) => ({ ...c, at: c.here ? null : this._placed(c.id), kind: sensorKind(this.host._sensor(c.id)) }));
  }

  _roomRows() {
    const t = (k, v) => esc(this._t(k, v));
    const r = this.roomForm;
    const tab = this._roomTabs().find(([k]) => k === r.filter) || this._roomTabs().at(-1);
    const rows = this._roomItems().filter((c) => tab[3](c) && (r.kind === "all" || c.kind === r.kind) && matchQuery(r.q, c.name, c.id, c.area));
    if (!rows.length) return `<div class="ag-pl-none ag-t2">${t(r.q || r.filter !== "all" || r.kind !== "all" ? "noSensors" : "plRoomNone")}</div>`;
    const inside = insideOf(this.floor(), this._formPts());
    return rows.map((c) => this._roomRowHtml(c, inside)).join("");
  }

  _roomRowHtml({ id, name, area, here, at }, inside) {
    const r = this.roomForm;
    const on = r.sensors.has(id);
    const [icon] = sensorArt(this.host._sensor(id));
    const sub = [area, inside.has(id) ? this._t("plRowInside") : here ? this._t("plRowHere") : at ? this._t("plPlacedOn", { floor: at.name }) : this._t("plRowOpen")].filter(Boolean).join(" · ");
    // Liegt er in der Form und ist nicht angekreuzt, ist er ausgeschlossen (1.174.0): die Marke sagt es, bevor man übernimmt
    const out = inside.has(id) && !on ? `<span class="ag-pl-outpill">${ic("eyeOff", 14)}${esc(this._t("plExcluded"))}</span>` : "";
    return `<div class="ag-pl-row" data-pe="rm-sensor" data-id="${esc(id)}" role="checkbox" aria-checked="${on}" tabindex="0"><span class="ag-box ${on ? "on" : ""}">${on ? ic("check", 16) : ""}</span>
        <span class="ag-av">${ic(icon, 18)}</span><span class="tx"><b title="${esc(name)}">${esc(name)}</b><small>${txt(sub)}</small>${out}</span></div>`;
  }

  // Filter des Raum-Fensters: Reiter "wo?" und Arten, je mit Zahlen (wie die Sensorliste)
  _roomChips() {
    const r = this.roomForm;
    const items = this._roomItems();
    if (r.kind !== "all" && !items.some((c) => c.kind === r.kind)) r.kind = "all";
    const found = items.filter((c) => matchQuery(r.q, c.name, c.id, c.area));
    const tabs = this._roomTabs();
    const tab = tabs.find(([k]) => k === r.filter) || tabs.at(-1);
    const inTab = found.filter(tab[3]);
    const shown = inTab.filter((c) => r.kind === "all" || c.kind === r.kind).length;
    const info = insideOf(this.floor(), this._formPts()).size ? `<div class="ag-pl-outinfo">${ic("info", 18)}<span>${esc(this._t("plOutInfo"))}</span></div>` : "";
    return `${this._placeBar("plroomf", "rm-filter", tabs.map(([k, icon, label, test]) => [k, icon, this._t(label), found.filter(test).length]), tab[0])}
      ${this._kindsHtml("rm-kind", r.kind, kindCounts(inTab), inTab.length)}
      <div class="ag-pl-shown ag-t2"><span>${esc(this._t("plShownOf", { n: shown, total: items.length }))}</span>${r.kind !== "all" ? `<button type="button" class="ag-link" data-pe="rm-kind" data-v="all">${esc(this._t("plKindReset"))}</button>` : ""}</div>${info}`;
  }

  // Beschriftung des Raums auf dem Plan: Schalter und Lage (oben, Mitte, unten, frei gesetzt; links und rechts gibt es seit 1.141.0 nicht mehr)
  _roomLabelHtml(room) {
    const t = (k) => esc(this._t(k));
    const r = { label: room.label || "center", size: LABEL_SIZES.includes(room.size) ? room.size : "" };
    const on = r.label !== "off";
    const pos = on ? r.label : "center";
    return `<label class="ag-orow ag-pl-lblrow"><span class="ag-oav on" aria-hidden="true">${ic("text", 20)}</span><div class="ag-otx"><b>${t("plLabelShow")}</b><small>${t("plLabelShowHint")}</small></div>
        <button type="button" class="ag-toggle ${on ? "on" : ""}" data-pe="rm-label-toggle" role="switch" aria-checked="${on}" aria-label="${t("plLabelShow")}"></button></label>
      ${on ? `<div class="ag-pl-lblgrid"><span class="ag-t2 ag-small">${t("plLabelPosShort")}</span><div class="ag-seg small ag-pl-lblpos ag-pl-stack" role="tablist" data-seg="pllabel" aria-label="${t("plLabelPos")}">${LABEL_POS.map((k) => `<button type="button" role="tab" data-pe="rm-label-pos" data-v="${k}" class="${pos === k ? "on" : ""}" aria-selected="${pos === k}">${ic(POS_ICON[k], 20)}<span>${t(`plLabel_${k}`)}</span></button>`).join("")}</div>
      <div class="ag-pl-lblsize"><span class="ag-t2 ag-small">${t("plLabelSize")}</span><div class="ag-seg small ag-pl-stack" role="tablist" data-seg="pllabelsize" aria-label="${t("plLabelSize")}">${["", ...LABEL_SIZES].map((k) => `<button type="button" role="tab" data-pe="rm-label-size" data-v="${k}" class="${r.size === k ? "on" : ""}" aria-selected="${r.size === k}" title="${k ? "" : esc(this._t("plLabelSizeFloorTip", { size: this._t(`plLabelSize_${this.floor()?.size || "m"}`) }))}">${ic(k ? SIZE_ICON[k] : "layers", 20)}<span>${t(k ? `plLabelSize_${k}` : "plLabelSize_floor")}</span></button>`).join("")}</div></div></div>` : ""}`;
  }

  // Titel des Fensters mit dem Namen der Form (seit 1.120.0, Wunsch des Nutzers 2026-12-03: "ich kann nicht mehr sehen, auf welchem Raum ich
  // bin"): bei einem Bereich der Name des gewählten Bereichs, solange keiner gewählt ist der bisherige Name der Form; bei einer Zone der
  // Name im Feld, live beim Tippen
  _roomTitle() {
    const r = this.roomForm;
    const area = r.mode === "area";
    const base = this._t(r.id ? (area ? "plAreaEdit" : "plZoneEdit") : area ? "plNewArea" : "plNewZone");
    const name = ((area && this._areaName(r.area)) || r.name || "").replace(/\s+/g, " ").trim();
    return name ? `${base}: ${name}` : base;
  }

  _roomHtml() {
    const t = (k, v) => esc(this._t(k, v));
    const r = this.roomForm;
    const adding = !r.id;
    const problem = r.error ? `<div class="ag-err ag-small" role="alert">${t(r.error, r.errorArgs)}</div>` : "";
    const area = r.mode === "area";
    // Zone oder Bereich (seit 1.119.0, Wunsch des Nutzers 2026-12-03): jederzeit in beide Richtungen umstellbar. Bereich: mit einem Bereich
    // von Home Assistant verknüpft, der Name kommt von dort; Zone: eigener Name
    const modes = [["zone", "plKindZone", "poly"], ["area", "plKindArea", "home"]];
    const mode = chapter(this._t("plKind"), `<div class="ag-seg small ag-pl-mode" role="tablist" data-seg="plmode" aria-label="${t("plKind")}">${modes.map(([k, label, icon]) => `<button type="button" role="tab" data-pe="rm-mode" data-v="${k}" class="${r.mode === k ? "on" : ""}" aria-selected="${r.mode === k}">${ic(icon, 18)}<span>${t(label)}</span></button>`).join("")}</div>`, this._t(area ? "plKindAreaHint" : "plKindZoneHint"));
    const known = this.areas;
    // Ein Bereich, den es nicht mehr gibt, steht nicht zur Wahl; die Form wird beim Speichern ohnehin zur Zone
    const options = [`<option value="" ${known.some((a) => a.id === r.area) ? "" : "selected"}>${t("plAreaChoose")}</option>`, ...known.map((a) => `<option value="${esc(a.id)}" ${a.id === r.area ? "selected" : ""}>${esc(a.name)}</option>`)].join("");
    const fits = area && r.area ? this._areaSensors(r.area).filter((id) => !r.sensors.has(id)).length : 0;
    const ident = area
      ? chapter(this._t("plAreaPick"), `${known.length ? `<select class="ag-input" data-pe="rm-area" aria-label="${t("plAreaPick")}">${options}</select>` : `<div class="ag-pl-note">${ic("info", 18)}<span>${t("plAreaNoAreas")}</span></div>`}${problem}
          <div class="ag-pl-btns ag-pl-areabtn"><button type="button" class="ag-btn ${fits ? "primary" : ""}" data-pe="rm-area-sensors" ${fits ? "" : "disabled"}>${ic("plus", 18)}${t("plAreaSensors")}</button><span class="ag-pl-fits ${fits ? "on" : "ag-t2"}" data-pe-part="areafits">${t(!r.area ? "plAreaSensorsPick" : fits ? (fits === 1 ? "plAreaSensorsFit1" : "plAreaSensorsFitN") : "plAreaSensorsNone", { count: fits })}</span></div>`)
      : chapter(this._t("plRoomName"), `<label class="ag-pl-field"><input class="ag-input" data-pe="rm-name" maxlength="${this.limits.name || 40}" value="${esc(r.name)}" autocomplete="off" aria-label="${t("plRoomName")}"><button type="button" class="ag-clear" data-pe="field-clear" data-for="rm-name" aria-label="${t("plClearField")}" title="${t("plClearField")}" ${r.name ? "" : "hidden"}>${ic("close", 16)}</button></label>${problem}`);
    return `<div class="ag-dlg-body ag-pl-roombody">${iconTitle(adding ? "poly" : "pencil", "on", this._roomTitle())}
      <div class="ag-pl-roomtop">${mode}${ident}</div>
      ${chapter(this._t(area ? "plAreaSensorsTitle" : "plZoneSensorsTitle"), `${searchField("data-pe", "rm-search", r.q, this._t("plSearch"), this._t("clearSearch"))}<div class="ag-pl-filters ag-pl-roomchips" data-pe-part="roomchips">${this._roomChips()}</div>
        <div class="ag-pl-sensorpick" data-pe-part="roomrows">${this._roomRows()}</div>`, adding ? this._t("plSuggestSensors") : "")}
      <div class="ag-dlg-btns ag-pl-roombtns">${adding ? "" : `<button class="ag-btn" data-pe="room-redraw" data-id="${esc(this.roomForm.id)}">${ic("poly", 18)}${t("plRedraw")}</button><button class="ag-btn" data-pe="room-del-form">${ic("trash", 18)}${t(area ? "plAreaDelete" : "plZoneDelete")}</button><span class="ag-grow"></span>`}<button class="ag-btn" data-pe="room-cancel">${ic("close", 18)}${t("cancel")}</button><button class="ag-btn primary" data-pe="room-ok">${ic(adding ? "plus" : "check", 18)}${t(adding ? "plAddBtn" : "apply")}</button></div></div>`;
  }

  // ----- Ereignisse; true = erledigt -----

  onClick(el, ev) {
    const act = el.dataset.pe;
    const id = el.dataset.id;
    const f = this.floor();
    switch (act) {
      case "shape-mode":
        if (this.sel?.kind === "room") {
          this.modeFor = { id: this.sel.id, mode: el.dataset.v === "rect" ? "rect" : "free" };
          this.sel.corner = null;
          this.sel.frame = null;
          this.render();
        }
        return true;
      case "tool":
        this.cropping = false; // ein anderes Werkzeug beendet das Zuschneiden
        this.d3 = false; // Werkzeuge arbeiten auf dem flachen Plan
        // "Zeichnen" beginnt mit der zuletzt gewählten Form; "Rechteck" und "Freie Form" der zweiten Leiste merken sie
        this.tool = el.dataset.tool === "draw" ? this.drawShape : el.dataset.tool;
        if (this.tool === "rect" || this.tool === "poly") this.drawShape = this.tool;
        if (this.tool !== "rect" && this.tool !== "poly") this.redraw = null;
        if (this.drawing && this.tool !== (this.drawing.rect ? "rect" : "poly")) this.drawing = null;
        if (this.tool === "rect" || this.tool === "poly") {
          this.sel = null;
          this.pick = null;
        }
        if (this.tool === "sensor") this._sensorsTab();
        this.render();
        if (this.tool === "sensor" && !this.pick) this._showTray();
        return true;
      case "show-tray": this._showTray(); return true;
      case "view-keep": this.keepView(); return true;
      case "dim":
        // 2D | 3D der Fläche (2.13.0); Zuschneiden und Auswahl gehören zum flachen Plan
        this.d3 = el.dataset.v === "3d" && this._can3d(f);
        this.cropping = false;
        this.sel = null;
        this.drawing = null;
        this.render();
        return true;
      case "view-keep3d": {
        // Blickwinkel und Zoom der Fläche als Standard des Stockwerks; das Stockwerk startet dann in 3D (ein altes "startet in 2D" fällt weg)
        const cam = f?.model?.on ? this._cam3dTarget(f) : undefined;
        if (cam === undefined) return true;
        this._m3edit(f, (m) => { if (cam) m.cam = cam; else delete m.cam; delete m.std; });
        this.render();
        this.host._toast(this._t("plViewKeptAll"));
        return true;
      }
      case "zoom-in": this._zoomStep(1); return true;
      case "zoom-out": this._zoomStep(-1); return true;
      case "zoom-value": el.select?.(); return true;
      case "zoom-fit": this._zoomFit(); return true;
      case "undo": this.undo(); return true;
      case "redo": this.redo(); return true;
      case "floor":
        this.floorId = id;
        this.cropping = false;
        this.d3 = false;
        this.sel = null;
        this.pick = null;
        this.drawing = null;
        this.render();
        return true;
      case "floor-add": this.openFloorForm(null); return true;
      case "floors": this.openFloorsDialog(); return true;
      case "floors-close": this.host._closeDialog("ag-plfloors"); return true;
      case "floor-edit": this.openFloorForm(id); return true;
      case "floor-del": this._deleteFloor(id); return true;
      case "floor-up": this._moveFloor(id, -1); return true; // oben = weiter links in der Leiste
      case "floor-down": this._moveFloor(id, 1); return true;
      case "floor-grip": return true; // der Greifer wird gezogen (onPointerDown) oder mit den Pfeiltasten bedient (onKeyDown); ein Klick tut nichts
      case "floor-cancel":
        this.form = null;
        this.host._closeDialog("ag-plfloor");
        return true;
      case "floor-ok": this.floorOk(); return true;
      case "fl-zone": // ein Klick auf die Fläche wählt wie der Knopf
      case "fl-pick": if (!this.form?.busy) this.host._root.querySelector("#ag-plfloor [data-pe=fl-file]")?.click(); return true;
      case "field-clear": {
        const input = el.closest(".ag-pl-field")?.querySelector("input");
        if (input) {
          input.value = "";
          input.dispatchEvent(new Event("input", { bubbles: true }));
          input.focus({ preventScroll: true });
        }
        return true;
      }
      case "fl-size-all":
        if (this.form) {
          const dlg = this.host._root.getElementById("ag-plfloor");
          this.form.name = dlg.querySelector("[data-pe=fl-name]")?.value ?? this.form.name;
          this.form.short = dlg.querySelector("[data-pe=fl-short]")?.value ?? this.form.short;
          this.form.sizeAll = !this.form.sizeAll;
          this.renderForm();
        }
        return true;
      case "fl-icon":
        if (this.form && (el.dataset.v === "" || FLOOR_ICONS.includes(el.dataset.v))) {
          const dlg = this.host._root.getElementById("ag-plfloor");
          this.form.name = dlg.querySelector("[data-pe=fl-name]")?.value ?? this.form.name;
          this.form.short = dlg.querySelector("[data-pe=fl-short]")?.value ?? this.form.short;
          this.form.icon = el.dataset.v;
          this.renderForm();
        }
        return true;
      case "fl-size":
        if (this.form && LABEL_SIZES.includes(el.dataset.v)) {
          const dlg = this.host._root.getElementById("ag-plfloor");
          this.form.name = dlg.querySelector("[data-pe=fl-name]")?.value ?? this.form.name;
          this.form.short = dlg.querySelector("[data-pe=fl-short]")?.value ?? this.form.short;
          this.form.size = el.dataset.v;
          if (!this._ownSizes(this.form)) this.form.sizeAll = false; // der Schalter ist weg: nie ein unsichtbarer Schalter, der noch an ist
          this.renderForm();
        }
        return true;
      case "fl-noimg":
        this.form.image = null;
        this.form.fileName = "";
        this.renderForm();
        return true;
      case "fl-sug": {
        const name = this._suggest()[Number(el.dataset.i)];
        this.form.name = name;
        this.form.problem = "";
        if (!this.form.shortTouched) this.form.short = this._shorts()[Number(el.dataset.i)] || "";
        this.renderForm();
        this._focus("#ag-plfloor [data-pe=fl-name]");
        return true;
      }
      case "step":
        this.step = Number(el.dataset.step);
        this.render();
        return true;
      case "grid":
        this.grid = !this.grid;
        this.render();
        return true;
      case "guides":
        this.guides = !this.guides;
        this.render();
        return true;
      case "nudge":
        if (ev?.detail === 0) this._nudge(Number(el.dataset.dx), Number(el.dataset.dy)); // Tastatur; Maus und Finger laufen über pointerdown
        if (ev?.detail === 0) this.render();
        return true;
      case "point": this._centre(); return true;
      case "draw-back": {
        const d = this.drawing;
        if (d) {
          if (d.rect) {
            d.a = null;
            d.cur = null;
          } else {
            d.pts.pop();
            d.cur = null;
          }
          this.render();
        }
        return true;
      }
      case "draw-cancel":
        this.drawing = null;
        if (this.redraw) {
          this.redraw = null;
          this.tool = "select";
        }
        this.render();
        return true;
      case "room-redraw": {
        const room = f?.rooms.find((r) => r.id === id);
        if (!room) return true;
        if (this.roomForm) {
          this.roomForm = null;
          this.host._closeDialog("ag-plroom");
        }
        this.redraw = room.id;
        this.drawing = null;
        this.sel = null;
        this.pick = null;
        this.tool = this._shapeOf(room) === "free" ? "poly" : "rect"; // wie die Form zuletzt gezeichnet wurde (1.166.0); die andere bleibt wählbar
        this.render();
        this._showStage();
        return true;
      }
      case "room-del-form":
        // Erst fragen (über dem Fenster der Form), dann schliessen und löschen; Abbrechen lässt das Fenster offen
        if (this.roomForm?.id) {
          const rid = this.roomForm.id;
          this._askDeleteRoom(rid).then((ok) => {
            if (!ok || this.roomForm?.id !== rid) return;
            this.roomForm = null;
            this.host._closeDialog("ag-plroom");
            this.render();
          });
        }
        return true;
      case "draw-done": this.finishDrawing(); return true;
      case "mark-remove": if (this.sel?.kind === "mark") this._askRemoveMark(this.sel.e); return true;
      case "mark-edit": this.openMarkForm(id); return true;
      case "mark-ok": this.markOk(); return true;
      case "mark-cancel":
        this.markForm = null;
        this.host._closeDialog("ag-plmark");
        return true;
      case "mk-label":
        if (this.markForm && ["", ...MARK_LABELS].includes(el.dataset.v)) {
          const input = this.host._root.querySelector("#ag-plmark [data-pe=mk-name]");
          if (input) this.markForm.name = input.value;
          this.markForm.label = el.dataset.v;
          this.renderMark();
        }
        return true;
      case "corner-del": this._deleteCorner(); return true;
      case "room-pick":
        if (ev?.target?.closest?.(".ag-iconbtn")) return false;
        this.sel = { kind: "room", id, corner: null };
        this.pick = null;
        this.tool = "select";
        this.drawing = null;
        this.render();
        return true;
      case "room-edit": this.openRoomForm(id); return true;
      case "room-del": this._askDeleteRoom(id); return true;
      case "room-cancel":
        this.roomForm = null;
        this.host._closeDialog("ag-plroom");
        return true;
      case "room-ok": this.roomOk(); return true;
      case "rm-mode":
        if (this.roomForm && ["zone", "area"].includes(el.dataset.v) && this.roomForm.mode !== el.dataset.v) {
          const r = this.roomForm;
          const input = this.host._root.querySelector("#ag-plroom [data-pe=rm-name]");
          if (input) r.name = input.value; // der getippte Name bleibt, falls man zurück zur Zone wechselt
          r.mode = el.dataset.v;
          r.error = "";
          this.renderRoom();
        }
        return true;
      case "rm-area-sensors": {
        const r = this.roomForm;
        if (!r || r.mode !== "area") return true;
        const add = this._areaSensors(r.area).filter((x) => !r.sensors.has(x));
        for (const x of add) r.sensors.add(x);
        this.renderRoom();
        this.host._toast(this._t(add.length === 1 ? "plAreaSensorsDone1" : "plAreaSensorsDoneN", { count: add.length }));
        return true;
      }
      case "rm-filter":
        if (this.roomForm) {
          this.roomForm.filter = this._roomTabs().some(([k]) => k === el.dataset.v) ? el.dataset.v : "all";
          this._renderRoomList();
        }
        return true;
      case "rm-kind":
        if (this.roomForm) {
          this.roomForm.kind = el.dataset.v || "all";
          this._renderRoomList();
        }
        return true;
      // Name auf dem Plan (seit 1.119.0 in der Seitenleiste der gewählten Form, Wunsch des Nutzers 2026-12-03: "damit man den Plan beim
      // Verstellen gleichzeitig sehen kann"): jede Wahl ändert den Entwurf sofort (ein Rückgängig-Schritt), gespeichert wird im Editor
      case "rm-label-toggle": {
        const room = this._selRoom();
        if (room) {
          this._edit(() => {
            if (room.label === "off") {
              const last = this._lastPos.get(room.id) || { label: "center" };
              if (last.label === "center") delete room.label;
              else room.label = last.label;
              // Immer auf dem Plan (1.141.1): der gemerkte Punkt steht nicht im Rückgängig, ein zurückgenommener Bildwechsel liesse ihn sonst ausserhalb
              if (last.label === "manual") [room.lx, room.ly] = [clamp(last.at[0], 0, W), clamp(last.at[1], 0, this.floor()?.h ?? DEFAULT_H)];
            } else {
              // Ein manueller Name merkt seinen Punkt: wieder eingeschaltet steht er, wo er stand
              this._lastPos.set(room.id, { label: room.label || "center", at: room.label === "manual" ? [room.lx, room.ly] : null });
              room.label = "off";
              delete room.lx;
              delete room.ly;
            }
          });
          this.render();
        }
        return true;
      }
      case "rm-label-size": {
        const room = this._selRoom();
        if (room && (el.dataset.v === "" || LABEL_SIZES.includes(el.dataset.v)) && (room.size || "") !== el.dataset.v) {
          this._edit(() => {
            if (el.dataset.v) room.size = el.dataset.v;
            else delete room.size; // ohne eigenen Wert gilt die Schriftgrösse des Stockwerks
          });
          this.render();
        }
        return true;
      }
      case "rm-label-pos": {
        const room = this._selRoom();
        if (room && LABEL_POS.includes(el.dataset.v) && (room.label || "center") !== el.dataset.v) {
          const f = this.floor();
          this._edit(() => {
            if (el.dataset.v === "manual") {
              // "Manuell" beginnt dort, wo der Name gerade steht (kein Sprung); danach zieht man ihn oder nimmt das Steuerkreuz
              const [x, y] = labelSpot(room.pts, room.label || "center", room);
              room.lx = clamp(Math.round(x), 0, W);
              room.ly = clamp(Math.round(y), 0, f?.h ?? DEFAULT_H);
            } else {
              delete room.lx;
              delete room.ly;
            }
            if (el.dataset.v === "center") delete room.label;
            else room.label = el.dataset.v;
          });
          this.render();
        }
        return true;
      }
      case "room-align": this._alignRoom(id); return true;
      case "rooms-detect": this._detectRooms(); return true;
      case "found-toggle": this._foundToggle(Number(el.dataset.i), el.matches(".ag-pl-frow") && el === this.host._root.activeElement); return true;
      case "found-ok": this._foundApply(); return true;
      case "found-no":
        this.found = null;
        this.render();
        return true;
      case "align-ok": this._alignApply(); return true;
      case "align-no":
        this.align = null;
        this.render();
        return true;
      case "room-readd": {
        const room = f?.rooms.find((x) => x.id === id);
        const e = el.dataset.e;
        if (!room || !outOf(room).includes(e)) return true;
        if (room.sensors.length >= (this.limits.room_sensors || 100)) {
          this.host._toast(this._t("plRoomFull"));
          return true;
        }
        this._edit(() => {
          dropOut(room, e);
          if (!room.sensors.includes(e)) room.sensors.push(e);
        });
        this.render();
        this.host._toast(this._t("plReadded", { name: this._name(e), room: room.name }));
        return true;
      }
      case "rm-sensor": {
        const r = this.roomForm;
        if (!r) return true;
        if (r.sensors.has(id)) r.sensors.delete(id);
        else r.sensors.add(id);
        el.setAttribute("aria-checked", String(r.sensors.has(id)));
        const box = el.querySelector(".ag-box");
        box.classList.toggle("on", r.sensors.has(id));
        box.innerHTML = r.sensors.has(id) ? ic("check", 16) : "";
        // Marke "Ausgeschlossen" der Zeile nachführen (nur diese Zeile; die übrigen bleiben stehen)
        const c = this._roomItems().find((x) => x.id === id);
        if (c) el.outerHTML = this._roomRowHtml(c, insideOf(this.floor(), this._formPts()));
        this.host._root.querySelector(`#ag-plroom [data-pe="rm-sensor"][data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
        // Die Zahlen folgen sofort (1.173.0); die Zeilen bleiben, damit eine abgewählte Zeile unter "In der Zone" nicht unter dem Finger verschwindet
        this._renderRoomList(false);
        return true;
      }
      case "tray": {
        if (!f) return true;
        const at = this._placed(id);
        this.drawing = null;
        if (at && at.id === f.id) {
          this.sel = { kind: "mark", e: id };
          this.pick = null;
          this.tool = "select";
        } else {
          this.pick = id;
          this.sel = null;
          this.tool = "sensor";
        }
        this.render();
        this._showStage();
        return true;
      }
      case "tf-turn": {
        if (!f?.image) return true;
        this._edit(() => {
          let r = (f.tf?.r ?? 0) + Number(el.dataset.v);
          if (r > 1800) r -= 3600;
          if (r < -1800) r += 3600;
          this._tfSet(f, "r", r);
        });
        this.render();
        return true;
      }
      case "m3-on":
        if (!f?.image) return true;
        // Wer ein Modell erstellt, dessen Stockwerk startet danach in 3D (Standard ohne Angabe); die Korrekturen bleiben beim Ausschalten
        // Ein Modell ohne Korrekturen (neu erstellt) rechnet mit der neuen Erkennung (2.36.0); beim Ausschalten fällt die Angabe wieder weg, damit ein
        // unberührtes Modell wie bisher ganz verschwindet
        this._m3edit(f, (m) => {
          m.on = !m.on;
          const any = (this.host.plan.p3?.FIX_KEYS || []).some((k) => k in m);
          if (m.on && !any) m.det = 2;
          else if (!m.on && !any && Object.keys(m).every((k) => k === "on" || k === "det")) delete m.det;
        });
        this._m3cam = null;
        this.render();
        return true;
      case "m3-open":
        if (f?.model?.on) this.host.plan3dEdit.open(f.id);
        return true;
      case "m3-redetect":
        this._redetect(f);
        return true;
      case "m3-upgrade":
        this._upgrade(f);
        return true;
      // "Blickwinkel übernehmen" gibt es seit 2.12.1 nicht mehr (Wunsch des Nutzers 2026-12-12: "brauche ich nicht"); ein gespeicherter
      // Blickwinkel des Stockwerks (model.cam) gilt weiter, gemerkt wird mit dem Schloss der Ansicht je Gerät
      case "crop-tool":
        if (!f?.image) return true;
        // Zuschneiden (2.13.0): solange das Werkzeug offen ist, zieht jede Geste auf dem Plan den Rahmen; nichts ist gewählt, nichts wird gezeichnet
        this.cropping = !this.cropping;
        if (this.cropping) {
          // Der Rahmen liegt auf dem flachen Plan (2.17.2, Meldung des Nutzers 2026-12-14: in 3D tat der Knopf nichts Sichtbares)
          this.d3 = false;
          this.sel = null;
          this.drawing = null;
          this.redraw = null;
          this.tool = "select";
        }
        this.render();
        return true;
      case "crop-done":
        this.cropping = false;
        this.render();
        return true;
      case "crop-reset":
        if (!f?.crop) return true;
        this._edit(() => {
          const before = f.crop;
          delete f.crop;
          this._normCrop(f, before);
        });
        this.render();
        return true;
      case "tf-reset":
        if (!f?.image) return true;
        this._edit(() => { delete f.tf; });
        this.render();
        return true;
      case "side-tab":
        this.cropping = false; // das Werkzeug gehört zum Reiter "Planbild"
        this.sideTab = ["rooms", "image"].includes(el.dataset.tab) ? el.dataset.tab : "sensors";
        // Jeder Reiter zeigt nur das Seine (1.123.0, Wunsch des Nutzers 2026-12-03): eine gewählte Form gehört zu "Bereiche & Zonen", ein gewählter
        // Sensor zu "Sensoren"; der Wechsel auf einen anderen Reiter hebt die Auswahl auf
        if (this.sel && (this.sel.kind === "room" ? "rooms" : "sensors") !== this.sideTab) this.sel = null;
        this.render();
        return true;
      case "tray-kind":
        this.kind = el.dataset.v || "all";
        this.render();
        return true;
      case "tray-filter":
        this.place = TRAY_PLACES.some(([k]) => k === el.dataset.v) ? el.dataset.v : "open";
        this.render();
        return true;
      case "tray-search-clear": {
        const input = this.host._root.querySelector("#ag-planedit [data-pe=tray-search]");
        this.q = "";
        if (input) {
          input.value = "";
          input.focus();
        }
        el.hidden = true;
        this.renderTray();
        return true;
      }
      case "rm-search-clear": {
        // Das X im Suchfeld des Fensters einer Form (Review 2026-12-14, PPLAN-1): ohne diesen Fall tat es nichts
        const input = this.host._root.querySelector("#ag-plroom [data-pe=rm-search]");
        if (this.roomForm) this.roomForm.q = "";
        if (input) {
          input.value = "";
          input.focus();
        }
        el.hidden = true;
        this._renderRoomList();
        return true;
      }
      case "room-search-clear": {
        const input = this.host._root.querySelector("#ag-planedit [data-pe=room-search]");
        this.rq = "";
        if (input) {
          input.value = "";
          input.focus();
        }
        el.hidden = true;
        this.renderRooms();
        return true;
      }
      case "save": this.save(); return true;
      case "reload": this.reload(); return true;
      case "cancel": this.close(); return true;
      default: return false;
    }
  }

  onInput(el) {
    const act = el.dataset.pe;
    // Jedes Textfeld hat sein X zum Leeren (Vorgabe des Nutzers): es ist nur mit Inhalt zu sehen
    const clear = el.closest?.(".ag-pl-field")?.querySelector("[data-pe=field-clear]");
    if (clear) clear.hidden = !el.value;
    if (act === "tf") {
      this._tfInput(el);
      return true;
    }
    if (act === "m3-h") {
      const f = this.floor();
      const v = Math.round(Number(el.value) * 100);
      if (!f?.model || !Number.isFinite(v) || v < 200 || v > 400) return true;
      if (this._m3Before == null) this._m3Before = JSON.stringify(this.draft.floors);
      f.model = { ...f.model, h: v };
      if (v === 250) delete f.model.h;
      for (const other of this.dlg?.querySelectorAll("[data-pe=m3-h]") || []) if (other !== el) other.value = (v / 100).toFixed(2);
      this._mount3d();
      return true;
    }
    if (act === "tray-search") {
      this.q = el.value;
      const clear = this.host._root.querySelector("#ag-planedit [data-pe=tray-search-clear]");
      if (clear) clear.hidden = !this.q;
      this.renderTray();
      return true;
    }
    if (act === "room-search") {
      this.rq = el.value;
      const clear = this.host._root.querySelector("#ag-planedit [data-pe=room-search-clear]");
      if (clear) clear.hidden = !this.rq;
      this.renderRooms();
      return true;
    }
    if (act === "fl-name" && this.form) {
      this.form.name = el.value;
      if (!this.form.shortTouched) {
        this.form.short = this._shortOf(el.value);
        const short = this.host._root.querySelector("#ag-plfloor [data-pe=fl-short]");
        if (short) short.value = this.form.short;
      }
      return true;
    }
    if (act === "fl-short" && this.form) {
      this.form.short = el.value;
      this.form.shortTouched = true;
      return true;
    }
    if (act === "rm-search" && this.roomForm) {
      this.roomForm.q = el.value;
      const clear = this.host._root.querySelector("#ag-plroom [data-pe=rm-search-clear]");
      if (clear) clear.hidden = !this.roomForm.q;
      this._renderRoomList();
      return true;
    }
    if (act === "mk-name" && this.markForm) {
      this.markForm.name = el.value;
      return true;
    }
    if (act === "rm-name" && this.roomForm) {
      this.roomForm.name = el.value;
      // Der Titel nennt die Form und schreibt beim Tippen mit (ohne das Fenster neu zu zeichnen: das Feld behält den Fokus)
      const title = this.host._root.querySelector("#ag-plroom .ag-ttl > span:last-child");
      if (title) title.textContent = this._roomTitle();
      return true;
    }
    return false;
  }

  onChange(el) {
    if (el.dataset.pe === "zoom-value") {
      this._zoomTo(el.value.replace(/[^0-9]/g, ""));
      return true;
    }
    if (el.dataset.pe === "rm-area" && this.roomForm) {
      this.roomForm.area = this.areas.some((a) => a.id === el.value) ? el.value : "";
      this.roomForm.error = "";
      this.renderRoom();
      return true;
    }
    if (el.dataset.pe === "m3-h") {
      if (this._m3Before != null) this._pushUndo(this._m3Before);
      this._m3Before = null;
      this.render();
      return true;
    }
    if (el.dataset.pe === "tf") {
      if (this._tfBefore != null) this._pushUndo(this._tfBefore);
      this._tfBefore = null;
      this.render(); // Zahlenfeld auf den gültigen Wert, Knopf "Zurücksetzen" und Zähler der Änderungen
      return true;
    }
    if (el.dataset.pe === "fl-file") {
      const file = el.files?.[0];
      el.value = "";
      this.pickImage(file);
      return true;
    }
    return false;
  }
}
