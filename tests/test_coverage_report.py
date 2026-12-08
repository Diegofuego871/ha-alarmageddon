"""Bericht der Testabdeckung je Modul (`scripts/coverage_report.py`, 1.183.1): misst und warnt, hält die CI nie auf."""

from __future__ import annotations

import importlib.util
import json
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "coverage_report.py"
_spec = importlib.util.spec_from_file_location("coverage_report", SCRIPT)
cr = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(cr)


def _file(statements: int, missing: int) -> dict:
    return {"summary": {"num_statements": statements, "missing_lines": missing}}


REPORT = {
    "files": {
        "custom_components/alarmageddon/workflow.py": _file(200, 10),  # 95,0 %: genau die Grenze zählt als darunter
        "custom_components/alarmageddon/plans.py": _file(100, 4),  # 96 %
        "custom_components/alarmageddon/empty.py": _file(0, 0),
        "tests/test_workflow.py": _file(100, 90),  # kein Modul der Integration
    }
}


def test_only_modules_of_the_integration_count_and_95_percent_is_not_enough() -> None:
    rows = cr.module_lines(REPORT)
    assert [r[0] for r in rows] == ["empty.py", "plans.py", "workflow.py"]
    assert [r[0] for r in cr.below(rows)] == ["workflow.py"]


def test_the_report_warns_but_never_fails(tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture) -> None:
    path = tmp_path / "coverage.json"
    path.write_text(json.dumps(REPORT), encoding="utf-8")
    target = tmp_path / "summary.md"
    monkeypatch.setenv("GITHUB_STEP_SUMMARY", str(target))
    assert cr.main(["coverage_report.py", str(path)]) == 0
    out = capsys.readouterr().out
    assert "::warning file=custom_components/alarmageddon/workflow.py::" in out
    assert "| workflow.py | 200 | 10 | 95.0 % |" in target.read_text(encoding="utf-8")


def test_a_missing_report_is_an_error(tmp_path: Path) -> None:
    assert cr.main(["coverage_report.py", str(tmp_path / "missing.json")]) == 2
    assert cr.main(["coverage_report.py"]) == 2
