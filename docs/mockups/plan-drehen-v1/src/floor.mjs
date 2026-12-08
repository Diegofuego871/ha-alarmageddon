// Erfundener Grundriss im Hochformat (1000 x 1450 Planeinheiten), ähnlich einem schmalen Haus mit Garten: Bild als SVG, Räume als Zonen,
// Sensoren aus dem Nachbau (tests/panel/sim/ha-sim.html). Nur für das Mockup.
export const H = 1450;

export function planSvg() {
  const wall = (x1, y1, x2, y2, w = 14) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#7d838a" stroke-width="${w}" stroke-linecap="square"/>`;
  const gap = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#e9ebee"/>`;
  const tiles = [];
  for (let x = 90; x < 470; x += 38) tiles.push(`<line x1="${x}" y1="1135" x2="${x}" y2="1300" stroke="#d6d9dd" stroke-width="2"/>`);
  for (let y = 1135; y < 1300; y += 38) tiles.push(`<line x1="80" y1="${y}" x2="470" y2="${y}" stroke="#d6d9dd" stroke-width="2"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1450" width="1600" height="2320">
  <rect width="1000" height="1450" fill="#f4f5f6"/>
  <rect x="70" y="90" width="860" height="1030" fill="#e9ebee"/>
  <rect x="80" y="1130" width="390" height="175" fill="#eef0f2"/>${tiles.join("")}
  <path d="M 90 1400 Q 600 1380 860 1250 Q 920 1200 920 1130" fill="none" stroke="#b9bec4" stroke-width="34" stroke-linecap="round" stroke-dasharray="2 9"/>
  <rect x="120" y="150" width="140" height="190" fill="#dde0e4"/><rect x="560" y="560" width="70" height="120" rx="20" fill="#dde0e4"/>
  <rect x="300" y="780" width="120" height="260" fill="#dde0e4"/><rect x="560" y="975" width="190" height="120" fill="#dde0e4"/>
  <g>${[0, 1, 2, 3, 4, 5].map((i) => `<line x1="480" y1="${752 + i * 18}" x2="680" y2="${752 + i * 18}" stroke="#b9bec4" stroke-width="3"/>`).join("")}</g>
  ${wall(70, 90, 930, 90, 22)}${wall(930, 90, 930, 1120, 22)}${wall(70, 1120, 930, 1120, 22)}${wall(70, 90, 70, 1120, 22)}
  ${wall(470, 90, 470, 1120)}${wall(70, 400, 470, 400)}${wall(70, 700, 470, 700)}${wall(470, 460, 930, 460)}${wall(690, 460, 690, 860)}
  ${wall(470, 740, 930, 740)}${wall(470, 920, 930, 920)}
  ${gap(200, 393, 90, 14)}${gap(200, 693, 90, 14)}${gap(463, 180, 14, 90)}${gap(463, 560, 14, 90)}${gap(760, 453, 80, 14)}${gap(560, 733, 80, 14)}${gap(740, 913, 90, 14)}
  ${gap(200, 1110, 120, 22)}${gap(920, 770, 22, 70)}
  </svg>`;
}

const rect = (x1, y1, x2, y2) => [[x1, y1], [x2, y1], [x2, y2], [x1, y2]];

export const floor = {
  id: "fl_aaaaaaaa0002", name: "Erdgeschoss", short: "EG", image: "plan_aaaaaaaa0001", h: H,
  marks: [
    { e: "binary_sensor.fenster_kueche", x: 270, y: 92 }, { e: "binary_sensor.bewegung_flur", x: 810, y: 868 }, { e: "binary_sensor.haustuer", x: 930, y: 790 },
    { e: "binary_sensor.rauchmelder_flur", x: 580, y: 868 }, { e: "binary_sensor.bewegung_wohnzimmer", x: 300, y: 960 },
    { e: "binary_sensor.fenster_wohnzimmer", x: 72, y: 930 }, { e: "binary_sensor.terrassentuer", x: 260, y: 1118 }, { e: "binary_sensor.fenster_bad", x: 928, y: 600 },
  ],
  rooms: [
    { id: "rm_aaaaaaaa0041", name: "Küche", pts: rect(70, 90, 470, 400), sensors: ["binary_sensor.fenster_kueche"] },
    { id: "rm_aaaaaaaa0042", name: "Kinderzimmer", pts: rect(470, 90, 930, 460), sensors: [] },
    { id: "rm_aaaaaaaa0043", name: "Esszimmer", pts: rect(70, 400, 470, 700), sensors: [] },
    { id: "rm_aaaaaaaa0044", name: "Bad", pts: rect(470, 460, 690, 740), sensors: [] },
    { id: "rm_aaaaaaaa0045", name: "Dusche", pts: rect(690, 460, 930, 740), sensors: ["binary_sensor.fenster_bad"] },
    { id: "rm_aaaaaaaa0046", name: "Treppe", pts: rect(470, 740, 690, 920), sensors: ["binary_sensor.rauchmelder_flur"], label: "top" },
    { id: "rm_aaaaaaaa0047", name: "Flur", pts: rect(690, 740, 930, 920), sensors: ["binary_sensor.bewegung_flur", "binary_sensor.haustuer"], label: "top" },
    { id: "rm_aaaaaaaa0048", name: "Wohnzimmer", pts: rect(70, 700, 470, 1120), sensors: ["binary_sensor.bewegung_wohnzimmer", "binary_sensor.fenster_wohnzimmer", "binary_sensor.terrassentuer"], label: "top" },
    { id: "rm_aaaaaaaa0049", name: "Schlafzimmer", pts: rect(470, 920, 930, 1120), sensors: [] },
  ],
};
