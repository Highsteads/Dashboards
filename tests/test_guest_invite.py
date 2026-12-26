#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_guest_invite.py
# Description: A device becomes a guest only with an invitation: the pass that
#              the Settings page's address carries, or a menu code that works
#              once and for ten minutes. Any device on the network was let in
#              before. Also the scenes that ask for the PIN because they work a
#              device on its list, and the address given to another device.
# Author:      CliveS & Claude Opus 5.6
# Date:        26-12-2026
# Version:     1.0
import http.client
import json
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest

from conftest import bare_plugin, load_plugin_module

plugin_module = load_plugin_module()
import cameras_mixin  # noqa: E402
import config_mixin  # noqa: E402

TOKEN = "guest-mark"


@pytest.fixture
def port(monkeypatch):
    p = bare_plugin()
    p.logger = MagicMock()
    p.api_key, p.guest_token, p.trust, p.cameras = "key", TOKEN, True, []
    p.cam_user = p.cam_pass = ""
    p._client_trusted = lambda ip: p.trust
    p._proxy_host_allowed = lambda h: True
    p._activity = lambda m: None
    monkeypatch.setattr(cameras_mixin, "PROXY_PORT", 0)
    p._start_proxy()
    p.number = p._proxy_server.server_address[1]
    yield p
    p._stop_proxy()


def ask(p, invite=None, method="GET"):
    c = http.client.HTTPConnection("127.0.0.1", p.number, timeout=10)
    h = {"Origin": "http://127.0.0.1:8176", "Host": f"127.0.0.1:{p.number}"}
    if invite is not None:
        h["X-Guest-Invite"] = invite
    c.request(method, "/guest-bootstrap", headers=h)
    r = c.getresponse()
    body = r.read()
    c.close()
    return r, body


@pytest.mark.parametrize("invite", [None, "", "wrong", "i-made-up", "guest-mar", "caf\u00e9".encode("utf-8").decode("latin-1")])
def test_nobody_is_let_in_without_an_invitation(port, invite):
    r, body = ask(port, invite)
    assert r.status == 401 and TOKEN.encode() not in body
    # the page must be able to read the refusal, or it says the house did not answer
    assert r.getheader("Access-Control-Allow-Origin") == "http://127.0.0.1:8176"


def test_the_address_on_the_settings_page_lets_a_device_in_again_and_again(port):
    for _ in range(2):
        r, body = ask(port, TOKEN)
        assert r.status == 200 and json.loads(body) == {"guestToken": TOKEN}


def test_a_menu_code_works_once(port):
    code = port._new_guest_invite()
    assert code != TOKEN and TOKEN not in code
    assert ask(port, code)[0].status == 200
    assert ask(port, code)[0].status == 401


def test_a_menu_code_runs_out(port, monkeypatch):
    code = port._new_guest_invite()
    now = config_mixin.time.time()
    monkeypatch.setattr(config_mixin.time, "time", lambda: now + port.GUEST_INVITE_SECONDS + 1)
    assert not port._guest_invited(code)


def test_an_invitation_is_no_use_from_a_strange_network(port):
    port.trust = False
    assert ask(port, TOKEN)[0].status == 403


def test_no_pass_made_yet_lets_nobody_in(port):
    port.guest_token = ""
    assert ask(port, "")[0].status == 401 and ask(port)[0].status == 401


def test_the_browser_is_told_that_it_may_send_the_invitation(port):
    r, _ = ask(port, method="OPTIONS")
    assert r.status == 204 and "X-Guest-Invite" in r.getheader("Access-Control-Allow-Headers")


def test_rotating_takes_back_an_unused_code(port, tmp_path):
    code = port._new_guest_invite()
    port._guest_token_path = lambda: str(tmp_path / "guest_token.txt")
    port._rotate_guest_and_stills()
    assert not port._guest_invited(code) and not port._guest_invited(TOKEN)
    assert port._guest_invited(port.guest_token) == port.guest_token != TOKEN


def _told(p, monkeypatch):
    lines = []
    monkeypatch.setattr(plugin_module, "log", lambda m, level="INFO": lines.append(str(m)))
    p.menuShowGuestInfo()
    return "\n".join(lines)


def test_the_menu_gives_the_macs_own_address_and_never_the_lasting_pass(port, monkeypatch):
    port.api_url = "http://127.0.0.1:8176"
    port._lan_origin = lambda: "http://192.168.1.10:8176"
    port.bootstrap_key_seed, port.cfg_store = False, {}
    said = _told(port, monkeypatch)
    assert "http://192.168.1.10:8176/public/dashboards/guest.html#i-" in said
    assert "127.0.0.1" not in said and TOKEN not in said


# -- the PIN ------------------------------------------------------------------
LOCK, RELAY, LAMP = 11, 22, 33


def pinned(monkeypatch, uses=None, runs=None, **has):
    p = bare_plugin()
    p.logger, p.control_pin, p.pin_required = MagicMock(), "1234", [LOCK]
    p.favourites, p.room_extras = [], {}
    for k, v in has.items():
        setattr(p, k, v)

    def deps(i):
        if uses is None:
            raise ValueError("no such device")
        return {"actionGroups": [{"ID": a, "Name": "x"} for a in uses.get(i, [])]}
    monkeypatch.setattr(config_mixin.indigo, "device", SimpleNamespace(getDependencies=deps), raising=False)
    monkeypatch.setattr(config_mixin.indigo, "actionGroup", SimpleNamespace(
        getDependencies=lambda g: {"actionGroups": [{"ID": a} for a in (runs or {}).get(g, [])]}), raising=False)
    return p._pin_actions()


def test_a_scene_that_works_a_listed_device_asks(monkeypatch):
    assert pinned(monkeypatch, {LOCK: [501, 502], LAMP: [503]}) == [501, 502]


def test_the_doors_in_the_settings_ask_even_when_indigo_cannot_say(monkeypatch):
    fav = {"type": "door", "id": 5, "lockId": LOCK, "openAction": 601}
    other = {"type": "door", "id": 6, "openAction": 699}
    room = {"Garage": {"doors": [{"deviceId": 7, "relayIds": [RELAY], "openAction": 602, "closeAction": 603}]}}
    assert pinned(monkeypatch, None, favourites=[fav, other], room_extras=room, pin_required=[LOCK, RELAY]) == [601, 602, 603]


def test_no_pin_or_no_list_means_no_scene_asks(monkeypatch):
    assert pinned(monkeypatch, {LOCK: [501]}, control_pin="") == []
    assert pinned(monkeypatch, {LOCK: [501]}, pin_required=[]) == []


def test_junk_in_the_settings_does_not_stop_the_rest(monkeypatch):
    assert pinned(monkeypatch, {LOCK: [501]}, favourites=[None, "x", {"type": "door"}], room_extras={"A": None, "B": {"doors": [None, {}]}}) == [501]


def test_a_scene_changed_later_joins_the_list_and_a_silent_server_takes_none_away(monkeypatch):
    p = bare_plugin()
    p.logger, p.control_pin, p.pin_required = MagicMock(), "1234", [LOCK]
    p.favourites, p.room_extras = [], {}
    p._config_js_flags = {"a": 1}
    p._feature_flags = lambda: {"a": 1}
    wrote = []
    p._write_config_js = lambda: wrote.append(1)
    uses = [501]
    monkeypatch.setattr(config_mixin.indigo, "device", SimpleNamespace(
        getDependencies=lambda i: {"actionGroups": [{"ID": a} for a in uses]}), raising=False)
    monkeypatch.setattr(config_mixin.indigo, "actionGroup", SimpleNamespace(getDependencies=lambda g: {}), raising=False)
    p._pin_actions_sent = p._pin_actions()
    assert p._refresh_feature_flags() is False and not wrote
    uses.append(502)
    assert p._refresh_feature_flags() is False, "not asked again within five minutes"
    p._pin_looked = 0
    assert p._refresh_feature_flags() is True and wrote == [1]

    def silent(i):
        raise RuntimeError("no answer")
    monkeypatch.setattr(config_mixin.indigo, "device", SimpleNamespace(getDependencies=silent), raising=False)
    assert p._pin_actions() == [501]


def test_a_scene_that_runs_a_scene_asks_however_far_up_and_a_ring_ends(monkeypatch):
    assert pinned(monkeypatch, {LOCK: [501]}, {501: [502], 502: [503], 503: [501]}) == [501, 502, 503]


def test_a_door_that_follows_its_own_device_asks_for_the_relay_that_device_names(monkeypatch):
    door = SimpleNamespace(pluginId="x.garage", globalProps={"x.garage": {"relayId": str(RELAY)}})
    monkeypatch.setattr(config_mixin.indigo, "devices", {7: door, RELAY: object()})
    room = {"Garage": {"doors": [{"deviceId": 7, "openAction": 602, "closeAction": 603}]}}
    fav = {"type": "door", "id": 7, "openAction": 604}
    assert pinned(monkeypatch, None, room_extras=room, favourites=[fav], pin_required=[RELAY]) == [602, 603, 604]


@pytest.mark.parametrize("junk", [123456, "22", None, {"a": 1}])
def test_a_slip_in_relayids_does_not_stop_the_plugin(monkeypatch, junk):
    room = {"Garage": {"doors": [{"deviceId": 7, "relayIds": junk, "openAction": 602}]}}
    assert pinned(monkeypatch, {LOCK: [501]}, room_extras=room) == [501]


# -- live video ---------------------------------------------------------------
@pytest.fixture
def video(port, monkeypatch):
    port.cameras = [{"host": "cam-1", "name": "Gate"}]
    port._stop_proxy()
    port._forward_whep = lambda slug, body: (201, "application/sdp", b"v=0 answer")
    port._start_proxy()
    port.number = port._proxy_server.server_address[1]
    return port


def offer(p, **headers):
    c = http.client.HTTPConnection("127.0.0.1", p.number, timeout=10)
    c.request("POST", "/webrtc/cam-1", body=b"v=0", headers={"Content-Type": "application/sdp", "Origin": "http://127.0.0.1:8176", **headers})
    r = c.getresponse()
    r.read()
    c.close()
    return r


def test_live_video_wants_the_guest_pass_or_the_key(video, monkeypatch):
    asked = []

    def web(req, timeout=0):
        asked.append(req.get_header("Authorization"))
        raise config_mixin_error(401)
    monkeypatch.setattr("urllib.request.urlopen", web)
    monkeypatch.setattr(config_mixin.indigo, "devices", [SimpleNamespace(id=5)])
    video.api_url = "http://127.0.0.1:1"
    assert offer(video).status == 401
    assert offer(video, **{"X-Guest-Token": "wrong"}).status == 401
    assert offer(video, **{"X-Guest-Token": TOKEN}).status == 201
    assert offer(video, Authorization="Bearer key").status == 201 and not asked
    for _ in range(3):
        r = offer(video, Authorization="Bearer made-up")
        assert r.status == 401 and r.getheader("Access-Control-Allow-Origin")
    assert asked == ["Bearer made-up"], "a bad key is asked about once a minute, not at every try"


def config_mixin_error(code):
    import urllib.error
    return urllib.error.HTTPError("http://x", code, "no", {}, None)


def test_another_key_of_the_house_is_good_too_and_silence_is_not_kept(video, monkeypatch):
    import contextlib
    answers = [OSError("no answer"), 200]

    def web(req, timeout=0):
        a = answers.pop(0)
        if isinstance(a, Exception):
            raise a
        return contextlib.nullcontext(SimpleNamespace(status=a))
    monkeypatch.setattr("urllib.request.urlopen", web)
    monkeypatch.setattr(config_mixin.indigo, "devices", [SimpleNamespace(id=5)])
    video.api_url = "http://127.0.0.1:1"
    assert [video._may_watch("Bearer second", "") for _ in range(3)] == [False, True, True]


# -- finding go2rtc, and the QR code ------------------------------------------
def test_go2rtc_is_found_where_homebrew_puts_it():
    import inspect
    src = inspect.getsource(cameras_mixin)
    a, b, c = (src.index(x) for x in ('or shutil.which("go2rtc")\n', 'or shutil.which("go2rtc", path="/opt/homebrew/bin:/usr/local/bin")', "or GO2RTC_BIN)"))
    assert a < b < c


def test_the_square_code_opens_on_this_mac_at_the_address_in_the_log(port, monkeypatch, tmp_path):
    import webbrowser
    pytest.importorskip("qrcode")
    opened, lines = [], []
    monkeypatch.setattr(webbrowser, "open", lambda u, new=0: opened.append(u))
    monkeypatch.setattr(plugin_module, "log", lambda m, level="INFO": lines.append(str(m)))
    port.api_url = "http://127.0.0.1:8176"
    port._lan_origin = lambda: "http://192.168.1.10:8176"
    port._public_dashboards_dir = lambda: str(tmp_path)
    assert port.menuGenerateSetupLink() is True
    assert len(opened) == 1 and opened[0].startswith("http://192.168.1.10:8176/public/dashboards/setup-qr-")
    assert any(opened[0] in x for x in lines)


def test_wrong_keys_do_not_shut_out_a_good_one(video, monkeypatch):
    import contextlib

    def web(req, timeout=0):
        if req.get_header("Authorization") != "Bearer second":
            raise config_mixin_error(401)
        return contextlib.nullcontext(SimpleNamespace(status=200))
    monkeypatch.setattr("urllib.request.urlopen", web)
    monkeypatch.setattr(config_mixin.indigo, "devices", [SimpleNamespace(id=5)])
    video.api_url = "http://127.0.0.1:1"
    assert video._may_watch("Bearer second", "")
    now = config_mixin.time.time()
    video._keys_seen.update({f"good{i}": (True, now + 99) for i in range(60)})
    assert not any(video._may_watch(f"Bearer wrong{i}", "") for i in range(60))
    assert sum(not good for good, _ in video._keys_seen.values()) == 50 and video._may_watch("Bearer second", "")


def test_a_page_left_open_loads_again_when_a_scene_joins_the_pin_list():
    sig = bare_plugin()._kept_sig
    assert len({sig({}), sig({"pinActions": [1]}), sig({"pinRequired": [1]})}) == 3
