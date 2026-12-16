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
# Version:     1.0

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
    assert out["offsetHours"] == 24.0
    assert abs(out["now"] - (time.time() - 24 * 3600)) < 5          # the window ends a day ago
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
    assert _q(plugin_two_days, offsetHours=99999)["offsetHours"] == 2160.0


def test_the_cache_keys_the_offset_apart():
    p = bare_plugin()
    base = {"action": "series", "deviceId": 42, "state": "temperature", "hours": 24}
    assert p._history_key(base) != p._history_key(dict(base, offsetHours=24))
    assert p._history_key(base) == p._history_key(dict(base, offsetHours=0))
    # only a series can look back; the other actions ignore it
    assert p._history_params({"action": "states", "deviceId": 1, "offsetHours": 24})["offset"] == 0.0
