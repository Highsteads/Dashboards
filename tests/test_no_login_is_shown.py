#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_no_login_is_shown.py
# Description: The places other than IndigoSecrets.py where a login, a key or a
#              door code could be seen by somebody who should not have it
#              (3.109.1): the camera service's own words sent to a browser, the
#              key quoted in a guest's error, a login written in an address and
#              then published, a lock's error on the Activity page, a setup
#              link named in the log, a device's nested settings. Every value
#              here is made up and has "MadeUp" in it, or is the code 4471.
# Author:      CliveS & Claude Opus 5.6
# Date:        23-12-2026
# Version:     1.0
import http.client
import http.server
import json
import os
import sqlite3
import sys
import threading
import time
import types
from datetime import datetime
from pathlib import Path
from unittest.mock import MagicMock

import pytest
from conftest import bare_plugin, load_plugin_module

plugin = load_plugin_module()
import cameras_mixin  # noqa: E402
import dash_common  # noqa: E402
import dash_secrets  # noqa: E402
import history_db  # noqa: E402
import history_mixin  # noqa: E402

LISTS = json.loads((Path(__file__).parent / "lib" / "secret_names.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("text, shown", LISTS["texts"])
def test_a_login_is_taken_out_of_an_address(text, shown):
    """The pages' own copy of the rule is held to the same list (test_record_text.mjs)."""
    assert dash_secrets.no_logins(text) == shown


@pytest.mark.parametrize("text, shown", LISTS["links"])
def test_a_link_is_only_touched_when_it_is_plainly_a_login(text, shown):
    assert dash_secrets.no_logins(text, link=True) == shown


@pytest.mark.parametrize("name, secret", [(n, True) for n in LISTS["hide"]] + [(n, False) for n in LISTS["show"]])
def test_a_field_is_known_by_its_name(name, secret):
    assert dash_secrets.is_secret_name(name) is secret


@pytest.mark.parametrize("piece", ["a.", "a://", "@", "password=", "x://u:p", "rtsp://h/", "a:", "_a", "password='"])
def test_a_very_long_text_is_not_a_long_wait(piece):
    """A letter-and-dot text of 100,000 characters took ten seconds."""
    began = time.monotonic()
    dash_secrets.no_logins(piece * (100_000 // len(piece)))
    assert time.monotonic() - began < 2


# ---- the camera service, and the plugin's own web server -------------------

class _Answers(http.server.BaseHTTPRequestHandler):
    status, body = 500, b""

    def do_POST(self):
        self.rfile.read(int(self.headers.get("Content-Length") or 0))
        self.do_GET()

    def do_GET(self):
        self.send_response(self.status)
        self.send_header("Content-Length", str(len(self.body)))
        self.end_headers()
        self.wfile.write(self.body)

    def log_message(self, *a):
        pass


@pytest.fixture
def stub():
    """A little server that gives one answer to everything."""
    made = []

    def start(status, body):
        srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), type("A", (_Answers,), {"status": status, "body": body}))
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        made.append(srv)
        return srv.server_address[1]
    yield start
    for srv in made:
        srv.shutdown(); srv.server_close()


def test_the_camera_services_own_words_never_reach_a_browser(stub, monkeypatch):
    """Of an address it cannot use go2rtc says: parse "rtsp://user:password@...":
    and this route answers any browser on the network, a guest's included."""
    port = stub(500, b'streams: parse "rtsp://admin:MadeUpPass@192.0.2.5/a%zz": invalid URL escape "%zz"')
    monkeypatch.setattr(cameras_mixin, "GO2RTC_API_PORT", port)
    assert bare_plugin()._forward_whep("porch", b"v=0") == (502, "text/plain", b"go2rtc 500")


@pytest.fixture
def server(monkeypatch):
    """The plugin's real web server on a port of its own."""
    p = bare_plugin()
    p.api_url, p.api_key, p.cameras, p.guest_token = "http://127.0.0.1:9", "MadeUpKey", [], "guest-tok"
    p.cfg_store = {}
    p._cameras_can_stream = lambda: False
    p._client_trusted = lambda ip: True
    p._proxy_host_allowed = lambda h: True
    p._activity = lambda m: None
    monkeypatch.setattr(cameras_mixin, "PROXY_PORT", 0)
    p._start_proxy()
    port = p._proxy_server.server_address[1]

    def get(path):
        c = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
        c.request("GET", path, headers={"X-Guest-Token": "guest-tok"})
        r = c.getresponse()
        said = f"{r.status} {r.reason} {r.read().decode('utf-8')}"
        c.close()
        return said
    yield p, get
    p._stop_proxy()


def test_a_guest_is_told_that_indigo_did_not_answer_and_never_the_key(server, stub):
    p, get = server
    p.api_url = f"http://127.0.0.1:{stub(401, b'')}"
    assert get("/guest/devices").startswith("502 Indigo did not answer: 401")
    p.api_key = "MadeUpKeyA\nMadeUpKeyB"             # Python quotes a header it cannot send
    said = get("/guest/devices")
    assert said.startswith("502 Indigo did not answer: ValueError") and "MadeUp" not in said
    p.api_url = "http://MadeUpUser:MadeUpPass@127.0.0.1"
    said = get("/guest/devices")
    assert said.startswith("502 Indigo did not answer: ") and "MadeUp" not in said


def test_a_guest_is_not_told_why_a_chart_failed(server):
    p, get = server
    p._offpath_get = lambda *a, **k: ("failed", 'invalid port number: "MadeUpPass"')
    said = get("/guest/history?device=1")
    assert said.startswith("500 history query failed") and "MadeUp" not in said


@pytest.fixture
def recorded(tmp_path, monkeypatch):
    """A history database with a PIN in it, as the logger writes one: names in lower case."""
    db = tmp_path / "history.sqlite"
    conn = sqlite3.connect(str(db))
    conn.execute("CREATE TABLE device_history_77 (id INTEGER PRIMARY KEY, ts TEXT, pincode TEXT, mqttpass TEXT, "
                 "actioncode TEXT, apitokens TEXT, happyhourtokens INTEGER, bypass TEXT, watts REAL)")
    conn.execute("INSERT INTO device_history_77 (ts, pincode, mqttpass, actioncode, apitokens, happyhourtokens, bypass, watts) "
                 "VALUES (datetime('now','-1 hours'), '4471', 'MadeUpPass', '4471', 'MadeUp', 3, '1', 5.0)")
    conn.commit(); conn.close()
    monkeypatch.setattr(sys.modules["indigo"], "devices",
                        {77: types.SimpleNamespace(states={"pincode": "4471", "mqttPass": "MadeUpPass", "actionCode": "4471",
                                                           "apiTokens": "MadeUp", "happyHourTokens": 3, "bypass": 1, "watts": 5.0})})
    return str(db)


def test_a_guest_cannot_read_a_pin_out_of_the_history(server, recorded):
    """The device list left it out and the history gave it: every pairing code
    in a house with a HomeKit bridge was there for the asking."""
    p, get = server
    p._history_db_path = lambda: recorded
    p._offpath_get = lambda key, build, *a, **k: ("fresh", build())
    def ask(q):
        try:
            return get("/guest/history?deviceId=77&" + q)
        except Exception as exc:
            return str(exc)
    names = ask("action=states")
    assert names.startswith("200") and "watts" in names and "bypass" in names and "happyhourtokens" in names
    for hidden in ("pincode", "mqttpass", "actioncode", "apitokens"):
        assert hidden not in names
    assert '"avg": 5.0' in ask("state=watts") or "5.0" in ask("state=watts")
    for state in ("pincode", "PinCode", "mqttpass", "actionCode", "apitokens"):
        said = ask(f"state={state}")
        assert "4471" not in said and "MadeUp" not in said and '"ok": true' not in said, state


def test_nor_can_a_page_or_after_the_device_has_gone(recorded, monkeypatch):
    p = bare_plugin()
    p._history_db_path = lambda: recorded
    monkeypatch.setattr(sys.modules["indigo"], "devices", {})
    assert p._history_query({"action": "states", "deviceId": 77})["states"] == ["happyhourtokens", "watts"]
    with pytest.raises(ValueError, match="not recorded"):
        p._history_query({"deviceId": 77, "state": "pincode"})


def test_a_devices_main_reading_is_not_sent_a_second_time():
    seen = plugin.Plugin._guest_scrub({"id": 1, "displayStateId": "pincode", "displayStateValRaw": "4471",
                                       "displayStateValUi": "4471", "states": {"pincode": "4471", "on": True}})
    assert "4471" not in str(seen) and seen["states"] == {"on": True}
    plain = {"id": 1, "displayStateId": "watts", "displayStateValUi": "5 W"}
    assert plugin.Plugin._guest_scrub(plain) == plain


def test_a_guest_does_not_get_the_owners_mail():
    """A device of Email+ that collects mail holds the last one whole, a
    one-time code included."""
    seen = plugin.Plugin._guest_scrub({"id": 1, "states": {
        "messageText": "Your code is 4471", "messageSubject": "Sign in", "messageFrom": "a@example.com",
        "messageTo": "b@example.com", "messageDate": "today", "messagesPerSec": 2}})
    assert seen["states"] == {"messageDate": "today", "messagesPerSec": 2}


def test_a_guest_gets_no_login_out_of_a_reading():
    seen = plugin.Plugin._guest_scrub([{"id": 1, "states": {
        "streamUrl": "rtsp://a:MadeUpPass@192.0.2.5/x", "pwd": "MadeUpPass", "watts": 4.5,
        "deep": [{"mqttPass": "MadeUpPass", "url": "http://a:MadeUpPass@192.0.2.6"}]}}])
    assert "MadeUp" not in str(seen)
    assert seen[0]["states"] == {"streamUrl": "rtsp://192.0.2.5/x", "watts": 4.5, "deep": [{"url": "http://192.0.2.6"}]}


# ---- addresses that are published -------------------------------------------

@pytest.mark.parametrize("typed, used", [
    ("http://MadeUpUser:MadeUpPass@192.0.2.9:8176", "http://192.0.2.9:8176"),
    ("https://MadeUpUser:MadeUp/Pa@ss@example.org/base", "https://example.org/base"),
    ("MadeUpUser:MadeUpPass@192.0.2.9:8176", "192.0.2.9:8176"),
    ("http://192.0.2.9:8176", "http://192.0.2.9:8176"),
    ("http://192.0.2.9:8176/a@b", "http://192.0.2.9:8176/a@b"),          # no login: the address as it is
    ("192.0.2.9:8176/x@y", "192.0.2.9:8176/x@y"),
    ("https://[2001:db8::1]:8176", "https://[2001:db8::1]:8176"),
    ("http://192.0.2.9:8176/?api-key=MadeUpKey", "http://192.0.2.9:8176/"),
    ("http://192.0.2.9:8176#MadeUp", "http://192.0.2.9:8176"),
])
def test_a_login_in_indigos_address_goes_no_further(typed, used, monkeypatch, tmp_path):
    said = []
    monkeypatch.setattr(plugin, "log", lambda m, level="INFO": said.append((level, m)))
    p = bare_plugin()
    p._ss_set_credentials, p.ss_url, p.ss_user, p.ss_password = MagicMock(), "", "", ""
    p._resolve_credentials({"indigoUrl": typed})
    assert p.api_url == used
    assert [level for level, _m in said] == ([] if typed == used else ["WARNING"])
    assert "MadeUp" not in str(said)


LINK = {"title": "Router", "url": "http://MadeUpUser:MadeUpPass@192.0.2.1/x?page=2"}


def test_a_link_with_a_login_is_refused_in_settings():
    p, saved = bare_plugin(), []
    p.cfg_store, p._save_config_store = {}, lambda clean: saved.append(clean) or clean
    for f in ("_write_config_js", "_build_rooms_json", "_build_scenes_json"):
        setattr(p, f, MagicMock())
    ask = lambda link: p.handleSaveDashboardsConfig(types.SimpleNamespace(
        props={"request_body": json.dumps({"config": {"customLinks": [link]}, "rev": p._config_rev()})}))
    reply = ask(LINK)
    assert reply["status"] == 400 and not saved and "MadeUp" not in reply["content"]
    assert 'the address of your link \\"Router\\" holds a user name, a password or a token' in reply["content"]
    assert ask(dict(LINK, url="http://192.0.2.1/x?auth_token=MadeUp"))["status"] == 400 and not saved
    for fine in ("http://192.0.2.1/@x", "https://example.com/book?pass=weekend"):       # a ticket, not a password
        assert ask(dict(LINK, url=fine))["status"] == 200 and saved[-1]["customLinks"][0]["url"] == fine
    # One saved by an earlier version is let by: a tool that adds a camera saves everything.
    p.cfg_store = {"customLinks": [dict(LINK), "not a link"]}
    assert ask(LINK)["status"] == 200 and saved[-1]["customLinks"][0]["url"] == LINK["url"]


def test_one_saved_before_is_published_without_it_and_said_once(monkeypatch, tmp_path):
    said = []
    monkeypatch.setattr(plugin, "log", lambda m, level="INFO": said.append((level, m)))
    p = bare_plugin()
    p.api_url, p.api_key, p.cam_user, p.cam_pass = "http://192.0.2.9:8176", "k", "", ""
    p.control_pin, p.pin_required, p.favourites, p.main_cameras, p.cameras = "", [], [], [], []
    p.guest_token, p.lan_ip, p.pluginVersion, p.swap_out_host = "g", "192.0.2.9", "0", ""
    p.cfg_store = {"customLinks": [LINK, {"title": "Fine", "url": "https://example.com/a"}]}
    p._public_dashboards_dir = lambda: str(tmp_path)
    p.custom_links = p._stored_links(p.cfg_store)
    assert len(said) == 1 and said[0][0] == "WARNING" and "MadeUp" not in said[0][1]
    p._write_config_js()
    text = (tmp_path / "config.js").read_text(encoding="utf-8")
    assert "MadeUp" not in text and "http://192.0.2.1/x?page=2" in text and "https://example.com/a" in text
    assert p.custom_links[0]["url"] == LINK["url"], "Settings still shows it, to be put right there"
    assert p._stored_links({"customLinks": [{"title": "Fine", "url": "/local"}, {"title": "no address"}]}) and len(said) == 1


# ---- a camera's own address --------------------------------------------------

def test_a_stray_percent_sign_is_refused_before_go2rtc_meets_it():
    why = lambda u: dash_common.camera_rtsp_problem(u, "192.0.2.50")
    for bad in ("rtsp://192.0.2.50/a%zz", "rtsp://192.0.2.50/a%", "rtsp://192.0.2.50/a%2"):
        assert "has a %" in why(bad), bad
    for good in ("rtsp://192.0.2.50/a%20b", "rtsp://192.0.2.50/live?name=50%&c=1"):     # it works after a "?"
        assert why(good) is None, good


def test_the_stars_are_never_taken_for_the_password(monkeypatch):
    """A tool is shown the address with stars in it. Changed in another place
    and sent back, it was saved with the stars for a password."""
    import mcp_tools
    for bad in ("rtsp://192.0.2.50/user=admin_password=****_channel=1.sdp", "rtsp://192.0.2.50/admin:****/ch1"):
        assert "has stars where its password was hidden" in dash_common.camera_rtsp_problem(bad, "192.0.2.50")
    saved = []
    p = bare_plugin()
    cam = {"host": "192.0.2.50", "name": "Porch", "vendor": "other",
           "rtsp": "rtsp://192.0.2.50:554/user=admin_password=MadeUpPass_channel=1_stream=0.sdp"}
    p.cfg_store, p.cameras, p.main_cameras, p.swap_out_host = {"cameras": [dict(cam)]}, [dict(cam)], [], ""
    p.room_extras, p.control_pin, p.pin_required, p.favourites, p.custom_links = {}, "", [], [], []
    p._save_config_store = lambda c: saved.append(c) or c
    shown = mcp_tools._camera_public(cam)["rtsp"]
    with pytest.raises(mcp_tools.ToolError, match="stars where its password was hidden"):
        mcp_tools.tool_set_camera(p, {"host": "192.0.2.50", "rtsp": shown.replace("stream=0", "stream=1")})
    assert not saved


def test_the_tools_do_not_repeat_a_password_in_an_address_and_do_not_lose_it(monkeypatch):
    import mcp_tools
    real = "rtsp://192.0.2.50:554/user=admin_password=MadeUpPass_channel=1_stream=0.sdp"
    cam = {"host": "192.0.2.50", "name": "Porch", "vendor": "other", "rtsp": real}
    shown = mcp_tools._camera_public(cam)["rtsp"]
    assert shown == "rtsp://192.0.2.50:554/user=admin_password=****_channel=1_stream=0.sdp"
    kept = {}
    monkeypatch.setattr(mcp_tools, "_editable_config", lambda p: {"cameras": [dict(cam)]})
    monkeypatch.setattr(mcp_tools, "_apply", lambda p, cfg: kept.update(cfg) or {})
    # The address as it was shown, sent back with a new name: the real one stays.
    out = mcp_tools.tool_set_camera(None, {"host": "192.0.2.50", "name": "Door", "rtsp": shown})
    assert kept["cameras"][0]["rtsp"] == real and kept["cameras"][0]["name"] == "Door"
    assert "MadeUp" not in str(out)
    mcp_tools.tool_set_camera(None, {"host": "192.0.2.50", "rtsp": "rtsp://192.0.2.50/new"})
    assert kept["cameras"][0]["rtsp"] == "rtsp://192.0.2.50/new"


def test_the_log_tool_shows_no_login(monkeypatch, tmp_path):
    import mcp_tools
    f = tmp_path / "plugin.log"
    f.write_text("a line\ncannot open rtsp://admin:MadeUpPass@192.0.2.5/x\n", encoding="utf-8")
    monkeypatch.setattr(mcp_tools, "_log_path", lambda p: str(f))
    assert mcp_tools.tool_read_log(None, {})["lines"] == ["a line", "cannot open rtsp://192.0.2.5/x"]


# ---- the log -----------------------------------------------------------------

def test_the_history_test_names_the_database_without_its_password(monkeypatch):
    db = history_db.HistoryDB(backend="postgres", pg_config={
        "host": "127.0.0.1", "port": 5432, "user": "x", "password": "MadeUpPass",
        "database": "postgresql://MadeUpUser:MadeUpPass@192.0.2.7/indigo"})
    monkeypatch.setattr(db, "connect", lambda: MagicMock())
    assert db.check() == (True, "PostgreSQL history at 127.0.0.1:5432/postgresql://192.0.2.7/indigo")


@pytest.mark.parametrize("typed, given, password", [
    ("indigo_history", "indigo_history", "Configured"),
    ("postgresql://ann:MadeUpPass@192.0.2.7:5432/indigo?sslmode=require", "postgresql://ann@192.0.2.7:5432/indigo?sslmode=require", "MadeUpPass"),
    ("postgres://ann:MadeUp/P%40ss@192.0.2.7/indigo", "postgres://ann@192.0.2.7/indigo", "MadeUp/P@ss"),
    ("postgresql://ann@192.0.2.7/indigo?password=MadeUpPass&sslmode=require", "postgresql://ann@192.0.2.7/indigo?sslmode=require", "MadeUpPass"),
    ("postgresql://192.0.2.7/indigo", "postgresql://192.0.2.7/indigo", "Configured"),
    ("host=192.0.2.7 password='Made\\'Up Pass' dbname=indigo", "host=192.0.2.7 dbname=indigo", "Made'Up Pass"),
    ("password=MadeUpPass host=192.0.2.7", "host=192.0.2.7", "MadeUpPass"),
    ("host=192.0.2.7 password = Made\\\\Up\\ Pass", "host=192.0.2.7", "Made\\Up Pass"),
    ("host=192.0.2.7 password='' dbname=indigo", "host=192.0.2.7 dbname=indigo", "Configured"),
    # What psql reads today it still reads: an "@" or a ":" further on is not a login.
    ("postgresql://192.0.2.7:5432/indigo?application_name=a@b", "postgresql://192.0.2.7:5432/indigo?application_name=a@b", "Configured"),
    ("postgresql://ann@192.0.2.7:5432/indigo?application_name=a@b", "postgresql://ann@192.0.2.7:5432/indigo?application_name=a@b", "Configured"),
    ("postgresql://ann:MadeUp?Pass@192.0.2.7/indigo?application_name=a@b", "postgresql://ann@192.0.2.7/indigo?application_name=a@b", "MadeUp?Pass"),
    ("postgresql://[2001:db8::7]:5432/indigo", "postgresql://[2001:db8::7]:5432/indigo", "Configured"),
    ("postgresql:///indigo", "postgresql:///indigo", "Configured"),
])
def test_psql_is_never_started_with_a_password_on_its_command_line(typed, given, password, monkeypatch):
    """Any user of the Mac can read a command line, and psql quotes part of a
    password it has misread as a port."""
    seen = {}
    def run(cmd, **k):
        seen.update(cmd=cmd, env=k["env"])
        return types.SimpleNamespace(returncode=2, stdout="", stderr="cannot use postgresql://ann:MadeUpPass@192.0.2.7/x")
    monkeypatch.setattr(history_db.subprocess, "run", run)
    monkeypatch.setattr(history_db._Psql, "_binary", staticmethod(lambda: "psql"))
    with pytest.raises(history_db.HistoryUnavailable) as told:
        history_db._Psql({"database": typed, "password": "Configured"}).run("SELECT 1")
    assert seen["cmd"][seen["cmd"].index("-d") + 1] == given and "MadeUp" not in " ".join(seen["cmd"])
    assert seen["env"]["PGPASSWORD"] == password
    assert "MadeUp" not in str(told.value) and "192.0.2.7" in str(told.value)


def test_a_port_that_is_not_a_number_is_not_repeated(monkeypatch):
    p = bare_plugin()
    p.pluginPrefs = {"historyBackend": "postgres", "pgPort": "MadeUpPass"}
    monkeypatch.setattr(p, "_history_db_path", lambda: "", raising=False)
    assert p._history().pg_config["port"] == 5432
    assert "not a number" in p.logger.warning.call_args.args[0] and "MadeUp" not in str(p.logger.mock_calls)
    assert history_mixin                    # the module the warning is in


def test_a_setup_link_that_will_not_go_is_not_named_in_the_log(tmp_path, monkeypatch):
    p = bare_plugin()
    p._public_dashboards_dir = lambda: str(tmp_path)
    token = "MadeUpToken" * 4
    monkeypatch.setattr(type(p), "_SETUP_TOKEN_RE", __import__("re").compile("^MadeUp"))
    ask = lambda: json.loads(p.handleBurnSetupToken(types.SimpleNamespace(
        props={"request_body": json.dumps({"token": token})}))["content"])
    (tmp_path / f"setup-{token}.json").write_text("{}", encoding="utf-8")
    with monkeypatch.context() as m:
        m.setattr(os, "remove", lambda path: (_ for _ in ()).throw(PermissionError(13, "no", path)))
        assert ask() == {"ok": False, "removed": 0}
    said = str(p.logger.mock_calls)
    assert "could not be removed (PermissionError)" in said and "MadeUp" not in said
    assert ask() == {"ok": True, "removed": 1} and ask() == {"ok": True, "removed": 0}


def test_the_name_of_the_stills_folder_stays_out_of_the_log(tmp_path, monkeypatch):
    """The name is all that keeps a stranger from the pictures in it."""
    said = []
    monkeypatch.setattr(cameras_mixin, "log", lambda m, level="INFO": said.append((level, m)))
    p = bare_plugin()
    p._public_dashboards_dir = lambda: str(tmp_path)
    p._stills_token = lambda: "MadeUpNew"
    (tmp_path / "stills-MadeUpOld").mkdir(); (tmp_path / "cam-porch.jpg").write_bytes(b"x")
    def no(path, *a, **k):
        raise PermissionError(13, "Permission denied", str(path))
    for f in ("rmtree",):
        monkeypatch.setattr(cameras_mixin.shutil, f, no)
    with monkeypatch.context() as m:
        m.setattr(os, "remove", no); m.setattr(os, "makedirs", no)
        p._sweep_legacy_stills()
    assert sorted(m for _l, m in said) == ["[Cameras] could not create the stills folder: Permission denied",
                                           "[Cameras] could not remove an old stills folder: Permission denied",
                                           "[Cameras] could not remove the old still cam-porch.jpg: Permission denied"]


def test_no_message_about_a_still_quotes_the_error_itself():
    """Its text is the whole path, folder and all."""
    import re
    for f in ("cameras_mixin.py", "config_mixin.py"):
        for line in (Path(cameras_mixin.__file__).parent / f).read_text(encoding="utf-8").splitlines():
            if re.search(r"\{exc\}", line) and re.search(r"still {|write snapshot|stills folder", line):
                assert "folder name" in line, line.strip()       # that one is about saving the settings file


# ---- door codes ----------------------------------------------------------------

@pytest.mark.parametrize("line, shown", [
    ("Setting PIN 4471 (Ann) in slot 3 failed", "Setting PIN **** (Ann) in slot 3 failed"),
    ('could not run "Lock Ann Front Door Unlock Code (3) 4471"', 'could not run "Lock Ann Front Door Unlock Code (3) ****"'),
    ("Alarm disarmed by user 3 with code 4471", "Alarm disarmed by user 3 with code ****"),
    ("door code 44 71 refused", "door code **** refused"),
    ("cannot open rtsp://admin:MadeUpPass@192.0.2.5/x", "cannot open rtsp://192.0.2.5/x"),
    # And what a person needs in order to put a fault right stays.
    ("request failed with code 1006", "request failed with code 1006"),
    ("error code 10061 from 192.0.2.5:8080", "error code 10061 from 192.0.2.5:8080"),
    ("status code 503, exit code 139", "status code 503, exit code 139"),
    ("PIN for user 3 changed", "PIN for user 3 changed"),
    ("read error regs 30220-30223", "read error regs 30220-30223"),
    ("Front Door camera: websocket closed with code 1006", "Front Door camera: websocket closed with code 1006"),
    ("Garage Door: request failed with code 1006", "Garage Door: request failed with code 1006"),
    ("Smoke alarm: exited with code 137", "Smoke alarm: exited with code 137"),
    ("printer replied with code 1006", "printer replied with code 1006"),
    ("alarm code changed 2026-12-23", "alarm code changed 2026-12-23"),
    ("Lock codes read: 250 of 250", "Lock codes read: 250 of 250"),
    ("Entered code 4471 at the front door keypad", "Entered code **** at the front door keypad"),
])
def test_a_door_code_is_hidden_whoever_wrote_the_line(line, shown):
    assert plugin.Plugin._line_shown(line) == shown


def test_a_locks_own_line_is_searched_harder():
    f = plugin.Plugin._line_shown
    assert f("Node 44: slot 3 set to 4471", True) == "Node 44: slot 3 set to ****"
    assert f("tried 4-4-7-1 then 4 4 7 1", True) == "tried **** then ****"
    assert f("slot 3 set to 4471") == "slot 3 set to 4471"


def test_a_locks_error_shows_no_door_code_on_the_activity_or_the_alerts_page(monkeypatch, tmp_path):
    ind = sys.modules["indigo"]
    now = datetime.now().replace(microsecond=0)
    row = lambda src, msg, value=1: {"TimeStamp": now, "TypeStr": src, "Message": msg, "TypeVal": value}
    monkeypatch.setattr(ind.server, "getEventLogList", lambda **kw: [
        row("Hall Lock Manager Error", "Setting PIN 4471 (Ann) in slot 3 failed"),
        row("Heating Error", "no answer from 01:4471 in 4471 ms"),
        # Written by something with no "lock" in its name.
        row("Schedule Error", 'could not run "Ann Front Door Unlock Code (3) 4471"'),
        row("Trigger Error", "garage door PIN 4471 was refused, slot 3"),
        row("Garage Doors", "Main Door: Garage door is open, by PIN 4471", 8)], raising=False)
    p = bare_plugin()
    p._refuse_reflector = lambda action: None
    alerts, diary = p._activity_events()[:2]
    assert {a["src"]: a["message"] for a in alerts} == {
        "Hall Lock Manager": "Setting PIN **** (Ann) in slot 3 failed",
        "Heating": "no answer from 01:4471 in 4471 ms",
        "Schedule": 'could not run "Ann Front Door Unlock Code (3) ****"',
        "Trigger": "garage door PIN **** was refused, slot 3"}
    # The trigger's line says nothing of where the door is, so it is no row of
    # the Diary now (F-169). A garage door's own line is, and hides a code too.
    assert {d["src"]: d["msg"] for d in diary} == {
        "Hall Lock Manager": "Setting PIN **** (Ann) in slot 3 failed",
        "Garage Doors": "Main Door: Garage door is open, by PIN ****"}
    (tmp_path / "Python Scripts").mkdir()
    (tmp_path / "Python Scripts" / "log_error_watch_state.json").write_text(json.dumps({"feed": {"rows": [
        {"source": "Hall Lock Manager Error", "message": "Setting PIN 4471 failed"},
        {"source": "Heating", "message": "no answer in 4471 ms"}]}}), encoding="utf-8")
    monkeypatch.setattr(ind.server, "getInstallFolderPath", lambda: str(tmp_path / "Indigo"))
    feed = json.loads(p.handleLogErrors(types.SimpleNamespace(props={}))["content"])["feed"]["rows"]
    assert [r["message"] for r in feed] == ["Setting PIN **** failed", "no answer in 4471 ms"]


# ---- a device's own settings ------------------------------------------------------

class _IndigoDict:
    """As Indigo's own Dict: keys and items like a dictionary, but not one, and
    its text is an address in memory."""
    def __init__(self, **k):
        self._k = k

    def items(self):
        return self._k.items()

    def __str__(self):
        return "<indigo.Dict object at 0x1>"


List = type("List", (), {"__init__": lambda self, *v: setattr(self, "v", v), "__iter__": lambda self: iter(self.v)})


def test_the_meter_page_hides_a_secret_however_deep_and_shows_the_rest():
    out = plugin.Plugin._mains_redact({
        "loginInfo": _IndigoDict(password="MadeUpPass", port=80),
        "servers": List(_IndigoDict(token="MadeUpTok", url="mqtt://a:MadeUpPass@192.0.2.8")),
        "mqttPass": "MadeUpPass", "streamUrl": "rtsp://a:MadeUpPass@192.0.2.5/x",
        "zwClassCmdMap": _IndigoDict(**{"37": 1}), "interval": 30})
    assert "MadeUp" not in str(out) and "0x1" not in str(out)
    assert out == {"interval": 30, "loginInfo": '{"password": "(hidden)", "port": 80}', "mqttPass": "(hidden)",
                   "servers": '[{"token": "(hidden)", "url": "mqtt://192.0.2.8"}]',
                   "streamUrl": "rtsp://192.0.2.5/x", "zwClassCmdMap": '{"37": 1}'}
    json.dumps(out)


def test_a_variable_that_holds_a_secret_is_not_read_out_on_the_automation_page():
    import automation_lists
    coll = type("C", (list,), {"folders": []})
    var = lambda i, name, value: types.SimpleNamespace(id=i, name=name, folderId=0, value=value)
    ind = types.SimpleNamespace(devices=coll(), schedules=coll(), triggers=coll(), variables=coll([
        var(1, "Front_Door_PIN", "4471"), var(2, "mqtt_password", "MadeUpPass"), var(3, "error_code", "4471"), var(4, "empty_pin", "")]))
    shown = {v["name"]: v["value"] for v in automation_lists.build_lists(ind)["variables"]}
    assert shown == {"Front_Door_PIN": "not shown here", "mqtt_password": "not shown here", "error_code": "4471", "empty_pin": ""}


def test_nor_does_a_reading_or_the_devices_address():
    rows = plugin.Plugin._mains_states({"feed": "rtsp://a:MadeUpPass@192.0.2.5/x",
                                        "feed.ui": "rtsp://a:MadeUpPass@192.0.2.5/x", "pin": "4471"})
    assert rows == [{"name": "feed", "value": "rtsp://192.0.2.5/x", "display": "rtsp://192.0.2.5/x"},
                    {"name": "pin", "value": "(hidden)", "display": None}]
    dev = types.SimpleNamespace(id=1, name="Meter", pluginId="", folderId=0, address="http://a:MadeUpPass@192.0.2.5",
                                description="at http://a:MadeUpPass@192.0.2.5", lastChanged=None, lastSuccessfulComm=None)
    who = bare_plugin()._mains_identity(dev)
    assert (who["address"], who["description"]) == ("http://192.0.2.5", "at http://192.0.2.5")
