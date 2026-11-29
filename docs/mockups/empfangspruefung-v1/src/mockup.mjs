// Mockup "Empfangsprüfung" (v1, 2026-11-29). Wünsche und Entscheide des Nutzers: je Empfängergruppe prüfen, ob eine Meldung bei jedem Mitglied ankommt;
// dreistufig (1 stiller Befehl, 2 Bild-Abruf, 3 Push-Aktion "Habe ich erhalten"), nur nach Zyklus (nie beim Scharfschalten),
// Rhythmus einstellbar (Standard monatlich, Sonntag, 10:00), Wiederholung am nächsten Tag zur gleichen Uhrzeit, Meldung an die Wartungs-Empfänger,
// Statistik im Aufbau des HealthCheck-Protokolls (am Computer ein Fenster, auf dem Handy Vollbild) mit Testknopf, der Selbsttest liest das Ergebnis,
// Anzeige in der Übersicht.
// Gebaut aus dem echten Panel im Nachbau (Klassen und Hilfen des Panels, erfundene Daten). Aufruf im Wurzelverzeichnis:
//   node docs/mockups/empfangspruefung-v1/src/mockup.mjs
import { launch, open, PORT } from "../../../../tests/panel/lib.mjs";
import { startServer } from "../../../../tests/panel/server.mjs";
import { fileURLToPath } from "node:url";

const out = fileURLToPath(new URL("../", import.meta.url));

// Läuft im Browser (r = Shadow-Root des Panels)
async function browserSetup(r) {
  const { ic, iconTitle, chapter, copyBtn } = await import(new URL("/alarmageddon_panel/common.js", location.href).href);
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const TINT = "ag-tint ag-tint-groups on";
  const narrow = window.innerWidth < 500;
  const css = document.createElement("style");
  css.textContent = `
    .mk-grid { display: grid; gap: 5px; align-items: center; margin: 14px 0 6px; font-size: 12.5px; }
    .mk-grid .mk-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ag-text2); }
    .mk-grid .mk-colh { text-align: center; color: var(--ag-text2); font-size: 11.5px; }
    .mk-c { height: 26px; border-radius: 7px; }
    .mk-c.s1 { background: #43a047; } .mk-c.s2 { background: #26a69a; } .mk-c.s3 { background: #fb8c00; }
    .mk-c.miss { background: #e53935; } .mk-c.na { background: repeating-linear-gradient(45deg, #cfd4da, #cfd4da 4px, #e4e7eb 4px, #e4e7eb 8px); } .mk-c.none { background: var(--ag-hover, #eceff3); }
    .mk-leg { display: flex; flex-wrap: wrap; gap: 6px 16px; margin: 8px 0 0; font-size: 12.5px; color: var(--ag-text2); }
    .mk-leg span { display: inline-flex; align-items: center; gap: 6px; } .mk-leg i { width: 12px; height: 12px; border-radius: 4px; display: inline-block; }
    .mk-steps { margin: 6px 0 0; padding: 0; list-style: none; display: grid; gap: 10px; }
    .mk-steps li { display: grid; grid-template-columns: 30px auto 1fr; gap: 10px; align-items: start; }
    .mk-steps .n { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; font-weight: 700; color: #fff; }
    .mk-steps small { display: block; color: var(--ag-text2); margin-top: 2px; }
    .mk-note { display: flex; gap: 8px; align-items: flex-start; margin: 12px 0 0; padding: 10px 12px; border-radius: 12px; background: color-mix(in srgb, var(--ag-warning) 14%, transparent); color: var(--ag-warning-text); font-size: 13.5px; }
    .mk-note svg { flex: none; margin-top: 2px; }
    .mk-row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-top: 10px; }
    .mk-st { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; padding: 2px 9px; border-radius: 999px; font-weight: 600; }
    .mk-st.ok { background: color-mix(in srgb, var(--ag-success) 16%, transparent); color: var(--ag-success); }
    .mk-st.bad { background: color-mix(in srgb, var(--ag-error) 14%, transparent); color: var(--ag-error); }
    .mk-st.na { background: var(--ag-hover, #eceff3); color: var(--ag-text2); }
    .mk-st svg { width: 14px; height: 14px; }
    :host([narrow]) .ag-sv-kpis .ag-sv-kpi:nth-child(n+4) { display: none; }
    .ag-tint-groups { --ag-tint: #00897b; }
    :host([dark]) .ag-tint-groups { --ag-tint: #4db6ac; }
  `;
  r.appendChild(css);

  const pop = (id, wide, body) => {
    r.getElementById(id)?.remove();
    const d = document.createElement("dialog");
    d.id = id;
    d.className = "ag-dlg" + (wide ? " ag-wide" : "");
    d.innerHTML = body;
    r.appendChild(d);
    return d;
  };
  const X = '<button type="button" class="ag-dlg-x" aria-label="Schliessen">' + ic("close", 20) + "</button>";
  const RANGES = ["3 Std.", "12 Std.", "1 Tag", "7 Tage", "30 Tage", "6 Monate", "1 Jahr"];
  const WEEKS = ["Dez.", "Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sep.", "Okt.", "Nov."];
  // je Monat die Stufe, mit der das Gerät bestätigt hat (s1 stiller Befehl, s2 Bild-Abruf, s3 Push-Aktion), miss = nicht erreichbar, na = nicht prüfbar, none = keine Prüfung
  const MEM = [
    ["mobile_app_diegos_iphone", ["s1", "s1", "s1", "s1", "s1", "s1", "s1", "s1", "s1", "s1", "s1", "s1"]],
    ["mobile_app_sandras_iphone", ["s1", "s1", "s2", "s1", "s1", "s1", "s2", "s1", "s1", "s1", "s2", "s1"]],
    ["mobile_app_ipad_wohnzimmer", ["s3", "s1", "s1", "s3", "s1", "s1", "s1", "s3", "s1", "s1", "s1", "s3"]],
    ["mobile_app_gastzimmer", ["s1", "s1", "s1", "none", "none", "miss", "miss", "miss", "miss", "miss", "miss", "miss"]],
    ["telegram_familie", ["na", "na", "na", "na", "na", "na", "na", "na", "na", "na", "na", "na"]],
  ];
  const grid = () => {
    const cols = narrow ? WEEKS.slice(-6) : WEEKS;
    const cells = MEM.map(([n, c]) => '<div class="mk-name" title="' + esc(n) + '">' + esc(n.replace("mobile_app_", "")) + "</div>" + c.slice(-cols.length).map((k) => '<div class="mk-c ' + k + '"></div>').join("")).join("");
    return '<div class="mk-grid" style="grid-template-columns:' + (narrow ? "104px" : "190px") + " repeat(" + cols.length + ',1fr)"><div></div>' + cols.map((w) => '<div class="mk-colh">' + w + "</div>").join("") + cells + "</div>"
      + '<div class="mk-leg"><span><i style="background:#43a047"></i>Stiller Befehl</span><span><i style="background:#26a69a"></i>Bild-Abruf</span><span><i style="background:#fb8c00"></i>Push-Aktion</span><span><i style="background:#e53935"></i>ausgefallen</span><span><i style="background:#cfd4da"></i>nicht prüfbar</span></div>';
  };
  const dot = (k) => '<span class="ag-sv-dot ' + k + '"></span>';
  const tr = (t, who, m, res, kind, by) => '<tr><td>' + t + '</td><td><span class="ag-sv-ev">' + dot(kind) + esc(who) + "</span></td><td>" + m + "</td><td>" + res + '</td><td><span class="ag-sv-tag">' + by + "</span></td></tr>";
  const tile = (icon, small, b, on) => '<button type="button" class="ag-sv-tile ' + (on ? "on" : "") + '"><span class="ag-sv-ti">' + ic(icon, 22) + '</span><span class="ag-sv-tx"><small>' + small + "</small><b>" + b + "</b></span></button>";

  window.__mk = {
    // 1. Statistik: Aufbau des Protokolls der HealthCheck-Dienste, Kopf mit Testknopf
    stats() {
      const body = X + '<div class="ag-sv ag-hl"><div class="ag-sv-fix"><div class="ag-sv-head"><span class="ag-oav ' + TINT + '">' + ic("peopleGroup", 24) + "</span>"
        + '<div class="ag-sv-ttl"><b>Familie</b><small>notify.familie · 5 Mitglieder · monatlich, am ersten Sonntag 10:00</small></div><span class="ag-sv-pill err">1 ausgefallen</span>'
        + '<div class="ag-wf-btns ag-hcbtns ag-sv-ha ag-hl-acts"><button type="button" class="ag-iconbtn" title="Prüfung jetzt starten" aria-label="Prüfung jetzt starten">' + ic("play", 20) + '</button><button type="button" class="ag-iconbtn" title="Bearbeiten" aria-label="Bearbeiten">' + ic("pencil", 20) + "</button></div></div>"
        + '<div class="ag-seg ag-sv-tiles n3">' + tile("history", "Zuletzt geprüft", "So, 1. Nov. 10:00", true) + tile("calendar", "Nächste Prüfung", "So, 6. Dez. 10:00", false) + tile("signal", "Erreichbar", "3 von 4 prüfbaren", false) + "</div>"
        + '<div class="ag-seg ag-sv-range">' + RANGES.map((x) => '<button type="button" class="' + (x === (window.__rng || "1 Jahr") ? "on" : "") + '">' + x + "</button>").join("") + "</div>"
        + '<div class="ag-sv-kpis"><div class="ag-sv-kpi"><b>83 %</b><span>bestätigt</span></div><div class="ag-sv-kpi"><b>48</b><span>Prüfungen</span></div><div class="ag-sv-kpi"><b>10</b><span>Stufe 2 oder 3</span></div><div class="ag-sv-kpi"><b>7</b><span>ausgefallen</span></div></div>'
        + '<div class="ag-sv-chart">' + grid() + "</div></div>"
        + '<div class="ag-sv-list"><div class="ag-sv-lbar"><div class="ag-seg small ag-sv-panes"><button class="on"><span>Ereignisse<span class="ag-sv-n">9</span></span></button><button><span>Alle Prüfungen<span class="ag-sv-n">48</span></span></button></div>'
        + '<label class="list-search">' + ic("search", 18) + '<input type="search" placeholder="Ereignisse durchsuchen" autocomplete="off"></label></div>'
        + '<div class="ag-sv-rows"><table class="ag-sv-table"><thead><tr><th class="c1">Zeit</th><th>Mitglied</th><th>Methode</th><th class="c5">Ergebnis</th><th class="c6">Auslöser</th></tr></thead><tbody><tr class="day"><td colspan="5">So, 1. Nov.</td></tr>'
        + tr("10:00:03", "diegos_iphone", "1 Stiller Befehl", "bestätigt nach 4 s", "ok", "Zyklus")
        + tr("10:00:03", "sandras_iphone", "2 Bild-Abruf", "bestätigt nach 14 s", "back", "Zyklus")
        + tr("10:00:03", "ipad_wohnzimmer", "3 Push-Aktion", "bestätigt nach 6 min", "report", "Zyklus")
        + tr("10:00:03", "gastzimmer", "1, 2, 3", "nicht bestätigt, Frist bis 13:00", "fail", "Zyklus")
        + tr("10:00:03", "telegram_familie", "–", "nicht prüfbar (kein Zustellnachweis)", "start", "Zyklus")
        + '<tr class="day"><td colspan="5">Mo, 2. Nov.</td></tr>' + tr("10:00:02", "gastzimmer", "1, 2, 3", "ausgefallen: Frist abgelaufen, Meldung an die Wartung gesendet", "fail", "Frist")
        + tr("09:41:10", "ipad_wohnzimmer", "1 Stiller Befehl", "bestätigt nach 5 s", "test", "Test")
        + "</tbody></table></div></div></div>";
      pop("mk-stats", true, body);
    },
    // 1b. Detailansicht eines Geräts (Aufbau 1:1 wie das Protokoll der HealthCheck-Dienste): Kopf mit Testknopf, drei Kacheln als Tabs, Zeitraum, Zahlen
    device(tab, rng) {
      window.__rng = rng === "7d" ? "7 Tage" : "1 Jahr";
      const week = rng === "7d";
      const bars = week ? [["Mo, 23.", "none"], ["Di, 24.", "none"], ["Mi, 25.", "test"], ["Do, 26.", "none"], ["Fr, 27.", "none"], ["Sa, 28.", "none"], ["So, 29.", "test"]] : [["Dez.", "s1"], ["Jan.", "s1"], ["Feb.", "s2"], ["März", "s1"], ["Apr.", "s3"], ["Mai", "s1"], ["Juni", "s2"], ["Juli", "s1"], ["Aug.", "miss"], ["Sep.", "miss"], ["Okt.", "s3"], ["Nov.", "s1"]];
      const COL = { s1: "#43a047", s2: "#26a69a", s3: "#fb8c00", miss: "#e53935", test: "#1e88e5", none: "#e4e7eb" };
      const W = 1000, H = 190, bw = 52, gap = (W - 60 - bars.length * bw) / (bars.length - 1);
      const secs = { s1: 4, s2: 14, s3: 360, miss: 0, test: 5, none: 0 };
      const verlauf = bars.map(([m, k], i) => '<rect x="' + (60 + i * (bw + gap)) + '" y="20" width="' + bw + '" height="120" rx="6" fill="' + COL[k] + '"/>'
        + '<rect x="' + (60 + i * (bw + gap)) + '" y="148" width="' + bw + '" height="10" rx="4" fill="' + COL[k] + '" opacity=".55"/>'
        + '<text x="' + (60 + i * (bw + gap) + bw / 2) + '" y="182" text-anchor="middle" font-size="13" fill="currentColor" opacity=".65">' + m + "</text>").join("");
      const lat = bars.map(([m, k], i) => { const v = secs[k]; const h = Math.max(6, Math.min(120, v <= 60 ? 20 + v * 1.4 : 120)); return '<rect x="' + (60 + i * (bw + gap)) + '" y="' + (140 - h) + '" width="' + bw + '" height="' + h + '" rx="6" fill="' + COL[k] + '"/>'
        + '<text x="' + (60 + i * (bw + gap) + bw / 2) + '" y="182" text-anchor="middle" font-size="13" fill="currentColor" opacity=".65">' + m + "</text>"; }).join("");
      const axis = '<line x1="56" x2="' + W + '" y1="140" y2="140" stroke="currentColor" opacity=".25"/><text x="0" y="144" font-size="12" fill="currentColor" opacity=".6">0</text>';
      const svgV = '<svg viewBox="0 0 ' + W + " " + H + '" style="width:100%;height:auto;color:var(--ag-text)">' + verlauf + "</svg>";
      const svgL = '<svg viewBox="0 0 ' + W + " " + H + '" style="width:100%;height:auto;color:var(--ag-text)"><text x="0" y="24" font-size="12" fill="currentColor" opacity=".6">60 s</text><line x1="56" x2="' + W + '" y1="20" y2="20" stroke="currentColor" opacity=".15" stroke-dasharray="4 4"/>' + axis + lat + "</svg>";
      const legend = '<div class="mk-leg" style="margin:8px 0 0"><span><i style="background:#43a047"></i>Stufe 1 · Stiller Befehl</span><span><i style="background:#26a69a"></i>Stufe 2 · Bild-Abruf</span><span><i style="background:#fb8c00"></i>Stufe 3 · Push-Aktion</span><span><i style="background:#e53935"></i>ausgefallen</span><span><i style="background:#1e88e5"></i>Test</span><span><i style="background:#e4e7eb"></i>keine Prüfung</span></div>';
      const info = (label, value, copy) => '<div class="ag-setrow"><div class="ag-settx"><small>' + label + "</small><b style=\"font-family:ui-monospace,Menlo,monospace;font-size:13.5px;overflow-wrap:anywhere\">" + esc(value) + "</b></div>" + (copy ? copyBtn(value, label + " kopieren") : "") + "</div>";
      const infoCard = '<div class="ag-card ag-setlist" style="margin-top:14px">'
        + info("Dienst", "notify.mobile_app_ipad_wohnzimmer", true) + info("Gerät in Home Assistant", "iPad Wohnzimmer", false) + info("Geräte-Kennung", "9c40e7b1d35a42f6a8d1e02b5f7c3a96", true)
        + info("Benutzer", "Familie (gemeinsames Gerät)", false) + info("App", "Home Assistant Companion 2026.11 · iPadOS 19.1", false) + info("Zuletzt gesehen", "heute 13:12", false)
        + '<div class="ag-setrow"><div class="ag-settx"><small>Zustellnachweis</small><b>Stufe 1, 2 und 3 möglich</b></div><span class="mk-st ok">' + ic("check", 14) + "geeignet</span></div></div>"
        + '<div class="mk-note" style="margin-top:12px">' + ic("lockClosed", 18) + "<span>Nie angezeigt und nie kopierbar: die Webhook-Kennung und der Push-Schlüssel des Geräts (sie sind Geheimnisse).</span></div>";
      const ev = (t, col, text, m, d, by) => "<tr><td>" + t + '</td><td><span class="ag-sv-ev"><span class="ag-sv-dot" style="background:' + col + '"></span>' + text + "</span></td><td>" + m + "</td><td>" + d + '</td><td><span class="ag-sv-tag">' + by + "</span></td></tr>";
      const list = '<div class="ag-sv-list"><div class="ag-sv-lbar"><div class="ag-seg small ag-sv-panes"><button class="on"><span>Ereignisse<span class="ag-sv-n">6</span></span></button><button><span>Alle Prüfungen<span class="ag-sv-n">12</span></span></button></div>'
        + '<label class="list-search">' + ic("search", 18) + '<input type="search" placeholder="Ereignisse durchsuchen" autocomplete="off"></label></div>'
        + '<div class="ag-sv-rows"><table class="ag-sv-table"><thead><tr><th class="c1">Zeit</th><th>Ereignis</th><th class="c5">Methode</th><th class="c5">Dauer</th><th class="c6">Auslöser</th></tr></thead><tbody>'
        + (week ? ev("So, 29. Nov. 09:41", "#1e88e5", "Test: bestätigt", "1 Stiller Befehl", "5 s", "Test") + ev("Mi, 25. Nov. 14:05", "#1e88e5", "Test: bestätigt", "1 Stiller Befehl", "4 s", "Test") : ''
          + '<tr class="day"><td colspan="5">So, 1. Nov.</td></tr>'
        + ev("10:00:03", "#43a047", "Bestätigt", "1 Stiller Befehl", "4 s", "Zyklus")
        + '<tr class="day"><td colspan="5">So, 4. Okt.</td></tr>'
        + ev("10:00:03", "#fb8c00", "Bestätigt, Stufe 1 und 2 ohne Antwort", "3 Push-Aktion", "6 min", "Zyklus")
        + '<tr class="day"><td colspan="5">Mo, 7. Sep.</td></tr>'
        + ev("10:00:02", "#e53935", "Ausgefallen: Frist abgelaufen, Meldung an die Wartung gesendet", "1, 2, 3", "–", "Frist")
        + '<tr class="day"><td colspan="5">So, 6. Sep.</td></tr>'
        + ev("10:00:03", "#e53935", "Nicht bestätigt, Frist bis 13:00", "1, 2, 3", "–", "Zyklus")
        + '<tr class="day"><td colspan="5">So, 7. Juni</td></tr>'
        + ev("10:00:03", "#26a69a", "Bestätigt, Stufe 1 ohne Antwort", "2 Bild-Abruf", "14 s", "Zyklus")
        + '<tr class="day"><td colspan="5">Mi, 21. Okt.</td></tr>'
        + ev("09:41:10", "#1e88e5", "Test: bestätigt", "1 Stiller Befehl", "5 s", "Test")
          )
        + "</tbody></table></div></div>";
      const t = (icon, small, b, k) => tile(icon, small, b, tab === k);
      const body = X + '<div class="ag-sv ag-hl"><div class="ag-sv-fix"><div class="ag-sv-head"><span class="ag-oav ' + TINT + '">' + ic("peopleGroup", 24) + "</span>"
        + '<div class="ag-sv-ttl"><button type="button" class="ag-hl-pick"><b>ipad_wohnzimmer</b>' + ic("arrowDown", 16) + "</button><small>Familie · monatlich, am ersten Sonntag 10:00</small></div><span class=\"ag-sv-pill\" style=\"background:color-mix(in srgb,var(--ag-success) 16%,transparent);color:var(--ag-success)\">erreichbar</span>"
        + '<div class="ag-wf-btns ag-hcbtns ag-sv-ha ag-hl-acts"><button type="button" class="ag-iconbtn" title="Prüfung jetzt starten" aria-label="Prüfung jetzt starten">' + ic("play", 20) + "</button></div></div>"
        + '<div class="ag-seg ag-sv-tiles n3">' + t("history", "Verlauf", "bestätigt seit So, 1. Nov.", "history") + t("timer", "Bestätigungszeit", "6 min", "latency") + t("cellphoneCheck", "Gerät", "iPad Wohnzimmer", "device") + "</div>"
        + (tab === "device" ? infoCard
          : '<div class="ag-seg ag-sv-range">' + RANGES.map((x) => '<button type="button" class="' + (x === (window.__rng || "1 Jahr") ? "on" : "") + '">' + x + "</button>").join("") + "</div>"
          + (week ? '<div class="ag-sv-kpis"><div class="ag-sv-kpi"><b>100 %</b><span>bestätigt</span></div><div class="ag-sv-kpi"><b>2</b><span>Prüfungen (Tests)</span></div><div class="ag-sv-kpi"><b>0</b><span>ausgefallen</span></div><div class="ag-sv-kpi"><b>5 s</b><span>im Mittel</span></div></div>' : '<div class="ag-sv-kpis"><div class="ag-sv-kpi"><b>83 %</b><span>bestätigt</span></div><div class="ag-sv-kpi"><b>12</b><span>Prüfungen</span></div><div class="ag-sv-kpi"><b>3</b><span>Stufe 2 oder 3</span></div><div class="ag-sv-kpi"><b>2</b><span>ausgefallen</span></div><div class="ag-sv-kpi"><b>4 s</b><span>Stufe 1 im Mittel</span></div></div>')
          + '<div class="ag-sv-chart">' + (tab === "latency" ? svgL : svgV) + "</div>" + legend)
        + "</div>" + (tab === "device" ? "" : list) + "</div>";
      pop("mk-device", true, body);
    },
    // 2. Einstellungen einer Gruppe: Rhythmus frei wählbar, Standard monatlich, Sonntag
    form(ha, stages) {
      const st = stages || [1, 2, 3];
      const WAIT = { 1: "1 Minute", 2: "3 Minuten", 3: "30 Minuten" };
      const NAME = { 1: "ein stiller Befehl (unsichtbar)", 2: "eine Meldung mit Bild (wenn möglich ohne Ton)", 3: "die Push-Aktion mit Ton" };
      const quiet = st.filter((x) => x < 3);
      // Ablauf in Worten: ergänzt sich mit den gewählten Stufen (im Panel gleich berechnet, hier nur gezeigt)
      const flow = [];
      st.forEach((x, i) => flow.push(i === 0 ? "Zuerst " + NAME[x] + "." : "Antwortet das Handy nicht (Wartezeit " + WAIT[st[i - 1]] + "), folgt " + NAME[x] + "."));
      flow.push("Antwortet es auch danach nicht (nach " + WAIT[st[st.length - 1]] + "), beginnt die Frist von 3 Stunden.");
      flow.push(quiet.length ? "Während der Frist wiederholt Alarmageddon " + (quiet.length === 2 ? "die Stufen 1 und 2" : "Stufe " + quiet[0]) + " alle 15 Minuten." : "Es gibt keine automatische Wiederholung: die Frist läuft nur ab.");
      if (st.includes(3)) flow.push("Die Push-Aktion bleibt stehen und zählt, wenn sie innerhalb der Frist gewählt wird.");
      flow.push("Meldet sich das Handy bis dahin nicht, gilt es als ausgefallen.");
      const only3 = st.length === 1 && st[0] === 3;
      const row = (n, color, title, text) => '<li style="' + (st.includes(n) ? "" : "opacity:.5") + '"><span class="n" style="background:' + color + '">' + n + '</span><button class="ag-toggle ' + (st.includes(n) ? "on" : "") + '" role="switch" aria-checked="' + st.includes(n) + '" aria-label="Stufe ' + n + '"></button><div><b>' + title + (st.includes(n) ? "" : " (aus)") + "</b><small>" + text + "</small></div></li>";
      const seg = (items, on) => '<div class="ag-seg" style="margin-top:6px">' + items.map((x, i) => '<button type="button" class="' + (i === on ? "on" : "") + '">' + x + "</button>").join("") + "</div>";
      const body = '<div class="ag-dlg-body ag-codeform">' + iconTitle("peopleGroup", TINT, ha ? "Gruppe von Home Assistant" : "Gruppe bearbeiten")
        + chapter("Name", '<input class="ag-input" value="' + (ha ? "alle_handys" : "Familie") + '" disabled style="width:100%;box-sizing:border-box"><small class="ag-t2">' + (ha ? "Name und Mitglieder dieser Gruppe ändern sich nur in der Konfiguration von Home Assistant. Hier stellst du nur die Empfangsprüfung ein." : "Der Name ist der Dienstname und bleibt fest.") + "</small>")
        + chapter("Mitglieder", '<div class="mk-row" style="margin-top:0">' + (ha ? MEM.slice(0, 3) : MEM).map(([n]) => '<span class="ag-rpill">' + ic("bell", 14) + "<span>" + esc(n) + "</span></span>").join("") + "</div>" + (ha ? '<small class="ag-t2" style="display:flex;gap:6px;align-items:center;margin-top:8px">' + ic("lockClosed", 14) + "Nur lesbar</small>" : ""))
        + chapter("Empfangsprüfung", '<div class="ag-card ag-setlist"><div class="ag-setrow"><span class="ag-oav ' + TINT + '">' + ic("signal", 20) + '</span><button class="ag-toggle on" role="switch" aria-checked="true" aria-label="Empfang prüfen"></button><div class="ag-settx"><b>Empfang prüfen</b><small>Prüft regelmässig, ob die Meldungen bei jedem Handy dieser Gruppe ankommen.</small></div></div></div>'
          + '<div class="mk-row"><label>Rhythmus<br><select class="ag-input"><option>Wöchentlich</option><option selected>Monatlich (Standard)</option><option>Alle 3 Monate</option><option>Alle 6 Monate</option><option>Jährlich</option></select></label><label>Wochentag<br><select class="ag-input"><option>Sonntag</option></select></label><label>Uhrzeit<br><input class="ag-input" type="time" value="10:00"></label></div>'
          + '<small class="ag-t2" style="display:block;margin-top:6px">Monatlich: am ersten Sonntag des Monats. Die Prüfung läuft nur nach diesem Zeitplan, nie beim Scharfschalten.</small>')
        + chapter("Stufen", '<ol class="mk-steps">'
          + row(1, "#43a047", "Stiller Befehl", "Das Handy meldet sich von selbst, ohne dass jemand etwas sieht.")
          + row(2, "#26a69a", "Bild-Abruf", "Eine sichtbare Meldung mit einem kleinen Bild (wenn möglich ohne Ton): Lädt das Handy das Bild, ist der Empfang bestätigt. Sie verschwindet danach von selbst.")
          + row(3, "#fb8c00", "Push-Aktion \"Habe ich erhalten\"", "Eine Push-Meldung mit Ton und der Aktion \"Habe ich erhalten\". Sie bleibt stehen, bis jemand die Aktion wählt.") + "</ol>"
          + '<div class="mk-note" style="background:color-mix(in srgb,var(--ag-primary) 10%,transparent);color:var(--ag-text)">' + ic("info", 18) + "<span><b>So läuft es ab:</b> " + esc(flow.join(" ")) + "</span></div>"
          + (only3 ? '<div class="mk-note">' + ic("alert", 18) + "<span>Nur Stufe 3: Bei jeder Prüfung muss jemand die Push-Aktion wählen. Ohne Wiederholung läuft nur die Frist ab.</span></div>" : "")
          + '<small class="ag-t2" style="display:block;margin-top:10px">Mindestens eine Stufe bleibt an.</small>')
        + chapter("Ausfall gilt nach", '<div class="mk-row" style="margin-top:0"><input class="ag-input" type="number" min="1" value="3" style="width:90px" aria-label="Zeit"><select class="ag-input" aria-label="Einheit"><option>Minuten</option><option selected>Stunden</option><option>Tage</option></select></div>'
          + '<small class="ag-t2" style="display:block;margin-top:8px">So lange hat ein Handy nach den gewählten Stufen noch Zeit, sich zu melden (zum Beispiel, indem die Push-Aktion noch gewählt wird). Von 1 Minute bis 14 Tage. Danach gilt es als ausgefallen.</small>'
          + '<div class="mk-note">' + ic("alert", 18) + "<span>Ein ausgefallenes Handy löst dasselbe aus wie jeder andere Befund des Selbsttests: Der Selbsttest schlägt an, die Wartungs-Empfänger erhalten eine Meldung, und die HealthCheck-Dienste melden den Fehler. Dienste ohne Zustellnachweis (zum Beispiel Telegram) werden nicht geprüft und gelten nie als ausgefallen.</span></div>")
        + '<div class="ag-dlg-btns"><button class="ag-btn">Abbrechen</button><button class="ag-btn primary">' + ic("check", 18) + "Speichern</button></div></div>";
      pop("mk-form", true, body);
    },
    // 3. Gruppenliste mit Zustand der Empfangsprüfung je Gruppe
    list() {
      const row = (n, mem, st, sub) => '<div class="ag-card" style="padding:12px 14px;display:grid;grid-template-columns:auto 1fr auto;gap:2px 12px;align-items:center;margin-bottom:10px"><span class="ag-oav ' + TINT + '" style="grid-row:1/span 2">' + ic("peopleGroup", 20) + "</span><b>" + n + "</b>" + st
        + '<small class="ag-t2" style="grid-column:2/span 2">' + mem + "</small>" + (sub ? '<small class="ag-t2" style="grid-column:2/span 2">' + sub + "</small>" : "") + "</div>";
      const okp = '<span class="mk-st ok">' + ic("check", 14) + "alle erreichbar</span>";
      const bad = '<span class="mk-st bad">' + ic("alert", 14) + "1 ausgefallen</span>";
      const off = '<span class="mk-st na">Prüfung aus</span>';
      const body = '<div class="ag-dlg-body ag-code-pop"><div class="ag-pop-head">' + iconTitle("peopleGroup", TINT, "Empfängergruppen") + "</div>"
        + row("Familie", "4 Handys · 1 ohne Zustellnachweis", bad, "Zuletzt geprüft heute 10:00 · nächste Prüfung So, 6. Dez. · monatlich")
        + row("Gäste", "2 Handys", okp, "Zuletzt geprüft 1. Nov. · nächste Prüfung So, 6. Dez. · monatlich")
        + row("Wartung", "1 Handy", off, "") + '<div class="ag-dlg-btns"><button class="ag-btn">Schliessen</button><button class="ag-btn primary">' + ic("plus", 18) + "Gruppe hinzufügen</button></div></div>";
      pop("mk-list", true, body);
    },
    // 4. Übersicht: Befund in der Statuskachel
    overview() {
      const hit = [...r.querySelectorAll("*")].find((e) => e.children.length < 6 && /Selbsttest/.test(e.textContent || "") && e.closest(".ag-card") && e.tagName !== "STYLE" && (e.textContent || "").length < 80);
      if (!hit) return 0;
      const row = hit.closest("button, .ag-stat-row, .ag-row, div");
      row.innerHTML = row.innerHTML.replace(/Selbsttest[^<]*/, "Selbsttest: 1 Problem").replace(/geprüft vor[^<]*/, "Empfang: Gastzimmer in der Gruppe Familie ausgefallen");
      row.querySelectorAll(".ag-oav").forEach((o) => { o.style.background = "color-mix(in srgb, var(--ag-error) 16%, transparent)"; o.style.color = "var(--ag-error)"; });
      return 1;
    },
    show(id) { r.getElementById(id).showModal(); r.activeElement?.blur?.(); },
  };
  return 1;
}


// Läuft im Browser: das echte Fenster "Empfängergruppen" ergänzen (Stift bei Gruppen von Home Assistant, Kontrollkästchen für nicht verwendete Gruppen)
async function browserList(r, checked) {
  const { ic } = await import(new URL("/alarmageddon_panel/common.js", location.href).href);
  const d = r.getElementById("ag-grouplist");
  const css = document.createElement("style");
  css.textContent = ".mk-check{display:flex;align-items:center;gap:10px;margin:2px 4px 0;padding:6px 0;cursor:pointer;font-size:14px;width:100%}.mk-check .ag-box{flex:none}.mk-unused{opacity:.72}";
  r.appendChild(css);
  // Stift: derselbe Knopf wie bei den eigenen Gruppen, bei Gruppen von Home Assistant ohne Papierkorb (sie lassen sich dort nicht entfernen)
  const pencil = d.querySelector('tr[data-group="g_familie"] [data-grp="edit"]');
  const acts = (td, title) => { td.innerHTML = '<div class="ag-wf-btns ag-codebtns"></div>'; const b = pencil.cloneNode(true); b.title = title; b.setAttribute("aria-label", title); td.firstChild.appendChild(b); };
  // Testknopf (Play) je Gruppe: nur bedienbar, wenn die Empfangsprüfung dieser Gruppe an ist (sonst gedimmt und gesperrt)
  const play = (on, name) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "ag-iconbtn";
    b.title = on ? "Prüfung jetzt starten: " + name : "Prüfung ist aus: " + name;
    b.setAttribute("aria-label", b.title);
    b.disabled = !on;
    if (!on) b.style.opacity = ".3";
    b.innerHTML = ic("play", 20);
    return b;
  };
  d.querySelector('tr[data-group="g_familie"] .ag-wf-btns').prepend(play(true, "Familie"));
  d.querySelector('tr[data-group="g_gaeste"] .ag-wf-btns').prepend(play(true, "Gäste"));
  d.querySelector('tr[data-group="g_wartung"] .ag-wf-btns').prepend(play(false, "Wartung"));
  const ha = d.querySelector('tr[data-group="ha:alle_handys"]');
  acts(ha.querySelector("td.ag-acts"), "Empfangsprüfung einstellen: alle_handys");
  ha.querySelector(".ag-wf-btns").prepend(play(true, "alle_handys"));
  // Eine zweite Gruppe von Home Assistant, die niemand als Empfänger verwendet: nur mit dem Kontrollkästchen sichtbar
  if (checked) {
    const un = ha.cloneNode(true);
    un.dataset.group = "ha:telegram_alarm";
    un.classList.add("mk-unused");
    un.querySelector("b").textContent = "telegram_alarm";
    un.querySelector(".ag-grp-svc").textContent = "notify.telegram_alarm";
    un.querySelectorAll(".ag-grp-mem").forEach((m) => { m.innerHTML = '<span class="ag-rpill">' + ic("bell", 14) + "<span>telegram_familie</span></span>"; });
    const badge = document.createElement("span");
    badge.className = "ag-grp-badge";
    badge.textContent = "Nicht verwendet";
    un.querySelector(".ag-grp-lock-ic").after(badge);
    acts(un.querySelector("td.ag-acts"), "Empfangsprüfung einstellen: telegram_alarm");
    un.querySelector(".ag-wf-btns").prepend(play(false, "telegram_alarm"));
    ha.after(un);
  }
  // Kontrollkästchen unter den Pillen (kein Filter): aus ist die Voreinstellung
  const tools = d.querySelector(".ag-pop-tools");
  const lab = document.createElement("button");
  lab.type = "button";
  lab.className = "ag-erow mk-check " + (checked ? "on" : "");
  lab.setAttribute("role", "checkbox");
  lab.setAttribute("aria-checked", String(checked));
  lab.style.cssText = "border:0;background:transparent;text-align:left";
  lab.innerHTML = '<span class="ag-box ' + (checked ? "on" : "") + '">' + (checked ? ic("check", 18) : "") + "</span><span>Nicht verwendete Gruppen anzeigen</span>";
  tools.insertAdjacentElement("afterend", lab);
  if (checked) {
    const chips = [...tools.querySelectorAll(".ag-chip")];
    const n = (c, v) => { const t = [...c.childNodes].find((x) => x.nodeType === 3 && /\d/.test(x.textContent)); if (t) t.textContent = t.textContent.replace(/\d+/, v); };
    n(chips[0], 5);
    n(chips[2], 2);
  }
  return 1;
}

const server = await startServer(PORT);
const browser = await launch();
const shots = [];
const SETUP = `return (${browserSetup.toString()})(r)`;
const LIST = (checked) => `return (${browserList.toString()})(r, ${checked})`;

for (const mobile of [false, true]) {
  const dev = mobile ? "handy" : "desktop";
  const mk = () => open(browser, { lang: "de", tab: "config", prefs: { sub: "notify" }, mobile, size: mobile ? null : { width: 1400, height: 1000 } });
  for (const [id, call, args, scroll] of [["1-gruppe", "stats", []], ["2-geraet-verlauf", "device", ["history"]], ["2b-geraet-verlauf-7tage", "device", ["history", "7d"]], ["3-geraet-zeit", "device", ["latency"]], ["4-geraet-info", "device", ["device"]], ["5-einstellungen", "form", []], ["5c-einstellungen-frist", "form", [], true], ["5d-einstellungen-ohne-stufe-1", "form", [false, [2, 3]], true], ["5e-einstellungen-nur-stufe-3", "form", [false, [3]], true], ["6-liste", "list", []]]) {
    const s = await mk();
    await s.page.waitForTimeout(1000);
    await s.ev(SETUP);
    const win = call === "stats" ? "stats" : call === "device" ? "device" : call;
    await s.ev(`window.__mk.${call}(${args.map((x) => JSON.stringify(x)).join(",")}); window.__mk.show('mk-${win}'); return 1`);
    await s.page.waitForTimeout(500);
    if (scroll) {
      await s.ev("const d=r.getElementById('mk-" + win + "'); [d, ...d.querySelectorAll('*')].forEach((e) => { if (e.scrollHeight > e.clientHeight + 4) e.scrollTop = e.scrollHeight; }); return 1");
      await s.page.waitForTimeout(300);
    }
    await s.page.screenshot({ path: `${out}${id}-${dev}.png` });
    shots.push(`${id}-${dev}`);
    await s.ctx.close();
  }
  // 6b. Das echte Fenster mit Stift und Kontrollkästchen (aus und an), 5b. Formular einer Gruppe von Home Assistant
  for (const checked of [false, true]) {
    const l = await open(browser, { lang: "de", tab: "config", prefs: { sub: "notify" }, query: "&groups=sample", mobile, size: mobile ? null : { width: 1400, height: 1000 } });
    await l.page.waitForTimeout(1200);
    await l.ev("r.querySelector('[data-grp=\"open\"]').click(); return 1");
    await l.page.waitForTimeout(700);
    await l.ev(LIST(checked));
    await l.page.waitForTimeout(400);
    await l.page.screenshot({ path: `${out}6b-liste-${checked ? "alle" : "verwendet"}-${dev}.png` });
    shots.push(`6b-liste-${checked ? "alle" : "verwendet"}-${dev}`);
    await l.ctx.close();
  }
  {
    const f = await mk();
    await f.page.waitForTimeout(1000);
    await f.ev(SETUP);
    await f.ev("window.__mk.form(true); window.__mk.show('mk-form'); return 1");
    await f.page.waitForTimeout(500);
    await f.page.screenshot({ path: `${out}5b-einstellungen-ha-${dev}.png` });
    shots.push(`5b-einstellungen-ha-${dev}`);
    await f.ctx.close();
  }
  // 4. Übersicht mit dem Befund (der Nachbau zeigt die Statuskachel auf der Übersicht)
  const o = await open(browser, { lang: "de", tab: "overview", mobile, size: mobile ? null : { width: 1400, height: 1000 } });
  await o.page.waitForTimeout(1200);
  await o.ev(SETUP);
  const ok = await o.ev("return window.__mk.overview()");
  if (ok) {
    await o.page.waitForTimeout(400);
    await o.page.screenshot({ path: `${out}7-uebersicht-${dev}.png` });
    shots.push(`7-uebersicht-${dev}`);
  } else console.log("Übersicht: Zeile nicht gefunden");
  await o.ctx.close();
}

await browser.close();
server.close();
console.log("Bilder:", shots.join(", "));
