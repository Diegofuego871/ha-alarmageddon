"""Zeitplan der Empfangsprüfung (1.102.0): Rhythmen, Zeitumstellung, Nachholen, zweiter Versuch, Prüfung der Einstellungen."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import pytest

from custom_components.alarmageddon.const import DELIVERY_DEFAULT, DELIVERY_FAIL_MAX, DELIVERY_MAX_LATE
from custom_components.alarmageddon.delivery_schedule import default_delivery_config, due_slot, fail_after_seconds, next_run, retry_interval, slots, valid_delivery_config

TZ = ZoneInfo("Europe/Zurich")
UTC = timezone.utc


def cfg(**kw):
    return valid_delivery_config({"enabled": True, **kw})


def local(y, m, d, h=10, mi=0):
    return datetime(y, m, d, h, mi, tzinfo=TZ)


def test_the_default_is_off_monthly_on_sunday_at_ten() -> None:
    assert valid_delivery_config(None) == DELIVERY_DEFAULT == {"enabled": False, "rhythm": "monthly", "weekday": 6, "time": "10:00", "stages": [1, 2, 3], "fail_after": {"value": 3, "unit": "hours"}, "retry": None}
    first, second = default_delivery_config(), default_delivery_config()
    first["stages"].append(9)
    first["fail_after"]["value"] = 99
    assert second == DELIVERY_DEFAULT  # eine Änderung an einer Kopie ändert nie den Standard


@pytest.mark.parametrize(
    "value",
    [
        {"enabled": "yes", "rhythm": "daily", "weekday": 7, "time": "25:00"},
        {"enabled": 1, "rhythm": 5, "weekday": True, "time": "10"},
        {"enabled": None, "rhythm": None, "weekday": -1, "time": "10:5"},
        "garbage",
        [],
    ],
)
def test_garbage_falls_back_to_the_default_and_never_raises(value) -> None:
    assert valid_delivery_config(value) == DELIVERY_DEFAULT  # auch "enabled": 1 schaltet nie ein (nur True)


def test_a_valid_setting_is_kept() -> None:
    assert valid_delivery_config({"enabled": True, "rhythm": "weekly", "weekday": 2, "time": "07:45", "stages": [3, 2, 2], "fail_after": {"value": 90, "unit": "minutes"}, "extra": 1}) == {
        "enabled": True, "rhythm": "weekly", "weekday": 2, "time": "07:45", "stages": [2, 3], "fail_after": {"value": 90, "unit": "minutes"}, "retry": None}


def test_weekly_is_every_week_on_the_chosen_weekday() -> None:
    found = slots(cfg(rhythm="weekly"), local(2026, 11, 1), local(2026, 11, 30, 23), TZ)
    assert [s.date().isoformat() for s in found] == ["2026-11-08", "2026-11-15", "2026-11-22", "2026-11-29"]
    assert all(s.hour == 10 and s.weekday() == 6 for s in found)


def test_monthly_is_the_first_chosen_weekday_of_each_month() -> None:
    found = slots(cfg(), local(2026, 9, 1), local(2026, 12, 31), TZ)
    assert [s.date().isoformat() for s in found] == ["2026-09-06", "2026-10-04", "2026-11-01", "2026-12-06"]


def test_the_month_steps_start_in_january() -> None:
    quarterly = slots(cfg(rhythm="quarterly"), local(2026, 1, 5), local(2026, 12, 31), TZ)
    assert [s.month for s in quarterly] == [4, 7, 10]  # der erste Sonntag im Januar 2026 ist der 4. und liegt vor dem Anfang des Zeitraums
    quarterly = slots(cfg(rhythm="quarterly"), local(2025, 12, 31), local(2026, 12, 31), TZ)
    assert [s.month for s in quarterly] == [1, 4, 7, 10]
    assert [s.month for s in slots(cfg(rhythm="halfyear"), local(2025, 12, 31), local(2026, 12, 31), TZ)] == [1, 7]
    assert [s.month for s in slots(cfg(rhythm="yearly"), local(2025, 12, 31), local(2027, 12, 31), TZ)] == [1, 1]


def test_the_time_is_local_time_across_the_change_of_the_clocks() -> None:
    # Sommerzeit bis 25. Oktober 2026: 10:00 ist 08:00 UTC, danach 09:00 UTC
    october = slots(cfg(), local(2026, 9, 30), local(2026, 10, 31), TZ)[0]
    november = slots(cfg(), local(2026, 10, 31), local(2026, 11, 30), TZ)[0]
    assert october.astimezone(UTC).hour == 8 and november.astimezone(UTC).hour == 9
    assert october.astimezone(TZ).hour == 10 and november.astimezone(TZ).hour == 10


@pytest.mark.parametrize("day", [(2026, 3, 29), (2026, 10, 25)])
def test_a_time_in_the_missing_or_doubled_hour_runs_exactly_once(day) -> None:
    found = slots(cfg(rhythm="weekly", time="02:30"), local(*day, 0, 0) - timedelta(days=1), local(*day, 23, 59), TZ)
    assert len([s for s in found if s.astimezone(TZ).date() == local(*day).date()]) == 1


def test_a_slot_is_due_only_while_armed_not_done_and_not_too_late() -> None:
    c = cfg()
    state = {"armed_from": local(2026, 10, 20).isoformat()}
    assert due_slot(c, state, local(2026, 11, 1, 9, 59), TZ) is None  # noch nicht
    assert due_slot(c, state, local(2026, 11, 1, 10, 0), TZ) == local(2026, 11, 1)
    assert due_slot(c, {**state, "done_slot": local(2026, 11, 1).isoformat()}, local(2026, 11, 1, 10, 5), TZ) is None  # schon bearbeitet
    late = local(2026, 11, 1) + timedelta(seconds=DELIVERY_MAX_LATE + 60)
    assert due_slot(c, state, late, TZ) is None  # Home Assistant war aus: nie nachholen, wenn es zu lange her ist
    assert due_slot(c, {"armed_from": local(2026, 11, 1, 12).isoformat()}, local(2026, 11, 1, 12, 30), TZ) is None  # vor dem Einschalten
    assert due_slot(valid_delivery_config({"enabled": False}), state, local(2026, 11, 1), TZ) is None
    assert due_slot(c, {}, local(2026, 11, 1), TZ) is None  # nie ohne Zeitpunkt des Einschaltens
    assert due_slot(c, {"armed_from": "not a date"}, local(2026, 11, 1), TZ) is None
    assert due_slot(c, {"armed_from": "2026-10-20T10:00:00"}, local(2026, 11, 1), TZ) is None  # ohne Zeitzone nie


@pytest.mark.parametrize(
    "fail_after, seconds",
    [
        ({"value": 1, "unit": "minutes"}, 30),  # Frist 1 Minute: früher, die Hälfte
        ({"value": 40, "unit": "seconds"}, None),
        ({"value": 10, "unit": "minutes"}, 300),
        ({"value": 30, "unit": "minutes"}, 900),
        ({"value": 3, "unit": "hours"}, 900),  # Standard: alle 15 Minuten
        ({"value": 14, "unit": "days"}, 900),
    ],
)
def test_the_automatic_retry_is_every_fifteen_minutes_or_earlier_inside_a_short_limit(fail_after, seconds) -> None:
    if seconds is None:
        return  # eine unbekannte Einheit fällt auf den Standard (3 Stunden): siehe den Test der Frist
    assert retry_interval(valid_delivery_config({"fail_after": fail_after})) == seconds


def test_next_run_is_empty_when_off() -> None:
    assert next_run(cfg(), local(2026, 11, 2, 12), TZ) == local(2026, 12, 6)
    assert next_run(valid_delivery_config({"enabled": False}), local(2026, 11, 2), TZ) is None


@pytest.mark.parametrize("stages", [[], [0], [4], [1, "2"], [True], "123", None, [1.0]])
def test_the_stages_are_never_empty_or_unknown(stages) -> None:
    assert valid_delivery_config({"stages": stages})["stages"] == [1, 2, 3]


@pytest.mark.parametrize("stages, expected", [([2], [2]), ([3, 1], [1, 3]), ([1, 2, 3], [1, 2, 3]), ([2, 2, 3], [2, 3])])
def test_a_chosen_subset_of_the_stages_is_kept_in_order(stages, expected) -> None:
    assert valid_delivery_config({"stages": stages})["stages"] == expected


@pytest.mark.parametrize(
    "fail_after, seconds",
    [
        ({"value": 1, "unit": "minutes"}, 60),
        ({"value": 3, "unit": "hours"}, 10800),
        ({"value": 14, "unit": "days"}, 14 * 86400),
        ({"value": 1440, "unit": "minutes"}, 86400),
        ({"value": 336, "unit": "hours"}, DELIVERY_FAIL_MAX),
    ],
)
def test_the_limit_accepts_one_minute_up_to_fourteen_days(fail_after, seconds) -> None:
    cfg = valid_delivery_config({"fail_after": fail_after})
    assert cfg["fail_after"] == fail_after and fail_after_seconds(cfg) == seconds


@pytest.mark.parametrize(
    "fail_after",
    [{"value": 0, "unit": "minutes"}, {"value": -5, "unit": "hours"}, {"value": 15, "unit": "days"}, {"value": 337, "unit": "hours"}, {"value": 20161, "unit": "minutes"},
     {"value": 1.5, "unit": "hours"}, {"value": True, "unit": "days"}, {"value": 3, "unit": "weeks"}, {"value": "3", "unit": "hours"}, {"unit": "hours"}, {"value": 3}, "3h", 5, []],
)
def test_a_limit_outside_the_range_or_of_the_wrong_shape_falls_back_to_the_default(fail_after) -> None:
    assert valid_delivery_config({"fail_after": fail_after})["fail_after"] == {"value": 3, "unit": "hours"}


@pytest.mark.parametrize(
    "retry, seconds",
    [
        ({"value": 1, "unit": "minutes"}, 60),
        ({"value": 45, "unit": "minutes"}, 2700),
        ({"value": 6, "unit": "hours"}, 21600),
        ({"value": 2, "unit": "days"}, 172800),
        ({"value": 14, "unit": "days"}, 14 * 86400),
        ({"value": 0, "unit": "minutes"}, None),  # 0 = nie wiederholen
        ({"value": 0, "unit": "days"}, None),
    ],
)
def test_the_user_sets_the_repeat_interval_freely_and_zero_means_never(retry, seconds) -> None:
    cfg = valid_delivery_config({"retry": retry})
    assert cfg["retry"] == retry and retry_interval(cfg) == seconds


@pytest.mark.parametrize(
    "retry", [{"value": -1, "unit": "minutes"}, {"value": 30, "unit": "seconds"}, {"value": 15, "unit": "days"}, {"value": 1.5, "unit": "hours"}, {"value": True, "unit": "hours"},
              {"unit": "hours"}, {"value": 5}, "5m", 5, [], {"value": 0}],
)
def test_a_wrong_repeat_interval_falls_back_to_automatic(retry) -> None:
    cfg = valid_delivery_config({"retry": retry})
    assert cfg["retry"] is None and retry_interval(cfg) == 900


def test_a_repeat_interval_longer_than_the_limit_is_allowed_and_simply_never_comes() -> None:
    cfg = valid_delivery_config({"fail_after": {"value": 1, "unit": "hours"}, "retry": {"value": 1, "unit": "days"}})
    assert retry_interval(cfg) == 86400 > fail_after_seconds(cfg)  # der Ablauf wartet dann nur bis zum Ende der Frist
