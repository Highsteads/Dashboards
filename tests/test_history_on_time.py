#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_history_on_time.py
# Description: The chart's series reply measures an on/off state by time, not by
#              a count of records: each slot carries the share of it spent on,
#              the last value and its time, and the window's totals count the
#              times on. Time before the first known value, and time when the
#              logger wrote nothing at all, is neither on nor off. A number's
#              slot carries its last reading beside the average. Made-up
#              readings in fixture SQL Logger tables.
# Author:      CliveS & Claude Sonnet 5.6
# Date:        22-12-2026
# Version:     1.0
import sqlite3
import time
from datetime import datetime, timezone

import pytest
from conftest import bare_plugin, load_plugin_module

load_plugin_module()
import history_mixin  # noqa: E402  (needs the stubbed indigo)

on_off_slots = getattr(history_mixin, "on_off_slots", None)   # None on an older copy


def utc(epoch):
    return datetime.fromtimestamp(epoch, timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


def database(tmp_path, tables):
    """{device id: (column, type, [(seconds ago, value)])} in a fixture database."""
    db = tmp_path / "indigo_history.sqlite"
    conn = sqlite3.connect(str(db))
    now = int(time.time())
    for dev, (column, kind, rows) in tables.items():
        conn.execute(f"CREATE TABLE device_history_{dev} (id INTEGER PRIMARY KEY, ts TEXT, {column} {kind})")
        conn.executemany(f"INSERT INTO device_history_{dev} (ts, {column}) VALUES (?, ?)",
                         [(utc(now - ago), v) for ago, v in sorted(rows, key=lambda r: -r[0])])
    conn.commit()
    conn.close()
    p = bare_plugin()
    p._history_db_path = lambda: str(db)
    return p, now


def ask(p, dev, state, hours=24, **kw):
    q = {"action": "series", "deviceId": dev, "state": state, "hours": hours}
    q.update(kw)
    return p._history_query(q)


# -- the sum itself ----------------------------------------------------------

def test_a_slot_is_the_time_on_not_the_share_of_records():
    # On for 50 s of the slot, told in three records, one of them "off".
    points, total = on_off_slots([(100, 1), (150, 0), (160, 0)], 0, 0, 600, 600)
    assert points[0]["on"] == pytest.approx(50 / 600)
    assert points[0]["avg"] == pytest.approx(1 / 3)          # the old figure is still sent
    assert (points[0]["last"], points[0]["lastT"], points[0]["n"]) == (0, 160, 3)
    assert total == {"times": 1, "onSeconds": 50, "knownSeconds": 600, "spanSeconds": 600}


def test_the_value_before_the_window_is_carried_into_it():
    points, total = on_off_slots([(900, 0)], 1, 600, 1800, 600)
    assert points[0]["t"] == 600 and points[0]["on"] == pytest.approx(0.5)
    assert (total["times"], total["onSeconds"], total["knownSeconds"]) == (1, 300, 1200)


def test_the_value_carries_across_slots():
    points, _ = on_off_slots([(100, 1), (1900, 0)], 0, 0, 2400, 600)
    assert [p["t"] for p in points] == [0, 1800]
    assert points[1]["on"] == pytest.approx(100 / 600)       # on as the slot began


def test_time_before_the_first_known_value_is_neither_on_nor_off():
    points, total = on_off_slots([(300, 1)], None, 0, 1200, 600)
    assert points[0]["on"] == 1.0                            # of the 300 s known
    assert (total["onSeconds"], total["knownSeconds"], total["spanSeconds"]) == (900, 900, 1200)


def test_a_repeated_on_is_one_time_on():
    _, total = on_off_slots([(10, 1), (20, 1), (30, 0), (40, 1), (50, 1)], 0, 0, 100, 60)
    assert total["times"] == 2
    assert total["onSeconds"] == 20 + 60


def test_a_stopped_logger_is_left_out_and_does_not_make_a_second_time_on():
    points, total = on_off_slots([(100, 1), (2000, 0)], 0, 0, 2400, 600, [(600, 1500)])
    assert total == {"times": 1, "onSeconds": 500 + 500, "knownSeconds": 1500, "spanSeconds": 2400}
    assert points[0]["on"] == pytest.approx(500 / 600)


def test_an_on_already_running_counts_once():
    _, total = on_off_slots([], 1, 0, 100, 60)
    assert total == {"times": 1, "onSeconds": 100, "knownSeconds": 100, "spanSeconds": 100}


# -- through the reply ---------------------------------------------------------

def test_the_reply_for_an_on_off_state(tmp_path):
    # Five openings of a minute in a day, the value before the day is "closed".
    rows = [(90000, 0)]
    for start in (80000, 60000, 40000, 20000, 1000):
        rows += [(start, 1), (start - 60, 0)]
    p, now = database(tmp_path, {7: ("onoffstate", "BOOL", rows)})
    out = ask(p, 7, "onoffstate")
    assert out["onoff"]["times"] == 5
    assert out["onoff"]["onSeconds"] == 300
    assert out["onoff"]["knownSeconds"] == out["onoff"]["spanSeconds"] == 86400
    assert out["before"]["v"] == 0.0
    assert "gaps" not in out
    last = out["points"][-1]
    assert last["last"] == 0.0 and abs(last["lastT"] - (now - 940)) <= 1
    assert all(0 <= pt["on"] <= 1 for pt in out["points"])


def test_an_on_off_value_from_long_before_is_still_found(tmp_path):
    # More than 50,000 rows of other things since it last changed.
    db = tmp_path / "indigo_history.sqlite"
    conn = sqlite3.connect(str(db))
    conn.execute("CREATE TABLE device_history_8 (id INTEGER PRIMARY KEY, ts TEXT, onoffstate BOOL, watts REAL)")
    now = int(time.time())
    conn.execute("INSERT INTO device_history_8 (ts, onoffstate) VALUES (?, 1)", (utc(now - 200000),))
    conn.executemany("INSERT INTO device_history_8 (ts, watts) VALUES (?, 1.0)",
                     [(utc(now - 150000 + i),) for i in range(60000)])   # all before the window
    conn.commit()
    conn.close()
    p = bare_plugin()
    p._history_db_path = lambda: str(db)
    out = ask(p, 8, "onoffstate")
    assert out["before"] and out["before"]["v"] == 1.0
    assert out["onoff"]["onSeconds"] == 86400 and out["onoff"]["times"] == 1


def test_an_earlier_window_is_measured_to_its_own_end(tmp_path):
    rows = [(200000, 0), (130000, 1), (126400, 0), (1000, 1)]
    p, _ = database(tmp_path, {7: ("onoffstate", "BOOL", rows)})
    out = ask(p, 7, "onoffstate", offsetHours=24)
    assert (out["onoff"]["times"], out["onoff"]["onSeconds"], out["onoff"]["spanSeconds"]) == (1, 3600, 86400)


def test_a_number_slot_carries_its_last_reading_and_time(tmp_path):
    p, now = database(tmp_path, {9: ("watts", "REAL", [(3000, 795.0), (2990, 400.0), (2980, 1102.0)])})
    out = ask(p, 9, "watts", hours=24)
    pt = out["points"][-1]
    assert pt["last"] == 1102.0 and abs(pt["lastT"] - (now - 2980)) <= 1
    assert "onoff" not in out and "on" not in pt


# -- the stopped logger ------------------------------------------------------

def busy(now_ago_from, every, quiet=()):
    """A reading every `every` seconds back from now, none inside the quiet spells."""
    return [(ago, 1.0 * (ago % 7)) for ago in range(5, now_ago_from, every)
            if not any(lo <= ago <= hi for lo, hi in quiet)]


def witnesses(tmp_path, quiet_a, quiet_b, extra_rows=()):
    lamp = [(100000, 0), (50000, 1), (10000, 0)] + list(extra_rows)
    return database(tmp_path, {
        7: ("onoffstate", "BOOL", lamp),
        101: ("watts", "REAL", busy(100000, 60, quiet_a)),
        102: ("heap", "REAL", busy(100000, 90, quiet_b)),
    })


def test_every_busy_table_quiet_at_once_is_a_stopped_logger(tmp_path):
    p, now = witnesses(tmp_path, [(30000, 34000)], [(30000, 34000)])
    out = ask(p, 7, "onoffstate")
    assert len(out["gaps"]) == 1
    a, b = out["gaps"][0]
    assert abs(a - (now - 34000)) < 200 and abs(b - (now - 30000)) < 200
    assert out["onoff"]["spanSeconds"] - out["onoff"]["knownSeconds"] == pytest.approx(b - a, abs=2)
    assert out["onoff"]["onSeconds"] == pytest.approx(40000 - (b - a), abs=2)


def test_one_quiet_table_is_not_a_stopped_logger(tmp_path):
    p, _ = witnesses(tmp_path, [(30000, 34000)], [])
    out = ask(p, 7, "onoffstate")
    assert "gaps" not in out
    assert out["onoff"]["knownSeconds"] == 86400


def test_only_the_time_both_were_quiet_counts(tmp_path):
    p, now = witnesses(tmp_path, [(30000, 40000)], [(20000, 33000)])
    a, b = ask(p, 7, "onoffstate")["gaps"][0]
    assert abs(a - (now - 33000)) < 200 and abs(b - (now - 30000)) < 200


def test_a_logger_stopped_up_to_now_is_a_gap_to_now(tmp_path):
    p, now = witnesses(tmp_path, [(0, 5000)], [(0, 5000)])
    a, b = ask(p, 7, "onoffstate")["gaps"][-1]
    assert abs(a - (now - 5000)) < 200 and abs(b - now) < 5


def test_no_gap_is_claimed_without_two_busy_tables(tmp_path):
    p, _ = database(tmp_path, {
        7: ("onoffstate", "BOOL", [(100000, 0), (50000, 1)]),
        101: ("watts", "REAL", busy(100000, 60, [(30000, 34000)])),
    })
    assert "gaps" not in ask(p, 7, "onoffstate")


def test_two_tables_from_one_plugin_are_one_witness(tmp_path, monkeypatch):
    p, _ = witnesses(tmp_path, [(30000, 34000)], [(30000, 34000)])
    devices = history_mixin.indigo.devices
    one = type("Dev", (), {"pluginId": "com.example.weather"})()
    monkeypatch.setattr(history_mixin.indigo, "devices", {7: one, 101: one, 102: one})
    try:
        assert "gaps" not in ask(p, 7, "onoffstate")
    finally:
        monkeypatch.setattr(history_mixin.indigo, "devices", devices)


def test_a_row_outside_the_window_counts_only_inside_it():
    # Rows come by id, so one stamped a little outside the window can arrive.
    points, total = on_off_slots([(950, 1.0), (2050, 0.0)], None, 1000, 2000, 100)
    assert (total["onSeconds"], total["knownSeconds"], total["spanSeconds"]) == (1000, 1000, 1000)


# -- a setting is a step at each real change (21-12 review) ------------------

def test_a_setting_is_sent_as_its_changes_not_as_slot_averages(tmp_path):
    rows = [(90000, 12), (20000, 18), (19970, 12), (9000, 18)]
    p, now = database(tmp_path, {7: ("setpointheat", "REAL", rows)})
    reply = ask(p, 7, "setpointheat")
    assert reply["held"] is True
    assert [(q["avg"], q["last"]) for q in reply["points"]] == [(18, 18), (12, 12), (18, 18)], \
        "two changes 30 s apart are both there, and no average of them"
    assert [q["lastT"] - q["t"] for q in reply["points"]] == [0, 0, 0]
    assert abs(reply["points"][0]["t"] - (now - 20000)) <= 1
    assert reply["before"]["v"] == 12


def test_a_temperature_is_still_averaged_in_slots(tmp_path):
    p, _ = database(tmp_path, {7: ("temperatureinput1", "REAL", [(20000, 12), (19970, 18)])})
    reply = ask(p, 7, "temperatureinput1")
    assert "held" not in reply and reply["points"][0]["t"] % reply["bucketSeconds"] == 0


def test_too_many_changes_fall_back_to_slots_on_the_last_value(tmp_path, monkeypatch):
    monkeypatch.setattr(history_mixin, "HELD_ROWS_MAX", 3, raising=False)
    base = int(time.time()) % 360                       # keep the four in one slot
    rows = [(base + 3600 - i, v) for i, v in ((0, 10), (1, 11), (2, 12), (3, 20))]
    p, _ = database(tmp_path, {7: ("brightnesslevel", "INTEGER", rows)})
    reply = ask(p, 7, "brightnesslevel")
    assert reply["held"] is True
    assert reply["points"][-1]["avg"] == reply["points"][-1]["last"] == 20
    assert sum(q["n"] for q in reply["points"]) == 4 and len(reply["points"]) <= 2


def test_as_many_changes_as_the_limit_are_all_sent(tmp_path, monkeypatch):
    monkeypatch.setattr(history_mixin, "HELD_ROWS_MAX", 3, raising=False)
    base = int(time.time()) % 360                       # keep the three in one slot
    rows = [(base + 3600 - i, v) for i, v in ((0, 10), (1, 11), (2, 12))]
    p, _ = database(tmp_path, {7: ("brightnesslevel", "INTEGER", rows)})
    reply = ask(p, 7, "brightnesslevel")
    assert [q["avg"] for q in reply["points"]] == [10, 11, 12]
