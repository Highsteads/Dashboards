#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_trips.py
# Description: Trips (3.111.0): the folder of trip maps, the trips and
#              tripDelete actions, the signed addresses and the :8177
#              /trip/ pictures, against folders of made-up maps. The places
#              and names here are made up.
# Author:      CliveS & Claude Opus 5.6
# Date:        24-12-2026
# Version:     1.0

import http.client
import json
import os
import threading
import time
import urllib.parse
from datetime import datetime

import pytest

from conftest import bare_plugin, load_plugin_module

load_plugin_module()                       # the stub indigo, before the mixin imports it
import cameras_mixin  # noqa: E402
import recordings_mixin as rm  # noqa: E402
import trips_mixin as tm  # noqa: E402

import sys  # noqa: E402

FIRST = "2027-02-04 09.00 to 10.00"
SECOND = "2027-02-05 10.06 to 12.54"
THIRD = "2027-02-06 07.11 to 12.37"
# quotes, percent signs, dots, what a URL would read as something else, emoji
ODD_NAMES = ['2027-02-05 10.06 to 12.54 (2)', 'a "quoted" day', "O'Brien's day", "100% 50%2F %",
             "two..dots", "what? #1 & more;", "back\\slash", "sun \u2600 and \U0001F600", "trailing dot."]
NOT_ROOT = pytest.mark.skipif(not hasattr(os, "geteuid") or os.geteuid() == 0,
                              reason="needs a user that permissions apply to")


# -- made-up maps -----------------------------------------------------------
def words(left, **more):
    w = {"version": 1, "name": "Alex", "kind": "trip", "left": left, "back": left + 3600,
         "journey": left, "day": "Friday 5 February 2027", "from": "10:06am", "to": "12:54pm",
         "zone": "", "miles": 26, "ended": "home", "title": "Port Example",
         "lines": [{"mark": "H", "text": "Left home", "time": "10:47am"}]}
    w.update(more)
    return w


def save_map(folder, name, said=None, phone=True, small=True):
    """A map as the drawer leaves it. `said` is a dict, raw bytes, or None."""
    page = folder / "page"
    page.mkdir(parents=True, exist_ok=True)
    if phone:
        (page / f"{name}.png").write_bytes(b"PHONE " + name.encode())
    if small:
        (page / f"{name}.jpg").write_bytes(b"SMALL " + name.encode())
    if said is not None:
        (page / f"{name}.json").write_bytes(said if isinstance(said, bytes) else json.dumps(said).encode())
    (folder / f"{name}.png").write_bytes(b"BIG " + name.encode())


def make_plugin(monkeypatch, tmp_path, pool=False):
    """A bare plugin whose install folder is under tmp_path; the maps go in
    p.maps. The off-path pool is run in line unless `pool`."""
    install = tmp_path / "Indigo 2025.2"
    install.mkdir(exist_ok=True)
    monkeypatch.setattr(sys.modules["indigo"].server, "getInstallFolderPath", lambda: str(install))
    p = bare_plugin()
    p.maps = tmp_path / "Trip Maps"
    p._reflector_host = ""
    if not pool:
        asked = p._offpath_asked = []

        def offpath(key, producer, ttl, wait=None, lane=None):
            asked.append((key, ttl, wait, lane))
            return "fresh", producer()
        p._offpath_get = offpath
        p._offpath_forget = lambda key: asked.append(("forget", key))
    return p


class Action:
    def __init__(self, body=None, headers=None):
        self.props = {"request_body": json.dumps(body) if body is not None else "",
                      "headers": headers if headers is not None else
                      {"Host": "192.168.1.10:8176", "Content-Type": "application/json"}}


def reply(r):
    return r["status"], json.loads(r["content"])


def listing(p, **body):
    status, got = reply(p.handleTrips(Action(body)))
    assert status == 200 and got["ok"] is True, got
    return got


def ids(got):
    return [t["id"] for t in got["trips"]]


def delete(p, name, headers=None):
    return reply(p.handleTripDelete(Action({"id": name}, headers)))


class FakeHandler:
    def __init__(self):
        self.sent, self.body, self.status, self.error = [], b"", None, None
        self.wfile = self

    def write(self, data):
        self.body += data

    def send_error(self, code, msg=""):
        self.error = code

    def send_response(self, code):
        self.status = code

    def send_header(self, k, v):
        self.sent.append((k, v))

    def end_headers(self):
        pass


def fetch(p, address):
    """The handler's answer to one signed address, without a socket."""
    parsed = urllib.parse.urlsplit(address)
    assert parsed.path.startswith("/trip/"), address
    h = FakeHandler()
    ticket = (urllib.parse.parse_qs(parsed.query).get("t") or [""])[0]
    p._trip_picture(h, parsed.path[len("/trip/"):], ticket)
    return h


def signed(p, kind, name, expires=None):
    expires = int(time.time()) + 60 if expires is None else expires
    return p._trips_address(kind, name, expires)


def everything(root):
    """Every file and folder under `root`, to show what a delete touched."""
    return sorted(str(path.relative_to(root)) for path in root.rglob("*"))


# -- names and words ----------------------------------------------------------
@pytest.mark.parametrize("name", [FIRST, *ODD_NAMES])
def test_a_plain_name(name):
    assert tm.plain_name(name)
    assert tm.map_name(name + ".png") == name


@pytest.mark.parametrize("name", ["", ".hidden", ".", "..", "../up", "a/b", "line\nbreak",
                                  "return\r", "tab\t", "nul\x00", "half \ud83d emoji",
                                  "half \udcff byte", None, 7, ["x"]])
def test_not_a_plain_name(name):
    assert not tm.plain_name(name)


@pytest.mark.parametrize("filename", ["a.jpg", "a.PNG", "a.png.part", "a", ".png", "._a.png", "a.json"])
def test_only_a_png_is_a_map(filename):
    assert tm.map_name(filename) is None


def test_words_are_read(tmp_path):
    path = tmp_path / "w.json"
    path.write_text(json.dumps(words(100, title="Caf\u00e9 \U0001F600")), encoding="utf-8")
    assert tm.read_words(str(path)) == words(100, title="Caf\u00e9 \U0001F600")


@pytest.mark.parametrize("raw", [
    b"", b"{", b'{"title": "Port Ex', b"[1, 2]", b'"words"', b"7", b"null",
    b'{"title": "\xff\xfe"}', "{}".encode("utf-16"),
    b'{"title": "' + b"x" * tm.TRIPS_WORDS_MAX + b'"}',          # sound, but huge
    b'{"lines": ' + b"[" * 15000 + b"]" * 15000 + b"}",           # deeper than Python will go
    b'{"miles": ' + b"9" * 6000 + b"}",
])
def test_words_that_cannot_be_read_are_no_words(tmp_path, raw):
    path = tmp_path / "w.json"
    path.write_bytes(raw)
    assert tm.read_words(str(path)) is None


def test_words_never_carry_what_cannot_be_sent_on(tmp_path):
    path = tmp_path / "w.json"
    # half an emoji (stops the plugin host), numbers no browser can read, and
    # nesting far past anything a words file has
    path.write_bytes(b'{"title": "a \\ud83d b", "\\udc00": 1, "miles": NaN, "back": Infinity, '
                     b'"left": 1e999, "lines": [{"text": "\\udfff", "time": [[[[[["deep"]]]]]]}]}')
    got = tm.read_words(str(path))
    assert got["miles"] is None and got["back"] is None and got["left"] is None
    text = json.dumps(got, ensure_ascii=False, allow_nan=False)
    text.encode("utf-8")                                          # raises on half an emoji
    assert got["title"] == "a ? b" and "deep" not in text


def test_words_that_are_not_a_real_file_are_not_read(tmp_path):
    real = tmp_path / "real.json"
    real.write_text("{}", encoding="utf-8")
    (tmp_path / "link.json").symlink_to(real)
    (tmp_path / "folder.json").mkdir()
    os.mkfifo(tmp_path / "pipe.json")                             # must not be waited on
    for name in ("link.json", "folder.json", "pipe.json", "missing.json"):
        assert tm.read_words(str(tmp_path / name)) is None, name


def test_when_a_trip_began(tmp_path):
    big = tmp_path / "x.png"
    big.write_bytes(b"x")
    os.utime(big, (5000, 5000))
    named = int(datetime(2027, 2, 5, 10, 6).timestamp())
    assert tm.map_when({"left": 1234.9}, SECOND, str(big)) == 1234
    for bad in (None, {}, {"left": "1234"}, {"left": True}, {"left": 0}, {"left": -5},
                {"left": 1e30}, {"left": None}, {"left": [1]}):
        assert tm.map_when(bad, SECOND, str(big)) == named, bad
    for name in ("my walk", "2027-13-45 10.06 to 11.00", "2027-02-05 99.99",
                 "2027-02-05", "2027-02-05 10.0600"):
        assert tm.map_when(None, name, str(big)) == 5000, name
    assert tm.map_when(None, "my walk", str(tmp_path / "gone.png")) == 0


# -- is there a page at all ------------------------------------------------------
def test_no_folder_and_no_picture_are_no_page(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    assert p._trips_enabled() is False
    assert listing(p) == {"ok": True, "trips": [], "more": False, "total": 0}
    p.maps.mkdir()
    assert p._trips_enabled() is False
    (p.maps / "page").mkdir()
    (p.maps / "page" / "x.png").write_bytes(b"x")
    (p.maps / "notes.txt").write_bytes(b"x")
    (p.maps / "photo.jpg").write_bytes(b"x")
    (p.maps / ".hidden.png").write_bytes(b"x")
    (p.maps / "folder.png").mkdir()
    assert p._trips_enabled() is False and listing(p)["total"] == 0
    (p.maps / "one.png").write_bytes(b"x")
    assert p._trips_enabled() is True and listing(p)["total"] == 1


def test_a_file_where_the_folder_should_be_is_no_maps(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    p.maps.write_bytes(b"not a folder")
    assert p._trips_enabled() is False and listing(p)["total"] == 0
    assert delete(p, "x")[0] == 404


def test_the_folder_is_beside_python_scripts(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    assert p._trips_folder() == str(tmp_path / "Trip Maps")


def test_the_config_flag_follows_the_folder(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    p._plugin_present = lambda _id: False
    p._companion_scripts_installed = lambda: {}
    p._catalog_published = lambda: False
    writes = []
    p._config_js_flags = p._feature_flags()
    assert p._config_js_flags["trips"] is False
    p._write_config_js = lambda: writes.append(1)
    assert p._refresh_feature_flags() is False and writes == []
    save_map(p.maps, FIRST)                       # the first map: no restart needed
    assert p._feature_flags()["trips"] is True
    assert p._refresh_feature_flags() is True and writes == [1]


# -- the list ---------------------------------------------------------------------
def test_a_listing(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    save_map(p.maps, FIRST, words(1000))
    save_map(p.maps, SECOND, words(2000), phone=False, small=False)
    save_map(p.maps, THIRD)                       # no words at all
    got = listing(p)
    assert got["total"] == 3 and got["more"] is False
    named = int(datetime(2027, 2, 6, 7, 11).timestamp())
    assert [(t["id"], t["when"]) for t in got["trips"]] == [(THIRD, named), (SECOND, 2000), (FIRST, 1000)]
    third, second, first = got["trips"]
    assert third["words"] is None and second["words"] == words(2000)
    assert set(first) == {"id", "when", "words", "big", "phone", "small"}
    assert second["phone"] == "" and second["small"] == "" and second["big"].startswith("/trip/big/")
    assert first["phone"].startswith("/trip/phone/") and first["small"].startswith("/trip/small/")
    for kind, start, ctype in (("big", b"BIG ", "image/png"), ("phone", b"PHONE ", "image/png"),
                               ("small", b"SMALL ", "image/jpeg")):
        h = fetch(p, first[kind])
        assert h.status == 200 and h.body == start + FIRST.encode()
        assert dict(h.sent) == {"Content-Type": ctype, "Content-Length": str(len(h.body)),
                                "Cache-Control": "private", "X-Content-Type-Options": "nosniff"}


def test_links_folders_and_dot_names_are_not_maps(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    save_map(p.maps, FIRST)
    secret = tmp_path / "secret.png"
    secret.write_bytes(b"not a map")
    (p.maps / "linked.png").symlink_to(secret)
    (p.maps / "nowhere.png").symlink_to(tmp_path / "missing")
    (p.maps / "folder.png").mkdir()
    (p.maps / ".dot.png").write_bytes(b"x")
    (p.maps / "line\nbreak.png").write_bytes(b"x")
    os.mkfifo(p.maps / "pipe.png")
    assert ids(listing(p)) == [FIRST]


def test_links_in_page_are_missing_files(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    save_map(p.maps, FIRST, phone=False, small=False)
    other = tmp_path / "other.json"
    other.write_text(json.dumps(words(1)), encoding="utf-8")
    for ending in (".png", ".jpg", ".json"):
        (p.maps / "page" / (FIRST + ending)).symlink_to(other)
    trip = listing(p)["trips"][0]
    assert trip["words"] is None and trip["phone"] == "" and trip["small"] == ""
    assert fetch(p, signed(p, "phone", FIRST)).error == 404


def test_a_page_folder_that_is_a_link_is_not_followed(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    elsewhere = tmp_path / "elsewhere"
    save_map(elsewhere, FIRST, words(1))
    p.maps.mkdir()
    (p.maps / f"{FIRST}.png").write_bytes(b"BIG")
    (p.maps / "page").symlink_to(elsewhere / "page", target_is_directory=True)
    trip = listing(p)["trips"][0]
    assert trip["words"] is None and trip["phone"] == "" and trip["small"] == ""
    assert fetch(p, signed(p, "small", FIRST)).error == 404
    before = everything(elsewhere)
    assert delete(p, FIRST) == (200, {"ok": True})
    assert everything(elsewhere) == before


def test_the_page_folder_is_never_listed(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    save_map(p.maps, FIRST, words(1))
    looked = []
    real = os.scandir
    monkeypatch.setattr(tm.os, "scandir", lambda path: looked.append(str(path)) or real(path))
    monkeypatch.setattr(tm.os, "listdir", lambda path: pytest.fail(f"listed {path}"))
    listing(p)
    p._trips_enabled()
    delete(p, FIRST)
    assert set(looked) == {str(p.maps)}


def test_five_thousand_maps(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    (p.maps / "page").mkdir(parents=True)
    for i in range(5000):
        name = f"map {i:04d}"
        (p.maps / f"{name}.png").write_bytes(b"x")
        (p.maps / "page" / f"{name}.json").write_bytes(b'{"left": %d}' % (1000 + i))
    read = []
    real = tm.read_words
    monkeypatch.setattr(tm, "read_words", lambda path: read.append(path) or real(path))
    got = listing(p)
    assert got["total"] == 5000 and got["more"] is True
    assert ids(got) == [f"map {i:04d}" for i in range(4999, 4939, -1)]
    assert len(read) == 5000
    older = listing(p, before=ids(got)[-1], limit=100000)
    assert len(older["trips"]) == tm.TRIPS_LIMIT_MAX and ids(older)[0] == "map 4939"
    assert len(read) == 5000                      # read once, then remembered
    path = p.maps / "page" / "map 4999.json"
    path.write_bytes(b'{"left": 9999999}')        # drawn again: read again
    assert listing(p, limit=1)["trips"][0]["when"] == 9999999
    assert len(read) == 5001
    last = listing(p, before="map 0002", limit=2)
    assert ids(last) == ["map 0001", "map 0000"] and last["more"] is False


def test_earlier_maps_are_asked_for_by_the_last_one_shown(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    for name, left in ((FIRST, 1000), (SECOND, 2000), (THIRD, 2000)):
        save_map(p.maps, name, words(left))
    got = listing(p, limit=2)
    assert ids(got) == [THIRD, SECOND] and got["more"] is True and got["total"] == 3
    assert ids(listing(p, before=THIRD, limit=1)) == [SECOND]      # the same second
    assert ids(listing(p, before=SECOND)) == [FIRST]
    assert ids(listing(p, before="")) == [THIRD, SECOND, FIRST]
    assert ids(listing(p, before="no such map")) == [THIRD, SECOND, FIRST]
    # the one the page last has was deleted meanwhile: carry on from where it was
    (p.maps / f"{SECOND}.png").unlink()
    assert ids(listing(p, before=SECOND)) == [FIRST]


def test_earlier_than_a_map_never_listed_goes_by_its_name(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    for name in (FIRST, THIRD):
        save_map(p.maps, name)
    assert ids(listing(p, before=SECOND)) == [FIRST]


@pytest.mark.parametrize("body", [{"limit": 0}, {"limit": -1}, {"limit": "60"}, {"limit": True},
                                  {"limit": 2.5}, {"limit": None}, {"before": 5}, {"before": ["x"]}])
def test_an_odd_request_for_the_list_is_a_400(monkeypatch, tmp_path, body):
    p = make_plugin(monkeypatch, tmp_path)
    status, got = reply(p.handleTrips(Action(body)))
    assert status == 400 and got["ok"] is False and p._offpath_asked == []


def test_sixty_unless_the_page_says(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    for i in range(61):
        save_map(p.maps, f"map {i:02d}", words(i + 1), phone=False, small=False)
    got = listing(p)
    assert len(got["trips"]) == 60 and got["more"] is True and got["total"] == 61


def test_a_reply_is_plain_text_that_indigo_can_take(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    save_map(p.maps, ODD_NAMES[-2], b'{"title": "\\ud83d", "left": NaN}')
    r = p.handleTrips(Action({}))
    assert r["content"].isascii() and "NaN" not in r["content"]
    assert r["headers"]["Cache-Control"] == "no-store"


# -- off the dispatch thread, and kept for a few seconds --------------------------
def test_the_folder_is_read_off_the_dispatch_path(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path, pool=True)
    save_map(p.maps, FIRST, words(1))
    gate, scans = threading.Event(), []
    real = tm.scan_maps

    def slow(folder, kept):
        scans.append(threading.current_thread().name)
        gate.wait(5)
        return real(folder, kept)
    monkeypatch.setattr(tm, "scan_maps", slow)
    p._start_offpath_workers()
    try:
        began = time.monotonic()
        status, got = reply(p.handleTrips(Action({})))
        assert time.monotonic() - began < 1.0
        assert status == 503 and got["pending"] is True and got["error"] == "Still reading the maps."
        gate.set()
        for _ in range(100):
            status, got = reply(p.handleTrips(Action({})))
            if status != 503:
                break
            time.sleep(0.05)
        assert status == 200 and ids(got) == [FIRST]
        assert scans == ["dashboards-offpath-trips-0"]
        listing(p, limit=1)                       # kept: the folder is not read again
        assert len(scans) == 1
        assert delete(p, FIRST)[0] == 200         # a delete is seen at once
        for _ in range(100):
            status, got = reply(p.handleTrips(Action({})))
            if status != 503:
                break
            time.sleep(0.05)
        assert got["trips"] == [] and len(scans) == 2
    finally:
        gate.set()
        p._stop_offpath_workers()


def test_the_list_is_kept_a_few_seconds_in_a_lane_of_its_own(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    listing(p)
    assert p._offpath_asked == [("trips:0", tm.TRIPS_LIST_TTL_S, tm.TRIPS_WAIT_S, "trips")]
    assert 2 <= tm.TRIPS_LIST_TTL_S <= 10 and p.OFFPATH_LANES["trips"] == 1


@NOT_ROOT
def test_a_folder_that_cannot_be_read(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    save_map(p.maps, FIRST)
    p.maps.chmod(0)
    try:
        for _ in range(3):
            status, got = reply(p.handleTrips(Action({})))
            assert status == 500 and got["error"] == "The folder of trip maps could not be read."
        assert p.logger.warning.call_count == 1
        said = p.logger.warning.call_args[0][0]
        assert "PermissionError" in said and FIRST not in said
        assert p._trips_enabled() is True          # the page stays, to say so
        assert delete(p, FIRST) == (500, {"ok": False, "error": "The folder of trip maps could not be read."})
    finally:
        p.maps.chmod(0o700)


# -- signed addresses -----------------------------------------------------------
@pytest.mark.parametrize("name", [FIRST, *ODD_NAMES])
def test_any_plain_name_has_an_address_that_works(monkeypatch, tmp_path, name):
    p = make_plugin(monkeypatch, tmp_path)
    save_map(p.maps, name, words(5))
    trip = listing(p)["trips"][0]
    assert trip["id"] == name
    address = trip["big"]
    assert address.isascii() and address.count("?") == 1 and " " not in address and "#" not in address
    assert fetch(p, address).body == b"BIG " + name.encode()
    assert delete(p, name) == (200, {"ok": True})
    assert everything(p.maps) == ["page"]


def test_an_address_lasts_as_long_as_a_recordings_one(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    save_map(p.maps, FIRST)
    monkeypatch.setattr(tm.time, "time", lambda: 1_800_000_001.5)
    exp = int(listing(p)["trips"][0]["big"].split("?t=")[1].split(".")[0])
    assert exp == 1_800_000_001 + rm.SS_TICKET_TTL_S


def test_an_address_changed_or_run_out_is_refused(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    save_map(p.maps, FIRST)
    save_map(p.maps, SECOND)
    good = signed(p, "big", FIRST)
    assert fetch(p, good).status == 200
    exp, sig = good.split("?t=")[1].split(".")
    changed = [
        good.replace("/big/", "/phone/"),                                   # another picture
        good.replace(urllib.parse.quote(FIRST), urllib.parse.quote(SECOND)),  # another map
        good.replace(f"t={exp}.", f"t={int(exp) + 1}."),                    # a longer life
        good[:-1] + ("0" if good[-1] != "0" else "1"),
        good.split("?")[0], good.split("?")[0] + "?t=", good.split("?")[0] + f"?t={exp}",
        good.split("?")[0] + f"?t=x.{sig}", good.split("?")[0] + f"?t={exp}.\u00e9",
        good.split("?")[0] + "?t=" + "9" * 5000 + f".{sig}",
        signed(p, "big", FIRST, expires=int(time.time()) - 1),              # run out
    ]
    for address in changed:
        h = fetch(p, address)
        assert h.error == 403 and h.body == b"", address


def test_a_recordings_address_never_opens_a_map_nor_the_other_way(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    p._ss_secret = None
    save_map(p.maps, FIRST)
    exp = int(time.time()) + 60
    assert p._trips_secret_bytes() != p._ss_secret_bytes()
    assert p._trips_secret_bytes() == p._trips_secret_bytes() and len(p._trips_secret_bytes()) == 32
    theirs = tm.make_trip_ticket(p._ss_secret_bytes(), "big", FIRST, exp)
    assert fetch(p, f"/trip/big/{urllib.parse.quote(FIRST)}?t={theirs}").error == 403
    assert fetch(p, f"/trip/big/{urllib.parse.quote(FIRST)}?t={rm.make_ticket(p._ss_secret_bytes(), 5, exp)}").error == 403
    mine = tm.make_trip_ticket(p._trips_secret_bytes(), "big", "5", exp)
    assert not rm.ticket_ok(p._ss_secret_bytes(), 5, mine, time.time())
    # nor is another plugin start's
    q = make_plugin(monkeypatch, tmp_path)
    assert fetch(q, signed(p, "big", FIRST)).error == 403


@pytest.mark.parametrize("name", ["..", ".dot", "../secret", "page/x", "a\nb", ""])
def test_even_a_signed_address_reaches_only_a_plain_name(monkeypatch, tmp_path, name):
    p = make_plugin(monkeypatch, tmp_path)
    save_map(p.maps, FIRST)
    (p.maps / ".dot.png").write_bytes(b"x")
    (tmp_path / "secret.png").write_bytes(b"secret")
    (p.maps / "page" / "x.png").write_bytes(b"x")
    h = fetch(p, signed(p, "big", name))
    assert h.error == 404 and h.body == b""


def test_pictures_that_are_not_there(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    save_map(p.maps, FIRST, phone=False, small=False)
    for kind in ("phone", "small"):
        assert fetch(p, signed(p, kind, FIRST)).error == 404
    assert fetch(p, signed(p, "big", SECOND)).error == 404
    save_map(p.maps, SECOND)
    (p.maps / f"{SECOND}.png").unlink()          # deleted by hand: its other pictures go too
    assert fetch(p, signed(p, "phone", SECOND)).error == 404
    (p.maps / "folder.png").mkdir()
    (p.maps / "linked.png").symlink_to(p.maps / f"{FIRST}.png")
    for name in ("folder", "linked"):
        assert fetch(p, signed(p, "big", name)).error == 404
    monkeypatch.setattr(tm, "TRIPS_PICTURE_MAX", 3)
    assert fetch(p, signed(p, "big", FIRST)).error == 404


def test_a_viewer_who_leaves_is_not_an_exception(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    save_map(p.maps, FIRST)

    class Gone(FakeHandler):
        def write(self, data):
            raise BrokenPipeError()
    h = Gone()
    address = signed(p, "big", FIRST)
    p._trip_picture(h, urllib.parse.urlsplit(address).path[len("/trip/"):], address.split("?t=")[1])
    assert h.status == 200


def test_a_viewer_who_leaves_before_the_headers_is_not_one_either(monkeypatch, tmp_path):
    """The web server would write a traceback with the viewer's address in the log."""
    p = make_plugin(monkeypatch, tmp_path)
    save_map(p.maps, FIRST)

    class Reset(FakeHandler):
        def end_headers(self):
            raise ConnectionResetError()
    h = Reset()
    address = signed(p, "big", FIRST)
    p._trip_picture(h, urllib.parse.urlsplit(address).path[len("/trip/"):], address.split("?t=")[1])
    assert h.status == 200 and h.body == b""


@pytest.mark.parametrize("rest,ticket,status", [("big/no%20such%20map", "1.x", 403), ("else/x", "", 404)])
def test_nor_one_who_leaves_on_being_refused(monkeypatch, tmp_path, rest, ticket, status):
    p = make_plugin(monkeypatch, tmp_path)

    class Reset(FakeHandler):
        def send_error(self, code, msg=""):
            self.error = code
            raise ConnectionResetError()
    h = Reset()
    p._trip_picture(h, rest, ticket)
    assert h.error == status and h.status is None


@pytest.mark.skipif(not os.path.isdir("/dev/fd"), reason="needs a list of open files")
def test_a_folder_where_a_file_should_be_leaves_nothing_open(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    save_map(p.maps, FIRST, phone=False, small=False)
    for ending in (".json", ".png", ".jpg"):
        (p.maps / "page" / (FIRST + ending)).mkdir()
    fetch(p, signed(p, "phone", FIRST))             # whatever opens once and stays, opens now
    before = len(os.listdir("/dev/fd"))
    for _ in range(20):
        assert listing(p)["trips"][0]["words"] is None
        assert fetch(p, signed(p, "phone", FIRST)).error == 404
        assert fetch(p, signed(p, "small", FIRST)).error == 404
    assert len(os.listdir("/dev/fd")) <= before + 2


# -- the :8177 route, driven for real ----------------------------------------------
def _proxy(monkeypatch, tmp_path, trusted=True):
    p = make_plugin(monkeypatch, tmp_path)
    p.api_key, p.cameras, p.guest_token = "key", [], "guest-tok"
    p._cameras_can_stream = lambda: False
    p._client_trusted = lambda ip: trusted
    p._proxy_host_allowed = lambda h: h != "rebound.example"
    p._activity = lambda m: None
    monkeypatch.setattr(cameras_mixin, "PROXY_PORT", 0)
    save_map(p.maps, FIRST)
    p._start_proxy()
    return p, p._proxy_server.server_address[1]


def _ask(port, path, method="GET", headers=None):
    c = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
    c.request(method, path, headers=headers or {})
    r = c.getresponse()
    body = r.read()
    c.close()
    return r.status, dict(r.getheaders()), body


def test_the_trip_route_on_the_proxy(monkeypatch, tmp_path):
    p, port = _proxy(monkeypatch, tmp_path)
    try:
        address = listing(p)["trips"][0]["small"]
        status, hd, body = _ask(port, address)
        assert status == 200 and body == b"SMALL " + FIRST.encode()
        assert hd["Content-Type"] == "image/jpeg" and hd["Cache-Control"] == "private"
        assert "Access-Control-Allow-Origin" not in hd
        # a range is not honoured: the whole picture, as a plain 200
        status, hd, body = _ask(port, address, headers={"Range": "bytes=0-1"})
        assert status == 200 and body == b"SMALL " + FIRST.encode() and "Content-Range" not in hd
        # HEAD and the other methods, as the other addresses on this port
        for method, want in (("HEAD", 501), ("PUT", 501), ("DELETE", 501), ("POST", 404), ("OPTIONS", 404)):
            status, hd, body = _ask(port, address, method)
            assert status == want and b"SMALL" not in body, method
        assert _ask(port, address, headers={"Host": "rebound.example"})[0] == 421
        assert _ask(port, address.split("?")[0])[0] == 403
        for path, want in (("/trip", 404), ("/trip/", 404), ("/trip/words/x", 404), ("/trip/big", 403),
                           ("/trip/big/..%2F..%2Fsecret", 403), ("/trip/big/%ff%fe", 403)):
            assert _ask(port, path)[0] == want, path
    finally:
        p._stop_proxy()


def test_the_trip_route_refuses_an_untrusted_source(monkeypatch, tmp_path):
    p, port = _proxy(monkeypatch, tmp_path, trusted=False)
    try:
        status, _, body = _ask(port, signed(p, "big", FIRST))
        assert status == 403 and b"BIG" not in body
    finally:
        p._stop_proxy()


def test_the_guest_link_has_no_trips(monkeypatch, tmp_path):
    p, port = _proxy(monkeypatch, tmp_path)
    try:
        address = signed(p, "big", FIRST)
        for path in ("/guest/trips", "/guest/tripDelete", "/guest" + address):
            status, _, body = _ask(port, path, headers={"X-Guest-Token": "guest-tok"})
            assert status == 404 and b"BIG" not in body, path
        # and the guest's token is no signature
        assert _ask(port, address.split("?")[0] + "?t=guest-tok")[0] == 403
    finally:
        p._stop_proxy()


# -- the reflector, whatever the setting -------------------------------------------
REFLECTOR = {"X-Forwarded-For": "51.0.0.1", "Content-Type": "application/json"}


@pytest.mark.parametrize("block", [False, True])
def test_neither_question_is_answered_over_the_reflector(monkeypatch, tmp_path, block):
    p = make_plugin(monkeypatch, tmp_path)
    p.pluginPrefs = {"reflectorBlock": block}
    p.lan_ip = "192.168.1.10"
    save_map(p.maps, FIRST, words(1))
    for r in (p.handleTrips(Action({}, REFLECTOR)), p.handleTripDelete(Action({"id": FIRST}, REFLECTOR))):
        status, got = reply(r)
        assert status == 403 and got["reason"] == "reflector_blocked" and "trips" not in got
        assert got["error"] == ("The trip maps are not sent over the Indigo reflector. Open this page at "
                                "home or over Tailscale.")
    assert (p.maps / f"{FIRST}.png").exists() and p._offpath_asked == []


def test_other_questions_still_follow_the_setting(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    p.pluginPrefs = {"reflectorBlock": False}
    assert p._refuse_reflector(Action({}, REFLECTOR)) is None


# -- delete ----------------------------------------------------------------------
def test_delete_takes_that_maps_files_and_nothing_else(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    save_map(p.maps, FIRST, words(1))
    save_map(p.maps, SECOND, words(2))
    (p.maps / "page" / f"{FIRST}.txt").write_bytes(b"x")
    (p.maps / f"{FIRST}.jpg").write_bytes(b"x")
    listing(p)
    assert delete(p, FIRST) == (200, {"ok": True})
    assert everything(p.maps) == sorted([
        f"{FIRST}.jpg", f"{SECOND}.png", "page", f"page/{FIRST}.txt",
        f"page/{SECOND}.jpg", f"page/{SECOND}.json", f"page/{SECOND}.png"])
    assert ("forget", "trips:0") in p._offpath_asked
    assert ids(listing(p)) == [SECOND] and p._offpath_asked[-1][0] == "trips:1"
    said = [c[0][0] for c in p.logger.info.call_args_list]
    assert said == ["[Trips] a trip map was deleted from the Trips page"]


@pytest.mark.parametrize("page", ["all missing", "no page folder"])
def test_delete_with_nothing_in_page(monkeypatch, tmp_path, page):
    p = make_plugin(monkeypatch, tmp_path)
    p.maps.mkdir()
    (p.maps / f"{FIRST}.png").write_bytes(b"x")
    if page == "all missing":
        (p.maps / "page").mkdir()
    assert delete(p, FIRST) == (200, {"ok": True})
    assert not (p.maps / f"{FIRST}.png").exists() and not p.logger.warning.called


@pytest.mark.parametrize("asked", [
    "../secret", "page/" + FIRST, "./" + FIRST, FIRST + ".png", FIRST.upper(), FIRST + " ",
    "2027-02-04", ".hidden", "..", ".", "folder", "linked", "page", "half \ud83d", "line\nbreak"])
def test_delete_refuses_what_is_not_in_the_list(monkeypatch, tmp_path, asked):
    p = make_plugin(monkeypatch, tmp_path)
    save_map(p.maps, FIRST, words(1))
    (tmp_path / "secret.png").write_bytes(b"x")
    (p.maps / ".hidden.png").write_bytes(b"x")
    (p.maps / "line\nbreak.png").write_bytes(b"x")
    (p.maps / "folder.png").mkdir()
    (p.maps / "folder.png" / "inside").write_bytes(b"x")
    (p.maps / "linked.png").symlink_to(tmp_path / "secret.png")
    before = everything(tmp_path)
    removed = []
    monkeypatch.setattr(tm.os, "remove", removed.append)
    assert delete(p, asked) == (404, {"ok": False, "error": "That map has already gone."})
    assert removed == [] and everything(tmp_path) == before


@pytest.mark.parametrize("body", [{}, {"id": ""}, {"id": 5}, {"id": None}, {"id": [FIRST]}])
def test_delete_wants_an_id(monkeypatch, tmp_path, body):
    p = make_plugin(monkeypatch, tmp_path)
    save_map(p.maps, FIRST)
    status, got = reply(p.handleTripDelete(Action(body)))
    assert status == 400 and got["ok"] is False and (p.maps / f"{FIRST}.png").exists()


def test_a_plain_form_cannot_delete(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    save_map(p.maps, FIRST)
    status, _ = delete(p, FIRST, {"Content-Type": "text/plain"})
    assert status == 415 and (p.maps / f"{FIRST}.png").exists()


def test_delete_leaves_links_and_folders_in_page(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    save_map(p.maps, FIRST, phone=False, small=False)
    keep = tmp_path / "keep.jpg"
    keep.write_bytes(b"keep")
    (p.maps / "page" / f"{FIRST}.jpg").symlink_to(keep)
    (p.maps / "page" / f"{FIRST}.png").mkdir()
    assert delete(p, FIRST) == (200, {"ok": True})
    assert keep.read_bytes() == b"keep" and (p.maps / "page" / f"{FIRST}.jpg").is_symlink()
    assert (p.maps / "page" / f"{FIRST}.png").is_dir() and not p.logger.warning.called


def test_delete_of_something_that_has_just_gone(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    save_map(p.maps, FIRST)
    listing(p)
    (p.maps / f"{FIRST}.png").unlink()                       # gone since the list
    assert delete(p, FIRST)[0] == 404
    # gone between the look and the removing: it went as it was asked for
    save_map(p.maps, SECOND, words(1))
    real = os.remove

    def beaten_to_it(path):
        real(path)
        raise FileNotFoundError(path)
    monkeypatch.setattr(tm.os, "remove", beaten_to_it)
    assert delete(p, SECOND) == (200, {"ok": True})
    assert not (p.maps / "page" / f"{SECOND}.json").exists() and not p.logger.warning.called


def test_two_deletes_at_once(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    save_map(p.maps, FIRST, words(1))
    together = threading.Barrier(2)
    real = os.remove

    def remove(path):
        if path == str(p.maps / f"{FIRST}.png"):
            together.wait(5)                                  # both have found it
        real(path)
    monkeypatch.setattr(tm.os, "remove", remove)
    got = []
    both = [threading.Thread(target=lambda: got.append(delete(p, FIRST))) for _ in range(2)]
    for t in both:
        t.start()
    for t in both:
        t.join(10)
    assert got == [(200, {"ok": True})] * 2 and everything(p.maps) == ["page"]


def test_a_map_saved_between_the_list_and_the_delete(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    save_map(p.maps, FIRST, words(1))
    assert ids(listing(p)) == [FIRST]
    save_map(p.maps, SECOND, words(2))
    assert delete(p, FIRST) == (200, {"ok": True})
    got = listing(p)
    assert ids(got) == [SECOND] and got["trips"][0]["words"] == words(2)
    assert fetch(p, got["trips"][0]["phone"]).status == 200


def test_a_map_that_cannot_be_deleted_says_so_and_keeps_its_files(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    save_map(p.maps, FIRST, words(1))
    before = everything(p.maps)

    def refused(path):
        raise PermissionError(13, "Operation not permitted", path)
    monkeypatch.setattr(tm.os, "remove", refused)
    assert delete(p, FIRST) == (500, {"ok": False, "error": "The house could not remove the file."})
    assert everything(p.maps) == before and FIRST not in p.logger.warning.call_args[0][0]


def test_part_left_behind_is_logged_and_the_map_is_still_gone(monkeypatch, tmp_path):
    p = make_plugin(monkeypatch, tmp_path)
    save_map(p.maps, FIRST, words(1))
    real = os.remove

    def stuck(path):
        if path.endswith(".jpg"):
            raise PermissionError(13, "Operation not permitted", path)
        real(path)
    monkeypatch.setattr(tm.os, "remove", stuck)
    assert delete(p, FIRST) == (200, {"ok": True})
    assert everything(p.maps) == ["page", f"page/{FIRST}.jpg"]
    assert p.logger.warning.call_count == 1 and listing(p)["trips"] == []
