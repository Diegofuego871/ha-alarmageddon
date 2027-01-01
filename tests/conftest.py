"""Gemeinsame Fixtures: echtes Home Assistant über pytest-homeassistant-custom-component."""

from __future__ import annotations

from datetime import timedelta
import json
import os
from typing import Any
import zlib

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry

# Beim Sammeln importieren: später zeigt custom_components je nach Reihenfolge auf das Testpaket von HA (LEARNINGS).
from custom_components.alarmageddon import backup as backup_module
from custom_components.alarmageddon import battery_guard as battery_guard_module
from custom_components.alarmageddon.config_flow import default_options
from custom_components.alarmageddon.const import CONF_NAME, DOMAIN

pytest_plugins = "pytest_homeassistant_custom_component"

ALARM = "alarm_control_panel.haus"
FRONT_DOOR = "binary_sensor.haustuer"
WINDOW = "binary_sensor.fenster_kueche"
MOTION = "binary_sensor.bewegung_flur"


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(request):
    """
    Lädt custom_components/alarmageddon in jedem Test mit Home Assistant. Nur dort (Review 2026-12-14, T1-8): rund 650 Tests ohne `hass`
    (Schemas, Zeitplan, Grenzen) bauten sonst je eine ganze Instanz auf und wieder ab.
    """
    if "hass" in request.fixturenames:
        request.getfixturevalue("enable_custom_integrations")
    yield


@pytest.fixture(autouse=True)
def no_deprecated_home_assistant_use(caplog):
    """
    Kein Test darf eine veraltete Schnittstelle von Home Assistant benutzen (1.60.0). Home Assistant meldet das im Log ("Detected that
    custom integration 'alarmageddon' ..."); jede solche Meldung kostet im Betrieb mehrere Millisekunden im Event-Loop, und die
    Schnittstelle fällt später weg. Bis 1.59.0 stand Home Assistant deswegen bei jedem Abruf der Übersicht still (siehe devices.py).
    """
    yield
    hits = [
        record.getMessage()
        for when in ("setup", "call", "teardown")
        for record in caplog.get_records(when)
        if "Detected that custom integration 'alarmageddon'" in record.getMessage()
    ]
    assert not hits, f"Veraltete Schnittstelle von Home Assistant benutzt: {hits[0]}"


@pytest.fixture(autouse=True)
def battery_guard_only_where_tested(request, monkeypatch):
    """
    Der Batterie-Wächter (1.188.0) hält einen plötzlichen Abfall, bis er bestätigt ist. Ältere Tests setzen einen schwachen Stand in derselben
    Sekunde wie den vollen und prüfen anderes (Meldung, Statusentität, Prognose): für sie gilt jeder Stand sofort. Tests mit der Marke
    `battery_guard` (tests/test_battery_guard.py) prüfen den Wächter selbst und mit Wartung, Statusentität, Panel-Daten und Verlauf.
    """
    if request.node.get_closest_marker("battery_guard") is None:
        monkeypatch.setattr(battery_guard_module, "suspicious", lambda *_a, **_k: False)
    yield


@pytest.fixture(autouse=True)
def skip_frontend(request, tmp_path):
    """
    Das Testpaket bringt das HA-Frontend nicht mit: als geladen markieren (LEARNINGS). Dazu ein eigenes Konfigurationsverzeichnis je Test:
    eigene Töne, Planbilder und andere Dateien landen sonst im gemeinsamen Verzeichnis der Testkonfiguration im Testpaket, wachsen bei jedem
    Lauf und werden mit `-n auto` von mehreren Tests zugleich benutzt. Hier und nicht in einer eigenen Fixture: die Tests mit Recorder
    überschreiben `skip_frontend`, weil dort die Datenbank vor `hass` stehen muss. Nur in Tests mit Home Assistant (siehe oben).
    """
    if "hass" in request.fixturenames:
        hass: HomeAssistant = request.getfixturevalue("hass")
        hass.config.config_dir = str(tmp_path)
        hass.config.components.add("frontend")
    yield


# Die echten Funktionen, für Tests mit echten Dateien
REAL_BACKUP_NAMES, REAL_BACKUP_STAT = backup_module._names, backup_module._stat


@pytest.fixture(autouse=True)
def backup_files(hass_storage, monkeypatch):
    """
    Je Backup eine eigene Datei: die Integration fragt das Verzeichnis `.storage`, welche Backups da liegen, und merkt sich Grösse und Zeitstempel
    jeder Datei. Im Test gibt es keine Dateien (die Ablagen sind nachgebaut): Namen, Grösse und "Zeitstempel" kommen aus der nachgebauten Ablage.
    """

    def stat(path: str) -> list[int] | None:
        item = hass_storage.get(os.path.basename(path))
        if item is None:
            return None
        text = json.dumps(item.get("data"), sort_keys=True, default=str)
        return [len(text), zlib.crc32(text.encode())]

    monkeypatch.setattr(backup_module, "_names", lambda _directory: list(hass_storage))
    monkeypatch.setattr(backup_module, "_stat", stat)


def options(**overrides: Any) -> dict[str, Any]:
    """Typische Anlage: Haustür mit Eingangsverzögerung, Fenster in beiden Zonen, Bewegung nur abwesend."""
    data = default_options()
    data.update(
        zone_home=[FRONT_DOOR, WINDOW],
        zone_away=[FRONT_DOOR, WINDOW, MOTION],
        zone_night=[FRONT_DOOR, WINDOW],
        entry_sensors=[FRONT_DOOR],
        exit_delay_away=30,
        entry_delay=20,
    )
    data.update(overrides)
    return data


TODAY = dt_util.utcnow()  # einmal je Lauf: ein Test um Mitternacht rechnet immer mit demselben Tag


def days_ago(days: int, clock: str = "00:00") -> str:
    """
    Zeitpunkt vor so vielen Tagen als Text (UTC). Für gespeicherte Aufzeichnungen und Vorfälle nie ein festes Datum: nach KEEP_DAYS (365 Tagen) räumt die
    Integration sie weg, und der Test scheitert von einem Tag auf den anderen (so am 2027-01-01).
    """
    return f"{(TODAY - timedelta(days=days)).date().isoformat()}T{clock}:00+00:00"


async def setup_alarm(hass: HomeAssistant, title: str = "Haus", **overrides: Any) -> MockConfigEntry:
    for entity in (FRONT_DOOR, WINDOW, MOTION):
        if hass.states.get(entity) is None:
            hass.states.async_set(entity, "off")
    entry = MockConfigEntry(domain=DOMAIN, title=title, data={CONF_NAME: title}, options=options(**overrides))
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry
