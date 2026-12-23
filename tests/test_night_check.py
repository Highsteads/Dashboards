#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_night_check.py
# Description: The Night check page's server side (3.99.0): the nightCheck
#              setting is cleaned or refused by name, the nightCheck message
#              hands it to the page with the store's revision, saveNightCheck
#              saves it alone and refuses a stale revision, and a Settings
#              save keeps or removes it. Device ids are made up.
# Author:      CliveS & Claude Opus 5.5
# Date:        15-12-2026
# Version:     1.1 (15-12-2026, after review: no exception text to the page;
#              config.js never carries it; the chooser keeps its revision)
import json
from unittest.mock import MagicMock

from conftest import bare_plugin, load_plugin_module

plugin = load_plugin_module()
import dash_common   # noqa: E402


class Action:
    def __init__(self, body):
        self.props = {"request_body": json.dumps(body), "headers": {"Content-Type": "application/json"}}


def _plugin(store=None):
    p = bare_plugin()
    saved = []

    def _save(data):
        data = dict(data)
        data["_savedAt"] = 1000.0 + len(saved)
        saved.append(data)
        return data
    p._save_config_store = _save
    p._write_config_js = MagicMock()
    p._build_rooms_json = MagicMock()
    p._build_scenes_json = MagicMock()
    p.cfg_store = dict(store or {})
    p.cameras = []
    p.pluginPrefs = {}
    p.logger = MagicMock()
    return p, saved


def _reply(r):
    return r["status"], json.loads(r["content"])


def test_cleaning():
    clean = dash_common.clean_night_check
    assert clean(None) == (None, "")
    assert clean({}) == (None, "")
    out, err = clean({"openings": [5, "6", 5], "locks": [7]})
    assert err == "" and out == {"openings": [5, 6], "locks": [7], "garages": []}
    for bad, part in (([], "must be an object"), ({"doors": []}, "nightCheck.doors"),
                      ({"openings": 5}, "nightCheck.openings"), ({"openings": [True]}, "nightCheck.openings"),
                      ({"openings": [0]}, "nightCheck.openings"), ({"openings": [1.5]}, "nightCheck.openings"),
                      ({"openings": ["1a"]}, "nightCheck.openings"), ({"locks": [-3]}, "nightCheck.locks"),
                      ({"garages": list(range(1, 400))}, "at most")):
        out, err = clean(bad)
        assert out is None and part in err, (bad, err)


def test_the_message_hands_back_the_choice_and_revision():
    p, _ = _plugin({"nightCheck": {"openings": [1], "locks": [], "garages": []}, "_savedAt": 5.0})
    status, body = _reply(p.handleNightCheck(Action({})))
    assert status == 200 and body["setup"]["openings"] == [1] and body["rev"] == p._config_rev()
    p.cfg_store = {}
    status, body = _reply(p.handleNightCheck(Action({})))
    assert status == 200 and body["setup"] is None and "error" not in body
    p.cfg_store = {"nightCheck": {"windows": [1]}}
    status, body = _reply(p.handleNightCheck(Action({})))
    assert status == 200 and body["setup"] is None and "nightCheck.windows" in body["error"]


def test_save_keeps_everything_else_and_checks_the_revision():
    p, saved = _plugin({"siteName": "Home", "_savedAt": 5.0})
    rev = p._config_rev()
    status, body = _reply(p.handleSaveNightCheck(Action({"setup": {"openings": [3, 4]}, "rev": rev})))
    assert status == 200 and body["ok"] and body["setup"] == {"openings": [3, 4], "locks": [], "garages": []}
    assert saved[-1]["siteName"] == "Home" and saved[-1]["nightCheck"]["openings"] == [3, 4]
    assert body["rev"] == p._config_rev() != rev, "the reply carries the new revision"
    # A page opened before that save is refused, and nothing is written.
    status, body = _reply(p.handleSaveNightCheck(Action({"setup": {"openings": [9]}, "rev": rev})))
    assert status == 409 and body.get("stale") and len(saved) == 1
    status, body = _reply(p.handleSaveNightCheck(Action({"setup": {"openings": [9]}})))
    assert status == 409, "no revision at all is refused too"
    # A bad choice is refused by name.
    status, body = _reply(p.handleSaveNightCheck(Action({"setup": {"openings": "x"}, "rev": p._config_rev()})))
    assert status == 400 and "nightCheck.openings" in body["error"] and len(saved) == 1
    # A null choice removes it.
    status, body = _reply(p.handleSaveNightCheck(Action({"setup": None, "rev": p._config_rev()})))
    assert status == 200 and body["setup"] is None and "nightCheck" not in saved[-1]


def test_a_failed_write_is_an_error_not_a_save():
    p, _ = _plugin({"_savedAt": 5.0})

    def _boom(_data):
        raise OSError("disk full")
    p._save_config_store = _boom
    status, body = _reply(p.handleSaveNightCheck(Action({"setup": {"openings": [1]}, "rev": p._config_rev()})))
    assert status == 500 and not body["ok"] and "disk full" not in body["error"], "the detail goes to the log, not the page"
    assert "disk full" in str(p.logger.error.call_args)
    assert "nightCheck" not in p.cfg_store


def test_a_settings_save_keeps_or_removes_it():
    nc = {"openings": [1], "locks": [2], "garages": []}
    p, saved = _plugin({"nightCheck": nc})
    r = p.handleSaveDashboardsConfig(Action({"config": {"nightCheck": nc, "siteName": "Home"}, "rev": p._config_rev()}))
    assert r["status"] == 200 and saved[-1]["nightCheck"] == nc
    r = p.handleSaveDashboardsConfig(Action({"config": {"nightCheck": {"openings": "x"}}, "rev": p._config_rev()}))
    assert r["status"] == 400
    r = p.handleSaveDashboardsConfig(Action({"config": {"nightCheck": None}, "rev": p._config_rev()}))
    assert r["status"] == 200 and "nightCheck" not in saved[-1]


def test_both_messages_are_declared_hidden():
    import xml.etree.ElementTree as ET
    root = ET.parse(plugin.__file__.replace("plugin.py", "Actions.xml")).getroot()
    for aid, cb in (("nightCheck", "handleNightCheck"), ("saveNightCheck", "handleSaveNightCheck")):
        act = [a for a in root.findall("Action") if a.get("id") == aid]
        assert act and act[0].get("uiPath") == "hidden" and act[0].findtext("CallbackMethod") == cb


def test_the_choice_never_reaches_a_public_file(tmp_path, monkeypatch):
    p, _ = _plugin({"nightCheck": {"openings": [424242], "locks": [], "garages": []}})
    p.room_extras = {}
    p._room_folders = lambda: []
    p._public_dashboards_dir = lambda: str(tmp_path)
    del p._build_rooms_json          # the real builder, not _plugin()'s stand-in
    ind = plugin.indigo
    monkeypatch.setattr(ind.devices, "folders", MagicMock(iter=lambda: iter([])), raising=False)
    monkeypatch.setattr(ind.devices, "iter", lambda *a, **k: iter([]), raising=False)
    p._build_rooms_json()
    assert "424242" not in (tmp_path / "rooms.json").read_text()


def test_config_js_never_carries_the_choice():
    """config.js is in /public: it is built from named keys, and nightCheck is
    not one of them."""
    from conftest import plugin_source_files
    src = "\n".join(open(f, encoding="utf-8").read() for f in plugin_source_files() if f.endswith("publish_mixin.py"))
    assert src and "nightCheck" not in src


def test_the_chooser_saves_with_its_own_revision_and_keeps_every_chosen_device():
    """A background refresh of the revision while the list is open must not
    let a save overwrite another screen's newer choice (review, 15-12-2026),
    and a chosen device the list would not offer is shown, not dropped. The
    page itself is run in test_nightcheck_page.mjs."""
    import pathlib
    page = (pathlib.Path(plugin.__file__).parent.parent / "Resources" / "static" / "pages" / "nightcheck.html").read_text()
    assert "CHOOSER_REV = house.rev;" in page
    assert 'message("saveNightCheck", { setup: setup, rev: CHOOSER_REV })' in page
    assert "rev: house.rev" not in page
    assert "no longer in the house" in page and "switched off in Indigo" in page


def test_an_infinite_number_is_a_plain_refusal():
    """Findings 50 and 64: JSON's Infinity and 1e999 read as float('inf'),
    and int() of that raised OverflowError past the guard: a 500."""
    clean = dash_common.clean_night_check
    for bad in (float("inf"), float("-inf"), float("nan"), 10 ** 400):
        out, err = clean({"openings": [bad]})
        assert out is None and "nightCheck.openings" in err, bad
    p, saved = _plugin({"_savedAt": 5.0})
    act = Action({})
    act.props["request_body"] = '{"setup": {"openings": [Infinity, 1e999]}, "rev": "%s"}' % p._config_rev()
    status, body = _reply(p.handleSaveNightCheck(act))
    assert status == 400 and "nightCheck.openings" in body["error"] and not saved
    # A store damaged by hand: the read still answers, naming the fault.
    p.cfg_store = {"nightCheck": {"openings": [float("inf")]}}
    status, body = _reply(p.handleNightCheck(Action({})))
    assert status == 200 and body["setup"] is None and "nightCheck.openings" in body["error"]


def test_contact_silent_hours_too_long_for_a_float_are_refused():
    out, err = dash_common.clean_contact_silent({"hours": 10 ** 400})
    assert "contactSilent.hours" in err
