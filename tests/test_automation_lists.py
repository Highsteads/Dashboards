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
# Version:     1.3 (review 16-12-2026: door codes scrubbed from names, a bad trigger row,
#              hidden schedules and triggers, names looked up once, a bad id, the log lines)
#              1.2 (3.103.0: the buttons: run, switch on and off, the PIN checked by the plugin)
#              1.1 (the review: untimed schedules, repeating timers, missing devices, the cache, bad rows)
import json
import time
from datetime import datetime, timezone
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
        == "When Hall Door's sensor value becomes \"Open\"."
    assert tw(_mk("DeviceStateChangeTrigger", deviceId=10, stateSelector="onOffState",
                  stateChangeType="BecomesTrue", stateValue=""), n) == "When Hall Door turns on."
    assert tw(_mk("DeviceStateChangeTrigger", deviceId=10, stateSelector="onOffState",
                  stateChangeType="BecomesFalse", stateValue=""), n) == "When Hall Door turns off."
    assert tw(_mk("DeviceStateChangeTrigger", deviceId=10, stateSelector="batteryLevel",
                  stateChangeType="BecomesLessThan", stateValue="20"), n) == "When Hall Door's battery level goes below \"20\"."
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
    assert s["Untimed"]["when"] == "Every day." and s["Untimed"]["next"] is None and s["Untimed"]["nextAt"] is None
    assert s["Lock clock"]["nextAt"] == int(datetime(2026, 12, 16, 0, 30).timestamp())
    assert s["Holiday"]["once"] == "2025-06-01T10:00" and s["Lock clock"]["once"] is None and s["Shy"]["nextAt"] is None
    assert s["Shy"]["when"] == "Every day at sunset." and s["Shy"]["next"] is None
    t = {r["name"]: r for r in out["triggers"]}
    assert t["Start up"]["when"] == "When the server starts."
    assert t["Odd one"]["when"] == "On an event this page cannot put into words."
    json.dumps(out)   # the reply must serialise


def test_a_run_in_the_hour_that_comes_twice_is_the_one_still_to_come(monkeypatch):
    """1:30am on 31 October 2027 is 00:30Z in summer time and 01:30Z after it."""
    monkeypatch.setenv("TZ", "Europe/London")
    time.tzset()
    try:
        run, z = datetime(2027, 10, 31, 1, 30), lambda h, m: datetime(2027, 10, 31, h, m, tzinfo=timezone.utc).timestamp()
        assert A._moment(run, z(0, 10)) == z(0, 30)      # 1:10 the first time
        assert A._moment(run, z(0, 50)) == z(1, 30)      # 1:50 the first time
        assert A._moment(run, z(1, 50)) == z(0, 30)      # both have gone
        assert A._moment(datetime(2027, 7, 1, 7, 0), z(0, 0)) == datetime(2027, 7, 1, 6, 0, tzinfo=timezone.utc).timestamp()
        assert A._moment(None) is None and A._moment(datetime(1, 1, 1)) is None
    finally:
        monkeypatch.undo()
        time.tzset()


def test_the_date_of_a_schedule_that_runs_once():
    def once(**k):
        return A._once(SimpleNamespace(**dict(dict(dateType="Absolute", timeType="Absolute", absoluteDate=datetime(2026, 6, 6),
                                                   absoluteTime=datetime(2000, 1, 1, 13, 0)), **k)))
    assert once() == "2026-06-06T13:00"
    assert once(timeType="Sunset") == "2026-06-06" and once(absoluteTime=datetime(1, 1, 1)) == "2026-06-06"
    assert once(timeType="Countdown") is None and once(dateType="EveryDay") is None and once(absoluteDate=datetime(1, 1, 1)) is None


# ── the message ──
class Action:
    def __init__(self, body):
        self.props = {"request_body": json.dumps(body), "headers": {"Content-Type": "application/json"}}


def test_the_message_answers_and_hides_a_failures_detail(monkeypatch):
    p = bare_plugin()
    p.logger = MagicMock()
    monkeypatch.setattr(A, "build_lists", lambda ind, **k: {"variables": [], "schedules": [], "triggers": [], "hidden": 0})
    r = p.handleAutomationLists(Action({}))
    body = json.loads(r["content"])
    assert r["status"] == 200 and body["ok"] is True and body["variables"] == []

    def boom(ind, **k):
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
    # review 16-12-2026: a switch Indigo did not make is logged, with ok False
    assert r["ok"] is False and r["enabled"] is True
    assert line == "asked Indigo to switch the schedule 'Morning' off, but it is still on"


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

    def boom(*a, **k):
        raise RuntimeError("secret detail /Users/x")
    monkeypatch.setattr(A, "control", boom)
    body = json.loads(p.handleAutomationControl(HAction({"kind": "schedule", "id": 5, "op": "run"}))["content"])
    assert body["ok"] is False and "secret" not in body["error"]


def test_the_lists_say_whether_a_pin_is_asked(monkeypatch):
    p = bare_plugin()
    monkeypatch.setattr(A, "build_lists", lambda ind, **k: {"variables": [], "schedules": [], "triggers": [], "hidden": 0})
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


# ── review 16-12-2026 ──
CODE_TRIGGER = "Lock Jane Front Door Unlock Code (3) 4471"


def test_door_codes_never_reach_the_lists_or_the_log(monkeypatch):
    """Finding 7: a door-code trigger's name goes through the same scrub as
    the System page (_safe_automation_name), in the lists and the log line."""
    p, ind, said = _ctl_plugin(monkeypatch)
    t = _mk("Trigger", id=8, name=CODE_TRIGGER, enabled=True)
    ind.triggers[8] = t
    body = json.loads(p.handleAutomationLists(Action({}))["content"])
    names = [r["name"] for r in body["triggers"]]
    assert "Lock Jane Front Door Unlock Code (3)" in names
    assert "4471" not in p.handleAutomationLists(Action({}))["content"]
    p.handleAutomationControl(HAction({"kind": "trigger", "id": 8, "op": "run"}))
    p.handleAutomationControl(HAction({"kind": "trigger", "id": 8, "op": "off"}))
    assert said and all("4471" not in m for m in said), said
    assert "ran the trigger 'Lock Jane Front Door Unlock Code (3)'" in said[0]


def test_one_unreadable_trigger_costs_only_itself():
    good = _mk("ServerStartupTrigger", id=1, name="Start up")
    bad = _mk("ServerStartupTrigger", id=2, name="x")
    type(bad).name = property(lambda s: 1 / 0)
    out = A.build_lists(_ind(triggers=[good, bad]))
    assert [r["name"] for r in out["triggers"]] == ["Start up"] and out["unread"] == 1


def test_hidden_schedules_and_triggers_are_left_out():
    sch = [_mk("Schedule", id=5, name="Shown sched", dateType="EveryDay", timeType="Sunset", absoluteTime=None,
               absoluteDate=None, sunDelta=0, randomizeBy=0, nextExecution=None),
           _mk("Schedule", id=6, name="Hidden sched", remoteDisplay=False, dateType="EveryDay", timeType="Sunset",
               absoluteTime=None, absoluteDate=None, sunDelta=0, randomizeBy=0, nextExecution=None)]
    trg = [_mk("ServerStartupTrigger", id=7, name="Shown trig"),
           _mk("ServerStartupTrigger", id=8, name="Hidden trig", remoteDisplay=False)]
    var = [_mk("Variable", id=9, name="hidden_var", value="x", remoteDisplay=False)]
    out = A.build_lists(_ind(schedules=sch, triggers=trg, variables=var))
    assert out["hidden"] == 3
    assert [r["name"] for r in out["schedules"]] == ["Shown sched"]
    assert [r["name"] for r in out["triggers"]] == ["Shown trig"]
    assert "Hidden" not in json.dumps(out)


def test_device_and_variable_names_are_looked_up_once_a_call():
    """Finding 35: fifty triggers on one device were fifty lookups; the
    variable loop's names are reused."""
    class Counting(Coll):
        reads = 0

        def __getitem__(self, k):
            type(self).reads += 1
            return super().__getitem__(k)
    devs = Counting([SimpleNamespace(id=10, name="Hall Door")])
    var = _mk("Variable", id=20, name="Lux_Level", value="1")
    vars_ = Counting([var])
    trg = [_mk("DeviceStateChangeTrigger", id=100 + i, name=f"t{i}", deviceId=10, stateSelector="onOffState",
               stateChangeType="BecomesTrue", stateValue="") for i in range(20)]
    trg += [_mk("VariableValueChangeTrigger", id=200 + i, name=f"v{i}", variableId=20,
                variableChangeType="Changes", variableValue="") for i in range(20)]
    ind = _ind(triggers=trg)
    ind.devices, ind.variables = devs, vars_
    out = A.build_lists(ind)
    assert len(out["triggers"]) == 40 and out["unread"] == 0
    assert Counting.reads == 1, Counting.reads      # the one device read; the variable came from its loop
    assert all(r["when"] in ("When Hall Door turns on.", "When the variable Lux_Level changes.")
               for r in out["triggers"])


def test_a_repeating_timer_with_no_date_type_adds_nothing():
    assert A.schedule_when(None, "Countdown") == "On a repeating timer."
    assert A.schedule_when("Weird", "Countdown") == "On a repeating timer."
    assert A.schedule_when("DaysOfMonth", "Countdown") == "On a repeating timer, on chosen days of the month."


def test_a_state_is_said_in_words_and_an_input_by_number():
    n = A.Namer(_ind(devices=[SimpleNamespace(id=10, name="Hall")]))
    tw = A.trigger_when
    assert tw(_mk("DeviceStateChangeTrigger", deviceId=10, stateSelector="indigo.kStateSelector.TemperatureInput",
                  stateSelectorIndex=1, stateChangeType="BecomesGreaterThan", stateValue="20"), n) \
        == "When Hall's temperature input 2 goes above \"20\"."
    assert tw(_mk("DeviceStateChangeTrigger", deviceId=10, stateSelector="brightnessLevel", stateSelectorIndex=3,
                  stateChangeType="Changes", stateValue=""), n) == "When Hall's brightness level changes."


def test_a_bad_id_is_no_such_object():
    """Findings 64 and 84: infinity raised OverflowError past the guard; a
    float was cut to a whole number."""
    ind = _ctl_ind()
    for bad in (float("inf"), float("nan"), 1e999, 5.9, 5.0, True, -5, 0, "5.0", "inf", [5], {"a": 1}):
        r, line = A.control(ind, "schedule", bad, "run")
        assert r == {"ok": False, "error": "no such schedule"} and line is None, bad
    assert ind.schedule.calls == []
    r, _ = A.control(ind, "schedule", " 5 ", "run")
    assert r["ok"] is True


def test_an_infinite_id_in_the_request_is_refused_cleanly(monkeypatch):
    p, ind, said = _ctl_plugin(monkeypatch)
    act = HAction({})
    act.props["request_body"] = '{"kind": "schedule", "id": Infinity, "op": "run"}'
    r = p.handleAutomationControl(act)
    body = json.loads(r["content"])
    assert r["status"] == 200 and body["error"] == "no such schedule"
    assert not p.logger.error.called and ind.schedule.calls == []


def test_only_indigos_own_schedules_are_refused_as_its_own():
    """Finding 85: a trigger named _internal_... is listed, so it can be pressed."""
    t = _mk("Trigger", id=3, name="_internal_thing", enabled=True)
    s = _mk("Schedule", id=4, name="_internal_sunset_")
    ind = _ind(triggers=[t], schedules=[s])
    ind.trigger, ind.schedule = _NS(ind.triggers), _NS(ind.schedules)
    assert [r["name"] for r in A.build_lists(ind)["triggers"]] == ["_internal_thing"]
    r, line = A.control(ind, "trigger", 3, "run")
    assert r["ok"] is True and ind.trigger.calls == [("execute", 3)]
    r, _ = A.control(ind, "schedule", 4, "run")
    assert r["ok"] is False and "Indigo's own" in r["error"] and ind.schedule.calls == []


def test_a_failed_press_and_a_switch_that_did_not_take_are_logged_in_words(monkeypatch):
    """Finding 34: 'could not on the schedule 5' and a silent did-not-switch."""
    p, ind, said = _ctl_plugin(monkeypatch)
    levels = []
    monkeypatch.setattr(plugin, "log", lambda m, level="INFO": (said.append(m), levels.append(level)))
    ind.schedule.refuse = True
    p.handleAutomationControl(HAction({"kind": "schedule", "id": 5, "op": "off"}, "Clive%27s%20iPad"))
    assert said[-1] == ("[Automation] From Clive's iPad, the Automation page asked Indigo to switch the "
                        "schedule 'Morning' off, but it is still on") and levels[-1] == "WARNING"

    def boom(*a, **k):
        raise RuntimeError("refused")
    monkeypatch.setattr(A, "control", boom)
    for op, words in (("on", "switch on"), ("off", "switch off"), ("run", "run")):
        p.handleAutomationControl(HAction({"kind": "trigger", "id": 7, "op": op}))
        msg = p.logger.error.call_args[0][0]
        assert f"could not {words} the trigger 7: refused" in msg and "The Automation page" in msg, msg


def test_the_logged_sender_name_is_one_short_printable_line():
    """Finding 73: the header becomes one log line, never a forged second one."""
    sw = plugin.Plugin._sender_words
    act = HAction({}, "Clive%0A%0D%1B[31mX")
    words = sw(act)
    assert "\n" not in words and "\r" not in words and "\x1b" not in words and words.startswith("From Clive")
    assert sw(HAction({}, "A" * 60)) == "From " + "A" * 40 + ", the Automation page"
    assert sw(HAction({}, "%0A%0D%1B")) == "The Automation page"
