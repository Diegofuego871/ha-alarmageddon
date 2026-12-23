"""Seitenpanel: eigenes Panel (seit 2.0.0) oder eingebautes iframe-Panel, einmal pro HA, egal wie viele Anlagen."""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime
import gzip
import inspect
import logging
import mimetypes
import re
from pathlib import Path

from aiohttp import hdrs, web
from aiohttp.helpers import ETAG_ANY

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import KEY_HASS, HomeAssistantView, StaticPathConfig
from homeassistant.core import HomeAssistant

from . import custom_sounds, display_names, plans, sound_loop
from .const import (
    DATA_CARDS,
    DATA_CUSTOM_SOUNDS,
    DATA_PANEL,
    DATA_PANEL_LOCK,
    DATA_ICON,
    DATA_SOUNDS,
    ICON_URL_PATH,
    SOUNDS_URL_PATH,
    DATA_STATIC,
    PANEL_DIR,
    PANEL_ELEMENT,
    PANEL_ENTRY_FILE,
    PANEL_HTML_FILE,
    PANEL_ICON,
    PANEL_STATIC_URL_PATH,
    PANEL_TITLE,
    PANEL_URL_PATH,
    PANEL_VERSION,
)

_LOGGER = logging.getLogger(__name__)
PANEL_PAGE_URL = f"{PANEL_STATIC_URL_PATH}/{PANEL_HTML_FILE}?v={PANEL_VERSION}"
PANEL_MODULE_URL = f"{PANEL_STATIC_URL_PATH}/{PANEL_ENTRY_FILE}?v={PANEL_VERSION}"
CARD_URL = f"{PANEL_STATIC_URL_PATH}/card.js?v={PANEL_VERSION}"


# Dateien des Panels: nur einfache Namen mit diesen Endungen (nie ein Pfad)
_PANEL_FILE = re.compile(r"^[A-Za-z0-9_-]+\.(?:js|html)\Z")


class PanelFilesView(HomeAssistantView):
    """
    Liefert die Dateien des Panels mit "Cache-Control: no-cache" (seit 1.116.0): der Browser fragt bei jedem Laden nach und bekommt meist nur
    "nicht geändert" (ETag). Mit dem langen Cache der statischen Pfade von Home Assistant mischten sich nach einem Update ohne Neustart neue und
    alte Dateien unter derselben Versionsnummer: der Editor des Plans stand ohne sein Layout da (Meldung des Nutzers 2026-12-02). Ohne Anmeldung
    wie bisher (das iframe lädt ohne Token); die Dateien enthalten nichts Vertrauliches.
    """

    url = PANEL_STATIC_URL_PATH + "/{name}"
    name = "api:alarmageddon:panel_files"
    requires_auth = False

    def __init__(self, directory: Path) -> None:
        self._dir = directory
        # Gepackte Dateien im Speicher je Name: (mtime_ns, Grösse, gzip). Nie eine .gz-Datei im Ordner der Integration (ein Update ersetzt ihn)
        self._packed: dict[str, tuple[int, int, bytes]] = {}

    async def get(self, request: web.Request, name: str) -> web.StreamResponse:
        if not _PANEL_FILE.match(name):
            raise web.HTTPNotFound
        path = self._dir / name
        hass = request.app[KEY_HASS]
        if not await hass.async_add_executor_job(path.is_file):
            raise web.HTTPNotFound
        headers = {"Cache-Control": "no-cache", "Vary": "Accept-Encoding"}
        # Teilanfragen (Range) bedient web.FileResponse wie bisher: gepackt gäbe es nur die ganze Datei
        if hdrs.RANGE in request.headers or not _accepts_gzip(request.headers.get(hdrs.ACCEPT_ENCODING, "")):
            return web.FileResponse(path, headers=headers)
        # Komprimiert (Review 2026-12-14, PSHELL-4): die Dateien sind zusammen rund 2,75 MB, gepackt etwa 780 KB. Gepackt und gelesen wird im Executor.
        packed = await hass.async_add_executor_job(self._pack, name, path)
        if packed is None:
            raise web.HTTPNotFound
        mtime_ns, size, body = packed
        etag = f"{mtime_ns:x}-{size:x}-gz"  # eigene Kennung je Form: gepackt ist eine andere Darstellung als ungepackt
        modified = datetime.fromtimestamp(mtime_ns // 1_000_000_000, UTC)
        # Wie web.FileResponse: zuerst die Kennung, ohne sie das Datum
        if (wanted := request.if_none_match) is not None:
            unchanged = wanted == ETAG_ANY or any(tag.value == etag for tag in wanted)
        else:
            unchanged = (since := request.if_modified_since) is not None and modified <= since
        if unchanged:
            response = web.Response(status=304, headers=headers)
        else:
            response = web.Response(body=body, headers=headers, content_type=mimetypes.guess_type(name)[0] or "application/octet-stream")
            response.headers[hdrs.CONTENT_ENCODING] = "gzip"
        response.etag = etag
        response.last_modified = modified
        return response

    def _pack(self, name: str, path: Path) -> tuple[int, int, bytes] | None:
        """Im Executor: die Datei gepackt, neu gepackt nur, wenn sie sich geändert hat (Update ohne Neustart)."""
        try:
            stat = path.stat()
            cached = self._packed.get(name)
            if cached is not None and cached[:2] == (stat.st_mtime_ns, stat.st_size):
                return cached
            packed = (stat.st_mtime_ns, stat.st_size, gzip.compress(path.read_bytes(), compresslevel=6, mtime=0))
        except OSError:
            return None
        self._packed[name] = packed
        return packed


def _accepts_gzip(header: str) -> bool:
    """Nimmt der Browser gzip an? Die eigene Angabe zu gzip gilt vor "*", "q=0" heisst nein (RFC 9110)."""
    quality: dict[str, float] = {}
    for part in header.split(","):
        token, *params = (x.strip() for x in part.split(";"))
        value = 1.0
        for param in params:
            key, _, number = param.partition("=")
            if key.strip().lower() == "q":
                try:
                    value = float(number)
                except ValueError:
                    value = 0.0
        quality[token.lower()] = value
    for token in ("gzip", "x-gzip", "*"):
        if token in quality:
            return quality[token] > 0
    return False


async def async_register_panel(hass: HomeAssistant) -> None:
    """
    Panel, Töne, Plan und Symbol der Meldungen anmelden, einmal pro Lauf von HA. Seit 2.0.0 ein eigenes Panel, vor Home Assistant 2026.9 das
    eingebaute iframe-Panel (siehe _register).
    """
    # Beim Start lädt HA alle Anlagen zugleich: ohne Sperre registrieren zwei das Panel, und die zweite scheitert
    # mit "Overwriting panel alarmageddon" (die Anlage wäre dann nicht geladen)
    lock = hass.data.setdefault(DATA_PANEL_LOCK, asyncio.Lock())
    if hass.data.get(DATA_PANEL):
        # Liessen sich die eigenen Töne beim Start nicht lesen, versucht es jedes Laden einer Anlage noch einmal (Review LOG-24): sonst fehlten sie
        # bis zum Neustart. Unter derselben Sperre: ihre Adressen dürfen nie zweimal angemeldet werden
        async with lock:
            if hass.data.get(DATA_CUSTOM_SOUNDS) is None:
                await _load_custom_sounds(hass)
        return
    async with lock:
        if hass.data.get(DATA_PANEL):
            return
        await _register(hass)


async def _load_custom_sounds(hass: HomeAssistant) -> None:
    """Eigene Töne sind Zusatz (Review LOG-24): ohne sie spielt der Standardton, Panel und Plan laden trotzdem."""
    try:
        await custom_sounds.async_setup(hass)
    except Exception:  # noqa: BLE001 - ein Fehler hier hält nie das Panel auf
        _LOGGER.exception("The custom sounds could not be loaded; the alarm system and the panel run without them")


async def _register(hass: HomeAssistant) -> None:
    if not hass.data.get(DATA_STATIC):
        # Statische Pfade lassen sich nicht abmelden: nur einmal pro Lauf von HA
        panel_dir = Path(__file__).parent / PANEL_DIR
        hass.http.register_view(PanelFilesView(panel_dir))
        hass.data[DATA_STATIC] = True
    if not hass.data.get(DATA_SOUNDS):
        # Alarmtöne ohne Anmeldung: Medienplayer holen die Datei selbst und haben kein Token
        sounds_dir = Path(__file__).parent / "sounds"
        await hass.http.async_register_static_paths([StaticPathConfig(SOUNDS_URL_PATH, str(sounds_dir), True)])
        hass.data[DATA_SOUNDS] = True
    sound_loop.async_register(hass)
    await _load_custom_sounds(hass)
    # Der Plan der Übersicht (1.112.0): ein Fehler hier darf die Anlage und das Panel nie aufhalten
    try:
        await plans.async_setup(hass)
    except Exception:  # noqa: BLE001 - der Plan ist Zusatz
        _LOGGER.exception("The floor plan could not be loaded; the alarm system and the panel run without it")
    # Anzeigenamen (1.126.0): Plan und Einstellungen tragen je Sensor denselben Namen; Namen aus Plänen bis 1.125.0 werden übernommen
    try:
        await display_names.async_reconcile(hass)
    except Exception:  # noqa: BLE001 - nur Anzeige
        _LOGGER.exception("The display names could not be aligned with the floor plan")
    if not hass.data.get(DATA_ICON):
        # Das Symbol der Meldungen: Das Handy holt es ohne Token vom Pfad der Integration
        icon = Path(__file__).parent / "brand" / "icon.png"
        await hass.http.async_register_static_paths([StaticPathConfig(ICON_URL_PATH, str(icon), True)])
        hass.data[DATA_ICON] = True
    if handles_safe_area():
        # Seit 2.0.0 (Wunsch des Nutzers 2026-12-09, Mockup eigenes-panel-v1, Variante D): ein eigenes Panel, das bis an den unteren Rand
        # reicht. Ein iframe-Panel lässt Home Assistant seit 2026.8 absichtlich über dem Home-Balken enden (ha-panel-iframe); mit
        # handle_safe_area hält das Panel die Abstände selbst frei und zeichnet seinen Menüknopf selbst. embed_iframe: das Panel läuft wie
        # bisher in einem eigenen Dokument (eigene Stile, eigenes Scrollen); Home Assistant schreibt die Abstände dort hinein.
        await panel_custom.async_register_panel(
            hass,
            frontend_url_path=PANEL_URL_PATH,
            webcomponent_name=PANEL_ELEMENT,
            sidebar_title=PANEL_TITLE,
            sidebar_icon=PANEL_ICON,
            module_url=PANEL_MODULE_URL,
            embed_iframe=True,
            require_admin=True,
            handle_safe_area=True,
        )
    else:
        # Home Assistant vor 2026.9 kennt handle_safe_area nicht: eingebautes iframe-Panel wie bis 1.189.x (Kopf und Abstände von Home Assistant)
        frontend.async_register_built_in_panel(
            hass,
            component_name="iframe",
            sidebar_title=PANEL_TITLE,
            sidebar_icon=PANEL_ICON,
            frontend_url_path=PANEL_URL_PATH,
            config={"url": PANEL_PAGE_URL},
            require_admin=True,
        )
    hass.data[DATA_PANEL] = True
    _register_cards(hass)


def _register_cards(hass: HomeAssistant) -> None:
    """
    Dashboard-Karten (1.34.0): ein Modul für die Oberfläche von HA, das "Bedienteil" und "Status" als Karten anmeldet. Zusatz zur Anlage:
    scheitert es, steht es im Log, Alarm und Panel laufen weiter.
    """
    if hass.data.get(DATA_CARDS):
        return
    try:
        frontend.add_extra_js_url(hass, CARD_URL)
        hass.data[DATA_CARDS] = True
    except Exception:  # noqa: BLE001 - die Karten sind Zusatz
        _LOGGER.exception("The dashboard cards could not be registered; the alarm system and the panel run without them")


def handles_safe_area() -> bool:
    """Kennt diese Version von Home Assistant eigene Panels, die die Abstände selbst freihalten (ab 2026.9)? Im Zweifel nein: dann iframe-Panel."""
    try:
        return "handle_safe_area" in inspect.signature(panel_custom.async_register_panel).parameters
    except (TypeError, ValueError):
        return False


def async_remove_panel(hass: HomeAssistant) -> None:
    if hass.data.pop(DATA_PANEL, None):
        frontend.async_remove_panel(hass, PANEL_URL_PATH)
