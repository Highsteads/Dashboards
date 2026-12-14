#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_levoit_control.py
# Description: Contract test for Plugin.handleLevoitControl - the Air page's
#              purifier controls (3.63.0) - and the levoitAvailable flag.
#
#              WHAT IS LOCKED HERE
#              1. Only a Levoit Purifier device, only the allow-listed commands
#                 and values: the handler must not become a way to fire any
#                 plugin's actions at any device.
#              2. The command goes to the Levoit plugin's own action, WITHOUT
#                 waiting - this runs on the web server's one dispatch thread.
#              3. A command that would be swallowed (device disabled, Levoit
#                 plugin stopped) is refused, not reported as sent.
#              4. The action ids, prop names and values agree with the Levoit
#                 plugin's Actions.xml and with the Air page.
#              5. (3.77.0) The values allowed are the purifier's own, read from
#                 the lists the Levoit plugin publishes as device states; with
#                 none published, the fixed Core 400S lists as before. The page
#                 and this handler read them by one rule, pinned by
#                 tests/fixtures/levoit_lists.json.
# Author:      CliveS & Claude Opus 5.5
# Date:        07-12-2026; 23:31 ASCII speeds, "none", states reading None (1.2)
# Version:     1.2

import json
import os
import re
import types
from datetime import datetime
import xml.etree.ElementTree as ET
from unittest.mock import MagicMock

import pytest
from conftest import bare_plugin, load_plugin_module

LEVOIT = "com.clives.indigoplugin.levoit"
HERE = os.path.dirname(os.path.abspath(__file__))
PAGES = os.path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Resources", "static", "pages")
# The Levoit clone beside this one (never ~, which the suite points at scratch).
LEVOIT_REPO = os.environ.get("LEVOIT_REPO") or os.path.normpath(os.path.join(HERE, "..", "..", "Levoit"))
LEVOIT_SERVER = os.path.join(LEVOIT_REPO, "Levoit.indigoPlugin", "Contents", "Server Plugin")
LISTS = json.load(open(os.path.join(HERE, "fixtures", "levoit_lists.json"), encoding="utf-8"))


class FakeAction:
    def __init__(self, body, content_type="application/json"):
        self.props = {"request_body": body, "headers": {"Content-Type": content_type}}


class _Devices:
    def __init__(self, devs):
        self._d = devs

    def __contains__(self, key):
        return key in self._d

    def __getitem__(self, key):
        return self._d[key]


def _dev(dev_id, name, plugin_id=LEVOIT, type_id="levoitPurifier", enabled=True, states=None):
    d = MagicMock()
    d.id, d.name, d.pluginId, d.deviceTypeId, d.enabled = dev_id, name, plugin_id, type_id, enabled
    d.states = dict(states or {})
    return d


def dash_common():
    load_plugin_module()                       # puts Server Plugin on sys.path
    import dash_common as common
    return common


def _case(name):
    return next(c for c in LISTS["cases"] if c["name"].startswith(name))


@pytest.fixture
def rig(monkeypatch):
    plugin = load_plugin_module()
    p = bare_plugin()
    purifier = _dev(4100, "Bedroom Purifier")
    zappi = _dev(58134337, "Zappi", plugin_id="com.clives.indigoplugin.zappi", type_id="zappi")
    off = _dev(9, "Old Purifier", enabled=False)
    vital = _dev(4200, "Study Purifier", states=_case("Vital 100S")["states"])
    everest = _dev(4300, "Hall Purifier", states=_case("Everest Air")["states"])
    core200 = _dev(4400, "Box Room Purifier", states=_case("Core 200S")["states"])
    pur131 = _dev(4500, "Landing Purifier", states=_case("LV-PUR131S")["states"])
    core400 = _dev(4600, "Lounge Purifier", states=_case("Core 400S")["states"])
    said_none = _dev(4700, "Spare Purifier", states=_case("states reading None")["states"])
    monkeypatch.setattr(plugin.indigo, "devices",
                        _Devices({d.id: d for d in (purifier, zappi, off, vital, everest, core200, pur131, core400,
                                                    said_none)}),
                        raising=False)
    owner = MagicMock()
    owner.isInstalled.return_value = True
    owner.isRunning.return_value = True
    server = MagicMock()
    server.getPlugin.return_value = owner
    monkeypatch.setattr(plugin.indigo, "server", server, raising=False)
    p._evo_reply = lambda payload, status=200: {"status": status, "content": json.dumps(payload)}
    p.logger = MagicMock()
    return p, owner, server


def call(p, body, **kw):
    reply = p.handleLevoitControl(FakeAction(json.dumps(body) if not isinstance(body, str) else body, **kw))
    return reply["status"], json.loads(reply["content"])


def test_passes_a_fan_speed_to_the_levoit_plugin_without_waiting(rig):
    p, owner, server = rig
    status, body = call(p, {"deviceId": 4100, "command": "fanSpeed", "value": 3})
    assert status == 202 and body["ok"] and body["value"] == "3"
    server.getPlugin.assert_any_call(LEVOIT)
    owner.executeAction.assert_called_once_with("setFanSpeed", deviceId=4100,
                                                props={"speed": "3"}, waitUntilDone=False)


@pytest.mark.parametrize("command, value, action_id, props", [
    ("fanSpeed", "1", "setFanSpeed", {"speed": "1"}),
    ("mode", "sleep", "setMode", {"mode": "sleep"}),
    ("autoPreference", "quiet", "setAutoPreference", {"preference": "quiet"}),
    ("childLock", "on", "setChildLock", {"value": "on"}),
    ("display", "off", "setDisplay", {"value": "off"}),
])
def test_every_command_maps_to_its_action(rig, command, value, action_id, props):
    p, owner, _ = rig
    assert call(p, {"deviceId": 4100, "command": command, "value": value})[0] == 202
    owner.executeAction.assert_called_once_with(action_id, deviceId=4100, props=props, waitUntilDone=False)


@pytest.mark.parametrize("body, status", [
    ({"deviceId": 4100, "command": "fanSpeed", "value": 5}, 400),
    ({"deviceId": 4100, "command": "fanSpeed", "value": True}, 400),      # true is not a speed
    ({"deviceId": 4100, "command": "fanSpeed"}, 400),
    ({"deviceId": 4100, "command": "mode", "value": "turbo"}, 400),
    ({"deviceId": 4100, "command": "childLock", "value": "toggle"}, 400),
    ({"deviceId": 4100, "command": "resetFilter", "value": ""}, 400),     # not from a web page
    ({"deviceId": 4100, "command": "power", "value": "on"}, 400),         # on/off use turnOn/turnOff
    ({"deviceId": "x", "command": "mode", "value": "auto"}, 400),
    ({"deviceId": 1, "command": "mode", "value": "auto"}, 404),
    ({"deviceId": 58134337, "command": "mode", "value": "auto"}, 400),    # not a purifier
    ({"deviceId": 9, "command": "mode", "value": "auto"}, 409),           # disabled
])
def test_refuses_and_sends_nothing(rig, body, status):
    p, owner, _ = rig
    assert call(p, body)[0] == status
    owner.executeAction.assert_not_called()


def test_refused_when_the_levoit_plugin_is_stopped(rig):
    p, owner, _ = rig
    owner.isRunning.return_value = False
    status, body = call(p, {"deviceId": 4100, "command": "mode", "value": "auto"})
    assert status == 503 and not body["ok"]
    owner.executeAction.assert_not_called()


def test_a_failure_to_pass_it_on_is_reported(rig):
    p, owner, _ = rig
    owner.executeAction.side_effect = RuntimeError("plugin went away")
    status, body = call(p, {"deviceId": 4100, "command": "mode", "value": "auto"})
    assert status == 502 and "went away" in body["error"]


def test_a_form_post_is_refused(rig):
    p, owner, _ = rig
    assert call(p, {"deviceId": 4100, "command": "mode", "value": "auto"}, content_type="text/plain")[0] == 415
    owner.executeAction.assert_not_called()


def test_hidden_action_is_declared():
    root = ET.parse(os.path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Server Plugin",
                                 "Actions.xml")).getroot()
    action = next(a for a in root.iter("Action") if a.get("id") == "levoitControl")
    assert action.get("uiPath") == "hidden" and action.find("CallbackMethod").text == "handleLevoitControl"


# ── each purifier's own lists (3.77.0) ──

@pytest.mark.parametrize("case", LISTS["cases"], ids=[c["name"] for c in LISTS["cases"]])
def test_lists_are_read_by_the_shared_rule(case):
    """The same cases test_levoit_view.mjs runs through LevoitView.lists."""
    common = dash_common()
    got = common.levoit_lists(case["states"])
    if not case["published"]:
        assert got is None
        return
    assert got == {k: tuple(case[k]) for k in ("mode", "fanSpeed", "autoPreference")}


@pytest.mark.parametrize("text", ["\u00b2", "\u0663", "\uff13", "1\u00b2"])
def test_a_speed_is_ascii_digits_only(text):
    """str.isdigit() takes a superscript two (which int() then refuses) and an
    Arabic-Indic three (which int() takes, though the page's /^\\d+$/ does not)."""
    common = dash_common()
    assert common._levoit_tokens(text, speeds=True) == ()
    assert common._levoit_tokens(f"{text},2", speeds=True) == ("2",)


def test_the_fallback_is_todays_fixed_lists():
    common = dash_common()
    for command, values in LISTS["fallback"].items():
        assert common.LEVOIT_COMMANDS[command][2] == tuple(values), command
    assert common.levoit_allowed({}, "mode") == ("auto", "manual", "sleep")
    assert common.levoit_allowed({}, "childLock") == ("on", "off")
    assert set(common.LEVOIT_LIST_STATES) == {"mode", "fanSpeed", "autoPreference"}


@pytest.mark.parametrize("dev_id, command, value, action_id, props", [
    (4200, "mode", "pet", "setMode", {"mode": "pet"}),                  # Vital 100S
    (4300, "mode", "turbo", "setMode", {"mode": "turbo"}),              # Everest Air
    (4400, "fanSpeed", "3", "setFanSpeed", {"speed": "3"}),             # Core 200S's top speed
    (4600, "fanSpeed", "4", "setFanSpeed", {"speed": "4"}),             # Core 400S published, as before
    (4600, "autoPreference", "quiet", "setAutoPreference", {"preference": "quiet"}),
    (4700, "mode", "auto", "setMode", {"mode": "auto"}),                # states reading None: fixed lists
])
def test_a_purifier_is_sent_what_its_own_lists_hold(rig, dev_id, command, value, action_id, props):
    p, owner, _ = rig
    status, body = call(p, {"deviceId": dev_id, "command": command, "value": value})
    assert status == 202 and body["ok"]
    owner.executeAction.assert_called_once_with(action_id, deviceId=dev_id, props=props, waitUntilDone=False)


@pytest.mark.parametrize("dev_id, command, value, words", [
    (4100, "mode", "pet", "auto, manual and sleep"),         # no lists published: today's, so no pet
    (4600, "mode", "turbo", "auto, manual and sleep"),       # Core 400S has no turbo
    (4200, "mode", "turbo", "auto, manual, sleep and pet"),  # Vital 100S has pet, not turbo
    (4300, "fanSpeed", "4", "1, 2 and 3"),                   # Everest Air has three speeds
    (4400, "mode", "auto", "manual and sleep"),              # Core 200S has no automatic mode
    (4500, "autoPreference", "quiet", "none"),               # LV-PUR131S has no settings for it
    (4700, "mode", "none", "auto, manual and sleep"),        # a state reading None is not a mode
])
def test_a_purifier_is_refused_what_its_own_lists_lack(rig, dev_id, command, value, words):
    """Never trust the page: a value the purifier does not list is refused here,
    saying what it does take, and nothing is passed on."""
    p, owner, _ = rig
    status, body = call(p, {"deviceId": dev_id, "command": command, "value": value})
    assert status == 400 and not body["ok"]
    assert words in body["error"] and value in body["error"]
    owner.executeAction.assert_not_called()


def test_tokens_agree_with_the_air_page():
    """The page sends exactly the commands the handler knows, through
    levoitControl, and its fallback lists and state names are the handler's."""
    plugin = load_plugin_module()
    html = open(os.path.join(PAGES, "levoit.html"), encoding="utf-8").read()
    view = open(os.path.join(PAGES, "levoit-view.js"), encoding="utf-8").read()
    sent = set(re.findall(r'data-cmd="(\w+)"', html)) | set(re.findall(r'data-switch="(\w+)"', html))
    assert sent == set(plugin.LEVOIT_COMMANDS)
    assert "DashUI.message(\"levoitControl\"" in html
    modes = re.search(r"var MODES = \[(.*?)\];", view).group(1)
    assert re.findall(r"\['(\w+)',", modes) == list(plugin.LEVOIT_COMMANDS["mode"][2])
    prefs = re.search(r"var AUTO_PREFS = \[(.*?)\];", view).group(1)
    assert re.findall(r"\['(\w+)',", prefs) == list(plugin.LEVOIT_COMMANDS["autoPreference"][2])
    fans = re.search(r"var FAN_LEVELS = \[(.*?)\];", view).group(1)
    assert [x.strip() for x in fans.split(",")] == list(plugin.LEVOIT_COMMANDS["fanSpeed"][2])
    states = dict(re.findall(r"(\w+): '(supported\w+)'", view))
    assert states == dash_common().LEVOIT_LIST_STATES
    # The page draws each purifier's own lists, never the fixed ones.
    assert "v.modes.map(" in html and "v.fanLevels.map(" in html and "v.autoPrefs.map(" in html
    assert "V.MODES.map(" not in html and "V.FAN_LEVELS.map(" not in html and "V.AUTO_PREFS.map(" not in html


# ── against the Levoit plugin itself ──
# Run where the Levoit clone sits beside this one (the development Mac); CI has
# no Levoit clone and skips them.

def _levoit_file(name):
    path = os.path.join(LEVOIT_SERVER, name)
    if not os.path.isfile(path):
        pytest.skip(f"Levoit clone not beside this one ({LEVOIT_REPO}); checked on the development Mac")
    return path


def _levoit_tuple(name):
    """A tuple constant from levoit_logic.py, read without importing it."""
    import ast
    tree = ast.parse(open(_levoit_file("levoit_logic.py"), encoding="utf-8").read())
    for node in tree.body:
        if isinstance(node, ast.Assign) and any(getattr(t, "id", "") == name for t in node.targets):
            return tuple(str(v) for v in ast.literal_eval(node.value))
    raise AssertionError(f"levoit_logic.{name} not found")


def test_tokens_agree_with_the_levoit_plugin():
    """Every command goes to a Levoit action for its purifiers, in the field that
    action reads. A field may list its values or fill them at run time from the
    chosen purifier (Levoit 1.0.2); either way the action exists."""
    plugin = load_plugin_module()
    root = ET.parse(_levoit_file("Actions.xml")).getroot()
    actions = {a.get("id"): a for a in root.iter("Action")}
    for command, (action_id, prop, allowed) in plugin.LEVOIT_COMMANDS.items():
        assert action_id in actions, command
        assert actions[action_id].get("deviceFilter") == "self.levoitPurifier"
        field = next(f for f in actions[action_id].iter("Field") if f.get("id") == prop)
        lst = field.find("List")
        if lst is not None and lst.get("class") == "self":
            assert lst.get("method"), (command, "a run-time list names its method")
            continue
        offered = {o.get("value") for o in field.iter("Option")}
        assert set(allowed) <= offered, (command, set(allowed) - offered)


def test_every_value_dashboards_allows_is_one_levoit_knows():
    """The fallback lists are values the Levoit plugin itself accepts: its own
    Core 400S lists, and modes it knows."""
    plugin = load_plugin_module()
    assert set(plugin.LEVOIT_COMMANDS["mode"][2]) <= set(_levoit_tuple("MODES"))
    assert plugin.LEVOIT_COMMANDS["fanSpeed"][2] == _levoit_tuple("FAN_LEVELS")
    assert plugin.LEVOIT_COMMANDS["autoPreference"][2] == _levoit_tuple("AUTO_PREFERENCES")


def test_the_list_states_are_the_ones_levoit_publishes():
    """Dashboards reads each purifier's lists from three device states. Once the
    Levoit plugin declares any of them, it must declare all three under these
    names, or the Air page silently falls back to the fixed lists."""
    root = ET.parse(_levoit_file("Devices.xml")).getroot()
    declared = {s.get("id") for s in root.iter("State")}
    wanted = set(dash_common().LEVOIT_LIST_STATES.values())
    if not declared & wanted:
        pytest.skip("this Levoit clone does not publish its lists as device states (1.1.0 does, 1.0.2 and older do not); "
                    f"Dashboards reads {sorted(wanted)}")
    assert wanted <= declared, sorted(wanted - declared)


def test_levoit_flag_is_published(monkeypatch):
    plugin = load_plugin_module()
    p = bare_plugin()
    seen = []

    def present(pid):
        seen.append(pid)
        return pid == LEVOIT
    p._plugin_present = present
    p._sigen_available = lambda: False
    p._companion_scripts_installed = lambda: {}
    p._catalog_published = lambda: False
    flags = p._feature_flags()
    assert flags["levoitAvailable"] is True and LEVOIT in seen
    assert plugin.LEVOIT_PLUGIN_ID == LEVOIT


# ── power and running cost (levoitEnergy) ──
# CliveS, 24-10-2026: priced at Flux's cheap 2-5am rate only, because the house
# runs the purifier from the battery and the battery is filled at that rate.

REAL_SPANS = json.dumps([   # elec_rates_today_json as published on 24-10-2026
    {"value_inc_vat": 25.6271, "valid_from": "2026-10-23T18:00:00Z", "valid_to": "2026-10-24T01:00:00Z"},
    {"value_inc_vat": 15.473, "valid_from": "2026-10-24T01:00:00Z", "valid_to": "2026-10-24T04:00:00Z"},
    {"value_inc_vat": 25.6271, "valid_from": "2026-10-24T04:00:00Z", "valid_to": "2026-10-24T15:00:00Z"},
    {"value_inc_vat": 35.7813, "valid_from": "2026-10-24T15:00:00Z", "valid_to": "2026-10-24T18:00:00Z"},
    {"value_inc_vat": 25.6271, "valid_from": "2026-10-24T18:00:00Z", "valid_to": "2026-10-25T02:00:00Z"},
])


@pytest.fixture
def london(monkeypatch):
    import time as _t
    monkeypatch.setenv("TZ", "Europe/London")
    _t.tzset()
    yield
    monkeypatch.undo()
    _t.tzset()


def cost_module():
    load_plugin_module()                       # puts Server Plugin on sys.path
    import device_cost
    return device_cost


def test_the_cheap_rate_is_the_2_to_5am_band(london):
    C = cost_module()
    assert C.cheap_rate(REAL_SPANS) == (15.473, 120, 300)
    assert C.rate_words(C.cheap_rate(REAL_SPANS)) == "15.5p a unit, the 2am to 5am rate"


@pytest.mark.parametrize("bad", ["", "not json", "[]", json.dumps([{"valid_from": "x"}]), None])
def test_no_usable_rates_means_no_rate(bad):
    assert cost_module().cheap_rate(bad) is None


def test_energy_slices_follow_the_midnight_restart():
    C = cost_module()
    rows = [(100, 0.60), (200, 0.62), (300, 0.62), (400, 0.01), (500, 0.03)]   # midnight between 300 and 400
    assert [round(u, 4) for _, u in C.kwh_slices(rows)] == [0.02, 0.01, 0.02]
    assert C.kwh_between(C.kwh_slices(rows), 350) == 0.03


def test_a_gap_over_midnight_is_not_read_as_one_slice(london):
    C = cost_module()
    import time as _t
    day1 = _t.mktime((2026, 10, 20, 22, 0, 0, 0, 0, -1))
    day2 = _t.mktime((2026, 10, 21, 9, 0, 0, 0, 0, -1))
    rows = [(int(day1), 0.50), (int(day2), 0.60)]       # no readings overnight; 0.60 is since day 2's midnight
    assert C.kwh_slices(rows) == [(int(day2), 0.60)]


def test_cost_pence():
    C = cost_module()
    assert C.cost_pence(0.0705, 15.473) == 1.09
    assert C.cost_pence(0.0705, None) is None and C.cost_pence(None, 15.0) is None


class _Vars(dict):
    def __getitem__(self, key):
        return types.SimpleNamespace(value=dict.__getitem__(self, key))


def energy_rig(monkeypatch, plug_props=True, spans=REAL_SPANS):
    plugin = load_plugin_module()
    p = bare_plugin()
    pur = _dev(4100, "Bedroom Purifier")
    pur.globalProps = {LEVOIT: {"powerPlug": "566451865"} if plug_props else {}}
    plug = _dev(566451865, "Air Purifier Plug", plugin_id="com.clives.indigoplugin.shellydirect", type_id="shellyRelay")
    plug.states = {"energyKwhToday": 0.0705, "powerWatts": 4.2}
    monkeypatch.setattr(plugin.indigo, "devices", _Devices({d.id: d for d in (pur, plug)}), raising=False)
    monkeypatch.setattr(plugin.indigo, "variables", _Vars({"elec_rates_today_json": spans} if spans else {}),
                        raising=False)
    p._evo_reply = lambda payload, status=200: {"status": status, "content": json.dumps(payload)}
    p.logger = MagicMock()
    p._offpath_get = lambda key, producer, ttl, wait=None: ("fresh", producer())
    # Every energy test places its readings between midnight and "now". Run
    # just after midnight (00:02 on 14-Dec-2026) that gap was a minute, a
    # reading of 0.8 kWh in it was rightly judged impossible and dropped, and
    # the test failed. So the clock is pinned to midday on a fixed day, for the
    # plugin and for the test's own arithmetic alike.
    import time as _time
    import sys as _sys
    frozen = _time.mktime((2026, 12, 10, 12, 0, 0, 0, 0, -1))

    class _Noon(datetime):
        @classmethod
        def now(cls, tz=None):
            return datetime.fromtimestamp(frozen, tz)

    monkeypatch.setattr(_time, "time", lambda: frozen)
    monkeypatch.setattr(plugin, "datetime", _Noon)
    monkeypatch.setattr(_sys.modules[__name__], "datetime", _Noon)
    return p


def energy(p, body):
    reply = p.handleLevoitEnergy(FakeAction(json.dumps(body)))
    return reply["status"], json.loads(reply["content"])


def test_energy_today_and_week_at_the_cheap_rate(monkeypatch, london):
    p = energy_rig(monkeypatch)
    import time as _t
    now = _t.time()
    today0 = _t.mktime(datetime.now().replace(hour=0, minute=0, second=0, microsecond=0).timetuple())
    rows = [(int(today0 - 3 * 86400), 0.10), (int(today0 - 3 * 86400 + 600), 0.20),   # 0.1 kWh three days ago
            (int(today0 - 600), 0.65), (int(today0 - 60), 0.70),                        # yesterday: 0.70 in all
            (int(today0 + 0.25 * (now - today0)), 0.30), (int(today0 + 0.5 * (now - today0)), 0.02),
            (int(today0 + 0.75 * (now - today0)), 0.07)]                                 # today: 0.30, plug restarts, 0.07 more
    # (today's rows sit between midnight and now, so the test also holds in the first two hours after midnight)
    p._energy_today_rows = lambda plug_id, start: rows
    status, body = energy(p, {"deviceId": 4100})
    assert status == 200 and body["plug"] == {"id": 566451865, "name": "Air Purifier Plug"}
    # Today from the history, not the plug's 0.0705: the plug restarted, which
    # starts its own counter again (seen live 24-10-2026), so the history's
    # 0.30 before the restart and 0.07 after it is the real figure.
    assert body["today"] == {"kwh": 0.37, "pence": round(0.37 * 15.473, 2)}
    # Yesterday's first reading after a gap is energy since ITS midnight (0.65),
    # then 0.05 more; three days ago adds 0.1.
    # Since 3.73.13 the week's first reading (0.10, with nothing before it) is
    # counted too, as the use since its own midnight; it used to be dropped.
    assert body["week"]["kwh"] == round(0.1 + 0.1 + 0.65 + 0.05 + 0.37, 4)
    assert body["week"]["pence"] == round(body["week"]["kwh"] * 15.473, 2)
    assert body["rate"] == {"pence": 15.47, "words": "15.5p a unit, the 2am to 5am rate"}


def test_energy_says_when_history_starts_part_way_through_the_week(monkeypatch, london):
    p = energy_rig(monkeypatch)
    import time as _t
    p._energy_today_rows = lambda plug_id, start: [(int(_t.time() - 7200), 0.05), (int(_t.time() - 60), 0.07)]
    _, body = energy(p, {"deviceId": 4100})
    assert body["week"]["since"]                     # a weekday and a date


def test_energy_without_history_uses_the_plugs_own_today(monkeypatch):
    p = energy_rig(monkeypatch)
    p._energy_today_rows = lambda plug_id, start: []
    _, body = energy(p, {"deviceId": 4100})
    assert body["today"]["kwh"] == 0.0705 and body["week"] is None


def test_energy_without_a_plug_is_not_an_error(monkeypatch):
    p = energy_rig(monkeypatch, plug_props=False)
    assert energy(p, {"deviceId": 4100}) == (200, {"ok": True, "plug": None})


def test_energy_without_prices_gives_kwh_only(monkeypatch):
    p = energy_rig(monkeypatch, spans=None)
    p._energy_today_rows = lambda plug_id, start: []
    _, body = energy(p, {"deviceId": 4100})
    assert body["today"] == {"kwh": 0.0705, "pence": None} and body["rate"] is None and body["week"] is None


def test_energy_refuses_other_devices(monkeypatch):
    p = energy_rig(monkeypatch)
    assert energy(p, {"deviceId": 566451865})[0] == 400
    assert energy(p, {"deviceId": "x"})[0] == 400
    assert energy(p, {"deviceId": 1})[0] == 404


def test_energy_action_is_declared_and_the_page_uses_it():
    root = ET.parse(os.path.join(HERE, "..", "Dashboards.indigoPlugin", "Contents", "Server Plugin",
                                 "Actions.xml")).getroot()
    action = next(a for a in root.iter("Action") if a.get("id") == "levoitEnergy")
    assert action.get("uiPath") == "hidden" and action.find("CallbackMethod").text == "handleLevoitEnergy"
    html = open(os.path.join(PAGES, "levoit.html"), encoding="utf-8").read()
    assert 'DashUI.message("levoitEnergy"' in html and "function energyBlock(v)" in html


def test_a_plug_first_logged_today_does_not_read_nought(monkeypatch, london):
    """3.73.13: the first reading has nothing before it and was dropped, so a new
    plug, or one logged again after a gap, showed 0 kWh on its first day."""
    p = energy_rig(monkeypatch)
    import time as _t
    now = _t.time()
    today0 = _t.mktime(datetime.now().replace(hour=0, minute=0, second=0, microsecond=0).timetuple())
    mid = int(today0 + 0.5 * (now - today0))
    p._energy_today_rows = lambda plug_id, start: [(mid, 0.8)]            # the only row there is
    _, body = energy(p, {"deviceId": 4100})
    assert body["today"]["kwh"] == 0.8
    assert body["week"]["kwh"] == 0.8 and body["week"]["since"]


def test_the_higher_of_the_two_counts_is_todays(monkeypatch, london):
    """The logged count can fall short after a gap in the logging, the plug's own
    after a restart. The logged one used to win even when it was the lower."""
    p = energy_rig(monkeypatch)
    import time as _t
    now = _t.time()
    today0 = _t.mktime(datetime.now().replace(hour=0, minute=0, second=0, microsecond=0).timetuple())
    # Logged: 0.02 then 0.03 today (0.03 in all). The plug itself says 0.0705.
    p._energy_today_rows = lambda plug_id, start: [(int(today0 - 600), 0.5),
        (int(today0 + 0.4 * (now - today0)), 0.02), (int(today0 + 0.6 * (now - today0)), 0.03)]
    _, body = energy(p, {"deviceId": 4100})
    assert body["today"]["kwh"] == 0.0705
    # Yesterday's one reading (0.5 by ten to midnight) is in the week as well.
    assert body["week"]["kwh"] == round(0.5 + 0.0705, 4), "and the week is not left short of today"


def test_a_first_reading_that_cannot_be_a_days_use_is_left_out():
    import device_cost as C
    midnight = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0).timestamp()
    assert C.first_reading_slice([(midnight + 3600, 0.8)], midnight) == (int(midnight + 3600), 0.8)
    assert C.first_reading_slice([(midnight + 3600, 3682.0)], midnight) is None      # a lifetime total, or Wh
    assert C.first_reading_slice([(midnight - 600, 0.8)], midnight) is None          # before the window: the starting line
    assert C.first_reading_slice([(midnight + 3600, 0.0)], midnight) is None
    assert C.first_reading_slice([], midnight) is None
