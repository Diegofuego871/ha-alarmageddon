"""Backup 1.113.0: Wiederherstellen per Kennung (`restore_backup`) und Backup-Datei in Teilen hochladen (grösser als 4 MiB je Nachricht)."""

from __future__ import annotations

import json
from datetime import timedelta

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import async_fire_time_changed

from custom_components.alarmageddon import backup_upload
from custom_components.alarmageddon.const import BACKUP_UPLOAD_CHUNK_MAX, BACKUP_UPLOAD_MAX_ACTIVE, BACKUP_UPLOAD_MAX_BYTES, BACKUP_UPLOAD_TTL, DATA_BACKUP_UPLOADS

from .conftest import setup_alarm

_id = iter(range(1, 100000))


async def _ws(client, **msg):
    await client.send_json({"id": next(_id), **msg})
    return await client.receive_json()


async def _upload(client, text: str, size: int | None = None, step: int = 50) -> str:
    started = await _ws(client, type="alarmageddon/backup_upload_start", size=size if size is not None else len(text.encode()))
    assert started["success"], started
    upload_id = started["result"]["upload_id"]
    for i, start in enumerate(range(0, len(text), step)):
        sent = await _ws(client, type="alarmageddon/backup_upload_chunk", upload_id=upload_id, index=i, data=text[start:start + step])
        assert sent["success"], sent
    return upload_id


async def _export(client) -> dict:
    result = await _ws(client, type="alarmageddon/export")
    assert result["success"]
    return result["result"]


async def test_restore_backup_by_id_matches_import(hass: HomeAssistant, hass_ws_client) -> None:
    """Das gespeicherte Backup per Kennung ergibt dieselbe Vorschau und dasselbe Wiederherstellen wie der Inhalt über "import"."""
    entry = await setup_alarm(hass, "Haus")
    client = await hass_ws_client(hass)
    created = await _ws(client, type="alarmageddon/backup_create", name="eins")
    backup_id = created["result"]["created"]["id"]
    content = (await _ws(client, type="alarmageddon/backup_get", backup_id=backup_id))["result"]
    via_import = await _ws(client, type="alarmageddon/import", data=content, dry_run=True)
    via_id = await _ws(client, type="alarmageddon/restore_backup", backup_id=backup_id, dry_run=True)
    assert via_id["success"] and via_id["result"] == via_import["result"]
    restored = await _ws(client, type="alarmageddon/restore_backup", backup_id=backup_id)
    assert restored["success"], restored
    await hass.async_block_till_done()
    assert hass.config_entries.async_get_entry(entry.entry_id) is not None


async def test_restore_backup_unknown_id_and_both_sources(hass: HomeAssistant, hass_ws_client) -> None:
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    unknown = await _ws(client, type="alarmageddon/restore_backup", backup_id="gibt-es-nicht")
    assert not unknown["success"] and unknown["error"]["code"] == "not_found"
    none = await _ws(client, type="alarmageddon/restore_backup")
    assert not none["success"] and none["error"]["code"] == "invalid_format"
    both = await _ws(client, type="alarmageddon/restore_backup", backup_id="a", upload_id="b")
    assert not both["success"]


async def test_upload_in_chunks_equals_import(hass: HomeAssistant, hass_ws_client) -> None:
    """Die in Teilen hochgeladene Datei liefert dieselbe Vorschau wie "import", und Anwenden verbraucht den Upload."""
    await setup_alarm(hass, "Haus")
    client = await hass_ws_client(hass)
    data = await _export(client)
    text = json.dumps(data, ensure_ascii=False)
    upload_id = await _upload(client, text)
    assert (await _ws(client, type="alarmageddon/backup_upload_finish", upload_id=upload_id))["success"]
    preview = await _ws(client, type="alarmageddon/restore_backup", upload_id=upload_id, dry_run=True)
    direct = await _ws(client, type="alarmageddon/import", data=data, dry_run=True)
    assert preview["success"] and preview["result"] == direct["result"]
    # Die Vorschau lässt den Upload stehen, das Wiederherstellen verbraucht ihn
    assert (await _ws(client, type="alarmageddon/restore_backup", upload_id=upload_id))["success"]
    assert hass.data[DATA_BACKUP_UPLOADS] == {}
    again = await _ws(client, type="alarmageddon/restore_backup", upload_id=upload_id, dry_run=True)
    assert not again["success"] and again["error"]["code"] == "not_found"


async def test_upload_larger_than_one_message(hass: HomeAssistant, hass_ws_client) -> None:
    """Eine Datei über 4 MiB (Grenze einer Nachricht von Home Assistant) kommt in Teilen an."""
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    data = await _export(client)
    data["padding"] = "x" * (5 * 1024 * 1024)  # unbekannter Schlüssel: validate ignoriert ihn, der Upload muss ihn tragen
    text = json.dumps(data)
    assert len(text) > 4 * 1024 * 1024
    upload_id = await _upload(client, text, step=BACKUP_UPLOAD_CHUNK_MAX)
    assert (await _ws(client, type="alarmageddon/backup_upload_finish", upload_id=upload_id))["success"]
    assert (await _ws(client, type="alarmageddon/restore_backup", upload_id=upload_id, dry_run=True))["success"]


async def test_upload_rejects_wrong_order_missing_parts_and_bad_json(hass: HomeAssistant, hass_ws_client) -> None:
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    started = await _ws(client, type="alarmageddon/backup_upload_start", size=4)
    upload_id = started["result"]["upload_id"]
    skipped = await _ws(client, type="alarmageddon/backup_upload_chunk", upload_id=upload_id, index=1, data="{}")
    assert not skipped["success"] and skipped["error"]["code"] == "out_of_order"
    early = await _ws(client, type="alarmageddon/backup_upload_finish", upload_id=upload_id)
    assert not early["success"] and early["error"]["code"] == "incomplete"
    first = await _ws(client, type="alarmageddon/backup_upload_chunk", upload_id=upload_id, index=0, data="{}")
    assert first["success"]
    repeated = await _ws(client, type="alarmageddon/backup_upload_chunk", upload_id=upload_id, index=0, data="{}")
    assert not repeated["success"] and repeated["error"]["code"] == "out_of_order"
    still_short = await _ws(client, type="alarmageddon/backup_upload_finish", upload_id=upload_id)
    assert not still_short["success"] and still_short["error"]["code"] == "incomplete"
    await _ws(client, type="alarmageddon/backup_upload_cancel", upload_id=upload_id)
    # Kein JSON: abgelehnt, der Upload fällt weg
    bad = await _upload(client, "kein json!")
    refused = await _ws(client, type="alarmageddon/backup_upload_finish", upload_id=bad)
    assert not refused["success"] and refused["error"]["code"] == "invalid"
    assert hass.data[DATA_BACKUP_UPLOADS] == {}
    # JSON, aber keine Datei (Liste)
    listing = await _upload(client, "[1, 2]")
    refused = await _ws(client, type="alarmageddon/backup_upload_finish", upload_id=listing)
    assert not refused["success"] and refused["error"]["code"] == "invalid"


@pytest.mark.parametrize("constant", ["NaN", "Infinity", "-Infinity"])
async def test_upload_rejects_numbers_json_does_not_know(hass: HomeAssistant, hass_ws_client, constant: str) -> None:
    """
    NaN und Infinity kennt JSON nicht; die Bibliothek von Python nahm sie an, die Prüfung des Backups warf danach einen Serverfehler statt
    "ungültig" (Review 2026-12-14, FILES-4). Exporte von Home Assistant und vom Panel enthalten sie nie.
    """
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    text = '{"format": "alarmageddon", "version": 1, "settings": {"notify": {"battery_threshold": %s}}}' % constant
    refused = await _ws(client, type="alarmageddon/backup_upload_finish", upload_id=await _upload(client, text))
    assert not refused["success"] and refused["error"]["code"] == "invalid"
    assert hass.data[DATA_BACKUP_UPLOADS] == {}


async def test_upload_size_limits(hass: HomeAssistant, hass_ws_client) -> None:
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    too_big = await _ws(client, type="alarmageddon/backup_upload_start", size=BACKUP_UPLOAD_MAX_BYTES + 1)
    assert not too_big["success"] and too_big["error"]["code"] == "too_large"
    started = await _ws(client, type="alarmageddon/backup_upload_start", size=3)
    upload_id = started["result"]["upload_id"]
    over = await _ws(client, type="alarmageddon/backup_upload_chunk", upload_id=upload_id, index=0, data="{}  ")
    assert not over["success"] and over["error"]["code"] == "too_large"
    # Mehr als angekündigt: der Upload ist weg
    gone = await _ws(client, type="alarmageddon/backup_upload_chunk", upload_id=upload_id, index=0, data="{}")
    assert not gone["success"] and gone["error"]["code"] == "not_found"
    big = await _ws(client, type="alarmageddon/backup_upload_start", size=BACKUP_UPLOAD_CHUNK_MAX * 3)
    chunk = await _ws(client, type="alarmageddon/backup_upload_chunk", upload_id=big["result"]["upload_id"], index=0, data="x" * (BACKUP_UPLOAD_CHUNK_MAX + 1))
    assert not chunk["success"] and chunk["error"]["code"] == "chunk_too_large"


async def test_upload_active_limit(hass: HomeAssistant, hass_ws_client) -> None:
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    ids = []
    for _ in range(BACKUP_UPLOAD_MAX_ACTIVE):
        ids.append((await _ws(client, type="alarmageddon/backup_upload_start", size=10))["result"]["upload_id"])
    busy = await _ws(client, type="alarmageddon/backup_upload_start", size=10)
    assert not busy["success"] and busy["error"]["code"] == "busy"
    assert (await _ws(client, type="alarmageddon/backup_upload_cancel", upload_id=ids[0]))["success"]
    assert (await _ws(client, type="alarmageddon/backup_upload_start", size=10))["success"]


async def test_upload_expires(hass: HomeAssistant, hass_ws_client, freezer) -> None:
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    started = await _ws(client, type="alarmageddon/backup_upload_start", size=10)
    upload_id = started["result"]["upload_id"]
    freezer.tick(timedelta(seconds=BACKUP_UPLOAD_TTL + 1))
    async_fire_time_changed(hass, dt_util.utcnow())
    await hass.async_block_till_done()
    assert hass.data[DATA_BACKUP_UPLOADS] == {}
    late = await _ws(client, type="alarmageddon/backup_upload_chunk", upload_id=upload_id, index=0, data="{}")
    assert not late["success"] and late["error"]["code"] == "not_found"


async def test_upload_belongs_to_its_user(hass: HomeAssistant, hass_ws_client, hass_admin_user) -> None:
    """Ein Upload eines anderen Administrators ist nicht zu sehen und nicht zu benutzen."""
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    upload_id = await _upload(client, "{}")
    assert (await _ws(client, type="alarmageddon/backup_upload_finish", upload_id=upload_id))["success"]
    other = backup_upload._uploads(hass)[upload_id]
    other.user = "jemand-anderes"
    for msg in (
        {"type": "alarmageddon/backup_upload_chunk", "upload_id": upload_id, "index": 0, "data": "{}"},
        {"type": "alarmageddon/backup_upload_finish", "upload_id": upload_id},
        {"type": "alarmageddon/backup_upload_cancel", "upload_id": upload_id},
        {"type": "alarmageddon/restore_backup", "upload_id": upload_id, "dry_run": True},
    ):
        denied = await _ws(client, **msg)
        assert not denied["success"] and denied["error"]["code"] == "not_found", msg
    assert upload_id in hass.data[DATA_BACKUP_UPLOADS]


@pytest.mark.parametrize("secret", ["0000"])
async def test_upload_errors_never_contain_content(hass: HomeAssistant, hass_ws_client, secret: str, caplog) -> None:
    """Weder die Antwort noch das Log nennen den Inhalt der Datei."""
    await setup_alarm(hass)
    client = await hass_ws_client(hass)
    upload_id = await _upload(client, f'{{"geheim": "{secret}"')  # unvollständiges JSON
    refused = await _ws(client, type="alarmageddon/backup_upload_finish", upload_id=upload_id)
    assert not refused["success"]
    # Das Debug-Log von Home Assistant zeigt die Nachrichten selbst; geprüft werden nur die Zeilen der Integration
    ours = "\n".join(r.getMessage() for r in caplog.records if r.name.startswith("custom_components.alarmageddon"))
    assert secret not in json.dumps(refused) and "geheim" not in ours and secret not in ours


async def test_finish_does_not_block_event_loop(hass: HomeAssistant) -> None:
    """Das Lesen der Datei läuft im Executor, nie im Event-Loop."""
    import inspect

    source = inspect.getsource(backup_upload.async_finish)
    assert "async_add_executor_job(functools.partial(json.loads" in source
