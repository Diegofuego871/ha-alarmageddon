"""Zeitplan der Empfangsprüfung (1.102.0): Rhythmen, Zeitumstellung, Nachholen, zweiter Versuch, Prüfung der Einstellungen."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import pytest

from custom_components.alarmageddon.const import DELIVERY_DEFAULT, DELIVERY_FAIL_MAX, DELIVERY_MAX_LATE
from custom_components.alarmageddon.delivery_schedule import default_delivery_config, due_slot, fail_after_seconds, next_run, repeat_count, retry_interval, slots, stage_waits, valid_delivery_config

TZ = ZoneInfo("Europe/Zurich")
UTC = timezone.utc


def cfg(**kw):
    return valid_delivery_config({"enabled": True, **kw})


def local(y, m, d, h=10, mi=0):
    return datetime(y, m, d, h, mi, tzinfo=TZ)


def test_the_default_is_off_monthly_on_sunday_at_ten() -> None:
    assert valid_delivery_config(None) == DELIVERY_DEFAULT == {"enabled": False, "rhythm": "monthly", "weekday": 6, "time": "10:00", "stages": [1, 2, 3], "fail_after": {"value": 3, "unit": "hours"}, "repeat": {"enabled": True, "count": 3}, "every": {"value": 1, "unit": "days"}, "expert": False, "wait_after": {}, "again": {"enabled": False, "every": {"value": 1, "unit": "days"}}, "again2": {"enabled": False, "every": {"value": 1, "unit": "days"}}}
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
        "enabled": True, "rhythm": "weekly", "weekday": 2, "time": "07:45", "stages": [2, 3], "fail_after": {"value": 90, "unit": "minutes"}, "repeat": {"enabled": True, "count": 3}, "every": {"value": 1, "unit": "days"}, "expert": False, "wait_after": {}, "again": {"enabled": False, "every": {"value": 1, "unit": "days"}}, "again2": {"enabled": False, "every": {"value": 1, "unit": "days"}}}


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
    "fail_after, count, seconds",
    [
        ({"value": 1, "unit": "minutes"}, 3, 30),  # nie schneller als alle 30 Sekunden
        ({"value": 10, "unit": "minutes"}, 4, 120),
        ({"value": 3, "unit": "hours"}, 3, 2700),  # Standard: 3 Stunden, 3 Wiederholungen = alle 45 Minuten
        ({"value": 3, "unit": "days"}, 20, 12342),  # 72 h / 21: die Wiederholungen decken die ganze Frist ab (Meldung des Nutzers 2026-11-30)
        ({"value": 14, "unit": "days"}, 1, 604800),
    ],
)
def test_the_repeats_are_spread_evenly_over_the_limit(fail_after, count, seconds) -> None:
    cfg = valid_delivery_config({"expert": True, "fail_after": fail_after, "repeat": {"enabled": True, "count": count}})  # die Anzahl gilt nur im Expertenmodus
    assert retry_interval(cfg) == seconds


def test_the_last_repeat_starts_inside_the_limit_and_the_repeats_cover_it() -> None:
    cfg = valid_delivery_config({"fail_after": {"value": 3, "unit": "days"}, "repeat": {"enabled": True, "count": 20}})
    interval, limit = retry_interval(cfg), fail_after_seconds(cfg)
    assert interval * 21 <= limit + 21 and interval * 20 < limit  # nie über die Frist hinaus, und die letzte Runde liegt nahe am Ende


def test_the_waits_of_the_steps_are_shares_of_one_round() -> None:
    from custom_components.alarmageddon.delivery_schedule import round_seconds, stage_waits

    on = valid_delivery_config({"expert": True, "fail_after": {"value": 3, "unit": "hours"}, "repeat": {"enabled": True, "count": 3}})
    assert round_seconds(on) == 2700 and stage_waits(on) == (675, 675, 1350)
    off = valid_delivery_config({"fail_after": {"value": 3, "unit": "hours"}, "repeat": {"enabled": False, "count": 3}})
    assert round_seconds(off) == 10800 and stage_waits(off) == (2700, 2700, 5400)  # ohne Wiederholung ist die Runde die Frist: Stufe 3 endet mit ihr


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
        ({"value": 30, "unit": "days"}, 30 * 86400),  # seit 1.189.0 (Wunsch des Nutzers 2026-12-09: lange Fristen erlaubt; bis 1.188.2 höchstens 14 Tage)
        ({"value": 1440, "unit": "minutes"}, 86400),
        ({"value": 365, "unit": "days"}, DELIVERY_FAIL_MAX),
        ({"value": 8760, "unit": "hours"}, DELIVERY_FAIL_MAX),
        ({"value": 525600, "unit": "minutes"}, DELIVERY_FAIL_MAX),
    ],
)
def test_the_limit_accepts_one_minute_up_to_365_days(fail_after, seconds) -> None:
    cfg = valid_delivery_config({"fail_after": fail_after})
    assert cfg["fail_after"] == fail_after and fail_after_seconds(cfg) == seconds


@pytest.mark.parametrize(
    "fail_after",
    [{"value": 0, "unit": "minutes"}, {"value": -5, "unit": "hours"}, {"value": 366, "unit": "days"}, {"value": 8761, "unit": "hours"}, {"value": 525601, "unit": "minutes"},
     {"value": 1.5, "unit": "hours"}, {"value": True, "unit": "days"}, {"value": 3, "unit": "weeks"}, {"value": "3", "unit": "hours"}, {"unit": "hours"}, {"value": 3}, "3h", 5, []],
)
def test_a_limit_outside_the_range_or_of_the_wrong_shape_falls_back_to_the_default(fail_after) -> None:
    assert valid_delivery_config({"fail_after": fail_after})["fail_after"] == {"value": 3, "unit": "hours"}


def test_the_repeat_interval_is_always_automatic_and_the_switch_turns_it_off() -> None:
    on = valid_delivery_config({"expert": True, "repeat": {"enabled": True, "count": 5}})
    off = valid_delivery_config({"expert": True, "repeat": {"enabled": False, "count": 5}})
    assert on["repeat"] == {"enabled": True, "count": 5} and retry_interval(on) == 1800 and repeat_count(on) == 5
    assert off["repeat"] == {"enabled": False, "count": 5} and retry_interval(off) is None  # Schalter aus: keine Wiederholung


@pytest.mark.parametrize("count", [1, 3, 20, 500])
def test_the_number_of_repeats_is_one_to_five_hundred(count) -> None:
    assert valid_delivery_config({"repeat": {"enabled": True, "count": count}})["repeat"]["count"] == count


@pytest.mark.parametrize("repeat", [{"enabled": True, "count": 0}, {"enabled": True, "count": 501}, {"enabled": True, "count": -1}, {"enabled": True, "count": 1.5}, {"enabled": True, "count": True}, {"enabled": True, "count": "3"}, {"enabled": "yes", "count": 3}, {"enabled": 1}, "x", 5, []])
def test_a_wrong_repeat_setting_falls_back_to_the_default_and_never_raises(repeat) -> None:
    # Jeder ungültige Teil fällt für sich auf den Standard zurück (an, 3 Mal), nie auf eine gekürzte Zahl und nie ein Text als Schalter
    assert valid_delivery_config({"repeat": repeat})["repeat"] == {"enabled": True, "count": 3}


def test_the_older_form_with_a_free_interval_is_taken_over_without_a_change_of_behaviour() -> None:
    """Bis 1.103.0 gab es einen freien Abstand (0 = nie, sonst ohne Obergrenze): 0 schaltet aus, alles andere ein mit der grössten Anzahl; der Abstand ist jetzt automatisch."""
    assert valid_delivery_config({"retry": None})["repeat"] == {"enabled": True, "count": 20}
    assert valid_delivery_config({"retry": {"value": 0, "unit": "minutes"}})["repeat"] == {"enabled": False, "count": 20}
    assert valid_delivery_config({"retry": {"value": 20, "unit": "minutes"}})["repeat"] == {"enabled": True, "count": 20}
    assert "retry" not in valid_delivery_config({"retry": None})
    assert valid_delivery_config({"retry": None, "repeat": {"enabled": False, "count": 2}})["repeat"] == {"enabled": False, "count": 2}  # die neue Form gilt vor der alten


# ----- Eigener Abstand (1.104.0, Wunsch des Nutzers 2026-11-29: "einmal in der Minute prüfen") -----


def test_an_interval_of_one_minute_gives_a_slot_every_minute() -> None:
    found = slots(cfg(rhythm="interval", every={"value": 1, "unit": "minutes"}), local(2026, 11, 29, 10, 0), local(2026, 11, 29, 10, 5), TZ)
    assert [s.strftime("%H:%M") for s in found] == ["10:01", "10:02", "10:03", "10:04", "10:05"]


def test_an_interval_in_hours_falls_on_multiples_of_the_interval_and_never_depends_on_the_start() -> None:
    config = cfg(rhythm="interval", every={"value": 6, "unit": "hours"})
    first = slots(config, local(2026, 11, 29, 0, 0), local(2026, 11, 30, 0, 0), TZ)
    second = slots(config, local(2026, 11, 29, 7, 13), local(2026, 11, 30, 0, 0), TZ)
    assert [s.astimezone(UTC).hour % 6 for s in first] == [0] * len(first) and len(first) == 4
    assert second == first[-2:] and len(second) == 2  # derselbe Takt, egal wann man einschaltet


def test_an_interval_in_days_runs_at_the_chosen_time_on_every_nth_day() -> None:
    found = slots(cfg(rhythm="interval", every={"value": 3, "unit": "days"}, time="07:30"), local(2026, 11, 1), local(2026, 11, 30, 23), TZ)
    assert all(s.hour == 7 and s.minute == 30 for s in found)
    assert [(b.date() - a.date()).days for a, b in zip(found, found[1:])] == [3] * (len(found) - 1) and len(found) >= 9


def test_next_run_in_the_repeated_autumn_hour_is_never_in_the_past() -> None:
    """
    Review 2026-12-14, SVC-8: am 25.10.2026 kommt die Stunde 02:00 bis 03:00 zweimal. Im zweiten Durchgang (02:20 MEZ) ist 02:30 MESZ schon vorbei;
    bis 2.17.x verglich next_run mit derselben Zeitzone ohne Verschiebung und zeigte diese Zeit als "nächste Prüfung".
    """
    now = datetime(2026, 10, 25, 1, 20, tzinfo=UTC).astimezone(TZ)  # 02:20 MEZ, zweiter Durchgang
    assert now.fold == 1
    upcoming = next_run(cfg(rhythm="weekly", weekday=6, time="02:30"), now, TZ)
    assert upcoming is not None and upcoming > now
    assert upcoming.astimezone(UTC) == datetime(2026, 11, 1, 1, 30, tzinfo=UTC)


def test_next_run_of_an_interval_is_the_next_multiple() -> None:
    assert next_run(cfg(rhythm="interval", every={"value": 10, "unit": "minutes"}), local(2026, 11, 29, 10, 3), TZ) == local(2026, 11, 29, 10, 10)


@pytest.mark.parametrize(
    "every",
    [{"value": 0, "unit": "minutes"}, {"value": -5, "unit": "minutes"}, {"value": 30, "unit": "seconds"}, {"value": 366, "unit": "days"}, {"value": 1.5, "unit": "hours"}, {"value": True, "unit": "hours"}, {"value": 1}, "x", None, []],
)
def test_a_wrong_interval_falls_back_to_the_default_and_never_raises(every) -> None:
    assert valid_delivery_config({"rhythm": "interval", "every": every})["every"] == DELIVERY_DEFAULT["every"]


@pytest.mark.parametrize("every", [{"value": 1, "unit": "minutes"}, {"value": 90, "unit": "minutes"}, {"value": 365, "unit": "days"}, {"value": 8760, "unit": "hours"}])
def test_an_interval_from_one_minute_to_365_days_is_kept(every) -> None:
    assert valid_delivery_config({"rhythm": "interval", "every": every})["every"] == every


def test_an_interval_never_catches_up_a_missed_slot_and_never_runs_twice_for_one_slot() -> None:
    config = cfg(rhythm="interval", every={"value": 1, "unit": "minutes"})
    start = datetime(2026, 11, 29, 9, 0, tzinfo=UTC)
    now = start + timedelta(hours=2, seconds=10)
    first = due_slot(config, {"armed_from": start.isoformat()}, now, TZ)
    assert first is not None and now - first <= timedelta(minutes=1) + timedelta(seconds=10)  # höchstens die letzte Minute, nie zwei Stunden Rückstand
    assert due_slot(config, {"armed_from": start.isoformat(), "done_slot": first.isoformat()}, now, TZ) is None


@pytest.mark.parametrize("old", ["halfyear", "yearly"])
def test_the_removed_rhythms_become_every_three_months_and_never_less_often(old) -> None:
    """Bis 1.103.0 gab es "alle 6 Monate" und "jährlich" (Wunsch des Nutzers 2026-11-29: weg). Eine gespeicherte Einstellung prüft danach alle 3 Monate: nie seltener."""
    assert valid_delivery_config({"rhythm": old})["rhythm"] == "quarterly"


# Expertenmodus (1.108.0): eigene Wartezeiten statt der automatischen Anteile
def test_expert_waits_replace_the_automatic_shares() -> None:
    auto = cfg(fail_after={"value": 2, "unit": "hours"}, repeat={"enabled": False, "count": 1})
    assert stage_waits(auto) == (1800.0, 1800.0, 3600.0)
    expert = cfg(expert=True, stages=[1, 2, 3], wait_after={"1": {"value": 10, "unit": "minutes"}, "2": {"value": 1, "unit": "hours"}, "3": {"value": 1, "unit": "days"}})
    assert stage_waits(expert) == (600.0, 3600.0, 86400.0)
    # ohne den Schalter gelten die eingestellten Zeiten nie
    assert stage_waits({**expert, "expert": False}) != stage_waits(expert)


def test_expert_cycle_is_the_sum_of_the_waits_of_the_chosen_stages() -> None:
    wa = {"1": {"value": 10, "unit": "minutes"}, "2": {"value": 20, "unit": "minutes"}, "3": {"value": 2, "unit": "hours"}}
    both = cfg(expert=True, stages=[1, 3], wait_after=wa, repeat={"enabled": True, "count": 4})
    assert retry_interval(both) == 600 + 7200  # Stufe 2 zählt nicht
    assert retry_interval({**both, "repeat": {"enabled": False, "count": 4}}) is None
    assert retry_interval(cfg(expert=True, stages=[2], wait_after={"2": {"value": 1, "unit": "minutes"}}, repeat={"enabled": True, "count": 2})) == 60


@pytest.mark.parametrize("bad", [{"value": 0, "unit": "minutes"}, {"value": 525601, "unit": "minutes"}, {"value": 366, "unit": "days"}, {"value": 1, "unit": "seconds"}, {"value": True, "unit": "minutes"}, "x", None])
def test_expert_waits_are_validated_one_by_one(bad) -> None:
    out = cfg(expert=True, wait_after={"1": bad, "2": {"value": 5, "unit": "minutes"}, "9": {"value": 5, "unit": "minutes"}})
    assert out["wait_after"] == {"2": {"value": 5, "unit": "minutes"}}


def test_expert_is_off_unless_true() -> None:
    assert cfg(expert="yes")["expert"] is False and cfg()["expert"] is False and cfg(expert=True)["expert"] is True


def test_expert_problem_names_waits_and_repeats_that_do_not_fit_the_limit() -> None:
    from custom_components.alarmageddon.delivery_schedule import expert_problem

    one = {"value": 1, "unit": "hours"}
    base = {"expert": True, "stages": [1, 2, 3], "fail_after": {"value": 3, "unit": "hours"}, "wait_after": {"1": one, "2": one, "3": one}}
    assert expert_problem(cfg(**{**base, "repeat": {"enabled": False, "count": 1}})) is None
    assert expert_problem(cfg(**{**base, "wait_after": {**base["wait_after"], "2": {"value": 2, "unit": "hours"}}, "repeat": {"enabled": False, "count": 1}})) == "waits_exceed_limit"  # Stufe 3 begänne nach der Frist
    assert expert_problem(cfg(**{**base, "repeat": {"enabled": True, "count": 1}})) == "repeats_exceed_limit"  # 1 x 3 h Durchlauf = Ende der Frist
    assert expert_problem(cfg(**{**base, "stages": [3], "repeat": {"enabled": True, "count": 9}})) is None  # Stufe 3 wird nie wiederholt
    assert expert_problem(cfg(**{**base, "expert": False, "repeat": {"enabled": True, "count": 1}})) is None  # Automatik passt immer


def test_without_the_expert_mode_there_are_always_twenty_repeats_spread_over_the_limit() -> None:
    """Wunsch des Nutzers 2026-11-30: die Anzahl wählt nur der Expertenmodus; sonst 20, gleichmässig über die Frist."""
    plain = valid_delivery_config({"fail_after": {"value": 3, "unit": "days"}, "repeat": {"enabled": True, "count": 3}})
    assert repeat_count(plain) == 20 and retry_interval(plain) == 12342  # 72 h / 21
    assert repeat_count({**plain, "expert": True}) == 3 and retry_interval({**plain, "expert": True}) == 64800  # 72 h / 4


# ----- Stufe 1 während ihrer Wartezeit erneut senden (2.14.0, Wunsch des Nutzers 2026-12-13) -----

SANDRA = {"expert": True, "rhythm": "interval", "every": {"value": 1, "unit": "days"}, "time": "07:00", "stages": [1, 2], "fail_after": {"value": 30, "unit": "days"},
          "repeat": {"enabled": False, "count": 20}, "wait_after": {"1": {"value": 14, "unit": "days"}}}


def test_stage_again_only_in_the_expert_mode_and_never_for_the_push_action() -> None:
    from custom_components.alarmageddon.delivery_schedule import stage_again

    on = {"enabled": True, "every": {"value": 1, "unit": "days"}}
    assert stage_again(cfg(**SANDRA, again=on), 1) == 86400
    assert stage_again(cfg(**SANDRA, again2=on), 2) == 86400  # 2.15.0: auch Stufe 2
    assert stage_again(cfg(**SANDRA), 1) is None and stage_again(cfg(**SANDRA), 2) is None  # Standard aus: einmal wie bisher
    assert stage_again(cfg(**{**SANDRA, "expert": False}, again=on, again2=on), 1) is None  # nur im Expertenmodus
    assert stage_again(cfg(**{**SANDRA, "stages": [2, 3]}, again=on), 1) is None  # ohne Stufe 1
    assert stage_again(cfg(**{**SANDRA, "stages": [1, 3]}, again2=on), 2) is None  # ohne Stufe 2
    assert stage_again(cfg(**{**SANDRA, "stages": [1, 2, 3]}, again=on, again2=on), 3) is None  # die Push-Aktion nie
    assert stage_again(cfg(**{**SANDRA, "stages": [1]}, again=on), 1) == 86400  # 2.15.0: auch als einzige Stufe (bis zum Ausfall)


def test_the_window_ends_with_the_next_stage_the_new_round_or_the_limit() -> None:
    """2.15.0: bis zur nächsten Stufe; die letzte Stufe bis zum Neubeginn der Runde, ohne Neubeginn bis zum Ausfall."""
    from custom_components.alarmageddon.delivery_schedule import again_window

    assert again_window(cfg(**SANDRA), 1) == 14 * 86400  # bis Stufe 2
    assert again_window(cfg(**SANDRA), 2) == 16 * 86400  # letzte Stufe ohne Neubeginn: 30 - 14 Tage
    looped = cfg(**{**SANDRA, "repeat": {"enabled": True, "count": 1}, "fail_after": {"value": 60, "unit": "days"}, "wait_after": {"1": {"value": 14, "unit": "days"}, "2": {"value": 3, "unit": "days"}}})
    assert again_window(looped, 2) == 3 * 86400  # mit Neubeginn: bis zum Neubeginn
    assert again_window(cfg(**{**SANDRA, "stages": [1]}), 1) == 30 * 86400  # einzige Stufe: bis zum Ausfall


@pytest.mark.parametrize("bad", [
    {"enabled": "yes", "every": {"value": 1, "unit": "days"}},
    {"enabled": True, "every": {"value": 59, "unit": "minutes"}},  # unter 1 Stunde
    {"enabled": True, "every": {"value": 366, "unit": "days"}},
    {"enabled": True, "every": {"value": True, "unit": "days"}},
    {"enabled": True, "every": {"value": 2, "unit": "weeks"}},
    {"enabled": True, "every": "daily"},
    "on",
])
def test_stage_one_again_is_validated_and_falls_back_to_the_default(bad) -> None:
    for key in ("again", "again2"):
        _check_again(key, bad)


def _check_again(key, bad) -> None:
    got = cfg(**SANDRA, **{key: bad})[key]
    assert got["every"] == {"value": 1, "unit": "days"}  # Standard, nie ein Fehler
    assert got["enabled"] is (bad.get("enabled") is True if isinstance(bad, dict) else False)
    assert cfg(**SANDRA, **{key: {"enabled": True, "every": {"value": 60, "unit": "minutes"}}})[key]["every"] == {"value": 60, "unit": "minutes"}  # genau 1 Stunde geht


def test_stage_one_again_must_be_shorter_than_its_wait() -> None:
    from custom_components.alarmageddon.delivery_schedule import expert_problem

    assert expert_problem(cfg(**SANDRA, again={"enabled": True, "every": {"value": 1, "unit": "days"}})) is None
    assert expert_problem(cfg(**SANDRA, again={"enabled": True, "every": {"value": 14, "unit": "days"}})) == "again_exceeds_wait"  # käme nie ein zweites Mal
    assert expert_problem(cfg(**SANDRA, again={"enabled": False, "every": {"value": 14, "unit": "days"}})) is None  # aus: kein Hindernis
    # ohne eigene Wartezeit gilt die Automatik (ein Viertel der Frist: 7,5 Tage)
    auto = {**SANDRA, "wait_after": {}}
    assert expert_problem(cfg(**auto, again={"enabled": True, "every": {"value": 7, "unit": "days"}})) is None
    assert expert_problem(cfg(**auto, again={"enabled": True, "every": {"value": 8, "unit": "days"}})) == "again_exceeds_wait"


def test_stage_two_again_must_be_shorter_than_its_window() -> None:
    from custom_components.alarmageddon.delivery_schedule import expert_problem

    assert expert_problem(cfg(**SANDRA, again2={"enabled": True, "every": {"value": 1, "unit": "days"}})) is None
    assert expert_problem(cfg(**SANDRA, again2={"enabled": True, "every": {"value": 16, "unit": "days"}})) == "again_exceeds_wait"  # Fenster 16 Tage
    assert expert_problem(cfg(**SANDRA, again2={"enabled": True, "every": {"value": 15, "unit": "days"}})) is None
