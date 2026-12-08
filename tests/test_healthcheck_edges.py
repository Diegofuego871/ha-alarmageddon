"""
Randfälle des HealthCheck (`healthcheck.py`): eine kaputte Adresse, ein beschädigter Stand und ein werfender Selbsttest halten nie etwas auf.
Seit 1.183.1 (Quality Scale "test-coverage") eigene Tests für diese Wege; das Verhalten selbst ist unverändert.
"""

from __future__ import annotations

from types import SimpleNamespace
from typing import Any
from unittest.mock import patch

import pytest
from homeassistant.core import HomeAssistant

from custom_components.alarmageddon import healthcheck as hcm
from custom_components.alarmageddon.const import DATA_SELFTEST
from custom_components.alarmageddon.healthcheck import HealthCheck, _clean_status, fail_url, host_of

BROKEN = "https://[::1/ping"  # urlsplit wirft ValueError (unvollständige IPv6-Adresse)
STATUS: dict[str, Any] = {"at": "2026-12-08T10:00:00+00:00", "sent": "ok", "result": "ok", "code": 200}


class _Selftest:
    def __init__(self, problems: Any) -> None:
        self._problems = problems

    def problems(self) -> list[dict[str, Any]]:
        if isinstance(self._problems, Exception):
            raise self._problems
        return self._problems


def _hc(hass: HomeAssistant, items: list[dict[str, Any]] | None = None) -> HealthCheck:
    return HealthCheck(hass, SimpleNamespace(healthchecks=items or []))


def test_a_broken_address_names_no_host_and_has_no_failure_address() -> None:
    """Eine Adresse, die sich nicht zerlegen lässt, nennt "?" und hat keine Fehler-Adresse, nie ein Fehler."""
    assert host_of(BROKEN) == "?"
    assert fail_url({"url": BROKEN, "fail_suffix": "/fail"}) is None


@pytest.mark.parametrize(
    "value",
    [{**STATUS, "sent": "maybe"}, {**STATUS, "result": "lost"}, {**STATUS, "at": "gestern"}, {**STATUS, "at": 5}, "ok", None],
    ids=repr,
)
def test_a_damaged_status_is_dropped(value: Any) -> None:
    """Ein beschädigter gespeicherter Stand fällt weg, statt die Liste der Dienste scheitern zu lassen."""
    assert _clean_status(value) is None


def test_a_good_status_keeps_only_a_real_http_code() -> None:
    assert _clean_status(STATUS) == {**STATUS, "test": False}
    assert _clean_status({**STATUS, "code": True, "test": True}) == {**STATUS, "code": None, "test": True}


async def test_a_failing_selftest_never_stops_a_life_sign(hass: HomeAssistant, caplog: pytest.LogCaptureFixture) -> None:
    """Wirft der Selbsttest, gilt "keine Probleme": im Zweifel ein Lebenszeichen "in Ordnung", nie keines; das Protokoll zählt 0."""
    hc = _hc(hass)
    assert hc.failing() is False and hc.problem_count() == 0  # ohne Selbsttest
    hass.data[DATA_SELFTEST] = _Selftest(RuntimeError("broken"))
    assert hc.failing() is False
    assert hc.problem_count() == 0
    assert "could not read the self-test" in caplog.text
    hass.data[DATA_SELFTEST] = _Selftest([{"code": "ping_failed"}, {"code": "device_missing"}])
    assert hc.failing() is True and hc.problem_count() == 1


async def test_a_failing_status_update_never_stops_a_life_sign(hass: HomeAssistant, caplog: pytest.LogCaptureFixture) -> None:
    """Scheitert das Nachführen der Statusentitäten, steht es im Log und es geht weiter."""
    with patch.object(hcm, "async_dispatcher_send", side_effect=RuntimeError("broken")):
        _hc(hass)._changed()
    assert "could not update the status entities" in caplog.text


async def test_a_repeat_of_a_removed_service_stops(hass: HomeAssistant, caplog: pytest.LogCaptureFixture) -> None:
    """Gibt es den Dienst nicht mehr, plant die Wiederholung nichts; ein Fehler darin steht im Log und hält nichts auf."""
    hc = _hc(hass)
    hc._schedule_repeat(("entry", "gone", "/fail"))
    assert hc._repeats == {}
    with patch.object(hcm, "holds", side_effect=RuntimeError("broken")):
        hc._repeat(("entry", "gone", "/fail"))
    assert "repeated health check report failed" in caplog.text
