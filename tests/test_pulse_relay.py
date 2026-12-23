#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_pulse_relay.py
# Description: A door that is a plain relay, from the page's side (3.110.0):
#              which doors rooms.json marks as one, the pulseRelay request that
#              presses it, and pulseState, which says how it went. How a press
#              is timed is in test_relay_pulse.py. Nothing here sleeps, and the
#              worker only runs when a test runs it.
# Author:      CliveS & Claude Opus 5.6
# Date:        23-12-2026
# Version:     1.0

import json
import os
import xml.etree.ElementTree as ET
from unittest.mock import MagicMock

import pytest

from conftest import SP, bare_plugin, load_plugin_module

plugin = load_plugin_module()
import doors_mixin                      # noqa: E402
import relay_pulse as rp                # noqa: E402
from dash_util import is_lock           # noqa: E402

GATE, LEFT, RIGHT, LAMP, LOCK, OFF_DEV, ORPHAN, GONE = 21, 22, 23, 24, 25, 26, 27, 99
DOOR_DEVICE = 30


class RelayDevice:
    def __init__(self, dev_id, name, type_id="relay", enabled=True, plugin_id="com.example.relays", sub=""):
        self.id, self.name, self.deviceTypeId, self.enabled = dev_id, name, type_id, enabled
        self.pluginId, self.subType, self.states, self.onState = plugin_id, sub, {}, False


class Devices(dict):
    pass


SETTINGS = {
    "Garage": {"doors": [
        {"label": "Side gate", "relayIds": [GATE], "pulseMs": 800, "statusContactId": 40},
        {"label": "Big door", "deviceId": DOOR_DEVICE, "relayIds": [LAMP], "openAction": 1},
        {"label": "Both leaves", "relayIds": [LEFT, GONE, RIGHT]},
    ]},
    "Hall": {"doors": [{"label": "Gate again", "relayIds": [GATE], "pulseMs": 2500},
                       {"label": "Old door", "relayIds": [GONE]},
                       {"label": "Lock by mistake", "relayIds": [LOCK]},
                       {"label": "Switched off", "relayIds": [OFF_DEV]},
                       {"label": "Its plugin stopped", "relayIds": [ORPHAN]}]},
}


@pytest.fixture
def rig(monkeypatch):
    p = bare_plugin()
    p.room_extras = json.loads(json.dumps(SETTINGS))
    p.pluginPrefs = {}
    devs = Devices({d.id: d for d in (
        RelayDevice(GATE, "Gate relay"), RelayDevice(LEFT, "Left leaf"), RelayDevice(RIGHT, "Right leaf"),
        RelayDevice(LAMP, "Lamp"), RelayDevice(LOCK, "Front lock", "zwLockType"),
        RelayDevice(OFF_DEV, "Spare relay", enabled=False),
        RelayDevice(ORPHAN, "Lonely relay", plugin_id="com.example.stopped"),
        RelayDevice(DOOR_DEVICE, "Big door", "garageDoor"))})
    monkeypatch.setattr(plugin.indigo, "devices", devs, raising=False)
    server = MagicMock()
    server.getPlugin.side_effect = lambda pid: MagicMock(
        isInstalled=lambda: True, isRunning=lambda: pid != "com.example.stopped", pluginDisplayName=pid)
    monkeypatch.setattr(plugin.indigo, "server", server, raising=False)

    rig = type("Rig", (), {})()
    rig.p, rig.sent, rig.waiting, rig.said, rig.t, rig.devs = p, [], [], [], 0.0, devs

    def switch(on):
        def do(dev_id):
            rig.sent.append((round(rig.t, 3), "on" if on else "off", dev_id))
            devs[dev_id].onState = on
        return do
    monkeypatch.setattr(plugin.indigo, "device", MagicMock(turnOn=switch(True), turnOff=switch(False)), raising=False)
    monkeypatch.setattr(doors_mixin, "log", lambda m, level="INFO": rig.said.append((level, m)))

    def wait(seconds):
        rig.t += seconds
    real = rp.RelayPulses
    monkeypatch.setattr(rp, "RelayPulses", lambda *a, **kw: real(
        *a, wait=wait, now=lambda: rig.t, spawn=rig.waiting.append, **kw))
    return rig


def ask(rig, body, handler="handlePulseRelay", headers=None):
    action = type("Action", (), {})()
    action.props = {"request_body": body if isinstance(body, str) else json.dumps(body),
                    "headers": {"Content-Type": "application/json", **(headers or {})}}
    reply = getattr(rig.p, handler)(action)
    return json.loads(reply["content"]), reply["status"]


# -- which doors are one ------------------------------------------------------------

def marks(rig, room):
    return [d.get("pulseRelay") for d in rig.p._doors_for_page(rig.p.room_extras[room]["doors"])]


def test_the_server_says_which_doors_are_a_plain_relay(rig):
    assert marks(rig, "Garage") == [GATE, None, LEFT]
    assert marks(rig, "Hall") == [GATE, None, None, OFF_DEV, ORPHAN]
    assert "pulseRelay" not in rig.p._doors_for_page(SETTINGS["Hall"]["doors"])[1], "left out, not null"


def test_the_mark_is_never_written_on_the_settings(rig):
    before = json.dumps(rig.p.room_extras)
    marks(rig, "Garage")
    assert json.dumps(rig.p.room_extras) == before


def test_a_mark_typed_into_the_settings_is_not_believed(rig):
    out = rig.p._doors_for_page([{"label": "x", "pulseRelay": LAMP}, {"relayIds": [GATE], "pulseRelay": LAMP}])
    assert out == [{"label": "x"}, {"relayIds": [GATE], "pulseRelay": GATE}]


@pytest.mark.parametrize("ids", [None, "21", 21, {"a": GATE}, ["21"], [True], [21.0], [], [None]])
def test_relays_of_the_wrong_shape_mark_nothing_and_raise_nothing(rig, ids):
    assert rig.p._doors_for_page([{"label": "x", "relayIds": ids}]) == [{"label": "x", "relayIds": ids}]


@pytest.mark.parametrize("said, told", [(str(GATE), [GATE]), (GATE, [GATE]), ("", None), (None, None), ("12x", None), (str(GONE), None)])
def test_a_door_with_a_device_of_its_own_tells_its_relay_and_is_never_pulsed(rig, said, told):
    big = rig.devs[DOOR_DEVICE]
    big.globalProps = {big.pluginId: {"relayId": said}}
    door = {"label": "Big door", "deviceId": DOOR_DEVICE, "openAction": 1}
    assert rig.p._doors_for_page([door]) == [{**door, **({"relayIds": told} if told else {})}]
    assert "relayIds" not in door, "the settings are not written on"


def test_relays_named_in_the_settings_stand(rig):
    big = rig.devs[DOOR_DEVICE]
    big.globalProps = {big.pluginId: {"relayId": str(GATE)}}
    door = {"label": "Big door", "deviceId": DOOR_DEVICE, "relayIds": [LAMP]}
    assert rig.p._doors_for_page([door, {"deviceId": GONE}, {"deviceId": "x"}]) == [door, {"deviceId": GONE}, {"deviceId": "x"}]


def test_an_entry_that_is_not_a_door_passes_through(rig):
    assert rig.p._doors_for_page(["x", 7]) == ["x", 7]


def test_the_room_file_carries_the_mark(rig):
    room = {k: [] for k in ("lights", "motion", "radiators", "windows", "sensors", "extras")}
    room["lights"] = [GATE, LAMP]
    rig.p._apply_room_extras(room, rig.p.room_extras["Garage"])
    assert [d.get("pulseRelay") for d in room["doors"]] == [GATE, None, LEFT]
    assert room["doors"][0]["pulseMs"] == 800 and room["doors"][0]["statusContactId"] == 40
    assert GATE not in room["lights"], "a door's relay is still no light"


@pytest.mark.parametrize("type_id,sub,states,is_one", [
    ("zwLockType", "", {}, True), ("doorLock", "", {}, True), ("lock", "", {}, True),
    ("anything", "Lock", {}, True), ("smartlock", "", {"lockState": "locked"}, True),
    ("smartlock", "", {}, False), ("wallClock", "", {}, False), ("clock", "", {"lockState": 1}, False),
    ("terminalBlock", "", {}, False), ("terminalblock", "", {}, False), ("relay", "Outlet", {}, False)])
def test_what_is_a_lock(type_id, sub, states, is_one):
    dev = RelayDevice(1, "x", type_id, sub=sub)
    dev.states = states
    assert is_lock(dev) is is_one


# -- the press ------------------------------------------------------------------------

def test_a_press_is_answered_at_once_and_done_by_the_worker(rig):
    body, status = ask(rig, {"deviceId": GATE, "room": "Garage"})
    assert status == 202 and body["ok"] and body["state"] == "started"
    assert body["deviceId"] == GATE and body["ms"] == 800 and isinstance(body["press"], int)
    assert not rig.sent, "nothing may be sent, or waited for, on the request path"
    assert ask(rig, {"deviceId": GATE}, "handlePulseState")[0]["state"] == "working"
    rig.waiting.pop()()
    assert rig.sent == [(0.0, "on", GATE), (0.8, "off", GATE)]
    state, status = ask(rig, {"deviceId": GATE}, "handlePulseState")
    assert status == 200 and state == {"ok": True, "deviceId": GATE, "state": "done", "press": body["press"], "error": ""}


def test_a_second_press_says_busy_and_sends_nothing(rig):
    first, _ = ask(rig, {"deviceId": GATE})
    again, status = ask(rig, {"deviceId": GATE})
    assert status == 200 and again["ok"] and again["state"] == "busy"
    assert (again["press"], again["ms"]) == (first["press"], first["ms"])
    assert len(rig.waiting) == 1
    assert len([1 for level, _ in rig.said if level == "INFO"]) == 1, "and only the first press is logged"


def test_every_live_relay_of_the_door_is_worked_whichever_was_named(rig):
    ask(rig, {"deviceId": RIGHT})
    rig.waiting.pop()()
    assert rig.sent == [(0.0, "on", LEFT), (0.0, "on", RIGHT), (1.5, "off", LEFT), (1.5, "off", RIGHT)]


def test_a_door_with_one_relay_out_of_use_is_pressed_with_the_other_and_says_so(rig):
    rig.p.room_extras["Hall"]["doors"].append({"label": "One leaf", "relayIds": [OFF_DEV, RIGHT], "pulseMs": 800})
    assert ask(rig, {"deviceId": RIGHT, "room": "Hall"})[1] == 202
    rig.waiting.pop()()
    assert rig.sent == [(0.0, "on", RIGHT), (0.8, "off", RIGHT)]
    body, _ = ask(rig, {"deviceId": RIGHT}, "handlePulseState")
    assert (body["state"], body["error"]) == ("failed", "Only 1 of the door's 2 relays could be switched on.")


@pytest.mark.parametrize("room,ms", [("Garage", 800), ("Hall", 2500), (None, 800), ("Nowhere", 800), (7, 800)])
def test_the_room_settles_whose_time_is_used(rig, room, ms):
    body, status = ask(rig, {"deviceId": GATE, **({} if room is None else {"room": room})})
    assert (status, body["ms"]) == (202, ms)


@pytest.mark.parametrize("raw,ms", [(None, 1500), ("", 1500), ("700", 700), (900.7, 900), (0, 1500), (-5, 1500),
                                    ("soon", 1500), (True, 1500), ([1], 1500), (float("inf"), 1500),
                                    (float("nan"), 1500), (10 ** 9, 300000)])
def test_the_time_set_for_the_door(rig, raw, ms):
    assert rig.p._pulse_ms({"pulseMs": raw}) == ms


def test_the_log_says_who_pressed_what(rig):
    ask(rig, {"deviceId": GATE, "room": "Hall"}, headers={"X-Dashboards-Device": "Sam%27s%20phone"})
    assert rig.said == [("INFO", "[Doors] From Sam's phone, the Hall page pressed Gate again (2.5 seconds)")]


def test_a_page_without_a_name_is_logged_too(rig):
    ask(rig, {"deviceId": GATE})
    assert rig.said == [("INFO", "[Doors] The Garage page pressed Side gate (0.8 seconds)")]


# -- what is refused --------------------------------------------------------------------

@pytest.mark.parametrize("dev_id,status,says", [
    (LAMP, 400, "Lamp is not the relay of a door in Settings"),         # a relay, but no door's
    (DOOR_DEVICE, 400, "Big door is not the relay of a door"),          # worked by its scenes
    (LOCK, 400, "Front lock is a lock"),
    (GONE, 404, "no device 99"),
    ("gate", 400, "deviceId must be a number"), (None, 400, "deviceId must be a number"),
    (float("inf"), 400, "deviceId must be a number"), ([GATE], 400, "deviceId must be a number"),
    (OFF_DEV, 409, "disabled in Indigo"),
    (ORPHAN, 503, "is not running"),
])
def test_refused_with_the_reason_and_nothing_sent(rig, dev_id, status, says):
    body, got = ask(rig, {"deviceId": dev_id})
    assert got == status and body["ok"] is False and says in body["error"], body
    assert not rig.sent and not rig.waiting


def test_a_plain_form_cannot_press_a_door(rig):
    assert ask(rig, {"deviceId": GATE}, headers={"Content-Type": "text/plain"})[1] == 415
    assert not rig.waiting


def test_a_door_taken_out_of_the_settings_can_no_longer_be_pressed(rig):
    rig.p.room_extras = {"Garage": {"doors": []}, "Hall": "junk", "Loft": {"doors": "junk"}, "Shed": None}
    assert ask(rig, {"deviceId": GATE})[1] == 400
    rig.p.room_extras = None
    assert ask(rig, {"deviceId": GATE})[1] == 400


def test_a_worker_that_cannot_be_started_is_said(rig, monkeypatch):
    rig.p._pulse_box()._spawn = lambda work: (_ for _ in ()).throw(RuntimeError("can't start new thread"))
    body, status = ask(rig, {"deviceId": GATE})
    assert status == 500 and not body["ok"] and "could not be started" in body["error"]
    assert ask(rig, {"deviceId": GATE}, "handlePulseState")[0]["state"] == "failed"


# -- how it went ------------------------------------------------------------------------

def test_no_press_since_the_plugin_started(rig):
    assert ask(rig, {"deviceId": GATE}, "handlePulseState")[0] == {
        "ok": True, "deviceId": GATE, "state": "none", "press": None, "error": ""}
    assert ask(rig, {}, "handlePulseState")[1] == 400


def test_the_numbers_go_on_going_up_after_a_restart(rig, monkeypatch):
    """A page still asking about its own press must not take a new one for it."""
    now = [5000.9]
    monkeypatch.setattr(doors_mixin.time, "time", lambda: now[0])
    before = ask(rig, {"deviceId": GATE})[0]["press"]
    rig.p._pulses, now[0] = None, 5030.0            # as a start half a minute later finds it
    assert ask(rig, {"deviceId": GATE})[0]["press"] > before


def test_a_relay_whose_plugin_stops_before_the_on_is_not_called_pressed(rig):
    ask(rig, {"deviceId": GATE})
    rig.devs[GATE].pluginId = "com.example.stopped"
    rig.waiting.pop()()
    body, _ = ask(rig, {"deviceId": GATE}, "handlePulseState")
    assert body["state"] == "failed" and body["error"] == rp.NOT_PRESSED
    assert not rig.sent, "Indigo would have swallowed it"
    assert [level for level, _ in rig.said] == ["INFO", "WARNING"]
    assert "Gate relay" in rig.said[-1][1] and "is not running" in rig.said[-1][1]


def test_a_relay_that_stays_on_is_an_error_in_the_log_naming_it(rig, monkeypatch):
    monkeypatch.setattr(plugin.indigo.device, "turnOff", lambda dev_id: rig.sent.append((rig.t, "off", dev_id)))
    ask(rig, {"deviceId": GATE})
    rig.waiting.pop()()
    body, _ = ask(rig, {"deviceId": GATE}, "handlePulseState")
    assert body["error"] == "The relay may still be on. Check it."
    level, line = rig.said[-1]
    assert level == "ERROR" and "Gate relay may still be on" in line


def test_a_relay_whose_plugin_stops_in_the_middle_is_watched_not_trusted(rig, monkeypatch):
    real = plugin.indigo.device.turnOn

    def on(dev_id):
        real(dev_id)
        rig.devs[dev_id].pluginId = "com.example.stopped"
    monkeypatch.setattr(plugin.indigo.device, "turnOn", on)
    monkeypatch.setattr(plugin.indigo.device, "turnOff", lambda dev_id: rig.sent.append((rig.t, "off", dev_id)))
    ask(rig, {"deviceId": GATE})
    rig.waiting.pop()()
    assert ask(rig, {"deviceId": GATE}, "handlePulseState")[0]["error"] == rp.STILL_ON
    assert "is not running" in rig.said[-1][1]


# -- the stop ---------------------------------------------------------------------------

def test_the_first_thing_a_stopping_plugin_does_is_put_the_relay_off(rig):
    order = []
    rig.p._freeze_stamp = lambda: order.append(("freeze", len(rig.sent)))
    ask(rig, {"deviceId": GATE})
    rig.p.stopConcurrentThread()
    assert rig.sent == [(0.0, "off", GATE)], "on the stopping thread itself, before the worker has run"
    assert order == [("freeze", 1)], "before the stamp is frozen"
    assert rig.p.stopThread is True, "and the thread is still told to stop"
    body, status = ask(rig, {"deviceId": GATE})
    assert status == 503 and "restarting" in body["error"]
    rig.waiting.pop()()
    assert not any(what == "on" for _, what, _ in rig.sent), "a press not yet begun is not begun now"


def test_the_first_press_and_the_stop_never_get_a_set_of_presses_each(rig, monkeypatch):
    """They come on two threads. With two sets, the stop would end the empty
    one and the press on the other would hold its relay on."""
    import threading
    made, got = [], []
    other = threading.Thread(target=lambda: got.append(rig.p._pulse_box()))

    def make(*a, **kw):
        made.append(object())
        if len(made) == 1:
            other.start()
            other.join(0.05)            # it has to wait: the first set is not made yet
            return made[0]
        return made[-1]
    monkeypatch.setattr(rp, "RelayPulses", make)
    box = rig.p._pulse_box()
    other.join(5)
    assert len(made) == 1 and got == [box] and rig.p._pulse_box() is box


def test_a_fault_in_ending_a_press_does_not_hold_up_the_stop(rig):
    rig.p._freeze_stamp = MagicMock()
    rig.p._pulse_box().stop = lambda: 1 / 0
    rig.p.stopConcurrentThread()
    assert rig.p._freeze_stamp.called and rig.p.stopThread is True
    assert rig.said and rig.said[-1][0] == "ERROR"


def test_shutdown_ends_a_press_as_well(rig):
    ask(rig, {"deviceId": GATE})
    rig.p._freeze_stamp = lambda: (_ for _ in ()).throw(SystemExit)     # far enough
    with pytest.raises(SystemExit):
        rig.p.shutdown()
    assert rig.sent == [(0.0, "off", GATE)]


# -- how the page gets here ----------------------------------------------------------------

def test_both_requests_are_hidden_actions():
    root = ET.parse(os.path.join(SP, "Actions.xml")).getroot()
    found = {a.get("id"): (a.get("uiPath"), a.findtext("CallbackMethod")) for a in root.iter("Action")}
    assert found["pulseRelay"] == ("hidden", "handlePulseRelay")
    assert found["pulseState"] == ("hidden", "handlePulseState")
