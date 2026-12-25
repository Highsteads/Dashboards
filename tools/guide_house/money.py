#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    money.py
# Description: The money of the made-up house of the guide's pictures: its days
#              and half hours (energy.mjs, on stdin) through the plugin's own
#              savings model, so that a picture of Money says what the plugin
#              would have said. It writes one JSON reply to stdout. The prices
#              are made up, and nothing here reads a real house.
# Author:      CliveS & Claude Opus 5.6
# Date:        25-12-2026
# Version:     1.0

import json
import os
import sys
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
sys.path.insert(0, os.path.join(ROOT, "tests"))
from conftest import load_plugin_module  # noqa: E402

load_plugin_module()
import savings_mixin  # noqa: E402
import savings_model  # noqa: E402

UNIT_P, STANDING_P, EXPORT_P = 27.0, 60.0, 12.0      # the standard tariff, made up


def flux_prices(tiers, first, last, zone):
    """What a unit sold fetched, hour by hour of the house's clock."""
    out, day = [], first
    while day <= last:
        for tier in tiers:
            for window in tier["windows"]:
                start = datetime.fromisoformat(f"{day}T{window['start']}").replace(tzinfo=zone)
                end = datetime.fromisoformat(f"{day}T{window['end']}").replace(tzinfo=zone)
                if window["end"] <= window["start"]:
                    end = (datetime.fromisoformat(f"{day}T{window['end']}") + timedelta(days=1)).replace(tzinfo=zone)
                out.append((start.timestamp(), end.timestamp(), tier["p"]))
        day += timedelta(days=1)
    return out


def main():
    asked = json.load(sys.stdin)
    zone, today = ZoneInfo(asked["zone"]), date.fromisoformat(asked["today"])
    table = savings_model.RateTable
    unit, standing = table([(0, None, UNIT_P)]), table([(0, None, STANDING_P)])
    first = date.fromisoformat(asked["daily"][0]["date"]) - timedelta(days=1)
    sold = table(flux_prices(asked["exportTiers"], first, today, zone))
    made = savings_model.SavingsModel(
        asked["daily"], asked["slots"], unit, standing, table([(0, None, EXPORT_P)]), sold, tz=zone,
        events=asked["events"], credits=asked["credits"], waiting=asked["waiting"], capacity=asked["capacity"],
        export_limit=asked["settings"]["exportLimitKw"])
    note = {"fetched": asked["fetched"], "stale": False,
            "products": {"standard": "MADE-UP", "export": "MADE-UP", "flux": "MADE-UP", "region": "A"}}
    basis = {"why": "", "unit": unit, "standing": standing, "loss": made.loss_k, "ownStandingP": STANDING_P}
    json.dump({"report": savings_mixin.build_reply(made, asked["settings"], today, note),
               "money_today": savings_model.money_today(asked["status"], basis, asked["today"], zone)}, sys.stdout)


if __name__ == "__main__":
    main()
