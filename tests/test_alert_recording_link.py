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
# Author:      CliveS & Claude Opus 5.5; Codex GPT-6 (1.1)
# Date:        29-12-2026
# Version:     1.1

from pathlib import Path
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


def test_six_detections_attach_the_same_live_camera(monkeypatch, tmp_path):
    p, ctx = _plugin(monkeypatch, tmp_path)
    target = "192.0.2.56"
    p.cameras.append({"host": target, "name": "Garage"})
    jpeg = b"\xff\xd8fresh\xff\xd9"
    p._fetch_one_snapshot = lambda host, timeout: (host == target and timeout == 3, jpeg)
    calls = []

    def send(action, props, waitUntilDone=False):
        assert waitUntilDone
        path = Path(props["msgAttachment"])
        assert path.read_bytes() == jpeg
        assert path.stat().st_mode & 0o077 == 0
        calls.append((action, props, path))

    ctx.pushover.executeAction = send
    rules = [_rule(id=i, name=f"Detection {i}", pushCamera=target,
                   channels=["pushover", "browser"] if i == 1 else ["pushover"])
             for i in range(1, 7)]
    assert p._alert_save({"rules": rules})["status"] == 200
    assert all(r["pushCamera"] == target for r in p._alert_rules())
    st = p._alerts()
    for i, rule in enumerate(p._alert_rules()):
        firing = p._alert_fire(st, rule, rule["name"], 1000 + i * 120)
        result = p._alert_deliver(["pushover"], firing["text"], rule=firing)
        assert result["pushover"]["ok"]
    assert len(calls) == 6
    for action, props, path in calls:
        assert action == "send" and not path.exists()
        assert props["msgSupLinkUrl"] == BASE + "/public/dashboards/cameras.html?camera=" + target
        assert props["msgSupLinkTitle"] == "Open live Garage camera"
    assert p._alert_save({"rules": [_rule(pushCamera="no-camera.example")]})["status"] == 400


def test_a_rule_there_is_can_be_given_another_camera_none_or_its_first(monkeypatch, tmp_path):
    """The Alerts page sends the rule as it is with the camera alone changed (3.122.0)."""
    p, _ = _plugin(monkeypatch, tmp_path)
    other = "other-camera.example"
    p.cameras = list(p.cameras) + [{"host": other, "name": "Other"}]
    assert p._alert_save({"rules": [_rule(pushCamera=CAM, channels=["pushover"], priority=1)]})["status"] == 200
    before = dict(p._alert_rules()[0])
    for camera in (other, None, CAM):
        rule = {k: v for k, v in p._alert_rules()[0].items() if k != "pushCamera"}
        if camera:
            rule["pushCamera"] = camera
        assert p._alert_save({"rules": [rule], "rev": p.cfg_store["alertRulesRev"]})["status"] == 200
        kept = p._alert_rules()
        assert len(kept) == 1 and kept[0].get("pushCamera") == camera
        assert {k: v for k, v in kept[0].items() if k != "pushCamera"} == {k: v for k, v in before.items() if k != "pushCamera"}
        row = p._alerts()["index"][("device", kept[0]["id"])]
        assert [r.get("pushCamera") for r in row] == [camera]      # what the next alert goes by


def test_overlaps_only_suppress_the_push_and_keep_browser_recordings(monkeypatch, tmp_path):
    p, _ = _plugin(monkeypatch, tmp_path)
    st = p._alerts()
    first = _rule(id=2, channels=["pushover"], pushCamera=CAM)
    second = _rule(channels=["browser", "pushover"], pushCamera=CAM)
    assert p._alert_fire(st, first, "first", 1000)["channels"] == ["pushover"]
    other = p._alert_fire(st, second, "second", 1003)
    assert other["channels"] == ["browser"] and "recordings.html" in other["link"]
    assert p._alert_fire(st, first, "later", 1119) is None
    assert p._alert_fire(st, first, "fresh", 1120)["channels"] == ["pushover"]


def test_missing_frame_still_sends_a_live_link_and_a_failed_send_is_not_repeated(monkeypatch, tmp_path):
    p, ctx = _plugin(monkeypatch, tmp_path)
    p._fetch_one_snapshot = lambda host, timeout: (False, "no frame")
    rule = _rule(pushCamera=CAM)
    assert p._alert_send_pushover("test", rule)[0]
    props = ctx.pushover.sent[-1][1]
    assert "msgAttachment" not in props and "cameras.html" in props["msgSupLinkUrl"]
    p._fetch_one_snapshot = lambda host, timeout: (True, b"\xff\xd8test\xff\xd9")
    paths = []

    def failed(action, props, waitUntilDone=False):
        paths.append(Path(props["msgAttachment"]))
        raise RuntimeError("send failed")

    ctx.pushover.executeAction = failed
    assert not p._alert_send_pushover("test", rule)[0]
    assert len(paths) == 1 and not paths[0].exists()


def test_a_new_sighting_while_still_on_pushes_once(monkeypatch, tmp_path):
    p, _ = _plugin(monkeypatch, tmp_path)
    p.cfg_store["alertRules"] = [_rule(pushCamera=CAM, channels=["pushover", "browser"])]
    p._alert_reindex(seed=False)
    first = types.SimpleNamespace(id=1314, onState=True, states={"lastDetection": "first"})
    second = types.SimpleNamespace(id=1314, onState=True, states={"lastDetection": "second"})
    p._alert_device_changed(first, second)
    p._alert_device_changed(second, second)
    rows, _ = p._alert_firings_view()
    assert len(rows) == 1 and rows[0]["channels"] == ["pushover"]


# 3.121.1: what the review of 3.121.0 found.

def test_pushover_can_be_unticked_and_the_camera_waits_for_it(monkeypatch, tmp_path):
    p, _ = _plugin(monkeypatch, tmp_path)
    rule = _rule(pushCamera=CAM, channels=["browser"])
    assert p._alert_save({"rules": [rule]})["status"] == 200
    kept = p._alert_rules()[0]
    assert kept["channels"] == ["browser"] and kept["pushCamera"] == CAM
    st = p._alerts()
    firing = p._alert_fire(st, kept, "seen", 1000)
    assert firing["channels"] == ["browser"] and "pushCamera" not in firing
    assert p._alert_fire(st, kept, "seen", 1010) is None          # the 30 s of any other rule
    assert st["camera_push"].until(CAM) == 0.0                    # nobody else's push is used up


def test_a_failed_push_does_not_silence_the_next_sensor(monkeypatch, tmp_path):
    p, ctx = _plugin(monkeypatch, tmp_path)
    p._save_alert_firings = lambda: None
    p._fetch_one_snapshot = lambda host, timeout: (False, "no frame")
    st = p._alerts()
    first = _rule(id=2, channels=["pushover"], pushCamera=CAM)
    second = _rule(channels=["pushover"], pushCamera=CAM)
    real = p._alert_pushover_plugin
    p._alert_pushover_plugin = lambda: (None, "Pushover plugin not running")
    p._alert_run_job(st, ("fire", p._alert_fire(st, first, "first", 1000), ""))
    assert p._alert_fire(st, first, "again", 1002, repeat_push=True) is None   # its own gap stands
    p._alert_pushover_plugin = real
    fired = p._alert_fire(st, second, "second", 1002)
    assert fired and fired["channels"] == ["pushover"]
    p._alert_run_job(st, ("fire", fired, ""))
    assert len(ctx.pushover.sent) == 1
    assert p._alert_fire(st, first, "third", 1100) is None        # one that went still holds


def test_a_repeat_sighting_is_worded_as_the_first(monkeypatch, tmp_path):
    p, _ = _plugin(monkeypatch, tmp_path)
    p.cfg_store["alertRules"] = [_rule(pushCamera=CAM, channels=["pushover"], own=False,
                                       name="Front Door Person")]
    p._alert_reindex(seed=False)

    def dev(on, seen):
        return types.SimpleNamespace(id=1314, name="Front Door Person", onState=on,
                                     states={"lastDetection": seen})
    clock = [1000.0]
    monkeypatch.setattr(_am().time, "time", lambda: clock[0])
    p._alert_device_changed(dev(False, "a"), dev(False, "b"))     # as DahuaEvents writes it
    p._alert_device_changed(dev(False, "b"), dev(True, "b"))
    clock[0] = 1060.0                                             # still there: told once in two minutes
    p._alert_device_changed(dev(True, "b"), dev(True, "b2"))
    clock[0] = 1125.0
    p._alert_device_changed(dev(True, "b2"), dev(True, "c"))
    assert [r["text"] for r in p._alert_firings_view()[0]] == ["Front Door Person turned on"] * 2


def test_no_picture_warns_once_and_says_why(monkeypatch, tmp_path):
    p, ctx = _plugin(monkeypatch, tmp_path)
    p._fetch_one_snapshot = lambda host, timeout: (False, "HTTP 500")
    said = []
    monkeypatch.setattr(_am(), "log", lambda text, level="INFO": said.append((level, text)))
    for _ in range(3):
        assert p._alert_send_pushover("test", _rule(pushCamera=CAM))[0]
    assert len(ctx.pushover.sent) == 3
    assert len(said) == 1 and said[0][0] == "WARNING" and "HTTP 500" in said[0][1]


def test_a_camera_test_by_email_names_no_rule(monkeypatch, tmp_path):
    p, _ = _plugin(monkeypatch, tmp_path)
    p.alert_email_secret = "someone@example.com"
    import sys
    mails = []
    monkeypatch.setattr(sys.modules["indigo"].server, "sendEmailTo",
                        lambda to, subject="", body="": mails.append(body))
    assert p._alert_send_email("Test from Dashboards", rule={"pushCamera": CAM})[0]
    assert "Rule:" not in mails[0]
    assert p._alert_send_email("real", rule=_rule())[0] and "Rule: Someone" in mails[1]


def test_a_quick_failure_is_asked_once_more_within_the_time_allowed(monkeypatch, tmp_path):
    p, _ = _plugin(monkeypatch, tmp_path)
    import requests
    import cameras_mixin
    asked = []

    class Reply:
        headers = {"Content-Type": "image/jpeg"}
        content = b"\xff\xd8picture\xff\xd9"

        def __init__(self, code):
            self.status_code = code

    now = [0.0]
    took = [0.1]

    def get(url, timeout=None, stream=False):
        asked.append(timeout)
        now[0] += took[0]
        return Reply(500 if len(asked) == 1 else 200)
    monkeypatch.setattr(requests, "get", get)
    monkeypatch.setattr(cameras_mixin.time, "sleep", lambda s: now.__setitem__(0, now[0] + s))
    monkeypatch.setattr(cameras_mixin.time, "monotonic", lambda: now[0])
    ok, data = p._fetch_one_snapshot(CAM, timeout=3.0)
    assert ok and data == Reply.content
    assert asked[0] == 3.0 and 2.0 < asked[1] < 3.0
    asked.clear()
    took[0] = 2.9                                                 # slow: no time for another
    assert p._fetch_one_snapshot(CAM, timeout=3.0)[0] is False and len(asked) == 1
