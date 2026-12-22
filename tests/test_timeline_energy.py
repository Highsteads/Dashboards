#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_timeline_energy.py
# Description: The Timeline's battery and solar trace. Each point is the average
#              of five minutes, and it must also carry the last reading in them
#              where that was something else: the history holds only changes, so
#              that reading stands until the next one. The page held the average
#              and said 802 W of solar all evening on a day that ended at 0.
#              Run against a real SQLite table.
# Author:      CliveS & Claude Opus 5.6
# Date:        22-12-2026
# Version:     1.0

import sqlite3
import types

import pytest
from conftest import bare_plugin, load_plugin_module

DEV_ID = 77
TABLE = f"device_history_{DEV_ID}"
START = 1767225600                      # 2026-01-01 00:00 UTC


@pytest.fixture()
def trace(tmp_path, monkeypatch):
    """trace(rows, clock=None) -> the points. rows: (minutes after midnight,
    battery or None, solar or None), in the order they were written."""
    load_plugin_module()
    import history_db as hdb
    p = bare_plugin()
    monkeypatch.setattr(p, "_sigen_available", lambda: True, raising=False)
    monkeypatch.setattr(p, "_sigen_inverter", lambda: types.SimpleNamespace(id=DEV_ID), raising=False)
    made = []

    def run(rows, clock=lambda start, mins: mins):
        monkeypatch.setattr(p, "_clock_of", clock, raising=False)
        path = tmp_path / f"h{len(made)}.sqlite"
        made.append(path)
        conn = sqlite3.connect(str(path))
        conn.execute(f'CREATE TABLE "{TABLE}" (id INTEGER PRIMARY KEY, ts TEXT, batterysoc REAL, pvpowerwatts REAL, other TEXT)')
        for mins, soc, pv in rows:
            conn.execute(f'INSERT INTO "{TABLE}" (ts, batterysoc, pvpowerwatts, other) '
                         "VALUES (datetime(?, 'unixepoch'), ?, ?, 'x')", (START + int(mins * 60), soc, pv))
        conn.commit()
        hist = hdb.HistoryDB(backend=hdb.SQLITE, sqlite_path="unused")
        out = p._timeline_energy(hist, conn, (START, "2026-01-01 00:00:00", "2026-01-02 00:00:00"))
        conn.close()
        return out["points"]
    return run


def test_a_day_that_ends_at_nothing_carries_the_nothing(trace):
    pts = trace([(910, 71.0, 1604), (912, None, 0)])
    assert pts == [{"m": 910, "soc": 71.0, "pv": 802, "pvEnd": 0}]


def test_the_battery_too(trace):
    pts = trace([(290, 95.0, None), (292, 95.6, None), (294, 96.3, None)])
    assert pts == [{"m": 290, "soc": 95.6, "socEnd": 96.3, "pv": None}]


def test_nothing_extra_where_the_last_reading_is_the_average(trace):
    assert trace([(600, 50.0, 1200)]) == [{"m": 600, "soc": 50.0, "pv": 1200}]
    assert trace([(600, None, 1200.2), (601, None, 1199.9)]) == [{"m": 600, "soc": None, "pv": 1200}]


def test_each_reading_has_its_own_last_one(trace):
    """The log holds only what changed: the last row of a block may have no solar."""
    pts = trace([(600, 50.0, 100), (601, None, 300), (602, 50.4, None)])
    assert pts == [{"m": 600, "soc": 50.2, "socEnd": 50.4, "pv": 200, "pvEnd": 300}]


def test_blocks_come_in_order_and_other_rows_are_left_out(trace):
    pts = trace([(3, 40.0, 0), (4, None, None), (9.9, 41.0, None), (1439, 20.0, None)])
    assert [(p["m"], p["soc"], p["pv"]) for p in pts] == [(0, 40.0, 0), (5, 41.0, None), (1435, 20.0, None)]


def test_time_only_runs_forwards_when_the_clocks_go_back(trace):
    """The second pass through the repeated hour is left out, as before."""
    back = lambda start, mins: mins if mins < 120 else mins - 60
    pts = trace([(60, 50.0, None), (115, 49.0, None), (125, 48.0, None), (180, 47.0, None)], clock=back)
    assert [p["m"] for p in pts] == [60, 115, 120]
