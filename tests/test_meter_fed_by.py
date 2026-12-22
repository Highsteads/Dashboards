#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_meter_fed_by.py
# Description: Contract test: a plug with Indigo's own lifetime counter (a
#              Z-Wave plug) is on the Plugs page and in its totals.
# Author:      CliveS & Claude Sonnet 5.6
# Date:        22-12-2026
# Version:     1.0

import json
import sqlite3
import types
from datetime import date, datetime

import pytest
from conftest import bare_plugin, load_plugin_module
from test_plug_costs import _Coll, _utc, london, mods, producer_rig  # noqa: F401

SHELLY = "com.clives.indigoplugin.shellydirect"
ZWAVE = "com.example.zwave"
TODAY = date(2026, 11, 8)


class RelayDevice(types.SimpleNamespace):
    pass


class DimmerDevice(types.SimpleNamespace):
    pass


class ThermostatDevice(types.SimpleNamespace):
    pass


class SensorDevice(types.SimpleNamespace):
    pass


def meter(cls, i, name, plugin=ZWAVE, states=None, **kw):
    base = dict(id=i, name=name, enabled=True, folderId=0, errorState="", deviceTypeId="",
                globalProps={}, pluginProps={}, pluginId=plugin,
                states=states if states is not None else {"accumEnergyTotal": 1.0})
    base.update(kw)
    return cls(**base)


def test_a_switch_with_indigos_own_counter_is_a_plug():
    C, _ = mods()
    want = ("accumEnergyTotal", "accumenergytotal", "lifetime")
    assert C.meter_for(ZWAVE, ["accumEnergyTotal", "curEnergyLevel"], switch=True) == want
    # A whole-house or circuit meter is not a switch, and stays out.
    assert C.meter_for(ZWAVE, ["accumEnergyTotal", "curEnergyLevel"]) is None
    # A switch with no counter has nothing to add up.
    assert C.meter_for(ZWAVE, ["curEnergyLevel"], switch=True) is None


def test_the_plugs_that_had_a_counter_keep_their_own():
    C, _ = mods()
    assert C.meter_for("com.clives.indigoplugin.z2mbridge", ["energy", "accumEnergyTotal"],
                       switch=True) == ("energy", "energy", "lifetime")
    assert C.meter_for(SHELLY, ["energyKwhToday", "accumEnergyTotal"], switch=True) == \
        ("energyKwhToday", "energykwhtoday", "daily")
    # A relay ShellyDirect says has no power monitoring is not a meter by any route.
    assert C.meter_for(SHELLY, ["energyKwhToday", "accumEnergyTotal"], "shellyRelay",
                       {"has_pm": False}, switch=True) is None


def test_the_list_takes_relays_and_dimmers_and_nothing_else(monkeypatch):
    load_plugin_module()
    import plugs_mixin
    devs = [meter(RelayDevice, 1, "Power Station Plug"),
            meter(DimmerDevice, 2, "Landing Light"),
            meter(ThermostatDevice, 3, "Floor Thermostat"),
            meter(SensorDevice, 4, "House Meter"),
            meter(RelayDevice, 5, "Off Plug", enabled=False),
            meter(RelayDevice, 6, "Plain Relay", states={"onOffState": True})]
    monkeypatch.setattr(plugs_mixin.indigo, "devices", devs)
    got = bare_plugin()._plug_meters()
    assert [d.id for d, _m in got] == [1, 2]
    assert got[0][1] == ("accumEnergyTotal", "accumenergytotal", "lifetime")


def rig(monkeypatch, tmp_path, marks=None, parent_days=((2, 3.0), (1, 4.0), (0, 1.5))):
    """producer_rig's Shelly plug 7 (1, 1, 1 and 0.4 kWh over the last four
    days), with a Z-Wave plug 8 beside it on a lifetime counter. The counter
    history starts two days ago, so day three has no figure for plug 8."""
    p, M, starts = producer_rig(monkeypatch, tmp_path, TODAY)
    conn = sqlite3.connect(str(tmp_path / "h.sqlite"))
    conn.execute("CREATE TABLE device_history_8 (id INTEGER PRIMARY KEY, ts TIMESTAMP, accumenergytotal REAL)")
    total = 100.0
    for back, used in parent_days:
        s = starts[-1 - back]
        if back == max(b for b, _u in parent_days):
            conn.execute("INSERT INTO device_history_8 (ts, accumenergytotal) VALUES (?, ?)",
                         (_utc(s + 60), total))
        total += used
        conn.execute("INSERT INTO device_history_8 (ts, accumenergytotal) VALUES (?, ?)",
                     (_utc(s + 7200), total))
    conn.commit()
    conn.close()
    M.indigo.devices[8] = meter(RelayDevice, 8, "Power Station Plug",
                                states={"accumEnergyTotal": total})
    p.cfg_store = {"meterFedBy": marks} if marks else {}
    p._not_used = lambda dev: False
    return p, M, starts


def by_id(out):
    return {row["id"]: row for row in out["plugs"]}


def last(values, n=4):
    return [None if v is None else pytest.approx(v, abs=0.003) for v in values[-n:]]


def kwhs(days):
    return [d["kwh"] for d in days]


@pytest.mark.usefixtures("london")
def test_the_counter_plug_is_added_from_its_history(monkeypatch, tmp_path):
    p, _M, _ = rig(monkeypatch, tmp_path)
    out = p._plug_costs()
    assert kwhs(by_id(out)[8]["days"])[-4:] == last([None, 3.0, 4.0, 1.5])
    assert kwhs(out["daily"])[-4:] == last([1.0, 4.0, 5.0, 1.9])
    assert out["totals"]["today"]["kwh"] == pytest.approx(1.9, abs=0.003)


@pytest.mark.usefixtures("london")
def test_saved_days_are_filled_in_for_a_new_plug_and_nothing_else_moves(monkeypatch, tmp_path):
    p, _M, starts = rig(monkeypatch, tmp_path)
    dev8 = _M.indigo.devices.pop(8)
    p._plug_costs()                                    # the ledger as it was, without plug 8
    path = tmp_path / "plug_costs.json"
    ledger = json.load(open(path))
    day = lambda back: datetime.fromtimestamp(starts[-1 - back]).strftime("%Y-%m-%d")
    ledger["days"][day(1)]["kwh"]["7"] = 9.0           # a kept figure the history no longer gives
    rate = ledger["days"][day(1)]["rate"]
    json.dump(ledger, open(path, "w"))

    _M.indigo.devices[8] = dev8
    out = p._plug_costs()
    assert kwhs(by_id(out)[7]["days"])[-2] == 9.0
    assert kwhs(by_id(out)[8]["days"])[-4:] == last([None, 3.0, 4.0, 1.5])
    after = json.load(open(path))["days"]
    assert after[day(1)]["kwh"] == {"7": 9.0, "8": pytest.approx(4.0, abs=0.003)}
    assert after[day(1)]["rate"] == rate
