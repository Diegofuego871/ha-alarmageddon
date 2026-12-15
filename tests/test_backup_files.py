"""
Je Backup eine eigene Datei (Entscheid des Nutzers 2026-12-05): bis 1.149.0 lagen alle Backups samt Protokoll, Tönen und Planbildern in einer Ablage,
die bei jedem Erstellen, Löschen und Lesen ganz geladen und geschrieben wurde. Jetzt berührt jede Handlung nur die eigene Datei; gemeinsame Dateien
(Töne, Planbilder) liegen einmal da; ein kleines Verzeichnis trägt die Liste und baut sich aus den Dateien neu auf; der Bestand wird einmal
umgestellt, ohne je ein Backup zu verlieren.
"""

from __future__ import annotations

import copy
import hashlib
import logging
import os
from typing import Any

from homeassistant.core import HomeAssistant
import pytest

from custom_components import alarmageddon as integration
from custom_components.alarmageddon import backup
from custom_components.alarmageddon.const import BACKUPS_STORE_KEY, DATA_CUSTOM_SOUNDS, DOMAIN

from .conftest import REAL_BACKUP_NAMES, REAL_BACKUP_STAT, setup_alarm
from .test_custom_sounds import make_wav, upload

FILE = "alarmageddon.backup."
BLOB = "alarmageddon.backup_blob."


def _files(hass_storage) -> list[str]:
    return sorted(k[len(FILE):] for k in hass_storage if k.startswith(FILE))


def _blobs(hass_storage) -> list[str]:
    return sorted(k[len(BLOB):] for k in hass_storage if k.startswith(BLOB))


def _no_size(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Die Liste ohne die Grösse (1.151.0): die Prüfungen der Umstellung vergleichen nur, welche Backups in welcher Reihenfolge dastehen."""
    return [{k: v for k, v in row.items() if k != "size"} for row in rows]


def _objects(hass_storage) -> dict[str, int]:
    """Welche Ablage wurde geschrieben? Jedes Schreiben legt im nachgebauten Speicher ein neues Objekt an."""
    return {key: id(value) for key, value in hass_storage.items() if key.startswith((FILE, BLOB))}


@pytest.fixture
def reads(monkeypatch) -> list[str]:
    """Die Kennungen der Backups, deren Inhalt gelesen wird."""
    seen: list[str] = []
    real = backup._read

    async def read(hass_, backup_id):
        seen.append(backup_id)
        return await real(hass_, backup_id)

    monkeypatch.setattr(backup, "_read", read)
    return seen


# ----- Jede Handlung berührt nur die eigene Datei -----


async def test_creating_reading_and_deleting_touch_only_the_own_file(hass: HomeAssistant, hass_storage, reads) -> None:
    await setup_alarm(hass)
    one = await backup.async_create_backup(hass, "1", "eins")
    two = await backup.async_create_backup(hass, "1", "zwei")
    assert _files(hass_storage) == sorted([one["id"], two["id"]]) and BACKUPS_STORE_KEY not in hass_storage
    stored = hass_storage[f"{FILE}{one['id']}"]["data"]
    assert set(stored) == {"id", "name", "created", "auto", "data"} and stored["name"] == "eins" and stored["data"]["format"] == "alarmageddon"
    before = _objects(hass_storage)
    three = await backup.async_create_backup(hass, "1", "drei")
    after = _objects(hass_storage)
    assert {k for k in after if after[k] != before.get(k)} == {f"{FILE}{three['id']}"}, "nur die neue Datei geschrieben"
    assert reads == [], "Erstellen und Auflisten lesen keinen Inhalt"
    assert [b["name"] for b in await backup.async_list_backups(hass)] == ["drei", "zwei", "eins"] and reads == []
    assert (await backup.async_get_backup(hass, two["id"]))["systems"][0]["title"] == "Haus"
    assert reads == [two["id"]], "Lesen liest nur die eigene Datei"
    reads.clear()
    before = _objects(hass_storage)
    assert await backup.async_delete_backup(hass, two["id"])
    after = _objects(hass_storage)
    assert set(before) - set(after) == {f"{FILE}{two['id']}"} and all(after[k] == before[k] for k in after), "nur die eigene Datei entfernt, keine andere geschrieben"
    assert reads == []
    assert [b["name"] for b in await backup.async_list_backups(hass)] == ["drei", "eins"]
    assert await backup.async_get_backup(hass, two["id"]) is None and not await backup.async_delete_backup(hass, two["id"])


async def test_an_automatic_backup_reads_only_the_newest_automatic_one(hass: HomeAssistant, hass_storage, reads) -> None:
    entry = await setup_alarm(hass)
    await backup.async_create_backup(hass, "1", "von Hand")
    first = await backup.async_create_backup(hass, "1", "", auto=True)
    hass.config_entries.async_update_entry(entry, options={**entry.options, "entry_delay": 41})
    await hass.async_block_till_done()
    second = await backup.async_create_backup(hass, "1", "", auto=True)
    assert reads == [first["id"]]
    reads.clear()
    assert await backup.async_create_backup(hass, "1", "", auto=True) is None
    assert reads == [second["id"]], "verglichen wird mit dem neuesten automatischen, kein anderes wird gelesen"


async def test_backups_dropped_by_the_limits_lose_their_file(hass: HomeAssistant, hass_storage) -> None:
    from custom_components.alarmageddon.const import MAX_BACKUPS

    await setup_alarm(hass)
    created = [await backup.async_create_backup(hass, "1", f"Nummer {i}") for i in range(MAX_BACKUPS + 2)]
    listed = await backup.async_list_backups(hass)
    assert len(listed) == MAX_BACKUPS and _files(hass_storage) == sorted(b["id"] for b in listed)
    assert created[0]["id"] not in _files(hass_storage) and created[1]["id"] not in _files(hass_storage)


async def test_a_shared_file_is_written_once_and_goes_with_its_last_backup(hass: HomeAssistant, hass_client, hass_storage) -> None:
    await setup_alarm(hass)
    await upload(await hass_client(), "Haus", make_wav(1.0))
    one = await backup.async_create_backup(hass, "1", "eins")
    (digest,) = _blobs(hass_storage)
    written = id(hass_storage[f"{BLOB}{digest}"])
    two = await backup.async_create_backup(hass, "1", "zwei")
    assert _blobs(hass_storage) == [digest] and id(hass_storage[f"{BLOB}{digest}"]) == written, "nicht noch einmal geschrieben"
    wav = hass_storage[f"{BLOB}{digest}"]["data"]["data"]
    assert hashlib.sha256(wav.encode()).hexdigest() == digest
    for item in (one, two):
        assert (await backup.async_get_backup(hass, item["id"]))["settings"]["custom_sounds"][0]["wav"] == wav
        assert "wav" not in hass_storage[f"{FILE}{item['id']}"]["data"]["data"]["settings"]["custom_sounds"][0], "der gelesene Inhalt bleibt unberührt"
    await backup.async_delete_backup(hass, one["id"])
    assert _blobs(hass_storage) == [digest]
    await backup.async_delete_backup(hass, two["id"])
    assert _blobs(hass_storage) == []


async def test_a_missing_sound_file_never_stops_a_backup(hass: HomeAssistant, hass_client, caplog) -> None:
    """Fehlt die Datei eines eigenen Tons (von Hand gelöscht, Review 2026-12-14, FILES-3), entsteht das Backup ohne ihn; die übrigen sind dabei."""
    await setup_alarm(hass)
    client = await hass_client()
    await upload(client, "Weg", make_wav(1.0))
    await upload(client, "Da", make_wav(0.5))
    registry = hass.data[DATA_CUSTOM_SOUNDS]
    gone = next(key for key, item in registry.items.items() if item["name"] == "Weg")
    registry.path(gone).unlink()
    created = await backup.async_create_backup(hass, "1", "ohne Ton")
    assert created is not None
    sounds = (await backup.async_get_backup(hass, created["id"]))["settings"]["custom_sounds"]
    assert [s["name"] for s in sounds] == ["Da"]
    assert gone in caplog.text and "missing" in caplog.text
    assert [s["name"] for s in (await backup.async_export(hass, "1"))["settings"]["custom_sounds"]] == ["Da"]


# ----- Das Verzeichnis -----


@pytest.mark.parametrize("damage", ["missing", "garbage", "previous_layout", "wrong_rows", "foreign_row"])
async def test_the_index_is_rebuilt_from_the_files(hass: HomeAssistant, hass_storage, damage: str) -> None:
    await setup_alarm(hass)
    await backup.async_create_backup(hass, "1", "eins")
    await backup.async_create_backup(hass, "1", "", auto=True)
    await backup.async_create_backup(hass, "1", "drei")
    expected = await backup.async_list_backups(hass)
    index = hass_storage[backup.INDEX_STORE_KEY]
    assert index["data"]["layout"] == backup.INDEX_LAYOUT and [set(r) for r in index["data"]["backups"]] == [{"id", "name", "created", "auto", "systems", "blobs", "sig"}] * 3
    if damage == "missing":
        hass_storage.pop(backup.INDEX_STORE_KEY)
    elif damage == "garbage":
        index["data"] = {"layout": backup.INDEX_LAYOUT, "backups": "kaputt", "broken": 5}
    elif damage == "previous_layout":
        index["data"] = {"signature": [1, 2], "backups": [{"id": "abc", "name": "alt"}]}
    elif damage == "wrong_rows":
        index["data"]["backups"] = [{**row, "sig": [1, 1], "name": "gefälscht"} for row in index["data"]["backups"]][:2]
    else:
        index["data"]["backups"].append({"id": "0123456789ab", "name": "gibt es nicht", "created": "2026-01-01T00:00:00+00:00", "auto": False, "systems": [], "blobs": [], "sig": [1, 1]})
    assert await backup.async_list_backups(hass) == expected
    assert [set(r) for r in await backup.async_list_backups(hass)] == [{"id", "name", "created", "auto", "systems", "size"}] * 3, "Prüfsummen und Zeitstempel bleiben im Verzeichnis"
    assert hass_storage[backup.INDEX_STORE_KEY]["data"]["layout"] == backup.INDEX_LAYOUT


async def test_a_file_changed_behind_the_index_is_read_again(hass: HomeAssistant, hass_storage, reads) -> None:
    """Absturz zwischen Datei und Verzeichnis: die Datei ist neuer als ihre Zeile; nur sie wird neu gelesen."""
    await setup_alarm(hass)
    one = await backup.async_create_backup(hass, "1", "eins")
    two = await backup.async_create_backup(hass, "1", "zwei")
    hass_storage[f"{FILE}{one['id']}"]["data"]["name"] = "umbenannt"
    assert {b["id"]: b["name"] for b in await backup.async_list_backups(hass)} == {one["id"]: "umbenannt", two["id"]: "zwei"}
    assert reads == [one["id"]]
    await backup.async_list_backups(hass)
    assert reads == [one["id"]], "danach wieder aus dem Verzeichnis"


async def test_a_failing_index_never_stops_a_backup(hass: HomeAssistant, hass_storage, monkeypatch) -> None:
    await setup_alarm(hass)

    class Broken:
        async def async_load(self):
            raise OSError("Platte")

        async def async_save(self, _data):
            raise OSError("Platte")

    monkeypatch.setattr(backup, "_index_store", lambda _hass: Broken())
    one = await backup.async_create_backup(hass, "1", "eins")
    two = await backup.async_create_backup(hass, "1", "zwei")
    assert [b["name"] for b in await backup.async_list_backups(hass)] == ["zwei", "eins"]
    assert await backup.async_delete_backup(hass, one["id"]) and [b["id"] for b in await backup.async_list_backups(hass)] == [two["id"]]


# ----- Ein beschädigtes Backup reisst die anderen nie mit -----


@pytest.mark.parametrize("damage", ["no_data", "not_a_dict", "load_fails"])
async def test_a_damaged_backup_is_missing_from_the_list_and_the_others_stay(hass: HomeAssistant, hass_client, hass_storage, monkeypatch, caplog, reads, damage: str) -> None:
    await setup_alarm(hass, "Geheimhaus")
    await upload(await hass_client(), "Haus", make_wav(1.0))
    one = await backup.async_create_backup(hass, "1", "eins")
    bad = await backup.async_create_backup(hass, "1", "kaputt")
    key = f"{FILE}{bad['id']}"
    if damage == "no_data":
        hass_storage[key]["data"] = {"id": bad["id"], "name": "kaputt", "data": "Geheimhaus Text"}
    elif damage == "not_a_dict":
        hass_storage[key]["data"] = ["Geheimhaus"]
    else:
        hass_storage[key]["data"]["name"] = "geändert"  # die Datei ist eine andere als im Verzeichnis
        real = backup._backup_store

        class Failing:
            async def async_load(self):
                raise OSError("Geheimhaus nicht lesbar")

        monkeypatch.setattr(backup, "_backup_store", lambda hass_, backup_id: Failing() if backup_id == bad["id"] else real(hass_, backup_id))
    caplog.set_level(logging.DEBUG, logger="custom_components.alarmageddon")
    assert [b["name"] for b in await backup.async_list_backups(hass)] == ["eins"]
    assert await backup.async_get_backup(hass, bad["id"]) is None
    assert (await backup.async_get_backup(hass, one["id"]))["settings"]["custom_sounds"][0]["wav"]
    reads.clear()
    assert [b["name"] for b in await backup.async_list_backups(hass)] == ["eins"] and reads == [], "die beschädigte Datei wird nicht jedes Mal wieder gelesen"
    # Erstellen und Löschen gehen weiter; die Datei selbst bleibt liegen (nie ein Backup von selbst löschen), und solange nicht bekannt ist, was
    # sie nennt, bleiben die gemeinsamen Dateien
    new = await backup.async_create_backup(hass, "1", "neu")
    assert [b["name"] for b in await backup.async_list_backups(hass)] == ["neu", "eins"]
    assert await backup.async_delete_backup(hass, one["id"]) and await backup.async_delete_backup(hass, new["id"])
    assert key in hass_storage and len(_blobs(hass_storage)) == 1
    assert not await backup.async_delete_backup(hass, bad["id"])
    lines = [r.getMessage() for r in caplog.records if r.name.startswith("custom_components.alarmageddon.backup")]
    assert all("Geheimhaus" not in line for line in lines), "im Log steht nie ein Inhalt"


@pytest.mark.parametrize("backup_id", ["../alarmageddon.settings", "..", "ABCDEF012345", "0123456789a", "0123456789abc", "0123456789ab/..", "", "settings", "0123456789ab\n"])
async def test_an_id_that_is_no_id_never_reaches_the_disk(hass: HomeAssistant, hass_ws_client, monkeypatch, backup_id: str) -> None:
    await setup_alarm(hass)
    await backup.async_create_backup(hass, "1", "eins")

    opened: list[tuple] = []

    def refuse(*args):
        opened.append(args[1:])  # gemerkt und nicht nur geworfen: das Lesen fängt jeden Fehler einer Ablage ab
        raise AssertionError("eine Ablage aus einem freien Text geöffnet")

    monkeypatch.setattr(backup, "_backup_store", refuse)
    monkeypatch.setattr(backup, "_reconcile", refuse)
    assert await backup.async_get_backup(hass, backup_id) is None
    assert await backup.async_delete_backup(hass, backup_id) is False
    client = await hass_ws_client(hass)
    for number, command in enumerate(("backup_get", "backup_delete", "restore_backup"), start=1):
        await client.send_json({"id": number, "type": f"{DOMAIN}/{command}", "backup_id": backup_id})
        assert (await client.receive_json())["error"]["code"] == "not_found"
    assert opened == [], "weder eine Datei noch das Verzeichnis angefasst"


async def test_only_names_in_the_exact_form_count_as_backups(hass: HomeAssistant, tmp_path, monkeypatch) -> None:
    """Echte Dateien: nur genau die erwarteten Namen zählen, auch nicht die von Home Assistant als beschädigt umbenannte Datei."""
    monkeypatch.setattr(backup, "_names", REAL_BACKUP_NAMES)
    monkeypatch.setattr(backup, "_stat", REAL_BACKUP_STAT)
    one, two, digest = "0123456789ab", "ba9876543210", "c" * 64
    for name in (f"{FILE}{one}", f"{FILE}{two}", f"{FILE}{two}.corrupt.2026-12-05T10:00:00+00:00", f"{FILE}XYZ", f"{FILE}{one}x", f"{BLOB}{digest}", f"{BLOB}kurz",
                 "alarmageddon.backups_index", "alarmageddon.settings", f"x{FILE}{one}"):
        (tmp_path / name).write_text("{}")
    files, blobs, legacy = backup._scan(str(tmp_path))
    assert set(files) == {one, two} and blobs == {digest} and legacy is False
    assert files[one] == [2, os.stat(tmp_path / f"{FILE}{one}").st_mtime_ns]
    (tmp_path / BACKUPS_STORE_KEY).write_text("{}")
    assert backup._scan(str(tmp_path))[2] is True
    assert backup._scan(str(tmp_path / "gibt-es-nicht")) == ({}, set(), False)
    assert backup._stat(str(tmp_path / "fehlt")) is None


# ----- Umstellung des Bestands -----


def _legacy(hass_storage, items: list[Any], blobs: dict[str, str] | None = None) -> None:
    hass_storage[BACKUPS_STORE_KEY] = {"version": 1, "minor_version": 1, "key": BACKUPS_STORE_KEY, "data": {"backups": items, "blobs": blobs or {}}}


def _old(backup_id: str, name: str, created: str, auto: bool = False, sound: str | None = None, title: str = "Haus") -> dict[str, Any]:
    sounds = [{"id": "custom_111111111111", "name": "Gong", "sha256": sound}] if sound else []
    return {"id": backup_id, "name": name, "created": created, "auto": auto,
            "data": {"format": "alarmageddon", "version": 1, "integration_version": "1.149.0", "created": created,
                     "settings": {"custom_sounds": sounds, "names_with_device": True}, "systems": [{"title": title, "options": {"entry_delay": 20}}]}}


WAV = "UklGRiQAAABXQVZFZm10IBAAAAABAAEA"
DIGEST = hashlib.sha256(WAV.encode()).hexdigest()
OLD = [
    _old("aaaaaaaaaaa3", "neu", "2026-12-03T10:00:00+00:00", sound=DIGEST),
    _old("aaaaaaaaaaa2", "", "2026-12-02T10:00:00+00:00", auto=True, sound=DIGEST, title="Garage"),
    _old("aaaaaaaaaaa1", "alt", "2026-12-01T10:00:00+00:00"),
]
OLD_ROWS = [
    {"id": "aaaaaaaaaaa3", "name": "neu", "created": "2026-12-03T10:00:00+00:00", "auto": False, "systems": ["Haus"]},
    {"id": "aaaaaaaaaaa2", "name": "", "created": "2026-12-02T10:00:00+00:00", "auto": True, "systems": ["Garage"]},
    {"id": "aaaaaaaaaaa1", "name": "alt", "created": "2026-12-01T10:00:00+00:00", "auto": False, "systems": ["Haus"]},
]


def _expected(item: dict[str, Any]) -> dict[str, Any]:
    """Was das Herunterladen bis 1.149.0 lieferte: der Inhalt mit dem Ton statt der Prüfsumme."""
    data = copy.deepcopy(item["data"])
    data["settings"]["custom_sounds"] = [{"id": s["id"], "name": s["name"], "wav": WAV} for s in data["settings"]["custom_sounds"]]
    return data


async def test_the_previous_store_becomes_one_file_each_and_looks_like_before(hass: HomeAssistant, hass_storage) -> None:
    await setup_alarm(hass)
    _legacy(hass_storage, copy.deepcopy(OLD), {DIGEST: WAV, "f" * 64: "nicht mehr genannt"})
    hass_storage[backup.INDEX_STORE_KEY] = {"version": 1, "key": backup.INDEX_STORE_KEY, "data": {"signature": [5, 5], "backups": [{"id": "x"}]}}
    assert _no_size(await backup.async_list_backups(hass)) == OLD_ROWS, "dieselbe Liste in derselben Reihenfolge"
    assert BACKUPS_STORE_KEY not in hass_storage, "die frühere Ablage ist weg"
    assert _files(hass_storage) == ["aaaaaaaaaaa1", "aaaaaaaaaaa2", "aaaaaaaaaaa3"] and _blobs(hass_storage) == [DIGEST], "jede gemeinsame Datei einmal, unbenutzte nicht"
    for item in OLD:
        assert await backup.async_get_backup(hass, item["id"]) == _expected(item)
        assert hass_storage[f"{FILE}{item['id']}"]["data"] == item
    # Danach wie immer: ein neues Backup, Löschen, Aufräumen der gemeinsamen Datei
    new = await backup.async_create_backup(hass, "1", "danach")
    assert [b["id"] for b in await backup.async_list_backups(hass)] == [new["id"], "aaaaaaaaaaa3", "aaaaaaaaaaa2", "aaaaaaaaaaa1"]
    assert await backup.async_delete_backup(hass, "aaaaaaaaaaa3") and _blobs(hass_storage) == [DIGEST]
    assert await backup.async_delete_backup(hass, "aaaaaaaaaaa2") and _blobs(hass_storage) == []


@pytest.mark.parametrize("first", ["create", "delete", "get", "auto"])
async def test_whatever_comes_first_moves_the_previous_store(hass: HomeAssistant, hass_storage, first: str) -> None:
    await setup_alarm(hass)
    _legacy(hass_storage, copy.deepcopy(OLD), {DIGEST: WAV})
    if first == "create":
        new = await backup.async_create_backup(hass, "1", "erstes neues")
        assert [b["id"] for b in await backup.async_list_backups(hass)] == [new["id"], *(row["id"] for row in OLD_ROWS)]
    elif first == "delete":
        assert await backup.async_delete_backup(hass, "aaaaaaaaaaa1")
        assert _no_size(await backup.async_list_backups(hass)) == OLD_ROWS[:2]
    elif first == "get":
        assert await backup.async_get_backup(hass, "aaaaaaaaaaa2") == _expected(OLD[1]), "auch vor der Umstellung lesbar"
        assert _no_size(await backup.async_list_backups(hass)) == OLD_ROWS
    else:
        await backup.async_run_auto_backup(hass)  # das neueste automatische des Bestands ist frisch genug oder nicht: nie zwei gleiche
        assert [b["id"] for b in await backup.async_list_backups(hass)][-3:] == [row["id"] for row in OLD_ROWS]
    assert BACKUPS_STORE_KEY not in hass_storage


async def test_an_interrupted_move_is_repeated_without_doubling_or_losing(hass: HomeAssistant, hass_storage, monkeypatch, caplog) -> None:
    """Abbruch mittendrin (Platte voll, Neustart): die frühere Ablage bleibt und gilt weiter; der nächste Versuch macht fertig, nichts ist doppelt."""
    await setup_alarm(hass)
    _legacy(hass_storage, copy.deepcopy(OLD), {DIGEST: WAV})
    real = backup._backup_store
    failing = {"aaaaaaaaaaa2"}

    class Full:
        async def async_save(self, _data):
            raise OSError("Platte voll: Garage")

        async def async_load(self):
            return None

    monkeypatch.setattr(backup, "_backup_store", lambda hass_, backup_id: Full() if backup_id in failing else real(hass_, backup_id))
    caplog.set_level(logging.DEBUG, logger="custom_components.alarmageddon")
    listed = await backup.async_list_backups(hass)
    assert _no_size(listed) == OLD_ROWS, "die Liste zeigt weiter alle Backups"
    assert BACKUPS_STORE_KEY in hass_storage and hass_storage[BACKUPS_STORE_KEY]["data"]["backups"] == OLD, "die frühere Ablage bleibt unverändert"
    assert _files(hass_storage) == ["aaaaaaaaaaa3"], "nur das erste ist schon in der neuen Form"
    for item in OLD:
        assert await backup.async_get_backup(hass, item["id"]) == _expected(item), "jedes Backup bleibt lesbar, aus der neuen oder der früheren Ablage"
    lines = [r.getMessage() for r in caplog.records if r.name.startswith("custom_components.alarmageddon.backup")]
    assert any("previous store" in line for line in lines) and all("Garage" not in line and "Platte" not in line for line in lines)
    # Solange es nicht geht: weiter erstellen und löschen, ohne dass etwas verloren geht oder zurückkommt
    new = await backup.async_create_backup(hass, "1", "zwischendurch")
    assert await backup.async_delete_backup(hass, "aaaaaaaaaaa1")
    assert [b["id"] for b in await backup.async_list_backups(hass)] == [new["id"], "aaaaaaaaaaa3", "aaaaaaaaaaa2"]
    assert len(_blobs(hass_storage)) == 1, "gemeinsame Dateien bleiben, solange die frühere Ablage sie noch nennen kann"
    # Die Platte geht wieder (oder Neustart): der nächste Zugriff stellt fertig um
    failing.clear()
    assert [b["id"] for b in await backup.async_list_backups(hass)] == [new["id"], "aaaaaaaaaaa3", "aaaaaaaaaaa2"]
    assert BACKUPS_STORE_KEY not in hass_storage and _files(hass_storage) == sorted(["aaaaaaaaaaa2", "aaaaaaaaaaa3", new["id"]])
    assert await backup.async_get_backup(hass, "aaaaaaaaaaa2") == _expected(OLD[1]) and await backup.async_get_backup(hass, "aaaaaaaaaaa1") is None
    assert _blobs(hass_storage) == [DIGEST]


@pytest.mark.parametrize("what", ["backup", "blob"])
async def test_the_previous_store_only_goes_after_everything_reads_back(hass: HomeAssistant, hass_storage, monkeypatch, what: str) -> None:
    """Geschrieben ist nicht genug: bleibt eine Datei nach dem Schreiben unlesbar oder anders, bleibt die frühere Ablage."""
    await setup_alarm(hass)
    _legacy(hass_storage, copy.deepcopy(OLD), {DIGEST: WAV})
    real_read, real_blob = backup._read, backup._read_blob
    broken = [True]
    seen: list[str] = []

    async def read(hass_, backup_id):
        found = await real_read(hass_, backup_id)
        if broken[0] and what == "backup" and backup_id == "aaaaaaaaaaa1" and found is not None and not seen:
            seen.append(backup_id)  # nur beim Zurücklesen direkt nach dem Schreiben
            return {**found, "data": {**found["data"], "systems": []}}  # die Datei trägt etwas anderes als geschrieben
        return found

    async def read_blob(hass_, digest):
        return None if broken[0] and what == "blob" else await real_blob(hass_, digest)

    monkeypatch.setattr(backup, "_read", read)
    monkeypatch.setattr(backup, "_read_blob", read_blob)
    assert _no_size(await backup.async_list_backups(hass)) == OLD_ROWS
    assert BACKUPS_STORE_KEY in hass_storage and hass_storage[BACKUPS_STORE_KEY]["data"]["backups"] == OLD
    assert f"{FILE}aaaaaaaaaaa1" not in hass_storage or what == "blob", "eine Datei, die sich nicht zurücklesen liess, bleibt nicht als 'schon da' liegen"
    broken[0] = False
    assert _no_size(await backup.async_list_backups(hass)) == OLD_ROWS
    assert BACKUPS_STORE_KEY not in hass_storage
    for item in OLD:
        assert await backup.async_get_backup(hass, item["id"]) == _expected(item)


async def test_a_move_that_stopped_before_removing_the_previous_store_finishes(hass: HomeAssistant, hass_storage) -> None:
    """Neustart nach dem Schreiben aller Dateien, vor dem Entfernen der früheren Ablage: nichts wird doppelt; ein inzwischen neueres Backup bleibt."""
    await setup_alarm(hass)
    _legacy(hass_storage, copy.deepcopy(OLD), {DIGEST: WAV})
    assert _no_size(await backup.async_list_backups(hass)) == OLD_ROWS
    newer = copy.deepcopy(OLD[1])
    newer["created"] = newer["data"]["created"] = "2026-12-04T10:00:00+00:00"
    hass_storage[f"{FILE}aaaaaaaaaaa2"]["data"] = newer
    _legacy(hass_storage, copy.deepcopy(OLD), {DIGEST: WAV})
    listed = await backup.async_list_backups(hass)
    assert sorted(b["id"] for b in listed) == ["aaaaaaaaaaa1", "aaaaaaaaaaa2", "aaaaaaaaaaa3"] and BACKUPS_STORE_KEY not in hass_storage
    assert next(b for b in listed if b["id"] == "aaaaaaaaaaa2")["created"] == "2026-12-04T10:00:00+00:00"
    assert _files(hass_storage) == ["aaaaaaaaaaa1", "aaaaaaaaaaa2", "aaaaaaaaaaa3"] and _blobs(hass_storage) == [DIGEST]


async def test_damaged_entries_of_the_previous_store_never_stop_the_others(hass: HomeAssistant, hass_storage) -> None:
    await setup_alarm(hass)
    items = [
        copy.deepcopy(OLD[0]), "kein Backup", {"id": "aaaaaaaaaaa9", "name": "ohne Inhalt"}, {"id": 5, "data": {}}, None,
        {**_old("Alt Nr. 1 ../x", "fremde Kennung", "2026-11-30T10:00:00+00:00"), "name": 7},
        _old("aaaaaaaaaaa3", "doppelte Kennung", "2026-11-29T10:00:00+00:00", sound="keine-pruefsumme"),
        {"id": "aaaaaaaaaaa7", "created": None, "data": {"systems": "kaputt", "settings": []}},
    ]
    _legacy(hass_storage, copy.deepcopy(items), {DIGEST: WAV, "x": 5, 7: "y"})
    listed = await backup.async_list_backups(hass)
    assert BACKUPS_STORE_KEY not in hass_storage
    assert [b["name"] for b in listed] == ["neu", "", "doppelte Kennung", ""], "was schon bisher kein Backup war, fällt weg; der Rest bleibt in seiner Reihenfolge"
    ids = [b["id"] for b in listed]
    assert ids[0] == "aaaaaaaaaaa3" and ids[3] == "aaaaaaaaaaa7" and len(set(ids)) == 4 and all(backup.BACKUP_ID.match(i) for i in ids)
    assert ids[1] == backup._legacy_id("Alt Nr. 1 ../x", set()), "bei jedem Versuch dieselbe Kennung"
    assert listed[1]["systems"] == ["Haus"] and _no_size(listed)[3] == {"id": "aaaaaaaaaaa7", "name": "", "created": None, "auto": False, "systems": []}
    for item in listed:
        assert await backup.async_get_backup(hass, item["id"]) is not None
    assert (await backup.async_get_backup(hass, ids[2]))["settings"]["custom_sounds"] == [], "ein Ton ohne Datei fehlte schon bisher"


@pytest.mark.parametrize("stored", ["kaputt", ["x"], {"backups": "kaputt"}, {"blobs": []}, {}])
async def test_a_previous_store_without_backups_just_goes(hass: HomeAssistant, hass_storage, stored: Any) -> None:
    await setup_alarm(hass)
    hass_storage[BACKUPS_STORE_KEY] = {"version": 1, "minor_version": 1, "key": BACKUPS_STORE_KEY, "data": stored}
    assert await backup.async_list_backups(hass) == []
    new = await backup.async_create_backup(hass, "1", "eins")
    assert [b["id"] for b in await backup.async_list_backups(hass)] == [new["id"]]


async def test_an_unreadable_previous_store_stays_and_new_backups_work(hass: HomeAssistant, hass_storage, monkeypatch) -> None:
    await setup_alarm(hass)
    _legacy(hass_storage, copy.deepcopy(OLD), {DIGEST: WAV})

    class Unreadable:
        async def async_load(self):
            raise OSError("nicht lesbar")

        async def async_save(self, _data):
            raise AssertionError("eine nicht lesbare Ablage überschrieben")

        async def async_remove(self):
            raise AssertionError("eine nicht lesbare Ablage entfernt")

    monkeypatch.setattr(backup, "_legacy_store", lambda _hass: Unreadable())
    assert await backup.async_list_backups(hass) == []
    new = await backup.async_create_backup(hass, "1", "eins")
    assert [b["id"] for b in await backup.async_list_backups(hass)] == [new["id"]]
    assert await backup.async_get_backup(hass, "aaaaaaaaaaa1") is None and not await backup.async_delete_backup(hass, "aaaaaaaaaaa1")
    assert hass_storage[BACKUPS_STORE_KEY]["data"]["backups"] == OLD, "nichts verloren: sie bleibt, wie sie ist"


# ----- Aufräumen lässt Backups stehen -----


async def test_the_files_of_the_backups_never_count_as_leftovers(hass: HomeAssistant, hass_client, hass_storage, monkeypatch) -> None:
    """CLAUDE.md: Backups bleiben immer. Das tägliche Aufräumen, das Entfernen einer Anlage und "Gemeinsame Daten zurücksetzen" lassen jede Datei."""
    from homeassistant.util import dt as dt_util
    from pytest_homeassistant_custom_component.common import async_fire_time_changed

    from custom_components.alarmageddon.settings import async_get_settings

    monkeypatch.setattr(integration, "_storage_names", lambda _path: list(hass_storage))
    entry = await setup_alarm(hass)
    await (await async_get_settings(hass)).async_set_auto_backup(False, "weekly")
    await upload(await hass_client(), "Haus", make_wav(1.0))
    one = await backup.async_create_backup(hass, "1", "eins")
    expected = {key for key in hass_storage if key.startswith((FILE, BLOB))} | {backup.INDEX_STORE_KEY}
    assert len(expected) == 3
    for name in expected:
        assert integration._PER_ENTRY_STORE.match(name) is None
    async_fire_time_changed(hass, dt_util.utcnow() + integration.CLEANUP_EVERY + integration.CLEANUP_EVERY)
    await hass.async_block_till_done(wait_background_tasks=True)
    assert expected <= set(hass_storage), "das tägliche Aufräumen"
    await integration.async_erase_shared_history(hass)
    assert expected <= set(hass_storage), "Gemeinsame Daten zurücksetzen"
    assert await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done()
    assert expected <= set(hass_storage), "die letzte Anlage entfernt"
    assert [b["id"] for b in await backup.async_list_backups(hass)] == [one["id"]]
    assert (await backup.async_get_backup(hass, one["id"]))["settings"]["custom_sounds"][0]["wav"]


# ----- Grösse je Backup (1.151.0, Wunsch des Nutzers 2026-12-05) -----


def _size_of(hass_storage, key: str) -> int:
    return backup._stat(key)[0]


async def test_the_list_names_the_size_of_each_backup_with_its_sounds(hass: HomeAssistant, hass_client, hass_storage) -> None:
    await setup_alarm(hass)
    plain = await backup.async_create_backup(hass, "1", "ohne Ton")
    await upload(await hass_client(), "Haus", make_wav(1.0))
    one = await backup.async_create_backup(hass, "1", "eins")
    two = await backup.async_create_backup(hass, "1", "zwei")
    (digest,) = _blobs(hass_storage)
    sizes = {b["name"]: b["size"] for b in await backup.async_list_backups(hass)}
    blob = _size_of(hass_storage, f"{BLOB}{digest}")
    assert sizes["ohne Ton"] == _size_of(hass_storage, f"{FILE}{plain['id']}")
    assert sizes["eins"] == _size_of(hass_storage, f"{FILE}{one['id']}") + blob, "der Ton zählt mit"
    assert sizes["zwei"] == _size_of(hass_storage, f"{FILE}{two['id']}") + blob, "eine gemeinsame Datei zählt bei jedem Backup, das sie nennt"
    assert sizes["eins"] > sizes["ohne Ton"]


async def test_a_size_that_cannot_be_read_never_breaks_the_list(hass: HomeAssistant, hass_storage, monkeypatch) -> None:
    await setup_alarm(hass)
    await backup.async_create_backup(hass, "1", "eins")

    def broken(*_args):
        raise OSError("kaputt")

    monkeypatch.setattr(backup, "_sizes", broken)
    listed = await backup.async_list_backups(hass)
    assert [b["name"] for b in listed] == ["eins"] and "size" not in listed[0]


async def test_a_backup_without_its_own_file_has_no_size(hass: HomeAssistant, tmp_path, monkeypatch) -> None:
    monkeypatch.setattr(backup, "_stat", REAL_BACKUP_STAT)  # echte Dateien statt der nachgebauten Ablage
    row = {"id": "0123456789ab", "blobs": []}
    assert backup._sizes(str(tmp_path), [row]) == [None]
    (tmp_path / f"{FILE}0123456789ab").write_text("x" * 42)
    (tmp_path / f"{FILE}notanid").write_text("y" * 7)
    assert backup._sizes(str(tmp_path), [row, {"id": "notanid", "blobs": []}, {"id": "../etc/passwd", "blobs": []}]) == [42, None, None], "eine fremde Kennung wird nie als Pfad gelesen"
