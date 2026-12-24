#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    money_made.py
# Description: A made-up house for the tests of the Money sums (3.113.0): 192
#              days of records and half hours, prices, payments on top and a
#              status, every one invented, with awkward half pence on purpose.
#              It is no test itself. test_money_rows.py uses it, and
#
#                  python3 tests/money_made.py
#
#              writes tests/fixtures/money_report.json from it with the real
#              code, for the pages' tests. test_money_rows.py fails when that
#              file is not what the code says.
# Author:      CliveS & Claude Opus 5.6
# Date:        24-12-2026
# Version:     1.0

import json
import os
import sys
from datetime import date, datetime, timedelta, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
FIXTURE = os.path.join(HERE, "fixtures", "money_report.json")
UTC = timezone.utc
FIRST, LAST, TODAY = date(2026, 6, 15), date(2026, 12, 23), date(2026, 12, 24)
FLUX_FROM, SETTLED_FROM = date(2026, 9, 20), date(2026, 10, 1)
LEFT_OUT = date(2026, 9, 15)
SETTINGS = {"systemCost": 9000, "installDate": "2026-06-01", "quoteAnnualSaving": 740,
            "quoteAnnualKwh": 3500, "quotePaybackYears": 12, "exportLimitKw": 4}
CAPACITY = 20.0


def at(d, hhmm="00:00"):
    return datetime.fromisoformat(f"{d.isoformat()}T{hhmm}:00").replace(tzinfo=UTC).timestamp()


def prices(M):
    """The standard tariff goes up on 1 October and is to go up again on 1 January."""
    flux = []
    d = FLUX_FROM - timedelta(days=1)
    while d <= TODAY:
        for a, b, p in (("00:00", "02:00", 10.6), ("02:00", "05:00", 4.5), ("05:00", "16:00", 10.6),
                        ("16:00", "19:00", 29.0), ("19:00", "23:59", 10.6)):
            flux.append((at(d, a), at(d, b) + (60 if b == "23:59" else 0), p))
        d += timedelta(days=1)
    oct1, jan1 = at(date(2026, 10, 1)), at(date(2027, 1, 1))
    return (M.RateTable([(0, oct1, 25.2), (oct1, jan1, 25.45), (jan1, None, 31.7)]),
            M.RateTable([(0, jan1, 60.8), (jan1, None, 60.5)]),
            M.RateTable([(0, None, 12.0)]), M.RateTable(flux))


def buying(d, hour):
    if d < FLUX_FROM:
        return 24.1
    return 15.47 if 2 <= hour < 5 else 35.78 if 16 <= hour < 19 else 25.63


def half_hours(d):
    """The battery is filled from 2am to 5am and gives from 4pm to 7pm. A
    twentieth of what it takes and gives sits in the house's own figure."""
    n = (d - FIRST).days
    sun, use = round(0.3 + 0.006 * abs((date(2026, 12, 21) - d).days), 4), round(0.36 + 0.013 * (n % 7), 4)
    out, soc = [], 25.0
    for i in range(48):
        hour = i // 2
        pv = max(0.0, sun) if 9 <= hour < 15 else 0.0
        charge = 2.4 if 2 <= hour < 5 and d >= FLUX_FROM else 0.0
        give = 1.9 if 16 <= hour < 19 and d >= FLUX_FROM else 0.0
        home = use + 0.05 * (charge + give)
        surplus = pv - home
        if surplus > 0 and soc < 95:
            charge = min(surplus, 0.6)
        flow = pv + give - home - charge
        soc1 = min(max(soc + (charge - give) / CAPACITY * 100, 5.0), 100.0)
        t0 = datetime.fromisoformat(d.isoformat()) + timedelta(minutes=30 * i)
        out.append({"start": t0.isoformat(), "end": (t0 + timedelta(minutes=30)).isoformat(),
                    "pv_kwh": round(pv, 4), "home_kwh": round(home, 4), "import_kwh": round(max(-flow, 0), 4),
                    "export_kwh": round(max(flow, 0), 4), "charge_kwh": round(charge, 4),
                    "discharge_kwh": round(give, 4), "soc_start": round(soc, 1), "soc_end": round(soc1, 1),
                    "import_rate_p": buying(d, hour)})
        soc = soc1
    return out


def record(d, slots):
    def tot(k):
        return round(sum(s[k] for s in slots), 2)
    def average(kwh, price):
        """The day's one price: what its half hours came to, by the kWh."""
        n = sum(s[kwh] for s in slots)
        return round(sum(s[kwh] * price(s) for s in slots) / n, 4) if n else 0.0

    def selling(s):
        return 29.0 if 16 <= int(s["start"][11:13]) < 19 else 10.6
    flux = d >= FLUX_FROM
    r = {"date": d.isoformat(), "pv_kwh": tot("pv_kwh"), "home_kwh": tot("home_kwh"),
         "grid_import_kwh": tot("import_kwh"), "grid_export_kwh": tot("export_kwh"),
         "battery_charge_kwh": tot("charge_kwh"), "battery_discharge_kwh": tot("discharge_kwh"),
         "tariff": "flux" if flux else "tracker", "rate_today_p": 24.1 if not flux else average("import_kwh", lambda s: s["import_rate_p"]),
         "import_rate_basis": "metered" if flux else "", "export_rate_p": average("export_kwh", selling) if flux else 12.0,
         "export_rate_basis": "metered" if flux else ""}
    if flux:
        r["elec_standing_p_day"] = 60.7
    if SETTLED_FROM <= d < LAST:
        bought = sum(s["import_kwh"] * s["import_rate_p"] for s in slots) / 100
        sold = sum(s["export_kwh"] * selling(s) for s in slots) / 100
        r.update(cost_settled=True, elec_unit_cost_gbp=round(bought + 0.01, 2), elec_standing_gbp=0.61,
                 export_revenue_gbp=round(sold, 2))
    return r


AXLE = [{"type": "Referred Credit", "start": "2026-06-02T12:00:00+00:00", "end": None, "pence": 2000, "kwh": None},
        {"type": "flex event", "start": "2026-06-05T17:00:00+00:00", "end": "2026-06-05T18:00:00+00:00",
         "pence": 310, "kwh": -3.1},
        {"type": "flex event", "start": "2026-10-14T16:30:00+00:00", "end": "2026-10-14T18:00:00+00:00",
         "pence": 415, "kwh": -4.15},
        {"type": "Monthly Top-up", "start": "2026-10-01T00:00:00+00:00", "end": "2026-10-31T23:59:59+00:00",
         "pence": 585, "kwh": None},
        {"type": "flex event", "start": "2026-12-03T17:00:00+00:00", "end": "2026-12-03T18:00:00+00:00",
         "pence": 327, "kwh": -3.27}]
CREDITS = [{"date": "2026-11-12", "pence": 268, "for": "2026-11-08"},
           {"date": "2026-12-09", "pence": 304, "for": "2026-12-06"}]
WAITING = ["2026-12-20"]


def house():
    """(daily records, half hours): one day in September has no solar on record."""
    daily, slots = [], []
    d = FIRST
    while d <= LAST:
        of = half_hours(d)
        if d == LEFT_OUT:
            daily.append(dict(record(d, of), pv_kwh=0.0))
        else:
            daily.append(record(d, of))
            slots += of
        d += timedelta(days=1)
    return daily, slots


def model(M, closed=None, daily=None, slots=None, compared=True, **change):
    made = house() if daily is None or slots is None else (daily, slots)
    unit, standing, sold, flux = prices(M)
    if not compared:
        unit = standing = sold = flux = M.RateTable([])
    how = {"events": AXLE, "credits": CREDITS, "waiting": WAITING, "capacity": CAPACITY, "export_limit": 4, **change}
    return M.SavingsModel(daily or made[0], made[1] if slots is None else slots, unit, standing, sold, flux,
                          tz=UTC, closed=closed, **how)


def basis(M, made, why=""):
    unit, standing, _sold, _flux = prices(M)
    if why:
        unit = standing = M.RateTable([])
    return {"why": why, "unit": unit, "standing": standing, "loss": made.loss_k, "ownStandingP": 60.7}


def status():
    """The blocks of the manager's status that today's money is made from."""
    return {"timestamp": "16:46:05", "battery": {"soc_pct": 68.0, "power_w": -2400, "capacity_kwh": CAPACITY},
            "economics": {"today": {"import_rate_p": 15.6, "export_rate_p": 28.2, "import_cost_gbp": 4.4,
                                    "export_revenue_gbp": 1.05, "no_solar_cost_gbp": 3.61, "net_today_gbp": -3.35,
                                    "solar_benefit_gbp": 1.66, "battery_change_kwh": 8.6, "battery_change_gbp": 1.4,
                                    "battery_change_rate_p": 16.3},
                          "whole_house": {"today": {"electric_standing_gbp": 0.61}}},
            "today_summary": {"pv_kwh": 2.1, "import_kwh": 28.2, "export_kwh": 3.7, "home_kwh": 15.2,
                              "battery_charge_kwh": 21.0, "battery_discharge_kwh": 9.6, "partial": False},
            "octopus_sessions": {"upcoming": [], "windows": [], "free_hour_credits": [
                {"date": "2026-12-20", "state": "awaiting", "start": "2026-12-20T13:00:00+00:00",
                 "end": "2026-12-20T14:00:00+00:00", "hours": 1, "kwh": 11.2, "expected_p": 287, "paid_p": 0,
                 "owed_p": 287, "windows": [{"start": "2026-12-20T13:00:00+00:00", "end": "2026-12-20T14:00:00+00:00"}]},
                {"date": "2026-12-06", "state": "paid", "start": "2026-12-06T13:00:00+00:00",
                 "end": "2026-12-06T14:00:00+00:00", "hours": 1, "kwh": 11.9, "expected_p": 304, "paid_p": 304,
                 "owed_p": 0}]}}


def replies(M, X):
    """Every reply as the pages get it."""
    made = model(M)
    note = {"fetched": 1766534400, "stale": False,
            "products": {"standard": "STD-1", "export": "OUT-1", "flux": "FLUX-1", "region": "A"}}
    day = TODAY.isoformat()
    whole = status()
    today = {"ok": M.money_today(whole, basis(M, made), day, UTC), "adding": M.money_today(whole, None, day, UTC)}
    today["no_prices"] = M.money_today(whole, basis(M, made, "no_prices"), day, UTC)
    late = json.loads(json.dumps(whole))
    late["today_summary"]["partial"] = True
    today["partial"] = M.money_today(late, basis(M, made), day, UTC)
    unread = json.loads(json.dumps(whole))
    unread["economics"]["today"]["battery_change_gbp"] = None
    today["no_battery_reading"] = M.money_today(unread, basis(M, made), day, UTC)
    today["failed"] = M.money_today(whole, M.FAILED, day, UTC)
    today["grid_event"] = M.money_today(whole, basis(M, made), day, UTC, event=True)
    live = {**{k: whole[k] for k in ("timestamp", "battery", "economics", "today_summary", "octopus_sessions")},
            "first_forecast": None, "money_today": today["ok"]}
    out = {"savings_report": X.build_reply(made, SETTINGS, TODAY, note),
           "savings_report_failed": {"ok": False, "state": "failed", "error": "timed out"},
           "savings_report_no_price": X.build_reply(model(M, compared=False), SETTINGS, TODAY, {}, "no_prices"),
           "money_today": today, "live": live}
    for reply in out.values():
        if "at" in reply:
            reply["at"] = 1766594765
    return out


if __name__ == "__main__":
    sys.path[:0] = [HERE]
    from conftest import load_plugin_module
    load_plugin_module()
    import savings_mixin
    import savings_model
    with open(FIXTURE, "w", encoding="utf-8") as f:
        json.dump(replies(savings_model, savings_mixin), f, indent=1)
        f.write("\n")
    print("written", FIXTURE)
