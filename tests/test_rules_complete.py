"""
Regeln vollständig (Review 2026-12-14, DOCS-1): `CLAUDE.md` ist seit der Aufteilung ein Kern, die Regeln je Thema stehen wörtlich in
`docs/rules/*.md`. Beim Umordnen darf keine Regel verloren gehen oder sich still ändern: jeder Satz der früheren `CLAUDE.md`
(`docs/archive/CLAUDE-2026-12-14.md`, im Repository, weil die CI nur flach auscheckt und die Mutationsprobe ohne `.git` arbeitet) steht
wörtlich in `CLAUDE.md` oder in einer Datei unter `docs/rules/`. Wo eine Regel bewusst berichtigt wurde, steht der alte Satz mit Kennung und
Grund in `CHANGED`; ein Eintrag dort muss genau einen alten Satz treffen, der tatsächlich fehlt (sonst ist er veraltet).
"""

from __future__ import annotations

from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
BASELINE = ROOT / "docs" / "archive" / "CLAUDE-2026-12-14.md"
RULES = ROOT / "docs" / "rules"
CORE_MAX_LINES = 300
CORE_MAX_BYTES = 40_000
MIN_FRAGMENT = 40  # kürzere Stücke ("Tests in `x`.") träfen fast überall, sie hängen am Satz davor

# Bewusst geänderte Sätze: Anfang des alten Satzes (nach dem Normalisieren) -> Kennung und Grund
CHANGED: dict[str, str] = {
    # 2026-12-19: jedes Release ist wieder eine Vorabversion (Vorgabe des Nutzers)
    "Nach jedem Push, der die Integration ändert (Code, Manifest, CHANGELOG), liefert Claude die Release-Angaben für den a": "2026-12-19: Vorabversion ja",
    'Früher galt "Vorabversion: ja" (Version 1.0.0 war die erste offizielle, Entscheid des Nutzers, 2026-11-10). Ve': "2026-12-19: Vorabversion ja",
    "Widerruft der Nutzer, gilt wieder: vor dem Release nachfragen, standardmässig ja. - Release Notes im Chat **nu": "2026-12-19: Vorabversion ja",
    'Seit 2026-11-22 sind alle Releases offiziell ("Vorabversion: nein"); die Notes fassen alles seit dem letzten T': "2026-12-19: Vorabversion ja",
    # 2.33.0: Ausnahmen der Wartungsmeldungen auch als Schalter am Sensor (Wunsch des Nutzers 2026-12-18)
    "Ausnahmen der Wartungsmeldungen (seit 1.146.0, Wunsch und Entscheide des Nutzers vom 2026-12-05, Mockup `wartung-ausschluss-v1`, Variante B)": "2.33.0: Schalter am Sensor",
    # 2.18.0: Regeln nachgeführt (Review 2026-12-14, Runde 2, und Entscheide des Nutzers 2026-12-15)
    '**Fenster "3D-Modell bearbeiten" (seit 2.3.0, `panel/plan3dedit.js`, Dia': "2.20.0: Speichern im 3D-Fenster",
    '**Seit 1.176.0 (Entscheid des Nutzers 2026-12-08: "übersichtlich und einladend", viele lesen sie in HACS': "2026-12-15: Abzeichen alle sechs Stunden",
    '**Nur nach Zeitplan** (nie beim Scharfschalten, Standard aus; Rhythmu': "2.18.0 SVC-5: jede Änderung des Zeitplans beginnt ihn jetzt",
    'Schritte nur Push, Gerät schalten, Warten; jeder Aufruf höchstens `SE': "2.18.0 PVIEW-8: Gerät schalten nie mit einer Sirene",
    '**Gerechnet und gezeichnet wird nur im Browser** (`planalign.grayOf`,': "2.18.0: Block und Wanddicke 200",
    # DOCS-1: Verweise auf Abschnitte, die jetzt in docs/rules/ stehen
    '**Veröffentlichung über HACS:** alle Regeln von HACS und hassfest einh': "DOCS-1: Verweis auf docs/rules/hacs.md",
    'Releases als GitHub-Release mit Tag (siehe "Git und Releases").': "DOCS-1: Verweis auf CLAUDE.md",
    'Quality Scale prüfen (siehe "Quality Scale"): betroffene Regeln eingeh': "DOCS-1: Verweis auf docs/rules/hacs.md",
    '`python scripts/mutation_check.py` (Mutationsprobe der Sicherheitstest': "DOCS-1: Verweis auf docs/rules/sicherheit.md",
    # DOCS-3: Grund der Vorgabe "Vorabversion: nein" überholt (seit 2.17.0 im Standard-Marketplace), Sonderfall nur nach Widerruf
    'Grund: Alarmageddon ist noch nicht im HACS-Marketplace und der Nutzer ': "DOCS-3: Grund nachgeführt",
    'Grundlage: `python3 .github/scripts/changelog_section.py X.Y.Z` (Engli': "DOCS-3: Sonderfall nur nach Widerruf",
    # DOCS-5: zerrissener Punkt "Aufräumen beim Löschen einer Anlage" in zwei Punkte geteilt
    'Aufräumen beim Löschen einer Anlage (seit 1.82.0, Wunsch des Nutzers):': "DOCS-5: in zwei Punkte geteilt",
    # DOCS-6: ersetzte Regeln und Bezeichner, die es nicht mehr gibt
    '**Frist "Ausfall gilt nach"** (1 Minute bis 365 Tage seit 1.189.0, Wun': "DOCS-6: DELIVERY_STAGE_WAIT heisst DELIVERY_STAGE_SHARE",
    'Das Panel bekommt `hass` viermal je Sekunde (`panel.html`): in `set ha': "DOCS-6: gilt nur im iframe-Panel",
    '**Schloss** (seit 1.135.0, Variante A des Mockups `schloss-animation-v': "DOCS-6: Knopf neben den Stockwerken ersetzt (1.185.0), nur binary_sensor ersetzt (1.128.0)",
    'Nicht gebaut (Entscheid des Nutzers): Anzeige für Nicht-Administratore': "DOCS-6: gebaut in 1.151.0 und 1.128.0",
    'Zoom und Verschieben gibt es nur im Editor und sie werden nie gespeich': "DOCS-6: ersetzt in 1.116.0/1.117.0",
    '**Seit 1.118.0 (Wünsche des Nutzers 2026-12-02):** ein Sensor, der im ': "DOCS-6: Info-Knopf seit 1.139.0 entfernt",
    '**"Plan bearbeiten"** (seit 1.168.0, Mockup `plan-bearbeiten-knopf-v1`': "DOCS-6: Zeile .ag-pl-ctl seit 1.185.0",
    '**Oben rechts in der Karte steht nur das Schloss**, links neben den St': "DOCS-6: Diskette seit 1.185.0 unter dem Plan",
    '**Sensorgedächtnis (H1, M1):** zu → ausgefallen (während überwacht) → ': "DOCS-6: _apply_handover heisst _replay_handover",
    'Nie wieder eine eigene Leiste ohne Kapsel (`.ag-sv-seg` gibt es nur no': "DOCS-6: .ag-sv-seg gibt es nicht mehr",
    # 2.30.0: ein Tipp wählt das Stück, ein zweiter den Zug (Wunsch des Nutzers 2026-12-17)
    '**Wandzug** (`chains`, `chainOf`): Stücke, die sich berühren, bis zu e': "2.30.0: Stück zuerst",
    # 2.30.0: Hinweis des Werkzeugs im Fenster hinter "i" (Wunsch des Nutzers 2026-12-17)
    '**Fenster seit 2.11.0:** Hinweise zur Erkennung im Kapitel "Erkennung"': "2.30.0: Hinweise und Legende hinter i",
    # 2.29.1: Rahmen in 3D am Handy immer so hoch wie der Plan (Meldung des Nutzers 2026-12-17)
    '**Ansicht:** ein Stockwerk mit Modell startet in 3D (`std`); bei gesch': "2.29.1: Rahmen in 3D fest",
    # DOCS-17: Sprache der Release Notes (im Chat nur Englisch)
    'Release Notes: Englisch **und** Deutsch (abweichend von ha-device-pane': "DOCS-17: an den späteren Entscheid angeglichen",
}


def _units(text: str) -> list[str]:
    """Absätze, Überschriften und Listenpunkte (mit Folgezeilen) als je eine Zeile, Leerraum zusammengefasst, ohne Markdown-Zeichen am Anfang."""
    units: list[str] = []
    current: list[str] = []
    for line in text.split("\n"):
        starts = re.match(r"^(#+ |- |> |\d+\. )", line) is not None
        if not line.strip() or starts:
            if current:
                units.append(" ".join(current))
            current = []
        if line.strip():
            current.append(re.sub(r"^(#+ |- |> |\d+\. )", "", line).strip())
    if current:
        units.append(" ".join(current))
    return [re.sub(r"\s+", " ", u).strip() for u in units if u.strip()]


def _sentences(unit: str) -> list[str]:
    """Sätze eines Absatzes; zu kurze Stücke hängen am Satz davor (sonst träfen sie zufällig, etwa nach "z. B." oder "Std.")."""
    parts = re.split(r"(?<=[.!?])\s+(?=[A-ZÄÖÜ\"*(`])", unit)
    out: list[str] = []
    for part in parts:
        if out and len(part) < MIN_FRAGMENT:
            out[-1] = f"{out[-1]} {part}"
        else:
            out.append(part)
    if len(out) > 1 and len(out[0]) < MIN_FRAGMENT:
        out[1] = f"{out[0]} {out[1]}"
        out.pop(0)
    return out


def _baseline() -> str:
    text = BASELINE.read_text(encoding="utf-8")
    return text.split("Ende des Vermerks -->\n", 1)[1]


def _now() -> str:
    files = [ROOT / "CLAUDE.md", *sorted(RULES.glob("*.md"))]
    return "\n".join(u for f in files for u in _units(f.read_text(encoding="utf-8")))


def missing_sentences(baseline: str, now: str) -> list[str]:
    return [s for unit in _units(baseline) for s in _sentences(unit) if s not in now]


def test_no_rule_of_the_former_claude_md_is_lost() -> None:
    missing = missing_sentences(_baseline(), _now())
    unexplained = [s for s in missing if not any(s.startswith(key) for key in CHANGED)]
    assert unexplained == [], "Sätze ohne Platz in CLAUDE.md oder docs/rules/*.md:\n" + "\n\n".join(unexplained[:10])


def test_every_listed_change_names_exactly_one_missing_sentence() -> None:
    old = [s for unit in _units(_baseline()) for s in _sentences(unit)]
    missing = set(missing_sentences(_baseline(), _now()))
    for key, why in CHANGED.items():
        hits = [s for s in old if s.startswith(key)]
        assert len(hits) == 1, (key, why, len(hits))
        assert hits[0] in missing, f"steht unverändert da, Eintrag entfernen: {key}"


def test_the_check_notices_a_lost_sentence() -> None:
    """Gegenprobe: fehlt ein Satz in den Regeln, meldet die Prüfung ihn."""
    now = _now()
    sentence = "Deaktivieren per Push-Aktion ist standardmässig aus."
    assert sentence in now
    assert missing_sentences(f"- {sentence}\n", now.replace(sentence, "")) == [sentence]


def test_the_core_stays_small_and_lists_every_rules_file() -> None:
    core = (ROOT / "CLAUDE.md").read_text(encoding="utf-8")
    assert len(core.splitlines()) < CORE_MAX_LINES
    assert len(core.encode("utf-8")) < CORE_MAX_BYTES
    files = sorted(p.name for p in RULES.glob("*.md"))
    assert files, "docs/rules/ fehlt"
    for name in files:
        assert f"`docs/rules/{name}`" in core, f"{name} fehlt in der Liste im Kern"
    for name in re.findall(r"`docs/rules/([\w-]+\.md)`", core):
        assert name in files, f"Kern nennt {name}, die Datei fehlt"
