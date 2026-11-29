"""
Laden des Panels (1.58.0): panel.html meldet alle Module vorab an (modulepreload), damit der Browser sie gleichzeitig holt statt eines nach dem
anderen. Die Liste muss vollständig sein: ein Modul, das dort fehlt, lädt wieder erst, wenn das Modul davor fertig ist.
"""

from __future__ import annotations

import pathlib
import re

PANEL = pathlib.Path(__file__).resolve().parents[1] / "custom_components" / "alarmageddon" / "panel"


def _preloaded() -> set[str]:
    html = (PANEL / "panel.html").read_text(encoding="utf-8")
    block = re.search(r"const MODULES = \[(.*?)\];", html, re.S)
    assert block, "die Liste MODULES fehlt in panel.html"
    return set(re.findall(r'"([a-z-]+)"', block.group(1)))


def test_every_module_of_the_panel_is_preloaded() -> None:
    # card.js gehört nicht zum Panel: Home Assistant lädt es für die Dashboard-Karten selbst
    files = {path.stem for path in PANEL.glob("*.js")} - {"card"}
    assert _preloaded() == files


def test_the_panel_imports_its_modules_together() -> None:
    """Im Hauptmodul stehen keine `await import` in Folge mehr (jedes wartete auf das vorige), sondern ein gemeinsames Promise.all."""
    source = (PANEL / "alarmageddon-panel.js").read_text(encoding="utf-8")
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
