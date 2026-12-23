// Plan der Übersicht (1.112.0): dritte Ansicht neben Liste und Karten. Stockwerke mit Planbild, Sensoren an ihrem Platz, Bereiche und Zonen als
// Flächen, die bei offenem Fenster, offener Tür oder Bewegung in der Akzentfarbe leuchten und bei Alarm und Gefahrmeldern rot. Der Plan ist nur Anzeige: er löst nie etwas aus.
// Dieses Modul zeichnet die Ansicht und die Bausteine der Fläche (stageHtml), die das Bearbeiten (planedit.js) mitnutzt; die Daten kommen vom Server
// (alarmageddon/data, "plans"), das Bild lädt das Panel mit der Anmeldung von Home Assistant (hass.fetchWithAuth) und zeigt es als blob-Adresse:
// die Adresse des Bildes verlangt einen Administrator, ein Grundriss ist vertraulich.

const V = new URL(import.meta.url).search;
const { ic, esc, txt, DC, isLock, lockView, lockSvg, fmtStamp } = await import(`./common.js${V}`);
const { normMonitor } = await import(`./monitor.js${V}`);
const WORKER_MS = 20000; // so lange darf die Erkennung im Hintergrund brauchen, dann rechnet der Hauptthread selbst (2.12.0)
const TIP_RULES_MAX = 3; // so viele Regeln stehen im Mini-Fenster, der Rest über "+N weitere" in der Sensoransicht
const RULE_ORDER = { out: 0, on: 1, off: 2 };
// Marke "Batterie schwach" (seit 1.140.1, Mockup plan-marken-v1, Variante A, Entscheid des Nutzers 2026-12-04): gefüllte liegende Batterie mit fast
// leerem Pegel in einer orangen Kapsel. Die Umriss-Batterie aus common.js war in 9 px nur ein Fleck; die Kapsel unterscheidet sich in der Form vom
// runden "!" der Störung, auch ohne Farbe
const BAT_LOW = `<svg class="ag-pl-batic" viewBox="0 0 16 10" width="12" height="8" aria-hidden="true"><path d="M1.5,0h11a1.5,1.5 0 0 1 1.5,1.5v7a1.5,1.5 0 0 1 -1.5,1.5h-11a1.5,1.5 0 0 1 -1.5,-1.5v-7a1.5,1.5 0 0 1 1.5,-1.5zM2,2v6h3v-6z" fill-rule="evenodd" fill="currentColor"/><rect x="14.5" y="3" width="1.5" height="4" rx=".6" fill="currentColor"/></svg>`;

// Melder, die Gefahr melden: ihr Zustand färbt den Raum rot, nie nur orange
export const DANGER = new Set(["smoke", "gas", "carbon_monoxide", "heat", "moisture", "glass_break", "tamper"]);
// Symbole, die ein Stockwerk in der Leiste tragen kann (wie auf dem Server: plans.FLOOR_ICONS); ein anderer Wert zeigt kein Symbol
export const FLOOR_ICONS = ["home", "roof", "stairs", "arrowUp", "arrowDown", "garage", "car", "archive", "door", "window", "bed", "silverware", "laptop", "moon", "bulb", "water", "tree", "flower", "dumbbell", "palette", "wrench", "person", "peopleGroup", "key"];
export const floorIcon = (floor, size = 16) => (FLOOR_ICONS.includes(floor?.icon) ? ic(floor.icon, size) : "");
const MOTION = new Set(["motion", "occupancy", "presence", "moving"]);
const VIEW_ZOOM_MAX = 8; // grösster Zoom der Ansicht bei offenem Schloss
const VIEW_ZOOM_MIN = 0.5; // kleinster (wie im Editor)
const MARK_ZOOM_POW = 0.45; // Sensoren wachsen beim Hineinzoomen gedämpft mit: bei 200 % rund 1,4-fach, bei 400 % rund 1,9-fach
const MARK_ZOOM_MAX = 2.2;
const LOCK_MS = 400; // Dauer der Schloss-Animation, wie in styles.js (ag-lk-open, ag-lk-close)
const VIEW_KEEP = 0.15; // so viel der Fläche bleibt mindestens im Rahmen (Anteil des Rahmens)
// Fläche über die ganze Breite der Karte (1.182.0, Wunsch des Nutzers 2026-12-08: "einfach die nutzbare Fläche erweitern, dass sie nicht durch die
// gestrichelte Linie limitiert ist"): der Rahmen behält die Form des Plans und bleibt die Grundlage jeder Ansicht; daneben zeigt und bedient die Karte
// bis an ihren Rand (CSS --pl-side). Gemerkte Ansichten werden beim Laden nur grob begrenzt (so viele Rahmenbreiten seitlich), damit ein auf einem
// breiten Bildschirm weit hinausgeschobener Plan nicht schon beim Laden zurückspringt; begrenzt wird beim Verschieben mit der Breite von jetzt.
const VIEW_SIDE_LOOSE = 4;
// Wischen zwischen den Stockwerken (1.161.0, Wunsch des Nutzers 2026-12-06: "nicht zu sensibel, relativ stark rüberwischen", damit Scrollen nie
// aus Versehen das Stockwerk wechselt): nur bei geschlossenem Schloss, nur mit Finger oder Stift, nie im Editor
// Leichter seit 1.187.0 (Meldung des Nutzers 2026-12-09: "etwas zu anstrengend", "klebt"): 25 % statt 30 %, 60 statt 90 px, kein Zeitlimit mehr (ein
// ruhiges Mitziehen über die Schwelle wechselt), Schwung ab 10 % und 0,5 px/ms, der Plan hängt dem Finger nur noch 20 statt 38 px nach.
const SWIPE_SHARE = 0.25; // mindestens so viel der Breite des Plans waagrecht
const SWIPE_MIN = 60; // und mindestens so viele Pixel
const SWIPE_SLOPE = 0.5; // senkrecht höchstens so viel der waagrechten Strecke (sonst ist es Scrollen)
const SWIPE_STALE = 3200; // ein Loslassen, das so lange nicht ankam, gilt als verloren (bis 1.186.0 auch Zeitlimit der Geste: 0,8 s)
// Mitziehen (1.162.0, Entscheid des Nutzers 2026-12-06 nach dem Mockup plan-wischen-v1: Variante A, Zeitlimit und Schwung an): der Plan geht erst
// nach einer toten Zone mit, weich anlaufend; das Nachbarstockwerk schiebt sich herein; beim Loslassen federt alles hinüber oder zurück
const SWIPE_DEAD = 10; // so viele Pixel bewegt sich nichts
const SWIPE_SOFT = 20; // danach läuft der Plan über so viele Pixel weich an
const SWIPE_GAP = 0.06; // Abstand zwischen zwei Stockwerken (Anteil der Breite)
const PRE3D_MS = 200; // so lange nach dem letzten Zeichnen rechnet die Ansicht die Nachbarn in 3D voraus (2.37.1)
const SWIPE_EDGE = 0.12; // am ersten und letzten Stockwerk gibt der Plan höchstens so viel nach (Gummiband)
const SWIPE_FLICK_SHARE = 0.1; // Schwung: ein schnelles Wischen wechselt schon ab so viel der Breite
const SWIPE_FLICK_V = 0.5; // ab dieser Geschwindigkeit (Pixel je Millisekunde) am Ende der Geste
const SWIPE_K = 300; // Feder: Steifigkeit
const SWIPE_DAMP = 0.86; // Feder: Dämpfung (1 = ohne Nachschwingen)
// Nie aus dem Bild (1.163.0, Meldung des Nutzers 2026-12-06: am letzten Stockwerk mit Schwung weiter gewischt, verschwand der Plan): die Feder
// nimmt höchstens so viel Schwung mit (Breiten je Sekunde), läuft nie weiter hinaus als beim Loslassen und höchstens so weit über die Mitte
const SWIPE_V_MAX = 6;
const SWIPE_OVER = 0.04;
const EMPTY = { rev: 0, floors: [], images: {}, limits: {} };
const NO_PLAN = { rev: 0, floors: [] }; // eine Anlage ohne eigenen Plan
const RETRY_MS = 60000; // ein Bild, das nicht ladbar war, wird frühestens nach dieser Zeit wieder geholt

// ----- Geometrie (Einheiten des Plans: Breite 1000, Höhe je Stockwerk) -----

// Liegt der Punkt im Vieleck? (Strahlverfahren)
export function inPoly([x, y], pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function edgeDist([x, y], [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len)) : 0;
  return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
}

// Doppelte Fläche eines Vielecks (Gauss): nur zum Vergleichen, welche Form die kleinere ist
export function polyArea(pts) {
  return Math.abs(pts.reduce((sum, p, i) => sum + p[0] * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * p[1], 0));
}

const LABELS = new Map();
// Ort der Beschriftung: der Punkt im Innern mit dem grössten Abstand zum Rand (Gittersuche; der Schwerpunkt läge bei einem L-förmigen Raum oft draussen)
export function labelPoint(pts) {
  const key = pts.join(";");
  if (LABELS.has(key)) return LABELS.get(key);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let best = [(x0 + x1) / 2, (y0 + y1) / 2];
  let dist = -1;
  const n = 16;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const p = [x0 + ((x1 - x0) * (i + 0.5)) / n, y0 + ((y1 - y0) * (j + 0.5)) / n];
      if (!inPoly(p, pts)) continue;
      const d = Math.min(...pts.map((q, k) => edgeDist(p, q, pts[(k + 1) % pts.length])));
      if (d > dist) {
        dist = d;
        best = p;
      }
    }
  }
  if (LABELS.size > 400) LABELS.clear();
  LABELS.set(key, best);
  return best;
}

// Lage des Raumnamens (1.114.0, Wunsch des Nutzers 2026-12-01): "center" ist der Punkt am weitesten vom Rand (wie bisher), sonst oben oder unten im
// Raum. Gerechnet wird mit Zeilen, die im Raum liegen (auch bei einem Vieleck), nie ausserhalb; findet sich nichts, gilt "center". "manual" (seit
// 1.141.0, Wunsch des Nutzers 2026-12-04) ist der gespeicherte Punkt `lx`/`ly` des Raums (dann `room` übergeben).
// "left"/"right" kommen nur noch in Daten bis 1.141.x vor, die der Server beim Einlesen zu "manual" umrechnet (plans._legacy_label rechnet
// diese Zeilen nach); sie bleiben hier, damit solche Daten nie anders aussehen als früher.
// Gibt [x, y, Ausrichtung] zurück: "mid" (Text mittig am Punkt), "start" (Text beginnt am Punkt) oder "end" (Text endet am Punkt).
export function labelSpot(pts, pos, room) {
  if (pos === "manual" && Number.isFinite(room?.lx) && Number.isFinite(room?.ly)) return [room.lx, room.ly, "mid"];
  const [cx, cy] = labelPoint(pts);
  if (!pos || pos === "center") return [cx, cy, "mid"];
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const PAD = 26;
  const STEP = 8;
  if (pos === "top" || pos === "bottom") {
    const dir = pos === "top" ? 1 : -1;
    let y = pos === "top" ? y0 + PAD : y1 - PAD;
    for (let i = 0; i < 80 && y >= y0 && y <= y1; i++, y += dir * STEP) {
      const hit = [];
      for (let x = x0; x <= x1; x += STEP) if (inPoly([x, y], pts)) hit.push(x);
      if (hit.length) return [(hit[0] + hit[hit.length - 1]) / 2, y, "mid"];
    }
  } else if (pos === "left" || pos === "right") {
    const hit = [];
    for (let x = x0; x <= x1; x += STEP) if (inPoly([x, cy], pts)) hit.push(x);
    if (hit.length) return pos === "left" ? [hit[0] + 10, cy, "start"] : [hit[hit.length - 1] - 10, cy, "end"];
  }
  return [cx, cy, "mid"];
}

export class PlanUi {
  constructor(host) {
    this.host = host;
    this.blobs = new Map(); // Kennung des Bildes -> blob-Adresse | "loading" | { error, at }
    this.floorId = host._loadPref("planfloor", "");
    this.roomId = null; // angetippter Raum (zeigt seine Sensoren)
    this._prev = new Map(); // letzter gesehener Zustand je Sensor
    this._offSeen = new Map(); // wann das Panel ein "an -> aus" sah (Nachleuchten der Bewegung)
    this._lockSeen = new Map(); // Schloss -> { open, at }: letzter gesehener Zustand und wann er wechselte (Bewegung des Bügels)
    this._glowTimer = 0;
    this._glowAt = 0;
    // Ausschnitt der Ansicht je Stockwerk (seit 1.116.0, Wunsch des Nutzers 2026-12-02): Zoom und Lage, je Gerät gemerkt (nie auf dem Server:
    // ein Ausschnitt für den Monitor passt am Handy selten). Geändert wird er nur bei offenem Schloss; die Lage des Bildes im Editor bleibt davon unberührt.
    this.views = this._loadViews();
    this.unlocked = false;
    this.tip = null; // Sensor, dessen Mini-Fenster offen ist
    this.g = null; // laufende Geste (Verschieben)
    this._touch = new Map();
    this._pinch = null;
    // 3D-Ansicht (2.2.0): Modell je Planbild, Bilder für den Boden, Übergang (0 = Draufsicht, 1 = 3D), Wandmodus je Gerät ("Vorne durchsichtig" Standard)
    this._geos = new Map();
    this._imgEls = new Map();
    this._snaps = new Map(); // Stockwerk -> Standbild der 3D-Ansicht fürs Wischen (2.13.1): { url, h }
    this._grow = 1;
    // Wände und Durchsicht getrennt (seit 2.30.0, Wunsch des Nutzers 2026-12-17: "durchsichtig von den hohen Wänden trennen"): Wände "full" (Hoch) oder
    // "low" (Niedrig), dazu der Schalter "Durchsichtig" (Wände und hohe Möbel vorne). Bis 2.29.x ein Wert: "front" = hoch und durchsichtig, "full" = hoch,
    // "low" = niedrig, beide nicht durchsichtig; so übernommen, solange "plsee" fehlt
    Object.assign(this, PlanUi.wallPrefs(host._loadPref?.("plwalls", "front"), host._loadPref?.("plsee", null)));
    this.p3 = null;
    if (host.viewer !== true) {
      import(`./plan3d.js${V}`).then((mod) => {
        this.p3 = mod;
        host._renderList?.();
      }).catch(() => {});
    }
  }

  _loadViews() {
    try {
      const raw = JSON.parse(this.host._loadPref("planview", "") || "{}");
      const out = {};
      for (const [id, v] of Object.entries(raw && typeof raw === "object" ? raw : {})) {
        if (!v || ![v.z, v.x, v.y].every(Number.isFinite)) continue;
        // 3D (2.2.0): Darstellung und Blickwinkel gehören zur gemerkten Ansicht
        const m = v.m === "2d" || v.m === "3d" ? { m: v.m } : {};
        const c = v.c && [v.c.a, v.c.t, v.c.z].every(Number.isFinite) ? { c: { a: v.c.a, t: v.c.t, z: v.c.z, ...(Number.isFinite(v.c.px) ? { px: v.c.px } : {}), ...(Number.isFinite(v.c.py) ? { py: v.c.py } : {}) } } : {};
        out[id] = { ...this._clampView(v, VIEW_SIDE_LOOSE), ...m, ...c, ...(typeof v.b === "string" && v.b ? { b: v.b } : {}) };
      }
      return out;
    } catch {
      return {};
    }
  }

  // z: 1 = ganzer Plan; x, y: linke obere Ecke der Fläche als Anteil des Rahmens. Wie im Editor (seit 1.117.0, Wunsch des Nutzers 2026-12-02:
  // "so wie es im Edit-Mode funktioniert, ist es perfekt"): frei verschieben und auch kleiner als 100 %, ein Teil des Plans bleibt immer im Rahmen.
  // side (1.182.0): so viel Fläche liegt links und rechts neben dem Rahmen (Anteil der Rahmenbreite); waagrecht darf der Plan bis dorthin
  _clampView(v, side = 0) {
    const z = Math.min(VIEW_ZOOM_MAX, Math.max(VIEW_ZOOM_MIN, v.z));
    const s = Number.isFinite(side) && side > 0 ? side : 0;
    const lim = (n, e = 0) => Math.min(1 + e - VIEW_KEEP, Math.max(VIEW_KEEP - e - z, n));
    return { z, x: lim(v.x, s), y: lim(v.y) };
  }

  // Fläche neben dem Rahmen als Anteil seiner Breite, gemessen wie das CSS sie rechnet (--pl-side: halbe Differenz von Inhalt der Karte und Rahmen);
  // ohne Container-Einheiten im Browser bleibt es beim Rahmen (0)
  _sideShare() {
    try {
      const f = this._frame();
      const card = f?.closest(".ag-pl-card");
      if (!f || !card || !globalThis.CSS?.supports?.("width", "1cqw")) return 0;
      const cs = getComputedStyle(card);
      const inner = card.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
      const fw = f.getBoundingClientRect().width;
      return fw > 0 ? Math.max(0, (inner - fw) / 2 / fw) : 0;
    } catch {
      return 0;
    }
  }

  static viewIsDefault(v) {
    return Math.abs(v.z - 1) < 0.0005 && Math.abs(v.x) < 0.0005 && Math.abs(v.y) < 0.0005;
  }

  // Ansicht für alle Geräte (seit 1.119.0, Wunsch des Nutzers 2026-12-03): "Ansicht fixieren" im Editor legt sie im Plan fest (`floor.view`,
  // Promille). Das Schloss der Ansicht merkt weiterhin nur auf diesem Gerät und gilt dort, solange der Plan seither keine neue Ansicht
  // bekommen hat (`b`: die Ansicht des Plans, auf der die gemerkte beruht): legt jemand im Editor eine neue fest, gilt wieder sie
  static viewSig(floor) {
    const v = floor?.view;
    const own = v ? `${v.z},${v.x},${v.y}` : "";
    // Seit 2.2.0 zählt auch die Standardansicht des 3D-Modells (Darstellung und Blickwinkel): ein neuer Standard aus dem Editor gilt wieder
    const m = floor?.model;
    const d3 = m?.on && (m.std || m.cam) ? `|${m.std || ""}|${m.cam ? `${m.cam.a},${m.cam.t},${m.cam.z}${m.cam.px || m.cam.py ? `,${m.cam.px || 0},${m.cam.py || 0}` : ""}` : ""}` : "";
    // Zuschnitt (2.13.0): ein neuer Rahmen macht gemerkte Ansichten ungültig (sie beziehen sich auf den Rahmen), auch auf anderen Geräten
    const crop = floor?.image && Array.isArray(floor.crop) ? `|c${floor.crop.join(",")}` : "";
    return own + d3 + crop;
  }

  baseView(floor) {
    const v = floor?.view;
    return v && [v.z, v.x, v.y].every(Number.isFinite) ? this._clampView({ z: v.z / 1000, x: v.x / 1000, y: v.y / 1000 }) : { z: 1, x: 0, y: 0 };
  }

  viewOf(floor) {
    return this._own(floor) || this.baseView(floor);
  }

  _setView(floor, v, save = false) {
    const c = this._clampView(v, this._sideShare());
    // Wie die Ansicht des Plans: nichts Eigenes merken (Darstellung und Blickwinkel des 3D-Modells bleiben, 2.2.0)
    this._putOwn(floor, c);
    const el = this.host._root.querySelector(".ag-pl-card [data-pv-view] > .ag-pl-stage");
    // Die Angaben der Ansicht einzeln setzen (viewStyle nennt immer dieselben fünf); die übrigen Angaben der Fläche bleiben
    if (el) {
      for (const part of PlanUi.viewStyle(c).split(";")) {
        const i = part.indexOf(":");
        if (i > 0) el.style.setProperty(part.slice(0, i), part.slice(i + 1));
      }
    }
    this._frame()?.classList.toggle("zoomed", !PlanUi.viewIsDefault(c));
    const label = this.host._root.querySelector(".ag-pl-card [data-pv-part=zoomlabel]");
    // Solange jemand im Feld tippt, bleibt stehen, was er tippt
    if (label && !label.matches(":focus")) label.value = String(Math.round(c.z * 100));
    if (save) this._saveViews();
    this._paintKeep();
  }

  // Schloss mit beweglichem Bügel (1.135.0, Wunsch und Entscheid des Nutzers 2026-12-04, Mockup schloss-animation-v1, Variante A): Bügel und Körper
  // sind zwei Teile, damit der Bügel aufklappen kann. Die Übersicht zeichnet laufend neu; die Animation hängt darum an der Zeit seit dem Tipp
  // (negative Verzögerung), nicht am Element: ein Neuzeichnen mittendrin setzt sie fort statt neu zu beginnen.
  _lockIcon() {
    return lockSvg(20);
  }

  // Millisekunden seit dem letzten Öffnen oder Schliessen, solange die Animation läuft; sonst null
  _lockMoving() {
    const ms = this._lockAt ? Math.round(performance.now() - this._lockAt) : -1;
    return ms >= 0 && ms < LOCK_MS ? ms : null;
  }

  _saveViews() {
    this.host._savePref("planview", JSON.stringify(this.views));
  }

  // Weicht der Ausschnitt vom gemerkten ab? (Knopf "Ansicht fixieren" ist nur dann frei)
  viewChanged() {
    return JSON.stringify(this.views) !== JSON.stringify(this._loadViews());
  }

  _paintKeep() {
    const btn = this.host._root.querySelector(".ag-pl-card [data-pv=view-keep]");
    if (btn) btn.disabled = !this.viewChanged() && this._pendingZoom() === null;
  }

  // Getippter, noch nicht übernommener Zoom (1.189.2, Meldung des Nutzers 2026-12-09): das Feld übernimmt erst beim Verlassen; solange die Tastatur offen
  // ist, war "Speichern" darum gesperrt und ein Tipp darauf blieb ohne Wirkung. Die Zahl in Prozent, wenn sie vom Stand abweicht, sonst null.
  _pendingZoom() {
    const el = this.host._root.querySelector(".ag-pl-card [data-pv=zoom-value]");
    const floor = this.current();
    if (!this.unlocked || !floor || !el?.matches?.(":focus")) return null;
    const p = Number(String(el.value).replace(/[^0-9]/g, ""));
    if (!Number.isFinite(p) || p <= 0) return null;
    if (this.shown3d(floor)) {
      const want3 = Math.min(300, Math.max(50, Math.round(p)));
      return want3 === Math.round(this.cam(floor, true).z / 10) ? null : want3;
    }
    const want = Math.round(Math.min(VIEW_ZOOM_MAX, Math.max(VIEW_ZOOM_MIN, Math.round(p) / 100)) * 100);
    return want === Math.round(this.viewOf(floor).z * 100) ? null : want;
  }

  // Grösse der Sensoren und Messwerte beim Zoomen (1.129.0, Meldung des Nutzers 2026-12-03: beim Hineinzoomen blieben sie gleich gross und
  // wirkten gegenüber dem Plan winzig): sie wachsen gedämpft mit (Wurzel-ähnlich, höchstens MARK_ZOOM_MAX), beim Herauszoomen bleiben sie, wie sie sind
  static markZoom(z) {
    return z > 1 ? Math.min(MARK_ZOOM_MAX, z ** MARK_ZOOM_POW) : 1;
  }

  static viewStyle(v) {
    return `--pl-mz:${PlanUi.markZoom(v.z).toFixed(4)};width:${(v.z * 100).toFixed(3)}%;height:${(v.z * 100).toFixed(3)}%;left:${(v.x * 100).toFixed(3)}%;top:${(v.y * 100).toFixed(3)}%;`;
  }

  // Zoom um einen Punkt des Rahmens (Anteile 0 bis 1): der Punkt unter dem Zeiger bleibt, wo er ist
  _zoomView(floor, factor, fx = 0.5, fy = 0.5, save = false) {
    const v = this.viewOf(floor);
    const z = Math.min(VIEW_ZOOM_MAX, Math.max(VIEW_ZOOM_MIN, v.z * factor));
    const k = z / v.z;
    this._setView(floor, { z, x: fx - (fx - v.x) * k, y: fy - (fy - v.y) * k }, save);
  }

  // Zoom als Zahl (1.184.0, Wunsch des Nutzers 2026-12-08, wie im Editor): das Feld nimmt ganze Prozent an, alles andere stellt den Stand von jetzt wieder her
  _zoomTo(percent) {
    const floor = this.current();
    const p = Number(percent);
    if (floor && this.unlocked && Number.isFinite(p) && p > 0 && this.shown3d(floor)) {
      this._setCam3(floor, { ...this.cam(floor, true), z: Math.round(p) * 10 });
      return;
    }
    if (floor && this.unlocked && Number.isFinite(p) && p > 0) {
      const v = this.viewOf(floor);
      this._zoomView(floor, Math.min(VIEW_ZOOM_MAX, Math.max(VIEW_ZOOM_MIN, Math.round(p) / 100)) / v.z, 0.5, 0.5);
    }
    const label = this.host._root.querySelector(".ag-pl-card [data-pv-part=zoomlabel]");
    if (label && floor) label.value = String(Math.round(this.viewOf(floor).z * 100));
  }

  // Beim Tippen nur den Knopf "Speichern" nachführen (der Zoom selbst gilt erst beim Verlassen oder mit Enter)
  onInput(el) {
    if (el?.dataset?.pv !== "zoom-value") return false;
    this._paintKeep();
    return true;
  }

  onChange(el) {
    if (el.dataset?.pv !== "zoom-value") return false;
    this._zoomTo(el.value.replace(/[^0-9]/g, ""));
    return true;
  }

  // Enter im Zahlfeld übernimmt den Wert (das Feld gibt den Fokus ab)
  onKeyDown(ev) {
    const t = ev.target;
    if (ev.key !== "Enter" || t?.dataset?.pv !== "zoom-value") return false;
    ev.preventDefault();
    t.blur();
    return true;
  }

  // Tippt jemand gerade eine Zahl, zeichnet die Ansicht nie neu (das Feld verlöre den Fokus)
  // Sicher seit 1.186.0: nur bei offenem Schloss und nur für das Feld, das gerade im Bild steht. Auf dem iPhone behält ein Feld den Fokus oft auch nach einem
  // Tipp anderswo; darum löst jeder Tipp ausserhalb des Feldes und das Schliessen des Schlosses den Fokus selbst (_releaseZoom), nie hängt das Neuzeichnen.
  typingZoom() {
    if (!this.unlocked) return false;
    const a = this.host._root.activeElement;
    return !!(a?.isConnected && a.matches?.(".ag-pl-card [data-pv=zoom-value]"));
  }

  _releaseZoom(target) {
    const a = this.host._root.activeElement;
    if (a?.matches?.(".ag-pl-card [data-pv=zoom-value]") && a !== target) a.blur();
  }

  _frame() {
    return this.host._root.querySelector(".ag-pl-card [data-pv-view]");
  }

  // ----- Zeiger in der Ansicht (nur bei offenem Schloss): Ziehen verschiebt, zwei Finger und das Mausrad zoomen -----

  onPointerDown(ev) {
    this._releaseZoom(ev.target);
    const frame = ev.target.closest?.(".ag-pl-card [data-pv-view]");
    if (!frame) return;
    if (!frame.__agWheel) {
      // Am Element selbst und nicht passiv (wie im Editor): nur bei offenem Schloss zoomt das Mausrad, sonst scrollt die Seite
      frame.__agWheel = true;
      frame.addEventListener("wheel", (e) => this.onWheel(e), { passive: false });
    }
    // 3D (2.2.0): offen dreht ein Finger, zwei zoomen; gesperrt dreht nichts, ein Finger wischt wie in 2D zum nächsten Stockwerk (seit 2.13.1, Meldung des
    // Nutzers 2026-12-12: "bei geschlossenem Schloss und aktivem 3D-Plan nicht von Stockwerk zu Stockwerk wischen"; bis 2.13.0 nur über die Leiste)
    if (this.shown3d(this.current()) && this.unlocked) {
      // Die rechte oder mittlere Maustaste verschiebt (2.10.0), die linke dreht
      if (ev.target.closest("[data-pv-zoom]") || (ev.pointerType === "mouse" && ev.button > 2)) return;
      if (ev.pointerType === "mouse" && ev.button !== 0 && !frame.__agMenu) {
        frame.__agMenu = true;
        frame.addEventListener("contextmenu", (e) => { if (this.unlocked && this.shown3d(this.current())) e.preventDefault(); });
      }
      // Drehen, Zoomen und Schwung gemeinsam in plan3d.Orbit (2.6.0)
      if (!this._orbit) {
        this._orbit = new this.p3.Orbit({
          get: () => this.cam(this.current(), true),
          set: (c) => { const f = this.current(); if (f) this._setCam3(f, c); },
          size: () => { const r = this._frame()?.getBoundingClientRect(); return [r?.width || 300, r?.height || 300]; },
          box: () => { const f = this.current(); const H = f?.h || 750; return this._box3d(f) || [-500, -H / 2, 500, H / 2]; },
        });
      }
      this._endFocus(); // eine Geste nimmt den vorübergehenden Blick auf einen Sensor weg
      this._orbit.down(ev);
      this._capture(ev);
      if (this._orbit.ptr.size >= 2) {
        this.g = null;
        return;
      }
      const mark = ev.target.closest?.('[data-pv="mark"]')?.dataset.entity || null;
      this.g = { id: ev.pointerId, sx: ev.clientX, sy: ev.clientY, moved: false, mark, d3: true };
      return;
    }
    if (!this.unlocked) {
      // Wischen nur mit dem Finger (oder Stift) und nur mit einem: ein zweiter Finger bricht ab (Zoom der Seite, nie ein Stockwerkwechsel).
      // Kein Festhalten des Zeigers: ein Tipp auf einen Sensor muss weiter als Klick auf ihm ankommen (Mini-Fenster)
      if (ev.pointerType !== "touch" && ev.pointerType !== "pen") return;
      if (this._sw && performance.now() - this._sw.t > SWIPE_STALE) this._sw = null; // ein Loslassen, das nie ankam, sperrt nichts
      if (this._sw && this._sw.id !== ev.pointerId) {
        this._sw.ok = false;
        if (this._sw.mode === "swipe") this._swSettle(0);
        return;
      }
      if (this.floors.length < 2) return;
      // Eine Feder läuft noch (schnell nacheinander gewischt): sie steht sofort am Ziel, die neue Geste beginnt dort
      if (this._swRaf) this._swStop();
      const now = performance.now();
      this._sw = { id: ev.pointerId, sx: ev.clientX, sy: ev.clientY, t: now, w: frame.getBoundingClientRect().width, ok: true, mode: null, dx: 0, dy: 0, hist: [[now, ev.clientX]] };
      this._swWatch(ev.target, ev.pointerId);
      return;
    }
    if (ev.target.closest("[data-pv-zoom]") || (ev.pointerType === "mouse" && ev.button !== 0)) return;
    const floor = this.current();
    if (!floor) return;
    if (ev.pointerType === "touch") {
      this._touch.set(ev.pointerId, [ev.clientX, ev.clientY]);
      if (this._touch.size === 2) {
        const [a, b] = [...this._touch.values()];
        this._pinch = { d: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])) };
        this.g = null;
        this._capture(ev);
        return;
      }
    }
    const v = this.viewOf(floor);
    // Ein Tipp auf einen Sensor ohne Ziehen öffnet auch bei offenem Schloss das Mini-Fenster (1.121.0, Wunsch des Nutzers 2026-12-03: wer
    // heranzoomt, will den Sensor dann auch antippen). Gemerkt wird der Sensor beim Aufsetzen: das Panel hält den Zeiger fest, der Klick
    // danach trifft den Knopf nicht mehr zuverlässig.
    const mark = ev.target.closest?.('[data-pv="mark"]')?.dataset.entity || null;
    this.g = { id: ev.pointerId, sx: ev.clientX, sy: ev.clientY, x0: v.x, y0: v.y, z: v.z, moved: false, mark };
    this._capture(ev);
  }

  // Das Panel hält den Zeiger fest (wie der Editor am Fenster): die Übersicht wird laufend neu gezeichnet, ein Finger meldet sonst an das
  // entfernte Element und die Geste reisst ab (Meldung des Nutzers 2026-12-02: "funktioniert vorne nicht so gut wie im Edit-Mode")
  _capture(ev) {
    try {
      this.host.setPointerCapture(ev.pointerId);
    } catch {
      /* ohne Festhalten läuft es über das Fenster des Browsers weiter */
    }
  }

  onPointerOver(ev) {
    const frame = ev.target.closest?.(".ag-pl-card [data-pv-view]");
    if (frame && !frame.__agWheel) {
      frame.__agWheel = true;
      frame.addEventListener("wheel", (e) => this.onWheel(e), { passive: false });
    }
  }

  onPointerMove(ev) {
    const sw = this._sw;
    if (sw && ev.pointerId === sw.id && sw.ok) {
      const dx = ev.clientX - sw.sx, dy = ev.clientY - sw.sy;
      const now = performance.now();
      sw.hist.push([now, ev.clientX]);
      while (sw.hist.length > 2 && now - sw.hist[0][0] > 100) sw.hist.shift();
      // Geht der Finger zuerst eher senkrecht, ist es Scrollen: dann wechselt diese Geste nie das Stockwerk, auch wenn sie danach waagrecht weitergeht
      if (!sw.mode && Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx) * SWIPE_SLOPE) {
        sw.ok = false;
        this._flushRender();
      } else if (!sw.mode && Math.abs(dx) > 10) {
        this._snap3d(); // das Stockwerk in 3D gleitet als Standbild mit (die Zeichenfläche gibt es nur einmal); vor dem Umschalten, danach gilt es nicht mehr als gezeigt
        sw.mode = "swipe";
        this._capture(ev); // ab jetzt ist es kein Tipp mehr: das Panel hält den Finger, auch wenn die Übersicht neu zeichnet
        this.tip = null;
        this._swPos = 0;
        this._swPill = null;
        this.host._renderList(); // zeichnet die Nachbarn dazu
      }
      if (sw.ok && sw.mode === "swipe") {
        sw.dx = dx;
        sw.dy = dy;
        const has = Boolean(this._swNeighbor(dx < 0 ? 1 : -1));
        const ad = Math.abs(dx) - SWIPE_DEAD;
        let px = ad <= 0 ? 0 : ad < SWIPE_SOFT ? (ad * ad) / (2 * SWIPE_SOFT) : ad - SWIPE_SOFT / 2;
        if (!has) px = Math.min(sw.w * SWIPE_EDGE, px * 0.25);
        this._swPos = (Math.sign(dx) * px) / sw.w;
        this._swPaint(has && Math.abs(dx) >= Math.max(SWIPE_MIN, sw.w * SWIPE_SHARE) && Math.abs(dy) <= Math.abs(dx) * SWIPE_SLOPE);
      }
    }
    if (!this.unlocked) return;
    const floor = this.current();
    const frame = this._frame();
    if (!floor || !frame) return;
    const r = frame.getBoundingClientRect();
    if (this.shown3d(floor)) {
      const orbit = this._orbit;
      if (orbit?.move(ev) && this.g?.d3 && orbit.moved) this.g.moved = true;
      return;
    }
    if (this._touch.has(ev.pointerId)) {
      this._touch.set(ev.pointerId, [ev.clientX, ev.clientY]);
      if (this._pinch && this._touch.size === 2) {
        const [a, b] = [...this._touch.values()];
        const d = Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1]));
        this._zoomView(floor, d / this._pinch.d, ((a[0] + b[0]) / 2 - r.left) / r.width, ((a[1] + b[1]) / 2 - r.top) / r.height);
        this._pinch.d = d;
        return;
      }
    }
    const g = this.g;
    if (!g || ev.pointerId !== g.id) return;
    if (!g.moved && Math.hypot(ev.clientX - g.sx, ev.clientY - g.sy) > 6) g.moved = true;
    if (!g.moved) return;
    this._setView(floor, { z: g.z, x: g.x0 + (ev.clientX - g.sx) / r.width, y: g.y0 + (ev.clientY - g.sy) / r.height });
  }

  onPointerEnd(ev) {
    this._orbit?.up(ev);
    const sw = this._sw;
    if (sw && ev?.pointerId === sw.id) {
      this._sw = null;
      this._swUnwatch?.();
      if (sw.mode === "swipe") this._swRelease(sw, ev);
      else this._flushRender();
    }
    if (ev?.pointerId !== undefined && this._touch.delete(ev.pointerId) && this._pinch) {
      if (this._touch.size < 2) this._pinch = null;
      return;
    }
    const g = this.g;
    if (!g || (ev?.pointerId !== undefined && ev.pointerId !== g.id)) return;
    this.g = null;
    if (g.moved) {
      this._dragged = Date.now(); // der Klick nach dem Ziehen öffnet nichts
    } else if (g.mark && ev?.type !== "pointercancel") {
      this._tapped = Date.now(); // der Klick, der vielleicht noch folgt, schaltet nicht ein zweites Mal um
      this.tip = this.tip === g.mark ? null : g.mark;
      this.host._renderList();
    } else if (g.d3 && ev?.type !== "pointercancel") {
      // Doppeltipp in 3D: zurück zur gemerkten Ansicht
      const now = Date.now();
      if (now - (this._tap3 || 0) < 320) {
        this._tap3 = 0;
        const floor = this.current();
        if (floor) this._resetCam3(floor);
      } else this._tap3 = now;
    }
  }

  // ----- Wischen zwischen Stockwerken (1.161.0; Mitziehen und Federn seit 1.162.0, Variante A des Mockups plan-wischen-v1) -----

  // Liegt ein Finger auf dem Plan, ist aber noch kein Wischen erkannt (2.0.1, Meldung des Nutzers 2026-12-09: langsames Wischen "teilweise etwas
  // buggy", schnelles immer gut): bis dahin hält das Panel den Finger nicht fest (ein Tipp auf einen Sensor muss als Klick ankommen). Zeichnete die
  // Übersicht jetzt neu (ein Sensor ändert seinen Zustand), läge der Finger auf einem entfernten Element: seine Ereignisse erreichen weder Panel noch
  // Fenster, die Geste ginge verloren und sperrte jede weitere bis SWIPE_STALE. Darum wartet das Neuzeichnen der Liste bis zum Erkennen oder Loslassen.
  holdsRender() {
    const sw = this._sw;
    const hold = Boolean(sw && sw.ok && !sw.mode && performance.now() - sw.t < SWIPE_STALE);
    if (hold) this._renderLater = true;
    return hold;
  }

  // Das zurückgehaltene Neuzeichnen nachholen (Loslassen, Scrollen erkannt)
  _flushRender() {
    if (!this._renderLater) return;
    this._renderLater = false;
    this.host._renderList?.();
  }

  // Zweite Sicherung: zeichnet doch etwas anderes das Element unter dem Finger neu, kommen seine Ereignisse nur noch beim entfernten Element an.
  // Dort hört der Plan für die Dauer der Geste mit und reicht sie weiter (nur, solange das Element nicht mehr auf der Seite steht: sonst kommen sie
  // ohnehin über das Fenster an, nie doppelt). So geht kein Loslassen verloren.
  _swWatch(el, id) {
    this._swUnwatch?.();
    if (!el?.addEventListener) return;
    const types = ["pointermove", "pointerup", "pointercancel"];
    const pass = (e) => {
      if (e.pointerId !== id || el.isConnected) return;
      if (e.type === "pointermove") this.onPointerMove(e);
      else this.onPointerEnd(e);
    };
    for (const t of types) el.addEventListener(t, pass);
    this._swUnwatch = () => {
      for (const t of types) el.removeEventListener(t, pass);
      this._swUnwatch = null;
    };
  }

  // Läuft eine Geste über den Plan oder federt er noch: dann zeichnet die Ansicht die Nachbarn mit (sonst nur das Stockwerk selbst)
  _swOn() {
    return Boolean(this._sw?.mode === "swipe" || this._swRaf || this._swPos);
  }

  // Das Stockwerk neben dem gewählten in Richtung step (1 = das nächste der Leiste), null am Ende
  _swNeighbor(step) {
    const floors = this.floors;
    const at = floors.indexOf(this.current());
    return at < 0 ? null : floors[at + step] || null;
  }

  // Bis zu drei Stockwerke nebeneinander, jedes mit seiner eigenen Ansicht, jedes in einer eigenen, gerundeten und abgeschnittenen Fläche (seit 1.188.1,
  // Meldung des Nutzers 2026-12-09: ein gezoomter Plan ragte in den Platz des Nachbarn, Reste des anderen Plans schienen durch). Jede Fläche ist im Rahmen
  // eingepasst (oben bündig, waagrecht mittig), nie verzerrt; auch das gewählte Stockwerk, weil der Rahmen während der Bewegung gleitet (_swFrameH)
  _swTrack(floor, model, view) {
    const H = this._swFrameH(floor);
    return [-1, 0, 1].map((d) => {
      const f = d ? this._swNeighbor(d) : floor;
      if (!f) return "";
      const fh = this._swH(f);
      const snap = this._snapOf(f);
      // Ein Stockwerk in 3D (2.13.1): sein Standbild, sonst (noch nie in 3D gesehen) der flache Plan
      const stage = snap
        ? `<div class="ag-pl-stage3d ag-pl-snap ${this.host.list.view.plan.dark ? "dk" : ""}"><img src="${esc(snap.url)}" alt="" draggable="false"></div>`
        : this.stageHtml(f, { model, view: d ? this.viewOf(f) : view });
      return `<div class="ag-pl-swpane" data-swd="${d}" style="${this._swPaneStyle(d)}"><div class="ag-pl-swfit" data-swh="${fh}" style="${PlanUi.swFit(fh, H)}">${stage}</div></div>`;
    }).join("");
  }

  // Lage einer Fläche im Rahmen der Höhe H (Planeinheiten bei Breite 1000): oben bündig, waagrecht mittig, nie verzerrt
  static swFit(fh, H) {
    return fh <= H ? `left:0;top:0;width:100%;height:${((fh / H) * 100).toFixed(3)}%` : `left:${((100 - (H / fh) * 100) / 2).toFixed(3)}%;top:0;width:${((H / fh) * 100).toFixed(3)}%;height:100%`;
  }

  // Standbild der 3D-Ansicht eines Stockwerks, wenn es in 3D gezeigt würde (null: der flache Plan)
  _snapOf(f) {
    const s = f && this._snaps.get(f.id);
    return s && this.mode(f) === "3d" && this.can3d(f) ? s : null;
  }

  // Höhe eines Stockwerks beim Wischen: in 3D die seines Rahmens, sonst die des Plans
  _swH(f) {
    return this._snapOf(f)?.h || PlanUi.viewH(f);
  }

  // Standbild der 3D-Ansicht merken (2.13.1): gleich nach einem Bild gelesen, solange es noch im Puffer steht; ein Fehler lässt nur das Standbild weg
  _snap3d() {
    try {
      const d = this._d3;
      // Nur aus einer sichtbaren Zeichenfläche (beim Wischen ist sie schon aus dem Bild: dann bleibt das Standbild vom Beginn)
      if (!d || !this._d3live || !this.scene?.ok || !this.shown3d(d.floor) || !this.scene.canvas.isConnected || this.scene.canvas.clientWidth < 20) return;
      this._draw3d(true);
      this._snaps.set(d.floor.id, { url: this.scene.canvas.toDataURL("image/png"), h: this._frame3d(), key: this._snapKey(d.floor) });
    } catch {
      /* nur Zugabe: ohne Standbild gleitet der flache Plan mit */
    }
  }

  // Höhe des Rahmens während der Bewegung (seit 1.188.1): sie gleitet mit der Lage vom gewählten Stockwerk zum Ziel, statt beim Umschalten zu springen
  // (bis 1.188.0 sprang bei unterschiedlich hohen Plänen alles unter dem Plan um einige Pixel). Nach dem Umschalten steht das alte Stockwerk eine
  // ganze Breite entfernt: die Höhe ist dann noch die alte und gleitet mit der Feder zur neuen.
  _swFrameH(floor = this.current()) {
    const h = this._swH(floor);
    if (!this._swOn()) return h;
    const pos = this._swPos || 0;
    const other = pos < 0 ? this._swNeighbor(1) : pos > 0 ? this._swNeighbor(-1) : null;
    if (!other) return h;
    const k = Math.min(1, Math.abs(pos) / (1 + SWIPE_GAP));
    return h + (this._swH(other) - h) * k;
  }

  _swPaneStyle(d) {
    const pos = this._swPos || 0;
    const k = Math.min(1, Math.abs(pos));
    return `transform:translateX(${((d * (1 + SWIPE_GAP) + pos) * 100).toFixed(3)}%)${d ? `;opacity:${(0.55 + 0.45 * k).toFixed(3)}` : ""}`;
  }

  // Ein Bild der Bewegung, ohne neu zu zeichnen: die Flächen verschieben, die Kapsel der Leiste mitnehmen, das Ziel ab der Schwelle hervorheben
  _swPaint(armed = false) {
    const frame = this._frame();
    if (!frame) return;
    for (const p of frame.querySelectorAll(":scope > .ag-pl-swpane")) p.style.cssText = this._swPaneStyle(Number(p.dataset.swd));
    // Rahmen und Flächen folgen der gleitenden Höhe
    const H = this._swFrameH();
    frame.style.aspectRatio = `1000 / ${H.toFixed(2)}`;
    frame.parentElement?.style.setProperty("--plh", H.toFixed(2));
    for (const fit of frame.querySelectorAll(":scope > .ag-pl-swpane > .ag-pl-swfit")) fit.style.cssText = PlanUi.swFit(Number(fit.dataset.swh) || 750, H);
    const bar = this.host._root.querySelector(".ag-pl-card .ag-pl-strip");
    if (!bar) return;
    const pos = this._swPos || 0;
    const target = pos < 0 ? this._swNeighbor(1) : pos > 0 ? this._swNeighbor(-1) : null;
    this._swArmedId = armed && target ? target.id : null;
    for (const b of bar.querySelectorAll(":scope > button")) b.classList.toggle("armed", b.dataset.id === this._swArmedId);
    const on = bar.querySelector(":scope > button.on");
    if (!on || !bar.hasAttribute("data-seg-hold")) return;
    let pill = bar.querySelector(":scope > .ag-pill");
    if (!pill) {
      // Gleich nach dem Neuzeichnen hat das Panel die Kapsel noch nicht gesetzt (das geschieht kurz danach): dann setzt sie der Plan selbst
      pill = bar.ownerDocument.createElement("i");
      pill.className = "ag-pill";
      pill.setAttribute("aria-hidden", "true");
      bar.appendChild(pill);
    }
    const to = target ? [...bar.querySelectorAll(":scope > button")].find((b) => b.dataset.id === target.id) : null;
    const k = to ? Math.min(1, Math.abs(pos)) : 0;
    const lerp = (a, b) => a + (b - a) * k;
    const r = { x: lerp(on.offsetLeft, to ? to.offsetLeft : on.offsetLeft), y: on.offsetTop, w: lerp(on.offsetWidth, to ? to.offsetWidth : on.offsetWidth), h: on.offsetHeight };
    this._swPill = r;
    pill.style.transition = "none";
    pill.style.width = `${r.w}px`;
    pill.style.height = `${r.h}px`;
    pill.style.transform = `translate(${r.x}px, ${r.y}px)`;
  }

  // Loslassen: weit genug (Schwelle in der Zeit) oder mit Schwung ins nächste Stockwerk, sonst zurück; die Feder nimmt die Geschwindigkeit des Fingers mit
  _swRelease(sw, ev) {
    this._dragged = Date.now(); // der Klick nach dem Wischen öffnet nichts
    const now = performance.now();
    const ad = Math.abs(sw.dx);
    const step = sw.dx < 0 ? 1 : -1;
    const next = this._swNeighbor(step);
    const [t0, x0] = sw.hist[0];
    // Die Lage am Ende: bei "pointerup" die des Ereignisses, sonst die zuletzt bekannte (iOS meldet bei "pointercancel" oft x = 0: das wäre ein
    // riesiger Schwung, und die Feder würfe den Plan aus dem Bild)
    const endX = ev.type === "pointerup" && Number.isFinite(ev.clientX) ? ev.clientX : sw.hist[sw.hist.length - 1][1];
    const vel = (endX - x0) / Math.max(1, now - t0); // Pixel je Millisekunde am Ende der Geste
    const clean = Boolean(next) && sw.ok && ev.type !== "pointercancel" && Math.abs(sw.dy) <= ad * SWIPE_SLOPE && !this.unlocked;
    const far = clean && ad >= Math.max(SWIPE_MIN, sw.w * SWIPE_SHARE);
    const flick = clean && ad >= sw.w * SWIPE_FLICK_SHARE && Math.abs(vel) >= SWIPE_FLICK_V && Math.sign(vel) === Math.sign(sw.dx);
    this._swArmedId = null;
    let v0 = (vel * 1000) / Math.max(1, sw.w);
    if (far || flick) {
      // Gleich umschalten (Leiste, gemerkte Wahl); das neue Stockwerk steht dort, wo es gerade zu sehen ist, und federt in die Mitte
      this.pickFloor(next.id);
      this._swPos = (this._swPos || 0) + step * (1 + SWIPE_GAP);
      this.host._renderList();
    } else if (Math.sign(v0) === Math.sign(this._swPos || 0)) v0 = 0; // zurück an seinen Platz: Schwung nach aussen zählt nicht (Gummiband)
    this._swSettle(Math.max(-SWIPE_V_MAX, Math.min(SWIPE_V_MAX, v0)));
  }

  // Die Feder zur Mitte (kurz, mit wenig Nachschwingen); danach zeichnet die Ansicht wieder nur das Stockwerk selbst
  _swSettle(v0 = 0) {
    cancelAnimationFrame(this._swRaf);
    let x = this._swPos || 0;
    let u = v0;
    const from = x; // nie weiter hinaus als beim Loslassen, über die Mitte höchstens SWIPE_OVER
    let last = performance.now();
    const c = 2 * Math.sqrt(SWIPE_K) * SWIPE_DAMP;
    const frame = (t) => {
      const dt = Math.min(0.032, Math.max(0, (t - last) / 1000));
      last = t;
      u += (-SWIPE_K * x - c * u) * dt;
      x += u * dt;
      if (Math.abs(x) > Math.abs(from)) {
        x = from;
        u = 0;
      } else if (from && Math.sign(x) === -Math.sign(from) && Math.abs(x) > SWIPE_OVER) {
        x = -Math.sign(from) * SWIPE_OVER;
        u = 0;
      }
      if (Math.abs(x) < 0.0008 && Math.abs(u) < 0.02) return this._swStop();
      this._swPos = x;
      this._swPaint();
      this._swRaf = requestAnimationFrame(frame);
    };
    this._swRaf = requestAnimationFrame(frame);
  }

  // Ende der Bewegung: einmal mit gehaltener Kapsel zeichnen (das Panel merkt sich ihre Lage beim neuen Stockwerk), dann gewöhnlich; so springt sie nie zurück
  _swStop() {
    cancelAnimationFrame(this._swRaf);
    this._swRaf = 0;
    this._swPos = 0;
    this._swPill = null;
    this._swArmedId = null;
    this._swHold = true;
    this.host._renderList();
    this._swHold = false;
    this.host._renderList();
  }

  onWheel(ev) {
    if (!this.unlocked) return;
    const floor = this.current();
    const frame = this._frame();
    if (!floor || !frame) return;
    ev.preventDefault();
    if (this.shown3d(floor)) {
      const c = this.cam(floor);
      this._setCam3(floor, { ...c, z: c.z * Math.exp(-ev.deltaY * (ev.ctrlKey ? 0.01 : ev.deltaMode === 1 ? 0.05 : 0.0016)) });
      return;
    }
    const r = frame.getBoundingClientRect();
    this._zoomView(floor, Math.exp(-ev.deltaY * (ev.ctrlKey ? 0.01 : ev.deltaMode === 1 ? 0.05 : 0.0016)), (ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height);
  }

  // Mini-Fenster eines Sensors auf dem Plan (seit 1.116.0, Wunsch des Nutzers 2026-12-02): Name, Zustand, Batterie und Empfang (nur wo vorhanden),
  // letzte Änderung, Knopf "Öffnen" zur Sensoransicht. Nur per Klick oder Tippen, nie beim Überfahren.
  _tipHtml(floor, model) {
    const mk = floor.marks.find((m) => m.e === this.tip);
    const r = mk && model?.byId.get(mk.e);
    if (!r) return "";
    const t = (k, v) => esc(this._t(k, v));
    const h = this.host;
    // Dashboard-Karte "Plan" (1.151.0): reine Ansicht für jeden Benutzer. Ohne "Öffnen", ohne Regeln der Überwachung und ohne "Geändert" (die
    // letzte echte Änderung kennt nur der Server; `last_changed` von Home Assistant gilt dafür nie)
    const viewer = h.viewer === true;
    const H = floor.h || 750;
    const s = model.state.get(r.id) || { kind: "" };
    const cls = s.kind === "alarm" ? "missing" : s.kind === "warn" ? "open" : "";
    const icon = h.list._icon(r);
    const line = (label, value) => `<div class="ag-pl-tipline"><span class="ag-t2">${label}</span><span>${value}</span></div>`;
    // Messwert (1.128.0): aktueller Wert, eine ausgelöste Regel der Überwachung und wann der Wert zuletzt kam
    const st = h._state(r.id);
    const updated = r.measure ? st?.last_reported || st?.last_updated || st?.last_changed : null;
    const rows = r.measure
      ? [line(t("plTipValue"), `<b data-pl-tipval>${esc(r.gone ? this._t("stUnavailable") : this.valueText(r.id))}</b>`)]
      : [line(t("colState"), esc(s.glow ? this._t("plRecent") : h.list._stateLabel(r)))];
    if (r.battery !== null && r.battery !== undefined) rows.push(line(t("colBattery"), h.list._batteryHtml(r)));
    if (r.signal) rows.push(line(t("colSignal"), h.list._signalHtml(r)));
    // Zeitpunkte (1.151.0): von heute nur die Uhrzeit, sonst Datum und Uhrzeit (fmtStamp)
    const when = (iso) => esc(fmtStamp(iso, h._hass?.locale?.language || h._lang));
    if (r.measure) rows.push(line(t("plTipUpdated"), updated ? `<span data-pl-tipupd>${when(updated)}</span>` : "–"));
    else if (!viewer) rows.push(line(t("colChanged"), r.changed ? `<span data-pl-tipchg>${when(r.changed)}</span>` : "–"));
    // Lage im Rahmen (der Ausschnitt verschiebt und vergrössert die Fläche): das Fenster steht neben dem Sensor und klappt zur Mitte hin
    const v = this.viewOf(floor);
    const [sx, sy] = PlanUi.toView(floor, PlanUi.tfMap(floor.tf, H).fwd([mk.x, mk.y]));
    let fx = v.x + (sx / 1000) * v.z;
    let fy = v.y + (sy / PlanUi.viewH(floor)) * v.z;
    // In 3D (2.2.0): die projizierte Stelle des Sensors
    if (this._d3?.floor === floor && this.p3) {
      const a = this._d3.at.get(mk.e);
      const pr = a && this.p3.project(this.p3.camera(this.cam(floor), H, this._aspect3d(this._frame3d()), this._grow, this._top3d(), this._box3d(floor)).vp, H, a[0], a[1], a[2] * this._grow);
      if (pr) [fx, fy] = pr;
    }
    const flip = `${fx > 0.5 ? "flip-x" : ""} ${fy > 0.55 ? "flip-y" : ""}`;
    // Nur der Anzeigename (1.136.0, Wunsch des Nutzers 2026-12-04; bis 1.135.x stand der Name des Sensors klein darunter): wer den Namen von Home
    // Assistant sucht, findet ihn mit "Öffnen" im Kopf der Sensoransicht
    const shown = mk.name || r.name;
    return `<div class="ag-pl-tip ${flip}" data-pv="tip" role="dialog" aria-label="${esc(shown)}" style="left:${(fx * 100).toFixed(2)}%;top:${(fy * 100).toFixed(2)}%">
      <div class="ag-pl-tiphead"><span class="ag-av ${cls}">${ic(r.gone ? "offline" : icon, 18)}</span><span class="ag-pl-tipname"><b>${esc(shown)}</b></span>
      <button class="ag-iconbtn" data-pv="tip-close" title="${t("close")}" aria-label="${t("close")}">${ic("close", 18)}</button></div>
      ${rows.join("")}${viewer ? "" : `${this._tipRulesHtml(r.id)}<button class="ag-btn primary" data-act="more" data-entity="${esc(r.id)}" data-pv-tipopen>${t("plTipOpen")}</button>`}</div>`;
  }

  // Regeln der Überwachung mit diesem Sensor (1.140.0, Wunsch des Nutzers 2026-12-04): aus allen Anlagen wie die Sensoransicht, je Regel die Grenze für
  // diesen Sensor (ohne den Rest der Bedingung) und der Zustand. Ausgelöste zuerst, dann laufende, dann ausgeschaltete. Ein Fehler in einer Regel lässt
  // nur diese weg: das Mini-Fenster öffnet sich immer.
  tipRules(id) {
    const mon = this.host.actions?.mon;
    const out = [];
    for (const sys of this.host._systems()) {
      for (const raw of sys.monitors || []) {
        try {
          const m = normMonitor(raw);
          const leaves = m.tree.items.flatMap((i) => (i.items ? i.items : [i])).filter((l) => l.entity_id === id && (l.kind === "value" || l.kind === "state"));
          if (!leaves.length) continue;
          const running = sys.monitor_enabled === true && m.enabled;
          const state = running && sys.monitor_active?.[m.id] ? "out" : running ? "on" : "off";
          const limit = mon ? leaves.map((l) => mon.leafShort(l)).join(" · ") : "";
          // Farbe der Regel (1.144.0): nur ein Farbwert in der Form der Palette des Servers (MONITOR_COLORS), nie ein freier Text (er käme als CSS ins Panel)
          const color = /^#[0-9a-f]{6}$/i.test(String(m.color || "")) ? m.color : "";
          // Ausgelöst und als Vorfall festgehalten (ohne Angabe an): der Tipp führt zum Vorfall im Protokoll statt zur Regel (1.146.0)
          out.push({ entry: sys.entry_id, id: m.id, name: m.name || "", state, limit, color, incident: state === "out" && raw.incident !== false });
        } catch {
          continue;
        }
      }
    }
    return out.sort((a, b) => RULE_ORDER[a.state] - RULE_ORDER[b.state] || a.name.localeCompare(b.name));
  }

  _tipRulesHtml(id) {
    const rules = this.tipRules(id);
    if (!rules.length) return "";
    const t = (k, v) => esc(this._t(k, v));
    const TAG = { out: ["warn", "plTipRuleOut"], on: ["ok", "plTipRuleOk"], off: ["none", "plTipRuleOff"] };
    // Jede Regel in ihrer Farbe (1.144.0, Wunsch des Nutzers 2026-12-05): derselbe leichte Verlauf wie ihre Karte unter Konfiguration › Aktionen › Überwachung
    const rows = rules.slice(0, TIP_RULES_MAX).map((r) => `<button type="button" class="ag-pl-tiprule ${r.state} ${r.color ? "coloured" : ""}" ${r.color ? `style="--mc:${esc(r.color)}"` : ""} data-act="${r.incident ? "mon-incident" : "mon-rule"}" data-entry="${esc(r.entry)}" data-rule="${esc(r.id)}" title="${t(r.incident ? "plTipIncGo" : "plTipRuleGo")}">
      <span class="ag-pl-tiprtop"><b>${esc(r.name)}</b><span class="ag-tag ${TAG[r.state][0]}">${t(TAG[r.state][1])}</span></span><span class="ag-pl-tiprlim">${esc(r.limit)}</span></button>`);
    const more = rules.length > TIP_RULES_MAX
      ? `<button type="button" class="ag-pl-tipmore" data-act="more-rules" data-entity="${esc(id)}">${t("plTipRuleMore", { n: rules.length - TIP_RULES_MAX })}</button>`
      : "";
    return `<div class="ag-pl-tiprules" data-pl-tiprules><div class="ag-t2 ag-pl-tiprhd">${t(rules.length > 1 ? "plTipLimits" : "plTipLimit")}</div>${rows.join("")}${more}</div>`;
  }

  _t(key, vars) {
    return this.host._t(key, vars);
  }

  // Der Plan einer Anlage (seit 1.137.0 einer je Anlage, Wunsch des Nutzers 2026-12-04): Bilder, Bereiche und Grenzen sind gemeinsam. Dasselbe Objekt,
  // solange sich Daten und Anlage nicht ändern: Vergleiche nach Identität bleiben gültig
  dataOf(entry) {
    const all = this.host._data?.plans;
    if (!all) return EMPTY;
    const sys = all.systems?.[entry] || NO_PLAN;
    const c = this._dataCache;
    if (c && c.all === all && c.sys === sys) return c.data;
    const data = { ...all, rev: sys.rev, floors: sys.floors };
    this._dataCache = { all, sys, data };
    return data;
  }

  // Der Plan der gewählten Anlage
  get data() {
    return this.dataOf(this.host._sel);
  }

  get floors() {
    return this.data.floors;
  }

  // Das gewählte Stockwerk; ohne gültige Wahl das erste mit Sensoren, sonst das erste
  current() {
    const floors = this.floors;
    const found = floors.find((f) => f.id === this.floorId);
    if (found) return found;
    return floors.find((f) => f.marks.length) || floors[0] || null;
  }

  pickFloor(id) {
    if (id !== this.floorId) this._snap3d(); // das bisherige Stockwerk in 3D: Standbild fürs spätere Wischen (2.13.1)
    this._endFocus();
    this.floorId = id;
    this.roomId = null;
    this.host._savePref("planfloor", id);
  }

  // ----- Bilder -----

  // blob-Adresse des Bildes, "loading" oder "error"; holt das Bild beim ersten Mal (mit der Anmeldung, nie über eine offene Adresse)
  img(id, info = null) {
    const cached = this.blobs.get(id);
    if (typeof cached === "string") return cached === "loading" ? "loading" : cached;
    if (cached && Date.now() - cached.at < RETRY_MS) return "error";
    const known = info || this.data.images?.[id] || this.host.planEdit?.imgs?.[id];
    if (!known?.url) return "error";
    this.blobs.set(id, "loading");
    this._load(id, known.url);
    return "loading";
  }

  async _load(id, url) {
    try {
      const res = await this.host._hass.fetchWithAuth(url);
      if (!res.ok) throw new Error(String(res.status));
      const blob = URL.createObjectURL(await res.blob());
      // Erst fertig dekodiert zeigen (seit 1.188.2): das erste Erscheinen ist dann schon ein ganzes Bild, nie eine leere Fläche
      try {
        const im = new Image();
        im.src = blob;
        await im.decode();
      } catch {}
      this.blobs.set(id, blob);
    } catch {
      this.blobs.set(id, { error: true, at: Date.now() });
    }
    this.host._renderList?.();
    this.host.planEdit?.render?.(true);
    this.host.replay?.onImage?.();
  }

  // Neu zeichnen, ohne die Planbilder neu zu laden (seit 1.188.2, Meldung des Nutzers 2026-12-09: das Wischen war nicht sauber). Die Übersicht
  // ersetzt beim Neuzeichnen das ganze HTML; jedes <img> wäre neu und müsste das Bild neu dekodieren, iOS zeigt dazwischen eine leere Fläche
  // (beim Beginn der Geste, beim Loslassen, am Ende der Feder, bei jeder Zustandsänderung). Darum kommt jedes bisherige Bild mit derselben Adresse
  // an die Stelle des neuen; es behält sein dekodiertes Bild. Nur ein Zusatz: ein Fehler darin lässt das neue HTML einfach stehen.
  keepImages(root, apply) {
    const old = new Map();
    for (const im of root?.querySelectorAll?.("img.ag-pl-img") || []) {
      const src = im.getAttribute("src");
      if (src) old.set(src, [...(old.get(src) || []), im]);
    }
    const result = apply();
    try {
      if (old.size) for (const im of root.querySelectorAll("img.ag-pl-img")) {
        const list = old.get(im.getAttribute("src"));
        const prev = list?.find((o) => o !== im && !o.isConnected);
        if (!prev) continue;
        list.splice(list.indexOf(prev), 1);
        prev.className = im.className;
        im.replaceWith(prev);
      }
    } catch {}
    return result;
  }

  // Ein Bild, das auf dem Server (und im Entwurf) nirgends mehr vorkommt, gibt seinen Speicher frei
  gc() {
    const used = new Set(this.floors.map((f) => f.image).filter(Boolean));
    for (const f of this.host.planEdit?.draft?.floors || []) if (f.image) used.add(f.image);
    // Ein eben hochgeladenes Bild steht erst nach "Übernehmen" im Entwurf: bis dahin hält es das offene Fenster des Stockwerks (Review 2026-12-14,
    // PPLAN-5; sonst verschwand die Vorschau bei der nächsten Änderung im Haus, und das Bild wurde ein zweites Mal geholt)
    const pe = this.host.planEdit;
    if (pe?.active) for (const id of [pe.form?.image, ...Object.keys(pe.imgs || {})]) if (id) used.add(id);
    for (const f of this.host.replay?.s?.floors || []) if (f.image) used.add(f.image);
    for (const [id, value] of this.blobs) {
      if (used.has(id)) continue;
      if (typeof value === "string" && value !== "loading") {
        URL.revokeObjectURL(value);
        this._imgEls.delete(value); // das dekodierte Bild einer freigegebenen Adresse braucht niemand mehr
      }
      this.blobs.delete(id);
    }
    // Standbilder fürs Wischen nur für Stockwerke, die es noch gibt
    const floors = new Set([...this.floors, ...(this.host.planEdit?.draft?.floors || [])].map((f) => f.id));
    for (const id of this._snaps.keys()) if (!floors.has(id)) this._snaps.delete(id);
  }

  // Das Bild kommt direkt aus der Datei, die hochgeladen wurde (kein zweiter Abruf)
  setBlob(id, blob) {
    const old = this.blobs.get(id);
    if (typeof old === "string" && old !== "loading") {
      URL.revokeObjectURL(old);
      this._imgEls.delete(old);
    }
    this.blobs.set(id, URL.createObjectURL(blob));
  }

  // ----- Zustände -----

  // Zeitpunkt, an dem eine ruhige Bewegung zuletzt aufhörte (für das Nachleuchten): das Panel sah "an -> aus", oder Server und Home Assistant nennen
  // dieselbe echte Änderung. Nie allein `last_changed`: es springt bei jedem Neustart von Home Assistant (docs/rules/sensoren.md, "Seit" der Kachel "Verlauf").
  _offAt(r, st) {
    if (!st || st.state !== "off" || !MOTION.has(r.info.device_class)) return 0;
    const live = Date.parse(st.last_changed);
    const real = Date.parse(this.host._data?.last_changes?.[r.id] || "");
    const same = Number.isFinite(live) && Number.isFinite(real) && Math.abs(live - real) < 10000 ? live : 0;
    return Math.max(this._offSeen.get(r.id) || 0, same);
  }

  _track(rows) {
    for (const r of rows) {
      const cur = this.host._state(r.id)?.state;
      if (this._prev.get(r.id) === "on" && cur === "off") this._offSeen.set(r.id, Date.now());
      if (cur === "on") this._offSeen.delete(r.id);
      this._prev.set(r.id, cur);
      // Schloss (1.149.0): Zeitpunkt des letzten echten Wechsels verriegelt <-> entriegelt, für die Bewegung des Bügels. Beim ersten Sehen und bei
      // der Rückkehr aus "nicht erreichbar" gibt es keinen Zeitpunkt (nie eine Bewegung beim Laden oder nach einem Funkabriss)
      if (r.lock) {
        if (r.gone || r.lock.gone) this._lockSeen.delete(r.id);
        else {
          const seen = this._lockSeen.get(r.id);
          const open = r.lock.open;
          if (!seen) this._lockSeen.set(r.id, { open, at: 0 });
          else if (seen.open !== open) this._lockSeen.set(r.id, { open, at: performance.now() });
        }
      }
    }
  }

  // Symbol eines Schlosses auf dem Plan: das gezeichnete Schloss, der Bügel bewegt sich nur kurz nach einem echten Wechsel. Wie beim Schloss der
  // Ansicht hängt die Bewegung an der Zeit seit dem Wechsel (negative Verzögerung), weil die Übersicht laufend neu zeichnet
  _lockMark(id) {
    const lv = lockView(this.host._state(id)?.state);
    const at = this._lockSeen.get(id)?.at || 0;
    const ms = at ? Math.round(performance.now() - at) : -1;
    const go = ms >= 0 && ms < LOCK_MS;
    return lockSvg(18, `ag-lkg ${lv.open ? "open" : ""} ${go ? "go" : ""}`.trim().replace(/\s+/g, " "), go ? `--lk-d:-${ms}ms` : "");
  }

  // Alles, was die Ansicht braucht: Zustand je Sensor ("alarm", "warn", "gone", ""), je Raum und je Stockwerk
  model(rows) {
    const h = this.host;
    const opts = h.list.view.plan;
    const byId = new Map(rows.map((r) => [r.id, r]));
    const trig = { alarm: new Set(), warn: new Set() };
    for (const s of h._systems()) {
      const st = h._state(s.entity_id);
      const by = st?.attributes?.triggered_by;
      if (!by) continue;
      if (st.state === "triggered") trig.alarm.add(by);
      else if (st.state === "pending") trig.warn.add(by);
    }
    this._track(rows);
    const glowMs = (opts.glow || 0) * 1000;
    const now = Date.now();
    let nextEnd = 0;
    const state = new Map();
    for (const r of rows) {
      const st = h._state(r.id);
      let kind = "";
      let glow = false;
      // Ein klemmendes Schloss (1.149.0) ist eine Störung wie "nicht erreichbar": gestrichelt mit rotem "!", nie die Farbe eines offenen Sensors
      if (r.gone || r.jammed) kind = "gone";
      else if (st?.state === "on" && DANGER.has(r.info.device_class)) kind = "alarm";
      else if (trig.alarm.has(r.id)) kind = "alarm";
      else if (r.open || r.occupied || trig.warn.has(r.id)) kind = "warn";
      // Ausgelöste Regel der Überwachung (Messwert seit 1.128.0): orange wie die Überwachung, nie rot und seit 1.135.0 nie die Farbe der Bewegung;
      // sie färbt auch keinen Bereich ein
      else if (r.alarm) kind = "rule";
      else if (glowMs) {
        const off = this._offAt(r, st);
        const end = off + glowMs;
        if (off && end > now) {
          kind = "warn";
          glow = true;
          nextEnd = nextEnd ? Math.min(nextEnd, end) : end;
        }
      }
      state.set(r.id, { kind, glow });
    }
    this._scheduleGlow(nextEnd);
    // Ein Sensor kann zu mehreren Formen gehören (eine Zone im Bereich, seit 1.119.0, Entscheid des Nutzers 2026-12-03): die kleinste davon
    // leuchtet voll, jede grössere nur schwach ("soft"), damit man sieht, wo im Bereich etwas los ist. `inner`: Sensor -> kleinste Fläche
    // unter den Formen seines Stockwerks, die ihn nennen
    const inner = new Map();
    const sizes = new Map();
    for (const f of this.floors) {
      for (const room of f.rooms) {
        const size = polyArea(room.pts);
        sizes.set(room.id, size);
        for (const e of room.sensors) if (!inner.has(e) || size < inner.get(e)) inner.set(e, size);
      }
    }
    const roomKind = (room) => {
      const size = sizes.get(room.id) ?? polyArea(room.pts);
      let any = false;
      let allGone = true;
      const own = { warn: false, alarm: false }; // von einem Sensor, der in keiner kleineren Form liegt
      const far = { warn: false, alarm: false }; // nur von Sensoren, die auch zu einer kleineren Form gehören
      for (const e of room.sensors) {
        const s = state.get(e);
        if (!s) continue;
        any = true;
        if (s.kind === "alarm" || s.kind === "warn") (size <= (inner.get(e) ?? size) ? own : far)[s.kind] = true;
        if (s.kind !== "gone") allGone = false;
      }
      const kind = own.alarm || far.alarm ? "alarm" : own.warn || far.warn ? "warn" : "";
      if (kind) return own[kind] ? kind : `${kind} soft`;
      return any && allGone ? "gone" : "";
    };
    const floorActive = new Map();
    const placed = new Map(); // Sensor -> { floor, room }
    for (const f of this.floors) {
      let n = 0;
      let alarm = false;
      for (const m of f.marks) {
        const k = state.get(m.e)?.kind;
        if (k === "warn" || k === "alarm") {
          n++;
          alarm ||= k === "alarm";
        }
        placed.set(m.e, { floor: f, room: f.rooms.filter((room) => room.sensors.includes(m.e)).sort((a, b) => sizes.get(a.id) - sizes.get(b.id))[0] || null });
      }
      floorActive.set(f.id, { n, alarm });
    }
    return { byId, state, roomKind, floorActive, placed, opts };
  }

  // Ein Zeitgeber löst das Neuzeichnen aus, sobald das Nachleuchten des nächsten Sensors endet (Zustände ändern sich dann nicht, es gibt kein Ereignis)
  _scheduleGlow(end) {
    if (end === this._glowAt) return;
    clearTimeout(this._glowTimer);
    this._glowAt = end;
    if (!end) return;
    this._glowTimer = setTimeout(() => {
      this._glowAt = 0;
      const h = this.host;
      if (h._tab === "overview" && h.list.view.layout === "plan" && !h.wizard?.active) h._renderList();
    }, Math.max(500, end - Date.now() + 250));
  }

  // ----- Darstellung -----

  // Messwert auf dem Plan (1.128.0, Wunsch des Nutzers 2026-12-03): kein Symbol, sondern der aktuelle Wert im Rahmen. Gelesen wird nur der Zustand
  static isMeasure(id) {
    return String(id).startsWith("sensor.");
  }

  valueText(id) {
    const h = this.host;
    const st = h._state(id);
    const num = st && !["unavailable", "unknown", ""].includes(st.state) ? Number(st.state) : NaN;
    if (!Number.isFinite(num)) return "–";
    const unit = h._sensor(id).unit || st.attributes?.unit_of_measurement || "";
    const text = num.toLocaleString(h._hass?.locale?.language || h._lang, { maximumFractionDigits: Math.abs(num) >= 100 ? 0 : 1 });
    return `${text}${unit ? ` ${unit}` : ""}`;
  }

  // Ein Schloss (1.149.0) zeigt je Zustand das geschlossene oder das offene Schloss; `neutral` (Wiedergabe eines Alarms: der Zustand von damals ist
  // nicht bekannt) immer das geschlossene
  markIcon(id, gone = false, neutral = false) {
    const info = this.host._sensor(id);
    if (info.type === "lock" || isLock(id)) {
      const lv = lockView(neutral ? "locked" : this.host._state(id)?.state);
      return gone && !lv.fault ? "offline" : lv.icon;
    }
    const [icon] = DC[info.device_class] || ["sensor"];
    return gone ? "offline" : icon;
  }

  // Lage des Bildes (seit 1.115.0): Verschiebung in Planeinheiten, Massstab in Promille, Drehung in Zehntelgrad um die Bildmitte; leer = Standard
  static tfStyle(tf, H) {
    if (!tf) return "";
    const n = (v, d) => (Number.isFinite(v) ? v : d);
    const x = n(tf.x, 0), y = n(tf.y, 0), sc = n(tf.s, 1000), r = n(tf.r, 0);
    if (!x && !y && sc === 1000 && !r) return "";
    return `transform: translate(${x / 10}%, ${((y / H) * 100).toFixed(4)}%) rotate(${r / 10}deg) scale(${sc / 1000});`;
  }

  // Lage des Inhalts (seit 1.117.0, Wunsch des Nutzers 2026-12-02): `tf` gilt für das Bild samt Räumen und Sensoren, sie gehen immer mit dem
  // Bild mit. Die Daten bleiben, wie sie sind (Koordinaten auf dem Bild); die Ebene trägt die Verschiebung, Drehung und den Massstab, Symbole
  // und Texte bekommen die Gegendrehung und den Kehrwert (CSS-Variablen), damit sie aufrecht und gleich gross bleiben.
  static layerStyle(tf, H) {
    const t = PlanUi.tfStyle(tf, H);
    if (!t) return "";
    return `${t}--pl-ir:${-(tf.r || 0) / 10}deg;--pl-is:${(1000 / (tf.s || 1000)).toFixed(5)};`;
  }

  // Punkt des Plans (Daten) -> Punkt der Fläche und zurück, in Planeinheiten: Drehung und Massstab um die Mitte, dann die Verschiebung
  static tfMap(tf, H) {
    const n = (v, d) => (Number.isFinite(v) ? v : d);
    const x = n(tf?.x, 0), y = n(tf?.y, 0), k = n(tf?.s, 1000) / 1000, a = (n(tf?.r, 0) / 10) * (Math.PI / 180);
    const cx = 500, cy = H / 2, cos = Math.cos(a), sin = Math.sin(a);
    return {
      fwd: ([px, py]) => { const dx = (px - cx) * k, dy = (py - cy) * k; return [cx + dx * cos - dy * sin + x, cy + dx * sin + dy * cos + y]; },
      inv: ([px, py]) => { const dx = px - cx - x, dy = py - cy - y; return [cx + (dx * cos + dy * sin) / k, cy + (-dx * sin + dy * cos) / k]; },
    };
  }

  // Zuschnitt des Planbilds (2.13.0, Wunsch und Entscheide des Nutzers 2026-12-12, "A"): `floor.crop` liegt auf dem Bild (wie der des 3D-Modells);
  // die Ansicht zeigt nur das Rechteck, das ihn auf der Fläche umschliesst, und dieses füllt den Rahmen. Alles in Planeinheiten der Fläche
  // (Breite 1000, Höhe H). Ohne Bild oder Zuschnitt: null (der ganze Plan). Der Editor zeigt immer den ganzen Plan.
  static cropBox(floor) {
    const c = floor?.crop;
    if (!floor?.image || !Array.isArray(c) || c.length !== 4 || !c.every(Number.isFinite)) return null;
    const H = floor.h || 750;
    const { fwd } = PlanUi.tfMap(floor.tf, H);
    const pts = [[c[0], c[1]], [c[2], c[1]], [c[2], c[3]], [c[0], c[3]]].map(fwd);
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const b = [Math.max(0, Math.min(...xs)), Math.max(0, Math.min(...ys)), Math.min(1000, Math.max(...xs)), Math.min(H, Math.max(...ys))];
    return b[2] - b[0] > 10 && b[3] - b[1] > 10 ? b : null;
  }

  // Gemerkte Wände und Durchsicht (2.30.0) aus "plwalls" und "plsee"; ohne "plsee" gilt der alte Wandmodus (bis 2.29.x): "front" hoch und durchsichtig
  static wallPrefs(walls, see) {
    return { walls3d: walls === "low" ? "low" : "full", see3d: see === "1" ? true : see === "0" ? false : walls !== "full" && walls !== "low" };
  }

  // Höhe des Rahmens der Ansicht (Breite 1000): mit Zuschnitt die des Ausschnitts
  static viewH(floor) {
    const b = PlanUi.cropBox(floor);
    return b ? (1000 * (b[3] - b[1])) / (b[2] - b[0]) : floor?.h || 750;
  }

  // Punkt der Fläche (Planeinheiten 1000 x H) -> Punkt des Rahmens der Ansicht (1000 x viewH)
  static toView(floor, [x, y]) {
    const b = PlanUi.cropBox(floor);
    if (!b) return [x, y];
    const k = 1000 / (b[2] - b[0]);
    return [(x - b[0]) * k, (y - b[1]) * k];
  }

  // Zuschnitt, den das 3D-Modell nimmt (2.13.0): der eigene des Modells (liegt immer im Zuschnitt des Planbilds), sonst der des Planbilds
  static crop3d(floor) {
    return floor?.model?.crop || (floor?.image && Array.isArray(floor.crop) ? floor.crop : null);
  }

  // Ausschnitt (z, x, y wie viewOf) zwischen dem Rahmen der Ansicht (mit Zuschnitt) und dem ganzen Plan (Editor) umrechnen: derselbe sichtbare
  // Bereich, links und oben bündig. Ohne Zuschnitt unverändert.
  static viewFromCrop(floor, v) {
    const b = PlanUi.cropBox(floor);
    if (!b || !v) return v;
    const H = floor.h || 750, bw = b[2] - b[0], bh = b[3] - b[1];
    const z = (v.z * 1000) / bw;
    return { z, x: (-z * (b[0] + (-v.x / v.z) * bw)) / 1000, y: (-z * (b[1] + (-v.y / v.z) * bh)) / H };
  }

  static viewToCrop(floor, v) {
    const b = PlanUi.cropBox(floor);
    if (!b || !v) return v;
    const H = floor.h || 750, bw = b[2] - b[0], bh = b[3] - b[1];
    const z = (v.z * bw) / 1000;
    return { z, x: -z * ((((-v.x / v.z) * 1000) - b[0]) / bw), y: -z * ((((-v.y / v.z) * H) - b[1]) / bh) };
  }

  // Liegt ein Punkt des Bildes im Zuschnitt? Sensoren ausserhalb zeigt die Ansicht nicht (sie bleiben gespeichert)
  static inCrop(floor, x, y) {
    const c = floor?.image ? floor.crop : null;
    return !Array.isArray(c) || (x >= c[0] && x <= c[2] && y >= c[1] && y <= c[3]);
  }

  // Fläche mit Bild (oder Raster), Räumen, Beschriftungen und Sensoren. o:
  //   edit: Bearbeiten (neutral, mit data-pe-*), model: Zustände (nur Ansicht), tool, drawing, grid, sel (Auswahl: { kind, e|id }),
  //   svgExtra / extra: Zeichnung der Bearbeitung (Entwurf, Griffe, Fadenkreuz), markCls(id) und roomCls(id): zusätzliche Klassen
  stageHtml(floor, o = {}) {
    const h = this.host;
    const H = floor.h || 750;
    const opts = h.list.view.plan;
    const img = floor.image ? this.img(floor.image) : null;
    const noImg = !floor.image || img === "error";
    const url = img && img !== "loading" && img !== "error" ? img : "";
    const pct = (x, y) => `left:${x / 10}%;top:${(y / H) * 100}%`;
    const m = o.model;
    const rp = o.replay; // Wiedergabe eines Alarms (replay.js): Zustände von damals, nichts ist anklickbar
    const uid = o.edit ? "e" : rp ? "r" : "v";
    const grid = noImg || o.grid
      ? `<defs><pattern id="ag-plgrid-${uid}" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M50 0H0V50" fill="none" stroke="color-mix(in srgb, var(--ag-text2) ${noImg ? 18 : 30}%, transparent)" stroke-width="1" vector-effect="non-scaling-stroke"/></pattern></defs><rect width="1000" height="${H}" fill="url(#ag-plgrid-${uid})"/>`
      : "";
    const showRooms = o.edit || rp || opts.rooms;
    const rooms = showRooms
      ? [...floor.rooms].sort((a, b) => polyArea(b.pts) - polyArea(a.pts)).map((room) => {
        const kind = o.edit ? "" : rp ? rp.room(room) : m?.roomKind(room) || "";
        const cls = `ag-pl-room ${kind} ${room.area ? "area" : "zone"} ${o.roomCls?.(room.id) || ""} ${!o.edit && this.roomId === room.id ? "pick" : ""}`;
        const attr = o.edit ? `data-pe-room="${esc(room.id)}"` : rp ? "" : `data-pv="room" data-id="${esc(room.id)}"`;
        return `<polygon class="${cls}" ${attr} points="${room.pts.map((p) => p.join(",")).join(" ")}"><title>${esc(room.name)}</title></polygon>`;
      }).join("")
      : "";
    // Der Name steht genau dort, wo die Lage des Raums es sagt (seit 1.116.0, Wunsch des Nutzers 2026-12-02: nie mehr selbsttätig vor Sensoren ausweichen)
    const labels = showRooms
      ? floor.rooms.map((room) => {
        if (room.label === "off") return "";
        const [x, y, anchor] = labelSpot(room.pts, room.label, room);
        // Im Editor lässt sich ein manueller Name ziehen wie ein Sensor (data-pe-label; o.labelCls: Klassen der Bearbeitung)
        const drag = o.edit && room.label === "manual" ? `data-pe-label="${esc(room.id)}"` : "";
        return `<span class="ag-pl-rlab ${anchor === "mid" ? "" : `a-${anchor}`} ${["s", "l", "xl"].includes(room.size || floor.size) ? `z-${room.size || floor.size}` : ""} ${drag ? "mv" : ""} ${o.labelCls?.(room) || ""}" ${drag} style="${pct(x, y)}">${esc(room.name)}</span>`;
      }).join("")
      : "";
    // Zuschnitt (2.13.0): nur in der Ansicht (Übersicht und Karte fürs Dashboard), nie im Editor und nie in der Wiedergabe eines Alarms (dort darf
    // kein Sensor des Alarms verschwinden); die Ebene wird so gross, dass der Ausschnitt den Rahmen füllt
    const box = o.edit || rp ? null : PlanUi.cropBox(floor);
    const VH = box ? (1000 * (box[3] - box[1])) / (box[2] - box[0]) : H;
    const kk = box ? 1000 / (box[2] - box[0]) : 1;
    const cropCss = box ? `inset:auto;left:${(-box[0] * kk / 10).toFixed(4)}%;top:${((-box[1] * kk / VH) * 100).toFixed(4)}%;width:${(kk * 100).toFixed(4)}%;height:${(((H * kk) / VH) * 100).toFixed(4)}%;` : "";
    const marks = this._marksHtml(floor, o, (mk) => (box && !PlanUi.inCrop(floor, mk.x, mk.y) ? null : pct(mk.x, mk.y)));
    const load = floor.image && img === "loading" ? `<span class="ag-pl-load" aria-hidden="true">${ic("refresh", 22)}</span>` : "";
    const hasTip = !o.edit && !o.replay && this.tip && floor.marks.some((mk) => mk.e === this.tip) ? "has-tip" : "";
    const stageCls = `ag-pl-stage ${opts.dark ? "dk" : ""} ${noImg ? "noimg" : ""} ${hasTip} ${o.edit ? `edit t-${o.tool || "select"} ${o.drawing ? "drawing" : ""}` : ""}`;
    return `<div class="${stageCls}" style="aspect-ratio: 1000 / ${VH.toFixed(2)}; --plh: ${VH.toFixed(2)};${o.view ? `/*v*/${PlanUi.viewStyle(o.view)}` : ""}" ${o.edit ? "data-pe-stage" : ""} ${box ? "data-pl-crop" : ""} role="group" aria-label="${esc(this._t("plStageLabel", { floor: floor.name }))}">
      ${load}<div class="ag-pl-layer ${PlanUi.tfStyle(floor.tf, H) ? "tf" : ""}" data-pl-layer style="${cropCss}${PlanUi.layerStyle(floor.tf, H)}">${url ? `<img class="ag-pl-img" src="${esc(url)}" alt="" draggable="false">` : ""}
      <svg viewBox="0 0 1000 ${H}" preserveAspectRatio="none" aria-hidden="true">${grid}${rooms}${o.svgExtra || ""}</svg>${labels}${marks}${o.extra || ""}</div></div>`;
  }

  // Sensoren der Fläche (2D und 3D, 2.2.0): pos(mk) liefert den Stil der Lage oder null (nicht zu sehen)
  _marksHtml(floor, o, pos) {
    const h = this.host;
    const opts = h.list.view.plan;
    const m = o.model;
    const rp = o.replay;
    // Ausnahmen der Wartungsmeldungen (1.158.0, Wunsch des Nutzers 2026-12-06): ein Sensor, für den "Sensor nicht erreichbar" oder "Batterie
    // schwach" nicht gemeldet wird, zeigt die Marke gedämpft (Klasse quiet); Farbe und Form bleiben, nur das Gewicht sinkt. Ohne Daten (Karte
    // fürs Dashboard) nie gedämpft.
    const ex = h._data?.notify?.exclude || {};
    const noOffline = new Set(Array.isArray(ex.sensor_unavailable) ? ex.sensor_unavailable : []);
    const noBattery = new Set(Array.isArray(ex.battery_low) ? ex.battery_low : []);
    return floor.marks.map((mk) => {
      const at = pos(mk);
      if (at === null) return "";
      const name = h._name(mk.e);
      if (rp) {
        const kind = rp.mark(mk.e);
        const showName = mk.label === "on" || (mk.label !== "off" && opts.names);
        const labelHtml = showName ? `<span class="ag-pl-mlab" data-pl-for="${esc(mk.e)}" style="${at}">${esc(mk.name || name)}</span>` : "";
        const text = [mk.name || name, rp.label(mk.e)].filter(Boolean).join(", ");
        return `<span class="ag-pl-mk ${kind}" style="${at}" data-rp-mark="${esc(mk.e)}" role="img" aria-label="${esc(text)}" title="${esc(text)}">${ic(this.markIcon(mk.e, kind === "gone", true), 18)}${rp.badge(mk.e)}</span>${labelHtml}`;
      }
      const r = m?.byId.get(mk.e);
      const kind = o.edit ? "" : r ? m.state.get(mk.e)?.kind || "" : "orphan";
      const dim = !o.edit && r && !h.list._matches(r) ? "dim" : "";
      // Störung (rotes "!") geht vor Wartung (oranger Batterie-Punkt): an einem Sensor steht nur eines
      const bat = o.edit ? "" : kind === "gone" ? `<span class="ag-pl-flt" aria-hidden="true">!</span>` : r?.low ? `<span class="ag-pl-bat" aria-hidden="true">${BAT_LOW}</span>` : "";
      const measure = PlanUi.isMeasure(mk.e) && kind !== "orphan";
      // Ein Schloss (1.149.0), das erreichbar ist (auch klemmend): das gezeichnete Schloss mit beweglichem Bügel; im Editor ohne Bewegung
      const lockMark = !o.edit && r?.lock && !r.gone && !r.lock.gone;
      const icon = measure ? `<span class="ag-pl-val" data-pl-val>${esc(this.valueText(mk.e))}</span>` : lockMark ? this._lockMark(mk.e) : ic(this.markIcon(mk.e, kind === "gone" || kind === "orphan"), 18);
      const label = !o.edit && kind === "orphan" ? this._t("plMarkGone") : "";
      const state = !o.edit && r ? h.list._stateLabel(r) : "";
      const text = [name, state, label].filter(Boolean).join(", ");
      // Der Sensor, dessen Mini-Fenster offen ist (1.144.0, Wunsch des Nutzers 2026-12-05): er bleibt vergrössert und umrandet, die übrigen treten
      // zurück (.has-tip an der Fläche), damit bei nahe beieinander liegenden Sensoren klar ist, welchen man getroffen hat
      const picked = !o.edit && this.tip === mk.e ? "picked" : "";
      const quiet = !o.edit && ((kind === "gone" && noOffline.has(mk.e)) || (kind !== "gone" && r?.low && noBattery.has(mk.e))) ? "quiet" : "";
      const cls = `ag-pl-mk ${measure ? "val" : ""} ${kind} ${dim} ${picked} ${quiet} ${o.markCls?.(mk.e) || ""}`;
      const attr = o.edit ? `data-pe-mark="${esc(mk.e)}"` : r ? `data-pv="mark" data-entity="${esc(mk.e)}" aria-haspopup="dialog" aria-expanded="${this.tip === mk.e}"` : "disabled";
      // Name am Sensor (seit 1.120.0): der Anzeigename des Plans, sonst der Name des Sensors; "on"/"off" am Sensor übersteuert die Einstellung der Ansicht
      const showName = mk.label === "on" || (mk.label !== "off" && opts.names);
      const labelHtml = showName ? `<span class="ag-pl-mlab ${picked}" data-pl-for="${esc(mk.e)}" style="${at}">${esc(mk.name || name)}</span>` : "";
      return `<button type="button" class="${cls}" style="${at}" ${attr} aria-label="${esc(text)}" title="${esc(text)}">${icon}${bat}</button>${labelHtml}`;
    }).join("");
  }

  // Fusszeile der Karte: Legende links, "Plan bearbeiten" rechts (am Handy darunter in einer eigenen Zeile); ohne Knopf (Karte fürs Dashboard) nur die Legende
  _legend() {
    const t = (k) => esc(this._t(k));
    return `<div class="ag-pl-legend"><span><i class="l0"></i>${t("plLegendCalm")}</span><span><i class="l1"></i>${t("plLegendWarn")}</span><span><i class="l2"></i>${t("plLegendAlarm")}</span><span><i class="l4">${BAT_LOW}</i>${t("plLegendLow")}</span><span><i class="l3"></i>${t("plLegendGone")}</span></div>`;
  }

  _emptyHtml() {
    const t = (k) => esc(this._t(k));
    return `<div class="ag-card ag-pl-empty"><span class="ag-oav on" style="width:56px;height:56px;border-radius:18px" aria-hidden="true">${ic("plan", 30)}</span><h2>${t("plNoPlanTitle")}</h2>
      <p class="ag-t2">${t("plNoPlanText")}</p><button class="ag-btn primary" data-pv="edit">${ic("pencil", 18)}${t("plSetup")}</button></div>`;
  }

  // Körper der Übersicht: links das Stockwerk, rechts (auf dem Handy darunter) "Jetzt aktiv" und der angetippte Raum
  bodyHtml(rows, narrow) {
    this.gc();
    const floors = this.floors;
    // Dashboard-Karte "Plan" (1.151.0, host.viewer): dieselbe Karte mit Stockwerken, Schloss und Plan, aber ohne alles, was ins Panel führt oder
    // etwas ändert (Bearbeiten, Karten "Jetzt aktiv" und des Bereichs mit ihren Pfeilen zur Sensoransicht). Ohne Plan zeichnet die Karte selbst
    const viewer = this.host.viewer === true;
    if (!floors.length) return viewer ? "" : this._emptyHtml();
    // Bilder aller Stockwerke vorab holen (seit 1.188.2): sonst lädt das Bild eines Nachbarn erst, wenn es beim Wischen hereinkommt, erscheint
    // mitten in der Bewegung und zeichnet dabei die ganze Ansicht neu
    for (const f of floors) if (f.image) this.img(f.image);
    const t = (k, v) => esc(this._t(k, v));
    const model = this.model(rows);
    // Ohne gültige Wahl (nie gewählt oder das Stockwerk gibt es nicht mehr): das Stockwerk mit Alarm, sonst mit den meisten aktiven Sensoren, sonst das
    // erste mit Sensoren; nur für diese Sitzung gemerkt (nie gespeichert), damit die Ansicht nicht von selbst zwischen Stockwerken springt
    if (!floors.some((f) => f.id === this.floorId)) {
      const best = [...floors].sort((a, b) => Number(model.floorActive.get(b.id).alarm) - Number(model.floorActive.get(a.id).alarm) || model.floorActive.get(b.id).n - model.floorActive.get(a.id).n)[0];
      const a = model.floorActive.get(best.id);
      if (a.n || a.alarm) this.floorId = best.id;
    }
    const floor = this.current();
    if (this.roomId && !floor.rooms.some((room) => room.id === this.roomId)) this.roomId = null;
    // Beim Wischen führt der Plan die Kapsel selbst (data-seg-hold, nur im Panel mit gleitender Kapsel); die Lage steht im Neuzeichnen mit drin
    const hold = Boolean(this.host._segSync) && (this._swOn() || this._swHold);
    const pill = hold && this._swPill ? `<i class="ag-pill" aria-hidden="true" style="transition:none;width:${this._swPill.w}px;height:${this._swPill.h}px;transform:translate(${this._swPill.x}px, ${this._swPill.y}px)"></i>` : "";
    const strip = `<div class="ag-seg small ag-pl-strip" role="tablist" data-seg="planfloor"${hold ? " data-seg-hold" : ""}>${floors.map((f) => {
      const a = model.floorActive.get(f.id);
      const badge = a.n ? `<span class="ag-pl-badge ${a.alarm ? "alarm" : ""}" aria-label="${t("plFloorBadge", { count: a.n, floor: f.name })}">${a.n}</span>` : "";
      return `<button role="tab" data-pv="floor" data-id="${esc(f.id)}" class="${f.id === floor.id ? "on" : ""} ${f.id === this._swArmedId ? "armed" : ""}" aria-selected="${f.id === floor.id}" title="${esc(f.name)}">${floorIcon(f)}<span>${esc(narrow ? f.short : f.name)}</span>${badge}</button>`;
    }).join("")}${pill}</div>`;
    // Steuerung unter dem Plan (1.185.0, Mockup plan-steuerung-v1, Entscheide des Nutzers 2026-12-08): eine Zeile direkt unter dem Plan, links die Zoom-Leiste
    // (nur, wenn sie wirkt: Schloss offen), rechts die Knöpfe. Schloss zu: "Plan bearbeiten". Schloss offen: "Ansicht auf diesem Gerät speichern" und "Plan
    // bearbeiten" (am Computer beide mit Text; am Handy "Speichern" mit Text im freien Platz und der Stift allein, Variante D). Passt ein Text nicht, stehen nur
    // die Symbole da und teilen sich den Platz zu gleichen Teilen (fitCtl in common.js). Vorher: Diskette neben den Stockwerken, Zoom im Plan schwebend,
    // "Plan bearbeiten" unter der Legende (1.168.0).
    const penOnly = this.unlocked && narrow;
    const edit = viewer
      ? ""
      : `<button class="ag-btn ag-toolbtn ag-pl-ctlbtn ag-pl-editbtn${penOnly ? " icon" : ""}" data-pv="edit"${penOnly ? "" : " data-fit"} title="${t("plEditTitle")}" aria-label="${t("plEditTitle")}">${ic("pencil", 18)}${penOnly ? "" : `<span>${t("plEditTitle")}</span>`}</button>`;
    if (this.tip && !floor.marks.some((mk) => mk.e === this.tip)) this.tip = null;
    // Der vorübergehende Blick auf einen Sensor gilt nur, solange sein Mini-Fenster offen ist
    if (this._focus && this.tip !== this._focus.e) this._endFocus();
    const view = this.viewOf(floor);
    // 3D (2.2.0): gezeigt, sobald das Modell aus dem Planbild gerechnet ist; bis dahin die 2D-Fläche mit dem Zeichen "lädt"
    const d3 = this.shown3d(floor) ? this.geo(floor) : null;
    const wait3d = !d3 && !this._swOn() && this.mode(floor) === "3d" && this.geoState(floor) === "loading";
    if (!d3) this._d3 = null;
    const lock = `<button class="ag-iconbtn ag-pl-lock ${this.unlocked ? "on" : ""} ${this._lockMoving() === null ? "" : "go"}" ${this._lockMoving() === null ? "" : `style="--lk-d:-${this._lockMoving()}ms"`} data-pv="lock" aria-pressed="${this.unlocked}" title="${t(this.unlocked ? "plLockClose" : "plLockOpen")}" aria-label="${t(this.unlocked ? "plLockClose" : "plLockOpen")}">${this._lockIcon()}</button>`;
    const zoom = this.unlocked
      ? `<div class="ag-pl-zoom" data-pv-zoom role="group" aria-label="${t("plZoom")}"><button class="ag-iconbtn" data-pv="zoom-out" title="${t("plZoomOut")}" aria-label="${t("plZoomOut")}">${ic("minus", 20)}</button>
        <label class="ag-pl-zoomin" title="${t("plZoomValue")}"><input type="text" inputmode="numeric" maxlength="4" autocomplete="off" data-pv="zoom-value" data-pv-part="zoomlabel" value="${d3 ? Math.round(this.cam(floor).z / 10) : Math.round(view.z * 100)}" aria-label="${t("plZoomValue")}"><span>%</span></label><button class="ag-iconbtn" data-pv="zoom-in" title="${t("plZoomIn")}" aria-label="${t("plZoomIn")}">${ic("plus", 20)}</button>
        <button class="ag-iconbtn" data-pv="zoom-fit" title="${t("plZoomFit")}" aria-label="${t("plZoomFit")}">${ic("fit", 20)}</button></div>`
      : "";
    // Entsperrt: Ausschnitt auf diesem Gerät merken (seit 1.139.0; seit 1.185.0 in der Zeile unter dem Plan statt neben den Stockwerken), ohne Änderung gesperrt
    const keep = this.unlocked
      ? `<button class="ag-btn ag-toolbtn ag-pl-ctlbtn ag-pl-keepbtn" data-pv="view-keep" data-fit title="${t("plViewKeep")}" aria-label="${t("plViewKeep")}" ${this.viewChanged() || this._pendingZoom() !== null ? "" : "disabled"}>${ic("viewSave", 18)}<span>${t(narrow ? "plViewKeepShort" : "plViewKeep")}</span></button>`
      : "";
    // Handy, Schloss zu (1.187.1, Wunsch des Nutzers 2026-12-09: "wie eine Schablone immer gleich gross"): eine unsichtbare Zoom-Leiste hält ihren Platz frei,
    // "Plan bearbeiten" ist so breit wie die Knöpfe neben der Zoom-Leiste (Schloss offen, Editor) und springt beim Öffnen des Schlosses nie in der Breite.
    // Ohne Attribute des Panels, inert und aria-hidden: sie lässt sich weder antippen noch erreichen.
    const ghost = !zoom && edit && narrow
      ? `<div class="ag-pl-zoom ag-pl-zoomghost" aria-hidden="true" inert><span class="ag-iconbtn">${ic("minus", 20)}</span><span class="ag-pl-zoomin"><input type="text" tabindex="-1" value="100" readonly><span>%</span></span><span class="ag-iconbtn">${ic("plus", 20)}</span><span class="ag-iconbtn">${ic("fit", 20)}</span></div>`
      : "";
    const ctl = zoom || keep || edit ? `<div class="ag-pl-ctl">${zoom || ghost}<span class="ag-pl-ctlbtns">${keep}${edit}</span></div>` : "";
    // Bei offenem Schloss und mit 3D-Modell eine zweite Zeile: Reiterleiste "2D | 3D" und in 3D der Wandmodus (je Gerät gemerkt)
    let ctl3d = "";
    if (this.unlocked && this.can3d(floor)) {
      const is3d = this.mode(floor) === "3d";
      const tab = (pv, v, on, icon, label) => `<button role="tab" data-pv="${pv}" data-v="${v}" class="${on ? "on" : ""}" aria-selected="${on}">${ic(icon, 18)}<span>${t(label)}</span></button>`;
      const dim = `<div class="ag-seg small ag-pl-dim" role="tablist" data-seg="pldim" aria-label="${t("pl3dMode")}">${tab("dim", "2d", !is3d, "map2d", "pl2d")}${tab("dim", "3d", is3d, "cube", "pl3d")}</div>`;
      // Wände "Hoch | Niedrig" und daneben der Schalter "Durchsichtig" (2.30.0; eckiger Steuerknopf mit aria-pressed wie "Raster")
      const walls = is3d
        ? `<div class="ag-pl-wallsrow"><div class="ag-seg small ag-pl-walls" role="tablist" data-seg="plwalls" aria-label="${t("plWalls")}">${tab("walls", "full", this.walls3d === "full", "cube", "plWallsFull")}${tab("walls", "low", this.walls3d === "low", "wallLow", "plWallsLow")}</div><button class="ag-btn ag-toolbtn ag-pl-seebtn" data-pv="see" aria-pressed="${this.see3d}" title="${t("plSeeTip")}">${ic("cubeScan", 18)}<span>${t("plSee")}</span></button></div>`
        : "";
      ctl3d = `<div class="ag-pl-ctl3d">${dim}${walls}</div>`;
    }
    const missing = floor.image && this.img(floor.image) === "error" ? `<div class="ag-pl-note warn">${ic("alert", 18)}<span>${t("plMissingImage")}</span></div>` : "";
    const empty = !viewer && !floor.marks.length && !floor.rooms.length ? `<div class="ag-pl-note">${ic("info", 18)}<span><b>${t("plFloorEmpty")}</b> ${t("plFloorEmptyText")}</span></div>` : "";
    // _stage3dHtml setzt this._d3, und _frame3d weiter unten braucht es: darum hier vorab
    const stage3d = d3 && !this._swOn() ? this._stage3dHtml(floor, model, d3) : "";
    // Für das Vorausrechnen der Nachbarn in 3D (2.37.1): dieselben Daten wie die Ansicht
    if (stage3d) this._model3d = model;
    if (!this._swOn()) this._warm3d(floor);
    const frameH = Number((d3 && !this._swOn() ? this._frame3d() : this._swFrameH(floor)).toFixed(2));
    // data-pv="card": ein Klick auf eine leere Stelle der Karte hebt die Auswahl eines Raums auf (Wunsch des Nutzers 2026-12-01)
    // Schloss am Computer (2.38.0, Wunsch des Nutzers 2026-12-21: "beim Scrollen fest kleben und runter rutschen"): in einer Schiene ohne Höhe als erstes
    // Kind der Karte, klebrig unter dem festen Kopf wie "Jetzt aktiv"; es steht zuerst an seinem Platz oben rechts (der Kopf hält ihn frei) und gleitet
    // beim Scrollen mit, bis die Karte endet. Am Handy und in der Karte fürs Dashboard bleibt es im Kopf
    const rail = !narrow && !viewer;
    const main = `<div class="ag-card ag-pl-card" data-pv="card">${rail ? `<div class="ag-pl-lockrail"><span class="ag-wf-btns ag-pl-headbtns">${lock}</span></div>` : ""}<div class="ag-pl-head ${this.unlocked ? "unl" : ""}"><div class="ag-pl-floors"><span class="ag-oav on" aria-hidden="true">${ic("layers", 20)}</span>${strip}</div>${rail ? `<span class="ag-pl-lockspace" aria-hidden="true"></span>` : `<span class="ag-wf-btns ag-pl-headbtns">${lock}</span>`}</div>
      <div class="ag-pl-viewbox ${this.unlocked ? "free" : ""}" style="--plh: ${frameH}"><div class="ag-pl-view ${this.unlocked ? "free" : ""} ${d3 ? "d3" : PlanUi.viewIsDefault(view) ? "" : "zoomed"} ${this._swOn() ? "swiping" : ""}" data-pv-view style="aspect-ratio: 1000 / ${frameH}">${this._swOn() ? this._swTrack(floor, model, view) : d3 ? stage3d : this.stageHtml(floor, { model, view })}${wait3d ? `<span class="ag-pl-load ag-pl-3dwait" aria-hidden="true">${ic("refresh", 22)}</span>` : ""}</div>${this._tipHtml(floor, model)}</div>${ctl}${ctl3d}${missing}${empty}${viewer && this.host.planLegend === false ? "" : this._legend()}</div>`;
    if (viewer) return main;
    return `<div class="ag-pl-grid">${main}<div class="ag-pl-side">${this._roomCard(floor, model)}${this._activeCard(rows, model)}</div></div>`;
  }

  // Zeile eines Sensors in den Karten rechts: Symbol im Zustand, Name, Zustand und Ort, Pfeil zur Sensoransicht
  _row(r, model, sub = "") {
    const s = model.state.get(r.id) || { kind: "" };
    const cls = s.kind === "alarm" ? "missing" : s.kind === "warn" ? "open" : "";
    const label = s.glow ? this._t("plRecent") : this.host.list._stateLabel(r);
    const since = r.changed && !s.glow ? this._t("plSince", { time: this.host._fmtTime(r.changed) }) : "";
    const icon = this.host.list._icon(r);
    return `<div class="ag-pl-row hit" data-act="more" data-entity="${esc(r.id)}"><span class="ag-av ${cls}">${ic(r.gone ? "offline" : icon, 18)}</span>
      <span class="tx"><b title="${esc(r.name)}">${esc(r.name)}</b><small>${txt([sub, label, since].filter(Boolean).join(" · "))}</small></span>
      ${model.placed.get(r.id) ? `<button class="ag-iconbtn ag-pl-focus" data-pv="focus" data-entity="${esc(r.id)}" title="${esc(this._t("plFocus"))}" aria-label="${esc(this._t("plFocus"))}">${ic("crosshairs", 18)}</button>` : ""}
      <span class="ag-iconbtn" aria-hidden="true">${ic("chevRight", 18)}</span></div>`;
  }

  _activeCard(rows, model) {
    const t = (k, v) => esc(this._t(k, v));
    const active = rows.filter((r) => ["warn", "alarm"].includes(model.state.get(r.id)?.kind)).sort((a, b) => (model.state.get(a.id).kind === "alarm" ? 0 : 1) - (model.state.get(b.id).kind === "alarm" ? 0 : 1) || a.name.localeCompare(b.name));
    const trigger = new Set(this.host._systems().map((s) => this.host._state(s.entity_id)).filter((st) => st?.state === "triggered").map((st) => st.attributes?.triggered_by));
    const body = active.length
      ? active.map((r) => {
        const at = model.placed.get(r.id);
        const where = at ? [at.room?.name, at.floor.name].filter(Boolean).join(" · ") : this._t("plNotPlaced");
        return this._row(r, model, trigger.has(r.id) ? `${where} · ${this._t("plAlarmTrigger")}` : where);
      }).join("")
      : `<div class="ag-pl-none ag-t2">${t("plNothingActive")}</div>`;
    return `<div class="ag-card ag-pl-box"><div class="ag-pl-boxhead"><b>${t("plActiveTitle")}</b><span class="ag-t2">${esc(this._t(active.length === 1 ? "plActive1" : "plActiveN", { count: active.length }))}</span></div>${body}</div>`;
  }

  _roomCard(floor, model) {
    const room = floor.rooms.find((x) => x.id === this.roomId);
    if (!room) return "";
    const t = (k, v) => esc(this._t(k, v));
    const rows = room.sensors.map((e) => model.byId.get(e)).filter(Boolean);
    const body = rows.length ? rows.map((r) => this._row(r, model)).join("") : `<div class="ag-pl-none ag-t2">${t("plRoomNone")}</div>`;
    return `<div class="ag-card ag-pl-box"><div class="ag-pl-boxhead"><span class="ag-oav on" aria-hidden="true">${ic(room.area ? "area" : "poly", 20)}</span><b title="${esc(room.name)}">${esc(room.name)}</b><span class="ag-pl-kind">${t(room.area ? "plKindArea" : "plKindZone")}</span>
      <button class="ag-iconbtn" data-pv="room-close" title="${t("close")}" aria-label="${t("close")}">${ic("close", 18)}</button></div><div class="ag-t2 ag-small">${t("plRoomSheetText")}</div>${body}</div>`;
  }

  // ----- 3D-Ansicht (2.2.0, Wunsch und Entscheide des Nutzers 2026-12-10, Mockup plan-3d-v1) -----
  // Ein Stockwerk mit 3D-Modell startet in 3D (Standard des Stockwerks, im Editor festgelegt); bei offenem Schloss wechselt die Reiterleiste "2D | 3D".
  // Darstellung, Blickwinkel und Zoom gehören zur Ansicht wie der Ausschnitt in 2D: "Ansicht speichern" merkt sie auf diesem Gerät, das Schloss stellt
  // die gemerkte Ansicht wieder her. Nur im Panel, nie in der Karte fürs Dashboard. Das Modell zeigt nur an.

  can3d(floor) {
    // Ohne WebGL 2D, auch solange der Kontext verloren ist oder die Programme auf diesem Gerät nicht laufen (Review 2026-12-14, P3D-1, P3D-11); die
    // eigene Ansicht (m) bleibt dabei unverändert, gespeichert wird nie der Rückfall
    return Boolean(this.host.viewer !== true && this.p3 && floor?.image && floor.model?.on && this.p3.webglOk() && (!this.scene || this.scene.ok));
  }

  _std3d(floor) {
    return floor?.model?.std === "2d" ? "2d" : "3d";
  }

  _stdCam(floor) {
    return this.p3 ? this.p3.clampCam(floor?.model?.cam || this.p3.CAM_DEFAULT) : { a: -30, t: 50, z: 1000 };
  }

  // Eigene Ansicht dieses Geräts, solange sie auf der Ansicht des Plans beruht (viewSig)
  _own(floor) {
    const own = floor && this.views[floor.id];
    return own && (own.b || "") === PlanUi.viewSig(floor) ? own : null;
  }

  mode(floor) {
    if (!this.can3d(floor)) return "2d";
    const own = this._own(floor);
    return own?.m === "2d" || own?.m === "3d" ? own.m : this._std3d(floor);
  }

  // raw: der gemerkte Blickwinkel; sonst mit dem vorübergehenden Blick auf einen Sensor (focus, 2.10.0), der nie gespeichert wird
  cam(floor, raw = false) {
    const own = this._own(floor);
    const base = own?.c && this.p3 ? this.p3.clampCam(own.c) : this._stdCam(floor);
    const fo = this._focus;
    if (raw || !fo || !this.p3 || fo.id !== floor?.id) return base;
    const p = (performance.now() - fo.t0) / this.p3.FOCUS_MS;
    this._focusBusy = p < 1;
    return this.p3.focusCam(base, fo.px, fo.py, p);
  }

  // Kamera zu einem Sensor (2.10.0): sein Stockwerk, sein Mini-Fenster, in 3D gleitet der Blick zu ihm. Nur Anzeige: jede Geste, das Schloss, ein anderes
  // Stockwerk oder das Schliessen des Mini-Fensters nimmt ihn weg, gespeichert wird er nie
  focusOn(entity) {
    const floor = this.floors.find((f) => f.marks.some((mk) => mk.e === entity));
    if (!floor) return false;
    if (floor.id !== this.floorId) this.pickFloor(floor.id);
    this.tip = entity;
    this._focus = null;
    this._focusWant = entity;
    this.host._renderList();
    // Steht der Plan nicht ganz im Bild (am Handy liegt "Jetzt aktiv" darunter), rollt er dorthin
    const fr = this._frame();
    const r = fr?.getBoundingClientRect();
    if (r && (r.top < 0 || r.bottom > (globalThis.innerHeight || 0))) fr.scrollIntoView({ block: "center", behavior: "smooth" });
    return true;
  }

  // Nach dem Zeichnen: die Lage des Sensors im Bild ist bekannt (this._d3.at), der Blick beginnt zu gleiten
  _startFocus() {
    const e = this._focusWant;
    this._focusWant = null;
    const d = this._d3;
    const at = e && d?.at.get(e);
    if (!at || !this.shown3d(d.floor)) return;
    const box = this._box3d(d.floor) || [-500, -d.H / 2, 500, d.H / 2];
    this._focus = { id: d.floor.id, e, px: at[0] - 500 - (box[0] + box[2]) / 2, py: at[1] - d.H / 2 - (box[1] + box[3]) / 2, t0: performance.now() };
    this._focusBusy = true;
    this._loop3d();
  }

  _endFocus() {
    if (!this._focus && !this._focusWant) return false;
    this._focus = null;
    this._focusWant = null;
    this._focusBusy = false;
    return true;
  }

  // Eigene Ansicht ändern (Ausschnitt in 2D, Darstellung m, Blickwinkel c). Was dem Standard des Stockwerks gleicht, wird nicht gemerkt
  _putOwn(floor, patch) {
    const base = this.baseView(floor);
    const next = { ...(this._own(floor) || base), ...patch };
    delete next.b;
    if (next.m && (!this.p3 || next.m === this._std3d(floor))) delete next.m;
    if (next.c && this.p3) {
      const c = this.p3.clampCam(next.c), d = this._stdCam(floor);
      if (Math.abs(c.a - d.a) < 0.5 && Math.abs(c.t - d.t) < 0.5 && Math.abs(c.z - d.z) < 0.5 && Math.abs((c.px || 0) - (d.px || 0)) < 0.5 && Math.abs((c.py || 0) - (d.py || 0)) < 0.5) delete next.c;
      else next.c = c;
    }
    const plain = Math.abs(next.z - base.z) < 0.0005 && Math.abs(next.x - base.x) < 0.0005 && Math.abs(next.y - base.y) < 0.0005;
    const sig = PlanUi.viewSig(floor);
    if (plain && !next.m && !next.c) delete this.views[floor.id];
    else this.views[floor.id] = sig ? { ...next, b: sig } : next;
  }

  // Modell aus dem Planbild (im Browser gerechnet, je Bild und Höhe einmal); null, solange es lädt oder wenn es nicht geht
  // Je Bild, Höhe und "Auch dünne Linien" (2.3.0) ein eigenes Modell
  _geoKey(floor) {
    // ... und je Erkennung (2.36.0: `det` 2 sind die geraden Wandzüge, ohne Angabe die alte Zerlegung, bis der Nutzer umstellt)
    return `${floor.image}|${floor.h}|${floor.model?.thin ? 1 : 0}|${(PlanUi.crop3d(floor) || []).join(",")}|${floor.model?.det === 2 ? 2 : 1}`;
  }

  // Erkennung im Hintergrund (2.12.0): das Modell, null (nichts erkannt) oder undefined (kein Worker, Fehler oder keine Antwort in WORKER_MS:
  // der Aufrufer rechnet dann selbst). Ein Worker für alle Stockwerke; nach einem Ausfall wird er nicht mehr versucht
  _detectInWorker(gray, H, thin, crop, det) {
    if (this._noWorker || typeof Worker !== "function") return Promise.resolve(undefined);
    return new Promise((done) => {
      let w = this._worker;
      const fail = () => {
        this._noWorker = true;
        try { this._worker?.terminate(); } catch { /* schon weg */ }
        this._worker = null;
        for (const cb of (this._workerJobs || new Map()).values()) cb(undefined);
        this._workerJobs = new Map();
      };
      try {
        if (!w) {
          w = this._worker = new Worker(new URL(`./plan3dworker.js${V}`, import.meta.url), { type: "module" });
          this._workerJobs = new Map();
          w.onmessage = (e) => {
            const { id, model, failed } = e.data || {};
            const cb = this._workerJobs.get(id);
            if (!cb) return;
            this._workerJobs.delete(id);
            if (failed) fail();
            cb(failed ? undefined : model || null);
          };
          w.onerror = () => fail();
          w.onmessageerror = () => fail();
        }
        const id = (this._workerSeq = (this._workerSeq || 0) + 1);
        const timer = setTimeout(() => { if (this._workerJobs.has(id)) fail(); }, WORKER_MS);
        this._workerJobs.set(id, (model) => { clearTimeout(timer); done(model); });
        // Eine Kopie der Zahlen geht hinüber: das Graubild bleibt hier für den Rückfall ganz
        const data = new Uint8Array(gray.data);
        w.postMessage({ id, gray: { ...gray, data }, W: 1000, H, thin, crop, det }, [data.buffer]);
      } catch {
        fail();
        done(undefined);
      }
    });
  }

  geo(floor) {
    if (!this.p3 || !floor?.image) return null;
    const key = this._geoKey(floor);
    const thin = Boolean(floor.model?.thin);
    const crop = PlanUi.crop3d(floor);
    const det = floor.model?.det === 2 ? 2 : 1;
    const g = this._geos.get(key);
    if (g) return g.state === "ready" ? g.model : null;
    const url = this.img(floor.image);
    if (!url || url === "loading" || url === "error") return null;
    this._geos.set(key, { state: "loading" });
    (async () => {
      try {
        const { grayOf } = await import(`./planalign.js${V}`);
        // Das Graubild liest der Hauptthread (nur er hat das Planbild), gerechnet wird im Hintergrund (2.12.0); fällt der Worker aus, hier
        const gray = await grayOf(url, 1000, floor.h);
        let model = await this._detectInWorker(gray, floor.h, thin, crop, det);
        if (model === undefined) {
          const { wallGrid, ROOMS } = await import(`./planrooms.js${V}`);
          const img = this.p3.cropGray(gray, crop); // Zuschnitt (2.6.0): ausserhalb wird nichts erkannt
          model = this.p3.detectModel(wallGrid(img, 1000, floor.h, thin ? { ...ROOMS, LONG: this.p3.M3.THIN_LONG } : ROOMS), this.p3.M3, det);
          this._geoVia = "main";
        } else this._geoVia = "worker";
        this._geos.set(key, model && model.pieces.length ? { state: "ready", model } : { state: "error" });
      } catch {
        this._geos.set(key, { state: "error" });
      }
      this.host._renderList?.();
      this.host.planEdit?.on3d?.();
      this.host.plan3dEdit?.on3d?.();
    })();
    return null;
  }

  // "Neu erkennen" (2.21.0): das gerechnete Modell dieses Bildes vergessen, die Erkennung läuft beim nächsten Zeichnen neu
  forgetGeo(floor) {
    if (!floor?.image) return;
    const head = `${floor.image}|${floor.h}|`;
    for (const key of [...this._geos.keys()]) if (key.startsWith(head)) this._geos.delete(key);
  }

  geoState(floor) {
    if (!this.p3 || !floor?.image) return "none";
    this.geo(floor);
    return this._geos.get(this._geoKey(floor))?.state || "loading";
  }

  // Wird dieses Stockwerk gerade in 3D gezeigt (gewählt und das Modell ist da)?
  shown3d(floor) {
    return Boolean(floor && !this._swOn() && this.mode(floor) === "3d" && this.geo(floor));
  }

  // Art eines Sensors für seine Höhe im Modell
  _kind3d(r) {
    if (r?.lock) return "lock";
    if (PlanUi.isMeasure(r?.id || "")) return "measure";
    const dc = r?.info?.device_class;
    if (["door", "garage_door", "opening"].includes(dc)) return "door";
    if (dc === "window") return "window";
    if (MOTION.has(dc)) return "motion";
    if (["smoke", "gas", "carbon_monoxide", "heat"].includes(dc)) return "smoke";
    if (dc === "moisture") return "water";
    return "other";
  }

  // Farbe einer CSS-Variablen als rgb(...) (für die Zeichenfläche und WebGL)
  _css(name, fallback) {
    try {
      let probe = this._probe;
      if (!probe?.isConnected) {
        probe = this._probe = document.createElement("span");
        probe.style.display = "none";
        this.host._root.appendChild(probe);
      }
      probe.style.color = `var(${name}, ${fallback})`;
      const c = getComputedStyle(probe).color || fallback;
      // oklch() oder color(srgb …) eines Themes als rgb(): der Boden in 3D rechnet mit dem Text (Review 2026-12-14, P3D-13)
      return this.p3?.cssRgb ? this.p3.cssRgb(c) : c;
    } catch {
      return fallback;
    }
  }

  // Fläche der 3D-Ansicht: die Zeichenfläche hängt das Panel nach dem Zeichnen hinein (mount3d), die Sensoren stehen darüber an ihrer projizierten Stelle
  _stage3dHtml(floor, model, geo) {
    const p = this.p3;
    const H = floor.h || 750;
    const fixed = p.applyFixes(geo, floor.model);
    const wallCm = floor.model.h || p.WALL_H_DEFAULT;
    const hs = p.heights(fixed, wallCm);
    const { k, fwd } = p.tfFwd(floor.tf, H);
    const at = new Map();
    const crop = PlanUi.crop3d(floor);
    for (const mk of floor.marks) {
      if (!p.inCrop(crop, mk.x, mk.y)) continue; // ausserhalb des Zuschnitts hat ein Sensor in 3D keinen Platz
      const [vx, vy] = fwd(mk.x, mk.y);
      at.set(mk.e, [vx, vy, (p.sensorHeight(this._kind3d(model.byId.get(mk.e)), wallCm / 100) / fixed.mpu) * k]);
    }
    const rooms = (this.host.list.view.plan.rooms ? floor.rooms : floor.rooms.filter((room) => model.roomKind(room))).map((room) => ({ pts: room.pts, kind: model.roomKind(room) }));
    // Bewegte Teile (2.3.0): Tür- und Fenstersensoren an ihrer Öffnung (automatisch bis LINK_M oder von Hand), Bewegung, Rauch, Wasser an ihrem Platz.
    // Ein verknüpftes Fenster zeichnet seinen Flügel selbst (er kippt), darum ohne festes Glas
    const marks3 = floor.marks.filter((mk) => p.inCrop(crop, mk.x, mk.y)).map((mk) => ({ e: mk.e, x: mk.x, y: mk.y, kind: this._kind3d(model.byId.get(mk.e)) }));
    const links = p.linkMap(fixed, marks3, floor.model.links);
    const anim = [];
    const ops = new Map();
    for (const mk of marks3) {
      const r = model.byId.get(mk.e);
      if (!r) continue;
      const st = this.host._state(mk.e);
      const kind = model.state.get(mk.e)?.kind || "";
      const gone = kind === "gone";
      const i = links.get(mk.e);
      if (i !== undefined && ["door", "window", "lock"].includes(mk.kind)) {
        const op = fixed.openings[i];
        if (!["door", "window", "pass", "slide", "garage", "balcony", "windowfull"].includes(op.kind)) continue;
        // Bodentiefes Fenster kippt wie ein Fenster, die Balkontür dreht auf wie eine Tür, aus Glas (2.24.0)
        const type = op.kind === "windowfull" ? "window" : ["window", "slide", "garage", "balcony"].includes(op.kind) ? op.kind : "door";
        const cur = ops.get(i) || { type, op, i, on: false, gone: false };
        if (mk.kind !== "lock") { cur.on = cur.on || (!gone && st?.state === "on"); cur.gone = cur.gone || gone; }
        ops.set(i, cur);
      } else if (mk.kind === "motion") anim.push({ type: "motion", e: mk.e, x: mk.x, y: mk.y, z: at.get(mk.e)[2] / k, on: kind === "warn", glow: model.state.get(mk.e)?.glow });
      else if (mk.kind === "smoke") anim.push({ type: "smoke", e: mk.e, x: mk.x, y: mk.y, z: at.get(mk.e)[2] / k, on: kind === "alarm" });
      else if (mk.kind === "water") anim.push({ type: "water", e: mk.e, x: mk.x, y: mk.y, on: kind === "alarm" });
    }
    for (const v of ops.values()) anim.push({ ...v, e: `op${v.i}` });
    const paneless = new Set([...ops.values()].filter((v) => v.type === "window" || v.type === "balcony" || v.type === "door").map((v) => v.i));
    this._d3 = {
      floor, H, at, rooms, boxes: p.boxes(fixed, wallCm, p.M3, { paneless }), cap: hs.low * k, top: hs.wall * k, hs, mpu: fixed.mpu, anim,
      sig: JSON.stringify([floor.image, H, floor.tf || null, wallCm, floor.model.hide || [], floor.model.kinds || [], floor.model.heights || [], floor.model.walls || [], floor.model.areas || [], PlanUi.crop3d(floor), floor.model.ops || [], floor.model.flips || [], floor.model.scale || null, [...paneless], Boolean(floor.model.thin), floor.model.cuts || []]),
    };
    // Rahmen in 3D so hoch wie der Plan, auch am Handy (seit 2.29.1, Meldung des Nutzers 2026-12-17: "sehr irritierend, wenn es immer grösser und kleiner
    // wird"; _frame3d). 2.3.0 bis 2.29.0 folgte die Höhe am Handy dem Modell im Bild beim aktuellen Blickwinkel (560 bis zur Höhe des Plans) und sprang mit
    // jedem Drehen, Kippen und Zoomen. Nie wieder eine Höhe, die vom Blickwinkel abhängt
    const fh = this._frame3d();
    const camv = p.camera(this.cam(floor), H, this._aspect3d(fh), this._grow, this._top3d(), this._box3d(floor));
    const pos = (mk) => this._at3d(camv, H, at.get(mk.e));
    return `<div class="ag-pl-stage3d ${this.host.list.view.plan.dark ? "dk" : ""}" data-pl-3d style="aspect-ratio: 1000 / ${fh.toFixed(2)}" role="group" aria-label="${esc(this._t("pl3dLabel", { floor: floor.name }))}">
      <div class="ag-pl-3dmarks">${this._marksHtml(floor, { model }, pos)}</div></div>`;
  }

  // Seitenverhältnis der Fläche in 3D (2.4.0, Bildschirmfoto des Nutzers 2026-12-10: das Modell nutzte am Computer nur den Rahmen in der Form des Plans,
  // nicht die ganze gestrichelte Fläche): am Computer reicht die Fläche wie in 2D bis an den Rand der Karte (CSS --pl-side), die Kamera rechnet mit ihrer
  // wirklichen Form. In der Draufsicht passt der Plan weiter in der Höhe, also genau in den Rahmen wie in 2D. Ohne gezeichnete Fläche geschätzt
  _aspect3d(fh) {
    try {
      const r = this.host._root?.querySelector?.(".ag-pl-card [data-pl-3d]")?.getBoundingClientRect();
      if (r && r.width > 0 && r.height > 0) return r.width / r.height;
      return (1000 / fh) * (1 + 2 * (this.host.hasAttribute?.("narrow") ? 0 : this._sideShare()));
    } catch {
      return 1000 / fh;
    }
  }

  // Ausschnitt der Kamera in 3D: der Zuschnitt des Stockwerks (2.6.0), sonst der ganze Rahmen (null)
  _box3d(floor) {
    return this.p3 && PlanUi.crop3d(floor) ? this.p3.viewBox(floor.tf, floor.h || 750, PlanUi.crop3d(floor)) : null;
  }

  // Oberkante des Modells für den Ausschnitt (im Wandmodus "Niedrig" die gekappte Höhe)
  _top3d() {
    const d = this._d3;
    return d ? (this.walls3d === "low" ? Math.min(d.top, d.cap) : d.top) : 0;
  }

  // Höhe des Rahmens in 3D (Planeinheiten): seit 2.29.1 immer die Höhe des Plans, auf jedem Gerät und bei jedem Blickwinkel (2.3.0 bis 2.29.0 glitt sie am
  // Handy mit dem Übergang zur Höhe des Modells im Bild)
  _frame3d() {
    return this._d3 ? this._d3.H : 750;
  }

  _at3d(camv, H, a) {
    if (!a) return null;
    const pr = this.p3.project(camv.vp, H, a[0], a[1], a[2] * this._grow);
    return pr && pr[2] < 1 ? `left:${(pr[0] * 100).toFixed(3)}%;top:${(pr[1] * 100).toFixed(3)}%` : null;
  }

  // Nach jedem Zeichnen der Übersicht: die bleibende Zeichenfläche an ihre Stelle hängen, Boden und Modell nur bei einer Änderung neu
  mount3d(root) {
    try {
      const box = root?.querySelector?.("[data-pl-3d]");
      if (!box || !this._d3 || !this.p3) {
        this._d3live = false;
        this._focusWant = null;
        return;
      }
      if (!this.scene) {
        this.scene = new this.p3.Scene3D();
        // Kontext verloren oder wieder da: die Übersicht neu zeichnen (can3d entscheidet zwischen 2D und 3D)
        this.scene.onChange = () => {
          this._d3live = false;
          this.host._renderList?.();
        };
        // Läuft der Zeichner auf diesem Gerät gar nicht, gleich in 2D (einmal: danach gibt es keine 3D-Fläche mehr, die hierher führt)
        if (!this.scene.ok) {
          this.host._renderList?.();
          return;
        }
      }
      if (!this.scene.ok) return;
      if (this.scene.canvas.parentNode !== box) box.prepend(this.scene.canvas);
      this._d3live = true;
      this.scene.setModel(this._d3.boxes, this._d3.floor.tf, this._d3.H, this._d3.sig, this._box3d(this._d3.floor));
      this._paint3dFloor();
      if (this._focusWant) this._startFocus();
      this._draw3d(true);
      if (this._growAnim || this._busy3d) this._loop3d();
      this._queuePre3d();
    } catch {
      /* nur Anzeige: ohne Zeichner bleiben die Sensoren auf heller Fläche stehen */
    }
  }

  // Nachbarn in 3D vorausrechnen (2.37.1, Meldung des Nutzers 2026-12-20: "nach dem Neuöffnen sehe ich beim Wischen zuerst kurz den 2D-Plan, beim zweiten
  // Mal stimmt es"). Ein Stockwerk gleitet beim Wischen nur in 3D mit, wenn es ein Standbild hat (_snaps), und das gab es bisher erst, nachdem man es
  // einmal in 3D angesehen hatte; sein Modell rechnete die Erkennung erst, wenn es gewählt war. Jetzt stösst die Ansicht für die Stockwerke links und
  // rechts, die in 3D gezeigt würden, Modell und Planbild gleich an (_warm3d, auch wenn das gewählte flach steht) und zeichnet im Leerlauf ihr
  // Standbild mit derselben Zeichenfläche: in einem Schritt ohne Bild dazwischen (die Zeichenfläche in der Höhe des Nachbarn, zeichnen, lesen, alles
  // zurück). Die Zeichenfläche liegt absolut in ihrer Fläche (overflow: hidden), ihre Höhe ändert nichts am Fluss der Seite: nichts springt, auch am
  // Ende der Seite nicht. Nie während man wischt, dreht oder zieht
  _queuePre3d() {
    if (this._pre3dTimer || !this.p3) return;
    this._pre3dTimer = setTimeout(() => {
      this._pre3dTimer = null;
      this._pre3d();
    }, PRE3D_MS);
  }

  // Nachbarn in 3D anstossen: Modell (Erkennung im Hintergrund) und Planbild; ist beides fertig, zeichnet die Übersicht neu
  _warm3d(floor) {
    try {
      for (const f of [this._swNeighbor(-1), this._swNeighbor(1)]) {
        if (f && f.id !== floor?.id && this.mode(f) === "3d" && this.can3d(f)) this.geo(f);
      }
    } catch {
      /* nur Zugabe */
    }
  }

  // Planbild eines Stockwerks fertig dekodiert? Sonst laden und danach nochmals vorausrechnen
  _imgReady(f) {
    const url = this.img(f.image);
    if (!url || url === "loading" || url === "error") return false;
    let im = this._imgEls.get(url);
    if (!im) {
      im = new Image();
      im.decoding = "async";
      im.src = url;
      this._imgEls.set(url, im);
      im.decode().then(() => this._queuePre3d()).catch(() => {});
    }
    return im.complete && im.naturalWidth > 0;
  }

  // Merkmal eines Standbilds: was sein Aussehen bestimmt, auch der Zustand der Sensoren und Zonen (offene Tür, Bewegung, Alarm); ein anderes
  // Merkmal zeichnet im nächsten Leerlauf neu. Der Wert eines Messwerts zählt nicht (Review PERF-26): er steht als Text über dem Plan, nie im Bild
  _snapKey(f, model = this._model3d) {
    const dark = Boolean(this.host.list.view.plan.dark && this.host.hasAttribute?.("dark"));
    const live = model
      ? [(f.marks || []).map((mk) => [mk.e, mk.x, mk.y, PlanUi.isMeasure(mk.e) ? null : (this.host._state(mk.e)?.state ?? null), model.state?.get(mk.e)?.kind || "", model.state?.get(mk.e)?.glow || null]), (f.rooms || []).map((r) => [r.pts, model.roomKind(r) || ""])]
      : null;
    // Breite der Zeichenfläche und Farben (Review PERF-26): ein anderes Fenster oder Theme ergibt ein anderes Bild. Die Wände folgen dem Attribut dark,
    // der Boden zusätzlich der Einstellung der Ansicht
    const look = [this.scene?.canvas.clientWidth || 0, Boolean(this.host.hasAttribute?.("dark")), ...["--ag-primary", "--ag-motion", "--ag-error", "--ag-text2"].map((name) => this._css(name, "rgb(0, 0, 0)"))];
    return JSON.stringify([f.image, f.h, f.tf || null, f.crop || null, f.model, this.cam(f, true), this.walls3d, this.see3d, dark, look, this.host.list.view.plan.rooms, live]);
  }

  _pre3d() {
    try {
      const cur = this._d3, model = this._model3d;
      if (!cur || !model || !this.scene?.ok || !this._d3live || !this.scene.canvas.isConnected) return;
      // Läuft gerade eine Bewegung (Wischen, Drehen, Wachsen, Fokus), später nochmals: sonst bliebe der Nachbar bis zum nächsten Zeichnen flach
      if (this._swOn() || this._busy3d || this._growAnim || this._focusBusy || this._orbit?.ptr?.size || this.g) {
        this._queuePre3d();
        return;
      }
      const cv = this.scene.canvas;
      if (cv.clientWidth < 20) return;
      // Zuerst für beide Nachbarn anstossen, was fehlt (Modell, Planbild, Dekodieren), dann einen zeichnen
      const todo = [];
      for (const f of [this._swNeighbor(-1), this._swNeighbor(1)]) {
        if (!f || f.id === cur.floor.id || this.mode(f) !== "3d" || !this.can3d(f)) continue;
        const key = this._snapKey(f, model);
        if (this._snaps.get(f.id)?.key === key) continue;
        const geo = this.geo(f);
        // Erst mit geladenem Planbild: ein Standbild ohne Grundriss bliebe sonst stehen, bis sich etwas ändert
        if (this._imgReady(f) && geo) todo.push({ f, geo, key });
      }
      const next = todo[0];
      if (!next) return;
      const keep = [cv.style.height, cv.style.bottom];
      try {
        this._stage3dHtml(next.f, model, next.geo); // setzt this._d3 auf den Nachbarn
        cv.style.bottom = "auto";
        cv.style.height = `${((cv.clientWidth * this._frame3d()) / 1000).toFixed(2)}px`;
        this.scene.setModel(this._d3.boxes, next.f.tf, this._d3.H, this._d3.sig, this._box3d(next.f));
        this._paint3dFloor();
        this._draw3d(true);
        this._snaps.set(next.f.id, { url: cv.toDataURL("image/png"), h: this._frame3d(), key: next.key });
      } finally {
        // Alles zurück auf das gewählte Stockwerk, im selben Schritt
        this._d3 = cur;
        cv.style.height = keep[0];
        cv.style.bottom = keep[1];
        this.scene.setModel(cur.boxes, cur.floor.tf, cur.H, cur.sig, this._box3d(cur.floor));
        this._paint3dFloor();
        this._draw3d(true);
      }
      // Ein Nachbar je Schritt: das Panel bleibt flüssig, der zweite folgt im nächsten Leerlauf
      if (todo.length > 1) this._queuePre3d();
    } catch {
      /* nur Zugabe: ohne Standbild gleitet der flache Plan mit, wie bisher */
    }
  }

  _paint3dFloor() {
    const d = this._d3;
    const url = this.img(d.floor.image);
    let im = null;
    if (url && url !== "loading" && url !== "error") {
      im = this._imgEls.get(url);
      if (!im) {
        im = new Image();
        im.decoding = "async";
        im.src = url;
        this._imgEls.set(url, im);
        im.decode().then(() => this.mount3d(this.host._root)).catch(() => {});
      }
      if (!im.complete || !im.naturalWidth) im = null;
    }
    const dark = Boolean(this.host.list.view.plan.dark && this.host.hasAttribute?.("dark"));
    const motion = this._css("--ag-motion", "rgb(30, 136, 229)"), red = this._css("--ag-error", "rgb(219, 68, 55)"), line = this._css("--ag-text2", "rgb(120, 120, 120)");
    const mix = (c, a) => c.replace("rgb(", "rgba(").replace(")", `, ${a})`);
    const rooms = d.rooms.map((r) => {
      const soft = r.kind.includes("soft");
      if (r.kind.startsWith("alarm")) return { pts: r.pts, fill: mix(red, soft ? 0.15 : 0.42), stroke: red, width: soft ? 2 : 3 };
      if (r.kind.startsWith("warn")) return { pts: r.pts, fill: mix(motion, soft ? 0.12 : 0.36), stroke: motion, width: soft ? 1.5 : 2.5 };
      if (r.kind === "gone") return { pts: r.pts, fill: mix(line, 0.18), stroke: mix(line, 0.5), width: 1.5 };
      return { pts: r.pts, fill: mix(line, 0.04), stroke: mix(line, 0.35), width: 1.5 };
    });
    const sig = JSON.stringify([d.floor.image, Boolean(im), dark, d.floor.tf || null, rooms, d.sig]);
    if (sig === this.scene.texSig) return;
    this.scene.setFloor(this.p3.floorCanvas({ img: im, H: d.H, tf: d.floor.tf, dark, paper: dark ? "#1f2125" : "#fbfaf6", rooms, shade: d.boxes }), sig);
  }

  // Ein Bild zeichnen und die Sensoren an ihre Stelle rücken (ohne die Übersicht neu zu zeichnen)
  _draw3d(instant = false) {
    const d = this._d3;
    // Nie in eine abgehängte Zeichenfläche zeichnen (Review 2026-12-14): nach einem Wechsel des Reiters lief die Bildfolge bei einem Rauchalarm
    // mit jedem Bild weiter; mount3d startet sie beim Wiederanhängen selbst
    if (!this.scene?.ok || !d || !this._d3live || !this.scene.canvas.isConnected) return false;
    const floor = d.floor;
    const dark = this.host.hasAttribute?.("dark");
    const colors = {
      side: dark ? "rgb(196, 201, 210)" : "rgb(238, 241, 245)",
      top: dark ? "rgb(46, 50, 58)" : "rgb(74, 80, 89)",
      edge: dark ? "rgb(96, 104, 116)" : "rgb(143, 152, 164)",
      glass: this._css("--ag-primary", "rgb(30, 136, 229)"),
      stem: this._css("--ag-text2", "rgb(120, 120, 120)"),
    };
    const stems = [...d.at.values()].filter((a) => a[2] > 1);
    const dyn = this._dyn3d(instant);
    this._busy3d = this.scene.draw({ cam: this.cam(floor), grow: this._grow, walls: this.walls3d, see: this.see3d, cap: d.cap, top: this._top3d(), box: this._box3d(floor), colors, stems, instant, dyn: dyn.list }) || dyn.busy;
    const fh = this._frame3d();
    const camv = this.p3.camera(this.cam(floor), d.H, this._aspect3d(fh), this._grow, this._top3d(), this._box3d(floor));
    for (const el of this.host._root.querySelectorAll(".ag-pl-card [data-pl-3d] .ag-pl-3dmarks > [data-entity], .ag-pl-card [data-pl-3d] .ag-pl-3dmarks > [data-pl-for]")) {
      const style = this._at3d(camv, d.H, d.at.get(el.dataset.entity || el.dataset.plFor));
      if (style === null) el.style.display = "none";
      else {
        el.style.display = "";
        const [l, t] = style.split(";");
        el.style.left = l.slice(5);
        el.style.top = t.slice(4);
      }
    }
    return this._busy3d;
  }

  // Bewegte Teile eines Bilds (2.3.0, Mockup plan-3d-v1): Werte gleiten zu ihrem Ziel (Tür 75° in 0,6 s, Fenster 12°, Kegel, Lache); Rauch läuft, solange
  // der Melder anspricht. busy: es bewegt sich noch etwas (nur dann zeichnet die Ansicht weiter). Beim ersten Sehen steht alles sofort am Ziel
  _dyn3d(instant = false) {
    const d = this._d3;
    const list = [];
    if (!d?.anim?.length || !this.p3) return { list, busy: false };
    const p = this.p3;
    const now = performance.now();
    const dt = Math.min(0.1, Math.max(0, (now - (this._dynT || now)) / 1000));
    this._dynT = now;
    const reduce = Boolean(globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
    const anim = this._anim || (this._anim = new Map());
    let busy = false;
    const slide = (key, target, perSec) => {
      if (!anim.has(key)) {
        anim.set(key, target);
        return target;
      }
      // Beim Neuzeichnen (instant) nicht bewegen, aber melden, dass noch etwas zu tun ist: die Ansicht startet dann ihre Bildfolge
      if (instant) {
        if (anim.get(key) !== target) busy = true;
        return anim.get(key);
      }
      const cur = anim.get(key);
      const step = perSec * (reduce ? 2 : 1) * dt;
      const next = Math.abs(target - cur) <= step ? target : cur + Math.sign(target - cur) * step;
      if (next !== target) busy = true;
      anim.set(key, next);
      return next;
    };
    const u = 1 / d.mpu;
    const accent = this._css("--ag-motion", "rgb(30, 136, 229)"), red = this._css("--ag-error", "rgb(219, 68, 55)");
    const dark = this.host.hasAttribute?.("dark");
    for (const a of d.anim) {
      const key = `${d.floor.id}|${a.e}`;
      if (a.type === "door") {
        const deg = slide(key, a.on ? 75 : 0, 125);
        list.push({ tris: p.doorLeaf(a.op, deg, d.hs), color: a.gone ? "rgb(150, 156, 166)" : dark ? "rgb(150, 156, 166)" : "rgb(222, 226, 232)", alpha: 1 });
      } else if (a.type === "balcony") {
        // Balkontür (2.24.0): ein Flügel aus Glas, dreht auf wie eine Tür
        const deg = slide(key, a.on ? 75 : 0, 125);
        list.push({ tris: p.doorLeaf(a.op, deg, d.hs), color: a.gone ? "rgb(150, 156, 166)" : accent, alpha: 0.38 });
      } else if (a.type === "slide" || a.type === "garage") {
        // Schiebetür und Garagentor (2.9.0): gleiten auf, statt zu drehen
        const frac = slide(key, a.on ? 1 : 0, a.type === "garage" ? 0.5 : 1.4);
        list.push({ tris: a.type === "garage" ? p.garageLeaf(a.op, frac, d.hs) : p.slideLeaf(a.op, frac, d.hs), color: a.gone ? "rgb(150, 156, 166)" : dark ? "rgb(150, 156, 166)" : "rgb(222, 226, 232)", alpha: 1 });
      } else if (a.type === "window") {
        const deg = slide(key, a.on ? 12 : 0, 20);
        list.push({ tris: p.windowPane(a.op, deg, d.hs), color: a.gone ? "rgb(150, 156, 166)" : accent, alpha: 0.38 });
      } else if (a.type === "motion") {
        const al = slide(key, a.on ? (a.glow ? 0.12 : 0.22) : 0, 0.9);
        if (al > 0.005) list.push({ tris: p.cone(a.x, a.y, a.z, a.z * 0.55), color: accent, alpha: al });
      } else if (a.type === "water") {
        const r = slide(key, a.on ? 0.7 * u : 0, 0.25 * u);
        if (r > 0.5) list.push({ tris: p.disc(a.x, a.y, 0.6, r), color: "rgb(33, 150, 243)", alpha: 0.45 });
      } else if (a.type === "smoke" && a.on) {
        // Roter Ring pulsiert an der Decke, Rauch wabert nach unten (drei Scheiben, die sinken, wachsen und verblassen)
        const t = now / 1000;
        const pulse = reduce ? 0.6 : 0.45 + 0.3 * Math.sin(t * 4);
        list.push({ tris: p.disc(a.x, a.y, a.z, 0.32 * u, 0.22 * u), color: red, alpha: pulse });
        for (let k = 0; k < 3; k += 1) {
          const ph = reduce ? 0.3 + 0.25 * k : (t * 0.35 + k / 3) % 1;
          list.push({ tris: p.disc(a.x, a.y, a.z * (1 - 0.45 * ph), (0.25 + 0.6 * ph) * u), color: dark ? "rgb(170, 174, 182)" : "rgb(120, 124, 132)", alpha: 0.28 * (1 - ph) });
        }
        if (!reduce) busy = true;
      }
    }
    return { list, busy };
  }

  _loop3d() {
    if (this._raf3d) return;
    const step = () => {
      this._raf3d = 0;
      const a = this._growAnim;
      if (a) {
        const p = Math.min(1, (performance.now() - a.t0) / a.dur);
        this._grow = a.from + (a.to - a.from) * (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
        if (p >= 1) {
          this._growAnim = null;
          a.done?.();
        }
      }
      this._focusBusy = false;
      const busy = this._draw3d();
      if (this._growAnim || busy || this._focusBusy) this._raf3d = requestAnimationFrame(step);
    };
    this._raf3d = requestAnimationFrame(step);
  }

  // Übergang 2D <-> 3D: die Kamera kippt, die Wände wachsen aus dem Boden (zurück sinken sie)
  _growTo(to, done) {
    const dur = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ? 350 : 1000;
    this._growAnim = { from: this._grow, to, t0: performance.now(), dur, done };
    this._loop3d();
  }

  _setCam3(floor, c) {
    this._endFocus();
    this._putOwn(floor, { m: "3d", c });
    const tip = this.host._root.querySelector(".ag-pl-card .ag-pl-tip");
    if (tip) {
      this.tip = null;
      tip.remove();
      this.host._root.querySelector(".ag-pl-card .ag-pl-stage3d")?.classList.remove("has-tip");
    }
    const label = this.host._root.querySelector(".ag-pl-card [data-pv-part=zoomlabel]");
    if (label && !label.matches(":focus")) label.value = String(Math.round(this.cam(floor, true).z / 10));
    this._draw3d();
    this._paintKeep();
    this._loop3d();
  }

  // Zurück zur gemerkten Ansicht dieses Geräts (sonst zum Standard des Stockwerks): Doppeltipp, Knopf "Einpassen"
  _resetCam3(floor) {
    const stored = this._loadViews()[floor.id];
    const c = stored && (stored.b || "") === PlanUi.viewSig(floor) && stored.c ? stored.c : this._stdCam(floor);
    this._setCam3(floor, c);
  }

  // ----- Ereignisse; true = erledigt -----

  onClick(el, ev) {
    const act = el.dataset.pv;
    // Nach dem Verschieben des Ausschnitts kommt noch ein Klick: er wählt und öffnet nichts
    if (this._dragged && Date.now() - this._dragged < 350 && ["card", "mark", "room", "tip"].includes(act)) return true;
    if (this._tapped && Date.now() - this._tapped < 350 && act === "card") return true; // derselbe Tipp, der das Mini-Fenster eben geöffnet hat
    if (act === "card") {
      // Nur eine leere Stelle: Sensoren und Knöpfe behalten ihr eigenes Verhalten; sie schliesst das Mini-Fenster und hebt die Wahl des Raums auf
      if ((!this.roomId && !this.tip) || ev?.target?.closest?.("button, [data-act], a, input, select")) return false;
      this.roomId = null;
      this.tip = null;
      this.host._renderList();
    } else if (act === "mark") {
      if (this._tapped && Date.now() - this._tapped < 350) return true; // bei offenem Schloss hat das Loslassen schon umgeschaltet
      this.tip = this.tip === el.dataset.entity ? null : el.dataset.entity;
      this.host._renderList();
    } else if (act === "tip") {
      // Klick ins Mini-Fenster: bleibt offen; "Öffnen" geht an die Sensoransicht weiter (data-act) und schliesst es
      if (ev?.target?.closest?.("[data-act]")) {
        this.tip = null;
        return false;
      }
      return true;
    } else if (act === "focus") {
      this.focusOn(el.dataset.entity);
    } else if (act === "tip-close") {
      this._endFocus();
      this.tip = null;
      this.host._renderList();
    } else if (act === "lock") {
      this._releaseZoom(null);
      // Seit 1.117.0 (Wunsch des Nutzers 2026-12-02): das Schloss allein merkt nichts. Wer nur umherfährt und es wieder schliesst, bekommt die
      // gemerkte Ansicht zurück; nur "Ansicht fixieren" speichert den Ausschnitt.
      this.unlocked = !this.unlocked;
      this._lockAt = performance.now();
      this._endFocus();
      this.tip = null;
      this.views = this._loadViews();
      this.host._renderList();
    } else if (act === "view-keep") {
      // Ein getippter Zoom gilt zuerst (das Feld hat auf dem iPhone oft noch den Fokus)
      const pending = this._pendingZoom();
      if (pending !== null) this._zoomTo(pending);
      this._saveViews();
      if (this.unlocked) this._lockAt = performance.now();
      this.unlocked = false;
      this._releaseZoom(null);
      this.host._renderList();
      this.host._toast(this._t("plViewKept"));
    } else if (act === "zoom-value") {
      el.select?.();
    } else if (act === "zoom-in" || act === "zoom-out" || act === "zoom-fit") {
      const floor = this.current();
      if (floor && this.unlocked && this.shown3d(floor)) {
        const c = this.cam(floor, true);
        // "Einpassen" holt auch den verschobenen Blickpunkt zurück in die Mitte (2.10.0)
        this._setCam3(floor, act === "zoom-fit" ? { a: c.a, t: c.t, z: 1000 } : { ...c, z: c.z * (act === "zoom-in" ? 1.25 : 0.8) });
      } else if (floor && this.unlocked) {
        if (act === "zoom-fit") this._setView(floor, { z: 1, x: 0, y: 0 });
        else this._zoomView(floor, act === "zoom-in" ? 1.25 : 0.8, 0.5, 0.5);
      }
    } else if (act === "dim") {
      // 2D oder 3D (2.2.0): nur bei offenem Schloss; gemerkt erst mit "Ansicht speichern", das Schloss stellt die gemerkte wieder her
      const floor = this.current();
      if (!floor || !this.can3d(floor)) return true;
      const want = el.dataset.v === "3d" ? "3d" : "2d";
      if (want === this.mode(floor)) return true;
      this.tip = null;
      if (want === "3d") {
        this._putOwn(floor, { m: "3d" });
        this._grow = 0;
        this.host._renderList();
        this._growTo(1);
      } else if (this.shown3d(floor)) {
        this._growTo(0, () => {
          this._putOwn(floor, { m: "2d" });
          this._grow = 1;
          this.host._renderList();
        });
      } else {
        this._putOwn(floor, { m: "2d" });
        this.host._renderList();
      }
      this._paintKeep();
    } else if (act === "walls") {
      const v = el.dataset.v;
      if (!["full", "low"].includes(v)) return true;
      this.walls3d = v;
      this.host._savePref("plwalls", v);
      // Ab jetzt gilt der eigene Schalter: der alte Wert "front" bestimmt die Durchsicht nicht mehr
      this.host._savePref("plsee", this.see3d ? "1" : "0");
      this.host._renderList();
    } else if (act === "see") {
      this.see3d = !this.see3d;
      this.host._savePref("plsee", this.see3d ? "1" : "0");
      if (this.host._loadPref?.("plwalls", "front") === "front") this.host._savePref("plwalls", this.walls3d);
      this.host._renderList();
    } else if (act === "edit") {
      this.host.planEdit?.open();
    } else if (act === "floor") {
      this.tip = null;
      this.pickFloor(el.dataset.id);
      this.host._renderList();
    } else if (act === "room") {
      // Dashboard-Karte (host.viewer): ein Bereich lässt sich nicht wählen (seine Karte führte ins Panel); der Tipp schliesst nur das Mini-Fenster
      if (this.host.viewer === true) {
        if (!this.tip) return true;
        this.tip = null;
      } else this.roomId = this.roomId === el.dataset.id ? null : el.dataset.id;
      this.host._renderList();
    } else if (act === "room-close") {
      this.roomId = null;
      this.host._renderList();
    } else {
      return false;
    }
    return true;
  }
}
