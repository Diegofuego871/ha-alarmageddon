// Protokoll (eigener Reiter der Startseite): aufgezeichnete Alarme als grafische Zeitachse und alle Ereignisse.
// Ein Alarm beginnt mit dem ersten Auslöser und endet mit dem Quittieren (Deaktivieren); der Server sammelt dazwischen
// jede Änderung der Sensoren (backend: recording.py). Oben je Sensor eine Bahn mit Balken (angesprochen von … bis …),
// darunter die Reihenfolge mit Uhrzeit und Abstand zum Anfang.

const V = new URL(import.meta.url).search;
const { ic, esc, txt, fmtDur, DC, OPENINGS, errText, isConnectionError, localTicks, yesterdayRange } = await import(`./common.js${V}`);
const { loaderHtml, loaderStart } = await import(`./loader.js${V}`);
const { SOUND_KEY, serviceLabel, cameraText } = await import(`./actions.js${V}`);
const { isCustom, customName } = await import(`./customsounds.js${V}`);
// Grafik eines Vorfalls der Überwachung (1.146.0, Wunsch und Entscheide des Nutzers 2026-12-05, Mockup vorfall-grafik-v1, Variante A): Zeiträume
// "Vorfall" (die festgehaltenen Werte) und 1, 3, 24 Stunden, 7 Tage (Verlauf des Sensors bis zum Ende des Vorfalls, auf Abruf vom Server)
const WT_RANGES = ["inc", 1, 3, 24, 168];
const WT_LABEL = { inc: "wtRangeInc", 1: "wtRange1h", 3: "svR3h", 24: "wtRange24h", 168: "svR7d" };
// Geholte Zeiträume kurz merken: ein laufender Vorfall ändert sich, ein beendeter kaum
const WT_KEEP_RUNNING = 60000;
const WT_KEEP_ENDED = 600000;
// Schritte der Zeitachse in Minuten: die Marken stehen an runden Zeiten
const WT_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 180, 360, 720, 1440, 2880, 10080];
// Nach einem Verbindungsfehler: so bald wieder fragen (ms), und so oft hintereinander, bevor wieder der gewohnte Takt gilt
const RETRY_MS = 800;
const RETRY_FAST = 5;

// Beschriftungen der Vorfall-Grafik liegen nie übereinander (seit 1.159.1, Meldung des Nutzers 2026-12-06: "Grenze" und "In Ordnung"
// überdeckten sich, die Uhrzeit des Endes stand neben ihrer Linie). Erst nach dem Zeichnen gemessen, weil nur der Browser die Breite der
// Texte kennt; die Lage in Prozent im HTML gilt, bis gemessen ist. Nur Anzeige: ein Fehler lässt die Beschriftung, wie sie ist.
const WT_GAP_X = 4; // Abstand zwischen zwei Uhrzeiten
const WT_GAP_Y = 2; // Abstand zwischen zwei Werten der Achse
const WT_GAP_PILL = 3; // Abstand zwischen den Schildern in der Grafik
const WT_GUTTER = 46; // Rand der Werteachse wie in styles.js (.ag-wt-area); breitere Werte machen ihn breiter
const WT_TOL = 2; // so weit darf die Linie neben ihrer Pille liegen (zwei Linien dicht beieinander: die Pillen stehen links und rechts davon)

// Der Reihe nach (sortiert nach p) ohne Überlappen in [min, max] legen: erst nach unten schieben, dann vom Ende her zurück
function wtStack(items, min, max, gap) {
  let end = -Infinity;
  for (const it of items) {
    it.t = Math.max(it.p, end + gap, min);
    end = it.t + it.h;
  }
  let limit = max + gap;
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (it.t + it.h > limit - gap) it.t = limit - gap - it.h;
    limit = it.t;
  }
}

// Uhrzeiten auf der Zeitachse: jede Pille steht an ihrer Linie (die Linie liegt in der Pille oder höchstens WT_TOL daneben), keine überdeckt eine
// andere, alle bleiben im Rahmen. Gelingt das nicht, fällt zuerst ein Wechsel der Grenze weg (die Legende nennt ihn). Beginn und Ende bleiben;
// tragen sie denselben Text (Tage) und liegen dicht beieinander, steht nur das Ende da. Geht es auch dann nicht, stehen sie ohne Überlappen nebeneinander.
function wtTicks(items, minL, maxR) {
  const place = (list, strict) => {
    // Erlaubter Bereich je Pille (linker Rand): die Linie bleibt drin; bevorzugt mittig
    for (const it of list) [it.lo, it.hi] = strict ? [it.a - it.w - WT_TOL, it.a + WT_TOL] : [-Infinity, Infinity];
    let prev = -Infinity;
    for (const it of list) {
      const min = Math.max(it.lo, prev + WT_GAP_X, minL);
      it.l = Math.max(min, Math.min(it.a - it.w / 2, it.hi));
      prev = it.l + it.w;
    }
    let next = maxR + WT_GAP_X;
    for (let i = list.length - 1; i >= 0; i--) {
      const it = list[i];
      it.l = Math.min(it.l, next - WT_GAP_X - it.w, it.hi);
      if (it.l < Math.max(it.lo, minL) - 0.5) return false;
      next = it.l;
    }
    return true;
  };
  let shown = [...items].sort((x, y) => x.a - y.a);
  for (;;) {
    if (place(shown, true)) return shown;
    const low = shown.filter((it) => it.pri < 2);
    if (!low.length) break;
    const near = (it) => Math.min(...shown.filter((o) => o !== it).map((o) => Math.abs(o.a - it.a)));
    const drop = low.reduce((m, it) => (near(it) < near(m) ? it : m));
    shown = shown.filter((it) => it !== drop);
  }
  const same = shown.length === 2 && shown[0].text === shown[1].text && shown[1].a - shown[0].a < shown[1].w / 2;
  if (same && place([shown[1]], true)) return [shown[1]];
  if (place(shown, false)) return shown;
  shown = shown.slice(-1);
  place(shown, false);
  return shown;
}

export function wtLayout(plot) {
  const area = plot?.querySelector(":scope > .ag-wt-area");
  if (!area) return;
  // Der Rand der Werteachse wächst mit dem breitesten Wert ("2.000 ppm" ist am Handy breiter als der feste Rand): nie ein Wert in der Grafik
  const ysAll = [...plot.querySelectorAll(":scope > .ag-wt-lab.y")];
  const need = Math.ceil(Math.max(0, ...ysAll.map((el) => el.offsetLeft + el.offsetWidth))) + WT_GAP_X;
  area.style.marginLeft = need > WT_GUTTER ? `${need}px` : "";
  const P = plot.getBoundingClientRect(), A = area.getBoundingClientRect();
  if (!A.width || !A.height) return; // nicht sichtbar: der ResizeObserver meldet sich, sobald es Platz gibt
  const H = plot.clientHeight;
  // Werte der Achse (im Rand links): Grenzen und "In Ordnung" rücken auseinander, eine runde Zahl, die sie berührt, fällt weg
  const ys = [...plot.querySelectorAll(":scope > .ag-wt-lab.y")];
  for (const el of ys) Object.assign(el, { hidden: false }), Object.assign(el.style, { top: `${el.dataset.at}%`, transform: "" });
  const keys = ys.filter((el) => el.matches(".lim, .okl")).map((el) => ({ el, h: el.offsetHeight, c: (Number(el.dataset.at) / 100) * H }));
  for (const k of keys) k.p = k.c - k.h / 2;
  keys.sort((x, y) => x.p - y.p);
  wtStack(keys, 1, H - 1, WT_GAP_Y);
  for (const k of keys) Object.assign(k.el.style, { top: `${k.t}px`, transform: "none" });
  for (const el of ys) {
    if (keys.some((k) => k.el === el)) continue;
    const h = el.offsetHeight, t = (Number(el.dataset.at) / 100) * H - h / 2;
    el.hidden = t < 0 || t + h > H || keys.some((k) => t < k.t + k.h + WT_GAP_Y && t + h > k.t - WT_GAP_Y);
  }
  // Uhrzeiten (Beginn, Ende, Wechsel der Grenze) und runde Zeiten auf der Zeitachse
  const ticks = [...area.querySelectorAll(":scope > .ag-wt-tick")];
  for (const el of ticks) Object.assign(el, { hidden: false }), Object.assign(el.style, { left: el.dataset.p, transform: "" });
  const row = ticks[0]?.getBoundingClientRect();
  // In den Rand der Werteachse darf eine Uhrzeit nur, wo dort kein Wert steht
  const yBusy = row && ys.some((el) => !el.hidden && (() => { const b = el.getBoundingClientRect(); return b.bottom > row.top - WT_GAP_Y && b.top < row.bottom + WT_GAP_Y; })());
  const minL = yBusy ? 2 : P.left + 4 - A.left, maxR = A.width - 4;
  const items = ticks.map((el) => ({ el, a: (Number(el.dataset.at) / 100) * A.width, w: el.offsetWidth, pri: el.classList.contains("chg") ? 1 : 2, text: el.textContent }));
  const shown = wtTicks(items, minL, maxR);
  for (const it of items) {
    if (!shown.includes(it)) it.el.hidden = true;
    else Object.assign(it.el.style, { left: `${it.l}px`, transform: "none" });
  }
  for (const el of area.querySelectorAll(":scope > .ag-wt-lab.x")) {
    el.hidden = false;
    const b = el.getBoundingClientRect(), l = b.left - A.left, r = b.right - A.left;
    el.hidden = l < minL || r > maxR || shown.some((it) => l < it.l + it.w + WT_GAP_X && r > it.l - WT_GAP_X);
  }
  // Marke des Vorfalls oben: nie über den rechten Rand und nie über einen Wert der Achse (der Wert ragt am Handy in die Grafik)
  const fl = area.querySelector(":scope > .ag-wt-flag");
  if (fl) {
    fl.style.cssText = fl.dataset.css || "";
    let b = fl.getBoundingClientRect();
    const put = (l) => Object.assign(fl.style, { left: `${Math.max(2, Math.min(l, maxR - b.width))}px`, right: "auto" });
    if (b.right - A.left > maxR) put(maxR - b.width);
    b = fl.getBoundingClientRect();
    for (const el of ys) {
      if (el.hidden) continue;
      const y = el.getBoundingClientRect();
      if (!(y.right > b.left && y.left < b.right && y.bottom > b.top && y.top < b.bottom)) continue;
      if (!el.matches(".lim, .okl")) el.hidden = true;
      else put(y.right - A.left + WT_GAP_X);
      b = fl.getBoundingClientRect();
    }
  }
  // Schilder "Grenze" und "In Ordnung": an ihrer Linie; liegen sie übereinander, steht das obere über und das untere unter seiner Linie.
  // Nie über der Marke des Vorfalls oben und nie über den Uhrzeiten unten.
  const pills = [...area.querySelectorAll(":scope > .ag-wt-pill")];
  for (const el of pills) {
    Object.assign(el.style, { top: `${el.dataset.at}%`, transform: "", maxWidth: "", whiteSpace: "", lineHeight: "", textAlign: "" });
    // Breiter als die Grafik (schmales Handy, breite Schrift): auf zwei Zeilen, nie in den Rand der Werteachse
    if (el.offsetWidth > A.width - 16) Object.assign(el.style, { maxWidth: `${Math.max(60, A.width - 16)}px`, whiteSpace: "normal", lineHeight: "1.2", textAlign: "right" });
  }
  const tagged = pills.map((el) => ({ el, h: el.offsetHeight, w: el.offsetWidth, c: (Number(el.dataset.at) / 100) * A.height })).sort((x, y) => x.c - y.c);
  for (const it of tagged) it.p = it.c - it.h / 2;
  if (tagged.length === 2 && tagged[0].p + tagged[0].h + WT_GAP_PILL > tagged[1].p) {
    tagged[0].p = tagged[0].c - tagged[0].h - WT_GAP_PILL;
    tagged[1].p = tagged[1].c + WT_GAP_PILL;
  }
  const flag = fl?.getBoundingClientRect();
  const widest = Math.max(0, ...tagged.map((it) => it.w));
  const pillLeft = A.right - 8 - widest;
  const minT = flag && flag.right > pillLeft ? flag.bottom - A.top + WT_GAP_PILL : 2;
  const bottoms = [...shown.map((it) => it.el), ...area.querySelectorAll(":scope > .ag-wt-lab.x:not([hidden])")].map((el) => el.getBoundingClientRect().top - A.top);
  const maxB = (bottoms.length ? Math.min(...bottoms) : A.height) - WT_GAP_PILL;
  wtStack(tagged, minT, maxB, WT_GAP_PILL);
  for (const it of tagged) Object.assign(it.el.style, { top: `${it.t}px`, transform: "none" });
}

function wtLayoutSafe(plot) {
  try {
    wtLayout(plot);
  } catch {
    // nur Anzeige
  }
}

// Zeiträume des Protokolls; "day" = ein gewählter Tag, "span" = von … bis (je ganze Tage)
const RANGES = ["all", "3h", "24h", "today", "yesterday", "7d", "30d", "day", "span"];
const HOURS = { "3h": 3, "24h": 24, "7d": 168, "30d": 720 };
const DEFAULT_RANGE = "7d";
const pad = (n) => String(n).padStart(2, "0");
const dayStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const stamp = (d) => `${dayStr(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const parseDay = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s || "") ? new Date(`${s}T00:00:00`) : null);

const SHOWN = 200; // Ereignisse je Schritt in der Liste ("Weitere anzeigen" holt die nächsten); der Export enthält alles im Zeitraum
const SHOWN_ALARMS = 30; // Alarme je Schritt

// Teile des Protokolls je Anlage (1.141.0): der Server schickt nur die, deren Stand sich geändert hat
const LOG_PARTS = ["events", "recordings", "incidents"];

// Antwort des Servers mit dem bisherigen Stand zusammenführen: ein fehlender Teil kommt aus dem bisherigen Stand derselben Anlage, aber nur,
// wenn dessen Stand genau dem entspricht, den der Server nennt. Sonst null (nie ein Teil von einem anderen Stand zeigen). Eine Antwort ohne
// Stand je Teil (Server vor 1.141.0) enthält immer alles.
// `running` (2.40.0, Review PERF-09): nur der laufende Alarm hat sich geändert. Er ersetzt den laufenden im bisherigen Stand oder kommt davor; die
// abgeschlossenen bleiben, wenn ihr Stand (`done`) derselbe ist. Der Rest des Panels kennt nur die ganze Liste `recordings`.
export function mergeLog(base, systems) {
  const old = new Map((base || []).map((s) => [s.entry_id, s]));
  const out = [];
  for (const s of systems) {
    const prev = old.get(s.entry_id);
    const { running, ...item } = s;
    if (running) {
      if (!prev?.recordings || !s.done || prev.done !== s.done) return null;
      const first = prev.recordings[0];
      item.recordings = [running, ...(first && !first.end ? prev.recordings.slice(1) : prev.recordings)];
    }
    for (const key of LOG_PARTS) {
      if (key in item) continue;
      if (!prev || !(key in prev) || !s.parts || prev.parts?.[key] !== s.parts[key]) return null;
      item[key] = prev[key];
    }
    out.push(item);
  }
  return out;
}

// Alarmansicht (2.46.0, Wunsch des Nutzers 2026-12-31, Mockup alarm-ansicht-v1, Variante A): Phase je Zustand der Anlage, benannt und gefärbt wie die
// Zonen des Ablaufs (`zone_…`, `.ag-wf-…`); ein Schritt aus einem Lauf neben dem Alarm nennt seine Liste selbst (Server: workflow._record)
const STATE_PHASE = { pending: "entry", triggered: "main", disarmed: "disarmed" };
const STEP_PHASE = { arming: "arming", pending: "entry", armed: "armed", report: "report", disarmed: "disarmed", after: "after" };
const PHASE_ICON = { entry: "timer", main: "alert", disarmed: "shieldOff", after: "check" };
const TONE_KEY = { sound: "stepSound", prealarm: "stepPrealarm", chime: "stepChime", dechime: "stepDechime" };

const STATE_COLOR = { pending: "warn", triggered: "err", disarmed: "ok", restart: "none" };

export class LogUi {
  constructor(host) {
    this.pane = "alarms"; // gewählter Reiter: "alarms" (Standard), "watch" (Vorfälle der Überwachung, 1.130.0) oder "events"
    this.watchOpen = new Set(); // aufgeklappte Vorfälle der Überwachung
    this.wtRange = new Map(); // gewählter Zeitraum der Grafik je Vorfall (ohne Wahl "inc")
    this.wtHist = new Map(); // geholter Verlauf je "Anlage|Vorfall|Stunden"
    this.wtBusy = new Set(); // Abrufe, die laufen
    this.wtShown = new Map(); // zuletzt gezeichnete Werte je Vorfall: bleiben gedimmt stehen, solange ein anderer Zeitraum lädt
    this.shownWatch = SHOWN_ALARMS;
    this.shownEvents = SHOWN;
    this.shownAlarms = SHOWN_ALARMS;
    this.host = host;
    this.systems = null; // Antwort des Servers
    this.open = new Set(); // aufgeklappte Alarme (id), sobald der Nutzer einen auf- oder zugeklappt hat (touched)
    this.touched = false;
    this.expandFirst = false; // Tipp auf die Alarmmeldung: der neueste Alarm ist aufgeklappt, auch wenn er schon beendet ist
    this.seq = 0;
    this.error = null;
    // Filter (Zeitraum und Anlage), der Zeitraum bleibt pro Browser gemerkt. Seit 1.91.0 (Wunsch des Nutzers 2026-11-25) ohne gemerkte Wahl "Letzte 7
    // Tage" (bis 1.90.0 "Alle"); wer einmal einen Zeitraum gewählt hat, behält ihn
    const saved = host._loadPref("logRange", DEFAULT_RANGE);
    this.range = RANGES.includes(saved) ? saved : DEFAULT_RANGE;
    // Alarm, der beim nächsten Zeichnen zu sehen sein muss (Tipp auf den roten Kreis oder die Alarmmeldung): seine Kennung oder "newest"
    this.reveal = null;
    // Vorfall der Überwachung, der nach dem nächsten Laden zu sehen sein muss (1.146.0): { entry, rule } der ausgelösten Regel
    this.revealWatch = null;
    const today = dayStr(new Date());
    this.from = host._loadPref("logFrom", today);
    this.to = host._loadPref("logTo", today);
    this.system = "all";
  }

  _t(key, vars) {
    return this.host._t(key, vars);
  }

  // Aufgerufen beim Öffnen des Reiters und bei Zustandsänderungen. Läuft schon eine Abfrage, geht keine zweite hinaus: eine einzige Folgeabfrage
  // wird vorgemerkt und startet nach der Antwort (Review 2026-12-14, PVIEW-3: bis 2.17.4 verwarf jeder Aufruf die laufende Antwort; kamen
  // Zustandswechsel schneller als die Antwort, wurde nie eine übernommen und jede Abfrage ging trotzdem an den Server). Der Server kennt weder
  // Filter noch Anlage der Ansicht, darum gibt es nichts, was eine laufende Antwort überholt; nur stop() verwirft sie (seq).
  async load() {
    if (this._inflight) {
      this._again = true;
      return;
    }
    this._inflight = true;
    this._again = false;
    try {
      await this._load();
    } finally {
      this._inflight = false;
      if (this._again) {
        this._again = false;
        if (this.host._tab === "log") this.load();
      }
    }
  }

  async _load() {
    const seq = ++this.seq;
    let soon = 0; // nach einem Verbindungsfehler: bald wieder fragen statt im gewohnten Takt
    let flash = null; // Vorfall, zu dem nach dem Zeichnen gerollt wird (Sprung aus dem Mini-Fenster des Plans)
    if (!this.systems) loaderStart(this.host._root, this.host);
    try {
      // Mit dem Stand der letzten Antwort: der Server schickt nur dann wieder etwas, wenn etwas dazukam, und seit 1.141.0 nur die Teile je
      // Anlage, die sich geändert haben (`parts`). Der Stand der Teile gehört zu genau diesen Daten: er wird mit ihnen gemerkt und verglichen.
      const base = this.rev && this.systems ? this.systems : null;
      const parts = base ? Object.fromEntries(base.filter((s) => s.parts).map((s) => [s.entry_id, s.parts])) : null;
      // Stand der abgeschlossenen Aufzeichnungen (2.40.0): nur nennen, wenn der Server ihn kennt, ein Server von vorher lehnt das Feld ab (nach einem
      // Update liegen die neuen Dateien schon da, bevor Home Assistant neu gestartet ist)
      const known = (base || []).filter((s) => s.done).map((s) => [s.entry_id, s.done]);
      const done = known.length ? { done: Object.fromEntries(known) } : {};
      const res = await this.host._hass.callWS({ type: "alarmageddon/log", ...(base ? { rev: this.rev, parts, ...done } : {}) });
      if (seq !== this.seq) return;
      if (!res?.unchanged) {
        const merged = mergeLog(base, res?.systems || []);
        if (!merged) {
          // Ein Teil fehlt, den das Panel nicht hat (kommt nur bei einem Fehler vor): beim nächsten Abruf alles holen, nichts Halbes zeigen
          this.rev = null;
          this._poll();
          return;
        }
        this.systems = merged;
      }
      this.rev = res?.rev || null;
      this.error = null;
      this.fails = 0;
      flash = this._applyWatchReveal(); // nur mit frischen Daten: ein älterer Stand kennt den Vorfall vielleicht noch nicht
    } catch (err) {
      if (seq !== this.seq) return;
      this.rev = null; // nach einem Fehler wieder den ganzen Stand holen
      this.fails = (this.fails || 0) + 1;
      // Verbindung unterbrochen (die App wurde wieder geöffnet, das Netz hat gewechselt) oder ein einzelner unbekannter Fehler (1.145.0, Meldung
      // des Nutzers 2026-12-05): bis 1.144.0 ersetzte "Das hat nicht geklappt: Connection lost" das ganze Protokoll, bis der Takt nach 5 Sekunden
      // wieder fragte. Jetzt bleibt stehen, was geladen ist (sonst die Ladeanzeige), und die Abfrage geht gleich noch einmal hinaus: Home Assistant
      // hält sie zurück, bis die Verbindung wieder steht. Erst ein zweiter anderer Fehler hintereinander wird gezeigt (wie beim Abruf der Übersicht).
      if (isConnectionError(err) || this.fails < 2) {
        soon = this.fails <= RETRY_FAST ? RETRY_MS : 0;
      } else {
        this.error = errText(err);
        if (this.systems && this.fails === 2) this.host._toast(this._t("errGeneric", { message: this.error }));
      }
    }
    // Werkzeugleiste nur neu, wenn sich die Anlagen ändern (sonst verliert eine offene Auswahl alle 5 s ihren Fokus)
    const sig = (this.systems || []).map((s) => s.entry_id).join();
    if (sig !== this._toolsSig) {
      this._toolsSig = sig;
      this.renderTools();
    }
    this.render();
    if (flash) this._showWatch(flash);
    this._poll(soon);
  }

  // Nachladen, solange der Reiter offen ist: neue Ereignisse erscheinen von selbst. Läuft ein Alarm, jede Sekunde (1.11.0): seine Dauer
  // und der Balken laufen dann gleichmässig hoch statt alle 5 Sekunden zu springen; sonst alle 5 Sekunden. `soon`: nach einem Verbindungsfehler.
  _poll(soon = 0) {
    clearTimeout(this._timer);
    if (this.host._tab !== "log") return;
    this._timer = setTimeout(() => this.host._tab === "log" && this.load(), soon || (this._running() ? 1000 : 5000));
  }

  _running() {
    try {
      return (this.systems ? this.incidents() : []).some((record) => !record.end);
    } catch (_err) {
      return false;
    }
  }

  stop() {
    clearTimeout(this._timer);
    // Der Beobachter der Grafiken hält sonst Flächen fest, die beim Wechsel des Reiters aus dem Dokument fallen (der nächste render meldet neu an)
    this._wtRo?.disconnect();
    this._wtLive = false;
    this.host.film?.stop();
    this.seq += 1;
  }

  // Zeitfenster des gewählten Zeitraums: [von, bis) in Millisekunden, null = offen
  window() {
    const now = Date.now();
    if (HOURS[this.range]) return [now - HOURS[this.range] * 3600e3, null];
    const today = midnight(new Date()).getTime();
    if (this.range === "today") return [today, null];
    if (this.range === "yesterday") return yesterdayRange(); // über den Kalender: der Tag der Zeitumstellung hat 23 oder 25 Stunden (PVIEW-4)
    const a = parseDay(this.from);
    const b = parseDay(this.to);
    if (this.range === "day" && a) return [a.getTime(), new Date(a.getFullYear(), a.getMonth(), a.getDate() + 1).getTime()];
    if (this.range === "span" && a && b) {
      const [lo, hi] = a <= b ? [a, b] : [b, a];
      return [lo.getTime(), new Date(hi.getFullYear(), hi.getMonth(), hi.getDate() + 1).getTime()];
    }
    return [null, null];
  }

  _sys() {
    return (this.systems || []).filter((s) => this.system === "all" || s.entry_id === this.system);
  }

  // Ein Alarm, den der rote Kreis oder die Alarmmeldung öffnet, liegt vielleicht vor dem gewählten Zeitraum (seit 1.91.0 standardmässig 7 Tage): dann
  // zeigt die Liste diesmal "Alle", ohne die gemerkte Wahl zu ändern (beim nächsten Öffnen des Panels gilt sie wieder). Nie ein Alarm, den man
  // antippt und dann nicht findet.
  _applyReveal() {
    const want = this.reveal;
    if (!want || !this.systems) return;
    this.reveal = null;
    const all = this._sys().flatMap((s) => s.recordings || []).sort((a, b) => String(b.start).localeCompare(String(a.start)));
    let target = want === "newest" ? all[0] : all.find((r) => String(r.id) === String(want));
    // Ein bestimmter Alarm einer anderen Anlage als der gewählten (Sprung aus der Sensoransicht, Review 2026-12-14, PVIEW-7): diesmal alle Anlagen
    if (!target && want !== "newest" && this.system !== "all") {
      target = this.systems.flatMap((s) => s.recordings || []).find((r) => String(r.id) === String(want));
      if (target) {
        this.system = "all";
        this._toolsSig = null; // die Auswahl der Anlage zeigt, was gilt
      }
    }
    if (!target) return;
    const [lo, hi] = this.window();
    const inside = (hi === null || new Date(target.start).getTime() < hi) && (lo === null || new Date(target.end || Date.now()).getTime() >= lo);
    if (!inside) this.range = "all";
  }

  // Sprung aus dem Mini-Fenster des Plans zu einer ausgelösten Regel (1.146.0, Wunsch des Nutzers 2026-12-05): der laufende Vorfall der Regel wird
  // aufgeklappt und ist zu sehen, auch wenn Zeitraum oder Anlage ihn ausblenden würden (die gemerkte Wahl des Zeitraums bleibt, wie bei den
  // Alarmen). Gibt es keinen (die Regel lief schon vor 1.130.0 oder der Vorfall liess sich nicht anlegen), sagt es eine Meldung mit dem Weg zur
  // Regel: nie ein Sprung ins Leere. Liefert die Kennung des Vorfalls oder null.
  _applyWatchReveal() {
    const want = this.revealWatch;
    if (!want || !this.systems) return null;
    this.revealWatch = null;
    try {
      const sys = this.systems.find((s) => s.entry_id === want.entry);
      const target = (sys?.incidents || []).filter((w) => w.rule_id === want.rule && !w.end).sort((a, b) => String(b.start).localeCompare(String(a.start)))[0];
      if (!target) {
        this.host._toast(this._t("wtNoIncident"), { label: this._t("wtOpenRule"), run: () => this.host.openMonitorRule(want.entry, want.rule) });
        return null;
      }
      if (this.system !== "all" && this.system !== want.entry) {
        this.system = "all";
        this._toolsSig = null; // die Auswahl der Anlage zeigt, was gilt
      }
      const [lo, hi] = this.window();
      const start = new Date(target.start).getTime();
      if ((hi !== null && start >= hi) || (lo !== null && Date.now() < lo)) {
        this.range = "all";
        this._toolsSig = null;
      }
      this.watchOpen.add(target.id);
      this.shownWatch = Math.max(this.shownWatch, this.watch().findIndex((w) => w.id === target.id) + 1);
      // Wie von Hand geöffnet: gilt als gesehen (oranger Kreis im Kopf)
      if (target.seen === false) this.toggleWatchSeen(want.entry, target.id, true);
      return target.id;
    } catch {
      return null;
    }
  }

  // Den Vorfall ins Bild holen (unter die festen Leisten) und kurz markieren, wie eine Regel, zu der man springt. Gerollt wird erst, wenn die
  // Seite steht (direkt nach dem Wechsel des Reiters stimmen die Lagen noch nicht), und kurz darauf noch einmal nachgestellt.
  _showWatch(id) {
    const host = this.host;
    let tries = 0;
    let seen = 0;
    const place = () => {
      const el = host._view?.querySelector(`.ag-wt[data-wt="${window.CSS.escape(id)}"]`);
      const c = host._content;
      if (!el || !c || host._tab !== "log") return false;
      const fixed = Math.max(c.getBoundingClientRect().top, ...[...c.querySelectorAll(".ag-stk")].map((s) => s.getBoundingClientRect().bottom));
      c.scrollTop += el.getBoundingClientRect().top - fixed - 12;
      return true;
    };
    const reveal = () => {
      const el = host._view?.querySelector(`.ag-wt[data-wt="${window.CSS.escape(id)}"]`);
      if (!el || ++seen < 3) {
        if (++tries < 120) window.requestAnimationFrame(reveal);
        return;
      }
      if (!place()) return;
      window.setTimeout(place, 250);
      this.flashWatch = id; // das Protokoll zeichnet laufend neu: die Markierung hängt an der Kennung, nicht am Element
      window.clearTimeout(this._flashTimer);
      this._flashTimer = window.setTimeout(() => {
        this.flashWatch = null;
        host._view?.querySelector(".ag-wt.ag-flash")?.classList.remove("ag-flash");
      }, 2000);
      el.classList.add("ag-flash");
    };
    window.requestAnimationFrame(reveal);
  }

  incidents() {
    const [lo, hi] = this.window();
    return this._sys()
      .flatMap((s) => (s.recordings || []).map((r) => ({ ...r, system: s.title, entry_id: s.entry_id })))
      // Ein Alarm gehört dazu, wenn er sich mit dem Zeitraum überschneidet
      .filter((r) => (hi === null || new Date(r.start).getTime() < hi) && (lo === null || new Date(r.end || Date.now()).getTime() >= lo))
      .sort((a, b) => String(b.start).localeCompare(String(a.start)));
  }

  // ----- Vorfälle der Überwachung (1.130.0, Wunsch des Nutzers 2026-12-03): eigener Reiter, nie unter den Alarmen -----

  watch() {
    const [lo, hi] = this.window();
    return this._sys()
      .flatMap((s) => (s.incidents || []).map((w) => ({ ...w, system: s.title, entry_id: s.entry_id })))
      .filter((w) => (hi === null || new Date(w.start).getTime() < hi) && (lo === null || new Date(w.end || Date.now()).getTime() >= lo))
      .sort((a, b) => String(b.start).localeCompare(String(a.start)));
  }

  // Grenzen aus dem Text des Vorfalls ("8" oder "5–9"): nur Zahlen, für die Linien der Grafik
  _watchLimits(w) {
    return String(w.limit || "").split("–").map((x) => Number(x)).filter((x) => Number.isFinite(x));
  }

  // Verlauf der Grenze (1.156.0, Entscheid des Nutzers 2026-12-05, Variante B): wurde die Regel während des Vorfalls geändert, trägt er `limits`
  // ([Zeit, Grenze, Art, Spanne], ab dem Anfang). Ohne Verlauf (oder mit nur einem Eintrag) gilt die Grenze oben im Vorfall für die ganze Grafik.
  _watchHistory(w) {
    const list = (Array.isArray(w.limits) ? w.limits : []).filter((e) => Array.isArray(e) && e.length >= 4)
      .map((e) => ({ at: new Date(e[0]).getTime(), limit: e[1], op: e[2], margin: e[3] })).filter((e) => Number.isFinite(e.at)).sort((a, b) => a.at - b.at);
    return list.length >= 2 ? list : [];
  }

  // Grenzen, Seite und Linie "In Ordnung" eines Abschnitts (ein Eintrag des Verlaufs oder der Vorfall selbst)
  _watchSeg(w, e) {
    const limits = this._watchLimits(e).slice(0, 2).sort((a, b) => a - b);
    // Art der Grenze: seit 1.148.0 kennt sie der Vorfall (`op`), ältere werden wie bisher aus dem ersten Wert geschätzt
    const side = !limits.length ? "" : ["above", "below", "outside"].includes(e.op) && (e.op === "outside") === (limits.length >= 2) ? e.op : this._watchSide(w, limits);
    // "Wieder in Ordnung" (1.148.0, Wunsch des Nutzers 2026-12-05, Mockup vorfall-rueckkehr-v1, Variante A): die Grenze, um die Rückkehr-Spanne
    // nach innen versetzt. Ohne Spanne (0 oder älterer Vorfall) gibt es keine eigene Linie: dann endet der Vorfall an der Grenze selbst.
    const margin = Number.isFinite(Number(e.margin)) && e.margin !== null ? Number(e.margin) : 0;
    const oks = !(margin > 0) ? [] : side === "above" ? [limits[0] - margin] : side === "below" ? [limits[0] + margin]
      : side === "outside" && limits[0] + margin <= limits[1] - margin ? [limits[0] + margin, limits[1] - margin] : [];
    return { limits, side, oks };
  }

  // Abschnitte der Grenze im Fenster t0 bis t1: jeder Eintrag gilt ab seinem Zeitpunkt bis zum nächsten, vor dem ersten gilt der erste
  _watchSegs(w, t0, t1) {
    const hist = this._watchHistory(w);
    if (!hist.length) return [{ from: t0, to: t1, at: null, ...this._watchSeg(w, w) }];
    const segs = hist.map((e, i) => ({ from: i === 0 ? t0 : Math.max(e.at, t0), to: i + 1 < hist.length ? Math.min(hist[i + 1].at, t1) : t1, at: i === 0 ? null : e.at, ...this._watchSeg(w, e) }))
      .filter((g) => g.to > g.from);
    return segs.length ? segs : [{ from: t0, to: t1, at: null, ...this._watchSeg(w, hist[hist.length - 1]) }];
  }

  _num(v, unit) {
    if (!Number.isFinite(v)) return "–";
    const text = v.toLocaleString(this.host._locale, { maximumFractionDigits: Math.abs(v) >= 100 ? 0 : 1 });
    return `${text}${unit ? ` ${unit}` : ""}`;
  }

  // Grafik des Vorfalls (seit 1.146.0): Zeitachse an runden Zeiten, Werteachse links, die Grenze rot gestrichelt mit Schild, die Linie orange,
  // solange der Vorfall läuft (seit 1.148.0), der Vorfall (und frühere im Zeitraum) als Band; darüber die Wahl des Zeitraums. Nur bei Messwerten.
  // Beschriftungen stehen als HTML über der Grafik (die Grafik selbst wird in die Breite gezogen, Text darin würde verzerrt).
  _watchChart(w) {
    if (w.kind !== "value") return "";
    const t = (k, v) => esc(this._t(k, v));
    const range = WT_RANGES.includes(this.wtRange.get(w.id)) ? this.wtRange.get(w.id) : "inc";
    const key = `${w.entry_id}|${w.id}|${range}`;
    const hist = range === "inc" ? null : this.wtHist.get(key);
    const busy = range !== "inc" && this.wtBusy.has(key);
    // Ein laufender Vorfall mit gewähltem Zeitraum lädt nach, sobald sein Stand älter ist als WT_KEEP_RUNNING oder fehlt (Review 2026-12-14,
    // PVIEW-10: bis 2.17.4 blieb die Kurve beim Stand des ersten Abrufs stehen). Nach dem Zeichnen, nie darin (_watchHist zeichnet selbst);
    // ein gescheiterter Abruf wartet auf den nächsten Tipp auf den Reiter
    // Nur im sichtbaren Reiter "Überwachung" (das Protokoll zeichnet alle Reiter)
    if (this.pane === "watch" && range !== "inc" && !w.end && !busy && !hist?.failed && (!hist || Date.now() - hist.at >= WT_KEEP_RUNNING)) setTimeout(() => this._watchHist(w, range), 0);
    let view = null;
    if (range === "inc") {
      const pts = (w.samples || []).map(([at, v]) => [new Date(at).getTime(), Number(v)]).filter(([at, v]) => Number.isFinite(at) && Number.isFinite(v));
      if (pts.length) view = { pts, t0: pts[0][0], t1: Math.max(pts[pts.length - 1][0], w.end ? new Date(w.end).getTime() : Date.now(), pts[0][0] + 1000) };
    } else if (hist && hist.points.length) {
      view = { pts: hist.points, t0: hist.start, t1: hist.end };
    }
    if (view) this.wtShown.set(w.id, view);
    const seg = `<div class="ag-seg ag-sv-range ag-wt-range" data-seg="wt-${esc(w.id)}" role="group" aria-label="${t("wtRangeLabel")}">${WT_RANGES.map((r) => `<button type="button" data-log="wt-range" data-id="${esc(w.id)}" data-range="${r}" class="${r === range ? "on" : ""}" aria-pressed="${r === range}">${t(WT_LABEL[r])}</button>`).join("")}</div>`;
    const head = `<div class="ag-wt-top"><b>${t("wtChartTitle")}</b>${seg}</div>`;
    // Lädt der gewählte Zeitraum noch, bleibt die zuletzt gezeigte Grafik gedimmt stehen, darüber die Ladeanzeige (nie ein Text "Lädt")
    const shown = view || (busy ? this.wtShown.get(w.id) : null);
    let body;
    if (shown) body = this._watchPlot(w, shown, range);
    else if (busy) body = '<div class="ag-wt-plot ag-wt-empty"></div>';
    else body = `<div class="ag-wt-plot ag-wt-empty"><span class="ag-t2">${t(range === "inc" ? "wtNoValues" : hist?.failed ? "wtHistFailed" : "wtNoHistory")}</span></div>`;
    // Wechsel der Grenze (1.156.0): die Zeitachse trägt nur die Uhrzeit, die Legende den ganzen Text
    const limitHist = this._watchHistory(w);
    const lang = this.host._locale;
    const changes = limitHist.slice(1).map((e) => `<span class="ag-wt-lchg"><i class="chg"></i>${t("wtLimitChanged", { time: new Date(e.at).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" }) })}</span>`).join("");
    const withMargin = [w.margin, ...limitHist.map((e) => e.margin)].some((m) => Number(m) > 0);
    const legend = `<div class="ag-wt-legend"><span><i></i>${esc(w.unit ? this._t("wtLegendValue", { unit: w.unit }) : this._t("wtLegendValuePlain"))}</span><span><i class="out"></i>${t("wtLegendOut")}</span><span><i class="limit"></i>${t("wtLegendLimit")}</span>${withMargin ? `<span><i class="okl"></i>${t("wtLegendOk")}</span><span><i class="buf"></i>${t("wtLegendBuf")}</span>` : `<span><i class="band"></i>${t("wtLegendBand")}</span>`}${changes}</div>`;
    return `<div class="ag-wt-chart ${busy ? "busy" : ""}" data-wt-chart data-range="${range}">${head}<div class="ag-wt-wrap">${body}${busy ? loaderHtml(this._t("loading")) : ""}</div>${legend}</div>`;
  }

  // Seite der Grenze, auf der der Wert "ausserhalb" ist: zwei Grenzen = ausserhalb des Bereichs; eine = über oder unter ihr, je nach dem Wert
  // beim Auslösen. Nur noch Rückfall: seit 1.148.0 kennt der Vorfall die Art der Grenze (`op`), ältere Vorfälle nicht
  _watchSide(w, limits) {
    if (limits.length >= 2) return "outside";
    const first = Number((w.samples || [])[0]?.[1]);
    const at = Number.isFinite(first) ? first : Number(w.high);
    return Number.isFinite(at) && at < limits[0] ? "below" : "above";
  }

  _watchPlot(w, view, range) {
    const t = (k, v) => esc(this._t(k, v));
    const lang = this.host._locale;
    const narrow = this.host.hasAttribute("narrow");
    const { pts, t0, t1 } = view;
    // Grenze abschnittsweise (1.156.0): ohne Änderung während des Vorfalls ein einziger Abschnitt über die ganze Grafik, wie bisher. Schilder,
    // Seite und "In Ordnung" oben nennen den zuletzt geltenden Abschnitt.
    const segs = this._watchSegs(w, t0, t1);
    const { limits, side, oks } = segs[segs.length - 1];
    const allLimits = [...new Set(segs.flatMap((g) => g.limits))];
    const allOks = [...new Set(segs.flatMap((g) => g.oks))];
    // Die Werteachse steht seit 1.155.0 in einem eigenen Rand fester Breite (`.ag-wt-area`): ein Rand in Einheiten der Grafik wurde am Handy zu schmal
    // für "16 °C" (Meldung des Nutzers 2026-12-05)
    const W = 600, H = 200, L = 4, R = 8, T = 28, B = 24;
    let lo = Math.min(...pts.map((p) => p[1]), ...allLimits, ...allOks);
    let hi = Math.max(...pts.map((p) => p[1]), ...allLimits, ...allOks);
    if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    // Runde Schritte der Werteachse: höchstens fünf Hilfslinien
    const span = hi - lo;
    const stepY = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((x) => span / x <= 5) || Math.ceil(span / 5);
    lo = Math.floor((lo - span * 0.08) / stepY) * stepY;
    hi = Math.ceil((hi + span * 0.08) / stepY) * stepY;
    const x = (at) => L + ((Math.min(Math.max(at, t0), t1) - t0) / Math.max(1, t1 - t0)) * (W - L - R);
    const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    const px = (at) => ((x(at) / W) * 100).toFixed(2);
    const py = (v) => ((y(v) / H) * 100).toFixed(2);
    let d = `M${x(pts[0][0]).toFixed(1)},${y(pts[0][1]).toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) d += `H${x(pts[i][0]).toFixed(1)}V${y(pts[i][1]).toFixed(1)}`;
    d += `H${x(t1).toFixed(1)}`;
    // Werteachse: Hilfslinien an runden Werten (nicht dicht an einer Grenze, die ihre eigene Beschriftung trägt)
    const ticksY = [];
    for (let v = lo; v <= hi + 1e-9; v += stepY) if (![...allLimits, ...allOks].some((l) => Math.abs(l - v) < stepY * 0.35)) ticksY.push(Math.round(v * 100) / 100);
    // Zeitachse: Marken an runden Zeiten (Ortszeit), auf dem Handy weniger
    const stepX = (WT_STEPS.find((m) => (t1 - t0) / (m * 60000) <= (narrow ? 4 : 7)) || WT_STEPS[WT_STEPS.length - 1]) * 60000;
    // Über den Kalender gezählt (PVIEW-5): mit der Verschiebung von t0 lagen die Marken nach der Zeitumstellung eine Stunde daneben
    const ticksX = localTicks(t0, t1, stepX).filter((at) => Number(px(at)) > (L / W) * 100 + 5 && Number(px(at)) < (narrow ? 88 : 95)); // am Handy ragte "09:10 PM" sonst rechts hinaus
    const days = stepX >= 86400000;
    const tick = (at) => {
      const dt = new Date(at);
      return days ? `${dt.toLocaleDateString(lang, { weekday: "short" }).replace(".", "")} ${dt.getDate()}.` : dt.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" });
    };
    // Beginn und Ende des Vorfalls stehen mit ihrer Uhrzeit auf der Zeitachse (statt sie zwischen den runden Zeiten schätzen zu müssen); eine
    // runde Zeit dicht daneben fällt weg, zwei dichte Marken rücken auseinander
    const startAt = new Date(w.start).getTime(), endAt = w.end ? new Date(w.end).getTime() : null;
    const pMax = narrow ? 87 : 95;
    const changes = segs.filter((g) => g.at !== null && g.at >= t0 && g.at <= t1).map((g) => [g.at, "chg"]);
    // `p` ist die Lage, bis gemessen ist; `wtLayout` legt die Pillen danach an ihre Linie (`at`) und auseinander (seit 1.159.1)
    const marks = [[startAt, "start"], ...(endAt !== null ? [[endAt, "end"]] : []), ...changes].filter(([at]) => at >= t0 && at <= t1).map(([at, kind]) => ({ at, kind, p: Math.min(Math.max(Number(px(at)), 0), pMax) })); // links hat die Marke Platz im Rand der Werteachse
    const gap = narrow ? 15 : 8;
    for (let i = ticksX.length - 1; i >= 0; i--) if (marks.some((m) => Math.abs(Number(px(m.at)) - Number(px(ticksX[i]))) < gap)) ticksX.splice(i, 1);
    // Pufferzone zwischen Grenze und "In Ordnung" (leicht getönt): dort bleibt die Regel ausgelöst
    const buffers = segs.flatMap((g) => (!g.oks.length ? [] : g.side === "outside" ? [[y(g.limits[0]), y(g.oks[0])], [y(g.oks[1]), y(g.limits[1])]] : [[y(g.limits[0]), y(g.oks[0])]]).map(([a, b]) => [a, b, g]));
    const sx = (g) => [x(g.from), x(g.to)];
    const id = `wt${String(w.id).replace(/[^a-z0-9]/gi, "")}${range}`;
    // Die Linie ist orange, solange ein Vorfall läuft (auch in der Pufferzone), sonst grau
    const spans = [];
    // Vorfälle desselben Sensors im Zeitraum als Band; dieser kräftiger und mit der Linie seines Beginns
    const bands = this.watch().filter((o) => o.entry_id === w.entry_id && o.entity_id === w.entity_id && o.kind === "value").map((o) => {
      const a = new Date(o.start).getTime(), b = o.end ? new Date(o.end).getTime() : Date.now();
      if (!(a < t1 && b > t0)) return "";
      const own = o.id === w.id;
      spans.push([x(a), Math.max(x(a) + 1, x(b))]);
      return `<rect class="ag-wt-band ${own ? "own" : ""}" x="${x(a).toFixed(1)}" y="${T}" width="${Math.max(2.5, x(b) - x(a)).toFixed(1)}" height="${H - T - B}"/>`;
    }).join("");
    const label = this._t("wtChartLabel", { sensor: this._watchSensor(w) });
    const svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(label)}">
      <defs><clipPath id="${id}o">${spans.map(([a, b]) => `<rect x="${a.toFixed(1)}" y="0" width="${(b - a).toFixed(1)}" height="${H}"/>`).join("")}</clipPath></defs>
      ${buffers.map(([a, b, g]) => `<rect class="ag-wt-buf" x="${sx(g)[0].toFixed(1)}" y="${Math.min(a, b).toFixed(1)}" width="${(sx(g)[1] - sx(g)[0]).toFixed(1)}" height="${Math.abs(b - a).toFixed(1)}"/>`).join("")}${bands}
      ${ticksY.map((v) => `<line class="ag-wt-grid" x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/>`).join("")}
      ${ticksX.map((at) => `<line class="ag-wt-grid" x1="${x(at).toFixed(1)}" x2="${x(at).toFixed(1)}" y1="${H - B}" y2="${H - B + 5}"/>`).join("")}
      ${segs.map((g, i) => g.limits.map((l) => `<line class="ag-wt-limit" data-seg="${i}" x1="${sx(g)[0].toFixed(1)}" x2="${sx(g)[1].toFixed(1)}" y1="${y(l).toFixed(1)}" y2="${y(l).toFixed(1)}"/>`).join("")).join("")}
      ${segs.map((g, i) => g.oks.map((l) => `<line class="ag-wt-ok" data-seg="${i}" x1="${sx(g)[0].toFixed(1)}" x2="${sx(g)[1].toFixed(1)}" y1="${y(l).toFixed(1)}" y2="${y(l).toFixed(1)}"/>`).join("")).join("")}
      <path class="ag-wt-line" d="${d}"/>${spans.length ? `<path class="ag-wt-line out" clip-path="url(#${id}o)" d="${d}"/>` : ""}
      ${marks.map((m) => `<line class="ag-wt-edge ${m.kind}" x1="${x(m.at).toFixed(1)}" x2="${x(m.at).toFixed(1)}" y1="${T - 6}" y2="${H - B + 5}"/>`).join("")}</svg>`;
    const start = startAt;
    const flagText = w.end ? this._t("wtFlagEnded", { from: tick(start), to: tick(new Date(w.end).getTime()) }) : this._t("wtFlagSince", { time: days ? this._day(w.start) : tick(start) });
    const flagAt = Number(px(Math.max(start, t0)));
    const flagCss = flagAt > 55 ? "right:8px" : `left:${(flagAt + 1).toFixed(2)}%`;
    const pill = limits.length ? this._t(side === "outside" ? "wtLimitOutside" : side === "below" ? "wtLimitBelow" : "wtLimitAbove", { a: this._num(limits[0], w.unit), b: this._num(limits[1], w.unit) }) : "";
    const pillAt = side === "below" ? limits[0] : limits[limits.length - 1];
    // Schild der Linie "In Ordnung"; liegt sie dicht an der Grenze, weichen die Schilder nach oben und unten aus (`wtLayout`, seit 1.159.1)
    const okAt = oks.length ? (side === "above" ? oks[0] : oks[oks.length - 1]) : 0;
    const okPill = !oks.length ? "" : this._t(side === "outside" ? "wtOkInside" : side === "below" ? "wtOkAbove" : "wtOkBelow", { a: this._num(oks[0], w.unit), b: this._num(oks[1], w.unit) });
    // Ein Wert direkt auf der Zeitachse trägt keine Beschriftung (1.155.0): sie läge unter der Uhrzeit des Beginns; die Hilfslinie bleibt.
    // `data-at` ist die Lage der Linie in Prozent; danach misst und verschiebt `wtLayout`
    const yLab = (v, cls) => `<span class="ag-wt-lab y${cls}" data-at="${py(v)}" style="top:${py(v)}%">${esc(this._num(v, w.unit))}</span>`;
    const yLabels = ticksY.filter((v) => y(v) < H - B - 12).map((v) => yLab(v, "")).join("") + allLimits.map((l) => yLab(l, " lim")).join("") + allOks.map((l) => yLab(l, " okl")).join("");
    const labels = ticksX.map((at) => `<span class="ag-wt-lab x" style="left:${px(at)}%">${esc(tick(at))}</span>`).join("")
      + marks.map((m) => `<span class="ag-wt-tick ${m.kind}" data-at="${px(m.at)}" data-p="${m.p.toFixed(2)}%" style="left:${m.p.toFixed(2)}%"${m.kind === "chg" ? ` title="${t("wtLimitChanged", { time: tick(m.at) })}" aria-label="${t("wtLimitChanged", { time: tick(m.at) })}"` : ""}>${esc(tick(m.at))}</span>`).join("")
      + (pill ? `<span class="ag-wt-pill" data-at="${py(pillAt)}" style="top:${py(pillAt)}%">${esc(pill)}</span>` : "")
      + (okPill ? `<span class="ag-wt-pill okl" data-at="${py(okAt)}" style="top:${py(okAt)}%">${esc(okPill)}</span>` : "")
      + `<span class="ag-wt-flag" data-css="${flagCss}" style="${flagCss}">${esc(flagText)}</span>`;
    return `<div class="ag-wt-plot" data-pts="${pts.length}" data-side="${side}" data-ok="${oks.join("|")}" data-segs="${segs.length}">${yLabels}<div class="ag-wt-area">${svg}${labels}</div></div>`;
  }

  // Verlauf zum Vergleich holen (auf Abruf). Der Reiter wechselt sofort; eine Antwort für einen inzwischen verlassenen Zeitraum bleibt nur gemerkt
  async _watchHist(w, range) {
    const key = `${w.entry_id}|${w.id}|${range}`;
    const had = this.wtHist.get(key);
    if (this.wtBusy.has(key) || (had && Date.now() - had.at < (w.end ? WT_KEEP_ENDED : WT_KEEP_RUNNING))) return;
    this.wtBusy.add(key);
    this.render(); // sofort: der Reiter ist gewählt, die bisherige Grafik gedimmt, darüber die Ladeanzeige
    try {
      const res = await this.host._hass.callWS({ type: "alarmageddon/incident_history", entry_id: w.entry_id, incident: w.id, hours: range });
      const points = (res?.points || []).map(([at, v]) => [new Date(at).getTime(), Number(v)]).filter(([at, v]) => Number.isFinite(at) && Number.isFinite(v));
      this.wtHist.set(key, { at: Date.now(), start: new Date(res.start).getTime(), end: new Date(res.end).getTime(), points });
    } catch (_err) {
      // Ohne Verlauf (auch: Verbindung kurz weg) steht ein Hinweis da; der nächste Tipp auf den Reiter fragt wieder
      this.wtHist.set(key, { at: 0, failed: true, points: [] });
    } finally {
      this.wtBusy.delete(key);
      this.render();
    }
  }

  _watchSensor(w) {
    return w.entity_id && this.host._sensor(w.entity_id)?.name ? this.host._name(w.entity_id) : w.sensor || w.entity_id || "–";
  }

  _watchCard(w, expanded) {
    const t = (k, v) => esc(this._t(k, v));
    const open = !w.end;
    const end = open ? Date.now() : new Date(w.end).getTime();
    const dur = this._dur(end - new Date(w.start).getTime());
    const tag = open ? `<span class="ag-tag warn">${t("logRunning")}</span>` : `<span class="ag-tag ${w.reason === "ok" ? "ok" : "none"}">${t(w.reason === "ok" ? "wtEndedOk" : "wtEndedOther")}</span>`;
    const dot = w.seen === false ? `<i class="ag-unread-dot ag-wt-dot" role="img" aria-label="${t("wtUnread")}" title="${t("wtUnread")}"></i>` : "";
    const value = (text) => (text === "" || text === null || text === undefined ? "–" : `${text}${w.kind === "value" && w.unit ? ` ${w.unit}` : ""}`);
    const fact = (label, text) => `<div class="ag-wt-fact"><span class="ag-t2">${t(label)}</span><b>${esc(text)}</b></div>`;
    // Die geltende Grenze; wurde sie während des Vorfalls geändert (1.156.0), dahinter klein die Uhrzeit der letzten Änderung
    const lastChange = this._watchHistory(w).slice(-1)[0];
    const changedAt = lastChange ? new Date(lastChange.at).toLocaleTimeString(this.host._locale, { hour: "2-digit", minute: "2-digit" }) : "";
    const limitFact = `<div class="ag-wt-fact"><span class="ag-t2">${t("wtLimit")}</span><b>${esc(value(w.limit))}${changedAt ? ` <span class="ag-wt-chg">${t("wtLimitChangedAt", { time: changedAt })}</span>` : ""}</b></div>`;
    const facts = [
      fact("wtStart", `${this._day(w.start)}`), fact("wtEnd", open ? this._t("logRunning") : this._day(w.end)), fact("wtDuration", dur),
      fact("wtSensor", this._watchSensor(w)), limitFact, fact("wtValueStart", value(w.value)),
      ...(w.kind === "value" ? [fact("wtHigh", this._num(w.high, w.unit)), fact("wtLow", this._num(w.low, w.unit))] : []),
      ...(open ? [] : [fact("wtValueEnd", value(w.value_end))]),
    ].join("");
    const unread = w.seen === false;
    const foot = `<div class="ag-inc-foot">${this._seenHtml("wt-seen", w.id, w.entry_id, unread)}
      ${w.entity_id && this.host._sensor(w.entity_id)?.name ? `<button class="ag-btn" data-act="more" data-entity="${esc(w.entity_id)}">${ic("chartBox", 18)}${t("wtOpenSensor")}</button>` : ""}
      ${open ? "" : `<button class="ag-btn ag-inc-del" data-log="wt-delete" data-id="${esc(w.id)}" data-entry="${esc(w.entry_id)}">${ic("trash", 18)}${t("wtDelete")}</button>`}</div>`;
    return `<div class="ag-card ag-inc ag-wt ${expanded ? "open" : ""} ${this.flashWatch === w.id ? "ag-flash" : ""}" data-wt="${esc(w.id)}">
      <button class="ag-inc-head" data-log="wt-toggle" data-id="${esc(w.id)}" aria-expanded="${expanded}">
        <span class="ag-wf-icon ag-wt-icon">${ic("eye", 20)}</span>
        <span class="ag-inc-text"><b>${dot}${esc(w.rule || "?")} · ${esc(this._day(w.start))}</b>
          <span class="ag-t2 ag-small">${txt(w.system)} · ${esc(this._watchSensor(w))} · ${esc(dur)}</span></span>
        ${tag}<span class="ag-cbtn ag-inc-arrow">${ic("chevRight", 16)}</span></button>
      ${expanded ? `<div class="ag-inc-body"><div class="ag-wt-facts">${facts}</div>${this._watchChart(w)}${foot}</div>` : ""}</div>`;
  }

  _setWatchSeen(entryId, id, seen) {
    for (const sys of this.systems || []) {
      if (sys.entry_id !== entryId) continue;
      const own = (sys.incidents || []).find((w) => w.id === id);
      for (const w of sys.incidents || []) if (seen ? own && String(w.start) <= String(own.start) : w.id === id) w.seen = seen;
    }
  }

  async toggleWatchSeen(entryId, id, force) {
    const w = this.watch().find((x) => x.id === id);
    if (!w || !entryId) return;
    const seen = force === undefined ? w.seen === false : force;
    if (!(await this.host._markWatchSeen(entryId, id, seen))) return;
    this._setWatchSeen(entryId, id, seen);
    this.rev = null;
    this.render();
    this.load();
  }

  async deleteWatch(entryId, id) {
    const h = this.host;
    const w = this.watch().find((x) => x.id === id);
    if (!w || this.deleting) return;
    if (!(await h._confirm(this._t("wtDeleteTitle"), this._t("wtDeleteText", { rule: w.rule || "?", time: this._day(w.start) }), this._t("deleteOk"), true))) return;
    this.deleting = true;
    try {
      await h._hass.callWS({ type: "alarmageddon/delete_incident", entry_id: entryId, incident: id });
      this.watchOpen.delete(id);
      this.rev = null;
      await this.load();
      // Der orange Kreis im Kopf folgt dem, was noch ungelesen ist (der gelöschte Vorfall war es vielleicht)
      const sys = (h._data?.systems || []).find((x) => x.entry_id === entryId);
      const left = ((this.systems || []).find((x) => x.entry_id === entryId)?.incidents || []).filter((x) => x.seen === false).sort((a, b) => String(b.start).localeCompare(String(a.start)))[0];
      if (sys) sys.incident_unseen = left ? { id: left.id, running: !left.end } : null;
      h._fillHeadSys();
    } catch (err) {
      h._toast(this._t("errGeneric", { message: errText(err) }));
    } finally {
      this.deleting = false;
    }
  }

  events() {
    const [lo, hi] = this.window(); // einmal für alle, nicht je Ereignis (Review PERF-17)
    const inside = (t) => {
      const ms = new Date(t).getTime();
      return (lo === null || ms >= lo) && (hi === null || ms < hi);
    };
    return this._sys()
      .flatMap((s) => (s.events || []).filter((e) => inside(e.t)).map((e) => ({ ...e, system: s.title })))
      .sort((a, b) => String(b.t).localeCompare(String(a.t)));
  }

  // ----- Hilfen -----

  _clock(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString(this.host._locale, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  }

  _day(iso) {
    return this.host._fmtTime(iso);
  }

  _dur(ms) {
    const s = Math.max(0, Math.round(ms / 1000));
    if (s < 60) return this._t("durS", { n: s });
    const m = Math.floor(s / 60);
    if (m < 60) return s % 60 ? `${m} min ${s % 60} s` : this._t("durMin", { n: m });
    return `${Math.floor(m / 60)} h ${m % 60} min`;
  }

  _icon(entity) {
    const dc = this.host._state(entity)?.attributes?.device_class || this.host._sensor(entity).device_class;
    return (DC[dc] || ["sensor"])[0];
  }

  // Welcher Ton lief (2.46.0): Art und Klang, etwa "Voralarm (Warnung)". Vorher hiess im Protokoll jeder Ton "Alarmton", auch der leise Voralarm
  _toneName(e) {
    const kind = this._t(TONE_KEY[e.step]);
    if (isCustom(e.sound) && !customName(this.host, e.sound)) return `${kind} · ${this._t("customMissing")}`;
    const sound = isCustom(e.sound) ? customName(this.host, e.sound) : SOUND_KEY[e.sound] ? this._t(SOUND_KEY[e.sound]) : "";
    return sound ? `${kind} (${sound})` : kind;
  }

  _text(e, record) {
    const sensor = e.sensor ? this.host._name(e.sensor) : "";
    if (e.kind === "sensor") return this._t(e.to === "on" ? "logSensorOn" : e.to === "off" ? "logSensorOff" : "logSensorGone", { sensor });
    if (e.kind === "restart") return this._t("logRestart");
    if (e.kind === "camera") return `${this._t("logCamera")}: ${this._cameraText(e)}`;
    if (e.kind === "notified") return this._t("logNotified", { type: this._t(`ntT_${e.type}`) });
    if (e.kind === "step_failed") {
      // Eingriff des Wächters (Server: workflow.py): Start, Vorbereitung, Ablauf oder ein Schritt hat zu lange gedauert
      if (e.reason === "watchdog") return this._t({ start: "logWatchdogStart", prepare: "logWatchdogPrepare", flow: "logWatchdogFlow" }[e.action] || "logWatchdogStep", { action: e.action || "?" });
      return this._t(e.reason === "timeout" ? "logStepTimeout" : "logStepError", { action: e.action || "?" });
    }
    if (e.kind === "step") {
      const targets = (e.targets || []).map((id) => this.host._name(id)).join(", ");
      const test = e.test ? ` (${this._t("logTest")})` : "";
      if (e.step === "notify") return this._t("logStepNotify") + test;
      if (e.step === "healthcheck") return this._t("logStepHealthcheck") + test;
      if (e.step === "camera") return `${this._t("logStepCamera")}${test}: ${this._cameraStep(e)}`;
      if (e.step === "acknowledge") return this._t("logStepAck") + test;
      if (e.step === "wait") return this._t("logStepWait", { seconds: fmtDur(e.seconds) }) + test;
      if (e.step === "group") return this._t(e.mode === "until_disarmed" ? "logStepGroupUntil" : e.mode === "duration" ? "logStepGroupDuration" : "logStepGroupCount", { steps: e.steps ?? 0, n: e.count ?? 1, seconds: fmtDur(e.seconds ?? 0) }) + test;
      if (TONE_KEY[e.step]) return this._t("logStepSound", { tone: this._toneName(e), targets }) + test;
      if (e.blink) return this._t("logStepBlink", { targets: targets || "–" }) + test;
      return this._t("logStepAction", { action: e.action || "?", targets: targets || "–" }) + test;
    }
    // Zustandseinträge wie im Ereignisprotokoll formulieren (dort ohne "kind", damit die Person erscheint)
    return this.host._eventText(e.kind === "state" ? { ...e, kind: undefined, mode: record.mode } : { ...e, mode: record.mode });
  }

  _tone(e) {
    if (e.kind === "sensor") return e.to === "on" ? "err" : e.to === "off" ? "none" : "warn";
    if (e.kind === "state") return STATE_COLOR[e.state] || "none";
    if (e.kind === "sensor_offline" || e.kind === "sensor_open_armed") return "warn";
    if (e.kind === "step_failed") return "warn";
    if (e.kind === "camera") return "cam";
    if (e.kind === "step" || e.kind === "notified") return "info";
    return STATE_COLOR[e.kind] || "none";
  }

  // ----- Zeitachse -----

  // Die Phasen des Alarms der Reihe nach: { phase, start, end, state, entries }. Ein Zustandswechsel beginnt eine Phase und ist ihr Titel, kein eigener
  // Eintrag; was vor dem ersten Wechsel steht (der auslösende Sensor), gehört zur ersten Phase. Die letzte ist bei einem beendeten Alarm sein Ende.
  _phases(record) {
    const list = [];
    const early = [];
    for (const e of record.entries || []) {
      if (e.kind === "state") {
        if (list.length) list.at(-1).end = e.t;
        list.push({ phase: STATE_PHASE[e.state] || "after", start: list.length ? e.t : record.start, end: null, state: e, entries: list.length ? [] : [...early] });
      } else (list.at(-1)?.entries || early).push(e);
    }
    if (!list.length && early.length) list.push({ phase: "main", start: record.start, end: null, state: null, entries: early });
    // Ohne festgehaltenen letzten Wechsel (ältere oder fremde Aufzeichnung) endet der Alarm trotzdem sichtbar
    if (record.end && list.length && ["entry", "main"].includes(list.at(-1).phase)) {
      list.at(-1).end = record.end;
      list.push({ phase: record.reason ? "after" : "disarmed", start: record.end, end: null, state: null, entries: [] });
    }
    return list;
  }

  // Gab es einen Alarm, oder wurde schon in der Eingangsverzögerung deaktiviert? Ohne Zustandswechsel ist es nicht bekannt: dann gilt "Alarm"
  _wasAlarm(record) {
    const states = (record.entries || []).filter((e) => e.kind === "state");
    return !states.length || states.some((e) => e.state === "triggered");
  }

  _endText(record) {
    const by = record.ended_by;
    if (record.reason === "acknowledged") return by ? this._t("logAcknowledgedBy", { name: by }) : this._t("logAcknowledged");
    if (record.reason) return this._t("logEnded");
    return by ? this._t("logDisarmedBy", { name: by }) : this._t("evDisarmed");
  }

  // Zeitachse: oben das Band der Phasen, darunter je Sensor eine Bahn; die Farbe der Phase liegt auch hinter den Bahnen
  _chart(record, phases) {
    const entries = record.entries || [];
    const t0 = new Date(record.start).getTime();
    const open = !record.end;
    const t1 = Math.max(open ? Date.now() : new Date(record.end).getTime(), t0 + 10000);
    const span = t1 - t0;
    const pos = (iso) => Math.min(100, Math.max(0, ((new Date(iso).getTime() - t0) / span) * 100));
    const lanes = new Map();
    for (const e of entries) {
      if (e.kind !== "sensor") continue;
      if (!lanes.has(e.sensor)) lanes.set(e.sensor, []);
      lanes.get(e.sensor).push(e);
    }
    const bars = (list) => {
      const out = [];
      let from = list[0].to === "on" ? null : record.start; // erster Eintrag "aus": war schon vorher offen
      for (const e of list) {
        if (e.to === "on" && from == null) from = e.t;
        else if (e.to === "off" && from != null) {
          out.push([from, e.t, false, !out.length && list[0].to !== "on"]);
          from = null;
        } else if (e.to === "gone") out.push([e.t, e.t, true]);
      }
      if (from != null) out.push([from, open ? new Date(t1).toISOString() : record.end, false, !out.length && list[0].to !== "on"]);
      return out;
    };
    const parts = phases.filter((p) => p.phase === "entry" || p.phase === "main").map((p) => {
      const left = pos(p.start);
      return { ...p, left, width: Math.max(0, (p.end ? pos(p.end) : 100) - left) };
    });
    const place = (p) => `left:${p.left}%;width:${p.width}%`;
    // Symbol, Name und Dauer stehen nur, soweit sie ganz hineinpassen (die Zeile bricht um, der Rest ist verdeckt; das leere <i> hält die erste Zeile); der volle Text steht im Tooltip
    const band = parts.map((p) => {
      const name = this._t(`zone_${p.phase}`);
      const time = this._dur((p.end ? new Date(p.end).getTime() : t1) - new Date(p.start).getTime());
      return `<span class="ag-lg-ph ag-wf-${p.phase}" style="${place(p)}" title="${esc(name)} · ${esc(time)}"><i></i>${ic(PHASE_ICON[p.phase], 15)}<b>${esc(name)}</b><b>· ${esc(time)}</b></span>`;
    }).join("");
    const back = parts.map((p) => `<i class="ag-lg-back ag-wf-${p.phase}" style="${place(p)}"></i>`).join("");
    const marks = entries.filter((e) => e.kind === "restart").map((e) =>
      `<i class="ag-lg-mark" style="left:${pos(e.t)}%" title="${esc(this._clock(e.t))} · ${esc(this._text(e, record))}"></i>`).join("");
    const narrow = this.host.hasAttribute("narrow");
    // Am Handy ab einer Minute kurz ("+1:50", "+1:02:05"): "+1 min 50 s" fände neben einem Balken kaum je Platz
    const short = (ms) => {
      const s = Math.round(ms / 1000);
      const two = (n) => String(n).padStart(2, "0");
      return s < 3600 ? `${Math.floor(s / 60)}:${two(s % 60)}` : `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
    };
    const rows = [...lanes].map(([sensor, list]) => {
      // Abstand zum Beginn am Balken (2.47.0, Wunsch des Nutzers 2026-12-31), wie in der Liste. Er steht im Balken; ist dieser zu kurz (CSS, Container-Abfrage),
      // rechts daneben, sonst links, und nur, wo der Nachbarbalken Platz lässt. War der Sensor schon vor dem Beginn offen, gibt es keinen Zeitpunkt
      const all = bars(list).map(([a, b, gone, before]) => ({ a, gone, before, left: pos(a), width: Math.max(pos(b) - pos(a), 1.2) }));
      let taken = 0; // bis hier ist die Bahn links belegt, in Prozent
      const spans = all.map((s, i) => {
        const off = new Date(s.a).getTime() - t0;
        const label = s.before ? "" : off < 1000 ? this._t("logStart") : `+${narrow && off >= 59500 ? short(off) : this._dur(off)}`;
        const end = s.left + s.width;
        const need = ((label.length * 7 + 10) / (narrow ? 200 : 600)) * 100;
        const side = (all[i + 1]?.left ?? 100) - end >= need ? "after" : s.left - taken >= need ? "before" : "none";
        taken = side === "after" ? end + need : end;
        return `<i class="ag-lg-bar ${s.gone ? "gone" : ""}" style="left:${s.left}%;width:${s.width}%" title="${esc(this._clock(s.a))}${label ? ` · ${esc(label)}` : ""}">${label ? `<b class="${side} ${label.length > 6 ? "long" : ""}">${esc(label)}</b>` : ""}</i>`;
      }).join("");
      return `<div class="ag-lg-row"><div class="ag-lg-name"><span class="ag-mini">${ic(this._icon(sensor), 14)}</span><span>${esc(this.host._name(sensor))}</span></div><div class="ag-lg-plot">${back}${marks}${spans}</div></div>`;
    }).join("");
    const axis = [0, 50, 100].map((p) => `<span style="left:${p}%">${esc(this._clock(new Date(t0 + (span * p) / 100).toISOString()))}</span>`).join("");
    return `<div class="ag-lg" role="img" aria-label="${esc(this._t("logChart"))}">
      <div class="ag-lg-phrow"><div class="ag-lg-name ag-t2">${esc(this._t("logPhase"))}</div><div class="ag-lg-band">${band}</div></div>
      ${rows || `<div class="ag-t2 ag-small">${txt(this._t("logNoSensors"))}</div>`}
      <div class="ag-lg-row ag-lg-axisrow"><div class="ag-lg-name"></div><div class="ag-lg-axis">${axis}</div></div></div>`;
  }

  // Ansprechen und Ruhe eines Sensors sind ein Eintrag mit seiner Dauer (2.46.0): je Eintrag "an" das passende Ende. Ohne Ende gilt "bis zum Ende"
  // nur, wenn die Aufzeichnung vollständig ist und der Sensor nicht dazwischen ausfiel. Rückgabe: Eintrag "an" -> Text, und die verbrauchten "aus"
  _spans(record) {
    const text = new Map();
    const used = new Set();
    const on = new Map();
    const say = (e, end) => {
      const kind = OPENINGS.has(this.host._state(e.sensor)?.attributes?.device_class || this.host._sensor(e.sensor)?.device_class) ? "logOpen" : "logOn";
      text.set(e, end ? this._t(`${kind}For`, { time: this._dur(Math.max(1000, new Date(end.t).getTime() - new Date(e.t).getTime())) })
        : this._t(record.end && !record.truncated && !on.get(e.sensor)?.gone ? `${kind}End` : `${kind}Now`));
    };
    for (const e of record.entries || []) {
      if (e.kind !== "sensor") continue;
      const cur = on.get(e.sensor);
      if (e.to === "on" && !cur) on.set(e.sensor, { e });
      else if (e.to === "gone" && cur) cur.gone = true;
      else if (e.to === "off" && cur) {
        say(cur.e, e);
        used.add(e);
        on.delete(e.sensor);
      }
    }
    for (const { e } of on.values()) say(e, null);
    return { text, used };
  }

  // Titel, zweite Zeile und Symbol eines Eintrags
  _parts(e, record, spans) {
    if (e.kind === "sensor") {
      const icon = this._icon(e.sensor);
      return spans.has(e) ? { title: this.host._name(e.sensor), sub: spans.get(e), icon } : { title: this._text(e, record), icon };
    }
    if (e.kind === "camera") return { title: this._t("logCamera"), sub: this._cameraText(e), icon: "img" };
    if (e.kind === "notified") return { title: this._t("logSent"), sub: this._t(`ntT_${e.type}`), icon: "bell" };
    if (e.kind === "step") {
      const names = (e.targets || []).map((id) => this.host._name(id)).join(", ") || "–";
      const test = e.test ? ` (${this._t("logTest")})` : "";
      if (TONE_KEY[e.step]) return { title: this._toneName(e) + test, sub: names, icon: "speaker" };
      if (e.step === "action") return { title: (e.blink ? this._t("actBlink") : serviceLabel(e.action) ? this._t(serviceLabel(e.action)) : e.action || "?") + test, sub: names, icon: e.blink ? "flash" : "power" };
      if (e.step === "camera") return { title: this._t("stepCamera") + test, sub: this._cameraStep(e), icon: "imgs" };
      return { title: this._text(e, record), icon: { notify: "bell", healthcheck: "heartPulse", wait: "timer", group: "repeat", acknowledge: "check" }[e.step] || "power" };
    }
    return { title: this._text(e, record), icon: e.kind === "restart" ? "refresh" : "alert" };
  }

  // Bilder mehrerer Kameras, die zusammen hinausgingen, sind ein Eintrag: "Eingang und Flur, je 3 Bilder" (2.48.0)
  _joinCameras(entries) {
    const out = [];
    for (const e of entries) {
      const first = e.kind === "camera" && out.find((o) => o.kind === "camera" && o.images === e.images && Math.abs(new Date(e.t).getTime() - new Date(o.t).getTime()) < 15000);
      if (!first) out.push(e);
      else out[out.indexOf(first)] = { ...first, names: [...(first.names || [this._cameraName(first)]), this._cameraName(e)] };
    }
    return out;
  }

  // Was die Aktion "Kamerabilder ans Handy" verlangte; im Test hat kein Sensor ausgelöst, dort nimmt sie ohne Auswahl alle Kameras
  _cameraStep(e) {
    return cameraText(this.host, e, e.test ? "armed" : STEP_PHASE[e.phase] || "main");
  }

  _cameraName(e) {
    return String(this.host.cameras.nameThen(e.camera, e.name));
  }

  _cameraText(e) {
    const names = new Intl.ListFormat(this.host._locale, { type: "conjunction" }).format(e.names || [this._cameraName(e)]);
    return this._t(e.names ? "logCameraEach" : "logCameraOne", { names, images: this.host.cameras._n("camImages", e.images) });
  }

  // Der Ablauf in Spalten, eine je Phase (am Handy untereinander)
  _sequence(record, phases) {
    const t0 = new Date(record.start).getTime();
    const { text, used } = this._spans(record);
    const item = (e, phase) => {
      const off = new Date(e.t).getTime() - t0;
      const p = this._parts(e, record, text);
      const other = e.kind === "step" && STEP_PHASE[e.phase] && STEP_PHASE[e.phase] !== phase ? STEP_PHASE[e.phase] : "";
      return `<li class="ag-seq-item ${this._tone(e)}"><span class="ag-mini">${ic(p.icon, 16)}</span>
        <div class="ag-seq-text"><b>${esc(p.title)}</b>${p.sub ? `<small>${esc(p.sub)}</small>` : ""}${other ? `<span class="ag-zone ag-wf-${other}">${esc(this._t(`zone_${other}`))}</span>` : ""}</div>
        <time>${esc(this._clock(e.t))}<small>${off > 0 ? `+${esc(this._dur(off))}` : esc(this._t("logStart"))}</small></time></li>`;
    };
    const cols = phases.map((p, i) => {
      const running = p.phase === "entry" || p.phase === "main";
      const time = running ? this._dur((p.end ? new Date(p.end).getTime() : Date.now()) - new Date(p.start).getTime()) : "";
      // Ein anderer Sensor als der erste, oder von Hand: das steht sonst nirgends
      const cause = p.phase !== "main" || !p.state ? "" : !p.state.sensor ? this._t("evTriggeredManual") : p.state.sensor !== record.sensor ? this.host._name(p.state.sensor) : "";
      const sub = running
        ? [p.phase === "entry" ? this._t("logPhaseEntry") : cause, this._t(p.end ? "logPhaseTook" : "logPhaseSince", { time })].filter(Boolean).join(" · ")
        : this._t(this._wasAlarm(record) ? "logEndAlarm" : "logEndEarly");
      const title = running || i < phases.length - 1 ? this._t(`zone_${p.phase}`) : this._endText(record);
      const list = this._joinCameras(p.entries.filter((e) => !used.has(e))).map((e) => item(e, p.phase)).join("");
      return `<section class="ag-seq-ph ag-wf-${p.phase}" data-phase="${p.phase}"><div class="ag-seq-h">${ic(PHASE_ICON[p.phase], 20)}<div><b>${esc(title)}</b><small>${esc(sub)}</small></div><time>${esc(this._clock(p.start))}</time></div>
        ${list ? `<ol class="ag-seq">${list}</ol>` : ""}</section>`;
    }).join("");
    return `<div class="ag-seq-cols">${cols}</div>${record.truncated ? `<div class="ag-t2 ag-small ag-seq-cut">${txt(this._t("logTruncated"))}</div>` : ""}`;
  }

  // Was ohne Zutun aufgeklappt ist (1.17.9): beendete Alarme sind zu, auch der neueste (Vorgabe des Nutzers). Offen ist nur
  // ein laufender Alarm (dort zählt, was gerade passiert) und der neueste nach einem Tipp auf die Alarmmeldung.
  _initialOpen(incidents) {
    const first = incidents[0];
    return new Set(first && (!first.end || this.expandFirst) ? [first.id] : []);
  }

  // Der Kopf sagt, was war (2.46.0): ein Alarm, oder kein Alarm, weil schon in der Eingangsverzögerung deaktiviert wurde
  _card(record, expanded) {
    const open = !record.end;
    const alarm = this._wasAlarm(record);
    const title = this._t(alarm ? "zone_main" : open ? "zone_entry" : record.reason ? "logNoAlarm" : "logNoAlarmInTime");
    const first = record.sensor ? this.host._name(record.sensor) : this._t("evTriggeredManual");
    const end = open ? new Date().getTime() : new Date(record.end).getTime();
    const tag = open
      ? `<span class="ag-tag ${alarm ? "err" : "warn"}">${esc(this._t("logRunning"))}</span>`
      : `<span class="ag-tag ok">${esc(this._endText(record))}</span>`;
    // Ungelesen (Wunsch des Nutzers): fetter roter Punkt vor dem Titel, er pulsiert langsam
    const dot = record.seen === false ? `<i class="ag-unread-dot" role="img" aria-label="${esc(this._t("logUnread"))}" title="${esc(this._t("logUnread"))}"></i>` : "";
    const system = this.host._systems().length > 1 ? `${record.system} · ` : "";
    const phases = expanded ? this._phases(record) : [];
    return `<div class="ag-card ag-inc ${expanded ? "open" : ""}" data-alarm="${alarm}">
      <button class="ag-inc-head" data-log="toggle" data-id="${esc(record.id)}" aria-expanded="${expanded}">
        <span class="ag-wf-icon k-notify ${alarm ? "" : "ag-inc-early"}">${ic(alarm ? "alert" : "timer", 20)}</span>
        <span class="ag-inc-text"><b>${dot}${esc(title)}</b>
          <span class="ag-t2 ag-small">${txt(system + this._day(record.start))} · ${txt(this._t("logFirst", { sensor: first }))} · ${esc(this._dur(end - new Date(record.start).getTime()))}</span></span>
        <span class="ag-inc-tags">${record.images ? `<span class="ag-tag cam" title="${esc(record.films ? this._t("camImagesTitle") : this.host.cameras._n("camImagesN", record.images))}">${ic(record.films ? "pastVision" : "imgs", 14)}${esc(record.films ? this._t("camFilmTag") : record.images)}</span>` : ""}${tag}</span><span class="ag-cbtn ag-inc-arrow">${ic("chevRight", 16)}</span></button>
      ${expanded ? `<div class="ag-inc-body">${this._chart(record, phases)}${this.host.film.slot(record)}${this._sequence(record, phases)}<div class="ag-inc-foot">${this._replayBtn(record)}${this._seenBtn(record)}${open ? "" : `<button class="ag-btn ag-inc-del" data-log="delete" data-id="${esc(record.id)}" data-entry="${esc(record.entry_id || "")}">${ic("trash", 18)}${esc(this._t("logDelete"))}</button>`}</div></div>` : ""}</div>`;
  }

  // Auf dem Plan abspielen (1.121.0, replay.js): nur, wenn der Alarm ein Abbild des Plans trägt oder es heute einen Plan gibt. Seit 2.46.0 unten links bei
  // den übrigen Knöpfen, am Handy darüber über die ganze Breite
  _replayBtn(record) {
    if (!this.host.replay?.available(record)) return "";
    return `<button class="ag-btn primary ag-inc-replay" data-log="replay" data-id="${esc(record.id)}">${ic("plan", 18)}${esc(this._t("rpBtn"))}</button>`;
  }

  // Wechsel zwischen "gelesen" und "ungelesen" (Wunsch des Nutzers 2026-11-22): Beschriftung und Symbol wechseln mit; "ungelesen" lässt den roten Kreis im Kopf als Erinnerung wieder erscheinen
  _seenBtn(record) {
    return this._seenHtml("seen", record.id, record.entry_id || "", record.seen === false);
  }

  // Am Handy stehen die Knöpfe in zwei gleich breiten Spalten (1.156.1, Entscheid des Nutzers 2026-12-06): dort der kurze Text, der lange bleibt
  // als Beschriftung für Vorlesen und Tooltip
  _seenHtml(act, id, entry, unread) {
    const long = this._t(unread ? "logMarkRead" : "logMarkUnread");
    const text = this.host.hasAttribute("narrow") ? this._t(unread ? "logMarkReadShort" : "logMarkUnreadShort") : long;
    return `<button class="ag-btn ag-inc-seen" data-log="${act}" data-id="${esc(id)}" data-entry="${esc(entry)}" data-unread="${unread}" title="${esc(long)}" aria-label="${esc(long)}">${ic(unread ? "eye" : "eyeOff", 18)}${esc(text)}</button>`;
  }

  // Der Stand im Speicher (die Karten werden aus Kopien gebaut): gelesen gilt für den Alarm und die älteren, ungelesen nur für ihn
  _setSeen(entryId, id, seen) {
    for (const sys of this.systems || []) {
      if (sys.entry_id !== entryId) continue;
      for (const r of sys.recordings || []) if (seen ? String(r.id) <= String(id) : r.id === id) r.seen = seen;
    }
  }

  async toggleSeen(entryId, id) {
    const record = this.incidents().find((r) => r.id === id);
    if (!record || !entryId) return;
    const seen = record.seen === false; // ungelesen → gelesen und umgekehrt
    if (!(await this.host._markAlarmSeen(entryId, id, seen))) return;
    this._setSeen(entryId, id, seen);
    this.rev = null; // den Stand beim nächsten Abruf neu holen
    this.render();
    this.load();
  }

  // Einen aufgezeichneten Alarm löschen (1.13.0): erst nach Rückfrage. Der laufende Alarm hat keinen Knopf (der Server lehnte es auch ab).
  async deleteAlarm(entryId, id) {
    const h = this.host;
    const record = this.incidents().find((r) => r.id === id);
    if (!record || this.deleting) return;
    const text = this._t("logDeleteText", { system: record.system, time: `${this._day(record.start)}` });
    if (!(await h._confirm(this._t("logDeleteTitle"), text, this._t("deleteOk"), true))) return;
    this.deleting = true;
    try {
      await h._hass.callWS({ type: "alarmageddon/delete_recording", entry_id: entryId, recording: id });
      this.open.delete(id);
      this.rev = null; // den ganzen Stand neu holen
      await this.load();
    } catch (err) {
      h._toast(this._t("errGeneric", { message: errText(err) }));
    } finally {
      this.deleting = false;
    }
  }

  html() {
    this._applyReveal(); // vor den Feldern: die Auswahl zeigt den Zeitraum, der gilt
    // Aufbau wie in der Konfiguration (1.13.3): unter den Hauptreitern steht an derselben Stelle die zweite Zeile mit den Reitern dieses
    // Bereichs (hier "Alarme" und "Alle Ereignisse"), erst darunter Zeitraum und Anlage. Dieselben Klassen wie dort (.ag-cfg, .ag-subs).
    return `<div class="ag-cfg ag-head ag-log-panes ${this.host.hasAttribute("narrow") ? "narrow" : ""}">${this._panesHtml()}</div><div class="ag-tools ag-log-tools"><div class="ag-log-fields">${this._toolsHtml()}</div></div><div class="ag-log-body">${this.systems ? this._body() : ""}</div>
      <div class="ag-foot ag-log-foot"><span class="ag-t2 ag-log-count"></span><span class="ag-grow"></span>
        <button class="ag-iconbtn" data-log="export-csv" title="${esc(this._t("logExportHint"))}" aria-label="${esc(this._t("logExportCsv"))}">${ic("fileOut", 22)}</button></div>`;
  }

  // Anzeige des gewählten Zeitraums mit Datum, damit klar ist, was die Liste zeigt
  _rangeText() {
    const [lo, hi] = this.window();
    if (lo === null && hi === null) return this._t(this.range === "all" ? "logRangeAllText" : "logRangePick");
    const lang = this.host._lang || "en";
    const end = hi === null ? Date.now() : hi - 1;
    const fmt = (ms, long) => new Date(ms).toLocaleDateString(lang, long ? { weekday: "long", day: "numeric", month: "long", year: "numeric" } : { day: "numeric", month: "short", year: "numeric" });
    return dayStr(new Date(lo)) === dayStr(new Date(end)) ? fmt(lo, true) : `${fmt(lo, false)} – ${fmt(end, false)}`;
  }

  _toolsHtml() {
    const opt = (k) => `<option value="${k}" ${k === this.range ? "selected" : ""}>${esc(this._t(`logRange_${k}`))}</option>`;
    const date = (key, value, label) => `<input type="date" class="ag-input ag-date" data-log="${key}" value="${esc(value)}" aria-label="${esc(label)}">`;
    const systems = this.systems || [];
    // Die Datumsfelder stehen in einer eigenen Gruppe: auf dem Handy bricht die Zeile nach der Auswahl um, "von" und "bis" stehen dann
    // gleich breit nebeneinander (vorher stand "von" schmal neben der Auswahl und "bis" breit darunter)
    const fields = this.range === "day" ? date("from", this.from, this._t("logDay"))
      : this.range === "span" ? `${date("from", this.from, this._t("logFrom"))}<span class="ag-t2">–</span>${date("to", this.to, this._t("logTo"))}` : "";
    const dates = fields ? `<div class="ag-ldates">${fields}</div>` : "";
    return `<div class="ag-lfields">
        <div class="ag-field"><span class="ag-label">${esc(this._t("logRange"))}</span>
          <div class="ag-fieldrow"><select class="ag-select" data-log="range" aria-label="${esc(this._t("logRange"))}">${RANGES.map(opt).join("")}</select>${dates}</div></div>
        ${systems.length > 1 ? `<div class="ag-field"><span class="ag-label">${esc(this._t("groupsSystem"))}</span>
          <div class="ag-fieldrow"><select class="ag-select" data-log="system" aria-label="${esc(this._t("groupsSystem"))}"><option value="all">${esc(this._t("logAllSystems"))}</option>${systems.map((x) => `<option value="${esc(x.entry_id)}" ${x.entry_id === this.system ? "selected" : ""}>${esc(x.title)}</option>`).join("")}</select></div></div>` : ""}
      </div>
      <div class="ag-lrange">${ic("calendar", 16)}<span>${esc(this._rangeText())}</span></div>`;
  }

  renderTools() {
    const el = this.host._view?.querySelector(".ag-log-fields");
    if (el) el.innerHTML = this._toolsHtml();
    this._count();
  }

  _count() {
    const el = this.host._view?.querySelector(".ag-log-count");
    if (el && this.systems) el.textContent = this._t("logCount", { events: this.events().length, alarms: this.incidents().length });
  }

  _body() {
    // Erstes Laden: dieselbe Ladeanzeige wie im ganzen Panel in einer leeren Fläche (vorher blieb der Reiter kurz leer)
    if (!this.systems && !this.error) return `<div class="ag-log-wait">${loaderHtml(this._t("loading"))}</div>`;
    // Die Fehlermeldung nur, solange es nichts zu zeigen gibt: ein gescheitertes Nachladen ersetzt nie das geladene Protokoll (1.145.0)
    if (this.error && !this.systems) return `<div class="ag-card ag-empty"><span class="ag-t2">${esc(this._t("errGeneric", { message: this.error }))}</span></div>`;
    // Drei Reiter (1.13.0, "Überwachung" seit 1.130.0): "Alarme", "Überwachung" und "Alle Ereignisse". Zu sehen ist nur der
    // gewählte: mit einem Jahr Aufbewahrung wären die Listen untereinander endlos, und die Ereignisse rutschten mit jedem Alarm weiter nach unten.
    // Zeitraum und Anlage gelten für alle. Alle Listen stehen im Dokument (die nicht gewählten sind ausgeblendet): so bleiben aufgeklappte Alarme und Filter beim Wechsel.
    this._applyReveal();
    const more = (kind, rest) => (rest > 0 ? `<button class="ag-btn ag-log-more" data-log="more" data-kind="${kind}">${esc(this._t("logShowMore", { count: Math.min(rest, kind === "events" ? SHOWN : SHOWN_ALARMS) }))}</button>` : "");
    const incidents = this.incidents();
    const initial = this._initialOpen(incidents);
    const expanded = (r) => (this.touched ? this.open.has(r.id) : initial.has(r.id));
    const shown = incidents.slice(0, this.shownAlarms);
    const alarms = incidents.length
      ? shown.map((r) => this._card(r, expanded(r))).join("") + more("alarms", incidents.length - shown.length)
      : `<div class="ag-card ag-empty"><span class="ag-t2">${esc(this._t(this.range === "all" && this.system === "all" ? "logNoAlarms" : "logNoAlarmsRange"))}</span></div>`;
    const all = this.events();
    // Störungen (2.17.0, Meldung des Nutzers 2026-12-14: "Sensor nicht erreichbar" bei scharfer Anlage stand nur unter "Alle"): ein Sensor fällt aus oder ist offen,
    // während die Anlage scharf ist, und das Ende eines gemeldeten Ausfalls ("wieder erreichbar")
    const FAULTS = new Set(["sensor_offline", "sensor_open_armed", "sensor_back"]);
    const cat = (e) => (FAULTS.has(e.kind) ? "fault" : e.kind === "arm_failed" ? "failed" : e.state === "pending" || e.state === "triggered" ? "alarm" : e.state === "disarmed" ? "disarmed" : String(e.state || "").startsWith("armed") || e.state === "arming" ? "armed" : "other");
    // Routinen (1.52.0): Ereignisse, die eine Routine ausgelöst hat ("von: Routine: Name") oder übersprungen hat (Ereignis routine_skipped)
    const routineOf = (e) => (e.kind === "routine_skipped" ? e.routine || "" : (String(e.by || "").match(/^Routine: (.+)$/) || [])[1] || "");
    const count = (k) => (k === "all" ? all.length : k === "routine" ? all.filter((e) => routineOf(e)).length : all.filter((e) => cat(e) === k).length);
    if (this.evFilter && this.evFilter !== "all" && this.evFilter !== "routine" && !count(this.evFilter)) this.evFilter = "all";
    const filter = this.evFilter || "all";
    const named = filter === "routine" ? this.evRoutine || "" : "";
    const events = filter === "all" ? all : filter === "routine" ? all.filter((e) => (named ? routineOf(e) === named : routineOf(e))) : all.filter((e) => cat(e) === filter);
    // Auswahl einer Routine: alle Routinen der Anlagen plus die, die im Protokoll vorkommen (eine gelöschte Routine hat noch Ereignisse); immer sichtbar
    const names = new Map();
    for (const s of this.host._data?.systems || []) for (const r of s.routines || []) names.set(r.name, 0);
    for (const e of all) if (routineOf(e)) names.set(routineOf(e), (names.get(routineOf(e)) || 0) + 1);
    const options = [...names.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    const pick = `<select class="ag-input ag-evroutine" data-log="evroutine" style="width:100%;margin-bottom:10px" aria-label="${esc(this._t("evRoutinePick"))}"><option value="">${esc(this._t("evRoutineAll"))}</option>${options.map(([n, c]) => `<option value="${esc(n)}" ${named === n ? "selected" : ""}>${esc(n)} (${c})</option>`).join("")}</select>`;
    const chips = `<div class="ag-tools ag-evchips" style="margin-bottom:10px">${[["all", "evFilterAll"], ["alarm", "evFilterAlarm"], ["armed", "evFilterArmed"], ["disarmed", "evFilterDisarmed"], ["failed", "evFilterFailed"], ["fault", "evFilterFault"], ["routine", "evFilterRoutine"]]
      .map(([k, label]) => `<button class="ag-chip ${filter === k ? "on" : ""} ${count(k) || k === "all" ? "" : "zero"}" data-log="evfilter" data-filter="${k}">${esc(this._t(label))} <span class="ag-t2">${count(k)}</span></button>`).join("")}</div>${pick}`;
    const rows = events.length
      ? events.slice(0, this.shownEvents).map((e) => `<div class="ag-row"><time>${esc(this.host._fmtTime(e.t))}</time><span class="ag-grow"><b style="font-weight:500">${esc(e.system)}</b> · ${esc(this.host._eventText(e))}</span></div>`).join("")
      : `<div class="ag-row ag-t2">${esc(this._t("logNoEventsRange"))}</div>`;
    const on = ["events", "watch"].includes(this.pane) ? this.pane : "alarms";
    const watched = this.watch();
    const watchHtml = watched.length
      ? watched.slice(0, this.shownWatch).map((w) => this._watchCard(w, this.watchOpen.has(w.id))).join("") + more("watch", watched.length - this.shownWatch)
      : `<div class="ag-card ag-empty"><span class="ag-t2">${esc(this._t(this.range === "all" && this.system === "all" ? "wtNone" : "wtNoneRange"))}</span></div>`;
    return `<div class="ag-log-pane" data-pane="alarms" role="tabpanel" ${on === "alarms" ? "" : "hidden"}><p class="ag-t2 ag-small ag-log-hint">${txt(this._t("logAlarmsHint"))}</p>${alarms}</div>
      <div class="ag-log-pane" data-pane="watch" role="tabpanel" ${on === "watch" ? "" : "hidden"}><p class="ag-t2 ag-small ag-log-hint">${txt(this._t("wtHint"))}</p>${watchHtml}</div>
      <div class="ag-log-pane" data-pane="events" role="tabpanel" ${on === "events" ? "" : "hidden"}>${chips}<div class="ag-card ag-log"><div class="ag-rows" style="border-top:0">${rows}</div></div>${more("events", events.length - this.shownEvents)}</div>`;
  }

  // Reiter über der Liste; ohne Anzahl (Entscheid des Nutzers, 1.17.2)
  _panesHtml() {
    const tab = (key, label, icon) => `<button data-log="pane" data-pane="${key}" class="${this.pane === key ? "on" : ""}" role="tab" aria-selected="${this.pane === key}">${ic(icon, 20)}<span>${esc(this._t(label))}</span></button>`;
    return `<div class="ag-seg small ag-subs ag-log-seg" data-seg="log-pane" role="tablist">${tab("alarms", "logAlarms", "alert")}${tab("watch", "wtTab", "eye")}${tab("events", "logEvents", "history")}</div>`;
  }

  render() {
    const view = this.host._view?.querySelector(".ag-log-body");
    if (!view || this.host._tab !== "log") return;
    // Wechselt der Zeitraum, weil ein Alarm zu sehen sein muss, folgen Auswahl und Text des Zeitraums (sonst wird nur die Liste neu gezeichnet)
    const before = this.range;
    this._applyReveal();
    if (this.range !== before) {
      const fields = this.host._view?.querySelector(".ag-log-fields");
      if (fields) this.host._setHtml(fields, this._toolsHtml());
    }
    const html = this._body();
    const wrote = this.host._lastHtml.get(view) !== html;
    this.host._setHtml(view, html);
    this.host.film.mount(view, this.incidents(), (r) => this._phases(r)); // Kamerabilder (2.48.0): der bleibende Film jedes aufgeklappten Alarms
    const panes = this.host._view?.querySelector(".ag-log-panes");
    if (panes) {
      this.host._setHtml(panes, this._panesHtml());
      this.host._placePills();
    }
    this._count();
    // Neu legen nur, wenn die Grafiken neu geschrieben wurden (sonst stehen ihre Beschriftungen schon richtig, und eine Grössenänderung meldet der
    // Beobachter): bei laufendem Alarm zeichnet das Protokoll jede Sekunde, das Messen erzwang jedes Mal ein Layout (Review 2026-12-14, PVIEW-9)
    if (wrote || !this._wtLive) this._wtLayout(view);
  }

  // Beschriftungen der Vorfall-Grafiken legen (1.159.1): nach jedem Zeichnen und wenn sich die Breite ändert (Drehen, Fenstergrösse)
  _wtLayout(view) {
    const plots = [...view.querySelectorAll(".ag-wt-plot")];
    if (!this._wtRo && typeof ResizeObserver === "function") {
      this._wtRo = new ResizeObserver((list) => {
        for (const e of list) wtLayoutSafe(e.target.closest(".ag-wt-plot"));
      });
    }
    this._wtRo?.disconnect();
    this._wtLive = true;
    for (const p of plots) {
      wtLayoutSafe(p);
      const area = p.querySelector(":scope > .ag-wt-area");
      if (area) this._wtRo?.observe(area);
    }
  }

  // Zeitraum, Daten und Anlage (select und date lösen "change" aus)
  onChange(el) {
    const k = el?.dataset?.log;
    if (k === "evroutine") {
      // Eine Routine gewählt: nur ihre Ereignisse (der Filter "Routinen" wird dabei an); "Alle Routinen": alle Ereignisse von Routinen
      this.evRoutine = el.value;
      this.evFilter = "routine";
      this.shownEvents = SHOWN;
      this.render();
      return true;
    }
    if (!["range", "from", "to", "system"].includes(k)) return false;
    if (k === "range") {
      this.range = el.value;
      this.host._savePref("logRange", this.range);
    } else if (k === "system") this.system = el.value;
    else {
      this[k] = el.value;
      this.host._savePref(k === "from" ? "logFrom" : "logTo", el.value);
    }
    this.renderTools();
    this.render();
    return true;
  }

  // ----- Export: genau das, was der gewählte Zeitraum zeigt -----

  _rangeName() {
    return this.range === "day" ? this.from : this.range === "span" ? `${this.from}_${this.to}` : this.range;
  }

  _download(name, text, type) {
    const blob = new Blob([text], { type });
    const a = this.host.ownerDocument.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000); // ein Film (2.49.0) braucht länger als eine Textdatei
  }

  exportFile() {
    if (!this.systems) return;
    const events = this.events().reverse();
    const incidents = this.incidents().reverse();
    const base = `alarmageddon-log-${this._rangeName()}-${dayStr(new Date())}`;
    // CSV mit Semikolon und BOM: öffnet sich in Excel im deutschsprachigen Raum richtig
    // Zellen, die wie eine Formel beginnen (= + - @, auch nach einem Tabulator oder Zeilenumbruch), bekommen ein führendes Hochkomma:
    // Excel führt sie sonst aus (CSV-Injection, Empfehlung von OWASP)
    const q = (v) => {
      const text = String(v ?? "");
      return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
    };
    const rows = [];
    for (const e of events) rows.push([e.t, e.system, this._t("logCsvEvent"), this.host._eventText(e), e.sensor || (e.sensors || []).join(" "), e.by || "", ""]);
    for (const r of incidents) for (const e of r.entries || []) rows.push([e.t, r.system, this._t("logCsvAlarmRow"), this._text(e, r), e.sensor || "", e.by || "", stamp(new Date(r.start))]);
    rows.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    const head = ["logCsvTime", "logCsvSystem", "logCsvType", "logCsvText", "logCsvSensor", "logCsvPerson", "logCsvAlarm"].map((k) => this._t(k));
    const csv = [head, ...rows.map((r) => [stamp(new Date(r[0])), ...r.slice(1)])].map((r) => r.map(q).join(";")).join("\r\n");
    this._download(`${base}.csv`, `\ufeff${csv}\r\n`, "text/csv;charset=utf-8");
  }

  onClick(el) {
    if (el?.dataset?.log === "export-csv") return this.exportFile(), true;
    if (el?.dataset?.log === "evfilter") {
      this.evFilter = el.dataset.filter;
      if (this.evFilter !== "routine") this.evRoutine = "";
      this.shownEvents = SHOWN;
      this.render();
      return true;
    }
    if (el?.dataset?.log === "pane") {
      if (this.pane === el.dataset.pane) return true;
      this.pane = el.dataset.pane;
      this.render();
      // Der neue Reiter beginnt oben (die andere Liste war vielleicht weit gescrollt)
      if (this.host._content) this.host._content.scrollTop = 0;
      this.host._stickySync?.();
      return true;
    }
    if (el?.dataset?.log === "more") {
      if (el.dataset.kind === "watch") this.shownWatch += SHOWN_ALARMS;
      else if (el.dataset.kind === "alarms") this.shownAlarms += SHOWN_ALARMS;
      else this.shownEvents += SHOWN;
      this.render();
      return true;
    }
    if (el?.dataset?.log === "wt-seen") return this.toggleWatchSeen(el.dataset.entry, el.dataset.id), true;
    if (el?.dataset?.log === "wt-delete") return this.deleteWatch(el.dataset.entry, el.dataset.id), true;
    if (el?.dataset?.log === "wt-range") {
      const id = el.dataset.id;
      const range = el.dataset.range === "inc" ? "inc" : Number(el.dataset.range);
      if (!WT_RANGES.includes(range)) return true;
      this.wtRange.set(id, range);
      const w = this.watch().find((o) => o.id === id);
      this.render();
      if (w && range !== "inc") this._watchHist(w, range);
      return true;
    }
    if (el?.dataset?.log === "wt-toggle") {
      const id = el.dataset.id;
      if (this.watchOpen.has(id)) this.watchOpen.delete(id);
      else {
        this.watchOpen.add(id);
        // Einen Vorfall von Hand öffnen gilt als gesehen (oranger Kreis im Kopf)
        const w = this.watch().find((x) => x.id === id);
        if (w?.seen === false) this.toggleWatchSeen(w.entry_id, id, true);
      }
      this.render();
      return true;
    }
    if (el?.dataset?.log === "delete") return this.deleteAlarm(el.dataset.entry, el.dataset.id), true;
    if (el?.dataset?.log === "replay") return this.host.replay.open(this.incidents().find((r) => r.id === el.dataset.id)), true;
    if (el?.dataset?.log === "seen") return this.toggleSeen(el.dataset.entry, el.dataset.id), true;
    if (!el || el.dataset.log !== "toggle") return false;
    if (!this.touched) {
      this.touched = true;
      this.open = this._initialOpen(this.incidents());
    }
    const id = el.dataset.id;
    if (this.open.has(id)) this.open.delete(id);
    else {
      this.open.add(id);
      // Einen Alarm von Hand öffnen gilt als gesehen (roter Kreis im Kopf, 1.82.0)
      const record = this.incidents().find((r) => r.id === id);
      if (record?.entry_id && record.seen === false) {
        this.host._markAlarmSeen(record.entry_id, id).then((ok) => {
          if (!ok) return;
          // Er und die älteren dieser Anlage sind jetzt gelesen (wie auf dem Server)
          this._setSeen(record.entry_id, id, true);
          this.render();
        });
      }
    }
    this.render();
    return true;
  }
}
