#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_heating_record.py
# Description: heating_record.py: what EvoHomeControl writes for the Heating page, checked
#              before a page sees it. Every field may be missing, of the wrong kind or left
#              over from a controller that has stopped or been put back to an older version.
#              Every name and figure is made up.
# Author:      CliveS & Claude Opus 5.6
# Date:        23-12-2026
# Version:     1.0
import json

import pytest
from conftest import bare_plugin, load_plugin_module

bare_plugin()                       # puts the plugin's folder on the path
import heating_record  # noqa: E402

NOW = 1_800_000_000.0
HOUR = 3600


def record(**changes):
    raw = {"version": 1, "at": int(NOW) - 120, "every": 5,
           "rooms": [{"id": 11, "room": "Study", "why": "warm", "temp": 17.0, "rule": "mild"},
                     {"id": 12, "room": "Porch", "why": "sliding door", "temp": 12.0, "rule": "sliding door", "firm": True}],
           "boost": [{"id": 11, "room": "Study", "temp": 22.0}],
           "summer": {"enabled": True, "season": False, "now": False, "first": [6, 1], "back": [10, 9],
                      "off": NOW + 160 * 86400, "on": NOW + 290 * 86400},
           "morning": {"id": 11, "temp": 22.0, "from": NOW + 5 * HOUR, "until": NOW + 9 * HOUR, "on": False, "waits": False},
           "floor": None, "floorId": 21, "bothOut": -4}
    raw.update(changes)
    return raw


def test_all_of_it_as_the_page_wants_it():
    assert heating_record.for_page(record(), NOW) == {
        "checkedAt": NOW - 120,
        "reasons": [{"id": 11, "temp": 17.0, "why": "warm", "rule": "mild"},
                    {"id": 12, "temp": 12.0, "why": "sliding door", "rule": "sliding door", "firm": True}],
        "boostFor": [{"id": 11, "temp": 22.0, "room": "Study"}],
        "bothOut": -4.0, "floorId": 21,
        "summer": {"enabled": True, "first": [6, 1], "back": [10, 9], "now": False, "off": NOW + 160 * 86400, "on": NOW + 290 * 86400},
        "morning": {"id": 11, "temp": 22.0, "from": NOW + 5 * HOUR, "until": NOW + 9 * HOUR, "on": False, "waits": False}}


@pytest.mark.parametrize("raw", [None, [], "x", 5, True, {}, {"at": None}, {"rooms": 3, "boost": {}, "summer": []}])
def test_what_is_no_record_says_nothing(raw):
    assert heating_record.for_page(raw, NOW) == {}


@pytest.mark.parametrize("age, every, fresh", [(0, 5, True), (900, 5, True), (901, 5, False), (3900, 30, True),
                                               (3901, 30, False), (7200, 60, True), (7201, 60, False),
                                               (-60, 5, True), (-61, 5, False)])
def test_a_record_that_is_no_longer_written_keeps_only_what_does_not_age(age, every, fresh):
    """Two checks missed and five minutes, and never more than two hours."""
    got = heating_record.for_page(record(at=NOW - age, every=every), NOW)
    assert ("reasons" in got) is fresh and ("morning" in got) is fresh and ("checkedAt" in got) is fresh
    assert ("now" in got["summer"]) is ("off" in got["summer"]) is ("floorId" in got) is ("bothOut" in got) is fresh
    assert got["boostFor"] and got["summer"]["first"] == [6, 1]


@pytest.mark.parametrize("every", [0, -5, 61, 1e9, None, "x", True, float("nan")])
def test_a_time_between_checks_that_cannot_be_right_is_not_believed(every):
    assert "reasons" not in heating_record.for_page(record(every=every), NOW)


def test_an_entry_that_is_not_right_is_left_out_and_the_rest_stand():
    rooms = [{"id": 11, "why": "", "temp": 17}, None, {"id": "x", "why": "", "temp": 1}, {"id": 0, "why": "", "temp": 1},
             {"id": True, "why": "", "temp": 1}, {"id": 13, "why": "", "temp": 90}, {"id": 14, "why": None, "temp": 9},
             {"id": 15, "why": "", "temp": float("nan")}, {"id": 16, "why": "w" * 90, "temp": 9, "secret": "never passed on"}]
    got = heating_record.for_page(record(rooms=rooms), NOW)["reasons"]
    assert [r["id"] for r in got] == [11, 16]
    assert got[1] == {"id": 16, "temp": 9.0, "why": "w" * 40}


def test_the_longest_reason_arrives_whole():
    """Cut at 24 letters it was a word that no page knows, and the reason was gone."""
    long = "conservatory window and door"
    rooms = [{"id": 11, "why": long, "rule": long, "temp": 8}]
    assert heating_record.for_page(record(rooms=rooms), NOW)["reasons"] == [{"id": 11, "why": long, "rule": long, "temp": 8.0}]


def test_what_stands_behind_a_setting():
    """The rule, a hold that no hand can end, the end of a cancelled boost's, and a guest's figure."""
    def one(**more):
        return heating_record.for_page(record(rooms=[{"id": 11, "why": "", "temp": 12, **more}]), NOW)["reasons"][0]
    plain = {"id": 11, "why": "", "temp": 12.0}
    assert one() == plain                                                   # an older controller says none of it
    assert one(rule="away", firm=True, until=NOW + HOUR, guest=19) == {**plain, "rule": "away", "firm": True, "until": NOW + HOUR, "guest": 19.0}
    assert one(guest=0) == {**plain, "guest": 0.0}
    for bad in ({"rule": 3}, {"firm": "yes"}, {"firm": 1}, {"until": NOW - 1}, {"until": NOW + 3 * 86400}, {"until": "soon"}, {"guest": 41}, {"guest": None}, {"guest": True}):
        assert one(**bad) == plain, bad
    assert one(asked=NOW - 30) == {**plain, "asked": NOW - 30}               # since when the radiator has not answered (1.36.1)
    for bad in (NOW + 3600, NOW - 3 * 86400, "a while ago", None, True):
        assert one(asked=bad) == plain, bad


def test_the_turns_of_the_summer_and_what_a_house_with_nobody_in_takes_off():
    def summer(**more):
        return heating_record.for_page(record(summer={**record()["summer"], **more}), NOW)["summer"]
    assert summer(off=NOW + 60)["off"] == NOW + 60
    for bad in (NOW - 1, NOW + 401 * 86400, None, "1 June", True):
        assert "off" not in summer(off=bad) and "on" not in summer(on=bad), bad
    assert "off" not in summer(now="no")                                    # it does not say whether it is off now
    for given, got in ((0, 0), (-4, -4.0), (4, 0), (-11, 0), (None, 0), ("x", 0), (True, 0)):
        assert heating_record.for_page(record(bothOut=given), NOW)["bothOut"] == got, given


@pytest.mark.parametrize("given", [None, 0, -3, "x", True, 1.0e15])
def test_a_floor_without_a_number_is_none(given):
    got = heating_record.for_page(record(floorId=given), NOW)
    assert "floorId" not in got and got["reasons"]


def test_the_floors_window():
    run = {**record()["morning"], "from": NOW - HOUR}
    for given, got in (("open", "open"), ("shut", "shut"), ("unknown", "unknown"), ("ajar", None), (None, None), (3, None)):
        assert heating_record.for_page(record(floor={**run, "window": given}), NOW)["floor"].get("window") == got


def test_a_room_is_named_in_forty_letters_at_most():
    boost = [{"id": 11, "room": "R" * 90, "temp": 22}, {"id": 12, "temp": 21}]
    assert [b["room"] for b in heating_record.for_page(record(boost=boost), NOW)["boostFor"]] == ["R" * 40, ""]


@pytest.mark.parametrize("change", [{"until": NOW}, {"until": NOW + 5 * HOUR}, {"from": None}, {"from": "6am"}, {"until": NOW + 40 * 86400}, {"temp": None}, {"id": None}])
def test_a_morning_that_is_over_or_cannot_be_is_none(change):
    morning = {**record()["morning"], **change}
    assert "morning" not in heating_record.for_page(record(morning=morning), NOW)


def test_one_that_is_on_or_waits_says_so():
    run = {**record()["morning"], "from": NOW - HOUR, "on": True}
    assert heating_record.for_page(record(floor=run), NOW)["floor"]["on"] is True
    assert heating_record.for_page(record(floor={**run, "on": "yes", "waits": 1}), NOW)["floor"] == {**run, "on": False, "waits": False}


@pytest.mark.parametrize("change", [{"first": [13, 1]}, {"first": [6]}, {"first": "June"}, {"back": [10, 0]}, {"enabled": "yes"}, {"back": None}])
def test_dates_that_cannot_be_are_no_season(change):
    assert "summer" not in heating_record.for_page(record(summer={**record()["summer"], **change}), NOW)


def test_the_file_missing_damaged_or_half_written(tmp_path):
    assert heating_record.read(str(tmp_path), NOW) == {}
    path = tmp_path / heating_record.FILE_NAME
    for text in ("", "{", "\x00\x00", "[1, 2"):
        path.write_text(text, encoding="utf-8")
        assert heating_record.read(str(tmp_path), NOW) == {}
    path.write_bytes(b"\xff\xfe{}")
    assert heating_record.read(str(tmp_path), NOW) == {}
    path.write_text(json.dumps(record()), encoding="utf-8")
    assert heating_record.read(str(tmp_path), NOW)["reasons"][1]["why"] == "sliding door"


def test_the_status_reply_carries_it_beside_the_timers(tmp_path, monkeypatch):
    """The two files stand side by side, and a record that cannot be read costs the timers nothing."""
    mod = load_plugin_module()
    monkeypatch.setattr(mod.indigo.server, "getInstallFolderPath", lambda: str(tmp_path))
    monkeypatch.setattr(mod.time, "time", lambda: NOW)
    folder = tmp_path / "Preferences/Plugins/com.clives.indigoplugin.evohomecontrol"
    folder.mkdir(parents=True)
    (folder / "plugin_state.json").write_text(json.dumps({"timed_boost_active": False, "summer_force_active": False}))
    timers = {"boostExpiry": None, "boostHours": 0, "boostRooms": [], "handHolds": [], "summerExpiry": None}
    p = bare_plugin()
    assert p._read_evo_timers() == timers
    (folder / heating_record.FILE_NAME).write_text("{half")
    assert p._read_evo_timers() == timers
    (folder / heating_record.FILE_NAME).write_text(json.dumps(record()))
    got = p._read_evo_timers()
    assert got["reasons"][0]["id"] == 11 and got["summer"]["back"] == [10, 9]
    assert {k: got[k] for k in timers} == timers
    assert not set(heating_record.for_page(record(), NOW)) & set(timers), "neither file may speak for the other"
