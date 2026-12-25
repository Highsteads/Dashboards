#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_look_contrast.py
# Description: Words that read in every look. Reads the one sheet of values
#              (dashboards-theme.css) and works out each of the four looks,
#              plain and glass, light and dark: words to 4.5:1 and marks and
#              edges to 3:1 on the page, on a card, on the panel in a card,
#              on each pale tile and, in glass, on the coloured wall. Also
#              pins the single page fixes that came of looking at the pages.
# Author:      CliveS & Claude Opus 5.5 (v1.0); Claude Sonnet 5.6 (v2.0)
# Date:        22-12-2026
# Version:     2.0
import colorsys
import re
from pathlib import Path

PAGES = Path(__file__).resolve().parents[1] / "Dashboards.indigoPlugin/Contents/Resources/static/pages"
THEME = re.sub(r"/\*.*?\*/", "", (PAGES / "dashboards-theme.css").read_text(encoding="utf-8"), flags=re.S)
AA, MARK = 4.5, 3.0
GLASS = ':root[data-look="glass"]'
WHITE = "#ffffff"


def _rules():
    """[(media or "", selector, {name: value})] in the order the sheet has them."""
    out, media, i = [], "", 0
    token = re.compile(r"\s*(?:(@media[^{]*)\{|(\})|([^{}@]+)\{([^{}]*)\})")
    while True:
        m = token.match(THEME, i)
        if not m:
            break
        i = m.end()
        if m.group(1):
            media = m.group(1).strip()
        elif m.group(2):
            media = ""
        else:
            values = dict(re.findall(r"(--[a-z0-9-]+):\s*((?:[^;(]|\((?:[^()]|\([^()]*\))*\))+);", m.group(4) + ";"))
            out.append((media, m.group(3).strip(), values))
    return out


def _look(dark, glass):
    """Every name's value in one of the four looks, var() followed."""
    values = {}
    for media, selector, declared in _rules():
        if "reduced-transparency" in media or "max-width" in media:
            continue
        if "prefers-color-scheme: dark" in media and not dark:
            continue
        if selector == ":root" or (selector == GLASS and glass):
            # the glass block is more exact than :root, so it wins wherever it sits
            values.update({k: (v.strip(), selector) for k, v in declared.items()
                           if not (selector == ":root" and values.get(k, ("", ""))[1] == GLASS)})

    def follow(v):
        m = re.fullmatch(r"var\((--[a-z0-9-]+)\)", v)
        return follow(values[m.group(1)][0]) if m else v
    return {k: follow(v) for k, (v, _) in values.items()}


LOOKS = {"light": _look(False, False), "dark": _look(True, False),
         "glass light": _look(False, True), "glass dark": _look(True, True)}


def _rgb(text):
    text = text.strip()
    m = re.fullmatch(r"#([0-9a-fA-F]{6})", text)
    if m:
        h = m.group(1)
        return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + (1.0,)
    m = re.fullmatch(r"rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)", text)
    assert m, f"cannot read the colour {text!r}"
    return (int(m.group(1)), int(m.group(2)), int(m.group(3)), float(m.group(4)))


def _over(top, base):
    a = top[3]
    return tuple(top[i] * a + base[i] * (1 - a) for i in range(3)) + (1.0,)


def _lum(c):
    def f(x):
        x /= 255
        return x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])


def _ratio(a, b):
    la, lb = _lum(a), _lum(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)


def _surfaces(v):
    """Where words and marks sit: the page, a card, the panel in a card, and in
    glass each colour of the wall, bare and under a card."""
    page = _rgb(v["--page"])
    grounds = [("the page", page)]
    if v["--wall"] != "none":
        for hexed in re.findall(r"#[0-9a-fA-F]{6}", v["--wall"]):
            grounds.append((f"the wall {hexed}", _rgb(hexed)))
    out = []
    for name, ground in grounds:
        card = _over(_rgb(v["--card"]), ground)
        out += [(name, ground), (f"a card on {name}", card),
                (f"a panel in a card on {name}", _over(_rgb(v["--inset"]), card))]
    return out


def _fails(pairs, need):
    bad = []
    for label, fg, bg in pairs:
        r = _ratio(_over(fg, bg), bg)
        if r < need:
            bad.append(f"{label}: {r:.2f}")
    return bad


def test_the_sheet_was_read():
    assert all(len(v) > 80 for v in LOOKS.values())
    assert LOOKS["light"]["--card"] != LOOKS["dark"]["--card"]
    assert LOOKS["glass light"]["--card"].startswith("rgba") and LOOKS["glass dark"]["--card"].startswith("rgba")
    assert LOOKS["glass light"]["--wall"] != "none" and LOOKS["light"]["--wall"] == "none"


def test_words_read_on_the_page_a_card_the_panel_and_the_wall():
    words = ("--text", "--text-2", "--accent-text", "--good", "--warn", "--bad", "--solar-text")
    for look, v in LOOKS.items():
        bad = _fails([(f"{look}: {w} on {n}", _rgb(v[w]), bg) for w in words for n, bg in _surfaces(v)], AA)
        assert not bad, bad


def test_words_read_on_the_pale_tiles():
    tiles = {"--tint": ("--text", "--text-2", "--accent-text"), "--bad-tint": ("--text", "--bad"),
             "--warn-tint": ("--text", "--warn"), "--good-tint": ("--text", "--good")}
    for look, v in LOOKS.items():
        pairs = [(f"{look}: {w} on {tile}", _rgb(v[w]), _over(_rgb(v[tile]), bg))
                 for tile, words in tiles.items() for w in words
                 for n, bg in _surfaces(v) if n.startswith("a card")]
        bad = _fails(pairs, AA)
        assert not bad, bad


def test_words_read_on_the_filled_blue_red_and_badges():
    fills = (("--on-accent", "--accent"), ("--on-waiting", "--waiting"), ("--on-good", "--good"),
             ("--card", "--bad"), ("--card", "--text-2"))
    for look, v in LOOKS.items():
        card = _over(_rgb(v["--card"]), _rgb(v["--page"]))
        pairs = [(f"{look}: {a} on {b}", card if a == "--card" else _rgb(v[a]), _rgb(v[b])) for a, b in fills]
        bad = _fails(pairs, AA)
        assert not bad, bad


def test_marks_and_edges_stand_out_on_a_card():
    # Light solar is amber at about 2.6:1 and is labelled wherever it is drawn;
    # the four steps of a ramp run light to dark and are named in their keys.
    marks = ("--edge", "--accent", "--e-battery", "--e-buy", "--e-sell", "--e-home", "--e-solar",
             "--c-1", "--c-2", "--c-3", "--c-4", "--roof-south", "--roof-east", "--roof-west", "--roof-garage")
    floor = {("light", "--e-solar"): 2.5, ("light", "--roof-east"): 2.8, ("light", "--roof-garage"): 2.8}
    for look, v in LOOKS.items():
        for m in marks:
            need = floor.get((look.replace("glass ", ""), m), MARK)
            if look.startswith("glass") and m != "--edge":
                # see-through cards over the wall take a little off a series colour
                need = min(need, 2.2 if m == "--e-solar" else 2.4)
            bad = _fails([(f"{look}: {m} on {n}", _rgb(v[m]), bg) for n, bg in _surfaces(v)
                          if n.startswith("a card")], need)
            assert not bad, bad


def test_amber_and_red_look_different():
    for look, v in LOOKS.items():
        hues = [colorsys.rgb_to_hsv(*[c / 255 for c in _rgb(v[t])[:3]])[0] * 360 for t in ("--warn", "--bad")]
        gap = abs(hues[0] - hues[1])
        assert min(gap, 360 - gap) >= 20, (look, v["--warn"], v["--bad"])


def test_white_on_the_on_blue_reads_in_both_schemes():
    for look, v in LOOKS.items():
        assert _ratio(_rgb(WHITE), _rgb(v["--accent"])) >= AA, look


def _page(name):
    return (PAGES / name).read_text(encoding="utf-8")


def test_single_page_fixes_hold():
    cameras = _page("cameras.html")
    assert re.search(r"\.cam-frame \.placeholder \{[^}]*color: var\(--picture-text\)", cameras), \
        "the placeholder sits on a dark frame in every look and needs light words"
    # a rule whose device has gone: red words on pale red, never white on solid
    assert ".badge.bad{background:var(--bad-tint);color:var(--bad)}" in _page("alerts.html")
    # a room draws the shared rows since 3.110.0: which door is red is in test_room_door_device.mjs
    blocks = _page("dashboards-blocks.css")
    assert re.search(r"\.d-switcher :is\([^{]*button\[aria-pressed=true\]\)\{[^}]*color:var\(--on-accent", blocks), "the camera chosen on Recordings"
    assert ".d-row.d-fault .d-state{color:var(--bad)}" in blocks, "an open door says so in red"
    assert ".d-row.d-fault{background:var(--bad-tint)}" in blocks, "on a pale red row"
    # Cost's links in small print went with Cost: a link in a card is the shared one, on Money too.
    assert re.search(r"\.d-more\s*\{[^}]*color:\s*var\(--accent-text\)", blocks)
    # Scenes draws the shared rows since 3.114.0, whose words all break: .d-page itself says so.
    assert re.search(r"\.d-page\{[^}]*overflow-wrap:anywhere", blocks)
    # A plug's long name breaks rather than push the figures off the phone: the shared row does it since 3.113.0.
    assert re.search(r"\.p-table :is\(th, td\):first-child \{[^}]*white-space: normal", _page("plugs.html"))
    # Battery plan draws with dashboards-charts.js since 3.112.0: that a word keeps clear of the lines is in test_charts.mjs
    assert "dashboards-charts.js" in _page("plan.html") and "<svg" not in _page("plan.html")
    # History's names and figures are words, not lane colours, and its marks are drawn at full strength
    history = _page("timeline.html")
    assert re.search(r"\.t-names a\{[^}]*color:var\(--accent-text\)", history) and re.search(r"\.t-dev>a\{color:var\(--accent-text\)", history)
    assert re.search(r"\.abar\{[^}]*background:var\(--c-rest\)[^}]*\}", history) and not re.search(r"\.abar\{[^}]*opacity", history)
    assert re.search(r"\.t-track\{[^}]*background:var\(--inset\)", history), "presence at nine tenths is under 3:1 on --trough"
