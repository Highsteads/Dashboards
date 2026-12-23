#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_stay_on.py
# Description: The things that must stay on, which the pages give no switch
#              (3.110.0): what a device says of itself (stay_on.py), what the
#              user has said about it in Settings, which wins, and the list
#              config.js hands every page.
# Author:      CliveS & Claude Opus 5.6
# Date:        23-12-2026
# Version:     1.0

import copy
import json
import types
from unittest.mock import MagicMock

import pytest

from conftest import bare_plugin, load_plugin_module
from test_meter_fed_by import _Action, save, saver
from test_sigen_available import _config, config_plugin

plugin = load_plugin_module()
import stay_on as S                     # noqa: E402

ESPHOME = "com.clives.indigoplugin.esphomebridge"
SHELLY = "com.clives.indigoplugin.shellydirect"


# ---- what a name says ---------------------------------------------------------

@pytest.mark.parametrize("name", [
    "Fridge", "Kitchen Fridge-Freezer Plug", "Utility freezer", "FridgeFreezer Plug", "Beer Fridge 2", "Refrigerator",
    "Home Server", "Server Rack Plug", "Mac Mini Plug", "MacMini", "Study Mac Studio", "iMac Plug", "Raspberry Pi",
    "NAS", "NAS2", "NASPlug", "Synology Plug", "Loft Disk Station", "DiskStation",
    "Office Network Plug", "Router", "Router/Modem", "Broadband Router", "Internet Plug", "Hall Access Point",
    "Loft Mesh", "WiFi Extender", "Wi-Fi Extender", "Range Extender (Hall)", "Bedroom Repeater", "Hue Bridge",
    "Zigbee Coordinator", "Network Power Strip", "Guest Room Fridge",
])
def test_a_name_that_says_it_must_stay_on(name):
    assert S.name_says_so(name)


@pytest.mark.parametrize("name", [
    "", None, "Kettle Plug", "Lamp Plug", "TV Plug", "Fish Tank Plug", "Air Fryer", "Washing Machine",
    # the words inside other words
    "Nasturtium Lamp", "Observer Plug", "Networking Lamp", "Meshwork",
    # the same words meaning something else
    "Server Room Fan", "Server Cupboard Heater", "Freezer Room Heater", "Network Printer", "Internet Radio Plug",
    "Router Table", "Guest Network", "Guest WiFi", "WiFi Plug 3", "Smart WiFi Socket",
    # about the thing, not the power to it
    "Garage Freezer Door", "Freezer Alarm", "Fridge Door Alert", "Internet Status", "Router Restart Timer",
])
def test_a_name_that_does_not(name):
    assert not S.name_says_so(name)


def test_a_light_is_never_one_but_a_power_strip_is_no_light():
    assert not S.plug_says_so("Fridge Light", light=True)
    assert not S.plug_says_so("Network LED Strip", light=True)
    assert S.plug_says_so("Network Power Strip", light=True)        # "strip" is one of the light words


def test_a_repeater_is_known_by_its_kind():
    assert S.plug_says_so("Landing", "z2mRepeater")
    assert not S.plug_says_so("Landing", "z2mRelay")


def test_the_words_are_plain_and_written_once():
    assert len(set(S.WORDS)) == len(S.WORDS)
    for w in S.WORDS + S.ABOUT_IT:
        assert w == S._plain(w), f"{w} would never be found"


# ---- what the user has said -----------------------------------------------------

@pytest.mark.parametrize("raw,kept", [
    (None, None), ({}, None), ({"7": True}, {"7": True}), ({7: False}, {"7": False}),
    ({"12": True, "7": False}, {"7": False, "12": True}), ({" 7 ": True}, {"7": True})])
def test_choices_are_kept_as_they_were_made(raw, kept):
    assert S.clean_choices(raw) == (kept, "")


@pytest.mark.parametrize("raw,says", [
    ([7], "an object"), ("7", "an object"), ({"seven": True}, "true or false"), ({"7": 1}, "true or false"),
    ({"7": "true"}, "true or false"), ({"7": None}, "true or false"), ({"-7": True}, "true or false"),
    ({"7": True, " 7": False}, "both"), ({str(i): True for i in range(1, S.CHOICES_MAX + 2)}, "at most")])
def test_anything_else_is_refused_by_name(raw, says):
    kept, error = S.clean_choices(raw)
    assert kept is None and says in error and "mustStayOn" in error


@pytest.mark.parametrize("raw,out", [
    (None, {}), ("junk", {}), ([1], {}), ({"7": True, "x": True, "8": "no", "9": False}, {7: True, 9: False})])
def test_a_store_edited_by_hand_is_not_trusted(raw, out):
    assert S.choices(raw) == out


def test_the_user_wins():
    rows = [(5, "Fridge", True), (6, "Router", True), (7, "Kettle", False), (8, "Oxygen", False)]
    assert S.settled(rows, {}) == [5, 6]
    assert S.settled(rows, {6: False, 8: True, 7: False}) == [5, 8]
    assert S.settled(rows, {3: True, 4: False}) == [3, 5, 6], "ticked, and not one that Settings lists"


# ---- which devices are asked -------------------------------------------------------

def dev(kind, dev_id, name, type_id="relay", plugin_id="com.example.plugs", states=None, sub=""):
    d = type(kind, (), {})()
    d.id, d.name, d.deviceTypeId, d.pluginId, d.subType = dev_id, name, type_id, plugin_id, sub
    d.states, d.enabled, d.globalProps, d.folderId = states or {}, True, {}, 0
    return d


METERED = {"totalEnergy": 12.5, "power": 40.0}
HOUSE = [
    dev("RelayDevice", 90, "Fridge Plug"), dev("RelayDevice", 11, "Kettle Plug"),
    dev("RelayDevice", 12, "Server Lamp"), dev("RelayDevice", 13, "Spare Fridge NOT USED"),
    dev("RelayDevice", 14, "Router Shed", "zwLockType"),                  # a lock, whatever it is called
    dev("DimmerDevice", 15, "Freezer"), dev("ThermostatDevice", 16, "Freezer"),
    dev("SensorDevice", 17, "Chest", "esphomeSensor", ESPHOME, METERED),        # a meter with no switch
    dev("SensorDevice", 18, "Freezer Door", "contact", "com.example.contacts", {"onOffState": False}),
    dev("SensorDevice", 19, "Whole House", "shellyEM", SHELLY, {"energyKwhToday": 9.0}),
    dev("Device", 20, "Spur", "esphomeSensor", ESPHOME, METERED),
    dev("ThermostatDevice", 21, "Floor", "z2mThermostat", "com.clives.indigoplugin.z2mbridge", {"energy": 3.0}),
    dev("RelayDevice", 22, "Landing", "z2mRepeater"),
]


@pytest.fixture
def house(monkeypatch):
    import plugs_mixin
    p = bare_plugin()
    p.cfg_store = {}
    devs = [copy.copy(d) for d in HOUSE]
    monkeypatch.setattr(plugs_mixin.indigo, "devices", devs, raising=False)
    return p, devs


def test_the_list_the_pages_get(house):
    p, _ = house
    assert p._must_stay_on() == [17, 20, 22, 90]


def test_settings_offers_every_plug_and_switchless_meter_and_says_which_say_so_themselves(house):
    p, devs = house
    assert p._stay_on_choices(devs) == [
        {"id": 17, "name": "Chest", "itself": True}, {"id": 90, "name": "Fridge Plug", "itself": True},
        {"id": 11, "name": "Kettle Plug", "itself": False}, {"id": 22, "name": "Landing", "itself": True},
        {"id": 12, "name": "Server Lamp", "itself": False}, {"id": 20, "name": "Spur", "itself": True},
        {"id": 19, "name": "Whole House", "itself": False}]


def test_what_the_user_has_said_wins_over_the_device(house):
    p, devs = house
    p.cfg_store = {"mustStayOn": {"90": False, "11": True, "17": False}}
    assert p._must_stay_on() == [11, 20, 22]
    devs[0].name = "Big Fridge Plug"                    # renamed, and still unticked
    assert 90 not in p._must_stay_on()


def test_a_device_nobody_has_spoken_for_follows_its_name(house):
    p, devs = house
    devs[1] = dev("RelayDevice", 11, "Router Plug")
    assert 11 in p._must_stay_on()
    devs[1] = dev("RelayDevice", 11, "Kettle Plug")
    assert 11 not in p._must_stay_on()


def test_a_meter_that_feeds_others_is_a_circuit_and_no_one_thing(house):
    p, _ = house
    p.cfg_store = {"meterFedBy": {"90": 20}}
    assert p._must_stay_on() == [17, 22, 90]


class Broken:
    """An Indigo that cannot list its devices just now."""

    def __iter__(self):
        raise RuntimeError("server away")


def test_while_the_devices_cannot_be_listed_the_last_answer_stands(house, monkeypatch):
    import plugs_mixin
    p, devs = house
    assert p._must_stay_on() == [17, 20, 22, 90]
    monkeypatch.setattr(plugs_mixin.indigo, "devices", Broken(), raising=False)
    assert p._must_stay_on() == [17, 20, 22, 90], "an empty list would hand a freezer its switch back"
    p.cfg_store = {"mustStayOn": {"90": False}}
    assert p._must_stay_on() == [17, 20, 22]
    fresh = bare_plugin()
    fresh.cfg_store = {"mustStayOn": {"5": True}}
    assert fresh._must_stay_on() == [5], "and what the user ticked holds from the first moment"


def test_one_device_that_cannot_be_read_costs_only_itself(house):
    p, devs = house
    devs.append(object())
    assert p._must_stay_on() == [17, 20, 22, 90]


# ---- config.js ----------------------------------------------------------------------

def test_every_page_gets_the_list_and_no_names(house, tmp_path):
    _, devs = house
    p = config_plugin(tmp_path)
    p.cfg_store = {}
    p._write_config_js()
    assert _config(tmp_path)["mustStayOn"] == [17, 20, 22, 90]
    assert "Fridge" not in (tmp_path / "config.js").read_text(encoding="utf-8")


def test_a_new_one_reaches_the_pages_without_a_restart(house, tmp_path):
    _, devs = house
    p = config_plugin(tmp_path)
    p.cfg_store = {}
    p._write_config_js()
    assert p._refresh_feature_flags() is False, "nothing has changed"
    devs.append(dev("RelayDevice", 40, "Garage Freezer"))
    assert p._refresh_feature_flags() is True
    assert 40 in _config(tmp_path)["mustStayOn"]
    assert p._refresh_feature_flags() is False


# ---- a thing and the plug it is on (3.110.1) --------------------------------------------

LEVOIT = "com.clives.indigoplugin.levoit"


class Listed(list):
    """Indigo's devices as this asks for them: one plugin's, or one by its id."""

    def iter(self, plugin_id=""):
        return [d for d in self if d.pluginId == plugin_id]

    def __contains__(self, dev_id):
        return any(d.id == dev_id for d in self)


def purifier(dev_id, plug, type_id="levoitPurifier"):
    d = dev("RelayDevice", dev_id, f"Air Cleaner {dev_id}", type_id, LEVOIT)
    d.globalProps = {LEVOIT: {"powerPlug": plug}} if plug is not None else {}
    return d


@pytest.fixture
def air(house, monkeypatch):
    import plugs_mixin
    p, devs = house
    devs = Listed(devs + [purifier(60, "11")])
    monkeypatch.setattr(plugs_mixin.indigo, "devices", devs, raising=False)
    return p, devs


def test_a_purifier_says_which_plug_it_is_on(air):
    p, devs = air
    assert p._powered_by() == {"60": 11}
    # none named, an empty choice, one that is gone, itself, no number, and another kind of device
    devs += [purifier(61, None), purifier(62, ""), purifier(63, "999"), purifier(64, "64"), purifier(65, "none"),
             purifier(66, "11", type_id="levoitFan")]
    assert p._powered_by() == {"60": 11}
    assert [p._power_plug(d) for d in devs[-7:]] == [11, 0, 0, 0, 64, 0, 11]


def test_a_fire_sent_by_radio_says_which_plug_measures_it(air):
    p, devs = air
    radio = "com.clives.indigoplugin.broadlinkrf"
    fire = dev("RelayDevice", 70, "Den Fire", "rfRelay", radio)
    fire.globalProps = {radio: {"feedbackDevice": "12", "hubDevice": "11"}}
    lamp = dev("RelayDevice", 71, "Den Lamp", "rfRelay", radio)
    lamp.globalProps = {radio: {"hubDevice": "11"}}
    devs += [fire, lamp]
    assert p._powered_by() == {"60": 11, "70": 12}
    # a device of a plugin that names no plug anywhere
    other = dev("RelayDevice", 72, "Den Fan", "relay", "a.b.c")
    other.globalProps = {"a.b.c": {"powerPlug": "11", "feedbackDevice": "11"}}
    assert p._power_plug(other) == 0
    # one whose settings cannot be read at all
    other.globalProps = None
    assert p._power_plug(other) == 0
    del other.globalProps
    assert p._power_plug(other) == 0


def test_while_the_devices_cannot_be_listed_the_last_plug_stands(air, monkeypatch):
    import plugs_mixin
    p, _ = air
    assert p._powered_by() == {"60": 11}
    monkeypatch.setattr(plugs_mixin.indigo, "devices", Broken(), raising=False)
    assert p._powered_by() == {"60": 11}
    assert bare_plugin()._powered_by() == {}


def test_the_pages_get_the_plug_by_its_id_and_a_change_reaches_them(air, tmp_path):
    _, devs = air
    p = config_plugin(tmp_path)
    p.cfg_store = {}
    p._write_config_js()
    assert _config(tmp_path)["poweredBy"] == {"60": 11}
    # the stamp tells open pages of a new list, once there is a new file to load
    before = p._kept_now
    assert f'window.DASHBOARDS_KEPT = "{before}";' in (tmp_path / "config.js").read_text(encoding="utf-8")
    assert "Air Cleaner" not in (tmp_path / "config.js").read_text(encoding="utf-8")
    assert p._refresh_feature_flags() is False, "nothing has changed"
    devs[-1] = purifier(60, "12")
    assert p._refresh_feature_flags() is True
    assert _config(tmp_path)["poweredBy"] == {"60": 12}
    assert p._kept_now != before and p._kept_now in (tmp_path / "config.js").read_text(encoding="utf-8")


# ---- Settings: load and save -----------------------------------------------------------

def test_a_choice_is_saved_and_taking_the_last_one_back_removes_the_setting():
    p, kept = saver()
    body, status = save(p, {"mustStayOn": {"11": True, "90": False}})
    assert status == 200 and kept["clean"]["mustStayOn"] == {"11": True, "90": False}
    p, kept = saver({"mustStayOn": {"11": True}})
    body, status = save(p, {"mustStayOn": {}})
    assert status == 200 and "mustStayOn" not in kept["clean"]


def test_a_bad_choice_is_refused_by_name_and_nothing_is_saved():
    p, kept = saver()
    body, status = save(p, {"mustStayOn": {"11": "yes"}})
    assert status == 400 and "mustStayOn" in body["error"] and not kept


def test_a_save_that_does_not_know_the_setting_leaves_it_as_it_is():
    p, kept = saver({"mustStayOn": {"11": True, "90": False}})
    body, status = save(p, {"siteName": "Home"})
    assert status == 200 and kept["clean"]["mustStayOn"] == {"11": True, "90": False}


def test_a_page_from_before_a_newer_save_cannot_write_over_it():
    p, kept = saver({"mustStayOn": {"11": True}, "_savedAt": 50.0})
    reply = p.handleSaveDashboardsConfig(_Action({"config": {"mustStayOn": {}}, "rev": "1.0"}))
    assert reply["status"] == 409 and not kept


def test_the_settings_page_is_told_what_it_can_tick_and_what_has_been_said(house, monkeypatch):
    import config_mixin
    _, devs = house
    p, _ = saver({"mustStayOn": {"11": True}})
    p._refuse_reflector = lambda action: None
    p._meter_choices = lambda: []
    p._effective_config = lambda: dict(p.cfg_store)
    p._thermostats_for_settings = lambda d: []
    p._room_folders = lambda: []
    p.guest_token, p.cam_login_hosts, p.cam_logins = "", set(), {}

    class Listed(list):
        folders = ()
    monkeypatch.setattr(config_mixin, "indigo", types.SimpleNamespace(
        devices=Listed(devs), actionGroups=type("Groups", (list,), {"folders": ()})()), raising=False)
    p.logger = MagicMock()
    reply = p.handleGetDashboardsConfig(_Action({}))
    assert reply["status"] == 200, reply["content"]
    body = json.loads(reply["content"])
    assert {"id": 90, "name": "Fridge Plug", "itself": True} in body["stayOnDevices"]
    assert body["config"]["mustStayOn"] == {"11": True}


def test_what_is_stored_is_shown_to_the_settings_page(house):
    p, _ = house
    p.cfg_store = {"mustStayOn": {"11": True}}
    p.cameras, p.main_cameras, p.swap_out_host, p.room_extras = [], [], "", {}
    p.control_pin, p.pin_required, p.favourites, p.custom_links = "", [], [], []
    p._hidden_scenes = lambda: set()
    assert p._effective_config()["mustStayOn"] == {"11": True}
