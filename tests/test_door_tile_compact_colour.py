#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_door_tile_compact_colour.py
# Description: A door's state colour can be seen, and its words read, wherever
#              the door is drawn. Until 3.54.1 a door tile beside a room's
#              cameras kept a white frame over its red, blue or amber, so the
#              white state words could not be read. 3.110.0: a door is one row
#              like any other, the shared one, so its colour is the row's: open,
#              stuck and not answering pale red with red words, on the move the
#              button's own waiting colour, shut plain. Which state is which is
#              in test_room_door_device.mjs, off the page that is drawn.
# Author:      CliveS & Claude Opus 5.6
# Date:        23-12-2026
# Version:     2.0
import re
from pathlib import Path

PAGES = Path(__file__).resolve().parents[1] / "Dashboards.indigoPlugin/Contents/Resources/static/pages"
ROOM = (PAGES / "room.html").read_text(encoding="utf-8")


def _rules(css):
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    for sel, body in re.findall(r"([^{}]+)\{([^{}]*)\}", css):
        yield [x.strip() for x in sel.split(",")], body


def _sheet():
    return list(_rules((PAGES / "dashboards-blocks.css").read_text(encoding="utf-8")))


def _said(selector, prop):
    """The last word the shared sheet has on one property of one selector."""
    found = [m.group(1) for sels, body in _sheet() if selector in sels
             for m in re.finditer(rf"(?:^|;)\s*{prop}\s*:\s*var\((--[\w-]+)\)", body)]
    return found[-1] if found else None


def test_every_coloured_state_paints_the_whole_row():
    assert _said(".d-row.d-fault", "background") == "--bad-tint"
    assert _said(".d-row.d-fault .d-state", "color") == "--bad"
    assert _said(".d-btn.d-waiting", "background") == "--waiting"
    assert _said(".d-btn.d-waiting", "color") == "--on-waiting"


def test_a_shut_door_is_plain():
    assert _said(".d-row", "background") is None, "a row has no ground of its own: the card's shows"


def test_nothing_is_laid_over_that_colour():
    """The old fault: a frame inside the tile with a ground of its own."""
    inside = [sel for sels, body in _sheet() if re.search(r"(?:^|;)\s*background\s*:\s*var\(--(card|page|inset)\)", body)
              for sel in sels if re.match(r"\.d-row\b.*\s\.d-(txt|state|b|ico)\b", sel)]
    assert not inside, inside
    own = re.sub(r"@container[^{]*\{", "", "\n".join(re.findall(r"<style[^>]*>(.*?)</style>", ROOM, re.S)))
    rows = [(", ".join(sels), body) for sels, body in _rules(own) if re.search(r"\.d-(row|fault|state|txt|end|btn)\b|door|#g-openings", ", ".join(sels))]
    assert rows, "the page's own rule for the rows of a narrow column is found"
    painted = [r for r in rows if re.search(r"(?:^|[;\s])(color|background|border|outline|box-shadow|opacity)[\w-]*\s*:", r[1])]
    assert not painted, f"a room's page keeps no colour of its own for a door: {painted}"
