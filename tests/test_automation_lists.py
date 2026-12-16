#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_automation_lists.py
# Description: The Automation page's server side (3.102.0): schedules and
#              triggers said in words from the fields Indigo gives, never a
#              guessed detail; a missing device or variable said as missing;
#              a plugin event named from its Events.xml; objects not shown in
#              remote clients left out; long values cut and marked; the
#              message is hidden, read only, and hides a failure's detail.
#              Names and ids are made up.
# Author:      CliveS & Claude Opus 5.5
# Date:        15-12-2026
# Version:     1.2 (3.103.0: the buttons: run, switch on and off, the PIN checked by the plugin)
#              1.1 (the review: untimed schedules, repeating timers, missing devices, the cache, bad rows)
import json
from datetime import datetime
from types import SimpleNamespace
from unittest.mock import MagicMock

from conftest import bare_plugin, load_plugin_module

plugin = load_plugin_module()
import automation_lists as A   # noqa: E402


# ── schedules ──
def test_schedule_words():
    w = A.schedule_when
    assert w("indigo.kDateType.EveryDay", "indigo.kTimeType.Absolute", datetime(2000, 1, 1, 0, 30)) == "Every day at 12:30am."
    assert w("EveryDay", "Absolute", datetime(2000, 1, 1, 0, 0)) == "Every day at midnight."
    assert w("EveryDay", "Absolute", datetime(2000, 1, 1, 12, 0)) == "Every day at noon."
    assert w("EveryDay", "Absolute", datetime(2000, 1, 1, 21, 5)) == "Every day at 9:05pm."
    assert w("EveryDay", "Sunset") == "Every day at sunset."
    assert w("EveryDay", "Sunrise", sunDelta=-1800) == "Every day 30 minutes before sunrise."
    assert w("EveryDay", "Sunset", sunDelta=3600) == "Every day 1 hour after sunset."
    assert w("EveryDay", "Sunset", sunDelta=60) == "Every day 1 minute after sunset."
    assert w("Absolute", "Absolute", datetime(2000, 1, 1, 10, 0), datetime(2025, 6, 1)) == "Once, on 1 June 2025 at 10am."
    assert w("EveryDay", "Countdown") == "On a repeating timer."
    assert w("Absolute", "Countdown", absoluteDate=datetime(2025, 6, 1)) == "On a repeating timer."
    assert w("DaysOfWeek", "Countdown") == "On a repeating timer, on chosen days of the week."
    assert w("EveryDay", "Sunset", sunDelta=20) == "Every day at sunset."   # under half a minute is at sunset
    # Indigo's unset time is datetime(1, 1, 1): no time, never midnight in the year 1
    assert w("EveryDay", "Absolute", datetime(1, 1, 1)) == "Every day."
    assert w("Absolute", "Absolute", datetime(1, 1, 1), datetime(1, 1, 1)) == "Once."


def test_schedule_words_never_invent_a_detail():
    # Indigo does not say which days, nor how long a timer waits, nor (reliably)
    # how random the randomness is: the words must not name them.
    assert A.schedule_when("DaysOfWeek", "Absolute", datetime(2000, 1, 1, 8, 0)) == "On chosen days of the week at 8am."
    assert A.schedule_when("DaysOfMonth", "Absolute", datetime(2000, 1, 1, 8, 0)) == "On chosen days of the month at 8am."
    random = A.schedule_when("EveryDay", "Sunset", randomizeBy=1800)
    assert random == "Every day at sunset, at a slightly random time." and not any(c.isdigit() for c in random)
    assert A.schedule_when("Weird", "Odd") == "On its own timetable."
    assert A.schedule_when("EveryDay", "Absolute", None) == "Every day."
    assert A.schedule_when("EveryDay", "Sunset", sunDelta="x", randomizeBy="y") == "Every day at sunset."


# ── triggers ──
class Coll(dict):
    def __init__(self, items=(), folders=()):
        super().__init__({o.id: o for o in items})
        self.folders = list(folders)

    def __iter__(self):
        return iter(list(self.values()))


def _ind(devices=(), variables=(), schedules=(), triggers=(), plugins=None, vfolders=(), sfolders=(), tfolders=()):
    plugins = plugins or {}

    def get_plugin(pid):
        if pid not in plugins:
            raise KeyError(pid)
        return plugins[pid]
    return SimpleNamespace(devices=Coll(devices), variables=Coll(variables, vfolders),
                           schedules=Coll(schedules, sfolders), triggers=Coll(triggers, tfolders),
                           server=SimpleNamespace(getPlugin=get_plugin))


def _mk(kind, **kw):
    cls = type(kind, (), {})
    o = cls()
    base = dict(id=1, name="x", folderId=0, enabled=True, remoteDisplay=True, description="")
    base.update(kw)
    for k, v in base.items():
        setattr(o, k, v)
    return o


def test_trigger_words(tmp_path):
    dev = SimpleNamespace(id=10, name="Hall Door")
    var = SimpleNamespace(id=20, name="Lux_Level")
    folder = tmp_path / "Thing.indigoPlugin" / "Contents" / "Server Plugin"
    folder.mkdir(parents=True)
    (folder / "Events.xml").write_text('<Events><Event id="groupChanged"><Name>Thing: Group Changed</Name></Event>'
                                       '<Event id="lowBattery"><Name>Battery is low</Name></Event></Events>')
    plug = SimpleNamespace(pluginDisplayName="Thing", pluginFolderPath=str(tmp_path / "Thing.indigoPlugin"))
    ind = _ind(devices=[dev], variables=[var], plugins={"com.x.thing": plug})
    n = A.Namer(ind)
    tw = A.trigger_when
    assert tw(_mk("DeviceStateChangeTrigger", deviceId=10, stateSelector="sensorValue",
                  stateChangeType="indigo.kStateChange.BecomesEqual", stateValue="Open"), n) \
        == "When Hall Door's sensorValue becomes \"Open\"."
    assert tw(_mk("DeviceStateChangeTrigger", deviceId=10, stateSelector="onOffState",
                  stateChangeType="BecomesTrue", stateValue=""), n) == "When Hall Door turns on."
    assert tw(_mk("DeviceStateChangeTrigger", deviceId=10, stateSelector="onOffState",
                  stateChangeType="BecomesFalse", stateValue=""), n) == "When Hall Door turns off."
    assert tw(_mk("DeviceStateChangeTrigger", deviceId=10, stateSelector="batteryLevel",
                  stateChangeType="BecomesLessThan", stateValue="20"), n) == "When Hall Door's batteryLevel goes below \"20\"."
    assert tw(_mk("DeviceStateChangeTrigger", deviceId=99, stateSelector="contact",
                  stateChangeType="Changes", stateValue=""), n) == "When the contact of a device that is no longer in the house changes."
    assert tw(_mk("DeviceStateChangeTrigger", deviceId=99, stateSelector="onOffState",
                  stateChangeType="BecomesTrue", stateValue=""), n) == "When a device that is no longer in the house turns on."
    assert tw(_mk("DeviceStateChangeTrigger", deviceId=10, stateSelector="onOffState",
                  stateChangeType="Changes", stateValue=""), n) == "When Hall Door turns on or off."
    # the documents allow an enum for the state
    assert tw(_mk("DeviceStateChangeTrigger", deviceId=10, stateSelector="indigo.kStateSelector.OnOffState",
                  stateChangeType="BecomesTrue", stateValue=""), n) == "When Hall Door turns on."
    assert tw(_mk("VariableValueChangeTrigger", variableId=20, variableChangeType="BecomesFalse", variableValue=""), n) \
        == "When the variable Lux_Level becomes false."
    assert tw(_mk("VariableValueChangeTrigger", variableId=21, variableChangeType="Changes", variableValue=""), n) \
        == "When a variable that is no longer in the house changes."
    assert tw(_mk("ServerStartupTrigger"), n) == "When the server starts."
    # the plugin's own event name, without its name said twice
    assert tw(_mk("PluginEventTrigger", pluginId="com.x.thing", pluginTypeId="groupChanged"), n) \
        == "When Thing reports: Group Changed."
    assert tw(_mk("PluginEventTrigger", pluginId="com.x.thing", pluginTypeId="lowBattery"), n) \
        == "When Thing reports: Battery is low."
    # no Events.xml entry, or no plugin: the id in words
    assert tw(_mk("PluginEventTrigger", pluginId="com.x.thing", pluginTypeId="doorLeftOpen"), n) \
        == "When Thing reports: door left open."
    assert tw(_mk("PluginEventTrigger", pluginId="com.gone", pluginTypeId="invalidLimit"), n) \
        == "When com.gone reports: invalid limit."
    assert tw(_mk("EmailReceivedTrigger"), n) == "On email received."
    assert A.change_words("SomethingNew", "") == "changes (SomethingNew)"
    assert A._split_words("URLChanged") == "url changed" and A._split_words("invalidLimit") == "invalid limit"
    assert A._split_words("zone2Low") == "zone2 low" and A._split_words("door_left_open") == "door left open"


def test_events_xml_is_read_once_until_it_changes(tmp_path, monkeypatch):
    path = tmp_path / "Events.xml"
    path.write_text('<Events><Event id="a"><Name>First</Name></Event></Events>')
    A._EVENT_CACHE.clear()
    reads = []
    real = A.ET.parse
    monkeypatch.setattr(A.ET, "parse", lambda p: reads.append(p) or real(p))
    assert A._event_names(str(path)) == {"a": "First"}
    assert A._event_names(str(path)) == {"a": "First"} and len(reads) == 1
    import os
    path.write_text('<Events><Event id="a"><Name>Second</Name></Event></Events>')
    os.utime(path, (1, 2_000_000_000))
    assert A._event_names(str(path)) == {"a": "Second"} and len(reads) == 2
    assert A._event_names(str(tmp_path / "missing.xml")) == {}


def test_build_lists_reads_every_kind_and_leaves_out_what_is_hidden():
    big = "y" * (A.VALUE_MAX + 5)
    variables = [
        _mk("Variable", id=1, name="b_var", folderId=7, value="on", readOnly=True),
        _mk("Variable", id=2, name="a_var", folderId=0, value=big, readOnly=False),
        _mk("Variable", id=3, name="secret_var", folderId=0, value="x", readOnly=False, remoteDisplay=False),
        _mk("Variable", id=4, name="none_var", folderId=0, value=None, readOnly=False),
    ]
    schedules = [_mk("Schedule", id=5, name="Lock clock", folderId=8, dateType="EveryDay", timeType="Absolute",
                     absoluteTime=datetime(2000, 1, 1, 0, 30), absoluteDate=None, sunDelta=0, randomizeBy=0,
                     nextExecution=datetime(2026, 12, 16, 0, 30)),
                 _mk("Schedule", id=6, name="Holiday", folderId=8, enabled=False, dateType="Absolute",
                     timeType="Absolute", absoluteTime=datetime(2000, 1, 1, 10, 0), absoluteDate=datetime(2025, 6, 1),
                     sunDelta=0, randomizeBy=0, nextExecution=None)]
    untimed = _mk("Schedule", id=12, name="Untimed", folderId=8, dateType="EveryDay", timeType="Absolute",
                  absoluteTime=datetime(1, 1, 1), absoluteDate=datetime(1, 1, 1), sunDelta=0, randomizeBy=0,
                  nextExecution=datetime(1, 1, 1))
    schedules.append(untimed)
    # a schedule whose next run cannot be read keeps its row
    shy = _mk("ShySchedule", id=13, name="Shy", folderId=8, dateType="EveryDay", timeType="Sunset",
              absoluteTime=None, absoluteDate=None, sunDelta=0, randomizeBy=0)
    type(shy).nextExecution = property(lambda s: 1 / 0)
    schedules.append(shy)
    # a variable that cannot be read is counted, not a crash
    bad_var = _mk("BadVariable", id=14, name="bad", folderId=0, readOnly=False)
    type(bad_var).value = property(lambda s: 1 / 0)
    variables.append(bad_var)
    triggers = [_mk("ServerStartupTrigger", id=9, name="Start up", folderId=0),
                _mk("BrokenTrigger", id=11, name="Odd one", folderId=0)]
    # an attribute that raises is said, not a crash
    type(triggers[1]).__name__ = "DeviceStateChangeTrigger"
    type(triggers[1]).stateSelector = property(lambda s: 1 / 0)
    ind = _ind(variables=variables, schedules=schedules, triggers=triggers,
               vfolders=[SimpleNamespace(id=7, name="Kitchen")], sfolders=[SimpleNamespace(id=8, name="Lock")])
    out = A.build_lists(ind)
    assert out["hidden"] == 1 and out["unread"] == 1
    assert [v["name"] for v in out["variables"]] == ["a_var", "none_var", "b_var"]   # no folder first, then by folder
    a = out["variables"][0]
    assert a["cut"] is True and len(a["value"]) == A.VALUE_MAX
    assert out["variables"][1]["value"] == ""
    assert out["variables"][2] == {"id": 1, "name": "b_var", "folder": "Kitchen", "value": "on", "cut": False,
                                   "readOnly": True, "description": ""}
    s = {r["name"]: r for r in out["schedules"]}
    assert s["Lock clock"]["when"] == "Every day at 12:30am." and s["Lock clock"]["next"] == "2026-12-16T00:30:00"
    assert s["Holiday"]["enabled"] is False and s["Holiday"]["next"] is None and s["Lock clock"]["folder"] == "Lock"
    assert s["Untimed"]["when"] == "Every day." and s["Untimed"]["next"] is None
    assert s["Shy"]["when"] == "Every day at sunset." and s["Shy"]["next"] is None
    t = {r["name"]: r for r in out["triggers"]}
    assert t["Start up"]["when"] == "When the server starts."
    assert t["Odd one"]["when"] == "On an event this page cannot put into words."
    json.dumps(out)   # the reply must serialise


# ── the message ──
class Action:
    def __init__(self, body):
        self.props = {"request_body": json.dumps(body), "headers": {"Content-Type": "application/json"}}


def test_the_message_answers_and_hides_a_failures_detail(monkeypatch):
    p = bare_plugin()
    p.logger = MagicMock()
    monkeypatch.setattr(A, "build_lists", lambda ind: {"variables": [], "schedules": [], "triggers": [], "hidden": 0})
    r = p.handleAutomationLists(Action({}))
    body = json.loads(r["content"])
    assert r["status"] == 200 and body["ok"] is True and body["variables"] == []

    def boom(ind):
        raise RuntimeError("secret detail /Users/x")
    monkeypatch.setattr(A, "build_lists", boom)
    body = json.loads(p.handleAutomationLists(Action({}))["content"])
    assert body["ok"] is False and "secret detail" not in body["error"]
    assert "secret detail" in str(p.logger.error.call_args)


def test_the_message_is_declared_hidden():
    import xml.etree.ElementTree as ET
    root = ET.parse(plugin.__file__.replace("plugin.py", "Actions.xml")).getroot()
    act = [a for a in root.findall("Action") if a.get("id") == "automationLists"]
    assert act and act[0].get("uiPath") == "hidden" and act[0].findtext("CallbackMethod") == "handleAutomationLists"


def test_the_lists_message_changes_nothing():
    import inspect
    src = inspect.getsource(plugin.Plugin.handleAutomationLists)
    assert "changes_state=True" not in src
    lsrc = inspect.getsource(A.build_lists) + inspect.getsource(A.trigger_when) + inspect.getsource(A.schedule_when)
    for word in ("replaceOnServer", "updateValue", "execute(", "enable(", "delete("):
        assert word not in lsrc, word


# ── the buttons (3.103.0) ──
class _NS:
    """indigo.schedule / indigo.trigger: records what was asked of it."""
    def __init__(self, coll, refuse=False):
        self.coll, self.calls, self.refuse = coll, [], refuse

    def execute(self, ident):
        self.calls.append(("execute", ident))

    def enable(self, ident, value):
        self.calls.append(("enable", ident, value))
        if not self.refuse:
            self.coll[ident].enabled = value


def _ctl_ind(refuse=False):
    s = _mk("Schedule", id=5, name="Morning", enabled=True)
    hid = _mk("Schedule", id=6, name="Hidden", remoteDisplay=False)
    t = _mk("Trigger", id=7, name="Door", enabled=False)
    ind = _ind(schedules=[s, hid], triggers=[t])
    ind.schedule = _NS(ind.schedules, refuse)
    ind.trigger = _NS(ind.triggers, refuse)
    return ind


def test_control_runs_and_switches():
    ind = _ctl_ind()
    r, line = A.control(ind, "schedule", 5, "run")
    assert r["ok"] and ind.schedule.calls == [("execute", 5)] and line == "ran the schedule 'Morning'"
    r, line = A.control(ind, "trigger", "7", "on")      # the page may send the id as a string
    assert r == {"ok": True, "enabled": True, "id": 7} and ind.trigger.calls == [("enable", 7, True)]
    assert line == "switched the trigger 'Door' on"
    r, line = A.control(ind, "trigger", 7, "on")        # already on: nothing sent, nothing logged
    assert r["unchanged"] and line is None and len(ind.trigger.calls) == 1
    r, line = A.control(ind, "schedule", 5, "off")
    assert r["enabled"] is False and ind.schedules[5].enabled is False


def test_control_refuses_what_the_page_never_offers():
    ind = _ctl_ind()
    for kind, ident, op in (("variable", 5, "run"), ("actionGroup", 5, "run"), ("schedule", 5, "delete"),
                            ("schedule", "x", "run"), ("schedule", None, "run")):
        r, line = A.control(ind, kind, ident, op)
        assert r["ok"] is False and line is None, (kind, ident, op)
    r, _ = A.control(ind, "schedule", 99, "run")
    assert r["ok"] is False and r.get("gone") and "no longer" in r["error"]
    r, _ = A.control(ind, "schedule", 6, "run")          # set not to show in remote clients
    assert r["ok"] is False and "remote clients" in r["error"]
    assert ind.schedule.calls == [] and ind.trigger.calls == []


def test_indigo_own_schedules_are_never_listed_or_touched():
    own = _mk("Schedule", id=8, name="_internal_sunrise_")
    ind = _ind(schedules=[own, _mk("Schedule", id=9, name="Mine", autoDelete=True)])
    ind.schedule = _NS(ind.schedules)
    out = A.build_lists(ind)
    assert [r["name"] for r in out["schedules"]] == ["Mine"] and out["hidden"] == 0
    assert out["schedules"][0]["autoDelete"] is True
    for op in A.OPS:
        r, line = A.control(ind, "schedule", 8, op)
        assert r["ok"] is False and line is None
    assert ind.schedule.calls == []


def test_control_says_when_indigo_did_not_switch():
    ind = _ctl_ind(refuse=True)
    r, line = A.control(ind, "schedule", 5, "off")
    assert r["ok"] is False and r["enabled"] is True and line is None


class HAction(Action):
    def __init__(self, body, device=None, ctype="application/json"):
        super().__init__(body)
        self.props["headers"] = {"Content-Type": ctype}
        if device is not None:
            self.props["headers"]["X-Dashboards-Device"] = device


def _ctl_plugin(monkeypatch, pin=""):
    p = bare_plugin()
    p.logger = MagicMock()
    p.control_pin = pin
    ind = _ctl_ind()
    monkeypatch.setattr(plugin, "indigo", ind, raising=False)
    said = []
    monkeypatch.setattr(plugin, "log", lambda m, level="INFO": said.append(m))
    return p, ind, said


def test_the_control_message_runs_and_logs_who(monkeypatch):
    p, ind, said = _ctl_plugin(monkeypatch)
    r = p.handleAutomationControl(HAction({"kind": "schedule", "id": 5, "op": "run"}, "Clive%27s%20iPhone"))
    assert json.loads(r["content"])["ok"] is True and ind.schedule.calls == [("execute", 5)]
    assert said == ["[Automation] From Clive's iPhone, the Automation page ran the schedule 'Morning'"]
    p.handleAutomationControl(HAction({"kind": "trigger", "id": 7, "op": "on"}))
    assert said[-1] == "[Automation] The Automation page switched the trigger 'Door' on"


def test_the_control_message_checks_the_pin_itself(monkeypatch):
    p, ind, said = _ctl_plugin(monkeypatch, pin="4321")
    for wrong in (None, "", "1234"):
        p._pin_locked_until = 0
        body = json.loads(p.handleAutomationControl(
            HAction({"kind": "schedule", "id": 5, "op": "run", "pin": wrong}))["content"])
        assert body["ok"] is False and body["pinWrong"] is True
    assert ind.schedule.calls == [] and said == []
    # the half-second lockout holds even the right PIN back, without calling it wrong
    body = json.loads(p.handleAutomationControl(
        HAction({"kind": "schedule", "id": 5, "op": "run", "pin": "4321"}))["content"])
    assert body["pinBusy"] is True and "pinWrong" not in body and ind.schedule.calls == []
    p._pin_locked_until = 0
    body = json.loads(p.handleAutomationControl(
        HAction({"kind": "schedule", "id": 5, "op": "run", "pin": "4321"}))["content"])
    assert body["ok"] is True and ind.schedule.calls == [("execute", 5)]


def test_the_control_message_wants_json_and_hides_a_failure(monkeypatch):
    p, ind, said = _ctl_plugin(monkeypatch)
    r = p.handleAutomationControl(HAction({"kind": "schedule", "id": 5, "op": "run"}, ctype="text/plain"))
    assert r["status"] == 415 and ind.schedule.calls == []

    def boom(*a):
        raise RuntimeError("secret detail /Users/x")
    monkeypatch.setattr(A, "control", boom)
    body = json.loads(p.handleAutomationControl(HAction({"kind": "schedule", "id": 5, "op": "run"}))["content"])
    assert body["ok"] is False and "secret" not in body["error"]


def test_the_lists_say_whether_a_pin_is_asked(monkeypatch):
    p = bare_plugin()
    monkeypatch.setattr(A, "build_lists", lambda ind: {"variables": [], "schedules": [], "triggers": [], "hidden": 0})
    assert json.loads(p.handleAutomationLists(Action({}))["content"])["pin"] is False
    p.control_pin = "1"
    assert json.loads(p.handleAutomationLists(Action({}))["content"])["pin"] is True
    p.control_pin = "8642"
    assert "8642" not in p.handleAutomationLists(Action({}))["content"]


def test_the_control_message_is_declared_hidden():
    import xml.etree.ElementTree as ET
    root = ET.parse(plugin.__file__.replace("plugin.py", "Actions.xml")).getroot()
    act = [a for a in root.findall("Action") if a.get("id") == "automationControl"]
    assert act and act[0].get("uiPath") == "hidden" and act[0].findtext("CallbackMethod") == "handleAutomationControl"
