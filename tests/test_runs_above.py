#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_runs_above.py
# Description: "Counts as running above N watts" (3.113.0): what a save keeps
#              and refuses, and that config.js hands it to every page, an open
#              one included. What the pages do with it is in
#              test_runs_above.mjs.
# Author:      CliveS & Claude Opus 5.6
# Date:        24-12-2026
# Version:     1.0

import re
from pathlib import Path

import pytest
from conftest import load_plugin_module
from test_meter_fed_by import save, saver
from test_sigen_available import _config, config_plugin

load_plugin_module()
import stay_on as S                     # noqa: E402


@pytest.mark.parametrize("raw,kept", [
    (None, None), ({}, None), ({"7": 20}, {"7": 20}), ({"12": 1, " 7 ": 3000}, {"7": 3000, "12": 1}), ({7: 20.0}, {"7": 20})])
def test_whole_watts_for_each_device_are_kept(raw, kept):
    assert S.clean_runs_above(raw) == (kept, "")


@pytest.mark.parametrize("raw", [
    [7], "7", {"seven": 20}, {"7": 0}, {"7": 3001}, {"7": 2.5}, {"7": True}, {"7": "20"}, {"7": None}, {"7": -5},
    {"7": 20, " 7": 30}, {str(i): 5 for i in range(1, S.CHOICES_MAX + 2)}, {"7": float("nan")}])
def test_anything_else_is_refused_by_name(raw):
    kept, error = S.clean_runs_above(raw)
    assert kept is None and "runsAbove" in error


def test_a_store_edited_by_hand_is_not_trusted():
    assert S.runs_above({"7": 20, "x": 5, "8": "20", "9": 0}) == {"7": 20}
    assert S.runs_above(None) == S.runs_above([7]) == {}


def test_a_save_keeps_it_changes_it_and_takes_it_away():
    p, kept = saver()
    assert save(p, {"runsAbove": {"11": 20}})[1] == 200 and kept["clean"]["runsAbove"] == {"11": 20}
    p, kept = saver({"runsAbove": {"11": 20}})
    assert save(p, {"runsAbove": {}})[1] == 200 and "runsAbove" not in kept["clean"]
    p, kept = saver({"runsAbove": {"11": 20}})
    body, status = save(p, {"runsAbove": {"11": "lots"}})
    assert status == 400 and "runsAbove" in body["error"] and not kept
    p, kept = saver({"runsAbove": {"11": 20}})
    assert save(p, {"siteName": "Home"})[1] == 200 and kept["clean"]["runsAbove"] == {"11": 20}, "a save that does not know it"


def test_every_page_gets_it_and_an_open_one_is_told_of_a_change(tmp_path):
    p = config_plugin(tmp_path)
    p.cfg_store = {"runsAbove": {"11": 20, "12": "junk"}}
    p._write_config_js()
    assert _config(tmp_path)["runsAbove"] == {"11": 20}
    before = p._kept_now
    assert p._refresh_feature_flags() is False
    p.cfg_store = {"runsAbove": {"11": 25}}
    assert p._refresh_feature_flags() is True
    assert _config(tmp_path)["runsAbove"] == {"11": 25} and p._kept_now != before


def test_the_guide_gives_the_watts_the_pages_go_by():
    """It said that a television counts from 25 watts, and the pages had 20 (3.113.0)."""
    repo = Path(__file__).resolve().parents[1]
    tv = re.search(r"var TV_ON_W = (\d+);", (repo / "Dashboards.indigoPlugin/Contents/Resources/static/pages/dashboards-controls.js").read_text(encoding="utf-8"))[1]
    said = {f: re.findall(r"television (?:counts )?as (?:running|in use) from (\d+) watts", (repo / "docs" / f).read_text(encoding="utf-8"))
            for f in ("configuration.md", "pages/settings.md")}
    assert said == {"configuration.md": [tv], "pages/settings.md": [tv]}
