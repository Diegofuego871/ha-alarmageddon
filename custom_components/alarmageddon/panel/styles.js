// Stile des Panels (Shadow DOM). Farben aus den Theme-Variablen von HA, Präfix --ag- (docs/DESIGN.md).
// Klassennamen mit eigenem Präfix, damit nichts kollidiert (LEARNINGS: gängige Namen haben Layouts zerschossen).

// Zauberstab-Welle (Wunsch des Nutzers 2026-11-21: "wie in einem Comic", alles vom Stab ausgelöst, ohne Pausen): der Stab macht einen Schwung im Kreis und
// schnippt zum Punkt; schon beim Schnippen gleiten die Sterne hin und werden vom Punkt eingesogen (er schwillt mit jedem Stern an); kaum ist der letzte
// drin, rast der Punkt als Komet los, dreht eine Runde, blitzt bei der Ankunft auf und explodiert in einem Ring, und im selben Augenblick werden die
// Sterne an ihrem Platz langsam wieder eingeblendet. Jeder Teil beginnt, wenn der vorige endet. Zeiten in Millisekunden; WAVE_LEN_MS im Panel liegt darüber.
const WAVE = { swing: 1100, suck: 800, comet: 1300, fade: 900, total: 3900 };
// Mittelpunkte der Sterne und des Punktes in Einheiten des Symbols (viewBox 24, Symbol 22 px, gemessen im Nachbau): Ziel der Sterne ist der Punkt
const WAVE_DOT = [26.7, -2.7];
const WAVE_STAR_AT = [[7.5, 4.5], [19.5, 4.5], [19.5, 16.5]];
const pc = (ms) => `${(Math.round((ms / WAVE.total) * 100000) / 1000).toString()}%`;
// Je Stern: Abstand zum Punkt, Start des Einsaugens (leicht versetzt), Flugzeit (weiter weg = länger), Ankunft
const WAVE_FLY = WAVE_STAR_AT.map(([x, y], i) => {
  const dx = Math.round((WAVE_DOT[0] - x) * 10) / 10;
  const dy = Math.round((WAVE_DOT[1] - y) * 10) / 10;
  const dist = Math.hypot(dx, dy);
  const start = WAVE.suck + [40, 0, 80][i];
  const arrive = Math.round(start + 380 + dist * 9);
  return { dx, dy, start, arrive };
});
const WAVE_LAUNCH = Math.max(...WAVE_FLY.map((f) => f.arrive)); // der letzte Stern ist drin: der Komet rast los
const WAVE_BOOM = WAVE_LAUNCH + WAVE.comet; // Ankunft, Aufblitzen und Explosion; die Sterne kommen zurück
// Wieder eingeblendet, von innen nach aussen: zuerst der Stern, der dem Punkt am nächsten ist
const WAVE_BACK = WAVE_FLY.map((f) => WAVE_BOOM + 110 * [...WAVE_FLY].sort((p, q) => p.arrive - q.arrive).indexOf(f));
// Der Punkt bleibt immer sichtbar (Wunsch des Nutzers): er schwillt mit jedem eingesogenen Stern an, fährt dann selbst als Kopf des Kometen einmal um den
// Knopf (Drehung um die Mitte des Knopfes, gleiche Kurve wie der Schweif; Mitte des Knopfes liegt (-9, 18) px vom Mittelpunkt des Punktes entfernt:
// translate(v) rotate() translate(-v) dreht um diesen Punkt, scale() wirkt davor am Punkt selbst), blitzt bei der Ankunft auf und setzt sich
// Drehung des Trägers: ruht bis zum Start, dann einmal um den Knopf (Kurve wie sie zu einem Kometen passt: langsam an, schnell, sanft an)
const WAVE_ORBIT = `0%, ${pc(WAVE_LAUNCH)} { transform: rotate(0deg); animation-timing-function: cubic-bezier(.5, 0, .3, 1) }
  ${pc(WAVE_BOOM)}, 100% { transform: rotate(360deg) }`;
const WAVE_LAND = (() => {
  const hits = WAVE_FLY.map((f) => f.arrive).sort((p, q) => p - q);
  const glow = (n) => `0 0 ${2 + 2 * n}px ${Math.round(n * 0.6 * 10) / 10}px color-mix(in srgb, var(--ag-primary) 60%, #fff)`;
  const tf = (deg, sc) => `scale(${sc})`;
  const rows = [`0%, ${pc(hits[0] - 1)} { transform: ${tf(0, 1)}; box-shadow: 0 0 0 0 transparent; filter: none }`];
  hits.forEach((t, n) => {
    rows.push(`${pc(t)} { transform: ${tf(0, (1.2 + n * 0.12).toFixed(2))}; box-shadow: ${glow(n + 1)}; filter: brightness(${(1.2 + n * 0.15).toFixed(2)}) }`);
    if (n < hits.length - 1) rows.push(`${pc(t + 50)} { transform: ${tf(0, (1.1 + n * 0.12).toFixed(2))}; box-shadow: ${glow(n)}; filter: brightness(1.1) }`);
  });
  // Start der Runde: der Punkt hat seine volle Grösse und rast los (Kurve wie der Schweif)
  rows.push(`${pc(WAVE_LAUNCH)} { transform: ${tf(0, 1.2)}; box-shadow: ${glow(1)}; filter: brightness(1.3); animation-timing-function: cubic-bezier(.5, 0, .3, 1) }`);
  rows.push(`${pc(WAVE_BOOM - 1)} { transform: ${tf(360, 1.2)}; box-shadow: ${glow(1)}; filter: brightness(1.3) }`);
  rows.push(`${pc(WAVE_BOOM)} { transform: ${tf(360, 2.2)}; box-shadow: 0 0 10px 4px color-mix(in srgb, var(--ag-primary) 70%, #fff); filter: brightness(1.8) }`);
  rows.push(`${pc(WAVE_BOOM + 250)} { transform: ${tf(360, 1.3)}; box-shadow: 0 0 8px 3px transparent; filter: brightness(1.3) }`);
  rows.push(`${pc(WAVE_BOOM + 600)}, 100% { transform: ${tf(360, 1)}; box-shadow: 0 0 0 0 transparent; filter: none }`);
  return rows.join("\n  ");
})();
// Je Stern eine Zeitleiste: ruhig, beim Schnippen eingesogen (erst langsam, dann immer schneller, kleiner werdend und sich drehend), weg, bei der
// Explosion an seinem Platz langsam eingeblendet (mit leichtem Schimmer)
const WAVE_STARS = WAVE_FLY.map((f, i) => {
  const b = WAVE_BACK[i];
  const gone = `translate(${f.dx}px, ${f.dy}px) scale(0) rotate(220deg)`;
  const move = [
    `0%, ${pc(f.start)} { transform: none; animation-timing-function: cubic-bezier(.55, 0, .9, .35) }`,
    `${pc(f.arrive)}, ${pc(b - 1)} { transform: ${gone} }`,
    `${pc(b)} { transform: scale(.45) rotate(-30deg); animation-timing-function: cubic-bezier(.2, .7, .3, 1) }`,
    `${pc(b + WAVE.fade * 0.6)} { transform: scale(1.12) rotate(4deg) }`,
    `${pc(b + WAVE.fade)}, 100% { transform: none }`,
  ].join("\n  ");
  const fade = [
    `0%, ${pc(f.arrive - 120)} { opacity: 1 }`,
    `${pc(f.arrive)}, ${pc(b)} { opacity: 0 }`,
    `${pc(b + WAVE.fade * 0.45)} { opacity: .8 }`,
    `${pc(b + WAVE.fade * 0.7)} { opacity: .55 }`,
    `${pc(b + WAVE.fade)}, 100% { opacity: 1 }`,
  ].join("\n  ");
  return `@keyframes ag-wz-star${i} {\n  ${move} }\n@keyframes ag-wz-fade${i} {\n  ${fade} }`;
}).join("\n");

export const CSS = `
:host {
  /* Unterer Sicherheitsabstand (Home-Balken des iPhones). Seit 1.189.1 setzt das Panel ihn auf 0, wenn Home Assistant das iframe schon über dem Balken
     enden lässt (hass-subpage hält den Bereich selbst frei): sonst fehlte der Platz doppelt (Meldung des Nutzers 2026-12-09) */
  --ag-sb: env(safe-area-inset-bottom, 0px);
  --ag-sbf: var(--ag-sb); /* Abstand unter Knöpfen am unteren Rand (am Handy mindestens 18 px, 2.7.0) */
  /* Oberer Sicherheitsabstand (Statusleiste): nur im eigenen Panel (2.0.0), im iframe-Panel liegt der Kopf von Home Assistant darüber */
  --ag-st: 0px;
  --ag-card: var(--card-background-color, #fff);
  --ag-bg: var(--primary-background-color, #f4f6f9);
  --ag-text: var(--primary-text-color, #1f2328);
  --ag-text2: var(--secondary-text-color, #6b7280);
  --ag-text3: var(--disabled-text-color, #a3a9b3);
  --ag-divider: var(--divider-color, rgba(15,23,42,.09));
  --ag-primary: var(--primary-color, #03a9f4);
  --ag-success: var(--success-color, #2e9e4f);
  --ag-warning: var(--warning-color, #f59e0b);
  --ag-error: var(--error-color, #e5484d);
  --ag-subtle: color-mix(in srgb, var(--ag-text) 5%, var(--ag-card));
  --ag-seg-alarm: #d32f2f; /* wie die Zone "Alarm" im Ablauf (.ag-wf-main) */
  --ag-seg-monitor: #e9962f;
  --ag-hover: color-mix(in srgb, var(--ag-text) 4%, var(--ag-card));
  --ag-primary-soft: color-mix(in srgb, var(--ag-primary) 14%, transparent);
  --ag-success-soft: color-mix(in srgb, var(--ag-success) 15%, transparent);
  --ag-warning-soft: color-mix(in srgb, var(--ag-warning) 18%, transparent);
  --ag-error-soft: color-mix(in srgb, var(--ag-error) 13%, transparent);
  --ag-warning-text: color-mix(in srgb, var(--ag-warning) 70%, var(--ag-text));
  /* Bewegung und offen auf dem Plan: seit 1.136.0 die Akzentfarbe (Entscheid des Nutzers 2026-12-04; 1.135.0 ein festes Blau), gesetzt in _applyAccent
     über motionColor (ein festes Blau, wenn die Farbe des Themes grau, rot oder orange ist). Orange gehört der Wartung, Rot dem Alarm und der Störung. */
  --ag-motion: #1e88e5;
  --ag-motion-text: color-mix(in srgb, var(--ag-motion) 72%, var(--ag-text));
  --ag-shadow: 0 10px 30px rgba(0,0,0,.18);
  --ag-shadow-s: 0 1px 2px rgba(0,0,0,.06), 0 1px 8px rgba(0,0,0,.05);
  display: flex; flex-direction: column; height: 100%;
  font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, Roboto, system-ui, sans-serif));
  color: var(--ag-text); background: var(--ag-bg); font-size: 14px; -webkit-font-smoothing: antialiased;
}
* { box-sizing: border-box; }
button { font: inherit; color: inherit; }
.ag-ic { display: block; flex: none; }
.ag-t2 { color: var(--ag-text2); }

/* Einziger Scroll-Container (LEARNINGS: das iframe-Dokument scrollt nie selbst) */
.ag-content { flex: 1; overflow: auto; overscroll-behavior: contain; padding: 0 var(--ag-px) calc(32px + var(--ag-sb)); display: flex; flex-direction: column; gap: 18px; }
.ag-head { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
/* Fest beim Scrollen (Abstand und Ebene setzt _stickySync): eigener Grund, und ein Schatten in Grundfarbe deckt die Lücke darunter zu */
.ag-stk { position: sticky; background: var(--ag-bg); }
/* Der Grund reicht links und rechts bis an den Rand (1.183.0, Meldung des Nutzers 2026-12-08: "wenn ich runter scrolle, gibt es plötzlich eine Linie links und
   oberhalb der Spalte", in allen Reitern): sonst schaut neben den festen Kopfzeilen der Schatten der Karten hervor, die darunter durchlaufen (bis 1.182.x nur am Handy) */
.ag-content .ag-stk { box-shadow: calc(-1 * var(--ag-px)) 0 0 var(--ag-bg), var(--ag-px) 0 0 var(--ag-bg); }
.ag-stk:not(.ag-stk-last) { padding-bottom: var(--ag-gap, 18px); margin-bottom: calc(-1 * var(--ag-gap, 18px)); }
/* Auf sehr breiten Bildschirmen bleibt der Inhalt höchstens 1680 px breit, der Rest ist Weissraum links und rechts */
.ag-content > .ag-head { padding-top: 20px; }
:host([narrow]) .ag-content > .ag-head { padding-top: 12px; }
.ag-content { --ag-gap: 18px; --ag-px: max(24px, calc((100vw - 1680px) / 2)); }
:host([narrow]) .ag-content { --ag-gap: 12px; --ag-px: 12px; }
.ag-table-wrap.ag-stickwrap { overflow: visible; }
.ag-stickwrap .ag-table th { position: sticky; top: var(--ag-th-top, 0px); z-index: 15; background: var(--ag-card); }
.ag-stickwrap .ag-table.ag-ltable th { background: color-mix(in srgb, var(--ag-text) 6%, var(--ag-card)); }
.ag-stickwrap .ag-table tr:first-child th:first-child { border-top-left-radius: 18px; }
.ag-stickwrap .ag-table tr:first-child th:last-child { border-top-right-radius: 18px; }
.ag-grow { flex: 1; }

/* Reiterleiste mit gleitender Kapsel (Design-Regel Auswahlknöpfe) */
/* Reiterleisten wie in Device Panel (Design-Regel, gleiche Werte): gleich breite Felder, Fläche = 7 % Textfarbe über der Kartenfarbe, die gewählte Kapsel
   (.ag-pill, vom Panel gesetzt, gleitet mit leichtem Nachschwingen) in der Farbe des Seitengrunds mit Innenrand, gewählter Reiter in der Akzentfarbe.
   Grösse darf abweichen (kompakte Leisten sind so breit wie ihr Inhalt), Stil nie. Ab fünf Reitern auf dem Handy vier Spalten in Zeilen. */
.ag-seg { position: relative; display: inline-grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 2px; padding: 3px; border-radius: 14px; max-width: 100%;
  background: color-mix(in srgb, var(--ag-text) 7%, var(--ag-card)); isolation: isolate; }
.ag-seg > button { position: relative; z-index: 1; display: flex; align-items: center; justify-content: center; gap: 6px; min-width: 0; min-height: 36px; padding: 0 14px; white-space: nowrap;
  border: none; border-radius: 11px; background: none; color: color-mix(in srgb, var(--ag-text) 72%, transparent); font: inherit; font-size: 13.5px; text-align: center; cursor: pointer; transition: color .22s ease; }
.ag-seg > button:hover { color: var(--ag-text); }
.ag-seg > button.on { color: var(--ag-primary); font-weight: 500; }
.ag-seg > button:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: -2px; }
.ag-seg > button:disabled { cursor: default; opacity: .55; }
.ag-seg > button:active { transform: scale(0.97); transition: transform 100ms ease-out; }
.ag-pill { position: absolute; z-index: 0; left: 0; top: 0; border-radius: 11px; background: var(--ag-bg); pointer-events: none; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ag-text) 7%, transparent);
  transition: transform .46s cubic-bezier(.3, 1.35, .5, 1), width .46s cubic-bezier(.3, 1.35, .5, 1), height .46s cubic-bezier(.3, 1.35, .5, 1), opacity .46s ease; }
.ag-pill.go { opacity: .8; }
/* Kapsel greifen (1.163.0, Wunsch des Nutzers 2026-12-06): waagrecht gehört der gewählte Reiter dem Finger, senkrecht scrollt die Seite;
   beim Ziehen leuchtet der Reiter unter der Kapsel, der bisherige tritt zurück (bei den Reitern der Modi bleibt der Text neutral) */
.ag-seg > button.on { touch-action: pan-y; }
.ag-seg[data-seg-rows] > button.on { touch-action: none; }
.ag-seg.ag-seg-drag > button:active { transform: none; }
.ag-seg.ag-seg-drag:not(.ag-modeseg) > button.on:not(.ag-seg-near) { color: var(--ag-text2); font-weight: 400; }
.ag-seg.ag-seg-drag:not(.ag-modeseg) > button.ag-seg-near { color: var(--ag-primary); }
@media (prefers-reduced-motion: reduce) { .ag-pill, .ag-seg > button { transition: none; } }
/* Reiterleisten der Modi (Variante E der Mockups, 2026-11-16; seit 1.64.0 überall, Wunsch des Nutzers): Sensoren, Aktionen, Meldungen und Anlage,
   immer mit der Klasse ag-modeseg. Spur und Text bleiben neutral. Die Icons tragen die Farbe der Gruppe (Dunkelrot wie die Zone "Alarm" für die
   Modi und "Immer aktiv", Orange für "Überwachung"), nicht gewählte etwas gedämpft; der gewählte Reiter bekommt einen feinen Rand in der Farbe
   seiner Gruppe und ein volles Icon. Bis 1.63.0 nur in den Aktionen und nur mit dem Reiter "Überwachung". */
.ag-seg.ag-modeseg > button > svg { color: var(--ag-seg-alarm); opacity: .66; transition: opacity .22s ease; }
.ag-seg.ag-modeseg > button[data-trigger="monitor"] > svg { color: var(--ag-seg-monitor); opacity: .78; }
.ag-seg.ag-modeseg > button.on { color: var(--ag-text); }
.ag-seg.ag-modeseg > button.on > svg { opacity: 1; }
.ag-seg.ag-modeseg > .ag-pill { box-shadow: inset 0 0 0 1.5px var(--ag-seg-alarm); transition: transform .46s cubic-bezier(.3, 1.35, .5, 1), width .46s cubic-bezier(.3, 1.35, .5, 1), height .46s cubic-bezier(.3, 1.35, .5, 1), opacity .46s ease, box-shadow .22s ease; }
.ag-seg.ag-modeseg:has(> [data-trigger="monitor"].on) > .ag-pill { box-shadow: inset 0 0 0 1.5px var(--ag-seg-monitor); }
:host([dark]) { --ag-seg-alarm: #e04a47; --ag-seg-monitor: #f2a33a; }


.ag-card { background: var(--ag-card); border-radius: 18px; box-shadow: var(--ag-shadow-s); border: 1px solid var(--ag-divider); }
.ag-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 38px; padding: 0 16px; border-radius: 999px; border: 1px solid var(--ag-divider); background: var(--ag-card); color: var(--ag-text); font-weight: 500; white-space: nowrap; cursor: pointer; }
.ag-btn:hover { background: var(--ag-hover); }
.ag-btn.primary { background: var(--ag-primary); border-color: var(--ag-primary); color: #fff; }
.ag-btn.primary:hover { background: color-mix(in srgb, var(--ag-primary) 88%, #000); }
.ag-btn.danger { background: var(--ag-error); border-color: var(--ag-error); color: #fff; }
.ag-btn:disabled { opacity: .5; cursor: default; }
.ag-btn:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: 2px; }
/* Roter Knopf (Löschen, Entfernen, laufender Test): der Fokusring ist ebenfalls rot, nie die Akzentfarbe (1.162.1, Wunsch des Nutzers 2026-12-06:
   Rot ist reserviert, ein grüner Ring um einen roten Knopf verwirrt). Die Rückfrage setzt den Fokus beim Öffnen auf ihren Knopf, darum sieht man ihn sofort. */
.ag-btn.danger:focus-visible, .ag-btn-danger-text:focus-visible, .ag-btn.ag-running:focus-visible { outline-color: var(--ag-error); }
/* Knopf neben Filter-Pillen (1.92.0, Wunsch des Nutzers 2026-11-26: "wie dieser Button sich etwas mehr von den Pillen unterscheiden könnte? ohne grösser
   zu werden", Mockup docs/mockups/voreinstellungen-knopf-v1, Entscheid "mach A"): Ecken wie das Suchfeld statt runder Enden, das Symbol in der Kachel wie
   in den Zeilen der Einstellungen. Höhe wie jeder Knopf (38 px), nicht breiter. */
.ag-btn.ag-toolbtn { border-radius: 12px; padding: 0 14px 0 6px; gap: 8px; }
.ag-btn.ag-toolbtn > svg { box-sizing: content-box; padding: 4px; border-radius: 8px; background: var(--ag-primary-soft); color: var(--ag-primary); flex: none; }
/* Steuerknöpfe im Plan-Editor (1.165.0, Wunsch des Nutzers 2026-12-06: "eher eckig, nicht wie eine Filterpille"): derselbe Knopf; ein Schalter wie
   "Raster" zeigt "an" mit Rahmen und gefüllter Kachel in der Akzentfarbe */
.ag-btn.ag-toolbtn[aria-pressed="true"] { border-color: var(--ag-primary); background: var(--ag-primary-soft); color: var(--ag-primary); }
.ag-btn.ag-toolbtn[aria-pressed="true"] > svg { background: var(--ag-primary); color: #fff; }
.ag-btn.ag-toolbtn:disabled > svg { background: var(--ag-divider); color: inherit; }
/* Am Handy zwei gleich breite Spalten (1.165.1, Wunsch des Nutzers 2026-12-06): die beiden Drehungen nebeneinander, "Zurücksetzen" darunter, halb so breit */
:host([narrow]) .ag-pl-imgbtns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
:host([narrow]) .ag-pl-imgbtns > .ag-btn { justify-content: flex-start; min-width: 0; padding: 0 10px 0 6px; gap: 6px; }
.ag-tag { display: inline-flex; align-items: center; gap: 6px; height: 22px; padding: 0 9px; border-radius: 999px; font-size: 12px; font-weight: 500; white-space: nowrap; }
.ag-tag.ok { color: var(--ag-success); background: var(--ag-success-soft); }
.ag-tag.warn { color: var(--ag-warning-text); background: var(--ag-warning-soft); }
.ag-tag.err { color: var(--ag-error); background: var(--ag-error-soft); }
.ag-tag.none { color: var(--ag-text2); background: var(--ag-subtle); }
.ag-cbtn { width: 24px; height: 24px; border-radius: 50%; border: 1.5px solid var(--ag-primary); background: var(--ag-primary-soft); color: var(--ag-primary); display: grid; place-items: center; flex: none; cursor: pointer; padding: 0; }
.ag-label { font-size: 12px; letter-spacing: .04em; text-transform: uppercase; color: var(--ag-text2); font-weight: 500; }

/* Übersicht (Variante A) */
.ag-sysgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(380px, 1fr)); gap: 16px; }
.ag-sys { padding: 18px; display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.ag-sys-top { display: flex; gap: 14px; align-items: center; }
.ag-shield { width: 52px; height: 52px; border-radius: 15px; display: grid; place-items: center; flex: none; }
.ag-sys h2 { margin: 0; font-size: 21px; font-weight: 500; overflow-wrap: anywhere; }
.ag-sys-state { font-size: 14px; font-weight: 500; }
.ag-sys-sub { font-size: 12.5px; color: var(--ag-text2); margin-top: 2px; font-variant-numeric: tabular-nums; }
.ag-sys .ag-seg { align-self: stretch; }
/* Handy mit vier Modi (Aus, Anwesend, Abwesend, Nacht): Symbol und Text passen nicht nebeneinander in ein Viertel der Breite, die
   Beschriftungen liefen ineinander. Dort steht das Symbol über dem Text (seit 1.143.0, Wunsch des Nutzers 2026-12-05: jede Reiterleiste trägt
   Symbole; bis 1.142.x fiel es dort weg); die Kapsel des gewählten Modus sitzt weiter genau um ihren Reiter. */
:host([narrow]) .ag-sys .ag-seg:has(> button:nth-of-type(4)) > button { flex-direction: column; justify-content: center; gap: 2px; padding: 6px 2px 5px; line-height: 1.2; }
:host([narrow]) .ag-sys .ag-seg:has(> button:nth-of-type(4)) > button > svg { flex: none; }
.ag-rows { display: flex; flex-direction: column; border-top: 1px solid var(--ag-divider); }
.ag-row { display: flex; align-items: center; gap: 10px; padding: 10px 2px; border-bottom: 1px solid var(--ag-divider); font-size: 13.5px; min-width: 0; }
.ag-row:last-child { border-bottom: 0; }
.ag-row .ag-grow { min-width: 0; overflow-wrap: anywhere; }
.ag-mini { width: 28px; height: 28px; border-radius: 8px; display: grid; place-items: center; flex: none; background: var(--ag-subtle); color: var(--ag-text2); }
.ag-mini.warn { background: var(--ag-warning-soft); color: var(--ag-warning-text); }
.ag-mini.ok { background: var(--ag-success-soft); color: var(--ag-success); }
.ag-mini.err { background: var(--ag-error-soft); color: var(--ag-error); }
/* Alarmband (1.11.0): dasselbe Rot wie die scharfe Kachel, als Verlauf und mit rotem Rand. Vorher eine flache Fläche in der Fehlerfarbe,
   die im dunklen Design blass neben den übrigen Rottönen stand. Hell: volle Farbe, nach unten etwas tiefer. Dunkel: tiefes Rot aus Farbe und Karte. */
.ag-alarm { border-radius: 18px; padding: 16px 18px; background: linear-gradient(to top, color-mix(in srgb, var(--ag-error) 84%, #000), var(--ag-error)); box-shadow: 0 0 0 1px color-mix(in srgb, var(--ag-error) 70%, transparent), var(--ag-shadow-s); color: #fff; display: flex; align-items: center; gap: 14px; flex-wrap: wrap; margin-bottom: var(--ag-gap, 18px); }
:host([dark]) .ag-alarm { background: linear-gradient(to top, color-mix(in srgb, var(--ag-error) 70%, var(--ag-card)), color-mix(in srgb, var(--ag-error) 40%, var(--ag-card))); }
.ag-alarm b { font-size: 18px; font-weight: 500; }
.ag-footsels { display: flex; gap: 8px; align-items: center; min-width: 0; }
.ag-copyfrom, .ag-phasefilter { height: 40px; min-width: 150px; max-width: 260px; flex: 0 1 auto; border-radius: 999px; }
/* Phase anzeigen (1.81.0): ausgeblendete Teile des Ablaufs; Kapitel und Linien bleiben im Entwurf */
.ag-phase-off { display: none !important; }
:host([narrow]) .ag-foot:has(.ag-footsels) { flex-wrap: wrap; }
:host([narrow]) .ag-foot > .ag-footsels { flex: 1 1 100%; order: -1; }
/* Fusszeile der Aktionen (1.153.0): Anzahl der Änderungen und "Rückgängig" immer sichtbar; am Handy Abbrechen und Speichern in eigener Zeile, gleich breit */
.ag-footact { display: flex; gap: 10px; align-items: center; }
.ag-steady { display: inline-grid; flex: 0 0 auto; white-space: nowrap; align-items: center; }
.ag-steady > * { grid-area: 1 / 1; }
.ag-steady > [data-steady] { visibility: hidden; white-space: pre; }
.ag-steady > [data-steady]::after { content: attr(data-t); }
:host([narrow]) .ag-foot:has(.ag-footact) { flex-wrap: wrap; }
:host([narrow]) .ag-footact { flex: 1 1 100%; gap: 8px; }
:host([narrow]) .ag-footact > .ag-btn { flex: 1 1 0; justify-content: center; }
.ag-foot:has(.ag-footact) > span.ag-t2:first-child { white-space: nowrap; flex: 0 0 auto; }
/* Am Computer wird die Fusszeile der Aktionen zuerst schmaler ("Rückgängig" und "Wiederholen" nur als Symbol), dann zweizeilig; nie überdeckt ein Knopf die Auswahl (2.44.0) */
:host(:not([narrow])) .ag-foot:has(.ag-testbtn) { container: agfoot / inline-size; }
.ag-foot:has(.ag-testbtn) > .ag-footsels { flex: 1 1 300px; justify-content: flex-end; }
@container agfoot (max-width: 1500px) { .ag-undotx { display: none; } }
:host(:not([narrow])) .ag-foot > .ag-testbtn { margin-left: auto; }
:host(:not([narrow])) .ag-foot:has(.ag-testbtn) { flex-wrap: wrap; }
:host(:not([narrow])) .ag-foot:has(.ag-testbtn) > .ag-grow { display: none; }
/* "Aktionen testen" mit Text auch am Handy (2.44.0): die Zahl der Änderungen darf dort zweizeilig stehen, damit alles in einer Zeile bleibt */
:host([narrow]) .ag-foot:has(.ag-testbtn) { column-gap: 6px; }
:host([narrow]) .ag-foot:has(.ag-testbtn) > .ag-grow { display: none; }
:host([narrow]) .ag-foot:has(.ag-testbtn) > .ag-steady { flex: 1 1 0; min-width: min-content; white-space: normal; line-height: 1.2; font-size: 13px; }
:host([narrow]) .ag-foot:has(.ag-testbtn) > .ag-steady > * { font-size: 13px; }
:host([narrow]) .ag-foot:has(.ag-testbtn) > .ag-steady > [data-steady] { white-space: normal; }
:host([narrow]) .ag-foot:has(.ag-testbtn) > .ag-undobtn { padding: 0 10px; }
:host([narrow]) .ag-foot > .ag-testbtn { padding: 0 12px; gap: 6px; }
:host([narrow]) .ag-footsels .ag-copyfrom, :host([narrow]) .ag-footsels .ag-phasefilter { min-width: 0; flex: 1 1 0; max-width: none; }
.ag-alarm-btns { margin-left: auto; display: flex; gap: 10px; flex-wrap: wrap; }
.ag-alarm .ag-btn { background: #fff; color: var(--ag-error); border-color: #fff; min-height: 44px; font-size: 15px; }
.ag-alarm [data-act="ack"] { background: transparent; color: #fff; border-color: rgba(255, 255, 255, .8); }
.ag-log { padding: 4px 18px; }
.ag-log time { color: var(--ag-text2); min-width: 64px; font-variant-numeric: tabular-nums; flex: none; }
.ag-empty { padding: 28px; display: flex; flex-direction: column; gap: 10px; align-items: flex-start; max-width: 640px; }
.ag-empty h2 { margin: 0; font-size: 20px; font-weight: 500; }

/* Sensorgruppen (Variante B) */
.ag-tools { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.list-search { display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 6px 0 12px; border-radius: 14px; background: var(--ag-card); border: 1px solid var(--ag-divider); color: var(--ag-text2); min-width: 220px; flex: 0 1 360px; }
.list-search input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; color: var(--ag-text); font: inherit; height: 100%; }
.list-search input::-webkit-search-cancel-button { display: none; }
.ag-clear { border: 0; background: transparent; color: var(--ag-text2); width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; cursor: pointer; }
.ag-clear[hidden] { display: none; }
.ag-chip { display: inline-flex; align-items: center; gap: 7px; height: 34px; padding: 0 13px; border-radius: 999px; background: var(--ag-card); border: 1px solid var(--ag-divider); font-size: 13px; white-space: nowrap; cursor: pointer; }
.ag-chip.on { background: var(--ag-primary-soft); border-color: transparent; color: var(--ag-primary); }
.ag-select { height: 38px; border-radius: 999px; border: 1px solid var(--ag-divider); background: var(--ag-card); color: var(--ag-text); padding: 0 14px; font: inherit; }
.ag-hint { font-size: 12.5px; color: var(--ag-text2); display: inline-flex; gap: 6px; align-items: center; }
.ag-table-wrap { overflow-x: auto; }
.ag-table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 13.5px; }
.ag-table th { text-align: left; font-size: 12px; text-transform: uppercase; letter-spacing: .03em; color: var(--ag-text2); font-weight: 500; padding: 10px 14px; border-bottom: 1px solid var(--ag-divider); white-space: nowrap; }
.ag-table th.z, .ag-table td.z { text-align: center; width: 112px; }
.ag-allbtn { display: block; margin: 3px auto 0; border: 0; background: transparent; color: var(--ag-primary); font-size: 12px; text-transform: none; letter-spacing: 0; cursor: pointer; padding: 2px 6px; border-radius: 6px; }
.ag-table td { padding: 8px 14px; border-bottom: 1px solid var(--ag-divider); vertical-align: middle; }
.ag-table tr:last-child td { border-bottom: 0; }
.ag-table tr.grp td { background: var(--ag-subtle); font-weight: 500; font-size: 13px; padding: 8px 14px; }
.ag-table tr.changed td:first-child { box-shadow: inset 3px 0 0 var(--ag-warning); }
.ag-nm { display: flex; align-items: center; gap: 10px; min-width: 200px; }
.ag-nm small { display: block; color: var(--ag-text2); font-size: 12px; }
.ag-av { width: 32px; height: 32px; border-radius: 10px; background: var(--ag-subtle); color: var(--ag-text2); display: grid; place-items: center; flex: none; }
.ag-av.open { background: var(--ag-warning-soft); color: var(--ag-warning-text); }
.ag-av.missing { background: var(--ag-error-soft); color: var(--ag-error); }
.ag-box { width: 28px; height: 28px; border-radius: 8px; border: 2px solid var(--ag-text3); display: grid; place-items: center; margin: auto; color: #fff; background: transparent; cursor: pointer; padding: 0; touch-action: none; }
.ag-box.on { background: var(--ag-primary); border-color: var(--ag-primary); }
.ag-box:focus-visible, .ag-toggle:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: 2px; }
.ag-toggle { width: 40px; height: 22px; border-radius: 999px; border: 0; background: color-mix(in srgb, var(--ag-text) 25%, transparent); position: relative; cursor: pointer; padding: 0; flex: none; display: block; margin: auto; }
.ag-toggle::after { content: ""; position: absolute; top: 2px; left: 2px; width: 18px; height: 18px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.3); transition: left .18s; }
.ag-toggle.on { background: var(--ag-primary); }
.ag-toggle.on::after { left: 20px; }
.ag-toggle:disabled { opacity: .35; cursor: default; }
/* Grundregel (Vorgabe des Nutzers, 1.17.8): Jeder Schalter steht links, sein Text rechts davon und wächst nach rechts.
   Zentral für alle Zeilenarten, damit auch jede neue Zeile der Regel folgt (Test: tests/panel/suites/switches-e2e.mjs). */
.ag-orow > .ag-toggle, .ag-ef-row > .ag-toggle, .ag-setrow > .ag-toggle, .ag-colrow > .ag-toggle, .ag-schrow > .ag-toggle { order: -1; }
.ag-batt { font-variant-numeric: tabular-nums; color: var(--ag-text2); }
.ag-batt.low { color: var(--ag-error); font-weight: 500; }
.ag-foot { position: sticky; bottom: calc(-32px - var(--ag-sb)); margin: auto calc(-1 * var(--ag-px)) calc(-32px - var(--ag-sb)); padding: 12px var(--ag-px) calc(12px + var(--ag-sb)); display: flex; gap: 10px; align-items: center; background: var(--ag-card); border-top: 1px solid var(--ag-divider); z-index: 30; }
.ag-foot > span:first-child { min-width: 0; font-size: 13.5px; }
.ag-foot .ag-saved { color: var(--ag-success); font-weight: 500; }
.ag-foot .ag-err, .ag-settx .ag-err { color: var(--ag-error); }
.ag-mcards { display: flex; flex-direction: column; gap: 8px; }
.ag-mcards.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 12px; align-items: start; }
/* Alle Karten gleich hoch (1.29.0): der Name hat immer Platz für drei Zeilen und wird danach mit "…" gekürzt (voll im Tooltip und im
   Optionsfenster), alle weiteren Zeilen haben eine feste Höhe; fehlende Angaben stehen als "–" da */
.ag-lname { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; line-clamp: 3; overflow: hidden; line-height: 1.3; min-height: 3.9em; overflow-wrap: anywhere; }
.ag-lsub { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.4; min-height: 1.4em; }
.ag-lcard .ag-lz { min-height: 24px; }
.ag-lcard .ag-lmeta { min-height: 30px; align-content: flex-start; }
/* ab drei Angaben (Batterie, Prognose, Empfang, Firmware) bricht die Zeile um: immer Platz für zwei Zeilen */
.ag-lcard .ag-lmeta.two { min-height: 60px; }
.ag-lcard .ag-lfacts b { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-height: 1.3em; line-height: 1.3; }
.ag-mcards.grid > .ag-group-label { grid-column: 1 / -1; margin-top: 8px; }
.ag-lz { display: flex; flex-wrap: wrap; gap: 8px; }
.ag-lfacts { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 8px 14px; padding-top: 10px; border-top: 1px solid var(--ag-divider); font-size: 12.5px; }
.ag-lfacts > div { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.ag-lfacts b { font-weight: 500; overflow-wrap: anywhere; }
.ag-lchips { display: flex; flex-wrap: wrap; gap: 10px; }
.ag-mcard { padding: 12px; display: flex; flex-direction: column; gap: 10px; }
.ag-mcard-top { display: flex; gap: 10px; align-items: center; }
.ag-group-label { font-size: 12px; color: var(--ag-text2); margin: 6px 2px 0; font-weight: 500; }
/* Karten der Übersicht: Titel einer Gruppe (Bereich, Sensorart, Anlage) mit Anzahl, über die ganze Breite, mit Linie darunter */
.ag-group-head { display: flex; align-items: center; gap: 8px; margin: 14px 2px 0; padding-bottom: 8px; border-bottom: 1px solid var(--ag-divider); font-size: 15px; color: var(--ag-text); }
.ag-group-head b { font-weight: 600; }
.ag-group-head .ag-ic { color: var(--ag-text2); }
.ag-mcards > .ag-group-head:first-child { margin-top: 2px; }
.ag-mcards.grid > .ag-group-head { margin-top: 14px; }
.ag-mcards.grid > .ag-group-head:first-child { margin-top: 2px; }

/* Dialoge (Code, Rückfrage): auf dem Handy als Blatt von unten */
dialog.ag-dlg:focus, dialog.ag-dlg:focus-visible { outline: none; }
dialog.ag-dlg { border: 0; padding: 0; border-radius: 22px; background: var(--ag-card); color: var(--ag-text); box-shadow: var(--ag-shadow); width: min(420px, calc(100vw - 32px)); }
/* Fenster "Ansicht" am Computer breiter: Auswahlleisten stehen in einer Zeile, die Spalten haben Platz */
:host(:not([narrow])) dialog.ag-dlg#ag-view { width: min(680px, calc(100vw - 48px)); }
dialog.ag-dlg::backdrop { background: rgba(0,0,0,.45); }
/* Fenster am Computer verschieben und in der Grösse ändern (windows.js): ohne Übergang, sonst hinkt es dem Zeiger nach */
dialog.ag-dlg.ag-winmoving { transition: none !important; }
dialog.ag-dlg.ag-winmoving * { pointer-events: none; user-select: none; }
/* Dialog: Kopf mit rundem X oben rechts (wie Device Panel), Inhalt scrollt, Knöpfe unten bleiben stehen */
dialog.ag-dlg[open] { display: flex; flex-direction: column; max-height: min(92vh, 900px); overflow: hidden; }
dialog.ag-dlg[open] > .ag-dlg-body { overflow: auto; min-height: 0; overscroll-behavior: contain; }
.ag-dlg-x { position: absolute; top: 14px; right: 14px; z-index: 5; display: grid; place-items: center; width: 42px; height: 42px; padding: 0; border: 1px solid var(--ag-divider); border-radius: 50%; background: var(--ag-card); color: var(--ag-text2); cursor: pointer; }
.ag-dlg-x:hover { background: var(--ag-subtle); color: var(--ag-text); }
.ag-dlg-x:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: 2px; }
/* flex: none (2.17.1, Code-Review): der Kopf schrumpft nie unter seinen Text; mit min-height allein fiel ein zweizeiliger Titel in einem Fenster mit Rollbereich
   auf 42 px zusammen und ragte über Rand und Inhalt */
.ag-dlg-body > h3, .ag-dlg-body > .ag-sys-top { padding-right: 54px; min-height: 42px; flex: none; }
.ag-dlg-btns { position: sticky; bottom: -22px; z-index: 4; margin: 0 -22px -22px; padding: 14px 22px calc(14px + var(--ag-sb)); background: var(--ag-card); border-top: 1px solid var(--ag-divider); }
.ag-step-ed { max-height: none; overflow: auto; }
.ag-dlg-body { padding: 22px; display: flex; flex-direction: column; gap: 14px; }
.ag-dlg h3 { margin: 0; font-size: 19px; font-weight: 500; }
/* Kapitel in Fenstern (Ansicht) sehen aus wie die der Konfiguration: die Regel für Fenstertitel darf sie nicht überstimmen */
.ag-dlg .ag-chap-t { margin: 0 4px 10px; font-size: 17px; font-weight: 600; }
/* Fenstertitel etwas grösser als die Kapiteltitel darunter, aber nicht fett */
.ag-dlg .ag-dlg-body > h3 { font-size: 21px; font-weight: 400; }
.ag-dlg .ag-chap > select.ag-input { width: 100%; }
.ag-dlg-btns { display: flex; gap: 10px; justify-content: flex-end; }
.ag-code { height: 52px; border-radius: 14px; border: 1px solid var(--ag-divider); background: var(--ag-bg); color: var(--ag-text); font: inherit; font-size: 24px; letter-spacing: .3em; text-align: center; }
.ag-dlg-err { color: var(--ag-error); font-size: 13.5px; min-height: 18px; }
/* Vorschau der Identität im Dialog "Anlage hinzufügen": feste Mindesthöhe, damit der Dialog beim Tippen nicht springt */
.ag-addprev { display: flex; flex-direction: column; gap: 6px; min-height: 138px; margin-top: 12px; padding: 12px 14px; border-radius: 14px; background: var(--ag-subtle); border: 1px solid var(--ag-divider); }
.ag-addrow { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.ag-addrow b { font-weight: 500; overflow-wrap: anywhere; }
.ag-addval { display: flex; align-items: center; gap: 4px; min-width: 0; } .ag-addval b { min-width: 0; }
.ag-addval .ag-copy { margin: -8px 0; } /* die Zeile bleibt so hoch wie der Text: das Fenster springt beim Tippen nicht */
.ag-addhint { display: flex; align-items: flex-start; gap: 8px; }
.ag-addhint .ag-ic { flex: none; margin-top: 2px; }
/* z-index 50: auch über dem Fenster des Einrichtungsassistenten (.ag-wzpop, 40), sonst blieben seine Meldungen (Testmeldung) verdeckt */
.ag-toast { display: flex; align-items: center; gap: 14px; position: absolute; left: 50%; transform: translateX(-50%); bottom: calc(24px + var(--ag-sb)); width: max-content; max-width: calc(100% - 32px); background: #323232; color: #fff; padding: 12px 18px; border-radius: 12px; box-shadow: var(--ag-shadow); z-index: 50; font-size: 14px; }
.ag-toast.ag-toast-top { position: fixed; max-width: calc(100vw - 32px); z-index: 60; }
.ag-toast-act { flex: none; padding: 4px 4px; border: 0; background: none; color: #8ecbff; font: inherit; font-weight: 600; cursor: pointer; text-transform: none; }
.ag-toast-act:hover { text-decoration: underline; }
.ag-root { position: relative; display: flex; flex-direction: column; height: 100%; }
/* Eigenes Panel (2.0.0, handle_safe_area): Home Assistant zeichnet keinen Kopf und hält keine Abstände frei; es schreibt sie als --safe-area-inset-* in das
   Dokument des Panels. Oben die Statusleiste in der Hintergrundfarbe, links und rechts die Ränder (Querformat), unten reicht der Inhalt bis an den Rand
   und nur Fusszeilen, Knöpfe und Meldungen halten den Home-Balken frei (--ag-sb). */
:host([own-head]) { --ag-sb: var(--safe-area-inset-bottom, 0px); --ag-st: var(--safe-area-inset-top, 0px); box-sizing: border-box;
  padding: 0 var(--safe-area-inset-right, 0px) 0 var(--safe-area-inset-left, 0px); }
:host([own-head]) .ag-root { padding-top: var(--ag-st); }
/* Unsichtbare Leiste mit dem Menüknopf (Mockup eigenes-panel-v1, Variante D, Entscheid des Nutzers 2026-12-09): so klein wie möglich (44 px, die kleinste
   sichere Trefferfläche), in der Hintergrundfarbe; feste Leisten kleben darunter, nichts wird verdeckt. Nur wenn Home Assistant den Knopf auch zeigen würde. */
/* 50 px (seit 2.1.1, Wunsch des Nutzers 2026-12-10): Knopf und Reiter oben in 44 px, darunter etwas Luft bis zum Inhalt */
.ag-menubar { display: none; flex: none; height: 50px; align-items: flex-start; padding: 0 calc(var(--ag-px, 12px) - 10px); background: var(--ag-bg); }
:host([menu]) .ag-menubar { display: flex; --ag-px: 12px; }
:host([menu]:not([narrow])) .ag-menubar { --ag-px: max(24px, calc((100vw - 1680px) / 2)); }
.ag-menubtn { position: relative; z-index: 31; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--ag-text); display: grid;
  place-items: center; cursor: pointer; -webkit-tap-highlight-color: transparent; }
@media (hover: hover) and (pointer: fine) { .ag-menubtn:hover { background: var(--ag-hover); } }
.ag-menubtn:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: 0; }
/* Hauptreiter in der Kopfleiste (2.1.0, Mockup kopf-reiter-v1, Variante A): rechts neben dem Menüknopf, absolut über der Leiste (im Gerüst nach dem
   Inhalt, damit querySelector zuerst die grossen Reiter findet). Unsichtbar, bis die grossen Reiter die Leiste erreichen; der Hintergrund ist ein
   eigenes Element, das beim Einsaugen von der Form der grossen Reiter zur kleinen gleitet (alarmageddon-panel.js _morphMini). */
.ag-tabmini-wrap { display: none; position: absolute; z-index: 30; top: var(--ag-st); left: calc(var(--ag-px) + 40px); right: var(--ag-px); height: 44px; align-items: center;
  visibility: hidden; pointer-events: none; --ag-px: 12px; }
:host([menu]) .ag-tabmini-wrap { display: flex; }
:host([menu]:not([narrow])) .ag-tabmini-wrap { --ag-px: max(24px, calc((100vw - 1680px) / 2)); }
.ag-tabmini-wrap.on { visibility: visible; }
.ag-tabmini-bg { position: absolute; left: 0; top: 0; border-radius: 12px; background: color-mix(in srgb, var(--ag-text) 7%, var(--ag-card)); pointer-events: none; transform-origin: 0 0; }
.ag-tabmini-slot { position: relative; z-index: 1; flex: 1; min-width: 0; display: flex; }
.ag-seg.ag-tabmini { width: min(100%, 460px); height: 38px; padding: 3px; border-radius: 12px; background: transparent; }
.ag-tabmini-wrap.on .ag-seg.ag-tabmini { pointer-events: auto; }
/* Schrift so gross wie in den grossen Reitern (2.31.0, Meldung des Nutzers 2026-12-17: beim Einsaugen wurde sie kleiner): dieselbe Grösse --ag-tabfs,
   nur das Symbol schrumpft */
.ag-seg.ag-tabmini > button, :host([narrow]) .ag-seg.ag-tabmini > button { min-height: 0; height: 32px; padding: 0 6px; gap: 5px; font-size: var(--ag-tabfs); }
/* Klebt der Kopf wegen der Leiste nicht (2.1.0), hält der erste feste Teil oben denselben Abstand wie unten (Innenabstand in Seitenfarbe, ohne die Lage
   in Ruhe zu ändern) */
.ag-content .ag-stk.ag-stk-first { margin-top: calc(-1 * var(--ag-gap)); padding-top: var(--ag-gap); }
.ag-seg.ag-tabmini > button > svg { width: 17px; height: 17px; flex: none; }
.ag-seg.ag-tabmini > button > svg, .ag-seg.ag-tabmini > button > span { transform-origin: 0 0; }
.ag-seg.ag-tabmini > .ag-pill { border-radius: 9px; }
/* Punkt "ungespeichert" am kleinen Reiter (2.31.0): unterwegs versetzt ihn _morphMini mit der Ecke seines Reiterfelds */
.ag-seg.ag-tabmini > button.has-dot::after, .ag-seg.ag-tabmini > button.has-edit::after { translate: var(--ag-dotx, 0px) var(--ag-doty, 0px); scale: var(--ag-dots, 1); }
/* Sehr schmale Handys (320 px, etwa mit vergrösserter Anzeige; 2.31.0): Leiste etwas breiter, Symbol und Abstand etwas kleiner, damit die gleich grosse
   Schrift auch im gewählten (fetteren) Reiter Luft hat */
@media (max-width: 340px) {
  .ag-tabmini-wrap { left: calc(var(--ag-px) + 36px); right: 8px; }
  .ag-seg.ag-tabmini > button, :host([narrow]) .ag-seg.ag-tabmini > button { padding: 0 2px; gap: 4px; }
  .ag-seg.ag-tabmini > button > svg { width: 15px; height: 15px; }
  /* Punkt kleiner und im Bogen der Ecke: sein Ring (in der Farbe der Leiste) schneidet die runde Ecke der Kapsel sonst an */
  .ag-seg.ag-tabmini > button.has-dot::after, .ag-seg.ag-tabmini > button.has-edit::after { top: 3.5px; right: 3.5px; width: 6px; height: 6px; box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--ag-text) 7%, var(--ag-card)); }
}
.ag-dockspace { flex: none; pointer-events: none; }
.ag-menudot { display: none; position: absolute; top: 7px; right: 7px; width: 12px; height: 12px; border-radius: 50%; box-sizing: border-box;
  background: var(--accent-color, #ff9800); border: 2px solid var(--ag-bg); pointer-events: none; }
.ag-menubtn.has .ag-menudot { display: block; }

/* Handy (Companion App): einspaltig, Reiter mit Symbol und kurzem Text (Entscheid des Nutzers) */
:host([narrow]) .ag-content { padding: 0 var(--ag-px) calc(24px + var(--ag-sb)); gap: 12px; }
:host([narrow]) .ag-sysgrid { grid-template-columns: 1fr; gap: 12px; }
:host([narrow]) .ag-sys { padding: 14px; gap: 12px; }
:host([narrow]) .ag-tabs { flex: 1 1 100%; }
:host([narrow]) .ag-alarm-btns { margin-left: 0; width: 100%; flex-direction: column; }
:host([narrow]) .ag-alarm .ag-btn { width: 100%; }
:host([narrow]) .list-search { flex: 1 1 100%; min-width: 0; }
:host([narrow]) .ag-foot { margin: auto -12px calc(-24px - var(--ag-sb)); padding: 10px 12px calc(10px + var(--ag-sbf)); bottom: calc(-24px - var(--ag-sb)); }
/* Handy: jedes Fenster füllt den Bildschirm (kein Rand oben, kein verschenkter Platz). X oben rechts, die Leiste mit den Knöpfen
   ganz unten: sie steht ausserhalb des scrollenden Inhalts (alarmageddon-panel.js dock) und bewegt sich darum nie, auch nicht beim
   Ziehen über das Ende hinaus. Nur die kurzen Rückfragen (Verwerfen, Bestätigen) bleiben ein Blatt von unten. */
/* Fenster am Handy (seit 2.1.2, Wunsch des Nutzers 2026-12-10): oben 18 px Luft unter der Statusleiste in der Farbe des Seitengrunds (wie der Kopf mit dem
   Menüknopf), die oberen Ecken gerundet; unten reicht das Fenster bis an den Rand. --ag-dt ist die Oberkante jedes solchen Fensters. */
:host([narrow]) { --ag-dt: calc(var(--ag-st) + 18px); --ag-sbf: max(var(--ag-sb), 18px); }
:host([narrow]) dialog.ag-dlg { margin: var(--ag-dt) 0 0; width: 100vw; max-width: 100vw; height: calc(100dvh - var(--ag-dt)); max-height: calc(100dvh - var(--ag-dt)); border-radius: 18px 18px 0 0; padding-bottom: 0; }
:host([narrow]) dialog.ag-dlg[open] { max-height: calc(100dvh - var(--ag-dt)); }
:host([narrow]) dialog.ag-dlg:not(.ag-cfdlg)::backdrop { background: var(--ag-bg, rgba(0,0,0,.45)); }
:host([narrow]) dialog.ag-dlg[open] > .ag-dlg-body { flex: 1; overscroll-behavior: none; }
:host([narrow]) dialog.ag-dlg > .ag-dlg-btns { position: static; flex: none; margin: 0; padding: 12px 16px calc(12px + var(--ag-sbf)); }
/* Drei Knöpfe passen nebeneinander (schmalere Polster); reicht der Platz auf einem sehr schmalen Handy nicht, brechen sie um statt abgeschnitten zu werden */
:host([narrow]) dialog.ag-dlg > .ag-dlg-btns { gap: 8px; flex-wrap: wrap; }
:host([narrow]) dialog.ag-dlg > .ag-dlg-btns .ag-btn { padding-left: 14px; padding-right: 14px; min-width: 0; }
:host([narrow]) dialog.ag-dlg > .ag-dlg-btns.ag-bkfoot { flex-wrap: nowrap; gap: 6px; padding-left: 12px; padding-right: 12px; } /* Exportieren, Importieren, Schliessen in einer Zeile (390 px) */
:host([narrow]) dialog.ag-dlg > .ag-dlg-btns.ag-bkfoot .ag-btn { padding-left: 10px; padding-right: 10px; gap: 5px; }
:host([narrow]) .ag-dlg-body > .ag-dlg-btns { margin-top: auto; }
/* Rückfrage (1.157.0, Variante B): kleines Fenster in der Mitte, auch am Handy; der Hintergrund bleibt sichtbar */
dialog.ag-dlg.ag-cfdlg, :host([narrow]) dialog.ag-dlg.ag-cfdlg { margin: auto; width: min(360px, calc(100vw - 48px)); max-width: calc(100vw - 48px); height: fit-content; max-height: 86vh; border-radius: 22px; border: 1px solid var(--ag-divider); padding: 0; }
dialog.ag-dlg.ag-cfdlg::backdrop { background: rgba(0,0,0,.42); }
dialog.ag-dlg.ag-cfdlg[open] { overflow: auto; overscroll-behavior: contain; }
.ag-cf { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 26px 22px 20px; }
.ag-cf-ic { flex: none; width: 56px; height: 56px; border-radius: 50%; display: grid; place-items: center; background: var(--ag-warning-soft); color: var(--ag-warning-text); }
.ag-cf-ic.danger { background: var(--ag-error-soft); color: var(--ag-error); }
h3.ag-ttl.ag-cf-t { display: block; margin: 12px 0 0; font-size: 18px; font-weight: 600; line-height: 1.3; color: var(--ag-text); }
.ag-cf-text { margin-top: 8px; color: var(--ag-text2); font-size: 14px; line-height: 1.45; overflow-wrap: anywhere; }
.ag-cf-text b { color: var(--ag-text); font-weight: 600; }
.ag-cf-note { margin-top: 10px; text-align: left; }
.ag-cf-note.red { color: var(--ag-error) !important; font-size: 14px; font-weight: 500; line-height: 1.45; align-items: flex-start; }
/* Zwei gleich breite Knöpfe; ist ein Text zu lang für die Hälfte, steht jeder Knopf in einer eigenen Zeile (nie ein Knopf mit zwei Zeilen) */
.ag-cf-btns { display: flex; flex-wrap: wrap; gap: 10px; width: 100%; margin-top: 20px; }
.ag-cf-btns > .ag-btn { flex: 1 1 calc(50% - 5px); min-height: 44px; justify-content: center; white-space: nowrap; text-align: center; padding-inline: 12px; }
.ag-cf-btns.stack { flex-direction: column; }
.ag-cf-btns.stack > .ag-btn { flex: none; width: 100%; }

/* 0.3.0: Übersicht mit Liste, Konfiguration */
.ag-h2 { margin: 0; font-size: 18px; font-weight: 500; }
.ag-small { font-size: 12px; }
.ag-list-head { display: flex; align-items: baseline; gap: 12px; margin: 8px 4px 10px; }
.ag-chip.zero { opacity: .55; }
.ag-ztag { display: inline-block; font-size: 12px; padding: 2px 8px; border-radius: 999px; background: var(--ag-subtle); color: var(--ag-text2); margin: 1px 2px 1px 0; white-space: nowrap; }
.ag-bat { display: inline-flex; align-items: center; gap: 6px; font-variant-numeric: tabular-nums; }
.ag-bat i { display: block; width: 30px; height: 10px; border-radius: 3px; border: 1px solid var(--ag-divider); background: var(--ag-subtle); overflow: hidden; }
.ag-bat i s { display: block; height: 100%; background: var(--ag-success); }
.ag-bat.low { color: var(--ag-error); font-weight: 500; } .ag-bat.low i s { background: var(--ag-error); }
.ag-sig { display: inline-flex; align-items: center; gap: 6px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.ag-bars { display: inline-flex; align-items: flex-end; gap: 2px; height: 15px; }
.ag-bars i { display: block; width: 3px; border-radius: 1px; background: color-mix(in srgb, var(--ag-text) 18%, transparent); }
.ag-sig.l4 .ag-bars i.on, .ag-sig.l3 .ag-bars i.on { background: var(--ag-success); }
.ag-sig.l2 .ag-bars i.on { background: var(--ag-warning); } .ag-sig.l1 .ag-bars i.on { background: var(--ag-error); }
.ag-ltable td { white-space: nowrap; }
.ag-ltable td:first-child { white-space: normal; }
.ag-lrow, .ag-lcard { cursor: pointer; }
.ag-lrow:hover td { background: var(--ag-hover); }
/* Offen oder Bewegung erkannt: schwacher Farbverlauf von unten in der Warnfarbe (Karte und Zeile) */
/* Karte der Anlage, wenn sie scharf ist: roter Verlauf von unten, mit dem Modus dunkler */
.ag-sys.ag-armed { background-image: linear-gradient(to top, color-mix(in srgb, var(--ag-error) var(--ag-armed-tint, 14%), transparent), transparent 80%); }
/* Scharf ist auf jedem Gerät und in jedem Design sofort zu sehen: roter Rahmen, der gewählte Modus rot hinterlegt (statt blau).
   Deaktiviert: "Aus" grün. Im dunklen Design sind die Verläufe kräftiger, sonst gehen sie im dunklen Grund unter. */
.ag-sys.ag-armed { border-color: color-mix(in srgb, var(--ag-error) 70%, var(--ag-divider)); box-shadow: 0 0 0 1px color-mix(in srgb, var(--ag-error) 70%, transparent), var(--ag-shadow-s); }
.ag-sys.ag-armed .ag-seg > button.on { color: var(--ag-error); }
.ag-sys.ag-armed .ag-seg > .ag-pill { background: color-mix(in srgb, var(--ag-error) 16%, var(--ag-card)); box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--ag-error) 65%, transparent); }
.ag-sys.ag-disarmed .ag-seg > button.on { color: var(--ag-success); }
:host([dark]) .ag-sys.ag-armed-home { --ag-armed-tint: 30%; }
:host([dark]) .ag-sys.ag-armed-night { --ag-armed-tint: 40%; }
:host([dark]) .ag-sys.ag-armed-away { --ag-armed-tint: 52%; }
:host([dark]) .ag-sys.ag-disarmed { background-image: linear-gradient(to top, color-mix(in srgb, var(--ag-success) 26%, transparent), transparent 80%); }
.ag-sys.ag-disarmed { background-image: linear-gradient(to top, color-mix(in srgb, var(--ag-success) 14%, transparent), transparent 80%); }
.ag-sys.ag-armed-home { --ag-armed-tint: 13%; }
.ag-sys.ag-armed-night { --ag-armed-tint: 22%; }
.ag-sys.ag-armed-away { --ag-armed-tint: 32%; }
/* Alarm: die Kachel bleibt rot wie "scharf", am kräftigsten; die zweite Zeile nennt, seit wann und von wem scharf geschaltet wurde */
.ag-sys.ag-alarmed { --ag-armed-tint: 44%; border-color: var(--ag-error); }
:host([dark]) .ag-sys.ag-alarmed { --ag-armed-tint: 66%; }
.ag-sys-armed { display: flex; align-items: center; gap: 6px; margin-top: 3px; }
.ag-sys-armed svg { flex: none; }
.ag-lcard.act { background-image: linear-gradient(to top, color-mix(in srgb, var(--ag-warning) 16%, transparent), transparent 75%); }
.ag-lrow.act td { background-image: linear-gradient(to top, color-mix(in srgb, var(--ag-warning) 14%, transparent), transparent 90%); }
.ag-lrow.act:hover td { background-color: var(--ag-hover); }
.ag-lrow.bad td:first-child { box-shadow: inset 4px 0 0 var(--ag-error); }
.ag-lmeta { display: flex; gap: 14px; flex-wrap: wrap; align-items: center; font-size: 13px; }
.ag-colist { display: flex; flex-direction: column; border: 1px solid var(--ag-divider); border-radius: 14px; padding: 2px 12px; }
.ag-colrow { display: flex; align-items: center; gap: 4px; padding: 5px 0; border-bottom: 1px solid var(--ag-divider); }
.ag-colrow > span:not(.ag-oav) { flex: 1; min-width: 0; } /* die Kachel eines Symbols bleibt quadratisch (1.164.1) */
.ag-colrow .ag-iconbtn { width: 34px; height: 34px; }
.ag-iconbtn:disabled { opacity: .3; cursor: default; }
.ag-colrow:last-child { border-bottom: 0; }
.ag-colrow .ag-toggle { margin: 0 8px 0 0; }
/* Umordnen am Greifer (1.132.0): die gezogene Zeile ist hervorgehoben, eine Linie in der Akzentfarbe zeigt die Stelle; nichts bewegt sich vor dem Loslassen */
.ag-colist { position: relative; }
.ag-colrow .ag-colgrip { width: 44px; height: 40px; cursor: grab; touch-action: none; color: var(--ag-text2); }
.ag-colist.sorting, .ag-colist.sorting * { cursor: grabbing !important; user-select: none; -webkit-user-select: none; }
.ag-colrow.drag { background: var(--ag-primary-soft); border-radius: 10px; box-shadow: 0 0 0 6px var(--ag-primary-soft); }
.ag-colrow.drag .ag-colgrip { color: var(--ag-primary); }
.ag-col-drop { position: absolute; left: 6px; right: 6px; height: 3px; margin-top: -2px; border-radius: 2px; background: var(--ag-primary); pointer-events: none; z-index: 2; }
.ag-col-drop::before { content: ""; position: absolute; left: -5px; top: -4px; width: 11px; height: 11px; border-radius: 50%; background: var(--ag-primary); }
.ag-ready { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; font-size: 13px; padding: 10px 2px; border-bottom: 1px solid var(--ag-divider); }
.ag-ready:last-child { border-bottom: 0; }
.ag-rchip { display: inline-flex; gap: 5px; align-items: center; height: 26px; padding: 0 10px; border-radius: 999px; font-size: 12.5px; font-weight: 500; }
.ag-rchip.ok { background: var(--ag-success-soft); color: var(--ag-success); }
.ag-rchip.no { background: var(--ag-warning-soft); color: var(--ag-warning-text); }
.ag-status h2 { font-size: 19px; }
.ag-rowbtn { width: 100%; border: 0; background: transparent; text-align: left; cursor: pointer; font: inherit; color: inherit; }
.ag-rowbtn:hover { background: var(--ag-hover); }
/* Die Tabelle ist höchstens 1180 px breit: bietet der Bildschirm genug Platz, bleibt sie beim Öffnen der Optionen unverändert (die Kästchen
   rutschen nicht nach links), das Blatt steht daneben; erst auf schmaleren Fenstern wird die Tabelle schmaler */
.ag-sen-layout { display: grid; grid-template-columns: minmax(0, 1180px); gap: 16px; align-items: start; }
.ag-sen-layout.open { grid-template-columns: minmax(0, 1180px) minmax(420px, 1fr); }
.ag-sen-layout.open > .ag-side { justify-self: end; align-self: stretch; width: 420px; max-width: 100%; }
.ag-side:empty { display: none; }
/* Das Blatt neben der Tabelle klebt, ist aber nie höher als der sichtbare Bereich: Kopf steht fest, die Optionen scrollen darin (1.26.0).
   Kleben kann es nur innerhalb von .ag-side: die Spalte reicht darum über die ganze Höhe der Tabelle (align-self: stretch oben). Bis 1.88.0 war sie
   nur so hoch wie das Blatt, das Blatt scrollte mit der Liste weg und die Optionen eines Sensors weit unten waren nicht zu sehen (Meldung des
   Nutzers 2026-11-25) */
.ag-sheet { position: sticky; top: var(--ag-th-top, 0px); overflow: hidden; display: flex; flex-direction: column; max-height: calc(var(--ag-ch, 100vh) - var(--ag-th-top, 0px) - 96px); }
.ag-sheet > .ag-side-body { overflow: auto; min-height: 0; overscroll-behavior: contain; }
.ag-sheet > .ag-side-head { flex: none; }
.ag-side-head { display: flex; gap: 12px; align-items: center; padding: 16px 18px; border-bottom: 1px solid var(--ag-divider); }
.ag-side-head h3 { margin: 0; font-size: 19px; font-weight: 500; overflow-wrap: anywhere; }
.ag-side-body { padding: 12px 18px 16px; display: flex; flex-direction: column; gap: 4px; }
.ag-side-body > .ag-senremove { align-self: flex-start; max-width: 100%; } /* linksbündig, so breit wie sein Text, nie über die ganze Breite (1.160.1, Wunsch des Nutzers) */
.ag-zline { display: flex; gap: 6px; flex-wrap: wrap; padding: 4px 0 10px; }
.ag-orow { display: flex; gap: 12px; align-items: flex-start; padding: 12px 0; border-bottom: 1px solid var(--ag-divider); }
.ag-orow:last-child { border-bottom: 0; }
/* Abhängiger Schalter (1.89.0, bis 1.91.x "Umgehen" unter "Muss beim Scharfschalten geschlossen sein"; seit 1.92.0 nutzt keine Option ihn, der Aufbau
   bleibt für die nächste): eingerückt und ohne Linie dazwischen, er gehört zum Schalter darüber und erscheint nur, solange dieser an ist */
.ag-orow:has(+ .ag-osub) { border-bottom: 0; padding-bottom: 4px; }
.ag-orow.ag-osub { padding-left: calc(var(--ag-tile) + 12px); padding-top: 4px; } /* Innenabstand statt Rand: die Linie darunter reicht über die ganze Breite.
   Seit 1.90.0 (Symbol zuerst) beginnt die Unteroption genau unter dem Schalter der Zeile darüber (bis 1.89.x 30 px) */
.ag-orow .ag-toggle { margin: 6px 0 0; }
.ag-oav { width: var(--ag-tile); height: var(--ag-tile); border-radius: 11px; background: var(--ag-subtle); color: var(--ag-text2); display: grid; place-items: center; flex: none; }
.ag-oav.on { background: var(--ag-primary-soft); color: var(--ag-primary); }
/* Symbol oben links (1.90.0, Wunsch des Nutzers 2026-11-25, Mockup docs/mockups/symbole-v1): in jeder Zeile steht die Kachel zuerst und oben im weissen
   Bereich, danach der Schalter, dann der Text ("das Icon soll immer oben links, im weissen Bereich sein", "Schalter sind immer links vor dem Text").
   Bis 1.89.x stand der Schalter vor dem Symbol. Felder und Knöpfe rechts bleiben mittig. */
.ag-orow > .ag-oav, .ag-setrow > .ag-oav, .ag-pmsw > .ag-oav { order: -2; align-self: flex-start; }
.ag-ntk > .ag-ntk-icon, .ag-wf-notice > .ag-wf-icon { order: -2; }
/* Zeile ohne Schalter in einer Liste mit Schaltern (1.92.0, Wunsch des Nutzers 2026-11-26 zur Zeile "Eigene Eingangsverzögerung": "dass der Text auf der
   gleichen Flucht ist wie die anderen Texte und dort einfach etwas Leerraum lassen"): an der Stelle des Schalters steht ein leerer Platz in seiner Breite */
.ag-orow > .ag-tgap, .ag-setrow > .ag-tgap { order: -1; width: 40px; flex: none; }
.ag-setrow:has(> .ag-oav) > .ag-toggle { margin-top: 7px; }
.ag-setrow:has(> .ag-oav) { align-items: flex-start; }
/* Das Schloss der Alarmmeldung im Assistenten (1.91.0) steht wie ein Schalter oben auf der Kachel */
.ag-setrow:has(> .ag-oav) > :not(.ag-oav):not(.ag-toggle):not(.ag-settx):not(.ag-wz-lock) { align-self: center; }
/* Einzeiliger Text steht mittig neben der Kachel, längerer beginnt oben auf ihrer Höhe */
.ag-setrow:has(> .ag-oav) > .ag-settx { min-height: var(--ag-tile); display: flex; flex-direction: column; justify-content: center; }
.ag-oav.ag-oav-danger { background: var(--ag-error-soft); color: var(--ag-error); }
/* Unteroption einer Schalter-Zeile (1.90.0, "Höchstens" beim Nachalarm, Wunsch des Nutzers: "Option ohne den Strich, es gehört zu Nachalarm"): ohne
   Linie dazwischen, eingerückt bis zum Text der Zeile darüber (Kachel, Abstand, Schalter, Abstand) */
.ag-setlist > :has(+ .ag-rowsub) { border-bottom: 0; padding-bottom: 2px; }
.ag-setrow.ag-rowsub { padding-left: calc(var(--ag-tile) + 64px); padding-top: 2px; }
/* Kapitel unter Konfiguration › Anlage mit eigener Farbe (1.66.0, Wunsch des Nutzers 2026-11-19): nur das Symbol, in leichtem Pastell wie
   die übrigen; ohne Inhalt bleibt es farbig (seit 1.99.0, nie grau neben einem farbigen Fenster). Der Selbsttest behält seine Farbe nach dem Ergebnis (.ag-st-av). */
.ag-oav.ag-tint.on { background: color-mix(in srgb, var(--ag-tint) 15%, transparent); color: var(--ag-tint); }
.ag-tint-routines { --ag-tint: #7e57c2; }
.ag-tint-plan { --ag-tint: #00897b; }
.ag-tint-groups { --ag-tint: #00897b; } /* Empfängergruppen (1.100.0) türkis */
.ag-tint-codes { --ag-tint: #9c27b0; } /* Codes pro Person violett (Routinen bleiben blauviolett, jedes Symbol der Weiteren Funktionen hat seine eigene Farbe), überall gleich, auch ohne Codes (Wunsch des Nutzers 2026-11-29) */
.ag-tint-sounds { --ag-tint: #3f51b5; }
.ag-tint-health { --ag-tint: #d81b60; }
.ag-tint-backup { --ag-tint: #8d6e63; }
.ag-tint-name { --ag-tint: #039be5; }
.ag-tint-neutral { --ag-tint: #78909c; }
.ag-tint-lang { --ag-tint: #3f51b5; } /* Sprache (2.42.0) */
.ag-tint-exit { --ag-tint: #ef6c00; } /* Zeiten: Ausgangsverzögerung orange, Eingangsverzögerung blau, Bestätigungsfenster grün (1.95.0) */
.ag-tint-entry { --ag-tint: #039be5; }
.ag-tint-confirm { --ag-tint: #2e9d57; }
.ag-tint-realarm { --ag-tint: #e64a19; } /* Nachalarm: Rotorange, ein erneuter Alarm (nicht die Farbe der Anlage) */
.ag-tint-alarm { --ag-tint: var(--ag-seg-alarm); } /* Modi wie die Reiter der Aktionen (Wunsch des Nutzers 2026-11-28): Rot, Überwachung orange, ausgeschaltet grau */
.ag-tint-monitor { --ag-tint: var(--ag-seg-monitor); }
:host([dark]) .ag-tint-routines { --ag-tint: #b39ddb; }
:host([dark]) .ag-tint-plan { --ag-tint: #80cbc4; }
:host([dark]) .ag-tint-groups { --ag-tint: #4db6ac; }
:host([dark]) .ag-tint-codes { --ag-tint: #ce93d8; }
:host([dark]) .ag-tint-sounds { --ag-tint: #9fa8da; }
:host([dark]) .ag-tint-health { --ag-tint: #f48fb1; }
:host([dark]) .ag-tint-backup { --ag-tint: #bcaaa4; }
:host([dark]) .ag-tint-name { --ag-tint: #4fc3f7; }
:host([dark]) .ag-tint-neutral { --ag-tint: #b0bec5; }
:host([dark]) .ag-tint-lang { --ag-tint: #9fa8da; }
:host([dark]) .ag-tint-exit { --ag-tint: #ffb74d; }
:host([dark]) .ag-tint-entry { --ag-tint: #4fc3f7; }
:host([dark]) .ag-tint-confirm { --ag-tint: #66bb6a; }
:host([dark]) .ag-tint-realarm { --ag-tint: #ff8a65; }
.ag-otx { flex: 1; min-width: 0; }
.ag-otx b { font-weight: 500; display: block; }
.ag-otx small { display: block; color: var(--ag-text2); font-size: 12.5px; margin-top: 2px; line-height: 1.35; }
.ag-otx small .ag-rsnote { display: flex; align-items: flex-start; gap: 6px; margin-top: 4px; font-weight: 700; color: var(--ag-text); }
.ag-rsnote svg { flex: none; width: 1.1em; height: 1.1em; margin-top: .1em; } /* Symbol in Schriftgrösse vor dem Hinweis (1.99.1, Wunsch des Nutzers 2026-11-29) */
.ag-rsnote-warn svg { color: #f9a825; }
.ag-rsnote-no svg { color: #e53935; } /* Hinweis in der Rückfrage zum Zurücksetzen: neue Zeile, fett */
/* Einstellungen pro Modus: Schalter mit Text, daneben die Reiter; Punkt am Kästchen = eigener Wert dieses Modus */
.ag-pmbar { display: flex; flex-direction: column; align-items: flex-start; gap: 14px; width: fit-content; max-width: 100%; margin: 22px 0; padding: 14px 18px; border: 1px solid var(--ag-divider); border-radius: 16px; background: var(--ag-card); }
/* Kachel oben links, der Schalter auf ihrer Mitte, der Text beginnt oben (1.90.0; bis 1.89.x mittig ohne Kachel) */
.ag-pmsw { display: flex; align-items: flex-start; gap: 12px; max-width: 560px; }
:host([narrow]) .ag-pmbar { width: auto; }
.ag-pmsw .ag-toggle { margin: calc((var(--ag-tile) - 22px) / 2) 0 0; flex: none; }
/* Schalter, Reiter und alles, was zu den Reitern gehört, stehen in einem umrandeten Bereich: so ist klar, bis wohin die Einstellung greift */
/* Der Abstand unter der Leiste gehört zur festen Leiste (Innenabstand): er bleibt beim Scrollen gleich */
.ag-pmstick { margin: var(--ag-gap, 18px) 0 0; padding-bottom: var(--ag-gap, 18px); }
.ag-pmstick > .ag-pmbar { margin: 0; }
.ag-pmgroup { margin-top: 6px; padding: 16px 18px 18px; border: 1.5px solid var(--ag-divider); border-radius: 20px; background: color-mix(in srgb, var(--ag-text) 2%, var(--ag-card)); }
.ag-pmgroup.on { border: 2px solid color-mix(in srgb, var(--ag-primary) 45%, transparent); background: color-mix(in srgb, var(--ag-primary) 4%, var(--ag-card)); }
.ag-pmgroup > .ag-pmbar { margin: 0 0 14px; padding: 0; border: 0; background: none; }
.ag-pmbanner { display: flex; align-items: center; gap: 12px; margin: 4px 0 12px; padding: 12px 14px; border: 2px solid var(--ag-primary); border-radius: 14px; background: var(--ag-primary-soft); color: var(--ag-primary); }
.ag-pmbanner small { display: block; font-size: 12px; font-weight: 500; opacity: .85; }
.ag-pmbanner b { display: block; font-size: 18px; font-weight: 600; line-height: 1.25; }
.ag-pmnote { display: block; margin-top: 4px; font-size: 13px; line-height: 1.4; color: var(--ag-text); opacity: .9; }
.ag-pmscope { display: flex; align-items: center; gap: 8px; margin: 0 0 14px; color: var(--ag-primary); font-weight: 500; font-size: 13.5px; }
.ag-box.own { position: relative; }
/* Eigener Wert (weicht von der Voreinstellung ab): blau wie der Punkt am Sensornamen. Orange steht nur für Ungespeichertes (Punkt an den Reitern) */
.ag-box.own::after { content: ""; position: absolute; top: -3px; right: -3px; width: 9px; height: 9px; border-radius: 50%; background: var(--ag-primary); border: 2px solid var(--ag-card); }
th.cur, td.cur { background: color-mix(in srgb, var(--ag-primary) 9%, transparent); }
th.cur { box-shadow: inset 0 3px 0 var(--ag-primary); }
/* Die Spalte des gewählten Modus: Titel zusätzlich fett */
.ag-table th.cur { font-weight: 700; color: var(--ag-text); }
.ag-block { display: block; margin-top: 2px; font-size: 12px; }
/* Anzeige, Grösse, Abstand und Farbe von .ag-origin stehen weiter unten (eine Regel, Review 2026-12-14); hier nur die Grundwerte des Knopfs */
.ag-origin { gap: 4px; align-items: center; border: 0; background: transparent; padding: 0; font-family: inherit; }
.ag-origin.own { font-weight: 500; cursor: pointer; }
.ag-owndot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: var(--ag-primary); margin-left: 6px; vertical-align: middle; }
.ag-iconbtn { border: 0; background: transparent; color: var(--ag-text2); width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; cursor: pointer; }
.ag-iconbtn:hover { background: var(--ag-hover); }
.ag-table tr.sel td { background: var(--ag-primary-soft); }
.ag-grab { width: 40px; height: 5px; border-radius: 3px; background: var(--ag-text3); margin: 8px auto 0; opacity: .6; }
dialog.ag-wide { width: min(880px, calc(100vw - 32px)); }
dialog.ag-sheetdlg .ag-side-head { padding-top: 10px; }
.ag-ptable th.z { white-space: normal; font-size: 11px; line-height: 1.25; width: 120px; }
.ag-setlist { padding: 4px 18px; }
/* Modi als Schalter (1.17.12): Zeilen wie im Sensor-Blatt; Hinweis und Fehler darunter */
.ag-moderow .ag-otx small { font-size: 12.5px; }
.ag-modenote { padding: 10px 0 12px; display: flex; flex-direction: column; gap: 6px; }
.ag-setrow { display: flex; gap: 16px; align-items: center; padding: 14px 0; border-bottom: 1px solid var(--ag-divider); flex-wrap: wrap; }
.ag-setrow:last-child { border-bottom: 0; }
.ag-settx { flex: 1; min-width: 220px; }
.ag-settx b { font-weight: 500; display: block; }
.ag-settx small { display: block; color: var(--ag-text2); font-size: 12.5px; margin-top: 2px; }
.ag-setrow .ag-toggle { margin: 0; }
.ag-num { display: inline-flex; align-items: center; gap: 6px; }
.ag-num input { width: 84px; height: 38px; border-radius: 10px; border: 1px solid var(--ag-divider); background: var(--ag-bg); color: var(--ag-text); font: inherit; padding: 0 10px; font-variant-numeric: tabular-nums; }
.ag-num.bad input { border-color: var(--ag-error); }
.ag-cfg { margin-top: 0; }
:host([narrow]) .ag-sen-layout.open { grid-template-columns: 1fr; }
/* Tablet (unter 1300 px): die Optionen eines Sensors als Fenster in der Mitte, wie auf dem Handy mit eigenem Scrollen */
:host([medium]:not([narrow])) .ag-sen-layout.open { grid-template-columns: minmax(0, 1180px); }
:host([medium]:not([narrow])) dialog.ag-sheetdlg { width: min(560px, calc(100vw - 48px)); overflow: hidden; padding-bottom: 0; }
:host([medium]:not([narrow])) dialog.ag-sheetdlg > .ag-side-body { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: none; }
:host([medium]:not([narrow])) dialog.ag-sheetdlg .ag-grab { display: none; }
dialog.ag-sheetdlg > .ag-side-body:focus, .ag-sheet > .ag-side-body:focus { outline: none; }
/* Blatt des Sensors auf dem Handy: ganzer Bildschirm wie jedes Fenster; nur die Optionen scrollen, Kopf und Leiste "Fertig" stehen fest */
:host([narrow]) dialog.ag-sheetdlg { overflow: hidden; padding-bottom: 0; }
:host([narrow]) dialog.ag-sheetdlg > .ag-side-body { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: none; }
:host([narrow]) .ag-list-head { margin-top: 2px; }

/* 0.4.0: Aktionen als Ablauf, Benachrichtigungen */

/* Ablauf: eine gedachte senkrechte Achse bei --wf-x. Markenzeile, Plus und Linienstücke sitzen im Fluss mittig auf ihr, nichts ist
   absolut gelegt: die Linie kann darum nie über einem Symbol liegen und ist in jeder Breite und jedem Design gleich. */
.ag-wf-line, .ag-wf-end { --wf-x: 34px; }
.ag-wf-line { position: relative; display: flex; flex-direction: column; align-items: stretch; max-width: 820px; }
.ag-wf-start .ag-mini { background-color: var(--ag-bg); }
.ag-wf-start .ag-mini.err { background-image: linear-gradient(var(--ag-error-soft), var(--ag-error-soft)); }
.ag-wf-start .ag-mini.ok { background-image: linear-gradient(var(--ag-success-soft), var(--ag-success-soft)); }
/* Punkte der Verzögerungen (1.19.0): gelbe Uhr; Kapitel der Aktionen-Seite */
.ag-wf-start .ag-mini.warn { background-image: linear-gradient(var(--ag-warning-soft), var(--ag-warning-soft)); color: var(--ag-warning-text); }
.ag-wf-sub { display: block; font-weight: 400; font-size: 13px; margin-top: 1px; }
.ag-wf-chap { margin: 26px 0 10px; }
.ag-wf-chap:first-child { margin-top: 4px; }
.ag-wf-chap .ag-chap-h { margin-bottom: 0; }
.ag-delaypill { background: var(--ag-primary-soft); color: var(--ag-primary); }
/* Pille "Beta" (2.17.0): klein, neben dem Titel, violett (Wunsch des Nutzers 2026-12-14; eine Markierung, kein ungespeicherter Stand: nie orange) */
.ag-beta { --ag-beta: #8e24aa; display: inline-flex; align-items: center; vertical-align: 2px; margin-left: 8px; height: 20px; padding: 0 8px; border-radius: 999px; background: color-mix(in srgb, var(--ag-beta) 15%, transparent); color: var(--ag-beta); font-size: 11.5px; font-weight: 600; letter-spacing: .02em; white-space: nowrap; }
:host([dark]) .ag-beta { --ag-beta: #ce93d8; }
.ag-delayfixed { opacity: .5; margin-top: 12px; }
.ag-wf-start { display: flex; align-items: center; gap: 10px; padding: 6px 20px 0 calc(var(--wf-x) - 14px); font-weight: 500; }
.ag-wf-plus { display: flex; flex-direction: column; align-items: center; width: 28px; margin-left: calc(var(--wf-x) - 14px); }
.ag-wf-seg { flex: none; width: 1.5px; height: 16px; background: var(--ag-divider); }
/* Alle Verbindungen sehen gleich aus (1.10.0): Schritte laufen standardmässig weiter; hält einer den nächsten auf, sagt es die Pille
   auf dem Schritt. Hinter dem letzten Plus der Aktionen nach dem Quittieren folgt nichts: dort endet die Linie, daneben ein Hinweis. */
.ag-wf-plus { position: relative; }
.ag-wf-plus.last > .ag-wf-seg:last-of-type { visibility: hidden; }
.ag-wf-plushint { position: absolute; left: calc(100% + 12px); top: 50%; transform: translateY(-50%); width: max-content; max-width: min(520px, calc(100vw - 110px)); }
.ag-wf-after { max-width: 820px; }
.ag-waitpill { display: inline-flex; align-items: center; gap: 6px; margin-top: 8px; min-height: 28px; padding: 2px 10px; border-radius: 999px; background: var(--ag-warning-soft); color: var(--ag-warning-text); font-size: 12.5px; font-weight: 500; }
.ag-wf-add { position: relative; width: 28px; height: 28px; border-radius: 50%; border: 0; background: var(--ag-card); color: var(--ag-primary); display: grid; place-items: center; cursor: pointer; padding: 0; flex: none; }
/* Gestrichelter Ring aus 12 gleichen Strichen: je ein Strich liegt genau oben und genau unten, wo die Linien ihn treffen (ein CSS-Rand mit "dashed" liess dort eine Lücke) */
.ag-wf-add::before { content: ""; position: absolute; inset: 0; border-radius: 50%; pointer-events: none; background: repeating-conic-gradient(from -7.5deg, var(--ag-primary) 0 15deg, transparent 15deg 30deg); -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 1.5px), #000 calc(100% - 1.5px)); mask: radial-gradient(farthest-side, transparent calc(100% - 1.5px), #000 calc(100% - 1.5px)); }
.ag-wf-add:hover { background: var(--ag-primary-soft); }
/* Läuft nebenher: gestrichelte Linie genau zwischen Karte und Plus (nie in die Karte hinein). Die Lücken sind deckend in der Seitenfarbe,
   so scheint die durchgehende Hauptlinie dahinter nicht durch und es entsteht keine doppelte Linie */
.ag-wf-step { display: flex; align-items: center; gap: 12px; padding: 12px 14px; position: relative; z-index: 1; }
.ag-wf-icon { width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; flex: none; background: var(--ag-primary-soft); color: var(--ag-primary); }
.ag-wf-icon.k-notify, .ag-wf-icon.k-sound { background: var(--ag-error-soft); color: var(--ag-error); }
.ag-wf-icon.k-dechime { background: var(--ag-success-soft); color: var(--ag-success); }
.ag-wf-icon.k-acknowledge { background: var(--ag-success-soft); color: var(--ag-success); }
/* Voralarm: Warnfarbe (leiser Vorbote), Aktivierungston: die Farbe des Panels (freundlich); der Alarmton bleibt rot */
.ag-wf-icon.k-prealarm { background: var(--ag-warning-soft); color: var(--ag-warning-text); }
.ag-wf-icon.k-healthcheck { background: color-mix(in srgb, #d6336c 14%, transparent); color: #d6336c; } /* wie das Herz der HealthCheck-Dienste */
:host([dark]) .ag-wf-icon.k-healthcheck { color: #f06595; }
/* Aufruf der Aktion "HealthCheck melden": nur Anzeige (kein Feld), schlichter Text ohne Rand und Eingabefläche, mit Kopierknopf rechts */
.ag-hccall { display: flex; align-items: flex-start; gap: 8px; padding: 2px 0; }
.ag-hcpreview { flex: 1; min-width: 0; display: block; background: none; border: 0; padding: 4px 0; color: var(--ag-text); line-height: 1.5; overflow-wrap: anywhere; word-break: break-all; user-select: text; cursor: default; }
.ag-hcpreview.none { color: var(--ag-text2); font-family: inherit; }
.ag-hccall .ag-copy[hidden] { display: none; }
.ag-wf-icon.k-wait { background: var(--ag-subtle); color: var(--ag-text2); }
/* Kamerabilder ans Handy (2.51.0): die Farbe der Kameras */
.ag-wf-icon.k-camera { background: color-mix(in srgb, #00838f 14%, transparent); color: #00838f; }
:host([dark]) .ag-wf-icon.k-camera { color: #4fb3bf; }
.ag-wf-icon.k-end { background: var(--ag-success-soft); color: var(--ag-success); }
.ag-wf-text { flex: 1; min-width: 0; }
.ag-wf-text b { font-weight: 700; }
.ag-wf-text .ag-small { overflow-wrap: anywhere; }
.ag-nw { white-space: nowrap; } /* common.js txt: Zahl und Einheit, Trennpunkt am Zeilenende (2.13.3) */
/* Knöpfe je Schritt (1.17.4): umrandet wie Knöpfe, mindestens 44 px, mit Abstand, damit sie sich auf dem Handy treffen lassen */
.ag-wf-btns { display: flex; gap: 10px; flex: none; }
.ag-wf-btns .ag-iconbtn { width: 44px; height: 44px; border: 1px solid color-mix(in srgb, var(--ag-text2) 40%, transparent); background: var(--ag-card); color: var(--ag-text); }
.ag-wf-btns .ag-iconbtn:hover { background: var(--ag-hover); }
.ag-wf-btns .ag-iconbtn:disabled { opacity: .3; cursor: default; }
/* Knöpfe, die eine Aktion auslösen (1.73.0, Wunsch des Nutzers 2026-11-20): "Lebenszeichen senden" leicht grün, "Fehler senden" leicht orange, "Alarm senden" leicht rötlich; Stift und Papierkorb
   bleiben neutral. Läuft der Test (ag-running), gilt der rote Stopp-Knopf. */
.ag-wf-btns .ag-iconbtn[data-hc="test-ok"]:not(.ag-running), .ag-wf-btns .ag-iconbtn[data-sv="test-ok"]:not(.ag-running), .ag-wf-btns .ag-iconbtn[data-grp="dl-test"]:not(.ag-running), .ag-wf-btns .ag-iconbtn[data-sv="dl-test"]:not(.ag-running) { color: var(--ag-success); background: var(--ag-success-soft); border-color: color-mix(in srgb, var(--ag-success) 45%, transparent); }
.ag-wf-btns .ag-iconbtn[data-hc="test-fail"]:not(.ag-running), .ag-wf-btns .ag-iconbtn[data-sv="test-fail"]:not(.ag-running) { color: var(--ag-warning-text); background: var(--ag-warning-soft); border-color: color-mix(in srgb, var(--ag-warning) 50%, transparent); }
.ag-wf-btns .ag-iconbtn[data-hc="test-ok"]:not(.ag-running):hover, .ag-wf-btns .ag-iconbtn[data-sv="test-ok"]:not(.ag-running):hover, .ag-wf-btns .ag-iconbtn[data-grp="dl-test"]:not(.ag-running):not(:disabled):hover, .ag-wf-btns .ag-iconbtn[data-sv="dl-test"]:not(.ag-running):not(:disabled):hover { background: color-mix(in srgb, var(--ag-success) 24%, transparent); }
.ag-wf-btns .ag-iconbtn[data-hc="test-fail"]:not(.ag-running):hover, .ag-wf-btns .ag-iconbtn[data-sv="test-fail"]:not(.ag-running):hover { background: color-mix(in srgb, var(--ag-warning) 28%, transparent); }
/* Läuft ein Test, ist der Stopp-Knopf rot und pulsiert: auf einen Blick zu sehen, wo man es wieder anhält */
/* Laufender Play-Knopf, überall gleich (Vorgabe des Nutzers, 2026-11-17): rot, weisses Stopp-Symbol, pulsiert (common.js onceBtn, paintOnce) */
.ag-iconbtn.ag-running, .ag-btn.ag-running { background: var(--ag-error); border-color: var(--ag-error); color: #fff; animation: ag-running 1.4s ease-out infinite; }
.ag-iconbtn.ag-running:hover, .ag-btn.ag-running:hover { background: color-mix(in srgb, var(--ag-error) 88%, #000); color: #fff; }
@keyframes ag-running { 0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--ag-error) 55%, transparent); } 70%, 100% { box-shadow: 0 0 0 10px transparent; } }
@media (prefers-reduced-motion: reduce) { .ag-iconbtn.ag-running, .ag-btn.ag-running { animation: none; } }
/* Ende des Ablaufs: die Linie des Ablaufs endet an der Marke "Alarm endet" und läuft nie durch die Karten */
.ag-wf-end { position: relative; max-width: 820px; }
.ag-wf-end::before { content: ""; display: block; width: 1.5px; height: 12px; margin-left: calc(var(--wf-x) - 0.75px); background: var(--ag-primary); }
.ag-wf-end .ag-wf-start { padding-top: 0; }
.ag-wf-endcard { margin: 8px 0 0; padding: 12px 14px; display: flex; align-items: center; gap: 12px; }
.ag-wf-endcard .ag-wf-text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.ag-wf-line > .ag-card { position: relative; z-index: 1; }
/* Zonenfarben (1.40.0): jede Zone hat ihre Farbe; Schritte laufen von ihr (22 %) nach neutral, die Verbindungslinie trägt sie, die Pille nennt die Zone in Worten */
.ag-wf-arming { --z: #ffb74d; }
.ag-wf-entry { --z: #ef6c00; }
.ag-wf-armed { --z: #ff8a80; }
.ag-wf-main { --z: #d32f2f; }
.ag-wf-after, .ag-wf-end { --z: #81c784; }
.ag-wf-mon-out { --z: #ffb74d; }
.ag-wf-mon-ok { --z: #81c784; }
.ag-wf-disarmed { --z: #2e7d32; }
.ag-wf-report { --z: #607d8b; max-width: 820px; margin-bottom: 10px; }
.ag-wf-start .ag-mini.quiet { background-image: linear-gradient(color-mix(in srgb, #607d8b 20%, transparent), color-mix(in srgb, #607d8b 20%, transparent)); color: #546e7a; }
/* Feste Meldung eines Punkts (1.62.0): Karte wie "Abschlussmeldung", in der Farbe der Zone, mit Schalter; ausgeschaltet blass */
.ag-wf-line > .ag-wf-notice { max-width: 820px; background: linear-gradient(100deg, color-mix(in srgb, var(--z) 22%, var(--ag-card)) 0%, var(--ag-card) 70%); }
.ag-wf-notice > .ag-toggle { flex: none; margin: 0; }
.ag-wf-notice.off > .ag-wf-icon, .ag-wf-notice.off > .ag-wf-text { opacity: .55; }
/* Hinweis unter den Störungsmeldungen: Luft zur Karte darüber und zum nächsten Kapitel (1.63.0, "Text zu nah", Bildschirmfoto des Nutzers) */
.ag-chap-h.ag-nt-moved { display: flex; gap: 8px; align-items: flex-start; margin: 16px 4px 32px; }
.ag-nt-moved .ag-ic { flex: none; margin-top: 2px; }
.ag-wf-line .ag-wf-step { background: linear-gradient(100deg, color-mix(in srgb, var(--z) 22%, var(--ag-card)) 0%, var(--ag-card) 70%); }
.ag-wf-end .ag-wf-endcard { background: linear-gradient(100deg, color-mix(in srgb, var(--z) 22%, var(--ag-card)) 0%, var(--ag-card) 70%); }
/* Die Linien zum Plus-Knopf haben seine Farbe (nicht die der Zone) und treffen ihn oben und unten genau in der Mitte */
.ag-wf-seg { background: var(--ag-primary); align-self: center; }
.ag-zone { display: flex; width: fit-content; max-width: 100%; align-items: center; margin-top: 8px; min-height: 24px; padding: 1px 10px; border-radius: 999px; font-size: 12px; font-weight: 500; background: color-mix(in srgb, var(--z) 18%, transparent); color: color-mix(in srgb, var(--z) 55%, var(--ag-text)); }
/* contents: sonst klebt die Leiste nur innerhalb dieses Blocks und scrollt mit weg */
.ag-wf-head { display: contents; }
.ag-wf-head > .ag-tools { margin-bottom: 12px; }
.ag-handle { border: 0; background: transparent; color: var(--ag-text3); width: 30px; height: 44px; border-radius: 10px; display: grid; place-items: center; cursor: grab; flex: none; touch-action: none; padding: 0; }
.ag-handle:hover, .ag-handle:focus-visible { background: var(--ag-hover); color: var(--ag-text2); }
.ag-wf-step.dragging { z-index: 5; box-shadow: 0 10px 28px rgba(0,0,0,.28); cursor: grabbing; transition: none; }
.ag-wf-step { transition: transform .15s ease; }
/* Liste, in die der gezogene Schritt beim Loslassen fällt (1.22.0) */
.ag-wf-line.ag-drop { outline: 2px dashed var(--ag-primary); outline-offset: 8px; border-radius: 18px; background: var(--ag-primary-soft); }
/* Liste, die diese Art von Schritt nicht aufnimmt */
.ag-wf-line.ag-drop-no { outline: 2px dashed var(--ag-error); outline-offset: 8px; border-radius: 18px; background: var(--ag-error-soft); }
.ag-dragging, .ag-dragging * { cursor: grabbing !important; user-select: none; -webkit-user-select: none; }
.ag-ef { display: flex; flex-direction: column; gap: 6px; margin: 14px 0; }
.ag-ef-l { font-weight: 500; }
.ag-ef-h { color: var(--ag-text2); font-size: 12.5px; line-height: 1.35; }
.ag-ef-row { display: flex; flex-direction: row; align-items: flex-start; gap: 12px; }
.ag-ef-row .ag-settx { min-width: 0; }
.ag-ef-row .ag-toggle { margin: 1px 0 0; }
/* Eine Schalterzeile hat Luft zu dem, was vor ihr steht, und zum Regler, der zu ihr gehört */
.ag-efcard > * + .ag-ef-row { margin-top: 14px; }
.ag-ef-row + .ag-ef-range { margin-top: 14px; }
.ag-ef-range label { display: flex; justify-content: space-between; gap: 10px; font-size: 13px; color: var(--ag-text2); }
.ag-ef-range { max-width: 50%; min-width: 260px; }
/* Regler je Medienplayer (1.17.3): Luft zum Schalter darüber, zwischen den Reglern und zur Beschriftung */
.ag-ef-range label { margin-bottom: 8px; }
.ag-ef-range + .ag-ef-range, .ag-pervol + .ag-ef-range { margin-top: 20px; }
.ag-pervol { margin-bottom: 4px; }
:host([narrow]) .ag-ef-range { max-width: none; min-width: 0; }
.ag-ef-range .ag-range { max-width: none; }
.ag-ef-val { font-weight: 500; color: var(--ag-text); font-variant-numeric: tabular-nums; }
/* Regler der Lautstärke (1.143.0, Mockup lautstaerke-regler-v1, Variante E): Spur mit Füllung und Symbol, rechts das Zahlfeld. Die Spur ist genau
   so hoch wie ein Schalter (.ag-toggle, 22 px, Wunsch des Nutzers 2026-12-05) und gleich gerundet. Das echte input[type=range] liegt unsichtbar
   darüber (Ziehen, Tastatur) und reicht oben und unten über die Spur hinaus, damit man es am Handy trifft; die Füllung folgt --vs. Bei kleinen
   Werten bleibt die Füllung so breit wie das Symbol, damit es immer auf Farbe steht. */
.ag-vs-line { display: flex; align-items: center; gap: 10px; }
.ag-vs-track { position: relative; flex: 1; min-width: 0; height: 22px; border-radius: 999px; background: color-mix(in srgb, var(--ag-text) 25%, transparent); }
.ag-vs-track > i { position: absolute; left: 0; top: 0; bottom: 0; width: max(30px, var(--vs, 0%)); border-radius: 999px; background: var(--ag-primary); }
.ag-vs-track.zero > i { background: color-mix(in srgb, var(--ag-text2) 70%, var(--ag-card)); }
.ag-vs-ic { position: absolute; left: 8px; top: 50%; transform: translateY(-50%); display: flex; color: #fff; pointer-events: none; }
.ag-vs-range { position: absolute; left: 0; right: 0; top: -9px; bottom: -9px; width: 100%; height: auto; margin: 0; opacity: 0; cursor: pointer; touch-action: pan-y; }
.ag-vs-track:has(.ag-vs-range:focus-visible) { outline: 2px solid var(--ag-primary); outline-offset: 2px; }
.ag-vs-num { flex: none; }
.ag-num.ag-vs-num input { width: 64px; height: 32px; padding: 0 4px; text-align: center; font-weight: 500; }
.ag-req { font-size: 11px; font-weight: 400; color: var(--ag-error); }
.ag-opt { border: 1px solid var(--ag-divider); border-radius: 12px; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px; }
.ag-more { margin: 10px 0; border-top: 1px solid var(--ag-divider); padding-top: 8px; }
.ag-more > summary { cursor: pointer; font-weight: 500; padding: 8px 0; min-height: 28px; }
.ag-combo { position: relative; }
.ag-search { display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 6px 0 12px; border-radius: 12px; background: var(--ag-bg); border: 1px solid var(--ag-divider); color: var(--ag-text2); }
.ag-search:focus-within { border-color: var(--ag-primary); }
.ag-search input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; color: var(--ag-text); font: inherit; height: 100%; }
.ag-search input::-webkit-search-cancel-button { display: none; }
/* Auswahllisten rollen nur nach unten, nie seitlich (2.44.0, Wunsch des Nutzers): ein langer Name oder eine Entitäts-ID ohne Leerzeichen bricht um,
   sonst wird die Zeile breiter als die Liste, und der Finger zieht alles nach links und rechts */
.ag-combo-list, .ag-elist, .ag-pl-trayrows, .ag-pl-sensorpick { overflow-wrap: anywhere; }
.ag-combo-list > *, .ag-pl-trayrows > *, .ag-pl-sensorpick > * { flex-shrink: 0; }
.ag-combo-list { display: none; flex-direction: column; max-height: 220px; overflow: hidden auto; margin-top: 6px; border: 1px solid var(--ag-divider); border-radius: 12px; background: var(--ag-card); }
.ag-combo.open .ag-combo-list { display: flex; }
.ag-combo-item { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; padding: 8px 12px; min-height: 44px; justify-content: center; border: 0; border-bottom: 1px solid var(--ag-divider); background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.ag-combo-item:last-child { border-bottom: 0; }
.ag-combo-item:hover { background: var(--ag-hover); }
.ag-combo-item > * { max-width: 100%; }
.ag-combo-item small { color: var(--ag-text2); font-size: 11.5px; }
.ag-combo-item.cur { background: var(--ag-primary-soft); }
.ag-search.off { opacity: .5; }
.ag-cbox .ag-search { cursor: text; }
.ag-cbox .ag-search .ag-ic:last-child { transform: rotate(90deg); margin-left: auto; opacity: .7; }
.ag-combo-more { padding: 8px 12px; }
.ag-tone { display: flex; gap: 8px; align-items: center; }
.ag-tone select { flex: 1; min-width: 0; }
.ag-pv { display: inline-flex; gap: 2px; padding: 2px; border-radius: 999px; border: 1px dashed var(--ag-warning-text); flex: none; }
.ag-pv .ag-iconbtn { width: 36px; height: 36px; }
.ag-pv .ag-iconbtn:disabled { opacity: .3; cursor: default; }
.ag-pv-note { display: flex; gap: 6px; align-items: flex-start; font-size: 12px; color: var(--ag-warning-text); line-height: 1.35; }
.ag-pv-note .ag-ic { flex: none; margin-top: 1px; }
.ag-act { display: inline-flex; align-items: center; gap: 8px; height: 40px; padding: 0 14px; border-radius: 12px; border: 1px solid var(--ag-divider); background: var(--ag-card); color: var(--ag-text); font: inherit; cursor: pointer; }
.ag-act.on { background: var(--ag-primary-soft); border-color: transparent; color: var(--ag-primary); font-weight: 500; }
.ag-actions { display: flex; flex-direction: column; gap: 10px; }
.ag-actions + .ag-small { margin-top: 12px; }
/* Farbe einer Lampe (2.43.0): fertige Farben wie in den Regeln der Überwachung (.ag-swatch) und eine freie Wahl */
.ag-blinkfollow { margin: 8px 0 4px; }
.ag-opt .ag-swatch { padding: 0; color: #fff; }
.ag-opt .ag-swatch svg { filter: drop-shadow(0 0 2px rgba(0, 0, 0, .75)); }
.ag-opt input.ag-colorin { background: conic-gradient(red, yellow, lime, cyan, blue, magenta, red); appearance: none; -webkit-appearance: none; }
.ag-colorin::-webkit-color-swatch-wrapper { padding: 9px; }
.ag-colorin::-webkit-color-swatch { border: 2px solid #fff; border-radius: 50%; }
.ag-colorin::-moz-color-swatch { border: 2px solid #fff; border-radius: 50%; }
/* Deaktivierter Schritt (2.43.0): ausgegraut, die Knöpfe bleiben voll bedienbar */
.ag-wf-line .ag-wf-step.ag-stepoff { background: var(--ag-subtle); border-style: dashed; }
.ag-wf-step.ag-stepoff > .ag-wf-icon { filter: grayscale(1); opacity: .45; }
.ag-wf-step.ag-stepoff > .ag-wf-text > :not(.ag-offpill), .ag-wf-step.ag-stepoff > .ag-wf-ghead > .ag-wf-gtitle > :not(.ag-offpill), .ag-wf-step.ag-stepoff > .ag-wf-glist { opacity: .5; }
.ag-wf-step.ag-stepoff > .ag-wf-ghead .ag-wf-gpill { background: var(--ag-text2); }
/* Gefülltes Rot mit weisser Schrift (2.44.0, Wunsch des Nutzers): auf den ersten Blick; das zarte Rot trägt schon die Pille "Alarm", Orange die Verzögerungen */
.ag-waitpill.ag-offpill { background: color-mix(in srgb, var(--ag-error) 82%, #000); color: #fff; font-weight: 600; margin-right: 6px; }
.ag-offnote { display: flex; align-items: flex-start; gap: 10px; margin-top: 12px; padding: 12px 14px; border-radius: 12px; background: var(--ag-error-soft); color: var(--ag-error); font-size: 13.5px; font-weight: 500; line-height: 1.4; }
.ag-offnote svg { flex: none; }
.ag-step-foot .ag-offbtn { margin-right: auto; }
:host([narrow]) .ag-step-foot { flex-wrap: wrap; }
:host([narrow]) .ag-step-foot > .ag-btn { flex: 1 1 0; justify-content: center; }
:host([narrow]) .ag-step-foot > .ag-offbtn { flex: 1 1 100%; margin-right: 0; }
/* Vollbild (2.44.0, Wunsch des Nutzers 2026-12-29: "Vollscreen, auch auf dem Handy"): bis an jeden Rand, ohne Streifen oben; am Computer weder verschieben noch in
   der Grösse ändern (windows.js). Titel und Knöpfe bleiben stehen, nur die Mitte scrollt */
dialog.ag-dlg.ag-fulldlg, :host([narrow]) dialog.ag-dlg.ag-fulldlg { margin: 0; width: 100vw; max-width: 100vw; height: 100dvh; border-radius: 0; padding-top: var(--ag-st); box-sizing: border-box; }
dialog.ag-dlg.ag-fulldlg[open], :host([narrow]) dialog.ag-dlg.ag-fulldlg[open] { max-height: 100dvh; }
.ag-fulldlg > .ag-dlg-x { top: calc(14px + var(--ag-st)); }
dialog.ag-fulldlg[open] > .ag-dlg-body { flex: 1; }
/* "Aktionen testen" (panel/testrun.js, Mockup aktionen-testen-v1) */
.ag-tr { --ag-trx: max(22px, calc((100vw - 1280px) / 2)); padding: 0 var(--ag-trx); gap: 14px; }
.ag-tr > * { flex: none; }
.ag-tr-head { position: sticky; top: 0; z-index: 4; display: flex; flex-direction: column; gap: 2px; margin: 0 calc(-1 * var(--ag-trx)); padding: 14px calc(var(--ag-trx) + 54px) 12px var(--ag-trx); background: var(--ag-card); border-bottom: 1px solid var(--ag-divider); }
.ag-tr-head > .ag-t2 { padding-left: 54px; margin-top: -10px; font-size: 13.5px; }
.ag-tr-opt { display: grid; grid-template-columns: 400px 1fr; align-items: center; gap: 8px 20px; }
.ag-tr-opt .ag-t2 { font-size: 14px; }
.ag-tr-all { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 44px; }
.ag-tr-allck { display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 0 14px; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; text-align: left; }
.ag-tr-allck b { font-weight: 600; }
.ag-tr .ag-box { margin: 0; flex: none; width: 24px; height: 24px; pointer-events: none; }
.ag-tr-cols { display: grid; gap: 16px; align-items: start; padding-bottom: 20px; }
.ag-tr-cols.n2 { grid-template-columns: 1fr 1fr; }
.ag-tr-col { display: grid; gap: 12px; min-width: 0; }
.ag-tr-ph { border: 1px solid var(--ag-divider); border-radius: 16px; overflow: hidden; background: var(--ag-card); }
.ag-tr-ph.now { border-color: var(--ag-primary); box-shadow: 0 0 0 1px var(--ag-primary); }
.ag-tr-phh { display: flex; align-items: stretch; background: linear-gradient(90deg, color-mix(in srgb, var(--c) 18%, transparent), transparent 65%); }
.ag-tr-ck { flex: none; display: grid; place-items: center; width: 50px; padding: 0; border: 0; background: none; color: inherit; cursor: pointer; }
.ag-tr-ck.off { cursor: default; opacity: .35; }
.ag-tr-ex { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; min-height: 62px; padding: 9px 14px 9px 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.ag-tr-ic { flex: none; width: 36px; height: 36px; border-radius: 11px; display: grid; place-items: center; color: color-mix(in srgb, var(--c) 82%, var(--ag-text)); background: color-mix(in srgb, var(--c) 20%, transparent); }
.ag-tr-tx { flex: 1; min-width: 0; }
.ag-tr-tx b { display: block; font-weight: 500; overflow-wrap: anywhere; }
.ag-tr-ex b { font-weight: 600; }
.ag-tr-tx small { display: block; color: var(--ag-text2); font-size: 13px; line-height: 1.35; overflow-wrap: anywhere; }
.ag-tr-tx small.ag-tr-bad { color: var(--ag-error); font-weight: 500; }
.ag-tr-chev { flex: none; width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; background: var(--ag-subtle); color: var(--ag-text2); transition: transform .2s; }
.ag-tr-ph.open .ag-tr-chev { transform: rotate(90deg); }
.ag-tr-row { display: flex; align-items: center; gap: 12px; width: 100%; box-sizing: border-box; min-height: 58px; padding: 9px 14px 9px 13px; border: 0; border-top: 1px solid var(--ag-divider); background: var(--ag-card); color: inherit; font: inherit; text-align: left; }
button.ag-tr-row { cursor: pointer; }
.ag-tr-row.sub { padding-left: 48px; }
.ag-tr-row .ag-wf-icon { flex: none; width: 36px; height: 36px; order: 0; margin: 0; }
.ag-tr-row.un > .ag-wf-icon, .ag-tr-row.un > .ag-tr-tx { opacity: .5; }
.ag-tr-row.off > .ag-wf-icon, .ag-tr-row.off > .ag-tr-tx > :not(.ag-offpill), .ag-tr-row.off > .ag-box { opacity: .4; }
.ag-tr-row .ag-offpill { align-self: flex-start; }
.ag-tr-row.run { background: color-mix(in srgb, var(--ag-primary) 13%, var(--ag-card)); }
.ag-tr-chip { flex: none; padding: 3px 9px; border-radius: 999px; background: var(--ag-subtle); color: var(--ag-text2); font-size: 12.5px; white-space: nowrap; }
.ag-tr-st { flex: none; width: 24px; height: 24px; display: grid; place-items: center; color: var(--ag-text2); }
.ag-tr-st.ok { color: var(--ag-success); }
.ag-tr-st.bad { color: var(--ag-error); }
.ag-tr-spin { width: 20px; height: 20px; box-sizing: border-box; border-radius: 50%; border: 3px solid color-mix(in srgb, var(--ag-primary) 28%, transparent); border-top-color: var(--ag-primary); animation: ag-tr-spin .8s linear infinite; }
@keyframes ag-tr-spin { to { transform: rotate(1turn); } }
@media (prefers-reduced-motion: reduce) { .ag-tr-spin { animation-duration: 3s; } .ag-tr-chev { transition: none; } }
.ag-tr-sum { --c: var(--ag-warning-text); display: flex; gap: 14px; align-items: flex-start; padding: 14px; border-radius: 16px; background: color-mix(in srgb, var(--c) 13%, transparent); }
.ag-tr-sum.ok { --c: var(--ag-success); }
.ag-tr-sum.bad { --c: var(--ag-error); }
.ag-tr-sum b, .ag-tr-sum div > span { display: block; }
.ag-tr-sum b { font-size: 17px; font-weight: 600; }
.ag-tr-sum div > span { color: var(--ag-text2); font-size: 13.5px; line-height: 1.4; }
.ag-tr-sum div > span:nth-child(2) { color: var(--ag-text); margin-bottom: 4px; }
.ag-tr .ag-tr-foot, .ag-fulldlg > .ag-tr-foot { flex-wrap: wrap; align-items: center; }
.ag-tr > .ag-tr-foot { position: sticky; bottom: 0; margin: auto calc(-1 * var(--ag-trx)) 0; padding: 14px var(--ag-trx) calc(14px + var(--ag-sbf)); }
.ag-tr-count { margin-right: auto; font-size: 14px; }
.ag-tr-prog { flex: 1 1 100%; height: 6px; border-radius: 9px; background: var(--ag-subtle); overflow: hidden; }
.ag-tr-prog > i { display: block; height: 100%; background: var(--ag-primary); transition: width .3s; }
.ag-btn.ag-tr-stop { background: var(--ag-error); border-color: var(--ag-error); color: #fff; }
.ag-btn.ag-tr-stop:focus-visible { outline-color: var(--ag-error); }
.ag-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
:host([narrow]) .ag-tr { --ag-trx: 14px; }
:host([narrow]) .ag-tr-head > .ag-t2 { padding-left: 50px; }
:host([narrow]) .ag-tr-opt { grid-template-columns: 1fr; }
:host([narrow]) .ag-tr-cols.n2 { grid-template-columns: 1fr; gap: 12px; }
:host([narrow]) .ag-tr-row.sub { padding-left: 30px; }
:host([narrow]) .ag-tr-row.un .ag-tr-chip { display: none; }
:host([narrow]) .ag-tr-count { flex: 1 1 100%; }
:host([narrow]) .ag-tr-foot > .ag-btn { flex: 1 1 0; justify-content: center; white-space: nowrap; }
.ag-log-tools { margin-bottom: 4px; flex-direction: column; align-items: stretch; gap: 10px; }
.ag-lfields { display: flex; flex-wrap: wrap; gap: 12px 16px; }
.ag-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.ag-fieldrow { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.ag-lrange { display: flex; align-items: center; gap: 8px; color: var(--ag-text2); font-size: 14px; }
:host([narrow]) .ag-field { flex: 1 1 100%; }
:host([narrow]) .ag-fieldrow > .ag-select { flex: 1 1 auto; }
.ag-log-body { margin-bottom: 24px; }
.ag-date { height: 38px; border-radius: 999px; padding: 0 12px; min-width: 150px; }
.ag-ldates { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
/* Handy: die Auswahl füllt die erste Zeile, die Datumsfelder stehen in der zweiten, gleich breit nebeneinander */
:host([narrow]) .ag-log-tools .ag-fieldrow { flex-wrap: wrap; }
:host([narrow]) .ag-log-tools .ag-fieldrow > .ag-select { flex: 1 1 100%; }
:host([narrow]) .ag-log-tools .ag-ldates { flex: 1 1 100%; flex-wrap: nowrap; }
:host([narrow]) .ag-log-tools .ag-date { flex: 1 1 0; min-width: 0; }
.ag-inc { padding: 0; margin-bottom: 12px; overflow: hidden; }
.ag-inc-head { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 14px; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.ag-inc-head:hover { background: var(--ag-hover); }
.ag-inc-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.ag-inc-text b { font-weight: 500; overflow-wrap: anywhere; }
.ag-inc-arrow { transition: transform .2s ease; flex: none; }
.ag-inc.open .ag-inc-arrow { transform: rotate(90deg); }
.ag-inc-body { padding: 4px 16px 16px; border-top: 1px solid var(--ag-divider); }
/* Alarmansicht (2.46.0, Mockup alarm-ansicht-v1, Variante A): Band der Phasen über den Bahnen der Sensoren, die Farbe der Phase (--z, .ag-wf-…) auch dahinter */
.ag-wf-icon.ag-inc-early { background: var(--ag-warning-soft); color: var(--ag-warning-text); }
.ag-lg { display: flex; flex-direction: column; padding: 14px 0 6px; }
.ag-lg-row, .ag-lg-phrow { display: grid; grid-template-columns: minmax(110px, 200px) minmax(0, 1fr); gap: 12px; }
.ag-lg-name { display: flex; align-items: center; gap: 8px; font-size: 13px; line-height: 1.25; min-width: 0; }
.ag-lg-name span:last-child { overflow-wrap: anywhere; }
.ag-lg-band { position: relative; height: 28px; margin-bottom: 2px; }
.ag-lg-ph { position: absolute; top: 0; height: 28px; box-sizing: border-box; display: flex; flex-wrap: wrap; column-gap: 5px; padding: 0 6px 0 3px; overflow: hidden; border-radius: 8px 8px 0 0; border-right: 2px solid var(--ag-card);
  background: color-mix(in srgb, var(--z) 22%, var(--ag-card)); color: color-mix(in srgb, var(--z) 55%, var(--ag-text)); font-size: 12.5px; line-height: 28px; white-space: nowrap; }
.ag-lg-ph:last-child { border-right: 0; }
.ag-lg-ph > * { height: 28px; flex: none; }
.ag-lg-ph b { font-weight: 600; }
.ag-lg-plot { position: relative; min-height: 34px; border-bottom: 1px solid var(--ag-divider); }
.ag-lg-back { position: absolute; top: 0; bottom: 0; box-sizing: border-box; background: color-mix(in srgb, var(--z) 9%, transparent); border-left: 2px solid color-mix(in srgb, var(--z) 70%, transparent); }
.ag-lg-bar { position: absolute; top: 50%; height: 18px; margin-top: -9px; border-radius: 5px; background: var(--ag-error); min-width: 4px; container-type: inline-size; }
.ag-lg-bar b { position: absolute; left: 6px; top: 0; color: var(--ag-card); font-size: 11.5px; font-style: normal; font-weight: 600; line-height: 18px; white-space: nowrap; font-variant-numeric: tabular-nums; }
/* Zu kurzer Balken: die Zeit steht daneben, oder gar nicht, wenn der Nachbar keinen Platz lässt */
@container (max-width: 54px) { .ag-lg-bar b { left: calc(100% + 5px); color: var(--ag-text); } .ag-lg-bar b.before { left: auto; right: calc(100% + 5px); } .ag-lg-bar b.none { display: none; } }
@container (max-width: 88px) { .ag-lg-bar b.long { left: calc(100% + 5px); color: var(--ag-text); } .ag-lg-bar b.long.before { left: auto; right: calc(100% + 5px); } .ag-lg-bar b.long.none { display: none; } }
.ag-lg-bar.gone { background: repeating-linear-gradient(45deg, var(--ag-warning-text), var(--ag-warning-text) 3px, transparent 3px, transparent 6px); }
.ag-lg-mark { position: absolute; top: 0; bottom: 0; width: 2px; margin-left: -1px; z-index: 1; background: var(--ag-text3); }
.ag-lg-axis { position: relative; height: 20px; padding-top: 4px; font-size: 11.5px; color: var(--ag-text2); font-variant-numeric: tabular-nums; }
.ag-lg-axis span { position: absolute; transform: translateX(-50%); white-space: nowrap; }
.ag-lg-axis span:first-child { transform: none; }
.ag-lg-axis span:last-child { transform: translateX(-100%); }
/* Der Ablauf: eine Spalte je Phase, nebeneinander, solange jede 300 px hat */
.ag-seq-cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 14px; align-items: start; margin-top: 16px; }
.ag-seq-cut { margin-top: 10px; }
.ag-seq-ph { min-width: 0; max-width: none; margin: 0; border: 1px solid color-mix(in srgb, var(--z) 35%, var(--ag-divider)); border-radius: 14px; overflow: hidden; }
.ag-seq-h { display: flex; align-items: center; gap: 12px; padding: 9px 13px; background: color-mix(in srgb, var(--z) 13%, var(--ag-card)); }
.ag-seq-h > svg { flex: none; color: color-mix(in srgb, var(--z) 80%, var(--ag-text)); }
.ag-seq-h > div { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.ag-seq-h b { display: block; font-weight: 600; }
.ag-seq-h small, .ag-seq-text small { display: block; color: var(--ag-text2); font-size: 12.5px; }
.ag-seq-h time { flex: none; font-size: 13.5px; font-variant-numeric: tabular-nums; }
.ag-seq { list-style: none; margin: 0; padding: 0; }
.ag-seq-item { display: flex; align-items: center; gap: 12px; padding: 7px 13px; min-height: 48px; box-sizing: border-box; border-top: 1px solid var(--ag-divider); }
.ag-seq-item .ag-mini { flex: none; }
.ag-seq-item.err .ag-mini { background: var(--ag-error-soft); color: var(--ag-error); }
.ag-seq-item.warn .ag-mini { background: var(--ag-warning-soft); color: var(--ag-warning-text); }
.ag-seq-item.info .ag-mini { background: var(--ag-primary-soft); color: var(--ag-primary); }
.ag-seq-item.ok .ag-mini { background: var(--ag-success-soft); color: var(--ag-success); }
.ag-seq-text { flex: 1; min-width: 0; overflow-wrap: anywhere; font-size: 13.5px; }
.ag-seq-text b { font-weight: 500; }
.ag-seq-text .ag-zone { margin: 4px 0 2px; }
.ag-seq-item time { display: flex; flex-direction: column; align-items: flex-end; font-size: 13px; font-variant-numeric: tabular-nums; flex: none; }
.ag-seq-item time small { color: var(--ag-text2); font-size: 11.5px; }
:host([narrow]) :is(.ag-lg-row, .ag-lg-phrow) { grid-template-columns: 104px minmax(0, 1fr); gap: 8px; }
:host([narrow]) .ag-lg-name { font-size: 12.5px; }
:host([narrow]) .ag-lg-name .ag-mini { display: none; }
:host([narrow]) .ag-lg-axis span:nth-child(2) { display: none; } /* drei Uhrzeiten mit AM/PM hätten keinen Platz */
.ag-ntprev { padding: 12px 14px; border-radius: 12px; background: var(--ag-subtle); display: flex; flex-direction: column; gap: 2px; overflow-wrap: anywhere; font-size: 13.5px; }
.ag-chip small { margin-left: 6px; color: var(--ag-text2); font-size: 11.5px; }
/* Ladeanzeige wie in Device Panel (loader.js): der Inhalt bleibt gedimmt, drei Punkte in der Farbe --ld liegen darüber */
.ag-ldwrap > .ag-content { opacity: .28; pointer-events: none; user-select: none; }
.ag-ldblur > .ag-content { opacity: .7; filter: blur(3px); transition: filter .15s ease; }
.ag-ld { position: absolute; left: 50%; top: 40%; width: 72px; height: 72px; margin: -36px 0 0 -36px; pointer-events: none; z-index: 60; } /* über dem Fenster des Assistenten (1.89.0) */
.ag-ld s { position: absolute; width: 14px; height: 14px; border-radius: 50%; background: var(--ld, var(--ag-primary)); box-shadow: 0 0 12px color-mix(in srgb, var(--ld, var(--ag-primary)) 55%, transparent); }
.ag-ld s:nth-child(1) { left: 55px; top: 29px; }
.ag-ld s:nth-child(2) { left: 17px; top: 51px; }
.ag-ld s:nth-child(3) { left: 17px; top: 7px; }
.ag-kinds { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; }
.ag-kind { display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto; column-gap: 12px; align-items: center; text-align: left; padding: 12px; border: 1px solid var(--ag-divider); border-radius: 14px; background: var(--ag-card); cursor: pointer; font: inherit; color: inherit; }
.ag-kind:hover { border-color: var(--ag-primary); }
.ag-kindcams { margin-top: 18px; }
.ag-kind .ag-wf-icon { grid-row: span 2; }
.ag-kind b { font-weight: 500; }
.ag-kind small { color: var(--ag-text2); font-size: 12px; line-height: 1.3; }
/* Ohne eingerichteten Dienst: sichtbar, aber nicht wählbar, mit kurzem orangem Hinweis (der Hinweis bleibt auch auf dem Handy stehen) */
.ag-kind-off { cursor: not-allowed; }
.ag-kind-off > :not(.ag-kind-note) { opacity: 0.5; }
.ag-kind-off:hover { border-color: var(--ag-divider); }
.ag-kind-note { grid-column: 2; font-style: normal; font-size: 12px; font-weight: 500; line-height: 1.3; margin-top: 4px; color: var(--ag-warning-text); }
.ag-dlg-body .list-search { flex: none; height: 48px; min-height: 48px; min-width: 0; padding: 0 8px 0 14px; }
.ag-dlg-body .list-search input { font-size: 15px; }
/* Handy: das Suchfeld im Fenster darf nicht mit "flex: 1 1 100%" der Seite in die Höhe wachsen (Geräteauswahl der Routinen) */
:host([narrow]) .ag-dlg-body .list-search { flex: none; height: 48px; }
.ag-pick-chips { gap: 10px; margin-top: 12px; }
.ag-elist.ag-pick-list { margin-top: 10px; max-height: min(46vh, 380px); }
/* Sensoren hinzufügen am Computer immer gleich hoch (1.90.0, Wunsch des Nutzers 2026-11-25: "egal wie viele Einträge gezeigt werden, damit sind die
   Buttons und Suchfelder immer am gleichen Ort"): das Fenster hat die volle Höhe der Fenster, die Liste füllt den Rest, Suche, Filter und Knöpfe
   springen beim Suchen und Filtern nicht. Auf dem Handy ist es ohnehin der ganze Bildschirm. */
/* Voreinstellungen gezielt auf Sensoren anwenden (1.91.0, Mockup docs/mockups/voreinstellungen-anwenden-v1, Variante A): Zeile unter der Tabelle der
   Voreinstellungen (Symbol oben links, Text, Knopf; nach "Übernehmen" orange umrandet mit "Noch nicht gespeichert") und das Fenster #ag-papply */
.ag-wz-presets > .ag-btnrow { display: flex; gap: 8px; margin-top: 12px; }
.ag-papplyrow { display: flex; gap: 12px; align-items: flex-start; padding: 14px 16px; margin-top: 14px; border: 1px solid var(--ag-divider); border-radius: 16px; background: var(--ag-card); }
.ag-papplyrow > .ag-oav { flex: none; }
.ag-papplyrow .ag-settx { flex: 1; min-width: 0; min-height: var(--ag-tile); display: flex; flex-direction: column; justify-content: center; }
.ag-papplyrow .ag-settx small { display: block; color: var(--ag-text2); font-size: 12.5px; margin-top: 2px; line-height: 1.4; }
.ag-papplyrow .ag-settx small.ag-warntext { color: var(--ag-warning-text); }
.ag-papplyrow .ag-settx small.ag-unsaved { margin-top: 4px; font-size: 12px; }
.ag-papplyrow .ag-btnrow { align-self: center; display: flex; gap: 8px; flex: none; flex-wrap: wrap; justify-content: flex-end; }
.ag-papplyrow.chosen { border-color: color-mix(in srgb, var(--ag-warning) 55%, var(--ag-divider)); background: color-mix(in srgb, var(--ag-warning) 6%, var(--ag-card)); }
:host([narrow]) .ag-papplyrow { flex-wrap: wrap; }
:host([narrow]) .ag-papplyrow .ag-settx { flex: 1 1 0; }
dialog#ag-papply { width: min(1040px, calc(100vw - 32px)); }
:host([narrow]) dialog#ag-papply { width: 100vw; max-width: 100vw; }
:host(:not([narrow])) dialog#ag-papply[open] { height: min(92vh, 900px); }
#ag-papply > .ag-dlg-body { display: flex; flex-direction: column; flex: 1 1 auto; }
.ag-papply-head { display: flex; align-items: center; gap: 12px; padding-right: 44px; }
.ag-papply-head h3 { margin: 0; }
.ag-papply > .ag-t2 { margin-top: 10px; }
.ag-papply-search { margin-top: 12px; }
#ag-papply .ag-pick-chips { margin-top: 12px; }
.ag-elist.ag-papply-list { margin-top: 12px; flex: 1 1 0; min-height: 160px; max-height: none; }
.ag-papply-all { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; gap: 4px; padding: 6px 8px 6px 2px; background: var(--ag-card); border-bottom: 1px solid var(--ag-divider); font-size: 13.5px; }
.ag-papply-all b { font-weight: 600; }
.ag-papply-link { border: 0; background: none; color: var(--ag-primary); font: inherit; font-size: 13px; padding: 8px; min-height: 36px; cursor: pointer; border-radius: 8px; }
.ag-papply-hit { display: flex; align-items: center; gap: 10px; border: 0; background: none; font: inherit; color: inherit; text-align: left; cursor: pointer; padding: 6px 10px; min-height: 44px; border-radius: 10px; }
.ag-papply-hit > .ag-box { margin: 0; flex: none; pointer-events: none; }
.ag-papply-hit > .ag-av { margin: 0; flex: none; }
.ag-box.mixed { background: var(--ag-primary); border-color: var(--ag-primary); color: #fff; }
.ag-papply-grp { display: flex; align-items: center; padding: 2px 2px; background: var(--ag-subtle); border-bottom: 1px solid var(--ag-divider); font-size: 13.5px; }
.ag-papply-grp b { font-weight: 600; }
.ag-papply-grp small { color: var(--ag-text2); font-size: 12.5px; }
.ag-papply-row { display: grid; grid-template-columns: minmax(220px, 300px) minmax(0, 1fr); column-gap: 12px; align-items: start; padding: 4px 12px 4px 2px; border-bottom: 1px solid var(--ag-divider); background: var(--ag-card); }
.ag-papply-row:last-child { border-bottom: 0; }
.ag-papply-row.off .ag-papply-name, .ag-papply-row.off .ag-papply-chgs { opacity: .5; }
.ag-papply-row > .ag-papply-hit { align-items: flex-start; }
.ag-papply-row > .ag-papply-hit > .ag-box, .ag-papply-row > .ag-papply-hit > .ag-av { margin-top: 2px; }
.ag-papply-name { min-width: 0; }
.ag-papply-name b { font-weight: 500; display: block; }
.ag-papply-name small { color: var(--ag-text2); font-size: 12.5px; }
.ag-papply-chgs { display: flex; flex-direction: column; gap: 5px; padding: 11px 0 9px; max-width: 640px; min-width: 0; }
.ag-papply-chg { display: flex; align-items: center; gap: 8px; font-size: 13px; flex-wrap: wrap; }
.ag-papply-chg > svg { color: var(--ag-text2); flex: none; }
.ag-papply-val { display: inline-flex; align-items: center; gap: 6px; margin-left: auto; white-space: nowrap; color: var(--ag-text2); }
.ag-papply-old { text-decoration: line-through; }
.ag-papply-new { color: var(--ag-primary); font-weight: 600; }
.ag-papply-mode { display: inline-flex; align-items: center; padding: 1px 8px; border-radius: 999px; background: var(--ag-subtle); font-size: 11.5px; color: var(--ag-text2); }
.ag-papply-keep { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--ag-text2); }
.ag-papply-keep svg { color: var(--ag-success); flex: none; }
.ag-papply-count { margin-right: auto; color: var(--ag-text2); font-size: 13px; align-self: center; }
:host([narrow]) .ag-papply-row { grid-template-columns: minmax(0, 1fr); padding-bottom: 8px; }
:host([narrow]) .ag-papply-chgs { padding: 0 0 4px 46px; }
:host([narrow]) .ag-papply-val { margin-left: 0; }
:host([narrow]) .ag-papply-chg .ag-papply-opt { flex: 1 1 calc(100% - 30px); }
:host([narrow]) #ag-papply .ag-dlg-btns { flex-wrap: wrap; }
:host([narrow]) #ag-papply .ag-dlg-btns .ag-papply-count { flex: 1 1 100%; }
:host([narrow]) #ag-papply .ag-dlg-btns .ag-btn { flex: 1 1 auto; justify-content: center; }
:host([narrow]) #ag-papply .ag-dlg-btns .ag-btn.primary { flex: 1 1 100%; order: 5; }
:host(:not([narrow])) dialog#ag-pick[open] { height: min(92vh, 900px); }
:host(:not([narrow])) #ag-pick > .ag-dlg-body { flex: 1 1 auto; }
:host(:not([narrow])) #ag-pick .ag-pick-list { flex: 1 1 0; min-height: 120px; max-height: none; }
/* Pillen der Sensorliste (seit 1.72.0 eigener Behälter, den render() nachzeichnet): stehen in der Werkzeugzeile wie vorher */
.ag-senfilters { display: contents; }
.ag-step-ed .ag-sys-top h3 { margin: 0; }
.ag-elist { display: flex; flex-direction: column; max-height: 260px; overflow: hidden auto; border: 1px solid var(--ag-divider); border-radius: 12px; }
/* Zeilen einer Liste schrumpfen nie: in einer Liste mit fester Höhe drückte der Browser sie sonst auf ihre Mindesthöhe, und lange Namen liefen in
   die nächste Zeile (Bildschirmfoto des Nutzers 2026-11-20, 11:30, "Messwerte hinzufügen" auf dem Handy) */
.ag-elist > * { flex-shrink: 0; }
.ag-erow { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: 0; border-bottom: 1px solid var(--ag-divider); background: var(--ag-card); text-align: left; cursor: pointer; font: inherit; color: inherit; min-height: 44px; }
.ag-erow:last-child { border-bottom: 0; }
.ag-erow .ag-box { margin: 0; width: 24px; height: 24px; pointer-events: none; }
.ag-erow small { display: block; font-size: 11.5px; }
.ag-erow.on { background: var(--ag-primary-soft); }
.ag-fld { display: flex; flex-direction: column; gap: 6px; }
.ag-fld input[type="range"], .ag-range { width: 100%; max-width: 320px; accent-color: var(--ag-primary); }
.ag-input { height: 40px; border-radius: 10px; border: 1px solid var(--ag-divider); background: var(--ag-bg); color: var(--ag-text); font: inherit; padding: 0 12px; }
/* Eigener Fokusrahmen (2.50.0, Meldung des Nutzers 2027-01-01): der Rahmen des Browsers ist auf dem iPhone blau und liegt neben den runden Ecken. Nach innen
   gelegt schneidet ihn kein scrollender Inhalt eines Fensters ab */
:is(input, textarea, select).ag-input:focus-visible, .ag-code:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: -1px; }
textarea.ag-input { height: auto; padding: 10px 12px; resize: vertical; }
.ag-mono { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 13px; }
.ag-warntext { color: var(--ag-warning-text) !important; display: flex !important; gap: 8px; margin-top: 4px !important; align-items: center; }
/* Kurzfassung auf einer Karte (ohne Symbol): Fliesstext, sonst hätte jedes Textstück den Abstand eines eigenen Elements (2.48.0) */
.ag-wf-text > small.ag-warntext { display: block !important; }
:host([narrow]) .ag-wf-step { flex-wrap: wrap; }
:host([narrow]) .ag-wf-btns { width: 100%; justify-content: flex-end; gap: 14px; margin-top: 4px; }
:host([narrow]) .ag-wf-endcard .ag-wf-btns { width: auto; }
/* Feste Meldungen auf dem Handy (1.63.0): Play und Stift stehen wie bei den Schritten unter dem Text; daneben bliebe für "Meldung: Abschlussmeldung" zu wenig Platz */
:host([narrow]) .ag-wf-endcard.ag-wf-notice { flex-wrap: wrap; }
:host([narrow]) .ag-wf-endcard.ag-wf-notice .ag-wf-btns { width: 100%; }
:host([narrow]) .ag-wf-line, :host([narrow]) .ag-wf-end { --wf-x: 30px; }

/* 0.5.0: Codes pro Person, Sicherung, Prognose */
.ag-fc { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
.ag-fc.warn { color: var(--ag-warning-text); }
.ag-codes { margin-top: 16px; }
/* Alle Symbol-Kacheln der Anlagen-Seite (Modi, Codes, Eigene Töne) sind gleich gross (1.43.2) */
:host { --ag-tile: 36px; }
.ag-schrow { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 10px 0; border-top: 1px solid var(--ag-divider); }
.ag-schrow .ag-time { width: 140px; }
.ag-days { display: flex; gap: 4px; flex-wrap: wrap; }
.ag-day { width: 36px; height: 36px; border-radius: 999px; border: 1px solid var(--ag-divider); background: var(--ag-card); color: var(--ag-text2); font: inherit; font-size: 13px; cursor: pointer; padding: 0; }
.ag-day.on { background: var(--ag-primary); border-color: var(--ag-primary); color: #fff; font-weight: 500; }
.ag-day:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: 2px; }
:host([narrow]) .ag-schrow .ag-time { flex: 1 1 120px; min-width: 0; }
:host([narrow]) .ag-schrow .ag-days { flex-basis: 100%; order: 3; }
/* Handy (Zeiten einer Routine): Uhrzeit und Papierkorb in der ersten Zeile, darunter die Wochentage. Die Regeln für Schalter, Aktion und
   Hinweis des früheren Zeitplans (bis 1.43) sind seit 1.63.0 entfernt: keine Zeile hatte sie mehr. */
:host([narrow]) .ag-schrow > .ag-iconbtn { order: 1; }
/* Routinen: Vorschau des Ablaufs (reine Anzeige): drei Schritte an einer Linie, die Prüfung zeigt die gewählten Zustände */
.ag-fl { display: flex; flex-direction: column; padding: 4px 0 0; }
.ag-fl-step { display: grid; grid-template-columns: 30px minmax(0, 1fr); gap: 12px; }
.ag-fl-rail { display: flex; flex-direction: column; align-items: center; }
.ag-fl-num { width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; font-size: 13px; font-weight: 700; color: #fff; background: var(--ag-primary); box-shadow: 0 2px 6px color-mix(in srgb, var(--ag-primary) 35%, transparent); flex: none; }
.ag-fl-step.arm .ag-fl-num { background: #ff8a80; box-shadow: 0 2px 6px color-mix(in srgb, #ff8a80 45%, transparent); }
.ag-fl-step.off .ag-fl-num { background: #2e7d32; box-shadow: 0 2px 6px color-mix(in srgb, #2e7d32 40%, transparent); }
.ag-fl-line { flex: 1; width: 2px; margin: 4px 0; border-radius: 2px; background: linear-gradient(var(--ag-primary), color-mix(in srgb, var(--ag-primary) 25%, transparent)); }
.ag-fl-step:last-of-type .ag-fl-line { display: none; }
.ag-fl-node { --z: var(--ag-primary); display: flex; gap: 12px; align-items: flex-start; padding: 14px 16px; margin-bottom: 14px; border-radius: 18px; border: 1px solid color-mix(in srgb, var(--z) 30%, var(--ag-divider)); background: linear-gradient(100deg, color-mix(in srgb, var(--z) 22%, var(--ag-card)) 0%, var(--ag-card) 70%); box-shadow: 0 1px 3px rgba(0, 0, 0, .05); }
/* Die Aktion trägt die Zonenfarbe der Aktionen: scharf geschaltet hellrot, deaktiviert dunkelgrün (wie "Anlage scharf geschaltet" und "Beim Deaktivieren") */
.ag-fl-node.arm { --z: #ff8a80; }
.ag-fl-node.off { --z: #2e7d32; }
.ag-fl-step:last-of-type .ag-fl-node { margin-bottom: 0; }
.ag-fl-ico { width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; background: color-mix(in srgb, var(--ag-card) 78%, transparent); color: color-mix(in srgb, var(--z) 80%, #000); flex: none; }
.ag-fl-body { min-width: 0; flex: 1; }
.ag-fl-t { font-weight: 600; line-height: 1.35; }
.ag-fl-s { font-size: 13px; color: var(--ag-text2); margin-top: 4px; }
.ag-fl-k { font-size: 11.5px; letter-spacing: .05em; text-transform: uppercase; color: var(--ag-text2); margin-bottom: 3px; }
.ag-fl-tree { display: flex; flex-direction: column; gap: 6px; margin-top: 10px; align-items: flex-start; }
.ag-fl-leaf { display: inline-flex; gap: 8px; align-items: center; padding: 7px 12px; border-radius: 999px; background: var(--ag-primary-soft); color: var(--ag-text); font-size: 13px; max-width: 100%; }
.ag-fl-leaf svg { color: var(--ag-primary); }
.ag-fl-or { font-size: 11px; font-weight: 700; color: var(--ag-primary); letter-spacing: .06em; padding-left: 12px; }
.ag-fl-grp { border-left: 3px solid var(--ag-primary); background: color-mix(in srgb, var(--ag-primary) 6%, transparent); border-radius: 4px 14px 14px 4px; padding: 8px 10px; display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }
.ag-fl-band { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; } /* Pillen so breit wie ihr Text (nie Schrift über den Rand der Pille, Wunsch des Nutzers 2026-11-23), Zeilen füllen die Breite */
.ag-fl-band > div { display: flex; align-items: center; justify-content: center; gap: 6px; flex: 1 1 auto; min-width: 128px; max-width: 100%; box-sizing: border-box; white-space: nowrap; min-height: 36px; padding: 6px 14px; border-radius: 999px; background: var(--ag-subtle); color: var(--ag-text2); font-size: 12.5px; line-height: 1.25; text-align: center; }
.ag-fl-band > div.on { background: var(--ag-success); color: #fff; font-weight: 600; box-shadow: 0 2px 6px color-mix(in srgb, var(--ag-success) 35%, transparent); }
.ag-fl-band > div.on::before { content: "✓"; font-weight: 700; }
.ag-fl-band > div:not(.on)::before { content: "✕"; font-weight: 700; color: var(--ag-error); } /* nicht ausgeführt (seit 1.76.1, Wunsch des Nutzers): rotes Kreuz statt Haken, Knopf und Schrift bleiben grau */
.ag-fl-skip { display: flex; gap: 8px; align-items: flex-start; margin: 14px 4px 0; font-size: 12.5px; line-height: 1.4; color: var(--ag-text2); }
.ag-fl-skip svg { margin-top: 1px; }
:host([narrow]) .ag-fl-band > div { flex-basis: 100%; }
:host([narrow]) .ag-fl-step { grid-template-columns: 26px minmax(0, 1fr); gap: 8px; }
:host([narrow]) .ag-fl-node { padding: 12px; }
/* Seit 1.90.0 (Symbol zuerst): die Unterzeile beginnt mit ihrem Symbol genau unter dem Schalter der Zeile darüber (Rand 10 + Linie 3 + Innenabstand =
   Kachel + 12 px Abstand der Zeilen im Editor der Routine; bis 1.89.x 22 px) */
.ag-rtsub { padding-left: calc(var(--ag-tile) - 1px); border-left: 3px solid var(--ag-primary-soft); margin-left: 10px; }
/* Routinen (1.44.0): Liste, Editor mit Bedingungsbaum, Geräteauswahl */
.ag-rtrow.dim > :not(.ag-toggle):not(.ag-wf-btns) { opacity: .55; }
/* Schalter, Symbol und Text nahe beieinander (Grundregel: Schalter links, Text nahe rechts davon), wie die Modus-Zeilen */
.ag-rt > .ag-setrow:not(:last-child), .ag-rt-ed .ag-setlist > .ag-setrow { gap: 12px; }
.ag-rttags { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px; }
.ag-rttags .ag-tag { height: auto; min-height: 22px; padding-top: 3px; padding-bottom: 3px; white-space: normal; }
:host([narrow]) .ag-rtrow { flex-wrap: wrap; }
.ag-rt-view > .ag-rttags { margin-top: -6px; }
.ag-rtrow { gap: 12px; } /* auch die letzte Zeile: im Fenster steht kein Knopf mehr danach (sonst 16 px, Schalter zu weit vom Text) */
:host([narrow]) .ag-rtrow .ag-settx { flex: 1 1 0; min-width: 0; }
:host([narrow]) .ag-codes .ag-rtrow .ag-wf-btns { flex: 0 0 100%; justify-content: flex-end; margin-top: 2px; } /* wie die Knöpfe der Schritte (Kreis, 44 px) */
.ag-rttree { padding: 6px 14px 12px; }
.ag-rtleaf { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; padding: 8px 0; }
.ag-rtdev { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 12px; border: 1px solid var(--ag-divider); border-radius: 12px; background: var(--ag-card); color: var(--ag-text); font: inherit; cursor: pointer; max-width: 100%; box-sizing: border-box; }
.ag-rtdev b { font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ag-rtdev.static { cursor: default; }
.ag-rtdev:not(.static):hover { border-color: var(--ag-primary); }
.ag-rtleaf select.ag-input { min-width: 150px; flex: 0 1 auto; }
.ag-rtleaf > .ag-iconbtn { margin-left: auto; }
.ag-rtgroup { margin: 8px 0; padding: 6px 12px 10px; border-left: 3px solid var(--ag-primary); background: color-mix(in srgb, var(--ag-primary) 6%, transparent); border-radius: 0 12px 12px 0; }
.ag-rtghead { display: flex; align-items: center; gap: 10px; margin: 6px 0; flex-wrap: wrap; }
/* Papierkorb der Gruppe direkt neben dem Und/Oder, nicht am rechten Rand: so ist klar, dass er die ganze Gruppe löscht */
.ag-rtghead > .ag-iconbtn { margin-left: 8px; }
/* Reiterleisten mit Symbol und Text in den Editoren der Routinen und der Überwachung (1.143.0: Verknüpfung, Grenze eines Messwerts, Art des Schritts):
   auf dem Handy steht das Symbol über dem Text und der Text darf umbrechen, damit nie ein Reiter abgeschnitten wird (bis 1.142.x ragte "Push-Meldung"
   in der Art des Schritts über den nächsten Reiter) */
.ag-seg.ag-stackseg > button > .ag-ic { flex: none; }
:host([narrow]) .ag-seg.ag-stackseg > button { flex-direction: column; justify-content: flex-start; gap: 2px; white-space: normal; line-height: 1.2; padding: 6px 8px 5px; }
.ag-rtadd { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 6px; }
.ag-rtnote, .ag-rtdays { flex-basis: 100%; }
.ag-rtnone { padding: 12px 0; }
.ag-chap-h.ag-rtedge { margin: 12px 6px 4px; line-height: 1.45; }
.ag-chap-h.ag-rtred { margin: 12px 6px 0; line-height: 1.45; }
.ag-rtred { color: var(--ag-error); }
.ag-rtsafety { padding: 14px; border: 1.5px solid var(--ag-error); background: var(--ag-error-soft); }
.ag-rtsafehead { display: flex; gap: 10px; align-items: flex-start; color: var(--ag-error); }
.ag-rtsafehead .ag-t2 { color: var(--ag-text); margin-top: 4px; }
.ag-rtsafety .ag-setrow { border: 0; padding-bottom: 0; }
.ag-rtent { display: flex; align-items: center; gap: 12px; width: 100%; padding: 8px 10px; border: 0; border-bottom: 1px solid var(--ag-divider); background: transparent; color: var(--ag-text); font: inherit; text-align: left; cursor: pointer; box-sizing: border-box; }
.ag-rtent:hover { background: var(--ag-subtle); }
.ag-rtent small { display: block; }
.ag-rtcheck .ag-box { margin: 0; flex: none; width: 24px; height: 24px; pointer-events: none; }
.ag-rtcheck.on { background: var(--ag-primary-soft); }
.ag-rtcheck:disabled { opacity: .45; cursor: default; }
.ag-rtcheck:disabled:hover { background: transparent; }
.ag-rtmany { margin-top: 6px; }
.ag-rtfull { margin-top: 8px; font-weight: 500; color: var(--ag-warning-text); }
.ag-rtarea { min-width: 150px; height: 34px; }
.ag-rt-ed .ag-rtname { width: 100%; box-sizing: border-box; }
.ag-input.bad { border-color: var(--ag-error); }
.ag-rt-ed .ag-setlist .ag-setrow.dim > :not(.ag-toggle) { opacity: .5; }
:host([narrow]) .ag-rtleaf select.ag-input { flex: 1 1 140px; min-width: 0; }
:host([narrow]) .ag-rtdev { flex: 1 1 100%; }
.ag-btnrow { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
/* Knöpfe einer Zeile auf dem Handy (2.49.0, Wunsch des Nutzers 2027-01-01): jeder ist genau die halbe Zeile breit, linksbündig, egal ob einer oder
   zwei dastehen. Diese eine Regel gilt für alle .ag-btnrow. Bis 2.48.1 zog "flex: 1" jeden Knopf auf den ganzen freien Platz und die halbe Breite eines
   einzelnen Knopfs stand nur als Ausnahme bei einzelnen Karten: jedes neue Kapitel mit einem Knopf ging darum wieder über die ganze Breite. Langer Text
   wird auf schmalen Handys etwas kleiner und bricht dann um, der Knopf wird nie breiter. */
:host([narrow]) .ag-btnrow { width: 100%; flex: none; margin-left: 0; justify-content: flex-start; }
:host([narrow]) .ag-btnrow > .ag-btn { flex: 0 0 calc(50% - 4px); max-width: calc(50% - 4px); min-width: 0; box-sizing: border-box; padding: 2px min(12px, 1.6vw); gap: min(8px, 1.4vw); white-space: normal; overflow-wrap: anywhere; text-align: start; line-height: 1.15; font-size: clamp(13px, 3.46vw, 1em); }
:host([narrow]) .ag-btnrow > .ag-btn > svg { width: clamp(15px, 4.1vw, 18px); height: clamp(15px, 4.1vw, 18px); flex: none; }

#ag-codes .ag-dlg-body { gap: 14px; }
#ag-codes .ag-fld small { font-size: 12.5px; }
.ag-codeform .ag-chap:first-of-type { margin-top: 14px; }
.ag-codeform .ag-chap > .ag-fld { gap: 10px; }
.ag-codeform .ag-chap > input.ag-input { width: 100%; box-sizing: border-box; }
/* Codefeld mit Auge (1.63.0): blendet nur den gerade getippten Code ein und aus */
.ag-pwfld { position: relative; display: flex; align-items: center; }
.ag-pwfld > .ag-input { flex: 1; min-width: 0; padding-right: 48px; }
.ag-pwfld > .ag-pweye { position: absolute; right: 2px; top: 50%; transform: translateY(-50%); width: 38px; height: 38px; }
/* Warnung bei einem leicht zu erratenden Code: rot, fett, Achtung-Zeichen; Speichern bleibt möglich */
.ag-codewarn { display: flex; align-items: flex-start; gap: 8px; color: var(--ag-error); font-weight: 700; font-size: 14px; line-height: 1.35; }
.ag-codewarn[hidden] { display: none; }
.ag-codewarn > .ag-ic { flex: none; margin-top: 0; }

button.ag-link, a.ag-link { display: inline-flex; align-items: center; gap: 5px; padding: 0 6px; border: 0; background: none; color: var(--ag-primary); font: inherit; font-size: 13px; cursor: pointer; text-decoration: none; white-space: nowrap; }
.ag-seg > button.has-dot { position: relative; }
.ag-seg > button.has-dot::after { content: ""; position: absolute; top: 4px; right: 3px; width: 8px; height: 8px; border-radius: 50%; background: var(--ag-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--ag-text) 7%, var(--ag-card)); }

/* 0.8.0: Kapitel wie in Device Panel (Titel mit Strich davor), gleitende Seiten, Punkt "ungespeichert" */
.ag-chap { margin-top: 22px; }
.ag-chap:first-child { margin-top: 6px; }
.ag-chap-t { display: flex; align-items: center; gap: 10px; margin: 0 4px 10px; font-size: 17px; font-weight: 600; letter-spacing: .005em; }
.ag-chap-t::before { content: ""; flex: none; width: 4px; height: 20px; border-radius: 2px; background: var(--ag-primary); }
.ag-chap-h { margin: -4px 4px 12px; color: var(--ag-text2); font-size: 13.5px; line-height: 1.45; }
.ag-chap > .ag-card { margin-top: 0; }
/* Die Seite füllt die Höhe: die Leiste mit Speichern sitzt unten, auch wenn wenig Inhalt da ist; davor bleibt immer Abstand */
.ag-pane { display: flex; flex-direction: column; flex: 1 0 auto; }
.ag-pane > :has(+ .ag-foot) { margin-bottom: 24px; }
:host([narrow]) .ag-pane > :has(+ .ag-foot) { margin-bottom: 20px; }
.ag-pane.from-right { animation: ag-from-right .24s cubic-bezier(.2,.7,.2,1); }
.ag-pane.from-left { animation: ag-from-left .24s cubic-bezier(.2,.7,.2,1); }
@keyframes ag-from-right { from { opacity: 0; transform: translateX(36px); } to { opacity: 1; transform: none; } }
@keyframes ag-from-left { from { opacity: 0; transform: translateX(-36px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .ag-pane.from-right, .ag-pane.from-left { animation: none; } }
.ag-seg > button.has-edit { position: relative; }
.ag-seg > button.has-edit::after { content: ""; position: absolute; top: 4px; right: 3px; width: 8px; height: 8px; border-radius: 50%; background: var(--ag-warning); box-shadow: 0 0 0 2px color-mix(in srgb, var(--ag-text) 7%, var(--ag-card)); }
.ag-seg > button.has-edit.has-dot::after { background: var(--ag-warning); }

/* 0.9.0: Meldungen (Empfänger-Dropdown mit Pillen, Arten mit kritisch und Lautstärke) */
.ag-rline { margin-top: 10px; }
.ag-rsel { min-width: 220px; max-width: 100%; appearance: auto; }
.ag-rpills { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.ag-rpill { display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 6px 0 12px; border-radius: 999px; background: var(--ag-primary-soft); color: var(--ag-primary); font-size: 14px; font-weight: 500; }
.ag-rpill.gone { background: var(--ag-warning-soft); color: var(--ag-warning-text); }
.ag-rx { display: grid; place-items: center; width: 24px; height: 24px; padding: 0; border: 0; border-radius: 50%; background: transparent; color: inherit; cursor: pointer; }
.ag-rx:hover { background: color-mix(in srgb, currentColor 16%, transparent); }
.ag-rx:focus-visible { outline: 2px solid currentColor; outline-offset: 1px; }
/* Konfiguration › Meldungen (1.69.0, Variante C, Entscheid des Nutzers 2026-11-19): jede Meldung eine Karte wie die festen Meldungen unter Aktionen,
   Symbol und Streifen links in der Farbe des Kapitels (Störung rot, Wartung orange); ausgeschaltet grau. Einstellungen im Fenster #ag-ntkind. */
.ag-ntk, .ag-ntk-icon.fault, .ag-ntone.fault { --tone: var(--ag-error); --tone-soft: var(--ag-error-soft); --tone-text: var(--ag-error); }
.ag-ntk.maint, .ag-ntk-icon.maint, .ag-ntone.maint { --tone: var(--ag-warning); --tone-soft: var(--ag-warning-soft); --tone-text: var(--ag-warning-text); }
/* Meldungen im Einrichtungsassistenten (1.91.0): Kachel in der Farbe der Gruppe wie die Karten unter Benachrichtigungen, grau, solange aus */
.ag-ntone.ok { --tone-soft: var(--ag-success-soft); --tone-text: var(--ag-success); }
.ag-oav.ag-ntone.on { background: var(--tone-soft); color: var(--tone-text); }
.ag-ntk-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.ag-ntk-grid + .ag-pmscope { margin-top: 20px; }
.ag-ntk { display: flex; align-items: center; gap: 12px; min-width: 0; padding: 14px 16px; }
/* Die Farbe der Gruppe (Störung rot, Wartung orange) steht am Rahmen um alle Karten, nicht an den einzelnen Karten (Wunsch des Nutzers 2026-11-23) */
.ag-ntgrp.fault { --tone: var(--ag-error); }
.ag-ntgrp.maint { --tone: var(--ag-warning); }
.ag-pmgroup.ag-ntgrp, .ag-pmgroup.on.ag-ntgrp { border-left: 5px solid var(--tone); }
.ag-ntk > .ag-toggle { flex: none; margin: 0; }
.ag-ntk-icon { width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; flex: none; background: var(--tone-soft); color: var(--tone-text); }
.ag-ntk .ag-wf-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.ag-ntk .ag-wf-text b { font-size: 16px; font-weight: 600; }
.ag-ntk .ag-unsaved { font-size: 12.5px; margin-top: 2px; }
.ag-ntk .ag-origin { margin-top: 2px; }
.ag-ntk.off > .ag-ntk-icon { background: var(--ag-subtle); color: var(--ag-text2); }
.ag-ntk.off .ag-wf-text b { color: var(--ag-text2); }
:host([narrow]) .ag-ntk-grid { grid-template-columns: 1fr; }
:host([narrow]) .ag-ntk { flex-wrap: wrap; padding: 14px; }
/* Zahl der Ausnahmen auf der Karte (1.147.0): eine Pille links von Play und Stift, mit Ausnahmen orange wie die Wartung */
.ag-ntk-ex { display: inline-flex; align-items: center; gap: 6px; height: 36px; align-self: center; padding: 0 12px; border-radius: 999px; border: 1px solid var(--ag-divider); background: var(--ag-card); color: var(--ag-text2); font: inherit; font-size: 13px; font-weight: 500; white-space: nowrap; cursor: pointer; }
.ag-ntk-ex:hover { background: var(--ag-hover); }
/* 2.17.0 (beim Überarbeiten der Bilder gefunden): mit der Pille der Ausnahmen wurde die Kurzfassung bei rund 1180 px Breite auf einen Buchstaben je Zeile zerdrückt.
   Der Text behält eine Mindestbreite, Pille und Knöpfe brechen dann in eine zweite Zeile um und stehen rechts */
.ag-ntk.has-ex { flex-wrap: wrap; row-gap: 10px; }
.ag-ntk.has-ex .ag-wf-text { min-width: 160px; }
.ag-ntk.has-ex > .ag-ntk-ex { margin-left: auto; }
.ag-ntk-ex.has { color: var(--ag-warning-text); background: var(--ag-warning-soft); border-color: color-mix(in srgb, var(--ag-warning) 45%, transparent); }
:host([narrow]) .ag-ntk.has-ex .ag-wf-btns { flex: 1 1 100%; justify-content: flex-end; }
:host([narrow]) .ag-ntk.has-ex .ag-ntk-ex { margin-right: auto; margin-left: 0; }
:host([narrow]) .ag-ntk .ag-wf-text b { font-size: 15.5px; }
/* Fenster einer Meldung: Kopf mit Symbol in der Farbe des Kapitels, Abschnitte wie im Fenster der festen Meldungen unter Aktionen */
.ag-ntk-ed > .ag-pmscope { margin: 14px 0 0; }
.ag-ntk-ed > .ag-origin { margin: 4px 0 0; }
.ag-ntk-recip { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; }
.ag-ntk-recip > .ag-origin { margin: 0; }
.ag-ntk-recip .ag-rline, .ag-ntk-recip .ag-rpills { margin: 0; }
.ag-ntk-test { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; margin-top: 18px; }
/* Die Knöpfe unten im Fenster einer Meldung ("Ausnahmen bearbeiten", "Testmeldung senden") sind gleich breit, in beiden Sprachen; am Handy
   beginnt "Testmeldung senden" in der Flucht des Inhalts der Karten darüber (1.146.1, Wunsch des Nutzers 2026-12-05) */
/* feste Breite statt Mindestbreite: mit einer anderen Schrift (CI) war ein Text breiter als die Mindestbreite und die Knöpfe ungleich */
.ag-ntx-row > .ag-btn, .ag-ntk-test > .ag-btn { width: 250px; max-width: 100%; box-sizing: border-box; }
:host([narrow]) .ag-ntk-test { padding-left: 19px; }
/* Zahlen einheitlich (Wunsch des Nutzers 22:27): Beschriftung links, Feld und Einheit rechts, in einem gemeinsamen Raster, damit die Felder einer Meldung
   untereinander in einer Flucht stehen; der Hinweis darunter über die ganze Breite. Auf dem Handy genauso. */
.ag-ntk-nums { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; column-gap: 8px; }
.ag-ntk-num, .ag-ntk-nums .ag-num { display: contents; }
.ag-ntk-nl { grid-column: 1; padding-right: 8px; font-weight: 500; }
.ag-ntk-nums .ag-num input { grid-column: 2; }
.ag-ntk-unit { grid-column: 3; min-width: 1.5em; }
.ag-ntk-num + .ag-ntk-num > .ag-ntk-nl, .ag-ntk-num + .ag-ntk-num input, .ag-ntk-num + .ag-ntk-num .ag-ntk-unit { margin-top: 16px; }
.ag-ntk-nh { grid-column: 1 / -1; margin-top: 6px; color: var(--ag-text2); font-size: 12.5px; line-height: 1.4; }
:host([narrow]) .ag-ntk-nums .ag-num input { width: 72px; }

/* 0.10.0: Einstellungen je Modus */

/* Tabellenkopf der Sensorliste: abgehoben (Grundfläche, kräftigere Schrift, Linie darunter), Spalten sortierbar */
.ag-table.ag-ltable th { background: color-mix(in srgb, var(--ag-text) 6%, var(--ag-card)); color: var(--ag-text); font-weight: 600; font-size: 12px; padding: 0; border-bottom: 2px solid var(--ag-divider); }
.ag-sortbtn { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 4px; width: 100%; padding: 14px; cursor: pointer; text-transform: uppercase; letter-spacing: .04em; font-weight: 600; font-size: 12px; color: var(--ag-text2); }
.ag-sortbtn:hover { color: var(--ag-text); }
.ag-sortbtn.on { color: var(--ag-primary); }
.ag-sortbtn:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: -2px; }
.ag-sortic { display: inline-flex; width: 14px; }
/* Rollbalken im Fenster: schmal, mit Abstand zum Rand und zu den runden Ecken */
.ag-dlg-body { scrollbar-gutter: stable; }
.ag-dlg-body::-webkit-scrollbar { width: 14px; }
.ag-dlg-body::-webkit-scrollbar-track { background: transparent; margin: 18px 0; }
.ag-dlg-body::-webkit-scrollbar-thumb { background: color-mix(in srgb, var(--ag-text) 28%, transparent); border-radius: 999px; border: 4px solid transparent; background-clip: padding-box; }
.ag-dlg-body::-webkit-scrollbar-thumb:hover { background: color-mix(in srgb, var(--ag-text) 45%, transparent); background-clip: padding-box; }
/* Alle Auswahlfelder (Dropdowns) einheitlich: eigener kleiner Pfeil mit Abstand zum Rand, Platz rechts dafür */
select.ag-select, select.ag-input, .ag-dlg select, .ag-view select {
  appearance: none; -webkit-appearance: none; cursor: pointer; padding-right: 40px;
  /* Pfeil als Vektorbild (der frühere Pfeil aus zwei Verläufen zeigte bei manchen Zoomstufen eine Kerbe); mittleres Grau passt zu hell und dunkel */
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5l5 5 5-5z' fill='%238a8f98' stroke='%238a8f98' stroke-width='1' stroke-linejoin='round'/%3E%3C/svg%3E");
  background-position: right 16px center; background-size: 12px 8px; background-repeat: no-repeat; }
/* Im Fenster "Ansicht" (Spalte mit flex): das Feld darf nicht zusammengedrückt werden und hat die Höhe und Rundung der Auswahlleisten darüber */
.ag-dlg-body > select.ag-input, .ag-dlg-body > .ag-chap > select.ag-input { flex: none; height: 42px; min-height: 42px; border-radius: 14px; padding-left: 16px; font-size: 14px; }
select.ag-select:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: 1px; }
/* Auswahl der Alarmanlage in der Konfiguration: auffällig, damit klar ist, dass sie für alle Reiter gilt */
select.ag-select[data-act="system"] { height: 52px; padding-left: 22px; font-size: 24px; letter-spacing: -.2px; border: 2px solid var(--ag-primary); background-color: var(--ag-primary-soft); color: var(--ag-primary); font-weight: 600; }
.ag-content { scroll-padding: calc(var(--ag-th-top, 0px) + 56px) 0 80px; }
/* Der Tabellenkopf klebt auch auf dem Handy (Regel: Titelzeile einer Tabelle scrollt nie weg). "clip" statt "auto", weil ein Rollbereich das Festkleben verhindert */
:host([narrow]) .ag-table-wrap.ag-stickwrap { overflow: clip; }
:host([narrow]) .ag-table-wrap.ag-stickwrap.hscroll { overflow-x: auto; }
:host([narrow]) .ag-stickwrap.hscroll .ag-table th { position: static; }
/* Damit nichts abgeschnitten wird, dürfen die Zellen auf dem Handy umbrechen und schrumpfen */
:host([narrow]) .ag-ltable td, :host([narrow]) .ag-ltable th { white-space: normal; }
:host([narrow]) .ag-ltable td, :host([narrow]) .ag-ltable th { padding-left: 6px; padding-right: 6px; }
:host([narrow]) .ag-ltable td:first-child, :host([narrow]) .ag-ltable th:first-child { padding-left: 12px; }
/* Kompakt: ohne Symbol vor dem Namen, Batterie nur als Zahl, Empfang nur als Balken */
:host([narrow]) .ag-ltable .ag-nm .ag-av { display: none; }
:host([narrow]) .ag-ltable .ag-bat i { display: none; }
:host([narrow]) .ag-ltable .ag-sig { font-size: 0; }
:host([narrow]) .ag-ltable .ag-sig .ag-bars { font-size: 13px; }
:host([narrow]) .ag-ltable th .ag-sortbtn { padding-left: 0; padding-right: 0; font-size: 10.5px; letter-spacing: 0; }
:host([narrow]) .ag-ltable .ag-fc { display: none; }
:host([narrow]) .ag-ltable td:last-child, :host([narrow]) .ag-ltable th:last-child { display: none; }
:host([narrow]) .ag-ltable td, :host([narrow]) .ag-ltable th { padding-left: 4px; padding-right: 4px; font-size: 12.5px; }
:host([narrow]) .ag-ltable tr.grp td { display: table-cell; }
.ag-table td.ag-acts { width: 1%; white-space: nowrap; padding-right: 16px; }
.ag-clickrow { cursor: pointer; }
.ag-table tr.ag-clickrow:hover td { background: color-mix(in srgb, var(--ag-text) 4%, transparent); }
/* Easter Egg (1.20.0): Dreifachklick aufs Logo. Bewegung reduzieren gilt hier bewusst nicht (Vorgabe des Nutzers). */
.ag-logo { cursor: pointer; -webkit-tap-highlight-color: transparent; }
.ag-egg { position: fixed; inset: 0; z-index: 10000; display: grid; place-items: center; padding: 16px; }
.ag-egg-scrim { position: absolute; inset: 0; background: rgba(0,0,0,.72); }
.ag-egg-pop { position: relative; width: min(340px, 100%); padding: 26px 22px 22px; border-radius: 28px; background: #17181b; border: 1px solid #2e2f34; color: #e8e8ea; text-align: center; overflow: hidden; outline: none; box-shadow: 0 24px 80px rgba(0,0,0,.6); }
.ag-egg-stage { position: relative; width: 200px; height: 200px; margin: 0 auto 10px; perspective: 700px; }
.ag-egg-beam { position: absolute; left: 50%; top: 50%; width: 520px; height: 520px; margin: -260px 0 0 -260px; border-radius: 50%; mix-blend-mode: screen;
  background: conic-gradient(from 0deg, rgba(255,150,60,0) 0deg, rgba(255,120,50,.55) 18deg, rgba(255,106,61,0) 44deg, transparent 180deg, rgba(255,120,50,.55) 198deg, rgba(255,106,61,0) 224deg, transparent 360deg);
  -webkit-mask: radial-gradient(circle, #000 18%, transparent 68%); mask: radial-gradient(circle, #000 18%, transparent 68%); animation: ag-egg-z 2.4s linear infinite; }
.ag-egg-glow { position: absolute; left: 50%; top: 46%; width: 90px; height: 90px; margin: -45px 0 0 -45px; border-radius: 50%; background: radial-gradient(circle, rgba(255,200,120,.95), rgba(255,106,61,.5) 45%, transparent 70%); animation: ag-egg-pulse 1.2s ease-in-out infinite; }
/* Das Schild ist ein dicker Körper: viele gleiche Ebenen hintereinander (Tiefe), vorn und hinten mit Wulst und Glanz. Das Licht
   fällt von links oben; die Helligkeit jeder Fläche folgt der Drehung (gleiche 4 s wie die Drehung). Kein filter auf dem 3D-Körper selbst. */
.ag-egg-tilt { position: absolute; inset: 0; transform-style: preserve-3d; transform: rotateX(-12deg); }
.ag-egg-logo { position: absolute; inset: 0; transform-style: preserve-3d; animation: ag-egg-y 4s linear infinite; }
.ag-egg-l { position: absolute; inset: 0; }
.ag-egg-l svg { width: 100%; height: 100%; overflow: visible; display: block; }
.ag-egg-l.side { animation: ag-egg-ls 4s linear infinite; }
.ag-egg-l.front { animation: ag-egg-lf 4s linear infinite; }
.ag-egg-l.back { animation: ag-egg-lb 4s linear infinite; }
.ag-egg-l.shine { animation: ag-egg-sh 4s linear infinite; }
.ag-egg-floor { position: absolute; left: 50%; bottom: -6px; width: 150px; height: 26px; margin-left: -75px; border-radius: 50%; background: radial-gradient(ellipse, rgba(0,0,0,.55), transparent 70%); animation: ag-egg-floor 2s linear infinite; }
.ag-egg-pop h2 { margin: 6px 0 2px; font-size: 26px; font-weight: 600; }
.ag-egg-v { color: #ffb45e; font-weight: 700; font-size: 18px; }
.ag-egg-x { display: inline-block; margin-top: 18px; padding: 10px 26px; border-radius: 999px; background: #26272b; color: #e8e8ea; }
.ag-egg.full { padding: 0; }
.ag-egg.full .ag-egg-scrim { background: #0e0f11; }
.ag-egg.full .ag-egg-pop { width: 100%; height: 100%; border: 0; border-radius: 0; box-shadow: none; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: env(safe-area-inset-top, 0px) 22px var(--ag-sb); }
.ag-egg.full .ag-egg-stage { width: min(280px, 72vw); height: min(280px, 72vw); margin-bottom: 18px; }
.ag-egg.full .ag-egg-pop h2 { font-size: 30px; }
.ag-egg.full .ag-egg-v { font-size: 20px; }
.ag-egg.full .ag-egg-x { margin-top: 34px; }
@keyframes ag-egg-lf { 0.0% { filter: brightness(1.12) } 4.17% { filter: brightness(1.017) } 8.33% { filter: brightness(0.886) } 12.5% { filter: brightness(0.738) } 16.67% { filter: brightness(0.62) } 20.83% { filter: brightness(0.62) } 25.0% { filter: brightness(0.62) } 29.17% { filter: brightness(0.62) } 33.33% { filter: brightness(0.62) } 37.5% { filter: brightness(0.62) } 41.67% { filter: brightness(0.62) } 45.83% { filter: brightness(0.62) } 50.0% { filter: brightness(0.62) } 54.17% { filter: brightness(0.62) } 58.33% { filter: brightness(0.62) } 62.5% { filter: brightness(0.62) } 66.67% { filter: brightness(0.659) } 70.83% { filter: brightness(0.813) } 75.0% { filter: brightness(0.953) } 79.17% { filter: brightness(1.071) } 83.33% { filter: brightness(1.159) } 87.5% { filter: brightness(1.209) } 91.67% { filter: brightness(1.22) } 95.83% { filter: brightness(1.189) } 100.0% { filter: brightness(1.12) } }
@keyframes ag-egg-lb { 0.0% { filter: brightness(0.62) } 4.17% { filter: brightness(0.62) } 8.33% { filter: brightness(0.62) } 12.5% { filter: brightness(0.62) } 16.67% { filter: brightness(0.659) } 20.83% { filter: brightness(0.813) } 25.0% { filter: brightness(0.953) } 29.17% { filter: brightness(1.071) } 33.33% { filter: brightness(1.159) } 37.5% { filter: brightness(1.209) } 41.67% { filter: brightness(1.22) } 45.83% { filter: brightness(1.189) } 50.0% { filter: brightness(1.12) } 54.17% { filter: brightness(1.017) } 58.33% { filter: brightness(0.886) } 62.5% { filter: brightness(0.738) } 66.67% { filter: brightness(0.62) } 70.83% { filter: brightness(0.62) } 75.0% { filter: brightness(0.62) } 79.17% { filter: brightness(0.62) } 83.33% { filter: brightness(0.62) } 87.5% { filter: brightness(0.62) } 91.67% { filter: brightness(0.62) } 95.83% { filter: brightness(0.62) } 100.0% { filter: brightness(0.62) } }
@keyframes ag-egg-ls { 0.0% { filter: brightness(1.01) } 4.17% { filter: brightness(1.076) } 8.33% { filter: brightness(1.127) } 12.5% { filter: brightness(1.159) } 16.67% { filter: brightness(1.17) } 20.83% { filter: brightness(1.159) } 25.0% { filter: brightness(1.127) } 29.17% { filter: brightness(1.076) } 33.33% { filter: brightness(1.01) } 37.5% { filter: brightness(0.933) } 41.67% { filter: brightness(0.85) } 45.83% { filter: brightness(0.767) } 50.0% { filter: brightness(0.69) } 54.17% { filter: brightness(0.624) } 58.33% { filter: brightness(0.573) } 62.5% { filter: brightness(0.541) } 66.67% { filter: brightness(0.53) } 70.83% { filter: brightness(0.541) } 75.0% { filter: brightness(0.573) } 79.17% { filter: brightness(0.624) } 83.33% { filter: brightness(0.69) } 87.5% { filter: brightness(0.767) } 91.67% { filter: brightness(0.85) } 95.83% { filter: brightness(0.933) } 100.0% { filter: brightness(1.01) } }
@keyframes ag-egg-sh { 0.0% { opacity: 0.85 } 4.17% { opacity: 0.521 } 8.33% { opacity: 0.105 } 12.5% { opacity: 0.0 } 16.67% { opacity: 0.0 } 20.83% { opacity: 0.0 } 25.0% { opacity: 0.0 } 29.17% { opacity: 0.0 } 33.33% { opacity: 0.0 } 37.5% { opacity: 0.0 } 41.67% { opacity: 0.0 } 45.83% { opacity: 0.0 } 50.0% { opacity: 0.0 } 54.17% { opacity: 0.0 } 58.33% { opacity: 0.0 } 62.5% { opacity: 0.0 } 66.67% { opacity: 0.0 } 70.83% { opacity: 0.0 } 75.0% { opacity: 0.319 } 79.17% { opacity: 0.695 } 83.33% { opacity: 0.973 } 87.5% { opacity: 1.135 } 91.67% { opacity: 1.168 } 95.83% { opacity: 1.071 } 100.0% { opacity: 0.85 } }
@keyframes ag-egg-floor { 0%, 100% { transform: scaleX(1); opacity: .9; } 50% { transform: scaleX(.32); opacity: .6; } }
@keyframes ag-egg-y { to { transform: rotateY(360deg); } }
@keyframes ag-egg-z { to { transform: rotate(360deg); } }
@keyframes ag-egg-pulse { 50% { transform: scale(1.35); opacity: .7; } }
.ag-logo { flex: none; width: 40px; height: 40px; border-radius: 11px; object-fit: cover; }
/* Blatt (Handy): X rechts oben im Kopf, der Kopf lässt Platz dafür */
dialog.ag-sheetdlg .ag-dlg-x { top: 8px; right: 10px; width: 38px; height: 38px; }
dialog.ag-sheetdlg .ag-side-head { padding-right: 58px; }
/* Im Blatt hat der Dialog schon sein X oben rechts: das X der Kopfzeile (für das Seitenblatt am Computer) entfällt. Die Leiste "Fertig" liegt ohne den Randausgleich der anderen Dialoge bündig (sonst wird das Blatt 22 px zu breit) */
dialog.ag-sheetdlg .ag-side-head [data-sen="close-detail"] { display: none; }
dialog.ag-sheetdlg > .ag-dlg-btns { margin: 0; bottom: 0; }
.ag-origin { display: block; margin-top: 2px; color: var(--ag-text2); font-size: 12px; }
.ag-origin.own { color: var(--ag-primary); text-align: start; }
.ag-origin.own > svg { display: inline-block; vertical-align: -2px; }
/* Kapitel im Dialog: kleinerer Titel, Karte mit Innenabstand */
.ag-chap-s { margin-top: 18px; }
.ag-chap-s:first-of-type { margin-top: 6px; }
.ag-sec-t { display: flex; align-items: center; gap: 10px; margin: 0 4px 8px; font-size: 15px; font-weight: 600; }
.ag-sec-t::before { content: ""; flex: none; width: 4px; height: 16px; border-radius: 2px; background: var(--ag-primary); }
.ag-efcard { padding: 14px 18px; box-shadow: none; }
.ag-efcard > .ag-ef:first-child { margin-top: 0; }
.ag-efcard > .ag-ef:last-child { margin-bottom: 0; }
.ag-efcard > .ag-ef-row + .ag-ef-row { margin-top: 12px; }
/* Auswahlfelder in einer Karte des Fensters (Klickziel einer Meldung): nie breiter als die Karte. Ein select ist sonst so breit wie sein
   längster Eintrag und ragte auf dem Handy über den Rand (bis 1.61.0 im Fenster der Abschlussmeldung, auf Deutsch). */
.ag-efcard > select.ag-input { max-width: 100%; }
/* Handy: Tippfläche mindestens 44 px; die Leisten füllen die Breite; ab fünf Reitern vier Spalten in Zeilen (schmale Handys drei); Reiter mit Symbol: Symbol über dem Text */
:host([narrow]) .ag-seg { display: grid; width: 100%; box-sizing: border-box; }
:host([narrow]) .ag-seg > button { min-height: 44px; padding: 0 4px; }
:host([narrow]) .ag-dlg-body > select.ag-input, :host([narrow]) .ag-dlg-body > .ag-chap > select.ag-input { height: 50px; min-height: 50px; }
:host([narrow]) .ag-tabs > button { flex-direction: column; gap: 2px; font-size: 12px; min-height: 52px; }
:host([narrow]) .ag-seg.small:not(.ag-subs):has(> button:nth-child(4)):not(:has(> button:nth-child(5))) { display: grid; grid-auto-flow: row; grid-template-columns: repeat(2, minmax(0, 1fr)); }
:host([narrow]) .ag-seg:has(> button:nth-child(5)) { grid-auto-flow: row; grid-template-columns: repeat(4, minmax(0, 1fr)); }
@media (max-width: 389px) { :host([narrow]) .ag-seg:has(> button:nth-child(5)) { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
/* Aktionen mit "Überwachung" auf dem Handy, fünf Reiter (Nacht an): zwei Spalten, "Überwachung" über die ganze Breite darunter (sonst läuft der Text aus seiner Zelle) */
:host([narrow]) .ag-seg[data-seg="wf-trigger"]:has(> button:nth-child(5)) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
:host([narrow]) .ag-seg[data-seg="wf-trigger"]:has(> button:nth-child(5)) > [data-trigger="monitor"] { grid-column: 1 / -1; }
/* Name der Anlage oben in der Konfiguration: gross und fett, Stift, Sprung nach HA */
.ag-headsys { display: flex; align-items: center; gap: 8px; flex: 1 1 calc(100% - 60px); min-width: 0; }
/* Knopf des Einrichtungsassistenten neben dem Stift (1.71.0, Mockup assistent-knopf-v1, Variante A "Schwung"): rund, hellblau, blauer Punkt
   (nicht fertig; blau, weil orange nur "ungespeichert" heisst). Die Bewegung gilt auch bei "Bewegung reduzieren" (Entscheid des Nutzers 2026-11-20) */
.ag-wzbtn { position: relative; width: 40px; height: 40px; flex: none; border-radius: 50%; display: grid; place-items: center; padding: 0; cursor: pointer;
  border: 1px solid color-mix(in srgb, var(--ag-primary) 45%, transparent); background: var(--ag-primary-soft); color: var(--ag-primary); }
/* Roter Kreis nach einem Alarm (1.82.0): dieselben Stile und Zeitleisten wie der Zauberstab-Knopf, nur rot (die Farbe des Kometen, des Punktes und des Aufblitzens kommt aus --ag-primary,
   hier lokal die Fehlerfarbe) und ohne Stab und Sterne */
.ag-albtn { --ag-primary: var(--ag-error); --ag-primary-soft: color-mix(in srgb, var(--ag-error) 14%, transparent); }
/* Reiter des Protokolls (seit 1.130.0 drei): am Computer gleich breit; am Handy so breit wie ihr Text, damit auch "Alle Ereignisse" Platz hat */
:host(:not([narrow])) .ag-log-seg > button { flex: 1 1 0; min-width: 0; }
/* Reiter des Protokolls (1.188.0, Wunsch des Nutzers 2026-12-09, wie die Reiter der Modi): das Symbol von "Alarme" rot, von "Überwachung" orange; der Text bleibt, wie er ist */
.ag-seg.ag-log-seg > button[data-pane="alarms"] > svg { color: var(--ag-seg-alarm); }
.ag-seg.ag-log-seg > button[data-pane="watch"] > svg { color: var(--ag-seg-monitor); }
/* Vorfall der Überwachung (1.130.0): derselbe Kreis in Orange, nie rot */
.ag-albtn.ag-wtbtn { --ag-primary: var(--ag-warning); --ag-primary-soft: color-mix(in srgb, var(--ag-warning) 16%, transparent); }
.ag-unread-dot.ag-wt-dot { background: var(--ag-warning); }
.ag-wt-icon { background: color-mix(in srgb, var(--ag-warning) 18%, transparent); color: var(--ag-warning-text, var(--ag-warning)); }
.ag-wt-facts { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 10px 18px; margin-bottom: 14px; }
.ag-wt-fact { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.ag-wt-fact > span { font-size: 12.5px; }
.ag-wt-fact > b { font-weight: 600; overflow-wrap: anywhere; }
.ag-wt-chart { margin-bottom: 14px; }
/* Grafik eines Vorfalls (1.146.0, Mockup vorfall-grafik-v1, Variante A): Zeitraum als Reiterleiste, Achsen, Grenze, Band des Vorfalls */
.ag-wt-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 8px; }
.ag-wt-top > b { font-size: 13px; font-weight: 600; }
:host([narrow]) .ag-wt-top { flex-direction: column; align-items: stretch; }
:host([narrow]) .ag-wt-range { display: flex; } :host([narrow]) .ag-wt-range > button { flex: 1 1 0; min-width: 0; padding-left: 2px; padding-right: 2px; }
.ag-wt-wrap { position: relative; }
.ag-wt-plot { position: relative; border-radius: 12px; background: color-mix(in srgb, var(--ag-text2) 7%, transparent); overflow: hidden; }
.ag-wt-plot svg { display: block; width: 100%; height: 200px; }
/* 1.155.0: Werteachse in einem Rand fester Breite links, Grafik, Zeitachse und Schilder rechts davon */
.ag-wt-area { position: relative; margin-left: 46px; }
.ag-wt-empty { min-height: 200px; display: flex; align-items: center; justify-content: center; padding: 0 16px; text-align: center; font-size: 13px; }
.ag-wt-chart.busy .ag-wt-plot > * { opacity: .28; }
.ag-wt-wrap > .ag-ld { top: 50%; transform: scale(.78); --ld: var(--ag-warning); }
.ag-wt-grid { stroke: color-mix(in srgb, var(--ag-text2) 22%, transparent); stroke-width: 1; vector-effect: non-scaling-stroke; }
.ag-wt-buf { fill: color-mix(in srgb, var(--ag-text) 6%, transparent); }
.ag-wt-band { fill: color-mix(in srgb, var(--ag-warning) 13%, transparent); } .ag-wt-band.own { fill: color-mix(in srgb, var(--ag-warning) 18%, transparent); }
.ag-wt-edge { stroke: var(--ag-warning); stroke-width: 2; vector-effect: non-scaling-stroke; } .ag-wt-edge.end { stroke: var(--ag-success, #43a047); }
.ag-wt-ok { stroke: var(--ag-success, #43a047); stroke-width: 1.8; stroke-dasharray: 7 5; vector-effect: non-scaling-stroke; }
.ag-wt-tick { position: absolute; bottom: 3px; transform: translateX(-50%); padding: 3px 6px; border-radius: 6px; font-size: 11px; font-weight: 700; line-height: 1; white-space: nowrap; font-variant-numeric: tabular-nums; pointer-events: none; color: #231800; background: var(--ag-warning); }
.ag-wt-tick.end { color: #fff; background: var(--ag-success, #43a047); }
/* 1.156.0: Wechsel der Grenze während des Vorfalls, neutral (weder Wartung noch Alarm) */
.ag-wt-tick.chg { color: var(--ag-card, #fff); background: var(--ag-text2); }
.ag-wt-edge.chg { stroke: var(--ag-text2); stroke-width: 1.4; stroke-dasharray: 3 3; }
.ag-wt-legend i.chg { width: 0; height: 12px; border-top: 0; border-left: 2px dashed var(--ag-text2); }
.ag-wt-chg { font-weight: 400; font-size: 12px; color: var(--ag-text2); white-space: nowrap; }
.ag-wt-lab.y.okl { color: var(--ag-success, #43a047); font-weight: 600; }
.ag-wt-pill.okl { background: var(--ag-success, #43a047); }
.ag-wt-legend i.okl { border-top: 2px dashed var(--ag-success, #43a047); } .ag-wt-legend i.buf { height: 11px; border: 0; border-radius: 3px; background: color-mix(in srgb, var(--ag-text) 16%, transparent); }
.ag-wt-limit { stroke: var(--ag-error); stroke-width: 1.8; stroke-dasharray: 7 5; vector-effect: non-scaling-stroke; }
.ag-wt-line { fill: none; stroke: color-mix(in srgb, var(--ag-text) 62%, transparent); stroke-width: 2.2; vector-effect: non-scaling-stroke; stroke-linejoin: round; }
.ag-wt-line.out { stroke: var(--ag-warning); stroke-width: 2.6; }
.ag-wt-lab { position: absolute; font-size: 11px; line-height: 1; color: var(--ag-text2); white-space: nowrap; font-variant-numeric: tabular-nums; pointer-events: none; }
.ag-wt-lab.y { left: 6px; transform: translateY(-50%); } .ag-wt-lab.y.lim { color: var(--ag-error); font-weight: 600; }
.ag-wt-lab.x { bottom: 5px; transform: translateX(-50%); }
.ag-wt-pill { position: absolute; right: 8px; transform: translateY(-50%); padding: 3px 8px; border-radius: 999px; font-size: 11.5px; font-weight: 600; line-height: 1; color: #fff; background: var(--ag-error); white-space: nowrap; pointer-events: none; }
.ag-wt-flag { position: absolute; top: 6px; padding: 3px 7px; border-radius: 7px; font-size: 11px; font-weight: 600; line-height: 1; color: var(--ag-warning-text); background: color-mix(in srgb, var(--ag-warning) 26%, var(--ag-card)); white-space: nowrap; pointer-events: none; }
.ag-wt-legend { display: flex; flex-wrap: wrap; gap: 6px 14px; margin-top: 8px; font-size: 12px; color: var(--ag-text2); }
.ag-wt-legend > span { display: inline-flex; align-items: center; gap: 6px; }
.ag-wt-legend i { display: inline-block; width: 18px; height: 0; border-top: 2.4px solid color-mix(in srgb, var(--ag-text) 62%, transparent); }
.ag-wt-legend i.out { border-color: var(--ag-warning); } .ag-wt-legend i.limit { border-top: 2px dashed var(--ag-error); }
.ag-wt-legend i.band { height: 11px; border: 0; border-radius: 3px; background: color-mix(in srgb, var(--ag-warning) 30%, transparent); }
:host([narrow]) .ag-wt-facts { grid-template-columns: 1fr 1fr; }
.ag-wzbtn:hover { background: color-mix(in srgb, var(--ag-primary) 22%, transparent); }
.ag-wzbtn svg { display: block; overflow: visible; }
.ag-wzbtn g { transform-box: view-box; }
.ag-wzbtn-dot { position: absolute; top: 1px; right: 1px; width: 9px; height: 9px; border-radius: 50%; background: var(--ag-primary); border: 1.5px solid color-mix(in srgb, var(--ag-card) 45%, transparent); pointer-events: none; }
.ag-wzbtn.wave .ag-wzstick { transform-origin: 3px 21px; animation: ag-wz-swing ${WAVE.swing}ms cubic-bezier(.45, 0, .35, 1) both; animation-delay: calc(-1 * var(--ag-wskip, 0ms)); }
/* Ablauf der Welle: siehe WAVE oben. Die Sterne haben je eine Zeitleiste für Bewegung und Ein-/Ausblenden über die ganze Welle. */
.ag-wzbtn.wave .ag-wzstar { transform-origin: center; transform-box: fill-box; animation-timing-function: ease-in-out; animation-fill-mode: both; animation-duration: ${WAVE.total}ms; animation-delay: calc(-1 * var(--ag-wskip, 0ms)); }
.ag-wzbtn.wave .s0 { animation-name: ag-wz-star0, ag-wz-fade0; }
.ag-wzbtn.wave .s1 { animation-name: ag-wz-star1, ag-wz-fade1; }
.ag-wzbtn.wave .s2 { animation-name: ag-wz-star2, ag-wz-fade2; }
/* Sternschnuppe wie im Device Panel (dp-comet, docs/mockups/shootingstar-v1; "ein Markenzeichen", Wunsch des Nutzers 2026-11-20). Der Punkt ist selbst der Träger:
   er dreht um die Knopfmitte (Ursprung (-9, 18) px, gemessen vom Punkt), und der Schweif ist sein ::before, dreht also zwangsläufig mit und kann ihm nie vorauslaufen
   (Wunsch des Nutzers 2026-11-21: "der Schweif muss aus dem Kometen kommen"). Der sichtbare Punkt ist sein ::after (so wird er für das Anschwellen allein skaliert).
   Während der Welle ist der Punkt selbst unsichtbar; ausserhalb gilt der einfache Punkt oben. */
.ag-wzbtn.wave .ag-wzbtn-dot { background: transparent; border-color: transparent; transform-origin: -9px 18px; animation: ag-wz-orbit ${WAVE.total}ms linear both; animation-delay: calc(-1 * var(--ag-wskip, 0ms)); }
.ag-wzbtn.wave .ag-wzbtn-dot::after { content: ""; position: absolute; inset: -1.5px; border-radius: 50%; background: var(--ag-primary); border: 1.5px solid color-mix(in srgb, var(--ag-card) 45%, transparent); animation: ag-wz-land ${WAVE.total}ms linear both; animation-delay: calc(-1 * var(--ag-wskip, 0ms)); }
/* Schweif: Ring von der Grösse des Knopfes um dessen Mitte (Knopf 40 px; der Punkt liegt bei (29, 2) px, sein Innenrand bei (31, 4) px). Der Kopf liegt bei 358 Grad des
   Verlaufs; mit 47 Grad Drehung steht er genau auf dem Punkt (oben rechts). Er blendet beim Start schnell ein und am Ende aus. */
.ag-wzbtn.wave .ag-wzbtn-dot::before { content: ""; position: absolute; left: -31px; top: -4px; width: 40px; height: 40px; border-radius: 50%; pointer-events: none; opacity: 0; transform: rotate(47deg);
  background: conic-gradient(from 0deg, transparent 0deg, transparent 250deg, color-mix(in srgb, var(--ag-primary) 12%, transparent) 250deg, color-mix(in srgb, var(--ag-primary) 90%, #fff) 354deg, #fff3e0 358deg, transparent 360deg);
  -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 3px)); mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 3px));
  animation: ag-wz-comet-vis ${WAVE.comet}ms linear ${WAVE_LAUNCH}ms both; animation-delay: calc(${WAVE_LAUNCH}ms - var(--ag-wskip, 0ms)); }
/* Explosion bei der Ankunft: ein Ring breitet sich vom Punkt aus und verglimmt */
.ag-wzbtn.wave::after { content: ""; position: absolute; top: 1px; right: 1px; width: 9px; height: 9px; border-radius: 50%; pointer-events: none; opacity: 0;
  border: 1.5px solid color-mix(in srgb, var(--ag-primary) 80%, #fff); box-shadow: 0 0 5px 0 color-mix(in srgb, var(--ag-primary) 50%, transparent);
  animation: ag-wz-burst 650ms cubic-bezier(.2, .7, .3, 1) ${WAVE_BOOM}ms both; animation-delay: calc(${WAVE_BOOM}ms - var(--ag-wskip, 0ms)); }
@keyframes ag-wz-orbit { ${WAVE_ORBIT} }
@keyframes ag-wz-comet-vis { 0% { opacity: 0 } 18% { opacity: 1 } 88% { opacity: 1 } 100% { opacity: 0 } }
@keyframes ag-wz-burst { 0% { transform: scale(.6); opacity: 0 } 8% { transform: scale(1); opacity: .85 } 100% { transform: scale(3.8); opacity: 0 } }
@keyframes ag-wz-land { ${WAVE_LAND} }
/* Schwung im Kreis um den Griff, dann ein Schnippen zum Punkt (bei 75 %, wenn die Sterne losgleiten) und zurück in die Ruhe */
@keyframes ag-wz-swing { 0% { transform: none } 20% { transform: translate(-.6px, .6px) rotate(-18deg) } 40% { transform: translate(-1px, -.4px) rotate(-30deg) }
  58% { transform: translate(.3px, -1px) rotate(-8deg) } 73% { transform: translate(.8px, -.6px) rotate(22deg) } 87% { transform: translate(.2px, 0) rotate(-5deg) } 100% { transform: none } }
${WAVE_STARS}
.ag-head-cfg > .ag-tabs, .ag-head-cfg > .ag-seg { margin-right: auto; }
.ag-btn-ic { width: 40px; padding: 0; justify-content: center; flex: none; }
.ag-systitle { margin: 0; font-size: 28px; line-height: 1.2; font-weight: 700; letter-spacing: -.3px; overflow-wrap: anywhere; }
:host([narrow]) .ag-systitle { font-size: 22px; }
:host([narrow]) select.ag-select[data-act="system"] { font-size: 20px; height: 44px; min-width: 0; flex: 1 1 auto; max-width: 100%; }
/* Anlage löschen (1.32.0): roter Strich am Kapitel, roter Textknopf ohne Füllung, Warnkasten im Dialog */
/* Lange Dialoge scrollen, ihre Felder werden nie zusammengedrückt (auf dem Handy sonst ein halbhohes Eingabefeld) */
#ag-delete .ag-dlg-body > *, #ag-reset .ag-dlg-body > *, #ag-add .ag-dlg-body > * { flex-shrink: 0; }
/* eigener Hinweis (nicht .ag-warntext: den zählen andere Prüfungen als Warnung zu "Immer aktiv") */
.ag-delnote { color: var(--ag-warning-text) !important; display: flex !important; gap: 8px; margin-top: 4px !important; align-items: center; }
/* Wiederherstellen (1.33.0): je Anlage der Sicherung eine Karte mit Wahl des Ziels */
.ag-rmap { display: flex; flex-direction: column; gap: 10px; }
.ag-rrow { display: flex; flex-direction: column; gap: 6px; padding: 12px 14px; border-radius: 14px; background: var(--ag-subtle); border: 1px solid var(--ag-divider); }
.ag-rfrom { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.ag-rfrom b { overflow-wrap: anywhere; }
.ag-rhint { min-height: 1.3em; }
.ag-rrow > .ag-input { width: 100%; box-sizing: border-box; }
:host([narrow]) .ag-rrow > select.ag-input { height: 50px; min-height: 50px; }
#ag-codes .ag-dlg-body > * { flex-shrink: 0; }
.ag-card.ag-dangerzone { border: 2px solid color-mix(in srgb, var(--ag-error) 55%, var(--ag-divider)); }
.ag-chap-danger .ag-chap-t { color: var(--ag-error); }
.ag-chap-danger .ag-chap-t::before { background: var(--ag-error); }
.ag-btn-danger-text { background: transparent; border-color: color-mix(in srgb, var(--ag-error) 45%, var(--ag-divider)); color: var(--ag-error); }
.ag-btn-danger-text:hover:not(:disabled) { background: color-mix(in srgb, var(--ag-error) 10%, var(--ag-card)); }
.ag-btn-danger-text:disabled { opacity: .45; cursor: not-allowed; }
h3.ag-ttl.ag-ttl-danger { color: var(--ag-error); } /* Fenster Zurücksetzen und Löschen: Titel in Rot mit der Symbolkachel der Danger Zone (1.98.0) */
.ag-delwarn { color: var(--ag-error); font-weight: 600; margin: 2px 0 10px; }
.ag-delbox { display: flex; flex-direction: column; gap: 4px; padding: 12px 14px; border-radius: 14px; background: color-mix(in srgb, var(--ag-error) 7%, var(--ag-card)); border: 1px solid color-mix(in srgb, var(--ag-error) 30%, var(--ag-divider)); font-size: 13.5px; }
.ag-delbox ul { margin: 0 0 8px; padding-left: 20px; }
.ag-delbox ul:last-child { margin-bottom: 0; }
.ag-delname { color: var(--ag-text); overflow-wrap: anywhere; }
.ag-rename-ids { border-bottom: 0; margin-top: 14px; display: flex; align-items: center; gap: 12px; cursor: pointer; }
/* Sensoren auf dem Handy: dieselbe Tabelle mit Kästchen, kompakt */
:host([narrow]) .ag-table th { padding: 8px 4px; font-size: 11px; }
:host([narrow]) .ag-table th:first-child { padding-left: 12px; }
:host([narrow]) .ag-table td { padding: 6px 4px; }
:host([narrow]) .ag-table td:first-child { padding-left: 12px; }
:host([narrow]) .ag-table th.z, :host([narrow]) .ag-table td.z { width: 46px; min-width: 0; }
:host([narrow]) .ag-table th.z > span { display: grid; place-items: center; }
:host([narrow]) .ag-table .ag-allbtn { display: block; margin: 2px auto 0; font-size: 10px; padding: 2px 0; }
:host([narrow]) .ag-table .ag-nm { min-width: 0; }
:host([narrow]) .ag-table .ag-nm > div { min-width: 0; overflow-wrap: anywhere; font-size: 13.5px; line-height: 1.25; }
:host([narrow]) .ag-table .ag-nm small { display: block; font-size: 11px; line-height: 1.3; }
:host([narrow]) .ag-table td.ag-acts { padding-right: 8px; }
/* Tabelle der Sensoren (Konfiguration › Sensoren, seit 1.66.1, Wunsch des Nutzers 2026-11-19): Papierkorb (nur Computer) und Stift zum
   Bearbeiten als runde Knöpfe wie überall; der Stift ersetzt den Pfeil, auf dem Handy steht nur er */
.ag-senbtns { justify-content: flex-end; gap: 8px; }
:host([narrow]) .ag-senbtns { width: auto; gap: 8px; margin-top: 0; }
:host([narrow]) .ag-table tr.grp td { padding: 6px 12px; }
.ag-bkname { display: block; font-weight: 500; }
.ag-bkdate { display: block; font-size: 12px; }
/* Protokoll: die Filter-Pillen der Ereignisse gleiten unter den festen Zeitraum und bleiben dort stehen */
.ag-evchips { position: sticky; top: var(--ag-th-top, 0px); z-index: 14; background: var(--ag-bg); padding: 8px 0; margin-bottom: 4px !important; }
.ag-log-tools { padding-bottom: 8px; }
/* Übersicht auf dem Handy: Suche (mit "Ansicht"), Filter-Pillen in einer Zeile zum Wischen, Auswahlfelder in einer Zeile; alles bleibt oben stehen */
:host([narrow]) .ag-ov-tools .ag-list-head { display: none; }
:host([narrow]) .ag-ov-tools .ag-tools { gap: 8px; padding: 8px 0; }
:host([narrow]) .ag-ov-tools .list-search { flex: 1 1 0; min-width: 0; order: 1; }
:host([narrow]) .ag-ov-tools [data-list="view"] { order: 2; font-size: 0; gap: 0; width: 44px; padding: 0; justify-content: center; flex: none; }
/* Auf dem Handy steht "Ansicht" neben der Suche, nicht bei den Pillen, nur als Symbol: eckig mit 12 px Ecken und Kachel wie am Computer (1.93.0, Wunsch des Nutzers 2026-11-26; bis 1.92.x rund ohne Kachel) */
:host([narrow]) .ag-ov-tools .ag-lchips { order: 3; flex: 1 1 100%; flex-wrap: nowrap; overflow-x: auto; gap: 8px; scrollbar-width: none; }
:host([narrow]) .ag-ov-tools .ag-lchips::-webkit-scrollbar { display: none; }
:host([narrow]) .ag-ov-tools .ag-lchips .ag-chip { flex: none; }
:host([narrow]) .ag-ov-tools .ag-grow { display: none; }
:host([narrow]) .ag-ov-tools select.ag-select { order: 4; flex: 1 1 0; min-width: 0; }
/* Handy (1.171.0, Wunsch des Nutzers 2026-12-07): die Auswahlfelder stehen unter dem festen Kopf und scrollen darunter weg. Überall derselbe Abstand
   (--ag-gap): Pillen bis Auswahlfelder, Auswahlfelder bis Plan oder Liste und beim Scrollen der Streifen unter den Pillen (Innenabstand des festen Kopfs) */
:host([narrow]) .ag-ov-tools .ag-tools { padding-bottom: 0; }
.ag-ov-selrow { display: flex; gap: 8px; padding: 0; }
.ag-ov-selrow > select.ag-select { flex: 1 1 0; min-width: 0; }
/* ----- Sensoransicht (1.9.0): Desktop Fenster in der Breite der Voreinstellungen, Handy ganzer Bildschirm. Oben fest, nur die Liste scrollt ----- */
dialog.ag-svdlg[open] { height: min(92vh, 860px); }
/* Das X der Ansichten (1.73.0, Wunsch des Nutzers 2026-11-20, iPad): 44 px wie die runden Knöpfe der Kopfzeile und auf deren Höhe (Kopf beginnt 20 px unter dem Rand, Zeile 44 px) */
:host(:not([narrow])) dialog.ag-svdlg .ag-dlg-x { top: 20px; right: 20px; width: 44px; height: 44px; }
.ag-sv { display: flex; flex-direction: column; flex: 1; min-height: 0; }
.ag-sv-fix { flex: none; padding: 20px 24px 0; user-select: none; -webkit-user-select: none; }
.ag-sv-head { display: flex; align-items: center; gap: 12px; min-height: 44px; padding-right: 54px; }
.ag-sv-head .ag-av { width: 44px; height: 44px; border-radius: 13px; flex: none; }
.ag-sv-ttl { min-width: 0; flex: 1; }
.ag-sv-ttl b { display: block; font-size: 19px; font-weight: 600; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ag-sv-ttl small { color: var(--ag-text2); font-size: 13px; }
/* Titel mit Stift für den Anzeigenamen (1.134.0): der Stift steht direkt hinter dem Namen, ein langer Name kürzt sich davor */
.ag-sv-name { display: flex; align-items: center; gap: 4px; min-width: 0; }
.ag-sv-name > b { flex: 0 1 auto; min-width: 0; }
.ag-sv-edit { flex: none; width: 30px; height: 30px; margin: -5px 0; color: var(--ag-text2); }
.ag-sv-edit:hover { color: var(--ag-primary); }
/* Anzeigename (1.126.0): steht in "" beim Namen des Sensors, damit der Bezug bleibt (Wunsch des Nutzers 2026-12-03) */
.ag-alias { color: var(--ag-text2); font-weight: 500; overflow-wrap: anywhere; }
.ag-sv-alias { display: block; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ag-side-head h3 .ag-alias { font-size: 14px; }
/* Kopf der Sensoransicht und des Sensor-Blatts (1.129.0, Variante A): Name des Sensors klein unter dem Anzeigenamen, Angaben als Marken */
.ag-sv-real { display: block; color: var(--ag-text2); font-size: 13px; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ag-sv-ttl small.ag-sv-meta, .ag-sv-meta { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 7px; }
.ag-sv-meta > i { display: none; }
.ag-sv-mchip { font-size: 12px; line-height: 1.2; padding: 3px 9px; border-radius: 8px; background: color-mix(in srgb, var(--ag-text2) 14%, transparent); color: var(--ag-text); white-space: nowrap; }
.ag-side-head h3 { overflow-wrap: anywhere; }
.ag-aliasrow .ag-aliasbtn { margin-left: auto; }
:host(:not([narrow])) dialog.ag-dlg#ag-senalias { width: min(560px, calc(100vw - 24px)); }
.ag-sv-pill { height: 26px; padding: 0 11px; border-radius: 999px; display: inline-flex; align-items: center; font-size: 12.5px; font-weight: 500; white-space: nowrap; background: var(--ag-success-soft); color: var(--ag-success); flex: none; }
.ag-dl-state { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 4px 10px; min-width: 0; }
.ag-sv-pill.act { background: var(--ag-warning-soft); color: var(--ag-warning-text); }
.ag-sv-pill.off { background: var(--ag-subtle); color: var(--ag-text2); }
.ag-sv-ha { flex: none; }
/* Kacheln als Reiter: jede zeigt ihren aktuellen Wert, die gewählte bestimmt Grafik, Kennzahlen und Liste */
.ag-seg.ag-sv-tiles { display: grid; width: 100%; box-sizing: border-box; margin-top: 16px; }
.ag-seg > button.ag-sv-tile { flex-direction: column; justify-content: center; align-items: center; gap: 5px; min-height: 68px; padding: 10px 8px; text-align: center; white-space: normal; color: var(--ag-text); }
.ag-sv-ti { color: var(--ag-text2); display: grid; flex: none; }
.ag-seg > button.ag-sv-tile.on .ag-sv-ti { color: var(--ag-primary); }
.ag-sv-ti svg { width: 24px; height: 24px; }
.ag-sv-tx { min-width: 0; max-width: 100%; text-align: center; }
.ag-sv-tx small { display: block; text-align: center; font-size: 12px; color: var(--ag-text2); line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ag-sv-tx b { display: block; font-size: 14.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
/* Zeitraum der Sensoransicht und des Protokolls: Reiterleiste mit gleitender Kapsel (1.73.0), Mass und Abstand wie die frühere ruhende Leiste */
.ag-seg.ag-sv-range { margin-top: 14px; border-radius: 13px; background: color-mix(in srgb, var(--ag-text) 6%, transparent); }
.ag-seg.ag-sv-range > .ag-pill { border-radius: 10px; }
.ag-seg.ag-sv-range > button { min-height: 34px; padding: 0 18px; font-size: 13.5px; }
:host([narrow]) .ag-seg.ag-sv-range, :host([narrow]) .ag-seg.ag-sv-range:has(> button:nth-child(5)) { display: grid; grid-auto-flow: column; grid-template-columns: none; grid-auto-columns: 1fr; } /* eine Zeile, auch ab fünf Tasten (die allgemeine Regel bricht sonst um) */
:host([narrow]) .ag-seg.ag-sv-range > button { min-height: 40px; padding: 0 4px; min-width: auto; } /* wie die frühere Leiste: eine Taste ist nie schmaler als ihr Text */
.ag-sv-kpis { display: flex; gap: 22px; margin-top: 14px; overflow: hidden; }
.ag-sv-kpi b { display: block; font-size: 20px; font-weight: 600; line-height: 1.15; font-variant-numeric: tabular-nums; white-space: nowrap; }
.ag-sv-kpi span { font-size: 12.5px; color: var(--ag-text2); white-space: nowrap; }
.ag-sv-chart { margin-top: 12px; }
.ag-sv-chart svg { display: block; width: 100%; height: auto; }
.ag-sv-legend { display: flex; gap: 14px; flex-wrap: wrap; align-items: center; margin-top: 8px; font-size: 12px; color: var(--ag-text2); }
.ag-sv-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 5px; vertical-align: -1px; }
.ag-sv-scale i { margin-right: 3px; }
.sv-i-on { background: var(--ag-warning); } .sv-i-armed { background: var(--ag-primary); } .sv-i-alarm { background: var(--ag-error); } .sv-i-gone { background: var(--ag-text3); } .sv-i-count { background: var(--ag-primary); }
.ag-sv-msg { padding: 22px 24px; text-align: center; line-height: 1.6; }
.ag-sv-msg .ag-btn { margin-top: 10px; }
.ag-sv-list { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; margin-top: 14px; border-top: 1px solid var(--ag-divider); }
.ag-sv-table { width: 100%; border-collapse: collapse; }
.ag-sv-table th { position: sticky; top: 0; z-index: 1; text-align: left; font-size: 11.5px; font-weight: 600; color: var(--ag-text2); padding: 10px 8px; background: var(--ag-subtle); }
.ag-sv-table th:first-child, .ag-sv-table td:first-child { padding-left: 24px; }
.ag-sv-table th:last-child, .ag-sv-table td:last-child { padding-right: 24px; }
.ag-sv-table td { padding: 10px 8px; border-bottom: 1px solid var(--ag-divider); font-variant-numeric: tabular-nums; vertical-align: middle; }
.ag-sv-table tr.day td { color: var(--ag-text2); font-size: 12.5px; font-weight: 500; padding-top: 14px; padding-bottom: 6px; border-bottom: 0; }
/* Liste der Sensoransicht mit den Reitern "Ereignisse" und "Regeln" (1.65.0): die Leiste scrollt mit, der Tabellenkopf bleibt stehen */
.ag-sv-lbar { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 14px 24px 10px; }
.ag-sv-lbar .ag-seg { flex: none; }
.ag-sv-lbar .list-search { flex: 1 1 220px; max-width: 360px; margin: 0; }
:host([narrow]) .ag-sv-lbar { padding: 12px 16px 8px; }
:host([narrow]) .ag-sv-lbar .ag-seg { flex: 1 1 100%; }
:host([narrow]) .ag-sv-lbar .ag-seg > button { flex: 1; }
:host([narrow]) .ag-sv-lbar .list-search { max-width: none; }
.ag-sv-n { margin-left: 6px; font-size: 12px; color: var(--ag-text2); font-weight: 500; }
.ag-sv-sort { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 3px; cursor: pointer; }
.ag-sv-sort:hover { color: var(--ag-text); }
.ag-sv-sort.on { color: var(--ag-primary); }
.ag-sv-sort:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: 2px; border-radius: 4px; }
.ag-sv-table th.r .ag-sv-sort { flex-direction: row-reverse; }
.ag-sv-rule b { display: block; font-weight: 500; }
.ag-sv-rule small { display: block; color: var(--ag-text2); font-size: 12.5px; margin-top: 2px; }
.ag-sv-state { display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 9px; border-radius: 999px; font-size: 12px; white-space: nowrap; }
.ag-sv-state.on { background: var(--ag-success-soft); color: var(--ag-success); }
.ag-sv-state.off { background: var(--ag-subtle); color: var(--ag-text2); }
.ag-sv-state.out { background: var(--ag-warning-soft); color: var(--ag-warning-text); }
.ag-sv-table .ag-sv-go { width: 1%; white-space: nowrap; }
.ag-sv-go .ag-cbtn:disabled { opacity: .35; cursor: default; }
/* Sprung aus der Sensoransicht zu einer Regel der Überwachung: kurz markiert */
@keyframes ag-flash { 0%, 55% { box-shadow: 0 0 0 3px color-mix(in srgb, var(--ag-primary) 60%, transparent); } 100% { box-shadow: 0 0 0 3px transparent; } }
.ag-mon-rule.ag-flash, .ag-wt.ag-flash { animation: ag-flash 2s ease-out; }
@media (prefers-reduced-motion: reduce) { .ag-mon-rule.ag-flash, .ag-wt.ag-flash { animation: none; box-shadow: 0 0 0 3px color-mix(in srgb, var(--ag-primary) 60%, transparent); } }
.ag-sv-table .c1 { width: 110px; } .ag-sv-table .c1w { width: 190px; } .ag-sv-table .c3 { width: 170px; } .ag-sv-table .c4 { width: 200px; } .ag-sv-table .r { text-align: right; }
.ag-sv-ev { display: inline-flex; align-items: center; gap: 8px; }
.ag-sv-ev small { display: block; color: var(--ag-text2); font-size: 12px; }
.ag-sv-dot { width: 9px; height: 9px; border-radius: 50%; background: var(--ag-warning); flex: none; }
/* Erklärung der Rückkehr-Spanne (Überwachung): Bereiche des Messwerts als Balken, der aktuelle Bereich ist umrandet */
.ag-mon-marginrow { display: block; }
.ag-mon-margin { display: flex; flex-direction: column; gap: 14px; width: 100%; }
.ag-mon-mleaf { display: flex; flex-direction: column; gap: 6px; }
.ag-mon-mname { font-size: 13px; }
.ag-mon-mrow { margin: 0; font-size: 13px; color: var(--ag-text2); line-height: 1.4; } .ag-mon-mrow b { color: var(--ag-text); font-weight: 500; }
.ag-mon-mnow { color: var(--ag-text); }
.ag-mon-mrow.ag-mon-mkey { font-size: 15.5px; font-weight: 600; color: var(--ag-text); line-height: 1.35; } .ag-mon-mkey b { font-weight: 700; }
.ag-mz { display: flex; gap: 3px; margin-top: 2px; }
.ag-mz > span { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 1px; padding: 6px 8px; border-radius: 8px; font-size: 12px; line-height: 1.25; box-shadow: inset 0 0 0 1.5px transparent; }
.ag-mz > span b { font-weight: 500; } .ag-mz > span small { font-size: 11.5px; opacity: .85; overflow-wrap: anywhere; }
.ag-mz > span.ok { background: var(--ag-success-soft); color: var(--ag-success); }
.ag-mz > span.out { background: var(--ag-warning-soft); color: var(--ag-warning-text); }
.ag-mz > span.keep { background: var(--ag-subtle); color: var(--ag-text2); background-image: repeating-linear-gradient(135deg, transparent 0 5px, color-mix(in srgb, var(--ag-text) 6%, transparent) 5px 6px); }
.ag-mz > span.now { box-shadow: inset 0 0 0 1.5px currentColor; }
:host([narrow]) .ag-mz > span { padding: 6px; }
.ag-sv-dot.gone { background: var(--ag-text3); } .ag-sv-dot.alarm { background: var(--ag-error); } .ag-sv-dot.mon-out { background: var(--ag-warning); } .ag-sv-dot.mon-ok { background: var(--ag-success); }
.ag-sv-tag { display: inline-flex; align-items: center; gap: 5px; height: 22px; padding: 0 9px; border-radius: 999px; border: 0; font: inherit; font-size: 12px; background: var(--ag-subtle); color: var(--ag-text2); white-space: nowrap; }
.ag-sv-tag.arm { background: var(--ag-primary-soft); color: var(--ag-primary); }
.ag-sv-tag.ok { background: var(--ag-success-soft); color: var(--ag-success); }
button.ag-sv-tag.alarm { background: var(--ag-error-soft); color: var(--ag-error); font-weight: 500; cursor: pointer; margin-left: 8px; min-height: 26px; }
.ag-sv-note { margin: 12px 24px 16px; font-size: 12.5px; color: var(--ag-text2); }
.sv-tx { font-size: 11px; fill: var(--ag-text2); font-family: inherit; } .sv-tx.now { fill: var(--ag-text); } .sv-tx.ok { fill: var(--ag-success); } .sv-tx.warn { fill: var(--ag-warning-text); } .sv-tx.err { fill: var(--ag-error); }
.sv-track { fill: var(--ag-subtle); } .sv-on { fill: var(--ag-warning); } .sv-alarm { fill: var(--ag-error); } .sv-gone { fill: var(--ag-text3); }
.sv-armed { fill: var(--ag-primary); } .sv-armed.soft { opacity: .2; }
.sv-count { fill: var(--ag-primary); } .sv-grid { stroke: var(--ag-divider); } .sv-tick { stroke: var(--ag-text3); } .sv-tick.dash { stroke-dasharray: 2 3; }
.sv-line { fill: none; stroke: var(--ag-primary); stroke-width: 2.2; stroke-linejoin: round; stroke-linecap: round; } .sv-line.dash { stroke-dasharray: 5 5; opacity: .7; }
.sv-area { fill: var(--ag-primary); opacity: .1; } .sv-thr { stroke: var(--ag-error); stroke-dasharray: 4 4; } .sv-mark { stroke: var(--ag-success); stroke-dasharray: 3 3; }
.sv-dot { fill: var(--ag-card); stroke: var(--ag-primary); stroke-width: 2.4; }
.sv-zone { opacity: .1; } .sv-zone.ok { fill: var(--ag-success); } .sv-zone.warn { fill: var(--ag-warning); } .sv-zone.err { fill: var(--ag-error); }
.ag-sv-device { padding: 6px 24px 24px; display: flex; flex-direction: column; gap: 8px; }
.ag-sv-dcard { padding: 4px 16px; }
.ag-sv-drow { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 10px 0; border-bottom: 1px solid var(--ag-divider); }
.ag-sv-drow:last-child { border-bottom: 0; }
.ag-sv-drow b { font-weight: 500; text-align: right; overflow-wrap: anywhere; min-width: 0; margin-left: auto; }
.ag-up { display: grid; gap: 12px; }
.ag-up-row > .ag-up { flex: 1 1 0; min-width: 0; } .ag-up > * { min-width: 0; }
.ag-up > .ag-chap { margin-top: 4px; } .ag-up > .ag-chap:first-child { margin-top: 0; } .ag-up .ag-chap > input.ag-input { width: 100%; box-sizing: border-box; } /* Kapitel wie im Fenster "Code hinzufügen" (1.73.0) */ /* das Formular bleibt in der Karte (schmales Fenster) */
.ag-up-box { margin-top: 12px; }
/* Dateiwahl der eigenen Töne (1.63.0): Knopf "Hochladen" mit dem echten Dateifeld unsichtbar darüber, daneben der Name der Datei */
.ag-up-pick { display: flex; align-items: center; gap: 8px 12px; flex-wrap: wrap; min-width: 0; }
.ag-up-choose { position: relative; overflow: hidden; cursor: pointer; }
.ag-up-input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; font-size: 0; }
.ag-up-choose:focus-within { outline: 2px solid var(--ag-primary); outline-offset: 2px; }
.ag-up-name { min-width: 0; overflow-wrap: anywhere; }
.ag-up-err { color: var(--ag-error); font-size: 13px; }
.ag-up-err:empty { display: none; }
.ag-csrow { align-items: center; flex-wrap: nowrap; }
.ag-csrow .ag-settx { min-width: 0; }
/* Kennzeichen eines eigenen Tons: Dateiseite mit Wellenform; beim Abspielen schwingen die Balken */
.ag-sndbadge { flex: none; display: grid; place-items: center; width: var(--ag-tile); height: var(--ag-tile); }
.ag-sndbadge svg { overflow: visible; }
.ag-sf-page { fill: var(--ag-primary-soft); stroke: var(--ag-primary); stroke-width: 1.5; stroke-linejoin: round; }
.ag-sf-fold { fill: none; stroke: var(--ag-primary); stroke-width: 1.5; stroke-linejoin: round; stroke-linecap: round; opacity: .8; }
.ag-wv { fill: var(--ag-primary); transform-box: fill-box; transform-origin: center; }
.ag-sndbadge.playing .ag-wv { animation: ag-wave .9s ease-in-out infinite alternate; animation-delay: var(--d); }
@keyframes ag-wave { from { transform: scaleY(.35); } to { transform: scaleY(1.25); } }
@media (prefers-reduced-motion: reduce) { .ag-sndbadge.playing .ag-wv { animation: none; } }
/* Kopier-Knopf (common.js copyBtn; seit 1.64.0 gemeinsam: Sensoransicht, "Anlage hinzufügen") */
.ag-copy { flex: none; width: 30px; height: 30px; color: var(--ag-text2); }
.ag-copy.done { color: var(--ag-success); }
.ag-copy.fail { color: var(--ag-error); }
.ag-sv-copy { margin: -4px -6px -4px -6px; }
.ag-sv-chips { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
/* Kapitel "Sensor-Konfiguration" und "Wartungsmeldungen" in der Sensoransicht (2.33.0): ein breiter Knopf mit Symbol, Text und Pfeil, darunter eine Karte mit zwei Schaltern */
.ag-sv-device .ag-label { margin-top: 10px; }
.ag-sv-cfgbtn { display: flex; align-items: center; gap: 14px; width: 100%; padding: 12px 16px 12px 12px; border-radius: 16px; border: 1px solid var(--ag-divider); background: var(--ag-card); color: var(--ag-text); font: inherit; text-align: left; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.ag-sv-cfgbtn:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: 2px; }
@media (hover: hover) and (pointer: fine) { .ag-sv-cfgbtn:hover { border-color: var(--ag-primary); } }
.ag-sv-cfgbtn:active { transform: scale(0.99); }
.ag-sv-cfgtx { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.ag-sv-cfgtx b { font-weight: 500; }
.ag-sv-cfgbtn > svg:last-child { flex: none; color: var(--ag-text2); }
.ag-sv-mnt { padding: 0 16px; }
.ag-sv-mrow { padding: 12px 0; }
.ag-sv-mrow .ag-settx { min-width: 0; }
/* Handy: ganzer Bildschirm, X oben rechts; Zustand und "In HA öffnen" in einer zweiten Zeile des Kopfs */
:host([narrow]) dialog.ag-dlg.ag-svdlg { padding-bottom: var(--ag-sb); }
:host([narrow]) dialog.ag-dlg.ag-svdlg > .ag-dlg-btns { padding-bottom: calc(12px + var(--ag-sbf)) !important; }
:host([narrow]) .ag-sv-list { overscroll-behavior: none; }
:host([narrow]) .ag-sv-fix { padding: 12px 16px 0; }
:host([narrow]) .ag-sv-head { display: grid; grid-template-columns: 44px 1fr auto; column-gap: 12px; row-gap: 10px; padding-right: 0; }
:host([narrow]) .ag-sv-ttl { grid-column: 2 / 4; padding-right: 52px; }
:host([narrow]) .ag-sv-ttl b { font-size: 18px; }
:host([narrow]) .ag-sv-pill { grid-column: 1 / 3; justify-self: start; }
:host([narrow]) .ag-dl-state { display: contents; }
:host([narrow]) .ag-dl-state .ag-sv-pill { grid-row: 2; }
:host([narrow]) .ag-dl-state ~ .ag-sv-ha { grid-row: 2; }
:host([narrow]) .ag-dl-nextrun { grid-column: 1 / 4; grid-row: 3; }
:host([narrow]) .ag-sv-ha { grid-column: 3; min-height: 44px; }
:host([narrow]) .ag-hl-acts { width: auto; margin-top: 0; gap: 10px; } /* drei runde Knöpfe im Kopf des Protokolls (1.69.0) */
:host([narrow]) .ag-seg.ag-sv-tiles { display: grid; margin: 12px 0 0; }
/* Handy (1.44.0, Variante B der Mockups): Symbol über einem Kurztext; Verlauf und Gerät tragen ihr Wort, Batterie und Empfang den Wert */
:host([narrow]) .ag-seg > button.ag-sv-tile { min-width: 0; flex-direction: column; justify-content: center; align-items: center; gap: 4px; padding: 8px 4px; text-align: center; min-height: 62px; }
:host([narrow]) .ag-sv-ti { display: grid; }
:host([narrow]) .ag-sv-ti svg { width: 22px; height: 22px; }
:host([narrow]) .ag-sv-tx { flex: none; max-width: 100%; text-align: center; }
:host([narrow]) .ag-sv-tx b, :host([narrow]) .ag-sv-tx small { font-size: 13px; }
:host([narrow]) .ag-sv-tile[data-tab="state"] .ag-sv-tx b, :host([narrow]) .ag-sv-tile[data-tab="device"] .ag-sv-tx b { display: none; }
:host([narrow]) .ag-sv-tile[data-tab="battery"] .ag-sv-tx small, :host([narrow]) .ag-sv-tile[data-tab="signal"] .ag-sv-tx small { display: none; }
:host([narrow]) .ag-sv-tile[data-tab="state"] .ag-sv-tx small, :host([narrow]) .ag-sv-tile[data-tab="device"] .ag-sv-tx small { font-weight: 600; color: inherit; }
:host([narrow]) .ag-sv-kpis { gap: 18px; margin-top: 12px; }
:host([narrow]) .ag-sv-kpi b { font-size: 17px; }
:host([narrow]) .ag-sv-table th:first-child, :host([narrow]) .ag-sv-table td:first-child { padding-left: 16px; }
:host([narrow]) .ag-sv-table th:last-child, :host([narrow]) .ag-sv-table td:last-child { padding-right: 16px; }
:host([narrow]) .ag-sv-table td { padding: 9px 6px; }
:host([narrow]) button.ag-sv-tag.alarm { margin: 4px 0 0; display: flex; width: max-content; }
:host([narrow]) .ag-sv-note { margin: 12px 16px 16px; }
:host([narrow]) .ag-sv-device { padding: 6px 16px 24px; }
/* Protokoll der HealthCheck-Dienste (1.68.0, healthlog.js): Bausteine der Sensoransicht. Im Kopf das getönte Herz und der Name als Auswahl der Dienste,
   die Grafiken in den Farben der Ergebnisse (Lebenszeichen grün, Fehler gemeldet orange, gescheitert rot, Test blau, keine Daten grau) */
.ag-hl .ag-sv-head { position: relative; }
.ag-hl .ag-sv-head > .ag-oav { width: 44px; height: 44px; border-radius: 13px; flex: none; }
.ag-hl .ag-sv-ttl > small { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ag-hl-pick { display: flex; align-items: center; gap: 6px; max-width: 100%; min-width: 0; min-height: 28px; padding: 0 8px 0 0; margin: 0; border: 0; background: none; color: var(--ag-text); font: inherit; cursor: pointer; text-align: left; }
.ag-hl-pick b { min-width: 0; }
.ag-hl-pick.one { cursor: default; padding-right: 0; }
.ag-hl-pick > svg { flex: none; color: var(--ag-text2); transition: transform .15s; }
.ag-hl-pick[aria-expanded="true"] > svg { transform: rotate(180deg); }
.ag-hl-pick:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: 2px; border-radius: 6px; }
.ag-hl-menu { position: absolute; z-index: 30; top: 52px; left: 56px; width: min(400px, calc(100% - 56px)); max-height: 60vh; overflow: auto; box-sizing: border-box; padding: 6px; border-radius: 16px; background: var(--ag-card); border: 1px solid var(--ag-divider); box-shadow: var(--ag-shadow); }
.ag-hl-menu[hidden] { display: none; }
.ag-hl-mi { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 48px; padding: 8px 12px; border: 0; border-radius: 11px; background: none; color: var(--ag-text); font: inherit; text-align: left; cursor: pointer; }
.ag-hl-mi:hover { background: var(--ag-subtle); }
.ag-hl-mi.on { background: var(--ag-primary-soft); }
.ag-hl-mi .ag-sv-dot { width: 10px; height: 10px; }
.ag-hl-mt { flex: 1; min-width: 0; }
.ag-hl-mt b { display: block; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ag-hl-mt small { display: block; font-size: 12.5px; color: var(--ag-text2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ag-hl-mi > svg { flex: none; color: var(--ag-primary); }
:host([narrow]) .ag-hl-menu { left: 0; width: 100%; top: 50px; }
.ag-sv-pill.err { background: var(--ag-error-soft); color: var(--ag-error); }
.hl-b.ok { fill: var(--ag-success); } .hl-b.fail { fill: var(--ag-error); } .hl-b.report { fill: var(--ag-warning); } .hl-b.test { fill: var(--ag-primary); }
.hl-gap { fill: var(--ag-text3); opacity: .28; }
.hl-cell.ok { fill: var(--ag-success); opacity: .5; } .hl-cell.ok.big { opacity: .8; } .hl-cell.gap { fill: var(--ag-text3); opacity: .35; }
.hl-lane.ok { fill: var(--ag-success); opacity: .45; } .hl-lane.fail { fill: var(--ag-error); } .hl-lane.report { fill: var(--ag-warning); } .hl-lane.test { fill: var(--ag-primary); }
.hl-lane.gap { fill: var(--ag-text3); opacity: .35; }
.hl-failmark { stroke: var(--ag-error); stroke-width: 2; stroke-dasharray: 3 3; }
.hl-i.ok { background: var(--ag-success); } .hl-i.fail { background: var(--ag-error); } .hl-i.report { background: var(--ag-warning); } .hl-i.test { background: var(--ag-primary); }
.hl-i.gap { background: var(--ag-text3); opacity: .45; }
.ag-sv-legend i.hl-i-failmark { width: 0; height: 12px; border-radius: 0; border-left: 2px dashed var(--ag-error); margin: 0 7px 0 4px; vertical-align: -2px; }
.ag-hclamp { display: flex !important; align-items: center; gap: 8px; margin-top: 2px; } /* Ampel in der Zeile der Dienste (1.76.1): nur der kleine Punkt, grün alles in Ordnung, rot ein Lebenszeichen gescheitert; der Text bleibt schlicht wie bei den anderen Zeilen */
.ag-sv-dot.ok, .ag-sv-dot.back, .ag-sv-dot.closed { background: var(--ag-success); } .ag-sv-dot.fail { background: var(--ag-error); } .ag-sv-dot.report { background: var(--ag-warning); }
.ag-sv-dot.test { background: var(--ag-primary); } .ag-sv-dot.start, .ag-sv-dot.none { background: var(--ag-text3); }
.ag-sv-table .c5 { width: 110px; } .ag-sv-table .c6 { width: 130px; }
.ag-hl .ag-sv-drow > .ag-t2 { flex-shrink: 0; max-width: 42%; }
.hl-dot.test { fill: var(--ag-primary); } .hl-out { opacity: .4; }
.ag-sv-legend i.hl-i.dot { border-radius: 50%; }
.ag-hl-sum { display: flex; gap: 6px 16px; flex-wrap: wrap; margin-top: 6px; font-size: 12.5px; color: var(--ag-text2); }
.ag-hl-sum b { color: var(--ag-text); font-weight: 600; font-variant-numeric: tabular-nums; }
/* Sieben Zeiträume (seit 90 Tagen und 1 Jahr, Entscheid des Nutzers 2026-11-19): auf dem Handy in einer Zeile mit etwas kleinerer Schrift, auf sehr
   schmalen Handys (bis 360 px) in zwei Zeilen */
:host([narrow]) .ag-hl .ag-sv-range button { padding: 0 3px; font-size: 12px; letter-spacing: -.1px; }
@media (max-width: 360px) { :host([narrow]) .ag-hl .ag-seg.ag-sv-range, :host([narrow]) .ag-hl .ag-seg.ag-sv-range:has(> button:nth-child(5)) { grid-auto-flow: row; grid-template-columns: repeat(4, 1fr); } }
.ag-hl-mono b a { white-space: normal; overflow-wrap: anywhere; word-break: break-all; } /* langer Dashboard-Link: bricht um, statt unter den Kopierknopf zu laufen */
.ag-hl-mono b { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; font-weight: 400; }
.ag-sv-note.ag-hl-lead { margin: 0 24px 10px; }
.ag-hl-keep { margin: 4px 0 0; }
:host([narrow]) .ag-sv-note.ag-hl-lead { margin: 0 16px 10px; }
:host([narrow]) .ag-hl .ag-sv-tile[data-tab="history"] .ag-sv-tx b, :host([narrow]) .ag-hl .ag-sv-tile[data-tab="service"] .ag-sv-tx b { display: none; }
:host([narrow]) .ag-hl .ag-sv-tile[data-tab="latency"] .ag-sv-tx small { display: none; }
:host([narrow]) .ag-hl .ag-sv-tile[data-tab="history"] .ag-sv-tx small, :host([narrow]) .ag-hl .ag-sv-tile[data-tab="service"] .ag-sv-tx small { font-weight: 600; color: inherit; }
/* Ansicht: Schalter für die Namen der Sensoren (gilt für alle Geräte und die Meldungen, darum mit eigenem Hinweis darunter) */
.ag-namesrow { align-items: flex-start; gap: 12px; }
/* Symbol oben links, der Schalter mittig auf der Kachel, der Text beginnt auf ihrer Höhe (Regel "Symbol oben links", 1.163.0) */
.ag-namesrow > .ag-oav { order: -2; }
.ag-namesrow > .ag-toggle { margin-top: calc((var(--ag-tile) - 22px) / 2); flex: none; }
.ag-namesrow .ag-settx { flex: 1; min-width: 0; min-height: var(--ag-tile); display: flex; flex-direction: column; justify-content: center; gap: 2px; }
.ag-namesrow .ag-settx b { font-weight: 500; }
.ag-namesrow .ag-settx small { color: var(--ag-text2); font-size: 12.5px; overflow-wrap: anywhere; }
.ag-namesnote { margin-top: 6px; }
/* Nachleuchten (seit 1.132.0 sechs Stufen): am Handy drei je Zeile, gleich breit */
:host([narrow]) #ag-view .ag-seg[data-seg="view-glow"] { grid-template-columns: repeat(3, minmax(0, 1fr)); }
/* Standardansicht (1.131.0) */
.ag-home-row { display: flex; align-items: center; gap: 10px; }
.ag-home-row > .ag-seg { flex: 1; min-width: 0; }
.ag-home-row > .ag-seg > button { flex: 1 1 0; min-width: 0; }
:host([narrow]) .ag-home-row > .ag-seg > button { flex-direction: column; gap: 3px; padding: 8px 4px; font-size: 13px; line-height: 1.15; white-space: normal; text-align: center; }
.ag-home-about { margin: 0 0 10px; }
.ag-home-about p { margin: 0; }
.ag-home-sub { margin-top: 12px; display: flex; flex-direction: column; gap: 6px; }
/* "Darstellung der Übersicht" hat mit "Kameras" fünf Reiter (2.54.0): am Computer jeder so breit, wie sein Text braucht; am Handy "Zuletzt gewählt" allein
   in der ersten Zeile, darunter die Ansichten nebeneinander, Symbol über dem Text wie in der Übersicht (vorher liefen die Texte ineinander) */
.ag-home-sub > .ag-seg { grid-auto-columns: minmax(max-content, 1fr); }
.ag-home-sub > .ag-seg > button { padding: 0 8px; }
:host([narrow]) #ag-view .ag-home-sub > .ag-seg { display: grid; grid-auto-flow: row; grid-auto-columns: auto; grid-template-columns: repeat(3, minmax(0, 1fr)); }
:host([narrow]) #ag-view .ag-home-sub > .ag-seg:has(> button:nth-of-type(5)) { grid-template-columns: repeat(4, minmax(0, 1fr)); }
:host([narrow]) .ag-home-sub > .ag-seg > button { flex-direction: column; gap: 3px; min-height: 52px; padding: 6px 2px 5px; font-size: 13px; line-height: 1.15; }
:host([narrow]) .ag-home-sub > .ag-seg > button[data-value="last"] { grid-column: 1 / -1; flex-direction: row; gap: 6px; min-height: 40px; }
/* Protokoll (1.13.0): zwei Reiter "Alarme" und "Alle Ereignisse" unter Zeitraum und Anlage (fest wie diese), je eine Liste */
.ag-log-fields { display: flex; flex-direction: column; gap: 10px; }
.ag-log-pane[hidden] { display: none; }
.ag-log-hint { margin: 2px 2px 12px; }
.ag-log-more { display: flex; margin: 12px auto 4px; }
/* Löschen eines Alarms: unten in der geöffneten Karte, rechts, in der Farbe einer Aktion, die nicht zurückzunehmen ist */
.ag-inc { position: relative; }
.ag-unread-dot { display: inline-block; width: 14px; height: 14px; margin-right: 9px; vertical-align: -1px; border-radius: 50%; background: var(--ag-error); animation: ag-unread-pulse 2.4s ease-in-out infinite; }
@keyframes ag-unread-pulse { 0%, 100% { transform: scale(1); box-shadow: 0 0 0 0 color-mix(in srgb, var(--ag-error) 55%, transparent) } 50% { transform: scale(1.18); box-shadow: 0 0 0 7px transparent } }
@media (prefers-reduced-motion: reduce) { .ag-unread-dot { animation: none; } }
/* "Als gelesen/ungelesen markieren" und "Alarm löschen" stehen immer auf gleicher Höhe nebeneinander (Wunsch des Nutzers); auf dem Handy teilen sie sich die Breite, der Text darf umbrechen */
/* 1.155.0 (Meldung des Nutzers 2026-12-05): nie Text auf drei Zeilen in einem Knopf; die Knöpfe brechen um und teilen sich die Breite, Text in einer Zeile */
/* Handy (1.156.2, Wünsche des Nutzers 2026-12-06): zwei gleich breite Spalten, "Löschen" nur so breit wie eine Spalte; bei drei Knöpfen steht es
   links unter "Gelesen" (Reihenfolge im Quelltext), bei zwei (Alarm) daneben */
:host([narrow]) .ag-inc-foot { display: grid; grid-template-columns: 1fr 1fr; }
:host([narrow]) .ag-inc-foot > .ag-btn { min-width: 0; justify-content: center; white-space: nowrap; padding-inline: 10px; }
.ag-inc-foot { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 8px; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--ag-divider); }
.ag-inc-del { color: var(--ag-error); border-color: color-mix(in srgb, var(--ag-error) 45%, var(--ag-divider)); }
.ag-inc-del:hover { background: var(--ag-error-soft); }
:host(:not([narrow])) .ag-tabs > button > svg { flex: none; }
/* Hauptnavigation (1.122.0, Wunsch des Nutzers 2026-12-03): höher als jede andere Reiterleiste, das Symbol über dem Text, damit sie sich als
   Hauptschalter von den Leisten darunter abhebt. Am Handy stand das Symbol schon oben; dort ist sie nur höher, mit grösserem Symbol. */
/* Schriftgrösse der Hauptreiter, gross im Inhalt und angedockt in der Leiste dieselbe (2.31.0) */
:host { --ag-tabfs: 14px; }
:host([narrow]) { --ag-tabfs: 13px; }
:host(:not([narrow])) .ag-tabs > button { flex-direction: column; gap: 4px; min-height: 62px; padding: 6px 26px; font-size: var(--ag-tabfs); }
:host(:not([narrow])) .ag-tabs > button > svg { width: 24px; height: 24px; }
:host([narrow]) .ag-tabs > button { min-height: 66px; gap: 4px; font-size: var(--ag-tabfs); }
:host([narrow]) .ag-tabs > button > svg { width: 26px; height: 26px; }
/* Ladeanzeige in Sensoransicht und Protokoll (1.13.2): dieselbe wie im ganzen Panel (.ag-ld), mitten in der Grafik und etwas kleiner.
   Mit alten Daten bleiben Kennzahlen, Grafik und Liste gedimmt stehen; beim ersten Laden steht sie in einer leeren Fläche. */
.ag-sv-chart { position: relative; }
.ag-sv-chart > .ag-ld, .ag-log-wait > .ag-ld { top: 50%; transform: scale(.78); }
.ag-sv-wait { min-height: 200px; }
:host([narrow]) .ag-sv-wait { min-height: 170px; }
.ag-sv[data-busy] .ag-sv-kpis, .ag-sv[data-busy] .ag-sv-chart > :not(.ag-ld), .ag-sv[data-busy] .ag-sv-legend, .ag-sv[data-busy] .ag-sv-list > * { opacity: .28; pointer-events: none; }
.ag-log-wait { position: relative; min-height: 240px; }
/* Zweite Zeile der Reiter (Konfiguration, Protokoll; 1.13.3): Symbol links vom Text, auf jedem Gerät. Auf dem Handy richten sich die
   Breiten nach dem Inhalt statt gleich breit zu sein: so haben vier Reiter mit Symbol auch auf schmalen Handys Platz. */
.ag-subs > button > svg { width: 16px; height: 16px; flex: none; }
:host([narrow]) .ag-subs { grid-auto-columns: auto; }
:host([narrow]) .ag-subs:not(:has(> button:nth-child(3))) { grid-auto-columns: minmax(0, 1fr); }
:host([narrow]) .ag-subs > button { gap: 3px; padding: 0 4px; font-size: 13px; }
:host([narrow]) .ag-subs > button > svg { width: 15px; height: 15px; }
/* Protokoll (1.132.1, Wunsch des Nutzers): die drei Reiter sind auch am Handy genau gleich breit, in der Flucht der Hauptreiter darüber */
:host([narrow]) .ag-log-seg { grid-auto-columns: minmax(0, 1fr); }
/* Feste Punkte des Ablaufs (1.14.0): "Anlage scharf geschaltet", "Alarm beginnt", "Alarm endet (quittiert)". Grösser und kräftiger als
   bisher, damit die drei Abschnitte auf einen Blick zu erkennen sind. Scharf ist rot (weich), der Alarm rot (voll), das Ende grün. */
.ag-wf-start { gap: 12px; padding: 6px 20px 0 calc(var(--wf-x) - 18px); font-size: 16px; font-weight: 600; }
.ag-wf-start .ag-mini { width: 36px; height: 36px; border-radius: 11px; }
.ag-wf-start .ag-mini.alarm { background: var(--ag-error); color: #fff; }
.ag-wf-start .ag-mini.arm { background-image: linear-gradient(var(--ag-error-soft), var(--ag-error-soft)); color: var(--ag-error); }
.ag-wf-armed { max-width: 820px; margin-bottom: 10px; }
/* Schrift (1.14.0): Die Grösse folgt nie mehr der Automatik des Browsers. Auf dem iPhone vergrösserte sie einzelne Textblöcke, sobald
   die Seite länger wurde (aufgeklappter Alarm): derselbe Hinweis war einmal klein, einmal gross. */
:host { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
/* Handy: Beschreibungen und Hinweise durchgängig in einer gut lesbaren Grösse (Vorgabe des Nutzers: die kleine war zu klein) */
:host([narrow]) .ag-small, :host([narrow]) .ag-hint, :host([narrow]) .ag-settx small, :host([narrow]) .ag-otx small, :host([narrow]) .ag-pmbanner small,
:host([narrow]) .ag-pmnote, :host([narrow]) .ag-kind small, :host([narrow]) .ag-sys-sub, :host([narrow]) .ag-nm small,
:host([narrow]) #ag-codes .ag-fld small, :host([narrow]) .ag-pv-note, :host([narrow]) .ag-wf-text small,
:host([narrow]) .ag-inc-text small, :host([narrow]) .ag-sv-ttl small, :host([narrow]) .ag-erow small, :host([narrow]) .ag-combo-item small,
:host([narrow]) .ag-dlg-body > p, :host([narrow]) .ag-lfacts { font-size: 14.5px; line-height: 1.35; }

/* Überwachung (1.48.0): Messwerte in der Sensortabelle sind ausgegraut (keine Zone, nie immer aktiv, keine Eingangsverzögerung), Regeln als Kapitel mit Ablauf */
.ag-box.dis { cursor: default; opacity: .35; background: color-mix(in srgb, var(--ag-text3) 14%, transparent); border-style: dashed; pointer-events: auto; }
.ag-table .ag-toggle:disabled { opacity: .35; cursor: default; }
.ag-measure { font-size: 28px; font-weight: 500; font-variant-numeric: tabular-nums; margin-top: 4px; }
.ag-mon-intro { display: flex; align-items: flex-start; gap: 16px; margin: 4px 0 18px; max-width: 820px; }
.ag-mon-intro .ag-chap-t { margin-top: 0; }
.ag-mon-rule { max-width: 820px; margin: 0 0 22px; padding: 16px 16px 12px; border: 1px solid var(--ag-divider); border-radius: 18px; background: var(--ag-card); box-shadow: 0 1px 3px rgba(0,0,0,.06); }
.ag-mon-rule .ag-wf-line { --wf-x: 18px; }
.ag-mon-head { padding-bottom: 8px; border-bottom: 1px solid var(--ag-divider); margin-bottom: 10px; }
:host([narrow]) .ag-mon-rule { padding: 12px 10px 8px; }
.ag-mon-rule.dim .ag-wf-line, .ag-mon-rule.dim .ag-mon-head > :not(.ag-toggle):not(.ag-wf-btns) { opacity: .55; }
.ag-mon-head { display: flex; align-items: center; gap: 12px; margin-bottom: 8px; }
/* Symbol vor dem Schalter wie in allen Zeilen (1.90.0) */
.ag-mon-head > .ag-oav { order: -2; }
.ag-mon-head .ag-settx { flex: 1; min-width: 0; }
.ag-mon-head .ag-chap-t { margin: 0 0 2px; font-size: 17px; }
.ag-mon-head small { display: block; color: var(--ag-text2); overflow-wrap: anywhere; }
.ag-mon-rule .ag-wf-line + .ag-wf-line { margin-top: 14px; }
.ag-valnum { width: 96px; min-width: 0; flex: 0 0 auto; }
.ag-num .ag-unit { min-width: 0; width: auto; margin-left: 6px; }
#ag-mon .ag-num select.ag-unit { width: 9.5em; flex: none; } /* Einheit der Dauer und der Wiederholung gleich gross (2.8.1) */
.ag-rpills { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
:host([narrow]) .ag-mon-intro { flex-direction: column; align-items: stretch; }
:host([narrow]) .ag-mon-intro .ag-btn { align-self: flex-start; }
:host([narrow]) .ag-mon-head { flex-wrap: wrap; }
:host([narrow]) .ag-mon-head .ag-settx { flex: 1 1 0; }
:host([narrow]) .ag-mon-head .ag-wf-btns { flex: 0 0 100%; justify-content: flex-end; margin-top: 4px; } /* Knöpfe wie bei den Schritten (Kreis, 44 px, Abstand 14 px) */
:host([narrow]) .ag-valnum { flex: 1 1 90px; }
.ag-ph { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.ag-phpill { border: 1px solid var(--ag-divider); background: var(--ag-card); color: var(--ag-primary); border-radius: 999px; min-height: 30px; padding: 0 12px; font: inherit; font-size: 13px; cursor: pointer; }
.ag-phpill:hover, .ag-phpill:focus-visible { background: var(--ag-primary-soft); border-color: var(--ag-primary); }
:host([narrow]) .ag-phpill { min-height: 36px; }
.ag-mon-fold { transform: rotate(90deg); transition: transform .15s ease; margin-left: 4px; flex: none; }
.ag-mon-fold:not(.open) { transform: rotate(0deg); }
.ag-mon-rule.folded .ag-mon-head { border-bottom: 0; margin-bottom: 0; padding-bottom: 0; }
.ag-mon-tools { max-width: 820px; margin: 0 0 12px; }
@media (prefers-reduced-motion: reduce) { .ag-mon-fold { transition: none; } }
/* Liste der Sicherungen: rollt für sich ab zehn Zeilen (Zeile 52 px, Kopf 46 px), der Kopf bleibt stehen */
/* Liste der Sicherungen im Popup: das Popup scrollt, der Tabellenkopf bleibt oben stehen */
.ag-bkwrap { overflow: visible; }
.ag-bkwrap .ag-table th { position: sticky; top: calc(var(--ag-pophead, 22px) - 22px); z-index: 2; background: var(--ag-card); height: 46px; box-shadow: 0 1px 0 var(--ag-divider); }
/* Ecken der Tabellen in Fenstern (1.73.0, Wunsch des Nutzers 2026-11-20): die klebende Kopfzeile deckte mit ihren eckigen Ecken den runden Rand der Karte
   (18 px, innen 17 px) zu; sie bekommt dieselben runden Ecken wie die Karte */
.ag-bkwrap .ag-table tr:first-child th:first-child { border-top-left-radius: 17px; }
.ag-bkwrap .ag-table tr:first-child th:last-child { border-top-right-radius: 17px; }
.ag-bkwrap .ag-table td { height: 52px; }
.ag-bkwrap .ag-sortbtn { padding: 14px; }
.ag-rtempty { display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 34px 18px; text-align: center; } .ag-rtfoot { margin: 0 4px; }
/* Suchfeld (und Filter) über den Listen der Fenster Routinen, Eigene Töne, Sicherungen (1.60.0) */
.ag-pop-tools { margin: 0; flex-wrap: nowrap; }
/* Kopf der Fenster mit Liste (Routinen, Eigene Töne, Sicherungen; 1.63.0, Wunsch des Nutzers): Titel und Suchfeld kleben beim Scrollen oben, die Liste
   läuft darunter durch. Der Kopf reicht bis an die Ränder des Fensters (gleicher Hintergrund), das X liegt darüber. Der Abstand vom Suchfeld zur
   Liste ist immer der untere Rand des Kopfs (14 px), gescrollt wie ungescrollt: der Abstand des Fensters zum nächsten Element wird aufgehoben. */
.ag-dlg-body > .ag-pop-head { position: sticky; top: -22px; z-index: 3; display: flex; flex-direction: column; gap: 14px; margin: -22px -22px 0; padding: 22px 22px 14px; background: var(--ag-card); }
.ag-dlg-body > .ag-pop-head + * { margin-top: -14px; }
.ag-pop-head > h3 { margin: 0; padding-right: 54px; min-height: 42px; display: flex; align-items: center; }
.ag-dlg .ag-pop-head > h3 { font-size: 21px; font-weight: 400; }
/* Titel mit dem Symbol des Kapitels (1.66.2, Wunsch des Nutzers 2026-11-19): getönte Kachel wie in der Zeile, etwas grösser */
h3.ag-ttl { display: flex; align-items: center; gap: 12px; }
h3.ag-ttl > span:last-child { min-width: 0; overflow-wrap: anywhere; }
h3.ag-ttl .ag-ttl-sub { display: block; margin-top: 2px; font-size: 14px; font-weight: 400; color: var(--ag-text2); }
.ag-ttl-av { --ag-tile: 42px; border-radius: 12px; }
:host([narrow]) .ag-ttl-av { --ag-tile: 38px; }
.ag-rtrows > .ag-codes, .ag-pop-tools + .ag-codes { margin-top: 0; }
.ag-pop-tools[hidden] { display: none; }
.ag-dlg-body .ag-pop-tools .list-search { flex: 1 1 0; min-width: 0; }
.ag-pop-tools .ag-chip { flex: none; -webkit-tap-highlight-color: transparent; }
/* Handy: das Suchfeld über die ganze Breite, der Filter darunter (nie breiter als das Fenster) */
:host([narrow]) .ag-dlg-body .ag-pop-tools { flex-wrap: wrap; }
:host([narrow]) .ag-dlg-body .ag-pop-tools .list-search { flex: 1 1 100%; }
.ag-popempty { padding: 22px 18px; text-align: center; justify-content: center; }
.ag-rtrows { display: flex; flex-direction: column; }
/* Die Zeilen der Töne stehen in einem eigenen Behälter (nur sie werden beim Suchen neu gezeichnet): der Strich zur Zeile danach bleibt */
.ag-csrows { display: contents; }
.ag-csrows:not(:last-child) > .ag-setrow:last-child { border-bottom: 1px solid var(--ag-divider); }
/* Zusammenfassung links, Knöpfe rechts (Routinen, Eigene Töne). Reicht der Platz nicht, rutschen die Knöpfe in eine eigene Zeile darunter; der Text
   behält immer Platz für ein paar Wörter. Bis 1.62.0 stand alles in einer Zeile, auf dem Handy schrumpfte der Text auf die Breite 0 und lief Wort für
   Wort unter die Knöpfe (Bildschirmfotos des Nutzers, 2026-11-17). Auf dem Handy stehen die Knöpfe immer unter dem Text und teilen sich die Breite. */
.ag-rtsum { align-items: center; flex-wrap: wrap; row-gap: 12px; }
.ag-rtsum .ag-settx { flex: 1 1 12em; min-width: 0; }
.ag-rtsum .ag-btnrow { margin-left: auto; }
:host([narrow]) .ag-langrow > select { min-width: calc(50% - 4px); } /* mindestens so breit wie "Umbenennen" und "Akzentfarbe ändern" daneben */
/* Fenster der eigenen Töne: auf dem Handy stehen die Knöpfe unter dem Namen (wie bei den Routinen), damit der Name Platz hat */
:host([narrow]) .ag-cs-pop .ag-csrow { flex-wrap: wrap; }
:host([narrow]) .ag-cs-pop .ag-csrow .ag-settx { flex: 1 1 0; min-width: 0; }
:host([narrow]) .ag-cs-pop .ag-csrow .ag-btnrow { flex: 0 0 100%; justify-content: flex-end; margin-top: 2px; }
/* Knöpfe der Töne in Kreisen wie bei Routinen (seit 1.66.1, Wunsch des Nutzers 2026-11-19); auf dem Handy in einer eigenen Zeile darunter */
.ag-csbtns { justify-content: flex-end; gap: 8px; }
:host([narrow]) .ag-cs-pop .ag-csrow .ag-csbtns { flex: 0 0 100%; justify-content: flex-end; gap: 14px; margin-top: 2px; }
.ag-bklast { align-items: center; } .ag-bklast-tx { flex: 1; min-width: 0; } .ag-bklast-tx b { font-weight: 500; } .ag-bklast-v { color: var(--ag-text2); font-size: 13px; }
.ag-bktable td.ag-bkdate { display: table-cell; font-size: 13px; white-space: nowrap; }
.ag-bksize { font-variant-numeric: tabular-nums; }
.ag-bktable td.ag-bksizecol { white-space: nowrap; font-size: 13px; }
.ag-bktable .ag-bkname { display: inline; }
.ag-bktable .ag-bkauto-tag { margin-left: 0; }
.ag-bktable .ag-bkname + .ag-bkauto-tag { margin-left: 8px; }
.ag-mon-rule.coloured { background: radial-gradient(130% 170px at 0% 0%, color-mix(in srgb, var(--mc) 38%, var(--ag-card)) 0%, var(--ag-card) 100%); border-color: color-mix(in srgb, var(--mc) 45%, var(--ag-divider)); }
.ag-swatches { display: flex; flex-wrap: wrap; gap: 10px; }
.ag-swatch { width: 36px; height: 36px; border-radius: 50%; border: 2px solid var(--ag-divider); background: var(--sw, var(--ag-card)); color: #fff; display: grid; place-items: center; cursor: pointer; padding: 0; }
.ag-swatch:not([style]) { background: var(--ag-card); color: var(--ag-text2); background-image: linear-gradient(135deg, transparent 46%, var(--ag-text3) 46%, var(--ag-text3) 54%, transparent 54%); }
.ag-swatch.on { border-color: var(--ag-text); box-shadow: 0 0 0 2px var(--ag-card) inset; }
.ag-swatch:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: 2px; }
:host([narrow]) .ag-swatch { width: 42px; height: 42px; }
.ag-push { border: 1px solid var(--ag-divider); border-radius: 16px; padding: 10px 14px 12px; background: var(--ag-subtle); display: flex; flex-direction: column; gap: 2px; max-width: 420px; }
.ag-push.crit { border-color: color-mix(in srgb, var(--ag-error) 50%, var(--ag-divider)); }
.ag-push-h { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--ag-text2); margin-bottom: 4px; }
.ag-push-ic { display: grid; place-items: center; width: 20px; height: 20px; border-radius: 6px; background: var(--ag-error-soft); color: var(--ag-error); }
.ag-push-t { margin-left: auto; }
.ag-push b { font-weight: 600; overflow-wrap: anywhere; }
.ag-push div[data-prev-body] { overflow-wrap: anywhere; font-size: 14px; }
:host([narrow]) .ag-bktable td, :host([narrow]) .ag-bktable th { padding-left: 6px; padding-right: 6px; }
:host([narrow]) .ag-bktable td.ag-bkdate { white-space: normal; font-size: 12px; min-width: 0; }
:host([narrow]) .ag-bkwrap .ag-sortbtn { padding: 14px 6px; font-size: 10.5px; letter-spacing: 0; }
:host([narrow]) .ag-bkwrap .ag-table th { top: calc(var(--ag-pophead, 22px) - 22px); }
/* Knöpfe der Backups in Kreisen wie überall (seit 1.66.1, Wunsch des Nutzers 2026-11-19). Handy wie die Liste der HealthCheck-Dienste: je
   Backup Name (mit den Anlagen) und Datum oben, die Knöpfe in einer eigenen Zeile darunter; die Zeilen werden Flex-Zeilen, der Kopf klebt
   als ganze erste Zeile (eine Zelle einer Flex-Zeile kann nicht kleben) */
.ag-bkbtns { justify-content: flex-end; gap: 8px; }
.ag-bktable td.ag-acts { padding-right: 12px; }
:host([narrow]) .ag-bktable, :host([narrow]) .ag-bktable tbody { display: block; width: 100%; }
:host([narrow]) .ag-bktable tr { display: flex; flex-wrap: wrap; align-items: center; }
:host([narrow]) .ag-bkwrap .ag-bktable tr:first-child { position: sticky; top: calc(var(--ag-pophead, 22px) - 22px); z-index: 2; background: var(--ag-card); box-shadow: 0 1px 0 var(--ag-divider); }
:host([narrow]) .ag-bkwrap .ag-bktable tr:first-child, :host([narrow]) .ag-hc-pop .ag-hctable tr:first-child { border-radius: 17px 17px 0 0; }
:host([narrow]) .ag-bkwrap .ag-bktable tr:first-child th, :host([narrow]) .ag-hc-pop .ag-hctable tr:first-child th { background: transparent; border-radius: inherit; }
:host([narrow]) .ag-bkwrap .ag-bktable tr:first-child th { position: static; box-shadow: none; }
:host([narrow]) .ag-bktable th:first-child, :host([narrow]) .ag-bktable tr[data-bk] > td:first-child { flex: 1 1 0; min-width: 0; }
:host([narrow]) .ag-bktable th:nth-child(2), :host([narrow]) .ag-bktable td.ag-bkdate { flex: 0 0 112px; }
:host([narrow]) .ag-bktable th.ag-bksizecol, :host([narrow]) .ag-bktable td.ag-bksizecol { flex: 0 0 66px; text-align: right; }
:host([narrow]) .ag-bktable th.ag-bksizecol .ag-sortbtn { justify-content: flex-end; }
:host([narrow]) .ag-bktable td.ag-bksizecol { padding: 12px 12px 6px 0; font-size: 12px; }
:host([narrow]) .ag-bktable th:last-child { display: none; }
:host([narrow]) .ag-bktable td { height: auto; border-bottom: 0; }
:host([narrow]) .ag-bktable tr[data-bk] > td:first-child { padding: 12px 6px 6px 12px; }
:host([narrow]) .ag-bktable td.ag-bkdate { padding: 12px 6px 6px 6px; }
:host([narrow]) .ag-bktable td.ag-acts { flex: 0 0 100%; width: auto; padding: 0 12px 12px; border-bottom: 1px solid var(--ag-divider); }
:host([narrow]) .ag-bktable tr:last-child td.ag-acts { border-bottom: 0; }
:host([narrow]) .ag-bkbtns { width: 100%; justify-content: flex-end; gap: 14px; margin-top: 0; }
.ag-bksys-m { display: none; }
:host([narrow]) .ag-bktable .ag-bksys { display: none; }
:host([narrow]) .ag-bktable .ag-bksys-m { display: block; font-size: 12px; margin-top: 2px; overflow-wrap: anywhere; }
/* Fenster "Codes pro Person" (1.63.0): Tabelle wie die Sicherungen; seit 1.66.1 ohne Spalte "Code" (gespeichert ist nur ein Hash), Knöpfe rund */
.ag-codewrap { overflow: clip; } /* der Tabellenkopf folgt den runden Ecken der Karte; clip statt hidden: hidden machte die Karte zum Rollbereich, der Kopf klebte nie (S2-6) */
.ag-codetable th { padding: 0; height: 46px; position: sticky; top: calc(var(--ag-pophead, 22px) - 22px); z-index: 2; background: var(--ag-card); box-shadow: 0 1px 0 var(--ag-divider); }
.ag-codetable td { height: 52px; }
.ag-codetable .ag-sortbtn { padding: 14px; }
.ag-codetable .ag-codename b { font-weight: 500; overflow-wrap: anywhere; }
.ag-codetable .ag-codeuser { overflow-wrap: anywhere; }
.ag-codetable th.ag-codeacts { width: 1%; }
.ag-codetable td.ag-acts { padding-right: 12px; }
.ag-codebtns { justify-content: flex-end; gap: 8px; }
:host([narrow]) .ag-codetable td { padding-left: 6px; padding-right: 6px; }
:host([narrow]) .ag-codetable td:first-child { padding-left: 12px; }
:host([narrow]) .ag-codetable th { padding: 0; }
:host([narrow]) .ag-codetable .ag-sortbtn { padding: 14px 6px; font-size: 10.5px; letter-spacing: 0; }
:host([narrow]) .ag-codetable th:first-child .ag-sortbtn { padding-left: 12px; }
:host([narrow]) .ag-codebtns { width: auto; gap: 8px; margin-top: 0; }
:host([narrow]) .ag-mon-head { position: relative; }
:host([narrow]) .ag-mon-head .ag-mon-fold { position: absolute; top: 2px; right: 0; }
:host([narrow]) .ag-mon-head .ag-settx { padding-right: 34px; }
/* 1.58.0: dezenter Hinweis "noch nicht gespeichert" (ein orange Punkt bedeutet immer: ungespeicherte Änderung). In Zeilen (Routinen) und im
   Editor eines Schritts (hochgeladener Ton); verschwindet mit dem Speichern. */
.ag-unsaved { display: flex !important; align-items: center; gap: 7px; color: var(--ag-warning-text) !important; }
.ag-unsaved::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--ag-warning); flex: none; }
.ag-unsaved-note { font-size: 12.5px; margin-top: 8px; }
:host([narrow]) .ag-unsaved-note { font-size: 14.5px; }
.ag-rtsum .ag-btnrow { flex-wrap: wrap; justify-content: flex-end; }
/* Aktions-Gruppe (1.59.0, Variante B des Mockups): ein Rahmen mit Kopfzeile in der Farbe der Liste, in der die Gruppe steht (--z: beim
   Alarm rot, beim Scharfschalten hellrot, bei den Verzögerungen orange, nach dem Quittieren und beim Deaktivieren grün); darin die
   Schritte als die Karten, die es überall gibt. Die Gruppe ist selbst ein Schritt ihrer Liste (.ag-wf-step: Ziehen, Stelle). */
.ag-wf-line .ag-wf-step.ag-wf-group { display: block; padding: 0; border: 2px solid color-mix(in srgb, var(--z) 62%, var(--ag-card)); border-radius: 20px; background: color-mix(in srgb, var(--z) 5%, var(--ag-card)); }
.ag-wf-ghead { display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-radius: 18px 18px 0 0; background: color-mix(in srgb, var(--z) 16%, var(--ag-card)); }
.ag-wf-gtitle { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; }
.ag-wf-gtitle .ag-waitpill { margin-top: 0; }
.ag-wf-gpill { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; min-height: 30px; padding: 2px 12px; border-radius: 999px; background: color-mix(in srgb, var(--z) 78%, #000); color: #fff; font-weight: 600; font-size: 14px; }
.ag-wf-gpill > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ag-wf-gpill svg { flex: none; }
/* Wie die Gruppe wiederholt ("Wiederholen bis deaktiviert", "4 Durchläufe"): etwas grösser und fett, damit es auffällt (Wunsch des Nutzers, 1.62.1) */
.ag-wf-gsum { font-weight: 700; font-size: 16px; color: color-mix(in srgb, var(--z) 55%, var(--ag-text)); }
.ag-wf-line.ag-wf-glist { max-width: none; padding: 2px 12px 10px; --wf-x: 30px; }
.ag-wf-glist .ag-wf-add:disabled { opacity: .35; cursor: default; }
.ag-grp-intro { margin-bottom: 4px; }
:host([narrow]) .ag-wf-ghead { flex-wrap: wrap; }
:host([narrow]) .ag-wf-line.ag-wf-glist { padding: 2px 8px 8px; --wf-x: 26px; }
/* Die Aktionen einer Gruppe wiederholen sich (1.62.0, Wunsch des Nutzers: dezent zeigen): links läuft eine gestrichelte Linie von der
   letzten Aktion zurück zur ersten, mit einer Pfeilspitze auf die erste. Nur Zierde, kein Ziel für Zeiger oder Tastatur. */
.ag-wf-line.ag-wf-glist { position: relative; }
.ag-wf-line.ag-wf-glist.loop { padding-left: 28px; }
.ag-wf-loop { position: absolute; left: 9px; top: 74px; bottom: 82px; width: 13px; border: 2px dashed color-mix(in srgb, var(--z) 70%, var(--ag-card)); border-right: 0; border-radius: 12px 0 0 12px; pointer-events: none; }
.ag-wf-loop::after { content: ""; position: absolute; left: 100%; top: -6.5px; border: 5.5px solid transparent; border-left: 8px solid color-mix(in srgb, var(--z) 80%, var(--ag-card)); border-right: 0; }
:host([narrow]) .ag-wf-line.ag-wf-glist.loop { padding-left: 24px; }
:host([narrow]) .ag-wf-loop { left: 6px; }
/* 1.58.0: unsichtbarer Platzhalter, der seinen Platz behält (Reiterzeile der Aktionen springt beim Wechsel auf "Überwachung" nicht) */
/* Selbsttest (1.65.0): Zeile der Statuskachel, Fenster mit den Befunden (je Befund eine aufklappbare Karte mit Hilfe), Zeile im Reiter Benachrichtigungen */
.ag-st-row { padding-left: 2px; padding-right: 2px; }
/* Untere Zeile der Statuskachel mit HealthCheck-Diensten (1.68.0): zwei gleich breite Hälften in derselben Höhe, getrennt durch eine Linie */
.ag-row.ag-split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 0; padding: 0; }
.ag-split > .ag-half { border-bottom: 0; padding: 10px 6px 10px 2px; gap: 8px; }
.ag-split > .ag-half + .ag-half { border-left: 1px solid var(--ag-divider); padding-left: 10px; }
.ag-half .ag-grow { overflow: hidden; }
.ag-half-t { display: block; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ag-half small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ag-half .ag-cbtn { flex: none; }
/* Handy: die halbe Breite reicht nicht für Pfeil und "HealthCheck"; die ganze Hälfte ist der Knopf */
:host([narrow]) .ag-half .ag-cbtn { display: none; }
.ag-status.ok > .ag-rows { margin-top: 12px; }
.ag-st-meta { margin-top: -8px; }
.ag-st-list { display: flex; flex-direction: column; gap: 10px; padding-top: 4px; }
.ag-st-group { display: flex; align-items: center; gap: 8px; margin: 8px 2px 0; font-weight: 600; font-size: 14px; color: var(--ag-text2); }
.ag-st-ok { display: flex; align-items: center; gap: 12px; padding: 14px; }
.ag-st-item { padding: 0; overflow: hidden; border-left: 4px solid var(--ag-warning); }
.ag-st-item.err { border-left-color: var(--ag-error); }
.ag-st-head { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 14px; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.ag-st-head:hover { background: var(--ag-hover); }
.ag-st-head b { font-weight: 600; overflow-wrap: anywhere; }
.ag-st-chev { display: grid; place-items: center; color: var(--ag-text2); transition: transform .15s; }
.ag-st-chev.open { transform: rotate(90deg); }
.ag-st-body { padding: 0 14px 14px 54px; display: flex; flex-direction: column; gap: 12px; font-size: 13.5px; }
.ag-st-body p { margin: 0; line-height: 1.45; overflow-wrap: anywhere; }
.ag-st-sect { font-weight: 600; font-size: 12px; text-transform: uppercase; letter-spacing: .04em; color: var(--ag-text2); margin-bottom: 4px; }
.ag-st-ul { margin: 0; padding-left: 20px; line-height: 1.45; display: flex; flex-direction: column; gap: 3px; }
.ag-st-places { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 4px; }
.ag-st-places li { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 6px 10px; border-radius: 10px; background: var(--ag-subtle); }
.ag-st-places li > span { min-width: 0; overflow-wrap: anywhere; }
.ag-st-go { flex: none; }
.ag-st-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-top: 10px; border-top: 1px solid var(--ag-divider); }
.ag-st-about { margin-top: 6px; padding: 12px 14px; border-radius: 14px; background: var(--ag-subtle); font-size: 13.5px; }
.ag-st-about > summary { display: flex; align-items: center; gap: 8px; cursor: pointer; font-weight: 600; list-style: none; }
.ag-st-about > summary::-webkit-details-marker { display: none; }
.ag-st-about[open] > summary { margin-bottom: 8px; }
.ag-st-about p { margin: 8px 0 0; }
/* Backup: "Was ist im Backup?" über der Karte, sonst wie beim Selbsttest */
.ag-bk-about { margin: 14px 0 4px; }
.ag-bk-sub { display: block; margin: 10px 0 4px; font-weight: 600; } /* Zwischentitel in "Was ist im Backup?" */
.ag-bk-sub:first-child { margin-top: 0; }
.ag-hc-about { margin-top: 14px; }
.ag-hc-about .ag-hc-exh { margin: 10px 0 4px; font-weight: 500; }
.ag-hc-about a { color: var(--ag-primary); }
:host([narrow]) .ag-st-body { padding-left: 14px; }
:host([narrow]) .ag-st-foot { flex-direction: column; align-items: stretch; }
/* Kapitel HealthCheck (1.65.0): Selbsttest, Abstand, Zeile der Lebenszeichen wie Töne und Codes */
.ag-st-av.ok { background: var(--ag-success-soft); color: var(--ag-success); }
.ag-st-av.warn { background: var(--ag-warning-soft); color: var(--ag-warning-text); }
.ag-st-av.err { background: var(--ag-error-soft); color: var(--ag-error); }
.ag-sthours { flex-wrap: wrap; row-gap: 10px; }
/* Abstände des Selbsttests (seit 1.67.0, Wunsch des Nutzers 2026-11-19): auf Computer und Handy untereinander unter dem Text, je Zahl und Einheit */
.ag-sthours .ag-settx { flex: 1 1 100%; min-width: 0; }
/* Mit Symbol (1.90.0): Kachel links, Text und Felder in der zweiten Spalte untereinander */
.ag-sthours:has(> .ag-oav) { display: grid; grid-template-columns: var(--ag-tile) minmax(0, 1fr); column-gap: 12px; }
.ag-sthours:has(> .ag-oav) > :not(.ag-oav) { grid-column: 2; }
/* Auf dem Handy stehen die Felder wie in den übrigen Zeilen ab dem linken Rand unter dem Text: neben der Kachel wäre die Spalte zu schmal, die
   Einheit rutschte unter das Feld */
:host([narrow]) .ag-sthours:has(> .ag-oav) > .ag-sthfs { grid-column: 1 / -1; }
.ag-sthours .ag-num { flex-wrap: wrap; min-width: 0; row-gap: 6px; }
.ag-sthours .ag-num .ag-unit { margin-left: 0; min-width: 9em; max-width: 100%; }
:host([narrow]) .ag-sthours .ag-num .ag-unit { min-width: 0; }
/* Sehr schmal (320 px): die Einheit rückt unter das Feld, nie aus der Karte */
.ag-sthf-ic { display: inline-flex; } /* nur das Symbol, nicht die Schrift (1.73.0): "Scharf" rot und "Nicht scharf" grün wie auf der Karte der Anlage */
.ag-sthf-ic.armed { color: var(--ag-error); }
.ag-sthf-ic.disarmed { color: var(--ag-success); }
.ag-sthfs { margin-left: 0; display: grid; grid-template-columns: max-content minmax(0, auto); justify-content: start; align-items: center; gap: 10px 16px; }
.ag-sthf { display: contents; }
/* Liste der Lebenszeichen: Tabelle wie die Backups; die URL steht ganz da und bricht an jeder Stelle um (sie hat keine Leerzeichen) */
.ag-settx > .ag-accname { display: flex; align-items: center; gap: 14px; padding-left: 4px; }
.ag-accname .ag-accdot { width: 18px; height: 18px; }
/* Punkt wie am Logo des Assistenten: heller Rand und ein Schimmer in der Farbe */
.ag-accdot-ring { box-shadow: 0 0 0 2px var(--ag-card), 0 0 0 3px var(--ag-divider); }
.ag-acc-pop .ag-acc { margin: 6px 0 4px; }
/* Vorschau im Fenster der Akzentfarbe: --ag-primary wird am Kasten gesetzt, die Bausteine nutzen es wie im Panel */
.ag-accprev { margin-top: 14px; border: 1px dashed var(--ag-divider); border-radius: 16px; padding: 12px 14px 14px; background: color-mix(in srgb, var(--ag-bg) 60%, transparent); }
.ag-accprev-t { font-size: 12.5px; margin-bottom: 10px; }
.ag-accprev-body { display: flex; flex-direction: column; gap: 12px; }
.ag-accprev-row { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; }
.ag-accprev-seg { align-self: flex-start; }
.ag-accprev-round, .ag-accprev-chk, .ag-accprev-tag { cursor: pointer; font: inherit; padding: 0; }
.ag-accprev .ag-btn:active { transform: scale(.97); }
.ag-accprev-round { background: transparent; width: 34px; height: 34px; border-radius: 50%; border: 1px solid var(--ag-divider); display: grid; place-items: center; color: var(--ag-primary); }
.ag-accprev-chk { width: 22px; height: 22px; border-radius: 6px; border: 2px solid var(--ag-divider); background: transparent; color: #fff; display: grid; place-items: center; box-sizing: border-box; }
.ag-accprev-chk.on { border-color: var(--ag-primary); background: var(--ag-primary); }
.ag-accprev-tag { font-size: 12.5px; padding: 3px 10px; border-radius: 999px; border: 0; color: var(--ag-text2); background: transparent; box-shadow: inset 0 0 0 1px var(--ag-divider); }
.ag-accprev-tag.on { color: var(--ag-primary); background: var(--ag-primary-soft); box-shadow: none; }
.ag-accprev-link { color: var(--ag-primary); font-weight: 500; text-decoration: underline; text-underline-offset: 3px; }
.ag-accprev-range { flex: 1 1 80px; min-width: 80px; height: 28px; margin: 0; background: transparent; -webkit-appearance: none; appearance: none; cursor: pointer; touch-action: pan-y; }
.ag-accprev-range::-webkit-slider-runnable-track { height: 8px; border-radius: 999px; background: linear-gradient(to right, var(--ag-primary) var(--v, 50%), var(--ag-primary-soft) var(--v, 50%)); }
.ag-accprev-range::-moz-range-track { height: 8px; border-radius: 999px; background: linear-gradient(to right, var(--ag-primary) var(--v, 50%), var(--ag-primary-soft) var(--v, 50%)); }
.ag-accprev-range::-webkit-slider-thumb { -webkit-appearance: none; width: 22px; height: 22px; margin-top: -7px; border-radius: 50%; background: #fff; border: 0; box-shadow: 0 1px 4px rgba(0,0,0,.4); }
.ag-accprev-range::-moz-range-thumb { width: 22px; height: 22px; border-radius: 50%; background: #fff; border: 0; box-shadow: 0 1px 4px rgba(0,0,0,.4); }
.ag-acc { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
.ag-accbtn { display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 8px 12px; border: 1px solid var(--ag-divider); border-radius: 14px; background: var(--ag-card); color: var(--ag-text); font: inherit; text-align: left; cursor: pointer; }
.ag-accbtn:hover { background: var(--ag-hover); }
.ag-accbtn.on { border: 2px solid var(--ag-primary); font-weight: 600; padding: 7px 11px; }
.ag-accdot { flex: none; display: inline-block; width: 22px; height: 22px; border-radius: 50%; }
:host([narrow]) .ag-acc { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.ag-hcrow { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 10px 4px 6px; }
.ag-hccount { flex: none; white-space: nowrap; }
.ag-hctable td { vertical-align: middle; }
.ag-hc-pop .ag-hctable th, :host([narrow]) .ag-hc-pop .ag-hctable th { top: calc(var(--ag-pophead, 22px) - 22px); }
/* Desktop: feste Spalten; der Dienst bekommt den Rest, die URL darunter auf eine Zeile gekürzt (ganz im Tooltip und im Formular) */
.ag-hctable { table-layout: fixed; }
.ag-hctable th.ag-hclast { width: 96px; }
.ag-hctable th.ag-hcint { width: 110px; }
.ag-hctable th.ag-hcst { width: 180px; }
/* Seit 1.68.0 fünf Knöpfe ("Protokoll" zuerst): die Spalte hat Platz für alle in voller Grösse, sie schrumpfen nie */
.ag-hctable th.ag-hcacts { width: 284px; }
.ag-hctable td.ag-hcurl { min-width: 0; }
.ag-hcname { display: block; font-weight: 600; overflow-wrap: anywhere; }
/* Statt der URL der letzte erfolgreiche Aufruf (1.160.0, Wunsch des Nutzers 2026-12-06) */
.ag-hcok { display: block; font-size: 12px; margin-top: 2px; }
.ag-hcok .ag-nowrap { white-space: nowrap; } /* die Uhrzeit bricht nie mitten durch ("02:21:05 PM") */
.ag-hctable .ag-hcinfo { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; margin-top: 4px; font-size: 12px; }
.ag-hctable td.ag-hclast, .ag-hctable td.ag-hcint { white-space: nowrap; font-size: 13px; }
.ag-hctable td.ag-acts { padding-right: 12px; }
.ag-hcbtns { justify-content: flex-end; gap: 8px; }
.ag-hcbtns .ag-iconbtn { flex: none; }
.ag-hcbtns .ag-iconbtn:disabled { opacity: .3; cursor: default; }
.ag-hcstate { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; }
.ag-hcstate::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--ag-text3); flex: none; }
.ag-hcstate.ok::before { background: var(--ag-success); }
.ag-hcstate.warn::before { background: var(--ag-warning); }
.ag-hcstate.err { color: var(--ag-error); }
.ag-hcstate.err::before { background: var(--ag-error); }
/* Handy (seit 1.160.0, Wunsch des Nutzers 2026-12-06): Spalten "Dienst" (Name und letzter Erfolg) und "Status", sortierbar im klebenden Kopf, darunter eine
   eigene Zeile mit den runden Knöpfen. Die Zeilen der Tabelle werden dazu Flex-Zeilen. */
:host([narrow]) .ag-hctable, :host([narrow]) .ag-hctable tbody { display: block; width: 100%; }
:host([narrow]) .ag-hctable tr { display: flex; flex-wrap: wrap; align-items: center; }
/* Kopf: als Flex-Zeile kann die Zelle nicht kleben (ihr Block ist die Zeile), darum klebt die ganze erste Zeile */
:host([narrow]) .ag-hc-pop .ag-hctable tr:first-child { position: sticky; top: calc(var(--ag-pophead, 22px) - 22px); z-index: 2; background: var(--ag-card); box-shadow: 0 1px 0 var(--ag-divider); }
:host([narrow]) .ag-hc-pop .ag-hctable tr:first-child th { position: static; box-shadow: none; }
:host([narrow]) .ag-hctable th.ag-hcurl { flex: 1 1 0; min-width: 0; padding: 0; }
:host([narrow]) .ag-hctable th.ag-hcurl .ag-sortbtn { padding: 14px 12px; }
:host([narrow]) .ag-hctable th.ag-hcst { flex: 0 0 auto; width: auto; padding: 0; }
:host([narrow]) .ag-hctable th.ag-hcst .ag-sortbtn { padding: 14px 12px; justify-content: flex-end; }
:host([narrow]) .ag-hctable th.ag-hclast, :host([narrow]) .ag-hctable th.ag-hcint, :host([narrow]) .ag-hctable th.ag-hcacts,
:host([narrow]) .ag-hctable td.ag-hclast, :host([narrow]) .ag-hctable td.ag-hcint, :host([narrow]) .ag-hctable .ag-hcinfo { display: none; }
:host([narrow]) .ag-hctable td { height: auto; }
:host([narrow]) .ag-hctable td.ag-hcurl { flex: 1 1 0; min-width: 0; border-bottom: 0; padding: 12px 6px 6px 12px; }
:host([narrow]) .ag-hctable td.ag-hcst { flex: 0 1 auto; max-width: 48%; border-bottom: 0; padding: 12px 12px 6px 6px; text-align: right; }
:host([narrow]) .ag-hctable td.ag-hcst .ag-hcstate { justify-content: flex-end; font-size: 12px; }
:host([narrow]) .ag-hctable td.ag-acts { flex: 1 1 100%; width: auto; padding: 0 12px 12px; }
:host([narrow]) .ag-hctable tr:last-child td.ag-acts { border-bottom: 0; }
:host([narrow]) .ag-hcbtns { gap: 14px; margin-top: 0; }
/* Ab sechs Knöpfen gilt der kleinere Abstand, damit sie noch in die Zeile passen; sonst bricht sie um, nie über den Rand (1.73.0; "Alarm senden" gibt es seit 1.77.0 nicht mehr) */
:host([narrow]) .ag-hcbtns { flex-wrap: wrap; }
:host([narrow]) .ag-hcbtns:has(> :nth-child(6)) { gap: 6px; }
/* Formular eines Dienstes */
.ag-hcform { display: flex; flex-direction: column; gap: 16px; }
.ag-hcform > h3 { margin: 0; }
.ag-hcfield { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.ag-hclabel { font-weight: 600; font-size: 13.5px; }
.ag-hcfield > .ag-input { width: 100%; box-sizing: border-box; }
.ag-hcfield .ag-err { color: var(--ag-error); }
.ag-hcknown { margin-top: 4px; }
.ag-hcoffer { display: flex; align-items: center; gap: 4px 10px; flex-wrap: wrap; font-size: 13px; }
.ag-hcoffer:empty, [data-hcp="offer"]:empty { display: none; }
/* "Übernehmen" beim Vorschlag (1.73.0, Wunsch des Nutzers 2026-11-21): ein kräftiger Knopf statt eines blassen Links, damit er nicht überlesen wird */
.ag-hcoffer > button.ag-link { min-height: 34px; padding: 0 16px; border-radius: 17px; font-size: 14px; font-weight: 700; color: var(--ag-primary); background: color-mix(in srgb, var(--ag-primary) 16%, transparent); border: 1px solid color-mix(in srgb, var(--ag-primary) 55%, transparent); }
.ag-hcoffer > button.ag-link:hover { background: color-mix(in srgb, var(--ag-primary) 28%, transparent); }
.ag-hcoffer > button.ag-link:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: 2px; }
.ag-hcprev .ag-mono { overflow-wrap: anywhere; word-break: break-all; font-size: 12px; }
.ag-hcint-row { display: flex; gap: 10px; align-items: center; }
.ag-hcint-row select { width: auto; min-width: 9em; }
.ag-hcpresets { padding: 2px 0 0; }
/* Liste "Geprüft" des Selbsttests (Wunsch des Nutzers 2026-11-19): runder Pfeil in der Karte, Fenster mit Gruppen, je Eintrag grünes Häkchen */
.ag-st-ok .ag-st-checkedgo { margin-left: auto; align-self: center; }
.ag-st-tap { cursor: pointer; -webkit-tap-highlight-color: transparent; }
/* Kachel "Empfangsprüfung" mit der Übersicht der Gruppen (1.165.0, Mockup empfang-uebersicht-v1, Variante A): Kopf wie bisher, darunter je Gruppe eine
   Zeile; der Ampelpunkt steht unter dem Symbol der Kachel, der Name in der Flucht des Titels, Handys und letztes Signal rechtsbündig */
.ag-st-ok.ag-st-dl { display: block; }
.ag-st-dlhead { display: flex; align-items: center; gap: 12px; }
.ag-st-dlrows { margin-top: 12px; border-top: 1px solid var(--ag-divider); }
.ag-st-dlrow { display: grid; grid-template-columns: 28px minmax(0, 1fr) auto auto; align-items: center; gap: 12px; min-height: 38px; border-bottom: 1px solid var(--ag-divider); font-size: 14px; }
.ag-st-dlrow:last-child { border-bottom: 0; }
.ag-st-dot { justify-self: center; width: 10px; height: 10px; border-radius: 50%; background: currentColor; box-shadow: 0 0 0 3px color-mix(in srgb, currentColor 22%, transparent); }
.ag-st-dot.ok { color: var(--ag-success); }
.ag-st-dot.err { color: var(--ag-error); }
.ag-st-dot.run { color: var(--ag-warning, #f59e0b); }
.ag-st-dot.off { color: var(--ag-text2); box-shadow: none; opacity: .55; }
.ag-st-dlname { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
.ag-st-dln, .ag-st-dltime { color: var(--ag-text2); font-size: 13px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.ag-st-dltime { min-width: 52px; text-align: right; }
.ag-st-tap:hover { background: var(--ag-hover); }
.ag-st-tap:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: 2px; }
.ag-st-checkedrow { margin-top: 4px; }
.ag-st-chkbody { display: flex; flex-direction: column; gap: 8px; }
.ag-st-chklist { padding: 0; overflow: hidden; }
.ag-st-chk { display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-bottom: 1px solid var(--ag-divider); }
.ag-st-chk:last-child { border-bottom: 0; }
.ag-st-chk b { font-weight: 500; overflow-wrap: anywhere; }
.ag-st-chk small { overflow-wrap: anywhere; }
.ag-st-chkbody > .ag-st-group { margin-top: 8px; }
/* Selbsttest alle N Std.: nicht scharf und scharf nebeneinander, auf dem Handy untereinander */
.ag-sthf-l { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--ag-text2); }
/* Einrichtungsassistent (1.69.0, Mockups einrichtungsassistent-v1, Variante B): Seite mit Schrittliste links (Computer), Fortschritt oben (Handy).
   Gerüst in .ag-content (dem einzigen Scrollbereich), Schrittliste und Fusszeile kleben. Die eingebetteten Ansichten der Reiter (Zuordnung,
   Alarmaktionen, Überwachung) zeichnen in .ag-wz-slot; ihre Unterreiter, Fusszeilen und Werkzeuge, die hier nichts zu suchen haben, sind aus. */
.ag-content.ag-wzc, :host([narrow]) .ag-content.ag-wzc { padding: 0; gap: 0; } /* auch auf dem Handy: sonst klebt die Fusszeile 24 px über dem Rand */
/* Am Computer als Fenster (1.89.0, Wünsche des Nutzers 2026-11-25): deckt das ganze Panel ab, vom Panel dahinter ist nichts zu sehen (Hintergrund
   deckend). Breite wie der Inhalt des Panels: bis 1680 px die ganze Breite, auf grossen Bildschirmen höchstens 1680 px und mittig, daneben nur der
   Hintergrund und eine Linie am Rand des Fensters. Das Fenster ist der Scrollbereich (_content): Schrittliste und Fusszeile kleben darin */
.ag-wzpop { position: absolute; inset: 0; z-index: 40; display: flex; box-sizing: border-box; padding: 0 max(0px, calc((100vw - 1680px) / 2)); background: var(--ag-bg); }
.ag-wzpop > .ag-content.ag-wzc { flex: 1; min-width: 0; background: var(--ag-bg); }
@media (min-width: 1681px) { .ag-wzpop > .ag-content.ag-wzc { border-inline: 1px solid var(--ag-divider); box-shadow: 0 0 48px rgba(0, 0, 0, .12); } }
.ag-ldwrap > .ag-wzpop > .ag-content { opacity: .28; pointer-events: none; user-select: none; }
.ag-wz { display: flex; flex: none; min-height: 100%; align-items: stretch; } /* flex: none: wächst mit dem Inhalt, sonst klebt die Schrittliste nicht */
.ag-wz-side { position: sticky; top: 0; align-self: flex-start; width: 290px; flex: none; height: 100vh; overflow: auto; display: flex; flex-direction: column; gap: 18px;
  padding: 22px 16px 18px; background: var(--ag-card); border-right: 1px solid var(--ag-divider); }
.ag-wz-brand { display: flex; align-items: center; gap: 12px; padding: 0 6px; }
.ag-wz-brand img { width: 40px; height: 40px; flex: none; }
.ag-wz-brand b { display: block; font-size: 16px; }
.ag-wz-brand small { color: var(--ag-text2); font-size: 13px; }
.ag-wz-steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.ag-wz-steps button { display: flex; align-items: center; gap: 12px; width: 100%; padding: 9px 10px; border: 0; border-radius: 12px; background: none; color: var(--ag-text2); font: inherit; text-align: left; cursor: pointer; }
.ag-wz-steps button:disabled { cursor: default; }
.ag-wz-steps li.cur button { background: var(--ag-primary-soft); color: var(--ag-text); }
.ag-wz-steps li.done button:hover { background: var(--ag-hover); }
.ag-wz-st { min-width: 0; }
.ag-wz-st b { display: block; font-weight: 500; font-size: 14px; color: inherit; }
.ag-wz-steps li.cur .ag-wz-st b { font-weight: 600; }
.ag-wz-steps li.done .ag-wz-st b { color: var(--ag-text); }
.ag-wz-st small { display: block; font-size: 12px; color: var(--ag-text2); margin-top: 1px; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.ag-wz-dot { width: 28px; height: 28px; border-radius: 50%; flex: none; display: grid; place-items: center; font-size: 13px; font-weight: 600;
  border: 2px solid color-mix(in srgb, var(--ag-text) 22%, transparent); color: var(--ag-text2); }
.ag-wz-steps li.cur .ag-wz-dot { border-color: var(--ag-primary); background: var(--ag-primary); color: #fff; }
.ag-wz-steps li.done .ag-wz-dot { border-color: var(--ag-success); background: var(--ag-success); color: #fff; }
.ag-wz-steps li.opt .ag-wz-dot { border-style: dashed; }
.ag-wz-steps li.opt.done .ag-wz-dot, .ag-wz-steps li.opt.cur .ag-wz-dot { border-style: solid; }
.ag-wz-sidefoot { margin-top: auto; display: flex; gap: 8px; padding: 0 6px; font-size: 12.5px; line-height: 1.45; color: var(--ag-text2); }
.ag-wz-sidefoot .ag-ic { color: var(--ag-success); margin-top: 1px; }
.ag-wz-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.ag-wz-head { padding: 26px 40px 0; max-width: 1120px; box-sizing: border-box; }
.ag-wz-top { display: flex; align-items: center; gap: 12px; }
.ag-wz-top.has-badge { align-items: center; gap: 14px; }
/* Logo des Assistenten: runder Farbverlauf (Primärfarbe zu Violett; Orange heisst "ungespeichert", Rot Alarm) mit weissem Zauberstab und einem Schimmer */
.ag-wz-badge { position: relative; flex: none; width: 48px; height: 48px; border-radius: 50%; display: grid; place-items: center; color: #fff;
  background: linear-gradient(135deg, var(--ag-primary), #8b5cf6); box-shadow: 0 4px 14px color-mix(in srgb, #8b5cf6 40%, transparent), inset 0 1px 0 rgba(255, 255, 255, .35); }
.ag-wz-badge::after { content: ""; position: absolute; inset: 3px; border-radius: 50%; border: 1px solid rgba(255, 255, 255, .28); pointer-events: none; }
.ag-wz-badge svg { display: block; filter: drop-shadow(0 1px 1px rgba(0, 0, 0, .25)); }
.ag-wz.narrow .ag-wz-badge { width: 44px; height: 44px; }
.ag-wz-kicker { flex: 1; min-width: 0; font-size: 12.5px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--ag-primary); }
.ag-wz-head h2 { margin: 4px 0 0; font-size: 26px; font-weight: 600; letter-spacing: -.005em; }
.ag-wz-lead { margin: 8px 0 0; max-width: 780px; color: var(--ag-text2); font-size: 15px; line-height: 1.5; }
.ag-wz-body { flex: 1; padding: 22px 40px 28px; max-width: 1120px; display: flex; flex-direction: column; gap: 18px; }
.ag-wz-pre:empty, .ag-wz-post:empty, .ag-wz-slot:empty { display: none; }
.ag-wz-pre, .ag-wz-post, .ag-wz-slot { display: flex; flex-direction: column; gap: 18px; }
.ag-wz-foot { position: sticky; bottom: 0; z-index: 20; display: flex; align-items: center; gap: 10px; padding: 14px 40px calc(14px + var(--ag-sb)); background: var(--ag-card); border-top: 1px solid var(--ag-divider); }
/* Breiter Bildschirm (Wunsch des Nutzers 2026-11-20, 11:38): "Später" oben und "Weiter" unten stehen am rechten Rand des Inhalts (.ag-wz-body, höchstens
   1120 px mit 40 px Rand), nicht am Rand des Bildschirms; die Leiste unten bleibt über die ganze Breite */
.ag-wz:not(.narrow) .ag-wz-foot { padding-right: max(40px, calc(100% - 1080px)); }
.ag-wz-saved { display: inline-flex; align-items: center; gap: 6px; color: var(--ag-text2); font-size: 13px; }
.ag-wz-saved .ag-ic { color: var(--ag-success); }
.ag-wz-err { font-size: 13px; }
.ag-wz-info { display: flex; gap: 12px; padding: 14px 16px; border-radius: 16px; background: var(--ag-primary-soft); font-size: 14px; line-height: 1.5; }
.ag-wz-info > .ag-ic { color: var(--ag-primary); margin-top: 2px; }
.ag-wz-info b { font-weight: 600; }
.ag-wz-info.ok { background: var(--ag-success-soft); }
.ag-wz-info.ok > .ag-ic { color: var(--ag-success); }
/* Mehrere Hinweise in einem Feld (1.144.0): Zeilen untereinander, je mit Symbol */
.ag-wz-info.ag-wz-infos { flex-direction: column; gap: 12px; }
.ag-wz-inforow { display: flex; gap: 12px; }
.ag-wz-inforow > .ag-ic { flex: none; color: var(--ag-primary); margin-top: 2px; }
.ag-wz-inforow.ok > .ag-ic { color: var(--ag-success); }
.ag-wz-hero { display: flex; gap: 22px; align-items: center; }
.ag-wz-hero img { width: 86px; height: 86px; flex: none; }
.ag-wz-facts { display: flex; flex-wrap: wrap; gap: 8px 18px; color: var(--ag-text2); font-size: 13.5px; }
.ag-wz-facts span { display: inline-flex; align-items: center; gap: 6px; }
.ag-wz-facts .ag-ic { color: var(--ag-success); }
.ag-wz-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 12px; }
.ag-wz-tile { display: flex; gap: 14px; padding: 16px; align-items: flex-start; }
.ag-wz-tile.dim { opacity: .55; }
.ag-wz-tile b { display: block; font-size: 15px; }
.ag-wz-tile small { display: block; margin-top: 2px; color: var(--ag-text2); font-size: 13px; line-height: 1.45; }
.ag-wz-tile .ag-oav { --ag-tile: 42px; color: var(--ag-primary); background: var(--ag-primary-soft); }
.ag-wz-num { display: block; margin-bottom: 2px; font-size: 12px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--ag-text2); }
.ag-wz-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.ag-wz-tools .list-search { flex: 0 1 360px; }
.ag-wz-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.ag-wz .ag-chip.on { background: var(--ag-primary-soft); border-color: transparent; color: var(--ag-text); }
.ag-wz-count { margin-left: auto; color: var(--ag-text2); font-size: 13px; }
.ag-wz-quick { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.ag-wz-quick > small { color: var(--ag-text2); margin-right: 4px; }
.ag-wz-quick .ag-wz-count { margin-left: 0; }
.ag-wz-list { padding: 4px 0; }
.ag-wz-list .ag-elist { max-height: none; border: 0; }
.ag-wz-list .ag-group-label { padding: 10px 14px 4px; }
.ag-wz-list .ag-erow { padding: 9px 14px; }
.ag-wz-wait { padding: 18px; }
.ag-wz-lock { width: 40px; flex: none; display: grid; place-items: center; color: var(--ag-text3); }
/* Seit 1.91.0 steht das Schloss der Alarmmeldung an der Stelle des Schalters: nach dem Symbol, mittig auf der Kachel */
.ag-setrow > .ag-wz-lock { order: -1; height: var(--ag-tile); align-self: flex-start; }
.ag-setrow.ag-wz-kind.off .ag-settx { opacity: .6; }
.ag-wz-note { margin: 10px 4px 0; }
.ag-wz-sw { justify-content: flex-start; }
.ag-wz-sw > .ag-toggle { order: -1; flex: none; }
.ag-wz-monsensors { flex-direction: column; align-items: stretch; gap: 12px; }
/* Schritt "Überwachung" (Wunsch des Nutzers 2026-11-20, 08:31): leere Liste mit "Messwerte hinzufügen", gewählte mit Suche und Filtern in einer Liste
   fester Höhe (die Regeln darunter bleiben nah), Fenster #ag-wzpick wie "Sensoren hinzufügen" */
.ag-wz-mempty { display: flex; align-items: center; gap: 14px; padding: 16px; border: 1.5px dashed var(--ag-divider); border-radius: 14px; color: var(--ag-text2); flex-wrap: wrap; }
.ag-wz-mempty > div { flex: 1 1 240px; min-width: 0; }
.ag-wz-mempty b { display: block; color: var(--ag-text); font-weight: 500; }
.ag-wz-mempty small { display: block; margin-top: 2px; font-size: 12.5px; line-height: 1.4; }
.ag-wz-mtools .ag-wz-count { margin-left: auto; }
.ag-wz-mhead { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.ag-wz-mhead > .ag-wz-mtitle { flex: 1 1 260px; }
/* Titel der Messwerte mit Symbol (1.91.0): Kachel oben links, der Text daneben wie in jeder Zeile */
.ag-wz-mtitle { display: flex; align-items: flex-start; gap: 16px; min-width: 0; }
.ag-wz-mtitle > .ag-settx { flex: 1 1 auto; min-width: 0; min-height: var(--ag-tile); display: flex; flex-direction: column; justify-content: center; }
.ag-wz-mhead > .ag-btn { flex: none; }
.ag-wz-mlist { max-height: 360px; }
.ag-wz-mlist .ag-group-label, .ag-wz-plist .ag-group-label { padding: 10px 12px 4px; margin: 0; }
.ag-wz-mrow { cursor: default; }
.ag-wz-mlist > .ag-erow, .ag-wz-plist > .ag-erow { gap: 12px; padding: 10px 12px; min-height: 56px; }
.ag-wz-mtx { flex: 1; min-width: 0; }
.ag-wz-mtx b { display: block; font-weight: 500; line-height: 1.3; overflow-wrap: anywhere; }
.ag-wz-mtx small { margin-top: 3px; line-height: 1.3; }
.ag-wz-mval { flex: none; color: var(--ag-text2); font-size: 13px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.ag-wz-mlist > .ag-group-label, .ag-wz-plist > .ag-group-label { padding: 8px 12px; background: var(--ag-subtle); border-bottom: 1px solid var(--ag-divider); font-weight: 600; }
:host([narrow]) .ag-wz-mlist > .ag-erow, :host([narrow]) .ag-wz-plist > .ag-erow { padding: 12px 12px; align-items: flex-start; }
:host([narrow]) .ag-wz-mlist .ag-erow > .ag-box, :host([narrow]) .ag-wz-plist .ag-erow > .ag-box, :host([narrow]) .ag-wz-mlist .ag-erow > .ag-av, :host([narrow]) .ag-wz-plist .ag-erow > .ag-av { margin-top: 2px; }
:host([narrow]) .ag-wz-mval { margin-top: 2px; font-size: 13.5px; }
.ag-wz-mrow .ag-wf-btns .ag-iconbtn { width: 38px; height: 38px; }
.ag-wz-mnone { padding: 14px; }
.ag-wz-pick .ag-wz-tools { margin-top: 12px; }
.ag-wz-plist { max-height: min(52vh, 440px); margin-top: 10px; }
:host([narrow]) .ag-wz-pick .ag-wz-tools .list-search, .ag-wz.narrow .ag-wz-mtools .list-search { flex: 1 1 100%; }
:host([narrow]) .ag-wz-plist { max-height: none; }
.ag-wz.narrow .ag-wz-mlist { max-height: 50vh; }
.ag-wz.narrow .ag-wz-mhead > .ag-btn, .ag-wz.narrow .ag-wz-mempty > .ag-btn { flex: 1 1 100%; justify-content: center; }
/* "Weitere Funktionen" am Schluss (Wunsch des Nutzers 2026-11-20, 08:33): eine Liste zur Information statt Kacheln, die zum Klicken verleiten */
.ag-wz-testbtns { display: flex; flex-wrap: wrap; gap: 8px; }
.ag-wz.narrow .ag-wz-testbtns { flex: 1 1 100%; }
.ag-wz.narrow .ag-wz-testbtns > .ag-btn { flex: 1 1 0; min-width: 0; justify-content: center; }
.ag-wz-morerow { align-items: flex-start; flex-wrap: nowrap; }
/* Seit 1.72.0 in der Farbe des Kapitels unter Konfiguration › Anlage; seit 1.91.0 dieselbe Kachel wie dort (.ag-oav.ag-tint.on, rowIcon) */
.ag-tint-card { --ag-tint: #0277bd; }
:host([dark]) .ag-tint-card { --ag-tint: #81d4fa; }
.ag-wz-morerow > .ag-wz-gowrap, :host([narrow]) .ag-wz-morerow > .ag-wz-gowrap { flex: none; width: 44px; min-width: 0; margin: 0 0 0 auto; align-self: center; }
.ag-wz-where { display: flex !important; align-items: flex-start; gap: 5px; margin-top: 4px; color: var(--ag-text2); }
.ag-wz-where > .ag-ic, .ag-wz-where > svg { flex: none; margin-top: 2px; }
.ag-wz-moreopen { justify-content: space-between; }
.ag-wz-moreopen .ag-settx { flex: 1 1 260px; }
.ag-wz-sum .ag-setrow { align-items: center; }
.ag-wz-sum .ag-oav { --ag-tile: 38px; color: var(--ag-primary); background: var(--ag-primary-soft); }
.ag-wz-readyrow { flex-wrap: wrap; }
.ag-wz-readyrow .ag-ready { padding: 0; border: 0; }
.ag-wz-ask .ag-cf-btns > .ag-btn { min-height: 48px; height: auto; padding: 8px 16px; justify-content: flex-start; text-align: left; border-radius: 16px; }
.ag-wz-ask .ag-cf-btns > .ag-btn span { display: flex; flex-direction: column; }
.ag-tint-wizard { --ag-tint: #546e7a; }
.ag-tint-xfer { --ag-tint: #ad1457; }
:host([dark]) .ag-tint-wizard { --ag-tint: #90a4ae; }
:host([dark]) .ag-tint-xfer { --ag-tint: #f48fb1; }
/* Eingebettete Ansichten: nur, was der Schritt braucht; nichts klebt (der Kopf des Assistenten scrollt mit) */
.ag-wz .ag-stk { position: static !important; }
.ag-wz-slot .ag-cfg, .ag-wz-slot .ag-foot { display: none !important; }
.ag-wz[data-step="zones"] .ag-wz-slot .ag-pane > .ag-tools, .ag-wz[data-step="zones"] .ag-wz-slot .ag-pmstick, .ag-wz[data-step="zones"] .ag-wz-slot .ag-side,
.ag-wz[data-step="zones"] .ag-wz-slot .ag-acts { display: none !important; }
.ag-wz[data-step="zones"] .ag-wz-slot .ag-clickrow { cursor: default; }
.ag-wz[data-step="actions"] .ag-wz-slot [data-trigger="monitor"] { display: none !important; }
.ag-wz[data-step="monitor"] .ag-wz-slot .ag-wf-head { display: none !important; }
.ag-wz-slot .ag-pane { display: flex; flex-direction: column; gap: 18px; }
/* Handy: ganzer Bildschirm, Fortschritt oben, Zurück und Weiter unten */
.ag-wz.narrow { flex-direction: column; }
.ag-wz.narrow .ag-wz-head { padding: 12px 12px 0; }
.ag-wz.narrow .ag-wz-kicker { text-transform: none; letter-spacing: 0; font-weight: 400; color: var(--ag-text2); font-size: 13px; }
/* Seite "Fertig": Schild im Titel und Animation (1.95.0, celebrate.js; Mockup einrichtung-fertig-v1, Variante F). Der Schleier liegt über dem ganzen Fenster, fängt
   nie einen Klick ab und verschwindet von selbst; das Schild im Titel ist bis zur Landung unsichtbar (platzhaltend), damit nichts springt. */
.ag-wz-chip { display: inline-flex; vertical-align: -9px; margin: -8px 4px -8px 0; }
.ag-wz-chip.pending { visibility: hidden; }
.ag-wzcel { position: fixed; inset: 0; z-index: 45; display: flex; align-items: center; justify-content: center; background: rgba(8, 8, 8, .8); pointer-events: none; opacity: 0; }
.ag-wzcel-coin, .ag-wzcel-shield { will-change: transform; }
.ag-wzcel-shield { overflow: visible; }
.ag-wzcel-wave { fill: none; stroke: var(--ag-success); stroke-width: 2.5; stroke-linejoin: round; opacity: 0; transform-origin: 60px 54px; }
.ag-wzcel-check { fill: none; stroke: #fff; stroke-width: 8; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 60; stroke-dashoffset: 60; opacity: 0; }
.ag-wzcel-tag { position: absolute; left: 50%; top: calc(50% + 104px); transform: translate(-50%, 0); font-size: 20px; font-weight: 600; color: #fff; opacity: 0; white-space: nowrap; }
.ag-wzcel-bar { position: absolute; background: var(--ag-success); border-radius: 3px; opacity: 0; }
.ag-wz-prog { display: flex; gap: 4px; margin-top: 10px; }
.ag-wz-prog button { flex: 1; height: 5px; padding: 0; border: 0; border-radius: 3px; background: color-mix(in srgb, var(--ag-text) 12%, transparent); position: relative; font: inherit; cursor: default; }
.ag-wz-prog button::after { content: ""; position: absolute; inset: -14px 0; } /* grosse Trefferfläche für den Daumen (Wunsch des Nutzers 2026-11-28: frühere Schritte anklickbar) */
.ag-wz-prog button.done { background: var(--ag-success); cursor: pointer; }
.ag-wz-prog button.cur { background: var(--ag-primary); }
.ag-wz.narrow .ag-wz-head h2 { font-size: 22px; margin-top: 12px; }
.ag-wz.narrow .ag-wz-lead { font-size: 14px; }
.ag-wz.narrow .ag-wz-body { padding: 14px 12px 20px; gap: 14px; }
.ag-wz.narrow .ag-wz-pre, .ag-wz.narrow .ag-wz-post, .ag-wz.narrow .ag-wz-slot { gap: 14px; }
.ag-wz.narrow .ag-wz-foot { padding: 10px 12px calc(10px + var(--ag-sbf)); }
.ag-wz.narrow .ag-wz-foot .ag-btn { min-height: 44px; }
/* Handy: "Zurück" und "Weiter" teilen sich die Breite je zur Hälfte (Wunsch des Nutzers 2026-11-20, 11:37); im ersten Schritt nur "Weiter" über die
   ganze Breite, ein Fehler steht darüber in eigener Zeile */
.ag-wz.narrow .ag-wz-foot { flex-wrap: wrap; }
.ag-wz.narrow .ag-wz-foot > [data-wz="back"], .ag-wz.narrow .ag-wz-next { flex: 1 1 0; min-width: 0; justify-content: center; }
.ag-wz.narrow .ag-wz-foot > .ag-wz-err { flex: 1 1 100%; order: -1; }
.ag-wz.narrow .ag-wz-foot .ag-grow { display: none; }
.ag-wz.narrow .ag-wz-err { position: absolute; left: 12px; right: 12px; bottom: calc(100% + 6px); padding: 8px 12px; border-radius: 12px; background: var(--ag-card); box-shadow: var(--ag-shadow-s); }
.ag-wz.narrow .ag-wz-grid { grid-template-columns: 1fr; gap: 8px; }
.ag-wz.narrow .ag-wz-tile { padding: 12px; gap: 12px; }
.ag-wz.narrow .ag-wz-tile .ag-oav { --ag-tile: 36px; }
.ag-wz.narrow .ag-wz-tools .list-search { flex: 1 1 100%; }


/* Aktion verschieben oder kopieren (1.85.0, Fenster in xfer.js; Mockup aktion-verschieben-v2, Variante B) */
.ag-xf { display: flex; flex-direction: column; min-height: 0; }
.ag-xf-what { display: flex; align-items: center; gap: 12px; margin: 12px 0; padding: 10px 12px; border-radius: 14px; background: var(--ag-subtle); }
.ag-xf-what b { display: block; font-size: 15px; } .ag-xf-what small { color: var(--ag-text2); font-size: 12.5px; }
.ag-xf-modes { align-self: flex-start; margin: 0 0 12px; }
.ag-xf-scroll { flex: 1; min-height: 0; max-height: min(58vh, 640px); overflow: auto; padding: 2px 2px 8px; }
.ag-xf-chap { margin: 14px 0 8px 46px; font-size: 12.5px; font-weight: 700; letter-spacing: .02em; text-transform: uppercase; color: var(--ag-text2); }
.ag-xf-chap:first-child { margin-top: 2px; }
.ag-xf-tree { position: relative; }
.ag-xf-tree::before { content: ""; position: absolute; left: 17px; top: 14px; bottom: 14px; width: 2px; border-radius: 2px; background: linear-gradient(var(--ag-primary), color-mix(in srgb, var(--ag-primary) 25%, transparent)); }
.ag-xf-n { position: relative; display: flex; align-items: flex-start; gap: 12px; margin: 0 0 10px; }
.ag-xf-dot { position: relative; z-index: 1; flex: none; width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; color: #fff; background: var(--c, var(--ag-primary)); box-shadow: 0 2px 6px color-mix(in srgb, var(--c, var(--ag-primary)) 40%, transparent); }
.ag-xf-pw { flex: 1; min-width: 0; }
.ag-xf-p { width: 100%; display: flex; align-items: center; gap: 12px; padding: 10px 14px; min-height: 52px; text-align: left; font: inherit; color: inherit; cursor: pointer; border: 1px solid var(--ag-divider); border-radius: 14px; background: var(--ag-card); box-sizing: border-box; }
.ag-xf-p:hover { border-color: var(--ag-primary); }
.ag-xf-p.on { border: 2px solid var(--ag-primary); padding: 9px 13px; background: color-mix(in srgb, var(--ag-primary) 6%, var(--ag-card)); }
.ag-xf-p-t { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; } .ag-xf-p-t b { font-size: 15px; font-weight: 600; } .ag-xf-p-t small { color: var(--ag-text2); font-size: 12.5px; }
.ag-xf-chev { flex: none; display: grid; place-items: center; color: var(--ag-text2); transition: transform .2s; } .ag-xf-chev.open { transform: rotate(180deg); color: var(--ag-primary); }
.ag-xf-slots { margin: 8px 0 2px 14px; padding-left: 14px; border-left: 2px dotted color-mix(in srgb, var(--ag-primary) 45%, transparent); }
.ag-xf-slots.in { margin: 6px 0 4px 6px; padding-left: 12px; }
.ag-xf-slot { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 30px; padding: 4px 10px; margin: 2px 0; font: inherit; font-size: 12.5px; color: var(--ag-text2); background: none; border: 1px dashed var(--ag-divider); border-radius: 999px; cursor: pointer; }
.ag-xf-slot:hover { border-color: var(--ag-primary); }
.ag-xf-slot-l { width: 8px; height: 8px; border-radius: 50%; background: var(--ag-divider); }
.ag-xf-slot.same { opacity: .6; border-style: dotted; }
.ag-xf-slot.on { opacity: 1; color: var(--ag-primary); font-weight: 600; border: 1.5px solid var(--ag-primary); background: color-mix(in srgb, var(--ag-primary) 8%, var(--ag-card)); } .ag-xf-slot.on .ag-xf-slot-l { background: var(--ag-primary); }
.ag-xf-step { display: flex; align-items: center; gap: 8px; margin: 2px 0; padding: 8px 12px; border-radius: 10px; background: var(--ag-subtle); font-size: 13px; font-weight: 500; }
.ag-xf-step.self { border: 1px dashed var(--ag-text2); background: var(--ag-card); color: var(--ag-text2); }
.ag-xf-tag { margin-left: auto; padding: 1px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 600; background: var(--ag-subtle); border: 1px solid var(--ag-divider); color: var(--ag-text2); }
.ag-xf-grp { margin: 3px 0; padding: 8px 10px 6px; border-radius: 12px; border: 1.5px solid color-mix(in srgb, var(--ag-error) 45%, transparent); background: color-mix(in srgb, var(--ag-error) 5%, var(--ag-card)); }
.ag-xf-grp-h { display: flex; align-items: center; gap: 8px; font-size: 13px; } .ag-xf-grp-h b { font-weight: 600; } .ag-xf-grp-h small { color: var(--ag-text2); font-size: 12px; }
.ag-xf-foot { display: flex; align-items: center; gap: 10px; padding-top: 14px; margin-top: 8px; border-top: 1px solid var(--ag-divider); }
.ag-xf-target { flex: 1; min-width: 0; font-size: 13.5px; color: var(--ag-text2); } .ag-xf-target b { color: var(--ag-text); font-weight: 600; } .ag-xf-target small { display: block; margin-top: 3px; font-size: 12px; line-height: 1.35; }
.ag-xf-warn { color: var(--ag-warning-text); }
.ag-xf-btns { display: flex; gap: 10px; flex: none; }
.ag-wf-step.ag-flash { animation: ag-flash 2.2s ease-out; }
@media (prefers-reduced-motion: reduce) { .ag-wf-step.ag-flash { animation: none; box-shadow: 0 0 0 3px color-mix(in srgb, var(--ag-primary) 60%, transparent); } }
:host([narrow]) .ag-xf-scroll { max-height: none; }
:host([narrow]) .ag-xf-modes { align-self: stretch; display: grid !important; grid-template-columns: repeat(4, minmax(0, 1fr)) !important; gap: 2px; }
:host([narrow]) .ag-xf-modes button { min-width: 0; flex-direction: column; gap: 3px; padding: 7px 2px; font-size: 11.5px; min-height: 54px; justify-content: center; }
:host([narrow]) .ag-xf-foot { flex-wrap: wrap; } :host([narrow]) .ag-xf-target { flex: 0 0 100%; } :host([narrow]) .ag-xf-btns { width: 100%; flex-wrap: wrap; }
:host([narrow]) .ag-xf-btns > [data-wf="xf-cancel"] { flex: 0 0 100%; justify-content: center; } :host([narrow]) .ag-xf-btns > .ag-btn:not([data-wf="xf-cancel"]) { flex: 1; justify-content: center; }

/* Marken des Selbsttests an den Karten der Aktionen (1.86.0, Wunsch des Nutzers 2026-11-23): grosses Ausrufezeichen an der Ecke, Rahmen, Zeile je Befund */
.ag-wf-step.ag-bad { box-shadow: 0 0 0 2px var(--ag-error); }
.ag-wf-step.ag-bad.warn { box-shadow: 0 0 0 2px var(--ag-warning); }
.ag-wf-badge { position: absolute; top: -13px; left: -13px; z-index: 3; width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: var(--ag-error); color: #fff; font-size: 23px; font-weight: 800; line-height: 1; box-shadow: 0 2px 8px rgba(0, 0, 0, .35); border: 2px solid var(--ag-card); pointer-events: none; }
.ag-wf-badge.warn { background: var(--ag-warning); }
.ag-wf-badge.chk { background: var(--ag-primary); }
.ag-wf-badge.chk i { width: 16px; height: 16px; border-radius: 50%; border: 3px solid rgba(255,255,255,.4); border-top-color: #fff; animation: ag-chk-spin .8s linear infinite; }
.ag-wf-prob.chk { cursor: default; opacity: .8; }
@keyframes ag-chk-spin { to { transform: rotate(360deg); } }
.ag-wf-probs { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0 2px; }
.ag-wf-prob { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; padding: 4px 10px; border-radius: 999px; font: inherit; font-size: 12.5px; font-weight: 600; line-height: 1.3; text-align: left; border: 1px solid color-mix(in srgb, var(--ag-error) 50%, transparent); background: color-mix(in srgb, var(--ag-error) 12%, var(--ag-card)); color: var(--ag-error); }
button.ag-wf-prob { cursor: pointer; } button.ag-wf-prob:hover { background: color-mix(in srgb, var(--ag-error) 20%, var(--ag-card)); }
.ag-wf-prob.warn { border-color: color-mix(in srgb, var(--ag-warning) 55%, transparent); background: color-mix(in srgb, var(--ag-warning) 14%, var(--ag-card)); color: var(--ag-warning-text); }
.ag-wf-prob.more { border-style: dashed; background: none; cursor: default; }
.ag-wf-prob.gsum { margin-left: 6px; }
.ag-wf-prob > span { min-width: 0; overflow-wrap: anywhere; }
/* Hinweis an einem Schritt einer Aktions-Gruppe (1.141.1): was in den Runden passiert, orange wie die Befunde "warn" (Wartung, nie ein Fehler),
   mit dem Knopf "Auf das Ende warten". Eine eigene Zeile der Karte unter Text und Knöpfen, am Computer in der Flucht des Textes (Griff 30 px,
   Symbol 40 px, zwei Abstände), auf dem Handy über die ganze Breite vor den Knöpfen: in der schmalen Textspalte würde er sehr hoch. */
.ag-wf-step:has(> .ag-wf-gnote) { flex-wrap: wrap; }
.ag-wf-step > .ag-wf-gnote { flex: 1 1 100%; order: 1; margin: 0 0 0 94px; min-width: 0; }
:host([narrow]) .ag-wf-step > .ag-wf-gnote { margin-left: 0; }
:host([narrow]) .ag-wf-step:has(> .ag-wf-gnote) > .ag-wf-btns { order: 2; }
.ag-wf-gnote { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; padding: 8px 10px; border-radius: 12px; border: 1px solid color-mix(in srgb, var(--ag-warning) 55%, transparent); background: color-mix(in srgb, var(--ag-warning) 14%, var(--ag-card)); color: var(--ag-warning-text); font-size: 12.5px; font-weight: 500; line-height: 1.35; box-sizing: border-box; }
.ag-wf-gnote-t { display: flex; gap: 6px; align-items: flex-start; flex: 1 1 240px; min-width: 0; }
/* Ausnahmen einer Wartungsmeldung (1.146.0): Zeile im Fenster der Meldung, Fenster #ag-ntex mit einer Liste zum Ankreuzen */
.ag-ntx-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.ag-ntx-row > .ag-settx { flex: 1 1 240px; min-width: 0; }
.ag-ntx-row > .ag-btn { flex: none; }
.ag-ntx-count, .ag-sv-ex { display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 10px; border-radius: 999px; font-size: 12.5px; font-weight: 500; white-space: nowrap; color: var(--ag-warning-text); background: var(--ag-warning-soft); vertical-align: middle; }
.ag-ntx-search { margin-top: 12px; }
.ag-ntx-list { margin-top: 0; }
.ag-ntx-head { font-size: 12px; font-weight: 600; letter-spacing: .02em; color: var(--ag-text2); padding: 10px 10px 4px; background: color-mix(in srgb, var(--ag-text2) 6%, var(--ag-card)); border-bottom: 1px solid var(--ag-divider); }
.ag-ntx-t { flex: 1; min-width: 0; } .ag-ntx-t > b { display: block; font-weight: 500; overflow-wrap: anywhere; }
.ag-ntx-side { flex: none; font-size: 12.5px; color: var(--ag-text2); font-variant-numeric: tabular-nums; }
.ag-ntx-side.low { color: var(--ag-warning-text); font-weight: 500; }
.ag-ntx-none { padding: 14px; }
/* Wie "Sensoren hinzufügen": am Computer immer gleich hoch, nur die Liste rollt (Suche und Knöpfe springen nie) */
#ag-ntex { height: min(92vh, 900px); }
#ag-ntex > .ag-dlg-body { display: flex; flex-direction: column; height: 100%; box-sizing: border-box; }
#ag-ntex .ag-ntx-list { flex: 1 1 auto; min-height: 120px; overflow: hidden auto; }
/* Pille in der Sensoransicht: für diesen Sensor geht eine Wartungsmeldung nicht hinaus (Tipp öffnet die Ausnahmen) */
.ag-sv-exs { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.ag-sv-ex { height: 26px; border: 1px solid color-mix(in srgb, var(--ag-warning) 45%, transparent); font: inherit; font-size: 12.5px; font-weight: 500; cursor: pointer; }
/* Hinweis an der Gruppe selbst (1.145.0): zwischen Kopfzeile und Liste der Gruppe */
.ag-wf-group > .ag-wf-gnote.ag-wf-gown { margin: 10px 12px 2px; }
:host([narrow]) .ag-wf-group > .ag-wf-gnote.ag-wf-gown { margin: 8px 8px 2px; }
.ag-wf-gnote-t > .ag-ic { flex: none; margin-top: 1px; }
.ag-wf-gnote-t > span { min-width: 0; overflow-wrap: anywhere; }
.ag-wf-gnote > .ag-btn { min-height: 34px; padding: 0 12px; gap: 6px; font-size: 13px; color: var(--ag-warning-text); border-color: color-mix(in srgb, var(--ag-warning) 55%, transparent); }
.ag-wf-gnote > .ag-btn:hover { background: color-mix(in srgb, var(--ag-warning) 10%, var(--ag-card)); }
/* "Ablauf" bei "Gerät schalten" mit Rückgängig (1.141.1): drei Knöpfe; auf dem Handy dürfen die Texte umbrechen statt abgeschnitten zu werden */
.ag-wmode .ag-ef-h { margin-top: 2px; }
.ag-seg.ag-wseg > button > .ag-ic { flex: none; }
/* Auf dem Handy steht das Symbol über dem Text (wie bei den Reitern des Plan-Editors): drei Knöpfe mit Symbol daneben hätten keinen Platz */
:host([narrow]) .ag-seg.ag-wseg > button { flex-direction: column; justify-content: flex-start; gap: 3px; white-space: normal; line-height: 1.2; padding: 8px 4px 7px; }
.ag-tabmark { position: absolute; top: -5px; right: -3px; z-index: 2; min-width: 18px; height: 18px; border-radius: 50%; display: grid; place-items: center; background: var(--ag-error); color: #fff; font-size: 12px; font-weight: 800; line-height: 1; border: 2px solid var(--ag-card); }
.ag-tabmark.warn { background: var(--ag-warning); }
.ag-modeseg button { position: relative; }
/* HealthCheck in Konfiguration › Anlage: der Zustand ist der Titel, mit etwas grösserem Punkt davor; die Zahl der Dienste steht klein darunter (2026-11-26) */
.ag-hcsum .ag-hcnow { display: flex; align-items: center; gap: 8px; }
.ag-hcsum .ag-hcnow .ag-sv-dot { width: 12px; height: 12px; flex: none; }

/* Empfängergruppen (1.100.0): Liste wie die der Codes; Mitglieder als Pillen, Gruppen von Home Assistant mit Marke und ohne Knöpfe */
.ag-grp-badge { display: inline-flex; align-items: center; gap: 4px; margin-left: 8px; padding: 2px 8px; border-radius: 999px; font-size: 12px; font-weight: 600; vertical-align: middle; background: color-mix(in srgb, var(--ag-text) 8%, transparent); color: var(--ag-text); white-space: nowrap; }
.ag-grp-badge svg { width: 13px; height: 13px; }
.ag-grp-lock-ic { display: inline-flex; vertical-align: middle; margin-left: 6px; opacity: .6; }
.ag-grp-lock-ic svg { width: 13px; height: 13px; }
.ag-grp-badge.warn { background: color-mix(in srgb, var(--ag-warning) 18%, transparent); color: var(--ag-warning-text); }
.ag-grp-mem { display: flex; flex-wrap: wrap; gap: 6px; }
.ag-grp-count { display: none; }
.ag-grp-title { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; }
.ag-grp-tags { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
.ag-grp-tags .ag-grp-badge, .ag-grp-tags .ag-grp-lock-ic { margin-left: 0; }
.ag-grptable .ag-dl-line { margin-top: 6px; }
.ag-grp-ha td { opacity: .85; }
.ag-grptable td { padding-top: 8px; padding-bottom: 8px; vertical-align: middle; }
.ag-grp-pre { margin: 8px 2px 0; font-size: 13px; min-height: 18px; }
.ag-grp-ok { display: inline-flex; align-items: center; gap: 6px; }
.ag-grp-ok svg { color: var(--ag-primary); }
.ag-grp-members > .ag-rpills { margin-top: 10px; }
.ag-grp-lock { display: block; margin-top: 8px; }
.ag-grp-tip { display: flex; gap: 8px; align-items: flex-start; margin: 10px 4px 0; }
.ag-grp-tip svg { flex: none; width: 14px; height: 14px; margin-top: 2px; }
/* Empfangsprüfung (1.102.0): Statuszeile in der Liste der Gruppen, Formular, Fenster mit Verlauf. Vier Farben: erreicht, spätere Stufe, ausgefallen, nicht prüfbar. */
.ag-dl-line { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 4px; font-size: 12.5px; }
.ag-dl-line.off { opacity: .65; }
.ag-dl-line svg { width: 14px; height: 14px; flex: none; }
.ag-dl-pill { display: inline-flex; align-items: center; gap: 5px; padding: 1px 8px; border-radius: 999px; font-weight: 600; background: color-mix(in srgb, var(--ag-text) 7%, transparent); }
.ag-dl-pill i { width: 8px; height: 8px; border-radius: 50%; background: #9e9e9e; }
.ag-dl-pill.ok i { background: #43a047; } .ag-dl-pill.failed i { background: #e53935; } .ag-dl-pill.pending i { background: #1e88e5; }
.ag-pop-tools .ag-dl-unused { flex: 1 0 100%; order: 5; }
.ag-dl-form { margin: 0; }
/* Ausgeschaltet: nur die Umrandung, kein Trennstrich unter dem Schalter (die verborgenen Felder machen ihn sonst zum "nicht letzten" Eintrag) */
.ag-dl-form.off > .ag-setrow { border-bottom: 0; }
.ag-dl-fields { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; padding: 4px 14px 14px; }
.ag-dl-fields[hidden] { display: none; }
/* Zeilen des Formulars (Variante B des Mockups empfangspruefung-felder-v1, Wunsch des Nutzers 2026-11-30): Beschriftung rechtsbündig dicht vor dem Feld, alle Felder gleich breit (176 px)
   und rechtsbündig; die Zahlfelder (Abstand, Frist, Anzahl) sind alle gleich klein und stehen genau übereinander. Feste Breiten, nie nach dem Inhalt (ein Zeitfeld zeichnet jeder Browser anders) */
.ag-dl-frow { min-width: 0; display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: 14px; max-width: 460px; }
.ag-dl-lab { flex: 1; min-width: 0; text-align: right; }
.ag-dl-fc { width: 176px; flex: none; display: flex; align-items: center; gap: 8px; }
.ag-dl-fc > .ag-input { width: 100%; min-width: 0; max-width: 100%; box-sizing: border-box; margin: 0; }
.ag-dl-fc > .ag-input.small { width: 72px; flex: none; }
.ag-dl-fc > .ag-input.rest { width: auto; flex: 1; padding-left: 10px; padding-right: 30px; font-size: 14px; text-overflow: clip; }
/* Uhrzeit (Meldung des Nutzers 2026-11-30: am iPhone stand sie mitten im Feld und zu hoch, das Zeitfeld von iOS lässt sich nicht gestalten): ein schmales Feld; auf Geräten mit Touch zeigt ein normales Feld
   den Wert links und mittig, das echte Zeitfeld liegt unsichtbar darüber und öffnet beim Tippen die Auswahl von iOS; am Computer steht das echte Feld selbst da */
.ag-dl-fc > .ag-dl-time { position: relative; width: 72px; flex: none; display: block; }
.ag-dl-time > input[type="time"] { display: block; width: 100%; min-width: 0; box-sizing: border-box; margin: 0; -webkit-appearance: none; appearance: none; text-align: left; }
.ag-dl-time > input[type="time"]::-webkit-calendar-picker-indicator { display: none; }
.ag-dl-timev { display: none; }
@media (pointer: coarse) {
  .ag-dl-timev { display: flex; align-items: center; justify-content: flex-start; width: 100%; box-sizing: border-box; margin: 0; pointer-events: none; }
  .ag-dl-time > input[type="time"] { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; }
}
.ag-dl-fc.bad > input { border-color: var(--ag-error); }
/* Gleich breite Hälften (Wunsch des Nutzers 2026-11-29): Eingabe links, Auswahl rechts, genau mittig; Rhythmus steht allein in der ersten Zeile */
/* iOS (WKWebView) zeichnet ein Zeitfeld mit eigener Breite und lässt es über den Rand ragen (Bildschirmfoto des Nutzers 2026-11-30): ohne eigenes Aussehen des Systems, mit fester Breite der Spalte */
/* Jede Spalte genau so breit wie ihre Hälfte, nie nach dem Inhalt des Feldes (die Breite eines Zeitfelds hängt vom Browser ab: in der CI war sie breiter) */
/* ausgegraut: Wochentag und Uhrzeit, wenn der Rhythmus sie nicht braucht */
.ag-dl-stages { display: grid; }
.ag-dl-stage { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-top: 1px solid color-mix(in srgb, var(--ag-text) 14%, transparent); }
.ag-dl-stage:first-child { border-top: 0; }
.ag-dl-stages .ag-dl-stage, .ag-dl-rep .ag-dl-stage { border-top: 0; }
.ag-dl-rep { display: grid; gap: 14px; }
/* Hinweis unter "Ausfall gilt nach" (1.189.0): rot der erlaubte Bereich, orange eine Frist länger als der Abstand der Prüfungen */
.ag-dl-failnote:empty { display: none; }
.ag-dl-failnote small { display: flex; gap: 8px; align-items: flex-start; }
.ag-dl-failnote small svg { flex: none; margin-top: 2px; }
.ag-dl-failbad { color: var(--ag-error); }
/* Pfeil zwischen den Stufen (Variante A des Mockups empfangspruefung-stufen-v1): eine dünne Linie mit Pfeilspitze genau unter der Kachel, daneben "Keine Antwort? Dann ..."; kein Kreis, kein Rahmen, nichts sieht anklickbar aus */
.ag-dl-then { display: flex; align-items: center; gap: 12px; height: 30px; margin: -4px 0; color: var(--ag-text2, color-mix(in srgb, var(--ag-text) 60%, transparent)); pointer-events: none; }
.ag-dl-thenln { flex: none; width: var(--ag-tile, 40px); height: 100%; position: relative; }
.ag-dl-thenln::before { content: ""; position: absolute; left: 50%; top: 0; bottom: 9px; width: 2px; margin-left: -1px; background: var(--ag-primary); opacity: .55; }
.ag-dl-thenln::after { content: ""; position: absolute; left: 50%; bottom: 1px; margin-left: -6px; border: 6px solid transparent; border-top: 8px solid var(--ag-primary); border-bottom: 0; opacity: .8; }
.ag-dl-then small { font-size: 12px; opacity: .85; }
/* Expertenmodus (1.108.0): im Pfeil zwischen den Stufen steht die Wartezeit als Feld, ausgerichtet wie die übrigen Felder */
.ag-dl-then.ex { height: auto; min-height: 44px; margin: 0; padding: 4px 0; pointer-events: auto; color: inherit; }
.ag-dl-then.ex .ag-dl-thenln { align-self: stretch; height: auto; }
.ag-dl-then.ex { min-width: 0; box-sizing: border-box; }
.ag-dl-then.ex .ag-dl-frow { flex: 1 1 0; min-width: 0; max-width: calc(460px - var(--ag-tile, 40px) - 12px); }
.ag-dl-thencol { flex: 1 1 0; min-width: 0; display: grid; gap: 4px; max-width: calc(460px - var(--ag-tile, 40px) - 12px); } /* 2.14.0: Wartezeit nach Stufe 1 und darunter "Stufe 1 bis dahin wiederholen" */
.ag-dl-thencol .ag-dl-frow { max-width: none; }
.ag-dl-thencol .ag-dl-again { padding: 6px 0 2px; } /* rechter Rand wie die Felder der übrigen Zeilen (der Pfeil rückt die Zeile ein) */
.ag-dl-restart { display: flex; align-items: center; gap: 12px; margin-top: 2px; }
.ag-dl-loop { flex: none; width: var(--ag-tile, 40px); display: grid; place-items: center; color: var(--ag-primary); }
.ag-dl-restart { min-width: 0; }
.ag-dl-restart .ag-dl-frow { flex: 1 1 0; min-width: 0; max-width: calc(460px - var(--ag-tile, 40px) - 12px); }
.ag-dl-problem .ag-dl-fix { margin-left: 20px; cursor: pointer; }
.ag-dl-problem { flex-wrap: wrap; display: flex; align-items: flex-start; gap: 6px; margin-top: 6px; color: var(--ag-error); }
.ag-dl-problem[hidden] { display: none !important; } /* .ag-warntext erzwingt display: flex und liess das Warnsymbol ohne Text stehen */
.ag-dl-expfoot { margin-right: auto; display: flex; align-items: center; gap: 10px; font-size: 14px; cursor: pointer; min-width: 0; }
.ag-dl-expfoot[hidden] { display: none; }
/* Handy: die Felder in den Pfeilen und unter den Stufen haben wenig Breite, die Beschriftung steht darum über dem Feld; der Schalter der Fusszeile hat eine eigene Zeile */
:host([narrow]) .ag-dl-then.ex .ag-dl-frow, :host([narrow]) .ag-dl-restart .ag-dl-frow { flex-wrap: wrap; justify-content: flex-end; row-gap: 4px; }
:host([narrow]) .ag-dl-then.ex .ag-dl-lab, :host([narrow]) .ag-dl-restart .ag-dl-lab { flex: 1 1 100%; text-align: left; font-size: 13px; opacity: .85; }
:host([narrow]) .ag-dl-expfoot { flex: 1 1 100%; margin-right: 0; }
.ag-dl-expfoot .ag-toggle { flex: none; margin: 0; }
.ag-dl-stage .ag-toggle { flex: none; order: 0; margin: 0; position: relative; }
.ag-dl-stage > * { margin: 0; }
.ag-dl-sttx { display: grid; min-width: 0; }
.ag-dl-sttx small { opacity: .7; }
/* Verlauf der Empfangsprüfung: Farben der Grafik (Stufe 1 grün, Stufe 2 blau, Stufe 3 orange, nicht erreicht rot, nicht prüfbar und keine Prüfung grau; ein Test hat nie eine eigene Farbe) */
.ag-dl-c.s1, .ag-dl-pt.s1, .ag-dl-i.s1, .ag-dl-dot.s1 { fill: var(--ag-success); background: var(--ag-success); }
.ag-dl-c.s2, .ag-dl-pt.s2, .ag-dl-i.s2, .ag-dl-dot.s2 { fill: #2196f3; background: #2196f3; }
.ag-dl-c.s3, .ag-dl-pt.s3, .ag-dl-i.s3, .ag-dl-dot.s3 { fill: var(--ag-warning); background: var(--ag-warning); }
.ag-dl-c.fail, .ag-dl-pt.fail, .ag-dl-i.fail, .ag-dl-dot.fail { fill: var(--ag-error); background: var(--ag-error); }
.ag-dl-c.na, .ag-dl-pt.na, .ag-dl-i.na, .ag-dl-dot.na { fill: var(--ag-text3); background: var(--ag-text3); }
.ag-dl-c.none, .ag-dl-i.none { fill: var(--ag-text3); background: var(--ag-text3); opacity: .22; }
.ag-dl-pt { stroke: var(--ag-card); stroke-width: 1.5; }
.ag-dl-i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; }
/* Empfangsprüfung: Schalter "Nicht verwendete Gruppen anzeigen" (gross, links) und die Zeitleiste "So läuft es ab" im Formular */
.ag-dl-unused { display: flex; align-items: center; gap: 12px; padding: 6px 2px; }
.ag-dl-unused > span { display: block; font-size: 15px; }
.ag-dl-unused small { display: block; opacity: .7; font-size: 12.5px; }
.ag-pop-tools:has(.ag-dl-unused) { flex-wrap: wrap; }
.ag-dlg-body .ag-pop-tools:has(.ag-dl-unused) .list-search { flex: 1 1 100%; }
.ag-dl-unused.off { opacity: .6; }
.ag-dl-unused .ag-toggle { flex: none; margin: 0; }
.ag-dl-flowwrap { padding: 4px 14px 16px; }
.ag-dl-flowwrap[hidden] { display: none; }
.ag-dl-flowt { font-weight: 600; margin: 4px 0 10px; }
/* Abschnitte des Formulars (2.16.0): Titel mit Trennlinie darüber, ausser beim ersten; die Felder darunter gehören sichtbar dazu */
.ag-dl-sect { font-weight: 600; font-size: 14px; padding-top: 14px; margin-bottom: -4px; border-top: 1px solid color-mix(in srgb, var(--ag-text) 14%, transparent); }
.ag-dl-fields > .ag-dl-sect:first-child { border-top: 0; padding-top: 6px; }
/* Wiederholung der letzten Stufe (2.16.0): die Linie unter der Stufe endet ohne Pfeilspitze, es folgt keine weitere Stufe */
.ag-dl-tail .ag-dl-thenln::after { display: none; }
.ag-dl-tail .ag-dl-thenln::before { bottom: 50%; }
.ag-dl-fl-list { list-style: none; margin: 0; padding: 0; display: grid; }
.ag-dl-fl { display: grid; grid-template-columns: 76px 26px minmax(0, 1fr); align-items: start; position: relative; padding-bottom: 12px; }
.ag-dl-fl::before { content: ""; position: absolute; left: 88px; top: 24px; bottom: 0; width: 2px; background: color-mix(in srgb, var(--ag-text) 18%, transparent); }
.ag-dl-fl:last-child { padding-bottom: 0; }
.ag-dl-fl:last-child::before { display: none; }
.ag-dl-flt { font-size: 12.5px; opacity: .75; padding-top: 3px; white-space: nowrap; }
.ag-dl-fld { display: inline-grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: var(--ag-text3); color: #fff; z-index: 1; }
.ag-dl-fl.s1 .ag-dl-fld { background: var(--ag-success); } .ag-dl-fl.s2 .ag-dl-fld { background: #26a69a; } .ag-dl-fl.s3 .ag-dl-fld { background: var(--ag-warning); }
.ag-dl-fl.fail .ag-dl-fld { background: var(--ag-error); } .ag-dl-fl.start .ag-dl-fld { background: var(--ag-primary); } .ag-dl-fl.again .ag-dl-fld { background: color-mix(in srgb, var(--ag-text) 40%, transparent); }
.ag-dl-fl.skip { opacity: .5; }
.ag-dl-flx { display: grid; gap: 1px; padding-left: 10px; font-size: 14px; }
.ag-dl-flx small { opacity: .7; font-size: 12.5px; }

.ag-dl-dot { display: inline-block; flex: none; width: 10px; height: 10px; border-radius: 50%; margin-right: 8px; }
.ag-dl-c, .ag-dl-i { background-clip: padding-box; }
svg .ag-dl-i { background: none; }
:host([narrow]) .ag-grptable td.ag-grp-memcol .ag-grp-mem { display: none; }
:host([narrow]) .ag-grptable td.ag-grp-memcol .ag-grp-count { display: block; }
:host([narrow]) .ag-grptable td.ag-grp-memcol { flex: 0 0 auto; padding: 10px 12px 6px 6px; text-align: right; white-space: nowrap; font-size: 13px; }
:host([narrow]) .ag-grptable th.ag-grp-th-members { flex: 0 0 auto; }
:host([narrow]) .ag-grptable th.ag-grp-th-members .ag-sortbtn { justify-content: flex-end; }
/* Handy (Meldung des Nutzers 2026-11-29): Stift und Papierkorb immer in einer Zeile, der Papierkorb rechts; reicht der Platz neben dem Text nicht, beginnen sie eine Zeile darunter
   (der Eintrag wächst nach unten). Dafür sind die Zeilen Flex-Zeilen mit Umbruch statt Tabellenzeilen. */
:host([narrow]) .ag-grptable, :host([narrow]) .ag-grptable tbody { display: block; }
:host([narrow]) .ag-grptable tr { display: flex; flex-wrap: wrap; align-items: flex-start; }
/* Der Kopf klebt am Handy als ganze erste Zeile (eine Zelle einer Flex-Zeile kann nicht kleben), unter Titel und Suche (S2-6) */
:host([narrow]) .ag-grptable tr:first-child { position: sticky; top: calc(var(--ag-pophead, 22px) - 22px); z-index: 2; background: var(--ag-card); box-shadow: 0 1px 0 var(--ag-divider); border-radius: 17px 17px 0 0; }
:host([narrow]) .ag-grptable tr:first-child th { position: static; box-shadow: none; background: transparent; border-radius: inherit; }
:host([narrow]) .ag-grptable tr[data-group] { border-bottom: 1px solid var(--ag-divider); }
:host([narrow]) .ag-grptable tr[data-group]:last-child { border-bottom: 0; }
:host([narrow]) .ag-grptable th, :host([narrow]) .ag-grptable td { display: block; }
:host([narrow]) .ag-grptable td { border-bottom: 0; height: auto; }
:host([narrow]) .ag-grptable td.ag-grp-name { flex: 1 1 170px; min-width: 0; }
:host([narrow]) .ag-grptable td.ag-acts { flex: 1 1 100%; width: auto; padding: 0 12px 12px 12px; }
:host([narrow]) .ag-grptable td.ag-acts:empty { display: none; }
:host([narrow]) .ag-grptable td.ag-acts .ag-wf-btns { flex-direction: row; flex-wrap: nowrap; gap: 8px; justify-content: flex-end; }
:host([narrow]) .ag-grptable th.ag-codeacts { display: none; }
:host([narrow]) .ag-grptable th.ag-grp-th-name { flex: 1 1 0; min-width: 0; }

/* ----- Plan der Übersicht (1.112.0): dritte Ansicht neben Liste und Karten, mit Bearbeiten in eigenem Fenster. Farben wie überall (--ag-*), nie ein
   festes Blau. Ruhig neutral, orange bei offen oder Bewegung, rot bei Alarm und Gefahrmeldern, grau gestrichelt bei nicht erreichbar. ----- */
.ag-pl-card { padding: 16px; display: flex; flex-direction: column; gap: 14px; }
:host([narrow]) .ag-pl-card { padding: 12px; gap: 10px; }
.ag-pl-grid { display: grid; grid-template-columns: minmax(0, 1fr) 330px; gap: 16px; align-items: start; }
:host([compact]) .ag-pl-grid { grid-template-columns: minmax(0, 1fr) 280px; }
:host([narrow]) .ag-pl-grid { grid-template-columns: minmax(0, 1fr); gap: 10px; }
/* 1.114.0 (Meldung des Nutzers 2026-12-01, 36-Zoll-Monitor: "der Plan ist viel zu gross"): am Computer folgt der Plan der sichtbaren Höhe unter den festen
   Kopfzeilen (--ag-th-top, --ag-ch aus _stickySync), nicht mehr der Breite der Spalte; ein hoher Plan ist nie höher als das Fenster und braucht kein Scrollen.
   Die Karten rechts kleben darunter. Auf dem Handy bleibt es bei der Breite (Wunsch des Nutzers: dort stimmt die Grösse). */
:host(:not([narrow])) .ag-pl-card { --pl-vh: max(340px, calc(var(--ag-ch, 100vh) - var(--ag-th-top, 0px) - 190px)); }
:host(:not([narrow])) .ag-pl-card .ag-pl-viewbox { width: min(100%, calc(var(--pl-vh) * 1000 / var(--plh, 700))); margin: 0 auto; }
/* Ansicht (1.116.0): der Rahmen hat die Grösse des ganzen Plans; die Fläche darin ist bei gemerktem Ausschnitt grösser und verschoben. Das Mini-Fenster
   eines Sensors darf über den Rahmen hinausragen, darum schneidet der Rahmen nur, wenn gezoomt ist oder das Schloss offen steht. */
.ag-pl-viewbox { position: relative; min-width: 0; }
.ag-pl-view { position: relative; width: 100%; border-radius: 14px; }
.ag-pl-view > .ag-pl-stage { position: absolute; left: 0; top: 0; width: 100%; height: 100%; aspect-ratio: auto; }
.ag-pl-view.zoomed, .ag-pl-view.free { overflow: hidden; }
.ag-pl-view.free { touch-action: none; cursor: grab; outline: 2px dashed var(--ag-primary); outline-offset: 2px; }
/* Wischen zwischen den Stockwerken (1.161.0): bei geschlossenem Schloss scrollt der Finger senkrecht die Seite, waagrecht gehört er dem Plan.
   Seit 1.162.0 geht der Plan mit (Variante A): Flächen nebeneinander, vom Plan Bild für Bild verschoben; die Kapsel der Leiste führt er selbst */
.ag-pl-view:not(.free) { touch-action: pan-y pinch-zoom; }
.ag-pl-view.swiping { overflow: hidden; }
.ag-pl-swpane { position: absolute; inset: 0; will-change: transform, opacity; }
/* Jede Fläche abgeschnitten und gerundet wie der Rahmen (1.188.1): ein gezoomter Plan ragt nie in den Platz des Nachbarn */
.ag-pl-swfit { position: absolute; overflow: hidden; border-radius: 14px; }
.ag-pl-swpane > .ag-pl-stage, .ag-pl-swfit > .ag-pl-stage { position: absolute; left: 0; top: 0; width: 100%; height: 100%; aspect-ratio: auto; }
.ag-seg.ag-pl-strip > button.armed:not(.on) { color: var(--ag-primary); }
.ag-pl-view.free .ag-pl-room { cursor: grab; }
/* Fläche über die ganze Breite der Karte (1.182.0, Wunsch des Nutzers 2026-12-08: "einfach die nutzbare Fläche erweitern, dass sie nicht durch die
   gestrichelte Linie limitiert ist"): der Rahmen behält die Form des Plans und bleibt die Grundlage jeder Ansicht (gemerkte Ansichten, Mini-Fenster,
   Zoom um den Zeiger), sichtbar und bedienbar ist aber alles bis an den Rand der Karte (--pl-side links und rechts; am Handy 0). Ausserhalb des Rahmens
   zeigt die Karte nur, wenn gezoomt ist oder das Schloss offen steht; beim Wischen schneidet wie bisher der Rahmen (die Nachbarn kommen von seinem
   Rand). Ohne Container-Einheiten bleibt alles beim Rahmen (Regeln oben). */
@supports (width: 1cqw) {
  /* overflow-x: clip (1.185.4): clip-path schneidet nur, was man sieht; für das Scrollen zählte ein gezoomter Plan in voller Breite, die Seite war breiter als
     der Bildschirm und auf dem iPhone verschob ein seitliches Wischen das ganze Panel statt das Stockwerk zu wechseln (seit 1.182.0). clip schafft keine
     Rollfläche und lässt die Höhe frei. */
  .ag-pl-card { container-type: inline-size; overflow-x: clip; }
  .ag-pl-viewbox { --pl-side: max(0px, calc((100cqw - 100%) / 2)); }
  .ag-pl-view.zoomed, .ag-pl-view.free { overflow: visible; clip-path: inset(0 calc(-1 * var(--pl-side)) 0 calc(-1 * var(--pl-side)) round 14px); }
  .ag-pl-view.free { outline: none; }
  .ag-pl-view.free::before { content: ""; position: absolute; top: 0; bottom: 0; left: calc(-1 * var(--pl-side)); right: calc(-1 * var(--pl-side)); }
  .ag-pl-viewbox.free::after { content: ""; position: absolute; top: -4px; bottom: -4px; left: calc(-4px - var(--pl-side)); right: calc(-4px - var(--pl-side));
    border: 2px dashed var(--ag-primary); border-radius: 18px; pointer-events: none; }
  .ag-pl-view.swiping { overflow: hidden; clip-path: none; }
  /* 3D am Computer (2.4.0, Bildschirmfoto des Nutzers 2026-12-10): die Fläche des Modells reicht wie der Plan in 2D bis an den Rand der Karte; die Höhe bleibt die des Rahmens */
  :host(:not([narrow])) .ag-pl-view.d3 { overflow: visible; }
  :host(:not([narrow])) .ag-pl-view.d3 > .ag-pl-stage3d { margin-left: calc(-1 * var(--pl-side)); width: calc(100% + 2 * var(--pl-side)); height: 100%; aspect-ratio: auto !important; }
}
.ag-pl-lock.on { background: var(--ag-primary-soft); color: var(--ag-primary); }
/* Schloss der Plan-Ansicht (1.135.0, Variante A des Mockups schloss-animation-v1): der Bügel hebt sich und klappt um das rechte Bein auf, der Körper
   nickt kurz; beim Schliessen rastet er mit leichtem Federn ein. Nur CSS-Animationen; --lk-d (negativ) setzt sie nach einem Neuzeichnen fort. */
.ag-lk { overflow: visible; }
.ag-lk-sh { fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; transform-box: view-box; transform-origin: 16px 10px; }
.ag-lk-bd { fill: currentColor; transform-box: view-box; transform-origin: 12px 15.5px; }
.ag-pl-lock.on .ag-lk-sh { transform: translateY(-2.6px) rotate(24deg); }
/* Schloss als Gerät (1.149.0): dasselbe gezeichnete Schloss; "open" = entriegelt oder offen. Nur auf dem Plan bewegt sich der Bügel kurz nach einem
   echten Wechsel ("go", --lk-d wie oben), in Listen, Karten und Fenstern steht es still. */
.ag-lkg.open .ag-lk-sh { transform: translateY(-2.6px) rotate(24deg); }
.ag-lkg.go.open .ag-lk-sh { animation: ag-lk-open .4s ease-out var(--lk-d, 0ms) both; }
.ag-lkg.go:not(.open) .ag-lk-sh { animation: ag-lk-close .4s ease-out var(--lk-d, 0ms) both; }
.ag-lkg.go .ag-lk-bd { animation: ag-lk-nod .32s ease var(--lk-d, 0ms) both; }
.ag-pl-lock.go.on .ag-lk-sh { animation: ag-lk-open .4s ease-out var(--lk-d, 0ms) both; }
.ag-pl-lock.go:not(.on) .ag-lk-sh { animation: ag-lk-close .4s ease-out var(--lk-d, 0ms) both; }
.ag-pl-lock.go .ag-lk-bd { animation: ag-lk-nod .32s ease var(--lk-d, 0ms) both; }
@keyframes ag-lk-open { 0% { transform: none; } 60% { transform: translateY(-3.2px) rotate(30deg); } 100% { transform: translateY(-2.6px) rotate(24deg); } }
@keyframes ag-lk-close { 0% { transform: translateY(-2.6px) rotate(24deg); } 60% { transform: translateY(.6px) rotate(-3deg); } 100% { transform: none; } }
@keyframes ag-lk-nod { 0% { transform: none; } 40% { transform: translateY(1.2px) scale(1.04, .96); } 100% { transform: none; } }
/* Auch bei "Bewegung reduzieren" (Wunsch des Nutzers 2026-12-04, wie Zauberstab und Seite "Fertig"): die Animation ist kurz und hängt am Tipp */
.ag-pl-tip { position: absolute; z-index: 6; transform: translate(14px, 14px); width: max-content; min-width: 190px; max-width: min(260px, 72vw); padding: 10px 12px 12px; border-radius: 14px; background: var(--ag-card); color: var(--ag-text); border: 1px solid var(--ag-divider); box-shadow: 0 6px 22px rgba(0, 0, 0, .22); display: flex; flex-direction: column; gap: 6px; font-size: 13px; cursor: default; }
.ag-pl-tip.flip-x { transform: translate(calc(-100% - 14px), 14px); }
.ag-pl-tip.flip-y { transform: translate(14px, calc(-100% - 14px)); }
.ag-pl-tip.flip-x.flip-y { transform: translate(calc(-100% - 14px), calc(-100% - 14px)); }
.ag-pl-tiphead { display: flex; align-items: center; gap: 8px; min-width: 0; }
.ag-pl-tipname { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.ag-pl-tipname > b { font-size: 14px; font-weight: 600; overflow-wrap: anywhere; }
.ag-pl-tipname > small { font-size: 12px; overflow-wrap: anywhere; }
.ag-pl-tiphead > .ag-iconbtn { flex: none; width: 30px; height: 30px; margin: -4px -6px -4px 0; }
/* Grenzwerte im Mini-Fenster (1.140.0): je Regel Name und Zustand, darunter die Grenze; ein Tipp führt zur Regel */
.ag-pl-tiprules { display: flex; flex-direction: column; gap: 4px; margin: 6px 0 2px; padding-top: 8px; border-top: 1px solid var(--ag-divider); }
.ag-pl-tiprhd { font-size: 12px; }
.ag-pl-tiprule { display: flex; flex-direction: column; align-items: stretch; gap: 2px; width: 100%; padding: 6px 8px; border: 0; border-radius: 10px; background: var(--ag-subtle); color: inherit; font: inherit; text-align: left; cursor: pointer; }
.ag-pl-tiprule.out { background: var(--ag-warning-soft); }
/* Regel mit eigener Farbe (1.144.0): derselbe leichte Verlauf wie ihre Karte in der Überwachung (.ag-mon-rule.coloured); ausgelöst bleibt der Rand orange */
.ag-pl-tiprule.coloured { background: radial-gradient(130% 90px at 0% 0%, color-mix(in srgb, var(--mc) 38%, var(--ag-card)) 0%, var(--ag-card) 100%); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--mc) 45%, var(--ag-divider)); }
.ag-pl-tiprule.coloured.out { box-shadow: inset 0 0 0 1.5px var(--ag-warning); }
.ag-pl-tiprtop { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }
.ag-pl-tiprtop > b { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; }
.ag-pl-tiprtop > .ag-tag { flex: none; height: 20px; padding: 0 8px; font-size: 11px; }
.ag-pl-tiprlim { font-size: 13px; color: var(--ag-text2); }
.ag-pl-tiprule.out .ag-pl-tiprlim { color: var(--ag-warning-text); font-weight: 600; }
.ag-pl-tipmore { align-self: flex-start; padding: 4px 2px; border: 0; background: none; color: var(--ag-primary); font: inherit; font-size: 13px; cursor: pointer; }
.ag-pl-tipline { display: flex; align-items: center; justify-content: space-between; gap: 14px; min-height: 22px; }
.ag-pl-tip > .ag-btn { margin-top: 4px; justify-content: center; height: 36px; }
/* Handy: das Mini-Fenster steht mittig im Rahmen, unter oder über dem Sensor (neben dem Sensor reicht der Platz nicht) */
:host([narrow]) .ag-pl-tip { left: 50% !important; transform: translate(-50%, 20px); max-width: min(300px, calc(100% - 12px)); }
:host([narrow]) .ag-pl-tip.flip-y, :host([narrow]) .ag-pl-tip.flip-x.flip-y { transform: translate(-50%, calc(-100% - 20px)); }
:host([narrow]) .ag-pl-tip.flip-x { transform: translate(-50%, 20px); }
:host(:not([narrow])) .ag-pl-grid > .ag-pl-side { position: sticky; top: calc(var(--ag-th-top, 0px) + 12px); max-height: calc(var(--ag-ch, 100vh) - var(--ag-th-top, 0px) - 24px); overflow: auto; scrollbar-width: thin; }
.ag-pl-head { display: flex; align-items: center; gap: 10px; min-width: 0; }
.ag-pl-floors { display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1 1 auto; }
/* Knopf "Stockwerke verwalten" (1.167.0): eckig wie "Voreinstellungen", so hoch wie die Leiste; passt er nicht daneben, steht er in einer eigenen Zeile, der Text wird nie gekürzt */
#ag-planedit .ag-pl-floors { flex-wrap: wrap; }
.ag-pl-floors > .ag-pl-floorsbtn { flex: none; align-self: stretch; min-height: 40px; white-space: nowrap; }
:host([narrow]) .ag-pl-floors > .ag-pl-floorsbtn { min-height: 44px; }
.ag-pl-floors > .ag-oav { flex: none; width: 36px; height: 36px; border-radius: 12px; }
:host([narrow]) .ag-pl-floors > .ag-oav { display: none; }
.ag-seg.ag-pl-strip { flex: 0 1 auto; overflow-x: auto; scrollbar-width: none; max-width: 100%; }
.ag-seg.ag-pl-strip::-webkit-scrollbar { display: none; }
.ag-seg.ag-pl-strip > button { gap: 7px; flex: none; }
:host([narrow]) .ag-seg.ag-pl-strip { display: flex !important; width: auto; }
:host([narrow]) .ag-seg.ag-pl-strip > button { min-width: 56px; padding: 0 12px; }
.ag-pl-badge { min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px; background: var(--ag-motion); color: #fff; font-size: 12px; font-weight: 600; display: inline-grid; place-items: center; box-sizing: border-box; }
.ag-pl-badge.alarm { background: var(--ag-error); }
.ag-pl-stage { --ag-pl-paper: #fbfaf6; position: relative; width: 100%; border-radius: 14px; overflow: hidden; background: var(--ag-pl-paper); border: 1px solid var(--ag-divider); user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
:host([dark]) .ag-pl-stage.dk { --ag-pl-paper: #1f2125; }
:host([dark]) .ag-pl-stage.dk .ag-pl-img { filter: invert(.9) hue-rotate(180deg); }
/* Ebene mit dem ganzen Inhalt (1.117.0): Bild, Räume und Sensoren gehen bei der Lage des Planbilds gemeinsam mit. Symbole, Texte und Griffe
   drehen und skalieren um ihren Ankerpunkt zurück (Variablen der Ebene), damit sie aufrecht und gleich gross bleiben. */
.ag-pl-layer { position: absolute; inset: 0; transform-origin: 50% 50%; }
.ag-pl-layer.tf > :is(.ag-pl-mk, .ag-pl-rlab, .ag-pl-mlab, .ag-pl-h, .ag-pl-cc, .ag-pl-coord, .ag-pl-fnum) { transform-origin: 0 0; rotate: var(--pl-ir, 0deg); scale: var(--pl-is, 1); }
/* Sensoren und ihre Namen wachsen beim Hineinzoomen gedämpft mit (1.129.0, --pl-mz aus PlanUi.markZoom); der Anker bleibt der gesetzte Punkt */
.ag-pl-layer > :is(.ag-pl-mk, .ag-pl-mlab) { transform-origin: 0 0; scale: calc(var(--pl-mz, 1) * var(--pl-ds, 1) * var(--pl-hv, 1)); }
.ag-pl-layer.tf > :is(.ag-pl-mk, .ag-pl-mlab) { scale: calc(var(--pl-is, 1) * var(--pl-mz, 1) * var(--pl-ds, 1) * var(--pl-hv, 1)); }
/* Sensor unter der Maus (1.138.0, Wunsch des Nutzers): nur mit Maus (hover und feiner Zeiger, nie auf Touch), nur in der Ansicht (nicht im Editor,
   nicht in der Wiedergabe), wächst leicht um seinen Ankerpunkt; ein Klick öffnet weiter das Mini-Fenster. Federt auch bei "Bewegung reduzieren" (wie das Schloss). */
@media (hover: hover) and (pointer: fine) {
  .ag-pl-stage:not(.edit) .ag-pl-layer > .ag-pl-mk { transition: scale .16s cubic-bezier(.3, 1.4, .5, 1); }
  .ag-pl-stage:not(.edit) .ag-pl-layer > .ag-pl-mk:hover { --pl-hv: 1.18; z-index: 2; }
  .ag-rp-stage .ag-pl-stage .ag-pl-layer > .ag-pl-mk:hover { --pl-hv: 1; }
}
/* Mini-Fenster eines Sensors offen (1.144.0, Wunsch des Nutzers 2026-12-05): der gewählte Sensor bleibt vergrössert (wie unter der Maus, auch am Handy)
   und trägt einen Ring, die übrigen Sensoren und Namen treten zurück. Ein Sensor im Alarm wird nie abgeschwächt. Ohne Animation: die Übersicht
   zeichnet laufend neu. */
.ag-pl-stage.has-tip .ag-pl-layer > .ag-pl-mk.picked { --pl-hv: 1.18; z-index: 3; outline: 2.5px solid var(--ag-primary); outline-offset: 3px; }
.ag-pl-stage.has-tip .ag-pl-layer > .ag-pl-mk:not(.picked):not(.alarm) { opacity: .38; }
.ag-pl-stage.has-tip .ag-pl-layer > .ag-pl-mlab:not(.picked) { opacity: .38; }
/* Mittelgrosse Anzeigen (Tablet, kleines Notebook; 1.133.0, Meldung des Nutzers: am iPad 11" wirkten die Sensoren zu gross): der Plan ist dort
   kleiner als am Monitor, die Sensoren aber gleich gross. Zwischen Handy (eigene Grösse) und grossem Bildschirm sind sie darum 20 % kleiner. */
@media (max-width: 1366px) { :host(:not([narrow])) { --pl-ds: .8; } }
.ag-pl-layer > .ag-pl-img { position: absolute; inset: 0; width: 100%; height: 100%; display: block; object-fit: fill; pointer-events: none; -webkit-user-drag: none; }
.ag-pl-layer > svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; pointer-events: none; overflow: visible; }
.ag-pl-stage.edit { touch-action: none; cursor: crosshair; }
.ag-pl-stage.edit.t-select { cursor: default; }
.ag-pl-load { position: absolute; inset: 0; display: grid; place-items: center; color: var(--ag-text3); }
.ag-pl-room { fill: color-mix(in srgb, var(--ag-text) 3%, transparent); stroke: color-mix(in srgb, var(--ag-text2) 35%, transparent); stroke-width: 1.5; vector-effect: non-scaling-stroke; pointer-events: all; cursor: pointer; }
.ag-pl-room.warn { fill: color-mix(in srgb, var(--ag-motion) 36%, transparent); stroke: var(--ag-motion); stroke-width: 2.5; }
.ag-pl-room.alarm { fill: color-mix(in srgb, var(--ag-error) 42%, transparent); stroke: var(--ag-error); stroke-width: 3; }
/* Eine Zone im Bereich (seit 1.119.0): der Sensor gehört zu beiden, die kleinere Form leuchtet voll, die grössere nur schwach */
.ag-pl-room.warn.soft { fill: color-mix(in srgb, var(--ag-motion) 12%, transparent); stroke: color-mix(in srgb, var(--ag-motion) 55%, transparent); stroke-width: 1.5; }
.ag-pl-room.alarm.soft { fill: color-mix(in srgb, var(--ag-error) 15%, transparent); stroke: color-mix(in srgb, var(--ag-error) 60%, transparent); stroke-width: 2; }
.ag-pl-kind { flex: none; font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 999px; background: var(--ag-primary-soft); color: var(--ag-primary); }
/* Name auf dem Plan in der Seitenleiste der gewählten Form: Beschriftung über der Leiste, beide Leisten gleich breit */
.ag-pl-sellabel .ag-pl-lblgrid { grid-template-columns: minmax(0, 1fr); gap: 6px; }
.ag-pl-sellabel .ag-pl-lblgrid > .ag-seg { margin-bottom: 6px; }
.ag-pl-sellabel .ag-seg > button { font-size: 12.5px; padding: 0 2px; min-width: 0; flex: 1 1 0; justify-content: center; }
.ag-pl-mode { width: fit-content; max-width: 100%; }
#ag-plroom select.ag-input { width: 100%; }
.ag-pl-areabtn { margin-top: 10px; align-items: center; }
/* Sensoren des Bereichs sind noch nicht gewählt (seit 1.120.0, Wunsch des Nutzers 2026-12-03): Knopf und Hinweis in der Akzentfarbe, gut lesbar */
.ag-pl-fits { font-size: 14px; }
.ag-pl-selsens { display: flex; flex-wrap: wrap; gap: 6px; }
.ag-pl-selsens > .ag-chip { cursor: default; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; pointer-events: none; }
/* Ausgeschlossene Sensoren einer Form (1.174.0, Mockup "zone-ausschluss-v2", Variante A1): Abschnitt unter den Pillen, je Sensor eine Zeile mit rundem
   Plus-Knopf; im Fenster der Form die Marke an der Zeile und ein Hinweis; auf dem Plan ein gestrichelter Ring, solange die Form gewählt ist */
.ag-pl-outhead { display: flex; align-items: center; gap: 6px; width: 100%; margin: 10px 0 0; font-size: 12px; letter-spacing: .04em; text-transform: uppercase; color: var(--ag-text2); }
.ag-pl-outhead .ag-ic { color: var(--ag-text3); }
.ag-pl-outn { margin-left: 2px; padding: 0 6px; border-radius: 9px; background: var(--ag-divider); font-weight: 600; letter-spacing: 0; }
.ag-pl-outrows { display: flex; flex-direction: column; width: 100%; }
.ag-pl-outrows .ag-pl-row { cursor: default; }
.ag-pl-outrows .ag-av { opacity: .75; }
.ag-pl-outnote { width: 100%; margin: 6px 0 0; font-size: 12.5px; line-height: 1.35; color: var(--ag-text2); }
.ag-pl-outpill { display: inline-flex; align-self: flex-start; align-items: center; gap: 4px; margin-top: 4px; padding: 2px 9px; border-radius: 11px; font-size: 12px;
  font-weight: 600; background: var(--ag-divider); color: var(--ag-text2); white-space: nowrap; }
.ag-pl-outpill .ag-ic { width: 14px; height: 14px; }
.ag-pl-outinfo { display: flex; gap: 8px; align-items: flex-start; margin: 10px 0 0; padding: 8px 10px; border-radius: 12px; background: var(--ag-primary-soft);
  font-size: 13px; line-height: 1.35; }
.ag-pl-outinfo .ag-ic { flex: none; color: var(--ag-primary); }
.ag-pl-stage.edit .ag-pl-mk.out { outline: 2px dashed color-mix(in srgb, var(--ag-text) 55%, transparent); outline-offset: 4px; opacity: .7; }
.ag-pl-fits.on { color: var(--ag-primary); font-weight: 600; }
.ag-pl-room.gone { fill: color-mix(in srgb, var(--ag-text3) 25%, transparent); stroke-dasharray: 6 4; }
.ag-pl-room.pick { stroke: var(--ag-primary); stroke-width: 3; }
.ag-pl-stage.edit .ag-pl-room { fill: color-mix(in srgb, var(--ag-text) 3%, transparent); stroke: color-mix(in srgb, var(--ag-text2) 45%, transparent); stroke-width: 1.5; cursor: default; }
.ag-pl-stage.edit .ag-pl-room.sel { stroke: var(--ag-primary); stroke-width: 2.5; fill: color-mix(in srgb, var(--ag-primary) 14%, transparent); }
.ag-pl-stage.edit.drawing .ag-pl-room { pointer-events: none; }
.ag-pl-draw.ag-pl-alignprev { pointer-events: none; stroke-width: 3; }
/* Räume erkennen (1.180.0): Vorschläge gestrichelt mit Nummer, abgewählte grau ohne Fläche; die Nummer ist ein Knopf zum An- und Abwählen */
.ag-pl-draw.ag-pl-found { pointer-events: none; stroke-width: 3; stroke-dasharray: 10 7; fill: color-mix(in srgb, var(--ag-primary) 16%, transparent); }
.ag-pl-draw.ag-pl-found.off { fill: none; stroke: color-mix(in srgb, var(--ag-text) 45%, transparent); }
.ag-pl-fnum { position: absolute; transform: translate(-50%, -50%); z-index: 6; width: 32px; height: 32px; padding: 0; border: 0; border-radius: 50%; display: grid; place-items: center;
  background: var(--ag-primary); color: #fff; font: inherit; font-size: 15px; font-weight: 700; line-height: 1; box-shadow: 0 1px 4px rgba(0,0,0,.35); cursor: pointer; touch-action: manipulation; }
.ag-pl-fnum.off { background: var(--ag-card); color: var(--ag-text2); border: 2px dashed color-mix(in srgb, var(--ag-text) 45%, transparent); box-shadow: none; }
.ag-pl-fnum:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: 3px; }
.ag-pl-frows { display: flex; flex-direction: column; width: 100%; }
.ag-pl-frow { width: 100%; margin: 0; padding: 10px 4px; border: 0; border-bottom: 1px solid var(--ag-divider); background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; gap: 10px; }
.ag-pl-frow:last-child { border-bottom: 0; }
.ag-pl-frow .ag-box { margin: 0; flex: none; }
.ag-pl-frow.off .tx { opacity: .55; }
.ag-pl-fbadge { flex: none; width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; background: var(--ag-primary); color: #fff; font-size: 13px; font-weight: 700; }
.ag-pl-fbadge.off { background: var(--ag-divider); color: var(--ag-text2); }
.ag-pl-detect { display: flex; flex-direction: column; align-items: center; gap: 12px; width: 100%; padding: 6px 0 4px; text-align: center; }
.ag-pl-detect p { margin: 0; font-size: 13px; line-height: 1.4; }
.ag-pl-detectrow { display: flex; justify-content: center; width: 100%; margin-top: 4px; }
/* Automatisch ausrichten (1.175.0): am Handy stehen "Übernehmen" und "Verwerfen" direkt unter dem Plan (die Karte der Form liegt dort ausserhalb des Bildes) */
.ag-pl-alignbar { display: flex; flex-direction: column; gap: 8px; margin-top: 10px; padding: 10px 12px; border-radius: 14px; background: var(--ag-primary-soft); }
.ag-pl-alignsum { display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 500; }
.ag-pl-alignsum .ag-ic { flex: none; color: var(--ag-primary); }
.ag-pl-alignbar .ag-btn:not(.primary) { background: var(--ag-card); }
.ag-pl-draw { fill: color-mix(in srgb, var(--ag-primary) 12%, transparent); stroke: var(--ag-primary); stroke-width: 2.5; stroke-dasharray: 8 5; vector-effect: non-scaling-stroke; }
.ag-pl-rlab { position: absolute; transform: translate(-50%, -50%); font-size: 12px; font-weight: 500; color: color-mix(in srgb, var(--ag-text) 75%, transparent); text-shadow: 0 0 4px var(--ag-pl-paper), 0 0 4px var(--ag-pl-paper); pointer-events: none; white-space: nowrap; max-width: 30%; overflow: hidden; text-overflow: ellipsis; }
:host([narrow]) .ag-pl-rlab { font-size: 10px; }
/* Schriftgrösse des Raumnamens je Raum (1.116.0): klein, normal, gross, sehr gross */
.ag-pl-rlab.z-s { font-size: 10px; }
.ag-pl-rlab.z-l { font-size: 15px; font-weight: 600; }
.ag-pl-rlab.z-xl { font-size: 19px; font-weight: 600; }
:host([narrow]) .ag-pl-rlab.z-s { font-size: 8.5px; }
:host([narrow]) .ag-pl-rlab.z-l { font-size: 12.5px; }
:host([narrow]) .ag-pl-rlab.z-xl { font-size: 15px; }
/* Karten des Editors als Kapitel (1.117.0, Meldung des Nutzers 2026-12-02: "eine andere Designsprache als sonst die Einstellungen"): Titel mit
   Strich wie überall; runde Knöpfe mit Rand (.ag-wf-btns) für Stift, Papierkorb, Schloss */
.ag-pl-field { position: relative; display: block; min-width: 0; }
.ag-pl-field > input.ag-input { width: 100%; box-sizing: border-box; padding-right: 42px; }
.ag-pl-field > .ag-clear { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); }
.ag-pl-field:has(> [data-pe="fl-short"]) { width: 170px; max-width: 100%; }
.ag-pl-chap { margin: 0; min-width: 0; }
.ag-pl-chap > .ag-chap-t > .ag-t2 { margin-left: auto; font-size: 13px; font-weight: 400; }
.ag-iconbtn.ag-pl-round { flex: none; width: 40px; height: 40px; border: 1px solid color-mix(in srgb, var(--ag-text2) 40%, transparent); background: var(--ag-card); color: var(--ag-text); }
.ag-iconbtn.ag-pl-round:hover { background: var(--ag-hover); }
.ag-pl-ed .ag-wf-btns, .ag-pl-headbtns, #ag-plfloors .ag-wf-btns { gap: 8px; align-items: center; }
.ag-pl-ed .ag-wf-btns .ag-iconbtn, .ag-pl-headbtns .ag-iconbtn, #ag-plfloors .ag-wf-btns .ag-iconbtn { width: 40px; height: 40px; }
.ag-pl-headbtns .ag-btn { height: 40px; }
/* 1.155.0 (Wunsch des Nutzers 2026-12-05): Schloss und Stift wie jeder runde Knopf, 44 px, Abstand 10 px (Handy 14 px) */
.ag-pl-headbtns { gap: 10px; }
.ag-pl-headbtns .ag-iconbtn { width: 44px; height: 44px; }
/* Schloss am Computer (2.38.0): klebt beim Scrollen unter dem festen Kopf (wie "Jetzt aktiv") und gleitet mit; die Schiene hat keine Höhe, der Kopf hält
   den Platz frei (.ag-pl-lockspace) */
.ag-pl-lockrail { position: sticky; top: calc(var(--ag-th-top, 0px) + 12px); z-index: 7; height: 0; margin-bottom: -14px; display: flex; justify-content: flex-end; align-items: flex-start; pointer-events: none; }
.ag-pl-lockrail > .ag-pl-headbtns { align-self: flex-start; pointer-events: auto; border-radius: 50%; box-shadow: 0 2px 10px rgba(0, 0, 0, 0.14); }
.ag-pl-lockrail .ag-pl-lock { background: var(--ag-card); }
.ag-pl-lockrail .ag-pl-lock.on { background: color-mix(in srgb, var(--ag-primary) 14%, var(--ag-card)); }
.ag-pl-lockspace { flex: none; width: 44px; height: 44px; margin-left: auto; }
:host([narrow]) .ag-pl-ed .ag-wf-btns, :host([narrow]) .ag-pl-headbtns, :host([narrow]) #ag-plfloors .ag-wf-btns { width: auto; margin-top: 0; gap: 8px; flex: none; }
.ag-pl-note > .ag-btn { flex: none; margin-left: auto; }
:host([narrow]) .ag-pl-note:has(> .ag-btn) { flex-wrap: wrap; }
:host([narrow]) .ag-pl-note > .ag-btn { flex: 1 1 100%; justify-content: center; margin-left: 0; }
/* Kompakter (Wunsch des Nutzers 2026-12-03): Schriftgrösse und Planbild nicht über die ganze Breite des Fensters */
.ag-seg.ag-pl-flsize { display: flex; width: 100%; max-width: 520px; }
#ag-plfloor .ag-pl-drop, #ag-plfloor .ag-pl-sizeall { max-width: 720px; }
.ag-pl-marklabel { display: flex; width: 100%; }
.ag-pl-marklabel > button { flex: 1 1 0; justify-content: center; }
dialog.ag-dlg#ag-plmark { width: min(560px, calc(100vw - 24px)); }
.ag-pl-row .ag-pl-placed { flex: none; width: 20px; display: grid; place-items: center; }
.ag-seg.ag-pl-flsize > button { flex: 1 1 0; justify-content: center; }
:host([narrow]) .ag-seg.ag-pl-flsize { display: grid !important; grid-template-columns: repeat(4, minmax(0, 1fr)) !important; }
/* Lage und Schriftgrösse des Namens (seit 1.119.0, Wunsch des Nutzers 2026-12-03): Beschriftung links in einer Flucht, beide Leisten gleich breit */
.ag-pl-lblgrid { margin-top: 12px; display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 10px 12px; align-items: center; }
.ag-pl-lblsize { display: contents; }
.ag-pl-lblsize > .ag-seg { display: flex; width: 100%; }
.ag-pl-lblsize > .ag-seg > button { flex: 1 1 0; justify-content: center; }
.ag-pl-rlab.a-start { transform: translate(0, -50%); }
.ag-pl-rlab.a-end { transform: translate(-100%, -50%); }
/* Manueller Name im Editor (seit 1.141.0): greifbar wie ein Sensor, gestrichelt umrandet; mit gewählter Form blau wie die Form (sie leuchtet mit) */
.ag-pl-stage.edit .ag-pl-rlab.mv { pointer-events: auto; cursor: grab; padding: 1px 5px; border-radius: 6px; outline: 1.5px dashed color-mix(in srgb, var(--ag-text2) 55%, transparent); outline-offset: 1px; }
.ag-pl-stage.edit .ag-pl-rlab.mv.sel { outline: 2px solid var(--ag-primary); background: color-mix(in srgb, var(--ag-primary) 16%, var(--ag-pl-paper)); color: var(--ag-text); }
.ag-pl-stage.edit.drawing .ag-pl-rlab.mv { pointer-events: none; }
.ag-pl-mk { position: absolute; transform: translate(-50%, -50%); width: 32px; height: 32px; border-radius: 10px; padding: 0; display: grid; place-items: center; cursor: pointer; font: inherit;
  background: color-mix(in srgb, var(--ag-text) 7%, var(--ag-card)); color: var(--ag-text2); border: 2px solid var(--ag-card); box-shadow: 0 2px 7px rgba(0,0,0,.3); }
.ag-pl-mk:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: 3px; }
:host([narrow]) .ag-pl-mk { width: 26px; height: 26px; border-radius: 8px; }
:host([narrow]) .ag-pl-mk .ag-ic { width: 15px; height: 15px; }
.ag-pl-mk.warn { background: color-mix(in srgb, var(--ag-motion) 34%, var(--ag-card)); color: var(--ag-motion-text); border-color: var(--ag-motion); box-shadow: 0 0 0 5px color-mix(in srgb, var(--ag-motion) 28%, transparent), 0 2px 7px rgba(0,0,0,.3); }
/* Messwert oder Sensor mit ausgelöster Regel der Überwachung: orange wie die Überwachung überall, nie die Farbe der Bewegung */
.ag-pl-mk.rule { background: color-mix(in srgb, var(--ag-warning) 34%, var(--ag-card)); color: var(--ag-warning-text); border-color: var(--ag-warning); box-shadow: 0 0 0 5px color-mix(in srgb, var(--ag-warning) 28%, transparent), 0 2px 7px rgba(0,0,0,.3); }
.ag-pl-mk.alarm { background: var(--ag-error); color: #fff; border-color: #fff; box-shadow: 0 0 0 6px color-mix(in srgb, var(--ag-error) 32%, transparent), 0 2px 7px rgba(0,0,0,.35); }
.ag-pl-mk.orphan { border-style: dashed; border-color: var(--ag-text3); color: var(--ag-text3); }
/* Störung (nicht erreichbar): rot gestrichelt mit rotem Ausrufezeichen; der Alarm ist rot gefüllt */
.ag-pl-mk.gone { border: 2px dashed var(--ag-error); color: var(--ag-error); }
/* Ausnahme der Wartungsmeldung (1.158.0): dieselbe Farbe, pastellartig gedämpft */
.ag-pl-mk.gone.quiet { border-color: color-mix(in srgb, var(--ag-error) 42%, var(--ag-card)); color: color-mix(in srgb, var(--ag-error) 50%, var(--ag-card)); }
.ag-pl-mk.quiet .ag-pl-flt { background: color-mix(in srgb, var(--ag-error) 45%, var(--ag-card)); }
.ag-pl-mk.quiet .ag-pl-bat { background: color-mix(in srgb, var(--ag-warning) 45%, var(--ag-card)); }
.ag-pl-flt { position: absolute; top: -8px; right: -8px; min-width: 16px; height: 16px; border-radius: 50%; background: var(--ag-error); color: #fff; display: grid; place-items: center; border: 1.5px solid var(--ag-card); font-size: 11px; font-weight: 700; line-height: 1; box-sizing: border-box; }
.ag-pl-mk.dim { opacity: .35; }
/* Messwert auf dem Plan (1.128.0): der Wert im Rahmen statt eines Symbols, so hoch wie nötig, nie umbrochen */
.ag-pl-mk.val { width: auto; min-width: 34px; height: 26px; padding: 0 8px; border-radius: 9px; }
.ag-pl-val { font-size: 12px; font-weight: 600; white-space: nowrap; font-variant-numeric: tabular-nums; line-height: 1; }
:host([narrow]) .ag-pl-mk.val { width: auto; min-width: 28px; height: 22px; padding: 0 6px; border-radius: 7px; }
:host([narrow]) .ag-pl-val { font-size: 11px; }
.ag-pl-mk.sel { outline: 2.5px solid var(--ag-primary); outline-offset: 3px; cursor: grab; }
/* Hilfslinien beim Ziehen (1.183.0, Mockup "hilfslinien-v1", Variante B): gestrichelt über den ganzen Plan, die Sensoren in der Flucht mit schwachem Ring */
.ag-pl-guide { stroke: var(--ag-primary); stroke-width: 1.3px; stroke-dasharray: 6 5; vector-effect: non-scaling-stroke; }
.ag-pl-mk.guided { box-shadow: 0 0 0 2px color-mix(in srgb, var(--ag-primary) 60%, transparent), 0 2px 7px rgba(0,0,0,.3); }
.ag-pl-stage.edit .ag-pl-mk { cursor: grab; }
/* Batterie schwach (seit 1.140.1, Variante A): orange Kapsel mit liegender Batterie, andere Form als das runde "!" der Störung */
.ag-pl-bat { position: absolute; top: -8px; right: -10px; width: 21px; height: 14px; border-radius: 7px; background: var(--ag-warning); color: #fff; display: grid; place-items: center; border: 1.5px solid var(--ag-card); box-sizing: border-box; }
.ag-pl-batic { display: block; }
.ag-pl-mlab { position: absolute; transform: translate(-50%, 0); margin-top: calc(22px * var(--pl-mz, 1) * var(--pl-ds, 1)); font-size: 11px; padding: 1px 6px; border-radius: 6px; background: color-mix(in srgb, var(--ag-card) 88%, transparent); color: var(--ag-text); white-space: nowrap; pointer-events: none; box-shadow: 0 1px 3px rgba(0,0,0,.18); max-width: 40%; overflow: hidden; text-overflow: ellipsis; }
:host([narrow]) .ag-pl-mlab { margin-top: calc(18px * var(--pl-mz, 1)); font-size: 10px; }
.ag-pl-h { position: absolute; transform: translate(-50%, -50%); width: 16px; height: 16px; border-radius: 50%; background: #fff; border: 2.5px solid var(--ag-primary); box-shadow: 0 1px 4px rgba(0,0,0,.3); box-sizing: border-box; cursor: grab; touch-action: none; }
.ag-pl-h::after { content: ""; position: absolute; inset: -12px; }
.ag-pl-h.on { width: 22px; height: 22px; background: var(--ag-primary); border-color: #fff; box-shadow: 0 0 0 4px color-mix(in srgb, var(--ag-primary) 30%, transparent); }
.ag-pl-h.first { box-shadow: 0 0 0 5px color-mix(in srgb, var(--ag-success) 45%, transparent); border-color: var(--ag-success); }
.ag-pl-h.mid { width: 18px; height: 18px; border-width: 1.5px; background: var(--ag-card); }
/* Das Plus ist gezeichnet, nie ein Schriftzeichen: "+" sitzt je nach Schrift des Systems höher oder tiefer (Meldung des Nutzers 2026-12-07, 1.168.1) */
.ag-pl-h.mid::before { content: ""; position: absolute; inset: 0; margin: auto; width: 8px; height: 8px; background: linear-gradient(var(--ag-primary) 0 0) center / 100% 2px no-repeat, linear-gradient(var(--ag-primary) 0 0) center / 2px 100% no-repeat; }
.ag-pl-cx, .ag-pl-cy { position: absolute; background: color-mix(in srgb, var(--ag-primary) 70%, transparent); pointer-events: none; }
.ag-pl-cx { top: 0; bottom: 0; width: 1.5px; transform: translateX(-50%); }
.ag-pl-cy { left: 0; right: 0; height: 1.5px; transform: translateY(-50%); }
.ag-pl-cc { position: absolute; transform: translate(-50%, -50%); width: 26px; height: 26px; border-radius: 50%; border: 2.5px solid var(--ag-primary); background: color-mix(in srgb, var(--ag-primary) 18%, transparent); pointer-events: none; box-sizing: border-box; }
.ag-pl-coord { position: absolute; padding: 3px 9px; border-radius: 8px; background: var(--ag-primary); color: #fff; font-size: 12px; font-variant-numeric: tabular-nums; white-space: nowrap; pointer-events: none; transform: translate(14px, 14px); }
.ag-pl-coord.flip-x { transform: translate(calc(-100% - 14px), 14px); }
.ag-pl-coord.flip-y { transform: translate(14px, calc(-100% - 14px)); }
.ag-pl-coord.flip-x.flip-y { transform: translate(calc(-100% - 14px), calc(-100% - 14px)); }
/* Steuerung unter dem Plan (1.185.0, Mockup plan-steuerung-v1, Entscheide des Nutzers 2026-12-08): in der Ansicht und im Editor dieselbe Zeile direkt unter dem
   Plan, links die Zoom-Leiste (nur, wenn sie wirkt), rechts die eckigen Knöpfe, 44 px hoch. Am Handy nimmt "Speichern" den Platz zwischen Zoom und Stift;
   passt ein Text nicht (fitCtl), nur Symbole, beide Knöpfe gleich breit. */
.ag-pl-ctl { display: flex; align-items: center; gap: 10px; min-width: 0; }
/* 3D-Ansicht des Plans (2.2.0): zweite Zeile bei offenem Schloss (2D | 3D, Wandmodus), Fläche mit der bleibenden Zeichenfläche und den Sensoren darüber */
.ag-pl-ctl3d { display: flex; align-items: center; gap: 8px 10px; flex-wrap: wrap; min-width: 0; }
.ag-pl-ctl3d > .ag-seg { flex: none; max-width: 100%; }
/* Wände "Hoch | Niedrig" und der Schalter "Durchsichtig" in einer Gruppe (2.30.0); am Handy über die ganze Breite, die Leiste nimmt den Rest neben dem Knopf */
.ag-pl-wallsrow { display: flex; align-items: center; gap: 10px; min-width: 0; max-width: 100%; }
.ag-pl-wallsrow > .ag-seg { flex: none; }
.ag-pl-seebtn { flex: none; }
:host([narrow]) .ag-pl-wallsrow { width: 100%; }
:host([narrow]) .ag-pl-wallsrow > .ag-seg { flex: 1 1 auto; width: auto; min-width: 0; }
.ag-pl-stage3d { position: relative; width: 100%; height: 100%; border-radius: 14px; overflow: hidden; border: 1px solid var(--ag-divider); user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
  background: radial-gradient(120% 90% at 50% 30%, color-mix(in srgb, var(--ag-primary) 6%, var(--ag-card)), var(--ag-card)); }
.ag-pl-3dcv { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
/* Wischen in 3D (2.13.1): das Standbild füllt die Fläche des Stockwerks wie die Zeichenfläche */
.ag-pl-swfit > .ag-pl-stage3d.ag-pl-snap { position: absolute; inset: 0; }
.ag-pl-snap > img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center; display: block; pointer-events: none; }
.ag-pl-3dmarks { position: absolute; inset: 0; pointer-events: none; }
.ag-pl-3dmarks > .ag-pl-mk { pointer-events: auto; }
.ag-pl-view.d3.free { cursor: grab; }
.ag-pl-view.d3.free:active { cursor: grabbing; }
/* Kapitel "3D-Modell" im Editor (2.2.0) */
.ag-pl-m3on { margin: 0; }
.ag-pl-m3wait { display: grid; place-items: center; padding: 24px; color: var(--ag-text3); }
.ag-pl-m3row { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 10px; margin-top: 12px; }
.ag-pl-m3lab { font-weight: 500; }
.ag-pl-m3scale { margin: 4px 0 0; }
.ag-pl-m3prev { position: relative; width: 100%; height: min(240px, 34vh); border-radius: 12px; overflow: hidden; border: 1px solid var(--ag-divider); touch-action: none; cursor: grab;
  background: radial-gradient(120% 90% at 50% 30%, color-mix(in srgb, var(--ag-primary) 6%, var(--ag-card)), var(--ag-card)); }
.ag-pl-m3prev:active { cursor: grabbing; }
/* Fläche des Editors in 3D (2.13.0): dieselbe Zeichenfläche wie die Vorschau, über die ganze Fläche; Drehen gehört dem Finger */
.ag-pl-m3main { position: absolute; inset: 0; touch-action: none; cursor: grab; background: radial-gradient(120% 90% at 50% 30%, color-mix(in srgb, var(--ag-primary) 6%, var(--ag-card)), var(--ag-card)); }
.ag-pl-m3main:active { cursor: grabbing; }
.ag-pl-m3main > canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.ag-pl-ed .ag-pl-ctl3d { margin-bottom: 8px; }
.ag-pl-m3legend { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 230px), 1fr)); gap: 10px 18px; padding: 14px 16px; font-size: 14px; color: var(--ag-text); }
/* Legende im eigenen Fenster (2.30.0): je Zeile ein Symbol in fester Breite, daneben der Text */
.ag-p3-legrow { display: flex; align-items: center; gap: 10px; min-width: 0; }
.ag-p3-legrow > span:last-child { min-width: 0; }
.ag-p3-lgsw { width: 32px; display: inline-flex; justify-content: center; flex: none; }
.ag-p3-legdlg .ag-chap { margin-top: 14px; }
.ag-p3-infocard { padding: 14px 16px; }
.ag-p3-infocard > p { margin: 0; line-height: 1.5; }
.ag-pl-m3legend i { display: inline-block; width: 14px; height: 14px; border-radius: 3px; vertical-align: -2px; }
.ag-pl-m3legend i.w { background: var(--ag-primary); }
/* Symbole der Legende im Fenster "3D-Modell bearbeiten" (2.22.0, Mockup karte-oeffnungen-v1, Variante B) */
.ag-pl-m3legend .ag-p3-lgs { width: 32px; height: 20px; vertical-align: -4px; flex: none; }
/* "Werkzeuge" über der Leiste (2.22.0, Wunsch des Nutzers 2026-12-17) */
.ag-p3-railbox { align-self: start; display: grid; gap: 6px; }
.ag-p3-raillab { margin: 0 0 0 4px; font-size: 13px; font-weight: 600; color: var(--ag-text2); }
.ag-pl-m3legend i.d { background: #9a5b2c; }
/* Farbiger Punkt der Art im Reiter (2.17.0): oben rechts, dieselbe Farbe wie auf der Karte */
.ag-p3 [data-p3="kind"] { position: relative; }
.ag-p3-kdot { position: absolute; top: 6px; right: 8px; width: 8px; height: 8px; border-radius: 50%; box-shadow: 0 0 0 1.5px var(--ag-card, #fff); pointer-events: none; }
.ag-pl-m3legend i.f { background: #0097b2; }
.ag-pl-m3legend i.p { background: #8a5cd6; }
.ag-pl-m3legend i.b { background: #e8c98f; outline: 1.5px solid #9a5b2c; outline-offset: -1.5px; }
.ag-pl-m3legend i.h { background: rgba(140, 146, 156, .35); border: 1px dashed #8a9099; box-sizing: border-box; }
.ag-pl-m3legend i.o { background: repeating-linear-gradient(45deg, var(--ag-primary) 0 3px, color-mix(in srgb, var(--ag-primary) 25%, transparent) 3px 6px); }
.ag-pl-m3legend i.g { background: var(--ag-primary); outline: 1.5px solid #01579b; outline-offset: -1.5px; }
/* Fenster "3D-Modell bearbeiten" (2.3.0, Mockup plan-3d-v2, Variante A): am Computer Werkzeuge, Karte, Seitenleiste; am Handy Vollbild, Werkzeuge unten */
.ag-p3-open { display: grid; gap: 6px; margin-top: 12px; }
/* Hinweis "Bessere Erkennung verfügbar" (2.36.0): Text und Knopf "Umstellen"; am Handy steht der Knopf unter dem Text über die ganze Breite */
.ag-pl-note.ag-p3-upg { margin-top: 12px; align-items: center; }
.ag-pl-note.ag-p3-upg > .ag-btn { border-radius: 12px; }
:host([narrow]) .ag-pl-note.ag-p3-upg { flex-wrap: wrap; }
:host([narrow]) .ag-pl-note.ag-p3-upg > span { flex: 1 1 0; min-width: 0; }
:host([narrow]) .ag-pl-note.ag-p3-upg > .ag-btn { flex: 1 1 100%; margin-left: 0; justify-content: center; min-height: 44px; }
.ag-p3-open .ag-btn { justify-content: center; border-radius: 12px; }
/* "3D-Modell bearbeiten" (2.12.1, Wunsch des Nutzers 2026-12-12): halb so breit, nie schmaler als sein Text; seit 2.17.1 rechtsbündig (Wunsch des Nutzers 2026-12-14) */
.ag-p3-open .ag-p3-openbtn { justify-self: end; width: 50%; min-width: max-content; } /* am Handy mit kurzem Text, damit er in die Hälfte passt */
/* "Neu erkennen" (2.21.0, Wunsch des Nutzers 2026-12-16) links neben "Bearbeiten": zwei gleich breite Hälften, "Bearbeiten" bleibt rechts */
.ag-p3-openrow { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; }
.ag-p3-openrow > .ag-btn { width: 100%; min-width: 0; justify-self: stretch; }
.ag-p3-openrow > .ag-btn > span, .ag-p3-openrow > .ag-btn { white-space: nowrap; }
:host(:not([narrow])) dialog#ag-pl3d[open] > .ag-dlg-body.ag-p3 { display: flex; flex-direction: column; flex: 1 1 auto; overflow: hidden; padding-bottom: 14px; }
.ag-p3-work { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: auto minmax(0, 1fr) minmax(320px, 400px); gap: 14px; margin-top: 12px; }
.ag-p3-rail { align-self: start; }
.ag-p3-vp { position: relative; min-height: 0; border: 1px solid var(--ag-divider); border-radius: 18px; overflow: hidden; background: var(--ag-card); }
:host([narrow]) .ag-p3-vp { flex: none; aspect-ratio: 1000 / var(--p3h); max-height: 64vh; min-height: 260px; margin: 10px -10px 0; }
.ag-p3-map { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; cursor: crosshair; }
.ag-p3-hint { position: absolute; right: 10px; bottom: 10px; max-width: calc(100% - 230px); box-sizing: border-box; background: rgba(31, 35, 40, .84); color: #fff; border-radius: 14px; padding: 6px 12px; font-size: 12.5px; line-height: 1.35; text-align: left; pointer-events: none; } /* seit 2.11.0 für jedes Werkzeug unten rechts: nie auf den Wänden am oberen Rand */
:host([narrow]) .ag-p3-hint { font-size: 12px; }
.ag-p3-hint.crop { top: auto; bottom: 10px; left: auto; right: 10px; transform: none; max-width: calc(100% - 230px); text-align: left; }
.ag-p3-callout { display: flex; align-items: center; gap: 10px; margin: 8px 0 0; padding: 10px 12px; border-radius: 14px; background: var(--ag-primary-soft); border: 1px solid var(--ag-primary); font-size: 13px; line-height: 1.35; }
.ag-p3-callout > svg { flex: none; color: var(--ag-primary); }
.ag-p3-callout > span { flex: 1 1 auto; min-width: 0; }
.ag-p3-callout > .ag-btn { flex: none; }
.ag-p3-zoom { position: absolute; left: 10px; bottom: 10px; display: flex; align-items: center; gap: 4px; background: var(--ag-card); border: 1px solid var(--ag-divider); border-radius: 12px; padding: 4px; }
.ag-p3-zoom b { min-width: 54px; text-align: center; font-size: 13px; }
.ag-p3-zoom .ag-iconbtn { width: 32px; height: 32px; min-width: 32px; padding: 0; border-radius: 8px; }
.ag-p3-under { margin: 8px 2px 0; }
.ag-p3-underrow { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-top: 8px; }
/* Kleine 3D-Vorschau neben der Zoomleiste (Handy, 2.11.0): dieselbe Zeichenfläche wie der Reiter "3D", ein Tipp wechselt dorthin */
.ag-p3-q { margin: 0; }
.ag-p3-underrow > .ag-p3-zoom { position: static; }
.ag-p3-wait { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); }
.ag-p3-side { display: flex; flex-direction: column; gap: 12px; min-height: 0; overflow: auto; scrollbar-width: thin; padding-right: 2px; }
:host([narrow]) .ag-p3-side { overflow: visible; margin-top: 12px; padding-bottom: 8px; }
.ag-p3-prev { position: relative; border-radius: 16px; overflow: hidden; border: 1px solid var(--ag-divider); background: linear-gradient(180deg, color-mix(in srgb, var(--ag-primary) 5%, var(--ag-card)), var(--ag-card)); }
:host([narrow]) .ag-p3-prev { margin-top: 10px; max-height: 56vh; }
.ag-p3-prev > canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; cursor: grab; }
.ag-p3-tag { position: absolute; right: 8px; top: 8px; background: var(--ag-card); border: 1px solid var(--ag-divider); border-radius: 999px; padding: 3px 10px; font-size: 12px; color: var(--ag-text2); pointer-events: none; }
.ag-p3-card { display: grid; gap: 8px; padding: 12px 14px; }
.ag-p3-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
/* Wert der Raumhöhe im Reiter (2.32.0, Wunsch des Nutzers 2026-12-18: "dass man weiss, was das gerade ist") */
.ag-p3-hval { font-size: inherit; color: var(--ag-text2); font-weight: 400; white-space: nowrap; }
/* Geländer der Treppe (2.32.0): die vier Arten in einer Zeile mit Symbol über dem Text, darunter die Seiten rund um ein kleines Bild der Treppe, jede an- und abwählbar */
.ag-seg.ag-p3-leaf { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); width: 100%; }
.ag-seg.ag-p3-railtypes { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); width: 100%; }
.ag-p3-rail { display: grid; grid-template-columns: 1fr 64px 1fr; grid-template-rows: auto auto auto; gap: 6px 8px; align-items: center; justify-items: center; width: 100%; min-width: 0; }
.ag-p3-rsvg { grid-column: 2; grid-row: 2; width: 64px; height: 76px; color: var(--ag-text2); }
.ag-p3-rside { min-height: 36px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--ag-divider); background: var(--ag-card); color: var(--ag-text2); font: inherit; font-size: 13px; cursor: pointer; white-space: nowrap; }
.ag-p3-rside.on { border-color: var(--ag-primary); color: var(--ag-primary); background: color-mix(in srgb, var(--ag-primary) 14%, var(--ag-card)); font-weight: 500; }
.ag-p3-rside:disabled { opacity: .45; cursor: default; }
.ag-p3-rside:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: 1px; }
.ag-rs-end { grid-column: 2; grid-row: 1; } .ag-rs-start { grid-column: 2; grid-row: 3; }
.ag-rs-left { grid-column: 1; grid-row: 2; justify-self: end; } .ag-rs-right { grid-column: 3; grid-row: 2; justify-self: start; }
.ag-p3-lab { width: 84px; flex: none; color: var(--ag-text2); font-size: 13px; }
/* Eine Reiterleiste in einer Zeile mit Beschriftung schrumpft nie unter ihre Texte: passt sie nicht daneben, steht sie in der nächsten Zeile (2.18.0; in der CI
   schnitt eine breitere Schrift "Auch dünne Linien" am Handy ab) */
.ag-p3-row > .ag-seg { min-width: max-content; }
.ag-p3-cutfloor { margin-top: 8px; padding: 0; border-top: 0; }
.ag-p3-tval { display: block; font-size: 12px; font-variant-numeric: tabular-nums; } /* 2.17.0: Dicke der gewählten Wand als Zahl, läuft beim Ziehen mit */
.ag-p3-title { justify-content: space-between; }
.ag-p3-title b { display: inline-flex; align-items: center; gap: 8px; min-width: 0; }
.ag-p3-pill { background: var(--ag-primary-soft); color: var(--ag-primary); border-radius: 999px; padding: 3px 10px; font-size: 12px; font-weight: 600; white-space: nowrap; }
#ag-pl3d .ag-seg.ag-p3-kinds { display: grid; grid-auto-flow: row; grid-template-columns: repeat(3, minmax(0, 1fr)); } /* sechs Arten einer Öffnung in zwei Zeilen (2.9.0) */
.ag-p3-btns { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 8px; }
/* Ein langer Text ("Anfang am anderen Ende") bricht im Knopf um, nie über seinen Rand hinaus (2.31.0, Bildschirmfoto des Nutzers 2026-12-18) */
.ag-p3-btns > .ag-btn { justify-content: center; border-radius: 12px; min-width: 0; padding-block: 0; padding-inline: 12px; white-space: normal; text-align: center; }
.ag-p3-btns > .ag-btn > svg { flex: none; }
.ag-p3-btns > .ag-btn.on { border-color: var(--ag-primary); color: var(--ag-primary); }
.ag-p3-danger { color: var(--ag-error); }
/* Menü der rechten Maustaste im Fenster "3D-Modell bearbeiten" (2.38.0, nur am Computer): dieselben Aktionen wie die Knöpfe der Auswahl */
.ag-p3-ctx { position: fixed; left: 0; top: 0; z-index: 20; visibility: hidden; min-width: 190px; padding: 6px; display: grid; gap: 2px; border-radius: 12px;
  background: var(--ag-card); border: 1px solid var(--ag-divider); box-shadow: 0 10px 30px rgba(0, 0, 0, 0.22); }
.ag-p3-ctx.on { visibility: visible; }
.ag-p3-ctxitem { display: flex; align-items: center; gap: 10px; min-height: 38px; padding: 0 12px; border: 0; border-radius: 8px; background: none; color: var(--ag-text);
  font: inherit; font-size: 14px; text-align: left; cursor: pointer; }
.ag-p3-ctxitem:hover, .ag-p3-ctxitem:focus-visible { background: var(--ag-primary-soft); outline: none; }
.ag-p3-ctxitem.ag-p3-danger { color: var(--ag-error); }
.ag-p3-ctxitem.ag-p3-danger:hover, .ag-p3-ctxitem.ag-p3-danger:focus-visible { background: color-mix(in srgb, var(--ag-error) 12%, transparent); }
.ag-p3-map:focus { outline: none; }
.ag-p3-map:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: -2px; }
.ag-p3-none { margin: 0; }
.ag-p3-pane { display: grid; grid-template-columns: 1fr 1fr; margin-top: 10px; }
.ag-p3-tbar { flex: none; display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; padding: 6px 10px; border-top: 1px solid var(--ag-divider); background: var(--ag-card); }
.ag-p3-tbar > button { border: 0; background: transparent; color: var(--ag-text2); display: grid; justify-items: center; gap: 2px; padding: 6px 0; border-radius: 12px; font: inherit; font-size: 11.5px; font-weight: 600; min-height: 48px; }
.ag-p3-tbar > button.on { color: var(--ag-primary); background: var(--ag-primary-soft); }
.ag-pl-ctl > .ag-pl-zoom { position: static; box-shadow: none; flex: none; padding: 4px; }
.ag-pl-ctlbtns { display: flex; align-items: center; gap: 10px; margin-left: auto; min-width: 0; justify-content: flex-end; }
.ag-btn.ag-pl-ctlbtn { height: 44px; min-height: 44px; min-width: 0; flex: 0 1 auto; white-space: nowrap; overflow: hidden; }
.ag-btn.ag-pl-ctlbtn > span { overflow: hidden; }
.ag-btn.ag-pl-ctlbtn.icon { flex: none; width: 44px; padding: 0; gap: 0; justify-content: center; }
/* Am Handy knapp gebaut, damit "Speichern" auf den üblichen Breiten (390 px) neben Zoom und Stift passt */
:host([narrow]) .ag-pl-ctl, :host([narrow]) .ag-pl-ctlbtns { gap: 6px; }
:host([narrow]) .ag-pl-ctl > .ag-pl-zoom { padding: 2px; }
:host([narrow]) .ag-pl-ctl > .ag-pl-zoom .ag-iconbtn { width: 30px; height: 34px; }
:host([narrow]) .ag-pl-ctl > .ag-pl-zoom .ag-pl-zoomin { height: 34px; padding: 0 3px; }
:host([narrow]) .ag-pl-ctl > .ag-pl-zoom .ag-pl-zoomin > input { width: 42px; }
:host([narrow]) .ag-pl-ctl > .ag-pl-zoom + .ag-pl-ctlbtns { flex: 1 1 auto; }
:host([narrow]) .ag-pl-ctl > .ag-pl-zoom + .ag-pl-ctlbtns > .ag-pl-ctlbtn:not(.icon) { flex: 1 1 auto; justify-content: center; padding: 0 6px; gap: 6px; font-size: 14px; }
:host([narrow]) .ag-pl-ctl > .ag-pl-zoom + .ag-pl-ctlbtns > .ag-pl-ctlbtn > svg { padding: 3px; }
/* Platzhalter der Zoom-Leiste am Handy bei geschlossenem Schloss (1.187.1): gleich gross wie die echte Leiste, unsichtbar */
.ag-pl-zoom.ag-pl-zoomghost { visibility: hidden; pointer-events: none; }
.ag-pl-zoom.ag-pl-zoomghost > .ag-iconbtn { display: inline-flex; align-items: center; justify-content: center; }
:host([narrow]) .ag-pl-ctl.noghost > .ag-pl-zoomghost { display: none; }
:host([narrow]) .ag-pl-ctl.noghost > .ag-pl-zoom + .ag-pl-ctlbtns { flex: 0 1 auto; }
:host([narrow]) .ag-pl-ctl.noghost > .ag-pl-zoom + .ag-pl-ctlbtns > .ag-pl-ctlbtn:not(.icon) { flex: 0 1 auto; padding: 0 14px 0 6px; gap: 8px; font-size: inherit; }
.ag-pl-ctl.tight > .ag-pl-ctlbtns { flex: 1 1 auto; }
.ag-pl-ctl.tight .ag-btn.ag-pl-ctlbtn, :host([narrow]) .ag-pl-ctl.tight > .ag-pl-zoom + .ag-pl-ctlbtns > .ag-pl-ctlbtn { flex: 1 1 0; width: auto; padding: 0; gap: 0; justify-content: center; }
.ag-pl-ctl.tight .ag-btn.ag-pl-ctlbtn > span { display: none; }
/* Im Editor: dieselbe Zeile unter der Fläche, der Hinweis zur Maus am Computer darunter */
.ag-pl-legend { display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: 12.5px; color: var(--ag-text2); }
/* "Plan bearbeiten" unten rechts in der Karte (1.168.0, Entscheid des Nutzers 2026-12-07: A am Computer, B am Handy): am Computer Legende links und Knopf
   rechts in derselben Zeile, am Handy eine eigene Zeile mit Trennlinie, der Knopf über die ganze Breite */
.ag-pl-legend span { display: inline-flex; align-items: center; gap: 7px; }
.ag-pl-legend i { width: 14px; height: 14px; border-radius: 4px; display: inline-block; border: 1.5px solid; box-sizing: border-box; }
.ag-pl-legend .l0 { background: color-mix(in srgb, var(--ag-text) 6%, transparent); border-color: color-mix(in srgb, var(--ag-text2) 40%, transparent); }
.ag-pl-legend .l1 { background: color-mix(in srgb, var(--ag-motion) 36%, transparent); border-color: var(--ag-motion); }
.ag-pl-legend .l2 { background: color-mix(in srgb, var(--ag-error) 42%, transparent); border-color: var(--ag-error); }
.ag-pl-legend .l3 { background: none; border-color: var(--ag-error); border-style: dashed; }
.ag-pl-legend .l4 { width: 21px; height: 14px; border-radius: 7px; background: var(--ag-warning); border-color: var(--ag-warning); color: #fff; display: inline-grid; place-items: center; }
.ag-pl-row .ag-av.open, .ag-pl-tiphead .ag-av.open { background: color-mix(in srgb, var(--ag-motion) 20%, transparent); color: var(--ag-motion-text); }
.ag-pl-side { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.ag-pl-box { padding: 14px; display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.ag-pl-boxhead { display: flex; align-items: center; gap: 10px; min-width: 0; }
.ag-pl-boxhead > b { font-size: 15px; font-weight: 500; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ag-pl-boxname { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.ag-pl-boxname > b { font-size: 15px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ag-pl-boxname > small { font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ag-pl-boxhead > .ag-oav { flex: none; width: 36px; height: 36px; border-radius: 12px; }
.ag-pl-row { display: flex; align-items: center; gap: 10px; padding: 8px 4px; border-bottom: 1px solid var(--ag-divider); min-width: 0; }
.ag-pl-row:last-child { border-bottom: 0; }
.ag-pl-row > .ag-av { flex: none; }
.ag-pl-row .tx { min-width: 0; flex: 1; line-height: 1.25; }
.ag-pl-row .tx b { display: block; font-weight: 500; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ag-pl-row .tx small { color: var(--ag-text2); font-size: 12px; display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ag-pl-row.hit { cursor: pointer; }
.ag-pl-row.pick { background: var(--ag-primary-soft); border-radius: 12px; border-bottom-color: transparent; padding: 8px; }
.ag-pl-row.done { opacity: .62; }
.ag-pl-row .ag-iconbtn { width: 34px; height: 34px; flex: none; }
.ag-pl-note.ag-pl-toolhint { margin: 0 0 10px; align-items: center; flex-wrap: wrap; }
.ag-pl-note.ag-pl-toolhint .ag-btn { margin-left: auto; }
.ag-pl-head + .ag-pl-note { margin-top: 10px; }
/* Handy entsperrt: die Stockwerke behalten die ganze Breite, Schloss und Stift stehen sonst darunter rechtsbündig */
:host([narrow]) .ag-pl-head.unl { flex-wrap: wrap; row-gap: 10px; column-gap: 8px; }
/* Die Stockwerke werden nie zusammengedrückt: passen sie mit den Knöpfen nicht auf eine Zeile, rutschen die Knöpfe darunter (rechtsbündig) */
:host([narrow]) .ag-pl-head.unl > .ag-pl-floors { flex: 1 0 auto; }
:host([narrow]) .ag-pl-head.unl > .ag-pl-headbtns { margin-left: auto; gap: 14px; }
/* Schloss und Stift am Handy mit 12 px Abstand (Wunsch des Nutzers 2026-12-04; vorher 6 px entsperrt, 8 px gesperrt: die Knöpfe waren zu nah, man traf leicht den falschen) */
:host([narrow]) .ag-pl-head:not(.unl) .ag-pl-headbtns { gap: 14px; }
.ag-pl-round.on { color: var(--ag-primary); border-color: var(--ag-primary); }
.ag-pl-sizeall { margin-top: 10px; }
.ag-pl-icons { display: flex; flex-wrap: wrap; gap: 8px; }
.ag-pl-icons > .ag-pl-round.on { background: var(--ag-primary-soft); color: var(--ag-primary); border-color: var(--ag-primary); }
/* Mehr Luft unter dem letzten Kapitel des Stockwerk-Fensters (Wunsch des Nutzers 2026-12-03) */
#ag-plfloor .ag-dlg-body > .ag-chap:last-of-type { margin-bottom: 26px; }
.ag-pl-strip > button > svg, .ag-pl-floors .ag-seg > button > svg { flex: none; margin-right: 6px; }
.ag-pl-note { display: flex; gap: 8px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; background: var(--ag-primary-soft); color: var(--ag-text); font-size: 13px; line-height: 1.35; }
.ag-pl-note > .ag-ic { flex: none; margin-top: 1px; color: var(--ag-primary); }
.ag-pl-note.warn { background: var(--ag-warning-soft); }
.ag-pl-note.warn > .ag-ic { color: var(--ag-warning-text); }
.ag-pl-empty { display: flex; flex-direction: column; align-items: center; gap: 10px; text-align: center; padding: 34px 20px; }
.ag-pl-empty h2 { margin: 0; font-size: 18px; font-weight: 500; }
.ag-pl-empty p { margin: 0; max-width: 460px; }
.ag-pl-empty > .ag-btnrow { justify-content: center; }
.ag-pl-none { padding: 16px 4px; text-align: center; }
/* Bearbeiten: grosses Fenster am Computer, Vollbild auf dem Handy */
dialog.ag-dlg.ag-pl-dlg { width: min(1480px, calc(100vw - 32px)); }
:host(:not([narrow])) dialog.ag-dlg.ag-pl-dlg[open] { height: calc(100vh - 32px); max-height: calc(100vh - 32px); }
.ag-pl-ed { padding-bottom: 0; gap: 12px; }
.ag-pl-sub { color: var(--ag-text2); font-size: 13px; margin-top: -6px; }
.ag-pl-bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.ag-pl-bar .ag-grow { flex: 1 1 auto; }
/* Werkzeuge (1.166.0, Wunsch und Entscheide des Nutzers 2026-12-06): die zweite Leiste steht nur, wenn sie gebraucht wird, linksbündig unter der
   Hauptleiste und berührt sie nie (eigener Abstand); am Computer stehen ihre Wahlen eingerückt unter dem Werkzeug */
.ag-pl-toolbar { flex-direction: column; align-items: stretch; gap: 10px; }
.ag-pl-subbar { align-self: flex-start; }
:host([narrow]) .ag-pl-subbar { width: calc(66.7% - 4px); }
:host([narrow]) .ag-pl-subbar > button { font-size: 12.5px; }
.ag-pl-railsub { display: flex; flex-direction: column; gap: 4px; padding: 4px; border-radius: 12px; background: color-mix(in srgb, var(--ag-text) 6%, transparent); }
.ag-pl-railsub .ag-iconbtn { min-height: 50px; }
/* Rechteck: gestrichelter Rahmen um die ganze Form mit eckigen Griffen; freie Form: runde Ecken und ein Plus zwischen zwei Ecken */
.ag-pl-frame { position: absolute; box-sizing: border-box; border: 1.5px dashed var(--ag-primary); pointer-events: none; }
/* Zuschnitt des Planbilds (2.13.0): im Editor ausserhalb abgedunkelt, im Werkzeug mit Rahmen und Griffen; der Knopf zeigt, dass das Werkzeug offen ist */
.ag-pl-cropdim { fill: rgba(0, 0, 0, .42); pointer-events: none; }
.ag-pl-cropframe { border-width: 2px; }
.ag-pl-stage.edit:has(.ag-pl-cropframe) { cursor: crosshair; }
.ag-btn.ag-toolbtn[data-pe="crop-tool"].on { border-color: var(--ag-primary); color: var(--ag-primary); }
.ag-pl-cropcard { display: grid; gap: 10px; margin-top: 12px; }
.ag-pl-cropstate { margin: 10px 0 0; }
.ag-pl-cropout { margin-top: 10px; }
.ag-pl-h.sq { border-radius: 4px; }
.ag-seg.ag-pl-tools > button { padding: 0 14px; }
:host([narrow]) .ag-seg.ag-pl-tools { display: grid !important; grid-auto-flow: column !important; grid-template-columns: none !important; grid-auto-columns: minmax(0, 1fr) !important; flex: 1 1 auto; width: auto; }
:host([narrow]) .ag-seg.ag-pl-tools > button { font-size: 12.5px; }
/* Stockwerk hinzufügen (1.163.0, Variante C): letzter Knopf der Leiste, Trennstrich davor, grüner Kreis mit weissem Plus */
.ag-seg.ag-pl-strip > button.ag-pl-add { min-width: 46px; padding: 0 8px; margin-left: 7px; color: #fff; }
.ag-seg.ag-pl-strip > button.ag-pl-add::before { content: ""; position: absolute; left: 50%; top: 50%; width: 30px; height: 30px; margin: -15px 0 0 -15px; border-radius: 50%; background: var(--ag-primary); box-shadow: 0 1px 4px rgba(0, 0, 0, .35); }
.ag-seg.ag-pl-strip > button.ag-pl-add::after { content: ""; position: absolute; left: -5px; top: 9px; bottom: 9px; width: 1px; background: var(--ag-divider); }
.ag-seg.ag-pl-strip > button.ag-pl-add > svg { position: relative; margin: 0; }
:host([narrow]) .ag-seg.ag-pl-strip > button.ag-pl-add { min-width: 46px; padding: 0 8px; }
.ag-seg.ag-pl-strip > button.ag-pl-add:hover::before { filter: brightness(1.1); }
.ag-pl-main { position: relative; min-width: 0; }
/* ----- Plan bearbeiten am Computer (1.114.0, Variante A des Mockups docs/mockups/plan-bearbeiten-v1; Wunsch des Nutzers 2026-12-01: "der Plan wirkt so gross,
   die Sensoren haben zu wenig Platz"): Werkzeugleiste links, die Fläche in fester Höhe mit Zoom und Verschieben, ziehbarer Trenner, rechts die Seitenleiste.
   Auf dem Handy bleibt das bisherige Raster (.ag-pl-grid). ----- */
.ag-pl-work { display: grid; grid-template-columns: auto minmax(0, 1fr) 10px var(--pl-side, 420px); gap: 8px; height: clamp(420px, calc(100vh - 300px), 1200px); min-height: 0; }
.ag-pl-rail { display: flex; flex-direction: column; gap: 6px; padding: 6px; border: 1px solid var(--ag-divider); border-radius: 16px; align-self: start; background: var(--ag-card); }
/* Am Computer wie am Handy Symbol und Name (1.164.1, Wunsch des Nutzers 2026-12-06), alle Werkzeuge gleich breit */
.ag-pl-rail .ag-iconbtn { width: 100%; min-width: 64px; height: auto; min-height: 56px; padding: 7px 6px 6px; border-radius: 12px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; }
.ag-pl-rail .ag-iconbtn > span { font-size: 12px; line-height: 1.15; text-align: center; white-space: nowrap; }
.ag-pl-rail .ag-iconbtn.on { background: var(--ag-primary-soft); color: var(--ag-primary); }
.ag-pl-vp { position: relative; min-width: 0; min-height: 0; border: 1px solid var(--ag-divider); border-radius: 16px; overflow: hidden; background: color-mix(in srgb, var(--ag-text2) 9%, var(--ag-card)); touch-action: none; cursor: grab; }
.ag-pl-vp.space, .ag-pl-vp.panning { cursor: grabbing; }
/* Handy (1.116.0): die Fläche hat eine eigene Höhe (der ganze Plan in der Breite, höchstens 58 % der Höhe); im Rollmodus scrollt ein Wischen die Seite */
:host([narrow]) .ag-pl-vpwrap { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.ag-pl-roombtns { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.ag-pl-roombtns .ag-grow { flex: 1 1 auto; }
.ag-pl-zoomrow { display: flex; flex-direction: column; align-items: stretch; gap: 8px; }
:host([narrow]) .ag-pl-vpwrap > .ag-pl-vp { height: clamp(200px, calc((100vw - 34px) * var(--plh, 750) / 1000 + 8px), 58dvh); cursor: default; }
:host([narrow]) .ag-pl-vphint { display: none; }
.ag-pl-vp.scrolly, .ag-pl-vp.scrolly .ag-pl-stage.edit { touch-action: pan-y; }
.ag-pl-vp.scrolly .ag-pl-mk, .ag-pl-vp.scrolly .ag-pl-h, .ag-pl-vp.scrolly .ag-pl-room.sel, .ag-pl-vp.scrolly .ag-pl-rlab.mv { touch-action: none; }
:host([narrow]) .ag-pl-ed > .ag-pl-sub { display: none; }
.ag-pl-vp .ag-pl-main { position: absolute; inset: 0; }
.ag-pl-vp .ag-pl-stage { position: absolute; width: 400px; margin: 0; aspect-ratio: auto; max-width: none; box-shadow: 0 2px 14px rgba(0, 0, 0, .12); }
.ag-pl-vp.space .ag-pl-stage, .ag-pl-vp.panning .ag-pl-stage { pointer-events: none; }
.ag-pl-zoom { position: absolute; right: 12px; bottom: 12px; z-index: 3; display: flex; align-items: center; gap: 2px; padding: 4px; border-radius: 999px; background: var(--ag-card); border: 1px solid var(--ag-divider); box-shadow: 0 2px 10px rgba(0, 0, 0, .14); cursor: default; }
.ag-pl-zoom .ag-iconbtn { width: 34px; height: 34px; }
.ag-pl-zoomin { display: inline-flex; align-items: center; gap: 2px; height: 36px; padding: 0 10px; border-radius: 10px; border: 1px solid var(--ag-divider); background: var(--ag-subtle); font-size: 14px; font-weight: 600; font-variant-numeric: tabular-nums; cursor: text; }
.ag-pl-zoomctl { display: inline-flex; align-items: center; gap: 2px; } /* die Zoom-Knöpfe brechen nie einzeln um */
.ag-pl-card .ag-pl-zoomin { height: 34px; } /* in der Ansicht sind die Zoom-Knöpfe 34 px hoch, im Editor 36 px */
.ag-pl-zoomin:focus-within { border-color: var(--ag-primary); }
.ag-pl-zoomin > input { width: 42px; padding: 0; border: 0; outline: 0; background: none; color: inherit; font: inherit; text-align: right; }
:host([narrow]) .ag-pl-zoomin > input { font-size: 16px; width: 48px; } /* unter 16 px zoomt iOS beim Tippen die Seite */
.ag-pl-vphint { position: absolute; left: 12px; bottom: 12px; z-index: 3; padding: 6px 12px; border-radius: 999px; font-size: 12px; color: var(--ag-text2); background: var(--ag-card); border: 1px solid var(--ag-divider); pointer-events: none; }
/* Am Computer stehen Hinweis und Zoomleiste in einer Zeile (1.166.0): passt beides nicht nebeneinander (schmale Fläche, längere Sprache), rückt der Hinweis
   über die Zoomleiste, statt sie zu verdecken (bis 1.165.x verdeckte er bei rund 1180 px Breite die Zahl des Zooms) */
/* Am Computer: Fläche und darunter eine Zeile mit Hinweis und Zoomleiste (seit 1.168.1 nie mehr auf dem Plan); passt beides nicht, rückt der Hinweis darüber */
.ag-pl-vpcol { display: flex; flex-direction: column; gap: 8px; min-width: 0; min-height: 0; }
.ag-pl-vpcol > .ag-pl-vp { flex: 1 1 0; }
.ag-pl-vpbar { flex: none; display: flex; flex-direction: column; align-items: stretch; gap: 6px; }
.ag-pl-vpbar > .ag-pl-vphint { position: static; padding: 0 4px; border: 0; background: none; }
.ag-pl-grip { position: relative; align-self: stretch; cursor: col-resize; touch-action: none; border-radius: 4px; }
.ag-pl-grip::before { content: ""; position: absolute; left: 3px; right: 3px; top: 0; bottom: 0; border-radius: 3px; background: var(--ag-divider); }
.ag-pl-grip::after { content: ""; position: absolute; left: 1px; right: 1px; top: 50%; height: 56px; transform: translateY(-50%); border-radius: 4px; background: var(--ag-text3); opacity: .55; }
.ag-pl-grip:hover::before, .ag-pl-grip:focus-visible::before { background: var(--ag-primary); }
.ag-pl-work > .ag-pl-side { overflow: auto; min-height: 0; scrollbar-width: thin; padding-right: 2px; }
.ag-pl-work .ag-pl-trayrows { max-height: none; }
.ag-pl-work .ag-pl-row .tx b { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.ag-pl-work .ag-pl-row .tx small { white-space: normal; }
.ag-pl-sidetabs { width: 100%; display: flex; flex: none; }
/* Immer zuoberst angeheftet; der Schatten in der Farbe des Fensters deckt, was darunter durchrollt */
/* Am Handy (1.123.0) und seit 1.164.1 auch unter 1200 px: drei gleich breite Reiter, Symbol über dem Text, der Text darf umbrechen */
:host([compact]) .ag-pl-sidetabs > button { flex: 1 1 0; padding: 6px 4px; font-size: 12.5px; }
:host([compact]) .ag-pl-sidetabs > button > span { white-space: normal; overflow: visible; text-align: center; }
:host(:not([narrow])) .ag-pl-side > .ag-pl-sidetabs { position: sticky; top: 0; z-index: 4; box-shadow: 0 -12px 0 12px var(--ag-card), 0 6px 8px -4px rgba(0,0,0,.18); }
.ag-pl-sidetabs > button { flex: 1 1 auto; justify-content: center; gap: 6px; padding: 0 8px; min-width: 0; }
.ag-pl-sidetabs > button > svg { flex: none; }
/* Abzeichen "3D" am Reiter "Planbild" (2.35.0): violett in der Ecke oben rechts, nur bei einem Stockwerk mit 3D-Modell */
.ag-pl-sidetabs > button[data-badge]::after { content: attr(data-badge); position: absolute; top: 3px; right: 4px; height: 15px; padding: 0 5px; border-radius: 999px; background: #8e24aa; color: #fff;
  font-size: 9.5px; font-weight: 700; line-height: 15px; letter-spacing: .3px; pointer-events: none; }
:host([dark]) .ag-pl-sidetabs > button[data-badge]::after { background: #ab47bc; }
/* Am Computer stehen Symbol und Text in einer Zeile: der Reiter hält rechts Platz frei, sonst läge das Abzeichen auf dem letzten Buchstaben */
:host(:not([compact])) .ag-pl-sidetabs > button[data-badge] { padding-right: 34px; }
.ag-pl-sidetabs > button > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ag-pl-work .ag-pl-box .ag-pl-btns { flex-wrap: wrap; }
/* Knöpfe der gewählten Form und des gewählten Sensors (1.174.0, Meldung des Nutzers 2026-12-08: "nicht schön gleich gross"): alle gleich breit, in
   zwei Spalten; passt der längste Text nicht in eine halbe Karte, untereinander über die ganze Breite. Nie mehr als zwei Spalten, nie zwei Zeilen
   Text; ein einzelner Knopf in der letzten Zeile bleibt eine Spalte breit */
.ag-pl-btns.ag-pl-acts { display: grid; grid-template-columns: repeat(auto-fit, minmax(max(176px, calc(50% - 4px)), 1fr)); gap: 8px; }
.ag-pl-acts > .ag-btn { width: 100%; min-width: 0; justify-content: center; white-space: nowrap; }
:host([narrow]) .ag-pl-btns.ag-pl-acts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
:host([narrow]) .ag-pl-acts > .ag-btn { padding-left: 10px; padding-right: 10px; }
:host([compact]) .ag-pl-work { grid-template-columns: auto minmax(0, 1fr) 10px min(var(--pl-side, 420px), 340px); }
/* Beim Bearbeiten passt die ganze Fläche ins Fenster: ihre Breite folgt der verfügbaren Höhe (Seitenverhältnis des Plans), nie höher als der Bildschirm */
:host(:not([narrow])) .ag-pl-ed .ag-pl-stage.edit { width: min(100%, max(360px, calc((100vh - 370px) * 1000 / var(--plh, 750)))); margin-inline: auto; }
.ag-pl-pad { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.ag-pl-pad .col { display: flex; flex-direction: column; gap: 8px; flex: 1; min-width: 0; align-items: flex-start; }
.ag-pl-dpad { display: grid; grid-template-columns: repeat(3, 46px); grid-template-rows: repeat(3, 46px); gap: 4px; flex: none; }
:host([narrow]) .ag-pl-dpad { grid-template-columns: repeat(3, 52px); grid-template-rows: repeat(3, 52px); }
.ag-pl-dpad button { border: 0; border-radius: 15px; background: var(--ag-subtle); display: grid; place-items: center; color: var(--ag-text); padding: 0; cursor: pointer; touch-action: manipulation; }
.ag-pl-dpad button:active { background: var(--ag-primary-soft); }
.ag-pl-dpad button:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: 2px; }
.ag-pl-dpad button.mid { background: var(--ag-primary); color: #fff; border-radius: 50%; }
.ag-pl-dpad button:disabled { opacity: .4; cursor: default; }
.ag-pl-dpad .up .ag-ic { transform: rotate(-90deg); }
.ag-pl-dpad .dn .ag-ic { transform: rotate(90deg); }
.ag-pl-dpad .lf .ag-ic { transform: rotate(180deg); }
.ag-pl-btns { display: flex; gap: 8px; flex-wrap: wrap; }
/* Filter der Sensorliste und des Fensters eines Bereichs oder einer Zone (1.173.0, Mockup "plan-sensorfilter-v1", Variante A, Entscheid des Nutzers
   2026-12-07): "wo?" als Reiterleiste über die ganze Breite (Symbol, Text darunter, Zahl oben rechts), darunter "Art" mit Pillen und die Zeile "N von M" */
/* Abstand zum Suchfeld 12 px: Ablage und Fenster am Computer stehen in einer Spalte mit 10 px Lücke, das Fenster am Handy ohne */
.ag-pl-filters { display: flex; flex-direction: column; margin-top: 2px; }
:host([narrow]) #ag-plroom .ag-pl-filters { margin-top: 12px; }
.ag-seg.ag-pl-place { display: flex; width: 100%; max-width: 560px; margin: 0 0 2px; }
/* Symbol und Text mittig untereinander, die Zahl als Pille oben rechts im Reiter (1.181.1, Mockup "reiter-zahl-v1", Variante A, Entscheid des Nutzers
   2026-12-08); das Symbol bleibt ein direktes Kind des Reiters wie in jeder Leiste, der Text hat die ganze Breite */
.ag-seg.ag-pl-stack.ag-pl-place > button { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 3px; padding: 7px 2px; white-space: normal; text-align: center; }
.ag-pl-place > button > .ag-pl-tabn { position: absolute; top: 5px; right: 6px; }
/* Der Text liegt über einer unsichtbaren fetten Form (attr(data-t)): bricht der gewählte, fette Reiter um, sind alle gleich hoch, die Leiste springt nie */
.ag-pl-place > button > .ag-pl-tabtx { width: 100%; display: grid; }
.ag-pl-tabtx > span, .ag-pl-tabtx::after { grid-area: 1 / 1; }
.ag-pl-tabtx::after { content: attr(data-t); font-weight: 500; visibility: hidden; }
.ag-pl-tabn { display: inline-block; min-width: 18px; padding: 0 6px; border-radius: 10px; font-size: 12px; line-height: 18px; text-align: center; font-weight: 600;
  font-variant-numeric: tabular-nums; background: var(--ag-divider); color: var(--ag-text2); }
.ag-seg > button.on .ag-pl-tabn { background: var(--ag-primary); color: #fff; }
.ag-pl-kindlbl { margin: 12px 2px 6px; }
.ag-pl-shown { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; margin: 10px 2px 2px; font-size: 13px; }
.ag-pl-shown > .ag-link { padding: 0; min-height: 24px; }
/* Fusszeile: eigenes Kind des Fensters unter dem Rollbereich (seit 1.116.0; als klebende Zeile im Rollbereich blieb auf dem Handy darunter ein Spalt,
   durch den der Inhalt schien, Meldung des Nutzers 2026-12-02). Auf dem Handy eine einzige Zeile: Zähler links, Knöpfe rechts. */
.ag-pl-foot { flex: none; z-index: 4; padding: 12px 22px calc(12px + var(--ag-sb)); display: flex; align-items: center; gap: 10px; flex-wrap: wrap; background: var(--ag-card); border-top: 1px solid var(--ag-divider); }
:host([narrow]) .ag-pl-foot { padding: 8px 12px calc(8px + var(--ag-sbf)); gap: 8px; flex-wrap: wrap; }
.ag-pl-foot .ag-pl-cnt { min-width: 0; font-size: 13.5px; }
.ag-pl-fbtns { display: inline-flex; gap: 10px; }
:host([narrow]) .ag-pl-foot .ag-pl-cnt { flex: 0 1 auto; font-size: 12.5px; white-space: nowrap; }
:host([narrow]) .ag-pl-foot .ag-grow { display: none; }
/* 1.154.0: am Handy Anzahl, Rückgängig und Wiederholen oben, Abbrechen und Speichern gleich breit in eigener Zeile (wie die Aktionen) */
:host([narrow]) .ag-pl-fbtns { flex: 1 1 100%; gap: 8px; }
:host([narrow]) .ag-pl-fbtns > .ag-btn { flex: 1 1 0; justify-content: center; }
:host([narrow]) .ag-pl-fbtns > .ag-btn { height: 40px; padding: 0 14px; }
:host([narrow]) .ag-pl-foot:has(.ag-err) { flex-wrap: wrap; }
dialog#ag-planedit[open] > .ag-pl-ed { flex: 1 1 auto; padding-bottom: 14px; }
.ag-pl-foot .ag-pl-cnt.dirty { display: inline-flex; align-items: center; gap: 8px; }
.ag-pl-foot .ag-pl-cnt.dirty::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--ag-warning); }
.ag-pl-foot .ag-err { color: var(--ag-error); flex: 1 1 100%; font-size: 13px; }
.ag-pl-trayrows { display: flex; flex-direction: column; max-height: min(340px, 38vh); overflow: hidden auto; overscroll-behavior: contain; }
/* Zeilen der Liste "Bereiche und Zonen" unter ihrer Suche (1.176.0): Abstand wie vorher direkt in der Karte */
.ag-pl-roomlist { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
#ag-plfloor .ag-chap > input.ag-input, #ag-plroom .ag-chap > input.ag-input { width: 100%; box-sizing: border-box; }
#ag-plfloor .ag-chap > input.ag-input[data-pe="fl-short"] { width: 140px; }
.ag-pl-drop { border: 2px dashed color-mix(in srgb, var(--ag-primary) 60%, transparent); border-radius: 16px; padding: 14px; display: flex; gap: 14px; align-items: center; background: var(--ag-primary-soft); }
.ag-pl-drop { cursor: pointer; transition: background .15s, border-color .15s; }
/* Eine Datei schwebt über der Fläche: kräftiger Rand, dunklere Fläche (1.177.0) */
.ag-pl-drop.over { border-style: solid; border-color: var(--ag-primary); background: color-mix(in srgb, var(--ag-primary) 24%, transparent); }
.ag-pl-drop .tx small.ag-pl-drophint { color: var(--ag-primary); font-weight: 500; }
.ag-pl-drop .thumb { width: 92px; height: 64px; border-radius: 10px; background: #fbfaf6; border: 1px solid var(--ag-divider); flex: none; overflow: hidden; display: grid; place-items: center; color: var(--ag-text3); }
.ag-pl-drop .thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.ag-pl-drop .tx { font-size: 13.5px; line-height: 1.35; min-width: 0; }
.ag-pl-drop .tx small { color: var(--ag-text2); display: block; margin-top: 2px; }
.ag-pl-sug { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.ag-pl-sug .ag-chip { height: 30px; font-size: 12.5px; padding: 0 11px; }
.ag-pl-floorrow { display: flex; align-items: center; gap: 10px; padding: 8px 4px; border-bottom: 1px solid var(--ag-divider); flex-wrap: wrap; }
.ag-pl-floorrow:last-child { border-bottom: 0; }
/* Stockwerke am Greifer umordnen (1.177.0): dieselbe Linie und dieselbe Markierung wie die Spalten im Fenster "Ansicht" */
.ag-pl-floorlist { position: relative; }
.ag-pl-floorrow .ag-pl-floorgrip { width: 36px; height: 40px; border: 0; background: none; cursor: grab; touch-action: none; color: var(--ag-text2); flex: none; }
.ag-pl-floorlist.sorting, .ag-pl-floorlist.sorting * { cursor: grabbing !important; user-select: none; -webkit-user-select: none; }
.ag-pl-floorrow.drag { background: var(--ag-primary-soft); border-radius: 10px; box-shadow: 0 0 0 6px var(--ag-primary-soft); }
.ag-pl-floorrow.drag .ag-pl-floorgrip { color: var(--ag-primary); }
.ag-pl-floorrow .tx { flex: 1 1 150px; min-width: 0; line-height: 1.25; }
.ag-pl-floorrow .tx b { font-weight: 500; font-size: 14px; }
.ag-pl-floorrow .tx small { display: block; color: var(--ag-text2); font-size: 12px; }
.ag-pl-floorrow .acts { display: flex; gap: 2px; margin-left: auto; }
.ag-pl-floorrow .ag-iconbtn { width: 36px; height: 36px; }
/* Fenster im Plan-Editor: so breit wie jedes Fenster (dialog.ag-wide, 880 px; seit 1.181.0, Wunsch des Nutzers 2026-12-08: "müssen nicht ganz so breit sein";
   1.114.0 bis 1.180.0 so breit wie "Plan bearbeiten"), das Raum-Fenster mit fester Höhe (nur die Liste der Sensoren scrollt, Suche und Knöpfe springen nie).
   Auf dem Handy bleiben sie Vollbild. */
/* Handy (1.117.0, Meldung des Nutzers 2026-12-02: "die Pillen berühren das Textfenster"): die Fenster füllen die Breite, Suche, Pillen und Liste
   haben Abstand, Lage und Schriftgrösse stehen je in einer Zeile, die vier Knöpfe unten in zwei gleichen Spalten */
:host([narrow]) #ag-plroom .ag-pl-sensorpick { margin-top: 10px; }
:host([narrow]) .ag-seg.ag-pl-lblpos { display: grid !important; grid-template-columns: repeat(4, minmax(0, 1fr)) !important; }
:host([narrow]) .ag-seg.ag-pl-lblpos > button, :host([narrow]) .ag-pl-lblsize > .ag-seg > button { font-size: 12.5px; padding: 0 2px; min-width: 0; }
:host([narrow]) .ag-pl-lblgrid { grid-template-columns: minmax(0, 1fr); gap: 6px; }
:host([narrow]) .ag-pl-lblgrid > .ag-seg, :host([narrow]) .ag-pl-lblsize > .ag-seg { margin-bottom: 6px; }
:host([narrow]) .ag-pl-lblsize > .ag-seg { display: grid !important; grid-template-columns: repeat(5, minmax(0, 1fr)) !important; }
:host([narrow]) .ag-dlg-btns.ag-pl-roombtns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
:host([narrow]) .ag-pl-roombtns .ag-grow { display: none; }
:host([narrow]) .ag-pl-roombtns > .ag-btn { justify-content: center; min-width: 0; }
:host(:not([narrow])) dialog#ag-plroom[open] { height: min(92vh, 900px); }
:host(:not([narrow])) #ag-plroom > .ag-dlg-body { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; gap: 14px; }
.ag-pl-roomtop > .ag-chap { margin-top: 0; }
.ag-pl-roomtop { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px 28px; align-items: start; }
:host([narrow]) .ag-pl-roomtop { grid-template-columns: minmax(0, 1fr); }
:host(:not([narrow])) #ag-plroom .ag-pl-roombody > .ag-chap:last-of-type { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; gap: 10px; }
:host(:not([narrow])) #ag-plroom .ag-pl-sensorpick { flex: 1 1 0; min-height: 120px; max-height: none; }
#ag-plroom .ag-pl-sensorpick .ag-pl-row .tx b { white-space: normal; }
#ag-plroom .ag-pl-sensorpick .ag-pl-row .tx small { white-space: normal; }
.ag-pl-lblrow { margin: 0; }
.ag-pl-imgrow { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 10px; align-items: center; }
.ag-pl-imglab { grid-column: 1 / -1; font-size: 13px; color: var(--ag-text2); }
.ag-pl-imgrange { width: 100%; min-width: 0; min-height: 28px; accent-color: var(--ag-primary); touch-action: pan-y; }
.ag-pl-imgnum { display: inline-flex; align-items: center; gap: 4px; }
.ag-pl-imgnum input { width: 84px; height: 36px; box-sizing: border-box; padding: 0 8px; border-radius: 10px; border: 1px solid var(--ag-divider); background: var(--ag-card, transparent); color: var(--ag-text); font: inherit; text-align: right; }
/* Der Platz der Einheit ist immer da (auch leer): alle Zahlfelder stehen links und rechts in einer Flucht (Wunsch des Nutzers 2026-12-03) */
.ag-pl-imgnum small { flex: none; width: 14px; color: var(--ag-text3); }
/* Alarm auf dem Plan abspielen (1.121.0, replay.js; Mockup alarm-wiedergabe-v1, Variante B) */
dialog.ag-dlg.ag-rp-dlg { padding: 0; }
dialog.ag-dlg.ag-rp-dlg[open] { display: flex; flex-direction: column; overflow: hidden; }
.ag-rp { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; }
.ag-rp-head { flex: none; padding: 20px 72px 10px 22px; }
.ag-rp-head .ag-ttl { margin: 0; }
.ag-rp-sub { margin: 4px 0 0 60px; font-size: 13.5px; }
.ag-rp-body { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 4px 22px 16px; }
.ag-rp-foot { flex: none; display: flex; gap: 10px; padding: 12px 22px calc(12px + var(--ag-sb)); border-top: 1px solid var(--ag-divider); background: var(--ag-card); }
.ag-rp-cols { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 20px; align-items: start; }
.ag-rp-main { min-width: 0; }
.ag-rp-top { margin-bottom: 10px; }
.ag-rp-top:empty { display: none; }
.ag-rp-floors { max-width: 100%; }
.ag-rp-dot { min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px; background: var(--ag-motion); color: #fff; font-size: 11px; font-weight: 700; font-style: normal; display: inline-grid; place-items: center; }
.ag-rp-dot.r { background: var(--ag-error); }
/* Der Plan folgt am Computer der Höhe des Fensters (wie die Ansicht), nie breiter als die Spalte */
.ag-rp-stage { display: flex; justify-content: center; }
.ag-rp-stage .ag-pl-stage { width: 100%; border: 1px solid var(--ag-divider); border-radius: 14px; overflow: hidden; }
:host(:not([narrow])) .ag-rp-stage .ag-pl-stage { width: min(100%, calc((100vh - 500px) * 1000 / var(--plh, 750))); min-width: 320px; }
.ag-rp-stage .ag-pl-mk { cursor: default; }
.ag-rp-stage .ag-pl-room { cursor: default; }
.ag-pl-room.past { fill: color-mix(in srgb, var(--ag-motion) 10%, transparent); stroke: color-mix(in srgb, var(--ag-motion) 50%, transparent); stroke-width: 1.5; stroke-dasharray: 5 4; }
.ag-pl-mk.past { border-color: color-mix(in srgb, var(--ag-motion) 65%, var(--ag-divider)); border-style: dashed; color: var(--ag-motion-text); }
/* Sensor des Alarms ohne eigenen Platz: gestrichelt in der Mitte seiner Form */
.ag-pl-mk.ag-rp-ghost { border-style: dashed; border-width: 2px; }
.ag-rp-trail { fill: none; stroke: var(--ag-error); stroke-width: 3; stroke-dasharray: 2 9; stroke-linecap: round; opacity: .8; pointer-events: none; }
.ag-rp-n { position: absolute; top: -9px; right: -9px; min-width: 18px; height: 18px; padding: 0 4px; box-sizing: border-box; border-radius: 9px; background: var(--ag-error); color: #fff; font-size: 11px; font-weight: 700; line-height: 18px; text-align: center; box-shadow: 0 0 0 2px var(--ag-card); }
.ag-rp-n.in { position: static; flex: none; display: inline-block; box-shadow: none; }
.ag-rp-hint { display: flex; gap: 8px; align-items: flex-start; margin: 0 0 10px; padding: 8px 12px; border-radius: 12px; background: var(--ag-subtle); color: var(--ag-text2); font-size: 13px; line-height: 1.35; }
.ag-rp-hint .ag-ic { flex: none; margin-top: 1px; color: var(--ag-primary); }
.ag-rp-hint.warn { background: var(--ag-warning-soft, color-mix(in srgb, var(--ag-warning) 14%, transparent)); }
.ag-rp-hint.warn .ag-ic { color: var(--ag-warning); }
.ag-rp-notes { margin: 0 0 10px; border-radius: 12px; background: var(--ag-subtle); color: var(--ag-text2); font-size: 13px; }
.ag-rp-notes.warn { background: color-mix(in srgb, var(--ag-warning) 14%, transparent); }
.ag-rp-notesbtn { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 36px; padding: 4px 8px 4px 12px; border: 0; border-radius: 12px; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.ag-rp-notesbtn > span:first-of-type { flex: 1 1 auto; min-width: 0; }
.ag-rp-notesbtn > .ag-ic { flex: none; color: var(--ag-primary); }
.ag-rp-notes.warn .ag-rp-notesbtn > .ag-ic { color: var(--ag-warning); }
.ag-rp-notesbtn .ag-cbtn { flex: none; transition: transform .15s; }
.ag-rp-notes.open .ag-rp-notesbtn .ag-cbtn { transform: rotate(90deg); }
.ag-rp-notesbtn:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: -2px; }
.ag-rp-notes ul { margin: 0; padding: 2px 14px 10px 36px; line-height: 1.4; }
.ag-rp-notes li + li { margin-top: 4px; }
.ag-rp-notes li.warn { color: var(--ag-warning-text); }
.ag-rp-tl { margin-top: 14px; }
.ag-rp-bar { position: relative; height: 34px; }
.ag-rp-track { position: absolute; left: 0; right: 0; top: 15px; height: 5px; border-radius: 3px; background: color-mix(in srgb, var(--ag-text2) 22%, transparent); }
.ag-rp-fill { position: absolute; left: 0; top: 15px; height: 5px; border-radius: 3px; background: var(--ag-primary); pointer-events: none; }
.ag-rp-lead { position: absolute; left: 0; top: 9px; height: 17px; border-radius: 4px 0 0 4px; border-right: 2px solid var(--ag-error); background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--ag-text2) 14%, transparent) 0 5px, transparent 5px 10px); pointer-events: none; }
.ag-rp-tick { position: absolute; top: 8px; width: 3px; height: 19px; margin-left: -1px; border-radius: 2px; background: var(--ag-motion); pointer-events: none; }
.ag-rp-tick.r { background: var(--ag-error); }
.ag-rp-tick.g { background: var(--ag-success, #2e7d32); }
.ag-rp-tick.s { background: var(--ag-text3); }
.ag-rp-tick.p { opacity: .55; }
/* Der Schieber liegt über Leiste und Marken: die Spur ist durchsichtig, nur der Griff ist zu sehen */
.ag-rp-range { position: absolute; left: -11px; right: -11px; top: 0; width: calc(100% + 22px); height: 34px; margin: 0; padding: 0; background: transparent; -webkit-appearance: none; appearance: none; cursor: pointer; touch-action: pan-y; }
.ag-rp-range::-webkit-slider-runnable-track { background: transparent; height: 34px; }
.ag-rp-range::-moz-range-track { background: transparent; height: 34px; }
.ag-rp-range::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 22px; height: 22px; margin-top: 6px; border-radius: 50%; background: var(--ag-card); border: 3px solid var(--ag-primary); box-shadow: 0 1px 4px rgba(0,0,0,.3); }
.ag-rp-range::-moz-range-thumb { width: 16px; height: 16px; border-radius: 50%; background: var(--ag-card); border: 3px solid var(--ag-primary); box-shadow: 0 1px 4px rgba(0,0,0,.3); }
.ag-rp-range:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: 2px; border-radius: 8px; }
.ag-rp-times { position: relative; display: flex; justify-content: space-between; color: var(--ag-text2); font-size: 12px; margin-top: 2px; font-variant-numeric: tabular-nums; }
.ag-rp-leadlab { position: absolute; top: 0; transform: translateX(-50%); color: var(--ag-error); font-weight: 600; white-space: nowrap; }
.ag-rp-ctl { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 14px; margin-top: 10px; }
.ag-rp-btns { display: flex; align-items: center; gap: 8px; }
.ag-rp-btns .ag-iconbtn { width: 40px; height: 40px; border: 1px solid var(--ag-divider); border-radius: 50%; }
.ag-rp-btns .ag-rp-play { width: 48px; height: 48px; background: var(--ag-primary); border-color: var(--ag-primary); color: #fff; }
.ag-rp-btns .ag-rp-play.ag-running { background: var(--ag-error); border-color: var(--ag-error); color: #fff; }
.ag-rp-now { font-variant-numeric: tabular-nums; }
.ag-rp-follow { display: flex; align-items: center; justify-content: flex-start; gap: 12px; margin-top: 12px; cursor: pointer; width: fit-content; max-width: 100%; }
.ag-rp-follow > .ag-toggle { flex: none; order: -1; }
.ag-rp-follow > span { display: flex; flex-direction: column; flex: 0 1 auto; min-width: 0; text-align: left; }
.ag-rp-follow b { font-weight: 500; }
.ag-rp-follow small { font-size: 12.5px; }
.ag-rp-legend { display: flex; flex-wrap: wrap; gap: 8px 16px; margin-top: 12px; color: var(--ag-text2); font-size: 12.5px; align-items: center; }
.ag-rp-legend > span { display: inline-flex; align-items: center; gap: 6px; }
.ag-rp-legend i { width: 14px; height: 14px; border-radius: 4px; box-sizing: border-box; }
.ag-rp-legend .l1 { background: color-mix(in srgb, var(--ag-motion) 40%, transparent); border: 1px solid var(--ag-motion); }
.ag-rp-legend .l2 { background: color-mix(in srgb, var(--ag-motion) 12%, transparent); border: 1px dashed var(--ag-motion); }
.ag-rp-legend .l3 { background: var(--ag-error); }
.ag-rp-legend .l4 { border: 1px dashed var(--ag-error); }
.ag-rp-side { min-width: 0; display: flex; flex-direction: column; }
.ag-rp-sidet { margin: 0 0 8px; font-size: 15px; font-weight: 600; }
.ag-rp-list { list-style: none; margin: 0; padding: 0; max-height: calc(100vh - 250px); overflow: hidden auto; }
.ag-rp-list > li + li { border-top: 1px solid var(--ag-divider); }
.ag-rp-ev { display: flex; align-items: center; gap: 10px; width: 100%; padding: 9px 8px; border: 0; border-radius: 12px; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.ag-rp-ev:hover { background: var(--ag-subtle); }
.ag-rp-ev:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: -2px; }
.ag-rp-ev.cur { background: var(--ag-primary-soft); }
.ag-rp-ev.fut { opacity: .45; }
.ag-rp-evt { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
.ag-rp-evt b { font-weight: 500; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.ag-rp-evt small { color: var(--ag-text2); font-size: 12px; }
.ag-rp-ev time { flex: none; color: var(--ag-text2); font-size: 12px; font-variant-numeric: tabular-nums; }
.ag-rp-empty { display: grid; justify-items: center; gap: 12px; padding: 48px 16px; text-align: center; color: var(--ag-text2); }
.ag-rp-empty .ag-oav { width: 56px; height: 56px; border-radius: 18px; }
.ag-rp-wait { padding: 48px 16px; text-align: center; }
:host([narrow]) .ag-rp-head { padding: 14px 64px 8px 14px; }
:host([narrow]) .ag-rp-sub { margin-left: 0; }
:host([narrow]) .ag-rp-body { padding: 4px 12px 14px; }
:host([narrow]) .ag-rp-foot { padding: 8px 12px calc(8px + var(--ag-sbf)); }
:host([narrow]) .ag-rp-foot .ag-btn { flex: 1 1 0; }
:host([narrow]) .ag-rp-foot .ag-grow { display: none; }
:host([narrow]) .ag-rp-cols { grid-template-columns: minmax(0, 1fr); gap: 16px; }
:host([narrow]) .ag-rp-list { max-height: none; }
:host([narrow]) .ag-seg.ag-rp-speed { width: 100%; display: grid !important; grid-template-columns: repeat(4, minmax(0, 1fr)) !important; }
:host([narrow]) .ag-rp-stage { padding: 0 10px; }
:host([narrow]) .ag-rp-follow { width: auto; }
:host([narrow]) .ag-rp-ctl .ag-grow { display: none; }
/* Am Handy steht das Schild des Alarms unter dem Text, sonst bliebe für den Titel nur ein Drittel der Breite */
:host([narrow]) .ag-inc[data-alarm] .ag-inc-head { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; row-gap: 6px; }
:host([narrow]) .ag-inc[data-alarm] .ag-inc-head > .ag-inc-tags { grid-area: 2 / 2; justify-self: start; }
.ag-inc-tags { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; flex: none; max-width: 100%; }
:host([narrow]) .ag-inc[data-alarm] .ag-inc-arrow { grid-area: 1 / 3; }
.ag-inc-foot > .ag-inc-replay { margin-right: auto; }
:host([narrow]) .ag-inc-foot > .ag-inc-replay { grid-column: 1 / -1; margin: 0; }
/* Reiter mit Symbol über dem Text (1.121.0): Schriftgrösse und Lage haben vier bis fünf Reiter, nebeneinander hätten Symbol und Text auf dem Handy keinen Platz */
.ag-seg.ag-pl-stack > button { flex-direction: column; gap: 2px; height: auto; min-height: 50px; padding: 6px 2px; line-height: 1.15; }
.ag-seg.ag-pl-stack > button .ag-ic { flex: none; }
.ag-seg.ag-pl-mode > button { gap: 6px; }
/* Der erste Reiter ("Wie in Ansicht") ist länger als die anderen: die Breite folgt dem Text */
.ag-seg.ag-pl-marklabel.ag-pl-stack > button { flex: 1 1 auto; min-width: 0; padding: 6px 6px; font-size: 13px; white-space: normal; text-align: center; }
.ag-pl-lblpos { width: 100%; display: flex; }
.ag-pl-lblpos > button { flex: 1 1 0; justify-content: center; }
.ag-pl-sensorpick { display: flex; flex-direction: column; max-height: 280px; overflow: hidden auto; border: 1px solid var(--ag-divider); border-radius: 12px; padding: 2px 10px; }
.ag-pl-sensorpick .ag-pl-row { cursor: pointer; }
.ag-pl-sensorpick .ag-box { margin: 0; flex: none; width: 24px; height: 24px; }
@media (prefers-reduced-motion: reduce) { .ag-pl-mk, .ag-pl-room { transition: none; } }
:host([narrow]) .ag-ov-tools .ag-seg[data-seg="layout"] { order: 0; flex: 1 1 100%; width: 100%; }
.ag-ov-tools[data-layout="plan"] [data-list="group"] { display: none; }
/* Fenster mit Listen als sortierbare Tabellen (1.160.0, Wunsch und Entscheide des Nutzers 2026-12-06, Mockup "listen-tabelle-v1"): Routinen und Töne wie
   die Tabellen der Backups und HealthCheck-Dienste (Kopf klebt unter Titel und Suche, am Handy die Spalten in einer Zeile und die runden Knöpfe darunter).
   Breite: wie jedes Fenster dialog.ag-wide (880 px); 1.160.0 machte die Listen 1040 px breit, seit 1.160.1 wieder wie vorher (Wunsch des Nutzers 2026-12-06) */
.ag-ltwrap { overflow: visible; padding: 0; }
.ag-poptable th { padding: 0; height: 46px; position: sticky; top: calc(var(--ag-pophead, 22px) - 22px); z-index: 2; background: var(--ag-card); box-shadow: 0 1px 0 var(--ag-divider); }
.ag-ltwrap .ag-poptable tr:first-child th:first-child { border-top-left-radius: 17px; }
.ag-ltwrap .ag-poptable tr:first-child th:last-child { border-top-right-radius: 17px; }
.ag-poptable .ag-sortbtn { padding: 14px; }
.ag-poptable td { padding-top: 10px; padding-bottom: 10px; vertical-align: middle; }
.ag-poptable tr:last-child td { border-bottom: 0; }
.ag-poptable td.ag-acts { width: 1%; white-space: nowrap; padding-right: 12px; }
.ag-poptable td.ag-acts .ag-wf-btns { justify-content: flex-end; }
.ag-poptable .ag-settx b { font-weight: 500; overflow-wrap: anywhere; }
.ag-poptable .ag-settx small { display: block; }
.ag-rttable th.ag-rt-on, .ag-rttable td.ag-rt-on { width: 1%; }
.ag-rttable td.ag-rt-on { padding-right: 4px; }
.ag-rttable .ag-settx .ag-rt-m { display: none; }
.ag-rttable { table-layout: fixed; }
.ag-rttable th.ag-rt-on { width: 68px; } .ag-rttable th.ag-rt-on .ag-sortbtn { padding-right: 0; } .ag-rttable th.ag-rt-name { width: 190px; } .ag-rttable th.ag-rt-then { width: 180px; } .ag-rttable th.ag-rt-acts { width: 232px; } /* 880 px: Wann nimmt den Rest */
.ag-rttable td { overflow-wrap: break-word; } /* nur trennen, was allein nicht in die Zeile passt: "Ausgangsverzögerung" bleibt ganz */
.ag-rttable .ag-rt-clamp { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.ag-rttable tr.dim > td:not(.ag-rt-on):not(.ag-acts) { opacity: .55; }
.ag-rttable td.ag-rt-when, .ag-rttable td.ag-rt-then { font-size: 13px; }
.ag-rttable .ag-rt-sub { display: block; font-size: 12px; margin-top: 3px; }
.ag-poptable .ag-settx { min-width: 0; } /* in der Tabelle bestimmt die Spalte die Breite (sonst ragt der Name bei 880 px in "Wann", 1.160.1) */
.ag-rttable .ag-rttags { margin-top: 4px; }
.ag-cstable .ag-cs-ton { display: flex; align-items: center; gap: 12px; }
.ag-cstable .ag-settx .ag-cs-m { display: none; }
.ag-cstable td.ag-cs-len, .ag-cstable td.ag-cs-size { white-space: nowrap; font-size: 13px; font-variant-numeric: tabular-nums; }
.ag-cstable td.ag-cs-used { font-size: 13px; }
.ag-csedit-in { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
.ag-csedit-in .ag-settx { flex: 1 1 220px; min-width: 0; }
.ag-cs-up { margin-top: 12px; }
:host([narrow]) .ag-poptable, :host([narrow]) .ag-poptable tbody { display: block; width: 100%; }
:host([narrow]) .ag-poptable tr { display: flex; flex-wrap: wrap; align-items: center; border-bottom: 1px solid var(--ag-divider); }
:host([narrow]) .ag-poptable tr:last-child { border-bottom: 0; }
:host([narrow]) .ag-ltwrap .ag-poptable tr:first-child { position: sticky; top: calc(var(--ag-pophead, 22px) - 22px); z-index: 2; background: var(--ag-card); border-radius: 17px 17px 0 0; box-shadow: 0 1px 0 var(--ag-divider); border-bottom: 0; }
:host([narrow]) .ag-ltwrap .ag-poptable tr:first-child th { position: static; box-shadow: none; background: transparent; border-radius: inherit; }
:host([narrow]) .ag-poptable th, :host([narrow]) .ag-poptable td { border-bottom: 0; height: auto; }
:host([narrow]) .ag-poptable .ag-sortbtn { padding: 14px 8px; font-size: 10.5px; letter-spacing: 0; }
:host([narrow]) .ag-poptable td { padding: 10px 8px; }
:host([narrow]) .ag-poptable td.ag-acts { flex: 0 0 100%; width: auto; padding: 0 12px 12px; }
:host([narrow]) .ag-poptable td.ag-acts .ag-wf-btns { width: 100%; justify-content: flex-end; gap: 14px; margin: 0; }
:host([narrow]) .ag-rttable .ag-rt-when, :host([narrow]) .ag-rttable .ag-rt-then, :host([narrow]) .ag-rttable th.ag-rt-acts { display: none; }
:host([narrow]) .ag-rttable .ag-rt-on { flex: none; width: auto; padding-left: 12px; }
:host([narrow]) .ag-rttable .ag-rt-name { flex: 1 1 0; min-width: 0; }
:host([narrow]) .ag-rttable { table-layout: auto; }
:host([narrow]) .ag-rttable .ag-settx .ag-rt-m { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12.5px; }
:host([narrow]) .ag-cstable .ag-cs-len, :host([narrow]) .ag-cstable .ag-cs-used, :host([narrow]) .ag-cstable th.ag-cs-acts { display: none; }
:host([narrow]) .ag-cstable .ag-cs-name { flex: 1 1 0; min-width: 0; padding-left: 12px; }
:host([narrow]) .ag-cstable .ag-cs-size { flex: 0 0 auto; padding-right: 12px; text-align: right; }
:host([narrow]) .ag-cstable th.ag-cs-size .ag-sortbtn { justify-content: flex-end; }
:host([narrow]) .ag-cstable .ag-settx .ag-cs-m { display: block; font-size: 12.5px; }
:host([narrow]) .ag-cstable tr.ag-csedit td { flex: 1 1 100%; }

/* ----- Kameras (2.48.0, Mockup kameras-v1) ----- */
.ag-tint-cams { --ag-tint: #00838f; }
:host([dark]) .ag-tint-cams { --ag-tint: #4fb3bf; }
:host { --ag-cam: #00838f; }
:host([dark]) { --ag-cam: #4fb3bf; }
.ag-tag.cam { color: var(--ag-cam); background: color-mix(in srgb, var(--ag-cam) 16%, transparent); }
.ag-oav.ag-camwarnic.on { background: var(--ag-warning-soft); color: var(--ag-warning-text); }
.ag-oav.ag-camokic.on { background: var(--ag-success-soft); color: var(--ag-success); }
/* Ein Bild: immer 16:9, das ganze Bild füllt die Fläche; was darauf steht, ist auf jedem Bild lesbar (dunkler Grund) */
.ag-cam { position: relative; display: block; width: 100%; aspect-ratio: 16 / 9; border-radius: 14px; overflow: hidden; background: #0b0d0f; flex: none; }
.ag-cam > img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; -webkit-user-select: none; user-select: none; }
.ag-cam > img[hidden] { display: none; }
.ag-cam.big > img, .ag-film-img > img { object-fit: contain; }
/* Film als Video (2.59.0): es liegt über dem Vollbild und erscheint erst, wenn es sein erstes Bild hat; bis dahin steht das Vollbild da */
.ag-film-img > .ag-film-vid { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; display: block; visibility: hidden; pointer-events: none; background: transparent; }
.ag-film.vready .ag-film-img > .ag-film-vid { visibility: visible; }
.ag-film-note { margin: 8px 2px 0; line-height: 1.4; } .ag-film-note[hidden] { display: none; }
.ag-cam.gone > img { filter: grayscale(1) brightness(.35) blur(2px); }
.ag-cam > .ag-ld { background: transparent; }
.ag-cam-b { position: absolute; display: inline-flex; align-items: center; gap: 6px; padding: 3px 9px; border-radius: 999px; background: rgba(0,0,0,.6); color: #fff; font-size: 12px; line-height: 1.35; white-space: nowrap; font-variant-numeric: tabular-nums; pointer-events: none; }
.ag-cam-b[hidden] { display: none; }
.ag-cam-b.tl { left: 8px; top: 8px; } .ag-cam-b.bl { left: 8px; bottom: 8px; } .ag-cam-b.br { right: 8px; bottom: 8px; }
.ag-cam-b.live::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: #ff5a52; }
.ag-cam-b.ico { width: 34px; height: 34px; padding: 0; justify-content: center; }
.ag-cam-msg { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 4px; padding: 0 10px; text-align: center; color: #ffb74d; font-size: 14px; }
.ag-cam-msg[hidden] { display: none; }
.ag-cam-msg b { font-weight: 500; }
.ag-cam-msg small { color: #d0d0d0; font-size: 12.5px; }
.ag-cam.off > .ag-cam-msg { color: #cfd8dc; }
.ag-campills { display: flex; flex-wrap: wrap; gap: 6px; }
.ag-campill { display: inline-flex; align-items: center; gap: 5px; max-width: 100%; min-height: 23px; padding: 2px 10px; border-radius: 999px; font-size: 12.5px; line-height: 1.3; background: color-mix(in srgb, var(--ag-text) 9%, transparent); color: color-mix(in srgb, var(--ag-text) 78%, transparent); overflow-wrap: anywhere; }
.ag-campill.cam { background: color-mix(in srgb, var(--ag-cam) 16%, transparent); color: var(--ag-cam); flex: none; max-width: 48%; }
.ag-campill.ok { background: var(--ag-success-soft); color: var(--ag-success); }
.ag-campill.err { background: var(--ag-error-soft); color: var(--ag-error); }
.ag-campill.warn { background: var(--ag-warning-soft); color: var(--ag-warning-text); }
.ag-camwarn, .ag-camli-tx > small.warn { color: var(--ag-warning-text) !important; font-weight: 500; }

/* Kapitel unter Konfiguration › Anlage */
.ag-camrow .ag-settx { min-width: 0; }
.ag-camopts { display: flex; flex-wrap: wrap; gap: 10px 24px; margin-top: 10px; align-items: center; }
.ag-camopt { display: inline-flex; align-items: center; gap: 10px; color: var(--ag-text2); font-size: 13.5px; }
.ag-camopt > .ag-seg { color: var(--ag-text); }
.ag-camopt > select { min-width: 120px; }
/* "Läuft" (2.52.0, Wunsch des Nutzers): Immer = nicht scharf (grün) und scharf (rot), Nur scharf = rot; dieselben Farben wie beim Abstand des Selbsttests */
.ag-seg[data-seg="cam-past_always"] > button > svg { color: var(--ag-success); flex: none; margin-right: -4px; }
.ag-seg[data-seg="cam-past_always"] > button > svg:last-of-type { color: var(--ag-error); margin-right: 0; }
.ag-camnote { display: flex; gap: 9px; align-items: center; margin-top: 12px; padding: 9px 12px; border-radius: 12px; background: var(--ag-subtle); color: var(--ag-text2); font-size: 13px; line-height: 1.4; }
.ag-camsum .ag-settx { min-width: 0; }
:host([narrow]) .ag-camrow { flex-wrap: wrap; row-gap: 0; }
/* Am Handy Beschriftung links, Bedienung rechts, eine je Zeile, über die ganze Breite der Karte */
:host([narrow]) .ag-camrow .ag-settx { display: contents !important; }
:host([narrow]) .ag-camrow .ag-settx > b { flex: 1 1 calc(100% - 160px); min-height: var(--ag-tile); display: flex; align-items: center; min-width: 0; }
:host([narrow]) .ag-camrow .ag-settx > small { flex: 1 1 100%; margin-top: 6px; }
:host([narrow]) .ag-camopts { flex: 1 1 100%; flex-direction: column; align-items: stretch; gap: 10px; }
:host([narrow]) .ag-camopt { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px; min-height: 44px; }
:host([narrow]) .ag-camopt > .ag-seg, :host([narrow]) .ag-camopt > .ag-seg:has(> button:nth-child(5)) { display: flex; width: auto; min-width: 0; }
:host([narrow]) .ag-camopt > .ag-seg > button { min-width: 44px; padding: 0 10px; }
/* Vier kurze Werte ("1 3 5 10") stehen neben ihrer Beschriftung in einer Zeile, nicht als 2 × 2 (2.51.0) */
:host([narrow]) .ag-camopt > .ag-seg.small:not(.ag-subs):has(> button:nth-child(4)):not(:has(> button:nth-child(5))) { display: flex; }
.ag-camspan { margin-top: 10px; }
.ag-camstep > .ag-camopts { margin-top: 0; }
.ag-camstep > .ag-ef-row { margin-top: 18px; }
:host([narrow]) .ag-camopt:has(> .ag-seg > button:nth-child(5)) { grid-template-columns: minmax(0, 1fr); gap: 6px; }
:host([narrow]) .ag-camopt > .ag-seg:has(> button:nth-child(5)) > button { flex: 1; padding: 0 4px; }
:host([narrow]) .ag-camopt > select { max-width: 190px; min-width: 140px; }
:host([narrow]) .ag-camnote { flex: 1 1 100%; }
/* Zeitstrahl aus PastVision (türkis) und dem Alarm (rot), dazwischen die Glocke (2.49.0), seit 2.50.0 immer zu sehen */
.ag-camfilm { margin-top: 10px; color: var(--ag-text); line-height: 1.45; }
.ag-camfilm p, .ag-camfilm > .ag-bk-sub + p { margin: 2px 0 0; color: var(--ag-text2); }
.ag-camsub { display: flex; align-items: flex-start; gap: 14px; margin-top: 16px; }
.ag-camsub > .ag-toggle { order: 2; margin-left: auto; flex: none; }
.ag-camsub > div { min-width: 0; }
.ag-camsub b { display: block; font-size: 14px; font-weight: 500; color: var(--ag-text); }
.ag-camsub small { display: block; margin-top: 2px; color: var(--ag-text2); font-size: 13px; line-height: 1.45; }
.ag-camslow { display: block; margin-top: 4px; color: var(--ag-warning-text); }
.ag-camline { display: flex; align-items: flex-start; margin: 16px 0 4px; color: var(--ag-text); }
.ag-camline > label { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.ag-camline > label::before { content: ""; height: 6px; margin: 9px 0 6px; background: var(--ag-error); border-radius: 0 3px 3px 0; }
.ag-camline > .past::before { background: var(--ag-cam); border-radius: 3px 0 0 3px; }
.ag-camline > .past.none::before { background: var(--ag-divider); }
.ag-camline > label > small { color: var(--ag-text2); font-size: 12.5px; }
/* Die Glocke braucht nur oben Platz: darunter liegt zwischen den beiden Feldern derselbe Abstand wie zwischen zwei Knöpfen */
.ag-camline > label > select { width: auto; } .ag-camline > .past > select { margin-right: -8px; } .ag-camline > .main > select { margin-left: -8px; } .ag-camline > .main > small { margin-left: -8px; }
.ag-camline + .ag-camopts, .ag-camsub + .ag-camopts { margin-top: 16px; }
.ag-campace { display: block; margin-top: 8px; font-size: 13px; line-height: 1.45; }
.ag-camline-bell { width: 24px; height: 24px; border-radius: 50%; background: var(--ag-error); color: #fff; display: grid; place-items: center; flex: none; }
:host([narrow]) .ag-camfilm, :host([narrow]) .ag-camline { flex: 1 1 100%; min-width: 0; }
:host([narrow]) .ag-camline > label > select { padding-left: 11px; padding-right: 30px; background-position: right 10px center; }

/* Fenster */
:host(:not([narrow])) dialog.ag-camdlg { width: min(1020px, calc(100vw - 32px)); }
.ag-camlis { display: flex; flex-direction: column; }
.ag-camli { display: grid; grid-template-columns: 176px minmax(0, 1fr) auto; gap: 16px; align-items: center; padding: 14px 0; border-top: 1px solid var(--ag-divider); }
.ag-camli:first-child { border-top: 0; }
/* Umordnen am Greifer (2.52.0), wie im Fenster "Ansicht" */
.ag-camlis { position: relative; } .ag-camlis.sort { padding-top: 6px; }
.ag-camlis.sort > .ag-camli { grid-template-columns: 176px minmax(0, 1fr) auto 44px; }
.ag-camli > .ag-colgrip { width: 44px; height: 44px; cursor: grab; touch-action: none; color: var(--ag-text2); border-color: transparent; background: transparent; }
.ag-camlis.sorting, .ag-camlis.sorting * { cursor: grabbing !important; user-select: none; -webkit-user-select: none; }
.ag-camli.drag { background: var(--ag-primary-soft); border-top-color: transparent; border-radius: 10px; box-shadow: 0 0 0 6px var(--ag-primary-soft); }
.ag-camli.drag > .ag-colgrip { color: var(--ag-primary); }
.ag-camsort { display: flex; align-items: center; gap: 8px; margin: 6px 0 0; } .ag-camsort > svg { flex: none; }
.ag-camli .ag-cam-msg { font-size: 12px; gap: 2px; } .ag-camli .ag-cam-msg small { display: none; }
.ag-camli-tx > b { display: block; font-weight: 500; font-size: 15px; }
.ag-camli-tx > small { display: block; margin-top: 2px; color: var(--ag-text2); font-size: 12.5px; }
.ag-camli-tx > .ag-campills { margin-top: 8px; }
:host([narrow]) .ag-camli { grid-template-columns: 112px minmax(0, 1fr); gap: 10px 12px; align-items: start; }
:host([narrow]) .ag-camli .ag-cam { border-radius: 10px; }
:host([narrow]) .ag-camli .ag-cam-msg svg { width: 20px; height: 20px; }
:host([narrow]) .ag-camlis.sort > .ag-camli { grid-template-columns: 112px minmax(0, 1fr) 44px; }
:host([narrow]) .ag-camli > .ag-colgrip { grid-area: 1 / 3; }
/* Die Marken der Sensoren nutzen die ganze Breite, nur Name und Stand lassen dem Greifer Platz */
:host([narrow]) .ag-camlis.sort .ag-camli-tx { grid-area: 1 / 2 / auto / -1; }
:host([narrow]) .ag-camlis.sort .ag-camli-tx > :is(b, small) { padding-right: 46px; }
:host([narrow]) .ag-camli .ag-wf-btns { grid-column: 1 / -1; grid-row: 2; justify-content: flex-end; }
:host([narrow]) :is(#ag-camlist, #ag-camtest, #ag-camedit, #ag-camadd) .ag-dlg-btns > .ag-btn { flex: 1; justify-content: center; }
.ag-camheadrow { display: flex; align-items: center; gap: 12px; padding-right: 54px; }
.ag-dlg .ag-camheadrow > h3 { flex: 1; min-width: 0; margin: 0; min-height: 42px; display: flex; align-items: center; font-size: 21px; font-weight: 400; }
.ag-campks { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
:host([narrow]) .ag-campks { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.ag-campk { position: relative; display: flex; flex-direction: column; padding: 0; text-align: left; border: 2px solid transparent; border-radius: 18px; overflow: hidden; background: var(--ag-subtle); cursor: pointer; }
.ag-campk.on { border-color: var(--ag-primary); }
.ag-campk > .ag-cam { border-radius: 0; }
.ag-campk > .ag-box { position: absolute; right: 10px; top: 10px; margin: 0; width: 26px; height: 26px; pointer-events: none; border-color: #ddd; background: rgba(0,0,0,.45); }
.ag-campk > .ag-box.on { background: var(--ag-primary); border-color: var(--ag-primary); }
.ag-campk-tx { padding: 9px 12px 11px; min-width: 0; overflow-wrap: anywhere; }
.ag-campk-tx b { display: block; font-weight: 500; }
.ag-campk-tx small { display: block; font-size: 12.5px; }
.ag-camnone { padding: 18px 6px; text-align: center; grid-column: 1 / -1; }
.ag-camtwo { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 26px; align-items: start; }
.ag-camtwo .ag-chap { margin-top: 0; }
:host([narrow]) .ag-camtwo { grid-template-columns: minmax(0, 1fr); gap: 18px; }
.ag-cambtns { justify-content: flex-start; margin-top: 12px; }
.ag-camsws { padding: 0; margin-top: 12px; border-top: 1px solid var(--ag-divider); }
.ag-camsws .ag-settx { min-width: 0; }
.ag-cambel { margin: 10px 2px 12px; line-height: 1.4; }
.ag-camall { display: flex; }
/* Fenster mit den Reitern "Kameras" und "Einstellungen" (2.49.0) und "Testbild senden" */
.ag-seg.ag-camtabs { display: flex; }
.ag-camset { padding: 0; }
.ag-camtest-h { margin: 0; line-height: 1.45; } .ag-camtest-h > b { color: var(--ag-text); font-weight: 500; }
.ag-camall > button { flex: 1; }
.ag-camtwo .ag-tools { margin: 0; }
.ag-camtwo .ag-tools > .list-search, :host([narrow]) .ag-dlg-body .ag-camtwo .ag-tools > .list-search { flex: 1 1 100%; max-width: none; }
.ag-elist.ag-camsens { max-height: min(46vh, 400px); margin-top: 12px; }
:host([narrow]) .ag-elist.ag-camsens { max-height: none; }
.ag-camarea { padding: 7px 13px; background: var(--ag-subtle); font-size: 13px; font-weight: 600; border-bottom: 1px solid var(--ag-divider); }
.ag-camsen .ag-grow { min-width: 0; }
.ag-camsen > svg { color: var(--ag-text2); }

/* Übersicht, Reiter "Kameras": A am Handy (gross, eine je Zeile), B am Computer (vier je Zeile) */
.ag-camtiles { display: grid; gap: 16px; grid-template-columns: repeat(4, minmax(0, 1fr)); }
.ag-camtiles.a { grid-template-columns: minmax(0, 1fr); gap: 12px; }
@media (max-width: 1100px) { .ag-camtiles.b { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
.ag-camtile { display: flex; flex-direction: column; padding: 0; text-align: left; background: var(--ag-card); border: 1px solid var(--ag-divider); border-radius: 18px; overflow: hidden; cursor: pointer; box-shadow: var(--ag-shadow-s); }
.ag-camtile > .ag-cam { border-radius: 0; }
.ag-camtile.warn { border-color: color-mix(in srgb, var(--ag-warning) 60%, transparent); }
.ag-camtile-tx { padding: 9px 13px 11px; min-width: 0; overflow-wrap: anywhere; }
.ag-camtile-tx > b { display: block; font-weight: 500; }
.ag-camtile-tx > small { display: block; margin-top: 1px; font-size: 12.5px; }
.ag-camtiles.a .ag-camtile-tx { padding: 11px 14px 13px; }
.ag-camtiles.a .ag-camtile-tx > b { font-size: 15px; }
.ag-camtiles.a .ag-campills { margin-top: 8px; }
.ag-camtile:focus-visible, .ag-campk:focus-visible, .ag-camth:focus-visible, .ag-film-th:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: 2px; }
/* Suche, Filter und "Ansicht" gehören zu den Sensoren: in diesem Reiter stehen sie nicht */
.ag-ov-tools[data-layout="cameras"] .ag-tools > :not(:has(.ag-layoutseg)):not(.ag-layoutseg), .ag-ov-tools[data-layout="cameras"] + .ag-ov-sels { display: none; }
/* Vier Ansichten stehen seit 2.54.0 immer da. Am Handy so breit, wie der Text braucht ("Telecamere" bei 320 px); am Computer geben die zwei Auswahlfelder
   Platz ab, die sonst so breit sind wie ihr längster Eintrag: die Werkzeugzeile braucht damit nicht mehr Zeilen als mit drei Ansichten */
:host([narrow]) .ag-seg.small.ag-layoutseg:has(> button:nth-child(4)):not(:has(> button:nth-child(5))) { grid-template-columns: repeat(4, minmax(max-content, 1fr)); width: 100%; }
:host(:not([narrow])) .ag-ov-tools .ag-tools > select:is([data-list="type"], [data-list="group"]) { flex: 1 1 150px; min-width: 0; max-width: max-content; }
:host(:not([narrow])) .ag-ov-tools .ag-tools > select[data-list="group"] { flex-basis: 240px; }
:host([narrow]) .ag-seg.ag-layoutseg:has(> button:nth-child(4)) > button { flex-direction: column; justify-content: center; gap: 3px; min-height: 52px; padding: 6px 2px 5px; line-height: 1.15; font-size: 13px; }

/* Live-Fenster: immer dunkel, wie bei jedem Bildbetrachter */
dialog.ag-dlg#ag-camlive { --ag-card: #0c0c0c; --ag-bg: #0c0c0c; --ag-text: #f2f2f2; --ag-text2: #b5b5b5; --ag-divider: rgba(255,255,255,.14); --ag-success: #7bc67e; --ag-error: #ff7a72; --ag-warning-text: #ffb74d; --ag-cam: #4fb3bf; background: #0c0c0c; color: #f2f2f2; }
#ag-camlive .ag-tint-cams { --ag-tint: #4fb3bf; }
/* Am Computer so gross, wie der Bildschirm es zulässt (2.56.0, Wunsch des Nutzers 2027-01-02: "mach das Fenster auf dem Desktop grösser"; bis 2.55.0 höchstens
   1180 × 900 px): das Bild wächst, bis Titel, Knöpfe, "Alle Kameras" und PastVision gerade noch ohne Scrollen darunter passen (rund 400 px). Breiter als
   1960 px nie: die Bilder des Films sind höchstens 1920 px breit */
:host(:not([narrow])) dialog.ag-dlg#ag-camlive { width: min(1960px, calc(100vw - 32px), calc((100dvh - 400px) * 16 / 9)); min-width: min(620px, calc(100vw - 32px)); max-height: calc(100dvh - 32px); }
/* PastVision im Live-Fenster (2.50.0): ein Knopf über die ganze Breite, danach an derselben Stelle der Film. Knöpfe unter dem Live-Bild */
.ag-campast { display: block; width: 100%; box-sizing: border-box; border: 1px solid var(--ag-divider); border-radius: 18px; padding: 14px; background: rgba(255,255,255,.05); color: var(--ag-text); }
section.ag-campast { border: 0; border-radius: 0; padding: 0; background: none; } /* der Film: an der Stelle des Live-Bilds und so breit wie es, ohne Rahmen */
#ag-camlive [data-cam-big]:empty, #ag-camlive [data-cam-ctl]:empty { display: none; }
/* PastVision statt Live-Bild (2.60.0): über den kleinen Bildern links "Alle Kameras", rechts der Weg zurück. Am Handy drei je Zeile: sie schalten nur um */
.ag-camstrip-h { display: flex; align-items: center; justify-content: space-between; gap: 10px; } .ag-camstrip-h > .ag-btn { margin-left: auto; }
:host([narrow]) .ag-camstrip-h + .ag-camstrip { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
:host([narrow]) .ag-camstrip-h + .ag-camstrip .ag-cam-b.past { left: 4px; top: 4px; width: 20px; height: 20px; } :host([narrow]) .ag-camstrip-h + .ag-camstrip .ag-cam-b.past > svg { width: 13px; height: 13px; }
:host([narrow]) .ag-camstrip-h + .ag-camstrip .ag-camth-n { left: 4px; bottom: 4px; max-width: calc(100% - 8px); padding: 1px 6px; font-size: 11px; }
#ag-camlive .ag-iconbtn:hover { background: rgba(255,255,255,.12); } #ag-camlive .ag-film-ctl > .ag-film-play:hover { background: var(--ag-primary); } #ag-camlive .ag-film-ctl > .ag-film-play.ag-running:hover { background: var(--ag-error); }
.ag-campastgo { display: flex; align-items: center; gap: 14px; min-height: 64px; padding: 12px 14px; font: inherit; text-align: start; cursor: pointer; }
.ag-campastgo b { display: block; font-weight: 500; font-size: 16px; }
.ag-campastgo small { display: block; margin-top: 2px; font-size: 13px; line-height: 1.4; }
.ag-campastgo:hover:not(:disabled) { background: rgba(255,255,255,.09); } .ag-campastgo:disabled { cursor: default; } .ag-campastgo:disabled > .ag-oav { opacity: .5; }
.ag-campastgo:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: 2px; }
.ag-cam.pip > img { filter: brightness(.3) blur(3px); } .ag-cam.pip > .ag-cam-msg { color: #e4e4e4; }
.ag-camctl { display: grid; gap: 10px; }
.ag-camctl > .ag-btnrow { justify-content: flex-start; }
.ag-camctl > small { line-height: 1.4; }
.ag-film.held { border: 0; padding: 0; margin: 0; background: none; }
.ag-film.held .ag-film-btns { margin: 0 0 12px; }
/* Titel einer Kamera mit Stift für den Anzeigenamen (2.49.0), wie in der Sensoransicht */
.ag-camttl-tx { min-width: 0; flex: 1; display: grid; }
.ag-camttl-n { display: flex; align-items: center; gap: 4px; min-width: 0; }
.ag-camttl-n > span { min-width: 0; overflow-wrap: anywhere; }
.ag-camttl-tx > small { font-size: 13px; font-weight: 400; line-height: 1.35; }
.ag-film.held .ag-film-main { grid-template-columns: minmax(0, 1fr); margin-top: 0; gap: 12px; }
:host(:not([narrow])) .ag-film.held .ag-film-ths { grid-template-columns: repeat(8, minmax(0, 1fr)); }
.ag-camstrip { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
:host([narrow]) .ag-camstrip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.ag-camothers { display: grid; gap: 12px; scroll-margin-top: 32px; } .ag-camothers:empty { display: none; }
/* Die kleinen Bilder laufen mit dem Film von PastVision mit: sein Zeichen und seine Farbe, damit sie niemand für das Bild von jetzt hält */
.ag-camth .ag-cam-b.past { left: 6px; top: 6px; width: 26px; height: 26px; padding: 0; justify-content: center; background: #00727d; }
.ag-cam.none { background: #1a1d20; } .ag-cam.none > img { visibility: hidden; } .ag-cam.none > .ag-cam-msg { color: #cfd8dc; }
.ag-film-void { border: 1px solid var(--ag-divider); box-sizing: border-box; } .ag-film-void > .ag-cam-msg { padding: 0 24px; color: var(--ag-text2); line-height: 1.45; } .ag-film.held .ag-film-void + .ag-film-btns { margin: 12px 0 0; }
.ag-camth { padding: 0; border: 2px solid transparent; border-radius: 14px; overflow: hidden; background: transparent; cursor: pointer; display: block; min-width: 0; }
.ag-camth.on { border-color: var(--ag-primary); }
.ag-camth > .ag-cam { border-radius: 0; }
.ag-camth .ag-cam-msg { font-size: 12px; padding-bottom: 20px; } .ag-camth .ag-cam-msg small { display: none; }
.ag-camth-n { position: absolute; left: 6px; bottom: 6px; max-width: calc(100% - 12px); padding: 2px 8px; border-radius: 999px; background: rgba(0,0,0,.65); color: #fff; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* Protokoll: die Bilder eines Alarms als Film */
.ag-film { --ag-film-past: var(--ag-cam); --ag-film-entry: #ef6c00; --ag-film-main: #d32f2f; --ag-film-after: #81c784; --ag-film-disarmed: #2e7d32; border: 1px solid var(--ag-divider); border-radius: 18px; padding: 14px; margin-top: 16px; background: color-mix(in srgb, var(--ag-text) 3%, var(--ag-card)); }
:host([dark]) .ag-film { --ag-film-entry: #ffa726; --ag-film-main: #ef5350; --ag-film-disarmed: #66bb6a; }
.ag-film-h { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.ag-film-h > svg { color: var(--ag-cam); }
.ag-film-h > b { font-weight: 500; font-size: 15px; flex: 1; }
.ag-film-main { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 18px; margin-top: 12px; align-items: start; }
.ag-film-ph { position: absolute; left: 10px; top: 10px; display: inline-flex; align-items: center; gap: 6px; padding: 4px 11px; border-radius: 999px; font-size: 12.5px; font-weight: 500; color: #fff; background: #d32f2f; }
.ag-film-ph[data-phase="entry"] { background: #d65f00; } .ag-film-ph[data-phase="past"] { background: #00727d; }
.ag-film-ph[data-phase="disarmed"], .ag-film-ph[data-phase="after"] { background: #2e7d32; }
.ag-film-ctl { display: flex; align-items: center; gap: 10px; margin-top: 12px; }
.ag-film-ctl > .ag-iconbtn { width: 44px; height: 44px; flex: none; border: 1px solid var(--ag-divider); border-radius: 50%; }
.ag-film-ctl > .ag-iconbtn:disabled { opacity: .4; }
.ag-film-ctl > .ag-film-play { width: 52px; height: 52px; background: var(--ag-primary); border-color: var(--ag-primary); color: #fff; }
.ag-film-ctl > .ag-film-play.ag-running { background: var(--ag-error); border-color: var(--ag-error); color: #fff; }
.ag-film-range { flex: 1; min-width: 60px; height: 34px; margin: 0 2px 0 6px; padding: 0; background: transparent; -webkit-appearance: none; appearance: none; cursor: pointer; touch-action: pan-y; }
.ag-film-range::-webkit-slider-runnable-track { height: 12px; border-radius: 6px; background: var(--track); }
.ag-film-range::-moz-range-track { height: 12px; border-radius: 6px; background: var(--track); }
.ag-film-range::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 22px; height: 22px; margin-top: -5px; border-radius: 50%; background: #fff; border: 0; box-shadow: 0 0 0 3px rgba(0,0,0,.35), 0 1px 4px rgba(0,0,0,.4); }
.ag-film-range::-moz-range-thumb { width: 22px; height: 22px; border-radius: 50%; background: #fff; border: 0; box-shadow: 0 0 0 3px rgba(0,0,0,.35), 0 1px 4px rgba(0,0,0,.4); }
.ag-film-range:focus-visible { outline: 2px solid var(--ag-primary); outline-offset: 2px; border-radius: 8px; }
.ag-film-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 36px; }
.ag-film-n { font-variant-numeric: tabular-nums; }
.ag-film-ths { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 7px; margin-top: 8px; }
.ag-film-th { position: relative; padding: 0; border: 2px solid transparent; border-radius: 10px; overflow: hidden; background: #0b0d0f; cursor: pointer; aspect-ratio: 16 / 9; min-width: 0; }
.ag-film-th.on { border-color: var(--ag-primary); }
.ag-film-th > img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.ag-film-th > span { position: absolute; left: 4px; bottom: 4px; padding: 1px 5px; border-radius: 5px; background: rgba(0,0,0,.65); color: #fff; font-size: 10.5px; font-variant-numeric: tabular-nums; }
.ag-film-btns { margin-top: 12px; justify-content: flex-start; }
.ag-film-none { display: flex; align-items: center; justify-content: center; gap: 14px; flex-wrap: wrap; position: relative; min-height: 90px; text-align: center; }
.ag-seq-item.cam .ag-mini { background: color-mix(in srgb, var(--ag-cam) 16%, transparent); color: var(--ag-cam); }
:host([narrow]) .ag-film:not(.held) { padding: 12px; }
:host([narrow]) .ag-film-main { grid-template-columns: minmax(0, 1fr); gap: 12px; }
:host([narrow]) .ag-film-h > .ag-seg { flex: 1 1 100%; }
:host([narrow]) .ag-seg.ag-filmspeed { display: flex; width: auto; }
:host([narrow]) .ag-seg.ag-filmspeed > button { min-width: 46px; min-height: 36px; }
/* Vollbild im Querformat (2.49.0, camfull.js): das Bild füllt den Bildschirm, am Handy im Hochformat um 90° gedreht (oben im Bild ist rechts am Handy). Die
   sicheren Ränder drehen sich mit: links im Bild liegt dann die Aussparung oben am Handy, rechts der Home-Balken */
.ag-cam-full { position: absolute; right: 6px; bottom: 6px; z-index: 2; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 50%; display: grid; place-items: center; background: rgba(0,0,0,.6); color: #fff; cursor: pointer; }
.ag-cam-full:hover { background: rgba(0,0,0,.8); } .ag-cam-full:focus-visible, .ag-fs-b:focus-visible { outline: 2px solid #fff; outline-offset: -4px; }
.ag-film-scrub { flex: 1; min-width: 60px; display: flex; }
dialog.ag-camfull { position: fixed; inset: 0; width: 100vw; height: 100dvh; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; background: #000; color: #fff; overflow: hidden; }
dialog.ag-camfull::backdrop { background: #000; }
#ag-camfull .ag-fs { position: absolute; inset: 0; background: #000; overflow: hidden; --fs-l: max(12px, env(safe-area-inset-left, 0px), var(--safe-area-inset-left, 0px)); --fs-r: max(12px, env(safe-area-inset-right, 0px), var(--safe-area-inset-right, 0px)); --fs-t: max(10px, var(--ag-st)); --fs-b: max(10px, var(--ag-sb)); }
@media (orientation: portrait) and (pointer: coarse) {
  #ag-camfull .ag-fs { inset: 0 auto auto 100vw; width: 100dvh; height: 100vw; transform-origin: 0 0; transform: rotate(90deg); --fs-l: max(16px, env(safe-area-inset-top, 0px), var(--ag-st)); --fs-r: max(16px, var(--ag-sb)); --fs-t: 10px; --fs-b: 10px; }
}
#ag-camfull .ag-fs-pic, #ag-camfull .ag-fs-pic > .ag-cam, #ag-camfull .ag-fs .ag-film, #ag-camfull .ag-fs .ag-film-img { position: absolute; inset: 0; width: auto; height: auto; aspect-ratio: auto; margin: 0; padding: 0; border: 0; border-radius: 0; background: #000; }
#ag-camfull .ag-fs .ag-film-main, #ag-camfull .ag-fs .ag-film-l { display: contents; } #ag-camfull .ag-fs .ag-film-h, #ag-camfull .ag-fs .ag-film-r, #ag-camfull .ag-fs .ag-cam-full { display: none; }
#ag-camfull .ag-fs .ag-cam-b.tl, #ag-camfull .ag-fs .ag-film-ph { left: var(--fs-l); top: var(--fs-t); } #ag-camfull .ag-fs .ag-cam-b.bl { left: var(--fs-l); bottom: calc(var(--fs-b) + 12px); font-size: 14px; }
#ag-camfull .ag-fs.film .ag-cam-b.bl { bottom: calc(var(--fs-b) + 62px); }
#ag-camfull .ag-fs .ag-film-ctl { position: absolute; z-index: 2; left: var(--fs-l); right: calc(var(--fs-r) + 62px); bottom: var(--fs-b); margin: 0; }
#ag-camfull .ag-fs .ag-film-ctl > .ag-iconbtn { background: rgba(0,0,0,.6); border-color: rgba(255,255,255,.25); color: #fff; } #ag-camfull .ag-fs .ag-film-ctl > .ag-film-play { background: var(--ag-primary); } #ag-camfull .ag-fs .ag-film-ctl > .ag-film-play.ag-running { background: var(--ag-error); }
#ag-camfull .ag-fs .ag-film-scrub { touch-action: none; cursor: pointer; } #ag-camfull .ag-fs .ag-film-range { pointer-events: none; margin: 0; }
#ag-camfull .ag-fs-name { position: absolute; z-index: 2; right: var(--fs-r); top: var(--fs-t); max-width: 50%; padding: 4px 12px; border-radius: 999px; background: rgba(0,0,0,.6); font-weight: 500; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#ag-camfull .ag-fs-bar { position: absolute; z-index: 3; right: var(--fs-r); bottom: var(--fs-b); display: flex; gap: 10px; }
/* Zoom (2.50.0): nur das Bild; die Geste gehört dem Vollbild, nicht der Seite der App */
#ag-camfull .ag-fs-pic { touch-action: none; -webkit-touch-callout: none; } #ag-camfull .ag-fs.zoomed .ag-fs-pic { cursor: grab; }
#ag-camfull .ag-fs-pic .ag-cam > img, #ag-camfull .ag-fs-pic .ag-cam > video { transform-origin: 0 0; transform: translate(var(--fx, 0), var(--fy, 0)) scale(var(--fz, 1)); }
@media (prefers-reduced-motion: no-preference) { #ag-camfull .ag-fs.ease .ag-fs-pic .ag-cam > img, #ag-camfull .ag-fs.ease .ag-fs-pic .ag-cam > video { transition: transform .22s ease-out; } }
#ag-camfull .ag-fs .ag-film-note { display: none; }
#ag-camfull .ag-fs-zoom { position: absolute; z-index: 2; right: var(--fs-r); top: calc(var(--fs-t) + 38px); min-height: 40px; padding: 0 14px 0 11px; border: 1px solid rgba(255,255,255,.25); border-radius: 999px; display: inline-flex; align-items: center; gap: 7px; background: rgba(0,0,0,.6); color: #fff; font: inherit; font-size: 14px; font-variant-numeric: tabular-nums; cursor: pointer; }
#ag-camfull .ag-fs:not(.zoomed) .ag-fs-zoom { display: none; } #ag-camfull .ag-fs-zoom:focus-visible { outline: 2px solid #fff; outline-offset: -4px; }
#ag-camfull .ag-fs-b { width: 50px; height: 50px; padding: 0; border: 1px solid rgba(255,255,255,.25); border-radius: 50%; display: grid; place-items: center; background: rgba(0,0,0,.6); color: #fff; cursor: pointer; }
/* Marken und Meldung: ein feiner Rand, sonst endet die Marke auf dem schwarzen Streifen neben dem Bild scheinbar mittendrin; die Meldung oben, unten steht der Schieber */
#ag-camfull .ag-fs .ag-cam-b, #ag-camfull .ag-fs-name { box-shadow: 0 0 0 1px rgba(255,255,255,.18); }
#ag-camfull .ag-toast { top: calc(var(--fs-t) + 40px); bottom: auto !important; }
#ag-camfull .ag-fs.bare :is(#ag-camfull .ag-fs-bar, #ag-camfull .ag-fs-name, #ag-camfull .ag-fs-zoom, .ag-film-ctl, .ag-cam-b, .ag-film-ph) { visibility: hidden; }
`;
