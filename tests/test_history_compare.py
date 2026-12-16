#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_history_compare.py
# Description: The Timeline chart's compare (3.104.0): offsetHours asks for the
#              same length of window ending that many hours ago. It must hold
#              only that period's readings (bounded at both ends), carry the
#              value from before it, say where it ends, key its cache apart
#              from the live window, and ignore a bad or out-of-range offset.
#              Made-up readings in a fixture SQL Logger table.
# Author:      CliveS & Claude Opus 5.5
# Date:        16-12-2026
# Version:     1.1 (review 16-12-2026: the clock change, a ts past the window with a low id,
#              a number too long for a float)

import sqlite3
import time

import pytest
from conftest import bare_plugin


@pytest.fixture()
def plugin_two_days(tmp_path):
    """device_history_42: temperature 30 hours ago (yesterday's window),
    18 at 20 h ago, 25 at 3 h ago (today's window)."""
    db = tmp_path / "indigo_history.sqlite"
    conn = sqlite3.connect(str(db))
    conn.execute("CREATE TABLE device_history_42 (id INTEGER PRIMARY KEY, ts TEXT, temperature TEXT)")
    for hrs, t in [(52, "9.0"), (30, "12.0"), (27, "14.0"), (20, "18.0"), (3, "25.0")]:
        conn.execute("INSERT INTO device_history_42 (ts, temperature) "
                     f"VALUES (datetime('now','-{hrs} hours'), ?)", (t,))
    conn.commit()
    conn.close()
    p = bare_plugin()
    p._history_db_path = lambda: str(db)
    return p


def _q(p, **kw):
    q = {"action": "series", "deviceId": 42, "state": "temperature", "hours": 24}
    q.update(kw)
    return p._history_query(q)


def test_the_live_window_is_unchanged(plugin_two_days):
    out = _q(plugin_two_days)
    assert sorted(pt["avg"] for pt in out["points"]) == [18.0, 25.0]
    assert out["offsetHours"] == 0.0
    assert abs(out["now"] - time.time()) < 5


def test_the_day_before_holds_only_the_day_before(plugin_two_days):
    out = _q(plugin_two_days, offsetHours=24)
    assert sorted(pt["avg"] for pt in out["points"]) == [12.0, 14.0]
    from history_mixin import HistoryMixin
    off = HistoryMixin._wall_clock_offset(24.0)   # 24, or 23/25 the day after a clock change
    assert out["offsetHours"] == off
    assert abs(out["now"] - (time.time() - off * 3600)) < 5         # the window ends a day ago
    assert out["before"] and out["before"]["v"] == 9.0             # carried in from before it
    start = out["now"] - 24 * 3600
    assert all(start - out["bucketSeconds"] <= pt["t"] <= out["now"] for pt in out["points"])


def test_the_window_is_bounded_by_row_id_at_both_ends(plugin_two_days):
    # The history table has no ts index: an unbounded upper end would read
    # every newer row. With an offset the query must carry an id < ? bound.
    seen = []
    orig = plugin_two_days._pk_clause
    def spy(lo, hi):
        seen.append((lo, hi))
        return orig(lo, hi)
    plugin_two_days._pk_clause = spy
    _q(plugin_two_days, offsetHours=24)
    assert seen and seen[-1][1] is not None, seen
    sql, args = orig(*seen[-1])
    assert "id < ?" in sql


def test_a_bad_offset_is_now(plugin_two_days):
    for bad in ("x", None, -5, float("nan"), float("inf")):
        assert _q(plugin_two_days, offsetHours=bad)["offsetHours"] == 0.0, bad
    # Clamped to 90 days, then lined up on the same clock time (review 16-12-2026).
    from history_mixin import HistoryMixin
    assert _q(plugin_two_days, offsetHours=99999)["offsetHours"] == HistoryMixin._wall_clock_offset(2160.0)
    # A number too long for a float is refused cleanly, never OverflowError.
    huge = 10 ** 400
    out = _q(plugin_two_days, offsetHours=huge, hours=huge)
    assert out["offsetHours"] == 0.0 and out["hours"] == 24.0


def test_the_cache_keys_the_offset_apart():
    p = bare_plugin()
    base = {"action": "series", "deviceId": 42, "state": "temperature", "hours": 24}
    assert p._history_key(base) != p._history_key(dict(base, offsetHours=24))
    assert p._history_key(base) == p._history_key(dict(base, offsetHours=0))
    # only a series can look back; the other actions ignore it
    assert p._history_params({"action": "states", "deviceId": 1, "offsetHours": 24})["offset"] == 0.0


def test_a_row_past_the_window_end_is_left_out_even_with_a_low_id(tmp_path):
    """Finding 74: the ts bound, not only the row-id bound, ends the window.
    A recent reading written with a low id (ids out of time order) sits
    inside the id range of yesterday's window but after its end."""
    db = tmp_path / "indigo_history.sqlite"
    conn = sqlite3.connect(str(db))
    conn.execute("CREATE TABLE device_history_42 (id INTEGER PRIMARY KEY, ts TEXT, temperature TEXT)")
    rows = [(50, "9.0"), (30, "12.0"), (2, "99.0"), (28, "13.0"), (26, "14.0"), (20, "18.0"), (3, "25.0")]
    for i, (hrs, t) in enumerate(rows, start=1):
        conn.execute("INSERT INTO device_history_42 (id, ts, temperature) "
                     f"VALUES (?, datetime('now','-{hrs} hours'), ?)", (i, t))
    conn.commit()
    conn.close()
    p = bare_plugin()
    p._history_db_path = lambda: str(db)
    seen = []
    orig = p._pk_clause
    p._pk_clause = lambda lo, hi: seen.append((lo, hi)) or orig(lo, hi)
    out = _q(p, offsetHours=24)
    lo, hi = seen[-1]
    assert lo <= 3 < hi, "the stray row must sit inside the id bounds, or this test proves nothing"
    vals = [pt["avg"] for pt in out["points"]]
    assert 99.0 not in vals and 12.0 in vals, vals


def test_whole_days_line_up_the_same_clock_time_across_a_clock_change(monkeypatch):
    """Finding 51: the day after the clocks go back, the same clock time a
    day earlier is 25 hours back; the day after they go forward, 23."""
    import os
    from history_mixin import HistoryMixin as HM
    from datetime import datetime
    old = os.environ.get("TZ")
    monkeypatch.setenv("TZ", "Europe/London")
    time.tzset()
    try:
        after_back = time.mktime(datetime(2026, 10, 25, 12, 0).timetuple())     # clocks went back at 2am
        after_fwd = time.mktime(datetime(2026, 3, 29, 12, 0).timetuple())       # clocks went forward at 1am
        plain = time.mktime(datetime(2026, 12, 16, 12, 0).timetuple())
        assert HM._wall_clock_offset(24.0, after_back) == 25.0
        assert HM._wall_clock_offset(24.0, after_fwd) == 23.0
        assert HM._wall_clock_offset(24.0, plain) == 24.0
        assert HM._wall_clock_offset(168.0, after_back) == 169.0
        assert HM._wall_clock_offset(30.0, after_back) == 30.0          # not whole days: as asked
        assert HM._wall_clock_offset(0.0, after_back) == 0.0
    finally:
        if old is None:
            monkeypatch.delenv("TZ")
        else:
            monkeypatch.setenv("TZ", old)
        time.tzset()
