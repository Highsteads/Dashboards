#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_secrets_file_slip.py
# Description: IndigoSecrets.py is typed by hand, and it holds passwords. A
#              value with no quotes round it, or a quote left open, is a fault
#              Python reports by printing the line. Before 3.109.1 that report
#              was not caught at the start, so the plugin did not start and the
#              password went into the event log, and Regenerate Config logged
#              it too. Every file here is made up, in a folder of its own, and
#              every value in one has "MadeUp" in it: that word must reach
#              nothing the plugin says. A start on such a file must also lose
#              nothing: the old settings still to be imported, the login in
#              use, an alert that fell due meanwhile.
# Author:      CliveS & Claude Opus 5.6
# Date:        01-01-2027
# Version:     1.1
import ast
import importlib.machinery
import json
import os
import re
import subprocess
import sys
import textwrap
import types
from pathlib import Path
from unittest.mock import MagicMock

import pytest
from conftest import SP, alert_plugin, bare_plugin, load_plugin_module

SERVER = Path(SP).resolve()
# pytest keeps such warnings and prints them at the end, line and all.
pytestmark = pytest.mark.filterwarnings("ignore::SyntaxWarning")

GOOD = 'INDIGO_API_KEY = "MadeUpKey1"\nDAHUA_USER = "MadeUpUser"\nDAHUA_PASS = "MadeUpPass1"\n'

# What was typed on the last line, the kind of fault it is, and its line.
SLIPS = {
    "no quotes":           ('DAHUA_PASS = MadeUpPass99\n', "NameError", 3),
    "no quotes, a dot":    ('DAHUA_PASS = MadeUp.Pass99\n', "NameError", 3),
    "a quote left open":   ('DAHUA_PASS = "MadeUpPass99\n', "SyntaxError", 3),
    "a quote in it":       ('DAHUA_PASS = "MadeUp"Pass99"\n', "SyntaxError", 3),
    "two words":           ('DAHUA_PASS = MadeUp Pass99\n', "SyntaxError", 3),
    "a curly quote":       ('DAHUA_PASS = \u201cMadeUpPass99\u201d\n', "SyntaxError", 3),
    "a wrong indent":      ('  DAHUA_PASS = "MadeUpPass99"\n', "IndentationError", 3),
    "a bracket left open": ('CAMERA_LOGINS = {"192.0.2.5": ("MadeUpUser", "MadeUpPass99")\n', "SyntaxError", 3),
    "a key looked up":     ('DAHUA_PASS = {"a": 1}["MadeUpPass99"]\n', "KeyError", 3),
    "a word as a number":  ('PORT = int("MadeUpPass99")\n', "ValueError", 3),
    "a file it wants":     ('from MadeUpPass99 import thing\n', "ModuleNotFoundError", 3),
    "an exit":             ('exit("MadeUpPass99")\n', "SystemExit", 3),
    "a comma left out":    ('CAMERA_LOGINS = [("MadeUpUser", "MadeUpPass99") ("MadeUpUser", "MadeUpPass98")]\n', "TypeError", 3),
    "a fault of its own":  ('raise type("MadeUpPass99", (Exception,), {})\n', "an error", 3),
}


@pytest.fixture
def secrets_file(tmp_path, monkeypatch):
    """Write a made-up IndigoSecrets.py and have it be the one found. Every
    folder that holds one is taken off the path first, so nothing here can ever
    read a real file."""
    load_plugin_module()
    import dash_secrets
    monkeypatch.setattr(sys, "path", [str(tmp_path)] + [
        p for p in sys.path if not os.path.exists(os.path.join(p or ".", "IndigoSecrets.py"))])
    monkeypatch.setattr(sys, "dont_write_bytecode", True)   # two writes in one second are two files
    monkeypatch.setitem(dash_secrets._last, "problem", "")
    monkeypatch.delitem(sys.modules, "IndigoSecrets", raising=False)

    def write(text):
        (tmp_path / "IndigoSecrets.py").write_text(text, encoding="utf-8")
        return dash_secrets
    yield write
    # monkeypatch puts back what stood there; what a test loaded must not outlive it
    sys.modules.pop("IndigoSecrets", None)


def _slip(name):
    last, kind, line = SLIPS[name]
    return 'INDIGO_API_KEY = "MadeUpKey1"\nDAHUA_USER = "MadeUpUser"\n' + last, kind, line


@pytest.mark.parametrize("name", SLIPS)
def test_a_slip_is_told_by_its_kind_and_line_and_never_by_its_text(name, secrets_file, capfd):
    text, kind, line = _slip(name)
    mod, problem = secrets_file(text).load()
    assert mod is None
    assert problem.startswith(f"IndigoSecrets.py cannot be read: {kind} at line {line}."), problem
    said = capfd.readouterr()
    for what in (problem, said.out, said.err):
        assert "MadeUp" not in what


@pytest.fixture
def words_kept_back(monkeypatch):
    """A server that keeps the file's words out of every error, as it may: what
    the plugin gets is a new error of the same kind, raised outside the file, so
    the line is no longer in its traceback. It is on the error, as `lineno`."""
    loader = importlib.machinery.SourceFileLoader
    plain = loader.exec_module

    def exec_module(self, module):
        safe = None
        try:
            return plain(self, module)
        except Exception as exc:
            if os.path.basename(self.path) != "IndigoSecrets.py":
                raise
            line, step = getattr(exc, "lineno", None), exc.__traceback__
            while step is not None:
                if step.tb_frame.f_code.co_filename == self.path:
                    line = step.tb_lineno
                step = step.tb_next
            safe = type(exc)(f"IndigoSecrets.py could not be read: {type(exc).__name__}")
            if isinstance(exc, SyntaxError):
                safe.filename = self.path
            safe.lineno = line
        raise safe
    monkeypatch.setattr(loader, "exec_module", exec_module)


@pytest.mark.parametrize("name", SLIPS)
def test_the_line_is_told_when_the_server_has_taken_the_words_out(name, words_kept_back, secrets_file, capfd):
    text, kind, line = _slip(name)
    mod, problem = secrets_file(text).load()
    assert mod is None
    assert problem.startswith(f"IndigoSecrets.py cannot be read: {kind} at line {line}."), problem
    assert ("no quotes round it" in problem) == (kind == "NameError")
    said = capfd.readouterr()
    assert "MadeUp" not in problem + said.out + said.err


def test_only_an_error_about_this_file_is_laid_at_its_door(secrets_file):
    """Other errors have a `lineno` as well, and it is a line of something else."""
    m = secrets_file(GOOD)
    for spoilt in (lambda: json.loads('{"a": 1,\n oops}'), lambda: re.compile("a\n(")):
        with pytest.raises(Exception) as caught:
            spoilt()
        assert caught.value.lineno == 2
        assert m.fault(caught.value) == ""
    for args in ((), (5,), ("IndigoSecrets.py was looked for",)):
        assert m.fault(RuntimeError(*args)) == "", "no line on it: it is somebody's own words"
    for args in ((), (5,), ("Expecting value",)):
        odd = ValueError(*args)
        odd.lineno = 7
        assert m.fault(odd) == ""
    for line in (None, "3"):                      # named, and with no line that can be used
        bare = PermissionError("IndigoSecrets.py could not be read")
        bare.lineno = line
        assert m.fault(bare) == "IndigoSecrets.py cannot be read: PermissionError."


def test_the_hint_fits_the_two_common_slips(secrets_file):
    assert "no quotes round it" in secrets_file(_slip("no quotes")[0]).load()[1]
    assert "A quote, a bracket or a comma" in secrets_file(_slip("a quote left open")[0]).load(again=True)[1]
    assert "spaces it should not have" in secrets_file(_slip("a wrong indent")[0]).load(again=True)[1]


def test_a_fault_with_no_line_gives_no_advice_about_one(secrets_file, tmp_path):
    m = secrets_file("")
    (tmp_path / "IndigoSecrets.py").write_bytes(b'DAHUA_PASS = "MadeUp\0Pass99"\n')
    assert m.load() == (None, "IndigoSecrets.py cannot be read: SyntaxError.")
    (tmp_path / "IndigoSecrets.py").chmod(0)
    try:
        assert m.load(again=True)[1] in ("IndigoSecrets.py cannot be read: PermissionError.",
                                         "IndigoSecrets.py cannot be read: SyntaxError.")   # root reads it all the same
    finally:
        (tmp_path / "IndigoSecrets.py").chmod(0o600)


@pytest.mark.parametrize("code", [
    "def __getattr__(name):\n    raise KeyError('MadeUpPass99')\n",
    "class Odd:\n    def __bool__(self):\n        raise ValueError('MadeUpPass99')\nDAHUA_PASS = Odd()\n",
])
def test_code_in_the_file_that_fails_when_it_is_asked(code, secrets_file, monkeypatch):
    m = secrets_file(code)
    m.secret("DAHUA_PASS")                       # whatever it gives, it does not raise
    assert "MadeUp" not in m.problem()
    p, logs = _plugin(monkeypatch)
    p.menuRegenerateConfig()
    assert p.cam_pass == "" and "MadeUp" not in str(logs)


def test_a_file_with_a_slip_is_read_once_and_again_only_when_asked(secrets_file, tmp_path):
    ran = tmp_path / "ran"
    count = f'open({str(ran)!r}, "a").write("x")\n'
    m = secrets_file(count + "DAHUA_PASS = MadeUpPass99\n")
    said = m.load()[1]
    assert [m.secret(n) for n in ("DAHUA_USER", "DAHUA_PASS", "OWM_API_KEY")] == ["", "", ""]
    assert ran.read_text() == "x" and m.problem() == said and "line 2" in said
    secrets_file(count + 'DAHUA_PASS = "MadeUpPass1"\n')
    assert m.load()[0] is None, "nothing looks at it again by itself"
    assert m.load(again=True)[0].DAHUA_PASS == "MadeUpPass1" and m.problem() == ""
    assert ran.read_text() == "xx"


BACKSLASH = 'DAHUA_USER = "MadeUp\\dUser"\n'      # no fault: Python only warns, by printing the line


def test_no_file_is_not_a_fault(secrets_file):
    import dash_secrets
    assert dash_secrets.load() == (None, "")
    assert dash_secrets.load(again=True) == (None, "")
    assert dash_secrets.secret("DAHUA_PASS") == "" and dash_secrets.secret("LATITUDE", None) is None


def test_one_missing_name_does_not_blank_another(secrets_file):
    m = secrets_file(GOOD)
    assert m.secret("DAHUA_USER") == "MadeUpUser" and m.secret("OWM_API_KEY", "none") == "none"


def test_reading_again_takes_a_mended_file_and_keeps_the_old_one_through_a_slip(secrets_file):
    m = secrets_file(GOOD)
    first, _ = m.load()
    assert m.load()[0] is first, "read once, then kept"
    secrets_file('DAHUA_PASS = "MadeUpNew"\nINDIGO_API_KEY = MadeUpKey2\n')
    none, problem = m.load(again=True)
    assert none is None and "line 2" in problem
    # A plain reload would have left a mixture: the new password, the old key.
    assert m.secret("DAHUA_PASS") == "MadeUpPass1" and m.secret("INDIGO_API_KEY") == "MadeUpKey1"
    secrets_file('DAHUA_PASS = "MadeUpNew"\n')
    new, problem = m.load(again=True)
    assert problem == "" and new.DAHUA_PASS == "MadeUpNew" and m.secret("INDIGO_API_KEY") == ""


# ---- the menu item, and Configure -----------------------------------------

def _plugin(monkeypatch):
    plugin, p, logs = load_plugin_module(), bare_plugin(), []
    monkeypatch.setattr(plugin, "log", lambda m, level="INFO": logs.append((level, m)))
    p.pluginPrefs = {}
    p.api_url, p.api_key, p.cam_user, p.cam_pass = "http://192.0.2.1:8176", "in use", "in use", "in use"
    p.cam_logins, p.cameras, p.cam_login_hosts = {}, [], []
    p._ss_set_credentials = MagicMock()
    p.ss_url = p.ss_user = p.ss_password = ""
    for m in ("_sync_pages_to_public", "_write_config_js", "_stop_weather_thread", "_start_weather_thread"):
        setattr(p, m, MagicMock())
    return p, logs


@pytest.mark.parametrize("name", SLIPS)
def test_regenerate_config_keeps_what_is_in_use_and_quotes_nothing(name, secrets_file, monkeypatch):
    p, logs = _plugin(monkeypatch)
    secrets_file(_slip(name)[0])
    assert p.menuRegenerateConfig() is True
    assert (p.api_key, p.cam_user, p.cam_pass) == ("in use",) * 3, "a slip must not wipe a working login"
    errors = [m for level, m in logs if level == "ERROR"]
    assert len(errors) == 1 and errors[0].startswith("[Menu] IndigoSecrets.py cannot be read: ")
    assert "MadeUp" not in str(logs)
    p._sync_pages_to_public.assert_called_once(); p._write_config_js.assert_called_once()


def test_regenerate_config_takes_up_a_file_put_right(secrets_file, monkeypatch):
    p, logs = _plugin(monkeypatch)
    secrets_file(GOOD)
    p.menuRegenerateConfig()
    assert (p.api_key, p.cam_user, p.cam_pass) == ("MadeUpKey1", "MadeUpUser", "MadeUpPass1")
    assert not [m for level, m in logs if level == "ERROR"]


def test_after_a_start_without_the_file_only_a_restart_brings_it_all_back(secrets_file, monkeypatch):
    """The weather key and the history login are read once, at the start."""
    p, logs = _plugin(monkeypatch)
    p._no_secrets_at_start = True
    secrets_file(_slip("no quotes")[0])
    p.menuRegenerateConfig()
    assert logs[-1][0] == "ERROR" and logs[-1][1].endswith("Put the line right, then restart the plugin.")
    secrets_file(GOOD)
    p.menuRegenerateConfig()
    assert p.cam_pass == "MadeUpPass1"
    assert logs[-1][1].startswith("[Menu] IndigoSecrets.py can be read again. Restart the plugin")


@pytest.mark.parametrize("line, used", [
    ('DAHUA_PASS = 12345678\n', "12345678"),              # digits with no quotes are still the password
    ('DAHUA_PASS = "MadeUpPass99",\n', ""),               # a comma after it makes it a list
    ('DAHUA_PASS = ["MadeUpPass99"]\n', ""),
    ('DAHUA_PASS = b"MadeUpPass99"\n', ""),
    ('DAHUA_PASS = 12.5\n', ""),                          # 12.50 would have come out as 12.5
])
def test_a_value_that_is_not_text_stops_nothing_and_is_named(line, used, secrets_file, monkeypatch):
    p, logs = _plugin(monkeypatch)
    secrets_file('INDIGO_API_KEY = "MadeUpKey1"\nDAHUA_USER = "MadeUpUser"\n' + line)
    p.menuRegenerateConfig()
    assert (p.api_key, p.cam_user, p.cam_pass) == ("MadeUpKey1", "MadeUpUser", used), "the others are used all the same"
    errors = [m for level, m in logs if level == "ERROR"]
    assert errors == ([] if used else [
        "[Config] DAHUA_PASS in IndigoSecrets.py is not text, so it is not used. "
        "Put quotes round the value, and no comma after it."])
    assert "MadeUp" not in str(logs) and "12.5" not in str(logs)


def test_the_weather_key_and_the_databases_login_are_named_as_well(secrets_file, monkeypatch):
    """They are read in other places. The database was given "('...',)" for a
    password, brackets and all, and nothing said so."""
    import history_mixin
    plugin = load_plugin_module()
    p, logs = _plugin(monkeypatch)
    secrets_file('OWM_API_KEY = "MadeUpKey9",\nHISTORY_PG_PASSWORD = "MadeUpPass99",\nHISTORY_PG_USER = 5\n')
    p.menuRegenerateConfig()
    assert [m for level, m in logs if level == "ERROR"] == [
        "[Config] OWM_API_KEY and HISTORY_PG_PASSWORD in IndigoSecrets.py are not text, so they are not used. "
        "Put quotes round the value, and no comma after it."]
    given = {}
    monkeypatch.setattr(history_mixin._history_db, "HistoryDB", lambda **k: given.update(k))
    for name, value in (("PASSWORD", ("MadeUpPass99",)), ("USER", 5), ("PORT", 5433), ("HOST", ""), ("DATABASE", None)):
        monkeypatch.setattr(history_mixin, "HISTORY_PG_" + name, value)
    p.pluginPrefs = {"historyBackend": "postgresql", "pgPassword": "typed", "pgHost": "192.0.2.7"}
    p._history_db_path = lambda: ""
    p._history()
    assert given["pg_config"] == {"host": "192.0.2.7", "port": 5433, "user": "5", "password": "typed", "database": "indigo_history"}
    started = []
    monkeypatch.setattr(plugin, "OWM_API_KEY", ("MadeUpKey9",))
    monkeypatch.setattr(plugin, "LATITUDE", 51.5)
    monkeypatch.setattr(plugin, "LONGITUDE", -0.1)
    monkeypatch.setattr(plugin.threading, "Thread", lambda **k: started.append(k))
    plugin.Plugin._start_weather_thread(p)
    assert p._owm_key == "" and not started


def test_a_login_for_one_camera_may_still_be_a_dictionary(secrets_file, monkeypatch):
    p, logs = _plugin(monkeypatch)
    secrets_file('CAMERA_LOGINS = {"192.0.2.5": {"user": "MadeUpUser", "password": "MadeUpPass99"}}\n')
    p.menuRegenerateConfig()
    assert list(p.cam_logins) == ["192.0.2.5"] and not [m for level, m in logs if level == "ERROR"]


def test_configure_can_still_be_saved_and_quotes_nothing(secrets_file, monkeypatch):
    p, logs = _plugin(monkeypatch)
    secrets_file(_slip("no quotes")[0])
    p.closedPrefsConfigUi({"logLevel": "20", "dahuaUser": "typed", "dahuaPass": "typed"}, userCancelled=False)
    assert p.cam_user == "typed" and p.cam_pass == "typed"
    assert [m for level, m in logs if level == "ERROR" and m.startswith("[Prefs] IndigoSecrets.py cannot be read: NameError")]
    assert "MadeUp" not in str(logs)
    # The line is put right, and Save pressed again: the file is looked at afresh.
    secrets_file(GOOD)
    p.closedPrefsConfigUi({"logLevel": "20"}, userCancelled=False)
    assert p.cam_user == "MadeUpUser"


# ---- the scripts the plugin runs -------------------------------------------

READS = {
    "as it comes":     "from IndigoSecrets import DAHUA_PASS\n",
    "a missing name":  "try:\n    from IndigoSecrets import DAHUA_PASS\nexcept ImportError:\n    DAHUA_PASS = ''\n",
    "a second fault":  "try:\n    import IndigoSecrets\nexcept Exception:\n    raise RuntimeError('no login')\n",
    "its own words":   "import sys\ntry:\n    import IndigoSecrets\nexcept Exception as e:\n    sys.exit(f'no login: {e}')\n",
}


@pytest.mark.parametrize("reads", READS)
@pytest.mark.parametrize("name", ["no quotes", "a quote left open"])
def test_a_script_that_reads_the_file_cannot_show_the_line_either(name, reads, secrets_file, tmp_path, monkeypatch):
    """Its traceback was logged whole. A script in Python Scripts is the
    owner's own copy, so an old one goes on failing this way."""
    p = bare_plugin()
    monkeypatch.setattr(p, "_scripts_dir", lambda: str(tmp_path))
    (tmp_path / "Drive_Lights_Sun.py").write_text(READS[reads], encoding="utf-8")
    text, kind, line = _slip(name)
    m = secrets_file(text)
    assert p._tick_script("drivelights") is False and p._tick_script("drivelights") is False
    warned = [c.args[0] for c in p.logger.warning.call_args_list]
    assert len(warned) == 1 and f"IndigoSecrets.py cannot be read: {kind} at line {line}." in warned[0], len(warned)
    assert "MadeUp" not in warned[0] and "Traceback" not in warned[0]
    secrets_file(GOOD)
    sys.modules.pop("IndigoSecrets", None)
    assert p._tick_script("drivelights") is True and m.problem() == ""


@pytest.mark.parametrize("reads", READS)
def test_and_is_told_the_line_when_the_server_has_taken_the_words_out(
        reads, words_kept_back, secrets_file, tmp_path, monkeypatch):
    p = bare_plugin()
    monkeypatch.setattr(p, "_scripts_dir", lambda: str(tmp_path))
    (tmp_path / "Drive_Lights_Sun.py").write_text(READS[reads], encoding="utf-8")
    secrets_file(_slip("no quotes")[0])
    assert p._tick_script("drivelights") is False
    (warned,) = [c.args[0] for c in p.logger.warning.call_args_list]
    assert "IndigoSecrets.py cannot be read: NameError at line 3." in warned and "Traceback" not in warned


def test_any_other_fault_in_a_script_is_still_shown_in_full(secrets_file, tmp_path, monkeypatch):
    p = bare_plugin()
    monkeypatch.setattr(p, "_scripts_dir", lambda: str(tmp_path))
    secrets_file(GOOD)
    (tmp_path / "Drive_Lights_Sun.py").write_text(
        "from IndigoSecrets import DAHUA_USER\nraise ValueError('its own')\n", encoding="utf-8")
    assert p._tick_script("drivelights") is False
    said = p.logger.warning.call_args.args[0]
    assert "ValueError: its own" in said and "Traceback" in said


# ---- the start -------------------------------------------------------------

START = """
import json, os, sys, types
from unittest.mock import MagicMock
sys.dont_write_bytecode = True
box, server, prefs = sys.argv[1], sys.argv[2], json.loads(sys.argv[3])
ind = types.ModuleType("indigo")
class Base:
    def __init__(self, *a, **k):
        self.pluginId, self.pluginDisplayName, self.pluginVersion = a[0], a[1], a[2]
        self.pluginPrefs = a[3]; self.logger = MagicMock(); self.StopThread = Exception
    def savePluginPrefs(self):
        pass
ind.PluginBase, ind.Dict, ind.List = Base, dict, list
for n in ("server", "devices", "variables", "kStateImageSel", "kDeviceAction", "activePlugin", "actionGroup", "trigger"):
    setattr(ind, n, MagicMock())
ind.devices = []
ind.server.getInstallFolderPath = lambda: os.path.join(box, "Indigo")
ind.server.log = lambda message, *a, **k: print("LOG", k.get("level", 20), message)
sys.modules["indigo"] = ind; sys.modules["requests"] = MagicMock()
class First:                                # the made-up file, or none at all: never a real one
    def find_spec(self, name, path=None, target=None):
        import importlib.util as u
        if name != "IndigoSecrets":
            return None
        f = os.path.join(box, "IndigoSecrets.py")
        if not os.path.exists(f):
            raise ModuleNotFoundError("No module named 'IndigoSecrets'", name="IndigoSecrets")
        return u.spec_from_file_location(name, f)
sys.meta_path.insert(0, First())
os.chdir(server); sys.path.insert(0, server)
import plugin
p = plugin.Plugin("com.example.dashboards", "Dashboards", "0", prefs)
p._ensure_stills_token()                    # the next thing startup() saves
print("STARTED", repr(p.cam_user), "| STATE", p._secrets_state(), "| INFO", plugin.secrets_problem())
print("RUNNING", [c["host"] for c in p.cameras], sorted(p.cam_login_hosts))
try:
    p._save_config_store(dict(p.cfg_store)); print("SAVES")
except RuntimeError as exc:
    print("REFUSES", exc)
if os.path.isdir(os.path.join(box, "Python Scripts")):
    p._tick_script("drivelights"); print("SCRIPT", p.logger.warning.call_args_list)
print("PREFS " + json.dumps(prefs))
"""

SETTINGS = Path("Indigo", "Preferences", "Plugins", "com.example.dashboards", "dashboards_config.json")


def _start(tmp_path, text, prefs=None):
    """The real start, in a fresh Python with a folder of its own: plugin.py
    imported, Plugin built and the first thing startup() saves. Returns what
    it said and the preferences it left."""
    if text is not None:
        (tmp_path / "IndigoSecrets.py").write_text(text, encoding="utf-8")
    env = {k: v for k, v in os.environ.items() if k != "PYTHONPATH"}
    r = subprocess.run([sys.executable, "-c", textwrap.dedent(START), str(tmp_path), str(SERVER),
                        json.dumps({"dahuaUser": "from Configure"} if prefs is None else prefs)],
                       capture_output=True, text=True, encoding="utf-8", timeout=60, env=env)
    said = r.stdout + r.stderr
    assert r.returncode == 0, said.replace("MadeUp", "XX")[-1500:]
    return said, json.loads(said.split("PREFS ", 1)[1].splitlines()[0])


@pytest.mark.parametrize("name", ["no quotes", "a quote left open", "an exit", "a comma left out"])
def test_the_plugin_starts_and_says_which_line_and_nothing_of_it(name, tmp_path):
    text, kind, line = _slip(name)
    said, _prefs = _start(tmp_path, text)
    assert "STARTED 'from Configure'" in said, said.replace("MadeUp", "XX")[-1500:]
    assert "MadeUp" not in said, "a value from the file was printed"
    words = f"IndigoSecrets.py cannot be read: {kind} at line {line}."
    logged = [x for x in said.splitlines() if x.startswith("LOG 40 ")]
    assert len(logged) == 1 and words in logged[0] and logged[0].endswith("restart the plugin.")
    # Show Plugin Info says it too. _secrets_state is in config.js, which needs no key.
    state, info = said.split("| STATE ", 1)[1].splitlines()[0].split("| INFO ")
    assert words in info and "cannot be read" not in state


def test_the_plugin_starts_with_a_good_file_and_with_none(tmp_path):
    for sub, text, who in (("a", GOOD, "MadeUpUser"), ("b", None, "from Configure")):
        d = tmp_path / sub; d.mkdir()
        said, _prefs = _start(d, text)
        assert f"STARTED '{who}'" in said and "SAVES" in said, said[-1500:]
        assert "cannot be read" not in said and (d / SETTINGS).is_file()
    assert "| STATE no key in IndigoSecrets" in said


@pytest.mark.parametrize("odd", [BACKSLASH, 'ODD = "MadeUp" is "MadeUpPass98"\n',
                                 'ODD = lambda: ("MadeUpUser", "MadeUpPass98") ("MadeUpUser", "MadeUpPass97")\n'])
def test_a_line_python_warns_about_is_not_printed_by_the_plugin_or_by_a_script(odd, tmp_path):
    """None of the three is a fault by itself. Python prints each as a warning
    all the same, and to a filter only the first comes from this file."""
    (tmp_path / "Python Scripts").mkdir()
    (tmp_path / "Python Scripts" / "Drive_Lights_Sun.py").write_text(READS["as it comes"], encoding="utf-8")
    said, _prefs = _start(tmp_path, odd + "DAHUA_PASS = MadeUpPass99\n")     # a script reads it over again
    assert "at line 2." in said.split("SCRIPT ", 1)[1] and "MadeUp" not in said


def test_a_warning_about_any_other_file_is_still_shown():
    code = ("import sys, warnings; sys.path[:0] = [%r]; import dash_secrets\n"
            "for f in ('/x/IndigoSecrets.py', 'IndigoSecrets.py', '/x/other.py'):\n"
            "    warnings.warn_explicit('about ' + f, SyntaxWarning, f, 1)\n" % str(SERVER))
    r = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, timeout=60)
    assert r.stderr.count("about ") == 1 and "about /x/other.py" in r.stderr


OLD = GOOD + 'DASHBOARDS_CAMERAS = [{"host": "192.0.2.5", "name": "Porch", "vendor": "dahua"}]\n'


def test_a_start_on_a_broken_file_loses_no_old_setting(tmp_path):
    """An install from before the Settings page keeps its cameras in the file,
    and they are imported once. A start that cannot read it must save nothing:
    with a settings file in place the next start takes the import as done."""
    said, prefs = _start(tmp_path, OLD + "OWM_API_KEY = MadeUpKey9\n")
    assert "RUNNING [] []" in said and "MadeUp" not in said
    assert not (tmp_path / SETTINGS).exists(), "the next start would skip the import"
    assert "cameraLoginHosts" not in prefs, "nobody has decided that no camera gets the login"
    assert "REFUSES IndigoSecrets.py could not be read" in said and "could not save" not in said
    said, prefs = _start(tmp_path, OLD, prefs)
    assert "RUNNING ['192.0.2.5'] ['192.0.2.5']" in said and "SAVES" in said
    assert json.loads((tmp_path / SETTINGS).read_text(encoding="utf-8"))["cameras"][0]["name"] == "Porch"
    assert prefs["cameraLoginHosts"] == "192.0.2.5"
    # Later slips meet a settings file, and change nothing in it.
    said, prefs = _start(tmp_path, OLD + "OWM_API_KEY = MadeUpKey9\n", prefs)
    assert "RUNNING ['192.0.2.5'] ['192.0.2.5']" in said and "SAVES" in said


def test_saving_configure_meanwhile_does_not_decide_it_either(monkeypatch):
    p, logs = _plugin(monkeypatch)
    p._import_waits, p.cam_login_hosts = True, None
    assert p._record_camera_login_hosts([], "Configure saved", prefs=p.pluginPrefs) == set()
    assert p.pluginPrefs == {} and p.cam_login_hosts == set()


def test_an_alert_that_cannot_be_sent_without_the_file_goes_after_the_next_start(monkeypatch, tmp_path):
    """The Pushover key may be in the file. The rule was marked told, so the
    alert was lost for good, where not starting at all would have kept it."""
    import alerts_mixin as am
    rule = {"name": "Freezer", "kind": "device", "id": 7, "state": "temperature", "cond": "above",
            "value": -12, "channels": ["pushover"]}
    key = am.rule_key(rule)
    for no_file, kept in ((True, True), (False, False)):
        folder = tmp_path / str(no_file); folder.mkdir()
        p, ctx = alert_plugin(monkeypatch, folder, rules=[rule], pushover_user="")
        p._no_secrets_at_start = no_file
        st = p._alerts()
        st["level_rules"], st["level"] = {key: rule}, {key: {"on": True, "since": 5.0, "done": True, "owed": False}}
        job = ("fire", {"key": key, "channels": ["pushover"], "text": "Freezer went above -12", "name": "Freezer"}, "")
        on_disk = lambda: json.loads(Path(p._alert_state_path()).read_text(encoding="utf-8"))["level"][key]
        p._alert_run_job(st, job)
        assert not ctx.pushover.sent and st["level"][key]["owed"] is False, "it is not tried again every few seconds"
        assert on_disk()["owed"] is kept, no_file
    # It cleared, and has begun again: the new one waits its own time, and was never owed.
    p._no_secrets_at_start = True
    p._alert_run_job(st, job)
    assert on_disk()["owed"] is True
    for later in ({"on": True, "since": 9.0, "done": False, "owed": False}, {"on": False},
                  {"on": True, "since": 9.0, "done": True, "owed": False, "quiet": True}):
        st["level"][key] = dict(later)
        p._save_alert_state()
        assert on_disk() == later, "a door opened a minute ago was told as open for ten"
    # A failure that comes in after it has cleared marks nothing.
    st["level"][key] = {"on": False}
    p._alert_run_job(st, job)
    assert not st["unsent"]
    # It got through later in the same run, a key having been put in Configure: owed no longer, on disk as well.
    st["level"][key] = {"on": True, "since": 5.0, "done": True, "owed": False}
    p._alert_run_job(st, job)
    assert on_disk()["owed"] is True
    p.pushover_user = "uTEST-USER-KEY-not-a-real-one"
    p._alert_run_job(st, job)
    assert len(ctx.pushover.sent) == 1 and not st["unsent"] and on_disk()["owed"] is False


# ---- and it stays the only reader -----------------------------------------

def test_nothing_else_in_the_plugin_reads_the_file():
    files, found = sorted(SERVER.glob("*.py")), []
    assert len(files) > 20, "a glob that matches nothing passes everything"
    for f in files:
        if f.name == "dash_secrets.py":
            continue
        for node in ast.walk(ast.parse(f.read_text(encoding="utf-8"))):
            if (isinstance(node, ast.ImportFrom) and node.module == "IndigoSecrets") or (
                    isinstance(node, ast.Import) and any(a.name == "IndigoSecrets" for a in node.names)):
                found.append(f"{f.name}:{node.lineno}")
    assert not found, "read it through dash_secrets.secret(), which never repeats what is in it: " + ", ".join(found)


def test_the_stand_in_of_this_suite_is_never_read_again_from_disk():
    """conftest puts an empty IndigoSecrets in place so that no test meets the
    real one. Reading `again` must not go looking for a file behind it."""
    load_plugin_module()
    import dash_secrets
    stand_in = types.ModuleType("IndigoSecrets")
    had = sys.modules.get("IndigoSecrets")
    sys.modules["IndigoSecrets"] = stand_in
    try:
        assert dash_secrets.load(again=True) == (stand_in, "")
    finally:
        if had is not None:
            sys.modules["IndigoSecrets"] = had
        else:
            del sys.modules["IndigoSecrets"]
