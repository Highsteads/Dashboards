#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_audit_foldins_2026_12_16.py
# Description: Regression tests for the server-side audit fold-ins of 3.106.1:
#              the Synology sign-out uses the plugin's own connection rule,
#              is skipped when the Synology was just down and never holds
#              shutdown longer than about 2 s, the address lookup included;
#              and the floor plan read leaves out a stray key and draws the
#              rest, while a save still refuses it. Addresses and the plan are
#              made up.
# Author:      CliveS & Claude Opus 5.5
# Date:        16-12-2026
# Version:     1.0

import copy
import json
import threading
import time
from unittest.mock import MagicMock

from conftest import bare_plugin
from test_floor_plan import PLAN, Action as PlanAction, _post, _settings_plugin
from test_recordings import NAS, Action, FakeNAS, make_plugin, reply

import dash_common  # noqa: E402
import recordings_mixin as rm  # noqa: E402


# -- 4: the sign-out ---------------------------------------------------------
def _signed_in(monkeypatch, nas):
    p = make_plugin(monkeypatch, nas)
    reply(p.handleRecordings(Action({})))
    assert p._ss_sid == "sid1"
    return p


def _logouts(nas):
    return [q for q, _ in nas.calls if q.get("method") == "logout"]


def test_the_sign_out_uses_the_plugins_own_context(monkeypatch):
    nas = FakeNAS()
    p = _signed_in(monkeypatch, nas)
    marker = object()
    seen = []
    p._ss_context = lambda url=None: (seen.append(url), marker)[1]
    got = []
    real = rm.urllib.request.urlopen

    def spy(req, context=None, timeout=None):
        got.append(context)
        return real(req, context=context, timeout=timeout)
    monkeypatch.setattr(rm.urllib.request, "urlopen", spy)
    p._ss_logout()
    assert seen == [NAS] and got == [marker] and _logouts(nas)


def test_the_sign_out_is_skipped_when_the_synology_was_just_down(monkeypatch):
    nas = FakeNAS()
    p = _signed_in(monkeypatch, nas)
    p._ss_down_at = time.time() - 5
    p._ss_logout()
    assert not _logouts(nas) and p._ss_sid is None
    # once the back-off has passed, a sign-out is sent again
    p._ss_sid, p._ss_down_at = "sid1", time.time() - rm.SS_DOWN_BACKOFF - 1
    p._ss_logout()
    assert len(_logouts(nas)) == 1


def test_the_sign_out_never_holds_shutdown_past_two_seconds(monkeypatch):
    # A slow address lookup is not covered by urlopen's own timeout: here the
    # whole call hangs, as a lookup that never answers would.
    nas = FakeNAS()
    p = _signed_in(monkeypatch, nas)
    gate = threading.Event()

    def hang(req, context=None, timeout=None):
        gate.wait(10)
        raise OSError("no answer")
    monkeypatch.setattr(rm.urllib.request, "urlopen", hang)
    try:
        t0 = time.monotonic()
        p._ss_logout()
        took = time.monotonic() - t0
    finally:
        gate.set()
    assert took < rm.SS_LOGOUT_TIMEOUT_S + 0.5, took


# -- 5: the floor plan read --------------------------------------------------
def test_a_stray_key_is_left_out_on_read_and_the_rest_drawn():
    plan = copy.deepcopy(PLAN)
    plan["opening"] = []                       # a typing slip for openings
    plan["rooms"][0]["sise"] = "3m"
    clean, _ = dash_common.clean_floor_plan(PLAN)
    p = bare_plugin()
    p.logger = MagicMock()
    p.cfg_store = {"floorPlan": plan}
    r = p.handleFloorPlan(PlanAction({}))
    body = json.loads(r["content"])
    assert r["status"] == 200 and body["plan"] == clean and "error" not in body
    assert p.logger.warning.call_count == 1
    words = p.logger.warning.call_args[0][0]
    assert "floorPlan.opening" in words and "floorPlan.rooms[0].sise" in words
    p.handleFloorPlan(PlanAction({}))
    assert p.logger.warning.call_count == 1, "logged once, not on every read"


def test_a_save_still_refuses_a_stray_key():
    plan = copy.deepcopy(PLAN)
    plan["opening"] = []
    out, err = dash_common.clean_floor_plan(plan)
    assert out is None and err.startswith("floorPlan.opening is not one of")
    p, saved = _settings_plugin()
    status, body = _post(p, {"floorPlan": plan})
    assert status != 200 or body.get("ok") is False, body
    assert not saved
