"""
Testabdeckung je Modul (1.183.1, Quality Scale "test-coverage": über 95 % für jedes Modul der Integration).

Liest den JSON-Bericht von coverage.py (pytest --cov ... --cov-report=json:coverage.json), nennt jedes Modul der Integration mit 95 % der Zeilen oder
weniger und schreibt eine Tabelle in die Zusammenfassung des Laufs auf GitHub ($GITHUB_STEP_SUMMARY). Ein Modul darunter ist eine Warnung, kein
Fehler (Entscheid des Nutzers 2026-12-08: zuerst nur messen); das Skript endet darum immer mit 0, ausser der Bericht fehlt oder ist unlesbar.

Aufruf: python scripts/coverage_report.py coverage.json
"""

from __future__ import annotations

import json
import os
from pathlib import Path
import sys
from typing import Any

LIMIT = 95.0  # "above 95%": genau 95 % zählt noch als darunter


def module_lines(report: dict[str, Any]) -> list[tuple[str, int, int, float]]:
    """Je Modul der Integration: Name, Anweisungen, fehlende Zeilen, Anteil der Zeilen in Prozent; Zweige zählen nicht (wie Home Assistant)."""
    out = []
    for path, data in report.get("files", {}).items():
        name = Path(path).name
        if "custom_components/alarmageddon/" not in path.replace("\\", "/") or not name.endswith(".py"):
            continue
        summary = data["summary"]
        statements, missing = int(summary["num_statements"]), int(summary["missing_lines"])
        share = 100.0 * (statements - missing) / statements if statements else 100.0
        out.append((name, statements, missing, share))
    return sorted(out)


def below(rows: list[tuple[str, int, int, float]]) -> list[tuple[str, int, int, float]]:
    return [row for row in rows if row[3] <= LIMIT]


def summary(rows: list[tuple[str, int, int, float]]) -> str:
    statements = sum(r[1] for r in rows)
    missing = sum(r[2] for r in rows)
    total = 100.0 * (statements - missing) / statements if statements else 100.0
    lines = [f"### Testabdeckung: {total:.1f} % der Zeilen ({len(rows)} Module)", ""]
    weak = below(rows)
    if weak:
        lines += [f"{len(weak)} {'Modul' if len(weak) == 1 else 'Module'} mit {LIMIT:.0f} % oder weniger:", "", "| Modul | Zeilen | fehlen | Abdeckung |", "| --- | ---: | ---: | ---: |"]
        lines += [f"| {n} | {s} | {m} | {p:.1f} % |" for n, s, m, p in weak]
    else:
        lines.append(f"Jedes Modul über {LIMIT:.0f} %.")
    return "\n".join(lines) + "\n"


def main(argv: list[str]) -> int:
    if len(argv) != 2:
        print("Aufruf: python scripts/coverage_report.py coverage.json")
        return 2
    try:
        report = json.loads(Path(argv[1]).read_text(encoding="utf-8"))
        rows = module_lines(report)
    except (OSError, ValueError, KeyError, TypeError) as err:
        print(f"Bericht nicht lesbar: {err}")
        return 2
    text = summary(rows)
    print(text)
    for name, _statements, missing, share in below(rows):
        # Anmerkung im Lauf auf GitHub (sichtbar, hält nichts auf)
        print(f"::warning file=custom_components/alarmageddon/{name}::Testabdeckung {share:.1f} % ({missing} Zeilen fehlen), Quality Scale verlangt über {LIMIT:.0f} %")
    if target := os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(target, "a", encoding="utf-8") as handle:
            handle.write(text)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
