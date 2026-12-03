"""Jedes Fenster im Panel trägt im Titel eine Symbolkachel (1.99.0, Meldungen des Nutzers 2026-11-28/29).

Ein schlichtes `<h3>` in einem Fenster ist ein Fehler: Titel entstehen mit `iconTitle` oder `dangerTitle` (`h3.ag-ttl`), Kapitel mit `chapter`.
Wer bewusst einen anderen Aufbau braucht (Titel neben einer eigenen Kachel), trägt die Stelle hier ein.
"""

from __future__ import annotations

from pathlib import Path

PANEL = Path(__file__).resolve().parent.parent / "custom_components" / "alarmageddon" / "panel"

# (Datei, Ausschnitt der Zeile): Titel mit eigener Symbolkachel oder Name eines Sensors neben seinem Bild; card.js ist die Karte für Dashboards mit eigenem Aufbau
ALLOWED = [
    ("actions.js", 'class="ag-wf-icon k-${k.kind}"'),
    ("notify.js", 'class="ag-ntk-icon ${tone}"'),
    ("sensors.js", "<h3>${esc(real)}${aliasTag}</h3>"),
    ("sensors.js", 'class="ag-papply-head"'),
    ("card.js", '<h3>${esc(this._t("codeTitle"))}</h3>'),
]


def test_every_window_title_has_a_symbol() -> None:
    plain: list[str] = []
    for path in sorted(PANEL.glob("*.js")):
        for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            if "<h3" not in line or any(mark in line for mark in ("ag-chap-t", "ag-ttl", "iconTitle", "dangerTitle")):
                continue
            if any(path.name == name and snippet in line for name, snippet in ALLOWED):
                continue
            plain.append(f"{path.name}:{number}: {line.strip()[:100]}")
    assert not plain, "Fenstertitel ohne Symbolkachel (iconTitle oder dangerTitle verwenden):\n" + "\n".join(plain)
