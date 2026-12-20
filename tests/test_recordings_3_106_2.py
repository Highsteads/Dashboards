#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_recordings_3_106_2.py
# Description: Dashboards 3.106.2, the two small leftovers of the 16-Dec review
#              (findings 77/104): the recording stream request is a POST, so
#              the Synology session id never sits in a URL, and an http://
#              Synology address is warned about once.
#              Measured on the house Synology (Surveillance Station 9.3.0) on
#              20-12-2026: Stream v6 as a POST with its parameters in the body
#              answers 206 video/mp4 and honours Range, as the GET did; with no
#              session id it answers JSON error 105.
# Author:      CliveS & Claude Opus 5.5
# Date:        20-12-2026
# Version:     1.0

import urllib.parse

from test_recordings import FakeHandler, FakeNAS, make_plugin, ticket_for

import recordings_mixin as rm  # noqa: E402  (test_recordings puts the bundle on the path)


def _requests(monkeypatch, nas):
    """Wrap the fake Synology so each urllib Request it is handed is kept."""
    seen = []

    def keep(req, context=None, timeout=None):
        seen.append(req)
        return nas(req, context, timeout)
    monkeypatch.setattr(rm.urllib.request, "urlopen", keep)
    return seen


def test_the_stream_request_keeps_the_session_id_out_of_the_url(monkeypatch):
    video = bytes(range(256)) * 4
    nas = FakeNAS(video=video)
    p = make_plugin(monkeypatch, nas)
    seen = _requests(monkeypatch, nas)
    h = FakeHandler(rng="bytes=10-19")
    p._ss_stream(h, 5, ticket_for(p, 5))
    assert h.status == 206 and h.out.getvalue() == video[10:20]
    streams = [r for r in seen if b"Stream" in (r.data or b"")]
    assert len(streams) == 1
    req = streams[0]
    assert req.get_method() == "POST"
    assert urllib.parse.urlsplit(req.full_url).query == ""
    assert "_sid" not in req.full_url and "sid" not in req.full_url
    body = urllib.parse.parse_qs(req.data.decode())
    assert body["_sid"] == [nas.sid] and body["method"] == ["Stream"]
    assert body["recordingId"] == ["5"] and body["version"] == ["6"]
    assert req.get_header("Range") == "bytes=10-19"


def test_a_stream_with_no_range_sends_no_range_header(monkeypatch):
    nas = FakeNAS(video=b"v" * 50)
    p = make_plugin(monkeypatch, nas)
    seen = _requests(monkeypatch, nas)
    h = FakeHandler()
    p._ss_stream(h, 5, ticket_for(p, 5))
    assert h.status == 200 and h.out.getvalue() == b"v" * 50
    req = [r for r in seen if b"Stream" in (r.data or b"")][0]
    assert req.get_header("Range") is None


def _warnings(p):
    return [str(c) for c in p.logger.method_calls if c[0] == "warning"]


def test_an_http_address_is_warned_about_once(monkeypatch):
    nas = FakeNAS()
    p = make_plugin(monkeypatch, nas, configured=False)
    p._ss_set_credentials("http://192.0.2.10:5000", "viewer", "pw")
    said = [w for w in _warnings(p) if "http://" in w]
    assert len(said) == 1 and "unprotected" in said[0] and "https://" in said[0]
    assert "pw" not in said[0] and "viewer" not in said[0]
    # saved again unchanged (a Configure save): not said again
    p._ss_set_credentials("http://192.0.2.10:5000", "viewer", "pw")
    assert len([w for w in _warnings(p) if "http://" in w]) == 1


def test_an_https_address_is_not_warned_about(monkeypatch):
    nas = FakeNAS()
    p = make_plugin(monkeypatch, nas, configured=False)
    p._ss_set_credentials("https://192.0.2.10:5001", "viewer", "pw")
    assert p.ss_url == "https://192.0.2.10:5001"
    assert not [w for w in _warnings(p) if "http://" in w]


def test_an_upper_case_scheme_is_refused_before_the_http_warning(monkeypatch):
    # url_ok takes lower-case http(s) only, so "HTTP://" never reaches the
    # http warning: it is refused as a malformed address instead.
    nas = FakeNAS()
    p = make_plugin(monkeypatch, nas, configured=False)
    p._ss_set_credentials("HTTP://192.0.2.10:5000", "viewer", "pw")
    assert p.ss_url == ""
    assert not [w for w in _warnings(p) if "unprotected" in w]
