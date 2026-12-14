#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_alert_recording_link.py
# Description: Alerts that open the recording (3.96.0): an alert on a camera's
#              device carries a link to the Recordings page at that camera
#              and moment - Pushover as its supplementary URL (the Pushover
#              plugin's msgSupLinkUrl / msgSupLinkTitle, read from its
#              Actions.xml and plugin.py on 14-12-2026), email as a line - at
#              the address set on the Alerts page, else the configured Indigo
#              address, else this Mac's LAN address. Addresses are made up.
# Author:      CliveS & Claude Opus 5.5
# Date:        14-12-2026
# Version:     1.0

import time
import types
from datetime import datetime
from urllib.parse import parse_qs, urlsplit

from conftest import alert_plugin, load_plugin_module

CAM = "192.0.2.57"
BASE = "https://house.example:8176"


def _am():
    load_plugin_module()
    import alerts_mixin
    return alerts_mixin


def _plugin(monkeypatch, tmp_path, link_base=BASE, address=CAM, recordings=True, synology=None):
    p, ctx = alert_plugin(monkeypatch, tmp_path)
    # Nothing is saved: the saving job would run after the test, with the
    # stand-in Indigo gone, and write into the repo (MagicMock/...).
    p._alert_enqueue = lambda st, job: None
    p.cfg_store["alertLinkBase"] = link_base
    p.cameras = [{"host": CAM, "name": "Front Door"}]
    p.api_url = ""
    p._lan_origin = lambda: "http://192.0.2.160:8176"
    p._ss_enabled = lambda: recordings
    p._ss_cams = synology
    import sys
    sys.modules["indigo"].devices[1314] = types.SimpleNamespace(id=1314, name="Front Door Person",
                                                                address=address)
    p.cfg_store["alertRules"] = [_rule()]
    p._alert_reindex(seed=False)        # builds the device -> camera map
    return p, ctx


def _rule(**kw):
    r = {"kind": "device", "id": 1314, "cond": "on", "name": "Someone at the front door",
         "channels": ["pushover", "email"], "enabled": True}
    r.update(kw)
    return r


def test_the_link_names_the_camera_and_the_moment():
    t = int(datetime(2026, 12, 14, 17, 15, 31).timestamp())
    link = _am().recording_link(BASE, CAM, t)
    parts = urlsplit(link)
    assert f"{parts.scheme}://{parts.netloc}" == BASE
    assert parts.path == "/public/dashboards/recordings.html"
    assert parse_qs(parts.query) == {"camera": [CAM], "date": ["2026-12-14"], "seen": ["17:15:31"],
                                     "at": [str(t)]}
    assert _am().recording_link("", CAM, t) == "" and _am().recording_link(BASE, "", t) == ""


def test_link_addresses_are_checked():
    ok = _am().clean_link_base
    assert ok("https://house.example:8176/") == "https://house.example:8176"
    assert ok(" http://192.0.2.1:8176 ") == "http://192.0.2.1:8176"
    assert ok("https://[2001:db8::1]:8176") == "https://[2001:db8::1]:8176"
    for bad in ("house.example:8176", "https://house.example/path", "https://u:p@example.com",
                "https://house.example:8176?x=1", "javascript:alert(1)", "", None, 5,
                "http://localhost:8176", "http://127.0.0.1:8176", "http://127.0.0.2:8176",
                "http://0.0.0.0:8176", "http://[::1]:8176", "http://mac.localhost:8176"):
        assert ok(bad) is None, bad


def test_a_camera_alert_carries_the_link_on_pushover_and_email(monkeypatch, tmp_path):
    p, ctx = _plugin(monkeypatch, tmp_path)
    p.cfg_store["alertEmail"] = "house@example.com"
    st = p._alerts()
    t = time.time()
    firing = p._alert_fire(st, _rule(), "Someone at the front door", t)
    assert firing["link"] == _am().recording_link(BASE, CAM, t)
    p._alert_deliver(["pushover", "email"], firing["text"], rule=firing)
    props = ctx.pushover.sent[0][1]
    assert props["msgSupLinkUrl"] == firing["link"]
    assert props["msgSupLinkTitle"] == "Watch the recording"
    body = ctx.server.sendEmailTo.call_args[1]["body"]
    assert f"Watch the recording: {firing['link']}" in body


def test_no_link_where_it_would_not_work(monkeypatch, tmp_path):
    t = time.time()
    # a device that is not at a camera's address
    p, ctx = _plugin(monkeypatch, tmp_path, address="192.0.2.200")
    assert "link" not in p._alert_fire(p._alerts(), _rule(), "x", t)
    # recordings not set up
    p, ctx = _plugin(monkeypatch, tmp_path, recordings=False)
    assert "link" not in p._alert_fire(p._alerts(), _rule(), "x", t)
    # a variable rule
    p, ctx = _plugin(monkeypatch, tmp_path)
    assert p._alert_recording_link({"kind": "variable", "id": 1314}, t) == ""
    # a device that has gone, or a rule the map was not built for
    p, ctx = _plugin(monkeypatch, tmp_path)
    assert p._alert_recording_link(_rule(id=999), t) == ""
    # no link, no link fields: the message is exactly as before
    p, ctx = _plugin(monkeypatch, tmp_path, address="192.0.2.200")
    p._alert_deliver(["pushover"], "x", rule=p._alert_fire(p._alerts(), _rule(), "x", t))
    assert "msgSupLinkUrl" not in ctx.pushover.sent[0][1]


def test_a_camera_the_synology_does_not_record_still_links(monkeypatch, tmp_path):
    # The doorbell: the Recordings page opens every camera's day for it, so
    # the link stays, whatever the Synology cache holds.
    t = time.time()
    for cache in (None, (t, {"192.0.2.99": {"id": 3}})):
        p, _ = _plugin(monkeypatch, tmp_path, synology=cache)
        assert p._alert_fire(p._alerts(), _rule(), "x", t)["link"]


def test_firing_asks_indigo_nothing(monkeypatch, tmp_path):
    # The map is read when the rules change; a firing (on Indigo's callback
    # thread) must not ask the server for the device.
    p, _ = _plugin(monkeypatch, tmp_path)
    import sys

    class Refuses(dict):
        def __getitem__(self, k):
            raise AssertionError("asked Indigo for a device while firing")
    monkeypatch.setattr(sys.modules["indigo"], "devices", Refuses())
    assert p._alert_fire(p._alerts(), _rule(), "x", time.time())["link"]


def test_a_level_alert_links_to_when_it_began(monkeypatch, tmp_path):
    p, _ = _plugin(monkeypatch, tmp_path)
    st = p._alerts()
    began, sent = time.time() - 600, time.time()
    rule = _rule(cond="above", state="x", limit=1, hold=10)
    st["level"][_am().rule_key(rule)] = {"on": True, "since": began, "done": True, "owed": False}
    f = p._alert_level_send(st, rule, 5, "Front Door Person", sent)
    assert f["link"] == _am().recording_link(BASE, CAM, began)
    # a kept-back alert names its own start
    f = p._alert_level_send(st, rule, 5, "Front Door Person", sent, since=began - 60)
    assert f["link"] == _am().recording_link(BASE, CAM, began - 60)


def test_where_the_link_opens(monkeypatch, tmp_path):
    p, _ = _plugin(monkeypatch, tmp_path, link_base="")
    assert p._alert_link_base() == ("http://192.0.2.160:8176", "lan")      # this Mac's LAN address
    for own in ("http://localhost:8176", "http://127.0.0.2:8176", "http://[::1]:8176"):
        p.api_url = own
        assert p._alert_link_base()[1] == "lan", own                       # never this Mac's own name
    p.api_url = "https://indigo.example:8176"
    assert p._alert_link_base() == ("https://indigo.example:8176", "indigo")
    p.cfg_store["alertLinkBase"] = BASE
    assert p._alert_link_base() == (BASE, "saved")                         # the Alerts page's wins
    p.cfg_store["alertLinkBase"] = ""
    p.api_url = ""
    p._lan_origin = lambda: ""
    assert p._alert_link_base() == ("", "none")
    p.cfg_store["alertLinkBase"] = BASE
    assert p._alert_recording_link(_rule(), time.time()).startswith(BASE)


def test_the_alerts_page_saves_the_address(monkeypatch, tmp_path):
    p, ctx = _plugin(monkeypatch, tmp_path, link_base="")
    rev = _am()._rules_rev(p.cfg_store)
    r = p._alert_save({"linkBase": "https://phone.example:8176/", "rev": rev})
    assert r["status"] == 200 and ctx.saves[-1]["alertLinkBase"] == "https://phone.example:8176"
    p.cfg_store = ctx.saves[-1]
    for bad in ("not an address", "http://127.0.0.1:8176"):
        r = p._alert_save({"linkBase": bad, "rev": _am()._rules_rev(p.cfg_store)})
        assert r["status"] == 400 and "is not an address" in r["obj"]["error"], bad
    r = p._alert_save({"defaultEmail": "", "rev": _am()._rules_rev(p.cfg_store)})
    assert ctx.saves[-1]["alertLinkBase"] == "https://phone.example:8176"   # kept when not sent
    p.cfg_store = ctx.saves[-1]
    r = p._alert_save({"linkBase": "", "rev": _am()._rules_rev(p.cfg_store)})
    assert ctx.saves[-1]["alertLinkBase"] == ""
    view = p._alert_full_view()
    assert view["linkBase"] == "" and view["linkBaseNow"] == "http://192.0.2.160:8176"
    assert view["recordings"] is True


def test_the_settings_page_cannot_save_the_address_away():
    load_plugin_module()
    import dash_common
    assert "alertLinkBase" in dash_common.ALERT_STORE_KEYS
    # and the carry-over really keeps it: both places that handle the keys
    # loop over ALERT_STORE_KEYS rather than naming them
    import pathlib
    src = (pathlib.Path(dash_common.__file__).parent / "config_mixin.py").read_text(encoding="utf-8")
    assert "for _k in ALERT_STORE_KEYS:" in src and "k not in ALERT_STORE_KEYS" in src
