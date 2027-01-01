"""
Aktionen als Ablauf: pro Anlage und Auslöser (Alarm im Modus Anwesend,
Abwesend, Nacht oder durch einen "immer aktiven" Sensor) eine Liste von
Schritten: Push-Meldung, beliebige HA-Aktion, Warten, Alarmton auf Medienplayern.

Sicherheitsregeln (docs/rules/sicherheit.md und docs/rules/aktionen.md):
- Ein Fehler in einem Schritt bricht die übrigen nicht ab.
- Deaktivieren stoppt alle laufenden Schritte und stellt den Zustand vor dem
  Alarm wieder her (Lautstärke, Wiedergabe, Schalter), auch nach einem Neustart.
  Darum speichert der Ablauf vor dem ersten Schritt einen eigenen Schnappschuss
  in einer Ablage; die Szenen von HA überleben keinen Neustart.
"""

from __future__ import annotations

import asyncio
from contextvars import ContextVar
from datetime import timedelta
from functools import partial
import logging
import math
import re
from typing import Any

from homeassistant.components.alarm_control_panel import AlarmControlPanelState
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.event import async_call_later
from homeassistant.helpers.network import NoURLAvailableError, get_url
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import (
    ALL_SOUNDS,
    BLINK_MAX_EVERY,
    BLINK_MIN_EVERY,
    CUSTOM_SOUND_ID_RE,
    DATA_CUSTOM_SOUNDS,
    DATA_HEALTHCHECK,
    DATA_HEALTHCHECK_HOLDS,
    GROUP_EXCLUDED,
    GROUP_MAX_ROUNDS,
    GROUP_MIN_ROUND,
    MAX_CUSTOM_SECONDS,
    CONF_WORKFLOW_END,
    CONF_WORKFLOWS,
    CONF_WORKFLOWS_AFTER,
    CONF_WORKFLOWS_ARMED,
    CONF_WORKFLOWS_DISARMED,
    CONF_WORKFLOWS_REPORT,
    realarm_for,
    WORKFLOW_ALWAYS,
    CONF_WORKFLOWS_ARMING,
    CONF_WORKFLOWS_ENTRY,
    RESTORABLE_DOMAINS,
    TEST_SECONDS,
    UNDO_SERVICES,
    WORKFLOW_STORE_KEY,
)
from .cameras import order_of
from .controller import ARMED_STATE, AlarmController, _as_time
from .schemas import active_steps, split_mixed
from . import selftest
from .sound_loop import LOOP_MAX_SECONDS, loop_url
from .startup import STARTUP_POLL, async_get_startup, is_there
from .testrun import TEST_REF, TestRun

_LOGGER = logging.getLogger(__name__)

ARMED_STATES = frozenset(str(state) for state in ARMED_STATE.values())
# Läufe während einer Verzögerung (1.18.0): Phase des Laufs und die Liste der Schritte dazu, je Zustand der Anlage
DELAY_PHASES = {
    str(AlarmControlPanelState.ARMING): ("arming", CONF_WORKFLOWS_ARMING),
    str(AlarmControlPanelState.PENDING): ("pending", CONF_WORKFLOWS_ENTRY),
}
# Läufe neben dem Alarm, die mit dem Deaktivieren sofort enden
SIDE_PHASES = ("armed", "arming", "pending", "report")
# Töne, die nach einem Neustart mitten im Alarm weiterspielen, wenn sie nebenher liefen (1.87.0, Code-Review H3)
TONE_RESUME_TYPES = ("sound", "prealarm")
# Ein Gerät, das länger nicht antwortet, hält den Ablauf nie auf: nach dieser Zeit (Sekunden) läuft er mit dem nächsten Schritt weiter.
# Der hängende Aufruf wird nicht abgebrochen (ein Skript soll weiterlaufen dürfen), nur nicht mehr abgewartet; Deaktivieren beendet ihn.
SERVICE_TIMEOUT = 10
# Der Schnappschuss vor dem ersten Schritt darf den Alarm höchstens so lange verzögern
SNAPSHOT_TIMEOUT = 3
# Ein Schritt des Alarms wartet höchstens so lange, bis ein endender voriger Lauf (quittiert, sofort wieder ausgelöst) seine Geräte nicht mehr
# gerade schaltet (1.87.0, Code-Review K1): sonst käme dessen Zurückstellen nach dem Einschalten an
HANDOVER_TIMEOUT = 3
# Schritte, die beim Start von Home Assistant auf ihr Gerät warten (_miss): nach diesen Diensten zählt kein früherer Schritt für dasselbe Gerät mehr
FINAL_SERVICES = frozenset({"turn_off", "media_stop", "close_cover", "close_valve"})
# Wächter: Zuschlag (Sekunden) auf die erwartete Dauer, bevor er eingreift. Die erwartete Dauer eines Schritts steht in
# step_budget, die der Vorbereitung in start_budget. Der Wächter ist die zweite Sicherung hinter den Grenzen oben: er
# greift auch, wenn etwas aus einem Grund hängt, den niemand vorhergesehen hat.
WATCHDOG_GRACE = 2
# Zustand, in dem ein Gegendienst ein Gerät hinterlässt (_undo_state); bei "Umschalten" der andere als jetzt
UNDO_STATE = {"turn_on": "on", "turn_off": "off", "open_cover": "open", "close_cover": "closed"}
TOGGLED = {"on": "off", "off": "on", "open": "closed", "closed": "open"}
# Was vom Zustand eines Geräts für die Wiederherstellung zählt
KEEP_ATTRS = ("brightness", "color_temp_kelvin", "current_position", "volume_level", "is_volume_muted", "source")
# Farbe einer Lampe je Farbmodus: nur die ihres Modus zählt, die übrigen sind Umrechnungen von Home Assistant (2.40.0, Review LOG-06)
COLOR_ATTRS = {"hs": "hs_color", "xy": "xy_color", "rgb": "rgb_color", "rgbw": "rgbw_color", "rgbww": "rgbww_color"}


def step_budget(step: dict[str, Any]) -> float:
    """
    So lange darf ein abgewarteter Schritt höchstens dauern, bevor der Wächter ihn verlässt und der nächste Schritt läuft.
    Jede Art von Schritt hat eine endliche Grenze (tests/test_action_hang.py prüft das für jeden Typ aus schemas.STEP_SCHEMAS).
    """
    kind = step.get("type")
    if kind == "group":
        # Eine abgewartete Gruppe: jeder Schritt darin steht selbst unter Aufsicht (seine eigene Grenze), dazu die Mindestdauer je Runde.
        # Anzahl: so viele Runden; Dauer: die eingestellte Zeit und eine angefangene Runde. "Bis deaktiviert" wird nie abgewartet.
        if step.get("mode") == "duration":
            inner = sum(step_budget(item) for item in group_steps(step) if step_waits(item)) + 2 * GROUP_MIN_ROUND
            return max(1, int(step.get("seconds", 0) or 0)) + inner + WATCHDOG_GRACE
        # Mit Anzahl wartet eine Runde auch auf die Kopie eines Schritts nebenher aus der vorigen Runde (1.141.1, Code-Review W6, _group): höchstens
        # dessen eigene Grenze. Nur ein Schritt, der nie von selbst endet, wird nie abgewartet.
        inner = sum(step_budget(item) for item in group_steps(step) if step_waits(item) or not never_ends(item)) + 2 * GROUP_MIN_ROUND
        return group_rounds(step) * inner + WATCHDOG_GRACE
    if kind in ("notify", "healthcheck", "camera"):
        return WATCHDOG_GRACE  # Meldungen gehen ohne Abwarten hinaus (auch die an einen HealthCheck-Dienst und Kamerabilder: eigene Aufgabe)
    if kind == "acknowledge":
        return WATCHDOG_GRACE  # sofort, ohne Gerätezugriff
    if kind == "wait":
        return max(0, int(step.get("seconds", 0) or 0)) + WATCHDOG_GRACE
    if kind in ("sound", "chime", "dechime", "prealarm"):
        # Ein eigener Ton (unbekannt in der Tabelle) ist höchstens MAX_CUSTOM_SECONDS lang; eine Wiederholung zählt als angefangener Ton
        length = ALL_SOUNDS.get(step.get("sound"), MAX_CUSTOM_SECONDS if re.match(CUSTOM_SOUND_ID_RE, str(step.get("sound"))) else max(ALL_SOUNDS.values()))
        # Je weiterer Lautsprecher (1.141.0, Code-Review N6): bis zu ein Aufruf mehr für die Lautstärke (je Wert einer, _set_volumes) und bis zu vier
        # mehr für das Zurückstellen (_restore stellt Gerät für Gerät zurück, je Gerät Stopp, Wiedergabe oder Lautstärke, Stummschaltung, Ausschalten).
        # Bis 1.140.x rechnete die Grenze mit einem Lautsprecher: bei mehreren hängenden griff der Wächter zu früh ein (falscher Befund "hängt").
        # Zurückgestellt wird weiter nacheinander, nicht parallel: die Reihenfolge je Gerät bleibt, und die Wiedergabe gruppierter Lautsprecher
        # (Sonos mit Gruppe) wird nie gleichzeitig zurückgeholt.
        extra = (_player_count(step) - 1) * 5 * SERVICE_TIMEOUT
        duration = step.get("duration")
        if duration is None:  # ältere Form: so oft wiederholen, jeder Aufruf höchstens SERVICE_TIMEOUT
            repeat = max(1, int(step.get("repeat", 1) or 1))
            # Start je Wiederholung, dazu Lautstärke und Stopp (bis 1.140.x fehlte einer der beiden)
            return repeat * (length + SERVICE_TIMEOUT) + 2 * SERVICE_TIMEOUT + SNAPSHOT_TIMEOUT + 4 * SERVICE_TIMEOUT + extra + HANDOVER_TIMEOUT + WATCHDOG_GRACE
        # Lautstärke, letzter Start und Stopp je höchstens SERVICE_TIMEOUT, dazu ein angefangener Ton. Dazu das Merken des Zustands
        # vorher (SNAPSHOT_TIMEOUT) und das Zurückstellen danach (Stopp, Wiedergabe oder Lautstärke, Stummschaltung, Ausschalten)
        return int(duration or 0) + length + 3 * SERVICE_TIMEOUT + SNAPSHOT_TIMEOUT + 4 * SERVICE_TIMEOUT + extra + HANDOVER_TIMEOUT + WATCHDOG_GRACE
    if (rhythm := blink_group(step)) is not None:
        # Der Takt, danach stellt das Ende Gerät für Gerät zurück (_restore)
        return step_budget(rhythm) + max(1, len(rhythm["steps"][0]["target"])) * SERVICE_TIMEOUT
    if waits_for_undo(step):
        # "Warten, bis zurückgeschaltet" (1.141.1): der Aufruf, die eingestellte Zeit und der Gegendienst (je höchstens SERVICE_TIMEOUT); die Grenze
        # liegt immer über der Zeit, die der Nutzer eingestellt hat
        return int(step["undo_after"]) + 2 * SERVICE_TIMEOUT + HANDOVER_TIMEOUT + WATCHDOG_GRACE
    return SERVICE_TIMEOUT + HANDOVER_TIMEOUT + WATCHDOG_GRACE  # Aktion (und jeder künftige Typ, bis er eine eigene Grenze bekommt)


def blink_group(step: dict[str, Any]) -> dict[str, Any] | None:
    """
    Der Takt eines Schritts "Gerät schalten" mit Blinken (2.43.0) als Aktions-Gruppe: einschalten, warten, ausschalten, warten. So gilt für das Blinken
    alles, was für eine Gruppe gilt: Aufsicht je Aufruf, Ende mit dem Lauf, Rest nach Neuladen und Neustart, nie länger als eingestellt. Ein- und
    Ausschalten warten auf ihren Aufruf: der nächste Befehl überholt nie den vorigen, ein träges Gerät verlangsamt nur den Takt. `restore`: ein Gerät, das
    beim Start von Home Assistant noch fehlt, bekommt seinen Stand von vorher nachträglich (_late_snapshot). None: kein Blinken.
    """
    blink = step.get("blink")
    if step.get("type") != "action" or not isinstance(blink, dict):
        return None
    try:
        every = min(BLINK_MAX_EVERY, max(BLINK_MIN_EVERY, float(blink.get("every") or 1)))
        seconds = max(0, int(blink.get("seconds") or 0))
    except (TypeError, ValueError):
        every, seconds = 1, 1  # beschädigter Stand: kurz statt ohne Ende
    base = {"type": "action", "target": list(step.get("target") or []), "restore": True, "wait": True}
    domain = str(step.get("action", "")).partition(".")[0]
    pause = {"type": "wait", "seconds": every}
    return {"type": "group", "mode": "duration" if seconds else "until_disarmed", "seconds": seconds, "wait": step.get("wait") is True, "blink": True,
            "steps": [{**base, "action": f"{domain}.turn_on", "data": dict(step.get("data") or {})}, pause, {**base, "action": f"{domain}.turn_off", "data": {}}, pause]}


def as_group(step: dict[str, Any]) -> dict[str, Any] | None:
    """Die Gruppe hinter einem Schritt: er selbst, oder der Takt eines Blinkens; sonst None."""
    return step if step.get("type") == "group" else blink_group(step)


def waits_for_undo(step: dict[str, Any]) -> bool:
    """
    "Gerät schalten" mit "Warten, bis zurückgeschaltet" (`wait_undo`, 1.141.1, Wunsch des Nutzers 2026-12-04): der Ablauf wartet nicht nur auf den
    Aufruf, sondern bis der Gegendienst von "Nach einer Zeit rückgängig machen" ausgeführt ist. Nur zusammen mit "wait" und einer Zeit, zu der es einen
    Gegendienst gibt; dieselbe Prüfung wie im Schema (schemas.valid_step), damit auch ein beschädigter Stand nie auf etwas wartet, das nie kommt.
    """
    if step.get("type") != "action" or step.get("wait_undo") is not True or step.get("wait") is not True:
        return False
    try:
        seconds = int(step.get("undo_after") or 0)
    except (TypeError, ValueError):
        return False
    return seconds > 0 and UNDO_SERVICES.get(str(step.get("action", "")).partition(".")[2]) is not None


def never_ends(step: dict[str, Any]) -> bool:
    """Endet dieser Schritt nie von selbst? Ein Ton oder Blinken "bis zum Deaktivieren" (Dauer 0): auf ihn lässt sich nicht warten."""
    if (rhythm := blink_group(step)) is not None:
        return rhythm["mode"] == "until_disarmed"
    return step.get("type") == "sound" and step.get("duration") == 0


def _player_count(step: dict[str, Any]) -> int:
    """Zahl der Lautsprecher eines Tons, mindestens einer (auch bei einem beschädigten Wert: die Grenze bleibt endlich)."""
    players = step.get("players")
    return max(1, len(players)) if isinstance(players, (list, tuple)) else 1


def step_waits(step: dict[str, Any]) -> bool:
    """
    Wartet der Ablauf auf das Ende dieses Schritts, bevor der nächste startet?

    Seit 1.10.0 laufen Schritte, die etwas ausführen (Gerät, Ton), standardmässig weiter: der nächste startet sofort. Nur mit
    "wait" wartet der Ablauf. Ältere Abläufe (bis 1.9.0) kennen "wait" nicht: dort wurde gewartet, ausser mit "detach"; sie
    verhalten sich unverändert, bis sie im Panel neu gespeichert werden. Ein Ton "bis zum Deaktivieren" (Dauer 0) endet nie von
    selbst, auf ihn lässt sich nicht warten. Warten, Meldung und Quittieren gehören zum Ablauf selbst (kein Nebenher).
    """
    kind = step.get("type")
    if kind == "group":
        # Wie die anderen Schritte, die etwas ausführen: ohne "wait" läuft die Gruppe nebenher. "Bis deaktiviert" endet nie von selbst
        return bool(step.get("wait")) and step.get("mode") != "until_disarmed"
    if kind not in ("action", "sound", "chime", "dechime", "prealarm"):
        return True
    if never_ends(step):
        return False
    if step.get("delay") and kind in ("chime", "prealarm"):
        # Ein Ton, der der Verzögerung folgt (1.18.0), endet erst mit ihr: wartete der Ablauf, käme kein Schritt danach je zum Zug
        return False
    if "wait" in step:
        return bool(step["wait"])
    if kind in ("chime", "dechime"):
        return False  # neue Schrittart (1.14.0): kennt die ältere Regel nicht, läuft ohne Angabe weiter
    if kind == "prealarm":
        return True  # Voralarm (1.15.0): er steht vor der Sirene, ohne Angabe wartet der Ablauf auf sein Ende
    return not step.get("detach")


def group_steps(step: dict[str, Any]) -> list[dict[str, Any]]:
    """Die Schritte einer Gruppe, die laufen dürfen (nie ein deaktivierter, nie eine Gruppe in der Gruppe, nie "Quittieren": auch wenn die Ablage so etwas enthielte)."""
    return [item for item in step.get("steps") or [] if isinstance(item, dict) and item.get("type") not in GROUP_EXCLUDED and not item.get("off")]


def group_rounds(step: dict[str, Any]) -> int:
    """Zahl der Durchläufe einer Gruppe mit "Anzahl" (immer innerhalb der Grenzen, auch bei einem beschädigten Wert)."""
    try:
        return min(GROUP_MAX_ROUNDS, max(1, int(step.get("count", 1) or 1)))
    except (TypeError, ValueError):
        return 1


def flat_steps(steps: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Alle Schritte einer Liste, die Schritte von Gruppen eingeschlossen (für Fragen wie "gibt es eine Meldung", "welche Lautsprecher")."""
    out: list[dict[str, Any]] = []
    for step in steps:
        out.extend(group_steps(step) if step.get("type") == "group" else [step])
    return out


def start_budget() -> float:
    """So lange darf es nach dem Auslösen höchstens dauern, bis der erste Schritt beginnt (Schnappschuss, Ablage, Zuschlag)."""
    return 2 * SNAPSHOT_TIMEOUT + WATCHDOG_GRACE


# Der Ablauf, in dem der laufende Code steht ("home", "away", "night" oder "always"). Zwei Abläufe können nebeneinander laufen
# (Modus und "Immer aktiv"); jeder läuft in seiner eigenen Aufgabe, darum trägt die Aufgabe ihren Ablauf mit.
_LANE: ContextVar[str | None] = ContextVar("alarmageddon_lane", default=None)
# Läuft der Code in einer Aktions-Gruppe? Dort gilt je Gerät nur ein vorgemerkter Gegendienst (siehe _plan_undo). Die Aufgabe der Gruppe
# setzt die Marke, die Aufgaben ihrer Schritte erben sie.
_IN_GROUP: ContextVar[bool] = ContextVar("alarmageddon_in_group", default=False)
# Der Schritt eines Testlaufs (testrun.py), zu dem der laufende Code gehört: so gehört jeder gescheiterte Aufruf zu seinem Schritt
_TESTED: ContextVar[str | None] = ContextVar("alarmageddon_tested", default=None)


def _retrieve(task: asyncio.Task) -> None:
    """Ausnahme einer nicht mehr abgewarteten Aufgabe als abgeholt markieren (sonst meldet asyncio sie beim Aufräumen)."""
    if not task.cancelled():
        task.exception()


def _store(hass: HomeAssistant, entry_id: str) -> Store:
    return Store(hass, 1, f"{WORKFLOW_STORE_KEY}.{entry_id}")


async def async_remove_workflow_store(hass: HomeAssistant, entry_id: str) -> None:
    await _store(hass, entry_id).async_remove()


def step_entities(step: dict[str, Any]) -> list[str]:
    """Geräte, die ein Schritt verändert und die beim Deaktivieren zurückgesetzt werden sollen (Einstellung "Rückgängig" des Schritts)."""
    if step.get("type") == "group":
        return sorted({entity for item in group_steps(step) for entity in step_entities(item)})
    if step.get("type") in ("sound", "prealarm") and step.get("restore", True):
        return list(step.get("players", []))
    # Blinken stellt immer zurück, auch ohne "Rückgängig": beendet das Deaktivieren es mitten im Takt, bliebe das Gerät sonst zufällig an oder aus
    if step.get("type") == "action" and (step.get("restore", False) or "blink" in step):
        return [e for e in step.get("target", []) if e.split(".")[0] in RESTORABLE_DOMAINS]
    return []


def switched_entities(step: dict[str, Any]) -> list[str]:
    """Alle Geräte, die ein Schritt schaltet und deren Stand sich wieder herstellen lässt, auch ohne "Rückgängig" (für einen Testlauf)."""
    if step.get("type") == "group":
        return sorted({entity for item in group_steps(step) for entity in switched_entities(item)})
    if step.get("type") in ("sound", "chime", "dechime", "prealarm"):
        return list(step.get("players", []))
    return [e for e in step.get("target", []) if e.split(".")[0] in RESTORABLE_DOMAINS] if step.get("type") == "action" else []


class WorkflowRunner:
    def __init__(self, hass: HomeAssistant, entry: Any, controller: AlarmController, notifier: Any) -> None:
        self.hass = hass
        self.entry = entry
        self._ctl = controller
        self._notifier = notifier
        self._store = _store(hass, entry.entry_id)
        self._startup = async_get_startup(hass)
        # Schritte des Alarms, deren Gerät beim Start von Home Assistant noch fehlt, je Gerät in ihrer Reihenfolge (2.40.0, Review LOG-01, _miss)
        self._missed: dict[str, list[dict[str, Any]]] = {}
        self._task: asyncio.Task | None = None
        self._side_tasks: set[asyncio.Task] = set()  # Schritte "nicht abwarten", laufen nebenher
        self._late: set[asyncio.Task] = set()  # Aufrufe, auf die nicht mehr gewartet wird (Zeit überschritten)
        self._unwinding: set[asyncio.Task] = set()  # abgebrochene abgewartete Schritte, die noch aufräumen
        # Töne neben oder im Alarm (2.40.0, Review LOG-75): der Stand ihrer Lautsprecher vor dem Ton, vom Merken bis nach dem Zurückstellen (je Ton der
        # Lauf und der Stand), und das Ende jedes Tons (stoppen, zurückstellen) als eigene Aufgabe, die nie mitten drin abbricht (_end_tone)
        self._tones: list[tuple[dict[str, Any] | None, dict[str, Any]]] = []
        self._tone_ends: dict[asyncio.Task, dict[str, Any] | None] = {}
        self._run: dict[str, Any] | None = None  # laufender Ablauf: Auslöser, Schritt, Schnappschuss, Test
        self._last_state: str | None = None
        self._mode_seen: str | None = None  # Modus der Anlage, solange sie nicht deaktiviert ist (beim Deaktivieren ist er schon gelöscht)
        self._unsubs: list[Any] = []
        self._test_timer = None
        # Wächter: der Lauf, dessen Schritte schon gestartet sind (nie zweimal starten), der Schritt, an dem der Ablauf steht
        # (für das Weitermachen nach einem Abbruch), und die Aufsicht über den Start
        self._begun: dict[str, Any] | None = None
        self._plan: list[str] | None = None
        # Stand je Ablauf (Schlüssel: Auslöser). Neben dem Hauptablauf kann ein zweiter laufen ("Immer aktiv" zusätzlich zum Modus)
        self._positions: dict[str, int] = {}
        self._also_task: asyncio.Task | None = None
        self._guard: asyncio.Task | None = None
        # Gruppen "bis deaktiviert", die in diesem Prozess laufen: (Ablauf, Schritt). Nach einem Neustart ist die Menge leer, die
        # abgelegten Gruppen des Laufs starten dann wieder (_execute)
        self._endless: set[tuple[str, int]] = set()
        self._undo_tasks: dict[int, asyncio.Task] = {}  # Aufgabe je vorgemerktem Gegendienst (Schlüssel: der Eintrag), um ihn ersetzen zu können
        # Gegendienste, deren Aufruf begonnen hat: sie laufen zu Ende, auch wenn ihr Lauf währenddessen endet (1.141.1, Code-Review W1, _undo_now)
        self._undo_flights: set[asyncio.Task] = set()
        # Stand, den ein laufender Gegendienst gerade herstellt (Gerät -> Stand): beginnt ein Alarm, gilt er als Zustand von vorher (2.40.0, LOG-76)
        self._settling: dict[str, dict[str, Any]] = {}
        # Übergabe an einen neuen Alarm (1.87.0, Code-Review K1): Läufe, die gerade enden, während schon ein neuer Alarm beginnen kann (nach dem
        # Quittieren, Voralarm vor dem Alarm), und der Zustand vor dem alten Lauf für Geräte, die der neue Alarm übernommen hat. Bis 1.86.x stellte
        # der alte Lauf diese Geräte noch zurück, nachdem der neue Alarm sie geschaltet hatte (Sirene aus im Alarm, danach dauerhaft an).
        self._stopping: list[dict[str, Any]] = []
        self._handover: dict[str, Any] = {"snapshot": {}, "sonos": set()}
        self._busy: dict[int, set[str]] = {}
        # Nachalarme des laufenden Alarms (1.87.0, Entscheid des Nutzers 2026-11-24), höchstens realarm_count
        self._realarms = 0
        self._busy_event = asyncio.Event()
        self._test_lock = asyncio.Lock()  # zwei Testläufe beginnen nie zugleich (zwei offene Fenster, ein doppelter Tipp)
        self.testrun: TestRun | None = None  # der laufende oder letzte Testlauf über mehrere Phasen (2.44.0)

    # ----- Testlauf über alle Phasen (2.44.0, testrun.py) -----

    @property
    def state(self) -> str:
        return str(self._ctl.state)

    @property
    def testing(self) -> str | None:
        """Der Auslöser, solange ein Testlauf läuft und kein echter Ablauf begonnen hat; auch zwischen zwei Schritten."""
        if self.testrun is None or not self.testrun.active or (self._run is not None and not self._run.get("test") and not self._run.get("after")):
            return None
        return self.testrun.trigger

    async def async_test(self, trigger: str, mode: str, phases: list[dict[str, Any]], again: bool = False) -> TestRun | None:
        """
        Einen Testlauf starten; ein laufender Test endet zuerst. `again`: einzelne Schritte nochmals, die übrigen Ergebnisse bleiben stehen. None: es
        läuft schon etwas Echtes (Alarm, eine Verzögerung mit ihren Tönen, Aktionen nach dem Quittieren).
        """
        async with self._test_lock:
            before = self.testrun
            if before is not None and before.active:
                await before.async_stop()
            await self.async_leave_test()
            if self._run is not None or self.state == AlarmControlPanelState.TRIGGERED:
                return None  # auch, wenn während des Wartens etwas Echtes begann
            self.testrun = TestRun(self, trigger, mode, phases, before if again else None)
            self.testrun.start()
            return self.testrun

    async def async_leave_test(self) -> None:
        """Den laufenden Test beenden und seine Geräte zurückstellen. Nie einen echten Ablauf."""
        if self._run is not None and self._run.get("test"):
            await self.async_stop()

    async def _yield_test(self) -> None:
        """
        Eine Verzögerung, das Scharfschalten, das Deaktivieren oder ein stiller Alarm beginnt: ihre Aktionen warten nie auf einen Testlauf, der Minuten dauern
        kann. Er ist schon abgebrochen (_on_change, _on_event), hier kehren seine Geräte zurück, höchstens HANDOVER_TIMEOUT lang.
        """
        if self.testrun is None or self.testrun.state != "aborted" or self._run is None or not self._run.get("plan"):
            return
        try:
            await self._watched(self.async_leave_test(), HANDOVER_TIMEOUT, "test")
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001 - das Ende des Testlaufs hält die Aktionen nie auf
            _LOGGER.exception("%s: ending the test of the alarm actions failed", self.entry.title)

    @callback
    def _abort_test(self) -> None:
        if self.testrun is not None:
            self.testrun.abort()

    async def async_sleep(self, seconds: float) -> None:
        await self._sleep(seconds)

    def test_delay(self, phase: str, mode: str) -> int:
        """Die eingestellte Verzögerung einer Phase ("arming", "entry") in einem Modus; 0: keine."""
        if mode not in self._ctl.modes:
            return 0
        return self._ctl.exit_delay(mode) if phase == "arming" else self._ctl.longest_entry_delay(mode) or self._ctl.entry_delay_for(mode)

    def alarm_recipients(self, step: dict[str, Any]) -> list[str]:
        return self._notifier.alarm_recipients(step)

    def camera_recipients(self, step: dict[str, Any], phase: str, trigger: str) -> list[str]:
        """Wohin die Aktion "Kamerabilder ans Handy" in einem Testlauf ihre Bilder schickt."""
        return self._notifier.camera_targets([t for t in step.get("targets") or [] if isinstance(t, str)], phase, trigger)

    def send_test_notice(self, kind: str | None, trigger: str) -> list[str]:
        """Die gespeicherte feste Meldung einer Phase als Testmeldung senden; gibt ihre Empfänger zurück."""
        if kind == "end":
            own = ((self.entry.options.get(CONF_WORKFLOW_END) or {}).get(trigger) or {}).get("notify")
            own = own if isinstance(own, dict) and own.get("enabled") else {}
            self._notifier.send_alarm_end(None, test=True, own=own or {"enabled": True})
            return self._notifier.alarm_recipients(own)
        return self._notifier.send_event_test(kind, trigger, self._notifier.notice(kind, trigger))

    # ----- Konfiguration -----

    def steps(self, trigger: str) -> list[dict[str, Any]]:
        return active_steps((self.entry.options.get(CONF_WORKFLOWS) or {}).get(trigger))

    def has_notify(self, trigger: str) -> bool:
        return any(s.get("type") == "notify" for s in flat_steps(self.steps(trigger)))

    @property
    def running(self) -> dict[str, Any] | None:
        return self._run

    # ----- Lebenszyklus -----

    async def async_start(self) -> None:
        """
        Nach dem Wiederherstellen des Zustands: Lief beim Neustart ein Alarm,
        läuft der Ablauf ab dem gespeicherten Schritt weiter; ist der Alarm
        inzwischen vorbei (deaktiviert), wird der Zustand vor dem Alarm
        wiederhergestellt.

        Der Automat ist schon vorher in Betrieb (controller.async_listeners_ready, seit 1.141.1): ein Alarm, das Scharfschalten oder eine Verzögerung
        kann beginnen, während dieser Start die Ablage liest oder einen gespeicherten Lauf zurückstellt. Ein Lauf, der so begonnen hat, bleibt der
        laufende (1.142.0, Code-Review S): der gespeicherte ersetzt ihn nie, er endet für sich (_retire).
        """
        self._last_state = str(self._ctl.state)
        self._mode_seen = self._ctl.mode
        self._unsubs.append(self._ctl.add_listener(self._on_change))
        self._unsubs.append(self._ctl.add_event_listener(self._on_event))
        saved = await self._store.async_load()
        # "Alarmton stumm" hat den Ablauf dieses Alarms beendet (async_silence): er beginnt nach einem Neustart nicht von vorn
        silenced = isinstance(saved, dict) and bool(saved.get("silenced"))
        old: dict[str, Any] | None = None  # gespeicherter Lauf, der nicht weiterläuft
        pending: list[dict[str, Any]] = []
        if isinstance(saved, dict) and saved.get("trigger"):
            if self._resumes(saved):
                self._run = saved
                self._begun = saved
                # Die Gegendienste vor den Schritten: ein Schritt "Warten, bis zurückgeschaltet", an dem der Ablauf steht, wartet auf den vorgemerkten
                # Gegendienst (1.141.1); die Schritte beginnen sofort (die Aufgaben starten ohne Umweg), er muss schon da sein
                for entry in list(saved.get("undo") or []):
                    self._arm_undo(saved, entry)  # Restzeit; war die Zeit schon um, schaltet es sofort zurück
                self._resume_missed(saved)  # vor den Schritten: läuft der gespeicherte Schritt noch einmal, ersetzt er seinen eigenen Rückstand
                self._spawn(saved, self._resume_at(saved, str(saved["trigger"])))
                also = saved.get("also")
                if isinstance(also, dict) and also.get("trigger"):
                    self._spawn(saved, self._resume_at(saved, str(also["trigger"])), str(also["trigger"]))
                if saved.get("hc"):
                    self._hc_apply(list(saved["hc"]), now=True)  # Wiederholen und Pausieren gehen nach dem Neustart weiter (1.80.0)
            else:
                # Ein Lauf neben dem Alarm endet mit dem Neuladen, seine Schritte laufen nicht weiter. Seine vorgemerkten Gegendienste ("Rückgängig nach
                # einer Zeit") gelten aber über Neuladen und Neustart: sie gehen mit ihrer Restzeit weiter (1.141.0, Code-Review M7; bis 1.140.x schaltete
                # das Neuladen sofort zurück). Alles andere des Stopps (Zurückstellen, Ablage) geschieht wie bei jedem gespeicherten Lauf, der nicht
                # weitergeht (Test, früherer Alarm): in _retire.
                pending = self._side_undos(saved)
                if pending:
                    saved["undo"] = []
                old = saved
        # Alarm ohne gespeicherten Ablauf (Home Assistant fiel aus, bevor der Stand geschrieben war, nur ein Lauf neben dem Alarm oder ein Test war
        # gespeichert, oder der Lauf eines früheren Alarms): die Alarmaktionen beginnen jetzt, unter derselben Aufsicht wie beim Auslösen (im Zweifel
        # alarmieren). Vor dem Zurückstellen des gespeicherten Laufs (1.142.0, Code-Review S, W1): bis 1.141.x begannen sie erst danach, mit hängenden
        # Lautsprechern bis Geräte mal Aufrufe mal SERVICE_TIMEOUT später. Was der Alarm schaltet, gibt das Zurückstellen ihm ab (_retire). Und vor dem
        # Weiterführen der Gegendienste: ein Lauf ohne Schritte, der sie hält, darf den Alarm nicht verhindern (1.141.0, M7).
        if self._ctl.state == AlarmControlPanelState.TRIGGERED and self._run is None and not silenced:
            self._catch_up()
        if old is not None:
            try:
                await self._retire(old)
            except Exception:  # noqa: BLE001 - die Gegendienste und die Töne einer Verzögerung gehen in jedem Fall weiter
                _LOGGER.exception("%s: cleaning up the saved alarm actions failed", self.entry.title)
            if pending:
                self._hold_undos(old, pending)
        if str(self._ctl.state) in DELAY_PHASES and (self._run is None or self._run.get("held")):
            # Neuladen oder Neustart mitten in einer Verzögerung: ihre Töne laufen für die Restzeit weiter
            self.hass.async_create_task(self._start_delay(self._ctl.mode, resumed=True))

    def _resumes(self, saved: dict[str, Any]) -> bool:
        """Geht ein gespeicherter Lauf nach Neustart oder Neuladen weiter (ab seinem Schritt)? Jeder andere wird zurückgestellt (_retire)."""
        if self._run is not None:
            # Während des Lesens der Ablage hat schon ein Lauf begonnen (Alarm, Scharfschalten): er bleibt der laufende (1.142.0, Code-Review S, W2). Bis
            # 1.141.x ersetzte ihn der gespeicherte Lauf: der neue Alarm startete ein zweites Mal, die Aktionen beim Scharfschalten brachen ab.
            return False
        if self._ctl.state != AlarmControlPanelState.TRIGGERED:
            return False
        # Fortgesetzt wird nur der Ablauf eines Alarms. Ein Lauf neben dem Alarm (Töne einer Verzögerung, Aktivierungston: "after")
        # ist kein Alarmablauf: bis 1.57.0 liefen nach einem Neustart im Alarm seine Schritte weiter statt der Alarmaktionen.
        if saved.get("test") or saved.get("after"):
            return False
        return self._same_alarm(saved)

    def _resume_at(self, saved: dict[str, Any], trigger: str) -> int:
        """
        Schritt, bei dem ein Ablauf nach Neustart oder Neuladen weitermacht: der gespeicherte. War er durchgelaufen ("done", _on_flow_done), hinter dem letzten
        (2.40.0, Review LOG-03): bis 2.39.x lief der letzte Schritt bei jedem Speichern im Panel noch einmal, die Sirene über ihre eingestellte Zeit hinaus.
        Was nebenher noch läuft (Töne, Gruppen), geht auch dann mit seinem Rest weiter (_execute). Ohne Vermerk (Absturz mitten im letzten Schritt, Stand einer
        früheren Version) läuft der Schritt wieder: im Zweifel alarmieren.
        """
        state = self._state(saved, trigger)
        index = int(state.get("index", 0) or 0)
        if state.get("done") is not True:
            return index
        try:
            return len((saved.get("steps") if trigger == saved.get("trigger") else None) or self.steps(trigger))
        except Exception:  # noqa: BLE001 - ohne lesbare Schritte wie ohne Vermerk
            _LOGGER.exception("%s: the finished alarm actions cannot be read", self.entry.title)
            return index

    def _same_alarm(self, saved: dict[str, Any]) -> bool:
        """
        Gehört ein gespeicherter Alarmlauf zum Alarm, der jetzt läuft (1.142.0, Code-Review S, W5)? Der Lauf nennt den Beginn seines Alarms
        (`alarm_since`, _mark_alarm), der Automat den Beginn des laufenden (state_since, über Neustart und Neuladen gespeichert). Bis 1.141.x setzte der
        Lauf eines früheren Alarms ab seinem Schritt fort (Absturz oder Neuladen, während ein quittierter Alarm zurückstellte, und ein neuer Alarm ohne
        eigenen Stand): die ersten Schritte des laufenden Alarms, etwa die Sirene, liefen nie. Ein älterer Stand ohne die Angabe oder ein Automat ohne
        Zeit: wie bisher fortsetzen. Eine unlesbare Angabe: nicht fortsetzen, die Aktionen beginnen von vorn (im Zweifel alarmieren).
        """
        mine = saved.get("alarm_since")
        since = self._ctl.state_since
        if mine is None or since is None:
            return True
        return _as_time(mine) == since

    def _foreign(self, run: dict[str, Any]) -> bool:
        """
        Ist ein Alarmlauf liegen geblieben, der nicht zum Alarm gehört, der jetzt läuft (2.17.4, Review 2026-12-14, CORE-1, zweite Sicherung)? Er
        nennt den Beginn eines anderen Alarms (`alarm_since`). Er hält dann den neuen Alarm nie auf: async_run und der Wächter lösen ihn ab wie einen
        Lauf neben dem Alarm, der neue Lauf übernimmt seinen Stand von vorher. Ohne Angabe (ältere Ablage, Automat ohne Zeit) gilt er wie bisher als
        der laufende. Nie ein Fehler: im Zweifel bleibt es beim bisherigen Verhalten.
        """
        try:
            if run.get("test") or run.get("after") or self._ctl.state != AlarmControlPanelState.TRIGGERED:
                return False
            mine = run.get("alarm_since")
            since = self._ctl.state_since
            if mine is None or since is None:
                return False
            return _as_time(mine) != since
        except Exception:  # noqa: BLE001 - die Prüfung ist Zusatz
            _LOGGER.exception("%s: checking whether the running alarm actions belong to this alarm failed", self.entry.title)
            return False

    @callback
    def _mark_alarm(self, run: dict[str, Any]) -> None:
        """Einen Alarmlauf mit dem Beginn seines Alarms versehen: nach einem Neustart geht nur der Lauf des laufenden Alarms weiter (_same_alarm)."""
        since = self._ctl.state_since
        if since is not None and self._ctl.state == AlarmControlPanelState.TRIGGERED:
            run["alarm_since"] = since.isoformat()

    @callback
    def _catch_up(self) -> None:
        """Die Alarmaktionen eines Alarms starten, der vor diesem Start begann (siehe async_start). Nie ein Fehler: die Anlage startet in jedem Fall."""
        try:
            self._plan = list(self._ctl.alarm_plan())
            trigger = self._plan[0]
            if self.steps(trigger):
                self._watch_start(trigger)
                self.hass.async_create_task(self._start(trigger))
        except Exception:  # noqa: BLE001 - der Start der Anlage geht in jedem Fall weiter
            _LOGGER.exception("%s: the alarm actions could not be started after the restart", self.entry.title)

    async def _retire(self, old: dict[str, Any]) -> None:
        """
        Ein gespeicherter Lauf, der nach Neustart oder Neuladen nicht weiterläuft (Test, Lauf neben dem Alarm, Lauf eines früheren Alarms oder eines
        Alarms, der inzwischen deaktiviert ist): Gegendienste sofort ausführen und Geräte auf den Stand vor ihm zurückstellen, wie bei jedem Ende eines
        Laufs. Er war in dieser Instanz nie der laufende Lauf und hat keine Aufgaben: ein Lauf, der inzwischen begonnen hat, bleibt unberührt (1.142.0,
        Code-Review S, W2; bis 1.141.x wurde der gespeicherte Lauf zum laufenden und mit async_stop beendet, das brach einen solchen Lauf ab).

        Wie das Ende eines Alarms (_end_alarm) gibt er einem Alarm, der läuft oder währenddessen beginnt, dessen Geräte samt Zustand von vorher ab, statt
        sie zurückzustellen (K1, _owned_by_alarm), und der Alarm wartet kurz auf ein Gerät, das gerade zurückgestellt wird (_await_free). Bis 1.141.x
        schaltete das Zurückstellen eines gespeicherten Tests die Sirene eines Alarms wieder aus, der währenddessen begann (W4).
        """
        if blinks := self._blinks(old):
            old["snapshot"] = {**blinks, **(old.get("snapshot") or {})}  # Home Assistant fiel mitten im Blinken aus: das Gerät bliebe zufällig an oder aus
        old["yield"] = True
        self._stopping.append(old)
        try:
            await self._flush_undos(old)
            await self._restore(old)
        finally:
            self._ended(old)
        # Hat inzwischen ein Lauf begonnen, gehört die Ablage ihm (jeder Lauf schreibt sie spätestens mit seinem ersten Schritt, _execute)
        if self._run is None:
            await self._store.async_remove()
            if self._ctl.state != AlarmControlPanelState.TRIGGERED:
                await self._restore_handover()

    @staticmethod
    def _side_undos(saved: dict[str, Any]) -> list[dict[str, Any]]:
        """Vorgemerkte Gegendienste eines gespeicherten Laufs neben dem Alarm (nie eines Tests: dessen Ende schaltet immer sofort zurück)."""
        if saved.get("test") or not saved.get("after"):
            return []
        return [entry for entry in saved.get("undo") or [] if isinstance(entry, dict)]

    def _hold_undos(self, saved: dict[str, Any], pending: list[dict[str, Any]]) -> None:
        """
        Nach Neuladen oder Neustart: die Gegendienste eines Laufs neben dem Alarm mit ihrer Restzeit weiterführen, ohne seine Schritte. Der Lauf steht
        dafür als Lauf ohne Schritte da ("held") und verhält sich wie der alte: er endet nach dem letzten Gegendienst (_finish_after); Deaktivieren,
        Scharfschalten oder ein anderer Lauf neben dem Alarm beenden ihn und schalten sofort zurück (_stop_side_run), ein Alarm übernimmt die Gegendienste
        mit ihrer Zeit (_prepare). Nie ein Hindernis: scheitert das, schaltet es sofort zurück.
        """
        phase = saved.get("phase")
        run: dict[str, Any] = {"trigger": str(saved.get("trigger") or ""), "index": 0, "test": False, "after": True, "held": True, "snapshot": {}, "sonos": [],
                               "steps": [], "undo": list(pending)}
        if isinstance(phase, str) and phase in (*SIDE_PHASES, "disarmed"):
            run["phase"] = phase
        try:
            current = self._run
            if current is not None:
                # Während des Aufräumens (_retire wartet auf Geräte und Ablage) hat schon ein neuer Lauf begonnen: Sensoren und Zuhörer sind da schon aktiv
                # (Tür geöffnet, deaktiviert, Alarm). Er bleibt der laufende Lauf (1.141.1, Code-Review W5): bis 1.141.0 ersetzte ihn hier der Lauf ohne
                # Schritte, seine Aufgaben liefen verwaist weiter (ohne Ablage, ohne Ende, ohne Übergabe seiner Töne an einen Alarm), ein Alarm startete
                # seine Aktionen ein zweites Mal. Die Gegendienste gehen wie bei jedem anderen Ende des Laufs weiter.
                self._adopt_undos(current, pending)
                return
            self._run = run
            self._begun = run
            for entry in pending:
                self._arm_undo(run, entry)  # Restzeit; war die Zeit schon um, schaltet es sofort zurück
            self._store.async_delay_save(lambda: self._run or {}, 0)
            self._finish_after(run)
        except Exception:  # noqa: BLE001 - die Anlage startet in jedem Fall
            _LOGGER.exception("%s: the pending undo of a step could not be resumed; switching back now", self.entry.title)
            if self._run is run:
                self._run = None
                self._begun = None
            self.hass.async_create_task(self._flush_undos(run))

    def _adopt_undos(self, current: dict[str, Any], pending: list[dict[str, Any]]) -> None:
        """
        Gegendienste eines beendeten Laufs neben dem Alarm, während schon ein anderer Lauf läuft: ein Alarm übernimmt sie mit ihrer Zeit (wie _prepare), jeder
        andere Lauf (neben dem Alarm, Test) schaltet sie sofort zurück, wie wenn er den Lauf abgelöst hätte (_stop_side_run).
        """
        if not current.get("test") and not current.get("after"):
            self._take_undos(current, pending)
            self._store.async_delay_save(lambda: self._run or {}, 0)
            return
        self._background(self._flush_undos({"undo": list(pending)}))

    async def async_unload(self) -> None:
        """Beim Entladen (Neustart, neue Optionen) nur anhalten, nichts zurücksetzen: der Alarm geht weiter."""
        for unsub in self._unsubs:
            unsub()
        self._unsubs.clear()
        self._abort_test()
        self._cancel_timers()
        self._cancel_guard()
        self._hc_release(False)  # ein Neuladen beendet den Alarm nicht: die Pause bleibt nicht hängen, nach dem Start gilt sie wieder
        earlier, until = set(self._unwinding), self.hass.loop.time() + SERVICE_TIMEOUT
        await self._cancel_task()
        await self._await_ends(None, earlier, until)
        # Ein Lauf, der gerade endet, schaltet noch Geräte zurück. Die neue Instanz kennt ihn nicht: löste sie gleich danach Alarm aus, schaltete das alte Ende
        # ihren Lautsprecher aus (2.40.0, Review LOG-77). Kurz warten, nie ohne Grenze: ein hängendes Gerät hält das Neuladen nicht auf.
        until = self.hass.loop.time() + HANDOVER_TIMEOUT
        while self._stopping and (left := until - self.hass.loop.time()) > 0:
            await asyncio.wait({self.hass.async_create_background_task(self._busy_event.wait(), "alarmageddon workflow unload")}, timeout=left)
        if self._run is not None and not self._run.get("test"):
            # Stand des laufenden Alarms sofort schreiben (nicht erst verzögert): nach dem Neuladen geht es beim richtigen Schritt
            # weiter, kein Schritt läuft doppelt. Unter Aufsicht: eine hängende Ablage hält das Neuladen nicht auf.
            try:
                await self._watched(self._store.async_save(self._run), SNAPSHOT_TIMEOUT, "store")
            except Exception:  # noqa: BLE001 - ohne gespeicherten Stand beginnt der Ablauf nach dem Neuladen beim letzten gespeicherten Schritt
                _LOGGER.exception("%s: saving the state of the alarm actions failed", self.entry.title)

    @callback
    def _cancel_timers(self) -> None:
        if self._test_timer:
            self._test_timer()
            self._test_timer = None

    @callback
    def _cancel_guard(self) -> None:
        """
        Den Startwächter abbrechen: nur beim Entladen und bei "Alarmton stumm". Nie beim Ende eines Laufs (1.87.0): der Stopp des vorigen
        Alarms oder eines Tests lief bis 1.86.x oft erst an, nachdem ein neuer Alarm seinen Wächter schon gestellt hatte, und brach ihn ab.
        Nach dem Deaktivieren oder Quittieren tut der Wächter ohnehin nichts (_check_started prüft den Zustand).
        """
        if self._guard is not None:
            self._guard.cancel()
            self._guard = None

    @callback
    def _on_change(self) -> None:
        state = str(self._ctl.state)
        previous = self._last_state
        self._last_state = state
        if state != AlarmControlPanelState.DISARMED:
            self._mode_seen = self._ctl.mode
        if state == previous:
            return
        self._abort_test()  # die Anlage wurde wirklich geschaltet oder löst aus: ein Testlauf endet, bevor irgendetwas davon startet
        if state == AlarmControlPanelState.TRIGGERED:
            self._realarms = 0
            # Hauptablauf des Alarms (Modus oder "Immer aktiv"); ein zweiter Ablauf kommt in async_run aus demselben Plan dazu
            self._plan = list(self._ctl.alarm_plan())  # für die Aktionen nach dem Quittieren: am Ende ist der Plan des Automaten schon geleert
            trigger = self._plan[0]
            # Zuerst die Aufsicht, dann der Start: scheitert oder hängt der Start, beginnt der Wächter die Schritte selbst
            self._watch_start(trigger)
            self.hass.async_create_task(self._start(trigger))
        elif previous == AlarmControlPanelState.TRIGGERED:
            # Quittiert oder deaktiviert: alles stoppen und zurückstellen, danach die Aktionen nach dem Quittieren
            run = self._run if self._run and not self._run.get("test") and not self._run.get("after") else None
            plan = self._plan or ([run["trigger"], *([run["also"]["trigger"]] if isinstance(run.get("also"), dict) else [])] if run else [])
            self._plan = None
            # Deaktiviert (nicht nur quittiert): danach auch die Aktionen "Beim Deaktivieren" des Modus, der scharf war (1.27.0)
            self.hass.async_create_task(self._end(plan, self._mode_seen if state == AlarmControlPanelState.DISARMED else None))
        elif state in DELAY_PHASES:
            # Eine Verzögerung beginnt (1.18.0): die Aktionen dazu, solange sie läuft. Sie enden mit ihr (scharf, Alarm) oder
            # beim Deaktivieren; der Alarm wartet nie auf sie (async_run beendet sie unter Aufsicht).
            self.hass.async_create_task(self._start_delay(self._ctl.mode))
        elif state in ARMED_STATES and previous not in (None, AlarmControlPanelState.PENDING):
            # Scharf geschaltet (auch Wechsel des Modus): die Aktionen beim Scharfschalten dieses Modus. Nicht beim Start von Home
            # Assistant (da war die Anlage schon scharf) und nicht nach einem quittierten Alarm (der Zweig darüber).
            self.hass.async_create_task(self.async_run_armed(self._ctl.mode))
        elif state == AlarmControlPanelState.DISARMED:
            # Deaktiviert: ein Ton der Verzögerung oder der Aktivierungston, der noch läuft, wird sofort still; danach laufen die
            # Aktionen "Beim Deaktivieren" des Modus, der scharf war (1.27.0)
            self.hass.async_create_task(self._on_disarmed(self._mode_seen))

    async def _end(self, plan: list[str], disarmed_mode: str | None = None) -> None:
        self._realarms = 0
        await self._end_alarm(plan, disarmed_mode)

    async def _end_alarm(self, plan: list[str], disarmed_mode: str | None = None) -> None:
        """
        Der Alarm ist zu Ende: Ablauf stoppen und Geräte zurückstellen; erst dann laufen die Aktionen nach dem Quittieren, bei
        einem Deaktivieren danach (im selben Lauf) die Aktionen "Beim Deaktivieren" des Modus, der scharf war.

        Beginnt währenddessen ein neuer Alarm (quittiert, sofort wieder ausgelöst), übergibt der Stopp ihm die Geräte, die er schaltet
        (`yield_to_alarm`, siehe _owned_by_alarm): er stellt sie nicht mehr zurück.
        """
        await self.async_stop(yield_to_alarm=True)
        try:
            await self.async_run_after(plan, disarmed_mode)
        except Exception:  # noqa: BLE001 - das Ende des Alarms selbst ist schon erledigt
            _LOGGER.exception("%s: the actions after the alarm could not be started", self.entry.title)

    async def _stop_side_run(self) -> None:
        """Einen Lauf beim Scharfschalten oder nach dem Quittieren vorzeitig beenden: Schritte abbrechen, laufende Töne stoppen."""
        run = self._run
        if run is None or not run.get("after"):
            return
        pending = list(run.get("undo") or [])
        # Beginnt währenddessen ein Alarm, gibt der endende Lauf ihm die Geräte samt Zustand von vorher ab, statt sie zurückzustellen, und der
        # Alarm wartet kurz auf eines, das er gerade noch schaltet (K1, _owned_by_alarm, _await_free; Review LOG-72): bis 2.39.0 schaltete ein
        # endender Aktivierungs- oder Ausgangston den Alarmton auf demselben Lautsprecher aus. Ohne Alarm ändert die Marke nichts. Der Lauf zählt bis zu
        # seinem letzten Aufruf als endend, auch während seine Gegendienste laufen (LOG-79: sonst schaltete einer die Sirene mitten im Alarm aus).
        earlier = set(self._unwinding)
        run["yield"] = True
        self._stopping.append(run)
        try:
            until = self.hass.loop.time() + SERVICE_TIMEOUT
            await self._end_test()
            # Ein Ton räumt nach dem Abbruch für sich auf: der Lauf endet erst mit ihm. Sonst gälte er als beendet, während der Ton den Lautsprecher noch
            # zurückstellt, und ein Alarm wartete nicht (LOG-80)
            await self._await_ends(run, earlier, until)
            if self._run is not None:
                # Währenddessen hat ein neuer Lauf begonnen (der Alarm): ab hier gehören Lautsprecher und Ablage ihm. Ein Stopp
                # jetzt brächte seine Sirene zum Schweigen, das Löschen nähme ihm den Stand für den Neustart (1.18.0). Vorgemerkte
                # Gegendienste gehen mit ihrer Zeit an den Alarm.
                run["undo"] = []
                self._take_undos(self._run, pending)
                return
            # Den Schnappschuss von Sonos hat das Zurückstellen nach dem Ton verbraucht (auch wenn es scheiterte, nur nicht, wenn es noch hängt): ein Alarm, der
            # ab jetzt beginnt, erbt ihn nicht, sondern macht einen eigenen. Der gemerkte Stand der übrigen Lautsprecher gilt weiter (Review LOG-72)
            used = set(run.get("sonos") or [])
            run["snapshot"], run["sonos"] = {e: saved for e, saved in (run.get("snapshot") or {}).items() if e not in used}, []
            run["undo"] = pending
            await self._flush_undos(run)  # der Lauf endet vor der Zeit: die Geräte sofort zurück
            if self._run is not None:
                return  # während ein Gerät langsam oder gar nicht antwortete, begann ein neuer Lauf (der Alarm): Lautsprecher und Ablage gehören ihm (Review LOG-72)
            players = sorted({p for step in run.get("steps") or [] if step.get("type") in ("sound", "chime", "dechime", "prealarm") for p in step.get("players", [])})
            if players:
                await self._stop_players(players, run)
        finally:
            self._ended(run)
        if self._run is None:
            self.hass.async_create_task(self._store.async_remove())

    def steps_armed(self, mode: str | None) -> list[dict[str, Any]]:
        return active_steps((self.entry.options.get(CONF_WORKFLOWS_ARMED) or {}).get(mode or ""))

    async def async_run_armed(self, mode: str | None) -> bool:
        """
        Aktionen beim Scharfschalten starten (1.14.0): die Schritte, die der Nutzer unter "Anlage scharf geschaltet" gelegt hat,
        für den Modus, der gerade scharf wurde (zum Beispiel ein Aktivierungston). Der Lauf verhält sich wie die Aktionen nach dem
        Quittieren: unter Aufsicht, endet von selbst, stellt nichts zurück. Ein Alarm hat Vorrang und bricht ihn ab, Deaktivieren
        ebenso; läuft noch ein solcher Lauf (rasch hintereinander scharf geschaltet), ersetzt ihn der neue.
        """
        await self._yield_test()
        if self._run is not None and self._run.get("phase") in ("arming", "disarmed"):
            # Die Ausgangsverzögerung ist um: ihre Aktionen enden hier, auch wenn danach nichts folgt. Ebenso der Ton beim
            # Deaktivieren, der noch läuft, wenn wieder scharf geschaltet wird (1.27.0)
            await self._stop_side_run()
        steps = self.steps_armed(mode)
        if not steps or self._ctl.state not in ARMED_STATES or self._ctl.mode != mode:
            return False  # auch wenn der Modus während des Wartens wechselte: dessen Aktionen laufen schon (Review LOG-04)
        if self._run is not None:
            if not self._run.get("after"):
                return False  # ein Alarm oder ein Test läuft
            await self._stop_side_run()
            if self._run is not None or self._ctl.state not in ARMED_STATES or self._ctl.mode != mode:
                return False  # währenddessen begann ein Alarm oder ein anderer Lauf, oder der Modus gilt nicht mehr
        run: dict[str, Any] = {"trigger": mode, "index": 0, "test": False, "after": True, "phase": "armed", "snapshot": {}, "sonos": [], "steps": steps}
        self._run = run
        self._begin(run)
        return True

    def steps_delay(self, state: str, mode: str | None) -> list[dict[str, Any]]:
        """Schritte, die während der Verzögerung dieses Zustands laufen (Ausgang: arming, Eingang: pending), für den Modus."""
        conf = DELAY_PHASES[state][1]
        return active_steps((self.entry.options.get(conf) or {}).get(mode or ""))

    async def async_run_delay(self, mode: str | None, resumed: bool = False) -> bool:
        """
        Aktionen während einer Verzögerung starten (1.18.0): "Scharfschalten beginnt" (die Ausgangsverzögerung läuft) oder
        "Eingangsverzögerung läuft" (Zeit zum Deaktivieren). Der Lauf verhält sich wie die Aktionen beim Scharfschalten: unter
        Aufsicht, stellt nichts zurück, Deaktivieren beendet ihn sofort. Er endet mit der Verzögerung: scharf geschaltet
        (async_run_armed) oder Alarm (async_run, unter Aufsicht: der Alarm wartet nie auf ihn).

        `resumed`: nach einem Neuladen oder Neustart mitten in der Verzögerung läuft nur weiter, was der Verzögerung folgt (Töne mit
        "delay", Blinken ohne eigene Dauer), für die Restzeit; ein anderes Gerät wird nicht ein zweites Mal geschaltet.
        """
        state = str(self._ctl.state)
        if state not in DELAY_PHASES:
            return False
        phase = DELAY_PHASES[state][0]
        if self._run is not None and self._run.get("phase") == "disarmed":
            await self._stop_side_run()  # die Aktionen beim Deaktivieren enden, sobald wieder scharf geschaltet wird (oder ein Sensor auslöst)
        steps = self.steps_delay(state, mode)
        if resumed:
            steps = [step for step in steps if step.get("delay") or (step.get("type") == "action" and never_ends(step))]
        if not steps:
            return False
        held: list[dict[str, Any]] = []
        if resumed and self._run is not None and self._run.get("held") and self._run.get("phase") == phase:
            # Nach Neuladen oder Neustart mitten in der Verzögerung: die Gegendienste ihres Laufs gehen mit ihrer Zeit an den fortgesetzten Lauf
            # (1.141.0, Code-Review M7), statt sofort zurückzuschalten
            old_run, self._run = self._run, None
            held = list(old_run.get("undo") or [])
            old_run["undo"] = []
            for task in self._take_tasks():
                task.add_done_callback(_retrieve)
        if self._run is not None:
            if not self._run.get("after"):
                return False  # ein Alarm oder ein Test läuft
            await self._stop_side_run()
        if str(self._ctl.state) != state:
            if held:
                await self._flush_undos({"undo": held})  # währenddessen beendet: wie jedes Ende sofort zurück
            return False  # währenddessen scharf, ausgelöst oder deaktiviert
        if self._run is not None:
            if held:
                # Der Alarm hat begonnen: er übernimmt die Gegendienste mit ihrer Zeit, wie die eines laufenden Laufs neben ihm (_prepare)
                self._take_undos(self._run, held)
            return False  # währenddessen hat der Alarm begonnen: er hat Vorrang
        run: dict[str, Any] = {"trigger": mode, "index": 0, "test": False, "after": True, "phase": phase, "snapshot": {}, "sonos": [], "steps": steps}
        self._run = run
        for entry in held:
            run.setdefault("undo", []).append(entry)
            self._arm_undo(run, entry)
        try:
            self._begin(run)
        except Exception:
            if self._run is run:
                self._run = None  # kein halber Lauf bleibt stehen (er gälte sonst als laufend)
            raise
        return True

    async def _start_delay(self, mode: str | None, resumed: bool = False) -> None:
        """Aktionen einer Verzögerung starten. Sie sind Zusatz: scheitert ihr Start, steht es im Log, Automat und Alarm laufen weiter."""
        try:
            await self._yield_test()
            await self.async_run_delay(mode, resumed)
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001 - Sicherheitsregel: nichts aus den Verzögerungen darf den Alarm berühren
            _LOGGER.exception("%s: starting the actions of the delay failed; the alarm system goes on", self.entry.title)

    def _timed(self, step: dict[str, Any]) -> dict[str, Any] | None:
        """
        Schritt mit der Dauer, die jetzt gilt. Ein Ton "so lange wie die Verzögerung" (delay) bekommt die Restzeit der laufenden
        Verzögerung (Wert des Modus oder des Sensors, der sie ausgelöst hat): er endet zusammen mit ihr. Im Test eines Schritts läuft
        keine Verzögerung: dann gilt die eingestellte Zeit des Modus (Ausgangs- bzw. Eingangsverzögerung), höchstens so lange wie ein Test
        dauert (TEST_SECONDS); ist keine eingestellt, die Dauer des Schritts. None: nichts mehr zu spielen (die Verzögerung ist um).
        """
        if step.get("type") == "action" and never_ends(step) and (self._run or {}).get("phase") in ("arming", "pending"):
            # Blinken "solange die Verzögerung läuft" (2.43.0): endet genau mit ihr, auch wenn danach nichts folgt, das den Lauf beendet
            rest = self._ctl.delay_left()
            return {**step, "wait": False, "blink": {**step["blink"], "seconds": math.ceil(rest)}} if rest is not None and rest >= 1 else None
        if not step.get("delay") or step.get("type") not in ("chime", "prealarm"):
            return step
        run = self._run or {}
        left = self._ctl.delay_left() if run.get("phase") in ("arming", "pending") else None
        if left is None:
            plain = {key: value for key, value in step.items() if key != "delay"}
            configured = self._test_delay(step) if run.get("test") else 0
            return {**plain, "duration": min(configured, TEST_SECONDS)} if configured > 0 else plain
        if left < 1:
            return None
        return {**step, "duration": math.ceil(left)}

    def _test_delay(self, step: dict[str, Any]) -> int:
        """Die eingestellte Verzögerung des Modus, den der Test gerade prüft: Ausgang beim Aktivierungston, Eingang beim Voralarm."""
        return self.test_delay("arming" if step.get("type") == "chime" else "entry", str((self._run or {}).get("trigger")))

    def steps_after(self, trigger: str) -> list[dict[str, Any]]:
        return active_steps((self.entry.options.get(CONF_WORKFLOWS_AFTER) or {}).get(trigger))

    async def async_run_after(self, plan: list[str], disarmed_mode: str | None = None) -> bool:
        """
        Aktionen nach dem Quittieren starten (1.10.0): die Schritte, die der Nutzer hinter "Alarm endet" gelegt hat, für jeden
        Ablauf des beendeten Alarms (Modus, "Immer aktiv"; derselbe Ablauf nur einmal). Sie laufen unter derselben Aufsicht wie
        die Alarmaktionen. Ein neuer Alarm hat Vorrang: läuft schon einer, starten sie nicht, und ein Alarm bricht sie ab.

        `disarmed_mode`: wurde deaktiviert, folgen im selben Lauf die Aktionen "Beim Deaktivieren" dieses Modus (1.27.0).
        """
        steps: list[dict[str, Any]] = []
        seen: list[list[dict[str, Any]]] = []
        for trigger in plan:
            own = self.steps_after(trigger)
            if own and own not in seen:
                seen.append(own)
                steps.extend(own)
        if disarmed_mode:
            steps.extend(self.steps_disarmed(disarmed_mode))
        if not steps or self._run is not None or self._ctl.state == AlarmControlPanelState.TRIGGERED:
            return False
        run: dict[str, Any] = {"trigger": plan[0] if plan else str(disarmed_mode), "index": 0, "test": False, "after": True, "snapshot": {}, "sonos": [], "steps": steps}
        self._run = run
        self._begin(run)
        return True

    # ----- Aktionen bei einem stillen Alarm (1.62.0) -----

    @callback
    def _on_event(self, kind: str, data: dict[str, Any]) -> None:
        if kind == "sensor_report":
            self._abort_test()
            self.hass.async_create_task(self._start_report(data.get("scope"), data.get("sensor")))
        elif kind == "sensor_again":
            self.hass.async_create_task(self._realarm())

    # ----- Nachalarm (1.87.0, Entscheid des Nutzers 2026-11-24, Code-Review H2) -----

    def _alarm_done(self) -> bool:
        """Sind die Aktionen des laufenden Alarms durchgelaufen (alle Schritte, Töne nebenher und vorgemerkte Gegendienste)?"""
        run = self._run
        if run is None:
            return True
        if run.get("test") or run.get("after") or self._begun is not run:
            return False
        tasks = [self._task, self._also_task, *self._side_tasks]
        return all(task is None or task.done() for task in tasks)

    async def _realarm(self) -> None:
        """
        Ein weiterer Sensor im Zustand "Alarm": ist der Nachalarm der Anlage eingeschaltet und sind die Alarmaktionen durchgelaufen, starten sie
        erneut, höchstens realarm_count-Mal je Alarm. Der Zustand vor dem ersten Alarm bleibt der Stand für das Deaktivieren. Laufen die Aktionen
        noch (Sirene, "bis deaktiviert"), geschieht nichts: der Alarm ist ja noch hörbar. Zusatz: ein Fehler hier steht nur im Log.
        """
        try:
            if self._ctl.state != AlarmControlPanelState.TRIGGERED:
                return
            plan = self._plan or list(self._ctl.alarm_plan())
            if not plan:
                return
            trigger = plan[0]
            # Seit 1.89.0 je Auslöser des Alarms (Modus oder "Immer aktiv"), wenn "Einstellungen pro Modus" an ist
            enabled, limit = realarm_for(self.entry.options, trigger)
            if not enabled or self._realarms >= limit or not self._alarm_done():
                return
            if not self.steps(trigger):
                return
            self._realarms += 1
            self._ctl.emit("realarm", count=self._realarms)
            previous, self._run = self._run, None
            self._begun = None
            self._watch_start(trigger)
            await self._start(trigger, previous)
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001 - der Nachalarm ist Zusatz
            _LOGGER.exception("%s: the alarm actions could not be started again", self.entry.title)

    def steps_report(self, scope: str | None) -> list[dict[str, Any]]:
        """Schritte "Stiller Alarm" für den Auslöser: den Modus, in dem die Anlage scharf ist, oder "always" (immer aktiver Sensor)."""
        return active_steps((self.entry.options.get(CONF_WORKFLOWS_REPORT) or {}).get(scope or ""))

    async def _start_report(self, scope: str | None, sensor: str | None = None) -> None:
        """Aktionen eines stillen Alarms starten. Sie sind Zusatz: scheitert ihr Start, steht es im Log, Automat und Alarm laufen weiter."""
        try:
            await self._yield_test()
            await self.async_run_report(scope, sensor)
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001 - Sicherheitsregel: die Aktionen eines stillen Alarms dürfen Anlage und Alarm nie berühren
            _LOGGER.exception("%s: starting the actions of the silent alarm failed; the alarm system goes on", self.entry.title)

    async def async_run_report(self, scope: str | None, sensor: str | None = None) -> bool:
        """
        Aktionen "Stiller Alarm" starten: ein Sensor auf "Stiller Alarm" hat angesprochen (der Automat meldet es je Sensor höchstens einmal
        in REPORT_THROTTLE Sekunden). Nie ein Alarm. Der Lauf verhält sich wie die Aktionen beim Scharfschalten: unter Aufsicht, endet von
        selbst, stellt nichts zurück. Vorrang haben ein Alarm, ein Test und eine laufende Verzögerung (ihre Töne zählen die Zeit zum Alarm
        oder zum Scharfschalten herunter): dann startet er nicht. Jeden anderen Lauf neben dem Alarm ersetzt er (Aktivierungston, Aktionen
        nach dem Quittieren, ein früherer stiller Alarm). Ein Alarm bricht ihn ab, Deaktivieren ebenso. `sensor` wählt die Kameras (Aktion "Kamerabilder ans Handy").
        """
        steps = self.steps_report(scope)
        if not steps or not self._report_possible(scope):
            return False
        if self._run is not None:
            if not self._run.get("after") or self._run.get("phase") in ("arming", "pending"):
                return False
            await self._stop_side_run()
        if self._run is not None or not self._report_possible(scope):
            return False  # währenddessen begann ein Alarm oder eine Verzögerung, oder die Anlage wurde deaktiviert
        run: dict[str, Any] = {"trigger": str(scope), "index": 0, "test": False, "after": True, "phase": "report", "sensor": sensor, "snapshot": {}, "sonos": [], "steps": steps}
        self._run = run
        try:
            self._begin(run)
        except Exception:
            if self._run is run:
                self._run = None  # kein halber Lauf bleibt stehen (er gälte sonst als laufend)
            raise
        return True

    def _report_possible(self, scope: str | None) -> bool:
        """Gilt der stille Alarm noch? Nie im Alarm; die Aktionen eines Modus nur, solange die Anlage in diesem Modus scharf ist."""
        state = str(self._ctl.state)
        if state == AlarmControlPanelState.TRIGGERED:
            return False
        return scope == WORKFLOW_ALWAYS or (state in ARMED_STATES and self._ctl.mode == scope)

    def steps_disarmed(self, mode: str | None) -> list[dict[str, Any]]:
        """Schritte "Beim Deaktivieren" für den Modus, der scharf war (nicht für "Immer aktiv": dort wird nie scharf geschaltet)."""
        return active_steps((self.entry.options.get(CONF_WORKFLOWS_DISARMED) or {}).get(mode or ""))

    async def _on_disarmed(self, mode: str | None) -> None:
        """
        Die Anlage wurde deaktiviert (nicht aus einem Alarm, den _end behandelt): ein Ton der Verzögerung oder der Aktivierungston,
        der noch läuft, wird still, danach laufen die Aktionen "Beim Deaktivieren". Sie sind Zusatz: scheitert etwas hier, steht
        es im Log, Automat und Alarm laufen weiter.
        """
        try:
            await self._yield_test()
            if self._run is not None and self._run.get("phase") in SIDE_PHASES:
                await self._stop_side_run()
            await self.async_run_disarmed(mode)
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001 - Sicherheitsregel: nichts davon darf den Alarm oder das Scharfschalten berühren
            _LOGGER.exception("%s: starting the actions when disarming failed; the alarm system goes on", self.entry.title)

    async def async_run_disarmed(self, mode: str | None) -> bool:
        """
        Aktionen "Beim Deaktivieren" starten (1.27.0): die Schritte des Modus, der gerade scharf war (zum Beispiel ein
        Deaktivierungston). Sie laufen immer, wenn deaktiviert wird, auch mitten in der Verzögerung. Der Lauf verhält sich wie die
        Aktionen beim Scharfschalten: unter Aufsicht, endet von selbst, stellt nichts zurück. Scharfschalten oder ein Alarm beenden
        ihn sofort (sie ersetzen jeden Lauf neben dem Alarm).
        """
        steps = self.steps_disarmed(mode)
        if not steps or self._ctl.state != AlarmControlPanelState.DISARMED:
            return False
        if self._run is not None:
            if not self._run.get("after"):
                return False  # ein Test läuft
            await self._stop_side_run()
        if self._ctl.state != AlarmControlPanelState.DISARMED or self._run is not None:
            return False  # währenddessen wurde wieder scharf geschaltet oder ein Alarm begann
        run: dict[str, Any] = {"trigger": str(mode), "index": 0, "test": False, "after": True, "phase": "disarmed", "snapshot": {}, "sonos": [], "steps": steps}
        self._run = run
        try:
            self._begin(run)
        except Exception:
            if self._run is run:
                self._run = None  # kein halber Lauf bleibt stehen (er gälte sonst als laufend)
            raise
        return True

    @callback
    def _finish_after(self, run: dict[str, Any], *done: Any) -> None:
        """Die Aktionen nach dem Quittieren sind durch (auch die, die nebenher liefen): der Lauf endet von selbst, es gibt nichts zurückzustellen."""
        if self._run is not run:
            return
        if any(isinstance(task, asyncio.Task) and task.cancelled() for task in done):
            # Abgebrochen ist nicht durchgelaufen: beim Neuladen (async_unload) bricht der Lauf seine Aufgaben ab und wird danach gespeichert. Bis
            # 1.140.x beendete der Abbruch hier den Lauf und löschte die Ablage: ein vorgemerkter Gegendienst ging beim Neuladen verloren (1.141.0, M7).
            # Ein Gegendienst, den eine Gruppe ersetzt, hat einen Nachfolger, der den Lauf beendet; jedes andere Ende läuft über _stop_side_run.
            return
        pending = [task for task in self._side_tasks if not task.done()]
        if pending:
            for task in pending:
                task.add_done_callback(partial(self._finish_after, run))
            return
        self._run = None
        self._begun = None
        self._task = None
        self.hass.async_create_task(self._store.async_remove())

    async def _start(self, trigger: str, previous: dict[str, Any] | None = None) -> None:
        """Ablauf beim Alarm starten. Scheitert der Start selbst, beginnt der Wächter die Schritte sofort (nicht erst nach der Startgrenze)."""
        try:
            await self.async_run(trigger, previous=previous)
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001 - Sicherheitsregel: die Schritte laufen in jedem Fall
            _LOGGER.exception("%s: starting the alarm actions failed; the watchdog starts them", self.entry.title)
            self._check_started(trigger)

    # ----- Ablauf -----

    async def async_run(self, trigger: str, test: bool = False, steps: list[dict[str, Any]] | None = None, previous: dict[str, Any] | None = None,
                        limit: float = TEST_SECONDS, plan: TestRun | None = None) -> bool:
        """
        Ablauf starten. Mit `steps` (nur im Test) läuft genau diese Liste statt des gespeicherten Ablaufs: so lässt sich ein
        einzelner Schritt testen, auch einer, der noch nicht gespeichert ist. Test und Stopp wie beim ganzen Ablauf.
        `plan`: der Testlauf, zu dem dieser Test gehört; er endet spätestens nach `limit` Sekunden.

        Jedes Warten hier steht unter Aufsicht des Wächters (`_watched`): nichts vor dem ersten Schritt kann ihn länger als
        seine Grenze aufhalten (tests/test_action_hang.py prüft das auch am Quelltext).
        """
        # Nachalarm: der durchgelaufene Lauf desselben Alarms gibt seinen Stand von vorher weiter (Deaktivieren stellt auf den Stand vor dem ersten
        # Alarm zurück); seine Aufgaben sind schon zu Ende
        inherited: dict[str, Any] | None = previous if not test else None
        if self._run is not None and not test and (self._run.get("test") or self._run.get("after") or self._foreign(self._run)):
            # Echter Alarm während eines Tests: der Test endet sofort, der echte Ablauf startet. Sonst liefe im Testfenster
            # weder der Ablauf noch die Alarmmeldung (Sicherheitsregel: im Zweifel alarmieren)
            inherited = self._run
            # Seine Töne stellen die Lautsprecher nicht mehr zurück, die der Alarm übernimmt (Voralarm vor dem Alarmton auf demselben
            # Lautsprecher): ihr Zustand von vorher geht an den Alarm (1.87.0, Code-Review K1)
            inherited["yield"] = True
            try:
                await self._watched(self._end_test(), SNAPSHOT_TIMEOUT, "test")
            except asyncio.CancelledError:
                raise
            except Exception:  # noqa: BLE001 - das Ende des Tests darf den echten Alarm nie verhindern
                _LOGGER.exception("%s: ending the test of the alarm actions failed; the real alarm goes on", self.entry.title)
            if self._run is inherited:
                self._run = None  # auch wenn das Ende des Tests hängt: ab hier zählt nur der echte Alarm
            # Was währenddessen begann (das Deaktivieren startet seine eigenen Aktionen), bleibt der laufende Lauf (2.17.4, Review CORE-1)
        if not test and self._ctl.state != AlarmControlPanelState.TRIGGERED:
            # Während des Wartens deaktiviert oder quittiert (2.17.4, Review 2026-12-14, CORE-1): dann fand das Ende des Alarms noch keinen Lauf zum
            # Stoppen. Bis 2.17.3 starteten die Alarmaktionen danach trotzdem (Sirene bei deaktivierter Anlage, ein Ton "bis zum Deaktivieren" ohne
            # Ende), und der verwaiste Lauf hielt die Aktionen des nächsten Alarms auf. Der abgelöste Lauf endet wie jedes Ende eines Laufs
            # (Gegendienste, Zurückstellen), im Hintergrund: hier wartet nichts mehr.
            if inherited is not None:
                self.hass.async_create_task(self._retire(inherited))
            return False
        if self._run is not None:
            return False  # läuft schon (kein doppelter Ablauf bei mehreren Auslösungen)
        override = steps if test and steps else None
        steps = override or self.steps(trigger)
        if not steps:
            if inherited is not None:
                # Ein Alarm ohne eigene Aktionen löst einen Test oder einen Lauf neben dem Alarm ab: niemand stellte dessen Geräte je zurück (2.40.0, Review
                # LOG-74: die Sirene des Tests blieb an, auch nach dem Deaktivieren). Er endet wie jedes Ende eines Laufs, im Hintergrund.
                self.hass.async_create_task(self._retire(inherited))
            return False
        run: dict[str, Any] = {"trigger": trigger, "index": 0, "test": test, "snapshot": {}, "sonos": [], "steps": override}
        if not test:
            self._mark_alarm(run)
        elif plan is not None:
            run["plan"] = plan.id
        also = None if test else self._also(trigger)
        if also:
            # Zweiter Ablauf neben dem Hauptablauf, mit eigenem Stand (Schritt, Ende einer Wartezeit) für den Neustart
            run["also"] = {"trigger": also, "index": 0}
            steps = [*steps, *self.steps(also)]  # der Schnappschuss der Geräte umfasst beide Abläufe
        self._run = run
        try:
            await self._watched(self._prepare(run, steps, inherited), start_budget() - WATCHDOG_GRACE, "prepare")
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001 - die Vorbereitung ist Zusatz: scheitert sie, starten die Schritte ohne sie
            _LOGGER.exception("%s: preparing the alarm actions failed; they start without the snapshot", self.entry.title)
        if self._run is not run:
            return False  # währenddessen deaktiviert: nichts mehr starten
        self._begin(run)
        if test:
            # Ein Testlauf beendet seine Tests selbst; der Zeitgeber ist dort nur die Absicherung und kommt darum etwas später
            self._test_timer = async_call_later(self.hass, limit if plan is None else limit + WATCHDOG_GRACE, partial(self._test_over))
        return True

    async def _end_test(self) -> None:
        """
        Test beenden, weil ein echter Alarm kommt: Schritte abbrechen, nichts zurückstellen. Das Zurückstellen könnte hängen
        und dürfte ein Gerät nicht wieder ausschalten, das der echte Alarm gerade einschaltet; der echte Lauf übernimmt
        stattdessen den Schnappschuss des Tests (siehe _prepare).
        """
        self._cancel_timers()
        self._run = None
        await self._cancel_task()

    async def _prepare(self, run: dict[str, Any], steps: list[dict[str, Any]], inherited: dict[str, Any] | None = None) -> None:
        """
        Vor dem ersten Schritt: Zustand der Geräte merken (für die Wiederherstellung beim Deaktivieren) und den Lauf speichern
        (für den Neustart). Alles hier ist Zusatz: scheitert oder hängt es, starten die Schritte trotzdem (Wächter).
        """
        # Nach einem Testlauf steht jedes Gerät wieder wie vorher, auch eines ohne "Rückgängig" (das gilt für den Alarm, nicht für eine Probe)
        entities = sorted({e for s in steps for e in (switched_entities(s) if run.get("plan") else step_entities(s))})
        # Ein Ton des abgelösten Laufs, der noch spielt oder seinen Lautsprecher gerade zurückstellt: es gilt dessen Stand vor dem Ton (2.40.0, LOG-75).
        # Nur für Geräte dieses Alarms, die übrigen stellt der Ton selbst zurück
        tones, tones_sonos = self._tone_state(inherited)
        before = {**{e: saved for e, saved in tones.items() if e in entities}, **((inherited or {}).get("snapshot") or {})}
        if (inherited or {}).get("plan"):
            # Ein Testlauf merkt sich alle Geräte. Eines, das der Alarm selbst schaltet und das laut Einstellung danach so bleiben soll, stellt er nicht zurück
            stays = {e for s in steps for e in switched_entities(s)} - set(entities)
            before = {e: saved for e, saved in before.items() if e not in stays}
        sonos_before = [e for e in (inherited or {}).get("sonos") or [] if isinstance(e, str)] + [e for e in tones_sonos if e in entities]
        # Geräte, die ein endender Lauf (voriger Alarm, Voralarm) noch zurückstellen wollte: es gilt ihr Zustand vor jenem Lauf, nicht der
        # jetzige (der ist noch der Alarmzustand). Ihr Schnappschuss bei Sonos ist schon gemacht: nicht mit dem Alarmzustand überschreiben.
        taken, taken_sonos = self._taken_over(entities)
        # Nach einem abgebrochenen Test gilt dessen Schnappschuss: er zeigt die Geräte vor dem Test, nicht mitten im Test
        # Ein Gerät, das ein Lauf daneben mit "Rückgängig nach einer Zeit" geschaltet hat, stünde ohne den Alarm bald wieder zurück: dieser Stand gilt, nicht
        # der jetzige (2.40.0, LOG-76: der Gegendienst schaltete beim Deaktivieren aus, das Zurückstellen danach wieder ein)
        settled = {e: saved for e, saved in self._settled(inherited).items() if e in entities}
        run["snapshot"] = {**self._snapshot(entities), **settled, **before, **taken}
        known = {*sonos_before, *taken_sonos}
        run["sonos"] = sorted({*known, *await self._sonos_snapshot([e for e in entities if e not in known and e not in taken])})
        run["prepared"] = True
        # Was ein endender Lauf während des Merkens übergeben hat, gehört ebenfalls dazu (ab jetzt geht es direkt in diesen Lauf)
        late, late_sonos = self._taken_over([])
        run["snapshot"] = {**run["snapshot"], **late}
        run["sonos"] = sorted({*run["sonos"], *late_sonos})
        # Ein beendeter Test oder Lauf daneben hinterlässt vorgemerkte Gegendienste (Steckdose mit Sirene): der echte Alarm übernimmt sie
        # mit ihrer Zeit, sie gehen nie verloren und enden nie früher als eingestellt
        for entry in list((inherited or {}).get("undo") or []):
            run.setdefault("undo", []).append(entry)
            self._arm_undo(run, entry)
        # Wiederholen und Pausieren eines HealthCheck (1.80.0) gehören zum Alarm, nicht zum Lauf: ein Nachalarm ersetzt den Lauf, der Alarm geht weiter.
        # Bis 1.140.x blieben sie nach Nachalarm und Deaktivieren bestehen (1.141.0, Code-Review M6). Nie aus einem Test oder einem Lauf neben dem Alarm.
        if inherited and not run.get("test") and not inherited.get("test") and not inherited.get("after"):
            held = [e for e in inherited.get("hc") or [] if isinstance(e, dict)]
            if held:
                run["hc"] = [*[e for e in run.get("hc") or [] if e not in held], *held]
        if self._run is not run:
            return
        await self._save_run(run)

    async def _save_run(self, run: dict[str, Any]) -> None:
        """
        Stand vor dem ersten Schritt speichern (für die Wiederherstellung nach einem Neustart). Die Ablage darf den Alarm nie
        aufhalten: hängt sie, geht es nach SNAPSHOT_TIMEOUT ohne sie weiter (das Schreiben läuft weiter), scheitert sie, sofort.
        """
        task = self.hass.async_create_task(self._store.async_save(run), f"alarmageddon workflow store {self.entry.entry_id}")
        done, _pending = await asyncio.wait({task}, timeout=SNAPSHOT_TIMEOUT)
        if not done:
            task.add_done_callback(lambda t: t.cancelled() or t.exception())  # Ausnahme als abgeholt markieren
            _LOGGER.error("%s: saving the state of the alarm actions took too long; the actions start without it", self.entry.title)
            return
        if not task.cancelled() and task.exception() is not None:
            _LOGGER.error("%s: saving the state of the alarm actions failed (%s); the actions start without it", self.entry.title, task.exception())

    @staticmethod
    def _runs_alongside(step: dict[str, Any]) -> bool:
        """Schritt läuft nebenher, der nächste startet sofort (Standard für Gerät und Ton, siehe step_waits)."""
        return not step_waits(step)

    # ----- Wächter: Aufsicht über Start, Vorbereitung, jeden Schritt und den Ablauf als Ganzes -----

    async def _watched(self, coro: Any, budget: float, label: str) -> bool:
        """
        Etwas abwarten, aber höchstens `budget` Sekunden. Dauert es länger, geht der Ablauf ohne es weiter: die Aufgabe läuft
        im Hintergrund zu Ende (ein Skript soll fertig werden dürfen) und endet spätestens beim Deaktivieren; der Eingriff
        steht im Log und auf der Zeitachse des Alarms. Gibt zurück, ob es rechtzeitig fertig wurde; ein Fehler des
        Beaufsichtigten geht an den Aufrufer.
        """
        task = self._background(coro)
        try:
            done, _pending = await asyncio.wait({task}, timeout=budget)
        except asyncio.CancelledError:
            task.cancel()
            self._unwinding.add(task)
            task.add_done_callback(self._unwinding.discard)
            task.add_done_callback(_retrieve)
            raise
        if not done:
            self._late.add(task)
            task.add_done_callback(self._late.discard)
            task.add_done_callback(_retrieve)
            _LOGGER.error("%s: watchdog: '%s' did not finish within %.1f s; the alarm actions go on without waiting", self.entry.title, label, budget)
            self._note(label)
            return False
        if task.cancelled():
            return False
        task.result()
        self._selftest_hung_ok(label)
        return True

    def _note(self, label: str) -> None:
        """Eingriff des Wächters auf der Zeitachse des Alarms und im Selbsttest festhalten (nie mit einem Fehler)."""
        try:
            self._ctl.record("step_failed", action=label, reason="watchdog")
            selftest.async_note(self.hass, self.entry.entry_id, "step_hung", label, place=self._selftest_place(), label=label)
        except Exception:  # noqa: BLE001 - der Wächter selbst darf nie scheitern
            _LOGGER.exception("%s: the watchdog could not record its intervention", self.entry.title)

    # ----- Selbsttest (1.65.0): Ergebnis jedes Aufrufs, synchron und nie mit einem Fehler (der Alarm geht immer vor) -----

    def _selftest_place(self) -> dict[str, Any]:
        """Wo der Aufruf lief: Liste (Alarm, nach dem Quittieren, beim Scharfschalten ...), Auslöser und ob es ein Test war."""
        run = self._run or {}
        return {"area": "run", "list": str(run.get("phase") or ("after" if run.get("after") else "alarm")),
                "trigger": str(_LANE.get() or run.get("trigger") or ""), "test": bool(run.get("test"))}

    def _selftest(self, ok: bool, label: str, targets: Any, reason: str = "") -> None:
        """
        Gescheitert oder ohne Antwort: der Selbsttest hält es fest. Geklappt: ein Befund desselben Aufrufs (Dienst und Geräte) ist behoben,
        ob im Alarm oder im Test (Entscheid des Nutzers, 2026-11-18).
        """
        try:
            if not ok and self.testrun is not None and self.testrun.active:
                self.testrun.failed(_TESTED.get(), reason, targets)
            subject = selftest.call_subject(label, targets)
            if ok:
                selftest.async_resolve(self.hass, self.entry.entry_id, "step_failed", subject)
            else:
                selftest.async_note(self.hass, self.entry.entry_id, "step_failed", subject, place=self._selftest_place(), service=label,
                                    targets=selftest.call_targets(targets), reason=reason)
        except Exception:  # noqa: BLE001 - der Selbsttest hält nie einen Schritt auf
            _LOGGER.exception("%s: the self-test could not record the result of %s", self.entry.title, label)

    def _selftest_hung_ok(self, label: str) -> None:
        try:
            selftest.async_resolve(self.hass, self.entry.entry_id, "step_hung", label)
        except Exception:  # noqa: BLE001
            _LOGGER.exception("%s: the self-test could not clear %s", self.entry.title, label)

    def _also(self, trigger: str) -> str | None:
        """Zweiter Ablauf des laufenden Alarms neben `trigger` (aus dem Plan des Automaten), wenn es einen gibt."""
        try:
            plan = self._ctl.alarm_plan()
        except Exception:  # noqa: BLE001 - der Hauptablauf läuft in jedem Fall
            _LOGGER.exception("%s: the second flow of the alarm actions cannot be determined", self.entry.title)
            return None
        return next((flow for flow in plan if flow != trigger and self.steps(flow)), None)

    @staticmethod
    def _state(run: dict[str, Any], lane: str | None) -> dict[str, Any]:
        """Gespeicherter Stand eines Ablaufs: der Lauf selbst für den Hauptablauf, `run["also"]` für den zweiten."""
        also = run.get("also")
        if lane is not None and isinstance(also, dict) and also.get("trigger") == lane and lane != run.get("trigger"):
            return also
        return run

    @callback
    def _begin(self, run: dict[str, Any]) -> bool:
        """Die Schritte eines Laufs starten, genau einmal: nach der Vorbereitung oder, wenn die ausbleibt, durch den Wächter."""
        if self._run is not run or self._begun is run:
            return False
        self._begun = run
        self._spawn(run, 0)
        also = run.get("also")
        if isinstance(also, dict) and also.get("trigger"):
            self._spawn(run, 0, str(also["trigger"]))
        return True

    @callback
    def _spawn(self, run: dict[str, Any], start: int, lane: str | None = None) -> None:
        """Einen Ablauf ab `start` starten: den Hauptablauf oder (mit `lane`) den zweiten. Beide stehen unter derselben Aufsicht."""
        main = lane is None or lane == run["trigger"]
        trigger = run["trigger"] if main else lane
        self._positions[trigger] = start
        task = self._background(self._execute(trigger, start))
        if main:
            self._task = task
        else:
            self._also_task = task
        task.add_done_callback(partial(self._on_flow_done, run, trigger))

    @callback
    def _on_flow_done(self, run: dict[str, Any], trigger: str, task: asyncio.Task) -> None:
        """
        Aufsicht über den Ablauf als Ganzes: Endet er mit einem Fehler (ein Fehler ausserhalb eines Schritts, den die Schleife
        nicht abfängt), geht es mit dem nächsten Schritt weiter. Jeder Abbruch rückt um mindestens einen Schritt vor: nach dem
        letzten Schritt ist Schluss, eine Endlosschleife ist ausgeschlossen. Gilt für jeden der beiden Abläufe für sich.
        """
        main = trigger == run["trigger"]
        if task.cancelled() or self._run is not run or (self._task if main else self._also_task) is not task:
            return
        error = task.exception()
        if error is None:
            if run.get("after"):
                self._finish_after(run)
            elif run.get("plan"):
                self._background(self._end_test_when_idle(run))
            elif run.get("test") and self._sound_only(run):
                # Test von Tönen: ist alles gespielt, endet der Test (der Stopp-Knopf im Panel verschwindet), nicht erst nach dem Zeitfenster
                self._background(self._end_test_when_idle(run))
            elif not run.get("test"):
                # Durchgelaufen: nach Neuladen oder Neustart beginnt kein Schritt mehr (_resume_at). Erst nach dem Ende, nie vor dem letzten Schritt
                try:
                    self._state(run, trigger)["done"] = True
                    self._store.async_delay_save(lambda: self._run or {}, 0)
                except Exception:  # noqa: BLE001 - Mitschreiben ist Zusatz
                    _LOGGER.exception("%s: noting that the alarm actions are finished failed", self.entry.title)
            return
        position = self._positions.get(trigger, 0)
        _LOGGER.error("%s: watchdog: the alarm actions (%s) stopped unexpectedly at step %s; continuing with the next step",
                      self.entry.title, trigger, position + 1, exc_info=error)
        self._note("flow")
        try:
            count = len((run.get("steps") if main else None) or self.steps(trigger))
        except Exception:  # noqa: BLE001 - ohne lesbare Schritte gibt es nichts fortzusetzen
            return
        if position + 1 < count:
            self._spawn(run, position + 1, trigger)

    @callback
    def _watch_start(self, trigger: str) -> None:
        """Aufsicht über den Start: läuft neben dem Start her und greift ein, wenn der erste Schritt ausbleibt."""
        if self._guard is not None:
            self._guard.cancel()
        self._guard = self._background(self._start_guard(trigger))

    async def _start_guard(self, trigger: str) -> None:
        # Echte Zeit, nicht die Zeitgeber von HA: der Wächter misst, wie lange der Start wirklich dauert
        await asyncio.sleep(start_budget())
        self._guard = None
        self._check_started(trigger)

    @callback
    def _check_started(self, trigger: str) -> None:
        """
        Letzte Sicherung: Ist der Alarm noch aktiv und hat kein Schritt begonnen, starten die Schritte jetzt ohne Vorbereitung
        (kein Schnappschuss: die Geräte kehren dann beim Deaktivieren nicht von selbst zurück, aber die Sirene läuft).
        """
        if self._ctl.state != AlarmControlPanelState.TRIGGERED:
            return
        run = self._run
        foreign = run is not None and self._foreign(run)
        if run is not None and not run.get("test") and not run.get("after") and self._begun is run and not foreign:
            return  # die Schritte laufen oder sind durchgelaufen
        try:
            steps = self.steps(trigger)
        except Exception:  # noqa: BLE001 - ohne lesbare Schritte gibt es nichts zu starten
            _LOGGER.exception("%s: watchdog: the alarm actions cannot be read", self.entry.title)
            return
        if not steps:
            return
        _LOGGER.error("%s: watchdog: the alarm actions did not start within %.1f s; starting them now without preparation",
                      self.entry.title, start_budget())
        if run is None or run.get("test") or run.get("after") or foreign:
            # Kein Lauf (der Start ist gescheitert), noch der Test (sein Ende hängt) oder ein liegengebliebener Lauf eines früheren Alarms (CORE-1):
            # ein neuer Lauf, die Aufgaben des alten enden
            if run is not None:
                run["yield"] = True  # seine Töne geben die Lautsprecher an den Alarm ab (1.87.0)
            for task in self._take_tasks():
                task.add_done_callback(_retrieve)
            inherited = run or {}
            taken, taken_sonos = self._taken_over([])
            run = {"trigger": trigger, "index": 0, "test": False, "snapshot": {**dict(inherited.get("snapshot") or {}), **taken},
                   "sonos": sorted({*(inherited.get("sonos") or []), *taken_sonos}), "steps": None, "prepared": True}
            self._mark_alarm(run)
            also = self._also(trigger)
            if also:
                run["also"] = {"trigger": also, "index": 0}
            self._run = run
        self._note("start")
        self._begin(run)

    def _background(self, coro: Any) -> asyncio.Task:
        # Hintergrund-Task: Ein Ablauf kann minutenlang warten; HA soll beim Start oder in Tests nicht auf ihn warten
        return self.hass.async_create_background_task(coro, f"alarmageddon workflow {self.entry.entry_id}")

    async def _sleep(self, seconds: float) -> None:
        """Warten über die Zeitgeber von HA (Ziel ist eine @callback-Funktion, keine lambda, siehe LEARNINGS)."""
        if seconds <= 0:
            return  # nichts zu warten (auch: die Zeit eines Schritts war beim Wiederanlauf schon um)
        future = self.hass.loop.create_future()

        @callback
        def _done(_now: Any = None) -> None:
            if not future.done():
                future.set_result(None)

        unsub = async_call_later(self.hass, seconds, _done)
        try:
            await future
        finally:
            unsub()

    def _sound_only(self, run: dict[str, Any]) -> bool:
        """Besteht der Test nur aus Tönen (und Meldung, Kamerabildern, Warten)? Bei Geräteaktionen bleibt er bis zum Ende des Zeitfensters: der Nutzer soll die Wirkung sehen."""
        try:
            steps = run.get("steps") or self.steps(run["trigger"])
            return all(step.get("type") in ("sound", "chime", "dechime", "prealarm", "notify", "camera", "wait") for step in flat_steps(steps))
        except Exception:  # noqa: BLE001 - ohne lesbare Schritte bleibt es beim Zeitfenster
            return False

    async def _end_test_when_idle(self, run: dict[str, Any]) -> None:
        """Wartet, bis die Töne des Tests zu Ende gespielt sind (sie laufen nebenher), und beendet den Test dann. Nur ein Test, nie ein echter Ablauf."""
        pending = {task for task in self._side_tasks if not task.done()}
        if pending:
            await asyncio.wait(pending)
        if self._run is run and run.get("plan"):
            if self.testrun is not None and self.testrun.id == run["plan"]:
                self.testrun.idle()  # der Testlauf beendet seinen Test selbst (er lässt die Geräte noch einen Moment so stehen)
        elif self._run is run and run.get("test"):
            self.hass.async_create_task(self.async_stop())

    @callback
    def _test_over(self, _now: Any = None) -> None:
        self._test_timer = None
        if self._run and self._run.get("test"):
            self.hass.async_create_task(self.async_stop())

    async def _execute(self, trigger: str, start: int) -> None:
        """
        Die Schritte der Reihe nach. Jeder abgewartete Schritt läuft unter Aufsicht des Wächters (`_watched` mit der Grenze aus
        step_budget): keiner hält den nächsten länger auf als seine eigene Grenze, gleich aus welchem Grund.
        """
        _LANE.set(trigger)  # gilt für diese Aufgabe und alle, die sie startet (Schritte unter Aufsicht)
        main = trigger == (self._run or {}).get("trigger")
        steps = ((self._run or {}).get("steps") if main else None) or self.steps(trigger)
        test = bool(self._run and self._run.get("test"))
        try:
            self._resume_endless(trigger, steps, start, test)
        except Exception:  # noqa: BLE001 - Sicherheitsregel: die Schritte laufen in jedem Fall
            _LOGGER.exception("%s: resuming the groups of the alarm actions failed", self.entry.title)
        try:
            self._resume_groups(trigger, steps, start, test)
        except Exception:  # noqa: BLE001 - Sicherheitsregel: die Schritte laufen in jedem Fall
            _LOGGER.exception("%s: resuming the groups running alongside the alarm actions failed", self.entry.title)
        try:
            self._resume_tones(trigger, steps, start, test)
        except Exception:  # noqa: BLE001 - Sicherheitsregel: die Schritte laufen in jedem Fall
            _LOGGER.exception("%s: resuming the tones of the alarm actions failed", self.entry.title)
        for index in range(start, len(steps)):
            if self._run is None:
                return
            self._positions[trigger] = index  # zuerst und ohne Fehlerquelle: hier macht der Wächter nach einem Abbruch weiter
            step = steps[index]
            if step.get("type") == "off":
                continue  # deaktiviert (active_steps): hält nur seine Stelle frei
            try:
                # Ein Ton, der der Verzögerung folgt, bekommt hier seine Dauer (die Restzeit); ist sie um, entfällt der Schritt
                timed = self._timed(step)
            except Exception:  # noqa: BLE001 - Sicherheitsregel: ohne Restzeit gilt die Dauer des Schritts
                _LOGGER.exception("%s: the duration of step %s cannot be determined", self.entry.title, index + 1)
                timed = step
            if timed is None:
                continue
            step = timed
            try:
                # Mitschreiben (gespeicherter Stand für den Neustart, Zeitachse) ist Zusatz: ein Fehler darin hält keinen Schritt auf
                self._state(self._run, trigger)["index"] = index
                self._store.async_delay_save(lambda: self._run or {}, 0)
                self._record(step, test)
            except Exception:  # noqa: BLE001 - Sicherheitsregel: die Schritte laufen in jedem Fall
                _LOGGER.exception("%s: bookkeeping for step %s of the alarm actions failed", self.entry.title, index + 1)
            try:
                if self._runs_alongside(step):
                    # Nicht abwarten: läuft nebenher, der nächste Schritt startet sofort (langer Alarmton, träges Gerät)
                    group = as_group(step)
                    if group is not None and group.get("mode") == "until_disarmed":
                        self._note_endless(trigger, index, test)
                    elif group is not None:
                        self._note_group(trigger, index, group, test)
                    elif step.get("type") in TONE_RESUME_TYPES:
                        rest = self._note_tone(trigger, index, step, test)
                        if rest is None:
                            continue  # der Ton hat vor einem Neuladen oder Neustart begonnen, seine Zeit ist um: nie länger als eingestellt
                        step = rest
                    task = self._background(self._side(step, test, index))
                    self._side_tasks.add(task)
                    task.add_done_callback(self._side_tasks.discard)
                    continue
                await self._watched(self._step(step, test), step_budget(step), self._label(step))
            except asyncio.CancelledError:
                raise
            except Exception:  # noqa: BLE001 - Sicherheitsregel: ein fehlerhafter Schritt stoppt die anderen nicht
                _LOGGER.exception("%s: step %s of the alarm actions failed", self.entry.title, index + 1)

    @staticmethod
    def _label(step: dict[str, Any]) -> str:
        """Bezeichnung eines Schritts für Log und Zeitachse (ohne Daten des Schritts)."""
        kind = str(step.get("type") or "?")
        return str(step.get("action") or kind) if kind == "action" else kind

    async def _side(self, step: dict[str, Any], test: bool, index: int) -> None:
        """Schritt ohne Abwarten: Fehler werden nur protokolliert, sie halten nichts auf."""
        try:
            # Nicht fortsetzbar über die Stelle des Ablaufs (der ist längst weiter). Töne und Gruppen nebenher merken ihren Stand selbst
            # (_note_tone, _note_endless, _note_group): `index` nennt der Gruppe, wo ihr Vermerk steht
            await self._step(step, test, resumable=False, place=index if index >= 0 else None)
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001 - Sicherheitsregel: ein fehlerhafter Schritt stoppt die anderen nicht
            _LOGGER.exception("%s: step %s of the alarm actions (not awaited) failed", self.entry.title, index + 1)

    def _healthcheck(self, step: dict[str, Any], test: bool) -> None:
        """
        Aktion "HealthCheck melden" (1.77.0): der Aufruf läuft als eigene Aufgabe des HealthCheck (nie abwarten, höchstens HEALTHCHECK_TIMEOUT), ein Fehler
        hier hält keinen anderen Schritt auf. Es gibt den Dienst nicht mehr oder der Zusatz passt nicht zur Adresse: nichts geht hinaus, der Selbsttest
        findet es in den Aktionen (`healthcheck_missing`) und dieser Schritt vermerkt es als Befund der Laufzeit.
        """
        try:
            healthcheck = self.hass.data.get(DATA_HEALTHCHECK)
            sent = healthcheck.async_report(str(step.get("check_id") or ""), str(step.get("suffix") or ""), test=test) if healthcheck is not None else None
            if test and self.testrun is not None:
                self.testrun.watch(_TESTED.get(), sent)
            if sent is None:
                _LOGGER.warning("%s: a health check step of the alarm actions found no service or its suffix does not fit", self.entry.title)
                self._selftest(False, "healthcheck.report", [], "no_service")
            else:
                self._selftest(True, "healthcheck.report", [])  # derselbe Aufruf klappt wieder: der Befund ist behoben
                if not test and (step.get("repeat") is True or step.get("pause") is True):
                    self._hc_hold({"hid": str(step.get("check_id") or ""), "suffix": str(step.get("suffix") or ""), "repeat": step.get("repeat") is True, "pause": step.get("pause") is True})
        except Exception:  # noqa: BLE001 - Sicherheitsregel: ein fehlerhafter Schritt stoppt die anderen nicht
            _LOGGER.exception("%s: a health check step of the alarm actions failed", self.entry.title)

    def _camera(self, step: dict[str, Any], test: bool) -> None:
        """
        Aktion "Kamerabilder ans Handy" (2.51.0): die Kameras arbeiten als eigene Aufgabe (cameras.async_send), der Ablauf wartet nie auf sie. Gibt es sie gerade
        nicht (Start von Home Assistant mitten im Alarm), holen sie die Aktion aus der Aufzeichnung nach.
        """
        try:
            cameras = getattr(getattr(self.entry, "runtime_data", None), "cameras", None)
            run, sent = self._run or {}, None
            phase = str(run.get("phase") or ("after" if run.get("after") else "alarm"))
            if cameras is not None and test:
                ref, plan = _TESTED.get(), self.testrun
                if plan is not None and ref is not None:
                    phase = plan.phase_of(ref)
                sent = cameras.async_send(step, phase, trigger=str(run.get("trigger") or ""), once=plan is not None and ref is not None and plan.mode == "step")
                # Der Test endet erst, wenn die Bilder da sind, und bricht sie mit seinem Ende ab. Ein echter Lauf wartet nie auf sie
                self._side_tasks.add(sent)
                sent.add_done_callback(self._side_tasks.discard)
            elif cameras is not None:
                sent = cameras.async_send(step, phase, self._ctl.triggered_by if phase == "pending" else run.get("sensor"))
            if test and self.testrun is not None:
                self.testrun.watch(_TESTED.get(), sent, "camera")
        except Exception:  # noqa: BLE001 - Sicherheitsregel: ein fehlerhafter Schritt stoppt die anderen nicht
            _LOGGER.exception("%s: a camera step of the alarm actions failed", self.entry.title)

    # Wiederholen und Pausieren bei "HealthCheck melden" (1.80.0): nur im Ablauf eines echten Alarms (nie im Test, nie in den Läufen neben dem Alarm). Der Eintrag
    # steht im gespeicherten Stand des Laufs (run["hc"]), damit er einen Neustart mitten im Alarm übersteht; er endet mit dem Alarm (async_stop). Nichts hier hält
    # einen Schritt oder den Alarm auf: alles läuft im HealthCheck als Zeitgeber und Hintergrundaufgabe, jeder Fehler steht nur im Log.
    def _hc_hold(self, entry: dict[str, Any], now: bool = False) -> None:
        run = self._run
        if run is None or run.get("test") or run.get("after") or run.get("phase"):
            return
        entries = run.setdefault("hc", [])
        if entry not in entries:
            entries.append(entry)
        self._hc_apply(entries, now)

    def _hc_apply(self, entries: list[dict[str, Any]], now: bool = False) -> None:
        self.hass.data.setdefault(DATA_HEALTHCHECK_HOLDS, {})[self.entry.entry_id] = [dict(e, now=now) for e in entries]
        if (healthcheck := self.hass.data.get(DATA_HEALTHCHECK)) is not None:
            healthcheck.async_sync_holds()

    def _hc_release(self, ended: bool) -> None:
        """`ended`: der Alarm ist vorbei (die Lebenszeichen laufen wieder an); sonst nur ein Neuladen (der Alarm geht weiter)."""
        try:
            if self.hass.data.setdefault(DATA_HEALTHCHECK_HOLDS, {}).pop(self.entry.entry_id, None) is not None and (healthcheck := self.hass.data.get(DATA_HEALTHCHECK)) is not None:
                healthcheck.async_sync_holds(ended=ended)
        except Exception:  # noqa: BLE001 - das Ende des Alarms geht in jedem Fall weiter
            _LOGGER.exception("%s: the health check holds of the alarm could not be released", self.entry.title)

    def _record(self, step: dict[str, Any], test: bool) -> None:
        """Zeitachse des Alarms: welcher Schritt wann gestartet ist (ohne Daten, nur Art, Aktion und Ziele)."""
        entry: dict[str, Any] = {"step": step.get("type"), "test": test}
        if step.get("type") == "action":
            entry["action"] = step.get("action")
            entry["targets"] = list(step.get("target") or [])
            if "blink" in step:
                entry["blink"] = True
        elif step.get("type") in ("sound", "chime", "dechime", "prealarm"):
            entry["targets"] = list(step.get("players") or [])
            entry["sound"] = step.get("sound")
        elif step.get("type") == "wait":
            entry["seconds"] = step.get("seconds")
        elif step.get("type") == "camera":
            entry.update(order_of(step))  # alles, was die Kameras nach einem Neuladen brauchen (cameras._begin)
        elif step.get("type") == "group":
            entry["mode"] = step.get("mode")
            entry["count"] = group_rounds(step) if step.get("mode") == "count" else None
            entry["seconds"] = step.get("seconds") if step.get("mode") == "duration" else None
            entry["steps"] = len(group_steps(step))
        # Phase im Protokoll (2.46.0): ein Lauf neben dem Alarm (etwa ein Stiller Alarm) nennt seine Liste; ohne Angabe gilt der Zustand der Anlage
        run = self._run or {}
        if phase := run.get("phase") or ("after" if run.get("after") else None):
            entry["phase"] = phase
        self._ctl.record("step", **entry)

    def _remaining(self, seconds: float) -> float:
        """
        Verbleibende Zeit eines abgewarteten Schritts mit eingestellter Dauer (Warten, Alarmton mit Dauer).

        Die Dauer bestimmt der Nutzer, und sie zählt ab dem ersten Start des Schritts: Beim ersten Start wird das Ende gemerkt
        (im gespeicherten Stand des Laufs); nach einem Neuladen (Einstellungen mitten im Alarm gespeichert) oder einem
        Neustart von Home Assistant läuft nur der Rest. So schaltet "Sirene ein, 3 Minuten warten, Sirene aus" auch dann
        nach 3 Minuten aus und nicht erst nach einer vollen Wartezeit obendrauf (rechtlich wichtig: die Sirene endet nach
        der vom Betreiber gewählten Zeit).
        """
        run = self._run
        if run is None:
            return float(seconds)
        now = dt_util.utcnow()
        lane = _LANE.get() or run.get("trigger")
        state = self._state(run, lane)  # jeder Ablauf merkt das Ende seines eigenen Schritts
        position = self._positions.get(lane, 0)
        saved = state.get("until")
        if isinstance(saved, dict) and saved.get("index") == position:
            end = dt_util.parse_datetime(str(saved.get("at") or ""))
            if end is not None:
                # Nie länger als eingestellt (auch nicht nach einem Sprung der Uhr), nie negativ
                return min(float(seconds), max(0.0, (end - now).total_seconds()))
        state["until"] = {"index": position, "at": (now + timedelta(seconds=seconds)).isoformat()}
        try:
            self._store.async_delay_save(lambda: self._run or {}, 0)
        except Exception:  # noqa: BLE001 - Mitschreiben hält den Schritt nie auf
            _LOGGER.exception("%s: saving the end of a timed step failed", self.entry.title)
        return float(seconds)

    async def _step(self, step: dict[str, Any], test: bool, resumable: bool = True, place: int | None = None) -> None:
        """
        Einen Schritt ausführen. `resumable`: abgewarteter Schritt (seine Dauer zählt über Neuladen und Neustart hinweg). `place`: Stelle eines
        Schritts, der im Ablauf nebenher läuft (nur die Gruppe braucht sie, für ihren Vermerk im Lauf).
        """
        ref, plan = step.get(TEST_REF) if test else None, self.testrun
        if ref is None or plan is None:
            await self._do_step(step, test, resumable, place)
            return
        token = _TESTED.set(ref)  # gilt für diesen Schritt und alle Aufgaben, die er startet
        plan.began(ref)
        try:
            await self._do_step(step, test, resumable, place)
        except Exception:
            plan.failed(ref, "error")
            raise
        finally:
            _TESTED.reset(token)
            plan.ended(ref)

    async def _do_step(self, step: dict[str, Any], test: bool, resumable: bool, place: int | None) -> None:
        kind = step.get("type")
        if kind == "group":
            await self._group(step, test, resumable, place)
        elif kind == "wait":
            # Auch halbe Sekunden: der Takt eines Blinkens (2.45.0). Ganzzahlig gerechnet wäre 0.5 keine Pause, die Lampe ginge sofort wieder aus
            seconds = max(0.0, float(step.get("seconds", 0) or 0))
            await self._sleep(self._remaining(seconds) if resumable else seconds)
        elif kind == "notify":
            self._notifier.send_alarm(test=test, step=step)
        elif kind == "healthcheck":
            self._healthcheck(step, test)
        elif kind == "camera":
            self._camera(step, test)
        elif kind == "action" and "blink" in step:
            await self._blink(step, test, resumable, place)
        elif kind == "action":
            parts = split_mixed(step)
            if parts == [step]:
                await self._action(step, test, resumable)
            else:
                # Verschiedene Gerätearten (2.40.0, Review LOG-33): jede mit ihrem Dienst, nebeneinander. Eine Art, die hängt oder scheitert, hält die
                # übrigen nie auf; der Schritt gilt danach als gescheitert wie bisher
                results = await asyncio.gather(*(self._action(part, test, resumable) for part in parts), return_exceptions=True)
                for error in results:
                    if isinstance(error, BaseException):
                        raise error
        elif kind == "sound":
            await self._play(step, resumable)
        elif kind == "chime" and step.get("delay"):
            # Aktivierungston, solange die Verzögerung läuft: durchgehend bis zu ihrem Ende (kein Abzählen ganzer Wiederholungen)
            await self._play({**step, "sound": step.get("sound", "tone_pip"), "duration": int(step.get("duration") or 3)})
        elif kind in ("chime", "dechime"):
            await self._play_whole(step)
        elif kind == "prealarm":
            # Voralarm: derselbe Weg wie der Alarmton, als Schleife über seine Dauer (nie endlos)
            await self._play({**step, "sound": step.get("sound", "pre_beep"), "duration": int(step.get("duration") or 20)})
        elif kind == "acknowledge":
            # Alarm quittieren: im Test nie (ein Test darf den echten Zustand nicht ändern). Der Stopp des Ablaufs läuft als eigene
            # Aufgabe (_on_change), dieser Schritt kehrt vorher zurück und wird nicht selbst abgebrochen
            if not test:
                self._ctl.acknowledge(self._notifier.text("by_step"))

    async def _action(self, step: dict[str, Any], test: bool, resumable: bool, late: bool = False) -> None:
        """
        "Gerät schalten". Mit "Warten, bis zurückgeschaltet" (waits_for_undo, 1.141.1) wartet der Schritt danach, bis der vorgemerkte Gegendienst
        ausgeführt ist (oder der Lauf endet: Deaktivieren, Quittieren und das Ende eines Tests schalten sofort zurück). Die Zeit zählt ab dem Aufruf, auch
        über Neuladen und Neustart: steht der Ablauf danach wieder an diesem Schritt, ruft er das Gerät nicht noch einmal auf und wartet nur den Rest
        (nie länger als eingestellt). Die Grenze des Wächters liegt über der eingestellten Zeit (step_budget).

        Fehlt ein Gerät beim Start von Home Assistant noch, holt _miss den Schritt für dieses Gerät nach, die übrigen schalten sofort; ein Schritt ohne
        ein einziges Gerät hält den Ablauf nicht auf. `late`: dieser Aufruf ist das Nachholen.
        """
        domain, _, service = str(step.get("action", "")).partition(".")
        data = dict(step.get("data") or {})
        if step.get("target"):
            data["entity_id"] = list(step["target"])
        hold = waits_for_undo(step) and not late
        if hold and resumable and self._begun_before():
            await self._await_undo(self._find_undo(domain, service, data))
            return
        if not late:
            targets = [t for t in data.get("entity_id") or [] if isinstance(t, str)]
            missing = self._absent(domain, service, targets, test)
            for key in missing:
                self._miss(key, {"step": {**step, "target": [key]} if targets else dict(step)}, domain, service)
            if missing:
                ready = [t for t in targets if t not in missing]
                if not ready:
                    return
                data["entity_id"] = ready
        if not test:
            await self._await_free([t for t in data.get("entity_id") or [] if isinstance(t, str)])
        try:
            await self._bounded(self.hass.services.async_call(domain, service, data, blocking=True), f"{domain}.{service}", targets=data.get("entity_id"))
        except asyncio.CancelledError:
            raise
        except Exception:
            # Der Aufruf hat nicht rechtzeitig geantwortet oder einen Fehler gemeldet: das Gerät kann trotzdem geschaltet haben (ein hängender Aufruf
            # läuft weiter und kommt später an, von mehreren Zielen scheitert eines). "Nach einer Zeit rückgängig machen" gilt darum auch dann
            # (1.144.0, Durchsicht des Ablaufs 2026-12-05): bis 1.143.0 wurde der Gegendienst in diesem Fall nie vorgemerkt, die Steckdose mit der Sirene
            # blieb an (bis zum Deaktivieren, und nur mit "Rückgängig beim Deaktivieren"). Der Schritt selbst gilt weiter als gescheitert: er hält
            # nichts auf, auch nicht mit "Warten, bis zurückgeschaltet". Nur "Umschalten" bleibt ohne Gegendienst: ob das Gerät geschaltet hat, ist
            # unbekannt, ein zweites Umschalten könnte es erst einschalten.
            if service != "toggle":
                self._plan_undo(step, domain, service, data)
            raise
        entry = self._plan_undo(step, domain, service, data)
        if hold and entry is not None:
            if resumable:
                self._remaining(int(step["undo_after"]))  # merkt, dass der Schritt begonnen hat (für das Weitermachen nach einem Neustart)
            await self._await_undo(entry)

    def _begun_before(self) -> bool:
        """Hat der Schritt, an dem der Ablauf steht, vor einem Neuladen oder Neustart schon begonnen (seine Zeit läuft, siehe _remaining)?"""
        run = self._run
        if run is None:
            return False
        lane = _LANE.get() or run.get("trigger")
        saved = self._state(run, lane).get("until")
        return isinstance(saved, dict) and saved.get("index") == self._positions.get(lane, 0)

    def _find_undo(self, domain: str, service: str, data: dict[str, Any]) -> dict[str, Any] | None:
        """Der vorgemerkte Gegendienst eines Schritts im laufenden Lauf (nach einem Neustart wieder vorgemerkt, async_start), wenn es ihn noch gibt."""
        targets = data.get("entity_id")
        wanted = {"domain": domain, "service": UNDO_SERVICES.get(service),
                  "target": list(targets) if isinstance(targets, (list, tuple)) else [targets]}
        entries = (self._run or {}).get("undo") or []
        exact = next((e for e in entries if self._same_undo(e, wanted)), None)
        if exact is not None:
            return exact
        # Fehlte beim Start ein Teil der Geräte, nennt der Eintrag nur die übrigen (_absent): auch auf ihn wartet der Schritt (2.40.0)
        return next((e for e in entries if e.get("target") and self._same_undo({**e, "target": wanted["target"]}, wanted) and set(e["target"]) <= set(wanted["target"])), None)

    async def _await_undo(self, entry: dict[str, Any] | None) -> None:
        """
        Warten, bis der Gegendienst dieses Eintrags ausgeführt ist. Endet der Lauf vorher, endet seine Aufgabe mit ihm (der Eintrag wird sofort
        zurückgeschaltet, _flush_undos). Ist er schon aus der Liste (er lief gerade), auf laufende Gegendienste warten, höchstens so lange wie ein Aufruf.
        Nie abbrechen, was hier abgewartet wird: der Gegendienst gehört dem Lauf, nicht dem Schritt.
        """
        task = self._undo_tasks.get(id(entry)) if entry is not None else None
        if task is not None:
            await asyncio.wait({task})
            return
        running = [item for item in self._undo_flights if not item.done()]
        if running:
            await asyncio.wait(running, timeout=SERVICE_TIMEOUT)

    # ----- Aktions-Gruppe (1.59.0) -----
    #
    # Eine Gruppe wiederholt ihre Schritte in der Reihenfolge. Für jeden Schritt darin gilt dasselbe wie im Ablauf: abgewartete Schritte
    # stehen unter Aufsicht des Wächters (ihre Grenze aus step_budget), die anderen laufen nebenher, ein Fehler bricht nie die übrigen ab.
    # Deaktivieren, Quittieren und "Alarmton stumm" beenden die Gruppe sofort (ihre Aufgabe endet mit dem Lauf). Geräte, die ein Schritt
    # mit "Rückgängig" schaltet, kehren dabei in ihren vorherigen Zustand zurück (Schnappschuss vor dem ersten Schritt, step_entities).
    # - Anzahl: so viele Runden. Eine abgewartete Gruppe merkt sich die fertigen Runden im Lauf: nach Neuladen oder Neustart läuft nur der Rest.
    # - Dauer: die Zeit bestimmt der Nutzer und zählt ab dem ersten Start, auch über Neuladen und Neustart (_remaining). Eine Runde beginnt nur,
    #   wenn sie nach der Dauer der vorigen noch ganz in die Zeit passt: die Gruppe endet nie mitten in einer Runde (das Licht bliebe an) und
    #   läuft nie länger als eingestellt. Die erste Runde läuft immer ganz. Die Gruppe selbst dauert genau die eingestellte Zeit.
    # - "Nach einer Zeit rückgängig machen" in einer Gruppe (1.60.0, Entscheid des Nutzers 2026-11-17): je Gerät gilt nur ein vorgemerkter
    #   Gegendienst, jede Runde ersetzt den der vorigen (_plan_undo). So wächst die Liste nie mit den Runden; ist die Runde kürzer als die
    #   Zeit, schaltet das Gerät erst nach der letzten Runde zurück (oder sofort beim Deaktivieren, Quittieren, "Alarmton stumm").
    # - Bis deaktiviert: nur im Ablauf des Alarms, läuft immer nebenher und beginnt nach einem Neustart mitten im Alarm wieder (_resume_endless).
    # - Nebenher mit Anzahl oder Dauer (1.145.0, Entscheid des Nutzers 2026-12-05): die Gruppe merkt ihren Stand im Lauf (_note_group: fertige
    #   Runden, Ende der Dauer); nach Neuladen oder Neustart mitten im Alarm läuft nur der Rest (_resume_groups), nie doppelt, nie länger.
    # Jede Runde dauert mindestens GROUP_MIN_ROUND Sekunden. Auf die Zeitachse des Alarms kommen die Schritte nur in der ersten Runde.

    async def _group(self, step: dict[str, Any], test: bool, resumable: bool = True, place: int | None = None) -> None:
        inner = group_steps(step)
        run = self._run
        if not inner or run is None:
            return
        _IN_GROUP.set(True)  # gilt für diese Aufgabe (die der Gruppe) und alle, die sie startet
        mode = step.get("mode")
        rounds = group_rounds(step) if mode == "count" else None
        # Gruppe nebenher im Ablauf: ihr Vermerk im Lauf (None: keiner, zum Beispiel im Test oder in einer Liste ohne Wiederanlauf)
        noted = self._group_note(run, place) if not resumable and place is not None else None
        if rounds is None:
            done = 0
        elif resumable:
            done = self._group_done(run)
        else:
            done = self._noted_round(noted)
        # Zwei Uhren für die Dauer: die Uhr von Home Assistant (wie _remaining, zählt über Neuladen und Neustart) und die des Prozesses
        # (springt nie). Ist nach einer von beiden die Zeit um, beginnt keine Runde mehr: auch ein Sprung der Uhr verlängert die Gruppe nie.
        now = dt_util.utcnow
        mono = self.hass.loop.time
        end = mono_end = None
        if mode == "duration":
            seconds = max(1, int(step.get("seconds", 0) or 0))
            left = self._remaining(seconds) if resumable else self._noted_left(noted, seconds)
            if left <= 0:
                return  # die Zeit war beim Wiederanlauf schon um
            end = now() + timedelta(seconds=left)
            mono_end = mono() + left
        last = 0.0
        first = True
        # Je Schritt der Gruppe (Stelle) höchstens eine laufende Kopie nebenher (1.141.0, Code-Review H4): bis 1.140.x startete jede Runde
        # jeden Schritt ohne "wait" neu, auch wenn er aus der vorigen Runde noch lief. Ein Ton "bis zum Deaktivieren" in einer Gruppe "bis
        # deaktiviert" spielte so jede Sekunde (GROUP_MIN_ROUND) einmal mehr. Läuft die Kopie noch, merkt die Runde den Schritt bei Dauer und "bis
        # deaktiviert" vor (1.145.0, Entscheid des Nutzers 2026-12-05): er startet direkt nach dem Ende der laufenden Kopie, in derselben Aufgabe
        # (_repeat), höchstens einer je Stelle vorgemerkt. Bis 1.144.0 liess die Runde ihn aus: ein Ton, so lang wie die Runde, spielte dann nur
        # jede zweite Runde (der Lautsprecher braucht einen Moment), dazwischen blieb es still. Mit Anzahl wartet die Runde auf das Ende der Kopie
        # (1.141.1, Code-Review W6, Entscheid des Nutzers 2026-12-04): jeder Schritt läuft genau so oft wie eingestellt, bis 1.141.0 spielte eine Gruppe
        # "3 Runden: Ton 10 s nebenher, 5 s warten" den Ton nur einmal. Das Warten steht unter Aufsicht wie jeder abgewartete Schritt (seine Grenze aus
        # step_budget, die Grenze der Gruppe rechnet es ein). Ein Schritt, der nie von selbst endet (Ton "bis zum Deaktivieren"), läuft einmal.
        alongside: dict[int, asyncio.Task] = {}
        again: set[int] = set()  # Stellen, deren Schritt direkt nach dem Ende seiner laufenden Kopie noch einmal startet

        def alive() -> bool:
            """Darf ein vorgemerkter Schritt noch starten? Nur solange der Lauf läuft und die Zeit der Gruppe nicht um ist (nie danach)."""
            return self._run is run and (end is None or (now() < end and mono() < mono_end))

        while self._run is run:
            if rounds is not None and done >= rounds:
                return
            if end is not None and not first and (now() + timedelta(seconds=last) > end or mono() + last > mono_end):
                # Die nächste Runde passte nicht mehr ganz in die Zeit: den Rest abwarten, damit die Gruppe genau so lange dauert wie eingestellt
                await self._sleep(min((end - now()).total_seconds(), mono_end - mono()))
                return
            started = now()
            for position, item in enumerate(inner):
                if self._run is not run:
                    return
                try:
                    if first and not step.get("blink"):  # Blinken steht als ein Schritt auf der Zeitachse, nicht als vier
                        self._record(item, test)
                except Exception:  # noqa: BLE001 - Mitschreiben hält keinen Schritt auf
                    _LOGGER.exception("%s: bookkeeping for a step of a group failed", self.entry.title)
                try:
                    if self._runs_alongside(item):
                        previous = alongside.get(position)
                        if previous is not None and not previous.done():
                            if never_ends(item):
                                continue  # ein Ton "bis zum Deaktivieren" läuft einmal: nie zweimal derselbe Schritt nebeneinander
                            if rounds is None:
                                again.add(position)  # startet direkt nach dem Ende der laufenden Kopie (_repeat), nie daneben
                                continue
                            await self._watched(asyncio.wait({previous}), step_budget(item), self._label(item))
                            if self._run is not run:
                                return
                        task = self._background(self._repeat(item, test, position, again, alive) if rounds is None else self._side(item, test, -1))
                        alongside[position] = task
                        self._side_tasks.add(task)
                        task.add_done_callback(self._side_tasks.discard)
                    else:
                        # Nie fortsetzbar: jede Runde zählt ihre Zeiten neu (die Dauer der Gruppe zählt die Gruppe selbst)
                        await self._watched(self._step(item, test, resumable=False), step_budget(item), self._label(item))
                except asyncio.CancelledError:
                    raise
                except Exception:  # noqa: BLE001 - Sicherheitsregel: ein fehlerhafter Schritt stoppt die anderen nicht
                    _LOGGER.exception("%s: a step of a group of the alarm actions failed", self.entry.title)
            first = False
            done += 1
            if rounds is not None:
                if resumable:
                    self._group_done(run, done)
                else:
                    self._noted_round(noted, done)
            if rounds is not None and done >= rounds:
                return
            elapsed = max(0.0, (now() - started).total_seconds())
            last = max(elapsed, float(GROUP_MIN_ROUND))
            if elapsed < GROUP_MIN_ROUND:
                await self._sleep(GROUP_MIN_ROUND - elapsed)

    # ----- Blinken (2.43.0) -----
    #
    # "Gerät schalten" mit Blinken läuft als Gruppe (blink_group). Neu ist nur, was danach kommt: das Gerät steht wieder wie vor dem Blinken, nie
    # zufällig an oder aus.
    # - Zeit um: zurück auf den Stand, als das Blinken begann (ein Licht, das ein früherer Schritt eingeschaltet hat, bleibt also an).
    # - Der Alarm endet mitten im Blinken: der Lauf stellt alles auf den Stand vor dem Alarm (step_entities), das Blinken selbst nichts mehr.
    # - Ein Lauf neben dem Alarm endet mitten im Blinken: er stellt sonst nichts zurück, also tut es das Blinken, als eigene Aufgabe wie das Ende eines
    #   Tons (_put_down_task). Beginnt ein Alarm, übernimmt er das Gerät samt diesem Stand (_tone_state, _owned_by_alarm) und wartet nicht darauf.
    # - Neustart: der Stand steht im Lauf (run["blinks"]). Im Alarm blinkt der Rest, danach zurück; ein Lauf neben dem Alarm stellt nur zurück (_retire).

    async def _blink(self, step: dict[str, Any], test: bool, resumable: bool, place: int | None) -> None:
        rhythm = blink_group(step)
        owner = self._run
        if rhythm is None or owner is None:
            return
        lane = _LANE.get() or owner.get("trigger")
        index = self._positions.get(lane, 0) if resumable else place
        note = self._blink_note(owner, index, lane) if index is not None else None
        if note is None and rhythm["seconds"] and index is not None:
            left = (self._remaining(rhythm["seconds"]) if self._begun_before() else 1) if resumable else self._noted_left(self._group_note(owner, index), rhythm["seconds"])
            if left <= 0:
                return  # vor einem Neuladen oder Neustart schon zu Ende geblinkt und zurückgestellt
        targets = list(rhythm["steps"][0]["target"])
        if note is None:
            if not test:
                await self._await_free(targets)
            note = {"index": index, "before": self._snapshot(targets)}
            if not test:
                self._state(owner, lane).setdefault("blinks", []).append(note)
                self._store.async_delay_save(lambda: self._run or {}, 0)
        remembered = {"snapshot": dict(note.get("before") or {}), "sonos": []}
        self._tones.append((owner, remembered))
        try:
            await self._group(rhythm, test, resumable, place)
        except asyncio.CancelledError:
            if owner.get("after"):
                self._drop_blink(owner, lane, note)
                self._put_down_task([], remembered, owner)  # nicht abwarten: ein Alarm, der diesen Lauf ablöst, beginnt sofort
            else:
                self._tones = [item for item in self._tones if item[1] is not remembered]
            raise
        self._drop_blink(owner, lane, note)
        await self._end_tone([], remembered, owner)

    def _blink_note(self, run: dict[str, Any], index: int, lane: str | None) -> dict[str, Any] | None:
        """Der gemerkte Stand vor dem Blinken an dieser Stelle des Ablaufs, solange es läuft oder unterbrochen wurde."""
        return next((n for n in self._state(run, lane).get("blinks") or [] if isinstance(n, dict) and n.get("index") == index), None)

    def _drop_blink(self, run: dict[str, Any], lane: str | None, note: dict[str, Any]) -> None:
        state = self._state(run, lane)
        if state.get("blinks"):
            state["blinks"] = [n for n in state["blinks"] if n is not note]
            if self._run is run:
                self._store.async_delay_save(lambda: self._run or {}, 0)

    @staticmethod
    def _blinks(run: dict[str, Any]) -> dict[str, Any]:
        """Stand vor allen Blinken, die in einem gespeicherten Lauf unterbrochen wurden (der früheste gewinnt)."""
        out: dict[str, Any] = {}
        for state in (run, run.get("also")):
            for note in (state.get("blinks") or [] if isinstance(state, dict) else []):
                if isinstance(note, dict) and isinstance(note.get("before"), dict):
                    out = {**note["before"], **out}
        return out

    async def _repeat(self, item: dict[str, Any], test: bool, position: int, again: set[int], alive: Any) -> None:
        """
        Schritt nebenher in einer Gruppe mit Dauer oder "bis deaktiviert": läuft, und hat eine spätere Runde ihn währenddessen vorgemerkt (`again`),
        gleich danach noch einmal. Alles in dieser einen Aufgabe: nie zwei Kopien nebeneinander, höchstens eine vorgemerkt, und nie eine Schleife ohne
        Pause (vorgemerkt wird nur am Beginn einer Runde, eine Runde dauert mindestens GROUP_MIN_ROUND). Nach dem Ende der Gruppe startet nichts mehr.
        """
        while True:
            await self._side(item, test, -1)
            if position not in again:
                return
            again.discard(position)
            if not alive():
                return

    # ----- Gruppe nebenher mit Anzahl oder Dauer: Vermerk im Lauf für den Wiederanlauf (1.145.0) -----

    def _note_group(self, trigger: str, index: int, step: dict[str, Any], test: bool) -> None:
        """
        Eine Gruppe mit Anzahl oder Dauer beginnt nebenher: im Lauf ablegen (fertige Runden oder Ende der Dauer) und in diesem Prozess merken (nie
        doppelt starten). Ein Vermerk derselben Stelle bleibt: dann steht der Ablauf nach einem Neuladen oder Neustart wieder an diesem Schritt, und
        die Gruppe macht mit ihrem Rest weiter statt von vorn. Nie ein Hindernis: die Gruppe startet in jedem Fall.
        """
        self._endless.add((trigger, index))
        run = self._run
        if run is None or test:
            return
        try:
            state = self._state(run, trigger)
            groups = [g for g in state.get("groups") or [] if isinstance(g, dict)]
            if any(g.get("index") == index for g in groups):
                return
            entry: dict[str, Any] = {"index": index}
            if step.get("mode") == "duration":
                entry["until"] = (dt_util.utcnow() + timedelta(seconds=max(1, int(step.get("seconds", 0) or 0)))).isoformat()
            else:
                entry["round"] = 0
            state["groups"] = [*(g for g in groups if g.get("index") != index), entry]
            self._store.async_delay_save(lambda: self._run or {}, 0)
        except Exception:  # noqa: BLE001 - Mitschreiben hält die Gruppe nie auf
            _LOGGER.exception("%s: saving a group running alongside the alarm actions failed", self.entry.title)

    def _group_note(self, run: dict[str, Any], place: int) -> dict[str, Any] | None:
        """Der Vermerk der Gruppe nebenher an dieser Stelle ihres Ablaufs, wenn es einen gibt."""
        try:
            lane = _LANE.get() or run.get("trigger")
            return next((g for g in self._state(run, lane).get("groups") or [] if isinstance(g, dict) and g.get("index") == place), None)
        except Exception:  # noqa: BLE001 - ohne Vermerk läuft die Gruppe ganz
            _LOGGER.exception("%s: reading the state of a group running alongside failed", self.entry.title)
            return None

    def _noted_round(self, noted: dict[str, Any] | None, done: int | None = None) -> int:
        """Fertige Runden einer Gruppe nebenher: lesen oder (mit `done`) merken. Nie ein Hindernis."""
        try:
            if not isinstance(noted, dict):
                return done or 0
            if done is None:
                return max(0, int(noted.get("round", 0) or 0))
            noted["round"] = done
            self._store.async_delay_save(lambda: self._run or {}, 0)
            return done
        except Exception:  # noqa: BLE001 - Mitschreiben hält die Gruppe nie auf
            _LOGGER.exception("%s: saving the round of a group running alongside failed", self.entry.title)
            return done or 0

    @staticmethod
    def _noted_left(noted: dict[str, Any] | None, seconds: int) -> float:
        """Restzeit einer Gruppe nebenher mit Dauer: ab ihrem ersten Start gezählt (Vermerk), nie länger als eingestellt, nie negativ."""
        try:
            end = dt_util.parse_datetime(str(noted.get("until") or "")) if isinstance(noted, dict) else None
        except Exception:  # noqa: BLE001 - ein unlesbarer Vermerk: die Gruppe läuft ihre eingestellte Zeit
            end = None
        if end is None:
            return float(seconds)
        return min(float(seconds), max(0.0, (end - dt_util.utcnow()).total_seconds()))

    def _resume_groups(self, trigger: str, steps: list[dict[str, Any]], start: int, test: bool) -> None:
        """
        Nach einem Neuladen oder Neustart mitten im Alarm: Gruppen mit Anzahl oder Dauer, die vor dem gespeicherten Schritt nebenher begonnen haben,
        laufen mit ihrem Rest weiter (restliche Runden, Restzeit). Bis 1.144.0 hörten sie still auf. Ohne Vermerk (Lauf einer früheren Version) oder
        wenn der Schritt inzwischen anders ist, startet nichts: nicht raten. Läuft die Gruppe in diesem Prozess schon, startet sie nicht noch einmal.
        """
        run = self._run
        if run is None or test:
            return
        now = dt_util.utcnow()
        for item in self._state(run, trigger).get("groups") or []:
            index = item.get("index") if isinstance(item, dict) else None
            if not isinstance(index, int) or isinstance(index, bool) or not 0 <= index < min(start, len(steps)) or (trigger, index) in self._endless:
                continue
            step = steps[index]
            group = as_group(step)
            if group is None or not self._runs_alongside(step):
                continue
            mode = group.get("mode")
            if mode == "count" and "round" in item and "until" not in item:
                if self._noted_round(item) >= group_rounds(group):
                    continue  # alle Runden waren schon gelaufen
            elif mode == "duration" and "until" in item:
                end = dt_util.parse_datetime(str(item.get("until") or ""))
                over = end is None or (end - now).total_seconds() < 1
                if over and (group is step or self._blink_note(run, index, trigger) is None):
                    continue  # die Zeit war beim Wiederanlauf schon um (ein Blinken, das dabei stehen blieb, stellt noch zurück)
            else:
                continue  # der Schritt wurde inzwischen geändert: nicht raten
            self._endless.add((trigger, index))
            task = self._background(self._side(step, test, index))
            self._side_tasks.add(task)
            task.add_done_callback(self._side_tasks.discard)

    def _group_done(self, run: dict[str, Any], done: int | None = None) -> int:
        """Fertige Runden der abgewarteten Gruppe, an der der Ablauf steht: lesen oder (mit `done`) merken. Nie ein Hindernis."""
        try:
            lane = _LANE.get() or run.get("trigger")
            state = self._state(run, lane)
            position = self._positions.get(lane, 0)
            if done is None:
                saved = state.get("group")
                return max(0, int(saved.get("round", 0) or 0)) if isinstance(saved, dict) and saved.get("index") == position else 0
            state["group"] = {"index": position, "round": done}
            self._store.async_delay_save(lambda: self._run or {}, 0)
            return done
        except Exception:  # noqa: BLE001 - Mitschreiben hält die Gruppe nie auf
            _LOGGER.exception("%s: saving the round of a group failed", self.entry.title)
            return done or 0

    def _note_endless(self, trigger: str, index: int, test: bool) -> None:
        """Eine Gruppe "bis deaktiviert" beginnt: im Lauf ablegen (für den Neustart) und in diesem Prozess merken (nie doppelt starten)."""
        self._endless.add((trigger, index))
        run = self._run
        if run is None or test:
            return
        state = self._state(run, trigger)
        state["endless"] = sorted({*[i for i in state.get("endless") or [] if isinstance(i, int)], index})
        self._store.async_delay_save(lambda: self._run or {}, 0)

    def _note_tone(self, trigger: str, index: int, step: dict[str, Any], test: bool) -> dict[str, Any] | None:
        """
        Ein Ton im Alarm beginnt nebenher (1.87.0, Code-Review H3): im Lauf ablegen, bis wann er spielt ("bis zum Deaktivieren" ohne Ende), und in
        diesem Prozess merken. Nach einem Neustart mitten im Alarm spielt er den Rest (_resume_tones); bis 1.86.x blieb er still.

        Gibt den Schritt zurück, der jetzt zu spielen ist. Steht der Ablauf nach einem Neuladen oder Neustart wieder an diesem Ton (er war der
        gespeicherte Schritt und hat schon begonnen: sein Vermerk steht im Lauf), spielt er nur den Rest seiner Dauer, None wenn sie um ist
        (1.145.0, Durchsicht des Ablaufs: bis 1.144.0 spielte er dann seine ganze Dauer noch einmal, also länger als eingestellt). Nie ein
        Hindernis: bei einem Fehler spielt der Ton, wie er eingestellt ist.
        """
        self._endless.add((trigger, index))
        run = self._run
        if run is None or test:
            return step
        try:
            duration = step.get("duration")
            if duration is None:
                return step  # ältere Form mit Wiederholungen: wenige Sekunden, wird nicht fortgesetzt
            state = self._state(run, trigger)
            before = next((t for t in state.get("tones") or [] if isinstance(t, dict) and t.get("index") == index), None)
            if before is not None and int(duration) > 0 and before.get("until") is not None:
                end = dt_util.parse_datetime(str(before.get("until")))
                left = (end - dt_util.utcnow()).total_seconds() if end is not None else 0
                rest = min(int(duration), math.ceil(left)) if left >= 1 else 0
                return {**step, "duration": rest} if rest >= 1 else None
            if before is not None and int(duration) == 0 and before.get("until") is None:
                return step  # "bis zum Deaktivieren": spielt wieder, der Vermerk bleibt
            entry: dict[str, Any] = {"index": index}
            if int(duration) > 0:
                entry["until"] = (dt_util.utcnow() + timedelta(seconds=int(duration))).isoformat()
            state["tones"] = [t for t in state.get("tones") or [] if isinstance(t, dict) and t.get("index") != index] + [entry]
            self._store.async_delay_save(lambda: self._run or {}, 0)
        except Exception:  # noqa: BLE001 - Mitschreiben hält den Ton nie auf
            _LOGGER.exception("%s: saving a running tone of the alarm failed", self.entry.title)
        return step

    def _resume_tones(self, trigger: str, steps: list[dict[str, Any]], start: int, test: bool) -> None:
        """Nach einem Neustart: Töne, die vor dem gespeicherten Schritt nebenher begonnen haben, spielen weiter (Rest der Dauer, nie länger)."""
        run = self._run
        if run is None or test:
            return
        now = dt_util.utcnow()
        state = self._state(run, trigger)
        if "tones" in state:
            items = state.get("tones") or []
        else:
            # Gespeichert von einer Version vor 1.87.0: ein Ton "bis zum Deaktivieren" vor dem gespeicherten Schritt lief sicher noch
            items = [{"index": i} for i, step in enumerate(steps[:start]) if step.get("type") in TONE_RESUME_TYPES and step.get("duration") == 0]
        for item in items:
            index = item.get("index") if isinstance(item, dict) else None
            if not isinstance(index, int) or not 0 <= index < min(start, len(steps)) or (trigger, index) in self._endless:
                continue
            step = steps[index]
            if step.get("type") not in TONE_RESUME_TYPES:
                continue
            if item.get("until") is None:
                if step.get("duration") != 0:
                    continue  # der Schritt wurde inzwischen geändert: nicht raten
                resumed = step
            else:
                end = dt_util.parse_datetime(str(item.get("until")))
                left = (end - now).total_seconds() if end is not None else 0
                if left < 1:
                    continue  # die Zeit war beim Wiederanlauf schon um
                resumed = {**step, "duration": min(int(step.get("duration") or 0), math.ceil(left))}
                if resumed["duration"] < 1:
                    continue
            self._endless.add((trigger, index))
            task = self._background(self._side(resumed, test, index))
            self._side_tasks.add(task)
            task.add_done_callback(self._side_tasks.discard)

    def _resume_endless(self, trigger: str, steps: list[dict[str, Any]], start: int, test: bool) -> None:
        """
        Nach einem Neustart von Home Assistant mitten im Alarm: Gruppen "bis deaktiviert", die vor dem gespeicherten Schritt begonnen
        haben, laufen wieder (im Zweifel alarmieren: ein Blinklicht oder eine getaktete Sirene hört nicht still auf). Läuft die Gruppe
        in diesem Prozess schon (der Wächter setzt einen abgebrochenen Ablauf fort), startet sie nicht noch einmal.
        """
        run = self._run
        if run is None or test:
            return
        for index in self._state(run, trigger).get("endless") or []:
            if not isinstance(index, int) or not 0 <= index < min(start, len(steps)) or (trigger, index) in self._endless:
                continue
            step = steps[index]
            group = as_group(step)
            if group is None or group.get("mode") != "until_disarmed":
                continue
            self._endless.add((trigger, index))
            task = self._background(self._side(step, test, index))
            self._side_tasks.add(task)
            task.add_done_callback(self._side_tasks.discard)

    # ----- Nachholen beim Start von Home Assistant (2.40.0, Review LOG-01) -----
    #
    # Startet Home Assistant mitten im Alarm (oder läuft die Eingangsverzögerung dabei ab), beginnen die Alarmaktionen, bevor alle Geräte geladen sind: der
    # Aufruf ging bis 2.39.x ins Leere, die Sirene blieb still. Solange Home Assistant startet und kurz danach (startup.py), merkt sich der Lauf darum
    # "Gerät schalten" und Töne für Geräte, die noch fehlen, und führt sie aus, sobald das Gerät da ist:
    # - genau einmal, je Gerät in der Reihenfolge des Ablaufs, nebenher: der Ablauf geht sofort weiter,
    # - ein späterer Schritt ersetzt, was für dasselbe Gerät nicht mehr zählt (_supersedes): "Sirene ein, 30 s warten, Sirene aus" schaltet sie danach nie ein,
    # - "Rückgängig nach einer Zeit" zählt ab dem gelungenen Aufruf; ein Ton endet zur selben Zeit wie auf den übrigen Lautsprechern,
    # - Deaktivieren, Quittieren und "Alarmton stumm" beenden es mit dem Lauf, ein Neuladen setzt es fort (run["missed"]),
    # - nach der Frist folgt ein letzter Versuch wie im laufenden Betrieb: er steht als gescheitert auf der Zeitachse und im Selbsttest.
    # Nie im Test und nie in einem Lauf neben dem Alarm.

    def _absent(self, domain: str, service: str, targets: list[str], test: bool) -> list[str]:
        """Geräte eines Schritts, die noch fehlen (ohne Ziel: der Dienst, sein Name steht dann für das Gerät). Nie ein Fehler: im Zweifel sofort aufrufen."""
        try:
            run = self._run
            if run is None or test or run.get("after"):
                return []
            keys = targets or [f"{domain}.{service}"]
            # Ein Gerät mit Rückstand reiht sich hinten ein, auch wenn es eben gekommen ist: die Schritte behalten ihre Reihenfolge
            return [k for k in keys if k in self._missed or (self._startup.active and not is_there(self.hass, domain, service, k if targets else None))]
        except Exception:  # noqa: BLE001 - das Nachholen ist Zusatz
            _LOGGER.exception("%s: checking whether the devices of a step are ready failed", self.entry.title)
            return []

    def _miss(self, key: str, item: dict[str, Any], domain: str, service: str) -> None:
        """Einen Schritt für ein fehlendes Gerät vormerken und auf das Gerät warten."""
        run = self._run
        if run is None:
            return
        item = {**item, "key": key, "domain": domain, "service": service, "lane": _LANE.get(), "group": _IN_GROUP.get()}
        queue = self._missed.get(key)
        if queue is None:
            queue = self._missed[key] = []
            _LOGGER.warning("%s: %s is not ready yet while Home Assistant starts; the alarm action follows as soon as it is", self.entry.title, key)
            queue.append(item)
            task = self._background(self._catch_up_device(run, key, queue))
            self._side_tasks.add(task)
            task.add_done_callback(self._side_tasks.discard)
        else:
            queue[:] = [old for old in queue if not self._supersedes(item, old)] + [item]
        self._save_missed(run)

    @staticmethod
    def _supersedes(new: dict[str, Any], old: dict[str, Any]) -> bool:
        """Zählt ein vorgemerkter Schritt nicht mehr, weil ein späterer für dasselbe Gerät folgt? Lautstärke oder Quelle vor einem Ton bleiben."""
        after, before = new["service"], old.get("service")
        return after == before or after in FINAL_SERVICES or (after in UNDO_SERVICES and before in UNDO_SERVICES)

    def _save_missed(self, run: dict[str, Any]) -> None:
        try:
            run["missed"] = [item for queue in self._missed.values() for item in queue]
            self._store.async_delay_save(lambda: self._run or {}, 0)
        except Exception:  # noqa: BLE001 - Mitschreiben hält das Nachholen nie auf
            _LOGGER.exception("%s: saving the missed alarm actions failed", self.entry.title)

    def _resume_missed(self, run: dict[str, Any]) -> None:
        """Nach einem Neuladen oder einem weiteren Neustart: was noch auf sein Gerät wartet, wartet weiter."""
        try:
            for item in [i for i in run.get("missed") or [] if isinstance(i, dict) and isinstance(i.get("step"), dict) and i.get("key")]:
                self._missed.setdefault(str(item["key"]), []).append(item)
            for key, queue in self._missed.items():
                task = self._background(self._catch_up_device(run, key, queue))
                self._side_tasks.add(task)
                task.add_done_callback(self._side_tasks.discard)
        except Exception:  # noqa: BLE001 - die Schritte des Ablaufs laufen in jedem Fall
            _LOGGER.exception("%s: resuming the missed alarm actions failed", self.entry.title)

    async def _catch_up_device(self, run: dict[str, Any], key: str, queue: list[dict[str, Any]]) -> None:
        """Wartet auf ein Gerät und führt dann seine vorgemerkten Schritte der Reihe nach aus. Endet mit dem Lauf."""
        try:
            await self._sleep(STARTUP_POLL)  # nie im selben Zug: weitere Schritte für das Gerät (und ein Neuladen) kommen zuerst zum Zug
            while queue and self._run is run and self._missed.get(key) is queue:
                item = queue[0]
                entity_id = None if key == f"{item.get('domain')}.{item.get('service')}" else key
                if self._startup.active and not is_there(self.hass, str(item.get("domain")), str(item.get("service")), entity_id):
                    await self._sleep(STARTUP_POLL)
                    continue
                queue.pop(0)  # vor dem Aufruf: nie zweimal, auch nicht nach einem Neuladen mitten darin
                self._save_missed(run)
                try:
                    await self._do_missed(run, key, item)
                except asyncio.CancelledError:
                    raise
                except Exception:  # noqa: BLE001 - Sicherheitsregel: ein fehlerhafter Schritt stoppt die anderen nicht
                    _LOGGER.exception("%s: catching up an alarm action for %s failed", self.entry.title, key)
        finally:
            if self._missed.get(key) is queue:
                del self._missed[key]

    async def _do_missed(self, run: dict[str, Any], key: str, item: dict[str, Any]) -> None:
        step = dict(item["step"])
        _LANE.set(item.get("lane"))
        _IN_GROUP.set(bool(item.get("group")))
        rest = None
        if item.get("until") is not None:
            end = dt_util.parse_datetime(str(item["until"]))
            rest = min(int(item.get("seconds") or 0), math.ceil((end - dt_util.utcnow()).total_seconds())) if end is not None else 0
            if rest < 1:
                return  # die Zeit des Tons ist um: nie länger als eingestellt
        await self._late_snapshot(run, step, key)
        if item.get("service") != "play_media" or item.get("tone") is not True:
            await self._action(step, False, False, late=True)
            return
        # Der Ton läuft als eigene Aufgabe: spätere Schritte für diesen Lautsprecher (ausschalten) warten nicht auf sein Ende
        task = self._background(self._late_tone(step if rest is None else {**step, "duration": rest}))
        self._side_tasks.add(task)
        task.add_done_callback(self._side_tasks.discard)

    async def _late_tone(self, step: dict[str, Any]) -> None:
        try:
            await self._play(step, late=True)
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001 - Sicherheitsregel: ein fehlerhafter Schritt stoppt die anderen nicht
            _LOGGER.exception("%s: catching up a tone of the alarm actions failed", self.entry.title)

    async def _late_snapshot(self, run: dict[str, Any], step: dict[str, Any], entity_id: str) -> None:
        """Der Stand vor dem Alarm liess sich nicht merken, solange das Gerät fehlte: jetzt, vor dem Aufruf. Sonst bliebe die Sirene nach dem Deaktivieren an."""
        if entity_id not in step_entities(step):
            return
        known = (run.get("snapshot") or {}).get(entity_id)
        if isinstance(known, dict) and known.get("state") not in (None, "unavailable", "unknown"):
            return
        try:
            run["snapshot"] = {**(run.get("snapshot") or {}), **self._snapshot([entity_id])}
            run["sonos"] = sorted({*(run.get("sonos") or []), *await self._sonos_snapshot([entity_id])})
            self._store.async_delay_save(lambda: self._run or {}, 0)
        except Exception:  # noqa: BLE001 - das Merken ist Zusatz: die Sirene schaltet in jedem Fall
            _LOGGER.exception("%s: remembering the state of %s failed", self.entry.title, entity_id)

    def _miss_tone(self, step: dict[str, Any], resumable: bool, players: list[str], missing: list[str]) -> list[str]:
        """Einen Ton für die fehlenden Lautsprecher vormerken, mit seinem Ende; gibt die übrigen zurück (sie spielen sofort)."""
        duration = step.get("duration")
        if duration is None:
            return players  # ältere Form mit Wiederholungen: wenige Sekunden, wird nicht nachgeholt
        until: dict[str, Any] = {}
        if duration:
            left = self._remaining(duration) if resumable else duration
            until = {"until": (dt_util.utcnow() + timedelta(seconds=left)).isoformat(), "seconds": int(duration)}
        for player in missing:
            self._miss(player, {"step": {**step, "players": [player]}, "tone": True, **until}, "media_player", "play_media")
        return [p for p in players if p not in missing]

    # ----- Rückgängig nach einer Zeit (1.37.0) -----
    #
    # "Gerät schalten" kann nach N Sekunden den Gegendienst aufrufen (Steckdose mit Sirene: ein, nach 120 s aus). Die Zeit bestimmt allein der
    # Nutzer und zählt ab dem Aufruf. Der Eintrag steht im gespeicherten Stand des Laufs (run["undo"]): ein Neuladen oder Neustart von Home
    # Assistant setzt ihn mit der Restzeit fort, Deaktivieren und Quittieren (und das Ende eines Tests) schalten sofort zurück. Der
    # Gegendienst ist Zusatz wie jeder Aufruf: höchstens SERVICE_TIMEOUT, ein Fehler hält nichts auf.

    def _plan_undo(self, step: dict[str, Any], domain: str, service: str, data: dict[str, Any]) -> dict[str, Any] | None:
        """
        Nach dem Aufruf eines Schritts mit "undo_after" den Gegendienst vormerken; gibt den Eintrag zurück (für "Warten, bis zurückgeschaltet"). Nie ein
        Hindernis: ein Fehler hier steht nur im Log.
        """
        try:
            seconds = int(step.get("undo_after") or 0)
            inverse = UNDO_SERVICES.get(service)
            targets = data.get("entity_id")
            run = self._run
            if seconds <= 0 or inverse is None or run is None or not targets:
                return None
            entry = {"domain": domain, "service": inverse, "target": list(targets) if isinstance(targets, (list, tuple)) else [targets],
                     "at": (dt_util.utcnow() + timedelta(seconds=seconds)).isoformat()}
            if _IN_GROUP.get():
                # In einer Gruppe käme sonst mit jeder Runde ein Eintrag dazu (bei "bis deaktiviert" ohne Grenze), und die Gegendienste
                # früherer Runden liefen mitten in spätere hinein: der neue Eintrag ersetzt den für dieselben Geräte
                for old in [e for e in run.get("undo") or [] if self._same_undo(e, entry)]:
                    run["undo"].remove(old)
                    task = self._undo_tasks.pop(id(old), None)
                    if task is not None:
                        task.cancel()
            run.setdefault("undo", []).append(entry)
            self._store.async_delay_save(lambda: self._run or {}, 0)
            self._arm_undo(run, entry)
            return entry
        except Exception:  # noqa: BLE001 - der Schritt selbst ist erledigt, das Vormerken hält nichts auf
            _LOGGER.exception("%s: planning the undo of a step failed", self.entry.title)
            return None

    @staticmethod
    def _same_undo(one: Any, other: dict[str, Any]) -> bool:
        """Derselbe Gegendienst für dieselben Geräte (die Zeit zählt nicht)?"""
        return (isinstance(one, dict) and one.get("domain") == other.get("domain") and one.get("service") == other.get("service")
                and sorted(str(t) for t in one.get("target") or []) == sorted(str(t) for t in other.get("target") or []))

    def _arm_undo(self, run: dict[str, Any], entry: dict[str, Any]) -> None:
        """Den Gegendienst zur vorgemerkten Zeit ausführen (Aufgabe nebenher: sie endet mit dem Lauf)."""
        task = self._background(self._undo_task(run, entry))
        self._side_tasks.add(task)
        task.add_done_callback(self._side_tasks.discard)
        key = id(entry)
        self._undo_tasks[key] = task
        task.add_done_callback(lambda done, key=key: self._undo_tasks.pop(key, None) if self._undo_tasks.get(key) is done else None)

    async def _undo_task(self, run: dict[str, Any], entry: dict[str, Any]) -> None:
        try:
            end = dt_util.parse_datetime(str(entry.get("at") or ""))
            left = max(0.0, (end - dt_util.utcnow()).total_seconds()) if end is not None else 0.0  # ohne lesbare Zeit: sofort zurück
            await self._sleep(left)
            await self._undo_ready(run, entry)
            await self._undo_now(run, entry)
        except asyncio.CancelledError:
            # Vor der Zeit abgebrochen: der Eintrag bleibt im Lauf, Neuladen setzt ihn fort, Deaktivieren schaltet ihn zurück (_flush_undos). Hat der
            # Aufruf schon begonnen, läuft er trotzdem zu Ende (_undo_now)
            raise
        except Exception:  # noqa: BLE001 - ein Fehler hier hält nichts auf
            _LOGGER.exception("%s: the undo of a step failed", self.entry.title)

    async def _undo_ready(self, run: dict[str, Any], entry: dict[str, Any]) -> None:
        """
        Ein Gegendienst, der beim Start von Home Assistant fällig ist, wartet auf sein Gerät (2.40.0, Review LOG-01): der Aufruf ginge sonst ins Leere, und die
        Sirene bliebe an. Der Eintrag bleibt so lange im Lauf: Deaktivieren schaltet wie immer sofort zurück. Die Geräte, die schon da sind, warten nicht.
        """
        domain, service = str(entry.get("domain")), str(entry.get("service"))
        while self._startup.active:
            targets = [str(t) for t in entry.get("target") or []]
            missing = [t for t in targets if not is_there(self.hass, domain, service, t)]
            if not missing:
                return
            if len(missing) < len(targets) and entry in (run.get("undo") or []):
                entry["target"] = [t for t in targets if t not in missing]
                rest = {**entry, "target": missing}
                run["undo"].append(rest)
                self._arm_undo(run, rest)
                return
            await self._sleep(STARTUP_POLL)

    async def _undo_now(self, run: dict[str, Any], entry: dict[str, Any]) -> None:
        """
        Einen Eintrag zurücknehmen und den Gegendienst aufrufen. Der Eintrag wird zuerst entnommen: nie zweimal. Der Aufruf läuft als eigene Aufgabe und
        endet nie mit dem Lauf, auch wenn der Lauf währenddessen endet (1.141.1, Code-Review W1). Bis 1.141.0 brach das Ende des Laufs (Deaktivieren,
        Neuladen, ein Alarm oder ein fortgesetzter Lauf übernimmt) den Aufruf mitten drin ab; der Eintrag stand da schon nirgends mehr, weder in der
        Liste, die sofort zurückschaltet, noch in der, die übergeben wird: die Steckdose mit der Sirene blieb an. Den Eintrag nach einem Abbruch noch
        einmal aufzurufen ginge nicht: der abgebrochene Aufruf kann das Gerät schon erreicht haben, "toggle" schaltete dann zweimal. Begrenzt bleibt der
        Aufruf wie jeder (SERVICE_TIMEOUT); das Ende eines Laufs wartet auf ihn, bevor es Geräte zurückstellt (_flush_undos).
        """
        entries = run.get("undo") or []
        if entry not in entries:
            return
        entries.remove(entry)
        if self._run is run:
            self._store.async_delay_save(lambda: self._run or {}, 0)
        # Geräte, die inzwischen ein neuer Alarm schaltet, schaltet der alte Lauf nicht mehr zurück (1.87.0, Code-Review K1)
        targets = [str(t) for t in entry.get("target") or [] if not self._owned_by_alarm(run, str(t))]
        kept = {t: saved for t, saved in self._undo_state(entry).items() if t not in targets and t not in (run.get("snapshot") or {})}
        self._hand_over(kept, [])  # der Alarm stellt sie beim Deaktivieren so, wie der Gegendienst sie hinterlassen hätte (2.40.0, LOG-76)
        if targets:
            settling = {t: saved for t, saved in self._undo_state(entry).items() if t in targets}
            flight = self._background(self._undo_call(run, str(entry.get("domain")), str(entry.get("service")), targets, settling))
            self._undo_flights.add(flight)
            flight.add_done_callback(self._undo_flights.discard)
            await asyncio.shield(flight)

    async def _undo_call(self, run: dict[str, Any], domain: str, service: str, targets: list[str], settling: dict[str, dict[str, Any]]) -> None:
        """Der Aufruf eines Gegendienstes. Bis er endet, gilt das Gerät als geschaltet (ein neuer Alarm wartet kurz darauf, _await_free)."""
        self._mark_busy(run, targets)
        self._settling.update(settling)
        try:
            await self._call(domain, service, {"entity_id": targets})
        finally:
            for entity_id, saved in settling.items():
                if self._settling.get(entity_id) is saved:
                    del self._settling[entity_id]
            self._mark_idle(run, targets)

    def _undo_state(self, entry: dict[str, Any]) -> dict[str, dict[str, Any]]:
        """Stand, in dem ein Gegendienst seine Geräte hinterlässt (nur, was sich beim Deaktivieren zurückstellen lässt). Nie ein Fehler: ohne Angabe gilt nichts."""
        out: dict[str, dict[str, Any]] = {}
        try:
            service = str(entry.get("service"))
            for target in entry.get("target") or []:
                entity_id = str(target)
                if entity_id.split(".")[0] not in RESTORABLE_DOMAINS:
                    continue
                state = UNDO_STATE.get(service)
                if service == "toggle":
                    now = self.hass.states.get(entity_id)
                    state = TOGGLED.get(now.state) if now is not None else None
                if state is not None:
                    out[entity_id] = {"state": state, "attributes": {}}
        except Exception:  # noqa: BLE001 - Zusatz: der Gegendienst selbst läuft in jedem Fall
            _LOGGER.exception("%s: the state after the undo of a step cannot be determined", self.entry.title)
        return out

    def _settled(self, inherited: dict[str, Any] | None) -> dict[str, dict[str, Any]]:
        """Stand nach allen Gegendiensten, die ein neuer Alarm übernimmt oder die gerade laufen (abgelöster Lauf, endende Läufe)."""
        out = dict(self._settling)
        for run in (inherited, *self._stopping):
            for entry in (run or {}).get("undo") or []:
                if isinstance(entry, dict):
                    out.update(self._undo_state(entry))
        return out

    def _take_undos(self, run: dict[str, Any], entries: list[dict[str, Any]]) -> None:
        """Vorgemerkte Gegendienste eines beendeten Laufs mit ihrer Zeit in einen anderen Lauf übernehmen (meist den Alarm), samt dem Stand danach (LOG-76)."""
        for entry in entries:
            known = run.get("snapshot") or {}
            run["snapshot"] = {**known, **{e: saved for e, saved in self._undo_state(entry).items() if e in known}}
            run.setdefault("undo", []).append(entry)
            self._arm_undo(run, entry)

    async def _flush_undos(self, run: dict[str, Any]) -> None:
        """
        Alle noch vorgemerkten Gegendienste sofort ausführen (Lauf zu Ende: Deaktivieren, Quittieren, Test beendet). Parallel, je höchstens SERVICE_TIMEOUT.
        Gegendienste, deren Aufruf schon läuft, werden abgewartet, höchstens ebenso lange (1.141.1, Code-Review W1): erst danach stellt das Ende des Laufs
        Geräte auf den Stand von vorher zurück, sonst käme ein laufendes Ausschalten nach dem Zurückstellen an.
        """
        calls = [self._undo_now(run, entry) for entry in list(run.get("undo") or [])]
        running = [task for task in self._undo_flights if not task.done()]
        if running:
            calls.append(asyncio.wait(running, timeout=SERVICE_TIMEOUT))
        if calls:
            await asyncio.gather(*calls, return_exceptions=True)

    def _sound(self, name: Any, default: str) -> tuple[str, float] | None:
        """
        Name und Länge (eine Wiederholung) eines Tons. Ein eigener Ton, dessen Datei fehlt (gelöscht, nicht zurückgespielt), wird nie still
        übergangen: ein Alarm muss klingen. Dann gilt der Standardton der Schrittart (Warnung im Log). Unbekannte Namen: None.
        """
        if name in ALL_SOUNDS:
            return str(name), ALL_SOUNDS[name]
        if isinstance(name, str) and re.match(CUSTOM_SOUND_ID_RE, name):
            registry = self.hass.data.get(DATA_CUSTOM_SOUNDS)
            length = registry.length(name) if registry is not None else None
            if length:
                return name, length
            _LOGGER.warning("%s: the custom sound %s is missing; the default sound %s plays instead", self.entry.title, name, default)
            return default, ALL_SOUNDS[default]
        return None

    def _base_url(self, what: str) -> str | None:
        """
        Adresse, unter der die Lautsprecher die Tondatei holen: die interne von Home Assistant, sonst jede bekannte. Ohne Adresse None (steht im
        Log, der Ton entfällt). Für Alarmton und Aktivierungston gleich (bis 1.62.0 stand der Rückfall zweimal da).
        """
        try:
            return get_url(self.hass, allow_external=False, prefer_external=False)
        except NoURLAvailableError:
            try:
                return get_url(self.hass)
            except NoURLAvailableError:
                _LOGGER.error("%s: no Home Assistant URL for the %s; set it under Settings › System › Network", self.entry.title, what)
                return None

    def _loop(self, base: str, sound: str, seconds: float, default: str) -> str:
        """
        Adresse des Tons für die Lautsprecher (sound_loop.loop_url). Ein eigener Ton bekommt eine signierte Adresse (2.16.0); scheitert das
        Signieren, spielt der Standardton der Schrittart: ein Alarm bleibt nie stumm.
        """
        try:
            return loop_url(self.hass, base, sound, seconds, default)
        except Exception:  # noqa: BLE001 - Signieren gescheitert: der Standardton klingt statt Stille
            _LOGGER.exception("%s: the address of the custom sound could not be signed; the default sound %s plays instead", self.entry.title, default)
            return loop_url(self.hass, base, default, seconds)

    async def _play(self, step: dict[str, Any], resumable: bool = False, late: bool = False) -> None:
        owner = self._run  # der Lauf dieses Tons: löst ihn ein neuer Alarm ab, übernimmt der den Lautsprecher (siehe _owned_by_alarm)
        players = list(step.get("players", []))
        missing = [] if late or owner is None else self._absent("media_player", "play_media", players, bool(owner.get("test")))
        if missing:
            players = self._miss_tone(step, resumable, players, missing)
            if not players:
                if step.get("duration"):  # die Zeit des Tons gehört zum Ablauf: ein abgewarteter Ton hält den nächsten Schritt so lange auf wie sonst
                    await self._sleep(self._remaining(step["duration"]) if resumable else step["duration"])
                return
        if owner is not None and not owner.get("test"):
            await self._await_free(players)
        default = {"prealarm": "pre_beep", "chime": "tone_pip", "dechime": "off_fall"}.get(str(step.get("type")), "siren")
        found = self._sound(step.get("sound", "siren"), default)
        if not players or found is None:
            return
        sound, length = found
        if (base := self._base_url("alarm sound")) is None:
            return
        remembered = await self._remember(step, players)
        try:
            await self._set_volumes(step, players)
        except asyncio.CancelledError:
            await self._end_tone(players, remembered, owner)  # der Lauf endet beim Einstellen der Lautstärke: sie bliebe sonst auf der des Tons
            raise
        duration = step.get("duration")
        if duration is None:  # ältere Form (Wiederholungen): so lang wie die Wiederholungen zusammen
            duration = max(1, int(step.get("repeat", 1))) * length
            resumable = False
        # Dauer in Sekunden, vom Nutzer eingestellt; 0 = so lange, bis deaktiviert wird: der Ablauf bricht den Schritt dann ab.
        # Ein abgewarteter Ton zählt seine Dauer ab dem ersten Start (nach Neuladen oder Neustart nur der Rest, siehe _remaining)
        left = self._remaining(duration) if resumable and duration else duration
        end = dt_util.utcnow() + timedelta(seconds=left)
        try:
            while True:
                # Eine Datei für die ganze Dauer (1.17.0, sound_loop.py): der Lautsprecher wird nur einmal gestartet, statt alle paar
                # Sekunden neu. Nur sehr lange Töne (und "bis zum Deaktivieren") bestehen aus mehreren Stücken von LOOP_MAX_SECONDS.
                rest = LOOP_MAX_SECONDS if duration == 0 else (end - dt_util.utcnow()).total_seconds()
                if rest <= 0:
                    break  # Zeit schon um (Wiederanlauf nach dem Ende): nichts mehr spielen, nur stoppen
                piece = min(LOOP_MAX_SECONDS, rest)
                await self._call("media_player", "play_media", {"entity_id": players, "media_content_id": self._loop(base, sound, piece, default), "media_content_type": "music"})
                await self._sleep(piece)
                if duration and dt_util.utcnow() >= end:
                    break
        finally:
            # Zeit um, deaktiviert oder "Alarmton stumm": der Ton darf nicht ausklingen oder weiterlaufen. Lautsprecher, die ein neuer Alarm
            # übernommen hat, stoppt und stellt der abgelöste Ton nicht mehr (1.87.0, Code-Review K1)
            await self._end_tone(players, remembered, owner)

    def _restores_itself(self, step: dict[str, Any]) -> bool:
        """
        Stellt dieser Ton die Lautsprecher nach seinem Ende selbst zurück (1.26.0)? Aktivierungston und Voralarm immer, wenn
        "restore" (Standard an) nicht ausgeschaltet ist; ein Alarmton in den Listen ausserhalb des Alarmablaufs ebenso (er endet
        dort von selbst). Im Alarmablauf stellt der Alarmton erst beim Deaktivieren zurück (Schnappschuss des Laufs).
        """
        if not step.get("restore", True):
            return False
        kind = step.get("type")
        if kind in ("chime", "dechime", "prealarm"):
            return True
        return kind == "sound" and bool((self._run or {}).get("after")) and bool(step.get("duration"))

    async def _remember(self, step: dict[str, Any], players: list[str]) -> dict[str, Any] | None:
        """
        Zustand der Lautsprecher vor dem Ton merken: ein oder aus, Lautstärke, Stummschaltung, Quelle, bei Sonos die ganze
        Wiedergabe. Nie ein Hindernis: scheitert oder hängt das Merken, spielt der Ton ohne (Grenze SNAPSHOT_TIMEOUT je Aufruf).
        """
        if not self._restores_itself(step):
            return None
        owner = self._run
        try:
            remembered = {"snapshot": self._snapshot(players), "sonos": await self._sonos_snapshot(players)}
            self._tones.append((owner, remembered))
            return remembered
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001 - das Merken ist Zusatz: der Ton läuft in jedem Fall
            _LOGGER.exception("%s: remembering the state of the speakers failed; the tone plays without it", self.entry.title)
            return None

    def _tone_state(self, run: dict[str, Any] | None) -> tuple[dict[str, Any], set[str]]:
        """
        Stand der Lautsprecher vor den Tönen eines Laufs, die noch spielen oder gerade zurückstellen (der früheste gewinnt), und welche davon einen
        Schnappschuss bei Sonos haben. Beginnt ein Alarm, merkt er sich diesen Stand, nicht den halb zurückgestellten (_prepare, _taken_over; Review
        LOG-72, LOG-75), und macht bei Sonos keinen Schnappschuss mitten im Ton (LOG-80: der Lautsprecher spielte ihn nach dem Deaktivieren weiter).
        """
        snapshot: dict[str, Any] = {}
        sonos: set[str] = set()
        if run is not None:
            for owner, remembered in self._tones:
                if owner is run:
                    snapshot = {**remembered["snapshot"], **snapshot}
                    sonos |= set(remembered["sonos"])
        return snapshot, sonos

    async def _end_tone(self, players: list[str], remembered: dict[str, Any] | None, owner: dict[str, Any] | None) -> None:
        """
        Ein Ton endet (Zeit um, deaktiviert, "Alarmton stumm", sein Lauf endet): Lautsprecher stoppen und zurückstellen, in einer eigenen Aufgabe, die nie
        mitten drin abbricht (2.40.0, Review LOG-75). Bis 2.39.x brach das Ende des Laufs ein laufendes Zurückstellen ab: der Lautsprecher blieb leiser oder
        an. Bricht das Warten hier ab, läuft sie weiter: wer den Lauf beendet, wartet auf sie mit seiner Grenze (_await_ends), ein Alarm nur mit dem Schritt,
        der denselben Lautsprecher braucht (_await_free).
        """
        await asyncio.shield(self._put_down_task(players, remembered, owner))

    def _put_down_task(self, players: list[str], remembered: dict[str, Any] | None, owner: dict[str, Any] | None) -> asyncio.Task:
        flight = self._background(self._put_down(players, remembered, owner))
        self._tone_ends[flight] = owner
        flight.add_done_callback(lambda task: self._tone_ends.pop(task, None))
        flight.add_done_callback(_retrieve)
        return flight

    async def _put_down(self, players: list[str], remembered: dict[str, Any] | None, owner: dict[str, Any] | None) -> None:
        """Das Ende eines Tons. Bis es fertig ist, gilt der Stand vor dem Ton als Stand von vorher (_tone_state)."""
        try:
            await self._stop_players(players, owner)
            await self._put_back(remembered, owner)
        finally:
            if remembered is not None:
                self._tones = [item for item in self._tones if item[1] is not remembered]
                if owner is not None and any(run is owner for run in self._stopping):
                    # Sein Lauf endet noch (Gegendienste, letzter Stopp): beginnt der Alarm jetzt, gilt weiter der Stand vor dem Ton, auch wenn das
                    # Zurückstellen scheiterte (LOG-72)
                    owner["snapshot"] = {**remembered["snapshot"], **(owner.get("snapshot") or {})}
                    owner["sonos"] = sorted({*(owner.get("sonos") or []), *remembered["sonos"]})

    async def _await_ends(self, run: dict[str, Any] | None, earlier: set[asyncio.Task], until: float) -> None:
        """
        Warten, bis die Töne eines endenden Laufs (None: alle) ihre Lautsprecher gestoppt und zurückgestellt haben, höchstens bis `until`. In einer Gruppe
        meldet erst der abgebrochene äussere Schritt den inneren (_unwinding), und der erst sein Ende: darum wiederholt.
        """
        while (left := until - self.hass.loop.time()) > 0:
            rest = (self._unwinding - earlier) | {task for task, owner in self._tone_ends.items() if run is None or owner is run}
            if not rest:
                return
            await asyncio.wait(rest, timeout=left)

    def _ended(self, run: dict[str, Any] | None) -> None:
        """Ein Lauf hat sein Ende hinter sich: er zählt nicht mehr als endend. Wer darauf wartet (async_unload), sieht es sofort."""
        self._stopping = [old for old in self._stopping if old is not run]
        self._wake()

    async def _put_back(self, remembered: dict[str, Any] | None, owner: dict[str, Any] | None = None) -> None:
        """
        Lautsprecher nach dem Ton wieder so stellen, wie sie vorher waren (auch wieder ausschalten, wenn sie aus waren). Hat ein neuer Alarm
        einen Lautsprecher übernommen, geht sein Zustand von vorher an den Alarm (`owner`: der Lauf des Tons).
        """
        if remembered:
            await self._restore(remembered, owner if owner is not None else {})

    async def _stop_players(self, players: list[str], owner: dict[str, Any] | None) -> None:
        """Lautsprecher eines Tons stoppen, ausser denen, die ein neuer Alarm übernommen hat."""
        free = [p for p in players if not self._owned_by_alarm(owner, p)]
        if free:
            self._mark_busy(owner, free)
            try:
                await self._call("media_player", "media_stop", {"entity_id": free})
            finally:
                self._mark_idle(owner, free)

    async def _set_volumes(self, step: dict[str, Any], players: list[str]) -> None:
        """
        Lautstärke vor dem Ton setzen: je Medienplayer sein eigener Wert ("volumes", 1.16.0), sonst der gemeinsame ("volume").
        Lautsprecher mit demselben Wert gehen in einen Aufruf; ohne Angabe bleibt die Lautstärke, wie sie ist.
        """
        own = step.get("volumes") or {}
        groups: dict[float, list[str]] = {}
        for player in players:
            level = own.get(player, step.get("volume"))
            if level is not None:
                groups.setdefault(float(level), []).append(player)
        for level, group in groups.items():
            await self._call("media_player", "volume_set", {"entity_id": group, "volume_level": level})

    async def _play_whole(self, step: dict[str, Any]) -> None:
        """
        Aktivierungston: nur ganze Wiederholungen, mindestens eine. Ein melodischer Ton (Dreiklang, Glocke) wird so nie mitten in
        der Melodie abgeschnitten: bei 3 Sekunden spielt ein Ton von 1 Sekunde dreimal, einer von 2 Sekunden einmal.
        """
        owner = self._run
        players = list(step.get("players", []))
        if owner is not None and not owner.get("test"):
            await self._await_free(players)
        default = "off_fall" if step.get("type") == "dechime" else "tone_pip"
        found = self._sound(step.get("sound", default), default)
        if not players or found is None:
            return
        sound, length = found
        if (base := self._base_url("arming tone")) is None:
            return
        remembered = await self._remember(step, players)
        try:
            await self._set_volumes(step, players)
        except asyncio.CancelledError:
            await self._end_tone(players, remembered, owner)  # der Lauf endet beim Einstellen der Lautstärke: sie bliebe sonst auf der des Tons
            raise
        # Ganze Wiederholungen in einer einzigen Datei (1.17.0): der Lautsprecher wird einmal gestartet
        total = max(1, int(int(step.get("duration") or 3) // length)) * length
        try:
            await self._call("media_player", "play_media", {"entity_id": players, "media_content_id": self._loop(base, sound, total, default), "media_content_type": "music"})
            await self._sleep(total)
        finally:
            await self._end_tone(players, remembered, owner)

    async def _bounded(self, coro: Any, label: str, timeout: float | None = None, targets: Any = None) -> None:
        """
        Wartet höchstens `timeout` (Standard SERVICE_TIMEOUT) auf einen Aufruf. Antwortet das Gerät nicht, geht es weiter: Der Aufruf
        läuft als eigener Task weiter (auch wenn er Abbrüche ignoriert, wir warten nicht auf ihn) und endet spätestens beim
        Deaktivieren. Zeitüberschreitung und Fehler stehen auf der Zeitachse des Alarms und im Selbsttest (`targets`: die Geräte).
        """
        limit = SERVICE_TIMEOUT if timeout is None else timeout
        # Hintergrundaufgabe (1.141.0, Code-Review N7): ein hängender Aufruf läuft nach der Grenze weiter und hielte als verfolgte Aufgabe
        # (async_create_task) Start und Stopp von Home Assistant auf, die auf alle verfolgten Aufgaben warten. Deaktivieren beendet ihn weiter (_late).
        task = self.hass.async_create_background_task(coro, f"alarmageddon step call {self.entry.entry_id}")
        if (plan := self.testrun) is not None and plan.active and (ref := _TESTED.get()) is not None:
            plan.calling(ref, label, True)
            task.add_done_callback(lambda _task: plan.calling(ref, label, False))
        try:
            done, _pending = await asyncio.wait({task}, timeout=limit)
        except asyncio.CancelledError:
            task.cancel()
            raise
        if not done:
            self._late.add(task)
            task.add_done_callback(self._late.discard)
            task.add_done_callback(lambda t: t.cancelled() or t.exception())  # Ausnahme als abgeholt markieren
            self._ctl.record("step_failed", action=label, reason="timeout")
            self._selftest(False, label, targets, "timeout")
            raise TimeoutError(f"{label} did not respond within {limit} s")
        try:
            task.result()
        except asyncio.CancelledError:
            raise
        except Exception:
            self._ctl.record("step_failed", action=label, reason="error")
            self._selftest(False, label, targets, "error")
            raise
        self._selftest(True, label, targets)

    async def _call(self, domain: str, service: str, data: dict[str, Any], timeout: float | None = None) -> None:
        try:
            await self._bounded(self.hass.services.async_call(domain, service, data, blocking=True), f"{domain}.{service}", timeout, data.get("entity_id"))
        except Exception:  # noqa: BLE001 - ein Gerät, das nicht antwortet, hält den Ablauf nicht auf
            _LOGGER.exception("%s: %s.%s failed", self.entry.title, domain, service)

    @callback
    def _take_tasks(self) -> list[asyncio.Task]:
        """
        Alle Aufgaben des laufenden Ablaufs übernehmen und abbrechen. Synchron, in einem Zug: ein neuer Lauf, der danach
        startet (echter Alarm nach einem Test, Start durch den Wächter), gehört nicht mehr dazu und bleibt unberührt.
        """
        late, self._late = list(self._late), set()
        side, self._side_tasks = list(self._side_tasks), set()
        self._endless = set()  # mit den Aufgaben enden auch die Gruppen "bis deaktiviert" dieses Laufs
        self._missed = {}  # und das Nachholen; im Lauf bleibt es für ein Neuladen stehen (run["missed"])
        # Ihre Aufgaben sind unter den Aufgaben nebenher (noch nicht fällige Einträge bleiben im Lauf: _flush_undos); ein begonnener Aufruf läuft zu
        # Ende (_undo_flights, nie hier abgebrochen)
        self._undo_tasks = {}
        task, self._task = self._task, None
        also, self._also_task = self._also_task, None
        for item in late:
            item.cancel()  # hängende Aufrufe enden mit dem Alarm; nicht abwarten
        waiting = [item for item in (*side, task, also) if item is not None and not item.done()]
        for item in waiting:
            item.cancel()
        return waiting

    async def _cancel_task(self) -> None:
        waiting = self._take_tasks()
        if waiting:
            for item in waiting:
                item.add_done_callback(_retrieve)
            # Das Ende abwarten (ein Ton stoppt beim Abbruch noch den Player), aber nie ohne Grenze: eine Aufgabe, die
            # Abbrüche ignoriert, darf das Deaktivieren nicht aufhalten
            await asyncio.wait(waiting, timeout=SERVICE_TIMEOUT)

    async def async_silence(self) -> bool:
        """
        Alarmton stumm (Knopf in der Meldung): alle Schritte stoppen und die Geräte zurückstellen, die Anlage bleibt im Alarm
        (Deaktivieren bleibt Sache des Nutzers). Nur bei einem echten, laufenden Ablauf; ein Test endet mit "Test stoppen".
        """
        if self._run and not self._run.get("test"):
            self._cancel_guard()  # der Wächter darf die gestoppten Schritte nicht wieder starten
            await self.async_stop()
            await self._mark_silenced()
            return True
        # Ablauf schon zu Ende (alle Schritte durch), der Ton klingt aber vielleicht noch: auf jeden Fall stoppen
        if self._run is None and self._ctl.state == AlarmControlPanelState.TRIGGERED:
            self._cancel_guard()
            players = sorted({p for flow in self._ctl.alarm_plan() for st in flat_steps(self.steps(flow)) if st.get("type") in ("sound", "prealarm", "chime", "dechime") for p in st.get("players", [])})
            if players:
                await self._call("media_player", "media_stop", {"entity_id": players})
                await self._mark_silenced()
                return True
        return False

    async def _mark_silenced(self) -> None:
        """
        Merken, dass der Ablauf dieses Alarms mit "Alarmton stumm" beendet wurde: nach einem Neustart von Home Assistant mitten im (stummen)
        Alarm beginnen die Alarmaktionen nicht von vorn (async_start). Die Marke verschwindet mit dem Alarm (async_stop löscht die Ablage,
        ein neuer Alarm überschreibt sie). Zusatz: ein Fehler hier steht nur im Log.
        """
        if self._run is not None or self._ctl.state != AlarmControlPanelState.TRIGGERED:
            return
        try:
            await self._watched(self._store.async_save({"silenced": True}), SNAPSHOT_TIMEOUT, "store")
        except Exception:  # noqa: BLE001
            _LOGGER.exception("%s: remembering the silenced alarm failed", self.entry.title)

    async def async_stop(self, *, yield_to_alarm: bool = False) -> None:
        """
        Alle Schritte abbrechen und den Zustand vor dem Alarm wiederherstellen. `yield_to_alarm` (Ende eines Alarms): beginnt währenddessen
        ein neuer Alarm, gehen ihm dessen Geräte samt Zustand von vorher über, statt zurückgestellt zu werden (siehe _owned_by_alarm).
        Das Ende eines Tests gibt ebenso ab, solange die Anlage nicht schon im Alarm steht.
        """
        # Review LOG-05: ein echter Alarm, der während des Zurückstellens nach einem Test beginnt, übernimmt die Geräte (sonst schaltete der Test
        # dessen Sirene aus). Steht die Anlage schon im Alarm (nach "Alarmton stumm"), stellt der Test wie bisher selbst zurück.
        if self._run is not None and self._run.get("test") and self._ctl.state != AlarmControlPanelState.TRIGGERED:
            yield_to_alarm = True
        self._cancel_timers()
        # Zuerst und ohne Warten: ab hier gehört ein neuer Lauf (echter Alarm, Start durch den Wächter) nicht mehr zu diesem Stopp
        run, self._run = self._run, None
        if run is not None and (run.get("hc") or not (run.get("test") or run.get("after"))):
            # Der Alarm ist vorbei: Wiederholen endet, die normalen Lebenszeichen laufen wieder. Bei jedem Alarmlauf, auch ohne eigenen Eintrag (ohne
            # Halten tut es nichts): ein Halten, das ein Lauf nicht mehr kennt, bliebe sonst für immer (1.141.0, Code-Review M6). Synchron, vor jedem
            # Warten: ein neuer Alarm, der währenddessen beginnt, verliert sein eigenes Halten nie.
            self._hc_release(True)
        if run is not None and yield_to_alarm:
            run["yield"] = True  # vor dem Abbruch: die Töne des Laufs fragen es in ihrem `finally`
            self._stopping.append(run)
        earlier, until = set(self._unwinding), self.hass.loop.time() + SERVICE_TIMEOUT
        try:
            await self._cancel_task()
            if run:
                # Erst wenn die Töne des Laufs zu Ende gestoppt und zurückgestellt haben, auf den Stand vor dem Lauf zurück (nie beides durcheinander)
                await self._await_ends(run, earlier, until)
                await self._flush_undos(run)
                await self._restore(run)
        finally:
            self._ended(run)
        if self._run is None:
            await self._store.async_remove()
            if self._ctl.state != AlarmControlPanelState.TRIGGERED:
                await self._restore_handover()

    # ----- Schnappschuss und Wiederherstellung -----

    def _snapshot(self, entities: list[str]) -> dict[str, Any]:
        out = {}
        for entity_id in entities:
            if state := self.hass.states.get(entity_id):
                # Ohne Wert (None) nicht merken: eine Lampe in einer Farbe führt color_temp_kelvin so, und light.turn_on lehnte den Aufruf damit ab
                kept = {k: state.attributes[k] for k in KEEP_ATTRS if state.attributes.get(k) is not None}
                if entity_id.startswith("light."):
                    mode = str(state.attributes.get("color_mode"))
                    if mode == "white" and "brightness" in kept:
                        kept = {"white": kept["brightness"]}
                    elif (colour := state.attributes.get(COLOR_ATTRS.get(mode, ""))) is not None:
                        kept = {**{k: v for k, v in kept.items() if k != "color_temp_kelvin"}, COLOR_ATTRS[mode]: list(colour)}
                out[entity_id] = {"state": state.state, "attributes": kept}
        return out

    async def _sonos_snapshot(self, entities: list[str]) -> list[str]:
        """Manche Player (derzeit die der Integration "sonos") können die ganze Wiedergabe (Quelle, Titel, Gruppe) sichern; andere nur Lautstärke und Zustand."""
        if not self.hass.services.has_service("sonos", "snapshot"):
            return []
        registry = er.async_get(self.hass)
        sonos = [e for e in entities if e.startswith("media_player.") and (r := registry.async_get(e)) and r.platform == "sonos"]
        if sonos:
            await self._call("sonos", "snapshot", {"entity_id": sonos, "with_group": True}, SNAPSHOT_TIMEOUT)
        return sonos

    # ----- Übergabe an einen neuen Alarm (1.87.0, Code-Review K1) -----
    #
    # Ein Lauf, der endet, während schon ein neuer Alarm läuft oder beginnt, stellt die Geräte dieses Alarms nicht zurück und stoppt seine
    # Lautsprecher nicht: Er gibt ihren Zustand von vorher an den Alarm weiter, der sie beim Deaktivieren dorthin zurückstellt. Betroffen sind
    # der vorige Alarm (quittiert, sofort neu ausgelöst: `_end`) und Läufe neben dem Alarm, die er ablöst (Voralarm der Eingangsverzögerung auf
    # demselben Lautsprecher wie der Alarmton, Test). Die übrigen Geräte stellt der alte Lauf wie gewohnt zurück.

    def _alarm_entities(self) -> set[str]:
        """Alle Geräte, die der laufende Alarm schaltet (Ziele von Aktionen, Lautsprecher von Tönen), auch ohne "Rückgängig"."""
        plan = self._plan or self._ctl.alarm_plan()
        out: set[str] = set()
        for flow in plan:
            for step in flat_steps(self.steps(flow)):
                if step.get("type") == "action":
                    out.update(t for t in step.get("target") or [] if isinstance(t, str))
                elif step.get("type") in ("sound", "chime", "dechime", "prealarm"):
                    out.update(p for p in step.get("players") or [] if isinstance(p, str))
        return out

    def _alarm_restores(self, entity_id: str) -> bool:
        """Stellt der laufende Alarm dieses Gerät beim Deaktivieren selbst zurück ("Rückgängig" an, oder ein Ton)?"""
        plan = self._plan or self._ctl.alarm_plan()
        return any(entity_id in step_entities(step) for flow in plan for step in self.steps(flow))

    def _owned_by_alarm(self, owner: dict[str, Any] | None, entity_id: str) -> bool:
        """Gehört dieses Gerät eines endenden Laufs inzwischen dem neuen Alarm? Nie ein Fehler: im Zweifel stellt der alte Lauf zurück."""
        try:
            if not owner or not owner.get("yield") or self._ctl.state != AlarmControlPanelState.TRIGGERED:
                return False
            return entity_id in self._alarm_entities()
        except Exception:  # noqa: BLE001 - die Übergabe ist Zusatz
            _LOGGER.exception("%s: deciding whether the new alarm took over %s failed", self.entry.title, entity_id)
            return False

    def _taken_over(self, entities: list[str]) -> tuple[dict[str, Any], set[str]]:
        """
        Zustand vor dem alten Lauf für die Geräte des neuen Alarms: aus Läufen, die gerade enden (`entities`), und was ein endender Lauf schon
        übergeben hat. Der früheste Stand gewinnt. Leert die Übergabe.
        """
        snapshot: dict[str, Any] = {}
        sonos: set[str] = set()
        for old in self._stopping:
            tones, tones_sonos = self._tone_state(old)
            saved = {**tones, **(old.get("snapshot") or {})}
            for entity_id in entities:
                if entity_id in saved and entity_id not in snapshot:
                    snapshot[entity_id] = saved[entity_id]
                    if entity_id in tones_sonos or entity_id in (old.get("sonos") or []):
                        sonos.add(entity_id)
        for entity_id, saved in self._handover["snapshot"].items():
            snapshot.setdefault(entity_id, saved)
        sonos |= self._handover["sonos"]
        self._handover = {"snapshot": {}, "sonos": set()}
        return snapshot, sonos

    def _hand_over(self, snapshot: dict[str, Any], sonos: list[str] | set[str]) -> None:
        """Zustand von vorher an den neuen Alarm geben: direkt in seinen Lauf, wenn er schon gemerkt hat, sonst bis zu seinem Merken aufbewahren."""
        if not snapshot and not sonos:
            return
        run = self._run
        if run is not None and not run.get("test") and not run.get("after") and run.get("prepared"):
            run["snapshot"] = {**(run.get("snapshot") or {}), **snapshot}  # der frühere Stand gewinnt
            run["sonos"] = sorted({*(run.get("sonos") or []), *sonos})
            self._store.async_delay_save(lambda: self._run or {}, 0)
            return
        for entity_id, saved in snapshot.items():
            self._handover["snapshot"].setdefault(entity_id, saved)
        self._handover["sonos"] |= set(sonos)

    async def _restore_handover(self) -> None:
        """Übergebener Zustand, den kein Alarm übernommen hat (er hatte keine Schritte): selbst zurückstellen, nie liegen lassen."""
        if not self._handover["snapshot"]:
            return
        pending, self._handover = self._handover, {"snapshot": {}, "sonos": set()}
        await self._restore({"snapshot": pending["snapshot"], "sonos": sorted(pending["sonos"])})

    async def _restore(self, run: dict[str, Any], owner: dict[str, Any] | None = None) -> None:
        """Geräte auf den gemerkten Stand zurück. `owner`: der Lauf, dem der Stand gehört (für die Übergabe an einen neuen Alarm)."""
        owner = run if owner is None else owner
        snapshot: dict[str, Any] = run.get("snapshot") or {}
        sonos = set(run.get("sonos") or [])

        def give(entity_id: str, saved: dict[str, Any]) -> None:
            if not owner.get("plan") or self._alarm_restores(entity_id):  # ein Testlauf merkt sich alle Geräte: siehe _prepare
                self._hand_over({entity_id: saved}, [entity_id] if entity_id in sonos else [])

        for entity_id, saved in snapshot.items():
            if self._owned_by_alarm(owner, entity_id):
                # Vor jedem Gerät neu gefragt: der neue Alarm kann mitten im Zurückstellen beginnen
                give(entity_id, saved)
                continue
            self._mark_busy(owner, [entity_id])
            try:
                await self._restore_one(entity_id, saved, entity_id in sonos, owner)
            finally:
                self._mark_idle(owner, [entity_id])
            if self._owned_by_alarm(owner, entity_id):
                give(entity_id, saved)  # der Alarm begann mitten darin: der Stand geht an ihn

    async def _restore_one(self, entity_id: str, saved: dict[str, Any], sonos: bool, owner: dict[str, Any] | None = None) -> None:
        """
        Ein Gerät auf den gemerkten Stand zurück. Vor jedem Aufruf gefragt, nicht nur vor dem ersten (2.40.0, Review LOG-77, LOG-81): übernimmt ein Alarm das Gerät
        (`owner` gibt es ab), folgt kein weiterer; ein langsamer Lautsprecher wurde sonst mitten im Alarm leise gestellt und ausgeschaltet.
        """
        domain = entity_id.split(".")[0]
        state, attrs = saved.get("state"), {k: v for k, v in (saved.get("attributes") or {}).items() if v is not None}  # None: Stand von vor 2.40.0
        data = {"entity_id": entity_id}

        async def call(call_domain: str, service: str, call_data: dict[str, Any]) -> None:
            if not self._owned_by_alarm(owner, entity_id):
                await self._call(call_domain, service, call_data)

        if domain == "media_player":
            await call("media_player", "media_stop", data)
            if sonos and self.hass.services.has_service("sonos", "restore"):
                await call("sonos", "restore", {**data, "with_group": True})
                # Fehlte der Schnappschuss (das Zurückstellen nach einem Ton hatte ihn schon verbraucht, als der Alarm begann), bliebe der Lautsprecher
                # auf Alarmlautstärke (LOG-80). Nie, wenn inzwischen ein Alarm auf ihm spielt: ein hängendes Zurückstellen machte ihn sonst leise.
                now = self.hass.states.get(entity_id)
                level = attrs.get("volume_level")
                if level is not None and now is not None and now.attributes.get("volume_level") != level and not self._owned_by_alarm({"yield": True}, entity_id):
                    await call("media_player", "volume_set", {**data, "volume_level": level})
                return
            if "volume_level" in attrs:
                await call("media_player", "volume_set", {**data, "volume_level": attrs["volume_level"]})
            if "is_volume_muted" in attrs:
                await call("media_player", "volume_mute", {**data, "is_volume_muted": attrs["is_volume_muted"]})
            if state == "off":
                # Er war vorher aus (der Ton hat ihn eingeschaltet): wieder ausschalten
                await call("media_player", "turn_off", data)
        elif domain == "cover":
            if "current_position" in attrs:
                await call("cover", "set_cover_position", {**data, "position": attrs["current_position"]})
            elif state in ("open", "closed"):
                await call("cover", "open_cover" if state == "open" else "close_cover", data)
        elif domain == "light":
            if state == "on":
                extra = {k: attrs[k] for k in ("brightness", "color_temp_kelvin", "white", *COLOR_ATTRS.values()) if k in attrs}
                await call("light", "turn_on", {**data, **extra})
            elif state == "off":
                await call("light", "turn_off", data)
        elif state in ("on", "off"):
            await call(domain, f"turn_{state}", data)

    # Aufrufe, die ein endender Lauf gerade an ein Gerät richtet (je Lauf, Schlüssel id(Lauf)): ein neuer Alarm wartet kurz auf sie, bevor er
    # dieselben Geräte schaltet; sonst käme das Zurückstellen des alten Laufs nach seinem Einschalten an (Sirene aus mitten im Alarm)

    def _mark_busy(self, owner: dict[str, Any] | None, entities: list[str]) -> None:
        if owner is not None:
            self._busy.setdefault(id(owner), set()).update(entities)

    def _mark_idle(self, owner: dict[str, Any] | None, entities: list[str]) -> None:
        if owner is None:
            return
        busy = self._busy.get(id(owner))
        if busy is not None:
            busy.difference_update(entities)
            if not busy:
                self._busy.pop(id(owner), None)
        self._wake()

    def _wake(self) -> None:
        event, self._busy_event = self._busy_event, asyncio.Event()
        event.set()

    async def _await_free(self, entities: list[str]) -> None:
        """
        Bevor ein Schritt des Alarms Geräte schaltet: warten, bis ein endender Lauf keines davon mehr gerade schaltet (danach gibt er sie ab,
        _owned_by_alarm). Höchstens HANDOVER_TIMEOUT, nur dieser Schritt wartet, die übrigen laufen (step_budget rechnet die Zeit ein).
        """
        wanted = set(entities)
        if not wanted:
            return
        deadline = self.hass.loop.time() + HANDOVER_TIMEOUT
        # Jeder andere Lauf zählt, auch einer, den der Alarm eben abgelöst hat (LOG-75, LOG-79: ein Ton oder ein "Rückgängig", dessen Zeit gerade um war)
        while any(busy & wanted for key, busy in self._busy.items() if key != id(self._run)):
            left = deadline - self.hass.loop.time()
            if left <= 0:
                _LOGGER.warning("%s: the end of the previous alarm still switches %s; the new alarm goes on", self.entry.title, ", ".join(sorted(wanted)))
                return
            try:
                await asyncio.wait_for(self._busy_event.wait(), left)
            except TimeoutError:
                return
