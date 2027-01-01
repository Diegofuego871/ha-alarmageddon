"""
Testlauf über alle Phasen (2.44.0, Wunsch des Nutzers 2026-12-29: "wirklich alles durchtesten").

Bis 2.43.0 führte "Testen" nur die Schritte bei einem Alarm aus. Ein Testlauf geht die gewählten Phasen in der Reihenfolge eines echten Alarms durch, mit den
festen Meldungen, und hält je Schritt fest, was geschah. Er führt nichts selbst aus: jeder Schritt läuft als Test über den WorkflowRunner, also mit derselben
Aufsicht, demselben Zurückstellen und demselben Vorrang des Alarms wie bisher der Test eines einzelnen Schritts.

Zwei Arten:
- "step" (Schritt für Schritt): jeder Schritt für sich, höchstens TEST_STEP_MAX Sekunden, dann stehen seine Geräte wieder wie vorher. Wartezeiten und
  Wiederholungen entfallen: im alten Test kamen Schritte nach einer langen Wartezeit nie an die Reihe (er endete nach 60 s).
- "real" (wie im Alarm): die Schritte einer Phase mit ihren Wartezeiten und Wiederholungen, höchstens TEST_SECONDS je Phase.

Sicherheit: ein echter Alarm, Scharfschalten, eine Verzögerung, Deaktivieren und ein stiller Alarm beenden den Testlauf sofort (`abort`), ihre Aktionen warten
nie auf ihn. Der Testlauf ändert nie den Zustand der Anlage und speichert nichts; nach einem Neuladen oder Neustart ist er weg.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable
import logging
from typing import Any, Final
import uuid

import voluptuous as vol
from homeassistant.const import STATE_UNAVAILABLE
from homeassistant.core import callback

from .const import TEST_SECONDS, WORKFLOW_ALWAYS
from .schemas import (
    active_steps,
    step_list,
    valid_after_step,
    valid_armed_step,
    valid_arming_step,
    valid_disarmed_step,
    valid_entry_step,
    valid_report_step,
    valid_step,
)

_LOGGER = logging.getLogger(__name__)

TEST_STEP_MAX: Final = 10  # Schritt für Schritt: so lange läuft ein Schritt höchstens (Ton, Blinken, Rückgängig nach einer Zeit)
TEST_HOLD: Final = 4  # so lange bleibt ein geschaltetes Gerät mindestens so stehen, damit man es sieht
TEST_HOLD_SHORT: Final = 1  # Meldungen und Quittieren: nur ein Moment, damit der Fortschritt lesbar bleibt
TEST_REF: Final = "test_ref"  # Kennung eines Schritts im Testlauf; steht nur in den Schritten eines Testlaufs, nie in gespeicherten
SOUNDS: Final = ("sound", "chime", "dechime", "prealarm")

# Phasen in der Reihenfolge eines echten Alarms: Prüfung ihrer Schritte und ihre feste Meldung. "Immer aktiv" wird nie scharf geschaltet
PHASES: Final[dict[str, tuple[Any, str | None]]] = {
    "arming": (valid_arming_step, None),
    "armed": (valid_armed_step, "armed"),
    "report": (valid_report_step, "sensor_report"),
    "entry": (valid_entry_step, "pending"),
    "alarm": (valid_step, None),
    "end": (valid_after_step, "end"),
    "disarmed": (valid_disarmed_step, "disarmed"),
}
ALWAYS_PHASES: Final = ("report", "alarm", "end")
_REF = vol.All(str, vol.Match(r"^[a-z0-9:]{1,24}\Z"))


def _phase(name: str) -> Any:
    return vol.Schema({
        vol.Required("phase"): name,
        vol.Optional("notice"): _REF,
        vol.Optional("steps", default=[]): step_list(PHASES[name][0]),
        # Kennung je Schritt, in der Reihenfolge der Liste; die Schritte einer Gruppe zählen einzeln, die Gruppe selbst nicht
        vol.Optional("refs", default=[]): [_REF],
    })


_PHASE_SCHEMAS = {name: _phase(name) for name in PHASES}


def valid_phase(value: Any) -> dict[str, Any]:
    """Eine Phase eines Testlaufs, wie das Panel sie schickt."""
    if not isinstance(value, dict) or not isinstance(value.get("phase"), str) or value["phase"] not in PHASES:
        raise vol.Invalid("unknown phase")
    phase = _PHASE_SCHEMAS[value["phase"]](value)
    if len(_leaves(phase["steps"])) != len(phase["refs"]):
        raise vol.Invalid("every step needs one reference")
    if "notice" in phase and PHASES[phase["phase"]][1] is None:
        raise vol.Invalid("this phase has no fixed message")
    return phase


def valid_phases(value: Any) -> list[dict[str, Any]]:
    phases = vol.All([valid_phase], vol.Length(min=1, max=len(PHASES)))(value)
    names = [phase["phase"] for phase in phases]
    refs = [ref for phase in phases for ref in ([phase["notice"]] if "notice" in phase else []) + phase["refs"]]
    if len(set(names)) != len(names) or len(set(refs)) != len(refs):
        raise vol.Invalid("a phase or a reference appears twice")
    if not refs:
        raise vol.Invalid("nothing to test")
    return sorted(phases, key=lambda phase: list(PHASES).index(phase["phase"]))


def _leaves(steps: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Die einzelnen Schritte einer Liste, Gruppen aufgelöst. Dieselben Objekte, keine Kopien (die Kennung wird hineingeschrieben)."""
    return [item for step in steps for item in (step["steps"] if step.get("type") == "group" else [step])]


class _Item:
    """Ein Schritt oder eine feste Meldung im Testlauf."""

    def __init__(self, ref: str, phase: str, step: dict[str, Any] | None) -> None:
        self.ref = ref
        self.phase = phase
        self.step = step  # None: die feste Meldung der Phase
        self.state = "wait"  # wait, run, ok, bad, skip
        self.reason: str | None = None
        self.entity: str | None = None
        self.calls: set[str] = set()  # Aufrufe, auf deren Antwort der Schritt noch wartet (ohne Skripte: die dürfen dauern)
        self.over = False  # der Schritt selbst ist durch

    def as_dict(self) -> dict[str, Any]:
        return {"state": self.state, "reason": self.reason, "entity": self.entity}


class TestRun:
    """Ein Testlauf einer Anlage. Der letzte bleibt für die Anzeige des Ergebnisses im Speicher, bis ein neuer beginnt."""

    __test__ = False  # für pytest: keine Testklasse

    def __init__(self, runner: Any, trigger: str, mode: str, phases: list[dict[str, Any]], before: TestRun | None = None) -> None:
        self.id = uuid.uuid4().hex
        self.trigger = trigger
        self.mode = mode
        self.state = "run"  # run, done, stopped (vom Nutzer beendet), aborted (ein echtes Ereignis hatte Vorrang)
        self._runner = runner
        self._hass = runner.hass
        self._phases = phases
        self._skip = False
        self._idle = False
        self._wake = asyncio.Event()
        self._now: _Item | None = None
        self._task: asyncio.Task | None = None
        self._items: dict[str, _Item] = {}
        for phase in phases:
            if "notice" in phase:
                self._items[phase["notice"]] = _Item(phase["notice"], phase["phase"], None)
            for ref, step in zip(phase["refs"], _leaves(phase["steps"]), strict=True):
                step[TEST_REF] = ref
                self._items[ref] = _Item(ref, phase["phase"], step)
            # Deaktivierte Schritte laufen auch im Testlauf nie, in beiden Arten: es zählt dieselbe Liste wie im Alarm (active_steps)
            phase["steps"] = active_steps(phase["steps"])
            active = {step.get(TEST_REF) for step in _leaves(phase["steps"])}
            for ref in phase["refs"]:
                if ref not in active:
                    self._items[ref].state, self._items[ref].reason = "skip", "off"
        # "Nochmal" nach einem Testlauf: die Ergebnisse der übrigen Schritte bleiben stehen
        self._before = {ref: value for ref, value in before.results().items() if ref not in self._items} if before is not None and before.trigger == trigger else {}

    # ----- Stand für das Panel -----

    @property
    def active(self) -> bool:
        return self.state == "run"

    def results(self) -> dict[str, dict[str, Any]]:
        return {**self._before, **{ref: item.as_dict() for ref, item in self._items.items()}}

    def as_dict(self) -> dict[str, Any]:
        """Stand für das Panel: nur Kennungen, Zustände und Entitäten, nie Inhalte der Schritte."""
        return {"id": self.id, "trigger": self.trigger, "mode": self.mode, "state": self.state, "items": self.results()}

    # ----- Meldungen des WorkflowRunner zu einem Schritt -----

    @callback
    def began(self, ref: str) -> None:
        if (item := self._items.get(ref)) is None or item.state != "wait":
            return  # eine weitere Runde einer Gruppe
        item.state = "run"
        self._check(item)

    @callback
    def ended(self, ref: str) -> None:
        if (item := self._items.get(ref)) is not None:
            item.over = True
            if item.state == "run" and self.mode == "real":
                item.state = "ok"  # Schritt für Schritt bleibt das Gerät noch einen Moment so stehen: bis dahin läuft der Schritt (_settle)
            self._wake.set()

    @callback
    def failed(self, ref: str | None, reason: str, targets: Any = None) -> None:
        """Ein Aufruf dieses Schritts ist gescheitert. Der erste Grund zählt ("nicht erreichbar" sagt mehr als der Fehler danach)."""
        if ref is None or (item := self._items.get(ref)) is None or item.state in ("bad", "skip"):
            return
        names = [t for t in ([targets] if isinstance(targets, str) else targets or []) if isinstance(t, str)]
        item.state, item.reason, item.entity = "bad", reason, names[0] if len(names) == 1 else None
        self._wake.set()

    @callback
    def calling(self, ref: str | None, label: str, on: bool) -> None:
        if ref is None or (item := self._items.get(ref)) is None or label.startswith("script."):
            return
        (item.calls.add if on else item.calls.discard)(label)
        self._wake.set()

    @callback
    def watch(self, ref: str | None, task: asyncio.Task | None, what: str = "healthcheck") -> None:
        """Aufruf eines HealthCheck-Dienstes oder Kamerabilder (`what`): sie laufen als eigene Aufgabe, ihr Ergebnis gehört zum Schritt."""
        if ref is None or task is None:
            return
        label = f"{what} {id(task)}"  # eine weitere Runde einer Gruppe kann schon laufen
        self.calling(ref, label, True)

        @callback
        def _done(done: asyncio.Task) -> None:
            result = {} if done.cancelled() or done.exception() is not None else done.result() or {}
            if not done.cancelled() and result.get("result") != "ok":
                self.failed(ref, "no_camera" if what == "camera" and result.get("result") == "no_camera" else what, result.get("entity"))
            self.calling(ref, label, False)

        task.add_done_callback(_done)

    def phase_of(self, ref: str) -> str:
        item = self._items.get(ref)
        return item.phase if item is not None else "alarm"

    @callback
    def idle(self) -> None:
        """Alle Schritte der Phase sind durch, auch die nebenher."""
        self._idle = True
        self._wake.set()

    def _check(self, item: _Item) -> None:
        """Geräte und Empfänger vor dem Aufruf: Home Assistant meldet bei einem nicht erreichbaren Gerät meist keinen Fehler."""
        step = item.step or {}
        if step.get("type") == "notify":
            self._recipients(item, self._runner.alarm_recipients(step))
            return
        if step.get("type") == "camera":
            self._recipients(item, self._runner.camera_recipients(step, item.phase, self.trigger))
            return
        targets = step.get("players") if step.get("type") in SOUNDS else step.get("target") if step.get("type") == "action" else None
        for entity in [t for t in targets or [] if isinstance(t, str) and "." in t]:
            state = self._hass.states.get(entity)
            if state is None or state.state == STATE_UNAVAILABLE:
                self.failed(item.ref, "unavailable", entity)
                return

    def _recipients(self, item: _Item, targets: list[str]) -> None:
        missing = [t for t in targets if not self._hass.services.has_service(*t.split(".", 1))]
        if not targets or missing:
            self.failed(item.ref, "recipient" if targets else "no_recipient", missing[:1])

    # ----- Steuern -----

    @callback
    def start(self) -> None:
        self._task = self._hass.async_create_background_task(self._go(), f"alarmageddon test run {self._runner.entry.entry_id}")

    @callback
    def skip(self) -> None:
        """Schritt für Schritt: zum nächsten Schritt. Wie im Alarm: zur nächsten Phase."""
        self._skip = True
        self._wake.set()

    @callback
    def abort(self) -> None:
        """Ein echtes Ereignis hat Vorrang. Synchron: ab hier startet kein Schritt mehr."""
        self._finish("aborted")

    async def async_stop(self) -> None:
        """Vom Nutzer beendet: kein Schritt startet mehr, die Geräte kehren zurück."""
        self._finish("stopped")
        await self._runner.async_leave_test()

    @callback
    def _finish(self, state: str) -> None:
        if not self.active:
            return
        self.state = state
        for item in self._items.values():
            if item.state in ("wait", "run"):
                item.state, item.reason = "skip", None
        self._wake.set()

    async def _go(self) -> None:
        try:
            for phase in self._phases:
                if not self.active:
                    break
                await (self._real if self.mode == "real" else self._single)(phase)
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001 - ein Test hält nie etwas anderes auf
            _LOGGER.exception("%s: the test of the alarm actions failed", self._runner.entry.title)
        finally:
            self._now = None
            self._finish("done")

    async def _single(self, phase: dict[str, Any]) -> None:
        for item in [i for i in self._items.values() if i.phase == phase["phase"] and i.state == "wait"]:
            if not self.active:
                return
            self._now, self._skip = item, False
            if item.step is None:
                await self._notice(item)
            elif item.step.get("type") in ("wait", "acknowledge"):
                item.state, item.reason = "skip", item.step["type"]
            elif await self._run([item.step], TEST_STEP_MAX):
                start = self._hass.loop.time()
                await self._wait(TEST_STEP_MAX, lambda item=item: item.over and not item.calls)
                if item.calls and not self._skip:
                    self.failed(item.ref, "timeout")
                hold = TEST_HOLD if item.step.get("type") == "action" else TEST_HOLD_SHORT if item.step.get("type") not in SOUNDS else 0
                await self._wait(hold - (self._hass.loop.time() - start))
                self._settle(item)
                await self._leave()

    async def _real(self, phase: dict[str, Any]) -> None:
        items = [i for i in self._items.values() if i.phase == phase["phase"] and i.state == "wait"]
        self._skip = False
        for item in items:
            if item.step is None:
                self._now = item
                await self._notice(item)
            elif item.step.get("type") == "acknowledge":
                item.state, item.reason = "skip", "acknowledge"
        if not self.active or self._skip or not phase["steps"]:
            for item in items:
                self._settle(item)
            return
        self._idle = False
        limit = self._limit(phase["phase"])
        if await self._run(phase["steps"], limit):
            start = self._hass.loop.time()
            await self._wait(limit, lambda: self._idle and not any(i.calls for i in items))
            await self._wait(TEST_HOLD - (self._hass.loop.time() - start))
            for item in items:
                self._settle(item)
            await self._leave()

    def _limit(self, phase: str) -> int:
        """Höchstens so lange dauert eine Phase wie im Alarm; eine Verzögerung nie länger als eingestellt."""
        delay = self._runner.test_delay(phase, self.trigger) if phase in ("arming", "entry") else 0
        return min(delay or TEST_SECONDS, TEST_SECONDS)

    def _settle(self, item: _Item) -> None:
        """Die Zeit eines Schritts ist um: was lief, hat funktioniert; was nie begann, wurde übersprungen."""
        if item.state == "run":
            item.state = "skip" if self._skip and self.mode == "step" and not item.over else "ok"
        elif item.state == "wait":
            item.state, item.reason = "skip", None if self._skip else "time"

    async def _notice(self, item: _Item) -> None:
        item.state = "run"
        try:
            self._recipients(item, self._runner.send_test_notice(PHASES[item.phase][1], self.trigger))
        except Exception:  # noqa: BLE001 - eine gescheiterte Meldung hält den Testlauf nicht auf
            _LOGGER.exception("%s: a test message could not be sent", self._runner.entry.title)
            self.failed(item.ref, "error")
        await self._wait(TEST_HOLD_SHORT)
        if item.state == "run":
            item.state = "ok"

    async def _run(self, steps: list[dict[str, Any]], limit: float) -> bool:
        """Schritte als Test starten. Geht es nicht, hat inzwischen etwas Echtes begonnen: dann endet der Testlauf."""
        if self.active and await self._runner.async_run(self.trigger, test=True, steps=steps, limit=limit, plan=self):
            return True
        self.abort()
        return False

    async def _leave(self) -> None:
        if self.active:  # sonst stellt zurück, wer ihn beendet hat; ein Alarm übernimmt die Geräte
            await self._runner.async_leave_test()

    async def _wait(self, seconds: float, done: Callable[[], bool] = lambda: False) -> None:
        """Höchstens `seconds` warten (Zeitgeber von Home Assistant), früher bei `done`, Überspringen oder Ende."""
        if seconds <= 0:
            return
        timer = self._hass.async_create_background_task(self._runner.async_sleep(seconds), "alarmageddon test run timer")
        try:
            while self.active and not self._skip and not timer.done() and not done():
                self._wake.clear()
                wake = self._hass.async_create_background_task(self._wake.wait(), "alarmageddon test run wake")
                try:
                    await asyncio.wait({timer, wake}, return_when=asyncio.FIRST_COMPLETED)
                finally:
                    wake.cancel()
        finally:
            timer.cancel()


def phases_fit(trigger: str, phases: list[dict[str, Any]]) -> bool:
    return trigger != WORKFLOW_ALWAYS or all(phase["phase"] in ALWAYS_PHASES for phase in phases)
