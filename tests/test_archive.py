"""Archiv eines Tags (Review ALT-52): HACS lädt es bei jeder Installation und jedem Update ganz und braucht daraus nur die Integration."""

from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def _excluded() -> set[str]:
    """Pfade, die `git archive` weglässt; als Text gelesen, weil die Kopien der Mutationsprobe kein .git haben."""
    lines = (ROOT / ".gitattributes").read_text(encoding="utf-8").splitlines()
    return {line.split()[0] for line in lines if "export-ignore" in line.split()[1:]}


def test_the_archive_leaves_out_the_large_folders_and_never_the_integration() -> None:
    assert {"/docs/mockups", "/docs/img"} <= _excluded()
    # Nur feste Ordner unter docs: ein Muster könnte die Integration, hacs.json oder die README treffen
    assert all(path.startswith("/docs/") and "*" not in path for path in _excluded())
