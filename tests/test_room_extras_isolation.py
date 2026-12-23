#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_room_extras_isolation.py
# Description: One room's roomExtras entry of the wrong shape must cost that
#              room its extras and nothing more (v3.25.0). It used to raise out
#              of _build_rooms_json every 30 s, so rooms.json went stale for
#              every room in the house. The Settings save now refuses such an
#              entry up front as well.
# Author:      CliveS & Claude Opus 5.5
# Date:        23-09-2026
# Version:     1.1 (3.59.3: sortOrder keeps a renamed device in its section)
from conftest import bare_plugin

SECTIONS = ("lights", "motion", "radiators", "windows", "sensors", "extras")


def _room(**kw):
    r = {k: [] for k in SECTIONS}
    r.update(kw)
    return r


def _plugin(extras):
    p = bare_plugin()
    p.room_extras = extras
    return p


def test_a_bad_room_does_not_stop_the_good_ones():
    p = _plugin({
        "Kitchen": ["not", "an", "object"],                 # wrong shape entirely
        "Hall": {"hideDeviceIds": [[1, 2]]},                # unhashable -> raises
        "Lounge": {"hideDeviceIds": [11], "plugs": [12]},   # fine
    })
    rooms = {"Kitchen": _room(lights=[1]), "Hall": _room(lights=[3]),
             "Lounge": _room(lights=[11, 12, 13])}
    p._merge_room_extras(rooms)
    assert rooms["Lounge"]["lights"] == [13]
    assert rooms["Lounge"]["plugs"] == [12]
    assert rooms["Kitchen"]["lights"] == [1]                 # untouched, not lost
    assert p.logger.warning.call_count == 2
    said = " ".join(str(c.args[0]) for c in p.logger.warning.call_args_list)
    assert "Kitchen" in said and "Hall" in said


def test_the_warning_is_once_per_fault_not_every_build():
    p = _plugin({"Kitchen": 5})
    for _ in range(3):
        p._merge_room_extras({"Kitchen": _room()})
    assert p.logger.warning.call_count == 1


def test_include_and_hide_still_work():
    p = _plugin({"Garage": {"include": {"sensors": [7]}, "hideDeviceIds": [8]}})
    rooms = {"Garage": _room(sensors=[8], extras=[7])}
    p._merge_room_extras(rooms)
    assert rooms["Garage"]["sensors"] == [7]
    assert rooms["Garage"]["extras"] == []


def test_a_rebuilt_json_file_is_written_only_when_it_changes(tmp_path):
    """v3.27.0: rooms.json and scenes.json were rewritten every 30 s because
    the _writeTs inside them always moved. Now only a real change writes."""
    p = bare_plugin()
    writes = []
    p._write_atomic = lambda path, data: (writes.append(path), open(path, "wb").write(data))
    path = str(tmp_path / "rooms.json")
    assert p._write_json_if_changed(path, {"_writeTs": 1, "rooms": {"Hall": [1]}}) is True
    assert p._write_json_if_changed(path, {"_writeTs": 2, "rooms": {"Hall": [1]}}) is False
    assert p._write_json_if_changed(path, {"_writeTs": 3, "rooms": {"Hall": [1, 2]}}) is True
    import os
    os.remove(path)                                   # someone deleted it
    assert p._write_json_if_changed(path, {"_writeTs": 4, "rooms": {"Hall": [1, 2]}}) is True
    assert len(writes) == 3


def test_a_fan_with_speeds_stands_with_the_rooms_switches(monkeypatch):
    """No page drew one (3.110.0): the classifier files it in `extras`. One that
    Settings has put somewhere, or hidden, is left where that put it."""
    import plugin as mod

    class SpeedControlDevice:
        def __init__(self, name):
            self.name = name

    class RelayDevice(SpeedControlDevice):
        pass
    devs = {1: SpeedControlDevice("Loft Fan"), 2: SpeedControlDevice("Attic Fan"), 3: RelayDevice("Heater"),
            4: SpeedControlDevice("Desk Fan"), 5: SpeedControlDevice("Old Fan")}
    monkeypatch.setattr(mod.indigo, "devices", devs)
    p = _plugin({"Hall": {"switches": [6], "plugs": [4], "hideDeviceIds": [5]}})
    rooms = {"Hall": _room(extras=[1, 2, 3, 4, 5, 999]), "Lounge": _room(extras=[3])}      # 999 was deleted
    p._merge_room_extras(rooms)
    p._fans_are_switches(rooms)
    assert rooms["Hall"]["switches"] == [6, 2, 1], "the user's own first, then the fans by name"
    assert rooms["Hall"]["plugs"] == [4] and 5 not in rooms["Hall"]["switches"]
    assert rooms["Hall"]["extras"] == [3, 999]
    assert "switches" not in rooms["Lounge"] and rooms["Lounge"]["extras"] == [3]


def test_a_deleted_pinned_device_does_not_stop_sorting(monkeypatch):
    """Review 24-09-2026 [25]: the sort key raised on an id whose device had
    been deleted, and one try around every room swallowed it, so that room and
    every room after it lost their order with nothing in the log."""
    from types import SimpleNamespace
    import plugin as mod
    devs = {1: SimpleNamespace(name="Zeta"), 2: SimpleNamespace(name="Alpha"),
            3: SimpleNamespace(name="Yew"), 4: SimpleNamespace(name="Beech")}
    monkeypatch.setattr(mod.indigo, "devices", devs)
    p = _plugin({})
    rooms = {"Hall": _room(lights=[1, 999, 2]),        # 999 was deleted
             "Lounge": _room(lights=[3, 4])}
    p._sort_room_sections(rooms)
    assert rooms["Hall"]["lights"] == [2, 1, 999]     # the missing id goes last
    assert rooms["Lounge"]["lights"] == [4, 3]        # a later room still sorts
    assert p.logger.warning.call_count == 0


def test_a_room_whose_sort_fails_is_warned_and_the_rest_still_sort(monkeypatch):
    from types import SimpleNamespace
    import plugin as mod
    monkeypatch.setattr(mod.indigo, "devices",
                        {3: SimpleNamespace(name="Yew"), 4: SimpleNamespace(name="Beech")})
    p = _plugin({})
    rooms = {"Hall": {"lights": None}, "Lounge": _room(lights=[3, 4])}
    p._sort_room_sections(rooms)
    assert rooms["Lounge"]["lights"] == [4, 3]
    assert p.logger.warning.call_count == 1
    assert "Hall" in str(p.logger.warning.call_args.args[0])


# ── sortOrder keeps a listed device in its section (3.59.3) ──────────────────
# Renaming "Twigs Light Plug" to "Twigs Plug" took the light word out of the
# name, so the classifier filed the plug in `extras`, which no page draws. It
# left the Living Room page and its All On / All Off, while the room's sort
# order still listed it among the lights.

def test_a_renamed_light_listed_in_the_sort_order_stays_a_light():
    p = _plugin({"Living Room": {"sortOrder": {"lights": [1, 5, 2]}}})
    rooms = {"Living Room": _room(lights=[1, 2], extras=[5, 9])}
    p._merge_room_extras(rooms)
    assert sorted(rooms["Living Room"]["lights"]) == [1, 2, 5]
    assert rooms["Living Room"]["extras"] == [9]


def test_the_sort_order_never_undoes_a_hide_a_pin_or_a_door():
    p = _plugin({"Living Room": {
        "sortOrder": {"lights": [5, 6, 7, 8]},
        "hideDeviceIds": [5],
        "plugs": [6],
        "fire": [7],
        "doors": [{"label": "Door", "relayIds": [8]}],
    }})
    rooms = {"Living Room": _room(extras=[5, 6, 7, 8])}
    p._merge_room_extras(rooms)
    r = rooms["Living Room"]
    assert r["lights"] == []
    assert r["plugs"] == [6] and r["fire"] == [7]
    assert r["extras"] == []


def test_a_pinned_switch_leaves_lights_even_when_forced_into_them():
    """A floor-heating switch is not a light (3.83.0): pinned under
    `switches` it gets its own section and leaves `lights`, a "Force into
    Lights" pin included, so no page counts it as a light."""
    p = _plugin({"En Suite": {"include": {"lights": [5]}, "switches": [5]}})
    rooms = {"En Suite": _room(lights=[5], extras=[5])}
    p._merge_room_extras(rooms)
    r = rooms["En Suite"]
    assert r["switches"] == [5]
    assert r["lights"] == [] and r["extras"] == []


def test_a_device_named_not_used_is_on_no_page():
    """The spare channel of a double wall switch is named NOT USED and must
    not be filed in any room section (3.84.0)."""
    from dash_common import is_not_used
    assert is_not_used(".En Suite Floor Heating - Switch 2 - NOT USED")
    assert is_not_used("Conservatory Fan Switch 2 - not  used")
    assert not is_not_used("Unused Room Light") and not is_not_used("Notused") and not is_not_used("")
    p = _plugin({})
    dev = type("D", (), {"deviceTypeId": "zwRelayType", "name": ".Bathroom Light - Switch 2 - NOT USED",
                         "__class__": None})()
    assert p._classify_device(dev) is None
    assert p._not_used(dev) is True


def test_the_sort_order_only_rescues_from_extras():
    """A device the classifier shows in another section stays where it is
    shown, and an id that is not in this room is not pulled into it."""
    p = _plugin({"Living Room": {"sortOrder": {"lights": [3, 4]}}})
    rooms = {"Living Room": _room(motion=[3])}
    p._merge_room_extras(rooms)
    assert rooms["Living Room"]["lights"] == []
    assert rooms["Living Room"]["motion"] == [3]


def test_a_sort_order_of_the_wrong_shape_is_ignored():
    p = _plugin({"Living Room": {"sortOrder": {"lights": 5, "extras": [5], "nope": [5]}}})
    rooms = {"Living Room": _room(extras=[5])}
    p._merge_room_extras(rooms)
    assert rooms["Living Room"]["extras"] == [5]
    assert p.logger.warning.call_count == 0


def test_a_device_pinned_by_include_is_not_also_rescued():
    """include takes what it pins out of extras; the sort order must see that,
    or a device pinned into Motion would show under Lights as well."""
    p = _plugin({"Living Room": {"include": {"motion": [5]},
                                 "sortOrder": {"lights": [5]}}})
    rooms = {"Living Room": _room(extras=[5])}
    p._merge_room_extras(rooms)
    assert rooms["Living Room"]["motion"] == [5]
    assert rooms["Living Room"]["lights"] == []


def test_a_hidden_device_listed_in_another_section_stays_hidden():
    """Review 16-12-2026 finding 89: hideDeviceIds ran before tv, plugs, fire,
    switches and include were added, so a hidden id listed in one of those
    still showed its tile (the En Suite floor heating switch is hidden this way)."""
    p = _plugin({"En Suite": {"hideDeviceIds": [5], "switches": [5], "plugs": [5],
                              "tv": [5], "fire": [5], "include": {"sensors": [5]}}})
    rooms = {"En Suite": _room(lights=[5, 6], extras=[5])}
    p._merge_room_extras(rooms)
    r = rooms["En Suite"]
    for k in ("switches", "plugs", "tv", "fire", "lights", "sensors", "extras"):
        assert 5 not in (r.get(k) or []), k
    assert r["lights"] == [6]
