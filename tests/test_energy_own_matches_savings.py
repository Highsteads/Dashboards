#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_energy_own_matches_savings.py
# Description: "How much of it was its own sun" is worked out twice: by Savings
#              for whole periods (savings_model.py, in the plugin) and by Energy
#              for today and the last hours (ownPool in energy-view.js, in the
#              browser). This gives both the same made-up weeks and holds them to
#              the same answer, so that neither can move without the other.
#
#              Savings also takes the inverter's own losses off what the house
#              used, and off its sun in the same measure. Energy does not, because
#              the losses are measured from weeks of half hours: the last test
#              says how far apart that may set the two.
# Author:      CliveS & Claude Opus 5.6
# Date:        24-12-2026
# Version:     1.0

import json
import os
import random
import shutil
import subprocess
from datetime import datetime, timedelta, timezone

import pytest
from conftest import load_plugin_module

HERE  = os.path.dirname(os.path.abspath(__file__))
HOUSE = os.path.join(HERE, "lib", "energy-house.mjs")
NODE  = shutil.which("node")
RUN   = """
import { load } from %s;
let text = ""; for await (const part of process.stdin) text += part;
const { EnergyView } = load(Date.now());
process.stdout.write(JSON.stringify(JSON.parse(text).map(x => EnergyView.ownPool(x.slots, x.capacity, s => s.start.slice(0, 10) === x.day))));
"""


def savings():
    load_plugin_module()                    # puts Server Plugin on sys.path
    import savings_model
    return savings_model


def week(seed, sun, fill, sell, days=4, losses=0.0):
    """Half hours of a house with 12 kWh of battery that keep to the sums: what
    comes in goes to the house, the battery or the grid. `fill` is what is bought
    for the battery at night, `sell` what it sells from 4pm, `losses` the share
    of both that the inverter eats and the house's figure holds."""
    rng, out, first = random.Random(seed), [], datetime(2026, 12, 7)
    held = 12 * rng.random()
    for i in range(48 * days):
        at, hour = first + timedelta(minutes=30 * i), (i % 48) / 2
        pv   = round(sun * max(0.0, 1 - abs(hour - 12.5) / 4) * rng.random() * 2, 3)
        home = round(0.1 + 0.4 * rng.random() + (0.8 if 17 <= hour < 19 else 0), 3)
        want = fill if 2 <= hour < 5 else 0.0
        put  = min(want, 12 - held)
        sold = min(sell, max(held - 2, 0)) if 16 <= hour < 19 else 0.0
        lost = round(losses * (put + sold), 3)
        spare = pv - home - lost
        store = min(max(spare, 0), 12 - held - put)
        give  = 0.0 if put else min(max(-spare, 0), max(held - sold - 1.5, 0))
        after = held + put + store - give - sold
        flow  = pv + (-(put + store) + give + sold) - home - lost            # what is left for the grid
        out.append({"start": at.isoformat(), "end": (at + timedelta(minutes=30)).isoformat(),
                    "t": (at + timedelta(minutes=30)).isoformat(),
                    "pv_kwh": pv, "home_kwh": round(home + lost, 3),
                    "import_kwh": round(max(-flow, 0), 6), "export_kwh": round(max(flow, 0), 6),
                    "soc_start": round(held / 12 * 100, 2), "soc_end": round(after / 12 * 100, 2),
                    "charge_kwh": round(put + store, 6), "discharge_kwh": round(give + sold, 6)})
        held = after
    return out


def by_savings(slots, day, loss):
    """(kWh used, least own sun, most own sun) on `day`, counted as Savings counts."""
    M = savings()
    flat = lambda p: M.RateTable([(0, None, p)])
    seen = []
    for mix in (0.0, 1.0):
        model = M.SavingsModel([], [], flat(20.0), flat(50.0), flat(10.0), tz=timezone.utc, capacity=12.0)
        model.loss_k, pool = loss, None
        for d in sorted({s["start"][:10] for s in slots}):
            got, pool = model._day_from_slots(d, {}, [s for s in slots if s["start"][:10] == d], pool, mix)
            if d == day:
                seen.append((got["home"], got["home_solar"]))
    return seen[0][0], min(seen[0][1], seen[1][1]), max(seen[0][1], seen[1][1])


def by_energy(cases):
    ran = subprocess.run([NODE, "--input-type=module", "-e", RUN % json.dumps("file://" + HOUSE)],
                         input=json.dumps(cases), capture_output=True, text=True, encoding="utf-8", timeout=50)
    assert ran.returncode == 0, ran.stderr[-1500:]
    return [(x["house"], x["low"], x["high"]) for x in json.loads(ran.stdout)]


HOUSES = [(seed, sun, fill, sell)
          for seed, (sun, fill, sell) in enumerate([(0.0, 1.5, 0.0), (0.2, 1.8, 0.0), (0.4, 1.8, 1.2),
                                                    (1.2, 0.0, 0.0), (1.2, 0.9, 1.5), (2.5, 0.0, 1.0),
                                                    (2.5, 1.5, 2.0), (5.0, 0.0, 0.0)])]


@pytest.mark.skipif(NODE is None, reason="node is not installed")
def test_the_two_give_one_answer():
    weeks = [week(*h) for h in HOUSES]
    days  = ["2026-12-07", "2026-12-08", "2026-12-10"]                       # the first of all, the next, and one long after
    cases = [{"slots": w, "capacity": 12.0, "day": d} for w in weeks for d in days]
    for case, got in zip(cases, by_energy(cases)):
        assert got == pytest.approx(by_savings(case["slots"], case["day"], None), abs=1e-6)


@pytest.mark.skipif(NODE is None, reason="node is not installed")
def test_the_made_up_weeks_can_tell_a_wrong_answer():
    """Between them they hold a day with sun in the battery, a day with none, and
    one on which most of what the battery gave had been bought."""
    share = lambda w, d: (lambda got: got[1] / got[0])(by_savings(w, d, None))
    seen  = [share(week(*h), "2026-12-10") for h in HOUSES]
    assert min(seen) < 0.01 and max(seen) > 0.8 and any(0.2 < s < 0.7 for s in seen)


@pytest.mark.skipif(NODE is None, reason="node is not installed")
def test_the_losses_move_it_by_two_points_at_most():
    weeks = [week(*h, losses=0.06) for h in HOUSES]
    cases = [{"slots": w, "capacity": 12.0, "day": "2026-12-10"} for w in weeks]
    for case, (used, low, _) in zip(cases, by_energy(cases)):
        there = by_savings(case["slots"], case["day"], 0.06)
        assert abs(low / used - there[1] / there[0]) < 0.02
