// Kameras im Nachbau (2.48.0, ?cams=1): erfundene Kameras mit gezeichneten Bildern (aus dem Mockup kameras-v1) und die Antworten des Servers dazu.
// ha-sim.html bindet die Datei ein. Tests lesen window.__camCalls (Befehle), window.__camFetches (Abrufe der Live-Bilder) und setzen
// window.__camError = { "camera.x": "timeout" }, window.__camStatus = { "camera.x": { ... } } und window.__camStore (Bilder je Alarm).
// Videostream (2.50.0, Bild in Bild): eine echte WebRTC-Verbindung zu einem gemalten Bild. window.__camStream = { delay: ms bis zur Antwort, fail: kein Stream },
// window.__camRtc hält die Verbindungen ({ pc, done }), window.__camRtc.at(-1).end() bricht das Bild ab. "camera.einfahrt" hat keinen Stream.
// Film als Video (2.59.0): window.__camVideo = { rec: { "camera.x": [{ ms, len, kind }] }, held: { … } } gibt einer Kamera Stücke Video im Film eines Alarms
// oder in PastVision im Live-Fenster. `kind`: "ok" (ein echtes kleines Video, film.webm, 10 Sekunden), "noplay" (ein Format, das kein Browser abspielt),
// "broken" (abspielbar gemeldet, die Datei fehlt). window.__camDense = { steps, fail }: so oft antwortet `film_images` mit "running", oder es scheitert.
const fig=(x,y,s,c)=>`<g transform="translate(${x} ${y}) scale(${s})" fill="${c}"><circle cx="0" cy="-58" r="9"/><path d="M-13-46q13-7 26 0l5 28-7 2-4-16v17l5 33h-9l-5-28-5 28h-9l5-33v-17l-4 16-7-2z"/></g>`;
const SC={
eingang:`<rect width="320" height="180" fill="#8c8f8a"/><path d="M0 0h320v118H0z" fill="#c9bfae"/><path d="M0 24h320M0 50h320M0 76h320M0 102h320" stroke="#b5aa97" stroke-width="2"/><rect x="128" y="22" width="62" height="98" rx="2" fill="#5b3a26"/><rect x="137" y="32" width="18" height="36" fill="#8fb0bf"/><rect x="163" y="32" width="18" height="36" fill="#8fb0bf"/><circle cx="182" cy="76" r="3" fill="#ddd"/><path d="M118 120h82l34 60H84z" fill="#a9a49a"/><rect x="222" y="40" width="54" height="42" fill="#7d9fb0" stroke="#eee" stroke-width="4"/><path d="M40 118q-24-46 10-74 32 28 8 74z" fill="#4c7a45"/><rect x="38" y="112" width="22" height="18" fill="#a5542f"/><path d="M206 30l10 0-2 12h-6z" fill="#ffe9a8"/>`,
garten:`<rect width="320" height="180" fill="#a8c6d8"/><path d="M0 70q80-22 160-6t160-6v130H0z" fill="#6c9a52"/><path d="M0 58h320v20H0z" fill="#8d6e4b"/><path d="M0 58v20M20 58v20M40 58v20M60 58v20M80 58v20M100 58v20M120 58v20M140 58v20M160 58v20M180 58v20M200 58v20M220 58v20M240 58v20M260 58v20M280 58v20M300 58v20" stroke="#705436" stroke-width="2"/><circle cx="62" cy="46" r="34" fill="#3f6f3b"/><rect x="57" y="74" width="10" height="38" fill="#5f432b"/><circle cx="270" cy="52" r="26" fill="#4d7e42"/><rect x="266" y="74" width="8" height="26" fill="#5f432b"/><ellipse cx="196" cy="140" rx="62" ry="16" fill="#5db0cf"/><path d="M0 180l90-46 36 46z" fill="#b9ab92"/>`,
einfahrt:`<rect width="320" height="180" fill="#77797c"/><path d="M0 0h320v104H0z" fill="#d6d2ca"/><rect x="36" y="18" width="136" height="88" fill="#eceae6"/><path d="M36 36h136M36 54h136M36 72h136M36 90h136" stroke="#c4c1ba" stroke-width="2"/><rect x="206" y="28" width="38" height="78" fill="#4f5b66"/><path d="M36 106h136l60 74H-20z" fill="#8f9194"/><g transform="translate(196 104)"><path d="M0 44q0-20 18-22l16-18h46l18 20q14 2 14 20v8H0z" fill="#345f86"/><path d="M26 22l12-13h36l12 13z" fill="#bcd3e0"/><circle cx="24" cy="52" r="11" fill="#1c1c1c"/><circle cx="88" cy="52" r="11" fill="#1c1c1c"/></g>`,
flur:`<rect width="320" height="180" fill="#b58b5f"/><path d="M0 0h320v124H0z" fill="#dcd6cb"/><path d="M0 0l92 30v84L0 156zM320 0l-92 30v84l92 42z" fill="#c8c1b4"/><path d="M92 114h136l92 66H0z" fill="#a9794b"/><rect x="134" y="44" width="50" height="70" fill="#6d4a33"/><circle cx="178" cy="82" r="3" fill="#ddd"/><path d="M20 24l40 12v78l-40 16z" fill="#8a6244"/><path d="M256 52l36-10v34l-36 4z" fill="#7fa2b5"/><path d="M118 126h84l34 54H84z" fill="#8c3f3a"/>`};
window.__camSim = ({ params, states, iso, now }) => {
  const on = params.get("cams");
  // Jedes Bild zeigt den Zeitpunkt: eine Person geht langsam durch das Bild, unten läuft die Zeit
  const draw = (kind, at, night = false, person = true) => {
    const s = (at / 1000) % 24;
    const walk = person ? fig(60 + s * 9, 150, 0.9, night ? "#e9e9e9" : "#1d2228") : "";
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" width="1920" height="1080"><g ${night ? 'style="filter:grayscale(1) brightness(.62) contrast(1.25)"' : ""}>${SC[kind]}</g>${walk}</svg>`;
  };
  const url = (svg) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  const KIND = { "camera.eingang": "eingang", "camera.garten": "garten", "camera.einfahrt": "einfahrt", "camera.flur": "flur", "camera.terrasse": "garten", "camera.garage": "einfahrt" };
  const NAMES = { "camera.eingang": "Eingang", "camera.garten": "Garten", "camera.einfahrt": "Einfahrt", "camera.flur": "Flur", "camera.terrasse": "Terrasse", "camera.garage": "Garage" };
  const AREAS = { "camera.eingang": "flur", "camera.garten": "garten", "camera.einfahrt": "garage", "camera.flur": "flur", "camera.terrasse": "garten", "camera.garage": "garage" };
  window.__camCalls = [];
  window.__camFetches = [];
  window.__camRtc = [];
  window.__camError = window.__camError || (on === "1" ? { "camera.einfahrt": "timeout" } : {});
  window.__camStatus = window.__camStatus || (on === "1" ? { "camera.einfahrt": { ok: false, since: iso(3 * 3600e3), fails: 3, problem: true } } : {});
  const registry = {};
  if (on) {
    for (const [id, name] of Object.entries(NAMES)) {
      states[id] = { entity_id: id, state: "idle", attributes: { friendly_name: name, supported_features: id === "camera.einfahrt" ? 0 : 2, entity_picture: url(draw(KIND[id], now, false, false)) }, last_changed: iso(9 * 3600e3) };
      registry[id] = { entity_id: id, area_id: AREAS[id] };
    }
  }
  const DEFAULTS = { every: 1, seconds: 120, keep_days: 30, max_mb: 500, from_entry: true, keep_entry: false, check: true, check_minutes: 60, fails: 3, past: true, past_always: true, past_seconds: 30, video: true };
  const VIDEO = { ok: ['video/webm; codecs="vp8"', "film.webm"], noplay: ['video/mp4; codecs="nope.1"', "film.webm"], broken: ['video/webm; codecs="vp8"', "gibt-es-nicht.webm"] };
  const videos = (where, camera) => (window.__camVideo?.[where]?.[camera] || []).map(({ ms, len, kind = "ok" }) => ({ ms, len, mime: VIDEO[kind][0], url: `${VIDEO[kind][1]}?ms=${ms}` }));
  const dense = {};
  for (const sys of window.__systems) {
    sys.camera_settings = { ...DEFAULTS, ...(sys.camera_settings || {}) };
    sys.cameras = sys.entry_id === "e_haus" && on === "1" ? [
      { entity_id: "camera.eingang", all: false, sensors: ["binary_sensor.haustuer", "binary_sensor.fenster_bad"], check: true, past: true },
      { entity_id: "camera.garten", all: false, sensors: ["binary_sensor.terrassentuer", "binary_sensor.fenster_kueche"], check: true, past: true },
      { entity_id: "camera.einfahrt", all: false, sensors: ["binary_sensor.garagentor"], check: true, past: true },
      { entity_id: "camera.flur", all: true, sensors: [], check: true, past: true },
    ] : [];
    // Nach dem Update auf 2.51.0: die Aktion steht hinter der Alarmmeldung (schemas.camera_push_to_steps)
    if (sys.entry_id === "e_haus" && on === "1") sys.workflows.away.splice(1, 0, { type: "camera", cameras: [], images: 3, gap: 3, keep: false });
  }
  const status = (sys) => Object.fromEntries((sys.cameras || []).map((c) => [c.entity_id, { checked: iso(12 * 60e3), ok: true, since: null, fails: 0, problem: false,
    past: sys.camera_settings.past && sys.camera_settings.past_seconds > 0 && c.past !== false, gap: sys.camera_settings.every, off: false, last: iso(4 * 60e3), last_url: url(draw(KIND[c.entity_id] || "flur", now - 240e3, false, false)), ...(window.__camStatus[c.entity_id] || {}) }]));
  // Bilder eines Alarms: `window.__camStore[Kennung] = { camera: [ms, …] }`
  window.__camStore = window.__camStore || {};
  const count = (id) => Object.values(window.__camStore[id] || {}).reduce((n, list) => n + list.length, 0);
  const err = (code) => ({ code, message: code });
  return {
    registry, status, count,
    // Ändert sich mit dem Video eines Alarms (recording.film_mark)
    mark: () => Object.values(window.__camVideo?.rec || {}).flat().reduce((n, v) => n + v.len + 1, 0),
    // Wie der Server: `name` mit "Anzeigenamen verwenden" der Anzeigename
    names: () => {
      const aliases = window.__aliases || {};
      const ids = new Set([...window.__systems.flatMap((s) => (s.cameras || []).map((c) => c.entity_id)), ...Object.keys(aliases).filter((id) => id.startsWith("camera."))]);
      return Object.fromEntries([...ids].map((id) => [id, { name: (window.__useAliases !== false && aliases[id]) || NAMES[id] || id, real: NAMES[id] || id, alias: aliases[id] || null }]));
    },
    used: () => (on === "1" ? 24 * 1048576 : 0),
    usage: () => ({ average: 200 * 1024, memory: 256 * 1048576, ring: 192 * 1048576, video: window.__camRate ?? 0 }),
    // Wer im Alarm das Bild bekommt (2.49.0); window.__camTargets überschreibt es
    targets: () => window.__camTargets || ["notify.mobile_app_leo", "notify.mobile_app_partnerin"],
    // Ein Alarm mit Eingangsverzögerung und Bildern zweier Kameras; PastVision liefert die 30 Sekunden davor
    record: () => {
      if (on !== "1") return null;
      const start = now - 42 * 60e3;
      const at = (s) => new Date(start + s * 1000).toISOString();
      const id = at(0);
      if (!window.__camStore[id] && !window.__camDeleted?.has(id)) {
        const range = (from, to, step) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_x, i) => (from + i * step) * 1000);
        window.__camStore[id] = { "camera.eingang": range(-30, 69, 1), "camera.flur": range(-30, 69, 1) };
      }
      return { id, start: at(0), end: at(70), ended_by: "Leo", mode: "away", sensor: "binary_sensor.haustuer", entries: [
        { t: at(0), kind: "sensor", sensor: "binary_sensor.haustuer", to: "on" },
        { t: at(0.2), kind: "state", state: "pending", sensor: "binary_sensor.haustuer" },
        { t: at(8), kind: "sensor", sensor: "binary_sensor.bewegung_flur", to: "on" },
        { t: at(30), kind: "state", state: "triggered", sensor: "binary_sensor.haustuer" },
        { t: at(30.4), kind: "notified", type: "triggered" },
        { t: at(30.5), kind: "step", step: "camera", cameras: [], images: 3, gap: 3, keep: false, targets: [], test: false },
        { t: at(30.6), kind: "step", step: "action", action: "siren.turn_on", targets: ["siren.flur"], test: false },
        { t: at(31.8), kind: "camera", camera: "camera.eingang", name: "Eingang", images: 3 },
        { t: at(32.1), kind: "camera", camera: "camera.flur", name: "Flur", images: 3 },
        { t: at(48), kind: "sensor", sensor: "binary_sensor.bewegung_flur", to: "off" },
        { t: at(70), kind: "state", state: "disarmed", by: "Leo" },
      ] };
    },
    command: async (msg, sys, reload) => {
      // Der Videostream gehört Home Assistant (camera/…), nicht Alarmageddon
      if (msg.type === "camera/capabilities") return { frontend_stream_types: states[msg.entity_id]?.attributes.supported_features & 2 ? ["web_rtc"] : [] };
      if (msg.type === "camera/webrtc/get_client_config") return { configuration: {} };
      if (msg.type === "camera/webrtc/candidate") return void (await window.__camRtc.find((x) => x.id === msg.session_id)?.pc.addIceCandidate(msg.candidate).catch(() => {}));
      if (!/^alarmageddon\/(save_cameras|test_camera|hold_cameras|release_camera|recording_images|delete_recording_images|film_images)$/.test(msg.type)) return undefined;
      window.__camCalls.push(JSON.parse(JSON.stringify(msg)));
      // Bilder aus dem Video, für ein Gerät, das es nicht abspielt: erst "running" mit dem Stand, dann "done"; danach gibt es alle 0,5 s ein Bild
      if (msg.type === "alarmageddon/film_images") {
        const { steps = 2, fail = false } = window.__camDense || {};
        const key = `${msg.recording || msg.hold}|${msg.camera}`;
        if (fail) return { state: "failed", percent: 0 };
        dense[key] = (dense[key] || 0) + 1;
        if (dense[key] <= steps) return { state: "running", percent: Math.round((100 * dense[key]) / (steps + 1)) };
        const fill = (from, to) => Array.from({ length: Math.floor((to - from) / 500) + 1 }, (_x, i) => from + i * 500);
        if (msg.hold) {
          const { end, cameras } = window.__camHeldNow;
          const id = cameras[msg.camera];
          const span = (window.__camVideo?.held?.[id] || []).reduce((a, v) => [Math.min(a[0], v.ms), Math.max(a[1], v.ms + v.len)], [0, -Infinity]);
          return { state: "done", percent: 100, images: fill(span[0], span[1]).map((ms) => ({ ms, url: url(draw(KIND[id], end + ms, false)) })) };
        }
        const list = window.__camStore[msg.recording]?.[msg.camera];
        if (!list) throw err("not_found");
        window.__camStore[msg.recording][msg.camera] = fill(list[0], list.at(-1));
        return { state: "done", percent: 100 };
      }
      // PastVision im Live-Fenster: von jeder Kamera, für die es läuft, die Bilder der eingestellten Zeit im eingestellten Takt, das letzte zuletzt.
      // window.__camLate: diese Kamera lief erst so viele Sekunden vor dem Ende
      if (msg.type === "alarmageddon/hold_cameras") {
        if (window.__camHold) throw err(window.__camHold);
        const end = Date.now();
        const cameras = window.__systems.flatMap((x) => x.cameras.map((c) => ({ id: c.entity_id, on: c.past !== false && window.__camStatus[c.entity_id]?.past !== false, ...x.camera_settings }))).filter((c, i, all) => c.on && all.findIndex((x) => x.id === c.id) === i);
        const hold = `hold${(window.__camHolds = (window.__camHolds || 0) + 1)}`;
        window.__camHeld = hold;
        window.__camHeldNow = { end, cameras: cameras.map((c) => c.id) };
        return { hold, end: new Date(end).toISOString(), cameras: cameras.map(({ id, past_seconds, every }) => {
          // Mit Video sind die Bilder die Vollbilder der Kamera: eines alle 3 Sekunden
          const step = window.__camVideo?.held?.[id] ? 3 : every;
          const count = Math.round(Math.min(past_seconds, window.__camLate?.[id] ?? Infinity) / step) + 1;
          return { camera: id, name: NAMES[id], images: Array.from({ length: count }, (_x, i) => (i + 1 - count) * step * 1000).map((ms) => ({ ms, url: url(draw(KIND[id], end + ms, false)) })), videos: videos("held", id) };
        }) };
      }
      if (msg.type === "alarmageddon/release_camera") {
        if (window.__camHeld === msg.hold) window.__camHeld = null;
        return { ok: true };
      }
      if (!sys) throw err("not_found");
      if (msg.type === "alarmageddon/save_cameras") {
        const seen = new Set();
        for (const c of msg.cameras) {
          if (!/^camera\.[a-z0-9_]+$/.test(c.entity_id) || seen.has(c.entity_id) || (!c.all && !c.sensors.length) || Object.keys(c).some((k) => !["entity_id", "all", "sensors", "check", "past"].includes(k))) throw err("invalid_format");
          if (!states[c.entity_id] && !sys.cameras.some((x) => x.entity_id === c.entity_id)) throw err("unknown_camera");
          seen.add(c.entity_id);
        }
        // Wie der Server: fehlen die Schalter, entscheidet die Batterie der Kamera (hier: window.__camBattery)
        const battery = (id) => (window.__camBattery || []).includes(id);
        const sorted = (list) => JSON.stringify([...list].sort((a, b) => (a.entity_id < b.entity_id ? -1 : 1)).map((c) => [c.entity_id, c.all, c.sensors, c.check, c.past]));
        const was = sorted(sys.cameras);
        sys.cameras = msg.cameras.map((c) => ({ check: !battery(c.entity_id), past: !battery(c.entity_id), ...c, sensors: c.all ? [] : [...c.sensors] }));
        // Nur umsortiert: die Anlage lädt nicht neu (cameras.only_sorted)
        if (sorted(sys.cameras) === was) return { ok: true, reload: false };
        reload();
        return { ok: true, reload: true };
      }
      if (msg.type === "alarmageddon/test_camera") {
        if (window.__camTest) throw err(window.__camTest);
        return { ok: true, targets: msg.targets || window.__camTargets || [] };
      }
      if (msg.type === "alarmageddon/recording_images") {
        if (window.__camImagesFail) throw err("unknown_error");
        const start = new Date(msg.recording).getTime();
        return { cameras: Object.entries(window.__camStore[msg.recording] || {}).map(([camera, list]) => ({ camera, name: NAMES[camera] || camera, images: list.map((ms) => ({ ms, url: url(draw(KIND[camera] || "flur", start + ms, true)) })), videos: videos("rec", camera) })) };
      }
      if (window.__camRunning === msg.recording) throw err("alarm_running");
      (window.__camDeleted = window.__camDeleted || new Set()).add(msg.recording);
      delete window.__camStore[msg.recording];
      return { ok: true };
    },
    // camera/webrtc/offer: Sitzung, Kandidaten und Antwort wie Home Assistant; liefert, was die Verbindung beendet
    offer: async (cb, msg) => {
      const { delay = 0, fail = false } = window.__camStream || {};
      if (fail) {
        setTimeout(() => cb({ type: "error", code: "webrtc_offer_failed", message: "erfunden" }), 50);
        return () => {};
      }
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 360;
      const g = canvas.getContext("2d");
      let step = 0;
      const paint = setInterval(() => {
        g.fillStyle = "#456";
        g.fillRect(0, 0, 640, 360);
        g.fillStyle = "#fc6";
        g.fillRect((step += 9) % 600, 150, 40, 60);
      }, 60);
      const pc = new RTCPeerConnection();
      const run = { id: `rtc${window.__camRtc.length + 1}`, camera: msg.entity_id, pc, done: false };
      window.__camRtc.push(run);
      for (const track of canvas.captureStream(15).getTracks()) pc.addTrack(track);
      pc.onicecandidate = ({ candidate }) => candidate?.candidate && cb({ type: "candidate", candidate: candidate.toJSON() });
      run.end = () => {
        clearInterval(paint);
        run.done = true;
        pc.close();
      };
      setTimeout(async () => {
        if (run.done) return;
        cb({ type: "session", session_id: run.id });
        await pc.setRemoteDescription({ type: "offer", sdp: msg.offer });
        await pc.setLocalDescription(await pc.createAnswer());
        cb({ type: "answer", answer: pc.localDescription.sdp });
      }, delay);
      return run.end;
    },
    // Live-Bild (hass.fetchWithAuth): `?once` gleich, `?after=` erst mit einem neuen Bild (hier nach 400 ms)
    fetch: async (path) => {
      const u = new URL(path, location.href);
      if (u.pathname.includes("/camera_held/")) {
        window.__camFilms = [...(window.__camFilms || []), u.pathname];
        await new Promise((ok) => setTimeout(ok, 300));
        const error = window.__camFilmError || (u.pathname.includes(`/${window.__camHeld}/`) ? "" : "gone");
        if (error) return { ok: false, status: error === "gone" ? 404 : 503, json: async () => ({ error }), headers: { get: () => null } };
        return { ok: true, status: 200, blob: async () => new Blob(["film"], { type: "video/mp4" }), headers: { get: () => null } };
      }
      const id = decodeURIComponent(u.pathname.split("/").pop());
      window.__camFetches.push({ id, query: u.search, at: Date.now() });
      if (u.searchParams.has("after")) await new Promise((ok) => setTimeout(ok, window.__camLiveMs ?? 400));
      const error = window.__camError[id];
      if (error) return { ok: false, status: error === "not_found" ? 404 : 503, json: async () => ({ error }), headers: { get: () => null } };
      const at = Date.now();
      return { ok: true, status: 200, blob: async () => new Blob([draw(KIND[id] || "flur", at, false, id !== "camera.garten")], { type: "image/svg+xml" }), headers: { get: (k) => (k === "X-Image-Time" ? String(at) : null) } };
    },
  };
};
