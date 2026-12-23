#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_capture_rename.py
# Description: capture_screenshots.py --rename (v1.3): people's names are
#              replaced, as whole words, in every response the sanitising proxy
#              passes, and one that survives is reported as a leak rather than
#              published.
# Author:      CliveS & Claude Opus 5.5
# Date:        23-09-2026
# Version:     1.0
import base64
import gzip
import http.server
import importlib.util
import json
import threading
import urllib.request
from pathlib import Path

TOOL = Path(__file__).resolve().parents[1] / "tools/capture_screenshots.py"
spec = importlib.util.spec_from_file_location("capture_screenshots", TOOL)
cap = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cap)


def test_names_are_replaced_as_whole_words():
    s = cap.Sanitiser([("Clive", "Alex"), ("Jane", "Sam")])
    body = b'{"name": "Presence - Clive iPhone", "b": "Jane Lamp", "c": "Janet", "d": "192.168.1.5"}'
    out = s.scrub(body)
    assert b"Alex iPhone" in out and b"Sam Lamp" in out
    assert b"Janet" in out, "a longer word that starts with a name is left alone"
    assert b"192.168.1.5" not in out, "addresses are still rewritten"
    assert s.name_residue(out) == []


def test_a_name_joined_by_an_underscore_is_replaced():
    # Action groups are named like Jane_Lamp_On. \b treats "_" as a letter,
    # so this reached the published Scenes capture unrenamed.
    s = cap.Sanitiser([("Jane", "Sam")])
    out = s.scrub(b'{"name": "Jane_Lamp_On", "b": "Lamp_Jane", "c": "Janet_On"}')
    assert b"Sam_Lamp_On" in out and b"Lamp_Sam" in out
    assert b"Janet_On" in out
    assert s.name_residue(out) == []


def test_a_surviving_name_is_reported():
    s = cap.Sanitiser([("Clive", "Alex")])
    assert s.name_residue(b"Clive Lamp") == [rb"(?<![A-Za-z0-9])Clive(?![A-Za-z0-9])".decode()]


def test_no_renames_changes_nothing_but_addresses():
    s = cap.Sanitiser()
    assert s.scrub(b"Clive Lamp") == b"Clive Lamp"


def test_content_type_is_found_whatever_its_case():
    """IWS answers the API with a lower-case content-type; an exact lookup
    missed it and those replies were never scrubbed."""
    assert cap.header_value({"content-type": "application/json"}, "Content-Type") == "application/json"
    assert cap.header_value({"Content-Type": "text/html"}, "content-type") == "text/html"
    assert cap.header_value({}, "Content-Type") == ""
    src = TOOL.read_text(encoding="utf-8")
    assert 'headers.get("Content-Type"' not in src


def test_macs_are_rewritten_and_checked():
    s = cap.Sanitiser()
    out = s.scrub(b'"mac": "70:A7:41:00:11:22", "b": "70-a7-41-00-11-22", "c": "12:30:45"')
    assert b"70:A7:41" not in out and b"70-a7-41" not in out
    assert out.count(b"02:00:00:00:00:01") == 2, "one device, one stable fake, whatever the separator"
    assert b"12:30:45" in out, "a time is not a MAC"
    assert s.mac_residue(out) == []
    assert s.mac_residue(b"aa:bb:cc:dd:ee:ff") == ["aa:bb:cc:dd:ee:ff"]


def test_the_houses_public_address_is_rewritten_too():
    # The Wi-Fi page shows the internet address; v1.4 left public addresses
    # alone and wifi.png published it.
    s = cap.Sanitiser()
    out = s.scrub(b'{"wan": "81.2.69.160", "lan": "192.168.1.5", "me": "127.0.0.1"}')
    assert b"81.2.69.160" not in out and b"192.168.1.5" not in out
    assert b"127.0.0.1" in out, "loopback stays, or the page cannot reach its proxy"
    assert s.residue(out) == []
    assert s.residue(b"81.2.69.160") == ["81.2.69.160"], "a public address that survives is a leak"
    assert s.scrub(b"192.0.2.9") == b"192.0.2.9", "a documentation address is left as it is"


def test_every_real_address_gets_its_own_fake_one():
    # Four subnets onto three documentation nets: counting hosts per real
    # subnet gave the fourth subnet's first host the first subnet's address.
    s = cap.Sanitiser()
    reals = ["192.168.1.1", "192.168.2.1", "10.0.0.1", "81.2.69.160", "192.168.1.2"]
    fakes = [s.scrub(r.encode()).decode() for r in reals]
    assert len(set(fakes)) == len(reals), fakes
    assert all(s.reverse[f] == r for f, r in zip(fakes, reals))


def test_numbers_in_a_drawing_are_not_addresses():
    # The door icon's arc, "0-1.6.8.8 0", became "0-203.0.113.1 0" under 1.5.
    s = cap.Sanitiser()
    path = b'M15 12.8a.8.8 0 1 0 0-1.6.8.8 0 0 0 0 1.6z'
    assert s.scrub(path) == path
    assert s.scrub(b"v1.2.3.4.5") == b"v1.2.3.4.5", "more dotted digits: not an address"
    assert s.scrub(b"no route to 192.168.1.20.") != b"no route to 192.168.1.20.", \
        "an address at the end of a sentence is still an address"


def test_public_addresses_are_left_alone_in_scripts():
    s = cap.Sanitiser()
    js = b'const v = "8.8.4.4";'
    assert s.scrub(js, public=False) == js
    assert s.residue(js, public=False) == []
    assert b"8.8.4.4" not in s.scrub(js), "in data, a public address is rewritten"


def test_an_address_after_a_word_and_a_hyphen_is_still_an_address():
    # cam-<host>.jpg: 1.6's first cut skipped any address after "-", so the
    # stills 404'd and a real address there would not have been rewritten.
    s = cap.Sanitiser()
    out = s.scrub(b'"still": "cam-192.168.1.61.jpg"')
    assert b"192.168.1.61" not in out
    fake = s.map["192.168.1.61"]
    assert s.unscrub_path(f"/public/dashboards/cam-{fake}.jpg") == "/public/dashboards/cam-192.168.1.61.jpg"
    assert s.residue(b"cam-192.168.1.61.jpg") == ["192.168.1.61"]


def test_a_household_s_device_names_never_reach_a_picture():
    """They are free text, so --rename cannot be relied on to cover them."""
    s = cap.Sanitiser()
    for body in (b'{"a": 1, "deviceNames": ["Jo\\u2019s iPhone", "The \\"old\\" one]"], "z": 2}',
                 b'{"deviceNames":["Jo"]}', b'{"deviceNames" : [ "Jo" , "Al" ]}'):
        out = json.loads(s.scrub(body))
        assert out["deviceNames"] == ["Sam's iPhone", "Kitchen tablet"]
        assert out.get("z", 2) == 2
    plugs = b'{"names": ["Fridge"], "deviceNames": []}'
    assert s.scrub(plugs) == plugs


def test_the_question_never_covers_a_captured_page():
    for tool in ("capture_screenshots.py", "theme_shots.py"):
        src = (TOOL.parent / tool).read_text(encoding="utf-8")
        assert """localStorage.setItem('dash_device','{\\"name\\":\\"\\"}')""" in src, tool


def test_a_packed_answer_never_passes_unread():
    """The plugin packs a long list of devices (gzip inside the JSON) for a
    page that says it can open one, and no scrub reads that: every name in the
    house would have gone into the pictures, with nothing reported."""
    asked = []

    class House(http.server.BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def do_POST(self):
            ask = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            asked.append(ask)
            rows = json.dumps({"devices": [{"id": n, "name": "Robin Lamp"} for n in range(9)]})
            packed = base64.b64encode(gzip.compress(rows.encode())).decode()
            body = json.dumps({"ok": True, "v": 2, "z": packed}).encode() if ask.get("v") else rows.encode()
            self.send_response(200)
            self.send_header("content-type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

    house = http.server.HTTPServer(("127.0.0.1", 0), House)
    threading.Thread(target=house.serve_forever, daemon=True).start()
    srv = cap.serve(0, f"http://127.0.0.1:{house.server_address[1]}", cap.Sanitiser([("Robin", "Sam")]), threading.Lock())

    def post(path, ask):
        url = f"http://127.0.0.1:{srv.server_address[1]}/message/some.plugin/{path}/"
        with urllib.request.urlopen(urllib.request.Request(url, data=json.dumps(ask).encode()), timeout=5) as r:
            return json.loads(r.read())
    try:
        got = post("changedSince", {"since": 12.5, "v": 2, "of": "0a1b2c3d"})
        assert got["devices"][0]["name"] == "Sam Lamp" and "z" not in got
        post("historyQuery", {"action": "states", "v": 2})
        assert asked == [{"since": 12.5}, {"action": "states", "v": 2}], "any other question goes as it was put"
        post("changedSince", {})
        assert asked[-1] == {"since": 0}
    finally:
        for s in (srv, house):
            s.shutdown()
            s.server_close()
