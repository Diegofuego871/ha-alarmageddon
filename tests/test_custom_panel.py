"""Eigenes Panel mit handle_safe_area (seit 2.0.0, Wunsch des Nutzers 2026-12-09, Mockup eigenes-panel-v1, Variante D)."""

from __future__ import annotations

from typing import Any

import pytest
from homeassistant.core import HomeAssistant

from custom_components.alarmageddon import panel as panel_mod
from custom_components.alarmageddon.const import PANEL_ELEMENT, PANEL_URL_PATH, PANEL_VERSION

from .conftest import setup_alarm


def _fake_register(calls: list[dict[str, Any]], with_safe_area: bool):
    """Nachbau von panel_custom.async_register_panel mit oder ohne handle_safe_area (wie vor und ab Home Assistant 2026.9)."""
    if with_safe_area:

        async def register(hass, frontend_url_path, webcomponent_name, sidebar_title=None, sidebar_icon=None, js_url=None,
                           module_url=None, embed_iframe=False, trust_external=False, config=None, require_admin=False,
                           config_panel_domain=None, handle_safe_area=False):
            calls.append(dict(frontend_url_path=frontend_url_path, webcomponent_name=webcomponent_name, sidebar_title=sidebar_title,
                              sidebar_icon=sidebar_icon, module_url=module_url, embed_iframe=embed_iframe, trust_external=trust_external,
                              require_admin=require_admin, handle_safe_area=handle_safe_area))

    else:

        async def register(hass, frontend_url_path, webcomponent_name, sidebar_title=None, sidebar_icon=None, js_url=None,
                           module_url=None, embed_iframe=False, trust_external=False, config=None, require_admin=False,
                           config_panel_domain=None):
            calls.append({"old": True})

    return register


async def test_custom_panel_where_home_assistant_handles_the_safe_area(hass: HomeAssistant, monkeypatch) -> None:
    """Ab Home Assistant 2026.9: eigenes Panel, nur für Administratoren, im eigenen iframe, die Abstände hält das Panel selbst frei."""
    calls: list[dict[str, Any]] = []
    monkeypatch.setattr(panel_mod.panel_custom, "async_register_panel", _fake_register(calls, True))
    await setup_alarm(hass)
    assert len(calls) == 1
    call = calls[0]
    assert call["frontend_url_path"] == PANEL_URL_PATH
    assert call["webcomponent_name"] == PANEL_ELEMENT
    assert call["require_admin"] is True
    assert call["embed_iframe"] is True
    assert call["handle_safe_area"] is True
    assert call["trust_external"] is False
    # Das Modul trägt die Version des Panels: nach einem Update nie eine alte Datei aus dem Zwischenspeicher
    assert call["module_url"] == f"/alarmageddon_panel/entry.js?v={PANEL_VERSION}"
    # Das iframe-Panel wird dann nicht angemeldet
    assert PANEL_URL_PATH not in hass.data.get("frontend_panels", {})


async def test_iframe_panel_on_older_home_assistant(hass: HomeAssistant, monkeypatch) -> None:
    """Vor Home Assistant 2026.9 (kein handle_safe_area): eingebautes iframe-Panel wie bis 1.189.x, nichts geht kaputt."""
    calls: list[dict[str, Any]] = []
    monkeypatch.setattr(panel_mod.panel_custom, "async_register_panel", _fake_register(calls, False))
    await setup_alarm(hass)
    assert calls == []
    panel = hass.data["frontend_panels"][PANEL_URL_PATH]
    assert panel.component_name == "iframe"
    assert panel.require_admin
    assert panel.config["url"].startswith("/alarmageddon_panel/panel.html?v=")


def test_unknown_signature_means_iframe_panel(monkeypatch) -> None:
    """Lässt sich die Schnittstelle nicht lesen, gilt das iframe-Panel (im Zweifel nie ein Panel, das Home Assistant nicht versteht)."""

    class Broken:
        @property
        def __signature__(self):
            raise ValueError("no signature")

        def __call__(self, *args, **kwargs):
            return None

    monkeypatch.setattr(panel_mod.panel_custom, "async_register_panel", Broken())
    assert panel_mod.handles_safe_area() is False


@pytest.mark.parametrize("name", ["entry.js", "panel.html", "alarmageddon-panel.js", "strings-es.js", "strings-fr.js", "strings-it.js", "strings-ru.js"])
async def test_panel_entry_is_served(hass: HomeAssistant, hass_client, name: str) -> None:
    """Das Modul des eigenen Panels kommt wie jede Datei des Panels ohne Anmeldung und ohne langen Zwischenspeicher."""
    await setup_alarm(hass)
    client = await hass_client()
    resp = await client.get(f"/alarmageddon_panel/{name}?v={PANEL_VERSION}")
    assert resp.status == 200
    assert resp.headers.get("Cache-Control") == "no-cache"
