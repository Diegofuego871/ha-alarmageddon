// Erkennung des 3D-Modells im Hintergrund (2.12.0, Auftrag des Nutzers 2026-12-12): Wandraster und Modell aus dem Graubild rechnen dauert bei grossen
// Planbildern spürbar; im Hauptthread stand das Panel solange still. Dieser Worker bekommt nur Zahlen (das Graubild, das plan.js im Hauptthread aus dem
// Planbild gelesen hat: ein Worker hat keine Anmeldung und kein Bild) und liefert das Modell zurück. Fällt er aus, rechnet plan.js selbst (Rückfall).
// Kein statischer Import: wie überall im Panel mit dem Cache-Buster (er steht an der Adresse dieses Workers), damit nach einem Update nie eine alte Datei rechnet.
const V = new URL(self.location.href).search;
self.onmessage = async (e) => {
  const { id, gray, W, H, thin, crop, det } = e.data || {};
  try {
    const [{ wallGrid, ROOMS }, p3] = await Promise.all([import(`./planrooms.js${V}`), import(`./plan3d.js${V}`)]);
    const img = p3.cropGray(gray, crop);
    const model = p3.detectModel(wallGrid(img, W, H, thin ? { ...ROOMS, LONG: p3.M3.THIN_LONG } : ROOMS), p3.M3, det === 2 ? 2 : 1);
    self.postMessage({ id, model: model || null });
  } catch {
    // Nie der Text eines Fehlers: der Hauptthread rechnet dann selbst
    self.postMessage({ id, failed: true });
  }
};
