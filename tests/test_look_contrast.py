#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_look_contrast.py
# Description: Words that read in both looks (3.97.0). A survey of every page
#              in Current and Glass, light and dark, at phone width found grey,
#              amber, green and blue text under 4.5:1, most of it in Glass on
#              the light background, where cards are see-through and section
#              labels sit straight on the coloured wall. These tests hold the
#              palette's text colours to 4.5:1 on the backgrounds they meet,
#              worked out from the stylesheets themselves, keep amber and red
#              apart where they fill tiles, and pin the single page fixes.
# Author:      CliveS & Claude Opus 5.5
# Date:        14-12-2026
# Version:     1.0
import re
from pathlib import Path

PAGES = Path(__file__).resolve().parents[1] / "Dashboards.indigoPlugin/Contents/Resources/static/pages"
GLASS = (PAGES / "dashboards-glass.css").read_text(encoding="utf-8")
CHROME = (PAGES / "dashboards-chrome.css").read_text(encoding="utf-8")
ENERGY = (PAGES / "energy-refresh.css").read_text(encoding="utf-8")
AA = 4.5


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


def _block(css, start, end=None):
    i = css.index(start)
    j = css.index(end, i + len(start)) if end else len(css)
    return css[i:j]


def _vars(block):
    return {k: v.strip() for k, v in re.findall(r"(--[a-z0-9-]+):\s*([^;]+);", block)}


def _words():
    """The "Words in glass" block: its light rule and its dark @media, which
    ends at the first "}\\n}" after it starts."""
    i = GLASS.index("/* Words in glass")
    j = GLASS.index("}\n}", i) + 3
    return GLASS[i:j]


def _hue(c):
    import colorsys
    return colorsys.rgb_to_hsv(c[0] / 255, c[1] / 255, c[2] / 255)[0] * 360


def _glass():
    """(light, dark): the wall, the card and the text colours of the glass look."""
    light_wall = _vars(_block(GLASS, ':root[data-look="glass"] {', "}"))
    words = _words()
    rest = GLASS.replace(words, "")
    dark_wall = _vars(_block(rest, "@media (prefers-color-scheme: dark) {", "}\n}"))
    light_words = _vars(words[:words.index("@media")])
    dark_words = _vars(words[words.index("@media"):])
    return (light_wall, light_words), (dark_wall, dark_words)


def _backgrounds(wall, page_bg):
    """Each wall colour as it shows on the page, and a card over each."""
    base = _rgb(page_bg)
    out = []
    for key in ("--wall-1", "--wall-2", "--wall-3"):
        w = _rgb(wall[key])
        out.append((key, w))
        out.append((key + " under a card", _over(_rgb(wall["--card-bg"]), w)))
    out.append(("the page", base))
    return out


def test_glass_light_greys_and_blue_read_on_the_wall_and_on_cards():
    (wall, words), _ = _glass()
    bad = []
    for token in ("--text-secondary", "--text-muted", "--accent"):
        fg = _rgb(words[token])
        for name, bg in _backgrounds(wall, "#f3f5f7"):
            r = _ratio(fg, bg)
            if r < AA:
                bad.append(f"{token} {words[token]} on {name}: {r:.2f}")
    assert not bad, bad


def test_glass_light_status_colours_read_on_their_chips_on_a_card():
    # Plain status words (Cameras' mode and age lines) sit on a card, or on
    # a chip tinted with the page's fixed green, orange or red at up to 18
    # per cent. They are not used straight on the wall.
    (wall, words), _ = _glass()
    tints = {"--good": (52, 199, 89), "--warn": (255, 149, 0), "--bad": (255, 59, 48),
             "--solar-text": (255, 149, 0)}
    bad = []
    for token, tint in tints.items():
        fg = _rgb(words[token])
        for key in ("--wall-1", "--wall-2", "--wall-3"):
            card = _over(_rgb(wall["--card-bg"]), _rgb(wall[key]))
            chip = _over(tint + (0.18,), card)
            r = _ratio(fg, chip)
            if r < AA:
                bad.append(f"{token} {words[token]} on its chip over {key}: {r:.2f}")
    assert not bad, bad


def test_glass_light_amber_and_red_still_look_different():
    # They fill the garage door tiles (red open, amber stuck), the house
    # banner and the attention dots, so the hues must stay apart, and each
    # must stay clear of the text colour (warm and hot room temperatures).
    (_, words), _ = _glass()
    warn, bad = _rgb(words["--warn"]), _rgb(words["--bad"])
    gap = abs(_hue(warn) - _hue(bad))
    assert min(gap, 360 - gap) >= 20, (words["--warn"], words["--bad"])
    text = _rgb("#202936")
    for token in ("--warn", "--bad"):
        assert _ratio(_rgb(words[token]), text) >= 1.8, token


def test_glass_dark_keeps_the_palette_status_colours():
    # They fill tiles with dark words on them; glass dark leaves them alone.
    _, (_, words) = _glass()
    dark = re.search(r"@media \(prefers-color-scheme: dark\) \{\s*:root \{([^}]*)\}", CHROME)
    root = _vars(dark.group(1))
    for token in ("--good", "--warn", "--bad"):
        assert words.get(token, root[token]) == root[token], token


def test_glass_temperatures_use_the_colours_as_they_are():
    rules = _block(GLASS, "/* Room temperatures in glass light", "}\n}")
    for sel in (".fp .t-warm { fill: var(--warn);", ".fp .t-hot { fill: var(--bad);",
                ".room-air .env-temp.t-warm { color: var(--warn);",
                ".room-air .env-temp.t-hot { color: var(--bad);"):
        assert sel in rules, sel
    assert "@media not all and (prefers-color-scheme: dark)" in rules


def test_dark_mode_door_fills_carry_dark_words():
    index, room = _page("index.html"), _page("room.html")
    assert re.search(r"prefers-color-scheme: dark\) \{\s*\.fav-tile\.fav-door-open \.fav-name[^}]*#house-banner\.warn \{ color: #11151b; \}", index)
    assert ":is(.door-state-open, .door-state-stuck) :is(.light-name, .light-state, .door-label, .door-status) { color: #11151b; }" in room
    assert "var(--on-accent, #15142e)" in room


def test_glass_dark_text_reads_on_the_wall_and_on_cards():
    _, (wall, words) = _glass()
    bad = []
    for token in ("--text-secondary", "--text-muted", "--accent"):
        fg = _rgb(words[token])
        for name, bg in _backgrounds(wall, "#11151b"):
            r = _ratio(fg, bg)
            if r < AA:
                bad.append(f"{token} {words[token]} on {name}: {r:.2f}")
    assert not bad, bad


def test_glass_words_reach_the_energy_pages():
    # energy-refresh.css sets the status colours on .energy-page, which beats
    # anything inherited from :root, so the glass words must name it too.
    assert _words().count(':root[data-look="glass"] .energy-page') == 2


def test_white_on_the_glass_blue_still_reads():
    (_, words), _ = _glass()
    assert _ratio((255, 255, 255, 1), _rgb(words["--accent"])) >= AA


def test_current_light_muted_and_status_text_read_on_their_tints():
    root = _vars(_block(CHROME, ":root {", "}"))
    white, bg = _rgb("#ffffff"), _rgb(root["--bg"])
    tinted_card = _rgb("#edeff6")   # the palest blue-grey card the survey met
    assert _ratio(_rgb(root["--text-muted"]), tinted_card) >= AA
    for token, tint in (("--warn", (255, 149, 0, 0.18)), ("--bad", (255, 59, 48, 0.18))):
        fg = _rgb(root[token])
        for name, base in (("white", white), ("the page", bg)):
            r = _ratio(fg, _over(tint, base))
            assert r >= AA, f"{token} {root[token]} on its own tint over {name}: {r:.2f}"


def test_energy_pages_carry_the_same_status_text():
    root = _vars(_block(CHROME, ":root {", "}"))
    energy = _vars(_block(ENERGY, ".energy-page {", "}"))
    for token in ("--warn", "--bad"):
        assert energy[token] == root[token], token
    # dashboard-refresh.css repeats the light greys and loads after chrome on
    # some pages, so it must say the same.
    refresh = _vars(_block((PAGES / "dashboard-refresh.css").read_text(encoding="utf-8"), ":root {", "}"))
    for token in ("--text-secondary", "--text-muted"):
        assert refresh[token] == root[token], token


def _page(name):
    return (PAGES / name).read_text(encoding="utf-8")


def test_single_page_fixes_hold():
    cameras = _page("cameras.html")
    assert "color: #ff9500" not in cameras, "amber words on the cameras page must use var(--warn)"
    assert re.search(r"\.cam-frame \.placeholder \{[^}]*color: #c9d1db", cameras), \
        "the placeholder sits on a dark frame in every look and needs light words"
    alerts = _page("alerts.html")
    assert '"#ff9500"' not in alerts
    assert re.search(r"prefers-color-scheme: dark\) \{ \.badge \{ color: #11151b; \}", alerts)
    rec = _page("recordings.html")
    assert re.search(r'\.cam-chip\[aria-pressed="true"\]\{[^}]*color:var\(--on-accent,#fff\)', rec)
    energy = _page("energy.html")
    assert 'fill="#86868b"' not in energy
    assert "socPct.style.color = 'color-mix(in srgb, ' + socCol + ' 65%, var(--text))';" in energy
    assert ".note a,.muted a{color:var(--accent)}" in _page("cost.html")
    assert re.search(r"\.scene-btn \{\s*overflow-wrap: anywhere;", _page("scenes.html"))
    assert re.search(r"\.mc-name\{[^}]*overflow-wrap:anywhere", _page("mains.html"))
    assert ".plan-chart .rlab,.plan-chart .nowlab{paint-order:stroke;stroke:var(--bg)" in _page("plan.html")
    assert "${lane.colour} 50%, var(--text)" in _page("timeline.html")


def test_glass_status_words_read_on_the_wall_and_on_chips():
    # Chips and the Cameras status line use --text-good/-warn/-bad in glass,
    # which must read on the bare wall too (the status line sits on it).
    (lwall, lwords), (dwall, dwords) = _glass()
    bad = []
    for wall, words, page in ((lwall, lwords, "#f3f5f7"), (dwall, dwords, "#11151b")):
        for token in ("--text-good", "--text-warn", "--text-bad"):
            fg = _rgb(words[token])
            for name, bg in _backgrounds(wall, page):
                r = _ratio(fg, bg)
                if r < AA:
                    bad.append(f"{token} {words[token]} on {name}: {r:.2f}")
    assert not bad, bad
    for sel in (':root[data-look="glass"] :is(.chip.good, .chip.ok) { color: var(--text-good); }',
                ':root[data-look="glass"] .chip.warn { color: var(--text-warn); }',
                ':root[data-look="glass"] .chip.bad { color: var(--text-bad); }'):
        assert sel in GLASS, sel
    cams = _page("cameras.html")
    assert cams.count("var(--text-warn, var(--warn))") == 2
    assert cams.count("var(--text-bad, var(--bad))") == 2
    assert "var(--text-good, var(--on-color))" in cams
