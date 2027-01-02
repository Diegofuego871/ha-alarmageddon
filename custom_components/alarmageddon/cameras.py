"""
Kameras (2.48.0, Issue 6, Entscheide des Nutzers 2027-01-01, Mockup `kameras-v1`): bei einem Alarm zeigen, was los ist.

Eine Kamera gehört zu allen Sensoren der Anlage oder zu einer Auswahl. Spricht einer davon im Alarm an, macht Alarmageddon mit ihr Bilder fürs Protokoll; aufs
Handy gehen Bilder mit der Aktion "Kamerabilder ans Handy" (seit 2.51.0, async_send). Dazu prüft es in Abständen, ob jede Kamera noch ein Bild liefert. Die Bilder selbst kommen alle vom Rad der Kamera
(PastVision, past_vision.py); mit PastVision dreht es auch ohne Alarm, und der Alarm beginnt dann mit den Sekunden davor.

Sicherheitsregeln: Die Kameras sind Zusatz. **Ein Alarm wartet nie auf eine Kamera**: der Zuhörer des Automaten legt nur Aufgaben an, jede holt ihre Bilder
im Hintergrund, mit Zeitgrenze. Home Assistant verschluckt beim Holen eines Bilds den Abbruch (`camera._async_get_image`), und eine Kamera kann ganz
hängen: darum wartet hier niemand auf ein hängendes Bild (camera_fetch.py gibt es auf), jede Aufgabe fragt nach jedem Warten, ob ihr Lauf noch gilt
(`_Run.stopped`), und Deaktivieren und Entladen warten auf keine. Die Meldung mit dem Bild ist eine eigene, nie kritische; die Alarmmeldung bleibt, wie sie ist.

Ein Lauf lebt nur im Speicher; nach dem Neuladen (jedes Speichern im Panel) oder einem Neustart mitten im Alarm ergibt er sich neu aus der
Aufzeichnung: welche Sensoren angesprochen haben, seit wann der Alarm läuft, welche Aktion schon Bilder verlangt hat und zu welcher Kamera eines hinausging.

Eine ausgeschaltete Kamera (Privatsphäre) ist kein Fehler. Der Zustand in Home Assistant sagt das nicht ("idle"), nur die Entität selbst (`is_on`).
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable, Coroutine, Mapping
from dataclasses import dataclass
from datetime import datetime, timedelta
from functools import partial
import logging
import re
from typing import TYPE_CHECKING, Any

from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.config_entries import ConfigEntryState
from homeassistant.const import STATE_ON, STATE_UNAVAILABLE
from homeassistant.core import CALLBACK_TYPE, CoreState, Event, EventStateChangedData, HomeAssistant, callback
from homeassistant.helpers.event import async_track_state_change_event, async_track_time_interval
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import (
    CAMERA_CHECK_START,
    CAMERA_CHECK_TICK,
    CAMERA_CHOICES,
    CAMERA_FILM_START,
    CAMERA_LIVE_AGE,
    CAMERA_RE,
    CAMERA_STEP_GAPS,
    CAMERA_STEP_IMAGES,
    CAMERA_TAPE_SEGMENT,
    CAMERA_SWITCHES,
    CAMERA_TIMEOUT,
    CAMERAS_STORE_KEY,
    CONF_CAMERA_SETTINGS,
    CONF_CAMERAS,
    DATA_CAMERA_STATUS,
    DATA_SELFTEST,
    DEFAULT_CAMERA_SETTINGS,
    DOMAIN,
    MAX_CAMERAS,
)
from .camera_fetch import CameraError, async_still, is_off
from .camera_hold import get_holds
from .camera_tape import Gop, async_finish, get_jobs
from .camera_store import CameraImages, record_key
from .devices import display_name, notify_name
from .past_vision import Frame, get_past_vision
from .schemas import camera_choice, camera_settings_from_2_49

if TYPE_CHECKING:
    from .controller import AlarmController
    from .notify import Notifier
    from .recording import AlarmRecorder

_LOGGER = logging.getLogger(__name__)

_CAMERA_ID = re.compile(CAMERA_RE)
_RUNNING = (AlarmControlPanelState.PENDING, AlarmControlPanelState.TRIGGERED)
# Nach einem Neustart mitten im Alarm geht ein versäumtes Bild nur noch hinaus, wenn der Alarm jünger ist: danach sagt es nichts mehr über den Auslöser
PUSH_LATE = timedelta(minutes=10)
TEST_WAIT = 8  # Sekunden, die eine Kamera in einem Test Zeit hat: weniger als ein Schritt im Testlauf (testrun.TEST_STEP_MAX), damit der Grund stimmt
# Was von einer Aktion "Kamerabilder ans Handy" zählt, mit dem Standard; so steht es auch in der Aufzeichnung (workflow._record)
ORDER = {"cameras": [], "images": 3, "gap": 3, "keep": False, "targets": []}
PREVIEW_EVERY = 2.0  # Sekunden: weiter als nötig liegen die Vorschaubilder eines Videos nie auseinander, auch wenn für einzelne Bilder ein langsamer Takt gilt
FILM_IMAGES_EVERY = 0.5  # Sekunden: weiter liegen die Bilder nie auseinander, die ein Gerät anstelle des Videos bekommt
SENSOR_PHASES = ("pending", "report")  # Phasen neben dem Alarm, die ein Sensor ausgelöst hat: nur seine Kameras, sonst alle der Anlage


# ----- Einstellungen (aus den Optionen der Anlage, jeder Wert einzeln: ein beschädigter hält nie die Anlage auf) -----


def cameras_of(options: Any) -> list[dict[str, Any]]:
    """Die Kameras einer Anlage: {"entity_id", "all", "sensors", "check"}; ein beschädigter Eintrag fällt weg."""
    raw = options.get(CONF_CAMERAS) if hasattr(options, "get") else None
    out: dict[str, dict[str, Any]] = {}
    for item in raw if isinstance(raw, list) else []:
        entity_id = item.get("entity_id") if isinstance(item, dict) else None
        if not isinstance(entity_id, str) or not _CAMERA_ID.match(entity_id) or entity_id in out or len(out) >= MAX_CAMERAS:
            continue
        sensors = item.get("sensors")
        out[entity_id] = {"entity_id": entity_id, "all": item.get("all") is not False, "check": item.get("check") is not False,
                          "past": item.get("past") is not False, "sensors": [s for s in sensors if isinstance(s, str)] if isinstance(sensors, list) else []}
    return list(out.values())


def only_sorted(before: Mapping[str, Any], after: Mapping[str, Any]) -> bool:
    """
    Unterscheiden sich die Optionen nur in der Reihenfolge der Kameras (2.52.0)? Dann muss die Anlage nicht neu laden: dabei verlöre PastVision die Bilder,
    die es bereithält. Im Zweifel nein: neu laden ist immer richtig.
    """
    old, new = before.get(CONF_CAMERAS), after.get(CONF_CAMERAS)
    if not isinstance(old, list) or not isinstance(new, list) or old == new or {**before, CONF_CAMERAS: None} != {**after, CONF_CAMERAS: None}:
        return False
    return len(old) == len(new) and all(camera in old for camera in new) and all(camera in new for camera in old)


def camera_names(hass: HomeAssistant, ids: set[str], aliases: dict[str, str]) -> dict[str, dict[str, str | None]]:
    """
    Namen der Kameras fürs Panel (2.49.0), wie bei den Sensoren: `name` ist, was es zeigt, `real` der Name in Home Assistant, `alias` der Anzeigename unabhängig
    vom Schalter "Anzeigenamen verwenden". Auch für Kameras, die gerade zu keiner Anlage gehören, aber einen Anzeigenamen haben (Fenster "Kamera hinzufügen").
    """
    wanted = ids | {entity_id for entity_id in aliases if entity_id.startswith("camera.")}
    return {entity_id: {"name": notify_name(hass, entity_id), "real": display_name(hass, entity_id), "alias": aliases.get(entity_id)} for entity_id in sorted(wanted)}


def settings_of(options: Any) -> dict[str, Any]:
    """Die Einstellungen der Kameras einer Anlage, immer alle Werte; ein fehlender oder ungültiger nimmt den Standard."""
    raw = options.get(CONF_CAMERA_SETTINGS) if hasattr(options, "get") else None
    raw = camera_settings_from_2_49(raw) if isinstance(raw, dict) else {}
    out = dict(DEFAULT_CAMERA_SETTINGS)
    out.update({key: raw[key] for key in CAMERA_SWITCHES if isinstance(raw.get(key), bool)})
    out.update({key: value for key in CAMERA_CHOICES if (value := camera_choice(key, raw.get(key))) is not None})
    return out


@dataclass
class _Camera:
    """Eine Kamera in einem Lauf."""

    entity_id: str
    since: datetime  # ab wann ihre Zeit zählt: der Alarm, oder der spätere Sensor, zu dem sie gehört
    joined: datetime  # seit wann sie mitmacht; mit PastVision beginnen ihre Bilder kurz davor


@dataclass
class _Taped:
    """Wie weit das Video einer Kamera in einem Lauf schon abgelegt ist."""

    after: datetime
    reaching: bool  # noch nichts abgelegt: die erste Bildgruppe darf vor `after` beginnen


class _Life:
    """Wie lange die Bilder einer Aktion noch gelten: bis `over`."""

    def __init__(self) -> None:
        self.over = asyncio.Event()

    @property
    def stopped(self) -> bool:
        return self.over.is_set()

    async def pause(self, seconds: float) -> None:
        """Warten, aber nie über das Ende hinaus."""
        try:
            await asyncio.wait_for(self.over.wait(), max(0.0, seconds))
        except TimeoutError:
            pass


class _Run(_Life):
    """Ein Alarm aus Sicht der Kameras: von der Eingangsverzögerung (oder dem Auslösen) bis zu seinem Ende."""

    def __init__(self, record: dict[str, Any] | None, start: datetime) -> None:
        super().__init__()
        self.record = record  # die Aufzeichnung (None: es gibt keine, dann gehen nur Bilder aufs Handy)
        self.start = start
        self.triggered: datetime | None = None
        self.flushed = asyncio.Event()  # die Bilder der Eingangsverzögerung sind auf dem Datenträger
        self.cameras: dict[str, _Camera] = {}
        # Die Aktionen "Kamerabilder ans Handy" dieses Alarms in ihrer Reihenfolge: eine Kamera, deren Sensor erst später anspricht, bekommt ihre Bilder auch noch
        self.orders: list[dict[str, Any]] = []
        # Vor einem Neuladen verlangt: der Ablauf führt den Schritt, an dem er stand, gleich danach noch einmal aus. Ein späterer, gleicher Schritt zählt wieder
        self.again: list[dict[str, Any]] = []
        self.begun = asyncio.get_running_loop().time()
        self.sent: set[tuple[int, str]] = set()  # (Aktion, Kamera), zu der schon ein Bild hinausging
        self.unloading = False  # die Anlage entlädt: der Lauf geht nach dem Neuladen weiter, sein Film wird noch nicht fertig gemacht


def order_of(step: dict[str, Any]) -> dict[str, Any]:
    """Was ein Schritt (oder sein Eintrag in der Aufzeichnung) verlangt, jeder Wert geprüft: auch ein beschädigter hält nichts auf."""
    out = {key: value if type(value := step.get(key)) is type(default) else default for key, default in ORDER.items()}
    return {**out, "images": min(max(CAMERA_STEP_IMAGES), max(1, out["images"])), "gap": min(max(CAMERA_STEP_GAPS), max(1, out["gap"])),
            "cameras": [c for c in out["cameras"] if isinstance(c, str)], "targets": [t for t in out["targets"] if isinstance(t, str)]}


def _store(hass: HomeAssistant, entry_id: str) -> Store:
    return Store(hass, 1, f"{CAMERAS_STORE_KEY}.{entry_id}")


async def async_remove_cameras(hass: HomeAssistant, entry_id: str) -> None:
    """Stand und Bilder einer Anlage löschen (Anlage gelöscht oder Protokoll zurückgesetzt)."""
    from .const import DATA_CAMERA_IMAGES  # noqa: PLC0415

    hass.data.get(DATA_CAMERA_STATUS, {}).pop(entry_id, None)
    await _store(hass, entry_id).async_remove()
    # War seit dem Start keine Anlage geladen (deaktiviert), gibt es die Instanz nicht: die Bilder gehen trotzdem, das tägliche Aufräumen liefe ohne Anlage nie
    await (hass.data.get(DATA_CAMERA_IMAGES) or CameraImages(hass)).async_remove_entry(entry_id)


def _clean_status(raw: Any) -> dict[str, dict[str, Any]]:
    """Der abgelegte Stand der Prüfung, jeder Wert einzeln."""
    out: dict[str, dict[str, Any]] = {}
    for entity_id, item in (raw.items() if isinstance(raw, dict) else ()):
        if not isinstance(entity_id, str) or not _CAMERA_ID.match(entity_id) or not isinstance(item, dict):
            continue
        fails = item.get("fails")
        times = {k: item[k] if isinstance(item.get(k), str) and dt_util.parse_datetime(item[k]) is not None else None for k in ("checked", "ok", "since")}
        out[entity_id] = {**times, "fails": fails if type(fails) is int and 0 <= fails < 10**6 else 0, "off": item.get("off") is True}
    return out


class CameraEngine:
    """Die Kameras einer Anlage: Bilder im Alarm, Bild aufs Handy, Prüfung in Abständen."""

    def __init__(self, hass: HomeAssistant, entry: Any, controller: AlarmController, recorder: AlarmRecorder | None, notifier: Notifier | None, images: CameraImages) -> None:
        self.hass = hass
        self.entry = entry
        self.images = images
        self.cameras = cameras_of(entry.options)
        self.settings = settings_of(entry.options)
        images.limits[entry.entry_id] = self.settings["max_mb"] * 1024 * 1024
        self.vision = get_past_vision(hass, images)
        self.holds = get_holds(hass)
        self._ctl = controller
        self._recorder = recorder
        self._notifier = notifier
        self._store = _store(hass, entry.entry_id)
        self.status: dict[str, dict[str, Any]] = {}
        self._run: _Run | None = None
        self._armed_life = _Life()  # Bilder einer Aktion neben dem Alarm (scharf geschaltet, Verzögerung, Stiller Alarm): bis zum Deaktivieren
        self._sending: set[tuple[Any, ...]] = set()  # (Kamera, Phase, Anzahl, Abstand, Behalten, Empfänger), wofür gerade Bilder unterwegs sind
        self._last_state: str | None = None
        self._tasks: set[asyncio.Task] = set()
        self._checking: asyncio.Task | None = None
        self._unsubs: list[CALLBACK_TYPE] = []
        self._unsub_sensors: CALLBACK_TYPE | None = None
        self._started = dt_util.utcnow()

    # ----- Lebenszyklus -----

    async def async_load(self) -> None:
        """Stand der Prüfung: aus dem Speicher (Neuladen), sonst aus der Ablage (Neustart). Nur für Kameras, die es noch gibt."""
        known = self.hass.data.setdefault(DATA_CAMERA_STATUS, {})
        status = known.get(self.entry.entry_id)
        if status is None:
            status = _clean_status(await self._store.async_load()) if self.cameras else {}
        used = {c["entity_id"] for c in self.cameras if c["check"]}
        self.images.forget_last({c["entity_id"] for e in self.hass.config_entries.async_entries(DOMAIN) for c in cameras_of(e.options)})
        self.status = known[self.entry.entry_id] = {k: v for k, v in status.items() if k in used}

    @callback
    def async_start(self) -> None:
        """Nach der Aufzeichnung (sie legt den Alarm an) und vor den Alarmaktionen. Nur anmelden und Aufgaben anlegen, nie warten."""
        entry_id = self.entry.entry_id
        if self._recorder is not None:
            self._recorder.image_count = lambda record_id: self.images.count(entry_id, record_id)
            self._recorder.film_mark = lambda record_id: self.images.film_mark(entry_id, record_id)
            self._recorder.on_removed = lambda record_id: self.images.async_drop_recording(entry_id, record_id)
            self.images.on_change[entry_id] = self._recorder.images_changed
            self.prune()
            self._mark_entry_only()
        running = self._ctl.state in _RUNNING and self._recorder is not None and self._recorder.current
        self.images.async_drop_memory(entry_id, record_key(running.get("id")) if running else None)
        self._spawn(partial(self._finish_left, record_key(running.get("id")) if running else None), "completing films")
        if not self.cameras:
            return
        self._last_state = str(self._ctl.state)
        self._unsubs.append(self._ctl.add_listener(self._on_change))
        self.vision.listeners[entry_id] = self._good
        self._past()
        if self.settings["check"] and any(c["check"] for c in self.cameras):
            self._unsubs.append(async_track_time_interval(self.hass, self._tick, timedelta(seconds=CAMERA_CHECK_TICK)))
        self._check_begin()

    @callback
    def async_sorted(self) -> None:
        """Nur die Reihenfolge ist anders (`only_sorted`): dieselben Kameras, alles läuft weiter."""
        self.cameras = cameras_of(self.entry.options)

    async def async_stop(self) -> None:
        """
        Entladen: auf keine Kamera warten. Was noch läuft, sieht, dass sein Lauf zu Ende ist, und verwirft sein Ergebnis. Die Bilder einer laufenden
        Eingangsverzögerung bleiben im Speicher: nach dem Neuladen geht es mit ihnen weiter (`_begin`), sonst räumt der nächste Start sie weg.
        """
        for unsub in self._unsubs:
            unsub()
        self._unsubs = []
        self._armed_life.over.set()
        self._end_run(unloading=True)
        self.vision.listeners.pop(self.entry.entry_id, None)
        self.vision.release(self.entry.entry_id)
        for task in (*self._tasks, *([self._checking] if self._checking else [])):
            task.cancel()
        self.images.on_change.pop(self.entry.entry_id, None)
        # Festgehaltene Bilder gehören keiner Anlage; mit der letzten, die geladen ist, gehen sie
        if not any(e.state is ConfigEntryState.LOADED for e in self.hass.config_entries.async_entries(DOMAIN) if e is not self.entry):
            self.holds.release()
        if self.cameras:
            await self._store.async_save(self.status)

    def prune(self) -> None:
        """
        Aufbewahrung (beim Laden und einmal am Tag). Nur, wenn das Protokoll wirklich gelesen ist: liess es sich nicht lesen, kennt die Aufzeichnung keinen
        Alarm, und alle Bilder gälten als verwaist.
        """
        if self._recorder is not None and self._recorder.loaded:
            known = {str(r.get("id")) for r in self._recorder.recordings}
            self.images.async_prune(self.entry.entry_id, known, self.settings["keep_days"], dt_util.utcnow())

    @callback
    def _mark_entry_only(self) -> None:
        """
        Welche Filme gehören zu einer Eingangsverzögerung, die nie auslöste? Sie machen zuerst Platz (camera_store._old). Die Ablage kennt nur Ordner und Bilder,
        darum nach jedem Laden aus dem Protokoll; ohne lesbares Protokoll gilt nur das Alter.
        """
        if self._recorder is None or not self._recorder.loaded:
            return
        for record in self._recorder.recordings:
            entries = record.get("entries") or []
            triggered = any(isinstance(e, dict) and e.get("kind") == "state" and e.get("state") == AlarmControlPanelState.TRIGGERED for e in entries)
            if record.get("end") is not None and not triggered and (key := record_key(record.get("id"))):
                self.images.entry_only.add((self.entry.entry_id, key))

    async def _finish_left(self, running: str | None) -> None:
        """
        Bildgruppen, aus denen noch kein Film wurde (Home Assistant wurde während eines Alarms beendet): jetzt. Nie die des laufenden Alarms, er macht es selbst.
        """
        for key, cameras in list(self.images.clips.get(self.entry.entry_id, {}).items()):
            if key != running and (self.entry.entry_id, key) not in self.images.running and any(c.ext == "ts" for clips in cameras.values() for c in clips):
                record = next((r for r in (self._recorder.recordings if self._recorder is not None else []) if record_key(r.get("id")) == key), None)
                if record is not None:
                    await async_finish(self.hass, self.images, self.entry.entry_id, record["id"])

    # ----- PastVision -----

    def _looks_back(self, config: dict[str, Any]) -> bool:
        """Hält diese Kamera gerade ihre letzten Sekunden bereit?"""
        return self.settings["past"] and self.settings["past_seconds"] > 0 and config["past"] and (self.settings["past_always"] or self._ctl.state != AlarmControlPanelState.DISARMED)

    @callback
    def _past(self) -> None:
        """Das Rad jeder Kamera an- oder abmelden, je nach Einstellung und Zustand der Anlage."""
        for config in self.cameras:
            if self._looks_back(config):
                self.vision.want(self.entry.entry_id, config["entity_id"], self.settings["every"], self.settings["past_seconds"], video=self.settings["video"])
            else:
                self.vision.release(self.entry.entry_id, config["entity_id"])

    # ----- Alarm -----

    @callback
    def _on_change(self) -> None:
        state = self._ctl.state
        if str(state) == self._last_state:
            return
        self._last_state = str(state)
        self._past()
        if state == AlarmControlPanelState.DISARMED:
            self._armed_life.over.set()
            self._armed_life = _Life()
        if state not in _RUNNING:
            self._end_run()
            return
        if self._run is None:
            self._check_begin()
            return
        if state == AlarmControlPanelState.TRIGGERED:
            self._trigger(self._run, dt_util.utcnow())
            self._add_for({self._ctl.triggered_by})

    @callback
    def _check_begin(self) -> None:
        """Beginnt jetzt etwas? Im Alarm immer, in der Eingangsverzögerung nur, wenn es so eingestellt ist."""
        if self._ctl.state == AlarmControlPanelState.TRIGGERED or (self._ctl.state == AlarmControlPanelState.PENDING and self.settings["from_entry"]):
            self._begin()

    @callback
    def _begin(self) -> None:
        """Ein Alarm beginnt oder läuft nach einem Neuladen weiter: beides ergibt sich gleich, aus der Aufzeichnung und dem Automaten."""
        now = dt_util.utcnow()
        record = self._recorder.current if self._recorder is not None else None
        run = self._run = _Run(record, (dt_util.parse_datetime(str(record.get("start"))) if record else None) or now)
        if record is not None and (key := record_key(record.get("id"))):
            self.images.running.add((self.entry.entry_id, key))
        entries = [e for e in (record or {}).get("entries") or [] if isinstance(e, dict)]
        # Auch wer vor dem Neuladen oder in der Eingangsverzögerung angesprochen hat; zu wem schon ein Bild hinausging, bekommt keines mehr
        sensors = {self._ctl.triggered_by, *(e.get("sensor") for e in entries if e.get("kind") == "sensor" and e.get("to") == STATE_ON)}
        # Die Aktionen vor dem Neuladen, in derselben Reihenfolge wie damals (`order` eines Bilds zählt sie ab 0). Nur die des Alarms selbst, nie ein Test
        for entry in entries:
            if entry.get("kind") == "step" and entry.get("step") == "camera" and not entry.get("test") and not entry.get("phase") and (order := order_of(entry)) not in run.orders:
                run.orders.append(order)
        run.again = list(run.orders)
        # Einträge bis 2.50.0 kennen `order` nicht: dort gab es genau eine. None: ein Bild der Eingangsverzögerung, es zählt nicht für den Alarm
        run.sent = {(number, str(e.get("camera"))) for e in entries if e.get("kind") == "camera" and type(number := e.get("order", 0)) is int}
        if self._ctl.state == AlarmControlPanelState.TRIGGERED:
            self._trigger(run, self._ctl.state_since or now)
        # Sensoren, die erst im Lauf des Alarms ansprechen: nur für Kameras mit einer Auswahl, die übrigen machen von Anfang an mit
        if watched := sorted({s for c in self.cameras if not c["all"] for s in c["sensors"]}):
            self._unsub_sensors = async_track_state_change_event(self.hass, watched, self._on_sensor)
        late = run.triggered is not None and now - run.triggered > PUSH_LATE
        self._add_for(sensors, late)
        # Aktionen mit gewählten Kameras hängen an keinem Sensor: was vor dem Neuladen nicht mehr hinausging, folgt hier
        for number, order in enumerate([] if late else run.orders):
            for entity_id in order["cameras"]:
                if (number, entity_id) not in run.sent and any(c["entity_id"] == entity_id for c in self.cameras):
                    self._spawn(partial(self._deliver, order, entity_id, run, number), "sending the images")

    @callback
    def _trigger(self, run: _Run, when: datetime) -> None:
        """Der Alarm hat ausgelöst: die Zeit der Kameras beginnt neu, die Bilder der Eingangsverzögerung kommen auf den Datenträger."""
        run.triggered = when
        self._spawn(partial(self._flush, run), "storing the images of the entry delay")
        for camera in run.cameras.values():
            camera.since = when

    async def _flush(self, run: _Run) -> None:
        try:
            if run.record is not None:
                await self.images.async_flush(self.entry.entry_id, run.record["id"])
        finally:
            run.flushed.set()

    @callback
    def _on_sensor(self, event: Event[EventStateChangedData]) -> None:
        new, old = event.data["new_state"], event.data["old_state"]
        if new is not None and new.state == STATE_ON and (old is None or old.state != STATE_ON):
            self._add_for({event.data["entity_id"]})

    @callback
    def _add_for(self, sensors: set[str | None], late: bool = False) -> None:
        """
        Die Kameras, die zu einem dieser Sensoren gehören, machen ab jetzt mit. Ohne Sensor (von Hand ausgelöst) nur die für alle Sensoren. `late`: der Alarm
        läuft nach einem Neustart schon lange, es gehen keine Bilder mehr aufs Handy.
        """
        if (run := self._run) is None or run.stopped:
            return
        for config in self.cameras:
            entity_id = config["entity_id"]
            if entity_id in run.cameras or not (config["all"] or sensors & set(config["sensors"])):
                continue
            now = dt_util.utcnow()
            camera = run.cameras[entity_id] = _Camera(entity_id, run.triggered or now, now)
            if self.settings["past"] and run.record is not None:  # auch eine Kamera ohne die Zeit davor (Batterie) nimmt ab dem Alarm auf
                back = self.settings["past_seconds"] if self._looks_back(config) else 0
                self._spawn(partial(self._capture, run, camera, back), "taking images")
            for number, order in enumerate(run.orders if run.triggered is not None and not late else []):
                if not order["cameras"] and (number, entity_id) not in run.sent:
                    self._spawn(partial(self._deliver, order, entity_id, run, number), "sending the images")

    @callback
    def _end_run(self, unloading: bool = False) -> None:
        """
        Der Alarm ist vorbei (oder die Anlage entlädt): kein Bild mehr. Hat er nie ausgelöst, verschwinden seine Bilder (sie liegen nur im Speicher), ausser
        der Film soll auch dann bleiben (`keep_entry`, 2.57.0): dann kommen sie jetzt auf den Datenträger.
        """
        if self._unsub_sensors is not None:
            self._unsub_sensors()
            self._unsub_sensors = None
        run, self._run = self._run, None
        if run is None:
            return
        run.unloading = unloading
        run.over.set()
        key = record_key(run.record.get("id")) if run.record is not None else None
        if key is None or unloading:
            return
        if run.triggered is None and self.settings["keep_entry"]:
            self.images.entry_only.add((self.entry.entry_id, key))
            self._spawn(partial(self._store_entry, run, key), "storing the images of the entry delay")
            return
        self.images.running.discard((self.entry.entry_id, key))
        if run.triggered is None:
            self.images.async_drop(self.entry.entry_id, key)
        elif self._recorder is not None:
            self._recorder.images_changed()

    async def _store_entry(self, run: _Run, key: str) -> None:
        """
        Rechtzeitig deaktiviert, und der Film soll bleiben: die Zeit davor und die Eingangsverzögerung kommen auf den Datenträger. Bis dahin gilt der Alarm als
        laufend, damit die Obergrenze ihn nicht wegräumt, während er geschrieben wird. Danach kommt nichts mehr dazu.
        """
        try:
            await self.images.async_flush(self.entry.entry_id, run.record["id"])
            await async_finish(self.hass, self.images, self.entry.entry_id, run.record["id"])
        finally:
            self.images.running.discard((self.entry.entry_id, key))
            if self._recorder is not None:
                self._recorder.images_changed()

    @callback
    def _spawn(self, job: Callable[[], Coroutine[Any, Any, None]], what: str) -> None:
        # Nicht sofort anlaufen (eager_start): im Zuhörer des Automaten läuft nie Code einer fremden Kamera
        task = self.hass.async_create_background_task(self._guard(job, what), f"alarmageddon cameras {self.entry.entry_id}", eager_start=False)
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    async def _guard(self, job: Callable[[], Coroutine[Any, Any, None]], what: str) -> None:
        try:
            await job()
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001 - die Kameras sind Zusatz, nie ein Fehler in den Alarm
            _LOGGER.exception("%s: %s failed", self.entry.title, what)

    async def _capture(self, run: _Run, camera: _Camera, back: float) -> None:
        """
        Bilder fürs Protokoll, bis die Zeit um ist oder der Alarm endet. Mit PastVision beginnen sie `back` Sekunden, bevor die Kamera dazukam; nach einem
        Neuladen mitten im Alarm geht es dort weiter, wo die Bilder aufhörten.

        Mit Video (2.59.0) kommt daneben der Mitschnitt des Rads in die Ablage, Bildgruppe um Bildgruppe; am Ende wird daraus der Film. Die Bilder sind dann
        die Vollbilder der Kamera: Vorschau, und was ein Gerät zeigt, bis es das Video hat.
        """
        every, limit, video = self.settings["every"], timedelta(seconds=self.settings["seconds"]), self.settings["video"]
        entry_id, record_id, name = self.entry.entry_id, run.record["id"], camera.entity_id.removeprefix("camera.")
        stored = self.images.listing(entry_id, record_id).get(name)
        seen = run.start + timedelta(milliseconds=stored[-1].ms) if stored else camera.joined - timedelta(seconds=back)
        clips = self.images.clip_listing(entry_id, record_id).get(name)
        # Nach einem Neuladen dort weiter, wo das Video aufhörte (ein fertiger Film endet eine Bildgruppe nach seinem letzten Vollbild)
        taped = (_Taped(run.start + timedelta(milliseconds=clips[-1].ms + max(0, clips[-1].length - 500)), False) if clips
                 else _Taped(camera.joined - timedelta(seconds=back), True))
        kept: datetime | None = None
        # Drei Takte zurück: schreibt der Datenträger langsam, geht kein Bild verloren
        with self.vision.wanted(camera.entity_id, every, max(back, 3 * every), video):
            while not run.stopped:
                for frame in self.vision.since(camera.entity_id, seen):
                    if run.stopped:
                        break
                    seen = frame.when
                    # Mit Video gilt der Takt nicht (das Panel zeigt ihn dann auch nicht): die Bilder sind nur die Vorschau
                    gap = min(every, PREVIEW_EVERY) if self.vision.taping(camera.entity_id) else every
                    if kept is not None and (frame.when - kept).total_seconds() < gap * 0.8:
                        continue  # das Rad dreht für jemand anderen schneller
                    if frame.when - camera.since < limit:
                        await self._keep(run, camera, *frame)
                        kept = frame.when
                if video:
                    await self._keep_tape(run, camera, taped, limit)
                if run.stopped or (run.triggered is not None and dt_util.utcnow() - camera.since >= limit):
                    break  # seit dem Auslösen genug; in der Eingangsverzögerung wartet sie auf das Auslösen, dann beginnt ihre Zeit neu
                if await self._next(run, camera.entity_id, seen, CAMERA_TIMEOUT) is None:
                    await run.pause(min(1, every))  # nie ohne Pause fragen, auch wenn das Rad steht (Home Assistant beendet sich)
            if video and run.triggered is not None and not run.unloading:
                # Das Ende: auch die laufende Bildgruppe, so weit sie da ist. Dann wird aus allem der Film. Wer rechtzeitig deaktiviert hat, hinterlässt hier
                # nichts mehr (`_end_run` löscht oder legt ab, was da ist)
                await self._keep_tape(run, camera, taped, limit, last=True)
                await async_finish(self.hass, self.images, entry_id, record_id, camera.entity_id)

    async def _keep_tape(self, run: _Run, camera: _Camera, taped: _Taped, limit: timedelta, last: bool = False) -> None:
        """Die Bildgruppen, die seit dem letzten Mal fertig wurden, zum Alarm legen. Liegt genug da, wird daraus schon ein Stück Film."""
        entry_id, record_id, name = self.entry.entry_id, run.record["id"], camera.entity_id.removeprefix("camera.")
        for gop in self.vision.tape(camera.entity_id, taped.after, with_open=last, reaching=taped.reaching):
            memory = run.triggered is None
            if (memory and run.stopped) or (not memory and gop.when - camera.since >= limit):
                return
            if not memory:
                await run.flushed.wait()
            await self.images.async_add_clip(entry_id, record_id, camera.entity_id, round((gop.when - run.start).total_seconds() * 1000), gop.data, memory)
            taped.after, taped.reaching = gop.when, False
        parts = [c for c in self.images.clip_list(entry_id, record_key(record_id) or "", name) if c.ext == "ts" and c.data is None]
        if not last and len(parts) > 1 and parts[-1].ms - parts[0].ms >= CAMERA_TAPE_SEGMENT * 1000:
            await async_finish(self.hass, self.images, entry_id, record_id, camera.entity_id, final=False)

    async def _next(self, life: _Life, entity_id: str, after: datetime, seconds: float) -> Frame | None:
        """Das nächste Bild der Kamera; None: es kam keines, oder es gilt nicht mehr (dann gleich, auch wenn die Kamera hängt)."""
        waiting = asyncio.ensure_future(self.vision.async_next(entity_id, after, seconds))
        over = asyncio.ensure_future(life.over.wait())
        try:
            await asyncio.wait({waiting, over}, return_when=asyncio.FIRST_COMPLETED)
            return None if life.stopped else waiting.result()
        finally:
            waiting.cancel()
            over.cancel()

    async def _keep(self, run: _Run, camera: _Camera, when: datetime, data: bytes) -> None:
        record_id = run.record["id"]
        memory = run.triggered is None
        if not memory:
            await run.flushed.wait()
        ms = round((when - run.start).total_seconds() * 1000)  # negativ: vor dem Alarm (PastVision)
        await self.images.async_add(self.entry.entry_id, record_id, camera.entity_id, ms, data, memory)

    # ----- Aktion "Kamerabilder ans Handy" -----

    @callback
    def async_send(self, step: dict[str, Any], phase: str, sensor: str | None = None, *, trigger: str | None = None, once: bool = False) -> asyncio.Task:
        """
        Die Aktion ausführen: nur eine Aufgabe anlegen, der Ablauf wartet nie auf eine Kamera. `phase` ist "alarm" oder die Liste, in der der Schritt steht.
        Nur im Test: `trigger` (der getestete Modus) und `once` (je Kamera ein einziges Bild). Ein Test nimmt ohne Auswahl alle Kameras, es hat ja kein Sensor
        angesprochen; mit seinem Ende bricht er die Aufgabe ab (workflow._camera). Ihr Ergebnis zählt nur für den Testlauf.
        """
        task = self.hass.async_create_background_task(self._send(order_of(step), phase, sensor, trigger, once), f"alarmageddon camera images {self.entry.entry_id}", eager_start=False)
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)
        return task

    async def _send(self, order: dict[str, Any], phase: str, sensor: str | None, trigger: str | None, once: bool) -> dict[str, Any]:
        """Erst hier, nicht im Aufruf: die Aktion kann laufen, bevor die Kameras selbst vom Alarm erfahren haben (sie sind der letzte Zuhörer)."""
        try:
            number, known = None, [c["entity_id"] for c in self.cameras]
            if trigger is not None:
                life = _Life()
                wanted = order["cameras"] or known
            elif phase == "alarm":
                if (run := self._run) is None or run.triggered is None or run.stopped:
                    return {"result": "over"}
                life = run
                again = order in run.again and asyncio.get_running_loop().time() - run.begun < CAMERA_FILM_START
                if again:
                    run.again.remove(order)
                if order not in run.orders:
                    run.orders.append(order)
                number = run.orders.index(order)
                wanted = [c for c in order["cameras"] or run.cameras if not (again and (number, c) in run.sent)]
            else:
                life = self._armed_life if phase not in ("after", "disarmed") else _Life()  # nach dem Deaktivieren endet die Aktion mit ihrem letzten Bild
                wanted = order["cameras"] or ([c["entity_id"] for c in self.cameras if c["all"] or sensor in c["sensors"]] if phase in SENSOR_PHASES else known)
            # Nur Kameras, die es hier (noch) gibt: wer eine aus der Anlage entfernt, will von ihr nichts mehr
            wanted = [c for c in wanted if c in known]
            if not wanted:
                return {"result": "no_camera"}
            results = await asyncio.gather(*(self._deliver(order, c, life, number, phase, trigger, once) for c in wanted), return_exceptions=True)
            for error in [r for r in results if isinstance(r, Exception)]:
                _LOGGER.error("%s: sending the images of a camera failed", self.entry.title, exc_info=error)
            bad = next((c for c, r in zip(wanted, results, strict=True) if r is not True), None)
            return {"result": "ok"} if bad is None else {"result": "camera", "entity": bad}
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001 - die Kameras sind Zusatz, nie ein Fehler in den Alarm
            _LOGGER.exception("%s: sending the camera images failed", self.entry.title)
            return {"result": "error"}

    async def _deliver(self, order: dict[str, Any], entity_id: str, life: _Life, number: int | None, phase: str = "alarm", trigger: str | None = None, once: bool = False) -> bool:
        """
        Die Bilder einer Kamera, eines nach dem anderen. Gilt es nicht mehr (deaktiviert, Test zu Ende), kommt keines mehr. Schickt dieselbe Aktion einem
        Empfänger gerade schon Bilder dieser Kamera (zwei Abläufe zugleich, eine Gruppe, die schneller wiederholt), geht nicht dasselbe noch einmal. Kam ein Bild hinaus?
        """
        if self._notifier is None:
            return False
        same = (entity_id, phase, order["images"], order["gap"], order["keep"])  # eine Aktion mit anderen Angaben ist eine andere: sie geht immer hinaus
        targets = [t for t in self._notifier.camera_targets(order["targets"], phase, trigger) if (*same, t) not in self._sending]
        if not targets:
            return True
        busy = {(*same, t) for t in targets}
        self._sending |= busy
        count, sent, test = 1 if once else order["images"], False, trigger is not None
        try:
            with self.vision.wanted(entity_id, self.settings["every"]):
                for turn in range(count):
                    if turn:
                        await life.pause(order["gap"])
                    if life.stopped:
                        return sent
                    # Steht die Verbindung schon (PastVision), ist das Bild sofort da
                    frame = await self._next(life, entity_id, dt_util.utcnow() - timedelta(seconds=1), TEST_WAIT if test else CAMERA_FILM_START)
                    if life.stopped:
                        return sent
                    if frame is None or not self._notifier.send_camera(entity_id, frame.data, frame.when, self.images, targets, phase="test" if test else phase, single=order["keep"]):
                        continue
                    if not sent and not test:
                        if number is not None and self._run is life:
                            self._run.sent.add((number, entity_id))
                        self._ctl.record("camera", camera=entity_id, name=self.name(entity_id), images=count, order=number)
                    sent = True
        finally:
            self._sending -= busy
        return sent

    def name(self, entity_id: str) -> str:
        """Wie die Meldungen: der Anzeigename der Kamera (2.49.0), sonst ihr Name in Home Assistant."""
        return notify_name(self.hass, entity_id)

    # ----- Bilder aus dem Film -----

    @callback
    def async_film_images(self, record_id: str, camera: str) -> dict[str, Any]:
        """
        Ein Gerät kann das Video eines Alarms nicht abspielen: aus dem Film werden Bilder, dicht genug für einen Film aus Bildern (höchstens eine halbe
        Sekunde Abstand). Einmal gerechnet, bleiben sie beim Alarm. Zurück kommt der Stand: none (kein Video), running, done oder failed.
        """
        entry_id, key, name = self.entry.entry_id, record_key(record_id) or "", camera.removeprefix("camera.")
        films = [c for c in self.images.clip_list(entry_id, key, name) if c.ext == "mp4" and c.length > 0]
        if not films:
            return {"state": "none", "percent": 0}
        every = min(self.settings["every"], FILM_IMAGES_EVERY)
        job_key = (entry_id, key, name, *(c.name for c in films))
        jobs = get_jobs(self.hass)
        shots = self.images.listing(entry_id, record_id).get(name, [])
        # Schon gerechnet, auch vor einem Neustart? Dann liegen in jedem Film fast so viele Bilder, wie der Takt verlangt
        if job_key not in jobs.jobs and all(sum(c.ms <= s.ms <= c.ms + c.length for s in shots) >= 0.7 * c.length / 1000 / every for c in films):
            return {"state": "done", "percent": 100}

        async def keep(ms: int, data: bytes) -> bool:
            return await self.images.async_add(entry_id, record_id, camera, ms, data)

        return jobs.start(job_key, [(self.images.folder(entry_id, key, name) / c.name, c.ms, c.length) for c in films], every, keep).public()

    # ----- Ein Bild holen -----

    async def async_fetch(self, entity_id: str) -> bytes:
        """Ein Bild für Prüfung und Testbild: vom Rad, wenn es dreht, sonst einzeln. Wirft CameraError."""
        if self.vision.turning(entity_id):
            frame = await self.vision.async_next(entity_id, dt_util.utcnow() - timedelta(seconds=2), CAMERA_TIMEOUT)
            if frame is not None:
                return frame.data
        last = self.images.last(entity_id)
        data = await async_still(self.hass, self.images.fetching, entity_id, last[0] if last else None)
        now = dt_util.utcnow()
        self.images.note_last(entity_id, data, now)
        self._good(entity_id, now)
        return data

    def recipients(self) -> list[str]:
        """Wer im Alarm das Bild bekommt (für das Panel)."""
        return self._notifier.camera_recipients() if self._notifier is not None else []

    async def async_test(self, entity_id: str, targets: list[str] | None = None) -> list[str]:
        """
        Testbild an die gewählten Empfänger, ohne Wahl an die des Bilds im Alarm. Wirft CameraError; leere Liste: niemand eingerichtet oder keiner der Dienste
        existiert.
        """
        data = await self.async_fetch(entity_id)
        return self._notifier.send_camera(entity_id, data, dt_util.utcnow(), self.images, self.recipients() if targets is None else targets, phase="test") if self._notifier is not None else []

    # ----- Prüfen -----

    def problems(self) -> list[dict[str, Any]]:
        """Kameras, die nach der eingestellten Zahl Prüfungen kein Bild liefern (für Selbsttest und Panel)."""
        if not self.settings["check"]:
            return []
        return [{"entity_id": k, "since": v.get("since")} for k, v in self.status.items() if v["fails"] >= self.settings["fails"]]

    def public(self) -> dict[str, dict[str, Any]]:
        """Stand je Kamera für das Panel."""
        bad = {p["entity_id"] for p in self.problems()}
        out = {}
        for config in self.cameras:
            entity_id = config["entity_id"]
            last = self.images.last(entity_id)
            out[entity_id] = {**self.status.get(entity_id, {"checked": None, "ok": None, "since": None, "fails": 0}), "problem": entity_id in bad,
                              "past": self.vision.turning(entity_id) and self._looks_back(config), "gap": self.vision.gap(entity_id), "behind": self.vision.behind(entity_id),
                              "video": self.vision.taping(entity_id), "video_off": self.vision.video_off(entity_id), "off": is_off(self.hass, entity_id), "last": last[2].isoformat() if last else None}
        return out

    @callback
    def _tick(self, now: datetime) -> None:
        """Ist eine Kamera fällig? Nie während eines Alarms (die Kameras haben dann anderes zu tun) und nicht gleich nach dem Start."""
        if self._run is not None or (self._checking is not None and not self._checking.done()) or self.hass.state is not CoreState.running:
            return
        if self._starting():
            return
        after = timedelta(minutes=self.settings["check_minutes"])
        due = [c["entity_id"] for c in self.cameras if c["check"] and self._is_due(c["entity_id"], now, after)]
        if due:
            self._checking = self.hass.async_create_background_task(self._guard(partial(self.async_check, due), "checking the cameras"), f"alarmageddon camera check {self.entry.entry_id}")

    def _starting(self) -> bool:
        """Kurz nach dem Start von Home Assistant verbinden sich die Kameras erst; ein Neuladen der Anlage im Betrieb wartet nicht noch einmal."""
        first = self.hass.data.setdefault(f"{DATA_CAMERA_STATUS}_since", self._started)
        return (dt_util.utcnow() - first).total_seconds() < CAMERA_CHECK_START

    def _is_due(self, entity_id: str, now: datetime, after: timedelta) -> bool:
        checked = dt_util.parse_datetime(str(self.status.get(entity_id, {}).get("checked") or ""))
        return checked is None or now - checked >= after - timedelta(seconds=CAMERA_CHECK_TICK / 2) or checked > now

    async def async_check(self, cameras: list[str]) -> None:
        """Eine Kamera nach der anderen; beginnt inzwischen ein Alarm, hört die Prüfung auf."""
        before = {p["entity_id"] for p in self.problems()}
        for entity_id in cameras:
            if self._run is not None:
                return
            try:
                await self.async_fetch(entity_id)
            except CameraError as err:
                self._bad(entity_id, err.code)
        self._store.async_delay_save(lambda: self.status, 2)
        if {p["entity_id"] for p in self.problems()} != before and (selftest := self.hass.data.get(DATA_SELFTEST)) is not None:
            selftest.async_schedule()

    def _checks(self, entity_id: str) -> bool:
        return any(c["entity_id"] == entity_id and c["check"] for c in self.cameras)

    @callback
    def _good(self, entity_id: str, now: datetime) -> None:
        """Jedes Bild zählt, auch das eines Alarms oder Tests: die Kamera liefert."""
        if not self._checks(entity_id):
            return
        was = self.status.get(entity_id, {}).get("fails", 0)
        self.status[entity_id] = {"checked": now.isoformat(), "ok": now.isoformat(), "since": None, "fails": 0, "off": False}
        if was >= self.settings["fails"] and (selftest := self.hass.data.get(DATA_SELFTEST)) is not None:
            selftest.async_schedule()

    @callback
    def _bad(self, entity_id: str, code: str) -> None:
        now = dt_util.utcnow()
        old = self.status.get(entity_id) or {"ok": None, "since": None, "fails": 0}
        if code == "off":
            # Ausgeschaltet ist kein Fehler: die Zählung beginnt neu
            self.status[entity_id] = {"checked": now.isoformat(), "ok": old["ok"], "since": None, "fails": 0, "off": True}
            return
        since = old["since"]
        if since is None:
            state = self.hass.states.get(entity_id)
            since = (state.last_changed if state is not None and state.state == STATE_UNAVAILABLE else now).isoformat()
        self.status[entity_id] = {"checked": now.isoformat(), "ok": old["ok"], "since": since, "fails": old["fails"] + 1, "off": False}


@callback
def _engines(hass: HomeAssistant) -> list[CameraEngine]:
    return [e.runtime_data.cameras for e in hass.config_entries.async_entries(DOMAIN) if e.state is ConfigEntryState.LOADED and e.runtime_data.cameras is not None]


@callback
def engine_of(hass: HomeAssistant, entity_id: str) -> CameraEngine | None:
    """Die erste geladene Anlage, zu der diese Kamera gehört; None: keine, dann gibt es auch kein Bild."""
    return next((e for e in _engines(hass) if any(c["entity_id"] == entity_id for c in e.cameras)), None)


@callback
def past_films(hass: HomeAssistant) -> dict[str, list[Frame]]:
    """Was PastVision in diesem Moment von jeder Kamera aller Anlagen bereithält (2.53.0). Ohne `await`: nur so zeigen alle denselben Zeitraum."""
    now = dt_util.utcnow()
    kept = {c["entity_id"]: engine.vision.kept(c["entity_id"], now) for engine in _engines(hass) for c in engine.cameras}
    return {entity_id: frames for entity_id, frames in kept.items() if frames}


@callback
def past_tapes(hass: HomeAssistant) -> dict[str, list[Gop]]:
    """Der Mitschnitt derselben Zeit je Kamera (2.59.0), soweit ihr Rad mitschneidet. Im selben Atemzug wie `past_films` aufrufen."""
    now = dt_util.utcnow()
    tapes = {c["entity_id"]: engine.vision.tape_kept(c["entity_id"], now) for engine in _engines(hass) for c in engine.cameras}
    return {entity_id: gops for entity_id, gops in tapes.items() if gops}


async def async_live(hass: HomeAssistant, entity_id: str, after: datetime, once: bool) -> tuple[str, tuple[datetime, bytes] | None]:
    """
    Ein Bild für das Panel: (Grund, warum es keines gibt, Bild). Nur Kameras einer Anlage. `once` (Kacheln der Übersicht): das Bild des Rads, wenn es dreht,
    sonst das letzte oder ein einzelnes; das Rad dreht deswegen nicht weiter (Kamera mit Batterie).
    """
    if (engine := engine_of(hass, entity_id)) is None:
        return "missing", None
    try:
        if not once:
            frame = await engine.vision.async_watch(entity_id, max(after, dt_util.utcnow() - timedelta(seconds=CAMERA_LIVE_AGE)))
            return "timeout", tuple(frame) if frame is not None else None
        last = engine.images.last(entity_id)
        if last is None or is_off(hass, entity_id) or (dt_util.utcnow() - last[2]).total_seconds() > CAMERA_LIVE_AGE:
            await engine.async_fetch(entity_id)
            last = engine.images.last(entity_id)
        return "failed", (last[2], last[0]) if last is not None else None
    except CameraError as err:
        return err.code, None
