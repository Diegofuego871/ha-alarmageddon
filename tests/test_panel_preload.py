"""
Laden des Panels (1.58.0): panel.html meldet alle Module vorab an (modulepreload), damit der Browser sie gleichzeitig holt statt eines nach dem
anderen. Die Liste muss vollständig sein: ein Modul, das dort fehlt, lädt wieder erst, wenn das Modul davor fertig ist.
"""

from __future__ import annotations

import pathlib
import re

import pytest

PANEL = pathlib.Path(__file__).resolve().parents[1] / "custom_components" / "alarmageddon" / "panel"


def _preloaded() -> set[str]:
    # Seit 2.0.0 in frame.js, gemeinsam für panel.html (iframe-Panel) und entry.js (eigenes Panel)
    source = (PANEL / "frame.js").read_text(encoding="utf-8")
    block = re.search(r"export const MODULES = \[(.*?)\];", source, re.S)
    assert block, "die Liste MODULES fehlt in frame.js"
    return set(re.findall(r'"([a-z0-9-]+)"', block.group(1)))


def test_every_module_of_the_panel_is_preloaded() -> None:
    # card.js und plancard.js gehören nicht zum Panel: Home Assistant lädt card.js für die Dashboard-Karten selbst, die Karte "Plan" (1.151.0)
    # holt ihr Modul erst, wenn ein Dashboard sie zeigt
    # entry.js und frame.js sind der Einstieg selbst (2.0.0): sie laufen vor der Liste
    # plan3dworker.js (2.12.0) läuft als Worker in einem eigenen Kontext: ein Vorabladen im Dokument nützte ihm nichts
    # strings-<Sprache>.js (2.41.0) lädt nur, wer diese Sprache braucht (ensureLang in strings.js), nie alle vier vorab
    files = {path.stem for path in PANEL.glob("*.js") if not path.stem.startswith("strings-")} - {"card", "plancard", "entry", "frame", "plan3dworker"}
    assert _preloaded() == files


@pytest.mark.parametrize("entry", ["panel.html", "entry.js"])
def test_both_entries_preload_and_take_the_theme(entry: str) -> None:
    """Beide Einstiege (iframe-Panel und eigenes Panel, 2.0.0) holen frame.js mit dem Cache-Buster, melden die Module vorab an und übernehmen das Design."""
    source = (PANEL / entry).read_text(encoding="utf-8")
    assert "./frame.js${" in source
    assert "preload(document" in source
    assert "watchTheme(window)" in source


def test_the_panel_imports_its_modules_together() -> None:
    """Im Hauptmodul stehen keine `await import` in Folge mehr (jedes wartete auf das vorige), sondern ein gemeinsames Promise.all."""
    source = (PANEL / "alarmageddon-panel.js").read_text(encoding="utf-8")
    assert "await Promise.all(" in source
    assert len(re.findall(r"^const .* = await import\(", source, re.M)) == 0


def test_the_dashboard_cards_import_their_modules_together() -> None:
    """card.js läuft bei jedem Laden der Oberfläche von Home Assistant: seine Module kommen zugleich, nicht eines nach dem anderen (Review PERF-20)."""
    source = (PANEL / "card.js").read_text(encoding="utf-8")
    assert "await Promise.all(" in source
    assert len(re.findall(r"^const .* = await import\(", source, re.M)) == 0


def test_panel_html_takes_new_states_several_times_a_second() -> None:
    """Zustände (Alarm, Eingangsverzögerung) kommen ohne Verzug an: das hass-Objekt wird mehrmals je Sekunde abgeholt, nicht alle 5 Sekunden."""
    html = (PANEL / "panel.html").read_text(encoding="utf-8")
    match = re.search(r"setInterval\(applyHass, (\d+)\)", html)
    assert match and int(match.group(1)) <= 500
    assert "hass !== lastHass" in html


def test_no_module_imports_another_without_the_cache_buster() -> None:
    """
    Kein Modul des Panels importiert ein anderes statisch (`import ... from "./x.js"`): so entstünde eine zweite, unversionierte Kopie, die die App bis zu
    31 Tage zwischenspeichert (1.101.0, Meldung des Nutzers: das Home-Assistant-Logo fehlte, weil eine ältere common.js galt). Alle laden mit `${V}`.
    """
    for path in PANEL.glob("*.js"):
        static = re.findall(r'^\s*(?:import|export)\b[^\n;]*\bfrom\s+"\./[^"]+"', path.read_text(encoding="utf-8"), re.M)
        assert not static, f"{path.name}: statischer Import ohne Cache-Buster: {static}"
        for name in re.findall(r'import\(\s*[`"\'](\./[^`"\']+)', path.read_text(encoding="utf-8")):
            assert "${V}" in name or "location.search" in name, f"{path.name}: import({name}) ohne Cache-Buster"


def test_every_search_field_has_a_clear_button() -> None:
    """
    Grundregel (Vorgabe des Nutzers 2026-11-29): jedes Suchfeld hat einen X-Knopf zum Leeren (`ag-clear`), Lupe links, X rechts nur mit Inhalt. Ausgenommen sind
    Auswahlfelder (`ag-cbox`, ein Dropdown mit Pfeil). Felder aus `searchField()` bringen den Knopf selbst mit.
    """
    for path in PANEL.glob("*.js"):
        text = path.read_text(encoding="utf-8")
        for match in re.finditer(r'<input type="search"[^>]*>', text):
            if "ag-cbox" in text[max(0, match.start() - 160): match.start()]:
                continue
            tail = text[match.end(): match.end() + 400]
            assert 'class="ag-clear"' in tail.split("</label>")[0], f"{path.name}: Suchfeld ohne X-Knopf: {match.group(0)[:90]}"


async def test_panel_files_are_never_cached_for_long(hass, hass_client) -> None:
    """
    Seit 1.116.0: die Dateien des Panels tragen keinen langen Cache. Nach einem Update ohne Neustart von Home Assistant blieb die Versionsnummer
    gleich, der Browser mischte neue und alte Dateien (Editor des Plans ohne sein Layout, Meldung des Nutzers 2026-12-02).
    """
    from .conftest import setup_alarm

    await setup_alarm(hass)
    client = await hass_client()
    for name in ("panel.html", "styles.js", "strings.js", "planedit.js", "card.js", "plancard.js"):
        response = await client.get(f"/alarmageddon_panel/{name}?v=1")
        assert response.status == 200, name
        assert response.headers.get("Cache-Control") == "no-cache", f"{name}: {response.headers.get('Cache-Control')}"
        assert response.headers.get("Etag"), name
        again = await client.get(f"/alarmageddon_panel/{name}?v=1", headers={"If-None-Match": response.headers["Etag"]})
        assert again.status == 304, f"{name}: unverändert kommt nur die kurze Antwort"


async def test_panel_files_go_out_compressed_when_the_browser_accepts_it(hass, hass_client) -> None:
    """
    Die Dateien des Panels gehen komprimiert hinaus, wenn der Browser gzip annimmt (Review 2026-12-14, PSHELL-4: rund 2,75 MB, gzip etwa
    780 KB); Inhalt, "no-cache" und die kurze Antwort "nicht geändert" bleiben. Ohne gzip wie bisher.
    """
    from .conftest import setup_alarm

    await setup_alarm(hass)
    client = await hass_client()
    for name in ("panel.html", "styles.js", "strings.js", "entry.js"):
        raw = (PANEL / name).read_bytes()
        packed = await client.get(f"/alarmageddon_panel/{name}?v=1", headers={"Accept-Encoding": "gzip, deflate, br"})
        assert packed.status == 200 and packed.headers.get("Content-Encoding") == "gzip", name
        assert int(packed.headers["Content-Length"]) < len(raw) and await packed.read() == raw, name  # der Client entpackt selbst
        assert packed.headers.get("Cache-Control") == "no-cache" and "Accept-Encoding" in packed.headers.get("Vary", ""), name
        assert packed.headers.get("Content-Type", "").split(";")[0] in ("text/html", "text/javascript"), name
        again = await client.get(f"/alarmageddon_panel/{name}?v=1", headers={"Accept-Encoding": "gzip", "If-None-Match": packed.headers["Etag"]})
        assert again.status == 304 and again.headers.get("Cache-Control") == "no-cache", name
        plain = await client.get(f"/alarmageddon_panel/{name}?v=1", headers={"Accept-Encoding": "identity"})
        assert plain.status == 200 and "Content-Encoding" not in plain.headers and await plain.read() == raw, name
        refused = await client.get(f"/alarmageddon_panel/{name}?v=1", headers={"Accept-Encoding": "gzip;q=0"})
        assert "Content-Encoding" not in refused.headers, name
        part = await client.get(f"/alarmageddon_panel/{name}?v=1", headers={"Accept-Encoding": "gzip", "Range": "bytes=0-9"})
        assert part.status == 206 and await part.read() == raw[:10], name  # Teilanfragen wie bisher


@pytest.mark.parametrize(("header", "expected"), [
    ("gzip, deflate, br", True), ("br;q=1.0, gzip;q=0.8", True), ("*", True), ("", False), ("identity", False), ("gzip;q=0", False),
    ("gzip;q=0, *", False), ("*;q=0", False), ("deflate, br", False), ("GZIP", True), ("gzip;q=kaputt", False),
])
def test_only_a_browser_that_accepts_gzip_gets_it(header: str, expected: bool) -> None:
    from custom_components.alarmageddon.panel import _accepts_gzip

    assert _accepts_gzip(header) is expected


def test_a_changed_file_is_packed_again(tmp_path) -> None:
    """Nach einem Update ohne Neustart geht die neue Datei hinaus, nie die gepackte alte aus dem Speicher."""
    import gzip
    import os

    from custom_components.alarmageddon.panel import PanelFilesView

    view = PanelFilesView(tmp_path)
    path = tmp_path / "a.js"
    path.write_text("alt", encoding="utf-8")
    assert gzip.decompress(view._pack("a.js", path)[2]) == b"alt"
    path.write_text("neu!", encoding="utf-8")
    os.utime(path, ns=(path.stat().st_atime_ns, path.stat().st_mtime_ns + 1_000_000_000))
    assert gzip.decompress(view._pack("a.js", path)[2]) == b"neu!"
    path.unlink()
    assert view._pack("a.js", path) is None


@pytest.mark.parametrize("name", ["..%2Fconst.py", "%2e%2e%2fmanifest.json", "nix.js", "panel.html.bak", "strings.json", ".js", "a/b.js"])
async def test_the_panel_view_serves_only_its_own_files(hass, hass_client, name) -> None:
    """Nur einfache Namen mit .js oder .html aus dem Ordner des Panels: nie ein Pfad, nie eine andere Datei der Integration."""
    from .conftest import setup_alarm

    await setup_alarm(hass)
    client = await hass_client()
    response = await client.get(f"/alarmageddon_panel/{name}")
    assert response.status in (400, 404)  # verdächtige Pfade weist schon Home Assistant ab (400)


async def test_the_panel_view_refuses_other_file_types_in_its_folder(hass, hass_client) -> None:
    """Auch eine Datei, die im Ordner des Panels läge, geht nur mit .js oder .html hinaus (nie eine abgelegte Notiz, ein Schlüssel, eine Sicherung)."""
    from .conftest import setup_alarm

    await setup_alarm(hass)
    client = await hass_client()
    stray = PANEL / "zz_test_note.txt"
    stray.write_text("nicht für draussen", encoding="utf-8")
    try:
        response = await client.get("/alarmageddon_panel/zz_test_note.txt")
        assert response.status == 404
    finally:
        stray.unlink()
