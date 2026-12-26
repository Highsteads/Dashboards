#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_guest_stills.py
# Description: A guest's device is handed the camera pictures themselves on
#              the plugin's own port, and is never told the name of the folder
#              they are kept in. It got no picture at all before: only a
#              browser with the key was told where they are. Driven through the
#              real server class, with made-up cameras.
# Author:      CliveS & Claude Opus 5.6
# Date:        25-12-2026
# Version:     1.2 (a file that may not be read is a real fault)

import http.client
import json
import os
import socket
import struct
import threading
import time
from unittest.mock import MagicMock

import pytest

from conftest import bare_plugin, load_plugin_module

load_plugin_module()
import cameras_mixin  # noqa: E402

TOKEN = "guest-mark"
CAMS = ["cam-1", "192.0.2.10"]
FOLDER = "stills-made-up-name"


@pytest.fixture
def port(monkeypatch, tmp_path):
    p = bare_plugin()
    p.logger = MagicMock()
    p.api_key, p.guest_token, p.trust = "key", TOKEN, True
    p.cameras = [{"host": h, "name": "Gate " + h[-1]} for h in CAMS]
    p._cam_state = {h: {} for h in CAMS}
    p._cameras_can_stream = lambda: False
    p._client_trusted = lambda ip: p.trust
    p._proxy_host_allowed = lambda h: True
    p._activity = lambda m: None
    p._stills_dir = lambda: str(tmp_path / FOLDER)
    (tmp_path / FOLDER).mkdir()
    for h in CAMS:
        (tmp_path / FOLDER / f"cam-{h}.jpg").write_bytes(b"full " + h.encode())
    (tmp_path / FOLDER / "cam-cam-1-thumb.jpg").write_bytes(b"small cam-1")
    (tmp_path / FOLDER / "cam-not-listed.jpg").write_bytes(b"secret")
    (tmp_path / "secret.jpg").write_bytes(b"secret")
    monkeypatch.setattr(cameras_mixin, "PROXY_PORT", 0)
    p._start_proxy()
    p.number = p._proxy_server.server_address[1]
    yield p
    p._stop_proxy()


def get(p, path, token=TOKEN, method="GET", **headers):
    c = http.client.HTTPConnection("127.0.0.1", p.number, timeout=10)
    hd = {k.replace("_", "-"): v for k, v in headers.items()}
    if token is not None:
        hd["X-Guest-Token"] = token
    c.request(method, path, headers=hd)
    r = c.getresponse()
    body = r.read()
    c.close()
    return r.status, dict(r.getheaders()), body


def test_a_guest_is_told_the_way_and_not_the_folder(port):
    status, head, body = get(port, "/guest/cameraStills")
    assert status == 200 and head["Cache-Control"] == "no-store"
    assert json.loads(body) == {"ok": True, "cameras": CAMS, "imagePattern": "/guest/still/{host}?w=full",
                                "thumbPattern": "/guest/still/{host}?w=thumb"}
    assert b"stills-" not in body and TOKEN.encode() not in body


def test_a_guest_is_handed_the_picture_with_its_own_age(port, tmp_path):
    f = tmp_path / FOLDER / "cam-192.0.2.10.jpg"
    os.utime(f, (1_800_000_000, 1_800_000_000))
    status, head, body = get(port, "/guest/still/192.0.2.10?w=full")
    assert (status, body) == (200, b"full 192.0.2.10")
    assert head["Content-Type"] == "image/jpeg" and head["Cache-Control"] == "no-store"
    assert head["Last-Modified"] == "Fri, 15 Jan 2027 08:00:00 GMT"
    assert get(port, "/guest/still/cam-1?w=thumb")[2] == b"small cam-1"
    assert get(port, "/guest/still/cam-1")[2] == b"full cam-1"
    # The same again: nothing is sent twice.
    status, head, body = get(port, "/guest/still/192.0.2.10?w=full", If_Modified_Since=head["Last-Modified"])
    assert (status, body) == (304, b"") and head["Cache-Control"] == "no-store"
    os.utime(f, (1_800_000_002, 1_800_000_002))
    assert get(port, "/guest/still/192.0.2.10?w=full", If_Modified_Since="Fri, 15 Jan 2027 08:00:00 GMT")[0] == 200


def test_the_speed_test_and_the_snapshot_send_the_mark_in_the_address(port):
    assert get(port, f"/guest/still/cam-1?w=full&token={TOKEN}&bw=1", token=None)[:1] == (200,)


@pytest.mark.parametrize("path", ["/guest/cameraStills", "/guest/still/cam-1?w=full"])
def test_without_the_mark_or_from_outside_there_is_nothing(port, path):
    for wrong in (None, "", "guest-marl", "\u00e9"):
        status, _h, body = get(port, path, token=wrong if wrong is None else wrong.encode("latin-1"))
        assert status == 401 and b"full" not in body
    port.trust = False
    assert get(port, path)[0] == 401
    port.trust = True
    port.guest_token = ""
    assert get(port, path, token="")[0] == 401


@pytest.mark.parametrize("asked", [
    "not-listed?w=full", "cam-1/../not-listed?w=full", "../secret?w=full", "..%2f..%2fsecret?w=full", "%2e%2e/secret.jpg?w=full",
    "cam-1-thumb?w=full", "cam-1?w=../secret", "cam-1?w=big", "?w=full", "cam-1%00?w=full", "CAM-1?w=full"])
def test_only_a_camera_of_the_list_can_be_asked_for(port, asked):
    status, _h, body = get(port, "/guest/still/" + asked)
    assert status == 404 and b"secret" not in body and FOLDER.encode() not in body
    assert not port._cam_watch(), "what is no camera is not watched"


def test_no_small_picture_yet_is_a_404_so_the_page_takes_the_full_one(port):
    assert get(port, "/guest/still/192.0.2.10?w=thumb")[0] == 404


@pytest.mark.parametrize("path, token, code", [
    ("/guest/still/192.0.2.10?w=thumb", TOKEN, 404), ("/guest/still/not-listed?w=full", TOKEN, 404),
    ("/guest/still/cam-1?w=full", "wrong", 401), ("/guest/cameraStills", "wrong", 401)])
def test_the_page_can_read_why_a_picture_was_refused(port, path, token, code):
    """The page is on another port than the picture. A browser hides a status
    that comes without the header, so the page never took the full picture for
    a missing small one, nor said that a guest link had been replaced."""
    status, head, body = get(port, path, token=token, Origin="http://127.0.0.1:8176")
    assert (status, body, head["Cache-Control"], head["Content-Length"]) == (code, b"", "no-store", "0")
    assert head["Access-Control-Allow-Origin"] == "http://127.0.0.1:8176"
    for other in ({"Origin": "http://other.example"}, {}):
        status, head, body = get(port, path, token=token, **other)
        assert (status, body) == (code, b"") and "Access-Control-Allow-Origin" not in head


def test_what_is_refused_elsewhere_is_told_no_more_than_before(port):
    """From an address that is not trusted the reason is not the link, so the
    page is not told that it is. And the house's figures: a page that reads a
    401 there takes this browser's key away and opens Home, again and again on
    a guest's device, which has none."""
    from_here = {"Origin": "http://127.0.0.1:8176"}
    for path in ("/guest/devices", "/guest/changedSince?since=0"):
        status, head, _b = get(port, path, token="wrong", **from_here)
        assert status == 401 and "Access-Control-Allow-Origin" not in head
    port.trust = False
    for path in ("/guest/cameraStills", "/guest/still/cam-1?w=full"):
        status, head, _b = get(port, path, **from_here)
        assert status == 401 and "Access-Control-Allow-Origin" not in head


def test_asking_for_a_picture_is_watching_the_camera(port):
    get(port, "/guest/cameraStills")
    assert not port._cam_watch(), "the list alone takes no pictures"
    before = time.time()
    get(port, "/guest/still/cam-1?w=thumb")
    assert list(port._cam_watch()) == ["cam-1"] and port._cam_watch()["cam-1"] > before
    assert port._cam_state["cam-1"].get("due_now") and not port._cam_state["192.0.2.10"].get("due_now")


def test_a_browser_may_ask_with_the_two_headers(port):
    head = get(port, "/guest/still/cam-1?w=full", token=None, method="OPTIONS", Origin="http://127.0.0.1:8176")[1]
    assert {h.strip() for h in head["Access-Control-Allow-Headers"].split(",")} == {"X-Guest-Token", "X-Guest-Invite", "If-Modified-Since"}
    assert head["Access-Control-Allow-Origin"] == "http://127.0.0.1:8176"
    ok = get(port, "/guest/still/cam-1?w=full", Origin="http://127.0.0.1:8176")[1]
    assert ok["Access-Control-Allow-Origin"] == "http://127.0.0.1:8176"
    assert "Access-Control-Allow-Origin" not in get(port, "/guest/still/cam-1?w=full", Origin="http://other.example")[1]


def test_four_panels_of_eight_pictures_all_get_theirs(port):
    """Each picture is one short call: none waits for another, and the port still answers."""
    got = []
    asks = [threading.Thread(target=lambda: got.append(get(port, "/guest/still/cam-1?w=full")[0])) for _ in range(32)]
    for t in asks:
        t.start()
    for t in asks:
        t.join(20)
    assert got == [200] * 32
    assert get(port, "/healthz", token=None)[2] == b"ok"


@pytest.mark.parametrize("path, token, waits_in", [
    ("/guest/still/cam-1?w=full", TOKEN, "_guest_still_path"),        # the picture
    ("/guest/still/no-such?w=full", TOKEN, "_guest_still_path"),      # there is none
    ("/guest/cameraStills", TOKEN, "_guest_stills_list"),             # the list of them
    ("/guest/still/cam-1?w=full", "wrong", "_client_trusted")])       # the link is no good
def test_a_device_that_hangs_up_first_is_no_fault(port, capsys, path, token, waits_in):
    """A page that is left or reloaded gives up the pictures it had asked for.
    Each one put a whole traceback in the plugin's error output."""
    real, asked, gone = getattr(port, waits_in), threading.Event(), threading.Event()

    def held(*a):
        asked.set()
        assert gone.wait(10)
        return real(*a)
    setattr(port, waits_in, held)
    before = set(threading.enumerate())
    s = socket.create_connection(("127.0.0.1", port.number), timeout=10)
    s.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER, struct.pack("ii", 1, 0))      # hang up with a reset, now
    s.sendall(f"GET {path} HTTP/1.1\r\nHost: 127.0.0.1\r\nX-Guest-Token: {token}\r\n\r\n".encode())
    assert asked.wait(10)
    answering = [t for t in threading.enumerate() if t not in before]
    s.close()
    time.sleep(0.05)
    gone.set()
    for t in answering:
        t.join(10)
    assert answering and not any(t.is_alive() for t in answering)
    assert capsys.readouterr().err == ""
    setattr(port, waits_in, real)
    assert get(port, "/guest/still/cam-1?w=full")[0] == 200, "and the next one is answered"


@pytest.mark.parametrize("fault", [ValueError("a real fault"), PermissionError(13, "a real fault")])
def test_a_real_fault_is_still_told(port, capsys, fault):
    def broken(*a):
        raise fault
    port._guest_still_path = broken
    with pytest.raises((http.client.HTTPException, OSError)):
        get(port, "/guest/still/cam-1?w=full")
    for _ in range(100):
        err = capsys.readouterr().err
        if err:
            break
        time.sleep(0.05)
    assert type(fault).__name__ in err and "a real fault" in err
