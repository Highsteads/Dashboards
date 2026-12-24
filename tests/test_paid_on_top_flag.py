#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_paid_on_top_flag.py
# Description: Whether the page Paid on top is offered at all: config.js says
#              no only where Octopus and Axle have had nothing for this house
#              for hours. SigenEnergyManager has none of Octopus's part for a
#              while after its own restart, which is no reason to take a page
#              out of the menu.
# Author:      CliveS & Claude Opus 5.6
# Date:        24-12-2026
# Version:     1.1

import json
import sys
from pathlib import Path

import pytest
from conftest import SP, bare_plugin, load_plugin_module

if SP not in sys.path:
    sys.path.insert(0, SP)
load_plugin_module()
import energy_feed as ef  # noqa: E402

NOTHING = {"octopus_sessions": {"windows": [], "upcoming": [], "history": [], "free_hour_credits": [], "token_balance": None, "points_balance": None, "next_start": None},
           "vpp": {"state": "idle", "active": False, "next_event": None, "api_status": "OK",
                   "earnings": {"lifetime_gbp": None, "available_gbp": None, "events_gbp": 0.0, "events_pending": 0}}}


def having(part, **more):
    return {**NOTHING, part: {**NOTHING[part], **more}}


@pytest.mark.parametrize("status,there", [
    (NOTHING, False), ({}, False), (None, False), ({"octopus_sessions": None, "vpp": None}, False), ({"vpp": {"earnings": None}}, False),
    (having("octopus_sessions", history=[{"id": 1}]), True),
    (having("octopus_sessions", windows=[{"id": 1}]), True),
    (having("octopus_sessions", free_hour_credits=[{"state": "owed"}]), True),
    (having("octopus_sessions", token_balance=0), True),      # an account that has joined, with none left
    (having("octopus_sessions", points_balance=0), True),
    (having("vpp", next_event={"start_utc": "2026-12-22T17:00:00+00:00"}), True),
    (having("vpp", earnings={"lifetime_gbp": 0.0}), True),
    (having("vpp", earnings={"lifetime_gbp": None, "events_pending": 1}), True),
])
def test_what_there_is(status, there):
    assert ef.paid_on_top(status) is there


CASES = json.loads((Path(__file__).parent / "fixtures" / "paid_on_top_cases.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("case", CASES)
def test_the_pages_go_by_the_same_rule(case):
    """test_flow_popups.mjs asks the pages' paidFrom() the same."""
    assert ef.paid_on_top(case) is case["there"]


@pytest.fixture
def plug(monkeypatch):
    p = bare_plugin()
    p.now = 1_000_000.0
    monkeypatch.setattr(ef.time, "time", lambda: p.now)
    return p


def test_it_is_there_until_nothing_has_been_heard_for_hours(plug):
    assert plug._paid_on_top_here() is True, "nothing read yet"
    plug._note_paid_on_top(NOTHING)
    assert plug._paid_on_top_here() is True, "one status without it is no proof"
    plug.now += ef.PAID_NONE - 1
    plug._note_paid_on_top(NOTHING)
    assert plug._paid_on_top_here() is True
    plug.now += 1
    plug._note_paid_on_top(NOTHING)
    assert plug._paid_on_top_here() is False
    plug._note_paid_on_top(having("vpp", earnings={"lifetime_gbp": 5.0}))
    assert plug._paid_on_top_here() is True, "the first event brings it at once"


def test_hours_without_a_status_are_no_proof(plug):
    """Both plugins restart, the first status comes before Octopus was read, and then the manager is silent."""
    plug._note_paid_on_top(NOTHING)
    plug.now += 10 * ef.PAID_NONE
    assert plug._paid_on_top_here() is True


def test_a_house_that_has_had_something_keeps_the_page(plug):
    plug._note_paid_on_top(having("octopus_sessions", token_balance=3))
    plug._note_paid_on_top(NOTHING)
    plug.now += 10 * ef.PAID_NONE
    plug._note_paid_on_top(NOTHING)
    assert plug._paid_on_top_here() is True, "a restart of the manager empties its status for an hour or more"


def test_each_status_that_is_read_is_looked_at_and_config_js_is_told(plug, tmp_path, monkeypatch):
    plug._open_since_path = lambda: str(tmp_path / "open_since.json")
    plug._sigen_fetch = lambda url: json.dumps(NOTHING)
    plug._energy_status()
    assert plug._feature_flags()["paidOnTop"] is True
    plug.now += ef.PAID_NONE
    assert plug._feature_flags()["paidOnTop"] is True, "nothing was read in those hours"
    plug._energy_status()
    assert plug._feature_flags()["paidOnTop"] is False
