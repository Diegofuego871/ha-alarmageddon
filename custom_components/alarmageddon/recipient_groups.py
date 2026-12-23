"""
Empfängergruppen (1.100.0, Wunsch des Nutzers 2026-11-29): mehrere Benachrichtigungsdienste (zum Beispiel die Handys einer Familie) unter einem Namen.

Eine Gruppe ist ein eigener Dienst `notify.<name>`, der an alle Mitglieder weitergibt. Er steht in ganz Home Assistant bereit (auch für Automationen)
und erscheint in Alarmageddon als Empfänger wie jeder andere Benachrichtigungsdienst. Warum nicht die Gruppen aus der Oberfläche von Home Assistant:
sie bestehen aus Benachrichtigungs-Entitäten, die Companion App bietet aber nur den älteren Dienst `notify.mobile_app_*`.

Sicherheitsregeln (Alarmanlage):
- Ein Mitglied, das fehlt, scheitert oder hängt, hält die übrigen nie auf: jedes Mitglied wird einzeln und höchstens `GROUP_SEND_TIMEOUT` Sekunden lang
  aufgerufen, ein Fehler steht (ohne Inhalt der Meldung) im Log.
- Alles, was ein Aufrufer mitgibt (Titel, Nachricht, `data` für kritische Meldungen und Aktionen), geht unverändert weiter.
- Nie eine Schleife: eine Gruppe in einer Gruppe wird abgelehnt, und ein Aufruf, der über andere Dienste zur selben Gruppe zurückkommt, bricht ab.
- Nie ein fremder Dienst überschrieben: ein Name, den es als Dienst schon gibt, wird abgelehnt; erscheint er erst nach dem Speichern, bleibt die Gruppe
  unangemeldet (Log), bis der Name frei ist.
"""

from __future__ import annotations

import asyncio
from contextvars import ContextVar
import logging
from typing import Any

import voluptuous as vol

from homeassistant.core import HomeAssistant, ServiceCall, callback
from homeassistant.helpers import config_validation as cv
from homeassistant.util import slugify

from .const import DATA_RECIPIENT_GROUPS, RECIPIENT_GROUP_NAME_MAX, GROUP_SEND_TIMEOUT, MAX_GROUP_MEMBERS, MAX_RECIPIENT_GROUPS

_LOGGER = logging.getLogger(__name__)

NOTIFY = "notify"
# Dienste, die kein Empfänger sind
RESERVED = frozenset({"notify", "send_message", "persistent_notification"})
# Gruppen, durch die der aktuelle Aufruf schon läuft (Schutz vor Schleifen über fremde Dienste)
_STACK: ContextVar[tuple[str, ...]] = ContextVar("alarmageddon_group_stack", default=())

SERVICE_SCHEMA = vol.Schema(
    {vol.Required("message"): cv.string, vol.Optional("title"): cv.string, vol.Optional("data"): dict},
    extra=vol.ALLOW_EXTRA,
)


def service_of(name: str) -> str:
    """Name des Dienstes (ohne "notify.") zu einem Gruppennamen."""
    # Ohne ein Zeichen, das Buchstabe oder Ziffer ist, gibt slugify "unknown" zurück: das wäre ein Dienstname, den der Nutzer nie gewählt hat
    return slugify(name) if any(c.isalnum() for c in name) else ""


def _member(value: Any) -> str | None:
    """Ein Mitglied als "notify.<dienst>" oder None, wenn es keines sein kann."""
    if not isinstance(value, str) or not value.startswith(f"{NOTIFY}."):
        return None
    name = value[len(NOTIFY) + 1:]
    return value if name and name == slugify(name) and name not in RESERVED else None


def valid_recipient_groups(value: Any) -> list[dict[str, Any]]:
    """
    Gespeicherte Gruppen prüfen (Laden, Backup, Zurückholen): beschädigte Einträge fallen weg, nie ein Fehler. Kennung und Name sind Text, der Name
    höchstens `RECIPIENT_GROUP_NAME_MAX` lang und als Dienstname eindeutig, Mitglieder sind "notify.<dienst>" ohne Doppelte, nicht die Gruppe selbst.
    """
    if not isinstance(value, list):
        return []
    out: list[dict[str, Any]] = []
    ids: set[str] = set()
    services: set[str] = set()
    for item in value:
        if len(out) >= MAX_RECIPIENT_GROUPS or not isinstance(item, dict):
            continue
        gid, name = item.get("id"), item.get("name")
        if not isinstance(gid, str) or not gid or gid in ids or not isinstance(name, str):
            continue
        name = " ".join(name.split())[:RECIPIENT_GROUP_NAME_MAX].strip()
        service = service_of(name)
        if not name or not service or service in RESERVED or service in services:
            continue
        members: list[str] = []
        for raw in item.get("members") if isinstance(item.get("members"), list) else []:
            if (m := _member(raw)) and m != f"{NOTIFY}.{service}" and m not in members and len(members) < MAX_GROUP_MEMBERS:
                members.append(m)
        ids.add(gid)
        services.add(service)
        out.append({"id": gid, "name": name, "members": members})
    return out


def notify_services(hass: HomeAssistant) -> set[str]:
    return set(hass.services.async_services().get(NOTIFY, {}))


def ha_groups(hass: HomeAssistant) -> list[dict[str, Any]]:
    """
    Gruppen, die Home Assistant selbst mitbringt (Benachrichtigungsart "group" aus der Konfiguration), nur zum Anzeigen. Interne Schnittstelle von
    Home Assistant: mit `try` gelesen, fehlt oder ändert sich etwas, bleibt die Liste leer (nie ein Fehler in der Übersicht).
    """
    try:
        from homeassistant.components.notify import legacy

        found = []
        for platform in (getattr(legacy, "NOTIFY_SERVICES", None) and hass.data.get(legacy.NOTIFY_SERVICES, {}).get("group")) or []:
            name = getattr(platform, "_service_name", None)
            if not isinstance(name, str) or not name:
                continue
            members = [f"{NOTIFY}.{e['action']}" for e in getattr(platform, "entities", []) if isinstance(e, dict) and isinstance(e.get("action"), str)]
            found.append({"name": name, "service": f"{NOTIFY}.{name}", "members": members})
        return sorted(found, key=lambda g: g["name"])
    except Exception:  # noqa: BLE001 - nur Anzeige
        return []


class RecipientGroups:
    """Meldet die Dienste der Gruppen an und hält sie aktuell."""

    def __init__(self, hass: HomeAssistant, settings: Any) -> None:
        self.hass = hass
        self.settings = settings
        self._registered: dict[str, str] = {}  # Kennung der Gruppe -> Name des Dienstes
        self._handlers: dict[str, Any] = {}  # Kennung der Gruppe -> angemeldete Funktion (erkennt, ob der Dienst noch der eigene ist)

    @property
    def groups(self) -> list[dict[str, Any]]:
        return self.settings.recipient_groups

    @property
    def own_services(self) -> set[str]:
        """Dienste, die Gruppen von Alarmageddon sind (angemeldet oder gespeichert)."""
        return {service_of(g["name"]) for g in self.groups}

    def is_registered(self, group_id: str) -> bool:
        """Ist der Dienst dieser Gruppe angemeldet? (Für die Liste im Panel; Review 2026-12-14, WS-10: dort las man bis 2.17.2 `_registered`.)"""
        return group_id in self._registered

    @property
    def registered_members(self) -> dict[str, list[str]]:
        """
        Angemeldete Gruppen von Alarmageddon: Dienst (ohne "notify.") -> Dienste der Mitglieder (ohne "notify."). Nur angemeldete: ist der Name von einem
        fremden Dienst belegt, steht hinter `notify.<name>` nicht diese Gruppe. Für die Absenderprüfung der Push-Knöpfe (`notify.recipient_users`).
        """
        out: dict[str, list[str]] = {}
        for group in self.groups:
            service = self._registered.get(group["id"])
            if service and self._is_ours(group["id"], service):
                out[service] = [m[len(NOTIFY) + 1:] for m in group["members"]]
        return out

    @callback
    def _owner(self, gid: str, service: str) -> str:
        """
        Wem gehört `notify.<service>`? "ours": noch die eigene Funktion; "foreign": eine andere Integration hat den Dienst inzwischen überschrieben (er gehört
        ihr, nie abmelden); "missing": es gibt ihn nicht mehr; "unknown": nicht lesbar. Gelesen über `Service.job.target` von Home Assistant (nicht
        zugesichert): mit `try`, im Zweifel nie "ours". Die Fälle getrennt, weil nur der zweite eine andere Integration betrifft (1.141.1: bis dahin
        nannte das Log auch einen fehlenden oder unlesbaren Dienst "gehört einer anderen Integration" und schickte die Fehlersuche in die falsche Richtung).
        """
        try:
            registered = self.hass.services.async_services_for_domain(NOTIFY).get(service)
            if registered is None:
                return "missing"
            return "ours" if registered.job.target is self._handlers.get(gid) else "foreign"
        except Exception:  # noqa: BLE001 - im Zweifel nie einen fremden Dienst abmelden
            return "unknown"

    @callback
    def _is_ours(self, gid: str, service: str) -> bool:
        """Steht hinter `notify.<service>` noch die eigene Funktion?"""
        return self._owner(gid, service) == "ours"

    @callback
    def _remove(self, gid: str, service: str) -> None:
        """Den Dienst einer Gruppe abmelden, nur wenn er noch der eigene ist (sonst bliebe die fremde Integration ohne ihren Dienst)."""
        owner = self._owner(gid, service)
        if owner == "ours":
            self.hass.services.async_remove(NOTIFY, service)
        elif owner == "foreign":
            _LOGGER.warning("Recipient group %s: notify.%s now belongs to another integration and is left as it is", gid, service)
        elif owner == "missing":
            _LOGGER.debug("Recipient group %s: notify.%s is already gone, nothing to remove", gid, service)
        else:
            _LOGGER.warning("Recipient group %s: notify.%s could not be read and is left as it is", gid, service)
        self._registered.pop(gid, None)
        self._handlers.pop(gid, None)

    @callback
    def async_sync(self) -> None:
        """Dienste mit den gespeicherten Gruppen abgleichen: entfernte abmelden, neue anmelden. Ein Fehler hier bricht nie etwas ab."""
        try:
            wanted = {g["id"]: service_of(g["name"]) for g in self.groups}
            for gid, service in list(self._registered.items()):
                if wanted.get(gid) != service:
                    self._remove(gid, service)
            for gid, service in wanted.items():
                if gid in self._registered:
                    continue
                if self.hass.services.has_service(NOTIFY, service):
                    _LOGGER.warning("Recipient group %s is not registered: the service notify.%s already exists", gid, service)
                    continue
                handler = self._handler(gid)
                self.hass.services.async_register(NOTIFY, service, handler, schema=SERVICE_SCHEMA)
                self._registered[gid] = service
                self._handlers[gid] = handler
        except Exception:  # noqa: BLE001 - Gruppen sind Zusatz
            _LOGGER.exception("Could not register the recipient groups")

    @callback
    def async_stop(self) -> None:
        for gid, service in list(self._registered.items()):
            try:
                self._remove(gid, service)
            except Exception:  # noqa: BLE001 - eine Gruppe hält nie das Abmelden der übrigen auf
                _LOGGER.exception("Could not remove a recipient group")
        self._registered.clear()
        self._handlers.clear()

    def _handler(self, gid: str):
        async def send(call: ServiceCall) -> None:
            await self._async_send(gid, call)

        return send

    async def _async_send(self, gid: str, call: ServiceCall) -> None:
        group = next((g for g in self.groups if g["id"] == gid), None)
        if group is None:
            return
        stack = _STACK.get()
        if gid in stack:
            _LOGGER.warning("Recipient group %s calls itself through other services; stopped", group["name"])
            return
        payload = {k: call.data[k] for k in ("message", "title", "data") if k in call.data}
        token = _STACK.set((*stack, gid))
        try:
            mine = {service for service in self._registered.values()}
            tasks = []
            for member in group["members"]:
                service = member[len(NOTIFY) + 1:]
                # Eine Gruppe von Alarmageddon als Mitglied gibt es nicht (Schleife); ein fehlender Dienst wird übersprungen
                if service in mine or not self.hass.services.has_service(NOTIFY, service):
                    _LOGGER.debug("Recipient group %s: %s is not available", group["name"], member)
                    continue
                tasks.append(asyncio.create_task(self._call(group["name"], service, dict(payload))))
            if tasks:
                await asyncio.wait(tasks)
        finally:
            _STACK.reset(token)

    async def _call(self, group: str, service: str, payload: dict[str, Any]) -> None:
        # Selbsttest wie bei einem einzelnen Empfänger (notify._async_call, Review LOG-11): der Dienst der Gruppe endet ohne Fehler, auch wenn niemand
        # die Meldung bekam. Hier importiert: der Selbsttest liest dieses Modul. Beide Aufrufe fangen alles ab und warten nie
        from .selftest import async_note, async_resolve  # noqa: PLC0415

        member = f"{NOTIFY}.{service}"
        try:
            await asyncio.wait_for(self.hass.services.async_call(NOTIFY, service, payload, blocking=True), GROUP_SEND_TIMEOUT)
        except Exception as err:  # noqa: BLE001 - ein Mitglied hält nie die übrigen auf; nie der Inhalt der Meldung ins Log
            _LOGGER.warning("Recipient group %s: notify.%s failed (%s)", group, service, type(err).__name__)
            async_note(self.hass, None, "notify_failed", member, service=member, reason="timeout" if isinstance(err, TimeoutError) else "error")
            return
        async_resolve(self.hass, None, "notify_failed", member)


async def async_get_recipient_groups(hass: HomeAssistant, settings: Any) -> RecipientGroups:
    groups = hass.data.get(DATA_RECIPIENT_GROUPS)
    if groups is None:
        groups = hass.data[DATA_RECIPIENT_GROUPS] = RecipientGroups(hass, settings)
    return groups


@callback
def async_stop_recipient_groups(hass: HomeAssistant) -> None:
    if (groups := hass.data.pop(DATA_RECIPIENT_GROUPS, None)) is not None:
        groups.async_stop()
