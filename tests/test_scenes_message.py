#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_scenes_message.py
# Description: The Scenes page's list (3.114.0): the action groups by folder,
#              sent by a message behind the API key and never written into
#              /public (F-218); a hidden one is a number and no name; what a
#              press will do comes from Indigo's own description; and the two
#              flags that take Floor plan and Scenes out of a menu.
# Author:      CliveS & Claude Opus 5.6
# Date:        24-12-2026
# Version:     1.0
import json
import os
import xml.etree.ElementTree as ET
from types import SimpleNamespace as NS

from conftest import SP, bare_plugin, load_plugin_module

plugin = load_plugin_module()


class Groups(list):
    folders = [NS(id=1, name="Kitchen"), NS(id=2, name="garden"), NS(id=3, name="Tests")]


def _ag(id_, name, folder=0, about=""):
    return NS(id=id_, name=name, folderId=folder, description=about)


HOUSE = [_ag(11, "Kitchen Lights On", 1, "Every spot light\nand more that no row has space for"), _ag(12, "kitchen lights off", 1),
         _ag(21, "Path", 2, "   "), _ag(31, "Probe", 3, "x" * 200), _ag(41, "Alone"), _ag(42, "No text", 0, None)]


def _plugin(monkeypatch, hidden=(), groups=HOUSE):
    monkeypatch.setattr(plugin.indigo, "actionGroups", Groups(groups), raising=False)
    p = bare_plugin()
    p.cfg_store = {"hiddenScenes": list(hidden)}
    return p


def _ask(p, body="{}"):
    reply = p.handleScenes(NS(props={"request_body": body, "headers": {}}))
    return reply["status"], json.loads(reply["content"])


def test_the_list_is_by_folder_with_what_each_one_does(monkeypatch):
    p = _plugin(monkeypatch)
    p._build_scenes_json()
    status, out = _ask(p)
    assert status == 200 and out["ok"] is True and out["hidden"] == 0
    assert [(f["name"], f["folder"], [s["id"] for s in f["scenes"]]) for f in out["folders"]] == [
        ("garden", True, [21]), ("Kitchen", True, [12, 11]), ("Tests", True, [31]), ("", False, [41, 42])], \
        "by name, whatever the capitals, and those in no folder last"
    about = {s["id"]: s["about"] for f in out["folders"] for s in f["scenes"]}
    assert about[11] == "Every spot light", "the first line of the description"
    assert about[12] == about[21] == about[42] == ""
    assert len(about[31]) == 120 and about[31].endswith("x\u2026"), "no longer than a row can show"


def test_a_hidden_scene_is_a_number_and_never_a_name(monkeypatch):
    p = _plugin(monkeypatch, hidden=["Path", "11", "folder:Tests"])
    p._build_scenes_json()
    out = _ask(p)[1]
    assert out["hidden"] == 3
    text = json.dumps(out)
    assert "Path" not in text and "Probe" not in text and "Lights On" not in text
    p = _plugin(monkeypatch, hidden=["folder:General"])
    p._build_scenes_json()
    out = _ask(p)[1]
    assert out["hidden"] == 2 and all(f["folder"] for f in out["folders"]), "a choice saved before 3.114.0 still counts"


def test_nothing_is_written_and_the_old_file_goes(monkeypatch, tmp_path):
    p = _plugin(monkeypatch)
    p._public_dashboards_dir = lambda: str(tmp_path)
    old, kept = tmp_path / "scenes.json", tmp_path / "rooms.json"
    old.write_text("{}")
    kept.write_text("{}")
    p._remove_public_scenes()
    p._build_scenes_json()
    assert os.listdir(tmp_path) == ["rooms.json"], "no file names the action groups to the network"
    p._remove_public_scenes()
    p.logger.warning.assert_not_called()
    src = open(os.path.join(SP, "plugin.py"), encoding="utf-8").read()
    start = src[src.index("    def startup(self"):]
    assert "self._remove_public_scenes()" in start[:start.index("\n    def ", 10)], "at every start"


def test_a_fault_keeps_the_last_list_and_none_yet_is_asked_again(monkeypatch):
    p = _plugin(monkeypatch)
    status, out = _ask(p)
    assert status == 503 and out["pending"] is True
    p._build_scenes_json()
    monkeypatch.setattr(plugin.indigo, "actionGroups", None, raising=False)
    p._build_scenes_json()
    assert len(_ask(p)[1]["folders"]) == 4
    assert _ask(p, "[1]")[0] == 400, "a body that is no object"


def test_the_action_is_there_and_hidden():
    act = [a for a in ET.parse(os.path.join(SP, "Actions.xml")).getroot().iter("Action") if a.get("id") == "scenes"]
    assert len(act) == 1 and act[0].get("uiPath") == "hidden" and act[0].findtext("CallbackMethod") == "handleScenes"


def test_the_two_pages_leave_the_menu_of_a_house_with_nothing_for_them(monkeypatch):
    def flags(p):
        monkeypatch.setattr(p, "_plugin_present", lambda _id: False, raising=False)
        f = p._feature_flags()
        return f["floorPlan"], f["scenes"]
    p = _plugin(monkeypatch)
    assert flags(p) == (False, True), "scenes that nobody has read yet are not called none"
    p._build_scenes_json()
    assert flags(p) == (False, True)
    p.cfg_store = {"floorPlan": {"width": "a mistake"}, "hiddenScenes": ["folder:Kitchen", "folder:garden", "folder:Tests", "folder:General"]}
    p._build_scenes_json()
    assert flags(p) == (True, False), "a drawing with a mistake has a page, which says what it is"
