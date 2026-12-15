#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_device_names.py
# Description: Whose device is this? (3.100.0), the server's side: the names
#              are cleaned or refused, a Settings save keeps or removes them,
#              the hidden deviceNames message hands them to a page that holds
#              the key, and the public config.js says only whether there are
#              any. Names are made up.
# Author:      CliveS & Claude Fable 5.2
# Date:        15-12-2026
# Version:     1.0
import json
from unittest.mock import MagicMock

import pytest
from conftest import bare_plugin, load_plugin_module

plugin = load_plugin_module()
import dash_common   # noqa: E402

NAMES = ["Sam's iPhone", "Kitchen tablet"]


class Action:
    def __init__(self, body):
        self.props = {"request_body": json.dumps(body), "headers": {"Content-Type": "application/json"}}


def _plugin(store=None):
    p = bare_plugin()
    saved = []

    def _save(data):
        saved.append(dict(data, _savedAt=1000.0 + len(saved)))
        return saved[-1]
    p._save_config_store = _save
    for name in ("_write_config_js", "_build_rooms_json", "_build_scenes_json"):
        setattr(p, name, MagicMock())
    p.cfg_store = dict(store or {})
    p.cameras = []
    p.pluginPrefs = {}
    p.logger = MagicMock()
    return p, saved


def test_cleaning():
    clean = dash_common.clean_device_names
    assert clean(None) == clean([]) == clean(["", "  "]) == ([], "")
    assert clean(["  Sam's   iPhone ", "SAM'S IPHONE", "a\nb"]) == (["Sam's iPhone", "a b"], "")
    for bad, part in (("Sam", "must be a list"), ([1], "must be a list"), ({"a": 1}, "must be a list"),
                      (["x" * 41], "longer than 40"), ([f"n{i}" for i in range(21)], "at most 20")):
        out, err = clean(bad)
        assert out == [] and part in err, bad
    assert clean(["x" * 40])[0] == ["x" * 40]


def test_a_settings_save_keeps_refuses_or_removes_them():
    p, saved = _plugin({"deviceNames": NAMES})
    # What an open page does: it sends back the settings it was given.
    for name, value in (("main_cameras", []), ("swap_out_host", ""), ("room_extras", {}), ("control_pin", ""),
                        ("pin_required", []), ("favourites", []), ("custom_links", [])):
        setattr(p, name, value)
    p._hidden_scenes = lambda: set()
    loaded = p._effective_config()
    r = p.handleSaveDashboardsConfig(Action({"config": dict(loaded, siteName="Home"), "rev": p._config_rev()}))
    assert r["status"] == 200 and saved[-1]["deviceNames"] == NAMES
    r = p.handleSaveDashboardsConfig(Action({"config": {"deviceNames": [*NAMES, " "]}, "rev": p._config_rev()}))
    assert r["status"] == 200 and saved[-1]["deviceNames"] == NAMES
    count = len(saved)
    r = p.handleSaveDashboardsConfig(Action({"config": {"deviceNames": "Sam"}, "rev": p._config_rev()}))
    assert r["status"] == 400 and "deviceNames" in r["content"] and len(saved) == count
    r = p.handleSaveDashboardsConfig(Action({"config": {"deviceNames": []}, "rev": p._config_rev()}))
    assert r["status"] == 200 and "deviceNames" not in saved[-1]


@pytest.mark.parametrize("stored,names", [(NAMES, NAMES), (None, []), ("bad", []), ([5], [])])
def test_the_message_hands_over_the_names(stored, names):
    p, _ = _plugin({} if stored is None else {"deviceNames": stored})
    r = p.handleDeviceNames(Action({}))
    assert r["status"] == 200 and json.loads(r["content"]) == {"ok": True, "names": names}


def test_the_message_is_declared_hidden():
    import xml.etree.ElementTree as ET
    root = ET.parse(plugin.__file__.replace("plugin.py", "Actions.xml")).getroot()
    act = [a for a in root.findall("Action") if a.get("id") == "deviceNames"]
    assert len(act) == 1 and act[0].get("uiPath") == "hidden"
    assert act[0].findtext("CallbackMethod") == "handleDeviceNames"


def test_config_js_says_only_whether_there_are_names():
    """config.js is in /public, which anyone who can reach the server can read."""
    from conftest import plugin_source_files
    path = [f for f in plugin_source_files() if f.endswith("publish_mixin.py")][0]
    lines = [ln.strip() for ln in open(path, encoding="utf-8")
             if "deviceNames" in ln and not ln.strip().startswith("#")]
    assert lines == ['cfg["askDevice"] = bool(clean_device_names(store.get("deviceNames"))[0])']
