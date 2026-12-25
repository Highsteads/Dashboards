#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_health_sends.py
# Description: What the Health page is sent (3.115.0): which door and window sensors have
#              gone silent, by the pages' own rule; true counts beside lists cut at 50, and
#              what is as it should be told apart from what is not; the history's kind,
#              size and age; the setup check in words that hold no folder, address or key;
#              and the automation part alone, with no log read.
# Author:      CliveS & Claude Opus 5.6
# Date:        24-12-2026
# Version:     1.0
import inspect
import json
import os
import re
import time
from datetime import datetime, timedelta
from pathlib import Path
from types import SimpleNamespace

import pytest
from conftest import bare_plugin, load_plugin_module

TABLE = json.loads((Path(__file__).parent / "lib" / "contact_silence_cases.json").read_text(encoding="utf-8"))
NOW = datetime(2026, 3, 20, 12, 0)


def _dev(i, name=None, kind="", error="", **states):
    return SimpleNamespace(id=i, name=name or f"Device {i}", enabled=True, pluginId="x", deviceTypeId=kind,
                           errorState=error, batteryLevel=states.pop("level", None), states=states,
                           globalProps={}, lastChanged=NOW)


# ── which sensors have gone silent ───────────────────────────────────────────

def _contact(c, seen=lambda at: at.strftime("%Y-%m-%d %H:%M:%S")):
    states = {"contact": True} if c.get("contact") else {}
    if "ago" in c:
        states["lastSeen"] = seen(NOW - timedelta(hours=c["ago"]))
    if "said" in c:
        states["lastSeen"] = c["said"]
    return _dev(c["id"], c["name"], c["type"], **states)


@pytest.mark.parametrize("c", TABLE["cases"], ids=lambda c: c["why"])
def test_a_silent_sensor_by_the_pages_own_rule(c):
    load_plugin_module()
    import health_mixin
    heard = health_mixin.contact_heard_at(_contact(c), TABLE["limits"], NOW.timestamp())
    assert (heard is not None) == c["silent"]
    if c["silent"]:
        assert round((NOW.timestamp() - heard) / 3600, 1) == c["ago"]


def test_a_time_with_its_zone_or_in_milliseconds_is_the_same_time():
    load_plugin_module()
    import health_mixin
    for seen in (lambda at: at.astimezone().isoformat(), lambda at: at.timestamp() * 1000):
        dev = _contact(TABLE["cases"][1], seen)
        assert health_mixin.contact_heard_at(dev, TABLE["limits"], NOW.timestamp()) is not None
    for junk in ("", "yesterday", None):
        dev = _dev(1, kind="z2mContactSensor", lastSeen=junk)
        assert health_mixin.contact_heard_at(dev, TABLE["limits"], NOW.timestamp()) is None


# ── the census ───────────────────────────────────────────────────────────────

@pytest.fixture
def census(monkeypatch):
    load_plugin_module()
    import health_mixin

    class Devices(list):
        def __getitem__(self, i):
            return next(d for d in self if d.id == i)

    def go(devs, gated=None, silent=None):
        monkeypatch.setattr(health_mixin.indigo, "devices", Devices(devs))
        monkeypatch.setattr(health_mixin.indigo.server, "getTime", lambda: NOW, raising=False)
        p = bare_plugin()
        p.pluginPrefs = {}
        p.cfg_store = {"contactSilent": silent} if silent else {}
        p._presence_gated_map = lambda: gated or {}
        return p._device_health()
    return go


def test_a_door_not_heard_from_is_among_what_does_not_answer(census):
    door = _dev(1, "Side Door", "z2mContactSensor", lastSeen="2026-03-18 06:00:00", contact=False)
    out = census([door, _dev(2, "Shed Door", "z2mContactSensor", lastSeen="2026-03-20 11:00:00")], silent={"hours": 13})
    assert out["not_answering"] == [{"id": 1, "name": "Side Door", "plugin": "x", "usual": "", "silent": True,
                                     "last": datetime(2026, 3, 18, 6, 0).timestamp()}]
    assert census([door], silent={"hours": 0})["not_answering"] == []        # the owner switched the check off
    door.enabled = False
    assert census([door], silent={"hours": 13})["not_answering"] == []


def test_a_silent_door_that_also_reads_offline_is_told_once(census):
    door = _dev(1, "Side Door", "z2mContactSensor", lastSeen="2026-03-18 06:00:00", availability="offline")
    assert [d.get("silent") for d in census([door], silent={"hours": 13})["not_answering"]] == [None]


def test_an_error_on_a_thing_that_is_out_is_told_apart_from_a_fault(census):
    out = census([_dev(1, "Car", error="timeout"), _dev(2, "Lamp", error="timeout"), _dev(9, presence="away")], {1: [9]})
    assert [(d["name"], d["usual"], d["error"]) for d in out["in_error"]] == [
        ("Lamp", "", "timeout"), ("Car", "away", "out of contact while someone is away")]
    assert (out["in_error_count"], out["in_error_usual"]) == (2, 1)


def test_the_counts_are_true_where_the_lists_are_cut(census):
    out = census([_dev(i, error="timeout") for i in range(1, 61)] + [_dev(i, level=5) for i in range(100, 170)]
                 + [_dev(i, deviceOnline=False) for i in range(200, 255)])
    assert (len(out["in_error"]), out["in_error_count"], out["in_error_usual"]) == (50, 60, 0)
    assert (len(out["low_battery"]), out["low_battery_count"]) == (50, 70)
    assert (len(out["not_answering"]), out["not_answering_count"], out["not_answering_usual"]) == (55, 55, 0)


def test_what_is_off_or_out_is_counted_apart_from_what_does_not_answer(census):
    out = census([_dev(1, "Car", deviceOnline=False), _dev(2, "Lamp", deviceOnline=False), _dev(3, "Pump", deviceOnline=False),
                  _dev(9, presence="away")], {1: [9]})
    assert {d["name"]: d["usual"] for d in out["not_answering"]} == {"Car": "away", "Lamp": "", "Pump": ""}
    assert (out["not_answering_count"], out["not_answering_usual"]) == (3, 1)


# ── the history ──────────────────────────────────────────────────────────────

@pytest.fixture
def server(monkeypatch, tmp_path):
    """A plugin whose install folder is made up."""
    load_plugin_module()
    import health_mixin
    base = tmp_path / "Home of the server"
    (base / "Logs").mkdir(parents=True)
    monkeypatch.setattr(health_mixin.indigo.server, "getInstallFolderPath", lambda: str(base), raising=False)
    p = bare_plugin()
    p.pluginPrefs = {}
    p.cfg_store = {}
    return SimpleNamespace(p=p, base=base, file=base / "Logs" / "indigo_history.sqlite")


def test_the_history_says_what_it_is(server):
    assert server.p._history_kind() == {"backend": "none", "gb": None, "quiet_days": 0}
    server.file.write_bytes(b"x" * 3_000_000)
    assert server.p._history_kind() == {"backend": "sqlite", "gb": 0.003, "quiet_days": 0}
    old = time.time() - 3.5 * 86400
    os.utime(server.file, (old, old))
    assert server.p._history_kind()["quiet_days"] == 3
    assert server.p._storage_breakdown()["history"]["quiet_days"] == 3
    server.p.pluginPrefs = {"historyBackend": "postgresql"}
    assert server.p._history_kind() == {"backend": "postgresql", "gb": None, "quiet_days": 0}


def test_a_port_that_is_no_number_is_said_once(server):
    """Health asks for the history every 30 seconds, so its log line came every 30."""
    p, said = server.p, []
    p.logger = SimpleNamespace(warning=said.append, debug=lambda m: None, info=lambda m: None, error=lambda m: None)
    p.pluginPrefs = {"historyBackend": "postgresql", "pgPort": "abc"}
    for _ in range(4):
        p._history_kind()
    assert len(said) == 1 and "5432" in said[0]
    p.pluginPrefs["pgPort"] = "port"                    # another slip is another line
    p._history_kind()
    assert len(said) == 2
    p.pluginPrefs["pgPort"] = "5433"
    p._history_kind()
    p.pluginPrefs["pgPort"] = "port"                    # put right, and wrong again
    p._history_kind()
    assert len(said) == 3
    p.showPluginInfo = lambda: None                     # the menu says it whenever it is asked
    p._history_kind()
    p.menuTestHistory()
    assert len([s for s in said if "5432" in s]) == 4


# ── the setup check ──────────────────────────────────────────────────────────

def _setup(server, well):
    """The real checks, on an install where all is well, or where nothing is."""
    p = server.p
    p.api_url, p.api_key = ("http://192.0.2.7:8176", "made-up-key-for-a-test") if well else ("", "")
    p.cameras = [{"name": "Gate", "host": "192.0.2.9"}]
    p.cam_user = p.cam_pass = "made-up" if well else ""
    p.cam_logins = {}
    p._go2rtc_proc = SimpleNamespace(poll=lambda: None) if well else None
    p._go2rtc_failing = not well
    p._go2rtc_log_path = lambda: "/Users/someone/Logs/go2rtc.log"
    p._sigen_available = lambda: well
    p._scripts_run_by = lambda: ("Script Ticker" if well else "Dashboards", "words")
    p._room_folders = lambda: ("Kitchen",)
    p.pluginPrefs = {"historyBackend": "postgresql"} if well else {}
    return p


def _words(said):
    return json.dumps(said, ensure_ascii=False)


@pytest.mark.parametrize("well", [True, False])
def test_the_setup_check_tells_the_page_no_folder_address_or_key(server, monkeypatch, well):
    import health_mixin
    monkeypatch.setattr(health_mixin.indigo.devices, "folders", [SimpleNamespace(name="Kitchen" if well else "Loft")], raising=False)
    p = _setup(server, well)
    said = p._setup_health()
    raw = p._setup_checks()
    assert len(said["checks"]) == len(raw) > 14
    assert [c["ok"] for c in said["checks"]] == [ok for _l, ok, _d, _o in raw]
    # The words the log has are not for the page: some hold a folder or an address.
    assert any("/" in d for _l, _ok, d, _o in raw)
    for bad in ("/", "http", "192.0.2", "made-up", "Users", str(server.base)):
        assert bad not in _words(said), bad
    for c in said["checks"]:
        assert set(c) == {"label", "ok", "optional", "say"} and c["say"].endswith(".")
    counted = [c for c in said["checks"] if c["ok"] or not c["optional"]]
    assert (said["of"], said["passed"]) == (len(counted), sum(c["ok"] for c in counted))
    assert said["ok"] == (said["passed"] == said["of"])
    one = {c["label"]: c for c in said["checks"]}
    if well:
        # PostgreSQL is not asked, so it is neither ticked nor counted as a fault.
        assert (one["The history"]["ok"], one["The history"]["optional"]) == (False, True)
        assert one["The history"]["say"].startswith("In PostgreSQL, which is not asked here.")
    else:
        assert not said["ok"] and not one["The server's key"]["ok"]
        assert all(c["say"].startswith(("Not installed, and not needed.", "Not running, and not needed."))
                   for c in said["checks"] if c["optional"] and not c["ok"])


def test_a_history_that_has_stopped_is_no_pass(server, monkeypatch):
    """The head of the page said "The history is not being written" over a setup
    check that ticked it: a file that is there was enough (3.115.0)."""
    import health_mixin
    monkeypatch.setattr(health_mixin.indigo.devices, "folders", [SimpleNamespace(name="Kitchen")], raising=False)
    p = _setup(server, True)
    p.pluginPrefs = {}

    def history():
        said = p._setup_health()
        return said, next(c for c in said["checks"] if c["label"] == "The history")
    server.file.write_bytes(b"x")
    said, one = history()
    assert one["ok"] and one["say"] == "Kept by SQL Logger."
    passed = said["passed"]
    for days, words in ((9.2, "9 days"), (1.2, "1 day")):
        old = time.time() - days * 86400
        os.utime(server.file, (old, old))
        said, one = history()
        assert not said["ok"] and said["passed"] == passed - 1 and not one["ok"] and not one["optional"]
        assert one["say"] == f"The file is there, but nothing has been written to it for {words}."
    detail = next(d for label, _ok, d, _o in p._setup_checks() if label == "SQL Logger history")
    assert "indigo_history.sqlite" in detail and "nothing written for 1 day" in detail


def test_script_ticker_gone_a_moment_is_told_as_it_is(server, monkeypatch):
    import health_mixin
    monkeypatch.setattr(health_mixin.indigo.devices, "folders", [SimpleNamespace(name="Kitchen")], raising=False)
    p, said = _setup(server, True), {}
    for runner in ("Script Ticker", "Dashboards", "nobody, for a minute"):
        p._scripts_run_by = lambda runner=runner: (runner, "words")
        said[runner] = next(c["say"] for c in p._setup_health()["checks"] if c["label"] == "Script Ticker")
    assert said == {"Script Ticker": "Running, and it runs the companion scripts.",
                    "Dashboards": "Not running, and not needed. Dashboards runs the companion scripts itself.",
                    "nobody, for a minute": "Not running, and not needed. Dashboards waits a minute, then runs the companion scripts itself."}


@pytest.mark.parametrize("why", ["_store_unreadable", "_import_waits"])
def test_settings_that_could_not_be_read_are_a_fault(server, monkeypatch, why):
    """Both refuse every save, so "Open Settings and save it once" is no cure."""
    import health_mixin
    monkeypatch.setattr(health_mixin.indigo.devices, "folders", [SimpleNamespace(name="Kitchen")], raising=False)
    p = _setup(server, True)
    assert next(c for c in p._setup_health()["checks"] if c["label"] == "Settings")["ok"]
    setattr(p, why, "/Users/someone/dashboards_config.json" if why == "_store_unreadable" else True)
    said = p._setup_health()
    one = next(c for c in said["checks"] if c["label"] == "Settings")
    assert not said["ok"] and not one["ok"] and not one["optional"]
    assert one["say"] == ("What was saved could not be read when the plugin started, so nothing can be saved now. "
                          "The Indigo log names the file. Put it right, then restart the plugin.")


def test_every_check_has_words_of_its_own(server):
    import health_mixin
    source = inspect.getsource(load_plugin_module().Plugin._setup_checks)
    labels = set(re.findall(r'chk\("([^"]+)"', source))
    assert len(labels) > 12 and labels == set(health_mixin.SETUP_WORDS)
    later = health_mixin.setup_words("Something new", False, False)
    assert later["label"] == "Something new" and "Test Dashboards Setup" in later["say"]


def test_the_parts_of_one_answer_are_of_one_moment(server, monkeypatch):
    """The setup check was kept a minute and what runs the pages was not, so a
    camera service that was back up was told as running and as not running."""
    import health_mixin
    monkeypatch.setattr(health_mixin.indigo.devices, "folders", [SimpleNamespace(name="Kitchen")], raising=False)
    p = _setup(server, True)
    p.pluginPrefs = {}
    p._mac_vitals = p._device_health = lambda: {}
    p._proxy_server = object()
    server.file.write_bytes(b"x")

    def told():
        out = p._system_health_payload()
        one = {c["label"]: c["ok"] for c in out["setup"]["checks"]}
        return (not out["services"]["go2rtc_failing"], one["Camera video"], out["storage"]["history"]["quiet_days"], one["The history"])
    p._go2rtc_failing = True
    assert told() == (False, False, 0, True)
    p._go2rtc_failing = False
    old = time.time() - 3 * 86400
    os.utime(server.file, (old, old))
    assert told() == (True, True, 3, False)


def test_a_setup_check_that_fails_is_said_without_its_words(server):
    p = server.p
    p._setup_checks = lambda: (_ for _ in ()).throw(OSError("/Users/someone/secret"))
    assert p._setup_health() == {"error": "the setup could not be checked"}
    p._setup_checks = lambda: [("API key", True, "", False)]
    assert p._setup_health()["ok"] and p._setup_health()["of"] == 1


def test_health_sends_the_setup_check_with_the_rest(server):
    p = server.p
    for name in ("_mac_vitals", "_storage_breakdown", "_device_health", "_service_health"):
        setattr(p, name, lambda: {})
    p._setup_health = lambda: {"ok": True}
    out = p._system_health_payload()
    assert set(out) == {"ok", "now", "mac", "storage", "devices", "services", "setup"}
    assert out["setup"] == {"ok": True}                 # what the check said, not a place for it


# ── the automation part alone ────────────────────────────────────────────────

@pytest.fixture
def feed():
    p = bare_plugin()
    load_plugin_module()
    p._refuse_reflector = lambda action: None
    p._evo_reply = lambda obj, status=200: {"status": status, "obj": obj}
    p.reads = []
    p._activity_events = lambda day: p.reads.append(day) or ([], [], {"diarySince": 1.0, "diaryDay": "", "diaryFrom": ""})
    p._activity_automation = lambda: {"next": [], "counts": {"schedules": 4}}
    return p


def _schedule(name, at, **more):
    return SimpleNamespace(**{"id": 1, "name": name, "enabled": True, "remoteDisplay": True, "folderId": 0, "nextExecution": at, **more})


def _coming(monkeypatch, schedules, triggers=()):
    load_plugin_module()
    import plugin
    monkeypatch.setattr(plugin.indigo, "schedules", list(schedules), raising=False)
    monkeypatch.setattr(plugin.indigo, "triggers", list(triggers), raising=False)
    return bare_plugin()._activity_automation()


def test_a_schedule_whose_time_has_gone_by_is_not_coming_up(monkeypatch):
    now = datetime.now()
    out = _coming(monkeypatch, [_schedule("Three days ago", now - timedelta(days=3)), _schedule("An hour ago", now - timedelta(hours=1)),
                                _schedule("This minute", now - timedelta(seconds=50)), _schedule("Never set", datetime(1, 1, 1))]
                  + [_schedule(f"Soon {i}", now + timedelta(minutes=i)) for i in range(1, 9)])
    assert [n["name"] for n in out["next"]] == ["This minute"] + [f"Soon {i}" for i in range(1, 8)]
    assert out["counts"]["schedules"] == 12          # it is still a schedule of the house


def test_health_counts_the_schedules_that_automation_lists(monkeypatch):
    """Two pages gave two counts: the server's own sunrise and sunset, and what is
    set not to show in remote clients, were in one of them alone."""
    soon = datetime.now() + timedelta(minutes=5)
    import automation_lists
    schedules = [_schedule("Lamp", soon), _schedule("_internal_sunrise_", soon), _schedule("Quiet one", soon, remoteDisplay=False), _schedule("Off", None, enabled=False),
                 _schedule("_internal_sunset_", soon, enabled=False), _schedule("Quiet and off", None, enabled=False, remoteDisplay=False)]
    triggers = [SimpleNamespace(id=1, name="Door", folderId=0, enabled=True, pluginTypeId="", remoteDisplay=True), SimpleNamespace(id=2, name="Shy", enabled=False, pluginTypeId="", remoteDisplay=False),
                SimpleNamespace(id=3, name="Lock Sam Front Door Unlock Code (3) Key", enabled=True, pluginTypeId="eventLogError", remoteDisplay=False)]
    out = _coming(monkeypatch, schedules, triggers)
    assert out["counts"] == {"schedules": 2, "schedules_off": 1, "triggers": 1, "triggers_off": 0}
    assert [n["name"] for n in out["next"]] == ["Lamp"] and [d["name"] for d in out["disabled"]] == ["Off"]
    assert out["watchers"] == [] and out["codes"] == []
    lists = automation_lists.build_lists(SimpleNamespace(variables=[], schedules=_Folders(schedules), triggers=_Folders(triggers)))
    assert (len(lists["schedules"]), len(lists["triggers"])) == (out["counts"]["schedules"], out["counts"]["triggers"])


class _Folders(list):
    folders = ()


def _ask(p, **body):
    return p.handleActivityFeed(SimpleNamespace(props={"request_body": json.dumps(body)}))["obj"]


def test_health_asks_for_the_automation_alone_and_no_log_is_read(feed):
    out = _ask(feed, only="automation")
    assert set(out) == {"ok", "now", "automation"} and out["automation"]["counts"] == {"schedules": 4}
    assert feed.reads == []
    whole = _ask(feed)
    assert len(feed.reads) == 1 and whole["automation"] == out["automation"]
    assert {"alerts", "diary", "diarySince", "diaryDay", "diaryFrom"} <= set(whole)


def test_schedules_that_cannot_be_read_are_never_an_empty_answer(feed):
    feed._activity_automation = lambda: (_ for _ in ()).throw(RuntimeError("/Users/someone/x"))
    for body in ({}, {"only": "automation"}):
        out = _ask(feed, **body)
        assert out["ok"] and out["automation"] == {"error": "the schedules could not be read"}
