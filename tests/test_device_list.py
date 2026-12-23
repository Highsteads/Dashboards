#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_device_list.py
# Description: The plugin's own copy of Indigo's device list (device_list.py):
#              what changed goes to a page in the one reply, clocks and signal
#              strengths once a minute, any number of devices (F-190); the
#              list has none of the settings no page reads (F-189); a guest
#              gets no more than before; and the copy says nothing when it
#              cannot be vouched for.
# Author:      CliveS & Claude Opus 5.6
# Date:        23-12-2026
# Version:     1.0

import base64
import copy
import gzip
import http.server
import inspect
import json
import pathlib
import random
import re
import sys
import threading
import time
from types import SimpleNamespace

import pytest
from conftest import SP, bare_plugin, load_plugin_module

if SP not in sys.path:
    sys.path.insert(0, SP)
load_plugin_module()
import device_list as dl  # noqa: E402

PAGES = pathlib.Path(SP).parent / "Resources" / "static" / "pages"


class Clock:
    def __init__(self, now=1_800_000_000.0):
        self.now = now

    def __call__(self):
        return self.now


class House:
    """Stands in for Indigo's web API: read(None) and read(id)."""
    def __init__(self, *devices):
        self.devices, self.reads, self.fault = {d["id"]: d for d in devices}, [], None

    def read(self, dev_id=None):
        self.reads.append(dev_id)
        if self.fault:
            raise self.fault
        if dev_id is None:
            return copy.deepcopy(list(self.devices.values()))
        if dev_id not in self.devices:
            raise dl.NoSuchDevice
        return copy.deepcopy(self.devices[dev_id])


class Still(dl.DeviceList):
    """The copy without its thread: a test takes each step by hand."""
    def _begin(self):
        pass


def device(dev_id, name=None, **states):
    return {"id": dev_id, "name": name or f"Lamp {dev_id}", "class": "indigo.RelayDevice", "onState": False,
            "lastChanged": "2026-12-23T07:00:00", "lastSuccessfulComm": "2026-12-23T07:00:00",
            "displayStateId": "onOffState", "displayStateValRaw": False, "folder": {"id": 7, "name": "Hall"},
            "states": {"onOffState": False, "linkQuality": 90, "power": 1.5, **states},
            "pluginProps": {"address": "x"}, "ownerProps": {}, "sharedProps": {}, "globalProps": {"p": {"a": 1}}}


def body(reply):
    """What a page finds in a reply, packed or not."""
    if "z" not in reply:
        return reply
    return {**reply, **json.loads(gzip.decompress(base64.b64decode(reply["z"])))}


class Page:
    """What a page does with the replies: the rules of dashboard.js."""
    def __init__(self):
        self.devices, self.since, self.of = {}, 0, ""

    def ask(self, lst, wash=None):
        got = lst.reply(self.since, self.of, wash=wash)
        assert got and "v" in got, got
        got = json.loads(json.dumps(got))            # as it goes over the line
        new = body(got)
        if "devices" in new:
            self.devices = {d["id"]: d for d in new["devices"]}
        for dev_id in new.get("deleted", []):
            self.devices.pop(dev_id, None)
        for d in new.get("whole", []):
            self.devices[d["id"]] = d
        for p in new.get("patch", []):
            d = {**self.devices[p["id"]], **p.get("top", {})}
            for k in p.get("gone", []):
                d.pop(k, None)
            if "states" in p or "goneStates" in p:
                d["states"] = {**d["states"], **p.get("states", {})}
                for k in p.get("goneStates", []):
                    d["states"].pop(k, None)
            self.devices[p["id"]] = d
        self.since, self.of = got["now"], got["of"]
        assert got["n"] == len(self.devices)
        return new


def start(*devices, **kw):
    """A house, its copy (already read once), the clock, and a page that has the list."""
    house, clock = House(*devices), Clock()
    lst = Still(house.read, clock=clock, mono=clock, **kw)
    assert lst.reply(0, "") == {"cold": True}
    lst.step()
    page = Page()
    assert page.ask(lst)["all"] is True
    return house, lst, clock, page


def change(house, lst, clock, dev_id, later=1.0, **values):
    """A device changes: Indigo has it, and its callback has been."""
    clock.now += later
    d = house.devices[dev_id]
    d["lastChanged"] = "2026-12-23T" + time.strftime("%H:%M:%S", time.gmtime(clock.now))
    for k, v in values.items():
        (d["states"] if k in d["states"] else d)[k] = v
    lst.note(dev_id, d["lastChanged"])
    clock.now += 0.001                                  # its reading is a moment later


# ---- the whole list --------------------------------------------------------

def test_the_first_list_has_none_of_the_settings_and_no_secret():
    d = device(1, passkey="abc", pincode="1234", QRCode="X", messageText="Dear all", battery=88)
    d["displayStateId"], d["displayStateValUi"] = "pincode", "1234"
    _, _, _, page = start(d, device(2))
    got = page.devices[1]
    assert not set(got) & {"pluginProps", "ownerProps", "sharedProps", "globalProps"}
    assert set(got["states"]) == {"onOffState", "linkQuality", "power", "battery"}
    assert "displayStateValRaw" not in got and "displayStateValUi" not in got
    assert "1234" not in json.dumps(got) and "Dear all" not in json.dumps(got)
    assert page.devices[2] == {k: v for k, v in device(2).items() if not k.endswith("Props")}, "the rest as the web API has it"


def test_no_login_stands_in_an_address_that_a_tab_keeps():
    """A page keeps the list in its tab, and a device's own text can hold a stream's name and password."""
    d = device(1, stream="rtsp://me:STREAMPASS@192.168.1.5/live", report="ok", count=7, link="http://192.168.1.6/x?user=me&password=LINKPASS&size=2")
    d["description"] = "see http://me:DESCPASS@192.168.1.7/"
    house, lst, clock, page = start(d)
    assert not re.search("STREAMPASS|LINKPASS|DESCPASS", json.dumps(page.devices))
    got = page.devices[1]["states"]
    assert got["stream"] == "rtsp://192.168.1.5/live" and got["report"] == "ok" and got["count"] == 7, "the rest of it stays"
    change(house, lst, clock, 1, stream="rtsp://me:STREAMPASS2@192.168.1.8/live")
    lst.step()
    page.ask(lst)
    assert page.devices[1]["states"]["stream"] == "rtsp://192.168.1.8/live", "nor in a change that comes later"


def test_a_list_that_cannot_be_read_is_asked_for_less_and_less_often():
    said = []
    house, clock = House(device(1)), Clock()
    lst = Still(house.read, clock=clock, mono=clock, say=lambda text, level="INFO": said.append(level))
    lst.reply(0, "")
    house.fault = OSError("no answer")
    waits = []
    for _ in range(6):
        waits.append(round(lst.step(), 3))
        reads = len(house.reads)
        clock.now += waits[-1] / 2
        lst.step()                                   # something changed meanwhile: it is no reason to ask early
        assert len(house.reads) == reads, "not before the wait is over"
        clock.now += waits[-1] / 2 + 0.001
        lst.reply(0, "")                             # a page still asks
    assert waits == [1, 2, 4, 8, 10, 10]
    assert said == ["WARNING"], "said once, at the third"
    house.fault = None
    lst.step()
    assert said == ["WARNING", "INFO"] and lst.reply(0, "")["n"] == 1, "and that it can be read again"


def test_no_page_reads_what_is_left_out_of_the_list():
    """A page that began to would find it in one device read by itself and not in the list."""
    names = "|".join(sorted(dl.NEVER_SENT))
    used = re.compile(rf"\.(?:{names})\b|\[['\"](?:{names})['\"]\]")
    state = re.compile(r"\b(?:states|st)(?:\.|\?\.)([A-Za-z_]\w*)|\bstates\[['\"]([\w.]+)['\"]\]")
    seen = set()
    for f in sorted([*PAGES.glob("*.js"), *PAGES.glob("*.html")]):
        if f.name == "chart.umd.min.js":
            continue
        text = f.read_text(encoding="utf-8")
        assert not used.search(text), (f.name, used.search(text).group(0))
        seen |= {(f.name, a or b) for a, b in state.findall(text)}
    assert len(seen) > 100, "the search finds readings at all"
    assert not {(f, n) for f, n in seen if dl._hidden(n)}


def test_a_long_reply_is_packed_and_a_short_one_is_not():
    house, lst, clock, _ = start(*[device(i) for i in range(40)])
    got = lst.reply(0, "")
    assert "devices" not in got and len(got["z"]) < 2500
    assert [d["id"] for d in body(got)["devices"]] == list(range(40))
    change(house, lst, clock, 3, onState=True)
    lst.step()
    got = lst.reply(clock.now - 0.5, lst.name)
    assert "z" not in got and got["patch"][0]["id"] == 3


# ---- what changed, in the one reply (F-190) ---------------------------------

def test_only_what_changed_is_sent_and_only_once():
    house, lst, clock, page = start(device(1), device(2))
    change(house, lst, clock, 1, onState=True, onOffState=True)
    lst.step()
    got = page.ask(lst)
    assert got["patch"] == [{"id": 1, "top": {"onState": True, "lastChanged": house.devices[1]["lastChanged"]},
                             "states": {"onOffState": True}}]
    assert house.reads == [None, 1], "one device was read, for every page"
    clock.now += 3
    assert not {"patch", "whole", "deleted", "devices", "z"} & set(page.ask(lst)), "and not again"


def test_a_reply_that_was_lost_is_made_up_for():
    house, lst, clock, page = start(device(1), device(2))
    change(house, lst, clock, 1, onState=True)
    lst.step()
    lst.reply(page.since, page.of)                      # never arrives
    change(house, lst, clock, 2, power=9.5)
    lst.step()
    page.ask(lst)
    assert page.devices[1]["onState"] is True and page.devices[2]["states"]["power"] == 9.5


def test_any_number_of_changed_devices_comes_in_one_reply():
    house, lst, clock, page = start(*[device(i) for i in range(300)])
    for i in range(300):
        change(house, lst, clock, i, later=0.001, onState=True)
    lst.step()
    got = page.ask(lst)
    assert "devices" not in got and len(got["patch"]) == 300
    assert all(d["onState"] is True for d in page.devices.values())
    assert house.reads == [None, None], "that many are read as one list"


def test_two_changes_at_once_of_one_and_true():
    """1 and True are equal to Python. To a page one is a figure and the other a yes."""
    house, lst, clock, page = start(device(1, level=1))
    change(house, lst, clock, 1, level=True)
    lst.step()
    page.ask(lst)
    assert page.devices[1]["states"]["level"] is True


def test_a_new_a_deleted_and_a_retired_device():
    house, lst, clock, page = start(device(1), device(2), device(3))
    house.devices[4] = device(4)
    lst.note(4, None)
    lst.deleted(2)
    del house.devices[2]
    house.devices[3]["name"] = "Lamp 3 - NOT USED"
    lst.note(3, None)
    lst.step()
    got = page.ask(lst)
    assert sorted(got["deleted"]) == [2, 3] and [d["id"] for d in got["whole"]] == [4]
    assert sorted(page.devices) == [1, 4]
    house.devices[3]["name"] = "Lamp 3"
    lst.note(3, None)
    clock.now += 1
    lst.step()
    page.ask(lst)
    assert sorted(page.devices) == [1, 3, 4], "in use again"


def test_a_reading_the_device_no_longer_has_goes():
    house, lst, clock, page = start(device(1, extra=5))
    del house.devices[1]["states"]["extra"], house.devices[1]["folder"]
    change(house, lst, clock, 1)
    lst.step()
    page.ask(lst)
    assert "extra" not in page.devices[1]["states"] and "folder" not in page.devices[1]
    house.devices[1]["states"]["extra"] = 6
    change(house, lst, clock, 1)
    lst.step()
    page.ask(lst)
    assert page.devices[1]["states"]["extra"] == 6, "and comes back"


# ---- clocks and signals once a minute -----------------------------------------

@pytest.mark.parametrize("name", ["lastSeen", "trvLastSeen", "lastUpdate", "lastReport", "temperatureSeenEpoch", "uptime",
                                  "sysUptime", "uptimeSeconds", "runtime", "linkQuality", "linkQuality.ui", "wifiRssi",
                                  "wifiSignalDb", "signal", "minutesSinceSeen", "lastHeardAt", "lastSuccessfulComm"])
def test_a_clock_or_a_signal_is_known(name):
    assert dl._clock_or_signal(name)


@pytest.mark.parametrize("name", ["lastPressAt", "lastDetection", "lastChangedBy", "lastOpened", "relayLastChanged", "voltage",
                                  "band24MinRssiOn", "lastFiringTime", "setpointChangedAtEpoch", "alarmSince", "contact",
                                  "lastError", "vppLastExportKwh", "timerStartedAt", "eventStartTime", "updateAvailable"])
def test_what_happened_is_not_a_clock(name):
    assert not dl._clock_or_signal(name)


def test_clocks_and_signals_wait_for_the_minute_and_go_together():
    house, lst, clock, page = start(device(1, lastSeen="07:00"), device(2))
    for i in range(1, 11):
        change(house, lst, clock, 1, later=3, linkQuality=90 + i, lastSeen=f"07:{i:02d}")
        change(house, lst, clock, 2, later=0, linkQuality=80 + i)
        lst.step()
        assert "patch" not in page.ask(lst), "thirty seconds of them, and nothing to send"
    clock.now += 31
    lst.step()
    got = page.ask(lst)
    assert [p["id"] for p in got["patch"]] == [1, 2]
    assert page.devices[1]["states"]["linkQuality"] == 100 and page.devices[1]["states"]["lastSeen"] == "07:10"
    assert page.devices[1]["lastChanged"] == house.devices[1]["lastChanged"], "late, and never left out"


def test_a_real_change_takes_the_clocks_with_it():
    """A page words "Off since 7:54am" from both."""
    house, lst, clock, page = start(device(1, lastSeen="07:00"))
    change(house, lst, clock, 1, lastSeen="07:01")
    lst.step()
    assert "patch" not in page.ask(lst)
    change(house, lst, clock, 1, onState=True)
    lst.step()
    page.ask(lst)
    assert page.devices[1]["lastChanged"] == house.devices[1]["lastChanged"]
    assert page.devices[1]["states"]["lastSeen"] == "07:01"


def test_a_device_that_shows_its_clock_or_its_signal():
    house, lst, clock, page = start(device(1, uptime=5))
    house.devices[1]["displayStateId"] = "uptime"
    change(house, lst, clock, 1, displayStateValRaw=6)
    lst.step()
    page.ask(lst)
    change(house, lst, clock, 1, uptime=7, displayStateValRaw=7)
    lst.step()
    assert "patch" not in page.ask(lst), "its main reading is that clock"


def test_yes_or_no_is_never_a_signal_strength():
    house, lst, clock, page = start(device(1, signal=False))
    change(house, lst, clock, 1, signal=True)
    lst.step()
    assert page.ask(lst)["patch"][0]["states"] == {"signal": True}


# ---- which of them are doors (F-189) ---------------------------------------------

def _kind(cls, type_id, name, **states):
    return {"id": 1, "class": f"indigo.{cls}", "deviceTypeId": type_id, "name": name, "states": states, "sensorValue": None}


@pytest.mark.parametrize("rec", [
    _kind("SensorDevice", "z2mContactSensor", "Study Left"), _kind("SensorDevice", "zwContactSensorType", "Loft"),
    _kind("SensorDevice", "z2mSensor", "Kitchen_Window"), _kind("SensorDevice", "zwOnOffSensorType", "Cupboard Doors"),
    _kind("Device", "garageDoor", "Car Port"), _kind("Device", "opener", "Car Port", doorState="open"),
    _kind("Device", "garageOpener", "Car Port"), _kind("RelayDevice", "zwLockType", "Entrance"),
    _kind("Device", "doorlock", "Entrance"), _kind("RelayDevice", "zwRelayType", "Back Lock"),
    _kind("Device", "x", "Entrance", lockState="locked"), _kind("Device", "x", "Entrance", jammed=False),
    _kind("Device", "formula", "Cupboard Door Open Closed"), _kind("SensorDevice", "x", "Side Gate")])
def test_a_door_a_window_or_a_lock_is_known(rec):
    assert dl.may_be_open(rec)


@pytest.mark.parametrize("rec", [
    _kind("DimmerDevice", "z2mLight", "Front Door Light"), _kind("RelayDevice", "shellyRelay", "Garage Door Plug"),
    _kind("ThermostatDevice", "zone", "Living Room Door Radiator"), _kind("SensorDevice", "outdoorSensor", "Garden"),
    {**_kind("SensorDevice", "zwValueSensorType", "Front Door Temperature"), "sensorValue": 7.5},
    _kind("RelayDevice", "zwRelayType", "Alarm Clock"), _kind("Device", "deviceBlock", "Heating Block"),
    _kind("Device", "ecowittGateway", "Weather Gateway"), _kind("SensorDevice", "z2mSensor", "Hall Motion", contact=True)])
def test_what_is_only_near_a_door_is_not_one(rec):
    assert not dl.may_be_open(rec)


def test_the_reply_names_the_doors_with_the_first_list_and_with_a_new_device():
    house, lst, clock, page = start(device(1), device(2, "Hall Window", lockState="locked"), device(3))
    named = {3, 99}
    assert body(lst.reply(0, "", doors=lambda: named))["doors"] == [2, 3], "its own record, or the settings"
    change(house, lst, clock, 1, onState=True)
    lst.step()
    assert "doors" not in lst.reply(page.since, page.of, doors=lambda: named)
    house.devices[4] = device(4, "Side Gate", lockState="locked")
    lst.note(4, None)
    clock.now += 0.001
    lst.step()
    assert lst.reply(page.since, page.of)["doors"] == [2, 4]


def test_the_settings_name_doors_too():
    p, _, _ = _plugin(device(1))
    p.cfg_store = {"nightCheck": {"openings": [11], "locks": [12], "garages": []}}
    p.favourites = [{"type": "door", "id": 13, "lockId": 14, "openAction": 77}, {"type": "device", "id": 15}]
    p.room_extras = {"Hall": {"doors": [{"deviceId": 16, "label": "Garage"}], "include": {"lights": [17]}}, "Loft": None}
    got = p._list_doors()
    assert {4, 5, 11, 12, 13, 14, 16} <= got and not {15, 17} & got


# ---- whose list it is ------------------------------------------------------------

def test_a_page_with_another_list_gets_the_whole_one():
    house, lst, clock, page = start(device(1))
    other = Still(house.read, clock=clock, mono=clock)
    assert other.name != lst.name
    for since, of in ((page.since, "other"), (page.since, ""), (0, lst.name), (page.since - 5, lst.name),
                      (page.since + 3600, lst.name), (float("nan"), lst.name)):
        assert "devices" in body(lst.reply(since, of)), (since, of)
    assert "devices" not in body(lst.reply(page.since, page.of))


def test_the_macs_clock_put_back_loses_nothing():
    house, lst, clock, page = start(device(1))
    lst._clock = Clock(clock.now - 3600)
    change(house, lst, clock, 1, onState=True)
    lst.step()
    page.ask(lst)
    assert page.devices[1]["onState"] is True


# ---- when nobody asks --------------------------------------------------------------

def test_it_stops_reading_when_nobody_asks_and_makes_up_for_it():
    house, lst, clock, page = start(device(1), device(2))
    clock.now += lst.ASLEEP_S + 1
    house.reads.clear()
    change(house, lst, clock, 1, onState=True)
    assert lst.step() is None and not house.reads, "ten minutes: not one device is read"
    assert lst.reply(page.since, page.of) == {"cold": True}, "what it has is old: never sent"
    lst.step()
    got = page.ask(lst)
    assert house.reads == [None] and "devices" not in got, "the page is only sent what changed since"
    assert page.devices[1]["onState"] is True
    assert page.devices[1]["lastChanged"] == house.devices[1]["lastChanged"], "the clocks too, at once"


def test_the_whole_list_every_five_minutes_finds_what_no_callback_told():
    house, lst, clock, page = start(device(1), device(2))
    house.devices[2]["folder"] = {"id": 8, "name": "Loft"}
    for _ in range(100):
        clock.now += 3
        lst.step()
        page.ask(lst)
    assert house.reads == [None, None]
    assert page.devices[2]["folder"]["name"] == "Loft"


# ---- when it cannot be vouched for --------------------------------------------------

def test_a_change_that_cannot_be_read_ends_the_vouching():
    said = []
    house, lst, clock, page = start(device(1), say=lambda text, level="INFO": said.append((level, text)))
    house.fault = OSError("http://user:secret@192.168.1.9 refused")
    change(house, lst, clock, 1, onState=True)
    lst.step()
    assert lst.reply(page.since, page.of)["soon"] is True, "a moment late: ask again"
    for _ in range(12):
        clock.now += 1
        lst.step()
    assert lst.reply(page.since, page.of) is None, "the pages read Indigo for themselves"
    assert not said, "a web server that is back within ten seconds is nobody's news"
    for _ in range(6):
        clock.now += 1
        lst.step()
    assert len(said) == 1 and said[0][0] == "WARNING" and "OSError" in said[0][1]
    assert "secret" not in said[0][1], "the kind of fault, never its words"
    house.fault = None
    clock.now += 11
    lst.step()
    page.ask(lst)
    assert page.devices[1]["onState"] is True and len(said) == 2


def test_the_first_list_is_waited_for_a_moment_and_no_longer():
    house, clock = House(device(1)), Clock()
    house.fault = TimeoutError()
    lst = Still(house.read, clock=clock, mono=clock)
    assert lst.reply(0, "") == {"cold": True}
    lst.step()
    clock.now += lst.COLD_S + 0.1
    assert lst.reply(0, "") is None


def test_an_empty_list_is_a_failed_read_and_not_an_empty_house():
    house, lst, clock, page = start(device(1))
    kept, house.devices = house.devices, {}
    clock.now += lst.WHOLE_S
    lst.step()
    page.ask(lst)
    assert 1 in page.devices
    house.devices = kept
    lst._read = lambda dev_id=None: {"error": "no"}
    clock.now += 2
    lst.step()
    assert 1 in lst._dev


def steps(lst, clock, n):
    """The thread's own pace: each step when the last one asked for it."""
    for _ in range(n):
        clock.now += min(1.0, lst.step() or 1.0)


def test_a_device_the_web_api_does_not_find_is_settled_by_the_list():
    house, lst, clock, page = start(device(1), device(2))
    real = lst._read
    lst._read = lambda dev_id=None: real(None) if dev_id is None else real(99)      # knows none by itself
    change(house, lst, clock, 1, onState=True)
    steps(lst, clock, 8)
    page.ask(lst)
    assert page.devices[1]["onState"] is True, "still in the list: not deleted"
    lst._read = real
    del house.devices[1]
    lst.note(1, None)
    steps(lst, clock, 8)
    page.ask(lst)
    assert list(page.devices) == [2]
    house.reads.clear()
    lst.note(1, None)
    steps(lst, clock, 9)
    assert set(house.reads) == {1}, "one it does not have is no reason to read the list each time"


def test_a_web_server_that_hears_of_it_later_is_asked_again():
    house, lst, clock, page = start(device(1))
    clock.now += 1
    lst.note(1, "2026-12-23 07:54:10.250000")              # Indigo has it, its web server not yet
    clock.now += 0.01
    assert lst.step() == lst.LAG_S and lst.reply(page.since, page.of).get("soon")
    house.devices[1].update(onState=True, lastChanged="2026-12-23T07:54:10")
    clock.now += 0.1
    lst.step()
    got = page.ask(lst)
    assert page.devices[1]["onState"] is True and "soon" not in got
    lst.note(1, "2026-12-23T09:00:00")                      # never comes: a few looks, then it is believed
    steps(lst, clock, 8)
    assert not lst._unread


def test_two_changes_within_a_second_are_not_taken_for_one():
    """The clock both sides have counts whole seconds: a lamp switched on, and
    dimmed 0.4 s later, looks the same by it."""
    house, lst, clock, page = start(device(1))
    behind = {**device(1), "onState": True, "lastChanged": "2026-12-23T07:54:10"}
    house.devices[1] = {**behind, "states": {**behind["states"], "power": 60}}
    truth, house.devices[1] = house.devices[1], behind      # the web server has only the first
    lst.note(1, "2026-12-23 07:54:10.100000")
    lst.note(1, "2026-12-23 07:54:10.500000")
    clock.now += 0.01
    lst.step()
    page.ask(lst)
    assert page.devices[1]["onState"] is True and page.devices[1]["states"]["power"] == 1.5
    house.devices[1] = truth
    steps(lst, clock, 3)
    page.ask(lst)
    assert page.devices[1]["states"]["power"] == 60
    house.reads.clear()
    steps(lst, clock, 20)
    assert not house.reads, "one more look, and no more"


def test_a_new_device_its_web_server_does_not_list_yet():
    house, lst, clock, page = start(device(1))
    clock.now += 1
    lst.note(2, None)
    steps(lst, clock, 2)
    house.devices[2] = device(2)
    steps(lst, clock, 2)
    page.ask(lst)
    assert sorted(page.devices) == [1, 2]


def test_the_list_keeps_indigos_order():
    house, lst, clock, page = start(device(5), device(3), device(9))
    house.devices = {i: house.devices.get(i) or device(i) for i in (5, 4, 3, 9)}
    lst.note(4, None)
    steps(lst, clock, 2)
    clock.now += lst.WHOLE_S
    lst.step()
    lst.reply(0, "")
    late = Page()
    late.ask(lst)
    assert list(late.devices) == [5, 4, 3, 9]


def test_a_change_during_the_reading_is_read_again():
    house, lst, clock, page = start(device(1))
    real = lst._read

    def slow(dev_id=None):
        got = real(dev_id)
        lst._read = real
        change(house, lst, clock, 1, power=7.5)             # while the older answer is on its way
        return got
    lst._read = slow
    change(house, lst, clock, 1, onState=True)
    lst.step()
    lst.step()
    page.ask(lst)
    assert page.devices[1]["states"]["power"] == 7.5 and page.devices[1]["onState"] is True


def test_a_device_that_came_during_the_reading_is_not_taken_for_deleted():
    house, lst, clock, page = start(device(1))
    real = lst._read

    def slow(dev_id=None):
        got = real(dev_id)
        if dev_id is None:
            clock.now += 1
            house.devices[2] = device(2)
            lst.note(2, None)
        return got
    lst._read = slow
    clock.now += lst.WHOLE_S
    lst.step()
    lst._read = real
    lst.step()
    page.ask(lst)
    assert sorted(page.devices) == [1, 2]


def test_a_deleted_device_its_web_server_still_lists_does_not_come_back():
    house, lst, clock, page = start(device(1), device(2))
    lst.deleted(2)
    clock.now += 1
    lst._whole_next()
    lst.step()
    page.ask(lst)
    assert list(page.devices) == [1]


# ---- any order of events, any page ----------------------------------------------------

@pytest.mark.parametrize("seed", range(12))
def test_every_page_ends_with_the_list_indigo_has(seed):
    """Pages that ask at their own pace, one that loses replies and one that is
    away for minutes, over a random hour. After each reply a page has the
    list, but for clocks and signals up to a minute old."""
    rnd = random.Random(seed)
    house, lst, clock, _ = start(*[device(i, uptime=0, lastSeen="a") for i in range(1, 9)])
    pages, old = [Page(), Page(), Page()], []

    def loud(d):
        d = dl.trimmed(d)
        states = {k: v for k, v in d["states"].items() if not dl._clock_or_signal(k)}
        return {**{k: v for k, v in d.items() if not dl._clock_or_signal(k)}, "states": states}

    for turn in range(1200):
        clock.now += rnd.choice((0.2, 1, 3))
        for _ in range(rnd.randrange(3)):
            dev_id, what = rnd.randrange(1, 14), rnd.random()
            d = house.devices.get(dev_id)
            if d is None:
                if what < 0.1:
                    house.devices[dev_id] = device(dev_id, uptime=0, lastSeen="a")
                    lst.note(dev_id, None)
                continue
            if what < 0.03:
                del house.devices[dev_id]
                lst.deleted(dev_id)
            elif what < 0.06:
                d["name"] = rnd.choice((f"Lamp {dev_id}", f"Lamp {dev_id} NOT USED"))
                lst.note(dev_id, None)
            elif what < 0.12:
                d["states"].pop("extra", None) if "extra" in d["states"] else d["states"].update(extra=turn)
                lst.note(dev_id, None)
            elif what < 0.6:
                change(house, lst, clock, dev_id, later=0, uptime=turn, lastSeen=str(turn))
            else:
                change(house, lst, clock, dev_id, later=0, onState=rnd.random() < 0.5, power=rnd.choice((0, 1, 1.0, True, None)))
        old.append((clock.now, {i: (d["states"].get("uptime"), d["lastChanged"]) for i, d in house.devices.items()}))
        lst.step()
        for n, page in enumerate(pages):
            if n == 1 and rnd.random() < 0.4:
                lst.reply(page.since, page.of)              # lost on the way
            elif n == 2 and turn % 200 < 150:
                pass                                        # its phone is in a pocket
            else:
                page.ask(lst)
                want = {i: loud(d) for i, d in house.devices.items() if "NOT USED" not in d["name"]}
                assert {i: loud(d) for i, d in page.devices.items()} == want, (seed, turn, n)
                assert json.dumps([page.devices[i]["states"].get("power") for i in want]) == \
                    json.dumps([want[i]["states"].get("power") for i in want]), "1 is not True"
                minute = [o for t, o in old if t >= clock.now - 64]
                for i, d in page.devices.items():
                    now = house.devices[i]
                    for got, true, k in ((d["states"]["uptime"], now["states"]["uptime"], 0),
                                         (d["lastChanged"], now["lastChanged"], 1)):
                        assert got == true or any(i in o and o[i][k] == got for o in minute), (seed, turn, n, i, k)


# ---- the same replies, put in by the page itself -----------------------------------------

REPLIES = pathlib.Path(__file__).parent / "fixtures" / "device_list_replies.json"


def the_story():
    """A few minutes in a made-up house, as one page hears of them. Class Page
    above is only this file's idea of dashboard.js, so what it was sent and the
    list it ended with are kept in a file, and test_device_list_page.mjs plays
    them to the real one. Made by: python3 tests/test_device_list.py"""
    def small(dev_id, name, kind="Relay", **states):
        return {"id": dev_id, "name": name, "class": f"indigo.{kind}Device", "deviceTypeId": "made", "onState": False,
                "lastChanged": "2026-12-23T07:00:00", "states": {"onOffState": False, **states}}

    def arrives(d):
        house.devices[d["id"]] = d
        lst.note(d["id"])
        clock.now += 0.001

    lamp, meter = small(1, "Hall lamp", power=0), small(2, "Fridge plug", power=60, uptime=100, spare="x")
    door, timer = small(3, "Back door", "Sensor"), small(4, "Kettle timer", left=30)
    house, lst, clock, _ = start(lamp, meter, door, timer)
    lst.name, page, told = "0a1b2c3d", Page(), []

    def hears(what):
        ask = {"since": page.since, "of": page.of}
        for _ in range(3):
            lst.step()
        sent = lst.reply(page.since, page.of)
        page.ask(lst)
        page.since = sent["now"]
        told.append({"what": what, "ask": ask, "reply": {k: v for k, v in body(sent).items() if k != "z"},
                     "list": copy.deepcopy(list(page.devices.values()))})
        clock.now += 3

    hears("the whole list")
    change(house, lst, clock, 1, onState=True, onOffState=True, power=8.5)
    hears("a lamp goes on")
    hears("nothing has changed")
    change(house, lst, clock, 2, power=True)
    change(house, lst, clock, 4, left=None)
    hears("a figure becomes a yes, and another has no value")
    del meter["states"]["spare"], timer["deviceTypeId"]
    change(house, lst, clock, 2, power=61)
    change(house, lst, clock, 4, left=0)
    hears("a reading goes, and a field")
    change(house, lst, clock, 2, uptime=110)
    hears("a clock alone waits")
    clock.now += 60
    hears("and goes when its minute is up")
    arrives(small(5, "Porch light", power=0))
    hears("a new device")
    del house.devices[4]
    lst.deleted(4)
    hears("one is deleted")
    meter["name"] = "Fridge plug NOT USED"
    change(house, lst, clock, 2)
    hears("one is retired")
    meter["name"], meter["states"]["power"] = "Fridge plug", 1
    change(house, lst, clock, 2)
    hears("and comes back")
    change(house, lst, clock, 3, onState=True, onOffState=True)
    arrives(small(6, "Side gate", "Sensor"))
    del house.devices[5]
    lst.deleted(5)
    hears("a door opens, a gate is new and a light has gone, all at once")
    return "[\n" + ",\n".join(json.dumps(t, separators=(",", ":"), sort_keys=True) for t in told) + "\n]\n"


def test_the_page_is_tested_with_this_modules_own_replies():
    made, told = REPLIES.read_text(encoding="utf-8"), the_story()
    assert made == told, "device_list.py answers otherwise now: python3 tests/test_device_list.py writes the file again"
    kinds = {k for t in json.loads(made) for k in t["reply"]} | {
        k for t in json.loads(made) for p in t["reply"].get("patch", ()) for k in p}
    assert kinds == {"ok", "v", "of", "now", "n", "all", "devices", "doors", "patch", "whole", "deleted",
                     "id", "top", "states", "gone", "goneStates"}, "every kind of news is in it"


# ---- a guest gets no more than before ----------------------------------------------------

def test_a_guest_is_sent_what_the_guest_list_has_and_no_more():
    p = bare_plugin()
    # Words no made-up name of a list can hold by chance: "abc" could stand in one, and once in a while did.
    d = device(1, passkey="PASSKEY-ONE", stream="rtsp://me:STREAMPASS@192.168.1.5/live")
    d.update(address="192.168.1.5", description="under the stairs", displayStateId="passkey", displayStateValUi="PASSKEY-ONE")
    house, lst, clock, _ = start(d, device(2))
    page = Page()
    page.ask(lst, wash=p._guest_scrub)
    assert page.devices == {i: p._guest_scrub(x) for i, x in house.devices.items()}, "the first list"
    change(house, lst, clock, 1, onState=True, passkey="PASSKEY-TWO")
    lst.step()
    got = page.ask(lst, wash=p._guest_scrub)
    assert "patch" not in got and got["whole"] == [p._guest_scrub(house.devices[1])], "and each change"
    assert not re.search(r"PASSKEY|STREAMPASS|stairs|192\.168\.1\.5\b(?!/live)", json.dumps(got))


# ---- the plugin's side -------------------------------------------------------------------

def _plugin(*devices):
    p = bare_plugin()
    p.pluginId = "com.clives.indigoplugin.dashboards"
    p.api_key, p.api_url, p._open_ids = "k", "http://127.0.0.1:1", {5, 4}
    p._dev_changes, p._dev_deleted, p._boot_ts = {}, {}, time.time() - 1000
    p._open_since_reply = lambda: {"4": 99.5}
    p._note_reflector_use = lambda action: False
    house, clock = House(*devices), Clock()
    p._house_list = Still(house.read, clock=clock, mono=clock)
    return p, house, clock


def _post(p, **ask):
    got = p.handleChangedSince(SimpleNamespace(props={"request_body": json.dumps(ask)}))
    assert got["status"] == 200
    return json.loads(got["content"])


def test_the_reply_a_page_gets():
    p, house, clock = _plugin(device(1), device(2))
    got = _post(p, since=0, v=2, of="")
    assert got["cold"] is True and got["full"] is True, "a page that cannot wait may read Indigo itself"
    p._house_list.step()
    got = _post(p, since=0, v=2, of="")
    assert got["v"] == 2 and got["all"] is True and got["openSince"] == {"4": 99.5}
    p.deviceUpdated(None, SimpleNamespace(id=1, pluginId="x", lastChanged=None, onState=True))
    house.devices[1]["onState"] = True
    p._house_list.step()
    again = _post(p, since=got["now"], v=2, of=got["of"])
    assert again["patch"] == [{"id": 1, "top": {"onState": True}}] and "doors" not in again


def test_a_page_that_reads_for_itself_gets_todays_reply():
    p, _, _ = _plugin(device(1))
    since = time.time() - 5
    p._dev_changes = {1: since + 1}
    assert _post(p, since=since)["changed"] == [1]
    assert "v" not in _post(p, since=since)


@pytest.mark.parametrize("why", ["no key", "an address out on the internet", "no copy", "a copy that fails"])
def test_without_a_copy_a_page_starts_afresh_the_old_way(why):
    p, _, _ = _plugin(device(1))
    since = time.time() - 5
    p._dev_changes = {1: since + 1}
    if why == "no key":
        p.api_key = ""
    elif why == "an address out on the internet":
        p.api_url = "https://example.indigodomo.net"
    elif why == "no copy":
        p._house_list = None
    else:
        def bad(*a, **k):
            raise RuntimeError
        p._house_list.reply = bad
        assert _post(p, since=since, v=2, of="abc")["full"] is True, "its list came from the copy: the two never mix"
    got = _post(p, since=since, v=2, of="")
    assert got["changed"] == [1], "its list is its own reading"
    assert "cold" not in got, "and it is not told to wait for a list that nobody will read"


def test_a_page_that_reads_for_itself_is_told_of_a_whole_houses_changes():
    """More than 40 changed devices used to mean the whole list again, and a
    house of 226 has that many in half a minute (F-190)."""
    p, _, _ = _plugin(device(1))
    since = time.time() - 5
    p._dev_changes = {i: since + 1 for i in range(1, 101)}
    assert len(_post(p, since=since)["changed"]) == 100


def test_the_copy_is_made_with_the_plugin_and_stops_with_it(tmp_path, monkeypatch):
    """Without one every page goes the older way, and nothing says so. With
    one that goes on reading, the plugin does not end."""
    p, _, _ = _plugin(device(1))
    assert "\n        self._list_start()" in inspect.getsource(type(p).startup)
    p._house_list = None
    p._list_start()
    assert isinstance(p._house_list, dl.DeviceList)
    monkeypatch.setattr(sys.modules[type(p).__module__], "STAMP_QUIESCE_SECONDS", 0)
    for name in ("_freeze_stamp", "_stop_stamp_thread", "_stop_go2rtc", "_stop_snapshot_pool", "_stop_proxy",
                 "_stop_weather_thread", "_stop_offpath_workers", "_activity"):
        setattr(p, name, lambda *a, **k: None)
    p.pluginDisplayName, p._public_dashboards_dir = "Dashboards", lambda: str(tmp_path)
    p.shutdown()
    p._house_list.reply(0, "")
    assert p._house_list._thread is None, "nobody can start it again"


def test_a_guest_asks_at_the_guests_door(monkeypatch):
    """The plugin's own web server, as a guest's screen has it: each device is
    what the guest's list has always had of it, and never bare fields."""
    import http.client

    import cameras_mixin
    lamp = device(1, "Hall Lamp", power=9, camera="rtsp://user:MadeUpPass@192.0.2.5/a", pincode="4471")
    lamp.update(address="192.0.2.7", description="by the stairs", ownerProps={"password": "MadeUpPass"})
    p, house, clock = _plugin(lamp, device(2))
    p.cameras, p.guest_token, p.cfg_store = [], "guest-tok", {}
    p._cameras_can_stream = lambda: False
    p._client_trusted = p._proxy_host_allowed = lambda what: True
    p._activity = lambda m: None
    monkeypatch.setattr(cameras_mixin, "PROXY_PORT", 0)
    p._start_proxy()

    def ask(**q):
        c = http.client.HTTPConnection("127.0.0.1", p._proxy_server.server_address[1], timeout=5)
        c.request("GET", "/guest/changedSince?" + "&".join(f"{k}={v}" for k, v in q.items()), headers={"X-Guest-Token": "guest-tok"})
        r = c.getresponse()
        text = r.read().decode("utf-8")
        c.close()
        assert r.status == 200 and not re.search("MadeUp|4471|192\\.0\\.2\\.7|by the stairs", text), text
        return json.loads(text)
    try:
        assert ask(since=0, v=2, of="")["cold"] is True
        p._house_list.step()
        first = ask(since=0, v=2, of="")
        assert first["devices"] == [p._guest_scrub(house.devices[1]), p._guest_scrub(house.devices[2])]
        change(house, p._house_list, clock, 1, onState=True)
        p._house_list.step()
        news = ask(since=first["now"], v=2, of=first["of"])
        assert "patch" not in news and news["whole"] == [p._guest_scrub(house.devices[1])]
        assert "v" not in ask(since=0), "an older browser is told which to read, as ever"
    finally:
        p._stop_proxy()


def test_the_callbacks_tell_the_copy_and_never_raise(monkeypatch):
    p, house, clock = _plugin(device(1), device(2))
    for name in ("deviceCreated", "deviceDeleted"):
        monkeypatch.setattr(type(p).__mro__[-2], name, lambda self, dev: None, raising=False)
    _post(p, since=0, v=2, of="")
    p._house_list.step()
    dev = SimpleNamespace(id=1, pluginId="x", lastChanged="2026-12-23 07:54:10", onState=True)
    p.deviceUpdated(dev, dev)
    p.deviceCreated(SimpleNamespace(id=3, pluginId="x"))
    assert sorted(p._house_list._unread) == [1, 3]
    p.deviceDeleted(SimpleNamespace(id=2, pluginId="x"))
    assert 2 not in p._house_list._dev
    p._house_list.note = None                              # a fault in the copy is no fault of the callback's
    p.deviceUpdated(dev, dev)
    p._house_list = None
    p.deviceUpdated(dev, dev)


def test_the_devices_are_read_from_the_web_api_with_the_key():
    asked = []

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            asked.append((self.path, self.headers["Authorization"]))
            code = 404 if self.path.endswith("/9") else 500 if self.path.endswith("/8") else 200
            text = b'{"id": 1, "states": {"power": NaN, "level": Infinity}}'
            self.send_response(code)
            self.send_header("Content-Length", str(len(text)))
            self.end_headers()
            self.wfile.write(text)

        def log_message(self, *a):
            pass
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        p = bare_plugin()
        p.api_key, p.api_url = "k", f"http://127.0.0.1:{srv.server_address[1]}"
        assert p._list_read(1) == {"id": 1, "states": {"power": None, "level": None}}, "a page can read the reply"
        p._list_read()
        assert asked == [("/v2/api/indigo.devices/1", "Bearer k"), ("/v2/api/indigo.devices", "Bearer k")]
        with pytest.raises(dl.NoSuchDevice):
            p._list_read(9)
        with pytest.raises(Exception) as e:
            p._list_read(8)
        assert not isinstance(e.value, dl.NoSuchDevice), "a fault is not a deleted device"
    finally:
        srv.shutdown()
        srv.server_close()


def test_its_own_thread_reads_and_the_asker_never_waits():
    """The web server may be waiting for this very reply: a read, or a wait for
    one, on the asker's thread would hold up every page of the house."""
    me, readers, hold = threading.get_ident(), set(), threading.Event()
    house = House(device(1))

    def read(dev_id=None):
        readers.add(threading.get_ident())
        hold.wait(5)
        return house.read(dev_id)
    lst = dl.DeviceList(read)
    t0 = time.monotonic()
    assert lst.reply(0, "") == {"cold": True}
    lst.note(1, None)
    assert lst.reply(0, "") == {"cold": True}
    assert time.monotonic() - t0 < 1.0, "not while the reading hangs"
    hold.set()
    page, end = Page(), time.monotonic() + 5
    while time.monotonic() < end and not page.devices:
        time.sleep(0.01)
        if lst.reply(0, "") != {"cold": True}:
            page.ask(lst)
    house.devices[1]["onState"] = True
    lst.note(1, None)
    while time.monotonic() < end and page.devices[1]["onState"] is not True:
        time.sleep(0.01)
        page.ask(lst)
    assert page.devices[1]["onState"] is True and readers and me not in readers
    lst.stop()
    lst._thread.join(2)
    assert not lst._thread.is_alive()
    lst.reply(0, "")
    assert not lst._thread.is_alive(), "and none is started while the plugin stops"


if __name__ == "__main__":
    REPLIES.write_text(the_story(), encoding="utf-8")
    print(f"{REPLIES.name} written")
