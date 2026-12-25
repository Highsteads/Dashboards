#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_savings.py
# Description: Contract test for the Savings page (3.71.0): what the solar and
#              battery have saved, in five steps (savings_model.py), and the
#              handler, settings and page that carry it (savings_mixin.py).
#
#              WHAT IS LOCKED HERE
#              1. Each step's pounds, worked by hand for a made-up day: no
#                 kit, panels only, your tariff, the battery, the extras.
#              2. The battery is a mixed pool: grid energy put in at night
#                 comes out as grid energy, not solar.
#              3. Octopus's own bill replaces the meter sums on a billed day,
#                 and the page is told how far apart the two were.
#              4. A day recorded only as totals is estimated and says so; a
#                 day that does not balance is left out and counted.
#              5. Axle payments: events by their start, top-ups on the last
#                 day of their (UTC) month, a referral listed but not counted,
#                 a payment on a day with no record not counted.
#              6. The settings: blanks dropped, junk refused by name.
#              7. Payback, and the year: a day with no record takes the day the
#                 same distance the other side of 21 December.
#              8. The handler, the action, the menu tile and the page agree,
#                 and a price list Octopus cannot serve falls back to the last
#                 copy kept.
# Author:      CliveS & Claude Opus 5.5
# Date:        21-11-2026
# Version:     1.0

import json
import os
import time
import types
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone

import pytest
from conftest import bare_plugin, load_plugin_module

HERE = os.path.dirname(os.path.abspath(__file__))
SP = os.path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Server Plugin")
PAGES = os.path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages")
UTC = timezone.utc


def mods():
    load_plugin_module()                    # puts Server Plugin on sys.path
    import savings_mixin
    import savings_model
    return savings_model, savings_mixin


def flat(p):
    """A RateTable charging `p` pence for all time."""
    M, _ = mods()
    return M.RateTable([(0, None, p)])


def day_slots(d, day_kw, night_kw, soc=None):
    """48 half hours on date `d`: hours 6-17 use `day_kw` (pv, home, imp, exp),
    the rest `night_kw`."""
    out = []
    t0 = datetime.fromisoformat(f"{d}T00:00:00")
    for i in range(48):
        pv, home, imp, exp = day_kw if 12 <= i < 36 else night_kw
        out.append({"start": (t0 + timedelta(minutes=30 * i)).isoformat(),
                    "pv_kwh": pv, "home_kwh": home, "import_kwh": imp, "export_kwh": exp,
                    "soc_start": soc, "soc_end": soc, "import_rate_p": 15.0})
    return out


def record(d, slots, **extra):
    tot = lambda k: round(sum(s[k] for s in slots), 3)
    r = {"date": d, "pv_kwh": tot("pv_kwh"), "home_kwh": tot("home_kwh"),
         "grid_import_kwh": tot("import_kwh"), "grid_export_kwh": tot("export_kwh"),
         "tariff": "tracker", "rate_today_p": 15.0, "export_rate_p": 12.0}
    r["battery_charge_kwh"] = max(0.0, r["pv_kwh"] + r["grid_import_kwh"] - r["grid_export_kwh"] - r["home_kwh"])
    r["battery_discharge_kwh"] = 0.0
    r.update(extra)
    return r


def model(daily, slots, **kw):
    M, _ = mods()
    return M.SavingsModel(daily, slots, flat(20.0), flat(50.0), flat(10.0),
                          tz=UTC, capacity=10.0, **kw)


# ---- 1: the five steps, by hand ---------------------------------------------

# Day: panels make 1 kWh a half hour for 12 hours, the house uses 0.5 all day.
# Panels only: 12 kWh used as made, 12 bought at night, 12 sold by day.
NO_BATTERY = ((1.0, 0.5, 0.0, 0.5), (0.0, 0.5, 0.5, 0.0))
WITH_BATTERY = ((1.0, 0.5, 0.0, 0.0), (0.0, 0.5, 0.0, 0.0))


def test_each_step_by_hand_without_a_battery():
    s = day_slots("2026-06-01", *NO_BATTERY)
    m = model([record("2026-06-01", s)], s)
    out = m.summary()
    # No kit: 24 kWh at 20p + 50p standing = 5.30.
    assert out["steps"]["nokit"] == pytest.approx(5.30)
    # Panels: 12 x 20p - 12 x 10p + 50p = 1.70, so 3.60 off.
    assert out["steps"]["solar"] == pytest.approx(3.60)
    # Your tariff: 12 x 15p - 12 x 12p + 50p = 0.86, so 0.84 off.
    assert out["steps"]["tariff"] == pytest.approx(0.84)
    # No battery, so the meters match the panels-only figure.
    assert out["steps"]["battery"] == pytest.approx(0.0)
    assert out["steps"]["paid"] == pytest.approx(0.86)
    assert out["saved"] == pytest.approx(5.30 - 0.86)
    assert out["solarOnlySelfUsePct"] == 50.0


def test_the_battery_step_and_self_sufficiency():
    s = day_slots("2026-06-01", *WITH_BATTERY)
    m = model([record("2026-06-01", s)], s)
    out = m.summary()
    # The meters recorded nothing: only the 50p standing charge was paid.
    assert out["steps"]["paid"] == pytest.approx(0.50)
    assert out["steps"]["battery"] == pytest.approx(0.86 - 0.50)
    assert out["selfSufficiencyPct"] == 100.0
    assert out["energy"]["solar_stored"] == pytest.approx(12.0)
    assert out["energy"]["solar_exported"] == pytest.approx(0.0)


def test_the_steps_always_add_up_to_the_saving():
    s = day_slots("2026-06-01", *WITH_BATTERY)
    out = model([record("2026-06-01", s)], s).summary()
    st = out["steps"]
    assert st["nokit"] - st["solar"] - st["tariff"] - st["battery"] - st["extras"] == pytest.approx(st["paid"])
    assert st["nokit"] - st["paid"] == pytest.approx(out["saved"])


# ---- 2: grid energy in the battery stays grid energy ------------------------

def test_grid_energy_put_in_the_battery_comes_out_as_grid():
    # Night: buy 1 kWh a half hour, use 0.5, store 0.5. Day: no sun, the
    # battery runs the house.
    s = day_slots("2026-11-01", (0.0, 0.5, 0.0, 0.0), (0.0, 0.5, 1.0, 0.0))
    out = model([record("2026-11-01", s, tariff="flux")], s).summary()
    assert out["selfSufficiencyPct"] == 0.0
    assert out["energy"]["home_grid_battery"] == pytest.approx(12.0)


# ---- 3: Octopus's bill wins where there is one -------------------------------

def test_octopus_bill_replaces_the_meter_sum():
    s = day_slots("2026-06-01", *NO_BATTERY)
    rec = record("2026-06-01", s, cost_settled=True, elec_unit_cost_gbp=1.90,
                 export_revenue_gbp=1.40, elec_standing_gbp=0.55)
    out = model([rec], s).summary()
    assert out["steps"]["paid"] == pytest.approx(1.05)
    assert out["billedDays"] == 1
    assert out["billCheck"] == {"model": pytest.approx(0.91), "octopus": pytest.approx(1.05)}


# ---- 4: estimated and missing days -----------------------------------------

def test_a_totals_only_day_is_estimated_from_its_month():
    s = day_slots("2026-06-01", *NO_BATTERY)
    est = {"date": "2026-06-02", "pv_kwh": 24.0, "home_kwh": 24.0, "grid_import_kwh": 12.0,
           "grid_export_kwh": 12.0, "tariff": "tracker", "rate_today_p": 15.0, "export_rate_p": 12.0}
    m = model([record("2026-06-01", s), est], s)
    out = m.summary("2026-06-02", "2026-06-02")
    assert out["estimatedDays"] == 1
    # The month's half-hourly day used half of min(pv, home) as made, so the
    # estimate matches it exactly.
    assert out["steps"]["solar"] == pytest.approx(3.60)


def test_a_day_that_does_not_balance_is_left_out_and_counted():
    bad = {"date": "2026-03-26", "pv_kwh": 0.0, "home_kwh": 23.17, "grid_import_kwh": 0.01,
           "grid_export_kwh": 0.0, "battery_charge_kwh": 14.9, "battery_discharge_kwh": 14.75,
           "tariff": "tracker", "rate_today_p": 23.95, "export_rate_p": 12.0}
    m = model([bad], [])
    assert m.missing == ["2026-03-26"]
    assert m.summary()["days"] == 0


def test_a_day_with_no_rate_borrows_the_nearest():
    s = day_slots("2026-06-01", *NO_BATTERY)
    odd = {"date": "2026-06-02", "pv_kwh": 24.0, "home_kwh": 24.0, "grid_import_kwh": 12.0,
           "grid_export_kwh": 12.0, "tariff": "unknown", "rate_today_p": None, "export_rate_p": 12.0}
    m = model([record("2026-06-01", s), odd], s)
    assert m.days["2026-06-02"]["tariff_name"] == "tracker"
    assert not m.days["2026-06-02"]["unpriced"]


# ---- 5: the paid extras -----------------------------------------------------

def test_axle_payments_and_free_hours():
    s = day_slots("2026-07-31", *NO_BATTERY)
    s2 = day_slots("2026-07-30", *NO_BATTERY)
    daily = [record("2026-07-30", s2), record("2026-07-31", s)]
    axle = [
        {"type": "flex event", "start": "2026-07-30T18:00:00+00:00", "pence": 382, "kwh": -3.82},
        # Axle's July ends 23:59:59 UTC: that is 31 July, not 1 August.
        {"type": "flex period top-up", "start": "2026-07-01T00:00:00+00:00",
         "end": "2026-07-31T23:59:59.999999+00:00", "pence": 618, "kwh": None},
        {"type": "Referred Credit", "start": "2026-07-30T12:03:40+00:00", "pence": 2500},
        {"type": "flex event", "start": "2026-03-26T07:30:00+00:00", "pence": 330, "kwh": -3.3},
    ]
    m = model(daily, s2 + s, events=axle, credits=[{"date": "2026-07-31", "pence": 299}])
    out = m.summary()
    assert out["events"] == pytest.approx(3.82 + 6.18)
    assert out["credits"] == pytest.approx(2.99)
    by = {(x["date"], x["kind"]): x for x in m.extras}
    assert by[("2026-07-31", "top_up")]["counted"]
    assert not by[("2026-07-30", "other")]["counted"]
    assert by[("2026-07-30", "other")]["why"] == "not earned by the kit"
    assert not by[("2026-03-26", "grid_event")]["counted"]
    assert by[("2026-03-26", "grid_event")]["why"] == "no record that day"


# ---- 6: settings ------------------------------------------------------------

def test_settings_are_cleaned():
    M, _ = mods()
    out, err = M.clean_savings_settings({"systemCost": "£26,470", "installDate": "2026-03-12",
                                         "quoteAnnualSaving": "", "quoteAnnualKwh": 9112,
                                         "quotePaybackYears": "12"})
    assert err is None
    assert out == {"systemCost": 26470, "installDate": "2026-03-12", "quoteAnnualKwh": 9112,
                   "quotePaybackYears": 12}
    assert M.clean_savings_settings({"systemCost": "lots"})[1] == "what the system cost must be a number"
    assert M.clean_savings_settings({"systemCost": -5})[1] == "what the system cost is out of range"
    assert M.clean_savings_settings({"installDate": "12/03/2026"})[1].startswith("the date it started")
    assert M.clean_savings_settings({"systemCost": True})[1] == "what the system cost must be a number"
    assert M.clean_savings_settings([1])[1] == "the savings settings must be an object"


def test_a_settings_save_stores_them_and_refuses_junk(tmp_path):
    from unittest.mock import MagicMock
    load_plugin_module()
    p = bare_plugin()
    path = tmp_path / "dashboards_config.json"
    p._config_store_path = lambda: str(path)
    p.cfg_store = {}
    p._write_config_js = MagicMock()
    ok = p._apply_config({"savings": {"systemCost": "26470", "installDate": "2026-03-12"}})
    assert ok["status"] == 200, ok
    assert json.loads(path.read_text(encoding="utf-8"))["savings"] == {"systemCost": 26470,
                                                                        "installDate": "2026-03-12"}
    bad = p._apply_config({"savings": {"systemCost": "lots"}})
    assert bad["status"] == 400 and "must be a number" in bad["content"]


# ---- 7: payback and the year ------------------------------------------------

def _days(first, last, value=lambda d: (0.0, 0.0), skip=()):
    """by_day()'s shape: {"YYYY-MM-DD": (saved, pv)} for first..last."""
    d, out = date.fromisoformat(first), {}
    while d <= date.fromisoformat(last):
        if d.isoformat() not in skip:
            out[d.isoformat()] = value(d)
        d += timedelta(days=1)
    return out


def test_a_day_with_no_record_takes_the_day_the_other_side_of_21_december():
    M, _ = mods()
    days = _days("2026-03-27", "2026-12-21")
    days["2026-12-10"] = (1.0, 100.0)     # 11 days before 21 December: stands in for 1 January
    days["2026-09-17"] = (2.0, 1000.0)    # 95 days before: stands in for 26 March
    days["2026-06-01"] = (4.0, 7.0)       # summer: its mirror is on record, so counted once
    y = M.project_year(days)
    assert y["pv"] == pytest.approx(2 * 100 + 2 * 1000 + 7)
    assert y["saved"] == pytest.approx(2 * 1 + 2 * 2 + 4)
    assert y["filledDays"] == 95 and y["uncoveredDays"] == 0      # 22 December to 26 March
    assert y["from"] == "autumn"


def test_a_day_on_record_keeps_its_record_and_a_full_year_is_the_last_365_days():
    M, _ = mods()
    value = lambda d: (float(d.toordinal() % 97), float(d.toordinal() % 89))
    days = _days("2026-03-27", "2027-06-30", value)
    y = M.project_year(days)
    last = [date(2027, 6, 30) - timedelta(days=i) for i in range(365)]
    assert y["saved"] == pytest.approx(sum(value(d)[0] for d in last))
    assert y["pv"] == pytest.approx(sum(value(d)[1] for d in last))
    assert y["filledDays"] == 0 and y["from"] is None


def test_29_february_2028_the_year_is_the_365_days_to_it():
    M, _ = mods()
    value = lambda d: (float(d.toordinal() % 97), float(d.toordinal() % 89))
    for last in ("2028-02-28", "2028-02-29", "2028-03-01"):
        y = M.project_year(_days("2026-03-27", last, value))
        year = [date.fromisoformat(last) - timedelta(days=i) for i in range(365)]
        assert y["pv"] == pytest.approx(sum(value(d)[1] for d in year)), last
        assert y["filledDays"] == 0, last
    # 29 February with no record: 70 days after 21 December 2027, so 12 October 2027.
    days = _days("2027-03-01", "2028-03-01", skip=("2028-02-29",))
    days["2027-10-12"] = (3.0, 30.0)
    y = M.project_year(days)
    assert (y["saved"], y["pv"], y["filledDays"]) == (6.0, 60.0, 1)


def _sunny(d):
    """A year's solar by the sun's height, spring 8% above the autumn that mirrors it."""
    nearest = min((date(y, 12, 21) for y in (d.year - 1, d.year)), key=lambda s: abs((d - s).days))
    k = (d - nearest).days
    v = 3.0 + 37.0 * abs(k) / 183
    return (v / 4, v * 1.08 if k > 0 else v)


def test_the_change_over_to_a_recorded_year_does_not_jump():
    M, _ = mods()
    at = lambda last: M.project_year(_days("2026-03-27", last.isoformat(), _sunny))
    # 11, 12 and 13 March 2027, worked out here: the records, and for the days
    # from a year back that were never recorded, their reflections of autumn 2026.
    for last in (date(2027, 3, 11), date(2027, 3, 12), date(2027, 3, 13)):
        total = 0.0
        for i in range(365):
            d = last - timedelta(days=i)
            if d < date(2026, 3, 27):
                m = date(2025, 12, 21) - (d - date(2025, 12, 21))
                d = date(2026, m.month, m.day)
            total += _sunny(d)[1]
        assert at(last)["pv"] == pytest.approx(total, abs=0.05), last
    # Day by day from before then until well after the last filled day has gone:
    # each new record moves the year by no more than the one day it replaces.
    prev = at(date(2027, 2, 28))["pv"]
    day = date(2027, 3, 1)
    while day <= date(2027, 4, 10):
        now = at(day)["pv"]
        assert abs(now - prev) < 3.0, (day, now - prev)
        prev, day = now, day + timedelta(days=1)
    assert at(date(2027, 3, 25))["filledDays"] == 1
    assert at(date(2027, 3, 27))["filledDays"] == 0


def test_a_gap_takes_the_nearest_days_within_a_week():
    M, _ = mods()
    days = _days("2026-03-27", "2026-12-21", skip=("2026-12-10",))
    days["2026-12-09"] = (1.0, 30.0)
    days["2026-12-11"] = (3.0, 50.0)
    y = M.project_year(days)
    # 9 and 11 December count, and stand in for 31 December and 2 January; their
    # average stands in for 10 December and 1 January.
    assert y["pv"] == pytest.approx(2 * 30 + 2 * 50 + 2 * 40)
    assert y["saved"] == pytest.approx(2 * 1 + 2 * 3 + 2 * 2)
    assert y["uncoveredDays"] == 0


def test_a_midsummer_gap_takes_the_same_date_a_year_earlier():
    # Three years of records. Midsummer 2028 is missing, so neither the day nor
    # its mirror is on record in the last year. The year before has it.
    M, _ = mods()
    gap = [(date(2028, 5, 1) + timedelta(days=i)).isoformat() for i in range(107)]
    value = lambda d: (9.0, 40.0) if date(2027, 5, 1) <= d <= date(2027, 8, 15) else (7.0, 26.0)
    days = _days("2026-03-27", "2028-12-01", value, skip=gap)
    y = M.project_year(days)
    assert y["uncoveredDays"] == 0
    assert y["filledDays"] + y["yearEarlierDays"] == 107 and y["yearEarlierDays"] > 80
    assert y["saved"] == pytest.approx((365 - y["yearEarlierDays"]) * 7.0 + y["yearEarlierDays"] * 9.0)
    assert y["pv"] == pytest.approx((365 - y["yearEarlierDays"]) * 26.0 + y["yearEarlierDays"] * 40.0)
    # A short midsummer loss: the nearest days still go first, and only the
    # middle day has to go back a year.
    short = [(date(2028, 6, 14) + timedelta(days=i)).isoformat() for i in range(15)]
    days = _days("2026-03-27", "2028-12-01", value, skip=short)
    y = M.project_year(days)
    assert (y["filledDays"], y["yearEarlierDays"], y["uncoveredDays"]) == (14, 1, 0)
    assert y["saved"] == pytest.approx(364 * 7.0 + 9.0)
    # Nothing a year earlier either: still no figure.
    del days["2027-06-21"]
    y = M.project_year(days)
    assert y["saved"] is None and y["uncoveredDays"] == 1 and y["yearEarlierDays"] == 0


def test_a_29_february_with_nothing_to_stand_in_takes_the_28th_a_year_earlier():
    M, _ = mods()
    lost = [(date(2028, 2, 21) + timedelta(days=i)).isoformat() for i in range(16)]
    lost += [(date(2027, 10, 5) + timedelta(days=i)).isoformat() for i in range(15)]
    days = _days("2026-03-27", "2028-03-20", lambda d: (7.0, 26.0), skip=lost)
    days["2027-02-28"] = (700.0, 26.0)
    y = M.project_year(days)
    assert y["uncoveredDays"] == 0
    # 29 February 2028 and 12 October 2027 (70 days either side) both go back a
    # year. There is no 29 February 2027, so the 28th stands for it.
    assert y["yearEarlierDays"] == 2
    assert y["saved"] == pytest.approx(365 * 7.0 + 693.0)


def test_no_figure_while_any_day_has_nothing_to_stand_in_for_it():
    M, _ = mods()
    value = lambda d: (5.0, 20.0)
    y = M.project_year(_days("2026-03-27", "2026-06-01", value))
    assert y["saved"] is None and y["pv"] is None
    assert y["uncoveredDays"] > 100
    # 13 December leaves one day of the year more than a week from any record.
    y = M.project_year(_days("2026-03-27", "2026-12-13", value))
    assert y["saved"] is None and y["pv"] is None and y["uncoveredDays"] == 1
    y = M.project_year(_days("2026-03-27", "2026-12-14", value))
    assert y["saved"] == pytest.approx(365 * 5.0) and y["pv"] == pytest.approx(365 * 20.0)
    assert M.project_year({}) is None


def test_where_the_filled_days_came_from():
    M, _ = mods()
    # Recorded from 21 December to the end of September: autumn comes from spring.
    y = M.project_year(_days("2026-12-21", "2027-09-30"))
    assert y["from"] == "spring" and y["uncoveredDays"] == 0
    # Holes on both sides of the year.
    holes = [(date(2027, 1, 10) + timedelta(days=i)).isoformat() for i in range(10)]
    holes += [(date(2027, 10, 10) + timedelta(days=i)).isoformat() for i in range(10)]
    y = M.project_year(_days("2027-01-01", "2027-12-31", skip=holes))
    assert y["from"] == "mixed" and y["filledDays"] == 20


def test_nine_tenths_of_the_fill_from_autumn_is_still_called_autumn():
    M, _ = mods()
    # 95 days not yet recorded come from autumn. One lost August day comes from April.
    y = M.project_year(_days("2026-03-27", "2026-12-21", skip=("2026-08-15",)))
    assert y["filledDays"] == 96 and y["from"] == "autumn"
    # 20 lost August days: under nine tenths, so it is a mix.
    lost = [(date(2026, 8, 1) + timedelta(days=i)).isoformat() for i in range(20)]
    y = M.project_year(_days("2026-03-27", "2026-12-21", skip=lost))
    assert y["filledDays"] == 115 and y["from"] == "mixed"


def test_each_day_counts_its_saving_with_the_money_paid_on_top():
    s = day_slots("2026-06-01", *NO_BATTERY)
    m = model([record("2026-06-01", s)], s, credits=[{"date": "2026-06-01", "pence": 200}])
    assert m.by_day() == {"2026-06-01": (pytest.approx(5.30 - 0.86 + 2.00), pytest.approx(24.0))}


def test_the_reply_fills_winter_from_the_autumn_that_mirrors_it():
    # Through build_reply, so it reads the figure the page is sent. Every day
    # makes 24 kWh, but December is dull: 2.4 kWh a day to the 21st.
    _, X = mods()
    daily, slots = [], []
    for d in _days("2026-03-27", "2026-12-21"):
        kw = ((0.1, 0.5, 0.4, 0.0), (0.0, 0.5, 0.5, 0.0)) if d >= "2026-12-01" else WITH_BATTERY
        day = day_slots(d, *kw)
        slots += day
        daily.append(record(d, day))
    y = X.build_reply(model(daily, slots), {}, date(2026, 12, 22))["projection"]
    # Recorded: 249 bright days and 21 dull ones. Filled: 22 to 31 December and
    # 1 to 10 January from the 20 dull days, the other 75 from bright autumn ones.
    assert y["pv"] == pytest.approx((249 + 75) * 24.0 + (21 + 20) * 2.4)
    assert y["filledDays"] == 95 and y["from"] == "autumn"


def test_the_payback_uses_the_year_and_gives_none_without_one():
    M, X = mods()
    s = day_slots("2026-12-21", *WITH_BATTERY)
    m = model([record("2026-12-21", s)], s)
    r = X.build_reply(m, {"systemCost": 1000}, date(2026, 12, 22))
    assert r["projection"]["saved"] is None and r["projection"]["uncoveredDays"] > 300
    assert "yearsTotal" not in r["payback"] and "paidOffDate" not in r["payback"]
    json.dumps(r)
    daily, slots = [], []
    for d in _days("2026-03-27", "2026-12-21"):
        day = day_slots(d, *WITH_BATTERY)
        slots += day
        daily.append(record(d, day))
    r = X.build_reply(model(daily, slots), {"systemCost": 10000}, date(2026, 12, 22))
    # Every day saves 5.30 - 0.50 = 4.80, so the year is 365 of them.
    assert r["projection"]["saved"] == pytest.approx(365 * 4.80)
    assert r["projection"]["pv"] == pytest.approx(365 * 24.0)
    assert r["payback"]["yearsTotal"] == round(10000 / (365 * 4.80), 1)


def test_payback():
    M, _ = mods()
    assert M.payback(None, 100, 1000, None, date(2026, 11, 21)) is None
    pb = M.payback(10000, 1000, 1000, "2026-03-12", date(2026, 11, 21))
    assert pb["pct"] == 10.0 and pb["yearsTotal"] == 10.0
    assert pb["paidOffDate"] == (date(2026, 11, 21) + timedelta(days=round(9 * 365.25))).isoformat()


def test_rate_tables_follow_octopus_intervals():
    M, _ = mods()
    rows = [{"valid_from": "2026-04-01T00:00:00Z", "valid_to": "2026-07-01T00:00:00Z", "value_inc_vat": 23.8,
             "payment_method": "DIRECT_DEBIT"},
            {"valid_from": "2026-04-01T00:00:00Z", "valid_to": "2026-07-01T00:00:00Z", "value_inc_vat": 25.1,
             "payment_method": "NON_DIRECT_DEBIT"},
            {"valid_from": "2026-07-01T00:00:00Z", "valid_to": None, "value_inc_vat": 25.2}]
    t = M.RateTable(M.octopus_intervals(rows))
    at = lambda s: t.at(datetime.fromisoformat(s).replace(tzinfo=UTC).timestamp())
    assert at("2026-05-01T12:00:00") == 23.8
    assert at("2026-12-01T12:00:00") == 25.2
    assert at("2026-03-01T12:00:00") is None


# ---- 8: handler, rates, page --------------------------------------------------

def test_region_and_product_from_a_tariff_code():
    _, X = mods()
    assert X.region_of("E-1R-FLUX-EXPORT-23-02-14-F") == "F"
    assert X.product_of("E-1R-FLUX-EXPORT-23-02-14-F") == "FLUX-EXPORT-23-02-14"
    assert X.region_of("") is None and X.product_of("nonsense") is None


def test_periods_end_on_the_last_record():
    _, X = mods()
    assert X.period_bounds("1m", "2026-11-20") == ("2026-10-22", "2026-11-20")
    assert X.period_bounds("ytd", "2026-11-20") == ("2026-01-01", "2026-11-20")
    assert X.period_bounds("all", "2026-11-20") == (None, "2026-11-20")


def test_build_reply_carries_every_period_and_the_quote():
    M, X = mods()
    s = day_slots("2026-06-01", *WITH_BATTERY)
    m = model([record("2026-06-01", s)], s)
    r = X.build_reply(m, {"systemCost": 1000, "installDate": "2026-05-30", "quoteAnnualSaving": 500},
                      date(2026, 6, 2))
    assert set(r["periods"]) == {"1m", "3m", "all"}        # all of it is this year
    assert r["daysBeforeRecords"] == 2
    assert r["quote"]["annualSaving"] == 500
    assert r["payback"]["cost"] == 1000
    json.dumps(r)
    assert X.build_reply(model([], []), {}, date(2026, 6, 2))["empty"]


def test_the_handler_answers_from_its_own_lane():
    mods()
    p = bare_plugin()
    seen = {}

    def offpath(key, producer, ttl, wait=None, lane=None):
        seen.update(key=key, lane=lane)
        return "fresh", {"ok": True}
    p._offpath_get = offpath
    p._sigen_available = lambda: True
    p._evo_reply = lambda payload, status=200: {"status": status, "content": json.dumps(payload)}
    action = types.SimpleNamespace(props={"request_body": "{}", "headers": {"Content-Type": "application/json"}})
    assert p.handleSavingsReport(action)["status"] == 200
    assert seen == {"key": "savingsReport", "lane": "savings"}
    assert "savings" in p.OFFPATH_LANES
    p._offpath_get = lambda *a, **k: ("pending", None)
    assert p.handleSavingsReport(action)["status"] == 503
    p._sigen_available = lambda: False
    assert json.loads(p.handleSavingsReport(action)["content"])["reason"] == "sem_absent"


def test_a_build_that_comes_right_while_the_page_asks():
    """The answer reads what the last build left twice, and a build on another
    thread cleared it in between: the page was told that the plugin had failed."""
    mods()
    p, seen = bare_plugin(), []
    p._sigen_available = lambda: True
    p._evo_reply = lambda payload, status=200: {"status": status, **payload}
    action = types.SimpleNamespace(props={"request_body": "{}", "headers": {"Content-Type": "application/json"}})
    failed = {"error": "no prices", "times": 1, "why": "failed"}

    class Clearing(type(p)):
        """The build clears what failed just after the nth look at it."""
        @property
        def _savings_failed(self):
            seen.append(1)
            return failed if len(seen) <= self.looks else None
    p.__class__ = Clearing
    p._offpath_get = lambda *a, **k: ("failed", "no prices")
    p._savings_reply, p._savings_next = (time.time(), {"ok": True, "at": 1}), 0
    for looks in range(5):
        seen.clear()
        p.looks = looks
        out = p.handleSavingsReport(action)
        assert out["status"] in (200, 500) and out.get("behind", "failed") == "failed", looks


def test_a_price_list_that_stays_out_of_reach_is_said_once_in_each_spell(tmp_path):
    """The loop builds every hour, with a good copy in use."""
    mods()
    p, lines = bare_plugin(), []
    p.logger = types.SimpleNamespace(warning=lines.append, debug=lambda *a: None)
    p._savings_rates_path = lambda: str(tmp_path / "savings_rates.json")
    price = [{"valid_from": "2026-01-01T00:00:00Z", "valid_to": None, "value_inc_vat": 25.0}]
    tables = {"cap_unit": price, "cap_standing": price, "std_export": price, "flux_export": []}

    def keep():
        (tmp_path / "savings_rates.json").write_text(json.dumps(
            {"want": {"region": "F", "from": date.today().isoformat(), "flux": ""}, "fetched": 1.0, "tables": tables, "products": {}}))

    def boom(*a):
        raise OSError("no network")
    p.says = {"daily": {"records": []}, "halfhourly": {}, "status": {"tariff": {"import_side": {"tariff_code": "E-1R-X-26-01-01-F"}}}}
    p._sem_json = lambda path: p.says[path.split("?")[0]]
    p._savings_fetch_rates = boom
    keep()
    for _ in range(3):
        p._savings_build()
    assert len(lines) == 1 and "using the copy from" in lines[0]
    p._savings_fetch_rates = lambda *a: (dict(tables), {})
    p._savings_build()
    assert len(lines) == 1
    p._savings_fetch_rates = boom
    keep()
    p._savings_build()
    assert len(lines) == 2, "another spell is another line"


def test_an_unreachable_price_list_falls_back_to_the_last_copy(tmp_path):
    mods()
    p = bare_plugin()
    p.logger = types.SimpleNamespace(warning=lambda *a: None, debug=lambda *a: None)
    p._savings_rates_path = lambda: str(tmp_path / "savings_rates.json")
    tables = {"cap_unit": [1], "cap_standing": [2], "std_export": [3], "flux_export": []}
    (tmp_path / "savings_rates.json").write_text(json.dumps(
        {"want": {"region": "F", "from": "2026-03-01", "flux": ""}, "fetched": 1.0,
         "tables": tables, "products": {}}), encoding="utf-8")

    def boom(*a):
        raise OSError("no network")
    p._savings_fetch_rates = boom
    got, note = p._savings_rates("F", "2026-03-27", None)
    assert got == tables and note["stale"]
    with pytest.raises(RuntimeError):
        p._savings_rates("A", "2026-03-27", None)      # a different region's copy is no use


def test_page_action_menu_and_settings_agree():
    root = ET.parse(os.path.join(SP, "Actions.xml")).getroot()
    action = next(a for a in root.iter("Action") if a.get("id") == "savingsReport")
    assert action.get("uiPath") == "hidden" and action.find("CallbackMethod").text == "handleSavingsReport"
    html = open(os.path.join(PAGES, "money.html"), encoding="utf-8").read()
    assert 'DashUI.message("savingsReport"' in html and 'src="money-view.js"' in html
    assert "href: 'money.html'" in open(os.path.join(PAGES, "dashboards-nav.js"), encoding="utf-8").read()
    settings = open(os.path.join(PAGES, "settings-form.js"), encoding="utf-8").read()
    M, _ = mods()
    for key in list(M.SAVINGS_NUMBERS) + ["installDate"]:
        assert f'["{key}", ' in settings, key


# ---- 9: a gap in the half hours loses nothing (3.108.0) ----------------------

def test_half_hours_are_scaled_to_the_days_own_totals():
    s = day_slots("2026-06-01", *NO_BATTERY)
    out = model([record("2026-06-01", s)], s[4:]).summary()
    assert out["energy"]["home"] == 24.0 and out["energy"]["pv"] == 24.0
    assert out["energy"]["imp"] == 12.0 and out["energy"]["exp"] == 12.0


def test_a_quantity_the_day_did_not_read_is_left_as_the_half_hours_have_it():
    s = day_slots("2026-06-01", *NO_BATTERY)
    for extra in ({"energy_partial": True}, {"energy_unknown": ["home"]}, {"home_kwh": None}):
        out = model([record("2026-06-01", s, **extra)], s[4:]).summary()
        assert out["energy"]["home"] == 22.0, extra
    # Only the one that was not read: the rest of the day is still scaled.
    out = model([record("2026-06-01", s, energy_unknown=["home"])], s[4:]).summary()
    assert out["energy"]["pv"] == 24.0


def test_a_day_total_with_empty_half_hours_is_shared_between_them():
    s = day_slots("2026-06-01", (0.0, 0.5, 0.5, 0.0), (0.0, 0.5, 0.5, 0.0))
    for x in s:
        x["import_kwh"] = 0.0
    out = model([record("2026-06-01", s, grid_import_kwh=24.0)], s).summary()
    assert out["energy"]["imp"] == 24.0
    assert out["steps"]["paid"] == pytest.approx(24 * 0.15 + 0.50)


def test_the_battery_is_scaled_only_when_every_half_hour_has_a_reading():
    M, _ = mods()
    s = day_slots("2026-06-01", *NO_BATTERY)
    for x in s:
        x["charge_kwh"], x["discharge_kwh"] = 0.25, 0.0
    rec = record("2026-06-01", s, battery_charge_kwh=24.0)
    assert sum(x["charge_kwh"] for x in M.fit_to_day(s, rec)) == pytest.approx(24.0)
    s[0]["charge_kwh"] = None
    assert [x["charge_kwh"] for x in M.fit_to_day(s, rec)] == [x["charge_kwh"] for x in s]


# ---- 10: what the battery system loses in the house's figure (3.108.0) -------

def charging_slots(pairs, step=4.0, rise=0.2):
    """Dark half hours in pairs: charging from the grid starts in the second of
    each, and the house's figure rises by `rise` with it."""
    out = []
    t0 = datetime.fromisoformat("2026-01-05T00:00:00")
    for i in range(pairs * 2):
        a = t0 + timedelta(minutes=30 * (i + i // 2))     # a break between pairs
        ch = step if i % 2 else 0.0
        out.append({"start": a.isoformat(), "end": (a + timedelta(minutes=30)).isoformat(),
                    "pv_kwh": 0.0, "home_kwh": 0.5 + (rise if i % 2 else 0.0),
                    "import_kwh": 0.5 + ch + (rise if i % 2 else 0.0), "export_kwh": 0.0,
                    "soc_start": None, "soc_end": None, "import_rate_p": 15.0,
                    "charge_kwh": ch, "discharge_kwh": 0.0})
    return out


def test_the_loss_share_is_measured_from_forty_starts_of_charging():
    M, _ = mods()
    assert M.loss_share(charging_slots(40), UTC) == pytest.approx(0.05)
    assert M.loss_share(charging_slots(29), UTC) is None
    assert M.loss_share(charging_slots(30), UTC) == pytest.approx(0.05)
    assert M.loss_share(charging_slots(40, rise=1.0), UTC) == 0.08
    assert M.loss_share(charging_slots(40, rise=-0.2), UTC) == 0.0


def test_only_recorded_dark_neighbouring_half_hours_measure_the_loss():
    M, _ = mods()
    for change in (lambda s: s.update(charge_kwh=None), lambda s: s.update(pv_kwh=0.3),
                   lambda s: s.update(end=(datetime.fromisoformat(s["start"])
                                           + timedelta(minutes=10)).isoformat()),
                   lambda s: s.update(charge_kwh=min(s["charge_kwh"], 2.0))):
        rows = charging_slots(40)
        for x in rows:
            change(x)
        assert M.loss_share(rows, UTC) is None
    rows = charging_slots(40)
    for x in rows[1::2]:                       # the second starts 5 minutes late
        x["start"] = (datetime.fromisoformat(x["start"]) + timedelta(minutes=5)).isoformat()
        x["end"] = (datetime.fromisoformat(x["end"]) + timedelta(minutes=5)).isoformat()
    assert M.loss_share(rows, UTC) is None


def test_the_loss_is_taken_off_the_house_and_not_off_the_meters():
    rows = charging_slots(40)
    charged = 40 * 4.0
    more = [record(d, [x for x in rows if x["start"][:10] == d])
            for d in sorted({x["start"][:10] for x in rows})]
    m = model(more, rows)
    out = m.summary()
    recorded = sum(x["home_kwh"] for x in rows)
    lost = 0.05 * charged
    assert m.loss_k == pytest.approx(0.05)
    assert out["lossKwh"] == pytest.approx(lost, abs=0.05)
    assert out["energy"]["home"] == pytest.approx(recorded - lost, abs=0.05)
    assert out["steps"]["nokit"] == pytest.approx((recorded - lost) * 0.20 + len(more) * 0.50, abs=0.01)
    # The meters are what was paid: nothing comes off them.
    assert out["steps"]["paid"] == pytest.approx(sum(x["import_kwh"] for x in rows) * 0.15
                                                 + len(more) * 0.50, abs=0.01)


def test_without_enough_to_measure_nothing_is_taken_off_and_no_figure_is_given():
    rows = charging_slots(29)
    daily = [record(d, [x for x in rows if x["start"][:10] == d])
             for d in sorted({x["start"][:10] for x in rows})]
    _, X = mods()
    m = model(daily, rows)
    out = m.summary()
    assert out["lossKwh"] is None
    assert out["energy"]["home"] == pytest.approx(sum(x["home_kwh"] for x in rows), abs=0.05)
    assert X.build_reply(m, {}, date(2026, 2, 1))["lossPct"] is None


def test_the_battery_mix_keeps_its_shares_when_the_loss_comes_off():
    # The mix is worked out on the recorded house and then shrunk with it, so
    # the sources still add up to the house.
    rows = charging_slots(40)
    for x in rows[::2]:
        x.update(home_kwh=1.0, import_kwh=0.0, discharge_kwh=1.0)
    daily = [record(d, [x for x in rows if x["start"][:10] == d])
             for d in sorted({x["start"][:10] for x in rows})]
    e = model(daily, rows).summary()["energy"]
    assert e["home_solar"] + e["home_grid_battery"] + e["home_grid_direct"] == pytest.approx(e["home"], abs=0.1)


def test_a_totals_day_loses_the_same_share():
    rows = charging_slots(40)
    daily = [record(d, [x for x in rows if x["start"][:10] == d])
             for d in sorted({x["start"][:10] for x in rows})]
    est = {"date": "2026-02-01", "pv_kwh": 0.0, "home_kwh": 30.0, "grid_import_kwh": 40.0,
           "grid_export_kwh": 0.0, "battery_charge_kwh": 20.0, "battery_discharge_kwh": 10.0,
           "tariff": "tracker", "rate_today_p": 15.0}
    m = model(daily + [est], rows)
    day = m.days["2026-02-01"]
    assert day["estimated"] and day["home"] == pytest.approx(30.0 - 0.05 * 30.0)
    assert day["home_grid_direct"] == pytest.approx(min(40.0, day["home"]))
    assert day["nokit"] == pytest.approx(day["home"] * 0.20 + 0.50)


def test_a_half_hourly_day_loses_on_grid_charging_and_discharge_but_not_on_solar():
    measure = charging_slots(40)
    day = day_slots("2026-06-01", (1.0, 0.5, 0.0, 0.0), (0.0, 0.5, 1.0, 0.0))
    for i, x in enumerate(day):
        sun = 12 <= i < 36
        x["charge_kwh"], x["discharge_kwh"] = (0.5, 0.0) if sun else (0.5, 0.0)
        if i < 4:
            x["charge_kwh"], x["discharge_kwh"], x["import_kwh"] = 0.0, 0.5, 0.0
    daily = [record(d, [x for x in measure if x["start"][:10] == d])
             for d in sorted({x["start"][:10] for x in measure})]
    daily.append(record("2026-06-01", day, battery_charge_kwh=sum(x["charge_kwh"] for x in day),
                        battery_discharge_kwh=2.0))
    got = model(daily, measure + day).days["2026-06-01"]
    # Lost: 5% of the 20 night half hours' 0.5 from the grid and of the 2 kWh
    # given back. The 12 kWh stored from the panels is left alone.
    lost = 0.05 * (20 * 0.5 + 2.0)
    assert got["lost"] == pytest.approx(lost)
    assert got["home"] == pytest.approx(24.0 - lost)
    assert got["direct"] == pytest.approx(12.0)


# ---- 11: half hours price a day that covers twenty hours (3.108.0) -----------

def timed(s, minutes):
    """The same half hours, each said to last `minutes`."""
    for x in s:
        x["end"] = (datetime.fromisoformat(x["start"]) + timedelta(minutes=minutes)).isoformat()
    return s


def test_twenty_hours_of_half_hours_price_the_day():
    s = timed(day_slots("2026-06-01", *NO_BATTERY), 30)
    rec = record("2026-06-01", s)
    assert not model([rec], s[:42]).days["2026-06-01"]["estimated"]      # 21 hours
    assert not model([rec], s[:40]).days["2026-06-01"]["estimated"]      # 20 hours
    assert model([rec], s[:39]).days["2026-06-01"]["estimated"]


def test_time_is_counted_and_not_rows():
    s = timed(day_slots("2026-06-01", *NO_BATTERY), 10)
    rec = record("2026-06-01", s)
    assert model([rec], s[:45]).days["2026-06-01"]["estimated"]          # 45 rows, 7 1/2 hours
    long = timed(day_slots("2026-06-01", *NO_BATTERY), 90)               # over a clock change
    assert model([rec], long[:30]).days["2026-06-01"]["estimated"]       # counted as half hours


def test_the_batterys_mix_is_kept_over_a_day_priced_from_totals():
    # Day one fills the battery from the grid. Day two has only totals. Day
    # three runs the house from the battery: it is still grid energy.
    one = day_slots("2026-06-01", (0.0, 0.5, 1.0, 0.0), (0.0, 0.5, 1.0, 0.0), soc=50.0)
    three = day_slots("2026-06-03", (0.0, 0.5, 0.0, 0.0), (0.0, 0.5, 0.0, 0.0), soc=50.0)
    two = record("2026-06-02", day_slots("2026-06-02", *NO_BATTERY))
    m = model([record("2026-06-01", one), two, record("2026-06-03", three)], one + three)
    day = m.days["2026-06-03"]
    assert day["home_grid_battery"] > 0.9 * day["home"]


# ---- 12: days with no record, and a day with only its battery counters wrong -

def test_a_day_priced_from_its_half_hours_needs_no_balance_from_its_totals():
    s = day_slots("2026-08-15", *NO_BATTERY)
    rec = record("2026-08-15", s, battery_charge_kwh=0.0, battery_discharge_kwh=0.01,
                 grid_export_kwh=1.0)
    m = model([rec], s[:43])
    assert m.missing == [] and m.summary()["days"] == 1


def test_days_with_no_record_at_all_are_counted():
    s = day_slots("2026-06-01", *NO_BATTERY)
    t = day_slots("2026-06-12", *NO_BATTERY)
    m = model([record("2026-06-01", s), record("2026-06-12", t)], s + t)
    assert m.summary()["noRecordDays"] == 10
    assert m.summary("2026-06-10", "2026-06-12")["noRecordDays"] == 2
    assert m.summary("2026-05-01", "2026-06-12")["noRecordDays"] == 10   # nothing before the first
    assert m.summary("2026-06-12", "2026-06-12")["noRecordDays"] == 0


# ---- 13: a free-hour credit belongs to the day of its free hour (3.108.0) ----

def four_days():
    """Sunday 1 to Wednesday 4 November: the same sums every day."""
    daily, slots = [], []
    for d in ("2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04"):
        day = day_slots(d, *NO_BATTERY)
        slots += day
        daily.append(record(d, day))
    return daily, slots


PLAIN = 5.30 - 0.86                      # what each of those days saves


def test_a_credit_goes_to_the_day_of_its_free_hour():
    daily, slots = four_days()
    m = model(daily, slots, credits=[{"date": "2026-11-04", "pence": 300, "for": "2026-11-01"}])
    saved = {d: v[0] for d, v in m.by_day().items()}
    assert saved["2026-11-01"] == pytest.approx(PLAIN + 3.0)
    assert saved["2026-11-04"] == pytest.approx(PLAIN)
    best, _ = m.best_and_worst()
    assert best["date"] == "2026-11-01" and best["saved"] == pytest.approx(PLAIN + 3.0, abs=0.01)
    assert m.extras == [{"date": "2026-11-01", "paid": "2026-11-04", "kind": "free_hour",
                         "gbp": 3.0, "kwh": None, "counted": True, "start": None, "end": None}]


def test_a_credit_with_no_day_known_is_counted_and_never_ranked():
    daily, slots = four_days()
    for credit in ({"date": "2026-11-04", "pence": 300},
                   {"date": "2026-11-04", "pence": 300, "for": None},
                   {"date": "2026-11-04", "pence": 300, "for": "2026-10-25"}):   # no record
        m = model(daily, slots, credits=[credit])
        assert m.by_day()["2026-11-04"][0] == pytest.approx(PLAIN + 3.0), credit
        assert m.summary()["credits"] == 3.0
        best, _ = m.best_and_worst()
        assert best["saved"] == pytest.approx(PLAIN, abs=0.01), credit


def test_grid_payments_do_not_make_a_best_day():
    daily, slots = four_days()
    m = model(daily, slots, events=[{"type": "flex event", "start": "2026-11-03T18:00:00+00:00",
                                     "pence": 2000, "kwh": -3.0}])
    best, worst = m.best_and_worst()
    assert best["saved"] == worst["saved"] == pytest.approx(PLAIN, abs=0.01)
    assert m.summary()["events"] == 20.0 and m.by_day()["2026-11-03"][0] == pytest.approx(PLAIN + 20)


def test_a_day_still_waiting_for_its_credit_is_not_ranked():
    daily, slots = four_days()
    # 2 November bought dearer, so it is the poorest on the figures so far.
    for x in slots:
        if x["start"].startswith("2026-11-02"):
            x["import_rate_p"] = 40.0
    next(r for r in daily if r["date"] == "2026-11-02")["rate_today_p"] = 40.0
    assert model(daily, slots).best_and_worst()[1]["date"] == "2026-11-02"
    m = model(daily, slots, waiting=["2026-11-02"])
    best, worst = m.best_and_worst()
    assert worst["date"] != "2026-11-02" and best["date"] != "2026-11-02"
    assert m.summary()["days"] == 4                        # still in the totals
    assert model(daily, slots, waiting=list(m.days)).best_and_worst() == (None, None)


def built(daily, slots, extra=None, status=None, asked=None, settings=None):
    """The reply from _savings_build itself, with the battery manager and
    Octopus stood in for."""
    M, X = mods()
    p = bare_plugin()
    p.logger = types.SimpleNamespace(warning=lambda *a: None, debug=lambda *a: None)
    p.cfg_store = {"savings": settings or {}}
    fields = ["start", "pv_kwh", "home_kwh", "import_kwh", "export_kwh", "soc_start",
              "soc_end", "import_rate_p"]
    status = status or {"tariff": {"import_side": {"tariff_code": "E-1R-AGILE-24-10-01-A"}},
                        "battery": {"capacity_kwh": 10.0}}

    def sem(path):
        if asked is not None:
            asked.append(path)
        if path.startswith("daily"):
            return {"records": daily}
        if path == "status":
            return status
        return dict({"fields": fields, "rows": [[x[f] for f in fields] for x in slots]},
                    **(extra or {}))

    def rates(region, first, flux):
        price = lambda v: [{"valid_from": "2020-01-01T00:00:00Z", "value_inc_vat": v}]
        return {"cap_unit": price(20.0), "cap_standing": price(50.0),
                "std_export": price(10.0), "flux_export": []}, {}
    p._sem_json = sem
    p._savings_rates = rates
    p._savings_closed, p._savings_keep_closed = dict, lambda closed: None
    return p._savings_build()


def test_the_build_passes_the_days_of_the_credits_and_the_waiting_ones():
    daily, slots = four_days()
    for x in slots:
        if x["start"].startswith("2026-11-02"):
            x["import_rate_p"] = 40.0
    reply = built(daily, slots, extra={
        "free_hour_credits": [{"date": "2026-11-04", "pence": 300, "for": "2026-11-01"}],
        "free_hour_waiting": ["2026-11-02"]})
    allp = reply["periods"]["all"]
    assert allp["best"]["date"] == "2026-11-01"
    assert allp["worst"]["date"] != "2026-11-02"
    assert allp["extrasList"][0]["paid"] == "2026-11-04"


# ---- 14: the Flux export prices are kept after leaving Flux (3.108.0) --------

PRICE = [{"valid_from": "2020-01-01T00:00:00Z", "value_inc_vat": 20.0}]


def price_list(tmp_path, cached=None, fail_flux=False, rows=None):
    """A plugin whose price list is Octopus stood in for. Returns it and the
    addresses asked for."""
    mods()
    p = bare_plugin()
    p.logger = types.SimpleNamespace(warning=lambda *a: None, debug=lambda *a: None)
    path = tmp_path / "savings_rates.json"
    if cached:
        path.write_text(json.dumps(cached), encoding="utf-8")
    p._savings_rates_path = lambda: str(path)
    p._octopus_product_code = lambda name, direction, fallback: fallback
    asked = []

    def results(url):
        asked.append(url)
        if "FLUX" in url and fail_flux:
            raise OSError("gone")
        return (rows or (lambda u: PRICE))(url)
    p._octopus_results = results
    return p, asked


def flux_record(d="2026-06-01"):
    s = day_slots(d, *NO_BATTERY)
    return record(d, s, tariff="flux"), s


def test_the_flux_export_prices_are_still_fetched_after_leaving_flux(tmp_path):
    _, X = mods()
    rec, _s = flux_record()
    off = "E-1R-OUTGOING-VAR-24-10-26-A"
    p, _a = price_list(tmp_path)
    assert p._savings_flux_product(off, [rec]) == "FLUX-EXPORT-23-02-14"
    assert p._savings_flux_product(off, [{"date": "2026-06-01", "tariff": "tracker"}]) is None
    assert p._savings_flux_product("E-1R-FLUX-EXPORT-26-01-01-A", []) == "FLUX-EXPORT-26-01-01"
    for cached in ({"products": {"flux": "FLUX-EXPORT-25-01-01"}},
                   {"want": {"flux": "FLUX-EXPORT-25-01-01"}, "products": {"flux": None}}):
        p, _a = price_list(tmp_path, cached)
        assert p._savings_flux_product(off, [rec]) == "FLUX-EXPORT-25-01-01", cached


def test_the_build_asks_for_flux_export_prices_on_another_tariff(tmp_path):
    rec, s = flux_record()
    p, asked = price_list(tmp_path)
    fields = ["start", "pv_kwh", "home_kwh", "import_kwh", "export_kwh"]
    p._sem_json = lambda path: (
        {"records": [rec]} if path.startswith("daily") else
        {"tariff": {"import_side": {"tariff_code": "E-1R-AGILE-24-10-01-A"}}} if path == "status"
        else {"fields": fields, "rows": [[x[f] for f in fields] for x in s]})
    p.cfg_store = {}
    p._savings_build()
    assert any("FLUX-EXPORT-23-02-14" in u for u in asked)


def test_a_retired_flux_product_keeps_the_rows_already_held(tmp_path):
    kept = [{"valid_from": "2026-01-01T00:00:00Z", "value_inc_vat": 9.0}]
    cached = {"want": {"region": "A", "from": "2026-06-01", "flux": "FLUX-EXPORT-23-02-14"},
              "fetched": 1.0, "products": {},
              "tables": {"cap_unit": PRICE, "cap_standing": PRICE, "std_export": PRICE,
                         "flux_export": kept}}
    p, _a = price_list(tmp_path, cached, fail_flux=True)
    tables, note = p._savings_rates("A", "2026-06-01", "FLUX-EXPORT-23-02-14")
    assert tables["flux_export"] == kept and not note["stale"]
    # An empty answer, or none asked for, never writes over the full table.
    p, _a = price_list(tmp_path, cached, rows=lambda u: [] if "FLUX" in u else PRICE)
    assert p._savings_rates("A", "2026-06-02", None)[0]["flux_export"] == kept
    saved = json.loads((tmp_path / "savings_rates.json").read_text(encoding="utf-8"))
    assert saved["tables"]["flux_export"] == kept


# ---- 15: more than 800 days, and one rounding (3.108.0) ----------------------

def test_the_build_asks_for_every_day_on_record():
    daily, slots = four_days()
    asked = []
    built(daily, slots, asked=asked)
    assert "daily?days=36600" in asked and "halfhourly?days=36600" in asked


def test_paid_back_and_your_own_solar_are_rounded_once_by_the_page():
    M, _ = mods()
    pb = M.payback(26470, 1975, 2000, None, date(2026, 12, 22))
    assert pb["pct"] == pytest.approx(100.0 * 1975 / 26470)        # "7%", not 7.5 then "8%"
    s = day_slots("2026-06-01", (1.0, 0.7, 0.0, 0.3), (0.0, 0.31, 0.31, 0.0))
    m = model([record("2026-06-01", s)], s)
    out = m.summary()
    home = 24 * 0.7 + 24 * 0.31
    assert out["solarOnlySelfUsePct"] == pytest.approx(100.0 * 24 * 0.7 / home, abs=1e-9)
    day = m.days["2026-06-01"]
    assert out["selfSufficiencyPct"] == pytest.approx(100.0 * day["home_solar"] / day["home"], abs=1e-9)


# ---- 16: an export limit on the panels-only house (3.108.0) ------------------

# Four kWh of sun every daytime half hour and no use: 8 kW to sell.
FLAT_OUT = ((4.0, 0.0, 0.0, 4.0), (0.0, 0.0, 0.0, 0.0))


def test_an_export_limit_caps_what_the_panels_could_sell():
    s = day_slots("2026-06-01", *FLAT_OUT)
    rec = record("2026-06-01", s)
    free = model([rec], s).summary()
    capped = model([rec], s, export_limit=4).summary()
    assert free["steps"]["solar"] == pytest.approx(96 * 0.10)
    assert capped["steps"]["solar"] == pytest.approx(48 * 0.10)          # 2 kWh a half hour
    assert capped["steps"]["tariff"] == pytest.approx(48 * (0.12 - 0.10))
    assert capped["saved"] == pytest.approx(free["saved"])               # the meters are the meters
    assert model([rec], s, export_limit=0).summary()["steps"]["solar"] == 0.0


def test_the_limit_counts_no_more_than_a_half_hour_of_each_row():
    s = timed(day_slots("2026-06-01", *FLAT_OUT), 15)
    t0 = datetime.fromisoformat("2026-06-01T00:00:00")
    quarters = [dict(x, start=(t0 + timedelta(minutes=15 * i)).isoformat(),
                     end=(t0 + timedelta(minutes=15 * i + 15)).isoformat(),
                     pv_kwh=4.0, export_kwh=4.0)
                for i, x in enumerate([s[20]] * 96)]
    out = model([record("2026-06-01", quarters)], quarters, export_limit=4).summary()
    assert out["steps"]["solar"] == pytest.approx(96 * 1.0 * 0.10)


def test_the_export_limit_is_a_setting_and_blank_means_none():
    M, _ = mods()
    assert M.clean_savings_settings({"exportLimitKw": "4"}) == ({"exportLimitKw": 4}, None)
    assert M.clean_savings_settings({"exportLimitKw": "0"}) == ({"exportLimitKw": 0}, None)
    assert M.clean_savings_settings({"exportLimitKw": ""}) == ({}, None)
    assert M.clean_savings_settings({"exportLimitKw": "1001"})[1] == "the export limit is out of range"


def test_the_build_uses_the_export_limit():
    s = day_slots("2026-06-01", *FLAT_OUT)
    for x in s:
        x["soc_start"] = x["soc_end"] = None
    reply = built([record("2026-06-01", s)], s)
    assert reply["exportLimitKw"] is None
    reply = built([record("2026-06-01", s)], s, settings={"exportLimitKw": 4})
    assert reply["exportLimitKw"] == 4
    assert reply["periods"]["all"]["steps"]["solar"] == pytest.approx(48 * 0.10)


# ---- 17: a replaced price list, and a day with no price (3.108.0) ------------

def rows_from(first, value=20.0, to=None):
    return [{"valid_from": first, "valid_to": to, "value_inc_vat": value,
             "payment_method": "DIRECT_DEBIT"}]


def price_at(rows, day):
    M, _ = mods()
    return M.RateTable(M.octopus_intervals(rows)).at(
        datetime.fromisoformat(day + "T12:00:00+00:00").timestamp())


def test_a_replaced_price_list_keeps_the_earlier_prices():
    _, X = mods()
    got = X.merge_prices(rows_from("2026-04-01T00:00:00Z", 20.0),
                         rows_from("2026-10-01T00:00:00Z", 25.0))
    assert price_at(got, "2026-06-01") == 20.0 and price_at(got, "2026-11-01") == 25.0
    # The old price ends where the new one begins: it does not come back after.
    got = X.merge_prices(rows_from("2026-04-01T00:00:00Z", 20.0),
                         rows_from("2026-10-01T00:00:00Z", 25.0, "2026-11-01T00:00:00Z"))
    assert price_at(got, "2026-12-01") is None
    # The newer fetch wins from its own first price.
    got = X.merge_prices(rows_from("2026-04-01T00:00:00Z", 20.0, "2026-07-01T00:00:00Z")
                         + rows_from("2026-07-01T00:00:00Z", 21.0),
                         rows_from("2026-07-01T00:00:00Z", 22.0))
    assert price_at(got, "2026-08-01") == 22.0 and price_at(got, "2026-06-01") == 20.0
    assert len(got) == 2
    other = dict(rows_from("2026-01-01T00:00:00Z", 30.0)[0], payment_method="NON_DIRECT_DEBIT")
    assert other in X.merge_prices([other], rows_from("2026-10-01T00:00:00Z"))


def test_the_saved_prices_are_merged_with_a_new_fetch(tmp_path):
    old = rows_from("2026-04-01T00:00:00Z", 20.0)
    cached = {"want": {"region": "A", "from": "2026-03-01", "flux": ""}, "fetched": 1.0,
              "products": {}, "tables": {"cap_unit": old, "cap_standing": old,
                                         "std_export": old, "flux_export": []}}
    p, _a = price_list(tmp_path, cached, rows=lambda u: rows_from("2026-10-01T00:00:00Z", 25.0))
    tables, _n = p._savings_rates("A", "2026-03-27", None)
    assert price_at(tables["cap_unit"], "2026-06-01") == 20.0
    assert price_at(tables["std_export"], "2026-11-01") == 25.0


def test_with_nothing_saved_the_known_product_is_asked_as_well(tmp_path):
    def rows(url):
        return (rows_from("2026-10-01T00:00:00Z", 25.0) if "NEW-" in url
                else rows_from("2026-04-01T00:00:00Z", 20.0))
    p, asked = price_list(tmp_path, rows=rows)
    p._octopus_product_code = lambda name, direction, fallback: "NEW-" + direction
    tables, _n = p._savings_rates("A", "2026-03-27", None)
    for k in ("cap_unit", "cap_standing", "std_export"):
        assert price_at(tables[k], "2026-06-01") == 20.0, k
        assert price_at(tables[k], "2026-11-01") == 25.0, k
    # The old product gone does not stop the new one being used.
    def gone(url):
        if "NEW-" not in url:
            raise OSError("404")
        return rows_from("2026-10-01T00:00:00Z", 25.0)
    (tmp_path / "q").mkdir()
    q, _a = price_list(tmp_path / "q", rows=gone)
    q._octopus_product_code = lambda name, direction, fallback: "NEW-" + direction
    assert price_at(q._savings_rates("A", "2026-03-27", None)[0]["cap_unit"], "2026-11-01") == 25.0


def unpriced_model(**kw):
    """Two days; prices start on the second."""
    M, _ = mods()
    daily, slots = [], []
    for d in ("2026-06-01", "2026-06-02"):
        s = day_slots(d, *NO_BATTERY)
        slots += s
        daily.append(record(d, s))
    start = datetime(2026, 6, 2, tzinfo=UTC).timestamp()
    return M.SavingsModel(daily, slots, M.RateTable([(start, None, 20.0)]), flat(50.0),
                          flat(10.0), tz=UTC, capacity=10.0, **kw)


def test_a_day_with_no_price_is_in_none_of_the_money():
    m = unpriced_model(credits=[{"date": "2026-06-01", "pence": 300}])
    out = m.summary()
    assert out["days"] == 1 and out["unpricedDays"] == 1
    assert out["steps"]["nokit"] == pytest.approx(5.30)
    assert out["steps"]["paid"] == pytest.approx(0.86)        # not 1.72
    assert out["credits"] == 0.0 and list(m.by_day()) == ["2026-06-02"]
    assert m.extras[0]["counted"] is False and m.extras[0]["why"] == "no price for that day"


def test_the_reply_counts_unpriced_days_at_either_end():
    _, X = mods()
    r = X.build_reply(unpriced_model(), {}, date(2026, 6, 3))
    assert r["periods"]["all"]["unpricedDays"] == 1 and r["first"] == "2026-06-01"
    M, _ = mods()
    s = day_slots("2026-06-01", *NO_BATTERY)
    none = M.SavingsModel([record("2026-06-01", s)], s, M.RateTable([]), flat(50.0), flat(10.0),
                          tz=UTC)
    r = X.build_reply(none, {}, date(2026, 6, 3))
    assert r["empty"] and r["reason"] == X.WHY["no_prices"]


# ---- 18: "This year" is today's year (3.108.0) --------------------------------

def test_this_year_is_todays_year_and_only_when_it_differs():
    _, X = mods()
    assert X.period_bounds("ytd", "2026-12-31", date(2027, 1, 1)) == ("2027-01-01", "2026-12-31")
    daily, slots = [], []
    for d in ("2026-12-30", "2026-12-31"):
        s = day_slots(d, *NO_BATTERY)
        slots += s
        daily.append(record(d, s))
    m = model(daily, slots)
    # New Year's Day: nothing of 2027 is recorded yet.
    assert "ytd" not in X.build_reply(m, {}, date(2027, 1, 1))["periods"]
    # In 2026 the year is every day on record, so it is not offered twice.
    assert "ytd" not in X.build_reply(m, {}, date(2026, 12, 31))["periods"]
    s = day_slots("2027-01-01", *NO_BATTERY)
    m = model(daily + [record("2027-01-01", s)], slots + s)
    ytd = X.build_reply(m, {}, date(2027, 1, 2))["periods"]["ytd"]
    assert ytd["days"] == 1 and ytd["first"] == "2027-01-01"


def test_twelve_months_are_offered_once_there_is_more_than_a_year():
    _, X = mods()
    first, daily, slots = date(2026, 1, 1), [], []
    for n in range(366):
        d = (first + timedelta(days=n)).isoformat()
        s = day_slots(d, *NO_BATTERY)
        slots += s
        daily.append(record(d, s))
    year = X.build_reply(model(daily[:365], slots[:365 * 48]), {}, date(2027, 1, 1))
    assert "12m" not in year["periods"] and "12m" not in year["money"]["periods"]
    more = X.build_reply(model(daily, slots), {}, date(2027, 1, 2))
    assert more["periods"]["12m"]["days"] == more["money"]["periods"]["12m"]["days"] == 365
    assert more["money"]["periods"]["12m"]["from"] == "2026-01-02"


# ---- 19: the battery manager's own names for the half hours ------------------

# /api/halfhourly's fields as SigenEnergyManager sends them.
SEM_FIELDS = ["start", "end", "pv_kwh", "home_kwh", "import_kwh", "export_kwh", "soc_start",
              "soc_end", "import_rate_p", "battery_charge_kwh", "battery_discharge_kwh"]


def test_the_battery_readings_are_found_under_the_battery_managers_names():
    M, _ = mods()
    rows = charging_slots(40)
    sent = [[x["charge_kwh" if f == "battery_charge_kwh" else
               "discharge_kwh" if f == "battery_discharge_kwh" else f] for f in SEM_FIELDS]
            for x in rows]
    got = M.rows_to_slots(SEM_FIELDS, sent)
    assert got[1]["charge_kwh"] == 4.0 and got[1]["discharge_kwh"] == 0.0
    assert M.loss_share(got, UTC) == pytest.approx(0.05)


# ---- 18: the energy bars still add up when a loss comes off (3.108.0) --------

def lossy_day(k=0.05):
    """A sunny day with a measured loss: the house takes 0.5 a half hour, the
    panels give less than that in the morning and more at midday, and the
    battery charges from the grid at night."""
    measure = charging_slots(40)
    day = day_slots("2026-06-01", (1.0, 0.5, 0.0, 0.0), (0.0, 0.5, 1.0, 0.0))
    for i, x in enumerate(day):
        if 12 <= i < 18:
            x["pv_kwh"], x["import_kwh"] = 0.3, 0.7      # still filling from the grid
        x["charge_kwh"], x["discharge_kwh"] = max(x["pv_kwh"] + x["import_kwh"] - 0.5, 0.0), 0.0
    daily = [record(d, [x for x in measure if x["start"][:10] == d])
             for d in sorted({x["start"][:10] for x in measure})]
    daily.append(record("2026-06-01", day))
    return model(daily, measure + day), day


def test_the_solar_parts_add_up_to_the_solar_made_on_a_day_with_a_loss():
    m, day = lossy_day()
    got = m.days["2026-06-01"]
    assert got["lost"] > 0.5 and m.loss_k == pytest.approx(0.05)
    metered = sum(min(x["pv_kwh"], x["home_kwh"]) for x in day)
    assert got["solar_direct"] == pytest.approx(metered)
    assert got["solar_direct"] + got["solar_stored"] + got["solar_exported"] == pytest.approx(got["pv"])
    e = m.summary("2026-06-01", "2026-06-01")["energy"]
    assert e["solar_direct"] + e["solar_stored"] + e["solar_exported"] == pytest.approx(e["pv"], abs=0.1)


def test_the_houses_parts_add_up_to_the_house_on_a_day_with_a_loss():
    m, day = lossy_day()
    got = m.days["2026-06-01"]
    # The house's own copy of the solar used as it was made loses its share.
    shares = [(x["home_kwh"] - 0.05 * max(x["charge_kwh"] - max(x["pv_kwh"] - min(x["pv_kwh"], x["home_kwh"]), 0), 0))
              / x["home_kwh"] for x in day]
    assert got["direct"] == pytest.approx(sum(min(x["pv_kwh"], x["home_kwh"]) * s for x, s in zip(day, shares)))
    assert got["direct"] < got["solar_direct"] - 0.05
    assert got["home_solar"] + got["home_grid_battery"] + got["home_grid_direct"] == pytest.approx(got["home"])


def test_both_sums_hold_on_a_day_priced_from_totals_with_a_loss():
    rows = charging_slots(40)
    daily = [record(d, [x for x in rows if x["start"][:10] == d])
             for d in sorted({x["start"][:10] for x in rows})]
    est = {"date": "2026-02-01", "pv_kwh": 20.0, "home_kwh": 15.0, "grid_import_kwh": 30.0,
           "grid_export_kwh": 5.0, "battery_charge_kwh": 40.0, "battery_discharge_kwh": 10.0,
           "tariff": "tracker", "rate_today_p": 15.0}
    got = model(daily + [est], rows).days["2026-02-01"]
    assert got["estimated"] and got["lost"] > 0
    assert got["solar_direct"] + got["solar_stored"] + got["solar_exported"] == pytest.approx(20.0)
    assert got["solar_direct"] == pytest.approx(0.6 * 15.0)        # no sunny half hours: 0.6 of the smaller
    assert got["home_solar"] + got["home_grid_direct"] == pytest.approx(got["home"])


def test_a_ranked_day_says_how_much_of_it_is_its_free_hours_refund():
    daily, slots = four_days()
    m = model(daily, slots, credits=[{"date": "2026-11-04", "pence": 300, "for": "2026-11-01"},
                                     {"date": "2026-11-04", "pence": 14, "for": "2026-11-01"}])
    best, worst = m.best_and_worst()
    assert best["date"] == "2026-11-01" and best["ownCredit"] == 3.14
    assert "ownCredit" not in worst
    # A day whose whole record is that one day is both, and both say it.
    one = m.best_and_worst("2026-11-01", "2026-11-01")
    assert one[0]["ownCredit"] == one[1]["ownCredit"] == 3.14


@pytest.mark.parametrize("basis", ["weighted", "metered"])
def test_a_days_average_export_price_is_not_used_for_a_half_hour(basis):
    s = day_slots("2026-06-01", *NO_BATTERY)
    steps = model([record("2026-06-01", s, export_rate_p=30.0, export_rate_basis=basis)], s).summary()["steps"]
    # What the panels alone would have sold goes at the standard 10p: 12 x 15p - 12 x 10p + 50p.
    assert steps["nokit"] - steps["solar"] - steps["tariff"] == pytest.approx(1.10)
    # What the day really sold goes at its own average, as the battery manager has it.
    assert steps["paid"] == pytest.approx((12 * 15.0 - 12 * 30.0) / 100 + 0.50)


@pytest.mark.parametrize("short", [0, 1])
def test_a_short_row_left_by_a_restart_does_not_measure_the_loss(short):
    # The two half hours touch, so only the length of the short one rules the
    # pair out.
    M, _ = mods()
    rows = charging_slots(40)
    for a, b in zip(rows[::2], rows[1::2]):
        joint = datetime.fromisoformat(b["start"])
        if short == 0:
            a["start"] = (joint - timedelta(minutes=10)).isoformat()
        else:
            b["end"] = (joint + timedelta(minutes=10)).isoformat()
    assert M.loss_share(rows, UTC) is None


# ---- one price a day ---------------------------------------------------------

def _half_hours_at(price):
    s = day_slots("2026-06-01", *NO_BATTERY)
    for x in s:
        x["import_rate_p"] = price
    return s


def test_a_tracker_day_is_priced_at_its_own_price_not_its_half_hours():
    # The half hours hold a price that was never charged. The day's own is 15p.
    s = _half_hours_at(40.0)
    out = model([record("2026-06-01", s)], s).summary()
    assert out["steps"]["tariff"] == pytest.approx(0.84)
    assert out["steps"]["battery"] == pytest.approx(0.0)
    assert out["steps"]["paid"] == pytest.approx(0.86)


@pytest.mark.parametrize("change", [{"tariff": "flux"}, {"tariff": "agile"},
                                    {"import_rate_basis": "metered"}, {"import_rate_basis": "weighted"}])
def test_only_a_one_price_tariff_is_priced_that_way(change):
    # With no battery: 12 kWh at the half hours' 40p, sold as before, and 50p standing.
    s = _half_hours_at(40.0)
    rec = record("2026-06-01", s, **change)
    sold = 10.0 if change.get("tariff") == "flux" else 12.0
    steps = model([rec], s, flux_export=flat(10.0)).summary()["steps"]
    assert steps["nokit"] - steps["solar"] - steps["tariff"] == pytest.approx((12 * 40.0 - 12 * sold) / 100 + 0.50)
    # What was really paid goes by the day's average where the day has one, and by the half hours otherwise.
    bought = 15.0 if rec.get("import_rate_basis") else 40.0
    assert steps["paid"] == pytest.approx((12 * bought - 12 * sold) / 100 + 0.50)


def test_a_tracker_day_with_no_price_of_its_own_uses_its_half_hours():
    s = _half_hours_at(40.0)
    out = model([record("2026-06-01", s, rate_today_p=None)], s).summary()
    assert out["steps"]["paid"] == pytest.approx((12 * 40.0 - 12 * 12.0) / 100 + 0.50)

