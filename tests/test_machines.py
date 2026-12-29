#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_machines.py
# Description: The computers' half of the Devices page (3.120.0). What a helper
#              may say, and that its key opens nothing else; what is taken from
#              Tailscale's answer, and that no address or account leaves; the
#              setting; a look that fails is not a machine that is down; and
#              the helper itself, run here by sh with a made-up curl.
# Author:      CliveS & Claude Opus 5.6
# Date:        29-12-2026
# Version:     1.0

import http.client
import json
import os
import subprocess
import sys
import threading
import time
from urllib.parse import urlencode

import pytest

from conftest import SP, answered, bare_plugin, load_plugin_module

load_plugin_module()
sys.path.insert(0, SP)
import machines_mixin as M  # noqa: E402

GOOD = {"id": "Study-Laptop", "name": "Study <b>Laptop</b>", "model": "Mac14,3", "os": "27.0", "cpu": "12.34",
        "mem_total": "17179869184", "mem_used": "8589934592", "pressure": "1", "disk_total": "500000000000",
        "disk_free": "100000000000", "boot": "1790000000", "battery": "81", "power": "battery"}
STATUS = {"BackendState": "Running",
          "Self": {"DNSName": "house.tail-example.ts.net.", "HostName": "house", "OS": "macOS", "Online": True,
                   "TailscaleIPs": ["100.64.0.1"], "KeyExpiry": "2027-06-01T00:00:00Z", "UserID": 7},
          "Peer": {"a": {"DNSName": "study-laptop.tail-example.ts.net.", "HostName": "Study", "OS": "macOS", "Online": False,
                         "LastSeen": "2026-12-28T23:40:00.1Z", "TailscaleIPs": ["100.64.0.2"], "CurAddr": ""},
                   "b": {"DNSName": "phone.tail-example.ts.net.", "HostName": "localhost", "OS": "iOS", "Online": True, "Active": True,
                         "CurAddr": "", "Relay": "lhr", "LastSeen": "0001-01-01T00:00:00Z"},
                   "c": "not a machine"}}


@pytest.fixture
def plugin(tmp_path):
    p = bare_plugin()
    p.cfg_store = {}
    p.cameras, p._cam_state = [], {}
    p._guest_token_path = lambda: str(tmp_path / "guest_token.txt")
    p._mac_vitals = lambda: {"disk": {}}
    p._tailscale_now = lambda: {"state": "ok", "machines": M.tail_machines(STATUS), "address": M.tail_address(STATUS)}
    p._cpu_now = lambda: 9.0
    p._start_offpath_workers()
    yield p
    p._stop_offpath_workers()


def reply(p, body=None):
    class Action:
        props = {"incoming_request_method": "POST", "body_params": {}, "request_body": json.dumps(body or {}), "headers": {}}
    return p.handleMachines(Action())


# -- a report ----------------------------------------------------------------
def test_a_report_is_kept_as_numbers_and_short_names():
    r = M.clean_report(GOOD)
    assert r["id"] == "study-laptop" and r["cpu"] == 12.3 and r["battery"] == 81
    assert r["name"] == "Study <b>Laptop</b>"          # the page escapes what it draws


@pytest.mark.parametrize("change", [{"cpu": ""}, {"cpu": "nan"}, {"cpu": "-1"}, {"cpu": "101"}, {"cpu": "inf"}, {"cpu": "lots"}])
def test_an_absurd_number_is_left_out_and_never_nought(change):
    assert "cpu" not in M.clean_report({**GOOD, **change})


def test_more_free_than_there_is_and_unknown_names_are_dropped():
    r = M.clean_report({**GOOD, "disk_free": "9e14", "mem_total": "", "shell": "rm"})
    assert "disk_free" not in r and "mem_used" not in r and "shell" not in r


@pytest.mark.parametrize("ident", ["", "../x", "a b", "x" * 64, "-x", "é"])
def test_a_name_that_cannot_be_one_is_no_report(ident):
    assert M.clean_report({**GOOD, "id": ident}) is None


def test_control_characters_and_length():
    r = M.clean_report({**GOOD, "name": "a\nb\x00" + "c" * 200})
    assert r["name"].startswith("abccc") and len(r["name"]) == 60


def test_the_store_forgets_the_oldest(plugin, monkeypatch):
    monkeypatch.setattr(M, "REPORTS_MAX", 2)
    clock = [1000.0]
    monkeypatch.setattr(M.time, "time", lambda: clock[0])
    for ident in ("one", "two", "three"):
        clock[0] += 60
        assert plugin._take_machine_report(urlencode({**GOOD, "id": ident}).encode())
    store = plugin._machine_store()
    assert set(store["reports"]) == {"two", "three"} == set(store["trends"])
    assert not plugin._take_machine_report(b"\xff\xfe=1") and not plugin._take_machine_report(b"")


def test_the_small_chart_has_one_point_a_minute(plugin, monkeypatch):
    clock = [1000.0]
    monkeypatch.setattr(M.time, "time", lambda: clock[0])
    for _ in range(4):
        plugin._take_machine_report(urlencode(GOOD).encode())
        clock[0] += 20
    line = plugin._machine_store()["trends"]["study-laptop"]
    assert [p[0] for p in line] == [1000, 1060] and line[0][1:] == (12.3, 50.0)


# -- Tailscale ---------------------------------------------------------------
def test_machines_carry_no_address_and_no_account():
    got = M.tail_machines(STATUS)
    assert [m["id"] for m in got] == ["house", "study-laptop", "phone"] and [m["self"] for m in got] == [True, False, False]
    assert got[1]["seen"] and got[2]["seen"] is None and got[2]["way"] == "relay" and got[1]["way"] == ""
    said = json.dumps(got)
    assert "100.64" not in said and "ts.net" not in said and "UserID" not in said


def test_the_program_is_told_it_is_a_command(monkeypatch):
    seen = {}
    monkeypatch.setattr(M, "TAILSCALE_PLACES", (sys.executable,))

    def run(args, **kw):
        seen.update(kw, args=args)
        return subprocess.CompletedProcess(args, 0, stdout=json.dumps(STATUS).encode())
    monkeypatch.setattr(M.subprocess, "run", run)
    assert M.MachinesMixin._tailscale_now()["state"] == "ok"
    assert seen["env"]["TAILSCALE_BE_CLI"] == "1" and seen["timeout"] <= 10 and seen["args"][1:] == ["status", "--json"]


@pytest.mark.parametrize("out,state", [(b"The Tailscale GUI is running", "failed"), (b"[]", "failed"), (b'{"BackendState":"Stopped"}', "off")])
def test_an_answer_that_is_no_answer(monkeypatch, out, state):
    monkeypatch.setattr(M, "TAILSCALE_PLACES", (sys.executable,))
    monkeypatch.setattr(M.subprocess, "run", lambda a, **k: subprocess.CompletedProcess(a, 0, stdout=out))
    assert M.MachinesMixin._tailscale_now() == {"state": state, "machines": []}


def test_a_mac_without_tailscale_is_no_fault(monkeypatch):
    monkeypatch.setattr(M, "TAILSCALE_PLACES", ("/nowhere/tailscale",))
    assert M.MachinesMixin._tailscale_now()["state"] == "none"


def test_one_failed_look_keeps_the_machines_and_claims_nothing(plugin):
    assert plugin._tailscale_or_last()["machines"][0]["online"] is True
    plugin._tailscale_now = lambda: {"state": "failed", "machines": []}
    again = plugin._tailscale_or_last()
    assert len(again["machines"]) == 3 and {m["online"] for m in again["machines"]} == {None}


# -- the setting -------------------------------------------------------------
def test_a_setting_that_is_right_comes_back_whole():
    said = {"hide": ["Old phone"], "machines": {"nas": {"name": "The NAS", "kind": "nas", "plug": 5, "check": "nas.local:445", "report": "nas-1"}},
            "things": [{"name": "Speakers", "group": "media", "kind": "speaker", "devices": [1, 2], "page": "plugs.html"}]}
    assert M.clean_devices_page(said) == (said, "")
    assert M.clean_devices_page(None) == (None, "") == M.clean_devices_page({})


@pytest.mark.parametrize("bad", [
    [], {"machines": [1]}, {"machines": {"../x": {}}}, {"machines": {"nas": {"check": "nas"}}}, {"machines": {"nas": {"check": "nas:0"}}},
    {"machines": {"nas": {"check": "http://nas:80"}}}, {"machines": {"nas": {"plug": True}}}, {"machines": {"nas": {"kind": "ship"}}},
    {"machines": {"nas": {"report": "../x"}}}, {"machines": {"nas": 1}}, {"things": [{"name": "x", "group": "cars"}]}, {"things": [{"group": "media"}]},
    {"things": [{"name": "x", "group": "media", "devices": ["1"]}]}, {"things": [{"name": "x", "group": "media", "page": "javascript:alert(1)"}]},
    {"things": [{"name": "x", "group": "media", "page": "//evil.example/a.html"}]}, {"hide": ["x"] * 41}])
def test_a_setting_that_is_wrong_is_refused_with_a_reason(bad):
    kept, why = M.clean_devices_page(bad)
    assert kept is None and why.startswith("devicesPage")


def test_a_store_edited_wrong_by_hand_does_not_stop_the_page(plugin):
    plugin.cfg_store = {"devicesPage": {"machines": {"nas": {"kind": "ship"}}}}
    assert plugin._devices_page_setting() == {}


# -- the message -------------------------------------------------------------
def test_the_answer_holds_everything_but_the_address_that_is_asked(plugin):
    plugin.cfg_store = {"devicesPage": {"machines": {"nas": {"check": "nas.local:445"}}}}
    plugin._answers = lambda where: where == "nas.local:445"
    plugin._take_machine_report(urlencode(GOOD).encode())
    got = answered(lambda: reply(plugin))
    body = json.loads(got["content"])
    assert got["status"] == 200 and body["ok"] and body["checks"] == {"nas": True}
    assert body["reports"]["study-laptop"]["battery"] == 81 and body["mac"]["cpu"] == 9.0
    assert body["setting"]["machines"] == {"nas": {}} and "nas.local" not in json.dumps(body)


@pytest.mark.parametrize("block", [False, True])
@pytest.mark.parametrize("body", [{}, {"helper": True}])
def test_nothing_is_said_over_the_reflector_whatever_the_setting(plugin, block, body):
    from test_trips import REFLECTOR, Action
    plugin.pluginPrefs, plugin.lan_ip, plugin.api_url = {"reflectorBlock": block}, "192.168.1.10", ""
    got = plugin.handleMachines(Action(body, REFLECTOR))
    said = json.loads(got["content"])
    assert got["status"] == 403 and said["reason"] == "reflector_blocked" and "line" not in said and "tail" not in said
    assert said["error"].startswith("The computers are not sent over the Indigo reflector.")


def test_a_check_that_has_not_finished_has_not_answered(plugin, monkeypatch):
    """A .local name that nobody has takes ten seconds to be looked up."""
    monkeypatch.setattr(M, "CHECK_TIMEOUT_S", -0.45)
    plugin.cfg_store = {"devicesPage": {"machines": {"nas": {"check": "nas.local:445"}}}}
    plugin._answers = lambda where: time.sleep(1) or True
    assert plugin._machines_payload()["checks"] == {"nas": False}


def test_machines_for_hire_and_other_peoples_are_left_out():
    hire = {"DNSName": "se-1.x.", "Location": {"Country": "Sweden"}, "ExitNodeOption": True}
    got = M.tail_machines({"Self": {"DNSName": "house.x."}, "Peer": {"a": hire, "b": {"DNSName": "theirs.y.", "ShareeNode": True},
                                                                       "c": {"DNSName": "own-exit.x.", "ExitNodeOption": True}}})
    assert [m["id"] for m in got] == ["house", "own-exit"]


def test_the_address_over_tailscale_is_one_that_the_port_takes(plugin):
    full = {"Self": {"DNSName": "House.tail-example.ts.net.".upper(), "TailscaleIPs": ["100.64.0.1"]}}
    assert M.tail_address(full) == "house.tail-example.ts.net"
    assert M.tail_address({"Self": {"DNSName": "indigo.my.lan.", "TailscaleIPs": ["fd7a::1", "100.64.0.1"]}}) == "100.64.0.1"
    assert M.tail_address({}) == ""
    plugin.api_url = ""
    assert plugin._proxy_host_allowed(M.tail_address(full) + ":8177")


def test_reports_last_over_a_restart_and_one_taken_off_is_forgotten(plugin, tmp_path):
    assert plugin._take_machine_report(urlencode(GOOD).encode())
    kept = tmp_path / "machine_reports.json"
    assert kept.stat().st_mode & 0o777 == 0o600
    del plugin._machines
    assert plugin._machine_store()["reports"]["study-laptop"]["battery"] == 81
    assert plugin._take_machine_report(b"id=study-laptop&gone=1")
    assert plugin._machine_store()["reports"] == {}
    del plugin._machines
    assert plugin._machine_store()["reports"] == {}


@pytest.mark.parametrize("text", ["", "{", "{}", "[1]", '[{"id": "a"}]', '[{"id": "a", "at": 5}]', '[{"id": "../a", "at": 99999999999}]'])
def test_kept_reports_that_are_spoilt_or_old_are_none(plugin, tmp_path, text):
    (tmp_path / "machine_reports.json").write_text(text)
    assert plugin._machine_store()["reports"] == {}


def test_a_stop_keeps_the_last_word_and_the_next_start_says_when_it_was(plugin, monkeypatch):
    clock = [time.time() - 400]
    monkeypatch.setattr(M.time, "time", lambda: clock[0])
    for _ in range(5):
        plugin._take_machine_report(urlencode(GOOD).encode())
        clock[0] += 60
    plugin._keep_reports_at_stop()
    last = plugin._machines["reports"]["study-laptop"]["at"]
    del plugin._machines
    assert plugin._machine_store()["reports"]["study-laptop"]["at"] == last and plugin._machine_store()["since"] == int(clock[0])


def test_a_renamed_mac_leaves_no_second_card(plugin):
    def say(ident, mark):
        plugin._take_machine_report(urlencode({**GOOD, "id": ident, "mark": mark}).encode())
    for ident, mark in (("mini", "A-1"), ("other", "B-2"), ("mini-2", "A-1"), ("old-helper", "")):
        say(ident, mark)
    # A new Mac set up from an old one has its mark: while both talk, both stay.
    assert len(plugin._machine_store()["reports"]) == 4
    plugin._machine_store()["reports"]["mini"]["at"] -= 301
    say("mini-2", "A-1")
    assert set(plugin._machine_store()["reports"]) == {"other", "mini-2", "old-helper"}
    assert "mark" not in json.loads(answered(lambda: reply(plugin))["content"])["reports"]["mini-2"]


def test_the_machines_are_known_after_a_restart_with_tailscale_stopped(plugin, tmp_path):
    plugin._tailscale_or_last()
    kept = tmp_path / "machine_tail.json"
    assert kept.stat().st_mode & 0o777 == 0o600 and "ts.net" not in kept.read_text()
    del plugin._tail_last
    plugin._tailscale_now = lambda: {"state": "off", "machines": []}
    got = plugin._tailscale_or_last()
    assert got["state"] == "off" and len(got["machines"]) > 1 and all(m["online"] is None for m in got["machines"])
    del plugin._tail_last
    os.utime(kept, (1, 1))
    assert plugin._tailscale_or_last()["machines"] == []          # given up long ago
    del plugin._tail_last
    kept.write_text('[1, {"id": 5}, {"id": "a"}]')
    assert plugin._tailscale_or_last()["machines"] == []


def test_reports_are_written_down_now_and_then(plugin, monkeypatch):
    clock, wrote = [time.time()], []
    monkeypatch.setattr(M.time, "time", lambda: clock[0])
    real = plugin._keep_reports
    plugin._keep_reports = lambda store: wrote.append(1) or real(store)
    for _ in range(12):
        plugin._take_machine_report(urlencode(GOOD).encode())
        clock[0] += 60
    assert len(wrote) == 2


def test_the_line_tries_tailscale_and_then_home(served, plugin):
    plugin._tail_address = "house.tail-example.ts.net"
    line = json.loads(reply(plugin, {"helper": True})["content"])["line"]
    assert line.startswith("for u in http://house.tail-example.ts.net:") and " http://127.0.0.1:" in line and line.endswith("; done | sh")
    assert subprocess.run(["/bin/sh", "-n"], input=line, text=True).returncode == 0


def test_a_check_is_tried_twice_and_says_only_yes_or_no(monkeypatch):
    tries = []

    class Line:
        def __enter__(self): return self
        def __exit__(self, *a): return False

    def connect(where, timeout):
        tries.append(where)
        if len(tries) < 2:
            raise OSError("lost")
        return Line()
    monkeypatch.setattr(M.socket, "create_connection", connect)
    assert M.MachinesMixin._answers("nas.local:445") is True and tries == [("nas.local", 445)] * 2
    monkeypatch.setattr(M.socket, "create_connection", lambda *a, **k: (_ for _ in ()).throw(OSError()))
    assert M.MachinesMixin._answers("nas.local:445") is False


def test_cameras_are_named_and_never_addressed():
    got = M.camera_rows([{"host": "192.168.1.9", "name": "Drive"}, {"host": "x"}, "bad"],
                        {"192.168.1.9": {"state": "ok", "lastOkTs": 5.7}})
    assert got == [{"name": "Drive", "state": "ok", "at": 5}]


# -- the key -----------------------------------------------------------------
def test_the_key_is_kept_private_and_lasts(plugin, tmp_path):
    key = plugin._machine_key()
    kept = tmp_path / "machine_key.txt"
    assert len(key) >= 32 and kept.read_text() == key and kept.stat().st_mode & 0o777 == 0o600
    del plugin._machine_key_known
    assert plugin._machine_key() == key
    assert plugin._machine_key_ok(key) and not plugin._machine_key_ok("") and not plugin._machine_key_ok(None) and not plugin._machine_key_ok("é")


def test_a_key_that_cannot_be_kept_opens_nothing(plugin):
    plugin._guest_token_path = lambda: "/nowhere/at/all/guest_token.txt"
    assert plugin._machine_key() == "" and not plugin._machine_key_ok("")


# -- the routes --------------------------------------------------------------
@pytest.fixture
def served(plugin, monkeypatch):
    import cameras_mixin
    monkeypatch.setattr(cameras_mixin, "PROXY_PORT", 0)
    plugin.api_key, plugin.bootstrap_key_seed = "the-indigo-key", True
    plugin.lan_ip, plugin.api_url = "127.0.0.1", ""
    plugin._start_mjpeg_proxy() if hasattr(plugin, "_start_mjpeg_proxy") else plugin._start_proxy()
    port = plugin._proxy_server.server_address[1]

    def ask(method, path, body=None, **headers):
        c = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
        c.request(method, path, body, {k.replace("_", "-"): v for k, v in headers.items()})
        r = c.getresponse()
        return r.status, r.read().decode("utf-8", "replace")
    yield ask
    plugin._proxy_server.shutdown()
    plugin._proxy_server.server_close()


def test_a_report_needs_the_helpers_key_and_no_web_page(served, plugin):
    body, key = urlencode(GOOD), plugin._machine_key()
    assert served("POST", "/machine/report", body)[0] == 403
    assert served("POST", "/machine/report", body, X_Machine_Key="the-indigo-key")[0] == 403
    assert served("POST", "/machine/report", body, X_Machine_Key=key, Origin="http://127.0.0.1")[0] == 403
    assert plugin._machine_store()["reports"] == {}
    assert served("POST", "/machine/report", body, X_Machine_Key=key)[0] == 204
    assert plugin._machine_store()["reports"]["study-laptop"]["cpu"] == 12.3
    assert served("POST", "/machine/report", "x" * 5000, X_Machine_Key=key)[0] == 400
    assert served("POST", "/machine/report", "a=1", X_Machine_Key=key)[0] == 400


def test_a_stranger_is_refused_even_with_the_key(served, plugin):
    plugin._client_trusted = lambda ip: False
    assert served("GET", "/machine/helper", X_Machine_Key=plugin._machine_key())[0] == 403


def test_the_helper_is_handed_out_for_the_key_and_holds_no_other(served, plugin):
    assert served("GET", "/machine/helper")[0] == 403
    status, script = served("GET", "/machine/helper", X_Machine_Key=plugin._machine_key())
    assert status == 200 and script.startswith("#!/bin/sh") and plugin._machine_key() in script
    assert "http://house.tail-example.ts.net:" in script                 # over Tailscale as well
    assert "the-indigo-key" not in script and "@KEY@" not in script and "@URLS@" not in script


# -- the helper itself -------------------------------------------------------
@pytest.mark.skipif(sys.platform != "darwin", reason="the helper is for a Mac")
def test_the_helper_runs_and_what_it_says_is_a_report(tmp_path):
    """The whole script, with curl and launchctl made up, in a scratch home."""
    home, tools = tmp_path / "home", tmp_path / "bin"
    home.mkdir(), tools.mkdir()
    (tools / "curl").write_text('#!/bin/sh\ncat > "$OUT/header"\nfor a in "$@"; do printf "%s\\n" "$a"; done > "$OUT/args"\n')
    (tools / "launchctl").write_text('#!/bin/sh\necho "$@" >> "$OUT/launchctl"\n')
    for f in tools.iterdir():
        f.chmod(0o755)
    script = M.helper_script("k'e y", ["http://one:1", "http://two:2"])
    # The reporter sets its own PATH: here the made-up programs come first.
    script = script.replace("PATH=/usr/bin:", f"PATH={tools}:/usr/bin:")
    env = {"HOME": str(home), "OUT": str(tmp_path), "PATH": f"{tools}:/usr/bin:/bin:/usr/sbin:/sbin"}
    done = subprocess.run(["/bin/sh"], input=script, capture_output=True, text=True, env=env, timeout=30)
    assert done.returncode == 0 and "first report has reached" in done.stdout, done.stdout + done.stderr
    assert (tmp_path / "header").read_text() == "X-Machine-Key: k'e y\n"
    args = (tmp_path / "args").read_text().splitlines()
    assert "k'e y" not in "\n".join(args)                     # the key is on no command line
    said = M.clean_report(dict(a.split("=", 1) for a in args if "=" in a))
    assert said and {"cpu", "mem_total", "mem_used", "disk_total", "disk_free", "boot", "os", "model"} <= set(said), said
    assert abs(said["boot"] - time.time()) < 400 * 86400 and args[-1] == "http://one:1/machine/report"
    folder = home / "Library/Application Support/Dashboards Helper"
    assert (folder / "settings").stat().st_mode & 0o077 == 0
    job = home / "Library/LaunchAgents/com.clives.dashboards-helper.plist"
    assert subprocess.run(["/usr/bin/plutil", "-lint", str(job)], capture_output=True).returncode == 0
    mark = said["mark"]
    (folder / "settings").write_text(f"KEY='broken\nMARK={mark}\n")
    again = subprocess.run(["/bin/sh"], input=script, capture_output=True, text=True, env=env, timeout=30)
    assert again.returncode == 0 and f"mark={mark}" in (tmp_path / "args").read_text().splitlines()
    gone = subprocess.run(["/bin/sh", str(folder / "report.sh"), "remove"], capture_output=True, text=True, env=env, timeout=30)
    assert gone.returncode == 0 and not folder.exists() and not job.exists()
    assert "gone=1" in (tmp_path / "args").read_text()


@pytest.mark.skipif(sys.platform != "darwin", reason="the helper is for a Mac")
def test_a_script_that_was_cut_off_does_nothing_and_no_login_is_told(tmp_path):
    whole = M.helper_script("k", ["http://one:1"])
    tools = tmp_path / "bin"
    tools.mkdir()
    (tools / "curl").write_text("#!/bin/sh\nexit 0\n")
    (tools / "launchctl").write_text("#!/bin/sh\nexit 5\n")
    [f.chmod(0o755) for f in tools.iterdir()]
    for cut in range(900, len(whole) - 2, 700):
        home = tmp_path / f"h{cut}"
        home.mkdir()
        subprocess.run(["/bin/sh"], input=whole[:cut], capture_output=True, text=True, env={"HOME": str(home), "PATH": f"{tools}:/usr/bin:/bin"}, timeout=30)
        assert list(home.iterdir()) == [], cut
    home = tmp_path / "home"
    home.mkdir()
    done = subprocess.run(["/bin/sh"], input=whole.replace("PATH=/usr/bin:", f"PATH={tools}:/usr/bin:"), capture_output=True, text=True,
                          env={"HOME": str(home), "PATH": f"{tools}:/usr/bin:/bin:/usr/sbin:/sbin"}, timeout=30)
    assert done.returncode == 0 and "starts at the next login" in done.stdout and "Done." not in done.stdout and "at home only" in done.stdout


def test_the_helper_is_sound_shell():
    done = subprocess.run(["/bin/sh", "-n"], input=M.helper_script("k", ["http://a:1"]), capture_output=True, text=True)
    assert done.returncode == 0, done.stderr


def test_two_reporting_first_share_one_store(plugin):
    seen = []
    threads = [threading.Thread(target=lambda: seen.append(id(plugin._machine_store()))) for _ in range(8)]
    [t.start() for t in threads], [t.join() for t in threads]
    assert len(set(seen)) == 1


def test_this_mac_is_sampled_once_a_minute(plugin):
    plugin._sample_this_mac()
    plugin._sample_this_mac()
    for _ in range(100):
        if plugin._machine_store()["trends"].get(""):
            break
        time.sleep(0.02)
    assert len(plugin._machine_store()["trends"][""]) == 1


def test_the_action_is_there():
    with open(os.path.join(SP, "Actions.xml"), encoding="utf-8") as f:
        assert "<CallbackMethod>handleMachines</CallbackMethod>" in f.read()
