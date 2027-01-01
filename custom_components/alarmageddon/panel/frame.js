// Vorbereitung des Dokuments, in dem das Panel läuft (seit 2.0.0 gemeinsam für beide Arten): panel.html (iframe-Panel, Home Assistant vor 2026.9)
// und entry.js (eigenes Panel mit handle_safe_area). In beiden Fällen ist es ein eigenes Dokument in einem iframe derselben Herkunft.

// Farben und Schrift, die das Panel per var(--...) nutzt. CSS-Variablen erben nicht über die Dokumentgrenze eines iframes; ohne diese Übernahme wäre
// das Panel auch im dunklen Design hell. --accent-color: Punkt für Mitteilungen am Menüknopf (2.0.0, wie bei Home Assistant).
export const THEME_VARS = [
  "--primary-background-color",
  "--secondary-background-color",
  "--card-background-color",
  "--primary-text-color",
  "--secondary-text-color",
  "--disabled-text-color",
  "--divider-color",
  "--error-color",
  "--warning-color",
  "--primary-color",
  "--accent-color",
  "--success-color",
  "--ha-font-family-body",
  "--paper-font-body1_-_font-family",
];

// Alle Module des Panels gleichzeitig anfordern (1.58.0). Sie importieren einander der Reihe nach; ohne diese Hinweise holte der Browser 15 Dateien
// nacheinander, jede erst nach der vorigen (über eine langsame Verbindung mehrere Sekunden bis zur Übersicht). Neue Datei unter panel/: hier eintragen
// (tests/test_panel_preload.py prüft die Liste).
export const MODULES = ["alarmageddon-panel", "strings", "styles", "common", "loader", "rowsort", "list", "sensors", "system", "customsounds",
  "routines", "cameras", "camfilm", "camfull", "campip", "actions", "monitor", "notify", "log", "sensorview", "selftest", "healthcheck", "healthlog", "delivery", "groups", "celebrate", "wizard", "xfer", "testrun", "plan", "planedit", "planalign", "planrooms", "plan3d", "plan3dedit", "replay", "seg", "windows"];

// Gleicher Cache-Buster wie am Einstieg (?v=...), damit nach einem Update nie eine alte Datei zum neuen Einstieg geladen wird
export function preload(doc, base, search) {
  for (const name of MODULES) {
    const link = doc.createElement("link");
    link.rel = "modulepreload";
    link.href = new URL(`./${name}.js${search}`, base).href;
    doc.head.appendChild(link);
  }
}

// Werte am iframe-Element im Elternfenster lesen statt am <html>: dort sind alle Variablen aufgelöst, die Home Assistant entlang des Pfads bis zum
// Panel setzt.
export function syncTheme(win) {
  let cs;
  try {
    const source = win.frameElement || win.parent.document.documentElement;
    cs = win.parent.getComputedStyle(source);
  } catch (err) {
    return;
  }
  const style = win.document.documentElement.style;
  for (const name of THEME_VARS) {
    const value = cs.getPropertyValue(name).trim();
    if (value) style.setProperty(name, value);
    else style.removeProperty(name);
  }
  // Native Bedienelemente (Auswahllisten, Suchfeld) passend hell/dunkel.
  style.colorScheme = cs.colorScheme || "";
}

// Ein Designwechsel in Home Assistant ändert Attribute am <html> des Elternfensters: der Beobachter übernimmt ihn sofort, das Intervall fängt alles
// andere ab
export function watchTheme(win) {
  syncTheme(win);
  setInterval(() => syncTheme(win), 5000);
  try {
    const observer = new MutationObserver(() => syncTheme(win));
    observer.observe(win.parent.document.documentElement, { attributes: true, attributeFilter: ["style", "class"] });
    win.addEventListener("pagehide", () => observer.disconnect());
  } catch (err) {
    // Ohne Zugriff aufs Elternfenster bleibt es beim Intervall.
  }
}
