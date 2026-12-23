// Startet den HA-Nachbau und alle Suiten (oder die als Argument genannten). Exit-Code 1 bei Fehlern.
//
// PANEL_SHARD="2/6" (CI, parallele Jobs): nur der zweite von sechs Teilen. Seit 2.17.1 nach gemessener Dauer verteilt (durations.json,
// Sekunden je Suite aus der CI; die längste Suite zuerst in den Teil mit der kleinsten Summe), bis dahin reihum nach dem Namen: die Teile
// dauerten zwischen 7½ und 13½ Minuten. Eine Suite ohne Messwert zählt mit dem Mittel. Jede Suite steht in genau einem Teil (geprüft).
// PANEL_JOBS=2 (Standard 1; die CI nimmt 2 seit 2026-12-14): so viele Suiten gleichzeitig, gegen denselben Nachbau. Schneller auf einem
// Rechner mit mehreren Kernen, aber Suiten mit Gesten und Animationen hängen an Zeiten; ein Fehler wird darum einmal allein wiederholt,
// bevor er zählt ("allein wiederholt" in der Ausgabe: tritt das öfter auf, PANEL_JOBS in der CI wieder auf 1).
// PANEL_DURATIONS=datei.json schreibt die gemessenen Sekunden je Suite (zum Nachführen von durations.json; nur aus einem Lauf mit
// PANEL_JOBS=1, gleichzeitige Suiten verfälschen die Zeiten).
import { spawn } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { startServer } from "./server.mjs";
import { PORT } from "./lib.mjs";

const dir = fileURLToPath(new URL("./suites/", import.meta.url));
const wanted = process.argv.slice(2);
const all = readdirSync(dir).filter((f) => f.endsWith("-e2e.mjs") && (!wanted.length || wanted.some((w) => f.startsWith(w)))).sort();

const shard = process.env.PANEL_SHARD || "";
const [part, parts] = shard ? shard.split("/").map(Number) : [1, 1];
if (!Number.isInteger(part) || !Number.isInteger(parts) || part < 1 || parts < 1 || part > parts) {
  console.log(`PANEL_SHARD ungültig: ${shard}`);
  process.exit(1);
}

/** Verteilt die Suiten auf `n` Teile nach Dauer (längste zuerst, jeweils in den Teil mit der kleinsten Summe); gleiche Eingabe, gleiche Teile. */
function plan(names, n, seconds) {
  const known = names.map((s) => seconds[s]).filter((v) => Number.isFinite(v) && v > 0);
  const fallback = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 30;
  const weight = (s) => (Number.isFinite(seconds[s]) && seconds[s] > 0 ? seconds[s] : fallback);
  const order = [...names].sort((a, b) => weight(b) - weight(a) || a.localeCompare(b));
  const groups = Array.from({ length: n }, () => ({ total: 0, suites: [] }));
  for (const s of order) {
    let best = 0;
    for (let i = 1; i < n; i += 1) if (groups[i].total < groups[best].total) best = i;
    groups[best].suites.push(s);
    groups[best].total += weight(s);
  }
  return groups;
}

let seconds = {};
try {
  seconds = JSON.parse(readFileSync(new URL("./durations.json", import.meta.url), "utf8"));
} catch {
  seconds = {}; // ohne Messwerte gilt für jede Suite dasselbe Gewicht: die Teile sind dann nur nach Anzahl gleich
}
const groups = plan(all, parts, seconds);
// Jede Suite genau einmal: eine fehlerhafte Verteilung liesse die CI grün, obwohl sie weniger prüft
const seen = groups.flatMap((g) => g.suites);
if (seen.length !== all.length || new Set(seen).size !== all.length || all.some((s) => !seen.includes(s))) {
  console.log("Verteilung der Suiten fehlerhaft: nicht jede Suite steht in genau einem Teil");
  process.exit(1);
}
const suites = [...groups[part - 1].suites].sort();
if (shard) console.log(`Teil ${part} von ${parts}: ${suites.length} von ${all.length} Suiten, geschätzt ${Math.round(groups[part - 1].total)} s`);

const jobs = Math.max(1, Math.min(8, Number(process.env.PANEL_JOBS) || 1));
const server = await startServer(PORT);

const runOne = (suite) =>
  new Promise((ok) => {
    const started = Date.now();
    const child = spawn(process.execPath, [dir + suite], { stdio: ["ignore", "pipe", "pipe"] });
    let text = "";
    child.stdout.on("data", (d) => (text += d));
    child.stderr.on("data", (d) => (text += d));
    child.on("close", (code) => {
      const pass = (text.match(/^PASS/gm) || []).length;
      const fail = (text.match(/^FAIL/gm) || []).length;
      ok({ suite, code, text, pass, fail, bad: fail > 0 || code !== 0 || pass === 0, secs: (Date.now() - started) / 1000 });
    });
  });

const report = (r, note = "") => {
  console.log(`${r.bad ? "✗" : "✓"} ${r.suite}: ${r.pass} bestanden, ${r.fail} fehlgeschlagen${r.code ? `, Exit ${r.code}` : ""} (${r.secs.toFixed(1)} s)${note}`);
  if (r.bad) console.log(r.text.split("\n").filter((l) => !l.startsWith("PASS")).join("\n"));
};

const results = [];
const waiting = [];
const queue = [...suites];
const worker = async () => {
  while (queue.length) {
    let r = await runOne(queue.shift());
    // Nur bei mehreren gleichzeitig: ein Fehler kann vom geteilten Rechner kommen, darum einmal allein wiederholen
    if (r.bad && jobs > 1) {
      waiting.push(r.suite);
      report(r, " (erster Lauf, wird allein wiederholt)"); // sonst ginge der Grund verloren (Review ALT-57)
      continue;
    }
    results.push(r);
    report(r);
  }
};
await Promise.all(Array.from({ length: Math.min(jobs, suites.length || 1) }, worker));
for (const suite of waiting) {
  const r = await runOne(suite);
  results.push(r);
  report(r, " (allein wiederholt)");
}
server.close();

if (process.env.PANEL_DURATIONS) {
  const out = Object.fromEntries(results.map((r) => [r.suite, Math.round(r.secs * 10) / 10]).sort((a, b) => a[0].localeCompare(b[0])));
  writeFileSync(process.env.PANEL_DURATIONS, JSON.stringify(out, null, 1) + "\n");
}
// Wackelnde Suiten am Ende nennen: in einem grünen Lauf gingen sie sonst unter
const shaky = results.filter((r) => !r.bad && waiting.includes(r.suite)).map((r) => r.suite);
if (shaky.length) console.log(`Allein wiederholt und bestanden: ${shaky.join(", ")}`);
const failed = results.filter((r) => r.bad).length;
console.log(failed ? `${failed} Suite(n) fehlgeschlagen` : `Alle ${suites.length} Suiten bestanden`);
process.exit(failed ? 1 : 0);
