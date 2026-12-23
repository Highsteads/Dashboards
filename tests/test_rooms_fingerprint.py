#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_rooms_fingerprint.py
# Description: rooms.json and changed.stamp carry the same short fingerprint of
#              the rooms (3.110.0), so an open page reads the rooms again when a
#              device joins or leaves one. The whole builder is run here, on
#              made-up folders and devices.
# Author:      CliveS & Claude Opus 5.6
# Date:        23-12-2026
# Version:     1.0

import json
import threading

import pytest

from conftest import FakeDev, bare_plugin, load_plugin_module

plugin = load_plugin_module()


class Folder:
    def __init__(self, fid, name):
        self.id, self.name = fid, name


class Folders(list):
    def iter(self):
        return iter(self)


class Devices(dict):
    folders = Folders([Folder(1, "Hall"), Folder(2, "Kitchen")])

    def iter(self):
        return iter(self.values())


def light(dev_id, name, folder=1):
    return FakeDev(name=name, cls="DimmerDevice", folderId=folder, dev_id=dev_id, states={})


@pytest.fixture
def house(tmp_path, monkeypatch):
    devs = Devices({7: light(7, "Hall Lamp"), 8: light(8, "Kitchen Light", 2)})
    monkeypatch.setattr(plugin.indigo, "devices", devs, raising=False)
    p = bare_plugin()
    p.cameras, p.room_extras = [], {}
    p._room_folders = lambda: ("Hall", "Kitchen")
    p._public_dashboards_dir = lambda: str(tmp_path)
    p._open_since_follow = lambda rooms: None
    p._boot_ts, p._dev_changes, p._dev_deleted = 1.0, {}, {}
    p._stamp_lock = threading.Lock()

    def read():
        p._build_rooms_json()
        with p._stamp_lock:
            p._write_stamp_locked("run")
        return (json.loads((tmp_path / "rooms.json").read_text(encoding="utf-8")),
                json.loads((tmp_path / plugin.STAMP_FILENAME).read_text(encoding="utf-8")))
    return p, devs, read


def test_the_file_and_the_stamp_say_the_same(house):
    _, _, read = house
    rooms, stamp = read()
    assert rooms["rooms"]["Hall"]["lights"] == [7]
    assert len(rooms["sig"]) == 12 and stamp["rooms"] == rooms["sig"]


def test_it_stays_as_it_is_while_only_readings_change(house):
    _, devs, read = house
    first = read()[1]["rooms"]
    devs[7].states = {"brightnessLevel": 40}
    devs[7].onState = True
    assert read()[1]["rooms"] == first


@pytest.mark.parametrize("change", ["joins", "leaves", "moves", "settings"])
def test_it_changes_when_a_rooms_things_do(house, change):
    p, devs, read = house
    first = read()[1]["rooms"]
    if change == "joins":
        devs[9] = light(9, "Hall Spot")
    elif change == "leaves":
        del devs[7]
    elif change == "moves":
        devs[7].folderId = 2
    else:
        p.room_extras = {"Hall": {"doors": [{"label": "Porch", "relayIds": []}]}}
    rooms, stamp = read()
    assert stamp["rooms"] == rooms["sig"] != first


def test_the_stamp_keeps_the_old_one_when_the_file_could_not_be_written(house, monkeypatch):
    p, devs, read = house
    first = read()[1]["rooms"]
    devs[9] = light(9, "Hall Spot")
    monkeypatch.setattr(plugin, "log", lambda m, level="INFO": None)
    monkeypatch.setattr(p, "_write_json_if_changed", lambda *a, **k: 1 / 0)
    p._build_rooms_json()
    with p._stamp_lock:
        p._write_stamp_locked("run")
    assert p._rooms_sig == first, "a page told of a new list would read the old file and ask for ever"


def test_no_fingerprint_until_the_rooms_have_been_built(house, tmp_path):
    p, _, _ = house
    with p._stamp_lock:
        p._write_stamp_locked("run")
    assert json.loads((tmp_path / plugin.STAMP_FILENAME).read_text(encoding="utf-8"))["rooms"] == ""
