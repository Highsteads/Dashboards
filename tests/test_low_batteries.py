#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_low_batteries.py
# Description: One rule for a low battery, shared by Home and System health: a
#              low reading holds for two days unless the battery has since read
#              80 or more, and a reading replaced within minutes is ignored.
# Author:      CliveS & Claude Sonnet 5.6
# Date:        22-12-2026
# Version:     1.0
import sqlite3
import time
from datetime import datetime, timezone
from types import SimpleNamespace

import pytest
from conftest import bare_plugin, load_plugin_module


def _utc(epoch):
    return datetime.fromtimestamp(epoch, timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


def _dev(i, native=None, state=None, **kw):
    states = {} if state is None else {"battery": state}
    base = dict(id=i, name=f"Dev {i}", enabled=True, pluginId="x", errorState="",
                batteryLevel=native, states=states, lastChanged=None)
    base.update(kw)
    return SimpleNamespace(**base)


@pytest.fixture
def run(monkeypatch, tmp_path):
    """run(devices, {dev_id: [(hours_ago, value), ...]}) -> {id: entry}."""
    load_plugin_module()
    import health_mixin
    import history_db

    def go(devs, history, column="batterylevel", threshold=20):
        path = str(tmp_path / f"h{len(list(tmp_path.iterdir()))}.sqlite")
        db = sqlite3.connect(path)
        now = time.time()
        for dev_id, rows in history.items():
            db.execute(f'CREATE TABLE device_history_{dev_id} '
                       f'(id INTEGER PRIMARY KEY, ts TIMESTAMP, "{column}" INTEGER)')
            for hours, value in rows:
                db.execute(f'INSERT INTO device_history_{dev_id} (ts, "{column}") VALUES (?, ?)',
                           (_utc(now - hours * 3600), value))
        db.commit()
        db.close()
        monkeypatch.setattr(health_mixin.indigo, "devices", devs)
        p = bare_plugin()
        p.pluginPrefs = {}
        p._history = lambda: history_db.HistoryDB(sqlite_path=path)
        return {d["id"]: d for d in p._low_batteries(threshold)}
    return go


def test_a_reading_of_20_in_the_last_two_days_holds(run):
    out = run([_dev(1, native=50)], {1: [(70, 50), (3, 20), (2, 50)]})
    assert out[1]["battery"] == 20 and out[1]["now"] == 50


def test_a_new_battery_clears_it(run):
    assert run([_dev(1, native=100)], {1: [(3, 20), (2, 100)]}) == {}
    # ... even before the logger has written the 100
    assert run([_dev(1, native=100)], {1: [(3, 20)]}) == {}


def test_a_low_reading_still_standing_at_the_window_start_counts(run):
    out = run([_dev(1, native=50)], {1: [(100, 20), (10, 50)]})
    assert out[1]["battery"] == 20


def test_a_low_reading_replaced_before_the_window_does_not(run):
    assert run([_dev(1, native=50)], {1: [(100, 20), (60, 50)]}) == {}


def test_a_momentary_zero_is_not_low(run):
    assert run([_dev(1, native=100)], {1: [(3, 0), (3 - 0.5 / 3600, 100)]}) == {}
    assert run([_dev(2, native=0)], {})[2]["battery"] == 0
    assert run([_dev(3, state=0)], {}) == {}


def test_a_battery_state_reads_its_own_column(run):
    out = run([_dev(1, state=60)], {1: [(3, 15), (2, 60)]}, column="battery")
    assert out[1]["battery"] == 15 and out[1]["now"] == 60


def test_without_history_the_current_reading_decides(monkeypatch):
    load_plugin_module()
    import health_mixin
    monkeypatch.setattr(health_mixin.indigo, "devices",
                        [_dev(1, native=20), _dev(2, native=21),
                         _dev(3, state=None, states={"batteryLow": "true"}),
                         _dev(4, native=5, enabled=False), _dev(5, native=5, name="Old NOT USED")])
    p = bare_plugin()
    p.pluginPrefs = {}
    out = p._low_batteries(20)
    assert [(d["id"], d["battery"], d["alarm"]) for d in out] == [(3, None, True), (1, 20, False)]


def test_system_health_uses_the_same_list(monkeypatch):
    load_plugin_module()
    import health_mixin
    monkeypatch.setattr(health_mixin.indigo, "devices", [])
    p = bare_plugin()
    p.pluginPrefs = {}
    p._low_batteries = lambda t: [{"id": 9, "battery": 20, "now": 50, "threshold_seen": t}]
    assert p._device_health()["low_battery"][0]["threshold_seen"] == 20
