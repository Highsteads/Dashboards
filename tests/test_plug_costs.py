#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_plug_costs.py
# Description: Contract test for the Plugs page (3.69.0): what every plug that
#              measures its own energy costs a day, priced at Flux's cheap
#              rate (CliveS, 08-11-2026).
#
#              WHAT IS LOCKED HERE
#              1. A small step back in a reading is jitter, not a restart. A
#                 Shelly's energyKwhToday steps back by a few watt-hours ~50
#                 times a day; reading each as a restart made the dehumidifier
#                 62 kWh for a day it used 2.47 (measured 08-11-2026).
#              2. A real restart, and a counter reset, are still counted in full.
#              3. Each past day is priced at the cheap rate published FOR that
#                 day (13.9p before 19-10-2026, 15.5p after), never today's.
#              4. Sums, "yesterday", "since" and the dearest-first order.
#              5. The producer against a real SQLite history: finished days are
#                 kept in the ledger only once settled, and are then read from
#                 it, not the history.
#              6. The page, the action and the menu tile agree.
#              7. The room beside a plug is a room, never a plugin's folder.
# Author:      CliveS & Claude Opus 5.5; Claude Opus 5.6
# Date:        23-12-2026
# Version:     1.1

import json
import os
import re
import sqlite3
import time
import types
import xml.etree.ElementTree as ET
from datetime import date, datetime, timezone

import pytest
from conftest import bare_plugin, load_plugin_module

HERE = os.path.dirname(os.path.abspath(__file__))
SP = os.path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Server Plugin")
PAGES = os.path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages")


@pytest.fixture
def london(monkeypatch):
    monkeypatch.setenv("TZ", "Europe/London")
    time.tzset()
    yield
    monkeypatch.undo()
    time.tzset()


def mods():
    load_plugin_module()                    # puts Server Plugin on sys.path
    import device_cost
    import plugs_mixin
    return device_cost, plugs_mixin


def spans(cheap, day="2026-11-07"):
    """An elec_rates_today_json list whose cheapest span is `cheap`."""
    return json.dumps([
        {"value_inc_vat": 25.6271, "valid_from": f"{day}T00:00:00Z", "valid_to": f"{day}T02:00:00Z"},
        {"value_inc_vat": cheap, "valid_from": f"{day}T02:00:00Z", "valid_to": f"{day}T05:00:00Z"},
        {"value_inc_vat": 35.7813, "valid_from": f"{day}T16:00:00Z", "valid_to": f"{day}T19:00:00Z"},
    ])


# ---- 1, 2: jitter and restarts ---------------------------------------------

def test_a_small_step_back_is_jitter_not_a_restart(london):
    C, _ = mods()
    t = int(time.mktime((2026, 11, 8, 0, 3, 0, 0, 0, -1)))
    # Real readings from the dehumidifier plug, 08-11-2026 00:03-00:13.
    rows = [(t, 0.0094), (t + 24, 0.0091), (t + 300, 0.0249), (t + 312, 0.0241), (t + 610, 0.0403)]
    used = C.kwh_between(C.kwh_slices(rows), t)
    assert used == pytest.approx(0.0403 - 0.0094, abs=1e-6)


def test_a_real_restart_is_still_counted_in_full(london):
    C, _ = mods()
    t = int(time.mktime((2026, 11, 8, 9, 0, 0, 0, 0, -1)))
    rows = [(t, 0.30), (t + 60, 0.32), (t + 120, 0.01), (t + 180, 0.05)]   # the plug starts again at 0
    assert C.kwh_between(C.kwh_slices(rows), t) == pytest.approx(0.02 + 0.01 + 0.04)


def test_a_counter_that_only_goes_up():
    C, _ = mods()
    rows = [(100, 6.90), (200, 6.93), (300, 6.928), (400, 6.95),          # 6.928 is jitter
            (500, 0.02), (600, 0.05)]                                    # then the counter is reset
    assert C.kwh_between(C.counter_slices(rows), 0) == pytest.approx(0.03 + 0.02 + 0.02 + 0.03)


@pytest.mark.parametrize("plugin_id, keys, want", [
    ("com.clives.indigoplugin.shellydirect", ["energyKwhToday", "powerWatts"], ("energyKwhToday", "energykwhtoday", "daily")),
    ("com.clives.indigoplugin.z2mbridge", ["energy", "power"], ("energy", "energy", "lifetime")),
    ("com.clives.indigoplugin.esphomebridge", ["energy", "totalEnergy"], ("totalEnergy", "totalenergy", "lifetime")),
    ("com.clives.indigoplugin.z2mbridge", ["temperature"], None),
    ("com.example.other", ["energyKwhToday"], None),
])
def test_which_state_a_plug_counts_in(plugin_id, keys, want):
    C, _ = mods()
    assert C.meter_for(plugin_id, keys) == want


@pytest.mark.parametrize("type_id, props, metered", [
    ("shellyRelay", {"has_pm": False}, False),
    ("shellyRelay", {"has_pm": "false"}, False),     # after a dialog save
    ("shellyRelay", {"has_pm": True}, True),
    ("shellyRelay", {"has_pm": "true"}, True),
    ("shellyRelay", {}, True),                       # ShellyDirect's own default
    ("shellyRelay", None, True),
    ("shellyEM", {"has_pm": False}, True),           # written whatever has_pm says
])
def test_a_relay_with_no_power_monitoring_is_not_a_meter(type_id, props, metered):
    C, _ = mods()
    got = C.meter_for("com.clives.indigoplugin.shellydirect", ["energyKwhToday"], type_id, props)
    assert (got is not None) is metered


def test_the_plugs_list_reads_has_pm_from_the_owning_plugins_props(monkeypatch):
    load_plugin_module()
    import plugs_mixin
    shelly = "com.clives.indigoplugin.shellydirect"

    def dev(i, has_pm):
        return types.SimpleNamespace(
            id=i, enabled=True, pluginId=shelly, deviceTypeId="shellyRelay",
            states={"energyKwhToday": 0.0}, pluginProps={},
            globalProps={shelly: {"has_pm": has_pm}})

    monkeypatch.setattr(plugs_mixin.indigo, "devices", [dev(1, True), dev(2, False)])
    assert [d.id for d, _m in bare_plugin()._plug_meters()] == [1]


# ---- 3: each day at its own rate ------------------------------------------

def test_a_day_is_priced_at_the_rate_published_for_it(london):
    C, _ = mods()
    d18 = int(time.mktime((2026, 10, 18, 0, 0, 0, 0, 0, -1)))
    d19 = int(time.mktime((2026, 10, 19, 0, 0, 0, 0, 0, -1)))
    d20 = int(time.mktime((2026, 10, 20, 0, 0, 0, 0, 0, -1)))
    published = [(d18 + 540, spans(13.9223, "2026-10-18")), (d19 + 1000, spans(15.473, "2026-10-19"))]
    assert C.rate_for_day(published, d18, d19)[0] == 13.9223
    assert C.rate_for_day(published, d19, d20)[0] == 15.473
    assert C.rate_for_day(published, d20, d20 + 86400) is None       # nothing written that day: unknown


@pytest.mark.parametrize("pence, words", [(0, "0p"), (4.2, "4.2p"), (42, "42p"), (99.6, "£1.00"), (261, "£2.61")])
def test_money_words(pence, words):
    C, _ = mods()
    assert C.money_words(pence) == words


def test_clocks_change_day_has_25_hours(london):
    _, M = mods()
    starts = M.day_starts(date(2026, 10, 26), days=3)              # 24, 25 (clocks back) and 26 October
    assert starts[1] - starts[0] == 24 * 3600
    assert starts[2] - starts[1] == 25 * 3600                      # 25 October is 25 hours long


# ---- 4: the report --------------------------------------------------------

def test_the_report_adds_up(london):
    _, M = mods()
    starts = M.day_starts(date(2026, 11, 8), days=8)
    r_old, r_new = (13.9223, 120, 300), (15.473, 120, 300)
    rates = [r_old, r_old, None, r_new, r_new, r_new, r_new, r_new]
    plugs = [
        {"id": 1, "name": "Kettle Plug", "room": "Kitchen", "kwh": [1, 1, 1, 1, 1, 1, 2, 0.5]},
        {"id": 2, "name": "Lamp Plug", "room": "Hall", "answering": False,
         "kwh": [None, None, None, None, None, 0.1, 0.1, 0.1]},
        {"id": 3, "name": "Idle Plug", "room": "", "kwh": [0] * 8},
    ]
    out = M.build_report(plugs, starts, rates, time.time())
    names = [p["name"] for p in out["plugs"]]
    assert names == ["Kettle Plug", "Lamp Plug", "Idle Plug"]          # dearest over 30 days first
    kettle, lamp, idle = out["plugs"]
    assert kettle["today"] == {"kwh": 0.5, "pence": round(0.5 * 15.473, 2), "unpriced": False, "missing": 0}
    assert kettle["yesterday"]["kwh"] == 2                              # the day before today, alone
    assert kettle["week"]["kwh"] == 7.5                                 # today and the six before
    # Day 0 and 1 at the old rate, day 2 has no rate (unpriced), the rest new.
    assert kettle["month"]["pence"] == pytest.approx(13.92 * 2 + 15.47 * 3 + 30.95 + 7.74)
    assert kettle["month"]["unpriced"] is True and kettle["week"]["unpriced"] is True
    assert kettle["today"]["unpriced"] is False and kettle["yesterday"]["unpriced"] is False
    assert lamp["since"] == datetime.fromtimestamp(starts[5]).strftime("%A %-d %B")
    assert lamp["answering"] is False
    assert idle["month"] == {"kwh": 0, "pence": 0.0, "unpriced": False, "missing": 0}
    assert out["totals"]["today"]["kwh"] == 0.6
    assert out["daily"][-1]["kwh"] == 0.6 and out["unpricedDays"] == 1
    assert out["rate"]["words"] == "15.5p a unit, the 2am to 5am rate"


# ---- 5: the producer against a real SQLite history -------------------------

class _Hist:
    """history_db's surface the producer uses, over a plain sqlite3 file."""

    def __init__(self, path):
        self.path = path

    def connect(self):
        return sqlite3.connect(self.path)

    @staticmethod
    def epoch(col="ts"):
        return f"CAST(strftime('%s', {col}) AS INTEGER)"

    @staticmethod
    def column_names(conn, dev_id):
        return [r[1] for r in conn.execute(f'PRAGMA table_info("device_history_{int(dev_id)}")')
                if r[1] not in ("id", "ts")]


def _utc(epoch):
    return datetime.fromtimestamp(epoch, timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


class _Coll(dict):
    def __iter__(self):
        return iter(self.values())


def producer_rig(monkeypatch, tmp_path, today):
    _, M = mods()
    starts = M.day_starts(today)
    db = str(tmp_path / "h.sqlite")
    conn = sqlite3.connect(db)
    conn.execute("CREATE TABLE device_history_7 (id INTEGER PRIMARY KEY, ts TIMESTAMP, energykwhtoday REAL)")
    conn.execute("CREATE TABLE variable_history_9 (id INTEGER PRIMARY KEY, ts TIMESTAMP, value TEXT)")
    # 1 kWh on each of the last three days before today, 0.4 so far today.
    for back, total in ((3, 1.0), (2, 1.0), (1, 1.0), (0, 0.4)):
        s = starts[-1 - back]
        for k, frac in enumerate((0.0, 0.5, 1.0)):
            conn.execute("INSERT INTO device_history_7 (ts, energykwhtoday) VALUES (?, ?)",
                         (_utc(s + 600 + k * 3600), round(total * frac + 0.001, 4)))
        conn.execute("INSERT INTO variable_history_9 (ts, value) VALUES (?, ?)",
                     (_utc(s + 1200), spans(10.0 if back >= 2 else 20.0)))
    conn.commit()
    conn.close()

    p = bare_plugin()
    p.pluginId = "com.clives.indigoplugin.dashboards"
    p._history = lambda: _Hist(db)
    p._plug_ledger_path = lambda: str(tmp_path / "plug_costs.json")
    dev = types.SimpleNamespace(id=7, name="Kettle Plug", enabled=True, folderId=0, errorState="",
                                deviceTypeId="shellyRelay", globalProps={},
                                pluginId="com.clives.indigoplugin.shellydirect",
                                states={"energyKwhToday": 0.401})
    fake = types.SimpleNamespace(
        devices=_Coll({7: dev}),
        variables={"elec_rates_today_json": types.SimpleNamespace(id=9, value=spans(20.0))})
    fake.devices.folders = {}
    monkeypatch.setattr(M, "indigo", fake, raising=False)
    monkeypatch.setattr(M, "date", types.SimpleNamespace(today=lambda: today))
    return p, M, starts


def test_a_plugins_own_folder_is_no_room(monkeypatch, tmp_path, london):
    p, M, _starts = producer_rig(monkeypatch, tmp_path, date(2026, 11, 8))
    p.cfg_store = {"roomFolders": ["Kitchen", "Hall"]}
    kettle = M.indigo.devices[7]
    M.indigo.devices.folders = {1: types.SimpleNamespace(name="Kitchen"), 2: types.SimpleNamespace(name="Radio Bridge")}

    def room_in(folder):
        kettle.folderId = folder
        return p._plug_costs()["plugs"][0]["room"]
    # a room; the bridge's folder; none at all; one that has been deleted
    assert [room_in(f) for f in (1, 2, 0, 3)] == ["Kitchen", "", "", ""]


def test_the_producer_reads_the_history_and_keeps_finished_days(monkeypatch, tmp_path, london):
    p, M, starts = producer_rig(monkeypatch, tmp_path, date(2026, 11, 8))
    out = p._plug_costs()
    kettle = out["plugs"][0]
    got = [d["kwh"] for d in kettle["days"]][-4:]
    assert got == [pytest.approx(1.0, abs=0.002), pytest.approx(1.0, abs=0.002),
                   pytest.approx(1.0, abs=0.002), pytest.approx(0.4, abs=0.002)]
    pences = [d["pence"] for d in kettle["days"]][-4:]
    assert pences[0] == pytest.approx(10.0, abs=0.05) and pences[2] == pytest.approx(20.0, abs=0.05)
    # Days before the plug's history are "not recorded", not zero.
    assert kettle["days"][0]["kwh"] is None and kettle["since"]

    ledger = json.load(open(tmp_path / "plug_costs.json"))
    yesterday = datetime.fromtimestamp(starts[-2]).strftime("%Y-%m-%d")
    assert ledger["days"][yesterday]["kwh"]["7"] == pytest.approx(1.0, abs=0.002)
    assert ledger["days"][yesterday]["rate"][0] == 20.0
    assert datetime.fromtimestamp(starts[-1]).strftime("%Y-%m-%d") not in ledger["days"]

    # A kept day is read from the ledger from then on, not from the history.
    ledger["days"][yesterday]["kwh"]["7"] = 5.0
    json.dump(ledger, open(tmp_path / "plug_costs.json", "w"))
    again = p._plug_costs()
    assert again["plugs"][0]["yesterday"]["kwh"] == 5.0


def test_without_the_history_today_comes_from_the_plug_and_nothing_is_kept(monkeypatch, tmp_path, london):
    p, M, _ = producer_rig(monkeypatch, tmp_path, date(2026, 11, 8))

    def no_history():
        raise ValueError("no SQL Logger")
    p._history = no_history
    out = p._plug_costs()
    assert out["plugs"][0]["today"]["kwh"] == 0.401
    assert out["plugs"][0]["yesterday"]["kwh"] is None
    assert not os.path.exists(tmp_path / "plug_costs.json")


# ---- 6: the page, the action and the menu ----------------------------------

def test_page_action_and_menu_agree():
    root = ET.parse(os.path.join(SP, "Actions.xml")).getroot()
    action = next(a for a in root.iter("Action") if a.get("id") == "plugCosts")
    assert action.get("uiPath") == "hidden" and action.find("CallbackMethod").text == "handlePlugCosts"
    html = open(os.path.join(PAGES, "plugs.html"), encoding="utf-8").read()
    assert 'DashUI.message("plugCosts"' in html
    # Every span the report carries per plug has a column in the list (yesterday added 3.69.1), and Now before them (3.113.0).
    columns = re.search(r"const BY = (\[\[.*?\]\]);", html).group(1)
    assert re.findall(r'\["(\w+)",', columns) == ["now", "today", "yesterday", "week", "month"]
    view = open(os.path.join(PAGES, "plugs-view.js"), encoding="utf-8").read()
    assert 'const SPANS = ["today", "yesterday", "week", "month"];' in view
    assert "href: 'plugs.html'" in open(os.path.join(PAGES, "dashboards-nav.js"), encoding="utf-8").read()
    assert 'href: "plugs.html"' in open(os.path.join(PAGES, "money-view.js"), encoding="utf-8").read()


def test_the_handler_answers_from_the_offpath_pool(monkeypatch):
    p = bare_plugin()
    seen = {}

    def offpath(key, producer, ttl, wait=None, lane=None):
        seen.update(key=key, lane=lane)
        return "fresh", {"ok": True}
    p._offpath_get = offpath
    p._evo_reply = lambda payload, status=200: {"status": status, "content": json.dumps(payload)}
    action = types.SimpleNamespace(props={"request_body": "{}", "headers": {"Content-Type": "application/json"}})
    reply = p.handlePlugCosts(action)
    assert reply["status"] == 200 and seen == {"key": f"plugCosts {date.today().isoformat()}", "lane": "plugs"}
    p._offpath_get = lambda *a, **k: ("pending", None)
    assert p.handlePlugCosts(action)["status"] == 503


def test_what_was_added_up_before_midnight_is_not_kept_for_after_it(monkeypatch):
    """It is kept for five minutes, and yesterday's sum was today's until they were over."""
    _, M = mods()
    p, asked, day = bare_plugin(), [], [date(2026, 12, 22)]
    p._offpath_get = lambda key, *a, **k: (asked.append(key), ("fresh", {}))[1]
    monkeypatch.setattr(M, "date", types.SimpleNamespace(today=lambda: day[0]))
    for links in ({}, {"7": 8}):
        p.cfg_store = {"meterFedBy": links}
        day[0] = date(2026, 12, 22)
        p._plug_report()
        p._plug_report()
        day[0] = date(2026, 12, 23)
        p._plug_report()
    assert asked[0] == asked[1] != asked[2] and asked[3] == asked[4] != asked[5] and len(set(asked)) == 4


def test_a_new_devices_zero_placeholder_is_not_a_slice():
    C, _ = mods()
    # Indigo writes 0.0 when the device is created; the plug's real count
    # (3.6 kWh from before it was added) arrives seconds later.
    assert C.counter_slices([(1000, 0.0), (1004, 3.6)]) == []
    assert C.counter_slices([(1000, 0.0), (1004, 3.6), (2000, 3.65)]) == [(2000, pytest.approx(0.05))]
    # A real counter that starts at 0 and climbs slowly still counts.
    assert C.counter_slices([(1000, 0.0), (1500, 0.02)]) == [(1500, pytest.approx(0.02))]


# ---- review 26-11-2026: readings that are not use, reads that fail ---------

def test_a_count_that_changes_unit_is_a_new_starting_line():
    C, _ = mods()
    # Bathroom Combi Boiler Plug, 24-11-2026: Indigo's 0.0, the plug's count in
    # Wh, then the same count in kWh. The page said 3.78 kWh for 0.18 used.
    rows = [(0, 0.0), (1, 3596.0), (4, 3.6), (1371, 3.61), (1854, 3.62)]
    assert C.kwh_between(C.counter_slices(rows), 0) == pytest.approx(0.02)
    # After a gap long enough that no ceiling could tell.
    assert C.kwh_between(C.counter_slices([(0, 3596.0), (7200, 3.6), (7300, 3.61)]), 0) == pytest.approx(0.01)
    # And the other way round.
    assert C.kwh_between(C.counter_slices([(0, 3.68), (600, 3.69), (7800, 3690.0)]), 0) == pytest.approx(0.01)
    assert C.rescaled(3596.0, 3.6) and C.rescaled(3.69, 3690.0)
    assert not C.rescaled(6.95, 0.02) and not C.rescaled(0.0, 3.6)


def test_more_than_the_supply_can_carry_is_not_use(london):
    C, _ = mods()
    # One zero reading, then the lifetime count again: 3,682 kWh in a minute.
    rows = [(0, 3682.5), (600, 3682.6), (660, 0.0), (720, 3682.6), (1320, 3682.7)]
    assert C.kwh_between(C.counter_slices(rows), 0) == pytest.approx(0.2)
    t = int(time.mktime((2026, 11, 8, 9, 0, 0, 0, 0, -1)))
    daily = [(t, 0.30), (t + 60, 62.0), (t + 120, 62.01)]
    assert C.kwh_between(C.kwh_slices(daily), t) == pytest.approx(0.01)
    assert C.plausible(0.4, 60) and not C.plausible(3.6, 3) and C.plausible(20.0, 3600)


def _kept(tmp_path, starts, back=2):
    path = tmp_path / "plug_costs.json"
    days = json.load(open(path))["days"] if os.path.exists(path) else {}
    return days.get(datetime.fromtimestamp(starts[-back]).strftime("%Y-%m-%d")) or {}


def test_a_read_that_fails_is_not_kept_as_nothing_recorded(monkeypatch, tmp_path, london):
    p, M, starts = producer_rig(monkeypatch, tmp_path, date(2026, 11, 8))
    real = p._plug_rows

    def locked(*_a, **_k):
        raise sqlite3.OperationalError("database is locked")
    p._plug_rows = locked
    out = p._plug_costs()
    assert out["plugs"][0]["yesterday"]["kwh"] is None
    assert "7" not in (_kept(tmp_path, starts).get("kwh") or {})
    p._plug_rows = real
    again = p._plug_costs()
    assert again["plugs"][0]["yesterday"]["kwh"] == pytest.approx(1.0, abs=0.002)
    assert _kept(tmp_path, starts)["kwh"]["7"] == pytest.approx(1.0, abs=0.002)


def test_a_rate_read_that_fails_is_not_kept_as_no_price(monkeypatch, tmp_path, london):
    p, M, starts = producer_rig(monkeypatch, tmp_path, date(2026, 11, 8))
    real = p._rate_history

    def locked(*_a, **_k):
        raise sqlite3.OperationalError("database is locked")
    p._rate_history = locked
    p._plug_costs()
    assert "rate" not in _kept(tmp_path, starts)
    p._rate_history = real
    p._plug_costs()
    assert _kept(tmp_path, starts)["rate"][0] == 20.0


def test_a_plug_off_the_network_is_not_answering(monkeypatch, tmp_path, london):
    p, M, _ = producer_rig(monkeypatch, tmp_path, date(2026, 11, 8))
    assert p._plug_costs()["plugs"][0]["answering"] is True
    dev = M.indigo.devices[7]
    for states in ({"deviceOnline": False}, {"deviceOnline": "False"}, {"connected": "false"},
                   {"availability": "Offline"}):
        dev.states = dict({"energyKwhToday": 0.401}, **states)
        assert M.plug_answering(dev) is False, states
    dev.states = {"energyKwhToday": 0.401, "deviceOnline": True, "availability": "online"}
    assert M.plug_answering(dev) is True
    dev.errorState = "offline"
    assert M.plug_answering(dev) is False


def test_an_old_ledger_is_worked_out_again():
    _, M = mods()
    assert M.PLUGS_LEDGER_VERSION >= 2          # 1 held days counted before the fixes above


# ---- a meter that disagrees with its own watts -------------------------------

def _eight_days(today=date(2026, 11, 8)):
    _, M = mods()
    return M.day_starts(today, days=8)


def test_watts_are_added_up_a_value_holding_until_the_next(london):
    C, _ = mods()
    starts = _eight_days()
    rows = [(starts[0], 50.0), (starts[2] + 43200, 100.0), (starts[2] + 43300, float("nan")),
            (starts[3], -4.0)]
    got = C.watts_kwh(rows, starts)
    assert got[0] == pytest.approx(1.2) and got[1] == pytest.approx(1.2)
    assert got[2] == pytest.approx(1.8), "half a day at 50 W, half at 100 W; bad rows skipped"
    assert got[3] == pytest.approx(2.4), "the last good value holds"
    assert got[-1] is None, "today has no end yet"
    # A day that began before the first reading is not known.
    late = C.watts_kwh([(starts[1] + 10, 50.0)], starts)
    assert late[0] is None and late[1] is None and late[2] == pytest.approx(1.2)
    # The day the clocks go back is 25 hours of watts.
    _, M = mods()
    back = M.day_starts(date(2026, 10, 26), days=3)
    assert C.watts_kwh([(back[0], 1000.0)], back)[:2] == [pytest.approx(24.0), pytest.approx(25.0)]


def test_a_meter_saying_twice_its_watts_is_marked(london):
    C, _ = mods()
    starts = _eight_days()
    rows = [(starts[0] + h * 3600, round(0.1 * h, 4)) for h in range(0, 7 * 24 + 1)]
    counter = C.daily_kwh(C.counter_slices(rows), starts)[:-1]
    half = C.watts_kwh([(starts[0], 50.0)], starts)[:-1]
    flag = C.meter_disagrees(counter, half)
    assert flag["days"] == 7
    assert flag["kwh"] == pytest.approx(16.8, abs=0.11) and flag["wattsKwh"] == pytest.approx(8.4)
    assert C.meter_disagrees(counter, C.watts_kwh([(starts[0], 100.0)], starts)[:-1]) is None


def test_a_meter_is_marked_only_on_seven_full_days_and_one_way(london):
    C, _ = mods()
    assert C.meter_disagrees([2.0] * 6, [1.0] * 6) is None, "six days are not enough"
    assert C.meter_disagrees([2.0] * 6 + [None], [1.0] * 6 + [3.0]) is None
    assert C.meter_disagrees([2.0] * 7, [1.0] * 6 + [None]) is None
    # Only the last seven days with both figures are used.
    assert C.meter_disagrees([2.0] * 7 + [1.0] * 7, [1.0] * 14) is None
    # Watts far above the meter is a plug off the air holding an old figure.
    assert C.meter_disagrees([1.0] * 7, [3.0] * 7) is None
    # Too little to judge.
    assert C.meter_disagrees([0.02] * 7, [0.0] * 7) is None
    # Within 30 per cent and a little is not a disagreement.
    assert C.meter_disagrees([1.3] * 7, [1.0] * 7) is None


def test_a_halved_last_reading_waits_for_the_next_one():
    """Nothing after it to show it stayed down, so nothing is counted yet."""
    C, _ = mods()
    assert C.counter_slices([(0, 52.27), (600, 26.14)]) == []


def test_the_day_after_a_silent_spell_is_not_judged(london):
    """The SQL Logger off for three days: the counter's catch-up lands on the
    next day and the watts for those days are gone, on a healthy plug."""
    C, M = mods()
    starts = M.day_starts(date(2026, 11, 14), days=12)
    gap = [3, 4, 5]
    rows = [(starts[0] + h * 3600, round(100 + 0.05 * h, 3))
            for h in range(0, 11 * 24) if h // 24 not in gap]
    counter = C.daily_kwh(C.counter_slices(rows), starts)[:-1]
    watts = C.watts_kwh([(starts[0], 50.0)], starts)[:-1]
    blank = [i in gap for i in range(len(counter))]
    counter = [None if b else v for v, b in zip(counter, blank)]
    watts = [None if b else v for v, b in zip(watts, blank)]
    assert C.meter_disagrees(counter, watts, blank) is None
    # A plug that really does read double is still marked round the same gap.
    double = [None if v is None else 2 * v for v in watts]
    assert C.meter_disagrees(double, watts, blank)["days"] == 7


def test_the_page_tells_the_check_which_days_were_silent(monkeypatch, tmp_path, london):
    p, M, starts = _gap(monkeypatch, tmp_path, other_writes_in_gap=False)
    real, asked = M.C.meter_disagrees, []
    monkeypatch.setattr(M.C, "meter_disagrees", lambda *a: asked.append(a) or real(*a))
    for _ in range(2):                                          # worked out, then from the kept days
        del asked[:]
        p._plug_costs()
        assert asked and all(len(a) == 3 and a[2][-2] is True and a[2][-1] is False for a in asked)


def test_a_counter_halved_by_a_setting_carries_on_counting():
    C, _ = mods()
    rows = [(0, 52.27), (600, 26.14), (1200, 26.15), (1800, 26.16)]
    assert C.kwh_between(C.counter_slices(rows), 0) == pytest.approx(0.02)
    # One low reading that goes straight back is still ignored.
    assert C.kwh_between(C.counter_slices([(0, 52.27), (600, 26.14), (1200, 52.28)]), 0) == pytest.approx(0.01)
    # Just under half, hours later, is the same new starting line, not 26 kWh used.
    rows = [(0, 52.27), (7200, 26.13), (14400, 26.20)]
    assert C.kwh_between(C.counter_slices(rows), 0) == pytest.approx(0.07)
    # With nothing after it yet, nothing is counted and the old line is kept.
    assert C.counter_slices([(0, 52.27), (7200, 26.13)]) == []
    # A smaller step down (-10 per cent) too.
    assert C.kwh_between(C.counter_slices([(0, 50.0), (600, 45.0), (1200, 45.1)]), 0) == pytest.approx(0.1)
    # A real reset near nought is still counted.
    assert C.kwh_between(C.counter_slices([(0, 6.95), (600, 0.02), (1200, 0.05)]), 0) == pytest.approx(0.05)


def _with_watts(monkeypatch, tmp_path, watts, days=8):
    """producer_rig, but a lifetime counter rising 2.4 kWh a day beside `watts`."""
    p, M, starts = producer_rig(monkeypatch, tmp_path, date(2026, 11, 8))
    conn = sqlite3.connect(str(tmp_path / "h.sqlite"))
    conn.execute("CREATE TABLE device_history_8 (id INTEGER PRIMARY KEY, ts TIMESTAMP, energy REAL, power REAL)")
    conn.execute("INSERT INTO device_history_8 (ts, energy, power) VALUES (?, 5.0, ?)",
                 (_utc(starts[-1 - days] - 60), watts))
    total = 5.0
    for s in starts[-1 - days:-1]:
        for h in range(24):
            total += 0.1
            conn.execute("INSERT INTO device_history_8 (ts, energy) VALUES (?, ?)",
                         (_utc(s + h * 3600 + 1800), round(total, 4)))
    conn.commit()
    conn.close()
    dev = types.SimpleNamespace(id=8, name="Boiler Plug", enabled=True, folderId=0, errorState="",
                                deviceTypeId="plug", globalProps={},
                                pluginId="com.clives.indigoplugin.z2mbridge",
                                states={"energy": total, "power": watts})
    M.indigo.devices[8] = dev
    return p, M, starts


def test_the_report_marks_the_plug_and_keeps_its_watts_days(monkeypatch, tmp_path, london):
    p, M, starts = _with_watts(monkeypatch, tmp_path, 50.0)
    out = {x["id"]: x for x in p._plug_costs()["plugs"]}
    assert out[8]["meterDisagrees"] == {"days": 7, "kwh": pytest.approx(16.8, abs=0.01),
                                        "wattsKwh": pytest.approx(8.4)}
    assert out[7]["meterDisagrees"] is None          # no watts column: no check
    assert out[8]["yesterday"]["kwh"] == pytest.approx(2.4, abs=0.001), "the figure is not altered"
    kept = _kept(tmp_path, starts)
    assert kept["watts"]["8"] == pytest.approx(1.2) and kept["watts"]["7"] is None
    # From the kept days, without reading them again.
    reads = []
    real = p._plug_rows
    p._plug_rows = lambda h, c, dev_id, col, start: reads.append((dev_id, col, start)) or real(h, c, dev_id, col, start)
    again = {x["id"]: x for x in p._plug_costs()["plugs"]}
    assert again[8]["meterDisagrees"] == out[8]["meterDisagrees"]
    assert [col for _i, col, _s in reads if col == "power"] == [], "the watts are not read again"
    assert all(start == starts[-1] for _i, _c, start in reads), "finished days are not read again"


def test_a_watts_read_that_fails_is_asked_again(monkeypatch, tmp_path, london):
    p, M, starts = _with_watts(monkeypatch, tmp_path, 50.0)
    real = p._plug_rows

    def locked(h, c, dev_id, col, start):
        if col == "power":
            raise sqlite3.OperationalError("database is locked")
        return real(h, c, dev_id, col, start)
    p._plug_rows = locked
    out = {x["id"]: x for x in p._plug_costs()["plugs"]}
    assert out[8]["meterDisagrees"] is None
    assert "8" not in (_kept(tmp_path, starts).get("watts") or {})
    assert _kept(tmp_path, starts)["kwh"]["8"] == pytest.approx(2.4, abs=0.001)
    p._plug_rows = real
    again = {x["id"]: x for x in p._plug_costs()["plugs"]}
    assert again[8]["meterDisagrees"] is not None


# ---- a plug that has never sent a figure --------------------------------------

def _lifetime_plug(monkeypatch, tmp_path, state, readings, kind="z2m"):
    """producer_rig plus one more plug, id 8, with `readings` two days ago."""
    p, M, starts = producer_rig(monkeypatch, tmp_path, date(2026, 11, 8))
    z2m = kind == "z2m"
    col = "energy" if z2m else "energykwhtoday"
    conn = sqlite3.connect(str(tmp_path / "h.sqlite"))
    conn.execute(f"CREATE TABLE device_history_8 (id INTEGER PRIMARY KEY, ts TIMESTAMP, {col} REAL)")
    for n, value in enumerate(readings):
        conn.execute(f"INSERT INTO device_history_8 (ts, {col}) VALUES (?, ?)", (_utc(starts[-3] + 600 + n * 3600), value))
    conn.commit()
    conn.close()
    M.indigo.devices[8] = types.SimpleNamespace(
        id=8, name="Spare Plug", enabled=True, folderId=0, errorState="", globalProps={},
        deviceTypeId="plug" if z2m else "shellyRelay",
        pluginId="com.clives.indigoplugin." + ("z2mbridge" if z2m else "shellydirect"),
        states={"energy" if z2m else "energyKwhToday": state})
    return p


def _spare(p):
    return next(x for x in p._plug_costs()["plugs"] if x["id"] == 8)


def test_a_counter_that_has_only_ever_read_nought_is_not_used_nothing(monkeypatch, tmp_path, london):
    p = _lifetime_plug(monkeypatch, tmp_path, 0.0, [0.0, 0.0])
    spare = _spare(p)
    assert spare["month"]["kwh"] is None and spare["month"]["pence"] is None
    assert all(d["kwh"] is None for d in spare["days"])
    assert _spare(p)["month"]["kwh"] is None, "from the kept days too"
    ledger = json.load(open(tmp_path / "plug_costs.json"))
    assert any(d["kwh"].get("8") == 0 for d in ledger["days"].values()), "what was kept is left alone"


def test_a_counter_with_a_figure_that_did_not_move_used_nothing(monkeypatch, tmp_path, london):
    p = _lifetime_plug(monkeypatch, tmp_path, 6.93, [6.93, 6.93])
    assert _spare(p)["month"]["kwh"] == 0


def test_a_new_count_of_nought_with_use_earlier_keeps_its_days(monkeypatch, tmp_path, london):
    p = _lifetime_plug(monkeypatch, tmp_path, 0.0, [1.0, 1.5])
    assert _spare(p)["month"]["kwh"] == 0.5


def test_a_count_from_midnight_reading_nought_is_a_reading(monkeypatch, tmp_path, london):
    p = _lifetime_plug(monkeypatch, tmp_path, 0.0, [0.0, 0.0], kind="shelly")
    assert _spare(p)["month"]["kwh"] == 0


# ---- a day on which nothing at all was recorded --------------------------------

def _gap(monkeypatch, tmp_path, other_writes_in_gap):
    """Two plugs; no row for the Kettle on the day before yesterday's neighbour
    (starts[-3]), and the second plug writes there or not."""
    p, M, starts = producer_rig(monkeypatch, tmp_path, date(2026, 11, 8))
    conn = sqlite3.connect(str(tmp_path / "h.sqlite"))
    conn.execute("DELETE FROM device_history_7 WHERE ts >= ? AND ts < ?", (_utc(starts[-3]), _utc(starts[-2])))
    conn.execute("CREATE TABLE device_history_8 (id INTEGER PRIMARY KEY, ts TIMESTAMP, energy REAL)")
    when = [starts[-5] + 600, starts[-2] + 600]
    if other_writes_in_gap:
        when.insert(1, starts[-3] + 600)
    for n, t in enumerate(when):
        conn.execute("INSERT INTO device_history_8 (ts, energy) VALUES (?, ?)", (_utc(t), 5.0 + n * 0.001))
    conn.commit()
    conn.close()
    M.indigo.devices[8] = types.SimpleNamespace(
        id=8, name="Lamp Plug", enabled=True, folderId=0, errorState="", globalProps={}, deviceTypeId="plug",
        pluginId="com.clives.indigoplugin.z2mbridge", states={"energy": 5.002})
    return p, M, starts


def test_a_day_with_nothing_written_by_any_meter_is_not_recorded(monkeypatch, tmp_path, london):
    p, M, starts = _gap(monkeypatch, tmp_path, other_writes_in_gap=False)
    for out in (p._plug_costs(), p._plug_costs()):              # worked out, then from the kept days
        kettle, lamp = sorted(out["plugs"], key=lambda x: x["id"])
        assert kettle["days"][-3] == {"kwh": None, "pence": None}
        assert lamp["days"][-3] == {"kwh": None, "pence": None}
        assert out["daily"][-3] == {"kwh": None, "pence": None}
        assert out["totals"]["week"]["missing"] >= 1
        assert kettle["week"]["missing"] >= 1 and kettle["today"]["missing"] == 0
        assert kettle["yesterday"]["missing"] == 0
    assert _kept(tmp_path, starts, back=3)["recorded"] is False


def test_one_meter_writing_is_enough_for_the_others_to_read_nought(monkeypatch, tmp_path, london):
    p, M, starts = _gap(monkeypatch, tmp_path, other_writes_in_gap=True)
    out = p._plug_costs()
    kettle = next(x for x in out["plugs"] if x["id"] == 7)
    assert kettle["days"][-3]["kwh"] == 0
    assert "recorded" not in _kept(tmp_path, starts, back=3)


def test_a_probe_that_fails_keeps_nothing(monkeypatch, tmp_path, london):
    p, M, starts = _gap(monkeypatch, tmp_path, other_writes_in_gap=False)
    real = p._day_recorded

    def locked(*_a, **_k):
        raise sqlite3.OperationalError("database is locked")
    p._day_recorded = locked
    p._plug_costs()
    assert not _kept(tmp_path, starts, back=3).get("kwh")
    p._day_recorded = real
    p._plug_costs()
    assert _kept(tmp_path, starts, back=3)["recorded"] is False


def test_the_removed_row_has_nothing_for_an_unrecorded_day(london):
    _, M = mods()
    days = {"a": {"kwh": {"5": 1.0}}, "b": {"kwh": {"5": 2.0}, "recorded": False}}
    row = M.removed_plugs_row(days, ["a", "b", "c"], [], {})
    assert row["kwh"] == [1.0, None, None]


def test_the_probe_does_not_read_past_its_day(monkeypatch, tmp_path, london):
    p, M, starts = _gap(monkeypatch, tmp_path, other_writes_in_gap=False)
    hist = p._history()
    conn = hist.connect()
    meters = p._plug_meters()
    assert p._day_recorded(hist, conn, meters, starts[-3], starts[-2]) is False
    assert p._day_recorded(hist, conn, meters, starts[-2], starts[-1]) is True
    conn.close()
    # With no meter table at all there is nothing to go by.
    bare = [(types.SimpleNamespace(id=99), ("energy", "energy", "lifetime"))]
    conn = hist.connect()
    assert p._day_recorded(hist, conn, bare, starts[-3], starts[-2]) is None
    conn.close()


# ---- one sum, used by the Plugs page and the Air page --------------------------

def _daily(monkeypatch, tmp_path, rows, own, energy_date=None):
    """The kettle plug with today's logged readings replaced by `rows` (minutes
    past midnight, kWh) and its own counter at `own`."""
    tmp_path = tmp_path / str(len(list(tmp_path.iterdir())))
    tmp_path.mkdir()
    p, M, starts = producer_rig(monkeypatch, tmp_path, date(2026, 11, 8))
    conn = sqlite3.connect(str(tmp_path / "h.sqlite"))
    conn.execute("DELETE FROM device_history_7 WHERE ts >= ?", (_utc(starts[-1]),))
    for minute, kwh in rows:
        conn.execute("INSERT INTO device_history_7 (ts, energykwhtoday) VALUES (?, ?)",
                     (_utc(starts[-1] + minute * 60), kwh))
    conn.commit()
    conn.close()
    states = {"energyKwhToday": own}
    if energy_date is not None:
        states["energyDate"] = energy_date
    M.indigo.devices[7].states = states
    return p, M, starts


def test_a_first_reading_of_the_day_is_use_since_midnight(monkeypatch, tmp_path, london):
    # Nothing logged before today: the first reading is today's use so far.
    p, M, starts = _daily(monkeypatch, tmp_path, [(60, 0.3), (120, 0.5)], 0.5)
    conn = sqlite3.connect(str(tmp_path / "0" / "h.sqlite"))
    conn.execute("DELETE FROM device_history_7 WHERE ts < ?", (_utc(starts[-1]),))
    conn.commit()
    conn.close()
    assert p._plug_costs()["plugs"][0]["today"]["kwh"] == 0.5


def test_today_is_the_higher_of_the_log_and_the_plugs_own_count(monkeypatch, tmp_path, london):
    p, *_ = _daily(monkeypatch, tmp_path, [(60, 0.02), (120, 0.03)], 0.0705, energy_date="2026-11-08")
    assert p._plug_costs()["plugs"][0]["today"]["kwh"] == pytest.approx(0.0705, abs=0.001)
    # A plug that restarted has the smaller count of the two.
    p, *_ = _daily(monkeypatch, tmp_path, [(60, 0.3), (120, 0.01)], 0.01, energy_date="2026-11-08")
    assert p._plug_costs()["plugs"][0]["today"]["kwh"] > 0.3


def test_a_count_dated_another_day_is_not_todays(monkeypatch, tmp_path, london):
    p, *_ = _daily(monkeypatch, tmp_path, [(60, 0.02), (120, 0.03)], 1.85, energy_date="2026-11-07")
    assert p._plug_costs()["plugs"][0]["today"]["kwh"] < 0.1
    # With no history either, there is no figure at all.
    p, M, _ = _daily(monkeypatch, tmp_path, [], 1.85, energy_date="2026-11-07")

    def no_history():
        raise ValueError("no SQL Logger")
    p._history = no_history
    assert p._plug_costs()["plugs"][0]["today"]["kwh"] is None
    M.indigo.devices[7].states["energyDate"] = ""
    assert p._plug_costs()["plugs"][0]["today"]["kwh"] == 1.85
