#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    make_plan_fixtures.py
# Description: Builds the Battery plan page's made-up test plans with
#              SigenEnergyManager's own forward_plan.to_dict, so their shape,
#              rounding and summary (lowestAt, fallingAtEnd, endPct, minPct)
#              are the producer's and not this repo's guess. Needs a clone of
#              SigenEnergyManager; run: python3 tools/make_plan_fixtures.py <SEM clone>
# Author:      CliveS & Claude Opus 5.5
# Date:        14-12-2026
# Version:     1.0
import json
import os
import sys
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

sem = os.path.join(sys.argv[1], "SigenEnergyManager.indigoPlugin", "Contents", "Server Plugin")
sys.path.insert(0, sem)
import forward_plan as fp  # noqa: E402

LONDON = ZoneInfo("Europe/London")
HALF = timedelta(minutes=30)


def plan(start, start_soc, steps, reserve=15.0, stopped="the published Flux rates do not reach that time"):
    """steps: (action, soc_end, pv, house, import, export, event) for each half hour."""
    slots, t, soc = [], start, start_soc
    for action, end_soc, pv, house, imp, exp, ev in steps:
        slots.append(fp.Slot(start=t, end=t + HALF, action=action, reason=f"{action} reason",
                             soc_start_pct=soc, soc_end_pct=end_soc, pv_kwh=pv, house_kwh=house,
                             import_kwh=imp, export_kwh=exp, battery_kwh=0.0, event_kwh=ev))
        t, soc = t + HALF, end_soc
    return fp.to_dict(fp.Plan(made_at=start, slots=slots, stopped=stopped, reserve_pct=reserve), LONDON)


out = {}
# A summer morning: 87% now, a dip to 81%, sun to full with spare sun sold, a sale,
# then down to 26% and still falling when the plan ends.
s = [("self", 85.0, 0.1, 0.5, 0, 0, 0), ("self", 83.0, 0.1, 0.5, 0, 0, 0), ("self", 81.0, 0.3, 0.5, 0, 0, 0)]
s += [("self", min(100.0, 81 + 3 * i), 1.6, 0.4, 0, 0, 0) for i in range(1, 8)]
s += [("self", 100.0, 2.0, 0.4, 0, 1.4, 0) for _ in range(6)]
s += [("sell", 100.0 - 12 * i, 0.4, 0.4, 0, 4.0, 0) for i in range(1, 6)]
s += [("self", max(26.0, 40.0 - 2 * i), 0, 0.5, 0, 0, 0) for i in range(1, 8)]
out["summer"] = plan(datetime(2026, 6, 14, 6, 0, tzinfo=timezone.utc), 87.0, s)
# A winter evening: a grid event inside a 'house' run, then a charge and a hold after midnight.
s = [("house", 64.0 - 5 * i, 0, 0.6, 0, 2.0 if i < 4 else 0, 2.0 if i < 4 else 0) for i in range(1, 8)]
s += [("self", 29.0 - i, 0, 0.5, 0, 0, 0) for i in range(1, 7)]
s += [("charge", 23.0 + 11 * i, 0, 0.4, 6.5, 0, 0) for i in range(1, 7)]
s += [("hold", 89.0, 0, 0.4, 0.4, 0, 0) for _ in range(2)]
out["night"] = plan(datetime(2026, 12, 14, 19, 0, tzinfo=timezone.utc), 64.0, s)
# Full all day.
out["full"] = plan(datetime(2026, 6, 20, 8, 0, tzinfo=timezone.utc), 100.0,
                   [("self", 100.0, 1.5, 0.4, 0, 1.1, 0)] * 16)
json.dump(out, open(os.path.join(os.path.dirname(__file__), "..", "tests", "fixtures", "forward_plan_made.json"), "w"),
          indent=1, sort_keys=True)
for k, v in out.items():
    print(k, v["headline"])
    print("   ", {x: v["summary"][x] for x in ("lowestPct", "lowestAt", "fallingAtEnd", "endPct", "minPct", "fullAt", "fullNow")})
