"""Symbole für Dateien im Panel (1.162.1, Wunsch und Entscheide des Nutzers 2026-12-06).

Was hinausgeht (Exportieren, Backup herunterladen, CSV exportieren), zeigt vom Strich weg (`fileOut`); was hereinkommt (Importieren,
Ton hochladen, Planbild wählen), zeigt auf den Strich (`fileIn`). Überall gleich, nie die Winkel `arrowDown`/`arrowUp` (sie bedeuten im
Panel "Menü aufklappen" oder "verschieben").
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest

PANEL = Path(__file__).resolve().parents[1] / "custom_components" / "alarmageddon" / "panel"

# (Datei, Kennzeichen des Knopfs in derselben Zeile, erwartetes Symbol)
BUTTONS = [
    ("system.js", 'data-sys="export"', "fileOut"),
    ("system.js", 'btn("bk-download"', "fileOut"),
    ("log.js", 'data-log="export-csv"', "fileOut"),
    ("system.js", 'data-sys="import"', "fileIn"),
    ("customsounds.js", "ag-up-choose", "fileIn"),
    ("planedit.js", 'data-pe="fl-pick"', "fileIn"),
]


def _icons(line: str) -> list[str]:
    """Namen der Symbole einer Zeile: ic("name") und btn(..., "name", ...)."""
    return re.findall(r'ic\("(\w+)"', line) + re.findall(r'btn\("[\w-]+", "(\w+)"', line)


@pytest.mark.parametrize(("name", "marker", "icon"), BUTTONS)
def test_file_buttons_use_the_file_arrows(name: str, marker: str, icon: str) -> None:
    lines = [line for line in (PANEL / name).read_text(encoding="utf-8").splitlines() if marker in line]
    assert lines, f"{marker} fehlt in {name}"
    for line in lines:
        icons = _icons(line)
        assert icon in icons, (name, marker, icons)
        other = "fileIn" if icon == "fileOut" else "fileOut"
        assert other not in icons and "arrowDown" not in icons and "arrowUp" not in icons, (name, marker, icons)


def test_file_arrows_point_the_right_way() -> None:
    """Seit 2.10.0 ein Viereck mit Pfeil: bei fileOut zeigt die Spitze oben aus dem Viereck (y = 2), bei fileIn unten hinein. Seit 2.13.2 reicht der
    Pfeil tief ins Viereck (Spitze bzw. Schaft bei y = 18; Wunsch des Nutzers 2026-12-12: "in klein kaum zu erkennen")."""
    common = (PANEL / "common.js").read_text(encoding="utf-8")
    paths = dict(re.findall(r'^\s*(fileIn|fileOut): "([^"]+)"', common, re.M))
    assert set(paths) == {"fileIn", "fileOut"}
    box = "M5,10H8V12H5V20H19V12H16V10H19"
    assert "L12,18L" in paths["fileIn"] and paths["fileIn"].startswith("M11,2H13") and box in paths["fileIn"]
    assert paths["fileOut"].startswith("M12,2L8,6") and "V18H13" in paths["fileOut"] and box in paths["fileOut"]
    # Die alten Namen gibt es nicht mehr: ein Symbol, eine Bedeutung
    for old in ("arrowLine:", "arrowLineUp:", "upload:"):
        assert old not in common


def test_plan_tool_move_uses_the_four_way_arrow() -> None:
    """Werkzeug "Verschieben" im Plan-Editor (1.164.1, Wunsch des Nutzers 2026-12-06): Pfeile in vier Richtungen statt eines Mauszeigers."""
    planedit = (PANEL / "planedit.js").read_text(encoding="utf-8")
    common = (PANEL / "common.js").read_text(encoding="utf-8")
    assert '["select", "plToolSelect", "move"]' in planedit
    assert re.search(r'^\s*move: "M13,6V11H18V7\.75L22\.25,12', common, re.M)
    assert '"cursor"' not in planedit and not re.search(r"^\s*cursor:", common, re.M)


def test_every_save_button_shows_the_floppy() -> None:
    """Jeder Knopf "Speichern" trägt die Diskette, nie den Haken (1.172.1, Wunsch des Nutzers 2026-12-07: "überall wo bei einem Button
    'Speichern' steht, die Diskette"). Der Haken bleibt für "Übernehmen" und "Fertig" in Fenstern, die nichts speichern."""
    button = re.compile(r"<button\b(?:(?!</button>).)*?</button>", re.S)
    found = []
    for path in sorted(PANEL.glob("*.js")):
        if path.name == "strings.js":
            continue
        for match in button.finditer(path.read_text(encoding="utf-8")):
            html = match.group(0)
            if re.search(r't\("save"\)|"upGo"', html):
                found.append((path.name, html[:80]))
                icons = _icons(html)
                assert "floppy" in icons and "check" not in icons, (path.name, html[:200])
    # Alle Stellen von heute (Aktionen, Überwachung, Sensoren, Voreinstellungen, Anzeigename, Meldungen, Anlage, Codes, Umbenennen eines Tons,
    # Ton hochladen, Routinen, HealthCheck, Empfängergruppen zweimal, Plan-Editor): fehlt eine, hat sich der Aufbau geändert
    assert len(found) >= 15, found


def test_every_cancel_and_close_button_shows_the_x() -> None:
    """Jeder Knopf "Abbrechen" oder "Schliessen" trägt das X (seit 2.30.0, Wunsch und Entscheid des Nutzers 2026-12-17, Mockup `knopf-abbrechen-v1`,
    Variante A: "x für beide"), dasselbe Zeichen wie das runde X oben rechts in jedem Fenster. Ausgenommen sind die Rückfragen (dort trägt der zweite
    Knopf meist auch kein Symbol): `data-c="no"` und `data-wz="ask-close"`."""
    button = re.compile(r"<button\b(?:(?!</button>).)*?</button>", re.S)
    found = []
    for path in sorted(PANEL.glob("*.js")):
        if path.name == "strings.js":
            continue
        for match in button.finditer(path.read_text(encoding="utf-8")):
            html = match.group(0)
            if not re.search(r'_?t\((?:[^)]*\? )?"(cancel|close)"', html) or 'data-c="no"' in html or 'data-wz="ask-close"' in html:
                continue
            found.append((path.name, html[:80]))
            assert "close" in _icons(html), (path.name, html[:200])
    # Alle Stellen von heute (Konfiguration, Fenster der Listen, Formulare, Plan-Editor, 3D-Fenster, Wiedergabe): fehlt eine, hat sich der Aufbau geändert
    assert len(found) >= 50, len(found)


def test_pastvision_has_its_own_icon() -> None:
    """PastVision trägt überall dasselbe Zeichen (2.50.0, Wunsch des Nutzers 2027-01-01): eine Kamera mit Sanduhr, nie mehr die Uhr mit Pfeil (`history`), die im Panel "Verlauf" heisst."""
    common = (PANEL / "common.js").read_text(encoding="utf-8")
    assert re.search(r'^  pastVision: `<path fill="currentColor" fill-rule="evenodd" d="', common, re.M)
    for name, count in (("cameras.js", 5), ("camfilm.js", 1)):
        text = (PANEL / name).read_text(encoding="utf-8")
        assert text.count('"pastVision"') == count, name
        assert '"history"' not in text, name
