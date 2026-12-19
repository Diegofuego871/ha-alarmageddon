// 2.36.0 (Wunsch des Nutzers 2026-12-19: Wände als durchgehende Züge): dieselben Prüfungen wie plan3d-e2e.mjs (Ansicht, Editor, Fenster "3D-Modell
// bearbeiten", am Computer und am Handy), aber das Beispiel-Modell des Nachbaus rechnet mit der neuen Erkennung (`&plan3ddet=2`, wie jedes neu erstellte
// Modell). Dazu die Prüfungen, die es nur dort gibt (Fenster von Hand einsetzen, "Ganzer Zug" mit Höhe, "Entfernen" mit einem Tipp). Eine eigene Suite,
// damit die CI beide Läufe auf zwei Teile verteilt
process.env.P3D_DET = "2";
await import("./plan3d-e2e.mjs");
