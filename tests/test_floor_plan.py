#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_floor_plan.py
# Description: The floor plan's server side (3.81.0): the floorPlan setting is
#              cleaned or refused by name, a Settings save keeps, replaces or
#              removes it, and the floorPlan message (behind the API key, never
#              rooms.json in /public) hands it to the page. The plan in
#              these tests is made up; no house's plan is published.
# Author:      CliveS & Claude Opus 5.5
# Date:        14-12-2026
# Version:     1.1 (14-12-2026: plan moved behind the API key; size limits)
import json
from unittest.mock import MagicMock

from conftest import bare_plugin, load_plugin_module

plugin = load_plugin_module()
import dash_common   # noqa: E402

PLAN = {"width": 400, "height": 300,
        "rooms": [{"room": "Kitchen", "points": [[0, 0], [200, 0], [200, 150], [0, 150]]},
                  {"room": "Hall", "label": "", "at": [250, 200],
                   "points": [[200, 0], [400, 0], [400, 300], [200, 300]]}],
        "shapes": [{"label": "Cupboard", "points": [[0, 150], [50, 150], [50, 200]]}]}


class Action:
    def __init__(self, body):
        self.props = {"request_body": json.dumps(body), "headers": {"Content-Type": "application/json"}}


def _settings_plugin(store=None):
    p = bare_plugin()
    saved = []

    def _save(clean):
        saved.append(clean)
        return dict(clean)
    p._save_config_store = _save
    p._write_config_js = MagicMock()
    p._build_rooms_json = MagicMock()
    p._build_scenes_json = MagicMock()
    p.cfg_store = dict(store or {})
    p.cameras = []
    p.pluginPrefs = {}
    return p, saved


def _post(p, cfg):
    reply = p.handleSaveDashboardsConfig(Action({"config": cfg, "rev": p._config_rev()}))
    return reply["status"], json.loads(reply["content"])


def test_a_plan_is_cleaned():
    out, err = dash_common.clean_floor_plan(PLAN)
    assert err == ""
    assert out["width"] == 400 and out["height"] == 300
    assert out["rooms"][0] == {"room": "Kitchen", "label": "Kitchen",
                               "points": [[0.0, 0.0], [200.0, 0.0], [200.0, 150.0], [0.0, 150.0]]}
    assert out["rooms"][1]["label"] == "" and out["rooms"][1]["at"] == [250.0, 200.0]
    assert out["shapes"] == [{"label": "Cupboard", "points": [[0.0, 150.0], [50.0, 150.0], [50.0, 200.0]]}]
    assert dash_common.clean_floor_plan(None) == (None, "")
    assert dash_common.clean_floor_plan({}) == (None, "")


def test_a_bad_plan_is_refused_by_name_and_never_half_kept():
    def bad(**change):
        p = json.loads(json.dumps(PLAN))
        for k, v in change.items():
            if k.startswith("room0_"):
                p["rooms"][0][k[6:]] = v
            else:
                p[k] = v
        return dash_common.clean_floor_plan(p)
    for plan, word in ((bad(width=True), "floorPlan.width"), (bad(width=10), "floorPlan.width"),
                       (bad(height=float("nan")), "floorPlan.height"), (bad(rooms="x"), "floorPlan.rooms"),
                       (bad(rooms=[]), "at least one room"), (bad(room0_room=" "), "must name a room"),
                       (bad(room0_points=[[0, 0], [1, 1]]), "3 to"), (bad(room0_points=[[0, 0], [1, 1], [500, 1]]), "outside"),
                       (bad(room0_points=[[0, 0], [1, "a"], [2, 2]]), "not a number"),
                       (bad(room0_points=[[0, 0], [1, 1, 1], [2, 2]]), "[x, y] pair"),
                       (bad(room0_at=[999, 1]), ".at"), (bad(shapes={}), "floorPlan.shapes"),
                       (dash_common.clean_floor_plan([1]), "must be an object")):
        out, err = plan
        assert out is None and word in err, (word, err)
    too_many = json.loads(json.dumps(PLAN))
    too_many["shapes"] = too_many["shapes"] * (dash_common.FLOOR_PLAN_MAX_SHAPES + 1)
    assert "at most" in dash_common.clean_floor_plan(too_many)[1]


def test_a_save_keeps_replaces_or_removes_the_plan():
    p, saved = _settings_plugin({})
    status, _ = _post(p, {"floorPlan": PLAN})
    assert status == 200 and saved[-1]["floorPlan"]["rooms"][0]["room"] == "Kitchen"
    p.cfg_store = dict(saved[-1])
    status, _ = _post(p, {"floorPlan": {}})
    assert status == 200 and "floorPlan" not in saved[-1], "an empty plan removes it"
    p2, saved2 = _settings_plugin({})
    status, body = _post(p2, {"floorPlan": {"width": 400, "height": 300, "rooms": []}})
    assert status == 400 and "floorPlan.rooms" in body["error"] and saved2 == []


def test_a_save_that_sends_the_plan_back_keeps_it_unchanged():
    clean, _ = dash_common.clean_floor_plan(PLAN)
    p, saved = _settings_plugin({"floorPlan": clean})
    status, _ = _post(p, {"floorPlan": clean, "siteName": "Home"})
    assert status == 200 and saved[-1]["floorPlan"] == clean


def test_rooms_json_never_carries_the_plan(tmp_path, monkeypatch):
    """rooms.json is in /public, served to anyone who reaches the web server,
    so a house's layout stays out of it (review, 14-12-2026)."""
    p = bare_plugin()
    clean, _ = dash_common.clean_floor_plan(PLAN)
    p.cfg_store = {"floorPlan": clean}
    p.cameras = []
    p.room_extras = {}
    p._room_folders = lambda: []
    p._public_dashboards_dir = lambda: str(tmp_path)
    ind = plugin.indigo
    monkeypatch.setattr(ind.devices, "folders", MagicMock(iter=lambda: iter([])), raising=False)
    monkeypatch.setattr(ind.devices, "iter", lambda *a, **k: iter([]), raising=False)
    out = p._build_rooms_json()
    assert "floorPlan" not in out
    assert "Cupboard" not in (tmp_path / "rooms.json").read_text()


def _ask(p):
    reply = p.handleFloorPlan(Action({}))
    return reply["status"], json.loads(reply["content"])


def test_the_plan_message_hands_back_the_cleaned_plan():
    p = bare_plugin()
    clean, _ = dash_common.clean_floor_plan(PLAN)
    p.cfg_store = {"floorPlan": clean}
    status, body = _ask(p)
    assert status == 200 and body["plan"] == clean
    p.cfg_store = {}
    status, body = _ask(p)
    assert status == 200 and body["plan"] is None and "error" not in body
    p.cfg_store = {"floorPlan": {"width": 1}}           # a store edited by hand
    p.logger = MagicMock()
    status, body = _ask(p)
    assert status == 200 and body["plan"] is None and "floorPlan.width" in body["error"]
    assert p.logger.warning.call_count == 1, "a bad stored plan is logged, not sent"
    _ask(p)
    assert p.logger.warning.call_count == 1, "logged once per fault, not on every request"
    p.cfg_store = {"floorPlan": clean}
    _ask(p)
    p.cfg_store = {"floorPlan": {"width": 1}}
    _ask(p)
    assert p.logger.warning.call_count == 2, "the same fault again after a good plan is logged again"


def test_the_plan_message_is_declared_and_read_only():
    import xml.etree.ElementTree as ET
    root = ET.parse(plugin.__file__.replace("plugin.py", "Actions.xml")).getroot()
    act = [a for a in root.findall("Action") if a.get("id") == "floorPlan"]
    assert act and act[0].get("uiPath") == "hidden"
    assert act[0].findtext("CallbackMethod") == "handleFloorPlan"


def test_a_room_size_is_kept_and_checked():
    sq = [[0, 0], [10, 0], [10, 10]]
    out, err = dash_common.clean_floor_plan({"width": 400, "height": 300, "rooms": [{"room": "A", "size": " 3.5m x 2.6m ", "points": sq}]})
    assert err == "" and out["rooms"][0]["size"] == "3.5m x 2.6m"
    out, _ = dash_common.clean_floor_plan({"width": 400, "height": 300, "rooms": [{"room": "A", "size": "", "points": sq}]})
    assert "size" not in out["rooms"][0], "an empty size is left out"
    _, err = dash_common.clean_floor_plan({"width": 400, "height": 300, "rooms": [{"room": "A", "size": "x" * 31, "points": sq}]})
    assert "size" in err


def test_size_limits_are_enforced():
    pts = [[i % 400, (i * 7) % 300] for i in range(dash_common.FLOOR_PLAN_MAX_POINTS + 1)]
    _, err = dash_common.clean_floor_plan({"width": 400, "height": 300, "rooms": [{"room": "A", "points": pts}]})
    assert "points" in err
    sq = [[0, 0], [10, 0], [10, 10]]
    _, err = dash_common.clean_floor_plan({"width": 400, "height": 300, "rooms": [{"room": "A", "label": "x" * 41, "points": sq}]})
    assert "label" in err
    _, err = dash_common.clean_floor_plan({"width": 400, "height": 300, "rooms": [{"room": "R" * 200, "points": sq}]})
    assert "room" in err
    many = [{"room": "A", "points": sq}] * (dash_common.FLOOR_PLAN_MAX_SHAPES + 1)
    _, err = dash_common.clean_floor_plan({"width": 400, "height": 300, "rooms": many})
    assert err


def test_a_room_may_place_each_radiator_reading():
    """3.85.0: a long hall with a valve at each end places each reading."""
    from dash_common import clean_floor_plan
    base = {"width": 100, "height": 100, "rooms": [{"room": "Hall", "points": [[0, 0], [100, 0], [100, 100]],
            "readings": [{"id": 7, "at": [10, 90]}]}]}
    plan, err = clean_floor_plan(base)
    assert err == "" and plan["rooms"][0]["readings"] == [{"id": 7, "at": [10.0, 90.0]}]
    for bad in ([{"id": "7", "at": [1, 1]}], [{"id": 7, "at": [500, 1]}], "x", [{"id": True, "at": [1, 1]}]):
        b = dict(base, rooms=[dict(base["rooms"][0], readings=bad)])
        assert clean_floor_plan(b)[0] is None


def test_openings_are_cleaned():
    """3.88.0: windows and doors placed on the walls."""
    from dash_common import clean_floor_plan
    base = {"width": 100, "height": 100, "rooms": [{"room": "Den", "points": [[0, 0], [100, 0], [100, 100]]}],
            "openings": [{"id": 5, "from": [0, 10], "to": [0, 40]}]}
    plan, err = clean_floor_plan(base)
    assert err == "" and plan["openings"] == [{"id": 5, "from": [0.0, 10.0], "to": [0.0, 40.0]}]
    for bad in ("x", [{"id": "5", "from": [0, 1], "to": [0, 2]}], [{"id": 5, "from": [0, 1], "to": [0, 1]}],
                [{"id": 5, "from": [0, 1], "to": [0, 200]}], [{"id": 5, "from": [0, 1]}]):
        assert clean_floor_plan(dict(base, openings=bad))[0] is None


def test_opening_kind_hinge_flip():
    """3.89.0: how an opening opens."""
    from dash_common import clean_floor_plan
    base = {"width": 100, "height": 100, "rooms": [{"room": "Den", "points": [[0, 0], [100, 0], [100, 100]]}]}
    good = {"id": 5, "from": [0, 10], "to": [0, 40], "kind": "sliding", "hinge": "to", "flip": True}
    plan, err = clean_floor_plan(dict(base, openings=[good]))
    assert err == "" and plan["openings"][0]["kind"] == "sliding" and plan["openings"][0]["hinge"] == "to" and plan["openings"][0]["flip"] is True
    assert clean_floor_plan(dict(base, openings=[dict(good, kind="overhead")]))[1] == ""
    for bad in ({"kind": "folding"}, {"hinge": "left"}, {"flip": "yes"}):
        assert clean_floor_plan(dict(base, openings=[dict(good, **bad)]))[0] is None


def test_opening_without_sensor_and_lines():
    base = {"width": 400, "height": 300, "rooms": [{"room": "Garage", "points": [[0, 0], [300, 0], [300, 300]]}]}
    plan, err = dash_common.clean_floor_plan(dict(base, openings=[{"label": " Left door ", "from": [20, 300], "to": [120, 300]}],
                                      lines=[{"from": [150, 0], "to": [150, 300]}]))
    assert err == ""
    assert plan["openings"] == [{"from": [20, 300], "to": [120, 300], "label": "Left door"}]
    assert plan["lines"] == [{"from": [150, 0], "to": [150, 300]}]
    assert dash_common.clean_floor_plan(dict(base, openings=[{"id": 0, "from": [1, 1], "to": [2, 2]}]))[1]
    assert dash_common.clean_floor_plan(dict(base, openings=[{"label": 5, "from": [1, 1], "to": [2, 2]}]))[1]
    assert dash_common.clean_floor_plan(dict(base, lines=[{"from": [1, 1], "to": [1, 1]}]))[1]
    assert dash_common.clean_floor_plan(dict(base, lines=[{"from": [1, 1], "to": [900, 1]}]))[1]


def test_marks_are_cleaned():
    base = {"width": 400, "height": 300, "rooms": [{"room": "Garage", "points": [[0, 0], [300, 0], [300, 300]]}]}
    plan, err = dash_common.clean_floor_plan(dict(base, marks=[{"id": 5, "at": [10, 20]}, {"id": 6, "at": [30, 40], "kind": "motion"}]))
    assert err == ""
    assert plan["marks"] == [{"id": 5, "at": [10, 20]}, {"id": 6, "at": [30, 40], "kind": "motion"}]
    for bad in ({"id": 0, "at": [1, 1]}, {"id": 5, "at": [900, 1]}, {"id": 5, "at": [1, 1], "kind": "camera"}, {"id": 5}):
        assert dash_common.clean_floor_plan(dict(base, marks=[bad]))[1]


def test_an_unknown_key_is_refused_by_name():
    # review 16-12-2026 (87): a typing slip used to save cleanly and the
    # windows never appeared.
    import copy
    base = copy.deepcopy(PLAN)
    base["openings"] = [{"id": 5, "from": [0, 50], "to": [0, 100]}]
    base["marks"] = [{"id": 6, "at": [10, 10]}]
    base["lines"] = [{"from": [10, 10], "to": [20, 20]}]
    base["rooms"][0]["readings"] = [{"id": 7, "at": [20, 20]}]
    assert dash_common.clean_floor_plan(base)[1] == ""
    cases = [
        ((), "opening", "floorPlan.opening is not one of"),
        (("rooms", 0), "sise", "floorPlan.rooms[0].sise is not one of"),
        (("shapes", 0), "room", "floorPlan.shapes[0].room is not one of"),
        (("openings", 0), "hinged", "floorPlan.openings[0].hinged is not one of"),
        (("lines", 0), "dash", "floorPlan.lines[0].dash is not one of"),
        (("marks", 0), "type", "floorPlan.marks[0].type is not one of"),
        (("rooms", 0, "readings", 0), "where", "floorPlan.rooms[0].readings[0].where is not one of"),
    ]
    for where, key, words in cases:
        plan = copy.deepcopy(base)
        node = plan
        for step in where:
            node = node[step]
        node[key] = 1
        out, err = dash_common.clean_floor_plan(plan)
        assert out is None and err.startswith(words), (where, key, err)


def test_the_live_shape_of_plan_still_passes():
    # Every key the house's own plan uses (16-12-2026) is still accepted.
    plan = {"width": 913, "height": 1570,
            "rooms": [{"room": "Hall", "label": "Hall", "size": "1m", "at": [10, 10],
                       "readings": [{"id": 1, "at": [5, 5]}], "points": [[0, 0], [100, 0], [100, 100]]}],
            "shapes": [{"label": "Coats", "points": [[0, 0], [10, 0], [10, 10]]}],
            "openings": [{"id": 2, "label": "x", "kind": "hinged", "hinge": "to", "flip": True, "from": [0, 1], "to": [0, 9]}],
            "lines": [{"from": [1, 1], "to": [2, 2]}],
            "marks": [{"id": 3, "at": [4, 4], "kind": "light"}]}
    out, err = dash_common.clean_floor_plan(plan)
    assert err == "" and out["openings"][0]["flip"] is True
