"""Review 2026-12-14 (PCONF-16, PMISC-5): Grenzen und Listen, die Panel und Server gleich kennen müssen.

Das Panel prüft Eingaben vor dem Speichern selbst (Zahl der Schritte, Namen, Bereiche). Weicht eine Grenze vom Server ab, lehnt der Server
erst beim Speichern ab, oder das Panel sperrt, was der Server annähme. Heute sind alle gleich; dieser Test hält es so (wie
test_alarm_kinds.py für die Arten der Alarme). Gelesen wird der Quelltext des Panels, es läuft kein Browser.
"""

from __future__ import annotations

import ast
import re
from pathlib import Path

import pytest

from custom_components.alarmageddon import const

PANEL = Path(__file__).parent.parent / "custom_components" / "alarmageddon" / "panel"


def _js_const(module: str, name: str):
    """Wert einer Konstanten `const NAME = …;` auf oberster Ebene: Zahl, Produkt von Zahlen, Liste von Zahlen oder Texten."""
    text = (PANEL / module).read_text(encoding="utf-8")
    found = re.findall(rf"^(?:export )?const {name} = ([^;]+);", text, re.M)
    assert len(found) == 1, f"{module}: {name} {len(found)}-mal gefunden"
    node = ast.parse(found[0].strip(), mode="eval").body

    def value(n):
        if isinstance(n, ast.Constant):
            return n.value
        if isinstance(n, ast.List):
            return [value(e) for e in n.elts]
        if isinstance(n, ast.BinOp) and isinstance(n.op, ast.Mult):
            return value(n.left) * value(n.right)
        raise AssertionError(f"{module}: {name} ist kein einfacher Wert: {found[0]}")

    return value(node)


@pytest.mark.parametrize(
    ("module", "name", "server"),
    [
        # Aktionen (actions.js) wie const.py
        ("actions.js", "MAX_STEPS", const.MAX_STEPS),
        ("actions.js", "GROUP_MAX_STEPS", const.GROUP_MAX_STEPS),
        ("actions.js", "GROUP_MAX_ROUNDS", const.GROUP_MAX_ROUNDS),
        ("actions.js", "GROUP_MIN_ROUND", const.GROUP_MIN_ROUND),
        # Überwachung (monitor.js); Bedingungen und Gruppen wie bei den Routinen (monitor.py nimmt dieselben Grenzen)
        ("monitor.js", "MAX_MONITORS", const.MAX_MONITORS),
        ("monitor.js", "MAX_STEPS", const.MAX_MONITOR_STEPS),
        ("monitor.js", "MAX_LEAVES", const.MAX_ROUTINE_LEAVES),
        ("monitor.js", "MAX_GROUPS", const.MAX_ROUTINE_GROUPS),
        ("monitor.js", "HOLD_MAX", const.MONITOR_HOLD_MAX),
        ("monitor.js", "REMIND_MAX_MIN", const.MONITOR_REMIND_MAX_MIN),
        ("monitor.js", "WAIT_MAX", const.MAX_DELAY),
        # Routinen (routines.js)
        ("routines.js", "MAX_ROUTINES", const.MAX_ROUTINES),
        ("routines.js", "MAX_TIMES", const.MAX_ROUTINE_TIMES),
        ("routines.js", "MAX_LEAVES", const.MAX_ROUTINE_LEAVES),
        ("routines.js", "MAX_GROUPS", const.MAX_ROUTINE_GROUPS),
        ("routines.js", "HOLD_MAX", const.ROUTINE_HOLD_MAX),
        # Anlage (system.js)
        ("system.js", "MAX", const.MAX_DELAY),
        ("system.js", "ST_MIN", list(const.SELFTEST_MINUTES_RANGE)),
        ("system.js", "WINDOW", [5, const.MAX_CONFIRM_WINDOW]),
        ("system.js", "REALARM", list(const.REALARM_COUNT_RANGE)),
        ("system.js", "MAX_CODES", const.MAX_CODES),
        # HealthCheck (healthcheck.js): längster Abstand
        ("healthcheck.js", "MAX", const.HEALTHCHECK_INTERVAL_RANGE[1]),
        # Einrichtungsassistent: Schritte in derselben Reihenfolge (ein Schritt nur im Panel liefe beim Speichern in vol.In(WIZARD_STEPS))
        ("wizard.js", "WZ_STEPS", list(const.WIZARD_STEPS)),
    ],
)
def test_panel_limit_matches_the_server(module: str, name: str, server) -> None:
    assert _js_const(module, name) == server


@pytest.mark.parametrize("module", ["monitor.js", "routines.js"])
def test_name_length_matches_the_schema(module: str) -> None:
    # Name einer Regel und einer Routine: im Schema als Zahl (schemas.py, vol.Length(max=45))
    schemas = (PANEL.parent / "schemas.py").read_text(encoding="utf-8")
    assert schemas.count('vol.Required("name"): vol.All(str, vol.Length(min=1, max=45))') == 2
    assert _js_const(module, "NAME_MAX") == 45
