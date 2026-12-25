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
# Date:        23-09-2026, 22-12-2026, 23-12-2026, 24-12-2026
# Version:     1.5 (the Scenes page's rows; 1.4: a row, a lamp and a radiator carry the key the shared controls
#              made for them; the old tile, which had its own written out, has gone)
import re
from pathlib import Path

import pytest

PAGES = Path(__file__).resolve().parents[1] / "Dashboards.indigoPlugin/Contents/Resources/static/pages"

# The key a note or a press is given: note('device:' + id), run({ key: "device:" + id }),
# key = opts.key || ('device:' + id). Not the attribute itself, which KEY_RE reads.
NOTE_RE = re.compile(r"""(?:DashAction\.note\(|\bsay(?:Failed)?\(|(?<![\w-])\w*[kK]ey\s*[:=][^"'\n;,]*)\s*["']([a-z]+):["']""")
KEY_RE  = re.compile(r"""data-dsh-act-key=["']([a-z]+):""")
# What the shared controls draw: keyFor makes a device's key, readDoor a door's,
# and the row, the lamp or the radiator's card carries the one it is given.
ROW_KEY_RE = re.compile(r"""(?:\bout\.key = |\bfunction keyFor\([^\n]*\? )["']([a-z]+):["']""")


SHARED = "dashboards-controls.js"


def _source(page):
    """The page plus the shared controls when it loads them: what is said of a
    press, and the key of the row or card it is said on, are both in there."""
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
    keyed = set(KEY_RE.findall(src)) | set(ROW_KEY_RE.findall(src))
    if "DashTile.scene({" in src and "key: p.key || r.key" in src:
        keyed.add("scene")          # the Scenes page gives its row the key of the last press in it (tests/test_scenes_page.mjs)
    missing = sent - keyed
    assert not missing, f"{page} sends notes to key prefixes no element carries: {sorted(missing)}"


def test_a_row_carries_the_key_it_is_given():
    """What ROW_KEY_RE counts on. tests/test_control_press.mjs presses such a row."""
    src = (PAGES / SHARED).read_text(encoding="utf-8")
    assert """' data-dsh-act-key="' + esc(r.key) + '"'""" in src                          # a row
    assert """<li class="d-lamp" data-dsh-act-key="' + esc(m.key) + '"' + markHtml(id) + '>'""" in src         # a lamp, with its slider
    assert """'" data-dsh-act-key="' + esc(keyFor(d, o)) + '"' + markHtml(id) + '>'""" in src                  # a radiator's card
    assert {"device", "door"} == set(ROW_KEY_RE.findall(src)) and "key: r.key" in src and "key: keyFor(d, o)" in src


@pytest.mark.parametrize("page", sorted(p.name for p in PAGES.glob("*.html")
                                        if SHARED in p.read_text(encoding="utf-8")))
def test_the_shared_tile_module_loads_after_dashaction(page):
    """DashTile reads on/off through DashAction.truthy, so a page that loads
    it first gets null for every state and draws every tile as unknown."""
    src = (PAGES / page).read_text(encoding="utf-8")
    assert "dashboards-action.js" in src, page
    assert src.index("dashboards-action.js") < src.index(SHARED), page
