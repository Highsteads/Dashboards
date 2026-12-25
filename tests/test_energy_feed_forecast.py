#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_energy_feed_forecast.py
# Description: The day's first solar forecast, kept by the plugin (energy_feed.py,
#              F-036): SigenEnergyManager rewrites its forecast every half hour,
#              so "on forecast" compared the day with a forecast that already
#              knew how it went. Kept once a day, with no page open too; not
#              yesterday's, which the status still has just after midnight, by
#              SigenEnergyManager's own day whatever clock the Mac goes by; not
#              lost at a restart; and one that comes late says so.
# Author:      CliveS & Claude Opus 5.6
# Date:        24-12-2026
# Version:     1.0

import json
import os
import stat
import sys
import time
from datetime import datetime, timedelta
from types import SimpleNamespace
from zoneinfo import ZoneInfo

import pytest
from conftest import SP, answered, bare_plugin, load_plugin_module

if SP not in sys.path:
    sys.path.insert(0, SP)
load_plugin_module()
import energy_feed as ef  # noqa: E402

DAY = {"00:00": 0.0, "07:00": 0.0, "08:00": 0.5, "12:00": 5.0, "16:00": 2.5, "23:00": 0.0}


def status(hours=DAY, total=8.0, left=8.0, **more):
    return {"hourly_forecast": hours, "solar": {"today_kwh": total, "remaining_kwh": left}, **more}


@pytest.fixture
def clock(monkeypatch):
    class Clock:
        now = datetime(2026, 6, 10, 0, 50)

        def set(self, text):
            self.now = datetime.fromisoformat(text)
    c = Clock()

    class Fake(datetime):
        @classmethod
        def now(cls, tz=None):
            return c.now
    monkeypatch.setattr(ef, "datetime", Fake)
    return c


@pytest.fixture
def plug(clock, tmp_path):
    """A plugin whose battery manager answers `plug.says`; look() is one page asking."""
    p, asked = bare_plugin(), []
    p.says, p.asked = status(), asked
    p._refuse_reflector = lambda action: None
    p._sigen_available = lambda: True
    p._open_since_path = lambda: str(tmp_path / "open_since.json")

    def fetch(url):
        asked.append(url)
        if isinstance(p.says, Exception):
            raise p.says
        return json.dumps(p.says)
    p._sigen_fetch = fetch
    p._savings_ask = lambda again: None
    p._start_offpath_workers()

    class Ask:
        props = {"request_body": json.dumps({"path": "status", "part": "live"})}

    def look(who=p):
        who._offpath()["cache"].clear()
        return json.loads(answered(lambda: who.handleSigenApi(Ask()))["content"])["data"]["first_forecast"]
    p.look = look
    yield p
    p._stop_offpath_workers()


def test_an_answer_that_comes_late_is_waited_for_as_a_page_does(plug):
    """These tests asked once, and one of them failed when the Mac was busy."""
    at_once = plug._sigen_fetch
    plug._sigen_fetch = lambda url: time.sleep(plug.SIGEN_WAIT * 2) or at_once(url)
    assert plug.look()["kwh"] == 8.0
    assert len(plug.asked) == 1, "asked again of the plugin, and once of the battery manager"


def restarted(p):
    """The same house, and another run of the plugin."""
    q = bare_plugin()
    for name in ("_refuse_reflector", "_sigen_available", "_open_since_path", "_sigen_fetch"):
        setattr(q, name, getattr(p, name))
    q._start_offpath_workers()
    return q


# ── once a day, and then left alone ───────────────────────────────────────

def test_the_first_of_the_day_is_kept_and_the_later_ones_are_not(plug, clock):
    want = {"date": "2026-06-10", "seen": "00:50", "kwh": 8.0, "hours": DAY, "late": False}
    assert plug.look() == want
    for at, total, left in (("2026-06-10T09:00", 6.5, 6.0), ("2026-06-10T14:00", 3.0, 0.5), ("2026-06-10T23:59", 2.0, 0.0)):
        clock.set(at)
        plug.says = status({**DAY, "12:00": 1.0}, total, left)
        assert plug.look() == want, at


def test_its_figures_are_the_battery_managers_own(plug):
    """Neither added up nor rounded: 7.96 is what it said, not the sum of the hours."""
    plug.says = status({"08:00": 0.333, "12:00": 7.666}, 7.96, 7.96)
    got = plug.look()
    assert got["kwh"] == 7.96 and got["hours"] == {"08:00": 0.333, "12:00": 7.666}


def test_a_new_day_begins_with_none_and_then_has_its_own(plug, clock):
    plug.look()
    clock.set("2026-06-11T00:00")
    assert plug.look() is None, "yesterday's is not today's"
    clock.set("2026-06-11T00:45")
    plug.says = status({"09:00": 3.0}, 3.0, 3.0)
    assert plug.look() == {"date": "2026-06-11", "seen": "00:45", "kwh": 3.0, "hours": {"09:00": 3.0}, "late": False}


# ── not yesterday's ───────────────────────────────────────────────────────

def test_yesterdays_is_not_taken_for_todays_just_after_midnight(plug, clock):
    """Until its first fetch of the new day SigenEnergyManager still sends the
    old forecast. It has no date on it, and nothing of it is still to come."""
    plug.says = status({"08:00": 9.0}, 9.0, 0.0)
    for at in ("2026-06-10T00:05", "2026-06-10T00:44", "2026-06-10T00:46", "2026-06-10T07:59"):
        clock.set(at)
        assert plug.look() is None, at
    clock.set("2026-06-10T07:59")
    plug.says = status()
    assert plug.look()["kwh"] == 8.0


def test_nothing_is_kept_in_the_first_minutes_however_right_it_looks(plug, clock):
    """In December the whole of a day can be less than the rounding."""
    plug.says = status({"11:00": 0.1}, 0.1, 0.0)
    clock.set("2026-06-10T00:20")
    assert plug.look() is None


@pytest.mark.parametrize("left,kept", [(8.0, True), (7.9, True), (8.1, True), (7.7, False), (8.3, False)])
def test_all_of_it_must_be_still_to_come_until_the_sun_is_due(plug, left, kept):
    """Both figures come rounded to a tenth, so they may stand one apart. Of
    one that has 0.3 kWh behind it some of the day is gone."""
    plug.says = status(DAY, 8.0, left)
    assert (plug.look() is not None) is kept


@pytest.fixture
def amsterdam(monkeypatch):
    """A Mac on the Continent: set what its clock shows."""
    class Mac(datetime):
        @classmethod
        def now(cls, tz=None):
            return cls.here.astimezone(tz) if tz else cls.here.replace(tzinfo=None)

    def shows(text):
        Mac.here = datetime.fromisoformat(text).replace(tzinfo=ZoneInfo("Europe/Amsterdam"))
    monkeypatch.setattr(ef, "datetime", Mac)
    return shows


def test_the_day_is_sigenenergymanagers_and_not_this_macs(plug, amsterdam):
    """Its days are British. At ten to one in Amsterdam it has ten minutes of
    the old one to go, and in December that can hold less than the rounding."""
    amsterdam("2026-12-10T00:50")
    plug.says = status({"11:00": 0.1}, 0.1, 0.0)
    got = plug.look()
    assert got["date"] == "2026-12-09" and got["late"] is True
    amsterdam("2026-12-10T01:50")
    plug.says = status({"11:00": 2.0}, 2.0, 2.0)
    assert plug.look() == {"date": "2026-12-10", "seen": "00:50", "kwh": 2.0, "hours": {"11:00": 2.0}, "late": False}


def test_the_beat_goes_by_that_day_too(plug, amsterdam):
    beats = []
    plug._offpath_get = lambda *what, **how: beats.append(what)
    plug._energy_first().kept = {**GOOD, "date": "2026-12-09"}
    amsterdam("2026-12-10T00:50")
    plug._energy_tick()
    assert beats == [], "the day it has is not over"
    amsterdam("2026-12-10T01:50")
    plug._energy_tick()
    assert len(beats) == 1


@pytest.mark.parametrize("day", ["2026-03-29", "2026-10-25"])
def test_the_nights_the_clocks_change(plug, clock, day):
    clock.set(f"{day}T00:30")
    assert plug.look() is None
    clock.set(f"{day}T00:46")
    first = plug.look()
    assert first["date"] == day and first["seen"] == "00:46"
    clock.set(f"{day}T01:30")                               # in autumn it is this twice
    plug.says = status({"08:00": 1.0}, 1.0, 1.0)
    assert plug.look() == first
    clock.set((datetime.fromisoformat(day) + timedelta(days=1, minutes=50)).isoformat())
    assert plug.look()["kwh"] == 1.0


# ── none yet, and one that comes late ─────────────────────────────────────

@pytest.mark.parametrize("says", [
    status({}), status(None), {}, {"solar": None}, status([1]), status({"8am": 1.0}), status({"08:00": "a lot"}),
    status({"08:00": None}), status({"24:00": 1.0}),
])
def test_no_forecast_is_none_and_does_not_stop_a_later_one(plug, clock, says):
    plug.says = says
    assert plug.look() is None
    clock.set("2026-06-10T03:30")
    plug.says = status()
    got = plug.look()
    assert got["seen"] == "03:30" and got["late"] is False


def test_one_that_comes_after_the_sun_is_up_says_so(plug, clock):
    """It is the first there was, and it is not a morning's forecast."""
    plug.says = status({})
    assert plug.look() is None
    clock.set("2026-06-10T10:10")
    plug.says = status(DAY, 8.0, 6.5)
    got = plug.look()
    assert got["late"] is True and got["seen"] == "10:10" and got["kwh"] == 8.0
    clock.set("2026-06-10T08:00")
    assert plug.look() == got


def test_it_is_late_from_the_first_hour_with_sun_in_it(plug, clock):
    clock.set("2026-06-10T07:59")
    assert ef.FirstForecast().note(status(), clock.now)
    for at, late in (("07:59", False), ("08:00", True)):
        first = ef.FirstForecast()
        first.note(status(), datetime.fromisoformat(f"2026-06-10T{at}"))
        assert first.kept["late"] is late, at


def test_a_day_without_sun_is_a_forecast_like_any_other(plug, clock):
    plug.says = status({"08:00": 0.0, "12:00": 0.0}, 0.0, 0.0)
    clock.set("2026-06-10T13:00")
    got = plug.look()
    assert got["kwh"] == 0.0 and got["late"] is False


def test_an_older_version_that_does_not_say_what_is_still_to_come(plug):
    plug.says = {"hourly_forecast": DAY, "solar": {"today_kwh": 8.0}}
    assert plug.look()["kwh"] == 8.0


def test_a_total_that_is_not_known_is_null(plug):
    plug.says = {"hourly_forecast": DAY}
    got = plug.look()
    assert got["kwh"] is None and got["hours"] == DAY


def test_a_later_battery_manager_that_keeps_its_own_is_believed(plug):
    plug.says = status(first_forecast={"theirs": 1})
    assert plug.look() == {"theirs": 1}


# ── a restart, and the file ───────────────────────────────────────────────

def test_a_restart_does_not_lose_it(plug, clock, tmp_path):
    first = plug.look()
    clock.set("2026-06-10T15:00")
    plug.says = status({"08:00": 1.0}, 1.0, 0.0)
    again = restarted(plug)
    try:
        assert plug.look(again) == first
    finally:
        again._stop_offpath_workers()
    kept = tmp_path / "first_forecast.json"
    assert stat.S_IMODE(os.stat(kept).st_mode) == 0o600
    assert sorted(f.name for f in tmp_path.iterdir()) == ["first_forecast.json"], "and no half-written one beside it"


def test_a_restart_on_another_day_does_not_bring_yesterdays_back(plug, clock):
    plug.look()
    clock.set("2026-06-11T00:10")
    again = restarted(plug)
    try:
        assert plug.look(again) is None
    finally:
        again._stop_offpath_workers()


GOOD = {"v": 1, "date": "2026-06-10", "seen": "00:50", "kwh": 7.0, "hours": {"08:00": 7.0}, "late": False}


@pytest.mark.parametrize("text", [
    "", "{", "[]", "null", "7", json.dumps({**GOOD, "v": 2}), json.dumps({**GOOD, "date": "today"}),
    json.dumps({**GOOD, "date": None}), json.dumps({**GOOD, "hours": {}}), json.dumps({**GOOD, "hours": {"08:00": "x"}}),
    json.dumps({**GOOD, "seen": 5}), json.dumps({k: v for k, v in GOOD.items() if k != "late"}), "\udcff",
])
def test_a_file_that_cannot_be_read_is_no_forecast_and_no_fault(plug, tmp_path, text):
    (tmp_path / "first_forecast.json").write_bytes(text.encode("utf-8", "surrogateescape"))
    assert plug.look()["kwh"] == 8.0, "the day's is taken afresh"


def test_the_file_is_read_as_it_was_written(plug, tmp_path):
    (tmp_path / "first_forecast.json").write_text(json.dumps(GOOD))
    assert plug.look() == {k: v for k, v in GOOD.items() if k != "v"}


def test_a_file_that_cannot_be_written_costs_nobody_the_status(plug, clock, monkeypatch):
    lines = []
    monkeypatch.setattr(ef, "log", lambda m, level="INFO": lines.append((level, m)))
    plug._open_since_path = lambda: "/dev/null/nowhere/open_since.json"
    assert plug.look()["kwh"] == 8.0
    clock.set("2026-06-10T09:00")
    assert plug.look()["kwh"] == 8.0
    assert len(lines) == 1 and lines[0][0] == "WARNING", lines


# ── with no page open ─────────────────────────────────────────────────────

def wait_for(what):
    deadline = time.time() + 5
    while not what() and time.time() < deadline:
        time.sleep(0.01)
    assert what()


def test_the_plugins_own_beat_catches_it_and_then_asks_no_more(plug, clock):
    clock.set("2026-06-10T00:30")
    plug._energy_tick()
    assert plug.asked == [], "it is too early for today's"
    clock.set("2026-06-10T00:45")
    plug._energy_tick()
    wait_for(lambda: plug._energy_first().kept)
    assert len(plug.asked) == 1 and plug.asked[0].endswith("/api/status")
    for minute in range(46, 60):
        clock.set(f"2026-06-10T00:{minute}")
        plug._energy_next_look = 0
        plug._energy_tick()
    assert len(plug.asked) == 1
    clock.set("2026-06-10T12:00")
    plug.says = status({"08:00": 1.0}, 1.0, 0.0)
    assert plug.look()["seen"] == "00:45", "and a page that opens at noon has it"


def test_the_beat_looks_again_every_half_hour_until_there_is_one(plug, clock, monkeypatch):
    now = [1000.0]
    monkeypatch.setattr(ef, "time", SimpleNamespace(time=lambda: now[0]))
    plug._offpath_get = lambda key, make, ttl, wait=None, lane=None: plug.asked.append((key, wait, lane)) or ("pending", None)
    for _ in range(130):                                    # 65 minutes of beats
        plug._energy_tick()
        now[0] += 30
    assert plug.asked == [("energy:status", 0, "sigen")] * 3, "and never waits, nor holds the pages' lane up"


def test_the_beat_asks_nobody_in_a_house_without_a_battery_manager(plug):
    plug._sigen_available = lambda: False
    plug._energy_tick()
    assert plug.asked == []


def test_the_beat_outlives_a_battery_manager_that_does_not_answer(plug):
    plug.says = OSError("Connection refused")
    plug._energy_tick()
    wait_for(lambda: plug.asked and not plug._offpath()["waiters"])
    plug.says, plug._energy_next_look = status(), 0
    plug._offpath()["fail"].clear()                         # half an hour later nobody is told of it any more
    plug._energy_tick()
    wait_for(lambda: plug._energy_first().kept)


def test_the_plugins_loop_has_the_beat_in_it():
    from conftest import plugin_source
    assert plugin_source().count("self._energy_tick)") == 1
