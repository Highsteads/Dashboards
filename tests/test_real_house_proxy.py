#! /usr/bin/env python3
# -*- coding: utf-8 -*-
# Filename:    test_real_house_proxy.py
# Description: The tool that takes the guide's pictures of the live house may
#              only ask. Every action that switches, saves or sends is refused.
# Author:      CliveS & Claude Opus 5.6
# Date:        25-12-2026
# Version:     1.0

import importlib.util
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("real_house_proxy", ROOT / "tools/real_house/proxy.py")
proxy = importlib.util.module_from_spec(spec)
spec.loader.exec_module(proxy)

MESSAGE = "/message/com.clives.indigoplugin.dashboards/%s/"
ACTIONS = re.findall(r'<Action id="(\w+)"', (
    ROOT / "Dashboards.indigoPlugin/Contents/Server Plugin/Actions.xml").read_text(encoding="utf-8"))
DOES = re.compile(r"^(save|send|apply|burn|set|verify|mcp)|(Control|Action|Delete|Mode|Boost|pulseRelay|Deadline|Pin)$")


def test_whatever_does_something_is_refused():
    doers = [a for a in ACTIONS if DOES.search(a)]
    assert len(doers) >= 12
    for a in doers:
        for method in ("GET", "POST"):
            assert not proxy.allowed(method, MESSAGE % a, b"{}"), a
    assert not proxy.allowed("POST", "/v2/api/command", b"{}")
    assert not proxy.allowed("POST", "/message/some.other.plugin/scenes/", b"{}")
    assert not proxy.allowed("PUT", "/webrtc/x", b"")


def test_every_question_let_through_is_an_action_of_the_plugin():
    assert proxy.ASKS <= set(ACTIONS)
    assert proxy.allowed("POST", MESSAGE % "scenes", b"{}")


def test_the_relay_to_the_battery_manager_only_reads():
    for ask, may in (({"path": "status"}, True), ({"method": "GET"}, True), ({"method": "POST"}, False)):
        assert proxy.allowed("POST", MESSAGE % "sigenApi", json.dumps(ask).encode()) is may
    assert not proxy.allowed("POST", MESSAGE % "sigenApi", b"not json")
