#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_action_note_targets.py
# Description: A DashAction.note(key, ...) is painted only on an element that
#              carries data-dsh-act-key with that key, and only on a page that
#              loads dashboards-action.js (v3.25.0). The room page sent colour
#              and "No confirmation" notes to keys no element carried, and the
#              Active page never loaded the script, so every one of those
#              failure messages vanished. This cross-checks every page.
# Author:      CliveS & Claude Opus 5.6
# Date:        23-09-2026, 22-12-2026
# Version:     1.2 (3.109.0: a press names its key once and says what became of it under that key)
import re
from pathlib import Path

import pytest

PAGES = Path(__file__).resolve().parents[1] / "Dashboards.indigoPlugin/Contents/Resources/static/pages"

# The key a note or a press is given: note('device:' + id), run({ key: "device:" + id }),
# key = opts.key || ('device:' + id). Not the attribute itself, which KEY_RE reads.
NOTE_RE = re.compile(r"""(?:DashAction\.note\(|\bsay(?:Failed)?\(|(?<![\w-])\w*[kK]ey\s*[:=][^"'\n;,]*)\s*["']([a-z]+):["']""")
KEY_RE  = re.compile(r"""data-dsh-act-key=["']([a-z]+):""")


SHARED = "dashboards-controls.js"


def _source(page):
    """The page plus the shared tile module when it loads it: the toggle and
    setpoint notes, and the zone tile's key, live in that module now."""
    src = (PAGES / page).read_text(encoding="utf-8")
    if SHARED in src:
        src += (PAGES / SHARED).read_text(encoding="utf-8")
    return src


def _pages_with_notes():
    return sorted(p.name for p in PAGES.glob("*.html") if NOTE_RE.search(_source(p.name)))


def test_some_pages_send_notes():
    assert {"active.html", "index.html", "room.html"} <= set(_pages_with_notes()), _pages_with_notes()
    assert {"device", "group"} <= set(NOTE_RE.findall(_source("index.html")))


@pytest.mark.parametrize("page", _pages_with_notes())
def test_every_note_has_somewhere_to_land(page):
    src = _source(page)
    assert "dashboards-action.js" in src, f"{page} sends DashAction notes but never loads dashboards-action.js"
    sent = set(NOTE_RE.findall(src))
    keyed = set(KEY_RE.findall(src))
    missing = sent - keyed
    assert not missing, f"{page} sends notes to key prefixes no element carries: {sorted(missing)}"


@pytest.mark.parametrize("page", sorted(p.name for p in PAGES.glob("*.html")
                                        if SHARED in p.read_text(encoding="utf-8")))
def test_the_shared_tile_module_loads_after_dashaction(page):
    """DashTile reads on/off through DashAction.truthy, so a page that loads
    it first gets null for every state and draws every tile as unknown."""
    src = (PAGES / page).read_text(encoding="utf-8")
    assert "dashboards-action.js" in src, page
    assert src.index("dashboards-action.js") < src.index(SHARED), page
