"""
Alarm-Aufzeichnung: pro Alarm eine Zeitachse, vom ersten Auslöser bis zum Quittieren.

Ein Alarm beginnt mit "Eingangsverzögerung" oder "Alarm" und endet mit dem
Deaktivieren (Quittieren). Dazwischen werden Zustandswechsel und jede
Änderung der Sensoren der Anlage mit Zeitstempel festgehalten, damit man
später sieht, was in welcher Reihenfolge angesprochen hat (zuerst das
Fenster, dann der Bewegungsmelder). Der Server speichert nur Daten, keine
Texte: das Panel formuliert sie in der Sprache von HA.
"""

from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import Callable
from datetime import datetime, timedelta
from functools import partial
from typing import Any

from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.const import EVENT_HOMEASSISTANT_FINAL_WRITE, STATE_OFF, STATE_ON
from homeassistant.core import CALLBACK_TYPE, Event, EventStateChangedData, HassJob, HomeAssistant, callback
from homeassistant.helpers.event import async_call_later, async_track_state_change_event
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import (
    DATA_PLANS,
    KEEP_DAYS,
    RECORDING_PLAN_MAX,
    RECORDING_PRE_DELAY,
    RECORDING_PRE_MAX,
    RECORDING_PRE_SECONDS,
    RECORDING_OPEN_STORE_KEY,
    RECORDING_PRE_TIMEOUT,
    RECORDING_SAVE_DELAY,
    RECORDINGS_ENTRIES_KEEP,
    RECORDINGS_KEEP,
    RECORDINGS_STORE_KEY,
)
from .controller import AlarmController
from .events import iso_time, plain
from .last_change import _item
from .plans import PLAN_SENSOR_RE_C, snapshot_labels, valid_snapshot

_LOGGER = logging.getLogger(__name__)
# Was die Wiedergabe auf dem Plan braucht (1.121.0): nur auf Abruf beim Panel, nie in der Antwort `log`
_REPLAY_KEYS = ("plan", "pre")

_ACTIVE = (AlarmControlPanelState.PENDING, AlarmControlPanelState.TRIGGERED)
# Einträge, die ein flatternder Sensor beliebig oft erzeugen kann: sie unterliegen der Grenze je Alarm
_LIMITED = ("sensor", "sensor_offline", "sensor_report", "unconfirmed")
# Meldungen, die ein flatternder Sensor auslöst (je Ausfall, je Stiller Alarm); die Alarmmeldung selbst zählt nie dazu
_LIMITED_NOTIFIED = ("sensor_offline", "sensor_report")


def _store(hass: HomeAssistant, entry_id: str) -> Store:
    # Serialisiert im Executor (1.141.0): wir übergeben immer eine eigene Kopie (_snapshot), die niemand mehr verändert
    return Store(hass, 1, f"{RECORDINGS_STORE_KEY}.{entry_id}", serialize_in_event_loop=False)


def _open_store(hass: HomeAssistant, entry_id: str) -> Store:
    """Der laufende Alarm allein (1.141.0, siehe RECORDING_OPEN_STORE_KEY)."""
    return Store(hass, 1, f"{RECORDING_OPEN_STORE_KEY}.{entry_id}", serialize_in_event_loop=False)


def _merge_open(recordings: list[dict[str, Any]], running: Any) -> list[dict[str, Any]]:
    """
    Den laufenden Alarm aus seiner eigenen Ablage zu den übrigen legen. Er ist neuer als ein offener Stand desselben Alarms in der Hauptablage
    (Versionen bis 1.140.x schrieben den laufenden dorthin); steht derselbe Alarm dort schon abgeschlossen, gilt der abgeschlossene: er wurde zuletzt
    geschrieben (die Hauptablage geht beim Abschliessen vor dem Löschen der eigenen Ablage auf die Platte).
    """
    if not isinstance(running, dict) or not isinstance(running.get("entries"), list) or running.get("end") is not None:
        return recordings
    same = next((i for i, r in enumerate(recordings) if r.get("id") == running.get("id")), None)
    if same is None:
        return [running, *recordings]
    if recordings[same].get("end") is not None:
        return recordings
    return [running, *recordings[:same], *recordings[same + 1:]]


def _public_record(r: dict[str, Any]) -> dict[str, Any]:
    return {**{k: v for k, v in r.items() if k not in _REPLAY_KEYS}, "replay": {"plan": isinstance(r.get("plan"), dict), "pre": isinstance(r.get("pre"), dict)}}


class AlarmRecorder:
    def __init__(self, hass: HomeAssistant, entry_id: str, controller: AlarmController) -> None:
        self.hass = hass
        self._ctl = controller
        self._entry_id = entry_id
        self._store = _store(hass, entry_id)
        self._open_store = _open_store(hass, entry_id)
        # Neueste zuerst; der erste Eintrag ist offen, solange "end" fehlt
        self.recordings: list[dict[str, Any]] = []
        # Zähler der Änderungen (wie im Ereignisprotokoll): spart dem Panel die ganze Antwort, solange nichts dazukam
        self.rev = 0
        # Zähler nur der abgeschlossenen Alarme (Review PERF-09): steht er still, hat das Panel sie schon und braucht nur den laufenden (ws_log).
        # Wer eine abgeschlossene Aufzeichnung ändert, dazunimmt oder entfernt, zählt beide hoch (_done_changed); ein Eintrag des laufenden nur `rev`
        self.rev_done = 0
        self._last_state: str | None = None
        self._ack_by: str | None = None  # von wem der laufende Alarm quittiert wurde (None: nicht quittiert)
        self._unsubs: list[CALLBACK_TYPE] = []
        self._unsub_sensors: CALLBACK_TYPE | None = None
        # Schreiben (1.141.0): ein Termin RECORDING_SAVE_DELAY nach der ersten ungeschriebenen Änderung, nie verschoben (siehe _save). `_dirty_all`:
        # die abgeschlossenen Alarme haben sich geändert (Hauptablage); `_dirty_open`: nur der laufende (eigene, kleine Ablage)
        self._dirty_all = False
        self._dirty_open = False
        self._unsub_save: CALLBACK_TYPE | None = None
        self._unsub_final: CALLBACK_TYPE | None = None
        self._write_lock = asyncio.Lock()  # Schreibvorgänge in der Reihenfolge ihrer Abbilder: nie ein älterer Stand nach einem neueren
        self._pre_task: asyncio.Task | None = None  # liest den Vorlauf des laufenden Alarms aus dem Verlauf
        self._public: list[dict[str, Any]] = []
        self._public_rev = -1
        # Kamerabilder (2.48.0, cameras.py): die Bilder gehören zum Alarm, liegen aber in ihrer eigenen Ablage. `image_count`: wie viele es gibt (nie in der
        # Aufzeichnung selbst: nach dem Wiederherstellen eines Backups gibt es keine); `on_removed`: der Alarm ist gelöscht, seine Bilder gehen mit.
        # `loaded`: das Protokoll ist wirklich gelesen; sonst hielte das Aufräumen alle Bilder für verwaist
        self.image_count: Callable[[str], int] = lambda _record_id: 0
        # Video (2.59.0): eine Zahl, die sich mit dem Film eines Alarms ändert; daran sieht das Panel, dass er fertig ist
        self.film_mark: Callable[[str], int] = lambda _record_id: 0
        self.on_removed: Callable[[str], Any] = lambda _record_id: None
        self.loaded = False

    @property
    def current(self) -> dict[str, Any] | None:
        if self.recordings and self.recordings[0].get("end") is None:
            return self.recordings[0]
        return None

    async def async_load(self) -> None:
        data = await self._store.async_load()
        recordings = [r for r in data if isinstance(r, dict) and isinstance(r.get("entries"), list)] if isinstance(data, list) else []
        try:
            running = await self._open_store.async_load()
        except Exception:  # noqa: BLE001 - eine beschädigte Ablage des laufenden Alarms lässt die übrigen Alarme, wie sie sind
            _LOGGER.warning("The stored running alarm recording could not be read and is ignored")
            running = None
        if running is not None:
            recordings = _merge_open(recordings, running)
            if not recordings or recordings[0] is not running:
                self._save_open()  # die eigene Ablage nennt einen abgeschlossenen oder ungültigen Alarm: beim nächsten Schreiben weg damit
        if isinstance(data, list) or running is not None:
            self.recordings = recordings
            # "Gesehen" (1.82.0): Alarme aus früheren Versionen tragen die Angabe nicht und gelten als gesehen (nach dem Update zeigt nichts einen alten Alarm an);
            # jeder neue Alarm beginnt mit seen = False (_begin)
            for record in self.recordings:
                record.setdefault("seen", True)
            self._prune()
        self.loaded = True

    def _prune(self) -> None:
        """Alarme, die vor mehr als einem Jahr begannen, verwerfen; ein laufender bleibt immer (neueste zuerst, Zeiten ISO in UTC)."""
        limit = (dt_util.utcnow() - timedelta(days=KEEP_DAYS)).isoformat()
        self.recordings[:] = [r for r in self.recordings if r.get("end") is None or str(r.get("start") or limit) >= limit][:RECORDINGS_KEEP]

    def public(self) -> list[dict[str, Any]]:
        """
        Die Alarme für das Panel: ohne Abbild des Plans und Vorlauf (die holt die Wiedergabe auf Abruf, `replay_data`), dafür mit `replay`, was vorhanden
        ist. Je Stand nur einmal gebaut: die Antwort läuft bei offenem Panel laufend.
        """
        if self._public_rev != self.rev:
            self._public = [self._public_of(r) for r in self.recordings]
            self._public_rev = self.rev
        return self._public

    def public_running(self) -> dict[str, Any] | None:
        """Nur der laufende Alarm, genau so wie in `public` (None: keiner läuft)."""
        return self._public_of(self.current) if self.current is not None else None

    def _public_of(self, record: dict[str, Any]) -> dict[str, Any]:
        try:
            images, films = self.image_count(str(record.get("id"))), self.film_mark(str(record.get("id")))
        except Exception:  # noqa: BLE001 - die Bilder sind Zusatz
            images = films = 0
        return {**_public_record(record), "images": images, "films": films}

    @callback
    def images_changed(self) -> None:
        """Die Zahl der Kamerabilder eines Alarms ist eine andere (Alarm zu Ende, Bilder gelöscht): das Panel bekommt die Aufzeichnungen neu."""
        self._done_changed()

    @callback
    def _done_changed(self) -> None:
        self.rev += 1
        self.rev_done += 1

    def replay_data(self, record_id: str) -> dict[str, Any] | None:
        """Abbild des Plans und Vorlauf eines Alarms (None: den Alarm gibt es nicht)."""
        record = next((r for r in self.recordings if r.get("id") == record_id), None)
        if record is None:
            return None
        # Ein Abbild bis 1.141.x kann die Lagen "left"/"right" des Raumnamens tragen: die Wiedergabe bekommt sie als "manual" wie jeder Plan
        return {"plan": snapshot_labels(record.get("plan")), "pre": record.get("pre")}

    @callback
    def async_import(self, records: list[dict[str, Any]]) -> int:
        """
        Alarme aus einem Backup dazunehmen (1.121.0): nur, was es hier noch nicht gibt (Kennung = Beginn); ein vorhandener oder laufender Alarm bleibt
        unberührt. Zurückgeholte Alarme gelten als gesehen (kein roter Kreis für alte Alarme). Ergebnis: Zahl der neuen Alarme.
        """
        known = {r.get("id") for r in self.recordings}
        new = [{**r, "seen": True} for r in records if r.get("id") not in known and r.get("end") is not None]
        if not new:
            return 0
        # Neueste zuerst; ein laufender Alarm bleibt an erster Stelle (`current`)
        self.recordings = sorted([*self.recordings, *new], key=lambda r: (r.get("end") is None, str(r.get("start") or "")), reverse=True)
        self._prune()
        self._done_changed()
        self._save()
        return len(new)

    @callback
    def async_delete(self, record_id: str) -> str:
        """
        Einen aufgezeichneten Alarm löschen (1.13.0, Knopf im Protokoll). Ergebnis: "ok", "not_found" oder "running": der laufende
        Alarm lässt sich nicht löschen, er wird noch geschrieben.
        """
        for index, record in enumerate(self.recordings):
            if record.get("id") != record_id:
                continue
            if record.get("end") is None:
                return "running"
            del self.recordings[index]
            self._done_changed()
            self._save()
            try:
                self.on_removed(record_id)
            except Exception:  # noqa: BLE001 - der Alarm ist gelöscht; liegen gebliebene Bilder räumt das tägliche Aufräumen weg
                _LOGGER.exception("The camera images of a deleted alarm could not be removed")
            return "ok"
        return "not_found"

    @property
    def unseen(self) -> dict[str, Any] | None:
        """Der neueste Alarm, den noch niemand gesehen hat (für die ganze Anlage; Panel: roter Kreis im Kopf), sonst None."""
        return next((r for r in self.recordings if r.get("seen") is False), None)

    @callback
    def async_mark_seen(self, record_id: str, seen: bool = True) -> str:
        """
        Einen Alarm als gesehen markieren (1.82.0): er und alle älteren (die Kennung ist der Beginn des Alarms, die Liste neueste zuerst). Ein neuerer, noch
        ungesehener Alarm bleibt ungesehen. Als ungelesen markieren (`seen=False`, Wunsch des Nutzers: der Kreis erinnert wieder) gilt nur für diesen einen Alarm.
        Ergebnis: "ok" oder "not_found".
        """
        if not any(r.get("id") == record_id for r in self.recordings):
            return "not_found"
        changed = False
        for record in self.recordings:
            own = record.get("id") == record_id
            if seen and str(record.get("id") or "") <= record_id and record.get("seen") is not True:
                record["seen"] = True
                changed = True
            elif not seen and own and record.get("seen") is not False:
                record["seen"] = False
                changed = True
        if changed:
            self._done_changed()
            self._save()
        return "ok"

    @callback
    def async_start(self) -> None:
        """Nach der Wiederherstellung des Zustands: ein Alarm über den Neustart hinweg läuft weiter."""
        state = self._ctl.state
        self._last_state = str(state)
        if self.current:
            if state in _ACTIVE:
                self._add({"kind": "restart"})
                self._watch_sensors()
            else:
                # Während des Neustarts quittiert oder abgelaufen: abschliessen, nichts erfinden
                self._finish(None, reason="restart")
        self._unsubs = [self._ctl.add_listener(self._on_change), self._ctl.add_event_listener(self._on_event), self._ctl.add_record_listener(self._on_record)]

    @callback
    def _on_change(self) -> None:
        state = self._ctl.state
        text = str(state)
        if text == self._last_state:
            return
        self._last_state = text
        if self.current is None:
            if state in _ACTIVE:
                self._begin()
            return
        entry: dict[str, Any] = {"kind": "state", "state": text}
        if state in _ACTIVE and self._ctl.triggered_by:
            entry["sensor"] = self._ctl.triggered_by
        if state == AlarmControlPanelState.DISARMED:
            entry["by"] = self._ctl.changed_by
            self._add(entry)
            self._finish(self._ctl.changed_by)
            return
        self._add(entry)
        if state not in _ACTIVE:
            # Alarm endet ohne Deaktivieren (zum Beispiel eine alte Alarmdauer aus der Wiederherstellung): abschliessen,
            # sonst bliebe der Alarm für immer "laufend" und der nächste würde nie aufgezeichnet
            ack, self._ack_by = self._ack_by, None
            self._finish(ack or None, reason="acknowledged" if ack is not None else "ended")

    @callback
    def _begin(self) -> None:
        now = dt_util.utcnow().isoformat()
        record = {"id": now, "start": now, "end": None, "ended_by": None, "mode": self._ctl.mode, "sensor": self._ctl.triggered_by, "entries": [], "seen": False}
        self.recordings.insert(0, record)
        count = len(self.recordings)
        self._prune()
        if len(self.recordings) != count:
            self._done_changed()
            self._save()  # ein alter Alarm fiel weg: auch die Hauptablage
        self.rev += 1
        # Der erste Sensor hat schon angesprochen, bevor wir zuhören: mit dem echten Zeitpunkt nachtragen
        sensor = self._ctl.triggered_by
        if sensor and (st := self.hass.states.get(sensor)):
            record["entries"].append({"t": st.last_changed.isoformat(), "kind": "sensor", "sensor": sensor, "to": st.state})
        self._add({"kind": "state", "state": str(self._ctl.state), **({"sensor": sensor} if sensor else {})})
        self._watch_sensors()
        # Wiedergabe auf dem Plan (1.121.0): Abbild des Plans von jetzt und der Vorlauf aus dem Verlauf. Beides ist Zusatz und steht im `try`:
        # nichts davon darf die Aufzeichnung, die Alarmaktionen oder die Meldung aufhalten oder verhindern.
        try:
            if (snapshot := self._plan_snapshot()) is not None:
                record["plan"] = snapshot
        except Exception:  # noqa: BLE001 - nie ein Fehler in den Alarm
            _LOGGER.exception("The plan could not be stored with the alarm recording")
        try:
            self._stop_pre()
            self._pre_task = self.hass.async_create_background_task(self._async_pre(record, dt_util.utcnow()), "alarmageddon recording lead-in")
        except Exception:  # noqa: BLE001 - nie ein Fehler in den Alarm
            _LOGGER.exception("The lead-in of the alarm recording could not be started")

    def _plan_snapshot(self) -> dict[str, Any] | None:
        """
        Der Plan, wie er jetzt ist (Formen, Sensoren, Kennungen der Bilder; nie ein Bild selbst); None ohne Plan oder bei einem zu grossen. Grösse und
        Kopie hält der Plan bereit (1.141.0, `Plans.snapshot_of`): beim Auslösen läuft so weder `json.dumps` noch eine tiefe Kopie vor den Alarmaktionen.
        """
        plans = self.hass.data.get(DATA_PLANS)
        snapshot = plans.snapshot_of(self._entry_id) if plans is not None else None
        if snapshot is None:
            return None
        size, floors = snapshot
        if size > RECORDING_PLAN_MAX or floors is None:
            return None
        return {"floors": floors}

    @callback
    def _stop_pre(self) -> None:
        if self._pre_task is not None and not self._pre_task.done():
            self._pre_task.cancel()
        self._pre_task = None

    async def _async_pre(self, record: dict[str, Any], start: datetime) -> None:
        """
        Vorlauf: was die Sensoren der Anlage in den Sekunden vor dem Alarm taten, aus dem Verlauf von Home Assistant. Eine Hintergrundaufgabe mit
        Zeitgrenze; ohne Recorder, bei einem Fehler oder wenn der Verlauf nicht antwortet, bleibt der Alarm ohne Vorlauf.
        """
        try:
            sensors = sorted(self._ctl.all_sensors())
            if not sensors or "recorder" not in self.hass.config.components:
                return
            await asyncio.sleep(RECORDING_PRE_DELAY)
            from homeassistant.components.recorder import get_instance, history  # noqa: PLC0415 - nur mit Recorder

            begin = start - timedelta(seconds=RECORDING_PRE_SECONDS)
            async with asyncio.timeout(RECORDING_PRE_TIMEOUT):
                states = await get_instance(self.hass).async_add_executor_job(
                    partial(history.get_significant_states, self.hass, begin, start, sensors,
                            significant_changes_only=False, minimal_response=True, no_attributes=True, include_start_time_state=True)
                )
            entries = pre_entries(states, begin, start, record.get("entries") or [])
            if record not in self.recordings:
                return  # inzwischen gelöscht
            record["pre"] = {"from": begin.isoformat(), "entries": entries}
            # Der Alarm läuft meist noch: dann nur er und seine eigene Ablage
            if record is self.current:
                self.rev += 1
                self._save_open()
            else:
                self._done_changed()
                self._save()
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001 - der Vorlauf ist Zusatz
            _LOGGER.warning("The lead-in of the alarm recording could not be read from the history")

    @callback
    def _watch_sensors(self) -> None:
        self._unwatch()
        sensors = sorted(self._ctl.all_sensors())
        if sensors:
            self._unsub_sensors = async_track_state_change_event(self.hass, sensors, self._on_sensor)

    @callback
    def _unwatch(self) -> None:
        if self._unsub_sensors:
            self._unsub_sensors()
            self._unsub_sensors = None

    @callback
    def _on_sensor(self, event: Event[EventStateChangedData]) -> None:
        if self.current is None:
            return
        old, new = event.data["old_state"], event.data["new_state"]
        if new is None or (old is not None and old.state == new.state):
            return
        to = new.state if new.state in (STATE_ON, STATE_OFF) else "gone"
        self._add({"kind": "sensor", "sensor": event.data["entity_id"], "to": to})

    @callback
    def _on_event(self, kind: str, data: dict[str, Any]) -> None:
        """Ereignisse ohne Zustandswechsel (Sensor ausgefallen, nicht bestätigt) gehören in einen laufenden Alarm."""
        # 1.87.0: weiterer Sensor im Alarm, Nachalarm, Sensor nach Ausfall offen zurück
        if self.current is not None and kind in ("sensor_offline", "sensor_report", "unconfirmed", "silenced", "acknowledged", "sensor_again", "realarm", "sensor_back_open"):
            if kind == "acknowledged":
                self._ack_by = data.get("by") or ""
            self._add({"kind": kind, **data})

    @callback
    def _on_record(self, kind: str, data: dict[str, Any]) -> None:
        """Aktionsschritte und gesendete Meldungen des laufenden Alarms."""
        if self.current is not None and kind in ("step", "step_failed", "notified", "camera"):
            self._add({"kind": kind, **data})

    @callback
    def _add(self, entry: dict[str, Any]) -> None:
        record = self.current
        if record is None:
            return
        entries = record["entries"]
        if len(entries) >= 2 * RECORDINGS_ENTRIES_KEEP and entry.get("kind") in ("step", "step_failed", "notified", "camera"):
            # Harte Grenze (1.59.0): Schritte und Meldungen kommen sonst immer auf die Zeitachse. Eine Gruppe, die bis zum Deaktivieren
            # jede Runde eine Meldung sendet, liesse die Aufzeichnung ohne Ende wachsen (und jedes Mal auf die Platte schreiben).
            # Zustandswechsel und das Ende des Alarms kommen weiterhin immer.
            if not record.get("truncated"):
                record["truncated"] = True
                self.rev += 1
            return
        if len(entries) >= RECORDINGS_ENTRIES_KEEP:
            # Ein flatternder Sensor darf den Anfang (die Ursache) nicht verdrängen: neue Sensor-Einträge (auch Ausfall, Stiller
            # Alarm, nicht bestätigt) entfallen; Zustandswechsel, Schritte, Meldungen und das Ende kommen immer
            if entry.get("kind") in _LIMITED or (entry.get("kind") == "notified" and entry.get("type") in _LIMITED_NOTIFIED):
                if not record.get("truncated"):
                    record["truncated"] = True
                    self.rev += 1
                return
        entries.append({"t": dt_util.utcnow().isoformat(), **entry})
        self.rev += 1
        self._save_open()

    @callback
    def _finish(self, by: str | None, reason: str | None = None) -> None:
        record = self.current
        if record is None:
            return
        record["end"] = dt_util.utcnow().isoformat()
        record["ended_by"] = by
        if reason:
            record["reason"] = reason
        self._done_changed()
        self._unwatch()
        self._save()

    @callback
    def _save(self) -> None:
        """Alles schreiben: die abgeschlossenen Alarme (Hauptablage) und den laufenden (eigene Ablage, ohne laufenden wird sie gelöscht)."""
        self._dirty_all = True
        self._schedule()

    @callback
    def _save_open(self) -> None:
        """Nur der laufende Alarm hat sich geändert (1.141.0): im Alarm wird alle paar Sekunden nur er geschrieben, nie alle Alarme der Anlage."""
        self._dirty_open = True
        self._schedule()

    @callback
    def _schedule(self) -> None:
        # Verzögert: bei einem flatternden Sensor nicht bei jedem Eintrag schreiben. Aber nur einen Termin planen (wie Settings._save_soon):
        # Store.async_delay_save verschiebt ihn bei jedem Aufruf, und in einem Alarm mit laufend neuen Einträgen (Bewegungsmelder) stünde die
        # Aufzeichnung sonst erst am Ende auf der Platte; fiele Home Assistant mitten im Alarm aus (Strom weg), wäre sie verloren.
        # Eigener Zeitgeber statt Store.async_delay_save (1.141.0): dort riefe der Store die Datenfunktion im Executor auf, während der Event-Loop die
        # Listen weiter ändert. Beim Beenden von Home Assistant wird geschrieben, auch ohne Entladen der Anlage.
        if self._unsub_save is None:
            self._unsub_save = async_call_later(self.hass, RECORDING_SAVE_DELAY, HassJob(self._write_due, "alarmageddon alarm recording", cancel_on_shutdown=True))
        if self._unsub_final is None:
            self._unsub_final = self.hass.bus.async_listen_once(EVENT_HOMEASSISTANT_FINAL_WRITE, self._final_write)

    @callback
    def _write_due(self, _now: Any = None) -> None:
        self._unsub_save = None
        job = self._snapshot()
        if job is not None:
            self.hass.async_create_task(self._async_write(*job), "alarmageddon alarm recording")

    def _snapshot(self, everything: bool = False) -> tuple[list[dict[str, Any]] | None, dict[str, Any] | None] | None:
        """
        Was zu schreiben ist, als eigene Kopie (der Store serialisiert sie im Executor, der Event-Loop ändert die Listen weiter): (abgeschlossene
        Alarme oder None, der laufende oder None: seine Ablage wird immer geschrieben oder gelöscht). Flach genügt: ein Alarm ändert nach dem Anlegen nur
        Schlüssel der obersten Ebene (`end`, `seen`, `pre`, `truncated`), und Einträge kommen nur beim laufenden dazu (die Liste wird mitkopiert); ein
        Eintrag selbst ändert sich nie. None: nichts zu tun.
        """
        everything = everything or self._dirty_all
        if not everything and not self._dirty_open:
            return None
        self._dirty_all = self._dirty_open = False
        current = self.current
        done = [dict(r) for r in self.recordings if r is not current] if everything else None
        running = {**current, "entries": list(current["entries"])} if current is not None else None
        return done, running

    async def _async_write(self, done: list[dict[str, Any]] | None, running: dict[str, Any] | None) -> None:
        async with self._write_lock:
            # Zuerst die abgeschlossenen: endet ein Alarm, steht er dort, bevor seine eigene Ablage verschwindet (ein Absturz dazwischen verliert nichts)
            if done is not None:
                await self._store.async_save(done)
            if running is not None:
                await self._open_store.async_save(running)
            else:
                await self._open_store.async_remove()

    async def _final_write(self, _event: Event) -> None:
        self._unsub_final = None  # hat schon gefeuert: nie mehr abmelden
        if self._unsub_save is not None:
            self._unsub_save()
            self._unsub_save = None
        if (job := self._snapshot()) is not None:
            await self._async_write(*job)

    async def async_stop(self) -> None:
        for unsub in self._unsubs:
            unsub()
        self._unsubs = []
        self._unwatch()
        self._stop_pre()
        # Sofort alles schreiben; ein geplanter Termin und das Schreiben beim Beenden entfallen damit
        if self._unsub_save is not None:
            self._unsub_save()
            self._unsub_save = None
        if self._unsub_final is not None:
            self._unsub_final()
            self._unsub_final = None
        await self._async_write(*self._snapshot(everything=True))


def _to(state: str) -> str:
    return state if state in (STATE_ON, STATE_OFF) else "gone"


def pre_entries(states: dict[str, list[Any]], begin: datetime, start: datetime, recorded: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """
    Aus den Zuständen des Verlaufs die Einträge des Vorlaufs: je Sensor der Stand zu Beginn (`init`, nur wenn er nicht "zu" war) und jeder Wechsel
    bis zum Alarm, aufsteigend. Was die Aufzeichnung selbst schon trägt (der Auslöser mit seinem echten Zeitpunkt), steht nicht noch einmal da.
    """
    have: list[tuple[str, str, datetime]] = []
    for e in recorded:
        if e.get("kind") == "sensor" and (when := dt_util.parse_datetime(str(e.get("t") or ""))) is not None:
            have.append((str(e.get("sensor")), str(e.get("to")), when))
    first: list[dict[str, Any]] = []
    changes: list[dict[str, Any]] = []
    for sensor, items in states.items():
        last: str | None = None
        opened = False  # der Stand zu Beginn ist festgehalten
        for when, state in sorted(p for item in items if (p := _item(item))):
            to = _to(state)
            if when <= begin:
                last = to
                continue
            if when >= start + timedelta(seconds=1):
                break
            if not opened:
                opened = True
                if last is not None and last != "off":
                    first.append({"t": begin.isoformat(), "sensor": sensor, "to": last, "init": True})
            # Der Recorder rundet Zeiten anders als der Zustand im Speicher: derselbe Wechsel liegt höchstens eine Sekunde daneben
            known = any(s == sensor and t == to and abs((w - when).total_seconds()) < 1 for s, t, w in have)
            if to != last and not known:
                changes.append({"t": when.isoformat(), "sensor": sensor, "to": to})
            last = to
        if not opened and last is not None and last != "off":
            first.append({"t": begin.isoformat(), "sensor": sensor, "to": last, "init": True})  # den ganzen Vorlauf über offen oder ausgefallen
    changes.sort(key=lambda e: e["t"])
    room = max(0, RECORDING_PRE_MAX - len(first))
    return [*first[:RECORDING_PRE_MAX], *(changes[-room:] if room else [])]


def _valid_pre(raw: Any) -> dict[str, Any] | None:
    if not isinstance(raw, dict) or not iso_time(raw.get("from")) or not isinstance(raw.get("entries"), list):
        return None
    entries = []
    for item in raw["entries"][:RECORDING_PRE_MAX]:
        if not isinstance(item, dict) or not iso_time(item.get("t")) or not isinstance(item.get("sensor"), str) or not PLAN_SENSOR_RE_C.match(item["sensor"]) or item.get("to") not in ("on", "off", "gone"):
            continue
        entries.append({"t": item["t"], "sensor": item["sensor"], "to": item["to"], **({"init": True} if item.get("init") is True else {})})
    return {"from": raw["from"], "entries": entries}


def valid_backup_recordings(raw: Any) -> list[dict[str, Any]]:
    """
    Alarme aus einem Backup (1.121.0): nur beendete, mit geprüften Werten; ein ungültiger Alarm oder Eintrag fällt weg (die Aufzeichnungen sind
    Zusatz, ein Backup scheitert nie daran). Das Abbild des Plans wird wie ein Plan geprüft.
    """
    out: list[dict[str, Any]] = []
    seen: set[str] = set()
    # Höchstens doppelt so viele ansehen, wie ein Backup trägt (Review 2026-12-14, WS-8, wie die Ereignisse)
    for item in raw[: 2 * RECORDINGS_KEEP] if isinstance(raw, list) else []:
        if len(out) >= RECORDINGS_KEEP:
            break
        if not isinstance(item, dict) or not iso_time(item.get("id")) or item["id"] in seen or not iso_time(item.get("start")) or not iso_time(item.get("end")):
            continue
        if not isinstance(item.get("entries"), list):
            continue
        entries = []
        for entry in item["entries"][: 2 * RECORDINGS_ENTRIES_KEEP + 20]:
            if not isinstance(entry, dict) or not iso_time(entry.get("t")) or not isinstance(entry.get("kind"), str):
                continue
            try:
                entries.append(plain(entry))
            except (ValueError, RecursionError):
                continue
        try:
            record: dict[str, Any] = {
                "id": item["id"], "start": item["start"], "end": item["end"],
                "ended_by": plain(item.get("ended_by")) if isinstance(item.get("ended_by"), (str, type(None))) else None,
                "mode": plain(item.get("mode")) if isinstance(item.get("mode"), (str, type(None))) else None,
                "sensor": plain(item.get("sensor")) if isinstance(item.get("sensor"), (str, type(None))) else None,
                "entries": entries, "seen": True,
            }
            if isinstance(item.get("reason"), str):
                record["reason"] = plain(item["reason"])
        except ValueError:
            continue
        if item.get("truncated") is True:
            record["truncated"] = True
        # Ein Abbild über der Grenze der Aufzeichnung gibt es in keinem echten Backup (grössere Pläne werden nie abgelegt); es wird gar nicht erst
        # geprüft (Review 2026-12-14: ein manipuliertes Abbild mit alten Raumlagen hielt den Event-Loop beim Prüfen Sekunden bis Minuten an)
        raw_plan = item.get("plan")
        if isinstance(raw_plan, dict) and _within_snapshot_limit(raw_plan.get("floors")) and (snapshot := valid_snapshot(raw_plan)) is not None:
            record["plan"] = snapshot
        if (pre := _valid_pre(item.get("pre"))) is not None:
            record["pre"] = pre
        seen.add(item["id"])
        out.append(record)
    return out


def _within_snapshot_limit(floors: Any) -> bool:
    """So gross darf das Abbild eines Plans sein, wie die Aufzeichnung es selbst höchstens ablegt (RECORDING_PLAN_MAX, Länge als JSON)."""
    try:
        return len(json.dumps(floors)) <= RECORDING_PLAN_MAX
    except (TypeError, ValueError):
        return False


async def async_remove_recordings(hass: HomeAssistant, entry_id: str) -> None:
    await _store(hass, entry_id).async_remove()
    await _open_store(hass, entry_id).async_remove()
