#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_energy_feed_gaps.py
# Description: Which half hours and which days have no record, said by the
#              plugin beside the figures (energy_feed.py, F-039), so that a
#              chart can leave a gap and a sentence can say how much is
#              missing. A restart is no gap, nor is the hour the clocks skip in
#              spring; the hour that comes twice in autumn is told apart. A
#              record that holds a stop, or a silence of the inverter, as well as
#              its own half hour is said to. A figure nobody read is null, never
#              the nought written in its place. Nothing is ever filled in.
# Author:      CliveS & Claude Opus 5.6
# Date:        24-12-2026
# Version:     1.0

import copy
import json
import random
import sys
import time
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from conftest import SP, load_plugin_module

if SP not in sys.path:
    sys.path.insert(0, SP)
load_plugin_module()
import energy_feed as ef  # noqa: E402

LONDON = ZoneInfo("Europe/London")
SPRING, AUTUMN = "2026-03-29", "2026-10-25"         # the nights the clocks change
MIN, HOUR = 60, 3600


def at(day, clock="00:00", second=False):
    """Seconds, for a time on SigenEnergyManager's clock. `second`: the later of the two."""
    return datetime.fromisoformat(f"{day}T{clock}").replace(tzinfo=LONDON, fold=int(second)).timestamp()


def clock(seconds):
    return datetime.fromtimestamp(seconds, LONDON).replace(tzinfo=None)


def record(began, ended):
    """As SigenEnergyManager writes one: both times as they were on its clock.
    Only where that went back between the two is the start worked out, as the
    end less the length."""
    start, end = clock(began), clock(ended)
    if (end - start).total_seconds() < ended - began:
        start = end - timedelta(seconds=ended - began)
    return {"start": start.isoformat(timespec="seconds"), "t": end.isoformat(timespec="seconds"), "home_kwh": 0.5}


def answered(spans, now, hours, figures=lambda began, ended: {}):
    """The reply SigenEnergyManager makes of its records: those that ended
    since so many hours ago on the clock, by the time written on them."""
    since = (clock(now) - timedelta(hours=hours)).isoformat(timespec="seconds")
    return {"hours": hours, "slots": sorted((r for r in ({**record(a, b), **figures(a, b)} for a, b in spans) if r["t"] >= since),
                                            key=lambda r: r["t"])}


def said(reply, now, *fields):
    return json.loads(ef.cut("history", reply, ef.Ask(fields=fields), now).text)


def missing(reply, now):
    return said(reply, now, "home_kwh")["missing"]


def half_hours(begin, end, holes=(), length=30 * MIN + 3):
    """Records one after another, but for the holes."""
    spans, t = [], begin
    while t < end:
        stop = min([t + length] + [a for a, b in holes if a > t])
        if any(a <= t < b for a, b in holes):
            t = max(b for a, b in holes if a <= t < b)
            continue
        spans.append((t, stop))
        t = stop
    return [s for s in spans if s[1] <= end]


# ── what is no gap ────────────────────────────────────────────────────────

@pytest.mark.parametrize("day", ["2026-06-10", "2026-12-31", SPRING, AUTUMN])
@pytest.mark.parametrize("hours", [24, 48, 168])
def test_a_time_with_all_its_records_has_nothing_missing(day, hours):
    """Asked every twenty minutes from the evening before to two days after,
    by the clock and by the way SigenEnergyManager picks its records."""
    begin, end = at(day) - 10 * 24 * HOUR, at(day) + 52 * HOUR
    spans = half_hours(begin, end)
    for now in range(int(at(day)) - 3 * HOUR, int(end), 20 * MIN):
        got = said(answered([s for s in spans if s[1] <= now], now, hours), now)
        assert got["missing"] == [] and "long" not in got, clock(now)


def test_a_restart_is_no_gap():
    """Short records, a few minutes between two, and one that runs into the
    next: seen in a real week of them."""
    m = at("2026-06-10")
    spans = [(m - 25 * MIN, m), (m, m + 30 * MIN), (m + 30 * MIN, m + 41 * MIN), (m + 47 * MIN, m + 52 * MIN),
             (m + 52 * MIN, m + 82 * MIN), (m + 60 * MIN, m + 90 * MIN), (m + 99 * MIN, m + 129 * MIN)]
    assert missing(answered(spans, m + 130 * MIN, 2), m + 130 * MIN) == []


def test_the_last_half_hour_is_still_being_written():
    """And from forty minutes on it is late."""
    m = at("2026-06-10", "12:00")
    spans = half_hours(m - 30 * HOUR, m, length=30 * MIN)
    assert missing(answered(spans, m + 39 * MIN, 24), m + 39 * MIN) == []
    assert [g["minutes"] for g in missing(answered(spans, m + 41 * MIN, 24), m + 41 * MIN)] == [41]


# ── what is ───────────────────────────────────────────────────────────────

def test_a_gap_says_where_from_when_to_when_and_how_long():
    m, now = at("2026-06-10"), at("2026-06-10", "12:10")
    spans = half_hours(m - 24 * HOUR, now, holes=[(m + 2 * HOUR, m + 5.5 * HOUR)], length=30 * MIN)
    reply = answered(spans, now, 12)
    [gap] = missing(reply, now)
    assert gap == {"at": 4, "after": "2026-06-10T02:00:00", "until": "2026-06-10T05:30:00", "minutes": 210}
    assert reply["slots"][gap["at"]]["start"] == gap["until"] and reply["slots"][gap["at"] - 1]["t"] == gap["after"]


def test_the_records_themselves_are_not_touched():
    now = at("2026-06-10", "12:00")
    reply = answered(half_hours(now - 24 * HOUR, now, holes=[(now - 6 * HOUR, now - 3 * HOUR)]), now, 24)
    before = copy.deepcopy(reply)
    sent = said(reply, now)
    assert sent["data"] == before == reply and len(sent["missing"]) == 1


def test_a_window_that_begins_before_the_records_do():
    now = at("2026-06-10", "12:00")
    [gap] = missing(answered(half_hours(now - 9 * HOUR, now, length=30 * MIN), now, 24), now)
    assert gap == {"at": 0, "after": "2026-06-09T12:00:00", "until": "2026-06-10T03:00:00", "minutes": 900}


def test_nothing_written_since_has_no_end_yet():
    now = at("2026-06-10", "12:00")
    [gap] = missing(answered(half_hours(now - 26 * HOUR, now - 2 * HOUR, length=30 * MIN), now, 24), now)
    assert gap["until"] is None and gap["minutes"] == 120 and gap["after"] == "2026-06-10T10:00:00"
    assert gap["at"] == 45, "after the last of them"


@pytest.mark.parametrize("slots", [[], None, "nothing", [None, 7]])
def test_no_record_at_all_is_one_gap_as_long_as_the_window(slots):
    now = at("2026-06-10", "12:00")
    assert missing({"hours": 24, "slots": slots}, now) == [
        {"at": 0, "after": "2026-06-09T12:00:00", "until": None, "minutes": 1440}]


def test_an_older_version_that_sends_no_start():
    now = at("2026-06-10", "12:00")
    reply = answered(half_hours(now - 25 * HOUR, now, holes=[(now - 5 * HOUR, now - 3 * HOUR)], length=30 * MIN), now, 24)
    for r in reply["slots"]:
        del r["start"]
    [gap] = missing(reply, now)
    assert gap["minutes"] == 120 and gap["until"] == "2026-06-10T09:00:00"


def test_a_record_with_no_time_to_it_is_passed_over():
    now = at("2026-06-10", "12:00")
    reply = answered(half_hours(now - 25 * HOUR, now), now, 24)
    reply["slots"][5:5] = [{"t": None, "home_kwh": 1.0}, {"t": "soon"}, {}]
    assert missing(reply, now) == []


# ── the nights the clocks change ──────────────────────────────────────────

def test_a_stop_over_the_hour_that_is_skipped_is_an_hour_less_than_the_clock_says():
    """From half past midnight to half past three by the clock is two hours."""
    now = at(SPRING, "09:00")
    spans = half_hours(now - 30 * HOUR, now, holes=[(at(SPRING, "00:30"), at(SPRING, "03:30"))])
    [gap] = missing(answered(spans, now, 24), now)
    assert gap["minutes"] == 120 and gap["until"].startswith(SPRING + "T03:30")


@pytest.mark.parametrize("off,on,minutes", [("22:00", "00:40", 160), ("20:00", "00:55", 295), ("21:00", "00:10", 190)])
def test_a_stop_before_the_hour_that_is_skipped_is_as_long_as_the_clock_says(off, on, minutes):
    """The record after it runs over the hour: 00:40 to 02:10 is half an hour."""
    now = at(SPRING, "09:00")
    spans = half_hours(now - 30 * HOUR, now, holes=[(at("2026-03-28", off), at(SPRING, on))])
    got = said(answered(spans, now, 24), now)
    assert [g["minutes"] for g in got["missing"]] == [minutes] and "long" not in got


def test_a_record_that_an_older_version_wrote_backwards_is_half_an_hour():
    """On the autumn night it left the start as its clock had it: 01:45 to 01:15."""
    now, back = at(AUTUMN, "09:00"), at(AUTUMN, "01:00", second=True)
    spans = half_hours(now - 30 * HOUR, now)
    reply = answered(spans, now, 24, lambda began, ended: {"start": clock(began).isoformat()})
    assert [clock(a) > clock(b) for a, b in spans if a < back < b] == [True] and missing(reply, now) == []


def test_a_stop_over_the_hour_that_comes_twice_is_an_hour_more():
    now = at(AUTUMN, "09:00")
    spans = half_hours(now - 30 * HOUR, now, holes=[(at(AUTUMN, "00:30"), at(AUTUMN, "03:30"))])
    [gap] = missing(answered(spans, now, 24), now)
    assert gap["minutes"] == 240


@pytest.mark.parametrize("asked", [35, 70, 600])
@pytest.mark.parametrize("length", [40, 70, 180, 200, 400])
def test_a_stop_about_the_hour_that_comes_twice_is_told_as_any_other(length, asked):
    """Once, and as long as it was, whichever time round it began or ended in,
    and to a page that asks while that hour is not yet over."""
    for on in range(int(at(AUTUMN, "00:30")), int(at(AUTUMN, "03:30")), 13 * MIN):
        now = on + asked * MIN
        spans = half_hours(now - 30 * HOUR, now, holes=[(on - length * MIN, on)])
        assert [g["minutes"] for g in missing(answered(spans, now, 24), now)] == [length], (clock(on), clock(now))


@pytest.mark.parametrize("seed", range(40))
def test_any_week_with_any_stops_says_each_of_them(seed):
    """Stops of a quarter of an hour to six hours, anywhere in a week that
    holds a change of the clocks or none."""
    rng = random.Random(seed)
    day = rng.choice([SPRING, AUTUMN, "2026-06-10", "2027-01-01"])
    now = at(day, "18:00") + rng.randrange(0, 40 * HOUR)
    begin, t, holes = now - 168 * HOUR - 2 * HOUR, now - 150 * HOUR, []
    while t < now - 8 * HOUR:
        t += rng.randrange(6 * HOUR, 60 * HOUR)
        a, b = t, t + rng.randrange(15 * MIN, 6 * HOUR)
        if b < now - 2 * HOUR:
            holes.append((a, b))
        t = b
    gaps = missing(answered(half_hours(begin, now, holes=holes), now, 168), now)
    assert len(gaps) == len(holes), (holes, gaps)
    assert all(abs(g["minutes"] - (b - a) / MIN) <= 1 for g, (a, b) in zip(gaps, holes)), (gaps, holes)


# ── one record for more than its half hour ────────────────────────────────

@pytest.mark.parametrize("stop,long", [(0, None), (14, None), (16, 46), (140, 170)])
def test_a_record_that_holds_a_stop_as_well_is_said_to(stop, long):
    """After a stop of up to three hours SigenEnergyManager goes on from its
    last record: nothing is missing, and one record holds all of that time."""
    now, off = at("2026-06-10", "12:00"), at("2026-06-10", "07:00")
    on = off + (30 + stop) * MIN
    spans = half_hours(now - 30 * HOUR, off, length=30 * MIN) + [(off, on)] + half_hours(on, now, length=30 * MIN)
    got = said(answered(spans, now, 24), now)
    assert got["missing"] == []
    if long is None:
        assert "long" not in got
    else:
        [one] = got["long"]
        assert one["minutes"] == long and got["data"]["slots"][one["at"]] == record(off, on)


@pytest.mark.parametrize("day,on,minutes", [
    ("2026-06-10", at("2026-06-10", "02:30"), 130), (SPRING, at(SPRING, "03:30"), 130),
    (AUTUMN, at(AUTUMN, "01:35"), 75), (AUTUMN, at(AUTUMN, "01:35", second=True), 135), (AUTUMN, at(AUTUMN, "02:05"), 165),
])
def test_the_minutes_of_a_long_record_are_real_ones(day, on, minutes):
    """From twenty past midnight, over the hour that is skipped or into the one
    that comes twice. The records go out as they were written, one after
    another, and `at` is this one's place among them."""
    now, off = at(day, "09:00"), at(day, "00:20")
    spans = half_hours(off - 30 * HOUR, off, length=30 * MIN) + [(off, on)] + half_hours(on, now)
    got = said(answered(spans, now, 24), now)
    sent, [one] = got["data"]["slots"], got["long"]
    assert one["minutes"] == minutes and got["missing"] == []
    assert sent == [record(a, b) for a, b in spans][-len(sent):] and sent[one["at"]] == record(off, on)


# ── an inverter that is silent ────────────────────────────────────────────

COUNTERS = ("home_kwh", "pv_kwh", "import_kwh", "export_kwh", "charge_kwh", "discharge_kwh")


def silent(since, until):
    """The figures of a house that uses and buys one kWh an hour, while its
    inverter does not answer: the counters stand still, SigenEnergyManager goes
    on writing, and the first record after it holds all that was used since."""
    def figures(began, ended):
        kwh = [(since if since < t < until else t) / HOUR for t in (began, ended)]
        return {**dict.fromkeys(COUNTERS, 0.0), "home_kwh": round(kwh[1] - kwh[0], 2), "import_kwh": round(kwh[1] - kwh[0], 2)}
    return figures


def test_a_silence_is_in_the_record_after_it_and_that_one_begins_with_it():
    """Three half hours of noughts and then two kWh in one: the house used one
    an hour all along, and nothing is missing."""
    now = at("2026-06-10", "12:00")
    reply = answered(half_hours(now - 30 * HOUR, now, length=30 * MIN), now, 24,
                     silent(at("2026-06-10", "08:00"), at("2026-06-10", "09:50")))
    before = copy.deepcopy(reply)
    got = said(reply, now)
    was, sent, [one] = reply["slots"], got["data"]["slots"], got["long"]
    n = one["at"]
    assert reply == before and [r["home_kwh"] for r in was[n - 1:n + 5]] == [0.5, 0.0, 0.0, 0.0, 2.0, 0.5]
    assert got["missing"] == [] and one["minutes"] == 120
    assert sent == was[:n] + [{**was[n + 3], "start": "2026-06-10T08:00:00"}] + was[n + 4:]


def test_a_silence_that_goes_on_is_missing_since_the_last_figures():
    now = at("2026-06-10", "12:00")
    reply = answered(half_hours(now - 30 * HOUR, now, length=30 * MIN), now, 24, silent(at("2026-06-10", "10:00"), now + HOUR))
    got = said(reply, now, "home_kwh")
    assert got["missing"] == [{"at": 45, "after": "2026-06-10T10:00:00", "until": None, "minutes": 120}] and "long" not in got
    assert len(got["data"]["slots"]) == 45 and all(r["home_kwh"] == 0.5 for r in got["data"]["slots"])


def test_a_silence_that_a_long_stop_followed_is_in_no_record():
    """After more than three hours SigenEnergyManager begins afresh."""
    now, off, on = at("2026-06-10", "15:00"), at("2026-06-10", "09:00"), at("2026-06-10", "12:30")
    spans = half_hours(now - 30 * HOUR, now, holes=[(off, on)], length=30 * MIN)
    reply = answered(spans, now, 24, silent(at("2026-06-10", "08:00"), on))
    got = said(reply, now)
    [gap] = got["missing"]
    assert (gap["after"], gap["until"], gap["minutes"]) == ("2026-06-10T08:00:00", "2026-06-10T12:30:00", 270)
    assert "long" not in got and got["data"]["slots"][gap["at"]] in reply["slots"]


@pytest.mark.parametrize("day,since,until", [
    ("2026-06-10", at("2026-06-10", "00:10"), at("2026-06-10", "03:10")),
    (SPRING, at(SPRING, "00:10"), at(SPRING, "03:10")),
    (SPRING, at("2026-03-28", "22:10"), at(SPRING, "02:05")),
    (AUTUMN, at("2026-10-24", "23:10"), at(AUTUMN, "01:40")),
    (AUTUMN, at(AUTUMN, "00:10"), at(AUTUMN, "01:10")),
    (AUTUMN, at(AUTUMN, "00:10"), at(AUTUMN, "01:20", second=True)),
    (AUTUMN, at(AUTUMN, "00:10"), at(AUTUMN, "03:10")),
    (AUTUMN, at(AUTUMN, "01:15"), at(AUTUMN, "01:15", second=True)),
    (AUTUMN, at(AUTUMN, "01:05", second=True), at(AUTUMN, "04:10")),
])
def test_a_silence_on_the_nights_the_clocks_change(day, since, until):
    """The record after it begins where it did in real time, and the times
    written on it say so to whoever reads them again."""
    now = at(day, "09:00")
    spans = half_hours(now - 30 * HOUR, now)
    first, last = min(a for a, b in spans if a > since), min(b for a, b in spans if b >= until)
    reply = answered(spans, now, 24, silent(since, until))
    got = said(reply, now)
    assert got["missing"] == [] and [x["minutes"] for x in got["long"]] == [round((last - first) / MIN)]
    again = said(got["data"], now)
    assert again == {**got, "stamp": again["stamp"]}
    assert round(sum(r["home_kwh"] for r in got["data"]["slots"]), 2) == round(sum(r["home_kwh"] for r in reply["slots"]), 2)


def test_an_older_version_whose_next_record_does_not_hold_it():
    """It sent no start, and wrote noughts for the first half hour of each day."""
    now = at("2026-06-10", "12:00")
    reply = answered(half_hours(now - 30 * HOUR, now, length=30 * MIN), now, 24, silent(0, 0))
    midnight = next(r for r in reply["slots"] if r["start"] == "2026-06-10T00:00:00")
    midnight.update(dict.fromkeys(COUNTERS, 0.0))
    for r in reply["slots"]:
        del r["start"]
    got = said(reply, now)
    assert got["missing"] == [{"at": 25, "after": "2026-06-10T00:00:00", "until": "2026-06-10T00:30:00", "minutes": 30}]
    assert got["data"]["slots"] == [r for r in reply["slots"] if r is not midnight]


@pytest.mark.parametrize("moved", COUNTERS)
def test_a_half_hour_in_which_anything_moved_was_read(moved):
    """A house with the sun, the grid and the battery, or none of them."""
    now = at("2026-06-10", "12:00")
    reply = answered(half_hours(now - 30 * HOUR, now, length=30 * MIN), now, 24, silent(0, 0))
    reply["slots"][30].update({**dict.fromkeys(COUNTERS, 0.0), moved: 0.01})
    got = said(reply, now)
    assert got["data"] == reply and got["missing"] == [] and "long" not in got


@pytest.mark.parametrize("column", COUNTERS[:4])
def test_noughts_beside_a_column_that_was_not_sent_say_nothing(column):
    now = at("2026-06-10", "12:00")
    reply = answered(half_hours(now - 30 * HOUR, now, length=30 * MIN), now, 24,
                     silent(at("2026-06-10", "08:00"), at("2026-06-10", "09:50")))
    for r in reply["slots"]:
        del r[column]
    got = said(reply, now)
    assert got["data"] == reply and got["missing"] == [] and "long" not in got


def test_a_figure_that_is_not_known_costs_no_other_and_four_of_them_are_no_record():
    now = at("2026-06-10", "12:00")
    reply = answered(half_hours(now - 30 * HOUR, now, length=30 * MIN), now, 24, silent(0, 0))
    reply["slots"][30]["home_kwh"] = None
    got = said(reply, now)
    assert got["data"] == reply and got["missing"] == [] and "long" not in got
    reply["slots"][30].update(dict.fromkeys(COUNTERS))
    got = said(reply, now)
    assert got["missing"] == [] and got["long"] == [{"at": 30, "minutes": 60}]
    assert len(got["data"]["slots"]) == len(reply["slots"]) - 1


def test_two_minutes_of_noughts_after_a_restart_by_night_are_no_gap():
    """Too short a time for the counters to move. The next record begins there."""
    now, m = at("2026-06-10", "12:00"), at("2026-06-10", "02:00")
    spans = half_hours(now - 30 * HOUR, m, length=30 * MIN) + [(m, m + 2 * MIN)] + half_hours(m + 2 * MIN, now, length=30 * MIN)
    reply = answered(spans, now, 24, lambda a, b: {**dict.fromkeys(COUNTERS, 0.0), "home_kwh": 0.5 if b - a > 9 * MIN else 0.0})
    got = said(reply, now)
    assert got["missing"] == [] and "long" not in got and all(r["home_kwh"] for r in got["data"]["slots"])
    assert [r["t"] for r in got["data"]["slots"] if r["start"] == "2026-06-10T02:00:00"] == ["2026-06-10T02:32:00"]


# ── days ──────────────────────────────────────────────────────────────────

NOON = at("2026-06-11", "12:00")


def day(text, **more):
    return {"date": text, "pv_kwh": 5.0, "home_kwh": 10.0, "grid_import_kwh": 0.0, "energy_partial": False,
            "energy_unknown": [], **more}


def days(first, last, *without):
    a, b = date.fromisoformat(first), date.fromisoformat(last)
    all_ = [(a + timedelta(days=n)).isoformat() for n in range((b - a).days + 1)]
    return [day(d) for d in all_ if d not in without]


def cut_days(records, now=NOON, **ask):
    return json.loads(ef.cut("daily", {"days": 30, "records": records}, ef.Ask(**ask), now).text)


def test_a_day_with_no_record_is_named_and_not_made_up():
    got = cut_days(days("2026-05-20", "2026-06-10", "2026-06-01", "2026-06-02"))
    assert got["missing"] == ["2026-06-01", "2026-06-02"]
    assert [r["date"] for r in got["data"]["records"]].count("2026-06-01") == 0 and len(got["data"]["records"]) == 20
    assert got["first"] == "2026-05-20" and got["partly"] == []


def test_the_days_since_the_last_record_are_missing_too():
    got = cut_days(days("2026-05-20", "2026-06-07"))
    assert got["missing"] == ["2026-06-08", "2026-06-09", "2026-06-10"], "and today is not over"


@pytest.mark.parametrize("clock_,want", [("00:30", []), ("01:05", ["2026-06-10"])])
def test_yesterday_is_not_missed_before_its_record_can_be_there(clock_, want):
    """It is written in the minutes after midnight."""
    assert cut_days(days("2026-06-01", "2026-06-09"), now=at("2026-06-11", clock_))["missing"] == want


def test_only_the_days_asked_for_are_looked_at():
    records = days("2026-05-01", "2026-06-10", "2026-05-05", "2026-06-06")
    got = cut_days(records, back=((0, 6),))
    assert got["missing"] == ["2026-06-06"] and len(got["data"]["records"]) == 6
    got = cut_days(records, back=((30, 40), (200, 210)))
    assert got["missing"] == ["2026-05-05"], "and none from before the records began"
    assert got["first"] == "2026-05-01"
    for back, want in (((0, 6),), ["2026-06-08", "2026-06-09", "2026-06-10"]), (((7, 13),), []):
        got = cut_days(days("2026-05-01", "2026-06-07"), back=back)
        assert got["missing"] == want, "the days since the last record are the newest week's"


def test_a_figure_nobody_read_is_null_and_not_nought():
    """SigenEnergyManager writes 0.0 in its place and says which it was."""
    records = days("2026-06-08", "2026-06-10")
    records[1].update(pv_kwh=0.0, home_kwh=0.0, energy_partial=True, energy_unknown=["home", "pv"])
    got = cut_days(records)
    assert got["partly"] == [{"date": "2026-06-09", "unread": ["pv_kwh", "home_kwh"]}]
    row = got["data"]["records"][1]
    assert row["home_kwh"] is None and row["pv_kwh"] is None
    assert row["grid_import_kwh"] == 0.0, "a nought that was read stays one"
    assert got["data"]["records"][0]["pv_kwh"] == 5.0
    got = cut_days(records, fields=("pv_kwh",))
    assert got["partly"] == [{"date": "2026-06-09", "unread": ["pv_kwh"]}]
    assert got["data"]["records"][1] == {"date": "2026-06-09", "pv_kwh": None}


def test_a_day_seen_only_in_part_is_named_with_its_figures_left():
    records = days("2026-06-09", "2026-06-10")
    records[0].update(energy_partial=True)
    got = cut_days(records, fields=("pv_kwh",))
    assert got["partly"] == [{"date": "2026-06-09", "unread": []}] and got["data"]["records"][0]["pv_kwh"] == 5.0


IN, OUT = "battery_charge_kwh", "battery_discharge_kwh"


@pytest.mark.parametrize("into,out", [(0.0, 0.0), (0.0, 0.04), (None, None)])
def test_a_day_whose_battery_was_not_recorded_says_so(into, out):
    """The level went from 40% to 90%, and next to nothing went in or out. An
    older version wrote a summer of such days, and marked none of them."""
    records = days("2026-06-09", "2026-06-10")
    records[0].update({IN: into, OUT: out, "peak_soc": 90.0, "min_soc": 40.0})
    got = cut_days(records)
    assert got["partly"] == [{"date": "2026-06-09", "unread": [IN, OUT]}]
    assert got["data"]["records"][0] == {**records[0], IN: None, OUT: None}, "and its other figures stay"
    got = cut_days(records, fields=("pv_kwh", OUT))
    assert got["partly"] == [{"date": "2026-06-09", "unread": [OUT]}]
    assert got["data"]["records"][0] == {"date": "2026-06-09", "pv_kwh": 5.0, OUT: None}
    assert cut_days(records, fields=("pv_kwh",))["partly"] == [], "nothing the page asked for is in doubt"


@pytest.mark.parametrize("low,lost", [(44.0, True), (45.0, True), (45.1, False), (46.0, False)])
def test_a_level_that_moved_by_five_per_cent_needs_energy_beside_it(low, lost):
    got = cut_days([day("2026-06-10", **{IN: 0.0, OUT: 0.0, "peak_soc": 50.0, "min_soc": low})])
    assert got["partly"] == ([{"date": "2026-06-10", "unread": [IN, OUT]}] if lost else [])


@pytest.mark.parametrize("why,figures", [
    ("a battery that moved a little less than 5%", {IN: 0.0, OUT: 0.0, "peak_soc": 50.0, "min_soc": 46.0}),
    ("no battery", {IN: 0.0, OUT: 0.0, "peak_soc": 0.0, "min_soc": 0.0}),
    ("no level read all day: the two are as the day began", {IN: 0.0, OUT: 0.0, "peak_soc": 0.0, "min_soc": 100.0}),
    ("a level that is not known", {IN: 0.0, OUT: 0.0, "peak_soc": None, "min_soc": 40.0}),
    ("the other level", {IN: 0.0, OUT: 0.0, "peak_soc": 90.0, "min_soc": None}),
    ("an older version that sends no level", {IN: 0.0, OUT: 0.0}),
    ("a day it only gave", {IN: 0.0, OUT: 5.0, "peak_soc": 90.0, "min_soc": 40.0}),
    ("a day it only took", {IN: 5.0, OUT: 0.0, "peak_soc": 90.0, "min_soc": 40.0}),
])
def test_a_nought_of_the_battery_that_was_read_stays_one(why, figures):
    records = [day("2026-06-10", **figures)]
    got = cut_days(records)
    assert got["partly"] == [] and got["data"]["records"] == records, why


def test_a_house_whose_records_have_no_battery_in_them_is_given_none():
    got = cut_days([day("2026-06-10", peak_soc=90.0, min_soc=40.0)])
    assert got["partly"] == [] and got["data"]["records"] == [day("2026-06-10", peak_soc=90.0, min_soc=40.0)]


def test_where_the_battery_manager_marks_one_of_the_two_the_other_was_read():
    """All day it only took: what went out is a true nought."""
    got = cut_days([day("2026-06-10", **{IN: 0.0, OUT: 0.0, "peak_soc": 90.0, "min_soc": 40.0,
                                         "energy_unknown": ["batteryCharge"]})])
    assert got["partly"] == [{"date": "2026-06-10", "unread": [IN]}]
    assert got["data"]["records"][0][IN] is None and got["data"]["records"][0][OUT] == 0.0


def test_an_older_version_marks_no_day_and_none_is_marked():
    records = [{"date": r["date"], "pv_kwh": 5.0} for r in days("2026-06-01", "2026-06-10")]
    got = cut_days(records, fields=("pv_kwh",))
    assert got["partly"] == [] and got["missing"] == [] and len(got["data"]["records"]) == 10


@pytest.mark.parametrize("marks", [None, 7, "home", {"home": 1}, [None, {}, "gas"]])
def test_marks_that_are_not_a_list_of_names_mark_nothing(marks):
    got = cut_days([day("2026-06-10", energy_unknown=marks)])
    assert got["partly"] == [] and got["data"]["records"][0]["home_kwh"] == 10.0


@pytest.mark.parametrize("records", [[], None, [{"pv_kwh": 1.0}], [{"date": "soon"}]])
def test_a_house_with_no_days_yet(records):
    got = cut_days(records)
    assert got["data"]["records"] == [] and got["first"] is None and got["missing"] == [] and got["partly"] == []


# ── whose clock ───────────────────────────────────────────────────────────

@pytest.fixture
def this_mac(monkeypatch):
    """Sets the zone this computer is in, as the plugin finds it."""
    def set_(zone):
        monkeypatch.setenv("TZ", zone)
        time.tzset()
    yield set_
    monkeypatch.undo()
    time.tzset()


ANYWHERE = pytest.mark.parametrize("zone", ["Europe/London", "Europe/Amsterdam", "America/New_York", "Asia/Kolkata"])


@ANYWHERE
@pytest.mark.parametrize("day_", ["2026-06-10", SPRING, AUTUMN])
def test_the_half_hours_are_in_british_time_whatever_clock_this_mac_goes_by(this_mac, zone, day_):
    """SigenEnergyManager writes them so. By a Mac's own clock an hour was
    missing on the Continent, at every hour of the day."""
    this_mac(zone)
    now = at(day_, "09:00")
    spans = half_hours(now - 30 * HOUR, now)
    assert missing(answered(spans, now, 24), now) == []
    holes = [(now - 20 * HOUR, now - 18 * HOUR), (at(day_, "00:20"), at(day_, "02:50"))]
    got = missing(answered(half_hours(now - 30 * HOUR, now, holes=holes), now, 24), now)
    assert [g["minutes"] for g in got] == [120, {SPRING: 90, AUTUMN: 210}.get(day_, 150)]


@ANYWHERE
@pytest.mark.parametrize("clock_,want", [("00:30", []), ("01:05", ["2026-06-10"])])
def test_a_day_is_over_at_its_own_midnight_and_not_at_this_macs(this_mac, zone, clock_, want):
    this_mac(zone)
    assert cut_days(days("2026-06-01", "2026-06-09"), now=at("2026-06-11", clock_))["missing"] == want


def test_a_mac_that_does_not_know_the_zones_goes_by_its_own_clock(this_mac, monkeypatch):
    monkeypatch.setattr(ef, "MANAGERS_ZONE", None)
    this_mac("Europe/London")
    now = at(AUTUMN, "09:00")
    spans = half_hours(now - 30 * HOUR, now, holes=[(at(AUTUMN, "00:20"), at(AUTUMN, "02:50"))])
    assert [g["minutes"] for g in missing(answered(spans, now, 24), now)] == [210]
    assert cut_days(days("2026-06-01", "2026-06-09"), now=at("2026-06-11", "01:05"))["missing"] == ["2026-06-10"]
