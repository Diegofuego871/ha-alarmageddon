// 1.183.0 (Wunsch des Nutzers 2026-12-08, Bild der Ereignisliste eines Schlosses): die Liste der Sensoransicht lässt sich nach jeder Spalte sortieren, ein
// Tipp auf den Spaltenkopf sortiert, ein zweiter kehrt die Richtung um. Die Sortierung gilt nur, solange das Fenster offen ist: beim nächsten Öffnen
// steht sie wieder auf "Zeit, neueste ganz oben". Bis 1.182.x war nur die Liste von Sensoren mit Regeln der Überwachung sortierbar. Computer und Handy.
import { check, done, launch, open } from "../lib.mjs";

const browser = await launch();
const CANDIDATES = ["binary_sensor.haustuer", "binary_sensor.garagentor", "binary_sensor.fenster_kueche", "binary_sensor.bewegung_flur"];

for (const mobile of [false, true]) {
  const tag = mobile ? "Handy" : "Computer";
  const s = await open(browser, { mobile, lang: "de" });
  await s.waitFor(`return !!r.querySelector('[data-act="more"][data-entity="${CANDIDATES[0]}"]')`);
  const dlg = (js) => s.ev(`const d=r.getElementById("ag-sensor"); ${js}`);
  const openSensor = async (id) => {
    await s.tap(`[data-act="more"][data-entity="${id}"]`);
    await s.waitFor(`const d=r.getElementById("ag-sensor"); return d.open && !!d.querySelector('.ag-sv-chart svg')`);
    await s.page.waitForTimeout(300);
  };
  const close = async () => { await dlg("d.querySelector(':scope > .ag-dlg-x, [data-sv=close]')?.click() || d.close(); return 1"); await s.page.waitForTimeout(300); };
  // Ein Sensor ohne Regeln der Überwachung (die Liste ohne Reiter), mit Zeilen
  let id = null;
  for (const c of CANDIDATES) {
    if (!(await s.ev(`return !!r.querySelector('[data-act="more"][data-entity="${c}"]')`))) continue;
    await openSensor(c);
    if (await s.ev("const v=r.host.sensorView; return !v.withPanes() && !!r.getElementById('ag-sensor').querySelector('.ag-sv-table tbody tr:not(.day)')")) { id = c; break; }
    await close();
  }
  check(`${tag}: ein Sensor ohne Regeln der Überwachung mit Ereignissen gefunden`, Boolean(id), String(id));
  if (!id) { await s.ctx.close(); continue; }
  const heads = () => dlg("return [...d.querySelectorAll('.ag-sv-rows .ag-sv-table th')].map((th) => ({ key: th.querySelector('[data-sv=lsort]')?.dataset.key || null, sort: th.getAttribute('aria-sort') }))");
  // Spalte einer Zeile (ohne die Zeilen eines Tages): der erste Text der Zelle (ohne Zusätze wie "Alarm ausgelöst" oder die Dauer am Handy)
  const col = (key) => dlg(`const ths=[...d.querySelectorAll('.ag-sv-rows .ag-sv-table th')]; const i=ths.findIndex((th) => th.querySelector('[data-key="${key}"]'));
    const first=(el) => { if (!el) return ''; const w=el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n; while ((n=w.nextNode())) { const t=n.textContent.trim(); if (t) return t; } return ''; };
    return [...d.querySelectorAll('.ag-sv-rows .ag-sv-table tbody tr:not(.day)')].map((tr) => first(tr.children[i]))`);
  let h = await heads();
  const keys = h.filter((x) => x.key).map((x) => x.key);
  check(`${tag}: jeder Spaltenkopf mit Inhalt sortiert (${keys.join(", ")})`, keys.includes("time") && keys.includes("event") && h.every((x) => x.key || !x.sort || x.sort === "none"), JSON.stringify(h));
  check(`${tag}: beim Öffnen: Zeit, neueste ganz oben`, h.find((x) => x.key === "time")?.sort === "descending" && h.filter((x) => x.sort && x.sort !== "none").length === 1, JSON.stringify(h));
  const sorted = (a, dir) => a.every((v, i) => !i || (dir === "asc" ? a[i - 1].localeCompare(v, "de", { numeric: true, sensitivity: "base" }) <= 0 : a[i - 1].localeCompare(v, "de", { numeric: true, sensitivity: "base" }) >= 0));
  // Ereignis: aufsteigend, ein zweiter Tipp absteigend
  await s.tap('#ag-sensor .ag-sv-rows [data-sv="lsort"][data-key="event"]');
  await s.page.waitForTimeout(150);
  let ev = await col("event");
  h = await heads();
  check(`${tag}: Tipp auf "Ereignis": nach Ereignis aufsteigend, der Kopf zeigt es`, sorted(ev, "asc") && h.find((x) => x.key === "event")?.sort === "ascending" && h.find((x) => x.key === "time")?.sort === "none", JSON.stringify({ ev, h }));
  await s.tap('#ag-sensor .ag-sv-rows [data-sv="lsort"][data-key="event"]');
  await s.page.waitForTimeout(150);
  ev = await col("event");
  check(`${tag}: zweiter Tipp: absteigend`, sorted(ev, "desc") && (await heads()).find((x) => x.key === "event")?.sort === "descending", JSON.stringify(ev));
  // Jede weitere Spalte sortiert ebenso (aufsteigend, Zeit zuerst absteigend)
  for (const k of keys.filter((x) => x !== "event")) {
    await s.tap(`#ag-sensor .ag-sv-rows [data-sv="lsort"][data-key="${k}"]`);
    await s.page.waitForTimeout(120);
    check(`${tag}: Spalte "${k}" sortiert`, (await heads()).find((x) => x.key === k)?.sort === (k === "time" ? "descending" : "ascending"), JSON.stringify(await heads()));
  }
  // Schliessen und wieder öffnen: die Sortierung ist vergessen
  await s.tap('#ag-sensor .ag-sv-rows [data-sv="lsort"][data-key="event"]');
  await close();
  await openSensor(id);
  h = await heads();
  check(`${tag}: geschlossen und wieder geöffnet: wieder Zeit, neueste ganz oben`, h.find((x) => x.key === "time")?.sort === "descending" && h.filter((x) => x.sort && x.sort !== "none").length === 1, JSON.stringify(h));
  check(`${tag}: keine Fehler in der Konsole`, !s.errors.length, s.errors.join(" | "));
  await s.ctx.close();
}
await browser.close();
done();
