"""
Kennung einer Meldung (2.48.1): Apple nimmt höchstens 64 Byte an und weist sonst die ganze Meldung ab. Betroffen waren das Kamerabild, "Weiterer Sensor im
Alarm" und "Stiller Alarm": ihre Kennung nennt die Anlage und dazu einen Sensor oder eine Kamera.
"""

from __future__ import annotations

from homeassistant.core import HomeAssistant
import pytest
from pytest_homeassistant_custom_component.common import async_mock_service

from custom_components.alarmageddon.const import PUSH_TAG_MAX
from custom_components.alarmageddon.notify import push_tag
from custom_components.alarmageddon.settings import async_get_settings

from .camera_helpers import add_cameras, assign, run_for, setup_cameras
from .conftest import FRONT_DOOR, WINDOW, setup_alarm
from .test_alarm import call, settle

ENTRY = "01MB93RVA3GMP7YWJFHTE1GYFS"


def test_a_short_tag_stays_and_a_long_one_fits() -> None:
    """Eine kurze Kennung bleibt Zeichen für Zeichen (sie ersetzt eine frühere Meldung); eine lange wird kürzer, je Sensor eine eigene, immer dieselbe."""
    for tag in (f"alarmageddon_{ENTRY}", f"alarmageddon_{ENTRY}_monitor_m1a2b3c4", "a" * PUSH_TAG_MAX):
        assert push_tag(tag) == tag
    long = [f"alarmageddon_{ENTRY}_again_binary_sensor.fenster_{room}_links" for room in ("kueche", "stube", "bad")]
    short = [push_tag(t) for t in long]
    assert [len(t.encode()) for t in short] == [PUSH_TAG_MAX] * 3 and len(set(short)) == 3
    assert short == [push_tag(t) for t in long] and all(t.startswith(f"alarmageddon_{ENTRY}_") for t in short)
    # Gezählt wird in Byte, und ein Zeichen wird nie mitten entzwei geschnitten
    assert len(push_tag("ä" * 40).encode()) <= PUSH_TAG_MAX and "\ufffd" not in push_tag("x" + "ä" * 40)


@pytest.fixture
async def phone(hass: HomeAssistant) -> list:
    calls = async_mock_service(hass, "notify", "mobile_app_handy")
    (await async_get_settings(hass)).notify["alarm_targets"] = ["notify.mobile_app_handy"]
    return calls


def _tags(calls: list) -> list[str]:
    return [c.data["data"]["tag"] for c in calls if "tag" in c.data["data"]]


async def test_the_image_of_a_camera_with_a_long_name_reaches_an_iphone(hass: HomeAssistant, phone) -> None:
    camera = "camera.aussenkamera_einfahrt_hohe_aufloesung"
    await add_cameras(hass, "Aussenkamera Einfahrt hohe Aufloesung")
    await setup_cameras(hass, cameras=[assign(camera)], push={"images": 1})
    await call(hass, "alarm_arm_away")
    hass.states.async_set(WINDOW, "on")
    await settle(hass)
    await run_for()
    assert [c.data["title"] for c in phone if "image" in c.data["data"]] == ["Aussenkamera Einfahrt hohe Aufloesung"]
    assert len(set(_tags(phone))) == 2 and all(len(t.encode()) <= PUSH_TAG_MAX for t in _tags(phone))
    await call(hass, "alarm_disarm")


async def test_a_further_sensor_in_the_alarm_reaches_an_iphone(hass: HomeAssistant, phone) -> None:
    await setup_alarm(hass, exit_delay_away=0, entry_delay_away=0, entry_sensors=[])
    await call(hass, "alarm_arm_away")
    for sensor in (WINDOW, FRONT_DOOR):
        hass.states.async_set(sensor, "on")
        await settle(hass)
    assert len(phone) == 2 and len(set(_tags(phone))) == 2
    assert all(len(t.encode()) <= PUSH_TAG_MAX for t in _tags(phone))
