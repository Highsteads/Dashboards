#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_timeline.py
# Description: Contract test for the timeline-replay helpers (v2.40.0):
#              _as_bool01 (string/number → 0/1), _mins_from_midnight (local ts →
#              minutes), and _timeline_active_spans against a fixture history DB
#              (carry-in state, span open/close, still-active-at-day-end).
# Author:      CliveS & Claude Fable 5
# Date:        15-07-2026
# Version:     1.0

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
