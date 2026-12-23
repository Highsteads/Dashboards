#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_webrtc_route.py
# Description: Contract tests for the WHEP signalling forward (v2.68.0) —
#              _forward_whep against a stub loopback "go2rtc", plus source
#              asserts on the /webrtc/<host> handler's gate ordering.
#              The upstream contract these pin was verified LIVE against
#              go2rtc 1.9.14 on 30-Jul-2026: POST /api/webrtc?src=<slug>
#              with application/sdp answers 201 + application/sdp.
# Author:      CliveS & Claude Fable 5
# Date:        30-07-2026
# Version:     1.0

import ast
import http.server
import inspect
import re
import textwrap
import threading

from conftest import load_plugin_module, bare_plugin

plugin = load_plugin_module()
import cameras_mixin  # noqa: E402  (the go2rtc port is read there since v3.32.0)


# ── Stub go2rtc ────────────────────────────────────────────────
class _StubGo2rtc(http.server.BaseHTTPRequestHandler):
    """Answers like the real thing (201 + application/sdp) and records what
    it was asked, so the tests can assert the forwarded request's shape."""
    seen = []
    behaviour = {"status": 201, "body": b"v=0\r\nanswer", "ctype": "application/sdp"}

    def log_message(self, *_a):
        pass

    def do_POST(self):
        length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(length) if length else b""
        _StubGo2rtc.seen.append({
            "path": self.path,
            "ctype": self.headers.get("Content-Type"),
            "body": body,
        })
        b = _StubGo2rtc.behaviour
        self.send_response(b["status"])
        self.send_header("Content-Type", b["ctype"])
        self.send_header("Content-Length", str(len(b["body"])))
        self.end_headers()
        self.wfile.write(b["body"])


def _with_stub(behaviour, fn):
    """Run fn(port) against a stub go2rtc configured with `behaviour`."""
    _StubGo2rtc.seen = []
    _StubGo2rtc.behaviour = behaviour
    srv = http.server.HTTPServer(("127.0.0.1", 0), _StubGo2rtc)
    port = srv.server_address[1]
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    old = cameras_mixin.GO2RTC_API_PORT
    cameras_mixin.GO2RTC_API_PORT = port
    try:
        return fn(port)
    finally:
        cameras_mixin.GO2RTC_API_PORT = old
        srv.shutdown()
        srv.server_close()


def test_answer_passthrough_uses_raw_slug():
    p = bare_plugin()
    status, ctype, payload = _with_stub(
        {"status": 201, "body": b"v=0\r\nanswer-sdp", "ctype": "application/sdp"},
        lambda _port: p._forward_whep("garage", b"v=0\r\noffer-sdp"))
    assert status == 200
    assert ctype == "application/sdp"
    assert payload == b"v=0\r\nanswer-sdp"
    seen = _StubGo2rtc.seen[0]
    # The RAW H.264 slug. Until v3.36.0 an ffmpeg `_mjpeg` leg sat beside it,
    # and forwarding to that would have negotiated a transcode that cannot
    # even carry H264; it is gone, and this keeps it from coming back here.
    assert seen["path"] == "/api/webrtc?src=garage"
    assert "_mjpeg" not in seen["path"]
    assert seen["ctype"] == "application/sdp"
    assert seen["body"] == b"v=0\r\noffer-sdp"


def test_slug_is_url_quoted():
    p = bare_plugin()
    _with_stub(
        {"status": 201, "body": b"v=0", "ctype": "application/sdp"},
        lambda _port: p._forward_whep("odd slug/name", b"v=0"))
    assert _StubGo2rtc.seen[0]["path"] == "/api/webrtc?src=odd%20slug%2Fname"


def test_upstream_error_maps_to_502_with_upstream_code():
    p = bare_plugin()
    status, ctype, payload = _with_stub(
        {"status": 500, "body": b"payload type not found", "ctype": "text/plain"},
        lambda _port: p._forward_whep("garage", b"v=0"))
    # The number only: its own words can quote a camera's login (3.109.1).
    assert (status, payload) == (502, b"go2rtc 500")


def test_empty_answer_is_an_error_not_a_success():
    p = bare_plugin()
    status, _ctype, payload = _with_stub(
        {"status": 201, "body": b"", "ctype": "application/sdp"},
        lambda _port: p._forward_whep("garage", b"v=0"))
    assert status == 502
    assert b"no SDP" in payload


def test_unreachable_go2rtc_maps_to_502():
    p = bare_plugin()
    old = cameras_mixin.GO2RTC_API_PORT
    cameras_mixin.GO2RTC_API_PORT = 1  # nothing listens on port 1
    try:
        status, _ctype, payload = p._forward_whep("garage", b"v=0")
    finally:
        cameras_mixin.GO2RTC_API_PORT = old
    assert status == 502
    assert b"unreachable" in payload


# ── Handler gate ordering (source asserts) ─────────────────────
# The /webrtc/<host> handler is a nested class inside _start_proxy, so
# it cannot be instantiated without the full plugin; pin its gate ORDER from
# the source instead, the way the .mjs suites pin page behaviour.
def _do_post_source():
    import inspect
    src = inspect.getsource(cameras_mixin)
    m = re.search(r"def do_POST\(self\):(.*?)def do_GET\(self\):", src, re.S)
    assert m, "do_POST not found ahead of do_GET"
    return m.group(1)


def test_handler_gates_before_reading_body():
    body = _do_post_source()
    private = body.index("_client_is_trusted")
    allow   = body.index("allowed_hosts")
    size    = body.index("body size out of range")
    read    = body.index("self.rfile.read(length)")
    assert private < allow < size < read, (
        "gate order must be: private source, allowlist, size cap, THEN read")


def test_handler_refuses_a_post_no_page_of_ours_would_send():
    """3.73.12: a text/plain POST is a "simple" request, sent by any web page
    with no preflight, so the relay could be made to open camera sessions by
    a page on another site. Only application/sdp is taken, a foreign Origin
    is refused, and both before the body is read or go2rtc is asked."""
    body = _do_post_source()
    assert 'self.send_error(415, "application/sdp required")' in body
    assert "_origin_is_same_host()" in body
    ctype = body.index('!= "application/sdp"')
    origin = body.index("_origin_is_same_host()")
    read = body.index("self.rfile.read(length)")
    fwd = body.index("_forward_whep(")
    assert body.index("allowed_hosts") < ctype < origin < read < fwd


def test_origin_rule_is_same_host_or_absent():
    import inspect
    src = inspect.getsource(cameras_mixin)
    m = re.search(r"def _origin_is_same_host\(self\):(.*?)# ── WebRTC signalling", src, re.S)
    assert m, "_origin_is_same_host not found"
    fn = m.group(1)
    assert "if not origin:" in fn and "return True" in fn        # curl, same-origin GET
    assert "origin_host == req_host" in fn


def test_handler_forwards_via_slug_map():
    body = _do_post_source()
    assert "_forward_whep(" in body
    assert "host_to_slug[host]" in body


def test_handler_answer_is_cors_readable():
    # The page origin is :8176 and the proxy :8177 — without ACAO on the
    # POST response itself the browser fetches the answer and then refuses
    # to let the page READ it, which presents as a silent signalling failure.
    body = _do_post_source()
    # Same-host echo since v2.95.1, not a wildcard: _echo_same_host_origin
    # sends Access-Control-Allow-Origin when the caller's Origin hostname
    # matches the request Host — which the :8176 page always does — and
    # nothing at all to a drive-by page from elsewhere.
    assert "Access-Control-Allow-Origin: *" not in body
    assert '"Access-Control-Allow-Origin", "*"' not in body
    assert body.index("_echo_same_host_origin()") < body.index("self.wfile.write(payload)")


def test_options_preflight_scoped_to_webrtc():
    import inspect
    src = inspect.getsource(cameras_mixin)
    m = re.search(r"def do_OPTIONS\(self\):(.*?)def do_POST\(self\):", src, re.S)
    assert m, "do_OPTIONS not found ahead of do_POST"
    body = m.group(1)
    assert '"/webrtc/"' in body
    assert "Access-Control-Allow-Methods" in body
    assert "Access-Control-Allow-Headers" in body


def test_the_mjpeg_route_and_transcode_are_gone():
    """v3.36.0: live video is WebRTC. No /mjpeg route on the proxy, and no
    ffmpeg `_mjpeg` transcode stream in the generated go2rtc config."""
    import inspect
    import cameras_mixin
    src = inspect.getsource(cameras_mixin)
    assert '"/mjpeg/"' not in src and "stream.mjpeg" not in src
    assert "#video=mjpeg" not in src


def test_a_page_of_cameras_all_get_through():
    """Six tiles open live video in the same moment, each with a preflight
    first. The standard queue of 5 reset one connection now and then
    (measured 22-12-2026), and that tile sat on stills for a minute."""
    src = textwrap.dedent(inspect.getsource(cameras_mixin.CamerasMixin._start_proxy))
    server = next(n for n in ast.walk(ast.parse(src))
                  if isinstance(n, ast.ClassDef) and n.name == "_Server")
    queue = [n.value.value for n in server.body
             if isinstance(n, ast.Assign) and n.targets[0].id == "request_queue_size"]
    assert queue and queue[0] >= 32, "the port holds too few callers for a page of cameras"
