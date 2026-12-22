#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_system_health_census.py
# Description: System Health (review 24-09-2026):
#              [49] a DISABLED device is left out of the in-error and
#              low-battery lists, as it always was from the quiet list — it is
#              off on purpose and its states are frozen;
#              [50] the Mac-vitals subprocess calls decode as UTF-8, because
#              text=True alone uses the host locale, ASCII in an Indigo host.
# Author:      CliveS & Claude Opus 5.5
#              One rule for a low battery, shared by Home and System health: a
#              low reading holds for two days unless the battery has since read
#              80 or more, and a reading replaced within minutes is ignored.
# Date:        22-12-2026
# Version:     1.1
import sqlite3
import subprocess
import time
from datetime import datetime, timezone
from types import SimpleNamespace

import pytest
from conftest import bare_plugin, load_plugin_module


def _dev(i, enabled, **kw):
    base = dict(id=i, name=f"Dev {i}", enabled=enabled, pluginId="x", errorState="",
                batteryLevel=None, states={}, lastChanged=None)
    base.update(kw)
    return SimpleNamespace(**base)


def test_disabled_devices_are_not_in_error_or_low_battery(monkeypatch):
    load_plugin_module()
    import health_mixin
    devs = [_dev(1, True, errorState="timeout"), _dev(2, False, errorState="timeout"),
            _dev(3, True, batteryLevel=5), _dev(4, False, batteryLevel=5),
            _dev(5, False, states={"batteryLow": "true"})]
    monkeypatch.setattr(health_mixin.indigo, "devices", devs)
    p = bare_plugin()
    p.pluginPrefs = {}
    out = p._device_health()
    assert [d["id"] for d in out["in_error"]] == [1]
    assert [d["id"] for d in out["low_battery"]] == [3]
    assert out["disabled"] == 3


def test_vitals_subprocess_output_is_decoded_as_utf8(monkeypatch):
    seen = []

    def fake_run(args, **kw):
        seen.append(kw)
        return SimpleNamespace(stdout="")
    monkeypatch.setattr(subprocess, "run", fake_run)
    bare_plugin()._mac_vitals()
    assert seen, "the vitals made no subprocess call"
    for kw in seen:
        assert kw.get("encoding") == "utf-8" and kw.get("errors") == "replace", kw


# ── the low-battery rule ─────────────────────────────────────────────────────

def _utc(epoch):
    return datetime.fromtimestamp(epoch, timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


def _batt(i, native=None, state=None, **kw):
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
    out = run([_batt(1, native=50)], {1: [(70, 50), (3, 20), (2, 50)]})
    assert out[1]["battery"] == 20 and out[1]["now"] == 50


def test_a_new_battery_clears_it(run):
    assert run([_batt(1, native=100)], {1: [(3, 20), (2, 100)]}) == {}
    # ... even before the logger has written the 100
    assert run([_batt(1, native=100)], {1: [(3, 20)]}) == {}


def test_a_low_reading_still_standing_at_the_window_start_counts(run):
    out = run([_batt(1, native=50)], {1: [(100, 20), (10, 50)]})
    assert out[1]["battery"] == 20


def test_a_low_reading_replaced_before_the_window_does_not(run):
    assert run([_batt(1, native=50)], {1: [(100, 20), (60, 50)]}) == {}


def test_a_momentary_zero_is_not_low(run):
    assert run([_batt(1, native=100)], {1: [(3, 0), (3 - 0.5 / 3600, 100)]}) == {}
    assert run([_batt(2, native=0)], {})[2]["battery"] == 0
    assert run([_batt(3, state=0)], {}) == {}
    # not yet at 80 again, so only the dropping of the momentary 0 clears it
    assert run([_batt(4, native=60)], {4: [(3, 0), (3 - 0.5 / 3600, 60)]}) == {}


def test_a_battery_state_reads_its_own_column(run):
    out = run([_batt(1, state=60)], {1: [(3, 15), (2, 60)]}, column="battery")
    assert out[1]["battery"] == 15 and out[1]["now"] == 60


def test_without_history_the_current_reading_decides(monkeypatch):
    load_plugin_module()
    import health_mixin
    monkeypatch.setattr(health_mixin.indigo, "devices",
                        [_batt(1, native=20), _batt(2, native=21),
                         _batt(3, state=None, states={"batteryLow": "true"}),
                         _batt(4, native=5, enabled=False), _batt(5, native=5, name="Old NOT USED")])
    p = bare_plugin()
    p.pluginPrefs = {}
    told = {}
    out = p._low_batteries(20, told)
    assert [(d["id"], d["battery"], d["alarm"]) for d in out] == [(3, None, True), (1, 20, False)]
    assert told == {"history": False}        # so no page speaks for the last two days
    assert p._device_health()["low_batt_history"] is False


def test_two_days_are_vouched_for_only_when_every_battery_was_read(run, monkeypatch):
    load_plugin_module()
    import health_mixin
    told = {}
    cls = health_mixin.HealthMixin
    real = cls._low_batteries
    monkeypatch.setattr(cls, "_low_batteries", lambda self, t, _told=None: real(self, t, told))
    run([_batt(1, native=50)], {1: [(70, 50)]})
    assert told == {"history": True}

    def broken(self, hist, conn, dev_id, native, since):
        raise ValueError("no table")
    monkeypatch.setattr(cls, "_battery_history", broken)
    assert run([_batt(1, native=50)], {1: [(70, 50)]}) == {}
    assert told == {"history": False}


def test_a_history_nobody_writes_to_does_not_vouch_for_two_days(run, monkeypatch):
    load_plugin_module()
    import health_mixin
    import history_db
    told = {}
    cls = health_mixin.HealthMixin
    real = cls._low_batteries
    monkeypatch.setattr(cls, "_low_batteries", lambda self, t, _told=None: real(self, t, told))
    monkeypatch.setattr(history_db.HistoryDB, "source_age_seconds", lambda self, now=None: 10 * 86400)
    assert set(run([_batt(1, native=20)], {1: [(300, 20)]})) == {1}     # the list itself is still made
    assert told == {"history": False}
    monkeypatch.setattr(history_db.HistoryDB, "source_age_seconds", lambda self, now=None: 3600)
    run([_batt(1, native=20)], {1: [(300, 20)]})
    assert told == {"history": True}


def test_system_health_uses_the_same_list(monkeypatch):
    load_plugin_module()
    import health_mixin
    monkeypatch.setattr(health_mixin.indigo, "devices", [])
    p = bare_plugin()
    p.pluginPrefs = {}
    p._low_batteries = lambda t, told=None: [{"id": 9, "battery": 20, "now": 50, "threshold_seen": t}]
    assert p._device_health()["low_battery"][0]["threshold_seen"] == 20


def _low_reply(p, built_ago):
    """handleLowBatteries with a list in the cache built `built_ago` seconds ago."""
    import json
    st = p._offpath()
    st["cache"]["lowbatt"] = (time.time() - built_ago,
                              {"ok": True, "threshold": 20, "items": [], "built": time.time() - built_ago})
    p._refuse_reflector = lambda action: None
    return json.loads(p.handleLowBatteries(None)["content"]), st


def test_the_low_battery_reply_says_how_old_its_list_is():
    reply, _ = _low_reply(bare_plugin(), 8 * 3600)
    assert 8 * 3600 <= reply["ageSec"] < 8 * 3600 + 5


def test_a_low_battery_list_over_five_minutes_old_is_built_again():
    _, st = _low_reply(bare_plugin(), 301)
    assert st["queue"].qsize() == 1
    _, st = _low_reply(bare_plugin(), 200)
    assert st["queue"].qsize() == 0


def test_a_new_low_battery_list_carries_the_time_it_was_built(monkeypatch):
    load_plugin_module()
    import health_mixin
    monkeypatch.setattr(health_mixin.indigo, "devices", [])
    p = bare_plugin()
    p.pluginPrefs = {}
    p._refuse_reflector = lambda action: None
    p.handleLowBatteries(None)
    _key, producer = p._offpath()["queue"].get_nowait()
    built = producer()
    assert abs(built["built"] - time.time()) < 5
    assert built["history"] is False         # no history in this rig, and Home is told so
    p._low_batteries = lambda t, told: told.update(history=True) or []
    assert producer()["history"] is True


def test_a_low_reading_thirty_hours_ago_still_holds(run):
    out = run([_batt(1, native=50)], {1: [(60, 100), (30, 15), (29, 50)]})
    assert out[1]["battery"] == 15


def test_a_reading_of_exactly_80_is_a_new_battery(run):
    assert run([_batt(1, native=80)], {1: [(10, 15), (5, 80)]}) == {}


def test_the_lowest_reading_is_the_one_shown(run):
    out = run([_batt(1, native=50)], {1: [(10, 15), (5, 20), (1, 50)]})
    assert out[1]["battery"] == 15
