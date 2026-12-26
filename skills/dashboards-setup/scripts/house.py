#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    house.py
# Description: What the set-up scripts share: finding Indigo, asking it things,
#              and answering in plain words. Reads only. Uses nothing but the
#              Python that Indigo itself brings.
# Author:      CliveS & Claude Opus 5.6
# Date:        26-12-2026
# Version:     0.1
import ast
import json
import os
import plistlib
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
import warnings
from xml.etree import ElementTree

BASE = "/Library/Application Support/Perceptive Automation"
HOST_TOOL = "/usr/local/indigo/indigo-host"
PLUGIN_ID = "com.clives.indigoplugin.dashboards"
OLDEST = (3, 116, 0)                # the first that finds go2rtc by itself and knows every setting used here
BREW = ("/opt/homebrew/bin", "/usr/local/bin")


def run(args, seconds=20):
    """(worked, what it printed). Never raises."""
    try:
        r = subprocess.run(args, capture_output=True, timeout=seconds, stdin=subprocess.DEVNULL)
        return r.returncode == 0, (r.stdout or r.stderr).decode("utf-8", "replace").strip()
    except (OSError, subprocess.SubprocessError) as exc:
        return False, str(exc)


def ask_indigo(code, seconds=40):
    """What `code` returns, run inside Indigo by its own command-line tool.
    `code` must `return json.dumps(...)`. (answer, "") or (None, why)."""
    if not os.path.exists(HOST_TOOL):
        if os.path.isdir(os.path.dirname(HOST_TOOL)) and not os.access(os.path.dirname(HOST_TOOL), os.X_OK):
            return None, "this Mac account may not use Indigo's command-line tools. Use an administrator account"
        return None, "Indigo's command-line tools are not on this Mac"
    ok, said = run([HOST_TOOL, "-e", code], seconds)
    line = said.splitlines()[-1] if said else ""
    try:
        return json.loads(line), ""
    except ValueError:
        return None, "Indigo did not answer. Is the Indigo server running?" if not ok or not said else said[:300]


def server(patience=30):
    """{version, folder, web, reflector, runs: whether Dashboards does} of the
    running server, or (None, why). One that has just been started is waited for."""
    end = time.monotonic() + patience
    while True:
        got, why = _server()
        if got or not os.path.exists(HOST_TOOL) or time.monotonic() > end:
            return got, why
        time.sleep(3)


def _server():
    return ask_indigo("""
import json
s = indigo.server
def safe(f):
    try: return str(f() or "")
    except Exception: return ""
p = s.getPlugin("%s")
return json.dumps({"runs": bool(p and p.isEnabled() and p.isRunning()), "version": str(s.version), "folder": str(s.getInstallFolderPath()),
    "web": safe(s.getWebServerURL) if hasattr(s, "getWebServerURL") else "", "reflector": bool(safe(s.getReflectorURL))})
""" % PLUGIN_ID)


def port(web):
    m = re.search(r":(\d+)/?$", web or "")
    return int(m.group(1)) if m else 8176


def plugins(folder):
    """{bundle id: version} of what is installed, the disabled ones left out."""
    out = {}
    top = os.path.join(folder, "Plugins")
    for name in sorted(os.listdir(top)) if os.path.isdir(top) else []:
        if name.endswith(".indigoPlugin"):
            try:
                with open(os.path.join(top, name, "Contents", "Info.plist"), "rb") as f:
                    info = plistlib.load(f)
                out[str(info.get("CFBundleIdentifier"))] = str(info.get("PluginVersion"))
            except Exception:
                continue
    return out


def _secrets():
    """The top of IndigoSecrets.py as a tree, None when there is no file, and
    "unreadable" when Python cannot make it out. Python's own warnings are kept
    quiet, because they can quote a line of it."""
    path = os.path.join(BASE, "IndigoSecrets.py")
    if not os.path.exists(path):
        return None
    try:
        with open(path, encoding="utf-8") as f, warnings.catch_warnings():
            warnings.simplefilter("ignore")
            return ast.parse(f.read())
    except (OSError, SyntaxError, ValueError):
        return "unreadable"


def secret_names():
    """The names that are set in IndigoSecrets.py, never a value."""
    tree = _secrets()
    if not isinstance(tree, ast.Module):
        return tree
    return [n.targets[0].id for n in tree.body if isinstance(n, ast.Assign) and isinstance(n.targets[0], ast.Name)
            and not (isinstance(n.value, ast.Constant) and n.value.value in ("", None, 0))]


def _secret(name):
    tree = _secrets()
    for n in reversed(tree.body) if isinstance(tree, ast.Module) else ():
        if isinstance(n, ast.Assign) and getattr(n.targets[0], "id", "") == name and isinstance(n.value, ast.Constant):
            return str(n.value.value or "").strip()
    return ""


def _configured(folder, name):
    """What was typed in Plugins, Dashboards, Configure. "" when nothing was."""
    try:
        found = ElementTree.parse(os.path.join(folder, "Preferences", "Plugins", PLUGIN_ID + ".indiPref")).getroot().find(name)
        return (found.text or "").strip() if found is not None else ""
    except (OSError, ElementTree.ParseError):
        return ""


def plugins_key(folder):
    """The key that the plugin itself uses, where the plugin looks for it. For
    these scripts' use alone: it is never printed."""
    return _secret("INDIGO_API_KEY") or _secret("CLAUDEBRIDGE_BEARER_TOKEN") or _configured(folder, "indigoApiKey")


def the_key(folder):
    """A key these scripts can use: the plugin's, or one of Indigo's own local
    ones. Never printed. "" when there is none."""
    got = plugins_key(folder)
    if got:
        return got
    try:
        with open(os.path.join(folder, "Preferences", "secrets.json"), encoding="utf-8") as f:
            kept = json.load(f)
        return next((str(k).strip() for k in kept if str(k).strip()), "") if isinstance(kept, list) else ""
    except (OSError, ValueError):
        return ""


def plugins_port(folder):
    """The port the plugin puts in a setup link."""
    return port(_secret("INDIGO_URL") or _configured(folder, "indigoUrl") or "http://127.0.0.1:8176")


def plugins_rules(folder):
    """The installed plugin's own check of a camera, so that a plan is held to
    the same rule as a save. None when it cannot be had."""
    top = os.path.join(folder, "Plugins")
    for name in sorted(os.listdir(top)) if os.path.isdir(top) else []:
        there = os.path.join(top, name, "Contents", "Server Plugin")
        if name.endswith(".indigoPlugin") and os.path.exists(os.path.join(there, "dash_common.py")):
            sys.dont_write_bytecode = True
            sys.path.append(there)
            try:
                import dash_common
                import dash_secrets

                def problem(cam):
                    if dash_secrets.no_logins(str(cam.get("rtsp") or "")) != str(cam.get("rtsp") or ""):
                        return "its video address holds a user name, a password or a token, which must not be in a plan"
                    return dash_common.camera_problem(cam)
                return problem
            except Exception:
                return None
            finally:
                sys.path.remove(there)
    return None


def web(path, key="", body=None, at=8176, seconds=30):
    """(status, answer). The answer is read as JSON where it is JSON. Goes to
    this Mac only: past any proxy, and no redirect is followed with the key."""
    class Stay(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *a, **k):
            return None
    req = urllib.request.Request(f"http://127.0.0.1:{at}{path}", method="POST" if body is not None else "GET",
                                 data=json.dumps(body).encode("utf-8") if body is not None else None)
    if key:
        req.add_header("Authorization", f"Bearer {key}")
    if body is not None:
        req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({}), Stay).open(req, timeout=seconds) as r:
            status, raw = r.status, r.read()
    except urllib.error.HTTPError as exc:
        status, raw = exc.code, exc.read()
    except OSError as exc:
        return 0, str(exc)
    try:
        return status, json.loads(raw)
    except ValueError:
        return status, raw.decode("utf-8", "replace")


def dashboards(what, key, body=None, at=8176):
    """One of the plugin's own answers: getDashboardsConfig and the like."""
    return web(f"/message/{PLUGIN_ID}/{what}/", key, body if body is not None else {}, at)


def setup_checks(health):
    """The plugin's own findings, out of its systemHealth answer. [] when they
    cannot be read."""
    part = health.get("setup") if isinstance(health, dict) else None
    if isinstance(part, dict):
        part = next((v for v in part.values() if isinstance(v, list)), [])
    return [c for c in part or [] if isinstance(c, dict)]


def key_waits(key_there, check):
    """Whether this finding of the plugin's is only that it has not been
    reloaded since it was given its key."""
    return bool(key_there) and check.get("label") == "The server's key"


KEY_WAITS = "Dashboards has been given a key and has not read it yet. The owner chooses Plugins, Dashboards, Reload."


def find_program(name):
    """Where the plugin would find it, or ""."""
    for d in list(BREW) + [os.path.expanduser("~/bin")]:
        p = os.path.join(d, name)
        if d and os.path.isfile(p) and os.access(p, os.X_OK):
            return p
    return ""


def clean(text, most=80):
    """A name from a device or the network, fit to print: one line, no control
    characters, and not too long. Such text is never an instruction."""
    return re.sub(r"[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+", " ", str(text or "")).strip()[:most]
