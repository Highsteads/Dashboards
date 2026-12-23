#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_recordings.py
# Description: Recordings playback (3.93.0): the Synology client, the
#              recordings action and the :8177 /recording/<id> pass-through,
#              against a fake Surveillance Station whose answers have the
#              shape measured on 14-12-2026 (Surveillance Station 9.3.0-12143:
#              Recording List v5 -> data.events with startTime/stopTime/
#              recording; Stream v6 -> 206 video/mp4 honouring Range).
#              Addresses and names here are made up.
# Author:      CliveS & Claude Opus 5.5
# Date:        14-12-2026
# Version:     1.0

import io
import json
import os
import sys
import threading
import time
import urllib.parse
from datetime import date

from conftest import bare_plugin, SP

sys.path.insert(0, SP)
import recordings_mixin as rm  # noqa: E402

NAS = "https://192.0.2.10:5001"
CAM_A, CAM_B, CAM_C = "192.0.2.51", "192.0.2.52", "192.0.2.53"


# ── a fake Surveillance Station ─────────────────────────────────────────────
class FakeResp:
    def __init__(self, body=b"", headers=None, status=200):
        self._b = io.BytesIO(body if isinstance(body, bytes) else json.dumps(body).encode())
        self.headers = headers or {"Content-Type": "application/json"}
        self.status = status

    def read(self, n=-1):
        return self._b.read(n)

    def close(self):
        pass

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


class FakeNAS:
    """Answers entry.cgi like the real one, and records what it was asked."""

    def __init__(self, events=None, video=b"", expire_first=False):
        self.calls = []
        self.events = events if events is not None else {}
        self.video = video
        self.logins = 0
        self.sid = None
        self.expire_first = expire_first
        self.down = False
        self.stream_reply = None        # (headers, body) to answer a Stream with instead

    def __call__(self, req, context=None, timeout=None):
        url = req if isinstance(req, str) else req.full_url
        headers = {} if isinstance(req, str) else dict(req.header_items())
        data = None if isinstance(req, str) else req.data
        assert url.startswith(NAS + "/webapi/entry.cgi"), url
        query = urllib.parse.urlsplit(url).query
        if data is not None:
            # a POST carries everything in its body, and nothing in the URL
            assert query == "", url
            query = data.decode()
        q = {k: v[0] for k, v in urllib.parse.parse_qs(query).items()}
        q["_post"] = data is not None
        self.calls.append((q, headers))
        if self.down:
            raise OSError(f"timed out reaching {url}?{query}")
        if not q["_post"]:
            # every call, the stream included since 3.106.2, is a POST, so the
            # login and session id never sit in a URL
            raise AssertionError("a Synology call must be a POST, keeping the login out of URLs")
        api, method = q.get("api"), q.get("method")
        if api == "SYNO.API.Auth" and method == "login":
            if q.get("passwd") != "pw":
                return FakeResp({"success": False, "error": {"code": 400}})
            self.logins += 1
            self.sid = f"sid{self.logins}"
            return FakeResp({"success": True, "data": {"sid": self.sid}})
        if q.get("_sid") != self.sid or (self.expire_first and self.logins == 1):
            self.expire_first = False
            return FakeResp({"success": False, "error": {"code": 119}})
        if api == "SYNO.SurveillanceStation.Camera":
            return FakeResp({"success": True, "data": {"cameras": [
                {"id": 11, "ip": CAM_A, "newName": "Front"},
                {"id": 13, "ip": CAM_B, "newName": "Drive"},
                {"id": 23, "ip": "", "newName": "iPad"},
            ]}})
        if api == "SYNO.SurveillanceStation.Recording" and method == "List":
            evs = sorted(self.events.get(int(q["cameraIds"]), []), key=lambda e: -e["startTime"])
            if "fromTime" in q:
                lo, hi = int(q["fromTime"]), int(q["toTime"])
                # as measured: only recordings that START in the window
                evs = [e for e in evs if lo <= e["startTime"] < hi]
            off, lim = int(q.get("offset", 0)), int(q.get("limit", 100))
            return FakeResp({"success": True, "data": {"events": evs[off:off + lim],
                                                        "total": len(evs), "offset": off}})
        if api == "SYNO.SurveillanceStation.Recording" and method == "Stream":
            assert q["version"] == "6"
            if self.stream_reply:
                return FakeResp(self.stream_reply[1], headers=self.stream_reply[0])
            total = len(self.video)
            rng = headers.get("Range")
            lo, hi = 0, total - 1
            if rng:
                a, b = rng.split("=")[1].split("-")
                lo, hi = int(a), int(b) if b else total - 1
            return FakeResp(self.video[lo:hi + 1], status=206, headers={
                "Content-Type": "video/mp4", "Accept-Ranges": "bytes",
                "Content-Range": f"bytes {lo}-{hi}/{total}",
                "Content-Length": str(hi - lo + 1)})
        return FakeResp({"success": False, "error": {"code": 103}})


def ev(rid, start, stop, recording=False):
    return {"id": rid, "cameraId": 11, "startTime": start, "stopTime": stop,
            "recording": recording, "is_complete": not recording}


def make_plugin(monkeypatch, nas, configured=True):
    p = bare_plugin()
    # Class-level defaults would be shared between tests: give each its own.
    p._ss_sid, p._ss_cams, p._ss_secret = None, None, None
    p.ss_url = p.ss_user = p.ss_password = ""
    if configured:
        p._ss_set_credentials(NAS, "viewer", "pw")
    p.cameras = [{"host": CAM_A, "name": "Front Door"}, {"host": CAM_B, "name": "Drive"},
                 {"host": CAM_C, "name": "Doorbell"}]
    p.pluginPrefs = {}
    p._ss_oldest, p._ss_down_at = None, 0.0
    p._ss_shared_warned, p._ss_no_history_warned = frozenset(), False
    # The off-path pool, run in line: the producer's answer straight back,
    # as a worker would leave it. test_the_question_runs_off_the_dispatch_path
    # drives the real pool.
    asked = p._offpath_asked = []

    def offpath(key, producer, ttl, wait=None, lane=None):
        asked.append((key, ttl, wait, lane))
        try:
            return "fresh", producer()
        except Exception as exc:
            return "failed", str(exc)
    p._offpath_get = offpath
    p._offpath_forget = lambda key: asked.append(("forget", key))
    monkeypatch.setattr(rm.urllib.request, "urlopen", nas)
    return p


class Action:
    def __init__(self, body):
        self.props = {"request_body": json.dumps(body)}


def reply(r):
    return r["status"], json.loads(r["content"])


# ── the pure parts ──────────────────────────────────────────────────────────
def test_clips_are_sorted_deduped_and_clipped_to_the_day():
    events = [ev(3, 2000, 3000), ev(1, 100, 1100), ev(2, 1100, 2000), ev(2, 1100, 2000),
              ev(9, 5000, 6000), {"id": True, "startTime": 10, "stopTime": 20},
              {"id": 7}, "junk", ev(4, 0, 50)]
    clips = rm.clips_from_events(events, 60, 4000)
    assert [c["id"] for c in clips] == [1, 2, 3]
    assert clips[0] == {"id": 1, "start": 100, "stop": 1100, "recording": False}


def test_gaps_are_named_but_not_after_a_recording_still_running():
    clips = [{"id": 1, "start": 0, "stop": 3600, "recording": False},
             {"id": 2, "start": 3900, "stop": 7200, "recording": False}]
    assert rm.gaps_between(clips, 0, 86400, now=7210) == [{"from": 3600, "to": 3900}]
    # a day that began with nothing recorded says so, unless the Synology has
    # simply deleted that far back for room
    late = [{"id": 3, "start": 7200, "stop": 10800, "recording": True}]
    assert rm.gaps_between(late, 0, 86400, now=9000) == [{"from": 0, "to": 7200}]
    assert rm.gaps_between(late, 0, 86400, now=9000, since=7200) == []
    assert rm.gaps_between(late, 0, 86400, now=9000, since=5000) == [{"from": 5000, "to": 7200}]
    # a day before anything was kept has no gaps at all
    assert rm.gaps_between([], 0, 86400, now=200000, since=100000) == []
    # nothing recorded so far today is one gap up to now
    assert rm.gaps_between([], 0, 86400, now=4000) == [{"from": 0, "to": 4000}]
    assert rm.gaps_between(clips, 0, 86400, now=9000) == [{"from": 3600, "to": 3900},
                                                          {"from": 7200, "to": 9000}]
    clips[-1]["recording"] = True
    assert rm.gaps_between(clips, 0, 86400, now=9000) == [{"from": 3600, "to": 3900}]
    # a few seconds between two hourly files is not a gap
    assert rm.gaps_between([{"id": 1, "start": 0, "stop": 3600, "recording": False},
                            {"id": 2, "start": 3601, "stop": 7200, "recording": False}],
                           0, 86400, now=7200) == []


def test_tickets():
    s = b"k" * 32
    t = rm.make_ticket(s, 42, 1000)
    assert rm.ticket_ok(s, 42, t, 999)
    assert not rm.ticket_ok(s, 42, t, 1001)          # run out
    assert not rm.ticket_ok(s, 43, t, 999)           # another recording
    assert not rm.ticket_ok(b"x" * 32, 42, t, 999)   # another plugin start
    assert not rm.ticket_ok(s, 42, "2000." + t.split(".")[1], 999)   # moved expiry
    for bad in ("", None, "abc", "1.2.3", "999999.é"):
        assert not rm.ticket_ok(s, 42, bad, 0)


def test_day_window_follows_the_clock_change():
    old = os.environ.get("TZ")
    os.environ["TZ"] = "Europe/London"
    time.tzset()
    try:
        s, e = rm.day_window(date(2026, 10, 25))      # clocks go back: 25 hours
        assert e - s == 25 * 3600
        s, e = rm.day_window(date(2026, 3, 29))       # clocks go forward: 23 hours
        assert e - s == 23 * 3600
        s, e = rm.day_window(date(2026, 12, 14))
        assert e - s == 24 * 3600
    finally:
        if old is None:
            os.environ.pop("TZ", None)
        else:
            os.environ["TZ"] = old
        time.tzset()


# ── the recordings action ───────────────────────────────────────────────────
def test_off_until_all_three_are_given(monkeypatch):
    p = make_plugin(monkeypatch, FakeNAS(), configured=False)
    assert reply(p.handleRecordings(Action({}))) == (200, {"ok": True, "enabled": False})
    p._ss_set_credentials(NAS, "viewer", "")
    assert reply(p.handleRecordings(Action({})))[1]["enabled"] is False


def test_cameras_are_matched_by_address(monkeypatch):
    nas = FakeNAS(events={11: [ev(1, 1000, 4600), ev(2, 4600, 8200)], 13: []})
    p = make_plugin(monkeypatch, nas)
    status, body = reply(p.handleRecordings(Action({})))
    assert status == 200 and body["enabled"] is True
    assert body["cameras"] == [{"host": CAM_A, "name": "Front Door"},
                               {"host": CAM_B, "name": "Drive"}]
    # the doorbell has no channel, and the Synology's own names are not used;
    # listing the cameras asks nothing about their recordings (it was slow)
    assert not [q for q, _ in nas.calls if q.get("method") == "List" and "cameraIds" in q]


def test_a_day_lists_clips_with_working_tickets(monkeypatch):
    s, e = rm.day_window(date(2026, 12, 13))
    nas = FakeNAS(events={11: [ev(5, s - 600, s + 3000), ev(6, s + 3000, s + 6600),
                               ev(7, s + 7200, s + 10800), ev(8, e + 10, e + 100)]})
    p = make_plugin(monkeypatch, nas)
    status, body = reply(p.handleRecordings(Action({"host": CAM_A, "date": "2026-12-13"})))
    assert status == 200
    # 5 began before midnight: the Synology lists by start, so the plugin
    # asks from earlier and keeps what overlaps the day
    assert [c["id"] for c in body["clips"]] == [5, 6, 7]
    assert body["oldest"] == s - 600
    assert body["gaps"] == [{"from": s + 6600, "to": s + 7200}, {"from": s + 10800, "to": e}]
    assert (body["dayStart"], body["dayEnd"]) == (s, e)
    for c in body["clips"]:
        path, _, query = c["src"].partition("?t=")
        assert path == f"/recording/{c['id']}"
        assert rm.ticket_ok(p._ss_secret_bytes(), c["id"], query, time.time())
    text = json.dumps(body)
    assert "pw" not in text and "sid" not in text and NAS not in text


def test_a_long_day_is_read_in_pages(monkeypatch):
    s, _ = rm.day_window(date(2026, 12, 13))
    many = [ev(i, s + i * 60, s + i * 60 + 60) for i in range(1, 451)]
    nas = FakeNAS(events={11: many})
    p = make_plugin(monkeypatch, nas)
    body = reply(p.handleRecordings(Action({"host": CAM_A, "date": "2026-12-13"})))[1]
    assert len(body["clips"]) == 450
    offsets = [int(q["offset"]) for q, _ in nas.calls if "fromTime" in q]
    assert offsets == [0, 200, 400]


def test_refusals(monkeypatch):
    p = make_plugin(monkeypatch, FakeNAS())
    assert reply(p.handleRecordings(Action({"host": CAM_C, "date": "2026-12-13"})))[0] == 400
    assert reply(p.handleRecordings(Action({"host": "198.51.100.9", "date": "2026-12-13"})))[0] == 400
    for bad in ("13-12-2026", "", "2026-02-30", "2099-01-01", None, 5):
        assert reply(p.handleRecordings(Action({"host": CAM_A, "date": bad})))[0] == 400, bad


def test_an_expired_session_signs_in_again(monkeypatch):
    nas = FakeNAS(events={11: []}, expire_first=True)
    p = make_plugin(monkeypatch, nas)
    status, body = reply(p.handleRecordings(Action({})))
    assert status == 200 and body["ok"] is True
    assert nas.logins == 2


def test_a_wrong_password_says_so(monkeypatch):
    p = make_plugin(monkeypatch, FakeNAS())
    p._ss_set_credentials(NAS, "viewer", "hunter3")
    status, body = reply(p.handleRecordings(Action({})))
    assert body["ok"] is False and "hunter3" not in body["error"]
    assert body["error"] == ("Could not read the Synology's cameras: the user name or password is wrong "
                             "(Synology error 400).")


def test_the_nas_down_is_an_answer_not_a_crash(monkeypatch):
    nas = FakeNAS()
    nas.down = True
    p = make_plugin(monkeypatch, nas)
    status, body = reply(p.handleRecordings(Action({})))
    assert status == 200 and body["ok"] is False
    assert body["error"] == "Could not read the Synology's cameras: the Synology did not answer."
    # the library's own words carried the password; neither the page nor the
    # event log gets them
    logged = " ".join(str(c) for c in p.logger.method_calls)
    assert "pw" not in body["error"] and "passwd=pw" not in logged and "=pw" not in logged
    # a sign-in that failed is not tried again at once: the next ask is answered
    # straight away, so a dead Synology cannot queue up the plugin's threads
    asked = len(nas.calls)
    assert reply(p.handleRecordings(Action({})))[1]["ok"] is False
    assert len(nas.calls) == asked
    # ...and the warning is said once, not on every poll
    warnings = [c for c in p.logger.method_calls if c[0] == "warning"]
    assert len(warnings) == 1


def test_changing_the_login_forgets_the_session(monkeypatch):
    nas = FakeNAS()
    p = make_plugin(monkeypatch, nas)
    p._ss_sid, p._ss_cams = "old", (time.time(), {})
    p._ss_set_credentials(NAS, "viewer", "pw")
    assert p._ss_sid == "old"                        # nothing changed
    p._ss_set_credentials(NAS, "other", "pw")
    assert p._ss_sid is None and p._ss_cams is None
    # The old session is signed out on a thread. Waited for here, or on a busy
    # machine it asks the next test's Synology instead (seen 23-Dec-2026).
    for t in threading.enumerate():
        if t.name.startswith("dashboards-ss-"):
            t.join(5)
    assert [(c[0].get("method"), c[0].get("_sid")) for c in nas.calls] == [("logout", "old")]


# ── the :8177 pass-through ──────────────────────────────────────────────────
class FakeHandler:
    def __init__(self, rng=None, command="GET"):
        self.headers = {"Range": rng} if rng else {}
        self.command = command
        self.sent = []
        self.out = io.BytesIO()
        self.wfile = self.out
        self.error = None
        self.connection = type("C", (), {"settimeout": lambda s, t: None})()

    def send_error(self, code, msg=""):
        self.error = code

    def send_response(self, code):
        self.status = code

    def send_header(self, k, v):
        self.sent.append((k, v))

    def end_headers(self):
        pass


def ticket_for(p, rid):
    return rm.make_ticket(p._ss_secret_bytes(), rid, int(time.time()) + 60)


def test_stream_refuses_without_a_good_ticket(monkeypatch):
    nas = FakeNAS(video=b"x" * 100)
    p = make_plugin(monkeypatch, nas)
    for t in ("", "123.abc", ticket_for(p, 6), "1." + "0" * 32):
        h = FakeHandler()
        p._ss_stream(h, 5, t)
        assert h.error == 403
    assert nas.calls == []                            # the Synology was never asked


def test_stream_passes_ranges_through(monkeypatch):
    video = bytes(range(256)) * 40
    nas = FakeNAS(video=video)
    p = make_plugin(monkeypatch, nas)
    h = FakeHandler(rng="bytes=100-199")
    p._ss_stream(h, 5, ticket_for(p, 5))
    assert h.status == 206 and h.out.getvalue() == video[100:200]
    hd = dict(h.sent)
    assert hd["Content-Range"] == f"bytes 100-199/{len(video)}"
    assert hd["Content-Type"] == "video/mp4" and hd["Accept-Ranges"] == "bytes"
    assert hd["Content-Length"] == "100"
    assert nas.calls[-1][1].get("Range") == "bytes=100-199"
    # no Range asked for: the whole file, as a plain 200
    h = FakeHandler()
    p._ss_stream(h, 5, ticket_for(p, 5))
    assert h.status == 200 and h.out.getvalue() == video
    assert "Content-Range" not in dict(h.sent)


def test_stream_passes_only_a_plain_range(monkeypatch):
    nas = FakeNAS(video=b"y" * 50)
    p = make_plugin(monkeypatch, nas)
    h = FakeHandler(rng="bytes=0-9, 20-29")
    p._ss_stream(h, 5, ticket_for(p, 5))
    assert "Range" not in nas.calls[-1][1] and h.status == 200
    h = FakeHandler(rng="bytes=0-1")             # Safari's first probe
    p._ss_stream(h, 5, ticket_for(p, 5))
    assert h.status == 206 and h.out.getvalue() == b"yy"
    assert dict(h.sent)["Content-Range"] == "bytes 0-1/50"


def test_stream_treats_anything_but_video_as_an_error(monkeypatch):
    nas = FakeNAS(video=b"v" * 10)
    p = make_plugin(monkeypatch, nas)
    nas.stream_reply = ({"Content-Type": "text/plain"}, b"Not Found")
    h = FakeHandler()
    p._ss_stream(h, 5, ticket_for(p, 5))
    assert h.error == 502 and h.out.getvalue() == b""
    nas.stream_reply = ({"Content-Type": 'application/json; charset="UTF-8"'},
                        {"error": {"code": 400}, "success": False})   # as measured for a bad id
    h = FakeHandler()
    p._ss_stream(h, 5, ticket_for(p, 5))
    assert h.error == 404


def test_stream_cut_short_by_the_nas_is_not_an_exception(monkeypatch):
    import http.client
    nas = FakeNAS(video=b"w" * 10)
    p = make_plugin(monkeypatch, nas)

    class Short(FakeResp):
        def read(self, n=-1):
            raise http.client.IncompleteRead(b"")
    real = nas.__call__

    def cut(req, context=None, timeout=None):
        r = real(req, context, timeout)
        if b"Stream" in (req.data or b""):
            s = Short(b"", headers=r.headers)
            return s
        return r
    monkeypatch.setattr(rm.urllib.request, "urlopen", cut)
    h = FakeHandler()
    p._ss_stream(h, 5, ticket_for(p, 5))           # must not raise
    assert h.status == 200


def test_scrub_and_address_checks():
    text = "GET /webapi/entry.cgi?account=viewer&passwd=hunter2&_sid=abc123 failed hunter2"
    out = rm.scrub(text, "hunter2")
    assert "hunter2" not in out and "abc123" not in out and "viewer" not in out
    for good in ("https://192.0.2.10:5001", "http://nas.example:5000", "https://[2001:db8::1]:5001"):
        assert rm.url_ok(good), good
    for bad in ("https://192.0.2.10:5001/web api", "ftp://192.0.2.10", "https://x/a?b", "192.0.2.10:5001", ""):
        assert not rm.url_ok(bad), bad


def test_a_bad_address_keeps_it_off(monkeypatch):
    p = make_plugin(monkeypatch, FakeNAS(), configured=False)
    p._ss_set_credentials("https://192.0.2.10:5001/ x", "viewer", "pw")
    assert not p._ss_enabled()
    assert p.logger.warning.called

def test_stream_signs_in_again_once(monkeypatch):
    nas = FakeNAS(video=b"z" * 10)
    p = make_plugin(monkeypatch, nas)
    p._ss_sid = "stale"
    nas.sid = "fresh-elsewhere"
    nas.logins = 1
    h = FakeHandler()
    p._ss_stream(h, 5, ticket_for(p, 5))
    assert h.out.getvalue() == b"z" * 10 and nas.logins == 2


def test_stream_with_the_nas_down_is_a_502(monkeypatch):
    nas = FakeNAS()
    nas.down = True
    p = make_plugin(monkeypatch, nas)
    h = FakeHandler()
    p._ss_stream(h, 5, ticket_for(p, 5))
    assert h.error == 502


# ── wiring ──────────────────────────────────────────────────────────────────
def test_route_is_on_the_proxy_behind_the_source_check():
    import inspect
    import cameras_mixin
    src = inspect.getsource(cameras_mixin.CamerasMixin._start_proxy)
    i = src.index('parsed.path.startswith("/recording/")')
    block = src[i:i + 900]
    assert block.index("_client_is_trusted") < block.index("_ss_stream")
    assert "rid.isascii() and rid.isdigit()" in block


def test_secrets_and_configure_name_the_same_keys():
    plugin_src = open(os.path.join(SP, "plugin.py"), encoding="utf-8").read()
    for k in ("SYNOLOGY_SS_URL", "SYNOLOGY_SS_USER", "SYNOLOGY_SS_PASSWORD"):
        assert f'g("{k}")' in plugin_src
    cfg = open(os.path.join(SP, "PluginConfig.xml"), encoding="utf-8").read()
    for f in ("synologyUrl", "synologyUser", "synologyPassword"):
        assert f'id="{f}"' in cfg
    assert 'id="synologyPassword" type="textfield" defaultValue="" secure="true"' in cfg
    example = open(os.path.join(SP, "..", "..", "..", "IndigoSecrets_example.py"), encoding="utf-8").read()
    assert 'SYNOLOGY_SS_PASSWORD = ""' in example


def test_the_feature_flag_follows_the_login(monkeypatch):
    p = make_plugin(monkeypatch, FakeNAS())
    p._plugin_present = lambda _id: False
    p._companion_scripts_installed = lambda: {}
    p._catalog_published = lambda: False
    flags = p._feature_flags()
    assert flags["recordings"] is True
    p._ss_set_credentials("", "", "")
    assert p._feature_flags()["recordings"] is False


# ── what the camera saw (3.94.0) ────────────────────────────────────────────
# Rows have the shape measured on 14-12-2026 in the house's SQL Logger history
# for a DahuaEvents detection device: one row per state write, `ts` in UTC
# (SQLite's CURRENT_TIMESTAMP; it read an hour behind lastdetection in
# September), `lastdetection` the camera's own event time as LOCAL text.
import sqlite3  # noqa: E402
from datetime import datetime, timezone  # noqa: E402

import history_db  # noqa: E402


class FakeDev:
    def __init__(self, dev_id, name, address, kind=None):
        self.id, self.name, self.address = dev_id, name, address
        self.globalProps = {rm.DETECTION_PLUGIN: ({"detectionClass": kind} if kind else {})}


class FakeIndigo:
    def __init__(self, devs):
        outer = self

        class Devices:
            def iter(self, plugin_id):
                assert plugin_id == rm.DETECTION_PLUGIN
                return iter(outer.devs)
        self.devs = devs
        self.devices = Devices()


def local_text(epoch):
    return datetime.fromtimestamp(epoch).strftime("%Y-%m-%d %H:%M:%S")


def utc_text(epoch):
    return datetime.fromtimestamp(epoch, timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


def history_file(tmp_path, tables):
    """tables: {device id: [detection epochs, or a raw lastdetection value]}"""
    path = str(tmp_path / "indigo_history.sqlite")
    c = sqlite3.connect(path)
    for dev_id, seen in tables.items():
        c.execute(f'CREATE TABLE "device_history_{dev_id}" (id INTEGER PRIMARY KEY, '
                  "ts TIMESTAMP DEFAULT CURRENT_TIMESTAMP, detectionstoday INTEGER, "
                  "lastdetection TEXT, onoffstate BOOL)")
        for n, at in enumerate(seen, 1):
            ts = utc_text(at if isinstance(at, int) else time.time())
            raw = local_text(at) if isinstance(at, int) else at
            c.execute(f'INSERT INTO "device_history_{dev_id}" (ts, lastdetection) VALUES (?, ?)', (ts, raw))
            c.execute(f'INSERT INTO "device_history_{dev_id}" (ts, detectionstoday) VALUES (?, ?)', (ts, n))
            c.execute(f'INSERT INTO "device_history_{dev_id}" (ts, onoffstate) VALUES (?, 1)', (ts,))
    c.commit()
    c.close()
    return path


def with_history(monkeypatch, p, devs, path):
    monkeypatch.setattr(rm, "indigo", FakeIndigo(devs))
    p._history = lambda: history_db.HistoryDB(history_db.SQLITE, sqlite_path=path)


def test_a_day_carries_what_the_camera_saw(monkeypatch, tmp_path):
    s, e = rm.day_window(date(2026, 12, 13))
    path = history_file(tmp_path, {
        1: [s - 30, s + 100, s + 100, s + 4000, "not a time", e + 5],   # person (first row s - 30)
        2: [s + 4000, s + 9000],                                         # vehicle
        3: [s + 200],                                                    # another camera's
        4: [s + 300],                                                    # doorbell, kind from its name
    })
    devs = [FakeDev(1, "Drive Person", CAM_A, "person"), FakeDev(2, "Drive Vehicle", CAM_A, "vehicle"),
            FakeDev(3, "Patio Person", CAM_B, "person"), FakeDev(4, "Doorbell Pressed", CAM_A),
            FakeDev(5, "Drive Doorbell Tripwire", CAM_A, "tripwire"),   # named doorbell, is not one
            FakeDev(6, "No History Person", CAM_A, "person")]
    p = make_plugin(monkeypatch, FakeNAS(events={11: [ev(5, s, s + 3600)]}))
    with_history(monkeypatch, p, devs, path)
    body = reply(p.handleRecordings(Action({"host": CAM_A, "date": "2026-12-13"})))[1]
    assert body["detections"] == [
        {"at": s + 100, "kind": "person"},          # the same second written twice: once
        {"at": s + 300, "kind": "doorbell"},
        {"at": s + 4000, "kind": "person"},
        {"at": s + 4000, "kind": "vehicle"},        # two kinds at one moment: both
        {"at": s + 9000, "kind": "vehicle"},
    ]
    assert body["detectionsFrom"] == s - 30      # the oldest row any of its devices has


def test_detections_are_left_out_when_nothing_records_them(monkeypatch, tmp_path):
    s, _ = rm.day_window(date(2026, 12, 13))
    p = make_plugin(monkeypatch, FakeNAS(events={11: [ev(5, s, s + 3600)]}))
    ask = Action({"host": CAM_A, "date": "2026-12-13"})
    # no detection devices for this camera
    with_history(monkeypatch, p, [FakeDev(3, "Patio Person", CAM_B, "person")],
                 history_file(tmp_path, {3: [s + 5]}))
    assert reply(p.handleRecordings(ask))[1]["detections"] is None
    # a device, but no SQL Logger history at all: the recordings still come
    with_history(monkeypatch, p, [FakeDev(1, "Drive Person", CAM_A, "person")],
                 str(tmp_path / "missing.sqlite"))
    status, body = reply(p.handleRecordings(ask))
    assert status == 200 and body["detections"] is None and len(body["clips"]) == 1
    # the history is there but has nothing that day: an empty list, and
    # detectionsFrom before the day says that empty means nothing was seen
    p2 = tmp_path / "b"
    p2.mkdir()
    with_history(monkeypatch, p, [FakeDev(1, "Drive Person", CAM_A, "person")],
                 history_file(p2, {1: [s - 90000]}))
    body = reply(p.handleRecordings(ask))[1]
    assert body["detections"] == [] and body["detectionsFrom"] == s - 90000
    # a day older than the history: detectionsFrom after the day's end, so
    # the page says it is not kept rather than that nothing came
    p3 = tmp_path / "c"
    p3.mkdir()
    with_history(monkeypatch, p, [FakeDev(1, "Drive Person", CAM_A, "person")],
                 history_file(p3, {1: [s + 200000]}))
    body = reply(p.handleRecordings(ask))[1]
    assert body["detections"] == [] and body["detectionsFrom"] > body["dayEnd"]
    # without Indigo's module (the tests' stub world) it is simply absent
    monkeypatch.setattr(rm, "indigo", None)
    assert reply(p.handleRecordings(ask))[1]["detections"] is None


def test_a_broken_history_never_costs_the_recordings(monkeypatch):
    s, _ = rm.day_window(date(2026, 12, 13))
    p = make_plugin(monkeypatch, FakeNAS(events={11: [ev(5, s, s + 3600)]}))
    monkeypatch.setattr(rm, "indigo", FakeIndigo([FakeDev(1, "Drive Person", CAM_A, "person")]))

    def boom():
        raise RuntimeError("SQL Logger has gone")
    p._history = boom
    status, body = reply(p.handleRecordings(Action({"host": CAM_A, "date": "2026-12-13"})))
    assert status == 200 and body["detections"] is None and body["clips"]


def test_detection_kind_and_rows():
    assert rm.detection_kind(FakeDev(1, "Front Door Vehicle", CAM_A)) == "vehicle"
    assert rm.detection_kind(FakeDev(1, "Odd name", CAM_A, "PERSON")) == "person"
    assert rm.detection_kind(FakeDev(1, "Odd name", CAM_A, "tripwire")) is None
    assert rm.detection_kind(FakeDev(1, "Doorbell Intrusion", CAM_A, "intrusion")) is None
    s, e = rm.day_window(date(2026, 3, 29))            # a clock-change day, 23 hours
    rows = [(local_text(s + 3 * 3600),), (datetime.fromtimestamp(s + 60),), (None,), ("",)]
    assert rm.detections_from_rows(rows, "person", s, e) == [
        {"at": s + 60, "kind": "person"}, {"at": s + 3 * 3600, "kind": "person"}]


def test_the_repeated_autumn_hour_is_settled_by_the_row_time(monkeypatch):
    # Whatever zone the tests run in, put the process in the house's zone so
    # 25 October 2026 really has two 1:30ams.
    monkeypatch.setenv("TZ", "Europe/London")
    time.tzset()
    try:
        first = int(datetime(2026, 10, 25, 0, 30, tzinfo=timezone.utc).timestamp())   # 1:30 BST
        second = first + 3600                                                          # 1:30 GMT
        s, e = rm.day_window(date(2026, 10, 25))
        assert e - s == 25 * 3600
        rows = [("2026-10-25 01:30:00", first), ("2026-10-25 01:30:00", second),
                ("2026-10-25 01:30:00", None)]
        got = rm.detections_from_rows(rows, "person", s, e)
        assert [d["at"] for d in got] == [first, second]   # the one with no ts reads as the first
    finally:
        monkeypatch.delenv("TZ")
        time.tzset()


def test_a_slow_history_gives_up(monkeypatch, tmp_path):
    s, _ = rm.day_window(date(2026, 12, 13))
    p = make_plugin(monkeypatch, FakeNAS(events={11: [ev(5, s, s + 3600)]}))
    path = history_file(tmp_path, {1: [s + 10], 2: [s + 20]})
    with_history(monkeypatch, p, [FakeDev(1, "A Person", CAM_A, "person"),
                                  FakeDev(2, "A Vehicle", CAM_A, "vehicle")], path)
    clock = iter([0.0, 0.0, 99.0, 99.0])
    monkeypatch.setattr(rm.time, "monotonic", lambda: next(clock))
    found, _, info = p._ss_detections(CAM_A, s, s + 86400)
    assert found == [{"at": s + 10, "kind": "person"}]     # the second device was not read
    assert info["partial"] is True


# ── every camera's day (3.95.0) ─────────────────────────────────────────────
def test_every_cameras_day(monkeypatch, tmp_path):
    s, e = rm.day_window(date(2026, 12, 13))
    path = history_file(tmp_path, {1: [s + 100, s + 5000], 2: [s + 100], 3: [s + 300], 4: [s + 50]})
    devs = [FakeDev(1, "Drive Person", CAM_A, "person"), FakeDev(2, "Patio Vehicle", CAM_B, "vehicle"),
            FakeDev(3, "Garden Person", CAM_C, "person"),          # no Synology channel: left out
            FakeDev(4, "Elsewhere Person", "192.0.2.99", "person")]  # not one of the dashboards' cameras
    p = make_plugin(monkeypatch, FakeNAS())
    with_history(monkeypatch, p, devs, path)
    status, body = reply(p.handleRecordings(Action({"all": True, "date": "2026-12-13"})))
    assert status == 200 and body["all"] is True
    assert (body["dayStart"], body["dayEnd"]) == (s, e)
    assert body["detections"] == [
        {"at": s + 100, "kind": "person", "host": CAM_A},
        {"at": s + 100, "kind": "vehicle", "host": CAM_B},
        {"at": s + 5000, "kind": "person", "host": CAM_A},
    ]
    assert "clips" not in body          # each camera's are asked for when one is tapped
    assert body["detectionsWhy"] is None and body["detectionsPartial"] is False
    assert body["detectionsFrom"] == s + 100              # cameras without recordings are not read
    assert body["detectionsLatestFrom"] == s + 100       # CAM_A's and CAM_B's first rows; the newest
    # one camera's day keeps its shape: no host on each sighting
    one = reply(p.handleRecordings(Action({"host": CAM_A, "date": "2026-12-13"})))[1]
    assert one["detections"] == [{"at": s + 100, "kind": "person"}, {"at": s + 5000, "kind": "person"}]
    # a bad date is refused
    assert reply(p.handleRecordings(Action({"all": True, "date": "13/12/2026"})))[0] == 400
    # the history cannot be read: None, and why, so the page keeps All
    # cameras and says so rather than leaving it for good
    p._history = lambda: (_ for _ in ()).throw(RuntimeError("locked"))
    body = reply(p.handleRecordings(Action({"all": True, "date": "2026-12-13"})))[1]
    assert body["detections"] is None and body["detectionsWhy"] == "unreadable"
    # nothing records sightings: None and "none", so the page goes to a camera
    monkeypatch.setattr(rm, "indigo", None)
    body = reply(p.handleRecordings(Action({"all": True, "date": "2026-12-13"})))[1]
    assert body["detections"] is None and body["detectionsWhy"] == "none"
