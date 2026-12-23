#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_room_air.py
# Description: Home Insights' rooms (F-008). Which devices tell a room's
#              temperature, held to the pages' own rule by the cases in
#              lib/room_air_cases.json; then the whole check over a small SQL
#              Logger: each thermometer against its own record, on the days
#              whose timetable had the same figure, and nothing said of a room
#              that is warm or cold because its heating was asked for it.
# Author:      CliveS & Claude Opus 5.6
# Date:        23-12-2026
# Version:     1.0

import json
import sqlite3
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace

import pytest
from conftest import bare_plugin, load_plugin_module

load_plugin_module()
import history_db  # noqa: E402
import insights_mixin  # noqa: E402
import room_air  # noqa: E402

CASES = json.loads((Path(__file__).parent / "lib" / "room_air_cases.json").read_text(encoding="utf-8"))


def _at(text):
    return datetime.fromisoformat(text)


def _device(entry):
    states = dict(entry["states"])
    if "seen" in entry:
        states["lastSeen"] = entry["seen"]
    if "measured" in entry:
        states["temperatureSeenEpoch"] = _at(entry["measured"]).timestamp() if entry["measured"] else 0
    return SimpleNamespace(id=entry["id"], name=entry.get("name", f"Dev {entry['id']}"), states=states,
                           enabled=entry.get("enabled", True), errorState=entry.get("errorState", ""))


# ── the pages' rule, in Python ───────────────────────────────────────────────

@pytest.mark.parametrize("case", CASES["rooms"], ids=lambda c: c["why"])
def test_a_rooms_thermometers_are_the_floor_plans(case):
    by_id = {e["id"]: _device(e) for e in case["devices"]}
    got = room_air.thermometers("Room", case, by_id.get, _at(CASES["now"]).timestamp(), case.get("notRoomTemp", ()))
    assert [[name, round(sum(t for _, t, _ in air) / len(air) + 1e-7, 1)] for name, air, _ in got] == case["expect"]


@pytest.mark.parametrize("case", CASES["plans"], ids=lambda c: c["why"])
def test_a_timetable_is_read_as_the_radiator_card_reads_it(case):
    week = room_air.week_of(SimpleNamespace(states={"timetableData": json.dumps(CASES["timetable"])}))
    assert room_air.plan_at(week, _at(case["at"])) == case["want"]


@pytest.mark.parametrize("text", [None, "", "not json", "[]", "{}", '{"0": []}', '{"0": 5}', "7"])
def test_no_timetable_is_no_plan(text):
    week = room_air.week_of(SimpleNamespace(states={"timetableData": text}))
    assert week is None and room_air.plan_at(week, _at(CASES["now"])) is None


@pytest.mark.parametrize("case", CASES["heating"], ids=lambda c: c["why"])
def test_a_radiator_that_asks_for_heat(case):
    assert room_air.heating(SimpleNamespace(states=case["states"])) is case["want"]


# ── the whole check, over a small SQL Logger ─────────────────────────────────

NOW = datetime(2026, 3, 20, 14, 30)                    # a Friday; no clocks change in the fortnight before it
SAME = json.dumps({str(d): [[0, 20]] for d in range(7)})        # 20 degrees, day and night


def _sensor(dev_id, reads, **states):
    return SimpleNamespace(id=dev_id, name=f"Sensor {dev_id}", enabled=True, errorState="", pluginId="x", batteryLevel=None,
                           states={"temperature": reads, "tempAndHumiditySampling": "custom", **states})


def _radiator(dev_id, reads=20, asked=20, name="Radiator", **states):
    return SimpleNamespace(id=dev_id, name=name, enabled=True, errorState="", pluginId="x", batteryLevel=None,
                           states={"temperatureInput1": reads, "setpointHeat": asked, "timetableData": SAME, **states})


def _fortnight(usual, days=range(1, 15), each=4, hour=14):
    """Readings of `usual` (a figure, or one for each day by its date) at this
    hour on the days before."""
    # From half past, as NOW is: where the clocks are half an hour off, five past is another hour.
    return [(datetime(2026, 3, 20, hour, 30 + m) - timedelta(days=d), usual((NOW - timedelta(days=d)).date()) if callable(usual) else usual)
            for d in days for m in range(each)]


@pytest.fixture
def house(monkeypatch, tmp_path):
    """house(devices, {id: readings}, rooms, ...) -> the reply. A valve's
    readings are kept under temperatureinput1, any other under temperature."""
    def run(devices, record, rooms, boost=None, holds=(), store=None, now=NOW):
        path = tmp_path / f"h{len(list(tmp_path.iterdir()))}.sqlite"
        db = sqlite3.connect(path)
        for d in devices:
            col = "temperatureinput1" if "temperatureInput1" in d.states else "temperature"
            db.execute(f'CREATE TABLE device_history_{d.id} (id INTEGER PRIMARY KEY, ts TIMESTAMP, "{col}" REAL)')
            for when, value in sorted(record.get(d.id, [])):
                ts = datetime.fromtimestamp(when.timestamp(), timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
                db.execute(f'INSERT INTO device_history_{d.id} (ts, "{col}") VALUES (?, ?)', (ts, value))
        db.commit()
        db.close()

        class _Devices(list):
            def __getitem__(self, i):
                return next(d for d in self if d.id == i)
        monkeypatch.setattr(insights_mixin.indigo, "devices", _Devices(devices))
        monkeypatch.setattr(time, "time", lambda: now.timestamp())
        (tmp_path / "rooms.json").write_text(json.dumps({"rooms": rooms}))
        plug = bare_plugin()
        plug.cfg_store = store or {}
        plug._history = lambda: history_db.HistoryDB(sqlite_path=str(path))
        plug._public_dashboards_dir = lambda: str(tmp_path)

        def timers():
            if boost is None and not holds:
                raise FileNotFoundError("no heating plugin in this house")
            return {"boostExpiry": boost, "handHolds": [{"id": i, "until": None} for i in holds]}
        plug._read_evo_timers = timers
        out = plug._home_insights()
        return SimpleNamespace(said=[(i["title"], i["detail"]) for i in out["insights"]], rooms=out["checked"]["rooms"],
                               all=out["insights"])
    return run


LOUNGE = {"Lounge": {"motion": [1], "radiators": [9]}}
COLD = "16.0°C now against a usual 20.0°C at this time of day (4.0°C colder)."


def test_a_room_with_no_sensor_of_its_own_is_judged_by_what_measures_its_air(house):
    out = house([_sensor(1, 16.0), _radiator(9, heatDemand=100)], {1: _fortnight(20)}, LOUNGE)
    assert out.said == [("Lounge is colder than usual", COLD + " Its radiator is heating.")] and out.rooms == 1
    assert out.all[0]["kind"] == "temp" and out.all[0]["level"] == "warn" and out.all[0]["room"] == "Lounge"
    # A radiator that is not heating is not said to be.
    assert house([_sensor(1, 16.0), _radiator(9, heatDemand=0)], {1: _fortnight(20)}, LOUNGE).said == [("Lounge is colder than usual", COLD)]


def test_the_heating_words_go_by_every_radiator_in_the_room(house):
    lounge = {"Lounge": {"motion": [1], "radiators": [8, 9]}}
    both = house([_sensor(1, 16.0), _radiator(8, heatDemand=40), _radiator(9, heatDemand=9)], {1: _fortnight(20)}, lounge)
    one = house([_sensor(1, 16.0), _radiator(8, heatDemand=40), _radiator(9, heatDemand=0)], {1: _fortnight(20)}, lounge)
    assert both.said[0][1] == COLD + " Its radiators are heating."
    assert one.said[0][1] == COLD + " Not all of its radiators are heating."


def test_a_room_with_only_a_valve_is_judged_by_its_valve(house):
    out = house([_radiator(9, reads=15.5, heatDemand=100)], {9: _fortnight(20)}, {"Hall": {"radiators": [9]}})
    assert [t for t, _ in out.said] == ["Hall is colder than usual"] and out.rooms == 1


def test_two_valves_are_each_judged_by_their_own_name(house):
    out = house([_radiator(8, reads=20.2, name="Window Radiator"), _radiator(9, reads=15.0, name="Door Radiator", heatDemand=60)],
                {8: _fortnight(20), 9: _fortnight(19)}, {"Hall": {"radiators": [8, 9]}})
    assert out.said == [("Door Radiator is colder than usual",
                         "15.0°C now against a usual 19.0°C at this time of day (4.0°C colder). It is heating.")]
    assert out.rooms == 1                               # one room, whatever number of valves


def test_each_thermometer_is_compared_with_its_own_record(house):
    # One stands low in the room and one high. The high one has gone silent:
    # the low one alone is no colder than it ever is.
    room = {"Lounge": {"motion": [1, 2]}}
    gone = _sensor(2, 24.0, lastSeen="2026-03-20 09:00:00")
    out = house([_sensor(1, 15.0), gone], {1: _fortnight(15), 2: _fortnight(24)}, room)
    assert out.said == [] and out.rooms == 1
    # A new one with no record adds to the figure, as on the Floor plan, and
    # nothing to the difference.
    out = house([_sensor(1, 12.0), _sensor(2, 24.0)], {1: _fortnight(15), 2: []}, room)
    assert out.said == [("Lounge is colder than usual", "18.0°C now against a usual 21.0°C at this time of day (3.0°C colder).")]


def test_a_boost_or_a_hold_by_hand_leaves_its_room_out(house):
    devs, record = [_sensor(1, 24.0), _radiator(9), _sensor(2, 24.0)], {1: _fortnight(20), 2: _fortnight(20)}
    rooms = {**LOUNGE, "Kitchen": {"motion": [2]}}
    plain = house(devs, record, rooms)
    assert [t for t, _ in plain.said] == ["Kitchen is warmer than usual", "Lounge is warmer than usual"] and plain.rooms == 2
    for held in (dict(boost=NOW.timestamp() + 600), dict(holds=[9])):
        out = house(devs, record, rooms, **held)
        # The kitchen has no radiator for either to touch.
        assert [t for t, _ in out.said] == ["Kitchen is warmer than usual"] and out.rooms == 1, held
    assert house(devs, record, rooms, holds=[7]).rooms == 2


@pytest.mark.parametrize("reads,asked,said,rooms", [
    (24.0, 22, False, 0),          # warm, and asked for more than its timetable: on purpose
    (24.0, 12, False, 0),          # warm, and turned down as it is warm
    (16.0, 12, False, 0),          # cold, and turned down
    (24.0, 20, True, 1),           # warm on the timetable's own figure
    (16.0, 20, True, 1),           # cold on it
    (16.0, 25, True, 1),           # cold though asked for more: worth saying
    (20.5, 12, False, 1),          # as it always is, whatever is asked: checked, and nothing to say
])
def test_a_room_whose_heating_was_asked_for_something_else_is_left_out(house, reads, asked, said, rooms):
    out = house([_sensor(1, reads), _radiator(9, asked=asked)], {1: _fortnight(20)}, LOUNGE)
    assert (bool(out.said), out.rooms) == (said, rooms)


def test_a_radiator_without_a_timetable_explains_a_warm_room_only_while_it_heats(house):
    def run(reads, demand):
        return house([_sensor(1, reads), _radiator(9, asked=22, timetableData="", heatDemand=demand)], {1: _fortnight(20)}, LOUNGE)
    assert (run(24.0, 50).said, run(24.0, 50).rooms) == ([], 0)
    assert run(24.0, 0).rooms == run(16.0, 50).rooms == 1 and run(24.0, 0).said and run(16.0, 50).said


def test_only_days_with_the_same_figure_in_the_timetable_are_compared(house):
    # 21 on weekdays and 16 at weekends. A Saturday at 16 is a usual Saturday.
    week = json.dumps({str(d): [[0, 16 if d > 4 else 21]] for d in range(7)})
    saturday = datetime(2026, 3, 21, 14, 30)
    record = [(w + timedelta(days=1), 16.2 if (w + timedelta(days=1)).weekday() > 4 else 21) for w, _ in _fortnight(0)]
    devs = [_sensor(1, 16.0), _radiator(9, asked=16, timetableData=week)]
    out = house(devs, {1: record}, LOUNGE, now=saturday)
    assert out.said == [] and out.rooms == 1
    # And a Saturday that is as cold as this is said against those days alone.
    out = house([_sensor(1, 12.0), devs[1]], {1: record}, LOUNGE, now=saturday)
    assert out.said[0][1].startswith("12.0°C now against a usual 16.2°C")


def test_a_usual_takes_twelve_readings_from_three_days(house):
    def run(days, each):
        return house([_sensor(1, 16.0)], {1: _fortnight(20, range(1, days + 1), each)}, {"Lounge": {"motion": [1]}})
    assert (run(3, 4).rooms, len(run(3, 4).said)) == (1, 1)
    assert (run(11, 1).rooms, run(11, 1).said) == (0, [])       # eleven readings
    assert (run(2, 30).rooms, run(2, 30).said) == (0, [])       # sixty, but from two days


def test_other_hours_and_the_seed_of_a_new_sensor_are_not_its_usual(house):
    record = _fortnight(20) + _fortnight(8, hour=5) + _fortnight(0, each=3)
    out = house([_sensor(1, 16.0)], {1: record}, {"Lounge": {"motion": [1]}})
    assert out.said == [("Lounge is colder than usual", COLD)]


def test_a_number_is_never_tried_where_the_rows_are_chosen(house, monkeypatch):
    # PostgreSQL may try it before the test beside it has left an empty text out, and stops at that.
    asked, real = [], history_db._Conn.execute
    monkeypatch.setattr(history_db._Conn, "execute", lambda self, sql, *more: asked.append(sql) or real(self, sql, *more))
    assert house([_sensor(1, 16.0)], {1: _fortnight(20)}, {"Lounge": {"motion": [1]}}).rooms == 1
    numbers = [sql for sql in asked if "AS REAL" in sql]
    assert numbers and not [sql for sql in numbers if "AS REAL" in sql.split("WHERE", 1)[1]]


def test_a_thermostat_ticked_as_not_measuring_the_room_is_not_used(house):
    devs, record = [_radiator(9, reads=8.0)], {9: _fortnight(20)}
    room = {"Bathroom": {"radiators": [9]}}
    assert house(devs, record, room).said and house(devs, record, room, store={"notRoomTemp": [9]}).rooms == 0


def test_a_half_goes_up_as_it_does_on_the_floor_plan(house):
    out = house([_sensor(1, 16.0), _sensor(2, 16.5)], {1: _fortnight(20), 2: _fortnight(20)}, {"Lounge": {"motion": [1, 2]}})
    assert out.said[0][1].startswith("16.3°C now against a usual 20.0°C")
