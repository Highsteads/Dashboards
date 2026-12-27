#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_plug_replies.py
# Description: The short replies the Plugs page and a meter's own page ask for
#              (3.113.0, F-045): plugCosts with brief or with one id, and
#              mainsMeters with brief. Each is a cut of the whole reply and adds
#              up to the same, and a page from before still gets the whole.
# Author:      CliveS & Claude Opus 5.6
# Date:        24-12-2026
# Version:     1.0

import json
import re
import types
from datetime import date, datetime, timedelta
from pathlib import Path

import pytest
from conftest import bare_plugin, load_plugin_module
from test_meter_fed_by import RelayDevice, meter
from test_plug_costs import london, mods, producer_rig  # noqa: F401

RATE = (15.0, 120, 300)
SPANS = ("today", "yesterday", "week", "month")


def report(M, today=date(2026, 11, 8), days=8, **more):
    starts = M.day_starts(today, days=days)
    return M.build_report([
        {"id": 1, "name": "Kettle Plug", "room": "Kitchen", "kwh": [None, 1, 1, 1, 1, 1, 2, 0.5][:days],
         "meterDisagrees": {"days": 7, "kwh": 12.0, "wattsKwh": 6.0}},
        {"id": 2, "name": "Lamp Plug", "room": "", "answering": False, "countedIn": "Kettle Plug", "above": [True] * days,
         "kwh": [0.1] * days},
        {"id": 0, "name": "Plugs since removed", "removed": True, "names": ["Old Plug"], "kwh": [1.0] + [None] * (days - 1)},
    ], starts, [RATE] * days, 1000.0, **more)


def asker(result):
    p = bare_plugin()
    p._plug_report = lambda: ("fresh", result)
    p._evo_reply = lambda payload, status=200: {"status": status, "content": json.dumps(payload)}

    def ask(body):
        reply = p.handlePlugCosts(types.SimpleNamespace(props={"request_body": json.dumps(body), "headers": {}}))
        return reply["status"], json.loads(reply["content"])
    return ask


def test_the_list_has_the_same_figures_without_the_days(london):  # noqa: F811
    _, M = mods()
    whole = report(M)
    status, brief = asker(whole)({"brief": True})
    assert status == 200 and brief["brief"] is True
    assert brief["totals"] == whole["totals"] and brief["daily"] == whole["daily"] and brief["days"] == whole["days"]
    for lean, full in zip(brief["plugs"], whole["plugs"], strict=True):
        assert (lean["id"], lean["name"]) == (full["id"], full["name"])
        assert lean["kwh"] == [full[s]["kwh"] for s in SPANS] and lean["pence"] == [full[s]["pence"] for s in SPANS]
        assert "days" not in lean
    kettle, lamp, gone = (next(p for p in brief["plugs"] if p["id"] == i) for i in (1, 2, 0))
    assert kettle["sinceDay"] == "2026-11-02" and kettle["meterDisagrees"]["kwh"] == 12.0 and "answering" not in kettle
    assert lamp == {"id": 2, "name": "Lamp Plug", "kwh": lamp["kwh"], "pence": lamp["pence"],
                    "countedIn": "Kettle Plug", "answering": False}, "what a plug does not have is left out"
    assert gone["removed"] is True and gone["names"] == ["Old Plug"]


def test_a_page_from_before_gets_all_of_it(london):  # noqa: F811
    _, M = mods()
    whole = report(M)
    assert asker(whole)({}) == (200, json.loads(json.dumps(whole)))
    assert whole["plugs"][0]["since"] == "Monday 2 November" and len(whole["plugs"][0]["days"]) == 8


def test_the_day_records_began_carries_its_year(london):  # noqa: F811
    _, M = mods()
    whole = report(M, today=date(2027, 1, 1))
    assert whole["plugs"][0]["sinceDay"] == "2026-12-26"


def test_one_plug_comes_with_its_days_and_nobody_elses(london):  # noqa: F811
    _, M = mods()
    whole = report(M)
    ask = asker(whole)
    status, one = ask({"id": 1})
    assert status == 200 and "plugs" not in one and "totals" not in one
    assert one["plug"] == json.loads(json.dumps(whole["plugs"][0])) and one["days"] == whole["days"] and one["rate"] == whole["rate"]
    assert ask({"id": 99})[1]["plug"] is None, "a meter with no count of its energy is no fault"
    assert ask({"id": 0})[1]["plug"] is None, "the row for the removed ones has no page"
    for bad in ("1", True, 1.5):
        assert ask({"id": bad})[0] == 400


@pytest.mark.parametrize("prices, kind", [
    ([24.5], "one"), ([24.5] * 3, "one"), ([25.6, 15.5, 25.6, 35.8, 25.6], "few"), ([20 + i / 10 for i in range(48)], "halfhour"),
    ([], ""),
])
def test_what_a_page_may_say_of_the_cheapest_price(prices, kind):
    C, _ = mods()
    assert C.rate_kind(json.dumps([{"value_inc_vat": p} for p in prices])) == kind


def test_a_price_list_that_cannot_be_read_has_no_kind():
    C, _ = mods()
    assert C.rate_kind("nonsense") == C.rate_kind(None) == C.rate_kind('[{"a": 1}]') == ""


def test_the_report_says_when_the_history_could_not_be_read(monkeypatch, tmp_path, london):  # noqa: F811
    p, M, _ = producer_rig(monkeypatch, tmp_path, date(2026, 11, 8))
    whole = p._plug_costs()
    assert whole["history"] is True and whole["rate"]["kind"] == "few"
    import history_db

    def none():
        raise history_db.HistoryUnavailable("no database")
    p._history = none
    assert p._plug_costs()["history"] is False


# ---- the meters -------------------------------------------------------------

class Devices(list):
    def __getitem__(self, dev_id):
        return next(d for d in self if d.id == dev_id)

    def __contains__(self, dev_id):
        return any(d.id == dev_id for d in self)


@pytest.fixture
def house(monkeypatch):
    plugin = load_plugin_module()
    p = bare_plugin()
    p._mains_owner_running = lambda pid, cache: True
    p.cfg_store = {}
    p._refuse_reflector = lambda action: None
    p._evo_reply = lambda payload, status=200: {"status": status, "content": json.dumps(payload)}
    p._mains_reference = lambda: {"id": 5, "name": "Inverter", "houseWatts": 1000, "volts": 240.0, "stale": None, "battery": True}
    heard = datetime.now() - timedelta(seconds=5)

    def dev(i, name, watts, enabled=True, **more):
        states = {"curEnergyLevel": watts, "onOffState": watts > 0, **more}
        return meter(RelayDevice, i, name, states=states, enabled=enabled, lastSuccessfulComm=heard,
                     lastChanged=datetime(2026, 12, 21, 14, 4, 5))
    monkeypatch.setattr(plugin.indigo, "devices", Devices([
        dev(1, "Kettle Plug", 170.0), dev(2, "Washer Plug", 0.0, deviceOnline=False), dev(3, "Old Lamp", 9.0, enabled=False),
        dev(4, "Solar Shed", -12.0)]), raising=False)

    def ask(body):
        reply = p.handleMainsMeters(types.SimpleNamespace(props={"request_body": json.dumps(body), "headers": {}}))
        return reply["status"], json.loads(reply["content"])
    return p, ask


def test_what_each_meter_reads_now_and_nothing_else(house):
    p, ask = house
    p._mains_offsets_if_sigen = lambda: pytest.fail("the comparing of volts is for whoever opens it")
    status, brief = ask({"brief": True})
    assert status == 200 and brief["brief"] is True and "offsets" not in brief
    by = {m["id"]: m for m in brief["meters"]}
    assert by[1] == {"id": 1, "name": "Kettle Plug", "watts": 170.0, "on": True}
    assert by[4]["watts"] == -12.0
    assert brief["meteredWatts"] == 170.0 and brief["reference"] == {"houseWatts": 1000, "stale": None, "battery": True}
    assert brief["unmeteredWatts"] == 830.0
    p._mains_reference = lambda: {"id": 5, "houseWatts": 1000, "stale": None, "battery": True, "inverterWatts": 172.0}
    brief = ask({"brief": True})[1]
    assert (brief["reference"]["inverterWatts"], brief["unmeteredWatts"]) == (172.0, 658.0)
    p._mains_reference = lambda: None
    assert ask({"brief": True})[1]["reference"] is None


def test_one_that_does_not_answer_carries_what_the_pages_word_it_by(house):
    _p, ask = house
    by = {m["id"]: m for m in ask({"brief": True})[1]["meters"]}
    assert by[2]["state"] == "dead" and by[2]["dev"] == {
        "enabled": True, "errorState": "", "lastChanged": "2026-12-21T14:04:05", "states": {"deviceOnline": False}}
    assert by[3]["enabled"] is False and by[3]["dev"]["enabled"] is False
    assert "dev" not in by[1] and "why" not in by[1]


def test_without_brief_the_meters_come_whole(house):
    p, ask = house
    p._mains_offsets_if_sigen = lambda: {"ok": True, "meters": {}}
    whole = ask({})[1]
    assert whole["offsets"] == {"ok": True, "meters": {}} and "volts" in whole["meters"][0] and "brief" not in whole


def test_a_meters_page_is_told_when_its_volts_were_compared(house):
    """An old comparison is handed back while a new one is made, so the page must know its age (F-009)."""
    p, _ = house
    p._mains_identity = lambda dev: {}
    p._mains_offsets_if_sigen = lambda: {"ok": True, "generated": 1700000000.0, "days": 7, "meters": {"1": {"mean": 0.4}}}
    told = p._mains_detail(1)
    assert told["offset"] == {"mean": 0.4} and told["offsetGenerated"] == 1700000000.0
    p._mains_offsets_if_sigen = lambda: None
    assert p._mains_detail(1)["offsetGenerated"] is None


def test_no_window_of_the_plugins_names_the_page_that_has_gone():
    """Mains is a part of Plugs since 3.113.0; the settings and the set-up check still sent people to it."""
    server = Path(__file__).resolve().parents[1] / "Dashboards.indigoPlugin/Contents/Server Plugin"
    for name in ("PluginConfig.xml", "MenuItems.xml", "plugin.py"):
        text = (server / name).read_text(encoding="utf-8")
        assert not re.search(r"\bMains (?:and Meter|page)", text), name
    assert "Plugs and Meter" in (server / "PluginConfig.xml").read_text(encoding="utf-8")
