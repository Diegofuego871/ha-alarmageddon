"""
Protokoll während eines Alarms (Review PERF-09, 2.40.0): der laufende Alarm geht allein über die Leitung, die abgeschlossenen Aufzeichnungen nur, wenn
sich eine von ihnen ändert. Bis 2.39.1 schickte jeder Eintrag des laufenden Alarms alle Aufzeichnungen der Anlage noch einmal, bei offenem Protokoll
jede Sekunde.

`Panel` macht es wie `panel/log.js`: es nennt den Stand der abgeschlossenen (`done`) nur, wenn der Server ihn in der letzten Antwort genannt hat.
`OldPanel` ist ein noch offenes Panel von vorher: es schickt `parts` genau so zurück, wie sie kamen, und kennt `done` und `running` nicht.
"""

from __future__ import annotations

import json
from datetime import timedelta

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from custom_components.alarmageddon.const import DOMAIN

from .conftest import FRONT_DOOR, MOTION, WINDOW, setup_alarm
from .test_alarm import call, open_sensor

PARTS = ("events", "recordings", "incidents")


async def _send(client, **msg):
    await client.send_json_auto_id(msg)
    reply = await client.receive_json()
    assert reply["success"], reply
    return reply["result"]


class OldPanel:
    """Wie `mergeLog` bis 2.39.1: ein fehlender Teil kommt aus dem letzten Stand, aber nur bei genau demselben Stand."""

    def __init__(self, client) -> None:
        self.client = client
        self.systems: list[dict] = []
        self.rev: str | None = None
        self.reply: dict = {}  # die letzte Antwort, wie sie kam

    def _request(self) -> dict:
        return {"rev": self.rev, "parts": {s["entry_id"]: s["parts"] for s in self.systems}} if self.rev else {}

    async def load(self) -> list[dict]:
        self.reply = await _send(self.client, type=f"{DOMAIN}/log", **self._request())
        if not self.reply.get("unchanged"):
            old = {s["entry_id"]: s for s in self.systems}
            self.systems = [self._merge(old.get(s["entry_id"]), s) for s in self.reply["systems"]]
        self.rev = self.reply["rev"]
        return self.systems

    def _merge(self, prev: dict | None, system: dict) -> dict:
        item = dict(system)
        for part in PARTS:
            if part not in system:
                assert prev is not None and prev["parts"][part] == system["parts"][part], (part, "fehlt, obwohl das Panel ihn nicht hat")
                item[part] = prev[part]
        return item


class Panel(OldPanel):
    def _request(self) -> dict:
        msg = super()._request()
        done = {s["entry_id"]: s["done"] for s in self.systems if "done" in s}
        return {**msg, "done": done} if msg and done else msg

    def _merge(self, prev: dict | None, system: dict) -> dict:
        system = dict(system)
        running = system.pop("running", None)
        if running is not None:
            assert "recordings" not in system and prev is not None and prev["done"] == system["done"]
            rest = prev["recordings"][1:] if prev["recordings"] and prev["recordings"][0]["end"] is None else prev["recordings"]
            system["recordings"] = [running, *rest]
        return super()._merge(prev, system)


def _old_recordings(count: int, entries: int) -> list[dict]:
    """Abgeschlossene Alarme eines Jahres, neueste zuerst (erfunden)."""
    out = []
    for n in range(count):
        start = dt_util.utcnow() - timedelta(days=n + 1)
        at = [(start + timedelta(seconds=s)).isoformat() for s in range(entries)]
        out.append({"id": at[0], "start": at[0], "end": at[-1], "ended_by": "Lena", "mode": "away", "sensor": WINDOW, "seen": True,
                    "entries": [{"t": t, "kind": "sensor", "sensor": MOTION, "to": "on" if i % 2 else "off"} for i, t in enumerate(at)]})
    return out


def _mine(panel: OldPanel, entry) -> dict:
    return next(s for s in panel.reply["systems"] if s["entry_id"] == entry.entry_id)


async def test_a_running_alarm_does_not_send_the_finished_recordings_again(hass: HomeAssistant, hass_ws_client) -> None:
    """Viele alte Aufzeichnungen, ein laufender Alarm: jede Antwort trägt nur ihn. Gemessen an der Grösse der Antwort."""
    entry = await setup_alarm(hass, "Haus", exit_delay_away=0, entry_delay_away=0)
    entry.runtime_data.recorder.async_import(_old_recordings(100, 100))
    client = await hass_ws_client(hass)
    panel = Panel(client)
    await panel.load()
    full = len(json.dumps(panel.reply))
    assert full > 500_000  # sonst misst der Test nichts
    await call(hass, "alarm_arm_away")
    await panel.load()
    sizes = []
    for sensor in (WINDOW, MOTION, FRONT_DOOR):
        await open_sensor(hass, sensor)
        await panel.load()
        sizes.append(len(json.dumps(panel.reply)))
        assert panel.systems == (await _send(client, type=f"{DOMAIN}/log"))["systems"]
    assert len(panel.systems[0]["recordings"]) == 101 and panel.systems[0]["recordings"][0]["end"] is None
    assert max(sizes) < 10_000 and max(sizes) < full / 50, (sizes, full)


async def test_the_panel_always_has_the_same_as_a_full_request(hass: HomeAssistant, hass_ws_client) -> None:
    """Beginn, Einträge, Ende, gelesen, gelöscht, aus einem Backup geholt, neu geladen: zusammengesetzt ist es immer genau der ganze Stand."""
    entry = await setup_alarm(hass, "Haus", exit_delay_away=0, entry_delay_away=0)
    await setup_alarm(hass, "Garage")
    recorder = entry.runtime_data.recorder
    recorder.async_import(_old_recordings(3, 4))
    client = await hass_ws_client(hass)
    panel, old = Panel(client), OldPanel(client)

    async def same(running_alone: bool | None = None) -> None:
        await panel.load()
        await old.load()
        full = (await _send(client, type=f"{DOMAIN}/log"))["systems"]
        assert panel.systems == full and old.systems == full
        if running_alone is not None:
            assert ("running" in _mine(panel, entry), "recordings" in _mine(panel, entry)) == (running_alone, not running_alone)
        # Das Panel von vorher bekommt nie den neuen Teil, sondern wie bisher alle Aufzeichnungen
        assert "running" not in json.dumps([list(s) for s in old.reply.get("systems", [])])

    await same()
    await call(hass, "alarm_arm_away")
    await same()
    await open_sensor(hass, WINDOW)
    await same(True)  # schon der Beginn braucht die alten nicht noch einmal
    await open_sensor(hass, MOTION)
    await same(True)
    recorder.async_mark_seen(recorder.recordings[2]["id"], False)
    await same(False)
    recorder.async_mark_seen(recorder.current["id"])
    await same(False)
    recorder.async_delete(recorder.recordings[1]["id"])
    await same(False)
    recorder.async_import([{**_old_recordings(6, 2)[5]}])
    await same(False)
    await open_sensor(hass, FRONT_DOOR)
    await same(True)
    # Zwischen zwei Abfragen endet dieser Alarm, und der nächste beginnt: der beendete darf nicht als "laufender" ersetzt werden
    await call(hass, "alarm_disarm")
    for sensor in (WINDOW, MOTION, FRONT_DOOR):
        hass.states.async_set(sensor, "off")
    await hass.async_block_till_done()
    await call(hass, "alarm_arm_away")
    await open_sensor(hass, WINDOW)
    count = len(recorder.recordings)
    await same(False)
    assert recorder.current is not None and [r["end"] is None for r in panel.systems[1]["recordings"]] == [True] + [False] * (count - 1)
    await call(hass, "alarm_disarm")
    await same(False)
    assert recorder.current is None
    # Nichts geändert: weiter nur "unverändert"
    await panel.load()
    assert panel.reply == {"unchanged": True, "rev": panel.rev}
    # Neu geladen: die Zähler beginnen von vorne, der alte Stand gilt nie als gleich
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    await same(False)


async def test_a_new_alarm_that_drops_an_old_one_sends_the_list_again(hass: HomeAssistant, hass_ws_client, monkeypatch) -> None:
    """Fällt beim Beginn eines Alarms der älteste weg (Grenze der Zahl), geht die Liste mit: sonst zeigte das Panel einen gelöschten Alarm weiter."""
    from custom_components.alarmageddon import recording

    entry = await setup_alarm(hass, "Haus", exit_delay_away=0, entry_delay_away=0)
    entry.runtime_data.recorder.async_import(_old_recordings(4, 2))
    monkeypatch.setattr(recording, "RECORDINGS_KEEP", 4)
    client = await hass_ws_client(hass)
    panel = Panel(client)
    await panel.load()
    await call(hass, "alarm_arm_away")
    await panel.load()
    await open_sensor(hass, WINDOW)
    await panel.load()
    assert "recordings" in _mine(panel, entry) and len(panel.systems[0]["recordings"]) == 4
    assert panel.systems == (await _send(client, type=f"{DOMAIN}/log"))["systems"]


async def test_a_lead_in_that_arrives_after_the_alarm_ended_reaches_the_panel(hass: HomeAssistant, hass_ws_client, monkeypatch) -> None:
    """Der Vorlauf kommt verspätet aus dem Verlauf: ist der Alarm schon beendet, ändert er eine abgeschlossene Aufzeichnung."""
    from homeassistant.components import recorder as ha_recorder

    from custom_components.alarmageddon import recording

    entry = await setup_alarm(hass, "Haus", exit_delay_away=0, entry_delay_away=0)
    alarm = entry.runtime_data.recorder
    alarm.async_import(_old_recordings(2, 2))
    client = await hass_ws_client(hass)
    panel = Panel(client)
    await call(hass, "alarm_arm_away")
    await open_sensor(hass, WINDOW)
    alarm._stop_pre()

    class _Instance:
        async def async_add_executor_job(self, *_args):
            return {}

    monkeypatch.setattr(recording, "RECORDING_PRE_DELAY", 0)
    monkeypatch.setattr(ha_recorder, "get_instance", lambda _hass: _Instance())
    hass.config.components.add("recorder")
    try:
        await panel.load()
        await alarm._async_pre(alarm.current, dt_util.utcnow())  # der Alarm läuft noch: nur er
        await panel.load()
        assert "running" in _mine(panel, entry) and panel.systems[0]["recordings"][0]["replay"]["pre"] is True
        await call(hass, "alarm_disarm")
        await panel.load()
        await alarm._async_pre(alarm.recordings[1], dt_util.utcnow())  # ein abgeschlossener
        await panel.load()
        assert "recordings" in _mine(panel, entry) and panel.systems[0]["recordings"][1]["replay"]["pre"] is True
        assert panel.systems == (await _send(client, type=f"{DOMAIN}/log"))["systems"]
        # Beendet und verspäteter Vorlauf, während schon der nächste Alarm läuft
        hass.states.async_set(WINDOW, "off")
        await hass.async_block_till_done()
        await call(hass, "alarm_arm_away")
        await open_sensor(hass, MOTION)
        alarm._stop_pre()
        await panel.load()
        await alarm._async_pre(alarm.recordings[3], dt_util.utcnow())
        await panel.load()
        assert "recordings" in _mine(panel, entry) and panel.systems[0]["recordings"][3]["replay"]["pre"] is True
    finally:
        hass.config.components.remove("recorder")


async def test_the_running_alarm_alone_never_carries_the_plan_or_the_lead_in(hass: HomeAssistant, hass_ws_client) -> None:
    """Wie in der ganzen Liste: Abbild des Plans und Vorlauf holt erst die Wiedergabe, die Antwort nennt nur, ob es sie gibt."""
    entry = await setup_alarm(hass, "Haus", exit_delay_away=0, entry_delay_away=0)
    client = await hass_ws_client(hass)
    panel = Panel(client)
    await panel.load()
    await call(hass, "alarm_arm_away")
    await open_sensor(hass, WINDOW)
    recorder = entry.runtime_data.recorder
    recorder.current["plan"] = {"floors": []}
    recorder.current["pre"] = {"from": dt_util.utcnow().isoformat(), "entries": []}
    await open_sensor(hass, MOTION)
    await panel.load()
    running = _mine(panel, entry)["running"]
    assert "plan" not in running and "pre" not in running and running["replay"] == {"plan": True, "pre": True}


@pytest.mark.parametrize("done", [{"x": 1}, ["x"], "x"])
async def test_log_refuses_a_wrong_state_of_the_finished_recordings(hass: HomeAssistant, hass_ws_client, done) -> None:
    await setup_alarm(hass, "Haus")
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": f"{DOMAIN}/log", "done": done})
    assert (await client.receive_json())["error"]["code"] == "invalid_format"
