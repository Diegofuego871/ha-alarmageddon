"""Workflows (Review 2026-12-14, DOCS-13, DOCS-14): feste Versionen und keine Lücke in der CI nach dem Commit des Abzeichens."""

from __future__ import annotations

from pathlib import Path
import re

import yaml

WORKFLOWS = Path(__file__).resolve().parents[1] / ".github" / "workflows"


def _steps():
    for path in sorted(WORKFLOWS.glob("*.yml")):
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
        for job in data["jobs"].values():
            for step in job.get("steps", []):
                yield path.name, step


def test_every_action_and_image_has_a_fixed_version() -> None:
    """Actions mit festem Commit, Docker-Images mit festem Digest: ein Tag wie `main` oder `latest` friert nichts ein."""
    for name, step in _steps():
        uses = step.get("uses")
        if uses and uses.startswith("docker://"):
            assert re.search(r"@sha256:[0-9a-f]{64}$", uses), (name, uses)
        elif uses:
            assert re.search(r"@[0-9a-f]{40}$", uses), (name, uses)
        for image in re.findall(r"docker run [^\n]*?(ghcr\.io/\S+|docker\.io/\S+)", step.get("run", "")):
            assert re.search(r"@sha256:[0-9a-f]{64}$", image), (name, image)


def test_the_badge_commit_runs_the_checks_and_never_races() -> None:
    """Der Push mit dem Standard-Token startet keine Läufe: der Lauf startet Tests und Prüfungen selbst und setzt sich vorher auf main."""
    text = (WORKFLOWS / "badge-installs.yml").read_text(encoding="utf-8")
    data = yaml.safe_load(text)
    assert data["permissions"] == {"contents": "write", "actions": "write"}
    assert "git pull --rebase origin main" in text
    assert "gh workflow run tests.yml --ref main" in text and "gh workflow run validate.yml --ref main" in text
    for name in ("tests.yml", "validate.yml"):
        triggers = yaml.safe_load((WORKFLOWS / name).read_text(encoding="utf-8"))[True]  # YAML liest "on" als True
        assert "workflow_dispatch" in triggers, name
