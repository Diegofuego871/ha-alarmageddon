"""Gegenprobe der Mutationsprobe (Review 2026-12-14, DOCS-12): jede Testauswahl muss ohne Mutation laufen, nicht nur die der ersten Zeile."""

from __future__ import annotations

import importlib.util
from pathlib import Path
import shlex
import sys

ROOT = Path(__file__).resolve().parents[1]


def _module():
    spec = importlib.util.spec_from_file_location("mutation_check_under_test", ROOT / "scripts" / "mutation_check.py")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module  # die Prozesse der Kopien brauchen das Modul unter seinem Namen
    spec.loader.exec_module(module)
    return module


def _row(tests: str) -> tuple[str, str, str, str, str]:
    return ("Name", "x.py", "alt", "neu", tests)


def test_the_counter_check_takes_every_selection_once_per_group_of_files() -> None:
    checks = _module().counter_checks([
        _row("tests/test_a.py -k eins"),
        _row("tests/test_a.py -k 'zwei or drei'"),
        _row("tests/test_a.py -k eins"),
        _row("tests/test_b.py tests/test_a.py -k vier"),
        _row("tests/test_c.py"),
        _row("tests/test_c.py -k fuenf"),
    ])
    parsed = {tuple(a for a in shlex.split(c) if a.startswith("tests/")): shlex.split(c) for c in checks}
    assert set(parsed) == {("tests/test_a.py",), ("tests/test_a.py", "tests/test_b.py"), ("tests/test_c.py",)}
    assert parsed[("tests/test_a.py",)][-2:] == ["-k", "(eins) or (zwei or drei)"]
    assert parsed[("tests/test_a.py", "tests/test_b.py")][-2:] == ["-k", "(vier)"]
    assert "-k" not in parsed[("tests/test_c.py",)]  # eine Zeile ohne -k nimmt die ganze Datei


def test_the_counter_check_covers_every_row_of_the_real_list() -> None:
    module = _module()
    checks = module.counter_checks(module.MUTATIONS)
    files = {tuple(a for a in shlex.split(c) if a.startswith("tests/")) for c in checks}
    for row in module.MUTATIONS:
        assert tuple(sorted(a for a in shlex.split(row[4]) if a.startswith("tests/"))) in files, row[0]
    assert len(checks) < len(module.MUTATIONS)
