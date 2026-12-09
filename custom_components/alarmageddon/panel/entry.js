// Einstieg als eigenes Panel (seit 2.0.0, Wunsch des Nutzers 2026-12-09, Mockup eigenes-panel-v1, Variante D). Home Assistant (ab 2026.9) legt für das
// Panel ein iframe an, lädt dieses Modul darin (module_url) und erzeugt danach das Element <alarmageddon-panel>; hass, narrow, route und panel setzt es
// als Eigenschaften, bei jeder Änderung neu. Mit handle_safe_area schreibt Home Assistant die Abstände (Statusleiste, Home-Balken) als
// --safe-area-inset-* in dieses Dokument; das Panel hält sie selbst frei und zeichnet seinen Menüknopf selbst (Home Assistant zeichnet keinen Kopf).
// Das Element muss definiert sein, bevor dieses Modul fertig ist: sonst setzte Home Assistant hass auf ein noch nicht aufgewertetes Element und
// umginge den Setter der Klasse. Darum das await auf oberster Ebene.
const V = new URL(import.meta.url).search;
const { preload, watchTheme } = await import(`./frame.js${V}`);

// Das Dokument scrollt nie selbst, nur .ag-content im Panel (LEARNINGS)
const style = document.createElement("style");
style.textContent = `
  html, body { height: 100%; margin: 0; overflow: hidden; background: var(--primary-background-color, #fff); }
  alarmageddon-panel { height: 100%; }
`;
document.head.appendChild(style);
watchTheme(window);
preload(document, import.meta.url, V);

// Merkmal für das Panel: eigener Menüknopf und eigene Abstände (im iframe-Panel macht das Home Assistant)
globalThis.__agOwnHead = true;
await import(`./alarmageddon-panel.js${V}`);
