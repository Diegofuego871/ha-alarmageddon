"""Die Alarmanlage als alarm_control_panel-Entität (auch für die HomeKit-Bridge)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from homeassistant.components.alarm_control_panel import (
    AlarmControlPanelEntity,
    AlarmControlPanelEntityFeature,
    AlarmControlPanelState,
    CodeFormat,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.restore_state import ExtraStoredData, RestoreEntity

from .const import DATA_SETTINGS, LANGUAGE_AUTO, MODE_AWAY, MODE_HOME, MODE_NIGHT, SIGNAL_LANGUAGE
from .controller import AlarmController
from .entity import AlarmageddonEntity


@dataclass
class AlarmRestoreData(ExtraStoredData):
    data: dict[str, Any]

    def as_dict(self) -> dict[str, Any]:
        return self.data


# Keine Abfrage, Zustand kommt vom Automaten: Aktualisierungen ohne Grenze (Quality Scale "parallel-updates", 1.87.0)
PARALLEL_UPDATES = 0


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback) -> None:
    # Der Dienst "acknowledge" steht seit 1.87.0 in async_setup (__init__.py, Quality Scale "action-setup")
    async_add_entities([AlarmageddonAlarm(entry, entry.runtime_data.controller)])


class AlarmageddonAlarm(AlarmageddonEntity, AlarmControlPanelEntity, RestoreEntity):
    """Ohne eigenen Namen: Die Entität heisst wie das Gerät, also wie die Anlage."""

    _attr_name = None
    _unrecorded_attributes = frozenset({"language"})

    def __init__(self, entry: ConfigEntry, controller: AlarmController) -> None:
        super().__init__(entry, "alarm")
        self._ctl = controller

    # Die Werte hängen von den Optionen ab; die Basisklasse speichert sie sonst einmalig (cached_property).
    @property
    def supported_features(self) -> AlarmControlPanelEntityFeature:
        # Was hier steht, bietet die HomeKit-Bridge in Apple Home an: "Nacht" nur, wenn eingeschaltet.
        # Nur eingeschaltete Modi (seit 0.6.0 alle drei wählbar)
        features = AlarmControlPanelEntityFeature.TRIGGER
        for mode, feature in ((MODE_HOME, AlarmControlPanelEntityFeature.ARM_HOME), (MODE_AWAY, AlarmControlPanelEntityFeature.ARM_AWAY),
                              (MODE_NIGHT, AlarmControlPanelEntityFeature.ARM_NIGHT)):
            if mode in self._ctl.modes:
                features |= feature
        return features

    @property
    def code_format(self) -> CodeFormat | None:
        return CodeFormat.NUMBER if self._ctl.has_code else None

    @property
    def code_arm_required(self) -> bool:
        return self._ctl.code_arm_required

    @property
    def alarm_state(self) -> AlarmControlPanelState | None:
        return self._ctl.state

    @property
    def changed_by(self) -> str | None:
        return self._ctl.changed_by

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        # Für Automationen und die Dashboard-Karte: was ausgelöst hat und was umgangen wird
        settings = self.hass.data.get(DATA_SETTINGS)
        chosen = settings.language if settings is not None else LANGUAGE_AUTO
        return {
            # Im Panel gewählte Sprache (2.42.0): so folgen ihr die Dashboard-Karten auch bei Benutzern ohne Administratorrechte, ohne eigenen Befehl.
            # Folgt sie Home Assistant (Standard), fehlt das Attribut
            **({"language": chosen} if chosen != LANGUAGE_AUTO else {}),
            "arm_mode": self._ctl.mode,
            "triggered_by": self._ctl.triggered_by,
            "bypassed_sensors": sorted(self._ctl.bypassed),
            "deadline": self._ctl.deadline.isoformat() if self._ctl.deadline else None,
            # Seit wann und von wem scharf (bleibt während Eingangsverzögerung und Alarm stehen)
            "armed_at": self._ctl.armed_at.isoformat() if self._ctl.armed_at else None,
            "armed_by": self._ctl.armed_by,
            # Seit wann die Anlage in diesem Zustand ist (übersteht einen Neustart, anders als `last_changed`)
            "state_since": self._ctl.state_since.isoformat() if self._ctl.state_since else None,
            # Fragt das Quittieren nach dem Code? Die Dashboard-Karte zeigt dann ihr Fenster (die Prüfung macht der Dienst)
            "code_ack_required": self._ctl.code_ack_required,
            # Verlangt der Wechsel des Modus im scharfen Zustand den Code (1.88.0)? Die Dashboard-Karte fragt dann vorher
            "code_mode_required": self._ctl.code_mode_required,
        }

    @property
    def extra_restore_state_data(self) -> AlarmRestoreData:
        return AlarmRestoreData(self._ctl.restore_data())

    async def async_added_to_hass(self) -> None:
        await super().async_added_to_hass()
        last = await self.async_get_last_state()
        extra = await self.async_get_last_extra_data()
        # Der eigene, sofort geschriebene Stand geht vor (1.58.0): Home Assistant sichert Entitäten nur alle 15 Minuten und beim sauberen
        # Beenden, nach einem Absturz oder Stromausfall wäre sein Stand veraltet (eben scharf geschaltet: wieder deaktiviert).
        state, data = self._ctl.newer_state(await self._ctl.async_load_state(), last.state if last else None, extra.as_dict() if extra else None)
        self._ctl.async_restore(state, data)
        self.async_on_remove(self._ctl.add_listener(self.async_write_ha_state))
        self.async_on_remove(async_dispatcher_connect(self.hass, SIGNAL_LANGUAGE, self.async_write_ha_state))

    async def _user_name(self) -> str | None:
        """Name des Benutzers aus dem Aufruf, für "geändert von" (später auch in Push-Meldungen)."""
        if not self._context or not self._context.user_id:
            return None
        # Der aktuelle Name des Benutzers in Home Assistant; ein mit ihm verknüpfter Code trägt seit 1.100.0 genau diesen Namen (`async_code_name`)
        user = await self.hass.auth.async_get_user(self._context.user_id)
        return user.name if user else None

    async def async_acknowledge_alarm(self, code: str | None = None) -> None:
        await self._ctl.async_acknowledge(code, await self._user_name())

    async def async_alarm_disarm(self, code: str | None = None) -> None:
        await self._ctl.async_disarm(code, await self._user_name())

    async def async_alarm_arm_home(self, code: str | None = None) -> None:
        await self._ctl.async_arm(MODE_HOME, code, await self._user_name())

    async def async_alarm_arm_away(self, code: str | None = None) -> None:
        await self._ctl.async_arm(MODE_AWAY, code, await self._user_name())

    async def async_alarm_arm_night(self, code: str | None = None) -> None:
        await self._ctl.async_arm(MODE_NIGHT, code, await self._user_name())

    async def async_alarm_trigger(self, code: str | None = None) -> None:
        self._ctl.async_trigger(await self._user_name())
