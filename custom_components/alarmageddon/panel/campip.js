// Bild in Bild (2.50.0, Wunsch des Nutzers 2027-01-01: "das Live-Bild laufen lassen und die App in den Hintergrund"): ein kleines Videofenster über allem.
//
// Warum ein eigenes Video: unser Live-Bild besteht aus einzelnen Bildern, Bild in Bild gibt es nur für ein <video>. Es kommt aus dem Videostream von Home
// Assistant (`camera/capabilities`, `camera/stream`, `camera/webrtc/*`), mit den Rechten des angemeldeten Kontos; der Server von Alarmageddon ist nicht beteiligt.
//
// Warum ausserhalb des Panels: Home Assistant nimmt ein Panel aus der Seite, wenn es fünf Minuten im Hintergrund ist oder jemand woanders hingeht. Das Video
// hängt darum am Dokument, unsichtbar hinter allem, und das Modul merkt sich seinen Stand selbst (ein neues Panel findet ihn wieder).
//
// Warum zwei Schritte: ein Browser öffnet Bild in Bild nur kurz nach einem Tippen, der Stream braucht aber Sekunden. Sobald das Video da ist, versucht es das
// Modul selbst; lehnt der Browser ab, steht der Knopf auf "Kleines Fenster öffnen" und wartet auf ein zweites Tippen.
//
// Die Adresse des Streams trägt ein Geheimnis: sie steht nie in einer Meldung und nie in der Konsole.

const FIRST_MS = 12000; // so lange darf eine Art von Stream bis zum ersten Bild brauchen, dann ist die nächste dran
const READY_MS = 60000; // bereit, aber niemand tippt: der Stream endet wieder
const WATCH_MS = 5000; // so oft schaut der Wächter nach
const STILL = 5; // so oft hintereinander ohne neues Bild: lieber kein Bild als ein eingefrorenes, das man für live hält
const STREAM = 2; // CameraEntityFeature.STREAM
const HLS = "application/vnd.apple.mpegurl";

const pipNow = (video) => video.ownerDocument.pictureInPictureElement === video || video.webkitPresentationMode === "picture-in-picture";

export class Pip {
  constructor() {
    this.run = null; // {camera, hass, state: "wait" | "ready" | "on", video, pc, unsub, over}
    this.ui = null; // wer Bescheid bekommt: changed(), ended(Grund)
  }

  get camera() {
    return this.run?.camera || null;
  }

  // "wait", "ready", "on" oder leer, für diese Kamera
  state(camera) {
    return this.run?.camera === camera ? this.run.state : "";
  }

  // Kann dieser Browser Bild in Bild, und hat die Kamera einen Videostream?
  can(doc, state) {
    const probe = (this._probe = this._probe || doc.createElement("video"));
    return Boolean(doc.pictureInPictureEnabled || probe.webkitSupportsPresentationMode?.("picture-in-picture")) && Boolean(state?.attributes?.supported_features & STREAM);
  }

  // Safari und die App auf dem iPhone spielen HLS selbst: das läuft auch im Hintergrund ohne JavaScript und ohne offene Verbindung weiter. Andere Browser
  // nehmen WebRTC; HLS nur, wenn sie es selbst können
  _order(video, types) {
    const hls = video.canPlayType(HLS) ? ["hls"] : [];
    const rtc = typeof RTCPeerConnection === "undefined" ? [] : ["web_rtc"];
    return (video.webkitSupportsPresentationMode ? [...hls, ...rtc] : [...rtc, ...hls]).filter((x) => types.includes(x));
  }

  async start(hass, camera, doc, rect) {
    this.stop();
    const video = doc.createElement("video");
    Object.assign(video, { muted: true, playsInline: true, autoplay: true, disableRemotePlayback: true });
    video.setAttribute("muted", "");
    video.setAttribute("aria-hidden", "true");
    video.className = "alarmageddon-pip";
    // An der Stelle des Live-Bilds, aber hinter allem: von dort wächst das kleine Fenster heraus
    video.style.cssText = `position:fixed;z-index:-1;pointer-events:none;left:${Math.round(rect.left)}px;top:${Math.round(rect.top)}px;width:${Math.round(rect.width)}px;height:${Math.round(rect.height)}px`;
    const run = { camera, hass, state: "wait", video, pc: null, unsub: null, over: false, timers: [] };
    this.run = run;
    for (const name of ["enterpictureinpicture", "leavepictureinpicture", "webkitpresentationmodechanged"]) video.addEventListener(name, () => this._mode(run));
    doc.body.appendChild(video);
    this._tell();
    let types = [];
    try {
      types = (await hass.callWS({ type: "camera/capabilities", entity_id: camera })).frontend_stream_types || [];
    } catch {
      // ohne Antwort gibt es keinen Stream
    }
    for (const type of this._order(video, types)) {
      if (run.over) return;
      try {
        await this._first(run, type);
        break;
      } catch {
        this._unload(run); // die nächste Art
      }
    }
    if (run.over) return;
    if (!video.videoWidth) return void this._end(run, "none");
    run.state = "ready";
    this._tell();
    run.timers.push(setTimeout(() => run.state === "ready" && this._end(run, ""), READY_MS));
    this.enter();
  }

  // Öffnen und auf das erste Bild warten
  _first(run, type) {
    return new Promise((ok, fail) => {
      const { video } = run;
      const limit = setTimeout(() => fail(new Error("timeout")), FIRST_MS);
      run.timers.push(limit);
      video.onloadeddata = () => {
        if (!video.videoWidth) return; // nur Ton
        clearTimeout(limit);
        ok();
      };
      video.onerror = () => (run.state === "on" ? this._end(run, "lost") : fail(new Error("video")));
      run.type = type;
      (type === "hls" ? this._hls(run) : this._rtc(run, fail)).catch(fail);
    });
  }

  async _hls(run) {
    const { url } = await run.hass.callWS({ type: "camera/stream", entity_id: run.camera, format: "hls" });
    if (run.over) return;
    run.video.src = run.hass.hassUrl ? run.hass.hassUrl(url) : url;
    run.video.play().catch(() => {}); // stumm darf es ohne Tippen starten
  }

  // Dieselbe Abfolge wie der Player von Home Assistant: Angebot, Antwort, Kandidaten in beide Richtungen
  async _rtc(run, fail) {
    const { hass, camera, video } = run;
    const config = await hass.callWS({ type: "camera/webrtc/get_client_config", entity_id: camera });
    if (run.over) return;
    const pc = new RTCPeerConnection(config.configuration);
    run.pc = pc;
    if (config.dataChannel) pc.createDataChannel(config.dataChannel);
    let session = "";
    const waiting = [];
    const send = (candidate) => hass.callWS({ type: "camera/webrtc/candidate", entity_id: camera, session_id: session, candidate }).catch(() => {});
    pc.onicecandidate = ({ candidate }) => {
      if (!candidate?.candidate) return;
      if (session) send(candidate.toJSON());
      else waiting.push(candidate.toJSON());
    };
    pc.ontrack = ({ track }) => {
      if (track.kind !== "video") return; // das kleine Fenster ist stumm
      video.srcObject = new MediaStream([track]);
      video.play().catch(() => {});
    };
    pc.onconnectionstatechange = () => {
      if (run.pc !== pc || !["failed", "closed"].includes(pc.connectionState)) return;
      if (run.state === "wait") fail(new Error("connection"));
      else this._end(run, "lost");
    };
    pc.addTransceiver("audio", { direction: "recvonly" }); // manche Kameras verlangen beide Spuren
    pc.addTransceiver("video", { direction: "recvonly" });
    await pc.setLocalDescription(await pc.createOffer());
    if (run.pc !== pc) return;
    const answer = async (ev) => {
      if (run.pc !== pc) return;
      if (ev.type === "session") {
        session = ev.session_id;
        waiting.splice(0).forEach(send);
      } else if (ev.type === "answer") await pc.setRemoteDescription({ type: "answer", sdp: ev.answer });
      else if (ev.type === "candidate") await pc.addIceCandidate(ev.candidate.sdpMid || ev.candidate.sdpMLineIndex != null ? ev.candidate : { candidate: ev.candidate.candidate, sdpMid: "0" }).catch(() => {});
      else if (ev.type === "error") throw new Error("offer");
    };
    // Nach einem Abbruch der Verbindung nie dasselbe Angebot nochmals: die Sitzung ist dann zu Ende
    run.unsub = hass.connection.subscribeMessage((ev) => answer(ev).catch(fail), { type: "camera/webrtc/offer", entity_id: camera, offer: pc.localDescription.sdp }, { resubscribe: false });
    await run.unsub;
  }

  // Ins kleine Fenster; ohne frisches Tippen lehnt der Browser ab, dann bleibt es bei "ready"
  async enter() {
    const { run } = this;
    if (run?.state !== "ready") return;
    const { video } = run;
    try {
      if (video.ownerDocument.pictureInPictureEnabled) await video.requestPictureInPicture();
      else video.webkitSetPresentationMode("picture-in-picture");
    } catch {
      // wartet auf das nächste Tippen
    }
  }

  // Der Browser hat gewechselt: hinein, oder heraus (Schliessen im kleinen Fenster, zurück zur App)
  _mode(run) {
    if (run.over) return;
    const on = pipNow(run.video);
    if (on === (run.state === "on")) return;
    if (!on) return void this._end(run, "");
    run.state = "on";
    run.video.style.opacity = "0";
    this._watch(run);
    this._tell();
  }

  // Woran sich zeigt, dass noch etwas ankommt: bei WebRTC die empfangenen Daten, sonst die Zeit des Videos
  async _mark(run) {
    if (!run.pc) return run.video.currentTime;
    let bytes = 0;
    for (const s of (await run.pc.getStats()).values()) if (s.type === "inbound-rtp" && s.kind === "video") bytes += s.bytesReceived || 0;
    return bytes;
  }

  _watch(run) {
    let last = -1;
    let still = 0;
    const look = async () => {
      const now = await this._mark(run).catch(() => last);
      if (run.over) return;
      still = now === last && !run.video.paused ? still + 1 : 0;
      last = now;
      if (still >= STILL) this._end(run, "lost");
      else run.timers.push(setTimeout(look, WATCH_MS));
    };
    look();
  }

  stop() {
    if (this.run) this._end(this.run, "");
  }

  // Nur solange das kleine Fenster noch nicht offen ist: wer das Live-Fenster schliesst, will kein Video mehr, das erst noch kommt
  cancel() {
    if (this.run && this.run.state !== "on") this._end(this.run, "");
  }

  _unload(run) {
    const { video, pc, unsub } = run;
    Object.assign(run, { pc: null, unsub: null });
    unsub?.then((end) => end()).catch(() => {}); // damit endet die Sitzung auf dem Server, die Kamera kommt zur Ruhe
    pc?.close();
    Object.assign(video, { onloadeddata: null, onerror: null, srcObject: null });
    video.removeAttribute("src");
    video.load();
  }

  _end(run, why) {
    if (run.over) return;
    run.over = true;
    run.timers.forEach(clearTimeout);
    if (this.run === run) this.run = null;
    if (pipNow(run.video)) {
      if (run.video.ownerDocument.pictureInPictureElement) run.video.ownerDocument.exitPictureInPicture().catch(() => {});
      else run.video.webkitSetPresentationMode?.("inline");
    }
    this._unload(run);
    run.video.remove();
    this._tell();
    if (why) this.ui?.pipEnded(why);
  }

  _tell() {
    this.ui?.pipChanged();
  }
}

export const pip = new Pip();
