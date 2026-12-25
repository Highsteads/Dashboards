#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_alert_level_rules.py
# Description: The 3.78.0 alert rules (competitor review wave 3): a number
#              above or below a limit, a condition held for some minutes,
#              hours a rule keeps to, and a Pushover priority and sound per
#              rule. Covers the pure parts (reading a number, the rule key,
#              the hours, the wording, the save checks), the engine on the
#              callback and worker paths (one alert per episode, an unknown
#              reading neither fires nor ends anything, a wait that runs out,
#              an alert kept back by its hours and sent when they begin), the
#              record that survives a restart, and what reaches Pushover,
#              email, the page and the assistant's list_alerts.
# Author:      CliveS & Claude Opus 5.5
# Date:        10-12-2026
# Version:     1.1 (the independent review's cases: the cooldown, a stop
#              mid-delivery, a callback racing the seed and the tick)

import json
import os
from datetime import datetime

import pytest

from conftest import alert_plugin, load_plugin_module

load_plugin_module()
import alerts_mixin as am  # noqa: E402

DEFAULT = ["pushover", "browser"]


class Dev:
    def __init__(self, dev_id=5, on=False, ui="", states=None, error="", enabled=True,
                 name="Garage Freezer"):
        self.id, self.onState, self.displayStateValUi = dev_id, on, ui
        self.states = dict(states or {})
        self.errorState, self.enabled, self.name, self.pluginId = error, enabled, name, ""


class Var:
    def __init__(self, var_id=9, value="0", name="Rain_mm"):
        self.id, self.value, self.name = var_id, value, name


def _above(**kw):
    r = {"kind": "device", "id": 5, "cond": "above", "name": "Garage Freezer",
         "state": "temperature", "limit": -12, "enabled": True, "channels": ["pushover"]}
    r.update(kw)
    return r


def _at(h, m=0, day=10):
    return datetime(2026, 12, day, h, m).timestamp()


def _wired(monkeypatch, tmp_path, rules, **kw):
    p, ctx = alert_plugin(monkeypatch, tmp_path, rules=rules, **kw)
    p._dev_changes = {}
    p._stamp_note_change = lambda: None
    ctx.jobs = []
    p._alert_enqueue = lambda st, job: ctx.jobs.append(job)
    p._alert_reindex()
    import sys
    ctx.devices = sys.modules["indigo"].devices
    return p, ctx


def _fired(ctx):
    return [j[1] for j in ctx.jobs if j[0] == "fire"]


def _all_firings(p):
    return list(p._alerts()["firings"])


# ── reading a number ─────────────────────────────────────────────────────
@pytest.mark.parametrize("raw,want", [
    (21, 21.0), (-12.5, -12.5), ("21.5", 21.5), (" -3 ", -3.0), ("1e3", 1000.0),
    (True, None), (False, None), ("", None), ("abc", None), ("21.5 C", None),
    (float("nan"), None), (float("inf"), None), ("nan", None), ("inf", None),
    (10 ** 400, None), (None, None), ([1], None),
])
def test_number_of(raw, want):
    assert am.number_of(raw) == want


def test_an_unknown_reading_never_satisfies_a_comparison():
    rule = _above()
    assert am.read_level(rule, Dev(states={"temperature": -5})) == (True, -5.0)
    assert am.read_level(rule, Dev(states={"temperature": -18})) == (False, -18.0)
    # in error: it holds its last value, which is not a present reading
    assert am.read_level(rule, Dev(states={"temperature": -5}, error="timeout")) == (None, None)
    assert am.read_level(rule, Dev(states={})) == (None, None)
    assert am.read_level(rule, Dev(states={"temperature": "offline"})) == (None, None)
    assert am.read_level(rule, Dev(states={"temperature": True})) == (None, None)
    assert am.read_level(rule, Dev(states={"temperature": -5}, enabled=False)) == (None, None)
    assert am.read_level(rule, None) == (None, None)
    # exactly at the limit is neither above nor below it
    assert am.read_level(rule, Dev(states={"temperature": -12}))[0] is False
    assert am.read_level(_above(cond="below"), Dev(states={"temperature": -12}))[0] is False


def test_variables_and_on_off_levels():
    rule = {"kind": "variable", "id": 9, "cond": "below", "limit": 5}
    assert am.read_level(rule, Var(value="3")) == (True, 3.0)
    assert am.read_level(rule, Var(value="")) == (None, None)
    on = {"kind": "device", "id": 5, "cond": "on", "hold": 10}
    assert am.read_level(on, Dev(on=True))[0] is True
    assert am.read_level(dict(on, cond="off"), Dev(on=True))[0] is False
    assert am.read_level(on, Dev(on=True, error="no ack"))[0] is None


# ── which rules the level engine takes ───────────────────────────────────
def test_only_new_style_rules_are_level_rules():
    assert am.is_level_rule(_above())
    assert am.is_level_rule({"cond": "on", "hold": 5})
    assert am.is_level_rule({"cond": "off", "hours": {"mode": "only", "from": "22:00", "to": "07:00"}})
    assert not am.is_level_rule({"cond": "on"})
    assert not am.is_level_rule({"cond": "change", "hours": {"mode": "only", "from": "22:00", "to": "07:00"}})


# ── the rule key ─────────────────────────────────────────────────────────
def test_rule_key_is_unchanged_for_an_old_rule_and_grows_for_new_settings():
    assert am.rule_key({"kind": "device", "id": 12, "cond": "on"}) == "device:12:on"
    assert am.rule_key(_above()) == "device:5:above:temperature:-12"
    assert am.rule_key(_above(limit=-12.0)) == am.rule_key(_above(limit=-12))
    assert am.rule_key(_above(limit=1.001)) != am.rule_key(_above(limit=1.004))
    assert am.rule_key({"kind": "device", "id": 5, "cond": "on", "hold": 10}) == "device:5:on:for10"
    assert am.rule_key({"kind": "device", "id": 5, "cond": "on",
                        "hours": {"mode": "only", "from": "22:00", "to": "07:00"}}) \
        == "device:5:on:only:22:00-07:00"


# ── hours ────────────────────────────────────────────────────────────────
@pytest.mark.parametrize("hours,h,m,want", [
    (None, 3, 0, True),
    ({"mode": "only", "from": "22:00", "to": "07:00"}, 23, 0, True),
    ({"mode": "only", "from": "22:00", "to": "07:00"}, 3, 0, True),
    ({"mode": "only", "from": "22:00", "to": "07:00"}, 22, 0, True),    # start minute is in
    ({"mode": "only", "from": "22:00", "to": "07:00"}, 7, 0, False),    # end minute is out
    ({"mode": "only", "from": "22:00", "to": "07:00"}, 12, 0, False),
    ({"mode": "only", "from": "09:00", "to": "17:30"}, 17, 29, True),
    ({"mode": "only", "from": "09:00", "to": "17:30"}, 17, 30, False),
    ({"mode": "not", "from": "23:00", "to": "06:30"}, 2, 0, False),
    ({"mode": "not", "from": "23:00", "to": "06:30"}, 6, 30, True),
])
def test_in_hours(hours, h, m, want):
    assert am.in_hours(hours, datetime(2026, 12, 10, h, m)) is want


# ── wording ──────────────────────────────────────────────────────────────
def test_numbers_minutes_and_clock_as_a_person_says_them():
    assert [am.number_words(v) for v in (21.0, -12.345, -0.001, 0.5, 1000)] == \
        ["21", "-12.35", "0", "0.5", "1000"]
    assert [am.minutes_words(m) for m in (1, 10, 60, 61, 150)] == \
        ["1 minute", "10 minutes", "1 hour", "1 hour and 1 minute", "2 hours and 30 minutes"]
    assert [am.clock_words(t) for t in ("22:00", "06:30", "00:00", "12:00", "12:05", "bad")] == \
        ["10pm", "6:30am", "midnight", "noon", "12:05pm", "bad"]
    assert am.hours_words({"mode": "only", "from": "22:00", "to": "07:00"}) == \
        "only between 10pm and 7am"


def test_level_texts():
    assert am.level_text(_above(own=False), -5.2) == "Garage Freezer temperature went above -12 and is now -5.2"
    assert am.level_text(_above(own=False, hold=10), -5.2) == \
        "Garage Freezer temperature has been above -12 for 10 minutes and is now -5.2"
    assert am.level_text(_above(name="The freezer is warm", own=True, hold=10), -5) == \
        "The freezer is warm: temperature now -5, for 10 minutes"
    door = {"kind": "device", "id": 7, "cond": "on", "name": "Garage Door", "hold": 10, "own": False}
    assert am.level_text(door, None) == "Garage Door has been on for 10 minutes"
    assert am.level_text(dict(door, hold=0), None) == "Garage Door turned on"
    since = _at(21, 40)
    assert am.level_text(door, None, since=since) == \
        "Garage Door has been on for 10 minutes (since 9:40pm)"
    for text in (am.level_text(_above(), -5.2), am.level_text(door, None, since=since)):
        assert text.isascii() and "|" not in text and "=" not in text


# ── saving ───────────────────────────────────────────────────────────────
@pytest.mark.parametrize("bad,needle", [
    (_above(limit=None), "limit must be a number"),
    (_above(limit="-12"), "limit must be a number"),
    (_above(limit=True), "limit must be a number"),
    (_above(limit=float("nan")), "limit must be a number"),
    (_above(limit=2e9), "limit must be a number"),
    (_above(state=None), "which of the device's readings"),
    (_above(state="temp erature"), "which of the device's readings"),
    (_above(hold=-1), "'for' must be"),
    (_above(hold=1441), "'for' must be"),
    (_above(hold=2.5), "'for' must be"),
    (_above(hold=True), "'for' must be"),
    ({"kind": "device", "id": 5, "cond": "change", "name": "x", "hold": 5}, "not 'changes'"),
    (_above(hours={"mode": "sometimes", "from": "22:00", "to": "07:00"}), "only between or not between"),
    (_above(hours={"mode": "only", "from": "25:00", "to": "07:00"}), "HH:MM"),
    (_above(hours={"mode": "only", "from": "7:00", "to": "08:00"}), "HH:MM"),
    (_above(hours={"mode": "only", "from": "07:00", "to": "07:00"}), "different times"),
    (_above(hours="nights"), "only between or not between"),
    (_above(priority=2), "priority must be"),
    (_above(priority="1"), "priority must be"),
    (_above(priority=True), "priority must be"),
    (_above(sound="klaxon"), "not a Pushover sound"),
])
def test_bad_new_settings_are_refused_with_a_reason(bad, needle):
    clean, errors = am.validate_rules([bad], DEFAULT)
    assert errors and needle in errors[0], errors


def test_a_good_level_rule_is_stored_with_only_what_it_uses():
    clean, errors = am.validate_rules([_above(hold=10, priority=1, sound="siren",
                                              hours={"mode": "only", "from": "22:00", "to": "07:00"},
                                              junk="dropped")], DEFAULT)
    assert not errors
    assert clean == [{"kind": "device", "id": 5, "cond": "above", "name": "Garage Freezer",
                      "enabled": True, "channels": ["pushover"], "limit": -12,
                      "state": "temperature", "hold": 10, "priority": 1, "sound": "siren",
                      "hours": {"mode": "only", "from": "22:00", "to": "07:00"}}]


def test_defaults_are_left_out_so_an_old_rule_is_stored_exactly_as_before():
    old = {"kind": "device", "id": 5, "cond": "on", "name": "Hall", "enabled": True,
           "channels": ["pushover"]}
    clean, errors = am.validate_rules([dict(old, hold=0, priority=0, sound="vibrate", hours=None,
                                            state="ignored", limit=3)], DEFAULT)
    assert not errors and clean == [old]
    # a variable has no state to name
    clean, _ = am.validate_rules([{"kind": "variable", "id": 9, "cond": "above", "name": "Rain",
                                   "limit": 5, "state": "x"}], DEFAULT)
    assert "state" not in clean[0] and clean[0]["limit"] == 5


def test_two_limits_on_one_freezer_are_two_rules_but_the_same_one_twice_is_not():
    clean, errors = am.validate_rules([_above(), _above(limit=-5)], DEFAULT)
    assert not errors and len(clean) == 2
    _, errors = am.validate_rules([_above(), _above(name="again")], DEFAULT)
    assert errors == ["rule 2 repeats rule 1 (same device and condition, limit, wait and hours)"]
    clean, errors = am.validate_rules([{"kind": "device", "id": 5, "cond": "on", "name": "Door"},
                                       {"kind": "device", "id": 5, "cond": "on", "name": "Door",
                                        "hold": 10}], DEFAULT)
    assert not errors and len(clean) == 2


def test_own_is_settled_for_limit_rules_too():
    out = am.settle_own([_above(name="The freezer is warm")], [], lambda _id: "Garage Freezer")
    assert out[0]["own"] is True
    out = am.settle_own([_above()], [], lambda _id: "Garage Freezer")
    assert out[0]["own"] is False


# ── the engine ───────────────────────────────────────────────────────────
def _seen(p, rule, was, now, t):
    st = p._alerts()
    p._alert_level_seen(st, rule, am.read_level(rule, was)[0], am.read_level(rule, now),
                        getattr(now, "name", None), t)


def test_one_alert_per_episode_and_an_unknown_blip_changes_nothing(monkeypatch, tmp_path):
    rule = _above(own=False)
    p, ctx = _wired(monkeypatch, tmp_path, [rule])
    cold, warm = Dev(states={"temperature": -18}), Dev(states={"temperature": -5})
    lost = Dev(states={"temperature": -5}, error="timeout")
    _seen(p, rule, cold, warm, 1000.0)
    assert [f["text"] for f in _fired(ctx)] == ["Garage Freezer temperature went above -12 and is now -5"]
    _seen(p, rule, warm, Dev(states={"temperature": -4}), 1100.0)     # still above
    _seen(p, rule, warm, lost, 1200.0)                                 # unknown
    _seen(p, rule, lost, warm, 1300.0)                                 # back, still above
    assert len(_fired(ctx)) == 1
    _seen(p, rule, warm, cold, 1400.0)                                 # a known drop ends it
    _seen(p, rule, cold, warm, 1500.0)                                 # a new episode
    assert len(_fired(ctx)) == 2


def test_first_sight_already_true_is_quiet_but_a_wait_counts_from_now(monkeypatch, tmp_path):
    plain, held = _above(), _above(hold=10)
    p, ctx = _wired(monkeypatch, tmp_path, [plain, held])
    warm = Dev(states={"temperature": -5})
    _seen(p, plain, warm, Dev(states={"temperature": -4}), 1000.0)
    _seen(p, held, warm, Dev(states={"temperature": -4}), 1000.0)
    assert _fired(ctx) == []
    st = p._alerts()
    # quiet: marked done with nothing sent, so the page does not say "told"
    assert st["level"][am.rule_key(plain)] == {"on": True, "since": 1000.0, "done": True, "owed": False,
                                               "quiet": True}
    assert st["level"][am.rule_key(held)]["done"] is False


def test_a_wait_fires_only_when_it_has_run_out_and_the_reading_still_holds(monkeypatch, tmp_path):
    rule = _above(hold=10, own=False)
    p, ctx = _wired(monkeypatch, tmp_path, [rule])
    st = p._alerts()
    ctx.devices[5] = Dev(states={"temperature": -5})
    _seen(p, rule, Dev(states={"temperature": -18}), ctx.devices[5], _at(14))
    assert _fired(ctx) == []
    assert p._alert_tick(st, now=_at(14, 9)) == 0                       # not yet
    ctx.devices[5] = Dev(states={"temperature": -5}, error="timeout")
    assert p._alert_tick(st, now=_at(14, 10)) == 0                      # unknown: wait on
    assert st["level"][am.rule_key(rule)]["on"] is True
    ctx.devices[5] = Dev(states={"temperature": -4.5})
    assert p._alert_tick(st, now=_at(14, 11)) == 1
    assert [f["text"] for f in _fired(ctx)] == \
        ["Garage Freezer temperature has been above -12 for 10 minutes and is now -4.5"]
    assert p._alert_tick(st, now=_at(14, 30)) == 0                      # told once


def test_a_wait_ended_by_a_known_drop_sends_nothing(monkeypatch, tmp_path):
    rule = _above(hold=10)
    p, ctx = _wired(monkeypatch, tmp_path, [rule])
    st = p._alerts()
    warm, cold = Dev(states={"temperature": -5}), Dev(states={"temperature": -18})
    _seen(p, rule, cold, warm, _at(14))
    _seen(p, rule, warm, cold, _at(14, 5))
    ctx.devices[5] = warm                       # even if it is warm again at the tick
    assert p._alert_tick(st, now=_at(14, 11)) == 0
    assert _fired(ctx) == []


def test_a_wait_whose_reading_is_false_at_the_tick_ends_the_episode(monkeypatch, tmp_path):
    rule = _above(hold=10)
    p, ctx = _wired(monkeypatch, tmp_path, [rule])
    st = p._alerts()
    _seen(p, rule, Dev(states={"temperature": -18}), Dev(states={"temperature": -5}), _at(14))
    ctx.devices[5] = Dev(states={"temperature": -20})     # a callback was missed
    assert p._alert_tick(st, now=_at(14, 10)) == 0
    assert st["level"][am.rule_key(rule)] == {"on": False}


def test_outside_its_hours_an_alert_is_kept_back_then_sent_when_they_begin(monkeypatch, tmp_path):
    door = {"kind": "device", "id": 7, "cond": "on", "name": "Garage Door", "own": False,
            "enabled": True, "channels": ["pushover", "browser"],
            "hours": {"mode": "only", "from": "22:00", "to": "07:00"}}
    p, ctx = _wired(monkeypatch, tmp_path, [door])
    st = p._alerts()
    _seen(p, door, Dev(dev_id=7, on=False), Dev(dev_id=7, on=True, name="Garage Door"), _at(21, 40))
    held = _all_firings(p)[0]
    assert held["held"] == am.ALERT_HELD_REASON and held["channels"] == [] and not held["pending"]
    assert _fired(ctx) == []                                  # nothing sent
    assert st["level"][am.rule_key(door)]["owed"] is True
    ctx.devices[7] = Dev(dev_id=7, on=True, name="Garage Door")
    assert p._alert_tick(st, now=_at(21, 59)) == 0            # hours not begun
    assert p._alert_tick(st, now=_at(22, 0)) == 1
    assert [f["text"] for f in _fired(ctx)] == ["Garage Door turned on (since 9:40pm)"]
    assert _fired(ctx)[0]["channels"] == ["pushover", "browser"]
    assert st["level"][am.rule_key(door)]["owed"] is False
    assert p._alert_tick(st, now=_at(22, 5)) == 0


def test_a_kept_back_alert_whose_condition_ended_is_dropped(monkeypatch, tmp_path):
    door = {"kind": "device", "id": 7, "cond": "on", "name": "Garage Door", "enabled": True,
            "channels": ["pushover"], "hours": {"mode": "only", "from": "22:00", "to": "07:00"}}
    p, ctx = _wired(monkeypatch, tmp_path, [door])
    st = p._alerts()
    _seen(p, door, Dev(dev_id=7, on=False), Dev(dev_id=7, on=True), _at(21, 40))
    _seen(p, door, Dev(dev_id=7, on=True), Dev(dev_id=7, on=False), _at(21, 50))
    ctx.devices[7] = Dev(dev_id=7, on=True)
    assert p._alert_tick(st, now=_at(22, 0)) == 0
    assert _fired(ctx) == []


def test_a_wait_running_out_outside_the_hours_is_kept_back(monkeypatch, tmp_path):
    rule = _above(hold=10, own=False, hours={"mode": "not", "from": "08:00", "to": "20:00"})
    p, ctx = _wired(monkeypatch, tmp_path, [rule])
    st = p._alerts()
    ctx.devices[5] = Dev(states={"temperature": -5})
    _seen(p, rule, Dev(states={"temperature": -18}), ctx.devices[5], _at(19, 0))
    assert p._alert_tick(st, now=_at(19, 10)) == 1           # recorded, kept back
    assert _fired(ctx) == [] and _all_firings(p)[0]["held"]
    assert p._alert_tick(st, now=_at(20, 0)) == 1
    assert [f["text"] for f in _fired(ctx)] == \
        ["Garage Freezer temperature has been above -12 for 10 minutes and is now -5 (since 7pm)"]


def test_a_changes_rule_with_hours_is_recorded_but_not_sent_outside_them(monkeypatch, tmp_path):
    rule = {"kind": "device", "id": 5, "cond": "change", "name": "Hall", "enabled": True,
            "channels": ["pushover"], "hours": {"mode": "only", "from": "22:00", "to": "07:00"}}
    p, ctx = _wired(monkeypatch, tmp_path, [rule])
    monkeypatch.setattr(am.time, "time", lambda: _at(12))
    p._alert_device_changed(Dev(ui="idle", name="Hall"), Dev(ui="busy", name="Hall"))
    f = _all_firings(p)[0]
    assert f["text"] == "Hall: busy" and f["held"] and f["channels"] == []
    assert _fired(ctx) == []
    monkeypatch.setattr(am.time, "time", lambda: _at(23))
    p._alert_device_changed(Dev(ui="busy", name="Hall"), Dev(ui="idle", name="Hall"))
    assert [x["text"] for x in _fired(ctx)] == ["Hall: idle"]


def test_the_callback_reads_the_rules_own_state_even_when_display_and_onstate_stay(monkeypatch, tmp_path):
    rule = _above(own=False)
    p, ctx = _wired(monkeypatch, tmp_path, [rule])
    p._alert_device_changed(Dev(ui="On", on=True, states={"temperature": -18}),
                            Dev(ui="On", on=True, states={"temperature": -3}))
    assert [f["text"] for f in _fired(ctx)] == ["Garage Freezer temperature went above -12 and is now -3"]


def test_a_plain_on_rule_keeps_the_old_path(monkeypatch, tmp_path):
    rule = {"kind": "device", "id": 5, "cond": "on", "name": "Hall", "enabled": True,
            "channels": ["pushover"]}
    p, ctx = _wired(monkeypatch, tmp_path, [rule])
    p._alert_device_changed(Dev(on=False, name="Hall"), Dev(on=True, name="Hall"))
    assert [f["text"] for f in _fired(ctx)] == ["Hall turned on"]
    assert p._alerts()["level"] == {} and p._alerts()["level_rules"] == {}


def test_a_variable_below_a_limit(monkeypatch, tmp_path):
    rule = {"kind": "variable", "id": 9, "cond": "below", "name": "Oil_level", "limit": 20,
            "enabled": True, "channels": ["email"]}
    p, ctx = _wired(monkeypatch, tmp_path, [rule])
    p._alert_variable_changed(Var(value="25", name="Oil_level"), Var(value="19.5", name="Oil_level"))
    assert [f["text"] for f in _fired(ctx)] == ["Oil_level went below 20 and is now 19.5"]


# ── after startup or a save ──────────────────────────────────────────────
def test_seeding_never_alerts_for_what_was_already_so(monkeypatch, tmp_path):
    plain, held = _above(), _above(hold=10, id=6)
    p, ctx = _wired(monkeypatch, tmp_path, [plain, held])
    ctx.devices[5] = Dev(states={"temperature": -5})
    ctx.devices[6] = Dev(dev_id=6, states={"temperature": -5})
    assert ("seed",) in ctx.jobs
    st = p._alerts()
    p._alert_seed_levels(st)
    assert _fired(ctx) == []
    assert st["level"][am.rule_key(plain)]["done"] is True
    assert st["level"][am.rule_key(held)]["done"] is False   # counts from now


def test_seeding_alerts_for_what_changed_while_the_plugin_was_stopped(monkeypatch, tmp_path):
    rule = _above(own=False)
    p, ctx = _wired(monkeypatch, tmp_path, [rule])
    st = p._alerts()
    st["level"][am.rule_key(rule)] = {"on": False}
    ctx.devices[5] = Dev(states={"temperature": -5})
    p._alert_seed_levels(st)
    assert [f["text"] for f in _fired(ctx)] == ["Garage Freezer temperature went above -12 and is now -5"]


def test_the_record_survives_a_restart_and_gone_rules_drop_theirs(monkeypatch, tmp_path):
    rule = _above(hold=10)
    p, ctx = _wired(monkeypatch, tmp_path, [rule])
    st = p._alerts()
    st["level"] = {am.rule_key(rule): {"on": True, "since": 1234.5, "done": False, "owed": False},
                   "device:99:above:x:1": {"on": True, "since": 1.0, "done": True, "owed": False}}
    p._save_alert_state()
    path = p._alert_state_path()
    assert oct(os.stat(path).st_mode & 0o777) == "0o600"

    q, _ = _wired(monkeypatch, tmp_path, [rule])
    assert q._load_alert_state() == 2
    q._alert_reindex()
    assert q._alerts()["level"] == {am.rule_key(rule): {"on": True, "since": 1234.5,
                                                         "done": False, "owed": False}}


def test_a_damaged_state_file_starts_empty_and_bad_records_are_dropped(monkeypatch, tmp_path):
    p, ctx = _wired(monkeypatch, tmp_path, [_above()])
    path = p._alert_state_path()
    with open(path, "w") as fh:
        fh.write("{not json")
    assert p._load_alert_state() == 0
    assert any("could not be read" in m for _, m in ctx.logs)
    with open(path, "w") as fh:
        json.dump({"v": 1, "level": {"a": {"on": True, "since": "soon"}, "b": {"on": "yes"},
                                     "c": {"on": False, "since": 5}, "d": [1],
                                     "e": {"on": True, "since": 7, "done": 1}}}, fh)
    assert p._load_alert_state() == 2
    assert p._alerts()["level"] == {"c": {"on": False},
                                    "e": {"on": True, "since": 7.0, "done": False, "owed": False}}


def test_the_worker_ticks_when_nothing_else_happens(monkeypatch, tmp_path):
    p, ctx = alert_plugin(monkeypatch, tmp_path, rules=[])
    st = p._alerts()
    ticks = []
    p._alert_tick = lambda s, now=None: ticks.append(1)
    monkeypatch.setattr(am, "ALERT_TICK_S", 0.01)
    st["queue"].put(("save",))
    st["queue"].put(None)
    p._save_alert_firings = lambda: None
    p._alert_worker_main(st)
    assert ticks                                # after a job, as the tick was due
    import threading
    th = threading.Thread(target=p._alert_worker_main, args=(st,), daemon=True)
    ticks.clear()
    th.start()
    import time as _t
    until = _t.time() + 10                      # two ticks take 0.02 seconds, or far longer on a busy Mac
    while len(ticks) < 2 and _t.time() < until:
        _t.sleep(0.01)
    st["queue"].put(None)
    th.join(1)
    assert len(ticks) >= 2                       # on an empty queue


# ── what reaches the channels and the page ───────────────────────────────
def test_priority_and_sound_reach_pushover_and_high_priority_marks_the_email(monkeypatch, tmp_path):
    p, ctx = alert_plugin(monkeypatch, tmp_path, email="house@example.com")
    ok, _ = p._alert_send_pushover("Freezer warm", rule={"priority": 1, "sound": "siren"})
    assert ok
    props = ctx.pushover.sent[-1][1]
    assert props["msgPriority"] == "1" and props["msgSound"] == "siren"
    p._alert_send_pushover("Plain")
    assert ctx.pushover.sent[-1][1]["msgPriority"] == "0" and ctx.pushover.sent[-1][1]["msgSound"] == "vibrate"
    p._alert_send_pushover("Junk", rule={"priority": 2, "sound": "klaxon"})
    assert ctx.pushover.sent[-1][1]["msgPriority"] == "0" and ctx.pushover.sent[-1][1]["msgSound"] == "vibrate"
    p._alert_send_email("Freezer warm", rule={"priority": 1, "name": "x", "kind": "device", "id": 5})
    assert ctx.server.sendEmailTo.call_args.kwargs["subject"].startswith("Urgent: ")
    p._alert_send_email("Plain", rule={"priority": -1})
    assert not ctx.server.sendEmailTo.call_args.kwargs["subject"].startswith("Urgent")


def test_the_firing_carries_its_rules_priority_and_sound(monkeypatch, tmp_path):
    rule = _above(priority=1, sound="siren")
    p, ctx = _wired(monkeypatch, tmp_path, [rule])
    _seen(p, rule, Dev(states={"temperature": -18}), Dev(states={"temperature": -5}), 1000.0)
    f = _fired(ctx)[0]
    assert f["priority"] == 1 and f["sound"] == "siren"


def test_the_page_sees_the_reading_compared_and_the_episode(monkeypatch, tmp_path):
    rules = [_above(), _above(id=6, state="humidity"), _above(id=7), _above(id=8, hold=10)]
    p, ctx = _wired(monkeypatch, tmp_path, rules)
    ctx.devices[5] = Dev(states={"temperature": -5.25})
    ctx.devices[6] = Dev(dev_id=6, states={"temperature": -5})
    ctx.devices[7] = Dev(dev_id=7, states={"temperature": "offline"})
    ctx.devices[8] = Dev(dev_id=8, states={"temperature": -4}, error="timeout")
    st = p._alerts()
    st["level"][am.rule_key(rules[3])] = {"on": True, "since": 50.0, "done": False, "owed": False}
    view = p._alert_full_view()
    now = [r["now"] for r in view["rules"]]
    assert now == ["-5.25", "has no reading called humidity", "'offline' is not a number",
                   "not answering, last -4"]
    assert view["rules"][3]["episode"] == {"on": True, "since": 50.0, "done": False, "owed": False}
    assert "episode" not in view["rules"][0]
    assert view["holdMax"] == 1440 and "siren" in view["sounds"]


def test_list_alerts_reports_the_new_settings_and_kept_back_firings(monkeypatch, tmp_path):
    import mcp_tools
    rule = dict(_above(hold=10, priority=1), hours={"mode": "only", "from": "22:00", "to": "07:00"})
    p, ctx = _wired(monkeypatch, tmp_path, [rule])
    ctx.devices[5] = Dev(states={"temperature": -5})
    p._alert_fire(p._alerts(), rule, "x", _at(12))
    out = mcp_tools.tool_list_alerts(p, {})
    r = out["rules"][0]
    assert r["limit"] == -12 and r["hold"] == 10 and r["priority"] == 1 and r["hours"]["mode"] == "only"
    assert out["recentFirings"][0]["keptBack"] == am.ALERT_HELD_REASON


# ── the independent review's cases (10-12-2026) ──────────────────────────
def test_the_cooldown_never_swallows_a_kept_back_alert(monkeypatch, tmp_path):
    rule = _above(own=False, hours={"mode": "not", "from": "23:00", "to": "07:00"})
    p, ctx = _wired(monkeypatch, tmp_path, [rule])
    st = p._alerts()
    warm, cold = Dev(states={"temperature": -5}), Dev(states={"temperature": -18})
    t0 = _at(6, 59)
    _seen(p, rule, cold, warm, t0)                 # kept back
    _seen(p, rule, warm, cold, t0 + 10)
    _seen(p, rule, cold, warm, t0 + 20)            # a new episode inside 30 s
    # One kept-back row per rule: the newer replaces the older (review 16-12-2026).
    assert [f.get("held") for f in _all_firings(p)] == [am.ALERT_HELD_REASON]
    ctx.devices[5] = warm
    assert p._alert_tick(st, now=_at(7, 0) + 5) == 1
    assert [f["text"] for f in _fired(ctx)] == \
        ["Garage Freezer temperature went above -12 and is now -5 (since 6:59am)"]


def test_two_episodes_inside_thirty_seconds_are_two_alerts(monkeypatch, tmp_path):
    """Two episodes inside 30 s are still two alerts, but the second waits.

    Until the review of 16-12-2026 the second went at once, so a reading
    hovering at its limit sent one alert per crossing while the page promised
    a 30 s wait per rule. Now the second episode is owed, and the tick sends
    it once the 30 s have passed, if the reading is still so: nothing is
    swallowed."""
    rule = _above(own=False)
    p, ctx = _wired(monkeypatch, tmp_path, [rule])
    st = p._alerts()
    warm, cold = Dev(states={"temperature": -5}), Dev(states={"temperature": -18})
    _seen(p, rule, cold, warm, 1000.0)
    _seen(p, rule, warm, cold, 1005.0)
    _seen(p, rule, cold, warm, 1010.0)
    assert len(_fired(ctx)) == 1
    e = st["level"][am.rule_key(rule)]
    assert e["owed"] is True and e["until"] == 1030.0
    ctx.devices[5] = warm
    assert p._alert_tick(st, now=1029.0) == 0                     # not yet
    assert p._alert_tick(st, now=1031.0) == 1
    assert len(_fired(ctx)) == 2
    assert st["level"][am.rule_key(rule)]["owed"] is False


def test_a_reading_hovering_at_its_limit_sends_at_most_one_alert_per_thirty_seconds(monkeypatch, tmp_path):
    rule = _above(own=False)
    p, ctx = _wired(monkeypatch, tmp_path, [rule])
    st = p._alerts()
    warm, cold = Dev(states={"temperature": -11.9}), Dev(states={"temperature": -12.1})
    for i in range(7):                               # a crossing every 4 s, for 28 s
        _seen(p, rule, cold, warm, 1000.0 + 4 * i)
        _seen(p, rule, warm, cold, 1002.0 + 4 * i)
    assert len(_fired(ctx)) == 1
    ctx.devices[5] = cold                            # ended before the 30 s were up
    assert p._alert_tick(st, now=1100.0) == 0
    assert len(_fired(ctx)) == 1


def test_a_cooldown_owed_alert_survives_a_restart(monkeypatch, tmp_path):
    rule = _above(own=False)
    p, ctx = _wired(monkeypatch, tmp_path, [rule])
    st = p._alerts()
    key = am.rule_key(rule)
    st["level"][key] = {"on": True, "since": 1010.0, "done": True, "owed": True, "until": 1030.0}
    p._save_alert_state()
    q, qctx = _wired(monkeypatch, tmp_path, [rule])
    assert q._load_alert_state() == 1
    assert q._alerts()["level"][key]["until"] == 1030.0


def test_an_on_rule_with_hours_keeps_its_cooldown(monkeypatch, tmp_path):
    pir = {"kind": "device", "id": 7, "cond": "on", "name": "Hall PIR", "own": False,
           "enabled": True, "channels": ["pushover"],
           "hours": {"mode": "only", "from": "22:00", "to": "07:00"}}
    p, ctx = _wired(monkeypatch, tmp_path, [pir])
    off, on = Dev(dev_id=7, on=False, name="Hall PIR"), Dev(dev_id=7, on=True, name="Hall PIR")
    t = _at(23)
    for i in range(5):
        _seen(p, pir, off, on, t + 4 * i)
        _seen(p, pir, on, off, t + 2 + 4 * i)
    assert len(_fired(ctx)) == 1


def test_the_told_state_is_on_disk_before_the_send_and_at_stop(monkeypatch, tmp_path):
    rule = _above(own=False)
    p, ctx = alert_plugin(monkeypatch, tmp_path, rules=[rule])
    p._dev_changes = {}
    p._stamp_note_change = lambda: None
    st = p._alerts()
    st["level_rules"] = {am.rule_key(rule): rule}
    seen_on_disk = []

    def send(text, rule=None):
        with open(p._alert_state_path()) as fh:
            seen_on_disk.append(json.load(fh)["level"])
        return True, ""
    p._alert_send_pushover = send
    jobs = []
    p._alert_enqueue = lambda s, job: jobs.append(job)
    p._alert_level_seen(st, rule, False, (True, -5.0), "Garage Freezer", 1000.0)
    fire = [j for j in jobs if j[0] == "fire"]
    assert fire
    p._alert_run_job(st, fire[0])
    assert seen_on_disk and seen_on_disk[0][am.rule_key(rule)]["done"] is True

    os.remove(p._alert_state_path())
    st["thread"] = None
    p._stop_alert_worker()
    assert os.path.isfile(p._alert_state_path())


def test_the_seed_gives_way_to_a_callback_that_came_in_meanwhile(monkeypatch, tmp_path):
    rule = _above(hold=10)
    p, ctx = _wired(monkeypatch, tmp_path, [rule])
    st = p._alerts()
    key = am.rule_key(rule)
    st["level"][key] = {"on": False}

    def read_then_callback(r):
        # The worker read "cold"; before it decides, a callback sees it warm.
        _seen(p, rule, Dev(states={"temperature": -18}), Dev(states={"temperature": -5}), 2000.0)
        return False, -18.0, "Garage Freezer"
    p._alert_read_now = read_then_callback
    p._alert_seed_levels(st)
    assert st["level"][key] == {"on": True, "since": 2000.0, "done": False, "owed": False}


def test_the_tick_gives_way_to_a_callback_that_came_in_meanwhile(monkeypatch, tmp_path):
    rule = _above(hold=10, own=False)
    p, ctx = _wired(monkeypatch, tmp_path, [rule])
    st = p._alerts()
    key = am.rule_key(rule)
    warm, cold = Dev(states={"temperature": -5}), Dev(states={"temperature": -18})
    _seen(p, rule, cold, warm, _at(14))

    def read_then_flap(r):
        # While the tick reads, it drops and rises again: a new episode.
        _seen(p, rule, warm, cold, _at(14, 10))
        _seen(p, rule, cold, warm, _at(14, 10) + 1)
        return True, -5.0, "Garage Freezer"
    p._alert_read_now = read_then_flap
    assert p._alert_tick(st, now=_at(14, 10) + 2) == 0
    assert _fired(ctx) == []
    assert st["level"][key] == {"on": True, "since": _at(14, 10) + 1, "done": False, "owed": False}


# ── the second review (10-12-2026) ───────────────────────────────────────
def test_an_alert_still_queued_at_stop_is_sent_after_the_restart(monkeypatch, tmp_path):
    rule = _above(own=False)
    p, ctx = alert_plugin(monkeypatch, tmp_path, rules=[rule])
    p._dev_changes = {}
    p._stamp_note_change = lambda: None
    p._alert_reindex(seed=False)
    st = p._alerts()
    p._start_alert_worker = lambda: None             # the worker never gets to it
    p._alert_level_seen(st, rule, False, (True, -5.0), "Garage Freezer", _at(14))
    assert st["queue"].qsize() >= 1                 # queued, never run
    p._stop_alert_worker()
    key = am.rule_key(rule)
    assert st["level"][key]["owed"] is True

    q, qctx = _wired(monkeypatch, tmp_path, [rule])
    q._load_alert_firings()
    assert q._load_alert_state() == 1
    q._alert_reindex(seed=False)
    f = list(q._alerts()["firings"])[0]
    assert f["failed"] and "stopped before it was sent" in f["failed"][0]["reason"]
    qctx.devices[5] = Dev(states={"temperature": -5})
    assert q._alert_tick(q._alerts(), now=_at(14, 2)) == 1
    assert [x["text"] for x in _fired(qctx)] == \
        ["Garage Freezer temperature went above -12 and is now -5 (since 2pm)"]


def test_one_alert_that_cannot_be_made_does_not_stop_the_rest(monkeypatch, tmp_path):
    a, b = _above(hold=10, own=False), _above(id=6, hold=10, own=False, name="Shed Freezer")
    p, ctx = _wired(monkeypatch, tmp_path, [a, b])
    st = p._alerts()
    ctx.devices[5] = Dev(states={"temperature": -5})
    ctx.devices[6] = Dev(dev_id=6, states={"temperature": -5}, name="Shed Freezer")
    _seen(p, a, Dev(states={"temperature": -18}), ctx.devices[5], _at(14))
    _seen(p, b, Dev(dev_id=6, states={"temperature": -18}), ctx.devices[6], _at(14))
    real = am.level_text

    def flaky(rule, *args, **kw):
        if rule.get("id") == 5:
            raise ValueError("odd value")
        return real(rule, *args, **kw)
    monkeypatch.setattr(am, "level_text", flaky)
    assert p._alert_tick(st, now=_at(14, 10)) == 1
    assert [f["text"] for f in _fired(ctx)] == ["Shed Freezer temperature has been above -12 for 10 minutes and is now -5"]
    assert st["level"][am.rule_key(a)]["owed"] is True
    p._alert_tick(st, now=_at(14, 11))
    assert sum("could not be made" in m for _, m in ctx.logs) == 1      # logged once
    monkeypatch.setattr(am, "level_text", real)
    assert p._alert_tick(st, now=_at(14, 12)) == 1
    assert _fired(ctx)[-1]["text"].startswith("Garage Freezer temperature has been above -12")


# ── the review of 16-12-2026 ─────────────────────────────────────────────
class NoOnState:
    """A device with no on/off state at all (a thermostat, a lux sensor)."""
    def __init__(self, dev_id=5, name="Lounge Thermostat"):
        self.id, self.name, self.enabled, self.errorState = dev_id, name, True, ""
        self.states, self.displayStateValUi, self.pluginId = {}, "20.5", ""


@pytest.mark.parametrize("cond", ["on", "off"])
def test_a_device_with_no_on_off_state_is_unknown_not_off(cond):
    rule = {"kind": "device", "id": 5, "cond": cond, "hold": 10}
    assert am.read_level(rule, Dev(on=None)) == (None, None)
    assert am.read_level(rule, NoOnState()) == (None, None)
    assert am.read_level(rule, {"enabled": True}) == (None, None)


def test_a_turns_off_wait_on_a_device_with_no_on_off_state_never_sends(monkeypatch, tmp_path):
    rule = {"kind": "device", "id": 5, "cond": "off", "name": "Lounge Thermostat", "hold": 10,
            "own": False, "enabled": True, "channels": ["pushover"]}
    p, ctx = _wired(monkeypatch, tmp_path, [rule])
    st = p._alerts()
    ctx.devices[5] = NoOnState()
    p._alert_seed_levels(st)
    assert p._alert_tick(st, now=_at(14)) == 0
    assert p._alert_tick(st, now=_at(15)) == 0
    assert _fired(ctx) == [] and st["level"] == {}
    assert p._alert_target(rule)[1] == "has no on/off state"


def test_seeding_marks_a_plain_rule_already_true_as_quiet(monkeypatch, tmp_path):
    plain = _above()
    p, ctx = _wired(monkeypatch, tmp_path, [plain])
    ctx.devices[5] = Dev(states={"temperature": -5})
    st = p._alerts()
    p._alert_seed_levels(st)
    assert st["level"][am.rule_key(plain)]["quiet"] is True
    p._save_alert_state()
    q, _ = _wired(monkeypatch, tmp_path, [plain])
    q._load_alert_state()
    assert q._alerts()["level"][am.rule_key(plain)]["quiet"] is True


def test_a_job_taken_after_the_stop_is_left_owed_not_lost(monkeypatch, tmp_path):
    rule = _above(own=False)
    p, ctx = alert_plugin(monkeypatch, tmp_path, rules=[rule])
    p._dev_changes = {}
    p._stamp_note_change = lambda: None
    p._alert_reindex(seed=False)
    st = p._alerts()
    p._start_alert_worker = lambda: None             # no real worker: nothing is sent
    p._alert_deliver = lambda *a, **k: pytest.fail("nothing may be sent at a stop")
    p._alert_level_seen(st, rule, False, (True, -5.0), "Garage Freezer", _at(14))
    st["stop"].set()
    p._alert_worker_main(st)                          # takes the job, sees the stop
    p._stop_alert_worker()
    assert st["level"][am.rule_key(rule)]["owed"] is True
    assert os.path.isfile(p._alert_firings_path())


def test_a_queued_save_is_written_at_the_stop(monkeypatch, tmp_path):
    p, ctx = alert_plugin(monkeypatch, tmp_path, rules=[])
    st = p._alerts()
    p._start_alert_worker = lambda: None
    st["firings"].appendleft({"seq": 1, "t": 1.0, "key": "k", "text": "x", "channels": ["browser"],
                              "delivered": [], "failed": [], "pending": False})
    st["queue"].put(("save",))
    p._stop_alert_worker()
    assert os.path.isfile(p._alert_firings_path())


def test_a_changes_rule_outside_its_hours_keeps_one_not_sent_row(monkeypatch, tmp_path):
    rule = {"kind": "device", "id": 5, "cond": "change", "name": "Hall", "enabled": True,
            "channels": ["pushover"], "hours": {"mode": "only", "from": "22:00", "to": "07:00"}}
    p, ctx = _wired(monkeypatch, tmp_path, [rule])
    for i in range(5):
        monkeypatch.setattr(am.time, "time", lambda i=i: _at(12) + 60 * i)
        p._alert_device_changed(Dev(ui=str(i), name="Hall"), Dev(ui=str(i + 1), name="Hall"))
    rows = _all_firings(p)
    assert len(rows) == 1 and rows[0]["held"] == am.ALERT_SKIPPED_REASON
    assert rows[0]["text"] == "Hall: 5"
    assert "kept back" not in rows[0]["held"]


def test_a_text_hold_neither_breaks_the_tick_nor_floods_the_log(monkeypatch, tmp_path):
    bad = _above(hold="10")                          # a hand edit of the settings store
    good = _above(id=6, hold=10, own=False, name="Shed Freezer")
    p, ctx = _wired(monkeypatch, tmp_path, [bad, good])
    st = p._alerts()
    st["level"][am.rule_key(bad)] = {"on": True, "since": _at(14), "done": False, "owed": False}
    ctx.devices[6] = Dev(dev_id=6, states={"temperature": -5}, name="Shed Freezer")
    _seen(p, good, Dev(dev_id=6, states={"temperature": -18}), ctx.devices[6], _at(14))
    assert p._alert_tick(st, now=_at(14, 10)) == 1
    assert am.hold_of(bad) == 0 and am.hold_of(good) == 10 and am.hold_of({"hold": True}) == 0
    before = len(ctx.logs)
    for _ in range(3):
        p._alert_job_fault(st, TypeError("boom"))
    assert sum("delivery job failed" in m for _, m in ctx.logs[before:]) == 1


def test_a_number_alert_names_its_reading():
    lounge = {"kind": "device", "id": 5, "cond": "above", "name": "Lounge Sensor", "own": False,
              "limit": 60, "state": "humidity"}
    assert am.level_text(lounge, 61) == "Lounge Sensor humidity went above 60 and is now 61"
    assert am.level_text(dict(lounge, state="sensorValue"), 61) == \
        "Lounge Sensor went above 60 and is now 61"
    assert am.level_text(dict(lounge, state="temperatureInput1"), 61) == \
        "Lounge Sensor temperature went above 60 and is now 61"
    assert am.level_text(dict(lounge, state="linkQuality", cond="below"), 50) == \
        "Lounge Sensor link quality went below 60 and is now 50"
    assert am.level_text(dict(lounge, name="Lounge Humidity"), 61) == \
        "Lounge Humidity went above 60 and is now 61"
    assert am.level_text(dict(lounge, name="Too damp", own=True), 61) == \
        "Too damp: humidity now 61"
    var = {"kind": "variable", "id": 9, "cond": "below", "name": "Oil_level", "limit": 20}
    assert am.level_text(var, 19.5) == "Oil_level went below 20 and is now 19.5"


def test_a_crossing_never_reads_as_the_same_number_twice():
    rule = {"kind": "device", "id": 5, "cond": "above", "name": "Lounge", "own": False,
            "limit": 21, "state": "sensorValue"}
    assert am.level_text(rule, 21.004) == "Lounge went above 21 and is now 21.004"
    assert am.level_text(rule, 21.00001) == "Lounge went above 21 and is now just over 21"
    assert am.level_text(dict(rule, cond="below"), 20.9999) == \
        "Lounge went below 21 and is now 20.9999"
    assert am.level_text(rule, 21.5) == "Lounge went above 21 and is now 21.5"
