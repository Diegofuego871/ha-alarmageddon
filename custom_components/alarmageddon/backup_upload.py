"""
Backup-Datei in Teilen hochladen (1.113.0).

Home Assistant nimmt über den WebSocket höchstens 4 MiB je Nachricht an. Eine Backup-Datei mit eigenen Tönen und Planbildern ist oft
grösser, darum schickt das Panel sie in Teilen. Der Server setzt sie zusammen, liest sie einmal als JSON und hält das Ergebnis kurz
im Speicher; "restore_backup" mit der Kennung des Uploads prüft und stellt wieder her, genau wie "import".

Grenzen: nur Administratoren (die Befehle tragen `require_admin`), ein Upload gehört dem Benutzer, der ihn begonnen hat, Gesamtgrösse
`BACKUP_UPLOAD_MAX_BYTES`, Teile höchstens `BACKUP_UPLOAD_CHUNK_MAX` Zeichen in lückenloser Reihenfolge, höchstens
`BACKUP_UPLOAD_MAX_ACTIVE` Uploads zugleich, Verfall nach `BACKUP_UPLOAD_TTL` Sekunden. Nie auf der Platte, nie im Log (kein Inhalt,
keine Grösse eines Teils), keine Fehlermeldung mit Inhalt der Datei.
"""

from __future__ import annotations

import functools
import json
import secrets
from typing import Any

from homeassistant.const import EVENT_HOMEASSISTANT_STOP
from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, callback
from homeassistant.helpers.event import async_call_later

from .const import BACKUP_UPLOAD_CHUNK_MAX, BACKUP_UPLOAD_MAX_ACTIVE, BACKUP_UPLOAD_MAX_BYTES, BACKUP_UPLOAD_TTL, DATA_BACKUP_UPLOADS


class UploadError(Exception):
    """Der Code ist die Fehlerkennung für das Panel; nie Inhalt der Datei."""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


class _Upload:
    def __init__(self, user: str | None, size: int) -> None:
        self.user = user
        self.size = size  # angekündigte Grösse in Bytes
        self.parts: list[str] = []
        self.bytes = 0
        self.data: dict[str, Any] | None = None  # nach "finish": die gelesene Datei
        self.cancel: CALLBACK_TYPE | None = None


def _uploads(hass: HomeAssistant) -> dict[str, _Upload]:
    uploads = hass.data.get(DATA_BACKUP_UPLOADS)
    if uploads is None:
        uploads = hass.data[DATA_BACKUP_UPLOADS] = {}

        @callback
        def _on_stop(_event: Event) -> None:
            # Beim Beenden von Home Assistant keine Zeitgeber zurücklassen
            clear(hass)

        hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STOP, _on_stop)
    return uploads


def _drop(hass: HomeAssistant, upload_id: str) -> None:
    item = _uploads(hass).pop(upload_id, None)
    if item is not None and item.cancel is not None:
        item.cancel()
        item.cancel = None


def _touch(hass: HomeAssistant, upload_id: str, item: _Upload) -> None:
    """Der Verfall zählt ab dem letzten Zugriff."""
    if item.cancel is not None:
        item.cancel()

    @callback
    def _expire(_now: Any) -> None:
        item.cancel = None
        _drop(hass, upload_id)

    item.cancel = async_call_later(hass, BACKUP_UPLOAD_TTL, _expire)


def _get(hass: HomeAssistant, upload_id: str, user: str | None) -> _Upload:
    item = _uploads(hass).get(upload_id)
    # Ein fremder Upload sieht aus wie ein unbekannter: nie verraten, was es gibt
    if item is None or item.user != user:
        raise UploadError("not_found")
    return item


@callback
def start(hass: HomeAssistant, user: str | None, size: int) -> str:
    if size < 1 or size > BACKUP_UPLOAD_MAX_BYTES:
        raise UploadError("too_large")
    uploads = _uploads(hass)
    if len(uploads) >= BACKUP_UPLOAD_MAX_ACTIVE:
        raise UploadError("busy")
    upload_id = secrets.token_hex(16)
    item = uploads[upload_id] = _Upload(user, size)
    _touch(hass, upload_id, item)
    return upload_id


@callback
def add_chunk(hass: HomeAssistant, user: str | None, upload_id: str, index: int, data: str) -> int:
    """Hängt Teil `index` an (lückenlos ab 0). Gibt die bisher empfangenen Bytes zurück."""
    item = _get(hass, upload_id, user)
    if item.data is not None or index != len(item.parts):
        raise UploadError("out_of_order")
    if len(data) > BACKUP_UPLOAD_CHUNK_MAX:
        raise UploadError("chunk_too_large")
    size = len(data.encode("utf-8"))
    if item.bytes + size > min(item.size, BACKUP_UPLOAD_MAX_BYTES):
        # mehr als angekündigt: der Upload ist unbrauchbar und fällt weg
        _drop(hass, upload_id)
        raise UploadError("too_large")
    item.parts.append(data)
    item.bytes += size
    _touch(hass, upload_id, item)
    return item.bytes


def _no_constant(_name: str) -> Any:
    """
    NaN und Infinity kennt JSON nicht (Review 2026-12-14, FILES-4): die Bibliothek von Python nimmt sie an, die Prüfung des Backups warf danach
    einen Serverfehler statt "ungültig". Exporte von Home Assistant und vom Panel enthalten sie nie.
    """
    raise ValueError("not JSON")


async def async_finish(hass: HomeAssistant, user: str | None, upload_id: str) -> None:
    """Setzt die Teile zusammen und liest die Datei einmal (im Executor: bis 64 MiB dürfen den Event-Loop nicht anhalten)."""
    item = _get(hass, upload_id, user)
    if item.data is not None:
        return
    if item.bytes != item.size:
        raise UploadError("incomplete")
    text = "".join(item.parts)
    item.parts = []
    try:
        data = await hass.async_add_executor_job(functools.partial(json.loads, text, parse_constant=_no_constant))
    except (ValueError, RecursionError):
        _drop(hass, upload_id)
        raise UploadError("invalid") from None
    finally:
        del text
    if not isinstance(data, dict) or _uploads(hass).get(upload_id) is not item:
        _drop(hass, upload_id)
        raise UploadError("invalid")
    item.data = data
    _touch(hass, upload_id, item)


@callback
def get_data(hass: HomeAssistant, user: str | None, upload_id: str) -> dict[str, Any]:
    item = _get(hass, upload_id, user)
    if item.data is None:
        raise UploadError("incomplete")
    _touch(hass, upload_id, item)
    return item.data


@callback
def cancel(hass: HomeAssistant, user: str | None, upload_id: str) -> None:
    _get(hass, upload_id, user)
    _drop(hass, upload_id)


@callback
def discard(hass: HomeAssistant, upload_id: str) -> None:
    _drop(hass, upload_id)


@callback
def clear(hass: HomeAssistant) -> None:
    for upload_id in list(_uploads(hass)):
        _drop(hass, upload_id)
