#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_energy_feed_both_sides.py
# Description: The plugin's half of the live figures (energy_feed.py) and the
#              page's half (energy-feed.js) at work together, as they are in a
#              house: the page asks for what has changed since the stamp it holds,
#              and must hold what the plugin holds after every answer. The two are
#              written in two languages and each has tests of its own, which could
#              all pass while the two had drifted apart (F-045).
# Author:      CliveS & Claude Opus 5.6
# Date:        24-12-2026
# Version:     1.0

import json
import os
import random
import shutil
import subprocess
import time

import pytest
import test_energy_feed as house

HERE  = os.path.dirname(os.path.abspath(__file__))
PAGE  = os.path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages", "energy-feed.js")
NODE  = shutil.which("node")
ef    = house.ef

# The page: 120 readings that move, and the plugin starts again half way. It
# writes each ask as a line, and reads the answer as a line.
RUN = """
import { createRequire } from "node:module"; import readline from "node:readline"; import assert from "node:assert/strict";
const { open } = createRequire(import.meta.url)(%s);
const lines = readline.createInterface({ input: process.stdin })[Symbol.asyncIterator]();
const say = async m => { process.stdout.write(JSON.stringify(m) + "\\n"); return JSON.parse((await lines.next()).value); };
const seen = {}, came = r => (r.same ? "same" : r.z ? "packed" : r.whole ? "whole" : r.gone ? "gone" : "changes");
const feed = open({ message: async (name, body) => { assert.equal(name, "sigenApi"); const r = await say({ ask: body }); seen[came(r)] = (seen[came(r)] || 0) + 1; return r; } });
const sorted = o => (Array.isArray(o) ? o.map(sorted) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sorted(v)])) : o);
let n = 7; const chance = () => (n = (n * 16807) %% 2147483647) / 2147483647;
for (let i = 0; i < 120; i++) {
  await say({ move: true, restart: i === 60 });
  for (const [call, part] of [["live", "live"], ["economics", "economics"], ["sessions", "octopus_sessions"]]) {
    if (chance() > 0.6) continue;                       // a page does not ask for each of them every time
    const got = await feed[call](), want = await say({ want: part });
    assert.deepStrictEqual(sorted(got.data), sorted(want.data), part + " at reading " + i);
    assert.deepStrictEqual(got.without || null, want.without, part + " without, at reading " + i);
  }
}
const half = await feed.history(24, ["pv_kwh"]), days = await feed.daily(["pv_kwh"], [[0, 6]]), plan = await feed.get("plan");
await say({ done: { seen, slots: half.data.slots, missing: half.missing, again: (await feed.history(24, ["pv_kwh"])).same, days: days.data.records.length, first: days.first,
  lists: [half.missing, days.missing, days.partly].every(Array.isArray), plan: plan.data.madeAt, planAgain: (await feed.get("plan")).same } });
process.exit(0);
"""


def answer(copy, body, now):
    """What the plugin sends for one ask, whichever path it is for."""
    ask = ef.read_ask(body["path"], body)
    if body["path"] == "status":
        return json.loads(copy.answer(ask))
    reply = {"history": house.HISTORY, "daily": house.DAILY, "plan": {"madeAt": "2026-06-10T09:00:00Z"}}[body["path"]]
    return json.loads(ef.cut(body["path"], reply, ask, now).answer(ask))


@pytest.mark.skipif(not NODE, reason="needs node")
def test_the_page_holds_what_the_plugin_holds():
    rng, feed, now = random.Random(11), ef.StatusFeed(), time.time()
    status = {**house.STATUS, "a_long_one": "y" * 9000}     # so that a whole answer is packed
    copy, done = feed.take(status, None), None
    page = subprocess.Popen([NODE, "--input-type=module", "-e", RUN % json.dumps(os.path.abspath(PAGE))],
                            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8")
    try:
        for line in page.stdout:
            said, out = json.loads(line), {}
            if said.get("move"):
                if said.get("restart"):
                    feed = ef.StatusFeed()
                status = house._some_status(rng, status)
                copy = feed.take(json.loads(json.dumps(status)), None)
            elif "want" in said:
                blocks = ef.cut_status(status, None)[said["want"]]
                out = {"data": blocks, "without": None if blocks else [said["want"]]}
            elif "ask" in said:
                out = answer(copy, said["ask"], now)
            else:
                done = said["done"]
            page.stdin.write(json.dumps(out) + "\n")
            page.stdin.flush()
    except BrokenPipeError:
        pass                                    # the page stopped: its own words are below
    finally:
        page.stdin.close()
        wrong = page.stderr.read()
        page.wait(timeout=20)
    assert page.returncode == 0 and done, wrong[-1500:]
    # Every kind of answer was among them, or this has tried less than it says.
    assert set(done["seen"]) == {"same", "whole", "packed", "gone", "changes"}, done["seen"]
    assert done["lists"] and done["again"] is True and done["days"] == 7
    assert [s["pv_kwh"] for s in done["slots"]] == [0.5]
    assert done["plan"] == "2026-06-10T09:00:00Z" and done["planAgain"] is True
