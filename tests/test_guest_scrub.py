#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_guest_scrub.py
# Description: A guest-token holder must never receive plugin props. The
#              :8177 guest passthrough relayed the v2 API's device JSON
#              verbatim until 2.95.1, and that JSON carries pluginProps /
#              globalProps / ownerProps — where the Email+ SMTP device keeps
#              the mail server password, and every Shelly keeps its address.
#              The "read-only, no control surface" tier was handing the
#              household mail password to anyone who scanned the pairing QR.
# Author:      CliveS & Claude Fable 5.1
# Date:        02-09-2026
# Version:     1.0

import json
from pathlib import Path

from conftest import load_plugin_module

NAMES = json.loads((Path(__file__).parent / "lib" / "secret_names.json").read_text(encoding="utf-8"))


def _P():
    return load_plugin_module().Plugin


DEVICE = {
    "id": 1192809466, "name": "Email+ SMTP Server", "class": "Device",
    "deviceTypeId": "smtp", "enabled": True, "onState": None,
    "states": {"status": "ok"}, "lastChanged": "2026-09-02 10:00:00",
    "pluginProps": {"serverLogin": "clive", "serverPassword": "hunter2"},
    "globalProps": {"com.indigodomo.email": {"serverPassword": "hunter2"}},
    "ownerProps": {"serverPassword": "hunter2"},
    "sharedProps": {"x": 1}, "description": "the house mail", "address": "smtp.example",
}


def _no_secret(obj):
    import json
    return "hunter2" not in json.dumps(obj)


def test_single_device_loses_its_props_but_keeps_what_the_pages_read():
    out = _P()._guest_scrub(dict(DEVICE))
    assert _no_secret(out)
    for k in ("pluginProps", "globalProps", "ownerProps", "sharedProps", "description", "address"):
        assert k not in out
    for k in ("id", "name", "class", "deviceTypeId", "enabled", "onState", "states", "lastChanged"):
        assert out[k] == DEVICE[k]


def test_device_list_and_envelope_are_scrubbed_recursively():
    assert _no_secret(_P()._guest_scrub([dict(DEVICE), dict(DEVICE)]))
    assert _no_secret(_P()._guest_scrub({"objects": [dict(DEVICE)], "count": 1}))


def test_the_houses_address_on_the_internet_and_whose_phones_are_here_stay_at_home():
    """UniFi Health keeps both among its states: the router's public addresses,
    and a list of the devices on each access point, by name."""
    held = {"wanIp": "203.0.113.7", "wan1Ip": "203.0.113.7", "wan2Ip": "198.51.100.9",
            "clientsJson": '[{"name": "A phone"}]', "worstClientsJson": '[{"name": "A phone"}]'}
    out = _P()._guest_scrub([{"id": 5, "name": "Router", "states": {"score": 91, "clients": 12, **held}, **held}])
    assert out == [{"id": 5, "name": "Router", "states": {"score": 91, "clients": 12}}]


def test_a_reading_that_could_let_somebody_in_is_not_relayed_either():
    """A weather station keeps its passkey among its STATES, and a HomeKit
    bridge its pairing code: both went out to every guest, props or no props.
    Held to the same list as the pages' full record (test_record_text.mjs)."""
    states = {n: "hunter2" for n in NAMES["hide"]}
    states.update({n: "kept" for n in NAMES["show"]})
    for body in ({"id": 7, "states": dict(states)}, [{"id": 7, "states": dict(states)}],
                 {"objects": [{"id": 7, "states": dict(states)}]}):
        out = _P()._guest_scrub(body)
        assert _no_secret(out)
        one = out if "states" in out else (out[0] if isinstance(out, list) else out["objects"][0])
        # "address" is one of the fields a guest is never sent, wherever it stands.
        assert set(one["states"]) == set(NAMES["show"]) - {"address"}


def test_non_container_values_pass_through():
    assert _P()._guest_scrub("text") == "text"
    assert _P()._guest_scrub(42) == 42
