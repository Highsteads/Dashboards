#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_page_frame.py
# Description: Every page's head matches the Energy page's (v3.29.0): one
#              header markup, the shared dashboards-chrome.css linked after the
#              page's own <style>, and no page carrying its own top-bar,
#              header or nav-button rules. The pages had drifted into five to
#              nine versions of each; this keeps them from drifting again.
# Author:      CliveS & Claude Opus 5.5
#              3.109.0: the bar is gone and the frame is shared, so the same
#              file holds every page to the frame's scripts and widths.
# Date:        23-09-2026
# Version:     2.0
import re
from pathlib import Path

import pytest

PAGES = Path(__file__).resolve().parents[1] / "Dashboards.indigoPlugin/Contents/Resources/static/pages"
from conftest import redirect_pages  # noqa: E402
NO_HEADER = {"guest.html", "setup.html"} | redirect_pages(PAGES)
FRAME = [p.name for p in sorted(PAGES.glob("*.html")) if p.name not in NO_HEADER]

HEADER_RE = re.compile(r"<header(?![^>]*modal-head)([^>]*)>(.*?)</header>", re.S)
OWN_RULE = re.compile(r"(?:^|[},]\s*)(\.topbar(?:-inner|-3col)?|\.hdr-(?:left|center|right)|\.nav-btn|header)"
                      r"(?![\w-])[^{}]*\{", re.M)


def _body(name):
    s = (PAGES / name).read_text(encoding="utf-8")
    return s, s[s.find("<body"):]


def test_the_frame_list_is_not_vacuous():
    assert len(FRAME) >= 17, FRAME


# Home (3.109.0) has no header: its answer is the top of the page. So it is on
# every page rebuilt since (3.110.0), which draws with the blocks alone.
ANSWERS = [n for n in FRAME if '<div class="d-answer">' in _body(n)[1]]


@pytest.mark.parametrize("name", FRAME)
def test_the_last_line_of_a_page_is_the_mark_that_it_came_whole(name):
    """A page cut short on its way has no mark, and dashboards-nav.js asks for it again."""
    body = _body(name)[1]
    assert body.count('id="whole"') == 1
    assert re.search(r'<i id="whole" hidden></i>\s*</body>\s*</html>\s*\Z', body), "nothing may stand after it"


def test_the_pages_that_open_with_their_answer():
    assert {"index.html", "heating.html", "room.html", "active.html", "nightcheck.html", "cameras.html", "recordings.html"} <= set(ANSWERS), ANSWERS


@pytest.mark.parametrize("name", ANSWERS)
def test_the_answer_is_the_head_of_its_page(name):
    s, body = _body(name)
    assert 'class="topbar"' not in body and "<header" not in body[:body.index('<div class="d-answer">')], f"{name} still has the old head"
    top = body[body.index('<div class="d-answer">'):]
    small, h1 = top.index('class="d-over'), top.index("<h1")
    assert small < h1, f"{name}: the small line comes above the answer"
    marked = re.sub(r"<script\b.*?</script>", "", s, flags=re.S)        # Home's Connect form takes the answer's place, and has its own
    assert marked.count("<h1") == 1, f"{name}: one answer, one h1"
    if name == "settings.html":
        return                                                          # it reads nothing that goes old: it is asked for once
    # On a phone the frame writes there when the page was last read (dashboards-nav.js).
    assert re.search(r'data-live>.*data-dn-live></span>', top[small:h1]), f"{name}: no place for how old the readings are"


@pytest.mark.parametrize("name", [n for n in FRAME if n not in ANSWERS])
def test_the_header_uses_the_one_markup(name):
    s, body = _body(name)
    m = HEADER_RE.search(body)
    assert m, f"{name} has no page header"
    assert 'class="topbar"' in m.group(1), f"{name}: header is not <header class=\"topbar\">"
    kids = re.findall(r'<div class="(hdr-left|hdr-center|hdr-right)"', m.group(2))
    assert kids == ["hdr-left", "hdr-center", "hdr-right"], f"{name}: {kids}"
    assert "topbar-inner" not in m.group(2) and "topbar-3col" not in m.group(2)


@pytest.mark.parametrize("name", FRAME)
def test_the_shared_frame_is_linked_after_the_page_style(name):
    s, _ = _body(name)
    head = s[:s.index("</head>")]
    link = head.find('href="dashboards-chrome.css"')
    assert link > 0, f"{name} does not link dashboards-chrome.css"
    assert link > head.rfind("</style>"), f"{name}: the shared frame must come after the page's own <style>"


@pytest.mark.parametrize("name", FRAME)
def test_no_page_keeps_its_own_frame_rules(name):
    s, _ = _body(name)
    css = "".join(re.findall(r"<style[^>]*>(.*?)</style>", s, re.S))
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    hits = []
    for m in OWN_RULE.finditer(css):
        sel = css[m.start():css.index("{", m.start())]
        if ".stale" in sel or "#" in sel or "modal" in sel:
            continue          # page state and page content stay with the page
        hits.append(" ".join(sel.strip(" },").split()))
    assert not hits, f"{name} still styles the frame itself: {hits[:5]}"


# ── 3.109.0: one frame, built from one list of pages ─────────────────────────
# The head of a page in ANSWERS is its answer, not a bar with a name in it.
HEADED = [n for n in FRAME if n not in ANSWERS]
NAV = ('<nav id="dash-nav" class="dash-nav" aria-label="Sections">'
       '<a class="dn-fallback" href="index.html">Home</a></nav>\n'
       '<script src="config.js" onerror="window.INDIGO_CONFIG_MISSING=true"></script>\n'
       '<script src="dashboards-icons.js"></script>\n'
       '<script src="dashboards-nav.js"></script>\n')


def _styles(s):
    css = "".join(re.findall(r"<style[^>]*>(.*?)</style>", s, re.S))
    return re.sub(r"/\*.*?\*/", "", css, flags=re.S)


@pytest.mark.parametrize("name", FRAME)
def test_the_frame_is_built_straight_after_body(name):
    s, body = _body(name)
    after = body[body.index(">") + 1:].lstrip("\n")
    assert after.startswith(NAV), f"{name}: the frame and its three scripts must open the body"
    for src in ("config.js", "dashboards-icons.js", "dashboards-nav.js"):
        assert s.count(f'<script src="{src}"') == 1, f"{name} loads {src} twice"


@pytest.mark.parametrize("name", HEADED)
def test_no_page_has_its_own_way_round_in_its_head(name):
    _, body = _body(name)
    head = HEADER_RE.search(body).group(2)
    assert "nav-btn" not in head and not re.search(r">\s*(&larr;|←)?\s*(Home|Menu|Top)\b|↑|&uarr;", head), \
        f"{name}: {head.strip()[:200]}"
    for href in re.findall(r'href="([^"]+)"', head):
        assert 'class="dn-back"' in head, f"{name}: a link in the head that is not the way back: {href}"


@pytest.mark.parametrize("name", FRAME)
def test_no_page_has_a_fixed_footer_or_types_its_own_width(name):
    s, _ = _body(name)
    assert 'class="bottombar' not in s, f"{name} still has a fixed footer"
    bad = []
    for sel, rules in re.findall(r"([^{}@]+)\{([^{}]*)\}", _styles(s)):
        parts = {p.strip() for p in sel.split(",")}
        if parts & {"body", "html,body", "body.energy-page", ".container", ".main", "main"}:
            bad += [d.strip() for d in rules.split(";")
                    if d.split(":")[0].strip() in ("max-width", "padding", "padding-top", "padding-left", "padding-right")
                    and d.split(":", 1)[1].strip() not in ("100vw", "100%")]
    assert not bad, f"{name} sizes the page itself: {bad}"
    for old in ("74px, calc", "max(80px", "94px", "scroll-margin-top: 88px", "scroll-margin-top:124px"):
        assert old not in _styles(s), f"{name} still makes room for a fixed top bar ({old})"


@pytest.mark.parametrize("name", FRAME)
def test_the_sheets_come_in_one_order(name):
    s, _ = _body(name)
    links = re.findall(r'<link rel="stylesheet" href="([^"]+)"', s[:s.index("</head>")])
    assert links[:2] == ["dashboards-theme.css", "dashboards-blocks.css"], f"{name}: {links}"
    assert links[-1] == "dashboards-chrome.css", f"{name}: {links}"


@pytest.mark.parametrize("name", FRAME)
def test_a_browser_with_no_key_is_told_where_to_pair(name):
    s, _ = _body(name)
    if name in ("index.html", "menu.html"):
        return                    # the form is on Home; Every page is a list
    # These two say it in the sentence they open with (test_cameras_page.mjs,
    # test_recordings_page.mjs). Neither shows a picture without a key.
    if name in ("cameras.html", "recordings.html"):
        words = (PAGES / name.replace(".html", "-view.js")).read_text(encoding="utf-8")
        assert "This device is not paired" in words and "location.href" not in s
        return
    # DashPair (dashboards-auth.js) goes to Home, and Home comes back to this page once it is paired.
    if name == "settings.html":                 # and a guest is told so there
        assert "if (window.DashPair && !C.guestToken) { DashPair.need(); return; }" in s
    else:
        assert re.search(r"(isConfigured\(\)|\.apiKey)\)\s*\{?\s*DashPair\.need\(\);", s), f"{name} shows an empty page instead"
    assert s.index('src="dashboards-auth.js"') < s.index("DashPair.need()"), f"{name}: the helper comes after it is asked"


def test_no_page_leaves_by_itself_for_want_of_a_key():
    """A line of its own forgets the page that was asked for (3.115.0). The two pages that pair go to Home when they are done."""
    own = re.compile(r"location(?:\.href\s*=\s*|\.(?:replace|assign)\()[\"']index\.html[\"']")
    found = sorted(p.name for p in PAGES.iterdir() if p.suffix in (".html", ".js") and own.search(p.read_text(encoding="utf-8")))
    # dashboards-auth.js is the helper. dashboards-ui.js is a key that was refused three times: it keeps the page first.
    assert found == ["dashboards-auth.js", "dashboards-ui.js", "guest.html", "setup.html"]
    ui = (PAGES / "dashboards-ui.js").read_text(encoding="utf-8")
    assert ui.index("root.DashPair.keep()") < ui.index("root.location.href = 'index.html'")
    assert sum("DashPair.need()" in p.read_text(encoding="utf-8") for p in PAGES.iterdir() if p.suffix in (".html", ".js")) >= 29


@pytest.mark.parametrize("name", FRAME)
def test_every_page_asks_for_the_whole_of_an_iphones_screen(name):
    s, _ = _body(name)
    assert ('<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0, viewport-fit=cover">') in s, \
        f"{name}: the frame's rules for the edges do nothing without it, and the bar at the foot moves between pages"


def test_the_frame_sheet_sets_no_value_of_the_theme_and_imports_nothing():
    css = re.sub(r"/\*.*?\*/", "", (PAGES / "dashboards-chrome.css").read_text(encoding="utf-8"), flags=re.S)
    assert "@import" not in css
    assert ":root" not in css, "values belong to dashboards-theme.css"


def test_fixed_things_at_the_foot_clear_the_bar():
    # Scenes had a notice of its own there until 3.114.0: its rows say it now.
    # Settings had a bar of its own until 3.115.0: it has the shared one now.
    assert re.search(r"\.d-save\{[^}]*bottom:calc\(var\(--foot,0px\) \+ 8px\)", (PAGES / "dashboards-blocks.css").read_text(encoding="utf-8"))
    assert '<div class="d-save" id="save-bar" hidden>' in (PAGES / "settings.html").read_text(encoding="utf-8")
    assert "position: fixed" not in _styles((PAGES / "scenes.html").read_text(encoding="utf-8"))
    css = (PAGES / "dashboards-chrome.css").read_text(encoding="utf-8")
    assert "--foot: calc(63px + env(safe-area-inset-bottom" in css
    # Five words share a phone's width: at 320 px and the largest text "Cameras" ran out of its fifth.
    assert re.search(r"\.dn-sec, \.dn-more \{[^}]*font-size: min\(var\(--t-caption\), 4vw\)", css)


def test_this_screens_row_rules_stay_on_this_screen():
    # .device-name is also the name on a device's tile: a bare rule in the
    # shared sheet pushed those names to the right on every list of devices.
    css = re.sub(r"/\*.*?\*/", "", (PAGES / "dashboards-chrome.css").read_text(encoding="utf-8"), flags=re.S)
    for sel in re.findall(r"([^{}]+)\{", css):
        for part in sel.split(","):
            assert not re.match(r"\.device-(name|controls)\b", part.strip()), part


def test_paper_is_white_whatever_the_screen_is():
    """Printed from a dark screen the words were pale grey: every dark value is for a screen."""
    theme = (PAGES / "dashboards-theme.css").read_text(encoding="utf-8")
    dark = [line for line in theme.splitlines() if line.startswith("@media") and "prefers-color-scheme: dark" in line]
    assert len(dark) == 3 and all(line.startswith("@media screen and ") for line in dark), dark
    assert re.search(r"@media print \{\s*:root \{ color-scheme: light; \}", theme)
    assert re.search(r"sigenergy-flow-card \{[^}]*print-color-adjust: exact", (PAGES / "flow.html").read_text(encoding="utf-8"))


def test_every_page_ends_where_the_others_do():
    """Every page and This screen kept to 960, and at 1280 their cards ended 40 px short of every other page's.
    Only Home and the cameras differ, and those by being wider."""
    css = re.sub(r"/\*.*?\*/", "", (PAGES / "dashboards-chrome.css").read_text(encoding="utf-8"), flags=re.S)
    board = int(re.search(r"html \{[^}]*--page-w: (\d+)px", css).group(1))
    widths = [int(w) for f in sorted(PAGES.glob("*")) if f.suffix in (".css", ".html", ".js") and ".min." not in f.name
              for w in re.findall(r"--page-w: (\d+)px", f.read_text(encoding="utf-8"))]
    assert board == 1160 and min(widths) == board, widths


def test_the_night_clock_is_on_black_in_either_look():
    chrome = (PAGES / "dashboards-chrome.css").read_text(encoding="utf-8")
    theme = re.sub(r"/\*.*?\*/", "", (PAGES / "dashboards-theme.css").read_text(encoding="utf-8"), flags=re.S)
    assert re.search(r"\.dash-night \{[^}]*background: var\(--night-bg, black\)", chrome)
    assert re.findall(r"--night-bg:\s*([^;]+);", theme) == ["#000000"], "one value, that no look and no dark screen changes"
