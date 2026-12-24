#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_meter_fed_by.py
# Description: Contract test for two things the Plugs and Mains totals got
#              wrong or could not say.
#              1. A plug with Indigo's own lifetime counter (a Z-Wave plug) was
#                 left off the Plugs page, so the totals missed it.
#              2. A plug fed through another plug was added up twice. Settings
#                 says which is fed by which (meterFedBy) and every total then
#                 counts that electricity once, in the meter that feeds it.
# Author:      CliveS & Claude Sonnet 5.6
# Date:        22-12-2026
# Version:     1.0

import json
import sqlite3
import types
from datetime import date, datetime, timedelta
from unittest.mock import MagicMock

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


# ---- which devices are plugs -------------------------------------------------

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


# ---- the settings value --------------------------------------------------------

@pytest.mark.parametrize("raw, want", [
    (None, None),
    ({}, None),
    ({"2": 1}, {"2": 1}),
    ({"2": "1", "3": 2}, {"2": 1, "3": 2}),
])
def test_marks_that_are_accepted(raw, want):
    C, _ = mods()
    assert C.clean_fed_by(raw) == (want, "")


@pytest.mark.parametrize("raw, words", [
    ([1, 2], "object"),
    ({"2": 2}, "itself"),
    ({"2": 1, "1": 2}, "circle"),
    ({"2": 1, "1": 3, "3": 2}, "circle"),
    ({"2": None}, "pair"),
    ({"2": ""}, "pair"),
    ({"": 1}, "pair"),
    ({"2": True}, "pair"),
    ({"2": 1.5}, "pair"),
    ({"2": float("inf")}, "pair"),
    ({"2": -1}, "pair"),
    ({"two": 1}, "pair"),
    ({"2": 1, "02": 3}, "twice"),
    ({str(i): 9999 for i in range(1, 102)}, "at most"),
])
def test_marks_that_are_refused(raw, words):
    C, _ = mods()
    value, error = C.clean_fed_by(raw)
    assert value is None and words in error


def test_a_hand_edited_store_cannot_go_round():
    C, _ = mods()
    links = C.fed_by_links({"1": 2, "2": 1, "3": 1, "4": 4, "x": 1, "5": "y", "6": 3})
    assert links == {3: 1, 6: 3}                    # the circle and the rubbish are left out
    assert C.feeders(6, links) == [3, 1]
    assert C.feeders(1, {1: 2, 2: 1}) == [2]        # even handed a circle, it stops
    assert C.fed_by_links(["not", "a", "dict"]) == {}


@pytest.mark.parametrize("links, figures, want", [
    ({2: 1}, {1: 4.0, 2: 1.0}, {2: [1]}),                  # the feeder holds it
    ({2: 1}, {1: 0.05, 2: 1.0}, {1: [2]}),                 # smaller, but not nought
    ({2: 1}, {1: 0.0, 2: 1.0}, {1: [2]}),
    ({2: 1}, {1: 1.0, 2: 1.0}, {2: [1]}),                  # a tie goes to the feeder
    ({2: 1}, {1: 0.0, 2: 0.0}, {2: [1]}),
    ({2: 1}, {1: None, 2: 1.0}, {}),                       # no figure is not nought
    ({2: 1}, {1: 4.0, 2: None}, {}),
    ({2: 1}, {1: None, 2: 0.0}, {}),                       # its nought is still a figure
    ({2: 1}, {2: 0.0}, {}),
    ({2: 1, 3: 1}, {1: 3.0, 2: 2.0, 3: 2.0}, {1: [2, 3]}),  # the two together are more
    ({3: 2, 2: 1}, {1: 4.0, 3: 1.0}, {3: [1]}),            # through a middle with no figure
    ({3: 2, 2: 1}, {1: 2.0, 2: 1.0, 3: 5.0}, {1: [3], 2: [3]}),
    ({3: 2, 2: 1}, {1: 9.0, 2: 1.0, 3: 5.0}, {2: [1], 3: [1]}),
    ({3: 2, 2: 1}, {2: 1.0, 3: 5.0}, {2: [3]}),
    ({}, {1: 4.0, 2: 1.0}, {}),
])
def test_what_stands_for_what(links, figures, want):
    C, _ = mods()
    assert C.counted_once(links, figures) == want
    # Whatever is left to add up is never less than any one meter in it.
    total = sum(v for i, v in figures.items() if v is not None and i not in want)
    assert all(total >= v for v in figures.values() if v is not None)


def test_a_circle_handed_in_still_counts_every_meter():
    C, _ = mods()
    assert C.counted_once({1: 2, 2: 1}, {1: 3.0, 2: 4.0}) == {}


# ---- the Plugs page against a real history --------------------------------------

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
    assert by_id(out)[8]["countedIn"] == "" and by_id(out)[7]["countedIn"] == ""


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


@pytest.mark.usefixtures("london")
def test_a_fed_plug_is_counted_once_in_its_feeder(monkeypatch, tmp_path):
    p, _M, _ = rig(monkeypatch, tmp_path)
    plain = p._plug_costs()
    p.cfg_store = {"meterFedBy": {"7": 8}}             # marked after the days were saved
    out = p._plug_costs()
    child, parent = by_id(out)[7], by_id(out)[8]
    # Its own row is untouched, and says where it is counted.
    assert child["days"] == by_id(plain)[7]["days"]
    assert child["month"] == by_id(plain)[7]["month"]
    assert child["countedIn"] == "Power Station Plug" and parent["countedIn"] == ""
    # Day three: the feeder has no figure, so the fed plug counts itself.
    assert kwhs(out["daily"])[-4:] == last([1.0, 3.0, 4.0, 1.5])
    assert out["totals"]["today"] == parent["today"]
    assert out["totals"]["yesterday"] == parent["yesterday"]
    for span in ("today", "yesterday", "week", "month"):
        gone = plain["totals"][span]["kwh"] - out["totals"][span]["kwh"]
        twice = {"today": 0.4, "yesterday": 1.0, "week": 2.4, "month": 2.4}[span]
        assert gone == pytest.approx(twice, abs=0.01), span
        assert out["totals"][span]["pence"] < plain["totals"][span]["pence"]


@pytest.mark.usefixtures("london")
def test_a_feeder_reading_nought_is_no_figure(monkeypatch, tmp_path):
    p, _M, _ = rig(monkeypatch, tmp_path, {"7": 8}, parent_days=((2, 3.0), (1, 0.0), (0, 1.5)))
    out = p._plug_costs()
    assert kwhs(out["daily"])[-4:] == last([1.0, 3.0, 1.0, 1.5])
    assert out["totals"]["yesterday"]["kwh"] == pytest.approx(1.0, abs=0.003)


@pytest.mark.usefixtures("london")
def test_a_total_is_never_below_one_of_its_parts(monkeypatch, tmp_path):
    p, _M, _ = rig(monkeypatch, tmp_path, {"7": 8}, parent_days=((2, 3.0), (1, 0.05), (0, 1.5)))
    out = p._plug_costs()
    assert kwhs(out["daily"])[-4:] == last([1.0, 3.0, 1.0, 1.5])
    child, parent = by_id(out)[7], by_id(out)[8]
    # Each was the one added up on some day, so each says where it is counted on the others.
    assert child["countedIn"] == "Power Station Plug"
    assert parent["countedIn"] == "Kettle Plug"


@pytest.mark.usefixtures("london")
def test_a_pair_entered_the_wrong_way_round_gives_the_same_totals(monkeypatch, tmp_path):
    p, _M, _ = rig(monkeypatch, tmp_path, {"7": 8})
    right = p._plug_costs()
    p.cfg_store = {"meterFedBy": {"8": 7}}
    wrong = p._plug_costs()
    assert wrong["daily"] == right["daily"] and wrong["totals"] == right["totals"]


@pytest.mark.usefixtures("london")
def test_a_feeder_that_stops_answering_does_not_hide_the_fed_plug(monkeypatch, tmp_path):
    p, M, _ = rig(monkeypatch, tmp_path, {"7": 8}, parent_days=((2, 3.0), (1, 4.0), (0, 0.1)))
    M.indigo.devices[8].errorState = "no ack"
    out = p._plug_costs()
    assert out["totals"]["today"]["kwh"] == pytest.approx(0.4, abs=0.003)
    assert by_id(out)[8]["countedIn"] == "Kettle Plug"


@pytest.mark.usefixtures("london")
def test_only_a_meter_that_stood_in_is_named(monkeypatch, tmp_path):
    # 5 sits between them and has never had a figure.
    p, M, _ = rig(monkeypatch, tmp_path, {"7": 5, "5": 8})
    p._plug_costs()
    assert by_id(p._plug_costs())[7]["countedIn"] == "Power Station Plug"


@pytest.mark.usefixtures("london")
def test_a_missing_feeder_leaves_the_plug_counting_itself(monkeypatch, tmp_path):
    p, _M, _ = rig(monkeypatch, tmp_path, {"7": 12345})
    out = p._plug_costs()
    assert kwhs(out["daily"])[-4:] == last([1.0, 4.0, 5.0, 1.9])
    assert by_id(out)[7]["countedIn"] == ""


@pytest.mark.usefixtures("london")
def test_a_disabled_feeder_keeps_its_past_days_and_is_still_counted_once(monkeypatch, tmp_path):
    p, M, _ = rig(monkeypatch, tmp_path, {"7": 8})
    p._plug_costs()                                    # both days are now kept
    M.indigo.devices[8].enabled = False
    out = p._plug_costs()
    removed, child = by_id(out)[0], by_id(out)[7]
    assert kwhs(removed["days"])[-4:] == last([None, 3.0, 4.0, None])
    # Past days: in the feeder's kept figure, so once. Today: it counts itself.
    assert kwhs(out["daily"])[-4:] == last([1.0, 3.0, 4.0, 0.4])
    assert child["countedIn"] == "Power Station Plug (removed)"


@pytest.mark.usefixtures("london")
def test_a_deleted_feeder_is_still_named_from_the_saved_days(monkeypatch, tmp_path):
    p, M, _ = rig(monkeypatch, tmp_path, {"7": 8})
    p._plug_costs()
    del M.indigo.devices[8]
    out = p._plug_costs()
    assert by_id(out)[7]["countedIn"] == "Power Station Plug (removed)"
    assert kwhs(out["daily"])[-4:] == last([1.0, 3.0, 4.0, 0.4])


@pytest.mark.usefixtures("london")
def test_a_removed_fed_plug_is_not_added_back(monkeypatch, tmp_path):
    p, M, _ = rig(monkeypatch, tmp_path, {"7": 8})
    p._plug_costs()
    M.indigo.devices[7].enabled = False
    out = p._plug_costs()
    # Day three is the only one the feeder cannot speak for.
    assert kwhs(by_id(out)[0]["days"])[-4:] == last([1.0, None, None, None])
    assert kwhs(out["daily"])[-4:] == last([1.0, 3.0, 4.0, 1.5])


def test_a_mark_made_or_removed_shows_on_the_next_request(monkeypatch):
    load_plugin_module()
    asked = []
    p = bare_plugin()
    p._request_body = lambda action: ({}, None)
    p._evo_reply = lambda obj, status=200: obj
    p._offpath_get = lambda key, *a, **k: (asked.append(key), ("fresh", {"ok": True}))[1]
    p.cfg_store = {}
    p.handlePlugCosts(None)
    p.cfg_store = {"meterFedBy": {"7": 8}}
    p.handlePlugCosts(None)
    p.cfg_store = {"meterFedBy": {"7": 9}}
    p.handlePlugCosts(None)
    assert asked[0] == f"plugCosts {date.today().isoformat()}" and len(set(asked)) == 3


# ---- the Mains page's measured sum ----------------------------------------------

def mains(monkeypatch, marks, parent_watts=170.0, parent_on=True):
    plugin = load_plugin_module()
    p = bare_plugin()
    p._mains_owner_running = lambda pid, cache: True
    p.cfg_store = {"meterFedBy": marks}

    def dev(i, name, watts, enabled=True):
        return meter(RelayDevice, i, name, states={"curEnergyLevel": watts, "onOffState": True},
                     enabled=enabled, lastSuccessfulComm=datetime.now() - timedelta(seconds=5))

    monkeypatch.setattr(plugin.indigo, "devices", [
        dev(1, "Power Station Plug", parent_watts, parent_on),
        dev(2, "Disk Station Plug", 35.0),
        dev(3, "Kettle Plug", 10.0),
    ], raising=False)
    rows, metered = p._mains_live()
    return {r["id"]: r for r in rows}, metered


def test_measured_adds_a_fed_meter_once(monkeypatch):
    rows, metered = mains(monkeypatch, {"2": 1})
    assert metered == 180.0                             # 170 and 10, not 215
    assert rows[2]["countedIn"] == "Power Station Plug" and rows[2]["watts"] == 35.0
    assert rows[1]["countedIn"] == "" and rows[3]["countedIn"] == ""


def test_measured_is_never_below_the_fed_meter(monkeypatch):
    # The feeder reports only on change and still shows 2 W.
    rows, metered = mains(monkeypatch, {"2": 1}, parent_watts=2.0)
    assert metered == 45.0
    assert rows[1]["countedIn"] == "Disk Station Plug" and rows[2]["countedIn"] == ""


def test_measured_takes_no_power_off_for_a_meter_reading_below_nought(monkeypatch):
    rows, metered = mains(monkeypatch, {}, parent_watts=-4.0)
    assert metered == 45.0


def test_measured_without_a_mark_is_the_plain_sum(monkeypatch):
    rows, metered = mains(monkeypatch, {})
    assert metered == 215.0 and rows[2]["countedIn"] == ""


@pytest.mark.parametrize("parent_watts, parent_on, want", [
    (170.0, False, 45.0),       # the feeder is disabled: the fed meter counts itself
    (0.0, True, 45.0),          # the feeder reads nought beside 35 W: no reading
])
def test_measured_when_the_feeder_cannot_speak(monkeypatch, parent_watts, parent_on, want):
    rows, metered = mains(monkeypatch, {"2": 1}, parent_watts, parent_on)
    assert metered == want and rows[2]["countedIn"] == ""


# ---- Settings: the save and the list it offers ---------------------------------------

class _Action:
    def __init__(self, body):
        self.props = {"request_body": json.dumps(body)}


def saver(stored=None):
    p = bare_plugin()
    kept = {}

    def _save(clean):
        kept["clean"] = clean
        return {"config": clean}
    p._save_config_store = _save
    p._write_config_js = MagicMock()
    p._build_rooms_json = MagicMock()
    p._build_scenes_json = MagicMock()
    p.cfg_store = dict(stored or {})
    return p, kept


def save(p, cfg):
    reply = p.handleSaveDashboardsConfig(_Action({"config": cfg, "rev": p._config_rev()}))
    return json.loads(reply["content"]), reply["status"]


def test_a_mark_is_saved_and_an_empty_one_removed():
    p, kept = saver()
    body, status = save(p, {"meterFedBy": {"2": "1"}})
    assert status == 200 and kept["clean"]["meterFedBy"] == {"2": 1}
    p, kept = saver({"meterFedBy": {"2": 1}})
    body, status = save(p, {"meterFedBy": {}})
    assert status == 200 and "meterFedBy" not in kept["clean"]


def test_a_circle_is_refused_and_nothing_is_saved():
    p, kept = saver()
    body, status = save(p, {"meterFedBy": {"2": 1, "1": 2}})
    assert status == 400 and "circle" in body["error"] and not kept


def test_an_old_settings_page_cannot_write_over_the_marks():
    p, kept = saver({"meterFedBy": {"2": 1}, "_savedAt": 50.0})
    reply = p.handleSaveDashboardsConfig(_Action({"config": {"meterFedBy": {}}, "rev": "1.0"}))
    assert reply["status"] == 409 and not kept


def test_settings_is_offered_the_plugs_and_the_meters(monkeypatch):
    load_plugin_module()
    import plugs_mixin
    p = bare_plugin()
    devs = [meter(RelayDevice, 1, "Zulu Plug"),
            meter(SensorDevice, 2, "alpha Monitor", states={"curEnergyLevel": 3.0}),
            meter(SensorDevice, 3, "Door Contact", states={"onOffState": True}),
            meter(SensorDevice, 4, "Spare NOT USED", states={"curEnergyLevel": 1.0})]
    monkeypatch.setattr(plugs_mixin.indigo, "devices", devs)
    p._mains_row = lambda dev, running, now: {"id": dev.id} if "curEnergyLevel" in dev.states else None
    assert p._meter_choices() == [{"id": 2, "name": "alpha Monitor"}, {"id": 1, "name": "Zulu Plug"}]


def test_the_settings_reply_carries_the_list(monkeypatch):
    load_plugin_module()
    import config_mixin
    p, _ = saver()
    p._refuse_reflector = lambda action: None
    p._meter_choices = lambda: [{"id": 2, "name": "Disk Station Plug"}]
    p._effective_config = lambda: {}                     # the rest of the reply is not on test
    p._thermostats_for_settings = lambda devs: []
    p._room_folders = lambda: []
    p.guest_token, p.cam_login_hosts, p.cam_logins = "", set(), {}
    monkeypatch.setattr(config_mixin, "indigo",
                        types.SimpleNamespace(devices=_Coll(), actionGroups=_Coll()), raising=False)
    p.logger = MagicMock()
    reply = p.handleGetDashboardsConfig(_Action({}))
    assert reply["status"] == 200, reply["content"]
    assert json.loads(reply["content"])["meterDevices"] == [{"id": 2, "name": "Disk Station Plug"}]


# ---- no reading is not nought ------------------------------------------------------

def counter_rows(tmp_path, rows):
    conn = sqlite3.connect(str(tmp_path / "h.sqlite"))
    conn.execute("DELETE FROM device_history_8")
    conn.executemany("INSERT INTO device_history_8 (ts, accumenergytotal) VALUES (?, ?)", rows)
    conn.commit()
    conn.close()


def saved_for_8(tmp_path):
    return [d["kwh"].get("8") for d in json.load(open(tmp_path / "plug_costs.json"))["days"].values()]


@pytest.mark.usefixtures("london")
def test_a_counter_never_recorded_has_no_figure(monkeypatch, tmp_path):
    p, _M, starts = rig(monkeypatch, tmp_path)
    counter_rows(tmp_path, [(_utc(starts[-20] + 60), None), (_utc(starts[-3] + 60), None)])
    out = p._plug_costs()
    assert kwhs(by_id(out)[8]["days"]) == [None] * 30
    assert by_id(out)[8]["month"]["kwh"] is None and by_id(out)[8]["month"]["pence"] is None
    assert saved_for_8(tmp_path) == [None] * 29        # and no nought is kept


@pytest.mark.usefixtures("london")
def test_days_before_the_first_reading_of_the_counter_have_no_figure(monkeypatch, tmp_path):
    p, _M, starts = rig(monkeypatch, tmp_path)
    counter_rows(tmp_path, [(_utc(starts[-20] + 60), None),            # the table is older
                            (_utc(starts[-3] + 60), 100.0), (_utc(starts[-3] + 7200), 103.0)])
    out = p._plug_costs()
    assert kwhs(by_id(out)[8]["days"])[:27] == [None] * 27
    assert kwhs(by_id(out)[8]["days"])[-3:] == last([3.0, 0.0, 0.0], 3)


@pytest.mark.usefixtures("london")
def test_a_counter_that_has_not_moved_used_nothing(monkeypatch, tmp_path):
    p, _M, starts = rig(monkeypatch, tmp_path)
    counter_rows(tmp_path, [(_utc(starts[0] - 86400), 100.0)])         # one reading, before the page
    # Another meter writes every day: with nothing at all written, a day is not recorded.
    conn = sqlite3.connect(str(tmp_path / "h.sqlite"))
    conn.execute("DELETE FROM device_history_7")
    conn.executemany("INSERT INTO device_history_7 (ts, energykwhtoday) VALUES (?, ?)",
                     [(_utc(t + 600), 0.001) for t in starts])
    conn.commit()
    conn.close()
    out = p._plug_costs()
    assert kwhs(by_id(out)[8]["days"]) == [0.0] * 30
