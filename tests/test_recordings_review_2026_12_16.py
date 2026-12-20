#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_recordings_review_2026_12_16.py
# Description: Regression tests for the Recordings findings of the Dashboards
#              review of 16-12-2026: the Synology and SQL Logger work off the
#              dispatch thread, failed sightings reads said, odd requests
#              refused with a 400, Synology errors in words, the session
#              signed out, the :8177 route driven for real, and the Configure
#              fields read. The fake Surveillance Station and history files
#              are test_recordings.py's. Addresses and names are made up.
# Author:      CliveS & Claude Opus 5.5
# Date:        16-12-2026
# Version:     1.0

import http.client
import json
import threading
import time
import urllib.error
import urllib.parse
from datetime import date

from conftest import bare_plugin
from test_recordings import (CAM_A, CAM_B, NAS, Action, FakeDev, FakeHandler,
                             FakeNAS, FakeResp, ev, history_file, make_plugin, reply,
                             ticket_for, with_history)

import recordings_mixin as rm  # noqa: E402  (test_recordings puts the bundle on the path)


# ── 1 and 11: the question is answered off the dispatch thread ─────────────
def test_the_question_runs_off_the_dispatch_path(monkeypatch):
    s, _ = rm.day_window(date(2026, 12, 13))
    nas = FakeNAS(events={11: [ev(5, s, s + 3600)]})
    gate = threading.Event()
    real = nas.__call__

    def slow(req, context=None, timeout=None):
        assert threading.current_thread().name.startswith("dashboards-offpath"), \
            "the Synology was asked on the handler's own thread"
        gate.wait(5)
        return real(req, context, timeout)
    p = make_plugin(monkeypatch, nas)
    monkeypatch.setattr(rm.urllib.request, "urlopen", slow)
    del p._offpath_get, p._offpath_forget            # the real pool
    p._start_offpath_workers()
    try:
        t0 = time.monotonic()
        status, body = reply(p.handleRecordings(Action({"host": CAM_A, "date": "2026-12-13"})))
        assert time.monotonic() - t0 < 1.0
        assert status == 503 and body["pending"] is True and body["error"] == "Still asking the Synology."
        gate.set()
        for _ in range(100):
            status, body = reply(p.handleRecordings(Action({"host": CAM_A, "date": "2026-12-13"})))
            if status != 503:
                break
            time.sleep(0.05)
        assert status == 200 and [c["id"] for c in body["clips"]] == [5]
        assert body["clips"][0]["src"].startswith("/recording/5?t=")
    finally:
        gate.set()
        p._stop_offpath_workers()


def test_tickets_are_made_for_each_answer_not_cached(monkeypatch):
    s, _ = rm.day_window(date(2026, 12, 13))
    p = make_plugin(monkeypatch, FakeNAS(events={11: [ev(5, s, s + 3600)]}))
    cache = {}

    def once(key, producer, ttl, wait=None, lane=None):
        if key not in cache:
            cache[key] = producer()
        return "fresh", cache[key]
    p._offpath_get = once
    a = reply(p.handleRecordings(Action({"host": CAM_A, "date": "2026-12-13"})))[1]
    assert "src" not in json.dumps(cache)            # the cached answer holds no ticket
    p._ss_secret = b"n" * 32                         # a plugin restart
    b = reply(p.handleRecordings(Action({"host": CAM_A, "date": "2026-12-13"})))[1]
    assert a["clips"][0]["src"] != b["clips"][0]["src"]
    assert rm.ticket_ok(b"n" * 32, 5, b["clips"][0]["src"].split("?t=")[1], time.time())


def test_the_handler_keys_and_waits_briefly(monkeypatch):
    p = make_plugin(monkeypatch, FakeNAS(events={11: []}))
    p.handleRecordings(Action({"host": CAM_A, "date": "2026-12-13"}))
    p.handleRecordings(Action({"all": True, "date": "2026-12-13"}))
    p.handleRecordings(Action({}))
    keys = [a[0] for a in p._offpath_asked]
    assert keys == [f"recordings:{CAM_A}:2026-12-13", "recordings:all:2026-12-13", "recordings::"]
    assert all(a[2] is not None and a[2] <= 0.2 for a in p._offpath_asked)
    assert rm.SS_TIMEOUT_S < 12                      # under the page's own request time


def test_the_synology_not_answering_is_not_asked_again_at_once(monkeypatch):
    nas = FakeNAS(events={11: []})
    p = make_plugin(monkeypatch, nas)
    p._ss_sid, nas.sid = "sid9", "sid9"              # signed in already
    nas.down = True
    with_ok = reply(p.handleRecordings(Action({"host": CAM_A, "date": "2026-12-13"})))[1]
    assert with_ok["ok"] is False and "did not answer" in with_ok["error"]
    asked = len(nas.calls)
    reply(p.handleRecordings(Action({"host": CAM_A, "date": "2026-12-13"})))
    assert len(nas.calls) == asked                   # answered at once, no second wait
    nas.down = False
    p._ss_down_at = time.time() - rm.SS_DOWN_BACKOFF - 1
    assert reply(p.handleRecordings(Action({"host": CAM_A, "date": "2026-12-13"})))[1]["ok"] is True


# ── 28 and 63: odd requests are a 400, not a 500 ────────────────────────────
def test_odd_hosts_and_dates_are_refused(monkeypatch):
    nas = FakeNAS()
    p = make_plugin(monkeypatch, nas)
    for host in ([1], {"a": 1}, 5, True):
        status, body = reply(p.handleRecordings(Action({"host": host, "date": "2026-12-13"})))
        assert status == 400 and body["error"] == "host must be a camera address", host
    # a camera the dashboards do not have is refused before the Synology is asked
    assert reply(p.handleRecordings(Action({"host": "198.51.100.9", "date": "2026-12-13"})))[0] == 400
    for bad in ("0001-01-01", "1999-12-31", ["2026-12-13"]):
        assert reply(p.handleRecordings(Action({"host": CAM_A, "date": bad})))[0] == 400, bad
        assert reply(p.handleRecordings(Action({"all": True, "date": bad})))[0] == 400, bad
    assert nas.calls == []                           # none of it reached the Synology
    assert rm.day_asked("2026-12-13")[0] == date(2026, 12, 13)


def test_a_strange_oldest_reply_is_no_oldest(monkeypatch):
    s, _ = rm.day_window(date(2026, 12, 13))
    nas = FakeNAS(events={11: [ev(5, s, s + 3600)]})
    real = nas.__call__

    def odd(req, context=None, timeout=None):
        q = urllib.parse.parse_qs(req.data.decode()) if req.data else {}
        if q.get("limit") == ["1"]:
            return FakeResp({"success": True, "data": {"total": "lots", "events": "none"}})
        return real(req, context, timeout)
    p = make_plugin(monkeypatch, nas)
    monkeypatch.setattr(rm.urllib.request, "urlopen", odd)
    status, body = reply(p.handleRecordings(Action({"host": CAM_A, "date": "2026-12-13"})))
    assert status == 200 and body["oldest"] is None and [c["id"] for c in body["clips"]] == [5]
    # the failure is kept a while, so a poll does not ask twice more each minute
    asked = len(nas.calls)
    monkeypatch.setattr(rm.urllib.request, "urlopen", nas)
    reply(p.handleRecordings(Action({"host": CAM_A, "date": "2026-12-13"})))
    assert not [q for q, _ in nas.calls[asked:] if q.get("limit") == "1"]


# ── 29: Synology errors in words ────────────────────────────────────────────
def test_login_and_call_errors_in_words():
    assert rm.login_words(403) == "that user needs a two-step code, which the plugin cannot give (Synology error 403)"
    assert rm.login_words(407).startswith("the Synology has blocked this Mac's address")
    assert rm.login_words(999) == "the Synology refused the login (Synology error 999)"
    assert rm.call_words(105) == "the Synology user may not do that (Synology error 105)"
    assert rm.call_words(None) == "the Synology refused the request"


def test_a_stream_failure_is_worded_not_a_class_name(monkeypatch):
    nas = FakeNAS()
    p = make_plugin(monkeypatch, nas)

    def refuse(req, context=None, timeout=None):
        if b"Stream" in (getattr(req, "data", None) or b""):
            raise urllib.error.HTTPError(req.full_url, 503, "busy", {}, None)
        return nas(req, context, timeout)
    monkeypatch.setattr(rm.urllib.request, "urlopen", refuse)
    h = FakeHandler()
    p._ss_stream(h, 5, ticket_for(p, 5))
    assert h.error == 502
    warned = [str(c) for c in p.logger.method_calls if c[0] == "warning"]
    assert warned and "the Synology answered HTTP 503" in warned[0] and "httperror" not in warned[0].lower()


# ── 79: the session is signed out ───────────────────────────────────────────
def test_the_session_is_signed_out(monkeypatch):
    nas = FakeNAS()
    p = make_plugin(monkeypatch, nas)
    reply(p.handleRecordings(Action({})))            # signs in
    assert p._ss_sid == "sid1"
    p._ss_logout()
    out = [q for q, _ in nas.calls if q.get("method") == "logout"]
    assert out and out[0]["_sid"] == "sid1" and out[0]["session"] == "SurveillanceStation"
    assert p._ss_sid is None
    # changing the login signs the old session out too, in the background
    assert p._ss_session() == "sid2"
    before = len([q for q, _ in nas.calls if q.get("method") == "logout"])
    p._ss_set_credentials(NAS, "other", "pw")
    for _ in range(50):
        if len([q for q, _ in nas.calls if q.get("method") == "logout"]) > before:
            break
        time.sleep(0.02)
    assert len([q for q, _ in nas.calls if q.get("method") == "logout"]) == before + 1


# ── 27 and 30: the camera list ──────────────────────────────────────────────
def test_an_empty_camera_list_is_not_kept_for_ten_minutes(monkeypatch):
    nas = FakeNAS()
    p = make_plugin(monkeypatch, nas)
    p._ss_cams = (time.time() - rm.SS_EMPTY_TTL_S - 1, {})
    reply(p.handleRecordings(Action({})))
    assert [q for q, _ in nas.calls if q.get("api") == "SYNO.SurveillanceStation.Camera"]
    # a full list is kept; "refresh" asks again, but not more often than SS_REFRESH_MIN_S
    n = len(nas.calls)
    reply(p.handleRecordings(Action({"refresh": True})))
    assert len(nas.calls) == n
    assert ("forget", "recordings::") in p._offpath_asked
    p._ss_cams = (time.time() - rm.SS_REFRESH_MIN_S - 1, p._ss_cams[1])
    reply(p.handleRecordings(Action({"refresh": True})))
    assert [q for q, _ in nas.calls[n:] if q.get("api") == "SYNO.SurveillanceStation.Camera"]


def test_channels_sharing_an_address_pick_by_name_and_say_so(monkeypatch):
    nas = FakeNAS()
    real = nas.__call__

    def two(req, context=None, timeout=None):
        if req.data and b"SurveillanceStation.Camera" in req.data and nas.sid:
            return FakeResp({"success": True, "data": {"cameras": [
                {"id": 11, "ip": CAM_A, "newName": "Lens 1"},
                {"id": 12, "ip": CAM_A, "newName": "Front Door"},
                {"id": 13, "ip": CAM_B, "newName": "Drive"}]}})
        return real(req, context, timeout)
    p = make_plugin(monkeypatch, nas)
    monkeypatch.setattr(rm.urllib.request, "urlopen", two)
    cams = p._ss_cameras(names={CAM_A: "Front Door", CAM_B: "Drive"})
    assert cams[CAM_A]["id"] == 12 and cams[CAM_B]["id"] == 13
    assert p._ss_cameras(names={CAM_A: "Something else"})[CAM_A]["id"] == 11   # else the first
    warned = [c for c in p.logger.method_calls if c[0] == "warning"]
    assert len(warned) == 1 and "2 channels at " + CAM_A in str(warned[0])


# ── 6, 12, 21 and 22: what the cameras saw ──────────────────────────────────
def test_a_device_that_cannot_be_read_marks_the_list_partial(monkeypatch, tmp_path):
    s, e = rm.day_window(date(2026, 12, 13))
    path = history_file(tmp_path, {1: [s + 100], 2: [s + 200]})
    p = make_plugin(monkeypatch, FakeNAS(events={11: [ev(5, s, s + 3600)]}))
    with_history(monkeypatch, p, [FakeDev(1, "A Person", CAM_A, "person"),
                                  FakeDev(2, "A Vehicle", CAM_A, "vehicle")], path)
    import history_db
    real = history_db.HistoryDB.column_names

    def cols(self, conn, dev_id):
        if dev_id == 2:
            raise RuntimeError("database is locked")
        return real(self, conn, dev_id)
    monkeypatch.setattr(history_db.HistoryDB, "column_names", cols)
    body = reply(p.handleRecordings(Action({"host": CAM_A, "date": "2026-12-13"})))[1]
    assert body["detections"] == [{"at": s + 100, "kind": "person"}]
    assert body["detectionsPartial"] is True        # the one camera's reply says so
    every = reply(p.handleRecordings(Action({"all": True, "date": "2026-12-13"})))[1]
    assert every["detectionsPartial"] is True


def test_no_sql_logger_is_none_not_a_passing_failure(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, FakeNAS())
    with_history(monkeypatch, p, [FakeDev(1, "A Person", CAM_A, "person")], str(tmp_path / "missing.sqlite"))
    for _ in range(2):
        body = reply(p.handleRecordings(Action({"all": True, "date": "2026-12-13"})))[1]
        assert body["detections"] is None and body["detectionsWhy"] == "none"
    warned = [c for c in p.logger.method_calls if c[0] == "warning"]
    assert len(warned) == 1 and "SQL Logger" in str(warned[0])
    # a history file with no table for any of the devices: the same
    s, _ = rm.day_window(date(2026, 12, 13))
    with_history(monkeypatch, p, [FakeDev(7, "A Person", CAM_A, "person")], history_file(tmp_path, {1: [s]}))
    body = reply(p.handleRecordings(Action({"all": True, "date": "2026-12-13"})))[1]
    assert body["detectionsWhy"] == "none"


def test_sightings_are_read_by_a_primary_key_range(monkeypatch, tmp_path):
    s, e = rm.day_window(date(2026, 12, 13))
    path = history_file(tmp_path, {1: [s - 86400 * 3, s - 86400, s + 100, s + 500, e + 86400]})
    p = make_plugin(monkeypatch, FakeNAS(events={11: [ev(5, s, s + 3600)]}))
    with_history(monkeypatch, p, [FakeDev(1, "A Person", CAM_A, "person")], path)
    seen = []
    real = p._pk_window

    def spy(hist, conn, table, start_utc, end_utc=None):
        got = real(hist, conn, table, start_utc, end_utc)
        seen.append((table, start_utc, end_utc, got))
        return got
    p._pk_window = spy
    body = reply(p.handleRecordings(Action({"host": CAM_A, "date": "2026-12-13"})))[1]
    assert body["detections"] == [{"at": s + 100, "kind": "person"}, {"at": s + 500, "kind": "person"}]
    assert seen and seen[0][0] == "device_history_1"
    lo, hi = seen[0][3]
    assert lo is not None and lo > 1 and hi is not None   # the day's rows, not the table


# ── 68: the :8177 /recording/ route, driven for real ────────────────────────
def _proxy(monkeypatch, trusted=True, enabled=True):
    import cameras_mixin
    p = make_plugin(monkeypatch, FakeNAS(video=b"m" * 64), configured=enabled)
    p.api_key, p.cameras, p.guest_token = "key", [], "guest-tok"
    p._cameras_can_stream = lambda: False
    p._client_trusted = lambda ip: trusted
    p._proxy_host_allowed = lambda h: True
    p._activity = lambda m: None
    monkeypatch.setattr(cameras_mixin, "PROXY_PORT", 0)
    p._start_proxy()
    return p, p._proxy_server.server_address[1]


def _get(port, path, headers=None):
    c = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
    c.request("GET", path, headers=headers or {})
    r = c.getresponse()
    body = r.read()
    c.close()
    return r.status, dict(r.getheaders()), body


def test_the_recording_route_on_the_proxy(monkeypatch):
    p, port = _proxy(monkeypatch)
    try:
        status, hd, body = _get(port, f"/recording/5?t={ticket_for(p, 5)}")
        assert status == 200 and body == b"m" * 64
        assert hd["Cache-Control"] == "private, no-store" and hd["Content-Type"] == "video/mp4"
        assert _get(port, "/recording/5?t=bad")[0] == 403
        for bad in ("/recording/abc", "/recording/5x", "/recording/" + "9" * 13, "/recording/"):
            assert _get(port, bad)[0] == 404, bad
    finally:
        p._stop_proxy()


def test_the_recording_route_refuses_an_untrusted_source(monkeypatch):
    p, port = _proxy(monkeypatch, trusted=False)
    try:
        assert _get(port, f"/recording/5?t={ticket_for(p, 5)}")[0] == 403
    finally:
        p._stop_proxy()


def test_the_recording_route_with_recordings_off(monkeypatch):
    p, port = _proxy(monkeypatch, enabled=False)
    try:
        ticket = rm.make_ticket(p._ss_secret_bytes(), 5, int(time.time()) + 60)
        assert _get(port, f"/recording/5?t={ticket}")[0] == 403
    finally:
        p._stop_proxy()


def test_the_guest_tier_has_no_recordings_or_floor_plan(monkeypatch):
    p, port = _proxy(monkeypatch)
    try:
        for sub in ("recordings", "floorPlan", "nightCheck", "recording/5"):
            status = _get(port, f"/guest/{sub}", {"X-Guest-Token": "guest-tok"})[0]
            assert status == 404, sub
    finally:
        p._stop_proxy()


# ── 69: the Configure dialog's Synology fields ──────────────────────────────
def test_the_configure_fields_are_read(monkeypatch):
    def plugin():
        p = bare_plugin()
        p.ss_url = p.ss_user = p.ss_password = ""
        p._ss_sid = p._ss_cams = None
        return p
    prefs = {"synologyUrl": "https://192.0.2.10:5001", "synologyUser": "viewer", "synologyPassword": "pw"}
    p = plugin()
    p._resolve_credentials(prefs, None)                       # no IndigoSecrets.py
    assert p._ss_enabled() and (p.ss_url, p.ss_user, p.ss_password) == (NAS, "viewer", "pw")
    # two of the three: off
    p = plugin()
    p._resolve_credentials(dict(prefs, synologyPassword=""), None)
    assert not p._ss_enabled()

    # both: IndigoSecrets wins
    class Secrets:
        SYNOLOGY_SS_URL = "https://192.0.2.99:5001"
        SYNOLOGY_SS_USER = "secret-user"
        SYNOLOGY_SS_PASSWORD = "secret-pw"
    p = plugin()
    p._resolve_credentials(prefs, Secrets)
    assert (p.ss_url, p.ss_user, p.ss_password) == ("https://192.0.2.99:5001", "secret-user", "secret-pw")
