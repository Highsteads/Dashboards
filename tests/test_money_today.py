#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_money_today.py
# Description: Today's money, one figure for Home, Energy, Money and the tile
#              (3.113.0): savings_model.money_today, and how it gets into the
#              live part of the status. Nothing is said until the prices and the
#              loss are known, nothing missing is counted as nought, and at the
#              end of the day it is what the day's own row will say.
# Author:      CliveS & Claude Opus 5.6
# Date:        24-12-2026
# Version:     1.0

import ast
import copy
import functools
import json
import types
import urllib.error
import urllib.request
from datetime import date

import money_made as made
import pytest
from conftest import bare_plugin, load_plugin_module, plugin_source

load_plugin_module()
import savings_mixin as X  # noqa: E402
import savings_model as M  # noqa: E402

DAY = "2026-12-24"


@pytest.fixture(scope="module")
def basis():
    return made.basis(M, made.model(M))


def ask(basis, day=DAY, **change):
    """money_today with parts of the status changed: ask(b, economics__today={...})."""
    s = made.status()
    for path, value in change.items():
        node = s
        *way, last = path.split("__")
        for k in way:
            node = node[k]
        if isinstance(value, dict) and isinstance(node.get(last), dict):
            node[last].update(value)
        else:
            node[last] = value
    return M.money_today(s, basis, day, made.UTC)


def test_the_sum_and_its_parts(basis):
    t = ask(basis)
    assert t["state"] == "ok" and t["missing"] == [] and t["date"] == DAY
    assert (t["bought"], t["standing"], t["sold"], t["cost"], t["held"]) == (440, 61, 105, 396, 140)
    used = 15.2 - 0.05 * (21.0 + 9.6)                                   # the battery's own loss is not the house's
    assert t["std"] == round(used * 25.45 + 60.8)
    assert t["better"] == t["std"] - t["cost"] + t["held"]


def test_until_the_first_build_nothing_at_all_is_said():
    t = ask(None)
    assert t["state"] == "adding" and all(t[k] is None for k in M.TODAY) and t["missing"] == []


@pytest.mark.parametrize("why", ["no_region", "no_prices"])
def test_no_price_to_compare_with(why):
    t = ask(made.basis(M, made.model(M), why))
    assert (t["state"], t["cost"], t["std"], t["better"], t["unitP"]) == (why, 396, None, None, None)


@pytest.mark.parametrize("change, name", [
    ({"economics__today": {"import_cost_gbp": None}}, "import"), ({"economics__today": {"export_revenue_gbp": None}}, "export"),
    ({"today_summary": {"home_kwh": None}}, "house"), ({"economics__today": {"battery_change_gbp": None}}, "battery")])
def test_a_reading_that_is_missing_is_named_and_not_counted_as_nought(basis, change, name):
    t = ask(basis, **change)
    assert (t["state"], t["missing"], t["better"]) == ("partial", [name], None)
    assert (t["cost"] is None) == (name in ("import", "export")) and (t["std"] is None) == (name == "house")


def test_a_count_that_began_after_midnight_gives_no_saving(basis):
    t = ask(basis, today_summary={"partial": True})
    assert (t["state"], t["better"], t["cost"], t["missing"]) == ("partial", None, 396, [])


@pytest.mark.parametrize("status", [{}, None, {"economics": None}, {"economics": {"today": None}, "today_summary": []}])
def test_a_status_with_nothing_in_it(basis, status):
    t = M.money_today(status, basis, DAY, made.UTC)
    assert t["state"] == "partial" and t["better"] is None and t["cost"] is None


def test_a_house_with_no_battery_holds_nothing(basis):
    t = ask(basis, battery={"soc_pct": None, "power_w": None, "capacity_kwh": 0}, economics__today={"battery_change_gbp": None})
    assert (t["held"], t["state"]) == (0, "ok") and t["better"] == t["std"] - t["cost"]
    # but a battery that is only not read is not no battery
    t = ask(basis, battery={"soc_pct": None, "power_w": None, "capacity_kwh": 20}, economics__today={"battery_change_gbp": None})
    assert t["missing"] == ["battery"]


def test_the_standing_charge_when_the_manager_does_not_know_it(basis):
    """It writes nought for that. Then the last day on record says, then the standard tariff."""
    nought = {"economics__whole_house": {"today": {"electric_standing_gbp": 0.0}}}
    assert ask({**basis, "ownStandingP": 48.7}, **nought)["standing"] == 49
    assert ask({**basis, "ownStandingP": None}, **nought)["standing"] == 61
    none = {**basis, "ownStandingP": None, "standing": M.RateTable([]), "why": "no_prices"}
    t = ask(none, **nought)
    assert (t["standing"], t["cost"], t["missing"]) == (None, None, ["standing"])


def test_on_new_years_day_it_goes_by_the_new_price(basis):
    a, b = ask(basis, "2026-12-31"), ask(basis, "2027-01-01")
    assert (a["unitP"], b["unitP"]) == (25.45, 31.7) and b["std"] > a["std"] and a["cost"] == b["cost"]


def test_at_the_end_of_the_day_it_is_what_the_days_row_will_say():
    """The day's row leaves out what the battery holds; the rest is the same to a penny or two."""
    model = made.model(M)
    b = made.basis(M, model)
    for d in ("2026-12-23", "2026-11-14", "2026-10-02"):
        of = made.half_hours(date.fromisoformat(d))
        tot = lambda k: sum(s[k] for s in of)  # noqa: E731,B023
        day = model.days[d]
        s = made.status()
        s["economics"]["today"].update(import_cost_gbp=sum(x["import_kwh"] * x["import_rate_p"] for x in of) / 100,
                                       export_revenue_gbp=day["sold"])
        s["today_summary"].update(pv_kwh=tot("pv_kwh"), home_kwh=tot("home_kwh"), battery_charge_kwh=tot("charge_kwh"),
                                  battery_discharge_kwh=tot("discharge_kwh"))
        t, row = M.money_today(s, b, d, made.UTC), model.rows(d, d)[0]
        assert abs(t["std"] - row["std"]) <= 1 and abs(t["cost"] - row["cost"]) <= 2, (d, t, row)


# ── how it gets into the status ───────────────────────────────────────────

@pytest.fixture
def plug(monkeypatch):
    clock = types.SimpleNamespace(now=1000.0)
    monkeypatch.setattr(X, "time", types.SimpleNamespace(time=lambda: clock.now))
    p = bare_plugin()
    p.clock, p.asks = clock, []
    p.lines = []
    p.logger = types.SimpleNamespace(warning=p.lines.append, debug=lambda *a: None)
    p._sigen_available = lambda: True
    p._offpath_get = lambda key, make, ttl, wait=None, lane=None: p.asks.append((key, wait, lane)) or ("pending", None)
    return p


def test_the_loop_builds_once_after_a_start_and_once_an_hour(plug, basis):
    plug._savings_tick()
    assert plug.asks == [("savingsReport", 0, "savings")], "at once, and nobody waits for it"
    plug.clock.now += 300
    plug._savings_tick()
    assert len(plug.asks) == 1
    plug.clock.now += 301
    plug._savings_tick()
    assert len(plug.asks) == 2, "with nothing to show for it, again after ten minutes"
    plug._savings_basis = basis
    plug.clock.now += 601
    plug._savings_tick()
    plug.clock.now += 3500
    plug._savings_tick()
    assert len(plug.asks) == 3
    plug.clock.now += 101
    plug._savings_tick()
    assert len(plug.asks) == 4


def test_the_loop_is_not_put_off_with_the_answer_that_would_not_do(plug, basis):
    """A page's reply is good for a quarter of an hour. One with nothing to compare with is tried again after ten minutes."""
    ttls = []
    plug._offpath_get = lambda key, make, ttl, wait=None, lane=None: ttls.append(ttl)
    plug._savings_tick()
    assert ttls and ttls[0] < X.SAVINGS_RETRY <= X.SAVINGS_AGAIN < X.SAVINGS_TTL


def test_the_plugins_loop_runs_both_every_half_minute():
    """The tests above beat it themselves. Without these two the first build waits for a page, and today is held against old prices."""
    loop = next(n for n in ast.walk(ast.parse(plugin_source())) if isinstance(n, ast.FunctionDef) and n.name == "runConcurrentThread")
    block = next(n for n in ast.walk(loop) if isinstance(n, ast.If) and ast.unparse(n.test) == "t0 - last['link'] > 30.0")
    steps = [ast.unparse(s.value.args[1]) for s in block.body
             if isinstance(s, ast.Expr) and isinstance(s.value, ast.Call) and ast.unparse(s.value.func) == "step"]
    assert {"self._savings_tick", "self._energy_tick"} <= set(steps), steps


def test_with_no_battery_manager_nothing_is_built(plug):
    plug._sigen_available = lambda: False
    plug._savings_tick()
    assert plug.asks == []


def test_a_page_that_waits_has_the_first_build_asked_for_again(plug, basis):
    s = made.status()
    assert plug._money_today(s, DAY)["state"] == "adding" and len(plug.asks) == 1
    plug.clock.now += 10
    plug._money_today(s, DAY)
    assert len(plug.asks) == 1, "not at every ask"
    plug.clock.now += 25
    plug._money_today(s, DAY)
    assert len(plug.asks) == 2
    plug._savings_basis = basis
    plug.clock.now += 5000
    assert plug._money_today(s, DAY)["state"] == "ok" and len(plug.asks) == 2, "with a basis the loop sees to it"


def test_a_fault_in_it_costs_nobody_the_status(plug, basis, monkeypatch):
    plug._savings_basis = basis
    good = M.money_today
    monkeypatch.setattr(M, "money_today", lambda *a, **k: 1 / 0)
    for _ in range(3):
        t = plug._money_today(made.status(), DAY)
        assert (t["state"], t["date"], t["better"], t["cost"]) == ("failed", DAY, None, None), "and it does not say that it is adding"
    assert len(plug.lines) == 1, "said once, and not at every ask"
    monkeypatch.setattr(M, "money_today", good)
    assert plug._money_today(made.status(), DAY)["state"] == "ok"


def test_a_build_that_failed_still_gives_the_costs_and_says_no_saving(plug):
    s = made.status()
    assert plug._money_today(s, DAY)["state"] == "adding"
    plug._savings_failed = {"error": "HTTP Error 500", "times": 1}
    t = plug._money_today(s, DAY)
    assert (t["state"], t["cost"], t["std"], t["better"], t["unitP"]) == ("failed", 396, None, None, None)
    s["economics"]["whole_house"] = {}
    t = plug._money_today(s, DAY)
    assert (t["state"], t["cost"], t["missing"]) == ("failed", None, ["standing"]), "no standing charge anywhere: no cost made up"


def test_a_page_that_waits_does_not_have_a_failed_build_done_over_and_over(plug):
    """An hour of a page asking every half minute, with a build that always fails."""
    plug._savings_work_out = lambda: (_ for _ in ()).throw(OSError("HTTP Error 500"))
    runs = []

    def build(key, make, ttl, wait=None, lane=None):
        runs.append(plug.clock.now)
        with pytest.raises(OSError):
            make()
        return "pending", None
    plug._offpath_get, began = build, plug.clock.now
    while plug.clock.now < began + 3600:
        plug._savings_tick()
        assert plug._money_today(made.status(), DAY)["state"] == "failed"
        plug.clock.now += 30
    assert [r - began for r in runs[:3]] == [0, 60, 660] and len(runs) == 7, "once more after a minute, then every ten"
    assert len(plug.lines) == 1 and "HTTP Error 500" in plug.lines[0], "and one line in the log"


def test_a_battery_manager_that_is_silent_for_hours_is_one_line_in_the_log(plug, monkeypatch):
    """The real way to it and nothing else stood in for: the proxy has a log line of its own, at every request."""
    def silent(req, timeout=None):
        asked.append(req.full_url)
        raise urllib.error.URLError("[Errno 61] Connection refused")

    def build(key, make, ttl, wait=None, lane=None):
        with pytest.raises(urllib.error.URLError):
            make()
        return "pending", None
    asked, plug._offpath_get = [], build
    monkeypatch.setattr(urllib.request, "urlopen", silent)
    for _ in range(360):
        plug._savings_tick()
        plug.clock.now += 30
    assert len(asked) > 15 and len(plug.lines) == 1 and "Connection refused" in plug.lines[0]
    with pytest.raises(urllib.error.URLError):
        plug._sigen_fetch("http://127.0.0.1:1/api/plan")
    assert len(plug.lines) == 2 and "[SigenProxy] plan" in plug.lines[1], "what a page asks for is said as before"


def test_an_old_figure_stands_while_a_later_build_fails(plug, basis):
    plug._savings_basis, plug._savings_failed = basis, {"error": "x", "times": 3}
    assert plug._money_today(made.status(), DAY)["state"] == "ok"


@pytest.mark.parametrize("minute, state", [(0, "adding"), (1, "adding"), (2, "ok"), (750, "ok"), (None, "ok")])
def test_just_after_midnight_yesterdays_totals_are_not_todays(plug, basis, minute, state):
    plug._savings_basis = basis
    t = plug._money_today(made.status(), DAY, minute)
    assert t["state"] == state and (t["better"] is None) == (t["cost"] is None) == (state == "adding")


# ── a grid event of today ─────────────────────────────────────────────────

RUNNING = {"active": True, "state": "active", "next_event": {"start_utc": "2026-12-24T17:00:00+00:00", "end_utc": "2026-12-24T18:00:00+00:00"}}


def test_a_grid_event_is_told_from_its_start_to_midnight(plug, basis, monkeypatch):
    """The status names it only while it runs."""
    monkeypatch.setattr(M, "event_running", functools.partial(M.event_running, tz=made.UTC))    # 5pm there is tomorrow in Auckland
    plug._savings_basis = basis
    s = made.status()
    assert plug._money_today(s, DAY)["event"] is False
    s["vpp"] = {**RUNNING, "active": False, "state": "announced"}
    assert plug._money_today(s, DAY)["event"] is False, "one still to come is not in question yet"
    s["vpp"] = RUNNING
    assert plug._money_today(s, DAY)["event"] is True
    s["vpp"] = {"active": False, "state": "idle", "next_event": None}
    t = plug._money_today(s, DAY)
    assert t["event"] is True and t["better"] == ask(basis)["better"], "and it changes no figure"
    assert plug._money_today(s, "2026-12-25")["event"] is False


def test_after_a_restart_the_ledger_says_that_there_was_one(plug, basis):
    plug._savings_basis = {**basis, "events": {DAY}}
    assert plug._money_today(made.status(), DAY)["event"] is True
    assert plug._money_today(made.status(), "2026-12-25")["event"] is False


@pytest.mark.parametrize("vpp", [None, [], {}, {"active": None}, {"active": "no"}, {"active": False, "next_event": RUNNING["next_event"]},
                                 {"active": True, "next_event": {"start_utc": "2026-12-23T23:30:00+00:00"}}])
def test_what_is_no_grid_event_of_today(vpp):
    assert M.event_running({"vpp": vpp}, DAY, made.UTC) is False


def test_one_that_runs_and_does_not_say_since_when_is_todays():
    assert all(M.event_running({"vpp": {"active": True, "next_event": e}}, DAY, made.UTC) for e in (None, {}, {"start_utc": "x"}))


def test_the_days_in_the_ledger():
    rows = [{"start": "2026-12-24T17:00:00+00:00", "opted_out": False}, {"start": "2026-12-20T17:00:00+00:00", "opted_out": True}, {"start": None}]
    assert M.event_days(rows, made.UTC) == {DAY} and M.event_days(None) == set()


def test_the_block_changes_the_live_parts_stamp_and_only_it_is_sent(basis):
    import energy_feed as E
    feed, s = E.StatusFeed(), made.status()
    adding, done = M.money_today(s, None, DAY, made.UTC), M.money_today(s, basis, DAY, made.UTC)
    first = feed.take(copy.deepcopy(s), None, adding)
    live = E.cut_status(copy.deepcopy(s), None, done)["live"]
    assert live["money_today"] == done and live["economics"]["today"] == s["economics"]["today"]
    second = feed.take(copy.deepcopy(s), None, done)
    assert json.dumps(first, default=str) != json.dumps(second, default=str)


def test_the_bills_may_be_asked_for():
    assert "bills" in load_plugin_module().Plugin._SIGEN_ALLOWED_PATHS
