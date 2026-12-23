"""
Empfangsprüfung (seit 1.102.0, Mockup `docs/mockups/empfangspruefung-v1`, Entscheide des Nutzers 2026-11-29): prüft je Empfängergruppe, ob Meldungen bei jedem
Mitglied ankommen. Dreistufig, nach Zyklus (nie beim Scharfschalten), Standard aus.

  Stufe 1  stiller Befehl `request_location_update`: das Handy meldet sich von selbst (Standort oder "Last Update Trigger" ändert sich)
  Stufe 2  Meldung mit einem Bild von einer eigenen Adresse (`DeliveryProbeView`): lädt das Handy das Bild, ist der Empfang bestätigt. Sie geht passiv hinaus (kein Banner, kein Ton),
           ist aber im Mitteilungszentrum sichtbar; am Ende ersetzt eine leise Meldung unter demselben Tag sie (`_finish_messages`), danach wird abgeräumt, sofort und noch zweimal später (`CLEAR_AGAIN`), ob iOS das zulässt, entscheidet iOS
  Stufe 3  Push-Meldung mit der Push-Aktion "Habe ich erhalten": sie bleibt stehen und zählt, solange die Frist läuft

Die Frist "Ausfall gilt nach" zählt ab dem Beginn der Prüfung, ohne die Zeit, die Meldungen eines Geräts auf einen freien Platz zum Senden warten (`MAX_PARALLEL`);
die Wartezeiten der Stufen werden auf die verbleibende Frist gekürzt. Innerhalb der Frist werden die
leisen Stufen (1 und 2) wiederholt, gleichmässig über die Frist verteilt (`retry_interval`), nie die Push-Aktion. Meldet sich das Gerät bis zum Ende der Frist nicht, gilt es als
ausgefallen: ein Befund des Selbsttests (`selftest.check_delivery`), mit Meldung an die Wartung und Fehler an die HealthCheck-Dienste wie bei jedem Befund.

Sicherheit und Haltung: nichts hier hält einen Alarm, das Scharfschalten oder eine Aktion auf (eigene Aufgaben, Zeitgrenzen, jeder Fehler steht im `try`); nie die
Adresse des Bildes, die Kennung einer Push-Aktion oder der Text einer Ausnahme im Log, in Meldungen oder Antworten. Dienste ohne Zustellnachweis (alles ausser
`notify.mobile_app_*`) sind "nicht prüfbar", nie ein Fehler. Die Bestätigungen der Handys sind Ereignisse, die jeder angemeldete Nutzer auslösen könnte: sie sagen nur
"dieses Gerät antwortet", nie mehr. Getestet am iPhone: Stufe 1 und 2 (Test des Nutzers); Stufe 3, die leise Form der Stufe 2 und Android sind nicht geprüft.
"""

from __future__ import annotations

import asyncio
import hashlib
import logging
import secrets
import time
from collections.abc import Callable
from pathlib import Path
from datetime import timedelta
from typing import Any

from aiohttp import web
from homeassistant.config_entries import ConfigEntry, ConfigEntryState
from homeassistant.const import EVENT_STATE_REPORTED
from homeassistant.components.http import KEY_HASS, HomeAssistantView
from homeassistant.core import Event, HassJob, HomeAssistant, callback
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.event import async_call_later, async_track_state_change_event, async_track_time_interval
from homeassistant.helpers.network import NoURLAvailableError, get_url
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util
from homeassistant.util import slugify

from .const import DATA_DELIVERY, DATA_RECIPIENT_GROUPS, DELIVERY_STORE_KEY, DOMAIN, ICON_URL_PATH
from .delivery_log import DeliveryLog
from .delivery_schedule import DELIVERY_MAX_LATE, due_slot, fail_after_seconds, next_run, repeat_count, retry_interval, slots, stage_again, stage_waits, valid_delivery_config
from .recipient_groups import ha_groups, service_of

_LOGGER = logging.getLogger(__name__)

# Was den Zeitplan bestimmt: ändert sich davon etwas, beginnt er jetzt (SVC-5)
SCHEDULE_KEYS = ("rhythm", "weekday", "time", "every")

TICK = 30  # Sekunden zwischen zwei Blicken auf den Zeitplan
RELOAD_GRACE = 60  # Sekunden, die eine laufende Prüfung auf die Rückkehr der einzigen Anlage wartet (Neuladen)
SEND_TIMEOUT = 10  # ein hängender Dienst hält die Prüfung nie länger auf
# Aufrufe der Benachrichtigungsdienste, die zugleich laufen (über alle Prüfungen). Seit 1.141.0 begrenzt das nur das Senden: alle Handys einer Gruppe werden zugleich
# geprüft (Entscheid des Nutzers); vorher umfasste die Grenze die ganze Prüfung eines Geräts samt Warten bis zur Frist, das sechste Handy begann erst nach ihr.
MAX_PARALLEL = 5
WAITS: tuple[float, ...] | None = None  # Wartezeit je Stufe; None = Anteile einer Runde (`stage_waits`), Tests setzen feste, kürzere
# Abräumen nach dem Ende noch zweimal wiederholen (Meldung des Nutzers 2026-11-30: die Meldung mit Bild blieb stehen): die erste Anweisung kommt sofort nach der Bestätigung, oft bevor die Meldung
# angezeigt ist, und ein iPhone führt so einen stillen Befehl nur aus, wenn es der App Zeit gibt; Sekunden nach dem Ende
CLEAR_AGAIN: tuple[float, ...] = (30.0, 300.0)
COMPANION = "notify.mobile_app_"
SUBTITLE = "Alarmageddon"  # Untertitel der Meldungen: der Absender; nie der Name der Gruppe (der stand doppelt da und sagt dem Empfänger nichts)
PROBE_URL = "/api/alarmageddon/probe/{token}.png"
ACTION_EVENTS = ("ios.notification_action_fired", "mobile_app_notification_action")
STATES = ("ok", "failed", "na", "pending")


def _text(hass: HomeAssistant, key: str, **values: str) -> str:
    from .notify import text  # noqa: PLC0415 - notify importiert viel

    return text(hass, key, **values)


def _empty_group() -> dict[str, Any]:
    return {"armed_from": None, "done_slot": None, "last_run": None, "members": {}}


class DeliveryCheck:
    def __init__(self, hass: HomeAssistant, settings: Any) -> None:
        self.hass = hass
        self.settings = settings
        self._store: Store = Store(hass, 1, DELIVERY_STORE_KEY)
        self.log = DeliveryLog(hass)
        self.groups: dict[str, dict[str, Any]] = {}  # Dienst der Gruppe -> Stand
        self._runs: dict[str, asyncio.Task] = {}
        self._tokens: dict[str, dict[str, Any]] = {}  # Code des Bildes -> Lauf eines Geräts (nur im Speicher)
        self._unsubs: list[Any] = []
        self._later: set[asyncio.Task[Any]] = set()  # späteres Abräumen (CLEAR_AGAIN)
        self._later_for: dict[str, asyncio.Task[Any]] = {}  # je Gruppe und Gerät das laufende spätere Abräumen: eine neue Prüfung beendet es
        self._pending: dict[str, set[str]] = {}  # Dienst der Gruppe -> Geräte, die gerade geprüft werden
        self._send_slots: asyncio.Semaphore | None = None  # begrenzt gleichzeitige Sendungen auf MAX_PARALLEL (erst im Lauf angelegt: Tests ändern die Zahl)
        self._stopped: set[str] = set()  # Dienst der Gruppe -> mit dem Stopp-Knopf beendet: zählt als erledigt, jeder andere Abbruch nicht
        self._slot_before: dict[str, Any] = {}  # Dienst der Gruppe -> `done_slot` vor der laufenden Prüfung nach Zeitplan; gilt wieder bei einem Abbruch
        self._grace: Callable[[], None] | None = None  # Schonfrist beim Neuladen der einzigen Anlage (`async_pause`)
        self._discarded = False
        self.started = False

    # ----- Laden, Starten, Beenden -----

    async def async_load(self) -> None:
        await self.log.async_load()
        stored = await self._store.async_load()
        items = stored.get("groups") if isinstance(stored, dict) and isinstance(stored.get("groups"), dict) else {}
        for service, value in items.items():
            if not (isinstance(service, str) and isinstance(value, dict)):
                continue
            group = _empty_group()
            for key in ("armed_from", "done_slot", "last_run"):
                if isinstance(value.get(key), str):
                    group[key] = value[key]
            for member, state in (value.get("members") or {}).items() if isinstance(value.get("members"), dict) else ():
                if isinstance(member, str) and isinstance(state, dict) and state.get("state") in ("ok", "failed", "na"):
                    group["members"][member] = {k: state.get(k) for k in ("state", "since", "last_ok", "stage") if isinstance(state.get(k), (str, int)) and not isinstance(state.get(k), bool)}
            self.groups[service] = group

    @callback
    def async_start(self) -> None:
        if self.started:
            return
        if self._grace is not None:
            self._end_grace()
            for service in list(self._runs):
                # Das Wiederherstellen eines Backups und "Gemeinsame Daten zurücksetzen" ändern die Einstellung nicht über `async_set_config`
                if not self.config(service)["enabled"]:
                    self.async_stop_run(service)
        self.started = True
        self._unsubs.append(async_track_time_interval(self.hass, self._tick, timedelta(seconds=TICK)))

    @callback
    def async_pause(self) -> bool:
        """
        Die einzige Anlage entlädt. Beim Neuladen (jedes Speichern im Panel) kommt sie gleich wieder: eine laufende Prüfung läuft darum weiter, nur der
        Takt hält an (Review LOG-10). Nachholen statt weiterlaufen schickte jede Meldung ein zweites Mal, auch die mit Ton, und eine lange Frist
        begänne mit jedem Speichern neu. Kommt die Anlage nicht wieder, endet sie nach `RELOAD_GRACE`. False: es läuft nichts, also ganz beenden.
        """
        if not self._runs:
            return False
        self.started = False
        for unsub in self._unsubs:
            unsub()
        self._unsubs.clear()
        self._end_grace()

        @callback
        def over(_now: Any) -> None:
            self._grace = None
            if any(e.state in (ConfigEntryState.SETUP_IN_PROGRESS, ConfigEntryState.UNLOAD_IN_PROGRESS) for e in self.hass.config_entries.async_entries(DOMAIN)):
                self.async_pause()  # das Laden wartet noch auf ein Gerät
                return
            self.hass.async_create_task(async_stop_delivery(self.hass), "alarmageddon delivery check stop")

        self._grace = async_call_later(self.hass, RELOAD_GRACE, HassJob(over, cancel_on_shutdown=True))
        return True

    @callback
    def _end_grace(self) -> None:
        if self._grace is not None:
            self._grace()
            self._grace = None

    @callback
    def async_discard(self) -> None:
        """Beenden ohne zu schreiben (Gemeinsame Daten zurücksetzen: der Stand soll gelöscht bleiben)."""
        self._discarded = True  # eine abgebrochene Prüfung schriebe sonst an ihrem Ende noch einmal
        self._end_grace()
        self.started = False
        for unsub in self._unsubs:
            unsub()
        self._unsubs.clear()
        for task in self._runs.values():
            task.cancel()
        self._runs.clear()
        for task in list(self._later):
            task.cancel()
        self._tokens.clear()

    async def async_stop(self) -> None:
        self._end_grace()
        self.started = False
        for unsub in self._unsubs:
            unsub()
        self._unsubs.clear()
        for task in list(self._later):
            task.cancel()
        self._later_for.clear()
        for task in list(self._runs.values()):
            task.cancel()
        if self._runs:
            await asyncio.gather(*self._runs.values(), return_exceptions=True)
        self._runs.clear()
        self._tokens.clear()
        await self._store.async_save(self._data())

    def _data(self) -> dict[str, Any]:
        """
        Was in die Ablage kommt. Die Prüfzeit einer laufenden Prüfung steht dort noch als offen: beim Beenden wartet Home Assistant nicht auf den
        Abbruch der Prüfung, und nach einem Stromausfall schreibt niemand mehr. Beides soll sie nicht als erledigt hinterlassen (Review LOG-10).
        """
        return {"groups": {s: {**g, "done_slot": self._slot_before[s]} if s in self._slot_before else g for s, g in self.groups.items()}}

    @callback
    def _save(self) -> None:
        if self._discarded:
            return
        self._store.async_delay_save(self._data, 5)

    # ----- Gruppen und Einstellungen -----

    def known_groups(self) -> dict[str, dict[str, Any]]:
        """Alle Gruppen, die es gibt (eigene und die von Home Assistant): Dienst -> Name und Mitglieder (verschachtelte aufgelöst, jedes Gerät einmal)."""
        found: dict[str, dict[str, Any]] = {}
        own = self.hass.data.get(DATA_RECIPIENT_GROUPS)
        ha = {g["service"]: g for g in ha_groups(self.hass)}
        for group in own.groups if own is not None else []:
            found[f"notify.{service_of(group['name'])}"] = {"name": group["name"], "members": list(group["members"]), "own": True}
        for service, group in ha.items():
            found.setdefault(service, {"name": group["name"], "members": list(group["members"]), "own": False})
        for entry in found.values():
            entry["members"] = self._flatten(entry["members"], ha)
        return found

    @staticmethod
    def _flatten(members: list[str], ha: dict[str, Any]) -> list[str]:
        out: list[str] = []
        seen: set[str] = set()
        todo = list(members)
        while todo:
            member = todo.pop(0)
            if member in seen:
                continue
            seen.add(member)
            if member in ha:  # eine Gruppe von Home Assistant in einer Gruppe: aufgelöst, eine Schleife endet an `seen`
                todo = list(ha[member]["members"]) + todo
            else:
                out.append(member)
        return out

    def _members_now(self, service: str) -> list[str] | None:
        """Die heutigen Geräte einer Gruppe; None, wenn es die Gruppe gerade nicht gibt. Nur diese eine: `status` fragt je Gruppe bei jedem Abruf des Panels."""
        own = self.hass.data.get(DATA_RECIPIENT_GROUPS)
        ha = {g["service"]: g for g in ha_groups(self.hass)}
        group = next((g for g in (own.groups if own is not None else []) if f"notify.{service_of(g['name'])}" == service), ha.get(service))
        return None if group is None else self._flatten(list(group["members"]), ha)

    @callback
    def _drop_removed(self, service: str) -> bool:
        """
        Geräte, die nicht mehr in der Gruppe sind, samt ihrem Protokoll vergessen (Review ALT-01). Sie zählen schon vorher nicht mehr (`status`,
        `problems`); gelöscht wird nur, wenn die Mitglieder sicher bekannt sind: beim Start und beim Neuladen der YAML-Gruppen fehlt eine Gruppe kurz,
        auch als Mitglied einer anderen, und ihre Handys sähen aus wie entfernt.
        """
        group, members = self.groups.get(service), None
        if group is None or not group["members"] or (members := self._members_now(service)) is None:
            return False
        if any(not m.startswith(COMPANION) and not self.hass.services.has_service("notify", m.partition(".")[2]) for m in members):
            return False
        gone = [m for m in group["members"] if m not in members]
        for member in gone:
            del group["members"][member]
            self.log.forget(group=service, member=member)
        if gone:
            self._save()
        return bool(gone)

    @callback
    def async_members_changed(self, service: str) -> None:
        """Die Mitglieder einer Gruppe wurden geändert: entfernte Geräte nehmen Stand und Protokoll mit, der Selbsttest liest den neuen Stand. Nie ein Fehler."""
        try:
            self._drop_removed(service)
        except Exception:  # noqa: BLE001 - das Speichern der Gruppe hängt nie daran
            _LOGGER.exception("The delivery check could not forget a removed device")
        self._changed()

    def config(self, service: str) -> dict[str, Any]:
        return valid_delivery_config(self.settings.delivery.get(service))

    async def async_set_config(self, service: str, value: Any) -> dict[str, Any]:
        """
        Einstellungen einer Gruppe speichern. Beim Einschalten und bei jeder Änderung des Zeitplans beginnt er jetzt: nie eine Prüfung für eine
        Zeit davor. Bis 2.17.x galt das nur beim Einschalten: eine neue Prüfzeit vor dem letzten Lauf machte die Gruppe sofort "überfällig" oder
        startete eine Prüfung (Review 2026-12-14, SVC-5). Stufen, Frist und Wiederholung lassen den Zeitplan, wie er ist.
        """
        cfg = valid_delivery_config(value)
        was = self.config(service)
        await self.settings.async_set_delivery({**self.settings.delivery, service: cfg})
        group = self.groups.setdefault(service, _empty_group())
        moved = any(cfg[key] != was[key] for key in SCHEDULE_KEYS)
        if cfg["enabled"] and (not was["enabled"] or moved):
            group["armed_from"] = dt_util.utcnow().isoformat()
        if not cfg["enabled"]:
            self.async_stop_run(service)
        self._save()
        return cfg

    async def async_forget(self, service: str) -> None:
        """Eine entfernte Gruppe: Einstellungen, Stand und Protokoll weg."""
        self.async_stop_run(service)
        self.groups.pop(service, None)
        self.log.forget(group=service)
        if service in self.settings.delivery:
            await self.settings.async_set_delivery({k: v for k, v in self.settings.delivery.items() if k != service})
        self._save()

    # ----- Anzeige -----

    def status(self, service: str) -> dict[str, Any]:
        cfg = self.config(service)
        group = self.groups.get(service) or _empty_group()
        members = {m: dict(s) for m, s in group["members"].items()}
        running = service in self._runs
        for member in self._pending.get(service, ()):
            members[member] = {**members.get(member, {}), "state": "pending"}
        if members and (current := self._members_now(service)) is not None:
            members = {m: s for m, s in members.items() if m in current}  # ein entferntes Gerät zählt sofort nicht mehr (Review ALT-01)
        tz = dt_util.get_default_time_zone()
        upcoming = next_run(cfg, dt_util.now(), tz)
        counts = {name: sum(1 for s in members.values() if s.get("state") == name) for name in STATES}
        return {"config": cfg, "running": running, "next_run": upcoming.isoformat() if upcoming else None, "last_run": group["last_run"], "members": members, "counts": counts}

    def problems(self) -> list[dict[str, Any]]:
        """Ausgefallene Geräte der eingeschalteten Gruppen (für den Selbsttest): nur gelesen, nie ein Aufruf."""
        found = []
        names = self.known_groups()
        for service, group in self.groups.items():
            if not self.config(service)["enabled"] or service not in names:
                continue
            for member, state in group["members"].items():
                if state.get("state") == "failed" and member in names[service]["members"]:
                    found.append({"group": service, "name": names[service]["name"], "own": names[service]["own"], "member": member, "since": state.get("since")})
        return found

    def overdue(self, now: Any = None) -> list[dict[str, Any]]:
        """Eingeschaltete Gruppen, deren letzte Prüfzeit zu lange zurückliegt, ohne dass sie lief (Home Assistant war lange aus, Prüfung hing)."""
        now = now or dt_util.utcnow()
        tz = dt_util.get_default_time_zone()
        found = []
        names = self.known_groups()
        for service, name in names.items():
            cfg = self.config(service)
            group = self.groups.get(service)
            if not cfg["enabled"] or group is None or service in self._runs or cfg["rhythm"] == "interval":
                continue  # ein eigener Abstand holt nichts nach: er hat nie eine "überfällige" Prüfung
            armed = _parse(group.get("armed_from"))
            done = _parse(group.get("done_slot"))
            if armed is None:
                continue
            lower = max(x for x in (armed, done) if x is not None)
            # eine Prüfzeit nach dem Einschalten, die länger als die Toleranz her ist und nie bearbeitet wurde
            if slots(cfg, lower, now - timedelta(seconds=DELIVERY_MAX_LATE), tz):
                found.append({"group": service, "name": name["name"], "own": name["own"]})
        return found

    # ----- Zeitplan -----

    @callback
    def _tick(self, _now: Any = None) -> None:
        try:
            now = dt_util.utcnow()
            tz = dt_util.get_default_time_zone()
            for service in list(self.settings.delivery):
                cfg = self.config(service)
                group = self.groups.setdefault(service, _empty_group())
                if service in self._runs or not cfg["enabled"]:
                    continue
                if self._drop_removed(service):
                    self._changed()  # eine Gruppe aus der YAML von Home Assistant meldet ihre Änderung nicht: hier fällt sie auf
                if _parse(group.get("armed_from")) is None:
                    # Eingeschaltet, aber ohne Beginn (Review LOG-20): ein Backup bringt nur die Einstellung zurück. Ohne Beginn wäre nie eine Zeit
                    # fällig und nie eine überfällig; er gilt ab jetzt, wie beim Einschalten: nie eine Prüfung für eine Zeit davor
                    group["armed_from"] = now.isoformat()
                    self._save()
                slot = due_slot(cfg, group, now, tz)
                if slot is not None:
                    self._slot_before[service] = group["done_slot"]
                    group["done_slot"] = slot.isoformat()  # sofort: nie zweimal für dieselbe Zeit
                    self._save()
                    self._start(service, "cycle", None)
        except Exception:  # noqa: BLE001 - der Zeitplan hält nie etwas auf
            _LOGGER.exception("The delivery check could not look at its schedule")

    @callback
    def async_run(self, service: str, member: str | None = None) -> str | None:
        """Eine Prüfung jetzt starten (Testknopf). None bei Erfolg, sonst der Grund: unknown, off, running."""
        if service not in self.known_groups():
            return "unknown"
        if not self.config(service)["enabled"]:
            return "off"
        if service in self._runs:
            return "running"
        self._start(service, "test", member)
        return None

    @callback
    def async_stop_run(self, service: str) -> None:
        """Die laufende Prüfung einer Gruppe beenden (Stopp-Knopf, Ausschalten, Entfernen der Gruppe): sie zählt als erledigt."""
        if (task := self._runs.get(service)) is not None:
            self._stopped.add(service)
            task.cancel()

    def _start(self, service: str, by: str, only: str | None) -> None:
        self._stopped.discard(service)
        task = self.hass.async_create_background_task(self._run(service, by, only), f"alarmageddon delivery check {service}")
        self._runs[service] = task
        task.add_done_callback(lambda _t, s=service: self._runs.pop(s, None) if self._runs.get(s) is _t else None)

    async def _run(self, service: str, by: str, only: str | None) -> None:
        cfg = self.config(service)
        group = self.groups.setdefault(service, _empty_group())
        known = self.known_groups().get(service)
        if known is None:
            self._slot_before.pop(service, None)
            return
        members = [m for m in known["members"] if only is None or m == only]
        self._pending[service] = {m for m in members if m.startswith(COMPANION)}

        async def one(member: str) -> None:
            # Alle Geräte zugleich: die Frist gilt für jedes ab demselben Beginn; begrenzt ist nur das Senden (`_notify`)
            try:
                await self._check_member(service, member, cfg, by)
            except asyncio.CancelledError:
                raise
            except Exception as err:  # noqa: BLE001 - ein Gerät hält nie die übrigen auf
                _LOGGER.warning("Delivery check of a device failed (%s)", type(err).__name__)
            finally:
                self._pending.get(service, set()).discard(member)

        try:
            await asyncio.gather(*(one(m) for m in members))
        except asyncio.CancelledError:
            if service in self._stopped:
                self._ended(service, group, only)
            else:
                # Abgebrochen, aber nicht mit dem Stopp-Knopf (Anlage entladen, Home Assistant startet neu): nie als erledigt zählen (Review LOG-10).
                # Die Prüfzeit ist wieder offen: innert DELIVERY_MAX_LATE holt der Zeitplan sie nach, später heisst sie "überfällig"
                self._pending.pop(service, None)
                if service in self._slot_before:
                    group["done_slot"] = self._slot_before.pop(service)
                self._save()
            raise
        self._ended(service, group, only)

    @callback
    def _ended(self, service: str, group: dict[str, Any], only: str | None) -> None:
        """Eine Prüfung ist zu Ende (oder mit dem Stopp-Knopf beendet)."""
        self._pending.pop(service, None)
        self._slot_before.pop(service, None)
        group["last_run"] = dt_util.utcnow().isoformat()
        # Die Zeiten, die während der Prüfung verstrichen, gelten als bearbeitet: nie eine Prüfung gleich hinter der anderen. Seit 1.189.0 bei jedem Rhythmus (vorher nur beim
        # eigenen Abstand): mit einer Frist länger als der Abstand (bis 365 Tage) meldete der Selbsttest nach einer langen Prüfung sonst die übersprungenen Zeiten als überfällig
        # Der Test nur eines Geräts prüft die übrigen nicht: er bearbeitet nie eine Prüfzeit der Gruppe (2.18.2, Entscheid des Nutzers 2026-12-15, Review
        # SVC-6). Lief er über eine Prüfzeit, holt der Zeitplan die Prüfung der ganzen Gruppe danach nach (höchstens DELIVERY_MAX_LATE später)
        if only is None:
            group["done_slot"] = group["last_run"]
        self._drop_removed(service)  # auch, wer während der Prüfung aus der Gruppe genommen wurde
        self._save()
        self._changed()

    @callback
    def _changed(self) -> None:
        """Der Selbsttest liest den neuen Stand (er prüft sofort, ohne einen Dienst aufzurufen). Ein Fehler hier bleibt hier."""
        try:
            from .selftest import async_changed  # noqa: PLC0415

            async_changed(self.hass)
        except Exception:  # noqa: BLE001
            _LOGGER.exception("The delivery check could not tell the self-test")

    # ----- Ein Gerät prüfen -----

    def _device_entities(self, member: str) -> set[str]:
        """Entitäten des Geräts, deren Änderung "das Handy hat sich gemeldet" heisst: Standort und "Last Update Trigger"."""
        suffix = member.removeprefix(COMPANION)
        registry = er.async_get(self.hass)
        found: set[str] = set()
        for entry in self.hass.config_entries.async_entries("mobile_app"):
            if slugify(str(entry.data.get("device_name", ""))) != suffix:
                continue
            for item in er.async_entries_for_config_entry(registry, entry.entry_id):
                if item.domain == "device_tracker" or item.entity_id.endswith("last_update_trigger"):
                    found.add(item.entity_id)
        return found

    def _probe_url(self, token: str) -> str | None:
        try:
            base = get_url(self.hass, allow_internal=False, prefer_external=True)
        except NoURLAvailableError:
            return None
        return base.rstrip("/") + PROBE_URL.format(token=token)

    async def _notify(self, member: str, payload: dict[str, Any], sending: Callable[[float], None] | None = None) -> bool:
        """
        Eine Meldung senden, höchstens MAX_PARALLEL zugleich. `sending` erfährt, wann die Meldung wirklich hinausgeht (der Platz ist da, der Aufruf
        beginnt) und wie lange sie anstand: bei vielen Handys und einem hängenden Dienst kann das Warten auf einen Platz dauern (jeder Platz bis
        SEND_TIMEOUT belegt), und diese Zeit darf nie gegen das Gerät zählen. Ohne Dienst geht nichts hinaus und `sending` hört nichts.
        """
        domain, _, name = member.partition(".")
        if not self.hass.services.has_service(domain, name):
            return False
        if self._send_slots is None:
            self._send_slots = asyncio.Semaphore(MAX_PARALLEL)
        loop = asyncio.get_running_loop()
        queued = loop.time()
        try:
            async with self._send_slots:
                if sending is not None:
                    sending(loop.time() - queued)
                await asyncio.wait_for(self.hass.services.async_call(domain, name, payload, blocking=True), SEND_TIMEOUT)
            return True
        except asyncio.CancelledError:
            raise
        except Exception as err:  # noqa: BLE001 - nie der Inhalt der Meldung ins Log
            _LOGGER.warning("Delivery check: a notification failed (%s)", type(err).__name__)
            return False

    async def _check_member(self, service: str, member: str, cfg: dict[str, Any], by: str) -> None:
        group = self.groups.setdefault(service, _empty_group())
        loop = asyncio.get_running_loop()
        started = loop.time()
        now = time.time()
        if not member.startswith(COMPANION):
            group["members"][member] = {"state": "na", "since": dt_util.utcnow().isoformat()}
            self.log.record(service, member, "na", 0, by, now)
            return
        fail_after = fail_after_seconds(cfg)
        queued = 0.0  # so lange standen die Meldungen dieses Geräts bisher an, bevor ein Platz zum Senden frei war (`_notify`)
        stages = cfg["stages"]
        confirmed = asyncio.Event()
        how: dict[str, Any] = {"stage": None, "at": None}
        sent: dict[int, float] = {}
        tried: list[int] = []
        token = secrets.token_urlsafe(16)
        action = f"ALARMAGEDDON_RECEIVED_{secrets.token_hex(6)}"
        # Der Tag ist je Gruppe und Gerät fest (Meldung des Nutzers 2026-11-30): die Meldungen der nächsten Prüfung und der Hinweis am Ende ersetzen so die vorigen, statt sich zu sammeln.
        # Ein Hash, nie der Name des Geräts oder der Gruppe.
        tag = "alarmageddon-delivery-" + hashlib.sha256(f"{service}|{member}".encode()).hexdigest()[:10]
        self._stop_later(f"{service}|{member}")  # das späte Abräumen der vorigen Prüfung würde sonst die neuen Meldungen mit demselben Tag entfernen
        entities = self._device_entities(member)

        def confirm(stage: int) -> None:
            if not confirmed.is_set():
                how["stage"], how["at"] = stage, loop.time()
                confirmed.set()

        @callback
        def on_state(event: Event) -> None:
            if event.data.get("entity_id") in entities and 1 in sent:
                confirm(1)

        @callback
        def on_action(event: Event) -> None:
            data = event.data if isinstance(event.data, dict) else {}
            if action in (data.get("actionName"), data.get("action"), data.get("actionID")):
                confirm(3)

        self._tokens[token] = {"confirm": lambda: confirm(2), "sent": sent}
        unsubs: list[Any] = []
        if entities:
            # Nur die Entitäten dieses Geräts, nie jede Änderung im Haus während der ganzen Frist; ohne Entität gibt es Stufe 1 nicht und keinen Zuhörer
            unsubs.append(async_track_state_change_event(self.hass, sorted(entities), on_state))
            # "state_reported" verlangt in Home Assistant einen Filter (sonst ein Fehler): nur die Entitäten dieses Geräts
            unsubs.append(self.hass.bus.async_listen(EVENT_STATE_REPORTED, on_state, event_filter=callback(lambda data: data.get("entity_id") in entities)))
        unsubs.extend(self.hass.bus.async_listen(name, on_action) for name in ACTION_EVENTS)

        def mark(stage: int) -> None:
            if stage not in tried:
                tried.append(stage)

        def left() -> float:
            """
            Restzeit bis zur Frist. Sie zählt ab Prüfbeginn, die Zeit in der Schlange vor dem Senden zählt nicht (1.141.1, Code-Review): bis dahin
            frass sie die Frist, und bei vielen Handys und einem hängenden Dienst galt ein Gerät als ausgefallen, das nach seiner Meldung geantwortet
            hätte. Frist und Runden verschieben sich um diese Zeit, die eingestellten Wartezeiten bleiben ganz.
            """
            return started + queued + fail_after - loop.time()

        def sending(stage: int) -> Callable[[float], None]:
            def at(waited: float) -> None:
                nonlocal queued
                queued += waited
                # Erst jetzt gilt die Stufe als gesendet: eine Änderung des Standorts oder ein Bild davor ist keine Antwort, und die Antwortzeit
                # zählt ab dem Senden (vorher ab dem Anstehen)
                sent[stage] = loop.time()

            return at

        async def wait(seconds: float) -> bool:
            if confirmed.is_set():
                return True
            seconds = max(0.0, min(seconds, left()))
            try:
                await asyncio.wait_for(confirmed.wait(), seconds)
            except TimeoutError:
                return False
            return True

        waits = WAITS if WAITS is not None else stage_waits(cfg)

        async def repeating(stage: int, payload: dict[str, Any]) -> None:
            """
            Eine leise Stufe senden und auf eine Antwort warten. Im Expertenmodus lässt sie sich während ihrer Wartezeit in festem Abstand erneut senden (2.14.0 Stufe 1,
            2.15.0 Stufe 2, Wünsche des Nutzers 2026-12-13/14): die k-te Sendung geht k Abstände nach der ersten (nie verschoben), keine mehr ab dem Ende des Fensters.
            Das Fenster endet mit der nächsten Stufe; ist die Stufe die letzte, mit dem Neubeginn der Runde oder ohne Neubeginn mit der Frist (`again_window`).
            """
            again = stage_again(cfg, stage)
            begin = loop.time()
            last = stage == stages[-1] and retry_interval(cfg) is None
            end = begin + (left() if last else waits[stage - 1])
            sends = 0
            while True:
                await self._notify(member, payload, sending(stage))
                if again is None:
                    await wait(waits[stage - 1])
                    return
                sends += 1
                nxt = begin + again * sends
                if nxt >= end:
                    await wait(end - loop.time())
                    return
                if await wait(nxt - loop.time()) or left() <= 0:
                    return

        async def stage_one() -> None:
            if not entities:
                return  # ohne Standort-Entität lässt sich die Antwort nicht erkennen: diese Stufe entfällt
            mark(1)
            await repeating(1, {"message": "request_location_update"})

        async def stage_two() -> None:
            url = self._probe_url(token)
            if url is None:
                return  # keine von aussen erreichbare Adresse: diese Stufe entfällt
            mark(2)
            payload = {
                "title": _text(self.hass, "delivery_probe_title"),
                "message": _text(self.hass, "delivery_probe_body"),
                "data": {"image": url, "tag": tag + "-image", "subtitle": SUBTITLE, "icon_url": ICON_URL_PATH, "push": {"interruption-level": "passive"}},
            }
            # Erneut gesendet ersetzt die Meldung die vorige (derselbe Tag): es bleibt immer nur eine im Mitteilungszentrum
            await repeating(2, payload)

        async def stage_three() -> None:
            mark(3)
            payload = {
                "title": _text(self.hass, "delivery_action_title"),
                "message": _text(self.hass, "delivery_action_body"),
                "data": {"tag": tag + "-action", "subtitle": SUBTITLE, "icon_url": ICON_URL_PATH, "actions": [{"action": action, "title": _text(self.hass, "delivery_action_button")}]},
            }
            await self._notify(member, payload, sending(3))
            await wait(waits[2])

        runners = {1: stage_one, 2: stage_two, 3: stage_three}
        try:
            for stage in stages:
                if confirmed.is_set() or left() <= 0:
                    break
                await runners[stage]()
            quiet = [s for s in stages if s < 3]
            interval = retry_interval(cfg)  # None: keine Wiederholung (Schalter aus), nur die Frist läuft ab
            repeats, done = repeat_count(cfg), 0
            while not confirmed.is_set() and left() > 0:
                # Die Wiederholungen verteilen sich gleichmässig über die Frist: Runde k beginnt nach k Abständen (nie nach dem Ende der vorigen Runde, sonst verschöbe sich
                # alles um die Wartezeiten). Die leisen Stufen werden wiederholt (nie die Push-Aktion mit Ton), höchstens `repeats` Mal; danach läuft nur noch die Frist ab.
                # Die Zeit in der Schlange vor dem Senden verschiebt die Runden wie die Frist (`left`).
                if interval is None or not quiet or done >= repeats:
                    await wait(left())
                    break
                if await wait(max(0.0, started + queued + interval * (done + 1) - loop.time())) or left() <= 0:
                    break
                for stage in quiet:
                    if confirmed.is_set() or left() <= 0:
                        break
                    await runners[stage]()
                done += 1
        finally:
            for unsub in unsubs:
                unsub()
            self._tokens.pop(token, None)
        stamp = dt_util.utcnow().isoformat()
        if confirmed.is_set():
            stage = int(how["stage"])
            secs = max(0.0, how["at"] - sent.get(stage, started))
            group["members"][member] = {"state": "ok", "since": stamp, "last_ok": stamp, "stage": stage}
            self.log.record(service, member, "ok", stage, by, now, secs, tried)
            await self._finish_messages(member, tag, tried, f"{service}|{member}")
        else:
            previous = group["members"].get(member, {})
            failed = {"state": "failed", "since": previous.get("since") if previous.get("state") == "failed" else stamp}
            if previous.get("last_ok"):
                failed["last_ok"] = previous["last_ok"]
            group["members"][member] = failed
            self.log.record(service, member, "failed", 0, by, now, None, tried)
            await self._finish_messages(member, tag, tried, f"{service}|{member}")
        self._save()

    async def _finish_messages(self, member: str, tag: str, tried: Any, key: str) -> None:
        """
        Die Meldungen von Stufe 2 und 3 am Ende der Prüfung loswerden (Wunsch des Nutzers 2026-11-30): iOS führt den Befehl "clear_notification" nur mit Hintergrundzeit aus
        und lässt die Meldung oft stehen. Darum zuerst eine leise Meldung unter demselben Tag, die die erste ersetzt (das tut jede sichtbare Meldung zuverlässig; es bleibt
        höchstens eine je Gerät, ohne Bild und ohne Knopf), danach das Abräumen wie bisher (sofort und später noch zweimal): klappt es, ist auch sie weg. Nie etwas, das die Prüfung aufhält.
        """
        tags = [t for stage, t in ((2, tag + "-image"), (3, tag + "-action")) if stage in tried]
        for one in tags:
            payload = {
                "title": _text(self.hass, "delivery_done_title"),
                "message": _text(self.hass, "delivery_done_body"),
                "data": {"tag": one, "subtitle": SUBTITLE, "icon_url": ICON_URL_PATH, "push": {"interruption-level": "passive"}},
            }
            await self._notify(member, payload)
        for one in tags:
            await self._notify(member, {"message": "clear_notification", "data": {"tag": one}})
        if tags:
            self._clear_later(member, tags, key)

    @callback
    def _stop_later(self, key: str) -> None:
        """Das spätere Abräumen einer früheren Prüfung dieses Geräts beenden (eine neue Prüfung nutzt dieselben Tags)."""
        task = self._later_for.pop(key, None)
        if task is not None:
            task.cancel()

    @callback
    def _clear_later(self, member: str, tags: list[str], key: str) -> None:
        """Das Abräumen nach `CLEAR_AGAIN` wiederholen; eine Hintergrundaufgabe, die nie etwas aufhält und mit dem Beenden der Prüfung endet."""

        async def again() -> None:
            for delay in CLEAR_AGAIN:
                await asyncio.sleep(delay)
                for one in tags:
                    await self._notify(member, {"message": "clear_notification", "data": {"tag": one}})

        task = self.hass.async_create_background_task(again(), "alarmageddon delivery clear again")
        self._later.add(task)
        task.add_done_callback(self._later.discard)
        self._stop_later(key)
        self._later_for[key] = task

    # ----- Bestätigung durch das Bild -----

    @callback
    def hit(self, token: str) -> bool:
        """Das Handy hat das Bild geladen: das Gerät dieses Codes ist erreicht. Ein unbekannter Code ändert nichts."""
        ctx = self._tokens.get(token)
        if ctx is None or 2 not in ctx["sent"]:
            return False
        ctx["confirm"]()
        return True


def _parse(value: Any) -> Any:
    from .delivery_schedule import _iso  # noqa: PLC0415

    return _iso(value)


class DeliveryProbeView(HomeAssistantView):
    """
    Das Bild der Stufe 2. Ohne Anmeldung erreichbar (das Handy lädt es ohne Zugangsdaten), darum ein Code je Prüfung und Gerät, nicht erratbar, nur während der Prüfung gültig.
    Liefert immer ein echtes Bild (sonst zeigt das Handy "Failed to load attachment"), auch bei einem unbekannten Code: kein Hinweis, ob ein Code galt.
    """

    url = PROBE_URL
    name = "api:alarmageddon:probe"
    requires_auth = False

    def __init__(self, png: bytes) -> None:
        self._png = png

    async def get(self, request: web.Request, token: str) -> web.Response:
        hass: HomeAssistant = request.app[KEY_HASS]
        if (check := hass.data.get(DATA_DELIVERY)) is not None:
            check.hit(token)
        return web.Response(body=self._png, content_type="image/png", headers={"Cache-Control": "no-store"})


async def async_get_delivery(hass: HomeAssistant, settings: Any) -> DeliveryCheck:
    """Die eine Instanz (beim Start laden alle Anlagen zugleich: mit Sperre)."""
    if (check := hass.data.get(DATA_DELIVERY)) is not None:
        return check
    async with hass.data.setdefault(f"{DATA_DELIVERY}_lock", asyncio.Lock()):
        if (check := hass.data.get(DATA_DELIVERY)) is None:
            check = DeliveryCheck(hass, settings)
            await check.async_load()
            hass.data[DATA_DELIVERY] = check
            if not hass.data.get(f"{DATA_DELIVERY}_view"):
                png = await hass.async_add_executor_job(Path(__file__).with_name("probe.png").read_bytes)
                hass.http.register_view(DeliveryProbeView(png))
                hass.data[f"{DATA_DELIVERY}_view"] = True
    return check


async def async_stop_delivery(hass: HomeAssistant, unloading: ConfigEntry | None = None) -> None:
    """
    Die Empfangsprüfung beenden. `unloading`: die letzte aktive Anlage entlädt; beim Neuladen läuft eine laufende Prüfung weiter (`async_pause`). Beim
    Deaktivieren steht der Grund schon jetzt in der Anlage, dann endet alles sofort.
    """
    if unloading is not None and unloading.disabled_by is None and (check := hass.data.get(DATA_DELIVERY)) is not None and check.async_pause():
        return
    if (check := hass.data.pop(DATA_DELIVERY, None)) is not None:
        await check.async_stop()
