"""
Anzeigenamen der Sensoren (1.126.0, Wunsch und Entscheide des Nutzers vom 2026-12-03).

Ein Sensor hat höchstens einen Anzeigenamen, für das ganze Panel und den Plan. Er steht in den Einstellungen (`Settings.display_names`); die Marke
eines platzierten Sensors (`mark.name`) trägt denselben Namen, damit Editor, Abbild eines Alarms und Backup des Plans ihn kennen. Beide Seiten
schreiben: die Sensor-Einstellungen über `async_set`, der Plan-Editor über das Speichern des Plans (`async_from_plan`).

Nur Anzeige: Fehlertexte und Entitäten nennen weiter den Namen des Sensors (`devices.display_name`); Meldungen nennen seit 1.138.0 den Anzeigenamen
(`devices.notify_name`, Entscheid des Nutzers 2026-12-04). Kameras haben seit 2.49.0 ebenso einen Anzeigenamen, sie stehen auf keinem Plan. Nichts hier berührt eine Anlage; die Aufrufer fangen Fehler ab.
"""

from __future__ import annotations

from homeassistant.core import HomeAssistant

from .const import DATA_PLANS
from .settings import async_get_settings


async def async_reconcile(hass: HomeAssistant) -> None:
    """
    Nach dem Start und nach dem Zurückholen eines Backups: Namen von Marken, die die Einstellungen noch nicht kennen, werden übernommen (Pläne bis
    1.125.0, Backups); danach gelten die Einstellungen für jede Marke.
    """
    settings = await async_get_settings(hass)
    plans = hass.data.get(DATA_PLANS)
    if plans is None:
        return
    known = settings.display_names
    adopt = {entity: name for entity, name in plans.mark_names().items() if name and entity not in known}
    if adopt:
        await settings.async_merge_display_names(adopt)
    await plans.async_apply_names(settings.display_names)


async def async_from_plan(hass: HomeAssistant, entry_id: str) -> None:
    """
    Nach dem Speichern des Plans einer Anlage: der Name jeder ihrer Marken gilt überall (auch auf den Plänen anderer Anlagen); eine Marke ohne Namen
    nimmt dem Sensor den Anzeigenamen. Nur der gespeicherte Plan zählt: die anderen tragen ohnehin die Namen der Einstellungen.
    """
    settings = await async_get_settings(hass)
    plans = hass.data.get(DATA_PLANS)
    if plans is None:
        return
    names = plans.mark_names(entry_id)
    await settings.async_merge_display_names({e: n for e, n in names.items() if n}, {e for e, n in names.items() if not n})
    # Was die Prüfung der Einstellungen nicht annimmt (Grenze der Anzahl), steht auch nicht auf dem Plan
    await plans.async_apply_names(settings.display_names)


async def async_set(hass: HomeAssistant, entity_id: str, name: str | None) -> None:
    """Aus den Sensor-Einstellungen: Anzeigenamen setzen (None entfernt ihn), die Marke des Sensors auf dem Plan folgt."""
    settings = await async_get_settings(hass)
    if name is None:
        await settings.async_merge_display_names({}, {entity_id})
    else:
        await settings.async_merge_display_names({entity_id: name})
    if (plans := hass.data.get(DATA_PLANS)) is not None:
        await plans.async_apply_names(settings.display_names)
