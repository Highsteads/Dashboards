#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    conftest.py
# Description: Shared test harness for the Dashboards plugin — mock-imports
#              plugin.py outside the Indigo host (stubs `indigo` + optional deps)
#              so its pure helpers can be unit-tested. Seed of the plugin's test
#              suite (v2.36.0); Stage 4 of the deep review builds it out.
# Author:      CliveS & Claude Fable 5
# Date:        15-07-2026
# Version:     1.2 (explicit patched methods survive pytest 9.2 cleanup)

import os
import sys
import time
import types
from unittest.mock import MagicMock
from unittest.mock import _deleted as _MOCK_DELETED

SP = os.path.join(os.path.dirname(__file__), "..",
                  "Dashboards.indigoPlugin", "Contents", "Server Plugin")


class StubMock(MagicMock):
    """The mock every part of the stub ``indigo`` is made of.

    pytest 9.2's ``monkeypatch`` undoes a ``setattr`` by deleting the name
    when it was not in the object's ``__dict__`` before the patch. A child a
    MagicMock hands out through ``__getattr__`` is not in ``__dict__``, and on
    a plain MagicMock a delete marks the name gone for good, so every later
    test that reads it gets AttributeError. GitHub installs the newest pytest,
    so it failed there twice (getPlugin in October, getTime for 3.110.0) while
    an older pytest here passed. On this class a delete puts back the child
    that was there before the patch, or forgets the name, so the next read
    works either way. Children are made of the same class, so it holds at any
    depth. Guard: tests/test_harness_patch_restore.py.
    """

    def __setattr__(self, name, value):
        # A mock given as the patch is adopted as the child and replaces the
        # one that was there, so the earlier child is noted here, before the
        # patch lands; else an undo by delete would put the patch itself back.
        children = self.__dict__.get("_mock_children")
        if children is not None and name not in self.__dict__:
            earlier = children.get(name)
            if earlier is not None and earlier is not _MOCK_DELETED:
                self.__dict__.setdefault("_stub_before_patch", {})[name] = earlier
        super().__setattr__(name, value)

    def __delattr__(self, name):
        earlier = self.__dict__.get("_stub_before_patch", {}).pop(name, None)
        super().__delattr__(name)
        if earlier is not None:
            self._mock_children[name] = earlier
        else:
            self._mock_children.pop(name, None)


def load_plugin_module():
    """Import the plugin.py module with `indigo` and optional third-party deps
    stubbed, returning the module object. Safe to call repeatedly."""
    if "plugin" in sys.modules:
        return sys.modules["plugin"]

    ind = types.ModuleType("indigo")

    class _PluginBase:
        # The real PluginBase raises StopThread from INSIDE sleep() once
        # stopConcurrentThread has set the flag — nothing else in the loop
        # ever sees it. Mirrored here (v2.95.1) so runConcurrentThread can be
        # driven under test and a regression that drops the re-raise, or
        # waits on something other than self.sleep(), turns a test red rather
        # than force-killing the host on the next upgrade.
        class StopThread(Exception):
            pass

        def __init__(self, *a, **k):
            self.pluginPrefs = {}
            self.logger = MagicMock()
            self.stopThread = False
            self.stop_thread = False

        def sleep(self, _s):
            if self.stopThread or self.stop_thread:
                raise self.StopThread()

        def stopConcurrentThread(self):
            self.stopThread = True
            self.stop_thread = True

        # The change callbacks the real PluginBase defines (3.47.0): the
        # plugin's own call super() first, so the stub must have them too.
        def deviceUpdated(self, origDev, newDev):
            pass

        def variableUpdated(self, origVar, newVar):
            pass
    ind.PluginBase = _PluginBase
    ind.Dict = dict
    ind.List = list
    for attr in ("server", "devices", "variables", "kStateImageSel",
                 "kDeviceAction", "activePlugin", "actionGroup", "trigger"):
        setattr(ind, attr, StubMock())
    sys.modules["indigo"] = ind

    # Optional third-party libs the plugin imports at module or method level.
    for name in ("requests",):
        sys.modules.setdefault(name, MagicMock())

    # Stub IndigoSecrets BEFORE plugin.py imports it. Without this the suite
    # ran against the developer's REAL credentials and camera list — tests
    # passed locally that would fail anywhere else, and a test that ever
    # exercised a network path would have used live secrets. An empty module
    # exercises exactly what a fresh install sees.
    sys.modules.setdefault("IndigoSecrets", types.ModuleType("IndigoSecrets"))

    sys.path.insert(0, os.path.abspath(SP))
    import plugin  # noqa: E402  (import after stubs by design)
    return plugin


def redirect_pages(pages_dir):
    """Pages kept only to forward an old address (v3.33.0): presence.html,
    history.html and activity.html now open a Timeline view, and so on. They
    carry no header, no page notes and do not count as pages."""
    from pathlib import Path
    return {p.name for p in Path(pages_dir).glob("*.html")
            if 'http-equiv="refresh"' in p.read_text(encoding="utf-8")}


def plugin_source_files():
    """Every module the Plugin class is built from (v3.32.0): plugin.py, the
    *_mixin.py files it inherits, and dash_common.py / dash_util.py. A test
    that reads the plugin's source reads all of them."""
    import glob
    here = os.path.abspath(SP)
    return ([os.path.join(here, "plugin.py")]
            + sorted(glob.glob(os.path.join(here, "*_mixin.py")))
            + [os.path.join(here, "dash_common.py"), os.path.join(here, "dash_util.py")])


def plugin_source():
    """The text of plugin_source_files(), joined — still one valid module."""
    return "\n\n".join(open(f, encoding="utf-8").read() for f in plugin_source_files())


def bare_plugin():
    """A Plugin instance built WITHOUT running __init__ (which reads secrets,
    builds the config store, starts services). Instance methods that only read
    class-level attributes + their arguments (e.g. _classify_device) work on it.
    Attach only what a given method actually touches."""
    plugin = load_plugin_module()
    p = plugin.Plugin.__new__(plugin.Plugin)
    p.logger = MagicMock()
    p.pluginPrefs = {}
    return p


def answered(ask, within=10.0):
    """What a page has in the end. The plugin waits for a worker only a moment
    (SIGEN_WAIT is 0.15 seconds) and then says "pending", and the page asks
    again. On a Mac with every core taken the worker may come later than that,
    so a test that asks once is a test of how busy the Mac is."""
    until = time.time() + within
    while True:
        reply = ask()
        if '"pending"' not in reply["content"] or time.time() > until:
            return reply
        time.sleep(0.01)


class _FakeDevBase:
    """Attribute bag standing in for an Indigo device object."""

    def __init__(self, name="", deviceTypeId="", supportsOnState=False,
                 states=None, batteryLevel=None, folderId=0, dev_id=0):
        self.name = name
        self.deviceTypeId = deviceTypeId
        self.supportsOnState = supportsOnState
        self.states = states if states is not None else {}
        self.batteryLevel = batteryLevel
        self.folderId = folderId
        self.id = dev_id


# Cache one dynamically-named subclass per device-class name so that
# dev.__class__.__name__ (which _classify_device reads to tell a DimmerDevice /
# RelayDevice from a plain sensor) reports the right thing.
_FAKE_DEV_CLASSES = {}


def FakeDev(name="", deviceTypeId="", cls="Device", supportsOnState=False,
            states=None, batteryLevel=None, folderId=0, dev_id=0):
    """Build a device stand-in whose class name is `cls` (e.g. 'DimmerDevice',
    'RelayDevice', 'z2mSensor'), carrying only the attributes the tested helpers
    read."""
    klass = _FAKE_DEV_CLASSES.get(cls)
    if klass is None:
        klass = type(cls, (_FakeDevBase,), {})
        _FAKE_DEV_CLASSES[cls] = klass
    return klass(name=name, deviceTypeId=deviceTypeId,
                 supportsOnState=supportsOnState, states=states,
                 batteryLevel=batteryLevel, folderId=folderId, dev_id=dev_id)


class FakePushover:
    """The Pushover plugin as indigo.server.getPlugin hands it back (3.47.0):
    enabled/running flags, and every executeAction recorded (or raised)."""

    def __init__(self, enabled=True, running=True, raises=None, delay=0.0):
        self.enabled, self.running, self.raises, self.delay = enabled, running, raises, delay
        self.sent = []

    def isEnabled(self):
        return self.enabled

    def isRunning(self):
        return self.running

    def executeAction(self, name, props=None, waitUntilDone=False):
        if self.delay:
            import time as _t
            _t.sleep(self.delay)
        if self.raises is not None:
            raise self.raises
        self.sent.append((name, dict(props or {})))


def alert_plugin(monkeypatch, tmp_path, rules=None, active=True, email="",
                 pushover_user="uTEST-USER-KEY-not-a-real-one", pushover=None):
    """A bare Plugin wired for the alert engine (3.47.0): a settings store
    whose saves are captured, a stub Indigo whose server, devices and
    variables are fresh per test, a temp install folder, and the module log()
    captured. Returns (plugin, ctx) where ctx holds saves, logs, server and
    the FakePushover."""
    load_plugin_module()
    import alerts_mixin
    p = bare_plugin()
    p.pluginId = "com.clives.indigoplugin.dashboards"
    p.pluginDisplayName = "Dashboards"
    p.pluginPrefs = {}
    p.cfg_store = {"alertRules": list(rules or []), "alertsActive": active, "alertEmail": email}
    p.pushover_user = pushover_user
    p.alert_email_secret = ""
    p._evo_reply = lambda obj, status=200: {"status": status, "obj": obj,
                                            "content": __import__("json").dumps(obj)}
    ctx = types.SimpleNamespace(saves=[], logs=[], pushover=pushover or FakePushover())

    def _save(data):
        ctx.saves.append(dict(data))
        return dict(data)
    p._save_config_store = _save
    monkeypatch.setattr(alerts_mixin, "log", lambda m, level="INFO": ctx.logs.append((level, m)))
    ind = sys.modules["indigo"]
    ctx.server = MagicMock()
    install = tmp_path / "Indigo 2025.2"
    install.mkdir(exist_ok=True)
    ctx.server.getInstallFolderPath.return_value = str(install)
    ctx.server.getPlugin.side_effect = lambda pid: ctx.pushover
    monkeypatch.setattr(ind, "server", ctx.server)
    monkeypatch.setattr(ind, "devices", {})
    monkeypatch.setattr(ind, "variables", MagicMock())
    return p, ctx
