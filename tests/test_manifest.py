"""
hassfest (in der CI) verlangt jede importierte Integration in "dependencies" oder "after_dependencies". Lokal läuft hassfest nicht,
darum prüft dieser Test dasselbe: ein neuer Import scheitert hier und nicht erst nach dem Push (1.39.0: ffmpeg fehlte).
"""

from __future__ import annotations

import ast
import json
from pathlib import Path
import re

BASE = Path(__file__).resolve().parents[1] / "custom_components" / "alarmageddon"
# Plattformen, die jede Integration ohne Eintrag nutzen darf (hassfest: ALLOWED_USED_COMPONENTS, soweit hier gebraucht)
PLATFORMS = {"alarm_control_panel", "binary_sensor", "sensor", "button", "switch", "number", "select", "text", "event", "update"}
# Kern-Integrationen, die hassfest ohne Eintrag erlaubt (CORE_INTEGRATIONS in script/hassfest/dependencies.py)
CORE = {"homeassistant", "persistent_notification"}


def _imported(path: Path) -> set[str]:
    """
    Integrationen aus den Importen, wie hassfest über den Syntaxbaum (Review 2026-12-14, T2-7): auch `from homeassistant.components import x`,
    das die Suche nach `homeassistant.components.x` im Text nicht fand.
    """
    names: set[str] = set()
    for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
        if isinstance(node, ast.ImportFrom) and node.module == "homeassistant.components":
            names.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and (node.module or "").startswith("homeassistant.components."):
            names.add(node.module.split(".")[2])
        elif isinstance(node, ast.Import):
            names.update(alias.name.split(".")[2] for alias in node.names if alias.name.startswith("homeassistant.components."))
    return names


def test_every_imported_integration_is_declared_in_the_manifest() -> None:
    manifest = json.loads((BASE / "manifest.json").read_text(encoding="utf-8"))
    declared = set(manifest.get("dependencies", [])) | set(manifest.get("after_dependencies", []))
    used: dict[str, str] = {}
    for path in BASE.glob("*.py"):
        for name in (*re.findall(r"homeassistant\.components\.([a-z_0-9]+)", path.read_text(encoding="utf-8")), *_imported(path)):
            used.setdefault(name, path.name)
    missing = {name: file for name, file in used.items() if name not in declared and name not in PLATFORMS | CORE}
    assert not missing, f"nicht im Manifest unter dependencies/after_dependencies: {missing}"


def test_the_check_sees_every_form_of_import(tmp_path) -> None:
    """Die Prüfung oben findet `from homeassistant.components import x` (bis 2.17.2 nicht: ein solcher Import fiel erst in hassfest auf)."""
    module = tmp_path / "x.py"
    module.write_text("from homeassistant.components import camera, persistent_notification\nimport homeassistant.components.siren.const\n"
                      "from homeassistant.components.tts import x\n", encoding="utf-8")
    assert _imported(module) == {"camera", "persistent_notification", "siren", "tts"}
