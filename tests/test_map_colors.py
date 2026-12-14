"""
Farben der Öffnungen im Fenster "3D-Modell bearbeiten" (2.16.0, Wunsch des Nutzers 2026-12-14): Wände stehen in der Akzentfarbe, Türen müssen
sich bei jeder Akzentfarbe davon abheben (das frühere Grün der Tür war bei der Akzentfarbe Grün nicht zu unterscheiden).
"""

from __future__ import annotations

import re
from pathlib import Path

PANEL = Path(__file__).parents[1] / "custom_components" / "alarmageddon" / "panel"


def _rgb(value: str) -> tuple[int, int, int]:
    return tuple(int(value[i:i + 2], 16) for i in (1, 3, 5))  # type: ignore[return-value]


def _far(a: str, b: str) -> float:
    return sum((x - y) ** 2 for x, y in zip(_rgb(a), _rgb(b), strict=True)) ** 0.5


def _map_colors() -> dict[str, str]:
    text = (PANEL / "plan3dedit.js").read_text(encoding="utf-8")
    body = re.search(r"export const MAP_COL = \{([^}]*)\}", text)
    assert body
    return dict(re.findall(r'(\w+): "(#[0-9a-f]{6})"', body.group(1)))


def test_doors_stand_out_from_the_walls_in_every_accent_colour() -> None:
    accents = re.findall(r'\["\w+", "(#[0-9a-f]{6})"\]', (PANEL / "common.js").read_text(encoding="utf-8").split("export const ACCENTS = ")[1].split("\n")[0])
    colours = _map_colors()
    assert len(accents) >= 6
    for kind in ("door", "slide"):
        assert min(_far(colours[kind], accent) for accent in [*accents, "#1e88e5"]) > 90, kind
    assert _far(colours["door"], colours["window"]) > 90 and _far(colours["door"], colours["pass"]) > 90


def test_the_legend_shows_the_colour_of_the_doors_on_the_map() -> None:
    css = (PANEL / "styles.js").read_text(encoding="utf-8")
    assert f".ag-pl-m3legend i.d {{ background: {_map_colors()['door']}; }}" in css
