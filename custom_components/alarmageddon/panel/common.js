// Gemeinsame Bausteine des Panels: Symbole, Maskieren, Sensorarten, Fehlererkennung.
// Aus alarmageddon-panel.js ausgelagert, damit die Ansichten (Liste, Sensoren, Anlage) eigene Module sein können.

// --- Symbole (Material Design Icons) ---------------------------------------
export const P = {
  // Verknüpfung von Bedingungen in Reiterleisten (1.143.0): doppelter Haken = alle müssen zutreffen; der einfache Haken ("check") = eine genügt
  checkAll: "M0.41,13.41L6,19L7.41,17.58L1.83,12M22.24,5.58L11.66,16.17L7.5,12L6.07,13.41L11.66,19L23.66,7M18,7L16.59,5.58L10.24,11.93L11.66,13.34L18,7Z",
  eye: "M12,9A3,3 0 0,1 15,12A3,3 0 0,1 12,15A3,3 0 0,1 9,12A3,3 0 0,1 12,9M12,4.5C17,4.5 21.27,7.61 23,12C21.27,16.39 17,19.5 12,19.5C7,19.5 2.73,16.39 1,12C2.73,7.61 7,4.5 12,4.5M3.18,12C4.83,15.36 8.24,17.5 12,17.5C15.76,17.5 19.17,15.36 20.82,12C19.17,8.64 15.76,6.5 12,6.5C8.24,6.5 4.83,8.64 3.18,12Z",
  eyeOff: "M2,5.27L3.28,4L20,20.72L18.73,22L15.65,18.92C14.5,19.3 13.28,19.5 12,19.5C7,19.5 2.73,16.39 1,12C1.69,10.24 2.79,8.69 4.19,7.46L2,5.27M12,9A3,3 0 0,1 15,12C15,12.35 14.94,12.69 14.83,13L11,9.17C11.31,9.06 11.65,9 12,9M12,4.5C17,4.5 21.27,7.61 23,12C22.18,14.08 20.79,15.88 19,17.19L17.58,15.76C18.94,14.82 20.06,13.54 20.82,12C19.17,8.64 15.76,6.5 12,6.5C10.91,6.5 9.84,6.68 8.84,7L7.3,5.47C8.74,4.85 10.33,4.5 12,4.5M3.18,12C4.83,15.36 8.24,17.5 12,17.5C12.69,17.5 13.37,17.43 14,17.29L11.72,15C10.29,14.85 9.15,13.71 9,12.28L5.6,8.87C4.61,9.72 3.78,10.78 3.18,12Z",
  thermo: "M15,13V5A3,3 0 0,0 9,5V13A5,5 0 1,0 15,13M12,4A1,1 0 0,1 13,5V8H11V5A1,1 0 0,1 12,4Z",
  gauge: "M16,11.78L20.24,4.45L21.97,5.45L16.74,14.5L10.23,10.75L5.46,19H22V21H2V3H4V17.54L9.5,8L16,11.78Z", // Verlauf: Messwerte
  shieldHome: "M12,1L3,5V11C3,16.5 6.8,21.7 12,23C17.2,21.7 21,16.5 21,11V5L12,1M12,7L17,11V17H14V13H10V17H7V11L12,7Z",
  shieldAway: "M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,5A3,3 0 0,1 15,8A3,3 0 0,1 12,11A3,3 0 0,1 9,8A3,3 0 0,1 12,5M17.13,17C15.92,18.85 14.11,20.24 12,20.92C9.89,20.24 8.08,18.85 6.87,17C6.53,16.5 6.24,16 6,15.47C6,13.82 8.71,12.47 12,12.47C15.29,12.47 18,13.79 18,15.47C17.76,16 17.47,16.5 17.13,17Z",
  shieldOff: "M1,4.27L2.28,3L21,21.72L19.73,23L17.5,20.77C16.06,22 14.11,22.67 12,23C6.84,21.74 3,16.55 3,11V6.27L1,4.27M12,1L21,5V11C21,13.28 20.36,15.5 19.27,17.38L5.3,3.41L12,1Z",
  shield: "M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1Z",
  moon: "M17.75,4.09L15.22,6.03L16.13,9.09L13.5,7.28L10.87,9.09L11.78,6.03L9.25,4.09L12.44,4L13.5,1L14.56,4L17.75,4.09M21.25,11L19.61,12.25L20.2,14.23L18.5,13.06L16.8,14.23L17.39,12.25L15.75,11L17.81,10.95L18.5,9L19.19,10.95L21.25,11M18.97,15.95C19.8,15.87 20.69,17.05 20.16,17.8C19.84,18.25 19.5,18.67 19.08,19.07C15.17,23 8.84,23 4.94,19.07C1.03,15.17 1.03,8.83 4.94,4.93C5.34,4.53 5.76,4.17 6.21,3.85C6.96,3.32 8.14,4.21 8.06,5.04C7.79,7.9 8.75,10.87 10.95,13.06C13.14,15.26 16.1,16.22 18.97,15.95Z",
  timer: "M12,20A7,7 0 0,1 5,13A7,7 0 0,1 12,6A7,7 0 0,1 19,13A7,7 0 0,1 12,20M19.03,7.39L20.45,5.97C20,5.46 19.55,5 19.04,4.56L17.62,6C16.07,4.74 14.12,4 12,4A9,9 0 0,0 3,13A9,9 0 0,0 12,22C17,22 21,17.97 21,13C21,10.88 20.26,8.93 19.03,7.39M11,14H13V8H11M15,1H9V3H15V1Z",
  alert: "M13,14H11V10H13M13,18H11V16H13M1,21H23L12,2L1,21Z",
  window: "M4,3H20V19H4V3M6,5V10H11V5H6M13,5V10H18V5H13M6,12V17H11V12H6M13,12V17H18V12H13M2,20H22V22H2V20Z",
  door: "M8,3C6.89,3 6,3.89 6,5V21H18V5C18,3.89 17.11,3 16,3H8M8,5H16V19H8V5M13,11V13H15V11H13Z",
  motion: "M13.5,5.5C14.59,5.5 15.5,4.58 15.5,3.5C15.5,2.38 14.59,1.5 13.5,1.5C12.39,1.5 11.5,2.38 11.5,3.5C11.5,4.58 12.39,5.5 13.5,5.5M9.89,19.38L10.89,15L13,17V23H15V15.5L12.89,13.5L13.5,10.5C14.79,12 16.79,13 19,13V11C17.09,11 15.5,10 14.69,8.58L13.69,7C13.29,6.38 12.69,6 12,6C11.69,6 11.5,6.08 11.19,6.08L6,8.28V13H8V9.58L9.79,8.88L8.19,17L3.29,16L2.89,18L9.89,19.38Z",
  humidity: "M12,3.25C12,3.25 6,10 6,14C6,17.32 8.69,20 12,20A6,6 0 0,0 18,14C18,10 12,3.25 12,3.25M14.47,9.97L15.53,11.03L9.53,17.03L8.47,15.97M9.75,10A1.25,1.25 0 0,1 11,11.25A1.25,1.25 0 0,1 9.75,12.5A1.25,1.25 0 0,1 8.5,11.25A1.25,1.25 0 0,1 9.75,10M14.25,14.5A1.25,1.25 0 0,1 15.5,15.75A1.25,1.25 0 0,1 14.25,17A1.25,1.25 0 0,1 13,15.75A1.25,1.25 0 0,1 14.25,14.5Z",
  smoke: "M12,2A10,10 0 1,1 12,22A10,10 0 1,1 12,2M12,4A8,8 0 1,0 12,20A8,8 0 1,0 12,4M12,9.5A2.5,2.5 0 1,1 12,14.5A2.5,2.5 0 1,1 12,9.5M11,5.5H13V8H11V5.5M11,16H13V18.5H11V16M5.5,11H8V13H5.5V11M16,11H18.5V13H16V11Z",
  fire: "M17.66,11.2C17.43,10.9 17.15,10.64 16.89,10.38C16.22,9.78 15.46,9.35 14.82,8.72C13.33,7.26 13,4.85 13.95,3C13,3.23 12.17,3.75 11.46,4.32C8.87,6.4 7.85,10.07 9.07,13.22C9.11,13.32 9.15,13.42 9.15,13.55C9.15,13.77 9,13.97 8.8,14.05C8.57,14.15 8.33,14.09 8.14,13.93C8.08,13.88 8.04,13.83 8,13.76C6.87,12.33 6.69,10.28 7.45,8.64C5.78,10 4.87,12.3 5,14.47C5.06,14.97 5.12,15.47 5.29,15.97C5.43,16.57 5.7,17.17 6,17.7C7.08,19.43 8.95,20.67 10.96,20.92C13.1,21.19 15.39,20.8 17.03,19.32C18.86,17.66 19.5,15 18.56,12.72L18.43,12.46C18.22,12 17.66,11.2 17.66,11.2M14.5,17.5C14.22,17.74 13.76,18 13.4,18.1C12.28,18.5 11.16,17.94 10.5,17.28C11.69,17 12.4,16.12 12.61,15.23C12.78,14.43 12.46,13.77 12.33,13C12.21,12.26 12.23,11.63 12.5,10.94C12.69,11.32 12.89,11.7 13.13,12C13.9,13 15.11,13.44 15.37,14.8C15.41,14.94 15.43,15.08 15.43,15.23C15.46,16.05 15.1,16.95 14.5,17.5Z",
  garage: "M22,9V20H20V11H4V20H2V9L12,5L22,9M19,12H5V14H19V12M19,18H5V20H19V18M19,15H5V17H19V15Z",
  home: "M10,20V14H14V20H19V12H22L12,3L2,12H5V20H10Z",
  stairs: "M15,5V9H11V13H7V17H3V20H10V16H14V12H18V8H22V5H15Z",
  water: "M12,20A6,6 0 0,1 6,14C6,10 12,3.25 12,3.25C12,3.25 18,10 18,14A6,6 0 0,1 12,20Z",
  sensor: "M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,4A8,8 0 0,1 20,12A8,8 0 0,1 12,20A8,8 0 0,1 4,12A8,8 0 0,1 12,4M12,7A5,5 0 0,0 7,12A5,5 0 0,0 12,17A5,5 0 0,0 17,12A5,5 0 0,0 12,7Z",
  battery: "M16,20H8V6H16M16.67,4H15V2H9V4H7.33A1.33,1.33 0 0,0 6,5.33V20.67C6,21.4 6.6,22 7.33,22H16.67A1.33,1.33 0 0,0 18,20.67V5.33C18,4.6 17.4,4 16.67,4Z",
  offline: "M2.28,3L1,4.27L2.47,5.74C2.04,6 1.61,6.29 1.2,6.6L3,9C3.53,8.6 4.08,8.25 4.66,7.93L6.89,10.16C6.15,10.5 5.44,10.91 4.8,11.4L6.6,13.8C7.38,13.22 8.26,12.77 9.2,12.47L11.75,15C10.5,15.07 9.34,15.5 8.4,16.2L12,21L14.46,17.73L17.74,21L19,19.72M12,3C9.85,3 7.8,3.38 5.9,4.07L8.29,6.47C9.5,6.16 10.72,6 12,6C15.38,6 18.5,7.11 21,9L22.8,6.6C19.79,4.34 16.06,3 12,3M12,9C11.62,9 11.25,9 10.88,9.05L14.07,12.25C15.29,12.53 16.43,13.07 17.4,13.8L19.2,11.4C17.2,9.89 14.7,9 12,9Z",
  refresh: "M17.65,6.35C16.2,4.9 14.21,4 12,4A8,8 0 0,0 4,12A8,8 0 0,0 12,20C15.73,20 18.84,17.45 19.73,14H17.65C16.83,16.33 14.61,18 12,18A6,6 0 0,1 6,12A6,6 0 0,1 12,6C13.66,6 15.14,6.69 16.22,7.78L13,11H20V4L17.65,6.35Z",
  download: "M5,20H19V18H5M19,9H15V3H9V9H5L12,16L19,9Z",
  reset: "M18.93,8.00A8,8 0 1 1 12,4L12,6A6,6 0 1 0 17.20,9.00ZM12,1.5L16.5,5L12,8.5Z",
  info: "M13,9H11V7H13M13,17H11V11H13M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2Z",
  open: "M14,3V5H17.59L7.76,14.83L9.17,16.24L19,6.41V10H21V3M19,19H5V5H12V3H5C3.89,3 3,3.9 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V12H19V19Z",
  pause: "M14,19H18V5H14M6,19H10V5H6V19Z",
  chevRight: "M8.59,16.58L13.17,12L8.59,7.41L10,6L16,12L10,18L8.59,16.58Z",
  chevLeft: "M15.41,16.58L10.83,12L15.41,7.41L14,6L8,12L14,18L15.41,16.58Z",
  plus: "M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z",
  check: "M21,7L9,19L3.5,13.5L4.91,12.09L9,16.17L19.59,5.59L21,7Z",
  search: "M9.5,3A6.5,6.5 0 0,1 16,9.5C16,11.11 15.41,12.59 14.44,13.73L14.71,14H15.5L20.5,19L19,20.5L14,15.5V14.71L13.73,14.44C12.59,15.41 11.11,16 9.5,16A6.5,6.5 0 0,1 3,9.5A6.5,6.5 0 0,1 9.5,3M9.5,5C7,5 5,7 5,9.5C5,12 7,14 9.5,14C12,14 14,12 14,9.5C14,7 12,5 9.5,5Z",
  close: "M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z",
  // Ansicht der Liste (1.23.0): Gruppieren und Sortieren
  area: "M2,2H8V4H16V2H22V8H20V16H22V22H16V20H8V22H2V16H4V8H2V2M16,8V6H8V8H6V16H8V18H16V16H18V8H16M4,4V6H6V4H4M18,4V6H20V4H18M4,18V20H6V18H4M18,18V20H20V18H18Z",
  minus: "M19,13H5V11H19V13Z",
  floppy: "M15,9H5V5H15M12,19A3,3 0 0,1 9,16A3,3 0 0,1 12,13A3,3 0 0,1 15,16A3,3 0 0,1 12,19M17,3H5C3.89,3 3,3.9 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V7L17,3Z",
  fit: "M5,5H10V7H7V10H5V5M14,5H19V10H17V7H14V5M17,14H19V19H14V17H17V14M10,17V19H5V14H7V17H10Z",
  text: "M5,4V7H10.5V19H13.5V7H19V4H5Z",
  orderUp: "M19 7H22L18 3L14 7H17V21H19M2 17H12V19H2M6 5V7H2V5M2 11H9V13H2V11Z",
  orderDown: "M19 17H22L18 21L14 17H17V3H19M2 17H12V19H2M6 5V7H2V5M2 11H9V13H2V11Z",
  groups: "M3,4H7V8H3V4M9,5V7H21V5H9M3,10H7V14H3V10M9,11V13H21V11H9M3,16H7V20H3V16M9,17V19H21V17H9Z",
  // Eigene Symbole der Knöpfe "… anzeigen" (1.64.0, Wunsch des Nutzers: jede Liste ihr Symbol; Routinen behalten groups, Töne speaker).
  // key: Schlüssel, waagrecht entworfen und um 45 Grad gedreht (Ring links unten, Bart rechts oben); archive: Kiste mit Deckel und Griff.
  key: "M4.08,11.58A5.9,5.9 0 1,1 12.42,19.92A5.9,5.9 0 1,1 4.08,11.58ZM6.56,14.05A2.4,2.4 0 1,0 9.95,17.44A2.4,2.4 0 1,0 6.56,14.05ZM10.8,11.08L18.58,3.3L20.7,5.42L19.85,6.27L22.32,8.75L20.41,10.66L17.94,8.18L17.16,8.96L18.86,10.66L16.95,12.57L15.25,10.87L12.92,13.2Z",
  archive: "M3,3H21V8H3V3ZM4,9H20V20A1,1 0 0,1 19,21H5A1,1 0 0,1 4,20V9ZM9,12V14H15V12H9Z",
  hand: "M10,9A1,1 0 0,1 11,8A1,1 0 0,1 12,9V13.47L13.21,13.6L18.15,15.79C18.68,16.03 19,16.56 19,17.14V21.5C18.97,22.32 18.32,22.97 17.5,23H11C10.62,23 10.26,22.85 10,22.57L5.1,18.37L5.84,17.6C6.03,17.39 6.3,17.28 6.58,17.28H6.8L10,19V9Z",
  tune: "M3,17V19H9V17H3M3,5V7H13V5H3M13,21V19H21V17H13V15H11V21H13M7,9V11H3V13H7V15H9V9H7M21,13V11H11V13H21M15,9H17V7H21V5H17V3H15V9Z",
  flash: "M7,2V13H10V22L17,10H13L17,2H7Z",
  lockOpen: "M18,8A2,2 0 0,1 20,10V20A2,2 0 0,1 18,22H6C4.89,22 4,21.1 4,20V10A2,2 0 0,1 6,8H15V6A3,3 0 0,0 12,3A3,3 0 0,0 9,6H7A5,5 0 0,1 12,1A5,5 0 0,1 17,6V8H18M12,17A2,2 0 0,0 14,15A2,2 0 0,0 12,13A2,2 0 0,0 10,15A2,2 0 0,0 12,17Z",
  lockClosed: "M12,17A2,2 0 0,0 14,15C14,13.89 13.1,13 12,13A2,2 0 0,0 10,15A2,2 0 0,0 12,17M18,8A2,2 0 0,1 20,10V20A2,2 0 0,1 18,22H6A2,2 0 0,1 4,20V10C4,8.89 4.9,8 6,8H7V6A5,5 0 0,1 12,1A5,5 0 0,1 17,6V8H18M12,3A3,3 0 0,0 9,6V8H15V6A3,3 0 0,0 12,3Z",
  doorOpen: "M12,3C10.89,3 10,3.89 10,5H3V19H2V21H22V19H21V5C21,3.89 20.11,3 19,3H12M12,5H19V19H12V5M5,11H7V13H5V11Z",
  undo: "M12.5,8C9.85,8 7.45,9 5.6,10.6L2,7V16H11L7.38,12.38C8.77,11.22 10.54,10.5 12.5,10.5C16.04,10.5 19.05,12.81 20.1,16L22.47,15.22C21.08,11.03 17.15,8 12.5,8Z",
  cog: "M12,15.5A3.5,3.5 0 0,1 8.5,12A3.5,3.5 0 0,1 12,8.5A3.5,3.5 0 0,1 15.5,12A3.5,3.5 0 0,1 12,15.5M19.43,12.97C19.47,12.65 19.5,12.33 19.5,12C19.5,11.67 19.47,11.34 19.43,11L21.54,9.37C21.73,9.22 21.78,8.95 21.66,8.73L19.66,5.27C19.54,5.05 19.27,4.96 19.05,5.05L16.56,6.05C16.04,5.66 15.5,5.32 14.87,5.07L14.5,2.42C14.46,2.18 14.25,2 14,2H10C9.75,2 9.54,2.18 9.5,2.42L9.13,5.07C8.5,5.32 7.96,5.66 7.44,6.05L4.95,5.05C4.73,4.96 4.46,5.05 4.34,5.27L2.34,8.73C2.21,8.95 2.27,9.22 2.46,9.37L4.57,11C4.53,11.34 4.5,11.67 4.5,12C4.5,12.33 4.53,12.65 4.57,12.97L2.46,14.63C2.27,14.78 2.21,15.05 2.34,15.27L4.34,18.73C4.46,18.95 4.73,19.03 4.95,18.95L7.44,17.94C7.96,18.34 8.5,18.68 9.13,18.93L9.5,21.58C9.54,21.82 9.75,22 10,22H14C14.25,22 14.46,21.82 14.5,21.58L14.87,18.93C15.5,18.67 16.04,18.34 16.56,17.94L19.05,18.95C19.27,19.03 19.54,18.95 19.66,18.73L21.66,15.27C21.78,15.05 21.73,14.78 21.54,14.63L19.43,12.97Z",
  // Plan-Editor (1.165.0): 90 Grad drehen und das Raster zum Einrasten, für die eckigen Steuerknöpfe mit Symbolkachel
  rotateLeft: "M13,4.07V1L8.45,5.55L13,10V6.09C15.84,6.57 18,9.03 18,12C18,14.97 15.84,17.43 13,17.91V19.93C16.95,19.44 20,16.08 20,12C20,7.92 16.95,4.56 13,4.07M7.1,18.32C8.26,19.22 9.61,19.76 11,19.93V17.9C10.13,17.75 9.29,17.41 8.54,16.87L7.1,18.32M6.09,13H4.07C4.24,14.39 4.79,15.73 5.69,16.89L7.1,15.47C6.58,14.72 6.23,13.88 6.09,13M7.11,8.53L5.7,7.11C4.8,8.27 4.24,9.61 4.07,11H6.09C6.23,10.13 6.58,9.28 7.11,8.53Z",
  rotateRight: "M16.89,15.5L18.31,16.89C19.21,15.73 19.76,14.39 19.93,13H17.91C17.77,13.87 17.43,14.72 16.89,15.5M13,17.9V19.92C14.39,19.75 15.74,19.21 16.9,18.31L15.46,16.87C14.71,17.41 13.87,17.76 13,17.9M19.93,11C19.76,9.61 19.21,8.27 18.31,7.11L16.89,8.53C17.43,9.28 17.77,10.13 17.91,11M15.55,5.55L11,1V4.07C7.06,4.56 4,7.92 4,12C4,16.08 7.05,19.44 11,19.93V17.91C8.16,17.43 6,14.97 6,12C6,9.03 8.16,6.57 11,6.09V10L15.55,5.55Z",
  snapGrid: "M10,4V8H14V4H10M16,4V8H20V4H16M16,10V14H20V10H16M16,16V20H20V16H16M14,20V16H10V20H14M8,20V16H4V20H8M8,14V10H4V14H8M8,8V4H4V8H8M10,14H14V10H10V14M4,2H20A2,2 0 0,1 22,4V20A2,2 0 0,1 20,22H4C2.92,22 2,21.1 2,20V4A2,2 0 0,1 4,2Z",
  grid: "M3,11H11V3H3M3,21H11V13H3M13,21H21V13H13M13,3V11H21V3",
  repeat: "M17,17H7V14L3,18L7,22V19H19V13H17M7,7H17V10L21,6L17,2V5H5V11H7V7Z", // Aktions-Gruppe (1.59.0): wiederholen
  copy: "M19,21H8V7H19M19,5H8A2,2 0 0,0 6,7V21A2,2 0 0,0 8,23H19A2,2 0 0,0 21,21V7A2,2 0 0,0 19,5M16,1H4A2,2 0 0,0 2,3V17H4V3H16V1Z",
  columns: "M16,5V18H21V5M4,18H9V5H4M10,18H15V5H10V18Z",
  signal: "M3,21H6V18H3M8,21H11V14H8M13,21H16V9H13M18,21H21V3H18V21Z",
  chip: "M6,4H18V5H21V7H18V9H21V11H18V13H21V15H18V17H21V19H18V20H6V19H3V17H6V15H3V13H6V11H3V9H6V7H3V5H6V4M11,15V18H12V15H11M13,15V18H14V15H13M15,15V18H16V15H15Z",
  bellOff: "M20.84,22.73L18.11,20H3V19L5,17V11C5,9.86 5.29,8.73 5.83,7.72L1.11,3L2.39,1.73L22.11,21.46L20.84,22.73M19,15.8V11C19,7.9 16.97,5.17 14,4.29C14,4.19 14,4.1 14,4A2,2 0 0,0 12,2A2,2 0 0,0 10,4C10,4.1 10,4.19 10,4.29C9.39,4.47 8.8,4.74 8.26,5.09L19,15.8M12,23A2,2 0 0,0 14,21H10A2,2 0 0,0 12,23Z",
  bell: "M21,19V20H3V19L5,17V11C5,7.9 7.03,5.17 10,4.29C10,4.19 10,4.1 10,4A2,2 0 0,1 12,2A2,2 0 0,1 14,4C14,4.1 14,4.19 14,4.29C16.97,5.17 19,7.9 19,11V17L21,19M14,21A2,2 0 0,1 12,23A2,2 0 0,1 10,21",
  power: "M16.56,5.44L15.11,6.89C16.84,7.94 18,9.83 18,12A6,6 0 0,1 12,18A6,6 0 0,1 6,12C6,9.83 7.16,7.94 8.88,6.88L7.44,5.44C5.36,6.88 4,9.28 4,12A8,8 0 0,0 12,20A8,8 0 0,0 20,12C20,9.28 18.64,6.88 16.56,5.44M13,3H11V13H13",
  powerOff: "M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,4A8,8 0 0,1 20,12C20,13.85 19.37,15.55 18.31,16.9L7.1,5.69C8.45,4.63 10.15,4 12,4M4,12C4,10.15 4.63,8.45 5.69,7.1L16.9,18.31C15.55,19.37 13.85,20 12,20A8,8 0 0,1 4,12Z",
  // Lautsprecher je Pegel für den Regler der Lautstärke (1.143.0): stumm, leise, mittel, laut
  volOff: "M12,4L9.91,6.09L12,8.18M4.27,3L3,4.27L7.73,9H3V15H7L12,20V13.27L16.25,17.53C15.58,18.04 14.83,18.46 14,18.7V20.77C15.38,20.45 16.63,19.82 17.68,18.96L19.73,21L21,19.73L12,10.73M19,12C19,12.94 18.8,13.82 18.46,14.64L19.97,16.15C20.62,14.91 21,13.5 21,12C21,7.72 18,4.14 14,3.23V5.29C16.89,6.15 19,8.83 19,12M16.5,12C16.5,10.23 15.5,8.71 14,7.97V10.18L16.45,12.63C16.5,12.43 16.5,12.21 16.5,12Z",
  volLow: "M7,9V15H11L16,20V4L11,9H7Z",
  volMid: "M5,9V15H9L14,20V4L9,9M18.5,12C18.5,10.23 17.5,8.71 16,7.97V16C17.5,15.29 18.5,13.76 18.5,12Z",
  volHigh: "M14,3.23V5.29C16.89,6.15 19,8.83 19,12C19,15.17 16.89,17.84 14,18.7V20.77C18,19.86 21,16.28 21,12C21,7.72 18,4.14 14,3.23M16.5,12C16.5,10.23 15.5,8.71 14,7.97V16C15.5,15.29 16.5,13.76 16.5,12M3,9V15H7L12,20V4L7,9H3Z",
  speaker: "M14,3.23V5.29C16.89,6.15 19,8.83 19,12C19,15.17 16.89,17.84 14,18.7V20.77C18,19.86 21,16.28 21,12C21,7.72 18,4.14 14,3.23M16.5,12C16.5,10.23 15.5,8.71 14,7.97V16C15.5,15.29 16.5,13.76 16.5,12M3,9V15H7L12,20V4L7,9H3Z",
  blinds: "M3,4H21V8H19V20H17V8H7V20H5V8H3V4M8,9H16V11H8V9M8,12H16V14H8V12Z",
  script: "M17.8,20C17.4,21.2 16.3,22 15,22H5C3.3,22 2,20.7 2,19V18H5L14.2,18C14.6,19.2 15.7,20 17,20H17.8M19,2C20.7,2 22,3.3 22,5V6H20V5C20,4.4 19.6,4 19,4C18.4,4 18,4.4 18,5V18H17C16.4,18 16,17.6 16,17V16H5V5C5,3.3 6.3,2 8,2H19M8,6V8H15V6H8M8,10V12H14V10H8Z",
  play: "M8,5.14V19.14L19,12.14L8,5.14Z",
  stop: "M18,18H6V6H18V18Z",
  palette: "M17.5,12A1.5,1.5 0 0,1 16,10.5A1.5,1.5 0 0,1 17.5,9A1.5,1.5 0 0,1 19,10.5A1.5,1.5 0 0,1 17.5,12M14.5,8A1.5,1.5 0 0,1 13,6.5A1.5,1.5 0 0,1 14.5,5A1.5,1.5 0 0,1 16,6.5A1.5,1.5 0 0,1 14.5,8M9.5,8A1.5,1.5 0 0,1 8,6.5A1.5,1.5 0 0,1 9.5,5A1.5,1.5 0 0,1 11,6.5A1.5,1.5 0 0,1 9.5,8M6.5,12A1.5,1.5 0 0,1 5,10.5A1.5,1.5 0 0,1 6.5,9A1.5,1.5 0 0,1 8,10.5A1.5,1.5 0 0,1 6.5,12M12,3A9,9 0 0,0 3,12A9,9 0 0,0 12,21A1.5,1.5 0 0,0 13.5,19.5C13.5,19.11 13.35,18.76 13.11,18.5C12.88,18.23 12.73,17.88 12.73,17.5A1.5,1.5 0 0,1 14.23,16H16A5,5 0 0,0 21,11C21,6.58 16.97,3 12,3Z",
  chartBox: "M9,17H7V10H9V17M13,17H11V7H13V17M17,17H15V13H17V17M19,19H5V5H19V19.1M19,3H5C3.9,3 3,3.9 3,5V19C3,20.1 3.9,21 5,21H19C20.1,21 21,20.1 21,19V5C21,3.9 20.1,3 19,3Z",
  arrowUp: "M7.41,15.41L12,10.83L16.59,15.41L18,14L12,8L6,14L7.41,15.41Z",
  arrowDown: "M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z",
  external: "M14,3V5H17.59L7.76,14.83L9.17,16.24L19,6.41V10H21V3M19,19H5V5H12V3H5C3.89,3 3,3.9 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V12H19V19Z",
  note: "M12,3V13.55C11.41,13.21 10.73,13 10,13A4,4 0 0,0 6,17A4,4 0 0,0 10,21A4,4 0 0,0 14,17V7H18V3H12Z",
  tone: "M5,9V15H9L14,20V4L9,9M18.5,12C18.5,10.23 17.5,8.71 16,7.97V16C17.5,15.29 18.5,13.76 18.5,12Z",
  history: "M13,3A9,9 0 0,0 4,12H1L4.89,15.89L4.96,16.03L9,12H6A7,7 0 0,1 13,5A7,7 0 0,1 20,12A7,7 0 0,1 13,19C11.07,19 9.32,18.21 8.06,16.94L6.64,18.36C8.27,20 10.5,21 13,21A9,9 0 0,0 22,12A9,9 0 0,0 13,3M12,8V13L16.28,15.54L17,14.33L13.5,12.25V8H12Z",
  fileMove: "M14,17H18V14L23,18.5L18,23V20H14V17M13,9H18.5L13,3.5V9M6,2H14L20,8V12.34C19.37,12.12 18.7,12 18,12A6,6 0 0,0 12,18C12,19.54 12.58,20.94 13.53,22H6C4.89,22 4,21.1 4,20V4A2,2 0 0,1 6,2Z",
  // Alle auf- und zuklappen (1.163.0, Wunsch des Nutzers 2026-12-06: der Knopf sah aus wie eine Filterpille): Pfeile auseinander = aufklappen,
  // Pfeile zueinander = zuklappen; das Symbol folgt dem, was der Knopf tut
  unfoldMore: "M12,18.17L8.83,15L7.42,16.41L12,21L16.59,16.41L15.17,15M12,5.83L15.17,9L16.58,7.59L12,3L7.41,7.59L8.83,9L12,5.83Z",
  unfoldLess: "M16.59,5.41L15.17,4L12,7.17L8.83,4L7.41,5.41L12,10L16.59,5.41M7.41,18.59L8.83,20L12,16.83L15.17,20L16.58,18.59L12,14L7.41,18.59Z",
  // Datei-Pfeile (1.162.1, Wunsch und Entscheid des Nutzers 2026-12-06: "importieren zeigt auf den Strich, exportieren vom Strich weg", überall
  // gleich): fileIn = eine Datei kommt herein (Importieren, Ton hochladen, Planbild wählen), fileOut = eine Datei geht hinaus (Exportieren, Backup
  // herunterladen, CSV exportieren). Nie die Winkel arrowDown/arrowUp dafür (sie bedeuten Menü oder Verschieben) und nie ein anderes Datei-Symbol.
  fileIn: "M19.92,12.08L12,20L4.08,12.08L5.5,10.67L11,16.17V2H13V16.17L18.5,10.66L19.92,12.08M12,20H2V22H22V20H12Z",
  fileOut: "M4.08,9.92L12,2L19.92,9.92L18.5,11.34L13,5.83V20H11V5.83L5.5,11.33L4.08,9.92M2,20H22V22H2V20Z",
  calendar: "M19,19H5V8H19M16,1V3H8V1H6V3H5C3.89,3 3,3.89 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V5C21,3.89 20.1,3 19,3H18V1M17,12H12V17H17V12Z",
  // Routinen (1.44.0): Auslöser Zeitplan und Gerätearten
  clock: "M12,20A8,8 0 0,0 20,12A8,8 0 0,0 12,4A8,8 0 0,0 4,12A8,8 0 0,0 12,20M12,2A10,10 0 0,1 22,12A10,10 0 0,1 12,22C6.47,22 2,17.5 2,12A10,10 0 0,1 12,2M12.5,7V12.25L17,14.92L16.25,16.15L11,13V7H12.5Z",
  homeAssistant: "M21.8,13H20V21H13V17.67L15.79,14.88L16.5,15C17.66,15 18.6,14.06 18.6,12.9C18.6,11.74 17.66,10.8 16.5,10.8A2.1,2.1 0 0,0 14.4,12.9L14.5,13.61L13,15.13V9.65C13.66,9.29 14.1,8.6 14.1,7.8A2.1,2.1 0 0,0 12,5.7A2.1,2.1 0 0,0 9.9,7.8C9.9,8.6 10.34,9.29 11,9.65V15.13L9.5,13.61L9.6,12.9A2.1,2.1 0 0,0 7.5,10.8A2.1,2.1 0 0,0 5.4,12.9A2.1,2.1 0 0,0 7.5,15L8.21,14.88L11,17.67V21H4V13H2.25C1.83,13 1.42,13 1.14,12.7C0.5,12.14 0.5,11.19 1.14,10.63L10.5,2.3C11.34,1.54 12.66,1.54 13.5,2.3L22.86,10.63C23.5,11.19 23.5,12.14 22.86,12.7C22.58,13 22.17,13 21.8,13Z",
  peopleGroup: "M16 17V19H2V17S2 13 9 13 16 17 16 17M12.5 7.5A3.5 3.5 0 1 0 9 11A3.5 3.5 0 0 0 12.5 7.5M15.94 13A5.32 5.32 0 0 1 18 17V19H22V17S22 13.37 15.94 13M15 4A3.39 3.39 0 0 0 13.07 4.59A5 5 0 0 1 13.07 10.41A3.39 3.39 0 0 0 15 11A3.5 3.5 0 0 0 15 4Z",
  person: "M12,4A4,4 0 0,1 16,8A4,4 0 0,1 12,12A4,4 0 0,1 8,8A4,4 0 0,1 12,4M12,14C16.42,14 20,15.79 20,18V20H4V18C4,15.79 7.58,14 12,14Z",
  toggle: "M17,7H7A5,5 0 0,0 2,12A5,5 0 0,0 7,17H17A5,5 0 0,0 22,12A5,5 0 0,0 17,7M17,15A3,3 0 0,1 14,12A3,3 0 0,1 17,9A3,3 0 0,1 20,12A3,3 0 0,1 17,15Z",
  bulb: "M12,2A7,7 0 0,0 5,9C5,11.38 6.19,13.47 8,14.74V17A1,1 0 0,0 9,18H15A1,1 0 0,0 16,17V14.74C17.81,13.47 19,11.38 19,9A7,7 0 0,0 12,2M9,21A1,1 0 0,0 10,22H14A1,1 0 0,0 15,21V20H9V21Z",
  label: "M17.63,5.84C17.27,5.33 16.67,5 16,5H5A2,2 0 0,0 3,7V17A2,2 0 0,0 5,19H16C16.67,19 17.27,18.66 17.63,18.15L22,12L17.63,5.84Z",
  pencil: "M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.12,5.12L18.87,8.87M3,17.25V21H6.75L17.81,9.93L14.06,6.18L3,17.25Z",
  trash: "M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z",
  grip: "M9,3H11V5H9V3M13,3H15V5H13V3M9,7H11V9H9V7M13,7H15V9H13V7M9,11H11V13H9V11M13,11H15V13H13V11M9,15H11V17H9V15M13,15H15V17H13V15M9,19H11V21H9V19M13,19H15V21H13V19Z",
  restore: "M13,3A9,9 0 0,0 4,12H1L4.89,15.89L4.96,16.03L9,12H6A7,7 0 0,1 13,5A7,7 0 0,1 20,12A7,7 0 0,1 13,19C11.07,19 9.32,18.21 8.06,16.94L6.64,18.36C8.27,20 10.5,21 13,21A9,9 0 0,0 22,12A9,9 0 0,0 13,3Z",
  // HealthCheck (1.65.0): Lebenszeichen an externe Dienste
  heartPulse: "M7.5,4A5.5,5.5 0 0,0 2,9.5C2,10 2.09,10.5 2.22,11H6.3L7.57,7.63C7.87,6.83 9.05,6.75 9.43,7.63L11.5,13L12.09,11.58C12.22,11.25 12.57,11 13,11H21.78C21.91,10.5 22,10 22,9.5A5.5,5.5 0 0,0 16.5,4C14.64,4 13,4.93 12,6.34C11,4.93 9.36,4 7.5,4V4M3,12.5A1,1 0 0,0 2,13.5A1,1 0 0,0 3,14.5H5.44L11,20C12,20.9 12,20.9 13,20L18.56,14.5H21A1,1 0 0,0 22,13.5A1,1 0 0,0 21,12.5H13.4L12.47,14.8C12.07,15.81 10.92,15.67 10.55,14.83L8.5,9.5L7.54,11.83C7.39,12.21 7.05,12.5 6.6,12.5H3Z",
  // Selbsttest (1.65.0)
  stethoscope: "M19,8C19.56,8 20,8.43 20,9A1,1 0 0,1 19,10C18.43,10 18,9.55 18,9C18,8.43 18.43,8 19,8M2,2V11C2,13.96 4.19,16.5 7.14,16.91C7.76,19.92 10.42,22 13.5,22A6.5,6.5 0 0,0 20,15.5V11.81C21.16,11.39 22,10.29 22,9A3,3 0 0,0 19,6A3,3 0 0,0 16,9C16,10.29 16.84,11.4 18,11.81V15.41C18,17.91 16,19.91 13.5,19.91C11.5,19.91 9.82,18.7 9.22,16.9C12,16.3 14,13.8 14,11V2H10V5H12V11A4,4 0 0,1 8,15A4,4 0 0,1 4,11V5H6V2H2Z",
  // Einrichtungsassistent (1.69.0): Zauberstab (MDI "auto-fix")
  // Einrichtungsassistent (1.91.0): "Kommen die Meldungen an?" (Handy mit Haken) und "Bereit zum Scharfschalten" (Schild mit Haken)
  cellphoneCheck: "M14.54 23H7C5.9 23 5 22.11 5 21V3C5 1.89 5.89 1 7 1H17C18.1 1 19 1.89 19 3V13C18.3 13 17.63 13.13 17 13.35V5H7V19H13C13 20.54 13.58 21.94 14.54 23M17.75 22.16L15 19.16L16.16 18L17.75 19.59L21.34 16L22.5 17.41L17.75 22.16",
  shieldCheck: "M10,17L6,13L7.41,11.59L10,14.17L16.59,7.58L18,9M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1Z",
  wand: "M7.5,5.6L5,7L6.4,4.5L5,2L7.5,3.4L10,2L8.6,4.5L10,7L7.5,5.6M19.5,15.4L22,14L20.6,16.5L22,19L19.5,17.6L17,19L18.4,16.5L17,14L19.5,15.4M22,2L20.6,4.5L22,7L19.5,5.6L17,7L18.4,4.5L17,2L19.5,3.4L22,2M13.34,12.78L15.78,10.34L13.66,8.22L11.22,10.66L13.34,12.78M14.37,7.29L16.71,9.63C17.1,10 17.1,10.65 16.71,11.04L5.04,22.71C4.65,23.1 4,23.1 3.63,22.71L1.29,20.37C0.9,20 0.9,19.35 1.29,18.96L12.96,7.29C13.35,6.9 14,6.9 14.37,7.29Z",
  // Plan der Übersicht (1.112.0): eigene, einfache Formen im Stil der übrigen. plan: Rahmen mit Wänden, layers: Stockwerke, cursor: Auswahlpfeil,
  // rect: Rechteck, poly: Vieleck (Umriss), crosshairs: Fadenkreuz (Steuerkreuz)
  plan: "M3,3H21V21H3ZM5,5V19H19V5ZM11,5H13V13H11ZM5,11H11V13H5ZM13,12H19V14H13ZM16,14H18V19H16Z",
  layers: "M12,16L19.36,10.27L21,9L12,2L3,9L4.63,10.27M12,18.54L4.62,12.81L3,14.07L12,21.07L21,14.07L19.37,12.8L12,18.54Z",
  // Verschieben (1.164.1, Wunsch des Nutzers 2026-12-06: der Mauszeiger passt am Handy nicht und sagt nicht "verschieben"): Pfeile in vier Richtungen
  move: "M13,6V11H18V7.75L22.25,12L18,16.25V13H13V18H16.25L12,22.25L7.75,18H11V13H6V16.25L1.75,12L6,7.75V11H11V6H7.75L12,1.75L16.25,6H13Z",
  rect: "M4,6H20V18H4ZM6,8V16H18V8Z",
  poly: "M4.5,18.5L6.0,6.5L14.5,3.5L20.0,11.5L14.0,20.0ZM13.2,17.0L16.9,11.7L13.5,6.7L8.2,8.6L7.3,16.0Z",
  // Auto-Ausrichten (seit 1.176.0, Mockup symbol-ausrichten-v1, Variante C, Entscheid des Nutzers 2026-12-08): Form in einer Wandecke mit Funken
  alignWall: "M2,2H22V4.2H4.2V22H2ZM6,6H16V16H6ZM8,8V14H14V8ZM19,13.5L20.2,17.3L24,18.5L20.2,19.7L19,23.5L17.8,19.7L14,18.5L17.8,17.3Z",
  // Räume erkennen (1.180.0): Grundriss mit Funken, passend zu "Auto-Ausrichten"
  roomsFind: "M2,2H18V9H16V4H11V8H9V4H4V11H9V9.5H11V13H4V18H11V15H13V20H2ZM19,13.5L20.2,17.3L24,18.5L20.2,19.7L19,23.5L17.8,19.7L14,18.5L17.8,17.3Z",
  crosshairs: "M3.05,13H1V11H3.05C3.5,6.83 6.83,3.5 11,3.05V1H13V3.05C17.17,3.5 20.5,6.83 20.95,11H23V13H20.95C20.5,17.17 17.17,20.5 13,20.95V23H11V20.95C6.83,20.5 3.5,17.17 3.05,13M12,5A7,7 0 0,0 5,12A7,7 0 0,0 12,19A7,7 0 0,0 19,12A7,7 0 0,0 12,5Z",
  // 3D-Ansicht des Plans (2.2.0): Plan in 2D, Würfel, Würfel durchsichtig (Wände vorne durchsichtig), niedrige Wand (Puppenhaus)
  map2d: "M15,19L9,16.89V5L15,7.11M20.5,3C20.44,3 20.39,3 20.34,3L15,5.1L9,3L3.36,4.9C3.15,4.97 3,5.15 3,5.38V20.5A0.5,0.5 0 0,0 3.5,21C3.55,21 3.61,21 3.66,20.97L9,18.9L15,21L20.64,19.1C20.85,19 21,18.85 21,18.62V3.5A0.5,0.5 0 0,0 20.5,3Z",
  cube: "M21,16.5C21,16.88 20.79,17.21 20.47,17.38L12.57,21.82C12.41,21.94 12.21,22 12,22C11.79,22 11.59,21.94 11.43,21.82L3.53,17.38C3.21,17.21 3,16.88 3,16.5V7.5C3,7.12 3.21,6.79 3.53,6.62L11.43,2.18C11.59,2.06 11.79,2 12,2C12.21,2 12.41,2.06 12.57,2.18L20.47,6.62C20.79,6.79 21,7.12 21,7.5V16.5M12,4.15L6.04,7.5L12,10.85L17.96,7.5L12,4.15M5,15.91L11,19.29V12.58L5,9.21V15.91M19,15.91V9.21L13,12.58V19.29L19,15.91Z",
  cubeScan: "M17,22V20H20V17H22V20.5C22,20.89 21.84,21.24 21.54,21.54C21.24,21.84 20.89,22 20.5,22H17M7,22H3.5C3.11,22 2.76,21.84 2.46,21.54C2.16,21.24 2,20.89 2,20.5V17H4V20H7V22M17,2H20.5C20.89,2 21.24,2.16 21.54,2.46C21.84,2.76 22,3.11 22,3.5V7H20V4H17V2M7,2V4H4V7H2V3.5C2,3.11 2.16,2.76 2.46,2.46C2.76,2.16 3.11,2 3.5,2H7M13,17.25L17,14.95V10.36L13,12.66V17.25M12,10.92L16,8.63L12,6.28L8,8.63L12,10.92M7,14.95L11,17.25V12.66L7,10.36V14.95M18.23,7.59C18.73,7.91 19,8.34 19,8.91V15.23C19,15.8 18.73,16.23 18.23,16.55L12.75,19.73C12.25,20.05 11.75,20.05 11.25,19.73L5.77,16.55C5.27,16.23 5,15.8 5,15.23V8.91C5,8.34 5.27,7.91 5.77,7.59L11.25,4.41C11.5,4.28 11.75,4.22 12,4.22C12.25,4.22 12.5,4.28 12.75,4.41L18.23,7.59Z",
  wallLow: "M3,12.5L12,8.5L21,12.5V16.5L12,20.5L3,16.5V12.5M12,10.7L6.4,13.2L12,15.7L17.6,13.2L12,10.7M5,15.2L11,17.9V17.4L5,14.7V15.2M19,15.2V14.7L13,17.4V17.9L19,15.2Z",
  // Weitere Symbole für Stockwerke (1.150.0, Wunsch des Nutzers 2026-12-05): Dach, Garten, Sport, Hobby und Räume
  roof: "M12,4L2,13L3.4,14.5L12,6.8L20.6,14.5L22,13L12,4ZM6,14.6V20H18V14.6L16,12.8V18H8V12.8L6,14.6Z",
  tree: "M11,21V16.74C10.53,16.91 10.03,17 9.5,17C7,17 5,15 5,12.5C5,11.23 5.5,10.09 6.36,9.27C6.13,8.73 6,8.13 6,7.5C6,5 8,3 10.5,3C12.06,3 13.44,3.8 14.25,5C14.33,5 14.41,5 14.5,5A5.5,5.5 0 0,1 20,10.5A5.5,5.5 0 0,1 14.5,16C14,16 13.5,15.93 13,15.79V21H11Z",
  flower: "M3,13A9,9 0 0,0 12,22C12,17 7.97,13 3,13M12,5.5A2.5,2.5 0 0,1 14.5,8A2.5,2.5 0 0,1 12,10.5A2.5,2.5 0 0,1 9.5,8A2.5,2.5 0 0,1 12,5.5M5.6,10.25A2.5,2.5 0 0,0 8.1,12.75C8.63,12.75 9.12,12.58 9.5,12.31C9.5,12.37 9.5,12.43 9.5,12.5A2.5,2.5 0 0,0 12,15A2.5,2.5 0 0,0 14.5,12.5C14.5,12.43 14.5,12.37 14.5,12.31C14.88,12.58 15.37,12.75 15.9,12.75C17.28,12.75 18.4,11.63 18.4,10.25C18.4,9.25 17.81,8.4 16.97,8C17.81,7.6 18.4,6.74 18.4,5.75C18.4,4.37 17.28,3.25 15.9,3.25C15.37,3.25 14.88,3.41 14.5,3.69C14.5,3.63 14.5,3.56 14.5,3.5A2.5,2.5 0 0,0 12,1A2.5,2.5 0 0,0 9.5,3.5C9.5,3.56 9.5,3.63 9.5,3.69C9.12,3.41 8.63,3.25 8.1,3.25A2.5,2.5 0 0,0 5.6,5.75C5.6,6.74 6.19,7.6 7.03,8C6.19,8.4 5.6,9.25 5.6,10.25M12,22A9,9 0 0,0 21,13C16,13 12,17 12,22Z",
  dumbbell: "M20.57,14.86L22,13.43L20.57,12L17,15.57L8.43,7L12,3.43L10.57,2L9.14,3.43L7.71,2L5.57,4.14L4.14,2.71L2.71,4.14L4.14,5.57L2,7.71L3.43,9.14L2,10.57L3.43,12L7,8.43L15.57,17L12,20.57L13.43,22L14.86,20.57L16.29,22L18.43,19.86L19.86,21.29L21.29,19.86L19.86,18.43L22,16.29L20.57,14.86Z",
  car: "M5,11L6.5,6.5H17.5L19,11M17.5,16A1.5,1.5 0 0,1 16,14.5A1.5,1.5 0 0,1 17.5,13A1.5,1.5 0 0,1 19,14.5A1.5,1.5 0 0,1 17.5,16M6.5,16A1.5,1.5 0 0,1 5,14.5A1.5,1.5 0 0,1 6.5,13A1.5,1.5 0 0,1 8,14.5A1.5,1.5 0 0,1 6.5,16M18.92,6C18.72,5.42 18.16,5 17.5,5H6.5C5.84,5 5.28,5.42 5.08,6L3,12V20A1,1 0 0,0 4,21H5A1,1 0 0,0 6,20V19H18V20A1,1 0 0,0 19,21H20A1,1 0 0,0 21,20V12L18.92,6Z",
  bed: "M19,7H11V14H3V5H1V20H3V17H21V20H23V11A4,4 0 0,0 19,7M7,13A3,3 0 0,0 10,10A3,3 0 0,0 7,7A3,3 0 0,0 4,10A3,3 0 0,0 7,13Z",
  silverware: "M11,9H9V2H7V9H5V2H3V9C3,11.12 4.66,12.84 6.75,12.97V22H9.25V12.97C11.34,12.84 13,11.12 13,9V2H11V9M16,6V14H18.5V22H21V2C18.24,2 16,4.24 16,6Z",
  laptop: "M4,6H20V16H4M20,18A2,2 0 0,0 22,16V6C22,4.89 21.1,4 20,4H4C2.89,4 2,4.89 2,6V16A2,2 0 0,0 4,18H0V20H24V18H20Z",
  wrench: "M22.7,19L13.6,9.9C14.5,7.6 14,4.9 12.1,3C10.1,1 7.1,0.6 4.7,1.7L9,6L6,9L1.6,4.7C0.4,7.1 0.9,10.1 2.9,12.1C4.8,14 7.5,14.5 9.8,13.6L18.9,22.7C19.3,23.1 19.9,23.1 20.3,22.7L22.6,20.4C23.1,20 23.1,19.3 22.7,19Z",
};
// Symbole aus mehreren Teilen: "Ansicht" ist ein Auge mit Zahnrad (das Zahnrad schneidet eine Lücke in das Auge, damit beide lesbar bleiben)
const RAW = {
  // Reiterleisten (1.143.0, Wunsch des Nutzers 2026-12-05: jede Reiterleiste trägt Symbole). Grenze eines Messwerts: die Linie ist die Grenze, der
  // Pfeil zeigt, auf welcher Seite der Wert liegen muss; "ausserhalb" hat zwei Grenzen und Pfeile nach beiden Seiten
  opAbove: `<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 19h16M12 15V5M8 9l4-4 4 4"/>`,
  // Hilfslinien im Plan-Editor (1.183.0): zwei gestrichelte Fluchten, die sich an einem Sensor kreuzen
  guides: `<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-dasharray="2.6 3.2" d="M12 2.5v19M2.5 12h19"/><rect x="8" y="8" width="8" height="8" rx="2.2" fill="currentColor"/>`,
  opBelow: `<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 5h16M12 9v10M8 15l4 4 4-4"/>`,
  opOutside: `<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 10h16M4 14h16M12 7V2.5M9.5 5 12 2.5 14.5 5M12 17v4.5M9.5 19 12 21.5 14.5 19"/>`,
  // "Gleichzeitig" (bis 1.142.0 "Nebenher") in der Wahl des Ablaufs (1.142.1, Wunsch des Nutzers 2026-12-05): zwei Pfeile nebeneinander, beide laufen zugleich
  // "Anzahl" der Runden einer Aktions-Gruppe: "3×" liest sich ohne Erklärung (1.142.1)
  times: `<text x="12" y="17.5" text-anchor="middle" font-size="15.5" font-weight="800" font-family="inherit" fill="currentColor">3×</text>`,
  flowSide: `<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 8h15M15.5 4.5 19 8l-3.5 3.5M4 16h15M15.5 12.5 19 16l-3.5 3.5"/>`,
  // Schriftgrösse (ein "A", das wächst) und Lage des Namens in der Form (Balken an seiner Stelle im Rahmen): Reiter im Plan-Editor (1.121.0, Wunsch des Nutzers 2026-12-03)
  sizeS: `<text x="12" y="19.5" text-anchor="middle" font-size="10" font-weight="700" font-family="inherit" fill="currentColor">A</text>`,
  sizeM: `<text x="12" y="19.5" text-anchor="middle" font-size="13.5" font-weight="700" font-family="inherit" fill="currentColor">A</text>`,
  sizeL: `<text x="12" y="19.5" text-anchor="middle" font-size="17.5" font-weight="700" font-family="inherit" fill="currentColor">A</text>`,
  sizeXL: `<text x="12" y="19.5" text-anchor="middle" font-size="22" font-weight="700" font-family="inherit" fill="currentColor">A</text>`,
  posCenter: `<rect x="3.5" y="3.5" width="17" height="17" rx="3" fill="none" stroke="currentColor" stroke-width="1.6" opacity=".55"/><rect x="7" y="10.5" width="10" height="3" rx="1.2" fill="currentColor"/>`,
  posTop: `<rect x="3.5" y="3.5" width="17" height="17" rx="3" fill="none" stroke="currentColor" stroke-width="1.6" opacity=".55"/><rect x="7" y="6" width="10" height="3" rx="1.2" fill="currentColor"/>`,
  posBottom: `<rect x="3.5" y="3.5" width="17" height="17" rx="3" fill="none" stroke="currentColor" stroke-width="1.6" opacity=".55"/><rect x="7" y="15" width="10" height="3" rx="1.2" fill="currentColor"/>`,
  // Lage "Manuell" (seit 1.141.0): der Balken frei im Rahmen, mit einem Kreuz aus Pfeilen zum Verschieben
  posManual: `<rect x="3.5" y="3.5" width="17" height="17" rx="3" fill="none" stroke="currentColor" stroke-width="1.6" opacity=".55"/><rect x="5.5" y="6" width="7" height="3" rx="1.2" fill="currentColor"/><path d="M15.5,11.2v7.6M11.7,15h7.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M15.5,10.4l-1.6,1.8h3.2zM15.5,19.6l-1.6,-1.8h3.2zM10.9,15l1.8,-1.6v3.2zM20.1,15l-1.8,-1.6v3.2z" fill="currentColor"/>`,
  paletteDots: `<path fill="currentColor" fill-rule="evenodd" d="M12,3A9,9 0 0,0 3,12A9,9 0 0,0 12,21A1.5,1.5 0 0,0 13.5,19.5C13.5,19.11 13.35,18.76 13.11,18.5C12.88,18.23 12.73,17.88 12.73,17.5A1.5,1.5 0 0,1 14.23,16H16A5,5 0 0,0 21,11C21,6.58 16.97,3 12,3Z"/>
    <circle cx="17.5" cy="10.5" r="1.5" fill="#e53935"/><circle cx="14.5" cy="6.5" r="1.5" fill="#fbc02d"/><circle cx="9.5" cy="6.5" r="1.5" fill="#43a047"/><circle cx="6.5" cy="10.5" r="1.5" fill="#1e88e5"/>`,
  viewOptions: `<mask id="ag-vo"><rect width="24" height="24" fill="#fff"/><circle cx="18" cy="18" r="5.4" fill="#000"/></mask>
    <g mask="url(#ag-vo)" transform="translate(0.3 -0.6) scale(.9)"><path fill="currentColor" d="M12,9A3,3 0 0,0 9,12A3,3 0 0,0 12,15A3,3 0 0,0 15,12A3,3 0 0,0 12,9M12,17A5,5 0 0,1 7,12A5,5 0 0,1 12,7A5,5 0 0,1 17,12A5,5 0 0,1 12,17M12,4.5C7,4.5 2.73,7.61 1,12C2.73,16.39 7,19.5 12,19.5C17,19.5 21.27,16.39 23,12C21.27,7.61 17,4.5 12,4.5Z"/></g>
    <g transform="translate(18 18) scale(.43) translate(-12 -12)"><path fill="currentColor" d="M12,15.5A3.5,3.5 0 0,1 8.5,12A3.5,3.5 0 0,1 12,8.5A3.5,3.5 0 0,1 15.5,12A3.5,3.5 0 0,1 12,15.5M19.43,12.97C19.47,12.65 19.5,12.33 19.5,12C19.5,11.67 19.47,11.34 19.43,11L21.54,9.37C21.73,9.22 21.78,8.95 21.66,8.73L19.66,5.27C19.54,5.05 19.27,4.96 19.05,5.05L16.56,6.05C16.04,5.66 15.5,5.32 14.87,5.07L14.5,2.42C14.46,2.18 14.25,2 14,2H10C9.75,2 9.54,2.18 9.5,2.42L9.13,5.07C8.5,5.32 7.96,5.66 7.44,6.05L4.95,5.05C4.73,4.96 4.46,5.05 4.34,5.27L2.34,8.73C2.21,8.95 2.27,9.22 2.46,9.37L4.57,11C4.53,11.34 4.5,11.67 4.5,12C4.5,12.33 4.53,12.65 4.57,12.97L2.46,14.63C2.27,14.78 2.21,15.05 2.34,15.27L4.34,18.73C4.46,18.95 4.73,19.03 4.95,18.95L7.44,17.94C7.96,18.34 8.5,18.68 9.13,18.93L9.5,21.58C9.54,21.82 9.75,22 10,22H14C14.25,22 14.46,21.82 14.5,21.58L14.87,18.93C15.5,18.67 16.04,18.34 16.56,17.94L19.05,18.95C19.27,19.03 19.54,18.95 19.66,18.73L21.66,15.27C21.78,15.05 21.73,14.78 21.54,14.63L19.43,12.97Z"/></g>`,
  // Ansicht speichern (seit 1.172.0, Mockup `diskette-auge-v1`, Variante E, Entscheid des Nutzers 2026-12-07): Auge mit Diskette als Plakette, wie "Ansicht"
  // (Auge mit Zahnrad); die Plakette ist grösser als dort, sonst liest sich die kleine Diskette wie ein Schloss
  viewSave: `<mask id="ag-vs"><rect width="24" height="24" fill="#fff"/><circle cx="17.6" cy="17.6" r="6.6" fill="#000"/></mask>
    <g mask="url(#ag-vs)"><path fill="currentColor" transform="translate(0 -1.2) scale(.92)" d="M12,9A3,3 0 0,0 9,12A3,3 0 0,0 12,15A3,3 0 0,0 15,12A3,3 0 0,0 12,9M12,17A5,5 0 0,1 7,12A5,5 0 0,1 12,7A5,5 0 0,1 17,12A5,5 0 0,1 12,17M12,4.5C7,4.5 2.73,7.61 1,12C2.73,16.39 7,19.5 12,19.5C17,19.5 21.27,16.39 23,12C21.27,7.61 17,4.5 12,4.5Z"/></g>
    <g transform="translate(17.6 17.6) scale(.56) translate(-12 -12)"><path fill="currentColor" d="M15,9H5V5H15M12,19A3,3 0 0,1 9,16A3,3 0 0,1 12,13A3,3 0 0,1 15,16A3,3 0 0,1 12,19M17,3H5C3.89,3 3,3.9 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V7L17,3Z"/></g>`,
};
// Eine eingestellte Zeit (Sekunden) einheitlich anzeigen: unter 60 s in Sekunden, ab 60 s in Minuten und Sekunden, ab 1 h mit Stunden;
// Teile, die null sind, entfallen ("2 min", "1 min 30 s", "1 h 5 min"). Die Kürzel sind in Deutsch und Englisch gleich.
// Akzentfarbe je Anlage (1.75.0, Wunsch des Nutzers 2026-11-21, Auswahl wie im Device Panel). "ha" folgt der Farbe des Home-Assistant-Themes (kein Wert);
// dieselben Schlüssel wie der Server (const.ACCENTS). Die Farbe gilt überall dort, wo das Panel sein Blau (--ag-primary) nutzt.
export const ACCENTS = [["ha", null], ["sky", "#4aa8f2"], ["ocean", "#3b82e0"], ["teal", "#3fb0c4"], ["indigo", "#7a82dc"], ["pink", "#c45ec8"], ["green", "#4a8f5f"]];
// Seit 1.136.0 (Entscheid des Nutzers 2026-12-04) ohne Orange, Rot und Graphit, "pink" weiter weg vom Rot des Alarms: die Bewegung auf dem Plan nimmt die
// Akzentfarbe, Orange und Rot gehören allein Wartung, Störung und Alarm (dieselbe Liste wie const.ACCENTS)
// Farbe der Bewegung auf dem Plan: die Akzentfarbe, ausser sie ist zu grau oder liegt im Bereich von Rot und Orange (ein eigenes Theme bei "ha"),
// dann ein festes Blau (Entscheid des Nutzers 2026-12-04)
export const MOTION_FALLBACK = "#1e88e5";
export const motionColor = (rgb) => {
  const m = String(rgb || "").match(/rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/);
  if (!m) return MOTION_FALLBACK;
  const [r, g, b] = m.slice(1, 4).map((v) => Number(v) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const sat = max === 0 ? 0 : d / max;
  if (sat < 0.25 || max < 0.2) return MOTION_FALLBACK;
  let hue = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  hue = (hue * 60 + 360) % 360;
  return hue < 50 || hue > 330 ? MOTION_FALLBACK : `rgb(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)})`;
};
export const accentColor = (key) => ACCENTS.find(([k]) => k === key)?.[1] || null;
// Raster der Farben als Knöpfe (Punkt in der Farbe, Name); `attr` ist das Attribut mit dem Ziel des Klicks, `data-key` der Schlüssel der Farbe
export const accentGrid = (current, attr, t) => `<div class="ag-acc" role="radiogroup" aria-label="${esc(t("accTitle"))}">${ACCENTS.map(([k, hex]) =>
  `<button type="button" role="radio" class="ag-accbtn ${current === k ? "on" : ""}" ${attr} data-key="${k}" aria-checked="${current === k}"><span class="ag-accdot" style="background:${hex || "var(--primary-color, #03a9f4)"}"></span><span>${esc(t(`acc_${k}`))}</span></button>`).join("")}</div>`;

// Vorschau der gewählten Farbe (Fenster der Akzentfarbe, Wunsch des Nutzers 2026-11-22): die Bausteine, in denen das Panel sie braucht, mit der Farbe nur in
// diesem Kasten (--ag-primary lokal). Sie sind eine kleine Simulation (Wunsch des Nutzers 2026-11-22): Reiter, Schalter, Haken, Pfeil und Knopf lassen sich
// antippen und ändern nur diese Anzeige (Zustand `pv`: tab, tog, chk, up, tag), nie etwas an der Anlage
export const ACC_PV = () => ({ tab: 0, tog: true, chk: true, up: true, tag: true, val: 62, flash: false });
export const accentPreview = (key, t, pv = ACC_PV()) => {
  const hex = accentColor(key);
  const b = (act, label, inner, cls = "") => `<button type="button" class="${cls}" data-sys="${act}" aria-label="${esc(label)}">${inner}</button>`;
  return `<div class="ag-accprev" style="${hex ? `--ag-primary:${hex}` : ""}"><div class="ag-accprev-t ag-t2">${esc(t("accPreview"))} · ${esc(t("accPvTry"))}</div>
    <div class="ag-accprev-body"><div class="ag-seg ag-accprev-seg" role="tablist">${[["accPvTab", "shield"], ["accPvTab2", "bell"]].map(([k, icon], i) =>
      `<button type="button" role="tab" class="${pv.tab === i ? "on" : ""}" data-sys="accpv-tab" data-i="${i}" aria-selected="${pv.tab === i}">${icon ? ic(icon, 16) : ""}<span>${esc(t(k))}</span></button>`).join("")}</div>
      <div class="ag-accprev-row">${b("accpv-btn", t("accPvBtn"), `${ic("check", 16)}${esc(pv.flash ? t("accPvDone") : t("accPvBtn"))}`, "ag-btn primary")}
        <button type="button" class="ag-toggle ${pv.tog ? "on" : ""}" role="switch" aria-checked="${pv.tog}" data-sys="accpv-tog" aria-label="${esc(t("accPvTog"))}"></button>
        ${b("accpv-round", t("accPvRound"), ic(pv.up ? "arrowUp" : "arrowDown", 16), "ag-accprev-round")}
        ${b("accpv-chk", t("accPvChk"), pv.chk ? ic("check", 14) : "", `ag-accprev-chk ${pv.chk ? "on" : ""}`)}</div>
      <div class="ag-accprev-row">${b("accpv-tag", t("accPvTag"), esc(t("accPvTag")), `ag-accprev-tag ${pv.tag ? "on" : ""}`)}<span class="ag-accprev-link">${esc(t("accPvLink"))}</span><input type="range" class="ag-accprev-range" data-sys="accpv-val" min="0" max="100" value="${pv.val}" style="--v:${pv.val}%" aria-label="${esc(t("accPvSlider"))}"></div></div></div>`;
};
// Kleine Vorschau in der Zeile der Seite: Punkt wie am Logo (mit Ring und Schimmer), Schalter, Pille und Balken in der Farbe

export const fmtDur = (seconds) => {
  const n = Math.max(0, Math.round(Number(seconds) || 0));
  if (n < 60) return `${n} s`;
  const h = Math.floor(n / 3600);
  const m = Math.floor((n % 3600) / 60);
  const s = n % 60;
  return [h && `${h} h`, m && `${m} min`, s && `${s} s`].filter(Boolean).join(" ");
};

// Das gezeichnete Schloss (seit 1.135.0 am Knopf "Ansicht sperren" des Plans, seit 1.149.0 gemeinsam, Wunsch des Nutzers 2026-12-05): Bügel
// (.ag-lk-sh) und Körper (.ag-lk-bd) sind eigene Teile, damit der Bügel aufklappen kann. Überall, wo ein Schloss als Gerät steht, dasselbe Symbol:
// `ic("lockShut")` verriegelt, `ic("lockAjar")` entriegelt oder offen (Klasse `ag-lkg open`, ohne Bewegung). Nur der Plan bewegt den Bügel
// (Klasse `go` und `--lk-d`, plan.js). `cls` und `style` kommen nie vom Nutzer.
const LOCK_PARTS = '<path class="ag-lk-sh" d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/><path class="ag-lk-bd" fill-rule="evenodd" d="M6.5 10h11A1.5 1.5 0 0 1 19 11.5v8a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-8A1.5 1.5 0 0 1 6.5 10Zm5.5 3.6a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8Z"/>';
export const lockSvg = (size = 20, cls = "", style = "") =>
  `<svg class="ag-ic ag-lk${cls ? ` ${cls}` : ""}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"${style ? ` style="${style}"` : ""}>${LOCK_PARTS}</svg>`;
const LOCK_GLYPHS = { lockShut: "ag-lkg", lockAjar: "ag-lkg open" };

export const ic = (name, size = 18) => (LOCK_GLYPHS[name] ? lockSvg(size, LOCK_GLYPHS[name]) :
  `<svg class="ag-ic" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${RAW[name] || `<path fill="currentColor" d="${P[name]}"/>`}</svg>`);

// Regler der Lautstärke (seit 1.143.0, Wunsch und Entscheide des Nutzers 2026-12-05, Mockup `lautstaerke-regler-v1`, Variante E): eine Spur
// mit Füllung in der Akzentfarbe, so hoch wie ein Schalter (22 px), darin das Symbol des Lautsprechers je Pegel, rechts ein Zahlfeld für den genauen Wert. Unter der Spur
// liegt unsichtbar ein echtes `input[type=range]` (Ziehen, Tastatur, Screenreader); es trägt die Attribute des Aufrufers (`attr`), an ihm hängt die
// bisherige Behandlung. Das Panel hält Spur, Symbol und Zahlfeld über `volumePaint` gleich (`_onInput`, `_onChange`).
const volIcon = (v) => (v <= 0 ? "volOff" : v < 34 ? "volLow" : v < 67 ? "volMid" : "volHigh");
export const volumeClamp = (value) => Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
// Fusszeile (1.156.1, Wunsch des Nutzers 2026-12-05): die Anzeige der Änderungen nimmt immer den Platz ihrer längsten Form ein, damit
// "Rückgängig" und "Wiederholen" daneben nie hin und her springen. Die unsichtbaren Formen liegen in derselben Zelle eines Rasters; ihr Text
// steht nur in CSS (`attr(data-t)`), damit er nie im Text der Seite erscheint. `forms`: [Klasse, Text, Symbol-HTML].
export function steadyText(visible, forms) {
  return `<span class="ag-steady">${visible}${forms.map(([cls, text, icon = ""]) => `<span class="${cls}" data-steady data-t="${esc(text)}" aria-hidden="true">${icon}</span>`).join("")}</span>`;
}

export function volumeSlider(label, attr, value, name = label) {
  const v = volumeClamp(value);
  return `<div class="ag-ef-range ag-vs"><label><span>${esc(label)}</span></label><div class="ag-vs-line"><div class="ag-vs-track${v ? "" : " zero"}" style="--vs:${v}%"><i></i><span class="ag-vs-ic" data-icon="${volIcon(v)}">${ic(volIcon(v), 16)}</span><input type="range" class="ag-vs-range" ${attr} min="0" max="100" step="1" value="${v}" aria-label="${esc(name)}"></div><span class="ag-num ag-vs-num"><input type="number" inputmode="numeric" min="0" max="100" step="1" value="${v}" data-vs="num" aria-label="${esc(name)}"><span class="ag-t2">%</span></span></div></div>`;
}
// Spur, Symbol und (ausser beim Tippen im Zahlfeld selbst) das Zahlfeld auf den Wert stellen; das Symbol wird nur bei einem Wechsel der Stufe ersetzt
export function volumePaint(box, value, number = true) {
  const v = volumeClamp(value);
  const track = box.querySelector(".ag-vs-track");
  track.style.setProperty("--vs", `${v}%`);
  track.classList.toggle("zero", v === 0);
  const icon = box.querySelector(".ag-vs-ic");
  if (icon.dataset.icon !== volIcon(v)) {
    icon.dataset.icon = volIcon(v);
    icon.innerHTML = ic(volIcon(v), 16);
  }
  if (number) box.querySelector('[data-vs="num"]').value = String(v);
}

// Akku- und Empfangssymbol mit Füllstand (Wunsch des Nutzers 2026-11-28: "Akku zeigt bei voll einen gefüllten Akku, Empfang übernimmt die Balken, zum Beispiel in der Akzentfarbe").
// Akku: Umriss wie "battery", innen von unten gefüllt nach Prozent (unter der Schwelle orange, ab der Hälfte der Schwelle rot, sonst Akzentfarbe); ohne Wert nur der Umriss.
// Empfang: vier Balken, so viele in der Akzentfarbe wie die Stufe sagt, die übrigen gedimmt; ohne Wert alle gedimmt.
export const batteryLevel = (pct) => (Number.isFinite(pct) ? Math.max(0, Math.min(100, pct)) : null);
export const batteryIc = (pct, size = 22, low = 20) => {
  const v = batteryLevel(pct);
  const h = v === null ? 0 : (14 * v) / 100;
  const colour = v === null ? "currentColor" : v <= low / 2 ? "var(--ag-error)" : v <= low ? "var(--ag-warning)" : "var(--ag-primary)";
  return `<svg class="ag-ic ag-ic-battery" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" data-level="${v === null ? "" : Math.round(v)}"><path fill="currentColor" d="${P.battery}"/>${h > 0 ? `<rect class="ag-ic-fill" x="8" y="${(20 - h).toFixed(2)}" width="8" height="${h.toFixed(2)}" fill="${colour}"/>` : ""}</svg>`;
};
// Stufe 0 bis 4: dBm nach den Zonen der Grafik (gut ab -65, mittel bis -80, schwach darunter), LQI (0 bis 255) und Prozent in Vierteln
export const signalBars = (value, unit) => {
  if (!Number.isFinite(value)) return null;
  if (unit === "dBm") return value >= -55 ? 4 : value >= -65 ? 3 : value >= -80 ? 2 : 1;
  const max = unit === "LQI" ? 255 : 100;
  const f = value / max;
  return f >= 0.75 ? 4 : f >= 0.5 ? 3 : f >= 0.25 ? 2 : f > 0 ? 1 : 0;
};
export const signalIc = (bars, size = 22) => {
  const heights = [6, 10, 14, 18];
  const rects = heights.map((h, i) => {
    const lit = bars !== null && i < bars;
    return `<rect x="${3 + i * 5}" y="${21 - h}" width="3.4" height="${h}" rx="0.8" fill="${lit ? "var(--ag-primary)" : "currentColor"}"${lit ? "" : ' opacity=".28"'}/>`;
  }).join("");
  return `<svg class="ag-ic ag-ic-signal" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" data-bars="${bars === null ? "" : bars}">${rects}</svg>`;
};

// Play-Knöpfe (Vorgabe des Nutzers, 2026-11-17): Jeder Play-Knopf im Panel wird beim Drücken rot und zum Stopp-Knopf, überall gleich
// (Klasse "ag-running" in styles.js). Läuft etwas, das sich anhalten lässt (Test der Aktionen, Ton), stoppt der Knopf es. Einmalige Tests
// (Testmeldung, ein Schritt der Überwachung) sind nach dem Senden schon fertig: der Knopf bleibt rot, bis der Server geantwortet hat, mindestens
// ONCE_MS (sonst wäre der Wechsel nicht zu sehen); Stopp beendet dort nur die Anzeige, eine gesendete Meldung lässt sich nicht zurückholen.
export const ONCE_MS = 1500;

// Knopf eines einmaligen Tests. `key` sagt, welcher Test es ist: läuft er (owner.onceKey === key), ist der Knopf rot mit Stopp-Symbol. Der Knopf
// wird beim Wechsel nur umgemalt (paintOnce), nie neu gezeichnet: ein offenes Fenster behält Eingaben und Fokus.
export function onceBtn(key, attrs, { running = false, label, stopLabel, text = "", size = 18, cls = "ag-iconbtn", disabled = false, title = "" }) {
  const tip = running ? stopLabel : title || label;
  return `<button type="button" class="${cls} ${running ? "ag-running" : ""}" ${attrs} data-once="${esc(key)}" data-label="${esc(label)}" data-stop="${esc(stopLabel)}" data-tip="${esc(title || label)}"
    ${disabled && !running ? "disabled" : ""} aria-label="${esc(running ? stopLabel : label)}" title="${esc(tip)}">${ic(running ? "stop" : "play", size)}${esc(text)}</button>`;
}

// Alle Knöpfe einmaliger Tests in den Bereichen `roots` dem laufenden Test `key` anpassen (rot und Stopp oder wieder Play)
export function paintOnce(roots, key) {
  for (const root of roots) {
    for (const b of root?.querySelectorAll?.("[data-once]") || []) {
      const run = b.dataset.once === key;
      b.classList.toggle("ag-running", run);
      const svg = b.querySelector("svg");
      if (svg) svg.outerHTML = ic(run ? "stop" : "play", Number(svg.getAttribute("width")) || 18);
      b.setAttribute("aria-label", run ? b.dataset.stop : b.dataset.label);
      b.title = run ? b.dataset.stop : b.dataset.tip;
      if (run) b.disabled = false;
    }
  }
}

// Einen einmaligen Test ausführen: Knopf rot, Arbeit, mindestens ONCE_MS, dann wieder Play (wenn nicht inzwischen gestoppt oder ersetzt)
export async function runOnce(owner, key, work, paint) {
  owner.onceKey = key;
  paint();
  const started = Date.now();
  try {
    await work();
  } finally {
    const rest = ONCE_MS - (Date.now() - started);
    if (rest > 0) await new Promise((resolve) => setTimeout(resolve, rest));
    if (owner.onceKey === key) {
      owner.onceKey = null;
      paint();
    }
  }
}

// Kopieren in die Zwischenablage (1.64.0 zusammengelegt, Wunsch des Nutzers: auch im Fenster "Anlage hinzufügen"): überall derselbe Knopf und
// dieselbe Rückmeldung. Bisher nur in der Sensoransicht (`sensorview.js`). `attrs` trägt das Attribut des zuständigen Klick-Handlers.
export const copyBtn = (value, label, attrs = "", cls = "") =>
  `<button type="button" class="ag-iconbtn ag-copy ${cls}" ${attrs} data-value="${esc(value)}" aria-label="${esc(label)}" title="${esc(label)}">${ic("copy", 16)}</button>`;

// Wert des Knopfs `el` in die Zwischenablage. Der Browser erlaubt `navigator.clipboard` im Panel (iframe) nicht überall (Companion App, kein
// HTTPS): dann der Weg über ein verstecktes Textfeld, in einem offenen Fenster in diesem (ausserhalb eines modalen Fensters lässt sich nichts
// markieren). Rückmeldung am Knopf selbst (Häkchen oder Warnzeichen), ein Hinweis läge hinter dem Fenster. `doc`: Dokument des Panels.
export async function copyValue(el, doc) {
  const value = el.dataset.value || "";
  let ok = false;
  try {
    await doc.defaultView.navigator.clipboard.writeText(value);
    ok = true;
  } catch {
    try {
      const area = doc.createElement("textarea");
      area.value = value;
      area.setAttribute("readonly", "");
      area.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none";
      (el.closest("dialog") || doc.body).appendChild(area);
      area.select();
      area.setSelectionRange(0, value.length);
      ok = doc.execCommand("copy");
      area.remove();
    } catch {
      ok = false;
    }
  }
  el.classList.toggle("done", ok);
  el.classList.toggle("fail", !ok);
  el.innerHTML = ic(ok ? "check" : "alert", 16);
  clearTimeout(el._copyTimer);
  el._copyTimer = setTimeout(() => {
    el.classList.remove("done", "fail");
    el.innerHTML = ic("copy", 16);
  }, 1600);
  return ok;
}

// Feld über der Bildschirmtastatur halten (seit 1.187.1, Meldung des Nutzers 2026-12-09: das Zoom-Feld unter dem Plan verschwand am iPhone unter der
// Tastatur). Das Panel steht in einem iframe fester Höhe und scrollt nur in .ag-content; iOS schiebt das Feld darum nicht selbst hoch. Die Tastatur
// verkleinert nur die sichtbare Fläche des obersten Fensters (visualViewport von top, gleiche Herkunft), darum wird dort gemessen und die Lage der
// iframes dazugerechnet. Sobald die Tastatur da ist, rollt der nächste Rollbereich so weit, dass `row` knapp darüber steht. Fehlt unten Platz, hält ein
// Abstand unter `row` ihn frei, bis das Feld den Fokus verliert (nur das eigene Element, nie eines von Home Assistant). Nur mit Touch; jeder Fehler lässt
// alles, wie es ist.
export const KB_GAP = 12;
function topView() {
  let w = window;
  let dy = 0;
  try {
    while (w !== w.top && w.frameElement) {
      dy += w.frameElement.getBoundingClientRect().top + (w.frameElement.clientTop || 0);
      w = w.parent;
    }
    return { w, dy, vv: w.visualViewport };
  } catch (_err) {
    return { w: window, dy: 0, vv: window.visualViewport };
  }
}
export function keepAboveKeyboard(input, row) {
  try {
    if (!input || !row || input.__agKb || !window.matchMedia?.("(pointer: coarse)").matches) return;
    const { vv } = topView();
    if (!vv) return;
    const before = row.style.marginBottom;
    let added = 0;
    const scroller = () => {
      for (let n = row.parentElement || row.getRootNode().host; n; n = n.parentElement || n.getRootNode?.().host) {
        const oy = window.getComputedStyle(n).overflowY;
        if ((oy === "auto" || oy === "scroll") && n.scrollHeight > n.clientHeight + 1) return n;
      }
      return document.scrollingElement || document.documentElement;
    };
    const fit = () => {
      if (!input.isConnected || input.getRootNode().activeElement !== input) return;
      const { w, dy } = topView();
      const bottom = vv.offsetTop + vv.height;
      // Ohne Tastatur ist nichts zu tun (bevor sie erscheint oder ohne Bildschirmtastatur)
      if (bottom >= w.innerHeight - 40) return;
      const need = row.getBoundingClientRect().bottom + dy + KB_GAP - bottom;
      if (need <= 0) return;
      added += need;
      row.style.marginBottom = `${added}px`;
      const sc = scroller();
      if (sc === document.scrollingElement || sc === document.documentElement) window.scrollBy(0, need);
      else sc.scrollTop += need;
    };
    const timers = [150, 400, 800].map((ms) => window.setTimeout(fit, ms));
    const done = () => {
      timers.forEach((id) => window.clearTimeout(id));
      vv.removeEventListener("resize", fit);
      vv.removeEventListener("scroll", fit);
      input.removeEventListener("blur", done);
      input.__agKb = false;
      if (row.isConnected) row.style.marginBottom = before;
    };
    input.__agKb = true;
    vv.addEventListener("resize", fit);
    vv.addEventListener("scroll", fit);
    input.addEventListener("blur", done);
  } catch (_err) {
    // reine Bequemlichkeit: lieber verdeckt als ein Fehler im Panel
  }
}

// Maskieren auch von Anführungszeichen: Namen landen in Attributen (LEARNINGS)
// Zeile unter dem Plan (1.185.0, Mockup plan-steuerung-v1, Entscheid des Nutzers 2026-12-08): passt ein Text der Knöpfe ([data-fit]) nicht neben die Zoom-Leiste,
// stehen nur die Symbole da, und die Knöpfe teilen sich den Platz zu gleichen Teilen (Klasse tight). Der Text hat Vorrang: zuerst wird ohne tight gemessen.
export function fitCtl(root) {
  for (const row of root?.querySelectorAll?.(".ag-pl-ctl") || []) {
    if (!row.isConnected || !row.clientWidth) continue;
    row.classList.remove("tight", "noghost");
    const cut = (e) => e && e.scrollWidth > e.clientWidth + 1;
    const over = () => cut(row) || [...row.querySelectorAll("[data-fit]")].some((b) => cut(b) || cut(b.querySelector(":scope > span")));
    // Platzhalter der Zoom-Leiste (1.187.1): passt der Text daneben nicht (schmale Handys), fällt zuerst der Platzhalter weg, erst dann der Text
    if (over() && row.querySelector(":scope > .ag-pl-zoomghost")) row.classList.add("noghost");
    row.classList.toggle("tight", over());
  }
}

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const MODE_ICON = { off: "shieldOff", home: "shieldHome", away: "shieldAway", night: "moon" };
export const MODE_KEY = { off: "modeOff", home: "modeHome", away: "modeAway", night: "modeNight" };
export const ARMED = { armed_home: "home", armed_away: "away", armed_night: "night" };
export const DC = {
  door: ["door", "dcDoor"], window: ["window", "dcWindow"], opening: ["door", "dcOpening"], garage_door: ["garage", "dcGarage"],
  motion: ["motion", "dcMotion"], occupancy: ["motion", "dcOccupancy"], presence: ["motion", "dcPresence"],
  smoke: ["smoke", "dcSmoke"], gas: ["smoke", "dcGas"], carbon_monoxide: ["smoke", "dcCo"], moisture: ["water", "dcMoisture"],
  vibration: ["sensor", "dcVibration"], tamper: ["alert", "dcTamper"], safety: ["alert", "dcSafety"], sound: ["sensor", "dcSound"],
  glass_break: ["window", "dcGlass"],
  heat: ["fire", "dcHeat"], lock: ["lockClosed", "dcLock"], moving: ["motion", "dcMoving"],
  // Messwerte (Überwachung, 1.48.0)
  temperature: ["thermo", "dcTemperature"], humidity: ["humidity", "dcHumidity"], carbon_dioxide: ["gauge", "dcCo2"], pressure: ["gauge", "dcPressure"],
  illuminance: ["bulb", "dcIlluminance"], pm25: ["gauge", "dcPm"], pm10: ["gauge", "dcPm"], aqi: ["gauge", "dcAqi"], volatile_organic_compounds: ["gauge", "dcVoc"],
};
export const MEASURE_CLASSES = new Set(["temperature", "humidity", "carbon_dioxide", "pressure", "illuminance", "pm25", "pm10", "aqi", "volatile_organic_compounds"]);
export const OPENINGS = new Set(["door", "window", "opening", "garage_door"]);
export const MOTION = new Set(["motion", "occupancy", "presence"]);
// Luftqualität unter den Messwerten (CO2, CO, Feinstaub, VOC, AQI, NO2, Ozon, SO2)
export const AIR = new Set(["carbon_dioxide", "carbon_monoxide", "pm1", "pm25", "pm10", "aqi", "volatile_organic_compounds", "volatile_organic_compounds_parts", "nitrogen_dioxide", "ozone", "sulphur_dioxide"]);
// Art eines Messwerts für die Filter: Temperatur, Luftfeuchtigkeit, Helligkeit, Luftqualität, sonst "Weitere" (etwa Luftdruck)
export const measureKind = (dc) => (dc === "temperature" || dc === "humidity" || dc === "illuminance" ? dc : AIR.has(dc) ? "air" : "other");
// Filter der Sensoren unter Konfiguration › Sensoren und im Fenster "Sensoren hinzufügen" (seit 1.72.0, Wunsch des Nutzers 2026-11-20, 13:56): Messwerte
// nach Art statt einer Pille "Messwerte"; Wassermelder mit eigener Pille (Wunsch des Nutzers 14:45: "das kommt oft vor"); "Weitere" nimmt alles, was keine
// eigene Pille hat (Rauch, Gas, CO, Hitze, Erschütterung, Sabotage, Geräusch, Glasbruch, Schloss, Bewegung eines Geräts, Sicherheit, Luftdruck). Zu sehen
// sind nur die Pillen, zu denen es Sensoren gibt (`sensorFilters`)
export const SENSOR_FILTERS = [["all", "filterAll"], ["openings", "filterOpenings"], ["motion", "filterMotion"], ["water", "dcMoisture"], ["temperature", "dcTemperature"],
  ["humidity", "dcHumidity"], ["illuminance", "dcIlluminance"], ["air", "dcAqi"], ["locks", "filterLocks"], ["other", "filterOther"]];
// Schlösser (1.149.0, Entscheid des Nutzers 2026-12-05): Geräte der Domain lock als reine Anzeige (Übersicht, Plan, Sensoransicht). Nie ein Auslöser,
// nie in einer Zone; das Panel liest nur ihren Zustand. `lockView` übersetzt den Zustand von Home Assistant in Art (`k`), Symbol und Textschlüssel:
// verriegelt ist ruhig, entriegelt und offen zählen wie ein offener Sensor, "klemmt" ist eine Störung, alles andere "nicht erreichbar".
export const isLock = (id) => String(id || "").startsWith("lock.");
const LOCK_VIEWS = {
  locked: ["locked", "lockShut", "lockLocked"], unlocked: ["unlocked", "lockAjar", "lockUnlocked"], unlocking: ["unlocked", "lockAjar", "lockUnlocked"],
  locking: ["unlocked", "lockAjar", "lockUnlocked"], open: ["open", "lockAjar", "lockIsOpen"], opening: ["open", "lockAjar", "lockIsOpen"],
  jammed: ["jammed", "lockShut", "lockJammed"],
};
export const lockView = (state) => {
  const [k, icon, text] = LOCK_VIEWS[state] || ["gone", "lockShut", "stUnavailable"];
  return { k, icon, text, open: k === "unlocked" || k === "open", fault: k === "jammed", gone: k === "gone" };
};
// Symbol und Textschlüssel der Art eines Sensors für Listen ohne Zustand (Auswahl, Ausnahmen, Plan-Editor); ein Schloss ist immer "Schloss"
export const sensorArt = (info) => (info?.type === "lock" ? ["lockShut", "typeLock"] : DC[info?.device_class] || [info?.kind === "value" ? "gauge" : "sensor", "dcOther"]);
export const sensorKind = (info) => (info?.type === "lock" ? "locks" : info?.kind === "value" ? measureKind(info.device_class) : OPENINGS.has(info?.device_class) ? "openings"
  : MOTION.has(info?.device_class) ? "motion" : info?.device_class === "moisture" ? "water" : "other");
export const sensorFilters = (infos) => {
  const kinds = new Set(infos.map(sensorKind));
  return SENSOR_FILTERS.filter(([k]) => k === "all" || kinds.has(k));
};
export const LOW_BATTERY = 20;
// Messfehler im Batteriestand (1.188.0, battery_guard.py): ein Abfall um mindestens so viele Punkte unter den glaubwürdigen Stand des Servers
// (`battery_levels`) wird erst nach dessen Bestätigung gezeigt. Der Server rechnet mit derselben Zahl (JUMP_POINTS, ein Test vergleicht beide).
export const BATTERY_JUMP = 25;
export function credibleBattery(raw, level) {
  if (!Number.isFinite(raw)) return raw;
  return Number.isFinite(level) && raw <= level - BATTERY_JUMP ? level : raw;
}

export const POLL_MS = 30000;
// Messwerte, Batterie und Empfang: so oft werden die Ansichten höchstens neu gezeichnet, wenn sich nur solche Werte ändern (1.60.0).
// Zustände der Anlagen und der Sensoren (offen, zu, Bewegung, Alarm) erscheinen sofort.
export const SOFT_MS = 2000;
export const WS_TIMEOUT_MS = 20000;

// callWS wirft nicht immer einen Error (LEARNINGS): Text und Verbindungsfehler robust erkennen
export const errText = (err) => {
  if (!err) return String(err);
  const text = err.message || err.code || err.error?.message || err.error?.code || err.reason;
  if (text) return String(text);
  if (typeof err !== "object") return String(err);
  // Ein Objekt ohne bekannte Felder (nach dem Wiederöffnen der App): nie "[object Object]" zeigen (1.95.0)
  try {
    const json = JSON.stringify(err);
    if (json && json !== "{}") return json.slice(0, 120);
  } catch (_e) {
    /* nicht darstellbar */
  }
  return err.type ? String(err.type) : "unknown";
};
export const isConnectionError = (err) => err === 1 || err === 3 || err?.code === 3 || /connection.?lost|socket/i.test(String(err?.message || err));


// Optionen pro Sensor (Reihenfolge wie im Seitenblatt) und Sensorarten (wie const.py)
export const OPTIONS = [
  { key: "always", icon: "flash", name: "optAlways", hint: "optAlwaysHint", short: "optAlwaysShort" },
  // Seit 1.87.0 als "Muss beim Scharfschalten geschlossen sein" angezeigt (Entscheid des Nutzers 2026-11-24): der Schalter zeigt das Gegenteil des
  // gespeicherten Werts (invert), gespeichert bleibt "open_ok". Bei Bewegungsmeldern nicht angezeigt (notFor): ein Melder darf beim Scharfschalten
  // ausgelöst sein, ihr Wert bleibt die Voreinstellung. Der Kurztext in der Tabelle erscheint wie bisher, wenn der Sensor offen sein darf.
  { key: "open_ok", invert: true, notFor: ["motion"], icon: "door", name: "optMustClose", hint: "optMustCloseHint", short: "optOpenOkShort" },
  // "Beim Scharfschalten umgehen" (bis 1.91.x, eingerückt unter "Muss geschlossen sein") ist seit 1.92.0 gestrichen (Frage des Nutzers 2026-11-26:
  // "das widerspricht sich doch"); gespeicherte Werte stellt der Server auf "darf offen sein" um (settings.fold_bypass)
  // Muss beim Scharfschalten erreichbar sein (1.87.0, Code-Review M4): ohne Kurztext in der Tabelle (bei fast allen Sensoren an)
  { key: "reachable", icon: "signal", name: "optReachable", hint: "optReachableHint", short: null },
  { key: "arm_on_close", icon: "lockClosed", name: "optArmOnClose", hint: "optArmOnCloseHint", short: "optArmOnCloseShort" },
  { key: "offline_alarm", icon: "offline", name: "optOffline", hint: "optOfflineHint", short: "optOfflineShort" },
  { key: "confirm", icon: "groups", name: "optConfirm", hint: "optConfirmHint", short: "optConfirmShort" },
  { key: "report_only", icon: "bell", name: "optReport", hint: "optReportHint", short: "optReportShort" },
];
// Erscheint die Option für einen Sensor dieser Art? `eff(key)` liefert den wirksamen gespeicherten Wert. Eine Option mit `under` erscheint nur,
// solange der übergeordnete Schalter an ist (wie er angezeigt wird: bei "invert" das Gegenteil des gespeicherten Werts). Seit 1.92.0 hat keine
// Option mehr `under`; der Weg bleibt für einen Schalter, der nur mit einem anderen wirkt (CLAUDE.md)
export const optionShown = (o, type, eff) => {
  if (o.notFor?.includes(type || "other")) return false;
  if (!o.under) return true;
  const parent = OPTIONS.find((x) => x.key === o.under);
  return parent ? optionShown(parent, type, eff) && (parent.invert ? !eff(parent.key) : Boolean(eff(parent.key))) : true;
};
export const TYPES = [
  ["door", "door", "typeDoor"], ["window", "window", "typeWindow"], ["motion", "motion", "typeMotion"],
  ["environment", "smoke", "typeEnvironment"], ["tamper", "alert", "typeTamper"], ["other", "sensor", "typeOther"],
];
export const DEFAULT_PRESETS = { door: ["reachable", "arm_on_close"], window: ["reachable"], motion: ["open_ok", "reachable"], environment: ["always"], tamper: ["offline_alarm"], other: [] };
export const GONE = new Set(["unavailable", "unknown"]);
// Zeitpunkt im Mini-Fenster eines Sensors auf dem Plan (1.151.0, Wunsch des Nutzers 2026-12-05; vorher stand ab vorgestern nur "3. Dez."): von heute
// nur die Uhrzeit, sonst Datum und Uhrzeit, aus einem früheren Jahr mit Jahr. Sprache und Schreibweise wie Home Assistant (`locale`).
export const fmtStamp = (iso, locale, now = new Date()) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const time = d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === now.toDateString()) return time;
  const date = d.toLocaleDateString(locale, { day: "numeric", month: "short", ...(d.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) });
  return `${date}, ${time}`;
};
// Plan der Übersicht (1.112.0): Dauer des Nachleuchtens einer Bewegung in Sekunden (0 = aus); der Server kennt sie nicht, sie gehört zur Ansicht des Geräts
export const PLAN_GLOWS = [0, 5, 10, 30, 60, 300]; // 5 und 10 Sekunden seit 1.132.0 (Wunsch des Nutzers: 30 s sind lang, um eine Bewegung zu verfolgen)

// Suche in den Listen der Fenster (Routinen, eigene Töne, Sicherungen; 1.60.0): jedes Wort der Eingabe muss in einem der Texte vorkommen,
// Gross- und Kleinschreibung zählen nicht. Die Texte sind alles, was die Zeile zeigt, dazu, was man kennt, aber nicht sieht (Entitäts-IDs).
export const matchQuery = (q, ...parts) => {
  const hay = parts.flat().filter(Boolean).join(" ").toLowerCase();
  return String(q || "").toLowerCase().split(/\s+/).filter(Boolean).every((word) => hay.includes(word));
};
// Das Suchfeld dazu, im Design der übrigen Listen: `attr` ist das Ereignis-Attribut des Moduls (data-sys ...), `name` der Wert darin;
// der Knopf zum Leeren heisst `<name>-clear`
// Der Tabellenkopf eines Fensters mit Liste klebt unter dessen klebendem Kopf (Titel und Suche), nicht dahinter (Vorgabe: der Tabellenkopf scrollt nie weg).
// Die Höhe des Kopfs kennt erst der Browser, darum nach dem Zeichnen und im nächsten Bild (nach showModal) gemessen (seit 1.160.0 für alle Fenster mit Listen)
export function stickHead(dlg) {
  const run = () => {
    const head = dlg?.querySelector(".ag-pop-head");
    if (head) dlg.style.setProperty("--ag-pophead", `${head.offsetHeight}px`);
  };
  run();
  window.requestAnimationFrame(run);
}

export const searchField = (attr, name, value, label, clearLabel) => `<label class="list-search">${ic("search", 18)}<input type="search" ${attr}="${name}" placeholder="${esc(label)}" value="${esc(value)}" aria-label="${esc(label)}" autocomplete="off">
  <button type="button" class="ag-clear" ${attr}="${name}-clear" aria-label="${esc(clearLabel)}" ${value ? "" : "hidden"}>${ic("close", 16)}</button></label>`;

// Kapitel in den Einstellungen (wie in Device Panel): Titel mit Strich davor, optional eine Zeile Erklärung, darunter die Karte
// Titel eines Fensters mit dem Symbol seines Kapitels (1.66.2, Wunsch des Nutzers 2026-11-19): dieselbe getönte Kachel wie in der Zeile unter
// Konfiguration › Anlage, etwas grösser (Computer 42 px, Handy 38 px). `cls` ist die Tönung der Zeile, etwa "ag-tint ag-tint-health on".
// Symbol einer Zeile (1.90.0, Wunsch des Nutzers 2026-11-25, Mockup docs/mockups/symbole-v1): jede Zeile einer Karte trägt eine Kachel mit Symbol oben
// links im weissen Bereich, ein Schalter folgt danach, vor seinem Text ("das Icon soll immer oben links sein", "Schalter sind immer links vor dem Text").
// `on`: Akzentfarbe, solange der Schalter der Zeile an ist (wie bei den Modi); `cls` für eine feste Farbe (zum Beispiel `ag-oav-danger`)
export const rowIcon = (name, on = false, cls = "") => `<span class="ag-oav ${on ? "on" : ""} ${cls}" aria-hidden="true">${ic(name, 20)}</span>`;
// "Einstellungen pro Modus" trägt überall dasselbe Symbol (Regler): Anlage, Benachrichtigungen, Sensoren, Aktionen
export const perModeIcon = (on) => rowIcon("tune", on);

export const iconTitle = (icon, cls, text) => `<h3 class="ag-ttl"><span class="ag-oav ag-ttl-av ${cls}" aria-hidden="true">${ic(icon, 24)}</span><span>${esc(text)}</span></h3>`;
// "Was ist im Backup?": Zeilen mit "# " sind Zwischentitel, mit "- " eigene Punkte, alles andere ein Absatz (1.99.0, Wunsch des Nutzers: Punkte einzeln aufzählen)
export const bkAboutBody = (text) => {
  let out = "";
  let open = false;
  for (const line of String(text).split("\n").filter(Boolean)) {
    const bullet = line.startsWith("- ");
    if (open && !bullet) { out += "</ul>"; open = false; }
    if (line.startsWith("# ")) out += `<b class="ag-bk-sub">${esc(line.slice(2))}</b>`;
    else if (bullet) { if (!open) { out += '<ul class="ag-st-ul">'; open = true; } out += `<li>${esc(line.slice(2))}</li>`; }
    else out += `<p>${esc(line)}</p>`;
  }
  return open ? out + "</ul>" : out;
};
// Titel eines Fensters mit der roten Symbolkachel der Danger Zone (Zurücksetzen, Löschen, Entfernen; 1.99.0)
// Rückfrage (1.157.0, Mockup loeschen-bestaetigung-v1, Variante B, Entscheid des Nutzers 2026-12-06): jede Rückfrage ist dasselbe kleine
// Fenster in der Mitte (`dialog.ag-cfdlg`), Symbol im Kreis oben (rot beim Löschen, sonst orange), Titel und Text mittig, Knöpfe gleich breit.
// Der erste Name in "" steht fett. `buttons` ist fertiges HTML (Abbrechen immer links), `note` ein Hinweis darunter, `stack` Knöpfe untereinander.
export function askHtml(icon, title, text, buttons, { danger = false, note = "", stack = false } = {}) {
  const body = esc(text).replace(/&quot;([^&]+?)&quot;/, "<b>&quot;$1&quot;</b>");
  return `<div class="ag-cf"><span class="ag-cf-ic ${danger ? "danger" : ""}" aria-hidden="true">${ic(icon, 26)}</span><h3 class="ag-ttl ag-cf-t">${esc(title)}</h3>`
    + `${text ? `<div class="ag-cf-text">${body}</div>` : ""}${note ? `<small class="ag-warntext ag-cf-note">${ic("alert", 14)} ${esc(note)}</small>` : ""}`
    + `<div class="ag-cf-btns ${stack ? "stack" : ""}">${buttons}</div></div>`;
}

export const dangerTitle = (icon, text) => `<h3 class="ag-ttl ag-ttl-danger"><span class="ag-oav ag-ttl-av ag-oav-danger" aria-hidden="true">${ic(icon, 24)}</span><span>${esc(text)}</span></h3>`;
export const chapter = (title, body, hint = "", extra = "") => `<section class="ag-chap ${extra}"><h3 class="ag-chap-t">${esc(title)}</h3>${hint ? `<p class="ag-chap-h">${esc(hint)}</p>` : ""}${body}</section>`;
