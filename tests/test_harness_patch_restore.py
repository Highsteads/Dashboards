#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_harness_patch_restore.py
# Description: The stub indigo must survive the undo of a monkeypatch, which
#              pytest 9.2 does by deleting the patched name.
# Author:      CliveS & Claude Opus 5.6; CliveS & Codex GPT-6
# Date:        23-12-2026
# Version:     2.0
"""Guard for the test harness itself.

GitHub installs the newest pytest and a developer's machine may have an older
one, so these tests do by hand the delete that pytest 9.2 does: they fail on
any pytest if a part of the stub goes back to being a plain MagicMock.
"""
from unittest.mock import MagicMock

import pytest
from conftest import load_plugin_module

PARTS = ("server", "devices", "variables", "kStateImageSel", "kDeviceAction",
         "activePlugin", "actionGroup", "trigger")


def part(name):
    return getattr(load_plugin_module().indigo, name)


@pytest.mark.parametrize("namespace,method", [
    ("server", "getPlugin"), ("server", "getInstallFolderPath"),
    ("server", "getTime"), ("devices", "iter"),
])
def test_shared_method_survives_patch_undo(monkeypatch, namespace, method):
    target = part(namespace)
    original = getattr(target, method)
    for _ in range(2):
        with monkeypatch.context() as patch:
            replacement = lambda *args: None
            patch.setattr(target, method, replacement)
            assert getattr(target, method) is replacement
        assert getattr(target, method) is original


@pytest.mark.parametrize("name", PARTS)
def test_a_deleted_patch_leaves_the_method_readable(name):
    obj = part(name)
    before = obj.someMethodNoTestUses
    obj.someMethodNoTestUses = lambda *a, **k: "patched"
    del obj.someMethodNoTestUses          # what the 9.2 undo does
    assert obj.someMethodNoTestUses is before


def test_a_name_first_seen_as_a_patch_is_readable_after():
    """How getTime was lost: no test had read it before one patched it."""
    server = part("server")
    server.nameFirstSeenAsAPatch = lambda: 5
    del server.nameFirstSeenAsAPatch
    assert server.nameFirstSeenAsAPatch is not None


def test_a_mock_given_as_the_patch_does_not_leak():
    server = part("server")
    before = server.methodPatchedWithAMock
    before.return_value = "REAL"
    server.methodPatchedWithAMock = MagicMock(return_value="FAKE")
    del server.methodPatchedWithAMock
    assert server.methodPatchedWithAMock is before
    assert server.methodPatchedWithAMock() == "REAL"
