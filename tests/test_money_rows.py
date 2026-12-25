#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_money_rows.py
# Description: The Money pages' sums (3.113.0). A day is a row of whole pence and
#              every total is a sum of rows; a finished month keeps the loss it
#              was closed with; the quote is judged without what was paid on top;
#              with no standard price nothing is compared, and never as £0.00.
#              The house is money_made.py's.
# Author:      CliveS & Claude Opus 5.6
# Date:        24-12-2026
# Version:     1.0

import copy
import functools
import json
import os
import types
from datetime import date, timedelta

import money_made as made
import pytest
from conftest import bare_plugin, load_plugin_module

load_plugin_module()
import savings_mixin as X  # noqa: E402
import savings_model as M  # noqa: E402

PARTS = ("std", "bill", "standing", "sold", "cost", "axle", "free", "better")


@pytest.fixture(scope="module")
def house():
    return made.house()


@pytest.fixture(scope="module")
def built(house):
    m = made.model(M, daily=house[0], slots=house[1])
    return m, X.build_reply(m, made.SETTINGS, made.TODAY, {})


def test_the_fixture_is_what_the_code_says():
    """The pages' tests go by this file. After a change here: python3 tests/money_made.py"""
    with open(made.FIXTURE, encoding="utf-8") as f:
        assert json.load(f) == json.loads(json.dumps(made.replies(M, X)))


# ── a row, and what is added up from rows ─────────────────────────────────

def test_every_row_adds_up_in_whole_pence(built):
    rows = built[0].rows()
    assert len(rows) == 191
    for r in rows:
        assert all(isinstance(r[k], int) for k in PARTS), r
        assert r["cost"] == r["bill"] - r["sold"] and r["better"] == r["std"] - r["cost"] + r["axle"] + r["free"]
        assert r["bill"] >= r["standing"] > 0


def test_the_days_make_the_months_and_the_months_the_whole(built):
    model, reply = built
    money = reply["money"]
    rows, whole = model.rows(), money["periods"]["all"]
    for k in PARTS:
        assert sum(r[k] for r in rows) == whole[k]
        assert sum(m[k] for m in money["months"]) == whole[k]
    for m in money["months"]:
        mine = [r for r in rows if r["date"].startswith(m["month"])]
        assert m["days"] == len(mine) and all(m[k] == sum(r[k] for r in mine) for k in PARTS), m["month"]
    assert money["days"] == rows[-30:]
    assert all(money["periods"]["1m"][k] == sum(r[k] for r in money["days"]) for k in PARTS)
    assert [(m["month"], m["whole"], m["gaps"]) for m in money["months"]] == [
        ("2026-06", False, 0), ("2026-07", True, 0), ("2026-08", True, 0), ("2026-09", False, 1),
        ("2026-10", True, 0), ("2026-11", True, 0), ("2026-12", False, 0)]


def test_the_steps_come_down_to_the_cost_to_the_penny(built):
    model, reply = built
    money = reply["money"]
    totals = [*money["months"], *money["periods"].values(), money["seven"], money["sevenBefore"],
              *(model.total(r["date"], r["date"]) for r in model.rows())]
    for t in totals:
        assert t["std"] - sum(t["steps"].values()) == t["cost"], t["from"]


def test_the_old_figures_in_pounds_are_the_same_sums(built):
    model, reply = built
    for key, p in reply["periods"].items():
        t = reply["money"]["periods"][key]
        assert p["saved"] == t["better"] / 100 and p["steps"]["nokit"] == t["std"] / 100
        assert p["steps"]["paid"] == pytest.approx((t["cost"] - t["axle"] - t["free"]) / 100, abs=1e-9)
        assert (p["events"], p["credits"]) == (t["axle"] / 100, t["free"] / 100)
        assert sum(e["saved"] for e in p["eras"]) == pytest.approx(p["saved"], abs=0.005)
    assert sum(w["saved"] for w in model.weeks()) == pytest.approx(reply["periods"]["all"]["saved"], abs=0.005)


def test_a_settled_day_is_octopuss_own_pence(built, house):
    records = {r["date"]: r for r in house[0]}
    settled = [r for r in built[0].rows() if r["settled"]]
    assert len(settled) == 83
    for r in settled:
        rec = records[r["date"]]
        assert r["bill"] == round(rec["elec_unit_cost_gbp"] * 100) + round(rec["elec_standing_gbp"] * 100)
        assert r["standing"] == 61 and r["sold"] == round(rec["export_revenue_gbp"] * 100)


def test_a_day_that_waits_is_the_battery_managers_figure_to_the_penny(house):
    """The Whole bill shows it from the status: the day's kWh at the day's own price, each part in whole pence.
    From the half hours it came to another cost, and the week to another sum than its days."""
    rec = dict(house[0][-1], rate_today_p=17.2, export_rate_p=27.3)     # Octopus's half hours are not quite the inverter's
    row = made.model(M, daily=[*house[0][:-1], rec], slots=house[1]).rows()[-1]
    assert rec["date"] == row["date"] and not row["settled"]
    pence = lambda kwh, price: round(round(rec[kwh] * rec[price] / 100, 2) * 100)  # noqa: E731
    assert (row["bill"] - row["standing"], row["sold"]) == (pence("grid_import_kwh", "rate_today_p"), pence("grid_export_kwh", "export_rate_p"))
    assert row["standing"] == 61 and row["cost"] == row["bill"] - row["sold"]
    slots = [s for s in house[1] if s["start"].startswith(row["date"])]
    by_half_hours = sum(s["import_kwh"] * s["import_rate_p"] for s in slots)
    assert abs(by_half_hours - (row["bill"] - row["standing"])) > 5, "the two ways differ here, or this shows nothing"


@pytest.mark.parametrize("change, bought, sold", [
    ({}, 180, 52),                                                          # 10 kWh at 18p, 2 at 26p
    ({"rate_today_p": None}, 250, 52),                                      # no price of its own: its half hours at 25p
    ({"import_rate_basis": "estimated"}, 250, 52),                          # nor is a guess one
    ({"import_rate_basis": None}, 250, 52),                                 # or one that does not say what it is
    ({"export_rate_basis": "estimated"}, 180, 52),
    ({"energy_unknown": ["gridImport"], "grid_import_kwh": 0.0}, 250, 52),  # a nought that only holds a place
    ({"energy_unknown": ["gridExport"], "grid_export_kwh": 0.0}, 180, 24),
    ({"export_rate_p": None}, 180, 24)])                                    # half hours at the standard 12p
def test_what_the_day_does_not_say_is_taken_from_its_half_hours(change, bought, sold):
    rec = {"date": "2026-08-02", "pv_kwh": 0.0, "home_kwh": 8.0, "grid_import_kwh": 10.0, "grid_export_kwh": 2.0, "tariff": "agile",
           "rate_today_p": 18.0, "import_rate_basis": "weighted", "export_rate_p": 26.0, "export_rate_basis": "weighted", "elec_standing_p_day": 60.0}
    rows = [{"start": f"2026-08-02T{i // 2:02d}:{i % 2 * 30:02d}:00", "pv_kwh": 0.0, "home_kwh": 8 / 48, "import_kwh": 10 / 48, "export_kwh": 2 / 48,
             "import_rate_p": 25.0} for i in range(48)]
    got = M.SavingsModel([{**rec, **change}], rows, *made.prices(M), tz=made.UTC).rows()[0]
    assert (got["bill"] - got["standing"], got["sold"]) == (bought, sold)


def test_a_house_that_is_paid_nothing_does_not_have_it_put_on_its_tariff():
    """20 kWh made, 5 of it used, 15 sent out for nothing, on a tariff that is the standard price."""
    def steps(**change):
        rec = {"date": "2026-07-02", "pv_kwh": 20.0, "home_kwh": 5.0, "grid_import_kwh": 0.0, "grid_export_kwh": 15.0, "tariff": "flexible",
               "rate_today_p": 25.2, "export_rate_p": 0.0, "elec_standing_p_day": 60.8, **change}
        rows = [{"start": f"2026-07-02T{i // 2:02d}:{i % 2 * 30:02d}:00", "pv_kwh": 20 / 48, "home_kwh": 5 / 48, "import_kwh": 0.0, "export_kwh": 15 / 48,
                 "import_rate_p": 25.2} for i in range(48)]
        return [M.SavingsModel([rec], r, *made.prices(M), tz=made.UTC).total()["steps"] for r in (rows, [])]
    whole, totals = steps()
    assert whole == {"solar": 126, "tariff": 0, "battery": 0} and totals["tariff"] == 0
    assert steps(cost_settled=True, elec_unit_cost_gbp=0.0, elec_standing_gbp=0.61, export_revenue_gbp=0.0)[0]["tariff"] == 0
    # A price that is not known is not nought, and one that is worse than the standard is still the tariff's.
    assert steps(export_rate_p=None)[0]["solar"] == 126 + 180
    assert steps(export_rate_p=4.0)[0] == {"solar": 126 + 180, "tariff": -120, "battery": 0}


def test_a_day_settled_later_takes_the_place_of_the_estimate(house):
    daily, slots = copy.deepcopy(house[0]), house[1]
    before = made.model(M, daily=daily, slots=slots).rows()
    daily[-1].update(cost_settled=True, elec_unit_cost_gbp=9.99, elec_standing_gbp=0.61, export_revenue_gbp=1.11)
    after = made.model(M, daily=daily, slots=slots).rows()
    assert before[:-1] == after[:-1] and len(before) == len(after)
    assert not before[-1]["settled"] and (after[-1]["settled"], after[-1]["bill"], after[-1]["sold"]) == (True, 1060, 111)
    assert before[-1]["std"] == after[-1]["std"]


def test_an_estimated_standing_charge_is_rounded_with_the_day_and_not_before(house):
    """59.6p counted as 60p every day would come to 12p in a month."""
    unit, _s, sold, flux = made.prices(M)
    daily = [{k: v for k, v in r.items() if k != "elec_standing_p_day"} for r in house[0] if r["date"].startswith("2026-07")]
    slots = [x for x in house[1] if x["start"].startswith("2026-07")]
    m = M.SavingsModel(daily, slots, unit, M.RateTable([(0, None, 59.6)]), sold, flux, tz=made.UTC)
    exact = sum(d["model_actual"] for d in m.days.values())
    assert m.total()["cost"] / 100 == pytest.approx(exact, abs=0.06)


def test_nothing_bought_is_never_a_penny_below_nought():
    rows = [{"start": f"2026-06-01T{h:02d}:{m}:00", "pv_kwh": 0.4, "home_kwh": 0.1, "import_kwh": 0.0, "export_kwh": 0.3,
             "charge_kwh": 0.0, "discharge_kwh": 0.0, "soc_start": 50, "soc_end": 50, "import_rate_p": 24.0}
            for h in range(24) for m in ("00", "30")]
    rec = {"date": "2026-06-01", "pv_kwh": 19.2, "home_kwh": 4.8, "grid_import_kwh": 0.0, "grid_export_kwh": 14.4,
           "tariff": "tracker", "rate_today_p": 24.0, "export_rate_p": 12.0}
    for standing in (59.4, 59.5, 59.6, 60.5):
        for sold in (12.0, 12.01, 12.03):
            m = M.SavingsModel([rec], rows, M.RateTable([(0, None, 25.0)]), M.RateTable([(0, None, standing)]),
                               M.RateTable([(0, None, sold)]), M.RateTable([]), tz=made.UTC)
            r = m.rows()[0]
            assert 0 <= r["bill"] - r["standing"] <= 1, (standing, sold, r)


def test_a_day_left_out_is_in_nothing_and_is_named(built):
    money = built[1]["money"]
    assert money["leftOut"] == ["2026-09-15"]
    assert "2026-09-15" not in {r["date"] for r in built[0].rows()}
    assert money["periods"]["all"]["gaps"] == 1 and money["periods"]["3m"]["gaps"] == 0


def test_the_sevens(house, built):
    money = built[1]["money"]
    assert [(money[k]["from"], money[k]["to"]) for k in ("seven", "sevenBefore")] == [
        ("2026-12-17", "2026-12-23"), ("2026-12-10", "2026-12-16")]
    assert money["sevenYearAgo"] is None
    # a year on: seven days that ended 364 days before
    daily, slots = [], []
    for d in [date(2025, 12, 17) + timedelta(days=i) for i in range(9)] + [date(2026, 12, 15) + timedelta(days=i) for i in range(9)]:
        of = made.half_hours(d)
        daily.append(made.record(d, of))
        slots += of
    ask = lambda recs: X.build_reply(made.model(M, daily=recs, slots=slots), {}, made.TODAY)["money"]["sevenYearAgo"]  # noqa: E731
    ago = ask(daily)
    assert (ago["from"], ago["to"], ago["days"]) == ("2025-12-18", "2025-12-24", 7)
    assert date.fromisoformat(ago["to"]).weekday() == date(2026, 12, 23).weekday(), "the same days of the week"
    assert ask([r for r in daily if r["date"] != "2025-12-20"]) is None, "six days are not a week"


# ── the standard price ────────────────────────────────────────────────────

def test_the_standard_price_and_the_next_one(built):
    s = built[1]["money"]["standard"]
    assert s == {"unitP": 25.45, "standingP": 60.8, "since": "2026-10-01", "beforeP": 25.2, "settledSince": True,
                 "next": {"from": "2027-01-01", "unitP": 31.7, "standingP": 60.5}}


def test_across_the_new_year_each_day_has_its_own_price(house):
    daily, slots = [], []
    for d in (date(2026, 12, 31), date(2027, 1, 1)):
        of = made.half_hours(date(2026, 12, 31))                    # the same day twice, but for the date
        for x in of:
            x["start"] = x["start"].replace("2026-12-31", d.isoformat())
            x["end"] = x["end"].replace("2026-12-31", d.isoformat())
        rec = {k: v for k, v in made.record(date(2026, 12, 31), of).items() if k not in ("cost_settled",)}
        daily.append({**rec, "date": d.isoformat()})
        slots += of
    m = made.model(M, daily=daily, slots=slots)
    old, new = m.rows()
    used = m.days["2026-12-31"]["home"]
    assert old["std"] == round(used * 25.45 + 60.8) and new["std"] == round(used * 31.7 + 60.5)
    s = X.build_reply(m, {}, date(2027, 1, 2))["money"]["standard"]
    assert (s["unitP"], s["since"], s["beforeP"], s["next"]) == (31.7, "2027-01-01", 25.45, None)
    assert s["settledSince"] is False, "nothing may be said of the saving until Octopus has settled a day at the new price"
    daily[1].update(cost_settled=True, elec_unit_cost_gbp=5.0, elec_standing_gbp=0.6, export_revenue_gbp=1.0)
    assert X.build_reply(made.model(M, daily=daily, slots=slots), {}, date(2027, 1, 2))["money"]["standard"]["settledSince"]


def test_a_price_published_twice_over_is_one_price():
    d1, d2, d3 = (made.at(date(2026, m, 1)) for m in (4, 7, 10))
    t = M.RateTable([(d1, d2, 24.0), (d2, d3, 25.0), (d3, None, 25.0)])
    s = M.standard_now(t, M.RateTable([(0, None, 60.0)]), made.at(date(2026, 12, 1)), made.UTC)
    assert (s["since"], s["beforeP"], s["next"]) == ("2026-07-01", 24.0, None)
    assert M.standard_now(t, M.RateTable([]), made.at(date(2026, 1, 1)), made.UTC) is None


# ── nothing to compare with ───────────────────────────────────────────────

@pytest.mark.parametrize("why", ["no_region", "no_prices"])
def test_with_no_standard_price_the_costs_stand_and_no_saving_is_given(house, built, why):
    m = made.model(M, daily=house[0], slots=house[1], compared=False)
    r = X.build_reply(m, made.SETTINGS, made.TODAY, {}, why)
    money = r["money"]
    assert r["ok"] and r["empty"] and r["reason"] == X.WHY[why] and r["periods"] == {}
    assert (money["compared"], money["why"], money["stepsWhy"]) == (False, why, why)
    for t in [*money["days"], *money["months"], *money["periods"].values(), money["seven"]]:
        assert t["std"] is None and t["better"] is None and t.get("steps") is None
        assert isinstance(t["cost"], int)
    assert money["standard"] is money["year"] is money["payback"] is None
    # What Octopus settled does not hang on a price to compare with.
    mine, theirs = {d["date"]: d for d in m.rows()}, {d["date"]: d for d in built[0].rows()}
    assert all(mine[d][k] == theirs[d][k] for d in mine if theirs[d]["settled"] for k in ("bill", "sold", "cost"))


def test_no_day_on_record_at_all():
    r = X.build_reply(made.model(M, daily=[{"date": "2026-12-23"}], slots=[]), {}, made.TODAY, {})
    assert r["empty"] and r["money"]["days"] == [] and r["money"]["periods"] == {} and r["money"]["first"] is None
    assert r["money"]["leftOut"] == ["2026-12-23"]


# ── the year, the quote and the payback ───────────────────────────────────

def test_the_year_is_judged_without_what_was_paid_on_top(house, built):
    plain = X.build_reply(made.model(M, daily=house[0], slots=house[1], events=[], credits=[]), made.SETTINGS, made.TODAY)
    a, b = built[1]["money"], plain["money"]
    assert a["year"]["better"] == b["year"]["better"] and a["year"]["axle"] > 0 and b["year"]["axle"] == b["year"]["free"] == 0
    assert (a["payback"]["date"], a["payback"]["years"]) == (b["payback"]["date"], b["payback"]["years"])
    assert a["payback"]["back"] - b["payback"]["back"] == a["periods"]["all"]["axle"] + a["periods"]["all"]["free"]


def test_the_date_and_the_years_are_one_sum(built):
    p = built[1]["money"]["payback"]
    whole, year = built[1]["money"]["periods"]["all"], built[1]["money"]["year"]["better"]
    kit = whole["std"] - whole["cost"]
    assert (date.fromisoformat(p["date"]) - made.TODAY).days == round((900000 - kit) / year * 365.25)
    assert p["years"] == round((date.fromisoformat(p["date"]) - date(2026, 6, 1)).days / 365.25, 1)


@pytest.mark.parametrize("cost, back, kit, year, want", [
    (None, 100, 100, 100, None), (0, 100, 100, 100, None),
    (1000, 120000, 90000, 40000, (True, True)), (1000, 1000, 1000, None, (False, None)),
    (1000, 1000, 1000, -5, (False, None)), (1e6, 1, 1, 1, (False, None))])
def test_paybacks_that_have_no_date(cost, back, kit, year, want):
    p = M.payback_of_kit(cost, back, kit, year, date(2026, 6, 1), date(2026, 12, 24))
    if want is None:
        assert p is None
        return
    assert p["done"] is want[0] and (p["date"] is not None) == bool(want[1])
    assert (p["years"] is None) == (p["date"] is None)


# ── months that are over ──────────────────────────────────────────────────

def test_a_closed_month_keeps_its_loss(house):
    free = made.model(M, daily=house[0], slots=house[1])
    kept = made.model(M, daily=house[0], slots=house[1], closed={"2026-10": 0.02})
    a, b = ({m["month"]: m for m in X.build_reply(x, {}, made.TODAY)["money"]["months"]} for x in (free, kept))
    assert b["2026-10"]["std"] > a["2026-10"]["std"]
    assert all(a[m] == b[m] for m in a if m != "2026-10")
    # and closing it at the share it had moves nothing
    same = made.model(M, daily=house[0], slots=house[1], closed={"2026-10": free.loss_k})
    assert same.rows() == free.rows()


def test_which_months_are_closed():
    months = ["2026-10", "2026-11", "2026-12"]
    assert M.close_months({}, months, "2026-12", 0.05) == {"2026-10": 0.05, "2026-11": 0.05}
    assert M.close_months({"2026-10": 0.04}, months, "2027-01", 0.05) == {"2026-10": 0.04, "2026-11": 0.05, "2026-12": 0.05}
    assert M.close_months({"2026-10": 0.04}, months, "2026-12", None) == {"2026-10": 0.04}, "a short record closes nothing"
    assert M.close_months({}, months, "2026-12", None) == {"2026-10": None, "2026-11": None}
    assert M.close_months({"2026-12": 0.04}, months, "2026-12", 0.05) == {"2026-10": 0.05, "2026-11": 0.05}, \
        "a month that is running is not closed"
    assert M.close_months({}, months, "2026-12", None, grid_days=29) == {"2026-10": None, "2026-11": None}, "a new house: not enough yet"
    assert M.close_months({}, months, "2026-12", None, grid_days=30) == {}, "enough to have measured one: the record came in short"


def test_the_days_that_surely_took_bought_power_into_the_battery():
    day = lambda charge, pv: {"battery_charge_kwh": charge, "pv_kwh": pv}  # noqa: E731
    assert M.grid_charged_days([day(20, 2), day(9, 30), day(5.5, 5), day(None, 0), day(8, None), {}, day("12", "1")]) == 2


# ── a price that pays for buying ──────────────────────────────────────────

def one_day(bought_p, slots=(), **more):
    """A day priced from its totals: 10 kWh bought at so many pence, nothing sold, 60.7p standing."""
    return M.SavingsModel([{"date": "2026-12-20", "pv_kwh": 0.0, "home_kwh": 10.0, "grid_import_kwh": 10.0, "grid_export_kwh": 0.0,
                            "battery_charge_kwh": 0.0, "battery_discharge_kwh": 0.0, "tariff": "agile", "rate_today_p": bought_p,
                            "export_rate_p": 12.0, "elec_standing_p_day": 60.7, **more}], list(slots), *made.prices(M), tz=made.UTC).rows()[0]


@pytest.mark.parametrize("price, bill, standing", [(-3.0, 31, 61), (-9.2, -31, 61), (-0.1, 60, 61), (0.0, 61, 61), (3.0, 91, 61)])
def test_a_day_that_paid_for_buying_keeps_its_standing_charge(price, bill, standing):
    row = one_day(price)
    assert (row["bill"], row["standing"], row["cost"]) == (bill, standing, bill), "bought alone is the minus that it was"


def test_the_penny_that_rounding_puts_over_the_bill_is_taken_off():
    """Nothing bought, 60.7p standing and 0.3p sold: the bill comes to 60p."""
    row = one_day(0.0, grid_export_kwh=0.025, home_kwh=9.975, export_rate_p=12.0)
    assert (row["bill"], row["standing"], row["sold"]) == (60, 60, 0)


# ── the plugin's build ────────────────────────────────────────────────────

FIELDS = ["start", "end", "pv_kwh", "home_kwh", "import_kwh", "export_kwh", "charge_kwh", "discharge_kwh",
          "soc_start", "soc_end", "import_rate_p"]


class Gone(Exception):
    code = 404


@pytest.fixture
def plug(tmp_path, house, monkeypatch):
    class Day(date):
        @classmethod
        def today(cls):
            return cls(*p.today)
    monkeypatch.setattr(X, "date", Day)
    p = bare_plugin()
    p.lines = []
    p.logger = types.SimpleNamespace(warning=p.lines.append, debug=lambda *a: None)
    p.cfg_store = {"savings": {}}
    p._savings_rates_path = lambda: str(tmp_path / "savings_rates.json")
    p.says = {"daily": {"records": house[0]},
              "halfhourly": {"fields": FIELDS, "rows": [[x[f] for f in FIELDS] for x in house[1]],
                             "axle_payments": made.AXLE, "free_hour_credits": made.CREDITS, "free_hour_waiting": made.WAITING},
              "status": {"battery": {"capacity_kwh": 20.0}, "tariff": {"import_side": {"tariff_code": "E-1R-X-26-01-01-A"}}}}

    def sem(path):
        got = p.says[path.split("?")[0]]
        if isinstance(got, Exception):
            raise got
        return got
    p._sem_json = sem
    price = lambda *rows: [{"valid_from": a, "valid_to": b, "value_inc_vat": v} for a, b, v in rows]  # noqa: E731
    p.prices = {"cap_unit": price(("2026-01-01T00:00:00Z", None, 25.0)), "cap_standing": price(("2026-01-01T00:00:00Z", None, 60.0)),
                "std_export": price(("2026-01-01T00:00:00Z", None, 12.0)), "flux_export": []}

    def rates(region, first, flux):
        if isinstance(p.prices, Exception):
            raise p.prices
        return p.prices, {"stale": False}
    p._savings_rates = rates
    p.kept = lambda: json.loads((tmp_path / "savings_closed.json").read_text())
    p.today = (2026, 12, 24)
    return p


def test_the_build_closes_the_months_that_are_over_and_keeps_to_it(plug, monkeypatch):
    first = plug._savings_build()
    assert plug.kept() == {"v": 1, "loss": {f"2026-{m:02d}": 0.05 for m in range(6, 12)}}
    # Two weeks on the share is another. The closed months stand to the penny; December goes by the new one.
    monkeypatch.setattr(M, "loss_share", lambda slots, tz=None: 0.0412)
    second = plug._savings_build()
    assert (first["lossPct"], second["lossPct"]) == (5.0, 4.12)
    assert second["money"]["months"][:-1] == first["money"]["months"][:-1]
    assert second["money"]["months"][-1]["std"] != first["money"]["months"][-1]["std"]
    assert "2026-12" not in plug.kept()["loss"]
    plug.today = (2027, 1, 1)
    plug._savings_build()
    assert plug.kept()["loss"]["2026-12"] == 0.0412 and plug.kept()["loss"]["2026-11"] == 0.05


@pytest.mark.parametrize("text", ["", "{", "[]", "null", '{"loss": 3}', '{"loss": {"2026-10": "x"}}'])
def test_a_kept_file_that_cannot_be_read_is_made_again_and_said(plug, tmp_path, text):
    (tmp_path / "savings_closed.json").write_text(text)
    assert plug._savings_build()["money"]["compared"]
    assert plug.kept()["loss"]["2026-10"] == 0.05
    assert len(plug.lines) == 1 and "savings_closed.json could not be read" in plug.lines[0]
    plug._savings_build()
    assert len(plug.lines) == 1
    (tmp_path / "savings_closed.json").write_text(text)
    plug._savings_build()
    assert len(plug.lines) == 2, "damaged again is said again"


def test_no_kept_file_yet_is_nothing_to_say(plug):
    plug._savings_build()
    assert plug.lines == []


def test_the_kept_file_is_written_only_when_a_month_is_closed(plug, monkeypatch):
    writes, was = [], plug._savings_keep_closed
    monkeypatch.setattr(plug, "_savings_keep_closed", lambda closed: writes.append(closed) or was(closed))
    for _ in range(3):
        plug._savings_build()
    assert len(writes) == 1


@pytest.mark.parametrize("fails", ["replace", "dump"])
def test_a_save_that_fails_leaves_the_kept_file_as_it_was_and_no_other(plug, tmp_path, monkeypatch, fails):
    plug._savings_build()
    before, files = (tmp_path / "savings_closed.json").read_bytes(), sorted(os.listdir(tmp_path))

    def full(data, f=None, *a, **k):
        if fails == "dump":
            f.write('{"v": 1, "lo')                 # half of it is out when the disk is full
        raise OSError(28, "No space left on device")
    with monkeypatch.context() as m:
        m.setattr(X.os if fails == "replace" else X.json, fails, full)
        plug._savings_keep_closed({"2026-06": 0.01})
    assert (tmp_path / "savings_closed.json").read_bytes() == before and sorted(os.listdir(tmp_path)) == files
    assert len(plug.lines) == 1 and "No space left" in plug.lines[0]


def test_a_folder_that_cannot_be_written_costs_nobody_the_figures(plug):
    plug._savings_rates_path = lambda: "/dev/null/nowhere/savings_rates.json"
    assert plug._savings_build()["money"]["compared"] and "savings_closed.json could not be saved" in plug.lines[-1]


def test_a_first_build_from_a_short_record_closes_no_month(plug):
    """It would keep them with no loss for good. The next build, with the whole record, closes them rightly."""
    whole = plug.says["halfhourly"]
    plug.says["halfhourly"] = {**whole, "rows": whole["rows"][-300:]}
    short = plug._savings_build()
    assert short["lossPct"] is None and (not os.path.exists(plug._savings_closed_path()) or plug.kept()["loss"] == {})
    plug.says["halfhourly"] = whole
    assert plug._savings_build()["money"]["periods"]["all"]["better"] < short["money"]["periods"]["all"]["better"]
    assert plug.kept()["loss"] == {f"2026-{m:02d}": 0.05 for m in range(6, 12)}


def test_a_folder_that_cannot_be_written_is_said_once(plug):
    plug._savings_rates_path = lambda: "/dev/null/nowhere/savings_rates.json"
    for _ in range(3):
        plug._savings_build()
    assert ["savings_rates.json could not be read" in plug.lines[0], "savings_closed.json could not be read" in plug.lines[1],
            "savings_closed.json could not be saved" in plug.lines[2], len(plug.lines)] == [True, True, True, 3], "each once"


def test_a_failed_build_says_so_once_and_the_good_one_ends_it(plug):
    good, plug.says["daily"] = plug.says["daily"], OSError("HTTP Error 500")
    for n in (60, 600, 600):
        with pytest.raises(OSError) as told:
            plug._savings_build()
        assert told.value._dash_logged and abs(plug._savings_next - X.time.time() - n) < 5
    assert len(plug.lines) == 1 and plug._savings_failed["error"] == "HTTP Error 500"
    plug.says["daily"] = good
    plug._savings_build()
    assert plug._savings_failed is None and abs(plug._savings_next - X.time.time() - 3600) < 5
    plug.says["daily"] = OSError("again")
    with pytest.raises(OSError):
        plug._savings_build()
    assert len(plug.lines) == 2 and abs(plug._savings_next - X.time.time() - 60) < 5


def test_a_page_is_told_of_the_failure_and_has_nothing_built(plug):
    plug.says["daily"] = OSError("HTTP Error 500")
    with pytest.raises(OSError):
        plug._savings_build()
    asks = []
    plug._offpath_get = lambda *a, **k: asks.append(a) or ("pending", None)
    plug._sigen_available = lambda: True
    plug._request_body = lambda action: ({}, None)
    plug._evo_reply = lambda payload, status=200: (status, payload)
    with open(made.FIXTURE, encoding="utf-8") as f:
        shape = json.load(f)["savings_report_failed"]
    assert plug.handleSavingsReport(None) == (500, {**shape, "error": "HTTP Error 500"}) and asks == []
    plug._savings_next = 0.0
    assert plug.handleSavingsReport(None)[0] == 503 and len(asks) == 1, "when the next try is due it is made"


def test_the_last_reply_stands_in_for_a_build_that_failed(plug, monkeypatch):
    """The manager away for two minutes just as the loop builds: ten minutes to the next try, and Money has its figures all the same."""
    clock = types.SimpleNamespace(now=X.time.time())
    monkeypatch.setattr(X, "time", types.SimpleNamespace(time=lambda: clock.now, strftime=X.time.strftime, localtime=X.time.localtime))
    plug._offpath_get = lambda *a, **k: ("pending", None)
    plug._sigen_available = lambda: True
    plug._request_body = lambda action: ({}, None)
    plug._evo_reply = lambda payload, status=200: (status, payload)
    good, was = plug._savings_build(), plug.says["daily"]
    assert plug.handleSavingsReport(None)[0] == 503, "one that has not failed is asked for as before"
    clock.now += 3600
    plug.says["daily"] = OSError("timed out")
    for _ in range(2):
        with pytest.raises(OSError):
            plug._savings_build()
    assert plug.handleSavingsReport(None) == (200, {**good, "behind": "failed"}) and good["at"], "and it says when it was made"
    plug._savings_next = 0.0
    assert plug.handleSavingsReport(None)[0] == 200, "and while the next try runs"
    clock.now += 5 * 3600
    plug.says["daily"] = {**was, "records": []}
    with pytest.raises(ValueError):
        plug._savings_build()
    assert plug.handleSavingsReport(None) == (200, {**good, "behind": "empty"}), "hours on it still stands, and says what is wanting"
    assert "behind" not in good, "the kept one is not written on"
    clock.now += 42 * 3600 + 1
    plug._savings_next = clock.now + 60
    assert plug.handleSavingsReport(None)[0] == 500, "but not for ever"
    plug.says["daily"] = was
    plug._savings_build()
    plug._offpath_get = lambda *a, **k: ("fresh", {"ok": True, "new": 1})
    assert plug.handleSavingsReport(None) == (200, {"ok": True, "new": 1})


@pytest.mark.parametrize("path, key, words", [("daily", "records", "daily records"), ("halfhourly", "rows", "half hours")])
def test_one_empty_answer_does_not_replace_good_figures(plug, path, key, words):
    """The battery manager answers 200 with an empty list when it cannot read its own records."""
    plug._savings_build()
    kept, basis, good = plug._savings_reply, plug._savings_basis, plug.says[path]
    for _ in range(2):
        plug.says[path] = {**good, key: []}
        with pytest.raises(ValueError):
            plug._savings_build()
        assert plug._savings_reply is kept and plug._savings_basis is basis, "nor is today held against anything else"
    assert plug._savings_next - X.time.time() < 601, "and it is asked again in minutes, not in an hour"
    assert len(plug.lines) == 1 and words in plug.lines[0], "said once"
    plug.says[path] = good
    plug._savings_build()
    assert plug._savings_failed is None and plug._savings_reply is not kept


@pytest.mark.parametrize("path, key", [("daily", "records"), ("halfhourly", "rows")])
def test_a_house_that_never_had_them_is_no_fault(plug, path, key):
    plug.says[path] = {**plug.says[path], key: []}
    for _ in range(2):
        assert plug._savings_build()["ok"]
    assert plug._savings_failed is None and not any("could not be worked out" in x for x in plug.lines)


def test_a_status_that_names_no_tariff_for_a_moment_takes_nothing_away(plug):
    """The region is the one that the prices were kept for."""
    with open(plug._savings_rates_path(), "w", encoding="utf-8") as f:
        json.dump({"want": {"region": "A", "from": "2026-06-15", "flux": ""}, "fetched": 0, "tables": {}}, f)
    asked, was = [], plug._savings_rates
    plug._savings_rates = lambda region, first, flux: asked.append(region) or was(region, first, flux)
    plug.says["status"] = {"battery": {"capacity_kwh": 20.0}, "tariff": {"import_side": {"tariff_code": ""}, "export_side": {"tariff_code": None}}}
    assert plug._savings_build()["money"]["compared"] and asked == ["A"] and plug._savings_basis["why"] == ""


def test_with_nothing_to_compare_with_it_looks_again_soon_and_not_for_ever(plug):
    plug.says["status"] = {"battery": {}, "tariff": {}}
    waits = []
    for _ in range(8):
        plug._savings_build()
        waits.append(round((plug._savings_next - X.time.time()) / 60))
    assert waits == [10] * 6 + [60] * 2, "a house that is not with Octopus does not build it all six times an hour"


def test_the_grid_events_that_axle_has_still_to_pay(plug, monkeypatch):
    monkeypatch.setattr(M, "event_days", functools.partial(M.event_days, tz=made.UTC))      # 5pm there is tomorrow in Auckland
    asked, was = [], plug._sem_json
    plug._sem_json = lambda path: asked.append(path) or was(path)
    plug.says["vpp"] = {"events": [{"start": "2026-12-24T17:00:00+00:00", "opted_out": False}]}
    plug._savings_build()
    assert plug._savings_basis["events"] == set() and "vpp" not in asked, "none waiting: not asked for"
    plug.says["status"]["vpp"] = {"earnings": {"events_pending": 1}}
    plug._savings_build()
    assert plug._savings_basis["events"] == {"2026-12-24"}
    plug.says["vpp"] = OSError("timed out")
    assert plug._savings_build()["ok"] and plug._savings_basis["events"] == set(), "no figure waits for it"


def test_no_region_says_so_and_still_gives_the_costs(plug):
    plug.says["status"] = {"battery": {}, "tariff": {}}
    r = plug._savings_build()
    assert (r["ok"], r["money"]["why"], r["money"]["compared"]) == (True, "no_region", False)
    assert r["money"]["periods"]["all"]["cost"] and plug._savings_basis["why"] == "no_region"


def test_octopus_out_of_reach_with_nothing_kept_is_said_once(plug):
    good, plug.prices = plug.prices, RuntimeError("Octopus's price list could not be read")
    for _ in range(3):
        r = plug._savings_build()
        assert r["money"]["why"] == "no_prices" and r["money"]["periods"]["all"]["better"] is None
    assert len(plug.lines) == 1
    plug.prices = good
    assert plug._savings_build()["money"]["compared"]
    plug.prices = RuntimeError("again")
    plug._savings_build()
    assert len(plug.lines) == 2, "another spell is another line"


def test_a_manager_with_no_half_hours_gives_the_days_and_no_steps(plug):
    plug.says["halfhourly"] = Gone("not found")
    r = plug._savings_build()
    money = r["money"]
    assert money["stepsWhy"] == "no_half_hours" and money["compared"] and money["periods"]["all"]["better"]
    assert all(t["steps"] is None for t in [*money["months"], *money["periods"].values(), money["seven"]])
    assert not os.path.exists(plug._savings_closed_path()), "and closes no month with a loss that nobody measured"
    plug.says["halfhourly"] = RuntimeError("timed out")
    with pytest.raises(RuntimeError):
        plug._savings_build()


def test_a_manager_put_back_to_one_with_no_half_hours_still_gives_the_days(plug):
    assert plug._savings_build()["money"]["stepsWhy"] == ""
    plug.says["halfhourly"] = Gone("not found")
    assert plug._savings_build()["money"]["stepsWhy"] == "no_half_hours", "it says it has none, which is no fault"


# ── what was paid on top ──────────────────────────────────────────────────

def test_the_payments_have_their_hours_and_the_old_list_is_as_it_was(built):
    reply = built[1]
    of = {(x["date"], x["kind"]): x for x in reply["extras"]}
    event = of["2026-10-14", "grid_event"]
    assert (event["start"], event["end"]) == ("2026-10-14T16:30:00+00:00", "2026-10-14T18:00:00+00:00")
    assert of["2026-11-08", "free_hour"]["start"] is None and of["2026-11-08", "free_hour"]["paid"] == "2026-11-12"
    assert not of["2026-06-05", "grid_event"]["counted"], "before the first record: shown, and in no sum"
    old = reply["periods"]["all"]["extrasList"]
    assert old and all("start" not in x and "end" not in x for x in old)
