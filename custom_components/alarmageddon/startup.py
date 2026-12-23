"""
Startet Home Assistant gerade (2.40.0, Review LOG-01, LOG-15)?

Läuft beim Neustart ein Alarm oder ist die Eingangsverzögerung inzwischen abgelaufen, beginnen die Alarmaktionen, sobald die Anlage geladen ist. Andere
Integrationen (Sirene, Lautsprecher, die Companion App) sind dann oft noch nicht bereit. Dieses Fenster sagt, wie lange ein fehlendes Gerät oder ein
fehlender Dienst nur am Start liegt: bis STARTUP_GRACE Sekunden nach dem Start von Home Assistant. Danach gilt ein fehlendes Gerät wie im laufenden Betrieb.
"""

from __future__ import annotations

from homeassistant.const import STATE_UNAVAILABLE
from homeassistant.core import CoreState, HomeAssistant, callback
from homeassistant.helpers.start import async_at_started

from .const import DATA_STARTUP

# So lange nach dem Start (Sekunden) wird nachgeholt. Integrationen, die beim ersten Versuch scheitern, versucht Home Assistant nach 5, 10, 20 und 40 s erneut
STARTUP_GRACE = 120
# Abstand (Sekunden), in dem nachgesehen wird, ob ein fehlendes Gerät oder ein fehlender Dienst da ist
STARTUP_POLL = 1


class Startup:
    """Das Fenster des Starts, für alle Anlagen einmal; es übersteht das Neuladen einer Anlage."""

    def __init__(self, hass: HomeAssistant) -> None:
        self._hass = hass
        # Uhr der Ereignisschleife: beim Start stellt sich die Uhr des Rechners oft erst (Rechner ohne Echtzeituhr)
        self._end: float | None = hass.loop.time() if hass.state is CoreState.running else None
        if self._end is None:
            async_at_started(hass, self._started)

    @callback
    def _started(self, _hass: HomeAssistant) -> None:
        self._end = self._hass.loop.time() + STARTUP_GRACE

    @property
    def active(self) -> bool:
        return self._end is None or self._hass.loop.time() < self._end


@callback
def async_get_startup(hass: HomeAssistant) -> Startup:
    if (startup := hass.data.get(DATA_STARTUP)) is None:
        startup = hass.data[DATA_STARTUP] = Startup(hass)
    return startup


@callback
def is_there(hass: HomeAssistant, domain: str, service: str, entity_id: str | None = None) -> bool:
    """Gibt es den Dienst, und ist das Gerät da und erreichbar? Home Assistant überspringt ein fehlendes Gerät ohne Fehler, der Dienst allein genügt nicht."""
    if not hass.services.has_service(domain, service):
        return False
    if entity_id is None:
        return True
    state = hass.states.get(entity_id)
    return state is not None and state.state != STATE_UNAVAILABLE
