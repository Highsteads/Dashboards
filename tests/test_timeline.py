#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_timeline.py
# Description: Contract test for the timeline-replay helpers (v2.40.0):
#              _as_bool01 (string/number → 0/1), _mins_from_midnight (local ts →
#              minutes), and _timeline_active_spans against a fixture history DB
#              (carry-in state, span open/close, still-active-at-day-end).
# Author:      CliveS & Claude Fable 5
# Date:        25-12-2026
# Version:     1.1 (what was known before midnight, past a word that does not tell)

import calendar
import os
import sqlite3
import time
import pytest
from conftest import bare_plugin


# ---- pure helpers ----------------------------------------------------------

# ---- span assembly against a fixture DB ------------------------------------

def _epoch_utc(s):
    return calendar.timegm(time.strptime(s, "%Y-%m-%d %H:%M:%S"))


@pytest.fixture()
def conn(tmp_path):
    db = sqlite3.connect(str(tmp_path / "hist.sqlite"))
    # Device 99: two clean transitions inside the day, no carry-in.
    db.execute("CREATE TABLE device_history_99 (id INTEGER PRIMARY KEY, ts TEXT, onoffstate TEXT)")
    for ts, v in [("2026-07-10 07:30:00", "true"), ("2026-07-10 08:00:00", "false"),
                  ("2026-07-10 20:00:00", "on"),  ("2026-07-10 20:15:00", "off")]:
        db.execute("INSERT INTO device_history_99 (ts, onoffstate) VALUES (?, ?)", (ts, v))
    # Device 77: ON before the day starts (carry-in), turns off at 00:15,
    # then back on at 23:50 and never off (still active at day end).
    db.execute("CREATE TABLE device_history_77 (id INTEGER PRIMARY KEY, ts TEXT, onoffstate TEXT)")
    for ts, v in [("2026-07-09 22:00:00", "true"), ("2026-07-10 00:15:00", "false"),
                  ("2026-07-10 23:50:00", "true")]:
        db.execute("INSERT INTO device_history_77 (ts, onoffstate) VALUES (?, ?)", (ts, v))
    db.commit()
    yield db
    db.close()


# _timeline_active_spans now takes the HistoryDB so it can use the right SQL
# dialect (v2.47.0 added a PostgreSQL backend). A SQLite instance keeps these
# tests exercising exactly the SQL the default install runs.
import sys as _sys, os as _os
_sys.path.insert(0, _os.path.join(
    _os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))),
    "Dashboards.indigoPlugin", "Contents", "Server Plugin"))
import history_db as _hdb                      # noqa: E402
HIST = _hdb.HistoryDB(backend="sqlite")

# Bounds where local midnight == UTC midnight (the winter/GMT case).
BOUNDS = (_epoch_utc("2026-07-10 00:00:00"),
          "2026-07-10 00:00:00", "2026-07-11 00:00:00")
# The BST case the old suite never exercised: local midnight is 23:00Z the
# night BEFORE, exactly as handleTimelineDay computes via mktime. The same
# fixture rows must land 60 minutes LATER in local-day minutes.
BST_BOUNDS = (_epoch_utc("2026-07-09 23:00:00"),
              "2026-07-09 23:00:00", "2026-07-10 23:00:00")


def test_bst_bounds_shift_the_same_rows_by_an_hour(conn):
    spans = bare_plugin()._timeline_active_spans(HIST, conn, 99, "onoffstate", BST_BOUNDS)
    assert spans == [[510.0, 540.0], [1260.0, 1275.0]], \
        "a UTC row must map to LOCAL minutes via the epoch bound, not its clock face"


def test_two_clean_spans(conn):
    spans = bare_plugin()._timeline_active_spans(HIST, conn, 99, "onoffstate", BOUNDS)
    assert spans == [[450.0, 480.0], [1200.0, 1215.0]]


def test_carry_in_and_still_active_at_day_end(conn):
    spans = bare_plugin()._timeline_active_spans(HIST, conn, 77, "onoffstate", BOUNDS)
    # Carry-in ON from previous day -> open at minute 0, closes at 00:15 (15).
    # Turns on again at 23:50 (1430) and never closes -> runs to 1440.
    assert spans == [[0, 15.0], [1430.0, 1440]]


# ---- how far a day is known (21-12 review) ----------------------------------

class _NoRows:
    def connect(self):
        return sqlite3.connect(":memory:")

    def column_names(self, conn, dev_id):
        return []

    def source_age_seconds(self):
        return None


def _day_built_at(tmp_path, monkeypatch, date, when):
    (tmp_path / "rooms.json").write_text('{"rooms": {}}', encoding="utf-8")
    p = bare_plugin()
    monkeypatch.setattr(p, "_history", lambda: _NoRows(), raising=False)
    monkeypatch.setattr(p, "_public_dashboards_dir", lambda: str(tmp_path), raising=False)
    monkeypatch.setattr(p, "_timeline_energy", lambda *a: None, raising=False)
    built = time.mktime(time.strptime(when, "%Y-%m-%d %H:%M:%S"))
    monkeypatch.setattr(time, "time", lambda: built)
    return p._timeline_day(date), built


def test_a_day_still_running_says_how_far_it_was_read(tmp_path, monkeypatch):
    out, built = _day_built_at(tmp_path, monkeypatch, "2026-07-10", "2026-07-10 16:40:30")
    assert out["builtMin"] == 1000 and out["builtAt"] == int(built)


def test_a_finished_day_is_known_to_its_end(tmp_path, monkeypatch):
    out, _ = _day_built_at(tmp_path, monkeypatch, "2026-07-10", "2026-07-11 09:00:00")
    assert out["builtMin"] == 1440


def test_the_built_minute_is_clock_time_on_the_day_the_clocks_go_back(tmp_path, monkeypatch):
    old = os.environ.get("TZ")
    os.environ["TZ"] = "Europe/London"
    time.tzset()
    try:
        out, _ = _day_built_at(tmp_path, monkeypatch, "2026-10-25", "2026-10-25 16:00:00")
    finally:
        if old is None:
            os.environ.pop("TZ", None)
        else:
            os.environ["TZ"] = old
        time.tzset()
    assert out["builtMin"] == 960, "17 hours after midnight, and 16:00 on the clock"


def test_a_lane_says_how_many_of_its_kind_the_house_has(tmp_path, monkeypatch):
    """The Day page says "none today" of a kind the house has, and nothing of one it has not (3.114.0)."""
    (tmp_path / "rooms.json").write_text(
        '{"rooms": {"Hall": {"windows": [1, 2], "lights": []}, "Study": {"windows": [2, 3], "motion": [4]}}}', encoding="utf-8")
    p = bare_plugin()
    monkeypatch.setattr(p, "_history", lambda: _NoRows(), raising=False)
    monkeypatch.setattr(p, "_public_dashboards_dir", lambda: str(tmp_path), raising=False)
    monkeypatch.setattr(p, "_timeline_energy", lambda *a: None, raising=False)
    lanes = {x["key"]: x for x in p._timeline_day("2026-07-10")["lanes"]}
    assert {k: x["has"] for k, x in lanes.items()} == {"presence": 1, "lights": 0, "doors": 3, "heating": 0}, \
        "a door that two rooms list is one door, and one with no record is still there"
    assert not any(x["devices"] for x in lanes.values())


# -- the diary joins only identical lines (21-12 review), and never two uses of
#    a lock (F-165: the morning's unlockings were hidden in the evening's row) ----

def test_the_diary_keeps_each_line_with_its_own_time(monkeypatch):
    from datetime import datetime, timedelta
    import indigo
    from conftest import load_plugin_module
    load_plugin_module()
    base = datetime.now().replace(second=0, microsecond=0) - timedelta(hours=1)

    def row(minute, source, message, type_val=0):
        return {"TimeStamp": base + timedelta(minutes=minute), "TypeStr": source,
                "Message": message, "TypeVal": type_val}

    rows = [row(0, "Application", 'Started plugin "Example 1.2.0"'),
            row(1, "Hall Lock", "Door locked manually [Node: 44]"),
            row(2, "Hall Lock", "Door locked manually [Node: 44]"),
            row(3, "Application", 'Started plugin "Example 1.2.1"'),
            row(4, "Hall Lock", "the battery is low"),
            row(5, "Porch Lock", "Door locked manually [Node: 44]"),
            row(6, "Hall Lock", "the battery is low"),
            row(7, "Porch Lock", "the battery is low")]
    monkeypatch.setattr(indigo.server, "getEventLogList", lambda **kw: rows, raising=False)
    diary = bare_plugin()._activity_events()[1]
    at = lambda minute: time.mktime((base + timedelta(minutes=minute)).timetuple())
    assert [(d["msg"], d["src"], d["count"], d["epoch"]) for d in diary] == [
        ("the battery is low", "Porch Lock", 1, at(7)),
        # the same words again are one row, at the last time they were said
        ("the battery is low", "Hall Lock", 2, at(6)),
        ("Door locked manually [Node: 44]", "Porch Lock", 1, at(5)),
        ('Started plugin "Example 1.2.1"', "Application", 1, at(3)),
        # each use of a lock is its own row, whatever its words
        ("Door locked manually [Node: 44]", "Hall Lock", 1, at(2)),
        ("Door locked manually [Node: 44]", "Hall Lock", 1, at(1)),
        ('Started plugin "Example 1.2.0"', "Application", 1, at(0))]


# -- a garage door on the Day (3.114.0) ---------------------------------------

def _garage_day(tmp_path, monkeypatch, devices, tables, windows=()):
    """The doors lane of 10 July. tables: {id: (columns, [(ts, *values)])}."""
    import types
    from conftest import load_plugin_module
    load_plugin_module()
    path = tmp_path / "day.sqlite"
    db = sqlite3.connect(str(path))
    for dev_id, (cols, rows) in tables.items():
        db.execute(f"CREATE TABLE device_history_{dev_id} (id INTEGER PRIMARY KEY, ts TEXT, {', '.join(cols)})")
        for row in rows:
            db.execute(f"INSERT INTO device_history_{dev_id} (ts, {', '.join(cols)}) VALUES ({', '.join('?' * len(row))})", row)
    db.commit()
    db.close()
    hist = _hdb.HistoryDB(backend="sqlite", sqlite_path=str(path))
    (tmp_path / "rooms.json").write_text('{"rooms": {"Hall": {"windows": %s}}}' % list(windows), encoding="utf-8")
    p = bare_plugin()
    monkeypatch.setattr(p, "_history", lambda: hist, raising=False)
    monkeypatch.setattr(p, "_public_dashboards_dir", lambda: str(tmp_path), raising=False)
    monkeypatch.setattr(p, "_timeline_energy", lambda *a: None, raising=False)
    made = [types.SimpleNamespace(id=i, name=name, enabled=on, deviceTypeId=kind, states=states)
            for i, name, on, kind, states in devices]

    class Devices(dict):
        def __iter__(self):
            return iter(made)
    monkeypatch.setattr(_sys.modules["indigo"], "devices", Devices({d.id: d for d in made}))
    monkeypatch.setattr(time, "time", lambda: time.mktime(time.strptime("2026-07-12 09:00:00", "%Y-%m-%d %H:%M:%S")))
    old = os.environ.get("TZ")
    os.environ["TZ"] = "UTC"
    time.tzset()
    try:
        return next(x for x in p._timeline_day("2026-07-10")["lanes"] if x["key"] == "doors")
    finally:
        if old is None:
            os.environ.pop("TZ", None)
        else:
            os.environ["TZ"] = old
        time.tzset()


WORDS = [("2026-07-09 22:00:00", "closed", "false"), ("2026-07-10 12:07:00", "opening", "false"),
         ("2026-07-10 12:08:00", "open", "true"), ("2026-07-10 12:09:00", "unknown", "false"),
         ("2026-07-10 12:12:00", "closing", "false"), ("2026-07-10 12:13:00", "closed", "false")]
DOOR = {"doorState": "closed"}


def test_a_garage_door_is_among_the_doors_though_no_room_lists_it(tmp_path, monkeypatch):
    lane = _garage_day(tmp_path, monkeypatch,
                       [(5, "Left Door", True, "garageDoor", DOOR), (6, "Washer", True, "washer", DOOR),
                        (7, "Old Garage Door NOT USED", True, "garageDoor", DOOR), (8, "Spare Garage Door", False, "garageDoor", DOOR)],
                       {i: (["doorstate", "doorstate_open"], WORDS) for i in (5, 6, 7, 8)})
    assert [(d["id"], d["spans"], d["state"]) for d in lane["devices"]] == [(5, [[727.0, 733.0]], "doorstate_open")], \
        "open from the moment it moves until it is shut, and a word that does not tell changes nothing"
    assert lane["has"] == 1


def test_a_garage_door_that_a_room_lists_as_well_is_there_once(tmp_path, monkeypatch):
    lane = _garage_day(tmp_path, monkeypatch, [(5, "Garage Door", True, "relay", DOOR)], {5: (["doorstate"], [r[:2] for r in WORDS])}, [5])
    assert [(d["id"], d["state"]) for d in lane["devices"]] == [(5, "")], "and no state is named that its chart could not draw"
    assert lane["has"] == 1


def test_a_garage_door_left_open_overnight_and_one_never_recorded(tmp_path, monkeypatch):
    lane = _garage_day(tmp_path, monkeypatch, [(5, "Garage Door", True, "relay", DOOR), (9, "Garage Side Door", True, "relay", DOOR)],
                       {5: (["doorstate"], [("2026-07-09 22:00:00", "open"), ("2026-07-10 01:00:00", "closed")])})
    assert [(d["id"], d["spans"]) for d in lane["devices"]] == [(5, [[0, 60.0]])] and lane["has"] == 2


def _carried(rows, tmp_path, monkeypatch, asked=None):
    """The one garage door's row of 10 July, from what was written before and in it."""
    if asked is not None:
        real = _hdb.HistoryDB.connect

        def connect(self):
            conn = real(self)
            conn._sq.set_trace_callback(asked.append)
            return conn
        monkeypatch.setattr(_hdb.HistoryDB, "connect", connect)
    lane = _garage_day(tmp_path, monkeypatch, [(5, "Garage Door", True, "relay", DOOR)], {5: (["doorstate"], rows)})
    return [(d["spans"], d.get("onSince")) for d in lane["devices"]]


OPEN_9PM = _epoch_utc("2026-07-09 21:00:00")


@pytest.mark.parametrize("words", [["unknown"], ["", "unknown", None, "unknown"]])
def test_what_was_known_before_midnight_stands_though_the_last_word_does_not_tell(tmp_path, monkeypatch, words):
    """The plugin was started again at ten to midnight: the door still stood open."""
    late = [(f"2026-07-09 23:5{i}:00", w) for i, w in enumerate(words)]
    assert _carried([("2026-07-09 21:00:00", "open")] + late + [("2026-07-10 09:00:00", "closed")], tmp_path, monkeypatch) == \
        [([[0, 540.0]], OPEN_9PM)]
    # The newest word that tells, and not an older one.
    (tmp_path / "shut").mkdir()
    assert _carried([("2026-07-09 20:00:00", "open"), ("2026-07-09 21:00:00", "closed")] + late, tmp_path / "shut", monkeypatch) == []


def test_so_does_it_where_nothing_was_written_on_the_day_itself(tmp_path, monkeypatch):
    assert _carried([("2026-07-09 21:00:00", "open"), ("2026-07-09 23:50:00", "unknown")], tmp_path, monkeypatch) == [([[0, 1440]], OPEN_9PM)]


@pytest.mark.parametrize("empty, spans", [(47, [([[0, 1440]], OPEN_9PM)]), (199, [([[0, 1440]], OPEN_9PM)]), (200, [])])
def test_rows_that_hold_no_word_of_the_door_do_not_use_up_the_look_back(tmp_path, monkeypatch, empty, spans):
    """The history has a row for whatever changed, so most of a door's rows say
    nothing of its state: up to 47 on end in one house. It still stops at 200."""
    rows = [("2026-07-09 21:00:00", "open")] + [(f"2026-07-09 22:{i // 60:02d}:{i % 60:02d}", None) for i in range(empty)]
    assert _carried(rows + [("2026-07-09 23:50:00", "unknown")], tmp_path, monkeypatch) == spans


def test_a_door_opened_in_the_last_seconds_of_a_minute_is_told_that_minute(tmp_path, monkeypatch):
    """The page cuts a time to its minute, as the Diary does: 12:08:58 is 12:08pm."""
    lane = _garage_day(tmp_path, monkeypatch, [(5, "Garage Door", True, "relay", DOOR)],
                       {5: (["doorstate"], [("2026-07-09 22:00:00", "closed"), ("2026-07-10 12:08:58", "open"), ("2026-07-10 12:30:59", "closed")])})
    assert [int(m) for m in lane["devices"][0]["spans"][0]] == [12 * 60 + 8, 12 * 60 + 30]


def test_it_looks_back_over_a_few_rows_and_never_the_whole_history(tmp_path, monkeypatch):
    """The history is one file that the whole house writes to: a long read stops it."""
    asked = []
    rows = [("2026-07-08 21:00:00", "open")] + [(f"2026-07-09 {i // 60:02d}:{i % 60:02d}:00", "unknown") for i in range(300)]
    assert _carried(rows + [("2026-07-10 09:00:00", "closed")], tmp_path, monkeypatch, asked) == [], "too far back to go by"
    back = [q for q in asked if "ORDER BY id DESC LIMIT" in q and '"doorstate"' in q]
    assert len(back) == 2, back
    assert 'WHERE id < 301 AND id >= 101 AND "doorstate" IS NOT NULL ORDER BY id DESC LIMIT 20' in " ".join(back[1].split()), "by the key, from the row that did not tell"
    # Where the word does tell, one row is read, as ever.
    asked.clear()
    (tmp_path / "plain").mkdir()
    _carried([("2026-07-09 21:00:00", "open"), ("2026-07-10 09:00:00", "closed")], tmp_path / "plain", monkeypatch, asked)
    assert len([q for q in asked if "ORDER BY id DESC LIMIT" in q and '"doorstate"' in q]) == 1


def test_what_a_door_says_of_itself():
    from conftest import load_plugin_module
    load_plugin_module()
    import dash_common as c
    assert [c.door_open01(w) for w in ("open", "Opening", "closing", "moving", "stuck", "closed", "shut", "unknown", "", None)] == \
        [1, 1, 1, 1, 1, 0, 0, None, None, None]
