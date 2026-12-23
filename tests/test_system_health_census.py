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
#              What does not answer has a list of its own, and a device marked
#              not used is counted as that (F-173, F-174).
# Date:        23-12-2026
# Version:     1.2
import sqlite3
import subprocess
import time
from datetime import datetime, timezone
from types import SimpleNamespace

import pytest
from conftest import bare_plugin, load_plugin_module


class RelayDevice(SimpleNamespace):
    """A plug or a switch: the plugin goes by the name of the class."""


def _dev(i, enabled, kind=SimpleNamespace, **kw):
    base = dict(id=i, name=f"Dev {i}", enabled=enabled, pluginId="x", deviceTypeId="", errorState="",
                batteryLevel=None, states={}, globalProps={}, lastChanged=None)
    base.update(kw)
    return kind(**base)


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


# ── what does not answer (F-173, F-174) ──────────────────────────────────────

NOW = datetime(2026, 12, 23, 18, 0)


class _Devices(list):
    """Iterated as Indigo's list is, and asked for one device by its id."""

    def __getitem__(self, i):
        return next(d for d in self if d.id == i)


@pytest.fixture
def census(monkeypatch):
    """census(devices, appliances=[(plug, its follower)]) -> the reply's devices part.
    stay: what Settings says must stay on, or need not."""
    load_plugin_module()
    import health_mixin

    def go(devs, appliances=(), gated=None, stay=None):
        monkeypatch.setattr(health_mixin.indigo, "devices", _Devices(devs))
        monkeypatch.setattr(health_mixin.indigo.server, "getTime", lambda: NOW, raising=False)
        p = bare_plugin()
        p.pluginPrefs = {}
        p.cfg_store = {"mustStayOn": stay or {}}
        p.room_extras = {"Utility": {"appliances": [{"label": "A machine", "monitorId": m, "cycleId": c} for m, c in appliances]}}
        p._presence_gated_map = lambda: gated or {}
        return p._device_health()
    return go


def _silent(i, enabled=True, **kw):
    return _dev(i, enabled, **{"states": {"deviceOnline": False}, "lastChanged": datetime(2026, 12, 23, 6, 51), **kw})


def test_a_device_its_plugin_cannot_reach_is_not_answering(census):
    out = census([_silent(1), _silent(2, states={"availability": "offline"}, lastChanged=None),
                  _silent(3, states={"connected": "False"}, lastChanged=datetime(2000, 1, 1)),   # Indigo's "never"
                  _dev(4, True, states={"deviceOnline": True, "availability": "online"}),
                  _silent(5, errorState="no answer"),              # said once, as an error
                  _silent(6, enabled=False), _silent(7, name="Old lamp NOT USED"),
                  _silent(8, states={}, errorState="Unreachable ")])      # and this error says no more than that
    six51 = datetime(2026, 12, 23, 6, 51).timestamp()
    assert [(d["id"], d["last"], d["usual"]) for d in out["not_answering"]] == [(1, six51, ""), (2, None, ""), (3, None, ""), (8, six51, "")]
    assert [d["id"] for d in out["in_error"]] == [5]


def test_a_plug_that_is_off_with_its_machine_is_no_news(census):
    def one(states, enabled=True, pair=(1, 2)):
        out = census([_silent(1), _dev(2, enabled, states=states)], [pair])
        return out["not_answering"][0]["usual"]
    assert one({"cycleState": "off"}) == one({"cycleState": "idle"}) == "machine"
    assert not one({"cycleState": "running"})                      # in the middle of a wash it should answer
    assert not one({"health": "ok"})                               # a fridge
    assert not one({"cycleState": "off"}, enabled=False)           # nobody is following it
    assert not one({"cycleState": "off"}, pair=(9, 2))             # another machine's plug
    assert not one({"cycleState": "off"}, pair=(1, 99))            # its follower was deleted


def test_a_device_whose_plugin_was_told_that_it_may_be_offline_is_no_news(census):
    def one(kind=RelayDevice, told=True, by="x", states=None, stay=None, **kw):
        devs = [_silent(1, kind=kind, globalProps={by: {"suppress_offline_alerts": told}}, **kw)]
        if states:
            devs.append(_dev(2, True, states=states))
        return census(devs, [(1, 2)], stay=stay)["not_answering"][0]["usual"]
    assert one(name="Kettle Plug") == one(name="Kettle Plug", told="true") == "machine"
    assert not one(told=False) and not one(told="false") and not one(told=None)
    assert not one(by="y")                                         # another plugin's setting
    assert one(name="Loft Lamp") == one(kind=SimpleNamespace, name="Shed Blind") == "told"     # no machine to be off
    assert not one(name="Kettle Plug", states={"cycleState": "running"})
    # What must stay on is never as usual when it is silent, whatever was ticked.
    assert not one(name="Freezer Plug") and not one(name="Pump Plug", stay={"1": True})
    assert one(name="Freezer Plug", stay={"1": False}) == "machine"


def test_a_bad_appliance_entry_costs_only_itself(census):
    good = [_silent(1), _dev(2, True, states={"cycleState": "off"})]
    assert census(good, [(None, None), ("x", 2), (1, 2)])["not_answering"][0]["usual"] == "machine"


def test_what_needs_a_look_comes_before_what_is_as_usual(census):
    out = census([_silent(1, name="A washer"), _dev(2, True, states={"cycleState": "off"}), _silent(3, name="Lamp"),
                  _silent(4, name="Car"), _dev(5, True, states={"presence": "away"}), _silent(6, name="Fan")],
                 [(1, 2)], gated={4: [5]})
    assert [(d["name"], d["usual"]) for d in out["not_answering"]] == [("Fan", ""), ("Lamp", ""), ("A washer", "machine"), ("Car", "away")]


def test_a_device_marked_not_used_is_counted_as_that(census, monkeypatch):
    import health_mixin
    devs = [_dev(1, True), _dev(2, False), _dev(3, True, name="Hall spare NOT USED"), _dev(4, False, name="not used 2")]
    out = census(devs)
    assert (out["total"], out["not_used"], out["enabled"], out["disabled"], out["known"]) == (2, 2, 1, 1, 4)
    # one that was never configured is in Indigo's count and not in its list
    monkeypatch.setattr(_Devices, "__len__", lambda self: 5)
    assert health_mixin.indigo.devices is not None and census(devs)["known"] == 5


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
