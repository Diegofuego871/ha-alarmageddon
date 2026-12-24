"""
Texte: Englisch und Deutsch vollständig, Schweizer Schreibweise (kein Eszett), README und CHANGELOG zweisprachig. Weitere Sprachen (seit 2.41.0): was
dort steht, passt zum englischen Text (Platzhalter, HTML, Aufbau); was fehlt, erscheint auf Englisch und ist nur eine Warnung, kein Fehler.
"""

from __future__ import annotations

import json
from pathlib import Path
import re
import shutil
import string
import subprocess
import time
from types import SimpleNamespace
import warnings

import pytest

from custom_components.alarmageddon import notify
from custom_components.alarmageddon.notify_langs import MORE_TEXTS

INTEGRATION = Path(__file__).resolve().parents[1] / "custom_components" / "alarmageddon"
ROOT = INTEGRATION.parents[1]
MORE = ["es", "fr", "it", "ru"]
LATIN_AMERICA = "es-419"  # eigene Sprache in Home Assistant, ohne Rückfall auf es: dieselben Texte als zweite Datei
NEEDS_NODE = pytest.mark.skipif(shutil.which("node") is None, reason="Node.js fehlt")
# "Hash" je Sprache (Vorgabe des Nutzers, 2026-12-05): es heisst "verschlüsselt gespeichert"
HASH = re.compile(r"hash|hach(?:é|age)|х[еэ]ш", re.IGNORECASE)


def _keys(data: dict, prefix: str = "") -> set[str]:
    out: set[str] = set()
    for key, value in data.items():
        if isinstance(value, dict):
            out |= _keys(value, f"{prefix}{key}.")
        else:
            out.add(f"{prefix}{key}")
    return out


def _load(name: str) -> dict:
    return json.loads((INTEGRATION / name).read_text(encoding="utf-8"))


def test_strings_json_equals_english() -> None:
    assert _load("strings.json") == _load("translations/en.json")


def test_german_and_english_have_same_keys() -> None:
    en = _keys(_load("translations/en.json"))
    de = _keys(_load("translations/de.json"))
    assert en - de == set(), f"fehlt auf Deutsch: {sorted(en - de)}"
    assert de - en == set(), f"fehlt auf Englisch: {sorted(de - en)}"


def _flat(data: dict, prefix: str = "") -> dict[str, str]:
    out: dict[str, str] = {}
    for key, value in data.items():
        if isinstance(value, dict):
            out |= _flat(value, f"{prefix}{key}.")
        else:
            out[f"{prefix}{key}"] = value
    return out


def _fields(text: str) -> set[str]:
    """Namen der Platzhalter; im Panel auch in einer Zahlform ("{count|eins|andere}")."""
    return set(re.findall(r"\{(\w+)(?:\|[^{}]*)?\}", text))


@pytest.mark.parametrize("lang", ["de", *MORE])
def test_placeholders_match(lang: str) -> None:
    en, own = _flat(_load("translations/en.json")), _flat(_load(f"translations/{lang}.json"))
    for key, text in own.items():
        assert _fields(text) == _fields(en[key]), key


def _missing(what: str, lang: str, keys: set[str]) -> None:
    if keys:
        warnings.warn(f"{what}, {lang}: {len(keys)} Texte fehlen (sie erscheinen auf Englisch): {', '.join(sorted(keys)[:20])}", stacklevel=2)


def test_every_language_has_all_its_files() -> None:
    """Panel, Meldungen und Texte von Home Assistant kennen dieselben Sprachen: nie ein französisches Panel mit englischen Meldungen im Alarm."""
    source = (INTEGRATION / "panel" / "strings.js").read_text(encoding="utf-8")
    assert json.loads(re.search(r"MORE_LANGS = (\[.*?\]);", source).group(1)) == MORE
    assert {p.stem.removeprefix("strings-") for p in (INTEGRATION / "panel").glob("strings-*.js")} == set(MORE)
    assert set(MORE_TEXTS) == set(MORE)
    assert {p.stem for p in (INTEGRATION / "translations").glob("*.json")} == {"en", "de", LATIN_AMERICA, *MORE}
    assert _load(f"translations/{LATIN_AMERICA}.json") == _load("translations/es.json")


@pytest.mark.parametrize("lang", MORE)
def test_more_languages_have_no_unknown_keys(lang: str) -> None:
    en, own = _keys(_load("translations/en.json")), _keys(_load(f"translations/{lang}.json"))
    assert own - en == set()
    _missing("Texte von Home Assistant", lang, en - own)
    assert set(MORE_TEXTS[lang]) - set(notify.TEXTS["en"]) == set()
    _missing("Meldungen", lang, set(notify.TEXTS["en"]) - set(MORE_TEXTS[lang]))


@pytest.mark.parametrize("lang", ["de", *MORE])
def test_every_notification_text_can_be_filled(lang: str) -> None:
    """
    Ein falscher Platzhalter in einer Übersetzung liesse `text()` werfen, und die Alarmmeldung ginge verloren: jeder Text hat genau die Felder des
    englischen und lässt sich damit füllen.
    """
    def fields(text: str) -> set[str]:
        return {name for _lit, name, _spec, _conv in string.Formatter().parse(text) if name is not None}

    for key, text in notify.TEXTS[lang].items():
        want = fields(notify.TEXTS["en"][key])
        assert fields(text) == want, key
        text.format(**dict.fromkeys(want, "x"))
        assert text.strip() and "|" not in text, key
    assert re.fullmatch(r"[\d/. :]+", time.strftime(notify.TEXTS[lang]["time_format"]))


def test_a_missing_notification_text_comes_in_english() -> None:
    filled = notify._filled({"triggered": "eigen"})
    assert filled["triggered"] == "eigen" and filled["pending_title"] == notify.TEXTS["en"]["pending_title"]
    assert set(filled) == set(notify.TEXTS["en"])


@pytest.mark.parametrize(("code", "lang"), [
    ("de", "de"), ("de-CH", "de"), ("dev", "en"), ("en-GB", "en"), ("fr", "fr"), ("fr-BE", "fr"), ("frr", "en"), ("it", "it"), ("es", "es"), ("es-419", "es"),
    ("IT", "it"), ("ru", "ru"), ("pl", "en"), ("", "en"), (None, "en"),
])
def test_the_language_of_the_notifications(code: str | None, lang: str) -> None:
    assert notify.language(SimpleNamespace(data={}, config=SimpleNamespace(language=code))) == lang


def test_every_option_and_error_is_translated() -> None:
    """Jede Fehlermeldung aus Code und Flow steht in den Texten."""
    strings = _load("strings.json")
    code = "".join(p.read_text(encoding="utf-8") for p in INTEGRATION.glob("*.py"))
    for key in re.findall(r'_error\("(\w+)"', code):
        assert key in strings["exceptions"], key
    for key in re.findall(r'errors\[[^\]]+\] = "(\w+)"', code):
        assert key in strings["config"]["error"] or key in strings["options"]["error"], key


def test_no_sharp_s() -> None:
    files = [*INTEGRATION.glob("*.py"), *INTEGRATION.glob("translations/*.json"), INTEGRATION / "strings.json", *INTEGRATION.glob("panel/*")]
    files += [ROOT / name for name in ("README.md", "README.de.md", "CHANGELOG.md", "CHANGELOG.de.md", "docs/MANUAL.md", "docs/MANUAL.de.md")]
    offenders = [str(f.relative_to(ROOT)) for f in files if "ß" in f.read_text(encoding="utf-8")]
    assert not offenders, f"Eszett statt ss in: {offenders}"


def _structure(path: Path) -> list[str]:
    """
    Aufbau einer Markdown-Datei ohne den Wortlaut: Überschriften-Ebenen,
    Listenpunkte, Zitate, Codeblöcke. Versionsüberschriften und
    Link-Fussnoten im CHANGELOG müssen wörtlich gleich sein.
    """
    out: list[str] = []
    in_code = False
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.startswith("```"):
            in_code = not in_code
            out.append("code")
        elif in_code:
            continue
        elif line.startswith("## ["):
            out.append(line)
        elif match := re.match(r"(#+) ", line):
            out.append(match.group(1))
        elif re.match(r"(-|\d+\.) ", line):
            out.append("item")
        elif line.startswith(">"):
            out.append("quote")
        elif re.match(r"\[[^\]]+\]: ", line):
            out.append(line)
    return out


@pytest.mark.parametrize(("en", "de"), [("README.md", "README.de.md"), ("CHANGELOG.md", "CHANGELOG.de.md"), ("docs/MANUAL.md", "docs/MANUAL.de.md")])
def test_docs_bilingual(en: str, de: str) -> None:
    """README, CHANGELOG und Handbuch (seit 1.58.0) gibt es in beiden Sprachen, gleich aufgebaut und gegenseitig verlinkt."""
    assert _structure(ROOT / en) == _structure(ROOT / de)
    assert re.search(rf"\]\((\S*/)?{re.escape(de)}\)", (ROOT / en).read_text(encoding="utf-8"))
    assert re.search(rf"\]\((\S*/)?{re.escape(en)}\)", (ROOT / de).read_text(encoding="utf-8"))


@pytest.mark.skipif(shutil.which("node") is None, reason="Node.js fehlt")
def test_panel_strings_complete() -> None:
    """Panel-Texte: Englisch und Deutsch mit denselben Schlüsseln und denselben Platzhaltern."""
    script = (
        "import(process.argv[1]).then(({ STRINGS }) => {"
        " const ph = (s) => [...s.matchAll(/\\{(\\w+)\\}/g)].map((m) => m[1]).sort().join();"
        " const de = STRINGS.de, en = STRINGS.en;"
        " const onlyDe = Object.keys(de).filter((k) => !(k in en)), onlyEn = Object.keys(en).filter((k) => !(k in de));"
        " const ph_diff = Object.keys(en).filter((k) => k in de && ph(en[k]) !== ph(de[k]));"
        " console.log(JSON.stringify({ onlyDe, onlyEn, ph_diff }));"
        "})"
    )
    result = subprocess.run(
        ["node", "-e", script, (INTEGRATION / "panel" / "strings.js").as_uri()], capture_output=True, text=True, check=True
    )
    assert json.loads(result.stdout) == {"onlyDe": [], "onlyEn": [], "ph_diff": []}


@pytest.mark.skipif(shutil.which("node") is None, reason="Node.js fehlt")
def test_german_says_backup() -> None:
    """Deutsch heisst es durchgängig "Backup", nie "Sicherung" (Vorgabe des Nutzers, 2026-11-18, seit 1.64.0); "Sicherheit" ist etwas anderes."""
    word = re.compile(r"[Ss]icherung|\b[Ss]ichern\b|[Gg]esichert")
    script = "import(process.argv[1]).then(({ STRINGS }) => console.log(JSON.stringify(STRINGS.de)))"
    result = subprocess.run(
        ["node", "-e", script, (INTEGRATION / "panel" / "strings.js").as_uri()], capture_output=True, text=True, check=True
    )
    panel = {key: text for key, text in json.loads(result.stdout).items() if word.search(text)}
    assert panel == {}
    server = [line for line in (INTEGRATION / "translations" / "de.json").read_text(encoding="utf-8").splitlines() if word.search(line)]
    assert server == []


@pytest.mark.skipif(shutil.which("node") is None, reason="Node.js fehlt")
def test_texts_say_only_backup() -> None:
    """
    Es heisst überall nur "Backup", nie "Alarmageddon-Backup" (Wunsch des Nutzers, 2026-12-06, seit 1.164.1: "nur noch von Backup sprechen";
    1.99.0 bis 1.164.0 hiess es in Titeln "Alarmageddon-Backup"): Panel, Texte von Home Assistant und Meldungen.
    """
    word = re.compile(r"alarmageddon[- ]backup", re.IGNORECASE)
    script = "import(process.argv[1]).then(({ STRINGS }) => console.log(JSON.stringify(STRINGS)))"
    result = subprocess.run(
        ["node", "-e", script, (INTEGRATION / "panel" / "strings.js").as_uri()], capture_output=True, text=True, check=True
    )
    panel = {f"{lang}.{key}": text for lang, texts in json.loads(result.stdout).items() for key, text in texts.items() if word.search(text)}
    assert panel == {}
    for name in ("strings.json", "translations/en.json", "translations/de.json"):
        assert [text for text in _texts(_load(name)) if word.search(text)] == [], name
    assert not word.search((INTEGRATION / "notify.py").read_text(encoding="utf-8"))


@pytest.mark.skipif(shutil.which("node") is None, reason="Node.js fehlt")
def test_texts_for_users_never_say_hash() -> None:
    """
    Im Panel und in den Texten von Home Assistant heisst es "verschlüsselt gespeichert" / "stored encrypted", nie "Hash" (Vorgabe des Nutzers,
    2026-12-05, seit 1.144.0: für Endbenutzer ist "Hash" nicht verständlich). README und Handbuch nennen im Abschnitt Sicherheit weiter die Technik.
    """
    word = re.compile(r"hash", re.IGNORECASE)
    script = "import(process.argv[1]).then(({ STRINGS }) => console.log(JSON.stringify(STRINGS)))"
    result = subprocess.run(
        ["node", "-e", script, (INTEGRATION / "panel" / "strings.js").as_uri()], capture_output=True, text=True, check=True
    )
    panel = {f"{lang}.{key}": text for lang, texts in json.loads(result.stdout).items() for key, text in texts.items() if word.search(text)}
    assert panel == {}
    for name in ("strings.json", "translations/en.json", "translations/de.json"):
        data = _load(name)
        texts = [text for text in _texts(data) if word.search(text)]
        assert texts == [], name


def _texts(data: dict) -> list[str]:
    out: list[str] = []
    for value in data.values():
        if isinstance(value, dict):
            out += _texts(value)
        elif isinstance(value, str):
            out.append(value)
    return out


@pytest.mark.skipif(shutil.which("node") is None, reason="Node.js fehlt")
def test_panel_language_selection() -> None:
    """Deutsch für de und de-* (Vorgabe des Nutzers), seit 2.41.0 dazu Französisch, Italienisch, Spanisch und Russisch, sonst Englisch."""
    cases = {
        "de": "de", "de-CH": "de", "DE-at": "de", "en": "en", "en-GB": "en", "dev": "en", "": "en",
        "fr": "fr", "fr-BE": "fr", "frr": "en", "it": "it", "es": "es", "es-419": "es", "ru": "ru", "pl": "en", "../x": "en",
    }
    script = (
        "import(process.argv[1]).then(({ pickLang }) => {"
        " const cases = JSON.parse(process.argv[2]); const out = {};"
        " for (const lang of Object.keys(cases)) out[lang] = [pickLang({ locale: { language: lang } }), pickLang({ language: lang })];"
        " out.none = [pickLang(null), pickLang({})];"
        " console.log(JSON.stringify(out));"
        "})"
    )
    result = subprocess.run(
        ["node", "-e", script, (INTEGRATION / "panel" / "strings.js").as_uri(), json.dumps(cases)],
        capture_output=True, text=True, check=True,
    )
    expected = {lang: [want, want] for lang, want in cases.items()} | {"none": ["en", "en"]}
    assert json.loads(result.stdout) == expected


def test_panel_uses_only_known_strings() -> None:
    """Jeder Schlüssel, den das Panel mit _t(...) nutzt, steht in strings.js."""
    js = "".join(p.read_text(encoding="utf-8") for p in (INTEGRATION / "panel").glob("*.js") if not p.name.startswith("strings"))
    strings = (INTEGRATION / "panel" / "strings.js").read_text(encoding="utf-8")
    used = set(re.findall(r'_t\("(\w+)"', js)) | set(re.findall(r'"((?:mode|state|dc|filter|opt|type|col|sort|group|sys|warn)[A-Z]\w*)"', js))
    missing = sorted(k for k in used if f"    {k}:" not in strings)
    assert not missing, missing


def _panel_texts(lang: str) -> tuple[dict[str, str], dict[str, str]]:
    script = "Promise.all(process.argv.slice(1).map((f) => import(f))).then(([a, b]) => console.log(JSON.stringify([a.STRINGS.en, b.TEXTS])))"
    files = [(INTEGRATION / "panel" / name).as_uri() for name in ("strings.js", f"strings-{lang}.js")]
    out = subprocess.run(["node", "-e", script, *files], capture_output=True, text=True, check=True)
    return tuple(json.loads(out.stdout))


@pytest.mark.parametrize("lang", MORE)
def test_a_language_file_of_the_panel_holds_only_text(lang: str) -> None:
    """
    Übersetzungen kommen auch von aussen (Pull Requests): die Datei ist eine einzige Liste aus Schlüssel und Text, nie Code. Geprüft am Text der Datei,
    bevor sie ein Test ausführt.
    """
    lines = (INTEGRATION / "panel" / f"strings-{lang}.js").read_text(encoding="utf-8").splitlines()
    start = lines.index("export const TEXTS = {")
    assert all(line.startswith("//") for line in lines[:start]) and lines[-1] == "};"
    for line in lines[start + 1:-1]:
        assert re.fullmatch(r'  \w+: "(?:[^"\\]|\\["\\n])*",', line), line[:120]
    keys = [line.split(":", 1)[0].strip() for line in lines[start + 1:-1]]
    assert len(keys) == len(set(keys)), "ein Schlüssel steht doppelt"


@NEEDS_NODE
@pytest.mark.parametrize("lang", MORE)
def test_a_language_of_the_panel_fits_the_english_texts(lang: str) -> None:
    """Gleiche Platzhalter, gleiches HTML (eine Übersetzung bringt nie eigenes ins Panel), gleicher Aufbau langer Texte, passende Zahlformen."""
    en, own = _panel_texts(lang)

    def shape(text: str) -> list[str]:
        return ["#" if line.startswith("# ") else "-" if line.startswith("- ") else "t" for line in text.split("\n")]

    assert set(own) - set(en) == set()
    _missing("Panel", lang, set(en) - set(own))
    forms = 3 if lang == "ru" else 2
    for key, text in own.items():
        assert text.strip(), key
        assert _fields(text) == _fields(en[key]), key
        assert sorted(re.findall(r"<[^>]*>?", text)) == sorted(re.findall(r"<[^>]*>?", en[key])), key
        assert shape(text) == shape(en[key]), key
        assert re.sub(r"\{[^{}]*\}", "", text).count("|") == en[key].count("|"), key
        assert all(match.count("|") == forms for match in re.findall(r"\{\w+\|[^{}]*\}", text)), key
        assert not re.search(r"[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]", text), key
        assert not HASH.search(text) and "sonos" not in text.lower(), key
    assert own["schDays"].count(",") == 6 and own["dzTitle"] == "Danger Zone"  # heisst in jeder Sprache so (Handbuch)


@pytest.mark.parametrize("lang", MORE)
def test_more_languages_never_say_hash(lang: str) -> None:
    for text in [*_texts(_load(f"translations/{lang}.json")), *MORE_TEXTS[lang].values()]:
        assert not HASH.search(text), text


def test_french_punctuation_never_wraps() -> None:
    """Französisch setzt vor : ; ? ! » und nach « ein geschütztes Leerzeichen: sonst steht das Zeichen allein am Anfang der nächsten Zeile."""
    panel = (INTEGRATION / "panel" / "strings-fr.js").read_text(encoding="utf-8").split("export const TEXTS = {", 1)[1]
    for text in [*panel.splitlines(), *_texts(_load("translations/fr.json")), *MORE_TEXTS["fr"].values()]:
        assert not re.search(r" [:;?!»]|« ", text), text


@NEEDS_NODE
def test_words_follow_the_number() -> None:
    """Zahlformen in den Dateien der Sprachen (2.41.0): auf Russisch drei, sonst zwei; die Zahl kommt als Zahl oder als Text."""
    script = """import(process.argv[1]).then(({ STRINGS, translate }) => {
      STRINGS.ru = { x: "{n} {n|датчик|датчика|датчиков}" }; STRINGS.fr = { x: "{n} {n|routine|routines}" };
      const t = (lang, list) => list.map((n) => translate(lang, "x", { n }));
      console.log(JSON.stringify([t("ru", [1, 21, 2, "4", 5, 11, 0, "1 002"]), t("fr", [0, 1, 2, "30"]), translate("ru", "save"), translate("ru", "gibtEsNicht")])); })"""
    out = subprocess.run(["node", "-e", script, (INTEGRATION / "panel" / "strings.js").as_uri()], capture_output=True, text=True, check=True)
    assert json.loads(out.stdout) == [
        ["1 датчик", "21 датчик", "2 датчика", "4 датчика", "5 датчиков", "11 датчиков", "0 датчиков", "1 002 датчика"],
        ["0 routine", "1 routine", "2 routines", "30 routines"], "Save", "gibtEsNicht",
    ]
