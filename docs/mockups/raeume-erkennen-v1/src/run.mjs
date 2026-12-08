// Rechenkern an allen Testplänen; Aufruf in einem leeren Arbeitsordner: node <pfad>/render.mjs && node <pfad>/run.mjs && python3 <pfad>/draw.py machbarkeit.png
import { detectRooms } from "./planrooms.js";
import * as G from "./testplans.mjs";
import { writeFileSync } from "fs";
const out = {};
const names = process.argv.slice(2).length ? process.argv.slice(2) : ["userLike", "lineDrawing", "cadDouble", "smallScale", "patio", "corridor", "simSample"];
for (const name of names) {
  const p = G[name](2);
  const t = performance.now();
  const rooms = detectRooms(p.img, p.W, p.H);
  console.log(name, "Räume:", rooms.length, "erwartet", p.expect, Math.round(performance.now() - t), "ms", JSON.stringify(rooms.map((r) => r.pts)).slice(0, 400));
  if (name !== "simSample") G.savePgm(p.img, `${name}.pgm`);
  out[name] = rooms;
}
writeFileSync("rooms.json", JSON.stringify(out));
